//! Public holidays, one country at a time: a table in the app (scripts/holiday-table.py makes it) and no network. Each
//! country is a calendar like any other, in its own language, and has only the days that hold in all of it.

use jiff::civil::Date;
use jiff::ToSpan;

/// "TR Türkiye", then a line for each holiday: its days, a tab, its name.
const TABLE: &str = include_str!("holidays.txt");
/// The years the table has. A day of every year ("0101") begins with the first of them.
const FIRST: i16 = 2026;
const LAST: i16 = 2032;

/// The countries: a code and what each calls itself.
pub fn countries() -> impl Iterator<Item = (&'static str, &'static str)> {
    TABLE.lines().filter(|line| !line.contains('\t')).filter_map(|line| line.split_once(' '))
}

/// The holidays of a country as a calendar's file.
pub fn file(country: &str) -> Option<Vec<u8>> {
    let (code, name) = countries().find(|(code, _)| *code == country)?;
    let mut lines = TABLE.lines().skip_while(|line| !(line.starts_with(code) && !line.contains('\t'))).skip(1);
    let mut file = format!("BEGIN:VCALENDAR\r\nX-WR-CALNAME:{name}\r\n");
    for (days, holiday) in lines.by_ref().map_while(|line| line.split_once('\t')) {
        let mut one = |begins: Date, ends: Date, again: &str| {
            let (from, to) = (begins.strftime("%Y%m%d"), ends.saturating_add(1.day()).strftime("%Y%m%d"));
            file += &format!(
                "BEGIN:VEVENT\r\nUID:{code} {holiday} {from}\r\nDTSTART;VALUE=DATE:{from}\r\nDTEND;VALUE=DATE:{to}\r\n{again}TRANSP:TRANSPARENT\r\nSUMMARY:{holiday}\r\nEND:VEVENT\r\n"
            );
        };
        if let Some(day) = every_year(days) {
            one(day, day, &format!("RRULE:FREQ=YEARLY;UNTIL={LAST}1231\r\n"));
        } else {
            for (begins, ends) in runs(days.split(' ').filter_map(day)) {
                one(begins, ends, "");
            }
        }
    }
    file += "END:VCALENDAR\r\n";
    Some(file.into_bytes())
}

/// "0101", in the first year of the table.
fn every_year(text: &str) -> Option<Date> {
    let digits = text.parse::<i16>().ok().filter(|_| text.len() == 4)?;
    Date::new(FIRST, (digits / 100) as i8, (digits % 100) as i8).ok()
}

/// "260320"
fn day(text: &str) -> Option<Date> {
    let digits = text.parse::<i32>().ok().filter(|_| text.len() == 6)?;
    Date::new(2000 + (digits / 10_000) as i16, (digits / 100 % 100) as i8, (digits % 100) as i8).ok()
}

/// Days in a row are one holiday that lasts so long.
fn runs(days: impl Iterator<Item = Date>) -> Vec<(Date, Date)> {
    let mut runs: Vec<(Date, Date)> = Vec::new();
    for day in days {
        match runs.last_mut() {
            Some((_, ends)) if ends.saturating_add(1.day()) == day => *ends = day,
            _ => runs.push((day, day)),
        }
    }
    runs
}

#[cfg(test)]
mod tests {
    use super::*;
    use jiff::civil::{date, Time};
    use jiff::tz::TimeZone;

    /// From the first year to the end of the last.
    fn years(country: &str, first: i16, last: i16) -> Vec<String> {
        let midnight = |year: i16| date(year, 1, 1).to_datetime(Time::midnight());
        let file = file(country).unwrap();
        let found = super::super::ics::read(&file, midnight(first), midnight(last + 1), &TimeZone::UTC, None).unwrap();
        let days = |e: &super::super::ics::Event| (e.end.date() - e.start.date()).get_days();
        found.events.iter().map(|e| format!("{} +{} {}", e.start.date(), days(e), e.title)).collect()
    }

    #[test]
    fn a_countrys_holidays_are_a_calendar() {
        assert_eq!(
            years("TR", 2027, 2027),
            [
                "2027-01-01 +1 Yılbaşı",
                "2027-03-09 +3 Ramazan Bayramı",
                "2027-04-23 +1 Ulusal Egemenlik ve Çocuk Bayramı",
                "2027-05-01 +1 Emek ve Dayanışma Günü",
                "2027-05-16 +4 Kurban Bayramı",
                "2027-05-19 +1 Atatürk'ü Anma, Gençlik ve Spor Bayramı",
                "2027-07-15 +1 Demokrasi ve Millî Birlik Günü",
                "2027-08-30 +1 Zafer Bayramı",
                "2027-10-29 +1 Cumhuriyet Bayramı",
            ]
        );
        assert_eq!(file("XX"), None);
    }

    #[test]
    fn every_country_has_days_in_every_year_and_every_line_is_read() {
        let days = TABLE.lines().filter_map(|line| line.split_once('\t'));
        for (days, holiday) in days {
            assert!(every_year(days).is_some() || days.split(' ').all(|d| day(d).is_some()), "{holiday}: {days}");
        }
        assert!(countries().count() > 30);
        for (code, _) in countries() {
            let all = years(code, FIRST, LAST);
            for year in FIRST..=LAST {
                assert!(all.iter().filter(|day| day.starts_with(&year.to_string())).count() > 3, "{code} {year}");
            }
        }
    }
}
