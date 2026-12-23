//! The ring on Windows.

use tauri::WebviewWindow;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, VIRTUAL_KEY, VK_ESCAPE, VK_LBUTTON, VK_MBUTTON, VK_RBUTTON, VK_XBUTTON1, VK_XBUTTON2,
};

use crate::look::Rect;

/// Nothing in it takes the mouse.
pub fn let_everything_through(win: &WebviewWindow) {
    crate::island::change_flags(win, |win| {
        let _ = win.set_ignore_cursor_events(true);
    });
}

pub fn must_be_cut() -> bool {
    false
}

pub fn cut(_: &WebviewWindow, _: Option<(Rect, f64, Option<Rect>)>) {}

/// The buttons of the mouse, whichever is the user's left one, and Escape.
const KEYS: [VIRTUAL_KEY; 6] = [VK_LBUTTON, VK_RBUTTON, VK_MBUTTON, VK_XBUTTON1, VK_XBUTTON2, VK_ESCAPE];

/// Whether somebody presses one of them, wherever that is.
pub struct Hand {
    /// Nothing was down at the last look: what was pressed before the ring came says nothing.
    free: bool,
}

impl Hand {
    pub fn new() -> Option<Hand> {
        // What was pressed until now has been told with that.
        looks();
        Some(Hand { free: false })
    }

    /// Whether something was pressed since the last look, however short.
    pub fn presses(&mut self) -> bool {
        let (down, was_down) = looks();
        let presses = self.free && (down || was_down);
        self.free = !down;
        presses
    }
}

/// Whether one of them is down, and whether one was since somebody last asked.
fn looks() -> (bool, bool) {
    // SAFETY: a question without pointers.
    let all = KEYS.map(|key| unsafe { GetAsyncKeyState(i32::from(key.0)) });
    (all.iter().any(|state| *state < 0), all.iter().any(|state| state & 1 != 0))
}
