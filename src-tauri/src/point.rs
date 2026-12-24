//! What an answer about the user's screen speaks of is shown on the screen itself: a soft ring round the thing, and its
//! name beside it.
//!
//! It points, and does no more than that. Its window (`ring.html`) takes neither the mouse nor the keyboard: what lies
//! below gets every click. The ring goes with the next press of a mouse button wherever that is, with Escape, as soon as
//! something else stands there, and by itself after ten seconds. The mascot goes there, too (`point/mascot.rs`).
//!
//! It is as large as nobody knows the place more closely (`mind/places.rs`). It is there only where the screen still is
//! the one in the picture (`look::is_still`), never over the island or another window of Nobi's, and on nothing at all
//! as long as an agent waits for the user: what an agent asks for is neither covered nor marked.

use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow, WebviewWindowBuilder};

use crate::buddy::{self, Area, Pair};
use crate::i18n::pick;
use crate::island::{self, Floating};
use crate::later::Later;
use crate::look::{self, Rect};
use crate::{log, stand, stroll, talk};

mod mascot;
#[cfg(target_os = "linux")]
#[path = "point/linux.rs"]
mod system;
#[cfg(target_os = "macos")]
#[path = "point/mac.rs"]
mod system;
#[cfg(windows)]
#[path = "point/win.rs"]
mod system;

pub use mascot::{goes, goes_back, is_away};

pub const LABEL: &str = "ring";

/// How long it stays.
const STAYS: Duration = Duration::from_secs(10);
/// So often it is looked whether a button is down …
const LOOK: Duration = Duration::from_millis(30);
/// … and so often whether the thing is still there. It takes two looks that say no: a window may just be drawn anew.
const STILL: Duration = Duration::from_millis(250);
/// Before it is shown, so many looks have to say no, and each comes so much later than the one before.
const LOOKS: u32 = 3;
const AGAIN: Duration = Duration::from_millis(110);
/// The page has made the ring vanish by then.
const FADES: Duration = Duration::from_millis(180);
/// A page that hasn't said that it is there by then never will.
const UP_BY: Duration = Duration::from_secs(5);
/// The window goes when nobody has pointed at anything for so long.
static REST: Later = Later::new("ring-rest", Duration::from_secs(180), |app| {
    if let Some(win) = window(app).filter(|_| shown().is_none()) {
        let _ = win.destroy();
    }
});

// Lengths in the page's own pixels (src/ring/ring.css has the same).
/// The ring's line.
const LINE: f64 = 5.0;
/// The room its light takes round it.
const LIGHT: f64 = 24.0;
/// The room for the name above or below it, and how wide that may be.
const NAME: Pair = (280.0, 40.0);
/// However sure somebody is of the place, the ring doesn't touch the thing, …
const LEAST_OFF: f64 = 6.0;
/// … and is never smaller than this.
const LEAST: f64 = 28.0;
/// So much round the thing has to be as it was, too: the same button stands in every row of a list.
const AROUND: Pair = (120.0, 40.0);

/// A place in the picture that the bubble holds.
#[derive(Clone, Debug, Deserialize)]
pub struct Place {
    /// The picture's number.
    id: u32,
    /// Left, top, right and bottom, in parts of all of it.
    at: [f64; 4],
    /// So far off each of them may be, across and down.
    off: Pair,
    /// What the thing is called, or "".
    name: String,
}

/// Why nothing is shown.
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Why {
    /// Something else stands there now.
    Changed,
    /// It isn't Nobi's to point at that, or not now. The words alone have to do.
    Not,
}

// ── Where it goes ────────────────────────────────────────────────────────────

/// How a display measures.
#[derive(Clone, Copy, Debug)]
struct Measure {
    /// A pixel of the page, in the unit of `Area`.
    css: f64,
    /// Pixels of the display to one such unit.
    fine: f64,
    /// A window is put to whole steps of this.
    step: f64,
}

impl Measure {
    fn of(on: &Area) -> Measure {
        if buddy::IN_POINTS {
            Measure { css: 1.0, fine: on.scale, step: 1.0 }
        } else {
            // GTK counts windows in its own pixels, of which each is several of a display that is twice as fine.
            let step = if cfg!(target_os = "linux") { on.scale } else { 1.0 };
            Measure { css: on.scale, fine: 1.0, step }
        }
    }

    /// The nearest whole pixel.
    fn whole(&self, v: f64) -> f64 {
        (v * self.fine).round() / self.fine
    }

    /// A length in whole pixels, at least as long.
    fn up(&self, v: f64) -> f64 {
        (v * self.fine - 1e-6).ceil() / self.fine
    }
}

fn grown((x, y, w, h): Rect, (dx, dy): Pair) -> Rect {
    (x - dx, y - dy, w + 2.0 * dx, h + 2.0 * dy)
}

fn meet(a: Rect, b: Rect) -> bool {
    a.0 < b.0 + b.2 && b.0 < a.0 + a.2 && a.1 < b.1 + b.3 && b.1 < a.1 + a.3
}

fn holds(a: Rect, b: Rect) -> bool {
    b.0 >= a.0 && b.1 >= a.1 && b.0 + b.2 <= a.0 + a.2 && b.1 + b.3 <= a.1 + a.3
}

fn both(a: Rect, b: Rect) -> Rect {
    let (left, top) = (a.0.max(b.0), a.1.max(b.1));
    (left, top, (a.0 + a.2).min(b.0 + b.2) - left, (a.1 + a.3).min(b.1 + b.3) - top)
}

fn rect(on: &Area) -> Rect {
    (on.x, on.y, on.w, on.h)
}

/// The ring's inner edge round a place on the display `on`: the thing, and all round it as much as nobody knows
/// better. None: the place is no place.
fn round(on: &Area, place: &Place, m: &Measure) -> Option<Rect> {
    let [left, top, right, low] = place.at;
    let fine = |v: f64| (0.0..=1.0).contains(&v);
    if ![left, top, right, low].into_iter().all(fine) || right <= left || low <= top {
        return None;
    }
    if !(fine(place.off.0) && fine(place.off.1)) {
        return None;
    }
    let (x0, x1) = (m.whole(on.x + left * on.w), m.whole(on.x + right * on.w));
    let (y0, y1) = (m.whole(on.y + top * on.h), m.whole(on.y + low * on.h));
    // As far off on both sides, also where that is more because the thing is so small.
    let off = |far: f64, long: f64| m.up(far.max(LEAST_OFF * m.css).max((LEAST * m.css - long) / 2.0));
    let ring = grown((x0, y0, x1 - x0, y1 - y0), (off(place.off.0 * on.w, x1 - x0), off(place.off.1 * on.h, y1 - y0)));
    // Its line stays on the display.
    let line = m.up(LINE * m.css);
    Some(both(ring, grown(rect(on), (-line, -line)))).filter(|ring| ring.2 > 0.0 && ring.3 > 0.0)
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Side {
    Above,
    Below,
    /// There is no room for a name.
    None,
}

/// The ring's window, where the ring is in it, and where its name goes.
#[derive(Debug, PartialEq)]
struct Frame {
    window: Rect,
    /// In pixels of the display, from the window's corner.
    ring: Rect,
    side: Side,
}

/// `island`: it is never under what is drawn here.
fn frame(on: &Area, ring: Rect, named: bool, island: Option<Rect>, m: &Measure) -> Frame {
    let light = grown(ring, (LIGHT * m.css, LIGHT * m.css));
    let wide = NAME.0 * m.css;
    let room = |side| {
        let (x, y) = (
            ring.0 + ring.2 / 2.0 - wide / 2.0,
            if side == Side::Above { light.1 - NAME.1 * m.css } else { ring.1 + ring.3 },
        );
        // Beside an edge of the display the name moves in.
        let x = x.min(on.x + on.w - wide).max(on.x);
        (x, y, wide, (NAME.1 + LIGHT) * m.css)
    };
    let free = |side: &Side| {
        let room = room(*side);
        holds(rect(on), (on.x, room.1, 1.0, room.3)) && !island.is_some_and(|island| meet(island, room))
    };
    let side = [Side::Above, Side::Below].into_iter().filter(|_| named).find(free).unwrap_or(Side::None);
    let mut window = light;
    if side != Side::None {
        let room = room(side);
        let (left, top) = (window.0.min(room.0), window.1.min(room.1));
        window = (
            left,
            top,
            (window.0 + window.2).max(room.0 + room.2) - left,
            (window.1 + window.3).max(room.1 + room.3) - top,
        );
    }
    let window = both(window, rect(on));
    let down = |v: f64| (v / m.step).floor() * m.step;
    let (left, top) = (down(window.0), down(window.1));
    let long = |end: f64, from: f64| ((end - from) / m.step).ceil() * m.step;
    let window = (left, top, long(window.0 + window.2, left), long(window.1 + window.3, top));
    let ring = ((ring.0 - left) * m.fine, (ring.1 - top) * m.fine, ring.2 * m.fine, ring.3 * m.fine);
    Frame { window, ring, side }
}

// ── Whether it may ───────────────────────────────────────────────────────────

/// An agent waits for the user, on the island or in a window of its own.
fn somebody_asks(app: &AppHandle) -> bool {
    app.state::<crate::pipe::Pending>().is_waiting() || crate::pulse::somebody_waits()
}

/// Where a window of Nobi's is on the screen.
fn place_of(win: &WebviewWindow) -> Option<Rect> {
    if !win.is_visible().unwrap_or(false) || win.is_minimized().unwrap_or(false) {
        return None;
    }
    let (at, size) = (win.outer_position().ok()?, win.outer_size().ok()?);
    let k = if buddy::IN_POINTS { win.scale_factor().unwrap_or(1.0) } else { 1.0 };
    Some((f64::from(at.x) / k, f64::from(at.y) / k, f64::from(size.width) / k, f64::from(size.height) / k))
}

/// Whether `part` of the screen is Nobi's own: the island, or an ordinary window of its. Those that float go out of the way.
fn is_ours(app: &AppHandle, part: Rect) -> bool {
    let floats = [LABEL, talk::LABEL, buddy::LABEL, island::WINDOW_LABEL];
    let windows = app.webview_windows();
    let mut ordinary = windows.iter().filter(|(label, _)| !floats.contains(&label.as_str()));
    stroll::island(app).is_some_and(|island| meet(island, part))
        || ordinary.any(|(_, win)| place_of(win).is_some_and(|at| meet(at, part)))
}

/// Where the mascot and its bubble are.
fn floating() -> Vec<Rect> {
    let mascot = stand::mascot().filter(|_| crate::presence::is_out());
    mascot.map(|(at, size)| (at.0, at.1, size.0, size.1)).into_iter().chain(talk::shown()).collect()
}

/// Whether the screen is still the one in the picture, at the ring and round about. A no is looked at again: the bubble
/// may be about to get smaller, which takes its window a moment, or something there is just drawn anew.
fn is_still(app: &AppHandle, id: u32, ring: Rect, m: &Measure) -> bool {
    let behind = floating().iter().any(|ours| meet(*ours, ring));
    // Nobody can look: then nobody knows, and nothing is shown.
    if behind && look::is_still_behind(app, id, ring) != Some(true) {
        return false;
    }
    let around = grown(ring, (AROUND.0 * m.css, AROUND.1 * m.css));
    (0..LOOKS).any(|n| {
        std::thread::sleep(AGAIN * n);
        let covered = floating();
        [ring, around].into_iter().all(|part| look::is_still(id, part, &covered) == Some(true))
    })
}

// ── The window ───────────────────────────────────────────────────────────────

fn window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(LABEL)
}

fn build(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let win = WebviewWindowBuilder::new(app, LABEL, crate::page_url(app, "ring.html", None))
        .additional_browser_args(crate::BROWSER_ARGS)
        .title(pick("Nobi points", "Nobi gösteriyor"))
        .inner_size(120.0, 120.0)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible_on_all_workspaces(true)
        .focused(false)
        .visible(false)
        .build()?;
    crate::revive::guard(&win);
    island::keep_from_view(&win, &crate::current(app));
    let made = win.clone();
    crate::busy::on_main(&win, "point::build", move || {
        island::make_non_activating(&made, Floating::Ring);
        system::let_everything_through(&made);
    })?;
    Ok(win)
}

/// What the page draws.
#[derive(Clone, Serialize)]
struct Drawn {
    /// Which ring this is: the page says it once it stands.
    turn: u32,
    ring: Rect,
    /// How wide and high the window is, in pixels of the display.
    wide: f64,
    tall: f64,
    side: Side,
    name: String,
    /// Without a compositor nothing is half transparent: the window is cut to the ring and its name.
    cut: bool,
    theme: String,
    tone: String,
}

/// The ring that is on the screen, or on its way there: whatever raises this ends the one before.
static TURN: AtomicU32 = AtomicU32::new(1);
/// Where it is with its name, while it is there.
static SHOWN: Mutex<Option<Rect>> = Mutex::new(None);
/// The last word of the page: which turn it has drawn, and where the name stands, in pixels from its window's corner. Turn 0:
/// it is there, and has drawn nothing yet.
static WORD: Mutex<Option<(u32, Option<Rect>)>> = Mutex::new(None);
static HEARD: std::sync::Condvar = std::sync::Condvar::new();

fn shown() -> Option<Rect> {
    *SHOWN.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Whether it is still that ring's turn.
fn is_on(turn: u32) -> bool {
    TURN.load(Ordering::SeqCst) == turn
}

/// Waits until the page has said `turn`, or anything at all for turn 0.
fn heard(turn: u32, by: Duration) -> Option<Option<Rect>> {
    let word = WORD.lock().unwrap_or_else(PoisonError::into_inner);
    let not_yet = |word: &mut Option<(u32, Option<Rect>)>| !word.is_some_and(|(said, _)| turn == 0 || said == turn);
    let (word, _) = HEARD.wait_timeout_while(word, by, not_yet).unwrap_or_else(PoisonError::into_inner);
    word.filter(|(said, _)| turn == 0 || *said == turn).map(|(_, name)| name)
}

/// The page is there (turn 0), or has drawn that ring, with its name at `name` (`WORD`).
#[tauri::command(async)]
pub fn ring_ready(turn: u32, name: Option<Rect>) {
    *WORD.lock().unwrap_or_else(PoisonError::into_inner) = Some((turn, name));
    HEARD.notify_all();
}

/// Has the window made while somebody still thinks about where to point.
pub fn soon(app: &AppHandle) {
    REST.poke(app);
    if window(app).is_some() {
        return;
    }
    *WORD.lock().unwrap_or_else(PoisonError::into_inner) = None;
    if let Err(err) = build(app) {
        log::line(format!("point: no window for the ring: {err}"));
    }
}

/// Points at a place in the picture. Answers once the ring is there, or with why there is none.
#[tauri::command(async)]
pub fn point_at(app: AppHandle, place: Place) -> Result<(), Why> {
    points(&app, &place).inspect_err(|why| log::line(format!("point: no ring ({why:?})")))
}

fn points(app: &AppHandle, place: &Place) -> Result<(), Why> {
    let (begun, fades) = (Instant::now(), shown().is_some());
    end(app);
    let asked = TURN.load(Ordering::SeqCst);
    let on = look::display_of(place.id).ok_or(Why::Changed)?;
    let m = Measure::of(&on);
    let ring = round(&on, place, &m).ok_or(Why::Not)?;
    if somebody_asks(app) || is_ours(app, grown(ring, (LIGHT * m.css, LIGHT * m.css))) {
        return Err(Why::Not);
    }
    if !is_still(app, place.id, ring, &m) {
        return Err(Why::Changed);
    }
    soon(app);
    heard(0, UP_BY).ok_or(Why::Not)?;
    let win = window(app).ok_or(Why::Not)?;
    if fades {
        std::thread::sleep(FADES.saturating_sub(begun.elapsed()));
    }
    // The window is this one's from here on, unless somebody has had enough meanwhile.
    let turn = asked + 1;
    if TURN.compare_exchange(asked, turn, Ordering::SeqCst, Ordering::SeqCst).is_err() {
        return Ok(());
    }
    let there = draw(app, &win, turn, &on, ring, place, &m);
    let Some(scene) = there.filter(|_| is_on(turn)) else {
        let _ = win.hide();
        return if is_on(turn) { Err(Why::Not) } else { Ok(()) };
    };
    *SHOWN.lock().unwrap_or_else(PoisonError::into_inner) = Some(scene.taken());
    log::line(format!("point: a ring on the screen, in {} ms", begun.elapsed().as_millis()));
    mascot::shows(app, turn, &scene);
    let (handle, id) = (app.clone(), place.id);
    let watches = std::thread::Builder::new().name("ring".into()).spawn(move || {
        watch(&handle, turn, id, ring);
        if is_on(turn) {
            end(&handle);
        }
    });
    if watches.is_err() {
        end(app);
    }
    Ok(())
}

/// Puts the window there and has the ring drawn in it. It is on the screen, empty, before that: a page that nobody sees
/// doesn't hear how large its window is by now, and would draw half a ring. Answers with what is on the screen then.
fn draw(
    app: &AppHandle,
    win: &WebviewWindow,
    turn: u32,
    on: &Area,
    ring: Rect,
    place: &Place,
    m: &Measure,
) -> Option<mascot::Scene> {
    let frame = frame(on, ring, !place.name.is_empty(), stroll::island(app), m);
    let (at, size) = ((frame.window.0, frame.window.1), (frame.window.2, frame.window.3));
    let (cut, s) = (system::must_be_cut(), crate::current(app));
    // Without a compositor an empty window is a black one: nothing of it is there until the ring is.
    system::cut(win, cut.then_some(((0.0, 0.0, 0.0, 0.0), 0.0, None)));
    let (moved, css) = (win.clone(), m.css);
    let _ =
        crate::busy::on_main(win, "point::draw", move || buddy::bounds(&moved, at, size, (size.0 / css, size.1 / css)));
    island::show(win);
    let drawn = Drawn {
        turn,
        ring: frame.ring,
        wide: size.0 * m.fine,
        tall: size.1 * m.fine,
        side: frame.side,
        name: place.name.clone(),
        cut,
        theme: s.mascot_theme.clone(),
        tone: s.tone.clone(),
    };
    let _ = app.emit_to(LABEL, "ring", Some(drawn));
    let name = heard(turn, UP_BY)?;
    if cut {
        system::cut(win, Some((frame.ring, LINE * on.scale, name)));
    }
    let there = |(x, y, w, h): Rect| (at.0 + x / m.fine, at.1 + y / m.fine, w / m.fine, h / m.fine);
    Some(mascot::Scene {
        ring: grown(ring, (LINE * m.css, LINE * m.css)),
        name: name.map(there),
        island: stroll::island(app),
        room: buddy::displays(app).iter().find(|d| rect(&d.whole) == rect(on)).map_or(rect(on), |d| rect(&d.work)),
        k: m.css,
    })
}

/// Stays until the ring has to go.
fn watch(app: &AppHandle, turn: u32, id: u32, ring: Rect) {
    let (begun, mut hand) = (Instant::now(), system::Hand::new());
    let (mut looked, mut gone) = (Instant::now(), 0);
    while is_on(turn) && begun.elapsed() < STAYS {
        std::thread::sleep(LOOK);
        if hand.as_mut().is_some_and(system::Hand::presses) {
            return;
        }
        if looked.elapsed() < STILL {
            continue;
        }
        looked = Instant::now();
        if somebody_asks(app) || stroll::island(app).is_some_and(|island| meet(island, ring)) {
            return;
        }
        gone = if look::is_still(id, ring, &floating()) == Some(true) { 0 } else { gone + 1 };
        if gone > 1 {
            return;
        }
    }
}

/// The ring goes, if there is one, or won't come any more.
pub fn end(app: &AppHandle) {
    TURN.fetch_add(1, Ordering::SeqCst);
    if SHOWN.lock().unwrap_or_else(PoisonError::into_inner).take().is_none() {
        return;
    }
    let _ = app.emit_to(LABEL, "ring", None::<Drawn>);
    let _ = app.emit_to(talk::LABEL, "point-over", ());
    mascot::rests(app);
    REST.poke(app);
    let (app, turn) = (app.clone(), TURN.load(Ordering::SeqCst));
    std::thread::spawn(move || {
        std::thread::sleep(FADES);
        // Another one may stand there by now.
        if let Some(win) = window(&app).filter(|_| shown().is_none() && is_on(turn)) {
            let _ = win.hide();
        }
    });
}

/// The bubble has seen enough of it.
#[tauri::command(async)]
pub fn point_away(app: AppHandle) {
    end(&app);
}

/// The bubble is closed: nothing in it can be shown any more.
pub fn is_done(app: &AppHandle) {
    end(app);
    mascot::is_done(app);
}

/// The island shows at `ours` now, or the settings window has come there: nothing that points is in front of it.
/// Whether the mascot goes home for that.
pub fn makes_room(app: &AppHandle, ours: Rect) -> bool {
    if shown().is_some_and(|ring| meet(ring, ours)) {
        end(app);
    }
    mascot::makes_room(app, ours)
}

/// Takes it off the screen at once, for a picture of that.
pub fn out_of_sight(app: &AppHandle) {
    end(app);
    if let Some(win) = window(app).filter(|win| win.is_visible().unwrap_or(false)) {
        let _ = win.hide();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn display(x: f64, y: f64, w: f64, h: f64, scale: f64) -> Area {
        Area { x, y, w, h, scale }
    }

    /// Somebody who says of a thing exactly where it is on `on`, and that he may be so far off.
    fn says(on: &Area, thing: Rect, off: Pair) -> Place {
        let across = |v: f64| (v - on.x) / on.w;
        let down = |v: f64| (v - on.y) / on.h;
        let at = [across(thing.0), down(thing.1), across(thing.0 + thing.2), down(thing.1 + thing.3)];
        Place { id: 1, at, off: (off.0 / on.w, off.1 / on.h), name: "Save".into() }
    }

    /// As Windows and X11 count.
    fn pixels(on: &Area, step: f64) -> Measure {
        Measure { css: on.scale, fine: 1.0, step }
    }

    #[test]
    fn the_ring_is_as_far_from_the_thing_as_nobody_knows_better_and_the_same_all_round() {
        for (on, step) in [
            (display(0.0, 0.0, 1920.0, 1080.0, 1.0), 1.0),
            (display(-2560.0, -300.0, 2560.0, 1440.0, 1.25), 1.0),
            (display(1920.0, 0.0, 3840.0, 2160.0, 1.5), 1.0),
            (display(0.0, 0.0, 2360.0, 1800.0, 2.0), 2.0),
        ] {
            let m = pixels(&on, step);
            for size in [(16.0, 16.0), (41.0, 23.0), (96.0, 32.0), (333.0, 57.0)] {
                for n in 0..40 {
                    let thing = (on.x + 211.0 + 13.0 * f64::from(n), on.y + 307.0 + 7.0 * f64::from(n), size.0, size.1);
                    let ring = round(&on, &says(&on, thing, (10.0, 10.0)), &m).unwrap();
                    let (left, top) = (thing.0 - ring.0, thing.1 - ring.1);
                    let (right, low) = (ring.0 + ring.2 - thing.0 - thing.2, ring.1 + ring.3 - thing.1 - thing.3);
                    assert_eq!((left, top), (right, low), "{on:?} {thing:?}");
                    assert!(left >= 10.0 && top >= 10.0 && ring.2 >= LEAST * m.css && ring.3 >= LEAST * m.css);
                    assert!((left.min(top) - (10.0f64).max(LEAST_OFF * on.scale).ceil()).abs() < 1.0 || size.0 < 40.0);
                    let frame = frame(&on, ring, true, None, &m);
                    // What is drawn stands where it was meant, to the pixel.
                    assert_eq!((frame.window.0 + frame.ring.0, frame.window.1 + frame.ring.1), (ring.0, ring.1));
                    assert_eq!((frame.ring.2, frame.ring.3), (ring.2, ring.3));
                    for v in [frame.window.0, frame.window.1, frame.window.2, frame.window.3] {
                        assert_eq!(v % step, 0.0, "GTK knows no half steps");
                    }
                }
            }
        }
    }

    #[test]
    fn on_a_fine_display_of_a_mac_it_is_exact_to_half_a_point() {
        let on = display(0.0, 0.0, 1512.0, 982.0, 2.0);
        let m = Measure { css: 1.0, fine: 2.0, step: 1.0 };
        let thing = (300.5, 200.0, 77.0, 22.5);
        let ring = round(&on, &says(&on, thing, (7.0, 7.0)), &m).unwrap();
        assert_eq!(ring, (293.5, 193.0, 91.0, 36.5));
        let frame = frame(&on, ring, false, None, &m);
        assert_eq!((frame.window.0 + frame.ring.0 / 2.0, frame.window.1 + frame.ring.1 / 2.0), (293.5, 193.0));
        assert_eq!(
            (frame.window.0.fract(), frame.window.1.fract(), frame.ring.2, frame.ring.3),
            (0.0, 0.0, 182.0, 73.0)
        );
    }

    #[test]
    fn at_the_edge_of_the_display_its_line_is_still_seen() {
        let on = display(0.0, 0.0, 1920.0, 1080.0, 1.0);
        let m = pixels(&on, 1.0);
        let corner = round(&on, &says(&on, (0.0, 1040.0, 48.0, 40.0), (8.0, 8.0)), &m).unwrap();
        assert_eq!(corner, (5.0, 1032.0, 51.0, 43.0));
        let frame = frame(&on, corner, true, None, &m);
        assert!(holds(rect(&on), frame.window), "{frame:?}");
        assert_eq!((frame.window.0, frame.side), (0.0, Side::Above));
    }

    #[test]
    fn the_name_goes_where_there_is_room_and_never_over_the_island() {
        let on = display(0.0, 0.0, 1920.0, 1080.0, 1.0);
        let m = pixels(&on, 1.0);
        let side = |thing: Rect, island| {
            let ring = round(&on, &says(&on, thing, (8.0, 8.0)), &m).unwrap();
            let frame = frame(&on, ring, true, island, &m);
            assert!(island.is_none_or(|island| !meet(island, frame.window)) || frame.side == Side::None);
            frame.side
        };
        assert_eq!(side((900.0, 500.0, 90.0, 30.0), None), Side::Above);
        assert_eq!(side((900.0, 20.0, 90.0, 30.0), None), Side::Below);
        let pill = Some((864.0, 0.0, 192.0, 34.0));
        assert_eq!(side((900.0, 110.0, 90.0, 30.0), pill), Side::Above, "between the two");
        assert_eq!(side((900.0, 90.0, 90.0, 30.0), pill), Side::Below);
        assert_eq!(side((900.0, 500.0, 90.0, 30.0), pill), Side::Above);
        // As tall as the display: there is no room for a name.
        let tall = round(&on, &says(&on, (900.0, 10.0, 90.0, 1060.0), (8.0, 8.0)), &m).unwrap();
        assert_eq!(frame(&on, tall, true, None, &m).side, Side::None);
    }

    #[test]
    fn what_is_no_place_is_not_pointed_at() {
        let on = display(0.0, 0.0, 1000.0, 800.0, 1.0);
        let place = |at: [f64; 4], off: Pair| Place { id: 1, at, off, name: String::new() };
        for (at, off) in [
            ([0.5, 0.5, 0.4, 0.6], (0.0, 0.0)),
            ([0.5, 0.5, 0.6, 0.5], (0.0, 0.0)),
            ([-0.1, 0.5, 0.6, 0.6], (0.0, 0.0)),
            ([0.1, 0.5, f64::NAN, 0.6], (0.0, 0.0)),
            ([0.1, 0.5, 0.2, 0.6], (f64::INFINITY, 0.0)),
            ([0.1, 0.5, 0.2, 0.6], (0.0, -1.0)),
        ] {
            assert_eq!(round(&on, &place(at, off), &pixels(&on, 1.0)), None, "{at:?} {off:?}");
        }
    }
}
