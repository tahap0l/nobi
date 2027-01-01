//! Reads another program's calendar (RFC 5545) for the days asked for: what is on, when, and where its meeting
//! is. Nothing else of it is kept. Written for what Google, Outlook, iCloud, Proton, Fastmail and Nextcloud
//! publish, and lenient with the rest: an event that can't be read is left out, and never costs the others.

use std::collections::{HashMap, HashSet};

use jiff::civil::{time, Date, DateTime, Time};
use jiff::tz::TimeZone;
use jiff::{Span, Timestamp, ToSpan};

use super::rules::Rule;
use super::zones::{offset, Half, Zones};

#[derive(Debug, Clone, PartialEq)]
pub struct Event {
    /// The one thing it is called in every calendar it stands in.
    pub uid: String,
    pub title: String,
    /// Local wall-clock times on this computer; at midnight for an event of whole days.
    pub start: DateTime,
    pub end: DateTime,
    pub all_day: bool,
    pub place: String,
    /// Where its meeting is held, if that is a place Nobi opens (`meeting::place`).
    pub link: Option<String>,
    /// The calendar says that it takes no time.
    pub free: bool,
    /// Somebody else is asked to it.
    pub others: bool,
}

#[derive(Debug, Default)]
pub struct Found {
    pub name: String,
    pub events: Vec<Event>,
}

/// More than any calendar of a person has in the weeks shown.
const MOST: usize = 2_000;
/// As much of a title or a place as is ever shown.
const LONGEST: usize = 200;

// ── Its lines ────────────────────────────────────────────────────────────────

#[derive(Default, Clone)]
struct Line {
    name: String,
    params: Vec<(String, String)>,
    value: String,
}

impl Line {
    fn param(&self, name: &str) -> Option<&str> {
        self.params.iter().find(|(n, _)| n == name).map(|(_, v)| v.as_str())
    }
}

/// The lines with the folded ones put together again: on bytes, because old Exchange servers fold in the middle
/// of a letter.
fn unfold(bytes: &[u8]) -> Vec<String> {
    let bytes = bytes.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(bytes);
    let mut out: Vec<Vec<u8>> = Vec::new();
    for raw in bytes.split(|b| *b == b'\n') {
        let line = raw.strip_suffix(b"\r").unwrap_or(raw);
        match (line.first(), out.last_mut()) {
            (Some(b' ' | b'\t'), Some(last)) => last.extend_from_slice(&line[1..]),
            _ => out.push(line.to_vec()),
        }
    }
    out.into_iter().filter(|l| !l.is_empty()).map(|l| String::from_utf8_lossy(&l).into_owned()).collect()
}

/// `NAME;PARAM=value;PARAM="a:b":value`.
fn line(text: &str) -> Option<Line> {
    let mut quoted = false;
    let mut cuts = Vec::new();
    let mut colon = None;
    for (i, c) in text.char_indices() {
        match c {
            '"' => quoted = !quoted,
            ';' if !quoted => cuts.push(i),
            ':' if !quoted => {
                colon = Some(i);
                break;
            }
            _ => {}
        }
    }
    let colon = colon?;
    let mut parts = Vec::new();
    let mut from = 0;
    for cut in cuts.into_iter().chain([colon]) {
        parts.push(&text[from..cut]);
        from = cut + 1;
    }
    let mut parts = parts.into_iter();
    let name = parts.next()?.trim().to_ascii_uppercase();
    let params = parts
        .filter_map(|p| p.split_once('='))
        .map(|(n, v)| (n.trim().to_ascii_uppercase(), v.trim().trim_matches('"').to_string()))
        .collect();
    Some(Line { name, params, value: text[colon + 1..].to_string() })
}

/// TEXT as it was meant: "\n", "\,", "\;", "\\".
fn plain(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    let mut chars = value.chars();
    while let Some(c) = chars.next() {
        match c {
            '\\' => match chars.next() {
                Some('n' | 'N') => out.push('\n'),
                Some(c) => out.push(c),
                None => {}
            },
            c => out.push(c),
        }
    }
    out
}

/// A title or a place on one line. It is a stranger's text (anybody can send an invitation), so no control
/// characters and none that turn the direction of what stands behind them, and no more than is shown.
fn on_one_line(text: &str) -> String {
    let turns =
        |c: char| matches!(c, '\u{200E}' | '\u{200F}' | '\u{061C}' | '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}');
    let words: String = text.chars().map(|c| if c.is_control() { ' ' } else { c }).filter(|c| !turns(*c)).collect();
    words.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(LONGEST).collect()
}

// ── Its times ────────────────────────────────────────────────────────────────

/// A DTSTART, EXDATE …: a day, or a time in some zone.
#[derive(Clone, Debug)]
struct When {
    at: DateTime,
    day: bool,
    zone: TimeZone,
}

impl When {
    fn instant(&self) -> Option<Timestamp> {
        instant(self.at, &self.zone)
    }
}

/// A time a clock never shows (summer time began) is an hour later, one it shows twice is the first.
fn instant(at: DateTime, zone: &TimeZone) -> Option<Timestamp> {
    zone.to_ambiguous_zoned_datetime(at).compatible().ok().map(|z| z.timestamp())
}

fn when(value: &str, zone: impl Fn() -> TimeZone) -> Option<When> {
    let v = value.trim();
    let n = |a: usize, b: usize| v.get(a..b)?.parse::<i16>().ok();
    let small = |a: usize, b: usize| i8::try_from(n(a, b)?).ok();
    let day = Date::new(n(0, 4)?, small(4, 6)?, small(6, 8)?).ok()?;
    let Some(clock) = v.get(8..).filter(|c| c.starts_with('T')) else {
        return Some(When { at: day.to_datetime(Time::midnight()), day: true, zone: zone() });
    };
    // A leap second is the one before it.
    let time = Time::new(small(9, 11)?, small(11, 13)?, small(13, 15).unwrap_or(0).min(59), 0).ok()?;
    let zone = if clock.ends_with('Z') { TimeZone::UTC } else { zone() };
    Some(When { at: day.to_datetime(time), day: false, zone })
}

/// "PT1H30M", "P1D", "-PT15M" in seconds.
fn duration(value: &str) -> Option<i64> {
    let v = value.trim();
    let (sign, v) = match v.strip_prefix('-') {
        Some(rest) => (-1, rest),
        None => (1, v.trim_start_matches('+')),
    };
    let (mut total, mut number, mut clock) = (0i64, 0i64, false);
    for c in v.strip_prefix('P')?.chars() {
        let unit = match (c, clock) {
            ('0'..='9', _) => {
                number = number.checked_mul(10)?.checked_add(i64::from(c as u8 - b'0'))?;
                continue;
            }
            ('T', _) => {
                clock = true;
                continue;
            }
            ('W', _) => 604_800,
            ('D', _) => 86_400,
            ('H', _) => 3_600,
            ('M', true) => 60,
            ('S', _) => 1,
            _ => return None,
        };
        total = total.checked_add(number.checked_mul(unit)?)?;
        number = 0;
    }
    Some(sign * total)
}

// ── Its events ───────────────────────────────────────────────────────────────

/// A VEVENT as it is written.
#[derive(Default)]
struct Raw {
    lines: Vec<Line>,
}

impl Raw {
    fn all<'a>(&'a self, name: &'a str) -> impl Iterator<Item = &'a Line> {
        self.lines.iter().filter(move |l| l.name == name)
    }
    fn get(&self, name: &str) -> Option<&Line> {
        self.lines.iter().find(|l| l.name == name)
    }
    fn is(&self, name: &str, value: &str) -> bool {
        self.get(name).is_some_and(|l| l.value.trim().eq_ignore_ascii_case(value))
    }
    fn text(&self, name: &str) -> String {
        self.get(name).map(|l| plain(&l.value)).unwrap_or_default().trim().to_string()
    }
    fn when(&self, name: &str, zones: &Zones) -> Option<When> {
        let l = self.get(name)?;
        when(&l.value, || zones.get(l.param("TZID")))
    }
    fn whens<'a>(&'a self, name: &'a str, zones: &'a Zones) -> impl Iterator<Item = When> + 'a {
        self.all(name).flat_map(move |l| {
            let one = move |v: &'a str| when(v.split('/').next().unwrap_or(v), || zones.get(l.param("TZID")));
            l.value.split(',').filter_map(one)
        })
    }

    /// Whether anybody but its owner is asked to it, or asks. Where nobody says whose calendar it is, one of them is the owner.
    fn is_with_others(&self, owner: Option<&str>) -> bool {
        let of = |line: &Line| line.value.trim().to_ascii_lowercase();
        let mut all: HashSet<String> = self.all("ATTENDEE").chain(self.all("ORGANIZER")).map(of).collect();
        all.remove(&format!("mailto:{}", owner.unwrap_or_default()));
        all.len() > usize::from(owner.is_none())
    }

    /// Called off, or its owner has said no: Google's calendars keep what was declined.
    fn is_off(&self, owner: Option<&str>) -> bool {
        self.is("STATUS", "CANCELLED")
            || owner.is_some_and(|owner| {
                self.all("ATTENDEE").any(|who| {
                    who.param("PARTSTAT").is_some_and(|said| said.eq_ignore_ascii_case("DECLINED"))
                        && who.value.trim().to_ascii_lowercase().strip_prefix("mailto:") == Some(owner)
                })
            })
    }

    /// How long it lasts, in seconds.
    fn length(&self, start: &When, zones: &Zones) -> i64 {
        let to_end = |end: When| {
            if start.day {
                return Some(i64::from(start.at.date().until(end.at.date()).ok()?.get_days()) * 86_400);
            }
            Some(end.instant()?.as_second() - start.instant()?.as_second())
        };
        let said = self.when("DTEND", zones).and_then(to_end);
        let length = said.or_else(|| duration(&self.get("DURATION")?.value)).unwrap_or(0).clamp(0, 400 * 86_400);
        if start.day {
            length.max(86_400)
        } else {
            length
        }
    }

    fn meeting(&self) -> Option<String> {
        const SAYS: [&str; 7] = [
            "X-GOOGLE-CONFERENCE",
            "CONFERENCE",
            "X-MICROSOFT-SKYPETEAMSMEETINGURL",
            "X-MICROSOFT-ONLINEMEETINGCONFLINK",
            "URL",
            "LOCATION",
            "DESCRIPTION",
        ];
        SAYS.iter().flat_map(|name| self.all(name)).find_map(|l| super::meeting::find(&plain(&l.value)))
    }

    /// Where it is, unless that is only the address of its meeting.
    fn place(&self) -> String {
        let place = on_one_line(&self.text("LOCATION"));
        if place.starts_with("https://") || place.starts_with("http://") {
            return String::new();
        }
        place
    }
}

/// What the file holds, before anything is made of it.
#[derive(Default)]
struct File {
    name: String,
    zones: HashMap<String, Vec<Half>>,
    events: Vec<Raw>,
}

/// None: it is no calendar.
fn open(bytes: &[u8]) -> Option<File> {
    let mut file = File::default();
    let mut path: Vec<String> = Vec::new();
    let (mut zone_id, mut half) = (String::new(), None::<Half>);
    let mut calendar = false;
    for text in unfold(bytes) {
        let Some(l) = line(&text) else { continue };
        match (l.name.as_str(), path.last().map_or("", String::as_str)) {
            ("BEGIN", _) => {
                let kind = l.value.trim().to_ascii_uppercase();
                calendar |= kind == "VCALENDAR";
                match kind.as_str() {
                    "VEVENT" => file.events.push(Raw::default()),
                    "VTIMEZONE" => zone_id.clear(),
                    "STANDARD" | "DAYLIGHT" => half = Some(Half { daylight: kind == "DAYLIGHT", ..Half::default() }),
                    _ => {}
                }
                path.push(kind);
            }
            ("END", _) => {
                let kind = l.value.trim().to_ascii_uppercase();
                if let Some(h) = half.take_if(|_| kind == "STANDARD" || kind == "DAYLIGHT") {
                    file.zones.entry(zone_id.clone()).or_default().push(h);
                }
                if let Some(n) = path.iter().rposition(|p| *p == kind) {
                    path.truncate(n);
                }
            }
            (_, "VEVENT") => {
                if let Some(raw) = file.events.last_mut() {
                    raw.lines.push(l);
                }
            }
            ("TZID", "VTIMEZONE") => zone_id = l.value.trim().to_string(),
            (name, "STANDARD" | "DAYLIGHT") => {
                let Some(h) = half.as_mut() else { continue };
                match name {
                    "TZOFFSETTO" => h.to = offset(&l.value),
                    "DTSTART" => h.start = l.value.trim().to_string(),
                    "RRULE" => h.rule = l.value.trim().to_ascii_uppercase(),
                    _ => {}
                }
            }
            ("X-WR-CALNAME" | "NAME", "VCALENDAR") if file.name.is_empty() => {
                file.name = on_one_line(&plain(&l.value));
            }
            _ => {}
        }
    }
    calendar.then_some(file)
}

/// Single days of a series that were moved, renamed or called off, by the series and the time they were to be.
/// Many programs find them by that alone, and a meeting that was moved shows twice.
#[derive(Default)]
struct Moved {
    at: HashSet<(String, Timestamp)>,
    days: HashSet<(String, Date)>,
}

/// What the calendar in `bytes` has between two moments of this computer's clock. `owner`: whose calendar it is,
/// as a mail address in small letters, where that is known. None: it is no calendar.
pub fn read(bytes: &[u8], from: DateTime, to: DateTime, local: &TimeZone, owner: Option<&str>) -> Option<Found> {
    let file = open(bytes)?;
    let mut found = Found { name: file.name, events: Vec::new() };
    let zones = Zones::new(file.zones, local.clone());
    let mut moved = Moved::default();
    for raw in &file.events {
        let Some(was) = raw.when("RECURRENCE-ID", &zones) else { continue };
        if was.day {
            moved.days.insert((raw.text("UID"), was.at.date()));
        } else if let Some(at) = was.instant() {
            moved.at.insert((raw.text("UID"), at));
        }
    }
    for raw in file.events.iter().filter(|raw| !raw.is_off(owner)) {
        found.events.extend(times(raw, from, to, local, &zones, &moved, owner).unwrap_or_default());
        if found.events.len() >= MOST {
            found.events.truncate(MOST);
            break;
        }
    }
    found.events.sort_by(|a, b| (a.start, !a.all_day, &a.title).cmp(&(b.start, !b.all_day, &b.title)));
    Some(found)
}

/// An event as often as it is on in those days. None: it says no time that can be read.
fn times(
    raw: &Raw,
    from: DateTime,
    to: DateTime,
    local: &TimeZone,
    zones: &Zones,
    moved: &Moved,
    owner: Option<&str>,
) -> Option<Vec<Event>> {
    let start = raw.when("DTSTART", zones)?;
    let span = Span::new().seconds(raw.length(&start, zones));
    let uid = raw.text("UID");
    // One day of a series, told on its own.
    let single = raw.get("RECURRENCE-ID").is_some();
    // In the event's own zone the days asked for begin and end at another hour: a day more on both sides.
    let (low, high) = (from.checked_sub(span).ok()?.checked_sub(1.day()).ok()?, to.checked_add(1.day()).ok()?);
    let within = |at: &DateTime| *at >= low && *at < high;

    let mut starts = match raw.get("RRULE").filter(|_| !single).and_then(|l| Rule::read(&l.value)) {
        Some(rule) => {
            // UNTIL is UTC for a time and a day for a day; written as a day for a time, that day is in it.
            let last = |u: When| match (u.day, start.day) {
                (true, false) => u.at.date().to_datetime(time(23, 59, 59, 0)),
                (true, true) => u.at,
                (false, _) => u.instant().map_or(u.at, |i| i.to_zoned_datetime(start.zone.clone()).datetime()),
            };
            let until = rule.until.as_deref().and_then(|u| when(u, || start.zone.clone())).map(last);
            rule.starts(start.at, until, low, high, MOST)
        }
        None => Some(start.at).into_iter().filter(within).collect(),
    };
    if !single {
        starts.extend(raw.whens("RDATE", zones).map(|r| r.at).filter(within));
        starts.sort();
        starts.dedup();
    }
    let (mut gone_days, mut gone_at) = (HashSet::new(), HashSet::new());
    for gone in raw.whens("EXDATE", zones) {
        if gone.day {
            gone_days.insert(gone.at.date());
        } else {
            gone_at.extend(gone.instant());
        }
    }

    let event = Event {
        title: on_one_line(&raw.text("SUMMARY")),
        start: start.at,
        end: start.at,
        all_day: start.day,
        place: raw.place(),
        link: raw.meeting(),
        others: raw.is_with_others(owner),
        free: raw.is("TRANSP", "TRANSPARENT") || raw.is("X-MICROSOFT-CDO-BUSYSTATUS", "FREE"),
        uid,
    };
    let mut events = Vec::new();
    for at in starts {
        let moment = instant(at, &start.zone);
        let gone = gone_days.contains(&at.date())
            || moment.is_some_and(|m| gone_at.contains(&m) || moved.at.contains(&(event.uid.clone(), m)))
            || (start.day && moved.days.contains(&(event.uid.clone(), at.date())));
        if gone && !single {
            continue;
        }
        // Whole days are the same everywhere.
        let begins = match moment {
            Some(moment) if !start.day => moment.to_zoned_datetime(local.clone()).datetime(),
            _ => at,
        };
        let ends = begins.checked_add(span).unwrap_or(begins);
        if begins >= to || ends < from || (ends == from && begins < from) {
            continue;
        }
        events.push(Event { start: begins, end: ends, ..event.clone() });
    }
    Some(events)
}

#[cfg(test)]
mod tests {
    use super::*;
    use jiff::civil::date;

    fn istanbul() -> TimeZone {
        TimeZone::get("Europe/Istanbul").unwrap()
    }

    fn midnight(d: Date) -> DateTime {
        d.to_datetime(Time::midnight())
    }

    fn found(events: &str, from: Date, to: Date) -> Vec<String> {
        let text =
            format!("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n{}\r\nEND:VCALENDAR\r\n", events.trim().replace('\n', "\r\n"));
        shown(text.as_bytes(), from, to, None)
    }

    fn shown(bytes: &[u8], from: Date, to: Date, owner: Option<&str>) -> Vec<String> {
        let one = |e: Event| {
            let at =
                if e.all_day { e.start.date().to_string() } else { e.start.strftime("%Y-%m-%d %H:%M").to_string() };
            let link = e.link.and_then(|link| super::super::meeting::place(&link)).map(|p| format!(" [{p}]"));
            format!("{at} {}{}{}", e.title, if e.free { " (free)" } else { "" }, link.unwrap_or_default())
        };
        let found = read(bytes, midnight(from), midnight(to), &istanbul(), owner).unwrap();
        found.events.into_iter().map(one).collect()
    }

    /// Files as the services write them; what stands here is what `recurring-ical-events` makes of them, too.
    #[test]
    fn the_calendars_people_have() {
        let days = (date(2026, 12, 23), date(2027, 1, 6));
        let file = |name: &str| {
            let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/calendars").join(name);
            shown(&std::fs::read(path).unwrap(), days.0, days.1, None)
        };
        assert_eq!(
            file("google.ics"),
            [
                "2026-12-23 17:00 Stand-up (moved to the afternoon) [Google Meet]",
                "2026-12-24 09:30 Diş hekimi",
                "2026-12-30 11:00 Stand-up [Google Meet]",
                "2026-12-31 Yılbaşı tatili (free)",
                "2027-01-01 11:00 Stand-up [Google Meet]",
                "2027-01-04 11:00 Stand-up [Google Meet]",
            ]
        );
        assert_eq!(
            file("outlook.ics"),
            [
                "2026-12-28 10:00 Haftalık plan",
                "2026-12-29 11:00 Custom zone name",
                "2026-12-29 20:00 Zone without a definition",
                "2026-12-30 Free/busy only: Busy",
            ]
        );
        assert_eq!(
            file("icloud.ics"),
            [
                "2026-12-24 19:00 Pilates",
                "2026-12-26 19:00 Pilates",
                "2026-12-31 19:00 Pilates",
                "2026-12-31 20:00 Yılbaşı [Zoom]",
                "2027-01-05 Annemin doğum günü",
            ]
        );
    }

    /// What is wrong or rare in a file costs its own event a little, and no other anything. (No service writes a
    /// change for "this and all that follow" into one series, they begin a second one: here it moves the one day.)
    #[test]
    fn the_odd_ones_are_read_as_well_as_they_can_be() {
        let file = include_bytes!("../../../../tests/fixtures/calendars/quirks.ics");
        assert_eq!(
            shown(file, date(2026, 12, 24), date(2026, 12, 26), None),
            [
                "2026-12-24 08:00 Every day for twenty-two years",
                "2026-12-24 12:00 Floating time",
                "2026-12-24 12:00 INTERVAL=0",
                "2026-12-24 12:30 A rule nobody knows",
                "2026-12-24 14:00 A zone nobody knows",
                "2026-12-24 16:00 UNTIL is a day, DTSTART a time",
                "2026-12-24 18:00 Series",
                "2026-12-24 20:00 An exception without its series",
                "2026-12-25 08:00 Every day for twenty-two years",
                "2026-12-25 10:00 EXDATE in UTC, two in a line",
                "2026-12-25 11:30 EXDATE as a day on an event with a time",
                "2026-12-25 12:00 INTERVAL=0",
                "2026-12-25 16:00 UNTIL is a day, DTSTART a time",
                "2026-12-25 19:00 Series, later from here on",
            ]
        );
    }

    #[test]
    fn a_moved_day_of_a_series_shows_once_whatever_its_sequence() {
        let got = found(
            "BEGIN:VEVENT\nUID:a\nSEQUENCE:0\nSUMMARY:Stand-up\nDTSTART;TZID=Europe/Berlin:20261221T090000\nDTEND;TZID=Europe/Berlin:20261221T093000\nRRULE:FREQ=DAILY;COUNT=4\nEND:VEVENT\n\
             BEGIN:VEVENT\nUID:a\nSEQUENCE:3\nSUMMARY:Stand-up later\nRECURRENCE-ID:20261222T080000Z\nDTSTART;TZID=Europe/Berlin:20261222T150000\nEND:VEVENT\n\
             BEGIN:VEVENT\nUID:a\nSTATUS:CANCELLED\nRECURRENCE-ID;TZID=Europe/Berlin:20261223T090000\nDTSTART;TZID=Europe/Berlin:20261223T090000\nEND:VEVENT",
            date(2026, 12, 21),
            date(2026, 12, 31),
        );
        assert_eq!(got, ["2026-12-21 11:00 Stand-up", "2026-12-22 17:00 Stand-up later", "2026-12-24 11:00 Stand-up"]);
    }

    #[test]
    fn a_series_of_another_event_at_the_same_time_is_left_alone() {
        let got = found(
            "BEGIN:VEVENT\nUID:a\nSUMMARY:A\nDTSTART:20261221T060000Z\nRRULE:FREQ=DAILY;COUNT=2\nEND:VEVENT\n\
             BEGIN:VEVENT\nUID:b\nSUMMARY:B\nDTSTART:20261221T060000Z\nRRULE:FREQ=DAILY;COUNT=2\nEND:VEVENT\n\
             BEGIN:VEVENT\nUID:b\nSUMMARY:B moved\nRECURRENCE-ID:20261222T060000Z\nDTSTART:20261222T100000Z\nEND:VEVENT",
            date(2026, 12, 21),
            date(2026, 12, 23),
        );
        assert_eq!(got, ["2026-12-21 09:00 A", "2026-12-21 09:00 B", "2026-12-22 09:00 A", "2026-12-22 13:00 B moved"]);
    }

    #[test]
    fn who_else_is_asked_to_it_makes_it_an_appointment_with_others() {
        let (ayse, ali) = ("mailto:ayse@example.com", "MAILTO:Ali@example.com");
        let others = |who: &[(&str, &str)], owner: Option<&str>| {
            let who: String = who.iter().map(|(what, who)| format!("{what};CN=x:{who}\n")).collect();
            let file = format!(
                "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:1\nDTSTART:20261221T060000Z\n{who}END:VEVENT\nEND:VCALENDAR\n"
            );
            let (from, to) = (midnight(date(2026, 12, 21)), midnight(date(2026, 12, 22)));
            read(file.as_bytes(), from, to, &istanbul(), owner).unwrap().events[0].others
        };
        let own = Some("ayse@example.com");
        assert!(!others(&[], own) && !others(&[], None), "a dentist's hour, written down by oneself");
        assert!(!others(&[("ORGANIZER", ayse), ("ATTENDEE", ayse)], own), "nobody but her");
        assert!(others(&[("ORGANIZER", ayse), ("ATTENDEE", ali)], own) && others(&[("ORGANIZER", ali)], own));
        // Of whom nobody says who it is, one is the owner.
        assert!(!others(&[("ORGANIZER", ayse), ("ATTENDEE", ayse)], None));
        assert!(others(&[("ORGANIZER", ayse), ("ATTENDEE", ali)], None));
    }

    #[test]
    fn what_its_owner_has_declined_is_not_shown() {
        let said = |day: u8, partstat: &str| {
            format!(
                "BEGIN:VEVENT\nUID:{day}\nSUMMARY:{partstat}\nDTSTART:202612{day}T060000Z\n\
                 ATTENDEE;CN=Ali;PARTSTAT=DECLINED:mailto:ali@example.com\n\
                 ATTENDEE;CN=Ayse;PARTSTAT={partstat}:MAILTO:Ayse@example.com\nEND:VEVENT\n"
            )
        };
        let file = format!("BEGIN:VCALENDAR\n{}{}END:VCALENDAR\n", said(21, "DECLINED"), said(22, "ACCEPTED"));
        let days = (date(2026, 12, 21), date(2026, 12, 23));
        assert_eq!(shown(file.as_bytes(), days.0, days.1, Some("ayse@example.com")), ["2026-12-22 09:00 ACCEPTED"]);
        assert_eq!(shown(file.as_bytes(), days.0, days.1, None).len(), 2, "nobody knows whose it is");
    }

    #[test]
    fn zones_by_windows_names_and_by_the_file_itself() {
        // Summer in Berlin and winter: 13:00 there is 14:00 and 15:00 here.
        let own = |id: &str| {
            format!(
            "BEGIN:VTIMEZONE\nTZID:{id}\nBEGIN:STANDARD\nDTSTART:16010101T030000\nTZOFFSETFROM:+0200\nTZOFFSETTO:+0100\nRRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10\nEND:STANDARD\n\
             BEGIN:DAYLIGHT\nDTSTART:16010101T020000\nTZOFFSETFROM:+0100\nTZOFFSETTO:+0200\nRRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3\nEND:DAYLIGHT\nEND:VTIMEZONE\n")
        };
        let event = |id: &str| {
            format!("BEGIN:VEVENT\nUID:a\nSUMMARY:x\nDTSTART;TZID={id}:20261013T130000\nRRULE:FREQ=MONTHLY;BYDAY=2TU\nEXDATE;TZID={id}:20261208T130000\nEND:VEVENT")
        };
        let want = ["2026-10-13 14:00 x", "2026-11-10 15:00 x", "2027-01-12 15:00 x"];
        let days = (date(2026, 10, 1), date(2027, 2, 1));
        assert_eq!(found(&event("W. Europe Standard Time"), days.0, days.1), want);
        assert_eq!(
            found(&format!("{}{}", own("Customized Time Zone"), event("Customized Time Zone")), days.0, days.1),
            want
        );
        assert_eq!(found(&event("/freeassociation.sourceforge.net/Europe/Berlin"), days.0, days.1), want);
        assert_eq!(found(&event("/mozilla.org/20050126_1/Europe/Berlin"), days.0, days.1), want);
        // A name that says only how far it is from UTC, and one that says nothing: this computer's clock.
        assert_eq!(
            found(&event("\"(UTC+01:00) Somewhere\""), date(2026, 11, 1), date(2026, 12, 1)),
            ["2026-11-10 15:00 x"]
        );
        assert_eq!(found(&event("Mars/Olympus"), date(2026, 11, 1), date(2026, 12, 1)), ["2026-11-10 13:00 x"]);
    }

    #[test]
    fn whole_days_stay_on_their_day_everywhere() {
        let got = found(
            "BEGIN:VEVENT\nUID:a\nSUMMARY:Birthday\nDTSTART;VALUE=DATE:20000229\nRRULE:FREQ=YEARLY\nEND:VEVENT\n\
             BEGIN:VEVENT\nUID:b\nSUMMARY:Trip\nDTSTART;VALUE=DATE:20280225\nDTEND;VALUE=DATE:20280301\nEND:VEVENT",
            date(2028, 2, 28),
            date(2028, 3, 2),
        );
        assert_eq!(got, ["2028-02-25 Trip", "2028-02-29 Birthday"], "a trip that has begun is on, too");
    }

    #[test]
    fn a_letter_folded_in_two_a_mark_at_the_start_and_plain_line_ends() {
        let mut file = b"\xEF\xBB\xBFBEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:a\nDTSTART:20261224T060000Z\nSUMMARY:Di\xC5\n \x9F hekimi\\, saat dokuz\nEND:VEVENT\nEND:VCALENDAR".to_vec();
        let days = (date(2026, 12, 24), date(2026, 12, 25));
        assert_eq!(shown(&file, days.0, days.1, None), ["2026-12-24 09:00 Diş hekimi, saat dokuz"]);
        file.truncate(40);
        assert!(shown(&file, days.0, days.1, None).is_empty(), "cut off in the middle of an event");
        assert!(read(b"<html>Sign in</html>", midnight(days.0), midnight(days.1), &istanbul(), None).is_none());
    }

    #[test]
    fn a_strangers_title_is_one_plain_line() {
        assert_eq!(
            on_one_line("Pay\u{202E}gnp.exe\u{202C} \n now\u{7}  or \u{2066}never\u{2069}"),
            "Paygnp.exe now or never"
        );
        assert_eq!(on_one_line(&"ş".repeat(500)).chars().count(), 200);
        let family = "Ailemle \u{1F468}\u{200D}\u{1F469}\u{200D}\u{1F467} akşam";
        assert_eq!(on_one_line(family), family, "a joiner inside an emoji stays");
    }

    #[test]
    fn a_link_is_not_a_place() {
        let raw = |place: &str| Raw { lines: vec![line(&format!("LOCATION:{place}")).unwrap()] };
        assert_eq!(raw("https://us02web.zoom.us/j/1").place(), "");
        assert_eq!(raw("Kadıköy\\nİstanbul").place(), "Kadıköy İstanbul");
    }
}
