// Claude Code hook installation.
//
// The rule from CLAUDE.md is strict and is followed to the letter:
// read ~/.claude/settings.json, take a dated backup, merge without touching
// anybody else's hooks, show the diff, and write only after an explicit click.
// What is written is exactly what the diff showed: a preview keeps the bytes it
// was made from and the bytes it would write, and applying writes those or
// nothing. What is Nobi's is written into the file's own text and nothing else in
// it moves (`jsonc::rewritten`), so the diff has Nobi's lines in it and no others;
// it compares the two texts, and whatever else changed would be seen there.
//
// Uninstall removes Nobi's own commands and nothing else: a matcher group
// shared with somebody else's hook keeps that hook, every other key keeps its
// place, and a settings.json that is a symlink stays one.
//
// Two more entries go with the hooks: they have Claude Code load Nobi's mod, which
// takes what the user writes into a session that waits (`claude_mod.rs`).
//
// The command is only the quoted relay path plus the event name. On Windows
// Claude Code runs hook commands through Git Bash, so the path uses forward
// slashes and anything with PowerShell or cmd in it breaks; on macOS and Linux it
// runs them through sh, and the path ("Application Support") may have a space.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use crate::claude_mod::{self, Stands};
use crate::i18n::{pick, say};
use crate::{settings, whose};

/// Every event the island reacts to, with the hook timeout written to settings.json.
/// PermissionRequest waits for a human, so it gets the decision timeout + 10 s.
/// So does PreToolUse: in the Claude desktop app, which never runs
/// PermissionRequest hooks, the relay asks the island from PreToolUse instead.
pub const HOOK_EVENTS: &[(&str, u64)] = &[
    ("SessionStart", 10),
    ("SessionEnd", 10),
    ("UserPromptSubmit", 10),
    ("PreToolUse", 120),
    ("PostToolUse", 10),
    ("PostToolUseFailure", 10),
    ("PermissionRequest", 120),
    ("Notification", 10),
    ("Stop", 10),
    ("StopFailure", 10),
    ("SubagentStart", 10),
    ("SubagentStop", 10),
    ("PreCompact", 10),
    ("PostCompact", 10),
];

/// The relay's file name without `.exe`. A hook command whose program is this
/// file is Nobi's; one that merely mentions it is not.
const RELAY: &str = "nobi-hook";
/// The relay's name before 3.0. Its entries are still ours: shown as out of
/// date, replaced by an update and taken out by a removal.
const LEGACY_RELAY: &str = "nobetci-hook";

/// Error for a write whose preview is unknown or no longer matches the file.
pub(crate) const STALE: &str = "stale_preview";
/// Error for an install while the relay the hooks would run is not in place.
pub(crate) const RELAY_MISSING: &str = "relay_missing";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HookStatus {
    pub installed: bool,
    pub settings_path: String,
    pub hook_path: String,
    pub hook_ready: bool,
    /// Events that currently have a Nobi entry.
    pub events: Vec<String>,
    /// Some entry points at a different relay path (an older install location), or a Claude Code
    /// that loads mods has no entry for Nobi's.
    pub stale: bool,
    /// Nobi's mod is switched off in Claude Code: what is written to a session that waits doesn't
    /// go in by itself.
    pub mod_off: bool,
    /// settings.json has a status line that is not ours, and Nobi can't read along: it leaves it alone.
    pub foreign_status_line: bool,
    /// The user's own status line stays what the terminal shows: Nobi reads along, or would.
    pub own_status_line: bool,
    /// Windows: no spelling of the relay's path runs in both Git Bash and
    /// PowerShell, so the hooks run only where Claude Code uses Git Bash.
    pub git_bash_only: bool,
    /// Claude Code seems to be on this computer (found.rs).
    pub found: bool,
    /// settings.json is there but couldn't be read or isn't valid JSON (a
    /// lock, permissions, a hand edit): whether Nobi's hooks are in it is
    /// unknown, and `installed` and `events` say nothing. The reader's own
    /// words, in the app's language. Null otherwise, also when there is no file.
    pub read_error: Option<String>,
}

/// The pseudo-event that stands for Claude Code's `statusLine` setting.
pub const STATUS_LINE: &str = "StatusLine";

/// Who owns the `statusLine` setting.
#[derive(Debug, PartialEq)]
enum StatusLineOwner {
    None,
    Ours,
    /// The user's own line, with Nobi reading along.
    Shared,
    Theirs,
}

/// Before the relay, and between it and the user's own command: both are given what came in, and what
/// the terminal shows is the user's alone, whatever relay stands there, an older one or none any more.
/// That the relay isn't the first word has a Nobi from before 4.6 take the line for the user's, and
/// leave it to them. The breaks keep a comment at the end of theirs from taking the bracket with it.
const TAKES_IN: &str = "nobi=$(cat); printf %s \"$nobi\" | ";
const READS_ALONG: &str = " >/dev/null 2>&1 & printf %s \"$nobi\" | (\n";
const THEIRS_ENDS: &str = "\n)";

fn status_line_owner(settings: &Value) -> StatusLineOwner {
    let command = match settings.get("statusLine") {
        None | Some(Value::Null) => return StatusLineOwner::None,
        Some(line) => line.get("command").and_then(Value::as_str).unwrap_or_default(),
    };
    if own_line(command).is_some() {
        StatusLineOwner::Shared
    } else if runs_relay(command) {
        StatusLineOwner::Ours
    } else {
        StatusLineOwner::Theirs
    }
}

/// The user's own command, where Nobi reads along.
fn own_line(command: &str) -> Option<&str> {
    let (relay, theirs) = command.strip_prefix(TAKES_IN)?.split_once(READS_ALONG)?;
    runs_relay(relay).then(|| theirs.strip_suffix(THEIRS_ENDS)).flatten()
}

fn reads_along(theirs: &str) -> String {
    format!("{TAKES_IN}{}{READS_ALONG}{theirs}{THEIRS_ENDS}", hook_command("statusline"))
}

/// The user's own command, if Nobi can read along. Not on Windows: Claude
/// Code runs the line in Git Bash or in PowerShell, whichever it finds, and one text that
/// pipes the same way in both there isn't.
fn to_share(settings: &Value) -> Option<&str> {
    let line = settings.get("statusLine")?;
    let theirs = line.get("command").and_then(Value::as_str).filter(|c| !c.trim().is_empty())?;
    let plain = line.get("type").and_then(Value::as_str) == Some("command");
    (!whose::is_windows() && plain && status_line_owner(settings) == StatusLineOwner::Theirs).then_some(theirs)
}

fn status_line_entry() -> Value {
    json!({ "type": "command", "command": hook_command("statusline"), "padding": 0 })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HookPreview {
    pub diff: String,
    /// Where the current file is copied before the write; null when there is no
    /// file yet, so there is nothing to back up.
    pub backup: Option<String>,
    pub settings_path: String,
    /// Names this exact preview: `apply` writes what it showed, or nothing.
    pub fingerprint: String,
    #[serde(flatten)]
    pub sum: Sum,
}

impl HookPreview {
    /// What the user has to look at before `change` is written; it is remembered as it is shown.
    pub(crate) fn of(change: Change) -> HookPreview {
        HookPreview {
            diff: change.diff.clone(),
            backup: change.backup_text(),
            settings_path: change.path_text(),
            sum: change.sum,
            fingerprint: remember(change),
        }
    }
}

/// A change in a word, for the line above the diff (src/settings/review.ts).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Sum {
    /// So many hooks come to a file that had none of Nobi's.
    pub hooks: usize,
    /// Nobi's plugin comes with them (`claude_mod.rs`).
    pub plugin: bool,
    /// The file is Nobi's own, whole.
    pub own_file: bool,
    /// Whatever in the file isn't Nobi's stays as it is, to the letter, but for the comma before a new neighbour.
    pub kept: bool,
}

/// Claude Code's user settings: ~/.claude/settings.json, or settings.json in
/// $CLAUDE_CONFIG_DIR when that names an absolute folder (Claude Code keeps its
/// whole configuration there then).
pub fn settings_path() -> PathBuf {
    let dir = match whose::far() {
        Some(machine) => machine.claude.as_ref().map_or_else(|| whose::home().join(".claude"), PathBuf::from),
        None => claude_dir(std::env::var_os("CLAUDE_CONFIG_DIR")),
    };
    whose::spelled(dir.join("settings.json"))
}

fn claude_dir(config_dir: Option<std::ffi::OsString>) -> PathBuf {
    config_dir.map(PathBuf::from).filter(|p| p.is_absolute()).unwrap_or_else(|| crate::sys::home().join(".claude"))
}

/// Reads `~/.claude/settings.json`.
///
/// The only error that means "start from nothing" is the file not being there.
/// Everything else — a lock held by another process, a permission problem, JSON
/// we cannot parse — is reported, because the alternative is treating somebody's
/// unreadable settings as an empty object and then writing that back over them.
pub(crate) fn read_settings() -> Result<Value, String> {
    snapshot(&settings_path()).map(|(value, _)| value)
}

fn snapshot(path: &Path) -> Result<(Value, Option<Vec<u8>>), String> {
    let bytes = settings_bytes(path)?;
    let value = parse_settings(bytes.as_deref().unwrap_or_default(), &path.display().to_string())?;
    Ok((value, bytes))
}

pub(crate) fn settings_bytes(path: &Path) -> Result<Option<Vec<u8>>, String> {
    if let Some(seen) = whose::looked_at(path) {
        return seen;
    }
    match std::fs::read(path) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(err) => Err(say!("Can't read {path}: {err}", "{path} okunamadı: {err}", path = path.display(), err = err)),
    }
}

/// The parsing half of `read_settings`, split out so it can be tested without a
/// home directory.
pub(crate) fn parse_settings(bytes: &[u8], path: &str) -> Result<Value, String> {
    // PowerShell writes a UTF-8 BOM with `Set-Content -Encoding utf8`, and
    // serde_json refuses it. Stripping it is safe and well defined; guessing at
    // anything else is not. (A rewrite puts it back: see `Layout`.)
    let text = settings::strip_bom(bytes);
    if text.iter().all(u8::is_ascii_whitespace) {
        return Ok(json!({}));
    }
    // With comments, as Gemini CLI and Qwen Code allow them, it is read all the same, and
    // changed without touching them (`Change::new`).
    let read = serde_json::from_slice::<Value>(text)
        .or_else(|err| std::str::from_utf8(text).ok().and_then(crate::jsonc::parse).ok_or(err));
    match read {
        Ok(v) if v.is_object() => Ok(v),
        Ok(_) => Err(say!(
            "{path} isn't a JSON object — Nobi won't touch it.",
            "{path} bir JSON nesnesi değil — Nobi dokunmayacak.",
            path = path
        )),
        Err(err) => Err(say!(
            "{path} isn't valid JSON ({err}). Fix or move it, then try again — Nobi won't overwrite it.",
            "{path} geçerli bir JSON değil ({err}). Düzeltip ya da taşıyıp tekrar dene — Nobi üzerine yazmayacak.",
            path = path,
            err = err
        )),
    }
}

fn hook_command(event: &str) -> String {
    match whose::far() {
        Some(machine) => single_quoted(&machine.relay, event),
        None => command_for(&settings::hook_exe_path().to_string_lossy(), event),
    }
}

/// Windows: Claude Code runs a hook in Git Bash, or in PowerShell when it cannot
/// find Git Bash. The Claude desktop app often cannot, even when the terminal can,
/// and in PowerShell a command that starts with a quoted path is only a string,
/// so the relay never ran. A bare path with forward slashes runs in both, so that
/// is written whenever the path allows it, trying the 8.3 short form for a path
/// with spaces. A path that fits neither gets Git Bash's single quotes, which
/// keep `$` and backticks literal (double quotes would expand them, and the
/// relay would never be found); `git_bash_only` says so in the status.
#[cfg(windows)]
fn command_for(exe: &str, event: &str) -> String {
    match both_shells_path(exe) {
        Some(bare) => format!("{bare} {event}"),
        None => single_quoted(&exe.replace('\\', "/"), event),
    }
}

/// The path as both Git Bash and PowerShell run it, if there is one.
fn both_shells_path(exe: &str) -> Option<String> {
    bare_path(exe).or_else(|| with_short_folders(exe, short_path))
}

/// `exe` with its folders in their 8.3 short form (`short`), when that is a
/// bare path. The file name stays as it is — `nobi-hook.exe` needs no
/// shortening — so the command still names the relay; its own short name
/// (`NOBETC~1.EXE`) would not, and older versions that wrote it left hooks
/// nothing recognised as Nobi's (see `short_alias`).
fn with_short_folders(exe: &str, short: impl Fn(&str) -> Option<String>) -> Option<String> {
    let (folders, name) = exe.rsplit_once(['/', '\\'])?;
    bare_path(&format!("{}/{name}", short(folders)?))
}

/// Whether the hooks can only run in Git Bash (Windows; never elsewhere).
pub fn git_bash_only() -> bool {
    cfg!(windows) && both_shells_path(&settings::hook_exe_path().to_string_lossy()).is_none()
}

/// `exe` with forward slashes, when no character in it means anything to Git
/// Bash or PowerShell: letters (any script), digits and `/ : . _ -`, with `~`
/// allowed after the start (8.3 names).
fn bare_path(exe: &str) -> Option<String> {
    let path = exe.replace('\\', "/");
    let plain =
        |(i, c): (usize, char)| c.is_alphanumeric() || matches!(c, '/' | ':' | '.' | '_' | '-') || (c == '~' && i > 0);
    (!path.is_empty() && path.char_indices().all(plain) && !path.starts_with('-')).then_some(path)
}

/// The 8.3 short form of `exe`, when the volume keeps one.
#[cfg(windows)]
fn short_path(exe: &str) -> Option<String> {
    use windows::core::HSTRING;
    use windows::Win32::Storage::FileSystem::GetShortPathNameW;
    let long = HSTRING::from(exe);
    let mut buf = vec![0u16; 1024];
    let n = unsafe { GetShortPathNameW(&long, Some(&mut buf)) } as usize;
    (n > 0 && n < buf.len()).then(|| String::from_utf16_lossy(&buf[..n]))
}

#[cfg(not(windows))]
fn short_path(_exe: &str) -> Option<String> {
    None
}

/// sh (macOS, Linux) and Git Bash: single quotes, so nothing in the path is ever
/// read as syntax; a quote in the path ends the quoting, adds itself, reopens.
fn single_quoted(exe: &str, event: &str) -> String {
    format!("'{}' {event}", exe.replace('\'', r"'\''"))
}

#[cfg(not(windows))]
fn command_for(exe: &str, event: &str) -> String {
    single_quoted(exe, event)
}

/// Whether a hook command runs Nobi's relay: its program — quoted, bare, or
/// after PowerShell's `&` (Codex on Windows) — is a file named nobi-hook or
/// nobi-hook.exe. A command that only mentions the relay (a script named
/// after it, an `echo`) belongs to somebody else and is never touched.
pub(crate) fn runs_relay(command: &str) -> bool {
    let rest = command.trim_start();
    let rest = rest.strip_prefix('&').map(str::trim_start).unwrap_or(rest);
    let program = first_word(rest);
    let mut parts = program.rsplit(['/', '\\']);
    let name = parts.next().unwrap_or_default();
    [RELAY, LEGACY_RELAY]
        .iter()
        .any(|relay| name.eq_ignore_ascii_case(relay) || name.eq_ignore_ascii_case(&format!("{relay}.exe")))
        || short_alias(name, parts)
}

/// Whether it runs the relay Nobi installed here, and no program that only has its name.
pub(crate) fn runs_installed_relay(command: &str) -> bool {
    let rest = command.trim_start();
    let program = first_word(rest.strip_prefix('&').unwrap_or(rest).trim_start());
    Path::new(&program) == settings::hook_exe_path()
}

/// Whether `name`, in the folders `parents` (innermost first), is the relay
/// under its Windows 8.3 short name: an `XXXXXX~N.EXE` in Nobi's own
/// `Nobi\bin`. Versions up to 2.4.1 wrote `…/Nobi/bin/NOBETC~1.EXE` for
/// a profile path with spaces; nothing else lives in that folder.
fn short_alias<'a>(name: &str, mut parents: impl Iterator<Item = &'a str>) -> bool {
    let Some(stem) =
        name.len().checked_sub(4).filter(|_| name.to_ascii_lowercase().ends_with(".exe")).map(|n| &name[..n])
    else {
        return false;
    };
    let eight_three = stem.split_once('~').is_some_and(|(head, number)| {
        (1..=6).contains(&head.len())
            && head.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-'))
            && !number.is_empty()
            && number.chars().all(|c| c.is_ascii_digit())
    });
    eight_three
        && parents.next().is_some_and(|folder| folder.eq_ignore_ascii_case("bin"))
        && parents
            .next()
            .is_some_and(|folder| folder.eq_ignore_ascii_case("nobi") || folder.eq_ignore_ascii_case("nobetci"))
}

/// The first shell word of `s` with its quoting removed: '…', "…", and `\'` or
/// `\"` outside quotes (the `'\''` idiom). Any other backslash is a Windows path
/// separator and stays.
fn first_word(s: &str) -> String {
    let mut out = String::new();
    let mut quote: Option<char> = None;
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        match quote {
            Some(q) if c == q => quote = None,
            Some(_) => out.push(c),
            None if c.is_whitespace() => break,
            None if c == '\'' || c == '"' => quote = Some(c),
            None if c == '\\' && matches!(chars.peek(), Some('\'' | '"')) => out.extend(chars.next()),
            None => out.push(c),
        }
    }
    out
}

fn hook_is_ours(hook: &Value) -> bool {
    hook.get("command").and_then(Value::as_str).is_some_and(runs_relay)
}

fn entry_is_ours(entry: &Value) -> bool {
    entry.get("hooks").and_then(Value::as_array).is_some_and(|hooks| hooks.iter().any(hook_is_ours))
}

/// `list` (one event's matcher groups) without Nobi's commands; None when
/// none was there. A group loses only our commands, and goes only when nothing
/// else was in it.
fn strip_ours(list: &[Value]) -> Option<Vec<Value>> {
    let mut found = false;
    let kept = list
        .iter()
        .filter_map(|entry| {
            let Some(hooks) = entry.get("hooks").and_then(Value::as_array) else { return Some(entry.clone()) };
            let others: Vec<Value> = hooks.iter().filter(|h| !hook_is_ours(h)).cloned().collect();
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

pub(crate) fn not_an_object(what: &str) -> String {
    say!(
        "The {what} setting isn't a JSON object — Nobi won't touch it.",
        "{what} ayarı bir JSON nesnesi değil — Nobi dokunmayacak.",
        what = what
    )
}

pub(crate) fn not_a_list(what: &str) -> String {
    say!(
        "{what} isn't a list — Nobi won't overwrite it.",
        "{what} bir liste değil — Nobi bu ayarı ezmeyecek.",
        what = what
    )
}

/// Settings with Nobi's entries for exactly `events` (none: every entry of
/// ours removed, whatever event it is under). Nothing that is not ours changes:
/// other hooks stay, in their groups; keys keep their order; a value that is not
/// the shape we would write into is refused, never overwritten.
fn with_events(existing: &Value, events: &[String]) -> Result<Value, String> {
    let mut root = existing.as_object().cloned().unwrap_or_default();
    let wanted = |event: &str| events.iter().any(|e| e == event);
    let adds_hooks = HOOK_EVENTS.iter().any(|(event, _)| wanted(event));

    match root.get("hooks").cloned() {
        Some(Value::Object(_)) | None | Some(Value::Null) => {
            let original = root.get("hooks").and_then(Value::as_object).cloned();
            let mut hooks = original.clone().unwrap_or_default();
            let mut touched: Vec<String> = Vec::new();
            // Ours out of every event, in place.
            let names: Vec<String> = hooks.keys().cloned().collect();
            for name in names {
                let stripped = hooks.get(&name).and_then(Value::as_array).and_then(|list| strip_ours(list));
                if let Some(list) = stripped {
                    hooks.insert(name.clone(), Value::Array(list));
                    touched.push(name);
                }
            }
            // Ours back for exactly the chosen events, at the end of each list.
            for (event, timeout) in HOOK_EVENTS.iter().filter(|(event, _)| wanted(event)) {
                let entry =
                    json!({ "hooks": [{ "type": "command", "command": hook_command(event), "timeout": timeout }] });
                match hooks.get_mut(*event) {
                    Some(Value::Array(list)) => list.push(entry),
                    None | Some(Value::Null) => {
                        hooks.insert((*event).to_string(), Value::Array(vec![entry]));
                    }
                    Some(_) => return Err(not_a_list(&format!("hooks.{event}"))),
                }
                touched.push((*event).to_string());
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
        }
        // Somebody else's value; none of ours can be in it.
        Some(_) if !adds_hooks => {}
        Some(_) => return Err(not_an_object("hooks")),
    }

    // The status line is a single setting, not a list: take it only when nobody
    // else has, and give back only our own. Ours keeps the user's own keys
    // (Claude Code's `padding`…) where they are; only what runs is rewritten.
    // A line of the user's own stays what the terminal shows: Nobi reads along.
    let runs = |command: String| {
        let mut line = existing["statusLine"].as_object().cloned().unwrap_or_default();
        line.insert("command".into(), json!(command));
        Value::Object(line)
    };
    let own = existing["statusLine"]["command"].as_str().and_then(own_line);
    match (status_line_owner(existing), wanted(STATUS_LINE)) {
        (StatusLineOwner::Theirs, true) => {
            if let Some(theirs) = to_share(existing) {
                root.insert("statusLine".into(), runs(reads_along(theirs)));
            }
        }
        (StatusLineOwner::Shared, wanted) => {
            let theirs = own.unwrap_or_default();
            root.insert("statusLine".into(), runs(if wanted { reads_along(theirs) } else { theirs.into() }));
        }
        (StatusLineOwner::None, true) => {
            root.insert("statusLine".into(), status_line_entry());
        }
        (StatusLineOwner::Ours, true) => {
            // Ours is an object with a command (status_line_owner).
            let mut line = existing["statusLine"].as_object().cloned().unwrap_or_default();
            line.insert("type".into(), json!("command"));
            line.insert("command".into(), json!(hook_command("statusline")));
            root.insert("statusLine".into(), Value::Object(line));
        }
        (StatusLineOwner::Ours, false) => {
            root.shift_remove("statusLine");
        }
        _ => {}
    }
    Ok(Value::Object(root))
}

/// Settings with every Nobi entry removed, and nothing else changed.
fn without_ours(existing: &Value) -> Result<Value, String> {
    with_events(existing, &[])
}

/// Down to the second: installing then uninstalling in the same minute must not
/// quietly overwrite the first backup (and a name already taken gets `-2`).
fn stamp() -> String {
    crate::sys::local_time().compact()
}

/// `<file name>.bak-<stamp>` next to `path`.
fn backup_path(path: &Path) -> PathBuf {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "settings.json".into());
    whose::spelled(path.with_file_name(format!("{name}.bak-{}", stamp())))
}

/// FNV-1a: plenty for telling apart the bytes of two previews.
pub(crate) fn fingerprint(bytes: &[u8]) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for b in bytes {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x1000_0000_01b3);
    }
    format!("{hash:016x}")
}

// ── Public API ────────────────────────────────────────────────────────────────

/// Our entry has another command (an older install location, or the quoted form
/// before 2.3.3 that PowerShell cannot run), or another timeout (2.3.2 gave
/// PreToolUse the decision timeout).
fn entry_is_stale(event: &str, entry: &Value) -> bool {
    let expected = hook_command(event);
    let timeout = HOOK_EVENTS.iter().find(|(e, _)| *e == event).map(|(_, t)| *t);
    entry.get("hooks").and_then(Value::as_array).into_iter().flatten().filter(|h| hook_is_ours(h)).any(|h| {
        h.get("command").and_then(Value::as_str) != Some(expected.as_str())
            || (timeout.is_some() && h.get("timeout").and_then(Value::as_u64) != timeout)
    })
}

/// The events of `settings` with an entry of ours (StatusLine included), and
/// whether any of them is stale.
fn installed_events(settings: &Value) -> (Vec<String>, bool) {
    let mut events = Vec::new();
    let mut stale = false;
    if let Some(hooks) = settings.get("hooks").and_then(Value::as_object) {
        for (event, list) in hooks {
            let ours: Vec<&Value> = list.as_array().into_iter().flatten().filter(|e| entry_is_ours(e)).collect();
            if ours.is_empty() {
                continue;
            }
            events.push(event.clone());
            stale |= ours.iter().any(|e| entry_is_stale(event, e));
        }
    }
    let line = &settings["statusLine"];
    let command = line["command"].as_str().unwrap_or_default();
    match status_line_owner(settings) {
        StatusLineOwner::Ours => {
            events.push(STATUS_LINE.to_string());
            // Only what runs is Nobi's: Claude Code's `padding` and any other key are the user's.
            stale |= line["type"].as_str() != Some("command") || command != hook_command("statusline");
        }
        StatusLineOwner::Shared => {
            events.push(STATUS_LINE.to_string());
            stale |= own_line(command).map(reads_along).as_deref() != Some(command);
        }
        StatusLineOwner::None | StatusLineOwner::Theirs => {}
    }
    (events, stale)
}

/// What the settings have of Nobi's: the events, whether they are out of date, and why they can't be read.
pub(crate) fn state() -> (Vec<String>, bool, Option<String>) {
    match read_settings() {
        Ok(settings) => {
            let (events, stale) = installed_events(&settings);
            (events, stale, None)
        }
        Err(err) => (Vec::new(), false, Some(err)),
    }
}

pub fn status() -> HookStatus {
    let (current, read_error) = match read_settings() {
        Ok(value) => (value, None),
        Err(err) => (json!({}), Some(err)),
    };
    let (events, mut stale) = installed_events(&current);
    let stands = claude_mod::stands(&current);
    stale |= !events.is_empty() && stands == Stands::Out && claude_mod::is_loaded_here();
    let hook_path = settings::hook_exe_path();
    HookStatus {
        mod_off: !events.is_empty() && stands == Stands::Off,
        foreign_status_line: status_line_owner(&current) == StatusLineOwner::Theirs && to_share(&current).is_none(),
        own_status_line: status_line_owner(&current) == StatusLineOwner::Shared || to_share(&current).is_some(),
        installed: !events.is_empty(),
        settings_path: settings_path().to_string_lossy().to_string(),
        hook_ready: hook_path.exists(),
        hook_path: hook_path.to_string_lossy().to_string(),
        events,
        stale,
        git_bash_only: git_bash_only(),
        found: crate::found::agent("claude", &settings_path()),
        read_error,
    }
}

/// The change an install (of exactly `events`) or a removal would make.
pub(crate) fn prepare(install: bool, events: &[String]) -> Result<Change, String> {
    let path = settings_path();
    let (current, before) = snapshot(&path)?;
    let mut next = if install { with_events(&current, events)? } else { without_ours(&current)? };
    let needs_relay = !installed_events(&next).0.is_empty();
    // Nobi's mod talks to this computer alone.
    if !whose::is_far() {
        claude_mod::set(&mut next, needs_relay);
    }
    let sum = sum_of(&current, &next)?;
    Ok(Change::new(path, before, &current, &next, install, needs_relay)?.saying(sum))
}

/// What a change of Claude Code's settings comes to.
fn sum_of(current: &Value, next: &Value) -> Result<Sum, String> {
    let hooks = |settings: &Value| installed_events(settings).0.iter().filter(|event| *event != STATUS_LINE).count();
    let has_plugin = |settings: &Value| claude_mod::stands(settings) == Stands::In;
    let is_new = hooks(current) == 0;
    Ok(Sum {
        hooks: if is_new { hooks(next) } else { 0 },
        plugin: is_new && !has_plugin(current) && has_plugin(next),
        own_file: false,
        kept: keeps(&theirs(current)?, &theirs(next)?),
    })
}

/// Whether all that is in `before` is in `after`, as it was: both without what is Nobi's.
pub(crate) fn keeps(before: &Value, after: &Value) -> bool {
    before.as_object().into_iter().flatten().all(|(key, value)| after.get(key) == Some(value))
}

/// What in Claude Code's settings isn't Nobi's. The user's own status line is, as it stands there: with Nobi
/// reading along it is another.
fn theirs(settings: &Value) -> Result<Value, String> {
    let mut rest = without_ours(settings)?;
    claude_mod::set(&mut rest, false);
    if status_line_owner(settings) == StatusLineOwner::Shared {
        rest["statusLine"] = settings["statusLine"].clone();
    }
    Ok(rest)
}

/// The diff the user has to look at before anything is written. Remembered
/// under its fingerprint, with the exact bytes it would write.
pub fn preview(install: bool, events: &[String]) -> Result<HookPreview, String> {
    let change = prepare(install, events)?;
    if change.needs_relay && !relay_ready() {
        return Err(RELAY_MISSING.into());
    }
    Ok(HookPreview::of(change))
}

/// Writes exactly what the preview `fingerprint` showed, after taking a dated
/// backup; returns where the backup went (None when there was no file).
///
/// If the file changed in between — another tool, another window, the user's
/// own editor — nothing is written (`stale_preview`), because the only thing
/// worse than not installing the hooks is silently reverting somebody else's edit.
pub fn apply(install: bool, fingerprint: &str) -> Result<Option<String>, String> {
    if install {
        // Claude Code looks for the mod the moment it reads the entry.
        claude_mod::write(claude_mod::stands(&read_settings()?) == Stands::Out)?;
    }
    let done = apply_reviewed(fingerprint, install, &settings_path());
    settle_mod();
    done
}

/// The mod's files go with its entries.
fn settle_mod() {
    if let Ok(settings) = read_settings() {
        claude_mod::settle(&settings);
    }
}

/// Removes every Nobi entry, with a dated backup, without a preview: the
/// uninstaller's `--remove-hooks`. None when there was nothing of ours.
pub fn remove_for_uninstall() -> Result<Option<String>, String> {
    let change = prepare(false, &[])?;
    let done = write_change(&change)
        .map(|kept| kept.map(|p| p.to_string_lossy().into_owned()))
        .map_err(|e| e.describe(&change.path));
    settle_mod();
    done
}

// ── Reviewed writes (shared with agent_hooks) ─────────────────────────────────

/// One change to an agent's settings file, exactly as the user reviews it: the
/// bytes the diff was made from and the bytes that will be written.
#[derive(Clone, Debug)]
pub(crate) struct Change {
    /// The file as the user knows it. A symlink stays one: the write goes to the
    /// file it names.
    pub path: PathBuf,
    /// None: there is no file yet.
    pub before: Option<Vec<u8>>,
    pub after: Vec<u8>,
    pub diff: String,
    /// Where the current file is copied first; None when there is none, or
    /// nothing changes.
    pub backup: Option<PathBuf>,
    pub install: bool,
    /// The new content runs the relay, so the relay must be in place first.
    pub needs_relay: bool,
    /// The file is Nobi's own and goes away whole, after its backup is kept.
    pub delete: bool,
    pub sum: Sum,
    /// Written into the file's own text: what differs, and nothing else.
    in_place: bool,
}

impl Change {
    /// The change from `current` (parsed from `before`) to `next`. What differs is
    /// written into the file's own text, and nothing else in it moves; a file nobody
    /// can do that to is written anew in its own indent, and the diff shows all of it.
    /// Not one with comments, which would be lost: where one stands inside what would
    /// change, it is left to the user. When nothing changes, nothing is written.
    pub(crate) fn new(
        path: PathBuf,
        before: Option<Vec<u8>>,
        current: &Value,
        next: &Value,
        install: bool,
        needs_relay: bool,
    ) -> Result<Change, String> {
        let same = current == next;
        let layout = Layout::of(before.as_deref());
        let text = text_of(before.as_deref());
        let into = if same { before.clone().or_else(|| Some(Vec::new())) } else { layout.write_into(&text, next) };
        let in_place = into.is_some();
        let after = match into {
            Some(after) => after,
            None if crate::jsonc::has_comments(&text) => {
                return Err(say!(
                    "{path} has comments inside the entries Nobi would change. Move them out of there, then try again — Nobi won't write over them.",
                    "{path} dosyasında, Nobi'nin değiştireceği girdilerin içinde yorumlar var. Onları oradan çıkarıp tekrar dene — Nobi üzerlerine yazmayacak.",
                    path = path.display()
                ));
            }
            None => layout.render(next),
        };
        let diff = unified_diff(&text, &text_of(Some(&after)));
        let backup = before.as_ref().filter(|_| !same).map(|_| backup_path(&path));
        let sum = Sum::default();
        Ok(Change { path, before, after, diff, backup, install, needs_relay, delete: false, sum, in_place })
    }

    /// With what the review says above the diff. That nothing of the user's changes it only says of a file
    /// whose own text was kept.
    pub(crate) fn saying(self, sum: Sum) -> Change {
        Change { sum: Sum { kept: sum.kept && self.in_place, ..sum }, ..self }
    }

    /// A file Nobi writes whole (a hook file or plugin of its own): `after`
    /// replaces whatever is there. When nothing changes, nothing is rewritten.
    pub(crate) fn whole(path: PathBuf, before: Option<Vec<u8>>, after: Vec<u8>, needs_relay: bool) -> Change {
        let diff = unified_diff(&text_of(before.as_deref()), &text_of(Some(&after)));
        let backup = before.as_ref().filter(|now| **now != after).map(|_| backup_path(&path));
        let sum = Sum { own_file: true, kept: true, ..Sum::default() };
        Change { path, before, after, diff, backup, install: true, needs_relay, delete: false, sum, in_place: false }
    }

    /// Lines of Nobi's put into a text file that is somebody else's, or taken out of it:
    /// `after` is `before` but for them.
    pub(crate) fn edited(path: PathBuf, before: Option<Vec<u8>>, after: Vec<u8>, install: bool) -> Change {
        Change { install, sum: Sum::default(), in_place: true, ..Self::whole(path, before, after, install) }
    }

    /// Taking Nobi's own file away: the diff shows every line going.
    pub(crate) fn removal(path: PathBuf, before: Option<Vec<u8>>) -> Change {
        let diff = unified_diff(&text_of(before.as_deref()), "");
        let backup = before.as_ref().map(|_| backup_path(&path));
        let delete = before.is_some();
        let sum = Sum { own_file: true, kept: true, ..Sum::default() };
        let after = Vec::new();
        Change { path, before, after, diff, backup, install: false, needs_relay: false, delete, sum, in_place: false }
    }

    /// Whether applying it writes anything.
    pub(crate) fn changes(&self) -> bool {
        if self.delete {
            return self.before.is_some();
        }
        match &self.before {
            Some(before) => *before != self.after,
            None => !self.after.is_empty(),
        }
    }

    pub(crate) fn backup_text(&self) -> Option<String> {
        self.backup.as_ref().map(|p| p.to_string_lossy().into_owned())
    }

    pub(crate) fn path_text(&self) -> String {
        self.path.to_string_lossy().into_owned()
    }

    /// Identifies this exact change: the file, both sides, and the direction.
    pub(crate) fn key(&self) -> String {
        let mut bytes = Vec::new();
        let mut part = |data: &[u8]| {
            bytes.extend_from_slice(&(data.len() as u64).to_le_bytes());
            bytes.extend_from_slice(data);
        };
        part(self.path.to_string_lossy().as_bytes());
        part(if self.before.is_some() { b"file" } else { b"none" });
        part(self.before.as_deref().unwrap_or_default());
        part(&self.after);
        part(if self.install { b"install" } else { b"remove" });
        part(if self.delete { b"delete" } else { b"write" });
        fingerprint(&bytes)
    }
}

/// Previews shown to the user, newest last: what `apply` may write.
static REVIEWED: Mutex<Vec<(String, Change)>> = Mutex::new(Vec::new());
const REVIEWS_KEPT: usize = 16;

/// Remembers a change the user is about to review; returns its fingerprint.
pub(crate) fn remember(change: Change) -> String {
    let key = change.key();
    let mut list = REVIEWED.lock().unwrap_or_else(PoisonError::into_inner);
    list.retain(|(k, _)| *k != key);
    list.push((key.clone(), change));
    let extra = list.len().saturating_sub(REVIEWS_KEPT);
    list.drain(..extra);
    key
}

fn reviewed(key: &str) -> Option<Change> {
    REVIEWED.lock().unwrap_or_else(PoisonError::into_inner).iter().find(|(k, _)| k == key).map(|(_, c)| c.clone())
}

fn forget(key: &str) {
    REVIEWED.lock().unwrap_or_else(PoisonError::into_inner).retain(|(k, _)| k != key);
}

/// Whether the relay the hooks run is in place.
pub(crate) fn relay_ready() -> bool {
    settings::hook_exe_path().is_file()
}

/// The relay as Nobi itself runs it. Started from Cursor's terminal or by Devin, Nobi has their variables, and with them
/// the relay would take what it is told for theirs (hook/src/foreign.rs).
pub(crate) fn own_relay() -> std::process::Command {
    let mut relay = crate::sys::command(settings::hook_exe_path());
    relay.env_remove("CURSOR_VERSION").env_remove("DEVIN_PROJECT_DIR");
    relay
}

/// Writes the change previewed under `key`, if it is one for `file` and
/// `install` and the file still holds what it was made from.
pub(crate) fn apply_reviewed(key: &str, install: bool, file: &Path) -> Result<Option<String>, String> {
    let Some(change) = reviewed(key).filter(|c| c.install == install && c.path == file) else {
        return Err(STALE.into());
    };
    if change.needs_relay && !relay_ready() {
        return Err(RELAY_MISSING.into());
    }
    match write_change(&change) {
        Ok(kept) => {
            forget(key);
            Ok(kept.map(|p| p.to_string_lossy().into_owned()))
        }
        Err(WriteError::Stale) => {
            forget(key);
            Err(STALE.into())
        }
        Err(err) => Err(err.describe(&change.path)),
    }
}

#[derive(Debug)]
pub(crate) enum WriteError {
    /// The file no longer holds what the change was made from.
    Stale,
    Io(String),
}

impl WriteError {
    /// In words, for a log or a message (the settings window gets `stale_preview`).
    pub(crate) fn describe(&self, path: &Path) -> String {
        match self {
            Self::Stale => say!(
                "{path} changed meanwhile; nothing was written.",
                "{path} bu sırada değişti; hiçbir şey yazılmadı.",
                path = path.display()
            ),
            Self::Io(err) => err.clone(),
        }
    }
}

fn io_failure(path: &Path, err: std::io::Error) -> WriteError {
    WriteError::Io(say!("Couldn't write {path}: {err}", "{path} yazılamadı: {err}", path = path.display(), err = err))
}

/// Writes `change.after` in place of the file — through a symlink, into the file
/// it names — after keeping `change.before` as the backup; a `delete` change
/// removes the file instead, backup first. Refuses when the file
/// no longer holds `change.before`. Returns where the backup went.
pub(crate) fn write_change(change: &Change) -> Result<Option<PathBuf>, WriteError> {
    if !change.changes() {
        return Ok(None);
    }
    static WRITE: Mutex<()> = Mutex::new(());
    let _one_at_a_time = WRITE.lock().unwrap_or_else(PoisonError::into_inner);
    let path = &change.path;
    let unchanged = || match settings_bytes(path) {
        Ok(now) if now == change.before => Ok(()),
        Ok(_) => Err(WriteError::Stale),
        Err(err) => Err(WriteError::Io(err)),
    };
    unchanged()?;
    let target = settings::real_path(path);
    if let Some(dir) = target.parent().filter(|d| !d.as_os_str().is_empty()) {
        std::fs::create_dir_all(dir).map_err(|e| io_failure(path, e))?;
    }
    if change.delete {
        let kept = match (&change.before, &change.backup) {
            (Some(bytes), Some(backup)) => {
                Some(settings::write_new_private(backup, bytes).map_err(|e| io_failure(backup, e))?)
            }
            _ => None,
        };
        unchanged()?;
        std::fs::remove_file(path).map_err(|e| io_failure(path, e))?;
        return Ok(kept);
    }
    let temp = settings::temp_beside(&target, "nobi");
    let result = (|| {
        settings::write_private(&temp, &change.after).map_err(|e| io_failure(path, e))?;
        keep_mode(&target, &temp);
        let kept = match (&change.before, &change.backup) {
            (Some(bytes), Some(backup)) => {
                Some(settings::write_new_private(backup, bytes).map_err(|e| io_failure(backup, e))?)
            }
            _ => None,
        };
        unchanged()?;
        std::fs::rename(&temp, &target).map_err(|e| io_failure(path, e))?;
        Ok(kept)
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    result
}

/// Gives the new file the old one's permissions (a rewrite changes the
/// content, not who may read it); a new file stays owner-only.
fn keep_mode(old: &Path, new: &Path) {
    #[cfg(unix)]
    if let Ok(meta) = std::fs::metadata(old) {
        let _ = std::fs::set_permissions(new, meta.permissions());
    }
    #[cfg(not(unix))]
    let _ = (old, new);
}

/// Copies the relay (nobi-hook) into Nobi's data folder on launch:
/// %LOCALAPPDATA%\Nobi\bin on Windows, ~/Library/Application Support/Nobi/bin
/// on macOS, ~/.local/share/nobi/bin on Linux. In a bundled install it comes
/// from the app resources; in `tauri dev` it sits next to the app in the
/// workspace target directory.
///
/// Every candidate is tried rather than just the first, because getting this
/// wrong is silent and fatal: `resources` used to be a glob, which made NSIS
/// mirror the source path into `_up_\target\release\`, no candidate matched, and
/// the relay was simply never installed. It only looked healthy on a developer
/// machine, where a leftover copy from `tauri dev` was already sitting in bin/.
pub fn ensure_hook_exe(app: &AppHandle) {
    let dest = settings::hook_exe_path();
    if git_bash_only() {
        crate::log::line(format!(
            "the relay's path ({}) has characters no hook command can run in both Git Bash and PowerShell; \
             the hooks run only where Claude Code uses Git Bash",
            dest.display()
        ));
    }
    let Some(dir) = dest.parent() else { return };
    if std::fs::create_dir_all(dir).is_err() {
        return;
    }
    note_language();
    settle_mod();
    crate::agent_hooks::settle();

    let name = settings::HOOK_EXE;
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(p) = app.path().resolve(name, tauri::path::BaseDirectory::Resource) {
        candidates.push(p);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            // Installed build, then `tauri dev` (target/debug) next to the
            // release hook the pre-build step produces.
            candidates.push(parent.join(name));
            // The bundle's own Resources, by hand: on macOS Tauri resolves
            // nothing when the app's path has a symlink in it (/tmp, or a
            // folder linked from another disk).
            #[cfg(target_os = "macos")]
            candidates.push(parent.join("../Resources").join(name));
            candidates.push(parent.join("../release").join(name));
            // Belt and braces: where the old glob form used to land it.
            candidates.push(parent.join("_up_/target/release").join(name));
        }
    }

    let tried: Vec<String> = candidates.iter().map(|p| p.display().to_string()).collect();
    let Some(src) = candidates.into_iter().find(|p| p.exists()) else {
        crate::log::line(format!("{name} not found — Claude Code hooks cannot work. Looked in: {}", tried.join(", ")));
        return;
    };
    install_relay(&src, &dest);
    name_relay(&dest);
    // Every start, not only the one that migrated: installs moved by 3.0.0
    // still have the old relay in place.
    if let Some(legacy) = crate::migrate::legacy_relay_path() {
        refresh_legacy_relay(&src, &legacy);
    }
}

/// The file next to the relay that holds the UI language (one of `i18n::codes`),
/// for the few words the relay prints itself: the opt-in status line
/// (`app_lang` in hook/src/main.rs).
pub const RELAY_LANG: &str = "lang";

/// One writer at a time, so the last language applied is the one on disk.
static LANG_LOCK: Mutex<()> = Mutex::new(());

/// Tells the relay the UI language: at every start and after every language
/// change (`apply_settings`).
pub fn note_language() {
    let _one = LANG_LOCK.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(dir) = settings::hook_exe_path().parent() {
        write_relay_lang(dir, crate::i18n::current());
    }
}

/// Puts `lang` in `dir`'s language file, through a temporary file renamed over
/// it, so the relay reads one language or the other and never a part; whether
/// it wrote. Only when it differs, and never into a folder that isn't there:
/// without the relay nobody reads it.
fn write_relay_lang(dir: &Path, lang: &str) -> bool {
    let want = lang.as_bytes();
    let target = dir.join(RELAY_LANG);
    if !dir.is_dir() || std::fs::read(&target).is_ok_and(|have| have == want) {
        return false;
    }
    let temp = dir.join(format!("{RELAY_LANG}.new-{}", std::process::id()));
    match std::fs::write(&temp, want).and_then(|()| std::fs::rename(&temp, &target)) {
        Ok(()) => true,
        Err(err) => {
            let _ = std::fs::remove_file(&temp);
            crate::log::line(format!("could not tell the relay the language at {}: {err}", target.display()));
            false
        }
    }
}

/// Gives the relay from before 3.0, where it is still in place, the current
/// relay's bytes, and says whether it did. Hook entries written before the
/// rename still run it until the user updates them through the reviewed diff,
/// and the old relay talks only to the old app's socket, which nothing serves any
/// more: Claude Code and Codex lose the island, and up to 2.4.1 every Cursor
/// shell and MCP command is denied. The relay never looks at its own path, so
/// the same program under the old name reaches Nobi.
///
/// Only a plain file of the user's own is replaced. A link is never followed,
/// the folder is never made, and the file is never deleted: Cursor's
/// fail-closed hooks would refuse every command whose program is missing.
fn refresh_legacy_relay(src: &Path, legacy: &Path) -> bool {
    let Ok(meta) = std::fs::symlink_metadata(legacy) else { return false };
    if !meta.file_type().is_file() {
        return false;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        // SAFETY: geteuid has no preconditions and cannot fail.
        if meta.uid() != unsafe { libc::geteuid() } {
            return false;
        }
    }
    let replaced = install_relay(src, legacy);
    if replaced {
        crate::log::line(format!(
            "gave the old relay at {} the current relay, so hooks that still run it reach Nobi",
            legacy.display()
        ));
    }
    replaced
}

/// Puts the relay `src` at `dest`; whether a new copy was written.
#[cfg(windows)]
fn install_relay(src: &Path, dest: &Path) -> bool {
    for old in left_aside(dest) {
        // One that still runs stays until another start.
        let _ = std::fs::remove_file(old);
    }
    let same = match (std::fs::metadata(src), std::fs::metadata(dest)) {
        (Ok(a), Ok(b)) => a.len() == b.len() && a.modified().ok() == b.modified().ok(),
        _ => false,
    };
    if same {
        return false;
    }
    let fresh = settings::temp_beside(dest, "new");
    match std::fs::copy(src, &fresh).and_then(|_| replace_running(&fresh, dest)) {
        Ok(()) => true,
        Err(err) => {
            let _ = std::fs::remove_file(&fresh);
            crate::log::line(format!("could not install the relay at {}: {err}", dest.display()));
            false
        }
    }
}

/// Has the relay answer to its short name beside it (`command.rs`). A copy of its own: an agent has that one open for
/// as long as its session lasts (`nobi mcp`), and nothing is to wait for it that waits for the relay.
#[cfg(windows)]
fn name_relay(relay: &Path) {
    let short = crate::command::short_path();
    for old in left_aside(&short) {
        let _ = std::fs::remove_file(old);
    }
    let is = |path: &Path| std::fs::metadata(path).ok().map(|of| (of.len(), of.modified().ok()));
    if is(relay) == is(&short) {
        return;
    }
    let fresh = settings::temp_beside(&short, "new");
    if let Err(err) = std::fs::copy(relay, &fresh).and_then(|_| replace_running(&fresh, &short)) {
        let _ = std::fs::remove_file(&fresh);
        crate::log::line(format!("the relay has no short name at {}: {err}", short.display()));
    }
}

/// Has the relay answer to its short name beside it (`command.rs`).
#[cfg(not(windows))]
fn name_relay(relay: &Path) {
    let short = crate::command::short_path();
    if std::fs::read_link(&short).is_ok_and(|to| Some(to.as_os_str()) == relay.file_name()) {
        return;
    }
    let fresh = settings::temp_beside(&short, "new");
    let made = std::os::unix::fs::symlink(settings::HOOK_EXE, &fresh).and_then(|()| std::fs::rename(&fresh, &short));
    if let Err(err) = made {
        let _ = std::fs::remove_file(&fresh);
        crate::log::line(format!("the relay has no short name at {}: {err}", short.display()));
    }
}

/// Puts `fresh` in the place of `dest`. A relay that waits for the user's words runs for as long as its session
/// does (hook/src/post.rs), and Windows lets nobody write over a program that runs; under another name it goes on.
#[cfg(any(windows, test))]
fn replace_running(fresh: &Path, dest: &Path) -> std::io::Result<()> {
    if std::fs::rename(fresh, dest).is_ok() {
        return Ok(());
    }
    let aside = settings::temp_beside(dest, "old");
    std::fs::rename(dest, &aside)?;
    std::fs::rename(fresh, dest).inspect_err(|_| {
        let _ = std::fs::rename(&aside, dest);
    })
}

/// The relays that were put aside, and copies that were never finished.
#[cfg(any(windows, test))]
fn left_aside(dest: &Path) -> Vec<PathBuf> {
    let name = dest.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let ours = [format!("{name}.old-"), format!("{name}.new-")];
    let all = dest.parent().and_then(|dir| std::fs::read_dir(dir).ok()).into_iter().flatten().flatten();
    all.filter(|entry| ours.iter().any(|start| entry.file_name().to_string_lossy().starts_with(start)))
        .map(|entry| entry.path())
        .collect()
}

/// For the uninstaller: waits until no relay runs that listens for a session, as Windows deletes no program
/// that runs. Each of them looks for its mod every few seconds, and that is gone by now.
#[cfg(windows)]
pub fn wait_for_relays() {
    let relay = settings::hook_exe_path();
    let runs = |path: &PathBuf| path.exists() && std::fs::OpenOptions::new().write(true).open(path).is_err();
    for _ in 0..40 {
        if !left_aside(&relay).iter().chain([&relay]).any(runs) {
            return;
        }
        std::thread::sleep(std::time::Duration::from_millis(200));
    }
}

/// Puts the relay `src` at `dest`; whether a new copy was written.
#[cfg(not(windows))]
fn install_relay(src: &Path, dest: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;

    let bytes = match std::fs::read(src) {
        Ok(b) => b,
        Err(err) => {
            crate::log::line(format!("could not read the relay at {}: {err}", src.display()));
            return false;
        }
    };
    if std::fs::read(dest).is_ok_and(|have| have == bytes) {
        return false;
    }
    // A fresh file renamed over the old one: a hook running right now keeps the
    // copy it started from (rewriting a running binary in place can get it
    // killed), and the new file carries none of the app bundle's extended
    // attributes, so it runs from Claude Code like any program of yours.
    let temp = dest.with_extension(format!("new-{}", std::process::id()));
    let result = std::fs::write(&temp, &bytes)
        .and_then(|_| std::fs::set_permissions(&temp, std::fs::Permissions::from_mode(0o755)))
        .and_then(|_| std::fs::rename(&temp, dest));
    match result {
        Ok(()) => true,
        Err(err) => {
            let _ = std::fs::remove_file(&temp);
            crate::log::line(format!("could not install the relay at {}: {err}", dest.display()));
            false
        }
    }
}

// ── The file's own layout ─────────────────────────────────────────────────────

/// How a JSON file is laid out: its indent, line endings, BOM and final newline.
/// What Nobi writes into it goes by them, and so does a file that has to be written
/// anew. What serde normalises then (a duplicate key, the spelling of a number or an
/// escape) shows in the diff, which compares text, not parsed values.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Layout {
    bom: bool,
    crlf: bool,
    indent: String,
    final_newline: bool,
}

impl Layout {
    /// The layout of `bytes`; two spaces, LF and a final newline for a new file.
    pub(crate) fn of(bytes: Option<&[u8]>) -> Layout {
        let fresh = Layout { bom: false, crlf: false, indent: "  ".into(), final_newline: true };
        let Some(bytes) = bytes else { return fresh };
        let bom = bytes.len() != settings::strip_bom(bytes).len();
        let text = String::from_utf8_lossy(settings::strip_bom(bytes));
        if text.trim().is_empty() {
            return Layout { bom, ..fresh };
        }
        let crlf = text.find('\n').is_some_and(|i| text[..i].ends_with('\r'));
        let indent = text
            .lines()
            .skip(1)
            .find_map(|line| {
                let lead: String = line.chars().take_while(|c| *c == ' ' || *c == '\t').collect();
                (!lead.is_empty() && lead.len() < line.trim_end().len()).then_some(lead)
            })
            .map(|lead| if lead.starts_with('\t') { "\t".to_string() } else { " ".repeat(lead.len().min(8)) })
            .unwrap_or(fresh.indent);
        Layout { bom, crlf, indent, final_newline: text.ends_with('\n') }
    }

    pub(crate) fn render(&self, value: &Value) -> Vec<u8> {
        let mut json = Vec::new();
        let formatter = serde_json::ser::PrettyFormatter::with_indent(self.indent.as_bytes());
        let mut serializer = serde_json::Serializer::with_formatter(&mut json, formatter);
        if value.serialize(&mut serializer).is_err() {
            json = serde_json::to_vec_pretty(value).unwrap_or_default();
        }
        let mut text = String::from_utf8(json).unwrap_or_default();
        if self.final_newline {
            text.push('\n');
        }
        if self.crlf {
            // Raw newlines only ever separate JSON tokens; inside strings they are `\n`.
            text = text.replace('\n', "\r\n");
        }
        let mut out = if self.bom { vec![0xEF, 0xBB, 0xBF] } else { Vec::new() };
        out.extend_from_slice(text.as_bytes());
        out
    }
}

impl Layout {
    /// `text` with what makes it say `next` written into it, and not another letter changed; None when that can't
    /// be done. A file that isn't there yet begins with nothing in it.
    fn write_into(&self, text: &str, next: &Value) -> Option<Vec<u8>> {
        let new = if self.crlf { "{}\r\n" } else { "{}\n" };
        let text = if text.trim().is_empty() { new } else { text };
        let written = crate::jsonc::rewritten(text, next, &self.indent)?;
        // What was written has to say what was meant, or nothing is; and to whoever takes no comments, too, where
        // the file could be read without them.
        let reads = if crate::jsonc::has_comments(text) {
            crate::jsonc::parse(&written)
        } else {
            serde_json::from_str(&written).ok()
        };
        (reads.as_ref() == Some(next)).then(|| {
            let mut out = if self.bom { vec![0xEF, 0xBB, 0xBF] } else { Vec::new() };
            out.extend_from_slice(written.as_bytes());
            out
        })
    }
}

/// The text of a file for the diff (its BOM, kept either way, left out).
fn text_of(bytes: Option<&[u8]>) -> String {
    String::from_utf8_lossy(settings::strip_bom(bytes.unwrap_or_default())).into_owned()
}

// ── Minimal unified diff (LCS) ────────────────────────────────────────────────

/// The longest-common-subsequence table is (n+1)·(m+1) cells; past this many,
/// the changed middle is shown as one block instead.
const LCS_CELLS: usize = 4_000_000;

/// Which line endings a text uses: (CRLF, bare LF).
fn endings(text: &str) -> (bool, bool) {
    let crlf = text.matches("\r\n").count();
    (crlf > 0, text.matches('\n').count() > crlf)
}

/// A line of the diff, its carriage return (if it is shown) as a visible ␍.
fn shown(line: &str) -> std::borrow::Cow<'_, str> {
    match line.strip_suffix('\r') {
        Some(rest) => format!("{rest}\u{240D}").into(),
        None => line.into(),
    }
}

/// A line diff with three lines of context: `  ` kept, `- ` removed, `+ ` added.
/// Settings files are short, so a plain LCS over the lines between the common
/// head and tail is the simplest honest diff.
///
/// What is written into a file keeps the endings of its lines. A file that is written
/// anew has one kind throughout (`Layout`), and where that changes any line's — a file
/// that mixed CRLF and LF — line endings count as part of the lines, a carriage return
/// shows as ␍, and a note on top says so: no byte changes behind a line shown as unchanged.
pub(crate) fn unified_diff(before: &str, after: &str) -> String {
    let (was, now) = (endings(before), endings(after));
    let endings_change = was != (false, false) && now != (false, false) && was != now;
    fn lines(text: &str, with_endings: bool) -> Vec<&str> {
        if with_endings {
            text.split_inclusive('\n').map(|l| l.strip_suffix('\n').unwrap_or(l)).collect()
        } else {
            text.lines().collect()
        }
    }
    let a: Vec<&str> = lines(before, endings_change);
    let b: Vec<&str> = lines(after, endings_change);
    let head = a.iter().zip(&b).take_while(|(x, y)| x == y).count();
    let tail = a[head..].iter().rev().zip(b[head..].iter().rev()).take_while(|(x, y)| x == y).count();
    let (mid_a, mid_b) = (&a[head..a.len() - tail], &b[head..b.len() - tail]);

    let mut out: Vec<String> = a[..head].iter().map(|l| format!("  {}", shown(l))).collect();
    let (n, m) = (mid_a.len(), mid_b.len());
    if (n + 1).saturating_mul(m + 1) > LCS_CELLS {
        out.extend(mid_a.iter().map(|l| format!("- {}", shown(l))));
        out.extend(mid_b.iter().map(|l| format!("+ {}", shown(l))));
    } else {
        let mut lcs = vec![vec![0u32; m + 1]; n + 1];
        for i in (0..n).rev() {
            for j in (0..m).rev() {
                lcs[i][j] = if mid_a[i] == mid_b[j] { lcs[i + 1][j + 1] + 1 } else { lcs[i + 1][j].max(lcs[i][j + 1]) };
            }
        }
        let (mut i, mut j) = (0usize, 0usize);
        while i < n && j < m {
            if mid_a[i] == mid_b[j] {
                out.push(format!("  {}", shown(mid_a[i])));
                i += 1;
                j += 1;
            } else if lcs[i + 1][j] >= lcs[i][j + 1] {
                out.push(format!("- {}", shown(mid_a[i])));
                i += 1;
            } else {
                out.push(format!("+ {}", shown(mid_b[j])));
                j += 1;
            }
        }
        out.extend(mid_a[i..].iter().map(|l| format!("- {}", shown(l))));
        out.extend(mid_b[j..].iter().map(|l| format!("+ {}", shown(l))));
    }
    out.extend(a[a.len() - tail..].iter().map(|l| format!("  {}", shown(l))));

    // Keep three lines of context around each change so the panel stays readable.
    let changed: Vec<usize> =
        out.iter().enumerate().filter(|(_, l)| l.starts_with('+') || l.starts_with('-')).map(|(i, _)| i).collect();
    if changed.is_empty() {
        return pick("No change.", "Değişiklik yok.").into();
    }
    let mut keep = vec![false; out.len()];
    for idx in changed {
        let lo = idx.saturating_sub(3);
        let hi = (idx + 4).min(out.len());
        keep[lo..hi].fill(true);
    }
    let mut result = String::new();
    if endings_change {
        let note = say!(
            "Line endings become {ending} throughout; {mark} marks a CR.",
            "Satır sonları baştan sona {ending} olacak; {mark} bir CR'yi gösterir.",
            ending = if now.0 { "CRLF" } else { "LF" },
            mark = '\u{240D}'
        );
        result.push_str(&format!("@@ {note} @@\n"));
    }
    let mut gap = false;
    for (idx, line) in out.iter().enumerate() {
        if keep[idx] {
            result.push_str(line);
            result.push('\n');
            gap = false;
        } else if !gap {
            result.push_str("  …\n");
            gap = true;
        }
    }
    result
}

/// Held by tests that point the home folder somewhere else, and by tests that
/// build the relay's command twice and compare: that path follows the home folder.
#[cfg(test)]
pub(crate) static HOME_LOCK: Mutex<()> = Mutex::new(());

#[cfg(test)]
pub(crate) fn home_lock() -> std::sync::MutexGuard<'static, ()> {
    HOME_LOCK.lock().unwrap_or_else(PoisonError::into_inner)
}

/// A fresh home folder for a test: home, the relay's folder (%LOCALAPPDATA% on
/// Windows) and Claude's, Codex's and Gemini CLI's folders all point into it until it is
/// dropped, which puts the environment back. Holds `HOME_LOCK` meanwhile.
#[cfg(test)]
pub(crate) struct TempHome {
    pub dir: PathBuf,
    saved: Vec<(&'static str, Option<std::ffi::OsString>)>,
    _lock: std::sync::MutexGuard<'static, ()>,
}

#[cfg(test)]
impl TempHome {
    pub(crate) fn new(name: &str) -> TempHome {
        let lock = home_lock();
        let dir = std::env::temp_dir().join(format!("nobi-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let vars = [
            "HOME",
            "USERPROFILE",
            "LOCALAPPDATA",
            "XDG_DATA_HOME",
            "CLAUDE_CONFIG_DIR",
            "CODEX_HOME",
            "GEMINI_CLI_HOME",
            "QWEN_HOME",
            "COPILOT_HOME",
            "XDG_CONFIG_HOME",
            "GROK_HOME",
            "CODEBUDDY_CONFIG_DIR",
            "MIMOCODE_HOME",
            "PI_CODING_AGENT_DIR",
            "KIMI_CODE_HOME",
            "VIBE_HOME",
            "DSH_HOME",
            "HERMES_HOME",
            "MINIMAX_DATA_DIR",
            "APPDATA",
        ];
        let saved = vars.iter().map(|v| (*v, std::env::var_os(v))).collect();
        std::env::set_var(if cfg!(windows) { "USERPROFILE" } else { "HOME" }, &dir);
        std::env::set_var("LOCALAPPDATA", &dir);
        for var in [
            "XDG_DATA_HOME",
            "CLAUDE_CONFIG_DIR",
            "CODEX_HOME",
            "GEMINI_CLI_HOME",
            "QWEN_HOME",
            "COPILOT_HOME",
            "XDG_CONFIG_HOME",
            "GROK_HOME",
            "CODEBUDDY_CONFIG_DIR",
            "MIMOCODE_HOME",
            "PI_CODING_AGENT_DIR",
            "KIMI_CODE_HOME",
            "VIBE_HOME",
            "DSH_HOME",
            "HERMES_HOME",
            "MINIMAX_DATA_DIR",
            "APPDATA",
        ] {
            std::env::remove_var(var);
        }
        TempHome { dir, saved, _lock: lock }
    }
}

#[cfg(test)]
impl Drop for TempHome {
    fn drop(&mut self) {
        for (var, value) in self.saved.drain(..) {
            match value {
                Some(value) => std::env::set_var(var, value),
                None => std::env::remove_var(var),
            }
        }
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn all_events() -> Vec<String> {
        HOOK_EVENTS.iter().map(|(e, _)| e.to_string()).collect()
    }

    fn merged(existing: &Value, events: &[String]) -> Value {
        with_events(existing, events).unwrap()
    }

    #[test]
    fn whoever_started_nobi_is_not_taken_for_who_speaks_to_its_relay() {
        let relay = own_relay();
        let without: Vec<_> = relay.get_envs().filter(|(_, value)| value.is_none()).map(|(name, _)| name).collect();
        assert!(["CURSOR_VERSION", "DEVIN_PROJECT_DIR"]
            .iter()
            .all(|name| without.contains(&std::ffi::OsStr::new(name))));
    }

    #[test]
    fn the_relay_is_told_the_language_only_when_it_changes() {
        let dir = std::env::temp_dir().join(format!("nobi-relay-lang-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        assert!(!write_relay_lang(&dir, "tr"), "no relay folder, nothing written");
        assert!(!dir.exists(), "and the folder is not made");
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join(RELAY_LANG);
        assert!(write_relay_lang(&dir, "tr"));
        assert_eq!(std::fs::read(&file).unwrap(), b"tr");
        assert!(!write_relay_lang(&dir, "tr"), "the same language is not written again");
        assert!(write_relay_lang(&dir, "en"));
        assert_eq!(std::fs::read(&file).unwrap(), b"en");
        let left: Vec<_> = std::fs::read_dir(&dir).unwrap().flatten().map(|e| e.file_name()).collect();
        assert_eq!(left, vec![std::ffi::OsString::from(RELAY_LANG)], "no temporary file stays behind");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn only_the_chosen_events_are_written() {
        let existing = serde_json::json!({
            "hooks": { "Stop": [{ "hooks": [{ "type": "command", "command": "other.exe" }] }] }
        });
        let first = merged(&existing, &all_events());
        let chosen = vec!["PermissionRequest".to_string(), "Stop".to_string()];
        let after = merged(&first, &chosen);
        let hooks = after["hooks"].as_object().unwrap();
        assert!(hooks.contains_key("PermissionRequest"));
        assert!(!hooks.contains_key("PreToolUse"), "unchosen events lose our entry");
        let stop = hooks["Stop"].as_array().unwrap();
        assert_eq!(stop.len(), 2, "someone else's Stop hook stays, ours is added");
    }

    const WHERE: &str = "settings.json";

    #[test]
    fn a_utf8_bom_is_stripped_not_treated_as_corruption() {
        // PowerShell 5's `Set-Content -Encoding utf8` produces exactly this.
        let mut bytes = vec![0xEF, 0xBB, 0xBF];
        bytes.extend_from_slice(br#"{"model":"opus","hooks":{}}"#);
        let parsed = parse_settings(&bytes, WHERE).expect("a BOM must not defeat the parser");
        assert_eq!(parsed["model"], "opus");
    }

    #[test]
    fn unreadable_content_is_an_error_never_an_empty_object() {
        // This is the whole bug: returning {} here meant `merged()` produced a
        // file containing nothing but Nobi's hooks, and the write replaced
        // everything the user had.
        for bad in [&b"{ not json"[..], &b"[1,2,3]"[..], &b"\"a string\""[..]] {
            assert!(parse_settings(bad, WHERE).is_err(), "content we cannot use must refuse, not come back empty");
        }
    }

    #[test]
    fn empty_and_whitespace_files_start_from_nothing() {
        assert_eq!(parse_settings(b"", WHERE).unwrap(), json!({}));
        assert_eq!(parse_settings(b"  \n\t ", WHERE).unwrap(), json!({}));
    }

    #[test]
    fn merging_keeps_every_other_setting_and_every_foreign_hook() {
        let existing = serde_json::json!({
            "model": "claude-opus-5",
            "theme": "dark",
            "enabledPlugins": ["a", "b"],
            "hooks": {
                "PreToolUse": [
                    { "hooks": [{ "type": "command", "command": "someone-elses-tool.exe" }] }
                ],
                "SomeEventWeDoNotTouch": [
                    { "hooks": [{ "type": "command", "command": "keep-me.exe" }] }
                ]
            }
        });

        let after = merged(&existing, &all_events());
        assert_eq!(after["model"], "claude-opus-5");
        assert_eq!(after["theme"], "dark");
        assert_eq!(after["enabledPlugins"], serde_json::json!(["a", "b"]));

        let pre = after["hooks"]["PreToolUse"].as_array().unwrap();
        assert!(
            pre.iter().any(|e| serde_json::to_string(e).unwrap().contains("someone-elses-tool.exe")),
            "another tool's hook was dropped"
        );
        assert!(pre.iter().any(entry_is_ours), "our own hook was not added");
        assert!(after["hooks"]["SomeEventWeDoNotTouch"].is_array());

        // And removing ours puts it back exactly as it was — the same text, so
        // the same key order too (Map equality alone would not notice a swap).
        let cleaned = without_ours(&after).unwrap();
        assert_eq!(serde_json::to_string_pretty(&cleaned).unwrap(), serde_json::to_string_pretty(&existing).unwrap());
    }

    #[test]
    fn a_foreign_hook_sharing_a_group_with_ours_survives_update_and_removal() {
        let ours = json!({ "type": "command", "command": hook_command("Stop"), "timeout": 10 });
        let theirs = json!({ "type": "command", "command": "~/bin/notify-done.sh" });
        let existing = json!({
            "hooks": { "Stop": [{ "matcher": "", "hooks": [ours, theirs.clone()] }] }
        });
        let removed = without_ours(&existing).unwrap();
        assert_eq!(removed["hooks"]["Stop"], json!([{ "matcher": "", "hooks": [theirs.clone()] }]));
        // An update moves ours into a group of its own and leaves theirs where it was.
        let updated = merged(&existing, &["Stop".to_string()]);
        let stop = updated["hooks"]["Stop"].as_array().unwrap();
        assert_eq!(stop[0], json!({ "matcher": "", "hooks": [theirs] }));
        assert_eq!(stop.len(), 2);
        assert!(entry_is_ours(&stop[1]));
    }

    #[test]
    fn removal_keeps_every_other_key_where_it_was() {
        let _home = home_lock();
        // Map::remove is a swap_remove under preserve_order: `model` used to jump
        // into the place of `hooks`, and the reviewed diff showed it as changed.
        let installed = merged(&json!({ "permissions": {}, "model": "opus", "env": {} }), &all_events());
        let existing: Value = serde_json::from_str(&format!(
            r#"{{"permissions":{{"allow":[]}},"hooks":{},"model":"opus","env":{{"A":"1"}},"statusLine":{}}}"#,
            installed["hooks"],
            status_line_entry()
        ))
        .unwrap();
        let removed = without_ours(&existing).unwrap();
        let keys: Vec<&String> = removed.as_object().unwrap().keys().collect();
        assert_eq!(keys, ["permissions", "model", "env"]);
        // Unticking one event keeps the order of the others.
        let mut events = all_events();
        events.retain(|e| e != "Notification");
        let fewer = merged(&installed, &events);
        let before: Vec<&String> =
            installed["hooks"].as_object().unwrap().keys().filter(|k| *k != "Notification").collect();
        let after: Vec<&String> = fewer["hooks"].as_object().unwrap().keys().collect();
        assert_eq!(before, after);
    }

    #[test]
    fn a_foreign_command_that_only_mentions_the_relay_is_not_ours() {
        for ours in [
            "'/Users/a/Library/Application Support/Nobi/bin/nobi-hook' Stop",
            r"'/Users/o'\''neil/nobi-hook' Stop",
            "C:/Users/afrap/AppData/Local/Nobi/bin/nobi-hook.exe Stop",
            r#""C:/Users/a b/AppData/Local/Nobi/bin/nobi-hook.exe" Stop"#,
            r"& 'C:\Users\x\AppData\Local\Nobi\bin\nobi-hook.exe' codex Stop",
            r"& 'C:\Users\o''neil\AppData\Local\Nobi\bin\nobi-hook.exe' codex Stop",
            "/home/dev/.local/share/nobi/bin/nobi-hook statusline",
            "nobi-hook Stop",
        ] {
            assert!(runs_relay(ours), "{ours}");
        }
        for theirs in [
            "~/bin/notify-nobi-hook-events.sh",
            "echo nobi-hook",
            "bash -c 'nobi-hook Stop'",
            "/opt/nobi-hook-wrapper Stop",
            "",
        ] {
            assert!(!runs_relay(theirs), "{theirs}");
        }
        let theirs =
            json!({ "hooks": { "Stop": [{ "hooks": [{ "type": "command", "command": "~/bin/log-nobi-hook.sh" }] }] } });
        assert_eq!(without_ours(&theirs).unwrap(), theirs);
        assert!(installed_events(&theirs).0.is_empty());
    }

    /// With a space in the profile path, versions up to 2.4.1
    /// wrote the relay under its 8.3 name (…/Nobi/bin/NOBETC~1.EXE). Those
    /// entries are Nobi's for status, update and removal; new ones keep
    /// the file's own name and shorten only the folders.
    #[test]
    fn a_relay_written_with_its_short_name_is_still_ours() {
        let old = "C:/Users/JOHNDO~1/AppData/Local/Nobetci/bin/NOBETC~1.EXE";
        for ours in [
            format!("{old} Stop"),
            format!("\"{old}\" PermissionRequest"),
            "C:/Users/JOHNDO~1/AppData/Local/nobetci/BIN/nobetc~2.exe Stop".to_string(),
            r"C:\Users\JOHNDO~1\AppData\Local\Nobetci\bin\NOBETC~1.EXE Stop".to_string(),
            "C:/Users/JOHNDO~1/AppData/Local/Nobi/bin/NOBI-H~1.EXE Stop".to_string(),
            // The relay from before 3.0 under its own name.
            "C:/Users/dev/AppData/Local/Nobetci/bin/nobetci-hook.exe Stop".to_string(),
            "/home/dev/.local/share/nobetci/bin/nobetci-hook PreToolUse".to_string(),
        ] {
            assert!(runs_relay(&ours), "{ours}");
        }
        for theirs in [
            "C:/tools/NOBETC~1.EXE Stop",
            "C:/Users/x/Nobetci/NOBETC~1.EXE Stop",
            "/usr/bin/nobetci-hook-wrapper.sh Stop",
            "C:/Users/x/Nobi/bin/notes~1.txt Stop",
            "C:/Users/x/Nobi/bin/NOBIHOOK.EXE Stop",
            "C:/Users/x/Nobi/bin/TOOLONGNAME~1.EXE Stop",
            "C:/Users/x/Nobi/bin/AB~X.EXE Stop",
        ] {
            assert!(!runs_relay(theirs), "{theirs}");
        }
        // Status, update and removal all see it.
        let installed = serde_json::json!({
            "model": "opus",
            "hooks": {
                "Stop": [{ "hooks": [
                    { "type": "command", "command": format!("{old} Stop"), "timeout": 10 },
                    { "type": "command", "command": "other.exe" }
                ] }],
                "PermissionRequest": [{ "hooks": [{ "type": "command", "command": format!("{old} PermissionRequest") }] }]
            },
            "statusLine": { "type": "command", "command": format!("{old} statusline"), "padding": 0 }
        });
        let (events, stale) = installed_events(&installed);
        assert_eq!(events, ["Stop", "PermissionRequest", STATUS_LINE], "{events:?}");
        assert!(stale, "an update rewrites them in the current form");
        assert_eq!(status_line_owner(&installed), StatusLineOwner::Ours);
        let updated = merged(&installed, &["Stop".to_string()]);
        let stop: Vec<&str> = updated["hooks"]["Stop"]
            .as_array()
            .unwrap()
            .iter()
            .flat_map(|group| group["hooks"].as_array().unwrap())
            .filter_map(|h| h["command"].as_str())
            .collect();
        assert_eq!(stop.iter().filter(|c| runs_relay(c)).count(), 1, "replaced, not doubled: {stop:?}");
        assert!(stop.contains(&"other.exe"));
        let removed = without_ours(&installed).unwrap();
        assert!(installed_events(&removed).0.is_empty(), "{removed}");
        assert_eq!(removed["hooks"]["Stop"][0]["hooks"][0]["command"], "other.exe");
        assert_eq!(removed["model"], "opus");
    }

    #[test]
    fn only_the_folders_are_shortened() {
        let short = |folders: &str| Some(folders.replace("John Doe", "JOHNDO~1"));
        assert_eq!(
            with_short_folders(r"C:\Users\John Doe\AppData\Local\Nobi\bin\nobi-hook.exe", short).as_deref(),
            Some("C:/Users/JOHNDO~1/AppData/Local/Nobi/bin/nobi-hook.exe")
        );
        let command = format!("{} Stop", with_short_folders(r"C:\Users\John Doe\x\nobi-hook.exe", short).unwrap());
        assert!(runs_relay(&command), "{command}");
        // No short form, or one that still needs quotes: no bare path.
        assert_eq!(with_short_folders(r"C:\Users\John Doe\nobi-hook.exe", |_| None), None);
        assert_eq!(with_short_folders(r"C:\Users\a&b\nobi-hook.exe", |f| Some(f.to_string())), None);
        assert_eq!(with_short_folders("nobi-hook.exe", short), None);
    }

    /// The reviewed change of a file that holds `before`, to what `next` makes of it.
    fn change_of(before: &str, next: impl Fn(&Value) -> Value) -> Change {
        let current = parse_settings(before.as_bytes(), WHERE).unwrap();
        let next = next(&current);
        Change::new(PathBuf::from("x/settings.json"), Some(before.into()), &current, &next, true, true).unwrap()
    }

    fn with_stop(current: &Value) -> Value {
        merged(current, &["Stop".to_string()])
    }

    /// Nobi has nothing for the middle of a list. Whoever had would write the whole file anew.
    fn with_a_list_that_grows_inside(current: &Value) -> Value {
        let mut next = current.clone();
        next["list"] = json!([1, 2, 3]);
        next
    }

    /// A file whose lines end in CRLF and LF alike keeps every one of them. Written anew it
    /// has one of them throughout, and the diff shows every line that changes.
    #[test]
    fn a_line_ending_that_changes_shows_in_the_diff() {
        let before = "{\r\n  \"model\": \"opus\",\n  \"list\": [1, 3]\n}\n";
        let kept = change_of(before, with_stop);
        let after = String::from_utf8(kept.after).unwrap();
        assert!(
            after.starts_with("{\r\n  \"model\": \"opus\",\n  \"list\": [1, 3],\r\n  \"hooks\": {\r\n"),
            "{after:?}"
        );
        assert!(!kept.diff.contains('\u{240D}') && !kept.diff.starts_with("@@"), "{}", kept.diff);

        let change = change_of(before, with_a_list_that_grows_inside);
        let after = String::from_utf8(change.after.clone()).unwrap();
        assert_eq!(after.matches("\r\n").count(), after.matches('\n').count(), "CRLF throughout");
        let diff = &change.diff;
        assert!(diff.starts_with("@@ "), "{diff}");
        assert!(diff.contains("CRLF"), "{diff}");
        assert!(diff.contains("-   \"model\": \"opus\",\n"), "{diff}");
        assert!(diff.contains("+   \"model\": \"opus\",\u{240D}\n"), "{diff}");
        // A file that is CRLF throughout stays CRLF and diffs as before.
        let uniform = before.replace("\r\n", "\n").replace('\n', "\r\n");
        for change in [change_of(&uniform, with_stop), change_of(&uniform, with_a_list_that_grows_inside)] {
            let after = String::from_utf8(change.after).unwrap();
            assert_eq!(after.matches("\r\n").count(), after.matches('\n').count(), "{after:?}");
            assert!(!change.diff.contains('\u{240D}') && !change.diff.starts_with("@@"), "{}", change.diff);
            assert!(change.diff.contains("    \"model\": \"opus\""), "{}", change.diff);
        }
        assert_eq!(unified_diff("a\r\nb\n", "a\r\nb\n"), pick("No change.", "Değişiklik yok."));
    }

    #[test]
    fn values_of_another_shape_are_refused_never_overwritten() {
        let odd = json!({ "hooks": { "Stop": "keep this" } });
        assert!(with_events(&odd, &["Stop".to_string()]).is_err());
        // Not chosen: left as it is.
        assert_eq!(merged(&odd, &["PreToolUse".to_string()])["hooks"]["Stop"], "keep this");
        assert_eq!(without_ours(&odd).unwrap(), odd);
        let not_an_object = json!({ "hooks": "someone else's value" });
        assert!(with_events(&not_an_object, &all_events()).is_err());
        assert_eq!(without_ours(&not_an_object).unwrap(), not_an_object);
        // Nothing to add and nothing to take: an empty install leaves no `hooks: {}` behind.
        assert_eq!(merged(&json!({ "model": "x" }), &[]), json!({ "model": "x" }));
    }

    #[cfg(windows)]
    #[test]
    fn the_command_runs_in_git_bash_and_powershell() {
        assert_eq!(
            command_for(r"C:\Users\afrap\AppData\Local\Nobi\bin\nobi-hook.exe", "Stop"),
            "C:/Users/afrap/AppData/Local/Nobi/bin/nobi-hook.exe Stop"
        );
        // A path that does not exist has no short form; it gets Git Bash's quoting.
        assert_eq!(
            command_for(r"C:\Users\a b\NoSuchFolder\nobi-hook.exe", "Stop"),
            r"'C:/Users/a b/NoSuchFolder/nobi-hook.exe' Stop"
        );
        assert_eq!(
            command_for(r"C:\Users\ca$h\NoSuchFolder\nobi-hook.exe", "Stop"),
            r"'C:/Users/ca$h/NoSuchFolder/nobi-hook.exe' Stop"
        );
    }

    #[test]
    fn git_bash_quoting_keeps_dollars_and_backticks_literal() {
        // What the Windows fallback writes: single quotes, where Git Bash expands
        // nothing (double quotes would turn C:/Users/ca$h into C:/Users/ca).
        assert_eq!(
            single_quoted("C:/Users/ca$h/AppData/Local/Nobi/bin/nobi-hook.exe", "Stop"),
            "'C:/Users/ca$h/AppData/Local/Nobi/bin/nobi-hook.exe' Stop"
        );
        assert_eq!(single_quoted("C:/Users/a`b/x.exe", "Stop"), "'C:/Users/a`b/x.exe' Stop");
        assert!(runs_relay(&single_quoted("C:/Users/o'neil/AppData/Local/Nobi/bin/nobi-hook.exe", "Stop")));
    }

    #[test]
    fn a_bare_path_is_written_only_when_no_shell_reads_anything_in_it() {
        assert_eq!(
            bare_path(r"C:\Users\afrap\AppData\Local\Nobi\bin\nobi-hook.exe").as_deref(),
            Some("C:/Users/afrap/AppData/Local/Nobi/bin/nobi-hook.exe")
        );
        assert_eq!(bare_path(r"C:\Users\Şükrü\nobi-hook.exe").as_deref(), Some("C:/Users/Şükrü/nobi-hook.exe"));
        assert_eq!(bare_path(r"C:\Users\JOHNDO~1\nobi-hook.exe").as_deref(), Some("C:/Users/JOHNDO~1/nobi-hook.exe"));
        for odd in [
            r"C:\Users\a b\x.exe",
            r"C:\Users\o'neil\x.exe",
            r"C:\Users\a,b\x.exe",
            r"C:\Users\a$b\x.exe",
            r"C:\Users\a&b\x.exe",
            r"C:\Users\(x)\x.exe",
            r"C:\Users\a;b\x.exe",
            r"C:\Users\a`b\x.exe",
            r"C:\Users\a@b\x.exe",
            r"C:\Users\a#b\x.exe",
            "~/x.exe",
            "-x.exe",
            "",
        ] {
            assert_eq!(bare_path(odd), None, "{odd}");
        }
    }

    #[cfg(not(windows))]
    #[test]
    fn the_command_quotes_the_path_for_sh() {
        assert_eq!(
            command_for("/Users/a/Library/Application Support/Nobi/bin/nobi-hook", "Stop"),
            "'/Users/a/Library/Application Support/Nobi/bin/nobi-hook' Stop"
        );
        // A quote in the path cannot end the quoting early.
        assert_eq!(command_for("/Users/o'neil/nobi-hook", "Stop"), r"'/Users/o'\''neil/nobi-hook' Stop");
        assert!(!git_bash_only());
    }

    #[test]
    fn a_fingerprint_notices_any_change() {
        assert_eq!(fingerprint(b"{}"), fingerprint(b"{}"));
        assert_ne!(fingerprint(b"{}"), fingerprint(b"{ }"));
        assert_ne!(fingerprint(b""), fingerprint(b"{}"));
    }

    #[test]
    fn claude_config_dir_moves_the_settings_file_when_absolute() {
        // The home folder is read on both sides: no test may move it meanwhile.
        let _home = home_lock();
        let abs = std::env::temp_dir().join("claude-config");
        assert_eq!(claude_dir(Some(abs.clone().into_os_string())), abs);
        assert_eq!(claude_dir(Some("relative/dir".into())), crate::sys::home().join(".claude"));
        assert_eq!(claude_dir(Some("~/claude".into())), crate::sys::home().join(".claude"));
        assert_eq!(claude_dir(None), crate::sys::home().join(".claude"));
    }

    #[test]
    fn a_rewrite_keeps_the_files_own_layout() {
        let value = json!({ "model": "opus", "hooks": { "Stop": [] } });
        // Tabs, CRLF, a BOM and no final newline: all kept.
        let tabbed = "\u{FEFF}{\r\n\t\"model\": \"opus\"\r\n}".as_bytes();
        let layout = Layout::of(Some(tabbed));
        assert_eq!(layout, Layout { bom: true, crlf: true, indent: "\t".into(), final_newline: false });
        let out = String::from_utf8(layout.render(&value)).unwrap();
        assert_eq!(out, "\u{FEFF}{\r\n\t\"model\": \"opus\",\r\n\t\"hooks\": {\r\n\t\t\"Stop\": []\r\n\t}\r\n}");
        // Four spaces.
        let four = Layout::of(Some(b"{\n    \"a\": 1\n}\n"));
        assert_eq!(four.indent, "    ");
        assert!(four.final_newline && !four.crlf && !four.bom);
        // A new file, an empty one and a one-line one get two spaces.
        assert_eq!(Layout::of(None).indent, "  ");
        assert_eq!(Layout::of(Some(b"")).indent, "  ");
        assert_eq!(Layout::of(Some(br#"{"a":{"b":1}}"#)).indent, "  ");
    }

    #[test]
    fn the_diff_shows_what_a_rewrite_normalises() {
        // A duplicated key keeps only its last value once parsed. It isn't touched as long as Nobi writes into
        // the file; written anew, the line that disappears is shown, as the diff is of the text.
        let before = "{\n  \"model\": \"sonnet\",\n  \"model\": \"opus\",\n  \"list\": [1, 3]\n}\n";
        let kept = change_of(before, with_stop);
        assert!(kept.diff.contains("+   \"hooks\": {") && !kept.diff.contains("-   \"model\""), "{}", kept.diff);
        assert!(String::from_utf8_lossy(&kept.after).contains("\"sonnet\""));
        let anew = change_of(before, with_a_list_that_grows_inside);
        assert!(anew.diff.contains("-   \"model\": \"sonnet\","), "{}", anew.diff);
        let claim = Sum { kept: true, ..Sum::default() };
        assert!(kept.saying(claim).sum.kept && !anew.saying(claim).sum.kept, "nobody says of that file that it stays");
        // Nothing to change: nothing rewritten, no backup, "No change."
        let same = change_of(before, Value::clone);
        assert!(!same.changes());
        assert_eq!(same.backup, None);
        assert!(!same.diff.contains("\n+") && !same.diff.starts_with('+'));
    }

    /// The lines of `diff` that begin with `mark`, without it.
    fn lines<'a>(diff: &'a str, mark: &str) -> Vec<&'a str> {
        diff.lines().filter_map(|line| line.strip_prefix(mark)).collect()
    }

    /// The report that led to it: a list on one line stood there as removed and added again.
    #[test]
    fn the_diff_has_nobis_lines_in_it_and_a_comma() {
        let _home = home_lock();
        let own = "{\n  \"permissions\": {\n    \"allow\": [\"Bash(npm test)\", \"Bash(git status)\"]\n  },\n  \"model\": \"opus\"\n}\n";
        let change = change_of(own, |current| {
            let mut next = merged(current, &all_events());
            claude_mod::set(&mut next, true);
            next
        });
        assert_eq!(lines(&change.diff, "- "), ["  \"model\": \"opus\""]);
        let added = lines(&change.diff, "+ ");
        assert_eq!(added[0], "  \"model\": \"opus\",");
        // A line for each hook, whole.
        for (event, timeout) in HOOK_EVENTS {
            let hook = json!(hook_command(event));
            let line = format!(
                "    \"{event}\": [{{ \"hooks\": [{{ \"type\": \"command\", \"command\": {hook}, \"timeout\": {timeout} }}] }}]"
            );
            assert_eq!(added.iter().filter(|added| added.trim_end_matches(',') == line).count(), 1, "{line}");
        }
        assert_eq!(added.len(), 1 + HOOK_EVENTS.len() + 2 + 6, "{}", change.diff);
    }

    /// What stands above the diff is counted, and that nothing of the user's changes is said only where it is so.
    #[test]
    fn the_review_says_what_comes_and_whether_the_rest_stays() {
        let home = TempHome::new("sums");
        let relay = settings::hook_exe_path();
        for dir in [settings_path().parent().unwrap(), relay.parent().unwrap()] {
            std::fs::create_dir_all(dir).unwrap();
        }
        std::fs::write(&relay, b"relay").unwrap();
        let sum = |file: &str, install: bool, events: &[String]| {
            std::fs::write(settings_path(), file).unwrap();
            preview(install, events).unwrap().sum
        };
        let new = |hooks: usize| Sum { hooks, plugin: true, own_file: false, kept: true };
        let own = "{\n  \"hooks\": { \"Stop\": [ { \"hooks\": [ { \"type\": \"command\", \"command\": \"other\" } ] } ] },\n  \"a\": 1\n}\n";
        for file in ["", "{}", own, "{\"a\":[1,2]}"] {
            assert_eq!(sum(file, true, &all_events()), new(14), "{file}");
            assert_eq!(sum(file, true, &["Stop".into(), "SessionEnd".into()]), new(2), "{file}");
        }
        // Connected, another choice of events, and disconnected again: nothing is new, and the rest is as it was.
        std::fs::write(settings_path(), own).unwrap();
        apply(true, &preview(true, &all_events()).unwrap().fingerprint).unwrap();
        let connected = std::fs::read_to_string(settings_path()).unwrap();
        let rest = Sum { kept: true, ..Sum::default() };
        assert_eq!(sum(&connected, true, &["Stop".into()]), rest);
        assert_eq!(sum(&connected, false, &[]), rest);
        apply(false, &preview(false, &[]).unwrap().fingerprint).unwrap();
        assert_eq!(std::fs::read_to_string(settings_path()).unwrap(), own, "to the letter");
        // A status line of the user's own that Nobi reads along with is another line in their file, and back.
        let line = "{ \"statusLine\": { \"type\": \"command\", \"command\": \"mine\" } }";
        let with_line = [all_events(), vec![STATUS_LINE.to_string()]].concat();
        assert_eq!(sum(line, true, &with_line), Sum { kept: cfg!(windows), ..new(14) });
        assert_eq!(sum("{}", true, &with_line), new(14), "Nobi's own takes nobody's place, and is no hook");
        #[cfg(unix)]
        {
            apply(
                true,
                &{
                    std::fs::write(settings_path(), line).unwrap();
                    preview(true, &with_line).unwrap()
                }
                .fingerprint,
            )
            .unwrap();
            assert!(!preview(false, &[]).unwrap().sum.kept);
        }
        drop(home);
    }

    /// Whatever Claude Code's file looks like, Nobi's connection comes with nothing of it changed, and goes without
    /// a trace.
    #[test]
    fn any_file_is_what_it_was_once_nobi_has_gone() {
        use crate::jsonc::tests::{any_object, Dice, Style};
        let _home = home_lock();
        let hook = |command: &str| json!({ "type": "command", "command": command });
        for seed in 1..=300 {
            let dice = &mut Dice(seed * 0x2545_F491);
            let mut own = any_object(dice, 2);
            let events = ["Stop", "PreToolUse", "Other"];
            let hooks = (0..dice.below(4)).map(|n| {
                let group = json!([{ "matcher": "*", "hooks": [hook("~/bin/a.sh"), hook("echo nobi-hook")] }]);
                (events[n % 3].to_string(), group)
            });
            let hooks: serde_json::Map<String, Value> = hooks.collect();
            if !hooks.is_empty() {
                own["hooks"] = Value::Object(hooks);
            }
            let style = Style::any(dice);
            let file = style.write(&own, dice);
            let connect = |current: &Value| {
                let mut next = merged(current, &all_events());
                claude_mod::set(&mut next, true);
                next
            };
            let with = change_of(&file.text, connect);
            let text = String::from_utf8(with.after.clone()).unwrap();
            assert!(with.in_place && sum_of(&own, &connect(&own)).unwrap().kept, "{seed}: {text}");
            // Taken letter by letter it is all still there.
            let mut left = text.chars();
            assert!(file.text.chars().all(|c| left.any(|other| other == c)), "{seed}:\n{}", with.diff);
            let back = change_of(&text, |current| {
                let mut next = without_ours(current).unwrap();
                claude_mod::set(&mut next, false);
                next
            });
            assert_eq!(String::from_utf8(back.after).unwrap(), file.text, "{seed}");
        }
    }

    #[test]
    fn a_huge_change_is_shown_without_a_huge_table() {
        let a: String = (0..3000).map(|i| format!("a{i}\n")).collect();
        let b: String = (0..3000).map(|i| format!("b{i}\n")).collect();
        let diff = unified_diff(&a, &b);
        assert_eq!(diff.lines().filter(|l| l.starts_with("- ")).count(), 3000);
        assert_eq!(diff.lines().filter(|l| l.starts_with("+ ")).count(), 3000);
        let small = unified_diff("a\nb\nc\n", "a\nx\nc\n");
        assert_eq!(small, "  a\n- b\n+ x\n  c\n");
    }

    /// Everything filesystem-shaped lives in one test on purpose: it points the
    /// home folder (USERPROFILE / HOME) at a temp directory, and that is
    /// process-wide.
    #[test]
    fn writing_backs_up_preserves_and_refuses_a_changed_file() {
        let home = TempHome::new("hooks");
        let tmp = home.dir.clone();
        std::fs::create_dir_all(tmp.join(".claude")).unwrap();

        let path = settings_path();
        assert!(path.starts_with(&tmp), "the test must not touch the real home");

        // No file: nothing installed, nothing wrong. A file that isn't JSON:
        // whether the hooks are in it is unknown, and the status says why.
        assert!(status().read_error.is_none());
        std::fs::write(&path, br#"{"model": "opus",, "hooks": {"#).unwrap();
        let broken = status();
        assert!(!broken.installed);
        assert!(broken.read_error.as_deref().is_some_and(|e| e.contains("JSON")), "{:?}", broken.read_error);
        std::fs::remove_file(&path).unwrap();

        // Without the relay in place, an install is refused before anything is shown.
        assert!(!relay_ready());
        assert_eq!(preview(true, &all_events()).unwrap_err(), RELAY_MISSING);
        let relay = settings::hook_exe_path();
        assert!(relay.starts_with(&tmp));
        std::fs::create_dir_all(relay.parent().unwrap()).unwrap();
        std::fs::write(&relay, b"relay").unwrap();

        // A real-shaped file, written the way PowerShell 5 would: UTF-8 with BOM.
        let original = r#"{"model":"claude-opus-5","theme":"dark","tui":{"x":1},"hooks":{"PreToolUse":[{"hooks":[{"type":"command","command":"other-tool.exe"}]}]}}"#;
        let mut bytes = vec![0xEF, 0xBB, 0xBF];
        bytes.extend_from_slice(original.as_bytes());
        std::fs::write(&path, &bytes).unwrap();

        // Install.
        let plan = preview(true, &all_events()).expect("a BOM must not stop the preview");
        assert!(plan.diff.contains("nobi-hook"), "the diff must show what changes");
        let shown_backup = plan.backup.clone().expect("there is a file to back up");
        assert_eq!(apply(false, &plan.fingerprint).unwrap_err(), STALE, "a preview applies only to its direction");
        let backup = apply(true, &plan.fingerprint).expect("install should succeed").expect("a backup");
        assert_eq!(apply(true, &plan.fingerprint).unwrap_err(), STALE, "a preview is written once");
        assert!(
            backup == shown_backup || backup.starts_with(&shown_backup),
            "the backup is the one the preview named ({shown_backup} vs {backup})"
        );

        // The backup holds the original bytes, BOM and all.
        assert_eq!(std::fs::read(&backup).unwrap(), bytes);

        // Everything else survived, and so did the other tool's hook; the BOM too.
        let written = std::fs::read(&path).unwrap();
        assert!(written.starts_with(&[0xEF, 0xBB, 0xBF]), "the file keeps its BOM");
        let after = parse_settings(&written, WHERE).unwrap();
        assert_eq!(after["model"], "claude-opus-5");
        assert_eq!(after["theme"], "dark");
        assert_eq!(after["tui"]["x"], 1);
        let pre = after["hooks"]["PreToolUse"].as_array().unwrap();
        assert!(pre.iter().any(|e| serde_json::to_string(e).unwrap().contains("other-tool.exe")));
        assert!(status().installed);

        // What is written is what was previewed, even if the chosen events
        // change between the preview and the click.
        let only_stop = preview(true, &["Stop".to_string()]).unwrap();
        let _later = preview(true, &all_events()).unwrap();
        apply(true, &only_stop.fingerprint).unwrap();
        assert_eq!(status().events, ["Stop"]);

        // A file that moved since the preview is refused, and left alone.
        let stale = preview(false, &[]).unwrap();
        std::fs::write(&path, br#"{"model":"someone-else-edited-this"}"#).unwrap();
        assert_eq!(apply(false, &stale.fingerprint).unwrap_err(), STALE);
        let untouched: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(untouched["model"], "someone-else-edited-this");
        assert_eq!(apply(true, "never-previewed").unwrap_err(), STALE);

        // No file yet: nothing to back up, and the preview says so.
        std::fs::remove_file(&path).unwrap();
        let fresh = preview(true, &all_events()).unwrap();
        assert_eq!(fresh.backup, None);
        assert_eq!(apply(true, &fresh.fingerprint).unwrap(), None);
        assert!(status().installed);

        // The uninstall path: ours out, theirs kept, a backup made.
        let mut value: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        value["hooks"]["Stop"][0]["hooks"]
            .as_array_mut()
            .unwrap()
            .push(json!({ "type": "command", "command": "~/bin/notify-done.sh" }));
        std::fs::write(&path, serde_json::to_vec_pretty(&value).unwrap()).unwrap();
        let removed = remove_for_uninstall().unwrap().expect("a backup");
        assert!(Path::new(&removed).exists());
        let left: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert!(installed_events(&left).0.is_empty());
        assert_eq!(
            left["hooks"]["Stop"][0]["hooks"],
            json!([{ "type": "command", "command": "~/bin/notify-done.sh" }])
        );
        assert_eq!(remove_for_uninstall().unwrap(), None, "nothing of ours left: nothing written");

        // A symlinked settings.json stays a link; the file it names gets the hooks.
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let dotfiles = tmp.join("dotfiles");
            std::fs::create_dir_all(&dotfiles).unwrap();
            let real = dotfiles.join("claude-settings.json");
            std::fs::write(&real, b"{\n  \"model\": \"opus\"\n}\n").unwrap();
            std::fs::set_permissions(&real, std::fs::Permissions::from_mode(0o644)).unwrap();
            std::fs::remove_file(&path).unwrap();
            std::os::unix::fs::symlink(&real, &path).unwrap();
            let plan = preview(true, &["Stop".to_string()]).unwrap();
            apply(true, &plan.fingerprint).unwrap();
            assert!(std::fs::symlink_metadata(&path).unwrap().file_type().is_symlink(), "still a link");
            assert!(String::from_utf8(std::fs::read(&real).unwrap()).unwrap().contains("nobi-hook"));
            assert_eq!(std::fs::metadata(&real).unwrap().permissions().mode() & 0o777, 0o644, "mode kept");
            assert_eq!(std::fs::read_dir(&dotfiles).unwrap().count(), 1, "no temporary file left there");
            std::fs::remove_file(&path).unwrap();
        }

        // Content we cannot parse is refused before anything is written.
        std::fs::write(&path, b"{ broken").unwrap();
        assert!(preview(true, &all_events()).is_err());
        assert!(remove_for_uninstall().is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"{ broken");
        drop(home);
    }

    /// The mod comes with the hooks, shown in the same diff, and goes with them: its entries and its files.
    #[test]
    fn the_mod_comes_and_goes_with_the_hooks() {
        let home = TempHome::new("claude-mod");
        let (path, relay) = (settings_path(), settings::hook_exe_path());
        for dir in [path.parent().unwrap().join("sessions"), relay.parent().unwrap().into()] {
            std::fs::create_dir_all(dir).unwrap();
        }
        std::fs::write(&relay, b"relay").unwrap();
        let folder = settings::local_dir().join("claude-mod");
        let register = folder.join("nobi/hooks/register.js");
        let own = "{\n  \"model\": \"opus\",\n  \"enabledPlugins\": {\n    \"a@b\": true\n  }\n}\n";
        std::fs::write(&path, own).unwrap();
        let read = || parse_settings(&std::fs::read(&path).unwrap(), WHERE).unwrap();
        let go = |install: bool| apply(install, &preview(install, &all_events()).unwrap().fingerprint).unwrap();

        let plan = preview(true, &all_events()).unwrap();
        let added = |text: &str| plan.diff.lines().any(|line| line.starts_with('+') && line.contains(text));
        assert!(
            added("\"nobi@nobi\": true") && added("\"extraKnownMarketplaces\"") && added("claude-mod"),
            "{}",
            plan.diff
        );
        assert!(!folder.exists(), "nothing is written before the yes");
        apply(true, &plan.fingerprint).unwrap();
        let connected = read();
        assert!(register.is_file() && !status().stale && !status().mod_off);
        assert_eq!(connected["enabledPlugins"], json!({ "a@b": true, "nobi@nobi": true }));
        assert_eq!(preview(true, &all_events()).unwrap().backup, None, "there is nothing left to renew");

        // Connected by a Nobi that had none, beside a Claude Code that would load it.
        std::fs::write(path.with_file_name("sessions").join("77.json"), r#"{ "version": "2.1.357" }"#).unwrap();
        let mut old = connected.clone();
        claude_mod::set(&mut old, false);
        std::fs::write(&path, old.to_string()).unwrap();
        settle_mod();
        assert!(status().stale && !folder.exists());
        go(true);
        assert!(!status().stale && register.is_file());
        assert_eq!(read(), connected);

        // Switched off in Claude Code: that is no reason to renew anything, and renewing leaves it.
        let mut off = connected.clone();
        off["enabledPlugins"]["nobi@nobi"] = json!(false);
        std::fs::write(&path, off.to_string()).unwrap();
        assert!(status().mod_off && !status().stale);
        go(true);
        assert_eq!(read(), off);

        // Every event taken off the list is the same as disconnected.
        std::fs::write(&path, connected.to_string()).unwrap();
        apply(true, &preview(true, &[]).unwrap().fingerprint).unwrap();
        assert_eq!(read(), parse_settings(own.as_bytes(), WHERE).unwrap());
        assert!(!folder.exists());

        std::fs::write(&path, own).unwrap();
        go(true);
        go(false);
        assert_eq!(std::fs::read_to_string(&path).unwrap(), own, "as it was, to the letter");
        assert!(!folder.exists());
        go(true);
        remove_for_uninstall().unwrap().expect("a backup");
        assert_eq!(std::fs::read_to_string(&path).unwrap(), own);
        assert!(!folder.exists());
        drop(home);
    }

    /// A relay that runs while a new one is to take its place keeps its file, under another name, and that goes
    /// at a later start. (A folder stands for it here: no system lets a file be renamed over one.)
    #[test]
    fn a_relay_that_runs_makes_room_for_the_new_one() {
        let dir = std::env::temp_dir().join(format!("nobi-relay-runs-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let (relay, fresh) = (dir.join("nobi-hook.exe"), dir.join("nobi-hook.exe.new-1-0"));
        std::fs::create_dir_all(relay.join("running")).unwrap();
        std::fs::write(&fresh, b"new").unwrap();
        replace_running(&fresh, &relay).unwrap();
        assert_eq!(std::fs::read(&relay).unwrap(), b"new");
        let old = left_aside(&relay);
        assert!(old.len() == 1 && old[0].join("running").exists(), "{old:?}");
        // One that nobody runs is written over, and nothing is left beside it.
        std::fs::write(&fresh, b"newer").unwrap();
        replace_running(&fresh, &relay).unwrap();
        assert_eq!((std::fs::read(&relay).unwrap(), left_aside(&relay).len()), (b"newer".to_vec(), 1));
        // The new one is missing: the old one is where it was.
        std::fs::remove_file(&relay).unwrap();
        std::fs::rename(&old[0], &relay).unwrap();
        assert!(replace_running(&fresh, &relay).is_err());
        assert!(relay.join("running").exists() && left_aside(&relay).is_empty());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    /// The old relay (up to 2.4.1) finds no socket of its own once Nobi
    /// replaces it, and denies every Cursor shell and MCP command. Hooks that
    /// still run it get the current relay's bytes in its place.
    #[test]
    fn the_old_relay_is_refreshed_in_place_and_never_created() {
        // A home of its own: the refresh writes a line to the log there.
        let home = TempHome::new("legacy-relay");
        let dir = home.dir.clone();
        let bin = dir.join("Nobetci").join("bin");
        std::fs::create_dir_all(&bin).unwrap();
        // Different lengths: on Windows a copy is skipped for an equal length and time.
        let src = dir.join(settings::HOOK_EXE);
        std::fs::write(&src, b"the current relay").unwrap();
        let legacy = bin.join(if cfg!(windows) { "nobetci-hook.exe" } else { "nobetci-hook" });

        // Not there: nothing is made, not even its folder.
        let gone = dir.join("Gone").join("bin").join("nobetci-hook");
        assert!(!refresh_legacy_relay(&src, &gone));
        assert!(!dir.join("Gone").exists());

        // The old relay takes the current one's bytes, stays runnable, and
        // nothing is left beside it.
        std::fs::write(&legacy, b"old").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&legacy, std::fs::Permissions::from_mode(0o700)).unwrap();
        }
        assert!(refresh_legacy_relay(&src, &legacy));
        assert_eq!(std::fs::read(&legacy).unwrap(), b"the current relay");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(&legacy).unwrap().permissions().mode() & 0o777, 0o755);
        }
        let names: Vec<_> = std::fs::read_dir(&bin).unwrap().flatten().map(|e| e.file_name()).collect();
        assert_eq!(names.len(), 1, "no temporary file left: {names:?}");

        // Already the same: not written again.
        #[cfg(unix)]
        let inode = {
            use std::os::unix::fs::MetadataExt;
            std::fs::metadata(&legacy).unwrap().ino()
        };
        assert!(!refresh_legacy_relay(&src, &legacy));
        #[cfg(unix)]
        {
            use std::os::unix::fs::MetadataExt;
            assert_eq!(std::fs::metadata(&legacy).unwrap().ino(), inode);
        }

        // A link is neither followed nor replaced.
        #[cfg(unix)]
        {
            let elsewhere = dir.join("elsewhere");
            std::fs::write(&elsewhere, b"somebody's file").unwrap();
            std::fs::remove_file(&legacy).unwrap();
            std::os::unix::fs::symlink(&elsewhere, &legacy).unwrap();
            assert!(!refresh_legacy_relay(&src, &legacy));
            assert!(std::fs::symlink_metadata(&legacy).unwrap().file_type().is_symlink());
            assert_eq!(std::fs::read(&elsewhere).unwrap(), b"somebody's file");
            std::fs::remove_file(&legacy).unwrap();
        }
        // Nor is a folder in its place.
        let _ = std::fs::remove_file(&legacy);
        std::fs::create_dir_all(&legacy).unwrap();
        assert!(!refresh_legacy_relay(&src, &legacy));
        assert!(legacy.is_dir());
        drop(home);
    }

    #[test]
    fn an_old_pre_tool_use_timeout_counts_as_stale() {
        let _home = home_lock();
        let fresh = json!({ "hooks": [{ "type": "command", "command": hook_command("PreToolUse"), "timeout": 120 }] });
        assert!(!entry_is_stale("PreToolUse", &fresh));
        let old = json!({ "hooks": [{ "type": "command", "command": hook_command("PreToolUse"), "timeout": 10 }] });
        assert!(entry_is_stale("PreToolUse", &old), "the desktop app's approvals need the long timeout");
        let moved = json!({ "hooks": [{ "type": "command", "command": "C:/old/nobi-hook.exe Stop", "timeout": 10 }] });
        assert!(entry_is_stale("Stop", &moved));
    }

    /// Gemini CLI and Qwen Code allow comments in their settings: they are read, and stay.
    #[test]
    fn a_file_with_comments_gets_the_hooks_and_keeps_them() {
        let _home = home_lock();
        let before = "{\n  // my theme\n  \"theme\": \"Dracula\",\n}\n";
        let value = parse_settings(before.as_bytes(), WHERE).unwrap();
        assert_eq!(value, json!({ "theme": "Dracula" }));
        let path = || PathBuf::from("x/settings.json");
        let next = merged(&value, &["Stop".to_string()]);
        let change = Change::new(path(), Some(before.into()), &value, &next, true, true).unwrap();
        let after = String::from_utf8(change.after.clone()).unwrap();
        assert!(after.starts_with(before.trim_end_matches("}\n")), "{after}");
        assert!(after.contains("\n  \"hooks\": {\n    \"Stop\": [{ ") && after.ends_with("\n  },\n}\n"), "{after}");
        assert!(!change.diff.lines().any(|line| line.starts_with('-') && line.contains("theme")), "{}", change.diff);
        // And without them it is what it was.
        let with = parse_settings(after.as_bytes(), WHERE).unwrap();
        let gone = Change::new(path(), Some(after.into()), &with, &without_ours(&with).unwrap(), false, false).unwrap();
        assert_eq!(String::from_utf8(gone.after).unwrap(), before);
        // A comment among the hooks stays there, too. One inside an entry of Nobi's is the user's to move.
        let inside = "{ \"hooks\": { // mine\n \"Stop\": [] } }";
        let after = String::from_utf8(change_of(inside, with_stop).after).unwrap();
        assert!(after.starts_with("{ \"hooks\": { // mine\n \"Stop\": [\n"), "{after}");
        let noted = after.replacen("\"timeout\"", "/* why? */ \"timeout\"", 1);
        let value = parse_settings(noted.as_bytes(), WHERE).unwrap();
        let next = without_ours(&value).unwrap();
        let refused = Change::new(path(), Some(noted.into()), &value, &next, false, false).err().unwrap();
        assert!(refused.contains("comments"), "{refused}");
    }

    #[test]
    fn the_status_line_is_taken_only_when_free_and_given_back_only_when_ours() {
        let _home = home_lock();
        let events = vec!["Stop".to_string(), STATUS_LINE.to_string()];
        let free = merged(&json!({}), &events);
        assert_eq!(free["statusLine"], status_line_entry());
        assert_eq!(status_line_owner(&free), StatusLineOwner::Ours);
        // Unticked: ours goes away.
        let off = merged(&free, &["Stop".to_string()]);
        assert!(off.get("statusLine").is_none());
        // Somebody else's is never replaced or removed.
        let theirs = json!({ "statusLine": { "type": "static", "text": "mine" } });
        assert_eq!(merged(&theirs, &events)["statusLine"], theirs["statusLine"]);
        assert_eq!(without_ours(&theirs).unwrap()["statusLine"], theirs["statusLine"]);
        assert!(without_ours(&free).unwrap().get("statusLine").is_none());
        // Nor one that merely mentions the relay.
        let wrapper = json!({ "statusLine": { "type": "command", "command": "~/bin/wrap-nobi-hook.sh" } });
        assert_eq!(status_line_owner(&wrapper), StatusLineOwner::Theirs);
    }

    /// A status line of the user's own goes on being theirs: Nobi is given the same, and goes without a trace.
    #[cfg(unix)]
    #[test]
    fn a_status_line_of_the_users_own_stays_and_nobi_reads_along() {
        let _home = home_lock();
        let events = vec!["Stop".to_string(), STATUS_LINE.to_string()];
        for command in [
            "~/bin/my-line.sh",
            "npx -y ccstatusline@latest",
            r#"jq -r '"[\(.model.display_name)] \(.workspace.current_dir)"' # my line"#,
            "input=$(cat)\necho \"$input\" | jq -r .cwd",
        ] {
            let theirs = json!({ "statusLine": { "padding": 2, "type": "command", "command": command, "x": 1 } });
            let shared = merged(&theirs, &events);
            assert_eq!(status_line_owner(&shared), StatusLineOwner::Shared, "{command}");
            assert_eq!(shared["statusLine"]["padding"], 2);
            assert_eq!(installed_events(&shared), (vec!["Stop".to_string(), STATUS_LINE.to_string()], false));
            // Once is enough.
            assert_eq!(merged(&shared, &events)["statusLine"], shared["statusLine"]);
            // Switched off, or Nobi taken out altogether: as it was, to the letter and in its order.
            let off = merged(&shared, &["Stop".to_string()]);
            assert_eq!(off["statusLine"].to_string(), theirs["statusLine"].to_string());
            assert_eq!(without_ours(&shared).unwrap()["statusLine"].to_string(), theirs["statusLine"].to_string());
            // An older place of the relay's is put right, and theirs is not touched.
            let line = shared["statusLine"]["command"].as_str().unwrap();
            let moved = line.replacen(&hook_command("statusline"), "'/old/nobi-hook' statusline", 1);
            let mut old = shared.clone();
            old["statusLine"]["command"] = json!(moved);
            assert!(installed_events(&old).1, "{moved}");
            assert_eq!(merged(&old, &events)["statusLine"], shared["statusLine"]);
        }
        // The shell takes it as it is meant, a comment at the end of theirs and all: theirs has what came in
        // and the terminal to itself, whether the relay says something, as 4.5's does, or is gone.
        let line = reads_along("tr a-z A-Z # louder");
        for relay in ["sh -c 'cat; echo Nobi · Opus'", "/gone/nobi-hook statusline"] {
            let line = format!(
                "printf '{{\"a b\": \"%%s\\\\n\"}}' | ({})",
                line.replacen(&hook_command("statusline"), relay, 1)
            );
            let shows = std::process::Command::new("sh").args(["-c", &line]).output().unwrap();
            assert_eq!(String::from_utf8_lossy(&shows.stdout), r#"{"A B": "%S\N"}"#, "{line}");
            assert!(shows.stderr.is_empty(), "{}", String::from_utf8_lossy(&shows.stderr));
        }
        // A Nobi from before 4.6 goes by the first word, and would write its own line over one that is its relay's.
        assert!(!runs_relay(&line));
    }

    /// Claude Code's own `padding`, or any other key, on Nobi's status line is
    /// the user's choice: it neither makes the line out of date nor goes in an
    /// update. Only its type and command are Nobi's.
    #[test]
    fn the_status_line_keeps_the_users_own_keys() {
        let _home = home_lock();
        let events = vec![STATUS_LINE.to_string()];
        let command = hook_command("statusline");
        // Padding 2, or none at all: current, and an update changes nothing.
        for line in [
            json!({ "type": "command", "command": command, "padding": 2 }),
            json!({ "type": "command", "command": command }),
        ] {
            let settings = json!({ "a": 1, "statusLine": line, "b": 2 });
            assert_eq!(installed_events(&settings), (vec![STATUS_LINE.to_string()], false), "{settings}");
            let next = merged(&settings, &events);
            assert_eq!(next, settings, "an update leaves it as it is");
            let before = serde_json::to_vec_pretty(&settings).unwrap();
            let change =
                Change::new(PathBuf::from("settings.json"), Some(before), &settings, &next, true, true).unwrap();
            assert!(!change.changes(), "{}", change.diff);
        }
        // The relay from before 3.0 with the user's padding: out of date. The
        // update puts in the current command and keeps the padding, the other
        // keys and every key's place.
        let old = json!({
            "a": 1,
            "statusLine": { "type": "command", "command": "'/old/nobetci-hook' statusline", "padding": 2, "x": true },
            "b": 2
        });
        assert!(installed_events(&old).1);
        let updated = merged(&old, &events);
        let expected = json!({
            "a": 1,
            "statusLine": { "type": "command", "command": command, "padding": 2, "x": true },
            "b": 2
        });
        assert_eq!(serde_json::to_string(&updated).unwrap(), serde_json::to_string(&expected).unwrap());
        assert!(!installed_events(&updated).1);
        // A line of ours that is not a command is out of date, and repaired in place.
        let typed = json!({ "statusLine": { "type": "static", "command": command, "padding": 1 } });
        assert!(installed_events(&typed).1);
        assert_eq!(
            serde_json::to_string(&merged(&typed, &events)["statusLine"]).unwrap(),
            serde_json::to_string(&json!({ "type": "command", "command": command, "padding": 1 })).unwrap()
        );
        // A fresh install still writes the whole entry; a removal still takes ours out.
        assert_eq!(merged(&json!({}), &events)["statusLine"], status_line_entry());
        assert!(!installed_events(&merged(&json!({}), &events)).1);
        assert!(without_ours(&old).unwrap().get("statusLine").is_none());
        assert!(without_ours(&expected).unwrap().get("statusLine").is_none());
    }
}
