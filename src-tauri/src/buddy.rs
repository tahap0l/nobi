// The desktop mascot: the island's mascot in a small window of its own that the
// user can drag anywhere on screen. It mirrors the island's mood and reacts to
// decisions, but it never decides anything: approvals still need the physical
// click on the island's card (`inputguard.rs`), and its window may call only
// `boot` and its own commands (capabilities/buddy.json).
//
// Whether it is on the screen at all, and where it hides, is `presence.rs`'s.
//
// The window is borderless, transparent, always on top and never takes focus,
// so grabbing it does not pull the keyboard away from the terminal. Where it was
// left is stored in settings.json and put back on the next launch as long as a
// display is still there to show it: in physical pixels of the desktop on
// Windows and Linux, in points on macOS, where every display has a scale of its
// own and tao converts pixels with the scale of the display the window is on.

use tauri::{
    AppHandle, Manager, PhysicalPosition, PhysicalSize, Position, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};

use crate::i18n::pick;
use crate::island::Floating;
use crate::presence::{self, Display};
use crate::settings::Settings;
use crate::{log, perch, stand};

pub const LABEL: &str = "buddy";

/// Logical size of the window at 100 %: the mascot plus room for its badges and
/// sparkles. The `buddy_size` setting scales both.
pub const W: f64 = 124.0;
const H: f64 = 156.0;
/// So far above the window's bottom edge it stands, at 100 %, and so wide it is itself.
pub const GROUND: f64 = 32.0;
pub const BODY: f64 = 96.0;

/// The window's logical size for a `buddy_size` percentage.
pub fn size_for(percent: u32) -> Pair {
    let (least, most) = crate::settings::BUDDY_SIZE;
    let k = f64::from(percent.clamp(least, most)) / 100.0;
    ((W * k).round(), (H * k).round())
}
/// Distance from the screen corner where a first-time mascot appears.
const MARGIN: f64 = 28.0;

/// Saved positions are points on macOS, physical pixels elsewhere.
pub const IN_POINTS: bool = cfg!(target_os = "macos");

pub fn window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(LABEL)
}

/// A display's rectangle in the unit positions are saved in, and its scale.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Area {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub scale: f64,
}

/// `(x, y, width, height)` in physical pixels of a display at `scale`, in the
/// saved unit (`points`: divided by the display's own scale).
fn area(x: f64, y: f64, w: f64, h: f64, scale: f64, points: bool) -> Area {
    let k = if points { scale } else { 1.0 };
    Area { x: x / k, y: y / k, w: w / k, h: h / k, scale }
}

/// Every display, whole and without its taskbar or menu bar, in the saved unit.
pub fn displays(app: &AppHandle) -> Vec<Display> {
    let monitors = app.available_monitors().unwrap_or_default();
    monitors
        .iter()
        .map(|m| {
            let rect = |p: PhysicalPosition<i32>, s: PhysicalSize<u32>| {
                area(p.x as f64, p.y as f64, s.width as f64, s.height as f64, m.scale_factor(), IN_POINTS)
            };
            let work = m.work_area();
            Display { whole: rect(*m.position(), *m.size()), work: rect(work.position, work.size) }
        })
        .collect()
}

/// The middle of a mascot of logical size `size` saved at `pos` is on one of
/// the displays, with room to grab it.
fn on_a_display(areas: &[Area], pos: [i32; 2], (w, h): (f64, f64), points: bool) -> bool {
    areas.iter().any(|a| {
        let k = if points { 1.0 } else { a.scale };
        let (cx, cy) = (pos[0] as f64 + w * k / 2.0, pos[1] as f64 + h * k / 2.0);
        cx >= a.x && cx < a.x + a.w && cy >= a.y && cy < a.y + a.h
    })
}

/// Across and down: a place, or a size.
pub type Pair = (f64, f64);

/// A place in the saved unit, as the window wants it.
pub fn position(at: Pair) -> Position {
    let at = whole(at);
    if IN_POINTS {
        tauri::LogicalPosition::new(at[0] as f64, at[1] as f64).into()
    } else {
        PhysicalPosition::new(at[0], at[1]).into()
    }
}

/// A place as settings.json keeps it.
pub fn whole(at: Pair) -> [i32; 2] {
    [at.0.round() as i32, at.1.round() as i32]
}

/// Where the system says the window's top-left is, in the saved unit. On the main thread.
#[cfg(target_os = "linux")]
pub fn reported(win: &WebviewWindow) -> Option<Pair> {
    use gtk::prelude::{GtkWindowExt, WidgetExt};
    // tao keeps what GTK said at the last event, when a window manager may still
    // have been putting its frame round the window (Openbox: 0, 16 for good).
    // Asked for now, it is right.
    let window = win.gtk_window().ok()?;
    let ((x, y), k) = (window.position(), f64::from(window.scale_factor()));
    Some((f64::from(x) * k, f64::from(y) * k))
}

#[cfg(not(target_os = "linux"))]
pub fn reported(win: &WebviewWindow) -> Option<Pair> {
    let at = win.outer_position().ok()?;
    // tao made these pixels from points with the window's current scale.
    let k = if IN_POINTS { win.scale_factor().unwrap_or(1.0) } else { 1.0 };
    Some((f64::from(at.x) / k, f64::from(at.y) / k))
}

/// The display that shows most of a mascot of `percent` whose window is at
/// `at`, or else the first one, and what a logical pixel is long on it.
pub fn screen_at(app: &AppHandle, at: Pair, percent: u32) -> Option<(Display, f64)> {
    let k = |a: &Area| if IN_POINTS { 1.0 } else { a.scale };
    let shown = |d: &Display| {
        let (a, (w, h)) = (d.whole, size_for(percent));
        let (w, h) = (w * k(&a), h * k(&a));
        let across = (at.0 + w).min(a.x + a.w) - at.0.max(a.x);
        let down = (at.1 + h).min(a.y + a.h) - at.1.max(a.y);
        across.max(0.0) * down.max(0.0)
    };
    let displays = displays(app);
    let best = displays.iter().filter(|d| shown(d) > 0.0).max_by(|a, b| shown(a).total_cmp(&shown(b)));
    let best = best.or(displays.first())?;
    Some((*best, k(&best.whole)))
}

/// Gives the window its place and its size (in the saved unit; `logical`: the
/// size in logical pixels). On the main thread, so both are there at once.
pub fn bounds(win: &WebviewWindow, at: Pair, size: Pair, logical: Pair) {
    #[cfg(target_os = "linux")]
    crate::island::hold_size(win, logical);
    if IN_POINTS {
        let _ = win.set_size(tauri::LogicalSize::new(logical.0, logical.1));
    } else {
        let _ = win.set_size(PhysicalSize::new(size.0 as u32, size.1 as u32));
    }
    let _ = win.set_position(position(at));
}

/// Where the mascot lives: the saved spot when a display still covers it,
/// otherwise the bottom-right corner of the primary display's work area, or,
/// for one that hides behind an edge, the same edge there. The top-left of a
/// window that fits it. A stroll (`stroll`) goes out from there.
pub fn home(app: &AppHandle, s: &Settings) -> Option<Pair> {
    let (size, displays) = (size_for(s.buddy_size), displays(app));
    if let Some(pos) = s.buddy_pos {
        let areas: Vec<Area> = displays.iter().map(|d| d.whole).collect();
        if on_a_display(&areas, pos, size, IN_POINTS) {
            // Behind an edge it stands right at it, whatever the screen's size and its own are by now.
            let at = (f64::from(pos[0]), f64::from(pos[1]));
            return Some(presence::hug(&s.buddy_edge, at, size, IN_POINTS, &displays));
        }
        log::line("desktop mascot: its saved spot is off every display — back to the corner");
    }
    let m = app.primary_monitor().ok().flatten().or_else(|| app.available_monitors().ok()?.into_iter().next())?;
    let scale = m.scale_factor();
    let work = m.work_area();
    let a = area(
        work.position.x as f64,
        work.position.y as f64,
        work.size.width as f64,
        work.size.height as f64,
        scale,
        IN_POINTS,
    );
    // The margin and the mascot are logical sizes: points on macOS, pixels at
    // the display's scale elsewhere.
    let k = if IN_POINTS { 1.0 } else { scale };
    let corner = ((a.x + a.w - (size.0 + MARGIN) * k).round(), (a.y + a.h - (size.1 + MARGIN) * k).round());
    // Drawn behind an edge it doesn't stand at, it would be out of its own window.
    Some(presence::hug(&s.buddy_edge, corner, size, IN_POINTS, &displays))
}

/// Created hidden at launch, next to the settings window and with the same
/// browser arguments (see `create_settings_window` for why), then only shown and
/// hidden.
pub fn build(app: &AppHandle, url: WebviewUrl, browser_args: &str, size: u32) -> Option<WebviewWindow> {
    let (w, h) = size_for(size);
    let builder = WebviewWindowBuilder::new(app, LABEL, url)
        .additional_browser_args(browser_args)
        .title(pick("Nobi mascot", "Nobi maskotu"))
        .inner_size(w, h)
        // Never one the user can resize, on Linux too: without a title bar the
        // window's outer pixels would start a resize there instead of a drag —
        // and under a window manager that frames every window (Openbox), all of
        // it, so the mascot could be neither moved nor poked.
        .resizable(false);
    let built = builder
        .maximizable(false)
        .minimizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible_on_all_workspaces(true)
        .accept_first_mouse(true)
        .focused(false)
        .focusable(false)
        .visible(false)
        .build();
    built.inspect_err(|err| log::line(format!("desktop mascot window failed: {err}"))).ok()
}

/// What makes the new window the mascot's: on the main thread.
pub fn settle(app: &AppHandle, win: &WebviewWindow, s: &Settings) {
    crate::revive::guard(win);
    crate::given::watch(win);
    crate::rescale::watch(win, stand::again);
    crate::island::keep_from_view(win, s);
    crate::island::make_non_activating(win, Floating::Mascot);
    if let Some(at) = home(app, s) {
        stand::put(app, at, s.buddy_size, &s.buddy_edge);
    }

    let handle = app.clone();
    win.on_window_event(move |event| match event {
        tauri::WindowEvent::Moved(_) => {
            stand::moved(&handle);
            crate::hold::moved();
            crate::talk::follow(&handle);
        }
        // Only ever hidden, like the settings window: it is switched off in Settings.
        tauri::WindowEvent::CloseRequested { api, .. } => api.prevent_close(),
        _ => {}
    });
}

/// Back to where it belongs, at once: onto its window, if it has one, or else to where it lives. It may not
/// stroll any more, or it lives somewhere else now.
pub fn go_home(app: &AppHandle) {
    crate::stroll::end();
    let s = crate::current(app);
    if let Some(at) = home(app, &s).filter(|_| !perch::again(app)) {
        stand::put(app, at, s.buddy_size, &s.buddy_edge);
    }
    crate::stroll::was_put(app);
}

/// The displays are others than before, or have another scale: it may stand on none of them now, or in a window of the
/// size it had on the old ones. One that is in a hand stands where that lets go of it (`stand::taken`).
pub fn displays_changed(app: &AppHandle) {
    if !crate::hold::has_it() {
        go_home(app);
    }
}

/// What the island tells the mascot: its mood, a reaction or its colour — a
/// short word, or no colour at all. The island has no right to send events
/// itself, so nothing else reaches any window this way, and the mascot only
/// shows what it hears.
#[tauri::command]
pub fn buddy_tell(app: AppHandle, event: String, payload: serde_json::Value) {
    if !tellable(&event, &payload) {
        return;
    }
    if let ("buddy-mood", Some(mood)) = (event.as_str(), payload.as_str()) {
        presence::mood(&app, mood);
    }
    let _ = tauri::Emitter::emit_to(&app, LABEL, &event, payload);
}

/// One of the mascot's five events, with a payload it can take.
fn tellable(event: &str, payload: &serde_json::Value) -> bool {
    use serde_json::Value;
    match (event, payload) {
        ("buddy-mood" | "buddy-emote" | "buddy-accent" | "buddy-activity" | "buddy-pastime", Value::String(word)) => {
            word.len() <= 64 && !word.chars().any(char::is_control)
        }
        ("buddy-accent" | "buddy-activity" | "buddy-pastime", Value::Null) => true,
        _ => false,
    }
}

pub fn show(app: &AppHandle) {
    let Some(win) = window(app) else { return crate::buddy_window_again(app) };
    crate::stroll::end();
    // The window it sat on or the display it was on may be gone since it was hidden.
    let s = crate::current(app);
    if let Some(at) = home(app, &s).filter(|_| !perch::again(app)) {
        stand::put(app, at, s.buddy_size, &s.buddy_edge);
    }
    // Its panel can never become the key window on macOS, so tao's own show
    // (makeKeyAndOrderFront) just orders it in, after the moves above.
    crate::island::change_flags(&win, |w| {
        let _ = w.show();
        let _ = w.set_always_on_top(true);
    });
    stand::shown(app);
    crate::stroll::was_put(app);
}

/// Linux without a compositing manager, where a window's transparent pixels
/// show black: the mascot's window is cut to what the mascot draws, so it shows
/// the mascot and not a black square, and a click beside it reaches the window
/// below. The page says what that is as it draws (`src/buddy/outline.ts`). With
/// a compositor the window keeps its whole area.
#[cfg(target_os = "linux")]
pub mod cut {
    use std::os::raw::c_ulong;
    use std::sync::{Mutex, PoisonError};

    use tauri::{AppHandle, Emitter};

    /// What the page was last told, once it was.
    static CUTS: Mutex<Option<bool>> = Mutex::new(None);

    /// Whether the window has to be cut: no compositing manager runs. Tells the page when that is news to it
    /// (`anew`: whatever it was told before).
    pub fn check(app: &AppHandle, anew: bool) -> bool {
        let needed = !crate::x11::composited();
        let news = CUTS.lock().unwrap_or_else(PoisonError::into_inner).replace(needed) != Some(needed);
        if news || anew {
            let _ = app.emit_to(super::LABEL, "buddy-cut", needed);
        }
        if news && !needed {
            to(app, None);
        }
        needed
    }

    /// The window shows only `rects` of itself; `None`: all of it.
    pub fn to(app: &AppHandle, rects: Option<&[(i32, i32, u32, u32)]>) {
        /// The mascot's X window, once found: it stays the same as long as Nobi runs.
        static XID: Mutex<Option<c_ulong>> = Mutex::new(None);
        // The title is asked for on the main thread: not while holding the lock.
        let known = *XID.lock().unwrap_or_else(PoisonError::into_inner);
        let Some(xid) = known.or_else(|| crate::x11::own_window(&super::window(app)?.title().ok()?)) else { return };
        if crate::x11::set_shape_rects(xid, rects) && known.is_none() {
            *XID.lock().unwrap_or_else(PoisonError::into_inner) = Some(xid);
            if rects.is_some() {
                crate::log::line("desktop mascot: no compositing manager — its window is cut to the mascot it draws");
            }
        }
    }
}

/// The parts of its window the mascot is drawn in: see `cut`. Nothing to do anywhere else.
#[tauri::command]
pub fn buddy_shape(app: AppHandle, rects: Vec<(i32, i32, u32, u32)>) {
    #[cfg(target_os = "linux")]
    if rects.len() <= 4096 && cut::check(&app, false) {
        cut::to(&app, Some(&rects));
    }
    #[cfg(not(target_os = "linux"))]
    let _ = (app, rects);
}

/// Shown for a mascot that is about to come: empty until the page draws.
pub fn show_empty(app: &AppHandle) {
    #[cfg(target_os = "linux")]
    if cut::check(app, true) {
        cut::to(app, Some(&[]));
    }
    show(app);
}

pub fn hide(app: &AppHandle) {
    crate::stroll::end();
    perch::leaves();
    if let Some(win) = window(app) {
        let _ = win.hide();
    }
}

/// Puts the mascot back in its corner of the primary display.
#[tauri::command]
pub fn buddy_reset_position(app: AppHandle) {
    presence::to_the_corner(&app);
    go_home(&app);
}

/// A click on the mascot: open the island (on the card, if a request waits).
#[tauri::command]
pub fn buddy_open_island(app: AppHandle) {
    crate::open_island(&app);
}

/// The mascot's page is listening: the island sends it its mood and colour.
/// (What the page can use instead of emitting `buddy-ready` itself, so the
/// mascot's window needs no right to emit events at all.)
#[tauri::command]
pub fn buddy_ready(app: AppHandle) {
    use tauri::Emitter;
    let _ = app.emit_to(crate::island::WINDOW_LABEL, "buddy-ready", ());
    presence::ready(&app);
    crate::letter::again(&app);
}

/// A mascot's size slider is being dragged: the mascot shows the size at once,
/// on the desktop or on the island. The settings follow when the slider rests
/// (`apply_settings`).
#[tauri::command]
pub fn try_mascot_size(app: AppHandle, place: String, percent: u32) {
    use tauri::Emitter;
    match place.as_str() {
        "desktop" => stand::resize(&app, percent),
        "island" => {
            let (least, most) = crate::settings::ISLAND_MASCOT_SIZE;
            let _ = app.emit_to(crate::island::WINDOW_LABEL, "mascot-size", percent.clamp(least, most));
        }
        _ => {}
    }
}

/// Ctrl + wheel on the mascot: grows or shrinks it by `step` percent.
#[tauri::command]
pub fn buddy_resize_by(app: AppHandle, step: i32) {
    let mut s = crate::current(&app);
    let (least, most) = crate::settings::BUDDY_SIZE;
    let next = (s.buddy_size as i32 + step.clamp(-50, 50)).clamp(least as i32, most as i32) as u32;
    if next != s.buddy_size {
        s.buddy_size = next;
        crate::store(&app, s);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The island's word to the mascot: its four events with a short word (or
    /// none, for the colour and what it holds); nothing else is passed on.
    #[test]
    fn only_the_mascots_own_events_are_passed_on() {
        use serde_json::json;
        assert!(tellable("buddy-mood", &json!("happy")));
        assert!(tellable("buddy-emote", &json!("wave")));
        assert!(tellable("buddy-accent", &json!("#7c5cff")));
        assert!(tellable("buddy-accent", &json!(null)));
        assert!(tellable("buddy-activity", &json!("read")));
        assert!(tellable("buddy-activity", &json!(null)), "nothing in its hands");
        assert!(tellable("buddy-pastime", &json!("knit 1766500000000 1766501500000 3")));
        assert!(!tellable("buddy-mood", &json!(null)), "a mood is never none");
        assert!(!tellable("settings-changed", &json!("x")), "no other event");
        assert!(!tellable("hook", &json!({ "tool_name": "Bash" })));
        assert!(!tellable("buddy-mood", &json!({ "inputGuard": false })), "a word, not an object");
        assert!(!tellable("buddy-mood", &json!("x".repeat(65))));
        assert!(!tellable("buddy-emote", &json!("wave\n")));
    }

    #[test]
    fn a_saved_spot_counts_when_its_middle_is_on_a_display() {
        // Windows / Linux: physical pixels; a 1x display and a 2x one to its right.
        let areas = [area(0.0, 0.0, 1920.0, 1080.0, 1.0, false), area(1920.0, 0.0, 3840.0, 2160.0, 2.0, false)];
        assert!(on_a_display(&areas, [100, 100], (124.0, 156.0), false));
        assert!(on_a_display(&areas, [5000, 1800], (124.0, 156.0), false));
        assert!(!on_a_display(&areas, [8000, 100], (124.0, 156.0), false));
        assert!(!on_a_display(&areas, [-200, 100], (124.0, 156.0), false));
    }

    #[test]
    fn on_macos_spots_are_points_on_every_display() {
        // A Retina laptop (2x, 1512 × 982 pt) as the main display and a 1x
        // monitor to its right at x = 1512 pt.
        let areas = [area(0.0, 0.0, 3024.0, 1964.0, 2.0, true), area(1512.0, 0.0, 1920.0, 1080.0, 1.0, true)];
        assert_eq!((areas[0].w, areas[0].h), (1512.0, 982.0));
        // A mascot parked on the external monitor, saved in points, is still
        // found there — not on the laptop at half the coordinates.
        assert!(on_a_display(&areas, [2000, 600], (124.0, 156.0), true));
        assert!(on_a_display(&areas, [1000, 300], (124.0, 156.0), true));
        // Beyond every display.
        assert!(!on_a_display(&areas, [5400, 1600], (124.0, 156.0), true));
    }
}
