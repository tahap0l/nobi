// Notification-area icon: Open, Weekly recap, Stop every agent, Settings, Pause, Do
// not disturb (also for an hour), Desktop mascot, Quit. Do not disturb and the desktop mascot carry a check
// mark while they are on.

use std::sync::{Mutex, PoisonError};

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Wry};

use crate::i18n::pick;
use crate::island::WINDOW_LABEL;
use crate::say;
use crate::settings::Settings;

const TRAY_ID: &str = "nobi";

/// The items that show a state, kept so their marks follow a change made
/// anywhere else (the island, a hotkey, Settings).
static CHECKS: Mutex<Vec<CheckMenuItem<Wry>>> = Mutex::new(Vec::new());

/// "Do not disturb", and until when, where that is known.
fn dnd_label(s: &Settings) -> String {
    let label = pick("Do not disturb", "Rahatsız etme");
    let ends = u64::try_from(s.dnd_until).ok().filter(|at| s.dnd && *at > 0);
    let Some((ends, east)) = ends.and_then(|at| Some((at as i64, crate::sys::utc_offset_min_at(at * 1000)?))) else {
        return label.into();
    };
    let minutes = (ends / 60 + i64::from(east)).rem_euclid(24 * 60);
    let at = format!("{:02}:{:02}", minutes / 60, minutes % 60);
    say!("Do not disturb (until {at})", "Rahatsız etme ({at} saatine kadar)", at = at)
}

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
        if item.id() == "dnd" {
            let _ = item.set_text(dnd_label(s));
        }
    }
}

/// GNOME: the menu is shown by an extension of the shell, which asks for its texts once, right after it has heard of the
/// menu, and now and then hears of nothing: as Ubuntu started up, the whole menu was there without a word in it. A text
/// that changes makes it ask for all of them when the menu is next opened. So one of them does, a moment later.
#[cfg(target_os = "linux")]
static SAYS_IT_AGAIN: crate::later::Later =
    crate::later::Later::new("tray-again", std::time::Duration::from_secs(4), |app| {
        let label = dnd_label(&crate::current(app));
        let items = CHECKS.lock().unwrap_or_else(PoisonError::into_inner).clone();
        let Some(item) = items.iter().find(|item| item.id() == "dnd") else { return };
        let _ = item.set_text(format!("{label} "));
        std::thread::sleep(std::time::Duration::from_millis(300));
        let _ = item.set_text(dnd_label(&crate::current(app)));
    });

fn menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let open = MenuItem::with_id(app, "open", pick("Open the island", "Adayı aç"), true, None::<&str>)?;
    // Last week's numbers on the island (src/island/island.ts showRecap), any day.
    let recap = MenuItem::with_id(app, "recap", pick("Weekly recap", "Haftalık özet"), true, None::<&str>)?;
    // The island asks each session to stop (src/island/island.ts stop).
    let stop = MenuItem::with_id(app, "stop", pick("Stop every agent", "Bütün ajanları durdur"), true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", pick("Settings…", "Ayarlar…"), true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "pause", pick("Pause / resume", "Duraklat / devam et"), true, None::<&str>)?;
    let s = crate::current(app);
    let [(dnd_id, dnd_on), (buddy_id, buddy_on)] = checks(&s);
    let dnd = CheckMenuItem::with_id(app, dnd_id, dnd_label(&s), true, dnd_on, None::<&str>)?;
    let hour = MenuItem::with_id(
        app,
        "dnd-hour",
        pick("Do not disturb for an hour", "Bir saat rahatsız etme"),
        true,
        None::<&str>,
    )?;
    let buddy = CheckMenuItem::with_id(
        app,
        buddy_id,
        pick("Desktop mascot", "Maskot masaüstünde"),
        true,
        buddy_on,
        None::<&str>,
    )?;
    *CHECKS.lock().unwrap_or_else(PoisonError::into_inner) = vec![dnd.clone(), buddy.clone()];
    let quit = MenuItem::with_id(app, "quit", pick("Quit", "Çıkış"), true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    Menu::with_items(app, &[&open, &recap, &stop, &sep1, &settings, &pause, &dnd, &hour, &buddy, &sep2, &quit])
}

pub fn build(app: &AppHandle) -> tauri::Result<()> {
    let mut builder =
        TrayIconBuilder::with_id(TRAY_ID).tooltip("Nobi").menu(&menu(app)?).on_menu_event(|app: &AppHandle, event| {
            // Every menu's choices come here, the mascot's own too.
            if crate::menu::chosen(app, event.id.as_ref()) {
                return;
            }
            match event.id.as_ref() {
                "quit" => app.exit(0),
                "settings" => crate::show_settings_window(app, None),
                "dnd" => {
                    crate::toggle_dnd(app);
                    sync(&crate::current(app));
                }
                "dnd-hour" => crate::set_dnd_for(app, true, Some("60")),
                "buddy" => {
                    crate::presence::toggle(app);
                    sync(&crate::current(app));
                }
                id => {
                    crate::revive::wanted(app, WINDOW_LABEL);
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
    #[cfg(target_os = "linux")]
    SAYS_IT_AGAIN.poke(app);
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
        #[cfg(target_os = "linux")]
        SAYS_IT_AGAIN.poke(app);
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
        // Until when, by the clock on the wall.
        assert!(!super::dnd_label(&Settings { dnd: true, ..Settings::default() }).contains(':'));
        let until = 1_798_000_000;
        let east = i64::from(crate::sys::utc_offset_min_at(until as u64 * 1000).unwrap());
        let wall = (until / 60 + east).rem_euclid(24 * 60);
        let said = super::dnd_label(&Settings { dnd: true, dnd_until: until, ..Settings::default() });
        assert!(said.contains(&format!("{:02}:{:02}", wall / 60, wall % 60)), "{said}");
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
