//! What starts later, and again: "at 3 am", "when my limit resets", "when shop-web is done", "every weekday at 9".
//!
//! Nothing starts an agent but its user's own press. This is one that was made before: who is to begin, in which project
//! and with which words stands here as it was planned, and at its time it goes the launcher's way (`launch.rs`), in the
//! user's own terminal. Nothing is ever filled into the words, from a file, the web or what an agent said; what the
//! agent asks for then waits on the island as ever.
//!
//! Who slept at that moment, had Nobi closed or paused, gets it within the hour after; then it asks instead. A terminal
//! takes the keyboard as it opens: into somebody's typing, a call or a film none does, and it waits for a pause, for
//! that hour. The sums are in `list.rs`, with a clock of their own; here is who looks at it. The thread sleeps for good
//! while nothing is planned, and looks twice a minute while something is: that is how it notices that the computer slept.
//!
//! What a session does is the island's to know: that one is done which something waits for, and what came of a run
//! (`src/island/planned.ts`).

mod clock;
mod list;

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Condvar, Mutex, MutexGuard, OnceLock, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tauri_plugin_notification::NotificationExt;

use crate::audit::now_ms;
use crate::far::Here;
use crate::i18n::{pick, say};
use crate::launch::{self, Sent, Wish};
use crate::settings::Settings;
use crate::{agent_hooks, awake, brake, hands, hooks, island, letter, log, programs, pulse, quiet, redact, settings};
use clock::Clock;
use list::{Asked, Last, Planned, Run, When, Why, COMES};

/// While something is planned the clock is looked at this often, and this often for a pause while one is due.
const LOOK: Duration = Duration::from_secs(25);
const SOON: Duration = Duration::from_secs(4);
/// So long nobody has touched anything before a terminal opens by itself.
const PAUSE: Duration = Duration::from_secs(8);
/// The island has to be there to see what starts. If it isn't by then, it never will be.
const COMES_UP: Duration = Duration::from_secs(60);
/// No plan keeps the computer awake for longer than a day.
const A_DAY: u64 = 24 * 3_600_000;
/// So much of what an agent said last is shown.
const LONGEST: usize = 400;
/// Its last run is still on.
const RUNS: &str = "planned_runs";

#[derive(Default)]
struct Book {
    all: Vec<Planned>,
    /// The thread has something to look at.
    news: bool,
}

static BOOK: Mutex<Option<Book>> = Mutex::new(None);
static NEWS: Condvar = Condvar::new();
/// What the agents said last in their runs. Nothing an agent says is written down.
static SAID: Mutex<BTreeMap<u32, String>> = Mutex::new(BTreeMap::new());
/// What is to be said once it isn't quiet: a title, and a line.
static WORDS: Mutex<Vec<(String, String)>> = Mutex::new(Vec::new());
/// A page has asked what is planned: it listens from then on.
static LISTENS: AtomicBool = AtomicBool::new(false);
/// When Nobi was started.
static SINCE: OnceLock<Instant> = OnceLock::new();

fn file() -> PathBuf {
    settings::local_dir().join("planned.json")
}

fn book() -> MutexGuard<'static, Option<Book>> {
    let mut book = BOOK.lock().unwrap_or_else(PoisonError::into_inner);
    book.get_or_insert_with(|| {
        let bytes = if cfg!(test) { None } else { crate::sys::read_at_most(&file(), 8 << 20) };
        Book { all: list::read(&bytes.unwrap_or_default()), news: false }
    });
    book
}

/// One of them as the pages show it: the names of its files, and never where they lie.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Shown {
    id: u32,
    name: String,
    wish: Wish,
    /// What its agent is called.
    agent: &'static str,
    files: Vec<String>,
    when: When,
    /// When it starts by itself, in ms since 1970; null: it rests, or waits for somebody.
    next: Option<u64>,
    awake: bool,
    paused: bool,
    asks: Option<Why>,
    /// It is on its way: a work tree is being made, a terminal opens.
    begins: bool,
    run: Option<Run>,
    last: Option<Last>,
    /// What its agent said last, or what it broke off with.
    says: String,
}

fn shown(all: &[Planned], clock: &Clock) -> Vec<Shown> {
    let said = SAID.lock().unwrap_or_else(PoisonError::into_inner);
    let show = |one: &Planned| Shown {
        id: one.id,
        name: one.name.clone(),
        wish: one.wish.clone(),
        agent: called(&one.wish),
        files: one.files.iter().map(|file| file.name()).collect(),
        when: one.when.clone(),
        next: one.next(clock),
        awake: one.awake,
        paused: one.paused,
        asks: one.asks.clone(),
        begins: one.begins.is_some(),
        run: one.run.clone(),
        last: one.last.clone(),
        says: said.get(&one.id).cloned().unwrap_or_default(),
    };
    all.iter().map(show).collect()
}

/// The list is another one: it is kept, whoever shows it hears of it, and the thread looks at it anew.
fn told(app: &AppHandle, book: &mut Book) -> Vec<Shown> {
    if let Err(err) = settings::replace_private(&file(), &serde_json::to_vec(&book.all).unwrap_or_default()) {
        log::line(format!("planned: planned.json could not be written: {err}"));
    }
    SAID.lock().unwrap_or_else(PoisonError::into_inner).retain(|id, _| book.all.iter().any(|one| one.id == *id));
    let clock = Clock::here();
    let all = shown(&book.all, &clock);
    for window in [island::WINDOW_LABEL, "settings"] {
        let _ = app.emit_to(window, "planned-changed", &all);
    }
    awake::for_a_plan(up_until(&book.all, &clock));
    up_for_another(&book.all);
    book.news = true;
    NEWS.notify_all();
    all
}

/// Until when the computer has to be awake for what is to start once: a while after the last of them, which may wait
/// for a pause first. One that is further off than a day keeps nobody awake yet.
fn up_until(all: &[Planned], clock: &Clock) -> Option<u64> {
    let next = all.iter().filter(|one| one.awake).filter_map(|one| one.next(clock));
    next.filter(|at| *at <= clock.now + A_DAY).max().map(|at| at + COMES)
}

/// Of what begins when another is done nobody knows the time: the computer is up for as long as somebody works.
fn up_for_another(all: &[Planned]) {
    if all.iter().any(|one| one.awake && one.asks.is_none() && matches!(one.when, When::After { .. })) {
        awake::for_a_run(now_ms() + COMES);
    }
}

/// The user lets the computer sleep after all (`awake.rs`).
pub fn may_sleep(app: &AppHandle) {
    let mut guard = book();
    let Some(book) = guard.as_mut().filter(|book| book.all.iter().any(|one| one.awake)) else { return };
    book.all.iter_mut().for_each(|one| one.awake = false);
    told(app, book);
}

/// Whether something in this folder is to go along with one of them.
pub fn needs(folder: &Path) -> bool {
    book().iter().flat_map(|book| &book.all).flat_map(|one| &one.files).any(|file| file.is_in(folder))
}

// ── Commands ─────────────────────────────────────────────────────────────────

/// All that is planned. Whoever asks listens to `planned-changed` from here on.
#[tauri::command(async)]
pub fn planned() -> Vec<Shown> {
    LISTENS.store(true, Ordering::SeqCst);
    shown(&book().get_or_insert_default().all, &Clock::here())
}

/// The words for why not, how many there can be, and one as the pages get it: for the contract with them.
#[cfg(test)]
pub fn known_to_the_pages() -> ([&'static str; 5], usize, Shown, Run) {
    let run = Run { at: 2, session: None, folder: "/w/shop".into(), tree: None };
    let asked = Asked {
        id: None,
        name: String::new(),
        wish: Wish { prompt: "fix the login test".into(), ..Wish::default() },
        when: When::Limit { at: now_ms() + 1_000 },
        awake: false,
    };
    let mut all = Vec::new();
    list::put(&mut all, asked, None, &Clock::here()).expect("it can be planned");
    let one = shown(&all, &Clock::here()).remove(0);
    ([list::FULL, list::PAST, list::GONE, list::EMPTY, RUNS], list::MOST, one, run)
}

/// What came of planning one.
#[derive(Serialize)]
pub struct Put {
    id: u32,
    all: Vec<Shown>,
    /// Something in its words looked like a key. It isn't written down, and so it won't go out either.
    masked: bool,
}

/// Plans one, or changes one that is there. `files`: with those that lie in the launcher; without, one that is changed
/// keeps its own. Rejects with a word of `list.rs`, or a sentence to show.
#[tauri::command(async)]
pub fn planned_put(app: AppHandle, mut asked: Asked, files: bool) -> Result<Put, String> {
    launch::can(&asked.wish)?;
    let words = redact::redact(&asked.wish.prompt);
    let masked = words != asked.wish.prompt;
    asked.wish.prompt = words;
    // One that comes again would never let it sleep.
    asked.awake &= !matches!(asked.when, When::Again { .. });
    let along = if files { Some(launch::files_for_later()?) } else { None };
    let mut guard = book();
    let book = guard.get_or_insert_default();
    let id = list::put(&mut book.all, asked, along, &Clock::here())?;
    let all = told(&app, book);
    drop(guard);
    if files {
        launch::files::gone(&app);
    }
    log::line("planned: one is to start later");
    Ok(Put { id, all, masked })
}

/// One is being changed in the launcher: what goes along with it lies there, and nothing else.
#[tauri::command(async)]
pub fn planned_files(app: AppHandle, id: u32) {
    let files = book().iter().flat_map(|book| &book.all).find(|one| one.id == id).map(|one| one.files.clone());
    launch::files::lay(&app, &files.unwrap_or_default());
}

/// Away with it.
#[tauri::command(async)]
pub fn planned_drop(app: AppHandle, id: u32) -> Vec<Shown> {
    let mut guard = book();
    let book = guard.get_or_insert_default();
    book.all.retain(|one| one.id != id);
    told(&app, book)
}

/// One that comes again rests, or goes on from its next day.
#[tauri::command(async)]
pub fn planned_pause(app: AppHandle, id: u32, on: bool) -> Vec<Shown> {
    let mut guard = book();
    let book = guard.get_or_insert_default();
    if let Some(one) = book.all.iter_mut().find(|one| one.id == id && one.comes_again()) {
        one.rest(on, &Clock::here());
    }
    told(&app, book)
}

/// Starts it now, at its user's press. Rejects with a sentence, or a word as above.
#[tauri::command]
pub async fn planned_start(app: AppHandle, id: u32) -> Result<(), String> {
    // Making a work tree writes all of the project's files once more.
    let work = tauri::async_runtime::spawn_blocking(move || start(&app, id, true));
    work.await.map_err(|err| err.to_string())?
}

/// "Change", or a new one (`id`: null), pressed in Settings: the launcher comes up with it.
#[tauri::command(async)]
pub fn planned_show(app: AppHandle, id: Option<u32>) {
    crate::revive::wanted(&app, island::WINDOW_LABEL);
    let _ = app.emit_to(island::WINDOW_LABEL, "planned-show", id);
}

/// The island has found the session of the run that began at `at`.
#[tauri::command(async)]
pub fn planned_heard(app: AppHandle, id: u32, at: u64, session: Here) {
    let mut guard = book();
    let book = guard.get_or_insert_default();
    let is_one = !session.is_empty() && session.len() <= 200;
    if is_one && book.all.iter_mut().any(|one| one.id == id && one.heard(at, &session)) {
        told(&app, book);
    }
}

/// The turn of that run is over. `seal`: how, as a letter says it, or "" where nobody knows; `failed`: nothing came of it,
/// which is not the same: one that was to look and has found the tests red did its work; `says`: in a sentence.
#[tauri::command(async)]
pub fn planned_over(app: AppHandle, id: u32, at: u64, seal: String, failed: bool, says: String) {
    let seal = if letter::SEALS.contains(&seal.as_str()) { seal } else { String::new() };
    let mut guard = book();
    let book = guard.get_or_insert_default();
    let Some(one) = book.all.iter_mut().find(|one| one.id == id) else { return };
    let rested = one.paused;
    if !one.over(at, &seal, failed) {
        return;
    }
    if one.paused && !rested {
        let title = pick("Paused after three failures", "Üç başarısızlıktan sonra duraklatıldı");
        later(title.into(), line_of(one));
    }
    let says = says.chars().filter(|c| !c.is_control()).take(LONGEST).collect();
    SAID.lock().unwrap_or_else(PoisonError::into_inner).insert(id, says);
    told(&app, book);
}

/// The turn of this session is over, since `at`: what waits for that begins, or asks if nobody was there for too long.
/// `done`: false where it failed, was stopped or is gone; then it asks at once.
#[tauri::command(async)]
pub fn planned_after(app: AppHandle, session: Here, done: bool, at: u64) {
    let mut guard = book();
    let book = guard.get_or_insert_default();
    let waits = |one: &&mut Planned| {
        one.asks.is_none() && matches!(&one.when, When::After { session: its, .. } if *its == session)
    };
    let mut any = false;
    for one in book.all.iter_mut().filter(waits) {
        any = true;
        if done {
            one.when = When::Time { at: at.min(now_ms()) };
        } else {
            one.asks = Some(Why::Broke);
            later(didnt(&one.wish), line_of(one));
        }
    }
    if any {
        told(&app, book);
    }
}

/// The limit that one waits for is over at another time than was known. Once that has come it is over: a page that says
/// more speaks of the next one.
#[tauri::command(async)]
pub fn planned_limit(app: AppHandle, id: u32, at: u64) {
    let now = now_ms();
    let mut guard = book();
    let book = guard.get_or_insert_default();
    let its = book.all.iter_mut().find(|one| one.id == id && one.asks.is_none());
    if let Some(When::Limit { at: was }) = its.map(|one| &mut one.when) {
        if *was > now && *was != at && at <= now + list::FURTHEST {
            *was = at;
            told(&app, book);
        }
    }
}

// ── It starts ────────────────────────────────────────────────────────────────

/// What the island is told of one that has started.
#[derive(Serialize, Clone, Debug)]
struct Began {
    id: u32,
    at: u64,
    /// By hand, so nobody has to be told.
    pressed: bool,
    sent: Sent,
}

fn start(app: &AppHandle, id: u32, pressed: bool) -> Result<(), String> {
    let (wish, files) = {
        let mut guard = book();
        let book = guard.get_or_insert_default();
        let one = book.all.iter_mut().find(|one| one.id == id && one.begins.is_none()).ok_or(list::GONE)?;
        // By itself only what is due at this very moment: its user may just have put it off.
        if !pressed && one.next(&Clock::here()).is_none_or(|at| at > now_ms()) {
            return Ok(());
        }
        if one.run.as_ref().is_some_and(|run| is_on(run) == Some(true)) {
            return Err(RUNS.into());
        }
        // Written down first: whatever happens from here on, it isn't started a second time.
        one.begin(now_ms(), pressed);
        let goes = (one.wish.clone(), one.files.clone());
        told(app, book);
        goes
    };
    let came = launch::as_planned(&wish, &files);
    let at = now_ms();
    let mut guard = book();
    let book = guard.get_or_insert_default();
    // Somebody may have taken it off the list meanwhile.
    let one = book.all.iter_mut().find(|one| one.id == id);
    match came {
        Ok(sent) => {
            log::line(format!("planned: one has started{}", if pressed { ", by hand" } else { "" }));
            let line = one.as_ref().map_or_else(|| first_line(&wish.prompt), |one| line_of(one));
            let run = Run { at, session: None, folder: sent.folder.clone(), tree: sent.tree.clone() };
            let (stays, awake) = one.map_or((false, false), |one| (one.began(run), one.awake));
            if !stays {
                book.all.retain(|one| one.id != id);
            }
            told(app, book);
            drop(guard);
            if awake {
                awake::for_a_run(at + COMES);
            }
            let title = say!("{agent} has started", "{agent} başladı", agent = sent.name);
            let _ = app.emit_to(island::WINDOW_LABEL, "planned-began", Began { id, at, pressed, sent });
            if !pressed && quiet::reason(&crate::current(app)).is_none() {
                notice(app, &title, &line);
            }
            Ok(())
        }
        Err(says) => {
            if let Some(one) = one {
                one.stuck(at, says.clone());
                if !pressed {
                    later(didnt(&wish), says.clone());
                }
                told(app, book);
            }
            Err(says)
        }
    }
}

/// Whether that run is still on: nobody has heard of it yet, or its agent's process is there and the island hasn't said
/// that its turn is over. Of one from before Nobi was started nobody can tell for a while: None.
fn is_on(run: &Run) -> Option<bool> {
    let Some(session) = &run.session else { return Some(now_ms().saturating_sub(run.at) < COMES) };
    let is_early = || SINCE.get().is_none_or(|since| since.elapsed() < Duration::from_millis(COMES));
    match programs::agent_of(session) {
        Some(agent) => Some(pulse::alive(agent)),
        None if is_early() => None,
        None => Some(false),
    }
}

/// Whether Nobi hears of this agent's sessions.
fn hears(agent: &str) -> bool {
    let of = agent_hooks::Provider::all().find(|provider| provider.name() == agent);
    of.map_or_else(|| hooks::status().installed, |provider| agent_hooks::status(provider).installed)
}

/// Whether a terminal may open now that nobody has just asked for.
pub fn is_a_moment(s: &Settings) -> bool {
    !brake::paused() && hands::idle().is_none_or(|idle| idle >= PAUSE) && !quiet::is_taken(s)
}

/// Looks after them for as long as Nobi runs.
pub fn spawn(app: AppHandle) {
    let since = *SINCE.get_or_init(Instant::now);
    let looks = move || {
        up_for_another(&book().get_or_insert_default().all);
        loop {
            let due = look(&app);
            let is_seen = LISTENS.load(Ordering::SeqCst) || since.elapsed() >= COMES_UP;
            for id in due.starts.iter().filter(|_| is_seen && is_a_moment(&crate::current(&app))) {
                let _ = start(&app, *id, false);
            }
            let is_said = speak(&app);
            let next = due.next.map(|at| Duration::from_millis(at.saturating_sub(now_ms()) + 50).min(LOOK));
            let waits = [next, (!due.starts.is_empty()).then_some(SOON), (!is_said).then_some(LOOK)];
            rest(waits.into_iter().flatten().min());
        }
    };
    let _ = std::thread::Builder::new().name("planned".into()).spawn(looks);
}

/// What there is to do now.
fn look(app: &AppHandle) -> list::Due {
    let mut guard = book();
    let book = guard.get_or_insert_default();
    // Whoever changes the list from here on is heard.
    book.news = false;
    let clock = Clock::here();
    let due = list::look(&mut book.all, &clock, is_on, hears);
    for one in book.all.iter().filter(|one| due.asks.contains(&one.id)) {
        later(didnt(&one.wish), line_of(one));
    }
    if due.changed {
        told(app, book);
    } else {
        // One of them may have come within a day.
        awake::for_a_plan(up_until(&book.all, &clock));
    }
    due
}

/// Until then, or until the list is another one. None: there is nothing to wait for.
fn rest(wait: Option<Duration>) {
    let guard = book();
    let same = |book: &mut Option<Book>| book.as_ref().is_some_and(|book| !book.news);
    match wait {
        Some(wait) => drop(NEWS.wait_timeout_while(guard, wait, same)),
        None => drop(NEWS.wait_while(guard, same)),
    }
}

// ── What is said of it ───────────────────────────────────────────────────────

fn called(wish: &Wish) -> &'static str {
    launch::who::by_id(&wish.agent).map_or("?", |agent| agent.name())
}

fn didnt(wish: &Wish) -> String {
    say!("{agent} didn't start", "{agent} başlamadı", agent = called(wish))
}

/// What one is called, or what it is to do.
fn line_of(one: &Planned) -> String {
    if one.name.is_empty() {
        first_line(&one.wish.prompt)
    } else {
        one.name.clone()
    }
}

fn first_line(text: &str) -> String {
    text.lines().map(str::trim).find(|line| !line.is_empty()).unwrap_or_default().to_string()
}

fn words() -> MutexGuard<'static, Vec<(String, String)>> {
    WORDS.lock().unwrap_or_else(PoisonError::into_inner)
}

/// To be said once there is a moment for it. On the island it stands from now on.
fn later(title: String, line: String) {
    words().push((title, line));
}

/// Says what didn't start, once nothing asks for quiet. False: not yet.
fn speak(app: &AppHandle) -> bool {
    if words().is_empty() {
        return true;
    }
    if quiet::reason(&crate::current(app)).is_some() {
        return false;
    }
    let all = std::mem::take(&mut *words());
    all.iter().for_each(|(title, line)| notice(app, title, line));
    true
}

fn notice(app: &AppHandle, title: &str, line: &str) {
    if !crate::notification_wanted(&crate::current(app), "planned", false, false) {
        return;
    }
    let line = crate::notification_body(line);
    #[cfg(target_os = "linux")]
    let line = if crate::sys::notifications_read_markup() { crate::sys::escape_markup(&line) } else { line };
    if let Err(err) = app.notification().builder().title(title).body(line).show() {
        log::line(format!("planned: a notification failed: {err}"));
    }
}

#[cfg(test)]
mod tests;
