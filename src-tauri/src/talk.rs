//! The mascot's bubble: a small window beside it with a line to type in, and what comes of it.
//!
//! It opens with a click on the mascot, its shortcut or a word from Settings, and stands beside the
//! mascot: above it where there is room, else below or at its side. Without a mascot on the screen it
//! hangs from the island. It takes the keyboard, which is what it is for, and gives it back as it goes.
//!
//! The page (`src/talk/`) decides how tall it is and when it is done. What it may ask of Rust is in
//! `capabilities/talk.json`; nothing there answers a request.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow, WebviewWindowBuilder};

use crate::buddy::{self, Pair};
use crate::i18n::pick;
use crate::island::Floating;
use crate::later::Later;
use crate::{log, stand};

pub const LABEL: &str = "talk";

/// Its size in logical pixels: as wide as that, and as tall as the page says, within these.
/// The page keeps `MARGIN` free all round, for the shadow and the tail.
const W: f64 = 392.0;
const LEAST: f64 = 72.0;
const MOST: f64 = 460.0;
/// The same while a picture is looked at in it: in the narrow one nobody could tell a button from the next.
const WIDE: f64 = 640.0;
const MOST_WIDE: f64 = 600.0;
pub const MARGIN: f64 = 16.0;
/// It stands where there is room for so much, before it asks for it.
const HOPES: f64 = 320.0;
/// Between the mascot and the bubble's window (which begins with the margin).
const GAP: f64 = -6.0;
/// What a hat adds to the mascot's height, in its own heights.
const HAT: f64 = 0.15;
/// The tail stays so far away from the bubble's corners.
const CORNER: f64 = 34.0;
/// A page that hasn't said by then that it is up never will: the next wish makes it anew. Until it has, there is
/// nothing to see of its window, which would take the mouse and hear nothing of what it is opened for.
const UP_BY: Duration = Duration::from_secs(40);
/// A window that was told to go is gone by then, unless the main thread stands still.
const GONE_BY: Duration = Duration::from_secs(10);
/// Left alone for so long, its window goes, and the memory its page needs with it.
static REST: Later = Later::new("talk-rest", Duration::from_secs(600), rest);
/// It fades as it closes (`--d-fast`), and its page draws the empty window: hidden before that, it would come again with
/// what was last seen in it, until the page had drawn the new.
static FADES: Later = Later::new("talk-fades", Duration::from_millis(170), has_faded);

/// A rectangle: x, y, width, height, in the unit places are saved in (`buddy::IN_POINTS`).
type Rect = (f64, f64, f64, f64);

/// Where the bubble is, seen from the mascot.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Side {
    Above,
    Below,
    Left,
    Right,
}

/// What the page has to know to draw it.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
struct Place {
    side: Side,
    /// Where along its edge the tail comes out, in logical pixels.
    tail: f64,
    /// As tall as it may become there, in logical pixels.
    most: f64,
    /// The window is cut to one block (`cut`): nothing may lie between its parts.
    square: bool,
}

/// Why it opens.
#[derive(Clone, Debug, Default, Serialize)]
pub struct Wish {
    /// "ask": the user wants something, `text` stands in the line; "today": what the day has. "talk": out loud
    /// (live.rs). "dictate": they speak into its line (dictate.rs); "hears": it records for another window's box,
    /// and takes no keyboard. "file": they gave the mascot one, `text` says which (`given`); "look": a picture of their
    /// screen, which waits for the page (`look`). Anything else is for the mascot to say ("timer", "note", …;
    /// `src/talk/says.ts`), with what it is about in `text`.
    pub how: String,
    pub text: String,
    /// Where the user's hand is: at the island and not at the mascot, or the other way round. None: an open
    /// bubble stays where it is.
    #[serde(skip)]
    pub by_island: Option<bool>,
    /// The bubble before this one opened for it and stayed empty (`look_after`).
    #[serde(skip)]
    pub anew: bool,
}

impl Wish {
    /// It came by itself: it must not take the keyboard from whoever is typing.
    fn unasked(&self) -> bool {
        !matches!(self.how.as_str(), "ask" | "today" | "talk" | "dictate" | "file" | "look")
    }
}

enum Page {
    Missing,
    Coming(Option<Wish>),
    Up,
}

static PAGE: Mutex<Page> = Mutex::new(Page::Missing);
/// How often its window has been made: whoever waits for one doesn't take the next for it.
static MADE: AtomicU64 = AtomicU64::new(0);
static OPEN: AtomicBool = AtomicBool::new(false);
/// What is open is only a word beside the mascot (`chat.rs`): a click on that opens the bubble, and doesn't close it.
static THOUGHT: AtomicBool = AtomicBool::new(false);
/// It hangs from the island though there is a mascot (`Wish::by_island`).
static BY_ISLAND: AtomicBool = AtomicBool::new(false);

/// How tall it is (logical pixels), and whether it is the wide one.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Size {
    height: f64,
    wide: bool,
}
const SMALLEST: Size = Size { height: LEAST, wide: false };

/// What it stands beside, on which side, and its size.
static STANDS: Mutex<Option<(Anchor, Side, Size)>> = Mutex::new(None);
/// What the page was told last of where it stands, and the window's rectangle.
static TOLD: Mutex<Option<(Place, Rect)>> = Mutex::new(None);
/// What it must not cover: something on the screen that the answer in it points at (`point.rs`).
static CLEAR: Mutex<Option<Rect>> = Mutex::new(None);

/// How often it has been opened, and which of these times its page has answered (`talk_fit`).
static OPENED: AtomicU64 = AtomicU64::new(0);
static ANSWERED: AtomicU64 = AtomicU64::new(0);
/// Its page answers an opening within some thirty milliseconds. After this it won't any more.
const ANSWERS_BY: Duration = Duration::from_secs(3);

fn page() -> std::sync::MutexGuard<'static, Page> {
    PAGE.lock().unwrap_or_else(PoisonError::into_inner)
}

fn stands() -> std::sync::MutexGuard<'static, Option<(Anchor, Side, Size)>> {
    STANDS.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Whether it is on the screen: the mascot stays where it is meanwhile.
pub fn is_open() -> bool {
    OPEN.load(Ordering::SeqCst)
}

pub fn window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(LABEL)
}

/// Whether it is open, and goes with the mascot wherever that goes.
pub fn goes_along() -> bool {
    is_open() && !BY_ISLAND.load(Ordering::SeqCst)
}

/// Where it is while it is open, with the margin round it.
pub fn shown() -> Option<Rect> {
    let told = TOLD.lock().unwrap_or_else(PoisonError::into_inner);
    told.as_ref().filter(|_| is_open()).map(|(_, rect)| *rect)
}

// ── Where it stands ──────────────────────────────────────────────────────────

/// What it stands beside, the room there is, and what a logical pixel is long there.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Anchor {
    beside: Rect,
    room: Rect,
    k: f64,
    /// The mascot, or the island: that one has nothing at its sides.
    mascot: bool,
}

/// The side with room for a bubble that is still to grow: above, below, then beside it.
fn side(a: &Anchor) -> Side {
    let (x, y, w, h) = a.beside;
    let above = y - a.room.1;
    let below = a.room.1 + a.room.3 - (y + h);
    let hopes = HOPES * a.k;
    if above >= hopes {
        return Side::Above;
    }
    if below >= hopes {
        return Side::Below;
    }
    let (left, right) = (x - a.room.0, a.room.0 + a.room.2 - (x + w));
    if a.mascot && left.max(right) >= W * a.k {
        return if left >= right { Side::Left } else { Side::Right };
    }
    if above >= below {
        Side::Above
    } else {
        Side::Below
    }
}

/// The window's rectangle for a bubble of that `size` on that `side`, and what the page has to know.
fn place(a: &Anchor, side: Side, size: Size) -> (Rect, Place) {
    let (x, y, w, h) = a.beside;
    let (rx, ry, rw, rh) = a.room;
    let gap = GAP * a.k;
    // What there is of it, down and across.
    let (room, across) = match side {
        Side::Above => (y - gap - ry, rw),
        Side::Below => (ry + rh - (y + h + gap), rw),
        Side::Left => (rh, x - gap - rx),
        Side::Right => (rh, rx + rw - (x + w + gap)),
    };
    let wide = if size.wide { across.clamp(W * a.k, WIDE * a.k) } else { W * a.k };
    let most = (room / a.k).clamp(LEAST, if size.wide { MOST_WIDE } else { MOST });
    let tall = size.height.clamp(LEAST, most) * a.k;
    let within = |v: f64, low: f64, high: f64| v.min(high).max(low);
    let (left, top) = match side {
        Side::Above | Side::Below => (
            within(x + w / 2.0 - wide / 2.0, rx, rx + rw - wide),
            if side == Side::Above { y - gap - tall } else { y + h + gap },
        ),
        // Its lower edge at the mascot's feet: it grows upwards.
        Side::Left | Side::Right => {
            (if side == Side::Left { x - gap - wide } else { x + w + gap }, within(y + h - tall, ry, ry + rh - tall))
        }
    };
    let (from, length, middle) = match side {
        Side::Above | Side::Below => (left, wide, x + w / 2.0),
        Side::Left | Side::Right => (top, tall, y + h * 0.42),
    };
    let tail = within((middle - from) / a.k, CORNER, length / a.k - CORNER).round();
    ((left.round(), top.round(), wide.round(), tall.round()), Place { side, tail, most: most.floor(), square: false })
}

/// The same place, but as far to the side as it has to be to cover nothing of `thing`: on the screen still, and with
/// a tail that reaches what it hangs from. Where there is no such place it stays.
fn clear_of(thing: Rect, a: &Anchor, (rect, place): (Rect, Place)) -> (Rect, Place) {
    let (x, y, wide, tall) = rect;
    let (margin, corner) = (MARGIN * a.k, CORNER * a.k);
    let covers = x + margin < thing.0 + thing.2
        && thing.0 < x + wide - margin
        && y + margin < thing.1 + thing.3
        && thing.1 < y + tall - margin;
    if !covers || matches!(place.side, Side::Left | Side::Right) {
        return (rect, place);
    }
    let middle = a.beside.0 + a.beside.2 / 2.0;
    // Of the mascot it is the middle that speaks, of the island any part of its edge.
    let reach = if a.mascot { 0.0 } else { (a.beside.2 / 2.0 - corner).max(0.0) };
    let low = a.room.0.max(middle - reach + corner - wide);
    let high = (a.room.0 + a.room.2 - wide).min(middle + reach - corner);
    let left_of = (thing.0 + margin - wide).floor();
    let right_of = (thing.0 + thing.2 - margin).ceil();
    let near = |to: &f64| (to - x).abs();
    let sides = [left_of, right_of].into_iter().filter(|to| (low..=high).contains(to));
    let Some(left) = sides.min_by(|a, b| near(a).total_cmp(&near(b))) else { return (rect, place) };
    let tail = ((middle - left) / a.k).min(wide / a.k - CORNER).max(CORNER).round();
    ((left, y, wide, tall), Place { tail, ..place })
}

/// The bubble as it is just now, wherever the mascot takes it on a display with that `room`.
#[derive(Clone, Copy, Debug)]
pub struct Hangs {
    size: Size,
    room: Rect,
    k: f64,
}

impl Hangs {
    /// None: it isn't there, or it hangs from the island and goes nowhere with the mascot.
    pub fn now(room: Rect, k: f64) -> Option<Hangs> {
        let (_, _, size) = (*stands()).filter(|_| goes_along())?;
        Some(Hangs { size, room, k })
    }

    /// Where it is, without the margin round it, with the mascot's body at `body`, and as `clear_of` has it.
    pub fn from(&self, body: Rect, thing: Rect) -> Rect {
        let a = Anchor { beside: body, room: self.room, k: self.k, mascot: true };
        let (x, y, w, h) = clear_of(thing, &a, place(&a, side(&a), self.size)).0;
        let margin = MARGIN * self.k;
        (x + margin, y + margin, w - 2.0 * margin, h - 2.0 * margin)
    }

    #[cfg(test)]
    pub fn so_tall(height: f64, room: Rect, k: f64) -> Hangs {
        Hangs { size: Size { height, wide: false }, room, k }
    }
}

/// The mascot on the screen, without the room its window has round it; or else the island, or that one
/// first (`BY_ISLAND`). `carried`: the mascot may be in the user's hand, where only the system knows how far
/// it has come.
fn anchor(app: &AppHandle, carried: bool) -> Option<Anchor> {
    let displays = buddy::displays(app);
    let on = |(x, y): Pair| {
        displays.iter().find(|d| {
            let a = d.whole;
            x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h
        })
    };
    let k = |scale: f64| if buddy::IN_POINTS { 1.0 } else { scale };
    let mascot = if carried { stand::reported(app) } else { stand::mascot() };
    let first = !BY_ISLAND.load(Ordering::SeqCst);
    if let Some((at, size)) = mascot.filter(|_| first && crate::presence::is_out()) {
        let body = body_in(at, size, wears_a_hat(app));
        let display = on((body.0 + body.2 / 2.0, body.1 + body.3 / 2.0)).or(displays.first())?;
        let work = display.work;
        return Some(Anchor {
            beside: body,
            room: (work.x, work.y, work.w, work.h),
            k: k(display.whole.scale),
            mascot: true,
        });
    }
    if let Some(island) = crate::stroll::island(app).map(|island| if first { island } else { folded(app, island) }) {
        let display = on((island.0 + island.2 / 2.0, island.1 + island.3 / 2.0)).or(displays.first())?;
        let work = display.work;
        return Some(Anchor {
            beside: island,
            room: (work.x, work.y, work.w, work.h),
            k: k(display.whole.scale),
            mascot: false,
        });
    }
    // Nothing of Nobi is on the screen: from the middle of its upper edge.
    let display = displays.first()?;
    let work = display.work;
    Some(Anchor {
        beside: (work.x + work.w / 2.0, work.y, 0.0, 0.0),
        room: (work.x, work.y, work.w, work.h),
        k: k(display.whole.scale),
        mascot: false,
    })
}

/// The pill that an open island folds into once a file was dropped on it: the bubble hangs from that. With a
/// request on it the island stays open, and the bubble goes below it.
fn folded(app: &AppHandle, (x, y, w, h): Rect) -> Rect {
    // A pill is 34 high and 192 wide at the least; an open island is 680 wide, and higher than a fifth of that.
    if h < w / 5.0 || !crate::pipe::pending(app).is_empty() {
        return (x, y, w, h);
    }
    let (seat, k) = (app.state::<crate::Shared>().gate.seat(), w / 680.0);
    let (card, pill) = (seat.holds((680.0, h / k)), seat.holds(crate::way::PILL));
    (x + (pill.0 - card.0) * k, y + (pill.1 - card.1) * k, pill.2 * k, pill.3 * k)
}

/// The mascot's body in a window at `at` that fits it: 96 × 96 of 124 × 156, 32 above the bottom.
pub fn body_in(at: Pair, size: Pair, hat: bool) -> Rect {
    let unit = size.0 / 124.0;
    let wide = 96.0 * unit;
    let tall = if hat { wide * (1.0 + HAT) } else { wide };
    let feet = at.1 + size.1 - buddy::GROUND * unit;
    (at.0 + (size.0 - wide) / 2.0, feet - tall, wide, tall)
}

/// Whether there is something on its head. What the season asks for (`src/core/outfit.ts`) may be a hat.
pub fn wears_a_hat(app: &AppHandle) -> bool {
    !matches!(crate::current(app).mascot_outfit.as_str(), "none" | "bow" | "shades" | "flower" | "specs")
}

/// Place and size in one go, where the system has a call for it: a bubble that grows upwards would jump otherwise.
fn set_bounds(win: &WebviewWindow, (x, y, w, h): Rect, k: f64) {
    #[cfg(windows)]
    if let Ok(hwnd) = win.hwnd() {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{SetWindowPos, SWP_NOACTIVATE, SWP_NOZORDER};
        // SAFETY: our own live window, on its own thread.
        let _ = unsafe {
            SetWindowPos(HWND(hwnd.0), None, x as i32, y as i32, w as i32, h as i32, SWP_NOACTIVATE | SWP_NOZORDER)
        };
        let _ = k;
        return;
    }
    #[cfg(target_os = "linux")]
    crate::island::hold_size(win, (w / k, h / k));
    let at = buddy::position((x, y));
    if buddy::IN_POINTS {
        let _ = win.set_size(tauri::LogicalSize::new(w, h));
    } else {
        let _ = win.set_size(tauri::PhysicalSize::new(w as u32, h as u32));
    }
    let _ = win.set_position(at);
    let _ = k;
}

/// Linux without a compositing manager: only the bubble itself is there, no black frame round it.
/// Looked at as it opens, and not at every step of a mascot that is carried.
static CUT: AtomicBool = AtomicBool::new(false);

#[cfg(target_os = "linux")]
fn look_for_a_compositor() {
    CUT.store(!crate::x11::composited(), Ordering::Relaxed);
}

#[cfg(target_os = "linux")]
fn cut(app: &AppHandle, rect: Rect, k: f64) {
    if !CUT.load(Ordering::Relaxed) {
        return;
    }
    let Some(xid) = window(app).and_then(|w| w.title().ok()).and_then(|title| crate::x11::own_window(&title)) else {
        return;
    };
    let margin = (MARGIN * k).round() as i32;
    let inner = |v: f64| (v as i32 - 2 * margin).max(1) as u32;
    crate::x11::set_shape(xid, Some((margin, margin, inner(rect.2), inner(rect.3))));
}

/// X11 has no call to move and size a window at once, and its page draws anew a moment after that. The first time,
/// on a busy computer, that was long enough to see a bubble without its upper half. So then there is nothing to see of
/// the window until all of the bubble has room in it.
#[cfg(target_os = "linux")]
mod first_time {
    use super::*;

    /// The page is new, and nobody has seen its bubble yet.
    static NEW: AtomicBool = AtomicBool::new(false);
    static UNSEEN: AtomicBool = AtomicBool::new(false);
    /// So long its page draws what has room now, and a bubble that never has all of it is shown as it is.
    const DRAWS: Duration = Duration::from_millis(60);
    const SEEN_BY: Duration = Duration::from_millis(700);

    pub fn is_to_come() {
        NEW.store(true, Ordering::SeqCst);
    }

    /// Before the window is shown. On the main thread.
    pub fn begins(win: &WebviewWindow) {
        if NEW.swap(false, Ordering::SeqCst) {
            UNSEEN.store(true, Ordering::SeqCst);
            opacity(win, 0.0);
            is_over(win, SEEN_BY);
        }
    }

    /// The window has another size, or its page says where in it the bubble is.
    pub fn look(win: &WebviewWindow) {
        if !UNSEEN.load(Ordering::SeqCst) {
            return;
        }
        let height =
            win.inner_size().ok().zip(win.scale_factor().ok()).map(|(size, k)| size.to_logical::<f64>(k).height);
        let part = crate::beside::drawn(win).and_then(|parts| parts.first().copied());
        if height.zip(part).is_some_and(|(height, (_, y, _, tall))| has_room(y, tall, height)) {
            is_over(win, DRAWS);
        }
    }

    /// Whether a bubble at `y`, and so `tall`, is all there in a window of that `height`, with the margin round it.
    pub fn has_room(y: f64, tall: f64, height: f64) -> bool {
        y > MARGIN - 1.5 && y + tall < height - MARGIN + 1.5
    }

    fn is_over(win: &WebviewWindow, after: Duration) {
        let win = win.clone();
        gtk::glib::timeout_add_once(after, move || {
            if UNSEEN.swap(false, Ordering::SeqCst) {
                opacity(&win, 1.0);
            }
        });
    }

    /// For the compositor: GTK would only paint it paler, and that a moment later. Without one it says nothing.
    fn opacity(win: &WebviewWindow, to: f64) {
        use gtk::prelude::WidgetExt;
        let Ok(window) = win.gtk_window() else { return };
        window.realize();
        if let Some(window) = window.window() {
            window.set_opacity(to);
        }
    }
}

/// The page has said which part of its window the bubble is.
#[cfg(target_os = "linux")]
pub fn has_come(win: &WebviewWindow) {
    first_time::look(win);
}

// ── Opening and closing ──────────────────────────────────────────────────────

fn build(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let win = WebviewWindowBuilder::new(app, LABEL, crate::page_url(app, "talk.html", None))
        .additional_browser_args(crate::BROWSER_ARGS)
        .title(pick("Nobi listens", "Nobi dinliyor"))
        .inner_size(W, LEAST)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible_on_all_workspaces(true)
        .accept_first_mouse(true)
        // What the user has copied may be read by "Paste" in its "+".
        .enable_clipboard_access()
        .focused(false)
        .visible(false)
        .build()?;
    crate::revive::guard(&win);
    #[cfg(windows)]
    crate::live::keep_no_answer(&win);
    crate::given::watch(&win);
    crate::rescale::watch(&win, again);
    crate::island::keep_from_view(&win, &crate::current(app));
    let handle = app.clone();
    win.on_window_event(move |event| match event {
        tauri::WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            close(&handle);
        }
        #[cfg(target_os = "linux")]
        tauri::WindowEvent::Resized(_) => {
            if let Some(win) = window(&handle) {
                first_time::look(&win);
            }
        }
        _ => {}
    });
    let made = win.clone();
    crate::busy::on_main(&win, "talk::build", move || crate::island::make_non_activating(&made, Floating::Talk))?;
    Ok(win)
}

/// Opens it for `wish`. The window is made the first time somebody wants it.
pub fn open(app: &AppHandle, wish: Wish) {
    if !ready(app, Some(&wish)) {
        return;
    }
    let handle = app.clone();
    let _ = crate::busy::on_main(app, "talk::open", move || show(&handle, &wish));
}

/// Whether its page is up. If not, it will be soon, and opens then for `wish`, if there is one.
fn ready(app: &AppHandle, wish: Option<&Wish>) -> bool {
    REST.poke(app);
    match &mut *page() {
        Page::Up => return true,
        Page::Coming(waits) => {
            if wish.is_some() {
                *waits = wish.cloned();
            }
            return false;
        }
        page => *page = Page::Coming(wish.cloned()),
    }
    let this = MADE.fetch_add(1, Ordering::SeqCst) + 1;
    let app = app.clone();
    std::thread::spawn(move || {
        if let Err(err) = in_its_place(|| window(&app).is_some(), GONE_BY, || build(&app)) {
            log::line(format!("the mascot's bubble can't be opened: {err}"));
            *page() = Page::Missing;
            return;
        }
        std::thread::sleep(UP_BY);
        let mut page = page();
        if matches!(*page, Page::Coming(_)) && MADE.load(Ordering::SeqCst) == this {
            log::line("the mascot's bubble: its page doesn't come up");
            *page = Page::Missing;
            if let Some(win) = window(&app) {
                let _ = win.destroy();
            }
        }
    });
    false
}

/// Makes another window in the place of one that was told to go. That one keeps its name until the main thread has
/// seen to it, and nothing can be made under the same name before. One that is still there after `by` is no reason
/// to wait for good: `make` says what is wrong then.
fn in_its_place<T>(is_there: impl Fn() -> bool, by: Duration, make: impl FnOnce() -> T) -> T {
    let asked = Instant::now();
    while is_there() && asked.elapsed() < by {
        std::thread::sleep(Duration::from_millis(10));
    }
    make()
}

/// It has not been used for a while: the next one makes it anew.
fn rest(app: &AppHandle) {
    if is_open() {
        return REST.poke(app);
    }
    let mut page = page();
    if matches!(*page, Page::Up) {
        *page = Page::Missing;
        if let Some(win) = window(app) {
            let _ = win.destroy();
        }
    }
}

/// Its page answers no more, and may still have the microphone: away with it. The next wish makes it anew.
pub fn renew(app: &AppHandle) {
    close(app);
    rest(app);
}

/// The mascot has something to say by itself, or it is talked with (`Wish::how`).
pub fn say(app: &AppHandle, how: &str, about: &str) {
    open(app, Wish { how: how.into(), text: about.into(), ..Wish::default() });
}

/// A click on the mascot, or the shortcut: open, or done with it.
pub fn toggle(app: &AppHandle) {
    if is_open() && !THOUGHT.load(Ordering::SeqCst) {
        close(app);
    } else {
        open(app, Wish { how: "ask".into(), ..Wish::default() });
    }
}

/// Tells the mascot how its talk stands: "open", "thinks" or "" (over).
pub fn mascot(app: &AppHandle, how: &str) {
    let _ = app.emit_to(buddy::LABEL, "buddy-talks", how);
}

fn is_up(app: &AppHandle) {
    let waited = {
        let mut page = page();
        if !matches!(*page, Page::Coming(_)) {
            drop(page);
            // It has been loaded anew, and what it showed is gone.
            return close(app);
        }
        std::mem::replace(&mut *page, Page::Up)
    };
    #[cfg(target_os = "linux")]
    first_time::is_to_come();
    if let Page::Coming(Some(wish)) = waited {
        let handle = app.clone();
        let _ = crate::busy::on_main(app, "talk::is_up", move || show(&handle, &wish));
    }
}

/// On the main thread.
fn show(app: &AppHandle, wish: &Wish) {
    if let Some(by_island) = wish.by_island.or((!is_open()).then_some(false)) {
        BY_ISLAND.store(by_island, Ordering::SeqCst);
    }
    let (Some(win), Some(anchor)) = (window(app), anchor(app, false)) else { return };
    crate::revive::wanted(app, LABEL);
    crate::stroll::end();
    let was_open = OPEN.swap(true, Ordering::SeqCst);
    THOUGHT.store(wish.how == "thought", Ordering::SeqCst);
    look_after(app, OPENED.fetch_add(1, Ordering::SeqCst) + 1, wish);
    let side = side(&anchor);
    let size = stands().filter(|_| was_open).map_or(SMALLEST, |(_, _, size)| size);
    *stands() = Some((anchor, side, size));
    if !was_open {
        // Whatever the window manager made of it while it was away.
        TOLD.lock().unwrap_or_else(PoisonError::into_inner).take();
        #[cfg(target_os = "linux")]
        {
            look_for_a_compositor();
            first_time::begins(&win);
        }
    }
    put(app, &win, &anchor, side, size);
    let _ = app.emit_to(LABEL, "talk-open", wish);
    // In a call, in quiet hours or in front of a film it talks without a sound.
    let _ = app.emit_to(buddy::LABEL, "buddy-mum", crate::quiet::reason_at_once(&crate::current(app)).is_some());
    mascot(app, "open");
    if !wish.unasked() {
        crate::island::take_keys(&win);
    } else if !was_open {
        crate::island::show_bubble(&win);
    }
    // A request on the island is not covered by it.
    if let Some(island) = crate::island::window(app).filter(|_| app.state::<crate::pipe::Pending>().is_waiting()) {
        crate::island::to_the_front(&island);
    }
}

/// A bubble that opens and stays empty is no use to anybody: it goes, and a new one comes in its place, once.
fn look_after(app: &AppHandle, this: u64, wish: &Wish) {
    let (app, mut wish) = (app.clone(), wish.clone());
    let looks = move || {
        std::thread::sleep(ANSWERS_BY);
        // While the main thread stands still nobody can answer (`busy::watch`): first it has its turn.
        if !crate::busy::has_its_turn(&app) {
            return;
        }
        std::thread::sleep(ANSWERS_BY / 3);
        let empty = is_open() && OPENED.load(Ordering::SeqCst) == this && ANSWERED.load(Ordering::SeqCst) < this;
        if !empty {
            return;
        }
        let next = if wish.anew { "it closes" } else { "a new one opens" };
        log::line(format!("the mascot's bubble opened for \"{}\" and stays empty; {next}", wish.how));
        renew(&app);
        if !std::mem::replace(&mut wish.anew, true) {
            open(&app, wish);
        }
    };
    if let Err(err) = std::thread::Builder::new().name("nobi-bubble".into()).spawn(looks) {
        log::line(format!("nobody looks after the mascot's bubble: {err}"));
    }
}

/// Away with it, and the keyboard back to where it was.
pub fn close(app: &AppHandle) {
    if !OPEN.swap(false, Ordering::SeqCst) {
        return;
    }
    crate::live::end(app, "closed");
    crate::point::is_done(app);
    REST.poke(app);
    let handle = app.clone();
    let _ = crate::busy::on_main(app, "talk::close", move || {
        let _ = handle.emit_to(LABEL, "talk-closed", ());
        if let Some(win) = window(&handle) {
            // On a Mac the keyboard is back where it was once the window is gone, and not before.
            if crate::island::return_keys(&win) && cfg!(target_os = "macos") {
                crate::island::hide_bubble(&win);
            }
        }
        FADES.poke(&handle);
        mascot(&handle, "");
    });
}

/// Unless it has been opened again meanwhile.
fn has_faded(app: &AppHandle) {
    let handle = app.clone();
    let _ = crate::busy::on_main(app, "talk::has_faded", move || {
        if let Some(win) = window(&handle).filter(|_| !is_open()) {
            crate::island::hide_bubble(&win);
        }
    });
}

/// The mascot was taken somewhere else, or has grown: the bubble goes along. On the main thread.
pub fn follow(app: &AppHandle) {
    if is_open() && !BY_ISLAND.load(Ordering::SeqCst) {
        goes_to(app, anchor(app, true));
    }
}

/// Its display has another scale: put there anew, and as large as that wants it (`rescale.rs`).
fn again(app: &AppHandle) {
    let handle = app.clone();
    let _ = crate::busy::on_main(app, "talk::again", move || {
        if is_open() {
            TOLD.lock().unwrap_or_else(PoisonError::into_inner).take();
            goes_to(&handle, anchor(&handle, !BY_ISLAND.load(Ordering::SeqCst)));
        }
    });
}

/// The island was taken somewhere else, or is in a hand: a bubble that hangs from it goes along. On the main thread.
pub fn follow_island(app: &AppHandle) {
    if is_open() {
        goes_to(app, anchor(app, false).filter(|anchor| !anchor.mascot));
    }
}

fn goes_to(app: &AppHandle, anchor: Option<Anchor>) {
    let (Some(win), Some(anchor)) = (window(app), anchor) else { return };
    let side = side(&anchor);
    let size = stands().map_or(SMALLEST, |(_, _, size)| size);
    *stands() = Some((anchor, side, size));
    put(app, &win, &anchor, side, size);
}

/// It covers `thing` no longer, as long as it is open. None: whatever it covers is fine again.
pub fn keep_clear(app: &AppHandle, thing: Option<Rect>) {
    *CLEAR.lock().unwrap_or_else(PoisonError::into_inner) = thing;
    if thing.is_none() || !is_open() {
        return;
    }
    let handle = app.clone();
    let _ = crate::busy::on_main(app, "talk::keep_clear", move || {
        let Some((anchor, side, size)) = *stands() else { return };
        if let Some(win) = window(&handle).filter(|_| is_open()) {
            put(&handle, &win, &anchor, side, size);
        }
    });
}

/// Puts the window there, and tells the page what is new to it.
fn put(app: &AppHandle, win: &WebviewWindow, anchor: &Anchor, side: Side, size: Size) {
    let clear = *CLEAR.lock().unwrap_or_else(PoisonError::into_inner);
    let there = place(anchor, side, size);
    let (rect, place) = clear.map_or(there, |thing| clear_of(thing, anchor, there));
    let place = Place { square: CUT.load(Ordering::Relaxed), ..place };
    let told = TOLD.lock().unwrap_or_else(PoisonError::into_inner).replace((place, rect));
    match told {
        Some((_, was)) if (was.2, was.3) == (rect.2, rect.3) => {
            let _ = win.set_position(buddy::position((rect.0, rect.1)));
        }
        _ => {
            set_bounds(win, rect, anchor.k);
            #[cfg(target_os = "linux")]
            cut(app, rect, anchor.k);
        }
    }
    if told.is_none_or(|(was, _)| was != place) {
        let _ = app.emit_to(LABEL, "talk-place", place);
    }
}

// ── What the page and the mascot ask for ─────────────────────────────────────

/// The page has drawn itself, and hears what it is told.
#[tauri::command(async)]
pub fn talk_ready(app: AppHandle) {
    // Loaded anew, it knows nothing of a talk that the page before it held.
    crate::live::end(&app, "gone");
    is_up(&app);
}

/// The mouse is on the mascot: a click may follow, and the bubble should be there with it.
#[tauri::command(async)]
pub fn talk_soon(app: AppHandle) {
    ready(&app, None);
}

/// How tall the page is now, in logical pixels, its margins included, and whether it wants to be `wide`.
#[tauri::command]
pub fn talk_fit(app: AppHandle, height: f64, wide: bool) {
    if !height.is_finite() || !is_open() {
        return;
    }
    ANSWERED.store(OPENED.load(Ordering::SeqCst), Ordering::SeqCst);
    let Some((anchor, side, _)) = *stands() else { return };
    let size = Size { height, wide };
    *stands() = Some((anchor, side, size));
    if let Some(win) = window(&app) {
        put(&app, &win, &anchor, side, size);
    }
}

#[tauri::command]
pub fn talk_close(app: AppHandle) {
    close(&app);
}

/// The user wants to answer what the mascot said: now the bubble needs the keyboard.
#[tauri::command]
pub fn talk_type(app: AppHandle) {
    if let Some(win) = window(&app).filter(|_| is_open()) {
        crate::island::take_keys(&win);
    }
}

/// A click on the mascot.
#[tauri::command]
pub fn talk_toggle(app: AppHandle) {
    toggle(&app);
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Rect = (0.0, 0.0, 1920.0, 1040.0);

    /// Asked for at once, there was none: the name of the empty one it was to replace was still taken.
    #[test]
    fn another_bubble_is_made_once_the_one_before_it_has_gone() {
        let taken = AtomicBool::new(true);
        let make = || if taken.load(Ordering::SeqCst) { Err("already exists") } else { Ok(()) };
        std::thread::scope(|all| {
            all.spawn(|| {
                std::thread::sleep(Duration::from_millis(60));
                taken.store(false, Ordering::SeqCst);
            });
            assert_eq!(in_its_place(|| taken.load(Ordering::SeqCst), GONE_BY, make), Ok(()));
        });
        // One that never goes keeps nobody waiting for good.
        taken.store(true, Ordering::SeqCst);
        assert_eq!(in_its_place(|| true, Duration::from_millis(30), make), Err("already exists"));
    }

    fn tall(height: f64) -> Size {
        Size { height, wide: false }
    }

    fn mascot(x: f64, y: f64) -> Anchor {
        Anchor { beside: body_in((x, y), (124.0, 156.0), false), room: SCREEN, k: 1.0, mascot: true }
    }

    #[test]
    #[cfg(target_os = "linux")]
    fn on_x11_it_is_seen_once_all_of_it_has_room() {
        use first_time::has_room;
        // A bubble of 188, in a window that begins with 72 and becomes 220: above the mascot it stands at the lower end.
        assert!(!has_room(-132.0, 188.0, LEAST));
        assert!(!has_room(-132.0, 188.0, 220.0), "the page hasn't heard yet of its new size");
        assert!(has_room(MARGIN, 188.0, 220.0));
        // Below it, at the upper end.
        assert!(!has_room(MARGIN, 188.0, LEAST));
        assert!(has_room(MARGIN, 187.6, 220.0));
    }

    #[test]
    fn it_stands_above_the_mascot_and_its_tail_points_at_it() {
        let a = mascot(1700.0, 860.0);
        assert_eq!(a.beside, (1714.0, 888.0, 96.0, 96.0));
        assert_eq!(side(&a), Side::Above);
        let (rect, told) = place(&a, Side::Above, tall(100.0));
        // Pushed back onto the screen; the tail stays over the mascot.
        assert_eq!(rect, (1528.0, 794.0, 392.0, 100.0));
        assert_eq!((told.side, told.tail, told.most), (Side::Above, 234.0, MOST));
        // It grows upwards: its lower edge stays.
        let (grown, _) = place(&a, Side::Above, tall(400.0));
        assert_eq!(grown.1 + grown.3, rect.1 + rect.3);
        let (corner, told) = place(&mascot(1810.0, 860.0), Side::Above, tall(100.0));
        assert_eq!((corner.0 + corner.2, told.tail), (1920.0, 344.0));
        let (_, told) = place(&mascot(1880.0, 860.0), Side::Above, tall(100.0));
        assert_eq!(told.tail, W - CORNER, "never out of the corner");
        let hat = Anchor { beside: body_in((1700.0, 860.0), (124.0, 156.0), true), ..a };
        assert_eq!(place(&hat, Side::Above, tall(100.0)).0 .1, 794.0 - (96.0_f64 * HAT).round(), "higher over a hat");
    }

    #[test]
    fn at_the_top_it_hangs_below_and_on_a_low_screen_it_stands_beside() {
        assert_eq!(side(&mascot(900.0, 0.0)), Side::Below);
        let (rect, _) = place(&mascot(900.0, 0.0), Side::Below, tall(100.0));
        assert_eq!(rect.1, 118.0);
        let low = |x: f64| Anchor { room: (0.0, 0.0, 1280.0, 480.0), ..mascot(x, 200.0) };
        assert_eq!((side(&low(1100.0)), side(&low(60.0))), (Side::Left, Side::Right));
        let (rect, told) = place(&low(1100.0), Side::Left, tall(300.0));
        assert_eq!((rect.0 + rect.2, rect.1 + rect.3), (1120.0, 324.0));
        assert!(told.tail >= CORNER && told.tail <= 300.0 - CORNER);
        // No room anywhere: where there is more of it, and never taller than that.
        let tiny = Anchor { room: (0.0, 0.0, 300.0, 400.0), ..mascot(80.0, 150.0) };
        assert_eq!(side(&tiny), Side::Above);
        let (rect, told) = place(&tiny, Side::Above, tall(400.0));
        assert!(rect.1 >= 0.0 && told.most < 200.0, "{rect:?} {told:?}");
    }

    #[test]
    fn it_hangs_from_the_island_where_there_is_no_mascot() {
        let pill = Anchor { beside: (864.0, 0.0, 192.0, 34.0), room: SCREEN, k: 1.0, mascot: false };
        assert_eq!(side(&pill), Side::Below);
        let (rect, told) = place(&pill, Side::Below, tall(100.0));
        assert_eq!((rect.0, rect.1, told.tail), (764.0, 28.0, 196.0));
        let foot = Anchor { beside: (864.0, 1006.0, 192.0, 34.0), ..pill };
        assert_eq!(side(&foot), Side::Above);
    }

    #[test]
    fn it_grows_wider_for_a_picture_as_far_as_there_is_room() {
        let wide = |height: f64| Size { height, wide: true };
        let (rect, told) = place(&mascot(900.0, 860.0), Side::Above, wide(1000.0));
        assert_eq!(
            (rect.0, rect.2, rect.3),
            (642.0, WIDE, MOST_WIDE),
            "over the middle of the mascot, and taller, too"
        );
        assert_eq!((told.tail, told.most), (WIDE / 2.0, MOST_WIDE));
        let (corner, told) = place(&mascot(1700.0, 860.0), Side::Above, wide(500.0));
        assert_eq!((corner.0 + corner.2, told.tail), (1920.0, 482.0));
        // Beside the mascot no further than to the edge of the screen.
        let low = |x: f64| Anchor { room: (0.0, 0.0, 1280.0, 480.0), ..mascot(x, 200.0) };
        let (left, _) = place(&low(540.0), Side::Left, wide(300.0));
        assert_eq!((left.0, left.0 + left.2), (0.0, 560.0));
    }

    /// The bubble itself, in the middle of its window.
    fn seen(rect: Rect, k: f64) -> Rect {
        let m = MARGIN * k;
        (rect.0 + m, rect.1 + m, rect.2 - 2.0 * m, rect.3 - 2.0 * m)
    }

    fn covers(a: Rect, b: Rect) -> bool {
        a.0 < b.0 + b.2 && b.0 < a.0 + a.2 && a.1 < b.1 + b.3 && b.1 < a.1 + a.3
    }

    #[test]
    fn what_the_answer_points_at_it_doesnt_cover_and_its_tail_stays_at_the_mascot() {
        for k in [1.0, 1.25, 2.0] {
            let long = |v: f64| v * k;
            let a = Anchor {
                beside: (long(912.0), long(500.0), long(96.0), long(96.0)),
                room: (0.0, 0.0, long(1920.0), long(1040.0)),
                k,
                mascot: true,
            };
            let there = place(&a, Side::Above, tall(300.0));
            for x in [780.0, 840.0, 880.0, 1010.0, 1080.0] {
                let thing = (long(x), long(400.0), long(60.0), long(40.0));
                assert!(covers(seen(there.0, k), thing));
                let (rect, told) = clear_of(thing, &a, there);
                let to_the_side = (rect.1, rect.2, rect.3) == (there.0 .1, there.0 .2, there.0 .3);
                assert!(!covers(seen(rect, k), thing) && to_the_side, "{x} at {k}: {rect:?}");
                let tail = rect.0 + told.tail * k;
                assert!((tail - long(960.0)).abs() <= k, "{x} at {k}: the tail is at {tail}");
                assert!((CORNER..=W - CORNER).contains(&told.tail));
            }
            // Beside it there is nothing in the way, and in front of something so wide there is no better place.
            for thing in [(300.0, 400.0, 60.0, 40.0), (960.0, 620.0, 60.0, 40.0), (500.0, 400.0, 900.0, 40.0)] {
                let thing = (long(thing.0), long(thing.1), long(thing.2), long(thing.3));
                assert_eq!(clear_of(thing, &a, there), there);
            }
        }
    }

    #[test]
    fn from_the_island_it_may_hang_anywhere_along_its_edge() {
        let pill = Anchor { beside: (864.0, 0.0, 192.0, 34.0), room: SCREEN, k: 1.0, mascot: false };
        let there = place(&pill, Side::Below, tall(260.0));
        let button = (930.0, 120.0, 90.0, 32.0);
        let (rect, told) = clear_of(button, &pill, there);
        assert!(!covers(seen(rect, 1.0), button));
        let tail = rect.0 + told.tail;
        assert!((864.0..=1056.0).contains(&tail), "the tail comes out of the island: {tail}");
    }

    #[test]
    fn everything_is_twice_as_far_on_a_display_of_twice_the_scale() {
        let a = Anchor {
            beside: body_in((3400.0, 1720.0), (248.0, 312.0), false),
            room: (0.0, 0.0, 3840.0, 2080.0),
            k: 2.0,
            mascot: true,
        };
        let (rect, told) = place(&a, side(&a), tall(100.0));
        assert_eq!((rect.2, rect.3, told.tail), (784.0, 200.0, 234.0));
    }
}
