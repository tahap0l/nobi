//! X11's windows (`desk.rs`). The window manager keeps the list of them, their order and which is
//! active, as properties of the root window, and X says when one of those changes.

use std::os::raw::{c_int, c_long, c_ulong};

use tauri::AppHandle;
use x11_dl::xlib;

use super::Pane;
use crate::x11::Conn;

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
    };
    let mut all = c.longs(root, "_NET_CLIENT_LIST_STACKING");
    all.reverse();
    all.into_iter().filter(|&win| !is_out(win)).filter_map(|win| pane(&c, win)).collect()
}

fn pane(c: &Conn, win: c_ulong) -> Option<Pane> {
    // SAFETY: plain questions about a window; one that has gone meanwhile answers with nothing, and
    // the error that comes with it is ignored (GTK's handler does so for connections that aren't its own).
    let (x, y, size) = unsafe {
        let mut a: xlib::XWindowAttributes = std::mem::zeroed();
        if (c.x.XGetWindowAttributes)(c.dpy, win, &mut a) == 0 || a.map_state != xlib::IsViewable {
            return None;
        }
        let (mut x, mut y, mut child): (c_int, c_int, c_ulong) = (0, 0, 0);
        (c.x.XTranslateCoordinates)(c.dpy, win, c.root(), 0, 0, &mut x, &mut y, &mut child);
        (f64::from(x), f64::from(y), (f64::from(a.width), f64::from(a.height)))
    };
    // Left, right, top, bottom. The shadow a program draws round itself is no part of what one sees.
    let edges = |name: &str| c.longs(win, name).into_iter().map(|v| v as f64).collect::<Vec<_>>();
    let (frame, shadow) = (edges("_NET_FRAME_EXTENTS"), edges("_GTK_FRAME_EXTENTS"));
    let state = c.longs(win, "_NET_WM_STATE");
    let has = |name: &str| state.contains(&c.atom(name));
    let by = |i: usize| frame.get(i).copied().unwrap_or(0.0) - shadow.get(i).copied().unwrap_or(0.0);
    Some(Pane {
        owner: c.longs(win, "_NET_WM_PID").first().map_or(0, |&pid| pid as u32),
        at: (x - by(0), y - by(2), size.0 + by(0) + by(1), size.1 + by(2) + by(3)),
        maximised: has("_NET_WM_STATE_MAXIMIZED_VERT") && !has("_NET_WM_STATE_FULLSCREEN"),
    })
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
                    xlib::ConfigureNotify | xlib::UnmapNotify | xlib::DestroyNotify => true,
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
