//! What there is to stand on: the upper edges of the windows on the screen, and the floor. Sums only, and
//! the same ones for every system; `desk.rs` knows the windows, `perch.rs` and `fling.rs` ask here.

use crate::buddy::Pair;
use crate::desk::{Pane, Rect};

/// Somebody to find a place for: how wide it is, and how tall from its feet up.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Body {
    pub wide: f64,
    pub tall: f64,
}

/// Something to stand on, from `x0` to `x1` at the height `y`. `on`: the window it belongs to; none: the floor.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Ledge {
    pub x0: f64,
    pub x1: f64,
    pub y: f64,
    pub on: Option<u64>,
    /// Whoever comes down between these is caught by it, and moves up: over its buttons nobody stays, but
    /// nobody falls through them either.
    pub reach: Pair,
}

/// It wants so much of an edge, in its own widths, and so much air over it, in its own heights: nobody
/// stands on a maximised window.
const WIDE: f64 = 1.3;
const AIR: f64 = 1.0;
/// Over the buttons of a title bar nobody stands, the hand goes there: so much is left free, in its own
/// widths. They are on the left on a Mac, on the right elsewhere.
const BUTTONS: f64 = 1.2;
pub const BUTTONS_LEFT: bool = cfg!(target_os = "macos");

/// Let go of this far over an edge, or under it, it was meant to stand there, in its own heights.
const OVER: f64 = 0.5;
const UNDER: f64 = 0.22;

impl Ledge {
    fn holds(&self, x: f64) -> bool {
        x >= self.reach.0 && x <= self.reach.1
    }
}

fn without(spans: Vec<(f64, f64)>, (a, b): (f64, f64)) -> Vec<(f64, f64)> {
    spans.into_iter().flat_map(|(x, y)| [(x, y.min(a)), (x.max(b), y)]).filter(|(x, y)| y > x).collect()
}

/// The part of a window's upper edge nobody stands in the way of, when that is `at` and `left`: its buttons are there.
pub fn free_of_buttons(at: Rect, wide: f64, left: bool) -> (f64, f64) {
    let (from, to) = (at.0, at.0 + at.2);
    if left {
        (from + BUTTONS * wide, to)
    } else {
        (from, to - BUTTONS * wide)
    }
}

/// The edges `body` can stand on in `room`, a display without its taskbar. `panes`: the front one first.
pub fn ledges(panes: &[Pane], room: Rect, body: Body, buttons_left: bool) -> Vec<Ledge> {
    let (left, right, floor) = (room.0, room.0 + room.2, room.1 + room.3);
    let mut all = vec![Ledge { x0: left, x1: right, y: floor, on: None, reach: (left, right) }];
    for (i, pane) in panes.iter().enumerate().filter(|(_, pane)| pane.framed) {
        let y = pane.at.1;
        if pane.at.3 < 0.5 * body.tall || y < room.1 + AIR * body.tall || y > floor - 0.3 * body.tall {
            continue;
        }
        let (from, to) = free_of_buttons(pane.at, body.wide, buttons_left);
        let mut spans = vec![(pane.at.0.max(left), (pane.at.0 + pane.at.2).min(right))];
        // What stands in front of the edge, or where its feet and knees would be.
        for front in &panes[..i] {
            let (fx, fy, fw, fh) = front.at;
            if fy < y + 2.0 && fy + fh > y - 0.5 * body.tall {
                spans = without(spans, (fx - 0.25 * body.wide, fx + fw + 0.25 * body.wide));
            }
        }
        for reach in spans {
            let (x0, x1) = (reach.0.max(from), reach.1.min(to));
            if x1 - x0 >= WIDE * body.wide {
                all.push(Ledge { x0, x1, y, on: Some(pane.id), reach });
            }
        }
    }
    all
}

/// The edge somebody meant who let go of it with its feet here: the nearest that is near enough.
pub fn meant(all: &[Ledge], foot: Pair, tall: f64) -> Option<Ledge> {
    let off = |l: &Ledge| l.y - foot.1;
    all.iter()
        .filter(|l| l.on.is_some() && l.holds(foot.0) && off(l) <= OVER * tall && off(l) >= -UNDER * tall)
        .min_by(|a, b| off(a).abs().total_cmp(&off(b).abs()))
        .copied()
}

/// Whether the window `on` still is under these feet.
pub fn is_under(all: &[Ledge], on: u64, foot: Pair) -> bool {
    let near = |l: &Ledge| (l.y - foot.1).abs() < 3.0 && foot.0 > l.x0 - 2.0 && foot.0 < l.x1 + 2.0;
    all.iter().any(|l| l.on == Some(on) && near(l))
}

/// The edge that catches feet which come down from `was` to `now`, the first on the way.
pub fn caught(all: &[Ledge], was: f64, now: Pair) -> Option<Ledge> {
    let crossed = |l: &&Ledge| l.holds(now.0) && was <= l.y + 0.5 && now.1 >= l.y;
    all.iter().filter(crossed).min_by(|a, b| a.y.total_cmp(&b.y)).copied()
}

#[cfg(test)]
pub mod tests {
    use super::*;

    pub const ROOM: Rect = (0.0, 0.0, 1920.0, 1040.0);
    pub const OWL: Body = Body { wide: 96.0, tall: 124.0 };

    pub fn pane(id: u64, x: f64, y: f64, w: f64, h: f64) -> Pane {
        Pane { id, owner: 7, at: (x, y, w, h), maximised: false, framed: true }
    }

    fn on(all: &[Ledge], id: u64) -> Vec<(f64, f64)> {
        all.iter().filter(|l| l.on == Some(id)).map(|l| (l.x0, l.x1)).collect()
    }

    #[test]
    fn a_window_has_an_edge_to_stand_on_but_not_over_its_buttons() {
        let window = [pane(1, 400.0, 300.0, 800.0, 500.0)];
        let all = ledges(&window, ROOM, OWL, false);
        assert_eq!(on(&all, 1), [(400.0, 1200.0 - 115.2)]);
        assert_eq!(on(&ledges(&window, ROOM, OWL, true), 1), [(515.2, 1200.0)], "a Mac has them on the left");
        assert_eq!(
            (all[0].x0, all[0].x1, all[0].y, all[0].on),
            (0.0, 1920.0, 1040.0, None),
            "and there is always the floor"
        );
        let menu = [Pane { framed: false, ..window[0] }];
        assert!(on(&ledges(&menu, ROOM, OWL, false), 1).is_empty(), "a menu or a note of the system's is no window");
    }

    #[test]
    fn there_has_to_be_air_over_it_and_floor_under_it() {
        assert!(on(&ledges(&[pane(1, 0.0, 0.0, 1920.0, 1040.0)], ROOM, OWL, false), 1).is_empty(), "maximised");
        assert!(on(&ledges(&[pane(1, 300.0, 100.0, 900.0, 500.0)], ROOM, OWL, false), 1).is_empty(), "too high up");
        assert!(on(&ledges(&[pane(1, 300.0, 1020.0, 900.0, 500.0)], ROOM, OWL, false), 1).is_empty(), "nearly off");
    }

    #[test]
    fn what_is_in_front_takes_its_part_of_the_edge() {
        let behind = pane(1, 300.0, 300.0, 900.0, 500.0);
        let all = ledges(&[pane(2, 600.0, 200.0, 200.0, 400.0), behind], ROOM, OWL, false);
        assert_eq!(on(&all, 1), [(300.0, 576.0), (824.0, 1200.0 - 115.2)]);
        assert!(on(&all, 2).is_empty(), "200 wide without the buttons is too narrow");
        let below = pane(2, 600.0, 420.0, 300.0, 300.0);
        assert_eq!(
            on(&ledges(&[below, behind], ROOM, OWL, false), 1).len(),
            1,
            "one that begins below is in nobody's way"
        );
        let large = pane(2, 0.0, 130.0, 1920.0, 900.0);
        assert!(on(&ledges(&[large, behind], ROOM, OWL, false), 1).is_empty(), "behind it there is nothing to be seen");
        let note = Pane { framed: false, ..pane(3, 300.0, 180.0, 900.0, 200.0) };
        assert!(on(&ledges(&[note, behind], ROOM, OWL, false), 1).is_empty(), "whatever it is, it is in the way");
    }

    #[test]
    fn it_is_put_on_the_edge_that_was_meant() {
        let all =
            ledges(&[pane(1, 400.0, 300.0, 800.0, 200.0), pane(2, 300.0, 700.0, 1000.0, 300.0)], ROOM, OWL, false);
        let meant = |x, y| meant(&all, (x, y), OWL.tall).and_then(|l| l.on);
        assert_eq!(meant(600.0, 318.0), Some(1), "a little into the title bar");
        assert_eq!(meant(600.0, 245.0), Some(1), "a little over it");
        assert_eq!(meant(600.0, 180.0), None, "high up in the air it stays there");
        assert_eq!(meant(600.0, 340.0), None, "well inside the window: that is where it was put");
        assert_eq!(meant(350.0, 300.0), None, "beside the first one");
        assert_eq!(meant(600.0, 1040.0), None, "the floor needs no meaning");
        assert_eq!(meant(1190.0, 300.0), Some(1), "over its buttons, from where it moves up");
    }

    #[test]
    fn its_window_is_under_it_or_not() {
        let all = |x: f64, y: f64| ledges(&[pane(1, x, y, 800.0, 200.0)], ROOM, OWL, false);
        assert!(is_under(&all(400.0, 300.0), 1, (600.0, 301.0)));
        assert!(is_under(&all(400.0, 300.0), 1, (398.5, 300.0)), "a hair beside its corner");
        assert!(!is_under(&all(400.0, 340.0), 1, (600.0, 300.0)), "it has gone down");
        assert!(!is_under(&all(700.0, 300.0), 1, (600.0, 300.0)), "it has gone aside");
        assert!(!is_under(&all(400.0, 300.0), 2, (600.0, 300.0)), "it is another one");
    }
}
