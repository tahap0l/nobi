// Notification-area icon: Open, Weekly recap, Stop every agent, Settings, Pause, Do
// not disturb, Desktop mascot, Quit. Do not disturb and the desktop mascot carry a check
// mark while they are on.

use std::sync::{Mutex, PoisonError};

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Wry};

use crate::i18n::pick;
use crate::island::WINDOW_LABEL;
use crate::settings::Settings;

const TRAY_ID: &str = "nobi";

/// The items that show a state, kept so their marks follow a change made
/// anywhere else (the island, a hotkey, Settings).
static CHECKS: Mutex<Vec<CheckMenuItem<Wry>>> = Mutex::new(Vec::new());

/// Which items are checked for these settings, by menu id.
fn checks(s: &Settings) -> [(&'static str, bool); 2] {
    [("dnd", s.dnd), ("buddy", s.buddy && !crate::presence::is_away_now(s))]
}

/// Puts the marks where the settings are. Also after a click on the item
/// itself: the menu flips its own mark, and the setting decides.
pub fn sync(s: &Settings) {
    // The marks are put in on the main thread, which may be waiting for this
    // list itself: not while holding it.
    let items = CHECKS.lock().unwrap_or_else(PoisonError::into_inner).clone();
    for item in &items {
        if let Some((_, on)) = checks(s).into_iter().find(|(id, _)| item.id() == *id) {
            let _ = item.set_checked(on);
        }
    }
}

fn menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let open = MenuItem::with_id(app, "open", pick("Open Nobi", "Nobi'yi aç"), true, None::<&str>)?;
    // Last week's numbers on the island (src/island/island.ts showRecap), any day.
    let recap = MenuItem::with_id(app, "recap", pick("Weekly recap", "Haftalık özet"), true, None::<&str>)?;
    // The island asks each session to stop (src/island/island.ts stop).
    let stop = MenuItem::with_id(app, "stop", pick("Stop every agent", "Bütün ajanları durdur"), true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", pick("Settings…", "Ayarlar…"), true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "pause", pick("Pause / resume", "Duraklat / devam et"), true, None::<&str>)?;
    let [(dnd_id, dnd_on), (buddy_id, buddy_on)] = checks(&crate::current(app));
    let dnd = CheckMenuItem::with_id(app, dnd_id, pick("Do not disturb", "Rahatsız etme"), true, dnd_on, None::<&str>)?;
    let buddy = CheckMenuItem::with_id(
        app,
        buddy_id,
        pick("Desktop mascot", "Masaüstü maskotu"),
        true,
        buddy_on,
        None::<&str>,
    )?;
    *CHECKS.lock().unwrap_or_else(PoisonError::into_inner) = vec![dnd.clone(), buddy.clone()];
    let quit = MenuItem::with_id(app, "quit", pick("Quit", "Çıkış"), true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    Menu::with_items(app, &[&open, &recap, &stop, &sep1, &settings, &pause, &dnd, &buddy, &sep2, &quit])
}

pub fn build(app: &AppHandle) -> tauri::Result<()> {
    let mut builder =
        TrayIconBuilder::with_id(TRAY_ID).tooltip("Nobi").menu(&menu(app)?).on_menu_event(|app: &AppHandle, event| {
            // Every menu's choices come here, the mascot's own too.
            if crate::mascot_menu::chosen(app, event.id.as_ref()) {
                return;
            }
            match event.id.as_ref() {
                "quit" => app.exit(0),
                "settings" => crate::show_settings_window(app, None),
                "dnd" => {
                    crate::toggle_dnd(app);
                    sync(&crate::current(app));
                }
                "buddy" => {
                    crate::presence::toggle(app);
                    sync(&crate::current(app));
                }
                id => {
                    let _ = app.emit_to(WINDOW_LABEL, "tray", id.to_string());
                }
            }
        });

    // macOS: a monochrome template the menu bar tints itself, for light, dark
    // and coloured menu bars alike; drawn 18 pt tall, so 36 px stays sharp on
    // Retina. Windows and Linux keep the colour owl.
    #[cfg(target_os = "macos")]
    {
        builder = builder.icon(menu_bar_icon()).icon_as_template(true);
    }
    #[cfg(not(target_os = "macos"))]
    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder.build(app)?;
    Ok(())
}

/// The owl's silhouette for the macOS menu bar: black, with the shape in the
/// alpha channel only (eyes and beak cut out), as template images are.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn menu_bar_icon() -> tauri::image::Image<'static> {
    tauri::include_image!("icons/tray-template.png")
}

/// Rebuilds the menu in the current language.
pub fn relabel(app: &AppHandle) {
    if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY_ID), menu(app)) {
        let _ = tray.set_menu(Some(menu));
    }
}

#[cfg(test)]
mod tests {
    use crate::settings::Settings;

    #[test]
    fn the_marks_follow_the_settings() {
        let s = Settings { dnd: true, buddy: false, ..Settings::default() };
        assert_eq!(super::checks(&s), [("dnd", true), ("buddy", false)]);
        let s = Settings { dnd: false, buddy: true, ..Settings::default() };
        assert_eq!(super::checks(&s), [("dnd", false), ("buddy", true)]);
    }

    #[test]
    fn the_menu_bar_owl_is_a_template_image() {
        let icon = super::menu_bar_icon();
        // 18 pt tall in the menu bar: twice that for Retina.
        assert_eq!((icon.width(), icon.height()), (36, 36));
        let px = icon.rgba();
        assert!(px.chunks(4).all(|p| p[..3] == [0, 0, 0]), "black only: a template's shape lives in its alpha");
        let solid = px.chunks(4).filter(|p| p[3] > 128).count();
        assert!((300..36 * 36 - 300).contains(&solid), "a silhouette, neither blank nor a full square: {solid}");
        // The macOS builder call, type-checked everywhere.
        let _ = tauri::tray::TrayIconBuilder::<tauri::Wry>::with_id("t").icon(icon).icon_as_template(true);
    }
}
