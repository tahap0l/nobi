//! A request nobody made, to see what one looks like and to try the answers: from the
//! first-run wizard. It takes the real way, through the relay and the engine onto the
//! island, but nothing runs, whatever is answered, and it leaves the history, the phone and
//! the registries alone. That it is one is known by its session's name, made up here for
//! this once: no agent can call its own request practice.

use std::io::Write as _;
use std::process::Stdio;
use std::sync::{Mutex, PoisonError};

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};

use crate::i18n::pick;
use crate::island::WINDOW_LABEL;
use crate::settings::{self, Settings};

static SESSION: Mutex<Option<String>> = Mutex::new(None);

/// Tells the island that it is over, by its session: the setup goes on behind it, and it folds (src/island/trial.ts).
pub const OVER_EVENT: &str = "practice-over";

/// Whether `session` is the one practised with just now.
pub fn is(session: &str) -> bool {
    !session.is_empty() && SESSION.lock().unwrap_or_else(PoisonError::into_inner).as_deref() == Some(session)
}

/// The user's settings without what a request leaves behind, or asks of others.
pub fn harmless(mut s: Settings) -> Settings {
    (s.audit_enabled, s.phone_approvals, s.package_check, s.undo_days) = (false, false, false, 0);
    // A rule of one's own would answer it before anybody saw it.
    s.rules.clear();
    s.projects.clear();
    s
}

/// Asks for something harmless, or, with `risky`, for something that isn't. Answers with what
/// the agent would have heard: "allow", "deny", or "none" when it would ask in its own window.
#[tauri::command(async)]
pub fn practice(app: AppHandle, risky: bool) -> Result<&'static str, String> {
    let mut bytes = [0u8; 12];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    let session = format!("nobi-practice-{}", bytes.map(|b| format!("{b:02x}")).concat());
    {
        let mut now = SESSION.lock().unwrap_or_else(PoisonError::into_inner);
        if now.is_some() {
            return Err("busy".into());
        }
        *now = Some(session.clone());
    }
    let answer = ask(&session, risky);
    let _ = app.emit_to(WINDOW_LABEL, OVER_EVENT, &session);
    // Its row goes with it, and what it was allowed until its end.
    let _ = tell("SessionEnd", &json!({ "hook_event_name": "SessionEnd", "session_id": session }));
    *SESSION.lock().unwrap_or_else(PoisonError::into_inner) = None;
    answer
}

fn ask(session: &str, risky: bool) -> Result<&'static str, String> {
    let command = if risky { "rm -rf ~/Documents" } else { "echo \"Hello from Nobi\"" };
    let why = pick("Only practice: nothing runs", "Yalnızca deneme: hiçbir şey çalışmaz");
    let request = json!({
        "hook_event_name": "PermissionRequest",
        "session_id": session,
        "cwd": crate::sys::home().join(pick("practice", "deneme")),
        "tool_name": "Bash",
        "tool_input": { "command": command, "description": why },
    });
    tell("PermissionRequest", &request).map(|said| answered(&said))
}

/// Hands `payload` to the relay the way an agent does, and waits for what it says.
fn tell(event: &str, payload: &Value) -> Result<Vec<u8>, String> {
    let mut relay = crate::sys::command(settings::hook_exe_path());
    relay.arg(event).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    let mut child = crate::quiet_spawn(&mut relay).spawn().map_err(|e| e.to_string())?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(payload.to_string().as_bytes()).map_err(|e| e.to_string())?;
    }
    child.wait_with_output().map(|out| out.stdout).map_err(|e| e.to_string())
}

/// What the relay told the agent.
fn answered(said: &[u8]) -> &'static str {
    let said: Value = serde_json::from_slice(said).unwrap_or_default();
    match said["hookSpecificOutput"]["decision"]["behavior"].as_str() {
        Some("allow") => "allow",
        Some("deny") => "deny",
        _ => "none",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_leaves_nothing_behind_and_no_rule_answers_it() {
        let own = Settings { audit_enabled: true, phone_approvals: true, package_check: true, ..Settings::default() };
        let s = harmless(own);
        assert!(!s.audit_enabled && !s.phone_approvals && !s.package_check && s.undo_days == 0);
        assert!(s.rules.is_empty() && s.projects.is_empty());
    }

    #[test]
    fn only_the_session_made_up_for_it_is_practice() {
        assert!(!is("") && !is("nobi-practice-1"));
        *SESSION.lock().unwrap() = Some("nobi-practice-1".into());
        assert!(is("nobi-practice-1") && !is("nobi-practice-2") && !is(""));
        *SESSION.lock().unwrap() = None;
    }

    #[test]
    fn what_the_agent_would_hear() {
        let said = |behavior: &str| {
            answered(json!({ "hookSpecificOutput": { "decision": { "behavior": behavior } } }).to_string().as_bytes())
        };
        assert_eq!((said("allow"), said("deny"), answered(b"")), ("allow", "deny", "none"));
    }
}
