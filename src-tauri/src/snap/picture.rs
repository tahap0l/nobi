//! A work tree held against its last commit at one moment: what a commit of it could have (`finish/commit.rs`).
//!
//! It is taken as the end of a turn is, into an index and objects of Nobi's own. A commit is made of what is in the
//! picture, and never of what lies in the folder by the time somebody has pressed.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::UNIX_EPOCH;

use super::*;
use crate::worktrees::head_of;

/// Lines are looked through for keys up to so many; more is no source code anybody has written.
const MOST_LINES: u64 = 1_000_000;

pub struct Picture {
    pub root: PathBuf,
    /// The commit it is held against, "" before the first one.
    pub head: String,
    /// Stands for that commit and for all that lies there.
    pub id: String,
    /// All that is another than in the commit, by name, without the diffs.
    pub files: Vec<File>,
    /// Files nobody could read: they aren't among those.
    pub missed: usize,
    /// What the session has changed here, in all of its turns.
    pub mine: BTreeSet<String>,
    /// Of files that had changes as its first turn began, those that are in no commit since.
    pub before: BTreeSet<String>,
    /// What git has of each: its mode and its object, None where it is gone. One that isn't in here it has nothing of.
    entries: BTreeMap<String, Entry>,
    /// Those known by their size and time only: large ones, and those that go through a filter.
    large: HashMap<String, (u64, u64)>,
    place: Arc<Place>,
    /// The commit's tree, and that of the picture.
    trees: (String, String),
}

/// One of git's own lines: ":100644 100644 <before> <after> M".
fn now_of(line: &str) -> Option<Entry> {
    let mut parts = line.trim_start_matches(':').split(' ');
    let (_, mode, _, object, kind) = (parts.next()?, parts.next()?, parts.next()?, parts.next()?, parts.next()?);
    Some((kind != "D").then(|| (mode.to_string(), object.to_string())))
}

/// The tree of a commit, or the one with nothing in it where there is none.
fn tree_of(git: &Git, commit: &str) -> Result<String, Trouble> {
    if commit.is_empty() {
        let made = git.fed(&["mktree"], Vec::new())?;
        return Ok(String::from_utf8_lossy(&made).trim().to_string());
    }
    git.say(&["rev-parse", "--verify", "--quiet", &format!("{commit}^{{tree}}")])
}

impl Turns {
    pub(super) fn picture_of_all(&self, session: &str, cwd: &Path, store: &Path) -> Result<Picture, Why> {
        let tree = Tree::around(cwd).ok_or(Why::NoRepository)?;
        let place = Arc::new(Place::of(&tree, store));
        {
            let mut pictures = held(&self.pictures);
            pictures.retain(|one| one.strong_count() > 0);
            pictures.push(Arc::downgrade(&place));
        }
        let kept = self.place(&place.root);
        let mut kept = held(&kept);
        let git = Self::open(&place, &mut kept)?;
        let snap = Self::take(&place, &git, &mut kept)?;
        let head = head_of(&git)?;
        let base = tree_of(&git, &head)?;
        let from = Snap { tree: base, large: Vec::new(), missed: Vec::new() };
        let (files, raw) = all_between(&place, &git, &from, &snap, &kept.unseen)?;
        let large: HashMap<String, (u64, u64)> =
            snap.large.iter().map(|(name, len, at)| (name.clone(), (*len, *at))).collect();
        let entries = raw.as_chunks::<2>().0.iter().filter_map(|[line, name]| Some((name.clone(), now_of(line)?)));
        let entries = entries.filter(|(name, _)| !large.contains_key(name)).collect();
        let (mine, first) = {
            let turns = held(&self.turns);
            let turn = turns.get(session).filter(|turn| turn.place.root == place.root);
            (turn.map(Turn::of_the_session).unwrap_or_default(), turn.and_then(|turn| turn.first.clone()))
        };
        let names = |from: &str, to: &str| -> Option<BTreeSet<String>> {
            Some(git.list(&compare(&["-z", "--name-only"], (from, to))).ok()?.into_iter().collect())
        };
        // What was another then, and is in no commit that came since. Nobody knows where that tree is gone by now.
        let before = first.and_then(|(was, then)| {
            let was = tree_of(&git, &was).ok()?;
            Some(&names(&was, &then)? - &names(&was, &from.tree)?)
        });
        Ok(Picture {
            id: print_of(&format!("{head}\n{}", snap.print())),
            root: place.root.clone(),
            head,
            files,
            missed: snap.missed.len(),
            mine,
            before: before.unwrap_or_default(),
            entries,
            large,
            trees: (from.tree, snap.tree),
            place,
        })
    }
}

impl Picture {
    /// Takes one of the work tree that `cwd` is in, for a session. Says in a word why not (`Turned::why`).
    pub fn take(session: &str, cwd: &Path) -> Result<Self, &'static str> {
        TURNS.picture_of_all(session, cwd, &store()).map_err(word)
    }

    #[cfg(test)]
    pub fn take_in(session: &str, cwd: &Path, store: &Path) -> Result<Self, &'static str> {
        TURNS.picture_of_all(session, cwd, store).map_err(word)
    }

    /// Nobi's own git for it, while nobody else has the place.
    fn with_git<T>(&self, ask: impl FnOnce(&Git) -> Result<T, Trouble>) -> Result<T, Trouble> {
        let kept = TURNS.place(&self.root);
        let _kept = held(&kept);
        ask(&self.place.git(PATIENCE)?)
    }

    fn trees(&self) -> (&str, &str) {
        (&self.trees.0, &self.trees.1)
    }

    /// Puts the diffs to these files of it.
    pub fn with_diffs(&self, files: &mut [File]) {
        let told = self.with_git(|git| Ok(with_diffs(git, self.trees(), files)));
        if !matches!(told, Ok(Ok(()))) {
            files.iter_mut().filter(|one| !one.binary).for_each(|one| one.cut = true);
        }
    }

    /// The names of those with a new line of which `is` says yes. None: there are too many lines to look through.
    pub fn with_a_line(&self, is: &dyn Fn(&str) -> bool) -> Option<BTreeSet<String>> {
        let lines: u64 = self.files.iter().map(|file| u64::from(file.added)).sum();
        if lines > MOST_LINES {
            return None;
        }
        // One part for each of the names, in their order: git puts the names themselves in quotes now and then.
        let ask = compare(&["-p", "-U0", "--no-color"], self.trees());
        let patch = self.with_git(|git| git.bytes(&ask)).ok()?;
        let mut names = self.names_in_order().ok()?.into_iter();
        let (mut at, mut inside, mut found) = (None, false, BTreeSet::new());
        for line in patch.split(|b| *b == b'\n') {
            if line.starts_with(b"diff --git ") {
                (at, inside) = (names.next(), false);
                continue;
            }
            inside |= line.starts_with(b"@@ ");
            if let (true, Some(name), Some(new)) = (inside, &at, line.strip_prefix(b"+")) {
                // Nobody writes a key into the thousandth column.
                let new = String::from_utf8_lossy(&new[..new.len().min(4_000)]);
                if !found.contains(name) && is(&new) {
                    found.insert(name.clone());
                }
            }
        }
        Some(found)
    }

    fn names_in_order(&self) -> Result<Vec<String>, Trouble> {
        self.with_git(|git| git.list(&compare(&["-z", "--name-only"], self.trees())))
    }

    /// What git has of `name` in the picture: its mode and object, `Some(None)` where the file is gone, None where it has
    /// nothing of it: too large, or through a filter.
    pub fn entry(&self, name: &str) -> Option<&Option<(String, String)>> {
        self.entries.get(name)
    }

    /// Whether a file that is known by its size and time only still has both.
    pub fn is_as_it_was(&self, name: &str) -> bool {
        let Ok(meta) = std::fs::symlink_metadata(self.root.join(name)) else { return false };
        let at = meta.modified().ok().and_then(|at| at.duration_since(UNIX_EPOCH).ok());
        let at = at.map_or(0, |at| u64::try_from(at.as_millis()).unwrap_or(u64::MAX));
        meta.is_file() && self.large.get(name) == Some(&(meta.len(), at))
    }

    /// These objects of it in one pack, for the repository they are to go into.
    pub fn packed(&self, objects: &[&str]) -> Result<Vec<u8>, Trouble> {
        let ask = args(&["pack-objects", "--stdout", "-q"]);
        self.with_git(|git| git.fed(&ask, (objects.join("\n") + "\n").into_bytes()))
    }
}
