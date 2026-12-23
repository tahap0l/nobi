//! Something to do once it has been quiet for a while: every poke puts it off
//! again. One thread each, started at the first poke; in between it waits on
//! its channel and costs nothing.

use std::sync::{mpsc, Mutex, PoisonError};
use std::time::Duration;

use tauri::AppHandle;

pub struct Later {
    name: &'static str,
    quiet: Duration,
    what: fn(&AppHandle),
    line: Mutex<Option<mpsc::Sender<()>>>,
}

impl Later {
    pub const fn new(name: &'static str, quiet: Duration, what: fn(&AppHandle)) -> Later {
        Later { name, quiet, what, line: Mutex::new(None) }
    }

    /// Something happened: `what` waits until nothing has for `quiet`.
    pub fn poke(&'static self, app: &AppHandle) {
        let mut line = self.line.lock().unwrap_or_else(PoisonError::into_inner);
        if line.as_ref().is_some_and(|tx| tx.send(()).is_ok()) {
            return;
        }
        let (tx, rx) = mpsc::channel();
        let (app, handle) = (app.clone(), app.clone());
        let started = std::thread::Builder::new().name(self.name.into()).spawn(move || {
            while calm(&rx, self.quiet) {
                (self.what)(&handle);
            }
        });
        if started.is_ok() && tx.send(()).is_ok() {
            *line = Some(tx);
        } else {
            // No thread to wait with (a failed spawn must not panic in a window event): now, then.
            drop(line);
            (self.what)(&app);
        }
    }
}

/// Waits for a poke, then until `quiet` passes without one. False once no poke can come any more.
fn calm(pokes: &mpsc::Receiver<()>, quiet: Duration) -> bool {
    if pokes.recv().is_err() {
        return false;
    }
    loop {
        match pokes.recv_timeout(quiet) {
            Ok(()) => continue,
            Err(mpsc::RecvTimeoutError::Timeout | mpsc::RecvTimeoutError::Disconnected) => return true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    /// A drag reports moves at the mouse's rate: one answer for the lot, once
    /// they stop, by the one thread (not a thread per move).
    #[test]
    fn a_burst_is_answered_once_it_stops() {
        let quiet = Duration::from_millis(250);
        let (tx, rx) = mpsc::channel();
        for _ in 0..100 {
            tx.send(()).unwrap();
        }
        let last = Instant::now();
        assert!(calm(&rx, quiet));
        assert!(last.elapsed() >= quiet, "it waits for the pokes to stop");
        assert!(rx.try_recv().is_err(), "the whole burst had one answer");
        drop(tx);
        assert!(!calm(&rx, quiet), "nobody left to poke: the thread ends");
    }

    #[test]
    fn a_poke_during_the_wait_puts_it_off() {
        let quiet = Duration::from_millis(250);
        let (tx, rx) = mpsc::channel();
        tx.send(()).unwrap();
        let poker = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(20));
            let again = Instant::now();
            tx.send(()).unwrap();
            // Handed back, so the channel stays open as the real one does.
            (again, tx)
        });
        assert!(calm(&rx, quiet));
        let answered = Instant::now();
        let (again, _tx) = poker.join().unwrap();
        assert!(answered >= again + quiet);
    }
}
