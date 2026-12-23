//! Windows' windows (`desk.rs`): the list of them from front to back, and word of a change from the
//! system's own events (`SetWinEventHook`). Those tell where a window is, never what is in it.

use std::cell::Cell;
use std::ffi::c_void;
use std::sync::OnceLock;

use tauri::AppHandle;
use windows::core::BOOL;
use windows::Win32::Foundation::{HWND, LPARAM, RECT};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, EnumWindows, GetForegroundWindow, GetMessageW, GetShellWindow, GetWindowLongPtrW,
    GetWindowThreadProcessId, IsIconic, IsWindowVisible, IsZoomed, EVENT_OBJECT_LOCATIONCHANGE, EVENT_SYSTEM_FOREGROUND,
    EVENT_SYSTEM_MINIMIZEEND, EVENT_SYSTEM_MINIMIZESTART, GWL_EXSTYLE, GWL_STYLE, MSG, OBJID_WINDOW, WINEVENT_OUTOFCONTEXT,
    WINEVENT_SKIPOWNPROCESS, WS_CAPTION, WS_EX_TOOLWINDOW, WS_THICKFRAME,
};

use super::Pane;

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

/// The windows that can be seen, the front one first. None of ours, no taskbar or tooltip, and none that
/// is only there on paper (a Store app at rest, another desktop's): those are cloaked.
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
            let shows = unsafe {
                IsWindowVisible(win).as_bool()
                    && !IsIconic(win).as_bool()
                    && GetWindowLongPtrW(win, GWL_EXSTYLE) & WS_EX_TOOLWINDOW.0 as isize == 0
            };
            let owner = process_of(win);
            // The shell's own: the desktop behind everything, and what it draws over all to switch windows.
            if !shows || owner == me || owner == shell || fact::<u32>(win, DWMWA_CLOAKED).unwrap_or(0) != 0 {
                return None;
            }
            // Without the invisible border GetWindowRect counts in.
            let r: RECT = fact(win, DWMWA_EXTENDED_FRAME_BOUNDS)?;
            let at = (f64::from(r.left), f64::from(r.top), f64::from(r.right - r.left), f64::from(r.bottom - r.top));
            // Full screen has neither a title bar nor a border to pull at, whatever it was before.
            let framed = (WS_CAPTION.0 | WS_THICKFRAME.0) as isize;
            // SAFETY: as above.
            let maximised =
                unsafe { IsZoomed(win).as_bool() && GetWindowLongPtrW(win, GWL_STYLE) & framed != 0 };
            Some(Pane { owner, at, maximised })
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
            follow_front();
            let mut message = MSG::default();
            while GetMessageW(&mut message, None, 0, 0).0 > 0 {
                DispatchMessageW(&message);
            }
        }
    });
}
