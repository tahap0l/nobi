//! What else is on the screen: the windows of other programs, where they are and whose. They are looked
//! at for two things. When a film, a game or a talk fills the display the mascot is on, it goes, and comes
//! back when that is over; on another display it would have stayed. And it can sit on a window and ride
//! along with it (`perch.rs`).
//!
//! Nothing is read but places and process numbers: no titles and no pictures, and no system asks
//! the user for a permission for it. Each system says in its own way that something has changed
//! (`x11.rs`, `win.rs`, `mac.rs`), and only then is it looked at. Programs that draw through Wayland
//! can't be seen from here; Settings says so.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::AppHandle;

use crate::later::Later;
use crate::{buddy, perch, presence, quiet, stand};

#[cfg(target_os = "macos")]
#[path = "desk/mac.rs"]
mod system;
#[cfg(windows)]
#[path = "desk/win.rs"]
mod system;
#[cfg(target_os = "linux")]
#[path = "desk/x11.rs"]
mod system;

/// x, y, width, height, in the unit places are saved in (`buddy::IN_POINTS`).
pub type Rect = (f64, f64, f64, f64);

/// A window as the systems tell of it, the front one first in a list of them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Pane {
    /// The system's number for it.
    pub id: u64,
    /// The process it belongs to; 0 where nobody says.
    pub owner: u32,
    pub at: Rect,
    /// Only made as large as it can be, with its title bar: where the taskbar hides itself that is as
    /// large as the display, and still no film.
    pub maximised: bool,
    /// A program's own window, with a frame somebody can take hold of: no menu, note or splash screen.
    pub framed: bool,
}

/// Whether nobody has a window there: the mouse goes through all of it (`passes`), as through what a recorder,
/// a game bar or a colour filter lays over the whole screen, or all of it is transparent (`alpha`, 0..1, where
/// the system says). That is no film, and in nobody's way: `panes` leaves it out.
pub fn is_veil(passes: bool, alpha: Option<f64>) -> bool {
    passes || alpha.is_some_and(|alpha| alpha <= 0.0)
}

/// Rounding, and games that are a pixel larger than the screen so as not to have it for themselves.
const CLOSE: f64 = 1.5;
/// A window that only reaches over from the next display isn't on this one.
const STRAY: f64 = 12.0;

/// Whose window fills the display `whole`, if one does. In front of it there may only stand others
/// of the same program: a player keeps its buttons in a window of their own.
pub fn filled_by(panes: &[Pane], whole: Rect) -> Option<u32> {
    let near = |a: f64, b: f64| (a - b).abs() < CLOSE;
    let edges = |r: Rect| [r.0, r.1, r.0 + r.2, r.1 + r.3];
    let fills = |r: Rect| edges(r).into_iter().zip(edges(whole)).all(|(a, b)| near(a, b));
    let is_here = |r: Rect| {
        (r.0 + r.2).min(whole.0 + whole.2) - r.0.max(whole.0) > STRAY
            && (r.1 + r.3).min(whole.1 + whole.3) - r.1.max(whole.1) > STRAY
    };
    let mut front = None;
    for pane in panes.iter().filter(|pane| is_here(pane.at)) {
        if front.is_some_and(|owner| owner != pane.owner) {
            return None;
        }
        if fills(pane.at) && !pane.maximised {
            return Some(pane.owner);
        }
        front = Some(pane.owner);
    }
    None
}

/// The windows that can be seen, the front one first; none of ours.
pub fn panes() -> Vec<Pane> {
    system::panes()
}

/// Tells where the window `on` of the process `owner` is, at every step while it is moved and once a second
/// besides; none when it can't be seen any more. Goes on until `tell` has heard enough. On a thread of its own.
pub fn ride(on: u64, owner: u32, tell: impl FnMut(Option<Rect>) -> bool) {
    system::ride(on, owner, tell);
}

/// The display the mascot is on, or will be: all of it.
fn its_display(app: &AppHandle) -> Option<Rect> {
    let s = crate::current(app);
    let at = stand::mascot().map(|(at, _)| at).or_else(|| buddy::home(app, &s))?;
    let size = buddy::size_for(s.buddy_size);
    let displays = buddy::displays(app);
    let k = |scale: f64| if buddy::IN_POINTS { 1.0 } else { scale };
    let on = displays.iter().map(|d| d.whole).find(|a| {
        let (x, y) = (at.0 + size.0 * k(a.scale) / 2.0, at.1 + size.1 * k(a.scale) / 2.0);
        x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h
    })?;
    Some((on.x, on.y, on.w, on.h))
}

/// Looks, and tells the mascot. An agent's own terminal over the whole screen is no film.
fn look(app: &AppHandle) {
    /// Nothing filled it at the last look.
    static FREE: AtomicBool = AtomicBool::new(true);
    let panes = system::panes();
    crate::aside::look(app, &panes);
    let filled = crate::current(app).quiet_fullscreen
        && its_display(app).and_then(|whole| filled_by(&panes, whole)).is_some_and(|owner| !quiet::is_at_work(owner));
    let was_free = FREE.swap(!filled, Ordering::SeqCst);
    // It goes at once, and is back only when it finds the display free twice: not between two
    // films, and not for the moment one passes over the desktop on the way to another window.
    if filled || was_free {
        presence::filled(app, filled);
    }
    perch::look(app);
}

/// Soon, when a window has found its place, and once more when it has come to rest.
static SOON: Later = Later::new("desk-soon", Duration::from_millis(80), look);
static REST: Later = Later::new("desk-rest", Duration::from_millis(1200), look);

/// Something about the windows has changed, or about which display matters.
pub fn changed(app: &AppHandle) {
    SOON.poke(app);
    REST.poke(app);
}

/// Hears of the windows from now on.
pub fn watch(app: &AppHandle) {
    system::watch(app.clone());
    changed(app);
}

#[cfg(test)]
mod tests {
    use super::*;

    const LEFT: Rect = (0.0, 0.0, 1920.0, 1080.0);
    const RIGHT: Rect = (1920.0, 0.0, 1280.0, 1024.0);

    fn pane(owner: u32, x: f64, y: f64, w: f64, h: f64) -> Pane {
        Pane { id: 0, owner, at: (x, y, w, h), maximised: false, framed: true }
    }

    /// Wherever this runs with windows on a screen, the system itself is asked.
    #[test]
    fn whoever_rides_on_a_window_hears_where_the_list_says_it_is() {
        for pane in panes().into_iter().take(5) {
            let (mut heard, mut times) = (None, 0);
            ride(pane.id, pane.owner, |at| {
                (heard, times) = (at, times + 1);
                false
            });
            assert_eq!(times, 1, "it is told at once, and no more once it has heard enough");
            // One that moves just now, or closes, says nothing.
            if panes().contains(&pane) {
                assert_eq!(heard, Some(pane.at), "{pane:?}");
            }
        }
    }

    #[test]
    fn a_film_fills_its_display_and_no_other() {
        let film = pane(7, 0.0, 0.0, 1920.0, 1080.0);
        assert_eq!(filled_by(&[film], LEFT), Some(7));
        assert_eq!(filled_by(&[film], RIGHT), None, "on the other display it stays");
        let mail = pane(3, 2000.0, 100.0, 900.0, 700.0);
        assert_eq!(filled_by(&[mail, film], LEFT), Some(7), "whoever writes a mail on the other one still watches it");
        assert_eq!(filled_by(&[pane(9, -1.0, -1.0, 1922.0, 1082.0)], LEFT), Some(9), "a game a pixel larger");
    }

    #[test]
    fn what_nobody_sees_or_touches_is_no_window() {
        assert!(is_veil(true, None), "the mouse goes through it");
        assert!(is_veil(true, Some(1.0)), "a colour filter is seen, and still in nobody's way");
        assert!(is_veil(false, Some(0.0)), "wholly transparent");
        for alpha in [None, Some(1.0), Some(0.004)] {
            assert!(!is_veil(false, alpha), "{alpha:?}");
        }
    }

    #[test]
    fn a_window_as_large_as_the_desktop_is_no_film() {
        assert_eq!(filled_by(&[pane(7, 0.0, 0.0, 1920.0, 1040.0)], LEFT), None, "the taskbar is still there");
        let editor = Pane { maximised: true, ..pane(7, 0.0, 0.0, 1920.0, 1080.0) };
        assert_eq!(filled_by(&[editor], LEFT), None, "the taskbar hides, and somebody works");
        assert_eq!(filled_by(&[editor, pane(8, 0.0, 0.0, 1920.0, 1080.0)], LEFT), None, "in front of a film");
        assert_eq!(filled_by(&[pane(7, 0.0, 0.0, 3200.0, 1080.0)], LEFT), None, "over both displays");
        assert_eq!(filled_by(&[], LEFT), None);
    }

    #[test]
    fn what_stands_in_front_of_it_says_whether_it_is_being_watched() {
        let film = pane(7, 0.0, 0.0, 1920.0, 1080.0);
        assert_eq!(filled_by(&[pane(7, 600.0, 900.0, 700.0, 90.0), film], LEFT), Some(7), "the player's own buttons");
        assert_eq!(
            filled_by(&[pane(3, 300.0, 200.0, 900.0, 600.0), film], LEFT),
            None,
            "somebody works in front of it"
        );
        let film_right = pane(7, 1920.0, 0.0, 1280.0, 1024.0);
        assert_eq!(
            filled_by(&[pane(3, 100.0, 100.0, 1828.0, 700.0), film_right], RIGHT),
            Some(7),
            "eight pixels of a window next door are in nobody's way"
        );
    }
}
