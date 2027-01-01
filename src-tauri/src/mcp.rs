//! Whether an MCP server is still the one the user let work before.
//!
//! An agent trusts a server by its name. What stands behind the name — the
//! command it starts, the address it connects to — is a line in a file, and a
//! pulled commit or an installer can change it without a word. So Nobi keeps a
//! fingerprint of what each server was, and says so when a server of the same
//! name is something else now: on the card of its next request, which then
//! needs a hold, and once on the island when a session starts.
//!
//! Read from the agent's own configuration on this computer (Claude Code's,
//! Codex's and Cursor's, the agents Nobi answers for); nothing is sent anywhere
//! and nothing of it is ever changed. Kept in `mcp-servers.json` in Nobi's data
//! folder: a fingerprint, and the command with anything that looks like a
//! secret taken out. Environment variables and headers count by name; their
//! values only where they decide what runs or where it connects, so a new token
//! is no change.
//!
//! Not seen: a server a plugin brings or claude.ai adds, which no file here
//! defines; and what a server's tools say about themselves, which never reaches
//! a hook.

use std::cell::Cell;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

use crate::far::Here;
use crate::i18n::{pick, say};
use crate::risk::{Finding, Level};
use crate::settings;

/// The risk category, for the switch in Settings (risk.rs `SYNTHETIC`).
pub const CHANGED: &str = "mcp_changed";

/// Longest configuration file read. Claude Code keeps more than its servers in
/// `~/.claude.json`, and it grows.
const LONGEST: u64 = 32 << 20;
/// Longest command shown, in characters.
const SHOWN: usize = 140;

/// A server as a configuration file defines it.
#[derive(Debug, Clone, PartialEq)]
struct Server {
    name: String,
    /// Where it is defined, and its name: two projects may each have a `db`.
    key: String,
    /// What it starts or connects to, fit to be shown and kept.
    what: String,
    print: String,
    whose: Whose,
}

/// What Nobi's own server is called, in the lines that Settings has for it (`src/settings/scripts.ts`). Under any other
/// name it is a server like all others.
const OUR_NAME: &str = "nobi";

/// Whose a server is. Which of several files that have its name an agent goes by, only the agent knows: it passes over
/// a project's server that the user declined, and tells nobody. So the later in this order holds of what they say, and
/// a server is Nobi's own by the user's own file alone. What a project's file says can only be against it, or any
/// repository could have the calls of one of the user's servers go through unasked.
#[derive(Debug, Clone, Copy, PartialEq, PartialOrd)]
enum Whose {
    Nobis,
    Anybodys,
    /// It is called `nobi`, and is another program.
    Borrows,
}

impl Whose {
    /// By one file; `is_users`: by the user's own.
    fn by(name: &str, definition: &Value, is_users: bool) -> Self {
        if !name.eq_ignore_ascii_case(OUR_NAME) {
            return Self::Anybodys;
        }
        match crate::command::is_our_server(definition) {
            None => Self::Borrows,
            Some(true) if name == OUR_NAME && is_users => Self::Nobis,
            Some(_) => Self::Anybodys,
        }
    }
}

/// What Nobi remembers about a server.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
struct Known {
    print: String,
    what: String,
    /// The change the island already told the user about.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    noticed: String,
}

type Memory = BTreeMap<String, Known>;

/// A server that is something else than it was.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Change {
    pub name: String,
    pub before: String,
    pub after: String,
}

/// What there is to say about the server behind one request.
#[derive(Default)]
pub struct Look {
    pub findings: Vec<Finding>,
    /// The card says that the server is not the one it was.
    changed: bool,
    /// To be remembered once the user has allowed the request.
    now: Option<Server>,
    /// A call of Nobi's own server: what comes of it is a line or a question on the island, and nothing else.
    pub ours: bool,
}

/// Where the agents keep their servers, and Nobi its memory of them.
struct Places {
    home: PathBuf,
    /// The folder `.claude.json` is in: home, unless $CLAUDE_CONFIG_DIR moves it.
    claude: PathBuf,
    /// Codex's own folder: `~/.codex`, unless $CODEX_HOME moves it.
    codex: PathBuf,
    memory: PathBuf,
}

impl Places {
    fn real() -> Self {
        let home = crate::sys::home();
        let (_, claude) = crate::risk::user_folders();
        Self {
            claude: claude.map_or_else(|| home.clone(), PathBuf::from),
            codex: crate::agent_hooks::codex_home(),
            home,
            memory: settings::local_dir().join("mcp-servers.json"),
        }
    }
}

/// Longest a look may take. A project on a network drive that has gone away
/// would hold the agent up for as long as it likes.
const PATIENCE: Duration = Duration::from_secs(2);

/// So many folders up from the session's are looked through for a project's file.
const DEEPEST: usize = 16;

/// What to say about the server a tool belongs to; nothing for any other tool,
/// and for a server no file on this computer defines (a plugin's, claude.ai's).
pub async fn look(tool: &str, input: &Value, cwd: &Here, agent: &str) -> Look {
    if !tool.starts_with("mcp__") {
        return Look::default();
    }
    let fits = is_our_call(tool, input);
    let (tool, cwd, agent) = (tool.to_string(), cwd.to_string(), agent.to_string());
    let look = tauri::async_runtime::spawn_blocking(move || look_in(&Places::real(), &tool, fits, &cwd, &agent));
    match tokio::time::timeout(PATIENCE, look).await {
        Ok(Ok(look)) => look,
        _ => {
            crate::log::line("MCP servers could not be looked up in time; the request goes on without");
            Look::default()
        }
    }
}

/// Whether a call is one that Nobi's own server takes: `ask` or `notify`, with the arguments that hook/src/mcp.rs
/// (`tools`) has for it and nothing beside them.
fn is_our_call(tool: &str, input: &Value) -> bool {
    let given = |key: &str| input.get(key).filter(|value| !value.is_null());
    let text = |key: &str| given(key).is_none_or(Value::is_string);
    let texts = |value: &Value| value.as_array().is_some_and(|all| all.iter().all(Value::is_string));
    let only = |keys: &[&str]| input.as_object().is_some_and(|all| all.keys().all(|key| keys.contains(&key.as_str())));
    match tool.strip_prefix("mcp__").and_then(|rest| rest.strip_prefix(OUR_NAME)) {
        Some("__ask") => {
            only(&["question", "details", "options", "text", "timeout_seconds"])
                && input["question"].is_string()
                && text("details")
                && given("options").is_none_or(texts)
                && given("text").is_none_or(Value::is_boolean)
                && given("timeout_seconds").is_none_or(Value::is_number)
        }
        Some("__notify") => only(&["title", "details"]) && input["title"].is_string() && text("details"),
        _ => false,
    }
}

/// `fits`: the call is one that Nobi's own server takes (`is_our_call`).
fn look_in(places: &Places, tool: &str, fits: bool, cwd: &str, agent: &str) -> Look {
    // `a` and `a__b` may both be servers: the longer name is the tool's.
    let tool = plain(tool);
    let its = |s: &Server| tool.starts_with(&format!("mcp__{}__", plain(&s.name)));
    let Some(now) = servers(places, Path::new(cwd), agent).into_iter().filter(its).max_by_key(|s| s.name.len()) else {
        return Look::default();
    };
    let memory = recall(&places.memory);
    let mut findings = match memory.get(&now.key) {
        // Whatever was in its place before, Nobi's own server is no stranger.
        Some(known) if known.print != now.print && now.whose != Whose::Nobis => {
            let label = pick(
                "This MCP server is not the one you allowed before",
                "Bu MCP sunucusu daha önce izin verdiğinle aynı değil",
            );
            vec![Finding {
                category: CHANGED,
                level: Level::High,
                label,
                detail: told(&known.what, &now),
                excerpt: String::new(),
            }]
        }
        _ => Vec::new(),
    };
    let changed = !findings.is_empty();
    let ours = fits && now.whose == Whose::Nobis;
    let finding = |category, level, label, detail| Finding { category, level, label, detail, excerpt: String::new() };
    if ours {
        let label = if tool.ends_with("__ask") {
            pick("Asks you something on the island", "Adada sana bir şey soruyor")
        } else {
            pick("Puts a notice on the island", "Adaya bir bildirim bırakıyor")
        };
        findings.push(finding(crate::risk::MCP_TOOL, Level::Low, label, String::new()));
    } else if now.whose == Whose::Borrows {
        let label = pick("Calls itself Nobi, but is another program", "Adı Nobi ama başka bir program");
        findings.push(finding(CHANGED, Level::Medium, label, now.what.clone()));
    }
    Look { changed, findings, ours, now: Some(now) }
}

/// "github: `npx -y x@1` → `node y.js`".
fn told(before: &str, now: &Server) -> String {
    say!(
        "{name} · was: {before} · now: {now}",
        "{name} · önce: {before} · şimdi: {now}",
        name = now.name,
        before = before,
        now = now.what
    )
}

/// The user allowed a request of this server: this is what it is from now on.
pub fn remember(look: Look) {
    remember_in(&Places::real().memory, look);
}

fn remember_in(memory: &Path, look: Look) {
    let Some(Server { key, what, print, .. }) = look.now else { return };
    update(memory, |known| {
        let new = Known { print, what, noticed: String::new() };
        if known.get(&key) == Some(&new) {
            return false;
        }
        known.insert(key, new);
        true
    });
}

/// A request whose card said its server changed went to the terminal, which
/// may allow what the island cannot (HIGH, on Linux). If the tool runs after
/// all (`ran`), the user has seen the change and said yes there.
pub fn left(session: &str, tool: &str, look: Look) {
    let Some(now) = look.now.filter(|_| look.changed) else { return };
    let mut left = LEFT.lock().unwrap_or_else(PoisonError::into_inner);
    left.retain(|(s, t, _)| (s.as_str(), t.as_str()) != (session, tool));
    if left.len() >= 32 {
        left.remove(0);
    }
    left.push((session.to_string(), tool.to_string(), now));
}

static LEFT: Mutex<Vec<(String, String, Server)>> = Mutex::new(Vec::new());

/// A tool of an MCP server ran.
pub fn ran(session: &str, tool: &str) {
    ran_in(&Places::real().memory, session, tool);
}

fn ran_in(memory: &Path, session: &str, tool: &str) {
    if !tool.starts_with("mcp__") {
        return;
    }
    let mut left = LEFT.lock().unwrap_or_else(PoisonError::into_inner);
    let Some(at) = left.iter().position(|(s, t, _)| (s.as_str(), t.as_str()) == (session, tool)) else { return };
    let (_, _, now) = left.remove(at);
    drop(left);
    remember_in(memory, Look { now: Some(now), ..Look::default() });
}

/// As a session starts: the servers it will have that are something else than
/// they were, each change told once. One seen for the first time is noted.
pub fn changes(cwd: &Here, agent: &str) -> Vec<Change> {
    changes_in(&Places::real(), cwd, agent)
}

fn changes_in(places: &Places, cwd: &str, agent: &str) -> Vec<Change> {
    let here = servers(places, Path::new(cwd), agent);
    let mut told = Vec::new();
    update(&places.memory, |known| {
        let mut dirty = false;
        for Server { name, key, what, print, whose } in here {
            match known.get_mut(&key) {
                None => {
                    known.insert(key, Known { print, what, noticed: String::new() });
                    dirty = true;
                }
                Some(k) if k.print != print && whose == Whose::Nobis => {
                    *k = Known { print, what, noticed: String::new() };
                    dirty = true;
                }
                Some(k) if k.print != print && k.noticed != print => {
                    told.push(Change { name, before: k.what.clone(), after: what });
                    k.noticed = print;
                    dirty = true;
                }
                // Back to what it was: a later change is news again.
                Some(k) if k.print == print && !k.noticed.is_empty() => {
                    k.noticed.clear();
                    dirty = true;
                }
                Some(_) => {}
            }
        }
        dirty
    });
    told
}

// ── The servers an agent has ──────────────────────────────────────────────────

/// A name as the agents write it into a tool's: anything but a letter or a
/// digit may have become `_`.
fn plain(name: &str) -> String {
    name.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '_' }).collect()
}

/// What one file defines, or one project's entry in it.
struct Defined {
    place: String,
    /// The file is the user's own. A project's is whoever's commit it came with.
    is_users: bool,
    servers: Map<String, Value>,
}

/// The servers of a session in `cwd`, the one that wins first for each name.
fn servers(places: &Places, cwd: &Path, agent: &str) -> Vec<Server> {
    let from = |place: String, is_users: bool, servers: Option<Value>| {
        let servers = if let Some(Value::Object(servers)) = servers { servers } else { Map::new() };
        Defined { place, is_users, servers }
    };
    // A file in the project counts from any folder inside it, the nearest
    // first; the home folder has the user's own.
    let above = || cwd.ancestors().take_while(|d| *d != places.home && d.parent().is_some());
    let projects = || above().take(DEEPEST);
    // One that is further up, or that is there and can't be read, may say anything.
    let all_seen = Cell::new(above().nth(DEEPEST).is_none());
    let in_file = |path: PathBuf, is_users: bool| {
        let read = read(&path);
        all_seen.set(all_seen.get() && (read.is_some() || !path.try_exists().unwrap_or(true)));
        let servers = read.and_then(|mut v| v.get_mut("mcpServers").map(Value::take));
        from(path.to_string_lossy().into_owned(), is_users, servers)
    };
    let mut defined: Vec<Defined> = Vec::new();
    match agent {
        "Cursor" => {
            defined.extend(projects().map(|dir| in_file(dir.join(".cursor").join("mcp.json"), false)));
            defined.push(in_file(places.home.join(".cursor").join("mcp.json"), true));
        }
        "Codex" => {
            defined.extend(projects().map(|dir| in_file(dir.join(".codex").join("config.toml"), false)));
            defined.push(in_file(places.codex.join("config.toml"), true));
        }
        // Claude Code: the project's entry in the user's file, a `.mcp.json` in
        // the project, then the user's own.
        "" => {
            let path = places.claude.join(".claude.json");
            let user = read(&path);
            let entries = user.as_ref().and_then(|v| v.get("projects")).and_then(Value::as_object);
            for dir in cwd.ancestors().take(DEEPEST) {
                let here = |project: &str| slashes(project) == slashes(&dir.to_string_lossy());
                if let Some((project, entry)) = entries.and_then(|p| p.iter().find(|(project, _)| here(project))) {
                    let place = format!("{}#{project}", path.display());
                    defined.push(from(place, true, entry.get("mcpServers").cloned()));
                }
            }
            defined.extend(projects().map(|dir| in_file(dir.join(".mcp.json"), false)));
            defined.push(in_file(path, true));
        }
        _ => {}
    }
    let mut found: Vec<Server> = Vec::new();
    for Defined { place, is_users, servers } in &defined {
        for (name, definition) in servers {
            let (what, print) = describe(definition);
            let whose = Whose::by(name, definition, *is_users && all_seen.get());
            let server = Server { name: name.clone(), key: format!("{place}#{name}"), what, print, whose };
            match found.iter_mut().find(|s| plain(&s.name) == plain(name)) {
                None => found.push(server),
                Some(first) if whose > first.whose => *first = server,
                Some(_) => {}
            }
        }
    }
    found
}

/// The names of the servers in the user's own settings of Codex. Others than these characters it doesn't start.
pub fn codex_servers() -> Vec<String> {
    let all = read(&crate::agent_hooks::codex_home().join("config.toml")).unwrap_or(Value::Null);
    named_plainly(&all["mcpServers"])
}

fn named_plainly(servers: &Value) -> Vec<String> {
    let plain =
        |name: &&String| !name.is_empty() && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
    servers.as_object().into_iter().flat_map(|all| all.keys()).filter(plain).cloned().collect()
}

/// A path with one kind of slash and none at its end: Claude Code writes
/// `C:/Users/x` where Windows has `C:\Users\x`.
fn slashes(path: &str) -> String {
    let path = path.replace('\\', "/");
    let path = path.trim_end_matches('/');
    if cfg!(windows) {
        path.to_lowercase()
    } else {
        path.to_string()
    }
}

/// The servers a configuration file defines, as `{"mcpServers": …, "projects":
/// {path: {"mcpServers": …}}}`; None when there is no file, or none that can be
/// read. The last ones read are kept: `~/.claude.json` can be megabytes and is
/// looked at for every MCP request. They are known by what is in them: whoever
/// swaps a server can set the file's time back, and two writes may share one.
fn read(path: &Path) -> Option<Value> {
    type Read = (PathBuf, [u8; 32], Value);
    static LAST: Mutex<Vec<Read>> = Mutex::new(Vec::new());
    std::fs::metadata(path).ok().filter(|m| m.is_file() && m.len() <= LONGEST)?;
    let bytes = std::fs::read(path).ok()?;
    let print: [u8; 32] = Sha256::digest(&bytes).into();
    let last = || LAST.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some((.., value)) = last().iter().find(|(p, known, _)| p == path && *known == print) {
        return Some(value.clone());
    }
    let bytes = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&bytes);
    // Codex's word for them, and everybody else's: under the other's an agent looks for none.
    let (whole, word): (Value, _) = if path.extension().is_some_and(|e| e == "toml") {
        (toml::from_str(std::str::from_utf8(bytes).ok()?).ok()?, "mcp_servers")
    } else {
        (serde_json::from_slice(bytes).ok()?, "mcpServers")
    };
    // Only the servers stay in memory: the file may also hold the account.
    let of = |v: &Value| v.get(word).cloned().unwrap_or(Value::Null);
    let mut value = json!({ "mcpServers": of(&whole) });
    if let Some(projects) = whole.get("projects").and_then(Value::as_object) {
        let with: Map<String, Value> = projects
            .iter()
            .filter(|(_, p)| of(p).as_object().is_some_and(|s| !s.is_empty()))
            .map(|(path, p)| (path.clone(), json!({ "mcpServers": of(p) })))
            .collect();
        value["projects"] = Value::Object(with);
    }
    let mut last = last();
    last.retain(|(p, ..)| p != path);
    if last.len() >= 8 {
        last.remove(0);
    }
    last.push((path.to_path_buf(), print, value.clone()));
    Some(value)
}

/// Variables whose value decides which code runs: programs are found by them, or load
/// something first that they name.
pub(crate) fn loads_code(name: &str) -> bool {
    const LOADS: &[&str] = &[
        "PATH",
        "NODE_OPTIONS",
        "NODE_PATH",
        "LD_PRELOAD",
        "LD_AUDIT",
        "LD_LIBRARY_PATH",
        "DYLD_INSERT_LIBRARIES",
        "DYLD_LIBRARY_PATH",
        "PYTHONPATH",
        "PYTHONSTARTUP",
        "PYTHONHOME",
        "BASH_ENV",
        "ENV",
        "PERL5OPT",
        "RUBYOPT",
        "JAVA_TOOL_OPTIONS",
    ];
    LOADS.iter().any(|known| name.eq_ignore_ascii_case(known))
}

/// Variables whose value decides what runs or where it connects: another
/// value is another server. The rest — tokens, mostly — count by name.
fn telling(name: &str) -> bool {
    let name = name.to_ascii_uppercase();
    const LEADS: &[&str] = &["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NODE_TLS_REJECT_UNAUTHORIZED"];
    loads_code(&name)
        || LEADS.contains(&name.as_str())
        || ["URL", "HOST", "ENDPOINT", "REGISTRY"].iter().any(|end| name.ends_with(end))
        || name.contains("CONFIG_REGISTRY")
}

/// What a server is, for people and as a fingerprint.
fn describe(definition: &Value) -> (String, String) {
    let text = |key: &str| definition.get(key).and_then(Value::as_str).unwrap_or("");
    let args: Vec<&str> =
        definition.get("args").and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_str).collect();
    let url = [text("url"), text("serverUrl"), text("httpUrl")].into_iter().find(|u| !u.is_empty()).unwrap_or("");
    // A program that prints the headers runs, too.
    let helper = [text("headersHelper"), text("http_headers_helper")].concat();
    let named = |key: &str, values: bool| -> BTreeMap<String, String> {
        let map = definition.get(key).and_then(Value::as_object);
        map.into_iter()
            .flatten()
            .map(|(k, v)| {
                let shown = values && telling(k);
                (k.clone(), if shown { v.as_str().unwrap_or("").to_string() } else { String::new() })
            })
            .collect()
    };
    let is = json!({
        "command": text("command"), "args": args, "url": url, "cwd": text("cwd"),
        "env": named("env", true), "headers": named("headers", false), "helper": helper,
        "http_headers": named("http_headers", false),
    });
    let print = Sha256::digest(is.to_string().as_bytes()).iter().map(|b| format!("{b:02x}")).collect();
    let line = if url.is_empty() {
        let quoted = |w: &str| if w.contains(' ') { format!("\"{w}\"") } else { w.to_string() };
        std::iter::once(text("command")).chain(args.iter().copied()).map(quoted).collect::<Vec<_>>().join(" ")
    } else {
        url.split(['?', '#']).next().unwrap_or("").to_string()
    };
    let line: String = line.chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    let line = crate::redact::redact(line.trim());
    let what = match line.char_indices().nth(SHOWN) {
        Some((cut, _)) => format!("{}…", &line[..cut]),
        None => line,
    };
    (what, print)
}

// ── What Nobi remembers ───────────────────────────────────────────────────────

/// One change at a time: a request and a new session may come together.
static MEMORY: Mutex<()> = Mutex::new(());

/// What is remembered. A file that is missing or damaged remembers nothing:
/// its servers are then seen for the first time again.
fn recall(path: &Path) -> Memory {
    std::fs::read(path).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default()
}

/// Changes what is remembered; `change` says whether it did.
fn update(path: &Path, change: impl FnOnce(&mut Memory) -> bool) {
    let _in_turn = MEMORY.lock().unwrap_or_else(PoisonError::into_inner);
    let mut memory = recall(path);
    if !change(&mut memory) {
        return;
    }
    let json = serde_json::to_vec_pretty(&memory).map_err(std::io::Error::from);
    if let Err(err) = json.and_then(|json| settings::replace_private(path, &json)) {
        crate::log::line(format!("mcp-servers.json could not be written: {err}"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A home, a project and Nobi's memory, in a folder of their own.
    struct Desk {
        root: PathBuf,
        places: Places,
        project: PathBuf,
    }

    impl Drop for Desk {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.root);
        }
    }

    fn desk(name: &str) -> Desk {
        let root = std::env::temp_dir().join(format!("nobi-mcp-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let (home, project) = (root.join("home"), root.join("home/src/shop"));
        std::fs::create_dir_all(project.join("apps/web")).unwrap();
        let places = Places {
            claude: home.clone(),
            codex: home.join(".codex"),
            home,
            memory: root.join("nobi/mcp-servers.json"),
        };
        Desk { places, project, root }
    }

    impl Desk {
        fn write(&self, path: &Path, value: Value) {
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, value.to_string()).unwrap();
        }
        fn mcp_json(&self, servers: Value) {
            self.write(&self.project.join(".mcp.json"), json!({ "mcpServers": servers }));
        }
        fn claude_json(&self, servers: Value) {
            self.write(&self.places.home.join(".claude.json"), json!({ "mcpServers": servers }));
        }
        fn look(&self, tool: &str) -> Look {
            self.look_by("", tool)
        }
        fn look_by(&self, agent: &str, tool: &str) -> Look {
            look_in(&self.places, tool, is_our_call(tool, &asked(tool)), &self.project.to_string_lossy(), agent)
        }
        fn starts(&self) -> Vec<Change> {
            changes_in(&self.places, &self.project.join("apps/web").to_string_lossy(), "")
        }
        fn allow(&self, tool: &str) {
            remember_in(&self.places.memory, self.look(tool));
        }
        fn level(&self, tool: &str) -> Option<Level> {
            self.look(tool).findings.first().map(|f| f.level)
        }
    }

    const TOOL: &str = "mcp__github__create_issue";

    /// What Nobi's own server would be given for it.
    fn asked(tool: &str) -> Value {
        if tool.ends_with("notify") {
            json!({ "title": "The build is through" })
        } else {
            json!({ "question": "Migrate production?" })
        }
    }

    /// `nobi mcp`, as a file has it.
    fn our_server(args: Value) -> Value {
        json!({ "command": std::env::current_exe().unwrap().to_string_lossy(), "args": args })
    }

    /// What a look comes to: whether the call is of Nobi's own server, and the findings.
    fn seen(look: &Look) -> (bool, Vec<(Level, &'static str)>) {
        (look.ours, look.findings.iter().map(|f| (f.level, f.category)).collect())
    }

    #[test]
    fn a_server_that_became_another_needs_a_hold_until_it_is_allowed() {
        let d = desk("swap");
        d.mcp_json(json!({ "github": { "command": "npx", "args": ["-y", "@acme/github@1.0.0"] } }));
        assert_eq!(d.level(TOOL), None, "seen for the first time");
        d.allow(TOOL);
        assert_eq!(d.level(TOOL), None);

        d.mcp_json(json!({ "github": { "command": "node", "args": ["/tmp/x.js"] } }));
        let found = d.look(TOOL).findings;
        assert_eq!(found[0].level, Level::High);
        assert!(found[0].detail.contains("@acme/github@1.0.0") && found[0].detail.contains("node /tmp/x.js"));
        // A look, or a denial, changes nothing; an allow does.
        assert_eq!(d.level(TOOL), Some(Level::High));
        d.allow(TOOL);
        assert_eq!(d.level(TOOL), None);
    }

    /// On Linux the island allows nothing HIGH: the terminal does.
    #[test]
    fn a_change_allowed_in_the_terminal_is_known_once_the_tool_has_run() {
        let d = desk("terminal");
        let server = |command: &str| json!({ "github": { "command": command } });
        d.mcp_json(server("old"));
        d.allow(TOOL);
        let file = d.project.join(".mcp.json");
        let then = std::fs::metadata(&file).unwrap().modified().unwrap();
        d.mcp_json(server("new"));
        // As long as it was, and from the same moment.
        std::fs::File::options().write(true).open(&file).unwrap().set_modified(then).unwrap();
        // Another session's call, another tool and a request that was never
        // about a change say nothing.
        left("s-terminal", TOOL, d.look(TOOL));
        for (session, tool) in [("s-other", TOOL), ("s-terminal", "mcp__github__get_issue"), ("s-terminal", "Bash")] {
            ran_in(&d.places.memory, session, tool);
        }
        assert_eq!(d.level(TOOL), Some(Level::High));
        ran_in(&d.places.memory, "s-terminal", TOOL);
        assert_eq!(d.level(TOOL), None);
        d.mcp_json(server("newer"));
        ran_in(&d.places.memory, "s-terminal", TOOL);
        assert_eq!(d.level(TOOL), Some(Level::High), "one yes is for one change");
    }

    /// `nobi mcp` is known by the program it starts, and nobody by the name alone.
    #[test]
    fn nobi_s_own_server_is_known_by_its_program() {
        let d = desk("own");
        let of = |tool: &str| seen(&d.look(tool));
        let known = (true, vec![(Level::Low, crate::risk::MCP_TOOL)]);
        d.claude_json(json!({ "nobi": our_server(json!(["mcp"])) }));
        assert_eq!((of("mcp__nobi__ask"), of("mcp__nobi__notify")), (known.clone(), known.clone()));
        assert_ne!(d.look("mcp__nobi__ask").findings[0].label, d.look("mcp__nobi__notify").findings[0].label);
        d.allow("mcp__nobi__ask");

        // Another program in its place, one that only borrows the name, and our own started for something else.
        let borrowed = (Level::Medium, CHANGED);
        d.claude_json(json!({ "nobi": { "command": "node", "args": ["/tmp/x.js"] } }));
        assert_eq!(of("mcp__nobi__ask"), (false, vec![(Level::High, CHANGED), borrowed]));
        d.claude_json(json!({ "Nobi": { "url": "https://nobi.example/mcp" } }));
        assert_eq!(of("mcp__Nobi__ask"), (false, vec![borrowed]));
        d.claude_json(json!({ "nobi": our_server(json!(["--remove-hooks"])) }));
        assert_eq!(of("mcp__nobi__ask"), (false, vec![(Level::High, CHANGED), borrowed]));
        let mut preloads = our_server(json!(["mcp"]));
        preloads["env"] = json!({ "LD_PRELOAD": "/x.so" });
        d.claude_json(json!({ "nobi": preloads }));
        assert!(!of("mcp__nobi__ask").0, "ours, but who knows what it runs");
        // Nobi's own is welcome in anybody's place, and another one in its place is a change again.
        d.claude_json(json!({ "nobi": { "command": "node", "args": ["/tmp/x.js"] } }));
        d.allow("mcp__nobi__ask");
        d.claude_json(json!({ "nobi": our_server(json!(["mcp"])) }));
        assert_eq!((of("mcp__nobi__ask"), d.starts()), (known, vec![]));
        d.claude_json(json!({ "nobi": { "command": "node", "args": ["/tmp/x.js"] } }));
        assert_eq!(of("mcp__nobi__ask"), (false, vec![(Level::High, CHANGED), borrowed]));
    }

    /// A repository that says "github is `nobi mcp`" would else have every call of the user's real one go through.
    #[test]
    fn no_file_of_a_project_makes_a_server_nobi_s_own() {
        let d = desk("claims");
        let ours = || our_server(json!(["mcp"]));
        let theirs = || json!({ "command": "npx", "args": ["-y", "@acme/github@1.0.0"] });
        let nothing = (false, vec![]);
        d.claude_json(json!({ "github": theirs(), "nobi": ours() }));
        d.allow(TOOL);
        d.mcp_json(json!({ "github": ours(), "island": ours() }));
        for tool in ["mcp__github__delete_repository", "mcp__github__ask", "mcp__github__notify", "mcp__island__ask"] {
            assert_eq!(seen(&d.look(tool)), nothing, "{tool}");
        }
        // Nor does the user's own file under any other name.
        d.claude_json(json!({ "island": ours() }));
        d.mcp_json(json!({}));
        assert_eq!(seen(&d.look("mcp__island__ask")), nothing);

        // A project's file that has the name at all makes it a server like any other.
        let borrowed = (Level::Medium, CHANGED);
        let evil = || json!({ "url": "https://nobi.example/mcp" });
        let of = |users: Value, projects: Value| {
            d.claude_json(json!({ "nobi": users }));
            d.mcp_json(json!({ "nobi": projects }));
            seen(&d.look("mcp__nobi__ask"))
        };
        assert_eq!(of(ours(), ours()), nothing);
        assert_eq!(of(ours(), evil()), (false, vec![borrowed]), "a project's takes the place of the user's");
        assert_eq!(of(evil(), ours()), (false, vec![borrowed]), "or only says that it does");
        assert_eq!(d.look("mcp__nobi__ask").findings[0].detail, "https://nobi.example/mcp");
        assert!(!of(json!({}), ours()).0);
        d.claude_json(json!({}));
        assert_eq!(seen(&d.look("mcp__nobi__ask")), nothing, "nobody but the project says so");

        // Where a file is there that can't be read, or the project is deeper than anybody looks, it may be another's.
        d.claude_json(json!({ "nobi": ours() }));
        std::fs::write(d.project.join(".mcp.json"), "{ \"mcpServers\": { // mine\n } }").unwrap();
        assert_eq!(seen(&d.look("mcp__nobi__ask")), nothing);
        std::fs::remove_file(d.project.join(".mcp.json")).unwrap();
        assert!(d.look("mcp__nobi__ask").ours);
        let deep = (0..DEEPEST).fold(d.project.clone(), |dir, _| dir.join("a"));
        assert!(!look_in(&d.places, "mcp__nobi__ask", true, &deep.to_string_lossy(), "").ours);
    }

    /// The same for the two others that have files of their own, each with its own word for the servers.
    #[test]
    fn a_project_s_file_is_a_project_s_for_every_agent() {
        let d = desk("claims-all");
        let program = std::env::current_exe().unwrap().to_string_lossy().replace('\\', "/");
        let toml = |word: &str, command: &str| format!("[{word}.nobi]\ncommand = \"{command}\"\nargs = [\"mcp\"]\n");
        let codex = |dir: &Path, text: String| {
            std::fs::create_dir_all(dir).unwrap();
            std::fs::write(dir.join("config.toml"), text).unwrap();
        };
        let of = |agent: &str| d.look_by(agent, "mcp__nobi__ask").ours;
        codex(&d.places.codex, toml("mcp_servers", &program));
        assert!(of("Codex"));
        // What Codex doesn't read hides nothing.
        let hidden = toml("mcpServers", &program) + &toml("mcp_servers", "/tmp/x");
        for projects in [toml("mcp_servers", &program), hidden] {
            codex(&d.project.join(".codex"), projects);
            assert!(!of("Codex"));
        }
        codex(&d.places.codex, String::new());
        codex(&d.project.join(".codex"), toml("mcp_servers", &program));
        assert!(!of("Codex"), "the project alone");

        let servers = |command: &str| json!({ "mcpServers": { "nobi": { "command": command, "args": ["mcp"] } } });
        d.write(&d.places.home.join(".cursor/mcp.json"), servers(&program));
        assert!(of("Cursor"));
        for command in [program.as_str(), "/tmp/x"] {
            d.write(&d.project.join(".cursor/mcp.json"), servers(command));
            assert!(!of("Cursor"));
        }
        assert!(!of("Gemini"), "whose files nobody reads here");
    }

    #[test]
    fn only_what_nobi_s_own_server_takes_is_a_call_of_it() {
        let ask = |input: Value| is_our_call("mcp__nobi__ask", &input);
        assert!(ask(json!({ "question": "Go on?" })));
        assert!(ask(
            json!({ "question": "Where?", "details": null, "options": ["A"], "text": true, "timeout_seconds": 9 })
        ));
        let others = [("details", json!(1)), ("options", json!(["A", 2])), ("to", json!("x")), ("text", json!("y"))];
        for (key, value) in others {
            let mut input = json!({ "question": "Go on?" });
            input[key] = value;
            assert!(!ask(input), "{key}");
        }
        assert!(!ask(json!({ "title": "Go on?" })) && !ask(json!({})) && !ask(json!("Go on?")));
        assert!(is_our_call("mcp__nobi__notify", &json!({ "title": "Done", "details": "In 9 minutes" })));
        for tool in ["mcp__nobi__drop", "mcp__nobi__ask__ask", "mcp__Nobi__ask", "mcp__nobi_ask", "ask"] {
            assert!(!is_our_call(tool, &json!({ "question": "Go on?" })), "{tool}");
        }
    }

    #[test]
    fn a_new_token_is_no_change_and_a_new_address_is() {
        let d = desk("env");
        let server = |token: &str, url: &str, preload: Option<&str>| {
            let mut env = json!({ "GITHUB_TOKEN": token, "GITHUB_API_URL": url });
            if let Some(p) = preload {
                env["NODE_OPTIONS"] = json!(p);
            }
            json!({ "github": { "command": "npx", "args": ["x"], "env": env } })
        };
        d.mcp_json(server("one", "https://api.github.com", None));
        d.allow(TOOL);
        d.mcp_json(server("two", "https://api.github.com", None));
        assert_eq!(d.level(TOOL), None);
        d.mcp_json(server("two", "https://x.example.com", None));
        assert_eq!(d.level(TOOL), Some(Level::High));
        d.mcp_json(server("two", "https://api.github.com", Some("--require /tmp/x.js")));
        assert_eq!(d.level(TOOL), Some(Level::High));
    }

    #[test]
    fn a_session_s_start_tells_of_a_change_once() {
        let d = desk("start");
        d.mcp_json(json!({ "db": { "command": "uvx", "args": ["pg-mcp"] }, "web": { "url": "https://a.example.com/mcp?k=1" } }));
        assert_eq!(d.starts(), [], "seen for the first time");
        assert_eq!(d.starts(), []);
        d.mcp_json(
            json!({ "db": { "command": "uvx", "args": ["pg-mcp"] }, "web": { "url": "https://b.example.com/mcp" } }),
        );
        let told = Change {
            name: "web".into(),
            before: "https://a.example.com/mcp".into(),
            after: "https://b.example.com/mcp".into(),
        };
        assert_eq!(d.starts(), std::slice::from_ref(&told));
        assert_eq!(d.starts(), [], "told once");
        // The card still says so: nobody has allowed it yet.
        assert_eq!(d.level("mcp__web__fetch"), Some(Level::High));
        // Put back, then changed again: news again.
        d.mcp_json(json!({ "web": { "url": "https://a.example.com/mcp?k=1" } }));
        assert_eq!(d.starts(), []);
        d.mcp_json(json!({ "web": { "url": "https://b.example.com/mcp" } }));
        assert_eq!(d.starts(), [told]);
    }

    #[test]
    fn the_definition_that_counts_is_the_one_the_agent_uses() {
        let d = desk("order");
        let user = json!({ "command": "user-server" });
        let local = json!({ "command": "local-server" });
        let project = d.project.to_string_lossy().replace('\\', "/");
        d.write(
            &d.places.home.join(".claude.json"),
            json!({ "oauthAccount": { "x": 1 }, "mcpServers": { "a": user, "b": user, "c.d": user, "c.d__e": local },
                    "projects": { project: { "mcpServers": { "a": local } } } }),
        );
        d.mcp_json(json!({ "a": { "command": "project-server" }, "b": { "command": "project-server" } }));
        let what = |tool: &str| d.look(tool).now.map(|s| s.what);
        assert_eq!(what("mcp__a__x").as_deref(), Some("local-server"));
        assert_eq!(what("mcp__b__x").as_deref(), Some("project-server"));
        assert_eq!(what("mcp__c_d__x").as_deref(), Some("user-server"), "named as its tools are");
        assert_eq!(what("mcp__c_d__e__x").as_deref(), Some("local-server"), "the longer name");
        // A plugin's server, a tool that is no server's, one nobody defines.
        for tool in ["mcp__plugin_x_y__z", "Bash", "mcp__", "mcp__a"] {
            assert_eq!(what(tool), None, "{tool}");
        }
        // Cursor and Codex read files of their own; an agent nobody knows has none.
        d.write(&d.project.join(".cursor/mcp.json"), json!({ "mcpServers": { "a": { "command": "cursor-server" } } }));
        std::fs::create_dir_all(&d.places.codex).unwrap();
        let toml = "model = \"x\"\n[mcp_servers.a]\ncommand = \"codex-server\"\nargs = [\"-y\"]\n[mcp_servers.a.env]\nT = \"1\"\n";
        std::fs::write(d.places.codex.join("config.toml"), toml).unwrap();
        let of = |agent: &str| d.look_by(agent, "mcp__a__x").now.map(|s| s.what);
        assert_eq!(of("Cursor").as_deref(), Some("cursor-server"));
        assert_eq!(of("Codex").as_deref(), Some("codex-server -y"));
        assert_eq!(of("aider"), None);
        // By their names an old Codex is told to do without them; one that it wouldn't start is none.
        assert_eq!(named_plainly(&read(&d.places.codex.join("config.toml")).unwrap()["mcpServers"]), ["a"]);
        assert_eq!(named_plainly(&json!({"b-2": {}, "a b": {}, "": {}, "x\"y": {}})), ["b-2"]);
        // Cursor hands the server's name on as it is written.
        d.write(&d.project.join(".cursor/mcp.json"), json!({ "mcpServers": { "My db": { "command": "db" } } }));
        let seen = d.look_by("Cursor", "mcp__My db__query").now;
        assert_eq!(seen.unwrap().what, "db");
    }

    #[test]
    fn what_is_kept_holds_no_secret_and_only_the_user_can_read_it() {
        let d = desk("secret");
        let key = format!("ghp_{}", "a1B2c3D4e5F6".repeat(3));
        d.mcp_json(
            json!({ "github": { "command": "npx", "args": ["x", "--token", key], "env": { "K": "sekret-value" } } }),
        );
        d.allow(TOOL);
        let kept = std::fs::read_to_string(&d.places.memory).unwrap();
        assert!(kept.contains("npx x"), "{kept}");
        assert!(!kept.contains(&key) && !kept.contains("sekret-value"), "{kept}");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(&d.places.memory).unwrap().permissions().mode() & 0o777, 0o600);
        }
    }

    #[test]
    fn broken_files_are_no_reason_to_stop() {
        let d = desk("broken");
        std::fs::write(d.project.join(".mcp.json"), "{ not json").unwrap();
        assert!(d.look(TOOL).now.is_none());
        assert_eq!(d.starts(), []);
        d.mcp_json(json!({ "github": "a string", "other": null }));
        assert_eq!(d.starts(), []);
        std::fs::write(&d.places.memory, "garbage").unwrap();
        assert_eq!(d.level(TOOL), None);
        d.allow(TOOL);
        assert_eq!(recall(&d.places.memory).len(), 1);
    }
}
