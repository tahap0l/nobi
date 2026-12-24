//! What a hand makes of the island's place: the magnet at the sides and the middle lines of a display, where the
//! island comes to rest once it is let go of or thrown, and the way there. Sums alone, in the page's pixels like
//! `place.rs`; `carry.rs` has the hand.
//!
//! The magnet is soft: near a line the island is shown nearer to it than the hand is, and more so the nearer the hand
//! comes, without a step anywhere. So one feels where it wants to go and can put it a little beside that all the
//! same. Only where its pull is plainly felt does it land on the line.

use crate::desk::Rect;
use crate::place::{Place, Room, Side, Size, GAP};

pub type Pair = (f64, f64);

/// How far from a side of the display, and from its middle lines, the magnet is felt.
const EDGE: f64 = 28.0;
const LINE: f64 = 24.0;
/// Let go within this share of that, it goes to the line.
const TAKES: f64 = 0.6;
/// Faster than this, in the page's pixels a second, it was thrown and not put.
const THROWN: f64 = 800.0;

fn clamp(v: f64, low: f64, high: f64) -> f64 {
    if low > high {
        (low + high) / 2.0
    } else {
        v.clamp(low, high)
    }
}

/// How far from a line the island is shown when the hand holds it `d` away from it.
fn soft(d: f64, reach: f64) -> f64 {
    let t = (d.abs() / reach).min(1.0);
    d * t * t * (3.0 - 2.0 * t)
}

/// An island as it is to be drawn, on the display's room.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Shown {
    pub rect: Rect,
    /// The side it hangs from or reaches for, and how near that is: 1 there, 0 where it floats.
    pub cling: Option<Side>,
    pub near: f64,
}

/// The side an island there reaches for. In a corner it hangs from the upper or the lower edge, like those that have
/// a name.
pub fn reaching((x, y, w, h): Rect, (width, height): Room) -> (Option<Side>, f64) {
    let near = |d: f64| 1.0 - (d.max(0.0) / GAP).min(1.0);
    let nearest = |(a, one): (f64, Side), (b, other): (f64, Side)| if a < b { (a, one) } else { (b, other) };
    let (down, upper) = nearest((y, Side::Top), (height - y - h, Side::Bottom));
    let (across, side) = nearest((x, Side::Left), (width - x - w, Side::Right));
    match (near(down), near(across)) {
        (near, _) if near > 0.0 => (Some(upper), near),
        (_, near) if near > 0.0 => (Some(side), near),
        _ => (None, 0.0),
    }
}

/// The hand would have the island's upper left corner at `want`: where it is shown. `magnet`: the key that switches
/// it off isn't held.
pub fn held(want: Pair, (w, h): Size, room: Room, magnet: bool) -> Shown {
    let (width, height) = room;
    let (mut x, mut y) = (clamp(want.0, 0.0, width - w), clamp(want.1, 0.0, height - h));
    if !magnet {
        return Shown { rect: (x, y, w, h), cling: None, near: 0.0 };
    }
    let (above, below) = (y, height - y - h);
    let off_middle = y + h / 2.0 - height / 2.0;
    if above < EDGE {
        y = soft(above, EDGE);
    } else if below < EDGE {
        y = height - h - soft(below, EDGE);
    } else if off_middle.abs() < LINE {
        y = height / 2.0 - h / 2.0 + soft(off_middle, LINE);
    }
    // Hanging from the upper or lower edge it keeps a gap to the side, and the pull there is towards that.
    let (upper, near) = reaching((width / 2.0, y, 0.0, h), room);
    let gap = if upper.is_some() { GAP * near } else { 0.0 };
    let (left, right) = (x - gap, width - x - w - gap);
    let off_middle = x + w / 2.0 - width / 2.0;
    if left < EDGE {
        x = gap + soft(left.max(0.0), EDGE);
    } else if right < EDGE {
        x = width - w - gap - soft(right.max(0.0), EDGE);
    } else if off_middle.abs() < LINE {
        x = width / 2.0 - w / 2.0 + soft(off_middle, LINE);
    }
    let rect = (x, y, w, h);
    let (cling, near) = reaching(rect, room);
    Shown { rect, cling, near }
}

/// Put down there: on a line whose pull is felt, or else where it is shown.
pub fn let_go(want: Pair, size: Size, room: Room, magnet: bool) -> (Rect, Option<Side>) {
    let (w, h) = size;
    let (width, height) = room;
    let (mut x, mut y, ..) = held(want, size, room, magnet).rect;
    let mut cling = None;
    if magnet {
        let (above, below) = (want.1, height - want.1 - h);
        if above <= TAKES * EDGE {
            (y, cling) = (0.0, Some(Side::Top));
        } else if below <= TAKES * EDGE {
            (y, cling) = (height - h, Some(Side::Bottom));
        } else if (want.1 + h / 2.0 - height / 2.0).abs() <= TAKES * LINE {
            y = height / 2.0 - h / 2.0;
        }
        let gap = if cling.is_some() { GAP } else { 0.0 };
        if want.0 - gap <= TAKES * EDGE {
            (x, cling) = (gap, cling.or(Some(Side::Left)));
        } else if width - want.0 - w - gap <= TAKES * EDGE {
            (x, cling) = (width - w - gap, cling.or(Some(Side::Right)));
        } else if (want.0 + w / 2.0 - width / 2.0).abs() <= TAKES * LINE {
            x = width / 2.0 - w / 2.0;
        }
    }
    (inside((x, y, w, h), cling, room), cling)
}

/// The same, held within what the island may take there.
fn inside((x, y, w, h): Rect, cling: Option<Side>, (width, height): Room) -> Rect {
    let gap = |side: Side| if cling == Some(side) { 0.0 } else { GAP };
    let x = clamp(x, gap(Side::Left), width - gap(Side::Right) - w);
    (x, clamp(y, gap(Side::Top), height - gap(Side::Bottom) - h), w, h)
}

/// The place it goes on to when it was thrown: the side it flies to, and there the nearest of the three that have a
/// name. None when it was put.
pub fn thrown((x, y, w, h): Rect, v: Pair, (width, height): Room) -> Option<Place> {
    if v.0.hypot(v.1) < THROWN {
        return None;
    }
    let (cx, cy) = (x + w / 2.0, y + h / 2.0);
    // How long until it is at that side; never, where it flies the other way.
    let until = |from: f64, v: f64, end: f64| {
        if v > 1.0 {
            (end - from) / v
        } else if v < -1.0 {
            -from / v
        } else {
            f64::INFINITY
        }
    };
    let (across, down) = (until(cx, v.0, width), until(cy, v.1, height));
    let third = |at: f64, length: f64| ((at / length * 3.0).floor() as i32).clamp(0, 2);
    let name = if across < down {
        match (v.0 > 0.0, third(cy + v.1 * across, height)) {
            (false, 0) => "top-left",
            (false, 1) => "left",
            (false, _) => "bottom-left",
            (true, 0) => "top-right",
            (true, 1) => "right",
            (true, _) => "bottom-right",
        }
    } else {
        match (v.1 > 0.0, third(cx + v.0 * down, width)) {
            (false, 0) => "top-left",
            (false, 1) => "top-center",
            (false, _) => "top-right",
            (true, 0) => "bottom-left",
            (true, 1) => "bottom-center",
            (true, _) => "bottom-right",
        }
    };
    Place::by_name(name)
}

/// The way of an island that nobody holds, to where it will stand.
#[derive(Clone, Copy, Debug)]
pub struct Way {
    from: Pair,
    to: Rect,
    v: Pair,
    how: How,
}

#[derive(Clone, Copy, Debug)]
enum How {
    /// `response`: how long a swing would take, `damping`: how much of it is left out.
    Springs { response: f64, damping: f64 },
    /// For whoever has asked the system for less movement.
    Eases { seconds: f64 },
}

/// So near to its place it stands there.
const THERE: f64 = 0.4;

impl Way {
    /// Let go of at a speed of `v`.
    pub fn lands(from: Rect, to: Rect, v: Pair, less: bool) -> Way {
        let how = if less { How::Eases { seconds: 0.16 } } else { How::Springs { response: 0.38, damping: 0.82 } };
        Way { from: (from.0, from.1), to, v, how }
    }

    /// Sent by the menu, the picker or a key.
    pub fn goes(from: Rect, to: Rect) -> Way {
        Way { from: (from.0, from.1), to, v: (0.0, 0.0), how: How::Springs { response: 0.45, damping: 0.9 } }
    }

    /// Where it is after so many seconds. None once it stands.
    pub fn at(&self, t: f64) -> Option<Rect> {
        /// Nobody waits for it for longer.
        const LONGEST: f64 = 1.5;
        let (x, y, w, h) = self.to;
        let one = |from: f64, to: f64, v: f64| match self.how {
            How::Eases { seconds } => {
                let left = 1.0 - (t / seconds).min(1.0);
                to + (from - to) * left * left * left
            }
            How::Springs { response, damping } => {
                let free = std::f64::consts::TAU / response;
                let swing = free * (1.0 - damping * damping).sqrt();
                let a = from - to;
                let b = (v + damping * free * a) / swing;
                to + (-damping * free * t).exp() * (a * (swing * t).cos() + b * (swing * t).sin())
            }
        };
        // How far it can still swing out: the speed is none of it at the turning points.
        let over = match self.how {
            How::Eases { seconds } => t >= seconds,
            How::Springs { response, damping } => {
                let free = std::f64::consts::TAU / response;
                let far = (self.from.0 - x).hypot(self.from.1 - y) + self.v.0.hypot(self.v.1) / free;
                far * 2.0 * (-damping * free * t).exp() < THERE
            }
        };
        (!over && t < LONGEST).then(|| (one(self.from.0, x, self.v.0), one(self.from.1, y, self.v.1), w, h))
    }
}

#[cfg_attr(not(test), allow(dead_code))]
/// The next of the places that have a name in the direction of an arrow key, from wherever the island is.
pub fn next(place: &Place, key: Side) -> Option<Place> {
    // Three by three, the middle of them has no name.
    let (position, edge) = place.as_it_was();
    let middle = place.y.0 == crate::place::From::Center && place.x.0 != crate::place::From::Center;
    let column = ["left", "center", "right"].iter().position(|name| *name == position)? as i32;
    let row = if middle { 1 } else { [("top", 0), ("bottom", 2)].iter().find(|(name, _)| *name == edge)?.1 };
    let (across, down) = match key {
        Side::Left => (-1, 0),
        Side::Right => (1, 0),
        Side::Top => (0, -1),
        Side::Bottom => (0, 1),
    };
    let (mut column, mut row) = (column + across, row + down);
    if (column, row) == (1, 1) {
        // Across the middle to the other side.
        (column, row) = (column + across, row + down);
    }
    let name = match (column, row) {
        (0, 0) => "top-left",
        (1, 0) => "top-center",
        (2, 0) => "top-right",
        (0, 1) => "left",
        (2, 1) => "right",
        (0, 2) => "bottom-left",
        (1, 2) => "bottom-center",
        (2, 2) => "bottom-right",
        _ => return None,
    };
    Place::by_name(name)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::place::{place_of, seat, PILL_H};

    const ROOM: Room = (1920.0, 1040.0);
    const PILL: Size = (300.0, PILL_H);

    /// Its upper edge, for a hand that would have it so far below the display's.
    fn shown_at(d: f64) -> f64 {
        held((500.0, d), PILL, ROOM, true).rect.1
    }

    #[test]
    fn the_magnet_pulls_softly() {
        for (hand, pill) in [(28.0, 28.0), (24.0, 23.0), (17.0, 11.0), (11.0, 4.0), (8.0, 2.0), (4.0, 0.0), (0.0, 0.0)]
        {
            let is = shown_at(hand);
            assert!((is - pill).abs() < 0.8, "the hand at {hand}: the pill at {is}, not {pill}");
        }
        // Without a step, never ahead of the hand the wrong way, and no wild leap: a pixel of the hand is at most
        // one and a half of the pill's, or a little more in the middle of the pull.
        let mut last = 0.0;
        for i in 0..=600 {
            let d = f64::from(i) / 10.0;
            let is = shown_at(d);
            assert!(is <= d + 1e-9 && is >= last - 1e-9, "at {d}: {is}");
            assert!(is - last <= 0.21, "a leap at {d}: from {last} to {is}");
            last = is;
        }
    }

    #[test]
    fn it_reaches_for_the_side_that_is_near() {
        let near = |x: f64, y: f64| {
            let shown = held((x, y), PILL, ROOM, true);
            (shown.cling, shown.near)
        };
        assert_eq!(near(500.0, 0.0), (Some(Side::Top), 1.0));
        assert_eq!(near(500.0, 1006.0), (Some(Side::Bottom), 1.0));
        assert_eq!(near(0.0, 300.0), (Some(Side::Left), 1.0));
        assert_eq!(near(1620.0, 300.0), (Some(Side::Right), 1.0));
        assert_eq!(near(500.0, 300.0), (None, 0.0));
        assert_eq!(near(0.0, 0.0), (Some(Side::Top), 1.0), "a corner is above");
        assert_eq!(held((0.0, 0.0), PILL, ROOM, true).rect.0, GAP, "and a gap from the side");
        let (side, part) = near(500.0, 14.0);
        assert!(side == Some(Side::Top) && part > 0.2 && part < 0.8, "on the way: {part}");
    }

    #[test]
    fn the_middle_pulls_as_well() {
        let shown = held((1920.0 / 2.0 - 150.0 + 5.0, 300.0), PILL, ROOM, true).rect.0;
        assert!((shown - 810.0).abs() < 1.0, "{shown}");
        assert_eq!(let_go((820.0, 300.0), PILL, ROOM, true).0 .0, 810.0);
        assert!((let_go((830.0, 300.0), PILL, ROOM, true).0 .0 - 830.0).abs() < 4.0, "beside it, it stays beside it");
    }

    #[test]
    fn the_key_switches_it_off() {
        let shown = held((500.0, 9.0), PILL, ROOM, false);
        assert_eq!((shown.rect.1, shown.cling), (9.0, None));
        assert_eq!(let_go((500.0, 40.0), PILL, ROOM, false), ((500.0, 40.0, 300.0, 34.0), None));
        // Floating it keeps its distance from the sides, whoever put it there.
        assert_eq!(let_go((500.0, 9.0), PILL, ROOM, false).0 .1, GAP);
    }

    #[test]
    fn let_go_it_is_on_the_line_or_where_it_was_shown() {
        let down = |x: f64, y: f64| let_go((x, y), PILL, ROOM, true);
        assert_eq!(down(500.0, 16.0), ((500.0, 0.0, 300.0, 34.0), Some(Side::Top)));
        assert_eq!(down(500.0, 1000.0), ((500.0, 1006.0, 300.0, 34.0), Some(Side::Bottom)));
        assert_eq!(down(10.0, 300.0), ((0.0, 300.0, 300.0, 34.0), Some(Side::Left)));
        assert_eq!(down(1610.0, 503.0), ((1620.0, 503.0, 300.0, 34.0), Some(Side::Right)));
        assert_eq!(down(10.0, 5.0), ((12.0, 0.0, 300.0, 34.0), Some(Side::Top)), "the corner that has a name");
        let ((x, y, ..), cling) = down(500.0, 60.0);
        assert_eq!((x, y, cling), (500.0, 60.0, None));
        // From anywhere to anywhere: never far from where it was shown, and always on the display.
        for i in 0..200 {
            for j in 0..120 {
                let want = (f64::from(i) * 8.1, f64::from(j) * 8.4);
                let ((x, y, w, h), cling) = let_go(want, PILL, ROOM, true);
                let shown = held(want, PILL, ROOM, true).rect;
                assert!(
                    (x - shown.0).abs() <= 12.1 && (y - shown.1).abs() <= 12.1,
                    "{want:?}: {shown:?}, then {x}, {y}"
                );
                assert!(x >= 0.0 && y >= 0.0 && x + w <= ROOM.0 && y + h <= ROOM.1);
                // And that is a place which gives the same spot again.
                let place = place_of((x, y, w, h), cling, ROOM);
                let ((wx, wy), sits) = seat(&place, ROOM);
                let back = sits.holds(PILL);
                assert!((back.0 + wx - x).abs() < 0.6 && (back.1 + wy - y).abs() < 0.6, "{want:?}: {place:?}");
            }
        }
    }

    #[test]
    fn thrown_it_goes_to_one_of_the_eight() {
        let from = (900.0, 500.0, 300.0, 34.0);
        let to = |v: Pair| thrown(from, v, ROOM).and_then(|place| place.name());
        assert_eq!(to((300.0, 300.0)), None, "that is putting it");
        assert_eq!(to((0.0, -2000.0)), Some("top-center"));
        assert_eq!(to((-3000.0, 100.0)), Some("left"));
        assert_eq!(to((-3000.0, -2000.0)), Some("top-left"));
        assert_eq!(to((3000.0, 2000.0)), Some("bottom-right"));
        assert_eq!(to((100.0, 1500.0)), Some("bottom-center"));
        for i in 0..360 {
            let a = f64::from(i).to_radians();
            assert!(to((a.cos() * 1200.0, a.sin() * 1200.0)).is_some(), "{i}°");
        }
    }

    #[test]
    fn it_lands_with_the_hand_s_own_speed_and_stands() {
        let (from, to) = ((500.0, 14.0, 300.0, 34.0), (500.0, 0.0, 300.0, 34.0));
        for (way, longest) in [
            (Way::lands(from, to, (120.0, -300.0), false), 0.9),
            (Way::lands(from, to, (120.0, -300.0), true), 0.17),
            (Way::goes((100.0, 900.0, 300.0, 34.0), to), 1.1),
        ] {
            let (mut t, mut last) = (0.0, way.at(0.0).unwrap());
            assert!((last.0 - way.from.0).abs() < 1e-9 && (last.1 - way.from.1).abs() < 1e-9);
            while let Some(now) = way.at(t) {
                assert!((now.0 - last.0).hypot(now.1 - last.1) < 60.0, "a leap");
                last = now;
                t += 0.008;
            }
            assert!(t < longest, "{t} s for {way:?}");
            assert!((last.0 - to.0).hypot(last.1 - to.1) < 3.0, "it stands a hair from there: {last:?}");
        }
        // At first it goes on as the hand did.
        let way = Way::lands(from, to, (0.0, 400.0), false);
        assert!(way.at(0.01).unwrap().1 > 14.0 + 2.0);
    }

    #[test]
    fn the_arrows_go_round_the_eight() {
        let go = |name: &str, key: Side| next(&Place::by_name(name).unwrap(), key).and_then(|place| place.name());
        assert_eq!(go("top-center", Side::Left), Some("top-left"));
        assert_eq!(go("top-left", Side::Bottom), Some("left"));
        assert_eq!(go("left", Side::Bottom), Some("bottom-left"));
        assert_eq!(go("left", Side::Right), Some("right"), "across the middle");
        assert_eq!(go("top-center", Side::Bottom), Some("bottom-center"));
        assert_eq!(go("top-center", Side::Top), None);
        assert_eq!(go("bottom-right", Side::Right), None);
        // From a place without a name: from the nearest that has one.
        let free = place_of((400.0, 200.0, 300.0, 34.0), None, ROOM);
        assert_eq!(next(&free, Side::Right).and_then(|place| place.name()), Some("top-center"));
    }
}
