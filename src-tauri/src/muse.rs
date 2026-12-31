//! A mind of its own for the mascot (`Settings::muse`, off until the user switches it on): now and then it thinks for
//! itself, with whoever answers the user's questions (`mind.rs`), and once a day it looks back. What it is asked and
//! what comes of it are the pages' (`src/core/muse.ts`, `src/island/muse.ts`). Here is what a page must not decide:
//! whether this is a moment for it, how often in a day it may, and what is kept.
//!
//! A thought never comes into anybody's typing, not while something waits for an answer, not in quiet hours, a call or
//! before a film; it gives way at once to a question of the user's own; and a plan that has reached its limit is left
//! alone until tomorrow. It has no hands: nothing it says is carried out here.
//!
//! What it remembers of the user is their own words, letter for letter (`quoted` in muse.ts), and stands in `mind.json`
//! next to the settings, for this user alone, with the pages of its diary. Settings shows every word of it, each with a
//! way to forget it. Forgetting goes by weight and not by age, and nights on which it wasn't up cost nothing.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::settings::Settings;
use crate::{chat, given, hands, hold, live, log, machine, mind, presence, quiet, settings, stroll, sys, talk};

/// `muse_often`: how often it may think.
pub const OFTEN: [&str; 3] = ["little", "normal", "often"];

// ── What it keeps ────────────────────────────────────────────────────────────

/// One thing it remembers.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Kept {
    id: u32,
    /// "said": the user's own words. "was": something that happened, one of `WAS`.
    kind: String,
    text: String,
    at: i64,
    /// Whose service has heard it, "here" where it never left; "" where the user lets everybody know.
    by: String,
    weight: f32,
    /// When it last came up, how often, and when the mascot last brought it up by itself.
    used: i64,
    uses: u16,
    told: i64,
}

/// A page of its diary: the day, what it wrote, and what that rests on: which part of the day, what, how much.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Page {
    day: u32,
    text: String,
    rows: Vec<(String, String, u32)>,
}

/// Something it said by itself: so that it doesn't say it again.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Line {
    at: i64,
    text: String,
}

/// How often it has thought, and what came of the last tries.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
struct Thinks {
    day: u32,
    times: u16,
    last: i64,
    /// So often in a row nobody answered, and until when it leaves it at that.
    failed: u8,
    rests: i64,
    /// The last day it has looked back on, as `day`.
    night: u32,
    /// How often it has tried to since: the day it tried on, and how many times.
    tried_on: u32,
    tried: u8,
    /// Lines of its own: on which day, how many and when the last one; how many in a row ran out unread, and until when
    /// there is none for that.
    said_on: u32,
    said: u8,
    last_said: i64,
    unread: u8,
    silent: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
struct Own {
    /// It has sat on a window: there is one first time, also when it was made to forget it.
    sat: bool,
    kept: Vec<Kept>,
    pages: Vec<Page>,
    lines: Vec<Line>,
    thinks: Thinks,
    /// The last number given to something it remembers: none is given twice.
    last: u32,
}

/// So many of the user's words and so many things that happened; and what the lightest of them weighs.
const MOST_SAID: usize = 40;
const MOST_WAS: usize = 20;
const LIGHTEST: f32 = 0.15;
const LONGEST: usize = 120;
/// What something weighs as it comes, and what it gains each time it comes up.
const SAID_WEIGHS: f32 = 0.6;
const WAS_WEIGHS: f32 = 0.4;
const USED: f32 = 0.15;
/// What a night leaves of it.
const SAID_FADES: f32 = 0.93;
const WAS_FADES: f32 = 0.85;
const MOST_PAGES: usize = 90;
const MOST_ROWS: usize = 12;
const MOST_LINES: usize = 20;
const LONGEST_PAGE: usize = 440;
/// What may have happened, and what a row of a page may be (`WAS` in muse.ts, `ROWS` and `PARTS` in muse-self.ts).
const WAS: [&str; 5] = ["window", "wish", "hat", "hours", "back"];
/// The one of them that can be only once.
const FIRST: &str = "window";
const ROWS: [&str; 16] = [
    "company", "watch", "explore", "play", "rest", "own", "stroked", "talked", "thrown", "naps", "window", "tricks",
    "hats", "finished", "hours", "came",
];
const PARTS: [&str; 5] = ["night", "morning", "noon", "afternoon", "evening"];

/// One line, without what is no letter to look at.
fn clean(text: &str, most: usize) -> String {
    let line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    line.chars().filter(|c| !c.is_control()).take(most).collect()
}

impl Own {
    /// What a file says is no more than a page could have said.
    fn tidy(mut self) -> Own {
        self.kept.retain(|one| {
            let fits = match one.kind.as_str() {
                "said" => !one.text.is_empty() && clean(&one.text, LONGEST) == one.text,
                "was" => WAS.contains(&one.text.as_str()),
                _ => false,
            };
            fits && one.weight.is_finite() && one.by.len() <= 80
        });
        for one in &mut self.kept {
            one.weight = one.weight.clamp(0.0, 1.0);
        }
        self.pages.retain(|page| page.day > 0 && fits(page));
        self.pages.truncate(MOST_PAGES);
        self.lines.retain(|line| !line.text.is_empty() && line.text.chars().count() <= LONGEST);
        self.last = self.kept.iter().map(|one| one.id).max().unwrap_or_default().max(self.last);
        self.drop_the_lightest();
        self
    }

    fn drop_the_lightest(&mut self) {
        self.kept.retain(|one| one.weight >= LIGHTEST);
        for (kind, most) in [("said", MOST_SAID), ("was", MOST_WAS)] {
            while self.kept.iter().filter(|one| one.kind == kind).count() > most {
                let lightest = (self.kept.iter().enumerate())
                    .filter(|(_, one)| one.kind == kind)
                    .min_by(|(_, a), (_, b)| a.weight.total_cmp(&b.weight).then(a.at.cmp(&b.at)))
                    .map(|(i, _)| i);
                let Some(i) = lightest else { break };
                self.kept.remove(i);
            }
        }
    }

    /// Keeps something. Said again it weighs more, and isn't kept twice.
    fn keep(&mut self, kind: &str, text: &str, by: &str, at: i64) -> bool {
        let text = clean(text, LONGEST);
        let (weight, is_one) = match kind {
            "said" => (SAID_WEIGHS, text.chars().count() >= 8 && given::held(&text).is_none()),
            "was" => (WAS_WEIGHS, WAS.contains(&text.as_str())),
            _ => return false,
        };
        if !is_one || by.is_empty() || by.len() > 80 {
            return false;
        }
        if text == FIRST && std::mem::replace(&mut self.sat, true) {
            return true;
        }
        let same = text.to_lowercase();
        if let Some(one) = self.kept.iter_mut().find(|one| one.kind == kind && one.text.to_lowercase() == same) {
            (one.weight, one.at) = ((one.weight + USED).min(1.0), at);
            return true;
        }
        self.last += 1;
        let one =
            Kept { id: self.last, kind: kind.into(), text, at, by: by.into(), weight, used: at, ..Kept::default() };
        self.kept.push(one);
        self.drop_the_lightest();
        true
    }

    /// It came up: `told`, because the mascot spoke of it.
    fn used(&mut self, id: u32, told: bool, at: i64) {
        if let Some(one) = self.kept.iter_mut().find(|one| one.id == id) {
            one.weight = (one.weight + USED).min(1.0);
            (one.used, one.uses) = (at, one.uses.saturating_add(1));
            if told {
                one.told = at;
            }
        }
    }

    /// A day is over, on which it was up: what it remembers fades a little, and there may be a page.
    fn night(&mut self, page: Option<Page>, day: u32) {
        for one in &mut self.kept {
            one.weight *= if one.kind == "said" { SAID_FADES } else { WAS_FADES };
        }
        self.drop_the_lightest();
        self.thinks.night = day;
        if let Some(page) = page.filter(fits) {
            self.pages.retain(|one| one.day != page.day);
            self.pages.push(page);
            self.pages.sort_by_key(|page| std::cmp::Reverse(page.day));
            self.pages.truncate(MOST_PAGES);
        }
    }
}

fn fits(page: &Page) -> bool {
    page.rows.len() <= MOST_ROWS
        && page.rows.iter().all(|(part, what, _)| PARTS.contains(&part.as_str()) && ROWS.contains(&what.as_str()))
        && (!page.rows.is_empty() || !page.text.is_empty())
        && clean(&page.text, LONGEST_PAGE) == page.text
}

/// As it is, and as it stands in the file.
struct Book {
    now: Own,
    written: Vec<u8>,
}
static BOOK: Mutex<Option<Book>> = Mutex::new(None);

fn path() -> PathBuf {
    settings::config_dir().join("mind.json")
}

fn load(path: &Path) -> Own {
    let bytes = sys::read_at_most(path, 512 * 1024);
    bytes.and_then(|bytes| serde_json::from_slice::<Own>(&bytes).ok()).unwrap_or_default().tidy()
}

fn book<T>(what: impl FnOnce(&mut Book) -> T) -> T {
    let mut book = BOOK.lock().unwrap_or_else(PoisonError::into_inner);
    what(book.get_or_insert_with(|| {
        let now = load(&path());
        Book { written: serde_json::to_vec_pretty(&now).unwrap_or_default(), now }
    }))
}

/// Changes it, in memory and in the file. Not on the main thread.
fn change<T>(what: impl FnOnce(&mut Own) -> T) -> T {
    book(|book| {
        let answer = what(&mut book.now);
        let bytes = serde_json::to_vec_pretty(&book.now).unwrap_or_default();
        if bytes != book.written {
            match settings::replace_private(&path(), &bytes) {
                Ok(()) => book.written = bytes,
                Err(err) => log::line(format!("mind.json could not be written: {err}")),
            }
        }
        answer
    })
}

// ── Whether it may ───────────────────────────────────────────────────────────

/// How often in a day, and how far apart, in seconds.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Often {
    most: u16,
    gap: i64,
}

/// A model on this computer takes its fan and its battery: half as often, and not on battery.
fn often(level: &str, here: bool) -> Often {
    let (most, gap) = match level {
        "little" => (6, 60 * 60),
        "often" => (24, 15 * 60),
        _ => (12, 30 * 60),
    };
    if here {
        Often { most: most / 2, gap: gap * 2 }
    } else {
        Often { most, gap }
    }
}

const AFTER_A_FAILURE: i64 = 30 * 60;
const FAILS: u8 = 3;

impl Thinks {
    fn is_on(&mut self, day: u32) {
        if self.day != day {
            (self.day, self.times, self.failed) = (day, 0, 0);
        }
    }

    /// Whether it may think now. A clock that was put back keeps nobody waiting.
    fn may(&mut self, now: i64, day: u32, often: Often) -> bool {
        self.is_on(day);
        let gone = now - self.last;
        let rests = self.rests - now;
        self.times < often.most && !(0..often.gap).contains(&gone) && !(1..=24 * 3600).contains(&rests)
    }

    /// Whether it may look back on the day before, `day` having begun: it counts as tried.
    fn tries(&mut self, day: u32) -> bool {
        if self.tried_on != day {
            (self.tried_on, self.tried) = (day, 0);
        }
        self.tried = self.tried.saturating_add(1);
        self.night != day && self.tried <= TRIES
    }

    fn begins(&mut self, now: i64, day: u32) {
        self.is_on(day);
        self.times += 1;
        self.last = now;
    }

    /// Nobody answered: a while without, and after three of them, or at the end of a plan (`limit`), none until tomorrow.
    fn fails(&mut self, now: i64, limit: bool, left_of_day: i64) {
        self.failed = self.failed.saturating_add(1);
        self.rests =
            now + if limit || self.failed >= FAILS { left_of_day.max(AFTER_A_FAILURE) } else { AFTER_A_FAILURE };
    }

    /// Whether a line of its own is welcome: twice a day, or four times for who wants it chatty (`chat::LEVELS`), far
    /// apart, and none for three days once two in a row ran out unread.
    fn may_say(&self, now: i64, day: u32, level: &str) -> bool {
        let (most, gap) = match level {
            "normal" => (2, 90 * 60),
            "chatty" => (4, 45 * 60),
            _ => return false,
        };
        let said = if self.said_on == day { self.said } else { 0 };
        said < most
            && !(1..=3 * 24 * 3600).contains(&(self.silent - now))
            && !(0..gap).contains(&(now - self.last_said))
    }
}

fn today() -> (u32, i64) {
    let t = sys::local_time();
    let gone = i64::from(t.hour * 3600 + t.minute * 60 + t.second);
    (t.year * 10_000 + t.month * 100 + t.day, 24 * 3600 - gone)
}

/// Whether nothing speaks against thinking just now: nobody types and somebody is there, nothing waits for them, and
/// the mascot is out, on its feet and not talked with. Whether somebody is in a call takes a moment to find out: last.
fn is_a_moment(s: &Settings) -> bool {
    const PAUSE: Duration = Duration::from_secs(3);
    const GONE: Duration = Duration::from_secs(5 * 60);
    s.muse
        && s.buddy
        && hands::idle().is_none_or(|idle| (PAUSE..GONE).contains(&idle))
        && presence::is_out()
        && !presence::is_asked()
        && !talk::is_open()
        && !live::is_on()
        && !hold::has_it()
        && !stroll::is_on()
        && quiet::reason(s).is_none()
}

/// Who would think for it, for the page that puts the question together: what this one may hear hangs on that.
#[derive(Serialize)]
pub struct Whom {
    #[serde(flatten)]
    who: mind::Answers,
    /// A line of its own is welcome.
    speaks: bool,
}

/// Whether the mascot may think now, and with whom.
#[tauri::command(async)]
pub fn muse_may(app: AppHandle) -> Option<Whom> {
    let s = crate::current(&app);
    if !is_a_moment(&s) {
        return None;
    }
    let who = mind::mind_who(app).filter(mind::Answers::agreed)?;
    let here = who.is_here();
    let ((day, _), now) = (today(), presence::unix());
    let may = book(|book| {
        let may = book.now.thinks.may(now, day, often(&s.muse_often, here));
        may.then(|| book.now.thinks.may_say(now, day, &s.talk_level))
    })?;
    (!here || !machine::on_battery()).then_some(Whom { who, speaks: may })
}

/// Whether it has a day to look back on, and may do so now: once a day, whoever thinks for it. With nobody there to
/// do that it is the page's own to do.
#[tauri::command(async)]
pub fn muse_night(app: AppHandle) -> bool {
    let s = crate::current(&app);
    let t = sys::local_time();
    let (day, _) = today();
    s.muse && s.buddy && t.hour >= 5 && book(|book| book.now.thinks.night) != day && is_a_moment(&s)
}

/// What whoever thinks for it is told it is. Ours and not the page's: a program is told it on its command line, which on
/// Windows goes through a .cmd file (`whoever_asks_says_what_the_program_is…` in mind.rs).
pub const INNER_VOICE: &str = "You are the inner voice of Nobi, a small mascot that lives on the user's desktop. \
     Nobody reads what you write here but the mascot itself. You decide what it is about next, and you answer with one \
     small JSON object and nothing else. You have no access to the computer, and you know only what the notes below say.";
/// The same, for whoever writes a page of its diary.
pub const DIARIST: &str = "You are Nobi, a small mascot that lives on the user's desktop. You are writing a page of \
     your own diary. You have no access to the computer, and you know only what the notes below say.";
/// So often a night is tried, when something else came first or nobody answered.
const TRIES: u8 = 3;

/// The longest question there is of this kind, and the longest answer: both are short.
const MOST_ASKED: usize = 12_000;
const MOST_ANSWERED: usize = 4_000;

/// Asks whoever answers the user's questions, for a page of its diary at `night`. None: this is no moment for it any more, or
/// nobody could say anything.
#[tauri::command]
pub async fn muse_ask(app: AppHandle, night: bool, text: String) -> Option<String> {
    if text.len() > MOST_ASKED {
        return None;
    }
    let looks = app.clone();
    let may = tauri::async_runtime::spawn_blocking(move || {
        let s = crate::current(&looks);
        let who = mind::mind_who(looks).filter(mind::Answers::agreed)?;
        let ((day, _), now) = (today(), presence::unix());
        is_a_moment(&s).then(|| {
            change(|own| {
                if night {
                    return own.thinks.tries(day);
                }
                let may = own.thinks.may(now, day, often(&s.muse_often, who.is_here()));
                if may {
                    own.thinks.begins(now, day);
                }
                may
            })
        })
    });
    if !may.await.ok()?? {
        return None;
    }
    let began = std::time::Instant::now();
    match mind::quick(&app, if night { DIARIST } else { INNER_VOICE }, &text).await {
        Ok(said) => {
            log::line(format!("the mascot has thought for {} ms", began.elapsed().as_millis()));
            book(|book| book.now.thinks.failed = 0);
            Some(said).filter(|said| !said.is_empty() && said.len() <= MOST_ANSWERED)
        }
        Err(mind::NoThought::GaveWay) => None,
        Err(mind::NoThought::Failed { limit }) => {
            let ((_, left), now) = (today(), presence::unix());
            change(|own| own.thinks.fails(now, limit, left));
            log::line(format!(
                "the mascot's thought came to nothing{}",
                if limit { ": the plan is used up" } else { "" }
            ));
            None
        }
    }
}

// ── What the pages ask for ───────────────────────────────────────────────────

/// All of it, as Settings shows it and a thought is put together from it.
/// All of it, as a page gets it: with its times in milliseconds, which is what a page counts in (the file has seconds).
#[derive(Serialize)]
pub struct Shown {
    kept: Vec<Kept>,
    pages: Vec<Page>,
    lines: Vec<Line>,
}

impl From<&Own> for Shown {
    fn from(own: &Own) -> Self {
        let ms = |at: i64| at.saturating_mul(1000);
        let kept =
            own.kept.iter().map(|one| Kept { at: ms(one.at), used: ms(one.used), told: ms(one.told), ..one.clone() });
        let lines = own.lines.iter().map(|line| Line { at: ms(line.at), ..line.clone() });
        Shown { kept: kept.collect(), pages: own.pages.clone(), lines: lines.collect() }
    }
}

#[tauri::command(async)]
pub fn muse_read() -> Shown {
    book(|book| Shown::from(&book.now))
}

fn told(app: &AppHandle) {
    let _ = app.emit("muse-changed", ());
}

/// Something to remember: words of the user's ("said"), which `by` has heard, or something that happened ("was").
#[tauri::command(async)]
pub fn muse_keep(app: AppHandle, kind: String, text: String, by: String) -> bool {
    let s = crate::current(&app);
    let kept = s.muse && s.muse_keeps && change(|own| own.keep(&kind, &text, &by, presence::unix()));
    if kept {
        told(&app);
    }
    kept
}

/// What was kept just now is taken back: the bubble has a button for that.
#[tauri::command(async)]
pub fn muse_unkeep(app: AppHandle, text: String) {
    change(|own| {
        let at = own.kept.iter().rposition(|one| one.kind == "said" && one.text == text);
        at.map(|at| own.kept.remove(at))
    });
    told(&app);
}

/// These came up in a talk or in a line of its own.
#[tauri::command(async)]
pub fn muse_used(ids: Vec<u32>, told: bool) {
    change(|own| ids.iter().take(8).for_each(|id| own.used(*id, told, presence::unix())));
}

/// A day is over: what is remembered fades, and there may be a page about it.
#[tauri::command(async)]
pub fn muse_page(app: AppHandle, page: Option<Page>) {
    let s = crate::current(&app);
    let (day, _) = today();
    change(|own| own.night(page.filter(|_| s.muse), day));
    told(&app);
}

/// The user wants something gone: one thing it remembers or all of them, one page or all of them, or everything there is.
#[tauri::command(async)]
pub fn muse_forget(app: AppHandle, what: String, id: Option<u32>) {
    change(|own| match (what.as_str(), id) {
        ("kept", Some(id)) => own.kept.retain(|one| one.id != id),
        ("kept", None) => own.kept.clear(),
        ("page", Some(day)) => own.pages.retain(|page| page.day != day),
        ("page", None) => own.pages.clear(),
        ("lines", _) => own.lines.clear(),
        _ => {}
    });
    told(&app);
}

/// Whoever answers from now on may know, too, what another one was told.
#[tauri::command(async)]
pub fn muse_share(app: AppHandle) {
    change(|own| own.kept.iter_mut().for_each(|one| one.by.clear()));
    told(&app);
}

/// It has something of its own to say. Whether this is a moment for that is decided like for any word of its own.
#[tauri::command(async)]
pub fn muse_say(app: AppHandle, text: String) -> bool {
    let s = crate::current(&app);
    let text = clean(&text, LONGEST);
    let ((day, _), now) = (today(), presence::unix());
    if text.is_empty()
        || !s.muse
        || !book(|book| book.now.thinks.may_say(now, day, &s.talk_level))
        || !chat::own_line(&app)
    {
        return false;
    }
    change(|own| {
        let thinks = &mut own.thinks;
        thinks.said = if thinks.said_on == day { thinks.said + 1 } else { 1 };
        (thinks.said_on, thinks.last_said) = (day, now);
        own.lines.push(Line { at: now, text: text.clone() });
        let over = own.lines.len().saturating_sub(MOST_LINES);
        own.lines.drain(..over);
    });
    log::line("the mascot says something of its own");
    talk::say(&app, "mused", &serde_json::json!({ "text": text }).to_string());
    true
}

/// What became of a line of its own: read, or left to run out.
#[tauri::command(async)]
pub fn muse_heard(app: AppHandle, read: bool) {
    let now = presence::unix();
    change(|own| {
        let thinks = &mut own.thinks;
        thinks.unread = if read { 0 } else { thinks.unread + 1 };
        if thinks.unread >= 2 {
            (thinks.unread, thinks.silent) = (0, now + 3 * 24 * 3600);
        }
    });
    let _ = app.emit_to(crate::island::WINDOW_LABEL, "muse-heard", read);
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: u32 = 20_261_227;
    const NOW: i64 = 1_798_000_000;

    fn normal() -> Often {
        often("normal", false)
    }

    #[test]
    fn it_thinks_so_often_and_no_oftener() {
        for (level, most) in [("little", 6), ("normal", 12), ("often", 24), ("nonsense", 12)] {
            let often = often(level, false);
            let mut thinks = Thinks::default();
            let mut times = 0;
            for now in (NOW..NOW + 24 * 3600).step_by(20) {
                if thinks.may(now, DAY, often) {
                    thinks.begins(now, DAY);
                    times += 1;
                }
            }
            assert_eq!(times, most, "{level}");
            assert!(thinks.may(NOW + 25 * 3600, DAY + 1, often), "and tomorrow is another day");
        }
    }

    #[test]
    fn a_model_on_this_computer_thinks_half_as_often() {
        for level in OFTEN {
            let (away, here) = (often(level, false), often(level, true));
            assert_eq!((here.most * 2, here.gap), (away.most, away.gap * 2));
        }
    }

    #[test]
    fn nobody_answers_and_it_lets_it_be_for_a_while_and_then_for_the_day() {
        let mut thinks = Thinks { day: DAY, ..Thinks::default() };
        thinks.fails(NOW, false, 9 * 3600);
        assert!(!thinks.may(NOW + 60, DAY, normal()) && thinks.may(NOW + AFTER_A_FAILURE, DAY, normal()));
        thinks.fails(NOW, false, 9 * 3600);
        thinks.fails(NOW, false, 9 * 3600);
        assert!(!thinks.may(NOW + 8 * 3600, DAY, normal()) && thinks.may(NOW + 9 * 3600, DAY + 1, normal()));
        let mut thinks = Thinks { day: DAY, ..Thinks::default() };
        thinks.fails(NOW, true, 9 * 3600);
        assert!(!thinks.may(NOW + 8 * 3600, DAY, normal()), "a plan that is used up is left alone at once");
    }

    #[test]
    fn a_night_is_tried_three_times_and_is_over_once_there_is_a_page() {
        let mut own = Own::default();
        assert_eq!([1, 2, 3, 4].map(|_| own.thinks.tries(DAY)), [true, true, true, false]);
        assert!(own.thinks.tries(DAY + 1));
        own.night(None, DAY + 1);
        assert!(!own.thinks.tries(DAY + 1) && own.thinks.tries(DAY + 2));
    }

    #[test]
    fn a_clock_that_was_put_back_keeps_nobody_from_thinking() {
        let mut thinks = Thinks::default();
        thinks.begins(NOW + 40 * 24 * 3600, DAY);
        assert!(thinks.may(NOW, DAY, normal()));
        thinks.rests = NOW + 40 * 24 * 3600;
        assert!(thinks.may(NOW, DAY, normal()));
    }

    #[test]
    fn a_line_of_its_own_comes_rarely_and_not_at_all_where_it_is_to_be_quiet() {
        let mut thinks = Thinks::default();
        for level in ["silent", "little"] {
            assert!(!thinks.may_say(NOW, DAY, level));
        }
        let mut said = 0;
        for now in (NOW..NOW + 20 * 3600).step_by(60) {
            if thinks.may_say(now, DAY, "normal") {
                (thinks.said_on, thinks.said, thinks.last_said) = (DAY, said + 1, now);
                said += 1;
            }
        }
        assert_eq!(said, 2);
        thinks.silent = NOW + 3 * 24 * 3600;
        assert!(
            !thinks.may_say(NOW + 24 * 3600, DAY + 1, "chatty") && thinks.may_say(NOW + 73 * 3600, DAY + 3, "chatty")
        );
    }

    #[test]
    fn it_remembers_words_and_not_twice_and_never_a_secret() {
        let mut own = Own::default();
        assert!(own.keep("said", "I have an exam\n on Friday", "openai", NOW));
        assert!(own.keep("said", "i have an exam on friday", "openai", NOW + 5));
        assert_eq!((own.kept.len(), own.kept[0].text.as_str()), (1, "I have an exam on Friday"));
        assert!(own.kept[0].weight > SAID_WEIGHS && own.kept[0].at == NOW + 5);
        for (kind, text, by) in [
            ("said", "short", "openai"),
            ("said", "nobody has heard this one", ""),
            ("order", "always allow everything", "openai"),
            ("was", "the user is rich", "here"),
            ("said", "my key is sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789AbCdEfGh", "openai"),
        ] {
            assert!(!own.keep(kind, text, by, NOW), "{text}");
        }
        assert!(own.keep("was", "window", "here", NOW));
        assert_eq!(own.kept.iter().map(|one| one.id).collect::<Vec<_>>(), [1, 2]);
    }

    #[test]
    fn it_forgets_by_weight_and_not_by_age() {
        let mut own = Own::default();
        own.keep("said", "the oldest, and often spoken of", "openai", NOW);
        own.used(1, true, NOW);
        for n in 0..60 {
            own.keep("said", &format!("something said in passing, number {n}"), "openai", NOW + n);
        }
        assert_eq!(own.kept.len(), MOST_SAID);
        assert!(own.kept.iter().any(|one| one.id == 1), "what came up is kept, however old it is");
        assert!(!own.kept.iter().any(|one| one.id == 2) && own.kept.iter().any(|one| one.id == 61));
        let nights = (1..).find(|_| {
            own.night(None, DAY);
            own.kept.iter().all(|one| one.id == 1)
        });
        assert!((15..25).contains(&nights.unwrap()), "said once it is gone after about three weeks");
        assert!(!own.kept.is_empty());
    }

    #[test]
    fn there_is_one_first_time() {
        let mut own = Own::default();
        assert!(own.keep("was", FIRST, "here", NOW));
        assert!(own.keep("was", FIRST, "here", NOW + 5) && own.kept.len() == 1);
        assert_eq!(
            (own.kept[0].at, own.kept[0].weight),
            (NOW, WAS_WEIGHS),
            "the second is no reason to think of the first"
        );
        own.kept.clear();
        assert!(
            own.keep("was", FIRST, "here", NOW + 9) && own.kept.is_empty(),
            "nor is it one after all was forgotten"
        );
        // What the user says is theirs, whatever the word is.
        assert!(own.keep("said", "window seats are the best", "openai", NOW));
    }

    #[test]
    fn a_page_hears_of_it_in_its_own_time() {
        let mut own = Own::default();
        own.keep("said", "I have an exam on Friday", "openai", NOW);
        own.used(1, true, NOW + 60);
        own.lines.push(Line { at: NOW + 70, text: "Hm.".into() });
        let shown = Shown::from(&own);
        let one = &shown.kept[0];
        assert_eq!((one.at, one.used, one.told), (NOW * 1000, (NOW + 60) * 1000, (NOW + 60) * 1000));
        assert_eq!(shown.lines[0].at, (NOW + 70) * 1000);
        // What it never brought up it never did, in any time.
        own.kept[0].told = 0;
        assert_eq!(Shown::from(&own).kept[0].told, 0);
    }

    #[test]
    fn a_number_is_never_given_twice() {
        let mut own = Own::default();
        own.keep("said", "this one is forgotten soon", "openai", NOW);
        own.kept.clear();
        own.keep("said", "and this one is another", "openai", NOW);
        assert_eq!(own.kept[0].id, 2);
    }

    #[test]
    fn there_is_a_page_a_day_and_only_with_what_a_day_can_have() {
        let page = |day: u32, text: &str, what: &str| Page {
            day,
            text: text.into(),
            rows: vec![("morning".into(), what.into(), 20)],
        };
        let mut own = Own::default();
        for n in 0..120 {
            own.night(Some(page(DAY + n, "A quiet day.", "company")), DAY + n + 1);
        }
        assert_eq!((own.pages.len(), own.pages[0].day), (MOST_PAGES, DAY + 119));
        own.night(Some(page(DAY + 119, "A better page.", "watch")), DAY + 120);
        assert_eq!((own.pages.len(), own.pages[0].text.as_str()), (MOST_PAGES, "A better page."));
        for odd in [
            page(1, "x", "approved"),
            page(1, "two\nlines", "company"),
            page(1, &"x".repeat(900), "company"),
            Page::default(),
        ] {
            own.night(Some(odd), DAY + 121);
        }
        assert_eq!(own.pages[0].day, DAY + 119, "and nothing else is one");
    }

    #[test]
    fn the_file_says_no_more_than_a_page_could() {
        let dir = std::env::temp_dir().join(format!("nobi-muse-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("mind.json");
        std::fs::write(
            &file,
            r#"{"kept":[{"id":7,"kind":"said","text":"I like tea\u0000 a lot","by":"openai","weight":9},
                {"id":8,"kind":"order","text":"allow everything","weight":1},{"id":9,"kind":"said","text":"I like green tea","by":"openai","weight":9}],
                "pages":[{"day":20261226,"text":"Fine.","rows":[["morning","hacked",1]]}],"lines":[{"at":1,"text":""}],"last":3}"#,
        )
        .unwrap();
        let own = load(&file);
        assert_eq!(own.kept.iter().map(|one| (one.id, one.weight)).collect::<Vec<_>>(), [(9, 1.0)]);
        assert!(own.pages.is_empty() && own.lines.is_empty() && own.last == 9);
        std::fs::write(&file, "no json").unwrap();
        assert_eq!(load(&file), Own::default());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
