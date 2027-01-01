//! Whether the user is in a call: some program listens to the microphone. It is the sign the systems
//! themselves show for it, the orange dot on a Mac and the little microphone in Windows' taskbar.
//!
//! Nobody watches for it. It is looked up when something is about to make a noise or to unfold
//! (`quiet::reason`), one look serves for five seconds, and only who listens is asked, never what is said.
//!
//! A program that listens all day says nothing about a call: one that makes the voice sound better, one that
//! waits for a wake word. So whoever listens two minutes after Nobi's start doesn't count, nor does anybody
//! who has done so for three hours on end. Where a system can't tell, nobody is in a call.

use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use tauri::AppHandle;

use crate::{controls, live};

/// So long one look serves: an agent's news come in bursts.
const HOLDS: Duration = Duration::from_secs(5);
/// Whoever asks waits no longer than this. The system's sound may hang, and nothing else has to.
const PATIENCE: Duration = Duration::from_millis(400);
/// So old an answer is still better than none. The island asks every minute while it is in sight.
const STALE: Duration = Duration::from_secs(90);
/// What starts with the computer has started by then.
const SETTLED: Duration = Duration::from_secs(120);
/// Hardly any call is longer.
const LONGEST: Duration = Duration::from_secs(3 * 60 * 60);
/// One that listened all day and has been still for so long was in a call as Nobi started.
const GONE: Duration = Duration::from_secs(60 * 60);

/// Somebody who listens to a microphone, by the name the system has for it (`controls::listeners`).
struct Listener {
    name: String,
    since: Instant,
    seen: Instant,
    always: bool,
}

/// Everybody who does, as of the last look.
struct Listeners(Vec<Listener>);

impl Listeners {
    fn note(&mut self, names: Vec<String>, now: Instant) {
        for name in names {
            match self.0.iter_mut().find(|one| one.name == name) {
                Some(known) => known.seen = now,
                None => self.0.push(Listener { name, since: now, seen: now, always: false }),
            }
        }
        self.0.retain(|one| one.seen == now || (one.always && now - one.seen < GONE));
    }

    /// Whether one of `names`, who listen now, is a call.
    fn call(&mut self, names: Vec<String>, now: Instant) -> bool {
        self.note(names, now);
        self.0.iter().any(|one| one.seen == now && !one.always && now - one.since < LONGEST)
    }

    /// Whoever listens now always does.
    fn settle(&mut self, names: Vec<String>, now: Instant) {
        self.note(names, now);
        self.0.iter_mut().for_each(|one| one.always = true);
    }
}

struct Look {
    listeners: Listeners,
    /// Who always listens is known.
    settled: bool,
    on: bool,
    at: Option<Instant>,
    /// Somebody is out looking since then.
    out: Option<Instant>,
}

static LOOK: Mutex<Look> =
    Mutex::new(Look { listeners: Listeners(Vec::new()), settled: false, on: false, at: None, out: None });
static BACK: Condvar = Condvar::new();

fn look() -> MutexGuard<'static, Look> {
    LOOK.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Look {
    fn since(&self, a_while: Duration) -> bool {
        self.at.is_some_and(|at| at.elapsed() < a_while)
    }

    fn stands(&self) -> bool {
        self.on && self.since(STALE)
    }
}

/// During a talk with the mascot, while the bubble records a dictation, or the page Voice tries the microphone.
/// Linux names the microphone and not who listens to it, and all of these go through a web view, a program of its
/// own: Nobi would take itself for somebody else.
fn nobi_listens() -> bool {
    live::has_microphone()
}

/// Learns who always listens, once, a while after the start.
pub fn begin(app: AppHandle) {
    let learn = move || {
        std::thread::sleep(SETTLED);
        while nobi_listens() {
            std::thread::sleep(HOLDS);
        }
        // Switched off, nobody is asked; switched on again later, whoever listens then counts.
        let asks = crate::current(&app).quiet_call;
        let names = asks.then(controls::listeners).flatten().unwrap_or_default();
        let mut look = look();
        look.listeners.settle(names, Instant::now());
        look.settled = true;
    };
    if let Err(err) = std::thread::Builder::new().name("nobi-call".into()).spawn(learn) {
        crate::log::line(format!("call: {err}"));
    }
}

/// Whether this computer can tell.
pub fn can_tell() -> bool {
    controls::tells_listeners()
}

/// Whether the user is in a call. It may take a moment: not for the main thread, which has `was_on`.
pub fn is_on() -> bool {
    let mut look = look();
    if !look.settled {
        return false;
    }
    // What is said to Nobi is no call, and says nothing about one: what was found before stands.
    if look.since(HOLDS) || nobi_listens() {
        return look.stands();
    }
    let out = *look.out.get_or_insert_with(|| {
        tauri::async_runtime::spawn_blocking(find_out);
        Instant::now()
    });
    // Counted from there on for everybody who asks meanwhile: an agent's news stay in their order.
    let left = PATIENCE.saturating_sub(out.elapsed());
    look = BACK.wait_timeout_while(look, left, |look| look.out.is_some()).unwrap_or_else(PoisonError::into_inner).0;
    look.stands()
}

fn find_out() {
    let names = controls::listeners().unwrap_or_default();
    let mut look = look();
    let now = Instant::now();
    look.on = look.listeners.call(names, now);
    look.at = Some(now);
    look.out = None;
    drop(look);
    BACK.notify_all();
}

/// What was found last, for whoever can't wait.
pub fn was_on() -> bool {
    look().stands()
}

#[cfg(test)]
mod tests {
    use super::*;

    const MINUTE: Duration = Duration::from_secs(60);

    fn nobody() -> Listeners {
        Listeners(Vec::new())
    }

    fn who(names: &[&str]) -> Vec<String> {
        names.iter().map(|name| name.to_string()).collect()
    }

    #[test]
    fn whoever_opens_the_microphone_is_in_a_call_until_it_is_closed() {
        let (mut ears, start) = (nobody(), Instant::now());
        ears.settle(who(&[]), start);
        assert!(!ears.call(who(&[]), start + MINUTE));
        assert!(ears.call(who(&["zoom"]), start + 2 * MINUTE));
        assert!(ears.call(who(&["zoom"]), start + 50 * MINUTE));
        assert!(!ears.call(who(&[]), start + 51 * MINUTE));
    }

    #[test]
    fn a_program_that_listens_all_day_is_no_call_and_hides_none() {
        let (mut ears, start) = (nobody(), Instant::now());
        ears.settle(who(&["better-voice"]), start);
        assert!(!ears.call(who(&["better-voice"]), start + MINUTE));
        assert!(ears.call(who(&["better-voice", "zoom"]), start + 2 * MINUTE));
        // Started anew, or the computer slept: a minute without it changes nothing.
        assert!(!ears.call(who(&[]), start + 30 * MINUTE));
        assert!(!ears.call(who(&["better-voice"]), start + 31 * MINUTE));
    }

    #[test]
    fn the_call_nobi_was_started_in_is_not_known_but_the_next_one_is() {
        let (mut ears, start) = (nobody(), Instant::now());
        ears.settle(who(&["zoom"]), start);
        assert!(!ears.call(who(&["zoom"]), start + 10 * MINUTE));
        for minute in 11..90 {
            assert!(!ears.call(who(&[]), start + minute * MINUTE));
        }
        assert!(ears.call(who(&["zoom"]), start + 90 * MINUTE));
    }

    #[test]
    fn nobody_is_kept_quiet_for_ever_by_a_program_that_never_stops_listening() {
        let (mut ears, start) = (nobody(), Instant::now());
        ears.settle(who(&[]), start);
        assert!(ears.call(who(&["wake-word"]), start + MINUTE));
        assert!(ears.call(who(&["wake-word"]), start + 170 * MINUTE));
        assert!(!ears.call(who(&["wake-word"]), start + 182 * MINUTE));
        assert!(ears.call(who(&["wake-word", "zoom"]), start + 183 * MINUTE), "a call beside it still counts");
    }

    #[test]
    fn meetings_one_after_the_other_are_not_taken_for_one_that_never_ends() {
        let (mut ears, start) = (nobody(), Instant::now());
        ears.settle(who(&[]), start);
        for hour in 0..6 {
            let begins = start + hour * 60 * MINUTE;
            assert!(ears.call(who(&["zoom"]), begins + MINUTE));
            assert!(ears.call(who(&["zoom"]), begins + 58 * MINUTE), "the meeting of hour {hour}");
            assert!(!ears.call(who(&[]), begins + 59 * MINUTE));
        }
    }

    #[test]
    fn before_it_is_known_who_always_listens_nobody_is_in_a_call() {
        assert!(!is_on(), "and nobody waits for the answer");
        assert!(!was_on());
    }
}
