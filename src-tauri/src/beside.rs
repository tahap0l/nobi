//! A click beside the mascot is meant for what lies under its window. The window is a box, and the
//! mascot fills less than half of it; the bubble keeps room for its shadow all round. So each of the
//! two pages says which parts of its window it draws (`window_parts`), and the rest lets the mouse past.
//!
//! X11 keeps such a shape with the window, and that is all there is to do on Linux.
//!
//! Windows and macOS know only the whole window: it takes the mouse, or it doesn't, and then it never
//! hears of it again. So **taking the mouse is how it rests**. Only when the pointer comes over an empty
//! part (`noticed`: the page sees that on Windows, a tracking area on macOS) does it step aside. From then
//! on somebody looks where the pointer is, 30 times a second while it moves, and the window takes the
//! mouse again as soon as the pointer is on the drawing or has left the box. It steps aside for `SLICE` at
//! a time, and the one who looks has to ask for each: should that thread stop, or wait for something that
//! doesn't come, the window is solid again by itself. A click that is lost is a small thing; a mascot
//! nobody can take hold of any more is not.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, WebviewWindow};

use crate::later::Later;
use crate::{buddy, island, talk};

/// A part of a window: x, y, width, height, in logical pixels.
pub type Part = (f64, f64, f64, f64);

/// It lets the mouse past for so long; to go on, it has to be asked again.
const SLICE: Duration = Duration::from_millis(250);
/// How soon the next look comes: the pointer moves, has just come to rest, or lies still.
const LOOKS: [Duration; 3] = [Duration::from_millis(33), Duration::from_millis(100), Duration::from_millis(200)];
const JUST_RESTS: Duration = Duration::from_secs(1);
const LIES_STILL: Duration = Duration::from_secs(10);
/// More than any drawing needs: a page that sends as many has gone wrong.
const MOST: usize = 2_000;

/// A window with empty parts.
struct Window {
    label: &'static str,
    /// What it draws, as its page said last; none: all of it counts.
    parts: Mutex<Option<Vec<Part>>>,
    /// Somebody looks after the pointer.
    looked_after: AtomicBool,
    /// It lets the mouse past, as far as it was told last.
    aside: AtomicBool,
    solid_again: Later,
}

static MASCOT: Window = Window::new(buddy::LABEL, Later::new("mascot-solid", SLICE, |app| MASCOT.tell(app, false)));
static BUBBLE: Window = Window::new(talk::LABEL, Later::new("talk-solid", SLICE, |app| BUBBLE.tell(app, false)));

/// Whether `at` is on one of the parts.
fn is_on(parts: &[Part], at: (f64, f64)) -> bool {
    parts.iter().any(|p| at.0 >= p.0 && at.0 < p.0 + p.2 && at.1 >= p.1 && at.1 < p.1 + p.3)
}

/// Whether `at` is in a window of `size`, but beside all it draws.
fn is_beside(parts: Option<&[Part]>, size: (f64, f64), at: (f64, f64)) -> bool {
    let inside = at.0 >= 0.0 && at.1 >= 0.0 && at.0 < size.0 && at.1 < size.1;
    inside && parts.is_some_and(|parts| !is_on(parts, at))
}

/// When to look again: often while the pointer moves, seldom while it lies there.
#[derive(Default)]
struct Pace {
    last: Option<((f64, f64), Instant)>,
}

impl Pace {
    fn next(&mut self, at: (f64, f64), now: Instant) -> Duration {
        let since = match self.last {
            Some((was, since)) if was == at => since,
            _ => now,
        };
        self.last = Some((at, since));
        let rests = now.duration_since(since);
        LOOKS[usize::from(rests >= JUST_RESTS) + usize::from(rests >= LIES_STILL)]
    }
}

impl Window {
    const fn new(label: &'static str, solid_again: Later) -> Window {
        Window {
            label,
            parts: Mutex::new(None),
            looked_after: AtomicBool::new(false),
            aside: AtomicBool::new(false),
            solid_again,
        }
    }

    fn parts(&self) -> MutexGuard<'_, Option<Vec<Part>>> {
        self.parts.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Lets the mouse past, or takes it. What is told last holds: the main thread does one after the other.
    fn tell(&self, app: &AppHandle, aside: bool) {
        self.aside.store(aside, Ordering::SeqCst);
        if let Some(win) = app.get_webview_window(self.label) {
            island::change_flags(&win, move |win| {
                let _ = win.set_ignore_cursor_events(aside);
            });
        }
    }

    /// Where the pointer is in the window, while it is beside what is drawn there.
    fn pointer_beside(&self, app: &AppHandle) -> Option<(f64, f64)> {
        let win = app.get_webview_window(self.label).filter(|win| win.is_visible().unwrap_or(false))?;
        let size = win.inner_size().ok()?.to_logical::<f64>(win.scale_factor().ok()?);
        let at = island::pointer_over(app, &win)?;
        is_beside(self.parts().as_deref(), (size.width, size.height), at).then_some(at)
    }

    /// The pointer came over the window, or moved there: aside with it, if nothing is drawn at that place.
    fn noticed(&'static self, app: &AppHandle) {
        if self.looked_after.load(Ordering::SeqCst) || self.pointer_beside(app).is_none() {
            return;
        }
        if self.looked_after.swap(true, Ordering::SeqCst) {
            return;
        }
        let handle = app.clone();
        let started = std::thread::Builder::new().name("beside".into()).spawn(move || self.look_after(&handle));
        if started.is_err() {
            self.looked_after.store(false, Ordering::SeqCst);
        }
    }

    /// Aside for as long as the pointer is beside the drawing.
    fn look_after(&'static self, app: &AppHandle) {
        /// Whatever ends the looking, the window takes the mouse again.
        struct Solid<'a>(&'static Window, &'a AppHandle);
        impl Drop for Solid<'_> {
            fn drop(&mut self) {
                self.0.tell(self.1, false);
                self.0.looked_after.store(false, Ordering::SeqCst);
            }
        }
        let _solid = Solid(self, app);
        let mut pace = Pace::default();
        while let Some(at) = self.pointer_beside(app) {
            // Before the first word of it, so that no word is without its end.
            self.solid_again.poke(app);
            if !self.aside.load(Ordering::SeqCst) {
                self.tell(app, true);
            }
            std::thread::sleep(pace.next(at, Instant::now()));
        }
    }
}

fn of(label: &str) -> Option<&'static Window> {
    [&MASCOT, &BUBBLE].into_iter().find(|window| window.label == label)
}

/// Whether the window has to step aside for the mouse, instead of having a shape of its own. In a debug
/// build it can be tried on Linux, too (`NOBI_BESIDE=1`).
fn steps_aside() -> bool {
    cfg!(not(target_os = "linux")) || (cfg!(debug_assertions) && std::env::var_os("NOBI_BESIDE").is_some())
}

/// A page says which parts of its window it draws, in its own pixels, of which the window is `wide`.
/// None: all of it is solid, because something moves in it, or nobody knows yet.
#[tauri::command]
pub fn window_parts(window: WebviewWindow, parts: Option<Vec<Part>>, wide: f64) {
    let Some(which) = of(window.label()) else { return };
    let inner = window.inner_size().ok().zip(window.scale_factor().ok());
    let k = inner.map_or(1.0, |(size, scale)| size.to_logical::<f64>(scale).width / wide);
    let fine = |p: &Part| [p.0, p.1, p.2, p.3].iter().all(|v| v.is_finite()) && p.2 > 0.0 && p.3 > 0.0;
    // Nothing drawn at all would be a window nobody can touch: that is not to be had.
    let parts = parts
        .filter(|parts| k.is_finite() && k > 0.0 && !parts.is_empty() && parts.len() <= MOST && parts.iter().all(fine))
        .map(|parts| parts.into_iter().map(|p| (p.0 * k, p.1 * k, p.2 * k, p.3 * k)).collect::<Vec<Part>>());
    #[cfg(target_os = "linux")]
    if !steps_aside() {
        shape(&window, parts.as_deref());
    }
    *which.parts() = parts;
    #[cfg(target_os = "linux")]
    if window.label() == talk::LABEL {
        talk::has_come(&window);
    }
}

/// What the page of that window draws in it, as it said last.
#[cfg(target_os = "linux")]
pub fn drawn(win: &WebviewWindow) -> Option<Vec<Part>> {
    of(win.label())?.parts().clone()
}

/// Linux: the X server keeps the shape, through GTK, for as long as the window lives.
#[cfg(target_os = "linux")]
fn shape(win: &WebviewWindow, parts: Option<&[Part]>) {
    use gtk::cairo::{RectangleInt, Region};
    use gtk::prelude::WidgetExt;
    let Ok(window) = win.gtk_window() else { return };
    let region = parts.map(|parts| {
        let whole = |&(x, y, w, h): &Part| {
            let (left, top) = (x.floor() as i32, y.floor() as i32);
            RectangleInt::new(left, top, (x + w).ceil() as i32 - left, (y + h).ceil() as i32 - top)
        };
        Region::create_rectangles(&parts.iter().map(whole).collect::<Vec<_>>())
    });
    window.input_shape_combine_region(region.as_ref());
}

/// The pointer is over a part of the page where nothing is drawn. (Windows. On macOS a page hears of the
/// pointer only while its window has the keyboard, which the mascot's never has: see `mac_track.rs`.)
#[tauri::command]
pub fn window_beside(app: AppHandle, window: WebviewWindow) {
    if let Some(which) = of(window.label()).filter(|_| steps_aside()) {
        which.noticed(&app);
    }
}

/// The pointer moved over one of the windows, as the system says.
#[cfg(target_os = "macos")]
pub fn pointer_moved(app: &AppHandle) {
    for which in [&MASCOT, &BUBBLE] {
        which.noticed(app);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SIZE: (f64, f64) = (124.0, 156.0);
    /// A body, and a wing beside it.
    const DRAWN: [Part; 2] = [(24.0, 30.0, 76.0, 94.0), (100.0, 60.0, 14.0, 20.0)];

    #[test]
    fn only_the_empty_parts_of_the_window_let_the_mouse_past() {
        let beside = |x, y| is_beside(Some(&DRAWN), SIZE, (x, y));
        assert!(beside(5.0, 5.0) && beside(120.0, 150.0) && beside(110.0, 40.0));
        assert!(!beside(60.0, 80.0), "on its body");
        assert!(!beside(105.0, 65.0), "on its wing");
        assert!(!beside(-1.0, 5.0) && !beside(124.0, 5.0) && !beside(60.0, 156.0), "out of the window it is nobody's");
    }

    #[test]
    fn a_window_nobody_has_described_is_solid() {
        assert!(!is_beside(None, SIZE, (5.0, 5.0)));
        assert!(
            is_beside(Some(&[]), SIZE, (5.0, 5.0)),
            "which is why an empty list is taken for none (`window_parts`)"
        );
    }

    #[test]
    fn it_looks_often_while_the_pointer_moves_and_always_before_the_slice_is_over() {
        let start = Instant::now();
        let mut pace = Pace::default();
        let after = |s: f64| start + Duration::from_secs_f64(s);
        assert_eq!(pace.next((5.0, 5.0), after(0.0)), LOOKS[0]);
        assert_eq!(pace.next((6.0, 5.0), after(0.5)), LOOKS[0]);
        assert_eq!(pace.next((6.0, 5.0), after(1.0)), LOOKS[0]);
        assert_eq!(pace.next((6.0, 5.0), after(1.6)), LOOKS[1], "it has come to rest");
        assert_eq!(pace.next((6.0, 5.0), after(11.0)), LOOKS[2], "and lies there");
        assert_eq!(pace.next((7.0, 5.0), after(11.2)), LOOKS[0], "on it goes");
        assert!(LOOKS.iter().all(|look| *look + Duration::from_millis(40) < SLICE));
    }
}
