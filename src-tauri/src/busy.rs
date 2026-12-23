//! What keeps the main thread busy. Everything Nobi shows hangs on that one
//! thread (the windows, the tray, the menus), so whatever takes it long freezes
//! all of them. A command that reads or writes a file, starts a program or
//! waits for one runs beside it (`#[tauri::command(async)]`); this notes in
//! nobi.log the ones that keep it too long all the same.
//!
//! With `NOBI_BUSY=1` in the environment it also asks the thread for an answer
//! many times a second and prints how long the longest took: for looking into
//! a freeze, never on by itself.

use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{Duration, Instant};

use tauri::ipc::Invoke;
use tauri::{AppHandle, Runtime};

use crate::log;

/// A frame or two late is nothing anybody sees; this long is a hitch.
const LONG: Duration = Duration::from_millis(120);
/// So many lines a run: a slow computer is not told so all day.
const LINES: u32 = 40;

static LOGGED: AtomicU32 = AtomicU32::new(0);

fn measuring() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var_os("NOBI_BUSY").is_some())
}

/// The commands' handler, with an eye on how long each keeps the main thread.
/// (One that runs beside it has only been started when this measures.)
pub fn timed<R: Runtime>(
    handler: impl Fn(Invoke<R>) -> bool + Send + Sync + 'static,
) -> impl Fn(Invoke<R>) -> bool + Send + Sync + 'static {
    move |invoke| {
        let command = invoke.message.command().to_string();
        let start = Instant::now();
        let known = handler(invoke);
        took(&command, start.elapsed());
        known
    }
}

/// `what` kept the main thread for so long.
pub fn took(what: &str, time: Duration) {
    if measuring() && time >= Duration::from_millis(2) {
        eprintln!("BUSY {what} {} ms", time.as_millis());
    }
    if time >= LONG && LOGGED.fetch_add(1, Ordering::Relaxed) < LINES {
        log::line(format!("{what} kept the windows waiting for {} ms", time.as_millis()));
    }
}

/// `NOBI_BUSY=1`: how long the main thread takes to answer, whenever that is long.
pub fn watch(app: &AppHandle) {
    if !measuring() {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let started = Instant::now();
        loop {
            std::thread::sleep(Duration::from_millis(12));
            let (tx, rx) = std::sync::mpsc::channel();
            let asked = Instant::now();
            let answer = move || {
                let _ = tx.send(());
            };
            if app.run_on_main_thread(answer).is_err() || rx.recv().is_err() {
                return;
            }
            let time = asked.elapsed();
            if time >= Duration::from_millis(24) {
                eprintln!("STALL at {:.2} s: {} ms", started.elapsed().as_secs_f64(), time.as_millis());
            }
        }
    });
}
