//! A hand has the mascot. The system moves the window with the pointer, takes the pointer for that and
//! tells nobody when the button comes up. So for as long as it is carried somebody looks at the button and
//! at the pointer, 100 times a second, and knows when it was let go of, and how fast it went. Nothing is
//! looked at before or after, and nothing is kept.
//!
//! In two places Nobi moves the window itself (`Along`), and the page goes on hearing of the mouse, as nobody
//! has taken that away:
//!   * On Windows. The system does it only where "Show window contents while dragging" is on; without that, as
//!     "Adjust for best performance" leaves it, an outline goes with the pointer, and the mascot follows once the
//!     button is up. Nor does it always say how the button stands: not while a program with more rights than
//!     Nobi's is in front (`GetAsyncKeyState`). There the page tells (`buddy_let_go`).
//!   * In a Wayland session. XWayland knows the pointer only while that is over a window of X11, or pressed there;
//!     once the desktop itself carried the window, nobody would say when that is over.
//!
//! With a finger or a pen the system does it everywhere. Where nobody says when they let go, the page takes it for
//! that once its window has not moved for a while, and it can't be thrown.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, WebviewWindow};

use crate::buddy::{self, Area, Pair, LABEL};
use crate::settings::Settings;
use crate::{busy, fling, perch, presence, stand, stoop, stroll};

/// The left button and the pointer. Thrown it stands still until somebody has seen that it is in no hand any more.
const LOOK: Duration = Duration::from_millis(10);
/// Its speed is that of the last moment: a hand that has stopped lets go of it still.
pub(crate) const LATELY: Duration = Duration::from_millis(90);
/// Looks further apart than this may have missed what it did in between.
const GAP: Duration = Duration::from_millis(40);
/// Faster than this, in logical pixels a second, it is thrown.
const THROWN: f64 = 600.0;
/// The page hears that the button is up this long after the system knows it, at most.
const SAID_BY: Duration = Duration::from_millis(200);
/// The window manager puts its hands off the window a moment after the user.
const SETTLES: Duration = Duration::from_millis(15);
/// Nobody carries it for longer; whoever looks doesn't stay for ever.
const LONGEST: Duration = Duration::from_secs(600);

#[cfg(target_os = "linux")]
mod system {
    use std::cell::Cell;

    use crate::buddy::Pair;
    use crate::x11::Conn;

    pub fn is_wayland() -> bool {
        std::env::var_os("WAYLAND_DISPLAY").is_some()
    }

    /// The second says whether this one is told of presses already.
    pub struct Asks(Conn, Cell<bool>);

    impl Asks {
        /// `ours`: Nobi carries it.
        pub fn new(ours: bool) -> Option<Asks> {
            Conn::open().filter(|_| ours || !is_wayland()).map(|conn| Asks(conn, Cell::new(false)))
        }

        /// Whether a mouse button went down since this was asked last, however briefly. The first time nobody knows.
        pub fn clicks(&self) -> bool {
            if self.1.get() {
                return self.0.presses();
            }
            self.1.set(self.0.hears_presses());
            false
        }

        pub fn hand(&self) -> Option<(Pair, bool)> {
            self.0.hand()
        }

        /// The key that switches the island's magnet off (`pull.rs`).
        pub fn frees(&self) -> bool {
            self.0.control()
        }
    }
}

#[cfg(windows)]
mod system {
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, VK_CONTROL, VK_LBUTTON, VK_MBUTTON, VK_RBUTTON,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, GetSystemMetrics, SM_SWAPBUTTON};

    use crate::buddy::Pair;

    pub struct Asks;

    impl Asks {
        pub fn new(_ours: bool) -> Option<Asks> {
            Some(Asks)
        }

        /// Whether a mouse button went down since this was asked last, however briefly. The system says it to the
        /// first who asks, whichever program that is: a no isn't sure.
        pub fn clicks(&self) -> bool {
            [VK_LBUTTON, VK_RBUTTON, VK_MBUTTON]
                .into_iter()
                // SAFETY: a question about one button.
                .fold(false, |any, button| any | (unsafe { GetAsyncKeyState(i32::from(button.0)) } & 1 != 0))
        }

        pub fn hand(&self) -> Option<(Pair, bool)> {
            let mut at = POINT::default();
            // SAFETY: plain questions; the answer is written to the point above.
            unsafe {
                GetCursorPos(&mut at).ok()?;
                // It is the button on the mouse that is asked about, whichever of them the user has made the left one.
                let button = if GetSystemMetrics(SM_SWAPBUTTON) != 0 { VK_RBUTTON } else { VK_LBUTTON };
                Some(((f64::from(at.x), f64::from(at.y)), GetAsyncKeyState(i32::from(button.0)) < 0))
            }
        }

        /// The key that switches the island's magnet off (`pull.rs`).
        pub fn frees(&self) -> bool {
            // SAFETY: a question about one key.
            unsafe { GetAsyncKeyState(i32::from(VK_CONTROL.0)) < 0 }
        }
    }
}

#[cfg(target_os = "macos")]
mod system {
    use std::cell::Cell;
    use std::ffi::c_void;

    use objc2_foundation::NSPoint;

    use crate::buddy::Pair;

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventSourceButtonState(state: i32, button: u32) -> bool;
        fn CGEventSourceFlagsState(state: i32) -> u64;
        fn CGEventSourceCounterForEventType(state: i32, event: u32) -> u32;
        fn CGEventCreate(source: *const c_void) -> *const c_void;
        fn CGEventGetLocation(event: *const c_void) -> NSPoint;
    }
    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFRelease(value: *const c_void);
    }

    /// kCGEventSourceStateCombinedSessionState and kCGMouseButtonLeft.
    pub fn is_down() -> bool {
        // SAFETY: a question without pointers.
        unsafe { CGEventSourceButtonState(0, 0) }
    }

    /// How many presses there had been when it was asked last.
    pub struct Asks(Cell<Option<u32>>);

    impl Asks {
        pub fn new(_ours: bool) -> Option<Asks> {
            Some(Asks(Cell::new(None)))
        }

        /// Whether a mouse button went down since this was asked last, however briefly. The first time nobody knows.
        pub fn clicks(&self) -> bool {
            /// kCGEventLeftMouseDown, kCGEventRightMouseDown and kCGEventOtherMouseDown.
            const DOWN: [u32; 3] = [1, 3, 25];
            // SAFETY: questions without pointers.
            let count = |event| unsafe { CGEventSourceCounterForEventType(0, event) };
            let all = DOWN.into_iter().map(count).fold(0, u32::wrapping_add);
            self.0.replace(Some(all)).is_some_and(|before| before != all)
        }

        pub fn hand(&self) -> Option<(Pair, bool)> {
            // SAFETY: an empty event knows where the pointer is, in points from the top-left; it is let go of here.
            unsafe {
                let event = CGEventCreate(std::ptr::null());
                if event.is_null() {
                    return None;
                }
                let at = CGEventGetLocation(event);
                CFRelease(event);
                Some(((at.x, at.y), is_down()))
            }
        }

        /// The key that switches the island's magnet off (`pull.rs`): the Command key.
        pub fn frees(&self) -> bool {
            /// kCGEventFlagMaskCommand.
            const COMMAND: u64 = 0x0010_0000;
            // SAFETY: a question without pointers.
            unsafe { CGEventSourceFlagsState(0) & COMMAND != 0 }
        }
    }
}

#[cfg(target_os = "macos")]
pub use system::is_down;
/// Whoever wants to know where the hand is, too. None where nobody says (a Wayland session).
pub use system::Asks as Hand;

/// How fast it went at the end, a second, by where the pointer was when.
pub(crate) fn speed(trail: &[(Instant, Pair)]) -> Pair {
    let Some(&(end, last)) = trail.last() else { return (0.0, 0.0) };
    let Some(&(from, first)) = trail.iter().find(|(at, _)| end.duration_since(*at) <= LATELY) else {
        return (0.0, 0.0);
    };
    let took = end.duration_since(from).as_secs_f64();
    // One look says nothing of a speed.
    if took < 0.02 {
        return (0.0, 0.0);
    }
    ((last.0 - first.0) / took, (last.1 - first.1) / took)
}

/// Whether these looks say that: they cover the last moment, and without a gap. A throw may be over before the first
/// of them, and a slow computer keeps whoever looks from it. Then the page knows better, which has heard of the
/// pointer since the press.
pub(crate) fn covers(trail: &[(Instant, Pair)]) -> bool {
    let Some(&(end, _)) = trail.last() else { return false };
    let Some(from) = trail.iter().rposition(|(at, _)| end.duration_since(*at) >= LATELY) else { return false };
    trail[from..].windows(2).all(|two| two[1].0.duration_since(two[0].0) <= GAP)
}

/// What the page has to say of the end, which may still be on its way.
pub(crate) fn said<T>(says: impl Fn() -> Option<T>) -> Option<T> {
    let start = Instant::now();
    loop {
        let word = says();
        if word.is_some() || start.elapsed() >= SAID_BY {
            return word;
        }
        std::thread::sleep(LOOK);
    }
}

/// The page has seen the button come up, and how fast the pointer went then, in logical pixels a second.
static LET_GO: Mutex<Option<Pair>> = Mutex::new(None);

fn let_go_at() -> Option<Pair> {
    *LET_GO.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The mascot's page: the button that carried it is up, as it has just heard.
#[tauri::command]
pub fn buddy_let_go(speed: Pair) {
    *LET_GO.lock().unwrap_or_else(PoisonError::into_inner) = Some(speed).filter(|v| v.0.is_finite() && v.1.is_finite());
}

/// Whether a hand still has it. `down`: what the system says of the button; `seen`: it has said once that it is down;
/// `page`: whether the page has seen it come up, where that tells.
pub(crate) fn holds(down: bool, seen: bool, page: Option<bool>) -> bool {
    down || (!seen && page == Some(false))
}

/// Looks until the button is up: how fast it went then, and where that was. None where the system stops saying.
/// `page_tells`: the page hears of the button as well, and of all that went before the first look. A quick throw is
/// over by then. `sees` hears of every look: whether the hand rests over something (`stoop.rs`).
fn carried(asks: &system::Asks, page_tells: bool, mut sees: impl FnMut(Pair, bool)) -> Option<(Pair, Pair)> {
    let start = Instant::now();
    let (mut trail, mut seen): (Vec<(Instant, Pair)>, bool) = (Vec::new(), false);
    loop {
        let (at, down) = asks.hand()?;
        let now = Instant::now();
        trail.retain(|(at, _)| now.duration_since(*at) < 2 * LATELY);
        trail.push((now, at));
        seen |= down;
        sees(at, down);
        // X always says how the button stands.
        let page = (page_tells && cfg!(windows)).then(|| let_go_at().is_some());
        if !holds(down, seen, page) || now.duration_since(start) > LONGEST {
            let told = (page_tells && !(seen && covers(&trail)))
                .then(|| said(let_go_at))
                .flatten()
                .map(|v| (v.0 * stand::scale(), v.1 * stand::scale()));
            return Some((told.unwrap_or_else(|| speed(&trail)), at));
        }
        std::thread::sleep(LOOK);
    }
}

/// `buddy_motion`: still while the system asks for less movement, or moving all the same.
pub const MOTION: [&str; 2] = ["auto", "on"];

/// The system asks for less movement, as one of the pages said last (`src/core/motion.ts`): when the mascot was
/// picked up, sent somewhere, or asked for its menu.
static LESS: AtomicBool = AtomicBool::new(false);

pub fn asks_for_less(less: bool) {
    LESS.store(less, Ordering::Relaxed);
}

pub fn less() -> bool {
    LESS.load(Ordering::Relaxed)
}

/// Whether it keeps still while the system asks for `less` movement: `keepsStill` in `src/core/lively.ts`.
pub fn keeps_still(s: &Settings, less: bool) -> bool {
    less && s.buddy_motion != "on"
}

/// Then it is at once where it would fly, ride or fall to.
pub fn is_still(app: &AppHandle) -> bool {
    keeps_still(&crate::current(app), less())
}

/// Whether Nobi moves the window itself while a mouse carries it. A window of Wayland's own can't be moved from here:
/// one of X11 it has to be (`sys::use_x11`). In a debug build it can be tried without Wayland (`NOBI_CARRIES=1`).
#[cfg(target_os = "linux")]
pub fn carries(window: &WebviewWindow) -> bool {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    let is_tried = cfg!(debug_assertions) && std::env::var_os("NOBI_CARRIES").is_some();
    let is_x11 = || window.window_handle().is_ok_and(|handle| matches!(handle.as_raw(), RawWindowHandle::Xlib(_)));
    (is_tried || system::is_wayland()) && is_x11()
}

#[cfg(not(target_os = "linux"))]
pub fn carries(_window: &WebviewWindow) -> bool {
    cfg!(windows)
}

/// Its window goes along with the pointer, moved by Nobi.
struct Along {
    app: AppHandle,
    win: WebviewWindow,
    /// Where the pointer has hold of it, in shares of the window.
    grip: Pair,
    /// The displays there are, for one with another scale it may come to.
    displays: Vec<Area>,
    /// The button is down.
    held: AtomicBool,
    /// The main thread hasn't got to the last step yet.
    waits: AtomicBool,
}

impl Along {
    fn new(app: &AppHandle, win: &WebviewWindow, grip: Pair) -> Along {
        let displays = buddy::displays(app).into_iter().map(|display| display.whole).collect();
        let (app, win) = (app.clone(), win.clone());
        Along { app, win, grip, displays, held: AtomicBool::new(true), waits: AtomicBool::new(false) }
    }

    /// On the main thread.
    fn to(&self, at: Pair) {
        stand::goes_along(&self.win, at, self.grip, &self.displays);
    }

    /// Until the button is up, a step whenever the display shows a new picture. None before the last one is done:
    /// a main thread that is busy finds one waiting, and not a hundred. On a thread of its own.
    fn goes(self: Arc<Self>) {
        let Some(asks) = system::Asks::new(true) else { return };
        let mut was = None;
        while self.held.load(Ordering::SeqCst) {
            let Some((at, _)) = asks.hand() else { return };
            if was != Some(at) && !self.waits.swap(true, Ordering::SeqCst) {
                was = Some(at);
                let along = self.clone();
                let step = move || {
                    // Let go of meanwhile it stays where that was.
                    if along.held.load(Ordering::SeqCst) {
                        along.to(at);
                    }
                    along.waits.store(false, Ordering::SeqCst);
                };
                if busy::on_main(&self.app, "hold::goes", step).is_err() {
                    return;
                }
            }
            next_picture();
        }
    }
}

/// Waits until the desktop has been drawn anew: more often nobody sees it go.
pub(crate) fn next_picture() {
    #[cfg(windows)]
    {
        /// A system that doesn't wait, or doesn't say, isn't asked in a circle.
        const LEAST: Duration = Duration::from_millis(4);
        let from = Instant::now();
        // SAFETY: it only waits.
        if unsafe { windows::Win32::Graphics::Dwm::DwmFlush() }.is_ok() {
            return std::thread::sleep(LEAST.saturating_sub(from.elapsed()));
        }
    }
    std::thread::sleep(Duration::from_millis(16));
}

/// It is in a hand just now: wherever its window is, that is not yet its place.
static HELD: AtomicBool = AtomicBool::new(false);

pub fn has_it() -> bool {
    HELD.load(Ordering::SeqCst)
}

/// Its window has said that it goes along with the hand. Some window managers (Openbox) keep that to themselves until
/// it is let go of, and nothing that hangs from it could follow.
static GOES: AtomicBool = AtomicBool::new(false);

/// Its window has moved.
pub fn moved() {
    if has_it() {
        GOES.store(true, Ordering::Relaxed);
    }
}

/// It is in a hand, and nobody knows where that has it just now.
pub fn is_hidden() -> bool {
    has_it() && !GOES.load(Ordering::Relaxed)
}

/// The user has begun to carry it: from now on its window goes with the pointer. Answers whether the page will
/// hear of the end (`buddy-dropped`, `buddy-flies`), or has to find out by itself. `less`: the system asks for less
/// movement. `grip`: where the mouse has hold of it, in shares of the window; none: that is a finger or a pen, whose
/// button nobody can ask for, and the system carries it.
#[tauri::command(async)]
pub fn buddy_lift(app: AppHandle, window: WebviewWindow, less: bool, grip: Option<Pair>) -> bool {
    *LET_GO.lock().unwrap_or_else(PoisonError::into_inner) = None;
    GOES.store(false, Ordering::Relaxed);
    asks_for_less(less);
    stroll::end();
    let put = perch::rise();
    crate::knock::taken(&app);
    let grip = grip.filter(|grip| [grip.0, grip.1].iter().all(|part| (0.0..=1.0).contains(part)) && carries(&window));
    let along = grip.map(|grip| Arc::new(Along::new(&app, &window, grip)));
    if along.is_none() {
        let _ = window.start_dragging();
    }
    let (says, hears) = mpsc::channel();
    let started = std::thread::Builder::new().name("mascot-hand".into()).spawn(move || {
        let asks = system::Asks::new(along.is_some());
        HELD.store(asks.is_some(), Ordering::SeqCst);
        let _ = says.send(asks.is_some());
        let Some(asks) = asks else { return };
        if let Some(along) = along.clone() {
            let _ = std::thread::Builder::new().name("mascot-along".into()).spawn(move || along.goes());
        }
        let mut watch = stoop::Watch::new(&app);
        let end = carried(&asks, along.is_some(), |at, down| watch.sees(at, down));
        let ended = Instant::now();
        match &along {
            Some(along) => along.held.store(false, Ordering::SeqCst),
            None => std::thread::sleep(SETTLES),
        }
        let handle = app.clone();
        let _ = busy::on_main(&app, "hold::buddy_lift", move || {
            // The last step, to where it was let go of.
            if let Some((along, (_, at))) = along.zip(end) {
                along.to(at);
            }
            let_go(&handle, end.map(|(v, _)| v).unwrap_or_default(), put, ended);
        });
    });
    started.is_ok() && hears.recv().unwrap_or(false)
}

/// Thrown, or put down at `ended`: on something, if it had bent down to that. `put`: from a window it had been put on.
/// On the main thread.
fn let_go(app: &AppHandle, v: Pair, put: bool, ended: Instant) {
    HELD.store(false, Ordering::SeqCst);
    let meant = stoop::ends(app, ended);
    let thrown = v.0.hypot(v.1) >= THROWN * stand::scale() && !is_still(app) && presence::is_out();
    if thrown && presence::thrown(app, put) {
        return fling::fling(app, v, true);
    }
    let dropped = presence::dropped(app, put);
    let _ = app.emit_to(LABEL, "buddy-dropped", dropped);
    if let Some(piece) = meant {
        stoop::asks(app, piece, dropped.edge.is_empty() && !dropped.seat);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Looks (milliseconds, x), as they come: 16 ms apart.
    fn trail(xs: &[f64]) -> Vec<(Instant, Pair)> {
        let start = Instant::now();
        xs.iter().enumerate().map(|(i, &x)| (start + Duration::from_millis(16 * i as u64), (x, 100.0))).collect()
    }

    /// Wherever this runs with a mouse, the system itself is asked.
    #[test]
    fn the_system_says_where_the_hand_is() {
        if let Some(((x, y), _)) = system::Asks::new(false).and_then(|asks| asks.hand()) {
            assert!(x.is_finite() && y.is_finite());
        }
    }

    #[test]
    fn its_speed_is_that_of_the_last_moment() {
        let fast: Vec<f64> = (0..20).map(|i| f64::from(i) * 16.0).collect();
        assert!((speed(&trail(&fast)).0 - 1000.0).abs() < 1.0, "a pixel a millisecond");
        // Slowly at first, then off it goes: what counts is the end.
        let flick: Vec<f64> =
            (0..30).map(|i| if i < 20 { f64::from(i) } else { 20.0 + f64::from(i - 20) * 32.0 }).collect();
        assert!((speed(&trail(&flick)).0 - 2000.0).abs() < 1.0);
    }

    /// With a program that has more rights in front, Windows says of every button that it is up.
    #[test]
    fn where_the_system_never_saw_the_button_down_the_page_knows_when_it_is_up() {
        assert!(holds(false, false, Some(false)), "the page hasn't seen it come up");
        assert!(!holds(false, false, Some(true)));
        assert!(!holds(false, false, None), "the system carries it, and the page hears of nothing");
        assert!(holds(true, true, Some(false)));
        assert!(!holds(false, true, Some(false)), "it saw both");
    }

    #[test]
    fn looks_that_began_late_or_have_a_gap_dont_say_how_fast_it_went() {
        assert!(covers(&trail(&[0.0; 8])), "112 ms, every 16 of them");
        assert!(!covers(&trail(&[0.0; 6])), "80 ms: what went before nobody has seen");
        assert!(!covers(&trail(&[7.0])) && !covers(&[]));
        let mut kept = trail(&[0.0; 12]);
        kept.drain(7..10);
        assert!(!covers(&kept), "64 ms without a look");
        // Long before the end it doesn't matter.
        let mut before = trail(&[0.0; 12]);
        before.drain(1..4);
        assert!(covers(&before));
    }

    #[test]
    fn the_page_s_word_is_waited_for_and_not_for_ever() {
        let asked = std::cell::Cell::new(0);
        let on_its_way = || {
            asked.set(asked.get() + 1);
            (asked.get() > 3).then_some(7)
        };
        assert_eq!((said(on_its_way), asked.get()), (Some(7), 4));
        assert_eq!(said(|| None::<u8>), None, "a page that says nothing");
    }

    #[test]
    fn a_hand_that_has_stopped_lets_go_of_it_still() {
        let stops: Vec<f64> = (0..30).map(|i| f64::from(i.min(20)) * 16.0).collect();
        assert_eq!(speed(&trail(&stops)), (0.0, 0.0));
        assert_eq!(speed(&[]), (0.0, 0.0));
        assert_eq!(speed(&trail(&[7.0])), (0.0, 0.0), "one look is none");
    }
}
