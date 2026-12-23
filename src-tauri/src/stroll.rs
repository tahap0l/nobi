//! The desktop mascot moves about: a few steps to the side, or, where the user
//! lets it have the whole screen, a flight to another spot and back.
//!
//! The page decides when (`src/buddy/main.ts`: only while it is idle, awake and
//! left alone) and draws the steps; where to is decided here, because the
//! window's place belongs to Rust. A stroll never becomes the mascot's place:
//! that is where the user left it (`buddy_pos`), and it goes back there. A hand
//! on the mascot ends it at once.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, WebviewWindow};

use crate::{buddy, stand};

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

/// The mascot feels like moving. Answers with what to draw, or nothing when it
/// is to stay (switched off, hidden, no room).
#[tauri::command]
pub fn buddy_stroll(app: AppHandle) -> Option<Stroll> {
    let s = crate::current(&app);
    // A film, a presentation or a quiet hour: nothing hops about in it. Behind
    // the edge it stays where it hides.
    if crate::quiet::reason(&s).is_some() || !s.buddy_edge.is_empty() {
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
    let way = way(at, home, size, room, far, dice())?;
    stand::fit(&app);
    carry(win, way, None)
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
    let seconds = (distance / (FLY * wide)).clamp(0.5, FLIGHT.1);
    carry(win, Way { from: at, to, ms: (seconds * 1000.0) as u64, flies: true }, Some(app.clone()))
}

/// A hand is on the mascot, or it has something better to do.
#[tauri::command]
pub fn buddy_halt() {
    end();
}

/// Where the mouse is from the mascot's face, in its own widths: right and up
/// are positive. Asked a few times a second while it is awake, so that its eyes
/// can follow; nothing is kept. None where the system does not say.
#[tauri::command]
pub fn buddy_cursor(app: AppHandle) -> Option<(f64, f64)> {
    let (at, size) = stand::mascot()?;
    let mouse = app.cursor_position().ok()?;
    // macOS: tao makes these pixels from points with the main display's scale.
    let k = if buddy::IN_POINTS { app.primary_monitor().ok().flatten().map_or(1.0, |m| m.scale_factor()) } else { 1.0 };
    face_to((mouse.x / k, mouse.y / k), at, size)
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
