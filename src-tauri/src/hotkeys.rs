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

use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tauri_plugin_global_shortcut::Shortcut;

use crate::i18n::is_tr;
use crate::island::WINDOW_LABEL;
use crate::settings::Hotkeys;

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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyStatus {
    pub action: &'static str,
    pub accel: String,
    pub ok: bool,
    pub error: Option<String>,
}

/// What a press of a shortcut does, whichever way it was registered.
fn pressed(app: &AppHandle, action: &'static str) {
    if action == "allow" {
        *ALLOW_PRESSED.lock().unwrap() = Some(Instant::now());
    }
    if action == "dnd" {
        crate::toggle_dnd(app);
    } else {
        let _ = app.emit_to(WINDOW_LABEL, "hotkey", action);
    }
}

/// The message for a shortcut the OS would not register, with the reason it
/// gave, if any.
fn taken(detail: Option<&str>) -> String {
    let head = if is_tr() {
        "kaydedilemedi (başka bir uygulama kullanıyor olabilir)"
    } else {
        "couldn't register (another app may be using it)"
    };
    match detail {
        Some(detail) => format!("{head}: {detail}"),
        None => head.to_string(),
    }
}

/// Replaces every registration with `hotkeys`; reports each one's fate.
pub fn apply(app: &AppHandle, hotkeys: &Hotkeys) -> Vec<HotkeyStatus> {
    backend::clear(app);
    let mut out = Vec::new();
    for (action, accel) in [
        ("toggle", &hotkeys.toggle),
        ("deny", &hotkeys.deny),
        ("allow", &hotkeys.allow),
        ("dnd", &hotkeys.dnd),
        ("assistant", &hotkeys.assistant),
    ] {
        let accel = accel.trim().to_string();
        if accel.is_empty() {
            out.push(HotkeyStatus { action, accel, ok: true, error: None });
            continue;
        }
        let result = accel
            .parse::<Shortcut>()
            .map_err(
                |e| if is_tr() { format!("tanınmayan kısayol: {e}") } else { format!("unrecognised shortcut: {e}") },
            )
            .and_then(|sc| backend::add(app, action, sc));
        match result {
            Ok(()) => out.push(HotkeyStatus { action, accel, ok: true, error: None }),
            Err(err) => {
                crate::log::line(format!("hotkey {action} {accel}: {err}"));
                out.push(HotkeyStatus { action, accel, ok: false, error: Some(err) });
            }
        }
    }
    out
}

/// Windows and macOS: Tauri's global-shortcut plugin.
#[cfg(not(target_os = "linux"))]
mod backend {
    use tauri::AppHandle;
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

    pub fn clear(app: &AppHandle) {
        let _ = app.global_shortcut().unregister_all();
    }

    pub fn add(app: &AppHandle, action: &'static str, shortcut: Shortcut) -> Result<(), String> {
        app.global_shortcut()
            .on_shortcut(shortcut, move |app, _sc, ev| {
                if ev.state == ShortcutState::Pressed {
                    super::pressed(app, action);
                }
            })
            .map_err(|e| super::taken(Some(&e.to_string())))
    }
}

/// Linux: Nobi's own grabs on X11, made on the first shortcut that is set.
#[cfg(target_os = "linux")]
mod backend {
    use std::sync::OnceLock;

    use tauri::AppHandle;
    use tauri_plugin_global_shortcut::Shortcut;

    use super::x11::{GrabError, Grabber};
    use crate::i18n::is_tr;

    static GRABBER: OnceLock<Result<Grabber, String>> = OnceLock::new();

    pub fn clear(_app: &AppHandle) {
        if let Some(Ok(grabber)) = GRABBER.get() {
            grabber.clear();
        }
    }

    pub fn add(app: &AppHandle, action: &'static str, shortcut: Shortcut) -> Result<(), String> {
        let grabber = GRABBER.get_or_init(|| {
            let app = app.clone();
            Grabber::start(move |action| super::pressed(&app, action))
        });
        let grabber = grabber.as_ref().map_err(|err| {
            if is_tr() {
                format!("kaydedilemedi: X11 ekranına bağlanılamadı ({err})")
            } else {
                format!("couldn't register: no connection to the X11 display ({err})")
            }
        })?;
        grabber.add(action, &shortcut).map_err(|err| match err {
            GrabError::Taken => super::taken(None),
            GrabError::NoKey => {
                if is_tr() {
                    "kaydedilemedi: bu klavye düzeninde bu tuş yok".to_string()
                } else {
                    "couldn't register: this keyboard layout has no such key".to_string()
                }
            }
            GrabError::X11(detail) => {
                if is_tr() {
                    format!("kaydedilemedi: {detail}")
                } else {
                    format!("couldn't register: {detail}")
                }
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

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
