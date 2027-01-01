//! Keeping the computer awake: for a while, until the user ends it, or for as long as an agent works.
//!
//! What the user asks for by the clock keeps the screen lit as well: they are reading, or showing
//! something. For an agent only the computer stays awake, and the screen may go dark. That one stays
//! as it was chosen (`awake_agents`): whenever an agent works, until the user ends it. On a battery
//! it takes another press, good until there is a cable again: nobody wants to find it empty.
//!
//! Who goes to bed while an agent is at work may ask for this once: awake until it is done, on a
//! battery as well, and then it may sleep. The same goes for one that is to begin later (`planned.rs`),
//! where its user ticked that: until it has begun, and then until it is done.
//!
//! Whether an agent works is told from the events of its hooks and, for Claude Code, by its own word
//! (`pulse.rs`). Silence has an end there: an agent that was killed tells nobody, and a question
//! nobody answers must not keep a computer awake all night.
//!
//! When Nobi ends, however it ends, the system lets go by itself (`controls::Hold`). One thread looks
//! after it, and waits for good while there is nothing to do.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Condvar, LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter};

use crate::controls::{on_battery, Hold};
use crate::i18n::pick;
use crate::log;
use crate::pulse::{self, Says};

/// What the user wants.
#[derive(Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Wish {
    /// It may sleep again, whoever works.
    Off,
    /// For so many minutes.
    For(f64),
    /// While an agent works, now and from now on.
    Agents,
    /// Until those who work now are done, this once.
    Done,
    /// Until they say otherwise.
    Always,
}

/// What holds it awake now, as the pages show it.
#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
pub struct Awake {
    /// Until then, in ms since 1970; null when it has no such end.
    until: Option<u64>,
    /// It is for an agent that works, and ends with it.
    agents: bool,
}

/// Told to the pages whenever that changes.
const CHANGED: &str = "awake-changed";
/// The longest that can be asked for by the clock.
const LONGEST: f64 = 24.0 * 60.0;
/// Between two turns an agent rests for a moment: only after so long is it over.
const REST: u64 = 60_000;
/// How often it is looked at whether somebody still works, or whether the time is over: a computer
/// that slept, or whose clock was set, must not hold on for longer than it was told.
const LOOK: Duration = Duration::from_secs(20);
/// And while nobody works, whether there is a cable again.
const CABLE: Duration = Duration::from_secs(300);
/// More sessions than anybody runs at once.
const MOST: usize = 64;

// ── Who works ────────────────────────────────────────────────────────────────

/// What a session was at when it was last heard of.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Doing {
    Thinks,
    /// One of its calls runs.
    Calls,
    /// It asks, and nobody has answered yet.
    Asks,
    /// Its turn is over, but something it started runs on and wakes it when it is done.
    Leaves,
    Rests,
}

impl Doing {
    /// How long silence may follow before it no longer counts as work. Long, where a model thinks or
    /// a build runs: a computer that sleeps in the middle of that is the very thing nobody wants.
    fn patience(self) -> Duration {
        let minutes = match self {
            Self::Thinks => 15,
            Self::Calls => 120,
            Self::Asks => 10,
            Self::Leaves => 30,
            Self::Rests => 0,
        };
        Duration::from_secs(minutes * 60)
    }
}

/// What an event says its session is at; None when it says nothing about that.
fn told(event: &str, payload: &Value) -> Option<Doing> {
    let text = |key: &str| payload.get(key).and_then(Value::as_str).unwrap_or_default();
    Some(match event {
        "PermissionRequest" => Doing::Asks,
        "PreToolUse" if matches!(text("tool_name"), "AskUserQuestion" | "ExitPlanMode") => Doing::Asks,
        "PreToolUse" => Doing::Calls,
        "UserPromptSubmit" | "PostToolUse" | "PostToolUseFailure" | "PreCompact" | "PostCompact" | "SubagentStart"
        | "SubagentStop" => Doing::Thinks,
        "Stop" => left_behind(payload),
        "StopFailure" | "SessionEnd" => Doing::Rests,
        _ => return None,
    })
}

/// What goes on after a turn: helpers that work on, or a command in the back. Such a command may be a
/// server that never ends, which is why it counts for a while only.
fn left_behind(payload: &Value) -> Doing {
    let mut left = Doing::Rests;
    for task in payload.get("background_tasks").and_then(Value::as_array).into_iter().flatten() {
        let says = |key: &str| task.get(key).and_then(Value::as_str);
        match says("type") {
            _ if says("status").is_some_and(|status| status != "running") => {}
            Some("subagent" | "workflow") => return Doing::Thinks,
            _ => left = Doing::Leaves,
        }
    }
    left
}

struct Session {
    doing: Doing,
    heard: Instant,
    /// The agent's process, where the relay named it.
    agent: Option<Agent>,
}

struct Agent {
    pid: u32,
    /// Since when the session's events have named this one.
    since: Instant,
    /// It was there when it was looked for, some time after that.
    seen: bool,
}

/// A script that only ran the hook has ended by then; the agent hasn't.
const SCRIPT: Duration = Duration::from_secs(10);

impl Session {
    /// Whether it is at work. `word`: what Claude Code itself says of it.
    fn works(&mut self, now: Instant, word: Option<Says>, alive: impl Fn(u32) -> bool) -> bool {
        if let Some(agent) = &mut self.agent {
            let some_time_after = now.saturating_duration_since(agent.since) >= SCRIPT;
            if alive(agent.pid) {
                agent.seen |= some_time_after;
            } else if agent.seen {
                return false;
            } else if some_time_after {
                self.agent = None;
            }
        }
        let silent = now.saturating_duration_since(self.heard);
        match word {
            // However long it has been silent.
            Some(Says::Busy) => true,
            // Escape, pressed in the terminal, ends a turn without an event.
            Some(Says::Idle | Says::Gone) => self.doing == Doing::Leaves && silent < self.doing.patience(),
            Some(Says::Waiting) => silent < Doing::Asks.patience(),
            None => silent < self.doing.patience(),
        }
    }
}

/// The agent's own process among those above its hook: the nearest that is no shell.
pub(crate) fn agent_among(above: &[(u32, String)]) -> Option<u32> {
    const SHELLS: [&str; 11] =
        ["sh", "bash", "zsh", "dash", "fish", "cmd", "powershell", "pwsh", "env", "nice", "conhost"];
    let shell = |name: &str| SHELLS.contains(&name.to_ascii_lowercase().trim_end_matches(".exe"));
    above.iter().find(|(_, name)| !shell(name)).map(|(pid, _)| *pid)
}

// ── What follows from it ─────────────────────────────────────────────────────

#[derive(Clone, Copy, Debug, PartialEq)]
enum Asked {
    /// ms since 1970
    Until(u64),
    Always,
    /// For as long as somebody is at work without a longer rest.
    Done,
}

/// Decides, with the clock and all it has to know handed in.
#[derive(Default)]
struct Watch {
    asked: Option<Asked>,
    /// For an agent on the battery as well, until there is a cable again.
    battery_too: bool,
    /// An agent works, or has rested for less than `REST`.
    at_work: bool,
    rests_since: Option<u64>,
    /// Until what is planned has begun, at the latest (ms since 1970).
    plan: Option<u64>,
    /// It has: until then whoever works, and from then on for as long as somebody does.
    run: Option<u64>,
}

impl Watch {
    /// Whether an agent at work is reason enough. `chosen`: the user wants that; `battery`: there is
    /// no cable.
    fn for_agents(&self, chosen: bool, battery: bool) -> bool {
        chosen && (self.battery_too || !battery)
    }

    /// What is to hold the computer awake from now (ms since 1970) on. `works`: an agent is at work.
    fn step(&mut self, now: u64, works: bool, chosen: bool, battery: bool) -> Option<Awake> {
        if works {
            (self.at_work, self.rests_since) = (true, None);
        } else if self.at_work && now.saturating_sub(*self.rests_since.get_or_insert(now)) >= REST {
            (self.at_work, self.rests_since) = (false, None);
        }
        self.battery_too &= chosen && battery;
        if matches!(self.asked, Some(Asked::Until(end)) if now >= end) {
            self.asked = None;
        }
        if self.asked == Some(Asked::Done) && !self.at_work {
            self.asked = None;
        }
        self.plan = self.plan.filter(|until| now < *until);
        self.run = self.run.filter(|until| now < *until || self.at_work);
        match self.asked {
            Some(Asked::Until(end)) => Some(Awake { until: Some(end), agents: false }),
            Some(Asked::Always) => Some(Awake { until: None, agents: false }),
            Some(Asked::Done) => Some(Awake { until: None, agents: true }),
            None => {
                let works = self.run.is_some() || self.at_work && self.for_agents(chosen, battery);
                let waits = self.plan.map(|until| Awake { until: Some(until), agents: true });
                works.then_some(Awake { until: None, agents: true }).or(waits)
            }
        }
    }

    /// When to look again; None: not before something happens.
    fn next_look(&self, now: u64) -> Option<Duration> {
        match self.asked {
            Some(Asked::Until(end)) => Some(Duration::from_millis(end.saturating_sub(now) + 50).min(LOOK)),
            _ if self.at_work || self.plan.is_some() || self.run.is_some() => Some(LOOK),
            _ => self.battery_too.then_some(CABLE),
        }
    }
}

// ── All of it ────────────────────────────────────────────────────────────────

#[derive(Default)]
struct All {
    watch: Watch,
    sessions: HashMap<String, Session>,
    /// What the pages were told last.
    shown: Option<Awake>,
    /// An agent's work is to keep it awake (`awake_agents`): somebody wants to know when one begins.
    chosen: bool,
    /// The thread has something to look at.
    news: bool,
}

static ALL: LazyLock<Mutex<All>> = LazyLock::new(Mutex::default);
static NEWS: Condvar = Condvar::new();
/// What the system was asked for, and whether the screen is in it. Taken before `ALL`, and never by
/// an event: the system may take a moment to answer.
static HOLD: Mutex<Option<(bool, Hold)>> = Mutex::new(None);
/// The system wouldn't: said once in the log.
static REFUSED: AtomicBool = AtomicBool::new(false);

fn all() -> MutexGuard<'static, All> {
    ALL.lock().unwrap_or_else(PoisonError::into_inner)
}

fn unix_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

impl All {
    /// Whether anybody works now. Who doesn't any more is forgotten.
    fn works(&mut self) -> bool {
        let now = Instant::now();
        self.sessions.retain(|id, session| session.works(now, pulse::says(id), pulse::alive));
        !self.sessions.is_empty()
    }

    /// The thread is to look.
    fn wake(&mut self) {
        self.news = true;
        NEWS.notify_all();
    }
}

/// An event of an agent's came in; `above`: the processes above its hook.
pub fn heard(event: &str, payload: &Value, above: &[(u32, String)]) {
    let id = payload.get("session_id").and_then(Value::as_str).unwrap_or_default();
    let Some(doing) = told(event, payload).filter(|_| !id.is_empty()) else { return };
    let mut all = all();
    if doing == Doing::Rests {
        all.sessions.remove(id);
        return;
    }
    if all.sessions.len() >= MOST && !all.sessions.contains_key(id) {
        let oldest = all.sessions.iter().min_by_key(|(_, session)| session.heard).map(|(id, _)| id.clone());
        oldest.and_then(|id| all.sessions.remove(&id));
    }
    let now = Instant::now();
    let before = all.sessions.remove(id);
    let begins = before.is_none();
    let known = before.and_then(|session| session.agent);
    let agent = agent_among(above).map(|pid| match known {
        Some(agent) if agent.pid == pid => agent,
        _ => Agent { pid, since: now, seen: false },
    });
    all.sessions.insert(id.to_string(), Session { doing, heard: now, agent });
    if begins && all.chosen {
        all.wake();
    }
}

/// What holds it awake now.
pub fn now() -> Option<Awake> {
    all().shown
}

/// Whether the system lets itself be kept awake, as far as it has been asked: the cup goes with its first no.
pub fn can() -> bool {
    !REFUSED.load(Ordering::Relaxed)
}

/// Whether an agent is at work.
pub fn somebody_works() -> bool {
    all().works()
}

/// Whether an agent at work keeps it awake, as things are.
pub fn while_agents() -> bool {
    let battery = on_battery();
    let all = all();
    all.watch.for_agents(all.chosen, battery)
}

/// Something is to begin before that moment (ms since 1970), and its user wants the computer up for it. None: nothing
/// is any more, or not today.
pub fn for_a_plan(until: Option<u64>) {
    let mut all = all();
    if all.watch.plan != until {
        all.watch.plan = until;
        all.wake();
    }
}

/// It has begun: by then at the latest somebody is at work, and until they are done.
pub fn for_a_run(until: u64) {
    let mut all = all();
    all.watch.run = Some(until);
    all.wake();
}

/// Does what the user wants; false when the system won't.
pub fn ask(app: &AppHandle, wish: Wish) -> bool {
    if wish == Wish::Off {
        crate::planned::may_sleep(app);
    }
    {
        let mut all = all();
        if wish == Wish::Off {
            (all.watch.plan, all.watch.run) = (None, None);
        }
        all.watch.asked = match wish {
            Wish::Off | Wish::Agents => None,
            Wish::For(minutes) if minutes.is_finite() => {
                Some(Asked::Until(unix_ms() + (minutes.clamp(1.0, LONGEST) * 60_000.0) as u64))
            }
            Wish::For(_) => return false,
            Wish::Always => Some(Asked::Always),
            Wish::Done => Some(Asked::Done),
        };
        // With a cable the next look takes it back.
        all.watch.battery_too |= wish == Wish::Agents;
    }
    // Chosen where it is used, and kept like the card that is open.
    let mut s = crate::current(app);
    if matches!(wish, Wish::Off | Wish::Agents) && s.awake_agents != (wish == Wish::Agents) {
        s.awake_agents = wish == Wish::Agents;
        crate::store(app, s);
    }
    let held = settle(app);
    // The thread has another time to wait for now.
    all().wake();
    match wish {
        Wish::Off => held.is_none(),
        // Nobody may be at work just now.
        Wish::Agents => can(),
        Wish::For(_) | Wish::Always | Wish::Done => held.is_some(),
    }
}

/// Another choice came with the settings: an import, or a reset.
pub fn look_again() {
    all().wake();
}

/// Holds on or lets go, whichever is due, and tells the pages.
fn settle(app: &AppHandle) -> Option<Awake> {
    let mut hold = HOLD.lock().unwrap_or_else(PoisonError::into_inner);
    // As they are once it is this one's turn: the last word is the user's.
    let s = crate::current(app);
    let battery = s.awake_agents && on_battery();
    let mut held = {
        let mut all = all();
        all.chosen = s.awake_agents;
        // Nobody wants to know who works: then nothing has to be looked at either.
        let wanted = all.chosen || all.watch.asked == Some(Asked::Done) || all.watch.run.is_some();
        let works = wanted && all.works();
        all.watch.step(unix_ms(), works, s.awake_agents, battery)
    };
    let screen = held.map(|held| !held.agents);
    if hold.as_ref().map(|(screen, _)| *screen) != screen {
        let why = if held == Some(Awake { until: None, agents: true }) {
            pick("An agent works", "Bir ajan çalışıyor")
        } else {
            pick("Kept awake", "Uyanık tutuluyor")
        };
        let next = screen.and_then(|screen| Some((screen, Hold::new(why, screen)?)));
        if screen.is_some() {
            let refused = next.is_none();
            if refused {
                held = None;
                let mut all = all();
                (all.watch.asked, all.watch.plan, all.watch.run) = (None, None, None);
            }
            if REFUSED.swap(refused, Ordering::Relaxed) != refused && refused {
                log::line("awake: this system doesn't let a program keep it awake");
            }
        }
        // The new one stands before the old one goes.
        *hold = next;
    }
    let mut all = all();
    if all.shown != held {
        all.shown = held;
        let _ = app.emit(CHANGED, held);
    }
    held
}

/// What holds it awake now, for a page that has just been loaded.
#[tauri::command(async)]
pub fn awake() -> Option<Awake> {
    now()
}

/// Looks after it for as long as Nobi runs.
pub fn spawn(app: AppHandle) {
    let _ = std::thread::Builder::new().name("awake".into()).spawn(move || loop {
        settle(&app);
        let mut all = all();
        let wait = all.watch.next_look(unix_ms());
        while !all.news {
            let Some(wait) = wait else {
                all = NEWS.wait(all).unwrap_or_else(PoisonError::into_inner);
                continue;
            };
            let (guard, over) = NEWS.wait_timeout(all, wait).unwrap_or_else(PoisonError::into_inner);
            all = guard;
            if over.timed_out() {
                break;
            }
        }
        all.news = false;
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const MIN: u64 = 60_000;
    const BY_HAND: Option<Awake> = Some(Awake { until: None, agents: false });
    const FOR_AGENTS: Option<Awake> = Some(Awake { until: None, agents: true });

    fn asked(asked: Asked) -> Watch {
        Watch { asked: Some(asked), ..Watch::default() }
    }

    #[test]
    fn for_an_hour_is_for_an_hour() {
        let mut watch = asked(Asked::Until(60 * MIN));
        assert_eq!(watch.step(0, false, false, false), Some(Awake { until: Some(60 * MIN), agents: false }));
        assert_eq!(watch.next_look(0), Some(LOOK), "a clock may be set meanwhile");
        assert_eq!(watch.next_look(60 * MIN - 5_000), Some(Duration::from_millis(5_050)));
        assert!(watch.step(60 * MIN - 1, false, false, false).is_some());
        assert_eq!(watch.step(60 * MIN, false, false, false), None);
        assert_eq!(watch.next_look(60 * MIN), None, "nothing to wait for any more");
        let mut watch = asked(Asked::Always);
        assert_eq!(watch.step(0, false, false, false), BY_HAND);
        assert_eq!(watch.step(9_999 * MIN, false, false, true), BY_HAND);
    }

    #[test]
    fn until_it_is_done_is_for_this_once_and_on_a_battery_too() {
        let mut watch = asked(Asked::Done);
        assert_eq!(watch.step(0, true, false, true), FOR_AGENTS);
        assert_eq!(watch.next_look(0), Some(LOOK));
        assert_eq!(watch.step(5 * MIN, false, false, true), FOR_AGENTS, "between two turns");
        assert_eq!(watch.step(5 * MIN + 30_000, true, false, true), FOR_AGENTS);
        assert_eq!(watch.step(90 * MIN, false, false, true), FOR_AGENTS);
        assert_eq!(watch.step(90 * MIN + REST, false, false, true), None, "it is done");
        assert_eq!(watch.next_look(91 * MIN), None);
        assert_eq!(watch.step(92 * MIN, true, false, true), None, "the next one is another matter");
        let mut nobody = asked(Asked::Done);
        assert_eq!(nobody.step(0, false, false, false), None, "nothing to wait for");
        assert_eq!(nobody.step(MIN, true, false, false), None);
    }

    #[test]
    fn for_what_is_planned_it_is_up_until_that_is_done() {
        // At three, and it may wait for a moment until ten past.
        let mut watch = Watch { plan: Some(190 * MIN), ..Watch::default() };
        let until = Some(Awake { until: Some(190 * MIN), agents: true });
        assert_eq!(watch.step(0, false, false, true), until, "on a battery as well: its user said so");
        assert_eq!(watch.next_look(0), Some(LOOK));
        assert_eq!(watch.step(180 * MIN, false, false, true), until);
        // It has begun, and nothing was heard of it yet.
        (watch.plan, watch.run) = (None, Some(190 * MIN));
        assert_eq!(watch.step(180 * MIN, false, false, true), FOR_AGENTS);
        assert_eq!(watch.step(183 * MIN, true, false, true), FOR_AGENTS);
        assert_eq!(watch.step(240 * MIN, true, false, true), FOR_AGENTS, "for as long as it works");
        assert_eq!(watch.step(250 * MIN, false, false, true), FOR_AGENTS, "between two turns");
        assert_eq!(watch.step(250 * MIN + REST, false, false, true), None, "it is done");
        assert_eq!((watch.run, watch.next_look(251 * MIN)), (None, None));
        // One that never was heard of holds nobody up for longer than that, nor does one that never began.
        let mut silent = Watch { plan: Some(10 * MIN), run: Some(20 * MIN), ..Watch::default() };
        assert_eq!(silent.step(15 * MIN, false, false, false), FOR_AGENTS);
        assert_eq!(silent.step(20 * MIN, false, false, false), None);
        // What was asked for by hand is what the page shows.
        let mut by_hand = Watch { asked: Some(Asked::Always), plan: Some(MIN), ..Watch::default() };
        assert_eq!(by_hand.step(0, false, false, false), BY_HAND);
    }

    #[test]
    fn while_an_agent_works_bridges_the_pause_between_two_turns() {
        let mut watch = Watch::default();
        let mut at = |now, works| watch.step(now, works, true, false);
        assert_eq!(at(0, true), FOR_AGENTS);
        assert_eq!(at(MIN, false), FOR_AGENTS, "the turn is over: another may follow");
        assert_eq!(at(MIN + 40_000, true), FOR_AGENTS);
        assert_eq!(at(5 * MIN, false), FOR_AGENTS);
        assert_eq!(at(6 * MIN, false), None);
        assert_eq!(at(9 * MIN, true), FOR_AGENTS, "another day");
        assert_eq!(watch.step(10 * MIN, true, false, false), None, "chosen no more");
    }

    #[test]
    fn on_a_battery_it_takes_another_press_which_is_good_until_the_cable_is_back() {
        let mut watch = Watch::default();
        assert_eq!(watch.step(0, true, true, false), FOR_AGENTS);
        // The cable was pulled.
        assert_eq!(watch.step(MIN, true, true, true), None);
        assert_eq!(watch.next_look(MIN), Some(LOOK), "it may be put back");
        assert!(!watch.for_agents(true, true), "chosen, and not in force: the page shows it so");
        watch.battery_too = true;
        assert!(watch.for_agents(true, true));
        assert_eq!(watch.step(2 * MIN, true, true, true), FOR_AGENTS);
        assert_eq!(watch.step(3 * MIN, false, true, true), FOR_AGENTS);
        assert_eq!(watch.step(4 * MIN, false, true, true), None, "nobody works");
        assert_eq!(watch.next_look(4 * MIN), Some(CABLE));
        assert_eq!(watch.step(60 * MIN, true, true, true), FOR_AGENTS, "the next one needs no other press");
        assert_eq!(watch.step(61 * MIN, true, true, false), FOR_AGENTS);
        assert_eq!(watch.step(62 * MIN, true, true, true), None, "there was a cable in between");
    }

    #[test]
    fn what_is_asked_for_by_the_clock_counts_for_more() {
        let mut watch = Watch { asked: Some(Asked::Until(20 * MIN)), battery_too: true, ..Watch::default() };
        assert_eq!(watch.step(11 * MIN, true, true, true), Some(Awake { until: Some(20 * MIN), agents: false }));
        assert_eq!(watch.step(20 * MIN, true, true, true), FOR_AGENTS, "and the agent's work goes on after it");
    }

    #[test]
    fn what_an_event_says_a_session_is_at() {
        let at = |event: &str, payload: Value| told(event, &payload);
        assert_eq!(at("PreToolUse", json!({ "tool_name": "Bash" })), Some(Doing::Calls));
        assert_eq!(at("PreToolUse", json!({ "tool_name": "AskUserQuestion" })), Some(Doing::Asks));
        assert_eq!(at("PermissionRequest", json!({})), Some(Doing::Asks));
        assert_eq!(at("PostToolUse", json!({})), Some(Doing::Thinks));
        assert_eq!(at("Notification", json!({})), None);
        assert_eq!(at("Stop", json!({})), Some(Doing::Rests));
        let left = |tasks: Value| at("Stop", json!({ "background_tasks": tasks }));
        assert_eq!(left(json!([{ "type": "bash", "status": "completed" }])), Some(Doing::Rests));
        assert_eq!(left(json!([{ "type": "bash", "status": "running" }])), Some(Doing::Leaves));
        assert_eq!(left(json!([{ "type": "subagent" }, { "type": "bash", "status": "running" }])), Some(Doing::Thinks));
        assert_eq!(left(json!("nonsense")), Some(Doing::Rests));
    }

    #[test]
    fn silence_has_an_end_and_so_has_a_question() {
        let start = Instant::now();
        let after = |minutes: u64| start + Duration::from_secs(minutes * 60);
        let agent = |seen| Some(Agent { pid: 7, since: start, seen });
        let session = |doing| Session { doing, heard: start, agent: agent(true) };
        let (alive, dead) = (|_| true, |_| false);
        assert!(session(Doing::Calls).works(after(90), None, alive), "a long build");
        assert!(!session(Doing::Calls).works(after(1), None, dead), "its terminal was closed");
        assert!(session(Doing::Thinks).works(after(14), None, alive));
        assert!(!session(Doing::Thinks).works(after(16), None, alive));
        assert!(session(Doing::Asks).works(after(9), None, alive));
        assert!(!session(Doing::Asks).works(after(11), None, alive), "nobody answers: it can wait asleep");
        // Claude Code's own word goes for more than silence.
        assert!(session(Doing::Calls).works(after(600), Some(Says::Busy), alive));
        assert!(!session(Doing::Calls).works(after(600), Some(Says::Busy), dead));
        assert!(!session(Doing::Thinks).works(after(1), Some(Says::Idle), alive), "Escape in the terminal");
        assert!(!session(Doing::Calls).works(after(11), Some(Says::Waiting), alive));
        assert!(session(Doing::Leaves).works(after(20), Some(Says::Idle), alive), "a test in the back");
        assert!(!session(Doing::Leaves).works(after(31), Some(Says::Idle), alive), "or a server that never ends");
        // A script that ran the hook is there at once and gone soon after: that says nothing.
        let mut by_script = Session { agent: agent(false), ..session(Doing::Thinks) };
        assert!(by_script.works(start, None, alive) && by_script.works(after(1), None, dead));
        assert!(by_script.works(after(14), None, dead) && !by_script.works(after(15), None, dead));
        let mut by_agent = Session { agent: agent(false), ..session(Doing::Thinks) };
        assert!(by_agent.works(after(1), None, alive) && !by_agent.works(after(2), None, dead));
    }

    #[test]
    fn the_agent_is_the_nearest_process_that_is_no_shell() {
        let above = |names: &[&str]| -> Vec<(u32, String)> {
            names.iter().enumerate().map(|(i, name)| (i as u32 + 10, name.to_string())).collect()
        };
        assert_eq!(agent_among(&above(&["sh", "claude", "zsh", "tmux"])), Some(11));
        assert_eq!(agent_among(&above(&["CMD.exe", "PowerShell.EXE", "node.exe"])), Some(12));
        assert_eq!(agent_among(&above(&["bash"])), None);
        assert_eq!(agent_among(&[]), None);
    }
}
