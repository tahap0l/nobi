//! A window with a title bar is no larger than the display it comes up on. The settings are made for one of 1000 by 740
//! points, and 1366x768 seen at 125 % has 1093 by 614, 1280x720 at 200 % no more than 640 by 360: without this their
//! lower edge, and at worst their title bar, was where nobody could reach it. A hidden window also stays where a
//! display was that has been unplugged since.

use tauri::{LogicalSize, Manager, WebviewWindow};

use crate::buddy::{self, Area, Pair};
use crate::presence::Display;

/// How large a window is made, and the least the user can make of it, in points.
pub struct Wants {
    pub size: Pair,
    pub least: Pair,
}

/// Left free beside the page, and above and below it: the frame, and the title bar of any desktop.
const AIR: Pair = (16.0, 48.0);

/// What is to be done with a window.
#[derive(Debug, PartialEq)]
struct Change {
    /// In points.
    least: Pair,
    size: Option<Pair>,
    /// In the unit places are kept in.
    at: Option<Pair>,
}

/// The display a window is on, the one it covers most of; `false`: it is on none, and this is the one with `mouse`, or
/// the first.
fn display(at: Pair, size: Pair, mouse: Option<Pair>, displays: &[Display]) -> Option<(&Display, bool)> {
    if let Some(on) = crate::presence::under(at, size, displays) {
        return Some((on, true));
    }
    let has = |a: &Area| mouse.is_some_and(|(x, y)| x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h);
    displays.iter().find(|one| has(&one.whole)).or_else(|| displays.first()).map(|one| (one, false))
}

/// So many of the unit places are kept in to a point.
fn unit(scale: f64) -> f64 {
    if buddy::IN_POINTS {
        1.0
    } else {
        scale
    }
}

/// For a window of `size` points at `at`, on a display of `scale`.
fn change(
    wants: &Wants,
    at: Pair,
    size: Pair,
    scale: f64,
    mouse: Option<Pair>,
    displays: &[Display],
) -> Option<Change> {
    let k = unit(scale);
    let (on, there) = display(at, (size.0 * k, size.1 * k), mouse, displays)?;
    let (room, k) = (on.work, unit(on.work.scale));
    let most = ((room.w / k - AIR.0).max(1.0), (room.h / k - AIR.1).max(1.0));
    let least = (wants.least.0.min(most.0), wants.least.1.min(most.1));
    let to = (size.0.clamp(least.0, most.0), size.1.clamp(least.1, most.1));
    let other = (to.0 - size.0).abs() > 0.5 || (to.1 - size.1).abs() > 0.5;
    let middle = |from: f64, room: f64, size: f64| from + ((room - size) / 2.0).max(0.0);
    // Its title bar is above what is measured here.
    let at = (middle(room.x, room.w, to.0 * k), middle(room.y, room.h, (to.1 + AIR.1) * k));
    Some(Change { least, size: other.then_some(to), at: (other || !there).then_some(at) })
}

/// Sees to it that all of `win` is on a display, before it is shown and when the displays have changed. What the user
/// has made of it stays, as long as it fits.
pub fn settle(win: &WebviewWindow, wants: &Wants) {
    if win.is_maximized().unwrap_or(false) || win.is_fullscreen().unwrap_or(false) {
        return;
    }
    let (Ok(at), Ok(size), Ok(scale)) = (win.outer_position(), win.inner_size(), win.scale_factor()) else { return };
    let k = if buddy::IN_POINTS { scale } else { 1.0 };
    let at = (f64::from(at.x) / k, f64::from(at.y) / k);
    let points = (f64::from(size.width) / scale, f64::from(size.height) / scale);
    let mouse = win.cursor_position().ok().map(|p| (p.x / k, p.y / k));
    let displays = buddy::displays(win.app_handle());
    let Some(change) = change(wants, at, points, scale, mouse, &displays) else { return };
    let _ = win.set_min_size(Some(LogicalSize::new(change.least.0, change.least.1)));
    if let Some((w, h)) = change.size {
        let _ = win.set_size(LogicalSize::new(w, h));
    }
    if let Some(at) = change.at {
        let _ = win.set_position(buddy::position(at));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SETTINGS: Wants = Wants { size: (1000.0, 740.0), least: (760.0, 520.0) };

    /// A display of so many pixels, seen at `scale`, with a panel of 32 points at its top.
    fn screen(x: f64, w: f64, h: f64, scale: f64) -> Display {
        let k = unit(scale);
        let (w, h) = (w / scale * k, h / scale * k);
        let area = |y: f64, h: f64| Area { x, y, w, h, scale };
        Display { whole: area(0.0, h), work: area(32.0 * k, h - 32.0 * k) }
    }

    fn at_first(on: Display) -> Change {
        change(&SETTINGS, (on.whole.x, on.whole.y), SETTINGS.size, on.whole.scale, None, &[on]).unwrap()
    }

    #[test]
    fn the_settings_fit_on_every_display() {
        let sizes =
            [(1280.0, 720.0), (1280.0, 800.0), (1366.0, 768.0), (1920.0, 1080.0), (2560.0, 1440.0), (3840.0, 2160.0)];
        for (w, h) in sizes {
            for scale in [1.0, 1.25, 1.5, 1.75, 2.0] {
                let on = screen(0.0, w, h, scale);
                let change = at_first(on);
                let size = change.size.unwrap_or(SETTINGS.size);
                let k = unit(scale);
                let of = format!("{w}x{h} at {scale}: {change:?}");
                assert!(size.0 * k <= on.work.w && (size.1 + 40.0) * k <= on.work.h, "{of}");
                assert!(change.least.0 <= size.0 && change.least.1 <= size.1, "{of}");
                if let Some(at) = change.at {
                    // The title bar and the lower edge.
                    assert!(at.0 >= on.work.x && at.1 >= on.work.y, "{of}");
                    assert!(at.1 + (size.1 + 40.0) * k <= on.work.y + on.work.h + 0.5, "{of}");
                }
            }
        }
    }

    #[test]
    fn where_there_is_room_nothing_is_changed() {
        let on = screen(0.0, 1920.0, 1080.0, 1.0);
        assert_eq!(at_first(on), Change { least: SETTINGS.least, size: None, at: None });
        // Nor what the user has made of it, partly off the screen as it may be.
        let theirs = change(&SETTINGS, (1500.0, 500.0), (900.0, 600.0), 1.0, None, &[on]).unwrap();
        assert_eq!(theirs, Change { least: SETTINGS.least, size: None, at: None });
    }

    #[test]
    fn a_window_whose_display_has_gone_comes_to_the_one_with_the_mouse() {
        let (one, two) = (screen(0.0, 1366.0, 768.0, 1.0), screen(1366.0, 1920.0, 1080.0, 1.0));
        let far = (5000.0, 100.0);
        let moved = change(&SETTINGS, far, (1000.0, 740.0), 1.0, Some((2000.0, 500.0)), &[one, two]).unwrap();
        assert_eq!(moved.size, None);
        assert!(moved.at.unwrap().0 > 1366.0);
        // On the smaller one it is made smaller as well.
        let moved = change(&SETTINGS, far, (1000.0, 740.0), 1.0, None, &[one]).unwrap();
        assert_eq!(moved.size, Some((1000.0, 688.0)));
        assert_eq!(change(&SETTINGS, far, (1000.0, 740.0), 1.0, None, &[]), None);
    }
}
