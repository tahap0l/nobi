//! Windows' windows (`desk.rs`): the list of them from front to back, and word of a change from the
//! system's own events (`SetWinEventHook`). Those tell where a window is, never what is in it.

use std::cell::Cell;
use std::ffi::c_void;
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use tauri::AppHandle;
use windows::core::BOOL;
use windows::Win32::Foundation::{HWND, LPARAM, RECT};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, EnumWindows, GetForegroundWindow, GetLayeredWindowAttributes, GetMessageW, GetShellWindow,
    GetWindowLongPtrW, GetWindowThreadProcessId, IsIconic, IsWindowVisible, IsZoomed, MsgWaitForMultipleObjects,
    PeekMessageW, EVENT_OBJECT_LOCATIONCHANGE, EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MINIMIZEEND,
    EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MOVESIZEEND, EVENT_SYSTEM_MOVESIZESTART, GWL_EXSTYLE, GWL_STYLE,
    LAYERED_WINDOW_ATTRIBUTES_FLAGS, LWA_ALPHA, MSG, OBJID_WINDOW, PM_REMOVE, QS_ALLINPUT, WINEVENT_OUTOFCONTEXT,
    WINEVENT_SKIPOWNPROCESS, WS_CAPTION, WS_EX_LAYERED, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT, WS_THICKFRAME,
};

use super::{Pane, Rect};

fn process_of(win: HWND) -> u32 {
    let mut pid = 0;
    // SAFETY: a question about a window; one that has gone answers with nothing.
    unsafe { GetWindowThreadProcessId(win, Some(&mut pid)) };
    pid
}

/// One of the window manager's facts about a window, as large as it is there.
fn fact<T: Default>(win: HWND, which: windows::Win32::Graphics::Dwm::DWMWINDOWATTRIBUTE) -> Option<T> {
    let mut value = T::default();
    // SAFETY: the size given is that of the value it writes to.
    let asked = unsafe { DwmGetWindowAttribute(win, which, (&raw mut value).cast::<c_void>(), size_of::<T>() as u32) };
    asked.is_ok().then_some(value)
}

/// Where a window is seen; none when it isn't: minimised, or only there on paper (a Store app at rest,
/// one on another desktop), which is called cloaked.
fn place(win: HWND) -> Option<Rect> {
    // SAFETY: questions about a window; one that has gone answers with nothing.
    let shows = unsafe { IsWindowVisible(win).as_bool() && !IsIconic(win).as_bool() };
    if !shows || fact::<u32>(win, DWMWA_CLOAKED).unwrap_or(0) != 0 {
        return None;
    }
    // Without the invisible border GetWindowRect counts in.
    let r: RECT = fact(win, DWMWA_EXTENDED_FRAME_BOUNDS)?;
    Some((f64::from(r.left), f64::from(r.top), f64::from(r.right - r.left), f64::from(r.bottom - r.top)))
}

/// Whether nobody has a window there. Only one that is layered can be so: with the second style the mouse goes
/// through all of it, and its program may have made all of it transparent at once.
fn is_veil(win: HWND, more: isize) -> bool {
    let has = |bits: u32| more & bits as isize != 0;
    if !has(WS_EX_LAYERED.0) {
        return false;
    }
    let (mut alpha, mut how) = (0u8, LAYERED_WINDOW_ATTRIBUTES_FLAGS(0));
    // SAFETY: a question about a window; the answers are written to the two above. It has none for a window
    // whose every point has a transparency of its own.
    let told = unsafe { GetLayeredWindowAttributes(win, None, Some(&mut alpha), Some(&mut how)) };
    let whole = (told.is_ok() && how.0 & LWA_ALPHA.0 != 0).then(|| f64::from(alpha) / 255.0);
    super::is_veil(has(WS_EX_TRANSPARENT.0), whole)
}

/// The windows that can be seen, the front one first. None of ours, no taskbar, no tooltip and no overlay.
pub fn panes() -> Vec<Pane> {
    unsafe extern "system" fn collect(win: HWND, all: LPARAM) -> BOOL {
        // SAFETY: the list below, alive as long as the enumeration.
        let all = unsafe { &mut *(all.0 as *mut Vec<HWND>) };
        all.push(win);
        true.into()
    }
    let mut all: Vec<HWND> = Vec::new();
    // SAFETY: `collect` runs before this returns, on this thread. The windows are only asked about.
    let shell = unsafe {
        let _ = EnumWindows(Some(collect), LPARAM(&raw mut all as isize));
        process_of(GetShellWindow())
    };
    let me = std::process::id();
    all.into_iter()
        .filter_map(|win| {
            // SAFETY: as above.
            let (style, more) = unsafe { (GetWindowLongPtrW(win, GWL_STYLE), GetWindowLongPtrW(win, GWL_EXSTYLE)) };
            // Half of WS_CAPTION is a mere border, which a tooltip has too.
            let has = |bits: u32| style & bits as isize == bits as isize;
            let framed = has(WS_CAPTION.0) || has(WS_THICKFRAME.0);
            let owner = process_of(win);
            // The shell's own: the desktop behind everything, the taskbar, and what it draws over all to
            // switch windows; but the File Explorer's windows are its, too, and those have a frame.
            if more & WS_EX_TOOLWINDOW.0 as isize != 0
                || owner == me
                || (owner == shell && !framed)
                || is_veil(win, more)
            {
                return None;
            }
            // Full screen has neither a title bar nor a border to pull at, whatever it was before.
            // SAFETY: as above.
            let maximised = framed && unsafe { IsZoomed(win).as_bool() };
            Some(Pane { id: win.0 as usize as u64, owner, at: place(win)?, maximised, framed })
        })
        .collect()
}

static APP: OnceLock<AppHandle> = OnceLock::new();

thread_local! {
    /// The window in front, and the hook that hears of its program's moves: a video in a browser fills
    /// the screen without another window coming to the front.
    static FRONT: Cell<(HWND, HWINEVENTHOOK)> = const { Cell::new((HWND(std::ptr::null_mut()), HWINEVENTHOOK(std::ptr::null_mut()))) };
}

const HOOK: u32 = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;

/// Hears of the moves of the program whose window is in front now, and no longer of the last one's.
fn follow_front() {
    // SAFETY: hooks are set and taken back on this one thread, which has a message loop.
    let win = unsafe { GetForegroundWindow() };
    FRONT.with(|front| {
        let (was, hook) = front.get();
        if was == win {
            return;
        }
        if !hook.is_invalid() {
            let _ = unsafe { UnhookWinEvent(hook) };
        }
        let pid = process_of(win);
        // Process 0 would mean all of them.
        let next = if pid == 0 {
            HWINEVENTHOOK::default()
        } else {
            unsafe {
                SetWinEventHook(
                    EVENT_OBJECT_LOCATIONCHANGE,
                    EVENT_OBJECT_LOCATIONCHANGE,
                    None,
                    Some(heard),
                    pid,
                    0,
                    HOOK,
                )
            }
        };
        front.set((win, next));
    });
}

/// The system's word that something happened to a window. Called by this module's thread, out of its
/// message loop.
unsafe extern "system" fn heard(_: HWINEVENTHOOK, event: u32, win: HWND, object: i32, child: i32, _: u32, _: u32) {
    if let (EVENT_SYSTEM_MOVESIZESTART | EVENT_SYSTEM_MOVESIZEEND, Some(app)) = (event, APP.get()) {
        crate::aside::taken(app, event == EVENT_SYSTEM_MOVESIZESTART);
    }
    // A caret, a pointer and every button tell of their moves, too: only the window in front counts.
    let moves = event == EVENT_OBJECT_LOCATIONCHANGE;
    if moves && (object != OBJID_WINDOW.0 || child != 0 || FRONT.with(|front| front.get().0) != win) {
        return;
    }
    if !moves {
        follow_front();
    }
    if let Some(app) = APP.get() {
        super::changed(app);
    }
}

/// Waits for word of the windows on a thread of its own: nothing is asked again and again.
pub fn watch(app: AppHandle) {
    if APP.set(app).is_err() {
        return;
    }
    let _ = std::thread::Builder::new().name("desk".into()).spawn(|| {
        // SAFETY: `heard` is called on this thread only, out of the loop below, for as long as that runs.
        unsafe {
            SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, None, Some(heard), 0, 0, HOOK);
            SetWinEventHook(EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND, None, Some(heard), 0, 0, HOOK);
            SetWinEventHook(EVENT_SYSTEM_MOVESIZESTART, EVENT_SYSTEM_MOVESIZEEND, None, Some(heard), 0, 0, HOOK);
            follow_front();
            let mut message = MSG::default();
            while GetMessageW(&mut message, None, 0, 0).0 > 0 {
                DispatchMessageW(&message);
            }
        }
    });
}

thread_local! {
    /// The window somebody rides on with this thread's help, and whether it has moved since it was looked at.
    static RIDDEN: Cell<(HWND, bool)> = const { Cell::new((HWND(std::ptr::null_mut()), false)) };
}

/// Called by the system out of the wait in `ride`.
unsafe extern "system" fn moved(_: HWINEVENTHOOK, _: u32, win: HWND, object: i32, child: i32, _: u32, _: u32) {
    if object == OBJID_WINDOW.0 && child == 0 && RIDDEN.get().0 == win {
        RIDDEN.set((win, true));
    }
}

/// No more than a step a frame, however fast the mouse is.
const STEP: Duration = Duration::from_millis(12);

pub fn ride(on: u64, owner: u32, mut tell: impl FnMut(Option<Rect>) -> bool) {
    let win = HWND(on as usize as *mut c_void);
    RIDDEN.set((win, false));
    // SAFETY: the hook speaks through this thread's own messages, and is taken back before the thread ends.
    // One that is refused leaves the look once a second.
    unsafe {
        let its_thread = GetWindowThreadProcessId(win, None);
        let only = EVENT_OBJECT_LOCATIONCHANGE;
        let hook = SetWinEventHook(only, only, None, Some(moved), owner, its_thread, HOOK);
        while tell(place(win)) {
            std::thread::sleep(STEP);
            let until = Instant::now() + Duration::from_secs(1);
            loop {
                let mut message = MSG::default();
                while PeekMessageW(&mut message, None, 0, 0, PM_REMOVE).as_bool() {
                    DispatchMessageW(&message);
                }
                let left = until.saturating_duration_since(Instant::now());
                if RIDDEN.get().1 || left.is_zero() {
                    break;
                }
                MsgWaitForMultipleObjects(None, false, left.as_millis() as u32 + 1, QS_ALLINPUT);
            }
            RIDDEN.set((win, false));
        }
        if !hook.is_invalid() {
            let _ = UnhookWinEvent(hook);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::core::w;
    use windows::Win32::Foundation::COLORREF;
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DestroyWindow, SetLayeredWindowAttributes, WINDOW_EX_STYLE, WS_OVERLAPPED,
    };

    /// The system itself is asked, about windows nobody gets to see.
    #[test]
    fn a_window_the_mouse_goes_through_is_none() {
        let is_veil_with = |style: WINDOW_EX_STYLE, alpha: Option<u8>| {
            // SAFETY: a window of the system's own kind, without a parent, gone again below.
            unsafe {
                let win =
                    CreateWindowExW(style, w!("STATIC"), w!(""), WS_OVERLAPPED, 0, 0, 640, 480, None, None, None, None)
                        .expect("a window");
                if let Some(alpha) = alpha {
                    SetLayeredWindowAttributes(win, COLORREF(0), alpha, LWA_ALPHA).expect("a transparency");
                }
                let is = is_veil(win, GetWindowLongPtrW(win, GWL_EXSTYLE));
                let _ = DestroyWindow(win);
                is
            }
        };
        assert!(!is_veil_with(WINDOW_EX_STYLE(0), None), "a plain one");
        assert!(!is_veil_with(WS_EX_TRANSPARENT, None), "that alone only says when it is painted");
        assert!(!is_veil_with(WS_EX_LAYERED, None), "every point of it may have a transparency of its own");
        assert!(!is_veil_with(WS_EX_LAYERED, Some(1)), "hardly to be seen, but it takes the mouse");
        assert!(is_veil_with(WS_EX_LAYERED, Some(0)), "wholly transparent");
        assert!(is_veil_with(WS_EX_LAYERED | WS_EX_TRANSPARENT, Some(255)), "the mouse goes through it");
        assert!(is_veil_with(WS_EX_LAYERED | WS_EX_TRANSPARENT, None));
    }
}
