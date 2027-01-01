//! The pictures that a session's turn has made or changed: a chart, a logo, a screenshot of the page it works on. They
//! stand on the session's page, a changed one beside what it was before (`src/ui/made.ts`).
//!
//! Two know of them. What the turn left in its project the trees say that are taken as it begins and ends (`snap.rs`),
//! and they have the picture as it was. And while it goes on, a call may say that it has saved one (`pictures.rs` of
//! the relay): that is believed only of a file that this turn has written, in the project or in a folder for temporary
//! files.
//!
//! An agent's picture may be anybody's. The page knows each by a number and gets nothing that `picture_head` hasn't
//! passed; it never names a file. Nothing of them is kept: each is read from where it lies, when somebody looks.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::UNIX_EPOCH;

use serde::Serialize;
use serde_json::{json, Value};
use tauri::ipc::Response;
use tauri::{AppHandle, Emitter};

use crate::audit::now_ms;
use crate::far::Here;
use crate::picture_head::{self, No};
use crate::{given, island, snap, tell};

/// So many of one turn are told of, the last ones first.
const MOST: usize = 40;
/// Sessions remembered at once; the one whose turn began first goes first.
const MOST_SESSIONS: usize = 60;
/// A larger one only lies in its folder.
const MOST_BYTES: u64 = 20 << 20;
/// A turn that nobody saw begin has begun so long ago at least.
const A_WHILE: u64 = 120_000;
/// Some drives keep time in steps of two seconds.
const STEP: u64 = 2_000;
/// What an agent asks a prompt's own event to begin: no longer ago than this it is the same moment.
const SAME: u64 = 30_000;

const ENDINGS: [&str; 5] = ["png", "jpg", "jpeg", "webp", "gif"];

#[derive(Clone)]
struct Picture {
    id: String,
    /// As the page names it: from the project's folder on, or its name alone.
    file: String,
    path: PathBuf,
    /// When it was written, and how large it was then: another one in its place is another picture.
    stamp: (u64, u64),
    /// Its name in the trees of the turn, and whether the turn found one there.
    tree: Option<(String, bool)>,
}

#[derive(Default)]
struct Turn {
    began: u64,
    /// The last prompt came then.
    asked: u64,
    pictures: Vec<Picture>,
}

static TURNS: LazyLock<Mutex<HashMap<String, Turn>>> = LazyLock::new(Mutex::default);

fn turns() -> MutexGuard<'static, HashMap<String, Turn>> {
    TURNS.lock().unwrap_or_else(PoisonError::into_inner)
}

fn with<T>(session: &str, then: impl FnOnce(&mut Turn) -> T) -> T {
    let mut turns = turns();
    if turns.len() >= MOST_SESSIONS && !turns.contains_key(session) {
        let oldest = turns.iter().min_by_key(|(_, turn)| turn.began).map(|(session, _)| session.clone());
        oldest.and_then(|session| turns.remove(&session));
    }
    let new = || Turn { began: now_ms().saturating_sub(A_WHILE), ..Turn::default() };
    then(turns.entry(session.to_string()).or_insert_with(new))
}

/// What the page hears of one.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Told {
    id: String,
    file: String,
    /// There is one as it was before.
    was: bool,
}

fn told(pictures: &[Picture]) -> Vec<Told> {
    let one = |picture: &Picture| Told {
        id: picture.id.clone(),
        file: picture.file.clone(),
        was: picture.tree.as_ref().is_some_and(|(_, was)| *was),
    };
    pictures.iter().take(MOST).map(one).collect()
}

pub fn is_picture(name: &str) -> bool {
    let ending = Path::new(name).extension().unwrap_or_default().to_string_lossy().to_lowercase();
    ENDINGS.contains(&ending.as_str())
}

// ── While it goes on ─────────────────────────────────────────────────────────

/// The user has asked for something: a turn is about to begin, if this is no word to the one that runs.
pub fn asked(session: &Here) {
    with(session, |turn| turn.asked = now_ms());
}

/// The turn begins: what the last one has made is no news any more.
pub fn begins(session: &str) {
    with(session, |turn| {
        let now = now_ms();
        turn.began = if now.saturating_sub(turn.asked) < SAME { turn.asked } else { now };
        turn.pictures.retain(|picture| picture.stamp.0 + STEP >= turn.began);
    });
}

/// A call of the turn is over, and these names of pictures stood in it. Those that it wrote are told of at once.
pub fn heard(app: &AppHandle, session: &Here, cwd: &Here, names: &Value) {
    let names: Vec<PathBuf> =
        names.as_array().into_iter().flatten().filter_map(Value::as_str).take(MOST).map(PathBuf::from).collect();
    if names.is_empty() || session.is_empty() {
        return;
    }
    let (app, session, cwd) = (app.clone(), session.to_string(), PathBuf::from(cwd));
    // Beside whoever brought the event: a file may lie on a slow drive.
    tauri::async_runtime::spawn_blocking(move || {
        let root = tell::folder_of(&session);
        let folders: Vec<PathBuf> = [Some(cwd.clone()), root].into_iter().flatten().collect();
        let began = with(&session, |turn| turn.began);
        let came: Vec<Picture> = names.iter().filter_map(|name| said(name, &cwd, &folders, began)).collect();
        if came.is_empty() {
            return;
        }
        let now = with(&session, |turn| {
            came.into_iter().for_each(|one| add(&mut turn.pictures, one));
            told(&turn.pictures)
        });
        let _ = app.emit_to(island::WINDOW_LABEL, "session-pictures", json!({ "session": session, "pictures": now }));
    });
}

/// The picture that a call says it has saved, if this turn wrote one there.
fn said(name: &Path, cwd: &Path, folders: &[PathBuf], began: u64) -> Option<Picture> {
    let path = match name.strip_prefix("~") {
        Ok(rest) => crate::sys::home().join(rest),
        Err(_) => cwd.join(name),
    };
    if !path.is_absolute() || !crate::on_local_disk(&path) || !is_picture(&path.to_string_lossy()) {
        return None;
    }
    let real = std::fs::canonicalize(&path).ok()?;
    let folder = |folder: &PathBuf| std::fs::canonicalize(folder).ok().filter(|folder| folder.parent().is_some());
    let project = folders.iter().filter_map(folder).find(|folder| real.starts_with(folder));
    if project.is_none() && !temporary().iter().filter_map(folder).any(|folder| real.starts_with(folder)) {
        return None;
    }
    let inside = project.and_then(|project| real.strip_prefix(project).ok().map(Path::to_path_buf));
    let stamp = stamp(&real)?;
    // What the user has given it (`enclosed`) is no work of its own.
    if inside.as_ref().is_some_and(|inside| inside.starts_with(".nobi")) || stamp.0 + STEP < began || stamp.1 == 0 {
        return None;
    }
    let file = shown(&inside.unwrap_or_else(|| real.file_name().map(PathBuf::from).unwrap_or_default()));
    Some(Picture { id: given::number(), file, path: real, stamp, tree: None })
}

fn shown(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/")
}

/// Where programs put what nobody is to keep.
fn temporary() -> Vec<PathBuf> {
    let mut all = vec![std::env::temp_dir()];
    if cfg!(unix) {
        all.extend(["/tmp", "/var/tmp"].map(PathBuf::from));
    }
    all
}

/// When a file was written, and how large it is. None: it is none.
fn stamp(path: &Path) -> Option<(u64, u64)> {
    let meta = std::fs::symlink_metadata(path).ok().filter(std::fs::Metadata::is_file)?;
    let at = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64;
    Some((at, meta.len()))
}

/// The last one first. One that is there stays what it is for the page for as long as nobody writes it anew.
fn add(pictures: &mut Vec<Picture>, one: Picture) {
    let known = pictures.iter().position(|known| known.path == one.path).map(|at| pictures.remove(at));
    let one = match known {
        Some(known) if known.stamp == one.stamp => Picture { id: known.id, tree: one.tree.or(known.tree), ..one },
        _ => one,
    };
    let at = pictures.iter().position(|known| known.stamp.0 <= one.stamp.0).unwrap_or(pictures.len());
    pictures.insert(at, one);
}

// ── What the page asks for ───────────────────────────────────────────────────

/// The turn is over, and the trees say what it has changed (`snap::turn_ends`): its pictures, the last one first.
#[tauri::command]
pub async fn turn_pictures(session: Here) -> Vec<Told> {
    let look = move || {
        let (root, files) = snap::pictures(&session, is_picture);
        let root = std::fs::canonicalize(&root).unwrap_or(root);
        let found = files.into_iter().map(|(name, was)| {
            let path = root.join(&name);
            // One that has gone since is still in the tree.
            let stamp = stamp(&path).unwrap_or_default();
            Picture { id: given::number(), file: name.clone(), path, stamp, tree: Some((name, was)) }
        });
        let found: Vec<Picture> = found.collect();
        with(&session, |turn| {
            found.into_iter().for_each(|one| add(&mut turn.pictures, one));
            told(&turn.pictures)
        })
    };
    tauri::async_runtime::spawn_blocking(look).await.unwrap_or_default()
}

fn find(session: &str, id: &str) -> Option<Picture> {
    turns().get(session)?.pictures.iter().find(|picture| picture.id == id).cloned()
}

fn bytes(session: &str, id: &str, before: bool) -> Result<Vec<u8>, No> {
    let picture = find(session, id).ok_or(No::Gone)?;
    if let Some((name, _)) = &picture.tree {
        // As the turn left it, whatever has become of the file since.
        match snap::picture(session, name, before, MOST_BYTES) {
            Err(No::Gone) if !before => {}
            read => return read.and_then(|bytes| picture_head::passes(&bytes).map(|_| bytes)),
        }
    } else if before {
        return Err(No::Gone);
    }
    // No link by now, and nothing that leads elsewhere.
    if std::fs::canonicalize(&picture.path).ok().as_ref() != Some(&picture.path) {
        return Err(No::Gone);
    }
    picture_head::shown(&picture.path, MOST_BYTES).map(|(_, bytes)| bytes)
}

/// The picture with this number as it is, for the phone that was asked for it by its name (`phone/work.rs`).
pub fn now(session: &Here, id: &str) -> Option<Vec<u8>> {
    bytes(session, id, false).ok()
}

/// The picture with this number, or as it was `before` the turn. Why not, where a page can't have it.
#[tauri::command]
pub async fn turn_picture(session: Here, id: String, before: bool) -> Result<Response, No> {
    let read = tauri::async_runtime::spawn_blocking(move || bytes(&session, &id, before)).await;
    read.unwrap_or(Err(No::Gone)).map(Response::new)
}

/// Shows it in its folder. Never opened itself: nobody knows what is in it.
#[tauri::command(async)]
pub fn turn_picture_show(session: Here, id: String) -> bool {
    find(&session, &id).is_some_and(|picture| crate::reveal(&as_written(picture.path), true))
}

/// Windows: the system's file manager knows no path that begins with `\\?\`.
fn as_written(path: PathBuf) -> PathBuf {
    let text = path.to_string_lossy();
    match text.strip_prefix(r"\\?\").filter(|rest| !rest.starts_with("UNC")) {
        Some(rest) => PathBuf::from(rest),
        None => path,
    }
}

/// The session is over.
pub fn over(session: &str) {
    turns().remove(session);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::picture_head::tests::png_of;

    struct Bench(PathBuf);

    impl Bench {
        fn new(name: &str) -> Self {
            // Not in the folder for temporary files: that is one a picture may lie in.
            let at = Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("target")
                .join(format!("made-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&at);
            std::fs::create_dir_all(at.join("shop")).unwrap();
            Self(std::fs::canonicalize(at).unwrap())
        }
        fn put(&self, path: &str, bytes: &[u8]) -> PathBuf {
            let at = self.0.join(path);
            std::fs::create_dir_all(at.parent().unwrap()).unwrap();
            std::fs::write(&at, bytes).unwrap();
            at
        }
    }

    impl Drop for Bench {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn a_picture_that_a_call_names_is_believed_if_this_turn_wrote_it_where_it_may() {
        let bench = Bench::new("said");
        let (shop, png) = (bench.0.join("shop"), png_of(20, 10));
        let folders = [shop.clone()];
        let began = now_ms();
        let of = |name: &str| said(Path::new(name), &shop, &folders, began).map(|picture| picture.file);
        bench.put("shop/out/chart.png", &png);
        bench.put("elsewhere/mine.png", &png);
        bench.put("shop/.nobi/files/a/screenshot.png", &png);
        bench.put("shop/empty.png", b"");
        bench.put("shop/notes.txt", b"x");
        assert_eq!(of("out/chart.png").as_deref(), Some("out/chart.png"));
        assert_eq!(of(&shop.join("out/../out/chart.png").to_string_lossy()).as_deref(), Some("out/chart.png"));
        for not in [
            "../elsewhere/mine.png",
            ".nobi/files/a/screenshot.png",
            "empty.png",
            "notes.txt",
            "out",
            "none.png",
            r"\\\\server\\share\\x.png",
        ] {
            assert_eq!(of(not), None, "{not}");
        }
        let there = std::env::temp_dir().join(format!("nobi-made-{}.png", std::process::id()));
        std::fs::write(&there, &png).unwrap();
        let name = there.file_name().map(|name| name.to_string_lossy().into_owned());
        assert_eq!(of(&there.to_string_lossy()), name, "by its name alone");
        std::fs::remove_file(there).unwrap();
        #[cfg(unix)]
        {
            let old = shop.join("out/chart.png");
            let before = std::time::SystemTime::now() - std::time::Duration::from_secs(60);
            std::fs::File::open(&old).unwrap().set_modified(before).unwrap();
            assert_eq!(of("out/chart.png"), None, "it was there before the turn");
            std::os::unix::fs::symlink(bench.0.join("elsewhere/mine.png"), shop.join("link.png")).unwrap();
            assert_eq!(of("link.png"), None, "where a link leads counts");
        }
    }

    #[test]
    fn a_page_gets_a_picture_by_its_number_and_nothing_else() {
        let bench = Bench::new("number");
        let (shop, s) = (bench.0.join("shop"), "made-1");
        let chart = bench.put("shop/chart.png", &png_of(20, 10));
        begins(s);
        let folders = [shop.clone()];
        let put = |name: &str| {
            let one = said(Path::new(name), &shop, &folders, 0).unwrap();
            with(s, |turn| add(&mut turn.pictures, one));
            let now = with(s, |turn| told(&turn.pictures));
            now.into_iter().find(|one| one.file == name).unwrap().id
        };
        let id = put("chart.png");
        assert_eq!(put("chart.png"), id, "the same picture, heard of twice");
        assert_eq!(bytes(s, &id, false).map(|bytes| bytes.len()), Ok(29));
        assert_eq!(bytes(s, &id, true), Err(No::Gone), "nobody has it as it was");
        for not in ["", "chart.png", &chart.to_string_lossy()] {
            assert_eq!(bytes(s, not, false), Err(No::Gone), "{not}");
        }
        assert_eq!(bytes("made-2", &id, false), Err(No::Gone), "another session's");

        bench.put("shop/huge.png", &png_of(60_000, 60_000));
        bench.put("shop/page.png", b"<svg onload=alert(1)>");
        assert_eq!(bytes(s, &put("huge.png"), false), Err(No::Large));
        assert_eq!(bytes(s, &put("page.png"), false), Err(No::Broken));
        #[cfg(unix)]
        {
            let other = bench.put("elsewhere/mine.png", &png_of(5, 5));
            std::fs::remove_file(&chart).unwrap();
            std::os::unix::fs::symlink(other, &chart).unwrap();
            assert_eq!(bytes(s, &id, false), Err(No::Gone), "a link has taken its place");
        }
        over(s);
        assert!(find(s, &id).is_none());
    }

    #[test]
    fn the_last_one_stands_first_and_a_new_one_in_its_place_is_another() {
        let one = |name: &str, at: u64| Picture {
            id: format!("{name}{at}"),
            file: name.into(),
            path: name.into(),
            stamp: (at, 1),
            tree: None,
        };
        let mut all = Vec::new();
        for (name, at) in [("a", 1), ("c", 3), ("b", 2), ("a", 4), ("c", 3)] {
            add(&mut all, one(name, at));
        }
        assert_eq!(all.iter().map(|one| one.id.as_str()).collect::<Vec<_>>(), ["a4", "c3", "b2"]);
        for n in 10..100 {
            add(&mut all, one(&n.to_string(), n));
        }
        assert_eq!((told(&all).len(), told(&all)[0].id.as_str()), (MOST, "9999"));
    }

    #[test]
    fn a_turn_begins_with_its_prompt_and_a_word_in_between_begins_none() {
        let s = "made-3";
        asked(&s.into());
        let at = turns()[s].asked;
        begins(s);
        assert_eq!(turns()[s].began, at);
        with(s, |turn| {
            turn.pictures.push(Picture {
                id: "x".into(),
                file: "x".into(),
                path: "x".into(),
                stamp: (at + 5, 1),
                tree: None,
            })
        });
        asked(&s.into());
        assert_eq!(turns()[s].pictures.len(), 1);
        with(s, |turn| turn.pictures[0].stamp.0 = at.saturating_sub(STEP * 2));
        begins(s);
        assert!(turns()[s].pictures.is_empty(), "what the last one has made is no news any more");
        over(s);
    }
}
