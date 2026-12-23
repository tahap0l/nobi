//! Which time zone a calendar means by a name: the tz database's, one of Windows', or one that only the file
//! itself explains.

use std::cell::RefCell;
use std::collections::HashMap;

use jiff::tz::{Offset, TimeZone};

/// One half of a VTIMEZONE.
#[derive(Default, Clone)]
pub struct Half {
    pub daylight: bool,
    /// Seconds east of UTC while it holds.
    pub to: Option<i32>,
    pub start: String,
    pub rule: String,
}

/// "+0300" in seconds.
pub fn offset(value: &str) -> Option<i32> {
    let value = value.trim();
    let sign = if value.starts_with('-') { -1 } else { 1 };
    let digits = value.trim_start_matches(['+', '-']);
    let n = |a: usize, b: usize| digits.get(a..b)?.parse::<i32>().ok();
    Some(sign * (n(0, 2)? * 3600 + n(2, 4)? * 60))
}

pub struct Zones {
    /// By TZID, what the file itself says of the zone.
    own: HashMap<String, Vec<Half>>,
    known: RefCell<HashMap<String, TimeZone>>,
    local: TimeZone,
}

impl Zones {
    pub fn new(own: HashMap<String, Vec<Half>>, local: TimeZone) -> Zones {
        Zones { own, known: RefCell::default(), local }
    }

    /// One nobody knows is this computer's, as a time without a zone is.
    pub fn get(&self, tzid: Option<&str>) -> TimeZone {
        let Some(id) = tzid else { return self.local.clone() };
        if let Some(zone) = self.known.borrow().get(id) {
            return zone.clone();
        }
        let zone = self.look(id).unwrap_or_else(|| self.local.clone());
        self.known.borrow_mut().insert(id.to_string(), zone.clone());
        zone
    }

    fn look(&self, id: &str) -> Option<TimeZone> {
        if id.eq_ignore_ascii_case("utc") || id.eq_ignore_ascii_case("tzone://Microsoft/Utc") {
            return Some(TimeZone::UTC);
        }
        // "/freeassociation.sourceforge.net/Europe/Istanbul", "/mozilla.org/20050126_1/Europe/Berlin".
        let short = match id.strip_prefix('/') {
            Some(path) => path.split_once('/').map_or(id, |(_, name)| name),
            None => id,
        };
        let short = short.trim_start_matches(|c: char| c.is_ascii_digit() || c == '_').trim_start_matches('/');
        TimeZone::get(short)
            .ok()
            .or_else(|| TimeZone::get(of_windows(id)?).ok())
            .or_else(|| self.own.get(id).and_then(|halves| of_file(halves)))
            .or_else(|| {
                // "(UTC+03:00) Istanbul", which some servers write for a name.
                let at = id.find("(UTC")?;
                let seconds = offset(&id.get(at + 4..at + 10)?.replace(':', ""))?;
                Some(Offset::from_seconds(seconds).ok()?.to_time_zone())
            })
    }
}

/// A VTIMEZONE as a POSIX zone ("STD-1DST-2,M3.5.0/2,M10.5.0/3"): its latest pair of rules.
fn of_file(halves: &[Half]) -> Option<TimeZone> {
    let last = |daylight: bool| {
        halves.iter().filter(|h| h.daylight == daylight && h.to.is_some()).max_by(|a, b| a.start.cmp(&b.start))
    };
    let std = last(false).or_else(|| last(true))?;
    if let Some(summer) = last(true).filter(|h| h.to != std.to) {
        if let (Some(on), Some(off)) = (turn(summer), turn(std)) {
            let text = format!("STD{}DST{},{on},{off}", west(std.to?), west(summer.to?));
            if let Ok(zone) = TimeZone::posix(&text) {
                return Some(zone);
            }
        }
    }
    Some(Offset::from_seconds(std.to?).ok()?.to_time_zone())
}

/// POSIX counts west: "-3:00" is three hours east.
fn west(east: i32) -> String {
    format!("{}{}:{:02}", if east > 0 { "-" } else { "" }, east.abs() / 3600, east.abs() / 60 % 60)
}

/// When a half begins every year: "M10.5.0/3:00", the last Sunday of October at three. None: it no longer does.
fn turn(half: &Half) -> Option<String> {
    let part = |name: &str| half.rule.split(';').find_map(|p| p.strip_prefix(name)?.strip_prefix('='));
    if part("UNTIL").is_some() {
        return None;
    }
    let month: u8 = part("BYMONTH")?.parse().ok()?;
    let by = part("BYDAY")?;
    let (nth, day) = by.split_at_checked(by.len().checked_sub(2)?)?;
    let day = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"].iter().position(|d| *d == day)?;
    let nth = match nth.parse::<i32>().ok()? {
        -1 => 5,
        n @ 1..=5 => n,
        _ => return None,
    };
    let clock = |a: usize, b: usize| half.start.get(a..b)?.parse::<u8>().ok();
    Some(format!("M{month}.{nth}.{day}/{}:{:02}", clock(9, 11)?, clock(11, 13)?))
}

fn of_windows(name: &str) -> Option<&'static str> {
    let name = name.trim();
    ZONES.binary_search_by(|(windows, _)| windows.cmp(&name)).ok().map(|i| ZONES[i].1)
}

/// What Windows calls a time zone, in order, and the tz database's name for it: Unicode CLDR, windowsZones,
/// territory 001 (NOTICE.md).
#[rustfmt::skip]
const ZONES: &[(&str, &str)] = &[
    ("AUS Central Standard Time", "Australia/Darwin"),
    ("AUS Eastern Standard Time", "Australia/Sydney"),
    ("Afghanistan Standard Time", "Asia/Kabul"),
    ("Alaskan Standard Time", "America/Anchorage"),
    ("Aleutian Standard Time", "America/Adak"),
    ("Altai Standard Time", "Asia/Barnaul"),
    ("Arab Standard Time", "Asia/Riyadh"),
    ("Arabian Standard Time", "Asia/Dubai"),
    ("Arabic Standard Time", "Asia/Baghdad"),
    ("Argentina Standard Time", "America/Buenos_Aires"),
    ("Astrakhan Standard Time", "Europe/Astrakhan"),
    ("Atlantic Standard Time", "America/Halifax"),
    ("Aus Central W. Standard Time", "Australia/Eucla"),
    ("Azerbaijan Standard Time", "Asia/Baku"),
    ("Azores Standard Time", "Atlantic/Azores"),
    ("Bahia Standard Time", "America/Bahia"),
    ("Bangladesh Standard Time", "Asia/Dhaka"),
    ("Belarus Standard Time", "Europe/Minsk"),
    ("Bougainville Standard Time", "Pacific/Bougainville"),
    ("Canada Central Standard Time", "America/Regina"),
    ("Cape Verde Standard Time", "Atlantic/Cape_Verde"),
    ("Caucasus Standard Time", "Asia/Yerevan"),
    ("Cen. Australia Standard Time", "Australia/Adelaide"),
    ("Central America Standard Time", "America/Guatemala"),
    ("Central Asia Standard Time", "Asia/Bishkek"),
    ("Central Brazilian Standard Time", "America/Cuiaba"),
    ("Central Europe Standard Time", "Europe/Budapest"),
    ("Central European Standard Time", "Europe/Warsaw"),
    ("Central Pacific Standard Time", "Pacific/Guadalcanal"),
    ("Central Standard Time", "America/Chicago"),
    ("Central Standard Time (Mexico)", "America/Mexico_City"),
    ("Chatham Islands Standard Time", "Pacific/Chatham"),
    ("China Standard Time", "Asia/Shanghai"),
    ("Cuba Standard Time", "America/Havana"),
    ("Dateline Standard Time", "Etc/GMT+12"),
    ("E. Africa Standard Time", "Africa/Nairobi"),
    ("E. Australia Standard Time", "Australia/Brisbane"),
    ("E. Europe Standard Time", "Europe/Chisinau"),
    ("E. South America Standard Time", "America/Sao_Paulo"),
    ("Easter Island Standard Time", "Pacific/Easter"),
    ("Eastern Standard Time", "America/New_York"),
    ("Eastern Standard Time (Mexico)", "America/Cancun"),
    ("Egypt Standard Time", "Africa/Cairo"),
    ("Ekaterinburg Standard Time", "Asia/Yekaterinburg"),
    ("FLE Standard Time", "Europe/Kiev"),
    ("Fiji Standard Time", "Pacific/Fiji"),
    ("GMT Standard Time", "Europe/London"),
    ("GTB Standard Time", "Europe/Bucharest"),
    ("Georgian Standard Time", "Asia/Tbilisi"),
    ("Greenland Standard Time", "America/Godthab"),
    ("Greenwich Standard Time", "Atlantic/Reykjavik"),
    ("Haiti Standard Time", "America/Port-au-Prince"),
    ("Hawaiian Standard Time", "Pacific/Honolulu"),
    ("India Standard Time", "Asia/Calcutta"),
    ("Iran Standard Time", "Asia/Tehran"),
    ("Israel Standard Time", "Asia/Jerusalem"),
    ("Jordan Standard Time", "Asia/Amman"),
    ("Kaliningrad Standard Time", "Europe/Kaliningrad"),
    ("Korea Standard Time", "Asia/Seoul"),
    ("Libya Standard Time", "Africa/Tripoli"),
    ("Line Islands Standard Time", "Pacific/Kiritimati"),
    ("Lord Howe Standard Time", "Australia/Lord_Howe"),
    ("Magadan Standard Time", "Asia/Magadan"),
    ("Magallanes Standard Time", "America/Punta_Arenas"),
    ("Marquesas Standard Time", "Pacific/Marquesas"),
    ("Mauritius Standard Time", "Indian/Mauritius"),
    ("Middle East Standard Time", "Asia/Beirut"),
    ("Montevideo Standard Time", "America/Montevideo"),
    ("Morocco Standard Time", "Africa/Casablanca"),
    ("Mountain Standard Time", "America/Denver"),
    ("Mountain Standard Time (Mexico)", "America/Mazatlan"),
    ("Myanmar Standard Time", "Asia/Rangoon"),
    ("N. Central Asia Standard Time", "Asia/Novosibirsk"),
    ("Namibia Standard Time", "Africa/Windhoek"),
    ("Nepal Standard Time", "Asia/Katmandu"),
    ("New Zealand Standard Time", "Pacific/Auckland"),
    ("Newfoundland Standard Time", "America/St_Johns"),
    ("Norfolk Standard Time", "Pacific/Norfolk"),
    ("North Asia East Standard Time", "Asia/Irkutsk"),
    ("North Asia Standard Time", "Asia/Krasnoyarsk"),
    ("North Korea Standard Time", "Asia/Pyongyang"),
    ("Omsk Standard Time", "Asia/Omsk"),
    ("Pacific SA Standard Time", "America/Santiago"),
    ("Pacific Standard Time", "America/Los_Angeles"),
    ("Pacific Standard Time (Mexico)", "America/Tijuana"),
    ("Pakistan Standard Time", "Asia/Karachi"),
    ("Paraguay Standard Time", "America/Asuncion"),
    ("Qyzylorda Standard Time", "Asia/Qyzylorda"),
    ("Romance Standard Time", "Europe/Paris"),
    ("Russia Time Zone 10", "Asia/Srednekolymsk"),
    ("Russia Time Zone 11", "Asia/Kamchatka"),
    ("Russia Time Zone 3", "Europe/Samara"),
    ("Russian Standard Time", "Europe/Moscow"),
    ("SA Eastern Standard Time", "America/Cayenne"),
    ("SA Pacific Standard Time", "America/Bogota"),
    ("SA Western Standard Time", "America/La_Paz"),
    ("SE Asia Standard Time", "Asia/Bangkok"),
    ("Saint Pierre Standard Time", "America/Miquelon"),
    ("Sakhalin Standard Time", "Asia/Sakhalin"),
    ("Samoa Standard Time", "Pacific/Apia"),
    ("Sao Tome Standard Time", "Africa/Sao_Tome"),
    ("Saratov Standard Time", "Europe/Saratov"),
    ("Singapore Standard Time", "Asia/Singapore"),
    ("South Africa Standard Time", "Africa/Johannesburg"),
    ("South Sudan Standard Time", "Africa/Juba"),
    ("Sri Lanka Standard Time", "Asia/Colombo"),
    ("Sudan Standard Time", "Africa/Khartoum"),
    ("Syria Standard Time", "Asia/Damascus"),
    ("Taipei Standard Time", "Asia/Taipei"),
    ("Tasmania Standard Time", "Australia/Hobart"),
    ("Tocantins Standard Time", "America/Araguaina"),
    ("Tokyo Standard Time", "Asia/Tokyo"),
    ("Tomsk Standard Time", "Asia/Tomsk"),
    ("Tonga Standard Time", "Pacific/Tongatapu"),
    ("Transbaikal Standard Time", "Asia/Chita"),
    ("Turkey Standard Time", "Europe/Istanbul"),
    ("Turks And Caicos Standard Time", "America/Grand_Turk"),
    ("US Eastern Standard Time", "America/Indianapolis"),
    ("US Mountain Standard Time", "America/Phoenix"),
    ("UTC", "Etc/UTC"),
    ("UTC+12", "Etc/GMT-12"),
    ("UTC+13", "Etc/GMT-13"),
    ("UTC-02", "Etc/GMT+2"),
    ("UTC-08", "Etc/GMT+8"),
    ("UTC-09", "Etc/GMT+9"),
    ("UTC-11", "Etc/GMT+11"),
    ("Ulaanbaatar Standard Time", "Asia/Ulaanbaatar"),
    ("Venezuela Standard Time", "America/Caracas"),
    ("Vladivostok Standard Time", "Asia/Vladivostok"),
    ("Volgograd Standard Time", "Europe/Volgograd"),
    ("W. Australia Standard Time", "Australia/Perth"),
    ("W. Central Africa Standard Time", "Africa/Lagos"),
    ("W. Europe Standard Time", "Europe/Berlin"),
    ("W. Mongolia Standard Time", "Asia/Hovd"),
    ("West Asia Standard Time", "Asia/Tashkent"),
    ("West Bank Standard Time", "Asia/Hebron"),
    ("West Pacific Standard Time", "Pacific/Port_Moresby"),
    ("Yakutsk Standard Time", "Asia/Yakutsk"),
    ("Yukon Standard Time", "America/Whitehorse"),
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_names_are_in_order_and_each_is_a_zone() {
        assert!(ZONES.windows(2).all(|two| two[0].0 < two[1].0), "looked up by halving");
        for (windows, name) in ZONES {
            assert!(TimeZone::get(name).is_ok(), "{windows}: {name}");
        }
    }

    #[test]
    fn a_zone_without_summer_time_and_one_that_has_ended_it() {
        let half = |daylight, to, start: &str, rule: &str| Half {
            daylight,
            to: offset(to),
            start: start.into(),
            rule: rule.into(),
        };
        let at = |zone: &TimeZone, day: &str| {
            let day: jiff::civil::Date = day.parse().unwrap();
            day.at(12, 0, 0, 0).to_zoned_datetime(zone.clone()).unwrap().offset().seconds() / 60
        };
        // Exchange writes both halves for Turkey, the same.
        let turkey = [half(false, "+0300", "16010101T000000", ""), half(true, "+0300", "16010101T000000", "")];
        assert_eq!(at(&of_file(&turkey).unwrap(), "2026-07-01"), 180);
        let ended = [
            half(true, "+0300", "20070325T030000", "FREQ=YEARLY;UNTIL=20100328T010000Z;BYMONTH=3;BYDAY=-1SU"),
            half(false, "+0300", "20160907T000000", ""),
        ];
        assert_eq!(at(&of_file(&ended).unwrap(), "2026-01-01"), 180);
        // New York, written as Exchange does.
        let york = [
            half(false, "-0500", "16010101T020000", "FREQ=YEARLY;INTERVAL=1;BYDAY=1SU;BYMONTH=11"),
            half(true, "-0400", "16010101T020000", "FREQ=YEARLY;INTERVAL=1;BYDAY=2SU;BYMONTH=3"),
        ];
        let york = of_file(&york).unwrap();
        assert_eq!((at(&york, "2026-07-01"), at(&york, "2026-12-01")), (-240, -300));
        // Half an hour west of UTC, on both sides of zero.
        assert_eq!((west(-1800), west(1800), west(20700)), ("0:30".into(), "-0:30".into(), "-5:45".into()));
    }
}
