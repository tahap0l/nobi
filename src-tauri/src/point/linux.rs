//! The ring on X11. On Wayland nothing is pointed at: nobody may look there whether the screen still is the one in the
//! picture (`look::look` keeps none).

use std::os::raw::{c_char, c_int};

use gtk::prelude::WidgetExt;
use tauri::WebviewWindow;
use x11_dl::xinput2::{self, XInput2};
use x11_dl::{keysym, xlib};

use crate::look::Rect;
use crate::x11::{self, Conn};

/// No window manager has a say in where it stands: it is put to the pixel, and over everything, as a menu is. And
/// nothing in it takes the mouse. Before it is first shown, on the main thread.
pub fn let_everything_through(win: &WebviewWindow) {
    let Ok(window) = win.gtk_window() else { return };
    window.realize();
    if let Some(own) = window.window() {
        own.set_override_redirect(true);
    }
    window.input_shape_combine_region(Some(&gtk::cairo::Region::create()));
}

/// Without a compositor nothing is half transparent.
pub fn must_be_cut() -> bool {
    x11::compositing() == Some(false)
}

/// Cuts the window to the ring's line and its name, or leaves it whole. All in pixels, from its corner.
pub fn cut(win: &WebviewWindow, to: Option<(Rect, f64, Option<Rect>)>) {
    let Some(own) = win.title().ok().and_then(|title| x11::own_window(&title)) else { return };
    let whole = |&(x, y, w, h): &Rect| {
        let (left, top) = (x.round(), y.round());
        (left as i32, top as i32, ((x + w).round() - left).max(0.0) as u32, ((y + h).round() - top).max(0.0) as u32)
    };
    let rects = to.map(|(ring, line, name)| {
        let (x, y, w, h) = ring;
        let across = |y| (x - line, y, w + 2.0 * line, line);
        let down = |x| (x, y, line, h);
        let all = [across(y - line), across(y + h), down(x - line), down(x + w)];
        all.iter().chain(name.as_ref()).map(whole).collect::<Vec<_>>()
    });
    x11::set_shape_rects(own, rects.as_deref());
}

/// Hears a button of the mouse, wherever that is pressed, and sees Escape.
pub struct Hand {
    c: Conn,
    /// The connection calls it as it is closed: it goes after that one.
    _xi: XInput2,
    /// What the server calls the events of the mouse.
    opcode: c_int,
    escape: usize,
    /// Escape was up at the last look: held since before the ring came, it says nothing.
    free: bool,
}

/// The wheel is made of buttons, too. Whoever scrolls in the bubble reads on; if it is the thing that is scrolled away,
/// the look at the screen finds that out.
const WHEEL: std::ops::RangeInclusive<c_int> = 4..=7;

impl Hand {
    /// A click is over sooner than anybody would look again: so it is listened for, from now on.
    pub fn new() -> Option<Hand> {
        let c = Conn::open()?;
        let xi = XInput2::open().ok()?;
        let (mut opcode, mut event, mut error, mut major, mut minor) = (0, 0, 0, 2, 2);
        let mut bits = [0u8; 4];
        xinput2::XISetMask(&mut bits, xinput2::XI_RawButtonPress);
        let mut mask = xinput2::XIEventMask {
            deviceid: xinput2::XIAllMasterDevices,
            mask_len: bits.len() as c_int,
            mask: bits.as_mut_ptr(),
        };
        // SAFETY: questions to the server on a connection of our own; it writes to the places above and reads the mask
        // before this returns.
        let escape = unsafe {
            let name = c"XInputExtension";
            if (c.x.XQueryExtension)(c.dpy, name.as_ptr(), &mut opcode, &mut event, &mut error) == 0
                || (xi.XIQueryVersion)(c.dpy, &mut major, &mut minor) != c_int::from(xlib::Success)
            {
                return None;
            }
            (xi.XISelectEvents)(c.dpy, c.root(), &mut mask, 1);
            (c.x.XSync)(c.dpy, xlib::False);
            (c.x.XKeysymToKeycode)(c.dpy, keysym::XK_Escape.into())
        };
        Some(Hand { c, _xi: xi, opcode, escape: escape.into(), free: false })
    }

    /// Whether something was pressed since the last look.
    pub fn presses(&mut self) -> bool {
        let down = self.escape_is_down();
        let escapes = down && self.free;
        self.free = !down;
        self.clicked() || escapes
    }

    /// Takes all that has come by now.
    fn clicked(&mut self) -> bool {
        let (c, mut clicked) = (&self.c, false);
        // SAFETY: events are plain memory that the library fills in; what one of them points at is read between asking
        // for it and giving it back.
        unsafe {
            while (c.x.XPending)(c.dpy) > 0 {
                let mut event: xlib::XEvent = std::mem::zeroed();
                (c.x.XNextEvent)(c.dpy, &mut event);
                let cookie = &mut event.generic_event_cookie;
                if cookie.type_ != xlib::GenericEvent
                    || cookie.extension != self.opcode
                    || (c.x.XGetEventData)(c.dpy, cookie) == 0
                {
                    continue;
                }
                if cookie.evtype == xinput2::XI_RawButtonPress {
                    let button = (*(cookie.data as *const xinput2::XIRawEvent)).detail;
                    clicked |= !WHEEL.contains(&button);
                }
                (c.x.XFreeEventData)(c.dpy, cookie);
            }
        }
        clicked
    }

    fn escape_is_down(&self) -> bool {
        let mut keys: [c_char; 32] = [0; 32];
        // SAFETY: a question whose answer is written to the 32 bytes above.
        unsafe { (self.c.x.XQueryKeymap)(self.c.dpy, keys.as_mut_ptr()) };
        let held = keys.get(self.escape / 8).is_some_and(|byte| *byte as u8 >> (self.escape % 8) & 1 == 1);
        self.escape != 0 && held
    }
}
