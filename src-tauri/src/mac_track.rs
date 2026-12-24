//! macOS: word of the pointer over the mascot's window and over its bubble's (`beside.rs`), and of its coming
//! to the strip of the hidden island (`strip.rs`).
//!
//! A web page there hears of the pointer only while its window has the keyboard: the mascot's never has
//! it, the bubble's and the island's only while somebody types. A tracking area that is always active needs
//! no keyboard.
//! AppKit tells its owner when the pointer comes in and when it moves inside, and nothing else; while
//! the pointer is elsewhere nothing happens at all. It is about windows of our own and asks for no
//! permission.

use std::ffi::CStr;
use std::sync::OnceLock;

use objc2::rc::{Allocated, Retained};
use objc2::runtime::{AnyClass, AnyObject, ClassBuilder, Sel};
use objc2::{msg_send, sel};
use objc2_foundation::NSRect;
use tauri::{AppHandle, Manager, WebviewWindow};

/// NSTrackingMouseEnteredAndExited, NSTrackingActiveAlways and NSTrackingInVisibleRect: with the last one it
/// is as large as its view, whatever becomes of that.
const COMES: usize = 0x01 | 0x80 | 0x200;
/// … and NSTrackingMouseMoved.
const MOVES: usize = COMES | 0x02;

static APP: OnceLock<AppHandle> = OnceLock::new();

extern "C-unwind" fn is_over(_this: &AnyObject, _cmd: Sel, _event: *mut AnyObject) {
    if let Some(app) = APP.get() {
        crate::beside::pointer_moved(app);
    }
}

extern "C-unwind" fn has_come(_this: &AnyObject, _cmd: Sel, _event: *mut AnyObject) {
    if let Some(app) = APP.get() {
        crate::strip::arrived(app, None);
    }
}

/// Whoever wants to hear of the pointer coming in is told of its going, too.
extern "C-unwind" fn is_gone(_this: &AnyObject, _cmd: Sel, _event: *mut AnyObject) {}

type Told = extern "C-unwind" fn(&AnyObject, Sel, *mut AnyObject);

/// The one that is told, for both of the mascot's windows, and the one for the island's strip. They stay for good: a
/// tracking area doesn't hold its owner.
fn owner(of: &OnceLock<Option<usize>>, name: &'static CStr, comes: Told) -> Option<&'static AnyObject> {
    let address = *of.get_or_init(|| {
        let mut class = ClassBuilder::new(name, AnyClass::get(c"NSObject")?)?;
        // SAFETY: all three are `- (void)name:(NSEvent *)event`, as the functions are.
        unsafe {
            class.add_method(sel!(mouseEntered:), comes as extern "C-unwind" fn(_, _, _));
            class.add_method(sel!(mouseMoved:), comes as extern "C-unwind" fn(_, _, _));
            class.add_method(sel!(mouseExited:), is_gone as extern "C-unwind" fn(_, _, _));
        }
        let class = class.register();
        // SAFETY: NSObject's own `new`, for a class that adds nothing to what an object holds.
        let made: Option<Retained<AnyObject>> = unsafe { msg_send![class, new] };
        made.map(|made| Retained::into_raw(made) as usize)
    });
    // SAFETY: the address of an object that is never let go of.
    address.map(|address| unsafe { &*(address as *const AnyObject) })
}

/// Tells `beside.rs` whenever the pointer is over `win`. Must run on the main thread. Where anything is
/// missing nobody tells, and the window takes the mouse everywhere, as it always did.
pub fn follow(win: &WebviewWindow) {
    static OWNER: OnceLock<Option<usize>> = OnceLock::new();
    track(win, owner(&OWNER, c"NobiPointer", is_over), MOVES);
}

/// Tells `strip.rs` when the pointer comes to the island's window. Must run on the main thread. Where nobody
/// tells, the page does while it can, and the shortcut and the menu bar always do.
pub fn follow_strip(win: &WebviewWindow) {
    static OWNER: OnceLock<Option<usize>> = OnceLock::new();
    track(win, owner(&OWNER, c"NobiStrip", has_come), COMES);
}

fn track(win: &WebviewWindow, owner: Option<&'static AnyObject>, options: usize) {
    let _ = APP.set(win.app_handle().clone());
    let Some((raw, owner)) = win.ns_window().ok().filter(|raw| !raw.is_null()).zip(owner) else { return };
    let Some(class) = AnyClass::get(c"NSTrackingArea") else { return };
    let nothing: *mut AnyObject = std::ptr::null_mut();
    // SAFETY: `raw` is a live NSWindow of ours, on the main thread. The view keeps the area and lets go of
    // it when the window goes; the owner answers to all it is sent for these options.
    unsafe {
        let window = &*(raw as *const AnyObject);
        let view: *mut AnyObject = msg_send![window, contentView];
        if view.is_null() {
            return;
        }
        let area: Allocated<AnyObject> = msg_send![class, alloc];
        let area: Option<Retained<AnyObject>> =
            msg_send![area, initWithRect: NSRect::ZERO, options: options, owner: owner, userInfo: nothing];
        if let Some(area) = area {
            let _: () = msg_send![view, addTrackingArea: &*area];
        }
    }
}
