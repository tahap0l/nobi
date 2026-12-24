//! On which days a note that comes again falls. The same rules stand in `src/core/repeat.ts`;
//! `tests/fixtures/repeats.json` holds both to them.
//!
//! Days are "YYYY-MM-DD", as agenda.json has them, and are counted as numbers: no clock, no time
//! zone. A 31st is the last day of a shorter month, and 29 February the 28th; the week begins on Monday.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Every {
    Day,
    Week,
    Month,
    Year,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Repeat {
    pub every: Every,
    /// Every how many of them.
    #[serde(default = "one", skip_serializing_if = "is_one")]
    pub n: i64,
    /// Days of the week, 0 is Sunday, where it is weekly. None: the day it began on.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub on: Vec<i64>,
    /// The first day. "Every two weeks" counts from it, and "every month" has its day from it.
    pub since: String,
    /// What another version of Nobi wrote beside these: it stays.
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

fn one() -> i64 {
    1
}

fn is_one(n: &i64) -> bool {
    *n == 1
}

/// Days since 1970-01-01 for a "YYYY-MM-DD" date (proleptic Gregorian).
pub fn day_number(date: &str) -> i64 {
    let (y, m, d) = parts(date);
    let (y, m) = if m <= 2 { (y - 1, m + 9) } else { (y, m - 3) };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * m + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

/// The date of a day number.
pub fn day_key(number: i64) -> String {
    let z = number + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let (d, m) = (doy - (153 * mp + 2) / 5 + 1, if mp < 10 { mp + 3 } else { mp - 9 });
    format!("{:04}-{m:02}-{d:02}", yoe + era * 400 + i64::from(m <= 2))
}

fn parts(date: &str) -> (i64, i64, i64) {
    let n = |a: usize, b: usize, or: i64| date.get(a..b).and_then(|s| s.parse().ok()).unwrap_or(or);
    (n(0, 4, 1970), n(5, 7, 1), n(8, 10, 1))
}

/// 0 Sunday … 6 Saturday: 1 January 1970 was a Thursday.
pub fn weekday(number: i64) -> i64 {
    (number + 4).rem_euclid(7)
}

/// The Monday its week begins with.
fn monday(number: i64) -> i64 {
    number - (weekday(number) + 6) % 7
}

fn last_of(y: i64, m: i64) -> i64 {
    let (next_y, next_m) = if m == 12 { (y + 1, 1) } else { (y, m + 1) };
    day_number(&format!("{next_y:04}-{next_m:02}-01")) - day_number(&format!("{y:04}-{m:02}-01"))
}

impl Repeat {
    /// As it can be kept, or none: a rule from a hand-written file may say anything.
    pub fn sanitized(mut self) -> Option<Repeat> {
        if !super::is_date(&self.since) || !(1..=366).contains(&self.n) {
            return None;
        }
        self.on.retain(|day| (0..7).contains(day));
        self.on.sort_unstable();
        self.on.dedup();
        if self.every != Every::Week {
            self.on.clear();
        }
        Some(self)
    }

    pub fn falls_on(&self, day: &str) -> bool {
        if day < self.since.as_str() {
            return false;
        }
        let n = self.n.max(1);
        let (at, since) = (day_number(day), day_number(&self.since));
        let ((y, m, d), (sy, sm, sd)) = (parts(day), parts(&self.since));
        match self.every {
            Every::Day => (at - since) % n == 0,
            Every::Week => {
                let named =
                    if self.on.is_empty() { weekday(at) == weekday(since) } else { self.on.contains(&weekday(at)) };
                named && (monday(at) - monday(since)) / 7 % n == 0
            }
            Every::Month => d == sd.min(last_of(y, m)) && ((y - sy) * 12 + m - sm) % n == 0,
            Every::Year => d == sd.min(last_of(y, m)) && m == sm && (y - sy) % n == 0,
        }
    }

    /// The first day after `day`; none for a rule that has none in twenty years, or none that can be written down.
    pub fn next_after(&self, day: &str) -> Option<String> {
        let from = (day_number(day) + 1).max(day_number(&self.since));
        (from..from + 366 * 20).map(day_key).find(|d| self.falls_on(d)).filter(|d| super::is_date(d))
    }

    /// The last day up to `day`, that one included, and after `after`.
    pub fn last_until(&self, day: &str, after: &str) -> Option<String> {
        (day_number(after) + 1..=day_number(day)).rev().map(day_key).find(|d| self.falls_on(d))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rule(json: &str) -> Repeat {
        serde_json::from_str(json).unwrap()
    }

    #[test]
    fn day_numbers_count_days_and_back() {
        assert_eq!(day_number("1970-01-01"), 0);
        assert_eq!(day_number("2026-03-01") - day_number("2026-02-28"), 1);
        assert_eq!(day_number("2024-03-01") - day_number("2024-02-28"), 2);
        for number in (-200_000..200_000).step_by(37) {
            assert_eq!(day_number(&day_key(number)), number);
        }
        assert_eq!(day_key(day_number("2028-02-29")), "2028-02-29");
    }

    #[test]
    fn a_rule_falls_on_the_days_a_calendar_gives_it() {
        for case in crate::contract::fixture("repeats.json") {
            let rule: Repeat = serde_json::from_value(case["repeat"].clone()).unwrap();
            let after = case["after"].as_str().unwrap();
            assert_eq!(rule.next_after(after).as_deref(), case["next"].as_str(), "{case}");
            assert!(rule.falls_on(case["next"].as_str().unwrap()), "{case}");
        }
    }

    #[test]
    fn the_day_it_stands_on_when_nobody_ticked_it_is_the_latest_one() {
        let weekly = rule(r#"{"every": "week", "on": [1, 4], "since": "2026-12-07"}"#);
        // 21 December 2026 is a Monday.
        assert_eq!(weekly.last_until("2026-12-23", "2026-12-07").as_deref(), Some("2026-12-21"));
        assert_eq!(weekly.last_until("2026-12-24", "2026-12-07").as_deref(), Some("2026-12-24"));
        assert_eq!(weekly.last_until("2026-12-23", "2026-12-21"), None, "it stands there already");
    }

    #[test]
    fn a_rule_written_by_hand_is_kept_only_where_it_means_something() {
        let read = |json: &str| serde_json::from_str::<Repeat>(json).ok().and_then(Repeat::sanitized);
        let week = read(r#"{"every": "week", "on": [4, 1, 4, 9], "since": "2026-12-07"}"#).unwrap();
        assert_eq!((week.n, week.on), (1, vec![1, 4]));
        assert_eq!(read(r#"{"every": "month", "on": [1], "since": "2026-12-07"}"#).unwrap().on, Vec::<i64>::new());
        for bad in [
            r#"{"every": "fortnight", "since": "2026-12-07"}"#,
            r#"{"every": "day", "n": 0, "since": "2026-12-07"}"#,
            r#"{"every": "day", "n": 1e9, "since": "2026-12-07"}"#,
            r#"{"every": "day", "since": "2026-02-30"}"#,
            r#"{"every": "day"}"#,
        ] {
            assert_eq!(read(bad), None, "{bad}");
        }
        // One so rare that it never comes again has no next day, and one at the end of the calendar neither.
        let rare = rule(r#"{"every": "year", "n": 30, "since": "2026-12-07"}"#);
        assert_eq!(rare.next_after("2026-12-07"), None);
        let last = rule(r#"{"every": "day", "since": "2026-12-07"}"#);
        assert_eq!(last.next_after("9999-12-31"), None);
    }
}
