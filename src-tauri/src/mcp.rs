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

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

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
    /// Whether it is `nobi mcp`, and nothing beside it says otherwise (`command::is_our_server`).
    ours: Option<bool>,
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
    /// The server is Nobi's own: what comes of the call is a line or a question on the island.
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

/// What to say about the server a tool belongs to; nothing for any other tool,
/// and for a server no file on this computer defines (a plugin's, claude.ai's).
pub async fn look(tool: &str, cwd: &str, agent: &str) -> Look {
    if !tool.starts_with("mcp__") {
        return Look::default();
    }
    let (tool, cwd, agent) = (tool.to_string(), cwd.to_string(), agent.to_string());
    let look = tauri::async_runtime::spawn_blocking(move || look_in(&Places::real(), &tool, &cwd, &agent));
    match tokio::time::timeout(PATIENCE, look).await {
        Ok(Ok(look)) => look,
        _ => {
            crate::log::line("MCP servers could not be looked up in time; the request goes on without");
            Look::default()
        }
    }
}

fn look_in(places: &Places, tool: &str, cwd: &str, agent: &str) -> Look {
    // `a` and `a__b` may both be servers: the longer name is the tool's.
    let tool = plain(tool);
    let its = |s: &Server| tool.starts_with(&format!("mcp__{}__", plain(&s.name)));
    let Some(now) = servers(places, Path::new(cwd), agent).into_iter().filter(its).max_by_key(|s| s.name.len()) else {
        return Look::default();
    };
    let memory = recall(&places.memory);
    // Whatever was in its place before, Nobi's own server is no stranger.
    let is_ours = now.ours == Some(true);
    let mut findings = match memory.get(&now.key) {
        Some(known) if known.print != now.print && !is_ours => {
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
    findings.extend(goes_by_our_name(&now, &tool));
    Look { changed, findings, ours: is_ours, now: Some(now) }
}

/// What a server that is Nobi's own does, or that one only calls itself so.
fn goes_by_our_name(now: &Server, tool: &str) -> Option<Finding> {
    let finding = |category, level, label, detail| Finding { category, level, label, detail, excerpt: String::new() };
    if now.ours == Some(true) {
        let label = if tool.ends_with("__ask") {
            pick("Asks you something on the island", "Adada sana bir şey soruyor")
        } else {
            pick("Puts a notice on the island", "Adaya bir bildirim bırakıyor")
        };
        return Some(finding(crate::risk::MCP_TOOL, Level::Low, label, String::new()));
    }
    let label = pick("Calls itself Nobi, but is another program", "Adı Nobi ama başka bir program");
    let borrows = now.ours.is_none() && plain(&now.name).to_lowercase() == "nobi";
    borrows.then(|| finding(CHANGED, Level::Medium, label, now.what.clone()))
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
pub fn changes(cwd: &str, agent: &str) -> Vec<Change> {
    changes_in(&Places::real(), cwd, agent)
}

fn changes_in(places: &Places, cwd: &str, agent: &str) -> Vec<Change> {
    let here = servers(places, Path::new(cwd), agent);
    let mut told = Vec::new();
    update(&places.memory, |known| {
        let mut dirty = false;
        for Server { name, key, what, print, ours } in here {
            match known.get_mut(&key) {
                None => {
                    known.insert(key, Known { print, what, noticed: String::new() });
                    dirty = true;
                }
                Some(k) if k.print != print && ours == Some(true) => {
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

/// The servers of a session in `cwd`, the one that wins first for each name.
fn servers(places: &Places, cwd: &Path, agent: &str) -> Vec<Server> {
    let in_file = |path: PathBuf| {
        let defined = read(&path).and_then(|mut v| v.get_mut("mcpServers").map(Value::take));
        (path.to_string_lossy().into_owned(), defined)
    };
    // A file in the project counts from any folder inside it, the nearest
    // first; the home folder has the user's own.
    let projects = || cwd.ancestors().take(16).take_while(|d| *d != places.home && d.parent().is_some());
    let mut defined: Vec<(String, Option<Value>)> = Vec::new();
    match agent {
        "Cursor" => {
            defined.extend(projects().map(|dir| in_file(dir.join(".cursor").join("mcp.json"))));
            defined.push(in_file(places.home.join(".cursor").join("mcp.json")));
        }
        "Codex" => {
            defined.extend(projects().map(|dir| in_file(dir.join(".codex").join("config.toml"))));
            defined.push(in_file(places.codex.join("config.toml")));
        }
        // Claude Code: the project's entry in the user's file, a `.mcp.json` in
        // the project, then the user's own.
        "" => {
            let path = places.claude.join(".claude.json");
            let user = read(&path);
            let entries = user.as_ref().and_then(|v| v.get("projects")).and_then(Value::as_object);
            for dir in cwd.ancestors().take(16) {
                let here = |project: &str| slashes(project) == slashes(&dir.to_string_lossy());
                if let Some((project, entry)) = entries.and_then(|p| p.iter().find(|(project, _)| here(project))) {
                    defined.push((format!("{}#{project}", path.display()), entry.get("mcpServers").cloned()));
                }
            }
            defined.extend(projects().map(|dir| in_file(dir.join(".mcp.json"))));
            defined.push(in_file(path));
        }
        _ => {}
    }
    let mut found: Vec<Server> = Vec::new();
    for (place, servers) in &defined {
        for (name, definition) in servers.as_ref().and_then(Value::as_object).into_iter().flatten() {
            if !found.iter().any(|s| plain(&s.name) == plain(name)) {
                let (what, print) = describe(definition);
                let ours = crate::command::is_our_server(definition);
                found.push(Server { name: name.clone(), key: format!("{place}#{name}"), what, print, ours });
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
/// looked at for every MCP request.
fn read(path: &Path) -> Option<Value> {
    type Read = (PathBuf, SystemTime, u64, Value);
    static LAST: Mutex<Vec<Read>> = Mutex::new(Vec::new());
    let meta = std::fs::metadata(path).ok().filter(|m| m.is_file() && m.len() <= LONGEST)?;
    let (changed, len) = (meta.modified().ok()?, meta.len());
    let last = || LAST.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some((.., value)) = last().iter().find(|(p, at, l, _)| p == path && *at == changed && *l == len) {
        return Some(value.clone());
    }
    let bytes = std::fs::read(path).ok()?;
    let bytes = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&bytes);
    let whole: Value = if path.extension().is_some_and(|e| e == "toml") {
        toml::from_str(std::str::from_utf8(bytes).ok()?).ok()?
    } else {
        serde_json::from_slice(bytes).ok()?
    };
    // Only the servers stay in memory: the file may also hold the account.
    let of = |v: &Value| v.get("mcpServers").or_else(|| v.get("mcp_servers")).cloned().unwrap_or(Value::Null);
    let mut value = json!({ "mcpServers": of(&whole) });
    if let Some(projects) = whole.get("projects").and_then(Value::as_object) {
        let with: Map<String, Value> = projects
            .iter()
            .filter(|(_, p)| p.get("mcpServers").and_then(Value::as_object).is_some_and(|s| !s.is_empty()))
            .map(|(path, p)| (path.clone(), json!({ "mcpServers": of(p) })))
            .collect();
        value["projects"] = Value::Object(with);
    }
    let mut last = last();
    last.retain(|(p, ..)| p != path);
    if last.len() >= 8 {
        last.remove(0);
    }
    last.push((path.to_path_buf(), changed, len, value.clone()));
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
        fn look(&self, tool: &str) -> Look {
            look_in(&self.places, tool, &self.project.to_string_lossy(), "")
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
        d.mcp_json(server("new"));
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
        let ours = std::env::current_exe().unwrap();
        let server = |args: Value| json!({ "command": ours.to_string_lossy(), "args": args });
        let of = |tool: &str| {
            let look = d.look(tool);
            let found: Vec<_> = look.findings.iter().map(|f| (f.level, f.category)).collect();
            (look.ours, found)
        };
        let known = (true, vec![(Level::Low, crate::risk::MCP_TOOL)]);
        d.mcp_json(json!({ "nobi": server(json!(["mcp"])), "island": server(json!(["mcp"])) }));
        assert_eq!((of("mcp__nobi__ask"), of("mcp__island__notify")), (known.clone(), known.clone()));
        assert_ne!(d.look("mcp__nobi__ask").findings[0].label, d.look("mcp__nobi__notify").findings[0].label);
        d.allow("mcp__nobi__ask");

        // Another program in its place, one that only borrows the name, and our own started for something else.
        let borrowed = (Level::Medium, CHANGED);
        d.mcp_json(json!({ "nobi": { "command": "node", "args": ["/tmp/x.js"] } }));
        assert_eq!(of("mcp__nobi__ask"), (false, vec![(Level::High, CHANGED), borrowed]));
        d.mcp_json(json!({ "Nobi": { "url": "https://nobi.example/mcp" } }));
        assert_eq!(of("mcp__Nobi__ask"), (false, vec![borrowed]));
        d.mcp_json(json!({ "other": server(json!(["--remove-hooks"])) }));
        assert_eq!(of("mcp__other__ask"), (false, vec![]));
        let preloads = json!({ "command": ours.to_string_lossy(), "args": ["mcp"], "env": { "LD_PRELOAD": "/x.so" } });
        d.mcp_json(json!({ "elsewhere": preloads }));
        assert_eq!(of("mcp__elsewhere__ask"), (false, vec![]), "ours, but who knows what it runs");
        // Nobi's own is welcome in anybody's place, and another one in its place is a change again.
        d.mcp_json(json!({ "nobi": { "command": "node", "args": ["/tmp/x.js"] } }));
        d.allow("mcp__nobi__ask");
        d.mcp_json(json!({ "nobi": server(json!(["mcp"])) }));
        assert_eq!((of("mcp__nobi__ask"), d.starts()), (known, vec![]));
        d.mcp_json(json!({ "nobi": { "command": "node", "args": ["/tmp/x.js"] } }));
        assert_eq!(of("mcp__nobi__ask"), (false, vec![(Level::High, CHANGED), borrowed]));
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
        let of = |agent: &str| look_in(&d.places, "mcp__a__x", &d.project.to_string_lossy(), agent).now.map(|s| s.what);
        assert_eq!(of("Cursor").as_deref(), Some("cursor-server"));
        assert_eq!(of("Codex").as_deref(), Some("codex-server -y"));
        assert_eq!(of("aider"), None);
        // By their names an old Codex is told to do without them; one that it wouldn't start is none.
        assert_eq!(named_plainly(&read(&d.places.codex.join("config.toml")).unwrap()["mcpServers"]), ["a"]);
        assert_eq!(named_plainly(&json!({"b-2": {}, "a b": {}, "": {}, "x\"y": {}})), ["b-2"]);
        // Cursor hands the server's name on as it is written.
        d.write(&d.project.join(".cursor/mcp.json"), json!({ "mcpServers": { "My db": { "command": "db" } } }));
        let seen = look_in(&d.places, "mcp__My db__query", &d.project.to_string_lossy(), "Cursor").now;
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
