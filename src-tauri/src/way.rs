//! What the folded island lies on. Whoever has a maximised browser has its tabs under the island all day, and
//! somebody's chat has the line one types in at the lower edge. Where the windows are and whose is what
//! `desk.rs` knows; here is only the reckoning. What is *in* a window nobody looks at: what matters sits along
//! its upper and its lower end, and the rectangle tells where those are.

use crate::desk::{Pane, Rect};

/// What lies below the pill: the gravest of it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Below {
    /// The desktop, or no window that counts.
    Nothing,
    /// The inside of a window: a page, a picture, text.
    Content,
    /// A window's upper or lower end: tabs, title, address, buttons; status bar, input line, a player's controls.
    End,
}

/// A program that draws through Wayland is in front, or none: its window is seen by nobody. That is no reason to give
/// way. An island that has done so has to hear the pointer rest on it, and leave it, and over such a window it hears of
/// neither for certain (tried with mutter 46.2). So it stays out there, and comes at a touch, as before 4.6.4.
pub fn is_unseen() -> bool {
    #[cfg(target_os = "linux")]
    return is_wayland() && crate::x11::active_window().is_none();
    #[cfg(not(target_os = "linux"))]
    false
}

/// A Wayland session. Only the windows of X11 programs are seen there, and the island isn't carried (`carry.rs`).
pub fn is_wayland() -> bool {
    cfg!(target_os = "linux") && std::env::var_os("WAYLAND_DISPLAY").is_some()
}

/// The pill is asked about in this size, in logical pixels, whatever it says at the moment. Were it its own,
/// it would find itself free as soon as it had made itself small, and grow, and be in the way again.
pub const PILL: (f64, f64) = (300.0, 34.0);

/// The upper end of a window, in logical pixels: a browser's tabs take 41, its address bar as much again.
const HEAD: f64 = 88.0;
/// The lower one.
const FOOT: f64 = 40.0;
/// Of a low window no more than these parts of its height.
const PARTS: (f64, f64) = (0.25, 0.15);
/// Anything smaller is no window somebody works in.
const LEAST: (f64, f64) = (240.0, 160.0);
/// So many places of the pill are looked at, across and down …
const GRID: (u32, u32) = (13, 3);
/// … and so many have to say the same: a shadow, a border or a rounded number is no reason to move.
const ENOUGH: usize = 2;

/// Whether `pane` counts. A program's own window does; a menu, a note or a splash screen doesn't. What fills
/// most of the display `whole` does as well, frame or none: a film, a game, a browser in full screen.
fn counts(pane: &Pane, whole: Rect, k: f64) -> bool {
    let (_, _, w, h) = pane.at;
    let large = w >= LEAST.0 * k && h >= LEAST.1 * k;
    large && (pane.framed || w * h >= 0.5 * whole.2 * whole.3)
}

/// What a window has at the height `y`.
fn part((_, top, _, h): Rect, y: f64, k: f64) -> Below {
    let head = (HEAD * k).min(PARTS.0 * h);
    let foot = (FOOT * k).min(PARTS.1 * h);
    if y < top + head || y >= top + h - foot {
        Below::End
    } else {
        Below::Content
    }
}

/// What lies below a pill at `pill`, on the display `whole` (`panes`: the front one first; all in the same unit,
/// of which a logical pixel is `k` long). Only what can be seen: a window behind another one doesn't count.
pub fn below(panes: &[Pane], pill: Rect, whole: Rect, k: f64) -> Below {
    let (x, y, w, h) = pill;
    let across = |i: u32| x + w * (f64::from(i) + 0.5) / f64::from(GRID.0);
    let down = |i: u32| y + h * (f64::from(i) + 0.5) / f64::from(GRID.1);
    let holds = |r: Rect, at: (f64, f64)| at.0 >= r.0 && at.0 < r.0 + r.2 && at.1 >= r.1 && at.1 < r.1 + r.3;
    let mut found: Vec<Below> = (0..GRID.0)
        .flat_map(|i| (0..GRID.1).map(move |j| (i, j)))
        .filter_map(|(i, j)| {
            let at = (across(i), down(j));
            let front = panes.iter().find(|pane| holds(pane.at, at) && counts(pane, whole, k))?;
            Some(part(front.at, at.1, k))
        })
        .collect();
    // The gravest first; what fewer than enough places say is passed over.
    found.sort_by(|a, b| b.cmp(a));
    found.get(ENOUGH - 1).copied().unwrap_or(Below::Nothing)
}

#[cfg(test)]
mod tests {
    use super::*;

    const WHOLE: Rect = (0.0, 0.0, 1920.0, 1080.0);

    fn pane(x: f64, y: f64, w: f64, h: f64) -> Pane {
        Pane { id: 1, owner: 7, at: (x, y, w, h), maximised: false, framed: true }
    }

    /// The pill in the middle of `x`, with its upper edge at `y`.
    fn pill(x: f64, y: f64) -> Rect {
        (x - PILL.0 / 2.0, y, PILL.0, PILL.1)
    }

    const BROWSER: Rect = (0.0, 0.0, 1920.0, 1040.0);

    fn browser() -> Pane {
        Pane { at: BROWSER, maximised: true, ..pane(0.0, 0.0, 0.0, 0.0) }
    }

    #[test]
    fn a_maximised_browser_has_its_tabs_its_page_and_its_lower_end() {
        let at = |y: f64| below(&[browser()], pill(960.0, y), WHOLE, 1.0);
        assert_eq!(at(0.0), Below::End, "the tabs, where the island hangs today");
        assert_eq!(at(60.0), Below::End, "the address bar");
        assert_eq!(at(400.0), Below::Content);
        assert_eq!(at(1006.0), Below::End, "standing on the taskbar: a chat's input line, a status bar");
        assert_eq!(below(&[browser()], (1886.0, 500.0, 34.0, 34.0), WHOLE, 1.0), Below::Content, "at the right side");
    }

    #[test]
    fn over_the_desktop_nothing_is_in_the_way() {
        assert_eq!(below(&[], pill(960.0, 0.0), WHOLE, 1.0), Below::Nothing);
        let beside = pane(100.0, 120.0, 900.0, 700.0);
        assert_eq!(below(&[beside], pill(960.0, 0.0), WHOLE, 1.0), Below::Nothing, "it begins lower");
        // One point's worth of a window that only just reaches under it.
        let just = pane(0.0, 30.0, 822.0, 700.0);
        assert_eq!(below(&[just], pill(960.0, 0.0), WHOLE, 1.0), Below::Nothing);
    }

    #[test]
    fn only_what_can_be_seen_counts() {
        let editor = pane(200.0, 0.0, 1500.0, 1040.0);
        let in_front = Pane { id: 2, ..pane(300.0, 200.0, 1200.0, 700.0) };
        assert_eq!(below(&[in_front, editor], pill(900.0, 500.0), WHOLE, 1.0), Below::Content);
        assert_eq!(below(&[in_front, editor], pill(900.0, 205.0), WHOLE, 1.0), Below::End, "the front one's title");
        // The title of the one behind lies under the front one: nobody can click it there.
        let covers = pane(0.0, -100.0, 1920.0, 900.0);
        assert_eq!(below(&[covers, editor], pill(900.0, 0.0), WHOLE, 1.0), Below::Content);
    }

    #[test]
    fn a_menu_a_note_and_a_tiny_window_are_looked_through() {
        let menu = Pane { framed: false, ..pane(800.0, 0.0, 400.0, 600.0) };
        assert_eq!(below(&[menu], pill(960.0, 0.0), WHOLE, 1.0), Below::Nothing);
        assert_eq!(below(&[menu, browser()], pill(960.0, 400.0), WHOLE, 1.0), Below::Content, "the page below it");
        let tiny = pane(900.0, 0.0, 200.0, 90.0);
        assert_eq!(below(&[tiny], pill(960.0, 0.0), WHOLE, 1.0), Below::Nothing);
        // A film has no frame either, and fills the display.
        let film = Pane { framed: false, ..pane(0.0, 0.0, 1920.0, 1080.0) };
        assert_eq!(below(&[film], pill(960.0, 0.0), WHOLE, 1.0), Below::End);
    }

    #[test]
    fn a_low_window_is_not_all_ends() {
        // A player of 300 px: a quarter above, a seventh below, and something in between.
        let player = pane(700.0, 300.0, 500.0, 300.0);
        let at = |y: f64| below(&[player], pill(950.0, y), WHOLE, 1.0);
        assert_eq!((at(310.0), at(430.0), at(560.0)), (Below::End, Below::Content, Below::End));
    }

    #[test]
    fn on_a_display_with_larger_pixels_everything_is_larger() {
        let k = 2.0;
        let whole = (0.0, 0.0, 3840.0, 2160.0);
        let browser = Pane { at: (0.0, 0.0, 3840.0, 2080.0), ..browser() };
        let at = |y: f64| below(&[browser], (1620.0, y, 600.0, 68.0), whole, k);
        assert_eq!((at(120.0), at(200.0)), (Below::End, Below::Content), "88 logical pixels are 176 there");
    }
}
