//! What the mascot says without being asked, and when. Rarely: three times a day at most and never twice within
//! three quarters of an hour (six and forty minutes for who wants it chatty, `chat::LEVELS`; never for who wants it silent); in a pause, not into somebody's typing; not while something waits for an answer, in
//! quiet hours, in a call or in front of a film. What finds no such moment within ten minutes is no news any more
//! and dropped, unless an agent still waits. What is left to run out unread twice rests for a week, and "Not
//! this again" is one press. Every reason has a switch in Settings, and the morning asks first whether it may.
//! A day the user has told it about (`occasion.rs`) has a word before it and one after it whatever else was said.
//!
//! The sums stand above, the asking around below. Whether there is anything to say, and in which words, is up to
//! the island's page, which has the sessions, the notes and the weather at hand (`src/island/nudges.ts`); the
//! bubble says it (`src/talk/says.ts`). A timer, a note or a meeting is what the user asked for, and doesn't
//! come through here.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::occasion::Stage;
use crate::settings::Settings;
use crate::{focus, hands, hold, island, knock, log, me, presence, quiet, stroll, sys, talk};

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum Reason {
    /// Once a year, for who has said when; it comes with the day like a morning.
    Birthday,
    /// Today is a day they told it about: before the morning, which it has in it.
    Luck,
    /// The day, at the first sight of the user.
    Morning,
    /// What happened while they were away. Its switch is that of the letter as well (`letter.rs`).
    Back,
    /// An agent waits and nobody looks.
    Waits,
    /// Rain at the time they go out.
    Rain,
    /// A morning with nothing to tell but a hello.
    Hello,
    /// A day they told it about is over: how did it go?
    Went,
}

impl Reason {
    /// As the bubble and the log call it.
    fn word(self) -> &'static str {
        match self {
            Reason::Birthday => "birthday",
            Reason::Luck => "luck",
            Reason::Morning => "morning",
            Reason::Back => "back",
            Reason::Waits => "waits",
            Reason::Rain => "rain",
            Reason::Hello => "hello",
            Reason::Went => "went",
        }
    }

    /// What there is to say of a day of theirs, as the reason for it.
    fn of(stage: Stage) -> Reason {
        if stage == Stage::Luck {
            Reason::Luck
        } else {
            Reason::Went
        }
    }

    /// It is about a day of theirs: said once, and for as long as it is so (`tick`).
    fn is_theirs(self) -> bool {
        matches!(self, Reason::Luck | Reason::Went)
    }
}

/// `says_morning`: on, off, or not asked yet.
pub const MORNING: [&str; 3] = ["ask", "on", "off"];

/// How things stand. Times in seconds since 1970, by the clock on the wall.
#[derive(Clone, Copy, Debug)]
struct Now {
    at: i64,
    /// 20261224, and the minutes since midnight.
    day: u32,
    minute: u32,
    /// So long since the last input of any kind.
    idle: i64,
    /// No moment for it: quiet, a bubble open already, a mascot that isn't there.
    busy: bool,
    /// The user wants to hear more of it.
    chatty: bool,
}

/// Kept in me.json (`me.rs`).
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Memory {
    /// How often it has spoken on this day, and when last.
    day: u32,
    said: u8,
    last: i64,
    /// The last input. By the clock: a computer that slept or was off has rested, too.
    seen: i64,
    /// The last morning, and the year of the last birthday, that were worth a word.
    morning: u32,
    party: u32,
    /// How often it has asked about the mornings and got no answer.
    asked: u8,
    /// Left to run out unread: how often in a row, and until when that reason rests.
    unread: BTreeMap<Reason, (u8, i64)>,
    /// Since when something waits for its moment, and since when the user had been away.
    #[serde(skip)]
    waiting: BTreeMap<Reason, i64>,
    #[serde(skip)]
    away: i64,
    /// The time to go out that was spoken of last: the day, and from when.
    #[serde(skip)]
    out: (u32, u32),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Verdict {
    Speak,
    /// Not now: ask again in a moment.
    Wait,
    /// Not any more: forget it.
    Drop,
}

/// So many a day, and so long between two.
const A_DAY: u8 = 3;
const BETWEEN: i64 = 45 * 60;
/// The same for who wants it chatty.
const MORE_A_DAY: u8 = 6;
const LESS_BETWEEN: i64 = 40 * 60;
/// A night's rest, and a break worth a word.
const NIGHT: i64 = 4 * 3600;
const BREAK: i64 = 20 * 60;
/// A morning is over at noon, and begins at five.
const MORNINGS: std::ops::Range<u32> = 5 * 60..12 * 60;
/// It waits no longer than that for a pause of so many seconds. Nobody hears it who has touched nothing for `GONE`.
const PATIENCE: i64 = 10 * 60;
const PAUSE: i64 = 4;
pub const GONE: Duration = Duration::from_secs(5 * 60);
const WEEK: i64 = 7 * 24 * 3600;
/// It asks about the mornings so often.
const ASKS: u8 = 2;
/// Somebody who goes out is told so many minutes before; a look twice a minute doesn't miss it.
const BEFORE: u32 = 30;
/// When the last input was is written down so often: a computer that is switched off tells nobody.
const KEEPS: Duration = Duration::from_secs(600);

impl Memory {
    /// Twice a minute. Tells of a rest that is just over, once. `party`: it is the user's birthday.
    fn look(&mut self, now: &Now, party: bool) -> Option<Reason> {
        let input = now.at - now.idle;
        let (was, rest) = (self.seen, input - self.seen);
        // A clock that was ahead and has been put right would keep it waiting for that day.
        if !(-BREAK..=0).contains(&rest) {
            self.seen = input;
        }
        if rest <= 0 {
            return None;
        }
        let year = now.day / 10_000;
        if party && self.party != year && now.minute >= MORNINGS.start {
            self.party = year;
            self.morning = now.day;
            self.away = was;
            return Some(Reason::Birthday);
        }
        // The first look ever tells nothing.
        if was == 0 || rest < BREAK {
            return None;
        }
        self.away = was;
        if rest >= NIGHT && MORNINGS.contains(&now.minute) && self.morning != now.day {
            self.morning = now.day;
            return Some(Reason::Morning);
        }
        Some(Reason::Back)
    }

    /// Whether it is time to speak of the way out that begins at one of `times` (minutes since midnight).
    fn goes_out(&mut self, now: &Now, times: impl Iterator<Item = u32>) -> bool {
        let soon = |from: &u32| from.checked_sub(now.minute).is_some_and(|left| (BEFORE - 5..=BEFORE).contains(&left));
        let Some(from) = times.into_iter().find(soon).filter(|from| self.out != (now.day, *from)) else { return false };
        self.out = (now.day, from);
        true
    }

    fn may_speak(&mut self, now: &Now, reason: Reason) -> Verdict {
        if self.day != now.day {
            (self.day, self.said) = (now.day, 0);
        }
        let rests = self.rests(reason, now.at);
        let (most, between) = if now.chatty { (MORE_A_DAY, LESS_BETWEEN) } else { (A_DAY, BETWEEN) };
        let full = self.said >= most;
        let is_just_said = self.last > 0 && (0..between).contains(&(now.at - self.last));
        let since = *self.waiting.entry(reason).or_insert(now.at);
        let (is_over, is_early) = match reason {
            // Worth waiting for as long as it is one, and no part of the count.
            Reason::Birthday => (self.morning != now.day, false),
            // They told it so themselves, and it may begin in a moment. How it went can wait for its turn.
            Reason::Luck => (false, false),
            Reason::Went => (false, is_just_said),
            // That is news until somebody answers (`tick`).
            Reason::Waits => (rests || full, is_just_said),
            _ => (rests || full || is_just_said || now.at - since > PATIENCE, false),
        };
        if is_over {
            self.waiting.remove(&reason);
            return Verdict::Drop;
        }
        if is_early || now.busy || now.idle < PAUSE || now.idle > GONE.as_secs() as i64 {
            return Verdict::Wait;
        }
        self.waiting.remove(&reason);
        Verdict::Speak
    }

    /// Nobody read that twice in a row: it is let be for a week.
    fn rests(&self, reason: Reason, at: i64) -> bool {
        self.unread.get(&reason).is_some_and(|(_, until)| (1..=WEEK).contains(&(until - at)))
    }

    /// It has said something. `asks`: with the question whether it should every morning.
    fn spoke(&mut self, at: i64, reason: Reason, asks: bool) {
        if reason != Reason::Birthday {
            self.said += 1;
            self.last = at;
        }
        self.asked = self.asked.saturating_add(u8::from(asks));
    }

    /// What became of it: read (pointed at, or a button pressed), or left to run out.
    fn heard(&mut self, reason: Reason, read: bool, at: i64) {
        // That one doesn't come again, and the next one is about something else.
        if reason.is_theirs() {
            return;
        }
        let times = self.unread.get(&reason).map_or(0, |(times, _)| *times) + 1;
        if read {
            self.unread.remove(&reason);
        } else if times >= 2 {
            self.unread.insert(reason, (0, at + WEEK));
        } else {
            self.unread.insert(reason, (times, 0));
        }
    }
}

/// Whether the user wants to hear of it at all.
pub fn is_wanted(s: &Settings, reason: Reason, asked: u8) -> bool {
    s.buddy
        && s.talk_level != "silent"
        && match reason {
            Reason::Birthday => true,
            Reason::Morning => s.says_morning == "on" || (s.says_morning == "ask" && asked < ASKS),
            Reason::Back => s.says_back,
            Reason::Waits => s.says_waits,
            Reason::Rain => s.says_rain && !s.island_weather_city.is_empty(),
            Reason::Hello => matches!(s.talk_level.as_str(), "normal" | "chatty"),
            Reason::Luck | Reason::Went => s.says_days,
        }
}

// ── Asking around ───────────────────────────────────────────────────────────

impl Now {
    fn here(idle: Duration) -> Now {
        let t = sys::local_time();
        Now {
            at: presence::unix(),
            day: t.year * 10_000 + t.month * 100 + t.day,
            minute: t.hour * 60 + t.minute,
            idle: idle.as_secs() as i64,
            busy: false,
            chatty: false,
        }
    }

    fn date(&self) -> String {
        format!("{:04}-{:02}-{:02}", self.day / 10_000, self.day / 100 % 100, self.day % 100)
    }
}

/// The minutes since midnight at which the user goes out today.
fn times_out(s: &Settings, weekday: u8) -> impl Iterator<Item = u32> + '_ {
    s.weather_times
        .iter()
        .filter(move |time| time.days.contains(&weekday))
        .filter_map(|time| quiet::minutes(&time.from))
}

/// An agent has been waiting for minutes: the processes from it up to its terminal, where it asks there.
static WAITS: Mutex<Option<Vec<u32>>> = Mutex::new(None);

fn waits() -> Option<Vec<u32>> {
    WAITS.lock().unwrap_or_else(PoisonError::into_inner).clone()
}

/// The island says so, and when nobody does any more. It has spoken of it once then, whoever else comes to wait.
#[tauri::command(async)]
pub fn nudge_waits(chain: Option<Vec<u32>>) {
    *WAITS.lock().unwrap_or_else(PoisonError::into_inner) = chain;
}

/// Twice a minute (`presence::tick`).
pub fn tick(app: &AppHandle) {
    /// It has taken note of what waits now.
    static TOLD: AtomicBool = AtomicBool::new(false);
    static KEPT: Mutex<Option<Instant>> = Mutex::new(None);
    let s = crate::current(app);
    // A day of theirs that is over goes, whoever is there to speak of it.
    let theirs = me::look_ahead(app, &sys::local_time()).map(|(stage, _)| Reason::of(stage));
    if !s.buddy {
        return;
    }
    let is_party = me::has_birthday(&sys::local_time());
    let waits = waits().is_some();
    let is_new = !TOLD.swap(waits, Ordering::SeqCst) && waits;
    let idle = hands::idle();
    let now = Now::here(idle.unwrap_or_default());
    let is_back = me::remembers_for_now(|memory| {
        if !waits {
            memory.waiting.remove(&Reason::Waits);
        }
        memory.waiting.retain(|reason, _| !reason.is_theirs() || theirs == Some(*reason));
        // Where the system doesn't say who touches what, nobody can tell that somebody is back.
        let is_back = idle.and_then(|_| memory.look(&now, is_party));
        let goes_out =
            memory.goes_out(&now, times_out(&s, crate::agenda::weekday(&now.date()))).then_some(Reason::Rain);
        #[cfg(debug_assertions)]
        let is_back = pretend().or(is_back);
        // Who wants no good morning may want to hear what happened in the night.
        let is_back = is_back.map(|reason| match reason {
            Reason::Morning if !is_wanted(&s, reason, memory.asked) => Reason::Back,
            _ => reason,
        });
        for reason in [is_back, goes_out, is_new.then_some(Reason::Waits), theirs].into_iter().flatten() {
            if is_wanted(&s, reason, memory.asked) {
                memory.waiting.entry(reason).or_insert(now.at);
            }
        }
        is_back.is_some()
    });
    let mut kept = KEPT.lock().unwrap_or_else(PoisonError::into_inner);
    if is_back || kept.is_none_or(|at| at.elapsed() > KEEPS) {
        *kept = Some(Instant::now());
        me::keep();
    }
    drop(kept);
    if me::remembers_for_now(|memory| !memory.waiting.is_empty()) {
        wait_for_a_moment(app);
    }
}

/// `NOBI_NUDGE=morning` (or another `Reason`): a debug build has that to say at its first look.
#[cfg(debug_assertions)]
fn pretend() -> Option<Reason> {
    static DONE: AtomicBool = AtomicBool::new(false);
    let word = std::env::var("NOBI_NUDGE").ok()?;
    (!DONE.swap(true, Ordering::SeqCst)).then(|| serde_json::from_value(word.into()).ok())?
}

/// Looks for a pause every two seconds, as long as something is new enough for that; what goes on waiting after
/// that gets a look twice a minute (`tick`).
fn wait_for_a_moment(app: &AppHandle) {
    static LOOKS: AtomicBool = AtomicBool::new(false);
    if LOOKS.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    let started = std::thread::Builder::new().name("mascot-nudge".into()).spawn(move || {
        loop {
            look_for_a_moment(&app);
            let at = presence::unix();
            if !me::remembers_for_now(|memory| memory.waiting.values().any(|since| at - since <= PATIENCE)) {
                break;
            }
            std::thread::sleep(Duration::from_secs(2));
        }
        LOOKS.store(false, Ordering::SeqCst);
    });
    if started.is_err() {
        LOOKS.store(false, Ordering::SeqCst);
    }
}

fn look_for_a_moment(app: &AppHandle) {
    let s = crate::current(app);
    // A system that doesn't say is taken at its word: nobody types.
    let now = Now {
        chatty: s.talk_level == "chatty",
        ..Now::here(hands::idle().unwrap_or(Duration::from_secs(PAUSE as u64)))
    };
    // Whether somebody is in a call takes a moment to find out: asked last, and only in a pause.
    let busy = !(PAUSE..=GONE.as_secs() as i64).contains(&now.idle)
        || !presence::is_out()
        || talk::is_open()
        || stroll::is_on()
        || hold::has_it()
        || quiet::reason(&s).is_some();
    // Whoever has to answer something hears of nothing else, and nothing at all with its question before them.
    let is_asked = presence::is_asked();
    // So do those whose window it has gone to: that said it.
    let is_seen = !busy && (knock::has_told() || waits().is_some_and(|chain| focus::in_front(&chain)));
    let next = me::remembers_for_now(|memory| {
        let all: Vec<Reason> = memory.waiting.keys().copied().collect();
        let mut speaks = all.into_iter().filter(|reason| {
            let busy = busy || if *reason == Reason::Waits { is_seen } else { is_asked };
            memory.may_speak(&Now { busy, ..now }, *reason) == Verdict::Speak
        });
        let reason = speaks.next()?;
        drop(speaks);
        // One good morning is enough: who hears the day every morning hears it with that (`src/island/nudges.ts`).
        if reason == Reason::Luck && s.says_morning == "on" && memory.waiting.remove(&Reason::Morning).is_some() {
            log::line("the good morning comes with a word about a day of theirs");
        }
        Some(Asked { reason, since: memory.away * 1000, about: None })
    });
    let Some(mut asked) = next else { return };
    if asked.reason.is_theirs() {
        let it = me::look_ahead(app, &sys::local_time()).filter(|(stage, _)| Reason::of(*stage) == asked.reason);
        let Some((_, id)) = it else { return };
        asked.about = Some(id);
        *THEIRS.lock().unwrap_or_else(PoisonError::into_inner) = it;
    }
    let _ = app.emit_to(island::WINDOW_LABEL, "nudge", asked);
}

/// The day of theirs that the page was asked for the words of.
static THEIRS: Mutex<Option<(Stage, u32)>> = Mutex::new(None);

/// What the island's page is asked for the words of.
#[derive(Serialize, Clone)]
struct Asked {
    reason: Reason,
    /// When the user went away, in milliseconds since 1970.
    since: i64,
    /// Which day of theirs it is about (`Occasion::id`).
    #[serde(skip_serializing_if = "Option::is_none")]
    about: Option<u32>,
}

/// The island has found something to say: `about`, for the bubble.
#[tauri::command(async)]
pub fn nudge_say(app: AppHandle, reason: Reason, about: String) {
    // A moment has passed, and somebody may have opened the bubble in it.
    if about.len() > 8_000 || talk::is_open() || !presence::is_out() {
        return;
    }
    let s = crate::current(&app);
    // The island made a hello of a morning with nothing in it: that has a switch and a rest of its own.
    if reason == Reason::Hello
        && !(is_wanted(&s, reason, 0) && me::remembers_for_now(|memory| !memory.rests(reason, presence::unix())))
    {
        return;
    }
    if reason.is_theirs() {
        let theirs = THEIRS.lock().unwrap_or_else(PoisonError::into_inner).take();
        let Some((stage, id)) = theirs.filter(|(stage, _)| Reason::of(*stage) == reason) else { return };
        me::spoken_of(&app, id, stage);
    }
    let asks = reason == Reason::Morning && s.says_morning == "ask";
    me::remembers(|memory| memory.spoke(presence::unix(), reason, asks));
    log::line(format!("the mascot says something by itself: {}", reason.word()));
    talk::say(&app, reason.word(), &about);
}

/// What became of it.
#[tauri::command(async)]
pub fn nudge_heard(app: AppHandle, reason: Reason, read: bool) {
    let asked = me::remembers(|memory| {
        memory.heard(reason, read, presence::unix());
        memory.asked
    });
    // Asked and not answered, twice: that is an answer.
    if reason == Reason::Morning && !read && asked >= ASKS && crate::current(&app).says_morning == "ask" {
        nudge_set(app, reason, false);
    }
}

/// "Not this again", or yes and no to the mornings: the switch in Settings, turned from the bubble.
#[tauri::command(async)]
pub fn nudge_set(app: AppHandle, reason: Reason, on: bool) {
    presence::keep(&app, |s| match reason {
        Reason::Morning => s.says_morning = if on { "on" } else { "off" }.into(),
        Reason::Back => s.says_back = on,
        Reason::Waits => s.says_waits = on,
        Reason::Rain => s.says_rain = on,
        Reason::Hello => s.talk_level = "little".into(),
        Reason::Luck | Reason::Went => s.says_days = on,
        Reason::Birthday => {}
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: i64 = 86_400;

    /// On the day `d` at hh:mm, `idle` seconds after the last input.
    fn at(d: u32, h: i64, m: i64, idle: i64) -> Now {
        let minute = (h * 60 + m) as u32;
        Now {
            at: i64::from(d) * DAY + h * 3600 + m * 60,
            day: 20_261_200 + d,
            minute,
            idle,
            busy: false,
            chatty: false,
        }
    }

    /// Seen last in the evening of the 10th.
    fn evening_before() -> Memory {
        let mut memory = Memory::default();
        assert_eq!(memory.look(&at(10, 23, 0, 1), false), None, "the first look ever tells nothing");
        memory
    }

    #[test]
    fn it_wishes_a_good_morning_once_and_in_the_first_pause() {
        let mut memory = evening_before();
        assert_eq!(memory.look(&at(11, 9, 4, 0), false), Some(Reason::Morning));
        assert_eq!(memory.may_speak(&at(11, 9, 4, 0), Reason::Morning), Verdict::Wait);
        assert_eq!(memory.may_speak(&at(11, 9, 5, 2), Reason::Morning), Verdict::Wait, "that was no pause yet");
        assert_eq!(memory.may_speak(&at(11, 9, 6, 5), Reason::Morning), Verdict::Speak);
        memory.spoke(at(11, 9, 6, 5).at, Reason::Morning, true);
        // A long breakfast the same day is no second morning.
        assert_eq!(memory.look(&at(11, 9, 30, 0), false), Some(Reason::Back));
        assert_eq!(memory.away, at(11, 9, 4, 0).at, "since then nobody was there");
    }

    #[test]
    fn who_never_stops_typing_is_left_alone() {
        let mut memory = evening_before();
        memory.look(&at(11, 9, 0, 0), false);
        for m in 0..=10 {
            assert_eq!(memory.may_speak(&at(11, 9, m, 1), Reason::Morning), Verdict::Wait, "{m}");
        }
        assert_eq!(memory.may_speak(&at(11, 9, 11, 30), Reason::Morning), Verdict::Drop, "it is no news any more");
    }

    #[test]
    fn a_night_owl_and_a_nap_get_no_good_morning() {
        let mut memory = evening_before();
        assert_eq!(memory.look(&at(11, 3, 30, 0), false), Some(Reason::Back), "half past three");
        assert_eq!(memory.look(&at(11, 3, 40, 0), false), None, "ten minutes are no rest");
        assert_eq!(memory.look(&at(11, 14, 0, 0), false), Some(Reason::Back), "the afternoon");
        assert_eq!(memory.look(&at(11, 14, 0, 0), false), None, "and nothing without a new input");
        // For a while the clock was a month ahead.
        assert_eq!(memory.look(&at(28, 14, 0, 0), false), Some(Reason::Back));
        assert_eq!(memory.look(&at(12, 14, 0, 0), false), None);
        assert_eq!(memory.look(&at(13, 9, 0, 0), false), Some(Reason::Morning), "put right, it goes on as ever");
    }

    #[test]
    fn a_birthday_comes_once_whatever_else_was_said() {
        let mut memory = evening_before();
        assert_eq!(memory.look(&at(11, 0, 30, 0), true), Some(Reason::Back), "not to somebody up after midnight");
        (memory.said, memory.last, memory.day) = (3, at(11, 1, 0, 0).at, at(11, 1, 0, 0).day);
        assert_eq!(memory.look(&at(11, 9, 0, 0), true), Some(Reason::Birthday));
        for hour in 9..12 {
            assert_eq!(memory.may_speak(&Now { busy: true, ..at(11, hour, 5, 9) }, Reason::Birthday), Verdict::Wait);
        }
        assert_eq!(memory.may_speak(&at(11, 13, 0, 9), Reason::Birthday), Verdict::Speak);
        assert_eq!(memory.look(&at(11, 18, 0, 0), true), Some(Reason::Back), "once a year");
        assert_eq!(memory.may_speak(&at(12, 0, 1, 9), Reason::Birthday), Verdict::Drop, "it is over at midnight");
        assert_ne!(memory.look(&at(12, 9, 0, 0), true), Some(Reason::Birthday));
    }

    #[test]
    fn three_a_day_and_never_two_in_a_row() {
        let mut memory = Memory::default();
        let mut said = Vec::new();
        for m in (8 * 60..20 * 60).step_by(10) {
            let now = at(11, 0, m, 10);
            if memory.may_speak(&now, Reason::Waits) == Verdict::Speak {
                memory.spoke(now.at, Reason::Waits, false);
                said.push(m);
            }
        }
        assert_eq!(said, [480, 530, 580]);
        assert_eq!(memory.may_speak(&at(12, 8, 0, 10), Reason::Waits), Verdict::Speak, "a new day");
        // Set back by an hour, the clock says no word is too much.
        memory.last = at(12, 9, 0, 0).at;
        assert_eq!(memory.may_speak(&at(12, 8, 0, 10), Reason::Back), Verdict::Speak);
    }

    #[test]
    fn who_wants_it_chatty_hears_twice_as_much_and_who_wants_it_silent_nothing() {
        let mut memory = evening_before();
        let mut said = 0;
        for m in 0..12 * 60 {
            let now = Now { chatty: true, ..at(11, 8 + m / 60, m % 60, 10) };
            if memory.may_speak(&now, Reason::Back) == Verdict::Speak {
                memory.spoke(now.at, Reason::Back, false);
                said += 1;
            }
        }
        assert_eq!(said, MORE_A_DAY);
        let s = |level: &str| Settings { buddy: true, talk_level: level.into(), ..Settings::default() };
        for reason in [Reason::Birthday, Reason::Morning, Reason::Back, Reason::Waits, Reason::Hello] {
            assert!(!is_wanted(&s("silent"), reason, 0) && is_wanted(&s("normal"), reason, 0), "{reason:?}");
        }
        assert!(is_wanted(&s("little"), Reason::Back, 0) && !is_wanted(&s("little"), Reason::Hello, 0));
    }

    #[test]
    fn what_nobody_reads_rests_for_a_week() {
        let mut memory = Memory::default();
        assert_eq!(memory.may_speak(&at(11, 9, 0, 10), Reason::Back), Verdict::Speak);
        memory.heard(Reason::Back, false, at(11, 9, 1, 0).at);
        assert_eq!(memory.may_speak(&at(12, 9, 0, 10), Reason::Back), Verdict::Speak);
        memory.heard(Reason::Back, false, at(12, 9, 1, 0).at);
        assert_eq!(memory.may_speak(&at(13, 9, 0, 10), Reason::Back), Verdict::Drop);
        assert_eq!(memory.may_speak(&at(13, 9, 0, 10), Reason::Waits), Verdict::Speak, "the others are not to blame");
        assert_eq!(memory.may_speak(&at(20, 9, 0, 10), Reason::Back), Verdict::Speak, "a week later");
        memory.heard(Reason::Back, true, at(20, 9, 1, 0).at);
        memory.heard(Reason::Back, false, at(21, 9, 1, 0).at);
        assert_eq!(memory.may_speak(&at(22, 9, 0, 10), Reason::Back), Verdict::Speak, "one that was read begins anew");
    }

    #[test]
    fn a_film_a_call_and_an_empty_chair() {
        let mut memory = Memory::default();
        assert_eq!(memory.may_speak(&Now { busy: true, ..at(11, 20, 0, 10) }, Reason::Waits), Verdict::Wait);
        assert_eq!(memory.may_speak(&at(11, 20, 5, 600), Reason::Waits), Verdict::Wait, "nobody is there");
        assert_eq!(memory.may_speak(&at(11, 20, 9, 6), Reason::Waits), Verdict::Speak);
    }

    #[test]
    fn an_agent_that_waits_is_news_until_somebody_answers() {
        let mut memory = Memory::default();
        for m in 0..60 {
            assert_eq!(memory.may_speak(&at(11, 12, m, 1800), Reason::Waits), Verdict::Wait, "everybody is at lunch");
        }
        assert_eq!(memory.may_speak(&at(11, 13, 0, 5), Reason::Waits), Verdict::Speak);
        memory.spoke(at(11, 13, 0, 5).at, Reason::Waits, false);
        assert_eq!(
            memory.may_speak(&at(11, 13, 20, 5), Reason::Waits),
            Verdict::Wait,
            "it has only just said something"
        );
        assert_eq!(memory.may_speak(&at(11, 13, 46, 5), Reason::Waits), Verdict::Speak);
    }

    #[test]
    fn a_day_they_told_it_about_has_its_word_whatever_else_was_said() {
        let mut memory = evening_before();
        memory.look(&at(11, 9, 0, 0), false);
        (memory.said, memory.last, memory.day) = (A_DAY, at(11, 8, 50, 0).at, at(11, 8, 50, 0).day);
        assert_eq!(memory.may_speak(&at(11, 9, 0, 5), Reason::Back), Verdict::Drop, "enough for today");
        assert_eq!(memory.may_speak(&at(11, 9, 0, 5), Reason::Luck), Verdict::Speak, "the exam is at ten");
        assert_eq!(memory.may_speak(&at(11, 9, 0, 1), Reason::Luck), Verdict::Wait, "not into their typing");
        assert_eq!(memory.may_speak(&Now { busy: true, ..at(11, 9, 1, 5) }, Reason::Luck), Verdict::Wait);
        memory.spoke(at(11, 9, 2, 5).at, Reason::Luck, false);
        assert_eq!(memory.may_speak(&at(11, 9, 40, 5), Reason::Went), Verdict::Wait, "it has only just said something");
        assert_eq!(memory.may_speak(&at(11, 18, 0, 5), Reason::Went), Verdict::Speak);
        // Left to run out twice, the next one comes all the same: it is another day, and another thing.
        for day in [11, 12] {
            memory.heard(Reason::Luck, false, at(day, 9, 3, 0).at);
        }
        assert_eq!(memory.may_speak(&at(13, 9, 0, 5), Reason::Luck), Verdict::Speak);
        // In the order in which they speak: luck before the good morning, which comes with it.
        assert!(Reason::Birthday < Reason::Luck && Reason::Luck < Reason::Morning);
        let s = Settings { says_days: false, ..Settings::default() };
        assert!(!is_wanted(&s, Reason::Luck, 0) && !is_wanted(&s, Reason::Went, 0));
        assert!(is_wanted(&Settings::default(), Reason::Went, 0));
    }

    #[test]
    fn half_an_hour_before_they_go_out_and_once() {
        let mut memory = Memory::default();
        let mut goes = |h, m| memory.goes_out(&at(11, h, m, 0), [18 * 60, 7 * 60 + 15].into_iter());
        assert!(!goes(17, 29) && goes(17, 30) && !goes(17, 30) && !goes(17, 33));
        assert!(!goes(6, 40) && goes(6, 48) && !goes(6, 50) && !goes(7, 20));
        assert!(memory.goes_out(&at(12, 17, 32, 0), std::iter::once(18 * 60)), "and the next day");
    }

    #[test]
    fn the_morning_asks_twice_and_then_it_is_silent() {
        let s = Settings::default();
        assert!(
            is_wanted(&s, Reason::Morning, 0)
                && is_wanted(&s, Reason::Morning, 1)
                && !is_wanted(&s, Reason::Morning, 2)
        );
        let yes = Settings { says_morning: "on".into(), ..s.clone() };
        assert!(is_wanted(&yes, Reason::Morning, 9));
        assert!(!is_wanted(&Settings { says_morning: "off".into(), ..s.clone() }, Reason::Morning, 0));
        assert!(!is_wanted(&s, Reason::Rain, 0), "no city, no weather");
        assert!(!is_wanted(&Settings { buddy: false, ..yes }, Reason::Back, 0), "nobody there to say it");
    }

    #[test]
    fn what_it_remembers_survives_and_what_waited_does_not() {
        let mut memory = evening_before();
        memory.look(&at(11, 9, 0, 0), false);
        memory.may_speak(&at(11, 9, 0, 0), Reason::Morning);
        memory.heard(Reason::Back, false, 5);
        let again: Memory = serde_json::from_str(&serde_json::to_string(&memory).unwrap()).unwrap();
        assert_eq!((again.seen, again.unread.clone()), (memory.seen, memory.unread.clone()));
        assert!(again.waiting.is_empty() && !memory.waiting.is_empty());
    }
}
