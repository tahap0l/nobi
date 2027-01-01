//! Set it down on what you mean. Held still over something for a moment, a window, a button, an error, the mascot puts
//! its glasses on and bends down to it. Let go of there, its bubble opens with the picture of the screen (`look.rs`), and
//! the piece it was held over is marked in it already. Nothing of that is sent before the user presses for it.
//!
//! A hand that goes on, throws it, or lets go before that is a hand like any other. So is one over the bare desktop and
//! over the island, one that has it on the upper edge of a window, where it would sit (`perch.rs`), and one at the side of
//! the screen, where it would slip behind that. And while it is talked with out loud nothing ends that talk.
//!
//! Where the pointer is says the look that follows the hand anyway (`hold.rs`), and what lies there `perch::panes`, which
//! sees nothing in a Wayland session: there none of this happens.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter};

use crate::buddy::{self, Pair, LABEL};
use crate::desk::{Pane, Rect};
use crate::ledge::{self, Body, BUTTONS_LEFT};
use crate::look::{self, Door};
use crate::{busy, hold, live, perch, presence, stand, stroll, talk};

/// So long a hand is still before that means something.
const STILL: Duration = Duration::from_millis(900);
/// A hand is never quite still: it stays within so many logical pixels …
const TREMBLES: f64 = 6.0;
/// … and once the mascot has bent down, it slips no further than this as it lets go.
const SLIPS: f64 = 16.0;
/// It was carried for that: lifted a little and held, it is only lifted.
const CARRIED: f64 = 40.0;

/// Something no larger than this is meant as a whole: a message, a small window. In logical pixels.
const SMALL: Pair = (620.0, 460.0);
/// Of anything larger so much is, round the mascot of 100 %: what its body covers, and enough about it to know it by.
const PIECE: Pair = (420.0, 260.0);

/// What a hand does, by where it is when.
struct Hand {
    from: Pair,
    carried: bool,
    /// Where it came to rest last, and when.
    at: Pair,
    since: Instant,
    rests: bool,
    /// What a logical pixel is long.
    k: f64,
}

#[derive(Debug, PartialEq)]
enum Turn {
    Rests,
    GoesOn,
}

fn far(a: Pair, b: Pair) -> f64 {
    (a.0 - b.0).hypot(a.1 - b.1)
}

impl Hand {
    fn new(at: Pair, now: Instant, k: f64) -> Hand {
        Hand { from: at, carried: false, at, since: now, rests: false, k }
    }

    /// It is at `at` now: whether that is a turn.
    fn goes(&mut self, at: Pair, now: Instant) -> Option<Turn> {
        self.carried |= far(at, self.from) >= CARRIED * self.k;
        let free = if self.rests { SLIPS } else { TREMBLES } * self.k;
        if far(at, self.at) > free {
            (self.at, self.since) = (at, now);
            return std::mem::take(&mut self.rests).then_some(Turn::GoesOn);
        }
        let rests = self.carried && !self.rests && now.duration_since(self.since) >= STILL;
        self.rests |= rests;
        rests.then_some(Turn::Rests)
    }
}

/// What it is bent over, and since when.
struct Over {
    piece: Rect,
    since: Instant,
}

static OVER: Mutex<Option<Over>> = Mutex::new(None);
/// Another rest, or none: whoever still looks for the last one has nothing to say.
static REST: AtomicU64 = AtomicU64::new(0);

fn over() -> MutexGuard<'static, Option<Over>> {
    OVER.lock().unwrap_or_else(PoisonError::into_inner)
}

fn tell(app: &AppHandle, stoops: bool) {
    let _ = app.emit_to(LABEL, "buddy-stoops", stoops);
}

/// Follows a hand that carries it, for as long as that does (`hold::carried`).
pub struct Watch {
    app: AppHandle,
    hand: Option<Hand>,
}

impl Watch {
    /// It has just been lifted.
    pub fn new(app: &AppHandle) -> Watch {
        gets_up(app);
        Watch { app: app.clone(), hand: None }
    }

    /// One look at the hand. `down`: the system says that the button is. Where it doesn't say, nobody knows when it is let go of.
    pub fn sees(&mut self, at: Pair, down: bool) {
        if !down {
            return;
        }
        let now = Instant::now();
        let hand = self.hand.get_or_insert_with(|| Hand::new(at, now, stand::scale()));
        match hand.goes(at, now) {
            Some(Turn::Rests) => {
                let (app, rest) = (self.app.clone(), REST.load(Ordering::SeqCst));
                let _ = busy::on_main(&self.app, "stoop::looks", move || looks(&app, at, rest));
            }
            Some(Turn::GoesOn) => gets_up(&self.app),
            None => {}
        }
    }
}

/// Upright again: there is nothing it is bent over any more.
fn gets_up(app: &AppHandle) {
    REST.fetch_add(1, Ordering::SeqCst);
    if over().take().is_some() {
        tell(app, false);
    }
}

/// The hand has come to rest: is there something? Then it bends down to it. On the main thread.
fn looks(app: &AppHandle, hand: Pair, rest: u64) {
    let Some(piece) = beneath(app, hand) else { return };
    let mut over = over();
    if REST.load(Ordering::SeqCst) == rest {
        *over = Some(Over { piece, since: Instant::now() });
        tell(app, true);
    }
}

/// What it is held over: the piece of the screen that is meant.
fn beneath(app: &AppHandle, hand: Pair) -> Option<Rect> {
    let s = crate::current(app);
    // Whoever wants no bubble from a click wants none from this, and a hand that only rests is never what makes macOS ask
    // for the screen: that permission comes with the first look one asks for.
    if live::is_on() || !presence::is_out() || s.buddy_click != "talk" || !look::may_now() {
        return None;
    }
    let percent = s.buddy_size;
    let fitting = |corner: Pair| {
        let (display, k) = buddy::screen_at(app, corner, percent)?;
        let (w, h) = buddy::size_for(percent);
        Some((display, (w * k, h * k), k))
    };
    // Some window managers keep to themselves where they have it until it is let go of: then it is about the hand.
    let corner = if hold::is_hidden() {
        let (_, size, _) = fitting(hand)?;
        (hand.0 - size.0 / 2.0, hand.1 - size.1 / 2.0)
    } else {
        stand::reported(app)?.0
    };
    let (display, size, k) = fitting(corner)?;
    let (x, y, wide, tall) = talk::body_in(corner, size, false);
    let (foot, body) = ((x + wide / 2.0, y + tall), Body { wide, tall: y + tall - corner.1 });
    let panes = perch::panes();
    let sits = || {
        let room = stand::room(app, foot)?;
        ledge::meant(&ledge::ledges(&panes, room, body, BUTTONS_LEFT), foot, body.tall)
    };
    if presence::slips(corner, size, &buddy::displays(app)).is_some() || sits().is_some() {
        return None;
    }
    let middle = (foot.0, y + tall / 2.0);
    let island = stroll::island(app);
    if [hand, middle].into_iter().any(|at| island.is_some_and(|island| holds(island, at))) {
        return None;
    }
    let whole = display.whole;
    let large = k * f64::from(percent.max(100)) / 100.0;
    meant(middle, &panes, stroll::settings(app), (whole.x, whole.y, whole.w, whole.h), k, large)
}

fn holds(of: Rect, at: Pair) -> bool {
    at.0 >= of.0 && at.0 < of.0 + of.2 && at.1 >= of.1 && at.1 < of.1 + of.3
}

fn both(a: Rect, b: Rect) -> Rect {
    let (left, top) = (a.0.max(b.0), a.1.max(b.1));
    (left, top, (a.0 + a.2).min(b.0 + b.2) - left, (a.1 + a.3).min(b.1 + b.3) - top)
}

/// What is meant at `at` on the display `on`: the window there, if it is a small one, or a piece of it. None: the bare
/// desktop. `own`: Nobi's settings, which are a window as well, and not among the `panes`. `large`: what a logical pixel
/// of a piece is long, for a mascot that covers more.
fn meant(at: Pair, panes: &[Pane], own: Option<Rect>, on: Rect, k: f64, large: f64) -> Option<Rect> {
    let own = own.filter(|own| holds(*own, at));
    let window = match (own, panes.iter().map(|pane| pane.at).find(|pane| holds(*pane, at))) {
        // Nobody says which of the two is in front.
        (Some(_), Some(_)) => on,
        (own, pane) => both(own.or(pane)?, on),
    };
    if window.2 <= SMALL.0 * k && window.3 <= SMALL.1 * k {
        return Some(window);
    }
    let (w, h) = ((PIECE.0 * large).min(window.2), (PIECE.1 * large).min(window.3));
    let within = |v: f64, from: f64, long: f64, of: f64| (v - of / 2.0).min(from + long - of).max(from);
    Some((within(at.0, window.0, window.2, w), within(at.1, window.1, window.3, h), w, h))
}

/// It has been let go of at `end`: the piece it was bent over then. One who was told of it only now has seen nothing of it,
/// and meant nothing by it. On the main thread.
pub fn ends(app: &AppHandle, end: Instant) -> Option<Rect> {
    REST.fetch_add(1, Ordering::SeqCst);
    let over = over().take()?;
    if over.since <= end {
        return Some(over.piece);
    }
    tell(app, false);
    None
}

/// It stands there now, still bent down: its bubble opens with what it looks at. `is_there`: it stands where it was let
/// go of, and has not been put anywhere else.
pub fn asks(app: &AppHandle, piece: Rect, is_there: bool) {
    if !is_there || !look::now(app, Door::Over(piece)) {
        tell(app, false);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Rect = (0.0, 0.0, 1920.0, 1080.0);

    /// A hand that is at these places (x, and for how many milliseconds), looked at 100 times a second.
    fn carries(k: f64, places: &[(f64, u64)]) -> Vec<(u64, Turn)> {
        let start = Instant::now();
        let mut hand = Hand::new((places[0].0, 0.0), start, k);
        let (mut at, mut turns) = (0, Vec::new());
        for &(x, ms) in places {
            for _ in 0..ms / 10 {
                turns.extend(hand.goes((x, 0.0), start + Duration::from_millis(at)).map(|turn| (at, turn)));
                at += 10;
            }
        }
        turns
    }

    #[test]
    fn carried_somewhere_and_held_still_it_bends_down_once() {
        assert_eq!(carries(1.0, &[(0.0, 100), (300.0, 5000)]), [(1000, Turn::Rests)]);
        assert_eq!(carries(1.0, &[(0.0, 100), (300.0, 800)]), [], "let go of before that it is only put down");
        assert_eq!(carries(1.0, &[(0.0, 5000), (39.0, 5000)]), [], "lifted and held, it has not been carried");
    }

    #[test]
    fn a_hand_that_goes_on_never_rests() {
        let slowly: Vec<(f64, u64)> = (0..200).map(|i| (f64::from(i) * 4.0, 100)).collect();
        assert_eq!(carries(1.0, &slowly), []);
        // It trembles, which is no going on.
        let trembles: Vec<(f64, u64)> = (0..200).map(|i| (300.0 + f64::from(i % 3) * 2.0, 20)).collect();
        assert_eq!(carries(1.0, &[&[(0.0, 100)], &trembles[..]].concat()), [(1000, Turn::Rests)]);
    }

    #[test]
    fn a_slip_of_the_hand_is_none_and_a_way_on_ends_it_until_the_next_rest() {
        let turns = carries(1.0, &[(0.0, 100), (300.0, 1500), (314.0, 500), (400.0, 2000)]);
        assert_eq!(turns, [(1000, Turn::Rests), (2100, Turn::GoesOn), (3000, Turn::Rests)]);
        // On a display that is twice as fine the same way has twice as many pixels.
        assert_eq!(carries(2.0, &[(0.0, 100), (300.0, 1500), (328.0, 500)]), [(1000, Turn::Rests)]);
    }

    fn pane(at: Rect) -> Pane {
        Pane { id: 1, owner: 1, at, maximised: false, framed: true }
    }

    fn at(x: f64, y: f64, panes: &[Rect]) -> Option<Rect> {
        let panes: Vec<Pane> = panes.iter().copied().map(pane).collect();
        meant((x, y), &panes, None, SCREEN, 1.0, 1.0)
    }

    #[test]
    fn over_the_bare_desktop_nothing_is_meant() {
        assert_eq!(at(900.0, 500.0, &[]), None);
        assert_eq!(at(900.0, 500.0, &[(0.0, 0.0, 800.0, 600.0)]), None);
    }

    #[test]
    fn a_message_is_meant_as_a_whole_and_of_a_large_window_a_piece() {
        let (message, large) = ((700.0, 400.0, 500.0, 190.0), (0.0, 0.0, 1920.0, 1040.0));
        assert_eq!(at(900.0, 500.0, &[message, large]), Some(message), "the front one");
        assert_eq!(at(300.0, 500.0, &[message, large]), Some((90.0, 370.0, 420.0, 260.0)));
        // Near a side of it the piece stays inside, and nothing of it is off the screen.
        assert_eq!(at(20.0, 1030.0, &[large]), Some((0.0, 780.0, 420.0, 260.0)));
        assert_eq!(at(1900.0, 300.0, &[(1500.0, 200.0, 900.0, 800.0)]), Some((1500.0, 200.0, 420.0, 260.0)));
        assert_eq!(at(1900.0, 300.0, &[(1700.0, 200.0, 500.0, 300.0)]), Some((1700.0, 200.0, 220.0, 300.0)));
    }

    #[test]
    fn nobis_own_settings_are_a_window_like_any_other() {
        let (settings, large) = ((400.0, 100.0, 1000.0, 740.0), (0.0, 0.0, 1920.0, 1040.0));
        let over = |panes: &[Pane]| meant((420.0, 300.0), panes, Some(settings), SCREEN, 1.0, 1.0);
        assert_eq!(over(&[]), Some((400.0, 170.0, 420.0, 260.0)));
        assert_eq!(over(&[pane(large)]), Some((210.0, 170.0, 420.0, 260.0)), "which of the two it is nobody knows");
    }

    #[test]
    fn a_larger_mascot_means_a_larger_piece() {
        let large = [pane((0.0, 0.0, 1920.0, 1040.0))];
        assert_eq!(meant((900.0, 500.0), &large, None, SCREEN, 1.0, 2.0), Some((480.0, 240.0, 840.0, 520.0)));
    }
}
