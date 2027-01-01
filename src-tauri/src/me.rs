//! What the mascot knows about the user, because they said so: what to call them, when their birthday is,
//! which program a word of theirs means ("my mail"), and what is ahead of them ("I have an exam on Friday"),
//! until it is over. Nothing is found out, and nothing of it goes anywhere: it
//! is kept in `me.json` next to the settings, for this user alone, is no part of an export and goes along with
//! no question. Settings shows every word of it, each with a way to forget it.
//!
//! What it has said by itself, and when the user was last seen (`nudge.rs`), stands in the same file.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter};

use crate::agenda::day_number;
use crate::nudge::Memory;
use crate::occasion::{Occasion, Stage};
use crate::sys::{self, LocalTime};
use crate::{log, settings};

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Me {
    pub name: String,
    /// Month and day: "05-29".
    pub birthday: String,
    /// What they call it, and the name of the program.
    pub words: BTreeMap<String, String>,
    /// What is ahead of them (`occasion.rs`), the next one first.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub ahead: Vec<Occasion>,
}

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
struct Kept {
    #[serde(flatten)]
    me: Me,
    said: Memory,
}

/// As it is, and as it stands in the file.
struct Book {
    now: Kept,
    written: Vec<u8>,
}

const LONGEST: usize = 60;
const MOST_WORDS: usize = 40;
const MOST_AHEAD: usize = 20;

static BOOK: Mutex<Option<Book>> = Mutex::new(None);

fn path() -> PathBuf {
    settings::config_dir().join("me.json")
}

fn load(path: &Path) -> Kept {
    let bytes = sys::read_at_most(path, 64 * 1024);
    let mut file: Value = bytes.and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default();
    // One half that can't be read, from another version, doesn't cost the other.
    let said =
        file.get_mut("said").map(Value::take).and_then(|said| serde_json::from_value(said).ok()).unwrap_or_default();
    let mut me: Me = serde_json::from_value(file).unwrap_or_default();
    // A file somebody has written in says no more than a page could.
    me.name = clean(&me.name);
    me.birthday = day_of(&me.birthday).unwrap_or_default();
    me.words = std::mem::take(&mut me.words)
        .into_iter()
        .map(|(word, program)| (clean(&word), clean(&program)))
        .filter(|(word, program)| !word.is_empty() && !program.is_empty())
        .take(MOST_WORDS)
        .collect();
    let today = today(&sys::local_time());
    me.ahead = std::mem::take(&mut me.ahead).into_iter().filter_map(|one| one.sanitized(today)).collect();
    in_order(&mut me.ahead);
    Kept { me, said }
}

/// Days since 1970, by the clock on the wall.
fn today(now: &LocalTime) -> i64 {
    day_number(&format!("{:04}-{:02}-{:02}", now.year, now.month, now.day))
}

/// The next one first, and no more of them than somebody has.
fn in_order(ahead: &mut Vec<Occasion>) {
    ahead.sort_by(|a, b| (&a.date, &a.time).cmp(&(&b.date, &b.time)));
    ahead.truncate(MOST_AHEAD);
}

fn bytes_of(kept: &Kept) -> Vec<u8> {
    serde_json::to_vec_pretty(kept).unwrap_or_default()
}

fn book<T>(what: impl FnOnce(&mut Book) -> T) -> T {
    let mut book = BOOK.lock().unwrap_or_else(PoisonError::into_inner);
    what(book.get_or_insert_with(|| {
        let now = load(&path());
        Book { written: bytes_of(&now), now }
    }))
}

/// Changes it, in memory and in the file. Not on the main thread.
fn change<T>(what: impl FnOnce(&mut Kept) -> T) -> T {
    book(|book| {
        let answer = what(&mut book.now);
        let bytes = bytes_of(&book.now);
        if bytes != book.written {
            match settings::replace_private(&path(), &bytes) {
                Ok(()) => book.written = bytes,
                Err(err) => log::line(format!("me.json could not be written: {err}")),
            }
        }
        answer
    })
}

/// What `nudge.rs` remembers, to look into and to change.
pub fn remembers<T>(what: impl FnOnce(&mut Memory) -> T) -> T {
    change(|all| what(&mut all.said))
}

/// The same without the file, for what changes all the time …
pub fn remembers_for_now<T>(what: impl FnOnce(&mut Memory) -> T) -> T {
    book(|book| what(&mut book.now.said))
}

/// … and is written down now and then.
pub fn keep() {
    change(|_| ());
}

/// One line, and nothing in it that is no letter to look at.
fn clean(text: &str) -> String {
    let line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    line.chars().filter(|c| !c.is_control()).take(LONGEST).collect()
}

/// "05-29", if there is such a day.
fn day_of(text: &str) -> Option<String> {
    let (month, day) = text.split_once('-')?;
    let (month, day): (u32, u32) = (month.parse().ok()?, day.parse().ok()?);
    const DAYS: [u32; 12] = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let longest = *DAYS.get(month.checked_sub(1)? as usize)?;
    (1..=longest).contains(&day).then(|| format!("{month:02}-{day:02}"))
}

/// Whether it is somebody's birthday today. Who was born on 29 February has one every year.
fn is_today(birthday: &str, now: &LocalTime) -> bool {
    let leap = now.year.is_multiple_of(4) && (!now.year.is_multiple_of(100) || now.year.is_multiple_of(400));
    let birthday = if birthday == "02-29" && !leap { "02-28" } else { birthday };
    birthday == format!("{:02}-{:02}", now.month, now.day)
}

pub fn has_birthday(now: &LocalTime) -> bool {
    book(|book| is_today(&book.now.me.birthday, now))
}

fn told(app: &AppHandle) -> Me {
    let me = me_read();
    let _ = app.emit("me-changed", &me);
    me
}

#[tauri::command(async)]
pub fn me_read() -> Me {
    book(|book| book.now.me.clone())
}

/// The user says something of themselves: their "name", their "birthday", or, for a "word" of theirs, which
/// program that is. Nothing in its place forgets it.
#[tauri::command(async)]
pub fn me_tell(app: AppHandle, what: String, value: String, word: Option<String>) -> Me {
    change(|all| tell(&mut all.me, &what, &value, word.as_deref()));
    told(&app)
}

fn tell(me: &mut Me, what: &str, value: &str, word: Option<&str>) {
    let value = clean(value);
    match (what, word.map(clean)) {
        ("name", _) => me.name = value,
        ("birthday", _) if value.is_empty() => me.birthday.clear(),
        ("birthday", _) => me.birthday = day_of(&value).unwrap_or_else(|| std::mem::take(&mut me.birthday)),
        ("word", Some(word)) if value.is_empty() => {
            me.words.remove(&word);
        }
        ("word", Some(word)) if !word.is_empty() && (me.words.len() < MOST_WORDS || me.words.contains_key(&word)) => {
            me.words.insert(word, value);
        }
        _ => {}
    }
}

/// A day of theirs, mentioned to the mascot: `said`, in their own words. `wished`: it has wished them luck already, as
/// it is today. Spoken of again it is the same one.
#[tauri::command(async)]
pub fn me_ahead(
    app: AppHandle,
    kind: String,
    said: String,
    date: String,
    time: Option<String>,
    wished: bool,
) -> Me {
    let today = today(&sys::local_time());
    let one = Occasion { id: 0, kind, said, date, time, wished };
    change(|all| mention(&mut all.me.ahead, one, today));
    told(&app)
}

fn mention(ahead: &mut Vec<Occasion>, one: Occasion, today: i64) {
    let Some(one) = one.sanitized(today).filter(|one| day_number(&one.date) >= today) else { return };
    let id = ahead.iter().map(|one| one.id).max().unwrap_or_default() + 1;
    ahead.retain(|old| (&old.kind, &old.date) != (&one.kind, &one.date));
    ahead.push(Occasion { id, ..one });
    in_order(ahead);
}

/// That one is none of its business after all.
#[tauri::command(async)]
pub fn me_ahead_forget(app: AppHandle, id: u32) -> Me {
    change(|all| all.me.ahead.retain(|one| one.id != id));
    told(&app)
}

/// Which of what is ahead there is something to say of just now, and what. Those that nobody asks about any more go.
pub fn look_ahead(app: &AppHandle, now: &LocalTime) -> Option<(Stage, u32)> {
    let (day, minute) = (today(now), i64::from(now.hour * 60 + now.minute));
    let stage = |one: &Occasion| one.stage(day, minute);
    let (next, is_past) = book(|book| {
        let ahead = &book.now.me.ahead;
        let first = |it: Stage| ahead.iter().find(|one| stage(one) == it).map(|one| (it, one.id));
        // Luck can't wait, and how yesterday was can.
        (first(Stage::Luck).or_else(|| first(Stage::Went)), ahead.iter().any(|one| stage(one) == Stage::Past))
    });
    if is_past {
        change(|all| all.me.ahead.retain(|one| stage(one) != Stage::Past));
        told(app);
    }
    next
}

/// It has been spoken of: luck is wished once, and whoever was asked how it went is asked no more.
pub fn spoken_of(app: &AppHandle, id: u32, stage: Stage) {
    change(|all| match stage {
        Stage::Luck => all.me.ahead.iter_mut().filter(|one| one.id == id).for_each(|one| one.wished = true),
        _ => all.me.ahead.retain(|one| one.id != id),
    });
    told(app);
}

/// All of it, and when it has seen them last.
#[tauri::command(async)]
pub fn me_forget(app: AppHandle) -> Me {
    change(|all| *all = Kept::default());
    told(&app)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn on(year: u32, month: u32, day: u32) -> LocalTime {
        LocalTime { year, month, day, hour: 9, minute: 0, second: 0 }
    }

    #[test]
    fn it_knows_what_it_was_told_and_forgets_it() {
        let mut me = Me::default();
        tell(&mut me, "name", "  Ada\n Lovelace ", None);
        tell(&mut me, "birthday", "5-9", None);
        tell(&mut me, "word", "Thunderbird", Some("mail"));
        assert_eq!(
            (me.name.as_str(), me.birthday.as_str(), me.words["mail"].as_str()),
            ("Ada Lovelace", "05-09", "Thunderbird")
        );
        for nonsense in ["13-01", "02-30", "0-0", "may", "05"] {
            tell(&mut me, "birthday", nonsense, None);
            assert_eq!(me.birthday, "05-09", "{nonsense} is no day");
        }
        tell(&mut me, "password", "hunter2", None);
        tell(&mut me, "word", "", Some("mail"));
        tell(&mut me, "birthday", "", None);
        assert_eq!(me, Me { name: "Ada Lovelace".into(), ..Me::default() });
        tell(&mut me, "name", &"x".repeat(500), None);
        assert_eq!(me.name.len(), LONGEST);
    }

    #[test]
    fn what_is_ahead_stands_in_its_order_and_once() {
        let today = day_number("2027-01-01");
        let mut ahead = Vec::new();
        let mut says = |kind: &str, date: &str, time: Option<&str>| {
            let one = Occasion { kind: kind.into(), date: date.into(), time: time.map(Into::into), ..Occasion::default() };
            mention(&mut ahead, one, today);
            ahead.iter().map(|one| (one.id, one.date[8..].to_string(), one.time.clone())).collect::<Vec<_>>()
        };
        says("exam", "2027-01-15", None);
        assert_eq!(says("trip", "2027-01-08", None), [(2, "08".into(), None), (1, "15".into(), None)]);
        // "It begins at ten": the same exam.
        let now = says("exam", "2027-01-15", Some("10:00"));
        assert_eq!(now, [(2, "08".into(), None), (3, "15".into(), Some("10:00".into()))]);
        assert_eq!(says("exam", "2026-12-31", None).len(), 2, "what is over is not ahead");
        for day in 1..=28 {
            says("match", &format!("2027-02-{day:02}"), None);
        }
        assert_eq!(ahead.len(), MOST_AHEAD);
        assert_eq!(ahead[0].kind, "trip", "the next ones stay");
    }

    #[test]
    fn a_birthday_is_one_day_a_year() {
        assert!(is_today("12-24", &on(2026, 12, 24)));
        assert!(!is_today("12-24", &on(2026, 12, 25)) && !is_today("", &on(2026, 12, 25)));
        assert!(is_today("02-29", &on(2028, 2, 29)) && !is_today("02-29", &on(2028, 2, 28)));
        assert!(is_today("02-29", &on(2027, 2, 28)), "and in the years between, the day before March");
    }

    #[test]
    fn the_file_says_no_more_than_a_page_could() {
        let dir = std::env::temp_dir().join(format!("nobi-me-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("me.json");
        std::fs::write(
            &file,
            r#"{"name":"A\u0007da","birthday":"99-99","words":{"mail":"","post":"Geary"},"said":{"seen":5}}"#,
        )
        .unwrap();
        let kept = load(&file);
        assert_eq!((kept.me.name.as_str(), kept.me.birthday.as_str(), kept.me.words.len()), ("Ada", "", 1));
        let ahead = r#"{"ahead":[{"id":1,"kind":"exam","date":"2027-02-31"},{"id":2,"kind":"exam","date":"2020-01-15"},{"kind":"wedding"}]}"#;
        std::fs::write(&file, ahead).unwrap();
        assert_eq!(load(&file).me.ahead.iter().map(|one| one.id).collect::<Vec<_>>(), [2]);
        std::fs::write(&file, r#"{"name":"Ada","said":{"seen":"yesterday"}}"#).unwrap();
        assert_eq!(load(&file).me.name, "Ada", "what another version remembers costs nobody their name");
        std::fs::write(&file, "no json").unwrap();
        assert_eq!(load(&file), Kept::default());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
