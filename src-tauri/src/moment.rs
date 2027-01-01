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

/// What it is told: something else is to be looked for, or only that it is time for a look at what still waits.
#[derive(Clone, Copy, PartialEq)]
enum Word {
    Anew,
    Once,
}

/// A thread that looks while there is something to look for. It is started by the first one; while nobody waits for
/// anything it costs nothing.
pub struct Lookout(Mutex<Option<mpsc::Sender<Word>>>);

impl Lookout {
    pub const fn new() -> Self {
        Self(Mutex::new(None))
    }

    /// What there is to look for has changed. `look` answers whether there is something left to look for.
    pub fn soon(&self, app: &AppHandle, name: &str, look: fn(&AppHandle) -> bool) {
        self.says(Word::Anew, app, name, look);
    }

    /// One look for what has waited for long (`tick`).
    pub fn once(&self, app: &AppHandle, name: &str, look: fn(&AppHandle) -> bool) {
        self.says(Word::Once, app, name, look);
    }

    fn says(&self, word: Word, app: &AppHandle, name: &str, look: fn(&AppHandle) -> bool) {
        let mut line = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if line.as_ref().is_some_and(|tx| tx.send(word).is_ok()) {
            return;
        }
        let (tx, rx) = mpsc::channel();
        let app = app.clone();
        let started = std::thread::Builder::new().name(name.into()).spawn(move || {
            watches(&rx, LOOKS, PATIENCE, || look(&app));
        });
        if started.is_ok() && tx.send(word).is_ok() {
            *line = Some(tx);
        }
    }
}

/// Until nobody can say anything to it any more.
fn watches(rx: &mpsc::Receiver<Word>, looks: Duration, patience: Duration, mut look: impl FnMut() -> bool) {
    while let Ok(word) = rx.recv() {
        let mut from = (word == Word::Anew).then(Instant::now);
        while look() && from.is_some_and(|from| from.elapsed() < patience) {
            if rx.recv_timeout(looks) == Ok(Word::Anew) {
                from = Some(Instant::now());
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_has_waited_for_long_gets_one_look_at_a_time() {
        // The line is cut only from within a look, so a thread of its own says when that is enough.
        let (tx, rx) = mpsc::channel();
        let (told, hears) = mpsc::channel();
        let it = std::thread::spawn(move || {
            watches(&rx, Duration::from_millis(5), Duration::from_millis(40), || told.send(()).is_ok());
        });
        tx.send(Word::Once).unwrap();
        std::thread::sleep(Duration::from_millis(60));
        assert_eq!(hears.try_iter().count(), 1, "one, and it waits for the next word");
        tx.send(Word::Anew).unwrap();
        std::thread::sleep(Duration::from_millis(120));
        let many = hears.try_iter().count();
        assert!((2..=40).contains(&many), "{many} looks, and then it has looked long enough");
        std::thread::sleep(Duration::from_millis(60));
        assert_eq!(hears.try_iter().count(), 0);
        drop(tx);
        it.join().unwrap();
    }
}
