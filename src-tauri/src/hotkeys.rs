// Global shortcuts. They work whatever window has focus, which is the point —
// and also why "allow" is off by default and never covers high or critical risk
// (any program can synthesise keystrokes; Rust refuses a plain allow for those).
//
// The island turns the `hotkey` event into a decision, but an approval "via the
// hotkey" is only believed when the OS really reported a press of the allow
// shortcut a moment earlier: a page cannot claim one (`take_allow_press`).
//
// Windows and macOS register them through Tauri's global-shortcut plugin; Linux
// grabs them on X11 itself (`x11.rs`), since the plugin's X11 backend wakes 20
// times a second for as long as the app runs.

use std::sync::{Mutex, PoisonError, TryLockError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::Shortcut;

use crate::i18n::{pick, say};
use crate::island::WINDOW_LABEL;
use crate::settings::Settings;
use crate::Shared;

pub mod letters;
#[cfg(target_os = "linux")]
mod x11;

/// When the allow shortcut was last pressed.
static ALLOW_PRESSED: Mutex<Option<Instant>> = Mutex::new(None);

/// The last press of the allow shortcut, if it came within `window`. Each press
/// backs one approval: taking it uses it up.
pub fn take_allow_press(window: Duration) -> Option<Instant> {
    let at = ALLOW_PRESSED.lock().unwrap().take()?;
    (at.elapsed() <= window).then_some(at)
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyStatus {
    pub action: &'static str,
    pub accel: String,
    pub ok: bool,
    /// A press of it reaches Nobi, whatever window is in front: only then may a page name it.
    pub heard: bool,
    pub error: Option<String>,
}

impl HotkeyStatus {
    /// `everywhere`: this desktop passes the keys of every window on.
    fn new(action: &'static str, accel: String, result: Result<(), String>, everywhere: bool) -> Self {
        let ok = result.is_ok();
        HotkeyStatus { heard: ok && everywhere && !accel.is_empty(), action, accel, ok, error: result.err() }
    }
}

/// On Wayland Nobi's grabs are XWayland's, which hears the keys of X11 windows only (docs/install.md, "Wayland").
fn everywhere() -> bool {
    !(cfg!(target_os = "linux") && std::env::var_os("WAYLAND_DISPLAY").is_some())
}

/// What a press of a shortcut does, whichever way it was registered.
fn pressed(app: &AppHandle, action: &'static str) {
    if action == "allow" {
        *ALLOW_PRESSED.lock().unwrap() = Some(Instant::now());
    }
    match action {
        "dnd" => crate::toggle_dnd(app),
        "mascot" => crate::presence::toggle(app),
        "assistant" => crate::talk::toggle(app),
        "look" => {
            crate::look::now(app, crate::look::Door::Key);
        }
        "talk" => crate::live::press(app),
        "dictate" => crate::dictate::key(app, true),
        ESCAPES => crate::carry::back(),
        _ => {
            crate::revive::wanted(app, WINDOW_LABEL);
            let _ = app.emit_to(WINDOW_LABEL, "hotkey", action);
        }
    }
}

/// A shortcut that was held is let go of. Only one of them is held: the others are presses.
#[cfg(not(target_os = "linux"))]
fn released(app: &AppHandle, action: &'static str) {
    if action == "dictate" {
        crate::dictate::key(app, false);
    }
}

/// Whether somebody can be spoken to instead of typing on this system (`dictate.rs`): Linux has no dictation of its
/// own, and its web view no microphone.
const HEARS_DICTATION: bool = cfg!(not(target_os = "linux"));

/// Escape, for as long as a hand has the island.
const ESCAPES: &str = "island-back";

/// The island is in a hand (`carry.rs`): Escape is Nobi's for that long, and closes nothing in the window below. Not
/// on the main thread (`TURN`). Another program may have it; the other button of the mouse calls it off as well.
pub fn takes_escape(app: &AppHandle, on: bool) {
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    let escape = Shortcut::new(None, tauri_plugin_global_shortcut::Code::Escape);
    if on {
        // It may have been let go of before this came to its turn.
        if crate::carry::holds() {
            let _ = backend::add(app, ESCAPES, escape);
        }
    } else {
        backend::remove(app, escape);
    }
}

/// What starting Nobi once more may ask of the one that runs, named like the shortcut that
/// does it: `nobi toggle`. For keys bound in the desktop's own settings, as on Wayland, where
/// Nobi's shortcuts are heard in X11 windows only. Nothing here lets a request through, quiets
/// Nobi or lowers the watch: any program can start this one.
pub const BY_COMMAND: [&str; 7] = ["toggle", "deny", "stop", "assistant", "look", "mascot", "launch"];

fn command(argv: &[String]) -> Option<&'static str> {
    BY_COMMAND.into_iter().find(|word| argv.get(1).is_some_and(|arg| arg == word))
}

/// Does what a second start asks for; false when it asked for nothing.
pub fn asked_by_command(app: &AppHandle, argv: &[String]) -> bool {
    let Some(action) = command(argv) else { return false };
    pressed(app, action);
    true
}

/// The message for a shortcut the OS would not register. The reason it gave, if any, is
/// English and for programmers: it goes into the log.
fn taken(detail: Option<&str>) -> String {
    if let Some(detail) = detail {
        crate::log::line(format!("a shortcut was refused: {detail}"));
    }
    pick("another app may be using it", "başka bir uygulama kullanıyor olabilir").to_string()
}

/// One after the other: a recorder that ends, one that begins and a save come together. Never
/// waited for on the main thread, which Windows and macOS need for the registering itself.
static TURN: Mutex<()> = Mutex::new(());

/// Does `now`, or `later` once whoever has the turn is done: nobody who asks waits for that. It may be the main
/// thread, and they for it.
fn in_turn(turn: &'static Mutex<()>, now: impl FnOnce(), later: impl FnOnce() + Send + 'static) {
    let _mine = match turn.try_lock() {
        Ok(mine) => mine,
        Err(TryLockError::Poisoned(mine)) => mine.into_inner(),
        Err(TryLockError::WouldBlock) => {
            std::thread::spawn(move || {
                let _mine = turn.lock().unwrap_or_else(PoisonError::into_inner);
                later();
            });
            return;
        }
    };
    now();
}

/// Replaces every registration with the ones in `s`, or with what is chosen by then.
pub fn apply(app: &AppHandle, s: &Settings) {
    let handle = app.clone();
    in_turn(&TURN, || register(app, s), move || register(&handle, &crate::current(&handle)));
}

/// Keeps what became of each one, and tells the windows (`hotkeys-changed`): none of them names a shortcut that
/// another program has.
fn register(app: &AppHandle, s: &Settings) {
    backend::clear(app);
    let hotkeys = &s.hotkeys;
    let mut out = Vec::new();
    for (action, accel) in [
        ("toggle", &hotkeys.toggle),
        ("deny", &hotkeys.deny),
        ("allow", &hotkeys.allow),
        ("dnd", &hotkeys.dnd),
        ("assistant", &hotkeys.assistant),
        ("look", &hotkeys.look),
        ("talk", &hotkeys.talk),
        ("dictate", &hotkeys.dictate),
        ("stop", &hotkeys.stop),
        ("mascot", &hotkeys.mascot),
        ("launch", &hotkeys.launch),
    ] {
        let accel = accel.trim().to_string();
        // Nothing listens there yet: a key that does nothing is taken from nobody.
        let result = if accel.is_empty() || (action == "dictate" && !HEARS_DICTATION) {
            Ok(())
        } else if let Some(letter) = letters::typed(&accel) {
            // Taken, nobody could type it any more, in any program.
            Err(say!(
                "types “{letter}” on your keyboard, so Nobi leaves it alone: choose another",
                "klavyende “{letter}” yazıyor, Nobi bu yüzden almıyor: başka bir tane seç",
                letter = letter
            ))
        } else {
            accel
                .parse::<Shortcut>()
                .map_err(|e| say!("unrecognised shortcut: {err}", "tanınmayan kısayol: {err}", err = e))
                .and_then(|sc| backend::add(app, action, sc))
        };
        if let Err(err) = &result {
            crate::log::line(format!("hotkey {action} {accel}: {err}"));
        }
        out.push(HotkeyStatus::new(action, accel, result, everywhere()));
    }
    app.state::<Shared>().hotkeys.lock().unwrap().clone_from(&out);
    let _ = app.emit("hotkeys-changed", out);
}

/// A shortcut is being recorded (`rest`). Counts up, so that the last rest's own end is told from the next one's.
static RESTS: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
/// However the recording ends, the shortcuts are back after this.
const LONGEST_REST: std::time::Duration = std::time::Duration::from_secs(20);

/// The window with the recorder went: they are taken again, from any thread.
pub fn end_rest(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || rest(&app, false));
}

/// Lets go of every shortcut while one is recorded, and takes them again. Not on the main
/// thread (`TURN`).
pub fn rest(app: &AppHandle, on: bool) {
    use std::sync::atomic::Ordering::SeqCst;
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    // Odd: they rest.
    let was = RESTS.load(SeqCst);
    if (was % 2 == 1) == on {
        return;
    }
    RESTS.store(was + 1, SeqCst);
    if !on {
        register(app, &crate::current(app));
        return;
    }
    backend::clear(app);
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(LONGEST_REST);
        if RESTS.load(SeqCst) == was + 1 {
            rest(&app, false);
        }
    });
}

/// Windows and macOS: Tauri's global-shortcut plugin.
#[cfg(not(target_os = "linux"))]
mod backend {
    use tauri::AppHandle;
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

    /// All of it on the main thread, where a press is heard: the plugin keeps its list locked while it
    /// waits for that thread. A shortcut pressed just then would wait there for the list, and Nobi with it
    /// for ever.
    pub fn clear(app: &AppHandle) {
        let (done, cleared) = std::sync::mpsc::channel();
        let handle = app.clone();
        let asked = crate::busy::on_main(app, "hotkeys::clear", move || {
            let _ = handle.global_shortcut().unregister_all();
            let _ = done.send(());
        });
        if asked.is_ok() {
            let _ = cleared.recv();
        }
    }

    pub fn add(app: &AppHandle, action: &'static str, shortcut: Shortcut) -> Result<(), String> {
        app.global_shortcut()
            .on_shortcut(shortcut, move |app, _sc, ev| match ev.state {
                ShortcutState::Pressed => super::pressed(app, action),
                ShortcutState::Released => super::released(app, action),
            })
            .map_err(|e| super::taken(Some(&e.to_string())))
    }

    /// One alone, on the main thread like `clear`.
    pub fn remove(app: &AppHandle, shortcut: Shortcut) {
        let handle = app.clone();
        let _ = crate::busy::on_main(app, "hotkeys::remove", move || {
            let _ = handle.global_shortcut().unregister(shortcut);
        });
    }
}

/// Linux: Nobi's own grabs on X11, made on the first shortcut that is set.
#[cfg(target_os = "linux")]
mod backend {
    use std::sync::OnceLock;

    use tauri::AppHandle;
    use tauri_plugin_global_shortcut::Shortcut;

    use super::x11::{GrabError, Grabber};
    use crate::i18n::{pick, say};

    static GRABBER: OnceLock<Result<Grabber, String>> = OnceLock::new();

    pub fn clear(_app: &AppHandle) {
        if let Some(Ok(grabber)) = GRABBER.get() {
            grabber.clear();
        }
    }

    pub fn remove(_app: &AppHandle, shortcut: Shortcut) {
        if let Some(Ok(grabber)) = GRABBER.get() {
            grabber.remove(&shortcut);
        }
    }

    pub fn add(app: &AppHandle, action: &'static str, shortcut: Shortcut) -> Result<(), String> {
        let grabber = GRABBER.get_or_init(|| {
            let app = app.clone();
            Grabber::start(move |action| super::pressed(&app, action))
        });
        let grabber = grabber.as_ref().map_err(|err| {
            say!(
                "couldn't register: no connection to the X11 display ({err})",
                "kaydedilemedi: X11 ekranına bağlanılamadı ({err})",
                err = err
            )
        })?;
        grabber.add(action, &shortcut).map_err(|err| match err {
            GrabError::Taken => super::taken(None),
            GrabError::NoKey => pick(
                "couldn't register: this keyboard layout has no such key",
                "kaydedilemedi: bu klavye düzeninde bu tuş yok",
            )
            .to_string(),
            GrabError::X11(detail) => {
                say!("couldn't register: {detail}", "kaydedilemedi: {detail}", detail = detail)
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A settings page registers a shortcut, for which it needs the main thread, and that thread saves something, too:
    /// each waited for the other, for good.
    #[test]
    fn nobody_waits_while_somebody_else_registers() {
        static ONE: Mutex<()> = Mutex::new(());
        let (tell, told) = std::sync::mpsc::channel();
        let says = |word: &'static str| {
            let tell = tell.clone();
            move || tell.send(word).unwrap()
        };
        in_turn(&ONE, says("now"), says("later"));
        assert_eq!(told.recv(), Ok("now"));
        let theirs = ONE.lock().unwrap();
        in_turn(&ONE, says("now"), says("later"));
        assert!(told.recv_timeout(Duration::from_millis(50)).is_err(), "it isn't theirs yet");
        drop(theirs);
        assert_eq!(told.recv_timeout(Duration::from_secs(10)), Ok("later"));
    }

    #[test]
    fn a_second_start_can_ask_for_what_lets_nothing_through() {
        let asks = |words: &[&str]| command(&words.iter().map(|w| w.to_string()).collect::<Vec<_>>());
        assert_eq!(asks(&["nobi", "look"]), Some("look"));
        assert_eq!(asks(&["/usr/bin/nobi", "toggle", "x"]), Some("toggle"));
        for none in
            [&["nobi"][..], &[], &["nobi", "allow"], &["nobi", "dnd"], &["nobi", "pause"], &["nobi", "--toggle"]]
        {
            assert_eq!(asks(none), None, "{none:?}");
        }
        let shortcuts = serde_json::to_value(crate::settings::Hotkeys::default()).unwrap();
        assert!(BY_COMMAND.iter().all(|word| shortcuts.get(word).is_some()));
    }

    /// `nobi` is the relay's short name on most systems: a word it doesn't know does nothing there.
    #[test]
    fn the_relay_passes_on_the_same_words() {
        let relay = include_str!("../../hook/src/say.rs");
        let list = relay.split_once("const ISLAND: [&str; ").and_then(|(_, rest)| rest.split_once("= [")).unwrap().1;
        let list = list.split_once("];").unwrap().0;
        let mut words: Vec<&str> = list.split(',').map(|word| word.trim().trim_matches('"')).collect();
        let mut known = [&[""][..], &BY_COMMAND].concat();
        words.sort_unstable();
        known.sort_unstable();
        assert_eq!(words, known);
    }

    /// The card names the key that denies: one that another program has, or that only some windows pass on, denies nothing.
    #[test]
    fn a_shortcut_is_named_only_where_its_press_reaches_nobi() {
        let of = |accel: &str, result: Result<(), String>, everywhere| {
            let status = HotkeyStatus::new("deny", accel.into(), result, everywhere);
            (status.ok, status.heard, status.error)
        };
        assert_eq!(of("Ctrl+Alt+D", Ok(()), true), (true, true, None));
        assert_eq!(of("Ctrl+Alt+D", Ok(()), false), (true, false, None), "Wayland: nothing is wrong with it");
        assert_eq!(of("Ctrl+Alt+D", Err("taken".into()), true), (false, false, Some("taken".into())));
        assert_eq!(of("", Ok(()), true), (true, false, None), "none is set");
    }

    #[test]
    fn an_allow_press_backs_one_approval_shortly_after() {
        let window = Duration::from_millis(1500);
        *ALLOW_PRESSED.lock().unwrap() = None;
        assert_eq!(take_allow_press(window), None, "no press, no hotkey approval");
        let now = Instant::now();
        *ALLOW_PRESSED.lock().unwrap() = Some(now);
        assert_eq!(take_allow_press(window), Some(now));
        assert_eq!(take_allow_press(window), None, "used up by the first approval");
        if let Some(old) = now.checked_sub(Duration::from_secs(3)) {
            *ALLOW_PRESSED.lock().unwrap() = Some(old);
            assert_eq!(take_allow_press(window), None, "too long ago");
        }
    }
}
