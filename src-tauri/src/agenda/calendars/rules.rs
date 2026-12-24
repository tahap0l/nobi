//! How an event of another calendar comes again (RFC 5545, RRULE). Held against python-dateutil with 25,000 random
//! rules; the two differ in eight of them: BYSETPOS in the week the event begins in, and weeks by their number
//! round New Year, or where a week begins on Sunday.

use std::collections::HashSet;

use jiff::civil::{Date, DateTime, Time, Weekday};
use jiff::{Span, ToSpan};

/// Periods looked through for one rule with a COUNT: a daily event of twenty-seven years.
const PERIODS: i64 = 10_000;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Every {
    Day,
    Week,
    Month,
    Year,
}

#[derive(Clone, Debug)]
pub struct Rule {
    every: Every,
    step: i64,
    count: Option<usize>,
    /// As written: whether it is a day or a moment is for whoever knows the event.
    pub until: Option<String>,
    /// "2TU" is (2, Tuesday), "MO" is (0, Monday).
    days: Vec<(i8, Weekday)>,
    month_days: Vec<i8>,
    year_days: Vec<i16>,
    weeks: Vec<i8>,
    months: Vec<i8>,
    places: Vec<i32>,
    week_start: Weekday,
}

fn weekday(two: &str) -> Option<Weekday> {
    Some(match two {
        "MO" => Weekday::Monday,
        "TU" => Weekday::Tuesday,
        "WE" => Weekday::Wednesday,
        "TH" => Weekday::Thursday,
        "FR" => Weekday::Friday,
        "SA" => Weekday::Saturday,
        "SU" => Weekday::Sunday,
        _ => return None,
    })
}

fn numbers<T: std::str::FromStr>(list: &str) -> Option<Vec<T>> {
    list.split(',').map(|n| n.trim().trim_start_matches('+').parse().ok()).collect()
}

/// So many days from `first` on.
fn stretch(first: Date, days: i64) -> impl Iterator<Item = Date> {
    (0..days).filter_map(move |i| first.checked_add(i.days()).ok())
}

fn days_between(from: Date, to: Date) -> i64 {
    from.until(to).map_or(0, |span| i64::from(span.get_days()))
}

/// Whether `d` is one of the `days` in the stretch of `len` days that begins on `first`: "2TU" is its second
/// Tuesday, "-1FR" its last Friday.
fn is_nth(d: Date, first: Date, len: i64, days: &[(i8, Weekday)]) -> bool {
    let at = days_between(first, d);
    days.iter().any(|&(n, weekday)| {
        weekday == d.weekday()
            && match n {
                0 => true,
                1.. => at / 7 + 1 == i64::from(n),
                _ => (len - 1 - at) / 7 + 1 == -i64::from(n),
            }
    })
}

impl Rule {
    /// None: a rule Nobi can't follow (every hour, or nonsense). The event is then shown once.
    pub fn read(text: &str) -> Option<Rule> {
        let mut every = None;
        let mut rule = Rule {
            every: Every::Day,
            step: 1,
            count: None,
            until: None,
            days: vec![],
            month_days: vec![],
            year_days: vec![],
            weeks: vec![],
            months: vec![],
            places: vec![],
            week_start: Weekday::Monday,
        };
        for part in text.trim().split(';').filter(|p| !p.is_empty()) {
            let (name, value) = part.split_once('=')?;
            let value = value.trim().to_ascii_uppercase();
            match name.trim().to_ascii_uppercase().as_str() {
                "FREQ" => {
                    every = Some(match value.as_str() {
                        "DAILY" => Every::Day,
                        "WEEKLY" => Every::Week,
                        "MONTHLY" => Every::Month,
                        "YEARLY" => Every::Year,
                        _ => return None,
                    })
                }
                "INTERVAL" => rule.step = value.parse::<i64>().ok()?.clamp(1, 1_000),
                "COUNT" => rule.count = Some(value.parse().ok()?),
                "UNTIL" => rule.until = Some(value),
                "BYDAY" => {
                    for day in value.split(',').map(str::trim) {
                        let (n, two) = day.split_at_checked(day.len().checked_sub(2)?)?;
                        let n = if n.is_empty() { 0 } else { n.trim_start_matches('+').parse().ok()? };
                        rule.days.push((n, weekday(two)?));
                    }
                }
                "BYMONTHDAY" => rule.month_days = numbers(&value)?,
                "BYYEARDAY" => rule.year_days = numbers(&value)?,
                "BYWEEKNO" => rule.weeks = numbers(&value)?,
                "BYMONTH" => rule.months = numbers(&value)?,
                "BYSETPOS" => rule.places = numbers(&value)?,
                "WKST" => rule.week_start = weekday(&value)?,
                // BYHOUR and the like say the event's own hour again in every calendar a person keeps.
                _ => {}
            }
        }
        Some(Rule { every: every?, ..rule })
    }

    /// The first day of the period `k` steps from the one `start` is in.
    fn period(&self, start: Date, k: i64) -> Option<Date> {
        let by = k.checked_mul(self.step)?;
        match self.every {
            Every::Day => start.checked_add(Span::new().try_days(by).ok()?).ok(),
            Every::Week => {
                let back = i64::from(start.weekday().since(self.week_start));
                start.checked_sub(back.days()).ok()?.checked_add(Span::new().try_weeks(by).ok()?).ok()
            }
            Every::Month => start.first_of_month().checked_add(Span::new().try_months(by).ok()?).ok(),
            Every::Year => start.first_of_year().checked_add(Span::new().try_years(by).ok()?).ok(),
        }
    }

    fn in_month(&self, d: Date) -> bool {
        self.months.is_empty() || self.months.contains(&d.month())
    }

    fn on_day_of_month(&self, d: Date) -> bool {
        let fits = |n: i8| n == d.day() || (n < 0 && n + d.days_in_month() + 1 == d.day());
        self.month_days.is_empty() || self.month_days.iter().any(|&n| fits(n))
    }

    fn on_day_of_year(&self, d: Date) -> bool {
        let fits = |n: i16| n == d.day_of_year() || (n < 0 && n + d.days_in_year() + 1 == d.day_of_year());
        self.year_days.is_empty() || self.year_days.iter().any(|&n| fits(n))
    }

    fn on_weekday(&self, d: Date) -> bool {
        self.days.is_empty() || self.days.iter().any(|&(_, weekday)| weekday == d.weekday())
    }

    /// In one of the weeks named, of the year `year`.
    fn in_week(&self, d: Date, year: i16) -> bool {
        if self.weeks.is_empty() {
            return true;
        }
        let iso = d.iso_week_date();
        let (week, last) = (i32::from(iso.week()), i32::from(iso.weeks_in_year()));
        iso.year() == year
            && self.weeks.iter().map(|&w| i32::from(w)).any(|w| w == week || (w < 0 && w + last + 1 == week))
    }

    /// The days of the rule in the period that begins on `first`, in order.
    fn days_in(&self, first: Date, start: Date) -> Vec<Date> {
        let days: Vec<Date> = match self.every {
            Every::Day => {
                let fits = self.in_month(first) && self.on_day_of_month(first) && self.on_weekday(first);
                fits.then_some(first).into_iter().collect()
            }
            Every::Week => {
                let on =
                    |d: Date| if self.days.is_empty() { d.weekday() == start.weekday() } else { self.on_weekday(d) };
                stretch(first, 7).filter(|&d| self.in_month(d) && on(d)).collect()
            }
            Every::Month => {
                let len = i64::from(first.days_in_month());
                let own_day = self.month_days.is_empty() && self.days.is_empty();
                let on = |d: Date| {
                    if own_day {
                        return d.day() == start.day();
                    }
                    self.on_day_of_month(d) && (self.days.is_empty() || is_nth(d, first, len, &self.days))
                };
                stretch(first, len).filter(|&d| self.in_month(d) && on(d)).collect()
            }
            Every::Year => {
                let len = i64::from(first.days_in_year());
                let on = |d: Date| {
                    if !self.days.is_empty() {
                        // "2TU" is the month's where months are named, else the year's.
                        return if self.months.is_empty() || !self.weeks.is_empty() {
                            is_nth(d, first, len, &self.days)
                        } else {
                            is_nth(d, d.first_of_month(), i64::from(d.days_in_month()), &self.days)
                        };
                    }
                    if !self.weeks.is_empty() {
                        return d.weekday() == start.weekday();
                    }
                    if self.month_days.is_empty() && self.year_days.is_empty() {
                        return d.day() == start.day() && (!self.months.is_empty() || d.month() == start.month());
                    }
                    true
                };
                let there = |d: Date| self.in_month(d) && self.on_day_of_month(d) && self.on_day_of_year(d);
                stretch(first, len).filter(|&d| there(d) && self.in_week(d, first.year()) && on(d)).collect()
            }
        };
        if self.places.is_empty() {
            return days;
        }
        let len = days.len() as i32;
        let keep: HashSet<i32> =
            self.places.iter().map(|&p| if p > 0 { p - 1 } else { len.saturating_add(p) }).collect();
        (0..).zip(days).filter(|(i, _)| keep.contains(i)).map(|(_, d)| d).collect()
    }

    /// The starts from `from` on and before `to`, as the clock in the event's own zone shows them, `most` of them
    /// at the most. The start itself counts as the first.
    pub fn starts(
        &self,
        start: DateTime,
        until: Option<DateTime>,
        from: DateTime,
        to: DateTime,
        most: usize,
    ) -> Vec<DateTime> {
        let mut out = Vec::new();
        let mut given = 0usize;
        // Without a COUNT nothing before the days asked for matters: an event of 2005 is as quick as one of today.
        let mut skipped = 0;
        if self.count.is_none() && from > start {
            let len = match self.every {
                Every::Day => 1,
                Every::Week => 7,
                Every::Month => 31,
                Every::Year => 366,
            };
            skipped = (days_between(start.date(), from.date()) / (len * self.step) - 1).max(0);
        }
        for k in skipped..skipped + PERIODS {
            let Some(first) = self.period(start.date(), k) else { break };
            if first.to_datetime(Time::midnight()) >= to {
                break;
            }
            for day in self.days_in(first, start.date()) {
                let at = day.to_datetime(start.time());
                if at < start {
                    continue;
                }
                if until.is_some_and(|u| at > u) || self.count.is_some_and(|c| given >= c) || at >= to {
                    return out;
                }
                given += 1;
                if at >= from {
                    out.push(at);
                }
                if out.len() >= most {
                    return out;
                }
            }
        }
        out
    }
}
