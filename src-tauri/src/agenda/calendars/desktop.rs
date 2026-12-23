//! The calendars GNOME keeps (Evolution Data Server): its own, the birthdays of its address book, and those of the
//! accounts the desktop is signed in to. They are asked for over the session bus, without an address and without a
//! password, and only read. Where there is no such service, there is nothing to offer.
//!
//! dbus-rs panics on a name or a path that is none, which would end the app: what the bus says is checked first.

use std::collections::HashMap;
use std::time::Duration;

use dbus::arg::{PropMap, RefArg};
use dbus::blocking::Connection;
use dbus::strings::BusName;
use jiff::civil::DateTime;
use jiff::ToSpan;

use super::fetch::{Trouble, LARGEST};

/// Each has a number at its end that goes up with GNOME's editions ("…Sources5").
const SOURCES: &str = "org.gnome.evolution.dataserver.Sources";
const CALENDARS: &str = "org.gnome.evolution.dataserver.Calendar";
const SOURCE: &str = "org.gnome.evolution.dataserver.Source";
const FACTORY: &str = "org.gnome.evolution.dataserver.CalendarFactory";
const BUS: &str = "org.freedesktop.DBus";

const QUICK: Duration = Duration::from_secs(2);
/// It may have to be started first, or to fetch a calendar itself.
const SLOW: Duration = Duration::from_secs(20);

/// A calendar the desktop has.
#[derive(Debug, PartialEq)]
pub struct There {
    pub uid: String,
    pub name: String,
    /// The mail address of the account it belongs to, if any.
    pub owner: String,
}

pub fn calendars(lang: &str) -> Vec<There> {
    let ask = || -> Option<Vec<(String, String)>> {
        let bus = Connection::new_session().ok()?;
        let service = bus.with_proxy(service(&bus, SOURCES)?, "/org/gnome/evolution/dataserver/SourceManager", SLOW);
        type Objects = HashMap<dbus::Path<'static>, HashMap<String, PropMap>>;
        let (objects,): (Objects,) =
            service.method_call("org.freedesktop.DBus.ObjectManager", "GetManagedObjects", ()).ok()?;
        let said = |source: &PropMap, what: &str| Some(source.get(what)?.0.as_str()?.to_string());
        let sources = objects.values().filter_map(|object| object.get(SOURCE));
        Some(sources.filter_map(|source| Some((said(source, "UID")?, said(source, "Data")?))).collect())
    };
    offered(&ask().unwrap_or_default(), lang)
}

/// What a calendar has between two midnights, as a calendar's file.
pub fn read(uid: &str, (from, to): (DateTime, DateTime)) -> Result<Vec<u8>, Trouble> {
    let away = |_| Trouble::Away;
    let bus = Connection::new_session().map_err(away)?;
    let factory = bus.with_proxy(
        service(&bus, CALENDARS).ok_or(Trouble::Gone)?,
        "/org/gnome/evolution/dataserver/CalendarFactory",
        SLOW,
    );
    let (path, name): (String, String) = factory.method_call(FACTORY, "OpenCalendar", (uid,)).map_err(refused)?;
    let (Ok(path), Ok(name)) = (dbus::Path::new(path), BusName::new(name)) else { return Err(Trouble::Away) };
    // It is there for as long as this one connection stands.
    let calendar = bus.with_proxy(name, path, SLOW);
    let () = calendar.method_call(CALENDARS, "Open", ()).map_err(refused)?;
    let (parts,): (Vec<String>,) =
        calendar.method_call(CALENDARS, "GetObjectList", (within(from, to),)).map_err(refused)?;
    let _: Result<(), _> = calendar.method_call(CALENDARS, "Close", ());
    file(&parts)
}

/// No answer may be one the next time; a refusal says that there is no such calendar any more.
fn refused(err: dbus::Error) -> Trouble {
    let name = err.name().unwrap_or_default();
    if name.starts_with("org.freedesktop.DBus.Error.") {
        Trouble::Away
    } else {
        Trouble::Gone
    }
}

/// The highest edition of a service that can be started.
fn service(bus: &Connection, name: &str) -> Option<BusName<'static>> {
    let ask = bus.with_proxy(BUS, "/org/freedesktop/DBus", QUICK);
    let (names,): (Vec<String>,) = ask.method_call(BUS, "ListActivatableNames", ()).ok()?;
    BusName::new(newest(names, name)?).ok()
}

fn newest(names: Vec<String>, name: &str) -> Option<String> {
    let edition = |full: &String| full.strip_prefix(name)?.parse::<u32>().ok();
    names.into_iter().filter(|full| edition(full).is_some()).max_by_key(edition)
}

/// Its query, a day more at both ends: it counts in UTC.
fn within(from: DateTime, to: DateTime) -> String {
    let at = |day: DateTime| day.strftime("%Y%m%dT000000Z").to_string();
    let (from, to) = (at(from.saturating_sub(1.day())), at(to.saturating_add(1.day())));
    format!("(occur-in-time-range? (make-time \"{from}\") (make-time \"{to}\"))")
}

fn file(parts: &[String]) -> Result<Vec<u8>, Trouble> {
    if parts.iter().map(String::len).sum::<usize>() > LARGEST {
        return Err(Trouble::Large);
    }
    let parts: String = parts.iter().flat_map(|part| [part.trim_end(), "\r\n"]).collect();
    Ok(format!("BEGIN:VCALENDAR\r\n{parts}END:VCALENDAR\r\n").into_bytes())
}

/// The calendars among its sources that are switched on, by name. A source is its uid and a key file.
fn offered(sources: &[(String, String)], lang: &str) -> Vec<There> {
    let mail = |uid: &str| {
        let (_, data) = sources.iter().find(|(id, _)| id == uid)?;
        said(data, "Collection", "Identity").filter(|who| who.contains('@'))
    };
    let on = |data: &str| {
        let off = |part, key| said(data, part, key).as_deref() == Some("false");
        data.lines().any(|line| line.trim() == "[Calendar]")
            && !off("Data Source", "Enabled")
            && !off("Calendar", "Selected")
    };
    // "pt-BR" is "pt_BR" there.
    let own_name = format!("DisplayName[{}]", lang.replace('-', "_"));
    let one = |(uid, data): &(String, String)| {
        let name = said(data, "Data Source", &own_name);
        There {
            uid: uid.clone(),
            name: name.or_else(|| said(data, "Data Source", "DisplayName")).unwrap_or_else(|| uid.clone()),
            owner: said(data, "Data Source", "Parent").and_then(|parent| mail(&parent)).unwrap_or_default(),
        }
    };
    let mut there: Vec<There> = sources.iter().filter(|(_, data)| on(data)).map(one).collect();
    there.sort_by_key(|calendar| calendar.name.to_lowercase());
    there
}

/// What a key file says for `key` in `[part]`.
fn said(data: &str, part: &str, key: &str) -> Option<String> {
    let mut lines = data.lines().map(str::trim).skip_while(|line| *line != format!("[{part}]")).skip(1);
    let value = lines.by_ref().take_while(|line| !line.starts_with('[')).find_map(|line| {
        let (name, value) = line.split_once('=')?;
        (name.trim_end() == key).then_some(value.trim())
    })?;
    let plain = value.replace("\\s", " ").replace("\\\\", "\\").trim().to_string();
    Some(plain).filter(|value| !value.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;
    use jiff::civil::date;

    fn source(uid: &str, data: &str) -> (String, String) {
        (uid.into(), data.into())
    }

    #[test]
    fn the_calendars_that_are_switched_on_are_offered_by_name() {
        let sources = [
            source("local-stub", "\n[Data Source]\nDisplayName=On This Computer\nEnabled=true\n"),
            source(
                "system-calendar",
                "\n[Data Source]\nDisplayName[tr]=Kişisel\nDisplayName=Personal\nEnabled=true\nParent=local-stub\n\n[Calendar]\nBackendName=local\nColor=#62a0ea\nSelected=true\n",
            ),
            source("account", "[Data Source]\nDisplayName=ayse@example.com\n\n[Collection]\nIdentity=ayse@example.com\n"),
            source("work", "[Data Source]\nDisplayName=\\sWork\\sand more\nParent=account\n\n[Calendar]\nBackendName=google\n"),
            source("hidden", "[Data Source]\nDisplayName=Hidden\n[Calendar]\nSelected=false\n"),
            source("off", "[Data Source]\nDisplayName=Off\nEnabled=false\n[Calendar]\nSelected=true\n"),
            source("tasks", "[Data Source]\nDisplayName=Tasks\n[Task List]\nBackendName=local\n"),
        ];
        let there =
            |uid: &str, name: &str, owner: &str| There { uid: uid.into(), name: name.into(), owner: owner.into() };
        assert_eq!(
            offered(&sources, "tr"),
            [there("system-calendar", "Kişisel", ""), there("work", "Work and more", "ayse@example.com")]
        );
        assert_eq!(offered(&sources, "ja")[0].name, "Personal", "where it has no name in this language");
    }

    #[test]
    fn the_newest_edition_is_asked() {
        let names = ["Sources5", "Sources10", "SourcesX", "Calendar8", "Sources"].map(|n| format!("org.gnome.{n}"));
        assert_eq!(newest(names.to_vec(), "org.gnome.Sources").as_deref(), Some("org.gnome.Sources10"));
        assert_eq!(newest(names.to_vec(), "org.gnome.Tasks"), None, "no GNOME, nothing to offer");
    }

    #[test]
    fn its_parts_make_a_file_the_reader_knows() {
        let part = "BEGIN:VEVENT\r\nUID:a\r\nSUMMARY:Dentist\r\nDTSTART;TZID=/freeassociation.sourceforge.net/Europe/Istanbul:20261224T093000\r\nEND:VEVENT\r\n";
        let bytes = file(&[part.into(), part.replace("UID:a", "UID:b").trim_end().into()]).unwrap();
        let midnight = |day| date(2026, 12, day).to_datetime(jiff::civil::Time::midnight());
        let zone = jiff::tz::TimeZone::get("Europe/Istanbul").unwrap();
        let found = super::super::ics::read(&bytes, midnight(24), midnight(25), &zone, None).unwrap();
        assert_eq!(found.events.iter().map(|e| e.start.to_string()).collect::<Vec<_>>(), ["2026-12-24T09:30:00"; 2]);
        assert_eq!(file(&["x".repeat(LARGEST + 1)]), Err(Trouble::Large));
        assert_eq!(
            within(midnight(24), midnight(31)),
            r#"(occur-in-time-range? (make-time "20261223T000000Z") (make-time "20270101T000000Z"))"#
        );
    }

    /// Asks the service of this session. By hand, where one runs: `cargo test -- --ignored the_desktops_own`.
    #[test]
    #[ignore = "needs a session with GNOME's calendars"]
    fn the_desktops_own_calendars_are_read() {
        let day = |by: i64| super::super::today().saturating_add(by.days()).to_datetime(jiff::civil::Time::midnight());
        for calendar in calendars("tr") {
            let bytes = read(&calendar.uid, (day(-60), day(400))).unwrap();
            println!("{calendar:?}\n{}", String::from_utf8_lossy(&bytes));
        }
    }
}
