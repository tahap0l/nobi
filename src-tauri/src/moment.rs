//! A moment for something the mascot does by itself for its user, a way to a window (`knock.rs`) or a letter
//! (`letter.rs`): whether there is one just now, and a thread that looks for it while something waits for one.

use std::sync::{mpsc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use tauri::AppHandle;

use crate::{hands, hold, menu, point, presence, stroll, talk};

/// Nobody has touched anything for so long: no word is being typed, and nothing dragged.
pub const PAUSE: Duration = Duration::from_secs(4);

/// It is away, in a hand or on its way, or its bubble or its menu is open.
pub fn is_busy() -> bool {
    !presence::is_out() || hold::has_it() || stroll::is_on() || talk::is_open() || menu::is_open() || point::is_away()
}

/// Somebody holds a button down.
pub fn holds() -> bool {
    hold::Hand::new(false).and_then(|hand| hand.hand()).is_some_and(|(_, down)| down)
}

/// Somebody types, or is at the mouse. None: this system doesn't say.
pub fn hands() -> Option<bool> {
    hands::idle().map(|idle| idle < PAUSE || holds())
}

/// It looks for a moment so often, and for so long; whatever waits longer gets a look twice a minute (`presence::tick`).
const LOOKS: Duration = Duration::from_secs(2);
const PATIENCE: Duration = Duration::from_secs(10 * 60);

/// A thread that looks while there is something to look for. It is started by the first one; while nobody waits for
/// anything it costs nothing.
pub struct Lookout(Mutex<Option<mpsc::Sender<()>>>);

impl Lookout {
    pub const fn new() -> Self {
        Self(Mutex::new(None))
    }

    /// What there is to look for has changed. `look` answers whether there is something left to look for.
    pub fn soon(&self, app: &AppHandle, name: &str, look: fn(&AppHandle) -> bool) {
        let mut line = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if line.as_ref().is_some_and(|tx| tx.send(()).is_ok()) {
            return;
        }
        let (tx, rx) = mpsc::channel();
        let app = app.clone();
        let started = std::thread::Builder::new().name(name.into()).spawn(move || {
            while rx.recv().is_ok() {
                let mut from = Instant::now();
                while look(&app) && from.elapsed() < PATIENCE {
                    // Something else is to be looked for: it begins anew.
                    if rx.recv_timeout(LOOKS).is_ok() {
                        from = Instant::now();
                    }
                }
            }
        });
        if started.is_ok() && tx.send(()).is_ok() {
            *line = Some(tx);
        }
    }
}
