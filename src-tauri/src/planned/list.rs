//! Those that are planned, and what becomes of them. Sums alone: the clock is handed in, and so is whether a run is
//! still on.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::clock::Clock;
use crate::agenda::repeat::{day_key, day_number, Repeat};
use crate::launch::{files::Later, Wish};

/// So many that start once, and so many that come again.
pub const MOST: usize = 10;
/// What was to start so long ago at most still does by itself. After that it asks.
pub const LATE: u64 = 3_600_000;
/// A run is heard of within so long: a large work tree, or a sign-in, comes first (`COMES_MS` in src/core/send-off.ts).
pub const COMES: u64 = 10 * 60_000;
/// So many runs in a row that failed pause one that comes again.
pub const FAILS: u8 = 3;
/// A plan's limit is over a moment after it says so.
const GRACE: u64 = 60_000;
/// Nobody plans further ahead: a year and a day.
pub const FURTHEST: u64 = 366 * 24 * 3_600_000;
/// So many characters of a name.
const LONGEST_NAME: usize = 60;

/// Why one can't be planned, as the pages know it (`NOT_PLANNED` in src/core/planned.ts): there are so many already, there
/// is no such time any more, the one that was to be changed is gone, it says nothing.
pub const FULL: &str = "planned_full";
pub const PAST: &str = "planned_past";
pub const GONE: &str = "planned_gone";
pub const EMPTY: &str = "planned_empty";

/// When it starts (`When` in src/core/planned.ts).
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(tag = "on", rename_all = "camelCase")]
pub enum When {
    /// At that moment, in ms since 1970.
    Time { at: u64 },
    /// Once the limit of its agent's plan is over: then, as far as anybody knows.
    Limit { at: u64 },
    /// Once the turn of this session is over. The island says so.
    After { session: String, name: String },
    /// Again and again, at "HH:MM" on the days of the rule.
    Again {
        time: String,
        rule: Repeat,
        /// The next of them, "YYYY-MM-DD". Worked out here, whatever a page says.
        #[serde(default)]
        day: String,
    },
}

/// Why one waits for a word of its user's.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(tag = "is", rename_all = "camelCase")]
pub enum Why {
    /// Nobody could start it then, nor within the hour.
    Missed { at: u64 },
    /// It couldn't start: why, in a sentence.
    Stuck { says: String },
    /// The session it waited for has failed, was stopped, or is gone.
    Broke,
    /// Its last runs have all failed: it is paused.
    Failed,
}

/// A run of one that comes again, until its turn is over.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Run {
    pub at: u64,
    /// Which session it is, once it was heard of.
    #[serde(default)]
    pub session: Option<String>,
    /// Where it began, and the name of its own work tree: what it is known by.
    pub folder: String,
    #[serde(default)]
    pub tree: Option<String>,
}

/// How the last run ended: a word of `letter::SEALS`, or "" where nobody saw it. What its agent said isn't kept.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Last {
    pub at: u64,
    pub seal: String,
    /// So many runs had failed in a row before it.
    #[serde(default)]
    before: u8,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Planned {
    pub id: u32,
    /// What its user calls it; "": by its words.
    #[serde(default)]
    pub name: String,
    pub wish: Wish,
    #[serde(default)]
    pub files: Vec<Later>,
    pub when: When,
    /// The computer stays awake for it.
    #[serde(default)]
    pub awake: bool,
    #[serde(default)]
    pub paused: bool,
    #[serde(default)]
    pub asks: Option<Why>,
    /// It is on its way since then. One that still says so as Nobi starts was cut off in the middle of that.
    #[serde(default)]
    pub begins: Option<u64>,
    #[serde(default)]
    pub run: Option<Run>,
    #[serde(default)]
    pub last: Option<Last>,
    /// So many runs have failed in a row.
    #[serde(default)]
    pub failed: u8,
}

/// What is to be done with one now.
#[derive(Debug, PartialEq)]
enum Look {
    /// Nothing, until somebody says so.
    Rests,
    /// Nothing before that moment.
    Waits(u64),
    /// Its time has come.
    Starts,
    /// Its time went by.
    Asks,
    /// Its time came while the last run was still on: one is enough.
    Passed,
}

impl When {
    /// As it can be kept; None: it means nothing, or is over already.
    fn sound(self, clock: &Clock) -> Option<When> {
        let ahead = |at: u64| at > clock.now && at <= clock.now + FURTHEST;
        match self {
            When::Time { at } | When::Limit { at } if !ahead(at) => None,
            When::After { session, .. } if session.is_empty() || session.len() > 200 => None,
            When::Again { time, rule, .. } => {
                let rule = rule.sanitized()?;
                let day = first(&rule, &time, clock)?;
                Some(When::Again { time, rule, day })
            }
            sound => Some(sound),
        }
    }
}

/// The first day of the rule on which the time is still to come.
fn first(rule: &Repeat, time: &str, clock: &Clock) -> Option<String> {
    let day = rule.next_after(&day_key(day_number(&clock.today()) - 1))?;
    if clock.moment(&day, time)? > clock.now {
        Some(day)
    } else {
        rule.next_after(&day)
    }
}

impl Planned {
    pub fn comes_again(&self) -> bool {
        matches!(self.when, When::Again { .. })
    }

    /// The moment it starts by itself; None while it rests, or waits for somebody.
    pub fn next(&self, clock: &Clock) -> Option<u64> {
        if self.paused || self.begins.is_some() {
            return None;
        }
        match &self.when {
            When::Time { at } if self.asks.is_none() => Some(*at),
            When::Limit { at } if self.asks.is_none() => Some(at + GRACE),
            When::Again { time, day, .. } => clock.moment(day, time),
            _ => None,
        }
    }

    /// Of all the days that a computer has slept through the last one counts.
    fn catch_up(&mut self, clock: &Clock) {
        let When::Again { time, rule, day } = &mut self.when else { return };
        let has_come = |day: &str| clock.moment(day, time).is_some_and(|at| at <= clock.now);
        while let Some(next) = rule.next_after(day).filter(|next| has_come(next)) {
            *day = next;
        }
    }

    /// This day has had its turn.
    fn goes_on(&mut self) {
        if let When::Again { rule, day, .. } = &mut self.when {
            match rule.next_after(day) {
                Some(next) => *day = next,
                None => self.paused = true,
            }
        }
    }

    fn look(&mut self, clock: &Clock, is_on: &impl Fn(&Run) -> bool) -> Look {
        match self.next(clock) {
            None => return Look::Rests,
            Some(at) if at > clock.now => return Look::Waits(at),
            Some(_) => self.catch_up(clock),
        }
        let Some(at) = self.next(clock) else { return Look::Rests };
        if self.run.as_ref().is_some_and(is_on) {
            self.goes_on();
            return Look::Passed;
        }
        if clock.now - at > LATE {
            self.asks = Some(Why::Missed { at });
            self.goes_on();
            return Look::Asks;
        }
        Look::Starts
    }

    /// It is on its way from here on. `pressed`: by hand, which leaves its days as they are.
    pub fn begin(&mut self, now: u64, pressed: bool) {
        (self.begins, self.asks) = (Some(now), None);
        if !pressed {
            self.goes_on();
        }
    }

    /// It has begun. False: it was for this once, and is done with.
    pub fn began(&mut self, run: Run) -> bool {
        self.begins = None;
        self.run = Some(run);
        self.comes_again()
    }

    /// It couldn't begin: it stays, and says why.
    pub fn stuck(&mut self, now: u64, says: String) {
        self.begins = None;
        self.asks = Some(Why::Stuck { says });
        if self.comes_again() {
            self.ended(now, "failed", true);
        }
    }

    /// The run that began at `at` was heard of. False: it isn't the one that is on.
    pub fn heard(&mut self, at: u64, session: &str) -> bool {
        let Some(run) = self.run.as_mut().filter(|run| run.at == at && run.session.is_none()) else { return false };
        run.session = Some(session.to_string());
        true
    }

    /// The turn of the run that began at `at` is over, and so it ended. `failed`: nothing came of it. Told a second time it
    /// is the same run: by then somebody has looked at what came of it.
    pub fn over(&mut self, at: u64, seal: &str, failed: bool) -> bool {
        let is_last = self.last.as_ref().is_some_and(|last| last.at == at);
        if !is_last && self.run.as_ref().is_none_or(|run| run.at != at) {
            return false;
        }
        self.run = self.run.take().filter(|run| run.at != at);
        self.ended(at, seal, failed);
        true
    }

    fn ended(&mut self, at: u64, seal: &str, failed: bool) {
        let before = self.last.as_ref().filter(|last| last.at == at).map_or(self.failed, |last| last.before);
        self.failed = if failed { before.saturating_add(1) } else { 0 };
        self.last = Some(Last { at, seal: seal.to_string(), before });
        if self.failed >= FAILS && !self.paused {
            self.paused = true;
            self.asks.get_or_insert(Why::Failed);
        }
    }

    /// Paused, or on again from its next day on.
    pub fn rest(&mut self, on: bool, clock: &Clock) {
        self.paused = on;
        if on {
            return;
        }
        (self.asks, self.failed) = (None, 0);
        if let When::Again { time, rule, day } = &mut self.when {
            match first(rule, time, clock) {
                Some(next) => *day = next,
                None => self.paused = true,
            }
        }
    }
}

// ── All of them ──────────────────────────────────────────────────────────────

/// What there is to do now, and when to look again.
#[derive(Debug, Default, PartialEq)]
pub struct Due {
    /// Their time has come. They stay due until they begin, or for as long as `LATE`.
    pub starts: Vec<u32>,
    /// Their time went by.
    pub asks: Vec<u32>,
    /// The list is another one than before.
    pub changed: bool,
    /// The next moment that something may be due.
    pub next: Option<u64>,
}

/// `is_on`: whether a run is still on; None: nobody can tell. `hears`: whether Nobi would hear of this agent's sessions.
pub fn look(
    all: &mut [Planned],
    clock: &Clock,
    is_on: impl Fn(&Run) -> Option<bool>,
    hears: impl Fn(&str) -> bool,
) -> Due {
    let mut due = Due::default();
    let mut soon = |at: u64| due.next = Some(due.next.map_or(at, |next: u64| next.min(at)));
    for one in all.iter_mut() {
        // Its agent is gone, and has said nothing: somebody closed its terminal.
        if let Some(run) = one.run.as_ref().filter(|run| run.session.is_some() && is_on(run) == Some(false)) {
            one.over(run.at, "", false);
            due.changed = true;
        }
        // Nobody has heard of it in all that time: an agent that wants to be signed in to says nothing.
        if let Some(run) = one.run.as_ref().filter(|run| run.session.is_none()) {
            let (at, until) = (run.at, run.at + COMES);
            if until <= clock.now {
                let failed = hears(&one.wish.agent);
                one.over(at, if failed { "failed" } else { "" }, failed);
                due.changed = true;
            } else {
                soon(until);
            }
        }
        match one.look(clock, &|run| is_on(run) == Some(true)) {
            Look::Rests => {}
            Look::Waits(at) => soon(at),
            Look::Starts => due.starts.push(one.id),
            Look::Asks => {
                due.asks.push(one.id);
                due.changed = true;
            }
            Look::Passed => due.changed = true,
        }
    }
    due
}

/// What a page asks for: a new one, or `id` changed.
#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Asked {
    #[serde(default)]
    pub id: Option<u32>,
    #[serde(default)]
    pub name: String,
    pub wish: Wish,
    pub when: When,
    #[serde(default)]
    pub awake: bool,
}

/// What is planned stands there as it will go out. `files`: those that go along; None: the same as before. The number it
/// has from now on, or why it can't be.
pub fn put(
    all: &mut Vec<Planned>,
    asked: Asked,
    files: Option<Vec<Later>>,
    clock: &Clock,
) -> Result<u32, &'static str> {
    let when = asked.when.sound(clock).ok_or(PAST)?;
    let again = matches!(when, When::Again { .. });
    let others = all.iter().filter(|one| Some(one.id) != asked.id && one.comes_again() == again).count();
    if others >= MOST {
        return Err(FULL);
    }
    let before = match asked.id {
        Some(id) => Some(all.iter().position(|one| one.id == id).ok_or(GONE)?),
        None => None,
    };
    let files = files.or_else(|| before.map(|at| all[at].files.clone())).unwrap_or_default();
    if asked.wish.prompt.trim().is_empty() && files.is_empty() {
        return Err(EMPTY);
    }
    let id = asked.id.unwrap_or_else(|| all.iter().map(|one| one.id).max().unwrap_or_default() + 1);
    let mut one = Planned {
        id,
        name: name_of(&asked.name),
        wish: asked.wish,
        files,
        when,
        awake: asked.awake,
        paused: false,
        asks: None,
        begins: None,
        run: None,
        last: None,
        failed: 0,
    };
    match before {
        Some(at) => {
            let was = &all[at];
            // What has come of it so far belongs to it, and one that is just on its way isn't begun twice.
            (one.run, one.last, one.begins) = (was.run.clone(), was.last.clone(), was.begins);
            all[at] = one;
        }
        None => all.push(one),
    }
    Ok(id)
}

fn name_of(name: &str) -> String {
    let line = name.split_whitespace().collect::<Vec<_>>().join(" ");
    line.chars().filter(|c| !c.is_control()).take(LONGEST_NAME).collect()
}

/// What the file has. An entry that can't be read costs the others nothing.
pub fn read(bytes: &[u8]) -> Vec<Planned> {
    let all: Vec<Value> = serde_json::from_slice(bytes).unwrap_or_default();
    let (mut once, mut again) = (0, 0);
    let mut list: Vec<Planned> = Vec::new();
    for one in all {
        let Ok(mut one) = serde_json::from_value::<Planned>(one) else { continue };
        if let When::Again { rule, day, .. } = &mut one.when {
            let Some(sound) = rule.clone().sanitized().filter(|_| crate::agenda::is_date(day)) else { continue };
            *rule = sound;
        }
        let of_its_kind = if one.comes_again() { &mut again } else { &mut once };
        *of_its_kind += 1;
        if *of_its_kind > MOST || list.iter().any(|other| other.id == one.id) {
            continue;
        }
        // Nobi ended in the middle of it. Nobody knows whether it ran, so it isn't started a second time.
        if let Some(at) = one.begins.take() {
            one.asks = Some(Why::Missed { at });
        }
        list.push(one);
    }
    list
}
