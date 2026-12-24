//! A hand has the mascot. The system moves the window with the pointer, takes the pointer for that and
//! tells nobody when the button comes up. So for as long as it is carried somebody looks at the button and
//! at the pointer, 100 times a second, and knows when it was let go of, and how fast it went. Nothing is
//! looked at before or after, and nothing is kept.
//!
//! A Wayland session doesn't say: there the page takes it for let go of once its window has not moved for
//! a while, and it can't be thrown.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, WebviewWindow};

use crate::buddy::{Pair, LABEL};
use crate::{fling, perch, presence, stand, stroll};

/// The left button and the pointer. Thrown it stands still until somebody has seen that it is in no hand any more.
const LOOK: Duration = Duration::from_millis(10);
/// Its speed is that of the last moment: a hand that has stopped lets go of it still.
const LATELY: Duration = Duration::from_millis(90);
/// Faster than this, in logical pixels a second, it is thrown.
const THROWN: f64 = 600.0;
/// The window manager puts its hands off the window a moment after the user.
const SETTLES: Duration = Duration::from_millis(15);
/// Nobody carries it for longer; whoever looks doesn't stay for ever.
const LONGEST: Duration = Duration::from_secs(600);

#[cfg(target_os = "linux")]
mod system {
    use crate::buddy::Pair;
    use crate::x11::Conn;

    pub struct Asks(Conn);

    impl Asks {
        pub fn new() -> Option<Asks> {
            Conn::open().filter(|_| std::env::var_os("WAYLAND_DISPLAY").is_none()).map(Asks)
        }

        pub fn hand(&self) -> Option<(Pair, bool)> {
            self.0.hand()
        }
    }
}

#[cfg(windows)]
mod system {
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON};
    use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, GetSystemMetrics, SM_SWAPBUTTON};

    use crate::buddy::Pair;

    pub struct Asks;

    impl Asks {
        pub fn new() -> Option<Asks> {
            Some(Asks)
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
    }
}

#[cfg(target_os = "macos")]
mod system {
    use std::ffi::c_void;

    use objc2_foundation::NSPoint;

    use crate::buddy::Pair;

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventSourceButtonState(state: i32, button: u32) -> bool;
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

    pub struct Asks;

    impl Asks {
        pub fn new() -> Option<Asks> {
            Some(Asks)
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
    }
}

#[cfg(target_os = "macos")]
pub use system::is_down;
/// Whoever wants to know where the hand is, too. None where nobody says (a Wayland session).
pub use system::Asks as Hand;

/// How fast it went at the end, a second, by where the pointer was when.
fn speed(trail: &[(Instant, Pair)]) -> Pair {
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

/// Looks until the button is up. None where the system stops saying.
fn carried(asks: &system::Asks) -> Option<Pair> {
    let start = Instant::now();
    let mut trail: Vec<(Instant, Pair)> = Vec::new();
    loop {
        let (at, down) = asks.hand()?;
        let now = Instant::now();
        trail.retain(|(at, _)| now.duration_since(*at) < 2 * LATELY);
        trail.push((now, at));
        if !down || now.duration_since(start) > LONGEST {
            return Some(speed(&trail));
        }
        std::thread::sleep(LOOK);
    }
}

/// The system asks for no movement, as the page said when it was last picked up. Only then can it get to
/// where it would ride or fall from.
static STILL: AtomicBool = AtomicBool::new(false);

pub fn is_still() -> bool {
    STILL.load(Ordering::Relaxed)
}

/// It is in a hand just now: wherever its window is, that is not yet its place.
static HELD: AtomicBool = AtomicBool::new(false);

pub fn has_it() -> bool {
    HELD.load(Ordering::SeqCst)
}

/// The user has begun to carry it: the system takes over the window. Answers whether the page will hear of
/// the end (`buddy-dropped`, `buddy-flies`), or has to find out by itself.
#[tauri::command(async)]
pub fn buddy_lift(app: AppHandle, window: WebviewWindow, still: bool) -> bool {
    STILL.store(still, Ordering::Relaxed);
    stroll::end();
    let put = perch::rise();
    let _ = window.start_dragging();
    let (says, hears) = mpsc::channel();
    let started = std::thread::Builder::new().name("mascot-hand".into()).spawn(move || {
        let asks = system::Asks::new();
        HELD.store(asks.is_some(), Ordering::SeqCst);
        let _ = says.send(asks.is_some());
        let Some(asks) = asks else { return };
        let v = carried(&asks).unwrap_or_default();
        std::thread::sleep(SETTLES);
        let handle = app.clone();
        let _ = crate::busy::on_main(&app, "hold::buddy_lift", move || let_go(&handle, v, put));
    });
    started.is_ok() && hears.recv().unwrap_or(false)
}

/// Thrown, or put down. `put`: from a window it had been put on. On the main thread.
fn let_go(app: &AppHandle, v: Pair, put: bool) {
    HELD.store(false, Ordering::SeqCst);
    let thrown = v.0.hypot(v.1) >= THROWN * stand::scale() && !is_still() && presence::is_out();
    if thrown && presence::thrown(app, put) {
        return fling::fling(app, v, true);
    }
    let dropped = presence::dropped(app, put);
    let _ = app.emit_to(LABEL, "buddy-dropped", dropped);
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
        if let Some(((x, y), _)) = system::Asks::new().and_then(|asks| asks.hand()) {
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

    #[test]
    fn a_hand_that_has_stopped_lets_go_of_it_still() {
        let stops: Vec<f64> = (0..30).map(|i| f64::from(i.min(20)) * 16.0).collect();
        assert_eq!(speed(&trail(&stops)), (0.0, 0.0));
        assert_eq!(speed(&[]), (0.0, 0.0));
        assert_eq!(speed(&trail(&[7.0])), (0.0, 0.0), "one look is none");
    }
}
