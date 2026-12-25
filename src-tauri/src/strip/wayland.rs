//! The strip in a Wayland session, where only the window that takes the mouse is told of the pointer. So the strip has
//! to take it to hear that somebody comes, lets it through from then on for a `SLICE` at a time, and hears after each
//! whether the pointer is still there. That is so with an X11 program in front; with any other the island is called at
//! a touch (`way::is_unseen`). A press in the very moment of arriving is lost here, and only here.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};

use super::{lets_through, what_lies_below, COMES, MIDDLE, RESTS, STILL};
use crate::buddy::Pair;
use crate::later::Later;
use crate::way::Below;
use crate::{island, Shared};

/// The strip lets the mouse through for so long.
const SLICE: Duration = Duration::from_millis(250);
/// Still there is told within a frame or two; what comes later is somebody who has come anew.
const AT_ONCE: Duration = Duration::from_millis(120);

/// How often in a row the pointer was still there when the strip took the mouse again.
#[derive(Debug, Default)]
struct Slices {
    last: Option<(Pair, Instant)>,
    times: u32,
}

impl Slices {
    /// The pointer is told of, at `at` from the middle of the strip. Whether it has rested there long enough.
    fn told(&mut self, at: Pair, below: Below, now: Instant) -> bool {
        let still = self.last.is_some_and(|(was, when)| {
            now.duration_since(when) < SLICE + AT_ONCE && (at.0 - was.0).hypot(at.1 - was.1) < STILL
        });
        // It may be told twice that it has come: that is one slice, and not the next one.
        if still && below != Below::Nothing && self.last.is_some_and(|(_, when)| now.duration_since(when) < SLICE / 2) {
            return false;
        }
        self.times = if still { self.times + 1 } else { 0 };
        self.last = Some((at, now));
        let enough = RESTS.as_millis().div_ceil(SLICE.as_millis()) as u32;
        let calls = below == Below::Nothing || (at.0.abs() <= MIDDLE && self.times >= enough);
        if calls {
            *self = Slices::default();
        }
        calls
    }
}

/// It takes the mouse again, and hears whether the pointer is still there.
static SOLID: Later = Later::new("strip-solid", SLICE, |app| lets_through(app, false));
static SLICES: Mutex<Slices> = Mutex::new(Slices { last: None, times: 0 });

/// The pointer has come to the window of the hidden island. On the main thread, so that the strip
/// is out of the way at once.
pub fn arrived(app: &AppHandle, at: Pair) {
    if !app.state::<Shared>().gate.is_collapsed() {
        return;
    }
    SOLID.poke(app);
    lets_through(app, true);
    let handle = app.clone();
    let looks = move || {
        let gate = handle.state::<Shared>().gate.clone();
        let Some(origin) = island::window(&handle).and_then(|win| island::origin(&win)) else { return };
        let (strip, zoom) = (gate.strip(), crate::zoom::island());
        let below = what_lies_below(&handle, origin, (strip.w, strip.h));
        let at = (at.0 / zoom - strip.w / 2.0, at.1 / zoom);
        let came = island::put_at().is_some_and(|put| put.elapsed() < COMES);
        let calls = !came && SLICES.lock().unwrap_or_else(PoisonError::into_inner).told(at, below, Instant::now());
        if calls {
            let _ = handle.emit_to(island::WINDOW_LABEL, "strip-called", ());
        }
    };
    let _ = std::thread::Builder::new().name("strip-slice".into()).spawn(looks);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn in_a_wayland_session_it_rests_for_as_long() {
        let (mut slices, start) = (Slices::default(), Instant::now());
        let mut tell = |ms: u64, x: f64| slices.told((x, 1.0), Below::End, start + Duration::from_millis(ms));
        assert!(!tell(0, 0.0) && !tell(260, 1.0));
        assert!(tell(520, 0.0), "the second slice makes the half second");
        // Moved on, or come back later: that is a new beginning.
        assert!(!tell(600, 0.0) && !tell(860, 30.0) && !tell(1120, 30.0));
        assert!(!tell(3000, 30.0) && !tell(3260, 30.0));
        assert!(tell(3520, 30.0));
        assert!([5000, 5012, 5262, 5275].iter().all(|ms| !tell(*ms, 0.0)), "told twice each time, it takes as long");
        assert!(tell(5524, 0.0));
        assert!(slices.told((100.0, 1.0), Below::Nothing, start), "over the desktop at once");
    }
}
