//! What git would throw away from a work tree, read without git.
//!
//! `git reset --hard`, `git checkout -- .` and `git restore .` delete nothing by
//! name, and what they throw away is the very work git has no copy of; `git
//! clean` deletes the files git doesn't know. This module finds those files, for
//! `undo` to keep before such a command runs.
//!
//! git itself is never started: a repository's own settings can have it run
//! programs (`core.fsmonitor`, a filter), and an agent can write them. Its index
//! says all there is to know. For every file it holds the size and the time it was
//! last written when git last looked, which is how git finds changes, too: one that
//! is another size or was written at another time may hold changes.
//!
//! What was staged matches the index and is in no commit yet. The index says in
//! which folders that may be: the trees it remembers are void there. Such a file
//! counts for certain when it was written after the last commit, checkout or reset
//! (`Found::sure`); otherwise only the command itself will tell.
//!
//! Wrong either way does no harm: `undo` lets go what the command left alone.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use regex::Regex;

/// The largest index read: some 500,000 files.
const LARGEST_INDEX: u64 = 64 << 20;
/// How deep `unknown` goes below the folder it starts in.
const DEEPEST: usize = 64;

/// A file's size, and when it was last written: seconds and nanoseconds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct Stamp {
    pub len: u64,
    pub secs: u64,
    pub nanos: u32,
}

impl Stamp {
    pub fn of(meta: &std::fs::Metadata) -> Option<Self> {
        let at = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
        Some(Self { len: meta.len(), secs: at.as_secs(), nanos: at.subsec_nanos() })
    }
}

/// A repository's work tree.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Tree {
    pub root: PathBuf,
    /// Its own folder of git's: `.git`, or the one a linked work tree points to.
    git: PathBuf,
}

/// A file with changes no commit has.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Found {
    pub path: PathBuf,
    /// False: maybe staged long ago, maybe as it was committed.
    pub sure: bool,
}

impl Tree {
    /// The work tree `folder` lies in. A `.git` with no HEAD in it is none, and git looks further up, too.
    pub fn around(folder: &Path) -> Option<Self> {
        let (root, git) = folder
            .ancestors()
            .take(DEEPEST)
            .map(|dir| (dir, dir.join(".git")))
            .find(|(_, git)| std::fs::metadata(git).is_ok_and(|it| it.is_file() || git.join("HEAD").exists()))?;
        let git = if git.is_dir() { git } else { root.join(small(&git)?.trim().strip_prefix("gitdir:")?.trim()) };
        Some(Self { root: root.to_path_buf(), git })
    }

    /// git's own folder of it: a linked one has one of its own, beside the main one's.
    pub fn git_folder(&self) -> &Path {
        &self.git
    }

    /// The folder its refs and settings are in: the main work tree's.
    pub fn common(&self) -> PathBuf {
        small(&self.git.join("commondir")).map_or_else(|| self.git.clone(), |dir| self.git.join(dir.trim()))
    }

    /// The work tree that the linked ones hang on: this one, unless it is linked itself. None where there is only a
    /// bare repository behind it.
    pub fn main(&self) -> Option<PathBuf> {
        if !self.git.join("commondir").is_file() {
            return Some(self.root.clone());
        }
        let common = std::fs::canonicalize(self.common()).ok()?;
        let bare = small(&common.join("config")).unwrap_or_default().lines().any(|line| {
            let line = line.to_ascii_lowercase().replace([' ', '\t'], "");
            line == "bare=true" || line == "bare"
        });
        let root = common.parent().filter(|_| !bare && common.file_name().is_some_and(|name| name == ".git"))?;
        // Windows says `\\?\C:\…` for it, which few programs take.
        Some(PathBuf::from(root.to_string_lossy().trim_start_matches(r"\\?\")))
    }

    /// The branch it is on, or the start of the commit where it is on none. None before the first commit.
    pub fn stands_on(&self) -> Option<String> {
        let commit = self.head().filter(|commit| commit.len() >= 7)?;
        let head = small(&self.git.join("HEAD"))?;
        let branch = head.trim().strip_prefix("ref:").map(|name| name.trim().trim_start_matches("refs/heads/"));
        Some(branch.map_or_else(|| commit[..7].to_string(), str::to_string))
    }

    /// The commit it stands on, "" before the first one.
    pub fn head(&self) -> Option<String> {
        let head = small(&self.git.join("HEAD"))?;
        let head = head.trim();
        let Some(name) = head.strip_prefix("ref:").map(str::trim) else { return Some(head.to_string()) };
        // git's newer way to keep refs, all in one file, leaves this here.
        if name.ends_with("/.invalid") {
            return None;
        }
        let common = self.common();
        if let Some(commit) = small(&common.join(name)) {
            return Some(commit.trim().to_string());
        }
        let packed = std::fs::read_to_string(common.join("packed-refs")).unwrap_or_default();
        let line = packed.lines().find_map(|line| line.strip_suffix(name)?.strip_suffix(' '));
        Some(line.unwrap_or_default().to_string())
    }

    /// When HEAD last moved, by its log: a commit, a checkout, a reset. Not a
    /// clone, which writes its files only after that.
    fn moved(&self) -> Option<u64> {
        let log = std::fs::read(self.git.join("logs").join("HEAD")).ok()?;
        let last = log.split(|b| *b == b'\n').rfind(|line| !line.is_empty())?;
        let mut parts = last.splitn(2, |b| *b == b'\t');
        let who = String::from_utf8_lossy(parts.next()?).into_owned();
        if parts.next().is_some_and(|what| what.starts_with(b"clone")) {
            return None;
        }
        who.rsplit(' ').nth(1)?.parse().ok()
    }

    /// Whether its objects are named by SHA-256 rather than SHA-1.
    fn sha256(&self) -> bool {
        let config = std::fs::read_to_string(self.common().join("config")).unwrap_or_default();
        config.lines().any(|line| {
            let line = line.to_ascii_lowercase().replace([' ', '\t'], "");
            line == "objectformat=sha256"
        })
    }

    /// Empty where nothing was ever added.
    pub fn index(&self) -> Option<Index> {
        let path = self.git.join("index");
        let meta = match std::fs::metadata(&path) {
            Ok(meta) => Some(meta).filter(|m| m.len() <= LARGEST_INDEX)?,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                let at = Stamp { len: 0, secs: 0, nanos: 0 };
                return Some(Index { root: self.root.clone(), entries: Vec::new(), trees: None, at });
            }
            Err(_) => return None,
        };
        let bytes = std::fs::read(&path).ok()?;
        let (entries, trees) = parse(&bytes, if self.sha256() { 32 } else { 20 })?;
        Some(Index { root: self.root.clone(), entries, trees, at: Stamp::of(&meta)? })
    }

    /// Its files with changes in no commit, as far as the index can tell. None when
    /// there is no reading it, or it took too long.
    pub fn changed(&self, late: &dyn Fn() -> bool) -> Option<Vec<Found>> {
        let index = self.index()?;
        let moved = self.moved();
        let mut found = Vec::new();
        for (name, entry) in &index.entries {
            if late() {
                return None;
            }
            let Some(path) = path_of(&self.root, name).filter(|_| entry.is_file()) else { continue };
            // One that is gone already can't be thrown away.
            let Ok(meta) = std::fs::symlink_metadata(&path) else { continue };
            let Some(now) = Stamp::of(&meta).filter(|_| !meta.is_dir()) else { continue };
            if !entry.matches(&now) {
                found.push(Found { path, sure: true });
            } else if !index.before(&now) || index.maybe_staged(name) {
                found.push(Found { path, sure: moved.is_some_and(|moved| now.secs > moved) });
            }
        }
        Some(found)
    }

    /// The topmost files and folders in `below` git doesn't know. With `all`, the
    /// ones it was told to ignore too. Leaves out what `skip` names, and other
    /// repositories. None when it took too long or found more than `most`.
    pub fn unknown(
        &self,
        below: &Path,
        all: bool,
        most: usize,
        skip: &dyn Fn(&Path) -> bool,
        late: &dyn Fn() -> bool,
    ) -> Option<Vec<PathBuf>> {
        let index = self.index()?;
        let known: HashSet<PathBuf> = index.entries.iter().filter_map(|(name, _)| path_of(&self.root, name)).collect();
        // Every folder with a file git knows, somewhere below it.
        let mut folders: HashSet<&Path> = HashSet::new();
        for path in &known {
            for folder in path.ancestors().skip(1) {
                if !folders.insert(folder) {
                    break;
                }
            }
        }
        let mut ignore = Ignore::default();
        if !all {
            ignore = self.told_to_ignore();
            // From the top down to the folder it starts in, which may be ignored itself.
            let mut above: Vec<&Path> =
                below.ancestors().skip(1).take_while(|dir| dir.starts_with(&self.root)).collect();
            above.reverse();
            above.iter().for_each(|dir| ignore.read(&dir.join(".gitignore"), dir));
        }
        let ignored = !all && ignore.covers(below, true);
        let mut walk = Walk { known: &known, folders: &folders, skip, late, most, all, ignore, found: Vec::new() };
        if !ignored {
            walk.folder(below, 0)?;
        }
        Some(walk.found)
    }

    /// How many of the topmost ones (`unknown`) git would speak of. It says nothing of a folder with only empty ones in
    /// it, or with what it was told to ignore: Claude Code leaves such a one where its work trees lay, and the work
    /// trees Nobi makes are in one.
    pub fn spoken_of(&self, unknown: &[PathBuf], late: &dyn Fn() -> bool) -> usize {
        let above = |of: &Path| {
            let mut ignore = self.told_to_ignore();
            let mut above: Vec<&Path> = of.ancestors().skip(1).take_while(|dir| dir.starts_with(&self.root)).collect();
            above.reverse();
            above.iter().for_each(|dir| ignore.read(&dir.join(".gitignore"), dir));
            ignore
        };
        unknown.iter().filter(|path| !path.is_dir() || above(path).leaves_something(path, late)).count()
    }

    /// Files git doesn't have that `wanted` knows by their names, in the folders it has files in, `deep` below the root
    /// at most. None when it took too long, or there is no index to read.
    pub fn unknown_by_name(
        &self,
        wanted: &dyn Fn(&str) -> bool,
        deep: usize,
        late: &dyn Fn() -> bool,
    ) -> Option<Vec<PathBuf>> {
        let index = self.index()?;
        let known: HashSet<PathBuf> = index.entries.iter().filter_map(|(name, _)| path_of(&self.root, name)).collect();
        let below = |folder: &Path| folder.strip_prefix(&self.root).map_or(usize::MAX, |rest| rest.iter().count());
        let mut folders: Vec<&Path> = known.iter().flat_map(|path| path.ancestors().skip(1)).collect();
        folders.retain(|folder| below(folder) <= deep);
        folders.sort_unstable();
        folders.dedup();
        let mut found = Vec::new();
        for folder in folders {
            if late() {
                return None;
            }
            for entry in std::fs::read_dir(folder).into_iter().flatten().flatten() {
                let file = !entry.file_type().is_ok_and(|kind| kind.is_dir());
                if file && wanted(&entry.file_name().to_string_lossy()) && !known.contains(&entry.path()) {
                    found.push(entry.path());
                }
            }
        }
        found.sort();
        Some(found)
    }

    /// What git was told to ignore and `names` names, the topmost files and folders of it. What is in an ignored
    /// folder counts when `names` has the folder, too. None when it took too long or found more than `most`.
    pub fn ignored_by_name(&self, names: &Names, most: usize, late: &dyn Fn() -> bool) -> Option<Vec<PathBuf>> {
        let index = self.index()?;
        let known: HashSet<PathBuf> = index.entries.iter().filter_map(|(name, _)| path_of(&self.root, name)).collect();
        let mut walk = Named { known: &known, names, late, most, ignore: self.told_to_ignore(), found: Vec::new() };
        walk.folder(&self.root, false, 0)?;
        Some(walk.found)
    }

    /// What git ignores in the whole of the tree, before any `.gitignore` in it.
    fn told_to_ignore(&self) -> Ignore {
        let mut ignore = Ignore::default();
        if let Some(config) = std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).filter(|p| p.is_absolute()) {
            ignore.read(&config.join("git").join("ignore"), &self.root);
        } else {
            ignore.read(&crate::sys::home().join(".config").join("git").join("ignore"), &self.root);
        }
        ignore.read(&self.common().join("info").join("exclude"), &self.root);
        ignore
    }
}

/// `ignored_by_name` on its way through the folders.
struct Named<'a> {
    known: &'a HashSet<PathBuf>,
    names: &'a Names,
    late: &'a dyn Fn() -> bool,
    most: usize,
    ignore: Ignore,
    found: Vec<PathBuf>,
}

impl Named<'_> {
    /// `ignored`: the folder is, and all that is in it.
    fn folder(&mut self, dir: &Path, ignored: bool, depth: usize) -> Option<()> {
        if (self.late)() || self.found.len() > self.most || depth > DEEPEST {
            return None;
        }
        let rules = self.ignore.rules.len();
        self.ignore.read(&dir.join(".gitignore"), dir);
        for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
            let path = entry.path();
            let is_dir = entry.file_type().is_ok_and(|t| t.is_dir());
            if entry.file_name() == ".git" || self.known.contains(&path) || is_dir && path.join(".git").exists() {
                continue;
            }
            let ignored = ignored || self.ignore.covers(&path, is_dir);
            if ignored && self.names.name(&path, is_dir) {
                self.found.push(path);
            } else if is_dir && (!ignored || self.names.lead_into(&path)) {
                self.folder(&path, ignored, depth + 1)?;
            }
        }
        self.ignore.rules.truncate(rules);
        Some(())
    }
}

/// `unknown` on its way through the folders.
struct Walk<'a> {
    known: &'a HashSet<PathBuf>,
    folders: &'a HashSet<&'a Path>,
    skip: &'a dyn Fn(&Path) -> bool,
    late: &'a dyn Fn() -> bool,
    most: usize,
    all: bool,
    ignore: Ignore,
    found: Vec<PathBuf>,
}

impl Walk<'_> {
    fn folder(&mut self, dir: &Path, depth: usize) -> Option<()> {
        if (self.late)() || self.found.len() > self.most || depth > DEEPEST {
            return None;
        }
        let rules = self.ignore.rules.len();
        if !self.all {
            self.ignore.read(&dir.join(".gitignore"), dir);
        }
        for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
            let path = entry.path();
            let is_dir = entry.file_type().is_ok_and(|t| t.is_dir());
            if entry.file_name() == ".git" || self.known.contains(&path) || (self.skip)(&path) {
                continue;
            }
            // What is in an ignored folder is ignored, whatever else names it.
            if !self.all && self.ignore.covers(&path, is_dir) {
                continue;
            }
            if is_dir && self.folders.contains(path.as_path()) {
                self.folder(&path, depth + 1)?;
            } else if !(is_dir && path.join(".git").exists()) {
                self.found.push(path);
            }
        }
        self.ignore.rules.truncate(rules);
        Some(())
    }
}

// ── The index ─────────────────────────────────────────────────────────────────

/// What the index says of a file (gitformat-index(5)).
#[derive(Debug, Clone, PartialEq, Eq)]
struct Entry {
    mode: u32,
    len: u32,
    secs: u32,
    nanos: u32,
}

impl Entry {
    /// A file or a link: not another repository, nor a folder of a sparse index.
    fn is_file(&self) -> bool {
        matches!(self.mode & 0o170_000, 0o100_000 | 0o120_000)
    }

    /// Whether the file is as it was when git last looked, by the index's rounding:
    /// 32 bits of each number, and maybe no nanoseconds.
    #[allow(clippy::cast_possible_truncation)]
    fn matches(&self, now: &Stamp) -> bool {
        now.len as u32 == self.len
            && now.secs as u32 == self.secs
            && (now.nanos == self.nanos || now.nanos == 0 || self.nanos == 0)
    }
}

pub struct Index {
    root: PathBuf,
    entries: Files,
    /// Folders whose tree the index remembers, and whether that still holds: void
    /// where something was staged since. None: it remembers none.
    trees: Option<HashMap<Vec<u8>, bool>>,
    /// When it was written.
    at: Stamp,
}

impl Index {
    /// Whether something in the folder of `name` was staged since its tree was last
    /// written: by a commit, a checkout, a reset.
    fn maybe_staged(&self, name: &[u8]) -> bool {
        let folder = name.iter().rposition(|b| *b == b'/').map_or(&name[..0], |at| &name[..at]);
        !self.trees.as_ref().and_then(|trees| trees.get(folder)).copied().unwrap_or(false)
    }

    /// Whether a file was last written before the index was. One written in the same
    /// moment may have changed after git looked at it.
    fn before(&self, file: &Stamp) -> bool {
        (file.secs, file.nanos) < (self.at.secs, self.at.nanos)
    }

    /// Whether `path` is a file git knows, and `now` as git last left or looked at
    /// it: then git has all that is in it.
    pub fn has(&self, path: &Path, now: &Stamp) -> bool {
        let Ok(name) = path.strip_prefix(&self.root) else { return false };
        #[cfg(unix)]
        let name = std::os::unix::ffi::OsStrExt::as_bytes(name.as_os_str()).to_vec();
        #[cfg(not(unix))]
        let name = name.to_string_lossy().replace('\\', "/").into_bytes();
        // git keeps them in the order of their bytes.
        self.entries.binary_search_by(|(n, _)| n.cmp(&name)).is_ok_and(|at| self.entries[at].1.matches(now))
    }
}

type Files = Vec<(Vec<u8>, Entry)>;
type Trees = HashMap<Vec<u8>, bool>;

fn be32(bytes: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_be_bytes(bytes.get(at..at + 4)?.try_into().ok()?))
}

fn be16(bytes: &[u8], at: usize) -> Option<u16> {
    Some(u16::from_be_bytes(bytes.get(at..at + 2)?.try_into().ok()?))
}

/// Where the next zero is.
fn nul(bytes: &[u8], from: usize) -> Option<usize> {
    Some(from + bytes.get(from..)?.iter().position(|b| *b == 0)?)
}

/// The index's files, in its order, and its trees. `hash`: how long the names of
/// objects are. None for what this can't read: a newer version, a split index.
fn parse(bytes: &[u8], hash: usize) -> Option<(Files, Option<Trees>)> {
    let version = be32(bytes, 4)?;
    if bytes.get(..4)? != b"DIRC" || !(2..=4).contains(&version) {
        return None;
    }
    let count = be32(bytes, 8)? as usize;
    // An entry takes more than 60 bytes: a count past that is no index.
    let mut entries = Vec::with_capacity(count.min(bytes.len() / 60));
    let mut before: Vec<u8> = Vec::new();
    let mut at = 12;
    for _ in 0..count {
        let start = at;
        let entry = Entry {
            secs: be32(bytes, start + 8)?,
            nanos: be32(bytes, start + 12)?,
            mode: be32(bytes, start + 24)?,
            len: be32(bytes, start + 36)?,
        };
        at = start + 40 + hash;
        let flags = be16(bytes, at)?;
        at += if flags & 0x4000 != 0 { 4 } else { 2 };
        let name = if version == 4 {
            // As much of the name before it as they share, and the rest.
            let mut byte = *bytes.get(at)?;
            let mut cut = usize::from(byte & 127);
            at += 1;
            while byte & 128 != 0 {
                byte = *bytes.get(at)?;
                cut = cut.checked_add(1)?.checked_mul(128)? + usize::from(byte & 127);
                at += 1;
            }
            let end = nul(bytes, at)?;
            before.truncate(before.len().checked_sub(cut)?);
            before.extend_from_slice(&bytes[at..end]);
            at = end + 1;
            before.clone()
        } else {
            let end = nul(bytes, at)?;
            let name = bytes[at..end].to_vec();
            // Filled up with one to eight zeros.
            at = start + ((end - start + 8) & !7);
            name
        };
        // One in the middle of a merge has several; git has them all.
        if flags & 0x3000 == 0 {
            entries.push((name, entry));
        }
    }
    let mut trees = None;
    let end = bytes.len().checked_sub(hash)?;
    while at + 8 <= end {
        let (what, size) = (&bytes[at..at + 4], be32(bytes, at + 4)? as usize);
        let body = bytes.get(at + 8..at + 8 + size)?;
        match what {
            b"TREE" => trees = parse_trees(body, hash),
            // Most of it is in another file.
            b"link" => return None,
            _ => {}
        }
        at += 8 + size;
    }
    Some((entries, trees))
}

/// The trees the index remembers, a folder before those in it.
fn parse_trees(body: &[u8], hash: usize) -> Option<Trees> {
    let mut trees = HashMap::new();
    // The folders above, each with how many are still to come in it.
    let mut above: Vec<(Vec<u8>, usize)> = Vec::new();
    let mut at = 0;
    while at < body.len() {
        let end = nul(body, at)?;
        let mut path = match above.last_mut() {
            Some((folder, left)) => {
                *left = left.checked_sub(1)?;
                folder.clone()
            }
            None => Vec::new(),
        };
        if !path.is_empty() {
            path.push(b'/');
        }
        path.extend_from_slice(&body[at..end]);
        let line = end + 1 + body.get(end + 1..)?.iter().position(|b| *b == b'\n')?;
        let numbers = std::str::from_utf8(&body[end + 1..line]).ok()?;
        let (files, folders) = numbers.split_once(' ')?;
        let holds = files.parse::<i64>().ok()? >= 0;
        at = line + 1 + if holds { hash } else { 0 };
        trees.insert(path.clone(), holds);
        above.push((path, folders.parse().ok()?));
        while above.last().is_some_and(|(_, left)| *left == 0) {
            above.pop();
        }
    }
    Some(trees)
}

/// A name in the index as a path; None for one that leads out of the tree.
fn path_of(root: &Path, name: &[u8]) -> Option<PathBuf> {
    if name.is_empty() || name.split(|b| *b == b'/').any(|part| part.is_empty() || part == b".." || part == b".") {
        return None;
    }
    #[cfg(unix)]
    let name = Path::new(<std::ffi::OsStr as std::os::unix::ffi::OsStrExt>::from_bytes(name)).to_path_buf();
    #[cfg(not(unix))]
    let name = std::str::from_utf8(name).ok()?.split('/').collect::<PathBuf>();
    (!name.is_absolute()).then(|| root.join(name))
}

fn small(path: &Path) -> Option<String> {
    let few = std::fs::metadata(path).is_ok_and(|m| m.is_file() && m.len() <= 256 * 1024);
    few.then(|| std::fs::read_to_string(path).ok()).flatten()
}

// ── What git was told to ignore ───────────────────────────────────────────────

/// The lines of the `.gitignore` files read so far (gitignore(5)): the last one
/// that names a file decides.
#[derive(Default)]
struct Ignore {
    rules: Vec<Rule>,
}

struct Rule {
    /// The folder its file is in.
    base: PathBuf,
    names: Regex,
    folders_only: bool,
    /// `!`: not ignored after all.
    keeps: bool,
}

impl Ignore {
    fn read(&mut self, file: &Path, base: &Path) {
        for line in small(file).unwrap_or_default().lines() {
            let line = line.strip_suffix('\r').unwrap_or(line);
            // A space at the end counts only behind a backslash.
            let line = if line.ends_with("\\ ") { line } else { line.trim_end_matches(' ') };
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let (keeps, line) = line.strip_prefix('!').map_or((false, line), |rest| (true, rest));
            let (folders_only, line) = line.strip_suffix('/').map_or((false, line), |rest| (true, rest));
            if let Some(names) = pattern(line) {
                self.rules.push(Rule { base: base.to_path_buf(), names, folders_only, keeps });
            }
        }
    }

    /// Whether a file is in `dir`, or somewhere below, that isn't ignored. One in another repository is that one's.
    fn leaves_something(&mut self, dir: &Path, late: &dyn Fn() -> bool) -> bool {
        let rules = self.rules.len();
        self.read(&dir.join(".gitignore"), dir);
        let found = std::fs::read_dir(dir).into_iter().flatten().flatten().any(|entry| {
            let (path, is_dir) = (entry.path(), entry.file_type().is_ok_and(|kind| kind.is_dir()));
            late()
                || !self.covers(&path, is_dir)
                    && (!is_dir || !path.join(".git").exists() && self.leaves_something(&path, late))
        });
        self.rules.truncate(rules);
        found
    }

    fn covers(&self, path: &Path, is_dir: bool) -> bool {
        let named = |rule: &&Rule| {
            (is_dir || !rule.folders_only)
                && path
                    .strip_prefix(&rule.base)
                    .is_ok_and(|rest| rule.names.is_match(&rest.to_string_lossy().replace('\\', "/")))
        };
        self.rules.iter().rev().find(named).is_some_and(|rule| !rule.keeps)
    }
}

/// Files and folders named the way a `.gitignore` does it, for another purpose: a `.worktreeinclude`.
pub struct Names {
    these: Ignore,
    /// The folders its lines lead through, by their own names: `config` and `keys` in `config/keys/*.pem`.
    through: HashSet<String>,
}

impl Names {
    /// None where there is no such file, or nothing in it.
    pub fn read(list: &Path, base: &Path) -> Option<Self> {
        let mut these = Ignore::default();
        these.read(list, base);
        if these.rules.is_empty() {
            return None;
        }
        let text = small(list)?;
        let lines = text.lines().map(str::trim).filter(|line| !line.starts_with(['#', '!']));
        let through = lines.filter_map(|line| line.trim_end_matches('/').rsplit_once('/'));
        let through = through.flat_map(|(above, _)| above.split('/')).filter(|part| !part.is_empty());
        Some(Self { through: through.map(str::to_string).collect(), these })
    }

    pub fn name(&self, path: &Path, is_dir: bool) -> bool {
        self.these.covers(path, is_dir)
    }

    fn lead_into(&self, folder: &Path) -> bool {
        folder.file_name().is_some_and(|name| self.through.contains(name.to_string_lossy().as_ref()))
    }
}

/// A line of a `.gitignore` as a pattern for the path below its folder.
fn pattern(line: &str) -> Option<Regex> {
    // With a slash in it, it starts at the folder; without one, it is any name below.
    let anchored = line.contains('/');
    let line = line.strip_prefix('/').unwrap_or(line);
    let mut out = String::from(if cfg!(any(windows, target_os = "macos")) { "(?i)^" } else { "^" });
    if !anchored {
        out.push_str("(?:.*/)?");
    }
    let mut rest = line;
    while let Some(c) = rest.chars().next() {
        let after = &rest[c.len_utf8()..];
        let starts = rest.len() == line.len() || line[..line.len() - rest.len()].ends_with('/');
        if let Some(more) = rest.strip_prefix("**/").filter(|_| starts) {
            out.push_str("(?:.*/)?");
            rest = more;
            continue;
        }
        if rest == "**" && starts {
            out.push_str(".+");
            break;
        }
        match c {
            '*' => out.push_str("[^/]*"),
            '?' => out.push_str("[^/]"),
            '[' => {
                // A `]` right at the start is one of the characters.
                let inside = after.strip_prefix(['!', '^']).unwrap_or(after);
                let skip = after.len() - inside.len() + usize::from(inside.starts_with(']'));
                let end = skip + after[skip..].find(']')?;
                let set = after[after.len() - inside.len()..end].replace('\\', "\\\\").replace('[', "\\[");
                let set = set.strip_prefix(']').map_or(set.clone(), |more| format!("\\]{more}"));
                out.push_str(if inside.len() < after.len() { "[^/" } else { "[" });
                out.push_str(&set);
                out.push(']');
                rest = &after[end + 1..];
                continue;
            }
            '\\' => {
                let next = after.chars().next()?;
                out.push_str(&regex::escape(next.encode_utf8(&mut [0; 4])));
                rest = &after[next.len_utf8()..];
                continue;
            }
            c => out.push_str(&regex::escape(c.encode_utf8(&mut [0; 4]))),
        }
        rest = after;
    }
    out.push('$');
    Regex::new(&out).ok()
}

/// A repository on this disk for a test, gone with it: git itself makes it.
#[cfg(test)]
pub mod testing {
    use std::path::{Path, PathBuf};
    use std::time::{Duration, SystemTime};

    pub struct Repo(pub PathBuf);

    impl Repo {
        /// None where there is no git to make one.
        pub fn new(name: &str) -> Option<Self> {
            // Not below the folder for temporary files, where all is made again.
            let root = Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("target")
                .join(format!("repo-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&root);
            std::fs::create_dir_all(&root).unwrap();
            let root = std::fs::canonicalize(root).unwrap();
            let repo = Self(PathBuf::from(root.to_string_lossy().trim_start_matches(r"\\?\")));
            repo.git(&["init", "-q", "-b", "main"])?;
            // Git for Windows tells every repository to end its lines otherwise, and Nobi's git goes by that.
            repo.git(&["config", "core.autocrlf", "false"]).map(|_| repo)
        }

        /// What git prints, without this computer's own settings.
        pub fn git(&self, args: &[&str]) -> Option<String> {
            let nothing = if cfg!(windows) { "NUL" } else { "/dev/null" };
            let done = std::process::Command::new("git")
                .args(["-c", "user.name=n", "-c", "user.email=n@example.test", "-c", "core.autocrlf=false"])
                .args(args)
                .current_dir(&self.0)
                .env("GIT_CONFIG_GLOBAL", nothing)
                .env("GIT_CONFIG_NOSYSTEM", "1")
                .env_remove("GIT_DIR")
                .output()
                .ok()?;
            assert!(done.status.success(), "git {args:?}: {}", String::from_utf8_lossy(&done.stderr));
            Some(String::from_utf8_lossy(&done.stdout).into_owned())
        }

        pub fn at(&self, path: &str) -> PathBuf {
            path.split('/').fold(self.0.clone(), |p, part| p.join(part))
        }

        /// Writes a file as if so many seconds ago (or, below zero, from now).
        pub fn write(&self, path: &str, text: &str, ago: i64) {
            let file = self.at(path);
            std::fs::create_dir_all(file.parent().unwrap()).unwrap();
            std::fs::write(&file, text).unwrap();
            let by = Duration::from_secs(ago.unsigned_abs());
            let at = if ago < 0 { SystemTime::now() + by } else { SystemTime::now() - by };
            std::fs::OpenOptions::new().write(true).open(&file).unwrap().set_modified(at).unwrap();
        }

        pub fn text(&self, path: &str) -> Option<String> {
            std::fs::read_to_string(self.at(path)).ok()
        }

        pub fn commit(&self) {
            self.git(&["add", "-A"]).unwrap();
            self.git(&["commit", "-q", "-m", "c"]).unwrap();
        }

        /// The same where a hook, a filter or a signature would be in the way.
        pub fn commit_quietly(&self) {
            self.git(&["add", "-A"]).unwrap();
            let quiet = ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgSign=false"];
            self.git(&[&quiet[..], &["commit", "-q", "-m", "c"]].concat()).unwrap();
        }
    }

    impl Drop for Repo {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::testing::Repo;
    use super::*;

    fn found(repo: &Repo) -> Vec<(String, bool)> {
        let tree = Tree::around(&repo.0).expect("a repository");
        assert_eq!(tree.root, repo.0);
        let name = |f: &Found| f.path.strip_prefix(&repo.0).unwrap().to_string_lossy().replace('\\', "/");
        let mut found: Vec<_> = tree.changed(&|| false).unwrap().iter().map(|f| (name(f), f.sure)).collect();
        found.sort();
        found
    }

    #[test]
    fn changes_no_commit_has_are_found() {
        let Some(repo) = Repo::new("changes") else { return };
        for (path, text) in
            [("src/a.ts", "a"), ("src/b.ts", "b"), ("docs/c.md", "c"), ("docs/deep/d.md", "d"), ("e", "e")]
        {
            repo.write(path, text, 100);
        }
        repo.commit();
        for version in ["2", "4"] {
            repo.git(&["update-index", "--index-version", version]).unwrap();
            assert_eq!(found(&repo), [], "as committed, version {version}");
        }
        let sure = |names: &[&str]| names.iter().map(|n| (n.to_string(), true)).collect::<Vec<_>>();
        // Another size; the same size at another time; one that is gone already.
        repo.write("src/b.ts", "longer", 100);
        repo.write("e", "f", 50);
        std::fs::remove_file(repo.at("docs/deep/d.md")).unwrap();
        assert_eq!(found(&repo), sure(&["e", "src/b.ts"]));
        // Staged: as the index has it, and in no commit.
        repo.write("docs/c.md", "staged", -30);
        repo.write("new/n.ts", "new", -30);
        repo.git(&["add", "docs/c.md", "new/n.ts"]).unwrap();
        assert_eq!(found(&repo), sure(&["docs/c.md", "e", "new/n.ts", "src/b.ts"]));
        // Written before the last commit and staged after it: only the command tells.
        repo.write("src/a.ts", "aa", 60);
        repo.git(&["add", "src/a.ts"]).unwrap();
        assert!(found(&repo).contains(&("src/a.ts".into(), false)));
        for version in ["2", "3", "4"] {
            repo.git(&["update-index", "--index-version", version]).unwrap();
            assert_eq!(found(&repo).len(), 5, "version {version}");
        }
        // It took too long: nothing is said rather than half of it.
        assert_eq!(Tree::around(&repo.0).unwrap().changed(&|| true), None);
        repo.git(&["add", "-A"]).unwrap();
        repo.git(&["commit", "-q", "-m", "all"]).unwrap();
        // All of it is in a commit. The two written half a minute from now could have
        // changed since git looked, so they stay in doubt.
        let doubted: Vec<String> = found(&repo).into_iter().map(|(name, _)| name).collect();
        assert_eq!(doubted, ["docs/c.md", "new/n.ts"]);
    }

    #[test]
    fn a_repository_says_its_commit_wherever_it_keeps_it() {
        let Some(repo) = Repo::new("head") else { return };
        let tree = |dir: &Path| Tree::around(dir).unwrap();
        assert_eq!(tree(&repo.0).head().as_deref(), Some(""), "before the first commit");
        assert_eq!(tree(&repo.0).changed(&|| false), Some(Vec::new()));
        repo.write("sub/a", "a", 100);
        repo.commit();
        let head = repo.git(&["rev-parse", "HEAD"]).unwrap();
        assert_eq!(tree(&repo.at("sub")).head().as_deref(), Some(head.trim()));
        repo.git(&["pack-refs", "--all"]).unwrap();
        assert_eq!(tree(&repo.0).head().as_deref(), Some(head.trim()), "packed");
        assert!(tree(&repo.0).moved().is_some_and(|at| at > 1_700_000_000));
        // A linked work tree keeps its own index and shares the rest.
        repo.git(&["worktree", "add", "-q", "linked"]).unwrap();
        let linked = tree(&repo.at("linked/sub"));
        assert_eq!((linked.root.clone(), linked.head()), (repo.at("linked"), Some(head.trim().to_string())));
        repo.write("linked/sub/a", "another", 100);
        assert_eq!(linked.changed(&|| false).unwrap().len(), 1);
        assert_eq!(tree(&repo.0).changed(&|| false).unwrap().iter().filter(|f| f.sure).count(), 0);
        assert_eq!(Tree::around(Path::new("/")), None);
        // A folder of git's name that is no repository, as something that has only written its `info/exclude` leaves it.
        std::fs::create_dir_all(repo.at("deep/.git/info")).unwrap();
        assert_eq!(Tree::around(&repo.at("deep")).map(|it| it.root), Some(repo.0.clone()));
    }

    #[test]
    fn what_git_does_not_know_is_what_git_says_it_doesn_t() {
        let Some(repo) = Repo::new("unknown") else { return };
        repo.write(
            ".gitignore",
            "# c\n*.log\n/build/\nsecret?.txt\n!keep.log\ndocs/**/tmp\n[Tt]humbs/\nsp\\ ace\ncache/\n\\!odd\n",
            100,
        );
        repo.write("src/.gitignore", "*.gen.ts\n!good.gen.ts\n/only-here\n", 100);
        for path in ["src/a.ts", "docs/x/y.md", "cache/.gitkeep", "logs/a.txt"] {
            repo.write(path, path, 100);
        }
        repo.git(&["add", "-f", "."]).unwrap();
        repo.git(&["commit", "-q", "-m", "c"]).unwrap();
        for path in [
            "note.txt",
            "a.log",
            "keep.log",
            "secret1.txt",
            "secret12.txt",
            "build/out.js",
            "src/build/kept.js",
            "src/x.gen.ts",
            "src/good.gen.ts",
            "src/only-here",
            "src/deep/only-here",
            "src/deep/y.gen.ts",
            "docs/x/tmp",
            "docs/tmp",
            "docs/x/z/new.md",
            "Thumbs/1",
            "thumbs/2",
            "sp ace",
            "cache/made",
            "logs/b.txt",
            "logs/c.log",
            "fresh/one",
            "fresh/two/three",
            "!odd",
            "\u{fc}n\u{ef}.txt",
        ] {
            repo.write(path, "x", 0);
        }
        repo.write("other/.git/HEAD", "ref: refs/heads/main\n", 0);
        let tree = Tree::around(&repo.0).unwrap();
        for (all, args) in [
            (false, &["ls-files", "-z", "-o", "--directory", "--exclude-standard"][..]),
            (true, &["ls-files", "-z", "-o", "--directory"]),
        ] {
            let mut says: Vec<String> =
                repo.git(args).unwrap().split_terminator('\0').map(|n| n.trim_end_matches('/').into()).collect();
            // Another repository in this one is left alone.
            says.retain(|n| n != "other");
            says.sort();
            let unknown = tree.unknown(&repo.0, all, 1000, &|_| false, &|| false).unwrap();
            let mut names: Vec<String> =
                unknown.iter().map(|p| p.strip_prefix(&repo.0).unwrap().to_string_lossy().replace('\\', "/")).collect();
            names.sort();
            assert_eq!(names, says, "ignored ones too: {all}");
        }
        // Folders git has nothing to say of: with nothing in them, or with what it ignores.
        for path in ["lone/x.log", "lone/cache/made", "lone/build/deep/y.log"] {
            repo.write(path, "x", 0);
        }
        std::fs::create_dir_all(repo.at("empty/er")).unwrap();
        let (now, says) =
            (tree.unknown(&repo.0, false, 1000, &|_| false, &|| false).unwrap(), repo.git(&["status", "-s"]));
        let says = says.unwrap();
        assert!(!says.contains("lone") && !says.contains("empty") && says.contains("fresh"), "{says}");
        let said = says.lines().filter(|line| line.starts_with("?? ") && !line.ends_with(" other/")).count();
        assert_eq!((now.len(), tree.spoken_of(&now, &|| false)), (said + 2, said), "{now:?}\n{says}");
        // Below a folder, and without what is named to be left out.
        let below = tree.unknown(&repo.at("src"), false, 1000, &|p| p.ends_with("build"), &|| false).unwrap();
        assert!(below.iter().all(|p| p.starts_with(repo.at("src")) && !p.ends_with("build")) && !below.is_empty());
        assert_eq!(tree.unknown(&repo.0, true, 3, &|_| false, &|| false), None, "too many");
    }

    #[test]
    fn an_index_that_is_none_says_nothing_and_never_panics() {
        let Some(repo) = Repo::new("odd") else { return };
        for n in 0..12 {
            repo.write(&format!("d{}/file{n}", n % 3), "x", 100);
        }
        repo.commit();
        for version in ["2", "4"] {
            repo.git(&["update-index", "--index-version", version]).unwrap();
            let whole = std::fs::read(repo.at(".git/index")).unwrap();
            let (entries, trees) = parse(&whole, 20).expect("git wrote it");
            assert_eq!((entries.len(), trees.map(|t| t.len())), (12, Some(4)));
            for end in 0..whole.len() {
                let _ = parse(&whole[..end], 20);
            }
            // Every byte turned around once.
            for at in 0..whole.len() {
                let mut odd = whole.clone();
                odd[at] = !odd[at];
                let _ = parse(&odd, 20);
                let _ = parse(&odd, 32);
            }
        }
        for name in [&b"../up"[..], b"/etc/passwd", b"a//b", b"a/../../b", b"", b"./a"] {
            assert_eq!(path_of(Path::new("/r"), name), None, "{name:?}");
        }
    }
}
