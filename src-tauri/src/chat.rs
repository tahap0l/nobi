//! Small talk with the mascot (`src/core/chat.ts`) as far as Rust has a part in it: what the island's page knows of
//! the sessions goes to the bubble when that asks; the two or three words it says beside itself when it is touched, or
//! when something is so for once; and how talkative it is (`Settings::talk_level`).
//!
//! What is typed to it never comes here: the page answers by itself, and keeps none of it.

use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use tauri::{AppHandle, Emitter};

use crate::settings::{self, Settings};
use crate::{hands, hold, island, log, presence, quiet, sys, talk};

/// `talk_level`: "silent", it answers and says nothing of its own accord; "little", what `nudge.rs` has; "normal", a
/// hello in the morning and a word when it is touched as well; "chatty", more of all that.
pub const LEVELS: [&str; 4] = ["silent", "little", "normal", "chatty"];

/// What a hand does to it, as `src/buddy/main.ts` calls it.
const TOUCHES: [&str; 8] = ["stroke", "tickle", "poke", "lift", "setdown", "throw", "catch", "shake"];
/// What is worth two or three words by itself.
const MOMENTS: [&str; 7] = ["back", "calm", "done", "midnight", "friday", "hat", "woke"];

/// How often it may: so long between two, and so many within `within`.
struct Limit {
    between: i64,
    most: usize,
    within: i64,
}

fn limit(level: &str, touched: bool) -> Option<Limit> {
    match (level, touched) {
        ("normal", true) => Some(Limit { between: 20, most: 6, within: 10 * 60 }),
        ("chatty", true) => Some(Limit { between: 8, most: 15, within: 10 * 60 }),
        ("normal", false) => Some(Limit { between: 25 * 60, most: 4, within: 24 * 3600 }),
        ("chatty", false) => Some(Limit { between: 10 * 60, most: 12, within: 24 * 3600 }),
        _ => None,
    }
}

/// When it said something, the latest last: to a hand, and of its own accord.
#[derive(Default)]
struct Said {
    touched: Vec<i64>,
    moments: Vec<i64>,
}
static SAID: Mutex<Said> = Mutex::new(Said { touched: Vec::new(), moments: Vec::new() });

impl Said {
    fn of(&mut self, touched: bool) -> &mut Vec<i64> {
        if touched {
            &mut self.touched
        } else {
            &mut self.moments
        }
    }

    fn may(&mut self, limit: &Limit, touched: bool, now: i64) -> bool {
        let all = self.of(touched);
        // A clock that was put back doesn't keep it silent.
        all.retain(|at| (0..limit.within).contains(&(now - at)));
        all.len() < limit.most && all.last().is_none_or(|last| now - last >= limit.between)
    }
}

/// Whether nothing speaks against a word of its own just now, wherever that comes from.
fn is_free(s: &Settings) -> bool {
    s.buddy && presence::is_out() && !talk::is_open() && !presence::is_asked() && quiet::reason(s).is_none()
}

/// Not into somebody's typing. A system that doesn't say is taken at its word.
const PAUSE: Duration = Duration::from_secs(3);
/// And to nobody who has been away for so long.
const GONE: Duration = Duration::from_secs(5 * 60);
/// It waits so long for a pause.
const TRIES: u32 = 30;

/// Two or three words beside the mascot, without a bubble to type in: it was touched, or something is so for once.
/// Whether it says them; for one of its own moments, whether it will if there is a pause.
#[tauri::command(async)]
pub fn chat_thought(app: AppHandle, what: String) -> bool {
    let touched = TOUCHES.contains(&what.as_str());
    if !touched && !MOMENTS.contains(&what.as_str()) {
        return false;
    }
    if touched {
        return say(&app, &what, true);
    }
    moment(&app, what);
    true
}

fn say(app: &AppHandle, what: &str, touched: bool) -> bool {
    let s = crate::current(app);
    let Some(limit) = limit(&s.talk_level, touched) else { return false };
    let now = presence::unix();
    let mut said = SAID.lock().unwrap_or_else(PoisonError::into_inner);
    // It is in a hand: the words come once it is let go, or they would trail behind.
    let held = hold::has_it() && (hold::is_hidden() || !matches!(what, "lift" | "shake"));
    if held || !said.may(&limit, touched, now) || !is_free(&s) {
        return false;
    }
    said.of(touched).push(now);
    drop(said);
    let pool = format!("{}.{what}", if touched { "touch" } else { "self" });
    log::line(format!("the mascot says a word: {pool}"));
    talk::say(app, "thought", &serde_json::json!({ "pool": pool }).to_string());
    true
}

/// Whether the mascot may say something of its own mind (`muse.rs`): that is one of its moments like any other, and
/// is counted with them.
pub fn own_line(app: &AppHandle) -> bool {
    let s = crate::current(app);
    let Some(limit) = limit(&s.talk_level, false) else { return false };
    let now = presence::unix();
    let mut said = SAID.lock().unwrap_or_else(PoisonError::into_inner);
    if hold::has_it() || !said.may(&limit, false, now) || !is_free(&s) {
        return false;
    }
    said.moments.push(now);
    true
}

/// In the next pause within a minute, or not at all.
pub fn moment(app: &AppHandle, what: String) {
    if limit(&crate::current(app).talk_level, false).is_none() {
        return;
    }
    let app = app.clone();
    let _ = std::thread::Builder::new().name("mascot-word".into()).spawn(move || {
        for _ in 0..TRIES {
            if hands::idle().is_none_or(|idle| (PAUSE..GONE).contains(&idle)) {
                say(&app, &what, false);
                return;
            }
            std::thread::sleep(Duration::from_secs(2));
        }
    });
}

/// The two hours worth a word: midnight with somebody still there, and a Friday evening. Each once.
#[derive(Default)]
struct Hours {
    midnight: u32,
    friday: u32,
}
static HOURS: Mutex<Hours> = Mutex::new(Hours { midnight: 0, friday: 0 });

impl Hours {
    /// `weekday`: Monday 1 … Sunday 7, as `agenda::weekday` counts.
    fn look(&mut self, day: u32, minute: u32, weekday: u8) -> Option<&'static str> {
        if minute < 20 && self.midnight != day {
            self.midnight = day;
            return Some("midnight");
        }
        if weekday == 5 && (18 * 60..22 * 60).contains(&minute) && self.friday != day {
            self.friday = day;
            return Some("friday");
        }
        None
    }
}

/// Twice a minute (`presence::tick`).
pub fn tick(app: &AppHandle) {
    // Whoever isn't there is told nothing, and it isn't used up either.
    if !hands::idle().is_some_and(|idle| idle < Duration::from_secs(60)) {
        return;
    }
    let t = sys::local_time();
    let date = format!("{:04}-{:02}-{:02}", t.year, t.month, t.day);
    let mut hours = HOURS.lock().unwrap_or_else(PoisonError::into_inner);
    let what =
        hours.look(t.year * 10_000 + t.month * 100 + t.day, t.hour * 60 + t.minute, crate::agenda::weekday(&date));
    drop(hours);
    if let Some(what) = what {
        moment(app, what.into());
    }
}

/// The bubble wants to know what goes on: the island's page has it (`src/island/chat-facts.ts`).
#[tauri::command(async)]
pub fn chat_facts_wanted(app: AppHandle) {
    let _ = app.emit_to(island::WINDOW_LABEL, "chat-facts-wanted", ());
}

/// What it knows, for the bubble. In memory only.
#[tauri::command(async)]
pub fn chat_facts(app: AppHandle, facts: String) {
    if facts.len() <= 8_000 {
        let _ = app.emit_to(talk::LABEL, "chat-facts", facts);
    }
}

/// "Talk less", or the button below "talk more": the setting, turned from the bubble.
#[tauri::command(async)]
pub fn chat_level(app: AppHandle, level: String) {
    if LEVELS.contains(&level.as_str()) {
        presence::keep(&app, |s| s.talk_level = level);
    }
}

/// "Your name is Boncuk": from now on it answers to that; "" drops it.
#[tauri::command(async)]
pub fn chat_called(app: AppHandle, name: String) {
    presence::keep(&app, |s| s.mascot_name = settings::as_name(&name));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn who_wants_it_silent_hears_nothing_and_little_is_what_was_there_before() {
        for touched in [true, false] {
            assert!(limit("silent", touched).is_none() && limit("little", touched).is_none());
            assert!(limit("normal", touched).is_some() && limit("chatty", touched).is_some());
        }
    }

    #[test]
    fn a_hand_that_goes_on_stroking_gets_a_word_now_and_then() {
        let normal = limit("normal", true).unwrap();
        let mut said = Said::default();
        let mut words = 0;
        for now in 0..600 {
            if said.may(&normal, true, now) {
                said.of(true).push(now);
                words += 1;
            }
        }
        assert_eq!(words, normal.most);
        // Ten minutes later it has something to say again, and what it says by itself isn't counted with it.
        assert!(said.may(&normal, true, 1_200) && said.may(&limit("normal", false).unwrap(), false, 5));
    }

    #[test]
    fn a_clock_that_was_put_back_does_not_silence_it() {
        let normal = limit("normal", false).unwrap();
        let mut said = Said { moments: vec![1_000_000], ..Said::default() };
        assert!(said.may(&normal, false, 500));
    }

    #[test]
    fn midnight_and_friday_evening_come_once() {
        let mut hours = Hours::default();
        assert_eq!(hours.look(20_261_225, 17 * 60, 5), None);
        assert_eq!(hours.look(20_261_225, 18 * 60 + 5, 5), Some("friday"));
        assert_eq!(hours.look(20_261_225, 18 * 60 + 6, 5), None);
        assert_eq!(hours.look(20_261_226, 3, 6), Some("midnight"));
        assert_eq!(hours.look(20_261_226, 4, 6), None);
        assert_eq!(hours.look(20_261_226, 19 * 60, 6), None);
        assert_eq!(hours.look(20_261_227, 30, 7), None, "somebody who comes at half past twelve is late for it");
    }
}
