//! The strip at the edge that the hidden island leaves behind, and by which the pointer calls it.
//!
//! It lies where other programs have their tabs. A strip that took the mouse would take their clicks, and a pill
//! that came at a mere touch would lie on the tab somebody was about to press. So:
//!
//!   * It **never takes a press**. The mouse goes through it for as long as the island is hidden, and somebody looks
//!     where the pointer is (`watch`): closely while that is near, and seldom while it lies still elsewhere.
//!   * Over a window's tabs or buttons (`way.rs`) the pointer **has to rest** to call the island. With nothing below,
//!     it comes at once.
//!   * A click there was meant for the window below: whoever has pressed calls nothing until they have been away.
//!     Holding still for as long counts, with the button down as well.
//!   * What is dragged there comes with the button down, and the system tells only a window that takes the mouse of a
//!     file over it. So the strip takes it while a button is held that went down **elsewhere**: until that is up,
//!     there is no other press it could take.
//!
//! In a Wayland session nobody can say where the pointer is while it is over another program's window. How it is told
//! of there stands in `strip/wayland.rs`.

use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};

use crate::buddy::Pair;
use crate::island::{self, Origin};
use crate::place::{self, Size};
use crate::way::{self, Below};
use crate::{busy, desk, hold, Shared};

#[cfg(target_os = "linux")]
mod wayland;
#[cfg(target_os = "linux")]
pub use wayland::arrived;

/// So long the pointer has to rest to call the island over a window's tabs or buttons.
const RESTS: Duration = Duration::from_millis(500);
/// Moving less than this, in the page's pixels, is resting: a hand on a mouse is never quite still.
const STILL: f64 = 4.0;
/// Over a window it is called in the middle of the strip alone, so far to each side: what is left and right of
/// that is somebody's tabs.
const MIDDLE: f64 = 60.0;
/// How soon the next look comes: while it may become a call, and while it can't soon.
const OFTEN: Duration = Duration::from_millis(16);
const SELDOM: Duration = Duration::from_millis(100);
/// The pointer hasn't moved for a while, and for longer: nobody is on the way.
const LAZY: Duration = Duration::from_millis(250);
const DROWSY: Duration = Duration::from_millis(500);
/// So near to the strip, in the page's pixels, it may be there with the next look; and only moving for as long.
const NEAR: f64 = 200.0;
const MOVES: Duration = Duration::from_millis(400);
const PAUSES: Duration = Duration::from_secs(3);
const IS_GONE: Duration = Duration::from_secs(60);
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
    /// it), whether the button is down, and whether one went down since the last look.
    pub fn look(&mut self, at: Option<Pair>, pressed: bool, clicked: bool, now: Instant) -> Then {
        let first = self.rests.is_none();
        let Some(at) = at else {
            self.away += 1;
            // Whoever comes back starts resting anew.
            self.rests = self.rests.map(|(was, _)| (was, now));
            return if self.away >= AWAY { Then::Gone } else { Then::Waits(OFTEN) };
        };
        self.away = 0;
        // A hand that comes with the button down carries something; one that lets go has clicked something, and that
        // may have been over between two looks.
        self.spent |= (first && pressed) || ((self.pressed || clicked) && !pressed);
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

/// What a look at the pointer comes to.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Sees {
    /// Look again in so long.
    Waits(Duration),
    /// The pointer calls the island.
    Calls,
}

/// The pointer on a hidden island's display, wherever it is: how it stands to the strip, and what is in its hand.
#[derive(Debug, Default)]
pub struct Eye {
    visit: Option<Visit>,
    /// Where it was, and since when.
    last: Option<(Pair, Instant)>,
    /// It holds a button that went down somewhere else.
    drags: bool,
}

impl Eye {
    /// `at`: from the middle of the strip, `size` of which it has, in the page's pixels. `clicked`: a button went down
    /// since the last look. `came`: the strip has only just come to where it is. `below` is asked once for each visit.
    pub fn look(
        &mut self,
        at: Pair,
        size: Size,
        (pressed, clicked): (bool, bool),
        came: bool,
        below: impl FnOnce() -> Below,
        now: Instant,
    ) -> Sees {
        let there = is_on(at, size);
        let since = match self.last {
            Some((was, since)) if (at.0 - was.0).hypot(at.1 - was.1) < 1.0 => since,
            _ => {
                self.last = Some((at, now));
                now
            }
        };
        self.drags = pressed && (self.drags || (!there && self.visit.is_none()));
        if there && self.visit.is_none() {
            self.visit = Some(Visit::new(below(), came));
        }
        if let Some(visit) = &mut self.visit {
            match visit.look(there.then_some(at), pressed, clicked, now) {
                Then::Waits(wait) => return Sees::Waits(wait),
                Then::Calls => {
                    // Once: a page that is busy, or paused, isn't asked again and again.
                    visit.spent = true;
                    return Sees::Calls;
                }
                Then::Gone => self.visit = None,
            }
        }
        let still = now.duration_since(since);
        let away = (at.0.abs() - size.0 / 2.0).max(at.1.abs() - size.1 / 2.0);
        Sees::Waits(match still {
            _ if away < NEAR && still < MOVES => OFTEN,
            // Once it lets go, the next press is somebody's.
            _ if still < PAUSES || self.drags => SELDOM,
            _ if still < IS_GONE => LAZY,
            _ => DROWSY,
        })
    }

    /// Whether the strip has to take the mouse just now: something may be dragged there.
    pub fn takes(&self) -> bool {
        self.drags
    }

    /// The strip lies somewhere else now.
    pub fn starts_anew(&mut self) {
        self.visit = None;
    }
}

/// Whether the pointer, `at` from the strip's middle, is on it.
fn is_on(at: Pair, (w, h): Size) -> bool {
    (-LOOSE..w + LOOSE).contains(&(at.0 + w / 2.0)) && (-LOOSE..h + LOOSE).contains(&(at.1 + h / 2.0))
}

// ── On the screen ────────────────────────────────────────────────────────────

/// A pointer that lies where the strip has just come was there before it: nobody has called.
const COMES: Duration = Duration::from_millis(400);
/// A window manager may still move the window for so long after it was put there (`island::stay_put`).
const PLACED: Duration = Duration::from_millis(1500);
/// The pointer may be this far out, in the page's pixels, and is still there.
const LOOSE: f64 = 3.0;

fn lets_through(app: &AppHandle, on: bool) {
    let handle = app.clone();
    let _ = busy::on_main(app, "strip::lets_through", move || {
        island::strip_lets_through(&handle, &handle.state::<Shared>().gate, on);
    });
}

/// Looks for the pointer whenever the island is hidden, on a thread of its own. Not in a Wayland session (`arrived`).
pub fn watch(app: AppHandle) {
    let _ = std::thread::Builder::new().name("strip".into()).spawn(move || {
        let gate = app.state::<Shared>().gate.clone();
        loop {
            gate.wait_until_hidden();
            // Anew each time: what is told of presses while nobody asks would only pile up.
            let Some(hand) = hold::Hand::new(false) else {
                if way::is_wayland() {
                    return;
                }
                gate.stays_hidden(PAUSES);
                continue;
            };
            let (mut eye, mut takes) = (Eye::default(), false);
            let mut place: Option<(Option<Instant>, Instant, Origin)> = None;
            let mut wait = Duration::ZERO;
            while gate.stays_hidden(wait) {
                wait = SELDOM;
                let put = island::put_at();
                // Asked of the main thread: only while the window may still be on its way there, or is wanted.
                let is_known = place.is_some_and(|(at, asked, _)| {
                    at == put && (asked.elapsed() < SELDOM || put.is_none_or(|put| put.elapsed() > PLACED))
                });
                if !is_known {
                    if place.is_none_or(|(at, ..)| at != put) {
                        eye.starts_anew();
                    }
                    let Some(origin) = island::window(&app).and_then(|win| island::origin(&win)) else { continue };
                    place = Some((put, Instant::now(), origin));
                }
                let clicked = hand.clicks();
                let (Some((_, _, origin)), Some((pointer, pressed))) = (place, hand.hand()) else { continue };
                let strip = gate.strip();
                let size = (strip.w, strip.h);
                let (x, y) = island::pointer_in(origin, pointer);
                let at = (x - size.0 / 2.0, y - size.1 / 2.0);
                let came = put.is_some_and(|put| put.elapsed() < COMES);
                let below = || what_lies_below(&app, origin, size);
                match eye.look(at, size, (pressed, clicked), came, below, Instant::now()) {
                    Sees::Waits(soon) => wait = soon,
                    Sees::Calls => {
                        let _ = app.emit_to(island::WINDOW_LABEL, "strip-called", ());
                    }
                }
                if eye.takes() != takes {
                    takes = eye.takes();
                    lets_through(&app, !takes);
                }
            }
        }
    });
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
            match visit.look(at, pressed, false, now) {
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
        let is_there = |pointer| {
            let (x, y) = island::pointer_in(origin, pointer);
            is_on((x - STRIP.0 / 2.0, y - STRIP.1 / 2.0), STRIP)
        };
        assert!(is_there((840.0 + 240.0, 4.0)) && is_there((840.0, 0.0)));
        assert!(is_there((840.0 + 240.0, 16.0)), "8 px down: 6 and a trembling hand");
        assert!(!is_there((840.0 + 240.0, 20.0)));
        assert!(!is_there((840.0 - 10.0, 0.0)) && !is_there((840.0 + 490.0, 0.0)));
    }

    const FAR: Pair = (-300.0, 500.0);
    const THERE: Pair = (5.0, 0.0);

    /// An eye over somebody's tabs that is told where the pointer is, and looks again when it has said it would.
    struct Looks {
        eye: Eye,
        now: Instant,
    }

    impl Looks {
        fn new() -> Looks {
            Looks { eye: Eye::default(), now: Instant::now() }
        }

        /// The pointer stays there for so many ms: after how many the island was called, if it was.
        fn stays(&mut self, at: Pair, pressed: bool, ms: u64) -> Option<u128> {
            let start = self.now;
            while self.now < start + Duration::from_millis(ms) {
                match self.eye.look(at, STRIP, (pressed, false), false, || Below::End, self.now) {
                    Sees::Waits(wait) => self.now += wait,
                    Sees::Calls => return Some((self.now - start).as_millis()),
                }
            }
            None
        }

        fn waits(&mut self, at: Pair) -> Duration {
            match self.eye.look(at, STRIP, (false, false), false, || Below::End, self.now) {
                Sees::Waits(wait) => wait,
                Sees::Calls => panic!("nobody has called"),
            }
        }
    }

    #[test]
    fn who_rests_on_the_line_calls_the_island_once() {
        let mut looks = Looks::new();
        assert_eq!(looks.stays(FAR, false, 1000), None);
        let after = looks.stays(THERE, false, 2000).expect("called");
        assert!((500..540).contains(&after), "{after} ms");
        looks.now += OFTEN;
        assert_eq!(looks.stays(THERE, false, 5000), None, "the page has been told");
        looks.stays(FAR, false, 500);
        assert!(looks.stays(THERE, false, 2000).is_some(), "away and back it calls anew");
    }

    #[test]
    fn it_never_takes_a_press_of_its_own() {
        let mut looks = Looks::new();
        looks.stays(FAR, false, 500);
        // Pressed on arriving, after a while, again and again: that is the window's below.
        for wait in [0, 40, 300] {
            looks.stays(THERE, false, wait);
            assert_eq!(looks.stays(THERE, true, 80), None);
            assert!(!looks.eye.takes(), "{wait} ms after arriving");
            assert_eq!(looks.stays(THERE, false, 3000), None, "and calls nothing");
            looks.stays(FAR, false, 500);
        }
    }

    #[test]
    fn a_press_between_two_looks_counts() {
        let mut looks = Looks::new();
        looks.stays(FAR, false, 500);
        // A finger's tap: there, down and up, before anybody looks again. The mouse's pointer goes on lying there.
        assert!(matches!(looks.eye.look(THERE, STRIP, (false, true), false, || Below::End, looks.now), Sees::Waits(_)));
        assert_eq!(looks.stays(THERE, false, 3000), None);
        // The button that is down still says for itself whether it means the line.
        looks.stays(FAR, false, 500);
        looks.stays(THERE, false, 100);
        looks.eye.look(THERE, STRIP, (true, true), false, || Below::End, looks.now);
        assert!(looks.stays(THERE, true, 1000).is_some(), "held down for as long, it does");
    }

    #[test]
    fn what_is_dragged_there_is_heard() {
        let mut looks = Looks::new();
        looks.stays(FAR, false, 500);
        assert!(!looks.eye.takes());
        looks.stays(FAR, true, 200);
        assert!(looks.eye.takes(), "a file on its way tells only a window that takes the mouse");
        looks.stays(FAR, true, 90_000);
        assert_eq!(
            looks.eye.look(FAR, STRIP, (true, false), false, || Below::End, looks.now),
            Sees::Waits(SELDOM),
            "however long it is held: it takes the mouse no longer than that after"
        );
        assert_eq!(looks.stays(THERE, true, 3000), None, "resting with something in the hand calls nothing by itself");
        assert!(looks.eye.takes());
        looks.stays(THERE, false, 20);
        assert!(!looks.eye.takes(), "let go of, it is out of the way at once");
    }

    #[test]
    fn it_looks_seldom_while_nobody_is_on_the_way() {
        let mut looks = Looks::new();
        assert_eq!(looks.waits(FAR), SELDOM);
        assert_eq!(looks.waits((150.0, 40.0)), OFTEN, "it may be there with the next look");
        looks.now += MOVES;
        assert_eq!(looks.waits((150.0, 40.0)), SELDOM, "it only lies near");
        looks.now += PAUSES;
        assert_eq!(looks.waits((150.0, 40.0)), LAZY);
        looks.now += IS_GONE;
        assert_eq!(looks.waits((150.0, 40.0)), DROWSY);
        assert_eq!(looks.waits((100.0, 40.0)), OFTEN, "and is awake again at once");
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
            assert!(matches!(visit.look(Some((0.0, 1.0)), false, false, now), Then::Waits(_)));
        }
    }

    #[test]
    fn a_tremble_over_the_edge_is_no_leaving() {
        let (mut visit, now) = (Visit::new(Below::End, false), Instant::now());
        assert_eq!(visit.look(Some((0.0, 5.0)), false, false, now), Then::Waits(OFTEN));
        assert_eq!(visit.look(None, false, false, now), Then::Waits(OFTEN));
        assert_eq!(visit.look(Some((0.0, 5.0)), false, false, now), Then::Waits(OFTEN));
        assert_eq!(visit.look(None, false, false, now), Then::Waits(OFTEN));
        assert_eq!(visit.look(None, false, false, now), Then::Gone);
    }
}
