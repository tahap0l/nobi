//! Where the desktop mascot stands, and how big its window is.
//!
//! What stays put is its feet: the line it stands on, a little above the
//! window's bottom edge. While its size is being changed the window has room for
//! the biggest mascot there is, and the page draws the size asked for: every
//! step is only a drawing, and nothing on the way waits for a window to be made
//! bigger. Left alone for a moment, the window is fitted to the mascot again.
//! Near a side of the screen a big mascot stands a little further in than a
//! small one; made small again it is back where it was.
//!
//! Nobi remembers where it put the window instead of asking the system, which
//! answers late and, under some window managers, says something else on the
//! way. A window that is found elsewhere once all has been still for a moment
//! was taken there: that is where the mascot lives from then on.

use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, WebviewWindow};

use crate::buddy::{self, size_for, Area, Pair, BODY, GROUND, LABEL, W};
use crate::desk::Rect;
use crate::later::Later;
use crate::ledge::Body;
use crate::presence::Display;
use crate::settings::BUDDY_SIZE;

/// The window has room for the biggest mascot until its size has been left alone for this long.
static FIT: Later = Later::new("mascot-fit", Duration::from_millis(450), fit);
/// A place the window is found at counts once it has been still for this long.
static FOUND: Later = Later::new("mascot-place", Duration::from_millis(700), found);

/// Closer than this to where it was put, it is where it was put: a system that
/// scales coordinates gives them back a little off.
const CLOSE: f64 = 2.5;

/// While its window changes its size the page shows nothing: what it drew last
/// would be seen in the wrong place until it has drawn again. It is told this
/// long before, a few frames.
const HUSH: Duration = Duration::from_millis(50);

/// The mascot on the screen. All lengths in the unit places are saved in.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Stand {
    /// The middle of its feet where it was put, and how big it was there, in percent.
    foot: Pair,
    first: u32,
    /// How big it is now.
    percent: u32,
    /// The side of the screen it hides behind: -1 left, 1 right, 0 in the open.
    side: i32,
    /// The display it stands on, without its taskbar or panels.
    screen: Area,
    /// What a logical pixel is long there.
    k: f64,
    /// Its window: the top-left, and how big a mascot there is room for.
    corner: Pair,
    room: u32,
}

/// The size of a window that fits a mascot of so many percent.
fn size(percent: u32, k: f64) -> Pair {
    let (w, h) = size_for(percent);
    ((w * k).round(), (h * k).round())
}

/// How far down in it the mascot stands.
fn ground(percent: u32, k: f64) -> f64 {
    size(percent, k).1 - (GROUND * f64::from(percent) / 100.0 * k).round()
}

/// `v`, but in `low..=high`; in the middle when that is no room at all.
fn within(v: f64, low: f64, high: f64) -> f64 {
    if low > high {
        (low + high) / 2.0
    } else {
        v.clamp(low, high)
    }
}

fn close(a: Pair, b: Pair) -> bool {
    (a.0 - b.0).abs() <= CLOSE && (a.1 - b.1).abs() <= CLOSE
}

impl Stand {
    /// A mascot of `percent` in a window that fits it, with its top-left at `corner`.
    fn at(corner: Pair, percent: u32, side: i32, screen: Area, k: f64) -> Stand {
        let foot = (corner.0 + size(percent, k).0 / 2.0, corner.1 + ground(percent, k));
        Stand { foot, first: percent, percent, side, screen, k, corner, room: percent }
    }

    /// The middle of its feet: where it was put, unless it has grown so big
    /// since that the side of the screen would cut it off there. As far over
    /// the side as it was put it may be.
    fn stands(&self) -> Pair {
        let (a, right, bottom) = (self.screen, self.screen.x + self.screen.w, self.screen.y + self.screen.h);
        let (own, was) = (size(self.percent, self.k), size(self.first, self.k));
        if self.side != 0 {
            let x = if self.side < 0 { a.x + own.0 / 2.0 } else { right - own.0 / 2.0 };
            return (x, self.foot.1);
        }
        let (above, above_was) = (ground(self.percent, self.k), ground(self.first, self.k));
        let (below, below_was) = (own.1 - above, was.1 - above_was);
        let left = a.x.min(self.foot.0 - was.0 / 2.0);
        let right = right.max(self.foot.0 + was.0 / 2.0);
        let top = a.y.min(self.foot.1 - above_was);
        let bottom = bottom.max(self.foot.1 + below_was);
        (within(self.foot.0, left + own.0 / 2.0, right - own.0 / 2.0), within(self.foot.1, top + above, bottom - below))
    }

    /// The top-left of a window that fits it.
    fn own_corner(&self) -> Pair {
        let foot = self.stands();
        ((foot.0 - size(self.percent, self.k).0 / 2.0).round(), foot.1 - ground(self.percent, self.k))
    }

    /// The same mascot in a window that fits it.
    fn fitted(&self) -> Stand {
        Stand { corner: self.own_corner(), room: self.percent, ..*self }
    }

    /// The same mascot in a window with room for the biggest there is, all of
    /// it on the screen: some window managers push one that isn't back there.
    fn roomy(&self) -> Stand {
        let (a, most, foot) = (self.screen, BUDDY_SIZE.1, self.stands());
        let (w, h) = size(most, self.k);
        let corner = (
            within(foot.0 - w / 2.0, a.x, a.x + a.w - w).round(),
            within(foot.1 - ground(most, self.k), a.y, a.y + a.h - h).round(),
        );
        Stand { corner, room: most, ..*self }
    }

    /// Where in its window a point of the screen is, in logical pixels.
    fn inside(&self, point: Pair) -> Pair {
        ((point.0 - self.corner.0) / self.k, (point.1 - self.corner.1) / self.k)
    }
}

/// What the page has to know to draw it (`buddy-stand`).
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
struct Told {
    percent: u32,
    /// Where in the window its feet are, in logical pixels.
    x: f64,
    y: f64,
    /// The window it is so in.
    width: f64,
    height: f64,
    /// Where in that window its feet were until now, for one that grows or
    /// shrinks; none for one that is put somewhere.
    was: Option<Pair>,
    /// The window is about to change: nothing is to be seen until `buddy-there`.
    hush: bool,
}

fn told(to: &Stand, was: Option<&Stand>, hush: bool) -> Told {
    let ((x, y), (width, height)) = (to.inside(to.stands()), size_for(to.room));
    Told { percent: to.percent, x, y, width, height, was: was.map(|was| to.inside(was.stands())), hush }
}

/// The mascot as it was put last.
static NOW: Mutex<Option<Stand>> = Mutex::new(None);

fn now() -> Option<Stand> {
    *NOW.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Runs `what` on the main thread: a window that changes its size there and its
/// place a moment later is seen to jump.
fn on_main(app: &AppHandle, what: impl FnOnce(&AppHandle, &WebviewWindow) + Send + 'static) {
    let handle = app.clone();
    let _ = crate::busy::on_main(app, "stand::on_main", move || {
        if let Some(win) = buddy::window(&handle) {
            what(&handle, &win);
        }
    });
}

fn bounds(win: &WebviewWindow, to: &Stand) {
    buddy::bounds(win, to.corner, size(to.room, to.k), size_for(to.room));
}

/// Puts the mascot and its window as `to` has them. `grown`: it is the same
/// mascot, bigger or smaller than before. On the main thread.
fn set(app: &AppHandle, win: &WebviewWindow, to: Stand, grown: bool) {
    let was = NOW.lock().unwrap_or_else(PoisonError::into_inner).replace(to);
    // Whether what is on the screen now would be in the wrong place in the new window.
    let shifts = was
        .is_some_and(|was| was.room != to.room || (grown && !close(was.inside(was.stands()), to.inside(was.stands()))));
    let hush = shifts && crate::presence::is_out();
    let _ = app.emit_to(LABEL, "buddy-stand", told(&to, was.as_ref().filter(|_| grown), hush));
    if !hush {
        bounds(win, &to);
        return;
    }
    let handle = app.clone();
    let started = std::thread::Builder::new().name("mascot-room".into()).spawn(move || {
        std::thread::sleep(HUSH);
        on_main(&handle, |app, win| {
            // As it is wanted by now: something else may have been asked for meanwhile.
            if let Some(now) = now() {
                bounds(win, &now);
            }
            let _ = app.emit_to(LABEL, "buddy-there", ());
        });
    });
    if started.is_err() {
        bounds(win, &to);
        let _ = app.emit_to(LABEL, "buddy-there", ());
    }
}

/// Puts a mascot of `percent` at `corner` (the top-left of a window that fits it).
pub fn put(app: &AppHandle, corner: Pair, percent: u32, edge: &str) {
    let side = match edge {
        "left" => -1,
        "right" => 1,
        _ => 0,
    };
    on_main(app, move |app, win| {
        if let Some((screen, k)) = buddy::screen_at(app, corner, percent) {
            set(app, win, Stand::at(corner, percent, side, screen.work, k), false);
        }
    });
}

/// Its window once more where it was put, and as large: the system has made it another size (`rescale.rs`).
pub fn again(app: &AppHandle) {
    on_main(app, |_, win| {
        if let Some(now) = now().filter(|_| !crate::hold::has_it()) {
            bounds(win, &now);
        }
    });
}

/// One step of a stroll: the window that fits it is at `corner` now, on its way in the open.
pub fn step(win: &WebviewWindow, corner: Pair) {
    {
        let mut now = NOW.lock().unwrap_or_else(PoisonError::into_inner);
        let Some(now) = now.as_mut() else { return };
        *now = Stand::at(corner, now.percent, 0, now.screen, now.k);
    }
    let _ = win.set_position(buddy::position(corner));
}

/// A step along with the window it sits on: its feet go to `foot`, or as near to it as the screen goes.
/// Answers with where they are.
pub fn ride(app: &AppHandle, win: &WebviewWindow, foot: Pair) -> Option<Pair> {
    let now = now()?;
    let (a, half) = (now.screen, BODY / W * size(now.percent, now.k).0 / 2.0);
    let near = |x: f64| (x, within(foot.1, a.y + ground(now.percent, now.k), a.y + a.h));
    let x = within(foot.0, a.x + half, a.x + a.w - half);
    if x != foot.0 {
        // Beyond the side of this display another one may go on, with a scale of its own.
        let (over_x, over_y) = (foot.0 + half * (foot.0 - x).signum(), foot.1 - 1.0);
        let holds = |a: &Area| over_x >= a.x && over_x < a.x + a.w && over_y >= a.y && over_y < a.y + a.h;
        if buddy::displays(app).iter().any(|display| holds(&display.whole)) {
            let (screen, k) = buddy::screen_at(app, corner_over(foot, now.percent, now.k), now.percent)?;
            if screen.work != now.screen {
                put(app, corner_over(foot, now.percent, k), now.percent, "");
                return Some(foot);
            }
            step(win, corner_over(near(foot.0), now.percent, now.k));
            return Some(near(foot.0));
        }
    }
    step(win, corner_over(near(x), now.percent, now.k));
    Some(near(x))
}

/// The top-left of a window that fits a mascot of `percent` with its feet at `foot`.
fn corner_over(foot: Pair, percent: u32, k: f64) -> Pair {
    ((foot.0 - size(percent, k).0 / 2.0).round(), (foot.1 - ground(percent, k)).round())
}

/// The middle of its feet, and how large it is from there, without the room its window has round it.
pub fn body() -> Option<(Pair, Body)> {
    now().map(|now| {
        (now.stands(), Body { wide: BODY / W * size(now.percent, now.k).0, tall: ground(now.percent, now.k) })
    })
}

/// The display under its feet when they are at `foot`, and what a logical pixel is long there.
fn under(displays: &[Display], foot: Pair) -> Option<(Display, f64)> {
    let holds = |a: &Area| foot.0 >= a.x && foot.0 < a.x + a.w && foot.1 > a.y && foot.1 <= a.y + a.h;
    let it = displays.iter().find(|display| holds(&display.whole))?;
    Some((*it, if buddy::IN_POINTS { 1.0 } else { it.whole.scale }))
}

/// How large it is with its feet at `foot`: that may be on another display, which has another scale.
pub fn body_at(app: &AppHandle, foot: Pair) -> Option<Body> {
    let now = now()?;
    let k = under(&buddy::displays(app), foot).map_or(now.k, |(_, k)| k);
    Some(Body { wide: BODY / W * size(now.percent, k).0, tall: ground(now.percent, k) })
}

/// Puts a mascot of `percent` down with its feet at `foot`, as large as it is on the display that is under them.
pub fn stands_at(app: &AppHandle, foot: Pair, percent: u32) {
    on_main(app, move |app, win| {
        let there = under(&buddy::displays(app), foot);
        let Some((screen, k)) = there.or_else(|| buddy::screen_at(app, over(foot)?, percent)) else { return };
        set(app, win, Stand::at(corner_over(foot, percent, k), percent, 0, screen.work, k), false);
    });
}

/// The top-left of a window that fits it, with its feet at `foot`; and the other way round.
pub fn over(foot: Pair) -> Option<Pair> {
    now().map(|now| corner_over(foot, now.percent, now.k))
}

pub fn foot(corner: Pair) -> Option<Pair> {
    now().map(|now| (corner.0 + size(now.percent, now.k).0 / 2.0, corner.1 + ground(now.percent, now.k)))
}

/// What a logical pixel is long where it stands.
pub fn scale() -> f64 {
    now().map_or(1.0, |now| now.k)
}

/// So far its toes hang over the edge it stands on, in its own widths.
const TOES: f64 = 0.055;

/// The room there is for somebody of its size with their feet at `foot`: that display without its taskbar.
/// Where there is none the floor is a little higher, or the edge of the screen would cut off the toes.
pub fn room(app: &AppHandle, foot: Pair) -> Option<Rect> {
    let now = now()?;
    let (Display { work, whole }, k) = buddy::screen_at(app, corner_over(foot, now.percent, now.k), now.percent)?;
    let is_bare = work.y + work.h > whole.y + whole.h - 1.0;
    let toes = if is_bare { (TOES * BODY * f64::from(now.percent) / 100.0 * k).round() } else { 0.0 };
    Some((work.x, work.y, work.w, work.h - toes))
}

/// A hand has carried it: it stands where the system has it now. On the main thread.
pub fn taken(app: &AppHandle) -> bool {
    let (Some(win), Some((at, _)), Some(now)) = (buddy::window(app), reported(app), now()) else { return false };
    let Some((screen, k)) = buddy::screen_at(app, at, now.percent) else { return false };
    set(app, &win, Stand::at(at, now.percent, 0, screen.work, k), false);
    true
}

/// The mascot itself, whatever room its window has just now: the top-left and
/// the size of a window that fits it.
pub fn mascot() -> Option<(Pair, Pair)> {
    now().map(|now| (now.own_corner(), size(now.percent, now.k)))
}

/// Another size: drawn at once, and the window follows when it has to.
pub fn resize(app: &AppHandle, percent: u32) {
    let percent = percent.clamp(BUDDY_SIZE.0, BUDDY_SIZE.1);
    crate::stroll::end();
    on_main(app, move |app, win| {
        let Some(was) = now() else { return };
        let to = Stand { percent, ..was };
        if percent > was.room {
            set(app, win, to.roomy(), true);
        } else if percent != was.percent {
            *NOW.lock().unwrap_or_else(PoisonError::into_inner) = Some(to);
            let _ = app.emit_to(LABEL, "buddy-stand", told(&to, Some(&was), false));
        }
    });
    FIT.poke(app);
}

/// Where the window goes that a hand carries, the pointer being `at`, with hold of it at `grip` (in shares of the
/// window). `size`: how large it is in logical pixels; `k`: what one of them is long for it now. None: it stays where it
/// is for the moment. A window has the scale of the display that shows most of it, and between two of different scale
/// it may be that in either size the other one shows more: it would go to and fro between them.
fn held(at: Pair, grip: Pair, size: Pair, k: f64, displays: &[Area]) -> Option<Pair> {
    let place = |k: f64| {
        let (w, h) = ((size.0 * k).round(), (size.1 * k).round());
        ((at.0 - grip.0 * w).round(), (at.1 - grip.1 * h).round(), w, h)
    };
    // None: two of them show as much, and nobody says what Windows makes of that.
    let scale = |(x, y, w, h): Rect| {
        let shows = |d: &Area| {
            let (across, down) = ((x + w).min(d.x + d.w) - x.max(d.x), (y + h).min(d.y + d.h) - y.max(d.y));
            across.max(0.0) * down.max(0.0)
        };
        let most = displays.iter().map(shows).fold(0.0, f64::max);
        let mut those = displays.iter().filter(|d| shows(d) >= most).map(|d| d.scale);
        // On none of them it stays as it is.
        let first = those.next().filter(|_| most > 0.0).unwrap_or(k);
        (most <= 0.0 || those.all(|other| other == first)).then_some(first)
    };
    let now = place(k);
    let next = scale(now)?;
    (next == k || scale(place(next)) == Some(next)).then_some((now.0, now.1))
}

/// A step of a window that a hand carries (`hold.rs`): `held`. On the main thread.
pub fn goes_along(win: &WebviewWindow, at: Pair, grip: Pair, displays: &[Area]) {
    let Some(now) = now() else { return };
    // On a display of another scale it is another size at once, and has to be put there anew.
    for _ in 0..2 {
        let k = win.scale_factor().unwrap_or(now.k);
        let Some(corner) = held(at, grip, size_for(now.room), k, displays) else { return };
        let (w, h) = size(now.room, k);
        if win.inner_size().is_ok_and(|is| (f64::from(is.width), f64::from(is.height)) != (w, h)) {
            let _ = win.set_size(tauri::PhysicalSize::new(w as u32, h as u32));
        }
        let _ = win.set_position(buddy::position(corner));
        if win.scale_factor().is_ok_and(|now| now == k) {
            return;
        }
    }
}

/// Fits the window to the mascot, after a change of its size or before it goes anywhere. In a hand it isn't touched:
/// put down it is made to fit anyway.
pub fn fit(app: &AppHandle) {
    if crate::hold::has_it() {
        return;
    }
    on_main(app, |app, win| {
        if let Some(now) = now().filter(|now| now.room != now.percent) {
            set(app, win, now.fitted(), true);
        }
    });
}

/// When it was shown last. As a window comes up, and only then, some window managers put one that reaches over
/// the edge of the screen back onto it; and one that stands on the floor ends below its feet.
static SHOWN: Mutex<Option<Instant>> = Mutex::new(None);
const COMES_UP: Duration = Duration::from_secs(3);
static UP: Later = Later::new("mascot-up", Duration::from_millis(120), put_back);

/// Its window has just been shown.
pub fn shown(app: &AppHandle) {
    *SHOWN.lock().unwrap_or_else(PoisonError::into_inner) = Some(Instant::now());
    UP.poke(app);
}

fn comes_up() -> bool {
    SHOWN.lock().unwrap_or_else(PoisonError::into_inner).is_some_and(|at| at.elapsed() < COMES_UP)
}

/// To where it was put, if it isn't there.
fn put_back(app: &AppHandle) {
    on_main(app, |_, win| {
        if crate::stroll::is_on() || crate::hold::has_it() {
            return;
        }
        if let (Some(now), Some(at)) = (now(), buddy::reported(win)) {
            if !close(at, now.corner) {
                let _ = win.set_position(buddy::position(now.corner));
            }
        }
    });
}

/// The system reported a move, or a new size.
pub fn moved(app: &AppHandle) {
    FOUND.poke(app);
}

/// Where the system says the mascot is: the top-left and the size of a window
/// that fits it. Right after a drag, of which only the system knows where it
/// ended. On the main thread.
pub fn reported(app: &AppHandle) -> Option<(Pair, Pair)> {
    let (at, now) = (buddy::reported(&buddy::window(app)?)?, now()?);
    let own = now.own_corner();
    Some(((own.0 + at.0 - now.corner.0, own.1 + at.1 - now.corner.1), size(now.percent, now.k)))
}

/// Everything has been still for a moment: is the window as it was put?
fn found(app: &AppHandle) {
    /// How often it was asked again to be as big as it should.
    static AGAIN: AtomicU32 = AtomicU32::new(0);
    on_main(app, |app, win| {
        if crate::stroll::is_on() || !crate::presence::is_out() || crate::hold::has_it() {
            return;
        }
        let (Some(now), Some(at)) = (now(), buddy::reported(win)) else { return };
        // Asked for quickly one after the other, the last size can get lost on the way (seen with GTK).
        let is = win.inner_size().map(|s| (f64::from(s.width), f64::from(s.height)));
        let k = if buddy::IN_POINTS { win.scale_factor().unwrap_or(1.0) } else { 1.0 };
        let (w, h) = size(now.room, now.k);
        if is.is_ok_and(|is| !close(is, (w * k, h * k))) && AGAIN.fetch_add(1, Ordering::Relaxed) < 3 {
            bounds(win, &now);
            return;
        }
        AGAIN.store(0, Ordering::Relaxed);
        if now.room != now.percent || close(at, now.corner) {
            return;
        }
        if comes_up() {
            return put_back(app);
        }
        // Taken there past the page, by the window manager (a key held and any
        // part of a window dragged): it stands in the open there.
        crate::perch::rise();
        let there = Stand::at(at, now.percent, 0, now.screen, now.k);
        *NOW.lock().unwrap_or_else(PoisonError::into_inner) = Some(there);
        crate::presence::lives_at(app, at, "");
    });
}

/// `pos`, the saved place of a mascot of `from` percent, for one of `to`.
pub fn regrown(pos: [i32; 2], from: u32, to: u32) -> [i32; 2] {
    let Some(now) = now() else { return pos };
    let at = (f64::from(pos[0]), f64::from(pos[1]));
    // On a stroll it lives somewhere else than it stands.
    let home = Some(Stand { percent: from, ..now })
        .filter(|here| close(here.own_corner(), at))
        .unwrap_or_else(|| Stand::at(at, from, now.side, now.screen, now.k));
    buddy::whole(Stand { percent: to, ..home }.own_corner())
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Area = Area { x: 0.0, y: 0.0, w: 1920.0, h: 1040.0, scale: 1.0 };

    fn screen(k: f64) -> Area {
        Area { w: 1920.0 * k, h: 1040.0 * k, scale: k, ..SCREEN }
    }

    /// Two displays side by side, the one on the right twice as fine: whoever flies onto a window there is as large as
    /// that display has it as soon as it stands, and its feet are where they came down.
    #[test]
    fn it_comes_down_by_its_feet_on_a_display_of_another_scale() {
        let one = |whole: Area| Display { whole, work: Area { h: whole.h - 40.0, ..whole } };
        let both = [one(SCREEN), one(Area { x: 1920.0, w: 3840.0, h: 2160.0, scale: 2.0, ..SCREEN })];
        let foot = (2600.0, 700.0);
        let (there, k) = under(&both, foot).unwrap();
        assert_eq!(there.whole.x, 1920.0);
        assert_eq!(k, if buddy::IN_POINTS { 1.0 } else { 2.0 });
        let stands = Stand::at(corner_over(foot, 100, 2.0), 100, 0, there.work, 2.0).stands();
        assert!((stands.0 - foot.0).abs() <= 1.0 && (stands.1 - foot.1).abs() <= 1.0, "{stands:?}");
        // The upper edge of a window at the very top of a display is still that one's.
        assert_eq!(under(&both, (1919.0, 1040.0)).unwrap().0.whole.x, 0.0);
        assert!(under(&both, (100.0, 3000.0)).is_none());
    }

    fn with(stand: &Stand, percent: u32) -> Stand {
        Stand { percent, ..*stand }
    }

    #[test]
    fn in_a_hand_it_stays_where_that_has_hold_of_it() {
        for k in [1.0, 1.25, 1.5, 2.0] {
            let all = [screen(k)];
            for (at, grip) in [((900.0, 500.0), (0.5, 0.6)), ((3.0, 7.0), (0.9, 0.2)), ((700.0, 1030.0), (0.31, 0.77))]
            {
                let corner = held(at, grip, size_for(100), k, &all).expect("there is one display");
                let (w, h) = size(100, k);
                let off = (corner.0 + grip.0 * w - at.0).hypot(corner.1 + grip.1 * h - at.1);
                assert!(off < 1.0, "{k}x: {off} from the pointer");
            }
        }
        assert_eq!(
            held((50.0, 60.0), (0.5, 0.5), (100.0, 100.0), 1.0, &[]),
            Some((0.0, 10.0)),
            "nobody knows a display"
        );
    }

    /// Windows gives a window the scale of the display that shows most of it, and with that another size.
    #[test]
    fn carried_to_a_display_of_another_scale_it_changes_once_and_not_to_and_fro() {
        let shows = |(x, w): (f64, f64)| if x + w / 2.0 > 1920.0 { 1 } else { 0 };
        for scales in [[1.0, 1.5], [1.5, 1.0], [1.25, 2.0]] {
            let [left, right] = scales;
            let all = [Area { scale: left, ..SCREEN }, Area { x: 1920.0, scale: right, ..SCREEN }];
            for grip in [0.05, 0.3, 0.5, 0.7, 0.95] {
                let (mut k, mut changes) = (left, 0);
                // Slowly over the border and on, and at each pixel it rests for a while.
                let pixels = (0..600).map(|n| 1920.0 - 300.0 + f64::from(n));
                for x in pixels.flat_map(|x| [x; 5]) {
                    let Some(corner) = held((x, 500.0), (grip, 0.5), size_for(100), k, &all) else { continue };
                    let next = scales[shows((corner.0, size(100, k).0))];
                    changes += u32::from(next != k);
                    k = next;
                }
                assert_eq!((k, changes), (right, 1), "{scales:?}, held at {grip}");
            }
        }
    }

    /// Its feet stay where they are, whatever size it goes through and
    /// whatever room its window has meanwhile.
    #[test]
    fn its_feet_stay_where_they_are() {
        for k in [1.0, 1.25, 1.5, 2.0] {
            let start = Stand::at((900.0, 500.0), 100, 0, screen(k), k);
            assert_eq!(start.own_corner(), (900.0, 500.0));
            for percent in [110, 125, 200, 130, 60, 75, 200, 100] {
                let now = with(&start, percent);
                assert_eq!(now.stands(), start.foot, "{k}x {percent} %");
                for window in [now.fitted(), now.roomy()] {
                    let (x, y) = window.inside(window.stands());
                    let (w, h) = size_for(window.room);
                    assert!((x - w / 2.0).abs() <= 1.0, "{k}x {percent} %: in the middle of its window, not at {x}");
                    let floor = h * (1.0 - GROUND / 156.0);
                    assert!((y - floor).abs() <= 1.0, "{k}x {percent} %: the page has the floor at {floor}, not {y}");
                }
            }
            assert_eq!(with(&start, 100).fitted(), start);
        }
    }

    /// In a corner of the screen: a big one stands further in, all of it to be
    /// seen; a small one is back where it was put.
    #[test]
    fn near_the_side_it_grows_inwards() {
        let start = Stand::at((1920.0 - 124.0 - 10.0, 1040.0 - 156.0 - 4.0), 100, 0, SCREEN, 1.0);
        let on_it = |s: &Stand| {
            let ((x, y), (w, h)) = (s.corner, size(s.room, 1.0));
            x >= 0.0 && y >= 0.0 && x + w <= 1920.0 && y + h <= 1040.0
        };
        for percent in [100, 130, 160, 200] {
            let now = with(&start, percent);
            assert!(on_it(&now.fitted()) && on_it(&now.roomy()), "{percent} %: {:?}", now.fitted());
            // All the way there, the window with room for the biggest shows all of it.
            let (foot, roomy) = (now.stands(), now.roomy());
            let (own, room) = (size(percent, 1.0), size(roomy.room, 1.0));
            assert!(foot.0 - own.0 / 2.0 >= roomy.corner.0 && foot.0 + own.0 / 2.0 <= roomy.corner.0 + room.0);
        }
        assert_eq!(with(&with(&start, 200), 100).fitted(), start);
        // Put half over the side, that is where it is wanted.
        let over = Stand::at((1880.0, 300.0), 100, 0, SCREEN, 1.0);
        assert_eq!(over.stands().0, 1880.0 + 62.0);
        assert_eq!(with(&over, 60).stands().0, 1880.0 + 62.0);
    }

    /// Behind an edge its window stays right at it.
    #[test]
    fn behind_an_edge_its_window_ends_there() {
        for percent in [60, 100, 200] {
            let right = with(&Stand::at((1796.0, 500.0), 100, 1, SCREEN, 1.0), percent).fitted();
            assert_eq!(right.corner.0 + size(percent, 1.0).0, 1920.0);
            let left = with(&Stand::at((0.0, 500.0), 100, -1, SCREEN, 1.0), percent).fitted();
            assert_eq!(left.corner.0, 0.0);
            assert_eq!(right.stands().1, left.stands().1, "and on the same line");
        }
    }

    /// What the page is told: the feet it had, in the window it is going to
    /// have, so that it grows from there.
    #[test]
    fn the_page_is_told_where_it_was_and_where_it_goes() {
        let start = Stand::at((1786.0, 500.0), 100, 0, SCREEN, 1.0);
        let grown = with(&start, 200).roomy();
        let said = told(&grown, Some(&start), true);
        assert_eq!((said.width, said.height, said.percent), (248.0, 312.0, 200));
        // 10 pixels from the side at 100 %; at 200 % half a window's width is 62 more.
        assert_eq!(said.was.unwrap().0 - said.x, 52.0);
        assert_eq!(said.was.unwrap().1, said.y);
        let back = told(&with(&grown, 100).fitted(), Some(&with(&grown, 100)), true);
        assert_eq!((back.x, back.y), (62.0, 124.0));
        assert_eq!(back.was, Some((62.0, 124.0)), "fitting the window moves nothing on the screen");
        assert_eq!(told(&start, None, false).was, None);
    }
}
