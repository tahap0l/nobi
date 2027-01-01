//! Who may speak to this computer from the phone, and how much at once.
//!
//! What an update says of itself is believed, as it comes from Telegram's own server over TLS, and from nowhere else. So
//! the whole question is whose words it brings: the connected person's, in their own chat with the bot, written there
//! and just now.

use std::collections::VecDeque;
use std::time::{Duration, Instant};

use super::{Paired, Said};

/// Nothing older counts, by the clock of whoever brings it, in seconds: what was written while the computer slept or
/// Nobi was closed is over.
pub const OLD: i64 = 120;
/// So many wrong things within a minute, and the door is shut.
pub const WRONG: usize = 10;
/// Nobody writes and presses more than this in a minute: what comes after counts as wrong.
pub const RIGHT: usize = 30;
const MINUTE: Duration = Duration::from_secs(60);

/// Why a message counts for nothing.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum No {
    /// Somebody else's, or not in the bot's own chat with its user: a group, a channel, another bot.
    Stranger,
    /// Theirs, and not what they have just written: passed on, changed since, sent through another bot.
    NotWritten,
    Old,
}

/// Whether `said` is the connected person's own word of this moment. `now`: seconds since 1970, by the server's clock.
pub fn look(said: &Said, to: &Paired, now: i64) -> Result<(), No> {
    let theirs = said.from.as_ref().is_some_and(|from| from.id == to.user && !from.is_bot);
    let here = said.chat.id == to.chat && said.chat.kind == "private";
    if !theirs || !here || said.sender_chat.is_some() {
        return Err(No::Stranger);
    }
    let brought = [
        &said.forward_origin,
        &said.forward_from,
        &said.forward_from_chat,
        &said.forward_sender_name,
        &said.forward_date,
        &said.is_automatic_forward,
        &said.via_bot,
        &said.edit_date,
    ];
    if brought.iter().any(|mark| mark.is_some()) {
        return Err(No::NotWritten);
    }
    // One from the future is no better: a clock that far off can't say what is old.
    if (now - said.date).abs() > OLD {
        return Err(No::Old);
    }
    Ok(())
}

/// What has come within the last minute.
#[derive(Default)]
pub struct Count {
    wrong: VecDeque<Instant>,
    right: VecDeque<Instant>,
}

impl Count {
    fn add(all: &mut VecDeque<Instant>, now: Instant) -> usize {
        while all.front().is_some_and(|at| now.saturating_duration_since(*at) >= MINUTE) {
            all.pop_front();
        }
        all.push_back(now);
        all.len()
    }

    /// Something wrong has come. True when that is too much.
    pub fn wrong(&mut self, now: Instant) -> bool {
        Self::add(&mut self.wrong, now) >= WRONG
    }

    /// Something right has come. False when there was too much of it.
    pub fn right(&mut self, now: Instant) -> bool {
        Self::add(&mut self.right, now) <= RIGHT
    }
}

/// When the server says it is, in seconds since 1970: the `Date` of its answer.
pub fn time_of(date: &str) -> Option<i64> {
    jiff::fmt::rfc2822::DateTimeParser::new().parse_timestamp(date).ok().map(|at| at.as_second())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, Value};

    fn to() -> Paired {
        Paired { token: "t".into(), bot: "b".into(), chat: 77, user: 77, name: "Deniz".into() }
    }

    fn of(change: impl FnOnce(&mut Value)) -> Result<(), No> {
        let mut said = json!({
            "message_id": 5, "date": 1_000, "text": "/dur",
            "from": { "id": 77, "is_bot": false, "first_name": "Deniz" }, "chat": { "id": 77, "type": "private" }
        });
        change(&mut said);
        look(&serde_json::from_value(said).unwrap(), &to(), 1_060)
    }

    #[test]
    fn only_the_connected_person_s_own_words_of_this_moment_count() {
        assert_eq!(of(|_| {}), Ok(()));
        let strange: [fn(&mut Value); 8] = [
            |m| m["from"]["id"] = json!(78),
            |m| m["from"] = Value::Null,
            |m| m["from"]["is_bot"] = json!(true),
            |m| m["chat"]["id"] = json!(-100_123),
            |m| m["chat"]["type"] = json!("group"),
            |m| m["chat"]["type"] = json!("supergroup"),
            |m| m["chat"] = json!({ "id": 77 }),
            |m| m["sender_chat"] = json!({ "id": -5, "type": "channel" }),
        ];
        for change in strange {
            assert_eq!(of(change), Err(No::Stranger));
        }
        for mark in [
            "forward_origin",
            "forward_from",
            "forward_from_chat",
            "forward_sender_name",
            "forward_date",
            "is_automatic_forward",
            "via_bot",
            "edit_date",
        ] {
            assert_eq!(of(|m| m[mark] = json!({ "type": "user" })), Err(No::NotWritten), "{mark}");
            assert_eq!(of(|m| m[mark] = json!(1)), Err(No::NotWritten), "{mark}");
        }
        for date in [0, 1_060 - OLD - 1, 1_060 + OLD + 1] {
            assert_eq!(of(|m| m["date"] = json!(date)), Err(No::Old), "{date}");
        }
        assert_eq!(of(|m| m["date"] = json!(1_060 - OLD)), Ok(()));
        assert_eq!(of(|m| m.as_object_mut().unwrap().retain(|k, _| k != "date")), Err(No::Old), "it says no time");
    }

    #[test]
    fn ten_wrong_things_within_a_minute_are_too_many() {
        let (from, at) = (Instant::now(), |s: u64| Duration::from_secs(s));
        let mut count = Count::default();
        assert!((0..9).all(|n| !count.wrong(from + at(n))) && count.wrong(from + at(9)));
        // Spread over more than a minute they are none.
        let mut count = Count::default();
        assert!((0..40).all(|n| !count.wrong(from + at(7 * n))));
        let mut count = Count::default();
        assert!((0..30).all(|_| count.right(from)) && !count.right(from) && count.right(from + at(60)));
    }

    #[test]
    fn the_server_s_clock_is_read_from_its_answer() {
        assert_eq!(time_of("Fri, 01 Jan 2027 19:42:00 GMT"), Some(1_798_832_520));
        assert_eq!(time_of("yesterday"), None);
    }
}
