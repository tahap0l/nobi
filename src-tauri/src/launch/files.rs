//! What goes along with the first message: files dropped on the island while the launcher is open, picked in a dialog, or
//! pasted. The page knows each by a number, its name and what it is, never where it lies: only the user's own hand gives
//! an agent a file.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use super::who::{Agent, Hands};
use crate::i18n::pick;
use crate::{given, island, settings};

/// So many go along with one message (`PICTURES` in launch.rs names as many).
pub const MOST: usize = 8;
/// A larger one isn't copied; the agent is told where it lies.
const MOST_COPIED: u64 = 100 << 20;
/// Of what is pasted.
const MOST_PASTED: usize = 30 << 20;
/// What every agent takes for a picture. Any other is a file to them.
const PICTURES: [&str; 5] = ["png", "jpg", "jpeg", "gif", "webp"];
/// What was pasted is kept for so long: whoever starts with it has read it by then.
const KEPT: Duration = Duration::from_secs(24 * 3600);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum What {
    Picture,
    Folder,
    File,
}

#[derive(Clone, Debug)]
pub struct Given {
    id: String,
    pub path: PathBuf,
    pub what: What,
    /// It was pasted, and lies nowhere but in Nobi's own folder.
    pasted: bool,
}

impl Given {
    pub fn name(&self) -> String {
        self.path.file_name().unwrap_or(self.path.as_os_str()).to_string_lossy().into_owned()
    }

    fn hands(&self, agent: &Agent) -> Hands {
        if self.what == What::Picture {
            agent.pictures
        } else {
            agent.files
        }
    }

    /// Whether `agent` may need it in its own folder.
    pub fn is_copied_for(&self, agent: &Agent) -> bool {
        self.what != What::Folder && (self.pasted || self.hands(agent).inside())
    }
}

/// What the page hears of one.
#[derive(Clone, Debug, Serialize)]
pub struct Shown {
    id: String,
    name: String,
    what: What,
}

static GIVEN: Mutex<Vec<Given>> = Mutex::new(Vec::new());
/// The launcher is open: what is dropped on the island now is for it, and not for the shelf.
static OPEN: AtomicBool = AtomicBool::new(false);

fn given() -> MutexGuard<'static, Vec<Given>> {
    GIVEN.lock().unwrap_or_else(PoisonError::into_inner)
}

pub fn wanted() -> bool {
    OPEN.load(Ordering::SeqCst)
}

fn new(path: PathBuf, pasted: bool) -> Option<Given> {
    let name = path.to_string_lossy();
    if !path.is_absolute() || name.chars().any(char::is_control) || !path.exists() {
        return None;
    }
    let ending = path.extension().unwrap_or_default().to_string_lossy().to_lowercase();
    let what = if path.is_dir() {
        What::Folder
    } else if PICTURES.contains(&ending.as_str()) {
        What::Picture
    } else {
        What::File
    };
    Some(Given { id: given::number(), path, what, pasted })
}

/// These are to go along, too. What is there already stays once.
fn add(all: &mut Vec<Given>, came: Vec<Given>) {
    for one in came {
        if all.len() < MOST && !all.iter().any(|known| known.path == one.path) {
            all.push(one);
        }
    }
}

fn shown() -> Vec<Shown> {
    given().iter().map(|one| Shown { id: one.id.clone(), name: one.name(), what: one.what }).collect()
}

fn tell(app: &AppHandle) {
    let _ = app.emit_to(island::WINDOW_LABEL, "launch-files", shown());
}

/// These were dropped on the launcher, or picked for it.
pub fn take(app: &AppHandle, paths: Vec<PathBuf>) {
    let app = app.clone();
    // Beside the main thread: a file may lie on a slow drive.
    std::thread::spawn(move || {
        let came = paths.into_iter().filter_map(|path| new(path, false)).collect();
        add(&mut given(), came);
        tell(&app);
    });
}

/// Those that go along now: nothing is left of them for the next message. `Err`: one is gone, by its name.
pub fn all() -> Result<Vec<Given>, String> {
    let all = given().clone();
    match all.iter().find(|one| !one.path.exists()) {
        Some(gone) => Err(gone.name()),
        None => Ok(all),
    }
}

/// One that goes along with a message that is sent later (`planned.rs`): where it lies, and whether only Nobi has it.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Later {
    path: PathBuf,
    #[serde(default)]
    pasted: bool,
}

impl Later {
    pub fn name(&self) -> String {
        self.path.file_name().unwrap_or(self.path.as_os_str()).to_string_lossy().into_owned()
    }

    /// Whether it lies in `folder`.
    pub fn is_in(&self, folder: &Path) -> bool {
        self.path.starts_with(folder)
    }
}

/// Those that lie there now, for later. `Err`: one is gone, by its name.
pub fn for_later() -> Result<Vec<Later>, String> {
    Ok(all()?.into_iter().map(|one| Later { path: one.path, pasted: one.pasted }).collect())
}

/// The same once it is later.
pub fn back(files: &[Later]) -> Result<Vec<Given>, String> {
    files.iter().map(|one| new(one.path.clone(), one.pasted).ok_or_else(|| one.name())).collect()
}

/// One that is planned is being changed: what goes along with it lies in the launcher, and nothing else.
pub fn lay(app: &AppHandle, files: &[Later]) {
    *given() = files.iter().filter_map(|one| new(one.path.clone(), one.pasted)).collect();
    tell(app);
}

/// They have gone along.
pub fn gone(app: &AppHandle) {
    given().clear();
    tell(app);
}

// ── What the launcher asks for ───────────────────────────────────────────────

/// The launcher opens or closes. Says what lies there for the next message.
#[tauri::command(async)]
pub fn launch_files(open: bool) -> Vec<Shown> {
    OPEN.store(open, Ordering::SeqCst);
    given().retain(|one| one.path.exists());
    shown()
}

/// The system's picker. It comes back once that is closed.
#[tauri::command]
pub async fn launch_files_pick(app: AppHandle) {
    let title = pick("Files for the agent", "Ajan için dosyalar");
    take(&app, crate::picker::choose(&app, title, crate::picker::What::Files, None).await);
}

/// Something was pasted: a file with its `name` and what is in it, in base64. Without one the page wasn't told what it is
/// (Linux, `given::copied`), and the words come back where it is words.
#[tauri::command(async)]
pub fn launch_files_paste(app: AppHandle, name: Option<String>, base64: Option<String>) -> Option<String> {
    let (name, bytes) = match base64 {
        Some(base64) => (name.unwrap_or_default(), STANDARD.decode(base64).ok()?),
        None => match given::copied_now(&app)? {
            given::Copied::Words(text) => return Some(text),
            given::Copied::Picture(png) => ("picture.png".into(), png),
            given::Copied::Files(paths) => {
                take(&app, paths);
                return None;
            }
        },
    };
    match keep(&settings::local_dir().join("launch"), &name, &bytes) {
        Ok(path) => {
            add(&mut given(), new(path, true).into_iter().collect());
            tell(&app);
        }
        Err(err) => crate::log::line(format!("launch: what was pasted could not be kept: {err}")),
    }
    None
}

/// One of them stays here after all.
#[tauri::command(async)]
pub fn launch_files_drop(app: AppHandle, id: String) {
    given().retain(|one| one.id != id);
    tell(&app);
}

/// Writes down what was pasted, in a folder of its own, and lets go of what was pasted a day ago.
fn keep(dir: &Path, name: &str, bytes: &[u8]) -> std::io::Result<PathBuf> {
    if bytes.len() > MOST_PASTED {
        return Err(std::io::Error::other("it is too large"));
    }
    for old in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        let name = old.file_name().to_string_lossy().into_owned();
        let ours = name.len() == 16 && name.bytes().all(|b| b.is_ascii_hexdigit());
        let at = old.metadata().and_then(|meta| meta.modified()).ok();
        let is_over = at.and_then(|at| at.elapsed().ok()).is_some_and(|age| age > KEPT);
        let made = at.and_then(|at| at.duration_since(std::time::UNIX_EPOCH).ok()).map(|at| at.as_millis() as u64);
        // An agent may have written in the picture it was given, and another waits for its time.
        let as_it_was = made.is_some_and(|at| crate::worktrees::nobody_wrote_in(&old.path(), at));
        let is_done = as_it_was && !crate::planned::needs(&old.path());
        if ours && old.file_type().is_ok_and(|kind| kind.is_dir()) && is_over && is_done {
            let _ = std::fs::remove_dir_all(old.path());
        }
    }
    let own = dir.join(given::number());
    settings::private_dir(dir)?;
    settings::private_dir(&own)?;
    let path = own.join(clean(name));
    settings::write_private(&path, bytes)?;
    Ok(path)
}

// ── What the agent hears of them ─────────────────────────────────────────────

/// Where a session begins, as far as its files are concerned.
#[derive(Debug, Default)]
pub struct Place {
    /// The agent works in it. Empty where nobody knows yet: then files go by their whole paths.
    pub folder: PathBuf,
    /// The project's checkout, and the work tree of its own that the agent has instead.
    pub moved: Option<(PathBuf, PathBuf)>,
    /// Files from elsewhere are copied in here for an agent that reads nothing outside: git passes over it. None in a
    /// folder without a repository, where a copy would only lie about.
    pub copies: Option<PathBuf>,
}

/// How files are named to an agent.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Named {
    /// At the end of the message.
    pub words: Vec<String>,
    /// Options of its program, each with a picture.
    pub options: Vec<(&'static str, String)>,
}

pub fn named(agent: &Agent, files: &[Given], place: &Place) -> Named {
    let mut named = Named::default();
    for file in files {
        let hands = file.hands(agent);
        let path = settled(file, hands, place);
        // In its own folder as anybody there would write it.
        let short = path.strip_prefix(&place.folder).ok().filter(|rest| !rest.as_os_str().is_empty());
        let told = short.unwrap_or(&path).to_string_lossy();
        let told = if short.is_some() { told.replace('\\', "/") } else { told.into_owned() };
        let plain = told.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-/".contains(&b));
        let word = match hands {
            Hands::Mentions | Hands::MentionsInside if plain => format!("@{told}"),
            Hands::Mentions if !told.contains('"') => format!("@\"{told}\""),
            // Codex takes a comma for the end of one and the beginning of the next.
            Hands::Option(option) if !path.to_string_lossy().contains(',') => {
                named.options.push((option, path.to_string_lossy().into_owned()));
                continue;
            }
            _ if plain => told,
            _ => format!("\"{told}\""),
        };
        named.words.push(word);
    }
    named
}

/// Where the agent finds the file.
fn settled(file: &Given, hands: Hands, place: &Place) -> PathBuf {
    // What is in the project is in the agent's own work tree as well, and that is the one to work on.
    if let Some((from, to)) = &place.moved {
        if let Some(rest) = below(&file.path, from) {
            let there = to.join(rest);
            if !there.exists() && file.what != What::Folder {
                let _ = copy(&file.path, &there);
            }
            if there.exists() {
                return there;
            }
        }
    }
    let elsewhere = below(&file.path, &place.folder).is_none();
    if let Some(copies) = place.copies.as_ref().filter(|_| file.pasted || hands.inside() && elsewhere) {
        let name = clean(&file.name());
        let free = (1..100).map(|n| copies.join(numbered(&name, n))).find(|path| !path.exists());
        if let Some(there) = free.filter(|there| file.what != What::Folder && copy(&file.path, there).is_ok()) {
            return there;
        }
    }
    file.path.clone()
}

/// `path` from `folder` on, where it is in it, whatever links lead there.
fn below(path: &Path, folder: &Path) -> Option<PathBuf> {
    let real = |path: &Path| std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    real(path).strip_prefix(real(folder)).ok().map(Path::to_path_buf)
}

fn copy(from: &Path, to: &Path) -> std::io::Result<()> {
    if std::fs::metadata(from)?.len() > MOST_COPIED {
        return Err(std::io::Error::other("it is too large"));
    }
    if let Some(folder) = to.parent() {
        std::fs::create_dir_all(folder)?;
    }
    std::fs::copy(from, to).map(drop)
}

/// A name every program takes in a path: "Ekran Görüntüsü 12.png" → `ekran-goruntusu-12.png`.
fn clean(name: &str) -> String {
    let mut out = String::new();
    for c in crate::audit::fold(name).chars() {
        if c.is_ascii_alphanumeric() || matches!(c, '.' | '_') {
            out.push(c);
        } else if !out.is_empty() && !out.ends_with('-') {
            out.push('-');
        }
    }
    let (stem, ending) = out.rsplit_once('.').map_or((out.as_str(), ""), |(stem, ending)| (stem, ending));
    let stem = stem.trim_matches(['-', '.', '_']);
    let stem: String = if stem.is_empty() { "file".into() } else { stem.chars().take(60).collect() };
    let ending: String = ending.trim_matches(['-', '_']).chars().take(12).collect();
    if ending.is_empty() {
        stem
    } else {
        format!("{stem}.{ending}")
    }
}

/// `plan.md`, `plan-2.md`.
fn numbered(name: &str, n: u32) -> String {
    match (n, name.rsplit_once('.')) {
        (1, _) => name.to_string(),
        (_, Some((stem, ending))) => format!("{stem}-{n}.{ending}"),
        (_, None) => format!("{name}-{n}"),
    }
}

#[cfg(test)]
mod tests {
    use super::super::who::by_id;
    use super::*;

    struct Desk(PathBuf);

    impl Desk {
        fn new(name: &str) -> Self {
            let at = std::env::temp_dir().join(format!("nobi-launch-files-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&at);
            std::fs::create_dir_all(&at).unwrap();
            // As the system has it: its folder for temporary files may be a link.
            Self(std::fs::canonicalize(at).unwrap())
        }
        fn file(&self, path: &str) -> PathBuf {
            let at = self.0.join(path);
            std::fs::create_dir_all(at.parent().unwrap()).unwrap();
            std::fs::write(&at, path).unwrap();
            at
        }
        fn given(&self, path: &str) -> Given {
            new(self.file(path), false).unwrap()
        }
    }

    impl Drop for Desk {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn words(agent: &str, files: &[Given], place: &Place) -> Vec<String> {
        named(by_id(agent).unwrap(), files, place).words
    }

    #[test]
    #[cfg(unix)]
    fn an_agent_hears_of_a_file_in_its_own_way() {
        let desk = Desk::new("ways");
        let (picture, plan) = (desk.given("desk/Ekran Görüntüsü 1.png"), desk.given("desk/plan.md"));
        let shop = desk.0.join("shop");
        std::fs::create_dir_all(&shop).unwrap();
        let place = || Place { folder: shop.clone(), moved: None, copies: Some(shop.join(".nobi/files")) };
        let both = [picture.clone(), plan.clone()];
        let at = |path: &str| desk.0.join(path).to_string_lossy().into_owned();
        assert_eq!(
            words("claude", &both, &place()),
            [format!("@\"{}\"", at("desk/Ekran Görüntüsü 1.png")), format!("@{}", at("desk/plan.md"))],
            "from anywhere"
        );
        assert!(!shop.join(".nobi").exists(), "and nothing is copied for it");
        let codex = named(by_id("codex").unwrap(), &both, &place());
        assert_eq!(codex.options, [("-i", at("desk/Ekran Görüntüsü 1.png"))]);
        assert_eq!(codex.words, [at("desk/plan.md")]);
        assert_eq!(
            words("copilot", &both, &place()),
            ["@.nobi/files/ekran-goruntusu-1.png", "@.nobi/files/plan.md"],
            "a copy in its own folder"
        );
        assert_eq!(std::fs::read_to_string(shop.join(".nobi/files/plan.md")).unwrap(), "desk/plan.md");
        assert_eq!(words("opencode", &both[1..], &place()), [".nobi/files/plan-2.md"], "beside the one there");
        // No repository: nothing is put into the user's folder.
        let bare = Place { folder: shop.clone(), ..Place::default() };
        assert_eq!(words("copilot", &both[1..], &bare), [format!("@{}", at("desk/plan.md"))]);
        assert_eq!(words("opencode", &both[..1], &bare), [format!("\"{}\"", at("desk/Ekran Görüntüsü 1.png"))]);
    }

    #[test]
    fn a_file_of_the_project_is_the_one_in_the_agents_own_work_tree() {
        let desk = Desk::new("moved");
        let (cart, notes) = (desk.given("shop/src/cart.ts"), desk.given("shop/my notes.txt"));
        let own = desk.0.join("shop/.nobi/worktrees/fix");
        desk.file("shop/.nobi/worktrees/fix/src/cart.ts");
        let place = Place {
            folder: own.clone(),
            moved: Some((desk.0.join("shop"), own.clone())),
            copies: Some(own.join(".nobi/files")),
        };
        assert_eq!(words("claude", &[cart.clone(), notes.clone()], &place), ["@src/cart.ts", "@\"my notes.txt\""]);
        assert!(own.join("my notes.txt").is_file(), "one that git doesn't have comes along");
        assert_eq!(words("gemini", &[notes], &place), ["\"my notes.txt\""], "no `@` that would end at the space");
        // From a folder in the work tree.
        let api = Place { folder: own.join("api"), ..place };
        let whole = own.join("src/cart.ts").to_string_lossy().into_owned();
        assert!(words("claude", &[cart], &api)[0].contains(&whole));
    }

    #[test]
    fn a_comma_in_its_name_makes_no_two_pictures() {
        let desk = Desk::new("comma");
        let place = Place { folder: desk.0.clone(), ..Place::default() };
        let named = named(by_id("codex").unwrap(), &[desk.given("a, b.png")], &place);
        assert_eq!((named.words, named.options), (vec!["\"a, b.png\"".to_string()], Vec::new()));
    }

    #[test]
    fn what_is_pasted_is_kept_for_a_day() {
        let desk = Desk::new("pasted");
        let first = keep(&desk.0, "../../Bild ä.PNG", b"png").unwrap();
        assert!(first.starts_with(&desk.0) && first.ends_with("bild-a.png"), "{first:?}");
        assert_eq!(std::fs::read(&first).unwrap(), b"png");
        let long_ago = std::time::SystemTime::now() - KEPT * 2;
        let own = first.parent().unwrap();
        #[cfg(unix)]
        {
            let made_then = |file: &Path| {
                std::fs::File::open(file).unwrap().set_modified(long_ago).unwrap();
                std::fs::File::open(file.parent().unwrap()).unwrap().set_modified(long_ago).unwrap();
            };
            made_then(&first);
            let drawn_on = keep(&desk.0, "plan.png", b"png").unwrap();
            made_then(&drawn_on);
            std::fs::write(&drawn_on, b"with an arrow").unwrap();
            let users = desk.file("mine/notes.txt");
            std::fs::File::open(users.parent().unwrap()).unwrap().set_modified(long_ago).unwrap();
            keep(&desk.0, "b.png", b"png").unwrap();
            assert!(!own.exists());
            assert!(drawn_on.exists(), "an agent has gone on with it since");
            assert!(users.exists(), "nothing but what was pasted goes");
        }
        #[cfg(not(unix))]
        let _ = (long_ago, own);
        assert!(keep(&desk.0, "c.png", &vec![0; MOST_PASTED + 1]).is_err());
    }

    #[test]
    fn a_name_is_made_fit_for_every_program() {
        for (name, fit) in [
            ("Ekran Görüntüsü 2026-12-25 14.03.22.png", "ekran-goruntusu-2026-12-25-14.03.22.png"),
            ("截图.png", "file.png"),
            (".env", "file.env"),
            ("notes", "notes"),
            ("-rf $(id).txt", "rf-id.txt"),
            ("", "file"),
            ("..", "file"),
        ] {
            assert_eq!(clean(name), fit, "{name}");
        }
        assert_eq!(
            (numbered("a.png", 1), numbered("a.png", 2), numbered("a", 3)),
            ("a.png".into(), "a-2.png".into(), "a-3".into())
        );
    }

    #[test]
    fn only_so_many_go_along_and_each_once() {
        let desk = Desk::new("many");
        let mut all = Vec::new();
        add(&mut all, vec![desk.given("a.txt"), desk.given("a.txt")]);
        assert_eq!(all.len(), 1);
        add(&mut all, (0..20).map(|n| desk.given(&format!("{n}.txt"))).collect());
        assert_eq!(all.len(), MOST);
        assert!(new(desk.0.join("missing"), false).is_none() && new("relative.txt".into(), false).is_none());
        assert_eq!(new(desk.0.clone(), false).map(|one| one.what), Some(What::Folder));
        assert_eq!(desk.given("x.JPG").what, What::Picture);
        assert_eq!(desk.given("x.svg").what, What::File, "agents take that for text");
    }
}
