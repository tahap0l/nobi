//! The day on the mascot's back: how much is still to come today, which is as full as its satchel is, and the next
//! appointment with others. Before that it grows restless, and in the last minute it holds a door open beside it
//! (`src/core/satchel.ts` has when, and `src/buddy/main.ts` how).
//!
//! It hears numbers and a moment, no title and no name. What stands behind the door is known here alone: a press on it
//! joins, or shows the day. None of this is a word or a sound, and where somebody wants quiet (do not disturb, quiet
//! hours, a film, a call, "Silent") it carries its satchel and does no more about it.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use super::calendars::{self, Event};
use super::moments::{day, minutes};
use super::Item;
use crate::later::Later;
use crate::{buddy, quiet, talk};

/// An appointment that began so many minutes ago may still be gone to. The page closes the door before that.
const LATE: i64 = 3;
/// So many minutes before it a press may come: the door opens in the last one.
const SOON: i64 = 1;

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
struct Day {
    /// So many things are still to come today.
    left: usize,
    /// When the next appointment with others begins, in milliseconds since 1970.
    next: Option<u64>,
    /// Nobody wants to be reminded of it now.
    quiet: bool,
}

/// What the mascot was told last. None: its page knows nothing yet.
static TOLD: Mutex<Option<Day>> = Mutex::new(None);
/// Several things may change at once, and some are still being written down.
static LOOK: Later = Later::new("satchel", Duration::from_millis(150), look);

/// A note, a calendar or a setting has changed, or time has passed.
pub fn changed(app: &AppHandle) {
    LOOK.poke(app);
}

/// The mascot's page listens from now on.
pub fn ready(app: &AppHandle) {
    TOLD.lock().unwrap_or_else(PoisonError::into_inner).take();
    changed(app);
}

fn look(app: &AppHandle) {
    let s = crate::current(app);
    let next = if s.buddy && s.buddy_satchel {
        let since = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |since| since.as_millis() as u64);
        let clock = crate::sys::local_time();
        let now = clock.stamp()[..16].to_string();
        // The minute it is now began then.
        let minute = since - since % 1000 - u64::from(clock.second) * 1000;
        let (notes, events) = today(&now);
        Day {
            left: left(&notes, &events, &now),
            next: with_others(&events, &now).map(|event| {
                let ahead = (minutes(&event.start) - minutes(&now)) * 60_000;
                minute.saturating_add_signed(ahead)
            }),
            quiet: s.talk_level == "silent" || quiet::reason(&s).is_some(),
        }
    } else {
        Day::default()
    };
    let mut told = TOLD.lock().unwrap_or_else(PoisonError::into_inner);
    if told.as_ref() != Some(&next) {
        let _ = app.emit_to(buddy::LABEL, "buddy-day", &next);
        *told = Some(next);
    }
}

/// The notes there are, and what the calendars have from a few minutes ago until tomorrow's first hours. What is at hand
/// is enough: nobody asks a network for a satchel.
fn today(now: &str) -> (Vec<Item>, Vec<Event>) {
    let notes = super::agenda().at(now);
    (notes, calendars::around_now(now))
}

/// Something at an hour, which somebody has to be at.
fn is_appointment(event: &Event) -> bool {
    !event.all_day && !event.free
}

/// How much is still to come today. What is on now is still there until it is over, and a note until it is ticked, or until
/// its hour has come.
fn left(notes: &[Item], events: &[Event], now: &str) -> usize {
    let is_ahead = |note: &&Item| {
        !note.done && note.date == day(now) && note.time.as_ref().is_none_or(|time| time.as_str() > &now[11..])
    };
    // One without a length is over as it begins.
    let goes_on = |event: &&Event| is_appointment(event) && day(&event.start) <= day(now) && event.end.as_str() > now;
    notes.iter().filter(is_ahead).count() + events.iter().filter(goes_on).count()
}

/// The next one with others, which nobody has joined or put away.
fn with_others<'a>(events: &'a [Event], now: &str) -> Option<&'a Event> {
    let from = minutes(now) - LATE;
    let waits = |event: &&Event| is_appointment(event) && event.others && !event.over && minutes(&event.start) > from;
    events.iter().filter(waits).min_by(|a, b| a.start.cmp(&b.start))
}

/// The door has been pressed: into the meeting, where there is a link, else the day is shown beside the mascot.
#[tauri::command(async)]
pub fn buddy_door(app: AppHandle) {
    let now = super::now();
    let next = with_others(&calendars::around_now(&now), &now).cloned();
    let Some(next) = next.filter(|next| minutes(&next.start) <= minutes(&now) + SOON) else { return };
    if !calendars::event_join(app.clone(), next.id) {
        talk::open(&app, talk::Wish { how: "today".into(), ..talk::Wish::default() });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: &str = "2027-01-04 10:00";

    fn note(date: &str, time: Option<&str>, done: bool) -> Item {
        Item {
            id: "a".into(),
            text: "x".into(),
            date: date.into(),
            time: time.map(Into::into),
            done,
            ..Item::default()
        }
    }

    fn event(start: &str, end: &str) -> Event {
        Event {
            id: start.into(),
            start: format!("2027-01-04 {start}"),
            end: format!("2027-01-04 {end}"),
            others: true,
            ..Event::default()
        }
    }

    #[test]
    fn it_is_as_full_as_what_is_still_to_come() {
        let notes = [
            note("2027-01-04", None, false),
            note("2027-01-04", Some("18:00"), false),
            note("2027-01-04", Some("09:00"), false),
            note("2027-01-04", Some("18:00"), true),
            note("2027-01-05", None, false),
            note("2027-01-03", None, false),
        ];
        assert_eq!(left(&notes, &[], NOW), 2, "one for some time today, and one for the evening");
        let events =
            [event("09:30", "10:30"), event("09:00", "10:00"), event("11:00", "11:30"), event("10:00", "10:00")];
        assert_eq!(left(&[], &events, NOW), 2, "the one that is on, and the one to come");
        assert_eq!(left(&[], &events, "2027-01-04 11:30"), 0, "nothing is left");
    }

    #[test]
    fn a_holiday_and_what_takes_no_time_weigh_nothing() {
        let holiday = Event { all_day: true, end: "2027-01-05 00:00".into(), ..event("00:00", "00:00") };
        let free = Event { free: true, ..event("11:00", "12:00") };
        let tomorrow = Event { start: "2027-01-05 00:30".into(), end: "2027-01-05 01:00".into(), ..event("", "") };
        assert_eq!(left(&[], &[holiday.clone(), free.clone(), tomorrow.clone()], NOW), 0);
        assert!(with_others(&[holiday, free], NOW).is_none());
        // Just after midnight somebody waits all the same.
        assert_eq!(with_others(std::slice::from_ref(&tomorrow), "2027-01-04 23:55"), Some(&tomorrow));
    }

    #[test]
    fn it_waits_for_the_next_one_with_others_that_nobody_has_gone_to() {
        let alone = Event { others: false, ..event("10:05", "10:30") };
        let gone = Event { over: true, ..event("10:10", "10:30") };
        let [soon, later] = [event("10:15", "10:45"), event("14:00", "15:00")];
        let all = [later.clone(), alone, gone, soon.clone()];
        assert_eq!(with_others(&all, NOW), Some(&soon));
        assert_eq!(with_others(&all, "2027-01-04 10:17"), Some(&soon), "who is a little late is still let in");
        assert_eq!(with_others(&all, "2027-01-04 10:18"), Some(&later));
    }

    #[test]
    fn the_page_is_told_numbers_and_a_moment() {
        let day = Day { left: 3, next: Some(1_798_000_000_000), quiet: false };
        assert_eq!(serde_json::to_string(&day).unwrap(), r#"{"left":3,"next":1798000000000,"quiet":false}"#);
    }
}
