//! The ring on X11. On Wayland nothing is pointed at: nobody may look there whether the screen still is the one in the
//! picture (`look::look` keeps none).

use std::os::raw::{c_char, c_uint};

use gtk::prelude::WidgetExt;
use tauri::WebviewWindow;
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

/// Whether somebody presses a button of the mouse, wherever that is, or Escape.
pub struct Hand {
    c: Conn,
    escape: usize,
    /// Nothing was down at the last look: what was pressed before the ring came says nothing.
    free: bool,
}

const BUTTONS: c_uint =
    xlib::Button1Mask | xlib::Button2Mask | xlib::Button3Mask | xlib::Button4Mask | xlib::Button5Mask;

impl Hand {
    pub fn new() -> Option<Hand> {
        let c = Conn::open()?;
        // SAFETY: a question without pointers but the connection, which is this one's own.
        let escape = unsafe { (c.x.XKeysymToKeycode)(c.dpy, keysym::XK_Escape.into()) };
        Some(Hand { c, escape: escape.into(), free: false })
    }

    /// Whether something was pressed since the last look.
    pub fn presses(&mut self) -> bool {
        let down = self.is_down();
        let presses = down && self.free;
        self.free = !down;
        presses
    }

    fn is_down(&self) -> bool {
        let c = &self.c;
        let (mut root, mut child, mut held) = (0, 0, 0);
        let (mut x, mut y, mut in_x, mut in_y) = (0, 0, 0, 0);
        let mut keys: [c_char; 32] = [0; 32];
        // SAFETY: two questions, whose answers are written to the places above.
        unsafe {
            (c.x.XQueryPointer)(
                c.dpy,
                c.root(),
                &mut root,
                &mut child,
                &mut x,
                &mut y,
                &mut in_x,
                &mut in_y,
                &mut held,
            );
            (c.x.XQueryKeymap)(c.dpy, keys.as_mut_ptr());
        }
        let escape = keys.get(self.escape / 8).is_some_and(|byte| *byte as u8 >> (self.escape % 8) & 1 == 1);
        held & BUTTONS != 0 || (self.escape != 0 && escape)
    }
}
