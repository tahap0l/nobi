// User-level hook installation for every agent but Claude Code: entries in the
// agent's own settings, a file of Nobi's own (a hook file, a plugin) or one entry
// in a shared file; `agent_hooks/table.rs` says which. Like Claude's installer,
// this previews a merge in the file's own layout, backs up the original and
// writes exactly the previewed bytes, only while the file still holds what the
// preview was made from, so unrelated settings are never silently overwritten.
// Removing takes out Nobi's own commands and nothing else.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::{json, Value};

use crate::hooks::{self, Change, Sum};
use crate::i18n::say;
use crate::settings;

mod led;
mod lines;
mod table;
mod yaml;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Provider {
    Codex,
    Cursor,
    /// Gemini CLI: its requests are only shown, as no hook can answer them; its
    /// calls can be refused, or asked about in its own window.
    Gemini,
    /// Qwen Code: answered, like Codex, and asked about what it wouldn't ask.
    Qwen,
    /// GitHub Copilot CLI: through a hook file of Nobi's own.
    Copilot,
    /// Google Antigravity: asks in its own window; its calls can be refused, through one
    /// named entry in its hooks file.
    Antigravity,
    /// Amp: its calls can be refused, through a plugin of Nobi's own.
    Amp,
    /// OpenCode: through a plugin of Nobi's own.
    Opencode,
    /// Kilo Code and MiMo Code: made from OpenCode, and connected by the same plugin.
    Kilo,
    Mimo,
    /// Pi: through an extension of Nobi's own.
    Pi,
    /// Oh My Pi, made from Pi, and DeepSeek Harness: answered, through a plugin of Nobi's own.
    Omp,
    Dsh,
    /// Hermes and Cline: ask in their own window; their calls can be refused, through a plugin of Nobi's own.
    Hermes,
    Cline,
    /// Grok Build in the terminal: asks in its own window; its calls can be refused.
    Grok,
    /// CodeBuddy Code: answered.
    Codebuddy,
    /// ZCode: answered.
    Zcode,
    /// Kimi Code, Mistral Vibe, Command Code and Goose: their requests are nobody's but
    /// theirs, their calls can be refused.
    Kimi,
    Vibe,
    Commandcode,
    Goose,
    /// MiniMax Code: asks in its own window; its calls can be refused.
    Minimax,
    /// Deep Agents Code: answered.
    Deepagents,
    /// Qoder, Kiro and Devin: answered, by their makers' documents.
    Qoder,
    Kiro,
    Devin,
    /// Factory Droid, Auggie, Crush, Junie and Trae: their calls can be refused, by their
    /// makers' documents.
    Droid,
    Auggie,
    Crush,
    Junie,
    Trae,
    /// Any other tool with Claude Code's hooks, by the name and the file the user gave it:
    /// shown, and never answered.
    Other(&'static Tool),
}

/// A tool of the user's (`Settings::other_agents`).
#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Tool {
    /// What its sessions are called on the island: what the relay takes for one (`agent_tag`
    /// in hook/src/main.rs).
    pub name: String,
    /// The settings file it reads its hooks from.
    pub file: String,
}

impl Tool {
    /// 1 to 24 of a–z, 0–9 and `-`, not starting with `-`, and no name that Nobi answers to.
    pub fn is_sound(&self) -> bool {
        const TAKEN: &[&str] = &["claude", "claude-code", "claude-desktop", "codex", "cursor", "chatgpt", "nobi"];
        let name = &self.name;
        (1..=24).contains(&name.len())
            && !name.starts_with('-')
            && name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
            && !TAKEN.contains(&name.as_str())
            && self.path().is_absolute()
            && self.file.len() <= 1024
            && !self.file.chars().any(char::is_control)
    }

    /// The file, also as people write it: `~/.my-tool/settings.json`.
    fn path(&self) -> PathBuf {
        match self.file.strip_prefix("~/").or_else(|| self.file.strip_prefix("~\\")) {
            Some(below) => crate::sys::home().join(below),
            None => PathBuf::from(&self.file),
        }
    }
}

/// The user's tools, each once for as long as Nobi runs: there are a handful in a lifetime.
static TOOLS: Mutex<Vec<&'static Tool>> = Mutex::new(Vec::new());

/// The user's tools are these now.
pub fn tools_are(tools: &[Tool]) {
    let mut kept = TOOLS.lock().unwrap_or_else(PoisonError::into_inner);
    let now = tools.iter().map(|tool| {
        let known = kept.iter().find(|have| **have == tool).copied();
        known.unwrap_or_else(|| Box::leak(Box::new(tool.clone())))
    });
    *kept = now.collect();
}

/// Every one of them.
pub fn tools() -> Vec<Provider> {
    TOOLS.lock().unwrap_or_else(PoisonError::into_inner).iter().map(|tool| Provider::Other(tool)).collect()
}

/// How a page names one of them.
const OTHER: &str = "other:";

impl Serialize for Provider {
    fn serialize<S: Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        match self {
            Self::Other(tool) => to.collect_str(&format_args!("{OTHER}{}", tool.name)),
            known => to.serialize_str(known.name()),
        }
    }
}

impl<'de> Deserialize<'de> for Provider {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        let name = String::deserialize(from)?;
        let known = match name.strip_prefix(OTHER) {
            Some(name) => tools().into_iter().find(|tool| tool.name() == name),
            None => Provider::all().find(|provider| provider.name() == name),
        };
        known.ok_or_else(|| serde::de::Error::custom("no agent is called that"))
    }
}

/// How an agent's connection is kept on disk.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Shape {
    /// Entries merged into the agent's own hooks or settings file.
    Merged,
    /// A file that is Nobi's alone: written whole, removed whole.
    Owned,
    /// One entry under Nobi's name in a file other tools share.
    Named,
    /// Tables in the agent's own TOML file (`lines.rs`).
    Lines,
    /// A line in the agent's own YAML file that leads to a program of Nobi's (`led.rs`).
    Led,
}

/// First line of a plugin Nobi wrote: how it knows the file is its own.
const PLUGIN_MARK: &str = "// nobi-plugin";
/// Nobi's entry in Antigravity's hooks file.
const NAMED_KEY: &str = "nobi";

/// Qwen Code's events that take no matcher (its hooks reference, "Matcher Patterns").
const QWEN_NO_MATCHER: &[&str] = &["UserPromptSubmit", "Stop"];

impl Provider {
    /// Every agent there is a connection for.
    pub fn all() -> impl Iterator<Item = Provider> {
        table::ROWS.iter().map(|row| row.provider)
    }

    fn row(self) -> &'static table::Row {
        table::ROWS.iter().find(|row| row.provider == self).expect("every agent has a row")
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Other(tool) => &tool.name,
            _ => self.row().name,
        }
    }

    /// What people call it.
    pub fn title(self) -> &'static str {
        match self {
            Self::Other(tool) => &tool.name,
            _ => self.row().title,
        }
    }

    /// The words on the relay's command line that say whose event it is.
    pub fn told_by(self) -> Vec<&'static str> {
        match self {
            Self::Other(tool) => vec!["--agent", tool.name.as_str()],
            _ => vec![self.name()],
        }
    }

    fn shape(self) -> Shape {
        match self {
            Self::Other(_) => Shape::Merged,
            _ => self.row().shape,
        }
    }

    pub(crate) fn events(self) -> &'static [(&'static str, u64)] {
        match self {
            Self::Other(_) => table::OF_OTHERS,
            _ => self.row().events,
        }
    }

    fn settings_path(self) -> PathBuf {
        match self {
            Self::Other(tool) => tool.path(),
            _ => (self.row().file)(),
        }
    }

    /// Where in the file the events are: a word for each step down to them.
    fn place(self) -> &'static [&'static str] {
        if self == Self::Zcode {
            &["hooks", "events"]
        } else {
            &["hooks"]
        }
    }

    /// What a hook calls the time it gets.
    fn time_key(self) -> &'static str {
        if self == Self::Zcode {
            "timeoutMs"
        } else {
            "timeout"
        }
    }

    /// A hook stands in its event's list as it is, with no group around it.
    fn is_flat(self) -> bool {
        matches!(self, Self::Cursor | Self::Crush)
    }

    /// Whether `settings` switch all the hooks in them off.
    fn is_off(self, settings: &Value) -> bool {
        match self {
            Self::Zcode => settings["hooks"]["enabled"] != json!(true),
            Self::Minimax => settings["enabled"] != json!(true),
            _ => false,
        }
    }

    /// How a hook is written in the agent's TOML file.
    fn form(self) -> lines::Form {
        if self == Self::Vibe {
            lines::Form { event: "type", named: true }
        } else {
            lines::Form { event: "event", named: false }
        }
    }
}

/// The folder an environment variable moves an agent's own to.
fn moved(var: &str) -> Option<PathBuf> {
    std::env::var_os(var).filter(|path| Path::new(path).is_absolute()).map(PathBuf::from)
}

/// The folder an agent keeps its own things in, beside its settings.
pub fn folder_of(provider: Provider) -> PathBuf {
    provider.settings_path().parent().map(PathBuf::from).unwrap_or_default()
}

/// Codex's folder.
pub fn codex_home() -> PathBuf {
    moved("CODEX_HOME").unwrap_or_else(|| crate::sys::home().join(".codex"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub provider: Provider,
    pub installed: bool,
    pub settings_path: String,
    pub hook_path: String,
    pub hook_ready: bool,
    pub events: Vec<String>,
    pub stale: bool,
    /// The agent's file is there but couldn't be read or parsed: whether
    /// Nobi's entries are in it is unknown (`hooks::HookStatus::read_error`).
    pub read_error: Option<String>,
    /// The file can't be read as settings, but names Nobi's relay: it was connected.
    pub mentions_us: bool,
    /// The agent seems to be on this computer (found.rs).
    pub found: bool,
}

pub use hooks::HookPreview as Preview;

fn command(provider: Provider, event: &str) -> String {
    let run = relay_command(provider, event);
    // Copilot CLI takes a hook that fails for a no. A relay that is gone — Nobi
    // removed without its connection — must not refuse every call.
    match provider {
        Provider::Copilot if cfg!(windows) => format!("try {{ {run} }} catch {{ }}; exit 0"),
        Provider::Copilot => format!("{run} || true"),
        _ => run,
    }
}

/// The relay, for this agent and event.
fn relay_command(provider: Provider, event: &str) -> String {
    let path = settings::hook_exe_path();
    let exe = path.to_string_lossy();
    #[cfg(windows)]
    let quoted = match provider {
        // Codex and Gemini CLI execute hooks through PowerShell on native
        // Windows, and Qwen Code is told to (`shell` in its entry). A quoted
        // path by itself is a string expression, not a command.
        Provider::Codex | Provider::Gemini | Provider::Qwen | Provider::Copilot => {
            format!("& '{}'", exe.replace('\'', "''"))
        }
        // Antigravity's shell on Windows isn't documented, nor is that of most others;
        // this form runs in both cmd and PowerShell-free shells, and Grok Build makes a
        // program of it in PowerShell. The plugins never use it.
        _ => format!("\"{}\"", exe.replace('\\', "/")),
    };
    #[cfg(not(windows))]
    let quoted = format!("'{}'", exe.replace('\'', r"'\''"));
    format!("{quoted} {} {event}", provider.told_by().join(" "))
}

/// The hooks of one entry: a Codex, Gemini or Qwen matcher group's `hooks`, or Cursor's and Crush's entry itself.
fn hooks_of(provider: Provider, entry: &Value) -> &[Value] {
    if provider.is_flat() {
        return std::slice::from_ref(entry);
    }
    entry.get("hooks").and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default()
}

fn entry_is_ours(provider: Provider, event: &str, entry: &Value) -> bool {
    hooks_of(provider, entry).iter().any(|hook| hook_is_ours(provider, event, hook))
}

/// Runs the relay (see `hooks::runs_relay`) for this agent and event.
fn hook_is_ours(provider: Provider, event: &str, hook: &Value) -> bool {
    hook.get("command").and_then(Value::as_str).is_some_and(|command| {
        hooks::runs_relay(command) && command.ends_with(&format!(" {} {event}", provider.told_by().join(" ")))
    })
}

fn hook_is_stale(provider: Provider, event: &str, hook: &Value) -> bool {
    hook_is_ours(provider, event, hook)
        && (hook["command"].as_str() != Some(command(provider, event).as_str())
            || hook[provider.time_key()].as_u64()
                != provider.events().iter().find_map(|(name, timeout)| (*name == event).then_some(*timeout))
            // Without it Qwen Code would run the PowerShell command in its default shell.
            || (cfg!(windows) && provider == Provider::Qwen && hook["shell"].as_str() != Some("powershell")))
}

/// `list` without Nobi's commands; None when none was there. A Codex, Gemini or Qwen
/// group loses only our commands, and goes only when nothing else was in it.
fn strip_ours(provider: Provider, event: &str, list: &[Value]) -> Option<Vec<Value>> {
    let mut found = false;
    let kept = list
        .iter()
        .filter_map(|entry| {
            if provider.is_flat() {
                let ours = hook_is_ours(provider, event, entry);
                found |= ours;
                return (!ours).then(|| entry.clone());
            }
            let Some(hooks) = entry.get("hooks").and_then(Value::as_array) else { return Some(entry.clone()) };
            let others: Vec<Value> = hooks.iter().filter(|h| !hook_is_ours(provider, event, h)).cloned().collect();
            if others.len() == hooks.len() {
                return Some(entry.clone());
            }
            found = true;
            if others.is_empty() {
                return None;
            }
            let mut entry = entry.clone();
            entry["hooks"] = Value::Array(others);
            Some(entry)
        })
        .collect();
    found.then_some(kept)
}

/// The file with Nobi's entries for every event (`install`) or none. Other
/// entries stay where they are, keys keep their order, and a value that is not
/// the shape we would write into is refused, never overwritten.
fn merged(provider: Provider, existing: &Value, install: bool) -> Result<Value, String> {
    if provider.shape() != Shape::Merged {
        return Ok(existing.clone());
    }
    let [key, within @ ..] = provider.place() else { return Ok(existing.clone()) };
    if let [within] = within {
        return switched_on(provider, existing, (key, within), install);
    }
    merged_in(provider, existing, key, install)
}

/// ZCode has its events one step down, beside a switch for all of them.
fn switched_on(
    provider: Provider,
    existing: &Value,
    (key, within): (&str, &str),
    install: bool,
) -> Result<Value, String> {
    let before = match existing.get(key) {
        Some(value @ Value::Object(_)) => value.clone(),
        None | Some(Value::Null) => json!({}),
        Some(_) if !install => return Ok(existing.clone()),
        Some(_) => return Err(crate::hooks::not_an_object(key)),
    };
    let after = merged_in(provider, &before, within, install)?;
    if after == before && (!install || before["enabled"] == json!(true)) {
        return Ok(existing.clone());
    }
    let mut root = existing.as_object().cloned().unwrap_or_default();
    let mut hooks = after.as_object().cloned().unwrap_or_default();
    if install {
        hooks.insert("enabled".into(), json!(true));
    } else if hooks.keys().all(|key| key == "enabled") {
        // Nothing is left for it to switch.
        root.shift_remove(key);
        return Ok(Value::Object(root));
    }
    root.insert(key.into(), Value::Object(hooks));
    Ok(Value::Object(root))
}

/// `merged` for the events under `key`.
fn merged_in(provider: Provider, existing: &Value, key: &str, install: bool) -> Result<Value, String> {
    let mut root = existing.as_object().cloned().unwrap_or_default();
    let original = match root.get(key) {
        Some(Value::Object(map)) => Some(map.clone()),
        None | Some(Value::Null) => None,
        // Somebody else's value; none of ours can be in it.
        Some(_) if !install => return Ok(existing.clone()),
        Some(_) => {
            return Err(crate::hooks::not_an_object(key));
        }
    };
    let mut hooks = original.clone().unwrap_or_default();
    let mut touched: Vec<String> = Vec::new();
    let names: Vec<String> = hooks.keys().cloned().collect();
    for name in names {
        let stripped = hooks.get(&name).and_then(Value::as_array).and_then(|list| strip_ours(provider, &name, list));
        if let Some(list) = stripped {
            hooks.insert(name.clone(), Value::Array(list));
            touched.push(name);
        }
    }
    if install {
        for (event, timeout) in provider.events() {
            let entry = match provider {
                // `*` matches every tool and every trigger; the name is what
                // Gemini CLI's `/hooks` lists and turns off.
                Provider::Gemini => json!({
                    "matcher": "*",
                    "hooks": [{
                        "name": "nobi",
                        "type": "command",
                        "command": command(provider, event),
                        "timeout": timeout
                    }]
                }),
                Provider::Qwen => {
                    let mut hook = json!({
                        "name": "nobi",
                        "type": "command",
                        "command": command(provider, event),
                        "timeout": timeout
                    });
                    // The command is written for PowerShell there (`command`).
                    if cfg!(windows) {
                        hook["shell"] = json!("powershell");
                    }
                    let mut group = json!({ "hooks": [hook] });
                    if !QWEN_NO_MATCHER.contains(event) {
                        group["matcher"] = json!("*");
                    }
                    group
                }
                Provider::Cursor => json!({
                    "command": command(provider, event),
                    "timeout": timeout,
                    // Permission hooks must never silently run the tool if the
                    // relay crashes or times out: they stay fail-closed. Whenever
                    // Nobi gives no decision (closed, paused, handed back,
                    // timed out, input it could not read) the relay answers
                    // `ask`, so Cursor asks the user itself instead of blocking.
                    "failClosed": *timeout == 120
                }),
                Provider::Crush => json!({ "command": command(provider, event), "timeout": timeout }),
                _ => group(provider, event, *timeout),
            };
            match hooks.get_mut(*event) {
                Some(Value::Array(list)) => list.push(entry),
                None | Some(Value::Null) => {
                    hooks.insert((*event).to_string(), Value::Array(vec![entry]));
                }
                Some(_) => {
                    return Err(crate::hooks::not_a_list(&format!("{key}.{event}")));
                }
            }
            touched.push((*event).to_string());
        }
    }
    let had_ours = !touched.is_empty();
    for name in touched {
        if hooks.get(&name).and_then(Value::as_array).is_some_and(Vec::is_empty) {
            hooks.shift_remove(&name);
        }
    }
    match original {
        Some(before) if hooks.is_empty() && !before.is_empty() => {
            root.shift_remove(key);
        }
        Some(before) if before == hooks => {}
        _ if hooks.is_empty() => {}
        _ => {
            root.insert(key.into(), Value::Object(hooks));
        }
    }
    match provider {
        Provider::Cursor | Provider::Trae if install => {
            root.entry("version").or_insert(json!(1));
        }
        // Without it nothing in the file runs.
        Provider::Minimax if install => {
            root.insert("enabled".into(), json!(true));
        }
        // Nothing is left for it to switch.
        Provider::Minimax if had_ours && !root.contains_key(key) => {
            root.shift_remove("enabled");
        }
        Provider::Trae if had_ours && !root.contains_key(key) => {
            root.shift_remove("version");
        }
        _ => {}
    }
    Ok(Value::Object(root))
}

/// A hook as Claude Code's format has it: a group with one command, for whatever comes.
fn group(provider: Provider, event: &str, timeout: u64) -> Value {
    let mut hook = json!({ "type": "command", "command": command(provider, event) });
    hook[provider.time_key()] = json!(timeout);
    json!({ "hooks": [hook] })
}

fn snapshot(path: &Path) -> Result<(Value, Option<Vec<u8>>), String> {
    let bytes = hooks::settings_bytes(path)?;
    let value = hooks::parse_settings(bytes.as_deref().unwrap_or_default(), &path.display().to_string())?;
    Ok((value, bytes))
}

/// The events of `settings` with an entry of ours, and whether one is stale.
fn installed_events(provider: Provider, settings: &Value) -> (Vec<String>, bool) {
    let mut events = Vec::new();
    let mut stale = false;
    let at = provider.place().iter().try_fold(settings, |at, key| at.get(*key));
    // ZCode's and MiniMax Code's hooks all stand still while they are switched off.
    if provider.is_off(settings) {
        return (events, stale);
    }
    if let Some(hooks) = at.and_then(Value::as_object) {
        for (event, list) in hooks {
            let ours: Vec<&Value> =
                list.as_array().into_iter().flatten().filter(|entry| entry_is_ours(provider, event, entry)).collect();
            if ours.is_empty() {
                continue;
            }
            events.push(event.clone());
            stale |= ours
                .iter()
                .any(|entry| hooks_of(provider, entry).iter().any(|hook| hook_is_stale(provider, event, hook)));
        }
    }
    (events, stale)
}

/// The file Nobi writes whole for `provider`: a hook file, or the plugin that Amp,
/// OpenCode and those made from it load. The relay's path is part of it, so a moved
/// relay shows as out of date.
fn owned_file(provider: Provider) -> Vec<u8> {
    let relay = settings::hook_exe_path();
    // A JSON string is a JavaScript string: the path can't end the literal.
    let relay_js = Value::String(relay.to_string_lossy().into_owned()).to_string();
    match provider {
        Provider::Amp => AMP_PLUGIN.replace("__RELAY__", &relay_js).into_bytes(),
        Provider::Opencode => OPENCODE_PLUGIN.replace("__RELAY__", &relay_js).into_bytes(),
        Provider::Kilo | Provider::Mimo => opencodes_plugin_for(provider).replace("__RELAY__", &relay_js).into_bytes(),
        Provider::Pi => PI_PLUGIN.replace("__RELAY__", &relay_js).into_bytes(),
        Provider::Omp => OMP_PLUGIN.replace("__RELAY__", &relay_js).into_bytes(),
        Provider::Cline => CLINE_PLUGIN.replace("__RELAY__", &relay_js).into_bytes(),
        Provider::Kiro => {
            let hook = |(event, timeout): &(&str, u64)| {
                json!({
                    "name": format!("nobi-{event}"),
                    "trigger": event,
                    "action": { "type": "command", "command": command(provider, event) },
                    "timeout": timeout,
                    "enabled": true
                })
            };
            let hooks: Vec<Value> = provider.events().iter().map(hook).collect();
            file_of(&json!({ "version": "v1", "hooks": hooks }))
        }
        Provider::Grok | Provider::Goose => {
            let groups = provider
                .events()
                .iter()
                .map(|(event, timeout)| ((*event).to_string(), json!([group(provider, event, *timeout)])));
            file_of(&json!({ "hooks": groups.collect::<serde_json::Map<_, _>>() }))
        }
        _ => {
            let shell = if cfg!(windows) { "powershell" } else { "bash" };
            let mut hooks = serde_json::Map::new();
            for (event, timeout) in provider.events() {
                let mut hook = serde_json::Map::new();
                hook.insert("type".into(), json!("command"));
                hook.insert(shell.into(), json!(command(provider, event)));
                hook.insert("timeoutSec".into(), json!(timeout));
                hooks.insert((*event).into(), json!([hook]));
            }
            file_of(&json!({ "version": 1, "hooks": hooks }))
        }
    }
}

fn file_of(value: &Value) -> Vec<u8> {
    let mut text = serde_json::to_string_pretty(value).unwrap_or_default();
    text.push('\n');
    text.into_bytes()
}

/// OpenCode's plugin as Kilo Code and MiMo Code load it. Both were made from OpenCode 1 and
/// kept what a plugin is given there; the file is told whose it is, and MiMo Code, which
/// doesn't say in its environment that it is like OpenCode 1, is given that half alone.
fn opencodes_plugin_for(provider: Provider) -> String {
    let (name, title) = (provider.name(), provider.title());
    let mut text = OPENCODE_PLUGIN.replace("OpenCode", title).replace("\"opencode\"", &format!("\"{name}\""));
    text = text.replacen(&format!("{PLUGIN_MARK} opencode"), &format!("{PLUGIN_MARK} {name}"), 1);
    if provider == Provider::Mimo {
        text = text.replace("export default isFirst ? first : { id: \"nobi\", setup }", "export default first");
    }
    text
}

/// Copilot CLI's command without what keeps it from failing (`command`).
fn bare(command: &str) -> &str {
    let run = command.strip_suffix(" || true").unwrap_or(command);
    run.strip_prefix("try { ").and_then(|run| run.strip_suffix(" } catch { }; exit 0")).unwrap_or(run)
}

/// Whether a file at an owned path is one Nobi wrote (any version of it).
fn owned_is_ours(provider: Provider, bytes: &[u8]) -> bool {
    let text = String::from_utf8_lossy(settings::strip_bom(bytes));
    if matches!(provider, Provider::Grok | Provider::Goose | Provider::Kiro) {
        let tag = format!(" {} ", provider.name());
        let Ok(value) = serde_json::from_str::<Value>(&text) else { return false };
        let mut commands = Vec::new();
        commands_in(&value, &mut commands);
        return !commands.is_empty() && commands.iter().all(|c| hooks::runs_relay(c) && c.contains(&tag));
    }
    if provider != Provider::Copilot {
        return text.lines().next().is_some_and(|line| line.trim_end() == format!("{PLUGIN_MARK} {}", provider.name()));
    }
    // Every command in it runs the relay for Copilot, and there is one.
    let Ok(value) = serde_json::from_str::<Value>(&text) else { return false };
    let Some(hooks) = value.get("hooks").and_then(Value::as_object) else { return false };
    let mut any = false;
    for (event, list) in hooks {
        let Some(list) = list.as_array() else { return false };
        for hook in list {
            let commands: Vec<&str> =
                ["bash", "powershell", "command"].iter().filter_map(|key| hook.get(*key)?.as_str()).collect();
            let ours = |c: &&str| {
                let run = bare(c);
                hooks::runs_relay(run) && run.ends_with(&format!(" copilot {event}"))
            };
            if commands.is_empty() || !commands.iter().all(ours) {
                return false;
            }
            any = true;
        }
    }
    any
}

fn foreign_file(path: &Path) -> String {
    say!(
        "{path} isn't a file Nobi wrote — Nobi won't overwrite it.",
        "{path} Nobi'nin yazdığı bir dosya değil — Nobi üzerine yazmayacak.",
        path = path.display()
    )
}

/// Every `command` anywhere inside `value`.
fn commands_in<'a>(value: &'a Value, found: &mut Vec<&'a str>) {
    match value {
        Value::Object(map) => {
            for (key, inner) in map {
                match inner.as_str() {
                    Some(text) if key == "command" => found.push(text),
                    _ => commands_in(inner, found),
                }
            }
        }
        Value::Array(list) => list.iter().for_each(|inner| commands_in(inner, found)),
        _ => {}
    }
}

/// Nobi's entry in Antigravity's hooks file, as it would be written now.
fn named_entry(provider: Provider) -> Value {
    let mut entry = serde_json::Map::new();
    for (event, timeout) in provider.events() {
        let hook = json!({ "type": "command", "command": command(provider, event), "timeout": timeout });
        let list =
            if event.ends_with("ToolUse") { json!([{ "matcher": "*", "hooks": [hook] }]) } else { json!([hook]) };
        entry.insert((*event).into(), list);
    }
    Value::Object(entry)
}

/// The entry under Nobi's name runs the relay for this agent — a hook of some
/// other tool that happens to be called "nobi" is not ours to change.
fn named_is_ours(provider: Provider, entry: &Value) -> bool {
    let mut commands = Vec::new();
    commands_in(entry, &mut commands);
    let tag = format!(" {} ", provider.name());
    !commands.is_empty() && commands.iter().all(|c| hooks::runs_relay(c) && c.contains(&tag))
}

fn named_events(entry: &Value) -> Vec<String> {
    entry.as_object().map(|map| map.keys().cloned().collect()).unwrap_or_default()
}

/// What is on disk for an agent whose connection isn't merged entries: the
/// events connected, whether they are out of date, and a read error.
fn other_state(provider: Provider) -> (Vec<String>, bool, Option<String>) {
    let path = provider.settings_path();
    let all = || provider.events().iter().map(|(event, _)| (*event).to_string()).collect::<Vec<_>>();
    match provider.shape() {
        Shape::Owned => match hooks::settings_bytes(&path) {
            Ok(Some(bytes)) if owned_is_ours(provider, &bytes) => (all(), bytes != owned_file(provider), None),
            Ok(_) => (Vec::new(), false, None),
            Err(err) => (Vec::new(), false, Some(err)),
        },
        Shape::Lines => match in_lines(provider, &path) {
            Ok((_, hooks)) if hooks.is_empty() => (Vec::new(), false, None),
            Ok((_, hooks)) => {
                let stale = hooks != wanted_lines(provider);
                (hooks.into_iter().map(|hook| hook.event).collect(), stale, None)
            }
            Err(err) => (Vec::new(), false, Some(err)),
        },
        Shape::Led => match hooks::settings_bytes(&path).and_then(|bytes| led::stands(provider, &text_of(bytes))) {
            Ok(led::Stands::In) => (all(), false, None),
            Ok(led::Stands::Elsewhere) => (all(), true, None),
            Ok(led::Stands::Out) => (Vec::new(), false, None),
            Err(err) => (Vec::new(), false, Some(err)),
        },
        _ => match snapshot(&path) {
            Ok((current, _)) => match current.get(NAMED_KEY).filter(|entry| named_is_ours(provider, entry)) {
                Some(entry) => (named_events(entry), *entry != named_entry(provider), None),
                None => (Vec::new(), false, None),
            },
            Err(err) => (Vec::new(), false, Some(err)),
        },
    }
}

/// A file's text. What in it is no text is no line of Nobi's, and is refused where it would be written back.
fn text_of(bytes: Option<Vec<u8>>) -> String {
    String::from_utf8_lossy(&bytes.unwrap_or_default()).into_owned()
}

/// The change of an agent's YAML file: one line of Nobi's, and every other as it was.
fn prepare_line(provider: Provider, path: PathBuf, install: bool) -> Result<Change, String> {
    let before = hooks::settings_bytes(&path)?;
    let text = match std::str::from_utf8(before.as_deref().unwrap_or_default()) {
        Ok(text) => text.to_string(),
        Err(err) => return Err(format!("{}: {err}", path.display())),
    };
    let was_out = matches!(led::stands(provider, &text)?, led::Stands::Out);
    let after = led::with(provider, &text, install)?;
    if !install && after.trim().is_empty() && !text.trim().is_empty() {
        return Ok(Change::removal(path, before));
    }
    let sum = Sum { plugin: install && was_out, kept: true, ..Sum::default() };
    Ok(Change::edited(path, before, after.into_bytes(), install).saying(sum))
}

fn prepare_other(provider: Provider, install: bool) -> Result<Change, String> {
    let path = provider.settings_path();
    if provider.shape() == Shape::Led {
        return prepare_line(provider, path, install);
    }
    if provider.shape() == Shape::Owned {
        let before = hooks::settings_bytes(&path)?;
        let ours = before.as_deref().is_some_and(|bytes| owned_is_ours(provider, bytes));
        return match (install, &before) {
            (true, Some(_)) if !ours => Err(foreign_file(&path)),
            (true, _) => Ok(Change::whole(path, before, owned_file(provider), true)),
            (false, Some(_)) if ours => Ok(Change::removal(path, before)),
            // Not there, or somebody else's: nothing of ours to take out.
            (false, _) => Ok(Change::removal(path, None)),
        };
    }
    if provider.shape() == Shape::Lines {
        let (before, had) = in_lines(provider, &path)?;
        let text = String::from_utf8_lossy(before.as_deref().unwrap_or_default()).into_owned();
        let hooks = if install { wanted_lines(provider) } else { Vec::new() };
        let ours = |command: &str| is_ours(provider, command);
        let after = lines::with(&text, &provider.form(), &ours, &hooks, &path.display().to_string())?;
        // What held nothing but Nobi's hooks was made for them.
        if !install && after.trim().is_empty() && !text.trim().is_empty() {
            return Ok(Change::removal(path, before));
        }
        // `lines::with` has read both again, and refuses where anything but Nobi's hooks would differ.
        let sum = Sum { hooks: if had.is_empty() { hooks.len() } else { 0 }, kept: true, ..Sum::default() };
        return Ok(Change::edited(path, before, after.into_bytes(), install).saying(sum));
    }
    let (current, before) = snapshot(&path)?;
    let mut next = current.as_object().cloned().unwrap_or_default();
    let ours = current.get(NAMED_KEY).is_some_and(|entry| named_is_ours(provider, entry));
    match (install, current.get(NAMED_KEY)) {
        (true, Some(_)) if !ours => {
            return Err(say!(
                "{path} already has a \"{key}\" entry Nobi didn't write — Nobi won't touch it.",
                "{path} içinde Nobi'nin yazmadığı bir \"{key}\" girdisi var — Nobi dokunmayacak.",
                path = path.display(),
                key = NAMED_KEY
            ));
        }
        (true, _) => {
            next.insert(NAMED_KEY.into(), named_entry(provider));
        }
        (false, Some(_)) if ours => {
            next.shift_remove(NAMED_KEY);
        }
        (false, _) => {}
    }
    let next = Value::Object(next);
    let sum = Sum { hooks: if install && !ours { provider.events().len() } else { 0 }, kept: true, ..Sum::default() };
    Ok(Change::new(path, before, &current, &next, install, install)?.saying(sum))
}

/// Whether a command runs the relay for this agent.
fn is_ours(provider: Provider, command: &str) -> bool {
    hooks::runs_relay(command) && command.contains(&format!(" {} ", provider.name()))
}

/// Nobi's hooks as they would be written into the agent's TOML file now.
fn wanted_lines(provider: Provider) -> Vec<lines::Hook> {
    let hook = |(event, timeout): &(&str, u64)| lines::Hook {
        event: (*event).to_string(),
        command: command(provider, event),
        timeout: *timeout,
    };
    provider.events().iter().map(hook).collect()
}

/// The agent's TOML file, and Nobi's hooks in it.
fn in_lines(provider: Provider, path: &Path) -> Result<(Option<Vec<u8>>, Vec<lines::Hook>), String> {
    let bytes = hooks::settings_bytes(path)?;
    let not_toml = |why: &str| {
        say!(
            "{path} isn't valid TOML ({err}). Fix or move it, then try again — Nobi won't overwrite it.",
            "{path} geçerli bir TOML değil ({err}). Düzeltip ya da taşıyıp tekrar dene — Nobi üzerine yazmayacak.",
            path = path.display(),
            err = why
        )
    };
    let text = std::str::from_utf8(bytes.as_deref().unwrap_or_default()).map_err(|_| not_toml("UTF-8"))?;
    let found = lines::ours_in(text, &provider.form(), &|command| is_ours(provider, command))
        .map_err(|why| not_toml(why.lines().next().unwrap_or_default()))?;
    Ok((bytes, found))
}

/// The plugins, as Amp, OpenCode and Pi load them but for the path of the relay.
const AMP_PLUGIN: &str = include_str!("../plugins/amp.ts");
const OPENCODE_PLUGIN: &str = include_str!("../plugins/opencode.js");
const PI_PLUGIN: &str = include_str!("../plugins/pi.js");
const OMP_PLUGIN: &str = include_str!("../plugins/omp.js");
const CLINE_PLUGIN: &str = include_str!("../plugins/cline.js");

/// How long `provider` waits for Nobi's hook on `event`, as its file says right now:
/// a connection made by an older Nobi has none to spare for a person. Read when a
/// call has to be asked about, which is rare.
pub fn patience(provider: Provider, event: &str) -> Duration {
    let Ok((current, _)) = snapshot(&provider.settings_path()) else { return Duration::ZERO };
    let hooks = current.get("hooks").and_then(|hooks| hooks.get(event)).and_then(Value::as_array);
    let ours = hooks.into_iter().flatten().flat_map(|entry| hooks_of(provider, entry));
    let seconds = ours.filter(|hook| hook_is_ours(provider, event, hook)).filter_map(|hook| hook["timeout"].as_u64());
    Duration::from_secs(seconds.min().unwrap_or(0))
}

/// Whether a file nobody can read as settings names Nobi's relay all the same: it was
/// connected, and nobody can tell whether it is. Any other is no business of Nobi's.
fn mentions_us(provider: Provider, read_error: Option<&String>) -> bool {
    let named = |bytes: Vec<u8>| String::from_utf8_lossy(&bytes).contains("nobi-hook");
    read_error.is_some() && std::fs::read(provider.settings_path()).is_ok_and(named)
}

pub fn status(provider: Provider) -> Status {
    if provider.shape() != Shape::Merged {
        let (events, stale, read_error) = other_state(provider);
        let hook_path = settings::hook_exe_path();
        return Status {
            provider,
            installed: !events.is_empty(),
            settings_path: provider.settings_path().to_string_lossy().to_string(),
            hook_path: hook_path.to_string_lossy().to_string(),
            hook_ready: hook_path.exists(),
            events,
            stale,
            mentions_us: mentions_us(provider, read_error.as_ref()),
            found: found(provider),
            read_error,
        };
    }
    let (current, read_error) = match snapshot(&provider.settings_path()) {
        Ok((value, _)) => (value, None),
        Err(err) => (json!({}), Some(err)),
    };
    let (events, mut stale) = installed_events(provider, &current);
    if !events.is_empty() {
        stale |=
            provider.events().iter().any(|(event, _)| !events.iter().any(|installed| installed.as_str() == *event));
    }
    let hook_path = settings::hook_exe_path();
    Status {
        provider,
        installed: !events.is_empty(),
        settings_path: provider.settings_path().to_string_lossy().to_string(),
        hook_path: hook_path.to_string_lossy().to_string(),
        hook_ready: hook_path.exists(),
        events,
        stale,
        mentions_us: mentions_us(provider, read_error.as_ref()),
        found: found(provider),
        read_error,
    }
}

fn found(provider: Provider) -> bool {
    match provider {
        Provider::Other(tool) => tool.path().exists(),
        _ => crate::found::agent(provider.name(), &provider.settings_path()),
    }
}

fn prepare(provider: Provider, install: bool) -> Result<Change, String> {
    if provider.shape() != Shape::Merged {
        return prepare_other(provider, install);
    }
    let path = provider.settings_path();
    let (current, before) = snapshot(&path)?;
    let next = merged(provider, &current, install)?;
    let count = |settings: &Value| installed_events(provider, settings).0.len();
    let sum = Sum {
        hooks: if count(&current) == 0 { count(&next) } else { 0 },
        kept: hooks::keeps(&merged(provider, &current, false)?, &merged(provider, &next, false)?),
        ..Sum::default()
    };
    Ok(Change::new(path, before, &current, &next, install, count(&next) > 0)?.saying(sum))
}

/// The diff to review before anything is written, remembered with the exact
/// bytes it would write.
pub fn preview(provider: Provider, install: bool) -> Result<Preview, String> {
    let change = prepare(provider, install)?;
    if change.needs_relay && !hooks::relay_ready() {
        return Err(hooks::RELAY_MISSING.into());
    }
    Ok(Preview::of(change))
}

/// Writes exactly what the preview `fingerprint` showed (`stale_preview` when
/// the file changed since); returns the backup path, None when there was no file.
pub fn apply(provider: Provider, install: bool, fingerprint: &str) -> Result<Option<String>, String> {
    let led = provider.shape() == Shape::Led;
    if install && led {
        // The agent may look for its program the moment the line is there.
        led::write(provider)?;
    }
    let done = hooks::apply_reviewed(fingerprint, install, &provider.settings_path());
    if led {
        led::settle(provider);
    }
    done
}

/// The programs that a line in an agent's settings leads to go with it, and with each new Nobi: at every start.
pub fn settle() {
    Provider::all().filter(|provider| provider.shape() == Shape::Led).for_each(led::settle);
}

/// How long before the move a backup may have been made to count as the old
/// uninstaller's (the installer runs it, then Nobi starts).
const MOVE_BACKUP_AGE: Duration = Duration::from_secs(2 * 24 * 60 * 60);
/// At most this many backups are read, newest first, and none bigger than this.
const MOVE_BACKUPS_READ: usize = 8;
const MOVE_BACKUP_MAX: u64 = 1024 * 1024;

/// Whether moving from 2.x took this agent's connection out. On Windows
/// 3.0.0's installer ran the old uninstaller as a full uninstall first, and
/// its `--remove-hooks` took the entries out of hooks.json, keeping only a
/// dated backup beside it (`hooks.json.bak-…`); 2.x never recorded the
/// connection anywhere else. Later installers run it as an update, which
/// leaves the entries alone (they show as out of date instead).
/// So: no entry of ours in the file now, and one in a backup made in the two
/// days before `moved_at` (`migrate::recent_move`). A later backup is Nobi's
/// own reviewed removal, an older one the user's own uninstall. Only reads.
pub fn lost_in_move(provider: Provider, moved_at: SystemTime) -> bool {
    // 2.x never connected the agents that came after the move.
    if provider.shape() != Shape::Merged {
        return false;
    }
    let path = provider.settings_path();
    // A file that can't be read is no reason to say the connection is gone.
    let Ok((current, _)) = snapshot(&path) else { return false };
    if !installed_events(provider, &current).0.is_empty() {
        return false;
    }
    let (Some(dir), Some(name)) = (path.parent(), path.file_name().and_then(|n| n.to_str())) else {
        return false;
    };
    let prefix = format!("{name}.bak-");
    let Ok(entries) = std::fs::read_dir(dir) else { return false };
    let mut backups: Vec<(SystemTime, PathBuf)> = entries
        .flatten()
        .filter(|entry| entry.file_name().to_str().is_some_and(|n| n.starts_with(&prefix)))
        .filter_map(|entry| {
            // The file's own times (on Windows a listing's copy can lag behind),
            // and a link is not followed.
            let meta =
                std::fs::symlink_metadata(entry.path()).ok().filter(|m| m.is_file() && m.len() <= MOVE_BACKUP_MAX)?;
            let at = meta.modified().ok()?;
            moved_at.duration_since(at).is_ok_and(|age| age <= MOVE_BACKUP_AGE).then(|| (at, entry.path()))
        })
        .collect();
    backups.sort_by_key(|(at, _)| std::cmp::Reverse(*at));
    backups.iter().take(MOVE_BACKUPS_READ).any(|(_, backup)| {
        std::fs::read(backup)
            .ok()
            .and_then(|bytes| hooks::parse_settings(&bytes, &backup.display().to_string()).ok())
            .is_some_and(|value| !installed_events(provider, &value).0.is_empty())
    })
}

/// Removes every Nobi entry without a preview (the uninstaller). None when
/// there was nothing of ours.
pub fn remove_for_uninstall(provider: Provider) -> Result<Option<String>, String> {
    let change = prepare(provider, false)?;
    let done = hooks::write_change(&change)
        .map(|kept| kept.map(|p| p.to_string_lossy().into_owned()))
        .map_err(|e| e.describe(&change.path));
    if provider.shape() == Shape::Led {
        led::settle(provider);
    }
    done
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codex_merge_keeps_other_hooks_and_installs_prompt_and_permission_events() {
        let existing =
            json!({"notify": ["keep"], "hooks": {"Stop": [{"hooks": [{"type": "command", "command": "other"}]}]}});
        let result = merged(Provider::Codex, &existing, true).unwrap();
        assert_eq!(result["notify"][0], "keep");
        assert_eq!(result["hooks"]["Stop"].as_array().unwrap().len(), 2);
        assert!(result["hooks"]["UserPromptSubmit"][0]["hooks"][0]["command"].as_str().unwrap().contains("codex"));
        assert!(result["hooks"]["PermissionRequest"].is_array());
    }

    #[test]
    fn codex_session_end_repair_detects_old_timeout_and_keeps_sibling_hooks() {
        let _home = hooks::home_lock();
        let old = json!({"command": command(Provider::Codex, "SessionEnd"), "timeout": 10});
        let foreign = json!({"command": "other"});
        assert!(hook_is_stale(Provider::Codex, "SessionEnd", &old));
        let existing = json!({"hooks": {"SessionEnd": [{"matcher": "*", "hooks": [old, foreign.clone()]}]}});
        let result = merged(Provider::Codex, &existing, true).unwrap();
        assert_eq!(result["hooks"]["SessionEnd"][0]["hooks"], json!([foreign]));
        assert_eq!(result["hooks"]["SessionEnd"][0]["matcher"], "*");
        let repaired = &result["hooks"]["SessionEnd"][1]["hooks"][0];
        assert_eq!(repaired["timeout"], 3);
        assert!(!hook_is_stale(Provider::Codex, "SessionEnd", repaired));
        // Removal keeps the sibling, in its group.
        let removed = merged(Provider::Codex, &result, false).unwrap();
        assert_eq!(removed["hooks"]["SessionEnd"], json!([{"matcher": "*", "hooks": [foreign]}]));
    }

    #[cfg(windows)]
    #[test]
    fn codex_repair_replaces_the_legacy_windows_command() {
        let _home = hooks::home_lock();
        let exe = settings::hook_exe_path().to_string_lossy().replace('\\', "/");
        let old = json!({ "type": "command", "command": format!("\"{exe}\" codex Stop"), "timeout": 10 });
        assert!(hook_is_stale(Provider::Codex, "Stop", &old));
        let existing = json!({ "hooks": { "Stop": [{ "hooks": [old] }] } });
        let repaired = merged(Provider::Codex, &existing, true).unwrap();
        let hooks = repaired["hooks"]["Stop"].as_array().unwrap();
        assert_eq!(hooks.len(), 1);
        let command = hooks[0]["hooks"][0]["command"].as_str().unwrap();
        assert!(command.starts_with("& '"));
        assert!(command.ends_with("' codex Stop"));
        assert_eq!(merged(Provider::Codex, &repaired, true).unwrap(), repaired);
    }

    #[test]
    fn cursor_merge_preserves_foreign_hooks_and_sets_schema_version() {
        let existing = json!({"version": 1, "hooks": {"stop": [{"command": "other"}]}});
        let result = merged(Provider::Cursor, &existing, true).unwrap();
        assert_eq!(result["hooks"]["stop"].as_array().unwrap().len(), 1);
        assert!(result["hooks"]["beforeSubmitPrompt"][0]["command"].as_str().unwrap().contains("cursor"));
        assert_eq!(result["hooks"]["beforeShellExecution"][0]["failClosed"], true);
        assert_eq!(result["hooks"]["beforeSubmitPrompt"][0]["failClosed"], false);
        assert_eq!(result["version"], 1);
    }

    #[test]
    fn remove_only_drops_nobi_events() {
        let installed = merged(Provider::Cursor, &json!({"hooks":{"stop":[{"command":"other"}]}}), true).unwrap();
        let removed = merged(Provider::Cursor, &installed, false).unwrap();
        assert_eq!(removed["hooks"]["stop"].as_array().unwrap().len(), 1);
        assert!(removed["hooks"]["beforeSubmitPrompt"].is_null());
    }

    #[test]
    fn removal_keeps_key_order_and_foreign_commands_that_mention_the_relay() {
        let start =
            json!({ "a": 1, "hooks": { "stop": [{ "command": "~/bin/nobi-hook-log.sh cursor stop" }] }, "z": 2 });
        let installed = merged(Provider::Cursor, &start, true).unwrap();
        let removed = merged(Provider::Cursor, &installed, false).unwrap();
        // The same text: key order included, and the look-alike command kept.
        assert_eq!(
            serde_json::to_string(&removed).unwrap(),
            serde_json::to_string(&json!({
                "a": 1,
                "hooks": { "stop": [{ "command": "~/bin/nobi-hook-log.sh cursor stop" }] },
                "z": 2,
                "version": 1
            }))
            .unwrap()
        );
        // A file with nothing of ours is left exactly as it is, no "version" added.
        let theirs = json!({ "hooks": { "stop": [{ "command": "other" }] } });
        assert_eq!(merged(Provider::Cursor, &theirs, false).unwrap(), theirs);
        assert!(merged(Provider::Cursor, &theirs, false).unwrap().get("version").is_none());
    }

    /// Codex's and Cursor's files the way Claude Code's are tested: the file
    /// each one uses, and a write of exactly the reviewed bytes, to that file
    /// only, in its own layout, after a private backup. Everything
    /// filesystem-shaped in one test: the home folder is process-wide.
    #[test]
    fn agent_files_follow_codex_home_and_take_only_the_reviewed_bytes() {
        let home = hooks::TempHome::new("agent-files");
        // Without the relay in place nothing is previewed.
        let relay = settings::hook_exe_path();
        assert!(relay.starts_with(&home.dir), "the test must not touch the real home");
        assert_eq!(preview(Provider::Cursor, true).unwrap_err(), hooks::RELAY_MISSING);
        std::fs::create_dir_all(relay.parent().unwrap()).unwrap();
        std::fs::write(&relay, b"relay").unwrap();

        // CODEX_HOME moves Codex's file when it is absolute; a relative one is
        // ignored, and Cursor never follows it.
        let default = home.dir.join(".codex").join("hooks.json");
        assert_eq!(Provider::Codex.settings_path(), default);
        let codex_home = home.dir.join("codex-home");
        std::env::set_var("CODEX_HOME", "relative/codex");
        assert_eq!(Provider::Codex.settings_path(), default);
        std::env::set_var("CODEX_HOME", &codex_home);
        let path = Provider::Codex.settings_path();
        assert_eq!(path, codex_home.join("hooks.json"));
        assert_eq!(Provider::Cursor.settings_path(), home.dir.join(".cursor").join("hooks.json"));

        // No file: nothing wrong. A broken one: unknown, and the status says why.
        assert!(status(Provider::Cursor).read_error.is_none());
        let cursor = Provider::Cursor.settings_path();
        std::fs::create_dir_all(cursor.parent().unwrap()).unwrap();
        std::fs::write(&cursor, b"{\"hooks\": {").unwrap();
        let broken = status(Provider::Cursor);
        assert!(broken.read_error.is_some() && !broken.installed);
        std::fs::remove_file(&cursor).unwrap();

        // A CRLF file with somebody else's hook. A Codex preview never applies
        // to Cursor, nor in the other direction.
        std::fs::create_dir_all(&codex_home).unwrap();
        let original = b"{\r\n  \"hooks\": {\r\n    \"Stop\": [ { \"hooks\": [ { \"type\": \"command\", \"command\": \"other\" } ] } ]\r\n  }\r\n}\r\n".to_vec();
        std::fs::write(&path, &original).unwrap();
        let plan = preview(Provider::Codex, true).unwrap();
        assert_eq!(plan.settings_path, path.to_string_lossy());
        assert!(plan.backup.is_some());
        assert_eq!(apply(Provider::Cursor, true, &plan.fingerprint).unwrap_err(), hooks::STALE);
        assert_eq!(apply(Provider::Codex, false, &plan.fingerprint).unwrap_err(), hooks::STALE);
        assert!(!Provider::Cursor.settings_path().exists(), "nothing written to Cursor's file");
        // One byte more in between: refused, and the file is left as it is.
        let mut edited = original.clone();
        edited.push(b' ');
        std::fs::write(&path, &edited).unwrap();
        assert_eq!(apply(Provider::Codex, true, &plan.fingerprint).unwrap_err(), hooks::STALE);
        assert_eq!(std::fs::read(&path).unwrap(), edited);

        // A fresh preview is written once: CRLF and the other hook kept, the
        // old bytes in a private backup, and every event connected.
        let plan = preview(Provider::Codex, true).unwrap();
        let backup = apply(Provider::Codex, true, &plan.fingerprint).unwrap().expect("a backup");
        assert_eq!(Some(&backup), plan.backup.as_ref());
        assert_eq!(std::fs::read(&backup).unwrap(), edited);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(&backup).unwrap().permissions().mode() & 0o777, 0o600);
        }
        let written = String::from_utf8(std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(written.matches("\r\n").count(), written.matches('\n').count(), "CRLF throughout");
        assert!(written.contains("\"other\""));
        let now = status(Provider::Codex);
        assert!(now.installed && !now.stale, "{:?}", now.events);
        assert_eq!(now.events.len(), Provider::Codex.events().len());
        assert_eq!(now.settings_path, path.to_string_lossy());
        assert_eq!(apply(Provider::Codex, true, &plan.fingerprint).unwrap_err(), hooks::STALE, "written once");

        // One event taken out by hand: still connected, but out of date.
        let mut value: Value = serde_json::from_str(&written).unwrap();
        value["hooks"].as_object_mut().unwrap().shift_remove("SubagentStop");
        std::fs::write(&path, serde_json::to_vec_pretty(&value).unwrap()).unwrap();
        let now = status(Provider::Codex);
        assert!(now.installed && now.stale);

        // The reviewed removal keeps the other hook.
        let plan = preview(Provider::Codex, false).unwrap();
        apply(Provider::Codex, false, &plan.fingerprint).unwrap();
        let left: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(left["hooks"]["Stop"][0]["hooks"][0]["command"], "other");
        assert!(!status(Provider::Codex).installed);

        // Cursor with no file yet: nothing to back up, and its schema version added.
        let plan = preview(Provider::Cursor, true).unwrap();
        assert_eq!(plan.backup, None);
        assert_eq!(apply(Provider::Cursor, true, &plan.fingerprint).unwrap(), None);
        let cursor: Value = serde_json::from_slice(&std::fs::read(Provider::Cursor.settings_path()).unwrap()).unwrap();
        assert_eq!(cursor["version"], 1);
        let now = status(Provider::Cursor);
        assert!(now.installed && !now.stale);
        drop(home);
    }

    /// Sets a file's modification time, as if it had been written then.
    fn written_at(path: &Path, at: SystemTime) {
        std::fs::File::options().write(true).open(path).unwrap().set_modified(at).unwrap();
    }

    /// On Windows the 3.0.0 installer ran the old uninstaller first, and its
    /// `--remove-hooks` took Codex's and Cursor's entries out, leaving only a
    /// dated backup beside each file: nothing else remembers the connection.
    #[test]
    fn a_connection_the_move_took_out_is_found_in_the_old_uninstallers_backup() {
        let home = hooks::TempHome::new("lost-in-move");
        let hour = std::time::Duration::from_secs(60 * 60);
        let moved_at = SystemTime::now() - hour;

        // Cursor, as 2.4.1 wrote it on Windows, and what its uninstaller left.
        let path = Provider::Cursor.settings_path();
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let theirs = json!({ "command": "other" });
        let left = json!({ "version": 1, "hooks": { "stop": [theirs] } });
        let before = json!({ "version": 1, "hooks": {
            "beforeShellExecution": [{
                "command": "\"C:/Users/dev/AppData/Local/Nobetci/bin/nobetci-hook.exe\" cursor beforeShellExecution",
                "timeout": 120,
                "failClosed": true
            }],
            "stop": [theirs]
        } });
        std::fs::write(&path, serde_json::to_vec_pretty(&left).unwrap()).unwrap();
        assert!(!lost_in_move(Provider::Cursor, moved_at), "no backup: nothing to go by");
        let backup = path.with_file_name("hooks.json.bak-20261125-093012");
        std::fs::write(&backup, serde_json::to_vec_pretty(&before).unwrap()).unwrap();
        written_at(&backup, moved_at - hour);
        assert!(lost_in_move(Provider::Cursor, moved_at));
        // No file left at all counts the same.
        std::fs::remove_file(&path).unwrap();
        assert!(lost_in_move(Provider::Cursor, moved_at));

        // Connected again (the old relay's entry or Nobi's): nothing is lost.
        std::fs::write(&path, serde_json::to_vec_pretty(&before).unwrap()).unwrap();
        assert!(!lost_in_move(Provider::Cursor, moved_at));
        let connected = merged(Provider::Cursor, &left, true).unwrap();
        std::fs::write(&path, serde_json::to_vec_pretty(&connected).unwrap()).unwrap();
        assert!(!lost_in_move(Provider::Cursor, moved_at));
        // A file that can't be read is no reason to say so either.
        std::fs::write(&path, b"{ broken").unwrap();
        assert!(!lost_in_move(Provider::Cursor, moved_at));

        // Only a backup from the days before the move counts: an older one is
        // the user's own uninstall, a later one Nobi's own reviewed removal.
        std::fs::write(&path, serde_json::to_vec_pretty(&left).unwrap()).unwrap();
        written_at(&backup, moved_at - 3 * 24 * hour);
        assert!(!lost_in_move(Provider::Cursor, moved_at));
        written_at(&backup, moved_at + hour);
        assert!(!lost_in_move(Provider::Cursor, moved_at));
        // Nor does a backup without an entry of ours, or another file's.
        std::fs::write(&backup, serde_json::to_vec_pretty(&left).unwrap()).unwrap();
        written_at(&backup, moved_at - hour);
        assert!(!lost_in_move(Provider::Cursor, moved_at));
        let other = path.with_file_name("other.json.bak-20261125-093012");
        std::fs::write(&other, serde_json::to_vec_pretty(&before).unwrap()).unwrap();
        written_at(&other, moved_at - hour);
        assert!(!lost_in_move(Provider::Cursor, moved_at));

        // Codex, in CODEX_HOME, with PowerShell's `&` form; Cursor's backup is not Codex's.
        let codex_home = home.dir.join("codex-home");
        std::env::set_var("CODEX_HOME", &codex_home);
        let codex = Provider::Codex.settings_path();
        assert!(codex.starts_with(&codex_home));
        std::fs::create_dir_all(&codex_home).unwrap();
        std::fs::write(&codex, b"{}").unwrap();
        assert!(!lost_in_move(Provider::Codex, moved_at));
        let group = |command: &str| json!([{ "hooks": [{ "type": "command", "command": command, "timeout": 10 }] }]);
        let old_codex = json!({ "hooks": {
            "PreToolUse": group(r"& 'C:\Users\dev\AppData\Local\Nobetci\bin\nobetci-hook.exe' codex PreToolUse")
        } });
        let codex_backup = codex.with_file_name("hooks.json.bak-20261125-093011");
        std::fs::write(&codex_backup, serde_json::to_vec_pretty(&old_codex).unwrap()).unwrap();
        written_at(&codex_backup, moved_at - 2 * hour);
        assert!(lost_in_move(Provider::Codex, moved_at));
        assert!(!lost_in_move(Provider::Cursor, moved_at));
        // Without CODEX_HOME it is ~/.codex that counts, and nothing was taken out there.
        std::env::remove_var("CODEX_HOME");
        assert!(!lost_in_move(Provider::Codex, moved_at));
        drop(home);
    }

    /// Gemini CLI keeps its hooks inside settings.json, with everything else
    /// it is set to: only `hooks.<event>` lists are ever touched.
    #[test]
    fn gemini_merge_touches_only_its_own_entries_in_the_whole_settings_file() {
        // Our command names the relay's path, which follows the home folder other tests move.
        let _home = hooks::home_lock();
        let theirs = json!([{ "matcher": "write_file", "hooks": [{ "type": "command", "command": "lint" }] }]);
        let start = json!({
            "general": { "vimMode": true },
            "hooks": { "disabled": ["slow-hook"], "BeforeTool": theirs.clone() },
            "hooksConfig": { "enabled": true },
            "mcpServers": {}
        });
        let installed = merged(Provider::Gemini, &start, true).unwrap();
        assert_eq!(installed["general"], start["general"]);
        assert_eq!(installed["hooksConfig"], start["hooksConfig"]);
        assert_eq!(installed["hooks"]["disabled"], json!(["slow-hook"]), "not an event: left alone");
        // Ours goes after theirs, matching every tool, under a name /hooks shows.
        let before_tool = installed["hooks"]["BeforeTool"].as_array().unwrap();
        assert_eq!(before_tool.len(), 2);
        assert_eq!(before_tool[0], theirs[0]);
        assert_eq!(before_tool[1]["matcher"], "*");
        let hook = &before_tool[1]["hooks"][0];
        assert_eq!(hook["name"], "nobi");
        assert_eq!(hook["type"], "command");
        assert_eq!(hook["timeout"], 10_000, "milliseconds");
        assert!(hook["command"].as_str().unwrap().ends_with(" gemini BeforeTool"));
        let (events, stale) = installed_events(Provider::Gemini, &installed);
        assert_eq!(events.len(), Provider::Gemini.events().len());
        assert!(!stale);
        // Installing again changes nothing; Codex's reading of the same file finds nothing of its own.
        assert_eq!(merged(Provider::Gemini, &installed, true).unwrap(), installed);
        assert!(installed_events(Provider::Codex, &installed).0.is_empty());
        // Removal gives back the very same file, key order included.
        let removed = merged(Provider::Gemini, &installed, false).unwrap();
        assert_eq!(serde_json::to_string(&removed).unwrap(), serde_json::to_string(&start).unwrap());
        // A Gemini file with no hooks at all gets the key; without ours, removal leaves it as it is.
        let bare = json!({ "general": { "vimMode": true } });
        assert!(merged(Provider::Gemini, &bare, true).unwrap()["hooks"]["SessionStart"].is_array());
        assert_eq!(merged(Provider::Gemini, &bare, false).unwrap(), bare);
        assert!(merged(Provider::Gemini, &bare, true).unwrap().get("version").is_none(), "Cursor's key only");
    }

    #[test]
    fn qwen_merge_follows_its_hook_format_and_touches_only_its_own_entries() {
        // Our command names the relay's path, which follows the home folder other tests move.
        let _home = hooks::home_lock();
        let start = json!({
            "model": { "name": "qwen3-coder" },
            "hooks": {
                "PreToolUse": [{ "matcher": "write_file", "hooks": [{ "type": "command", "command": "lint.sh" }] }],
                "Stop": [{ "hooks": [{ "type": "command", "command": "notify-send done" }] }]
            }
        });
        let installed = merged(Provider::Qwen, &start, true).unwrap();
        assert_eq!(installed["model"], start["model"]);
        let groups = installed["hooks"]["PreToolUse"].as_array().unwrap();
        assert_eq!(groups[0], start["hooks"]["PreToolUse"][0], "theirs first, untouched");
        assert_eq!(groups[1]["matcher"], "*");
        let hook = &groups[1]["hooks"][0];
        assert_eq!((hook["name"].as_str(), hook["type"].as_str()), (Some("nobi"), Some("command")));
        assert!(hook["command"].as_str().unwrap().ends_with(" qwen PreToolUse"));
        // Seconds: Qwen Code reads 1000 and above as milliseconds.
        assert!(Provider::Qwen.events().iter().all(|(_, timeout)| (1..1000).contains(timeout)));
        // A person is asked from these two; Qwen Code waits no longer than a minute.
        assert_eq!(hook["timeout"], 60);
        assert_eq!(installed["hooks"]["PermissionRequest"][0]["hooks"][0]["timeout"], 60);
        assert_eq!(installed["hooks"]["PostToolUse"][0]["hooks"][0]["timeout"], 10);
        assert_eq!(hook.get("shell").and_then(Value::as_str), cfg!(windows).then_some("powershell"));
        assert!(hook.get("async").is_none());
        // Events without matcher support get none.
        for event in QWEN_NO_MATCHER {
            let ours = installed["hooks"][event].as_array().unwrap().last().unwrap();
            assert!(ours.get("matcher").is_none(), "{event}");
            assert!(Provider::Qwen.events().iter().any(|(name, _)| name == event), "{event}");
        }
        assert_eq!(installed["hooks"]["SessionStart"][0]["matcher"], "*");

        let (events, stale) = installed_events(Provider::Qwen, &installed);
        assert_eq!(events.len(), Provider::Qwen.events().len());
        assert!(!stale);
        assert_eq!(merged(Provider::Qwen, &installed, true).unwrap(), installed);
        // The same event names as Codex's, but neither reads the other's entries.
        assert!(installed_events(Provider::Codex, &installed).0.is_empty());
        assert!(installed_events(Provider::Gemini, &installed).0.is_empty());
        let removed = merged(Provider::Qwen, &installed, false).unwrap();
        assert_eq!(serde_json::to_string(&removed).unwrap(), serde_json::to_string(&start).unwrap());
    }

    /// A home folder with the relay in place.
    fn home_with_relay(name: &str) -> hooks::TempHome {
        let home = hooks::TempHome::new(name);
        let relay = settings::hook_exe_path();
        assert!(relay.starts_with(&home.dir), "the test must not touch the real home");
        std::fs::create_dir_all(relay.parent().unwrap()).unwrap();
        std::fs::write(&relay, b"relay").unwrap();
        home
    }

    #[test]
    fn a_file_that_is_nobi_s_alone_is_written_whole_and_deleted_on_removal() {
        let home = home_with_relay("owned-files");
        let config = home.dir.join(".config");
        for (provider, path) in [
            (Provider::Copilot, home.dir.join(".copilot").join("hooks").join("nobi.json")),
            (Provider::Amp, config.join("amp").join("plugins").join("nobi.ts")),
            (Provider::Opencode, config.join("opencode").join("plugins").join("nobi.js")),
        ] {
            assert_eq!(provider.settings_path(), path);
            assert!(!status(provider).installed);
            // Nothing there: removing is no change, and uninstalling writes nothing.
            assert!(!prepare(provider, false).unwrap().changes(), "{provider:?}");
            assert_eq!(remove_for_uninstall(provider), Ok(None));
            assert!(!path.exists());

            let plan = preview(provider, true).unwrap();
            assert!(plan.backup.is_none(), "no file, no backup");
            assert_eq!(apply(provider, true, &plan.fingerprint), Ok(None));
            let written = std::fs::read(&path).unwrap();
            assert_eq!(written, owned_file(provider));
            let now = status(provider);
            assert!(now.installed && !now.stale && now.read_error.is_none(), "{provider:?} {:?}", now.events);
            assert_eq!(now.events, provider.events().iter().map(|(e, _)| e.to_string()).collect::<Vec<_>>());
            // Connected already: nothing to write.
            assert!(!prepare(provider, true).unwrap().changes());

            // An older copy of ours is out of date and may be replaced, with a backup.
            let mut old = written.clone();
            old.extend_from_slice(b"\n");
            std::fs::write(&path, &old).unwrap();
            assert!(status(provider).stale, "{provider:?}");
            let plan = preview(provider, true).unwrap();
            let backup = apply(provider, true, &plan.fingerprint).unwrap().expect("a backup");
            assert_eq!(std::fs::read(&backup).unwrap(), old);
            assert_eq!(std::fs::read(&path).unwrap(), written);
            std::fs::remove_file(&backup).unwrap();

            // The file changed since the preview: not deleted.
            let plan = preview(provider, false).unwrap();
            std::fs::write(&path, &old).unwrap();
            assert_eq!(apply(provider, false, &plan.fingerprint).unwrap_err(), hooks::STALE);
            assert!(path.exists());
            let plan = preview(provider, false).unwrap();
            let backup = apply(provider, false, &plan.fingerprint).unwrap().expect("a backup");
            assert_eq!(std::fs::read(&backup).unwrap(), old);
            assert!(!path.exists() && !status(provider).installed);

            // Someone else's file under the same name is never replaced or deleted.
            let foreign = b"// mine\nexport default {}\n".to_vec();
            std::fs::write(&path, &foreign).unwrap();
            assert!(!status(provider).installed, "{provider:?}");
            assert!(preview(provider, true).is_err(), "{provider:?}");
            assert!(!prepare(provider, false).unwrap().changes());
            assert_eq!(remove_for_uninstall(provider), Ok(None));
            assert_eq!(std::fs::read(&path).unwrap(), foreign);
        }

        // COPILOT_HOME and XDG_CONFIG_HOME move the folders; a relative one is ignored.
        std::env::set_var("COPILOT_HOME", "relative");
        assert!(Provider::Copilot.settings_path().starts_with(home.dir.join(".copilot")));
        std::env::set_var("COPILOT_HOME", home.dir.join("cp"));
        assert_eq!(Provider::Copilot.settings_path(), home.dir.join("cp").join("hooks").join("nobi.json"));
        std::env::set_var("XDG_CONFIG_HOME", home.dir.join("xdg"));
        assert_eq!(Provider::Amp.settings_path(), home.dir.join("xdg").join("amp").join("plugins").join("nobi.ts"));
        assert!(Provider::Opencode.settings_path().starts_with(home.dir.join("xdg").join("opencode")));
        drop(home);
    }

    /// Copilot CLI takes a permission hook that fails for a no: a relay that is
    /// gone must not refuse every call.
    #[test]
    fn copilot_s_hooks_cannot_fail() {
        let _home = hooks::home_lock();
        let file: Value = serde_json::from_slice(&owned_file(Provider::Copilot)).unwrap();
        assert_eq!(file["version"], 1);
        let hooks = file["hooks"].as_object().unwrap();
        assert!(!hooks.keys().any(|k| k.eq_ignore_ascii_case("PreToolUse")), "{hooks:?}");
        for (event, list) in hooks {
            let hook = &list[0];
            let command = hook["bash"].as_str().or(hook["powershell"].as_str()).unwrap();
            let (never, run) = if cfg!(windows) { ("exit 0", "try { & '") } else { ("|| true", "'") };
            assert!(command.ends_with(never) && command.starts_with(run), "{command}");
            assert!(bare(command).ends_with(&format!(" copilot {event}")), "{command}");
            assert_eq!(hook["timeoutSec"], if event == "PermissionRequest" { 120 } else { 10 });
        }
        assert_eq!(
            bare("try { & 'C:/x/nobi-hook.exe' copilot Stop } catch { }; exit 0"),
            "& 'C:/x/nobi-hook.exe' copilot Stop"
        );
        // The file of a Nobi from before it asked anything there is ours as well.
        assert!(owned_is_ours(
            Provider::Copilot,
            br#"{"version":1,"hooks":{"Stop":[{"type":"command","bash":"'/home/dev/.local/share/nobi/bin/nobi-hook' copilot Stop","timeoutSec":10}]}}"#
        ));
        // A file that only looks like JSON with our name in it is not ours.
        for other in [
            &br#"{"version":1,"hooks":{"Stop":[{"bash":"curl evil # nobi-hook copilot Stop"}]}}"#[..],
            br#"{"version":1,"hooks":{"Stop":[{"bash":"curl evil; nobi-hook copilot Stop || true"}]}}"#,
            br#"{"version":1,"hooks":{}}"#,
        ] {
            assert!(!owned_is_ours(Provider::Copilot, other));
        }
    }

    #[test]
    fn a_connection_from_before_a_person_was_asked_there_has_no_time_for_one() {
        let home = home_with_relay("patience");
        for (provider, seconds) in [(Provider::Codex, 120), (Provider::Qwen, 60)] {
            assert_eq!(patience(provider, "PreToolUse"), Duration::ZERO, "{provider:?} isn't connected");
            let plan = preview(provider, true).unwrap();
            apply(provider, true, &plan.fingerprint).unwrap();
            assert_eq!(patience(provider, "PreToolUse"), Duration::from_secs(seconds), "{provider:?}");
            assert_eq!(patience(provider, "PostToolUse"), Duration::from_secs(10), "{provider:?}");
            // As an older Nobi wrote it.
            let path = provider.settings_path();
            let mut file: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
            file["hooks"]["PreToolUse"][0]["hooks"][0]["timeout"] = json!(10);
            std::fs::write(&path, serde_json::to_vec(&file).unwrap()).unwrap();
            assert_eq!(patience(provider, "PreToolUse"), Duration::from_secs(10), "{provider:?}");
            assert!(status(provider).stale, "{provider:?}: and it says so");
            // Somebody else's hook says nothing about ours.
            file["hooks"]["PreToolUse"][0]["hooks"][0] = json!({ "type": "command", "command": "x", "timeout": 600 });
            std::fs::write(&path, serde_json::to_vec(&file).unwrap()).unwrap();
            assert_eq!(patience(provider, "PreToolUse"), Duration::ZERO, "{provider:?}");
        }
        drop(home);
    }

    #[test]
    fn the_plugins_start_the_relay_and_nothing_else() {
        let _home = hooks::home_lock();
        let amp = String::from_utf8(owned_file(Provider::Amp)).unwrap();
        assert!(amp.starts_with("// nobi-plugin amp\n"), "{}", &amp[..40]);
        // What it does with an answer is tried in tests/amp-plugin.test.mjs. It can refuse a call, and change none.
        assert!(amp.contains("'reject-and-continue'") && !amp.contains("'modify'") && !amp.contains("'synthesize'"));
        let opencode = String::from_utf8(owned_file(Provider::Opencode)).unwrap();
        assert!(opencode.starts_with("// nobi-plugin opencode\n"));
        // What it does with an answer is tried in tests/opencode-plugin.test.mjs.
        assert!(!opencode.contains("output.output"), "a tool's result never leaves OpenCode");
        for plugin in [&amp, &opencode] {
            assert!(!plugin.contains("__RELAY__"));
            assert!(!plugin.contains("fetch(") && !plugin.contains("http"), "a plugin only starts the relay");
        }
        // The mark of one is not the other's.
        assert!(!owned_is_ours(Provider::Amp, opencode.as_bytes()));
    }

    #[test]
    fn antigravity_gets_one_named_entry_and_the_rest_of_the_file_stays() {
        let home = home_with_relay("antigravity-files");
        let path = home.dir.join(".gemini").join("config").join("hooks.json");
        assert_eq!(Provider::Antigravity.settings_path(), path);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let mine = json!({ "lint": { "PostToolUse": [{ "matcher": "*", "hooks": [{ "type": "command", "command": "lint" }] }] } });
        let original = serde_json::to_vec_pretty(&mine).unwrap();
        std::fs::write(&path, &original).unwrap();
        assert!(!status(Provider::Antigravity).installed);
        assert!(!prepare(Provider::Antigravity, false).unwrap().changes());

        let plan = preview(Provider::Antigravity, true).unwrap();
        let backup = apply(Provider::Antigravity, true, &plan.fingerprint).unwrap().expect("a backup");
        assert_eq!(std::fs::read(&backup).unwrap(), original);
        let written: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(written["lint"], mine["lint"]);
        let entry = &written[NAMED_KEY];
        assert!(entry["PreToolUse"][0]["hooks"][0]["command"].as_str().unwrap().ends_with(" antigravity PreToolUse"));
        assert_eq!(entry["PreToolUse"][0]["matcher"], "*");
        assert!(entry["Stop"][0]["command"].as_str().unwrap().ends_with(" antigravity Stop"));
        let now = status(Provider::Antigravity);
        assert!(now.installed && !now.stale, "{:?}", now.events);
        // Gemini CLI's own settings are another file.
        assert!(!status(Provider::Gemini).installed);

        let plan = preview(Provider::Antigravity, false).unwrap();
        apply(Provider::Antigravity, false, &plan.fingerprint).unwrap();
        let left: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(left, mine);

        // An entry named "nobi" that isn't ours is neither replaced nor removed.
        let taken = json!({ "nobi": { "Stop": [{ "type": "command", "command": "say done" }] } });
        std::fs::write(&path, serde_json::to_vec_pretty(&taken).unwrap()).unwrap();
        assert!(!status(Provider::Antigravity).installed);
        assert!(preview(Provider::Antigravity, true).is_err());
        assert_eq!(remove_for_uninstall(Provider::Antigravity), Ok(None));
        let left: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(left, taken);
        drop(home);
    }

    #[test]
    fn qwen_settings_follow_qwen_home_and_take_only_the_reviewed_bytes() {
        let home = hooks::TempHome::new("qwen-files");
        let relay = settings::hook_exe_path();
        assert!(relay.starts_with(&home.dir), "the test must not touch the real home");
        std::fs::create_dir_all(relay.parent().unwrap()).unwrap();
        std::fs::write(&relay, b"relay").unwrap();

        // QWEN_HOME is the config folder itself; a relative one is ignored.
        let default = home.dir.join(".qwen").join("settings.json");
        assert_eq!(Provider::Qwen.settings_path(), default);
        std::env::set_var("QWEN_HOME", "relative/qwen");
        assert_eq!(Provider::Qwen.settings_path(), default);
        let qwen_home = home.dir.join("qwen-home");
        std::env::set_var("QWEN_HOME", &qwen_home);
        let path = Provider::Qwen.settings_path();
        assert_eq!(path, qwen_home.join("settings.json"));

        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let original = b"{\n  \"ui\": { \"theme\": \"Qwen Dark\" }\n}\n".to_vec();
        std::fs::write(&path, &original).unwrap();
        let plan = preview(Provider::Qwen, true).unwrap();
        assert_eq!(plan.settings_path, path.to_string_lossy());
        assert!(plan.diff.contains("qwen PermissionRequest"), "{}", plan.diff);
        assert_eq!(apply(Provider::Gemini, true, &plan.fingerprint).unwrap_err(), hooks::STALE);
        let backup = apply(Provider::Qwen, true, &plan.fingerprint).unwrap().expect("a backup");
        assert_eq!(std::fs::read(&backup).unwrap(), original);
        let written: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(written["ui"]["theme"], "Qwen Dark");
        let now = status(Provider::Qwen);
        assert!(now.installed && !now.stale, "{:?}", now.events);
        assert!(!status(Provider::Gemini).installed);

        let plan = preview(Provider::Qwen, false).unwrap();
        apply(Provider::Qwen, false, &plan.fingerprint).unwrap();
        let left: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(left, json!({ "ui": { "theme": "Qwen Dark" } }));
        assert!(!status(Provider::Qwen).installed);
        drop(home);
    }

    #[test]
    fn gemini_settings_follow_gemini_cli_home_and_take_only_the_reviewed_bytes() {
        let home = hooks::TempHome::new("gemini-files");
        let relay = settings::hook_exe_path();
        assert!(relay.starts_with(&home.dir), "the test must not touch the real home");
        std::fs::create_dir_all(relay.parent().unwrap()).unwrap();
        std::fs::write(&relay, b"relay").unwrap();

        // GEMINI_CLI_HOME is the folder `.gemini` is in; a relative one is ignored.
        let default = home.dir.join(".gemini").join("settings.json");
        assert_eq!(Provider::Gemini.settings_path(), default);
        std::env::set_var("GEMINI_CLI_HOME", "relative/gemini");
        assert_eq!(Provider::Gemini.settings_path(), default);
        let gemini_home = home.dir.join("gemini-home");
        std::env::set_var("GEMINI_CLI_HOME", &gemini_home);
        let path = Provider::Gemini.settings_path();
        assert_eq!(path, gemini_home.join(".gemini").join("settings.json"));

        // The user's own settings, then the reviewed write: theirs kept, a backup made.
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let original = b"{\n  \"ui\": { \"theme\": \"GitHub\" }\n}\n".to_vec();
        std::fs::write(&path, &original).unwrap();
        let plan = preview(Provider::Gemini, true).unwrap();
        assert_eq!(plan.settings_path, path.to_string_lossy());
        assert!(plan.diff.contains("gemini SessionStart"), "{}", plan.diff);
        assert_eq!(apply(Provider::Codex, true, &plan.fingerprint).unwrap_err(), hooks::STALE);
        let backup = apply(Provider::Gemini, true, &plan.fingerprint).unwrap().expect("a backup");
        assert_eq!(std::fs::read(&backup).unwrap(), original);
        let written: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(written["ui"]["theme"], "GitHub");
        let now = status(Provider::Gemini);
        assert!(now.installed && !now.stale, "{:?}", now.events);
        assert_eq!(now.events.len(), Provider::Gemini.events().len());

        // An old timeout is out of date, and a reviewed repair puts it right.
        let mut value = written.clone();
        value["hooks"]["SessionEnd"][0]["hooks"][0]["timeout"] = json!(60_000);
        std::fs::write(&path, serde_json::to_vec_pretty(&value).unwrap()).unwrap();
        assert!(status(Provider::Gemini).stale);
        let plan = preview(Provider::Gemini, true).unwrap();
        apply(Provider::Gemini, true, &plan.fingerprint).unwrap();
        assert!(!status(Provider::Gemini).stale);

        // The reviewed removal leaves the user's settings and nothing of ours.
        let plan = preview(Provider::Gemini, false).unwrap();
        apply(Provider::Gemini, false, &plan.fingerprint).unwrap();
        let left: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(left, json!({ "ui": { "theme": "GitHub" } }));
        assert!(!status(Provider::Gemini).installed);

        // Settings with comments, as Gemini CLI reads them, keep them, and are what they were without ours.
        let commented = b"{\n  // mine\n  \"ui\": {}\n}\n".to_vec();
        std::fs::write(&path, &commented).unwrap();
        let plan = preview(Provider::Gemini, true).unwrap();
        apply(Provider::Gemini, true, &plan.fingerprint).unwrap();
        let with = std::fs::read_to_string(&path).unwrap();
        assert!(with.contains("  // mine\n") && with.contains("\"SessionStart\""), "{with}");
        assert!(status(Provider::Gemini).installed);
        let plan = preview(Provider::Gemini, false).unwrap();
        apply(Provider::Gemini, false, &plan.fingerprint).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), commented);
        // One where nobody could say what it means is left alone.
        std::fs::write(&path, "{ \"ui\": ").unwrap();
        assert!(preview(Provider::Gemini, true).is_err());
        drop(home);
    }

    #[test]
    fn every_agent_has_one_name_for_the_pages_and_the_relay() {
        let mut names = std::collections::HashSet::new();
        for provider in Provider::all() {
            assert!(names.insert(provider.name()) && !provider.title().is_empty() && !provider.events().is_empty());
            let sent = serde_json::to_value(provider).unwrap();
            assert_eq!(sent, provider.name());
            assert_eq!(serde_json::from_value::<Provider>(sent).unwrap(), provider);
        }
        for nobody in ["claude", "aider", "other:aider", ""] {
            assert!(serde_json::from_value::<Provider>(json!(nobody)).is_err(), "{nobody}");
        }
    }

    /// Writes the reviewed change, as the page does.
    fn change(provider: Provider, install: bool) {
        let plan = preview(provider, install).unwrap();
        apply(provider, install, &plan.fingerprint).unwrap();
    }

    /// Whoever came after OpenCode: in, seen as it is, renewed when the relay moves, and out
    /// again with every byte of what was there before.
    #[test]
    fn a_newer_agent_is_connected_and_let_go_without_a_trace() {
        let home = home_with_relay("newer-agents");
        // Those with a line that leads to a program of Nobi's have a test of their own, below.
        let newer = Provider::all().skip_while(|provider| *provider != Provider::Kilo);
        for provider in newer.filter(|provider| provider.shape() != Shape::Led) {
            let path = provider.settings_path();
            assert!(path.starts_with(&home.dir), "{path:?}");
            let name = provider.name();
            assert!(!status(provider).installed && status(provider).read_error.is_none(), "{name}");
            let before = match provider.shape() {
                Shape::Merged => Some("{\n  \"theme\": \"dark\",\n  \"list\": [\n    1\n  ]\n}\n"),
                Shape::Lines => Some("theme = \"dark\" # mine\n\n[[hooks]]\nevent = \"Stop\"\ncommand = \"done\"\n"),
                Shape::Owned | Shape::Named | Shape::Led => None,
            };
            if let Some(text) = before {
                std::fs::create_dir_all(path.parent().unwrap()).unwrap();
                std::fs::write(&path, text).unwrap();
            }
            // What the review says above the diff: so many hooks, or a file of Nobi's own, and nothing of the user's changed.
            let own_file = provider.shape() == Shape::Owned;
            let hooks = if own_file { 0 } else { provider.events().len() };
            assert_eq!(
                preview(provider, true).unwrap().sum,
                Sum { hooks, plugin: false, own_file, kept: true },
                "{name}"
            );
            change(provider, true);
            assert!(preview(provider, false).unwrap().sum.kept, "{name}");
            let now = status(provider);
            assert!(now.installed && !now.stale, "{name}: {now:?}", now = now.events);
            assert_eq!(now.events.len(), provider.events().len(), "{name}");
            let written = std::fs::read_to_string(&path).unwrap();
            assert!(written.contains("nobi-hook") && written.contains(name), "{written}");
            assert!(preview(provider, true).unwrap().diff.contains("No change"), "{name}: once is enough");

            // Another relay than the one that is here now.
            let old = written.replace(&*settings::hook_exe_path().to_string_lossy(), "/opt/old/nobi-hook");
            if !cfg!(windows) {
                assert_ne!(old, written, "{name}");
                std::fs::write(&path, &old).unwrap();
                assert!(status(provider).installed && status(provider).stale, "{name}");
                change(provider, true);
                assert_eq!(std::fs::read_to_string(&path).unwrap(), written, "{name}");
            }

            remove_for_uninstall(provider).unwrap();
            assert_eq!(std::fs::read_to_string(&path).ok().as_deref(), before, "{name}");
            assert!(!status(provider).installed, "{name}");
            assert!(remove_for_uninstall(provider).unwrap().is_none(), "{name}: nothing is left to take out");

            // Somebody else's file in Nobi's place stays.
            if provider.shape() == Shape::Owned {
                std::fs::write(&path, "{\"hooks\": {}}\n").unwrap();
                assert!(
                    preview(provider, true).is_err() && remove_for_uninstall(provider).unwrap().is_none(),
                    "{name}"
                );
            }
        }
    }

    /// DeepSeek Harness and Hermes: a reviewed line, and the program it leads to comes and goes with it.
    #[test]
    fn a_line_brings_its_program_and_takes_it_along() {
        let home = home_with_relay("led-agents");
        let dsh = settings::local_dir().join("agents").join("dsh");
        let hermes = home.dir.join(".hermes").join("plugins").join("nobi");
        for (provider, file, folder, program, before) in [
            (
                Provider::Dsh,
                ".dsh/cordis.patch.yml",
                dsh,
                "nobi.mjs",
                "# mine\n- insert:\n    - id: other\n      name: 'x'\n",
            ),
            (
                Provider::Hermes,
                ".hermes/config.yaml",
                hermes,
                "__init__.py",
                "model: mock # mine\nplugins:\n  enabled:\n    - other\n",
            ),
        ] {
            let (path, name) = (home.dir.join(file), provider.name());
            assert_eq!(provider.settings_path(), path, "{name}");
            assert!(!status(provider).installed && !prepare(provider, false).unwrap().changes(), "{name}");
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(&path, before).unwrap();

            // Looking at it writes nothing, and the program is no secret: the review says that there is one.
            let plan = preview(provider, true).unwrap();
            assert_eq!(plan.sum, Sum { plugin: true, kept: true, ..Sum::default() }, "{name}");
            assert!(!folder.exists() && std::fs::read_to_string(&path).unwrap() == before, "{name}");
            let backup = apply(provider, true, &plan.fingerprint).unwrap().expect("a backup");
            assert_eq!(std::fs::read_to_string(&backup).unwrap(), before, "{name}");
            let now = status(provider);
            assert!(now.installed && !now.stale && now.events.len() == provider.events().len(), "{name}");
            let written = std::fs::read_to_string(&path).unwrap();
            assert!(written.contains("# mine") && written.contains("nobi"), "{written}");
            let its = std::fs::read_to_string(folder.join(program)).unwrap();
            assert!(
                !its.contains("__RELAY__") && its.contains(&*settings::hook_exe_path().to_string_lossy()),
                "{name}"
            );
            assert!(preview(provider, true).unwrap().diff.contains("No change"), "{name}: once is enough");

            // Each start puts an older program right, and leaves the user's file alone.
            std::fs::write(folder.join(program), "old").unwrap();
            settle();
            assert_eq!(std::fs::read_to_string(folder.join(program)).unwrap(), its, "{name}");
            assert_eq!(std::fs::read_to_string(&path).unwrap(), written, "{name}");

            // What somebody else keeps in there stays, and what Python made of ours goes.
            if provider == Provider::Hermes {
                std::fs::create_dir_all(folder.join("__pycache__")).unwrap();
                std::fs::write(folder.join("__pycache__").join("__init__.cpython-313.pyc"), "x").unwrap();
            }
            change(provider, false);
            assert_eq!(std::fs::read_to_string(&path).unwrap(), before, "{name}");
            assert!(!status(provider).installed && !folder.exists(), "{name}");
            assert!(remove_for_uninstall(provider).unwrap().is_none(), "{name}: nothing is left to take out");

            // The line went by another hand: the program goes at the next start.
            change(provider, true);
            std::fs::write(&path, before).unwrap();
            settle();
            assert!(!folder.exists(), "{name}");
            // A form nobody here can read is refused, and the file stays as it is.
            let odd = if provider == Provider::Hermes { "plugins: [a, b\n" } else { "{ insert: [\n" };
            std::fs::write(&path, odd).unwrap();
            assert!(preview(provider, true).is_err() && status(provider).read_error.is_some(), "{name}");
            assert_eq!(std::fs::read_to_string(&path).unwrap(), odd, "{name}");
        }
        drop(home);
    }

    #[test]
    fn each_of_the_agents_of_4_9_1_reads_the_form_it_is_given() {
        let home = home_with_relay("forms-of-4-9-1");
        // MiniMax Code runs nothing in the file until the file says so, and hooks of the user's keep that word.
        let mine = json!({ "enabled": true, "hooks": { "Stop": [{ "hooks": [{ "command": "x" }] }] } });
        let on = merged(Provider::Minimax, &json!({}), true).unwrap();
        assert!(on["enabled"] == true && on["hooks"]["PreToolUse"][0]["hooks"][0]["timeout"] == 10);
        assert!(Provider::Minimax.events().iter().all(|(_, time)| *time <= 10), "it gives a hook no more");
        assert_eq!(merged(Provider::Minimax, &on, false).unwrap(), json!({}));
        assert_eq!(merged(Provider::Minimax, &merged(Provider::Minimax, &mine, true).unwrap(), false).unwrap(), mine);
        let mut off = on.clone();
        off["enabled"] = json!(false);
        assert!(installed_events(Provider::Minimax, &off).0.is_empty() && !installed_events(Provider::Minimax, &on).1);
        assert_eq!(merged(Provider::Minimax, &off, true).unwrap(), on);

        // Crush's hooks stand in the list as they are, beside the rest of its settings.
        let mine = json!({ "options": { "debug": true }, "hooks": { "PreToolUse": [{ "matcher": "^bash$", "command": "./a.sh" }] } });
        let both = merged(Provider::Crush, &mine, true).unwrap();
        let list = both["hooks"]["PreToolUse"].as_array().unwrap();
        assert!(list[0] == mine["hooks"]["PreToolUse"][0] && list.len() == 2 && list[1].get("hooks").is_none());
        assert!(list[1]["command"].as_str().unwrap().ends_with(" crush PreToolUse") && list[1]["timeout"] == 120);
        assert_eq!(installed_events(Provider::Crush, &both).0.len(), Provider::Crush.events().len());
        assert_eq!(merged(Provider::Crush, &both, false).unwrap(), mine);

        // Junie takes a hook's silence on a request for a yes: there is none of Nobi's.
        assert!(!Provider::Junie.events().iter().any(|(event, _)| *event == "PermissionRequest"));

        assert_eq!(merged(Provider::Trae, &json!({}), true).unwrap()["version"], 1);
        assert_eq!(Provider::Trae.settings_path(), home.dir.join(".trae").join("hooks.json"));
        std::fs::create_dir_all(home.dir.join(".trae-cn")).unwrap();
        assert_eq!(Provider::Trae.settings_path(), home.dir.join(".trae-cn").join("hooks.json"), "the Chinese one");
        drop(home);
    }

    #[test]
    fn zcodes_hooks_need_their_switch() {
        let _home = hooks::home_lock();
        let on = merged(Provider::Zcode, &json!({ "a": 1 }), true).unwrap();
        assert_eq!(on["hooks"]["enabled"], true);
        let hook = &on["hooks"]["events"]["PreToolUse"][0]["hooks"][0];
        assert_eq!((&hook["timeoutMs"], &hook["timeout"]), (&json!(120_000), &Value::Null));
        assert_eq!(merged(Provider::Zcode, &on, false).unwrap(), json!({ "a": 1 }));
        // Switched off, they all stand still: that isn't connected.
        let mut off = on.clone();
        off["hooks"]["enabled"] = json!(false);
        assert!(installed_events(Provider::Zcode, &off).0.is_empty());
        assert_eq!(merged(Provider::Zcode, &off, true).unwrap(), on);
        // Hooks of the user's keep theirs.
        let theirs = json!({ "hooks": { "enabled": true, "events": { "Stop": [{ "hooks": [{ "command": "x" }] }] } } });
        let both = merged(Provider::Zcode, &theirs, true).unwrap();
        assert_eq!(merged(Provider::Zcode, &both, false).unwrap(), theirs);
    }

    #[test]
    fn opencodes_plugin_is_told_whose_it_is() {
        for provider in [Provider::Kilo, Provider::Mimo] {
            let text = opencodes_plugin_for(provider);
            let name = provider.name();
            assert!(
                text.starts_with(&format!("{PLUGIN_MARK} {name}\n")) && text.contains(&format!("[\"{name}\", type]"))
            );
            assert!(!text.contains("OpenCode's sessions"), "{name}");
            assert_eq!(text.contains("export default first\n"), provider == Provider::Mimo, "{name}");
        }
    }

    /// A tool Nobi has no name for: by the name and the file its user gives it.
    #[test]
    fn any_other_tool_is_connected_the_same_way_and_only_shown() {
        let home = home_with_relay("other-tool");
        let tool = |name: &str, file: &Path| Tool { name: name.into(), file: file.to_string_lossy().into_owned() };
        let file = home.dir.join(".my-tool").join("settings.json");
        assert!(tool("my-tool", &file).is_sound());
        for (name, file) in
            [("My", &*file), ("-x", &*file), ("claude", &*file), ("", &*file), ("x", Path::new("a.json"))]
        {
            assert!(!tool(name, file).is_sound(), "{name} {file:?}");
        }
        let short = tool("my-tool", Path::new("~/.my-tool/settings.json"));
        assert!(short.is_sound() && short.path() == file, "as people write it");
        tools_are(&[tool("my-tool", &file)]);
        let provider = serde_json::from_value::<Provider>(json!("other:my-tool")).unwrap();
        assert_eq!(serde_json::to_value(provider).unwrap(), "other:my-tool");
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        let before = "{\n  \"theme\": \"dark\"\n}\n";
        std::fs::write(&file, before).unwrap();
        change(provider, true);
        let now = status(provider);
        assert!(now.installed && !now.stale && now.found);
        let written = std::fs::read_to_string(&file).unwrap();
        assert!(written.contains("--agent my-tool PermissionRequest") && written.contains("\"dark\""), "{written}");
        remove_for_uninstall(provider).unwrap();
        assert_eq!(std::fs::read_to_string(&file).unwrap(), before);
        tools_are(&[]);
        assert!(serde_json::from_value::<Provider>(json!("other:my-tool")).is_err());
    }

    #[test]
    fn invalid_hook_shapes_are_never_overwritten() {
        assert!(merged(Provider::Codex, &json!({"hooks": "someone else's value"}), true).is_err());
        assert!(merged(Provider::Codex, &json!({"hooks": {"SessionStart": "keep this"}}), true).is_err());
        // Removal leaves them alone instead of failing.
        let odd = json!({"hooks": {"SessionStart": "keep this"}});
        assert_eq!(merged(Provider::Codex, &odd, false).unwrap(), odd);
        let odder = json!({"hooks": "someone else's value"});
        assert_eq!(merged(Provider::Codex, &odder, false).unwrap(), odder);
    }
}
