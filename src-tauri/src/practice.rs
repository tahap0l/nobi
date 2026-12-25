//! A request nobody made: what Nobi is for, shown before anything is asked of the user. It comes once, at the
//! first start, as soon as the mascot has said hello (src/core/first.ts). It takes the real way, through the
//! relay and the engine onto the island, but nothing runs, whatever is answered, and it leaves the history, the
//! phone and the registries alone. That it is one is known by its session's name, made up here for this once: no
//! agent can call its own request practice, nor say so on it (`mark`).

use std::io::Write as _;
use std::process::Stdio;
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::AppHandle;

use crate::i18n::pick;
use crate::settings::{self, Settings};

/// What the island reads on a request that is practice, and on no other.
pub const MARK: &str = "nobi_practice";

/// What it asks for: what nobody would want to happen unasked. On Linux its card says as well that a request
/// like it is allowed in the terminal.
const COMMAND: &str = "rm -rf ~/Documents";

/// At the very first start the relay is still on its way into its place.
const RELAY_WITHIN: Duration = Duration::from_secs(8);

/// The one that is on the island.
struct Practice {
    session: String,
    /// Nobody is writing anywhere: the keys may go to the island, so that Escape puts it away.
    keys: bool,
}

static ON: Mutex<Option<Practice>> = Mutex::new(None);

fn on() -> std::sync::MutexGuard<'static, Option<Practice>> {
    ON.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Says on an event whether it is practice, whatever a program has written into its own.
pub fn mark(payload: &mut Value) -> bool {
    let Some(fields) = payload.as_object_mut() else { return false };
    fields.remove(MARK);
    let session = fields.get("session_id").and_then(Value::as_str).unwrap_or_default();
    let Some(keys) = on().as_ref().filter(|it| it.session == session).map(|it| it.keys) else { return false };
    fields.insert(MARK.into(), json!({ "keys": keys }));
    // Nobi is no agent, and lives in nobody's terminal.
    fields.remove("nobi_parents");
    true
}

/// The user's settings without what a request leaves behind, or asks of others.
pub fn harmless(mut s: Settings) -> Settings {
    (s.audit_enabled, s.phone_approvals, s.package_check, s.undo_days) = (false, false, false, 0);
    // A rule of one's own would answer it before anybody saw it.
    s.rules.clear();
    s.projects.clear();
    s
}

/// Whether the user writes somewhere just now. A single look can't tell a key from the mouse: the first one is
/// taken as Nobi starts.
pub fn is_typing(app: &AppHandle) -> bool {
    crate::stroll::mouse(app).is_some_and(crate::hands::type_now)
}

/// Asks it, and answers once it is over. Not for whoever has been welcomed, nor while the user is not to be
/// disturbed: the island folds then as it does at any other start.
#[tauri::command]
pub async fn first_request(app: AppHandle) -> Result<(), String> {
    // As long as the user takes for it: not on a thread that every agent's events wait for.
    let asked = tauri::async_runtime::spawn_blocking(move || ask(&app)).await;
    asked.map_err(|err| err.to_string())?.inspect_err(|why| crate::log::line(format!("the first request: {why}")))
}

/// Somebody has seen it, or has an agent's own request before them: it never comes again.
#[tauri::command(async)]
pub fn first_seen(app: AppHandle) {
    crate::presence::keep(&app, |s| s.onboarded = true);
}

fn ask(app: &AppHandle) -> Result<(), String> {
    let settings = crate::current(app);
    if settings.onboarded {
        return Err("nobody new is here".into());
    }
    if let Some(why) = crate::quiet::reason(&settings) {
        return Err(format!("not now ({why})"));
    }
    let since = Instant::now();
    while !crate::hooks::relay_ready() {
        if since.elapsed() > RELAY_WITHIN {
            return Err("the relay isn't there".into());
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    let mut bytes = [0u8; 12];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    let session = format!("nobi-practice-{}", bytes.map(|b| format!("{b:02x}")).concat());
    let its = Practice { session: session.clone(), keys: !is_typing(app) };
    if on().get_or_insert(its).session != session {
        return Err("one is on the island already".into());
    }
    let asked = tell("PermissionRequest", &request(&session));
    // What was noted of its session goes with it.
    let _ = tell("SessionEnd", &json!({ "hook_event_name": "SessionEnd", "session_id": session }));
    *on() = None;
    asked
}

fn request(session: &str) -> Value {
    json!({
        "hook_event_name": "PermissionRequest",
        "session_id": session,
        "cwd": crate::sys::home().join(pick("practice", "deneme")),
        "tool_name": "Bash",
        "tool_input": { "command": COMMAND },
    })
}

/// Hands `payload` to the relay the way an agent does, and waits until it is done with it.
fn tell(event: &str, payload: &Value) -> Result<(), String> {
    let mut relay = crate::sys::command(settings::hook_exe_path());
    relay.arg(event).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::null());
    let mut child = crate::quiet_spawn(&mut relay).spawn().map_err(|e| e.to_string())?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(payload.to_string().as_bytes()).map_err(|e| e.to_string())?;
    }
    child.wait().map(|_| ()).map_err(|e| e.to_string())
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
        let says_so = |session: &str| {
            let mut event = json!({ "session_id": session, "nobi_parents": [], MARK: { "keys": true } });
            let marked = mark(&mut event);
            assert_eq!((marked, marked), (event.get(MARK).is_some(), event.get("nobi_parents").is_none()));
            event.get(MARK).cloned()
        };
        assert_eq!((says_so(""), says_so("nobi-practice-1")), (None, None), "there is none");
        *on() = Some(Practice { session: "nobi-practice-1".into(), keys: false });
        assert_eq!(says_so("nobi-practice-1"), Some(json!({ "keys": false })), "in Nobi's words, not in the event's");
        assert_eq!((says_so("nobi-practice-2"), says_so("")), (None, None), "an agent can't say so of itself");
        *on() = None;
        assert_eq!(says_so("nobi-practice-1"), None, "it is over");
    }
}
