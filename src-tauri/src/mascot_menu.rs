//! The mascot's own menu: a right click on it, on the desktop or on the island.
//!
//! What stands in it is plain data (`entries`), made for how things are at that
//! moment; `menu.rs` shows it.

use tauri::{AppHandle, Emitter, WebviewWindow};

use crate::i18n::pick;
use crate::menu::{self, Entry};
use crate::settings::Settings;
use crate::{buddy, hold, presence, stand};

/// Every id of the mascot's menu starts with this; the rest is the tray's.
const OURS: &str = "mascot:";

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
        ("tea", pick("Tea glass", "Çay bardağı")),
        ("stag", pick("Stag", "Geyik")),
        ("paperboat", pick("Paper boat", "Kâğıt gemi")),
        ("stork", pick("Stork", "Leylek")),
        ("goldfish", pick("Goldfish", "Japon balığı")),
        ("tortoise", pick("Tortoise", "Tosbağa")),
        ("squirrel", pick("Squirrel", "Sincap")),
        ("phoenix", pick("Phoenix", "Zümrüdüanka")),
        ("lokum", pick("Turkish delight", "Lokum")),
        ("balloon", pick("Hot-air balloon", "Kapadokya balonu")),
        ("simit", pick("Simit", "Simit")),
        ("hedgehog", pick("Hedgehog", "Kirpi")),
        ("seal", pick("Monk seal", "Akdeniz foku")),
        ("bee", pick("Honey bee", "Arı")),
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

/// What came after those for its head (`settings::HATS`), and what it wears on its body (`settings::GARMENTS`).
fn hats() -> [(&'static str, &'static str); 10] {
    [
        ("fes", pick("Fez", "Fes")),
        ("kalpak", pick("Kalpak", "Kalpak")),
        ("yazma", pick("Headscarf", "Oyalı yazma")),
        ("toque", pick("Chef's hat", "Aşçı şapkası")),
        ("mortar", pick("Graduation cap", "Mezuniyet kepi")),
        ("wreath", pick("Flower crown", "Çiçek tacı")),
        ("nightcap", pick("Nightcap", "Uyku külahı")),
        ("helmet", pick("Miner's helmet", "Madenci bareti")),
        ("rainhat", pick("Rain hat", "Yağmur şapkası")),
        ("specs", pick("Reading glasses", "Okuma gözlüğü")),
    ]
}

fn garments() -> [(&'static str, &'static str); 7] {
    [
        ("scarf", pick("Scarf", "Atkı")),
        ("bowtie", pick("Bow tie", "Papyon")),
        ("cape", pick("Cape", "Pelerin")),
        ("backpack", pick("Backpack", "Sırt çantası")),
        ("watch", pick("Pocket watch", "Köstekli saat")),
        ("phones", pick("Headphones", "Kulaklık")),
        ("patik", pick("Knitted booties", "Patik")),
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
    let item = |id: &str, text: &'static str| Entry::Item(format!("{OURS}{id}"), text.into());
    let check = |id: &str, text: &'static str, on| Entry::Check(format!("{OURS}{id}"), text.into(), on);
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
            pick("Hide", "Gizle").into(),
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
        pick("How lively", "Ne kadar hareketli").into(),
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
    // One for its head and one for its body: "Nothing" is nothing at all, and a piece that has the mark comes off.
    let bare = s.mascot_garment == "none";
    let mut outfits: Vec<Entry> = clothes()
        .into_iter()
        .map(|(outfit, name)| {
            check(&format!("outfit:{outfit}"), name, s.mascot_outfit == outfit && (outfit != "none" || bare))
        })
        .collect();
    outfits.extend(hats().into_iter().map(|(hat, name)| check(&format!("hat:{hat}"), name, s.mascot_outfit == hat)));
    outfits.push(Entry::Line);
    outfits.extend(
        garments()
            .into_iter()
            .map(|(garment, name)| check(&format!("garment:{garment}"), name, s.mascot_garment == garment)),
    );
    let sizes = SIZES
        .into_iter()
        .zip(sizes)
        .map(|(percent, name)| check(&format!("size:{percent}"), name, s.buddy_size == percent))
        .collect();
    menu.push(Entry::More(
        pick("Looks", "Görünüş").into(),
        vec![
            Entry::More(pick("Mascot", "Maskot").into(), mascots),
            Entry::More(pick("Clothes", "Kıyafet").into(), outfits),
            Entry::More(pick("Size", "Boyut").into(), sizes),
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

/// A piece was chosen in the menu, for its head or `on_body`. One it has on comes off; "Nothing" is nothing at all.
fn put_on(s: &mut Settings, piece: &str, on_body: bool) {
    if on_body {
        s.mascot_garment = if s.mascot_garment == piece { "none" } else { piece }.into();
        return;
    }
    let off = s.mascot_outfit == piece && !["none", "season"].contains(&piece);
    s.mascot_outfit = if off { "none" } else { piece }.into();
    if piece == "none" {
        s.mascot_garment = "none".into();
    }
    // The hat it knitted comes off for what is chosen by hand.
    s.knitted = s.knitted.taken_off();
}

/// Away from where it lives: on a stroll, or left where one ended.
fn astray(app: &AppHandle, s: &Settings) -> bool {
    let (Some((at, size)), Some(home)) = (stand::mascot(), buddy::home(app, s)) else { return false };
    (at.0 - home.0).hypot(at.1 - home.1) > 0.4 * size.0
}

/// The same for another menu that has it in it (`island_menu.rs`).
pub fn now(app: &AppHandle, less: bool) -> Vec<Entry> {
    let s = crate::current(app);
    entries(&s, presence::is_out(), astray(app, &s), less)
}

/// A right click on the mascot: its menu, at the pointer. `less`: the system asks for less movement.
#[tauri::command]
pub fn buddy_menu(app: AppHandle, window: WebviewWindow, less: bool) {
    hold::asks_for_less(less);
    let handle = app.clone();
    let _ = crate::busy::on_main(&app, "mascot_menu::buddy_menu", move || {
        let _open = crate::busy::ByHand::begin();
        menu::show(&handle, &window, now(&handle, less));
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
        Some(("outfit" | "hat", outfit)) => change(&|s| put_on(s, outfit, false)),
        Some(("garment", garment)) => change(&|s| put_on(s, garment, true)),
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

    #[test]
    fn one_piece_for_the_head_and_one_for_the_body() {
        let marks = |s: &Settings| -> Vec<String> {
            ids(&entries(s, true, false, false))
                .into_iter()
                .filter(|(id, on)| *on == Some(true) && ["outfit", "hat", "garment"].iter().any(|k| id.contains(k)))
                .map(|(id, _)| id.trim_start_matches(OURS).to_string())
                .collect()
        };
        let mut s = Settings { mascot_outfit: "crown".into(), ..Settings::default() };
        put_on(&mut s, "scarf", true);
        assert_eq!(marks(&s), ["outfit:crown", "garment:scarf"], "beside what is on its head");
        put_on(&mut s, "fes", false);
        assert_eq!(marks(&s), ["hat:fes", "garment:scarf"], "one hat takes the place of the other");
        put_on(&mut s, "cape", true);
        assert_eq!(marks(&s), ["hat:fes", "garment:cape"], "and one garment that of the other");
        put_on(&mut s, "fes", false);
        assert_eq!(marks(&s), ["garment:cape"], "chosen again, it comes off");
        assert_eq!(s.mascot_outfit, "none");
        put_on(&mut s, "season", false);
        assert_eq!(marks(&s), ["outfit:season", "garment:cape"], "the season has the head, the cape stays");
        put_on(&mut s, "season", false);
        assert_eq!(s.mascot_outfit, "season", "the season is not taken off by asking for it twice");
        put_on(&mut s, "cape", true);
        assert_eq!(marks(&s), ["outfit:season"]);
        put_on(&mut s, "patik", true);
        put_on(&mut s, "none", false);
        assert_eq!(marks(&s), ["outfit:none"], "nothing is nothing at all");
        assert_eq!((s.mascot_outfit.as_str(), s.mascot_garment.as_str()), ("none", "none"));
        put_on(&mut s, "patik", true);
        assert_eq!(marks(&s), ["garment:patik"], "with a bare head, nothing has no mark");
        // What the menu can choose, the settings keep.
        for (piece, on_body) in
            hats().map(|(id, _)| (id, false)).into_iter().chain(garments().map(|(id, _)| (id, true)))
        {
            let mut s = Settings::default();
            put_on(&mut s, piece, on_body);
            let kept = s.clone().sanitized();
            assert_eq!((kept.mascot_outfit, kept.mascot_garment), (s.mascot_outfit, s.mascot_garment), "{piece}");
        }
        let odd = Settings { mascot_outfit: "scarf".into(), mascot_garment: "fes".into(), ..Settings::default() };
        let kept = odd.sanitized();
        assert_eq!(
            (kept.mascot_outfit.as_str(), kept.mascot_garment.as_str()),
            ("season", "none"),
            "each in its place"
        );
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
        assert_eq!(of("hat"), crate::settings::HATS, "on its head");
        assert_eq!(of("garment"), crate::settings::GARMENTS[1..], "and on its body");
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
