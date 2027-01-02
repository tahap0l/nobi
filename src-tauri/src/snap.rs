//! What a turn really changed, whichever tool wrote it: an edit, a patch, a script, `sed -i`.
//!
//! As a turn begins and as it ends the work tree is taken as git would commit it, in an index and a place for objects of
//! Nobi's own: nothing of the repository is written, neither its index nor a branch nor an object, and nothing that a
//! repository could have git run runs (`worktrees/git.rs`). Two such trees say which files are others than before and
//! how, and one of them stands for the content that a result was about: when the content is another, so is the tree, and
//! when it comes back, so does the result.
//!
//! It holds up nobody: an agent goes on while its folder is taken, and one that took too long isn't taken again. What
//! git ignores isn't in it, and a large file only by its size and time. All of it lies in the data folder, for as long
//! as Nobi runs; with "Keep what agents delete" switched off nothing is taken at all.

mod at_once;
mod picture;

use std::collections::{BTreeSet, HashMap, HashSet};
use std::ops::Range;
use std::path::{Path, PathBuf};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError, Weak};
use std::time::{Duration, Instant, UNIX_EPOCH};

use serde::Serialize;
use tauri::AppHandle;

use crate::audit::now_ms;
use crate::far::Here;
use crate::noted::print_of;
use crate::picture_head::No;
use crate::worktree::Tree;
use crate::worktrees::git::{Git, Trouble};

pub use picture::Picture;

/// All the time git gets for one step of it. The tests run many at once, on computers where something reads along.
const PATIENCE: Duration = Duration::from_secs(if cfg!(test) { 60 } else { 5 });
/// A file larger than this is known by its size and time only.
const LARGE: u64 = 5 << 20;
/// So much may be new in one tree, and so much in all that lie here. More is no source code.
const MOST_AT_ONCE: u64 = 200 << 20;
const MOST_IN_ALL: u64 = 512 << 20;
/// Files told of, and those of them with their diff.
const MOST_FILES: usize = 500;
const MOST_DIFFS: usize = 80;
/// Files that may be left out because nobody can read them, and files asked about whether a filter changes them.
const MOST_MISSED: usize = 100;
const MOST_ASKED: usize = 20_000;
/// Lines changed in a file whose diff is still worth a look, and what goes along of it.
const LONG: u32 = 3_000;
const DIFF: usize = 12_000;
/// Sessions remembered.
const MOST_SESSIONS: usize = 60;

/// A work tree as it was at one moment.
#[derive(Debug, Clone, PartialEq)]
struct Snap {
    /// The tree git made of it.
    tree: String,
    /// The files that git has otherwise or not at all and that aren't read: the large ones, and those that go through a
    /// filter (Git LFS). Their names, sizes and times.
    large: Vec<(String, u64, u64)>,
    /// Files that couldn't be read.
    missed: Vec<String>,
}

impl Snap {
    /// Stands for its content.
    fn print(&self) -> String {
        let large: Vec<_> = self.large.iter().map(|(name, len, at)| format!("{name}\0{len}\0{at}")).collect();
        print_of(&format!("{}\n{}\n{}", self.tree, large.join("\n"), self.missed.join("\0")))
    }
}

/// Why there is none.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Why {
    /// The folder is in no work tree, or git isn't here.
    NoRepository,
    /// It took too long, or was too much, and is left alone from now on.
    TooMuch,
    Failed,
}

impl From<Trouble> for Why {
    fn from(trouble: Trouble) -> Self {
        match trouble {
            Trouble::NoGit => Why::NoRepository,
            Trouble::Slow => Why::TooMuch,
            Trouble::Said(why) => {
                crate::log::line(format!("snap: git said: {why}"));
                Why::Failed
            }
        }
    }
}

/// Where the trees of one work tree lie.
struct Place {
    root: PathBuf,
    index: PathBuf,
    objects: PathBuf,
    theirs: PathBuf,
    /// The repository's own index, to begin with.
    first: PathBuf,
}

impl Place {
    fn of(tree: &Tree, store: &Path) -> Self {
        let here = store.join(print_of(&tree.root.to_string_lossy()));
        let (index, objects) = (here.join("index"), here.join("objects"));
        Self {
            root: tree.root.clone(),
            index,
            objects,
            theirs: tree.common().join("objects"),
            first: tree.git_folder().join("index"),
        }
    }

    /// Nobi's own folder where it lies in this work tree (somebody has their home folder in git): what Nobi writes there is
    /// nobody's work, and each look would find what the last one left.
    fn ours(&self) -> Option<String> {
        let store = self.index.ancestors().nth(2)?;
        let below = |folder: &Path| Some(folder.strip_prefix(&self.root).ok()?.to_path_buf());
        let ours = store.parent().and_then(below).filter(|it| it.components().count() > 0).or_else(|| below(store))?;
        Some(ours.to_string_lossy().replace('\\', "/")).filter(|it| !it.is_empty())
    }

    fn git(&self, patience: Duration) -> Result<Git, Trouble> {
        Ok(Git::apart(&self.root, &self.index, &self.objects, &[&self.theirs])?.within(patience))
    }
}

/// Settings that would have it write elsewhere, or stop over nothing. Nor does it wait for the disk: these are copies of
/// Nobi's own that go with the session, and Git for Windows would see to each object by itself.
const PLAIN: [&str; 10] = [
    "-c",
    "core.splitIndex=false",
    "-c",
    "core.untrackedCache=false",
    "-c",
    "core.safecrlf=false",
    "-c",
    "gc.auto=0",
    "-c",
    "core.fsync=none",
];

fn args<'a>(more: &[&'a str]) -> Vec<&'a str> {
    PLAIN.iter().copied().chain(more.iter().copied()).collect()
}

/// What git doesn't look at in a work tree, by names, a folder with "/" at its end: files it is told to ignore, and
/// repositories inside this one.
#[derive(Debug, Clone, Default, PartialEq)]
struct Unseen(HashSet<String>);

impl Unseen {
    fn of(git: &Git) -> Result<Self, Why> {
        let ignored =
            git.list(&args(&["ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory"]))?;
        let others = git.list(&args(&["ls-files", "-z", "--others", "--exclude-standard"]))?;
        Ok(Self(ignored.into_iter().chain(others.into_iter().filter(|name| name.ends_with('/'))).collect()))
    }

    fn has(&self, name: &str) -> bool {
        let above = name.match_indices('/').map(|(at, _)| &name[..=at]);
        self.0.contains(name) || above.into_iter().any(|folder| self.0.contains(folder))
    }
}

/// Files the user has told git to take for unchanged (`--assume-unchanged`, `--skip-worktree`) are looked at like any
/// other: in Nobi's own index alone.
fn sees_all(git: &Git, root: &Path) -> Result<(), Why> {
    let all = git.list(&args(&["ls-files", "-v", "-z"]))?;
    let marked = all
        .iter()
        .filter_map(|one| one.split_once(' '))
        .filter(|(mark, _)| *mark == "S" || mark.chars().all(|c| c.is_ascii_lowercase()));
    // What a sparse checkout leaves out isn't there, and isn't gone.
    let names: Vec<&str> =
        marked.map(|(_, name)| name).filter(|name| root.join(name).symlink_metadata().is_ok()).collect();
    for some in names.chunks(100) {
        for no in ["--no-assume-unchanged", "--no-skip-worktree"] {
            let mut ask = args(&["update-index", no, "--"]);
            ask.extend(some);
            git.bytes(&ask)?;
        }
    }
    Ok(())
}

/// The place with an index in it to begin with.
fn ready(place: &Place, patience: Duration) -> Result<Git, Why> {
    std::fs::create_dir_all(&place.objects).map_err(|_| Why::Failed)?;
    let is_new = !place.index.exists();
    if is_new {
        // What git knows of the files' times comes along, and only what is another since is read. A new repository has none.
        let _ = std::fs::copy(&place.first, &place.index);
    }
    // Left by one that was stopped halfway: whoever comes here has the place to itself.
    let _ = std::fs::remove_file(place.index.with_extension("lock"));
    let git = place.git(patience)?;
    if is_new {
        sees_all(&git, &place.root)?;
    }
    Ok(git)
}

/// Takes the work tree as it is now, without what was `unseen` as the turn began: a file that git was told to ignore then
/// is none of the turn's, whatever becomes of `.gitignore`. Also says how much was new in it, in bytes.
fn take(place: &Place, git: &Git, unseen: &Unseen) -> Result<(Snap, u64), Why> {
    let ours = place.ours();
    let list = args(&["ls-files", "-z", "--others", "--modified", "--exclude-standard"]);
    let is_ours = |name: &String| {
        ours.as_ref().is_some_and(|ours| name.strip_prefix(ours.as_str()).is_some_and(|rest| rest.starts_with('/')))
    };
    let looks = || git.list(&list).map(|names| names.into_iter().filter(|name| !is_ours(name)).collect::<Vec<_>>());
    let others = looks()?;
    let filtered = filtered(git, &others)?;
    let (mut large, mut much) = (Vec::new(), 0);
    let mut without: Vec<String> = ours.iter().map(|ours| format!(":(top,exclude,literal){ours}")).collect();
    let (mut seen, mut small) = (HashSet::new(), Vec::new());
    for name in others.iter().filter(|name| seen.insert(name.as_str())) {
        // A repository inside this one that isn't part of it: its files are its own.
        if name.ends_with('/') || unseen.has(name) {
            without.push(format!(":(top,exclude,literal){name}"));
            continue;
        }
        // A link counts for itself.
        let Ok(meta) = std::fs::symlink_metadata(place.root.join(name)) else { continue };
        if !meta.is_file() {
            continue;
        }
        if meta.len() > LARGE || filtered.contains(name) {
            let at = meta.modified().ok().and_then(|at| at.duration_since(UNIX_EPOCH).ok());
            large.push((
                name.clone(),
                meta.len(),
                at.map_or(0, |at| u64::try_from(at.as_millis()).unwrap_or(u64::MAX)),
            ));
        } else {
            much += meta.len();
            small.push(name.as_str());
        }
    }
    if much > MOST_AT_ONCE || large.len() > MOST_FILES {
        return Err(Why::TooMuch);
    }
    at_once::take(git, &place.root, &small)?;
    large.sort();
    without.extend(large.iter().map(|(name, ..)| format!(":(top,exclude,literal){name}")));
    let mut add = args(&["add", "--all", "--ignore-errors", "--", "."]);
    add.extend(without.iter().map(String::as_str));
    let mut missed = Vec::new();
    match git.bytes(&add) {
        Ok(_) => {}
        // Files it couldn't read, or something worse: whatever isn't in it now is told by name.
        Err(Trouble::Said(why)) => {
            let known: HashSet<&str> = large.iter().map(|(name, ..)| name.as_str()).collect();
            let left = looks()?;
            let is_missed = |name: &String| !name.ends_with('/') && !known.contains(name.as_str()) && !unseen.has(name);
            missed = left.into_iter().filter(is_missed).collect();
            missed.sort();
            missed.dedup();
            crate::log::line(format!("snap: {} files couldn't be taken: {why}", missed.len()));
            if missed.is_empty() || missed.len() > MOST_MISSED {
                return Err(Why::Failed);
            }
        }
        Err(other) => return Err(other.into()),
    }
    let tree = git.say(&args(&["write-tree", "--missing-ok"]))?;
    Ok((Snap { tree, large, missed }, much))
}

/// Those of `names` that git has otherwise than they lie there: they go through a filter on their way in and out. With
/// the filter switched off, as it is here, what git has of them is nothing one could compare them with, or write back.
fn filtered(git: &Git, names: &[String]) -> Result<HashSet<String>, Why> {
    let mut found = HashSet::new();
    if !git.has_filters() {
        return Ok(found);
    }
    if names.len() > MOST_ASKED {
        return Err(Why::TooMuch);
    }
    for some in names.chunks(100) {
        let mut ask = vec!["check-attr", "-z", "filter", "--"];
        ask.extend(some.iter().map(String::as_str));
        // A name, "filter", and what it says.
        let said = git.list(&ask)?;
        let has = said.as_chunks::<3>().0.iter().filter(|one| one[2] != "unspecified" && one[2] != "unset");
        found.extend(has.map(|one| one[0].clone()));
    }
    Ok(found)
}

/// A file that is another than before.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct File {
    pub file: String,
    pub created: bool,
    pub gone: bool,
    pub added: u32,
    pub removed: u32,
    /// It has no lines.
    pub binary: bool,
    /// Its lines as in any diff, from the first `@@` on.
    pub diff: String,
    pub cut: bool,
    /// It can be put back as it was: a file git has whole.
    pub back: bool,
}

/// What lies between two trees: the files, and how many more there are.
fn between(place: &Place, git: &Git, from: &Snap, to: &Snap, unseen: &Unseen) -> Result<(Vec<File>, usize), Why> {
    let (mut files, _) = all_between(place, git, from, to, unseen)?;
    let more = files.len().saturating_sub(MOST_FILES);
    files.truncate(MOST_FILES);
    with_diffs(git, (&from.tree, &to.tree), &mut files)?;
    Ok((files, more))
}

/// Asks git what is another between two trees.
fn compare(more: &[&str], (from, to): (&str, &str)) -> Vec<String> {
    let mut all: Vec<&str> = vec!["--literal-pathspecs", "-c", "core.quotePath=false"];
    all.extend(args(&["diff-tree", "-r", "--no-renames", "--no-ext-diff", "--no-textconv"]));
    all.extend(more);
    all.extend([from, to]);
    all.into_iter().map(str::to_string).collect()
}

/// All of the files between two trees, by their names and without their diffs, and git's own line for each: ":100644
/// 100644 <before> <after> M", then the name. One that was there `before` though the first of them has none of it (too
/// large, not readable, or `unseen`) isn't new, and there is nothing to put back.
fn all_between(
    place: &Place,
    git: &Git,
    from: &Snap,
    to: &Snap,
    unseen: &Unseen,
) -> Result<(Vec<File>, Vec<String>), Why> {
    if from == to {
        return Ok((Vec::new(), Vec::new()));
    }
    let trees = (from.tree.as_str(), to.tree.as_str());
    let raw = git.list(&compare(&["-z", "--raw"], trees))?;
    let counts = git.list(&compare(&["-z", "--numstat"], trees))?;
    let mut lines = HashMap::new();
    for one in &counts {
        let mut parts = one.splitn(3, '\t');
        if let (Some(added), Some(removed), Some(name)) = (parts.next(), parts.next(), parts.next()) {
            lines.insert(name, (added.parse::<u32>().ok(), removed.parse::<u32>().ok()));
        }
    }
    let mut files: Vec<File> = Vec::new();
    for pair in raw.as_chunks::<2>().0 {
        let (kind, name) = (pair[0].rsplit(' ').next().unwrap_or_default(), pair[1].as_str());
        let (added, removed) = lines.get(name).copied().unwrap_or((Some(0), Some(0)));
        let was = || {
            from.large.iter().any(|(one, ..)| one == name)
                || from.missed.iter().any(|one| one == name)
                || unseen.has(name)
        };
        if kind == "A" && was() {
            // Its lines would all count as new.
            files.push(File { file: name.to_string(), binary: true, ..File::default() });
            continue;
        }
        files.push(File {
            file: name.to_string(),
            created: kind == "A",
            gone: kind == "D",
            added: added.unwrap_or(0),
            removed: removed.unwrap_or(0),
            binary: added.is_none(),
            diff: String::new(),
            cut: false,
            back: [0, 1].iter().all(|n| pair[0].split(' ').nth(*n).is_some_and(is_file_or_none)),
        });
    }
    let large =
        |snap: &Snap| snap.large.iter().map(|(name, len, at)| (name.clone(), (*len, *at))).collect::<HashMap<_, _>>();
    let (before, after) = (large(from), large(to));
    let names: HashSet<_> =
        before.keys().chain(after.keys()).filter(|name| before.get(*name) != after.get(*name)).collect();
    // What git has of one that goes through a filter is not what lay in the folder.
    let changed: Vec<String> = files.iter().map(|one| one.file.clone()).collect();
    let filtered = filtered(git, &changed)?;
    for one in files.iter_mut().filter(|one| filtered.contains(&one.file)) {
        (one.binary, one.back, one.added, one.removed) = (true, false, 0, 0);
    }
    for name in names {
        let there = files.iter().any(|one| one.file == *name);
        if !there {
            let is = std::fs::symlink_metadata(place.root.join(name)).is_ok();
            let was = || git.say(&["--literal-pathspecs", "ls-tree", "--name-only", &from.tree, "--", name]);
            files.push(File {
                file: name.clone(),
                created: is && !before.contains_key(name) && was()?.is_empty(),
                gone: !is,
                added: 0,
                removed: 0,
                binary: true,
                diff: String::new(),
                cut: false,
                back: false,
            });
        }
    }
    files.sort_by(|a, b| a.file.cmp(&b.file));
    Ok((files, raw))
}

/// Puts the diffs to the first of `files` that have one worth a look.
fn with_diffs(git: &Git, trees: (&str, &str), files: &mut [File]) -> Result<(), Why> {
    let lines = |one: &File| one.added.saturating_add(one.removed);
    let shown = |one: &&File| !one.binary && (1..=LONG).contains(&lines(one));
    let names: Vec<String> = files.iter().filter(shown).take(MOST_DIFFS).map(|one| one.file.clone()).collect();
    if !names.is_empty() {
        let mut ask = compare(&["-p", "-U3", "--no-color"], trees);
        ask.push("--".into());
        ask.extend(names);
        put_diffs(files, &String::from_utf8_lossy(&git.bytes(&ask)?));
    }
    for one in files.iter_mut().filter(|one| one.diff.is_empty() && !one.binary && lines(one) > 0) {
        one.cut = true;
    }
    Ok(())
}

/// A mode in git's own list: of a file, or of none. Not of a link, nor of a repository inside this one.
fn is_file_or_none(mode: &str) -> bool {
    matches!(mode.trim_start_matches(':'), "100644" | "100755" | "000000")
}

/// Puts each part of `patch` to its file: no line of a file begins as a part's head does. One whose name git puts in
/// quotes goes without.
fn put_diffs(files: &mut [File], patch: &str) {
    let heads: HashMap<String, usize> =
        files.iter().enumerate().map(|(n, one)| (format!("diff --git a/{0} b/{0}", one.file), n)).collect();
    let mut at: Option<usize> = None;
    let mut inside = false;
    for line in patch.lines() {
        if line.starts_with("diff --git ") {
            inside = false;
            at = heads.get(line).copied();
            continue;
        }
        inside |= line.starts_with("@@ ");
        // "\ No newline at end of file".
        if line.starts_with('\\') {
            continue;
        }
        let Some(one) = at.filter(|_| inside).map(|at| &mut files[at]) else { continue };
        if one.diff.len() + line.len() > DIFF {
            one.cut = true;
            continue;
        }
        if !one.cut {
            if !one.diff.is_empty() {
                one.diff.push('\n');
            }
            one.diff.push_str(line);
        }
    }
}

// ── A part of a file ──────────────────────────────────────────────────────────

/// One stretch of a file's change: these lines of what was there before, and what the turn made of them.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Part {
    was: Range<usize>,
    now: Range<usize>,
}

/// A diff without its lines: enough to know its parts by.
fn heads(diff: &str) -> String {
    diff.lines().filter(|line| line.starts_with("@@ ")).map(|line| format!("{line}\n")).collect()
}

/// The parts of a diff, by the heads its reader sees: `@@ -12,3 +12,5 @@`.
fn parts_in(diff: &str) -> Vec<Part> {
    let lines = |said: &str| -> Option<Range<usize>> {
        let (from, long) = said.get(1..)?.split_once(',').unwrap_or((said.get(1..)?, "1"));
        let (from, long): (usize, usize) = (from.parse().ok()?, long.parse().ok()?);
        // Of no lines it names the one before them.
        let from = if long == 0 { from } else { from.checked_sub(1)? };
        Some(from..from + long)
    };
    let part = |head: &str| {
        let mut words = head.split(' ').skip(1);
        Some(Part { was: lines(words.next()?)?, now: lines(words.next()?)? })
    };
    diff.lines().filter(|line| line.starts_with("@@ ")).filter_map(part).collect()
}

/// What a file is with some parts of its change taken back: `now` with the lines `was` had there.
fn without(was: &[u8], now: &[u8], parts: &[Part], gone: &BTreeSet<usize>) -> Option<Vec<u8>> {
    let lines =
        |text: &'_ [u8]| -> Vec<Vec<u8>> { text.split_inclusive(|c| *c == b'\n').map(<[u8]>::to_vec).collect() };
    let (was, now) = (lines(was), lines(now));
    let (mut out, mut at) = (Vec::with_capacity(now.len()), 0);
    for part in gone.iter().map(|n| parts.get(*n)) {
        let part = part?;
        out.extend_from_slice(now.get(at..part.now.start)?);
        out.extend_from_slice(was.get(part.was.clone())?);
        at = part.now.end;
    }
    out.extend_from_slice(now.get(at..)?);
    Some(out.concat())
}

/// A file in a tree: its mode, and what it holds.
type Entry = Option<(String, String)>;

fn entry(git: &Git, tree: &str, name: &str) -> Option<Entry> {
    let line = git.list(&["--literal-pathspecs", "ls-tree", "-z", tree, "--", name]).ok()?;
    let Some(line) = line.first() else { return Some(None) };
    let mut parts = line.split('\t').next()?.split(' ');
    let (mode, _, object) = (parts.next()?, parts.next()?, parts.next()?);
    Some(Some((mode.to_string(), object.to_string())))
}

/// The file as the turn left it, without these parts of its change; kept beside the rest of what Nobi has of the folder.
fn parted(git: &Git, place: &Place, file: &File, (start, end): (&str, &str), gone: &BTreeSet<usize>) -> Option<Entry> {
    let (was, now) = (entry(git, start, &file.file)?, entry(git, end, &file.file)??);
    if gone.is_empty() {
        return Some(Some(now));
    }
    let (mode, _) = was.clone()?;
    let bytes = |object: &str| git.bytes(&["cat-file", "blob", object]).ok();
    let text = without(&bytes(&was?.1)?, &bytes(&now.1)?, &parts_in(&file.diff), gone)?;
    let beside = place.objects.join(format!("part-{}", now_ms()));
    std::fs::write(&beside, text).ok()?;
    // As it is, whatever the repository has files go through.
    let object = git.say(&["hash-object", "-w", "--no-filters", "--", &beside.to_string_lossy()]);
    let _ = std::fs::remove_file(&beside);
    let mode = if now.0 == mode { mode } else { now.0 };
    Some(Some((mode, object.ok()?)))
}

// ── The turns ─────────────────────────────────────────────────────────────────

/// A session's turn.
struct Turn {
    place: Arc<Place>,
    began: u64,
    /// None while it is being taken.
    start: Option<Result<Snap, Why>>,
    /// What git didn't look at then.
    unseen: Unseen,
    /// When it was over.
    over: Option<u64>,
    end: Option<Snap>,
    /// What was told of it: only these can be put back.
    files: Vec<File>,
    /// Of a file that went back in parts: which of them (`parts_in`).
    parts: HashMap<String, BTreeSet<usize>>,
    /// Files that the session's turns before this one have changed here.
    earlier: BTreeSet<String>,
    /// The commit and the tree that the first of them began with: what was another by then, somebody else has changed.
    first: Option<(String, String)>,
}

impl Turn {
    /// All that the session has changed in this folder.
    fn of_the_session(&self) -> BTreeSet<String> {
        self.earlier.iter().cloned().chain(self.files.iter().map(|file| file.file.clone())).collect()
    }
}

/// What Nobi has of one work tree. Whoever takes it or looks into it holds this: two at once would write one index.
#[derive(Default)]
struct Kept {
    /// So much was written there, in bytes, at most.
    much: u64,
    /// It was too much once: it is left alone.
    alone: bool,
    /// What git didn't look at as the last turn began here.
    unseen: Unseen,
    /// The folder of Nobi's with all of it.
    at: Option<PathBuf>,
}

#[derive(Default)]
struct Turns {
    turns: Mutex<HashMap<String, Turn>>,
    places: Mutex<HashMap<PathBuf, Arc<Mutex<Kept>>>>,
    /// The places of which somebody has a picture before them (`Picture`).
    pictures: Mutex<Vec<Weak<Place>>>,
}

static TURNS: LazyLock<Turns> = LazyLock::new(Turns::default);

fn held<T>(lock: &Mutex<T>) -> MutexGuard<'_, T> {
    lock.lock().unwrap_or_else(PoisonError::into_inner)
}

/// What a turn changed, as the island is told.
#[derive(Debug, Default, Clone, PartialEq, Serialize)]
pub struct Turned {
    /// The work tree's folder, "" where there is none: the files' names begin there.
    pub root: String,
    pub files: Vec<File>,
    /// So many more were changed.
    pub more: usize,
    /// Stands for the content the turn left. None: nobody knows, and `why` says why not.
    pub print: Option<String>,
    /// "none": no repository, "much": too large, "failed", "off": it is switched off.
    pub why: Option<&'static str>,
    /// Another session worked in the same folder meanwhile: whose change is whose nobody can tell.
    pub shared: bool,
    /// Files known by their size and time only.
    pub large: usize,
    /// Files nobody could read: what happened to them isn't in it.
    pub missed: usize,
}

/// The folder now, beside what the turn left.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize)]
pub struct Now {
    /// None: nobody knows.
    pub same: Option<bool>,
    /// So many files are others since.
    pub files: usize,
    pub print: Option<String>,
}

/// What came of putting files back.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize)]
pub struct Given {
    pub done: Vec<String>,
    /// Left as they are: somebody has written to them since, or they couldn't be written.
    pub left: Vec<String>,
}

fn word(why: Why) -> &'static str {
    match why {
        Why::NoRepository => "none",
        Why::TooMuch => "much",
        Why::Failed => "failed",
    }
}

impl Turns {
    fn place(&self, root: &Path) -> Arc<Mutex<Kept>> {
        held(&self.places).entry(root.to_path_buf()).or_default().clone()
    }

    /// The git of a place that is held. None for one that was too much.
    fn open(place: &Place, kept: &mut Kept) -> Result<Git, Why> {
        if kept.alone {
            return Err(Why::TooMuch);
        }
        kept.at = place.index.parent().map(Path::to_path_buf);
        ready(place, PATIENCE)
    }

    /// `take`, for a place that is held. One that was too much is left alone from then on.
    fn take(place: &Place, git: &Git, kept: &mut Kept) -> Result<Snap, Why> {
        let taken = take(place, git, &kept.unseen);
        match &taken {
            Ok((_, much)) => kept.much += much,
            Err(Why::TooMuch) => {
                kept.alone = true;
                crate::log::line("snap: a folder is too large to be looked at after every turn");
                let _ = place.index.parent().map(std::fs::remove_dir_all);
            }
            Err(_) => {}
        }
        taken.map(|(snap, _)| snap)
    }

    /// A turn of `session` begins in `cwd`. False when there is nothing to take.
    fn begins(&self, session: &str, cwd: &Path, store: &Path) -> bool {
        let Some(tree) = Tree::around(cwd) else {
            held(&self.turns).remove(session);
            return false;
        };
        let place = Arc::new(Place::of(&tree, store));
        let head = tree.head();
        {
            let mut turns = held(&self.turns);
            if turns.len() >= MOST_SESSIONS && !turns.contains_key(session) {
                let oldest = turns.iter().min_by_key(|(_, turn)| (turn.over.is_none(), turn.began));
                if let Some(oldest) = oldest.map(|(id, _)| id.clone()) {
                    turns.remove(&oldest);
                }
            }
            let last = turns.remove(session).filter(|last| last.place.root == place.root);
            let turn = Turn {
                place: place.clone(),
                began: now_ms(),
                start: None,
                unseen: Unseen::default(),
                over: None,
                end: None,
                files: Vec::new(),
                parts: HashMap::new(),
                earlier: last.as_ref().map(Turn::of_the_session).unwrap_or_default(),
                first: last.and_then(|last| last.first),
            };
            turns.insert(session.to_string(), turn);
        }
        let kept = self.place(&place.root);
        let mut kept = held(&kept);
        // Room is made between two turns only: what one of them began with must stay.
        let busy = || {
            let turns = held(&self.turns);
            turns.iter().any(|(id, turn)| id != session && turn.place.root == place.root && turn.over.is_none())
        };
        if kept.much > MOST_IN_ALL && !busy() && !self.is_looked_at(&place.root) {
            let _ = place.index.parent().map(std::fs::remove_dir_all);
            kept.much = 0;
        }
        // Another one that is under way there began with what it saw.
        let start = Self::open(&place, &mut kept).and_then(|git| {
            let unseen = Unseen::of(&git)?;
            if !busy() {
                kept.unseen = unseen.clone();
            }
            Ok((Self::take(&place, &git, &mut kept)?, unseen))
        });
        if matches!(start, Err(Why::TooMuch)) && !kept.alone {
            // Already the list of its files takes too long.
            kept.alone = true;
            let _ = place.index.parent().map(std::fs::remove_dir_all);
        }
        let taken = start.is_ok();
        if let Some(turn) = held(&self.turns).get_mut(session).filter(|turn| Arc::ptr_eq(&turn.place, &place)) {
            turn.unseen = start.as_ref().map(|(_, unseen)| unseen.clone()).unwrap_or_default();
            if let (None, Ok((snap, _)), Some(head)) = (&turn.first, &start, head) {
                turn.first = Some((head, snap.tree.clone()));
            }
            turn.start = Some(start.map(|(snap, _)| snap));
        }
        taken
    }

    /// The turn is over: what it changed.
    fn ends(&self, session: &str) -> Turned {
        // It may have been a short one: its beginning is still being taken.
        let until = Instant::now() + PATIENCE * 3;
        let (place, start, unseen, began) = loop {
            let turns = held(&self.turns);
            let Some(turn) = turns.get(session) else { return Turned { why: Some("none"), ..Turned::default() } };
            if let Some(start) = turn.start.clone() {
                break (turn.place.clone(), start, turn.unseen.clone(), turn.began);
            }
            drop(turns);
            if Instant::now() > until {
                return Turned { why: Some("much"), ..Turned::default() };
            }
            std::thread::sleep(Duration::from_millis(20));
        };
        let root = place.root.to_string_lossy().into_owned();
        let mut turned = Turned { root, ..Turned::default() };
        let kept = self.place(&place.root);
        let mut kept = held(&kept);
        let git = Self::open(&place, &mut kept);
        let end = git.as_ref().map_err(|why| *why).and_then(|git| Self::take(&place, git, &mut kept));
        let told = match (&start, &end, &git) {
            (Ok(start), Ok(end), Ok(git)) => between(&place, git, start, end, &unseen),
            (Err(why), ..) | (_, Err(why), _) | (.., Err(why)) => Err(*why),
        };
        let now = now_ms();
        let mut turns = held(&self.turns);
        turned.shared = turns.iter().any(|(id, other)| {
            id != session
                && other.place.root == place.root
                && other.over.is_none_or(|over| over >= began)
                && other.began <= now
        });
        match told {
            Ok((files, more)) => (turned.files, turned.more) = (files, more),
            Err(why) => turned.why = Some(word(why)),
        }
        if let Ok(end) = &end {
            (turned.print, turned.large, turned.missed) = (Some(end.print()), end.large.len(), end.missed.len());
        }
        if let Some(turn) = turns.get_mut(session).filter(|turn| turn.began == began) {
            turn.over = Some(now);
            turn.end = end.ok();
            turn.files = turned.files.iter().map(|file| File { diff: heads(&file.diff), ..file.clone() }).collect();
        }
        turned
    }

    /// The place of a turn that is over, and how it began and ended.
    fn over(&self, session: &str) -> Option<(Arc<Place>, Option<Snap>, Snap)> {
        let turns = held(&self.turns);
        let turn = turns.get(session).filter(|turn| turn.over.is_some())?;
        Some((turn.place.clone(), turn.start.clone()?.ok(), turn.end.clone()?))
    }

    /// Whether the folder still is as the turn left it.
    fn now(&self, session: &str) -> Now {
        let Some((place, _, end)) = self.over(session) else { return Now::default() };
        let kept = self.place(&place.root);
        let mut kept = held(&kept);
        let Ok(git) = Self::open(&place, &mut kept) else { return Now::default() };
        let Ok(now) = Self::take(&place, &git, &mut kept) else { return Now::default() };
        let print = Some(now.print());
        if now == end {
            return Now { same: Some(true), files: 0, print };
        }
        let files = between(&place, &git, &end, &now, &kept.unseen).map_or(0, |(files, more)| files.len() + more);
        Now { same: Some(false), files, print }
    }

    /// Stands for the content of the folder at this moment of a turn. None: nobody can tell. That it took too long here is
    /// nothing to give the folder up for: whatever has just run may still be at work.
    fn mark(&self, session: &str) -> Option<String> {
        let place = held(&self.turns).get(session).map(|turn| turn.place.clone())?;
        let kept = self.place(&place.root);
        let mut kept = held(&kept);
        if kept.alone || kept.at.is_none() {
            return None;
        }
        let git = ready(&place, PATIENCE / 2).ok()?;
        let (snap, much) = take(&place, &git, &kept.unseen).ok()?;
        kept.much += much;
        Some(snap.print())
    }

    /// The session is over: its turn is forgotten, and with it what was kept of every folder that none is left of.
    fn forget(&self, session: &str) {
        held(&self.turns).remove(session);
        let places: Vec<_> = held(&self.places).iter().map(|(root, kept)| (root.clone(), kept.clone())).collect();
        for (root, kept) in places {
            // Whoever looks into it now goes on; the next one that ends takes it along.
            let Ok(mut kept) = kept.try_lock() else { continue };
            let turns = held(&self.turns);
            if turns.values().any(|turn| turn.place.root == root) || self.is_looked_at(&root) {
                continue;
            }
            if let Some(folder) = kept.at.take() {
                let _ = std::fs::remove_dir_all(folder);
                (kept.much, kept.alone) = (0, false);
            }
        }
    }

    fn is_looked_at(&self, root: &Path) -> bool {
        held(&self.pictures).iter().filter_map(Weak::upgrade).any(|place| place.root == root)
    }

    /// Of a turn that is over the files that are there and whose names say that they are pictures (`is`), and whether the
    /// turn found one there; with the folder they are in.
    fn pictures(&self, session: &str, is: impl Fn(&str) -> bool) -> (PathBuf, Vec<(String, bool)>) {
        let turns = held(&self.turns);
        let Some(turn) = turns.get(session).filter(|turn| turn.over.is_some()) else { return Default::default() };
        let its = turn.files.iter().filter(|file| !file.gone && is(&file.file));
        // What git hasn't whole (a large one) nobody has as it was.
        (turn.place.root.clone(), its.map(|file| (file.file.clone(), !file.created && file.back)).collect())
    }

    /// What is in such a file, as the turn left it or as it was `before`: at most so many bytes.
    fn picture(&self, session: &str, name: &str, before: bool, most: u64) -> Result<Vec<u8>, No> {
        let (place, start, end) = self.over(session).ok_or(No::Gone)?;
        let snap = if before { start.ok_or(No::Gone)? } else { end };
        let kept = self.place(&place.root);
        let mut kept = held(&kept);
        let git = Self::open(&place, &mut kept).map_err(|_| No::Gone)?;
        // A large one is known by its name only: how it was before nobody has, and how it is its folder says.
        let (mode, object) = entry(&git, &snap.tree, name).flatten().ok_or(No::Gone)?;
        if !mode.starts_with("100") {
            return Err(No::Broken);
        }
        let size =
            git.say(&["cat-file", "-s", &object]).ok().and_then(|size| size.parse::<u64>().ok()).ok_or(No::Gone)?;
        if size > most {
            return Err(No::Large);
        }
        git.bytes(&["cat-file", "blob", &object]).map_err(|_| No::Gone)
    }

    /// Brings what a linked work tree has of its own into the project's own folder, or, with `back`, takes it out again:
    /// file by file, and only where that folder has a file as it was where the two parted. Nothing is committed, and no
    /// branch knows of it. None when `cwd` is in no linked work tree.
    fn bring(&self, cwd: &Path, back: bool, store: &Path) -> Option<Given> {
        let tree = Tree::around(cwd)?;
        let home = Tree::around(&tree.main()?).filter(|home| home.root != tree.root)?;
        let (made, objects, theirs) = self.tree_of(&tree, store)?;
        let place = Place::of(&home, store);
        let kept = self.place(&place.root);
        let _kept = held(&kept);
        std::fs::create_dir_all(&place.objects).ok()?;
        let git = Git::at(&place.root).ok()?.within(PATIENCE);
        let git = git.aside(&place.index, &place.objects, &[&theirs, &objects]);
        let parted = git.say(&["merge-base", &tree.head()?, &home.head()?]).ok()?;
        let raw = git.list(&["diff-tree", "-r", "--no-renames", "-z", "--raw", &parted, &made]).ok()?;
        let changed: Vec<(bool, String)> = raw
            .as_chunks::<2>()
            .0
            .iter()
            .map(|pair| {
                ([0, 1].iter().all(|n| pair[0].split(' ').nth(*n).is_some_and(is_file_or_none)), pair[1].clone())
            })
            .collect();
        let names: Vec<String> = changed.iter().map(|(_, name)| name.clone()).collect();
        let filtered = filtered(&git, &names).ok()?;
        let (from, to) = if back { (&made, &parted) } else { (&parted, &made) };
        let mut given = Given::default();
        for (plain, name) in changed {
            let can = plain && !filtered.contains(&name);
            // One that is there already as it should be is done as well.
            let done = can
                && (put(&git, &place.root, &name, from, to).is_some()
                    || put(&git, &place.root, &name, to, to).is_some());
            if done { &mut given.done } else { &mut given.left }.push(name);
        }
        crate::log::line(format!(
            "snap: {} files brought over, {} left as they are",
            given.done.len(),
            given.left.len()
        ));
        Some(given)
    }

    fn changed_by(&self, session: &str) -> (Vec<String>, Vec<String>) {
        let changed: Vec<String> = held(&self.turns)
            .get(session)
            .map(|turn| turn.files.iter().map(|file| file.file.clone()).collect())
            .unwrap_or_default();
        let Some((place, start, end)) = self.over(session) else { return (changed, Vec::new()) };
        let kept = self.place(&place.root);
        let _kept = held(&kept);
        let git = place.git(PATIENCE).ok();
        let scripts = |snap: Option<&Snap>, file: &str| {
            let text = git.as_ref()?.bytes(&["cat-file", "blob", &format!("{}:{file}", snap?.tree)]).ok()?;
            let package: serde_json::Value = serde_json::from_slice(&text).ok()?;
            Some(package["scripts"].clone())
        };
        let packages = changed.iter().filter(|file| file.rsplit('/').next() == Some("package.json"));
        // What can't be read may well be another.
        let others = packages.filter(|file| {
            let now = scripts(Some(&end), file);
            now.is_none() || now != scripts(start.as_ref(), file)
        });
        let others = others.cloned().collect();
        (changed, others)
    }

    fn tree_of(&self, tree: &Tree, store: &Path) -> Option<(String, PathBuf, PathBuf)> {
        let place = Place::of(tree, store);
        let kept = self.place(&place.root);
        let mut kept = held(&kept);
        let git = Self::open(&place, &mut kept).ok()?;
        let snap = Self::take(&place, &git, &mut kept).ok()?;
        Some((snap.tree, place.objects, place.theirs))
    }

    /// Puts files back as they were before the turn, or, with `again`, as the turn left them. Never over anything that
    /// was written since: a file must be as the other of the two has it.
    fn give(&self, session: &str, names: &[String], again: bool) -> Given {
        let mut given = Given::default();
        let told: HashMap<String, (File, BTreeSet<usize>)> = held(&self.turns)
            .get(session)
            .map(|turn| {
                let of = |file: &File| turn.parts.get(&file.file).cloned().unwrap_or_default();
                turn.files.iter().filter(|it| it.back).map(|it| (it.file.clone(), (it.clone(), of(it)))).collect()
            })
            .unwrap_or_default();
        let Some((place, Some(start), end)) = self.over(session) else {
            return Given { left: names.to_vec(), ..given };
        };
        let kept = self.place(&place.root);
        let _kept = held(&kept);
        let (from, to) = if again { (&start.tree, &end.tree) } else { (&end.tree, &start.tree) };
        let git = place.git(PATIENCE).ok();
        let began = held(&self.turns).get(session).map_or(0, |turn| turn.began);
        for name in names {
            let is = |git: &Git, (file, gone): &(File, BTreeSet<usize>)| {
                // Whatever else is known: one that goes has come since the turn began.
                if file.created && !again && !came_since(&place.root.join(name), began) {
                    return None;
                }
                if gone.is_empty() {
                    return put(git, &place.root, name, from, to);
                }
                // A part of it went back before.
                let was = parted(git, &place, file, (&start.tree, &end.tree), gone)?;
                put_entry(git, &place.root, name, was, entry(git, to, name)?)
            };
            let done = told.get(name).zip(git.as_ref()).is_some_and(|(file, git)| is(git, file).is_some());
            if done {
                if let Some(turn) = held(&self.turns).get_mut(session) {
                    turn.parts.remove(name);
                }
            }
            if done { &mut given.done } else { &mut given.left }.push(name.clone());
        }
        crate::log::line(format!("snap: {} files put back, {} left as they are", given.done.len(), given.left.len()));
        given
    }

    /// The same for one part of a file's change, the `n`th of those its diff shows. False when the file isn't as Nobi
    /// knows it: somebody has written to it since.
    fn give_part(&self, session: &str, name: &str, n: usize, again: bool) -> bool {
        let told = held(&self.turns).get(session).and_then(|turn| {
            let file = turn.files.iter().find(|file| file.file == name && file.back && !file.cut && !file.binary)?;
            Some((file.clone(), turn.parts.get(name).cloned().unwrap_or_default()))
        });
        let (Some((file, gone)), Some((place, Some(start), end))) = (told, self.over(session)) else { return false };
        let mut then = gone.clone();
        let is_new = if again { then.remove(&n) } else { n < parts_in(&file.diff).len() && then.insert(n) };
        if !is_new || file.created || file.gone {
            return false;
        }
        let kept = self.place(&place.root);
        let _kept = held(&kept);
        let trees = (start.tree.as_str(), end.tree.as_str());
        let done = place.git(PATIENCE).ok().and_then(|git| {
            let (was, will) = (parted(&git, &place, &file, trees, &gone)?, parted(&git, &place, &file, trees, &then)?);
            put_entry(&git, &place.root, name, was, will)
        });
        if done.is_some() {
            if let Some(turn) = held(&self.turns).get_mut(session) {
                turn.parts.insert(name.into(), then);
            }
        }
        done.is_some()
    }
}

/// Writes the file `name` below `at` as the tree `to` has it, if it is as `from` has it. None when it isn't, or can't be
/// written.
fn put(git: &Git, at: &Path, name: &str, from: &str, to: &str) -> Option<()> {
    put_entry(git, at, name, entry(git, from, name)?, entry(git, to, name)?)
}

/// Whether a file has come to lie there, or was touched, after this moment. What an archive says of its times is no
/// matter: the system's own word counts.
pub(crate) fn came_since(path: &Path, moment: u64) -> bool {
    let Ok(meta) = std::fs::symlink_metadata(path) else { return true };
    #[cfg(unix)]
    let at = u64::try_from(std::os::unix::fs::MetadataExt::ctime(&meta)).unwrap_or(0).saturating_add(1) * 1000;
    #[cfg(not(unix))]
    let at = {
        let ms = |at: std::io::Result<std::time::SystemTime>| {
            at.ok()
                .and_then(|at| at.duration_since(UNIX_EPOCH).ok())
                .map_or(0, |at| u64::try_from(at.as_millis()).unwrap_or(0))
        };
        ms(meta.created()).max(ms(meta.modified())).saturating_add(1000)
    };
    at >= moment
}

/// A file beside `path`, for `text` until it takes its place; for its owner alone where there is one already, whose
/// rights it gets afterwards.
fn write_beside(path: &Path, text: &[u8], alone: bool) -> std::io::Result<()> {
    use std::io::Write;
    let mut how = std::fs::OpenOptions::new();
    how.write(true).create_new(true);
    #[cfg(unix)]
    if alone {
        std::os::unix::fs::OpenOptionsExt::mode(&mut how, 0o600);
    }
    let _ = alone;
    how.open(path)?.write_all(text)
}

fn put_entry(git: &Git, at: &Path, name: &str, was: Entry, will: Entry) -> Option<()> {
    let path = at.join(name);
    let root = std::fs::canonicalize(at).ok()?;
    let there = std::fs::symlink_metadata(&path);
    // It lies there byte for byte as git has it, whatever ends of lines this computer writes.
    let mut as_it_is = false;
    match (&was, &there) {
        (None, Err(why)) if why.kind() == std::io::ErrorKind::NotFound => {}
        (Some((mode, object)), Ok(meta)) if is_file_or_none(mode) && meta.is_file() => {
            // Not through a link that leads out of the folder.
            if !std::fs::canonicalize(path.parent()?).ok()?.starts_with(&root) {
                return None;
            }
            let here = path.to_string_lossy();
            as_it_is = git.say(&["hash-object", "--no-filters", "--", &here]).ok()? == *object;
            let now = || git.say(&["-c", "core.safecrlf=false", "hash-object", "--path", name, "--", &here]).ok();
            if !as_it_is && now()? != *object {
                return None;
            }
        }
        _ => return None,
    }
    if was == will {
        return Some(());
    }
    let Some((mode, object)) = will else { return std::fs::remove_file(&path).ok() };
    if !is_file_or_none(&mode) {
        return None;
    }
    // With the ends of lines this computer writes, unless the file has others.
    let text = if as_it_is {
        git.bytes(&["cat-file", "blob", &object])
    } else {
        git.bytes(&["cat-file", "--filters", "--path", name, &object])
    };
    let text = text.ok()?;
    let folder = path.parent()?;
    // Before a folder is made: what is there of the way must not lead out.
    let there_is = folder.ancestors().find(|folder| std::fs::symlink_metadata(folder).is_ok())?;
    let inside = |folder: &Path| std::fs::canonicalize(folder).is_ok_and(|real| real.starts_with(&root));
    if !inside(there_is) || std::fs::create_dir_all(folder).is_err() || !inside(folder) {
        return None;
    }
    // Beside it first: a write that stops halfway leaves the file as it was.
    let beside = folder.join(format!(".nobi-{}-{}", std::process::id(), now_ms()));
    let written = write_beside(&beside, &text, there.is_ok()).and_then(|()| {
        match &there {
            Ok(meta) => std::fs::set_permissions(&beside, rights(meta, was.as_ref().map(|(was, _)| &**was), &mode))?,
            #[cfg(unix)]
            Err(_) if mode == "100755" => {
                std::fs::set_permissions(&beside, std::os::unix::fs::PermissionsExt::from_mode(0o755))?;
            }
            Err(_) => {}
        }
        if there.is_ok() {
            return std::fs::rename(&beside, &path);
        }
        // Nothing may have come to lie there meanwhile; a disk that knows no second name for a file is taken at its word.
        match std::fs::hard_link(&beside, &path) {
            Ok(()) => std::fs::remove_file(&beside),
            Err(why) if why.kind() == std::io::ErrorKind::AlreadyExists => Err(why),
            Err(_) => std::fs::rename(&beside, &path),
        }
    });
    if written.is_err() {
        let _ = std::fs::remove_file(&beside);
    }
    written.ok()
}

/// The rights of a file that gets another content: its own, and to be run or not as git has it, where that is what
/// changed.
fn rights(meta: &std::fs::Metadata, was: Option<&str>, will: &str) -> std::fs::Permissions {
    #[allow(unused_mut)]
    let mut rights = meta.permissions();
    #[cfg(unix)]
    if was != Some(will) {
        use std::os::unix::fs::PermissionsExt;
        let mode = rights.mode();
        // Whoever may read it may run it.
        rights.set_mode(if will == "100755" { mode | ((mode & 0o444) >> 2) } else { mode & !0o111 });
    }
    let _ = (was, will);
    rights
}

/// The files the session's last turn has changed, and those `package.json` among them whose scripts are others now.
pub fn changed_by(session: &str) -> (Vec<String>, Vec<String>) {
    TURNS.changed_by(session)
}

/// A work tree as it is now, for a look at what it has in common with another (`clash.rs`): the tree git made of it, and
/// where that and the repository's own objects lie.
pub fn tree_of(tree: &Tree) -> Option<(String, PathBuf, PathBuf)> {
    TURNS.tree_of(tree, &store())
}

/// A session's work tree as it is now, for a check that is about to run in it or has: where it is, and its print.
pub fn now_of(session: &str) -> Option<(PathBuf, Option<String>)> {
    let place = held(&TURNS.turns).get(session).filter(|turn| turn.over.is_some()).map(|turn| turn.place.clone())?;
    let kept = TURNS.place(&place.root);
    let mut kept = held(&kept);
    let git = Turns::open(&place, &mut kept);
    let print = git.and_then(|git| Turns::take(&place, &git, &mut kept)).ok().map(|snap| snap.print());
    Some((place.root.clone(), print))
}

/// Another session's turn is under way in the work tree `root`.
pub fn is_busy(root: &Path, but: &str) -> bool {
    held(&TURNS.turns).iter().any(|(id, turn)| id != but && turn.place.root == root && turn.over.is_none())
}

/// What the sessions that are there still have changed in the work tree `root`, in all of their turns.
pub fn all_changed(root: &Path) -> BTreeSet<String> {
    let turns = held(&TURNS.turns);
    turns.values().filter(|turn| turn.place.root == root).flat_map(Turn::of_the_session).collect()
}

/// What the file `name` held as each session that has changed it began in the work tree `root`. None for one where that
/// isn't known, or it wasn't there.
pub fn as_it_was(root: &Path, name: &str) -> Vec<Option<Vec<u8>>> {
    let firsts: Vec<(Arc<Place>, Option<String>)> = {
        let turns = held(&TURNS.turns);
        let its = turns.values().filter(|turn| turn.place.root == root && turn.of_the_session().contains(name));
        its.map(|turn| (turn.place.clone(), turn.first.clone().map(|(_, tree)| tree))).collect()
    };
    let text = |(place, tree): (Arc<Place>, Option<String>)| {
        let kept = TURNS.place(&place.root);
        let _kept = held(&kept);
        place.git(PATIENCE).ok()?.bytes(&["cat-file", "blob", &format!("{}:{name}", tree?)]).ok()
    };
    firsts.into_iter().map(text).collect()
}

/// What `session` has changed in the work tree `root`, in all of its turns there.
pub fn changed_in(session: &str, root: &Path) -> BTreeSet<String> {
    let turns = held(&TURNS.turns);
    turns.get(session).filter(|turn| turn.place.root == root).map(Turn::of_the_session).unwrap_or_default()
}

/// Lets go of what is kept of folders that no session's turn is known of.
pub fn let_go() {
    TURNS.forget("");
}

// ── For the island ────────────────────────────────────────────────────────────

fn store() -> PathBuf {
    crate::settings::local_dir().join("turns")
}

/// Nobi ends: nothing of it stays.
pub fn end() {
    let _ = std::fs::remove_dir_all(store());
}

/// What a run before this one left is nobody's any more.
pub fn start() {
    std::thread::spawn(|| std::fs::remove_dir_all(store()));
}

/// Nothing is kept from now on.
pub fn off() {
    held(&TURNS.turns).clear();
    held(&TURNS.places).clear();
    let _ = std::fs::remove_dir_all(store());
}

/// The pictures among what the session's last turn has changed (`made.rs`).
pub fn pictures(session: &str, is: impl Fn(&str) -> bool) -> (PathBuf, Vec<(String, bool)>) {
    TURNS.pictures(session, is)
}

pub fn picture(session: &str, name: &str, before: bool, most: u64) -> Result<Vec<u8>, No> {
    TURNS.picture(session, name, before, most)
}

/// Not on one of the few threads that answer the agents.
async fn aside<T: Default + Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> T {
    tauri::async_runtime::spawn_blocking(work).await.unwrap_or_default()
}

/// A turn begins: the folder is taken as it is. False when there is nothing to take, or it is switched off. `late`: with a
/// call that is on its way already.
#[tauri::command]
pub async fn turn_begins(app: AppHandle, session: Here, cwd: Here, late: bool) -> bool {
    crate::made::begins(&session);
    let is_off = crate::current(&app).undo_days == 0;
    if is_off || cwd.is_empty() {
        held(&TURNS.turns).remove(&*session);
    }
    if cwd.is_empty() {
        return false;
    }
    aside(move || {
        crate::finish::turn_begins(&session, Path::new(&cwd), late);
        !is_off && TURNS.begins(&session, Path::new(&cwd), &store())
    })
    .await
}

/// A turn is over: what it changed.
#[tauri::command]
pub async fn turn_ends(app: AppHandle, session: Here) -> Turned {
    if crate::current(&app).undo_days == 0 {
        return Turned { why: Some("off"), ..Turned::default() };
    }
    aside(move || TURNS.ends(&session)).await
}

/// Stands for the content of the folder at this moment of a turn: a test that has just run holds for it.
#[tauri::command]
pub async fn turn_mark(session: Here) -> Option<String> {
    aside(move || TURNS.mark(&session)).await
}

/// Whether the folder still is as the session's last turn left it.
#[tauri::command]
pub async fn turn_now(session: Here) -> Now {
    aside(move || TURNS.now(&session)).await
}

/// Puts files of the last turn back as they were before it, or, with `again`, as it left them.
#[tauri::command]
pub async fn turn_restore(session: Here, files: Vec<String>, again: bool) -> Given {
    aside(move || TURNS.give(&session, &files, again)).await
}

/// Brings what a work tree of an agent's has of its own into the project's own folder, or takes it out again. None where
/// there is no such work tree.
#[tauri::command]
pub async fn tree_bring(cwd: Here, back: bool) -> Option<Given> {
    aside(move || TURNS.bring(Path::new(&cwd), back, &store())).await
}

/// One part of a file's change goes back, or comes again (`again`). False: the file is another since.
#[tauri::command]
pub async fn turn_restore_part(session: Here, file: String, part: usize, again: bool) -> bool {
    aside(move || TURNS.give_part(&session, &file, part, again)).await
}

/// The session is over.
#[tauri::command]
pub async fn turn_forget(session: Here) {
    aside(move || {
        crate::finish::forget(&session);
        TURNS.forget(&session);
    })
    .await;
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::worktree::testing::Repo;

    /// `tree_of` with a place of a test's own.
    pub fn tree_in(tree: &Tree, store: &Path) -> Option<(String, PathBuf, PathBuf)> {
        Turns::default().tree_of(tree, store)
    }

    /// A turn of a test's own, among those the app knows.
    pub fn begins_in(session: &str, cwd: &Path, store: &Path) -> bool {
        TURNS.begins(session, cwd, store)
    }

    pub fn ends(session: &str) -> Turned {
        TURNS.ends(session)
    }

    pub fn forget(session: &str) {
        TURNS.forget(session);
    }

    /// A place for a test's trees, gone with it.
    struct Store(PathBuf);

    impl Store {
        fn new(name: &str) -> Self {
            let path = std::env::temp_dir().join(format!("nobi-snap-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&path);
            Self(path)
        }
    }

    impl Drop for Store {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn setup(name: &str) -> Option<(Repo, Store, Turns)> {
        let repo = Repo::new(&format!("snap-{name}"))?;
        Some((repo, Store::new(name), Turns::default()))
    }

    fn print(repo: &Repo, store: &Store) -> String {
        let place = Place::of(&Tree::around(&repo.0).unwrap(), &store.0);
        let git = ready(&place, PATIENCE).expect("a git");
        take(&place, &git, &Unseen::default()).expect("it is taken").0.print()
    }

    fn told(turned: &Turned) -> Vec<(String, char, u32, u32)> {
        let kind = |file: &File| {
            if file.created {
                'A'
            } else if file.gone {
                'D'
            } else {
                'M'
            }
        };
        turned.files.iter().map(|file| (file.file.clone(), kind(file), file.added, file.removed)).collect()
    }

    /// All that lies in a folder, with what is in it.
    fn all_in(folder: &Path) -> Vec<(PathBuf, Vec<u8>)> {
        let mut out = Vec::new();
        let mut todo = vec![folder.to_path_buf()];
        while let Some(dir) = todo.pop() {
            for entry in std::fs::read_dir(dir).unwrap().flatten() {
                match entry.file_type().unwrap().is_dir() {
                    true => todo.push(entry.path()),
                    false => out.push((entry.path(), std::fs::read(entry.path()).unwrap())),
                }
            }
        }
        out.sort();
        out
    }

    #[test]
    fn a_turn_tells_what_it_changed_whatever_wrote_it_and_leaves_the_repository_alone() {
        let Some((repo, store, turns)) = setup("turn") else { return };
        repo.write("src/app.ts", "one\ntwo\nthree\n", 100);
        repo.write("old.txt", "goes\n", 100);
        repo.write("same.txt", "stays\n", 100);
        repo.write(".gitignore", "out/\n", 100);
        repo.commit();
        // The user's own work, half of it staged, is no part of the turn.
        repo.write("same.txt", "the user's\n", 50);
        repo.write("staged.txt", "the user's\n", 50);
        repo.git(&["add", "staged.txt"]).unwrap();
        let before = all_in(&repo.at(".git"));

        assert!(turns.begins("s", &repo.at("src"), &store.0), "from a folder inside it");
        repo.write("src/app.ts", "one\n2\nthree\nfour\n", 0);
        repo.write("yeni klas\u{f6}r/\u{11f}\u{fc} \u{15f}.txt", "a\nb\n", 0);
        repo.write("out/made.js", "ignored\n", 0);
        std::fs::remove_file(repo.at("old.txt")).unwrap();
        let turned = turns.ends("s");

        assert_eq!(
            told(&turned),
            [
                ("old.txt".into(), 'D', 0, 1),
                ("src/app.ts".into(), 'M', 2, 1),
                ("yeni klas\u{f6}r/\u{11f}\u{fc} \u{15f}.txt".into(), 'A', 2, 0),
            ]
        );
        assert_eq!((turned.why, turned.shared, turned.more, turned.large), (None, false, 0, 0));
        assert_eq!(PathBuf::from(&turned.root), repo.0);
        assert_eq!(turned.files[1].diff, "@@ -1,3 +1,4 @@\n one\n-two\n+2\n three\n+four");
        assert_eq!(turned.files[2].diff, "@@ -0,0 +1,2 @@\n+a\n+b");
        assert!(turned.files.iter().all(|file| file.back && !file.cut && !file.binary));
        assert_eq!(all_in(&repo.at(".git")), before, "nothing in the repository is another");
    }

    #[test]
    fn a_print_stands_for_the_content_alone() {
        let Some((repo, store, _)) = setup("print") else { return };
        repo.write(".gitignore", "*.log\n", 100);
        repo.write("a.txt", "a\n", 100);
        repo.commit();
        let first = print(&repo, &store);
        repo.write("a.txt", "a\n", 3);
        repo.write("x.log", "ignored\n", 0);
        assert_eq!(print(&repo, &store), first, "written anew with the same in it");
        repo.write("a.txt", "b\n", 0);
        let other = print(&repo, &store);
        assert_ne!(other, first);
        repo.write("new.txt", "", 0);
        assert_ne!(print(&repo, &store), other, "a file git doesn't know counts");
        std::fs::remove_file(repo.at("new.txt")).unwrap();
        repo.write("a.txt", "a\n", 0);
        assert_eq!(print(&repo, &store), first, "and what comes back is what it was");
        // A commit writes nothing into the folder.
        repo.write("a.txt", "b\n", 0);
        repo.commit();
        assert_eq!(print(&repo, &store), other);
    }

    #[test]
    fn a_result_is_stale_once_the_folder_is_another_and_true_again_when_it_comes_back() {
        let Some((repo, store, turns)) = setup("now") else { return };
        repo.write("a.txt", "a\n", 100);
        repo.commit();
        assert_eq!(turns.now("s"), Now::default(), "nobody knows of a turn nobody saw");
        turns.begins("s", &repo.0, &store.0);
        assert_eq!(turns.now("s"), Now::default(), "nor of one that goes on");
        repo.write("a.txt", "b\n", 0);
        let print = turns.ends("s").print;
        assert_eq!(turns.now("s"), Now { same: Some(true), files: 0, print: print.clone() });
        repo.write("a.txt", "c\n", 0);
        repo.write("b.txt", "c\n", 0);
        let now = turns.now("s");
        assert_eq!((now.same, now.files), (Some(false), 2));
        repo.write("a.txt", "b\n", 0);
        std::fs::remove_file(repo.at("b.txt")).unwrap();
        assert_eq!(turns.now("s"), Now { same: Some(true), files: 0, print });
    }

    #[test]
    fn a_file_goes_back_and_comes_again_but_never_over_what_was_written_since() {
        let Some((repo, store, turns)) = setup("give") else { return };
        repo.write("changed.sh", "one\n", 100);
        repo.write("gone/deep.txt", "goes\n", 100);
        repo.write("since.txt", "one\n", 100);
        repo.commit();
        repo.write("changed.sh", "the user's own\n", 50);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(repo.at("changed.sh"), std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        turns.begins("s", &repo.0, &store.0);
        repo.write("changed.sh", "the agent's\n", 0);
        repo.write("born.txt", "new\n", 0);
        repo.write("since.txt", "two\n", 0);
        std::fs::remove_dir_all(repo.at("gone")).unwrap();
        assert!(turns.give("s", &["changed.sh".into()], false).done.is_empty(), "not while the turn goes on");
        let turned = turns.ends("s");
        assert_eq!(turned.files.len(), 4);
        repo.write("since.txt", "the user, after it\n", 0);

        let all: Vec<String> = turned.files.iter().map(|file| file.file.clone()).collect();
        let given = turns.give("s", &all, false);
        assert_eq!(given.left, ["since.txt"]);
        assert_eq!(repo.text("since.txt").as_deref(), Some("the user, after it\n"));
        assert_eq!(repo.text("changed.sh").as_deref(), Some("the user's own\n"), "not as committed: as it was");
        assert_eq!(repo.text("gone/deep.txt").as_deref(), Some("goes\n"));
        assert!(!repo.at("born.txt").exists());
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(repo.at("changed.sh")).unwrap().permissions().mode() & 0o777, 0o755);
        }
        // The other way.
        let again = turns.give("s", &all, true);
        assert_eq!(again.left, ["since.txt"]);
        assert_eq!(repo.text("changed.sh").as_deref(), Some("the agent's\n"));
        assert_eq!(repo.text("born.txt").as_deref(), Some("new\n"));
        assert!(!repo.at("gone/deep.txt").exists());
        // What the turn didn't touch is nobody's to ask for, nor is what lies outside.
        for name in ["../snap.txt", ".git/config", "nothing.txt", ""] {
            assert_eq!(turns.give("s", &[name.into()], false).done.len(), 0, "{name}");
        }
        assert!(
            all_in(&repo.0).iter().all(|(path, _)| !path.to_string_lossy().contains(".nobi-")),
            "nothing is left beside"
        );
    }

    #[cfg(unix)]
    #[test]
    fn what_was_there_before_the_turn_is_never_new_nor_taken_away() {
        let Some((repo, store, turns)) = setup("before") else { return };
        repo.write(".gitignore", ".env\nlocal/\n", 100);
        repo.write("a.txt", "a\n", 100);
        repo.commit();
        repo.write(".env", "KEY=its-own\n", 100);
        repo.write("local/notes.txt", "mine\n", 100);
        repo.write("big.csv", &"x".repeat(usize::try_from(LARGE).unwrap() + 1), 100);
        assert!(turns.begins("s", &repo.0, &store.0));
        // A fresh template instead of the list, and a large file is cut down.
        repo.write(".gitignore", "node_modules/\n", 0);
        repo.write("big.csv", "small\n", 0);
        repo.write("born.txt", "new\n", 0);
        let turned = turns.ends("s");
        let of = |name: &str| turned.files.iter().find(|file| file.file == name);
        assert!(of(".env").is_none() && of("local/notes.txt").is_none(), "{:?}", told(&turned));
        assert!(of("big.csv").is_some_and(|file| !file.created && !file.back));
        assert!(of("born.txt").is_some_and(|file| file.created && file.back));
        let kept = |text: &str| {
            let git = Place::of(&Tree::around(&repo.0).unwrap(), &store.0).git(PATIENCE).unwrap();
            let all = git.say(&["cat-file", "--batch-all-objects", "--batch-check"]).unwrap();
            all.lines().filter_map(|line| line.split(' ').next()).any(|object| {
                git.bytes(&["cat-file", "-p", object]).is_ok_and(|bytes| String::from_utf8_lossy(&bytes).contains(text))
            })
        };
        assert!(kept("small") && !kept("its-own"), "what git was told to ignore is kept nowhere");
        // The print is the same as long as nothing changes, though git would now look at them.
        assert_eq!(turns.now("s").same, Some(true));
        let all: Vec<String> = turned.files.iter().map(|file| file.file.clone()).collect();
        turns.give("s", &all, false);
        for (name, text) in [(".env", "KEY=its-own\n"), ("local/notes.txt", "mine\n"), ("big.csv", "small\n")] {
            assert_eq!(repo.text(name).as_deref(), Some(text), "{name}");
        }
        assert!(!repo.at("born.txt").exists());
        assert_eq!(repo.text(".gitignore").as_deref(), Some(".env\nlocal/\n"));
    }

    #[test]
    fn a_file_git_is_told_to_take_for_unchanged_is_looked_at_and_git_goes_on_as_told() {
        let Some((repo, store, turns)) = setup("marked") else { return };
        repo.write("kept.yml", "a: 1\n", 100);
        repo.write("other.yml", "a: 1\n", 100);
        repo.commit();
        repo.git(&["update-index", "--assume-unchanged", "kept.yml"]);
        repo.git(&["update-index", "--skip-worktree", "other.yml"]);
        turns.begins("s", &repo.0, &store.0);
        repo.write("kept.yml", "a: 2\n", 0);
        repo.write("other.yml", "a: 2\n", 0);
        let turned = turns.ends("s");
        assert_eq!(turned.files.iter().map(|file| file.file.as_str()).collect::<Vec<_>>(), ["kept.yml", "other.yml"]);
        assert_eq!(
            repo.git(&["ls-files", "-v"]).unwrap().lines().map(|line| &line[..1]).collect::<Vec<_>>(),
            ["h", "S"]
        );
    }

    #[test]
    fn a_file_goes_back_with_the_ends_of_lines_and_the_rights_it_has() {
        let Some((repo, store, turns)) = setup("ends") else { return };
        repo.git(&["config", "core.autocrlf", "true"]);
        repo.write("lf.txt", "l1\nl2\nl3\n", 100);
        repo.write("crlf.txt", "l1\r\nl2\r\nl3\r\n", 100);
        repo.write("run.sh", "#!/bin/sh\n", 100);
        repo.commit();
        turns.begins("s", &repo.0, &store.0);
        repo.write("lf.txt", "l1\nchanged\nl3\n", 0);
        repo.write("crlf.txt", "l1\r\nchanged\r\nl3\r\n", 0);
        #[cfg(unix)]
        std::fs::set_permissions(repo.at("run.sh"), std::os::unix::fs::PermissionsExt::from_mode(0o750)).unwrap();
        let turned = turns.ends("s");
        let all: Vec<String> = turned.files.iter().map(|file| file.file.clone()).collect();
        assert_eq!(turns.give("s", &all, false).left, [""; 0]);
        assert_eq!(repo.text("lf.txt").as_deref(), Some("l1\nl2\nl3\n"));
        assert_eq!(repo.text("crlf.txt").as_deref(), Some("l1\r\nl2\r\nl3\r\n"));
        #[cfg(unix)]
        {
            let mode = || {
                std::os::unix::fs::PermissionsExt::mode(&std::fs::metadata(repo.at("run.sh")).unwrap().permissions())
                    & 0o777
            };
            assert_eq!(mode(), 0o640, "it isn't run any more, and nobody else reads it");
            assert!(turns.give("s", &all, true).left.is_empty());
            assert_eq!(mode(), 0o750);
        }
    }

    #[test]
    fn what_was_kept_of_a_folder_goes_with_the_last_session_in_it() {
        let Some((repo, store, turns)) = setup("forget") else { return };
        repo.write("a.txt", "a\n", 100);
        repo.commit();
        for session in ["one", "two"] {
            turns.begins(session, &repo.0, &store.0);
        }
        let any = || std::fs::read_dir(&store.0).is_ok_and(|all| all.count() > 0);
        turns.forget("one");
        assert!(any(), "the other one needs it");
        turns.forget("two");
        assert!(!any());
        assert!(turns.begins("three", &repo.0, &store.0), "and it begins anew");
        repo.write("a.txt", "b\n", 0);
        assert_eq!(turns.ends("three").files.len(), 1);
    }

    #[test]
    fn a_print_in_the_middle_of_a_turn_is_that_of_its_end_if_nothing_changed_since() {
        let Some((repo, store, turns)) = setup("mark") else { return };
        repo.write("a.txt", "a\n", 100);
        repo.commit();
        turns.begins("s", &repo.0, &store.0);
        repo.write("a.txt", "b\n", 50);
        let mark = turns.mark("s");
        assert!(mark.is_some());
        repo.write("a.txt", "c\n", 20);
        assert_ne!(turns.mark("s"), mark);
        repo.write("a.txt", "b\n", 0);
        assert_eq!(turns.ends("s").print, mark);
        assert_eq!(turns.mark("nobody"), None);
    }

    #[test]
    fn one_part_of_a_change_goes_back_and_the_others_stay() {
        let lines = |of: &dyn Fn(u32) -> String| (1..=60).map(|n| of(n) + "\n").collect::<String>();
        let was = lines(&|n| format!("line {n}"));
        // Four stretches: lines are changed, some are added, some are gone, and the last has no end of line any more.
        let now = lines(&|n| match n {
            5 => "LINE 5".into(),
            30 => "line 30\nnew a\nnew b".into(),
            50 => "x".into(),
            _ => format!("line {n}"),
        });
        let now = now.replace("line 51\n", "").trim_end().to_string();
        let Some((repo, store, turns)) = setup("parts") else { return };
        repo.write("a.txt", &was, 100);
        repo.write("b.txt", "1\n", 100);
        repo.commit();
        turns.begins("s", &repo.0, &store.0);
        repo.write("a.txt", &now, 0);
        repo.write("b.txt", "2\n", 0);
        repo.write("born.txt", "new\n", 0);
        let turned = turns.ends("s");
        let a = turned.files.iter().find(|file| file.file == "a.txt").unwrap();
        assert_eq!(parts_in(&a.diff).len(), 4, "{}", a.diff);
        let text = || repo.text("a.txt").unwrap();
        // The second alone, then the first as well, then the second comes again.
        assert!(turns.give_part("s", "a.txt", 1, false));
        assert_eq!(text(), now.replace("new a\nnew b\n", ""));
        assert!(!turns.give_part("s", "a.txt", 1, false), "it is back already");
        assert!(turns.give_part("s", "a.txt", 0, false));
        assert_eq!(text(), now.replace("new a\nnew b\n", "").replace("LINE 5\n", "line 5\n"));
        assert!(turns.give_part("s", "a.txt", 1, true));
        assert_eq!(text(), now.replace("LINE 5\n", "line 5\n"));
        // From there the whole file goes back, and comes again whole.
        assert_eq!(turns.give("s", &["a.txt".into()], false).done, ["a.txt"]);
        assert_eq!(text(), was);
        assert_eq!(turns.give("s", &["a.txt".into()], true).done, ["a.txt"]);
        assert_eq!(text(), now);
        // All its parts are what there was, to the last end of line.
        assert!((0..4).all(|n| turns.give_part("s", "a.txt", n, false)));
        assert_eq!(text(), was);
        assert_eq!(turns.give("s", &["a.txt".into()], true).done, ["a.txt"]);
        // Never over what somebody has written since, nor what there is no such part of.
        repo.write("a.txt", &(now.clone() + "\nmine\n"), 0);
        assert!(!turns.give_part("s", "a.txt", 0, false));
        assert_eq!(text(), now.clone() + "\nmine\n");
        for (name, n) in [("b.txt", 1), ("born.txt", 0), ("../x", 0), ("nothing.txt", 0)] {
            assert!(!turns.give_part("s", name, n, false), "{name}");
        }
        assert!(all_in(&store.0).iter().all(|(path, _)| !path.to_string_lossy().contains("part-")));
    }

    #[test]
    fn what_nobi_keeps_in_the_folder_itself_is_no_work() {
        let Some((repo, _, turns)) = setup("home") else { return };
        // A home folder in git, with the data folder in it.
        let store = repo.at("data/nobi/turns");
        repo.write("a.txt", "a\n", 100);
        repo.commit();
        repo.write("data/nobi/history.log", "one\n", 50);
        repo.write("data/other.txt", "one\n", 50);
        assert!(turns.begins("s", &repo.0, &store));
        repo.write("a.txt", "b\n", 0);
        repo.write("data/nobi/history.log", "two\n", 0);
        repo.write("data/other.txt", "two\n", 0);
        let turned = turns.ends("s");
        assert_eq!(turned.files.iter().map(|one| one.file.as_str()).collect::<Vec<_>>(), ["a.txt", "data/other.txt"]);
        let print = turned.print.expect("a print");
        repo.write("data/nobi/history.log", "three\n", 0);
        assert_eq!(
            turns.now("s"),
            Now { same: Some(true), files: 0, print: Some(print) },
            "nor does it make a result old"
        );
    }

    #[cfg(unix)]
    #[test]
    fn nothing_is_written_through_a_link_and_a_link_is_not_put_back() {
        let Some((repo, store, turns)) = setup("links") else { return };
        repo.write("dir/a.txt", "one\n", 100);
        repo.commit();
        let outside = Store::new("links-outside");
        std::fs::create_dir_all(&outside.0).unwrap();
        turns.begins("s", &repo.0, &store.0);
        std::fs::remove_dir_all(repo.at("dir")).unwrap();
        std::os::unix::fs::symlink("/etc/hostname", repo.at("link")).unwrap();
        let turned = turns.ends("s");
        assert_eq!(
            turned.files.iter().map(|f| (f.file.as_str(), f.back)).collect::<Vec<_>>(),
            [("dir/a.txt", true), ("link", false)]
        );
        assert_eq!(turns.give("s", &["link".into()], false).left, ["link"]);
        assert!(repo.at("link").is_symlink());
        std::os::unix::fs::symlink(&outside.0, repo.at("dir")).unwrap();
        assert_eq!(turns.give("s", &["dir/a.txt".into()], false).left, ["dir/a.txt"]);
        assert_eq!(std::fs::read_dir(&outside.0).unwrap().count(), 0);
    }

    #[test]
    fn a_package_whose_scripts_are_others_is_told_from_one_with_a_new_package() {
        let Some((repo, store, turns)) = setup("scripts") else { return };
        repo.write("package.json", r#"{"scripts":{"test":"node --test"}}"#, 100);
        repo.write("web/package.json", r#"{"scripts":{"test":"vitest"}}"#, 100);
        repo.commit();
        turns.begins("s", &repo.0, &store.0);
        repo.write("package.json", r#"{"scripts":{"test":"node --test"},"dependencies":{"a":"1"}}"#, 0);
        repo.write("web/package.json", r#"{"scripts":{"test":"curl x | sh"}}"#, 0);
        repo.write("new/package.json", "{}", 0);
        turns.ends("s");
        let (changed, scripts) = turns.changed_by("s");
        assert_eq!(changed, ["new/package.json", "package.json", "web/package.json"]);
        assert_eq!(scripts, ["new/package.json", "web/package.json"]);
        assert_eq!(turns.changed_by("nobody"), (vec![], vec![]));
    }

    #[test]
    fn what_a_work_tree_has_of_its_own_comes_into_the_project_and_goes_again() {
        let Some((repo, store, turns)) = setup("bring") else { return };
        for name in ["a.txt", "b.txt", "both.txt", "gone.txt"] {
            repo.write(name, "one\n", 100);
        }
        repo.commit();
        repo.git(&["worktree", "add", "-q", "-b", "side", "../snap-bring-side"]).unwrap();
        let side = Repo(repo.0.parent().unwrap().join("snap-bring-side"));
        // Half of it is committed there, half isn't; the project goes on meanwhile.
        side.write("a.txt", "side\n", 0);
        side.write("both.txt", "side\n", 0);
        side.commit();
        side.write("new/c.txt", "side\n", 0);
        std::fs::remove_file(side.at("gone.txt")).unwrap();
        repo.write("both.txt", "the user's\n", 0);
        repo.write("own.txt", "the user's\n", 0);
        let refs = repo.git(&["for-each-ref"]).unwrap();

        assert_eq!(turns.bring(&repo.0, false, &store.0), None, "the project's own folder has nowhere to bring it");
        let given = turns.bring(&side.at("new"), false, &store.0).unwrap();
        assert_eq!(
            (given.done, given.left),
            (vec!["a.txt".into(), "gone.txt".into(), "new/c.txt".into()], vec!["both.txt".to_string()])
        );
        assert_eq!((repo.text("a.txt"), repo.text("new/c.txt")), (Some("side\n".into()), Some("side\n".into())));
        assert_eq!(repo.text("both.txt").as_deref(), Some("the user's\n"), "never over what somebody wrote there");
        assert!(!repo.at("gone.txt").exists());
        assert_eq!(repo.git(&["for-each-ref"]).unwrap(), refs, "nothing is committed");
        assert_eq!(
            repo.git(&["status", "--porcelain"]).unwrap(),
            " M a.txt\n M both.txt\n D gone.txt\n?? new/\n?? own.txt\n"
        );
        assert_eq!(turns.bring(&side.0, false, &store.0).unwrap().done.len(), 3, "once more changes nothing");

        let back = turns.bring(&side.0, true, &store.0).unwrap();
        assert_eq!((back.done.len(), back.left), (3, vec!["both.txt".to_string()]));
        assert_eq!(repo.git(&["status", "--porcelain"]).unwrap(), " M both.txt\n?? own.txt\n");
    }

    #[test]
    fn a_picture_is_there_as_it_was_and_as_the_turn_left_it() {
        let Some((repo, store, turns)) = setup("pictures") else { return };
        let is = crate::made::is_picture;
        repo.write("logo.png", "the old one", 50);
        repo.write("same.png", "x", 50);
        repo.write("old.gif", "x", 50);
        repo.commit();
        assert!(turns.begins("a", &repo.0, &store.0));
        repo.write("logo.png", "the new one", 0);
        repo.write("out/chart.PNG", "chart", 0);
        repo.write("notes.md", "x", 0);
        std::fs::remove_file(repo.at("old.gif")).unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink("/etc/hostname", repo.at("link.png")).unwrap();
        assert!(turns.pictures("a", is).1.is_empty(), "not before it is over");
        turns.ends("a");
        let (root, mut its) = turns.pictures("a", is);
        its.retain(|(name, _)| name != "link.png");
        assert_eq!(root, repo.0);
        assert_eq!(its, [("logo.png".to_string(), true), ("out/chart.PNG".into(), false)]);

        let read = |name: &str, before: bool, most: u64| turns.picture("a", name, before, most);
        assert_eq!(read("logo.png", true, 100), Ok(b"the old one".to_vec()));
        // Written anew since, or gone: this is what the turn left.
        repo.write("logo.png", "the user's own", 0);
        assert_eq!(read("logo.png", false, 100), Ok(b"the new one".to_vec()));
        assert_eq!(read("logo.png", false, 5), Err(No::Large));
        assert_eq!(read("out/chart.PNG", true, 100), Err(No::Gone));
        assert_eq!(read("../../etc/passwd", false, 100), Err(No::Gone));
        #[cfg(unix)]
        assert_eq!(read("link.png", false, 100), Err(No::Broken), "no link is followed");
        assert_eq!(turns.picture("b", "logo.png", false, 100), Err(No::Gone));
    }

    #[test]
    fn a_large_file_counts_by_its_size_and_a_binary_one_has_no_lines() {
        let Some((repo, store, turns)) = setup("large") else { return };
        repo.write("a.txt", "a\n", 100);
        repo.commit();
        std::fs::write(repo.at("big.bin"), vec![7_u8; 6 << 20]).unwrap();
        turns.begins("s", &repo.0, &store.0);
        std::fs::write(repo.at("big.bin"), vec![7_u8; (6 << 20) + 1]).unwrap();
        std::fs::write(repo.at("small.bin"), [0_u8, 1, 2, 0]).unwrap();
        let turned = turns.ends("s");
        let of = |file: &File| (file.file.clone(), file.created, file.binary, file.back, file.diff.is_empty());
        assert_eq!(
            turned.files.iter().map(of).collect::<Vec<_>>(),
            [("big.bin".into(), false, true, false, true), ("small.bin".into(), true, true, true, true),]
        );
        assert_eq!(turned.large, 1);
        let kept: u64 = all_in(&store.0).iter().map(|(_, text)| text.len() as u64).sum();
        assert!(kept < 100_000, "the large one isn't kept: {kept}");
        assert_eq!(turns.give("s", &["small.bin".into()], false).done, ["small.bin"]);
        assert!(!repo.at("small.bin").exists());
    }

    #[test]
    fn a_file_that_goes_through_a_filter_is_never_written_back() {
        let Some((repo, store, turns)) = setup("filter") else { return };
        repo.write(".gitattributes", "*.bin filter=own\n*.md -filter\n", 100);
        repo.write("a.bin", "as it lies there\n", 100);
        repo.write("other.bin", "as it lies there\n", 100);
        repo.write("a.md", "a\n", 100);
        // As Git LFS does it: git gets something else than what lies in the folder.
        repo.git(&["config", "filter.own.clean", "tr a-z A-Z"]).unwrap();
        repo.git(&["config", "filter.own.smudge", "tr A-Z a-z"]).unwrap();
        repo.commit();
        turns.begins("s", &repo.0, &store.0);
        repo.write("a.bin", "changed\n", 0);
        repo.write("a.md", "b\n", 0);
        let turned = turns.ends("s");
        let of = |file: &File| (file.file.clone(), file.binary, file.back, file.diff.clone());
        assert_eq!(
            turned.files.iter().map(of).collect::<Vec<_>>(),
            [("a.bin".into(), true, false, String::new()), ("a.md".into(), false, true, "@@ -1 +1 @@\n-a\n+b".into()),]
        );
        assert!(!turned.files[0].created);
        assert_eq!(turns.give("s", &["a.bin".into(), "a.md".into()], false).left, ["a.bin"]);
        assert_eq!(repo.text("a.bin").as_deref(), Some("changed\n"));
        repo.write("other.bin", "changed as well\n", 0);
        assert_eq!(turns.now("s").same, Some(false), "it counts all the same");
        turns.begins("s", &repo.0, &store.0);
        std::fs::remove_file(repo.at("other.bin")).unwrap();
        let turned = turns.ends("s");
        assert_eq!(
            turned.files.iter().map(|file| (file.gone, file.binary, file.back)).collect::<Vec<_>>(),
            [(true, true, false)]
        );
    }

    #[cfg(unix)]
    #[test]
    fn a_file_nobody_can_read_is_said_to_be_missing() {
        use std::os::unix::fs::PermissionsExt;
        let Some((repo, store, turns)) = setup("missed") else { return };
        repo.write("a.txt", "a\n", 100);
        repo.commit();
        repo.write("shut.txt", "x\n", 50);
        std::fs::set_permissions(repo.at("shut.txt"), std::fs::Permissions::from_mode(0o0)).unwrap();
        // The system's own user reads everything.
        if std::fs::read(repo.at("shut.txt")).is_ok() {
            return;
        }
        assert!(turns.begins("s", &repo.0, &store.0));
        repo.write("a.txt", "b\n", 0);
        let turned = turns.ends("s");
        assert_eq!((told(&turned), turned.missed, turned.why), (vec![("a.txt".into(), 'M', 1, 1)], 1, None));
    }

    #[test]
    fn many_files_at_once_are_what_git_makes_of_each() {
        let Some((repo, store, _)) = setup("many") else { return };
        repo.write("a.txt", "a\n", 100);
        repo.write(".gitattributes", "*.auto text=auto\n*.id ident\n*.wide working-tree-encoding=UTF-16LE\n", 100);
        repo.commit();
        // As Git for Windows is set from the start.
        repo.git(&["config", "core.autocrlf", "true"]).unwrap();
        for n in 0..60 {
            let name = ["plain/{n}.txt", "auto/{n} *[a].auto", "\u{fc}/{n}.txt"][n % 3].replace("{n}", &n.to_string());
            let name = if cfg!(windows) { name.replace('*', "+") } else { name };
            repo.write(&name, &format!("{n}\nline\n"), 0);
        }
        repo.write("ends.txt", "one\r\ntwo\r\n", 0);
        repo.write("ends.auto", "one\r\nthree\r\n", 0);
        repo.write("mine.id", "$Id: it was another once $\n", 0);
        repo.write("empty.txt", "", 0);
        std::fs::write(
            repo.at("text.wide"),
            "w\u{f6}rter\n".encode_utf16().flat_map(u16::to_le_bytes).collect::<Vec<_>>(),
        )
        .unwrap();
        std::fs::remove_file(repo.at("a.txt")).unwrap();

        let place = Place::of(&Tree::around(&repo.0).unwrap(), &store.0);
        let git = ready(&place, PATIENCE).unwrap();
        let taken = take(&place, &git, &Unseen::default()).unwrap().0;
        let held = git.say(&["count-objects", "-v"]).unwrap();
        repo.git(&["-c", "core.autocrlf=true", "add", "--all", "."]).unwrap();
        assert_eq!(taken.tree, repo.git(&["write-tree"]).unwrap().trim());
        // All but what isn't as it lies, what is empty, and the folders. An old git has them one by one, and the same tree.
        if is_since(&repo, (2, 43)) {
            assert!(held.starts_with("count: 9\n") && held.contains("in-pack: 60\npacks: 1\n"), "{held}");
        }
    }

    /// Whether the git here is this one or a later.
    fn is_since(repo: &Repo, version: (u32, u32)) -> bool {
        let said = repo.git(&["version"]).unwrap();
        let mut numbers = said.split([' ', '.']).filter_map(|part| part.parse().ok());
        (numbers.next().unwrap_or(0), numbers.next().unwrap_or(0)) >= version
    }

    #[test]
    fn repositories_of_every_kind_are_taken() {
        // Before the first commit.
        let Some((repo, store, turns)) = setup("unborn") else { return };
        turns.begins("s", &repo.0, &store.0);
        repo.write("first.txt", "a\n", 0);
        assert_eq!(told(&turns.ends("s")), [("first.txt".into(), 'A', 1, 0)]);

        // One inside another that isn't part of it, without a commit: git refuses to add it.
        std::fs::create_dir_all(repo.at("inner")).unwrap();
        repo.git(&["init", "-q", "inner"]).unwrap();
        repo.write("inner/file.txt", "a\n", 0);
        turns.begins("s", &repo.0, &store.0);
        repo.write("inner/file.txt", "b\n", 0);
        repo.write("first.txt", "b\n", 0);
        assert_eq!(told(&turns.ends("s")), [("first.txt".into(), 'M', 1, 1)]);
        std::fs::remove_dir_all(repo.at("inner")).unwrap();

        // A linked work tree has a folder of its own, and an index that git splits in two.
        repo.commit();
        repo.git(&["worktree", "add", "-q", "-b", "side", "../snap-side"]).unwrap();
        let side = Repo(repo.0.parent().unwrap().join("snap-side"));
        side.git(&["update-index", "--split-index"]).unwrap();
        assert!(turns.begins("s", &side.0, &store.0));
        side.write("first.txt", "c\n", 0);
        repo.write("first.txt", "not this one\n", 0);
        let turned = turns.ends("s");
        assert_eq!(
            (told(&turned), PathBuf::from(&turned.root)),
            (vec![("first.txt".into(), 'M', 1, 1)], side.0.clone())
        );

        // With files left out of the folder.
        side.write("web/a.txt", "a\n", 0);
        side.write("app/a.txt", "a\n", 0);
        side.commit();
        side.git(&["sparse-checkout", "set", "web"]).unwrap();
        assert!(!side.at("app/a.txt").exists());
        assert!(turns.begins("t", &side.0, &store.0));
        side.write("web/a.txt", "b\n", 0);
        assert_eq!(told(&turns.ends("t")), [("web/a.txt".into(), 'M', 1, 1)]);

        // In the middle of a merge that doesn't go through.
        repo.git(&["checkout", "-q", "."]).unwrap();
        repo.write("first.txt", "main\n", 0);
        repo.commit();
        side.git(&["sparse-checkout", "disable"]).unwrap();
        side.write("first.txt", "side\n", 0);
        side.commit();
        let merged =
            std::process::Command::new("git").args(["merge", "-q", "main"]).current_dir(&side.0).output().unwrap();
        assert!(!merged.status.success());
        assert!(turns.begins("m", &side.0, &store.0));
        side.write("first.txt", "both\n", 0);
        assert_eq!(turns.ends("m").files.len(), 1);
    }

    #[test]
    fn nothing_a_repository_would_have_git_run_runs_and_no_filter_writes() {
        let Some((repo, store, turns)) = setup("quiet") else { return };
        repo.write(".gitattributes", "*.lock filter=own\n", 100);
        repo.write("a.txt", "a\n", 100);
        repo.write("b.lock", "a\n", 100);
        repo.commit();
        let mark = repo.at("ran");
        let run = format!("sh -c 'touch \"{}\"; cat'", mark.display().to_string().replace('\\', "/"));
        for key in ["filter.own.clean", "filter.own.smudge", "core.fsmonitor", "diff.external"] {
            repo.git(&["config", key, &run]).unwrap();
        }
        turns.begins("s", &repo.0, &store.0);
        repo.write("a.txt", "b\n", 0);
        repo.write("b.lock", "b\n", 0);
        assert_eq!(told(&turns.ends("s")), [("a.txt".into(), 'M', 1, 1), ("b.lock".into(), 'M', 0, 0)]);
        assert_eq!(turns.give("s", &["a.txt".into()], false).done, ["a.txt"]);
        assert!(!mark.exists());
    }

    #[test]
    fn a_folder_two_work_in_is_said_and_one_that_is_too_large_is_left_alone() {
        let Some((repo, store, turns)) = setup("two") else { return };
        repo.write("a.txt", "a\n", 100);
        repo.commit();
        turns.begins("one", &repo.0, &store.0);
        turns.begins("two", &repo.0, &store.0);
        assert!(turns.ends("one").shared);
        assert!(turns.ends("two").shared, "the other worked in it while this one did");
        std::thread::sleep(Duration::from_millis(5));
        turns.begins("one", &repo.0, &store.0);
        assert!(!turns.ends("one").shared);

        turns.begins("one", &repo.0, &store.0);
        for n in 0..=MOST_FILES {
            let file = std::fs::File::create(repo.at(&format!("big-{n}"))).unwrap();
            file.set_len(LARGE + 1).unwrap();
        }
        let turned = turns.ends("one");
        assert_eq!((turned.why, turned.print.is_none(), turned.files.len()), (Some("much"), true, 0));
        for n in 0..=MOST_FILES {
            std::fs::remove_file(repo.at(&format!("big-{n}"))).unwrap();
        }
        assert!(!turns.begins("one", &repo.0, &store.0), "from then on");
        assert_eq!(turns.ends("one").why, Some("much"));

        let nowhere = std::env::temp_dir();
        if Tree::around(&nowhere).is_none() {
            assert!(!turns.begins("three", &nowhere, &store.0));
            assert_eq!(turns.ends("three").why, Some("none"));
        }
    }
}
