//! The reminder of a note whose time has come, or of an event that is about to begin: the island stirs, the
//! mascot says it, and a notification reaches who is away from both. Each is given once; that it stays in sight
//! until it is answered is the pages' part (`moments::waits`).

use std::collections::HashSet;

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tauri_plugin_notification::{Action, ActionPerformed, ActionType, NotificationExt};

use super::calendars::{self, Event};
use super::moments::{rings, waits};
use super::repeat::day_number;
use super::Item;
use crate::i18n::{count, pick};

/// What can remind: a note, or an event of another calendar.
pub trait Rings {
    fn id(&self) -> &str;
    /// The moment it reminds at.
    fn rings(&self) -> Option<String>;
    /// It has reminded, and nobody has answered yet.
    fn waits(&self, now: &str) -> bool;
}

impl Rings for Item {
    fn id(&self) -> &str {
        &self.id
    }
    fn rings(&self) -> Option<String> {
        rings(self)
    }
    fn waits(&self, now: &str) -> bool {
        waits(self, now)
    }
}

/// Which reminders are due, minute by minute. Each is given once: a minute the
/// clock passes twice (the hour repeated when daylight saving time ends, or a
/// clock set back) does not remind again.
pub struct Reminders {
    /// The last minute looked at, "YYYY-MM-DD HH:MM" (local).
    last: String,
    /// Reminders given since yesterday: (id, "YYYY-MM-DD HH:MM").
    given: HashSet<(String, String)>,
}

impl Reminders {
    pub fn new(now: &str) -> Reminders {
        Reminders { last: now.to_string(), given: HashSet::new() }
    }

    /// None while it is still the minute last looked at; else whether it is another day.
    pub fn turns(&self, now: &str) -> Option<bool> {
        (now != self.last).then(|| now[..10] != self.last[..10])
    }

    /// What to remind of at minute `now`, each once. Notes: those due since the
    /// minute last looked at, that one included (an item added during its own
    /// minute is not missed). A clock that jumps ahead reminds of what it
    /// skipped, like the hour lost when daylight saving time starts, or a
    /// computer that slept: of today, for what is older is left from before.
    /// Events: all that are about to begin, or have just begun. One that somebody
    /// put into the calendar at the last moment is no less a meeting.
    pub fn step<'a>(&mut self, notes: &'a [Item], events: &'a [Event], now: &str) -> (Vec<&'a Item>, Vec<&'a Event>) {
        if now == self.last {
            return (Vec::new(), Vec::new());
        }
        let from = std::mem::replace(&mut self.last, now.to_string());
        let due = (self.fresh(notes, &from, now), self.fresh(events, "", now));
        let yesterday = day_number(now) - 1;
        self.given.retain(|(_, at)| day_number(at) >= yesterday);
        due
    }

    /// What was about to begin when Nobi started stands on the island, without a sound.
    pub fn pass_over(&mut self, events: &[Event], now: &str) {
        self.fresh(events, "", now);
    }

    fn fresh<'a, T: Rings>(&mut self, all: &'a [T], from: &str, now: &str) -> Vec<&'a T> {
        let mut due = Vec::new();
        for one in all.iter().filter(|one| one.waits(now)) {
            let Some(at) = one.rings().filter(|at| at.as_str() >= from) else { continue };
            if self.given.insert((one.id().to_string(), at)) {
                due.push(one);
            }
        }
        due
    }
}

/// So many at once get a notification each; more share one.
const ONE_EACH: usize = 3;
/// What a reminder's notification carries: the note, or the event, it is about.
const NOTE: &str = "note";
const EVENT: &str = "event";

pub fn remind(app: &AppHandle, notes: &[&Item], events: &[&Event]) {
    // What is about to begin comes first.
    let due: Vec<Value> = events.iter().map(|e| json!(e)).chain(notes.iter().map(|n| json!(n))).collect();
    if due.is_empty() {
        return;
    }
    // The owl's reaction is the island's own, quiet or not (it checks for itself).
    let _ = app.emit("agenda-due", &due);
    let s = crate::current(app);
    if crate::quiet::reason(&s).is_some() {
        return;
    }
    // Who keeps no mascot on the desktop has the pill, which holds it until it is answered.
    if s.buddy && !crate::presence::is_away_now(&s) {
        crate::talk::say(app, "note", &json!(due).to_string());
    }
    // Like the focus timer's: off with the notifications switch. An open island
    // doesn't stand in for it: it may be on another screen.
    if !crate::notification_wanted(&s, "agenda", false, false) {
        return;
    }
    if due.len() > ONE_EACH {
        let title = count(due.len() as u64, "{n} reminder", "{n} reminders", "{n} hatırlatma");
        let titles = events.iter().map(|e| e.title.as_str()).chain(notes.iter().map(|n| n.text.as_str()));
        notify(app, &title, &titles.collect::<Vec<_>>().join(", "), None, &[]);
        return;
    }
    // In the language of now. The first button does no harm: some systems press it for whoever only opens the list.
    let answers = [("10", pick("In 10 min", "10 dk sonra")), ("done", pick("Done", "Yapıldı"))];
    let join = [("join", pick("Join", "Katıl"))];
    for event in events {
        let title = format!("{} · {}", calendars::name_of(&event.calendar), event.start.get(11..).unwrap_or_default());
        let buttons = if event.meet.is_some() { &join[..] } else { &[] };
        notify(app, &title, &event.title, Some((EVENT, &event.id)), buttons);
    }
    for note in notes {
        let name = pick("Agenda", "Ajanda");
        let title = note.time.as_deref().map_or_else(|| name.to_string(), |time| format!("{name} · {time}"));
        notify(app, &title, &note.text, Some((NOTE, &note.id)), &answers);
    }
}

fn notify(app: &AppHandle, title: &str, text: &str, about: Option<(&str, &str)>, buttons: &[(&str, &str)]) {
    let body: String = crate::redact::redact(text).chars().take(240).collect();
    // Shown as written where the notification server reads markup: "R&D" stays "R&D".
    #[cfg(target_os = "linux")]
    let body = if crate::sys::notifications_read_markup() { crate::sys::escape_markup(&body) } else { body };
    let shown = app.notification();
    let mut notification = shown.builder().title(title).body(body);
    if let Some((what, id)) = about {
        notification = notification.id(number_of(id)).extra(what, id);
        if !buttons.is_empty() {
            let buttons = buttons.iter().map(|(act, name)| Action::builder(*act, *name).build()).collect();
            let _ = shown.register_action_types(vec![ActionType::builder(what).actions(buttons).build()]);
            notification = notification.action_type_id(what);
        }
    }
    if let Err(err) = notification.show() {
        crate::log::line(format!("agenda: a reminder's notification failed: {err}"));
    }
}

/// Hears what is pressed on a reminder's notification. Not on macOS: there the library keeps asking, twice a
/// second and on the main thread, whether each notification of Nobi still lies in the notification centre, for
/// as long as it does. The notification comes without buttons then, and the mascot and the pill have them.
pub fn listen(app: &AppHandle) {
    if cfg!(target_os = "macos") {
        return;
    }
    let app_ = app.clone();
    let _ = app.notification().on_action(move |pressed| match meant(pressed) {
        Some(Press::Look) => crate::open_island(&app_),
        Some(Press::Join(event)) => {
            calendars::event_join(app_.clone(), event.into());
        }
        Some(Press::Answer(note, answer)) => {
            if let Err(err) = super::agenda_answer(app_.clone(), note.into(), answer.into()) {
                crate::log::line(format!("agenda: a button on a reminder did nothing: {err}"));
            }
        }
        None => {}
    });
}

#[derive(Debug, PartialEq)]
enum Press<'a> {
    /// On the notification itself.
    Look,
    Answer(&'a str, &'a str),
    Join(&'a str),
}

/// What was pressed, and of which note or event. Presses on every notification of Nobi come here, and only a
/// reminder's says what it is about: nothing else, and above all no request, is answered by a notification.
fn meant(pressed: &ActionPerformed) -> Option<Press<'_>> {
    let extra = pressed.notification()?.extra();
    let id = |what: &str| extra.get(what).and_then(Value::as_str);
    match (id(NOTE), id(EVENT), pressed.action_id()) {
        (None, None, _) => None,
        (_, _, "tap") => Some(Press::Look),
        (Some(note), _, answer @ ("10" | "done")) => Some(Press::Answer(note, answer)),
        (_, Some(event), "join") => Some(Press::Join(event)),
        _ => None,
    }
}

/// It was answered: its notification has nothing to ask any more, where the system lets it be taken away.
pub fn take_away(app: &AppHandle, id: &str) {
    let _ = app.notification().remove_active(vec![number_of(id)]);
}

/// Notifications go by number.
fn number_of(id: &str) -> i32 {
    id.bytes().fold(7_i32, |n, byte| n.wrapping_mul(31).wrapping_add(i32::from(byte)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(id: &str, date: &str, time: Option<&str>, done: bool) -> Item {
        Item {
            id: id.into(),
            text: format!("item {id}"),
            date: date.into(),
            time: time.map(Into::into),
            done,
            ..Item::default()
        }
    }

    fn reminded<'a>(r: &mut Reminders, items: &'a [Item], now: &str) -> Vec<&'a str> {
        r.step(items, &[], now).0.into_iter().map(|i| i.id.as_str()).collect()
    }

    #[test]
    fn reminders_fire_once_in_their_minute() {
        let items = vec![
            item("a", "2026-11-15", Some("09:00"), false),
            item("b", "2026-11-15", Some("09:01"), true),
            item("c", "2026-11-15", None, false),
            item("d", "2026-11-15", Some("09:02"), false),
        ];
        let mut r = Reminders::new("2026-11-15 08:59");
        assert!(reminded(&mut r, &items, "2026-11-15 08:59").is_empty());
        assert_eq!(reminded(&mut r, &items, "2026-11-15 09:00"), ["a"]);
        assert!(reminded(&mut r, &items, "2026-11-15 09:00").is_empty());
        assert!(reminded(&mut r, &items, "2026-11-15 09:01").is_empty(), "a is not reminded again");
        assert_eq!(reminded(&mut r, &items, "2026-11-15 09:02"), ["d"]);
        assert!(reminded(&mut r, &items, "2026-11-15 09:03").is_empty());
    }

    #[test]
    fn the_hour_repeated_when_daylight_saving_time_ends_reminds_once() {
        // America/New_York, 2026-11-01: 01:00–01:59 comes twice (EDT, then EST).
        let items = vec![item("a", "2026-11-01", Some("01:30"), false), item("b", "2026-11-01", Some("02:00"), false)];
        let mut r = Reminders::new("2026-11-01 00:58");
        let mut fired = Vec::new();
        let first_pass = (59..60).map(|m| format!("00:{m:02}")).chain((0..60).map(|m| format!("01:{m:02}")));
        let second_pass = (0..60).map(|m| format!("01:{m:02}")).chain((0..3).map(|m| format!("02:{m:02}")));
        for clock in first_pass.chain(second_pass) {
            fired.extend(reminded(&mut r, &items, &format!("2026-11-01 {clock}")));
        }
        assert_eq!(fired, ["a", "b"]);
    }

    #[test]
    fn the_hour_skipped_when_daylight_saving_time_starts_still_reminds() {
        // 2026-03-08 in New York: 01:59 is followed by 03:00.
        let items = vec![item("a", "2026-03-08", Some("02:30"), false), item("b", "2026-03-08", Some("03:00"), false)];
        let mut r = Reminders::new("2026-03-08 01:59");
        assert_eq!(reminded(&mut r, &items, "2026-03-08 03:00"), ["a", "b"]);
        assert!(reminded(&mut r, &items, "2026-03-08 03:01").is_empty());
    }

    #[test]
    fn a_clock_set_back_does_not_repeat_reminders_but_new_ones_still_come() {
        let mut items = vec![item("a", "2026-11-15", Some("10:00"), false)];
        let mut r = Reminders::new("2026-11-15 09:59");
        assert_eq!(reminded(&mut r, &items, "2026-11-15 10:00"), ["a"]);
        assert!(reminded(&mut r, &items, "2026-11-15 10:01").is_empty());
        // The clock is set back ten minutes; an item is added for 09:55 meanwhile.
        assert!(reminded(&mut r, &items, "2026-11-15 09:51").is_empty());
        items.push(item("n", "2026-11-15", Some("09:55"), false));
        let mut fired = Vec::new();
        for m in 52..=59 {
            fired.extend(reminded(&mut r, &items, &format!("2026-11-15 09:{m}")));
        }
        fired.extend(reminded(&mut r, &items, "2026-11-15 10:00"));
        assert_eq!(fired, ["n"]);
    }

    #[test]
    fn an_item_added_during_its_minute_or_moved_later_is_reminded() {
        let mut items = vec![item("a", "2026-11-15", Some("14:00"), false)];
        let mut r = Reminders::new("2026-11-15 13:59");
        assert_eq!(reminded(&mut r, &items, "2026-11-15 14:00"), ["a"]);
        // Added at 14:00:40 for 14:00: the next look still finds it.
        items.push(item("late", "2026-11-15", Some("14:00"), false));
        assert_eq!(reminded(&mut r, &items, "2026-11-15 14:01"), ["late"]);
        // Moving "a" to a later time reminds again then.
        items[0].time = Some("14:05".into());
        let mut fired = Vec::new();
        for m in 2..=6 {
            fired.extend(reminded(&mut r, &items, &format!("2026-11-15 14:{m:02}")));
        }
        assert_eq!(fired, ["a"]);
    }

    #[test]
    fn one_put_off_comes_again_and_an_early_one_comes_early_once() {
        let mut items = vec![item("a", "2026-12-23", Some("15:00"), false)];
        items.push(Item { early: 10, ..item("early", "2026-12-23", Some("15:10"), false) });
        let mut r = Reminders::new("2026-12-23 14:59");
        assert_eq!(reminded(&mut r, &items, "2026-12-23 15:00"), ["a", "early"]);
        items[0].later = Some("2026-12-23 15:10".into());
        assert!(reminded(&mut r, &items, "2026-12-23 15:05").is_empty());
        assert_eq!(reminded(&mut r, &items, "2026-12-23 15:10"), ["a"], "and nothing more of the early one");
    }

    #[test]
    fn after_a_nap_it_reminds_of_today_and_leaves_yesterday_alone() {
        let items = [
            item("last night", "2026-12-22", Some("23:00"), false),
            item("this morning", "2026-12-23", Some("08:00"), false),
            Item { seen: Some("2026-12-23 08:15".into()), ..item("read", "2026-12-23", Some("08:15"), false) },
            item("later", "2026-12-23", Some("12:00"), false),
        ];
        let mut r = Reminders::new("2026-12-22 22:00");
        assert_eq!(reminded(&mut r, &items, "2026-12-23 08:30"), ["this morning"]);
    }

    #[test]
    fn what_came_due_while_nobi_was_closed_makes_no_sound() {
        let items = vec![item("a", "2026-12-23", Some("08:00"), false)];
        let mut r = Reminders::new("2026-12-23 08:30");
        assert!(reminded(&mut r, &items, "2026-12-23 08:31").is_empty());
        assert!(waits(&items[0], "2026-12-23 08:31"), "but it waits on the island");
    }

    #[test]
    fn a_daily_one_reminds_every_day_though_nobody_ticks_it() {
        let rule = serde_json::json!({ "every": "day", "since": "2026-12-20" });
        let vitamins =
            Item { repeat: serde_json::from_value(rule).unwrap(), ..item("a", "2026-12-20", Some("09:00"), false) };
        let mut r = Reminders::new("2026-12-20 08:59");
        let mut fired = 0;
        for day in 20..=23 {
            for clock in ["08:59", "09:00", "09:01", "18:00"] {
                let now = format!("2026-12-{day} {clock}");
                let items = [super::super::moments::rolled(vitamins.clone(), &now)];
                fired += reminded(&mut r, &items, &now).len();
            }
        }
        assert_eq!(fired, 4);
    }

    #[test]
    fn a_press_answers_a_reminder_and_nothing_else() {
        let pressed = |action: &str, extra: Value| -> ActionPerformed {
            let notification = json!({ "id": 1, "title": "Nobi", "extra": extra });
            serde_json::from_value(json!({ "actionId": action, "notification": notification })).unwrap()
        };
        let note = json!({ "note": "mf3k2a-8d1x0q" });
        assert_eq!(meant(&pressed("10", note.clone())), Some(Press::Answer("mf3k2a-8d1x0q", "10")));
        assert_eq!(meant(&pressed("tap", note.clone())), Some(Press::Look));
        assert_eq!(meant(&pressed("allow", note.clone())), None, "no button of ours");
        assert_eq!(meant(&pressed("join", note)), None);
        let event = json!({ "event": "00c0ffee" });
        assert_eq!(meant(&pressed("join", event.clone())), Some(Press::Join("00c0ffee")));
        assert_eq!(meant(&pressed("done", event)), None, "an event has no tick");
        assert_eq!(meant(&pressed("tap", json!({}))), None, "a request's notification");
        assert_eq!(meant(&pressed("done", json!({ "note": 7 }))), None);
    }

    #[test]
    fn a_meeting_reminds_once_however_late_it_was_heard_of() {
        let meeting = |id: &str, start: &str, end: &str| -> Event {
            Event { id: id.into(), start: start.into(), end: end.into(), early: Some(5), ..Event::default() }
        };
        let mut events = vec![meeting("first", "2026-12-23 15:00", "2026-12-23 16:00")];
        let mut r = Reminders::new("2026-12-23 14:57");
        r.pass_over(&events, "2026-12-23 14:57");
        let mut at = |events: &[Event], now: &str| -> Vec<String> {
            r.step(&[], events, now).1.into_iter().map(|e| e.id.clone()).collect()
        };
        assert!(at(&events, "2026-12-23 14:58").is_empty(), "it stood there when Nobi started");
        events.push(meeting("next", "2026-12-23 15:10", "2026-12-23 15:30"));
        assert!(at(&events, "2026-12-23 15:04").is_empty());
        assert_eq!(at(&events, "2026-12-23 15:05"), ["next"]);
        events.push(meeting("sudden", "2026-12-23 15:05", "2026-12-23 15:20"));
        assert_eq!(at(&events, "2026-12-23 15:06"), ["sudden"]);
        assert!(at(&events, "2026-12-23 15:07").is_empty());
    }

    #[test]
    fn what_was_given_is_forgotten_after_a_day() {
        let items = vec![item("a", "2026-11-15", Some("10:00"), false)];
        let mut r = Reminders::new("2026-11-15 09:59");
        assert_eq!(reminded(&mut r, &items, "2026-11-15 10:00"), ["a"]);
        assert_eq!(r.given.len(), 1);
        r.step(&items, &[], "2026-11-16 10:00");
        assert_eq!(r.given.len(), 1, "yesterday's is kept");
        r.step(&items, &[], "2026-11-17 10:00");
        assert!(r.given.is_empty());
    }
}
