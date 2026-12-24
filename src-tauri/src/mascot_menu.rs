//! The mascot's own menu: a right click on it, on the desktop or on the island.
//!
//! It is the system's menu, so it looks and works like every other one there,
//! keyboard and screen reader included. What stands in it is plain data
//! (`entries`), made for how things are at that moment.
//!
//! A menu stays open until something is chosen, and the systems wait for that
//! inside the call that shows it. Called from one of tao's own callbacks, that
//! would hold back everything else the windows are told until then, a request
//! that needs the user included: so it is shown from outside of them.

use tauri::{AppHandle, Emitter, WebviewWindow};

use crate::i18n::pick;
use crate::settings::Settings;
use crate::{buddy, hold, presence, stand};

/// Every id of the mascot's menu starts with this; the rest is the tray's.
const OURS: &str = "mascot:";

enum Entry {
    Item(String, &'static str),
    /// With a mark while it is on.
    Check(String, &'static str, bool),
    More(&'static str, Vec<Entry>),
    Line,
}

/// The mascots, by the names their files have (`MASCOT_THEMES`), as the menu calls them.
fn names() -> Vec<(&'static str, &'static str)> {
    vec![
        ("owl", pick("Owl", "Baykuş")),
        ("wolf", pick("Wolf", "Kurt")),
        ("hawk", pick("Hawk", "Şahin")),
        ("octopus", pick("Octopus", "Ahtapot")),
        ("lion", pick("Lion", "Aslan")),
        ("canary", pick("Canary", "Kanarya")),
        ("eagle", pick("Eagle", "Kartal")),
        ("fox", pick("Fox", "Tilki")),
        ("kangal", pick("Kangal", "Kangal")),
        ("vancat", pick("Van cat", "Van kedisi")),
        ("panda", pick("Panda", "Panda")),
        ("penguin", pick("Penguin", "Penguen")),
        ("dragon", pick("Dragon", "Ejderha")),
        ("chameleon", pick("Chameleon", "Bukalemun")),
        ("robot", pick("Robot", "Robot")),
        ("ghost", pick("Ghost", "Hayalet")),
        ("astronaut", pick("Astronaut", "Astronot")),
        ("cloud", pick("Cloud", "Bulut")),
        ("lantern", pick("Lantern", "Fener")),
        ("nazar", pick("Evil eye bead", "Nazar boncuğu")),
        ("cactus", pick("Cactus", "Kaktüs")),
        ("mushroom", pick("Mushroom", "Mantar")),
    ]
}

/// What it can wear, by the names in `settings::OUTFITS`.
fn clothes() -> [(&'static str, &'static str); 10] {
    [
        ("none", pick("Nothing", "Hiçbiri")),
        ("season", pick("By the season", "Mevsime göre")),
        ("beanie", pick("Knitted hat", "Yün bere")),
        ("party", pick("Party hat", "Parti şapkası")),
        ("crown", pick("Crown", "Taç")),
        ("cap", pick("Cap", "Kasket")),
        ("beret", pick("Beret", "Ressam beresi")),
        ("flower", pick("Flower", "Çiçek")),
        ("bow", pick("Bow", "Fiyonk")),
        ("shades", pick("Sunglasses", "Güneş gözlüğü")),
    ]
}

/// The sizes offered by name; the slider in Settings has all of them.
const SIZES: [u32; 4] = [75, 100, 140, 200];

/// How lively it is (`src/core/lively.ts`): what each choice makes of `buddy_when` and `buddy_roam`.
const LIVELY: [(&str, &str, Option<&str>); 4] = [
    ("needed", "needed", None),
    ("calm", "always", Some("still")),
    ("normal", "always", Some("near")),
    ("lively", "always", Some("far")),
];

/// `less`: the system asks for less movement. One that keeps still for that is calm, whatever it would be otherwise.
fn is_so_lively(s: &Settings, (_, when, roam): (&str, &str, Option<&str>), less: bool) -> bool {
    let is = if hold::keeps_still(s, less) { "still" } else { s.buddy_roam.as_str() };
    s.buddy_when == when && roam.is_none_or(|roam| roam == is)
}

/// Whoever wants it normal or lively while the system asks for `less` has seen that it keeps still, and wants it to
/// move all the same. Whoever wants it calm leaves that to the system again.
fn be_lively(s: &mut Settings, how: &str, less: bool) {
    let Some((_, when, roam)) = LIVELY.into_iter().find(|(id, ..)| *id == how) else { return };
    s.buddy_when = when.into();
    let Some(roam) = roam else { return };
    s.buddy_roam = roam.into();
    if roam == "still" {
        s.buddy_motion = "auto".into();
    } else if less {
        s.buddy_motion = "on".into();
    }
}

/// The menu for how things stand: whether the mascot is `out`, and `astray`, away from where it lives, and whether
/// the system asks for `less` movement. Short on purpose: what is set once and left is in Settings.
fn entries(s: &Settings, out: bool, astray: bool, less: bool) -> Vec<Entry> {
    let item = |id: &str, text| Entry::Item(format!("{OURS}{id}"), text);
    let check = |id: &str, text, on| Entry::Check(format!("{OURS}{id}"), text, on);
    let mut menu = vec![
        item("talk", pick("Ask me something…", "Bana bir şey sor…")),
        item("look", pick("Look at my screen", "Ekranıma bak")),
        item("today", pick("What's on today", "Bugün ne var")),
        Entry::Line,
    ];
    // Talking with it out loud (live.rs), where the web view can: Linux' can't.
    if cfg!(not(target_os = "linux")) {
        let on = crate::live::is_on();
        let (id, text) = if on {
            ("hang-up", pick("End the talk", "Konuşmayı bitir"))
        } else {
            ("live", pick("Talk to me…", "Konuşalım…"))
        };
        menu.insert(1, item(id, text));
    }
    if out {
        let hidden = !s.buddy_edge.is_empty();
        menu.push(Entry::More(
            pick("Hide", "Gizle"),
            vec![
                item("away:15", pick("For 15 minutes", "15 dakika")),
                item("away:60", pick("For an hour", "1 saat")),
                item("away:morning", pick("Until the morning", "Sabaha kadar")),
                item("away:called", pick("Until I call it", "Ben çağırana kadar")),
                Entry::Line,
                check(if hidden { "do:home" } else { "do:edge" }, pick("Behind the edge", "Kenarın arkasına"), hidden),
            ],
        ));
        menu.push(item("do:nap", pick("Take a nap", "Biraz uyusun")));
        if astray && !hidden {
            menu.push(item("do:home", pick("Back to its place", "Yerine dönsün")));
        }
    } else {
        menu.push(item("back", pick("Call the mascot back", "Maskotu geri çağır")));
    }
    let lively = [
        pick("Only when needed", "Yalnızca gerekince"),
        pick("Calm", "Sakin"),
        pick("Normal", "Normal"),
        pick("Lively", "Hareketli"),
    ];
    menu.push(Entry::More(
        pick("How lively", "Ne kadar hareketli"),
        LIVELY
            .into_iter()
            .zip(lively)
            .map(|(how, name)| check(&format!("lively:{}", how.0), name, is_so_lively(s, how, less)))
            .collect(),
    ));
    let sizes = [pick("Small", "Küçük"), pick("Medium", "Orta"), pick("Large", "Büyük"), pick("Huge", "Kocaman")];
    let mascots = names()
        .into_iter()
        .map(|(theme, name)| check(&format!("theme:{theme}"), name, s.mascot_theme == theme))
        .collect();
    let outfits = clothes()
        .into_iter()
        .map(|(outfit, name)| check(&format!("outfit:{outfit}"), name, s.mascot_outfit == outfit))
        .collect();
    let sizes = SIZES
        .into_iter()
        .zip(sizes)
        .map(|(percent, name)| check(&format!("size:{percent}"), name, s.buddy_size == percent))
        .collect();
    menu.push(Entry::More(
        pick("Looks", "Görünüş"),
        vec![
            Entry::More(pick("Mascot", "Maskot"), mascots),
            Entry::More(pick("Clothes", "Kıyafet"), outfits),
            Entry::More(pick("Size", "Boyut"), sizes),
        ],
    ));
    menu.push(Entry::Line);
    menu.push(item("open", pick("Open the island", "Adayı aç")));
    menu.push(item("settings", pick("Settings…", "Ayarlar…")));
    if s.buddy {
        menu.push(item("off", pick("Turn the desktop mascot off", "Masaüstü maskotunu kapat")));
    }
    menu
}

/// Away from where it lives: on a stroll, or left where one ended.
fn astray(app: &AppHandle, s: &Settings) -> bool {
    let (Some((at, size)), Some(home)) = (stand::mascot(), buddy::home(app, s)) else { return false };
    (at.0 - home.0).hypot(at.1 - home.1) > 0.4 * size.0
}

/// A right click on the mascot: its menu, at the pointer. `less`: the system asks for less movement.
#[tauri::command]
pub fn buddy_menu(app: AppHandle, window: WebviewWindow, less: bool) {
    hold::asks_for_less(less);
    let handle = app.clone();
    let _ = crate::busy::on_main(&app, "mascot_menu::buddy_menu", move || {
        let _open = crate::busy::ByHand::begin();
        let s = crate::current(&handle);
        let entries = entries(&s, presence::is_out(), astray(&handle, &s), less);
        native::show(&handle, &window, entries);
    });
}

/// Something was chosen in a menu; false for one of the tray's items.
pub fn chosen(app: &AppHandle, id: &str) -> bool {
    let Some(what) = id.strip_prefix(OURS) else { return false };
    let change = |change: &dyn Fn(&mut Settings)| {
        let mut s = crate::current(app);
        change(&mut s);
        crate::store(app, s);
    };
    match what.split_once(':') {
        Some(("away", choice)) => presence::send_away(app, choice),
        Some(("do", what)) => {
            let _ = app.emit_to(buddy::LABEL, "buddy-do", what);
        }
        Some(("theme", theme)) => change(&|s| s.mascot_theme = theme.into()),
        Some(("outfit", outfit)) => change(&|s| {
            s.mascot_outfit = outfit.into();
            s.knitted = s.knitted.taken_off();
        }),
        Some(("size", percent)) => change(&|s| s.buddy_size = percent.parse().unwrap_or(s.buddy_size)),
        // As the system stood when the menu was opened: that is what the choice was made on.
        Some(("lively", how)) => change(&|s| be_lively(s, how, hold::less())),
        _ => match what {
            "talk" => crate::talk::toggle(app),
            "look" => {
                crate::look::now(app, crate::look::Door::Menu);
            }
            "today" => crate::talk::open(app, crate::talk::Wish { how: "today".into(), ..Default::default() }),
            "live" => crate::talk::say(app, "talk", ""),
            "hang-up" => crate::live::end(app, "user"),
            "open" => buddy::buddy_open_island(app.clone()),
            "back" => presence::call(app),
            "settings" => crate::show_settings_window(app, Some("maskot")),
            "off" => change(&|s| s.buddy = false),
            _ => {}
        },
    }
    true
}

/// Linux: a GTK menu, which needs nobody to wait for it.
#[cfg(target_os = "linux")]
mod native {
    use std::cell::RefCell;

    use gtk::gdk::{self, prelude::*};
    use gtk::glib::{self, translate::ToGlibPtr};
    use gtk::prelude::*;
    use tauri::{AppHandle, WebviewWindow};

    use super::Entry;

    thread_local! {
        /// The menu on the screen: gone as soon as nobody holds it.
        static SHOWN: RefCell<Option<gtk::Menu>> = const { RefCell::new(None) };
    }

    fn made(app: &AppHandle, entries: Vec<Entry>) -> gtk::Menu {
        let menu = gtk::Menu::new();
        let answers = |item: &gtk::MenuItem, id: String| {
            let app = app.clone();
            item.connect_activate(move |_| {
                super::chosen(&app, &id);
            });
        };
        for entry in entries {
            let item: gtk::MenuItem = match entry {
                Entry::Line => gtk::SeparatorMenuItem::new().upcast(),
                Entry::Item(id, text) => {
                    let item = gtk::MenuItem::with_label(text);
                    answers(&item, id);
                    item
                }
                Entry::Check(id, text, on) => {
                    let item = gtk::CheckMenuItem::with_label(text);
                    // Before it answers: the mark is no choice.
                    item.set_active(on);
                    answers(item.upcast_ref(), id);
                    item.upcast()
                }
                Entry::More(text, entries) => {
                    let item = gtk::MenuItem::with_label(text);
                    item.set_submenu(Some(&made(app, entries)));
                    item
                }
            };
            menu.append(&item);
        }
        menu
    }

    pub fn show(app: &AppHandle, _: &WebviewWindow, entries: Vec<Entry>) {
        let Some(root) = gdk::Screen::default().and_then(|screen| screen.root_window()) else { return };
        let Some(pointer) = root.display().default_seat().and_then(|seat| seat.pointer()) else { return };
        let menu = made(app, entries);
        menu.show_all();
        let (_, x, y) = pointer.position();
        // GTK wants to know the click a menu is for, or it goes away again when
        // the button is let go of.
        let mut click = gdk::Event::new(gdk::EventType::ButtonPress);
        click.set_device(Some(&pointer));
        let raw: *mut gdk::ffi::GdkEvent = click.to_glib_none().0;
        // SAFETY: `click` is a button event, made above and alive; GTK's event times are the monotonic clock's milliseconds.
        unsafe { (*raw).button.time = (glib::monotonic_time() / 1000) as u32 };
        let here = gdk::Rectangle::new(x, y, 0, 0);
        menu.popup_at_rect(&root, &here, gdk::Gravity::NorthWest, gdk::Gravity::NorthWest, Some(&click));
        SHOWN.with(|shown| shown.replace(Some(menu)));
    }
}

/// Windows and macOS: the menu as Tauri makes it.
#[cfg(not(target_os = "linux"))]
mod native {
    use tauri::menu::{CheckMenuItem, ContextMenu, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
    use tauri::{AppHandle, WebviewWindow, Wry};

    use super::Entry;
    use crate::log;

    fn fill(
        app: &AppHandle,
        entries: Vec<Entry>,
        add: &dyn Fn(&dyn IsMenuItem<Wry>) -> tauri::Result<()>,
    ) -> tauri::Result<()> {
        for entry in entries {
            match entry {
                Entry::Line => add(&PredefinedMenuItem::separator(app)?)?,
                Entry::Item(id, text) => add(&MenuItem::with_id(app, id, text, true, None::<&str>)?)?,
                Entry::Check(id, text, on) => add(&CheckMenuItem::with_id(app, id, text, true, on, None::<&str>)?)?,
                Entry::More(text, entries) => {
                    let more = Submenu::new(app, text, true)?;
                    fill(app, entries, &|item| more.append(item))?;
                    add(&more)?;
                }
            }
        }
        Ok(())
    }

    pub fn show(app: &AppHandle, window: &WebviewWindow, entries: Vec<Entry>) {
        let made = Menu::new(app).and_then(|menu| fill(app, entries, &|item| menu.append(item)).map(|()| menu));
        let menu = match made {
            Ok(menu) => menu,
            Err(err) => return log::line(format!("the mascot's menu: {err}")),
        };
        let window = window.clone();
        outside(move || {
            // Windows gives a menu's window the foreground; the one that had it gets it back.
            #[cfg(windows)]
            let before = crate::island::foreground();
            if let Err(err) = menu.popup(window.as_ref().window()) {
                log::line(format!("the mascot's menu: {err}"));
            }
            #[cfg(windows)]
            if let Ok(hwnd) = window.hwnd() {
                crate::island::give_back(before, hwnd.0 as isize);
            }
        });
    }

    /// Runs `what` on this thread, the main one, once it is out of whatever it
    /// is in now: called by the message loop itself.
    #[cfg(windows)]
    fn outside(what: impl FnOnce() + 'static) {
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
    fn outside(what: impl FnOnce() + 'static) {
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
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Every id in the menu, the ones in its submenus too, with its mark.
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

    fn has(entries: &[Entry], id: &str) -> Option<Option<bool>> {
        ids(entries).into_iter().find(|(have, _)| *have == format!("{OURS}{id}")).map(|(_, on)| on)
    }

    #[test]
    fn it_has_what_there_is_to_do() {
        let s = Settings { buddy_edge: String::new(), ..Settings::default() };
        let out = entries(&s, true, false, false);
        for id in [
            "talk",
            "look",
            "today",
            "open",
            "away:15",
            "away:60",
            "away:morning",
            "away:called",
            "do:nap",
            "settings",
            "off",
        ] {
            assert_eq!(has(&out, id), Some(None), "{id}");
        }
        assert_eq!(has(&out, "do:edge"), Some(Some(false)));
        assert_eq!(has(&out, "do:home"), None, "it is where it lives");
        assert_eq!(has(&out, "back"), None);
        assert_eq!(has(&entries(&s, true, true, false), "do:home"), Some(None), "it has strolled off");

        let hidden = Settings { buddy_edge: "left".into(), ..s.clone() };
        assert_eq!(has(&entries(&hidden, true, true, false), "do:home"), Some(Some(true)), "one way out of there");
        assert_eq!(has(&entries(&hidden, true, true, false), "do:edge"), None);

        let away = entries(&s, false, true, false);
        assert_eq!(has(&away, "back"), Some(None));
        for id in ["away:15", "do:edge", "do:nap", "do:home"] {
            assert_eq!(has(&away, id), None, "nothing to do for one that is not there: {id}");
        }
        assert_eq!(has(&entries(&Settings { buddy: false, ..s }, false, false, false), "off"), None);
    }

    #[test]
    fn the_marks_are_where_the_settings_are() {
        let s = Settings {
            mascot_theme: "fox".into(),
            mascot_outfit: "crown".into(),
            buddy_size: 140,
            buddy_roam: "far".into(),
            ..Settings::default()
        };
        let on: Vec<String> = ids(&entries(&s, true, false, false))
            .into_iter()
            .filter(|(_, on)| *on == Some(true))
            .map(|(id, _)| id)
            .collect();
        assert_eq!(on, ["mascot:lively:lively", "mascot:theme:fox", "mascot:outfit:crown", "mascot:size:140"]);
    }

    /// The choice that has the mark.
    fn marked_in(s: &Settings, less: bool) -> Vec<&'static str> {
        LIVELY.into_iter().filter(|how| is_so_lively(s, *how, less)).map(|(id, ..)| id).collect()
    }

    #[test]
    fn it_is_as_lively_as_one_choice_says() {
        let marked = |when: &str, roam: &str| {
            let s = Settings { buddy_when: when.into(), buddy_roam: roam.into(), ..Settings::default() };
            marked_in(&s, false)
        };
        assert_eq!(marked("always", "still"), ["calm"]);
        assert_eq!(marked("always", "near"), ["normal"]);
        assert_eq!(marked("always", "far"), ["lively"]);
        for roam in crate::stroll::ROAM {
            assert_eq!(marked("needed", roam), ["needed"], "how far it went before is kept for later");
        }
        let s = Settings::default();
        assert_eq!(marked(&s.buddy_when, &s.buddy_roam), ["normal"], "as it comes");
    }

    #[test]
    fn it_says_that_it_keeps_still_for_the_system_and_is_the_way_out_of_that() {
        for (chosen, roam) in [("normal", "near"), ("lively", "far")] {
            let mut s = Settings { buddy_roam: roam.into(), ..Settings::default() };
            assert_eq!((marked_in(&s, false), marked_in(&s, true)), (vec![chosen], vec!["calm"]));
            let mark = has(&entries(&s, true, false, true), "lively:calm");
            assert_eq!(mark, Some(Some(true)), "the menu has it so");
            be_lively(&mut s, chosen, true);
            assert_eq!((s.buddy_motion.as_str(), marked_in(&s, true)), ("on", vec![chosen]), "chosen all the same");
            assert_eq!(marked_in(&s, false), [chosen]);
            be_lively(&mut s, "needed", true);
            assert_eq!(s.buddy_motion, "on", "when it comes is another matter");
            be_lively(&mut s, "calm", true);
            assert_eq!((s.buddy_motion.as_str(), marked_in(&s, true)), ("auto", vec!["calm"]), "the system's again");
        }
        let needed = Settings { buddy_when: "needed".into(), ..Settings::default() };
        assert_eq!(marked_in(&needed, true), ["needed"]);
        let mut s = Settings::default();
        be_lively(&mut s, "lively", false);
        assert_eq!(
            (s.buddy_roam.as_str(), s.buddy_motion.as_str()),
            ("far", "auto"),
            "a system that asked for nothing"
        );
        be_lively(&mut s, "a parade", true);
        assert_eq!((s.buddy_roam.as_str(), s.buddy_motion.as_str()), ("far", "auto"));
    }

    #[test]
    fn it_stays_short() {
        let lines = |out, astray| {
            let all = entries(&Settings::default(), out, astray, false);
            all.iter().filter(|entry| !matches!(entry, Entry::Line)).count()
        };
        // Talking out loud is one line more, where that can be done.
        let more = usize::from(cfg!(not(target_os = "linux")));
        assert_eq!((lines(true, false), lines(true, true), lines(false, false)), (10 + more, 11 + more, 9 + more));
    }

    #[test]
    fn it_offers_what_the_settings_take() {
        let all = ids(&entries(&Settings::default(), true, true, false));
        let of = |kind: &str| -> Vec<String> {
            all.iter().filter_map(|(id, _)| id.strip_prefix(&format!("{OURS}{kind}:")).map(String::from)).collect()
        };
        assert_eq!(of("theme"), crate::settings::MASCOT_THEMES, "every mascot can be chosen");
        assert_eq!(of("outfit"), crate::settings::OUTFITS, "and everything it can wear");
        assert_eq!(of("lively"), LIVELY.map(|(id, ..)| id));
        assert!(LIVELY.iter().all(|(_, when, roam)| {
            presence::WHEN.contains(when) && roam.is_none_or(|roam| crate::stroll::ROAM.contains(&roam))
        }));
        let (least, most) = crate::settings::BUDDY_SIZE;
        assert!(SIZES.iter().all(|percent| (least..=most).contains(percent)));
        // The tray's own menu has other ids.
        assert!(all.iter().all(|(id, _)| id.starts_with(OURS)));
        for id in ["quit", "open", "buddy", "settings"] {
            assert!(!id.starts_with(OURS), "{id} is the tray's");
        }
    }
}
