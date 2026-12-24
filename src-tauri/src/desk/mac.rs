//! macOS' windows (`desk.rs`), out of the list the system keeps of them. Their places and processes
//! need no permission; only titles and pictures do.

use std::ptr::{null_mut, NonNull};
use std::sync::{Condvar, Mutex, Once, OnceLock, PoisonError};
use std::time::{Duration, Instant};

use objc2::msg_send;
use objc2::runtime::{AnyClass, AnyObject};
use objc2_app_kit::{NSEvent, NSEventMask};
use objc2_foundation::NSString;
use tauri::AppHandle;

use super::{Pane, Rect};

/// The ordinary windows on this Space, the front one first; none of ours.
pub fn panes() -> Vec<Pane> {
    crate::mac_fullscreen::windows()
        .into_iter()
        .map(|(id, pid, at)| Pane { id: u64::from(id), owner: pid as u32, at, maximised: false, framed: true })
        .collect()
}

/// A program that fills the screen by itself, without a Space of its own, tells nobody: a look this
/// often, while there is a mascot it matters to.
const EVERY: Duration = Duration::from_secs(4);

/// Another Space, or another program in front, is told by the system. On the main thread.
pub fn watch(app: AppHandle) {
    let _ = APP.set(app.clone());
    let told = app.clone();
    let heard = block2::RcBlock::new(move |_: *mut AnyObject| super::changed(&told));
    if let Some(class) = AnyClass::get(c"NSWorkspace") {
        // SAFETY: the shared workspace and its notification centre live as long as the program. The centre
        // keeps the observer and a copy of the block, which takes the notification and gives nothing back.
        unsafe {
            let workspace: *mut AnyObject = msg_send![class, sharedWorkspace];
            let centre: *mut AnyObject = msg_send![workspace, notificationCenter];
            for name in ["NSWorkspaceActiveSpaceDidChangeNotification", "NSWorkspaceDidActivateApplicationNotification"]
            {
                let name = NSString::from_str(name);
                let nobody: *mut AnyObject = null_mut();
                let _: *mut AnyObject =
                    msg_send![centre, addObserverForName: &*name, object: nobody, queue: nobody, usingBlock: &*heard];
            }
        }
    }
    let _ = std::thread::Builder::new().name("desk".into()).spawn(move || loop {
        std::thread::sleep(EVERY);
        if crate::presence::would_be_out(&app) || crate::aside::matters(&app) {
            super::look(&app);
        }
    });
}

static APP: OnceLock<AppHandle> = OnceLock::new();

/// The left button went down in some other program: a window may be taken along by it.
static PRESSED: (Mutex<bool>, Condvar) = (Mutex::new(false), Condvar::new());

/// Has the system tell when that happens, and only that it did. It asks for no permission, which is for
/// keys alone. On the main thread.
fn hear_presses() {
    let heard = block2::RcBlock::new(|_: NonNull<NSEvent>| {
        *PRESSED.0.lock().unwrap_or_else(PoisonError::into_inner) = true;
        PRESSED.1.notify_all();
    });
    // Kept as long as the app runs.
    std::mem::forget(NSEvent::addGlobalMonitorForEventsMatchingMask_handler(NSEventMask::LeftMouseDown, &heard));
}

/// While a button is down, and a little longer (a window snaps to its place), there is a look this often.
const OFTEN: Duration = Duration::from_millis(33);
const LONGER: Duration = Duration::from_millis(500);
/// At other times a program may move its window or close it by itself.
const SELDOM: Duration = Duration::from_secs(1);

/// Nobody tells of a window's moves here without the user's leave to control the computer. But a window
/// that moves is mostly in somebody's hand.
pub fn ride(on: u64, _owner: u32, mut tell: impl FnMut(Option<Rect>) -> bool) {
    static HEARS: Once = Once::new();
    HEARS.call_once(|| {
        if let Some(app) = APP.get() {
            let _ = crate::busy::on_main(app, "desk::mac::ride", hear_presses);
        }
    });
    let mut often_until = Instant::now();
    while tell(crate::mac_fullscreen::window(on as u32)) {
        if crate::hold::is_down() {
            often_until = Instant::now() + LONGER;
        }
        if Instant::now() < often_until {
            std::thread::sleep(OFTEN);
            continue;
        }
        let pressed = PRESSED.0.lock().unwrap_or_else(PoisonError::into_inner);
        let waits = PRESSED.1.wait_timeout_while(pressed, SELDOM, |pressed| !*pressed);
        let (mut pressed, _) = waits.unwrap_or_else(PoisonError::into_inner);
        if std::mem::take(&mut *pressed) {
            often_until = Instant::now() + LONGER;
        }
    }
}
