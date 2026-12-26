//! What keeps the main thread busy. Everything Nobi shows hangs on that one
//! thread (the windows, the tray, the menus), so whatever takes it long freezes
//! all of them. A command that reads or writes a file, starts a program or
//! waits for one runs beside it (`#[tauri::command(async)]`); this notes in
//! nobi.log the ones that keep it too long all the same, and so it does with
//! what other threads have done there (`on_main`).
//!
//! It can also stand still for something that isn't ours: a window, a driver,
//! the system's own web view. `watch` asks it for an answer every few seconds,
//! and where none comes the log says what it was doing and, on Windows, whom it
//! waits for (`busy/win.rs`).
//!
//! With `NOBI_BUSY=1` in the environment it also asks the thread for an answer
//! many times a second and prints how long the longest took: for looking into
//! a freeze, never on by itself.

use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use tauri::ipc::Invoke;
use tauri::{AppHandle, Manager, Runtime, Wry};

use crate::log;

/// A frame or two late is nothing anybody sees; this long is a hitch.
const LONG: Duration = Duration::from_millis(120);
/// So many lines a run: a slow computer is not told so all day.
const LINES: u32 = 40;
/// So often the main thread is asked whether it is there.
const EVERY: Duration = Duration::from_secs(3);
/// So long it may take to say so. Windows calls a window hung after five seconds.
const STANDS: Duration = Duration::from_secs(3);
/// It gives no answer, and yet it doesn't hang: a menu is open, the computer has slept, or a window is being made, and
/// WebView2 has it look for messages meanwhile. It is looked at so often then, and so many times without a hand on it
/// are no menu any more.
const LOOKS: (Duration, u32) = (Duration::from_secs(2), 10);

static LOGGED: AtomicU32 = AtomicU32::new(0);
/// What the main thread is doing, the innermost last.
static DOING: Mutex<Vec<String>> = Mutex::new(Vec::new());
/// Something the user holds open has the main thread: a menu, a file on its way out.
static BY_HAND: AtomicU32 = AtomicU32::new(0);

#[cfg(windows)]
mod win;
#[cfg(windows)]
pub use win::no_stand_ins;

/// The innermost first: "island::take_keys, in talk_toggle".
fn inside() -> String {
    let all = doing();
    all.iter().rev().map(String::as_str).collect::<Vec<_>>().join(", in ")
}

fn doing() -> std::sync::MutexGuard<'static, Vec<String>> {
    DOING.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Notes what the main thread does, until it is dropped.
struct Doing(Instant);

impl Doing {
    fn begin(what: &str) -> Self {
        doing().push(what.to_string());
        Doing(Instant::now())
    }
}

impl Drop for Doing {
    fn drop(&mut self) {
        if let Some(what) = doing().pop() {
            // What the user holds open is no hitch.
            if BY_HAND.load(Ordering::SeqCst) == 0 && !std::thread::panicking() {
                took(&what, self.0.elapsed());
            }
        }
    }
}

/// As long as this is kept, the main thread belongs to the user's hand: a menu is open, or a file is carried.
/// (Windows and macOS turn in a circle of their own there.)
pub struct ByHand;

impl ByHand {
    pub fn begin() -> Self {
        BY_HAND.fetch_add(1, Ordering::SeqCst);
        ByHand
    }
}

impl Drop for ByHand {
    fn drop(&mut self) {
        BY_HAND.fetch_sub(1, Ordering::SeqCst);
    }
}

/// `run_on_main_thread`, with a name for what is done there.
pub fn on_main(at: &impl Manager<Wry>, what: &'static str, act: impl FnOnce() + Send + 'static) -> tauri::Result<()> {
    at.app_handle().run_on_main_thread(move || {
        let _doing = Doing::begin(what);
        act();
    })
}

/// Runs `what` on this thread, the main one, once it is out of whatever it is in now: called by the message loop itself.
/// tao puts by what comes in while it is in the middle of a turn, so anything with a loop of its own (a menu, a drag)
/// that began there would keep every window waiting until it is over.
#[cfg(windows)]
pub fn outside(what: impl FnOnce() + 'static) {
    use std::cell::RefCell;

    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{KillTimer, SetTimer};

    thread_local! {
        static NEXT: RefCell<Option<Box<dyn FnOnce()>>> = const { RefCell::new(None) };
    }

    unsafe extern "system" fn now(_: HWND, _: u32, timer: usize, _: u32) {
        // SAFETY: a timer of this thread's, without a window, as it was made below.
        let _ = unsafe { KillTimer(None, timer) };
        if let Some(what) = NEXT.with(|next| next.borrow_mut().take()) {
            what();
        }
    }

    NEXT.with(|next| next.replace(Some(Box::new(what))));
    // SAFETY: `now` has the shape of a TIMERPROC and touches this thread's own data only.
    unsafe { SetTimer(None, 0, 1, Some(now)) };
}

#[cfg(target_os = "macos")]
pub fn outside(what: impl FnOnce() + 'static) {
    use std::cell::Cell;
    use std::ffi::c_void;

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        static kCFRunLoopDefaultMode: *const c_void;
        fn CFRunLoopGetMain() -> *mut c_void;
        fn CFRunLoopPerformBlock(run_loop: *mut c_void, mode: *const c_void, block: *const c_void);
        fn CFRunLoopWakeUp(run_loop: *mut c_void);
    }

    let what = Cell::new(Some(what));
    let block = block2::RcBlock::new(move || {
        if let Some(what) = what.take() {
            what();
        }
    });
    let raw: *const block2::Block<dyn Fn()> = &*block;
    // SAFETY: the main run loop lives as long as the program, and keeps a
    // copy of the block; it calls it on the main thread, where this is.
    unsafe {
        let main = CFRunLoopGetMain();
        CFRunLoopPerformBlock(main, kCFRunLoopDefaultMode, raw.cast());
        CFRunLoopWakeUp(main);
    }
}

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
        let _doing = Doing::begin(invoke.message.command());
        handler(invoke)
    }
}

/// `what` kept the main thread for so long.
fn took(what: &str, time: Duration) {
    if measuring() && time >= Duration::from_millis(2) {
        eprintln!("BUSY {what} {} ms", time.as_millis());
    }
    if time >= LONG && LOGGED.fetch_add(1, Ordering::Relaxed) < LINES {
        log::line(format!("{what} kept the windows waiting for {} ms", time.as_millis()));
    }
}

/// Asks the main thread now and then whether it is there, and writes down what holds it when it isn't.
pub fn watch(app: &AppHandle) {
    if measuring() {
        measure(app);
    }
    #[cfg(windows)]
    let main = win::this_thread();
    let app = app.clone();
    let watches = move || loop {
        std::thread::sleep(EVERY);
        let (asked, Some(answer)) = (Instant::now(), ask(&app)) else { return };
        match answer.recv_timeout(STANDS) {
            Ok(()) => continue,
            Err(RecvTimeoutError::Disconnected) => return,
            Err(RecvTimeoutError::Timeout) => {}
        }
        let slept = asked.elapsed() > STANDS + Duration::from_secs(1);
        #[cfg(windows)]
        let hangs = !slept && win::hangs(main, &answer);
        #[cfg(not(windows))]
        let hangs = !slept && BY_HAND.load(Ordering::SeqCst) == 0;
        // Whether there is a main thread any more shows when it is asked the next time.
        if !hangs && !stays_away(&answer, || BY_HAND.load(Ordering::SeqCst) > 0, LOOKS) {
            continue;
        }
        let what = inside();
        let what = if what.is_empty() { "nothing of ours".to_string() } else { what };
        #[cfg(windows)]
        let what = format!("{what}{}", win::waits_for(main));
        let tells = LOGGED.fetch_add(1, Ordering::Relaxed) < LINES;
        if tells {
            log::line(format!("the windows stand still, for {} s by now: {what}", asked.elapsed().as_secs()));
        }
        #[cfg(windows)]
        let answered = win::until(main, &answer, asked);
        #[cfg(not(windows))]
        let answered = answer.recv().is_ok();
        if !answered {
            return;
        }
        if tells {
            log::line(format!("the windows go on after {:.1} s", asked.elapsed().as_secs_f64()));
        }
    };
    if let Err(err) = std::thread::Builder::new().name("nobi-watch".into()).spawn(watches) {
        log::line(format!("nobody watches over the windows: {err}"));
    }
}

/// Waits for the answer. True when there is none after `most` looks in a row that found nobody's hand on the thread.
fn stays_away(answer: &Receiver<()>, by_hand: impl Fn() -> bool, (every, most): (Duration, u32)) -> bool {
    let mut looks = 0;
    while looks < most {
        match answer.recv_timeout(every) {
            Err(RecvTimeoutError::Timeout) => looks = if by_hand() { 0 } else { looks + 1 },
            _ => return false,
        }
    }
    true
}

/// Waits until the main thread has done what lay before it, however long that takes. False: there is none any
/// more. Not to be asked on it.
pub fn has_its_turn(app: &AppHandle) -> bool {
    ask(app).is_some_and(|answer| answer.recv().is_ok())
}

/// None: there is no main thread any more.
fn ask(app: &AppHandle) -> Option<Receiver<()>> {
    let (tx, rx) = std::sync::mpsc::channel();
    let answer = move || {
        let _ = tx.send(());
    };
    app.run_on_main_thread(answer).ok().map(|_| rx)
}

/// `NOBI_BUSY=1`: how long the main thread takes to answer, whenever that is long.
fn measure(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        let started = Instant::now();
        loop {
            std::thread::sleep(Duration::from_millis(12));
            let asked = Instant::now();
            if ask(&app).is_none_or(|answer| answer.recv().is_err()) {
                return;
            }
            let time = asked.elapsed();
            if time >= Duration::from_millis(24) {
                eprintln!("STALL at {:.2} s: {} ms", started.elapsed().as_secs_f64(), time.as_millis());
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_is_done_inside_something_else_is_named_first() {
        let outer = Doing::begin("talk_toggle");
        {
            let _inner = Doing::begin("the bubble opens");
            assert_eq!(inside(), "the bubble opens, in talk_toggle");
        }
        assert_eq!(*doing(), ["talk_toggle"]);
        drop(outer);
        assert!(doing().is_empty());
    }

    /// A thread that waits in a loop of WebView2's own doesn't hang, as Windows sees it. Nobody heard of it, for good.
    #[test]
    fn whoever_stays_away_without_a_hand_on_it_is_told_in_the_end() {
        let looks = (Duration::from_millis(10), 5);
        let (tell, answer) = std::sync::mpsc::channel();
        assert!(stays_away(&answer, || false, looks));
        // A menu may stay open for as long as its user likes.
        let left = std::cell::Cell::new(20);
        let by_hand = || left.replace(left.get() - 1) > 0;
        let begun = Instant::now();
        assert!(stays_away(&answer, by_hand, looks) && begun.elapsed() >= Duration::from_millis(240));
        tell.send(()).unwrap();
        assert!(!stays_away(&answer, || false, looks), "it is back");
        drop(tell);
        assert!(!stays_away(&answer, || false, looks), "there is no thread any more");
    }

    #[test]
    fn a_hand_that_has_let_go_is_forgotten() {
        let one = ByHand::begin();
        let two = ByHand::begin();
        drop(one);
        assert_eq!(BY_HAND.load(Ordering::SeqCst), 1);
        drop(two);
        assert_eq!(BY_HAND.load(Ordering::SeqCst), 0);
    }
}
