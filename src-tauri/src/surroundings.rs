//! Where a process runs, read off the process itself.
//!
//! The relay reads that off its own surroundings as an event passes through it
//! (hook/src/main.rs). Where there is no event to read it from (`standing.rs`), or the relay
//! doesn't run where the session does (`codex.rs`), it is read here, in the relay's fields:
//! the processes above it, nearest first, the tab or pane, and which terminal it is.

use serde_json::{json, Map, Value};
use sysinfo::{Process, ProcessRefreshKind, System};

/// What a terminal says about the tab or pane a program runs in (`PLACE` in hook/src/main.rs).
const PLACE: &[&str] = &[
    "TMUX",
    "TMUX_PANE",
    "WEZTERM_PANE",
    "WEZTERM_UNIX_SOCKET",
    "KITTY_WINDOW_ID",
    "KITTY_LISTEN_ON",
    "ITERM_SESSION_ID",
];
/// The rest of what the relay says about the surroundings, and the variable each comes from.
const TERMINAL: &[(&str, &str)] =
    &[("term_program", "TERM_PROGRAM"), ("wt_session", "WT_SESSION"), ("vscode_pid", "VSCODE_PID")];
const LONGEST_VALUE: usize = 512;
const LONGEST_CHAIN: usize = 12;

/// A look at processes that asks for their names and parents alone.
pub fn names() -> ProcessRefreshKind {
    ProcessRefreshKind::nothing().without_tasks()
}

/// A variable of the process, as it was started.
pub fn var(process: &Process, name: &str) -> Option<String> {
    let mut set = process.environ().iter().filter_map(|line| line.to_str()?.split_once('='));
    set.find(|(n, v)| *n == name && !v.is_empty() && v.len() <= LONGEST_VALUE).map(|(_, v)| v.to_string())
}

/// What the relay would say of a session that runs in `process`; of none, that nobody knows.
/// `system` has to know every process by name, and this one's variables.
pub fn of(system: &System, process: Option<&Process>) -> Map<String, Value> {
    let mut says = Map::new();
    for (field, name) in TERMINAL {
        says.insert((*field).into(), json!(process.and_then(|p| var(p, name)).unwrap_or_default()));
    }
    let Some(process) = process else { return says };
    let mut chain: Vec<Value> = Vec::new();
    let mut next = Some(process.pid());
    while let Some(process) = next.filter(|_| chain.len() < LONGEST_CHAIN).and_then(|pid| system.process(pid)) {
        let pid = process.pid().as_u32();
        // The first process of all ends the chain; a circle means a number used again.
        if pid <= 1 || chain.iter().any(|p| p["pid"] == pid) {
            break;
        }
        chain.push(json!({ "pid": pid, "name": process.name().to_string_lossy() }));
        next = process.parent();
    }
    says.insert("nobi_parents".into(), Value::Array(chain));
    let place: Map<String, Value> =
        PLACE.iter().filter_map(|name| Some(((*name).to_string(), json!(var(process, name)?)))).collect();
    if !place.is_empty() {
        says.insert("nobi_place".into(), Value::Object(place));
    }
    says
}

#[cfg(test)]
mod tests {
    use super::*;
    use sysinfo::{ProcessesToUpdate, UpdateKind};

    #[test]
    fn a_process_says_what_the_relay_would() {
        let mut system = System::new().unwrap();
        system.refresh_processes_specifics(ProcessesToUpdate::All, true, names());
        let me = sysinfo::get_current_pid().unwrap();
        let closer = names().with_environ(UpdateKind::Always);
        system.refresh_processes_specifics(ProcessesToUpdate::Some(&[me]), false, closer);
        let says = of(&system, system.process(me));
        let above = says["nobi_parents"].as_array().unwrap();
        assert_eq!(above[0]["pid"], std::process::id());
        assert!(above.len() > 1 && above.len() <= LONGEST_CHAIN);
        assert!(says["term_program"].is_string());
        // Nobody knows: said so, so that nothing older stands.
        let nobody = of(&system, None);
        assert_eq!(nobody["term_program"], "");
        assert!(!nobody.contains_key("nobi_parents"));
    }
}
