//! The desktop mascot moves about: a few steps to the side, or, where the user
//! lets it have the whole screen, a flight to another spot and back.
//!
//! The page decides when (`src/buddy/main.ts`: only while it is idle, awake and
//! left alone) and draws the steps; where to is decided here, because the
//! window's place belongs to Rust. A stroll never becomes the mascot's place:
//! that is where the user left it (`buddy_pos`), and it goes back there. A hand
//! on the mascot ends it at once.
//!
//! It never stands on the island, whose buttons a click there would miss: it makes
//! room when the island opens at its place, and comes home when that is free again.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use crate::{buddy, later::Later, stand};

/// How far the mascot may go (`buddy_roam`), least first.
pub const ROAM: [&str; 3] = ["still", "near", "far"];

/// A step a frame.
const STEP: Duration = Duration::from_millis(16);
/// Steps on foot: this many widths of the mascot a second.
const WALK: f64 = 0.62;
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

/// What the page draws meanwhile.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Stroll {
    /// Which way: -1 left, 1 right.
    pub side: i32,
    pub ms: u64,
    /// Wings instead of feet.
    pub flies: bool,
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
}

/// A rectangle: x, y, width, height.
type Rect = (f64, f64, f64, f64);

/// Where to: on foot within reach of `home`, along the line it stands on; or,
/// when it may go `far`, now and then through the air to the foot of the screen
/// and back home. `chance` are two numbers in 0..1. None when there is no room.
fn way(at: (f64, f64), home: (f64, f64), size: (f64, f64), room: Rect, far: bool, chance: (f64, f64)) -> Option<Way> {
    let (w, h) = size;
    let (left, right) = (room.0, room.0 + room.2 - w);
    if right <= left {
        return None;
    }
    let floor = room.1 + room.3 - h;
    let away = (at.0 - home.0).hypot(at.1 - home.1);
    if far && chance.0 < 0.45 {
        // Home from wherever it is, or off to somewhere along the bottom.
        let to = if away > 1.5 * w { home } else { (left + chance.1 * (right - left), floor) };
        let to = (to.0.clamp(left, right), to.1);
        let distance = (to.0 - at.0).hypot(to.1 - at.1);
        if distance >= 1.2 * w {
            let seconds = (distance / (FLY * w)).clamp(FLIGHT.0, FLIGHT.1);
            return Some(Way { from: at, to, ms: (seconds * 1000.0) as u64, flies: true });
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
    if distance < 0.35 * w {
        return None;
    }
    let to = (at.0 + if goes_left { -distance } else { distance }, at.1);
    Some(Way { from: at, to, ms: (distance / (WALK * w) * 1000.0) as u64, flies: false })
}

/// The part of `room` to walk in while Nobi's own `window` is in front: beside it, where the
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
static SHOOED: Mutex<Vec<(Date, buddy::Pair)>> = Mutex::new(Vec::new());

fn today() -> Date {
    let t = crate::sys::local_time();
    (t.year, t.month, t.day)
}

/// Whether a mascot of `size` at `a` stands as good as at `b`.
fn same_place(a: (f64, f64), b: (f64, f64), size: (f64, f64)) -> bool {
    (a.0 - b.0).abs() < 0.6 * size.0 && (a.1 - b.1).abs() < 0.6 * size.1
}

/// The user has carried it from `was` to `to`. From somewhere it had strolled to, that says: not here.
pub fn carried_off(app: &AppHandle, was: (f64, f64), to: (f64, f64), size: (f64, f64)) {
    let strolled = buddy::home(app, &crate::current(app)).is_some_and(|home| !same_place(was, home, size));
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

/// The mascot feels like moving. Answers with what to draw, or nothing when it
/// is to stay (switched off, hidden, no room, somebody types).
#[tauri::command]
pub fn buddy_stroll(app: AppHandle) -> Option<Stroll> {
    let s = crate::current(&app);
    // A film, a presentation, a call or a quiet hour: nothing hops about in it.
    // Behind the edge it stays where it hides.
    if crate::quiet::reason_at_once(&s).is_some() || !s.buddy_edge.is_empty() || crate::talk::is_open() {
        return None;
    }
    let far = match s.buddy_roam.as_str() {
        "near" => false,
        "far" => true,
        _ => return None,
    };
    let win = buddy::window(&app).filter(|w| s.buddy && w.is_visible().unwrap_or(false))?;
    let (at, size) = stand::mascot()?;
    let middle = (at.0 + size.0 / 2.0, at.1 + size.1 / 2.0);
    let holds = |a: &buddy::Area| middle.0 >= a.x && middle.0 < a.x + a.w && middle.1 >= a.y && middle.1 < a.y + a.h;
    let room = buddy::displays(&app).into_iter().find(|d| holds(&d.whole))?.work;
    let home = buddy::home(&app, &s).unwrap_or(at);
    let room = beside((room.x, room.y, room.w, room.h), settings_in_front(&app), at, size);
    let room = beside(room, island(&app), at, size);
    if mouse(&app).is_some_and(crate::hands::type_now) {
        return None;
    }
    let way = (0..6).find_map(|_| way(at, home, size, room, far, dice()).filter(|way| !is_shooed(way.to, size)))?;
    stand::fit(&app);
    carry(win, way, None)
}

fn meet(a: Rect, b: Rect) -> bool {
    a.0 < b.0 + b.2 && b.0 < a.0 + a.2 && a.1 < b.1 + b.3 && b.1 < a.1 + a.3
}

/// The free place nearest to `home` while the island is there: beside it, above it or below.
/// Behind an edge of the screen (`peeks`) it only goes up or down along that. None where the
/// island leaves no room.
fn aside(island: Rect, home: (f64, f64), size: (f64, f64), room: Rect, peeks: bool) -> Option<(f64, f64)> {
    const GAP: f64 = 0.06;
    let gap = GAP * size.0;
    let (x, y, w, h) = island;
    let mut places = vec![(home.0, y - size.1 - gap), (home.0, y + h + gap)];
    if !peeks {
        places.extend([(x - size.0 - gap, home.1), (x + w + gap, home.1)]);
        places.retain(|at| at.0 >= room.0 && at.0 + size.0 <= room.0 + room.2);
    }
    places.retain(|at| at.1 >= room.1 && at.1 + size.1 <= room.1 + room.3);
    let far = |at: &(f64, f64)| (at.0 - home.0).hypot(at.1 - home.1);
    places.into_iter().min_by(|a, b| far(a).total_cmp(&far(b)))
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
    let Some((at, size)) = stand::mascot().filter(|_| crate::presence::is_out()) else { return };
    if island(app).is_some_and(|island| meet(island, (at.0, at.1, size.0, size.1))) {
        look(app);
    } else if ASIDE.load(Ordering::SeqCst) {
        BACK.poke(app);
    }
}

/// The mascot was put where it lives: that may be under the island just now.
pub fn was_put(app: &AppHandle) {
    PUT.poke(app);
}

/// Has it look where it should stand, if that is not where it is; the page knows whether a hand is on it.
fn look(app: &AppHandle) {
    if crate::presence::is_out() && stands_aside(app).is_some() {
        let _ = app.emit_to(buddy::LABEL, "buddy-do", "aside");
    }
}

/// Why it goes somewhere for the island's sake.
#[derive(Clone, Copy, PartialEq)]
enum Why {
    /// It is in the way: at once.
    InTheWay,
    /// The island needs less room now: closer to home, at leisure.
    Closer,
    /// Its place is free again.
    Home,
}

/// Where it goes for the island's sake; None when it is well where it is.
fn stands_aside(app: &AppHandle) -> Option<((f64, f64), Why)> {
    let s = crate::current(app);
    let (at, size) = stand::mascot()?;
    let home = buddy::home(app, &s)?;
    let of = |at: (f64, f64)| (at.0, at.1, size.0, size.1);
    let Some(island) = island(app).filter(|island| meet(*island, of(home))) else {
        return ASIDE.load(Ordering::SeqCst).then_some((home, Why::Home));
    };
    let middle = (home.0 + size.0 / 2.0, home.1 + size.1 / 2.0);
    let holds = |a: &buddy::Area| middle.0 >= a.x && middle.0 < a.x + a.w && middle.1 >= a.y && middle.1 < a.y + a.h;
    let room = buddy::displays(app).into_iter().find(|d| holds(&d.whole))?.work;
    let to = aside(island, home, size, (room.x, room.y, room.w, room.h), !s.buddy_edge.is_empty())?;
    if meet(island, of(at)) {
        return Some((to, Why::InTheWay));
    }
    let far = (to.0 - at.0).hypot(to.1 - at.1) > 0.3 * size.0;
    (far && ASIDE.load(Ordering::SeqCst)).then_some((to, Why::Closer))
}

/// Out of the island's way, or home again; answers with what to draw. `still`: without a flight.
pub fn step_aside(app: &AppHandle, still: bool) -> Option<Stroll> {
    let (to, why) = stands_aside(app)?;
    ASIDE.store(why != Why::Home, Ordering::SeqCst);
    let (at, size) = stand::mascot()?;
    if why == Why::Home {
        return fly(app, at, to, size.0, still);
    }
    let s = crate::current(app);
    let distance = (to.0 - at.0).hypot(to.1 - at.1);
    if still || !s.buddy_edge.is_empty() || distance < 0.5 * size.0 {
        end();
        stand::put(app, to, s.buddy_size, &s.buddy_edge);
        return None;
    }
    let win = buddy::window(app)?;
    stand::fit(app);
    let ms = if why == Why::InTheWay { HOP_MS } else { in_the_air(distance, size.0) };
    carry(win, Way { from: at, to, ms, flies: true }, None)
}

/// How long it flies over `distance`, `wide` as it is.
fn in_the_air(distance: f64, wide: f64) -> u64 {
    ((distance / (FLY * wide)).clamp(0.5, FLIGHT.1) * 1000.0) as u64
}

/// Where the settings window is, if the user is in it; in the unit places are kept in.
fn settings_in_front(app: &AppHandle) -> Option<Rect> {
    let win = crate::settings_window(app)?;
    if !win.is_visible().unwrap_or(false) || !win.is_focused().unwrap_or(false) {
        return None;
    }
    let (at, size) = (win.outer_position().ok()?, win.outer_size().ok()?);
    let k = if buddy::IN_POINTS { win.scale_factor().unwrap_or(1.0) } else { 1.0 };
    Some((f64::from(at.x) / k, f64::from(at.y) / k, f64::from(size.width) / k, f64::from(size.height) / k))
}

/// Carries the window along, a step a frame, until it is there or another turn
/// begins. `lives`: that is where it lives, and it is put there for good.
fn carry(win: WebviewWindow, way: Way, lives: Option<AppHandle>) -> Option<Stroll> {
    let turn = TURN.fetch_add(1, Ordering::SeqCst) + 1;
    ON.store(true, Ordering::SeqCst);
    let length = Duration::from_millis(way.ms);
    let started = std::thread::Builder::new().name("mascot-stroll".into()).stack_size(128 * 1024).spawn(move || {
        let from = Instant::now();
        loop {
            let t = from.elapsed().as_secs_f64() / length.as_secs_f64().max(0.001);
            if TURN.load(Ordering::SeqCst) != turn {
                return;
            }
            stand::step(&win, along(&way, t));
            if t >= 1.0 {
                break;
            }
            std::thread::sleep(STEP);
        }
        // Another turn may have begun meanwhile: then it is that one's to end.
        if TURN.load(Ordering::SeqCst) == turn {
            ON.store(false, Ordering::SeqCst);
            if let Some(app) = lives {
                buddy::go_home(&app);
            }
        }
    });
    if started.is_err() {
        end();
        return None;
    }
    Some(Stroll { side: if way.to.0 < way.from.0 { -1 } else { 1 }, ms: way.ms, flies: way.flies })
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
    carry(win, Way { from: at, to, ms: in_the_air(distance, wide), flies: true }, Some(app.clone()))
}

/// A hand is on the mascot, or it has something better to do.
#[tauri::command]
pub fn buddy_halt() {
    end();
}

/// Where the mouse is, in the unit places are saved in.
fn mouse(app: &AppHandle) -> Option<(f64, f64)> {
    let mouse = app.cursor_position().ok()?;
    // macOS: tao makes these pixels from points with the main display's scale.
    let k = if buddy::IN_POINTS { app.primary_monitor().ok().flatten().map_or(1.0, |m| m.scale_factor()) } else { 1.0 };
    Some((mouse.x / k, mouse.y / k))
}

/// Where the mouse is from the mascot's face, in its own widths: right and up
/// are positive. And whether somebody types (`hands.rs`). Asked a few times a second while it is
/// awake, so that its eyes can follow and it knows when to be still; nothing is kept. None where
/// the system does not say.
#[tauri::command]
pub fn buddy_cursor(app: AppHandle) -> Option<(f64, f64, bool)> {
    let (at, size) = stand::mascot()?;
    let mouse = mouse(&app)?;
    let (x, y) = face_to(mouse, at, size)?;
    Some((x, y, crate::hands::type_now(mouse)))
}

fn face_to(mouse: (f64, f64), at: (f64, f64), size: (f64, f64)) -> Option<(f64, f64)> {
    if size.0 < 1.0 || !(mouse.0.is_finite() && mouse.1.is_finite()) {
        return None;
    }
    let face = (at.0 + size.0 / 2.0, at.1 + size.1 * 0.52);
    Some(((mouse.0 - face.0) / size.0, (face.1 - mouse.1) / size.0))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SIZE: (f64, f64) = (124.0, 156.0);
    const ROOM: Rect = (0.0, 0.0, 1920.0, 1040.0);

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
                    let Some(w) = way(at, home, SIZE, ROOM, far, chance) else { continue };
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
            let Some(w) = way(at, home, SIZE, ROOM, false, chance) else { continue };
            assert!(!w.flies);
            assert_eq!(w.to.1, home.1);
            assert!((w.to.0 - home.0).abs() <= 1.3 * SIZE.0 + 0.5, "{w:?}");
            at = w.to;
        }
    }

    #[test]
    fn at_a_wall_it_turns_round() {
        for chance in grid() {
            if let Some(w) = way((0.0, 500.0), (0.0, 500.0), SIZE, ROOM, false, chance) {
                assert!(w.to.0 > 0.0);
            }
        }
    }

    #[test]
    fn what_flies_away_comes_home() {
        let home = (1700.0, 20.0);
        let away = way(home, home, SIZE, ROOM, true, (0.1, 0.2)).expect("it goes");
        assert!(away.flies && away.to.1 == 1040.0 - 156.0, "{away:?}");
        let back = way(away.to, home, SIZE, ROOM, true, (0.1, 0.9)).expect("it comes back");
        assert!(back.flies && back.to == home, "{back:?}");
    }

    #[test]
    fn it_keeps_out_of_nobis_own_window() {
        let room = (0.0, 0.0, 1440.0, 860.0);
        let window = Some((220.0, 40.0, 1000.0, 740.0));
        let right = beside(room, window, (1260.0, 700.0), SIZE);
        assert_eq!(right, (1220.0, 0.0, 220.0, 860.0));
        for chance in grid() {
            let Some(w) = way((1260.0, 700.0), (1260.0, 700.0), SIZE, right, true, chance) else { continue };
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
        let clear = |island: Rect, peeks| aside(island, home, size, room, peeks);
        // Open at the bottom right: above it, which is nearer than the other side of it.
        let open = (520.0, 560.0, 640.0, 340.0);
        let to = clear(open, false).unwrap();
        assert_eq!(to.0, home.0);
        assert!(!meet(open, (to.0, to.1, size.0, size.1)) && to.1 > 380.0, "{to:?}");
        // The pill there: it stands on top of it.
        let pill = (860.0, 866.0, 300.0, 34.0);
        assert!((clear(pill, false).unwrap().1 - 702.56).abs() < 0.01);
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
    fn a_step_aside_is_the_same_place_and_two_are_another() {
        assert!(same_place((100.0, 500.0), (160.0, 480.0), SIZE));
        assert!(!same_place((100.0, 500.0), (180.0, 500.0), SIZE));
        assert!(!same_place((100.0, 500.0), (100.0, 600.0), SIZE));
    }

    #[test]
    fn no_room_no_stroll() {
        assert_eq!(way((0.0, 0.0), (0.0, 0.0), SIZE, (0.0, 0.0, 100.0, 100.0), true, (0.5, 0.5)), None);
    }

    #[test]
    fn the_way_starts_and_ends_where_it_should_and_never_jumps() {
        for flies in [false, true] {
            let w = Way { from: (100.0, 800.0), to: (700.0, 880.0), ms: 2000, flies };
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
    fn the_eyes_are_told_where_the_mouse_is() {
        let size = (124.0, 156.0);
        assert_eq!(face_to((62.0, 156.0 * 0.52), (0.0, 0.0), size), Some((0.0, 0.0)));
        let (x, y) = face_to((62.0 + 248.0, 156.0 * 0.52 - 124.0), (0.0, 0.0), size).unwrap();
        assert!((x - 2.0).abs() < 1e-9 && (y - 1.0).abs() < 1e-9);
        assert_eq!(face_to((f64::NAN, 0.0), (0.0, 0.0), size), None);
    }
}
