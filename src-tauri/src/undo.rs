//! Taking back a delete.
//!
//! What an agent deletes is gone: `rm` has no trash, and Claude Code's own rewind
//! covers the files it edits, not what its commands do. So before a command runs
//! that deletes something, each file of it gets a second name in Nobi's data
//! folder. That takes no room and no time: the file stays one file, and deleting
//! its first name leaves the second. Where that can't be done (another drive, a
//! file system without such names, a command that empties its files first), the
//! file is copied, within limits.
//!
//! git throws work away without naming it: `git reset --hard`, `git checkout -- .`,
//! `git clean -fd`. `worktree` finds the files with changes no commit has, and
//! those git doesn't know, and they are kept the same way.
//!
//! What nobody deleted after all is let go again at once: the user said no, the
//! command failed, the turn ended. What is gone is kept for the days the user
//! chose, and put back on a click, where it was. Never over anything that came
//! there since: only a file git put back as it has it, and nobody has written to
//! after that, makes room for the changes it took away.
//!
//! Left out: what is made again (`risk/remade.rs`), what a command names through a
//! variable or another command's output, what a script deletes on its own, a stash
//! or a branch dropped, and what is shredded: that is meant to leave nothing.
//! Nothing leaves this computer; the folder is the user's alone, and Settings
//! empties it.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::audit::now_ms;
use crate::risk::{self, Thrown};
use crate::settings;
use crate::worktree::{Index, Stamp, Tree};

/// Files kept of one delete; one with more is let go without a way back.
const MOST_FILES: usize = 50_000;
/// Kept of one delete, in bytes, and copied of it where a second name won't do.
const MOST_BYTES: u64 = 512 << 20;
const MOST_COPIED: u64 = 100 << 20;
/// Changes git throws away are copied up to this size each: whatever happens to the
/// file, the copy holds. A larger file gets a second name, as git writes a new one.
const COPIED_FIRST: u64 = 8 << 20;
/// Kept in all: past it the oldest go first.
const MOST_ALL: u64 = 1 << 30;
/// All the time a command waits for this.
const PATIENCE: Duration = Duration::from_millis(1500);
/// How long what is there stays once nothing new is kept: the longest there is.
const LONGEST_DAYS: u32 = 30;
/// Folders inside a deleted one that nobody wants back.
const LEFT_OUT: &[&str] = &["node_modules", ".next", ".nuxt", ".turbo", ".cache", "__pycache__", ".gradle", ".venv"];

const MANIFEST: &str = "manifest.json";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum What {
    Folder,
    /// Kept under this number.
    File(u32),
    /// Where the link pointed.
    Link(PathBuf),
}

/// Something the command named.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Root {
    path: PathBuf,
    /// The folder it is in as that really was, every link on the way followed.
    under: PathBuf,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Item {
    path: PathBuf,
    /// Which of the roots it lay below.
    root: usize,
    what: What,
    #[serde(default)]
    len: u64,
    /// Unix permission bits; 0 where there are none.
    #[serde(default)]
    mode: u32,
    /// Of a file git knows, with changes it is about to throw away.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    work: Option<Work>,
}

/// Changes git throws away: the file stays, or comes back, as git has it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Work {
    was: Stamp,
    /// It has changes no commit has, for certain (`worktree::Found`).
    sure: bool,
    /// Which of the delete's repositories it is in.
    tree: usize,
    /// As git left it, and git has all that is in it: what is kept may go over it.
    left: Option<Stamp>,
}

/// A repository, and the commit it was on.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Place {
    root: PathBuf,
    head: Option<String>,
}

/// One delete: what the command named, and all that lay below it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Kept {
    id: String,
    at: u64,
    session: String,
    cwd: PathBuf,
    /// The command, with secrets masked.
    command: String,
    roots: Vec<Root>,
    items: Vec<Item>,
    #[serde(default)]
    trees: Vec<Place>,
    /// The command has not been seen to delete anything yet.
    waiting: bool,
}

impl Kept {
    fn files(&self) -> usize {
        self.items.iter().filter(|i| i.what != What::Folder).count()
    }

    fn changes(&self) -> usize {
        self.items.iter().filter(|i| i.work.is_some()).count()
    }

    fn bytes(&self) -> u64 {
        self.items.iter().map(|i| i.len).sum()
    }
}

/// A delete as the pages show it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Deleted {
    pub id: String,
    pub at: u64,
    pub session: String,
    pub project: String,
    pub command: String,
    /// What was deleted, from the project's folder where it lies in it.
    pub names: Vec<String>,
    /// So many more, when there are more than `MOST_NAMES`.
    pub more: usize,
    pub files: usize,
    /// So many of them weren't deleted: git threw away the changes in them.
    pub changes: usize,
    pub bytes: u64,
}

/// What came of putting a delete back.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Restored {
    pub files: usize,
    /// Left alone: something is there by that name now, or it couldn't be put back.
    pub left: usize,
    /// Put beside what is there by that name now, under these names.
    pub beside: Vec<String>,
}

/// A command that is about to delete something, and who runs it.
#[derive(Debug, Clone, Default)]
pub struct About {
    /// Claude Code's id for the call; "" on a permission request, which has none.
    pub call: String,
    pub session: String,
    pub cwd: String,
    pub command: String,
    pub deletes: risk::Deletes,
    /// It runs on after its call is over (`run_in_background`).
    pub background: bool,
}

/// Whether there is a way back from what a command is about to do.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Way {
    Back {
        /// So many files are deleted, and kept.
        files: usize,
        /// In so many more, changes are.
        changes: usize,
        /// `files` is only about right: git decides which of them go, or a `find` does.
        about: bool,
        /// Something else may go that isn't kept.
        more: bool,
    },
    /// Too much of it, or not to be kept in the time there is, or nothing here that
    /// anybody could tell.
    None,
}

impl Way {
    /// For the card (`KeptNote` in bridge.ts).
    pub fn told(self) -> serde_json::Value {
        let (files, changes, about, more) = match self {
            Self::Back { files, changes, about, more } => (files, changes, about, more),
            Self::None => (0, 0, false, true),
        };
        serde_json::json!({ "files": files, "changes": changes, "about": about, "more": more })
    }
}

/// A command that has not been seen to delete anything yet.
struct Open {
    call: String,
    session: String,
    command: String,
    background: bool,
    /// The delete's, in the store.
    id: String,
}

/// The store, and the commands it waits for.
struct Undo {
    /// Locked by whoever touches the disk: one at a time.
    store: Mutex<Store>,
    open: Mutex<Vec<Open>>,
}

static UNDO: LazyLock<Undo> = LazyLock::new(|| Undo::at(settings::local_dir().join("undo")));

impl Undo {
    fn at(dir: PathBuf) -> Self {
        Self { store: Mutex::new(Store { dir }), open: Mutex::default() }
    }

    fn store(&self) -> MutexGuard<'_, Store> {
        self.store.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Never held while waiting for the store.
    fn open(&self) -> MutexGuard<'_, Vec<Open>> {
        self.open.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Takes the open deletes `of` picks out of the list, and says their ids.
    fn close(&self, of: impl Fn(&Open) -> bool) -> Vec<String> {
        let mut open = self.open();
        let (gone, stay) = std::mem::take(&mut *open).into_iter().partition::<Vec<_>, _>(|o| of(o));
        *open = stay;
        gone.into_iter().map(|o| o.id).collect()
    }

    fn keep(&self, about: &About, limits: Limits) -> Option<Way> {
        let store = self.store();
        let made = store.keep(about, limits);
        // A request says neither the call nor whether it runs in the background.
        let same = |o: &Open| {
            o.session == about.session
                && if about.call.is_empty() { o.command == about.command } else { o.call == about.call }
        };
        let (mut call, mut background) = (about.call.clone(), about.background);
        if let Some(before) = self.open().iter().find(|o| same(o)) {
            call.clone_from(&before.call);
            background |= before.background;
        }
        for id in self.close(same) {
            store.settle(&id);
        }
        match made {
            Ok(Some((id, way))) => {
                let (session, command) = (about.session.clone(), about.command.clone());
                self.open().push(Open { call, session, command, background, id });
                way
            }
            Ok(None) => None,
            Err(why) => {
                crate::log::line(format!("a delete is not kept: {why}"));
                Some(Way::None)
            }
        }
    }

    fn settle(&self, of: impl Fn(&Open) -> bool) -> Vec<Deleted> {
        let ids = self.close(of);
        if ids.is_empty() {
            return Vec::new();
        }
        let store = self.store();
        let done: Vec<Deleted> = ids.iter().filter_map(|id| store.settle(id)).collect();
        // What is kept has a second name here, so the disk gets nothing back for the delete:
        // the oldest make room now, not at the next tidying up.
        if !done.is_empty() {
            store.keep_within(MOST_ALL, 0);
        }
        done
    }

    fn tidy(&self, days: u32, now: u64) {
        let store = self.store();
        let waits: Vec<String> = self.open().iter().map(|o| o.id.clone()).collect();
        let settled = store.tidy(days, now, &waits);
        self.close(|o| settled.contains(&o.id));
    }

    fn list(&self) -> Vec<Deleted> {
        self.store().all().iter().filter(|k| !k.waiting).map(shown).collect()
    }

    /// One, or, without an id, all of them. One that waits for its command is
    /// nobody's to let go yet.
    fn forget(&self, id: Option<&str>) {
        let store = self.store();
        let kept = store.all().into_iter().filter(|k| !k.waiting && id.is_none_or(|id| id == k.id));
        kept.for_each(|k| store.discard(&k.id));
    }
}

/// Keeps what the command is about to delete. Takes `PATIENCE` at most, and
/// failing only means there is no way back, as before. None when no file is in
/// it: an empty folder.
///
/// The same command may come twice: before it runs, and once more as the user
/// allows it, maybe long after. Then the files are kept as they are now.
pub fn keep(about: &About) -> Option<Way> {
    let known = !about.deletes.paths.is_empty() || !about.deletes.discards.is_empty();
    let way = if known { UNDO.keep(about, Limits::REAL) } else { None };
    // None of it is there to be kept, as far as anybody can tell: that is said.
    way.or(about.deletes.more.then_some(Way::None))
}

/// Whether a session has a delete open: a look without the disk.
pub fn is_open(session: &str) -> bool {
    UNDO.open().iter().any(|o| o.session == session)
}

/// A call is over: what it deleted, when it did. What is still there is let go.
pub fn settle(session: &str, call: &str, command: &str) -> Vec<Deleted> {
    UNDO.settle(|o| is_over(o, session, call, command))
}

/// Whether the call that is over is this one's. One that runs on in the
/// background is left for the end of the turn.
fn is_over(o: &Open, session: &str, call: &str, command: &str) -> bool {
    let same = if o.call.is_empty() || call.is_empty() { o.command == command } else { o.call == call };
    o.session == session && !o.background && same
}

/// A turn or a session is over: whatever it left open.
pub fn settle_session(session: &str) -> Vec<Deleted> {
    UNDO.settle(|o| o.session == session)
}

/// What a run before this one left open, and what is past its days or its room.
pub fn tidy(days: u32) {
    UNDO.tidy(days, now_ms());
}

/// Tidies up at the start and every few hours, by the days set then.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || loop {
        tidy(crate::current(&app).undo_days);
        std::thread::sleep(Duration::from_secs(6 * 3600));
    });
}

/// Told to every window when the list of what is kept changed.
pub const CHANGED: &str = "undo-changed";
/// What a page is told about a delete that is no longer kept.
pub const GONE: &str = "undo_gone";

#[tauri::command(async)]
pub fn undo_list() -> Vec<Deleted> {
    UNDO.list()
}

/// Puts a delete back. Rejects with `undo_gone` when it is no longer kept. `beside`: a
/// file whose name another one has by now goes next to that one, under a name of its own.
#[tauri::command]
pub async fn undo_restore(app: AppHandle, id: String, beside: Option<bool>) -> Result<Restored, String> {
    // It may take minutes, and whoever answers the agents has only a few threads: not on one of those.
    let done = tauri::async_runtime::spawn_blocking(move || taken_back(&id, beside == Some(true))).await;
    let _ = app.emit(CHANGED, ());
    done.unwrap_or_else(|_| Err(GONE.into()))
}

fn taken_back(id: &str, beside: bool) -> Result<Restored, String> {
    // With a work tree that was taken away, that comes back: its files alone would be of no use to git.
    let tree = UNDO.store().read(id).map(|kept| kept.cwd).filter(|cwd| crate::worktrees::again(cwd));
    let done = UNDO.store().restore(id, beside);
    if let Some(tree) = tree {
        crate::worktrees::fill(&tree);
    }
    if let Ok(back) = &done {
        crate::log::line(format!("a delete was taken back: {} files, {} left", back.files, back.left));
    }
    done
}

/// `undo_restore` without a window to tell.
#[cfg(test)]
pub fn tests_restore(id: &str) {
    UNDO.store().restore(id, false).unwrap();
}

/// Lets one go for good, or, without an id, all of them.
#[tauri::command]
pub async fn undo_forget(app: AppHandle, id: Option<String>) {
    let _ = tauri::async_runtime::spawn_blocking(move || UNDO.forget(id.as_deref())).await;
    let _ = app.emit(CHANGED, ());
}

/// Names shown of one delete.
const MOST_NAMES: usize = 20;

fn shown(k: &Kept) -> Deleted {
    let name = |root: &Root| {
        let inside = root.path.strip_prefix(&k.cwd).ok().filter(|rest| !rest.as_os_str().is_empty());
        inside.unwrap_or(&root.path).to_string_lossy().replace('\\', "/")
    };
    Deleted {
        id: k.id.clone(),
        at: k.at,
        session: k.session.clone(),
        project: crate::pipe::folder_name(&k.cwd.to_string_lossy()),
        command: k.command.clone(),
        names: k.roots.iter().take(MOST_NAMES).map(name).collect(),
        more: k.roots.len().saturating_sub(MOST_NAMES),
        files: k.files(),
        changes: k.changes(),
        bytes: k.bytes(),
    }
}

#[derive(Clone, Copy)]
struct Limits {
    files: usize,
    bytes: u64,
    copied: u64,
    time: Duration,
}

impl Limits {
    const REAL: Self = Self { files: MOST_FILES, bytes: MOST_BYTES, copied: MOST_COPIED, time: PATIENCE };
}

/// The store: a folder for each delete, in Nobi's data folder.
struct Store {
    dir: PathBuf,
}

impl Store {
    /// The new delete's id, and what the card says of it: nothing, where only the
    /// command will tell. None when there is no file to keep.
    fn keep(&self, about: &About, limits: Limits) -> Result<Option<(String, Option<Way>)>, String> {
        let started = Instant::now();
        let late = || started.elapsed() > limits.time;
        let found = gather(about, &limits, &late, &self.dir)?;
        if found.items.iter().all(|i| i.what == What::Folder) {
            return Ok(None);
        }
        let id = format!("{:x}-{:x}", now_ms(), next());
        let dir = self.dir.join(&id);
        settings::private_dir(&self.dir).and_then(|()| settings::private_dir(&dir)).map_err(|e| e.to_string())?;
        let mut kept = Kept {
            id: id.clone(),
            at: now_ms(),
            session: about.session.clone(),
            cwd: PathBuf::from(&about.cwd),
            command: crate::redact::redact_target(&about.command).chars().take(500).collect(),
            roots: found.roots,
            items: found.items,
            trees: found.trees,
            waiting: true,
        };
        let mut more = about.deletes.more;
        // The list first: a crash half way leaves a folder that says what it is.
        let done = self.write(&kept).and_then(|()| {
            let mut copied = 0;
            let mut lost = Vec::new();
            for item in &kept.items {
                let What::File(n) = item.what else { continue };
                if late() {
                    return Err("it took too long".to_string());
                }
                let second = dir.join(n.to_string());
                let to_copy = match &item.work {
                    None => about.deletes.spoils,
                    Some(work) => work.sure && item.len <= COPIED_FIRST && copied + item.len <= limits.copied,
                };
                if !to_copy && std::fs::hard_link(&item.path, &second).is_ok() {
                    continue;
                }
                copied += item.len;
                if copied > limits.copied {
                    return Err("too large to copy".to_string());
                }
                // Gone meanwhile, or not ours to read: the rest still counts.
                if copy_new(&item.path, &second).is_err() {
                    lost.push(n);
                }
            }
            if !lost.is_empty() {
                more = true;
                kept.items.retain(|i| !matches!(i.what, What::File(n) if lost.contains(&n)));
                self.write(&kept)?;
            }
            match kept.files() {
                0 => Err("none of it could be read".into()),
                _ => Ok(()),
            }
        });
        if let Err(why) = done {
            self.discard(&id);
            return Err(why);
        }
        let changes = kept.items.iter().filter(|i| i.work.as_ref().is_some_and(|w| w.sure)).count();
        let files = kept.files() - kept.changes();
        let way = (files + changes > 0).then_some(Way::Back { files, changes, about: found.guessed, more });
        Ok(Some((id, way)))
    }

    fn write(&self, kept: &Kept) -> Result<(), String> {
        let text = serde_json::to_vec(kept).map_err(|e| e.to_string())?;
        settings::write_private_quick(&self.dir.join(&kept.id).join(MANIFEST), &text).map_err(|e| e.to_string())
    }

    fn read(&self, id: &str) -> Option<Kept> {
        if !well_formed(id) {
            return None;
        }
        let bytes = std::fs::read(self.dir.join(id).join(MANIFEST)).ok()?;
        serde_json::from_slice::<Kept>(&bytes)
            .ok()
            .filter(|k| k.id == id && k.items.iter().all(|i| i.root < k.roots.len()))
    }

    /// Every delete there is a list of, newest first.
    fn all(&self) -> Vec<Kept> {
        let mut all: Vec<Kept> = std::fs::read_dir(&self.dir)
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|e| self.read(&e.file_name().to_string_lossy()))
            .collect();
        all.sort_by_key(|k| std::cmp::Reverse(k.at));
        all
    }

    /// Takes a delete's folder away. Only ever a folder of the store's own, by
    /// the names it gives them, and never through a link.
    fn discard(&self, id: &str) {
        let dir = self.dir.join(id);
        if !well_formed(id) || !std::fs::symlink_metadata(&dir).is_ok_and(|m| m.is_dir()) {
            return;
        }
        let kept = self.read(id);
        let first_names: HashMap<u32, &Path> = kept
            .iter()
            .flat_map(|k| &k.items)
            .filter_map(|i| if let What::File(n) = i.what { Some((n, i.path.as_path())) } else { None })
            .collect();
        for entry in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
            let first = entry.file_name().to_string_lossy().parse().ok().and_then(|n: u32| first_names.get(&n));
            let_go(&entry.path(), first.copied());
        }
        let _ = std::fs::remove_dir(&dir);
    }

    fn settle(&self, id: &str) -> Option<Deleted> {
        let mut kept = self.read(id)?;
        let dir = self.dir.join(id);
        // Whether each repository is on the commit it was on, and its index now.
        let trees: Vec<(bool, Option<Index>)> = kept
            .trees
            .iter()
            .map(|place| {
                let tree = Tree::around(&place.root);
                let head = tree.as_ref().and_then(Tree::head);
                (head.is_some() && head == place.head, tree.and_then(|t| t.index()))
            })
            .collect();
        kept.items.retain_mut(|item| {
            let thrown = match &mut item.work {
                None => is_gone(&item.path),
                Some(work) => {
                    let second = if let What::File(n) = item.what { dir.join(n.to_string()) } else { PathBuf::new() };
                    thrown_away(&item.path, work, trees.get(work.tree), &second)
                }
            };
            // What is still there keeps its one name.
            if let (false, What::File(n)) = (thrown, &item.what) {
                let_go(&dir.join(n.to_string()), Some(&item.path));
            }
            thrown
        });
        if kept.files() == 0 {
            self.discard(id);
            return None;
        }
        // Roots nothing is left of go, and the items follow the others.
        let mut place = vec![None; kept.roots.len()];
        kept.items.iter().for_each(|i| place[i.root] = Some(0));
        for (new, at) in place.iter_mut().flatten().enumerate() {
            *at = new;
        }
        let mut of = place.iter();
        kept.roots.retain(|_| of.next().is_some_and(Option::is_some));
        kept.items.iter_mut().for_each(|i| i.root = place[i.root].unwrap_or_default());
        kept.waiting = false;
        if let Err(why) = self.write(&kept) {
            crate::log::line(format!("a delete's list couldn't be written: {why}"));
        }
        Some(shown(&kept))
    }

    /// Lets go of what was kept before `oldest`, and of the oldest until all of it takes no
    /// more than `room`.
    fn keep_within(&self, mut room: u64, oldest: u64) {
        // The newest first.
        for kept in self.all() {
            let bytes = kept.bytes();
            if !kept.waiting && (kept.at < oldest || bytes > room) {
                self.discard(&kept.id);
            } else {
                room = room.saturating_sub(bytes);
            }
        }
    }

    /// Returns what it settled: left open by a run before this one, or for days.
    fn tidy(&self, days: u32, now: u64, waits: &[String]) -> Vec<String> {
        let day = 24 * 3_600_000;
        let mut settled = Vec::new();
        for kept in self.all().iter().filter(|k| k.waiting) {
            if !waits.contains(&kept.id) || kept.at < now.saturating_sub(day) {
                self.settle(&kept.id);
                settled.push(kept.id.clone());
            }
        }
        // Switched off, nothing new is kept; what is there stays out its time.
        let days = if days == 0 { LONGEST_DAYS } else { days };
        let oldest = now.saturating_sub(u64::from(days) * day);
        self.keep_within(MOST_ALL, oldest);
        // A folder without a list a day later: its list was never written.
        for entry in std::fs::read_dir(&self.dir).into_iter().flatten().flatten() {
            let id = entry.file_name().to_string_lossy().into_owned();
            let old = entry
                .metadata()
                .and_then(|m| m.modified())
                .is_ok_and(|at| at.elapsed().is_ok_and(|age| age > Duration::from_millis(day)));
            if old && self.read(&id).is_none() {
                self.discard(&id);
            }
        }
        settled
    }

    fn restore(&self, id: &str, beside: bool) -> Result<Restored, String> {
        let mut kept = self.read(id).filter(|k| !k.waiting).ok_or(GONE)?;
        let dir = self.dir.join(id);
        let roots = kept.roots.clone();
        // Where the folder of `item` really was. A link put on the way since must
        // not send the files somewhere else.
        let was_in = |item: &Item| {
            let root = roots.get(item.root)?;
            let below = item.path.parent()?.strip_prefix(root.path.parent()?).ok()?;
            Some(if below.as_os_str().is_empty() { root.under.clone() } else { root.under.join(below) })
        };
        let mut done = 0;
        let mut left = Vec::new();
        let mut names = Vec::new();
        #[cfg_attr(not(unix), allow(unused_mut, unused_variables))]
        let mut made: Vec<(PathBuf, u32)> = Vec::new();
        // Parents come before what is in them, as they were found.
        for item in std::mem::take(&mut kept.items) {
            let there = std::fs::symlink_metadata(&item.path).ok();
            // Only what git put there itself, and nobody has touched since.
            let by_git = item.work.as_ref().and_then(|w| w.left);
            let gits = by_git.is_some() && there.as_ref().and_then(Stamp::of) == by_git;
            if beside && there.is_some() && !gits && matches!(item.what, What::File(_)) {
                let copy = Item { path: free_name(&item.path), ..item.clone() };
                if was_in(&item).is_some_and(|parent| put_back(&dir, &copy, &parent)) {
                    done += 1;
                    names.extend(copy.path.file_name().map(|name| name.to_string_lossy().into_owned()));
                } else {
                    left.push(item);
                }
                continue;
            }
            let parent = if there.is_some() && !gits { None } else { was_in(&item) };
            match (&item.what, parent) {
                (What::Folder, Some(parent)) => {
                    if back_in(&item.path, &parent) && std::fs::create_dir(&item.path).is_ok() {
                        made.push((item.path.clone(), item.mode));
                    }
                }
                (What::Folder, None) => {}
                (_, Some(parent)) if gits && put_over(&dir, &item, &parent) => done += 1,
                (_, Some(parent)) if !gits && put_back(&dir, &item, &parent) => done += 1,
                _ => left.push(item),
            }
        }
        // Last, as a folder nobody may write to takes no files.
        #[cfg(unix)]
        for (folder, mode) in made.iter().rev().filter(|(_, mode)| *mode != 0) {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(folder, std::fs::Permissions::from_mode(*mode));
        }
        let restored = Restored { files: done, left: left.len(), beside: names };
        if left.is_empty() {
            self.discard(id);
        } else {
            // What stays is named by itself, not by the folder that is back.
            let under: Vec<PathBuf> = left.iter().map(|i| was_in(i).unwrap_or_default()).collect();
            kept.roots = left.iter().zip(under).map(|(i, under)| Root { path: i.path.clone(), under }).collect();
            left.iter_mut().enumerate().for_each(|(n, i)| i.root = n);
            kept.items = left;
            self.write(&kept)?;
        }
        Ok(restored)
    }
}

/// What a delete is made of.
#[derive(Default)]
struct Gathered {
    roots: Vec<Root>,
    items: Vec<Item>,
    trees: Vec<Place>,
    /// Some are there because git may delete them.
    guessed: bool,
}

/// All the command deletes, and all git would throw away with it.
fn gather(about: &About, limits: &Limits, late: &dyn Fn() -> bool, own: &Path) -> Result<Gathered, String> {
    let mut paths = about.deletes.paths.clone();
    let mut listed: HashSet<PathBuf> = paths.iter().cloned().collect();
    let mut trees: Vec<Tree> = Vec::new();
    let mut guessed = about.deletes.about;
    for (folder, what) in &about.deletes.discards {
        let Some(tree) = Tree::around(folder) else { continue };
        match what {
            Thrown::Changes if trees.contains(&tree) => {}
            Thrown::Changes => trees.push(tree),
            Thrown::Unknown { ignored } => {
                let skip = |path: &Path| path.is_dir() && risk::is_remade(path, &about.cwd);
                let unknown = tree.unknown(folder, *ignored, limits.files, &skip, late);
                let unknown = unknown.ok_or("too many files git doesn't know, or no index to read")?;
                guessed |= !unknown.is_empty();
                paths.extend(unknown.into_iter().filter(|path| listed.insert(path.clone())));
            }
        }
    }
    let items = everything(&paths, limits, late, own)?;
    let mut parents: HashMap<PathBuf, PathBuf> = HashMap::new();
    let mut root_of = |path: &Path| {
        let folder = path.parent().unwrap_or(path).to_path_buf();
        let under = parents.entry(folder).or_insert_with(|| real_parent(path)).clone();
        Root { path: path.to_path_buf(), under }
    };
    let roots = paths.iter().map(|path| root_of(path)).collect();
    let mut all = Gathered { roots, items, trees: Vec::new(), guessed };
    let at: HashMap<PathBuf, usize> =
        if trees.is_empty() { HashMap::new() } else { all.items.iter().map(|i| i.path.clone()).zip(0..).collect() };
    let (mut files, mut bytes) = (0, 0);
    for item in all.items.iter().filter(|i| matches!(i.what, What::File(_))) {
        files += 1;
        bytes += item.len;
    }
    for tree in trees {
        let changed = tree.changed(late).ok_or("no index to read, or it took too long")?;
        for found in changed {
            let Ok(meta) = std::fs::symlink_metadata(&found.path) else { continue };
            let Some(was) = Stamp::of(&meta) else { continue };
            let work = Work { was, sure: found.sure, tree: all.trees.len(), left: None };
            // Deleted first, and put back by git after: it's the changes that go.
            if let Some(at) = at.get(&found.path) {
                all.items[*at].work = Some(work);
                all.items[*at].root = all.roots.len();
                all.roots.push(root_of(&found.path));
                continue;
            }
            files += 1;
            bytes += meta.len();
            if files > limits.files || bytes > limits.bytes {
                return Err("too many changes".into());
            }
            let Some(mut item) = item_of(found.path, &meta, files) else { continue };
            item.root = all.roots.len();
            item.work = Some(work);
            all.roots.push(root_of(&item.path));
            all.items.push(item);
        }
        all.trees.push(Place { head: tree.head(), root: tree.root });
    }
    Ok(all)
}

/// Whether git threw away the changes in a file, kept as `second`: it is gone, or
/// not the one it was. Notes when git has all that is in the one there now.
fn thrown_away(path: &Path, work: &mut Work, tree: Option<&(bool, Option<Index>)>, second: &Path) -> bool {
    let now = match std::fs::symlink_metadata(path) {
        Ok(meta) => match Stamp::of(&meta) {
            Some(now) => Some(now),
            None => return false,
        },
        Err(_) if is_gone(path) => None,
        Err(_) => return false,
    };
    let (same_commit, index) = tree.map_or((false, None), |(same, index)| (*same, index.as_ref()));
    // On another commit now, a file that was as committed is another one as well.
    if now == Some(work.was) || !work.sure && !same_commit {
        return false;
    }
    // Written anew with what was in it: nothing is lost.
    if now.is_some_and(|now| now.len == work.was.len && now.len <= COPIED_FIRST) && same_text(path, second) {
        return false;
    }
    work.left = now.filter(|now| index.is_some_and(|index| index.has(path, now)));
    true
}

fn same_text(one: &Path, other: &Path) -> bool {
    matches!((std::fs::read(one), std::fs::read(other)), (Ok(one), Ok(other)) if one == other)
}

/// Whether nothing has this name any more. What can't be looked at may well be
/// there.
fn is_gone(path: &Path) -> bool {
    use std::io::ErrorKind::{NotADirectory, NotFound};
    std::fs::symlink_metadata(path).is_err_and(|e| matches!(e.kind(), NotFound | NotADirectory))
}

/// `app.ts` → `app (old copy).ts`: a name nothing has, beside the one that is taken.
fn free_name(path: &Path) -> PathBuf {
    let part = |part: Option<&std::ffi::OsStr>| part.map(|p| p.to_string_lossy().into_owned()).unwrap_or_default();
    let (stem, end) = (part(path.file_stem()), part(path.extension()));
    let end = if end.is_empty() { end } else { format!(".{end}") };
    let old = crate::i18n::pick("old copy", "eski kopya");
    let name = |n: u32| match n {
        1 => format!("{stem} ({old}){end}"),
        _ => format!("{stem} ({old} {n}){end}"),
    };
    // One more than anybody has: what is there in the end is never written over (`put_back`).
    let free = (1..100).map(|n| path.with_file_name(name(n))).find(|path| is_gone(path));
    free.unwrap_or_else(|| path.with_file_name(name(100)))
}

/// An id as the store gives them: never a path.
fn well_formed(id: &str) -> bool {
    !id.is_empty() && id.len() < 64 && id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
}

/// Makes the folder `path` goes in, when it is gone too; false when it is not the
/// folder it was, `parent`.
fn back_in(path: &Path, parent: &Path) -> bool {
    let Some(folder) = path.parent() else { return false };
    // Before anything is made: what is left of the way must lead where it did.
    let (mut there, mut led) = (folder, parent);
    while std::fs::symlink_metadata(there).is_err() {
        match (there.parent(), led.parent()) {
            (Some(up), Some(led_up)) => (there, led) = (up, led_up),
            _ => return false,
        }
    }
    let leads_to = |folder: &Path, real: &Path| std::fs::canonicalize(folder).is_ok_and(|now| now == real);
    leads_to(there, led) && std::fs::create_dir_all(folder).is_ok() && leads_to(folder, parent)
}

/// Gives a kept file its name back in the folder it was in; false when it can't
/// have it, or when that name leads elsewhere now.
fn put_back(dir: &Path, item: &Item, parent: &Path) -> bool {
    if !back_in(&item.path, parent) {
        return false;
    }
    match &item.what {
        What::Folder => true,
        What::File(n) => {
            let second = dir.join(n.to_string());
            // Neither writes over a file that came there in this very moment:
            // a name is only given where there is none.
            let named = std::fs::hard_link(&second, &item.path).is_ok() || copy_new(&second, &item.path).is_ok();
            if named {
                let_go(&second, Some(&item.path));
            }
            named
        }
        #[cfg(unix)]
        What::Link(to) => std::os::unix::fs::symlink(to, &item.path).is_ok(),
        // Windows tells a link to a folder from one to a file.
        #[cfg(windows)]
        What::Link(to) if item.path.with_file_name("").join(to).is_dir() => {
            std::os::windows::fs::symlink_dir(to, &item.path).is_ok()
        }
        #[cfg(windows)]
        What::Link(to) => std::os::windows::fs::symlink_file(to, &item.path).is_ok(),
    }
}

/// Puts a kept file in the place of the one git left there, in one step: there is
/// always one of the two.
fn put_over(dir: &Path, item: &Item, parent: &Path) -> bool {
    if !back_in(&item.path, parent) {
        return false;
    }
    match &item.what {
        What::Folder => false,
        What::File(n) => {
            let second = dir.join(n.to_string());
            if std::fs::rename(&second, &item.path).is_ok() {
                return true;
            }
            // On another drive: beside it first.
            let mut name = item.path.file_name().unwrap_or_default().to_os_string();
            name.push(format!(".nobi-{:x}", next()));
            let beside = item.path.with_file_name(name);
            let done = copy_new(&second, &beside).and_then(|()| std::fs::rename(&beside, &item.path)).is_ok();
            if done {
                let_go(&second, None);
            } else {
                let _ = std::fs::remove_file(&beside);
            }
            done
        }
        What::Link(_) => std::fs::remove_file(&item.path).is_ok() && put_back(dir, item, parent),
    }
}

/// Takes a kept file's second name away. Windows won't for a read-only file, and
/// that mark is the file's, whatever its name: it is put back on the first one.
fn let_go(second: &Path, first: Option<&Path>) {
    if std::fs::remove_file(second).is_ok() {
        return;
    }
    #[cfg(windows)]
    if let Ok(meta) = std::fs::metadata(second) {
        let (marked, mut plain) = (meta.permissions(), meta.permissions());
        #[allow(clippy::permissions_set_readonly_false)]
        plain.set_readonly(false);
        let _ = std::fs::set_permissions(second, plain);
        let _ = std::fs::remove_file(second);
        if let Some(first) = first.filter(|p| p.exists()) {
            let _ = std::fs::set_permissions(first, marked);
        }
    }
    #[cfg(not(windows))]
    let _ = first;
}

/// `from` as a new file at `to`, with its permissions and its time; an error when
/// there is one.
fn copy_new(from: &Path, to: &Path) -> std::io::Result<()> {
    let mut source = std::fs::File::open(from)?;
    let mut target = std::fs::OpenOptions::new().write(true).create_new(true).open(to)?;
    let copied = std::io::copy(&mut source, &mut target).and_then(|_| {
        let meta = source.metadata()?;
        if let Ok(at) = meta.modified() {
            let _ = target.set_modified(at);
        }
        target.set_permissions(meta.permissions())
    });
    if copied.is_err() {
        let _ = std::fs::remove_file(to);
    }
    copied
}

/// The folder `path` is in, with every link on the way followed.
fn real_parent(path: &Path) -> PathBuf {
    path.parent().and_then(|p| std::fs::canonicalize(p).ok()).unwrap_or_default()
}

/// The paths and all that lies below them, parents first. Links are kept as
/// links and not followed; what a build makes again is passed over.
///
/// `own` is the store's folder: a delete of a folder above it would keep the store in itself.
fn everything(paths: &[PathBuf], limits: &Limits, late: &dyn Fn() -> bool, own: &Path) -> Result<Vec<Item>, String> {
    let mut items = Vec::new();
    let (mut files, mut bytes) = (0usize, 0u64);
    let mut todo: Vec<(usize, PathBuf)> = paths.iter().cloned().enumerate().rev().collect();
    while let Some((root, path)) = todo.pop() {
        if late() {
            return Err("it took too long".into());
        }
        if path == own {
            continue;
        }
        let Ok(meta) = std::fs::symlink_metadata(&path) else { continue };
        if meta.is_file() {
            files += 1;
            bytes += meta.len();
        } else if meta.is_dir() {
            let mut inside: Vec<PathBuf> = std::fs::read_dir(&path)
                .into_iter()
                .flatten()
                .flatten()
                .filter(|e| !LEFT_OUT.iter().any(|name| e.file_name() == *name))
                .map(|e| e.path())
                .collect();
            inside.sort_unstable_by(|a, b| b.cmp(a));
            todo.extend(inside.into_iter().map(|path| (root, path)));
        }
        if files > limits.files || items.len() > limits.files * 2 || todo.len() > limits.files * 2 {
            return Err("too many files".into());
        }
        if bytes > limits.bytes {
            return Err("too large".into());
        }
        if let Some(mut item) = item_of(path, &meta, files) {
            item.root = root;
            items.push(item);
        }
    }
    Ok(items)
}

/// One thing on the disk as an item, a file under the number `n`. A socket or a
/// device is nothing to bring back.
fn item_of(path: PathBuf, meta: &std::fs::Metadata, n: usize) -> Option<Item> {
    #[cfg(unix)]
    let mode = std::os::unix::fs::PermissionsExt::mode(&meta.permissions()) & 0o7777;
    #[cfg(not(unix))]
    let mode = 0;
    let what = if meta.file_type().is_symlink() {
        What::Link(std::fs::read_link(&path).ok()?)
    } else if meta.is_dir() {
        What::Folder
    } else if meta.is_file() && !only_in_the_cloud(meta) {
        What::File(u32::try_from(n).ok()?)
    } else {
        return None;
    };
    let len = if matches!(what, What::File(_)) { meta.len() } else { 0 };
    Some(Item { path, root: 0, what, len, mode, work: None })
}

/// Windows: a file OneDrive or the like has yet to fetch. Reading it would
/// download it, and it can have no second name.
fn only_in_the_cloud(meta: &std::fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        const OFFLINE: u32 = 0x1000;
        const RECALL_ON_OPEN: u32 = 0x4_0000;
        const RECALL_ON_DATA_ACCESS: u32 = 0x40_0000;
        let marks = std::os::windows::fs::MetadataExt::file_attributes(meta);
        marks & (OFFLINE | RECALL_ON_OPEN | RECALL_ON_DATA_ACCESS) != 0
    }
    #[cfg(not(windows))]
    {
        let _ = meta;
        false
    }
}

fn next() -> u32 {
    static NEXT: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(1);
    NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::worktree::testing::Repo;

    fn files(files: usize) -> Option<Way> {
        Some(Way::Back { files, changes: 0, about: false, more: false })
    }

    /// A store and a project on this disk, gone with the test.
    struct Place {
        root: PathBuf,
        store: Store,
    }

    impl Place {
        fn new(name: &str) -> Self {
            let root = std::env::temp_dir().join(format!("nobi-undo-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&root);
            std::fs::create_dir_all(root.join("project")).unwrap();
            let root = std::fs::canonicalize(root).unwrap();
            Self { store: Store { dir: root.join("store") }, root }
        }

        fn at(&self, path: &str) -> PathBuf {
            path.split('/').fold(self.root.join("project"), |p, part| p.join(part))
        }

        fn write(&self, path: &str, text: &str) {
            let file = self.at(path);
            std::fs::create_dir_all(file.parent().unwrap()).unwrap();
            std::fs::write(file, text).unwrap();
        }

        fn text(&self, path: &str) -> Option<String> {
            std::fs::read_to_string(self.at(path)).ok()
        }

        fn about(&self, paths: &[&str], spoils: bool) -> About {
            About {
                call: "c".into(),
                session: "s".into(),
                cwd: self.root.join("project").to_string_lossy().into_owned(),
                command: "rm it".into(),
                deletes: risk::Deletes {
                    paths: paths.iter().map(|p| self.at(p)).collect(),
                    spoils,
                    ..risk::Deletes::default()
                },
                background: false,
            }
        }

        fn keep(&self, paths: &[&str]) -> String {
            self.store.keep(&self.about(paths, false), Limits::REAL).unwrap().unwrap().0
        }

        fn kept_files(&self, id: &str) -> usize {
            std::fs::read_dir(self.store.dir.join(id)).map_or(0, |d| d.count().saturating_sub(1))
        }
    }

    impl Drop for Place {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.root);
        }
    }

    #[test]
    fn a_deleted_folder_comes_back_as_it_was() {
        let p = Place::new("back");
        p.write("src/old/a.ts", "a");
        p.write("src/old/deep/b.ts", "b");
        p.write("src/kept.ts", "k");
        std::fs::create_dir_all(p.at("src/old/empty")).unwrap();
        let id = p.keep(&["src/old"]);
        std::fs::remove_dir_all(p.at("src/old")).unwrap();
        let gone = p.store.settle(&id).expect("it is gone");
        assert_eq!((gone.files, gone.names.as_slice()), (2, ["src/old".to_string()].as_slice()));
        assert_eq!(p.store.restore(&id, false), Ok(Restored { files: 2, left: 0, beside: vec![] }));
        assert_eq!((p.text("src/old/a.ts").as_deref(), p.text("src/old/deep/b.ts").as_deref()), (Some("a"), Some("b")));
        assert!(p.at("src/old/empty").is_dir());
        // Taken back, it is no longer kept.
        assert!(p.store.all().is_empty());
        assert_eq!(p.store.restore(&id, false), Err(GONE.into()));
    }

    #[test]
    fn what_nobody_deleted_is_let_go_and_stays_as_it_is() {
        let p = Place::new("still");
        p.write("a.txt", "one");
        p.write("b.txt", "two");
        let id = p.keep(&["a.txt", "b.txt"]);
        assert_eq!(p.kept_files(&id), 2);
        // The user said no: both are there.
        assert_eq!(p.store.settle(&id), None);
        assert!(p.store.all().is_empty() && !p.store.dir.join(&id).exists());
        assert_eq!((p.text("a.txt").as_deref(), p.text("b.txt").as_deref()), (Some("one"), Some("two")));
        // Only one went: only that one is kept.
        let id = p.keep(&["a.txt", "b.txt"]);
        std::fs::remove_file(p.at("a.txt")).unwrap();
        let gone = p.store.settle(&id).unwrap();
        assert_eq!((gone.files, gone.names.as_slice()), (1, ["a.txt".to_string()].as_slice()));
        assert_eq!(p.kept_files(&id), 1);
        // The other is written to as ever, and its second name is not in the way.
        p.write("b.txt", "three");
        assert_eq!(p.store.restore(&id, false), Ok(Restored { files: 1, left: 0, beside: vec![] }));
        assert_eq!((p.text("a.txt").as_deref(), p.text("b.txt").as_deref()), (Some("one"), Some("three")));
    }

    #[test]
    fn nothing_that_came_there_since_is_written_over() {
        let p = Place::new("since");
        p.write("in/a.txt", "old");
        p.write("in/b.txt", "old");
        let id = p.keep(&["in"]);
        std::fs::remove_dir_all(p.at("in")).unwrap();
        p.store.settle(&id).unwrap();
        p.write("in/a.txt", "new");
        assert_eq!(p.store.restore(&id, false), Ok(Restored { files: 1, left: 1, beside: vec![] }));
        assert_eq!((p.text("in/a.txt").as_deref(), p.text("in/b.txt").as_deref()), (Some("new"), Some("old")));
        // Still kept, for when the new one is out of the way.
        let still = p.store.all();
        assert_eq!(
            still.iter().map(shown).map(|d| (d.files, d.names)).collect::<Vec<_>>(),
            [(1, vec!["in/a.txt".into()])]
        );
        std::fs::remove_file(p.at("in/a.txt")).unwrap();
        assert_eq!(p.store.restore(&id, false), Ok(Restored { files: 1, left: 0, beside: vec![] }));
        assert_eq!(p.text("in/a.txt").as_deref(), Some("old"));
    }

    #[test]
    fn beside_what_came_there_since_there_is_room_for_a_copy() {
        let p = Place::new("beside");
        p.write("src/app.ts", "old");
        p.write("src/gone.ts", "gone");
        p.write("src/app (old copy).ts", "somebody's own");
        let id = p.keep(&["src/app.ts", "src/gone.ts"]);
        for name in ["src/app.ts", "src/gone.ts"] {
            std::fs::remove_file(p.at(name)).unwrap();
        }
        p.store.settle(&id).unwrap();
        p.write("src/app.ts", "new");
        assert_eq!(p.store.restore(&id, false), Ok(Restored { files: 1, left: 1, beside: vec![] }));
        let name = "app (old copy 2).ts".to_string();
        assert_eq!(p.store.restore(&id, true), Ok(Restored { files: 1, left: 0, beside: vec![name] }));
        assert_eq!(p.text("src/app.ts").as_deref(), Some("new"), "never over what is there");
        assert_eq!(p.text("src/app (old copy 2).ts").as_deref(), Some("old"));
        assert_eq!(p.text("src/app (old copy).ts").as_deref(), Some("somebody's own"));
        assert!(p.store.all().is_empty());
        assert_eq!(free_name(Path::new("/w/Makefile")), Path::new("/w/Makefile (old copy)"));
        assert_eq!(free_name(Path::new("/w/.env")), Path::new("/w/.env (old copy)"));
    }

    #[test]
    fn files_emptied_before_they_go_are_copied_first() {
        let p = Place::new("spoils");
        p.write("a.txt", "worth it");
        let (id, way) = p.store.keep(&p.about(&["a.txt"], true), Limits::REAL).unwrap().unwrap();
        assert_eq!(way, files(1));
        // `truncate -s 0 a.txt && rm a.txt`: the file itself is written to.
        std::fs::OpenOptions::new().write(true).open(p.at("a.txt")).unwrap().set_len(0).unwrap();
        std::fs::remove_file(p.at("a.txt")).unwrap();
        p.store.settle(&id).unwrap();
        p.store.restore(&id, false).unwrap();
        assert_eq!(p.text("a.txt").as_deref(), Some("worth it"));
    }

    #[test]
    fn too_much_is_not_kept_and_leaves_nothing_behind() {
        let p = Place::new("much");
        for n in 0..12 {
            p.write(&format!("many/{n}.txt"), "0123456789");
        }
        let limits = |files, bytes, copied| Limits { files, bytes, copied, time: Duration::from_secs(10) };
        let keep = |spoils, l| p.store.keep(&p.about(&["many"], spoils), l);
        assert!(keep(false, limits(5, 1000, 1000)).is_err());
        assert!(keep(false, limits(50, 100, 1000)).is_err());
        assert!(keep(true, limits(50, 1000, 100)).is_err(), "copies cost room");
        assert!(keep(false, limits(50, 1000, 0)).is_ok(), "second names don't");
        let late = Limits { time: Duration::ZERO, ..limits(50, 1000, 1000) };
        assert!(keep(false, late).is_err());
        assert_eq!(p.store.all().len(), 1);
        assert_eq!(std::fs::read_dir(&p.store.dir).unwrap().count(), 1);
        // Nothing there, or nothing in it: not worth a word.
        std::fs::create_dir_all(p.at("hollow/deep")).unwrap();
        assert_eq!(p.store.keep(&p.about(&["nowhere", "hollow"], false), Limits::REAL), Ok(None));
        assert_eq!(p.text("many/3.txt").as_deref(), Some("0123456789"));
    }

    #[test]
    fn what_a_build_makes_again_is_passed_over_inside_a_folder() {
        let p = Place::new("inside");
        p.write("app/index.ts", "x");
        p.write("app/node_modules/dep/index.js", "y");
        let id = p.keep(&["app"]);
        std::fs::remove_dir_all(p.at("app")).unwrap();
        assert_eq!(p.store.settle(&id).unwrap().files, 1);
        p.store.restore(&id, false).unwrap();
        assert!(p.at("app/index.ts").is_file() && !p.at("app/node_modules").exists());
    }

    #[test]
    fn the_store_keeps_to_its_room_and_never_keeps_itself() {
        let p = Place::new("room");
        let mut kept = Vec::new();
        for (n, name) in ["a", "b", "c"].iter().enumerate() {
            p.write(name, &"x".repeat(400));
            let id = p.keep(&[name]);
            std::fs::remove_file(p.at(name)).unwrap();
            p.store.settle(&id).unwrap();
            // One after the other, whatever the clock says.
            let mut list = p.store.read(&id).unwrap();
            list.at += n as u64 * 1000;
            p.store.write(&list).unwrap();
            kept.push(id);
        }
        p.store.keep_within(1000, 0);
        let left: Vec<bool> = kept.iter().map(|id| p.store.read(id).is_some()).collect();
        assert_eq!(left, [false, true, true], "the oldest makes room");
        // A delete of everything, the store's folder in it: that is left out.
        let all = everything(std::slice::from_ref(&p.root), &Limits::REAL, &|| false, &p.store.dir).unwrap();
        assert!(!all.is_empty() && all.iter().all(|item| !item.path.starts_with(&p.store.dir)));
    }

    #[test]
    fn a_delete_is_let_go_after_its_days() {
        let p = Place::new("days");
        let delete = |name: &str| {
            p.write(name, name);
            let id = p.keep(&[name]);
            std::fs::remove_file(p.at(name)).unwrap();
            p.store.settle(&id).unwrap();
            id
        };
        let (old, new) = (delete("old"), delete("new"));
        let mut kept = p.store.read(&old).unwrap();
        kept.at -= 8 * 24 * 3_600_000;
        p.store.write(&kept).unwrap();
        // One left open by a run that crashed: nothing was deleted.
        p.write("open", "open");
        let open = p.keep(&["open"]);
        // And one that is waiting right now.
        p.write("now", "now");
        let waits = p.keep(&["now"]);
        p.store.tidy(0, now_ms(), std::slice::from_ref(&waits));
        assert!(p.store.read(&old).is_some(), "switched off, what is kept stays out its time");
        p.store.tidy(7, now_ms(), std::slice::from_ref(&waits));
        assert!(p.store.read(&old).is_none() && p.store.read(&new).is_some());
        assert!(p.store.read(&open).is_none() && p.store.read(&waits).is_some());
        assert_eq!(p.text("open").as_deref(), Some("open"));
    }

    #[test]
    fn a_command_is_kept_as_it_is_when_it_is_allowed() {
        let p = Place::new("twice");
        let undo = Undo::at(p.store.dir.clone());
        p.write("a.txt", "early");
        // Before the call, and on the request that comes of it: without its id.
        let call = About { call: "call-1".into(), ..p.about(&["a.txt"], false) };
        assert_eq!(undo.keep(&call, Limits::REAL), files(1));
        let asked = About { call: String::new(), ..call.clone() };
        // While the card was up, an editor replaced the file.
        std::fs::remove_file(p.at("a.txt")).unwrap();
        p.write("a.txt", "late");
        assert_eq!(undo.keep(&asked, Limits::REAL), files(1));
        assert_eq!((undo.open().len(), undo.store().all().len()), (1, 1));
        std::fs::remove_file(p.at("a.txt")).unwrap();
        // Another session's result, and another call's: neither is this one's.
        assert!(undo.settle(|o| is_over(o, "other", "call-1", "rm it")).is_empty());
        assert!(undo.settle(|o| is_over(o, "s", "call-2", "rm it")).is_empty());
        let gone = undo.settle(|o| is_over(o, "s", "call-1", "rm it"));
        assert_eq!(gone.len(), 1);
        assert!(undo.open().is_empty());
        undo.store().restore(&gone[0].id, false).unwrap();
        assert_eq!(p.text("a.txt").as_deref(), Some("late"));
        assert!(undo.list().is_empty());
    }

    #[test]
    fn what_runs_on_in_the_background_is_settled_with_the_turn() {
        let p = Place::new("background");
        let undo = Undo::at(p.store.dir.clone());
        p.write("a.txt", "a");
        let call = About { call: "call-1".into(), background: true, ..p.about(&["a.txt"], false) };
        undo.keep(&call, Limits::REAL);
        // Its result comes at once, and the file goes after it.
        assert!(undo.settle(|o| is_over(o, "s", "call-1", "rm it")).is_empty());
        assert_eq!(undo.open().len(), 1);
        std::fs::remove_file(p.at("a.txt")).unwrap();
        // Nobody can let it go while it waits.
        undo.forget(None);
        assert_eq!(undo.store().all().len(), 1);
        assert_eq!(undo.settle(|o| o.session == "s").len(), 1);
        assert_eq!(undo.list().len(), 1);
        undo.forget(Some("no-such"));
        assert_eq!(undo.list().len(), 1);
        undo.forget(None);
        assert!(undo.list().is_empty());
    }

    #[test]
    fn an_id_is_no_path() {
        let p = Place::new("id");
        p.write("a.txt", "a");
        for odd in [
            "",
            ".",
            "..",
            "../project",
            "x/y",
            "a.txt",
            "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        ] {
            assert!(p.store.read(odd).is_none(), "{odd}");
            assert_eq!(p.store.restore(odd, false), Err(GONE.into()));
            p.store.discard(odd);
        }
        assert_eq!(p.text("a.txt").as_deref(), Some("a"));
    }

    /// A repository with three committed files, and work on top that git has not.
    struct Work {
        repo: Repo,
        undo: Undo,
    }

    impl Work {
        fn new(name: &str) -> Option<Self> {
            let repo = Repo::new(&format!("undo-{name}"))?;
            repo.write(".gitignore", "ignored\n", 100);
            for path in ["src/a.ts", "src/b.ts", "src/same.ts"] {
                repo.write(path, "committed", 100);
            }
            repo.commit();
            repo.write("src/a.ts", "my work on a", 10);
            repo.write("src/b.ts", "my staged work", 10);
            repo.write("src/new.ts", "a new file, staged", 10);
            repo.git(&["add", "src/b.ts", "src/new.ts"]).unwrap();
            let undo = Undo::at(repo.0.join(".git").join("store"));
            Some(Self { repo, undo })
        }

        fn about(&self, what: Thrown) -> About {
            About {
                call: "c".into(),
                session: "s".into(),
                cwd: self.repo.0.to_string_lossy().into_owned(),
                command: "git it".into(),
                deletes: risk::Deletes { discards: vec![(self.repo.0.clone(), what)], ..risk::Deletes::default() },
                background: false,
            }
        }

        /// Every file as the last commit has it, the way git writes one: a new file
        /// by the old name. Then the index is brought up to it.
        fn as_committed(&self) {
            for path in ["src/a.ts", "src/b.ts"] {
                std::fs::remove_file(self.repo.at(path)).unwrap();
                self.repo.write(path, "committed", 0);
            }
            std::fs::remove_file(self.repo.at("src/new.ts")).unwrap();
            self.repo.git(&["add", "-A", "src"]).unwrap();
        }

        fn settle(&self) -> Vec<Deleted> {
            self.undo.settle(|_| true)
        }
    }

    #[test]
    fn changes_git_threw_away_come_back() {
        let Some(w) = Work::new("changes") else { return };
        let way = w.undo.keep(&w.about(Thrown::Changes), Limits::REAL);
        // What was staged a while ago is kept without a promise on the card.
        assert!(matches!(way, Some(Way::Back { files: 0, changes: 1.., about: false, more: false })), "{way:?}");
        w.as_committed();
        let thrown = w.settle();
        assert_eq!((thrown.len(), thrown[0].files, thrown[0].changes), (1, 3, 3), "{thrown:?}");
        let mut names = thrown[0].names.clone();
        names.sort();
        assert_eq!(names, ["src/a.ts", "src/b.ts", "src/new.ts"], "and not the one that was as committed");
        assert_eq!(w.undo.store().restore(&thrown[0].id, false), Ok(Restored { files: 3, left: 0, beside: vec![] }));
        assert_eq!(w.repo.text("src/a.ts").as_deref(), Some("my work on a"));
        assert_eq!(w.repo.text("src/b.ts").as_deref(), Some("my staged work"));
        assert_eq!(w.repo.text("src/new.ts").as_deref(), Some("a new file, staged"));
        assert_eq!(w.repo.text("src/same.ts").as_deref(), Some("committed"));
        // git sees them as changes again.
        let status = w.repo.git(&["status", "--porcelain", "src"]).unwrap();
        assert_eq!(status.lines().count(), 3, "{status}");
        assert!(w.undo.list().is_empty());
    }

    #[test]
    fn work_done_after_git_threw_some_away_is_not_written_over() {
        let Some(w) = Work::new("after") else { return };
        w.undo.keep(&w.about(Thrown::Changes), Limits::REAL);
        w.as_committed();
        let id = w.settle()[0].id.clone();
        w.repo.write("src/a.ts", "newer", -5);
        assert_eq!(w.undo.store().restore(&id, false), Ok(Restored { files: 2, left: 1, beside: vec![] }));
        assert_eq!(w.repo.text("src/a.ts").as_deref(), Some("newer"));
        assert_eq!(w.repo.text("src/b.ts").as_deref(), Some("my staged work"));
        // The old one stays, under its own name, for when the newer is out of the way.
        assert_eq!(w.undo.list()[0].names, ["src/a.ts"]);
        std::fs::remove_file(w.repo.at("src/a.ts")).unwrap();
        assert_eq!(w.undo.store().restore(&id, false), Ok(Restored { files: 1, left: 0, beside: vec![] }));
        assert_eq!(w.repo.text("src/a.ts").as_deref(), Some("my work on a"));
    }

    #[test]
    fn a_file_written_into_is_kept_as_it_was() {
        let Some(w) = Work::new("into") else { return };
        w.undo.keep(&w.about(Thrown::Changes), Limits::REAL);
        // Not how git does it; a second name would lose the work here.
        w.repo.write("src/a.ts", "committed", 0);
        w.repo.git(&["add", "src/a.ts"]).unwrap();
        let thrown = w.settle();
        assert_eq!(thrown[0].names, ["src/a.ts"]);
        w.undo.store().restore(&thrown[0].id, false).unwrap();
        assert_eq!(w.repo.text("src/a.ts").as_deref(), Some("my work on a"));
    }

    #[test]
    fn a_no_leaves_the_work_as_it_is() {
        let Some(w) = Work::new("no") else { return };
        w.undo.keep(&w.about(Thrown::Changes), Limits::REAL);
        assert_eq!(w.settle(), []);
        assert!(w.undo.store().all().is_empty());
        assert_eq!(w.repo.text("src/a.ts").as_deref(), Some("my work on a"));
        assert_eq!(w.repo.text("src/b.ts").as_deref(), Some("my staged work"));
        // Nothing to lose: nothing is said, and nothing kept.
        w.repo.commit();
        for path in ["src/a.ts", "src/b.ts", "src/new.ts"] {
            let text = w.repo.text(path).unwrap();
            w.repo.write(path, &text, 60);
        }
        w.repo.git(&["add", "-A"]).unwrap();
        w.repo.git(&["commit", "-q", "--allow-empty", "-m", "again"]).unwrap();
        assert_eq!(w.undo.keep(&w.about(Thrown::Changes), Limits::REAL), None);
    }

    #[test]
    fn on_another_commit_only_what_was_surely_changed_counts() {
        let Some(w) = Work::new("moved") else { return };
        w.repo.write("src/same.ts", "of another commit", 100);
        w.undo.keep(&w.about(Thrown::Changes), Limits::REAL);
        // git went to a commit of its own: every file in a folder where something was
        // staged may be another one now without having had a change.
        w.as_committed();
        w.repo.git(&["commit", "-q", "--allow-empty", "-m", "another"]).unwrap();
        let names = w.settle().remove(0).names;
        assert!(names.contains(&"src/a.ts".to_string()) && !names.contains(&".gitignore".to_string()), "{names:?}");
    }

    #[test]
    fn files_git_does_not_know_come_back_too() {
        let Some(w) = Work::new("clean") else { return };
        w.repo.write("notes.md", "mine", 10);
        w.repo.write("drafts/one.md", "1", 10);
        w.repo.write("drafts/deep/two.md", "2", 10);
        w.repo.write("ignored", "secret", 10);
        w.repo.write("node_modules/x/index.js", "x", 10);
        let about = w.about(Thrown::Unknown { ignored: false });
        assert_eq!(
            w.undo.keep(&about, Limits::REAL),
            Some(Way::Back { files: 3, changes: 0, about: true, more: false })
        );
        std::fs::remove_file(w.repo.at("notes.md")).unwrap();
        std::fs::remove_dir_all(w.repo.at("drafts")).unwrap();
        let gone = w.settle();
        let mut names = gone[0].names.clone();
        names.sort();
        assert_eq!((names, gone[0].files, gone[0].changes), (vec!["drafts".into(), "notes.md".into()], 3, 0));
        w.undo.store().restore(&gone[0].id, false).unwrap();
        assert_eq!(w.repo.text("drafts/deep/two.md").as_deref(), Some("2"));
        // With `-x` what git ignores goes as well, and is kept.
        let about = w.about(Thrown::Unknown { ignored: true });
        assert_eq!(
            w.undo.keep(&about, Limits::REAL),
            Some(Way::Back { files: 4, changes: 0, about: true, more: false })
        );
        w.settle();
        assert_eq!(w.repo.text("ignored").as_deref(), Some("secret"));
    }

    #[test]
    fn a_folder_deleted_and_checked_out_again_loses_its_changes_all_the_same() {
        let Some(w) = Work::new("again") else { return };
        // `rm -rf src && git checkout -- src`
        let mut about = w.about(Thrown::Changes);
        about.deletes.paths = vec![w.repo.at("src")];
        w.undo.keep(&about, Limits::REAL);
        std::fs::remove_dir_all(w.repo.at("src")).unwrap();
        for (path, text) in [("a.ts", "committed"), ("b.ts", "my staged work"), ("same.ts", "committed")] {
            w.repo.write(&format!("src/{path}"), text, 0);
        }
        w.repo.write("src/new.ts", "a new file, staged", 0);
        w.repo.git(&["add", "src/a.ts"]).unwrap();
        w.repo.git(&["status", "--porcelain"]).unwrap();
        let thrown = w.settle();
        assert_eq!(thrown[0].names, ["src/a.ts"], "the others hold what they held");
        w.undo.store().restore(&thrown[0].id, false).unwrap();
        assert_eq!(w.repo.text("src/a.ts").as_deref(), Some("my work on a"));
    }

    #[cfg(unix)]
    #[test]
    fn links_modes_and_folders_that_lead_elsewhere() {
        use std::os::unix::fs::{symlink, PermissionsExt};
        let p = Place::new("links");
        p.write("tools/run.sh", "#!/bin/sh");
        std::fs::set_permissions(p.at("tools/run.sh"), std::fs::Permissions::from_mode(0o750)).unwrap();
        p.write("elsewhere/secret.txt", "mine");
        symlink(p.at("elsewhere"), p.at("tools/link")).unwrap();
        let id = p.keep(&["tools"]);
        std::fs::remove_dir_all(p.at("tools")).unwrap();
        // The link is one thing; what it pointed to was neither deleted nor kept.
        assert_eq!(p.store.settle(&id).unwrap().files, 2);
        p.store.restore(&id, false).unwrap();
        assert_eq!(std::fs::read_link(p.at("tools/link")).unwrap(), p.at("elsewhere"));
        assert_eq!(std::fs::metadata(p.at("tools/run.sh")).unwrap().permissions().mode() & 0o777, 0o750);
        assert_eq!(p.text("elsewhere/secret.txt").as_deref(), Some("mine"));
        // A folder deleted, and a link to another put in its place: nothing of it
        // is written there.
        p.write("conf/authorized_keys", "evil");
        p.write("conf/deep/er/x", "evil");
        let id = p.keep(&["conf"]);
        std::fs::remove_dir_all(p.at("conf")).unwrap();
        p.store.settle(&id).unwrap();
        symlink(p.at("elsewhere"), p.at("conf")).unwrap();
        assert_eq!(p.store.restore(&id, false), Ok(Restored { files: 0, left: 2, beside: vec![] }));
        assert!(!p.at("elsewhere/authorized_keys").exists() && !p.at("elsewhere/deep").exists());
        // The link gone again, both are where they were.
        std::fs::remove_file(p.at("conf")).unwrap();
        assert_eq!(p.store.restore(&id, false), Ok(Restored { files: 2, left: 0, beside: vec![] }));
        assert_eq!(p.text("conf/deep/er/x").as_deref(), Some("evil"));
        let id = p.keep(&["conf"]);
        // The store is the user's alone.
        let mode = |path: &Path| std::fs::metadata(path).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode(&p.store.dir), 0o700);
        assert_eq!(mode(&p.store.dir.join(&id).join(MANIFEST)), 0o600);
    }
}
