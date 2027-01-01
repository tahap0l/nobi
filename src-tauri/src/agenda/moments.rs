//! When a note reminds, whether it still waits for an answer, and what an answer makes of it.
//!
//! A moment is "YYYY-MM-DD HH:MM" as the clock on the wall shows it, and sorts as text. The same rules
//! stand in `src/core/agenda-rules.ts`: `tests/fixtures/agenda-rings.json` and `agenda-answers.json`
//! hold both to them.

use super::repeat::{day_key, day_number};
use super::Item;

/// A moment in minutes since 1970, and back. Clock changes are nobody's business here.
pub fn minutes(moment: &str) -> i64 {
    let n = |a: usize, b: usize| moment.get(a..b).and_then(|s| s.parse::<i64>().ok()).unwrap_or(0);
    day_number(moment) * 1_440 + n(11, 13) * 60 + n(14, 16)
}

pub fn moment(minutes: i64) -> String {
    let of_day = minutes.rem_euclid(1_440);
    format!("{} {:02}:{:02}", day_key(minutes.div_euclid(1_440)), of_day / 60, of_day % 60)
}

pub fn day(moment: &str) -> &str {
    moment.get(..10).unwrap_or(moment)
}

/// When the thing itself is.
fn own(item: &Item) -> Option<String> {
    item.time.as_deref().map(|time| format!("{} {time}", item.date))
}

/// The moment it reminds at: the one it was put off to, or its own, less what it is to come early by.
pub fn rings(item: &Item) -> Option<String> {
    if item.done {
        return None;
    }
    let own = || own(item).map(|at| if item.early == 0 { at } else { moment(minutes(&at) - i64::from(item.early)) });
    item.later.clone().or_else(own)
}

/// It has reminded and nobody has answered: it stays in sight until somebody does, or its day is over. What is
/// older is "left from before". No other state is kept, so what came due while Nobi was closed waits as well.
pub fn waits(item: &Item, now: &str) -> bool {
    rings(item).is_some_and(|at| {
        at.as_str() <= now
            && item.seen.as_ref() != Some(&at)
            && (item.date.as_str() >= day(now) || day(&at) == day(now))
    })
}

/// A series nobody ticked goes on by itself to the last day it has fallen on: vitamins not taken for three days
/// are one row, today's. Not while it was put off to a moment still to come.
pub fn rolled(mut item: Item, now: &str) -> Item {
    if item.done || item.date.as_str() >= day(now) || item.later.as_deref().is_some_and(|at| at > now) {
        return item;
    }
    if let Some(latest) = item.repeat.as_ref().and_then(|rule| rule.last_until(day(now), &item.date)) {
        item = Item { date: latest, later: None, seen: None, ..item };
    }
    item
}

/// What the user makes of a note: on the card, in the mascot's bubble, or by a notification's button.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Answer {
    Done,
    /// The tick is taken back.
    Open,
    /// Read, and no more than that: it stays in its day, and off the pill.
    Seen,
    /// Remind again in so many minutes.
    In(i64),
    Tomorrow,
}

impl Answer {
    pub fn read(word: &str) -> Option<Answer> {
        Some(match word {
            "done" => Answer::Done,
            "open" => Answer::Open,
            "seen" => Answer::Seen,
            "tomorrow" => Answer::Tomorrow,
            minutes => Answer::In(minutes.parse().ok().filter(|m| (1..=1_440).contains(m))?),
        })
    }
}

/// The tick a series leaves on its day.
fn tick_of(item: &Item) -> Item {
    // An id has forty signs at most (`is_id`).
    let id: String = item.id.chars().take(29).collect();
    Item {
        id: format!("{id}-{}", item.date),
        done: true,
        repeat: None,
        early: 0,
        later: None,
        seen: None,
        of: Some(item.id.clone()),
        ..item.clone()
    }
}

/// The list once the note `id` has been answered; none when there is no such note.
pub fn answered(items: &[Item], id: &str, answer: Answer, now: &str) -> Option<Vec<Item>> {
    let mut next = items.to_vec();
    let at = next.iter().position(|i| i.id == id)?;
    let item = rolled(next[at].clone(), now);
    next[at] = match answer {
        Answer::Done if item.done => item,
        Answer::Done => {
            // One that comes again leaves a tick on its day and goes on to the first one after today.
            let onward = item.repeat.as_ref().and_then(|rule| rule.next_after(day(now).max(&item.date)));
            match onward {
                Some(date) => {
                    let tick = tick_of(&item);
                    next[at] = Item { date, later: None, seen: None, ..item };
                    next.retain(|i| i.id != tick.id);
                    next.push(tick);
                    return Some(next);
                }
                None => Item { done: true, later: None, seen: None, ..item },
            }
        }
        Answer::Open => {
            // The last tick of a series taken back: the series stands on that day again.
            let of = item.of.clone().filter(|of| !next.iter().any(|i| i.of.as_ref() == Some(of) && i.date > item.date));
            if let Some(series) = of.and_then(|of| next.iter_mut().find(|i| i.id == of && i.repeat.is_some())) {
                *series = read(Item { date: item.date.clone(), later: None, ..series.clone() }, now);
                next.retain(|i| i.id != id);
                return Some(next);
            }
            read(Item { done: false, ..item }, now)
        }
        Answer::Seen => Item { seen: rings(&item), ..item },
        Answer::In(n) => {
            let at = moment(minutes(now) + n);
            // Reminded early, it must not come after the thing itself.
            let own = own(&item).filter(|own| own.as_str() > now && *own < at);
            Item { later: Some(own.unwrap_or(at)), seen: None, ..item }
        }
        Answer::Tomorrow => {
            let tomorrow = day_key(day_number(now) + 1);
            if item.date.as_str() <= day(now) {
                Item { date: tomorrow, later: None, seen: None, ..item }
            } else {
                // It reminded days ahead: the thing stays where it is, and only the reminder comes again.
                let at = rings(&item).map(|at| format!("{tomorrow}{}", at.get(10..).unwrap_or_default()));
                let own = own(&item).filter(|own| Some(own) < at.as_ref());
                Item { later: own.or(at), seen: None, ..item }
            }
        }
    };
    Some(next)
}

/// What waits at `now`, read: before reminders stayed until they were answered, each had said its thing.
pub fn all_read(items: &[Item], now: &str) -> Vec<Item> {
    items.iter().map(|item| if waits(item, now) { read(item.clone(), now) } else { item.clone() }).collect()
}

/// As read already, if its moment has gone by: whoever puts a note there has it before their eyes.
fn read(item: Item, now: &str) -> Item {
    Item { seen: rings(&item).filter(|at| at.as_str() <= now), ..item }
}

/// The list with what earlier days left undone standing on today. A time that has gone by means nothing there,
/// but to a series: it needs it the next time.
pub fn carried(items: &[Item], now: &str) -> Vec<Item> {
    let carry = |item: &Item| {
        let item = rolled(item.clone(), now);
        if item.done || item.date.as_str() >= day(now) {
            return item;
        }
        let item = Item { date: day(now).into(), later: None, seen: None, ..item };
        let gone = own(&item).is_some_and(|at| at.as_str() < now);
        match (gone, item.repeat.is_some()) {
            (true, false) => Item { time: None, early: 0, ..item },
            (true, true) => read(item, now),
            _ => item,
        }
    };
    items.iter().map(carry).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::contract::fixture;

    fn item(case: &serde_json::Value) -> Item {
        serde_json::from_value(case.clone()).unwrap_or_else(|err| panic!("{err}: {case}"))
    }

    fn items(case: &serde_json::Value) -> Vec<Item> {
        case.as_array().unwrap().iter().map(item).collect()
    }

    /// In no order: the list is sorted where it is kept.
    fn sorted(mut items: Vec<Item>) -> Vec<Item> {
        items.sort_by(|a, b| a.id.cmp(&b.id));
        items
    }

    #[test]
    fn a_note_reminds_and_waits_as_the_page_says() {
        for case in fixture("agenda-rings.json") {
            let (item, why) = (item(&case["item"]), &case["why"]);
            assert_eq!(rings(&item).as_deref(), case["rings"].as_str(), "{why}");
            assert_eq!(waits(&item, case["now"].as_str().unwrap()), case["waits"].as_bool().unwrap(), "{why}");
        }
    }

    #[test]
    fn an_answer_does_what_the_page_does_with_it() {
        for case in fixture("agenda-answers.json") {
            let (now, why) = (case["now"].as_str().unwrap(), &case["why"]);
            let have = items(&case["items"]);
            let got = match case["answer"].as_str() {
                Some(word) => answered(&have, case["id"].as_str().unwrap(), Answer::read(word).unwrap(), now).unwrap(),
                None => carried(&have, now),
            };
            assert_eq!(sorted(got), sorted(items(&case["gives"])), "{why}");
        }
    }

    #[test]
    fn what_was_due_before_the_update_does_not_wait() {
        let at = |id: &str, time: &str, done: bool| Item {
            id: id.into(),
            text: id.into(),
            date: "2026-12-23".into(),
            time: Some(time.into()),
            done,
            ..Item::default()
        };
        let now = "2026-12-23 12:00";
        let had = [at("vitamins", "09:00", false), at("done", "10:00", true), at("dentist", "15:00", false)];
        let read = all_read(&had, now);
        assert!(!read.iter().any(|item| waits(item, now)));
        assert_eq!((&read[1], &read[2]), (&had[1], &had[2]), "what is done, or still to come, stays as it was");
        assert!(waits(&read[2], "2026-12-23 15:00"));
    }

    #[test]
    fn a_moment_is_counted_over_midnight_and_new_year() {
        for (at, less, gives) in [
            ("2026-12-23 09:00", 10, "2026-12-23 08:50"),
            ("2026-12-23 00:05", 10, "2026-12-22 23:55"),
            ("2027-01-01 00:00", 1, "2026-12-31 23:59"),
            ("2028-03-01 00:30", 1_440, "2028-02-29 00:30"),
        ] {
            assert_eq!(moment(minutes(at) - less), gives);
        }
    }

    #[test]
    fn only_answers_there_are_are_read() {
        assert_eq!(Answer::read("done"), Some(Answer::Done));
        assert_eq!(Answer::read("60"), Some(Answer::In(60)));
        for bad in ["", "0", "-5", "1441", "Done", "10.5", "allow"] {
            assert_eq!(Answer::read(bad), None, "{bad:?}");
        }
    }

    #[test]
    fn a_note_that_is_gone_can_not_be_answered() {
        assert_eq!(answered(&[], "x", Answer::Done, "2026-12-23 15:00"), None);
    }
}
