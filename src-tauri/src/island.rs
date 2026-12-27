// Island window: placement on the chosen display, the two window sizes
// (full panel / invisible wake strip), click-through, the cursor poll, and what
// keeps the island and the desktop mascot from taking focus.
//
// The island is a black shape drawn at the top of the chosen display inside a
// borderless, transparent, always-on-top window. It never takes the keyboard
// unless the user is typing into it (`set_typing`):
//   * Windows: WS_EX_NOACTIVATE and WS_EX_TOOLWINDOW (out of Alt-Tab), put back
//     after every tao call that rewrites the window's style (`change_flags`).
//   * macOS: a non-activating NSPanel just below the menu bar, where a notch
//     can't hide it (`mac_panel.rs`).
//   * Linux: X11 (XWayland under Wayland), a window that does not accept focus.
//     Which part of it takes the mouse the X server is told once for each shape
//     (`fit_input`): under Wayland nobody knows where the pointer is while it is
//     over another program's window, so there is nothing to go by from here.
// The island window is declared `"focusable": false` in tauri.conf.json so that
// tao itself keeps it unfocusable (on Linux tao would otherwise switch focus
// back on at the window's first draw).

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Monitor, WebviewWindow};

use crate::place::{self, Seat, Side, Size, Table, PANEL_H};

#[cfg(windows)]
mod win;
#[cfg(windows)]
pub use win::{foreground, give_back, Unseen};

pub const WINDOW_LABEL: &str = "island";

/// Margin around the island that still counts as "on the island" for a pointer that moves, in
/// logical px: a small way ahead of it, so that the window takes the mouse by the time the pointer
/// reaches a button. (Linux needs none: `fit_input`.)
#[cfg(any(not(target_os = "linux"), test))]
const HIT_MARGIN: f64 = 14.0;
/// A pointer that has been still for this long is where it is meant to be. In the margin it is on
/// nothing of the island's, and its click goes to the window below.
#[cfg(any(not(target_os = "linux"), test))]
const AIMS: Duration = Duration::from_millis(60);

/// The cursor poll's rates. Near the island the click-through flag has to follow
/// the cursor within a frame; far from it nothing depends on the cursor but the
/// owl's gaze. On Linux that is all there is to it anywhere (`fit_input`).
const FAST: Duration = Duration::from_millis(if cfg!(target_os = "linux") { 32 } else { 16 });
const SLOW: Duration = Duration::from_millis(100);
/// Near the island, but the cursor has not moved for `RESTED`: from the first
/// movement of a hand to its click on something is far longer than this.
const RESTING: Duration = Duration::from_millis(48);
const RESTED: Duration = Duration::from_millis(400);
/// How far around the island the poll keeps its fast rate, in logical px. At
/// the slow rate a cursor needs well over 100 ms to come this far, and a click
/// follows the hand slowing down on its target, so the flag is ready in time.
const NEAR: f64 = 200.0;
/// The page hears of a moving cursor this often, and at once when it comes onto
/// the island or leaves it: its mascot is not drawn any oftener for that.
const TELL: Duration = Duration::from_millis(32);
/// After the window was put somewhere, its place is asked for with every tick
/// for this long (a window manager may take a moment), then with `DISPLAY_CHECK`.
const PLACED: Duration = Duration::from_millis(1500);
/// How often displays are checked for changes while the poll runs.
const DISPLAY_CHECK: Duration = Duration::from_millis(500);
/// …and while it is parked. With the island on the display under the pointer, this is how
/// long its edge there takes to answer.
const DISPLAY_CHECK_PARKED: Duration = Duration::from_millis(1200);

/// So long the pointer is still on the island before it is held to have left it, where the X server is the last to
/// hear of that (`x11::Conn::loses_pointer`), and where the page is told that it is then.
const LOST: Duration = Duration::from_secs(4);
const AWAY: (f64, f64) = (-9999.0, -9999.0);

#[derive(Serialize, Clone)]
pub struct CursorPayload {
    pub x: f64,
    pub y: f64,
}

#[derive(Serialize, Clone)]
pub struct ScreenInfo {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub scale: f64,
}

/// The island shape in window-logical coordinates, pushed by the front end.
/// The poll thread owns the click-through decision so it lands in the same tick
/// as the cursor read — an IPC round trip here loses clicks.
#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct IslandRect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

/// Wakes / parks the cursor poll thread so a hidden island costs literally nothing.
pub struct PollGate {
    active: Mutex<bool>,
    cv: Condvar,
    pub collapsed: AtomicBool,
    /// Read anywhere (the click guard checks presses against it); written only
    /// through `set_rect`, which wakes the poll.
    pub rect: Mutex<IslandRect>,
    /// Bumped on every new rect: a sleeping poll wakes for it.
    rect_version: AtomicU64,
    /// Mirrors the window flag so we only call into the OS when it changes.
    #[cfg(not(target_os = "linux"))]
    ignoring: AtomicBool,
    /// The strip of the hidden island lets the mouse through (`strip.rs`).
    through: AtomicBool,
    /// How the island sits in its window, and how large the strip is that it leaves (`apply_geometry`).
    stands: Mutex<(Seat, Size)>,
}

/// When the island's window was last given a place (`apply_geometry`).
static PUT: Mutex<Option<Instant>> = Mutex::new(None);

/// When that was.
pub fn put_at() -> Option<Instant> {
    *PUT.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn put_lately() -> bool {
    put_at().is_some_and(|at| at.elapsed() < PLACED)
}

impl PollGate {
    pub fn new() -> Self {
        Self {
            active: Mutex::new(false),
            cv: Condvar::new(),
            collapsed: AtomicBool::new(true),
            rect: Mutex::new(IslandRect::default()),
            rect_version: AtomicU64::new(0),
            #[cfg(not(target_os = "linux"))]
            ignoring: AtomicBool::new(false),
            through: AtomicBool::new(false),
            stands: Mutex::new((Seat::as_it_was("center", "top", PANEL_H), place::strip_size(Some(Side::Top)))),
        }
    }

    /// How the island sits in its window.
    pub fn seat(&self) -> Seat {
        self.stands.lock().unwrap_or_else(std::sync::PoisonError::into_inner).0
    }

    /// The strip of the hidden island, in its window and the page's pixels.
    pub fn strip(&self) -> IslandRect {
        let (_, (w, h)) = *self.stands.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        IslandRect { x: 0.0, y: 0.0, w, h }
    }

    /// Whether that is news for the page.
    fn stands(&self, seat: Seat, strip: Size) -> bool {
        let mut stands = self.stands.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        std::mem::replace(&mut *stands, (seat, strip)).0 != seat
    }

    /// The island in a hand has gone on (`carry.rs`), which nobody has to be woken for.
    pub fn goes_on(&self, seat: &Seat) {
        let mut rect = self.rect.lock().unwrap();
        (rect.x, rect.y, ..) = seat.holds((rect.w, rect.h));
    }

    /// A new island shape. Wakes the poll, so a card opening under a cursor
    /// that does not move still takes the mouse at once.
    pub fn set_rect(&self, rect: IslandRect) {
        *self.rect.lock().unwrap() = rect;
        self.rect_version.fetch_add(1, Ordering::Relaxed);
        let _woken = self.active.lock().unwrap();
        self.cv.notify_all();
    }

    /// The island's shape while there is one: not hidden, and told of.
    pub fn shown(&self) -> Option<IslandRect> {
        let rect = *self.rect.lock().unwrap();
        (!self.collapsed.load(Ordering::Relaxed) && rect.w > 0.0 && rect.h > 0.0).then_some(rect)
    }

    fn rect(&self) -> (IslandRect, u64) {
        let version = self.rect_version.load(Ordering::Relaxed);
        (*self.rect.lock().unwrap(), version)
    }

    /// The window lets the mouse through now, hidden or just come out: the next tick of the poll takes that back where
    /// the pointer is on the island.
    #[cfg(not(target_os = "linux"))]
    pub fn ignores(&self) {
        self.ignoring.store(true, Ordering::Relaxed);
    }

    /// The island comes out or goes behind the edge. What it leaves there is in nobody's way from the first moment on,
    /// where somebody else can say that the pointer has come (`hears`: only its own window can).
    pub fn collapse(&self, collapsed: bool, hears: bool) {
        self.collapsed.store(collapsed, Ordering::SeqCst);
        self.through.store(collapsed && !hears, Ordering::SeqCst);
    }

    /// Waits for as long as the island is out.
    pub fn wait_until_hidden(&self) {
        let guard = self.active.lock().unwrap();
        drop(self.cv.wait_while(guard, |active| *active).unwrap());
    }

    /// Waits for so long, or until the island comes out: whether it is still hidden.
    pub fn stays_hidden(&self, wait: Duration) -> bool {
        let guard = self.active.lock().unwrap();
        !*self.cv.wait_timeout_while(guard, wait, |active| !*active).unwrap().0
    }

    pub fn is_collapsed(&self) -> bool {
        self.collapsed.load(Ordering::SeqCst)
    }

    pub fn set_active(&self, on: bool) {
        let mut guard = self.active.lock().unwrap();
        *guard = on;
        self.cv.notify_all();
    }

    /// Waits while the poll is parked, and calls `look` every so often meanwhile.
    fn wait_until_active(&self, every: Duration, mut look: impl FnMut()) {
        let mut guard = self.active.lock().unwrap();
        while !*guard {
            let (woken, waited) = self.cv.wait_timeout(guard, every).unwrap();
            guard = woken;
            if waited.timed_out() && !*guard {
                drop(guard);
                look();
                guard = self.active.lock().unwrap();
            }
        }
    }

    /// Sleeps until the next tick: `wait`, or less when the island changed
    /// shape since rect version `seen` or the poll was parked. False once parked.
    fn nap(&self, wait: Duration, seen: u64) -> bool {
        let guard = self.active.lock().unwrap();
        let (guard, _) = self
            .cv
            .wait_timeout_while(guard, wait, |active| *active && self.rect_version.load(Ordering::Relaxed) == seen)
            .unwrap();
        *guard
    }
}

pub fn window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(WINDOW_LABEL)
}

// Pointer units: physical screen pixels on Windows, the space window and monitor
// positions use. On macOS tao scales the pointer by the main display but every
// position by its own display, so with mixed scales nothing lines up in pixels —
// points (pixels / scale) are the one space they all share.

#[cfg(windows)]
fn pointer(_app: &AppHandle, _main_scale: f64) -> Option<(f64, f64)> {
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;
    let mut p = POINT::default();
    unsafe { GetCursorPos(&mut p).ok()? };
    Some((p.x as f64, p.y as f64))
}

#[cfg(target_os = "macos")]
fn pointer(app: &AppHandle, main_scale: f64) -> Option<(f64, f64)> {
    let p = app.cursor_position().ok()?;
    Some((p.x / main_scale, p.y / main_scale))
}

/// X11 reports the pointer in root-window pixels, like every window position.
#[cfg(target_os = "linux")]
fn pointer(app: &AppHandle, _main_scale: f64) -> Option<(f64, f64)> {
    let p = app.cursor_position().ok()?;
    Some((p.x, p.y))
}

/// Where the pointer is now, in those units.
pub fn pointer_now(app: &AppHandle) -> Option<(f64, f64)> {
    pointer(app, main_scale(app))
}

/// Pointer units are physical pixels everywhere but on macOS.
const PIXEL_POINTER: bool = cfg!(not(target_os = "macos"));

/// A position or length in physical pixels of something shown at `scale`, in
/// pointer units.
fn units(v: f64, scale: f64) -> f64 {
    if PIXEL_POINTER {
        v
    } else {
        v / scale
    }
}

/// Scale of the main display: what tao measures the pointer against on macOS.
fn main_scale(app: &AppHandle) -> f64 {
    app.primary_monitor().ok().flatten().map(|m| m.scale_factor()).unwrap_or(1.0)
}

fn monitor_contains(m: &Monitor, x: f64, y: f64) -> bool {
    let (p, s, k) = (m.position(), m.size(), m.scale_factor());
    let (left, top) = (units(p.x as f64, k), units(p.y as f64, k));
    let (w, h) = (units(s.width as f64, k), units(s.height as f64, k));
    x >= left && x < left + w && y >= top && y < top + h
}

/// Where the island's window is, in pointer units, and how many of them make one of the
/// page's (CSS) pixels. Both are asked of the main thread, which wakes up for each.
#[derive(Clone, Copy)]
pub struct Origin {
    pub x: f64,
    pub y: f64,
    pub per_css: f64,
}

pub fn origin(win: &WebviewWindow) -> Option<Origin> {
    let at = win.outer_position().ok()?;
    let scale = win.scale_factor().unwrap_or(1.0);
    // Pointer units are already logical on macOS; on Windows they are pixels.
    let per_css = crate::zoom::island() * if PIXEL_POINTER { scale } else { 1.0 };
    Some(Origin { x: units(at.x as f64, scale), y: units(at.y as f64, scale), per_css })
}

/// The pointer relative to the island window, in the page's (CSS) pixels.
pub fn pointer_in(o: Origin, (cx, cy): (f64, f64)) -> (f64, f64) {
    ((cx - o.x) / o.per_css, (cy - o.y) / o.per_css)
}

/// Where the pointer is in `win`, in logical pixels from its top-left corner.
pub fn pointer_over(app: &AppHandle, win: &WebviewWindow) -> Option<(f64, f64)> {
    let (at, scale) = (win.outer_position().ok()?, win.scale_factor().unwrap_or(1.0));
    let (x, y) = pointer(app, if PIXEL_POINTER { 1.0 } else { main_scale(app) })?;
    let k = if PIXEL_POINTER { scale } else { 1.0 };
    Some(((x - units(at.x as f64, scale)) / k, (y - units(at.y as f64, scale)) / k))
}

/// The display the island lives on: the one it was put on (`on`, `display.rs`) while that is there, or else the
/// primary one, or the one under the cursor.
fn target_monitor(app: &AppHandle, pref: &str, on: &str) -> Option<Monitor> {
    target_of(app, &app.available_monitors().ok()?, pref, on)
}

fn target_of(app: &AppHandle, monitors: &[Monitor], pref: &str, on: &str) -> Option<Monitor> {
    if let Some(m) = (!on.is_empty()).then(|| crate::display::called(monitors, on)).flatten() {
        return Some(m.clone());
    }
    if pref == "cursor" {
        if let Some((cx, cy)) = pointer(app, main_scale(app)) {
            if let Some(m) = monitors.iter().find(|m| monitor_contains(m, cx, cy)) {
                return Some(m.clone());
            }
        }
    }
    app.primary_monitor().ok().flatten().or_else(|| monitors.first().cloned())
}

/// Which of the displays it was put on; none in particular when that is empty.
fn put_on(s: &crate::settings::Settings) -> &str {
    s.island_spot.as_ref().map_or("", |spot| spot.on.as_str())
}

pub fn screen_info(app: &AppHandle, s: &crate::settings::Settings) -> ScreenInfo {
    match target_monitor(app, &s.screen, put_on(s)) {
        Some(m) => {
            let scale = m.scale_factor();
            let p = m.position();
            let s = m.size();
            ScreenInfo {
                x: p.x as f64 / scale,
                y: p.y as f64 / scale,
                width: s.width as f64 / scale,
                height: s.height as f64 / scale,
                scale,
            }
        }
        None => ScreenInfo { x: 0.0, y: 0.0, width: 1920.0, height: 1080.0, scale: 1.0 },
    }
}

/// A display as `place.rs` counts, in physical pixels of its own.
pub fn table(m: &Monitor) -> Table {
    let (at, size, work, scale) = (m.position(), m.size(), m.work_area(), m.scale_factor());
    // macOS: below the menu bar (and the notch). The work area starts there. So does it below
    // GNOME's top bar, which a dock isn't kept away from (`is_a_dock`).
    let top = if cfg!(target_os = "macos") || is_a_dock() { work.position.y } else { at.y };
    let rect = |x: i32, y: i32, w: u32, h: u32| (f64::from(x), f64::from(y), f64::from(w), f64::from(h));
    Table {
        whole: rect(at.x, at.y, size.width, size.height),
        work: rect(work.position.x, work.position.y, work.size.width, work.size.height),
        top: f64::from(top),
        per_page: scale * crate::zoom::island(),
        scale,
    }
}

/// The island's page is made as large as the settings and a display want it.
pub fn fits(app: &AppHandle, s: &crate::settings::Settings, m: &Monitor) {
    let (size, scale) = (m.size(), m.scale_factor());
    crate::zoom::refresh(app, s.island_size, (f64::from(size.width) / scale, f64::from(size.height) / scale));
}

/// Moves the window, which keeps its size.
pub fn move_to(win: &WebviewWindow, (x, y): (f64, f64), scale: f64) {
    // macOS: tao turns a physical value into points with the scale of the
    // display the window is on *now*, not the one it is going to, so a move
    // between a Retina and a 1x display would land at the wrong spot and size.
    // Points mean the same on every display.
    let _ = if cfg!(target_os = "macos") {
        win.set_position(tauri::Position::Logical(tauri::LogicalPosition::new(x / scale, y / scale)))
    } else {
        win.set_position(tauri::Position::Physical(tauri::PhysicalPosition::new(x as i32, y as i32)))
    };
}

/// Moves and sizes the window, on a display of this scale. On the main thread (Linux).
pub fn put(win: &WebviewWindow, (x, y, w, h): place::Panel, scale: f64) {
    let size = || {
        if cfg!(target_os = "macos") {
            tauri::Size::Logical(tauri::LogicalSize::new(w / scale, h / scale))
        } else {
            tauri::Size::Physical(tauri::PhysicalSize::new(w as u32, h as u32))
        }
    };
    #[cfg(target_os = "linux")]
    hold_size(win, (w / scale, h / scale));
    let _ = win.set_size(size());
    move_to(win, (x, y), scale);
    // Moving across displays can rescale the window: re-assert the size.
    let _ = win.set_size(size());
}

/// Places and sizes the window where the settings want the island (`place.rs`). `collapsed` picks the wake strip
/// instead of the panel. The page draws the island where it is told that it sits.
pub fn apply_geometry(app: &AppHandle, s: &crate::settings::Settings, collapsed: bool) {
    // In a hand it is where that has it, and once let go of it comes here (`carry.rs`).
    if crate::carry::has_it() {
        return;
    }
    let Some(win) = window(app) else { return };
    let Some(m) = target_monitor(app, &s.screen, put_on(s)) else { return };
    fits(app, s, &m);
    let table = table(&m);
    let spot = s.island_spot.as_ref().map(|spot| &spot.place);
    let stand = place::stand(spot, (s.position.as_str(), s.edge.as_str()), &table);
    let at = if collapsed { stand.strip } else { stand.panel };
    put(&win, at, table.scale);
    #[cfg(target_os = "linux")]
    stay_put(&win, tauri::PhysicalPosition::new(at.0 as i32, at.1 as i32), table.scale);
    change_flags(&win, |w| {
        let _ = w.set_always_on_top(true);
    });
    *PUT.lock().unwrap_or_else(std::sync::PoisonError::into_inner) = Some(Instant::now());
    let Some(shared) = app.try_state::<crate::Shared>() else { return };
    if shared.gate.stands(stand.seat, stand.wakes) {
        crate::carry::tell(&win, &stand.seat);
    }
}

/// The settings have it somewhere: which display that is, and how the island stands on it.
pub fn home(app: &AppHandle, s: &crate::settings::Settings) -> Option<(Monitor, place::Stand)> {
    let m = target_monitor(app, &s.screen, put_on(s))?;
    let spot = s.island_spot.as_ref().map(|spot| &spot.place);
    let stand = place::stand(spot, (s.position.as_str(), s.edge.as_str()), &table(&m));
    Some((m, stand))
}

/// The display that the settings' own word means, wherever the island was put.
pub fn named_display(app: &AppHandle, s: &crate::settings::Settings) -> Option<Monitor> {
    target_monitor(app, &s.screen, "")
}

/// Linux: GTK gives a window nobody can resize the size its page asks for (200 × 200 when it
/// asks for none), and never less than the size it started with. So both are the ones wanted:
/// the wake strip would be 240 × 200 otherwise, with nothing to be seen where no click gets
/// through. The window is asked for itself as well: by the box inside alone it was a matter of luck whether the
/// window manager let it shrink, and one that stayed large woke nowhere. On the main thread; in GTK's (logical)
/// pixels.
#[cfg(target_os = "linux")]
pub fn hold_size(win: &WebviewWindow, (w, h): (f64, f64)) {
    use gtk::prelude::{GtkWindowExt, WidgetExt};
    let (w, h) = (w.round() as i32, h.round() as i32);
    if let (Ok(window), Ok(around)) = (win.gtk_window(), win.default_vbox()) {
        window.set_default_size(w, h);
        window.set_size_request(w, h);
        around.set_size_request(w, h);
    }
}

/// Which of the moves of `stay_put` is the last one.
#[cfg(target_os = "linux")]
static LAST_PUT: AtomicU64 = AtomicU64::new(0);

/// A hand has taken the island: nothing pulls its window back to where it was.
pub fn is_taken() {
    #[cfg(target_os = "linux")]
    LAST_PUT.fetch_add(1, Ordering::Relaxed);
}

/// Linux: the move arrives while the window still has the size it had, and a window manager keeps a part
/// of every window on the screen: the wake strip would come to lie in the open, some fifty pixels above
/// the lower edge, where no pointer wakes it. So once it is as small as it is meant to be, it is moved again.
#[cfg(target_os = "linux")]
fn stay_put(win: &WebviewWindow, to: tauri::PhysicalPosition<i32>, scale: f64) {
    let this = LAST_PUT.fetch_add(1, Ordering::Relaxed) + 1;
    for wait in [80, 250, 700] {
        let win = win.clone();
        gtk::glib::timeout_add_once(Duration::from_millis(wait), move || {
            let off = |a: i32, b: i32| f64::from(a - b).abs() > scale;
            let there = win.outer_position().is_ok_and(|at| !off(at.x, to.x) && !off(at.y, to.y));
            if !there && LAST_PUT.load(Ordering::Relaxed) == this {
                let _ = win.set_position(to);
            }
        });
    }
}

/// GNOME on Wayland: the window takes the mouse in another place than before. GNOME Shell looks again at what the
/// pointer is on once a window has moved, and that alone is nothing to it. It went on taking the pointer for one over
/// the desktop, and the island that had just been called back heard of no click, often for the rest of the minute,
/// until the clock changed. So a window moves: one of a single clear pixel, there for a moment, that takes nothing.
#[cfg(target_os = "linux")]
static STIRS: crate::later::Later = crate::later::Later::new("island-stirs", Duration::from_millis(60), |app| {
    use gtk::prelude::{GtkWindowExt, WidgetExt, WidgetExtManual};
    let handle = app.clone();
    let _ = crate::busy::on_main(app, "island::stirs", move || {
        let Some(at) = window(&handle).and_then(|win| win.gtk_window().ok()).map(|win| win.position()) else { return };
        let speck = gtk::Window::new(gtk::WindowType::Popup);
        speck.set_visual(WidgetExt::screen(&speck).and_then(|screen| screen.rgba_visual()).as_ref());
        speck.set_app_paintable(true);
        speck.set_accept_focus(false);
        speck.set_default_size(1, 1);
        speck.realize();
        speck.input_shape_combine_region(Some(&gtk::cairo::Region::create()));
        speck.move_(at.0, at.1);
        speck.show();
        let moves = speck.clone();
        gtk::glib::timeout_add_local_once(Duration::from_millis(50), move || moves.move_(at.0 + 1, at.1));
        // SAFETY: nobody else holds it, and nothing asks it anything afterwards.
        gtk::glib::timeout_add_local_once(Duration::from_millis(150), move || unsafe { speck.destroy() });
    });
});

// ── Never taking focus ───────────────────────────────────────────────────────

/// Which floating window: the island takes the keyboard while the user types
/// into it, and so does the mascot's bubble; the desktop mascot never does.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Floating {
    Island,
    Mascot,
    Talk,
    /// The ring round a place on the screen (`point.rs`): nothing in it can be touched.
    Ring,
}

/// The user types into the mascot's bubble (it may also only say something).
static TALK_TYPES: AtomicBool = AtomicBool::new(false);

/// The island holds the keyboard because the user is typing into it.
static TYPING: AtomicBool = AtomicBool::new(false);

/// Extended-style bits (winuser.h) the floating windows keep on Windows;
/// `island/win.rs` checks them against the windows crate.
#[cfg_attr(not(windows), allow(dead_code))]
const WS_EX_NOACTIVATE: isize = 0x0800_0000;
#[cfg_attr(not(windows), allow(dead_code))]
const WS_EX_TOOLWINDOW: isize = 0x0000_0080;
#[cfg_attr(not(windows), allow(dead_code))]
const WS_EX_APPWINDOW: isize = 0x0004_0000;

/// The extended style a floating window keeps, given the one it has: never
/// activated by a click unless the island is taking the keyboard for typing,
/// and out of Alt-Tab (a tool window, never an app window).
#[cfg_attr(not(windows), allow(dead_code))]
fn ex_style(ex: isize, typing: bool) -> isize {
    let mut want = (ex | WS_EX_TOOLWINDOW) & !WS_EX_APPWINDOW;
    if typing {
        want &= !WS_EX_NOACTIVATE;
    } else {
        want |= WS_EX_NOACTIVATE;
    }
    want
}

/// Puts the extended style back the way `ex_style` wants it.
/// The other one is tao's: every window has a title bar in it, for which tao says there is no room. Taken away here it
/// was back with tao's next change, and at each of these Windows painted one over the island and the mascot (4.6.2).
#[cfg(windows)]
fn keep_out_of_the_way(w: &WebviewWindow) {
    if let Ok(hwnd) = w.hwnd() {
        let typing = match w.label() {
            WINDOW_LABEL => TYPING.load(Ordering::Relaxed),
            crate::talk::LABEL => TALK_TYPES.load(Ordering::Relaxed),
            _ => false,
        };
        win::restyle(hwnd.0, typing);
    }
}

/// Runs `change`, a tao call that can change the window's flags (click-through,
/// visibility, focusable, always on top). On Windows tao then rewrites the
/// whole extended style, dropping WS_EX_TOOLWINDOW and adding WS_EX_APPWINDOW
/// (and WS_EX_NOACTIVATE, but for a window declared unfocusable), so the call
/// and the repair run together on the main thread, before the window handles
/// any input. Elsewhere `change` just runs.
pub fn change_flags(win: &WebviewWindow, change: impl FnOnce(&WebviewWindow) + Send + 'static) {
    #[cfg(windows)]
    {
        let w = win.clone();
        let _ = crate::busy::on_main(win, "island::change_flags", move || {
            change(&w);
            keep_out_of_the_way(&w);
            if let Ok(hwnd) = w.hwnd() {
                win::may_be_seen(hwnd.0);
            }
        });
    }
    #[cfg(not(windows))]
    change(win);
}

/// Windows: no activation on click, not in Alt-Tab. The rest of the
/// non-activating behaviour comes from the window being declared unfocusable.
#[cfg(windows)]
pub fn make_non_activating(win: &WebviewWindow, _kind: Floating) {
    keep_out_of_the_way(win);
}

/// macOS: Nobi runs as an accessory app (no Dock icon, not in Cmd-Tab, see
/// `lib.rs`), and the floating windows follow you to every Space as
/// non-activating panels: a click on them leaves the terminal the active app.
/// Only the island's panel can become the key window, when the user types into
/// it; the mascot's never can. The window is ordered out while its class
/// changes; `show` brings it back without making it key.
#[cfg(target_os = "macos")]
pub fn make_non_activating(win: &WebviewWindow, kind: Floating) {
    let _ = win.set_visible_on_all_workspaces(true);
    crate::mac_panel::make_panel(win, !matches!(kind, Floating::Mascot | Floating::Ring));
    match kind {
        Floating::Mascot | Floating::Talk => crate::mac_track::follow(win),
        Floating::Island | Floating::Ring => {}
    }
}

/// GNOME: "Show desktop" (Super+D) puts every ordinary window away, those that stay on top
/// too, and a request that comes then would open an island nobody sees. A dock stays. Only
/// there, where it was tried that a dock still gets the keyboard for what the user types.
#[cfg(target_os = "linux")]
fn is_a_dock() -> bool {
    is_gnome()
}

#[cfg(target_os = "linux")]
fn is_gnome() -> bool {
    static GNOME: std::sync::LazyLock<bool> = std::sync::LazyLock::new(|| {
        let desktop = std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default();
        desktop.split(':').any(|name| name.eq_ignore_ascii_case("gnome"))
    });
    *GNOME
}

#[cfg(not(target_os = "linux"))]
fn is_a_dock() -> bool {
    false
}

/// Others don't see it where the screen is shared, nor does a picture of the screen have it, the user's own
/// neither: the systems know no difference. Linux has no such thing.
pub fn keep_from_view(win: &WebviewWindow, s: &crate::settings::Settings) {
    #[cfg(windows)]
    if let Ok(hwnd) = win.hwnd() {
        win::keep_from_view(hwnd.0, s.not_shared);
    }
    #[cfg(not(windows))]
    let _ = win.set_content_protected(s.not_shared);
}

/// Linux: never focused, on every workspace, kept out of the taskbar and pager.
/// How WebKit draws is left to WebKit. Its page process crashes when the policy for the graphics card is changed
/// on a view that is there already, and Tauri has no way to say it before (4.6.0: no island on most of Linux).
#[cfg(target_os = "linux")]
pub fn make_non_activating(win: &WebviewWindow, kind: Floating) {
    // The mascot is moved by hand, and GNOME lets nobody move a dock.
    if kind == Floating::Island && is_a_dock() {
        use gtk::prelude::GtkWindowExt;
        // Before the window first shows: the window manager reads it then.
        if let Ok(window) = win.gtk_window() {
            window.set_type_hint(gtk::gdk::WindowTypeHint::Dock);
        }
    }
    let _ = win.set_focusable(false);
    let _ = win.set_visible_on_all_workspaces(true);
    let _ = win.set_skip_taskbar(true);
    let w = win.clone();
    let _ = crate::busy::on_main(win, "island::make_non_activating", move || {
        let_go_of_the_pointer(&w);
        if kind == Floating::Island && crate::way::is_wayland() {
            tells_of_the_pointer(&w);
        }
    });
}

/// Linux: the pointer has come to the island's window. In a Wayland session nobody else can say so (`strip.rs`), and
/// the strip has to be out of its way at once.
#[cfg(target_os = "linux")]
fn tells_of_the_pointer(win: &WebviewWindow) {
    use gtk::gdk;
    use gtk::glib::Propagation;
    use gtk::prelude::{ContainerExt, WidgetExt, WidgetExtManual};
    let Ok(around) = win.default_vbox() else { return };
    for view in around.children() {
        let app = win.app_handle().clone();
        view.add_events(gdk::EventMask::ENTER_NOTIFY_MASK);
        view.connect_enter_notify_event(move |_, event: &gdk::EventCrossing| {
            crate::strip::arrived(&app, event.position());
            Propagation::Proceed
        });
    }
}

/// Linux: tells the page that the pointer has left. When the window begins to let
/// the pointer through, X11's word for that names the place where it stands, on the
/// island, and the web view takes it to be there still: the button that closed the
/// island would look pointed at when it next opens by itself.
#[cfg(target_os = "linux")]
fn let_go_of_the_pointer(win: &WebviewWindow) {
    use gtk::gdk::{self, ffi::GdkEventCrossing};
    use gtk::glib::{translate::ToGlibPtr, Propagation};
    use gtk::prelude::{ContainerExt, WidgetExt};
    let Ok(around) = win.default_vbox() else { return };
    for view in around.children() {
        view.connect_leave_notify_event(|_, event: &gdk::EventCrossing| {
            let raw: *const GdkEventCrossing = event.to_glib_none().0;
            // SAFETY: GTK hands this handler a crossing event of its own, alive until the
            // handlers after it are done, on this one thread.
            unsafe { (*raw.cast_mut()).x = -1.0 };
            Propagation::Proceed
        });
    }
}

/// Shows a floating window without giving it the keyboard.
pub fn show(win: &WebviewWindow) {
    // macOS: tao's show is makeKeyAndOrderFront, which would hand the island's
    // panel the keyboard. Ordering it in is all it needs.
    #[cfg(target_os = "macos")]
    {
        let w = win.clone();
        let _ = crate::busy::on_main(win, "island::show", move || crate::mac_panel::order_front(&w));
    }
    #[cfg(not(target_os = "macos"))]
    change_flags(win, |w| {
        let _ = w.show();
    });
}

/// Puts the island in front of Nobi's other floating windows, for a request on it: on a small screen an open bubble
/// lies over the corner with its buttons. The keyboard stays where it is.
pub fn to_the_front(win: &WebviewWindow) {
    let w = win.clone();
    let _ = crate::busy::on_main(win, "island::to_the_front", move || {
        #[cfg(target_os = "macos")]
        crate::mac_panel::order_front(&w);
        #[cfg(windows)]
        if let Ok(own) = w.hwnd() {
            use windows::Win32::Foundation::HWND;
            use windows::Win32::UI::WindowsAndMessaging::{
                SetWindowPos, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
            };
            let stays = SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE;
            // SAFETY: our own live window, on its own thread.
            let _ = unsafe { SetWindowPos(HWND(own.0), Some(HWND_TOPMOST), 0, 0, 0, 0, stays) };
        }
        #[cfg(target_os = "linux")]
        {
            use gtk::prelude::WidgetExt;
            if let Some(own) = w.gtk_window().ok().and_then(|w| w.window()) {
                own.raise();
            }
        }
    });
}

/// Windows: the window that was in front before the island took the
/// keyboard (an HWND as a number; 0 = none).
#[cfg(windows)]
static BEFORE: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);

/// Lets the island take the keyboard (`on`), remembering the window that was
/// in front, or go back to never taking focus — and give that window the
/// foreground again if the island still has it, so keys meant for it do not
/// land in a field nobody sees.
#[cfg(windows)]
pub fn set_typing(win: &WebviewWindow, on: bool) {
    TYPING.store(on, Ordering::Relaxed);
    let island = win.hwnd().map(|h| h.0 as isize).unwrap_or(0);
    if on {
        let front = win::foreground();
        if front != 0 && front != island {
            BEFORE.store(front, Ordering::Relaxed);
        }
    }
    change_flags(win, move |w| {
        let _ = w.set_focusable(on);
        if on {
            // The user just clicked the island, so Windows lets it come forward.
            let _ = w.set_focus();
        } else {
            win::give_back(BEFORE.swap(0, Ordering::Relaxed), island);
        }
    });
}

/// When the island came to the front so that the next press on it is seen (`comes_forward`).
static CAME: Mutex<Option<Instant>> = Mutex::new(None);

/// The system keeps the presses on the island from the click guard while the window in front stays there
/// (`inputguard::is_blind`): the island takes its place, until no request waits any more. Another press then.
pub fn comes_forward(app: &AppHandle) {
    let Some(win) = window(app) else { return };
    *CAME.lock().unwrap_or_else(std::sync::PoisonError::into_inner) = Some(Instant::now());
    set_typing(&win, true);
}

/// Whether that was a moment ago: a press from before it was seen by nobody.
pub fn has_just_come() -> bool {
    let came = *CAME.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    came.is_some_and(|at| at.elapsed() < Duration::from_secs(3))
}

/// No request waits any more: whoever was in front before is there again.
pub fn steps_back(app: &AppHandle) {
    let came = CAME.lock().unwrap_or_else(std::sync::PoisonError::into_inner).take();
    if let Some(win) = window(app).filter(|_| came.is_some()) {
        set_typing(&win, false);
    }
}

/// The user types into the island now, or has done so: that goes by the page, and not by any request.
pub fn typing_is_the_page_s() {
    CAME.lock().unwrap_or_else(std::sync::PoisonError::into_inner).take();
}

/// macOS: the panel becomes the key window without activating the app, and
/// stops being it when typing is over, so the window the user was typing in
/// gets the keys again. Must run on the main thread (the island's
/// commands do).
#[cfg(target_os = "macos")]
pub fn set_typing(win: &WebviewWindow, on: bool) {
    TYPING.store(on, Ordering::Relaxed);
    if on {
        crate::mac_panel::make_key(win);
    } else {
        crate::mac_panel::give_back_key(win);
    }
}

/// Linux: the window that had the keyboard before the island took it.
#[cfg(target_os = "linux")]
static BEFORE: Mutex<Option<std::os::raw::c_ulong>> = Mutex::new(None);

/// Linux: `on` makes the island focusable and focused and gives its web
/// view GTK's focus too — a window that holds the X focus without a focus
/// widget drops every key, so the assistant opened by its hotkey would take no
/// typing until clicked. The window that had the keyboard is remembered.
/// `!on` makes the island unfocusable again and, if it still holds the
/// keyboard (X does not move it away from a window that stops accepting it),
/// gives it back to that window through the window manager.
#[cfg(target_os = "linux")]
pub fn set_typing(win: &WebviewWindow, on: bool) {
    TYPING.store(on, Ordering::Relaxed);
    let island = island_xid(win);
    if on {
        if let Some(active) = crate::x11::active_window().filter(|&w| Some(w) != island) {
            *BEFORE.lock().unwrap_or_else(std::sync::PoisonError::into_inner) = Some(active);
        }
        let _ = win.set_focusable(true);
        let _ = win.set_focus();
        let webview: &tauri::Webview = win.as_ref();
        let _ = webview.set_focus();
    } else {
        let _ = win.set_focusable(false);
        let before = BEFORE.lock().unwrap_or_else(std::sync::PoisonError::into_inner).take();
        if let Some(island) = island.filter(|&island| crate::x11::focus_within(island)) {
            crate::x11::give_focus(before, island);
        }
    }
}

/// Linux: a window that the user has just asked for is to have the keyboard. The island may hold it at that moment, and
/// gives it back to whoever had it before; and a window shown just now can't be given it yet. Asked until it has it.
#[cfg(target_os = "linux")]
pub fn hand_keys_to(win: &WebviewWindow) {
    fn ask(win: WebviewWindow, left: u32) {
        gtk::glib::timeout_add_once(Duration::from_millis(60), move || {
            let own = win.title().ok().and_then(|title| crate::x11::own_window(&title));
            if left == 0 || !win.is_visible().unwrap_or(false) || own.is_some_and(crate::x11::focus_within) {
                return;
            }
            if let Some(own) = own {
                crate::x11::ask_for_focus(own);
            }
            // As with the island: without a widget that has the focus every key is dropped.
            let webview: &tauri::Webview = win.as_ref();
            let _ = webview.set_focus();
            ask(win, left - 1);
        });
    }
    ask(win.clone(), 20);
}

/// The window that had the keyboard before the mascot's bubble took it (Windows: an HWND, Linux: an X window).
#[cfg(not(target_os = "macos"))]
static BEFORE_TALK: AtomicU64 = AtomicU64::new(0);

/// Shows the mascot's bubble, which only says something: whoever is typing somewhere goes on typing there.
pub fn show_bubble(win: &WebviewWindow) {
    TALK_TYPES.store(false, Ordering::Relaxed);
    #[cfg(not(target_os = "macos"))]
    let _ = win.set_focusable(false);
    show(win);
}

/// Shows the mascot's bubble and gives it the keyboard. On the main thread.
pub fn take_keys(win: &WebviewWindow) {
    TALK_TYPES.store(true, Ordering::Relaxed);
    #[cfg(target_os = "macos")]
    {
        crate::mac_panel::order_front(win);
        crate::mac_panel::make_key(win);
    }
    #[cfg(windows)]
    {
        let (own, front) = (win.hwnd().map(|h| h.0 as isize).unwrap_or(0), win::foreground());
        if front != own {
            BEFORE_TALK.store(front as u64, Ordering::Relaxed);
        }
        change_flags(win, |w| {
            let _ = w.set_focusable(true);
            let _ = w.show();
            // The user has just clicked the mascot or pressed the shortcut, so Windows lets it come forward.
            let _ = w.set_focus();
        });
    }
    #[cfg(target_os = "linux")]
    {
        let own = win.title().ok().and_then(|title| crate::x11::own_window(&title));
        if let Some(active) = crate::x11::active_window().filter(|&w| Some(w) != own) {
            BEFORE_TALK.store(active, Ordering::Relaxed);
        }
        let _ = win.set_focusable(true);
        let _ = win.show();
        // Shown for the first time it is there a moment later, and only a window that is there can be
        // given the keyboard: asked again until it has it, or is gone again.
        fn ask(win: WebviewWindow, own: Option<std::os::raw::c_ulong>, left: u32) {
            gtk::glib::timeout_add_local_once(std::time::Duration::from_millis(30), move || {
                if left == 0 || !TALK_TYPES.load(Ordering::Relaxed) || own.is_some_and(crate::x11::focus_within) {
                    return;
                }
                let _ = win.set_focus();
                let webview: &tauri::Webview = win.as_ref();
                let _ = webview.set_focus();
                ask(win, own, left - 1);
            });
        }
        ask(win.clone(), own, 6);
    }
}

/// Gives the keyboard back to the window that had it before the bubble, if it is still the bubble's. Whether that had it.
pub fn return_keys(win: &WebviewWindow) -> bool {
    let had = TALK_TYPES.swap(false, Ordering::Relaxed);
    // Hidden it is what gives it back there (`hide_bubble`).
    #[cfg(target_os = "macos")]
    let _ = win;
    #[cfg(windows)]
    win::give_back(BEFORE_TALK.swap(0, Ordering::Relaxed) as isize, win.hwnd().map(|h| h.0 as isize).unwrap_or(0));
    #[cfg(target_os = "linux")]
    {
        let before = BEFORE_TALK.swap(0, Ordering::Relaxed);
        let own = win.title().ok().and_then(|title| crate::x11::own_window(&title));
        if let Some(own) = own.filter(|&own| crate::x11::focus_within(own)) {
            crate::x11::give_focus((before != 0).then_some(before as std::os::raw::c_ulong), own);
        }
    }
    had
}

/// The mascot's bubble is closed: nothing is left of its window. On the main thread.
pub fn hide_bubble(win: &WebviewWindow) {
    change_flags(win, |w| {
        let _ = w.hide();
    });
}

/// Linux: the island's own X window, found once.
#[cfg(target_os = "linux")]
fn island_xid(win: &WebviewWindow) -> Option<std::os::raw::c_ulong> {
    // Asked before taking the lock: window getters go through the main thread.
    let title = win.title().unwrap_or_default();
    let mut shape = SHAPE.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    if shape.xid.is_none() {
        shape.xid = crate::x11::own_window(&title);
    }
    shape.xid
}

// ── Click-through and the cursor poll ────────────────────────────────────────

/// The cursor is on the island, or on its way there: `rested` is how long it has been still.
#[cfg(any(not(target_os = "linux"), test))]
fn on_island(r: IslandRect, x: f64, y: f64, rested: Duration) -> bool {
    let margin = if rested < AIMS { HIT_MARGIN } else { 0.0 };
    r.w > 0.0 && x >= r.x - margin && x <= r.x + r.w + margin && y >= r.y - margin && y <= r.y + r.h + margin
}

/// How long until the next tick: soon while the cursor is near the island (or the
/// front end has not said where that is yet), less so once it has `rested`.
fn next_tick(r: IslandRect, x: f64, y: f64, rested: Duration) -> Duration {
    let near = r.w <= 0.0 || (x >= r.x - NEAR && x <= r.x + r.w + NEAR && y >= r.y - NEAR && y <= r.y + r.h + NEAR);
    match near {
        true if rested < RESTED => FAST,
        true => RESTING,
        false => SLOW,
    }
}

/// What `current_screen_key` compares between two checks.
type ScreenKey = ((i32, i32, u32, u32), (i32, i32, u32, u32), u64);

/// Position, size, work area and scale of the one among `monitors` the island lives on.
/// Any change here means the island has to be placed again; the work area is in it
/// because a taskbar or Dock that grows, hides or changes sides moves the edge
/// the island stands on without changing the monitor.
fn current_screen_key(app: &AppHandle, monitors: &[Monitor]) -> Option<ScreenKey> {
    let (pref, on) = app
        .try_state::<crate::Shared>()
        .map(|shared| {
            let s = shared.settings.lock().unwrap();
            (s.screen.clone(), put_on(&s).to_string())
        })
        .unwrap_or_else(|| ("primary".into(), String::new()));
    let m = target_of(app, monitors, &pref, &on)?;
    let p = m.position();
    let size = m.size();
    let work = m.work_area();
    Some((
        (p.x, p.y, size.width, size.height),
        (work.position.x, work.position.y, work.size.width, work.size.height),
        m.scale_factor().to_bits(),
    ))
}

/// Linux: the part of the window that takes the mouse, in GTK's (logical) pixels, for a
/// page pixel of `zoom` of them: the island, or the wake strip while nobody is there (`through`).
/// Its window is no larger than that; should a desktop make it so, the rest of it neither shows nor
/// takes the mouse.
#[cfg(any(target_os = "linux", test))]
fn input_area(
    collapsed: bool,
    through: bool,
    strip: IslandRect,
    island: IslandRect,
    zoom: f64,
) -> (i32, i32, i32, i32) {
    let r = match (collapsed, through) {
        (true, true) => IslandRect::default(),
        (true, false) => strip,
        _ => island,
    };
    let (left, top) = ((r.x * zoom).floor(), (r.y * zoom).floor());
    let (right, bottom) = (((r.x + r.w) * zoom).ceil(), ((r.y + r.h) * zoom).ceil());
    let shown = r.w > 0.0 && r.h > 0.0;
    if shown {
        (left as i32, top as i32, (right - left) as i32, (bottom - top) as i32)
    } else {
        (0, 0, 0, 0)
    }
}

/// Linux: tells the X server which part of the window takes the mouse. The rest lets it
/// through to whatever is behind, and the pointer is seen again the moment it is on the
/// island. On the main thread, whenever the island has another shape.
///
/// Through GTK, which keeps it for as long as the window lives, whatever it does to it.
#[cfg(target_os = "linux")]
pub fn fit_input(app: &AppHandle, gate: &PollGate) {
    use gtk::cairo::{RectangleInt, Region};
    use gtk::prelude::WidgetExt;
    let Some(gtk_window) = window(app).and_then(|win| win.gtk_window().ok()) else { return };
    let (rect, _) = gate.rect();
    let (collapsed, through) = (gate.is_collapsed(), gate.through.load(Ordering::SeqCst));
    let (x, y, w, h) = input_area(collapsed, through, gate.strip(), rect, crate::zoom::island());
    let region = Region::create_rectangle(&RectangleInt::new(x, y, w, h));
    gtk_window.input_shape_combine_region(Some(&region));
    static TAKES: Mutex<Option<(i32, i32, i32, i32)>> = Mutex::new(None);
    let was = TAKES.lock().unwrap_or_else(std::sync::PoisonError::into_inner).replace((x, y, w, h));
    if was != Some((x, y, w, h)) && !collapsed && is_gnome() && crate::way::is_wayland() {
        STIRS.poke(app);
    }
}

/// Whether the window ignores the mouse, given what the poll asked for: always while the island is hidden. What is
/// left of it at the edge lies over somebody's tabs, and `strip.rs` looks for the pointer itself.
#[cfg(any(not(target_os = "linux"), test))]
fn click_through(requested: bool, collapsed: bool) -> bool {
    requested || collapsed
}

/// Turns click-through on or off from the poll thread. Applied on the main
/// thread, where `set_collapsed` runs too: if the island went behind the edge
/// after this tick decided, the strip goes on letting the mouse through.
#[cfg(not(target_os = "linux"))]
fn set_click_through(app: &AppHandle, gate: &Arc<PollGate>, ignore: bool) {
    let (handle, gate) = (app.clone(), gate.clone());
    let _ = crate::busy::on_main(app, "island::set_click_through", move || {
        let ignore = click_through(ignore, gate.collapsed.load(Ordering::Relaxed));
        if let Some(win) = window(&handle) {
            change_flags(&win, move |w| {
                let _ = w.set_ignore_cursor_events(ignore);
            });
        }
    });
}

/// Emits `cursor` (window-logical coordinates) while the island is visible and the
/// cursor moves. The cursor is looked at every 16 ms near the island, every 48 ms
/// once it rests there, every 100 ms far from it. Parked on a condvar while the
/// island is hidden, where only the displays are looked at: it goes behind the edge
/// whenever nothing is going on, and has to be there still when one is plugged in.
pub fn spawn_cursor_poll(app: AppHandle, gate: Arc<PollGate>) {
    let _ = std::thread::Builder::new().name("cursor-poll".into()).spawn(move || {
        // Asked on a connection of its own, the pointer costs the main thread nothing.
        #[cfg(target_os = "linux")]
        let x11 = crate::x11::Conn::open();
        let ask = |main_scale: f64| {
            #[cfg(target_os = "linux")]
            if let Some(x11) = &x11 {
                return x11.pointer();
            }
            pointer(&app, main_scale)
        };
        let mut last_screen: Option<ScreenKey> = None;
        // The mascot may be on any of them.
        let mut last_displays = Vec::new();
        // Monitors get plugged in, unplugged, rearranged and rescaled, and an island
        // pinned to coordinates that no longer exist is an island nobody can reach.
        let mut look_at_displays = || {
            // A compositor started or stopped since: the main thread re-cuts the window (Linux without one). It
            // isn't sent for only to find that nothing has changed.
            #[cfg(target_os = "linux")]
            if x11.as_ref().is_some_and(crate::x11::look_again) || UNFIT.load(Ordering::Relaxed) {
                let (handle, g) = (app.clone(), gate.clone());
                let _ = crate::busy::on_main(&app, "island::fit_shape", move || {
                    fit_shape(&handle, &g);
                });
            }
            let monitors = app.available_monitors().unwrap_or_default();
            let now = current_screen_key(&app, &monitors);
            if now.is_some() && now != last_screen {
                let first = last_screen.is_none();
                last_screen = now;
                if !first {
                    crate::log::line("display layout changed — repositioning");
                    let _ = app.emit_to(WINDOW_LABEL, "screen-changed", ());
                }
            }
            let now: Vec<_> = monitors.iter().map(|m| (*m.position(), *m.size(), m.scale_factor().to_bits())).collect();
            if !now.is_empty() && now != last_displays {
                let first = last_displays.is_empty();
                last_displays = now;
                if !first {
                    crate::buddy::displays_changed(&app);
                    crate::settings_stay_in_sight(&app);
                }
            }
        };
        loop {
            gate.wait_until_active(DISPLAY_CHECK_PARKED, &mut look_at_displays);
            let mut last = (f64::MIN, f64::MIN);
            // Forces the first tick after a wake to decide afresh.
            let mut seen = u64::MAX;
            let mut checked = Instant::now();
            let mut wait = FAST;
            let mut place: Option<Origin> = None;
            let mut moved_at = Instant::now();
            // What the page was last told, and when.
            let mut told = (last, Instant::now());
            // Asked once each time it has come to rest.
            let mut lost: Option<bool> = None;
            // Refreshed with the display check below rather than on every tick.
            let mut scale_of_main = if PIXEL_POINTER { 1.0 } else { main_scale(&app) };
            while gate.nap(wait, seen) {
                if checked.elapsed() >= DISPLAY_CHECK {
                    checked = Instant::now();
                    place = None;
                    if !PIXEL_POINTER {
                        scale_of_main = main_scale(&app);
                    }
                    look_at_displays();
                }

                let (r, version) = gate.rect();
                let reshaped = version != seen;
                seen = version;
                let Some(win) = window(&app) else { continue };
                let Some(at) = ask(scale_of_main) else {
                    wait = SLOW;
                    continue;
                };
                if place.is_none() || put_lately() {
                    place = origin(&win);
                }
                let Some(here) = place else {
                    wait = SLOW;
                    continue;
                };
                let (x, y) = pointer_in(here, at);
                let moved = (x - last.0).abs() >= 1.0 || (y - last.1).abs() >= 1.0;
                if moved {
                    last = (x, y);
                    moved_at = Instant::now();
                    lost = None;
                }
                let rested = moved_at.elapsed();
                #[cfg(target_os = "linux")]
                let is_lost = || x11.as_ref().is_some_and(crate::x11::Conn::loses_pointer);
                #[cfg(not(target_os = "linux"))]
                let is_lost = || false;
                let says = if rested >= LOST && *lost.get_or_insert_with(is_lost) { AWAY } else { last };
                wait = next_tick(r, x, y, rested);

                // Click-through: the window only takes the mouse over the island
                // shape. A small entry margin means the flag is already off by the
                // time a moving cursor reaches a button. (Linux: `fit_input`.)
                #[cfg(target_os = "linux")]
                let crossed = false;
                #[cfg(not(target_os = "linux"))]
                let crossed = {
                    // In a hand the mouse is the window's, wherever the magnet has the island just now.
                    let accept = crate::carry::has_it() || on_island(r, x, y, rested);
                    let crossed = gate.ignoring.load(Ordering::Relaxed) == accept;
                    if crossed {
                        gate.ignoring.store(!accept, Ordering::Relaxed);
                        set_click_through(&app, &gate, !accept);
                    }
                    crossed
                };
                if !moved && !reshaped && !crossed && told.0 == says {
                    continue;
                }

                // Where it came to rest is told with one of the next ticks.
                if told.0 != says && (crossed || told.1.elapsed() >= TELL) {
                    told = (says, Instant::now());
                    let _ = win.emit("cursor", CursorPayload { x: says.0, y: says.1 });
                }
            }
        }
    });
}

/// The strip of the hidden island lets the mouse through, or takes it (`strip.rs`). On the main thread; once the
/// island has come out its own rules hold.
pub fn strip_lets_through(app: &AppHandle, gate: &PollGate, on: bool) {
    if !gate.is_collapsed() || gate.through.swap(on, Ordering::SeqCst) == on {
        return;
    }
    #[cfg(target_os = "linux")]
    fit_input(app, gate);
    #[cfg(not(target_os = "linux"))]
    set_ignore_cursor(app, on);
}

/// Click-through on or off, from the main thread (`set_collapsed`).
#[cfg(not(target_os = "linux"))]
pub fn set_ignore_cursor(app: &AppHandle, ignore: bool) {
    if let Some(win) = window(app) {
        change_flags(&win, move |w| {
            let _ = w.set_ignore_cursor_events(ignore);
        });
    }
}

// ── Linux without a compositing manager ──────────────────────────────────────

/// What the island's window is cut to on an X display without a compositing
/// manager, where its transparent pixels show black: the whole 760 × 520
/// panel would be a black box over the top of the screen. The window is cut
/// down to the island itself instead (square corners, no shadow), and gets its
/// whole area back once a compositor runs. `None` = the whole window.
#[cfg(any(target_os = "linux", test))]
fn cut_to(
    composited: bool,
    collapsed: bool,
    strip: IslandRect,
    island: IslandRect,
    scale: f64,
) -> Option<(i32, i32, u32, u32)> {
    // A compositor draws the transparent parts as they are.
    if composited {
        return None;
    }
    let rect = if collapsed { strip } else { island };
    if rect.w <= 0.0 || rect.h <= 0.0 {
        // Nothing to show yet (the page has not said where the island is), or
        // the island is sliding away: nothing drawn, nothing in the way.
        return Some((0, 0, 0, 0));
    }
    let left = (rect.x * scale).floor();
    let top = (rect.y * scale).floor();
    let right = ((rect.x + rect.w) * scale).ceil();
    let bottom = ((rect.y + rect.h) * scale).ceil();
    Some((left as i32, top as i32, (right - left) as u32, (bottom - top) as u32))
}

#[cfg(target_os = "linux")]
struct Shape {
    /// Whether a compositor ran when it was cut last.
    composited: Option<bool>,
    /// The island's X window, once found.
    xid: Option<std::os::raw::c_ulong>,
    /// What the window is cut to now (`cut_to`); None = its whole area.
    applied: Option<(i32, i32, u32, u32)>,
}

#[cfg(target_os = "linux")]
static SHAPE: Mutex<Shape> = Mutex::new(Shape { composited: None, xid: None, applied: None });

/// The window couldn't be cut as it should be, because X didn't know it yet: the cursor poll has it tried again.
#[cfg(target_os = "linux")]
static UNFIT: AtomicBool = AtomicBool::new(false);

/// Keeps the island's window cut to the island while no compositing manager
/// runs. Runs on the main thread: when the island changes shape or folds
/// away, and when the cursor poll has seen a compositor come or go.
#[cfg(target_os = "linux")]
pub fn fit_shape(app: &AppHandle, gate: &PollGate) -> bool {
    let Some(win) = window(app) else { return false };
    // Asked before taking the lock: window getters go through the main thread.
    let scale = win.scale_factor().unwrap_or(1.0);
    let title = win.title().unwrap_or_default();
    let mut shape = SHAPE.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    let composited = crate::x11::composited();
    let before = shape.composited.replace(composited);
    if before != Some(composited) && (before.is_some() || !composited) {
        crate::log::line(if composited {
            "island: a compositing manager is running again — the island's window is transparent"
        } else {
            "island: no compositing manager on this X display — the island's window is cut to the island \
             (square corners, no shadow). A compositor (the desktop's own, picom or xcompmgr) gives the full look."
        });
        // The desktop mascot's window follows suit.
        crate::buddy::cut::check(app, false);
    }
    let (rect, _) = gate.rect();
    let want =
        cut_to(composited, gate.collapsed.load(Ordering::Relaxed), gate.strip(), rect, scale * crate::zoom::island());
    if shape.applied != want {
        if shape.xid.is_none() {
            shape.xid = crate::x11::own_window(&title);
        }
        if shape.xid.is_some_and(|xid| crate::x11::set_shape(xid, want)) {
            shape.applied = want;
        }
    }
    UNFIT.store(shape.applied != want, Ordering::Relaxed);
    !composited
}

#[cfg(test)]
mod tests {
    use super::*;

    const PILL: IslandRect = IslandRect { x: 210.0, y: 0.0, w: 300.0, h: 34.0 };
    const STRIP: IslandRect = IslandRect { x: 0.0, y: 0.0, w: 240.0, h: 6.0 };
    const OPEN: IslandRect = IslandRect { x: 40.0, y: 0.0, w: 640.0, h: 300.0 };

    #[test]
    fn the_island_takes_the_mouse_only_over_itself_and_its_margin() {
        let moving = |r, x, y| on_island(r, x, y, Duration::ZERO);
        assert!(moving(PILL, 220.0, 20.0));
        assert!(moving(PILL, 210.0 - HIT_MARGIN, 34.0 + HIT_MARGIN), "the margin counts");
        assert!(!moving(PILL, 150.0, 20.0));
        assert!(!moving(PILL, 300.0, 120.0));
        assert!(!moving(IslandRect::default(), 0.0, 0.0), "no island pushed yet: nothing to hit");
    }

    #[test]
    fn beside_the_island_a_resting_pointer_clicks_what_lies_below() {
        let rests = |x, y| on_island(PILL, x, y, AIMS);
        assert!(!rests(300.0, 34.0 + 7.0), "7 px under the pill is somebody's address bar");
        assert!(rests(300.0, 34.0) && rests(210.0, 0.0), "its own edge is the island's");
        assert!(on_island(PILL, 300.0, 41.0, AIMS - Duration::from_millis(1)), "on its way it may be going there");
    }

    #[test]
    fn on_linux_the_mouse_is_taken_by_the_island_s_own_part_of_the_window() {
        let shown = |island, zoom| input_area(false, false, STRIP, island, zoom);
        assert_eq!(shown(PILL, 1.0), (210, 0, 300, 34));
        assert_eq!(shown(PILL, 1.5), (315, 0, 450, 51), "a page pixel is larger with large text");
        assert_eq!(input_area(true, false, STRIP, PILL, 1.0), (0, 0, 240, 6), "for a drag, and nothing below it");
        assert_eq!(input_area(true, false, STRIP, PILL, 1.5), (0, 0, 360, 9));
        assert_eq!(input_area(true, true, STRIP, PILL, 1.0), (0, 0, 0, 0), "nothing else");
        assert_eq!(input_area(false, true, STRIP, PILL, 1.0), (210, 0, 300, 34), "that is the strip's alone");
        // Slid away, or the page has not said where the island is: nothing is in the way.
        assert_eq!(shown(IslandRect { h: 0.0, ..PILL }, 1.0), (0, 0, 0, 0));
        assert_eq!(shown(IslandRect::default(), 1.0), (0, 0, 0, 0));
        // Half a pixel more rather than less: the edge of a button counts.
        let odd = IslandRect { x: 10.4, y: 0.0, w: 100.2, h: 33.5 };
        assert_eq!(shown(odd, 1.0), (10, 0, 101, 34));
    }

    #[test]
    fn what_a_hidden_island_leaves_never_takes_a_press() {
        // Out it takes what is on it, as the poll says.
        assert!(click_through(true, false));
        assert!(!click_through(false, false));
        // A tick that found the pointer on the island just before that went behind the edge.
        assert!(click_through(false, true));
        // From the moment it is hidden, before anybody has looked for the pointer.
        let gate = PollGate::new();
        gate.collapse(true, false);
        let area = |gate: &PollGate| input_area(true, gate.through.load(Ordering::SeqCst), gate.strip(), PILL, 1.0);
        assert_eq!(area(&gate), (0, 0, 0, 0));
        // In a Wayland session its own window is the only one that can say that the pointer has come.
        gate.collapse(true, true);
        assert_eq!(area(&gate), (0, 0, 240, 6));
        gate.collapse(false, false);
        assert!(!gate.through.load(Ordering::SeqCst), "that is the strip's alone");
    }

    #[test]
    fn the_poll_slows_down_far_from_the_island_and_while_the_cursor_rests() {
        let moving = |r, x, y| next_tick(r, x, y, Duration::from_millis(20));
        // Far from the pill, or from the open island: the slow rate.
        assert_eq!(moving(PILL, 30.0, 400.0), SLOW);
        assert_eq!(moving(PILL, 210.0 - NEAR - 1.0, 10.0), SLOW);
        assert_eq!(moving(OPEN, 300.0, 300.0 + NEAR + 1.0), SLOW);
        // Near it or on it: the fast rate.
        assert_eq!(moving(PILL, 210.0 - NEAR + 1.0, 10.0), FAST);
        assert_eq!(moving(PILL, 400.0, 34.0 + NEAR - 1.0), FAST);
        assert_eq!(moving(PILL, 300.0, 10.0), FAST);
        assert_eq!(moving(OPEN, 700.0, 450.0), FAST);
        // Before the page has pushed its shape, stay quick.
        assert_eq!(moving(IslandRect::default(), 5000.0, 5000.0), FAST);
        // The hidden island (zero height) is compact too.
        assert_eq!(moving(IslandRect { x: 268.0, y: 0.0, w: 184.0, h: 0.0 }, 30.0, 400.0), SLOW);
        // A cursor that lies still on the island is looked at less often, and never less than far away.
        assert_eq!(next_tick(OPEN, 300.0, 100.0, RESTED), RESTING);
        assert_eq!(next_tick(OPEN, 300.0, 100.0, RESTED - Duration::from_millis(1)), FAST);
        assert_eq!(next_tick(PILL, 30.0, 400.0, RESTED), SLOW);
        assert!(FAST <= TELL && TELL < RESTING && RESTING < SLOW);
    }

    #[test]
    fn a_sleeping_poll_wakes_for_a_new_shape_and_stops_when_parked() {
        let gate = Arc::new(PollGate::new());
        gate.set_active(true);
        let (_, seen) = gate.rect();
        // Nothing new: the nap lasts its full length.
        let start = Instant::now();
        assert!(gate.nap(Duration::from_millis(40), seen));
        assert!(start.elapsed() >= Duration::from_millis(35));
        // A new shape cuts a long nap short.
        let pusher = gate.clone();
        let push = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(30));
            pusher.set_rect(PILL);
        });
        let start = Instant::now();
        assert!(gate.nap(Duration::from_secs(5), seen));
        assert!(start.elapsed() < Duration::from_secs(2), "woken by the new rect");
        push.join().unwrap();
        assert_eq!(gate.rect().0, PILL);
        // Parking ends the nap with false.
        let (_, seen) = gate.rect();
        let parker = gate.clone();
        let park = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(30));
            parker.set_active(false);
        });
        assert!(!gate.nap(Duration::from_secs(5), seen));
        park.join().unwrap();
    }

    #[test]
    fn windows_floating_windows_stay_out_of_alt_tab_and_never_activate_unless_typing() {
        // What tao writes after a flag change for a focusable, unowned window.
        let rewritten = WS_EX_APPWINDOW | 0x0000_0100 /* WS_EX_WINDOWEDGE */;
        let kept = ex_style(rewritten, false);
        assert_eq!(kept & WS_EX_APPWINDOW, 0, "an app window shows in Alt-Tab");
        assert_ne!(kept & WS_EX_TOOLWINDOW, 0);
        assert_ne!(kept & WS_EX_NOACTIVATE, 0);
        assert_ne!(kept & 0x0000_0100, 0, "other bits are left alone");
        // While the user types into the island it may be activated.
        let typing = ex_style(rewritten | WS_EX_NOACTIVATE, true);
        assert_eq!(typing & WS_EX_NOACTIVATE, 0);
        assert_ne!(typing & WS_EX_TOOLWINDOW, 0);
        // Already right: unchanged.
        assert_eq!(ex_style(kept, false), kept);
    }

    #[test]
    fn without_a_compositor_the_window_is_cut_to_the_island() {
        assert_eq!(cut_to(true, false, STRIP, PILL, 1.0), None, "a compositor draws transparency itself");
        assert_eq!(cut_to(false, true, STRIP, PILL, 1.0), Some((0, 0, 240, 6)), "the wake strip is no black box");
        let dot = IslandRect { x: 0.0, y: 0.0, w: 24.0, h: 24.0 };
        assert_eq!(cut_to(false, true, dot, PILL, 1.0), Some((0, 0, 24, 24)), "nor is a free island's");
        assert_eq!(cut_to(false, false, STRIP, PILL, 1.0), Some((210, 0, 300, 34)));
        assert_eq!(cut_to(false, false, STRIP, PILL, 2.0), Some((420, 0, 600, 68)));
        let odd = IslandRect { x: 10.4, y: 0.0, w: 100.2, h: 33.5 };
        assert_eq!(cut_to(false, false, STRIP, odd, 1.0), Some((10, 0, 101, 34)), "rounded outwards");
        assert_eq!(cut_to(false, false, STRIP, IslandRect::default(), 1.0), Some((0, 0, 0, 0)));
        assert_eq!(
            cut_to(false, false, STRIP, IslandRect { x: 268.0, y: 0.0, w: 184.0, h: 0.0 }, 1.0),
            Some((0, 0, 0, 0))
        );
    }
}
