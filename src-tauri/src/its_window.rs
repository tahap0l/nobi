//! Which window a session runs in, for a terminal that has several open. No system says so, and no title is read for
//! it: whoever types a prompt has that window before them, so it is the one in front at that moment. That is kept in
//! memory for as long as the session lasts, by the window's number. A session nobody has typed to since Nobi was started
//! is in the only window its terminal shows, or nobody knows.

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde_json::Value;

use crate::desk::Pane;
use crate::perch;

/// Sessions remembered at once; one that never ended is pushed out by chance.
const MOST: usize = 256;
/// A prompt that comes this soon after Nobi has written to the session is that one: whoever is at the computer was at
/// the island, and some other window may be in front.
const OURS: Duration = Duration::from_secs(20);

#[derive(Default)]
struct Known {
    /// The processes from the agent up to its terminal, the nearest first.
    chain: Vec<u32>,
    /// The window it was typed to in.
    on: Option<u64>,
    wrote: Option<Instant>,
}

static KNOWN: LazyLock<Mutex<HashMap<String, Known>>> = LazyLock::new(Mutex::default);

fn known() -> MutexGuard<'static, HashMap<String, Known>> {
    KNOWN.lock().unwrap_or_else(PoisonError::into_inner)
}

/// What an event tells of its session: where it runs, and that somebody types there just now.
pub fn heard(event: &str, payload: &Value, chain: Vec<u32>) {
    let session = payload.get("session_id").and_then(Value::as_str).unwrap_or_default();
    if session.is_empty() {
        return;
    }
    let is_typed = is_typed(event, payload);
    {
        let mut all = known();
        if all.len() >= MOST && !all.contains_key(session) {
            let any = all.keys().next().cloned();
            any.and_then(|key| all.remove(&key));
        }
        let its = all.entry(session.to_string()).or_default();
        if !chain.is_empty() {
            its.chain = chain;
        }
        if !is_typed || its.wrote.is_some_and(|at| at.elapsed() < OURS) {
            return;
        }
    }
    let session = session.to_string();
    // There is a list of windows to go through, and nobody's events wait for that.
    tauri::async_runtime::spawn_blocking(move || {
        let chain = chain_of(&session);
        if !crate::focus::in_front(&chain) {
            return;
        }
        let front = of_its_program(&chain, &perch::panes()).first().map(|pane| pane.id);
        if let Some(its) = known().get_mut(&session).filter(|_| front.is_some()) {
            its.on = front;
        }
    });
}

/// Whether an event means that the user has just typed in the session's own window: a prompt, or the command that began
/// it. What an agent gives its helpers to do is a prompt too, and so is what Claude Code writes to itself.
pub fn is_typed(event: &str, payload: &Value) -> bool {
    let of = |key: &str| payload.get(key).and_then(Value::as_str).unwrap_or_default();
    match event {
        "UserPromptSubmit" => {
            of("agent_id").is_empty() && !of("prompt").trim_start().starts_with("<task-notification>")
        }
        "SessionStart" => of("source") != "compact",
        _ => false,
    }
}

/// Nobi writes to the session for the user.
pub fn wrote(session: &str) {
    if let Some(its) = known().get_mut(session) {
        its.wrote = Some(Instant::now());
    }
}

pub fn forget(session: &str) {
    known().remove(session);
}

/// The processes up to the terminal the session is seen in. May take a moment: in tmux that is another one.
pub fn chain_of(session: &str) -> Vec<u32> {
    let chain = known().get(session).map(|its| its.chain.clone()).unwrap_or_default();
    crate::jump::seen_in(session, chain)
}

/// The window a session runs in, and whether its user has it before them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Window {
    pub on: u64,
    pub is_front: bool,
}

/// None where it doesn't show, or nobody knows which one it is. Not for the main thread.
pub fn of(session: &str) -> Option<Window> {
    let (chain, on) = (chain_of(session), known().get(session).and_then(|its| its.on));
    let panes = perch::panes();
    let pane = among(&chain, on, &panes)?;
    // Of a terminal's own windows the front one is the one in use, if that terminal is.
    let is_first = of_its_program(&chain, &panes).first().is_some_and(|first| first.id == pane.id);
    Some(Window { on: pane.id, is_front: is_first && crate::focus::in_front(&chain) })
}

/// The windows of the nearest process that has any, the front one first.
fn of_its_program<'a>(chain: &[u32], panes: &'a [Pane]) -> Vec<&'a Pane> {
    let framed = || panes.iter().filter(|pane| pane.framed);
    let home = chain.iter().find(|pid| framed().any(|pane| pane.owner == **pid));
    home.map_or_else(Vec::new, |home| framed().filter(|pane| pane.owner == *home).collect())
}

/// The session's window among those that show. `on`: the one it was typed to in.
fn among<'a>(chain: &[u32], on: Option<u64>, panes: &'a [Pane]) -> Option<&'a Pane> {
    let all = of_its_program(chain, panes);
    match on {
        Some(on) => all.into_iter().find(|pane| pane.id == on),
        None if all.len() == 1 => all.into_iter().next(),
        None => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn pane(id: u64, owner: u32) -> Pane {
        Pane { id, owner, at: (100.0 * id as f64, 200.0, 800.0, 500.0), maximised: false, framed: true }
    }

    #[test]
    fn a_terminal_with_one_window_shows_its_session_there() {
        let (chain, panes) = ([30, 20, 10], [pane(1, 77), pane(2, 10)]);
        assert_eq!(among(&chain, None, &panes).map(|pane| pane.id), Some(2));
        assert_eq!(among(&[30, 20], None, &panes), None, "a terminal nobody can see");
        assert_eq!(among(&[], None, &panes), None);
        assert_eq!(among(&chain, None, &[]), None, "a Wayland session");
    }

    #[test]
    fn of_several_it_is_the_one_it_was_typed_to_in_or_nobody_knows() {
        let (chain, panes) = ([30, 20, 10], [pane(1, 10), pane(2, 10), pane(3, 10)]);
        assert_eq!(among(&chain, None, &panes), None, "any of them is two out of three times the wrong one");
        assert_eq!(among(&chain, Some(3), &panes).map(|pane| pane.id), Some(3));
        assert_eq!(among(&chain, Some(4), &panes), None, "minimised, on another desktop, or closed");
        assert_eq!(among(&chain, Some(4), &panes[..1]), None, "and then the one that is left is not it");
    }

    #[test]
    fn the_nearest_program_with_a_window_is_its_own() {
        let desktop = Pane { framed: false, ..pane(9, 20) };
        let panes = [pane(5, 1), desktop, pane(6, 10)];
        assert_eq!(among(&[30, 20, 10, 1], None, &panes).map(|pane| pane.id), Some(6), "further up is the desktop's");
    }

    #[test]
    fn only_what_somebody_typed_there_says_where_it_is() {
        for (event, payload, typed) in [
            ("UserPromptSubmit", json!({ "prompt": "fix it" }), true),
            ("UserPromptSubmit", json!({ "prompt": "fix it", "agent_id": "a1" }), false),
            ("UserPromptSubmit", json!({ "prompt": " <task-notification>done</task-notification>" }), false),
            ("SessionStart", json!({ "source": "startup" }), true),
            ("SessionStart", json!({ "source": "compact" }), false),
            ("PreToolUse", json!({}), false),
            ("Stop", json!({}), false),
        ] {
            assert_eq!(is_typed(event, &payload), typed, "{event} {payload}");
        }
    }
}
