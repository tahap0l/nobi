//! How large a pixel of the island's page is: the text size set in the system, times
//! the size the user chose for the island.
//!
//! WebKitGTK and WebView2 enlarge a whole page by the system's text size ("Large text",
//! a scaled KDE screen, Windows' accessibility settings). A window that doesn't grow
//! with it cuts the page off, and what stands on the right are the buttons that decide.
//! So the page says how large its pixels are (`page_scale`), and the window and all that
//! is measured in it follow: `island::placement`, the pointer, the part that takes the
//! mouse. Where the screen has no room for that, the page is made smaller instead.
//!
//! The desktop mascot has a size of its own in the settings and no text in it: its page
//! is held at the plain size.

use std::sync::atomic::{AtomicU64, Ordering};

use tauri::{AppHandle, WebviewWindow};

/// Text sizes a system has: anything else is a page that measured itself in the middle
/// of a move to another display.
const TEXT: (f64, f64) = (0.5, 4.0);
/// The part of a display the island may take at most.
const ROOM: (f64, f64) = (0.98, 0.9);
/// What it has to hold of the window. The rest of its height is air for a free pill's shadow (`place.rs`), and no
/// reason to make an island smaller.
const HOLDS: (f64, f64) = (crate::place::PANEL_W, 500.0);

/// A number read and written as one.
struct Real(AtomicU64);

impl Real {
    const fn one() -> Self {
        Self(AtomicU64::new(0x3FF0_0000_0000_0000))
    }
    fn get(&self) -> f64 {
        f64::from_bits(self.0.load(Ordering::Relaxed))
    }
    fn set(&self, v: f64) {
        self.0.store(v.to_bits(), Ordering::Relaxed);
    }
}

/// Logical pixels to a pixel of the island's page.
static ISLAND: Real = Real::one();
/// The system's text size as the island's page has told it.
static TEXT_SIZE: Real = Real::one();
/// The zoom the island's page and the mascot's have been given.
static ISLAND_ZOOM: Real = Real::one();
static MASCOT_ZOOM: Real = Real::one();

/// Logical pixels to a pixel of the island's page.
pub fn island() -> f64 {
    ISLAND.get()
}

/// The size the island gets (logical pixels to a page pixel) and the zoom its page
/// needs for that, for the system's text size, the user's choice in per cent, and the
/// display's size in logical pixels.
fn fit(text: f64, percent: u32, (w, h): (f64, f64)) -> (f64, f64) {
    let wanted = text * f64::from(percent) / 100.0;
    let room = (w * ROOM.0 / HOLDS.0).min(h * ROOM.1 / HOLDS.1);
    // Hundredths: a measured 1.4999 and a 1.5 are the same size.
    let size = (wanted.min(room).max(TEXT.0) * 100.0).round() / 100.0;
    (size, size / text)
}

/// The text size in what a page tells of its pixels: `ratio` physical ones, on a display
/// of `scale`, at the page's own `zoom`.
fn text_of(ratio: f64, scale: f64, zoom: f64) -> Option<f64> {
    let text = ratio / scale.max(0.1) / zoom.max(0.1);
    (text.is_finite() && (TEXT.0..=TEXT.1).contains(&text)).then(|| (text * 100.0).round() / 100.0)
}

/// Works the island's size out anew: the text size, the settings or the display changed.
/// True when the window has to be placed again.
pub fn refresh(app: &AppHandle, percent: u32, display: (f64, f64)) -> bool {
    let Some(win) = crate::island::window(app) else { return false };
    let (size, zoom) = fit(TEXT_SIZE.get(), percent, display);
    give(&win, &ISLAND_ZOOM, zoom);
    let changed = (size - ISLAND.get()).abs() > 0.004;
    ISLAND.set(size);
    changed
}

fn give(win: &WebviewWindow, known: &Real, zoom: f64) {
    if (known.get() - zoom).abs() > 0.0005 {
        known.set(zoom);
        let _ = win.set_zoom(zoom);
    }
}

/// The page of `win` says how large its pixels are (`devicePixelRatio`: the display's
/// scale, the text size and the page's own zoom, all in one). True when the island has to
/// be sized and placed again.
pub fn heard(win: &WebviewWindow, ratio: f64) -> bool {
    // A Mac has no text size for whole pages, and its web view counts the zoom or not,
    // depending on the version.
    if cfg!(target_os = "macos") {
        return false;
    }
    let of_the_island = win.label() == crate::island::WINDOW_LABEL;
    let zoom = if of_the_island { &ISLAND_ZOOM } else { &MASCOT_ZOOM };
    let scale = win.scale_factor().unwrap_or(1.0);
    let Some(text) = text_of(ratio, scale, zoom.get()) else { return false };
    if !of_the_island {
        give(win, zoom, 1.0 / text);
        return false;
    }
    if (text - TEXT_SIZE.get()).abs() < 0.004 {
        return false;
    }
    crate::log::line(format!("the system's text size is {:.0} %: the island follows it", text * 100.0));
    TEXT_SIZE.set(text);
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    const DISPLAY: (f64, f64) = (1920.0, 1080.0);

    #[test]
    fn the_window_grows_with_the_system_s_text_and_the_user_s_choice() {
        // As always: a page pixel is a logical one.
        assert_eq!(fit(1.0, 100, DISPLAY), (1.0, 1.0));
        // Large text: the engine enlarges the page by itself, so only the window follows.
        assert_eq!(fit(1.25, 100, DISPLAY), (1.25, 1.0));
        assert_eq!(fit(1.5, 100, DISPLAY), (1.5, 1.0));
        // The user's own choice is the page's zoom.
        assert_eq!(fit(1.0, 130, DISPLAY), (1.3, 1.3));
        let (size, zoom) = fit(1.5, 80, DISPLAY);
        assert_eq!((size, (zoom * 100.0).round()), (1.2, 80.0));
    }

    #[test]
    fn it_never_leaves_the_display() {
        // A small laptop with twice the text: the page is made smaller, not cut off.
        let (size, zoom) = fit(2.0, 100, (1366.0, 768.0));
        assert!(size * crate::place::PANEL_W <= 1366.0 && size * crate::place::PANEL_H <= 768.0, "{size}");
        assert!(zoom < 1.0 && (zoom * 2.0 - size).abs() < 0.01, "{zoom}");
        // Nor does it become unreadable on a display that says it is tiny.
        assert!(fit(1.0, 100, (100.0, 100.0)).0 >= 0.5);
    }

    #[test]
    fn the_text_size_is_what_is_left_of_the_ratio() {
        assert_eq!(text_of(1.5, 1.0, 1.0), Some(1.5));
        assert_eq!(text_of(2.0, 2.0, 1.0), Some(1.0), "a display of twice the pixels");
        assert_eq!(text_of(1.2, 1.0, 0.8), Some(1.5), "with the page at 80 %");
        assert_eq!(text_of(2.499, 2.0, 1.0), Some(1.25));
        // Measured in the middle of a move between two displays, or nonsense.
        assert_eq!(text_of(9.0, 1.0, 1.0), None);
        assert_eq!(text_of(f64::NAN, 1.0, 1.0), None);
        assert_eq!(text_of(0.0, 1.0, 1.0), None);
    }
}
