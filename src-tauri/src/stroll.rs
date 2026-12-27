//! The desktop mascot moves about: a few steps to the side, or, where the user
//! lets it have the whole screen, a flight to another spot and back.
//!
//! The page decides when (`src/buddy/main.ts`: only while it is idle, awake and
//! left alone), says how it would like to go (at a walk, at a run, in hops, on
//! tiptoe: `GAITS`) and draws the steps; where to is decided here, because the
//! window's place belongs to Rust. A stroll never becomes the mascot's place:
//! that is where the user left it (`buddy_pos`), and it goes back there. A hand
//! on the mascot ends it at once.
//!
//! It never stands on the island or on Nobi's settings, whose buttons a click there would miss: it makes
//! room when one of them comes to where it stands, and goes home when that is free again. Only where the user
//! has put it on the open settings it stays.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use crate::buddy::{self, Pair};
use crate::desk::Rect;
use crate::{later::Later, perch, stand};

/// How far the mascot may go (`buddy_roam`), least first.
pub const ROAM: [&str; 3] = ["still", "near", "far"];

/// A step a frame; on foot, where a step is two or three pixels, every other frame does.
const STEP: Duration = Duration::from_millis(16);
const ON_FOOT: Duration = Duration::from_millis(33);
/// Steps on foot: this many widths of the mascot a second.
const WALK: f64 = 0.62;
/// How the page may ask it to go on foot, and how many times as fast as at a walk that is. The page draws the steps
/// that fit (`WAYS` in src/baykus/owl.ts has the same numbers: a foot on the ground must not slide).
pub const GAITS: [(&str, f64); 4] = [("walk", 1.0), ("run", 1.7), ("hop", 1.15), ("sneak", 0.55)];
/// A run shorter than this many widths is no run, and on tiptoe it goes no further than that many.
const RUN_FROM: f64 = 0.9;
const SNEAK_TO: f64 = 1.4;
/// What the page asks when it goes nowhere, and only wants to hear whether this is a moment for it: to duck under the
/// edge of its window and look out again, or to wake from a nap that nothing has ended.
const PEEK: &str = "peek";
const WAKE: &str = "wake";
/// In the air: this many a second, and never longer than so many seconds.
const FLY: f64 = 3.2;
const FLIGHT: (f64, f64) = (1.1, 3.4);

/// The stroll that is on: raising it ends any other.
static TURN: AtomicU64 = AtomicU64::new(0);
/// One is on its way.
static ON: AtomicBool = AtomicBool::new(false);

/// A click is meant for the island: the mascot is out of its way in so many milliseconds.
const HOP_MS: u64 = 260;
/// It stands aside for the island.
static ASIDE: AtomicBool = AtomicBool::new(false);
/// The island has folded: once it stays so for a moment, the mascot goes home.
static BACK: Later = Later::new("mascot-back", Duration::from_millis(1400), look);
/// The mascot has been put somewhere, where the island may be.
static PUT: Later = Later::new("mascot-put", Duration::from_millis(350), look);
/// The settings window has come, gone or moved: once it rests, the mascot looks where it should stand.
static SETTINGS: Later = Later::new("mascot-settings", Duration::from_millis(300), look_round);
/// The user has put it onto the settings window: there it may stand for as long as that is there.
static ON_PURPOSE: AtomicBool = AtomicBool::new(false);

/// What the page draws meanwhile.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Stroll {
    /// Which way: -1 left, 1 right.
    pub side: i32,
    pub ms: u64,
    /// Wings instead of feet.
    pub flies: bool,
    /// On foot: how many times as fast as at a walk it goes (`GAITS`); 0: it stays where it is.
    pub pace: f64,
}

/// Whether it is on its way somewhere.
pub fn is_on() -> bool {
    ON.load(Ordering::SeqCst)
}

/// Ends the stroll where the mascot is.
pub fn end() {
    TURN.fetch_add(1, Ordering::SeqCst);
    ON.store(false, Ordering::SeqCst);
}

/// Where a stroll goes, in the unit places are saved in.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Way {
    from: (f64, f64),
    to: (f64, f64),
    ms: u64,
    flies: bool,
    /// The window it is going to sit on.
    on: Option<u64>,
    /// On foot: how many times as fast as at a walk.
    pace: f64,
}

/// How many times as fast as at a walk the page would like it to go; a word nobody knows is a walk.
fn pace_of(how: Option<&str>) -> f64 {
    GAITS.iter().find(|(name, _)| Some(*name) == how).map_or(1.0, |(_, pace)| *pace)
}

/// A place on a window, the top-left of its own there, and which window that is.
type Seat = (Pair, u64);

/// Where to: on foot within reach of `home`, along the line it stands on; or,
/// when it may go `far`, now and then through the air to the foot of the screen
/// or onto a window (`seats`: a place on each, and which one it is), and back
/// home. `chance` are two numbers in 0..1. None when there is no room.
/// `size`: as wide as its window, and as tall as it stands in it. Whether it may
/// go far, and how many times as fast as at a walk it would like to go on foot.
fn way(
    at: Pair,
    home: Pair,
    size: Pair,
    room: Rect,
    seats: &[Seat],
    (far, pace): (bool, f64),
    chance: Pair,
) -> Option<Way> {
    let (w, tall) = size;
    let (left, right) = (room.0, room.0 + room.2 - w);
    if right <= left {
        return None;
    }
    let floor = room.1 + room.3 - tall;
    let away = (at.0 - home.0).hypot(at.1 - home.1);
    if far && chance.0 < 0.45 {
        // Home from wherever it is, or off to somewhere along the bottom, and every other time to a window.
        let (window, chance) =
            if seats.is_empty() { (false, chance.1) } else { (chance.1 < 0.5, 2.0 * chance.1 % 1.0) };
        let (to, on) = if away > 1.5 * w {
            (home, None)
        } else if window {
            let (to, on) = seats[(chance * seats.len() as f64) as usize % seats.len()];
            (to, Some(on))
        } else {
            ((left + chance * (right - left), floor), None)
        };
        let to = (to.0.clamp(left, right), to.1);
        let distance = (to.0 - at.0).hypot(to.1 - at.1);
        if distance >= 1.2 * w {
            let seconds = (distance / (FLY * w)).clamp(FLIGHT.0, FLIGHT.1);
            return Some(Way { from: at, to, ms: (seconds * 1000.0) as u64, flies: true, on, pace: 1.0 });
        }
    }
    // Round where it lives; while it is away on the floor of a wide screen, round where it is.
    let middle = if far && away > 1.5 * w { at.0 } else { home.0 };
    let reach = if far { 2.6 } else { 1.3 } * w;
    let (low, high) = ((middle - reach).max(left), (middle + reach).min(right));
    // The side with more room, more often than not: it does not pace at a wall.
    let (to_low, to_high) = ((at.0 - low).max(0.0), (high - at.0).max(0.0));
    let goes_left = chance.0 < to_low / (to_low + to_high).max(1.0);
    let span = if goes_left { to_low } else { to_high };
    let distance = span * (0.45 + 0.55 * chance.1);
    // On tiptoe it takes its time: not all the way.
    let distance = if pace < 1.0 { distance.min(SNEAK_TO * w) } else { distance };
    if distance < 0.35 * w {
        return None;
    }
    // A few steps are walked, however much it would like to run.
    let pace = if distance < RUN_FROM * w { pace.min(1.0) } else { pace };
    let to = (at.0 + if goes_left { -distance } else { distance }, at.1);
    Some(Way { from: at, to, ms: (distance / (WALK * pace * w) * 1000.0) as u64, flies: false, on: None, pace })
}

/// The part of `room` to walk in while Nobi's own `window` is there: beside it, where the
/// window reaches down to the mascot. It would be in the way of its buttons.
fn beside(room: Rect, window: Option<Rect>, at: (f64, f64), size: (f64, f64)) -> Rect {
    let Some((x, _, w, _)) = window.filter(|w| w.1 < at.1 + size.1 && w.1 + w.3 > at.1) else { return room };
    let (left, right) = ((room.0, x), (x + w, room.0 + room.2));
    let middle = at.0 + size.0 / 2.0;
    let (from, to) = if middle < x + w / 2.0 { left } else { right };
    (from, room.1, (to - from).max(0.0), room.3)
}

/// Where it is `t` (0..1) of the way: feet keep a pace, wings take a curve.
fn along(way: &Way, t: f64) -> (f64, f64) {
    let t = t.clamp(0.0, 1.0);
    let u = if way.flies { t * t * (3.0 - 2.0 * t) } else { ease_ends(t) };
    let (dx, dy) = (way.to.0 - way.from.0, way.to.1 - way.from.1);
    let up = if way.flies { 0.22 * dx.hypot(dy) * (std::f64::consts::PI * u).sin() } else { 0.0 };
    (way.from.0 + dx * u, way.from.1 + dy * u - up)
}

/// A steady pace that starts and stops softly.
fn ease_ends(t: f64) -> f64 {
    const SOFT: f64 = 0.12;
    let whole = 1.0 - SOFT;
    if t < SOFT {
        t * t / (2.0 * SOFT * whole)
    } else if t > 1.0 - SOFT {
        1.0 - (1.0 - t) * (1.0 - t) / (2.0 * SOFT * whole)
    } else {
        (t - SOFT / 2.0) / whole
    }
}

/// Two numbers in 0..1 that differ from one stroll to the next.
fn dice() -> (f64, f64) {
    let mut bytes = [0u8; 8];
    if getrandom::fill(&mut bytes).is_err() {
        return (0.5, 0.5);
    }
    let n = |i: usize| {
        f64::from(u32::from_le_bytes([bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]])) / 4_294_967_296.0
    };
    (n(0), n(4))
}

/// Year, month, day.
type Date = (u32, u32, u32);

/// Where it had gone by itself and was carried away from, with the day that was: it leaves those
/// places alone until tomorrow. Kept in memory only.
static SHOOED: Mutex<Vec<(Date, Pair)>> = Mutex::new(Vec::new());

fn today() -> Date {
    let t = crate::sys::local_time();
    (t.year, t.month, t.day)
}

/// Whether a mascot of `size` at `a` stands as good as at `b`.
fn same_place(a: (f64, f64), b: (f64, f64), size: (f64, f64)) -> bool {
    (a.0 - b.0).abs() < 0.6 * size.0 && (a.1 - b.1).abs() < 0.6 * size.1
}

/// The user has carried it from `was` to `to`. From somewhere it had strolled to, that says: not here.
/// `put`: they had put it there, too, on a window.
pub fn carried_off(app: &AppHandle, was: Pair, to: Pair, size: Pair, put: bool) {
    ON_PURPOSE.store(false, Ordering::SeqCst);
    let strolled = !put && buddy::home(app, &crate::current(app)).is_some_and(|home| !same_place(was, home, size));
    let mut all = SHOOED.lock().unwrap_or_else(PoisonError::into_inner);
    // Where they put it themselves it may be.
    all.retain(|(day, at)| *day == today() && !same_place(*at, to, size));
    if strolled && !same_place(was, to, size) {
        all.push((today(), was));
    }
}

fn is_shooed(at: (f64, f64), size: (f64, f64)) -> bool {
    let all = SHOOED.lock().unwrap_or_else(PoisonError::into_inner);
    all.iter().any(|(day, place)| *day == today() && same_place(*place, at, size))
}

/// The mascot feels like moving, and `how` (`GAITS`; without: at a walk). Answers with what to draw, or nothing when
/// it is to stay (switched off, hidden, no room, somebody types). To `PEEK` or to `WAKE` it goes nowhere: the answer
/// only says that nothing speaks against it.
#[tauri::command]
pub fn buddy_stroll(app: AppHandle, how: Option<String>) -> Option<Stroll> {
    let s = crate::current(&app);
    // A film, a presentation, a call or a quiet hour: nothing hops about in it.
    // Behind the edge it stays where it hides.
    let stays = !s.buddy_edge.is_empty() || crate::talk::is_open() || crate::menu::is_open();
    if stays || crate::quiet::reason_at_once(&s).is_some() {
        return None;
    }
    let far = match s.buddy_roam.as_str() {
        "near" => false,
        "far" => true,
        _ => return None,
    };
    let win = buddy::window(&app).filter(|w| s.buddy && w.is_visible().unwrap_or(false))?;
    let ((at, size), (foot, body)) = (stand::mascot()?, stand::body()?);
    let home = buddy::home(&app, &s).unwrap_or(at);
    let room = beside(stand::room(&app, foot)?, settings(&app), at, size);
    let room = beside(room, island(&app), at, size);
    if mouse(&app).is_some_and(crate::hands::type_now) {
        return None;
    }
    if let Some(what) = how.as_deref().filter(|how| [PEEK, WAKE].contains(how)) {
        // On a window it would duck down into that.
        let may = what == WAKE || !perch::is_seated();
        return may.then_some(Stroll { side: 0, ms: 0, flies: false, pace: 0.0 });
    }
    if perch::is_seated() {
        // Where a hand has put it, it stays; from a visit of its own it goes home.
        if !perch::visits() {
            return None;
        }
        perch::rise();
        return fly(&app, at, home, size.0, false);
    }
    let seats = if far { seats(&app, size) } else { Vec::new() };
    let tall = (size.0, body.tall);
    let pace = pace_of(how.as_deref());
    let go = |_| way(at, home, tall, room, &seats, (far, pace), dice()).filter(|way| !is_shooed(way.to, size));
    let way = (0..6).find_map(go)?;
    stand::fit(&app);
    carry(win, way, move |there| {
        if let (true, Some(on), Some((foot, _))) = (there, way.on, stand::body()) {
            perch::sit(&app, on, foot, true);
        }
    })
}

/// A place to sit on each of the windows there are, but not in front of Nobi's own.
fn seats(app: &AppHandle, size: Pair) -> Vec<Seat> {
    let Some((foot, body)) = stand::body() else { return Vec::new() };
    let ours = [settings(app), island(app)];
    let is_free = |at: &Pair| !ours.into_iter().flatten().any(|window| meet(window, (at.0, at.1, size.0, size.1)));
    let place = |edge: &crate::ledge::Ledge| {
        // With both feet on it.
        let (from, to) = (edge.x0 + 0.5 * body.wide, edge.x1 - 0.5 * body.wide);
        let at = stand::over((from + dice().0 * (to - from).max(0.0), edge.y))?;
        Some((at, edge.on?))
    };
    let edges = perch::ledges(app, foot, body);
    edges.iter().filter_map(place).filter(|(at, _)| is_free(at)).collect()
}

fn meet(a: Rect, b: Rect) -> bool {
    a.0 < b.0 + b.2 && b.0 < a.0 + a.2 && a.1 < b.1 + b.3 && b.1 < a.1 + a.3
}

/// The free place nearest to `home` while Nobi's own windows (`ours`) are there: beside one of them, on top of it or
/// below. Behind an edge of the screen (`peeks`) it only goes up or down along that. Where they leave no room it goes
/// as far out of their way as the screen does; None when that is no better.
fn aside(ours: &[Rect], home: Pair, size: Pair, room: Rect, peeks: bool) -> Option<Pair> {
    const GAP: f64 = 0.06;
    let gap = GAP * size.0;
    let round = |&(x, y, w, h): &Rect| {
        [(home.0, y - size.1), (home.0, y + h + gap), (x - size.0 - gap, home.1), (x + w + gap, home.1)]
            .into_iter()
            .take(if peeks { 2 } else { 4 })
    };
    let fits = |at: &Pair| {
        let across = peeks || (at.0 >= room.0 && at.0 + size.0 <= room.0 + room.2);
        across && at.1 >= room.1 && at.1 + size.1 <= room.1 + room.3 && !in_the_way(ours, *at, size)
    };
    let far = |at: &Pair| (at.0 - home.0).hypot(at.1 - home.1);
    let free = ours.iter().flat_map(round).filter(fits).min_by(|a, b| far(a).total_cmp(&far(b)));
    if free.is_some() || peeks {
        return free;
    }
    let within = |at: Pair| {
        let x = at.0.min(room.0 + room.2 - size.0).max(room.0);
        (x, at.1.min(room.1 + room.3 - size.1).max(room.1))
    };
    let covers = |at: &Pair| ours.iter().map(|window| shared(*window, (at.0, at.1, size.0, size.1))).sum::<f64>();
    // A little more or less of it under its feet is not worth the way across the screen.
    let much = |at: &Pair| (covers(at) / (0.15 * size.0 * size.1)).floor();
    let least = |a: &Pair, b: &Pair| much(a).total_cmp(&much(b)).then(far(a).total_cmp(&far(b)));
    let to = ours.iter().flat_map(round).map(within).min_by(least)?;
    (covers(&to) < 0.5 * covers(&home)).then_some(to)
}

/// How much of `a` lies under `b`.
fn shared(a: Rect, b: Rect) -> f64 {
    let along = |a: f64, w: f64, b: f64, v: f64| ((a + w).min(b + v) - a.max(b)).max(0.0);
    along(a.0, a.2, b.0, b.2) * along(a.1, a.3, b.1, b.3)
}

/// Whether a mascot of `size` at `at` stands on one of them. On top of it, its toes may hang over the edge.
fn in_the_way(ours: &[Rect], at: Pair, size: Pair) -> bool {
    ours.iter().any(|window| meet(*window, (at.0, at.1, size.0, size.1 - 2.0)))
}

/// Where the island is on the screen while it shows, in the unit places are kept in.
pub fn island(app: &AppHandle) -> Option<Rect> {
    let shape = app.state::<crate::Shared>().gate.shown()?;
    let win = crate::island::window(app)?;
    let (at, scale) = (win.outer_position().ok()?, win.scale_factor().unwrap_or(1.0));
    let points = if buddy::IN_POINTS { scale } else { 1.0 };
    let k = scale / points * crate::zoom::island();
    let (x, y) = (f64::from(at.x) / points, f64::from(at.y) / points);
    Some((x + shape.x * k, y + shape.y * k, shape.w * k, shape.h * k))
}

/// The island shows somewhere else, or not any more.
pub fn make_room(app: &AppHandle) {
    let island = island(app);
    if island.is_some_and(|island| crate::point::makes_room(app, island)) {
        return;
    }
    let Some((at, size)) = stand::mascot().filter(|_| crate::presence::is_out()) else { return };
    if island.is_some_and(|island| meet(island, (at.0, at.1, size.0, size.1))) {
        look(app);
    } else if ASIDE.load(Ordering::SeqCst) {
        BACK.poke(app);
    }
}

/// The mascot was put where it lives: that may be under the island just now.
pub fn was_put(app: &AppHandle) {
    PUT.poke(app);
}

/// The settings window has come, gone or moved.
pub fn settings_moved(app: &AppHandle) {
    SETTINGS.poke(app);
}

fn look_round(app: &AppHandle) {
    /// Where the window was at the last look.
    static WAS: Mutex<Option<Rect>> = Mutex::new(None);
    let window = settings(app);
    let was = std::mem::replace(&mut *WAS.lock().unwrap_or_else(PoisonError::into_inner), window);
    if window != was && window.is_some_and(|window| crate::point::makes_room(app, window)) {
        return;
    }
    // It has only lost the keyboard, or got it: whoever is out to show the user something goes on with that.
    if window == was && crate::point::is_away() {
        return;
    }
    if !window.zip(stand::mascot()).is_some_and(|(window, (at, size))| in_the_way(&[window], at, size)) {
        ON_PURPOSE.store(false, Ordering::SeqCst);
    }
    look(app);
}

/// A hand has set it down at `at`: onto the settings window on purpose, if that is there.
pub fn set_down(app: &AppHandle, at: Pair, size: Pair) {
    let there = settings(app).is_some_and(|window| in_the_way(&[window], at, size));
    ON_PURPOSE.store(there, Ordering::SeqCst);
}

/// Has it look where it should stand, if that is not where it is; the page knows whether a hand is on it.
fn look(app: &AppHandle) {
    if crate::presence::is_out() && stands_aside(app).is_some() {
        let _ = app.emit_to(buddy::LABEL, "buddy-do", "aside");
    }
}

/// Why it goes somewhere for the sake of Nobi's own windows.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Why {
    /// It is in the way: at once.
    InTheWay,
    /// They need less room now: closer to home, at leisure.
    Closer,
    /// Its place is free again.
    Home,
}

/// Where it goes for the sake of the island and the settings; None when it is well where it is. Its home is for that
/// where it belongs: on its window, if it has one.
fn stands_aside(app: &AppHandle) -> Option<(Pair, Why)> {
    let s = crate::current(app);
    let ((at, size), (_, body)) = (stand::mascot()?, stand::body()?);
    let home = perch::place(app).or_else(|| buddy::home(app, &s))?;
    let settings = settings(app).filter(|_| !ON_PURPOSE.load(Ordering::SeqCst));
    // The room beside its body belongs to its window, which has to keep off the island's buttons altogether.
    let beside = (size.0 - body.wide) / 2.0;
    let island = island(app).map(|(x, y, w, h)| (x - beside, y, w + 2.0 * beside, h));
    let ours: Vec<Rect> = [island, settings].into_iter().flatten().collect();
    let middle = (home.0 + size.0 / 2.0, home.1 + size.1 / 2.0);
    let holds = |a: &buddy::Area| middle.0 >= a.x && middle.0 < a.x + a.w && middle.1 >= a.y && middle.1 < a.y + a.h;
    let room = buddy::displays(app).into_iter().find(|d| holds(&d.whole))?.work;
    let room = (room.x, room.y, room.w, room.h);
    let is_aside = ASIDE.load(Ordering::SeqCst);
    let of = |window: Pair| (window.0 + beside, window.1);
    let peeks = !s.buddy_edge.is_empty();
    let (to, why) = makes_room(&ours, of(at), of(home), (body.wide, body.tall), room, peeks, is_aside)?;
    Some(if why == Why::Home { (home, why) } else { ((to.0 - beside, to.1), why) })
}

/// The same for a body of `size` whose upper left corner is at `at`. `is_aside`: it stands aside already.
fn makes_room(
    ours: &[Rect],
    at: Pair,
    home: Pair,
    size: Pair,
    room: Rect,
    peeks: bool,
    is_aside: bool,
) -> Option<(Pair, Why)> {
    let is_in_the_way = in_the_way(ours, at, size);
    if !in_the_way(ours, home, size) {
        return (is_aside || is_in_the_way).then_some((home, Why::Home));
    }
    let to = aside(ours, home, size, room, peeks)?;
    let far = (to.0 - at.0).hypot(to.1 - at.1);
    if is_in_the_way {
        // It may be as far out of the way as it can be.
        return (far > 2.0).then_some((to, Why::InTheWay));
    }
    (far > 0.3 * size.0 && is_aside).then_some((to, Why::Closer))
}

/// Out of the way of Nobi's own windows, or home again; answers with what to draw. `still`: without a flight.
pub fn step_aside(app: &AppHandle, still: bool) -> Option<Stroll> {
    let (to, why) = stands_aside(app)?;
    ASIDE.store(why != Why::Home, Ordering::SeqCst);
    let s = crate::current(app);
    match why {
        Why::Home => back(app, still),
        // Along the edge it hides behind it is there at once.
        _ if !s.buddy_edge.is_empty() => {
            end();
            stand::put(app, to, s.buddy_size, &s.buddy_edge);
            None
        }
        Why::InTheWay => errand(app, to, Some(HOP_MS), still, |_| {}),
        Why::Closer => errand(app, to, None, still, |_| {}),
    }
}

/// On an errand through the air to `to`, the top-left of a window that fits it (`stand::over` makes that of a place for
/// its feet). It doesn't live there, and a seat it has on a window is kept for it. `ms`: how long it may take; none: as
/// long as it likes. `then` hears whether it got there: a hand, the bubble or another way can cut it short. Answers with
/// what the page has to draw; none: it is there at once.
pub fn errand(
    app: &AppHandle,
    to: Pair,
    ms: Option<u64>,
    still: bool,
    then: impl FnOnce(bool) + Send + 'static,
) -> Option<Stroll> {
    let (at, size) = stand::mascot()?;
    let win = buddy::window(app)?;
    perch::leaves();
    let distance = (to.0 - at.0).hypot(to.1 - at.1);
    if let Some(way) = on_foot(at, to, size.0).filter(|_| !still) {
        stand::fit(app);
        return carry(win, way, then);
    }
    if still || distance < 0.5 * size.0 {
        end();
        stand::put(app, to, crate::current(app).buddy_size, "");
        then(true);
        return None;
    }
    stand::fit(app);
    let ms = ms.unwrap_or_else(|| in_the_air(distance, size.0));
    carry(win, Way { from: at, to, ms, flies: true, on: None, pace: 1.0 }, then)
}

/// And back from it: to its window, if it has one, or to where it lives.
pub fn back(app: &AppHandle, still: bool) -> Option<Stroll> {
    let (at, size) = stand::mascot()?;
    let to = perch::place(app).or_else(|| buddy::home(app, &crate::current(app)))?;
    perch::leaves();
    let Some((way, win)) = on_foot(at, to, size.0).filter(|_| !still).zip(buddy::window(app)) else {
        return fly(app, at, to, size.0, still);
    };
    let handle = app.clone();
    stand::fit(app);
    carry(win, way, move |there| {
        if there {
            buddy::go_home(&handle);
        }
    })
}

/// A few steps along the floor, where that is all there is to go; for one as `wide` as its window.
fn on_foot(at: Pair, to: Pair, wide: f64) -> Option<Way> {
    let distance = (to.0 - at.0).abs();
    let is_near = (0.05 * wide..0.5 * wide).contains(&distance) && (to.1 - at.1).abs() < 2.0;
    let ms = (distance / (WALK * wide) * 1000.0) as u64;
    is_near.then_some(Way { from: at, to, ms, flies: false, on: None, pace: 1.0 })
}

/// How long it flies over `distance`, `wide` as it is.
fn in_the_air(distance: f64, wide: f64) -> u64 {
    ((distance / (FLY * wide)).clamp(0.5, FLIGHT.1) * 1000.0) as u64
}

/// Where the settings window is while it is open, in the unit places are kept in.
fn settings(app: &AppHandle) -> Option<Rect> {
    let win = crate::settings_window(app)?;
    if !win.is_visible().unwrap_or(false) || win.is_minimized().unwrap_or(false) {
        return None;
    }
    let (at, size) = (win.outer_position().ok()?, win.outer_size().ok()?);
    let k = if buddy::IN_POINTS { win.scale_factor().unwrap_or(1.0) } else { 1.0 };
    Some((f64::from(at.x) / k, f64::from(at.y) / k, f64::from(size.width) / k, f64::from(size.height) / k))
}

/// Carries the window along `way`, whose places are the top-left of one that fits it, for as long as `length`
/// and a step every `step`, until it is there or another turn begins. `then` hears how much of the way it came.
/// False when it doesn't even set out.
fn travel(
    win: WebviewWindow,
    (length, step): (Duration, Duration),
    way: impl Fn(f64) -> Option<Pair> + Send + 'static,
    then: impl FnOnce(f64) + Send + 'static,
) -> bool {
    let turn = TURN.fetch_add(1, Ordering::SeqCst) + 1;
    ON.store(true, Ordering::SeqCst);
    let started = std::thread::Builder::new().name("mascot-stroll".into()).spawn(move || {
        let (from, mut t) = (Instant::now(), 0.0);
        while t < 1.0 {
            // A step ahead: it sets out at once.
            t = ((from.elapsed() + step).as_secs_f64() / length.as_secs_f64().max(0.001)).min(1.0);
            if TURN.load(Ordering::SeqCst) != turn {
                return then(t.min(0.999));
            }
            if let Some(corner) = way(t) {
                stand::step(&win, corner);
            }
            if t < 1.0 {
                std::thread::sleep(step);
            }
        }
        // Another turn may have begun meanwhile: then it is that one's to end.
        if TURN.load(Ordering::SeqCst) == turn {
            ON.store(false, Ordering::SeqCst);
            then(1.0);
        }
    });
    if started.is_err() {
        end();
    }
    started.is_ok()
}

/// Carries it along `way`, and says whether it got there. Answers with what to draw.
fn carry(win: WebviewWindow, way: Way, then: impl FnOnce(bool) + Send + 'static) -> Option<Stroll> {
    let step = if way.flies { STEP } else { ON_FOOT };
    let pace = (Duration::from_millis(way.ms), step);
    let sets_out = travel(win, pace, move |t| Some(along(&way, t)), move |t| then(t >= 1.0));
    let side = if way.to.0 < way.from.0 { -1 } else { 1 };
    sets_out.then_some(Stroll { side, ms: way.ms, flies: way.flies, pace: way.pace })
}

/// Carries it from one to the next of the places where its `feet` are, all of them in `length`. `then` hears where
/// they were when somebody cut that short; none: it is there.
pub fn through(
    win: WebviewWindow,
    feet: Vec<Pair>,
    length: Duration,
    then: impl FnOnce(Option<Pair>) + Send + 'static,
) {
    let feet = std::sync::Arc::new(feet);
    let ways = feet.clone();
    let way = move |t| between(&ways, t).and_then(stand::over);
    travel(win, (length, STEP), way, move |t| then(if t < 1.0 { between(&feet, t) } else { None }));
}

/// `t` (0..1) of the way from the first of `places` to the last, all of them the same time apart.
fn between(places: &[Pair], t: f64) -> Option<Pair> {
    let last = places.len().checked_sub(1)?;
    let along = t.clamp(0.0, 1.0) * last as f64;
    let (a, b) = (places[along as usize], places[(along as usize + 1).min(last)]);
    let part = along.fract();
    Some((a.0 + (b.0 - a.0) * part, a.1 + (b.1 - a.1) * part))
}

/// Off to one place through the air: behind the edge, or home. At once when
/// nothing is to move by itself (`still`), or it is as good as there.
pub fn fly(app: &AppHandle, at: (f64, f64), to: (f64, f64), wide: f64, still: bool) -> Option<Stroll> {
    let distance = (to.0 - at.0).hypot(to.1 - at.1);
    if still || distance < 0.5 * wide {
        buddy::go_home(app);
        return None;
    }
    let win = buddy::window(app)?;
    stand::fit(app);
    let handle = app.clone();
    carry(win, Way { from: at, to, ms: in_the_air(distance, wide), flies: true, on: None, pace: 1.0 }, move |there| {
        if there {
            buddy::go_home(&handle);
        }
    })
}

/// Beside the pointer, with its face about as high, on the side it comes from; none when it is there as it is.
fn beside_the_pointer(mouse: Pair, at: Pair, size: Pair, room: Rect, island: Option<Rect>) -> Option<Pair> {
    /// So much air between them, in its own widths.
    const GAP: f64 = 0.3;
    let (w, h) = size;
    let y = (mouse.1 - FACE * h).min(room.1 + room.3 - h).max(room.1);
    let (left, right) = ((mouse.0 - (1.0 + GAP) * w, y), (mouse.0 + GAP * w, y));
    let sides = if at.0 + w / 2.0 < mouse.0 { [left, right] } else { [right, left] };
    let fits = |to: &Pair| {
        let hidden = island.is_some_and(|island| meet(island, (to.0, to.1, w, h)));
        to.0 >= room.0 && to.0 + w <= room.0 + room.2 && !hidden
    };
    let to = sides.into_iter().find(fits)?;
    ((to.0 - at.0).hypot(to.1 - at.1) >= 0.5 * w).then_some(to)
}

/// "Come here": the place beside the pointer, on whichever display that is.
pub fn to_the_pointer(app: &AppHandle) -> Option<Pair> {
    let (mouse, (at, _)) = (mouse(app)?, stand::mascot()?);
    let holds = |a: &buddy::Area| mouse.0 >= a.x && mouse.0 < a.x + a.w && mouse.1 >= a.y && mouse.1 < a.y + a.h;
    let display = buddy::displays(app).into_iter().find(|display| holds(&display.whole))?;
    let k = if buddy::IN_POINTS { 1.0 } else { display.whole.scale };
    let (w, h) = buddy::size_for(crate::current(app).buddy_size);
    let room = display.work;
    beside_the_pointer(mouse, at, (w * k, h * k), (room.x, room.y, room.w, room.h), island(app))
}

/// A hand is on the mascot, or it has something better to do.
#[tauri::command]
pub fn buddy_halt() {
    end();
}

/// Where the mouse is, in the unit places are saved in.
pub fn mouse(app: &AppHandle) -> Option<(f64, f64)> {
    let mouse = app.cursor_position().ok()?;
    // macOS: tao makes these pixels from points with the main display's scale.
    let k = if buddy::IN_POINTS { app.primary_monitor().ok().flatten().map_or(1.0, |m| m.scale_factor()) } else { 1.0 };
    Some((mouse.x / k, mouse.y / k))
}

/// Where the mouse is from the mascot's face, in its own widths: right and up
/// are positive. Whether somebody types (`hands.rs`), and whether its user wants quiet (`is_quiet`).
/// Asked a few times a second while it is awake, so that its eyes can follow and it knows when to be
/// still; nothing is kept. None where the system does not say.
#[tauri::command]
pub fn buddy_cursor(app: AppHandle) -> Option<(f64, f64, bool, bool)> {
    let (at, size) = stand::mascot()?;
    let mouse = mouse(&app)?;
    let (x, y) = face_to(mouse, at, size)?;
    Some((x, y, crate::hands::type_now(mouse), is_quiet(&app)))
}

/// A quiet hour, not to disturb, or a call as it was found last: what costs nothing to know. It keeps to
/// what it does in its place then. (A film is looked for when it wants to go somewhere: `buddy_stroll`.)
fn is_quiet(app: &AppHandle) -> bool {
    let shared = app.state::<crate::Shared>();
    let s = shared.settings.lock().unwrap_or_else(PoisonError::into_inner);
    crate::quiet::asked_for(&s).is_some() || (s.quiet_call && crate::call::was_on())
}

/// So far down in its window its face is, in that one's heights.
const FACE: f64 = 0.52;

pub fn face_to(mouse: (f64, f64), at: (f64, f64), size: (f64, f64)) -> Option<(f64, f64)> {
    if size.0 < 1.0 || !(mouse.0.is_finite() && mouse.1.is_finite()) {
        return None;
    }
    let face = (at.0 + size.0 / 2.0, at.1 + size.1 * FACE);
    Some(((mouse.0 - face.0) / size.0, (face.1 - mouse.1) / size.0))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SIZE: (f64, f64) = (124.0, 156.0);
    const ROOM: Rect = (0.0, 0.0, 1920.0, 1040.0);
    const SEATS: [Seat; 2] = [((500.0, 200.0), 7), ((1300.0, 420.0), 8)];

    /// Every pair of chances on a grid.
    fn grid() -> impl Iterator<Item = (f64, f64)> {
        (0..20).flat_map(|a| (0..20).map(move |b| (f64::from(a) / 20.0, f64::from(b) / 20.0)))
    }

    #[test]
    fn it_never_leaves_the_screen() {
        for home in [(0.0, 0.0), (1796.0, 884.0), (900.0, 400.0), (1700.0, 20.0)] {
            for far in [false, true] {
                let mut at = home;
                for chance in grid() {
                    let Some(w) = way(at, home, SIZE, ROOM, &SEATS, (far, 1.0), chance) else { continue };
                    assert!(w.to.0 >= 0.0 && w.to.0 <= 1920.0 - 124.0, "{w:?}");
                    assert!(w.to.1 >= 0.0 && w.to.1 <= 1040.0 - 156.0, "{w:?}");
                    assert!(w.ms >= 300 && w.ms < 12_000, "{w:?}");
                    at = w.to;
                }
            }
        }
    }

    #[test]
    fn near_stays_near_and_on_its_line() {
        let home = (900.0, 500.0);
        let mut at = home;
        for chance in grid() {
            let Some(w) = way(at, home, SIZE, ROOM, &SEATS, (false, 1.0), chance) else { continue };
            assert!(!w.flies);
            assert_eq!(w.to.1, home.1);
            assert!((w.to.0 - home.0).abs() <= 1.3 * SIZE.0 + 0.5, "{w:?}");
            at = w.to;
        }
    }

    #[test]
    fn at_a_wall_it_turns_round() {
        for chance in grid() {
            if let Some(w) = way((0.0, 500.0), (0.0, 500.0), SIZE, ROOM, &[], (false, 1.0), chance) {
                assert!(w.to.0 > 0.0);
            }
        }
    }

    #[test]
    fn what_flies_away_comes_home() {
        let home = (1700.0, 20.0);
        let away = way(home, home, SIZE, ROOM, &[], (true, 1.0), (0.1, 0.2)).expect("it goes");
        assert!(away.flies && away.to.1 == 1040.0 - 156.0, "{away:?}");
        let back = way(away.to, home, SIZE, ROOM, &SEATS, (true, 1.0), (0.1, 0.4)).expect("it comes back");
        assert!(back.flies && back.to == home, "{back:?}");
    }

    #[test]
    fn some_flights_end_on_a_window_and_the_next_one_goes_home() {
        let home = (1700.0, 884.0);
        let flights =
            || grid().filter_map(|chance| way(home, home, SIZE, ROOM, &SEATS, (true, 1.0), chance)).filter(|w| w.flies);
        let on = |id: Option<u64>| flights().filter(|w| w.on == id).count();
        assert!(on(Some(7)) > 20 && on(Some(8)) > 20 && on(None) > 60, "{} {} {}", on(Some(7)), on(Some(8)), on(None));
        for w in flights() {
            let place = SEATS.iter().find(|seat| Some(seat.1) == w.on).map_or(w.to, |seat| seat.0);
            assert_eq!(w.to, place, "right on it");
            assert!(w.on.is_some() || w.to.1 == 1040.0 - 156.0, "or along the bottom: {w:?}");
        }
        assert!(grid().all(|chance| {
            let way = way(SEATS[0].0, home, SIZE, ROOM, &SEATS, (true, 1.0), chance);
            way.is_none_or(|w| w.on.is_none() && (!w.flies || w.to == home))
        }));
    }

    #[test]
    fn it_keeps_out_of_nobis_own_window() {
        let room = (0.0, 0.0, 1440.0, 860.0);
        let window = Some((220.0, 40.0, 1000.0, 740.0));
        let right = beside(room, window, (1260.0, 700.0), SIZE);
        assert_eq!(right, (1220.0, 0.0, 220.0, 860.0));
        for chance in grid() {
            let Some(w) = way((1260.0, 700.0), (1260.0, 700.0), SIZE, right, &[], (true, 1.0), chance) else {
                continue;
            };
            assert!(w.to.0 >= 1220.0, "{w:?}");
        }
        assert_eq!(beside(room, window, (20.0, 700.0), SIZE), (0.0, 0.0, 220.0, 860.0));
        // The window ends above it, or there is none.
        assert_eq!(beside(room, Some((220.0, 0.0, 1000.0, 600.0)), (600.0, 700.0), SIZE), room);
        assert_eq!(beside(room, None, (600.0, 700.0), SIZE), room);
    }

    #[test]
    fn it_never_stands_on_the_island() {
        let (room, size) = ((0.0, 0.0, 1180.0, 900.0), (124.0, 156.0));
        let home = (1028.0, 716.0);
        let clear = |island: Rect, peeks| aside(&[island], home, size, room, peeks);
        // Open at the bottom right: above it, which is nearer than the other side of it.
        let open = (520.0, 560.0, 640.0, 340.0);
        let to = clear(open, false).unwrap();
        assert_eq!(to.0, home.0);
        assert!(!meet(open, (to.0, to.1, size.0, size.1)) && to.1 > 380.0, "{to:?}");
        // The pill there: it stands on top of it.
        let pill = (860.0, 866.0, 300.0, 34.0);
        assert_eq!(clear(pill, false), Some((home.0, 710.0)));
        // As high as the screen: beside it, but not from behind the edge.
        let tall = (520.0, 100.0, 640.0, 800.0);
        assert_eq!(clear(tall, false).map(|at| at.1), Some(home.1));
        assert!(clear(tall, false).unwrap().0 < 520.0 - 124.0);
        assert_eq!(clear(tall, true), None);
        // No room anywhere.
        assert_eq!(clear((0.0, 0.0, 1180.0, 900.0), false), None);
        assert!(!meet(open, (396.0, 716.0, 124.0, 156.0)), "side by side is not in the way");
    }

    #[test]
    fn it_makes_room_for_the_settings_and_comes_back() {
        // On the floor of a full screen, in its corner; as tall as it stands.
        let (room, size, home) = ((0.0, 0.0, 1920.0, 1040.0), (124.0, 124.0), (1780.0, 916.0));
        let goes = |ours: &[Rect], at, is_aside| makes_room(ours, at, home, size, room, false, is_aside);
        let beside = (400.0, 150.0, 1000.0, 740.0);
        assert_eq!(goes(&[beside], home, false), None, "that is not where it stands");
        // It is moved over it: to the left there is no room in reach, so onto its title bar or beside it.
        let over = (900.0, 250.0, 1000.0, 740.0);
        let (to, why) = goes(&[over], home, false).unwrap();
        assert_eq!((to, why), ((home.0, 126.0), Why::InTheWay), "on top of it, its feet on the edge");
        assert_eq!(goes(&[over], to, true), None, "there it is well");
        // The island is open there, too: then on the other side.
        let island = (1300.0, 0.0, 620.0, 260.0);
        let (to, _) = goes(&[island, over], home, false).unwrap();
        assert!(to.0 < 900.0 - 124.0 && to.1 == home.1, "{to:?}");
        // Moved on, or closed: home. And from a stroll as well, when that has led it there.
        assert_eq!(goes(&[beside], (home.0, 126.0), true), Some((home, Why::Home)));
        assert_eq!(goes(&[], (home.0, 126.0), true), Some((home, Why::Home)));
        assert_eq!(goes(&[beside], (700.0, 500.0), false), Some((home, Why::Home)));
        // As large as the screen: there is nowhere to go.
        assert_eq!(goes(&[(0.0, 0.0, 1920.0, 1040.0)], home, false), None);
        // Nearly as large, on a small one: as far out of its way as the screen goes, on the nearer side, though the
        // other is a little better. There it stays until the window is gone.
        let (room, size, home) = ((0.0, 0.0, 1180.0, 900.0), (96.0, 124.0), (1042.0, 716.0));
        let goes = |ours: &[Rect], at, is_aside| makes_room(ours, at, home, size, room, false, is_aside);
        let most = [(90.0, 80.0, 1002.0, 765.0)];
        let to = (1084.0, home.1);
        assert_eq!(goes(&most, home, false), Some((to, Why::InTheWay)));
        assert_eq!(goes(&most, to, true), None);
        assert_eq!(goes(&[], to, true), Some((home, Why::Home)));
    }

    #[test]
    fn a_few_steps_are_not_worth_a_flight() {
        let way = on_foot((1028.0, 716.0), (1070.0, 716.0), 124.0).unwrap();
        assert!(!way.flies && (500..700).contains(&way.ms), "{way:?}");
        for (to, why) in
            [((1030.0, 716.0), "it is there"), ((1200.0, 716.0), "too far"), ((1070.0, 600.0), "not the floor")]
        {
            assert_eq!(on_foot((1028.0, 716.0), to, 124.0), None, "{why}");
        }
    }

    #[test]
    fn a_step_aside_is_the_same_place_and_two_are_another() {
        assert!(same_place((100.0, 500.0), (160.0, 480.0), SIZE));
        assert!(!same_place((100.0, 500.0), (180.0, 500.0), SIZE));
        assert!(!same_place((100.0, 500.0), (100.0, 600.0), SIZE));
    }

    #[test]
    fn it_runs_hops_and_tiptoes_to_the_places_it_walks_to() {
        let home = (900.0, 500.0);
        for (name, pace) in GAITS {
            assert_eq!(pace_of(Some(name)), pace);
            let mut at = home;
            for chance in grid() {
                let (Some(walk), Some(w)) = (
                    way(at, home, SIZE, ROOM, &[], (false, 1.0), chance),
                    way(at, home, SIZE, ROOM, &[], (false, pace), chance),
                ) else {
                    continue;
                };
                assert!(!w.flies && w.to.1 == home.1 && (w.to.0 - home.0).abs() <= 1.3 * SIZE.0 + 0.5, "{name}: {w:?}");
                assert_eq!(w.to.0 < at.0, walk.to.0 < at.0, "{name}: the same way");
                let distance = (w.to.0 - at.0).abs();
                assert!(distance <= (walk.to.0 - at.0).abs() + 1e-9, "{name}: no further than at a walk");
                // As fast as its steps are drawn for: no foot slides.
                let fast = distance / SIZE.0 / (w.ms as f64 / 1000.0);
                assert!(
                    (fast - WALK * w.pace).abs() < 0.01 * w.pace,
                    "{name}: {fast} widths a second at a pace of {}",
                    w.pace
                );
                assert!(
                    w.pace == pace || (w.pace == 1.0 && pace > 1.0 && distance < RUN_FROM * SIZE.0),
                    "{name}: {w:?}"
                );
                assert!(w.ms >= 300 && w.ms < 12_000, "{name}: {w:?}");
                at = w.to;
            }
        }
        assert!((0..400).all(|i| {
            let chance = (f64::from(i % 20) / 20.0, f64::from(i / 20) / 20.0);
            way(home, home, SIZE, ROOM, &[], (true, 0.55), chance)
                .is_none_or(|w| w.flies || (w.to.0 - home.0).abs() <= SNEAK_TO * SIZE.0 + 1e-9)
        }));
        assert_eq!(
            (pace_of(None), pace_of(Some("gallop")), pace_of(Some(PEEK))),
            (1.0, 1.0, 1.0),
            "what nobody knows is a walk"
        );
        assert!(GAITS.iter().all(|(name, _)| ![PEEK, WAKE].contains(name)), "a word for going nowhere is no gait");
    }

    #[test]
    fn no_room_no_stroll() {
        assert_eq!(way((0.0, 0.0), (0.0, 0.0), SIZE, (0.0, 0.0, 100.0, 100.0), &[], (true, 1.0), (0.5, 0.5)), None);
    }

    #[test]
    fn the_way_starts_and_ends_where_it_should_and_never_jumps() {
        for flies in [false, true] {
            let w = Way { from: (100.0, 800.0), to: (700.0, 880.0), ms: 2000, flies, on: None, pace: 1.0 };
            assert_eq!(along(&w, 0.0), w.from);
            let end = along(&w, 1.0);
            assert!((end.0 - w.to.0).abs() < 1e-6 && (end.1 - w.to.1).abs() < 1e-6);
            let mut last = w.from.0;
            for i in 1..=125 {
                let (x, y) = along(&w, f64::from(i) / 125.0);
                assert!(x >= last - 1e-9 && x - last < 12.0, "{x} after {last}");
                assert!(flies || (y - 800.0).abs() <= 80.0);
                last = x;
            }
        }
    }

    #[test]
    fn called_it_comes_to_beside_the_pointer() {
        let to = |mouse, at, island| beside_the_pointer(mouse, at, SIZE, ROOM, island);
        let (gap, up) = (0.3 * 124.0, 0.52 * 156.0);
        assert_eq!(
            to((900.0, 500.0), (1700.0, 880.0), None),
            Some((900.0 + gap, 500.0 - up)),
            "it comes from the right"
        );
        assert_eq!(
            to((900.0, 500.0), (20.0, 880.0), None),
            Some((900.0 - gap - 124.0, 500.0 - up)),
            "or from the left"
        );
        // In a corner it stands on the other side, and on the floor.
        assert_eq!(to((1900.0, 1035.0), (1910.0, 100.0), None), Some((1900.0 - gap - 124.0, 884.0)));
        let card = Some((940.0, 400.0, 600.0, 300.0));
        assert_eq!(
            to((900.0, 500.0), (1700.0, 880.0), card).map(|at| at.0),
            Some(900.0 - gap - 124.0),
            "not on the card"
        );
        assert_eq!(to((900.0, 500.0), (930.0, 430.0), None), None, "it is there as it is");
    }

    #[test]
    fn a_path_is_gone_along_evenly() {
        let path = [(0.0, 0.0), (10.0, 0.0), (10.0, 40.0)];
        for (t, at) in
            [(0.0, path[0]), (0.25, (5.0, 0.0)), (0.5, path[1]), (0.75, (10.0, 20.0)), (1.0, path[2]), (7.0, path[2])]
        {
            assert_eq!(between(&path, t), Some(at), "{t}");
        }
        assert_eq!((between(&path[..1], 0.4), between(&[], 0.4)), (Some(path[0]), None));
    }

    #[test]
    fn the_eyes_are_told_where_the_mouse_is() {
        let size = (124.0, 156.0);
        assert_eq!(face_to((62.0, 156.0 * 0.52), (0.0, 0.0), size), Some((0.0, 0.0)));
        let (x, y) = face_to((62.0 + 248.0, 156.0 * 0.52 - 124.0), (0.0, 0.0), size).unwrap();
        assert!((x - 2.0).abs() < 1e-9 && (y - 1.0).abs() < 1e-9);
        assert_eq!(face_to((f64::NAN, 0.0), (0.0, 0.0), size), None);
    }
}
