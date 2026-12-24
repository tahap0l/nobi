// Windows: the extended style that keeps the island and the desktop mascot out
// of the way, and who may have them in a picture of the screen.
//
// tao keeps its own idea of a window's flags and, whenever one changes (the
// click-through flag on every crossing of the island, a show, focusable), it
// writes the whole GWL_EXSTYLE again from that idea: WS_EX_TOOLWINDOW gone,
// WS_EX_APPWINDOW added (so Alt-Tab and Task View list the window), and
// WS_EX_NOACTIVATE only for a window declared unfocusable. `island.rs` calls
// `restyle` right after every such change, on the main thread, before the
// window handles any input.

use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};

use windows::Win32::Foundation::HWND;
use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetWindowDisplayAffinity, GetWindowLongPtrW, IsWindow, IsWindowVisible, SetForegroundWindow,
    SetWindowDisplayAffinity, SetWindowLongPtrW, GWL_EXSTYLE, WDA_EXCLUDEFROMCAPTURE, WDA_NONE, WS_EX_APPWINDOW,
    WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
};

// island.rs spells the bits out so its tests run everywhere; they must be these.
const _: () = assert!(super::WS_EX_NOACTIVATE == WS_EX_NOACTIVATE.0 as isize);
const _: () = assert!(super::WS_EX_TOOLWINDOW == WS_EX_TOOLWINDOW.0 as isize);
const _: () = assert!(super::WS_EX_APPWINDOW == WS_EX_APPWINDOW.0 as isize);

/// Puts the window's extended style back the way `super::ex_style` wants it:
/// not in Alt-Tab, and not activated by a click unless `typing`.
pub fn restyle(hwnd: *mut c_void, typing: bool) {
    if hwnd.is_null() {
        return;
    }
    let hwnd = HWND(hwnd);
    unsafe {
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let want = super::ex_style(ex, typing);
        if want != ex {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, want);
        }
    }
}

// ── In pictures of the screen, or not ────────────────────────────────────────

/// "Not in shared screens" (`Settings::not_shared`).
static NOT_SHARED: AtomicBool = AtomicBool::new(false);
/// So many are just taking a picture that Nobi's windows aren't to be in (`look/win.rs`).
static LOOKS: AtomicU32 = AtomicU32::new(0);

/// True of a window that is shown. Of a hidden one that was shown before Windows says no, whatever it was told, and yes
/// again as soon as that is shown.
fn is_unseen(hwnd: HWND) -> bool {
    let mut now = WDA_NONE.0;
    // SAFETY: a window of this process, and `now` is written to only during the call.
    unsafe { GetWindowDisplayAffinity(hwnd, &mut now) }.is_ok() && now != WDA_NONE.0
}

fn hide_from_pictures(hwnd: HWND) {
    if !is_unseen(hwnd) {
        // SAFETY: a window of this process; one that is gone is an error, and no more.
        let _ = unsafe { SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE) };
    }
}

/// Pictures may have it again, if nothing speaks against that. Said of a window that is hidden, Windows 11 draws an
/// empty box with its title where it would be, and leaves it there until somebody has shown the window and hidden it
/// again: the box "Nobi listens" that stood on the desktop until 4.6.4. So it is said when the window is next shown
/// (`island::change_flags`), and not at all of one that was never kept out.
pub fn may_be_seen(hwnd: *mut c_void) {
    let hwnd = HWND(hwnd);
    if hwnd.is_invalid() || NOT_SHARED.load(Ordering::SeqCst) || LOOKS.load(Ordering::SeqCst) > 0 {
        return;
    }
    // SAFETY: a question, and the word about a window of this process.
    unsafe {
        if IsWindowVisible(hwnd).as_bool() && is_unseen(hwnd) {
            let _ = SetWindowDisplayAffinity(hwnd, WDA_NONE);
        }
    }
}

/// The user's wish for all of them, and what follows for this one.
pub fn keep_from_view(hwnd: *mut c_void, not_shared: bool) {
    NOT_SHARED.store(not_shared, Ordering::SeqCst);
    if not_shared {
        hide_from_pictures(HWND(hwnd));
    } else {
        may_be_seen(hwnd);
    }
}

/// These windows, out of every picture for as long as this lives.
pub struct Unseen(Vec<isize>);

impl Unseen {
    pub fn new(windows: impl Iterator<Item = *mut c_void>) -> Unseen {
        LOOKS.fetch_add(1, Ordering::SeqCst);
        Unseen(windows.inspect(|&hwnd| hide_from_pictures(HWND(hwnd))).map(|hwnd| hwnd as isize).collect())
    }
}

impl Drop for Unseen {
    fn drop(&mut self) {
        LOOKS.fetch_sub(1, Ordering::SeqCst);
        for &hwnd in &self.0 {
            may_be_seen(hwnd as *mut c_void);
        }
    }
}

/// The window in front now, as a number (0: none).
pub fn foreground() -> isize {
    unsafe { GetForegroundWindow().0 as isize }
}

/// Gives the foreground back to `previous` (from `foreground`) while the
/// island (`island`) still has it and `previous` is still a visible window.
/// The foreground window may hand the foreground on, so Windows allows it.
pub fn give_back(previous: isize, island: isize) {
    if previous == 0 || island == 0 {
        return;
    }
    unsafe {
        if GetForegroundWindow().0 as isize != island {
            return;
        }
        let previous = HWND(previous as *mut c_void);
        if IsWindow(Some(previous)).as_bool() && IsWindowVisible(previous).as_bool() {
            let _ = SetForegroundWindow(previous);
        }
    }
}

#[cfg(test)]
mod tests {
    use windows::core::w;
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DestroyWindow, ShowWindow, SW_HIDE, SW_SHOWNOACTIVATE, WS_CAPTION,
    };

    use super::*;

    /// One test for all of it: the user's wish is the same for every window.
    #[test]
    fn of_a_hidden_window_nobody_says_that_pictures_may_have_it() {
        // SAFETY: a window of this thread's own, gone at the end.
        let hwnd = unsafe {
            CreateWindowExW(
                WS_EX_TOOLWINDOW,
                w!("STATIC"),
                w!("test"),
                WS_CAPTION,
                0,
                0,
                200,
                60,
                None,
                None,
                None,
                None,
            )
        }
        .expect("a window");
        let is_shown = |on: bool| {
            // SAFETY: that window.
            let _ = unsafe { ShowWindow(hwnd, if on { SW_SHOWNOACTIVATE } else { SW_HIDE }) };
            may_be_seen(hwnd.0);
        };
        keep_from_view(hwnd.0, true);
        // Without a desktop of its own a test may find that Windows keeps nothing out of anything.
        if is_unseen(hwnd) {
            keep_from_view(hwnd.0, false);
            assert!(is_unseen(hwnd), "hidden: that waits");
            is_shown(true);
            assert!(!is_unseen(hwnd), "shown: now it may");
            {
                let _look = Unseen::new([hwnd.0].into_iter());
                assert!(is_unseen(hwnd));
                may_be_seen(hwnd.0);
                assert!(is_unseen(hwnd), "in the middle of a look nothing changes that");
                is_shown(false);
            }
            // SAFETY: that window.
            let _ = unsafe { ShowWindow(hwnd, SW_SHOWNOACTIVATE) };
            assert!(is_unseen(hwnd), "hidden meanwhile: that waits, too");
            may_be_seen(hwnd.0);
            assert!(!is_unseen(hwnd));
        }
        // SAFETY: that window.
        let _ = unsafe { DestroyWindow(hwnd) };
    }
}
