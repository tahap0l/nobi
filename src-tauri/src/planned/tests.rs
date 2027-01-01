//! With a pretend clock: a night, a weekend, a laptop that slept, summer time, another time zone.

use jiff::tz::TimeZone;
use serde_json::json;

use super::clock::Clock;
use super::list::*;
use crate::launch::{files::Later, Wish};

const MINUTE: u64 = 60_000;
const HOUR: u64 = 60 * MINUTE;

/// So late it is by the clock on the wall of a place.
fn at(zone: &str, moment: &str) -> Clock {
    let clock = Clock { now: 0, zone: TimeZone::get(zone).unwrap() };
    Clock { now: clock.moment(&moment[..10], &moment[11..]).unwrap(), ..clock }
}

fn istanbul(moment: &str) -> Clock {
    at("Europe/Istanbul", moment)
}

fn after(clock: &Clock, ms: u64) -> Clock {
    Clock { now: clock.now + ms, ..clock.clone() }
}

fn wish() -> Wish {
    Wish { folder: "/w/shop".into(), prompt: "fix the login test".into(), agent: "codex".into(), ..Wish::default() }
}

fn asked(when: When) -> Asked {
    Asked { id: None, name: String::new(), wish: wish(), when, awake: false }
}

/// Planned at `clock`, with the days worked out.
fn planned(when: When, clock: &Clock) -> Vec<Planned> {
    let mut all = Vec::new();
    put(&mut all, asked(when), None, clock).unwrap();
    all
}

fn again(rule: &str, time: &str) -> When {
    When::Again { time: time.into(), rule: serde_json::from_str(rule).unwrap(), day: String::new() }
}

const DAILY: &str = r#"{"every": "day", "since": "2026-01-01"}"#;
const WORKDAYS: &str = r#"{"every": "week", "on": [1, 2, 3, 4, 5], "since": "2026-01-01"}"#;

fn due(all: &mut [Planned], clock: &Clock) -> Due {
    look(all, clock, |_| None, |_| true)
}

/// It is started, as the thread does it.
fn starts(all: &mut Vec<Planned>, clock: &Clock) -> bool {
    let run = Run { at: clock.now, session: None, folder: "/w/shop".into(), tree: None };
    all[0].begin(clock.now, false);
    let stays = all[0].began(run);
    if !stays {
        all.remove(0);
    }
    stays
}

/// When it has started, with a look every 25 seconds from `from` on for so many hours, and each run over within minutes.
fn kept_up(all: &mut Vec<Planned>, from: &Clock, hours: u64) -> Vec<String> {
    let mut began = Vec::new();
    for step in 0..hours * 144 {
        let clock = after(from, step * 25_000);
        if !due(all, &clock).starts.is_empty() {
            let now = jiff::Timestamp::from_millisecond(clock.now as i64).unwrap();
            began.push(clock.zone.to_datetime(now).strftime("%a %d %H:%M").to_string());
            if !starts(all, &clock) {
                break;
            }
            assert!(all[0].over(clock.now, "verified", false));
        }
    }
    began
}

#[test]
fn it_starts_at_its_time_and_once() {
    let evening = istanbul("2026-12-30 23:10");
    let three = istanbul("2026-12-31 03:00").now;
    let mut all = planned(When::Time { at: three }, &evening);
    assert_eq!(due(&mut all, &evening), Due { next: Some(three), ..Due::default() });
    assert!(due(&mut all, &Clock { now: three - 1, ..evening.clone() }).starts.is_empty());
    let now = Clock { now: three, ..evening.clone() };
    assert_eq!(due(&mut all, &now).starts, [1]);
    assert_eq!(due(&mut all, &after(&now, 20_000)).starts, [1], "somebody types: it is due until it begins");
    all[0].begin(three + 20_000, false);
    assert!(due(&mut all, &after(&now, 30_000)).starts.is_empty(), "it is on its way, and nobody starts it twice");
    assert!(!all[0].began(Run { at: three, session: None, folder: String::new(), tree: None }), "that was all of it");
}

#[test]
fn what_was_slept_through_starts_within_the_hour_and_asks_after_it() {
    let evening = istanbul("2026-12-30 23:10");
    let three = istanbul("2026-12-31 03:00");
    let plan = || planned(When::Time { at: three.now }, &evening);
    let mut all = plan();
    assert_eq!(due(&mut all, &after(&three, HOUR)).starts, [1], "the lid was opened at four");
    let mut all = plan();
    let found = due(&mut all, &after(&three, HOUR + 1));
    assert_eq!((found.asks, found.starts, found.next), (vec![1], vec![], None));
    assert_eq!(all[0].asks, Some(Why::Missed { at: three.now }));
    let days = due(&mut all, &after(&three, 50 * HOUR));
    assert_eq!(days, Due::default(), "it asks once, and waits for the answer for as long as that takes");
    // Another time for it, and all is well.
    let tomorrow = When::Time { at: three.now + 24 * HOUR };
    put(&mut all, Asked { id: Some(1), ..asked(tomorrow) }, None, &after(&three, 9 * HOUR)).unwrap();
    assert_eq!(due(&mut all, &after(&three, 24 * HOUR)).starts, [1]);
}

#[test]
fn a_clock_that_is_put_right_is_believed() {
    let noon = istanbul("2026-12-30 12:00");
    let mut all = planned(When::Time { at: noon.now + 2 * HOUR }, &noon);
    assert_eq!(due(&mut all, &after(&noon, 2 * HOUR)).starts, [1], "it was two hours slow");
    let mut all = planned(again(DAILY, "13:00"), &noon);
    assert!(starts(&mut all, &after(&noon, HOUR)));
    let back = due(&mut all, &after(&noon, HOUR / 2));
    assert!(back.starts.is_empty(), "put back over its time, it has had its turn that day all the same");
    assert_eq!(all[0].next(&noon), Some(noon.now + 25 * HOUR));
}

#[test]
fn every_weekday_at_nine_is_five_times_a_week() {
    // 1 January 2027 is a Friday.
    let from = istanbul("2026-12-30 10:00");
    let mut all = planned(again(WORKDAYS, "09:00"), &from);
    let began = kept_up(&mut all, &from, 7 * 24);
    assert_eq!(began, ["Thu 31 09:00", "Fri 01 09:00", "Mon 04 09:00", "Tue 05 09:00", "Wed 06 09:00"]);
    // At midnight the day is the new one.
    let mut all = planned(again(DAILY, "00:00"), &istanbul("2026-12-31 23:59"));
    assert_eq!(kept_up(&mut all, &istanbul("2026-12-31 23:59"), 25), ["Fri 01 00:00", "Sat 02 00:00"]);
    // Planned in the very minute, it is for tomorrow.
    let now = istanbul("2026-12-30 09:00");
    assert_eq!(planned(again(DAILY, "09:00"), &now)[0].next(&now), Some(now.now + 24 * HOUR));
}

#[test]
fn of_a_week_in_a_drawer_the_last_day_counts() {
    let monday = istanbul("2026-12-07 08:00");
    let mut all = planned(again(WORKDAYS, "09:00"), &monday);
    let found = due(&mut all, &istanbul("2026-12-17 09:40"));
    assert_eq!((found.starts, found.asks), (vec![1], vec![]), "of eight of them the one of today, and only that");
    starts(&mut all, &istanbul("2026-12-17 09:40"));
    assert_eq!(all[0].next(&monday), Some(istanbul("2026-12-18 09:00").now));
    let mut all = planned(again(WORKDAYS, "09:00"), &monday);
    let found = due(&mut all, &istanbul("2026-12-20 20:00"));
    assert_eq!((found.starts, found.asks), (vec![], vec![1]));
    assert_eq!(all[0].asks, Some(Why::Missed { at: istanbul("2026-12-18 09:00").now }), "Friday's, on a Sunday");
    assert_eq!(due(&mut all, &istanbul("2026-12-21 09:00")).starts, [1], "and on Monday it goes on by itself");
    all[0].begin(0, false);
    assert_eq!(all[0].asks, None);
}

#[test]
fn summer_time_neither_doubles_a_run_nor_swallows_one() {
    // New York leaves out 02:00 to 03:00 on 8 March 2026, and has 01:00 to 02:00 twice on 1 November.
    let new_york = |moment| at("America/New_York", moment);
    let mut all = planned(again(DAILY, "02:30"), &new_york("2026-03-06 12:00"));
    let began = kept_up(&mut all, &new_york("2026-03-06 12:00"), 72);
    assert_eq!(began, ["Sat 07 02:30", "Sun 08 03:30", "Mon 09 02:30"]);
    let mut all = planned(again(DAILY, "01:30"), &new_york("2026-10-31 12:00"));
    let began = kept_up(&mut all, &new_york("2026-10-31 12:00"), 48);
    assert_eq!(began, ["Sun 01 01:30", "Mon 02 01:30"]);
    // "In an hour", said in the first of the two hours, is in an hour and not at once.
    let first = new_york("2026-11-01 01:30");
    let mut all = planned(When::Time { at: first.now + HOUR }, &first);
    assert!(due(&mut all, &after(&first, 59 * MINUTE)).starts.is_empty());
    assert_eq!(due(&mut all, &after(&first, HOUR)).starts, [1]);
    // How late it is goes by what has passed, and not by what the wall says: at 03:10 that is ten minutes here.
    let mut all = planned(again(DAILY, "01:59"), &new_york("2026-03-07 12:00"));
    assert_eq!(due(&mut all, &new_york("2026-03-08 03:10")).starts, [1]);
}

#[test]
fn nine_is_nine_wherever_the_computer_is() {
    let home = istanbul("2026-12-07 10:00");
    let mut all = planned(again(DAILY, "09:00"), &home);
    let london = at("Europe/London", "2026-12-08 08:59");
    assert!(due(&mut all, &london).starts.is_empty());
    assert_eq!(due(&mut all, &after(&london, MINUTE)).starts, [1]);
    // What was set for one moment is at that moment, whatever the wall there shows.
    let mut all = planned(When::Time { at: home.now + HOUR }, &home);
    assert_eq!(due(&mut all, &at("Europe/London", "2026-12-07 08:00")).starts, [1]);
}

#[test]
fn a_run_that_is_still_on_is_not_joined_by_a_second_one() {
    let clock = istanbul("2026-12-07 08:00");
    let mut all = planned(again(DAILY, "09:00"), &clock);
    let nine = istanbul("2026-12-07 09:00");
    starts(&mut all, &nine);
    assert!(all[0].heard(nine.now, "s1") && !all[0].heard(nine.now, "s2"), "the first one heard of is it");
    let next = look(&mut all, &after(&nine, 24 * HOUR), |run| Some(run.session.as_deref() == Some("s1")), |_| true);
    assert!(next.starts.is_empty() && next.asks.is_empty() && next.changed);
    assert_eq!(all[0].next(&nine), Some(nine.now + 48 * HOUR), "that day is passed over");
    // Its agent is gone, and nobody said how it ended: the next day is for a new one.
    assert_eq!(due(&mut all, &after(&nine, 48 * HOUR)).starts, [1]);
}

#[test]
fn three_runs_that_fail_in_a_row_pause_it() {
    let clock = istanbul("2026-12-07 08:00");
    let mut all = planned(again(DAILY, "09:00"), &clock);
    let run = |all: &mut Vec<Planned>, day: u64, seal: &str| {
        let now = istanbul("2026-12-07 09:00").now + day * 24 * HOUR;
        let clock = Clock { now, ..clock.clone() };
        assert_eq!(due(all, &clock).starts, [1], "day {day}");
        starts(all, &clock);
        assert!(all[0].over(now, seal, seal == "failed"));
        now
    };
    run(&mut all, 0, "failed");
    run(&mut all, 1, "failed");
    run(&mut all, 2, "asks");
    assert_eq!((all[0].failed, all[0].paused), (0, false), "one that came to something begins the count anew");
    run(&mut all, 3, "failed");
    // It couldn't even begin: that is one of them.
    all[0].begin(1, false);
    all[0].stuck(1, "Codex wasn't found on this computer.".into());
    assert_eq!((all[0].failed, all[0].paused), (2, false));
    let last = run(&mut all, 5, "failed");
    assert_eq!((all[0].paused, &all[0].asks), (true, &Some(Why::Failed)));
    assert!(all[0].over(last, "failed", true), "told again, it is the same run");
    assert_eq!(all[0].failed, 3);
    assert_eq!(due(&mut all, &after(&clock, 240 * HOUR)), Due::default());
    // On again, it begins with a day that is still to come.
    let now = istanbul("2026-12-17 10:00");
    all[0].rest(false, &now);
    assert_eq!((all[0].failed, &all[0].asks), (0, &None));
    assert_eq!(all[0].next(&now), Some(istanbul("2026-12-18 09:00").now));
}

#[test]
fn a_look_at_red_tests_has_not_failed_however_often_they_are_red() {
    let clock = istanbul("2026-12-07 08:00");
    let mut all = planned(again(DAILY, "09:00"), &clock);
    for day in 0..5 {
        let clock = Clock { now: istanbul("2026-12-07 09:00").now + day * 24 * HOUR, ..clock.clone() };
        starts(&mut all, &clock);
        assert!(all[0].over(clock.now, "failed", false));
    }
    assert_eq!((all[0].failed, all[0].paused), (0, false));
    assert_eq!(all[0].last.as_ref().map(|last| last.seal.as_str()), Some("failed"), "its seal says what it found");
}

#[test]
fn what_is_looked_at_later_is_the_same_run() {
    let clock = istanbul("2026-12-07 08:00");
    let mut all = planned(again(DAILY, "09:00"), &clock);
    let nine = istanbul("2026-12-07 09:00");
    starts(&mut all, &nine);
    assert!(all[0].over(nine.now, "untested", false) && all[0].over(nine.now, "verified", false));
    assert_eq!(all[0].last.as_ref().map(|last| last.seal.as_str()), Some("verified"));
    assert!(!all[0].over(nine.now - 1, "failed", true), "of another one nobody knows");
    assert!(!all[0].heard(nine.now, "s1"));
}

#[test]
fn a_run_nobody_hears_of_has_failed_and_where_nobody_listens_it_has_just_been() {
    for (hears, seal, failed) in [(true, "failed", 1), (false, "", 0)] {
        let clock = istanbul("2026-12-07 08:00");
        let mut all = planned(again(DAILY, "09:00"), &clock);
        let nine = istanbul("2026-12-07 09:00");
        starts(&mut all, &nine);
        assert_eq!(look(&mut all, &nine, |_| Some(true), |_| hears).next, Some(nine.now + COMES));
        assert!(look(&mut all, &after(&nine, COMES), |_| Some(true), |_| hears).changed);
        assert_eq!((all[0].run.is_none(), all[0].failed), (true, failed));
        assert_eq!(all[0].last.as_ref().unwrap().seal, seal);
    }
}

#[test]
fn the_limit_has_a_moment_to_be_over_in() {
    let noon = istanbul("2026-12-30 12:00");
    let mut all = planned(When::Limit { at: noon.now + 2 * HOUR }, &noon);
    assert!(due(&mut all, &after(&noon, 2 * HOUR)).starts.is_empty());
    assert_eq!(due(&mut all, &after(&noon, 2 * HOUR + MINUTE)).starts, [1]);
}

#[test]
fn a_run_whose_terminal_was_closed_is_over_and_nobody_knows_how() {
    let nine = istanbul("2026-12-07 09:00");
    let mut all = planned(again(DAILY, "09:00"), &istanbul("2026-12-07 08:00"));
    starts(&mut all, &nine);
    assert!(all[0].heard(nine.now, "s1"));
    let ten = after(&nine, HOUR);
    assert!(!look(&mut all, &ten, |_| None, |_| true).changed, "Nobi has only just come back");
    assert!(all[0].run.is_some());
    assert!(look(&mut all, &ten, |_| Some(false), |_| true).changed);
    assert_eq!((all[0].run.as_ref(), all[0].failed), (None, 0));
    assert_eq!(all[0].last.as_ref().map(|last| (last.at, last.seal.as_str())), Some((nine.now, "")));
    // It was heard of after all.
    assert!(all[0].over(nine.now, "verified", false));
    assert_eq!(all[0].last.as_ref().map(|last| last.seal.as_str()), Some("verified"));
}

#[test]
fn one_that_waits_for_a_session_waits_for_its_word() {
    let noon = istanbul("2026-12-30 12:00");
    let mut all = planned(When::After { session: "s1".into(), name: "shop-web".into() }, &noon);
    assert_eq!(due(&mut all, &after(&noon, 90 * HOUR)), Due::default());
}

#[test]
fn ten_of_each_kind_and_no_more() {
    let noon = istanbul("2026-12-30 12:00");
    let mut all = Vec::new();
    for n in 1..=10 {
        assert_eq!(put(&mut all, asked(When::Time { at: noon.now + n * HOUR }), None, &noon), Ok(n as u32));
    }
    let one_more = asked(When::Time { at: noon.now + HOUR });
    assert_eq!(put(&mut all, one_more.clone(), None, &noon), Err(FULL));
    assert_eq!(put(&mut all, asked(again(DAILY, "09:00")), None, &noon), Ok(11));
    // One of the ten can still be changed, but not into an eleventh.
    assert_eq!(put(&mut all, Asked { id: Some(3), ..one_more.clone() }, None, &noon), Ok(3));
    assert_eq!(put(&mut all, Asked { id: Some(11), ..one_more.clone() }, None, &noon), Err(FULL));
    assert_eq!(put(&mut all, Asked { id: Some(99), ..one_more }, None, &noon), Err(FULL));
    all.truncate(4);
    assert_eq!(
        put(&mut all, Asked { id: Some(99), ..asked(When::Time { at: noon.now + HOUR }) }, None, &noon),
        Err(GONE)
    );
}

#[test]
fn only_what_is_still_to_come_can_be_planned() {
    let noon = istanbul("2026-12-30 12:00");
    let tried = |when: When| put(&mut Vec::new(), asked(when), None, &noon);
    assert_eq!(tried(When::Time { at: noon.now }), Err(PAST));
    assert_eq!(tried(When::Time { at: noon.now + 400 * 24 * HOUR }), Err(PAST));
    assert_eq!(tried(When::Limit { at: 0 }), Err(PAST));
    assert_eq!(tried(again(DAILY, "25:00")), Err(PAST));
    assert_eq!(tried(When::After { session: String::new(), name: String::new() }), Err(PAST));
    assert!(tried(When::Time { at: noon.now + 1 }).is_ok());
}

#[test]
fn a_changed_one_keeps_what_came_of_it() {
    let clock = istanbul("2026-12-07 08:00");
    let mut all = planned(again(DAILY, "09:00"), &clock);
    let nine = istanbul("2026-12-07 09:00");
    starts(&mut all, &nine);
    all[0].over(nine.now, "verified", false);
    let eight = Asked { id: Some(1), name: " The  night's\n CI ".into(), ..asked(again(WORKDAYS, "08:00")) };
    put(&mut all, eight, None, &nine).unwrap();
    assert_eq!((all.len(), all[0].name.as_str()), (1, "The night's CI"));
    assert_eq!(all[0].last.as_ref().map(|last| last.at), Some(nine.now));
    assert_eq!(all[0].next(&nine), Some(istanbul("2026-12-08 08:00").now));
}

#[test]
fn what_goes_along_stays_until_somebody_changes_it() {
    let clock = istanbul("2026-12-07 08:00");
    let file = |name: &str| serde_json::from_value::<Later>(json!({ "path": format!("/w/{name}") })).unwrap();
    let silent = Asked { wish: Wish { prompt: " \n".into(), ..wish() }, ..asked(When::Time { at: clock.now + HOUR }) };
    let mut all = Vec::new();
    assert_eq!(put(&mut all, silent.clone(), Some(Vec::new()), &clock), Err(EMPTY));
    assert_eq!(put(&mut all, silent.clone(), Some(vec![file("login.png")]), &clock), Ok(1), "a picture says enough");
    // Another time, chosen on its row.
    let same = Asked { id: Some(1), when: When::Time { at: clock.now + 2 * HOUR }, ..silent };
    assert_eq!(put(&mut all, same.clone(), None, &clock), Ok(1));
    assert_eq!(all[0].files, [file("login.png")]);
    // In the launcher, where it was taken away.
    assert_eq!(put(&mut all, same.clone(), Some(Vec::new()), &clock), Err(EMPTY));
    assert_eq!(put(&mut all, Asked { wish: wish(), ..same }, Some(vec![file("cart.png")]), &clock), Ok(1));
    assert_eq!(all[0].files, [file("cart.png")]);
}

#[test]
fn a_file_gives_back_what_it_can_and_starts_nothing_twice() {
    let clock = istanbul("2026-12-07 08:00");
    let mut all = planned(again(DAILY, "09:00"), &clock);
    put(&mut all, asked(When::Time { at: clock.now + HOUR }), None, &clock).unwrap();
    let whole = serde_json::to_vec(&all).unwrap();
    assert_eq!(read(&whole), all);
    // Cut off as it was about to begin.
    all[1].begin(clock.now + HOUR, false);
    let after = read(&serde_json::to_vec(&all).unwrap());
    assert_eq!(after[1].asks, Some(Why::Missed { at: clock.now + HOUR }));
    assert_eq!((after[1].begins, after[1].next(&clock)), (None, None));
    // By hand, or by another version.
    let mut list: Vec<serde_json::Value> = serde_json::from_slice(&whole).unwrap();
    list.insert(0, json!({ "id": 7, "when": { "on": "fullMoon" } }));
    list.push(json!("nonsense"));
    list.push(list[1].clone());
    let mut wrong = list[1].clone();
    (wrong["id"], wrong["when"]["day"]) = (json!(12), json!("2026-02-30"));
    list.push(wrong);
    assert_eq!(read(&serde_json::to_vec(&list).unwrap()).iter().map(|one| one.id).collect::<Vec<_>>(), [1, 2]);
    assert!(read(b"{ not a list").is_empty() && read(b"").is_empty());
}
