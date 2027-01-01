// Linux: the few X11 questions Nobi asks of the desktop.
//
// Nobi runs on X11, or on XWayland under a Wayland session (`sys::use_x11`
// picks the X11 backend), because only there can a window place itself at the
// top of the screen and stay above the others. The same connection answers:
//   * which window is in front, and is it full screen (full-screen quiet);
//   * which top-level window belongs to a process (go to the session's window);
//   * which device a mouse press came from (the click guard, `inputguard/x11.rs`
//     — a speed bump for LOW and MEDIUM approvals that cannot vouch for a
//     hold, so HIGH and CRITICAL are decided in the terminal on Linux);
//   * whether a compositing manager runs, and if not, cuts the island's window
//     down to the island (`island::fit_shape`);
//   * which window has the keyboard, so the island can give it back once the
//     user is done typing into it (`island::set_typing`).
//
// libX11, libXi and libXfixes are loaded at run time (x11-dl), so a desktop
// without them simply goes without these features instead of failing to start.

use std::ffi::{CStr, CString};
use std::os::raw::{c_int, c_uchar, c_uint, c_ulong};
use std::sync::{Mutex, MutexGuard, OnceLock, PoisonError};

use x11_dl::xfixes;
use x11_dl::xinput2::{self, XInput2};
use x11_dl::xlib::{self, Display, Xlib};

pub fn xlib() -> Option<&'static Xlib> {
    static LIB: OnceLock<Option<Xlib>> = OnceLock::new();
    LIB.get_or_init(|| {
        let x = Xlib::open().ok()?;
        // Several threads ask here, each on a connection of its own. Before libX11 1.8 it has to
        // be told, or two that open one at the same moment crash. Told twice it does nothing.
        // SAFETY: nothing is handed in.
        unsafe { (x.XInitThreads)() };
        Some(x)
    })
    .as_ref()
}

fn xfixes() -> Option<&'static xfixes::Xlib> {
    static LIB: OnceLock<Option<xfixes::Xlib>> = OnceLock::new();
    LIB.get_or_init(|| xfixes::Xlib::open().ok()).as_ref()
}

fn xinput() -> Option<&'static XInput2> {
    static LIB: OnceLock<Option<XInput2>> = OnceLock::new();
    LIB.get_or_init(|| XInput2::open().ok()).as_ref()
}

/// A short-lived connection to the X server, closed when dropped.
pub struct Conn {
    pub x: &'static Xlib,
    pub dpy: *mut Display,
}

impl Conn {
    pub fn open() -> Option<Conn> {
        let x = xlib()?;
        let dpy = unsafe { (x.XOpenDisplay)(std::ptr::null()) };
        // Not `then_some`: a connection that is made and thrown away closes a display that was never there.
        (!dpy.is_null()).then(|| Conn { x, dpy })
    }

    pub fn root(&self) -> c_ulong {
        unsafe { (self.x.XDefaultRootWindow)(self.dpy) }
    }

    /// Where the pointer is, in the root window's pixels.
    pub fn pointer(&self) -> Option<(f64, f64)> {
        self.hand().map(|(at, _)| at)
    }

    /// Where the pointer is, and whether the left button is down.
    pub fn hand(&self) -> Option<((f64, f64), bool)> {
        self.state().map(|(at, held)| (at, held & xlib::Button1Mask != 0))
    }

    /// From now on this connection is told of every press of a mouse button, in any window; nothing is taken from
    /// anyone. They wait until somebody asks (`presses`).
    pub fn hears_presses(&self) -> bool {
        let Some(xi) = xinput() else { return false };
        // From 2.1 on they are told while another program holds the pointer, too.
        let (mut major, mut minor) = (2, 2);
        let mut kinds = [0_u8; (xinput2::XI_RawButtonPress as usize) / 8 + 1];
        xinput2::XISetMask(&mut kinds, xinput2::XI_RawButtonPress);
        let mut mask = xinput2::XIEventMask {
            deviceid: xinput2::XIAllMasterDevices,
            mask_len: kinds.len() as c_int,
            mask: kinds.as_mut_ptr(),
        };
        // SAFETY: the mask and its bytes live until the call is over, which copies them.
        unsafe {
            if (xi.XIQueryVersion)(self.dpy, &mut major, &mut minor) != xlib::Success as c_int {
                return false;
            }
            (xi.XISelectEvents)(self.dpy, self.root(), &mut mask, 1) == xlib::Success as c_int
        }
    }

    /// Whether one of them has come since this was asked last. The wheel's steps are buttons, too, and don't count.
    pub fn presses(&self) -> bool {
        const LEFT: c_int = xlib::Button1 as c_int;
        const RIGHT: c_int = xlib::Button3 as c_int;
        let mut any = false;
        // SAFETY: the event is Xlib's own, and what came with it is let go of here.
        unsafe {
            while (self.x.XPending)(self.dpy) > 0 {
                let mut event = std::mem::zeroed::<xlib::XEvent>();
                (self.x.XNextEvent)(self.dpy, &mut event);
                let cookie = &mut event.generic_event_cookie;
                if cookie.type_ != xlib::GenericEvent || (self.x.XGetEventData)(self.dpy, cookie) == 0 {
                    continue;
                }
                let raw = cookie.data.cast::<xinput2::XIRawEvent>();
                any |= cookie.evtype == xinput2::XI_RawButtonPress && (LEFT..=RIGHT).contains(&(*raw).detail);
                (self.x.XFreeEventData)(self.dpy, cookie);
            }
        }
        any
    }

    /// XWayland, and a mouse that says where it is instead of how far it has gone: a virtual machine's, a remote
    /// desktop's. The X server overlooks there that it has left our windows for another program's, or for the desktop,
    /// and for all it knows the pointer stands where it was last seen.
    pub fn loses_pointer(&self) -> bool {
        let Some(xi) = xinput() else { return false };
        let (mut major, mut minor, mut count) = (2, 2, 0);
        // SAFETY: the list is Xlib's own, `count` long, with as many classes and a name to each as it says, and is
        // given back once it has been read.
        unsafe {
            if (xi.XIQueryVersion)(self.dpy, &mut major, &mut minor) != xlib::Success as c_int {
                return false;
            }
            let all = (xi.XIQueryDevice)(self.dpy, xinput2::XIAllDevices, &mut count);
            if all.is_null() {
                return false;
            }
            let devices = std::slice::from_raw_parts(all, usize::try_from(count).unwrap_or(0));
            // What the pointer is made of just now is a copy of the mouse that moved it last.
            let moved_by = devices.iter().find(|one| one._use == xinput2::XIMasterPointer).and_then(|pointer| {
                let classes =
                    std::slice::from_raw_parts(pointer.classes, usize::try_from(pointer.num_classes).unwrap_or(0));
                classes.first().map(|class| (**class).sourceid)
            });
            let named = |id| devices.iter().find(|one| one.deviceid == id).map(|one| CStr::from_ptr(one.name));
            let lost = moved_by.and_then(named).is_some_and(|name| name.to_bytes().starts_with(b"xwayland-pointer:"));
            (xi.XIFreeDeviceInfo)(all);
            lost
        }
    }

    /// Whether Ctrl is held.
    pub fn control(&self) -> bool {
        self.state().is_some_and(|(_, held)| held & xlib::ControlMask != 0)
    }

    /// Where the pointer is, and which buttons and keys are held with it.
    fn state(&self) -> Option<((f64, f64), u32)> {
        let (mut root, mut child) = (0, 0);
        let (mut x, mut y, mut in_x, mut in_y, mut held) = (0, 0, 0, 0, 0);
        let here = unsafe {
            (self.x.XQueryPointer)(
                self.dpy,
                self.root(),
                &mut root,
                &mut child,
                &mut x,
                &mut y,
                &mut in_x,
                &mut in_y,
                &mut held,
            )
        };
        (here != 0).then_some(((f64::from(x), f64::from(y)), held))
    }

    /// See `compositing`.
    fn compositing(&self) -> bool {
        let screen = unsafe { (self.x.XDefaultScreen)(self.dpy) };
        let selection = self.atom(&format!("_NET_WM_CM_S{screen}"));
        unsafe { (self.x.XGetSelectionOwner)(self.dpy, selection) != 0 }
    }

    pub fn atom(&self, name: &str) -> c_ulong {
        let name = CString::new(name).unwrap_or_default();
        unsafe { (self.x.XInternAtom)(self.dpy, name.as_ptr(), xlib::False) }
    }

    /// A 32-bit-format property (windows, atoms, cardinals) as a list of longs.
    pub fn longs(&self, win: c_ulong, prop: &str) -> Vec<c_ulong> {
        let prop = self.atom(prop);
        let (mut kind, mut format, mut count, mut after) = (0, 0, 0, 0);
        let mut data: *mut c_uchar = std::ptr::null_mut();
        let rc = unsafe {
            (self.x.XGetWindowProperty)(
                self.dpy,
                win,
                prop,
                0,
                4096,
                xlib::False,
                xlib::AnyPropertyType as c_ulong,
                &mut kind,
                &mut format,
                &mut count,
                &mut after,
                &mut data,
            )
        };
        if rc != xlib::Success as c_int || data.is_null() {
            return Vec::new();
        }
        // Format-32 data arrives as C longs, whatever the word size.
        let out = if format == 32 {
            unsafe { std::slice::from_raw_parts(data as *const c_ulong, count as usize) }.to_vec()
        } else {
            Vec::new()
        };
        unsafe { (self.x.XFree)(data.cast()) };
        out
    }

    /// A text property (STRING or UTF8_STRING), if the window has one.
    pub fn text(&self, win: c_ulong, prop: &str) -> Option<String> {
        let prop = self.atom(prop);
        let (mut kind, mut format, mut count, mut after) = (0, 0, 0, 0);
        let mut data: *mut c_uchar = std::ptr::null_mut();
        let rc = unsafe {
            (self.x.XGetWindowProperty)(
                self.dpy,
                win,
                prop,
                0,
                1024,
                xlib::False,
                xlib::AnyPropertyType as c_ulong,
                &mut kind,
                &mut format,
                &mut count,
                &mut after,
                &mut data,
            )
        };
        if rc != xlib::Success as c_int || data.is_null() {
            return None;
        }
        let out = (format == 8)
            .then(|| String::from_utf8_lossy(unsafe { std::slice::from_raw_parts(data, count as usize) }).into_owned());
        unsafe { (self.x.XFree)(data.cast()) };
        out
    }

    /// The windows directly inside `win`.
    pub fn children(&self, win: c_ulong) -> Vec<c_ulong> {
        let (mut root, mut parent) = (0, 0);
        let mut list: *mut c_ulong = std::ptr::null_mut();
        let mut count: c_uint = 0;
        let ok = unsafe { (self.x.XQueryTree)(self.dpy, win, &mut root, &mut parent, &mut list, &mut count) };
        if ok == 0 || list.is_null() {
            return Vec::new();
        }
        let out = unsafe { std::slice::from_raw_parts(list, count as usize) }.to_vec();
        unsafe { (self.x.XFree)(list.cast()) };
        out
    }
}

impl Drop for Conn {
    fn drop(&mut self) {
        unsafe { (self.x.XCloseDisplay)(self.dpy) };
    }
}

/// The window in front is full screen (a game, a presentation, a video).
pub fn fullscreen() -> bool {
    let Some(c) = Conn::open() else { return false };
    let Some(&active) = c.longs(c.root(), "_NET_ACTIVE_WINDOW").first() else { return false };
    if active == 0 {
        return false;
    }
    let full = c.atom("_NET_WM_STATE_FULLSCREEN");
    c.longs(active, "_NET_WM_STATE").contains(&full)
}

/// Whether the window in front belongs to the first of `pids` that has a window.
pub fn is_active(pids: &[u32]) -> bool {
    let Some(c) = Conn::open() else { return false };
    let owner = |win: c_ulong| c.longs(win, "_NET_WM_PID").first().map(|&pid| pid as u32);
    let owners: Vec<u32> = c.longs(c.root(), "_NET_CLIENT_LIST").into_iter().filter_map(owner).collect();
    let Some(home) = pids.iter().find(|pid| owners.contains(pid)) else { return false };
    let active = c.longs(c.root(), "_NET_ACTIVE_WINDOW").first().copied().filter(|&win| win != 0);
    active.and_then(owner) == Some(*home)
}

/// Brings the first window owned by one of `pids` to the front, nearest first.
/// Asks the window manager the standard way (`_NET_ACTIVE_WINDOW`), as a pager
/// would, which lets it raise the window even from the background.
pub fn activate_pid(pids: &[u32]) -> bool {
    let Some(c) = Conn::open() else { return false };
    let clients = c.longs(c.root(), "_NET_CLIENT_LIST");
    let owned: Vec<(c_ulong, u32)> =
        clients.iter().filter_map(|&w| c.longs(w, "_NET_WM_PID").first().map(|&pid| (w, pid as u32))).collect();
    let Some(&(win, _)) = pids.iter().find_map(|pid| owned.iter().find(|(_, owner)| owner == pid)) else {
        return false;
    };
    activate(&c, win);
    true
}

/// Brings that window to the front, if the window manager still looks after it.
pub fn activate_window(win: u64) -> bool {
    let Some(c) = Conn::open() else { return false };
    let is_there = c.longs(c.root(), "_NET_CLIENT_LIST").contains(&win);
    if is_there {
        activate(&c, win);
    }
    is_there
}

/// The processes that have a window the window manager looks after.
pub fn owners() -> Vec<u32> {
    let Some(c) = Conn::open() else { return Vec::new() };
    let clients = c.longs(c.root(), "_NET_CLIENT_LIST");
    clients.into_iter().filter_map(|win| c.longs(win, "_NET_WM_PID").first().map(|&pid| pid as u32)).collect()
}

/// Asks the windows of `pids` to close, as their own ✕ does: a program may ask back. False when they
/// have none.
pub fn close(pids: &[u32]) -> bool {
    let Some(c) = Conn::open() else { return false };
    let mut asked = false;
    for win in c.longs(c.root(), "_NET_CLIENT_LIST") {
        if c.longs(win, "_NET_WM_PID").first().is_some_and(|&pid| pids.contains(&(pid as u32))) {
            ask(&c, win, "_NET_CLOSE_WINDOW", [xlib::CurrentTime as i64, PAGER]);
            asked = true;
        }
    }
    asked
}

/// The request comes from the user, not from the program itself.
const PAGER: i64 = 2;

/// Asks the window manager to make `win`, one of its client windows, the
/// active one (`_NET_ACTIVE_WINDOW`): raised, and given the keyboard.
fn activate(c: &Conn, win: c_ulong) {
    ask(c, win, "_NET_ACTIVE_WINDOW", [PAGER, xlib::CurrentTime as i64]);
}

/// Asks the window manager for something about one of its client windows.
fn ask(c: &Conn, win: c_ulong, what: &str, how: [i64; 2]) {
    let mut event: xlib::XEvent = unsafe { std::mem::zeroed() };
    let msg = unsafe { &mut event.client_message };
    msg.type_ = xlib::ClientMessage;
    msg.window = win;
    msg.message_type = c.atom(what);
    msg.format = 32;
    msg.data.set_long(0, how[0]);
    msg.data.set_long(1, how[1]);
    unsafe {
        (c.x.XSendEvent)(
            c.dpy,
            c.root(),
            xlib::False,
            xlib::SubstructureRedirectMask | xlib::SubstructureNotifyMask,
            &mut event,
        );
        (c.x.XFlush)(c.dpy);
    }
}

/// The client window the window manager has active (`_NET_ACTIVE_WINDOW`),
/// if it says.
pub fn active_window() -> Option<c_ulong> {
    let c = Conn::open()?;
    c.longs(c.root(), "_NET_ACTIVE_WINDOW").first().copied().filter(|&win| win != 0)
}

/// Whether the keyboard focus is on `top` or a window inside it (GTK keeps
/// the focus on a child window of its own).
pub fn focus_within(top: c_ulong) -> bool {
    let Some(c) = Conn::open() else { return false };
    let (mut focus, mut revert): (c_ulong, c_int) = (0, 0);
    unsafe { (c.x.XGetInputFocus)(c.dpy, &mut focus, &mut revert) };
    // 0 is None and 1 PointerRoot: no window holds the keyboard.
    let (root, mut win) = (c.root(), focus);
    for _ in 0..32 {
        if win == top {
            return true;
        }
        if win <= 1 || win == root {
            return false;
        }
        let (mut root_of, mut parent) = (0, 0);
        let mut list: *mut c_ulong = std::ptr::null_mut();
        let mut count: c_uint = 0;
        if unsafe { (c.x.XQueryTree)(c.dpy, win, &mut root_of, &mut parent, &mut list, &mut count) } == 0 {
            return false;
        }
        if !list.is_null() {
            unsafe { (c.x.XFree)(list.cast()) };
        }
        win = parent;
    }
    false
}

/// Gives the keyboard back from `island` to `before`, the window that had it,
/// through the window manager. When that window is gone, the window manager's
/// topmost other window takes it (not a panel, the desktop or a minimised
/// window, and none of Nobi's); with no window manager, the keyboard
/// follows the pointer again.
pub fn give_focus(before: Option<c_ulong>, island: c_ulong) {
    let Some(c) = Conn::open() else { return };
    let root = c.root();
    let clients = c.longs(root, "_NET_CLIENT_LIST");
    let me = c_ulong::from(std::process::id());
    let skip =
        [c.atom("_NET_WM_WINDOW_TYPE_DOCK"), c.atom("_NET_WM_WINDOW_TYPE_DESKTOP"), c.atom("_NET_WM_STATE_HIDDEN")];
    let target = before.filter(|win| *win != island && clients.contains(win)).or_else(|| {
        c.longs(root, "_NET_CLIENT_LIST_STACKING").into_iter().rev().find(|&win| {
            win != island
                && c.longs(win, "_NET_WM_PID").first() != Some(&me)
                && !c
                    .longs(win, "_NET_WM_WINDOW_TYPE")
                    .iter()
                    .chain(&c.longs(win, "_NET_WM_STATE"))
                    .any(|a| skip.contains(a))
        })
    });
    match target {
        Some(win) => activate(&c, win),
        None if clients.is_empty() => unsafe {
            // PointerRoot (1), with RevertToPointerRoot (1).
            (c.x.XSetInputFocus)(c.dpy, 1, 1, xlib::CurrentTime);
            (c.x.XFlush)(c.dpy);
        },
        None => {}
    }
}

/// Asks the window manager to give `win` the keyboard, once it knows that window.
pub fn ask_for_focus(win: c_ulong) {
    if let Some(c) = Conn::open().filter(|c| c.longs(c.root(), "_NET_CLIENT_LIST").contains(&win)) {
        activate(&c, win);
    }
}

/// Whether a compositing manager runs on the default screen: it owns the
/// `_NET_WM_CM_S<n>` selection. Without one, X shows a window's transparent
/// pixels as black. None when X cannot be asked.
pub fn compositing() -> Option<bool> {
    Conn::open().map(|c| c.compositing())
}

/// Whether one runs, as it was found last. Under Wayland, XWayland's windows are always composited.
struct Compositor(Mutex<Option<bool>>);

static COMPOSITOR: Compositor = Compositor(Mutex::new(None));

impl Compositor {
    /// What is known; `ask` only when nothing is.
    fn known(&self, ask: impl FnOnce() -> bool) -> bool {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner).get_or_insert_with(ask)
    }

    /// It was looked at again. Whether that is news.
    fn learn(&self, now: bool) -> bool {
        self.0.lock().unwrap_or_else(PoisonError::into_inner).replace(now).is_some_and(|before| before != now)
    }
}

/// The same for the main thread, which has no time for the X server: a new connection is half a dozen answers to
/// wait for, and on a busy computer that takes seconds. Whether it still holds the cursor poll looks at (`look_again`).
/// An X server that can't be asked can't shape a window either.
pub fn composited() -> bool {
    COMPOSITOR.known(|| std::env::var_os("WAYLAND_DISPLAY").is_some() || compositing().unwrap_or(true))
}

/// Looks again, on a connection that is there already. True when one has come or gone since.
pub fn look_again(c: &Conn) -> bool {
    std::env::var_os("WAYLAND_DISPLAY").is_none() && COMPOSITOR.learn(c.compositing())
}

/// Our own top-level window titled `title` (`_NET_WM_NAME`). Found by walking
/// the window tree, because a window manager may have put it inside a frame of
/// its own, and with none there is no `_NET_CLIENT_LIST` to ask.
pub fn own_window(title: &str) -> Option<c_ulong> {
    fn find(c: &Conn, win: c_ulong, pid: c_ulong, title: &str, depth: u32) -> Option<c_ulong> {
        if depth > 0
            && c.longs(win, "_NET_WM_PID").first() == Some(&pid)
            && c.text(win, "_NET_WM_NAME").as_deref() == Some(title)
        {
            return Some(win);
        }
        if depth >= 3 {
            return None;
        }
        c.children(win).into_iter().find_map(|child| find(c, child, pid, title, depth + 1))
    }
    let c = Conn::open()?;
    find(&c, c.root(), c_ulong::from(std::process::id()), title, 0)
}

/// ShapeBounding (X11/extensions/shape.h): the part of a window that is drawn
/// and takes the mouse.
const SHAPE_BOUNDING: c_int = 0;

/// A window's shape: the parts of it that are there (x, y, width, height). None: all of it.
pub type Shape = Option<Vec<(i32, i32, u32, u32)>>;

/// The windows that are out of sight while the screen is looked at (look/linux.rs), and the shape each is to
/// have afterwards: the one it had, or what it has been given since. The mascot's page gives it another one with
/// every breath, and it would be back in the middle of the picture.
static WAITING: Mutex<Vec<(c_ulong, Shape)>> = Mutex::new(Vec::new());

fn waiting() -> MutexGuard<'static, Vec<(c_ulong, Shape)>> {
    WAITING.lock().unwrap_or_else(PoisonError::into_inner)
}

/// From now on what shape `win` is given waits. `now` reads the one it has.
pub fn hold_shape<E>(win: c_ulong, now: impl FnOnce() -> Result<Shape, E>) -> Result<(), E> {
    let mut waiting = waiting();
    let shape = now()?;
    waiting.retain(|(other, _)| *other != win);
    waiting.push((win, shape));
    Ok(())
}

/// No longer: `give` sets the shape it is to have now.
pub fn release_shape(win: c_ulong, give: impl FnOnce(Shape)) {
    let mut waiting = waiting();
    if let Some(at) = waiting.iter().position(|(other, _)| *other == win) {
        give(waiting.swap_remove(at).1);
    }
}

/// Cuts `win` down to `rect` (x, y, width, height, in window pixels): only that
/// part is drawn and takes the mouse. `None` gives it its whole area back.
/// False when it could not be done.
pub fn set_shape(win: c_ulong, rect: Option<(i32, i32, u32, u32)>) -> bool {
    set_shape_rects(win, rect.as_ref().map(std::slice::from_ref))
}

/// Cuts `win` down to the union of `rects` (none: nothing of it is drawn).
/// `None` gives it its whole area back. False when it could not be done.
pub fn set_shape_rects(win: c_ulong, rects: Option<&[(i32, i32, u32, u32)]>) -> bool {
    let mut waiting = waiting();
    if let Some((_, shape)) = waiting.iter_mut().find(|(other, _)| *other == win) {
        *shape = rects.map(<[_]>::to_vec);
        return true;
    }
    let (Some(c), Some(xf)) = (Conn::open(), xfixes()) else { return false };
    let clamp = |v: i32| v.clamp(i32::from(i16::MIN), i32::from(i16::MAX)) as i16;
    let size = |v: u32| v.min(u32::from(u16::MAX)) as u16;
    unsafe {
        let (mut event_base, mut error_base) = (0, 0);
        if (xf.XFixesQueryExtension)(c.dpy, &mut event_base, &mut error_base) == 0 {
            return false;
        }
        // Window shapes are XFixes 2, and a client asks for the version before
        // using one. x11-dl declares the minor version `*const`, but libXfixes
        // writes the server's through it, so it is passed as a mutable place.
        let (mut major, mut minor) = (5, 0);
        if (xf.XFixesQueryVersion)(c.dpy, &mut major, std::ptr::addr_of_mut!(minor).cast_const()) == 0 || major < 2 {
            return false;
        }
        let region = match rects {
            Some(rects) => {
                let mut list: Vec<xlib::XRectangle> = rects
                    .iter()
                    .map(|&(x, y, w, h)| xlib::XRectangle { x: clamp(x), y: clamp(y), width: size(w), height: size(h) })
                    .collect();
                (xf.XFixesCreateRegion)(c.dpy, list.as_mut_ptr(), list.len() as c_int)
            }
            // None: the window's own, unshaped area.
            None => 0,
        };
        (xf.XFixesSetWindowShapeRegion)(c.dpy, win, SHAPE_BOUNDING, 0, 0, region);
        if region != 0 {
            (xf.XFixesDestroyRegion)(c.dpy, region);
        }
        (c.x.XSync)(c.dpy, xlib::False);
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The main thread was sent for twice a second, to ask the X server and find that nothing had changed.
    #[test]
    fn a_compositor_is_news_only_when_it_has_come_or_gone() {
        let it = Compositor(Mutex::new(None));
        assert!(!it.learn(true), "nothing was known, so nothing has changed");
        assert!(it.known(|| unreachable!("nobody asks for what is known")));
        assert_eq!([true, true, false, false, true].map(|now| it.learn(now)), [false, false, true, false, true]);
        assert!(!Compositor(Mutex::new(None)).known(|| false), "the first who wants to know asks");
    }

    /// No display is asked for a window that is out of sight, so these need none.
    #[test]
    fn a_shape_given_while_a_window_is_out_of_sight_is_the_one_it_has_afterwards() {
        let had = vec![(0, 0, 10, 10)];
        let given = std::cell::RefCell::new(None);
        let release = |win| release_shape(win, |shape| *given.borrow_mut() = Some(shape));

        hold_shape(1, || Ok::<_, ()>(Some(had.clone()))).unwrap();
        release(1);
        assert_eq!(given.take(), Some(Some(had.clone())), "nobody gave it another one");

        hold_shape(1, || Ok::<_, ()>(Some(had.clone()))).unwrap();
        hold_shape(2, || Ok::<_, ()>(None)).unwrap();
        assert!(set_shape(1, Some((1, 2, 3, 4))) && set_shape_rects(1, Some(&[(5, 6, 7, 8), (1, 1, 1, 1)])));
        release(1);
        assert_eq!(given.take(), Some(Some(vec![(5, 6, 7, 8), (1, 1, 1, 1)])), "the last word counts");
        assert!(set_shape(2, Some((1, 2, 3, 4))) && set_shape(2, None));
        release(2);
        assert_eq!(given.take(), Some(None), "whole again");
        release(2);
        assert_eq!(given.take(), None, "once and no more");

        assert_eq!(hold_shape(3, || Err("gone")), Err("gone"));
        release(3);
        assert_eq!(given.take(), None, "one that can't be asked isn't held");
    }
}
