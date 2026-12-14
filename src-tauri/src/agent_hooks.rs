// User-level hook installation for Codex, Cursor, Gemini CLI and Qwen Code. Like Claude's installer,
// this previews a merge in the file's own layout, backs up the original and
// writes exactly the previewed bytes, only while the file still holds what the
// preview was made from, so unrelated settings are never silently overwritten.
// Removing takes out Nobi's own commands and nothing else.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::hooks::{self, Change};
use crate::i18n::is_tr;
use crate::settings;

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Provider {
    Codex,
    Cursor,
    /// Gemini CLI: shown on the island and in the history, never answered —
    /// the relay always gives it "no decision" (`takes_decisions`).
    Gemini,
    /// Qwen Code: shown and never answered, like Gemini CLI.
    Qwen,
}

/// Qwen Code's events that take no matcher (its hooks reference, "Matcher Patterns").
const QWEN_NO_MATCHER: &[&str] = &["UserPromptSubmit", "Stop"];

impl Provider {
    pub fn name(self) -> &'static str {
        match self {
            Self::Codex => "codex",
            Self::Cursor => "cursor",
            Self::Gemini => "gemini",
            Self::Qwen => "qwen",
        }
    }

    pub(crate) fn events(self) -> &'static [(&'static str, u64)] {
        match self {
            Self::Codex => &[
                ("SessionStart", 10),
                ("SessionEnd", 3),
                ("UserPromptSubmit", 10),
                ("PreToolUse", 10),
                ("PostToolUse", 10),
                ("PreCompact", 10),
                ("PostCompact", 10),
                ("PermissionRequest", 120),
                ("Stop", 10),
                ("SubagentStart", 10),
                ("SubagentStop", 10),
            ],
            Self::Cursor => &[
                ("sessionStart", 10),
                ("sessionEnd", 10),
                ("beforeSubmitPrompt", 10),
                ("beforeShellExecution", 120),
                ("beforeMCPExecution", 120),
                ("afterShellExecution", 10),
                ("afterMCPExecution", 10),
                ("afterAgentResponse", 10),
            ],
            // Milliseconds, as Gemini CLI reads them. The relay never waits for
            // the app here, so none of them holds Gemini up.
            Self::Gemini => &[
                ("SessionStart", 10_000),
                ("SessionEnd", 3_000),
                ("BeforeAgent", 10_000),
                ("AfterAgent", 10_000),
                ("BeforeTool", 10_000),
                ("AfterTool", 10_000),
                ("PreCompress", 10_000),
                ("Notification", 10_000),
            ],
            // Seconds, as Qwen Code reads a command hook's timeout. The relay
            // never waits for the app here either.
            Self::Qwen => &[
                ("SessionStart", 10),
                ("SessionEnd", 3),
                ("UserPromptSubmit", 10),
                ("PreToolUse", 10),
                ("PostToolUse", 10),
                ("PostToolUseFailure", 10),
                ("PermissionRequest", 10),
                ("Notification", 10),
                ("Stop", 10),
                ("StopFailure", 10),
                ("SubagentStart", 10),
                ("SubagentStop", 10),
                ("PreCompact", 10),
                ("PostCompact", 10),
            ],
        }
    }

    /// The file each one reads: `CODEX_HOME` moves Codex's folder itself,
    /// `GEMINI_CLI_HOME` the folder Gemini CLI's `.gemini` lies in, `QWEN_HOME`
    /// Qwen Code's `.qwen` itself. A relative
    /// one is ignored: it would be read from wherever the agent starts.
    fn settings_path(self) -> PathBuf {
        let moved = |var: &str| std::env::var_os(var).filter(|path| Path::new(path).is_absolute()).map(PathBuf::from);
        match self {
            Self::Codex => moved("CODEX_HOME").unwrap_or_else(|| crate::sys::home().join(".codex")).join("hooks.json"),
            Self::Cursor => crate::sys::home().join(".cursor").join("hooks.json"),
            Self::Gemini => {
                moved("GEMINI_CLI_HOME").unwrap_or_else(crate::sys::home).join(".gemini").join("settings.json")
            }
            Self::Qwen => moved("QWEN_HOME").unwrap_or_else(|| crate::sys::home().join(".qwen")).join("settings.json"),
        }
    }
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
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Preview {
    pub diff: String,
    /// Where the current file is copied before the write; null when there is no file yet.
    pub backup: Option<String>,
    pub settings_path: String,
    /// Names this exact preview: `apply` writes what it showed, or nothing.
    pub fingerprint: String,
}

fn command(provider: Provider, event: &str) -> String {
    let path = settings::hook_exe_path();
    let exe = path.to_string_lossy();
    #[cfg(windows)]
    let quoted = match provider {
        // Codex and Gemini CLI execute hooks through PowerShell on native
        // Windows, and Qwen Code is told to (`shell` in its entry). A quoted
        // path by itself is a string expression, not a command.
        Provider::Codex | Provider::Gemini | Provider::Qwen => format!("& '{}'", exe.replace('\'', "''")),
        Provider::Cursor => format!("\"{}\"", exe.replace('\\', "/")),
    };
    #[cfg(not(windows))]
    let quoted = format!("'{}'", exe.replace('\'', r"'\''"));
    format!("{quoted} {} {event}", provider.name())
}

/// The hooks of one entry: a Codex, Gemini or Qwen matcher group's `hooks`, or Cursor's entry itself.
fn hooks_of(provider: Provider, entry: &Value) -> &[Value] {
    match provider {
        Provider::Codex | Provider::Gemini | Provider::Qwen => {
            entry.get("hooks").and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default()
        }
        Provider::Cursor => std::slice::from_ref(entry),
    }
}

fn entry_is_ours(provider: Provider, event: &str, entry: &Value) -> bool {
    hooks_of(provider, entry).iter().any(|hook| hook_is_ours(provider, event, hook))
}

/// Runs the relay (see `hooks::runs_relay`) for this agent and event.
fn hook_is_ours(provider: Provider, event: &str, hook: &Value) -> bool {
    hook.get("command").and_then(Value::as_str).is_some_and(|command| {
        hooks::runs_relay(command) && command.ends_with(&format!(" {} {event}", provider.name()))
    })
}

fn hook_is_stale(provider: Provider, event: &str, hook: &Value) -> bool {
    hook_is_ours(provider, event, hook)
        && (hook["command"].as_str() != Some(command(provider, event).as_str())
            || hook["timeout"].as_u64()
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
        .filter_map(|entry| match provider {
            Provider::Codex | Provider::Gemini | Provider::Qwen => {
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
            }
            Provider::Cursor if hook_is_ours(provider, event, entry) => {
                found = true;
                None
            }
            Provider::Cursor => Some(entry.clone()),
        })
        .collect();
    found.then_some(kept)
}

/// The file with Nobi's entries for every event (`install`) or none. Other
/// entries stay where they are, keys keep their order, and a value that is not
/// the shape we would write into is refused, never overwritten.
fn merged(provider: Provider, existing: &Value, install: bool) -> Result<Value, String> {
    let mut root = existing.as_object().cloned().unwrap_or_default();
    let original = match root.get("hooks") {
        Some(Value::Object(map)) => Some(map.clone()),
        None | Some(Value::Null) => None,
        // Somebody else's value; none of ours can be in it.
        Some(_) if !install => return Ok(existing.clone()),
        Some(_) => {
            return Err(if is_tr() {
                "hooks ayarı bir JSON nesnesi değil — Nobi dokunmayacak.".into()
            } else {
                "The hooks setting isn't a JSON object — Nobi won't touch it.".into()
            })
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
                Provider::Codex => json!({
                    "hooks": [{ "type": "command", "command": command(provider, event), "timeout": timeout }]
                }),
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
            };
            match hooks.get_mut(*event) {
                Some(Value::Array(list)) => list.push(entry),
                None | Some(Value::Null) => {
                    hooks.insert((*event).to_string(), Value::Array(vec![entry]));
                }
                Some(_) => {
                    return Err(if is_tr() {
                        format!("hooks.{event} bir liste değil — Nobi bu ayarı ezmeyecek.")
                    } else {
                        format!("hooks.{event} isn't a list — Nobi won't overwrite it.")
                    });
                }
            }
            touched.push((*event).to_string());
        }
    }
    for name in touched {
        if hooks.get(&name).and_then(Value::as_array).is_some_and(Vec::is_empty) {
            hooks.shift_remove(&name);
        }
    }
    match original {
        Some(before) if hooks.is_empty() && !before.is_empty() => {
            root.shift_remove("hooks");
        }
        Some(before) if before == hooks => {}
        _ if hooks.is_empty() => {}
        _ => {
            root.insert("hooks".into(), Value::Object(hooks));
        }
    }
    if install && provider == Provider::Cursor {
        root.entry("version").or_insert(json!(1));
    }
    Ok(Value::Object(root))
}

fn parse(bytes: &[u8], path: &str) -> Result<Value, String> {
    let text = settings::strip_bom(bytes);
    if text.iter().all(u8::is_ascii_whitespace) {
        return Ok(json!({}));
    }
    match serde_json::from_slice::<Value>(text) {
        Ok(v) if v.is_object() => Ok(v),
        Ok(_) if is_tr() => Err(format!("{path} bir JSON nesnesi değil — Nobi dokunmayacak.")),
        Ok(_) => Err(format!("{path} isn't a JSON object — Nobi won't touch it.")),
        Err(err) if is_tr() => Err(format!("{path} geçerli JSON değil ({err}) — Nobi üzerine yazmayacak.")),
        Err(err) => Err(format!("{path} isn't valid JSON ({err}) — Nobi won't overwrite it.")),
    }
}

fn snapshot(path: &Path) -> Result<(Value, Option<Vec<u8>>), String> {
    let bytes = hooks::settings_bytes(path)?;
    let value = parse(bytes.as_deref().unwrap_or_default(), &path.display().to_string())?;
    Ok((value, bytes))
}

/// The events of `settings` with an entry of ours, and whether one is stale.
fn installed_events(provider: Provider, settings: &Value) -> (Vec<String>, bool) {
    let mut events = Vec::new();
    let mut stale = false;
    if let Some(hooks) = settings.get("hooks").and_then(Value::as_object) {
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

pub fn status(provider: Provider) -> Status {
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
        read_error,
    }
}

fn prepare(provider: Provider, install: bool) -> Result<Change, String> {
    let path = provider.settings_path();
    let (current, before) = snapshot(&path)?;
    let next = merged(provider, &current, install)?;
    let needs_relay = !installed_events(provider, &next).0.is_empty();
    Ok(Change::new(path, before, &current, &next, install, needs_relay))
}

/// The diff to review before anything is written, remembered with the exact
/// bytes it would write.
pub fn preview(provider: Provider, install: bool) -> Result<Preview, String> {
    let change = prepare(provider, install)?;
    if change.needs_relay && !hooks::relay_ready() {
        return Err(hooks::RELAY_MISSING.into());
    }
    let (diff, backup, settings_path) = (change.diff.clone(), change.backup_text(), change.path_text());
    let fingerprint = hooks::remember(change);
    Ok(Preview { diff, backup, settings_path, fingerprint })
}

/// Writes exactly what the preview `fingerprint` showed (`stale_preview` when
/// the file changed since); returns the backup path, None when there was no file.
pub fn apply(provider: Provider, install: bool, fingerprint: &str) -> Result<Option<String>, String> {
    hooks::apply_reviewed(fingerprint, install, &provider.settings_path())
}

/// How long before the move a backup may have been made to count as the old
/// uninstaller's (the installer runs it, then Nobi starts).
const MOVE_BACKUP_AGE: Duration = Duration::from_secs(2 * 24 * 60 * 60);
/// At most this many backups are read, newest first, and none bigger than this.
const MOVE_BACKUPS_READ: usize = 8;
const MOVE_BACKUP_MAX: u64 = 1024 * 1024;

/// Whether moving from Nöbetçi took this agent's connection out. On Windows
/// 3.0.0's installer ran Nöbetçi's uninstaller as a full uninstall first, and
/// its `--remove-hooks` took the entries out of hooks.json, keeping only a
/// dated backup beside it (`hooks.json.bak-…`); Nöbetçi never recorded the
/// connection anywhere else. Later installers run it as an update, which
/// leaves the entries alone (they show as out of date instead).
/// So: no entry of ours in the file now, and one in a backup made in the two
/// days before `moved_at` (`migrate::recent_move`). A later backup is Nobi's
/// own reviewed removal, an older one the user's own uninstall. Only reads.
pub fn lost_in_move(provider: Provider, moved_at: SystemTime) -> bool {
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
            .and_then(|bytes| parse(&bytes, &backup.display().to_string()).ok())
            .is_some_and(|value| !installed_events(provider, &value).0.is_empty())
    })
}

/// Removes every Nobi entry without a preview (the uninstaller). None when
/// there was nothing of ours.
pub fn remove_for_uninstall(provider: Provider) -> Result<Option<String>, String> {
    let change = prepare(provider, false)?;
    hooks::write_change(&change)
        .map(|kept| kept.map(|p| p.to_string_lossy().into_owned()))
        .map_err(|e| e.describe(&change.path))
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

    /// On Windows the 3.0.0 installer ran Nöbetçi's uninstaller first, and its
    /// `--remove-hooks` took Codex's and Cursor's entries out, leaving only a
    /// dated backup beside each file: nothing else remembers the connection.
    #[test]
    fn a_connection_the_move_took_out_is_found_in_the_old_uninstallers_backup() {
        let home = hooks::TempHome::new("lost-in-move");
        let hour = std::time::Duration::from_secs(60 * 60);
        let moved_at = SystemTime::now() - hour;

        // Cursor, as Nöbetçi 2.4.1 wrote it on Windows, and what its uninstaller left.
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
        // Nothing here waits for an answer: no event gets a permission hook's long timeout.
        assert_eq!(hook["timeout"], 10);
        assert_eq!(installed["hooks"]["PermissionRequest"][0]["hooks"][0]["timeout"], 10);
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

        // Settings with comments (Gemini CLI reads them) are refused, never rewritten.
        let commented = b"{\n  // mine\n  \"ui\": {}\n}\n".to_vec();
        std::fs::write(&path, &commented).unwrap();
        assert!(preview(Provider::Gemini, true).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), commented);
        drop(home);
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
