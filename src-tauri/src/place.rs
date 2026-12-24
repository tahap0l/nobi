//! The island's place on a display, and what it becomes there. Sums alone: what a display is and where the window
//! goes is `island.rs`'s, how the hand gives it a place `carry.rs`'s.
//!
//! A place is kept as distances from the nearest of start, middle and end of the room a display leaves: so it is
//! the same spot after another resolution or scale, and where there is less room the island is held inside without
//! the place being written anew. It is the folded pill that has it. Whatever the island becomes there begins where
//! the pill's upper edge is, and moves up only by what is missing below: at the lower edge it grows upwards, at the
//! upper one it hangs down, and in between nobody has to decide.
//!
//! The window follows from the place alone (`stand`). It has room for all the island can become there, so nothing
//! moves when it opens, and it is always wholly on the display.
//!
//! All lengths are the page's pixels, but for those of a `Place`, which are logical ones: an island of another size
//! stays where it is. Only a `Table`, and the windows that are put on it, are in the pixels of the display.

use serde::{Deserialize, Serialize};

use crate::desk::Rect;

/// Size of the island's window: room for the tallest card, and for a free pill's shadow above it.
pub const PANEL_W: f64 = 760.0;
pub const PANEL_H: f64 = 520.0;
/// The folded pill, on one line; and as narrow as it gets.
pub const PILL_H: f64 = 34.0;
pub const PILL_MIN: f64 = 192.0;
/// What the island keeps from every side of the display it doesn't cling to.
pub const GAP: f64 = 12.0;
/// What a free pill's shadow needs above it.
const AIR: f64 = 24.0;

/// A side of the display the island clings to.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    Top,
    Bottom,
    Left,
    Right,
}

/// What a distance is measured from.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum From {
    Start,
    Center,
    End,
}

/// A distance in one direction. Across it is the pill's middle that is meant; down, its upper edge from the start,
/// its middle from the centre, its lower edge from the end.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Along(pub From, pub f64);

impl Along {
    /// The spot itself: the edge, the middle.
    pub const fn at(from: From) -> Along {
        Along(from, 0.0)
    }

    fn times(self, k: f64) -> Along {
        Along(self.0, self.1 * k)
    }

    /// The place on a line of this length.
    fn on(self, length: f64) -> f64 {
        match self.0 {
            From::Start => self.1,
            From::Center => length / 2.0 + self.1,
            From::End => length - self.1,
        }
    }
}

/// Where the folded pill is.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Place {
    pub cling: Option<Side>,
    pub x: Along,
    pub y: Along,
}

/// What a display leaves for the island: how wide and how high.
pub type Room = (f64, f64);
pub type Size = (f64, f64);
/// A window on the desktop: where, how wide and how high, in the display's own pixels.
pub type Panel = Rect;

/// The eight places that have a name: three above, the two sides, three below. The six with the names the settings
/// have for them (`position`, `edge`) are the ones there were before 4.6.5.
pub const NAMED: [(&str, Place); 8] = [
    ("top-left", named(Some(Side::Top), From::Start, From::Start)),
    ("top-center", named(Some(Side::Top), From::Center, From::Start)),
    ("top-right", named(Some(Side::Top), From::End, From::Start)),
    ("left", named(Some(Side::Left), From::Start, From::Center)),
    ("right", named(Some(Side::Right), From::End, From::Center)),
    ("bottom-left", named(Some(Side::Bottom), From::Start, From::End)),
    ("bottom-center", named(Some(Side::Bottom), From::Center, From::End)),
    ("bottom-right", named(Some(Side::Bottom), From::End, From::End)),
];

const fn named(cling: Option<Side>, x: From, y: From) -> Place {
    Place { cling, x: Along::at(x), y: Along::at(y) }
}

impl Place {
    pub fn by_name(name: &str) -> Option<Place> {
        NAMED.iter().find(|(its, _)| *its == name).map(|(_, place)| *place)
    }

    /// Its name, if it has one.
    pub fn name(&self) -> Option<&'static str> {
        NAMED.iter().find(|(_, place)| place == self).map(|(name, _)| *name)
    }

    /// The nearest of the six places an older Nobi knows, as its settings say it: `position` and `edge`.
    pub fn as_it_was(&self) -> (&'static str, &'static str) {
        let position = match self.x.0 {
            From::Start => "left",
            From::Center => "center",
            From::End => "right",
        };
        // From the middle a positive distance is below it.
        let below = self.y.0 == From::End || (self.y.0 == From::Center && self.y.1 > 0.0);
        (position, if below { "bottom" } else { "top" })
    }

    /// The same in pixels of which `k` make one of its own.
    pub fn times(&self, k: f64) -> Place {
        Place { cling: self.cling, x: self.x.times(k), y: self.y.times(k) }
    }
}

/// Where the user has put the island (`island_spot` in the settings).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Spot {
    /// The display's own name (`display.rs`); empty: the one the settings say (`screen`).
    #[serde(default)]
    pub on: String,
    #[serde(flatten)]
    pub place: Place,
}

impl Spot {
    /// A place nobody can have put it at, from a file that was written by hand.
    pub fn is_real(&self) -> bool {
        let is_real = |along: &Along| along.1.is_finite() && along.1.abs() <= 10_000.0;
        is_real(&self.place.x) && is_real(&self.place.y) && self.on.len() <= 40
    }
}

/// `v` between the two; in the middle of them when there is no room between.
fn within(v: f64, low: f64, high: f64) -> f64 {
    if low > high {
        (low + high) / 2.0
    } else {
        v.clamp(low, high)
    }
}

/// What the island may take of the room: left, top, right and bottom.
fn limits(cling: Option<Side>, (w, h): Room) -> [f64; 4] {
    let gap = |side: Side| if cling == Some(side) { 0.0 } else { GAP };
    [gap(Side::Left), gap(Side::Top), w - gap(Side::Right), h - gap(Side::Bottom)]
}

/// How the island sits in its window: what the page needs to draw it at any size (`sitsAt` in `src/island/layout.ts`
/// is the other half of `Seat::holds`).
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Seat {
    /// The pill's middle, and its upper edge.
    pub x: f64,
    pub y: f64,
    pub cling: Option<Side>,
    /// The island keeps between these.
    pub left: f64,
    pub top: f64,
    pub right: f64,
    pub bottom: f64,
}

impl Seat {
    /// Where an island of this size is in the window.
    pub fn holds(&self, (w, h): Size) -> Rect {
        let x = within(self.x - w / 2.0, self.left, self.right - w);
        // Going, it goes into the edge it hangs from, or into its own middle.
        let y = if h < PILL_H {
            let pill = within(self.y, self.top, self.bottom - PILL_H);
            match self.cling {
                Some(Side::Top) => pill,
                Some(Side::Bottom) => pill + PILL_H - h,
                _ => pill + (PILL_H - h) / 2.0,
            }
        } else {
            within(self.y, self.top, self.bottom - h)
        };
        (x, y, w, h)
    }

    /// The six places there were before, in a window of this height that stands where it always did: at the left or
    /// the right its own side is the gap from the display's.
    pub fn as_it_was(position: &str, edge: &str, height: f64) -> Seat {
        let x = match position {
            "left" => 0.0,
            "right" => PANEL_W,
            _ => PANEL_W / 2.0,
        };
        let (y, cling) = if edge == "bottom" { (height - PILL_H, Side::Bottom) } else { (0.0, Side::Top) };
        Seat { x, y, cling: Some(cling), left: 0.0, top: 0.0, right: PANEL_W, bottom: height }
    }

    fn moved(self, x: f64, y: f64) -> Seat {
        let across = |v: f64| v + x;
        let down = |v: f64| v + y;
        Seat {
            x: across(self.x),
            y: down(self.y),
            cling: self.cling,
            left: across(self.left),
            top: down(self.top),
            right: across(self.right),
            bottom: down(self.bottom),
        }
    }
}

/// Where the pill of `place` is in `room`: its middle, and its upper edge.
fn pill(place: &Place, room: Room) -> (f64, f64) {
    let y = place.y.on(room.1);
    let top = match place.y.0 {
        From::Start => y,
        From::Center => y - PILL_H / 2.0,
        From::End => y - PILL_H,
    };
    (place.x.on(room.0), top)
}

/// The top-left corner of the window an island at `rect` is drawn in. It goes along with the island until it
/// touches the end of the room; from there the island goes on inside it. On each axis one of the two moves.
pub fn window_of((x, y, w, _): Rect, room: Room) -> (f64, f64) {
    let across = within(x + w / 2.0 - PANEL_W / 2.0, 0.0, (room.0 - PANEL_W).max(0.0));
    let down = within(y - AIR, 0.0, (room.1 - PANEL_H).max(0.0));
    (across, down)
}

/// The window of a place, from the room's own corner, and how the island sits in it.
pub fn seat(place: &Place, room: Room) -> ((f64, f64), Seat) {
    let [left, top, right, bottom] = limits(place.cling, room);
    let (middle, upper) = pill(place, room);
    // The narrowest pill there is: a wider one has the same middle, or is held at the same side.
    let x = within(middle - PILL_MIN / 2.0, left, right - PILL_MIN);
    let y = within(upper, top, bottom - PILL_H);
    let (wx, wy) = window_of((x, y, PILL_MIN, PILL_H), room);
    let seat = Seat {
        x: middle - wx,
        y: upper - wy,
        cling: place.cling,
        left: left - wx,
        top: top - wy,
        right: right - wx,
        bottom: bottom - wy,
    };
    ((wx, wy), seat)
}

/// The place an island at `rect` has, clinging to `cling`: what `seat` makes the same rectangle of again.
pub fn place_of((x, y, w, _): Rect, cling: Option<Side>, room: Room) -> Place {
    /// Rounding.
    const CLOSE: f64 = 0.51;
    let [left, _, right, _] = limits(cling, room);
    let middle = x + w / 2.0;
    let across = if (middle - room.0 / 2.0).abs() < CLOSE {
        Along::at(From::Center)
    } else if x <= left + CLOSE {
        Along::at(From::Start)
    } else if x + w >= right - CLOSE {
        Along::at(From::End)
    } else if middle < room.0 / 3.0 {
        Along(From::Start, middle)
    } else if middle > room.0 * 2.0 / 3.0 {
        Along(From::End, room.0 - middle)
    } else {
        Along(From::Center, middle - room.0 / 2.0)
    };
    let middle = y + PILL_H / 2.0;
    let down = match cling {
        Some(Side::Top) => Along::at(From::Start),
        Some(Side::Bottom) => Along::at(From::End),
        _ if (middle - room.1 / 2.0).abs() < CLOSE => Along::at(From::Center),
        _ if middle < room.1 / 3.0 => Along(From::Start, y),
        _ if middle > room.1 * 2.0 / 3.0 => Along(From::End, room.1 - y - PILL_H),
        _ => Along(From::Center, middle - room.1 / 2.0),
    };
    Place { cling, x: across, y: down }
}

/// The strip or the dot that a hidden island leaves in its window's place, from the room's own corner: along the
/// edge it hangs from, and where a free one was. The pointer calls it there (`strip.rs`).
pub fn strip(place: &Place, room: Room) -> Rect {
    let [left, top, right, bottom] = limits(place.cling, room);
    let (middle, upper) = pill(place, room);
    let (w, h) = strip_size(place.cling);
    let down = upper + PILL_H / 2.0 - h / 2.0;
    let x = within(middle - w / 2.0, left, right - w);
    match place.cling {
        Some(Side::Top) => (x, 0.0, w, h),
        Some(Side::Bottom) => (x, room.1 - h, w, h),
        Some(Side::Left) => (0.0, within(down, top, bottom - h), w, h),
        Some(Side::Right) => (room.0 - w, within(down, top, bottom - h), w, h),
        None => (x, within(down, top, bottom - h), w, h),
    }
}

/// How large it is there.
pub fn strip_size(cling: Option<Side>) -> Size {
    match cling {
        Some(Side::Top | Side::Bottom) => (240.0, 6.0),
        Some(Side::Left | Side::Right) => (6.0, 72.0),
        None => (24.0, 24.0),
    }
}

/// Where the folded pill of this size will be, on the display, when it comes out of a strip that lies at `strip`.
pub fn out_of((x, y, w, h): Rect, cling: Option<Side>, (pill_w, pill_h): Size) -> Rect {
    let (middle, centre) = (x + w / 2.0 - pill_w / 2.0, y + h / 2.0 - pill_h / 2.0);
    match cling {
        Some(Side::Top) => (middle, y, pill_w, pill_h),
        Some(Side::Bottom) => (middle, y + h - pill_h, pill_w, pill_h),
        Some(Side::Left) => (x, centre, pill_w, pill_h),
        Some(Side::Right) => (x + w - pill_w, centre, pill_w, pill_h),
        None => (middle, centre, pill_w, pill_h),
    }
}

/// A display with what stands on it, in its own pixels from the corner of the desktop.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Table {
    pub whole: Rect,
    /// Without the taskbar, the Dock and the menu bar.
    pub work: Rect,
    /// Where a window begins that hangs from the upper edge as it did before 4.6.5 (`island.rs`).
    pub top: f64,
    /// Its pixels to one of the page's, and to a logical one.
    pub per_page: f64,
    pub scale: f64,
}

impl Table {
    /// What it leaves for the island, in the page's pixels.
    pub fn room(&self) -> Room {
        (self.work.2 / self.per_page, self.work.3 / self.per_page)
    }

    /// A point of the desktop, in the page's pixels from the corner of that room.
    pub fn at(&self, (x, y): (f64, f64)) -> (f64, f64) {
        ((x - self.work.0) / self.per_page, (y - self.work.1) / self.per_page)
    }

    pub fn has(&self, (x, y): (f64, f64)) -> bool {
        let (left, top, w, h) = self.whole;
        x >= left && x < left + w && y >= top && y < top + h
    }

    /// The window's size: it is no higher than the display.
    fn panel(&self) -> Size {
        ((PANEL_W * self.per_page).round(), (PANEL_H * self.per_page).round().min(self.work.3))
    }

    /// `size` at a corner in the page's pixels, on whole pixels and not over an end of the room by rounding.
    fn put(&self, (x, y): (f64, f64), (w, h): Size) -> Rect {
        let (left, top, width, height) = self.work;
        let across = (left + (x * self.per_page).round()).min(left + width - w).max(left);
        let down = (top + (y * self.per_page).round()).min(top + height - h).max(top);
        (across, down, w, h)
    }

    /// How a seat in a window that ought to be at `meant` is in the one that is at `is`.
    fn seated(&self, seat: Seat, meant: (f64, f64), is: Rect) -> Seat {
        let (x, y) = self.at((is.0, is.1));
        seat.moved(meant.0 - x, meant.1 - y)
    }
}

/// Where the island's window stands: open or folded, and as what is left of it when it hides.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Stand {
    pub panel: Rect,
    pub strip: Rect,
    pub seat: Seat,
    /// How large the strip is in the page's pixels.
    pub wakes: Size,
}

/// `place`: where the user has put it; without one it is where the settings of before have it, to the pixel.
pub fn stand(place: Option<&Place>, (position, edge): (&str, &str), table: &Table) -> Stand {
    let Some(place) = place else { return as_it_was(position, edge, table) };
    let (place, room, k) = (place.times(table.scale / table.per_page), table.room(), table.per_page);
    let (corner, sits) = seat(&place, room);
    let panel = table.put(corner, table.panel());
    let (x, y, w, h) = strip(&place, room);
    Stand {
        panel,
        strip: table.put((x, y), ((w * k).round().max(1.0), (h * k).round().max(1.0))),
        seat: table.seated(sits, corner, panel),
        wakes: (w, h),
    }
}

fn as_it_was(position: &str, edge: &str, table: &Table) -> Stand {
    let (left, _, width, _) = table.whole;
    let gap = (GAP * table.per_page).round();
    let bottom = table.work.1 + table.work.3;
    let at = |(w, h): Size| {
        let x = match position {
            "left" => left + gap,
            "right" => left + width - w - gap,
            _ => left + ((width - w) / 2.0).trunc(),
        };
        (x, if edge == "bottom" { bottom - h } else { table.top }, w, h)
    };
    let (side, room) = (Some(Side::Top), if edge == "bottom" { table.work.3 } else { bottom - table.top });
    let wakes = strip_size(side);
    let panel = at((table.panel().0, table.panel().1.min(room)));
    let strip = at(((wakes.0 * table.per_page).round().max(1.0), (wakes.1 * table.per_page).round().max(1.0)));
    Stand { panel, strip, seat: Seat::as_it_was(position, edge, panel.3 / table.per_page), wakes }
}

/// The window and the seat of an island that is shown at `rect` of a display's room: in a hand, or on its way.
/// Wherever it is not kept by an end of the room, the window goes along and the island stays in it as it is.
pub fn along(rect: Rect, cling: Option<Side>, table: &Table) -> (Rect, Seat) {
    let (x, y, w, _) = rect;
    let room = table.room();
    let corner = window_of(rect, room);
    let panel = table.put(corner, table.panel());
    let seat = Seat { x: x + w / 2.0, y, cling, left: 0.0, top: 0.0, right: room.0, bottom: room.1 };
    let is = table.at((panel.0, panel.1));
    // Rounding moves the window by a part of a pixel. Told to the page at every step, it would draw all the way.
    let own = |meant: f64, is: f64, most: f64| if meant > 0.0 && meant < most { meant } else { is };
    let from = (own(corner.0, is.0, room.0 - PANEL_W), own(corner.1, is.1, room.1 - PANEL_H));
    // The ends of the room matter to an island that is at one of them alone, and move with every step.
    let seat = seat.moved(-from.0, -from.1);
    let (ends_across, ends_down) =
        (corner.0 <= 0.0 || corner.0 >= room.0 - PANEL_W, corner.1 <= 0.0 || corner.1 >= room.1 - PANEL_H);
    let seat = Seat {
        left: if ends_across { seat.left } else { 0.0 },
        right: if ends_across { seat.right } else { PANEL_W },
        top: if ends_down { seat.top } else { 0.0 },
        bottom: if ends_down { seat.bottom } else { PANEL_H },
        ..seat
    };
    (panel, seat)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ROOMS: [Room; 7] = [
        (1920.0, 1040.0),
        (1366.0, 728.0),
        (2560.0, 1400.0),
        (1280.0, 760.0),
        (1180.0, 900.0),
        (3440.0, 1400.0),
        (800.0, 560.0),
    ];
    /// Hiding, the pill from narrow to wide and with a second and third line, a greeting, a view, the tallest card.
    const SIZES: [Size; 10] = [
        (184.0, 0.0),
        (190.0, 20.0),
        (192.0, 34.0),
        (300.0, 34.0),
        (444.0, 34.0),
        (444.0, 50.0),
        (444.0, 66.0),
        (680.0, 150.0),
        (680.0, 357.0),
        (680.0, 492.0),
    ];

    /// Numbers that look like chance and are the same every time.
    struct Dice(u64);
    impl Dice {
        fn upto(&mut self, most: f64) -> f64 {
            self.0 = self.0.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
            (self.0 >> 11) as f64 / (1u64 << 53) as f64 * most
        }
    }

    fn close(a: Rect, b: Rect, by: f64) -> bool {
        [(a.0, b.0), (a.1, b.1), (a.2, b.2), (a.3, b.3)].iter().all(|(a, b)| (a - b).abs() < by)
    }

    /// Where an island of this size is seen on the display.
    fn seen(place: &Place, size: Size, room: Room) -> Rect {
        let ((wx, wy), seat) = seat(place, room);
        let (x, y, w, h) = seat.holds(size);
        (x + wx, y + wy, w, h)
    }

    /// Where the island of 4.6.2 and before was, its window 760 × 500 and 12 px from a side.
    fn before(position: &str, edge: &str, (w, h): Size, room: Room) -> Rect {
        let window = match position {
            "left" => GAP,
            "right" => room.0 - 760.0 - GAP,
            _ => (room.0 - 760.0) / 2.0,
        };
        let inside = match position {
            "left" => 0.0,
            "right" => 760.0 - w,
            _ => (760.0 - w) / 2.0,
        };
        (window + inside, if edge == "bottom" { room.1 - h } else { 0.0 }, w, h)
    }

    #[test]
    fn the_six_places_there_were_are_where_they_were() {
        for room in ROOMS {
            for (name, place) in NAMED.iter().filter(|(name, _)| name.contains('-')) {
                let (position, edge) = place.as_it_was();
                assert!(name.starts_with(edge) && name.ends_with(position), "{name}: {position}, {edge}");
                for size in SIZES {
                    let was = before(position, edge, size, room);
                    assert!(close(seen(place, size, room), was, 1e-6), "{name} at {size:?} in {room:?}");
                    // And so they are in the window as it always stood, for whoever has never moved the island.
                    let (x, y, w, h) = Seat::as_it_was(position, edge, PANEL_H).holds(size);
                    let window = match position {
                        "left" => GAP,
                        "right" => room.0 - PANEL_W - GAP,
                        _ => (room.0 - PANEL_W) / 2.0,
                    };
                    let down = if edge == "bottom" { room.1 - PANEL_H } else { 0.0 };
                    assert!(
                        close((x + window, y + down, w, h), was, 1e-6),
                        "{name} at {size:?} in {room:?}, as before"
                    );
                }
            }
        }
    }

    #[test]
    fn the_page_draws_it_where_this_takes_it_to_be() {
        #[derive(Deserialize)]
        struct Case {
            what: String,
            place: Place,
            room: Room,
            window: (f64, f64),
            holds: Vec<Rect>,
        }
        // `sitsAt` in src/island/layout.ts is held to the same.
        let cases: Vec<Case> = serde_json::from_str(include_str!("../../tests/fixtures/island-seats.json")).unwrap();
        assert!(cases.len() > 10);
        for case in cases {
            let (window, seat) = seat(&case.place, case.room);
            assert!(
                (window.0 - case.window.0).abs() < 0.02 && (window.1 - case.window.1).abs() < 0.02,
                "{}",
                case.what
            );
            for (w, h, x, y) in case.holds {
                assert!(close(seat.holds((w, h)), (x, y, w, h), 0.02), "{}, {w} × {h}", case.what);
            }
        }
    }

    #[test]
    fn whatever_it_becomes_it_is_on_the_display_and_in_its_window() {
        let mut dice = Dice(4);
        for i in 0..20_000 {
            let room = ROOMS[i % ROOMS.len()];
            let size = SIZES[2 + i % 3];
            let cling = [None, Some(Side::Top), Some(Side::Bottom), Some(Side::Left), Some(Side::Right)][i % 5];
            let [left, top, right, bottom] = limits(cling, room);
            let x = left + dice.upto(right - left - size.0);
            let y = top + dice.upto(bottom - top - size.1);
            let rect = match cling {
                Some(Side::Top) => (x, 0.0, size.0, size.1),
                Some(Side::Bottom) => (x, room.1 - size.1, size.0, size.1),
                Some(Side::Left) => (0.0, y, size.0, size.1),
                Some(Side::Right) => (room.0 - size.0, y, size.0, size.1),
                None => (x, y, size.0, size.1),
            };
            let place = place_of(rect, cling, room);
            assert!(close(seen(&place, size, room), rect, 0.6), "{rect:?} came back as {place:?} in {room:?}");
            let ((wx, wy), seat) = seat(&place, room);
            assert!(
                wx >= 0.0 && wy >= 0.0 && wx + PANEL_W <= room.0.max(PANEL_W) && wy + PANEL_H <= room.1.max(PANEL_H)
            );
            for size in &SIZES[2..] {
                let (x, y, w, h) = seat.holds(*size);
                assert!(x >= -1e-6 && y >= -1e-6 && x + w <= PANEL_W + 1e-6 && y + h <= PANEL_H + 1e-6, "{size:?}");
                let (x, y) = (x + wx, y + wy);
                assert!(x >= 0.0 && y >= 0.0 && x + w <= room.0 + 1e-6 && y + h <= room.1 + 1e-6, "{size:?} {place:?}");
            }
        }
    }

    #[test]
    fn a_card_opens_down_and_moves_up_only_by_what_is_missing() {
        let room = (1920.0, 1040.0);
        let free = |y: f64| place_of((800.0, y, 300.0, 34.0), None, room);
        let card = (680.0, 400.0);
        assert_eq!(seen(&free(200.0), card, room).1, 200.0, "there is room below");
        assert_eq!(seen(&free(900.0), card, room).1, 1040.0 - GAP - 400.0, "and here there isn't");
        // Small, and gone, it stays around its middle.
        assert_eq!(seen(&free(200.0), (64.0, 10.0), room).1, 212.0);
    }

    #[test]
    fn another_resolution_keeps_the_spot_and_gives_it_back() {
        let large = (2560.0, 1400.0);
        let pill = (300.0, 34.0);
        // 60 px from the right side and from the lower edge.
        let place = place_of((2560.0 - 60.0 - 300.0, 1400.0 - 60.0 - 34.0, 300.0, 34.0), None, large);
        assert_eq!((place.x.0, place.y.0), (From::End, From::End));
        assert!(close(seen(&place, pill, (1366.0, 728.0)), (1366.0 - 360.0, 728.0 - 94.0, 300.0, 34.0), 1e-6));
        // A little right of the middle, on a display that is too small for it: held inside, and back again.
        let place = place_of((1500.0, 40.0, 300.0, 34.0), None, large);
        let small = (800.0, 560.0);
        assert_eq!(seen(&place, pill, small).0, 800.0 - GAP - 300.0);
        assert!(close(seen(&place, pill, large), (1500.0, 40.0, 300.0, 34.0), 1e-6));
    }

    #[test]
    fn an_island_of_another_size_stays_where_it_is() {
        // 30 % larger: the room is as much smaller in its own pixels, and so are the distances.
        let place = Place { cling: None, x: Along(From::Start, 390.0), y: Along(From::Start, 260.0) };
        let k = 1.0 / 1.3;
        let (x, y, w, h) = seen(&place.times(k), (300.0, 34.0), (1920.0 * k, 1040.0 * k));
        let real = (x * 1.3, y * 1.3, w * 1.3, h * 1.3);
        assert!(close(real, (390.0 - 195.0, 260.0, 390.0, 44.2), 1e-6), "{real:?}");
    }

    #[test]
    fn on_no_way_do_the_window_and_the_island_in_it_move_together() {
        let (mut dice, mut both) = (Dice(9), 0);
        for i in 0..600 {
            let room = ROOMS[i % ROOMS.len()];
            let (w, h) = SIZES[2 + i % 3];
            let mut spot = || (dice.upto(room.0 - w), dice.upto(room.1 - h));
            let (a, b) = (spot(), spot());
            let steps = ((a.0 - b.0).hypot(a.1 - b.1) / 2.0).max(1.0) as usize;
            let mut last: Option<[(f64, f64); 2]> = None;
            for j in 0..=steps {
                let t = j as f64 / steps as f64;
                let rect = (a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t, w, h);
                let window = window_of(rect, room);
                let inside = (rect.0 - window.0, rect.1 - window.1);
                if let Some([was, in_it]) = last {
                    let moved = |p: f64, q: f64| (p - q).abs() > 0.01;
                    both += u32::from(moved(window.0, was.0) && moved(inside.0, in_it.0));
                    both += u32::from(moved(window.1, was.1) && moved(inside.1, in_it.1));
                }
                last = Some([window, inside]);
            }
            // Only in the step across the border between the two, two borders to an axis.
            assert!(both <= 4, "{both} on the way from {a:?} to {b:?}");
            both = 0;
        }
    }

    /// A display of 1920 × 1080 at 100 %, to the right of another, with a taskbar below.
    const DESK: Table = Table {
        whole: (1512.0, 0.0, 1920.0, 1080.0),
        work: (1512.0, 0.0, 1920.0, 1040.0),
        top: 0.0,
        per_page: 1.0,
        scale: 1.0,
    };

    #[test]
    fn who_never_moves_the_island_finds_it_where_it_was() {
        let at = |position: &str, edge: &str, table: &Table| stand(None, (position, edge), table);
        assert_eq!(at("center", "top", &DESK).panel, (2092.0, 0.0, 760.0, 520.0));
        assert_eq!(at("left", "top", &DESK).panel, (1524.0, 0.0, 760.0, 520.0));
        assert_eq!(at("right", "bottom", &DESK).panel, (1512.0 + 1920.0 - 760.0 - 12.0, 520.0, 760.0, 520.0));
        assert_eq!(at("center", "top", &DESK).strip, (2352.0, 0.0, 240.0, 6.0));
        assert_eq!(at("center", "bottom", &DESK).strip, (2352.0, 1034.0, 240.0, 6.0), "above the taskbar");
        // A Retina display with a menu bar of 37 points: twice the pixels.
        let mac = Table {
            whole: (0.0, 0.0, 3024.0, 1964.0),
            work: (0.0, 74.0, 3024.0, 1750.0),
            top: 74.0,
            per_page: 2.0,
            scale: 2.0,
        };
        assert_eq!(at("center", "top", &mac).panel, (752.0, 74.0, 1520.0, 1040.0));
        assert_eq!(at("left", "bottom", &mac).panel, (24.0, 784.0, 1520.0, 1040.0));
        // A panel at the top of the screen lies under the island, as it always did; who has put it there himself
        // finds it below (`at_every_scale…`).
        let panel = Table { work: (1512.0, 30.0, 1920.0, 1050.0), ..DESK };
        assert_eq!(at("center", "top", &panel).panel.1, 0.0);
        // Too low for the whole window: it stays on the display, and the island at its edge.
        let low = Table { whole: (0.0, 0.0, 1366.0, 520.0), work: (0.0, 0.0, 1366.0, 480.0), ..DESK };
        let stands = at("center", "bottom", &low);
        assert_eq!((stands.panel.1, stands.panel.3), (0.0, 480.0));
        assert_eq!(stands.seat.holds((300.0, 34.0)).1, 446.0);
    }

    #[test]
    fn at_every_scale_it_is_on_the_edge_and_whole_pixels() {
        for per_page in [0.8, 1.0, 1.1, 1.25, 1.3, 1.5, 1.75, 2.0] {
            for (width, height) in [(1920.0, 1040.0), (1366.0, 728.0), (2560.0, 1391.0), (2256.0, 1457.0)] {
                let work = (100.0, 40.0, width, height);
                let table = Table { whole: (100.0, 0.0, width, height + 40.0), work, top: 0.0, per_page, scale: 1.25 };
                if width < PANEL_W * per_page {
                    continue;
                }
                for (name, place) in NAMED {
                    let stands = stand(Some(&place), ("center", "top"), &table);
                    let (x, y, w, h) = stands.panel;
                    assert!([x, y, w, h].iter().all(|v| v.fract() == 0.0), "{name} at {per_page}: {:?}", stands.panel);
                    assert!(x >= 100.0 && y >= 40.0 && x + w <= 100.0 + width && y + h <= 40.0 + height, "{name}");
                    // Seen on the display, to a hair.
                    let (px, py, pw, ph) = stands.seat.holds((300.0, 34.0));
                    let seen = (x + px * per_page, y + py * per_page, pw * per_page, ph * per_page);
                    let off = match place.cling {
                        Some(Side::Top) => seen.1 - 40.0,
                        Some(Side::Bottom) => seen.1 + seen.3 - 40.0 - height,
                        Some(Side::Left) => seen.0 - 100.0,
                        Some(Side::Right) => seen.0 + seen.2 - 100.0 - width,
                        None => unreachable!(),
                    };
                    assert!(off.abs() < 0.01, "{name} at {per_page} on {width} × {height}: {off} px off its edge");
                    // And its strip lies on that edge as well.
                    let (sx, sy, sw, sh) = stands.strip;
                    let off = match place.cling {
                        Some(Side::Top) => sy - 40.0,
                        Some(Side::Bottom) => sy + sh - 40.0 - height,
                        Some(Side::Left) => sx - 100.0,
                        _ => sx + sw - 100.0 - width,
                    };
                    assert_eq!(off, 0.0, "{name}: {:?}", stands.strip);
                }
            }
        }
    }

    #[test]
    fn in_a_hand_the_window_goes_along_and_the_page_has_nothing_to_draw() {
        let table = Table { per_page: 1.25, scale: 1.25, ..DESK };
        let room = table.room();
        let free = |x: f64, y: f64| along((x, y, 300.0, 34.0), None, &table);
        // In the open: another window at each step, and one seat.
        let (from, sits) = free(600.0, 60.0);
        for i in 1..100 {
            let (window, seat) = free(600.0 + f64::from(i) * 1.7, 60.0 + f64::from(i) * 2.3);
            assert_ne!(window, from);
            assert_eq!(seat, sits, "step {i}");
        }
        // Near a side and at the lower end the window stands, and the island goes on in it.
        let mut dice = Dice(3);
        for _ in 0..5000 {
            let (x, y) = (dice.upto(room.0 - 300.0), dice.upto(room.1 - 34.0));
            let (window, seat) = free(x, y);
            assert!(
                window.0 >= 1512.0 && window.0 + window.2 <= 3432.0 && window.1 >= 0.0 && window.1 + window.3 <= 1040.0
            );
            let (px, py, ..) = seat.holds((300.0, 34.0));
            let seen = (window.0 + px * 1.25 - 1512.0, window.1 + py * 1.25);
            assert!((seen.0 - x * 1.25).abs() <= 0.51 && (seen.1 - y * 1.25).abs() <= 0.51, "{x}, {y}: {seen:?}");
        }
    }

    #[test]
    fn the_pill_comes_out_of_its_strip() {
        let pill = (300.0, 34.0);
        let room = (1920.0, 1040.0);
        for (name, place) in NAMED {
            let comes = out_of(strip(&place, room), place.cling, pill);
            let is = seen(&place, pill, room);
            // At the left and the right end the strip is a little narrower than this pill.
            assert!((comes.0 - is.0).abs() <= 30.0 && comes.1 == is.1, "{name}: {comes:?} and {is:?}");
        }
    }

    #[test]
    fn the_strip_lies_where_the_pill_would_come_out() {
        let room = (1920.0, 1040.0);
        let at = |name: &str| strip(&Place::by_name(name).unwrap(), room);
        assert_eq!(at("top-center"), (840.0, 0.0, 240.0, 6.0));
        assert_eq!(at("top-left"), (12.0, 0.0, 240.0, 6.0));
        assert_eq!(at("bottom-right"), (1920.0 - 252.0, 1034.0, 240.0, 6.0));
        assert_eq!(at("left"), (0.0, 484.0, 6.0, 72.0));
        assert_eq!(at("right"), (1914.0, 484.0, 6.0, 72.0));
        let free = place_of((600.0, 300.0, 300.0, 34.0), None, room);
        assert_eq!(strip(&free, room), (738.0, 305.0, 24.0, 24.0), "around the pill's middle");
    }

    #[test]
    fn an_older_nobi_finds_the_nearest_place_it_knows() {
        let was = |place: &Place| place.as_it_was();
        for (name, position, edge) in
            [("left", "left", "top"), ("right", "right", "top"), ("bottom-center", "center", "bottom")]
        {
            assert_eq!(was(&Place::by_name(name).unwrap()), (position, edge));
        }
        let room = (1920.0, 1040.0);
        assert_eq!(was(&place_of((1500.0, 700.0, 300.0, 34.0), None, room)), ("right", "bottom"));
        assert_eq!(was(&place_of((900.0, 600.0, 300.0, 34.0), None, room)), ("center", "bottom"));
        assert_eq!(was(&place_of((900.0, 400.0, 300.0, 34.0), None, room)), ("center", "top"));
    }

    #[test]
    fn it_is_written_down_in_a_few_words() {
        let place = Place { cling: Some(Side::Right), x: Along::at(From::End), y: Along(From::Center, -120.0) };
        let said = serde_json::to_string(&place).unwrap();
        assert_eq!(said, r#"{"cling":"right","x":["end",0.0],"y":["center",-120.0]}"#);
        assert_eq!(serde_json::from_str::<Place>(&said).unwrap(), place);
        assert_eq!(Place::by_name("right").unwrap().name(), Some("right"));
        assert_eq!(place.name(), None);
        let spot = Spot { on: "30a9b20c1fa7db55".into(), place };
        let said = serde_json::to_string(&spot).unwrap();
        assert_eq!(said, r#"{"on":"30a9b20c1fa7db55","cling":"right","x":["end",0.0],"y":["center",-120.0]}"#);
        assert_eq!(serde_json::from_str::<Spot>(&said).unwrap(), spot);
        assert!(spot.is_real());
        let far = r#"{"cling":null,"x":["start",1e9],"y":["center",0]}"#;
        assert!(!serde_json::from_str::<Spot>(far).unwrap().is_real());
    }
}
