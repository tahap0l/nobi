// A small agenda for the island: things to do on a day, optionally at a time,
// once or again and again.
//
// Kept in `agenda.json` next to the settings and written like them: a file only
// the user can read (0600 in a 0700 folder on Linux and macOS), replaced in one
// step through a temporary file. An item with a time gets a reminder
// (`agenda/reminders.rs`), which stays in sight until it is answered
// (`agenda/moments.rs`). The reminder thread wakes twice a minute and does
// nothing else.
//
// Beside the notes stand the events of calendars kept elsewhere, which are read
// and never written (`agenda/calendars.rs`).
//
// What comes again is one entry (`agenda/repeat.rs`): its `date` is the next
// time, and a tick leaves a finished copy behind and moves it on.
//
// The file is the user's, and a hand edit can break it. That never costs the
// rest of it: a byte-order mark is skipped, every entry is read on its own (one
// that cannot be used is left out, the others stay; a field another version of
// Nobi wrote stays as it is), and a file that could not
// be kept whole is copied aside as `agenda.json.unreadable-<stamp>` before
// anything is saved over it. A file that cannot be read at all is never written
// over: changes are refused until it can be read again.
//
// The file may also change while Nobi runs: a hand edit, a restored copy, a
// `git pull` into a linked dotfiles folder, a sync client. Before each use it is
// read again and compared with what Nobi last read or wrote, so such a change
// is shown, and a change made in Nobi applies to it instead of writing over it.
// The reminder thread's once-a-minute look is the only time it is read unasked.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, OnceLock, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use tauri::{AppHandle, Emitter};

use crate::i18n::pick;
use crate::settings;

pub mod calendars;
mod moments;
mod reminders;
pub(crate) mod repeat;
pub mod satchel;

use moments::Answer;
pub(crate) use repeat::day_number;
use repeat::Repeat;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub id: String,
    pub text: String,
    /// "YYYY-MM-DD", local.
    pub date: String,
    /// "HH:MM", local, or none for a whole-day item.
    #[serde(default)]
    pub time: Option<String>,
    #[serde(default)]
    pub done: bool,
    // What follows is written only where there is something to say.
    /// It comes again: `date` is the next time.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repeat: Option<Repeat>,
    /// So many minutes before its time it reminds.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub early: u32,
    /// Put off: it reminds then instead, "YYYY-MM-DD HH:MM", local.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub later: Option<String>,
    /// The reminder of that moment was read.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub seen: Option<String>,
    /// Important: first in its day.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub star: bool,
    /// The tick of a series: whose.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub of: Option<String>,
    /// What another version of Nobi, or the user, wrote beside these: it stays.
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

/// The fields of an entry that mean something here.
const FIELDS: [&str; 11] = ["id", "text", "date", "time", "done", "repeat", "early", "later", "seen", "star", "of"];

const MAX_ITEMS: usize = 1_000;
const MAX_TEXT: usize = 200;
/// A week before is early enough.
const MAX_EARLY: u32 = 7 * 24 * 60;
/// Finished items are dropped this many days after their date, and the ticks of a series sooner: five things
/// done every day would be all there is to see.
const KEEP_DONE_DAYS: i64 = 30;
const KEEP_TICKS_DAYS: i64 = 7;
/// What `agenda_put` answers when there is no room left.
pub(crate) const FULL: &str = "agenda_full";
/// What `agenda_list` answers while agenda.json is there but cannot be read:
/// the island says so instead of showing an empty day.
pub(crate) const UNREADABLE: &str = "agenda_unreadable";

fn path() -> PathBuf {
    settings::config_dir().join("agenda.json")
}

/// A day on the calendar as "YYYY-MM-DD": 2026-02-30 is no day, and an item
/// dated so could never be shown, ticked or deleted, and would remind at the
/// next midnight (its key sorts between the 28th and March 1st).
pub(crate) fn is_date(s: &str) -> bool {
    let b = s.as_bytes();
    if !(b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && b.iter().enumerate().all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit()))
    {
        return false;
    }
    let (Ok(year), Ok(month), Ok(day)) = (s[..4].parse::<u32>(), s[5..7].parse::<u32>(), s[8..10].parse::<u32>())
    else {
        return false;
    };
    let days = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if (year % 4 == 0 && year % 100 != 0) || year % 400 == 0 => 29,
        2 => 28,
        _ => return false,
    };
    (1..=days).contains(&day)
}

pub(crate) fn is_time(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 5
        && b[2] == b':'
        && s[..2].parse::<u8>().is_ok_and(|h| h < 24)
        && s[3..].parse::<u8>().is_ok_and(|m| m < 60)
        && b[..2].iter().chain(&b[3..]).all(u8::is_ascii_digit)
}

/// "YYYY-MM-DD HH:MM".
fn is_moment(s: &str) -> bool {
    s.len() == 16 && s.is_ascii() && is_date(&s[..10]) && s.as_bytes()[10] == b' ' && is_time(&s[11..])
}

fn is_zero(n: &u32) -> bool {
    *n == 0
}

fn is_id(s: &str) -> bool {
    !s.is_empty() && s.len() <= 40 && s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-')
}

impl Item {
    fn sanitized(mut self) -> Option<Item> {
        self.text = self.text.trim().chars().filter(|c| !c.is_control()).take(MAX_TEXT).collect();
        if self.text.is_empty() || !is_id(&self.id) || !is_date(&self.date) {
            return None;
        }
        if self.time.as_deref().is_some_and(|t| !is_time(t)) {
            self.time = None;
        }
        self.repeat = self.repeat.and_then(Repeat::sanitized);
        self.early = if self.time.is_some() { self.early.min(MAX_EARLY) } else { 0 };
        self.later = self.later.filter(|at| is_moment(at));
        self.seen = self.seen.filter(|at| is_moment(at));
        self.of = self.of.filter(|id| is_id(id));
        Some(self)
    }

    fn key(&self) -> (String, String) {
        (self.date.clone(), self.time.clone().unwrap_or_default())
    }
}

// ── Reading the file ─────────────────────────────────────────────────────────

/// What reading agenda.json found.
#[derive(Debug, Default)]
struct Loaded {
    items: Vec<Item>,
    problem: Option<Problem>,
    /// The fingerprint of the bytes read; none when there was no file or it
    /// could not be read.
    seen: Option<String>,
}

#[derive(Debug, PartialEq)]
enum Problem {
    /// The file is there but could not be read: a lock, permissions, a failing disk.
    Unread(String),
    /// It was read, but not all of it could be used as it is: what was wrong,
    /// the file's bytes as they were, and how many entries were left out (none
    /// when nothing in it could be read: the whole file).
    Damaged { why: String, bytes: Vec<u8>, left_out: Option<usize> },
}

/// What the island says after agenda.json was read but not whole: how much of
/// it was left out and where the file as it was is kept. Never an item's text.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Notice {
    /// Entries left out; none when the whole file could not be read.
    pub left_out: Option<usize>,
    /// The copy of the file as it was; none while no copy could be made (then
    /// nothing is saved over the file until one is).
    pub copy: Option<String>,
}

/// Reads the agenda at `path`: empty when there is no file yet (or an empty one:
/// there is nothing in it to lose).
fn load(path: &Path) -> Loaded {
    let bytes = match std::fs::read(path) {
        Ok(bytes) => bytes,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Loaded::default(),
        Err(err) => return Loaded { problem: Some(Problem::Unread(err.to_string())), ..Loaded::default() },
    };
    let seen = Some(crate::hooks::fingerprint(&bytes));
    // Notepad saves UTF-8 with a byte-order mark, which serde_json refuses, and
    // Windows PowerShell 5's `Out-File` and `>` save UTF-16 (`settings::json_bytes`).
    let text = match settings::json_bytes(&bytes) {
        Ok(text) => text,
        Err(why) => {
            let problem = Some(Problem::Damaged { why, bytes, left_out: None });
            return Loaded { problem, seen, ..Loaded::default() };
        }
    };
    if text.iter().all(u8::is_ascii_whitespace) {
        return Loaded { seen, ..Loaded::default() };
    }
    let (items, why, left_out) = match serde_json::from_slice::<Value>(&text) {
        Ok(Value::Array(entries)) => {
            let (items, notes) = read_entries(&entries);
            let left_out = entries.len() - items.len();
            (items, (!notes.is_empty()).then(|| notes.join("; ")), Some(left_out))
        }
        Ok(_) => (Vec::new(), Some("not a list of items".to_string()), None),
        Err(err) => (Vec::new(), Some(err.to_string()), None),
    };
    drop(text);
    let problem = why.map(|why| Problem::Damaged { why, bytes, left_out });
    Loaded { items, problem, seen }
}

/// Every entry that can be used, each on its own, and a note for each one that
/// was left out or had to be changed to fit ("item 3: …").
fn read_entries(entries: &[Value]) -> (Vec<Item>, Vec<String>) {
    let mut items: Vec<Item> = Vec::with_capacity(entries.len());
    let mut notes = Vec::new();
    let mut ids: HashSet<String> = HashSet::new();
    for (n, entry) in entries.iter().enumerate() {
        let n = n + 1;
        // Field by field, so one value of the wrong type ("done": null, a time
        // written as a number) costs that value, not the entry.
        let field = |key: &str| entry.get(key).and_then(Value::as_str).map(str::to_string);
        let flag = |key: &str| entry.get(key).and_then(Value::as_bool).unwrap_or(false);
        let (Some(text), Some(date)) = (field("text"), field("date")) else {
            notes.push(format!("item {n}: left out (no text or date)"));
            continue;
        };
        let mut item = Item {
            id: field("id").unwrap_or_default(),
            text,
            date,
            time: field("time"),
            done: flag("done"),
            repeat: entry.get("repeat").and_then(|rule| serde_json::from_value(rule.clone()).ok()),
            early: entry.get("early").and_then(Value::as_u64).and_then(|n| n.try_into().ok()).unwrap_or(0),
            later: field("later"),
            seen: field("seen"),
            star: flag("star"),
            of: field("of"),
            rest: entry.as_object().map(beside).unwrap_or_default(),
        };
        // A missing, odd or repeated id gets a new one: ids are Nobi's own
        // handles, and the entry itself is worth keeping.
        if !is_id(&item.id) || ids.contains(&item.id) {
            item.id = fresh_id(&ids, n);
        }
        let Some(item) = item.sanitized() else {
            notes.push(format!("item {n}: left out (empty text, or a date that is not a real YYYY-MM-DD day)"));
            continue;
        };
        if serde_json::from_value::<Item>(entry.clone()).ok().as_ref() != Some(&item) {
            notes.push(format!("item {n}: changed to fit"));
        }
        ids.insert(item.id.clone());
        items.push(item);
    }
    (items, notes)
}

/// What stands in an entry besides the fields known here.
fn beside(entry: &Map<String, Value>) -> Map<String, Value> {
    let unknown = entry.iter().filter(|(key, _)| !FIELDS.contains(&key.as_str()));
    unknown.map(|(key, value)| (key.clone(), value.clone())).collect()
}

/// An id no other entry has, for entry `n`.
fn fresh_id(taken: &HashSet<String>, n: usize) -> String {
    (0..)
        .map(|k| if k == 0 { format!("restored-{n}") } else { format!("restored-{n}-{k}") })
        .find(|id| !taken.contains(id))
        .unwrap_or_default()
}

/// Copies `bytes` (agenda.json as it was) beside it as
/// agenda.json.unreadable-<stamp>, readable by the user alone. A copy of the
/// same bytes made earlier is used again, so starting with the same broken file
/// does not pile up copies.
fn keep_aside(path: &Path, bytes: &[u8]) -> std::io::Result<PathBuf> {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let prefix = format!("{name}.unreadable-");
    if let Some(entries) = path.parent().and_then(|dir| std::fs::read_dir(dir).ok()) {
        let earlier = entries.flatten().map(|e| e.path()).find(|p| {
            p.file_name().is_some_and(|n| n.to_string_lossy().starts_with(&prefix))
                && std::fs::metadata(p).is_ok_and(|m| m.len() == bytes.len() as u64)
                && std::fs::read(p).is_ok_and(|have| have == bytes)
        });
        if let Some(earlier) = earlier {
            return Ok(earlier);
        }
    }
    settings::write_new_private(&path.with_file_name(format!("{prefix}{}", crate::sys::local_time().compact())), bytes)
}

// ── Writing the file ─────────────────────────────────────────────────────────

/// Writes the agenda to a temporary file beside agenda.json and renames it into
/// place, so a crash or a full disk mid-write leaves the old file whole. A link
/// stays a link: the file it names is replaced. Returns the bytes written.
fn save_to(path: &Path, items: &[Item]) -> std::io::Result<Vec<u8>> {
    if let Some(dir) = path.parent().filter(|d| !d.as_os_str().is_empty()) {
        settings::private_dir(dir)?;
    }
    let mut json = serde_json::to_vec_pretty(items).map_err(std::io::Error::other)?;
    json.push(b'\n');
    let target = settings::real_path(path);
    let temp = settings::temp_beside(&target, "tmp");
    let written = settings::write_private(&temp, &json).and_then(|()| std::fs::rename(&temp, &target));
    if written.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    written.map(|()| json)
}

/// The agenda in memory, and what has to happen before agenda.json may be replaced.
struct Agenda {
    items: Vec<Item>,
    guard: Guard,
    /// The fingerprint of agenda.json as Nobi last read or wrote it: a file
    /// that no longer matches was changed outside Nobi.
    seen: Option<String>,
    /// What the island says about a file read but not whole, until the user
    /// dismisses it: a save doesn't bring back what was left out.
    notice: Option<Notice>,
    /// What takes back the last change made here.
    back: Back,
}

/// The last change, the other way round: entries as they were, ids that were not there, and where each stood.
#[derive(Default)]
struct Back {
    put: Vec<Item>,
    remove: HashSet<String>,
    places: HashMap<String, usize>,
}

impl Back {
    fn between(was: &[Item], is: &[Item]) -> Back {
        let new: HashMap<&str, &Item> = is.iter().map(|item| (item.id.as_str(), item)).collect();
        let places: HashMap<String, usize> = was.iter().enumerate().map(|(n, item)| (item.id.clone(), n)).collect();
        Back {
            put: was.iter().filter(|item| new.get(item.id.as_str()) != Some(item)).cloned().collect(),
            remove: is.iter().filter(|item| !places.contains_key(&item.id)).map(|item| item.id.clone()).collect(),
            places,
        }
    }

    /// Whether the change was about the note `id`.
    fn is_about(&self, id: &str) -> bool {
        self.remove.contains(id) || self.put.iter().any(|item| item.id == id)
    }
}

#[derive(Debug, PartialEq)]
enum Guard {
    /// Nothing: the file was read whole, there was none, or a copy of it is kept.
    Clear,
    /// The file could not be read. It is read again before each use, and
    /// nothing is saved over it until it can be.
    Unread,
    /// Not all of the file could be used and no copy of it could be made yet:
    /// these bytes are copied aside before anything replaces it.
    Copy(Vec<u8>),
}

impl Agenda {
    /// The agenda from what `load` found at `path`. A damaged file is copied
    /// aside at once. Also returns what to write to the log.
    fn from_loaded(path: &Path, loaded: Loaded) -> (Agenda, Option<String>) {
        let Loaded { items, problem, seen } = loaded;
        match problem {
            None => (Agenda { items, guard: Guard::Clear, seen, notice: None, back: Back::default() }, None),
            Some(Problem::Unread(why)) => (
                Agenda { items, guard: Guard::Unread, seen, notice: None, back: Back::default() },
                Some(format!(
                    "agenda: agenda.json could not be read ({why}); nothing is saved over it until it can be"
                )),
            ),
            Some(Problem::Damaged { why, bytes, left_out }) => {
                let kept = keep_aside(path, &bytes);
                let note = format!(
                    "agenda: agenda.json was not read whole ({why}); kept {} item(s); {}",
                    items.len(),
                    match &kept {
                        Ok(copy) => format!("the file as it was is kept as {}", copy.display()),
                        Err(err) =>
                            format!("no copy of it could be made ({err}); nothing is saved over it until one is"),
                    }
                );
                // Entries only changed to fit lose nothing worth a word on the island.
                let notice = (left_out != Some(0))
                    .then(|| Notice { left_out, copy: kept.as_ref().ok().map(|copy| copy.display().to_string()) });
                let guard = if kept.is_ok() { Guard::Clear } else { Guard::Copy(bytes) };
                (Agenda { items, guard, seen, notice, back: Back::default() }, Some(note))
            }
        }
    }

    /// Reads agenda.json again when it is not what Nobi last read or wrote,
    /// or when it could not be read before. A damaged file is copied aside as
    /// at start, and a file that went away reads as an empty agenda, as it
    /// would at start. One that cannot be read now keeps the list (reminders
    /// go on) and nothing is saved over it until it can be. Returns what to
    /// write to the log when something changed; never an item's text.
    fn refresh(&mut self, path: &Path) -> Option<String> {
        let loaded = load(path);
        let unread = self.guard == Guard::Unread;
        if let Some(Problem::Unread(why)) = &loaded.problem {
            if unread {
                return None;
            }
            self.guard = Guard::Unread;
            return Some(format!(
                "agenda: agenda.json could not be read ({why}); nothing is saved over it until it can be"
            ));
        }
        if !unread && loaded.seen == self.seen {
            return None;
        }
        let (fresh, note) = Agenda::from_loaded(path, loaded);
        // What was said about an earlier read stays until dismissed.
        let earlier = self.notice.take();
        *self = fresh;
        if self.notice.is_none() {
            self.notice = earlier;
        }
        Some(note.unwrap_or_else(|| {
            if unread {
                "agenda: agenda.json can be read again".to_string()
            } else {
                format!("agenda: agenda.json changed outside Nobi; read it again ({} item(s))", self.items.len())
            }
        }))
    }

    /// The list to show, in order: refused while the file cannot be read, so
    /// an unreadable agenda never looks like an empty one.
    fn listed(&self, now: &str) -> Result<Vec<Item>, String> {
        if self.guard == Guard::Unread {
            return Err(UNREADABLE.to_string());
        }
        Ok(self.at(now))
    }

    /// The list as it stands at `now`, in order.
    fn at(&self, now: &str) -> Vec<Item> {
        let mut items = self.items.clone();
        tidy(&mut items, now);
        items
    }

    /// The list with the last change taken back, if that one was about the note `id`: what another
    /// window has done since is not undone here.
    fn undone(&self, id: &str) -> Option<Vec<Item>> {
        if !self.back.is_about(id) {
            return None;
        }
        let ids: HashSet<&str> = self.back.put.iter().map(|item| item.id.as_str()).collect();
        let stays = |item: &&Item| !self.back.remove.contains(&item.id) && !ids.contains(item.id.as_str());
        let mut items: Vec<Item> = self.items.iter().filter(stays).chain(&self.back.put).cloned().collect();
        items.sort_by_key(|item| self.back.places.get(&item.id));
        Some(items)
    }

    /// Saves `next` over the file at `path` and only then makes it the agenda,
    /// so a change that could not be saved leaves the list as it was.
    /// Lines for the log go to `log`.
    fn apply(&mut self, path: &Path, next: Vec<Item>, log: &mut Vec<String>) -> Result<(), String> {
        match &self.guard {
            Guard::Clear => {}
            Guard::Unread => {
                return Err(pick(
                    "Nobi couldn't read agenda.json, so it doesn't save over it. Check the file, then try again.",
                    "Nobi agenda.json dosyasını okuyamadı, bu yüzden üzerine kaydetmiyor. Dosyayı kontrol edip yeniden dene.",
                )
                .to_string());
            }
            Guard::Copy(bytes) => match keep_aside(path, bytes) {
                Ok(copy) => {
                    log.push(format!("agenda: the damaged agenda.json is kept as {}", copy.display()));
                    if let Some(notice) = &mut self.notice {
                        notice.copy = Some(copy.display().to_string());
                    }
                    self.guard = Guard::Clear;
                }
                Err(err) => {
                    log.push(format!("agenda: still no copy of the damaged agenda.json ({err}); not saving"));
                    return Err(pick(
                        "Couldn't keep a copy of the damaged agenda.json, so nothing was saved over it.",
                        "Bozuk agenda.json dosyasının kopyası alınamadı, bu yüzden üzerine kaydedilmedi.",
                    )
                    .to_string());
                }
            },
        }
        let written = save_to(path, &next).map_err(|err| {
            log.push(format!("agenda: save failed: {err}"));
            pick("Couldn't save the agenda.", "Ajanda kaydedilemedi.").to_string()
        })?;
        // Nobi's own write is not a change made outside it.
        self.seen = Some(crate::hooks::fingerprint(&written));
        self.back = Back::between(&self.items, &next);
        self.items = next;
        Ok(())
    }
}

fn open(path: &Path) -> Agenda {
    let (agenda, note) = Agenda::from_loaded(path, load(path));
    if let Some(note) = note {
        crate::log::line(note);
    }
    agenda
}

/// The agenda: read from agenda.json the first time it is needed, and again
/// whenever the file changed since, or could not be read before (a lock let
/// go, a network home that answers now). Whoever reads it may be the first to see that (the mascot's satchel, a
/// question in the bubble): `CHANGED` keeps it for the one who tells the pages.
fn agenda() -> MutexGuard<'static, Agenda> {
    static AGENDA: OnceLock<Mutex<Agenda>> = OnceLock::new();
    let mut opened = false;
    let mut agenda = AGENDA
        .get_or_init(|| {
            opened = true;
            Mutex::new(open(&path()))
        })
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    let note = if opened { None } else { agenda.refresh(&path()) };
    if let Some(note) = note {
        CHANGED.store(true, Ordering::SeqCst);
        crate::log::line(note);
    }
    agenda
}

/// It was read again since anybody has told the pages so.
static CHANGED: AtomicBool = AtomicBool::new(false);

// ── The list ─────────────────────────────────────────────────────────────────

/// "YYYY-MM-DD HH:MM", local.
fn now() -> String {
    crate::sys::local_time().stamp()[..16].to_string()
}

/// 1 Monday … 7 Sunday, for "2026-12-24".
pub fn weekday(date: &str) -> u8 {
    match repeat::weekday(day_number(date)) {
        0 => 7,
        day => day as u8,
    }
}

/// Drops finished items well in the past, moves a series nobody ticked on to its latest day, and keeps
/// the list in order.
fn tidy(items: &mut Vec<Item>, now: &str) {
    let today = day_number(now);
    let keep = |i: &Item| if i.of.is_some() { KEEP_TICKS_DAYS } else { KEEP_DONE_DAYS };
    items.retain(|i| !i.done || today - day_number(&i.date) <= keep(i));
    for item in items.iter_mut().filter(|i| i.repeat.is_some()) {
        *item = moments::rolled(std::mem::take(item), now);
    }
    items.sort_by_key(Item::key);
}

/// The list with `item` added, or put in place of the one with its id. When
/// that leaves no room, the oldest finished item makes room; when none is
/// finished, the put is refused with `agenda_full`. Nothing else is dropped,
/// least of all the item being put.
fn with_item(items: &[Item], item: Item, now: &str) -> Result<Vec<Item>, String> {
    let id = item.id.clone();
    let mut next = items.to_vec();
    match next.iter_mut().find(|i| i.id == id) {
        Some(existing) => *existing = item,
        None => next.push(item),
    }
    tidy(&mut next, now);
    if make_room(&mut next, items.len(), &id) {
        Ok(next)
    } else {
        Err(FULL.to_string())
    }
}

/// Lets the oldest finished item go where there is one too many, but never the
/// one called `but`; false when none is finished. A file written by hand may
/// hold more than MAX_ITEMS: it keeps what it `had`, but does not grow.
fn make_room(items: &mut Vec<Item>, had: usize, but: &str) -> bool {
    if items.len() <= MAX_ITEMS.max(had) {
        return true;
    }
    // In date order, the first finished item is the oldest.
    let oldest_done = items.iter().position(|i| i.done && i.id != but);
    oldest_done.map(|n| items.remove(n)).is_some()
}

/// The agenda, or `agenda_unreadable` while agenda.json exists but cannot be
/// read (it is tried again on every call).
#[tauri::command(async)]
pub fn agenda_list() -> Result<Vec<Item>, String> {
    agenda().listed(&now())
}

/// Adds an item, or replaces the one with the same id.
#[tauri::command(async)]
pub fn agenda_put(app: AppHandle, item: Item) -> Result<Vec<Item>, String> {
    let item = item.sanitized().ok_or_else(|| pick("That item isn't valid.", "Bu kayıt geçerli değil.").to_string())?;
    let mut agenda = agenda();
    let next = with_item(&agenda.items, item, &now())?;
    commit(&app, &mut agenda, next)
}

/// The user's answer to a note: "done", "open" (the tick taken back), "seen", "tomorrow", or so many
/// minutes. One way for the card, the pill, the mascot's bubble and a notification's button, and it goes
/// by the note as it is now: what a page holds may be older. A note that is gone stays gone.
#[tauri::command(async)]
pub fn agenda_answer(app: AppHandle, id: String, answer: String) -> Result<Vec<Item>, String> {
    let answer = Answer::read(&answer).ok_or("bad_answer")?;
    let now = now();
    let mut agenda = agenda();
    let next = moments::answered(&agenda.at(&now), &id, answer, &now);
    let answered = change(&app, &mut agenda, next, &now)?;
    drop(agenda);
    reminders::take_away(&app, &id);
    Ok(answered)
}

/// Everything earlier days left undone, moved to today.
#[tauri::command(async)]
pub fn agenda_carry(app: AppHandle) -> Result<Vec<Item>, String> {
    let now = now();
    let mut agenda = agenda();
    let next = moments::carried(&agenda.at(&now), &now);
    change(&app, &mut agenda, Some(next), &now)
}

/// Takes the last change back, if it was about the note `id`.
#[tauri::command(async)]
pub fn agenda_undo(app: AppHandle, id: String) -> Result<Vec<Item>, String> {
    let mut agenda = agenda();
    let next = agenda.undone(&id);
    change(&app, &mut agenda, next, &now())
}

/// What the island says about an agenda.json that was read but not whole, if anything.
#[tauri::command(async)]
pub fn agenda_notice() -> Option<Notice> {
    agenda().notice.clone()
}

#[tauri::command(async)]
pub fn agenda_notice_dismiss() {
    agenda().notice = None;
}

#[tauri::command(async)]
pub fn agenda_delete(app: AppHandle, id: String) -> Result<Vec<Item>, String> {
    let mut agenda = agenda();
    let next = agenda.items.iter().filter(|i| i.id != id).cloned().collect();
    commit(&app, &mut agenda, next)
}

/// Saves `next`, unless nothing has changed.
fn change(app: &AppHandle, agenda: &mut Agenda, next: Option<Vec<Item>>, now: &str) -> Result<Vec<Item>, String> {
    let Some(mut next) = next else { return agenda.listed(now) };
    tidy(&mut next, now);
    make_room(&mut next, agenda.items.len(), "");
    if next == agenda.items {
        return agenda.listed(now);
    }
    commit(app, agenda, next)
}

fn commit(app: &AppHandle, agenda: &mut Agenda, next: Vec<Item>) -> Result<Vec<Item>, String> {
    let mut log = Vec::new();
    let applied = agenda.apply(&path(), next, &mut log);
    for line in log {
        crate::log::line(line);
    }
    applied?;
    let _ = app.emit("agenda-changed", &agenda.items);
    satchel::changed(app);
    Ok(agenda.items.clone())
}

// ── Reminders ────────────────────────────────────────────────────────────────

/// The first time this version runs, what was due by now is taken as read: before, a reminder came once and was
/// over, and a whole morning's notes would wait on the pill at once.
fn read_by_now(app: &AppHandle, now: &str) {
    if crate::current(app).agenda_stays {
        return;
    }
    let mut agenda = agenda();
    let next = moments::all_read(&agenda.at(now), now);
    // A file that can't be read, or written, now is caught up on at the next start.
    if agenda.guard == Guard::Unread || change(app, &mut agenda, Some(next), now).is_err() {
        return;
    }
    drop(agenda);
    crate::store(app, settings::Settings { agenda_stays: true, ..crate::current(app) });
}

/// Wakes every 30 seconds and reminds of items whose time has come, and of what
/// is about to begin in the user's calendars. What came due while the app was
/// closed waits on the island, without a sound.
pub fn spawn_reminders(app: AppHandle) {
    reminders::listen(&app);
    std::thread::spawn(move || {
        let begun = now();
        read_by_now(&app, &begun);
        let mut reminders = reminders::Reminders::new(&begun);
        reminders.pass_over(&calendars::turn(&app, &begun), &begun);
        loop {
            std::thread::sleep(Duration::from_secs(30));
            // Linux: follow a time-zone change (for quiet hours, log stamps and
            // the rest too: the zone is process-wide).
            crate::sys::refresh_time_zone();
            crate::presence::tick(&app);
            let now = now();
            let Some(new_day) = reminders.turns(&now) else { continue };
            let agenda = agenda();
            let changed = CHANGED.swap(false, Ordering::SeqCst);
            let items = agenda.at(&now);
            // Changed outside Nobi, or what comes again has a new day: the island shows the list as it is now.
            if (changed || new_day) && agenda.guard != Guard::Unread {
                let _ = app.emit("agenda-changed", &items);
            }
            drop(agenda);
            let events = calendars::turn(&app, &now);
            let (notes, events) = reminders.step(&items, &events, &now);
            reminders::remind(&app, &notes, &events);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(id: &str, date: &str, time: Option<&str>, done: bool) -> Item {
        Item {
            id: id.into(),
            text: format!("item {id}"),
            date: date.into(),
            time: time.map(Into::into),
            done,
            ..Item::default()
        }
    }

    fn daily(id: &str, date: &str) -> Item {
        let rule = serde_json::json!({ "every": "day", "since": "2026-11-01" });
        Item { repeat: serde_json::from_value(rule).unwrap(), ..item(id, date, None, false) }
    }

    /// A folder of its own for one test, removed when dropped.
    struct Dir(PathBuf);

    impl Dir {
        fn new(name: &str) -> Dir {
            let dir = std::env::temp_dir().join(format!("nobi-agenda-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            Dir(dir)
        }

        fn file(&self) -> PathBuf {
            self.0.join("agenda.json")
        }

        /// The copies kept beside agenda.json.
        fn copies(&self) -> Vec<PathBuf> {
            let mut found: Vec<PathBuf> = std::fs::read_dir(&self.0)
                .unwrap()
                .flatten()
                .map(|e| e.path())
                .filter(|p| p.file_name().unwrap().to_string_lossy().starts_with("agenda.json.unreadable-"))
                .collect();
            found.sort();
            found
        }
    }

    impl Drop for Dir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn ids(items: &[Item]) -> Vec<&str> {
        items.iter().map(|i| i.id.as_str()).collect()
    }

    #[test]
    fn dates_and_times_are_checked() {
        for good in ["2026-11-15", "2026-01-31", "2026-04-30", "2024-02-29", "2000-02-29", "2026-12-31"] {
            assert!(is_date(good), "{good}");
        }
        for bad in [
            "2026-13-01",
            "2026-1-15",
            "26-11-15",
            "2026/11/15",
            "2026-11-00",
            "abcd-ef-gh",
            "2026-02-30",
            "2026-04-31",
            "2026-02-29",
            "1900-02-29",
            "2026-11-+1",
            "+026-11-15",
        ] {
            assert!(!is_date(bad), "{bad}");
        }
        assert!(is_time("09:30") && is_time("23:59"));
        for bad in ["24:00", "9:30", "09:60", "0930", "ab:cd"] {
            assert!(!is_time(bad), "{bad}");
        }
    }

    #[test]
    fn bad_items_are_refused_or_cleaned() {
        assert!(item("", "2026-11-15", None, false).sanitized().is_none());
        assert!(item("a b", "2026-11-15", None, false).sanitized().is_none());
        let mut blank = item("x", "2026-11-15", None, false);
        blank.text = "   ".into();
        assert!(blank.sanitized().is_none());
        let odd_time = item("x", "2026-11-15", Some("99:99"), false).sanitized().unwrap();
        assert_eq!(odd_time.time, None);
        let mut long = item("x", "2026-11-15", None, false);
        long.text = "ş".repeat(500);
        assert_eq!(long.sanitized().unwrap().text.chars().count(), MAX_TEXT);
    }

    #[test]
    fn old_finished_items_go_and_the_rest_stay_in_order() {
        let mut items = vec![
            item("late", "2026-11-20", Some("18:00"), false),
            item("old-done", "2026-09-01", None, true),
            item("old-open", "2026-09-01", None, false),
            item("early", "2026-11-20", Some("08:00"), false),
        ];
        tidy(&mut items, "2026-11-15");
        assert_eq!(ids(&items), ["old-open", "early", "late"]);
    }

    #[test]
    fn a_series_goes_on_by_itself_and_its_ticks_go_sooner() {
        let tick = |id: &str, date: &str| Item { of: Some("s".into()), ..item(id, date, None, true) };
        let mut items = vec![
            daily("s", "2026-11-12"),
            tick("s-2026-11-07", "2026-11-07"),
            tick("s-2026-11-08", "2026-11-08"),
            item("done", "2026-11-01", None, true),
        ];
        tidy(&mut items, "2026-11-15");
        assert_eq!(ids(&items), ["done", "s-2026-11-08", "s"]);
        assert_eq!(items[2].date, "2026-11-15", "three days behind, and one row");
    }

    // ── Reading ───────────────────────────────────────────────────

    #[test]
    fn no_file_or_an_empty_one_is_an_empty_agenda() {
        let dir = Dir::new("empty");
        let missing = load(&dir.file());
        assert!(missing.items.is_empty() && missing.problem.is_none());
        std::fs::write(dir.file(), b"\xEF\xBB\xBF  \n").unwrap();
        let blank = load(&dir.file());
        assert!(blank.items.is_empty() && blank.problem.is_none());
    }

    #[test]
    fn a_file_the_app_wrote_reads_back_whole() {
        let dir = Dir::new("roundtrip");
        let items = vec![item("a", "2026-11-15", Some("09:30"), false), item("b", "2026-11-16", None, true)];
        save_to(&dir.file(), &items).unwrap();
        let loaded = load(&dir.file());
        assert_eq!(loaded.items, items);
        assert_eq!(loaded.problem, None);
    }

    #[test]
    fn a_byte_order_mark_and_one_bad_entry_cost_nothing_else() {
        let dir = Dir::new("bom");
        // PowerShell 5's `Set-Content -Encoding UTF8` writes a BOM; a hand edit left
        // one entry with "done": null and one with the time as a number.
        let mut file = b"\xEF\xBB\xBF".to_vec();
        file.extend_from_slice(
            br#"[
  {"id": "a", "text": "Dentist", "date": "2026-11-20", "time": "09:30", "done": false},
  {"id": "b", "text": "Call mum", "date": "2026-11-21", "time": null, "done": null},
  {"id": "c", "text": "Gym", "date": "2026-11-22", "time": 930},
  {"id": "d", "text": "", "date": "2026-11-22"},
  {"id": "e", "text": "No date"},
  42,
  {"id": "f", "text": "Review PR", "date": "2026-11-23", "time": "14:00", "done": true}
]"#,
        );
        std::fs::write(dir.file(), &file).unwrap();
        let loaded = load(&dir.file());
        assert_eq!(ids(&loaded.items), ["a", "b", "c", "f"]);
        assert_eq!(
            loaded.items[0],
            Item {
                id: "a".into(),
                text: "Dentist".into(),
                date: "2026-11-20".into(),
                time: Some("09:30".into()),
                done: false,
                ..Item::default()
            }
        );
        assert!(!loaded.items[1].done, "a null 'done' reads as not done");
        assert_eq!(loaded.items[2].time, None, "a time that is not HH:MM is dropped, the item stays");
        assert!(loaded.items[3].done);
        match loaded.problem {
            Some(Problem::Damaged { why, bytes, left_out }) => {
                assert_eq!(bytes, file, "the copy is of the file exactly as it was");
                assert_eq!(left_out, Some(3), "{why}");
                for n in ["item 2", "item 3", "item 4", "item 5", "item 6"] {
                    assert!(why.contains(n), "{why}");
                }
                assert!(!why.contains("item 1:") && !why.contains("item 7"), "{why}");
            }
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn what_a_note_can_have_besides_is_read_and_written_and_costs_nothing_where_it_is_not() {
        let dir = Dir::new("fields");
        let full = r#"{"id":"a","text":"Team sync","date":"2026-12-28","time":"09:30","done":false,
            "repeat":{"every":"week","n":2,"on":[1,4],"since":"2026-12-28"},"early":10,"later":"2026-12-28 09:40",
            "seen":"2026-12-28 09:20","star":true,"of":"b"}"#;
        std::fs::write(dir.file(), format!("[{full}]")).unwrap();
        let loaded = load(&dir.file());
        assert_eq!(loaded.problem, None);
        let entry: Value = serde_json::from_str(full).unwrap();
        assert_eq!(serde_json::to_value(&loaded.items[0]).unwrap(), entry, "as it was written");
        assert_eq!(entry.as_object().unwrap().keys().filter(|key| !FIELDS.contains(&key.as_str())).count(), 0);
        assert_eq!(entry.as_object().unwrap().len(), FIELDS.len(), "every field there is");
        // A plain note is written as 4.5 wrote it, and 4.5 can read it.
        let plain = serde_json::to_string(&item("a", "2026-11-20", None, false)).unwrap();
        assert_eq!(plain, r#"{"id":"a","text":"item a","date":"2026-11-20","time":null,"done":false}"#);
    }

    #[test]
    fn what_another_version_wrote_stays() {
        let dir = Dir::new("later-version");
        let file = r##"[{"id":"a","text":"ok","date":"2026-11-20","time":null,"done":false,"color":"#f80","steps":[{"text":"one"}],"repeat":{"every":"day","since":"2026-11-20","until":"2027-01-01"}}]"##;
        std::fs::write(dir.file(), file).unwrap();
        let loaded = load(&dir.file());
        assert_eq!(loaded.problem, None, "nothing had to be changed to fit");
        // Through the page and back: it sends what it was given.
        let sent: Item = serde_json::from_value(serde_json::to_value(&loaded.items[0]).unwrap()).unwrap();
        save_to(&dir.file(), &[sent.sanitized().unwrap()]).unwrap();
        let written: Value = serde_json::from_slice(&std::fs::read(dir.file()).unwrap()).unwrap();
        assert_eq!(written, serde_json::from_str::<Value>(file).unwrap());
    }

    #[test]
    fn a_field_that_makes_no_sense_costs_itself_and_not_the_note() {
        let dir = Dir::new("odd-fields");
        let file =
            br#"[{"id":"a","text":"ok","date":"2026-11-20","time":"09:00","early":-5,"repeat":{"every":"fortnight"},
            "later":"tomorrow","seen":7,"star":"yes"},
            {"id":"b","text":"no time to be early for","date":"2026-11-20","early":10}]"#;
        std::fs::write(dir.file(), file).unwrap();
        let loaded = load(&dir.file());
        assert_eq!(loaded.items[0], Item { text: "ok".into(), ..item("a", "2026-11-20", Some("09:00"), false) });
        assert_eq!(loaded.items[1].early, 0);
        assert!(matches!(loaded.problem, Some(Problem::Damaged { left_out: Some(0), .. })), "a copy is kept");
    }

    #[test]
    fn missing_and_repeated_ids_get_new_ones() {
        let entries: Vec<Value> = serde_json::from_str(
            r#"[{"text": "one", "date": "2026-11-20"},
                {"id": "x", "text": "two", "date": "2026-11-20"},
                {"id": "x", "text": "three", "date": "2026-11-20"},
                {"id": "not ok!", "text": "four", "date": "2026-11-20"}]"#,
        )
        .unwrap();
        let (items, notes) = read_entries(&entries);
        assert_eq!(items.iter().map(|i| i.text.as_str()).collect::<Vec<_>>(), ["one", "two", "three", "four"]);
        let unique: HashSet<&str> = items.iter().map(|i| i.id.as_str()).collect();
        assert_eq!(unique.len(), 4, "{items:?}");
        assert!(items.iter().all(|i| is_id(&i.id)));
        assert_eq!(items[1].id, "x");
        assert_eq!(notes.len(), 3, "{notes:?}");
    }

    #[test]
    fn a_readable_agenda_lists_its_items_and_a_missing_one_is_empty() {
        // Only a file that is there and cannot be read is an error.
        let dir = Dir::new("listed");
        let (empty, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        assert_eq!(empty.listed("2026-11-20"), Ok(Vec::new()));
        save_to(&dir.file(), &[item("b", "2026-11-21", None, false), item("a", "2026-11-20", None, false)]).unwrap();
        let (agenda, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        assert_eq!(ids(&agenda.listed("2026-11-20").unwrap()), ["a", "b"], "in date order");
        // A damaged file lists what could be read.
        std::fs::write(dir.file(), br#"[{"id": "c", "text": "kept", "date": "2026-11-22"}, 7]"#).unwrap();
        let (damaged, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        assert_eq!(ids(&damaged.listed("2026-11-20").unwrap()), ["c"]);
    }

    #[test]
    fn a_file_that_is_not_a_list_is_kept_aside_before_anything_is_saved() {
        let dir = Dir::new("broken");
        std::fs::write(dir.file(), b"[{\"id\": \"a\", \"text\": \"half a file").unwrap();
        let (mut agenda, note) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        assert!(agenda.items.is_empty());
        assert_eq!(agenda.guard, Guard::Clear, "the copy is made at once");
        let copies = dir.copies();
        assert_eq!(copies.len(), 1);
        assert_eq!(std::fs::read(&copies[0]).unwrap(), b"[{\"id\": \"a\", \"text\": \"half a file");
        assert!(note.unwrap().contains(&copies[0].display().to_string()));

        // Starting again with the same broken file uses the same copy.
        let (_, again) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        assert_eq!(dir.copies(), copies);
        assert!(again.unwrap().contains(&copies[0].display().to_string()));

        // Now a change may be saved: the copy stays.
        let mut log = Vec::new();
        agenda.apply(&dir.file(), vec![item("n", "2026-11-20", None, false)], &mut log).unwrap();
        assert_eq!(ids(&load(&dir.file()).items), ["n"]);
        assert_eq!(dir.copies(), copies);
        assert!(log.is_empty(), "{log:?}");
    }

    #[test]
    fn a_file_that_cannot_be_read_is_never_written_over() {
        let dir = Dir::new("unread");
        // A folder where the file should be: reading it fails, and not with NotFound.
        std::fs::create_dir(dir.file()).unwrap();
        let loaded = load(&dir.file());
        assert!(matches!(loaded.problem, Some(Problem::Unread(_))), "{:?}", loaded.problem);
        let (mut agenda, note) = Agenda::from_loaded(&dir.file(), loaded);
        assert_eq!(agenda.guard, Guard::Unread);
        assert!(note.is_some());
        // The list says so instead of looking like an empty day.
        assert_eq!(agenda.listed("2026-11-20"), Err(UNREADABLE.to_string()));
        let mut log = Vec::new();
        let refused = agenda.apply(&dir.file(), vec![item("n", "2026-11-20", None, false)], &mut log);
        assert!(refused.is_err());
        assert!(agenda.items.is_empty(), "nothing changed in memory either");
        assert!(dir.file().is_dir(), "and nothing on disk");
        assert!(dir.copies().is_empty());
    }

    #[test]
    fn a_file_read_but_not_whole_is_said_until_dismissed() {
        let dir = Dir::new("notice");
        // A clean file: nothing to say.
        save_to(&dir.file(), &[item("a", "2026-11-20", None, false)]).unwrap();
        let (agenda, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        assert_eq!(agenda.notice, None);

        // Saved as UTF-16 by Windows PowerShell 5: read whole, nothing to say.
        let text = r#"[{"id": "a", "text": "Diş hekimi", "date": "2026-11-20", "time": "09:30", "done": false}]"#;
        let utf16: Vec<u8> = [0xFF, 0xFE].into_iter().chain(text.encode_utf16().flat_map(u16::to_le_bytes)).collect();
        std::fs::write(dir.file(), &utf16).unwrap();
        let loaded = load(&dir.file());
        assert_eq!(loaded.problem, None);
        assert_eq!(loaded.items[0].text, "Diş hekimi");

        // One entry on a day that doesn't exist, one that is fine.
        let file =
            br#"[{"id": "a", "text": "ok", "date": "2026-11-20"}, {"id": "b", "text": "never", "date": "2026-02-30"}]"#;
        std::fs::write(dir.file(), file).unwrap();
        let (mut agenda, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        let notice = agenda.notice.clone().expect("a notice");
        assert_eq!(notice.left_out, Some(1));
        let copy = notice.copy.expect("the copy is named");
        assert_eq!(std::fs::read(&copy).unwrap(), file, "{copy}");
        assert_eq!(ids(&agenda.items), ["a"]);

        // A save doesn't bring the entry back, so the notice stays.
        let mut log = Vec::new();
        agenda.apply(&dir.file(), vec![item("c", "2026-11-21", None, false)], &mut log).unwrap();
        assert!(agenda.notice.is_some());
        // Nor does a clean file written by hand meanwhile.
        write_items(&dir.file(), &[item("d", "2026-11-22", None, false)]);
        agenda.refresh(&dir.file());
        assert_eq!(ids(&agenda.items), ["d"]);
        assert!(agenda.notice.is_some());

        // A file that isn't JSON at all: the whole file.
        std::fs::write(dir.file(), b"[{\"id\": \"a\",, }]").unwrap();
        let (agenda, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        assert_eq!(agenda.notice.as_ref().map(|n| n.left_out), Some(None));
        // Marked UTF-16 but not UTF-16: the whole file too, and copied aside.
        std::fs::write(dir.file(), [0xFF, 0xFE, 0x5B]).unwrap();
        let (agenda, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        assert!(agenda.notice.is_some_and(|n| n.left_out.is_none() && n.copy.is_some()));
        // An entry only changed to fit loses nothing: no notice.
        std::fs::write(dir.file(), br#"[{"id": "a", "text": "ok", "date": "2026-11-20", "time": "9:30"}]"#).unwrap();
        let (agenda, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        assert_eq!(agenda.notice, None);
    }

    #[test]
    fn without_a_copy_nothing_is_saved_over_a_damaged_file() {
        // A folder that cannot be written to (it does not exist under a file).
        let dir = Dir::new("nocopy");
        std::fs::write(dir.0.join("blocker"), b"").unwrap();
        let path = dir.0.join("blocker").join("agenda.json");
        let loaded = Loaded {
            items: vec![item("a", "2026-11-20", None, false)],
            problem: Some(Problem::Damaged {
                why: "item 2: left out".into(),
                bytes: b"[...]".to_vec(),
                left_out: Some(1),
            }),
            seen: Some(crate::hooks::fingerprint(b"[...]")),
        };
        let (mut agenda, note) = Agenda::from_loaded(&path, loaded);
        assert_eq!(agenda.guard, Guard::Copy(b"[...]".to_vec()));
        assert!(note.unwrap().contains("no copy"));
        let mut log = Vec::new();
        let refused = agenda.apply(&path, vec![item("b", "2026-11-20", None, false)], &mut log);
        assert!(refused.is_err());
        assert_eq!(ids(&agenda.items), ["a"], "the list is as it was");
        assert_eq!(log.len(), 1, "{log:?}");
    }

    // ── Changes made outside Nobi ────────────────────────────────────────────

    fn write_items(path: &Path, items: &[Item]) {
        std::fs::write(path, serde_json::to_vec_pretty(items).unwrap()).unwrap();
    }

    #[test]
    fn a_change_made_outside_nobi_is_read_and_kept() {
        let dir = Dir::new("outside");
        save_to(&dir.file(), &[item("a", "2026-11-20", None, false)]).unwrap();
        let (mut agenda, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        assert_eq!(agenda.refresh(&dir.file()), None, "nothing changed");

        // A hand edit (or a sync client, or a `git pull`) adds b while Nobi runs.
        write_items(&dir.file(), &[item("a", "2026-11-20", None, false), item("b", "2026-11-20", None, false)]);
        let note = agenda.refresh(&dir.file()).expect("read again");
        assert!(note.contains("changed outside Nobi"), "{note}");
        assert!(!note.contains("item a"), "no item's text in the log: {note}");
        assert_eq!(ids(&agenda.listed("2026-11-20").unwrap()), ["a", "b"]);

        // A change made in Nobi now applies to that list instead of writing over it.
        let next = with_item(&agenda.items, item("c", "2026-11-20", None, false), "2026-11-20").unwrap();
        let mut log = Vec::new();
        agenda.apply(&dir.file(), next, &mut log).unwrap();
        assert_eq!(ids(&load(&dir.file()).items), ["a", "b", "c"]);
        assert!(dir.copies().is_empty());
        assert!(log.is_empty(), "{log:?}");
        // Nobi's own write is not taken for a change made outside it.
        assert_eq!(agenda.refresh(&dir.file()), None);
    }

    #[test]
    fn a_broken_outside_write_is_copied_aside_once() {
        let dir = Dir::new("outside-broken");
        save_to(&dir.file(), &[item("a", "2026-11-20", None, false)]).unwrap();
        let (mut agenda, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        std::fs::write(dir.file(), b"[{\"id\": \"a\", \"text\": \"half").unwrap();
        let note = agenda.refresh(&dir.file()).expect("read again");
        assert!(note.contains("not read whole"), "{note}");
        assert_eq!(agenda.guard, Guard::Clear, "the copy is made at once");
        assert_eq!(dir.copies().len(), 1);
        assert_eq!(agenda.refresh(&dir.file()), None, "the same file is not read as a new change");
        // Fixed outside: read again.
        write_items(&dir.file(), &[item("b", "2026-11-20", None, false)]);
        assert!(agenda.refresh(&dir.file()).is_some());
        assert_eq!(ids(&agenda.items), ["b"]);
        assert_eq!(dir.copies().len(), 1);
    }

    #[test]
    fn a_file_removed_outside_nobi_reads_as_an_empty_agenda() {
        let dir = Dir::new("outside-gone");
        save_to(&dir.file(), &[item("a", "2026-11-20", None, false)]).unwrap();
        let (mut agenda, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        std::fs::remove_file(dir.file()).unwrap();
        assert!(agenda.refresh(&dir.file()).is_some());
        assert_eq!(agenda.listed("2026-11-20"), Ok(Vec::new()), "as it would be at start");
        assert_eq!(agenda.refresh(&dir.file()), None);
    }

    #[test]
    fn a_file_that_stops_being_readable_keeps_the_list_and_is_not_written_over() {
        let dir = Dir::new("outside-unread");
        save_to(&dir.file(), &[item("a", "2026-11-20", Some("09:00"), false)]).unwrap();
        let (mut agenda, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        // Something that cannot be read takes its place.
        std::fs::remove_file(dir.file()).unwrap();
        std::fs::create_dir(dir.file()).unwrap();
        let note = agenda.refresh(&dir.file()).expect("said so");
        assert!(note.contains("could not be read"), "{note}");
        assert_eq!(agenda.guard, Guard::Unread);
        assert_eq!(ids(&agenda.items), ["a"], "its reminder still comes");
        assert_eq!(agenda.listed("2026-11-20"), Err(UNREADABLE.to_string()));
        assert_eq!(agenda.refresh(&dir.file()), None, "said once");
        let mut log = Vec::new();
        assert!(agenda.apply(&dir.file(), vec![item("n", "2026-11-20", None, false)], &mut log).is_err());
        assert!(dir.file().is_dir(), "nothing written over it");
        // Readable again: what is there now is the agenda.
        std::fs::remove_dir(dir.file()).unwrap();
        write_items(&dir.file(), &[item("b", "2026-11-20", None, false)]);
        assert_eq!(agenda.refresh(&dir.file()).as_deref(), Some("agenda: agenda.json can be read again"));
        assert_eq!(agenda.guard, Guard::Clear);
        assert_eq!(ids(&agenda.items), ["b"]);
    }

    // ── Writing ─────────────────────────────────────────────────

    #[test]
    fn a_failed_save_leaves_the_list_as_it_was() {
        let dir = Dir::new("failed");
        std::fs::write(dir.0.join("blocker"), b"").unwrap();
        let path = dir.0.join("blocker").join("agenda.json");
        let mut agenda = Agenda {
            items: vec![item("a", "2026-11-20", None, false)],
            guard: Guard::Clear,
            seen: None,
            notice: None,
            back: Back::default(),
        };
        let next = with_item(&agenda.items, item("b", "2026-11-21", None, false), "2026-11-20").unwrap();
        let mut log = Vec::new();
        assert!(agenda.apply(&path, next, &mut log).is_err());
        assert_eq!(ids(&agenda.items), ["a"], "the new item is not kept in memory, so it is not reminded either");
        assert!(log[0].starts_with("agenda: save failed"), "{log:?}");
    }

    #[test]
    fn the_last_change_can_be_taken_back_and_only_that_one() {
        let dir = Dir::new("undo");
        let first =
            vec![daily("s", "2026-11-20"), item("a", "2026-11-20", None, false), item("b", "2026-11-21", None, false)];
        save_to(&dir.file(), &first).unwrap();
        let (mut agenda, _) = Agenda::from_loaded(&dir.file(), load(&dir.file()));
        assert!(agenda.undone("a").is_none(), "nothing has been changed yet");
        let mut log = Vec::new();
        let mut save = |agenda: &mut Agenda, next: Vec<Item>| agenda.apply(&dir.file(), next, &mut log).unwrap();
        let by_date = |mut items: Vec<Item>| {
            tidy(&mut items, "2026-11-20 10:00");
            items
        };

        // Deleted, and put back as it was.
        let without = agenda.items.iter().filter(|i| i.id != "a").cloned().collect();
        save(&mut agenda, without);
        assert_eq!(ids(&agenda.items), ["s", "b"]);
        let back = agenda.undone("a").unwrap();
        save(&mut agenda, by_date(back));
        assert_eq!(agenda.items, first);

        // A tick of a series leaves a copy and moves the entry: both are undone at once.
        let ticked = moments::answered(&agenda.items, "s", Answer::Done, "2026-11-20 10:00").unwrap();
        save(&mut agenda, by_date(ticked));
        assert_eq!(ids(&agenda.items), ["a", "s-2026-11-20", "s", "b"]);
        assert!(agenda.undone("a").is_none(), "the change was about another note");
        let back = agenda.undone("s").unwrap();
        save(&mut agenda, by_date(back));
        assert_eq!(agenda.items, first);

        // A change made outside Nobi: there is nothing of ours to take back any more.
        let next = with_item(&agenda.items, item("c", "2026-11-22", None, false), "2026-11-20").unwrap();
        save(&mut agenda, next);
        write_items(&dir.file(), &first);
        agenda.refresh(&dir.file());
        assert!(agenda.undone("c").is_none());
    }

    #[cfg(unix)]
    #[test]
    fn the_file_and_its_folder_are_private() {
        use std::os::unix::fs::PermissionsExt;
        let dir = Dir::new("private");
        let folder = dir.0.join("nobi");
        std::fs::create_dir(&folder).unwrap();
        std::fs::set_permissions(&folder, std::fs::Permissions::from_mode(0o755)).unwrap();
        let file = folder.join("agenda.json");
        std::fs::write(&file, b"[]").unwrap();
        std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o644)).unwrap();
        save_to(&file, &[item("a", "2026-11-20", None, false)]).unwrap();
        assert_eq!(std::fs::metadata(&file).unwrap().permissions().mode() & 0o777, 0o600);
        assert_eq!(std::fs::metadata(&folder).unwrap().permissions().mode() & 0o777, 0o700);
        let leftovers: Vec<_> = std::fs::read_dir(&folder).unwrap().flatten().map(|e| e.file_name()).collect();
        assert_eq!(leftovers, ["agenda.json"], "no temporary file is left behind");

        // A copy of a damaged file is private too.
        let copy = keep_aside(&file, b"{").unwrap();
        assert_eq!(std::fs::metadata(copy).unwrap().permissions().mode() & 0o777, 0o600);
    }

    #[cfg(unix)]
    #[test]
    fn a_linked_agenda_stays_a_link() {
        let dir = Dir::new("link");
        let real = dir.0.join("dotfiles-agenda.json");
        std::fs::write(&real, b"[]").unwrap();
        std::os::unix::fs::symlink(&real, dir.file()).unwrap();
        save_to(&dir.file(), &[item("a", "2026-11-20", None, false)]).unwrap();
        assert!(std::fs::symlink_metadata(dir.file()).unwrap().file_type().is_symlink());
        assert_eq!(ids(&load(&real).items), ["a"]);
    }

    #[test]
    fn a_full_agenda_refuses_new_items_instead_of_dropping_them() {
        let open: Vec<Item> =
            (0..MAX_ITEMS).map(|n| item(&format!("o{n}"), "2026-11-20", Some("12:00"), false)).collect();
        // The new item would sort first and used to be the one cut away.
        let early = item("early", "2026-11-01", None, false);
        assert_eq!(with_item(&open, early.clone(), "2026-11-15").unwrap_err(), FULL);
        // Changing an item that is there still works.
        let mut changed = open[5].clone();
        changed.done = true;
        let next = with_item(&open, changed, "2026-11-15").unwrap();
        assert_eq!(next.len(), MAX_ITEMS);
        assert!(next.iter().any(|i| i.id == "o5" && i.done));
        // A finished item makes room: the oldest one goes, open items stay.
        let mut with_done = open.clone();
        with_done[0] = item("done-late", "2026-11-25", None, true);
        with_done[1] = item("done-early", "2026-11-10", None, true);
        let next = with_item(&with_done, early, "2026-11-15").unwrap();
        assert_eq!(next.len(), MAX_ITEMS);
        assert!(next.iter().any(|i| i.id == "early"));
        assert!(!next.iter().any(|i| i.id == "done-early"));
        assert!(next.iter().any(|i| i.id == "done-late"));
        // Below the limit nothing is dropped.
        let few = vec![item("a", "2026-11-20", None, true)];
        assert_eq!(with_item(&few, item("b", "2026-11-01", None, false), "2026-11-15").unwrap().len(), 2);
    }

    #[test]
    fn a_tick_does_not_let_a_full_agenda_grow() {
        let mut items: Vec<Item> = (1..MAX_ITEMS).map(|n| item(&format!("o{n}"), "2026-11-20", None, false)).collect();
        items.push(daily("s", "2026-11-20"));
        let mut next = moments::answered(&items, "s", Answer::Done, "2026-11-20 10:00").unwrap();
        assert_eq!(next.len(), MAX_ITEMS + 1, "the series and its tick");
        tidy(&mut next, "2026-11-20 10:00");
        assert!(make_room(&mut next, items.len(), ""));
        assert_eq!(next.len(), MAX_ITEMS);
        assert!(next.iter().any(|i| i.id == "s" && i.date == "2026-11-21"), "it goes on all the same");
    }

    #[test]
    fn a_hand_made_list_over_the_limit_keeps_its_items() {
        let big: Vec<Item> =
            (0..MAX_ITEMS + 20).map(|n| item(&format!("i{n}"), "2026-11-20", None, n % 2 == 0)).collect();
        let next = with_item(&big, item("new", "2026-11-21", None, false), "2026-11-15").unwrap();
        assert_eq!(next.len(), big.len(), "one finished item made room, no more");
        let toggled = with_item(&big, Item { done: false, ..big[0].clone() }, "2026-11-15").unwrap();
        assert_eq!(toggled.len(), big.len());
    }
}
