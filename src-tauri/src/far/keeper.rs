//! Keeps the lines to the user's machines: a thread for each that is switched on and has somebody to hear.
//!
//! It calls, listens for as long as there is a line, and calls again when it is lost: soon at first, then every quarter
//! of an hour, and at once when this computer wakes, when the user looks, and when they press. Whoever refuses isn't
//! called again before that, nor by another start of Nobi on the same day: an account is locked for knocking, and a key
//! that waits for a finger would blink at nobody.

use std::collections::HashMap;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant, SystemTime};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tokio::sync::mpsc::{unbounded_channel, UnboundedSender};

use super::book::book;
use super::child::{self, Line, Speaker, Why};
use super::flood::Flood;
use super::guest::{Caller, Guest, Heard};
use super::line::{Hello, Up};
use super::machine::Machine;
use super::said;
use super::there::Order;
use super::ways;
use crate::island::WINDOW_LABEL;
use crate::{log, whose};

/// How long a machine gets until its relay has said who it is.
const ANSWERS_WITHIN: Duration = Duration::from_secs(30);
/// The pauses between calls that nobody answers; the last one from then on.
const PAUSES: [u64; 5] = [5, 15, 60, 5 * 60, 15 * 60];
/// A line that stood for so long was a good one: what comes after it is a beginning.
const STOOD: Duration = Duration::from_secs(60);
/// How often a waiting thread looks whether the computer has slept.
const LOOKS: Duration = Duration::from_secs(30);
/// Relays of one machine that are heard at once.
const MOST_AT_ONCE: usize = 24;
/// The longest a machine is kept waiting for having taken too much, at a time.
const MOST_WAIT: Duration = Duration::from_secs(5);

/// What the island is told when a line comes up or is lost.
const LINE_EVENT: &str = "far-line";
/// What the settings are told when something about a machine is different.
pub const CHANGED: &str = "far-changed";

/// How a machine stands, for the page.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase", untagged)]
pub enum Stands {
    Here(Word),
    Not(Why),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Word {
    /// Switched off, or nobody there is connected.
    Off,
    Calling,
    On,
    /// Another Nobi has it now.
    Taken,
    /// It wanted more than its share for too long.
    Busy,
}

/// Every word of `Stands`, as the page gets it: those of `Word`, and of `Why`.
#[cfg(test)]
pub fn ways_to_stand() -> (Vec<String>, Vec<String>) {
    fn told(one: Stands) -> String {
        serde_json::to_value(one).ok().and_then(|word| Some(word.as_str()?.to_string())).expect("one word")
    }
    let here = [Word::Off, Word::Calling, Word::On, Word::Taken, Word::Busy];
    (here.map(|one| told(Stands::Here(one))).into(), Why::ALL.map(|one| told(Stands::Not(one))).into())
}

enum Wake {
    Now,
    Over,
}

/// A machine's thread, as the others see it.
struct Kept {
    wakes: Sender<Wake>,
    stands: Stands,
    /// While there is a line.
    speaker: Option<Speaker>,
    /// Which of them it is: one that was told to end may still be at it when the next begins.
    number: u64,
}

static ALL: LazyLock<Mutex<HashMap<Machine, Kept>>> = LazyLock::new(Mutex::default);

fn all() -> MutexGuard<'static, HashMap<Machine, Kept>> {
    ALL.lock().unwrap_or_else(PoisonError::into_inner)
}

pub fn stands(machine: &Machine) -> Stands {
    all().get(machine).map_or(Stands::Here(Word::Off), |kept| kept.stands)
}

/// Sees to it that each machine has a thread that is to have one, and no other does.
pub fn settle(app: &AppHandle) {
    let wanted: Vec<Machine> =
        book().all().iter().filter(|entry| entry.is_wanted()).filter_map(super::book::Entry::machine).collect();
    let mut all = all();
    all.retain(|machine, kept| {
        let stays = wanted.contains(machine);
        if !stays {
            ends(kept);
        }
        stays
    });
    for machine in wanted {
        if !all.contains_key(&machine) {
            let (wakes, woken) = mpsc::channel();
            let number = next_number();
            let kept = Kept { wakes, stands: Stands::Here(Word::Calling), speaker: None, number };
            all.insert(machine.clone(), kept);
            let keeper = Keeper {
                app: app.clone(),
                machine,
                number,
                woken,
                share: Arc::new(Mutex::new(Flood::new(Instant::now()))),
            };
            std::thread::spawn(move || keeper.keeps());
        }
    }
    drop(all);
    let _ = app.emit_to("settings", CHANGED, ());
}

fn next_number() -> u64 {
    static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
    NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
}

fn ends(kept: &Kept) {
    let _ = kept.wakes.send(Wake::Over);
    if let Some(speaker) = &kept.speaker {
        speaker.hangs_up();
    }
}

/// Calls those that aren't there at once: the user looks at the page. Whoever has refused waits for a press.
pub fn looked_at() {
    for kept in all().values() {
        if matches!(kept.stands, Stands::Not(why) if why.may_pass()) {
            let _ = kept.wakes.send(Wake::Now);
        }
    }
}

/// The user wants this one called, whatever it said before; or called anew.
pub fn call(machine: &Machine) {
    book().refuses(machine, None);
    if let Some(kept) = all().get(machine) {
        let _ = kept.wakes.send(Wake::Now);
        if let Some(speaker) = &kept.speaker {
            speaker.hangs_up();
        }
    }
}

/// The user has looked there, and got in: whoever waits with the next call, or was refused, needn't any more.
pub fn gets_in(machine: &Machine) {
    if matches!(stands(machine), Stands::Not(_)) {
        call(machine);
    }
}

/// How a line came to its end.
enum End {
    Lost,
    Taken,
    TooMuch,
}

struct Keeper {
    app: AppHandle,
    machine: Machine,
    number: u64,
    woken: Receiver<Wake>,
    /// What the machine has had, over all its lines: whoever hangs up and calls again gets no more for it.
    share: Arc<Mutex<Flood>>,
}

impl Keeper {
    fn keeps(self) {
        let refused = book().of(&self.machine).and_then(|entry| entry.refused_on(&super::book::today()));
        let mut waits = match refused {
            Some(why) => self.waits(Stands::Not(why), None),
            None => true,
        };
        let mut tries = 0;
        while waits {
            self.says(Stands::Here(Word::Calling), None);
            let (stands, pause) = match self.calls() {
                Ok((hello, line)) => {
                    let began = Instant::now();
                    let end = self.listens(&hello, line);
                    if began.elapsed() >= STOOD {
                        tries = 0;
                    }
                    match end {
                        End::Lost => (Stands::Not(Why::Away), true),
                        End::Taken => (Stands::Here(Word::Taken), false),
                        End::TooMuch => (Stands::Here(Word::Busy), false),
                    }
                }
                Err(why) => {
                    log::line(format!("another machine isn't there: {why:?}"));
                    if !why.may_pass() {
                        book().refuses(&self.machine, Some(why));
                    }
                    (Stands::Not(why), why.may_pass())
                }
            };
            let pause = pause.then(|| Duration::from_secs(PAUSES[tries.min(PAUSES.len() - 1)]));
            tries += 1;
            waits = self.waits(stands, pause);
        }
        self.is_over();
    }

    fn calls(&self) -> Result<(Hello, Line), Why> {
        let number = super::number();
        let order = Order::serve(&number).ok_or(Why::NoRelay)?;
        let way = ways::to(&self.machine)?;
        child::call(way.command(&order)?, &number, ANSWERS_WITHIN).map_err(|ended| way.why(&ended))
    }

    /// Until it is time for the next call, or somebody wants one. False: this is over.
    fn waits(&self, stands: Stands, pause: Option<Duration>) -> bool {
        self.says(stands, None);
        let Some(pause) = pause else {
            return matches!(self.woken.recv(), Ok(Wake::Now));
        };
        let (began, clock) = (Instant::now(), SystemTime::now());
        loop {
            // A sleeping computer's time passes by one of the two clocks only, on most systems.
            let slept = clock.elapsed().unwrap_or_default().saturating_sub(began.elapsed()) >= LOOKS;
            let left = pause.saturating_sub(began.elapsed());
            if slept || left.is_zero() {
                return true;
            }
            match self.woken.recv_timeout(left.min(LOOKS)) {
                Ok(Wake::Now) => return true,
                Ok(Wake::Over) | Err(RecvTimeoutError::Disconnected) => return false,
                Err(RecvTimeoutError::Timeout) => {}
            }
        }
    }

    fn says(&self, stands: Stands, speaker: Option<Speaker>) {
        if let Some(kept) = all().get_mut(&self.machine).filter(|kept| kept.number == self.number) {
            (kept.stands, kept.speaker) = (stands, speaker);
        }
        let _ = self.app.emit_to("settings", CHANGED, ());
    }

    /// Tells the island whether there is a line: what its sessions do nobody knows without one.
    fn tells(&self, up: bool) {
        let about = json!({ "kind": self.machine.kind.word(), "name": self.machine.name, "up": up });
        let _ = self.app.emit_to(WINDOW_LABEL, LINE_EVENT, about);
    }

    /// Nobody listens to this machine any more: its sessions are over for the island.
    fn is_over(&self) {
        let sessions: Vec<String> = {
            let share = self.share.lock().unwrap_or_else(PoisonError::into_inner);
            share.sessions().map(str::to_string).collect()
        };
        for session in sessions {
            let _ = self.app.emit_to(WINDOW_LABEL, "hook", super::ended(&session));
        }
    }

    fn listens(&self, hello: &Hello, line: Line) -> End {
        let whose = whose::Machine { home: hello.home.clone(), claude: hello.claude.clone(), ..Default::default() };
        book().change(&self.machine, |entry| entry.relay = Some(hello.version.clone()));
        self.says(Stands::Here(Word::On), Some(line.speaker()));
        self.tells(true);
        let end = self.hears(&whose, &line);
        self.tells(false);
        end
    }

    fn hears(&self, whose: &whose::Machine, line: &Line) -> End {
        let share = || self.share.lock().unwrap_or_else(PoisonError::into_inner);
        let mut open: HashMap<u64, UnboundedSender<Heard>> = HashMap::new();
        while let Some(up) = line.next() {
            let (number, bytes) = match up {
                Up::Says(number, bytes) => (number, bytes),
                Up::Gone(number) => {
                    if let Some(relay) = open.remove(&number) {
                        let _ = relay.send(Heard::Gone);
                    }
                    continue;
                }
                Up::Reached(number) => {
                    if let Some(relay) = open.get(&number) {
                        let _ = relay.send(Heard::Reached);
                    }
                    continue;
                }
                Up::Here | Up::Asks => continue,
                Up::Over => return End::Taken,
            };
            open.retain(|_, relay| !relay.is_closed());
            let began = Instant::now();
            let said = (open.len() < MOST_AT_ONCE).then(|| said::said(&bytes, &self.machine)).flatten();
            let took = began.elapsed();
            let (said, waits, is_too_much) = {
                let mut share = share();
                let now = Instant::now();
                let said = said.filter(|said| self.has_place(&mut share, &said.payload, now));
                (said, share.worked(took, now), share.is_too_much(now))
            };
            line.busy(share().sessions().next().is_some());
            match said {
                Some(said) => {
                    let (tells, heard) = unbounded_channel();
                    open.insert(number, tells);
                    let caller = Caller::new(number, line.speaker(), heard);
                    let guest = Guest::new(whose.clone(), said.folder, self.share.clone());
                    tauri::async_runtime::spawn(crate::pipe::from_afar(self.app.clone(), caller, said.payload, guest));
                }
                None => {
                    line.speaker().nothing_more(number);
                }
            }
            if is_too_much {
                log::line("another machine said more than it may, for a minute: it is let go of");
                return End::TooMuch;
            }
            std::thread::sleep(waits.min(MOST_WAIT));
        }
        End::Lost
    }

    /// Whether the session in `payload` is one of those that have a place.
    fn has_place(&self, share: &mut Flood, payload: &Value, now: Instant) -> bool {
        use super::flood::Place;
        let session = payload["session_id"].as_str().unwrap_or_default();
        if payload["hook_event_name"] == "SessionEnd" {
            share.left(session);
            return true;
        }
        match share.heard(session, now) {
            Place::Has => true,
            Place::Instead(other) => {
                let _ = self.app.emit_to(WINDOW_LABEL, "hook", super::ended(&other));
                true
            }
            Place::None => false,
        }
    }
}
