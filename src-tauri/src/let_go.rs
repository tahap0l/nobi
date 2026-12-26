//! A press of the mouse that a page sees begin, and that ends in something of the system's: in a menu, in a drag. The
//! page hears nothing of its end. It goes on with that press then: it selects text along the way, and WebKit takes
//! the next one for another button of the same press, of which there is no `pointerdown`. So the first click on the
//! island after its menu did nothing. The page is told that the button was let go of as soon as the system has it.
//!
//! Windows' page looks for itself which buttons are down.

use tauri::WebviewWindow;

#[derive(Clone, Copy)]
pub enum Button {
    Left,
    Right,
}

/// Called on the main thread.
#[cfg(target_os = "linux")]
pub fn tell(win: &WebviewWindow, button: Button) {
    use gtk::gdk::{ffi, prelude::*, Event, EventType};
    use gtk::glib::translate::{ToGlibPtr, ToGlibPtrMut};
    use gtk::prelude::*;

    let _ = win.with_webview(move |page| {
        let page = page.inner();
        let Some(mouse) = page.display().default_seat().and_then(|seat| seat.pointer()) else { return };
        let Some(over) = page.window() else { return };
        let (_, x, y, _) = over.device_position_double(&mouse);
        let (_, left, top) = over.origin();
        let mut up = Event::new(EventType::ButtonRelease);
        up.set_device(Some(&mouse));
        // SAFETY: made as a release just now, so it is one of a button, all its own. The window is counted once more,
        // which GDK takes off again with the event.
        unsafe {
            let up: *mut ffi::GdkEvent = up.to_glib_none_mut().0;
            let up = &mut *up.cast::<ffi::GdkEventButton>();
            up.window = over.to_glib_full();
            (up.x, up.y) = (x, y);
            (up.x_root, up.y_root) = (x + f64::from(left), y + f64::from(top));
            (up.button, up.state) = match button {
                Button::Left => (1, ffi::GDK_BUTTON1_MASK),
                Button::Right => (3, ffi::GDK_BUTTON3_MASK),
            };
        }
        page.event(&up);
    });
}

/// Called on the main thread. While the button really is down still, WebKit takes this for the end of the selecting alone:
/// for that of the press it has to be told once more, when it is up.
#[cfg(target_os = "macos")]
pub fn tell(win: &WebviewWindow, button: Button) {
    use objc2_app_kit::{NSEvent, NSEventModifierFlags, NSEventType, NSView};

    let _ = win.with_webview(move |page| {
        // SAFETY: the window's own page, a view, alive while Tauri lends it, on the main thread.
        let Some(page) = (unsafe { page.inner().cast::<NSView>().as_ref() }) else { return };
        let Some(window) = page.window() else { return };
        let what = match button {
            Button::Left => NSEventType::LeftMouseUp,
            Button::Right => NSEventType::RightMouseUp,
        };
        let at = window.mouseLocationOutsideOfEventStream();
        let up = NSEvent::mouseEventWithType_location_modifierFlags_timestamp_windowNumber_context_eventNumber_clickCount_pressure(
            what, at, NSEventModifierFlags::empty(), 0.0, window.windowNumber(), None, 0, 0, 0.0,
        );
        let Some(up) = up else { return };
        match button {
            Button::Left => page.mouseUp(&up),
            Button::Right => page.rightMouseUp(&up),
        }
    });
}
