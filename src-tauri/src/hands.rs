//! Whether somebody is typing just now, so that nothing hops about beside their words.
//!
//! The systems say how long ago the keyboard or the mouse was touched last, and that is all that is
//! asked: not what was pressed, nor in which program, and nothing of it is kept or written down. A
//! touch while the mouse lies still is taken for a key. Where the system doesn't say (a Wayland
//! session may count only what runs on XWayland), nobody types.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

/// Touched so short a time ago, it is touched now.
const JUST: Duration = Duration::from_secs(1);
/// A mouse that hasn't moved for so long isn't what was touched.
const RESTS: Duration = Duration::from_secs(2);
/// Whoever types stops to think: so long after the last key it is still typing.
const PAUSE: Duration = Duration::from_secs(4);
/// Hands shake, and some mice do.
const STILL: f64 = 2.0;

struct Hands {
    mouse: Option<(f64, f64)>,
    moved: Option<Instant>,
    typed: Option<Instant>,
}

static HANDS: Mutex<Hands> = Mutex::new(Hands { mouse: None, moved: None, typed: None });

impl Hands {
    fn look(&mut self, mouse: (f64, f64), touched: Option<Duration>, now: Instant) -> bool {
        if self.mouse.is_none_or(|was| (was.0 - mouse.0).hypot(was.1 - mouse.1) > STILL) {
            (self.mouse, self.moved) = (Some(mouse), Some(now));
        }
        let rests = self.moved.is_some_and(|moved| now.duration_since(moved) >= RESTS);
        if rests && touched.is_some_and(|touched| touched < JUST) {
            self.typed = Some(now);
        }
        self.typed.is_some_and(|typed| now.duration_since(typed) < PAUSE)
    }
}

/// A look at them, with the mouse where it is now: whether they type. Asked now and then by whoever
/// wants to know; a first look can't tell a key from the mouse and says no.
pub fn type_now(mouse: (f64, f64)) -> bool {
    let touched = touched();
    HANDS.lock().unwrap_or_else(PoisonError::into_inner).look(mouse, touched, Instant::now())
}

/// How long nobody has touched anything, in any window. In a Wayland session `touched` hears only of what Nobi's
/// own kind of windows got: GNOME says it for all of them, and elsewhere nobody does (KDE answers 0). Not for the
/// main thread.
pub fn idle() -> Option<Duration> {
    #[cfg(target_os = "linux")]
    if std::env::var_os("WAYLAND_DISPLAY").is_some() {
        return idle_on_gnome();
    }
    touched()
}

#[cfg(target_os = "linux")]
fn idle_on_gnome() -> Option<Duration> {
    use dbus::blocking::Connection;
    const MONITOR: &str = "org.gnome.Mutter.IdleMonitor";
    thread_local! {
        static BUS: Option<Connection> = Connection::new_session().ok();
    }
    BUS.with(|bus| {
        let monitor =
            bus.as_ref()?.with_proxy(MONITOR, "/org/gnome/Mutter/IdleMonitor/Core", Duration::from_millis(500));
        let (ms,): (u64,) = monitor.method_call(MONITOR, "GetIdletime", ()).ok()?;
        // It says -1 where it can't tell.
        (ms <= u64::from(u32::MAX)).then(|| Duration::from_millis(ms))
    })
}

/// How long ago the keyboard or the mouse was touched last, in any program.
#[cfg(windows)]
fn touched() -> Option<Duration> {
    use windows::Win32::System::SystemInformation::GetTickCount;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    let mut last = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    // SAFETY: the structure says how large it is.
    let ago = unsafe {
        if !GetLastInputInfo(&mut last).as_bool() {
            return None;
        }
        // Both count milliseconds since the start and begin again after 49 days.
        GetTickCount().wrapping_sub(last.dwTime)
    };
    Some(Duration::from_millis(u64::from(ago)))
}

#[cfg(target_os = "macos")]
fn touched() -> Option<Duration> {
    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventSourceSecondsSinceLastEventType(state: i32, event: u32) -> f64;
    }
    /// kCGEventSourceStateCombinedSessionState, and any event there is.
    const SESSION: i32 = 0;
    const ANY: u32 = u32::MAX;
    // SAFETY: a question without pointers.
    let ago = unsafe { CGEventSourceSecondsSinceLastEventType(SESSION, ANY) };
    Duration::try_from_secs_f64(ago).ok()
}

/// As the X server's screen saver counts it. Asked several times a second at times: each thread that
/// asks keeps its connection.
#[cfg(target_os = "linux")]
fn touched() -> Option<Duration> {
    use x11rb::connection::Connection;
    use x11rb::protocol::screensaver::ConnectionExt;
    thread_local! {
        static CONN: Option<(x11rb::rust_connection::RustConnection, usize)> = x11rb::connect(None).ok();
    }
    CONN.with(|conn| {
        let (conn, screen) = conn.as_ref()?;
        let root = conn.setup().roots.get(*screen)?.root;
        let info = conn.screensaver_query_info(root).ok()?.reply().ok()?;
        Some(Duration::from_millis(u64::from(info.ms_since_user_input)))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The state after looks at (seconds, mouse, seconds since a touch), and whether each saw typing.
    fn looks(all: &[(f64, f64, f64)]) -> Vec<bool> {
        let mut hands = Hands { mouse: None, moved: None, typed: None };
        let start = Instant::now();
        all.iter()
            .map(|&(at, x, ago)| {
                let touched = (ago >= 0.0).then(|| Duration::from_secs_f64(ago));
                hands.look((x, 0.0), touched, start + Duration::from_secs_f64(at))
            })
            .collect()
    }

    #[test]
    fn a_touch_while_the_mouse_rests_is_a_key() {
        assert_eq!(looks(&[(0.0, 10.0, 0.1), (1.0, 10.0, 0.1), (2.5, 10.0, 0.1)]), [false, false, true]);
        assert_eq!(looks(&[(0.0, 10.0, 0.1), (3.0, 90.0, 0.0), (4.0, 90.0, 0.9)]), [false; 3], "the mouse moved");
        assert_eq!(looks(&[(0.0, 10.0, 9.0), (3.0, 11.0, 12.0)]), [false; 2], "nobody is there");
        assert!(looks(&[(0.0, 10.0, 0.1), (3.0, 11.5, 0.1)])[1], "a shaking hand is no move");
    }

    #[test]
    fn whoever_stops_to_think_is_still_typing() {
        let all = looks(&[(0.0, 5.0, 0.0), (3.0, 5.0, 0.2), (5.0, 5.0, 2.2), (6.9, 5.0, 4.1), (7.2, 5.0, 4.4)]);
        assert_eq!(all, [false, true, true, true, false]);
    }

    #[test]
    fn where_nobody_says_nobody_types() {
        assert_eq!(looks(&[(0.0, 5.0, -1.0), (3.0, 5.0, -1.0), (9.0, 5.0, -1.0)]), [false; 3]);
    }
}
