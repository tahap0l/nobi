//! The strip at the edge that the hidden island leaves behind, and by which the pointer calls it.
//!
//! It lies where other programs have their tabs. A strip that took the mouse would take their clicks, and a pill
//! that came at a mere touch would lie on the tab somebody was about to press. So:
//!
//!   * It **takes the mouse only while nobody is there**: that is how the system says that the pointer has come.
//!     From that moment on it lets it through, and somebody looks where the pointer is until it has gone. A click
//!     goes to the window below.
//!   * Over a window's tabs or buttons (`way.rs`) the pointer **has to rest** to call the island. With nothing below,
//!     it comes at once.
//!   * A click there was meant for the window below: whoever has pressed calls nothing until they have been away.
//!     Holding still for as long counts, with the button down as well.
//!
//! It lets the mouse through for `SLICE` at a time, as the mascot's window does (`beside.rs`): should whoever looks
//! stop looking, it takes the mouse again by itself.
//!
//! In a Wayland session nobody can say where the pointer is while it is over another program's window. There the
//! strip takes the mouse again after each slice, and hears at once whether the pointer is still there. That is so
//! with an X11 program in front; with any other it is called at a touch (`way::is_unseen`).

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};

use crate::buddy::Pair;
use crate::island::{self, Origin};
use crate::later::Later;
use crate::place::{self, Size};
use crate::way::{self, Below};
use crate::{busy, desk, hold, Shared};

/// So long the pointer has to rest to call the island over a window's tabs or buttons.
pub const RESTS: Duration = Duration::from_millis(500);
/// Moving less than this, in the page's pixels, is resting: a hand on a mouse is never quite still.
const STILL: f64 = 4.0;
/// Over a window it is called in the middle of the strip alone, so far to each side: what is left and right of
/// that is somebody's tabs.
const MIDDLE: f64 = 60.0;
/// The strip lets the mouse through for so long; to go on, it has to be asked again.
pub const SLICE: Duration = Duration::from_millis(250);
/// How soon the next look comes: while it may still become a call, and once it can't.
const OFTEN: Duration = Duration::from_millis(16);
const SELDOM: Duration = Duration::from_millis(100);
/// Out for one look may be a hand that trembles at the edge.
const AWAY: u32 = 2;

/// What to do after a look.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Then {
    /// Look again in so long.
    Waits(Duration),
    /// The pointer calls the island.
    Calls,
    /// It has gone: the strip takes the mouse again.
    Gone,
}

/// The pointer at the strip, from when it comes until it goes.
#[derive(Debug)]
pub struct Visit {
    below: Below,
    /// Where it came to rest, and since when.
    rests: Option<(Pair, Instant)>,
    /// The button was down at the last look.
    pressed: bool,
    /// It doesn't call any more before it has been away.
    spent: bool,
    away: u32,
}

impl Visit {
    /// `by_itself`: the strip came while the pointer lay there already. That is nobody who calls.
    pub fn new(below: Below, by_itself: bool) -> Visit {
        Visit { below, rests: None, pressed: false, spent: by_itself, away: 0 }
    }

    /// One look: where the pointer is, from the middle of the strip and in the page's pixels (none: no longer on
    /// it), and whether a button is down.
    pub fn look(&mut self, at: Option<Pair>, pressed: bool, now: Instant) -> Then {
        let first = self.rests.is_none();
        let Some(at) = at else {
            self.away += 1;
            // Whoever comes back starts resting anew.
            self.rests = self.rests.map(|(was, _)| (was, now));
            return if self.away >= AWAY { Then::Gone } else { Then::Waits(OFTEN) };
        };
        self.away = 0;
        // A hand that comes with the button down carries something; one that lets go has clicked something.
        self.spent |= (first && pressed) || (self.pressed && !pressed);
        self.pressed = pressed;
        if self.spent {
            return Then::Waits(SELDOM);
        }
        if self.below == Below::Nothing {
            return Then::Calls;
        }
        let since = match self.rests {
            Some((was, since)) if (at.0 - was.0).hypot(at.1 - was.1) < STILL => since,
            _ => {
                self.rests = Some((at, now));
                now
            }
        };
        if at.0.abs() > MIDDLE {
            return Then::Waits(SELDOM);
        }
        if now.duration_since(since) >= RESTS {
            return Then::Calls;
        }
        Then::Waits(OFTEN)
    }
}

/// The same in a Wayland session, where only its coming is told: how often in a row it was still there when the
/// strip took the mouse again.
#[derive(Debug, Default)]
pub struct Slices {
    last: Option<(Pair, Instant)>,
    times: u32,
}

/// Still there is told within a frame or two; what comes later is somebody who has come anew.
const AT_ONCE: Duration = Duration::from_millis(120);

impl Slices {
    /// The pointer is told of, at `at` from the middle of the strip. Whether it has rested there long enough.
    pub fn told(&mut self, at: Pair, below: Below, now: Instant) -> bool {
        let still = self.last.is_some_and(|(was, when)| {
            now.duration_since(when) < SLICE + AT_ONCE && (at.0 - was.0).hypot(at.1 - was.1) < STILL
        });
        // GTK and the page both say that it has come: that is one slice, and not the next one.
        if still && below != Below::Nothing && self.last.is_some_and(|(_, when)| now.duration_since(when) < SLICE / 2) {
            return false;
        }
        self.times = if still { self.times + 1 } else { 0 };
        self.last = Some((at, now));
        let enough = RESTS.as_millis().div_ceil(SLICE.as_millis()) as u32;
        let calls = below == Below::Nothing || (at.0.abs() <= MIDDLE && self.times >= enough);
        if calls {
            *self = Slices::default();
        }
        calls
    }
}

// ── On the screen ────────────────────────────────────────────────────────────

/// Somebody looks after the pointer there.
static LOOKED_AFTER: AtomicBool = AtomicBool::new(false);
/// Whatever becomes of whoever looks, it takes the mouse again.
static SOLID: Later = Later::new("strip-solid", SLICE, |app| lets_through(app, false));
static SLICES: Mutex<Slices> = Mutex::new(Slices { last: None, times: 0 });

/// A pointer that lies where the strip has just come was there before it: nobody has called.
const COMES: Duration = Duration::from_millis(400);
/// The pointer may be this far out, in the page's pixels, and is still there.
const LOOSE: f64 = 3.0;

fn lets_through(app: &AppHandle, on: bool) {
    let handle = app.clone();
    let _ = busy::on_main(app, "strip::lets_through", move || {
        island::strip_lets_through(&handle, &handle.state::<Shared>().gate, on);
    });
}

/// The pointer has come to the window of the hidden island. Linux and macOS say so themselves (`island.rs`,
/// `mac_track.rs`), on Windows the page does. On the main thread, so that the strip is out of the way at once.
pub fn arrived(app: &AppHandle, at: Option<Pair>) {
    if !app.state::<Shared>().gate.is_collapsed() || LOOKED_AFTER.swap(true, Ordering::SeqCst) {
        return;
    }
    // Before the first word of it, so that no word is without its end.
    SOLID.poke(app);
    lets_through(app, true);
    let handle = app.clone();
    let started = std::thread::Builder::new().name("strip".into()).spawn(move || {
        let calls = looks_after(&handle, at);
        LOOKED_AFTER.store(false, Ordering::SeqCst);
        if calls {
            let _ = handle.emit_to(island::WINDOW_LABEL, "strip-called", ());
        }
    });
    if started.is_err() {
        LOOKED_AFTER.store(false, Ordering::SeqCst);
    }
}

/// The page has seen it coming (Windows; elsewhere this is the second word of it).
#[tauri::command]
pub fn strip_entered(app: AppHandle) {
    arrived(&app, None);
}

/// Where the pointer is, from the middle of the strip in the page's pixels; none when it isn't there.
fn on_strip(origin: Origin, (w, h): Size, pointer: Pair) -> Option<Pair> {
    let (x, y) = island::pointer_in(origin, pointer);
    let there = (-LOOSE..w + LOOSE).contains(&x) && (-LOOSE..h + LOOSE).contains(&y);
    there.then_some((x - w / 2.0, y))
}

/// Stays with the pointer until it has gone, or calls: whether it does.
fn looks_after(app: &AppHandle, at: Option<Pair>) -> bool {
    let gate = app.state::<Shared>().gate.clone();
    let Some(origin) = island::window(app).and_then(|win| island::origin(&win)) else { return false };
    let put = island::put_at();
    let by_itself = put.is_some_and(|at| at.elapsed() < COMES);
    let strip = (gate.strip().w, gate.strip().h);
    let below = what_lies_below(app, origin, strip);
    let Some(hand) = hold::Hand::new(false) else {
        // Nobody can say where it is: the strip takes the mouse again after its slice, and hears of it anew.
        let zoom = crate::zoom::island();
        let at = at.map_or((0.0, 0.0), |at| (at.0 / zoom - strip.0 / 2.0, at.1 / zoom));
        let mut slices = SLICES.lock().unwrap_or_else(PoisonError::into_inner);
        return !by_itself && slices.told(at, below, Instant::now());
    };
    let (mut visit, mut asked) = (Visit::new(below, by_itself), Instant::now());
    // It comes out by itself, or is put somewhere else: then this strip is no more.
    while gate.is_collapsed() && island::put_at() == put {
        let Some((pointer, pressed)) = hand.hand() else { break };
        match visit.look(on_strip(origin, strip, pointer), pressed, Instant::now()) {
            Then::Waits(wait) => {
                if asked.elapsed() > SLICE / 3 {
                    asked = Instant::now();
                    SOLID.poke(app);
                }
                std::thread::sleep(wait);
            }
            Then::Calls => return true,
            Then::Gone => break,
        }
    }
    lets_through(app, false);
    false
}

/// What lies below the pill that would come out of this strip.
fn what_lies_below(app: &AppHandle, origin: Origin, (w, h): Size) -> Below {
    if way::is_unseen() {
        return Below::Nothing;
    }
    let k = origin.per_css;
    let strip = (origin.x, origin.y, w * k, h * k);
    let middle = (strip.0 + strip.2 / 2.0, strip.1 + strip.3 / 2.0);
    let displays = crate::buddy::displays(app);
    let on = displays
        .iter()
        .map(|d| d.whole)
        .find(|a| middle.0 >= a.x && middle.0 < a.x + a.w && middle.1 >= a.y && middle.1 < a.y + a.h);
    let Some(on) = on else { return Below::Nothing };
    let cling = app.state::<Shared>().gate.seat().cling;
    let pill = place::out_of(strip, cling, (way::PILL.0 * k, way::PILL.1 * k));
    let k = if crate::buddy::IN_POINTS { 1.0 } else { on.scale };
    way::below(&desk::panes(), pill, (on.x, on.y, on.w, on.h), k)
}

#[cfg(test)]
mod tests {
    use super::*;

    const STRIP: Size = (240.0, 6.0);

    /// A visit in steps of 16 ms: what each look finds, until something other than waiting comes of it.
    fn visit(below: Below, looks: impl Iterator<Item = (Option<Pair>, bool)>) -> (Then, u128) {
        let (mut visit, start) = (Visit::new(below, false), Instant::now());
        let mut now = start;
        for (at, pressed) in looks {
            match visit.look(at, pressed, now) {
                Then::Waits(_) => now += Duration::from_millis(16),
                other => return (other, (now - start).as_millis()),
            }
        }
        (Then::Waits(Duration::ZERO), (now - start).as_millis())
    }

    fn ever<T: Copy>(value: T) -> impl Iterator<Item = T> {
        std::iter::repeat_n(value, 400)
    }

    #[test]
    fn the_strip_is_a_little_wider_than_it_looks() {
        // Put at 840, on a display where a page pixel is two of the screen's.
        let origin = Origin { x: 840.0, y: 0.0, per_css: 2.0 };
        assert_eq!(on_strip(origin, STRIP, (840.0 + 240.0, 4.0)), Some((0.0, 2.0)));
        assert_eq!(on_strip(origin, STRIP, (840.0, 0.0)), Some((-120.0, 0.0)));
        assert!(on_strip(origin, STRIP, (840.0 + 240.0, 16.0)).is_some(), "8 px down: 6 and a trembling hand");
        assert!(on_strip(origin, STRIP, (840.0 + 240.0, 20.0)).is_none());
        assert!(
            on_strip(origin, STRIP, (840.0 - 10.0, 0.0)).is_none()
                && on_strip(origin, STRIP, (840.0 + 490.0, 0.0)).is_none()
        );
    }

    #[test]
    fn over_the_desktop_it_comes_at_a_touch_as_ever() {
        assert_eq!(visit(Below::Nothing, ever((Some((100.0, 2.0)), false))), (Then::Calls, 0));
    }

    #[test]
    fn over_tabs_the_pointer_has_to_rest() {
        let (then, after) = visit(Below::End, ever((Some((10.0, 2.0)), false)));
        assert_eq!(then, Then::Calls);
        assert!((500..540).contains(&after), "{after} ms");
        // A hand is never quite still.
        let trembles = (0..400).map(|i| (Some((10.0 + f64::from(i % 3), 2.0)), false));
        assert_eq!(visit(Below::End, trembles).0, Then::Calls);
    }

    #[test]
    fn who_slides_along_the_tabs_calls_nothing() {
        // 60 px a second is slow.
        let slides = (0..400).map(|i| (Some((-100.0 + f64::from(i) * 0.96, 1.0)), false));
        assert!(matches!(visit(Below::End, slides).0, Then::Waits(_)));
    }

    #[test]
    fn beside_the_middle_it_is_somebody_s_tab() {
        assert!(matches!(visit(Below::End, ever((Some((90.0, 1.0)), false))).0, Then::Waits(_)));
    }

    #[test]
    fn a_click_is_the_tab_s_and_nothing_comes_after_it() {
        // It rests for 0.2 s, clicks for 0.1 s, and goes on lying there.
        let clicks = (0..400).map(|i| (Some((0.0, 1.0)), (12..18).contains(&i)));
        assert!(matches!(visit(Below::End, clicks).0, Then::Waits(_)));
        // Once it has been away, it is somebody new (`Gone`, and the next visit).
        let leaves = (0..400).map(|i| ((i < 30).then_some((0.0, 1.0)), (12..18).contains(&i)));
        assert_eq!(visit(Below::End, leaves).0, Then::Gone);
    }

    #[test]
    fn who_holds_the_line_down_means_the_line() {
        let holds = (0..400).map(|i| (Some((0.0, 1.0)), i >= 6));
        let (then, after) = visit(Below::End, holds);
        assert_eq!(then, Then::Calls);
        assert!((500..540).contains(&after), "as long as resting, not twice: {after} ms");
    }

    #[test]
    fn a_hand_that_carries_something_calls_nothing() {
        assert!(matches!(visit(Below::Nothing, ever((Some((0.0, 1.0)), true))).0, Then::Waits(_)));
    }

    #[test]
    fn a_strip_that_comes_under_a_resting_pointer_is_called_by_nobody() {
        let (mut visit, start) = (Visit::new(Below::End, true), Instant::now());
        for i in 0..200 {
            let now = start + Duration::from_millis(16 * i);
            assert!(matches!(visit.look(Some((0.0, 1.0)), false, now), Then::Waits(_)));
        }
    }

    #[test]
    fn a_tremble_over_the_edge_is_no_leaving() {
        let (mut visit, now) = (Visit::new(Below::End, false), Instant::now());
        assert_eq!(visit.look(Some((0.0, 5.0)), false, now), Then::Waits(OFTEN));
        assert_eq!(visit.look(None, false, now), Then::Waits(OFTEN));
        assert_eq!(visit.look(Some((0.0, 5.0)), false, now), Then::Waits(OFTEN));
        assert_eq!(visit.look(None, false, now), Then::Waits(OFTEN));
        assert_eq!(visit.look(None, false, now), Then::Gone);
    }

    #[test]
    fn in_a_wayland_session_it_rests_for_as_long() {
        let (mut slices, start) = (Slices::default(), Instant::now());
        let mut tell = |ms: u64, x: f64| slices.told((x, 1.0), Below::End, start + Duration::from_millis(ms));
        assert!(!tell(0, 0.0) && !tell(260, 1.0));
        assert!(tell(520, 0.0), "the second slice makes the half second");
        // Moved on, or come back later: that is a new beginning.
        assert!(!tell(600, 0.0) && !tell(860, 30.0) && !tell(1120, 30.0));
        assert!(!tell(3000, 30.0) && !tell(3260, 30.0));
        assert!(tell(3520, 30.0));
        assert!([5000, 5012, 5262, 5275].iter().all(|ms| !tell(*ms, 0.0)), "told twice each time, it takes as long");
        assert!(tell(5524, 0.0));
        assert!(slices.told((100.0, 1.0), Below::Nothing, start), "over the desktop at once");
    }
}
