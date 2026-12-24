//! X11's windows (`desk.rs`). The window manager keeps the list of them, their order and which is
//! active, as properties of the root window, and X says when one of those changes.

use std::os::raw::{c_int, c_long, c_ulong};
use std::time::Duration;

use tauri::AppHandle;
use x11_dl::xlib;

use super::{Pane, Rect};
use crate::x11::Conn;

/// Whether nobody has a window there: the mouse goes through all of it, or it is to be transparent altogether.
fn is_veil(c: &Conn, win: c_ulong) -> bool {
    use x11rb::protocol::shape::{ConnectionExt, SK};
    thread_local! {
        /// libX11 has no word for the part of a window that takes the mouse.
        static SHAPES: Option<x11rb::rust_connection::RustConnection> = x11rb::connect(None).ok().map(|(x, _)| x);
    }
    let takes_none = |x: &x11rb::rust_connection::RustConnection| {
        let part = x.shape_get_rectangles(win as u32, SK::INPUT).ok()?.reply().ok()?;
        Some(part.rectangles.is_empty())
    };
    let passes = SHAPES.with(|x| x.as_ref().and_then(takes_none)).unwrap_or(false);
    // Of 32 bits, all ones for one that hides what is behind it.
    let alpha = c.longs(win, "_NET_WM_WINDOW_OPACITY").first().map(|&all| all as f64 / f64::from(u32::MAX));
    super::is_veil(passes, alpha)
}

/// The windows on this workspace that show, the front one first, with the frames round them.
pub fn panes() -> Vec<Pane> {
    let Some(c) = Conn::open() else { return Vec::new() };
    let root = c.root();
    let me = c_ulong::from(std::process::id());
    let hidden = c.atom("_NET_WM_STATE_HIDDEN");
    let none = [
        c.atom("_NET_WM_WINDOW_TYPE_DOCK"),
        c.atom("_NET_WM_WINDOW_TYPE_DESKTOP"),
        c.atom("_NET_WM_WINDOW_TYPE_NOTIFICATION"),
    ];
    let workspace = c.longs(root, "_NET_CURRENT_DESKTOP").first().copied();
    let is_out = |win: c_ulong| {
        // All ones: on every workspace.
        let on = c.longs(win, "_NET_WM_DESKTOP").first().copied().filter(|&on| on != 0xFFFF_FFFF);
        let elsewhere = on.is_some() && workspace.is_some() && on != workspace;
        elsewhere
            || c.longs(win, "_NET_WM_PID").first() == Some(&me)
            || c.longs(win, "_NET_WM_STATE").contains(&hidden)
            || c.longs(win, "_NET_WM_WINDOW_TYPE").iter().any(|kind| none.contains(kind))
            || is_veil(&c, win)
    };
    let mut all = c.longs(root, "_NET_CLIENT_LIST_STACKING");
    all.reverse();
    all.into_iter().filter(|&win| !is_out(win)).filter_map(|win| pane(&c, win)).collect()
}

/// How much wider than itself a window is seen, on the left, right, top and bottom: by its frame, less the
/// shadow a program draws round itself, which is no part of what one sees.
fn round_it(c: &Conn, win: c_ulong) -> [f64; 4] {
    let edges = |name: &str| c.longs(win, name).into_iter().map(|v| v as f64).collect::<Vec<_>>();
    let (frame, shadow) = (edges("_NET_FRAME_EXTENTS"), edges("_GTK_FRAME_EXTENTS"));
    [0, 1, 2, 3].map(|i| frame.get(i).copied().unwrap_or(0.0) - shadow.get(i).copied().unwrap_or(0.0))
}

/// Where it is seen, `by` so much larger than itself; none when it isn't.
fn place(c: &Conn, win: c_ulong, by: [f64; 4]) -> Option<Rect> {
    // SAFETY: plain questions about a window; one that has gone meanwhile answers with nothing, and
    // the error that comes with it is ignored (GTK's handler does so for connections that aren't its own).
    unsafe {
        let mut a: xlib::XWindowAttributes = std::mem::zeroed();
        if (c.x.XGetWindowAttributes)(c.dpy, win, &mut a) == 0 || a.map_state != xlib::IsViewable {
            return None;
        }
        let (mut x, mut y, mut child): (c_int, c_int, c_ulong) = (0, 0, 0);
        (c.x.XTranslateCoordinates)(c.dpy, win, c.root(), 0, 0, &mut x, &mut y, &mut child);
        let (x, y, w, h) = (f64::from(x), f64::from(y), f64::from(a.width), f64::from(a.height));
        Some((x - by[0], y - by[2], w + by[0] + by[1], h + by[2] + by[3]))
    }
}

fn pane(c: &Conn, win: c_ulong) -> Option<Pane> {
    let at = place(c, win, round_it(c, win))?;
    let (state, kinds) = (c.longs(win, "_NET_WM_STATE"), c.longs(win, "_NET_WM_WINDOW_TYPE"));
    let has = |name: &str| state.contains(&c.atom(name));
    let is = |name: &str| kinds.contains(&c.atom(name));
    Some(Pane {
        id: win,
        owner: c.longs(win, "_NET_WM_PID").first().map_or(0, |&pid| pid as u32),
        at,
        maximised: has("_NET_WM_STATE_MAXIMIZED_VERT") && !has("_NET_WM_STATE_FULLSCREEN"),
        framed: kinds.is_empty() || is("_NET_WM_WINDOW_TYPE_NORMAL") || is("_NET_WM_WINDOW_TYPE_DIALOG"),
    })
}

/// What the window manager put round `win`: the window right below the root that it stands in. Its moves are
/// told step by step; of the window itself some tell only when the drag is over (Openbox).
fn frame(c: &Conn, win: c_ulong) -> c_ulong {
    let (root, mut at) = (c.root(), win);
    for _ in 0..16 {
        let (mut top, mut parent, mut kids, mut n) = (0, 0, std::ptr::null_mut(), 0);
        // SAFETY: a question about a window; the list it hands out is given back at once.
        unsafe {
            if (c.x.XQueryTree)(c.dpy, at, &mut top, &mut parent, &mut kids, &mut n) == 0 {
                break;
            }
            if !kids.is_null() {
                (c.x.XFree)(kids.cast());
            }
        }
        if parent == 0 || parent == root {
            break;
        }
        at = parent;
    }
    at
}

/// No more than a step a frame, however fast the mouse is.
const STEP: Duration = Duration::from_millis(12);

pub fn ride(on: u64, _owner: u32, mut tell: impl FnMut(Option<Rect>) -> bool) {
    let Some(c) = Conn::open() else { return };
    let by = round_it(&c, on);
    // SAFETY: Xlib calls on this thread's own connection, which the wait below looks at as well.
    unsafe {
        (c.x.XSelectInput)(c.dpy, frame(&c, on), xlib::StructureNotifyMask);
        let mut line = libc::pollfd { fd: (c.x.XConnectionNumber)(c.dpy), events: libc::POLLIN, revents: 0 };
        while tell(place(&c, on, by)) {
            std::thread::sleep(STEP);
            if (c.x.XPending)(c.dpy) == 0 {
                libc::poll(&mut line, 1, 1000);
            }
            // Whatever has come: only where it is now matters.
            while (c.x.XPending)(c.dpy) > 0 {
                let mut event: xlib::XEvent = std::mem::zeroed();
                (c.x.XNextEvent)(c.dpy, &mut event);
            }
        }
    }
}

/// Waits for word of the windows, on a connection of its own: nothing is asked again and again.
pub fn watch(app: AppHandle) {
    let _ = std::thread::Builder::new().name("desk".into()).spawn(move || {
        let Some(c) = Conn::open() else { return };
        let root = c.root();
        let of_all =
            ["_NET_ACTIVE_WINDOW", "_NET_CLIENT_LIST_STACKING", "_NET_CURRENT_DESKTOP"].map(|name| c.atom(name));
        // Of a window only this: its title may change ten times a second.
        let state = c.atom("_NET_WM_STATE");
        let active = || c.longs(root, "_NET_ACTIVE_WINDOW").first().copied().unwrap_or(0);
        // SAFETY: Xlib calls on this thread's own connection.
        let hear = |win: c_ulong, what: c_long| unsafe { (c.x.XSelectInput)(c.dpy, win, what) };
        hear(root, xlib::PropertyChangeMask);
        let mut front = 0;
        loop {
            // The window in front fills the screen without any change of the list: it says so itself.
            let now = active();
            if now != front {
                if front != 0 && front != root {
                    hear(front, xlib::NoEventMask);
                }
                if now != 0 && now != root {
                    hear(now, xlib::PropertyChangeMask | xlib::StructureNotifyMask);
                }
                front = now;
            }
            loop {
                let mut event: xlib::XEvent = unsafe { std::mem::zeroed() };
                // SAFETY: waits for the next event and writes it there.
                unsafe { (c.x.XNextEvent)(c.dpy, &mut event) };
                let matters = match event.get_type() {
                    // SAFETY: the event's type says which of them it is.
                    xlib::PropertyNotify => {
                        let property = unsafe { event.property };
                        if property.window == root {
                            of_all.contains(&property.atom)
                        } else {
                            property.atom == state
                        }
                    }
                    xlib::ConfigureNotify => {
                        // With the button down it goes along with a hand.
                        if c.hand().is_some_and(|(_, down)| down) {
                            crate::aside::taken(&app, true);
                        }
                        true
                    }
                    xlib::UnmapNotify | xlib::DestroyNotify => true,
                    _ => false,
                };
                if matters {
                    break;
                }
            }
            super::changed(&app);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Wherever this runs with a screen, X itself is asked, about windows nobody gets to see.
    #[test]
    fn a_window_the_mouse_goes_through_is_none() {
        use x11rb::connection::Connection;
        use x11rb::protocol::shape::{ConnectionExt as _, SK, SO};
        use x11rb::protocol::xproto::{
            AtomEnum, ClipOrdering, ConnectionExt as _, CreateWindowAux, PropMode, Window, WindowClass,
        };
        use x11rb::wrapper::ConnectionExt as _;
        let (Ok((x, n)), Some(c)) = (x11rb::connect(None), Conn::open()) else { return };
        let root = x.setup().roots[n].root;
        let window = || -> Window {
            let (win, plain) = (x.generate_id().unwrap(), CreateWindowAux::new());
            x.create_window(0, win, root, 0, 0, 640, 480, 0, WindowClass::INPUT_OUTPUT, 0, &plain).unwrap();
            win
        };
        let opacity = x.intern_atom(false, b"_NET_WM_WINDOW_OPACITY").unwrap().reply().unwrap().atom;
        let shines = |win, all: u32| x.change_property32(PropMode::REPLACE, win, opacity, AtomEnum::CARDINAL, &[all]);
        let (plain, passes, faint, clear) = (window(), window(), window(), window());
        x.shape_rectangles(SO::SET, SK::INPUT, ClipOrdering::UNSORTED, passes, 0, 0, &[]).unwrap();
        shines(faint, 1 << 24).unwrap();
        shines(clear, 0).unwrap();
        x.sync().unwrap();
        assert_eq!([plain, passes, faint, clear].map(|win| is_veil(&c, win.into())), [false, true, false, true]);
    }
}
