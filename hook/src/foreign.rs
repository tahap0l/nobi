//! Whose event it is that came on Claude Code's command. Some agents run the hooks in
//! `~/.claude/settings.json` as if they were theirs: Grok Build does (tried with 1.0.116),
//! and by their documents so do Cursor's app, Devin and Trae. What they say goes on under their
//! own name and is answered in their words; where they have Nobi's hooks of their own, not
//! at all, as those say the same.

use std::path::PathBuf;

use crate::mode::{folder, home};
use crate::{table, top_level_strings};

/// How far into an event its first fields are looked for.
const START: usize = 4096;

/// The provider an event on Claude Code's command comes from, when that isn't Claude Code.
/// `set`: whether a variable is.
pub fn sender(raw: &[u8], set: impl Fn(&str) -> bool) -> Option<&'static str> {
    let start = String::from_utf8_lossy(&raw[..raw.len().min(START)]);
    let names = ["hookEventName", "cursor_version", "llm_tool_name", "transcript_path"];
    let likely = names[..3].iter().any(|name| start.contains(&format!("\"{name}\"")));
    if !likely && !["CURSOR_VERSION", "DEVIN_PROJECT_DIR", "TRAE_PROJECT_DIR"].into_iter().any(&set) {
        return None;
    }
    // Only a field of the event's own counts: a call may be given anything.
    let fields = top_level_strings(raw, &names);
    let says = |name: &str| fields.contains_key(name);
    if says("hookEventName") {
        Some("grok")
    } else if says("cursor_version") {
        Some(table::CURSOR_AS_CLAUDE.tag)
    } else if says("llm_tool_name") {
        Some("trae")
    } else if says("transcript_path") {
        // Claude Code, started by an agent whose variables it inherited.
        None
    } else if set("TRAE_PROJECT_DIR") {
        Some("trae")
    } else if set("CURSOR_VERSION") {
        Some(table::CURSOR_AS_CLAUDE.tag)
    } else {
        Some("devin")
    }
}

/// Whether that agent has Nobi's hooks in its own files.
pub fn connected(provider: &str) -> bool {
    file_of(provider).is_some_and(|file| {
        std::fs::read(file).is_ok_and(|bytes| String::from_utf8_lossy(&bytes).contains("nobi-hook"))
    })
}

/// Where Nobi writes them (`settings_path` in src-tauri/src/agent_hooks.rs).
fn file_of(provider: &str) -> Option<PathBuf> {
    match provider {
        "grok" => Some(folder("GROK_HOME", ".grok")?.join("hooks").join("nobi.json")),
        "devin" if cfg!(windows) => Some(folder("APPDATA", "AppData/Roaming")?.join("devin").join("config.json")),
        "devin" => Some(folder("XDG_CONFIG_HOME", ".config")?.join("devin").join("config.json")),
        "trae" => {
            let own = home()?.join(".trae-cn");
            Some(if own.is_dir() { own } else { home()?.join(".trae") }.join("hooks.json"))
        }
        _ => Some(home()?.join(".cursor").join("hooks.json")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_event_on_claude_codes_command_may_be_somebody_elses() {
        let nothing = |_: &str| false;
        let whose = |event: &str| sender(event.as_bytes(), nothing);
        let grok = r#"{"hookEventName":"stop","sessionId":"a","workspaceRoot":"/w","hook_event_name":"Stop","session_id":"a","transcript_path":"/x"}"#;
        assert_eq!(whose(grok), Some("grok"));
        let cursor =
            r#"{"conversation_id":"c","hook_event_name":"PreToolUse","cursor_version":"3.1","transcript_path":"/x"}"#;
        assert_eq!(whose(cursor), Some("cursor-app"));
        let claude = r#"{"session_id":"s","transcript_path":"/x.jsonl","hook_event_name":"Stop"}"#;
        assert_eq!(whose(claude), None);
        // What Claude Code is told to write about hooks makes it nobody else.
        let writes = r#"{"session_id":"s","transcript_path":"/x.jsonl","tool_input":{"hookEventName":"stop","cursor_version":"1","content":"\"hookEventName\": 1"}}"#;
        assert_eq!(whose(writes), None);
        assert_eq!(whose("{not json"), None);

        // Devin says it by a variable, which a Claude Code started there has as well.
        let there = |name: &str| name == "DEVIN_PROJECT_DIR";
        let devin = r#"{"session_id":"s","prompt_id":"p","tool_name":"exec","tool_input":{"command":"ls"}}"#;
        assert_eq!(sender(devin.as_bytes(), there), Some("devin"));
        assert_eq!(sender(claude.as_bytes(), there), None);
        assert_eq!(sender(claude.as_bytes(), |name| name == "CURSOR_VERSION"), None);

        // Trae by a variable, and by what it calls a tool beside Claude Code's name for it.
        let trae = r#"{"session_id":"s","cwd":"/w","hook_event_name":"Stop","loop_count":0}"#;
        assert_eq!(sender(trae.as_bytes(), |name| name == "TRAE_PROJECT_DIR"), Some("trae"));
        assert_eq!(sender(claude.as_bytes(), |name| name == "TRAE_PROJECT_DIR"), None);
        let call =
            r#"{"session_id":"s","hook_event_name":"PreToolUse","tool_name":"Bash","llm_tool_name":"RunCommand"}"#;
        assert_eq!(whose(call), Some("trae"));
        for provider in ["grok", "devin", "cursor-app", "trae"] {
            assert!(!table::row(provider).name.is_empty(), "{provider}");
        }
    }
}
