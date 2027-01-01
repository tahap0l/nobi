//! A day of the user's that they mentioned to the mascot: "I have an exam on Friday". That morning it wishes them luck,
//! and when it is over it asks once how it went; then it is forgotten. Which words say so, and what is no business of
//! its (illness, a funeral, a court), stands in `src/core/occasion.ts`. The days lie in `me.json` with everything else
//! the mascot was told (`me.rs`), and the moment to speak of one is found by `nudge.rs`.
//!
//! Here is only when there is something to say of one: sums, with the clock handed in.

use serde::{Deserialize, Serialize};

use crate::agenda::{day_number, is_date, is_time};
use crate::{given, quiet};

/// What it may be (`KINDS` in occasion.ts).
pub const KINDS: [&str; 10] =
    ["exam", "interview", "talk", "match", "trip", "move", "birthday", "party", "meeting", "appointment"];

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Occasion {
    pub id: u32,
    pub kind: String,
    /// Their own words for it.
    pub said: String,
    /// "YYYY-MM-DD", and "HH:MM" where they said when.
    pub date: String,
    pub time: Option<String>,
    /// They were wished luck.
    pub wished: bool,
}

/// How an occasion stands.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stage {
    /// There is nothing to say of it just now.
    Waits,
    /// It is today, and still ahead.
    Luck,
    /// It is over: how did it go?
    Went,
    /// Nobody asks any more.
    Past,
}

/// When one asks how it was.
enum Asks {
    /// So many minutes after it has begun.
    After(i64),
    /// From the next morning on, for so many days: whoever moves house, or is away, isn't at their desk in the evening.
    Later(i64),
    /// How was the birthday of somebody else? Nobody asks that.
    Never,
}

fn asks(kind: &str) -> Asks {
    match kind {
        "exam" | "match" => Asks::After(180),
        "meeting" => Asks::After(120),
        "interview" | "talk" | "appointment" => Asks::After(90),
        "trip" => Asks::Later(7),
        "move" | "party" => Asks::Later(2),
        _ => Asks::Never,
    }
}

const DAY: i64 = 24 * 60;
/// Luck is wished from this minute of the day on, and where nobody said when it begins, until it will have: a party is
/// in the evening.
const MORNING: i64 = 5 * 60;
const BEGUN: i64 = 14 * 60;
const AT_NIGHT: i64 = 21 * 60;
/// By then a day's business is over, and between these two one may be asked about it.
const EVENING: i64 = 18 * 60;
const AWAKE: std::ops::Range<i64> = 9 * 60..22 * 60;
/// Their words are as long as that at most (`LONGEST` in occasion.ts), and it lies within a year.
pub const LONGEST: usize = 80;
const YEAR: i64 = 366;

impl Occasion {
    /// How it stands on the day `day` (`day_number`), so many minutes after midnight.
    pub fn stage(&self, day: i64, minute: i64) -> Stage {
        let its = day_number(&self.date) * DAY;
        let at = day * DAY + minute;
        let begins = self.time.as_deref().and_then(quiet::minutes).map(|minute| its + i64::from(minute));
        let is_party = matches!(self.kind.as_str(), "birthday" | "party");
        let until = begins.unwrap_or(its + if is_party { AT_NIGHT } else { BEGUN });
        if !self.wished && (its + MORNING..until).contains(&at) {
            return Stage::Luck;
        }
        let (from, until) = match asks(&self.kind) {
            Asks::After(minutes) => (begins.map_or(its + EVENING, |begins| begins + minutes), its + 2 * DAY),
            Asks::Later(days) => (its + DAY, its + (days + 1) * DAY),
            Asks::Never => (its + DAY, its + DAY),
        };
        if at >= until {
            Stage::Past
        } else if at >= from && AWAKE.contains(&minute) {
            Stage::Went
        } else {
            Stage::Waits
        }
    }

    /// As it may be kept; none for what is no such thing. A file somebody has written in says no more than a page could,
    /// and a password among the words leaves no trace of it.
    pub fn sanitized(mut self, today: i64) -> Option<Occasion> {
        let line = self.said.split_whitespace().collect::<Vec<_>>().join(" ");
        self.said = line.chars().filter(|c| !c.is_control()).take(LONGEST).collect();
        self.time = self.time.filter(|time| is_time(time));
        let is_one = KINDS.contains(&self.kind.as_str()) && is_date(&self.date) && given::held(&self.said).is_none();
        (is_one && day_number(&self.date) <= today + YEAR).then_some(self)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn on(kind: &str, time: Option<&str>) -> Occasion {
        Occasion { kind: kind.into(), date: "2027-01-15".into(), time: time.map(Into::into), ..Occasion::default() }
    }

    /// So many days after it, at hh:mm.
    fn stage(one: &Occasion, days: i64, h: i64, m: i64) -> Stage {
        one.stage(day_number("2027-01-15") + days, h * 60 + m)
    }

    #[test]
    fn luck_is_wished_on_the_day_and_before_it_begins() {
        let exam = on("exam", Some("10:30"));
        assert_eq!(stage(&exam, -1, 20, 0), Stage::Waits, "the evening before");
        assert_eq!(stage(&exam, 0, 3, 0), Stage::Waits, "the middle of the night");
        assert_eq!(stage(&exam, 0, 7, 10), Stage::Luck);
        assert_eq!(stage(&exam, 0, 10, 29), Stage::Luck);
        assert_eq!(stage(&exam, 0, 10, 30), Stage::Waits, "they sit in it");
        let wished = Occasion { wished: true, ..exam };
        assert_eq!(stage(&wished, 0, 7, 10), Stage::Waits, "once");
        // Nobody said when.
        assert_eq!(
            (stage(&on("exam", None), 0, 13, 59), stage(&on("exam", None), 0, 14, 0)),
            (Stage::Luck, Stage::Waits)
        );
        assert_eq!(stage(&on("birthday", None), 0, 19, 0), Stage::Luck, "a birthday lasts all day");
    }

    #[test]
    fn it_asks_when_it_is_over_and_not_in_the_night() {
        let at = |one: &Occasion, days, h, m| stage(&Occasion { wished: true, ..one.clone() }, days, h, m);
        let interview = on("interview", Some("10:00"));
        assert_eq!((at(&interview, 0, 11, 29), at(&interview, 0, 11, 30)), (Stage::Waits, Stage::Went));
        assert_eq!((at(&on("exam", None), 0, 17, 59), at(&on("exam", None), 0, 18, 0)), (Stage::Waits, Stage::Went));
        let late = on("match", Some("20:45"));
        assert_eq!(at(&late, 0, 23, 50), Stage::Waits, "at night nobody is asked anything");
        assert_eq!((at(&late, 1, 8, 59), at(&late, 1, 9, 0)), (Stage::Waits, Stage::Went));
        // Whoever wasn't wished luck is asked all the same.
        assert_eq!(stage(&on("exam", None), 0, 18, 0), Stage::Went);
        // The day after it is the last, but for somebody who is away.
        assert_eq!((at(&interview, 1, 21, 0), at(&interview, 2, 0, 0)), (Stage::Went, Stage::Past));
        let trip = on("trip", Some("06:10"));
        assert_eq!(
            (at(&trip, 0, 20, 0), at(&trip, 1, 9, 30), at(&trip, 7, 12, 0)),
            (Stage::Waits, Stage::Went, Stage::Went)
        );
        assert_eq!(at(&trip, 8, 0, 0), Stage::Past);
        assert_eq!((at(&on("move", None), 0, 21, 0), at(&on("move", None), 2, 10, 0)), (Stage::Waits, Stage::Went));
    }

    #[test]
    fn nobody_asks_how_somebody_elses_birthday_was() {
        let birthday = on("birthday", None);
        assert_eq!(stage(&birthday, 0, 22, 0), Stage::Waits);
        assert_eq!(stage(&birthday, 1, 10, 0), Stage::Past);
    }

    #[test]
    fn what_is_kept_is_a_day_within_a_year_and_no_secret() {
        let today = day_number("2027-01-01");
        let kept = |one: Occasion| one.sanitized(today);
        let exam = Occasion { said: " I have \n an exam on Friday ".into(), ..on("exam", Some("25:00")) };
        let kept_exam = kept(exam.clone()).unwrap();
        assert_eq!((kept_exam.said.as_str(), kept_exam.time), ("I have an exam on Friday", None));
        assert_eq!(kept(Occasion { kind: "operation".into(), ..exam.clone() }), None);
        assert_eq!(kept(Occasion { date: "2027-02-30".into(), ..exam.clone() }), None);
        assert_eq!(kept(Occasion { date: "2029-01-01".into(), ..exam.clone() }), None);
        let secret = "exam on Friday, the password is hunter2hunter2";
        assert_eq!(kept(Occasion { said: secret.into(), ..exam.clone() }), None, "{secret}");
        assert_eq!(kept(Occasion { said: "ü".repeat(200), ..exam }).unwrap().said.chars().count(), LONGEST);
    }
}
