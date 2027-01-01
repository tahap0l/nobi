// macOS: the island and the desktop mascot as non-activating panels.
//
// A click on an ordinary window makes its app the active one, which pulls the
// keyboard away from the terminal the user was typing in. Panels can opt out:
// an NSPanel with the "non-activating" style takes clicks — and, when the user
// wants to type into the island, the keyboard — without activating Nobi.
//
// Tauri builds both as plain windows, so their class is switched to a small
// NSPanel subclass at launch, the same technique the tauri-nspanel plugin uses.
// The switch replaces tao's own window class, whose `focusable` setting no
// longer applies afterwards — so tao's set_focusable must never be called on
// these windows (it would look for an instance variable the class lacks). The
// subclasses answer for themselves instead:
//   * NobiIslandPanel may become the key window (so text fields work), never
//     the main window;
//   * NobiMascotPanel never becomes either: the mascot only shows.
//
// The web view watches its window from the moment it is in it, and the system keeps who watches with the window's
// class. After a switch it can't take its watcher back: an exception, and the end of Nobi, the moment such a window goes
// (the mascot's bubble, ten minutes after it was last used). So the web view is out of the window while that changes.

use std::sync::OnceLock;

use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, Bool, ClassBuilder, Sel};
use objc2::{msg_send, sel};
use tauri::WebviewWindow;

/// NSWindowStyleMaskNonactivatingPanel.
const NONACTIVATING_PANEL: usize = 1 << 7;

/// NSWindowCollectionBehaviorStationary, and the two that it can't be together with: Managed and Transient.
const STATIONARY: usize = 1 << 4;
const MANAGED_OR_TRANSIENT: usize = 1 << 2 | 1 << 3;

extern "C-unwind" fn yes(_this: &AnyObject, _cmd: Sel) -> Bool {
    Bool::YES
}

extern "C-unwind" fn no(_this: &AnyObject, _cmd: Sel) -> Bool {
    Bool::NO
}

/// The panel class for a window that may take the keyboard (`keyboard`), or
/// for one that never does. `size` is the instance size of the class the
/// window has now: tao's window class keeps a variable of its own after
/// NSWindow's, so the panel class is padded to the same size — an object must
/// not change to a class of another size.
fn panel_class(keyboard: bool, size: usize) -> Option<&'static AnyClass> {
    static ISLAND: OnceLock<Option<usize>> = OnceLock::new();
    static MASCOT: OnceLock<Option<usize>> = OnceLock::new();
    let (cell, name) = if keyboard { (&ISLAND, c"NobiIslandPanel") } else { (&MASCOT, c"NobiMascotPanel") };
    let addr = cell.get_or_init(|| {
        let superclass = AnyClass::get(c"NSPanel")?;
        let class = match ClassBuilder::new(name, superclass) {
            Some(mut builder) => {
                // SAFETY: both selectors are `- (BOOL)name`, matching the functions.
                unsafe {
                    if keyboard {
                        builder.add_method(sel!(canBecomeKeyWindow), yes as extern "C-unwind" fn(_, _) -> _);
                    } else {
                        builder.add_method(sel!(canBecomeKeyWindow), no as extern "C-unwind" fn(_, _) -> _);
                    }
                    builder.add_method(sel!(canBecomeMainWindow), no as extern "C-unwind" fn(_, _) -> _);
                }
                let word = std::mem::size_of::<usize>();
                for i in 0..size.saturating_sub(superclass.instance_size()).div_ceil(word) {
                    let pad = std::ffi::CString::new(format!("_nobiPad{i}")).ok()?;
                    builder.add_ivar::<usize>(&pad);
                }
                builder.register()
            }
            // Registered already.
            None => AnyClass::get(name)?,
        };
        Some(class as *const AnyClass as usize)
    });
    // SAFETY: the address is that of a registered class, which lives forever.
    addr.map(|a| unsafe { &*(a as *const AnyClass) })
}

/// Makes the panel the key window so a text field in it gets the keystrokes.
pub fn make_key(win: &WebviewWindow) {
    let Ok(raw) = win.ns_window() else { return };
    if raw.is_null() {
        return;
    }
    // SAFETY: `raw` is the island's live NSWindow.
    unsafe {
        let window = &*(raw as *const AnyObject);
        let _: () = msg_send![window, makeKeyWindow];
    }
}

/// Gives the keyboard back once typing in the panel is over. A key
/// panel stays key until something takes that from it, so keys meant for the
/// terminal would land in a field the island has just let go of. Taking a
/// non-activating panel off screen makes it resign key, and the window server
/// hands key status back to the active app's key window — the one the user
/// was typing in, since Nobi was never activated. The panel goes straight back
/// on screen without becoming key (orderFrontRegardless, and it only becomes
/// key when a text field asks). Does nothing when the panel is not key: the
/// user clicked elsewhere, which moved the keyboard already. Must run on the
/// main thread.
pub fn give_back_key(win: &WebviewWindow) {
    let Ok(raw) = win.ns_window() else { return };
    if raw.is_null() {
        return;
    }
    // SAFETY: `raw` is the island's live NSWindow; called on the main thread.
    unsafe {
        let window = &*(raw as *const AnyObject);
        let key: Bool = msg_send![window, isKeyWindow];
        if !key.as_bool() {
            return;
        }
        let none: *mut AnyObject = std::ptr::null_mut();
        let _: () = msg_send![window, orderOut: none];
        let _: () = msg_send![window, orderFrontRegardless];
    }
}

/// Brings the panel to the front without making it the key window (tao's show
/// is makeKeyAndOrderFront). Must run on the main thread.
pub fn order_front(win: &WebviewWindow) {
    let Ok(raw) = win.ns_window() else { return };
    if raw.is_null() {
        return;
    }
    // SAFETY: `raw` is a live NSWindow of ours; called on the main thread.
    unsafe {
        let window = &*(raw as *const AnyObject);
        let _: () = msg_send![window, orderFrontRegardless];
    }
}

/// Turns `win` into a non-activating panel; `keyboard` says whether it may
/// ever become the key window. Must run on the main thread; does nothing if
/// anything is missing. A window already on screen (the island, which Tauri
/// shows before the app's setup runs) is ordered out first, so it is a panel
/// the next time it is ordered in — with `order_front`.
pub fn make_panel(win: &WebviewWindow, keyboard: bool) {
    let Ok(raw) = win.ns_window() else { return };
    if raw.is_null() {
        return;
    }
    // SAFETY: `raw` is a live NSWindow of ours.
    let size = unsafe { (*(raw as *const AnyObject)).class().instance_size() };
    let Some(panel) = panel_class(keyboard, size) else {
        crate::log::line("no NSPanel class — the window stays an ordinary window");
        return;
    };
    if panel.instance_size() != size {
        crate::log::line(format!(
            "the panel class is {} bytes and the window {size} — the window stays an ordinary window",
            panel.instance_size()
        ));
        return;
    }
    // SAFETY: `raw` is a live NSWindow of ours; the panel class is an NSWindow
    // subclass of the very size the object has, so its layout fits.
    unsafe {
        let window = &*(raw as *const AnyObject);
        let visible: Bool = msg_send![window, isVisible];
        if visible.as_bool() {
            let none: *mut AnyObject = std::ptr::null_mut();
            let _: () = msg_send![window, orderOut: none];
        }
        let page: Option<Retained<AnyObject>> = msg_send![window, contentView];
        let has_keys: Option<Retained<AnyObject>> = msg_send![window, firstResponder];
        let _: () = msg_send![window, setContentView: None::<&AnyObject>];
        AnyObject::set_class(window, panel);
        let _: () = msg_send![window, setContentView: page.as_deref()];
        if let Some(view) = has_keys.as_deref().filter(|view| !std::ptr::eq(*view, window)) {
            let _: Bool = msg_send![window, makeFirstResponder: view];
        }
        let mask: usize = msg_send![window, styleMask];
        let _: () = msg_send![window, setStyleMask: mask | NONACTIVATING_PANEL];
        // Take the keyboard only when a text field asks for it.
        let _: () = msg_send![window, setBecomesKeyOnlyIfNeeded: Bool::YES];
        // Panels hide when their app deactivates unless told otherwise.
        let _: () = msg_send![window, setHidesOnDeactivate: Bool::NO];
        let _: () = msg_send![window, setFloatingPanel: Bool::YES];
        // A click on the wallpaper puts every window aside, one that floats among them, and a request that came then
        // would open an island nobody sees. The desktop's own stay, and so does this one.
        let how: usize = msg_send![window, collectionBehavior];
        let _: () = msg_send![window, setCollectionBehavior: how & !MANAGED_OR_TRANSIENT | STATIONARY];
    }
}

/// Starts macOS Dictation for the key window's focused text field, as the
/// Edit menu's "Start Dictation…" does. False when nothing took the action.
pub fn start_dictation() -> bool {
    let Some(class) = AnyClass::get(c"NSApplication") else { return false };
    // SAFETY: called on the main thread (see dictate::by_the_system); both messages
    // are standard NSApplication API with these exact types.
    unsafe {
        let app: *mut AnyObject = msg_send![class, sharedApplication];
        if app.is_null() {
            return false;
        }
        let none: *mut AnyObject = std::ptr::null_mut();
        let ok: Bool = msg_send![app, sendAction: sel!(startDictation:), to: none, from: none];
        ok.as_bool()
    }
}
