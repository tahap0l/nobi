//! The sessions that were there before Nobi.
//!
//! What agents do is told by their hooks, so a Nobi that was started anew — an update, a
//! login, a crash — knew of no session until each of them did something, and showed an empty
//! list beside five open terminals. Claude Code keeps a small file per running session
//! (`pulse.rs`) that says where it is, what it is called and whether it is at work: those are
//! shown at once. Which sessions there were of the other agents the island keeps itself; here
//! it hears which of their processes are still the same.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sysinfo::{Pid, ProcessesToUpdate, System, UpdateKind};
use tauri::AppHandle;

use crate::far::Here;
use crate::{jump, programs, pulse, surroundings};

/// More files than anybody has sessions: those of crashed ones stay behind.
const MOST: usize = 400;
/// A process starts a moment before it says so, and both are rounded (seconds).
const ROUNDING: u64 = 3;

/// A session the island knew when it last ran.
#[derive(Deserialize)]
pub struct Known {
    id: String,
    pid: u32,
    /// When it was last heard of, in ms.
    at: u64,
}

#[derive(Serialize)]
pub struct Standing {
    /// Claude Code's sessions, as an event of each would describe them, with `status`
    /// (busy, waiting, idle) and `since` (ms).
    sessions: Vec<Value>,
    /// Which of the known ones still run.
    alive: Vec<String>,
}

/// What one file says of its session; None for one that is over, or that nobody sits at.
fn session_in(says: &Value, file: &Path) -> Option<Value> {
    let text = |key: &str| says.get(key).and_then(Value::as_str).filter(|v| !v.is_empty() && v.len() <= 4096);
    if !matches!(text("kind"), None | Some("interactive")) {
        return None;
    }
    let id = text("sessionId").filter(|id| id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'))?;
    let status = match text("status")? {
        "waiting" if pulse::own_dialog(says) => "idle",
        status @ ("busy" | "waiting" | "idle") => status,
        _ => return None,
    };
    // A name made of the folder's says no more than the folder.
    let title = text("name").filter(|_| text("nameSource") != Some("derived")).unwrap_or_default();
    Some(json!({
        "session_id": id,
        "cwd": text("cwd").unwrap_or_default(),
        "nobi_title": title.chars().filter(|c| !c.is_control()).take(120).collect::<String>(),
        "entrypoint": text("entrypoint").unwrap_or_default(),
        "status": status,
        "since": says.get("statusUpdatedAt").or_else(|| says.get("updatedAt")).and_then(Value::as_u64),
        "nobi_pulse": file.to_string_lossy(),
    }))
}

/// A number that belongs to the process it belonged to then: another one that has it now was
/// started later.
fn still(system: &System, pid: u32, then: u64) -> bool {
    system.process(Pid::from_u32(pid)).is_some_and(|p| p.start_time() <= then / 1000 + ROUNDING)
}

/// Asked once, as the island starts. Beside the main thread: it reads the process list.
#[tauri::command(async)]
pub fn sessions_standing(app: AppHandle, known: Vec<Known>) -> Standing {
    let nothing = Standing { sessions: Vec::new(), alive: Vec::new() };
    let folder = crate::hooks::settings_path().parent().map(|claude| claude.join("sessions")).unwrap_or_default();
    let files: Vec<(PathBuf, u32)> = std::fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| pulse::pid_of(&entry.path()).map(|pid| (entry.path(), pid)))
        .take(MOST)
        .collect();
    if files.is_empty() && known.is_empty() {
        return nothing;
    }
    let Ok(mut system) = System::new() else { return nothing };
    system.refresh_processes_specifics(ProcessesToUpdate::All, true, surroundings::names());
    let alive: Vec<Known> = known.into_iter().filter(|k| k.pid > 1 && still(&system, k.pid, k.at)).collect();
    for k in &alive {
        programs::runs_as(&k.id, k.pid);
    }
    let alive = alive.into_iter().map(|k| k.id).collect::<Vec<_>>();
    let theirs: Vec<Pid> = files.iter().map(|(_, pid)| Pid::from_u32(*pid)).collect();
    let closer = surroundings::names().with_environ(UpdateKind::Always);
    system.refresh_processes_specifics(ProcessesToUpdate::Some(&theirs), false, closer);
    let mut sessions = Vec::new();
    for (file, pid) in files {
        let Some(says) = pulse::file(&file) else { continue };
        let since = says.get("startedAt").and_then(Value::as_u64).unwrap_or(0);
        if !still(&system, pid, since) {
            continue;
        }
        let Some(mut session) = session_in(&says, &file) else { continue };
        if let (Some(fields), process) = (session.as_object_mut(), system.process(Pid::from_u32(pid))) {
            let mut around = surroundings::of(&system, process);
            let place = around.remove("nobi_place");
            fields.extend(around);
            let Some(id) = Here::named(fields["session_id"].as_str().unwrap_or_default()) else { continue };
            jump::note(&id, place.as_ref());
            programs::runs_as(&id, pid);
        }
        pulse::note(&app, &mut session);
        sessions.push(session);
    }
    Standing { sessions, alive }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_running_session_is_described_as_an_event_would() {
        let file = Path::new("/h/.claude/sessions/77.json");
        let says = json!({
            "pid": 77, "sessionId": "0fc2-a7", "cwd": "/w/shop", "kind": "interactive", "entrypoint": "cli",
            "name": "Fix the cart", "nameSource": "auto", "status": "busy", "updatedAt": 5, "statusUpdatedAt": 4
        });
        let session = session_in(&says, file).unwrap();
        assert_eq!((&session["session_id"], &session["nobi_title"]), (&json!("0fc2-a7"), &json!("Fix the cart")));
        assert_eq!((&session["status"], &session["since"]), (&json!("busy"), &json!(4)));
        assert_eq!(session["nobi_pulse"], "/h/.claude/sessions/77.json");
        let with = |key: &str, value: Value| {
            let mut says = says.clone();
            says[key] = value;
            session_in(&says, file)
        };
        assert_eq!(with("nameSource", json!("derived")).unwrap()["nobi_title"], "", "the folder's own name");
        // One nobody sits at, one that says nothing Nobi knows, and one that is no session.
        assert!(with("kind", json!("background")).is_none());
        assert!(with("status", json!("shutting-down")).is_none());
        // It asks; or the user has a dialog of their own open.
        let mut waits = says.clone();
        (waits["status"], waits["waitingFor"]) = (json!("waiting"), json!("permission prompt"));
        assert_eq!(session_in(&waits, file).unwrap()["status"], "waiting");
        waits["waitingFor"] = json!("dialog open");
        assert_eq!(session_in(&waits, file).unwrap()["status"], "idle");
        assert!(with("sessionId", json!("../../x y")).is_none());
        assert!(with("sessionId", Value::Null).is_none());
    }

    #[test]
    fn a_number_used_again_is_another_process() {
        let mut system = System::new().unwrap();
        system.refresh_processes_specifics(ProcessesToUpdate::All, true, surroundings::names());
        let now = crate::audit::now_ms();
        assert!(still(&system, std::process::id(), now));
        // Said to have run before this process was started: another one had the number then.
        assert!(!still(&system, std::process::id(), now - 30 * 24 * 3_600_000));
        assert!(!still(&system, u32::MAX - 7, now));
    }
}
