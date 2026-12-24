//! The mascot goes to the ring, its bubble with it, and holds out a wing to the thing. Where it may not move about
//! (`buddy_roam`) it only looks there, unless it stands in front of it, or its bubble does.
//!
//! It is on an errand there (`stroll::errand`) and lives where it did: it goes home as the bubble closes, and at once
//! when the island or the settings window needs the place.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, PoisonError};

use tauri::{AppHandle, Emitter};

use super::{grown, holds, meet};
use crate::buddy::{self, Pair};
use crate::look::Rect;
use crate::stroll::{self, Stroll};
use crate::talk::{self, Hangs};
use crate::{perch, presence, stand};

/// What is on the screen where it is to stand.
pub struct Scene {
    /// The ring, its line included.
    pub ring: Rect,
    /// The ring's name.
    pub name: Option<Rect>,
    pub island: Option<Rect>,
    /// The display without its taskbar.
    pub room: Rect,
    /// What a logical pixel is long there.
    pub k: f64,
}

/// How big its window is there, and whether it wears a hat.
#[derive(Clone, Copy)]
struct Looks {
    size: Pair,
    hat: bool,
}

// In its window's width, which is 124 of the 156 that it is high.
/// So far down its shoulders are.
const SHOULDER: f64 = 0.7;
/// Its wing reaches so far beyond its body, and the ring begins there.
const REACH: f64 = 0.13;
/// It stands so much lower than would be level: one points up at a thing rather than down.
const LOWER: f64 = 0.1;
/// Where that place is taken, it is so much higher or lower.
const STEP: f64 = 0.18;
/// Between the ring and the bubble, in logical pixels.
const AIR: f64 = 8.0;
/// Its wing's tip is meant for a point so far inside the thing.
const INSIDE: f64 = 0.1;

/// In the air it is quick: somebody waits for it. In its own widths a second, and seconds.
const PACE: f64 = 7.0;
const FLIGHT: Pair = (0.45, 1.5);
/// Out of the island's way it is as quick as `stroll::step_aside`.
const HOP_MS: u64 = 260;

/// Where its window could go to show the ring, best first: beside it, on the side it comes from; then further up or
/// down there; then below the ring or above it.
fn places(at: Pair, looks: Looks, ring: Rect) -> Vec<Pair> {
    let unit = looks.size.0;
    let (x, y, w, h) = ring;
    let body = talk::body_in((0.0, 0.0), looks.size, looks.hat);
    let right = x + w + REACH * unit - body.0;
    let left = x - REACH * unit - body.0 - body.2;
    let sides = if at.0 + unit / 2.0 < x + w / 2.0 { [left, right] } else { [right, left] };
    let level = y + h / 2.0 - (SHOULDER - LOWER) * unit;
    let beside = |steps: [f64; 4]| {
        sides.into_iter().flat_map(move |x| steps.into_iter().map(move |n| (x, level + n * STEP * unit)))
    };
    let (below, above) = (y + h + REACH * unit - body.1, y - REACH * unit - body.1 - body.3);
    let middle = x + w / 2.0 - unit / 2.0;
    let under = [below, above].into_iter().flat_map(|y| [0.6, -0.6, 1.0, -1.0].map(|n| (middle + n * unit, y)));
    beside([0.0, 1.0, -1.0, 2.0]).chain(beside([-2.0, 3.0, -3.0, 4.0])).chain(under).collect()
}

/// Whether it hides nothing there: not the ring, not its name and not the island, nor does its bubble, which moves
/// aside for the ring.
fn is_free(to: Pair, looks: Looks, scene: &Scene, hangs: Option<&Hangs>) -> bool {
    let body = talk::body_in(to, looks.size, looks.hat);
    // Its feet may stand on the floor, below which its window goes on.
    let stands = (to.0, to.1, looks.size.0, body.1 + body.3 - to.1);
    let ours = [Some(body), hangs.map(|hangs| hangs.from(body, scene.aired()))];
    let theirs = [Some(scene.ring), scene.name, scene.island];
    let hides = |ours: Rect| theirs.into_iter().flatten().any(|theirs| meet(ours, theirs));
    holds(scene.room, stands) && !ours.into_iter().flatten().any(hides)
}

impl Scene {
    /// All of what is drawn.
    pub fn taken(&self) -> Rect {
        let (a, Some(b)) = (self.ring, self.name) else { return self.ring };
        let (x, y) = (a.0.min(b.0), a.1.min(b.1));
        (x, y, (a.0 + a.2).max(b.0 + b.2) - x, (a.1 + a.3).max(b.1 + b.3) - y)
    }

    /// What the bubble keeps clear of.
    fn aired(&self) -> Rect {
        grown(self.taken(), (AIR * self.k, AIR * self.k))
    }
}

/// The best place for its window. None: there is no room beside something so large.
fn spot(at: Pair, looks: Looks, scene: &Scene, hangs: Option<&Hangs>) -> Option<Pair> {
    // In a corner the name is where it would stand: then beside that, too.
    let places = [places(at, looks, scene.ring), places(at, looks, scene.taken())].concat();
    places.into_iter().find(|to| is_free(*to, looks, scene, hangs))
}

/// The bit of the thing that is nearest to its shoulders, seen from its face as its page counts.
fn aim(ring: Rect, at: Pair, size: Pair) -> Option<Pair> {
    let (x, y, w, h) = ring;
    let inside = |v: f64, from: f64, long: f64| {
        let edge = (long / 2.0).min(INSIDE * size.0);
        v.max(from + edge).min(from + long - edge)
    };
    let shoulders = (at.0 + size.0 / 2.0, at.1 + SHOULDER * size.0);
    stroll::face_to((inside(shoulders.0, x, w), inside(shoulders.1, y, h)), at, size)
}

/// Where its window is to go, how big that is there, and the ring it goes for.
static GOES: Mutex<Option<(Pair, Pair, Rect, u32)>> = Mutex::new(None);
/// It isn't at home, for the sake of a ring.
static AWAY: AtomicBool = AtomicBool::new(false);
/// It has to be home at once.
static HURRY: AtomicBool = AtomicBool::new(false);

/// Whether it is out for a ring, until its bubble closes.
pub fn is_away() -> bool {
    AWAY.load(Ordering::SeqCst)
}

/// Tells its page what it shows: where that is from its face, and whether it holds out a wing to it.
fn tell(app: &AppHandle, what: Option<(Pair, bool)>) {
    let _ = app.emit_to(buddy::LABEL, "buddy-shows", what.map(|(at, wing)| (at.0, at.1, wing)));
}

fn ask(app: &AppHandle, what: &str) {
    let _ = app.emit_to(buddy::LABEL, "buddy-do", what);
}

/// The ring number `turn` is on the screen: it looks there, and goes there if it may.
pub fn shows(app: &AppHandle, turn: u32, scene: &Scene) {
    talk::keep_clear(app, Some(scene.aired()));
    let Some((at, size)) = stand::mascot().filter(|_| presence::is_out()) else { return };
    if let Some(aim) = aim(scene.ring, at, size) {
        tell(app, Some((aim, false)));
    }
    let s = crate::current(app);
    let (w, h) = buddy::size_for(s.buddy_size);
    let looks = Looks { size: (w * scene.k, h * scene.k), hat: talk::wears_a_hat(app) };
    let hangs = Hangs::now(scene.room, scene.k);
    let body = talk::body_in(at, size, looks.hat);
    let hidden = |ours: Rect| meet(ours, scene.ring);
    let covers = hidden(body) || hangs.is_some_and(|hangs| hidden(hangs.from(body, scene.aired())));
    let to = spot(at, looks, scene, hangs.as_ref()).filter(|_| covers || s.buddy_roam != "still");
    let Some(to) = to else { return };
    *GOES.lock().unwrap_or_else(PoisonError::into_inner) = Some((to, looks.size, scene.ring, turn));
    ask(app, "show");
}

/// Its page has let go of whatever it did: off it goes. Answers with what to draw.
pub fn goes(app: &AppHandle, still: bool) -> Option<Stroll> {
    let (to, size, ring, turn) = GOES.lock().unwrap_or_else(PoisonError::into_inner).take()?;
    let (at, now) = stand::mascot()?;
    AWAY.store(true, Ordering::SeqCst);
    let seconds = (to.0 - at.0).hypot(to.1 - at.1) / (PACE * now.0);
    let ms = (seconds.clamp(FLIGHT.0, FLIGHT.1) * 1000.0) as u64;
    let handle = app.clone();
    stroll::errand(app, to, Some(ms), still, move |there| {
        if !there {
            return;
        }
        // The display it came to may have another scale.
        stand::put(&handle, to, crate::current(&handle).buddy_size, "");
        if let Some(aim) = aim(ring, to, size).filter(|_| super::is_on(turn)) {
            tell(&handle, Some((aim, true)));
        }
    })
}

/// The ring is gone: its wing comes down.
pub fn rests(app: &AppHandle) {
    GOES.lock().unwrap_or_else(PoisonError::into_inner).take();
    tell(app, None);
}

/// The bubble is closed: home with it, if it is out for a ring.
pub fn is_done(app: &AppHandle) {
    talk::keep_clear(app, None);
    if AWAY.load(Ordering::SeqCst) {
        ask(app, "back");
    }
}

/// Home from the ring, or from wherever it was sent for one. Answers with what to draw.
pub fn goes_back(app: &AppHandle, still: bool) -> Option<Stroll> {
    AWAY.store(false, Ordering::SeqCst);
    if !HURRY.swap(false, Ordering::SeqCst) {
        return stroll::back(app, still);
    }
    let to = perch::place(app).or_else(|| buddy::home(app, &crate::current(app)))?;
    let handle = app.clone();
    stroll::errand(app, to, Some(HOP_MS), still, move |there| {
        if there {
            buddy::go_home(&handle);
        }
    })
}

/// The island shows at `island` now. Whether it, or the bubble that is with it, stood in front of that: they are on
/// their way home then.
pub fn makes_room(app: &AppHandle, window: Rect) -> bool {
    if !AWAY.load(Ordering::SeqCst) {
        return false;
    }
    let mascot = stand::mascot().map(|(at, size)| (at.0, at.1, size.0, size.1));
    let bubble = talk::shown().filter(|_| talk::goes_along());
    let is_there = mascot.into_iter().chain(bubble).any(|ours| meet(ours, window));
    if is_there && !HURRY.swap(true, Ordering::SeqCst) {
        ask(app, "back");
    }
    is_there
}

#[cfg(test)]
mod tests {
    use super::*;

    const ROOM: Rect = (0.0, 0.0, 1920.0, 1040.0);
    const LOOKS: Looks = Looks { size: (124.0, 156.0), hat: false };
    const HOME: Pair = (1780.0, 870.0);
    const PILL: Rect = (864.0, 0.0, 192.0, 34.0);

    fn scene(ring: Rect, name: Option<Rect>) -> Scene {
        Scene { ring, name, island: Some(PILL), room: ROOM, k: 1.0 }
    }

    /// The name over the ring, or under it at the top of the screen.
    fn named(ring: Rect, wide: f64) -> Scene {
        let x = (ring.0 + ring.2 / 2.0 - wide / 2.0).clamp(0.0, ROOM.2 - wide);
        let y = if ring.1 > 80.0 { ring.1 - 36.0 } else { ring.1 + ring.3 + 6.0 };
        scene(ring, Some((x, y, wide, 28.0)))
    }

    #[test]
    fn beside_a_button_there_is_a_place_wherever_that_is_and_nothing_is_hidden() {
        for tall in [90.0, 180.0, 300.0, 460.0] {
            let hangs = Hangs::so_tall(tall, ROOM, 1.0);
            for size in [(30.0, 30.0), (60.0, 44.0), (180.0, 50.0), (420.0, 60.0)] {
                for across in 0..12 {
                    for down in 0..9 {
                        let ring = (
                            5.0 + f64::from(across) / 11.0 * (ROOM.2 - 10.0 - size.0),
                            40.0 + f64::from(down) / 8.0 * (ROOM.3 - 45.0 - size.1),
                            size.0,
                            size.1,
                        );
                        let scene = named(ring, 150.0);
                        let to = spot(HOME, LOOKS, &scene, Some(&hangs))
                            .unwrap_or_else(|| panic!("no place beside {ring:?} with a bubble {tall} high"));
                        // Near enough for its wing to be meant for it.
                        let aim = aim(ring, to, LOOKS.size).unwrap();
                        assert!(aim.0.hypot(aim.1) < 1.6, "{ring:?} from {to:?}: {aim:?}");
                    }
                }
            }
        }
    }

    #[test]
    fn it_stands_on_the_side_it_comes_from_and_points_at_the_thing_a_little_upwards() {
        let scene = named((900.0, 500.0, 100.0, 44.0), 100.0);
        let from_right = spot(HOME, LOOKS, &scene, None).unwrap();
        let from_left = spot((20.0, 870.0), LOOKS, &scene, None).unwrap();
        assert!(from_right.0 > 1000.0 && from_left.0 + 124.0 < 900.0 + 14.0);
        let to_the = |at| aim(scene.ring, at, LOOKS.size).unwrap();
        assert!(to_the(from_right).0 < 0.0 && to_the(from_left).0 > 0.0);
        let shoulder = from_right.1 + SHOULDER * 124.0;
        assert!((shoulder - 522.0 - LOWER * 124.0).abs() < 0.01, "{shoulder}");
    }

    #[test]
    fn on_a_small_screen_too_and_when_it_is_twice_as_large_and_wears_a_hat() {
        let room = (0.0, 0.0, 1280.0, 680.0);
        let looks = Looks { size: (248.0, 312.0), hat: true };
        let hangs = Hangs::so_tall(260.0, room, 1.0);
        for across in 0..10 {
            for down in 0..6 {
                let ring = (20.0 + 130.0 * f64::from(across), 50.0 + 110.0 * f64::from(down), 60.0, 40.0);
                let scene = Scene { ring, name: None, island: None, room, k: 1.0 };
                assert!(spot((1032.0, 368.0), looks, &scene, Some(&hangs)).is_some(), "beside {ring:?}");
            }
        }
    }

    #[test]
    fn beside_something_as_large_as_the_screen_there_is_no_place() {
        assert!(spot(HOME, LOOKS, &scene((5.0, 40.0, 1910.0, 995.0), None), None).is_none());
        // Beside half of it there is.
        assert!(spot(HOME, LOOKS, &scene((5.0, 40.0, 960.0, 995.0), None), None).is_some());
    }

    #[test]
    fn it_points_at_the_near_end_of_something_long() {
        let bar = (300.0, 200.0, 1200.0, 40.0);
        let (x, y) = aim(bar, (1530.0, 160.0), LOOKS.size).unwrap();
        // To the left, as far as the bar's end and a little inside, and not to its middle.
        assert!((x * 124.0 - (1500.0 - 12.4 - 1592.0)).abs() < 0.01 && y.abs() < 0.3, "{x} {y}");
    }
}
