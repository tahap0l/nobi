//! The shelf: what the user drops on the island lies there until it is dragged out again or put away.
//!
//! A thing on it is the place where a file lies, and nothing more: it is never copied, read, opened or sent, and
//! what is moved or deleted elsewhere isn't on it any more either. The page gets a number for it, its name and its
//! folder's, and never learns the whole way there. The mascot can be asked about one, as about any file (`given`).
//!
//! They are kept in `shelf.json`, so that they are still there after a restart.

#[cfg(target_os = "linux")]
#[path = "shelf/linux.rs"]
mod here;
#[cfg(target_os = "macos")]
#[path = "shelf/mac.rs"]
mod here;
#[cfg(windows)]
#[path = "shelf/win.rs"]
mod here;

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::{given, island, log, settings};

/// So many have room.
const MOST: usize = 50;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct Thing {
    id: String,
    path: PathBuf,
    /// As it was when it came: a drive may take its time to say so again.
    #[serde(default)]
    folder: bool,
}

/// What the page knows of one (`Tile` in src/core/shelf.ts).
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Tile {
    pub id: String,
    pub name: String,
    /// The folder it lies in, by its name alone.
    pub inside: String,
    pub folder: bool,
}

impl Thing {
    fn tile(&self) -> Tile {
        let name = |of: Option<&std::ffi::OsStr>| of.unwrap_or_default().to_string_lossy().into_owned();
        let inside = name(self.path.parent().and_then(Path::file_name));
        // The root of a drive has no name of its own.
        let own = self.path.file_name().unwrap_or(self.path.as_os_str());
        Tile { id: self.id.clone(), name: name(Some(own)), inside, folder: self.folder }
    }
}

static ALL: Mutex<Option<Vec<Thing>>> = Mutex::new(None);

fn file() -> PathBuf {
    settings::local_dir().join("shelf.json")
}

fn load(file: &Path) -> Vec<Thing> {
    let bytes = crate::sys::read_at_most(file, 512 * 1024).unwrap_or_default();
    let mut all: Vec<Thing> = serde_json::from_slice(&bytes).unwrap_or_default();
    all.retain(|thing| !thing.id.is_empty() && thing.path.is_absolute());
    all.truncate(MOST);
    all
}

fn save(all: &[Thing]) {
    // A name that is no text can't be written down: it is here until Nobi ends.
    let all: Vec<&Thing> = all.iter().filter(|thing| thing.path.to_str().is_some()).collect();
    let bytes = serde_json::to_vec(&all).unwrap_or_default();
    if let Err(err) = settings::replace_private(&file(), &bytes) {
        log::line(format!("shelf: shelf.json could not be written: {err}"));
    }
}

fn all() -> MutexGuard<'static, Option<Vec<Thing>>> {
    let mut all = ALL.lock().unwrap_or_else(PoisonError::into_inner);
    if all.is_none() {
        *all = Some(load(&file()));
    }
    all
}

/// Lays what came in front of the others: how many lie there now, and how many found no room.
fn lay(all: &mut Vec<Thing>, came: Vec<Thing>) -> (usize, usize) {
    let (mut front, mut left) = (Vec::<Thing>::new(), 0);
    for thing in came {
        let same = |other: &Thing| other.path == thing.path;
        if front.iter().any(same) {
            continue;
        }
        // One that was there already comes to the front, under the number the page knows it by.
        match all.iter().position(same) {
            Some(at) => front.push(all.remove(at)),
            None if all.len() + front.len() < MOST => front.push(thing),
            None => left += 1,
        }
    }
    let lies = front.len();
    all.splice(0..0, front);
    (lies, left)
}

/// What the island hears when there is something else on it.
#[derive(Clone, Serialize)]
struct Told {
    tiles: Vec<Tile>,
    /// So many have just come, and so many more had no room.
    came: usize,
    left: usize,
}

fn tell(app: &AppHandle, all: &[Thing], (came, left): (usize, usize)) {
    let told = Told { tiles: all.iter().map(Thing::tile).collect(), came, left };
    let _ = app.emit_to(island::WINDOW_LABEL, "shelf-changed", told);
}

/// These were dropped on the island.
pub fn put(app: &AppHandle, paths: Vec<PathBuf>) {
    let app = app.clone();
    // Beside the main thread: whether one is a folder a slow drive may take its time to say.
    std::thread::spawn(move || {
        let thing = |path: PathBuf| Thing { id: given::number(), folder: path.is_dir(), path };
        let came: Vec<Thing> = paths.into_iter().filter(|path| path.is_absolute()).map(thing).collect();
        if came.is_empty() {
            return;
        }
        let mut guard = all();
        let all = guard.get_or_insert_default();
        let news = lay(all, came);
        save(all);
        tell(&app, all, news);
    });
}

fn take_off(app: &AppHandle, ids: &[String]) {
    let mut guard = all();
    let all = guard.get_or_insert_default();
    let before = all.len();
    all.retain(|thing| !ids.contains(&thing.id));
    if all.len() != before {
        save(all);
        tell(app, all, (0, 0));
    }
}

/// What lies on it, the newest first.
#[tauri::command(async)]
pub fn shelf_tiles() -> Vec<Tile> {
    all().get_or_insert_default().iter().map(Thing::tile).collect()
}

/// Which of them aren't there any more: moved, deleted, or on a drive that has gone.
#[tauri::command(async)]
pub fn shelf_gone() -> Vec<String> {
    let all = all().clone().unwrap_or_default();
    all.into_iter().filter(|thing| is_gone(&thing.path)).map(|thing| thing.id).collect()
}

fn is_gone(path: &Path) -> bool {
    use std::io::ErrorKind::PermissionDenied;
    path.symlink_metadata().is_err_and(|why| why.kind() != PermissionDenied)
}

#[tauri::command(async)]
pub fn shelf_put_away(app: AppHandle, ids: Vec<String>) {
    take_off(&app, &ids);
}

/// The mascot is asked about one: its bubble opens with it, as if it had been dropped there, and it stays here.
#[tauri::command(async)]
pub fn shelf_ask(app: AppHandle, id: String) {
    let path = all().get_or_insert_default().iter().find(|thing| thing.id == id).map(|thing| thing.path.clone());
    if let Some(path) = path {
        given::take(&app, vec![path], Some(true));
    }
}

// ── Out again ────────────────────────────────────────────────────────────────

/// What is being dragged out was dropped on Nobi itself: on its mascot, its bubble, or back on the island.
static STAYS: AtomicBool = AtomicBool::new(false);
/// So long after the end of a drag that is known at the latest.
const A_MOMENT: Duration = Duration::from_millis(150);

pub fn stays() {
    STAYS.store(true, Ordering::SeqCst);
}

/// The user drags these out of the island. True: another program has taken them, and they are off the shelf.
#[tauri::command]
pub async fn shelf_drag(app: AppHandle, ids: Vec<String>) -> bool {
    let mine = |thing: &&Thing| ids.contains(&thing.id);
    let paths: Vec<PathBuf> =
        all().get_or_insert_default().iter().filter(mine).map(|thing| thing.path.clone()).collect();
    if paths.is_empty() {
        return false;
    }
    STAYS.store(false, Ordering::SeqCst);
    let (say, said) = tokio::sync::oneshot::channel();
    let handle = app.clone();
    let _ = crate::busy::on_main(&app, "shelf::shelf_drag", move || {
        let _carried = crate::busy::ByHand::begin();
        if let Some(win) = island::window(&handle) {
            here::begin(&win, &paths, move |taken| {
                let _ = say.send(taken);
            });
        }
    });
    let taken = said.await.unwrap_or(false);
    tokio::time::sleep(A_MOMENT).await;
    let gone = taken && !STAYS.load(Ordering::SeqCst);
    if gone {
        take_off(&app, &ids);
    }
    gone
}

#[cfg(test)]
mod tests {
    use super::*;

    fn thing(path: &str) -> Thing {
        Thing { id: format!("number of {path}"), path: root().join(path), folder: false }
    }

    fn root() -> PathBuf {
        std::env::temp_dir()
    }

    fn names(all: &[Thing]) -> Vec<String> {
        all.iter().map(|thing| thing.tile().name).collect()
    }

    #[test]
    fn the_newest_lies_in_front_and_each_file_once() {
        let mut all = Vec::new();
        assert_eq!(lay(&mut all, vec![thing("a.pdf"), thing("b.jpg"), thing("a.pdf")]), (2, 0));
        assert_eq!(lay(&mut all, vec![thing("c.txt")]), (1, 0));
        assert_eq!(names(&all), ["c.txt", "a.pdf", "b.jpg"]);
        let mut again = thing("b.jpg");
        again.id = "another number".into();
        assert_eq!(lay(&mut all, vec![again]), (1, 0));
        assert_eq!(names(&all), ["b.jpg", "c.txt", "a.pdf"]);
        assert_eq!(all[0].id, "number of b.jpg", "the page knows it by that");
    }

    #[test]
    fn a_full_shelf_drops_nothing_that_lies_on_it() {
        let mut all: Vec<Thing> = (1..MOST).map(|n| thing(&format!("{n}.png"))).collect();
        assert_eq!(lay(&mut all, vec![thing("new.pdf"), thing("newer.pdf"), thing("7.png")]), (2, 1));
        assert_eq!(all.len(), MOST);
        assert_eq!(names(&all)[..3], ["new.pdf", "7.png", "1.png"]);
    }

    #[test]
    fn the_page_learns_a_name_and_a_folder_and_not_the_way_there() {
        let tile = Thing { path: root().join("private").join("Letters").join("Bank.pdf"), ..thing("") }.tile();
        assert_eq!((tile.name.as_str(), tile.inside.as_str()), ("Bank.pdf", "Letters"));
        assert!(!serde_json::to_string(&tile).unwrap().contains("private"));
        let drive = Thing { path: root().ancestors().last().unwrap().into(), ..thing("") }.tile();
        assert!(!drive.name.is_empty(), "a whole drive has a name, too");
    }

    #[test]
    fn it_is_still_there_after_a_restart_and_what_makes_no_sense_isn_t() {
        let dir = root().join(format!("nobi-shelf-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("shelf.json");
        let all = vec![thing("a.pdf"), Thing { folder: true, ..thing("Letters") }];
        std::fs::write(&file, serde_json::to_vec(&all).unwrap()).unwrap();
        assert_eq!(load(&file), all);
        std::fs::write(&file, r#"[{"id":"1","path":"not/from/the/root"},{"id":"","path":"/tmp/x"}]"#).unwrap();
        assert_eq!(load(&file), []);
        std::fs::write(&file, "half a li").unwrap();
        assert_eq!(load(&file), []);
        std::fs::remove_dir_all(&dir).unwrap();
        assert_eq!(load(&file), [], "nothing was ever dropped");
    }

    #[test]
    fn a_file_that_has_gone_is_known_by_that_alone() {
        let file = root().join(format!("nobi-gone-{}", std::process::id()));
        std::fs::write(&file, "x").unwrap();
        assert!(!is_gone(&file));
        std::fs::remove_file(&file).unwrap();
        assert!(is_gone(&file));
    }
}
