//! The ring on a Mac.

use tauri::WebviewWindow;

use crate::look::Rect;

/// Nothing in it takes the mouse.
pub fn let_everything_through(win: &WebviewWindow) {
    let _ = win.set_ignore_cursor_events(true);
}

pub fn must_be_cut() -> bool {
    false
}

pub fn cut(_: &WebviewWindow, _: Option<(Rect, f64, Option<Rect>)>) {}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGEventSourceCounterForEventType(state: i32, kind: u32) -> u32;
}

/// `kCGEventSourceStateCombinedSessionState`
const SESSION: i32 = 0;
/// `kCGEventLeftMouseDown`, `kCGEventRightMouseDown`, `kCGEventOtherMouseDown`
const PRESSES: [u32; 3] = [1, 3, 25];

/// Whether somebody presses a button of the mouse, wherever that is: macOS counts them, and needs nobody's leave to say
/// how many there were. Of a key only the bubble hears, while it has the keyboard: for more a program has to be allowed
/// to read everything that is typed.
pub struct Hand {
    counted: [u32; 3],
}

fn count() -> [u32; 3] {
    // SAFETY: a question without pointers.
    PRESSES.map(|kind| unsafe { CGEventSourceCounterForEventType(SESSION, kind) })
}

impl Hand {
    pub fn new() -> Option<Hand> {
        Some(Hand { counted: count() })
    }

    /// Whether something was pressed since the last look, however short.
    pub fn presses(&mut self) -> bool {
        let now = count();
        std::mem::replace(&mut self.counted, now) != now
    }
}
