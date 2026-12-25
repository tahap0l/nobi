//! The folded island's own menu: a right click on it, or on the empty part of the open one's heading. Where it is
//! and how it behaves can be done here with a single press each, for whoever doesn't drag; the mascot's whole menu
//! is in it as well.

use tauri::{AppHandle, Emitter, WebviewWindow};

use crate::i18n::{pick, say};
use crate::menu::{self, Entry};
use crate::place::NAMED;
use crate::settings::{AppRule, Settings, APP_HOW};
use crate::{aside, carry, hold, island, mascot_menu};

/// Every id of this menu starts with this.
const OURS: &str = "island:";

/// The places by the names they have in `NAMED`, as Settings calls them (`place.…` in settings/i18n.ts).
fn called(place: &str) -> &'static str {
    match place {
        "top-left" => pick("Top left", "Sol üst"),
        "top-center" => pick("Top center", "Üst orta"),
        "top-right" => pick("Top right", "Sağ üst"),
        "left" => pick("Left side", "Sol kenar"),
        "right" => pick("Right side", "Sağ kenar"),
        "bottom-left" => pick("Bottom left", "Sol alt"),
        "bottom-center" => pick("Bottom center", "Alt orta"),
        _ => pick("Bottom right", "Sağ alt"),
    }
}

/// Where it is, if that has a name.
fn named(s: &Settings) -> Option<String> {
    match &s.island_spot {
        Some(spot) => spot.place.name().map(String::from),
        None => Some(format!("{}-{}", s.edge, s.position)),
    }
}

/// How things stand as the menu is opened.
struct Now {
    open: bool,
    /// There is a place to go back to.
    moved: bool,
    /// The program in front: its file, and the name people know.
    front: Option<(String, String)>,
}

fn entries(s: &Settings, now: &Now, mascot: Vec<Entry>) -> Vec<Entry> {
    let id = |what: &str| format!("{OURS}{what}");
    let item = |what: &str, text: &'static str| Entry::Item(id(what), text.into());
    let check = |what: &str, text: &'static str, on| Entry::Check(id(what), text.into(), on);
    let mut menu = vec![
        if now.open {
            item("fold", pick("Fold the island", "Adayı katla"))
        } else {
            item("open", pick("Open the island", "Adayı aç"))
        },
        item("away", pick("Out of the way", "Yoldan çekil")),
        Entry::Line,
    ];
    let is = named(s);
    let mut places: Vec<Entry> = NAMED
        .iter()
        .map(|(name, _)| check(&format!("put:{name}"), called(name), is.as_deref() == Some(*name)))
        .collect();
    if now.moved {
        places.push(Entry::Line);
        places.push(item("put:last", pick("Back to where it was", "Eski yerine")));
    }
    menu.push(Entry::More(pick("Place", "Yeri").into(), places));
    if let Some((file, name)) = &now.front {
        let how = s.island_apps.iter().find(|rule| rule.app.eq_ignore_ascii_case(file)).map(|rule| rule.how.as_str());
        let names =
            [pick("Always there", "Hep görünür"), pick("Stays small", "Küçük kalır"), pick("Hides", "Gizlenir")];
        let mut choices = vec![check("app:", pick("As everywhere", "Her yerdeki gibi"), how.is_none())];
        choices.extend(
            APP_HOW.iter().zip(names).map(|(each, name)| check(&format!("app:{each}"), name, how == Some(*each))),
        );
        menu.push(Entry::More(say!("While {app} is in front", "{app} öndeyken", app = name).into(), choices));
    }
    menu.push(Entry::Line);
    menu.push(Entry::More(pick("Mascot", "Maskot").into(), mascot));
    menu.push(item("settings", pick("Settings…", "Ayarlar…")));
    // As in the tray, which not every desktop has.
    menu.push(item("pause", pick("Pause / resume", "Duraklat / devam et")));
    menu
}

/// Whose rule the menu that is open would change: the program in front as it was opened.
static FRONT: std::sync::Mutex<Option<(String, String)>> = std::sync::Mutex::new(None);

fn front() -> std::sync::MutexGuard<'static, Option<(String, String)>> {
    FRONT.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
}

/// A right click on the island. `open`: it is unfolded. `less`: the system asks for less movement.
#[tauri::command(async)]
pub fn island_menu(app: AppHandle, window: WebviewWindow, open: bool, less: bool) {
    hold::asks_for_less(less);
    // Asked on this thread: naming a program may read its file.
    let now = Now { open, moved: carry::has_been_elsewhere(), front: aside::in_front(&app) };
    front().clone_from(&now.front);
    let handle = app.clone();
    let _ = crate::busy::on_main(&app, "island_menu::island_menu", move || {
        let _open = crate::busy::ByHand::begin();
        let entries = entries(&crate::current(&handle), &now, mascot_menu::now(&handle, less));
        menu::show(&handle, &window, entries);
    });
}

/// Something was chosen in it; false when that was in another menu.
pub fn chosen(app: &AppHandle, id: &str) -> bool {
    let Some(what) = id.strip_prefix(OURS) else { return false };
    match what.split_once(':') {
        Some(("put", place)) => carry::puts(app, place, hold::less()),
        Some(("app", how)) => {
            let Some((file, name)) = front().clone() else { return true };
            let mut s = crate::current(app);
            s.island_apps.retain(|rule| !rule.app.eq_ignore_ascii_case(&file));
            if !how.is_empty() {
                s.island_apps.push(AppRule { app: file, name, how: how.into() });
            }
            crate::store(app, s);
        }
        _ => match what {
            "settings" => crate::show_settings_window(app, Some("ada")),
            // The page opens it, folds it, or has it step aside until the pointer has been away.
            "open" | "fold" | "away" => {
                let _ = app.emit_to(island::WINDOW_LABEL, "island-do", what);
            }
            "pause" => {
                let _ = app.emit_to(island::WINDOW_LABEL, "tray", what);
            }
            _ => {}
        },
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::place::{Along, From, Place, Spot};

    fn ids(entries: &[Entry]) -> Vec<(String, Option<bool>)> {
        entries
            .iter()
            .flat_map(|entry| match entry {
                Entry::Line => vec![],
                Entry::Item(id, _) => vec![(id.clone(), None)],
                Entry::Check(id, _, on) => vec![(id.clone(), Some(*on))],
                Entry::More(_, entries) => ids(entries),
            })
            .collect()
    }

    fn marked(entries: &[Entry]) -> Vec<String> {
        ids(entries).into_iter().filter(|(_, on)| *on == Some(true)).map(|(id, _)| id).collect()
    }

    fn now(front: Option<&str>) -> Now {
        Now { open: false, moved: false, front: front.map(|file| (file.into(), "Visual Studio Code".into())) }
    }

    #[test]
    fn the_mark_is_at_the_place_it_has() {
        let s = Settings::default();
        assert_eq!(marked(&entries(&s, &now(None), vec![])), ["island:put:top-center"], "as it comes");
        let old = Settings { position: "right".into(), edge: "bottom".into(), ..s.clone() };
        assert_eq!(marked(&entries(&old, &now(None), vec![])), ["island:put:bottom-right"]);
        let side = Spot { on: String::new(), place: Place::by_name("left").unwrap() };
        let put = Settings { island_spot: Some(side.clone()), ..s.clone() };
        assert_eq!(marked(&entries(&put, &now(None), vec![])), ["island:put:left"]);
        let free = Spot { place: Place { y: Along(From::Center, 40.0), ..side.place }, ..side };
        let left = Settings { island_spot: Some(free), ..s };
        assert!(marked(&entries(&left, &now(None), vec![])).is_empty(), "it has been left somewhere else");
    }

    #[test]
    fn it_offers_the_way_back_only_after_a_move() {
        let has = |now: &Now, id: &str| ids(&entries(&Settings::default(), now, vec![])).iter().any(|(is, _)| is == id);
        assert!(!has(&now(None), "island:put:last"));
        assert!(has(&Now { moved: true, ..now(None) }, "island:put:last"));
        assert!(has(&now(None), "island:open") && !has(&now(None), "island:fold"));
        assert!(has(&Now { open: true, ..now(None) }, "island:fold"));
    }

    #[test]
    fn a_program_in_front_has_its_rule_here() {
        let rule = AppRule { app: "Code.exe".into(), name: "Code".into(), how: "stay".into() };
        let s = Settings { island_apps: vec![rule], ..Settings::default() };
        let of = |s: &Settings, front: &str| {
            let all = entries(s, &now(Some(front)), vec![]);
            let on = marked(&all);
            on.into_iter().find(|id| id.starts_with("island:app:"))
        };
        assert_eq!(of(&s, "code.exe").as_deref(), Some("island:app:stay"));
        assert_eq!(of(&s, "chrome.exe").as_deref(), Some("island:app:"), "as everywhere");
        let all = ids(&entries(&s, &now(Some("code.exe")), vec![]));
        let offers: Vec<&str> = all.iter().filter_map(|(id, _)| id.strip_prefix("island:app:")).collect();
        assert_eq!(offers, ["", "stay", "small", "hide"]);
        assert!(!ids(&entries(&s, &now(None), vec![])).iter().any(|(id, _)| id.starts_with("island:app:")));
    }

    #[test]
    fn the_eight_places_have_eight_names() {
        let names: std::collections::BTreeSet<&str> = NAMED.iter().map(|(name, _)| called(name)).collect();
        assert_eq!(names.len(), 8);
    }
}
