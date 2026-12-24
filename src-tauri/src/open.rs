//! Opens what the user names in the mascot's bubble: a program, a web page, a search.
//!
//! A program is found among the ones the system itself lists (its start menu), by the name it has
//! there in the user's language, and started without arguments, as a click there would. Nothing the user
//! types, and nothing an answer offers, is ever run as a command.

use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use tauri::AppHandle;

/// A program as the system lists it.
#[derive(Clone, Debug)]
struct Program {
    name: String,
    /// Other names it goes by: the file's, the one in English.
    also: Vec<String>,
    /// What starts it, as this system wants it.
    start: String,
}

/// Letters and digits only, small, without the marks above and below them.
fn plain(name: &str) -> String {
    let mut out = String::new();
    for c in name.to_lowercase().chars() {
        let c = match c {
            'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' | 'ą' | 'ă' => 'a',
            'ç' | 'ć' | 'č' => 'c',
            'è' | 'é' | 'ê' | 'ë' | 'ę' | 'ě' => 'e',
            'ì' | 'í' | 'î' | 'ï' | 'ı' => 'i',
            'ñ' | 'ń' => 'n',
            'ò' | 'ó' | 'ô' | 'õ' | 'ö' | 'ø' => 'o',
            'ś' | 'ş' | 'š' => 's',
            'ù' | 'ú' | 'û' | 'ü' | 'ů' => 'u',
            'ý' | 'ÿ' => 'y',
            'ź' | 'ż' | 'ž' => 'z',
            'ğ' => 'g',
            'ł' => 'l',
            // "İ" in small letters is an i and a dot of its own.
            '\u{307}' => continue,
            c if c.is_alphanumeric() => c,
            _ => ' ',
        };
        out.push(c);
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Turkish asks for "takvimi" and "hesap makinesini", in letters as `plain` writes them.
const CASES: [&str; 10] = ["i", "u", "yi", "yu", "ni", "nu", "a", "e", "ya", "ye"];

/// Whether one letter more, less, another or swapped makes `a` into `b`.
fn a_slip_away(a: &str, b: &str) -> bool {
    let (a, b): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    if a.len().abs_diff(b.len()) > 1 || a.len() < 4 {
        return false;
    }
    let from_left = a.iter().zip(&b).take_while(|(x, y)| x == y).count();
    let from_right = a.iter().rev().zip(b.iter().rev()).take_while(|(x, y)| x == y).count();
    let (rest_a, rest_b) =
        (a.len().saturating_sub(from_left + from_right), b.len().saturating_sub(from_left + from_right));
    let swapped = rest_a == 2 && rest_b == 2 && a[from_left] == b[from_left + 1] && a[from_left + 1] == b[from_left];
    swapped || (rest_a <= 1 && rest_b <= 1)
}

/// How well `name` answers to what was asked for: 0 is not at all.
fn answers_to(asked: &str, name: &str) -> u32 {
    let name = plain(name);
    if name.is_empty() {
        return 0;
    }
    if name == asked {
        return 100;
    }
    let tight = |s: &str| s.replace(' ', "");
    if tight(&name) == tight(asked) {
        return 95;
    }
    if name.starts_with(&format!("{asked} ")) {
        return 85;
    }
    // "code" is Visual Studio Code, "chrome" is Google Chrome.
    if name.ends_with(&format!(" {asked}")) || name.contains(&format!(" {asked} ")) {
        return 75;
    }
    if name.chars().count() >= 3 && asked.strip_prefix(name.as_str()).is_some_and(|rest| CASES.contains(&rest)) {
        return 70;
    }
    // "libreoffice writer document" → LibreOffice Writer.
    if asked.chars().count() >= 3 && name.split(' ').any(|word| word.starts_with(asked)) {
        return 60;
    }
    if a_slip_away(asked, &name) || name.split(' ').any(|word| a_slip_away(asked, word)) {
        return 40;
    }
    0
}

/// The one meant by `asked`, if there is one.
fn meant<'a>(asked: &str, all: &'a [Program]) -> Option<&'a Program> {
    let asked = plain(asked);
    if asked.is_empty() {
        return None;
    }
    all.iter()
        .map(|p| {
            let own = answers_to(&asked, &p.name);
            let other = p.also.iter().map(|name| answers_to(&asked, name)).max().unwrap_or(0);
            // Its own name first; among equals the shorter one: "Firefox" before "Firefox Developer Edition".
            (own.max(other.saturating_sub(3)), std::cmp::Reverse(p.name.chars().count()), p)
        })
        .filter(|(well, ..)| *well > 0)
        .max_by_key(|(well, short, _)| (*well, *short))
        .map(|(_, _, p)| p)
}

#[cfg(target_os = "linux")]
mod system {
    use super::Program;
    use gtk::gio::{self, prelude::*};

    pub fn programs() -> Vec<Program> {
        gio::AppInfo::all()
            .into_iter()
            .filter(|app| app.should_show())
            .filter_map(|app| {
                let id = app.id()?.to_string();
                let file = app.executable().file_name().map(|n| n.to_string_lossy().into_owned());
                Some(Program {
                    name: app.display_name().to_string(),
                    also: [Some(app.name().to_string()), file].into_iter().flatten().collect(),
                    start: id,
                })
            })
            .collect()
    }

    pub fn start(id: &str) -> bool {
        let Some(app) = gio::AppInfo::all().into_iter().find(|app| app.id().is_some_and(|i| i == id)) else {
            return false;
        };
        let context = gio::AppLaunchContext::new();
        // Its own surroundings, not Nobi's (sys.rs `command`).
        for (name, value) in crate::sys::command("true").get_envs() {
            match value {
                Some(value) => context.setenv(name, value),
                None => context.unsetenv(name),
            }
        }
        app.launch(&[], Some(&context)).is_ok()
    }
}

#[cfg(target_os = "macos")]
mod system {
    use super::Program;

    pub fn programs() -> Vec<Program> {
        let home = crate::sys::home().join("Applications");
        let folders = [
            "/Applications".into(),
            "/Applications/Utilities".into(),
            "/System/Applications".into(),
            "/System/Applications/Utilities".into(),
            "/System/Library/CoreServices/Applications".into(),
            home,
        ];
        let mut all: Vec<Program> = folders
            .iter()
            .flat_map(|dir: &std::path::PathBuf| std::fs::read_dir(dir).into_iter().flatten().flatten())
            .filter_map(|entry| {
                let path = entry.path();
                let name = path.file_name()?.to_str()?.strip_suffix(".app")?.to_string();
                let start = path.to_str()?.to_string();
                Some(Program { also: shown(&path).into_iter().filter(|n| *n != name).collect(), name, start })
            })
            .collect();
        all.push(Program {
            name: "Finder".into(),
            also: Vec::new(),
            start: "/System/Library/CoreServices/Finder.app".into(),
        });
        all
    }

    /// The name Finder shows, in the user's language: "Takvim" for Calendar.app.
    pub(crate) fn shown(path: &std::path::Path) -> Option<String> {
        use objc2_foundation::{NSFileManager, NSString};
        let path = NSString::from_str(path.to_str()?);
        let name = NSFileManager::defaultManager().displayNameAtPath(&path).to_string();
        Some(name.strip_suffix(".app").unwrap_or(&name).to_string())
    }

    pub fn start(path: &str) -> bool {
        crate::sys::spawn_detached(std::process::Command::new("/usr/bin/open").arg("--").arg(path)).is_ok()
    }
}

#[cfg(windows)]
mod system {
    use super::Program;
    use windows::core::{Result, PWSTR};
    use windows::Win32::System::Com::{
        CoInitializeEx, CoTaskMemFree, CoUninitialize, IBindCtx, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{
        BHID_EnumItems, FOLDERID_AppsFolder, IEnumShellItems, IShellItem, SHGetKnownFolderItem, KF_FLAG_DEFAULT, SIGDN,
        SIGDN_NORMALDISPLAY, SIGDN_PARENTRELATIVEPARSING,
    };

    fn name(item: &IShellItem, which: SIGDN) -> Option<String> {
        // SAFETY: the shell hands out a string of its own, which is copied and given back.
        unsafe {
            let text: PWSTR = item.GetDisplayName(which).ok()?;
            let copy = text.to_string().ok();
            CoTaskMemFree(Some(text.0 as *const _));
            copy
        }
    }

    /// Everything the start menu lists, the programs of the Store with it.
    fn listed() -> Result<Vec<Program>> {
        let mut all = Vec::new();
        // SAFETY: plain shell calls on this thread, which has COM.
        unsafe {
            let folder: IShellItem = SHGetKnownFolderItem(&FOLDERID_AppsFolder, KF_FLAG_DEFAULT, None)?;
            let items: IEnumShellItems = folder.BindToHandler(None::<&IBindCtx>, &BHID_EnumItems)?;
            loop {
                let mut item = [None];
                let mut got = 0;
                items.Next(&mut item, Some(&mut got))?;
                let Some(item) = item[0].take().filter(|_| got == 1) else { break };
                if let (Some(name), Some(start)) =
                    (name(&item, SIGDN_NORMALDISPLAY), name(&item, SIGDN_PARENTRELATIVEPARSING))
                {
                    all.push(Program { name, also: Vec::new(), start });
                }
            }
        }
        Ok(all)
    }

    pub fn programs() -> Vec<Program> {
        // SAFETY: undone on the same thread below.
        let ready = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
        let all = listed().unwrap_or_default();
        if ready.is_ok() {
            // SAFETY: as above.
            unsafe { CoUninitialize() };
        }
        all
    }

    pub fn start(id: &str) -> bool {
        std::process::Command::new("explorer.exe").arg(format!("shell:AppsFolder\\{id}")).spawn().is_ok()
    }
}

/// The system's list is read again after so long: "open …" is looked up at every key.
const FRESH: Duration = Duration::from_secs(60);
static LIST: Mutex<Option<(Instant, Arc<Vec<Program>>)>> = Mutex::new(None);

/// The programs there are; `anew`: as of now.
fn programs(anew: bool) -> Arc<Vec<Program>> {
    let mut list = LIST.lock().unwrap_or_else(PoisonError::into_inner);
    match &*list {
        Some((read, all)) if !anew && read.elapsed() < FRESH => all.clone(),
        _ => {
            let all = Arc::new(system::programs());
            *list = Some((Instant::now(), all.clone()));
            all
        }
    }
}

/// They run others' files: which program it is they don't tell.
#[cfg(target_os = "linux")]
const RUN_OTHERS: [&str; 16] = [
    "bash",
    "electron",
    "env",
    "flatpak",
    "gapplication",
    "gjs",
    "java",
    "node",
    "perl",
    "pkexec",
    "ruby",
    "sh",
    "snap",
    "steam",
    "wine",
    "xdg-open",
];

/// The installed program whose .desktop file is `id`, or without one that which starts `file`: that
/// file's whole name, and its own.
#[cfg(target_os = "linux")]
pub(crate) fn installed(id: Option<&str>, file: &str) -> Option<(String, String)> {
    installed_in(&programs(false), id, file)
}

#[cfg(target_os = "linux")]
fn installed_in(all: &[Program], id: Option<&str>, file: &str) -> Option<(String, String)> {
    let is = |p: &&Program, id: &str| p.start.strip_suffix(".desktop") == Some(id);
    let found = match id {
        Some(id) => all.iter().find(|p| is(p, id)),
        None if RUN_OTHERS.contains(&file) || file.starts_with("python") => None,
        // Several start the same file, each with something else to do: then the one that is named after it.
        None => {
            let start_it: Vec<&Program> = all.iter().filter(|p| p.also.iter().any(|name| name == file)).collect();
            let named = start_it.iter().copied().find(|p| is(p, file) || plain(&p.name) == plain(file));
            named.or(start_it.first().copied().filter(|_| start_it.len() == 1))
        }
    }?;
    Some((found.start.clone(), found.name.clone()))
}

/// The name Finder shows for an app.
#[cfg(target_os = "macos")]
pub(crate) use system::shown as shown_name;

/// The one the system lists under exactly this name: "Claude" is no "Claude Monitor", and no "claude" either.
fn called<'a>(name: &str, all: &'a [Program]) -> Option<&'a Program> {
    all.iter().find(|program| program.name == name)
}

/// What starts the program of exactly this name, as this system wants it.
pub fn start_of(name: &str) -> Option<String> {
    called(name, &programs(false)).map(|program| program.start.clone())
}

/// What `open_app` would open: its own name, or None. Starts nothing.
#[tauri::command(async)]
pub fn app_there(name: String) -> Option<String> {
    meant(&name, &programs(false)).map(|program| program.name.clone())
}

/// Opens the program the user means by `name`. Its own name, or None when there is none like it.
#[tauri::command(async)]
pub fn open_app(name: String) -> Option<String> {
    // One that was installed this minute is there, too.
    let all = Some(programs(false)).filter(|all| meant(&name, all).is_some()).unwrap_or_else(|| programs(true));
    let program = meant(&name, &all)?;
    system::start(&program.start).then(|| program.name.clone())
}

/// Opens a web page. Anything but http(s) is refused.
#[tauri::command(async)]
pub fn open_site(url: String) -> bool {
    url.len() <= 4_000 && !url.chars().any(|c| c.is_control() || c.is_whitespace()) && crate::sys::open_url(&url)
}

/// The places a search goes, by the values of the setting.
pub const SEARCHES: [(&str, &str); 6] = [
    ("google", "https://www.google.com/search?q="),
    ("duckduckgo", "https://duckduckgo.com/?q="),
    ("bing", "https://www.bing.com/search?q="),
    ("yandex", "https://yandex.com/search/?text="),
    ("ecosia", "https://www.ecosia.org/search?q="),
    ("startpage", "https://www.startpage.com/sp/search?query="),
];

/// Looks for `text` on the web, where the user looks for things.
#[tauri::command(async)]
pub fn open_search(app: AppHandle, text: String) -> bool {
    search_address(&crate::current(&app).search, &text).is_some_and(|address| crate::sys::open_url(&address))
}

/// Where `text` is looked for. A password in it stands in no address. None: there is nothing to look for.
fn search_address(wanted: &str, text: &str) -> Option<String> {
    let place = SEARCHES.iter().find(|(id, _)| *id == wanted).unwrap_or(&SEARCHES[0]).1;
    let text: String = crate::given::without_secrets(text).trim().chars().take(500).collect();
    (!text.is_empty()).then(|| format!("{place}{}", crate::assistant::encode(&text)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn all(names: &[&str]) -> Vec<Program> {
        names.iter().map(|n| Program { name: n.to_string(), also: Vec::new(), start: String::new() }).collect()
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn a_program_is_found_by_the_file_it_runs() {
        let entry = |id: &str, name: &str, file: &str| Program {
            name: name.into(),
            also: vec![name.into(), file.into()],
            start: format!("{id}.desktop"),
        };
        let all = [
            entry("google-chrome", "Google Chrome", "google-chrome-stable"),
            entry("org.gnome.TextEditor", "Metin D\u{fc}zenleyici", "gnome-text-editor"),
            entry("steam", "Steam", "steam"),
            entry("Portal 2", "Portal 2", "steam"),
            entry("org.gimp.GIMP", "GIMP", "gimp-3.0"),
            entry("libreoffice-writer", "LibreOffice Writer", "libreoffice"),
            entry("libreoffice-calc", "LibreOffice Calc", "libreoffice"),
            entry("idle", "IDLE", "python3"),
        ];
        let of = |id: Option<&str>, file: &str| installed_in(&all, id, file).map(|(_, name)| name);
        assert_eq!(of(Some("google-chrome"), "chrome").as_deref(), Some("Google Chrome"));
        assert_eq!(of(Some("obs"), "gimp-3.0"), None, "a unit nobody lists isn't somebody else");
        assert_eq!(of(None, "gnome-text-editor").as_deref(), Some("Metin D\u{fc}zenleyici"));
        assert_eq!(of(None, "gimp-3.0").as_deref(), Some("GIMP"));
        assert_eq!(of(None, "libreoffice"), None, "Writer or Calc: nobody knows");
        assert_eq!(of(None, "python3"), None, "whose program that runs it doesn't say");
        assert_eq!(of(None, "make"), None);
    }

    #[test]
    fn a_program_is_found_by_the_name_people_call_it() {
        let there = all(&[
            "Google Chrome",
            "Firefox Developer Edition",
            "Firefox",
            "Visual Studio Code",
            "Visual Studio 2026",
            "Spotify",
            "Hesap Makinesi",
            "Microsoft Word",
            "WordPad",
            "Takvim",
            "Ayarlar",
        ]);
        for (asked, found) in [
            ("chrome", "Google Chrome"),
            ("Firefox", "Firefox"),
            ("vs code", ""),
            ("code", "Visual Studio Code"),
            ("spotfy", "Spotify"),
            ("SPOTIFY", "Spotify"),
            ("hesap makinesi", "Hesap Makinesi"),
            ("HESAP MAKİNESİ", "Hesap Makinesi"),
            ("word", "Microsoft Word"),
            ("takvim", "Takvim"),
            ("takvimi", "Takvim"),
            ("hesap makinesini", "Hesap Makinesi"),
            ("source licences compared", ""),
            ("jar that is stuck", ""),
            ("visual studio code", "Visual Studio Code"),
            ("a new project in Python", ""),
            ("", ""),
            ("!!", ""),
        ] {
            assert_eq!(meant(asked, &there).map_or("", |p| p.name.as_str()), found, "{asked}");
        }
        let renamed =
            [Program { name: "Dosyalar".into(), also: vec!["nautilus".into(), "Files".into()], start: String::new() }];
        assert_eq!(meant("nautilus", &renamed).unwrap().name, "Dosyalar");
        assert_eq!(meant("files", &renamed).unwrap().name, "Dosyalar");
    }

    #[test]
    fn whoever_wants_exactly_one_gets_no_other() {
        let mut there = all(&["Claude Monitor", "claude", "Ollama", "Cursor Settings", "ChatGPT - Helper"]);
        there.push(Program { name: "Assistant".into(), also: vec!["Codex".into()], start: String::new() });
        assert_eq!(called("Ollama", &there).map(|program| program.name.as_str()), Some("Ollama"));
        for not in ["Claude", "Cursor", "ChatGPT", "Codex", "ollama", ""] {
            assert!(called(not, &there).is_none(), "{not}");
        }
    }

    #[test]
    fn a_page_is_a_page() {
        for bad in ["file:///etc/passwd", "javascript:alert(1)", "https://a b", "https://a\n--x", "ftp://x"] {
            assert!(!open_site(bad.into()), "{bad}");
        }
        assert!(SEARCHES.iter().all(|(_, url)| url.starts_with("https://") && url.ends_with('=')));
        let at = |text: &str| search_address("duckduckgo", text);
        assert_eq!(at(" owl ü ").as_deref(), Some("https://duckduckgo.com/?q=owl%20%C3%BC"));
        assert_eq!(at("password: kedi1234 safe?").as_deref(), Some("https://duckduckgo.com/?q=password%3A%20safe%3F"));
        assert_eq!((at("  "), at("ghp_abcdefghijklmnopqrstuvwxyz0123456789")), (None, None));
    }

    /// The lists of this computer: `cargo test -- --ignored programs_here --nocapture`.
    #[test]
    #[ignore = "reads this computer's start menu"]
    fn the_programs_here() {
        for p in system::programs() {
            println!("{} | {:?} | {}", p.name, p.also, p.start);
        }
    }
}
