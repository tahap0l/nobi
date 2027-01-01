//! Calendars the user keeps elsewhere (Google, Outlook, iCloud …), read and never written.
//!
//! Each is read by the secret address its provider gives out. Whoever has that address reads the calendar, so it
//! is kept like a password: in the system's credential store and in nothing else of Nobi's, neither in
//! `calendars.json` (the name, the colour, the server's host) nor in the log or an error. Two kinds need none: those
//! that GNOME keeps on this computer (`desktop.rs`), and a country's public holidays (`holidays.rs`).
//!
//! Nothing here asks the network until a calendar is added. Then each is asked for at the start, every half hour,
//! after a sleep, and when somebody looks at the day. The reminder thread says when; the asking itself is the
//! async runtime's, so a slow server never holds up a reminder. The last copy stays in `calendars/<id>.ics`: a
//! laptop that starts on a train has its day, too.
//!
//! What stands in a calendar was written by others, for anybody can send an invitation. It is shown as text, it is
//! none of the user's notes, and what "Join" opens is a meeting's address and nothing else (`meeting.rs`).

use std::collections::{HashMap, HashSet};
use std::io::ErrorKind::NotFound;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use jiff::civil::{Date, DateTime, Time};
use jiff::tz::{Offset, TimeZone};
use jiff::ToSpan;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter};

use super::moments::{minutes, moment};
use super::reminders::Rings;
use crate::hooks::fingerprint;
use crate::settings;

#[cfg(target_os = "linux")]
mod desktop;
mod fetch;
mod holidays;
mod ics;
mod meeting;
mod rules;
mod zones;

use fetch::{Got, Since, Trouble};

/// Only GNOME's are known.
#[cfg(not(target_os = "linux"))]
mod desktop {
    use super::{DateTime, Trouble};

    pub struct There {
        pub uid: String,
        pub name: String,
        pub owner: String,
    }

    pub fn calendars(_: &str) -> Vec<There> {
        Vec::new()
    }

    pub fn read(_: &str, _: (DateTime, DateTime)) -> Result<Vec<u8>, Trouble> {
        Err(Trouble::Gone)
    }
}

/// A calendar, as `calendars.json` has it.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
struct Calendar {
    id: String,
    name: String,
    /// One of the day card's colours (`src/ui/day.css`).
    color: u8,
    /// Where it is read from: all of its address that is written down.
    host: String,
    /// So many minutes before an event begins it reminds; none: its events come and go in silence.
    early: Option<u32>,
    /// Whose it is, as a mail address, if its address says so: what they declined is not shown.
    #[serde(skip_serializing_if = "String::is_empty")]
    owner: String,
    /// Where it comes from when that is no secret: "gnome:" and its name there, "holidays:" and a country.
    #[serde(skip_serializing_if = "String::is_empty")]
    from: String,
}

impl Default for Calendar {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            color: 0,
            host: String::new(),
            early: Some(EARLY),
            owner: String::new(),
            from: String::new(),
        }
    }
}

/// Something that is on, as the pages and the reminders know it.
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    /// The same in every calendar it stands in, and another one for each day of a series.
    pub id: String,
    pub calendar: String,
    pub title: String,
    /// "YYYY-MM-DD HH:MM", local; of whole days the midnight they begin with, and the one after the last.
    pub start: String,
    pub end: String,
    pub all_day: bool,
    pub place: String,
    /// What it is a meeting of: "Zoom", or the host of a firm's own server.
    pub meet: Option<String>,
    /// It takes no time, says its calendar: nobody has to be reminded of it.
    pub free: bool,
    /// Its calendar's `early`.
    pub early: Option<u32>,
    /// The user has joined it, or put its reminder away.
    pub over: bool,
    /// Somebody else is asked to it, or it has a place to meet at. The mascot alone minds that (`satchel.rs`).
    #[serde(skip)]
    pub(super) others: bool,
    /// What "Join" opens. A page is told only that there is one.
    #[serde(skip)]
    pub(super) link: Option<String>,
}

/// So many minutes before it begins it reminds, unless the user wants it otherwise…
const EARLY: u32 = 5;
const EARLIEST: u32 = 60;
/// …and stays in sight for so many after, unless it is over sooner.
const STANDS: i64 = 10;

impl Rings for Event {
    fn id(&self) -> &str {
        &self.id
    }

    fn rings(&self) -> Option<String> {
        let early = self.early.filter(|_| !self.all_day && !self.free)?;
        Some(moment(minutes(&self.start) - i64::from(early)))
    }

    fn waits(&self, now: &str) -> bool {
        let ends = moment(minutes(&self.start) + STANDS);
        let ends = if self.end > self.start { ends.min(self.end.clone()) } else { ends };
        !self.over && *now < *ends && self.rings().is_some_and(|at| *at <= *now)
    }
}

/// What is at hand of a calendar.
#[derive(Default)]
struct Reading {
    events: Vec<Event>,
    /// When the copy at hand came, in milliseconds, and its fingerprint: the same again is nothing new.
    read: Option<u64>,
    print: String,
    since: Since,
    /// Its address, once the credential store has said it.
    address: Option<String>,
    asked: Option<SystemTime>,
    asking: bool,
    /// How it went wrong the last time, and for how many times in a row.
    trouble: Option<Trouble>,
    failed: u32,
}

const MINUTE: Duration = Duration::from_secs(60);
const HALF_AN_HOUR: Duration = Duration::from_secs(30 * 60);
/// A calendar somebody looks at is not to be older than this.
const LOOKED_AT: Duration = Duration::from_secs(5 * 60);

impl Reading {
    /// How long it is left alone after it was asked for.
    fn pause(&self) -> Duration {
        let times = 1 << self.failed.min(4);
        match self.trouble {
            None => HALF_AN_HOUR,
            // No line, or a server that is away for a moment: soon again, then less and less often.
            Some(Trouble::Away) => (times * MINUTE).min(HALF_AN_HOUR),
            // It won't be there again by itself.
            Some(_) => (times * HALF_AN_HOUR).min(12 * HALF_AN_HOUR),
        }
    }

    /// By the wall clock, which goes on while the computer sleeps. One that was set back makes it due as well.
    fn is_due(&self, now: SystemTime, looked_at: bool) -> bool {
        // A locked credential store asks the user for its password: not each time they look at their day.
        let soon = looked_at && self.trouble != Some(Trouble::Store);
        let pause = if soon { self.pause().min(LOOKED_AT) } else { self.pause() };
        !self.asking && self.asked.is_none_or(|at| now.duration_since(at).map_or(true, |gone| gone >= pause))
    }
}

// ── What is kept ─────────────────────────────────────────────────────────────

const MOST: usize = 12;
const COLORS: u8 = 8;
const LONGEST_NAME: usize = 60;
/// The days at hand: those the day card's week can still show, and two months to come.
const BEFORE: i64 = 8;
const AFTER: i64 = 62;

#[derive(Default)]
struct Kept {
    calendars: Vec<Calendar>,
    readings: HashMap<String, Reading>,
    /// The events that were joined, or put away, and until when each of them could be said: a Nobi that was started
    /// anew doesn't say them again.
    over: HashMap<String, String>,
    /// The day, and the time zone, that the events at hand were laid out for.
    laid: Option<(Date, TimeZone)>,
}

fn list_path() -> PathBuf {
    settings::config_dir().join("calendars.json")
}

fn copy_path(id: &str) -> PathBuf {
    settings::config_dir().join("calendars").join(format!("{id}.ics"))
}

fn over_path() -> PathBuf {
    settings::config_dir().join("calendars").join("over.json")
}

fn kept() -> MutexGuard<'static, Kept> {
    static KEPT: LazyLock<Mutex<Kept>> = LazyLock::new(|| {
        let calendars = match std::fs::read(list_path()) {
            Ok(bytes) => read_list(&bytes).unwrap_or_else(|| {
                let copy = super::keep_aside(&list_path(), &bytes);
                crate::log::line(format!("calendars: calendars.json can't be read; a copy is kept: {}", copy.is_ok()));
                Vec::new()
            }),
            Err(_) => Vec::new(),
        };
        let over = std::fs::read(over_path()).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok());
        let mut kept = Kept { calendars, over: over.unwrap_or_default(), ..Kept::default() };
        kept.lay_out(today(), here());
        Mutex::new(kept)
    });
    KEPT.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Every entry that can be used; none when the file is no list.
fn read_list(bytes: &[u8]) -> Option<Vec<Calendar>> {
    let entries: Vec<Value> = serde_json::from_slice(bytes).ok()?;
    let mut ids = HashSet::new();
    let good = |c: &Calendar| super::is_id(&c.id) && !c.host.is_empty();
    let read = entries.into_iter().filter_map(|entry| serde_json::from_value::<Calendar>(entry).ok()).filter(good);
    let fits = |c: Calendar| Calendar { early: c.early.map(|early| early.min(EARLIEST)), ..c };
    Some(read.filter(|c| ids.insert(c.id.clone())).map(fits).take(MOST).collect())
}

fn save(calendars: &[Calendar]) {
    let json = serde_json::to_vec_pretty(calendars).unwrap_or_default();
    if let Err(err) = settings::replace_private(&list_path(), &json) {
        crate::log::line(format!("calendars: the list was not saved: {err}"));
    }
}

fn today() -> Date {
    super::now()[..10].parse().unwrap_or_default()
}

/// This computer's time zone; where nobody can say which it is, the clock's distance from UTC now.
fn here() -> TimeZone {
    TimeZone::try_system().unwrap_or_else(|_| {
        let minutes = crate::sys::utc_offset_min_at(ms(SystemTime::now())).unwrap_or(0);
        Offset::from_seconds(minutes * 60).map_or(TimeZone::UTC, |offset| offset.to_time_zone())
    })
}

fn ms(at: SystemTime) -> u64 {
    at.duration_since(UNIX_EPOCH).map_or(0, |since| since.as_millis() as u64)
}

/// The midnights the days at hand begin and end with.
fn at_hand(today: Date) -> (DateTime, DateTime) {
    around(today, BEFORE, AFTER)
}

fn around(today: Date, before: i64, after: i64) -> (DateTime, DateTime) {
    let day = |by: i64| today.saturating_add(by.days()).to_datetime(Time::midnight());
    (day(-before), day(after))
}

/// What tells a calendar's file from the one before. Google writes the moment it was asked beside every event:
/// that alone is nothing new, or its file would be written to the disk every half hour.
fn print_of(file: &[u8]) -> String {
    let lines = file.split_inclusive(|b| *b == b'\n').filter(|line| !line.starts_with(b"DTSTAMP"));
    fingerprint(&lines.flatten().copied().collect::<Vec<u8>>())
}

fn said(at: DateTime) -> String {
    at.strftime("%Y-%m-%d %H:%M").to_string()
}

/// What a calendar's file has between two midnights, and what it calls itself. None: it is no calendar.
fn events_in(
    calendar: &Calendar,
    bytes: &[u8],
    (from, to): (DateTime, DateTime),
    zone: &TimeZone,
) -> Option<(String, Vec<Event>)> {
    let owner = Some(calendar.owner.as_str()).filter(|owner| !owner.is_empty());
    let found = ics::read(bytes, from, to, zone, owner)?;
    let events = found.events.into_iter().map(|e| {
        let start = said(e.start);
        // Some publish only when somebody is busy, without a name for it.
        let what = if e.uid.is_empty() { format!("{} {}", calendar.id, e.title) } else { e.uid };
        Event {
            id: fingerprint(format!("{what} {start}").as_bytes()),
            calendar: calendar.id.clone(),
            title: e.title,
            start,
            end: said(e.end),
            all_day: e.all_day,
            place: e.place,
            meet: e.link.as_deref().and_then(meeting::place),
            free: e.free,
            early: None,
            over: false,
            others: e.others || e.link.is_some(),
            link: e.link,
        }
    });
    Some((found.name, events.collect()))
}

impl Kept {
    /// Reads the copies on the disk for the days round `today`: at the start, on a new day, and in another time zone.
    fn lay_out(&mut self, today: Date, zone: TimeZone) {
        for calendar in &self.calendars {
            let reading = self.readings.entry(calendar.id.clone()).or_default();
            let path = copy_path(&calendar.id);
            let Ok(bytes) = std::fs::read(&path) else { continue };
            let Some((_, events)) = events_in(calendar, &bytes, at_hand(today), &zone) else { continue };
            reading.events = events;
            reading.print = print_of(&bytes);
            let written = || std::fs::metadata(&path).and_then(|meta| meta.modified()).ok();
            reading.read = reading.read.or_else(|| written().map(ms));
        }
        self.laid = Some((today, zone));
    }

    /// It was joined, or put away. False when there is no such event.
    fn put_away(&mut self, id: String) -> bool {
        let all = self.readings.values().flat_map(|reading| &reading.events);
        // One without a length stands as long as its reminder.
        let until = |event: &Event| moment(minutes(&event.start) + STANDS).max(event.end.clone());
        let Some(until) = all.filter(|event| event.id == id).map(until).max() else { return false };
        self.over.insert(id, until);
        true
    }

    /// Those that were put away and go on, for the file beside the copies.
    fn still_over(&mut self, now: &str) -> &HashMap<String, String> {
        let there: HashSet<&str> = self.readings.values().flat_map(|r| &r.events).map(|e| e.id.as_str()).collect();
        self.over.retain(|id, until| until.as_str() > now && there.contains(id.as_str()));
        &self.over
    }

    /// What the calendars have after one moment and before another, each thing once however many of them it
    /// stands in, in order.
    fn between(&self, from: &str, to: &str) -> Vec<Event> {
        let all = self.calendars.iter().flat_map(|c| {
            let events = self.readings.get(&c.id).map_or(&[][..], |reading| &reading.events);
            events.iter().map(move |e| (c.early, e))
        });
        let within = all.filter(|(_, e)| e.end.as_str() >= from && e.start.as_str() < to);
        let as_it_is =
            |(early, e): (Option<u32>, &Event)| Event { early, over: self.over.contains_key(&e.id), ..e.clone() };
        in_order(within.map(as_it_is).collect())
    }

    /// Where its meeting is. It may stand in several calendars, and not in all of them with a link.
    fn link(&self, id: &str) -> Option<String> {
        let all = self.readings.values().flat_map(|reading| &reading.events);
        all.filter(|event| event.id == id).find_map(|event| event.link.clone())
    }

    /// The calendars whose time has come, from now on being asked for.
    fn begin(&mut self, now: SystemTime, looked_at: bool) -> Vec<String> {
        let mut due = Vec::new();
        for calendar in &self.calendars {
            let reading = self.readings.entry(calendar.id.clone()).or_default();
            if reading.is_due(now, looked_at) {
                (reading.asking, reading.asked) = (true, Some(now));
                due.push(calendar.id.clone());
            }
        }
        due
    }

    /// Takes in what came of asking. False when the calendar was removed meanwhile.
    fn settle(&mut self, id: &str, came: Result<Came, Trouble>, now: SystemTime) -> bool {
        if !self.calendars.iter().any(|c| c.id == id) {
            return false;
        }
        let reading = self.readings.entry(id.to_string()).or_default();
        reading.asking = false;
        match came {
            Ok(Came { since, new }) => {
                (reading.trouble, reading.failed, reading.read) = (None, 0, Some(ms(now)));
                reading.since = since;
                if let Some((events, print)) = new {
                    (reading.events, reading.print) = (events, print);
                }
            }
            Err(trouble) => {
                // The last copy stays, as old as it is.
                (reading.trouble, reading.failed) = (Some(trouble), reading.failed + 1);
            }
        }
        true
    }

    fn standing(&self, now: &str) -> Vec<Standing> {
        let last = moment(minutes(now) + AHEAD_DAYS * 1_440);
        let one = |c: &Calendar| {
            let reading = self.readings.get(&c.id);
            let ahead = |e: &&Event| e.end.as_str() > now && e.start < last;
            Standing {
                id: c.id.clone(),
                name: c.name.clone(),
                color: c.color,
                host: c.host.clone(),
                early: c.early,
                read: reading.and_then(|r| r.read),
                trouble: reading.and_then(|r| r.trouble).map(Trouble::code),
                ahead: reading.map_or(0, |r| r.events.iter().filter(ahead).count()),
            }
        };
        self.calendars.iter().map(one).collect()
    }

    /// The first colour no other calendar has.
    fn color(&self) -> u8 {
        let taken = |color: &u8| self.calendars.iter().any(|c| c.color == *color);
        (0..COLORS).find(|color| !taken(color)).unwrap_or(self.calendars.len() as u8 % COLORS)
    }
}

/// Each event once, the one that can be joined where there are several, and in order.
fn in_order(mut events: Vec<Event>) -> Vec<Event> {
    let mut seen = HashSet::new();
    events.sort_by_key(|event| event.meet.is_none());
    events.retain(|event| seen.insert(event.id.clone()));
    events.sort_by(|a, b| (&a.start, !a.all_day, &a.end, &a.title).cmp(&(&b.start, !b.all_day, &b.end, &b.title)));
    events
}

// ── Asking for them ──────────────────────────────────────────────────────────

fn changed(app: &AppHandle) {
    let _ = app.emit("calendars-changed", ());
    super::satchel::changed(app);
}

/// What the calendars have at hand from a few minutes ago until a day from now: nobody is asked for it.
pub fn around_now(now: &str) -> Vec<Event> {
    let all = kept();
    if all.calendars.is_empty() {
        return Vec::new();
    }
    all.between(&moment(minutes(now) - STANDS), &moment(minutes(now) + 1_440))
}

/// The minute's look: a new day or another time zone lays the days out anew, and calendars whose time has come are
/// asked for. What has begun to remind, and still does, comes back.
pub fn turn(app: &AppHandle, now: &str) -> Vec<Event> {
    let mut all = kept();
    if all.calendars.is_empty() {
        return Vec::new();
    }
    let laid = Some((today(), here()));
    let another = all.laid != laid;
    if let Some((today, zone)) = laid.filter(|_| another) {
        all.lay_out(today, zone);
    }
    let mut events = all.between(&moment(minutes(now) - STANDS), &moment(minutes(now) + i64::from(EARLIEST) + 1));
    drop(all);
    events.retain(|event| event.waits(now));
    if another {
        changed(app);
    }
    ask_again(app, false);
    events
}

fn ask_again(app: &AppHandle, looked_at: bool) {
    let due = kept().begin(SystemTime::now(), looked_at);
    for id in due {
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            let came = ask(&id).await;
            let trouble = came.as_ref().err().copied();
            let mut all = kept();
            let was = all.readings.get(&id).and_then(|reading| reading.trouble);
            let there = all.settle(&id, came, SystemTime::now());
            drop(all);
            if !there {
                let _ = std::fs::remove_file(copy_path(&id));
            }
            if let Some(trouble) = trouble.filter(|_| there && trouble != was) {
                crate::log::line(format!("calendars: {id} can't be read: {}", trouble.code()));
            }
            changed(&app);
        });
    }
}

/// A calendar that was read.
struct Came {
    since: Since,
    /// Its events and its file's fingerprint, unless the copy at hand is still what it has.
    new: Option<(Vec<Event>, String)>,
}

async fn ask(id: &str) -> Result<Came, Trouble> {
    let (calendar, address, since, print) = {
        let all = kept();
        let calendar = all.calendars.iter().find(|c| c.id == id).cloned().ok_or(Trouble::Gone)?;
        let reading = all.readings.get(id).ok_or(Trouble::Gone)?;
        (calendar, reading.address.clone(), reading.since.clone(), reading.print.clone())
    };
    let id = id.to_string();
    let got = if calendar.from.is_empty() {
        let address = match address {
            Some(address) => address,
            None => {
                let its = id.clone();
                let address = off_the_runtime(move || stored(&its)).await.flatten().ok_or(Trouble::Store)?;
                if let Some(reading) = kept().readings.get_mut(&id) {
                    reading.address = Some(address.clone());
                }
                address
            }
        };
        fetch::get(&address, &since).await?
    } else {
        without_address(calendar.from).await?
    };
    let (bytes, since) = match got {
        Got::Same => return Ok(Came { since, new: None }),
        Got::New(bytes, since) => (bytes, since),
    };
    // A large one takes a moment to be read.
    let read = move || {
        let now = print_of(&bytes);
        if now == print {
            return Ok(Came { since, new: None });
        }
        let calendar = kept().calendars.iter().find(|c| c.id == id).cloned().ok_or(Trouble::Gone)?;
        let (_, events) = events_in(&calendar, &bytes, at_hand(today()), &here()).ok_or(Trouble::Page)?;
        keep_copy(&id, &bytes);
        Ok(Came { since, new: Some((events, now)) })
    };
    off_the_runtime(read).await.unwrap_or(Err(Trouble::Away))
}

/// What this computer has itself.
async fn without_address(from: String) -> Result<Got, Trouble> {
    let read = move || match from.split_once(':') {
        // Two months back and a year ahead: the copy has to do for whoever leafs on.
        Some((GNOME, uid)) => desktop::read(uid, around(today(), AFTER, 400)),
        Some((HOLIDAYS, country)) => holidays::file(country).ok_or(Trouble::Gone),
        _ => Err(Trouble::Gone),
    };
    let bytes = off_the_runtime(read).await.unwrap_or(Err(Trouble::Away))?;
    Ok(Got::New(bytes, Since::default()))
}

/// For what waits for a disk, or for the user before a locked credential store. None: Nobi is closing.
async fn off_the_runtime<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Option<T> {
    tauri::async_runtime::spawn_blocking(work).await.ok()
}

fn keep_copy(id: &str, bytes: &[u8]) {
    if let Err(err) = keep_file(&copy_path(id), bytes) {
        crate::log::line(format!("calendars: no copy of {id} was kept: {err}"));
    }
}

fn keep_over(all: &mut Kept) {
    let over = all.still_over(&super::now());
    let kept = if over.is_empty() {
        std::fs::remove_file(over_path()).or_else(|err| if err.kind() == NotFound { Ok(()) } else { Err(err) })
    } else {
        keep_file(&over_path(), &serde_json::to_vec(over).unwrap_or_default())
    };
    if let Err(err) = kept {
        crate::log::line(format!("calendars: what was joined is forgotten by a restart: {err}"));
    }
}

fn keep_file(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    path.parent().map_or(Ok(()), settings::private_dir)?;
    let fresh = path.with_extension("tmp");
    settings::write_private_quick(&fresh, bytes).and_then(|()| std::fs::rename(&fresh, path))
}

fn entry(id: &str) -> Option<keyring::Entry> {
    keyring::Entry::new("Nobi", &format!("calendar-{id}")).ok()
}

fn stored(id: &str) -> Option<String> {
    entry(id)?.get_password().ok()
}

// ── For the pages ────────────────────────────────────────────────────────────

/// How a calendar stands, for Settings.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Standing {
    id: String,
    name: String,
    color: u8,
    host: String,
    early: Option<u32>,
    /// When the copy at hand came, in milliseconds.
    read: Option<u64>,
    trouble: Option<&'static str>,
    /// The events of the next two weeks.
    ahead: usize,
}

const AHEAD_DAYS: i64 = 14;

#[tauri::command(async)]
pub fn calendars() -> Vec<Standing> {
    kept().standing(&super::now())
}

const GNOME: &str = "gnome";
const HOLIDAYS: &str = "holidays";

/// A calendar that needs no secret address, and what it is added by instead.
#[derive(Serialize)]
pub struct Offer {
    address: String,
    name: String,
}

/// Those of the desktop, and the countries whose holidays are known, but for what is here already.
#[tauri::command]
pub async fn calendars_offered() -> Vec<Offer> {
    let there = off_the_runtime(|| desktop::calendars(crate::i18n::current())).await.unwrap_or_default();
    let gnome = there.into_iter().map(|one| Offer { address: format!("{GNOME}:{}", one.uid), name: one.name });
    let country = |(code, name)| Offer { address: format!("{HOLIDAYS}:{code}"), name: String::from(name) };
    let all = kept();
    let new = |offer: &Offer| all.calendars.iter().all(|c| c.from != offer.address);
    gnome.chain(holidays::countries().map(country)).filter(new).collect()
}

/// Adds the calendar at an address: it is read once, and stays if that went well.
#[tauri::command]
pub async fn calendar_add(app: AppHandle, address: String) -> Result<Vec<Standing>, String> {
    let added = match address.split_once(':') {
        Some((GNOME | HOLIDAYS, _)) => add_without_address(address).await,
        _ => add(&address).await,
    };
    added.map_err(|trouble| trouble.code().to_string())?;
    changed(&app);
    Ok(calendars())
}

async fn add_without_address(from: String) -> Result<(), Trouble> {
    {
        let all = kept();
        if all.calendars.iter().any(|c| c.from == from) {
            return Err(Trouble::Known);
        }
        if all.calendars.len() >= MOST {
            return Err(Trouble::Many);
        }
    }
    let Got::New(bytes, since) = without_address(from.clone()).await? else { return Err(Trouble::Away) };
    let keep = move || {
        let mut calendar = Calendar { from: from.clone(), ..Calendar::default() };
        if let Some((GNOME, uid)) = from.split_once(':') {
            let there = desktop::calendars(crate::i18n::current()).into_iter().find(|one| one.uid == uid);
            let one = there.ok_or(Trouble::Gone)?;
            calendar = Calendar { name: one.name, host: "GNOME".into(), owner: one.owner, ..calendar };
        } else {
            // Nobody has to be reminded of a holiday.
            (calendar.host, calendar.early) = (HOLIDAYS.into(), None);
        }
        take_in(calendar, None, &bytes, since)
    };
    off_the_runtime(keep).await.unwrap_or(Err(Trouble::Away))
}

async fn add(typed: &str) -> Result<(), Trouble> {
    let address = fetch::address(typed).ok_or(Trouble::Address)?;
    let host = fetch::host(&address);
    let there: Vec<String> = {
        let all = kept();
        if all.calendars.len() >= MOST {
            return Err(Trouble::Many);
        }
        all.calendars.iter().filter(|c| c.host == host).map(|c| c.id.clone()).collect()
    };
    let same = address.clone();
    let known = move || there.iter().any(|id| stored(id).as_deref() == Some(&same));
    if off_the_runtime(known).await == Some(true) {
        return Err(Trouble::Known);
    }
    let Got::New(bytes, since) = fetch::get(&address, &Since::default()).await? else { return Err(Trouble::Away) };
    let calendar = Calendar { host, owner: fetch::owner(&address), ..Calendar::default() };
    off_the_runtime(move || take_in(calendar, Some(address), &bytes, since)).await.unwrap_or(Err(Trouble::Away))
}

/// A calendar that was read for the first time gets an id, a colour and its place in the list.
fn take_in(calendar: Calendar, address: Option<String>, bytes: &[u8], since: Since) -> Result<(), Trouble> {
    let now = SystemTime::now();
    let calendar = Calendar { id: format!("{:x}", ms(now)), ..calendar };
    let (name, events) = events_in(&calendar, bytes, at_hand(today()), &here()).ok_or(Trouble::Page)?;
    if let Some(address) = &address {
        if !entry(&calendar.id).is_some_and(|entry| entry.set_password(address).is_ok()) {
            return Err(Trouble::Store);
        }
    }
    keep_copy(&calendar.id, bytes);
    let print = print_of(bytes);
    let reading =
        Reading { events, read: Some(ms(now)), print, since, address, asked: Some(now), ..Reading::default() };
    let mut all = kept();
    let color = all.color();
    // Its file says what it is called, unless the desktop did.
    let name = named(&calendar.name).or_else(|| named(&name)).unwrap_or_else(|| calendar.host.clone());
    all.readings.insert(calendar.id.clone(), reading);
    all.calendars.push(Calendar { name, color, ..calendar });
    save(&all.calendars);
    Ok(())
}

/// A name as it is kept: none when nothing is left of it.
fn named(name: &str) -> Option<String> {
    let name: String = name.chars().filter(|c| !c.is_control()).take(LONGEST_NAME).collect();
    Some(name.trim().to_string()).filter(|name| !name.is_empty())
}

/// Another name, another colour, another time to remind.
#[tauri::command(async)]
pub fn calendar_change(app: AppHandle, id: String, name: String, color: u8, early: Option<u32>) -> Vec<Standing> {
    let mut all = kept();
    if let Some(calendar) = all.calendars.iter_mut().find(|c| c.id == id) {
        calendar.name = named(&name).unwrap_or_else(|| calendar.name.clone());
        calendar.color = color % COLORS;
        calendar.early = early.map(|early| early.min(EARLIEST));
        save(&all.calendars);
    }
    drop(all);
    changed(&app);
    calendars()
}

/// Forgets a calendar: its address, its copy, its row.
#[tauri::command(async)]
pub fn calendar_remove(app: AppHandle, id: String) -> Vec<Standing> {
    let mut all = kept();
    let Some(at) = all.calendars.iter().position(|c| c.id == id) else {
        drop(all);
        return calendars();
    };
    let gone = all.calendars.remove(at);
    all.readings.remove(&id);
    save(&all.calendars);
    keep_over(&mut all);
    drop(all);
    let _ = std::fs::remove_file(copy_path(&id));
    // Only a secret address is kept there.
    let entry = entry(&id).filter(|_| gone.from.is_empty());
    let forgotten = entry.map_or(Ok(()), |entry| entry.delete_credential());
    if !matches!(forgotten, Ok(()) | Err(keyring::Error::NoEntry)) {
        crate::log::line(format!("calendars: the credential store still has the address of {id}"));
    }
    changed(&app);
    calendars()
}

/// Some days, and what the calendars have on them.
#[derive(Serialize)]
pub struct Days {
    calendars: Vec<Look>,
    events: Vec<Event>,
}

#[derive(Serialize)]
struct Look {
    id: String,
    name: String,
    color: u8,
}

/// More than a year of days is nobody's page.
const MOST_DAYS: i64 = 400;

/// What the calendars have from the day `from` on and before the day `to`: somebody is looking at it, so what was
/// read more than five minutes ago is read again.
#[tauri::command(async)]
pub fn calendar_days(app: AppHandle, from: String, to: String) -> Days {
    let midnight = |day: &str| day.parse::<Date>().ok().map(|day| day.to_datetime(Time::midnight()));
    let all = kept();
    let look = |c: &Calendar| Look { id: c.id.clone(), name: c.name.clone(), color: c.color };
    let calendars = all.calendars.iter().map(look).collect();
    let (Some(first), Some(last)) = (midnight(&from), midnight(&to)) else { return Days { calendars, events: vec![] } };
    let last = last.min(first.saturating_add(MOST_DAYS.days()));
    let near = at_hand(today());
    if first >= near.0 && last <= near.1 {
        let events = all.between(&said(first), &said(last));
        drop(all);
        ask_again(&app, true);
        return Days { calendars, events };
    }
    // Far from today: from the copies on the disk, and nothing to join there.
    let there = all.calendars.clone();
    drop(all);
    let zone = here();
    let far = there.iter().filter_map(|c| events_in(c, &std::fs::read(copy_path(&c.id)).ok()?, (first, last), &zone));
    let events = far.flat_map(|(_, events)| events).map(|e| Event { meet: None, ..e }).collect();
    Days { calendars, events: in_order(events) }
}

/// Where a provider says how a calendar's address is come by, in the reader's own language.
pub fn help_page(what: &str) -> Option<&'static str> {
    Some(match what {
        "calendar-google" => "https://support.google.com/calendar/answer/37648",
        "calendar-outlook" => "https://support.microsoft.com/office/7ecef8ae-139c-40d9-bae2-a23977ee58d5",
        "calendar-icloud" => "https://support.apple.com/guide/icloud/mm6b1a9479/icloud",
        "calendar-proton" => "https://proton.me/support/share-calendar-via-link",
        "calendar-fastmail" => "https://www.fastmail.help/hc/en-us/articles/360060590793",
        "calendar-nextcloud" => "https://docs.nextcloud.com/server/stable/user_manual/en/groupware/calendar.html",
        _ => return None,
    })
}

/// Opens an event's meeting in the browser, letter for letter as the invitation has it.
#[tauri::command(async)]
pub fn event_join(app: AppHandle, id: String) -> bool {
    let link = kept().link(&id);
    let opened = link.is_some_and(|link| meeting::place(&link).is_some() && crate::sys::open_url(&link));
    if opened {
        event_over(app, id);
    }
    opened
}

/// What the user calls a calendar.
pub fn name_of(id: &str) -> String {
    kept().calendars.iter().find(|c| c.id == id).map(|c| c.name.clone()).unwrap_or_default()
}

/// Its reminder was read, or its meeting joined: it is said no more, here or anywhere.
#[tauri::command(async)]
pub fn event_over(app: AppHandle, id: String) {
    super::reminders::take_away(&app, &id);
    let mut all = kept();
    if all.put_away(id) {
        keep_over(&mut all);
    }
    drop(all);
    changed(&app);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn calendar(id: &str) -> Calendar {
        Calendar { id: id.into(), name: id.into(), host: "example.org".into(), ..Calendar::default() }
    }

    fn event(id: &str, start: &str, end: &str) -> Event {
        Event { id: id.into(), title: id.into(), start: start.into(), end: end.into(), ..Event::default() }
    }

    fn with(calendars: Vec<(Calendar, Vec<Event>)>) -> Kept {
        let mut kept = Kept::default();
        for (calendar, events) in calendars {
            kept.readings.insert(calendar.id.clone(), Reading { events, ..Reading::default() });
            kept.calendars.push(calendar);
        }
        kept
    }

    fn after(minutes: u64) -> SystemTime {
        UNIX_EPOCH + Duration::from_secs(1_800_000_000 + minutes * 60)
    }

    /// The pages hold to the same cases (tests/events.test.mjs).
    #[test]
    fn an_event_stands_in_sight_from_its_reminder_to_ten_minutes_after_it_began() {
        for case in crate::contract::fixture("event-rings.json") {
            let said = |key: &str| case[key].as_str().unwrap_or_default().to_string();
            let is = |key: &str| case[key].as_bool().unwrap_or(false);
            let (all_day, free, over) = (is("allDay"), is("free"), is("over"));
            let early = case["early"].as_u64().map(|early| early as u32);
            let event = Event { all_day, free, early, over, ..event("a", &said("start"), &said("end")) };
            assert_eq!(event.waits(&said("now")), is("waits"), "{case}");
        }
    }

    #[test]
    fn a_meeting_that_stands_in_two_calendars_is_one() {
        let (plan, trip) =
            (("plan", "2026-12-23 15:00", "2026-12-23 16:00"), ("trip", "2026-12-23 00:00", "2026-12-25 00:00"));
        let own = |(id, start, end): (&str, &str, &str)| event(id, start, end);
        let mut kept = with(vec![
            (calendar("work"), vec![own(plan), Event { all_day: true, ..own(trip) }]),
            (calendar("home"), vec![own(plan)]),
            (
                Calendar { early: None, ..calendar("quiet") },
                vec![event("party", "2026-12-23 20:00", "2026-12-23 23:00")],
            ),
        ]);
        assert!(kept.put_away("plan".into()));
        let day = kept.between("2026-12-23 00:00", "2026-12-24 00:00");
        let ids: Vec<_> = day.iter().map(|e| (e.id.as_str(), e.over)).collect();
        assert_eq!(ids, [("trip", false), ("plan", true), ("party", false)]);
        assert_eq!((day[1].early, day[2].early), (Some(5), None), "each reminds as its calendar does");
        assert_eq!(kept.standing("2026-12-23 15:30").iter().map(|s| s.ahead).collect::<Vec<_>>(), [2, 1, 1]);
        assert_eq!(kept.standing("2026-12-23 16:00")[1].ahead, 0, "it is over");
    }

    #[test]
    fn what_was_joined_is_remembered_until_it_is_over() {
        let (plan, call) =
            (["plan", "2026-12-23 15:00", "2026-12-23 16:00"], ["call", "2026-12-23 15:30", "2026-12-23 15:30"]);
        let there =
            || with(vec![(calendar("work"), [plan, call].map(|[id, start, end]| event(id, start, end)).to_vec())]);
        let mut kept = there();
        assert!(kept.put_away("plan".into()) && kept.put_away("call".into()) && !kept.put_away("gone".into()));
        let file = serde_json::to_vec(kept.still_over("2026-12-23 15:32")).unwrap();

        let mut anew = Kept { over: serde_json::from_slice(&file).unwrap(), ..there() };
        assert!(anew.between("2026-12-23 00:00", "2026-12-24 00:00").iter().all(|event| event.over));
        assert_eq!(anew.still_over("2026-12-23 15:39").len(), 2, "one without a length stands as long as its reminder");
        assert_eq!(anew.still_over("2026-12-23 15:40").keys().collect::<Vec<_>>(), ["plan"]);
        assert!(anew.still_over("2026-12-23 16:00").is_empty());
    }

    #[test]
    fn a_meeting_is_joined_from_whichever_calendar_has_its_link() {
        let busy = event("plan", "2026-12-23 15:00", "2026-12-23 16:00");
        let link = "https://us02web.zoom.us/j/1?pwd=a%20b";
        let told = Event { meet: meeting::place(link), link: Some(link.into()), ..busy.clone() };
        let kept = with(vec![(calendar("home"), vec![busy]), (calendar("work"), vec![told])]);
        let [plan] = &kept.between("2026-12-23 00:00", "2026-12-24 00:00")[..] else { panic!("it is one") };
        assert_eq!(plan.meet.as_deref(), Some("Zoom"));
        assert_eq!(kept.link("plan").as_deref(), Some(link), "letter for letter");
        assert_eq!(kept.link("another"), None);
    }

    #[test]
    fn a_file_that_only_says_when_it_was_asked_for_is_the_same() {
        let file =
            |stamp: &str, title: &str| format!("BEGIN:VEVENT\r\nDTSTAMP:{stamp}\r\nSUMMARY:{title}\r\nEND:VEVENT\r\n");
        let was = print_of(file("20261223T100000Z", "Plan").as_bytes());
        assert_eq!(print_of(file("20261223T103000Z", "Plan").as_bytes()), was);
        assert_ne!(print_of(file("20261223T100000Z", "Plan B").as_bytes()), was);
    }

    #[test]
    fn it_is_asked_for_every_half_hour_and_sooner_when_somebody_looks() {
        let mut kept = with(vec![(calendar("a"), vec![])]);
        assert_eq!(kept.begin(after(0), false), ["a"], "at the start");
        assert!(kept.begin(after(60), true).is_empty(), "it is still being asked for");
        assert!(kept.settle("a", Ok(Came { since: Since::default(), new: None }), after(0)));
        assert!(kept.begin(after(4), true).is_empty());
        assert!(kept.begin(after(29), false).is_empty());
        assert_eq!(kept.begin(after(5), true), ["a"]);
        kept.settle("a", Ok(Came { since: Since::default(), new: None }), after(5));
        assert_eq!(kept.begin(after(35), false), ["a"]);
        kept.settle("a", Ok(Came { since: Since::default(), new: None }), after(35));
        assert_eq!(kept.begin(after(2), false), ["a"], "the clock was set back");
        kept.settle("a", Err(Trouble::Store), after(2));
        assert!(kept.begin(after(20), true).is_empty(), "a locked store is not asked at every look");
    }

    #[test]
    fn what_does_not_answer_is_left_alone_for_longer_and_longer_and_keeps_its_last_copy() {
        let mut kept = with(vec![(calendar("a"), vec![event("x", "2026-12-23 15:00", "2026-12-23 16:00")])]);
        let mut pauses = |trouble: Trouble| -> Vec<u64> {
            (0..6)
                .map(|_| {
                    assert!(kept.settle("a", Err(trouble), after(0)));
                    kept.readings["a"].pause().as_secs() / 60
                })
                .collect()
        };
        assert_eq!(pauses(Trouble::Away), [2, 4, 8, 16, 16, 16]);
        assert_eq!(kept.readings["a"].events.len(), 1);
        kept.settle("a", Ok(Came { since: Since::default(), new: None }), after(0));
        assert_eq!((kept.readings["a"].failed, kept.standing("2026-12-23 12:00")[0].trouble), (0, None));
        let mut kept = with(vec![(calendar("a"), vec![])]);
        let hours = |kept: &mut Kept| {
            kept.settle("a", Err(Trouble::Gone), after(0));
            kept.readings["a"].pause().as_secs() / 3600
        };
        assert_eq!([(); 5].map(|()| hours(&mut kept)), [1, 2, 4, 6, 6]);
        assert!(!kept.settle("gone", Err(Trouble::Away), after(0)), "removed while it was being asked for");
    }

    #[test]
    fn the_list_is_read_entry_by_entry_and_holds_no_address() {
        let list = br#"[{"id":"18a","name":"Work","color":2,"host":"calendar.google.com"},
            {"id":"../../x","host":"a.b"}, {"id":"18a","host":"twice.example"}, {"id":"18b"}, 7,
            {"id":"18c","name":"Ev","host":"cloud.example.org","early":null}]"#;
        let read = read_list(list).unwrap();
        let said: Vec<_> = read.iter().map(|c| (c.name.as_str(), c.early)).collect();
        assert_eq!(said, [("Work", Some(5)), ("Ev", None)], "five minutes, unless the user wants it otherwise");
        assert_eq!(read_list(b"{}"), None);
        let mut kept = with(vec![(read[0].clone(), vec![])]);
        kept.readings.get_mut("18a").unwrap().address = Some("https://calendar.google.com/private-0".into());
        assert!(!serde_json::to_string(&kept.calendars).unwrap().contains("private"));
        assert!(!serde_json::to_string(&kept.standing("2026-12-23 12:00")).unwrap().contains("private"));
    }

    #[test]
    fn a_colour_nobody_has_and_a_name_that_can_be_read() {
        let kept = with(vec![
            (Calendar { color: 0, ..calendar("a") }, vec![]),
            (Calendar { color: 2, ..calendar("b") }, vec![]),
        ]);
        assert_eq!(kept.color(), 1);
        assert_eq!(named("  Ev\u{7} ").as_deref(), Some("Ev"));
        assert_eq!(named(" \n"), None);
    }

    #[test]
    fn a_calendars_file_becomes_what_the_pages_show() {
        let file = include_bytes!("../../../tests/fixtures/calendars/google.ics");
        let days = at_hand("2026-12-23".parse().unwrap());
        let zone = TimeZone::get("Europe/Istanbul").unwrap();
        let (name, events) = events_in(&calendar("18a"), file, days, &zone).unwrap();
        assert_eq!(name, "Work");
        let moved = events.iter().find(|e| e.title.contains("moved")).unwrap();
        assert_eq!((moved.start.as_str(), moved.end.as_str()), ("2026-12-23 17:00", "2026-12-23 17:30"));
        assert_eq!(
            (moved.meet.as_deref(), moved.link.as_deref()),
            (Some("Google Meet"), Some("https://meet.google.com/abc-defg-hij"))
        );
        assert!(!serde_json::to_string(moved).unwrap().contains("abc-defg"), "a page needs no link");
        let ids: HashSet<_> = events.iter().map(|e| &e.id).collect();
        assert_eq!(ids.len(), events.len(), "each day of a series is one of its own");
        assert!(events_in(&calendar("18a"), b"<!doctype html>", days, &zone).is_none());
    }
}
