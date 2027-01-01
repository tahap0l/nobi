//! Whether the desktop mascot is out on the screen, and where it hides.
//!
//! The user can send it away for a while and call it back (its own menu, the
//! tray, a shortcut, Settings), have it come only when something needs them, or
//! let it peek from behind a side of the screen: dropped against one, it slips
//! behind it. It goes by itself while a film, a game or a talk fills the display
//! it is on (`desk.rs`). None of this keeps a request from the user: the
//! island shows those either way.
//!
//! The page draws the coming and the going (`src/buddy/main.ts`); the window is
//! shown before it comes and hidden once it has gone. How long it stays away,
//! and behind which edge it is, belong to Rust like its place does: a settings
//! window saving something else leaves them alone.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use crate::buddy::{self, Area, LABEL};
use crate::later::Later;
use crate::settings::Settings;
use crate::sys::LocalTime;
use crate::{perch, stand, Shared};

/// `buddy_when`: always there, or only when something is needed of the user.
pub const WHEN: [&str; 2] = ["always", "needed"];
/// `buddy_edge`: out in the open, or behind a side of the screen.
pub const EDGES: [&str; 3] = ["", "left", "right"];
/// `buddy_away`: until somebody calls it.
pub const UNTIL_CALLED: i64 = -1;

/// In "needed": how long it stays for news (a turn that finished or failed),
/// after a request was answered, and when it was called for no reason at all.
const NEWS_FOR: Duration = Duration::from_secs(7);
const AFTER: Duration = Duration::from_secs(4);
const CALLED_FOR: Duration = Duration::from_secs(20);
/// The page says when it is out of sight; a page that does not is not waited for any longer. Back meanwhile
/// and sent off again it has as long once more: what the last time left behind would cut its wave short.
static GONE_BY: Later = Later::new("mascot-gone", Duration::from_secs(4), gone);

#[cfg_attr(test, derive(Default))]
struct Stage {
    /// It is out on the screen, or on its way there.
    out: bool,
    /// What the island last said of it (`buddy-mood`).
    mood: String,
    /// In "needed": there at least until then.
    until: Option<Instant>,
    /// The welcome is on the screen, whose last step introduces it: it would stand on the
    /// button to press, and nobody has said yet who that is.
    welcome: bool,
    /// A film, a game or a talk fills the display it lives on.
    filled: bool,
    /// The user called it: there until then, film or not.
    called: Option<Instant>,
}

static STAGE: Mutex<Stage> =
    Mutex::new(Stage { out: false, mood: String::new(), until: None, welcome: false, filled: false, called: None });

fn stage() -> std::sync::MutexGuard<'static, Stage> {
    STAGE.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The island is waiting for an answer.
fn waits(mood: &str) -> bool {
    matches!(mood, "approval" | "question" | "danger")
}

/// Something ended: worth a look, nothing to answer.
fn news(mood: &str) -> bool {
    matches!(mood, "finished" | "error")
}

pub fn unix() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

/// Whether it was sent away and is not to be back yet.
pub fn is_away(s: &Settings, unix: i64) -> bool {
    s.buddy_away == UNTIL_CALLED || s.buddy_away > unix
}

pub fn is_away_now(s: &Settings) -> bool {
    is_away(s, unix())
}

fn wanted(s: &Settings, stage: &Stage, unix: i64, now: Instant) -> bool {
    let still = |until: Option<Instant>| until.is_some_and(|until| until > now);
    s.buddy
        && !stage.welcome
        && !is_away(s, unix)
        && (!stage.filled || still(stage.called))
        && (s.buddy_when != "needed" || waits(&stage.mood) || still(stage.until))
}

/// What fills the display it lives on came, or went (`desk.rs`).
pub fn filled(app: &AppHandle, on: bool) {
    let was = std::mem::replace(&mut stage().filled, on);
    if was != on {
        settle(app);
    }
}

/// Whether it would be out if nothing filled its display.
#[cfg(target_os = "macos")]
pub fn would_be_out(app: &AppHandle) -> bool {
    let s = crate::current(app);
    let stage = stage();
    let free = Stage { mood: stage.mood.clone(), filled: false, ..*stage };
    wanted(&s, &free, unix(), Instant::now())
}

/// The welcome opens, or is over.
pub fn welcome(app: &AppHandle, on: bool) {
    let was = std::mem::replace(&mut stage().welcome, on);
    if was != on {
        settle(app);
    }
}

/// The settings page: its welcome is open, or no longer.
#[tauri::command(async)]
pub fn welcoming(app: AppHandle, on: bool) {
    welcome(&app, on);
}

/// Brings it out or sends it off, whichever is due.
pub fn settle(app: &AppHandle) {
    let s = crate::current(app);
    let out = {
        let mut stage = stage();
        let out = wanted(&s, &stage, unix(), Instant::now());
        if out == stage.out {
            return;
        }
        stage.out = out;
        out
    };
    crate::tray::sync(&s);
    if out {
        // The page draws nothing until it is told to come.
        buddy::show_empty(app);
        let _ = app.emit_to(LABEL, "buddy-come", ());
        return;
    }
    crate::stroll::end();
    crate::knock::leaves(app);
    let _ = app.emit_to(LABEL, "buddy-go", ());
    GONE_BY.poke(app);
}

/// The window goes, unless the mascot has been called back meanwhile.
fn gone(app: &AppHandle) {
    if !stage().out {
        buddy::hide(app);
    }
}

/// The page has drawn it out of sight.
#[tauri::command]
pub fn buddy_gone(app: AppHandle) {
    gone(&app);
}

/// The mascot's page listens from now on (it has just been loaded): it starts
/// with nothing drawn, and comes when it is wanted.
pub fn ready(app: &AppHandle) {
    stage().out = false;
    settle(app);
    crate::agenda::satchel::ready(app);
}

/// The island's word to the mascot, on its way through `buddy_tell`.
pub fn mood(app: &AppHandle, mood: &str) {
    let needed = crate::current(app).buddy_when == "needed";
    let stay = {
        let mut stage = stage();
        let stay = if news(mood) { Some(NEWS_FOR) } else { (waits(&stage.mood) && !waits(mood)).then_some(AFTER) };
        stage.mood = mood.to_string();
        if let Some(stay) = stay {
            stage.until = Some(Instant::now() + stay);
        }
        stay
    };
    if needed {
        settle(app);
        if let Some(stay) = stay {
            settle_in(app, stay);
        }
    }
}

/// Looks again after a while, when it may have stayed long enough.
fn settle_in(app: &AppHandle, after: Duration) {
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(after + Duration::from_millis(50));
        settle(&app);
    });
}

/// Twice a minute (`agenda::spawn_reminders`): its time away may be over.
pub fn tick(app: &AppHandle) {
    #[cfg(target_os = "linux")]
    buddy::cut::check(app, false);
    let s = crate::current(app);
    if s.dnd && s.dnd_until > 0 && s.dnd_until <= unix() {
        crate::set_dnd_for(app, false, None);
    }
    if s.buddy_away > 0 && !is_away(&s, unix()) {
        keep(app, |s| s.buddy_away = 0);
        settle(app);
    }
    crate::nudge::tick(app);
    crate::knock::tick(app);
    crate::letter::tick(app);
    crate::chat::tick(app);
    crate::sitting::tick(app);
    crate::agenda::satchel::changed(app);
}

/// Changes what only Rust keeps: in memory, on disk, in every window.
pub(crate) fn keep(app: &AppHandle, change: impl FnOnce(&mut Settings)) {
    let next = {
        let shared = app.state::<Shared>();
        let mut s = shared.settings.lock().unwrap();
        change(&mut s);
        s.clone()
    };
    crate::keeper::changed(app);
    crate::tray::sync(&next);
    crate::tell_settings(app);
}

/// It has come out from behind the edge, wherever it goes from there.
pub fn in_the_open(app: &AppHandle) {
    if !crate::current(app).buddy_edge.is_empty() {
        keep(app, |s| s.buddy_edge.clear());
    }
}

/// It lives at `corner` from now on (the top-left of a window that fits it), behind `edge` or in the open.
pub fn lives_at(app: &AppHandle, corner: (f64, f64), edge: &str) {
    keep(app, |s| {
        s.buddy_pos = Some(buddy::whole(corner));
        s.buddy_edge = edge.into();
    });
    // That may be another display.
    crate::desk::changed(app);
}

/// Seconds to the next seven in the morning that a night's sleep comes before.
fn to_morning(t: LocalTime) -> i64 {
    const DAY: i64 = 24 * 3600;
    let now = i64::from(t.hour) * 3600 + i64::from(t.minute) * 60 + i64::from(t.second);
    let left = 7 * 3600 - now;
    if left < 3 * 3600 {
        left + DAY
    } else {
        left
    }
}

/// What `buddy_away` becomes for a choice: minutes, "morning" or "called".
pub fn until(choice: &str, unix: i64, at: LocalTime) -> Option<i64> {
    match choice {
        "called" => Some(UNTIL_CALLED),
        "morning" => Some(unix + to_morning(at)),
        minutes => minutes.parse::<i64>().ok().filter(|m| (1..=24 * 60).contains(m)).map(|m| unix + m * 60),
    }
}

/// Whether it is out on the screen, or on its way there.
pub fn is_out() -> bool {
    stage().out
}

/// Whether something waits for the user's answer.
pub fn is_asked() -> bool {
    waits(&stage().mood)
}

/// Sends it away: for so many minutes, until the "morning", or until it is "called".
pub fn send_away(app: &AppHandle, choice: &str) {
    let Some(until) = until(choice, unix(), crate::sys::local_time()) else { return };
    {
        let mut stage = stage();
        (stage.until, stage.called) = (None, None);
    }
    keep(app, |s| s.buddy_away = until);
    settle(app);
}

/// Calls it back, or onto the desktop in the first place.
pub fn call(app: &AppHandle) {
    crate::revive::wanted(app, crate::buddy::LABEL);
    let for_a_while = {
        let mut stage = stage();
        let until = Some(Instant::now() + CALLED_FOR);
        (stage.until, stage.called) = (until, until);
        stage.filled
    };
    if crate::current(app).buddy {
        keep(app, |s| s.buddy_away = 0);
    } else {
        // `apply_settings` clears the time away for one that is switched on.
        let mut s = crate::current(app);
        s.buddy = true;
        crate::store(app, s);
    }
    settle(app);
    if for_a_while || crate::current(app).buddy_when == "needed" {
        settle_in(app, CALLED_FOR);
    }
}

/// Away with it, or back: the tray's item and the shortcut.
pub fn toggle(app: &AppHandle) {
    if stage().out {
        send_away(app, "called");
    } else {
        call(app);
    }
}

/// Settings and the mascot's own menu: away for a while (`send_away`), or back ("back").
#[tauri::command]
pub fn buddy_away(app: AppHandle, choice: String) {
    if choice == "back" {
        call(&app);
    } else {
        send_away(&app, &choice);
    }
}

// ── Behind the edge ─────────────────────────────────────────────────────────

/// Dropped with this much of its width past a side, it slips behind it.
const PAST: f64 = 0.28;

/// A display, in the unit places are kept in: all of it, and what the taskbar
/// and the menu bar leave.
#[derive(Clone, Copy, Debug)]
pub struct Display {
    pub whole: Area,
    pub work: Area,
}

/// The display a window at `at` is on: the one it covers most of.
pub fn under(at: (f64, f64), size: (f64, f64), displays: &[Display]) -> Option<&Display> {
    let covers = |a: &Area| {
        let w = (at.0 + size.0).min(a.x + a.w) - at.0.max(a.x);
        let h = (at.1 + size.1).min(a.y + a.h) - at.1.max(a.y);
        w.max(0.0) * h.max(0.0)
    };
    displays
        .iter()
        .max_by(|a, b| covers(&a.whole).total_cmp(&covers(&b.whole)))
        .filter(|display| covers(&display.whole) > 0.0)
}

/// Whether a side of `display` is the end of the desktop at height `y`: no
/// other display goes on beyond it, where the mascot would only stand cut off.
fn is_end(display: &Display, side: &str, y: f64, displays: &[Display]) -> bool {
    let whole = display.whole;
    let x = if side == "left" { whole.x - 2.0 } else { whole.x + whole.w + 1.0 };
    !displays.iter().any(|d| x >= d.whole.x && x < d.whole.x + d.whole.w && y >= d.whole.y && y < d.whole.y + d.whole.h)
}

/// The top-left of a window of `size` that stands right at a side of `display`,
/// with its feet on the screen.
fn flush(display: &Display, side: &str, y: f64, size: (f64, f64)) -> (f64, f64) {
    let a = display.work;
    let x = if side == "left" { a.x } else { a.x + a.w - size.0 };
    (x, y.min(a.y + a.h - size.1).max(a.y))
}

/// Where a mascot dropped at `at` slips behind an edge: the side, the place it
/// then has, and how far past the side it was, in its own widths. None: it
/// stays where it was dropped.
pub fn slips(at: (f64, f64), size: (f64, f64), displays: &[Display]) -> Option<(&'static str, (f64, f64), f64)> {
    let display = under(at, size, displays)?;
    let past = |side: &str| {
        let a = display.work;
        (if side == "left" { a.x - at.0 } else { at.0 + size.0 - (a.x + a.w) }) / size.0
    };
    let middle = at.1 + size.1 / 2.0;
    ["left", "right"]
        .into_iter()
        .find(|side| past(side) >= PAST && is_end(display, side, middle, displays))
        .map(|side| (side, flush(display, side, at.1, size), past(side)))
}

/// Its place at the edge it hides behind: its size, or the screen, may have
/// changed since. `size` is its logical size; `points` as in `buddy::area`.
pub fn hug(edge: &str, at: (f64, f64), size: (f64, f64), points: bool, displays: &[Display]) -> (f64, f64) {
    let Some(display) = under(at, size, displays).filter(|_| !edge.is_empty()) else { return at };
    let k = if points { 1.0 } else { display.whole.scale };
    flush(display, edge, at.1, (size.0 * k, size.1 * k))
}

/// The nearer side it can hide behind from where it stands, and its place there.
fn nearest(at: (f64, f64), size: (f64, f64), displays: &[Display]) -> Option<(&'static str, (f64, f64))> {
    let display = under(at, size, displays)?;
    let middle = (at.0 + size.0 / 2.0, at.1 + size.1 / 2.0);
    let left_first = middle.0 < display.work.x + display.work.w / 2.0;
    let sides = if left_first { ["left", "right"] } else { ["right", "left"] };
    let side = sides.into_iter().find(|side| is_end(display, side, middle.1, displays))?;
    Some((side, flush(display, side, at.1, size)))
}

/// What the page draws once it has been let go of.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Dropped {
    pub edge: &'static str,
    /// How far past the edge it was, in the window's widths: the window has just
    /// been moved back by that, and the drawing starts from there.
    pub past: f64,
    /// The hand has put it on a window, where it sits from now on.
    pub seat: bool,
}

/// A hand has carried it, and let go of it: where, and how large it is. `put`: that hand had put it where it
/// was, on a window.
fn carried(app: &AppHandle, put: bool) -> Option<((f64, f64), (f64, f64))> {
    let (at, size) = stand::reported(app)?;
    if let Some((was, _)) = stand::mascot() {
        crate::stroll::carried_off(app, was, at, size, put);
    }
    Some((at, size))
}

/// It was thrown: it stands where it left the hand, for the moment. On the main thread.
pub fn thrown(app: &AppHandle, put: bool) -> bool {
    carried(app, put).is_some() && stand::taken(app)
}

/// It was put down. Past a side of the screen it slips behind it, on the upper edge of a window it sits, and
/// anywhere else it stands in the open. On the main thread.
pub fn dropped(app: &AppHandle, put: bool) -> Dropped {
    let open = Dropped { edge: "", past: 0.0, seat: false };
    let Some((at, size)) = carried(app, put) else { return open };
    let slips = slips(at, size, &buddy::displays(app));
    if slips.is_none() && stand::taken(app) && perch::put(app) {
        return Dropped { seat: true, ..open };
    }
    let (edge, to, past) = slips.unwrap_or(("", at, 0.0));
    stand::put(app, to, crate::current(app).buddy_size, edge);
    lives_at(app, to, edge);
    crate::stroll::set_down(app, to, size);
    Dropped { edge, past, seat: false }
}

/// The page has found out by itself that the user let go of it, where the system doesn't say (`hold.rs`).
#[tauri::command]
pub fn buddy_dropped(app: AppHandle) -> Dropped {
    dropped(&app, false)
}

/// Settings: it lives in the corner again, in the open.
pub fn to_the_corner(app: &AppHandle) {
    perch::rise();
    keep(app, |s| {
        s.buddy_pos = None;
        s.buddy_edge.clear();
    });
}

/// Something is asked of the mascot, in its bubble: "hide", until it is called,
/// "come", which brings one that is there to the pointer, its "trick" or a "dance";
/// or what its menu offers too, "edge", "home" or "nap".
#[tauri::command]
pub fn buddy_do(app: AppHandle, what: String) {
    match what.as_str() {
        "hide" if stage().out => send_away(&app, "called"),
        "come" if !stage().out => call(&app),
        "edge" | "home" | "nap" | "trick" | "dance" | "come" => {
            let _ = app.emit_to(buddy::LABEL, "buddy-do", what);
        }
        _ => {}
    }
}

/// Off to somewhere on its own: behind the nearer "edge", or back out of it and
/// "home", "here" beside the pointer, "aside", out of the island's way, to what
/// it is to "show" the user on the screen, and "back" from there (`point`), or to
/// the window that waits for them, to "knock", and off it once that is "answered".
/// `less`: the system asks for less movement; keeping still for that, it is there at once.
/// Answers with what to draw on the way.
#[tauri::command]
pub fn buddy_travel(app: AppHandle, place: String, less: bool) -> Option<crate::stroll::Stroll> {
    crate::hold::asks_for_less(less);
    let still = crate::hold::is_still(&app);
    match place.as_str() {
        "aside" => return crate::stroll::step_aside(&app, still),
        "show" => return crate::point::goes(&app, still),
        "back" => return crate::point::goes_back(&app, still),
        "knock" => return crate::knock::goes(&app),
        "answered" => return crate::knock::goes_back(&app, still),
        _ => {}
    }
    let (at, size) = stand::mascot()?;
    let s = crate::current(&app);
    let to = match place.as_str() {
        "edge" => {
            let (edge, to) = nearest(at, size, &buddy::displays(&app))?;
            lives_at(&app, to, edge);
            to
        }
        // Out from behind the edge: a step into the screen.
        "home" if !s.buddy_edge.is_empty() => {
            let step = if s.buddy_edge == "left" { 0.6 } else { -0.6 } * size.0;
            let to = (at.0 + step, at.1);
            lives_at(&app, to, "");
            to
        }
        "home" => buddy::home(&app, &s)?,
        "here" => {
            let to = crate::stroll::to_the_pointer(&app)?;
            lives_at(&app, to, "");
            to
        }
        _ => return None,
    };
    perch::rise();
    crate::stroll::fly(&app, at, to, size.0, still)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn area(x: f64, y: f64, w: f64, h: f64) -> Area {
        Area { x, y, w, h, scale: 1.0 }
    }

    /// A display with a taskbar of 40 at the bottom.
    fn display(x: f64, y: f64, w: f64, h: f64) -> Display {
        Display { whole: area(x, y, w, h), work: area(x, y, w, h - 40.0) }
    }

    const SIZE: (f64, f64) = (100.0, 120.0);

    fn at(hour: u32, minute: u32) -> LocalTime {
        LocalTime { year: 2026, month: 12, day: 23, hour, minute, second: 0 }
    }

    #[test]
    fn it_is_there_when_it_should_be() {
        let now = Instant::now();
        let calm = Stage { mood: "working".into(), ..Stage::default() };
        let asked = Stage { mood: "danger".into(), ..Stage::default() };
        let soon = Some(now + Duration::from_secs(2));
        let lately = Stage { out: true, mood: "idle".into(), until: soon, ..Stage::default() };
        let always = Settings::default();
        assert!(wanted(&always, &calm, 1000, now));
        assert!(!wanted(&Settings { buddy: false, ..always.clone() }, &asked, 1000, now), "switched off");
        let greeted = Stage { mood: "danger".into(), welcome: true, ..Stage::default() };
        assert!(!wanted(&always, &greeted, 1000, now), "the welcome has a button where it stands");
        for mood in ["idle", "danger", "finished"] {
            let film = Stage { mood: mood.into(), until: soon, filled: true, ..Stage::default() };
            assert!(!wanted(&always, &film, 1000, now), "{mood}: nobody wants an owl in a film; the island asks");
            assert!(wanted(&always, &Stage { called: soon, ..film }, 1000, now), "called, it comes");
        }
        let needed = Settings { buddy_when: "needed".into(), ..always.clone() };
        assert!(!wanted(&needed, &calm, 1000, now), "nobody needs to see it work");
        assert!(wanted(&needed, &asked, 1000, now));
        assert!(wanted(&needed, &lately, 1000, now), "it does not vanish the moment you answered");
        assert!(!wanted(&needed, &lately, 1000, now + Duration::from_secs(3)));
        for (away, there) in [(0, true), (999, true), (1000, true), (1001, false), (UNTIL_CALLED, false)] {
            let s = Settings { buddy_away: away, ..always.clone() };
            assert_eq!(wanted(&s, &asked, 1000, now), there, "away until {away}: a request changes nothing about it");
        }
    }

    #[test]
    fn away_means_until_then() {
        assert_eq!(until("15", 1000, at(12, 0)), Some(1900));
        assert_eq!(until("called", 1000, at(12, 0)), Some(UNTIL_CALLED));
        assert_eq!(until("morning", 0, at(22, 30)), Some(8 * 3600 + 1800));
        assert_eq!(until("morning", 0, at(0, 30)), Some(6 * 3600 + 1800), "this morning, for somebody up late");
        assert_eq!(until("morning", 0, at(5, 0)), Some(26 * 3600), "not two hours from now");
        assert_eq!(until("morning", 0, at(7, 0)), Some(24 * 3600));
        for nonsense in ["0", "-5", "100000", "", "abc"] {
            assert_eq!(until(nonsense, 1000, at(12, 0)), None, "{nonsense:?}");
        }
    }

    #[test]
    fn dropped_past_the_side_it_slips_behind_it() {
        let one = [display(0.0, 0.0, 1920.0, 1080.0)];
        assert_eq!(slips((1860.0, 500.0), SIZE, &one), Some(("right", (1820.0, 500.0), 0.4)));
        assert_eq!(slips((-40.0, 500.0), SIZE, &one), Some(("left", (0.0, 500.0), 0.4)));
        assert_eq!(slips((1840.0, 500.0), SIZE, &one), None, "a little over the edge is where they wanted it");
        assert_eq!(slips((1820.0, 500.0), SIZE, &one), None);
        // Its feet stay on the screen.
        assert_eq!(slips((-50.0, 1010.0), SIZE, &one), Some(("left", (0.0, 920.0), 0.5)));
        assert_eq!(slips((-50.0, -60.0), SIZE, &one), Some(("left", (0.0, 0.0), 0.5)));
        assert_eq!(slips((5000.0, 500.0), SIZE, &one), None, "on no display at all");
    }

    #[test]
    fn one_whose_display_is_gone_hides_behind_the_same_edge_of_the_one_that_is_left() {
        let (one, corner) = ([display(0.0, 0.0, 1920.0, 1080.0)], (1792.0, 892.0));
        assert_eq!(hug("left", corner, SIZE, false, &one), (0.0, 892.0));
        assert_eq!(hug("right", corner, SIZE, false, &one), (1820.0, 892.0));
        assert_eq!(hug("", corner, SIZE, false, &one), corner, "in the open it stands in the corner");
    }

    #[test]
    fn between_two_displays_there_is_no_edge() {
        let two = [display(0.0, 0.0, 1920.0, 1080.0), display(1920.0, 200.0, 1280.0, 1024.0)];
        assert_eq!(slips((1860.0, 500.0), SIZE, &two), None);
        assert_eq!(
            slips((1860.0, 20.0), SIZE, &two).map(|(side, ..)| side),
            Some("right"),
            "the second one starts lower"
        );
        assert_eq!(slips((3150.0, 500.0), SIZE, &two), Some(("right", (3100.0, 500.0), 0.5)));
        assert_eq!(nearest((1700.0, 500.0), SIZE, &two), Some(("left", (0.0, 500.0))));
        assert_eq!(nearest((2000.0, 500.0), SIZE, &two), Some(("right", (3100.0, 500.0))));
    }
}
