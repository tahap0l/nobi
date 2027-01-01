//! It sits on a window. Put or thrown onto the upper edge of one it stays there, rides along when that is
//! moved, and falls when it goes: onto the next one below it, or to the floor. Nothing is set for that in
//! Settings; putting it there is the setting.
//!
//! Its place in settings.json stays the last one in the open, for after a restart the windows are
//! elsewhere. Programs that draw through Wayland can't be seen from here, so in such a session it sits on
//! none: on some windows and not on others would look broken.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter};

use crate::buddy::{self, Pair, LABEL};
use crate::desk::{self, Pane, Rect};
use crate::later::Later;
use crate::ledge::{self, Body, Ledge, BUTTONS_LEFT};
use crate::{fling, hold, presence, stand, stroll, talk};

struct Seat {
    /// The window it sits on, and its feet from that one's left side.
    on: u64,
    dx: f64,
    /// It came here by itself, and goes home with its next stroll.
    visits: bool,
    /// None: it is away from it for a moment, and comes back.
    ride: Option<Ride>,
}

/// What is known of its window while it sits there.
#[derive(Clone, Copy)]
struct Ride {
    /// Where that was at the last word of it, when it had moved last, and how fast it goes (a second).
    at: Rect,
    moved: Instant,
    pace: Pair,
    /// When the page heard of that last.
    told: Instant,
    /// Since when there is nothing under its feet.
    air: Option<Instant>,
}

static SEAT: Mutex<Option<Seat>> = Mutex::new(None);
/// Another seat, or none: whoever still tells of the last one has said enough.
static TURN: AtomicU64 = AtomicU64::new(0);

/// A window that goes further than this at once, in the mascot's heights, was made as large as the screen or
/// thrown against a side of it: nobody rides along with that.
const JUMP: f64 = 2.5;
/// Pulled away faster than this, in logical pixels a second, it loses hold.
const HOLDS: f64 = 2_500.0;
/// So long it hangs in the air and looks down before it falls.
const HANGS: Duration = Duration::from_millis(650);
static HANGING: Later = Later::new("mascot-air", Duration::from_millis(700), look);
/// Let go of a little too low, it is up on its edge in this time.
const UP: Duration = Duration::from_millis(110);
/// The page leans it as it goes, and needs to hear no more often than this how fast that is.
const TELLS: Duration = Duration::from_millis(30);

fn seat() -> MutexGuard<'static, Option<Seat>> {
    SEAT.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The windows there are to sit on, the front one first.
pub fn panes() -> Vec<Pane> {
    if cfg!(target_os = "linux") && std::env::var_os("WAYLAND_DISPLAY").is_some() {
        return Vec::new();
    }
    desk::panes()
}

/// What there is to stand on for somebody with their feet at `foot`: the floor of that display, first of
/// all, and the windows on it. None at all where there is no display.
pub fn ledges(app: &AppHandle, foot: Pair, body: Body) -> Vec<Ledge> {
    stand::room(app, foot).map_or_else(Vec::new, |room| ledge::ledges(&panes(), room, body, BUTTONS_LEFT))
}

/// It has a window to sit on, even if it is away from it for a moment.
pub fn is_seated() -> bool {
    seat().is_some()
}

/// It went there by itself.
pub fn visits() -> bool {
    seat().as_ref().is_some_and(|seat| seat.visits)
}

/// The window it sits on, by its number.
pub fn sits_on() -> Option<u64> {
    seat().as_ref().map(|seat| seat.on)
}

/// The window a hand has put it on, and its feet from that one's left side.
pub fn put_on() -> Option<(u64, f64)> {
    seat().as_ref().filter(|seat| !seat.visits).map(|seat| (seat.on, seat.dx))
}

/// It gets up: a hand takes it, or it goes somewhere. Answers whether a hand had put it there.
pub fn rise() -> bool {
    TURN.fetch_add(1, Ordering::SeqCst);
    seat().take().is_some_and(|seat| !seat.visits)
}

/// It is away for a moment, out of sight or out of the island's way.
pub fn leaves() {
    TURN.fetch_add(1, Ordering::SeqCst);
    if let Some(seat) = seat().as_mut() {
        seat.ride = None;
    }
}

/// The place it has there, the top-left of a window that fits it, for one that is away for a moment. None
/// when it has none, or nobody can sit there any more.
pub fn place(app: &AppHandle) -> Option<Pair> {
    let (on, dx) = seat().as_ref().map(|seat| (seat.on, seat.dx))?;
    place_on(app, on, dx)
}

/// The same for the window `on`, its feet `dx` from that one's left side.
pub fn place_on(app: &AppHandle, on: u64, dx: f64) -> Option<Pair> {
    let at = panes().into_iter().find(|pane| pane.id == on)?.at;
    let (foot, (_, body)) = ((at.0 + dx, at.1), stand::body()?);
    if ledge::is_under(&ledges(app, foot, body), on, foot) {
        stand::over(foot)
    } else {
        None
    }
}

/// Back to its window, at once. False when it has none any more.
pub fn again(app: &AppHandle) -> bool {
    let place = place(app);
    let Some((on, visits)) = seat().as_ref().map(|seat| (seat.on, seat.visits)) else { return false };
    let Some(foot) = place.and_then(stand::foot) else {
        rise();
        return false;
    };
    sit(app, on, foot, visits);
    true
}

/// It sits on the window `on` from now on, its feet at `foot`.
pub fn sit(app: &AppHandle, on: u64, foot: Pair, visits: bool) {
    let Some((_, body)) = stand::body() else { return };
    let is_there = |pane: &Pane| {
        let (from, to) = (pane.at.0 - 2.0, pane.at.0 + pane.at.2 + 2.0);
        pane.id == on && (pane.at.1 - foot.1).abs() < 0.3 * body.tall && foot.0 > from && foot.0 < to
    };
    let Some(pane) = panes().into_iter().find(is_there) else {
        // It has gone while the mascot was on its way there.
        rise();
        return fling::fling(app, (0.0, 0.0), false);
    };
    let turn = TURN.fetch_add(1, Ordering::SeqCst) + 1;
    let now = Instant::now();
    let ride = Ride { at: pane.at, moved: now, pace: (0.0, 0.0), told: now, air: None };
    *seat() = Some(Seat { on, dx: foot.0 - pane.at.0, visits, ride: Some(ride) });
    if let Some(corner) = stand::over((foot.0, pane.at.1)) {
        stand::put(app, corner, crate::current(app).buddy_size, "");
    }
    let handle = app.clone();
    let rides = move || desk::ride(on, pane.owner, |at| rode(&handle, turn, at));
    let _ = std::thread::Builder::new().name("mascot-ride".into()).spawn(rides);
    desk::changed(app);
    stroll::was_put(app);
}

/// Let go of where it stands now: whether it was meant to sit on a window there. Then it does. On the main thread.
pub fn put(app: &AppHandle) -> bool {
    let (Some(win), Some((foot, body))) = (buddy::window(app), stand::body()) else { return false };
    let Some(edge) = ledge::meant(&ledges(app, foot, body), foot, body.tall) else { return false };
    let Some(on) = edge.on else { return false };
    presence::in_the_open(app);
    let to = (foot.0.clamp(edge.x0, edge.x1), edge.y);
    if hold::is_still(app) {
        sit(app, on, to, false);
    } else if edge.y > foot.1 + 2.0 {
        fling::fling(app, (0.0, 0.0), true);
    } else {
        let handle = app.clone();
        stroll::through(win, vec![foot, to], UP, move |cut| {
            if cut.is_none() {
                sit(&handle, on, to, false);
            }
        });
    }
    true
}

impl Ride {
    /// Its window is at `at` now, so many seconds after the last word: where the feet are that were `dx` from
    /// its left side, and their new `dx`. None when nobody rides along with that.
    fn goes(&mut self, at: Rect, dx: f64, took: f64, body: Body, left: bool) -> Option<(Pair, f64)> {
        let mut by = (at.0 - self.at.0, at.1 - self.at.1);
        let mut dx = dx;
        // Pulled at its left side, the window grows or shrinks there, and whoever stands on it stays.
        if (at.2 - self.at.2).abs() > 0.5 {
            dx -= by.0;
            by.0 = 0.0;
        }
        self.at = at;
        if by.0.hypot(by.1) > JUMP * body.tall {
            return None;
        }
        self.pace = (follow(self.pace.0, by.0, took), follow(self.pace.1, by.1, took));
        // A window that has become narrower takes its place away: it moves up.
        let (from, to) = ledge::free_of_buttons(at, body.wide, left);
        dx = dx.min(to - at.0).max(from - at.0);
        Some(((at.0 + dx, at.1), dx))
    }
}

/// The pace after a step `by` that took so many seconds: one odd step says little.
fn follow(was: f64, by: f64, took: f64) -> f64 {
    let took = took.clamp(0.010, 0.250);
    was + (1.0 - (-took / 0.038).exp()) * (by / took - was)
}

/// Word of its window: `at` is its place now, none when it can't be seen. False: it sits there no more.
fn rode(app: &AppHandle, turn: u64, at: Option<Rect>) -> bool {
    if TURN.load(Ordering::SeqCst) != turn {
        return false;
    }
    let (Some((_, body)), Some(win)) = (stand::body(), buddy::window(app)) else { return true };
    let Some(at) = at else {
        desk::changed(app);
        return true;
    };
    let now = Instant::now();
    let (foot, pace, tells) = {
        let mut seat = seat();
        let Some(sits) = seat.as_mut() else { return false };
        let Some(ride) = sits.ride.as_mut() else { return false };
        if at == ride.at {
            return true;
        }
        let took = now.duration_since(ride.moved).as_secs_f64();
        ride.moved = now;
        let Some((foot, dx)) = ride.goes(at, sits.dx, took, body, BUTTONS_LEFT) else {
            drop(seat);
            desk::changed(app);
            return true;
        };
        sits.dx = dx;
        let tells = now.duration_since(ride.told) >= TELLS;
        if tells {
            ride.told = now;
        }
        (foot, ride.pace, tells)
    };
    if !presence::is_out() || stroll::is_on() {
        return true;
    }
    let Some(there) = stand::ride(app, &win, foot) else { return true };
    if there.0 != foot.0 {
        // The side of the screen holds it back while its window goes on.
        if let Some(sits) = seat().as_mut().filter(|sits| sits.ride.is_some()) {
            sits.dx += there.0 - foot.0;
        }
    }
    if tells {
        let _ = app.emit_to(LABEL, "buddy-ride", (pace.0 / body.wide, pace.1 / body.tall));
    }
    if pace.0.hypot(pace.1) > HOLDS * stand::scale() && !talk::is_open() {
        rise();
        fling::fling(app, (0.45 * pace.0, 0.3 * pace.1 - 5.0 * body.tall), false);
        return false;
    }
    true
}

/// Something about the windows has changed (`desk.rs`): is its own one still under it?
pub fn look(app: &AppHandle) {
    let sits = seat().as_ref().and_then(|seat| seat.ride.map(|ride| (seat.on, ride.air)));
    let (Some((on, air)), Some((foot, body))) = (sits, stand::body()) else { return };
    if !presence::is_out() || stroll::is_on() {
        return;
    }
    let holds = ledge::is_under(&ledges(app, foot, body), on, foot);
    // While somebody talks with it, it stays where it is.
    let waits = !holds && talk::is_open();
    let since = if holds || waits { None } else { Some(air.unwrap_or_else(Instant::now)) };
    if let Some(ride) = seat().as_mut().filter(|seat| seat.on == on).and_then(|seat| seat.ride.as_mut()) {
        ride.air = since;
    }
    if air.is_some() != since.is_some() {
        let _ = app.emit_to(LABEL, "buddy-air", since.is_some());
    }
    if waits || since.is_some_and(|since| since.elapsed() < HANGS) {
        return HANGING.poke(app);
    }
    if holds {
        return;
    }
    rise();
    fling::fling(app, (0.0, 0.0), false);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ledge::tests::OWL;

    fn ride(at: Rect) -> Ride {
        let now = Instant::now();
        Ride { at, moved: now, pace: (0.0, 0.0), told: now, air: None }
    }

    #[test]
    fn it_goes_where_its_window_goes() {
        let mut ride = ride((100.0, 300.0, 800.0, 500.0));
        assert_eq!(ride.goes((116.0, 304.0, 800.0, 500.0), 200.0, 0.016, OWL, false), Some(((316.0, 304.0), 200.0)));
        assert!(ride.pace.0 > 0.0 && ride.pace.1 > 0.0, "{:?}", ride.pace);
        assert_eq!(ride.goes((900.0, 0.0, 800.0, 500.0), 200.0, 0.016, OWL, false), None, "thrown against a side");
        assert_eq!(ride.at.0, 900.0, "and from there it goes on");
    }

    #[test]
    fn a_window_pulled_at_one_side_leaves_it_where_it_is() {
        let start = (100.0, 300.0, 800.0, 500.0);
        let foot = |at: Rect, dx: f64| ride(start).goes(at, dx, 0.016, OWL, false).unwrap().0;
        assert_eq!(foot((60.0, 300.0, 840.0, 500.0), 200.0), (300.0, 300.0), "wider to the left");
        assert_eq!(foot((100.0, 300.0, 900.0, 500.0), 200.0), (300.0, 300.0), "wider to the right");
        assert_eq!(foot((250.0, 300.0, 650.0, 500.0), 100.0), (250.0, 300.0), "it is moved up by the left side");
        assert_eq!(foot((100.0, 300.0, 500.0, 500.0), 600.0).0, 600.0 - 115.2, "and by the buttons on the right");
        assert_eq!(foot((100.0, 260.0, 800.0, 540.0), 200.0), (300.0, 260.0), "with the upper edge it goes up");
    }

    #[test]
    fn one_odd_step_makes_no_pace() {
        let steps = |start: f64, n: usize, by: f64, took: f64| (0..n).fold(start, |pace, _| follow(pace, by, took));
        assert!((steps(0.0, 30, 16.0, 0.016) - 1000.0).abs() < 1.0, "a pixel a millisecond");
        assert!(follow(0.0, 60.0, 0.001) < HOLDS, "a step that came late, with the next one right behind it");
        for took in [0.012, 0.016, 0.033] {
            let n = (0.1 / took) as usize;
            assert!(steps(0.0, n, 3500.0 * took, took) > HOLDS, "a tenth of a second at 3500, a look every {took} s");
            assert!(steps(0.0, 60, 2200.0 * took, took) < HOLDS, "a quick hand, for as long as it likes");
        }
        assert!(steps(1500.0, 8, 0.0, 0.016) < 60.0, "and it comes to rest soon");
    }
}
