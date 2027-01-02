//! A work tree of its own for each agent that is started from the island, so that several of them can work on one
//! project without treading on each other, and the way back: one that is done with is taken away again.
//!
//! git keeps many work trees of one repository: folders with all of its files, each on a branch of its own. Nobi puts
//! its own at `.nobi/worktrees/<name>` on `nobi/<name>`, and Claude Code's where that has them itself,
//! `.claude/worktrees/<name>` on `worktree-<name>`. Inside the repository, as an agent that may work in that may work there, too, and as what
//! is installed in the folder above (`node_modules`) is found from below. The main checkout says nothing of them: the
//! line for that goes into `.git/info/exclude`, which is this computer's alone, and never into a `.gitignore`.
//!
//! A new work tree has what git has, and not the `.env`. What the project itself names in `.worktreeinclude` comes
//! along, as with Claude Code and Codex; anything else only when the user says so for this project, by its name.
//!
//! Nobi takes away only what it made, which it knows by a list (`worktrees.json`), and only once nobody works in it.
//! It asks when something would go with it, and says what: whatever is in no commit, what git was told to ignore
//! (`.env.local`, a database) as well, but not what an install or a build makes again. That is kept as what any other
//! command deletes is (`undo`), and the branch stays while it has commits nobody else has. One with nothing in it goes by
//! itself, and only then: where git or the disk doesn't say, there is something in it.

pub mod git;
mod name;

use std::cell::Cell;
use std::collections::{HashMap, HashSet};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::audit::now_ms;
use crate::far::Here;
use crate::i18n::{pick, say};
use crate::risk;
use crate::worktree::{Names, Stamp, Tree};
use crate::{island, log, programs, settings, undo};
use git::{Git, Trouble};

/// Whose work trees they are, by where they lie and what their branches are called.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Kind {
    /// Below the repository's folder.
    folder: &'static str,
    branch: &'static str,
    /// The line that has git pass over them.
    left_out: &'static str,
}

pub const NOBI: Kind = Kind { folder: ".nobi/worktrees", branch: "nobi/", left_out: ".nobi/" };
/// Claude Code opens one there by its name.
pub const CLAUDE: Kind = Kind { folder: ".claude/worktrees", branch: "worktree-", left_out: "/.claude/worktrees/" };

/// What the project wants to come along, in a `.gitignore`'s words. Claude Code and Codex read the same file.
const LISTED: &str = ".worktreeinclude";
/// Files with settings of this computer's that a project won't run without, and that its repository leaves out.
const SETTINGS: [&str; 6] =
    [".envrc", ".dev.vars", "local.settings.json", "local.properties", "master.key", "secrets.json"];
/// Endings of a `.env` that is for everybody to see: git has those.
const FOR_ALL: [&str; 8] = ["example", "sample", "template", "dist", "defaults", "schema", "test", "ci"];
/// How deep below the project's folder a `.env` is looked for: `apps/web/.env`.
const DEEP: usize = 3;
/// Where Nobi puts a copy of what came along with a message.
const FILES: &str = ".nobi/files";
/// More than this doesn't come along, and isn't compared with what is in the checkout.
const MOST_FILES: usize = 20_000;
const MOST_BYTES: u64 = 2 << 30;
/// So long may a look at a project take before the island says nothing of it.
const LOOK: Duration = Duration::from_millis(1500);
/// So long is one looked through for what is only in there. What wasn't seen by then is taken for that.
const SEARCH: Duration = Duration::from_secs(10);
/// So long may copying take: the agent waits for it.
const COPY: Duration = Duration::from_secs(60);
/// Of these files Nobi remembers how they came along, to see whether anybody has changed them.
const MOST_REMEMBERED: usize = 200;
/// A work tree with nothing in it is let alone for so long: somebody may be about to work in it.
const NEW: u64 = 10 * 60_000;
/// Files that came along with a message, where there is no work tree to go with, are there for a week.
const WEEK: u64 = 7 * 24 * 3_600_000;
/// One that was taken away can come back for as long as anything of it may be kept (`undo::LONGEST_DAYS`).
const MONTH: u64 = 31 * 24 * 3_600_000;

/// Whose folder a path is in, where that is a work tree of Nobi's or of Claude Code's: the project's own.
/// `/src/shop/.nobi/worktrees/fix-login/api` is `/src/shop/api` there.
pub fn at_home(path: &str) -> String {
    let slashed = path.replace('\\', "/");
    for kind in [NOBI, CLAUDE] {
        let part = format!("/{}/", kind.folder);
        if let Some(at) = slashed.find(&part) {
            let inside = &path[at + part.len()..];
            let below = inside.find(['/', '\\']).map_or("", |end| &inside[end..]);
            return format!("{}{below}", &path[..at]);
        }
    }
    path.to_string()
}

// ── Those Nobi has made ──────────────────────────────────────────────────────

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct Own {
    path: PathBuf,
    /// The project's own folder, below which it lies.
    home: PathBuf,
    /// The checkout it was made from: that one, or a work tree of the user's own.
    from: PathBuf,
    name: String,
    branch: String,
    /// The agent it was made for, by its id.
    agent: String,
    at: u64,
    /// Files that came along, as they were then.
    #[serde(default)]
    along: Vec<(PathBuf, Stamp)>,
    /// The user has given it back while somebody was still at work in it. It goes as soon as nobody is, if there is
    /// no more in it by then than they were told of.
    #[serde(default)]
    leaves: Option<String>,
    /// It was taken away then, and stood on this commit.
    #[serde(default)]
    gone: Option<(u64, String)>,
}

static ALL: Mutex<Option<Vec<Own>>> = Mutex::new(None);
/// One is made or taken away at a time.
static AT_WORK: Mutex<()> = Mutex::new(());

fn file() -> PathBuf {
    settings::local_dir().join("worktrees.json")
}

/// The list, without those that have been taken away elsewhere: by Claude Code as its session ended, or by hand.
fn all() -> MutexGuard<'static, Option<Vec<Own>>> {
    let mut all = ALL.lock().unwrap_or_else(PoisonError::into_inner);
    let list = all.get_or_insert_with(|| {
        let bytes = crate::sys::read_at_most(&file(), 4 << 20).unwrap_or_default();
        serde_json::from_slice(&bytes).unwrap_or_default()
    });
    let (before, month_ago) = (list.len(), now_ms().saturating_sub(MONTH));
    list.retain(|own| match &own.gone {
        Some((at, _)) => *at > month_ago,
        // With its project it may be on a disk that isn't there just now.
        None => own.path.is_absolute() && (is_linked(&own.path) || !own.home.exists()),
    });
    if list.len() != before {
        save(list);
    }
    all
}

/// Those that are there.
fn there() -> Vec<Own> {
    all().iter().flatten().filter(|own| own.gone.is_none() && own.home.exists()).cloned().collect()
}

fn save(list: &[Own]) {
    if let Err(err) = settings::replace_private(&file(), &serde_json::to_vec(list).unwrap_or_default()) {
        log::line(format!("worktrees: worktrees.json could not be written: {err}"));
    }
}

fn change(path: &Path, how: impl FnOnce(&mut Own)) {
    let mut all = all();
    let list = all.get_or_insert_default();
    if let Some(own) = list.iter_mut().find(|own| own.path == path) {
        how(own);
        save(list);
    }
}

/// In the place of whatever was known by its path.
fn remember(own: Own) {
    let mut all = all();
    let list = all.get_or_insert_default();
    list.retain(|other| other.path != own.path);
    list.push(own);
    save(list);
}

/// The work tree of Nobi's that `path` is, or lies in.
fn own(path: &Path) -> Option<Own> {
    there().into_iter().find(|own| path.starts_with(&own.path))
}

/// A linked work tree is a folder with a file `.git` in it. Whatever else lies at that place now isn't Nobi's.
fn is_linked(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|meta| meta.is_dir()) && path.join(".git").is_file()
}

/// The checkout around a folder. git takes a folder `.git` for a repository only with a HEAD in it.
fn checkout(folder: &Path) -> Option<Tree> {
    Tree::around(folder).filter(|tree| tree.git_folder().join("HEAD").is_file())
}

// ── One is made ──────────────────────────────────────────────────────────────

/// Why there is no work tree.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Cannot {
    NoRepository,
    /// Nothing to begin with.
    NoCommit,
    NoGit,
    /// This part of the way there is a link: it could lead out of the repository.
    Link(String),
    Said(String),
    Slow,
}

impl From<Trouble> for Cannot {
    fn from(why: Trouble) -> Self {
        match why {
            Trouble::NoGit => Self::NoGit,
            Trouble::Said(words) => Self::Said(words),
            Trouble::Slow => Self::Slow,
        }
    }
}

impl Cannot {
    pub fn message(&self) -> String {
        match self {
            Self::NoRepository => {
                pick("That folder is in no git repository.", "Bu klasör bir git deposunda değil.").into()
            }
            Self::NoCommit => pick(
                "The repository has no commit yet, so there is nothing for a worktree to start from.",
                "Depoda henüz commit yok, worktree'nin başlayacağı bir yer de yok.",
            )
            .into(),
            Self::NoGit => pick("git wasn't found on this computer.", "Bu bilgisayarda git bulunamadı.").into(),
            Self::Link(part) => say!(
                "“{part}” in the repository is a link, so no worktree is made there.",
                "Depodaki “{part}” bir bağlantı, bu yüzden orada worktree açılmıyor.",
                part = part
            ),
            Self::Said(words) => {
                say!("git made no worktree: {why}", "git worktree açmadı: {why}", why = words)
            }
            Self::Slow => {
                pick("git took too long to make the worktree.", "git worktree'yi açarken çok uzun sürdü.").into()
            }
        }
    }
}

pub struct Wanted<'a> {
    pub folder: &'a Path,
    /// The first message: the work tree is called after it.
    pub task: &'a str,
    /// The agent's id.
    pub agent: &'a str,
    pub kind: Kind,
    pub along: Along,
}

/// What comes along that git hasn't got, beside what the project lists itself.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Along {
    /// The files `Place::settings` names.
    #[serde(default)]
    pub settings: bool,
    /// The changes that are in no commit yet.
    #[serde(default)]
    pub changes: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Made {
    pub path: PathBuf,
    pub name: String,
    /// The checkout it was made from.
    pub from: PathBuf,
    /// The folder in it that the user has chosen in the project.
    pub folder: PathBuf,
}

/// Makes a work tree that begins with the commit the user's own checkout is at. Takes as long as git takes to write the
/// project's files.
pub fn make(wanted: &Wanted) -> Result<Made, Cannot> {
    let tree = checkout(wanted.folder).ok_or(Cannot::NoRepository)?;
    let home = tree.main().unwrap_or_else(|| tree.root.clone());
    let _in_turn = AT_WORK.lock().unwrap_or_else(PoisonError::into_inner);
    let mut way = home.clone();
    for part in wanted.kind.folder.split('/') {
        way.push(part);
        if std::fs::symlink_metadata(&way).is_ok_and(|meta| meta.file_type().is_symlink()) {
            return Err(Cannot::Link(way.strip_prefix(&home).unwrap_or(&way).to_string_lossy().into_owned()));
        }
    }
    let git = Git::at(&tree.root)?;
    let began = git.say(&["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]).map_err(|why| match why {
        Trouble::Said(words) if words.is_empty() => Cannot::NoCommit,
        why => why.into(),
    })?;
    let (name, branch) = free(&git, &home, wanted)?;
    let path = way.join(&name);
    // Before it is there: whoever looks at the checkout in this moment sees nothing of it.
    if let Err(err) = leave_out(&tree.common(), wanted.kind.left_out) {
        log::line(format!("worktrees: info/exclude could not be written: {err}"));
    }
    if let Err(why) = check_out(&git, &path, &branch, &began) {
        drop_branch(&git, &branch);
        return Err(why.into());
    }
    let along = bring_along(&git, &tree, &path, wanted.along);
    let own = Own {
        path: path.clone(),
        home,
        from: tree.root.clone(),
        name: name.clone(),
        branch,
        agent: wanted.agent.to_string(),
        at: now_ms(),
        along,
        leaves: None,
        gone: None,
    };
    remember(own);
    // Its own path says it best where the user has chosen the top: `join("")` would end in a slash.
    let below = wanted.folder.strip_prefix(&tree.root).ok().filter(|rest| !rest.as_os_str().is_empty());
    let folder = below.map(|rest| path.join(rest)).filter(|folder| folder.is_dir()).unwrap_or_else(|| path.clone());
    Ok(Made { path, name, from: tree.root, folder })
}

/// The place first, and its files by themselves: what the repository's settings say may be another thing in there, and
/// `Git::at` looks at that anew. What there is of it by then goes again where that fails, but for one that somebody else
/// has just made in the same place.
fn check_out(git: &Git, path: &Path, branch: &str, commit: &str) -> Result<(), Trouble> {
    let place = vec![path.as_os_str().to_os_string(), commit.into()];
    let add = [os(&["worktree", "add", "--quiet", "--no-checkout", "--no-track", "-b", branch]), place].concat();
    let added = git.work(&add);
    let done = added.clone().and_then(|()| Git::at(path)?.work(&["reset", "--hard", "--quiet"]));
    if done.is_err() && !matches!(added, Err(Trouble::Said(_) | Trouble::NoGit)) && is_linked(path) {
        let _ = git.work(&[os(&["worktree", "remove", "-f"]), vec![path.as_os_str().to_os_string()]].concat());
    }
    done
}

fn os(args: &[&str]) -> Vec<OsString> {
    args.iter().map(OsString::from).collect()
}

/// Nobody is going to work in it after all.
pub fn unmake(made: &Made) {
    if let Some(own) = own(&made.path) {
        if give_back(&own, None, 0).is_err() {
            log::line("worktrees: one that nobody works in stays");
        }
    }
}

/// A name for a work tree that somebody else makes: Claude Code, in a way the user has given it.
pub fn name_for(wanted: &Wanted) -> Result<String, Cannot> {
    let tree = checkout(wanted.folder).ok_or(Cannot::NoRepository)?;
    let home = tree.main().unwrap_or_else(|| tree.root.clone());
    Ok(free(&Git::at(&tree.root)?, &home, wanted)?.0)
}

/// A branch for work that was begun without one, called after it, as one of Nobi's work trees would have it.
pub fn branch_for(folder: &Path, task: &str, agent: &str) -> Option<String> {
    let tree = checkout(folder)?;
    let home = tree.main().unwrap_or_else(|| tree.root.clone());
    let wanted = Wanted { folder, task, agent, kind: NOBI, along: Along::default() };
    Some(free(&Git::at(&tree.root).ok()?, &home, &wanted).ok()?.1)
}

/// Where a file from elsewhere may be copied to for an agent that starts in `folder`: into Nobi's own folder there, which
/// git passes over. None without a repository. `own`: it goes again with the work tree that Nobi has made; elsewhere
/// what came along lies in a folder by its time, and goes after a week.
pub fn place_for_files(folder: &Path, own: bool) -> Option<PathBuf> {
    let tree = checkout(folder)?;
    let (nobis, files) = (folder.join(".nobi"), folder.join(FILES));
    let is_link = |path: &Path| std::fs::symlink_metadata(path).is_ok_and(|meta| meta.file_type().is_symlink());
    if is_link(&nobis) || is_link(&files) || leave_out(&tree.common(), NOBI.left_out).is_err() {
        return None;
    }
    if own {
        return Some(files);
    }
    let week_ago = now_ms().saturating_sub(WEEK);
    for old in std::fs::read_dir(&files).into_iter().flatten().flatten() {
        let name = old.file_name();
        let at = name.to_str().filter(|name| name.len() == 11).and_then(|name| u64::from_str_radix(name, 16).ok());
        let is_over = at.is_some_and(|at| at < week_ago && nobody_wrote_in(&old.path(), at));
        if is_over && old.file_type().is_ok_and(|kind| kind.is_dir()) {
            let _ = std::fs::remove_dir_all(old.path());
        }
    }
    Some(files.join(format!("{:011x}", now_ms())))
}

/// Whether all that is in `folder` is still as it was put there at `at`: an agent may have gone on with a copy it was
/// given, and then that is the only one.
pub fn nobody_wrote_in(folder: &Path, at: u64) -> bool {
    let long_after = std::time::UNIX_EPOCH + Duration::from_millis(at.saturating_add(60_000));
    let as_it_was = |entry: std::fs::DirEntry| match entry.metadata() {
        Ok(meta) if meta.is_dir() => nobody_wrote_in(&entry.path(), at),
        Ok(meta) => meta.modified().is_ok_and(|then| then <= long_after),
        Err(_) => false,
    };
    std::fs::read_dir(folder).is_ok_and(|mut all| all.all(|entry| entry.is_ok_and(as_it_was)))
}

/// Nobi has just put these files in `folder`. In one of its work trees it remembers them: the copies go with it, and what
/// somebody makes of them doesn't without a word.
pub fn brought(folder: &Path) {
    let Some(own) = own(folder) else { return };
    let files = std::fs::read_dir(folder).into_iter().flatten().flatten();
    let came: Vec<_> = files
        .filter_map(|file| {
            let (path, meta) = (file.path(), file.metadata().ok().filter(std::fs::Metadata::is_file)?);
            Some((path.strip_prefix(&own.path).ok()?.to_path_buf(), Stamp::of(&meta)?))
        })
        .collect();
    change(&own.path, |own| {
        own.along.retain(|(known, _)| !came.iter().any(|(path, _)| path == known));
        own.along.extend(came);
    });
}

/// A name that no work tree and no branch has, and the branch for it. Whoever gave one away lately, and a branch of
/// somebody else's on a server, count, too.
fn free(git: &Git, home: &Path, wanted: &Wanted) -> Result<(String, String), Cannot> {
    let refs = git.say(&["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes"])?;
    let refs: HashSet<String> = refs.lines().map(str::to_lowercase).collect();
    // One called `nobi` leaves no room for `nobi/…`.
    let prefix = |kind: Kind| match kind.branch.strip_suffix('/') {
        Some(taken) if refs.contains(&format!("refs/heads/{taken}")) => format!("{taken}-"),
        _ => kind.branch.to_string(),
    };
    let on_a_server = |branch: &str| {
        refs.iter().any(|name| {
            let remote = name.strip_prefix("refs/remotes/").and_then(|rest| rest.split_once('/'));
            remote.is_some_and(|(_, its)| its == branch)
        })
    };
    let taken = |name: &str| {
        [NOBI, CLAUDE].into_iter().any(|kind| {
            let branch = format!("{}{name}", prefix(kind));
            let whole = format!("refs/heads/{branch}");
            refs.contains(&whole)
                || refs.iter().any(|other| other.strip_prefix(&whole).is_some_and(|rest| rest.starts_with('/')))
                || on_a_server(&branch)
                || std::fs::symlink_metadata(home.join(kind.folder).join(name)).is_ok()
        })
    };
    let name = name::of(wanted.task, wanted.agent);
    let name = (1..=500).map(|n| name::numbered(&name, n)).find(|name| !taken(name));
    let name = name.unwrap_or_else(|| format!("{}-{:x}", wanted.agent, now_ms()));
    let branch = format!("{}{name}", prefix(wanted.kind));
    Ok((name, branch))
}

/// Has git pass over `line` in all of the repository's work trees, on this computer alone.
fn leave_out(common: &Path, line: &str) -> std::io::Result<()> {
    use std::io::Write;
    let info = common.join("info");
    let file = info.join("exclude");
    let text = std::fs::read(&file).or_else(|err| match err.kind() {
        std::io::ErrorKind::NotFound => Ok(Vec::new()),
        _ => Err(err),
    })?;
    if text.split(|b| *b == b'\n').any(|has| has.trim_ascii() == line.as_bytes()) {
        return Ok(());
    }
    std::fs::create_dir_all(&info)?;
    let mut out = std::fs::OpenOptions::new().append(true).create(true).open(&file)?;
    let gap = if text.is_empty() || text.ends_with(b"\n") { "" } else { "\n" };
    out.write_all(format!("{gap}{line}\n").as_bytes())
}

// ── What comes along ─────────────────────────────────────────────────────────

/// Whether a file of this name has settings of this computer's.
fn is_setting(name: &str) -> bool {
    let env = |start: &str| {
        let rest = name.strip_prefix(start)?;
        let ends = rest.rsplit('.').next().unwrap_or_default();
        Some(rest.is_empty() || rest.starts_with('.') && !FOR_ALL.contains(&ends.to_ascii_lowercase().as_str()))
    };
    SETTINGS.contains(&name) || env(".env") == Some(true) || env(".dev.vars") == Some(true)
}

/// Copies what git hasn't got into the new work tree, and says which files came as they are. Whatever doesn't come is
/// no reason to have no work tree.
fn bring_along(git: &Git, from: &Tree, to: &Path, along: Along) -> Vec<(PathBuf, Stamp)> {
    let started = Instant::now();
    let late = || started.elapsed() > COPY;
    let mut paths = Vec::new();
    if let Some(names) = Names::read(&from.root.join(LISTED), &from.root) {
        match from.ignored_by_name(&names, MOST_FILES, &late) {
            Some(named) => paths.extend(named),
            None => log::line("worktrees: too much is ignored there to look for what .worktreeinclude names"),
        }
    }
    if along.settings {
        paths.extend(from.unknown_by_name(&is_setting, DEEP, &late).unwrap_or_default());
    }
    let mut room = Room { files: MOST_FILES, bytes: MOST_BYTES, came: Vec::new() };
    for path in paths {
        let Ok(rest) = path.strip_prefix(&from.root) else { continue };
        let there = to.join(rest);
        if std::fs::symlink_metadata(&there).is_ok() {
            continue;
        }
        if let Err(err) = copy(&path, &there, &mut room, &late) {
            log::line(format!("worktrees: something couldn't come along: {err}"));
        }
    }
    let stamp = |path: PathBuf| {
        let stamp = Stamp::of(&std::fs::symlink_metadata(&path).ok()?)?;
        Some((path.strip_prefix(to).ok()?.to_path_buf(), stamp))
    };
    let came = std::mem::take(&mut room.came).into_iter().take(MOST_REMEMBERED).filter_map(stamp).collect();
    if along.changes {
        for change in changes(git).unwrap_or_default() {
            let change = change.trim_end_matches('/');
            let (here, there) = (from.root.join(change), to.join(change));
            match std::fs::symlink_metadata(&here) {
                // Another repository inside this one has changes of its own.
                Ok(meta) if meta.is_dir() => {}
                Ok(_) => {
                    let _ = std::fs::remove_file(&there);
                    if let Err(err) = copy(&here, &there, &mut room, &late) {
                        log::line(format!("worktrees: a change couldn't come along: {err}"));
                    }
                }
                Err(_) => {
                    let _ = std::fs::remove_file(&there);
                }
            }
        }
    }
    came
}

/// What is in no commit, from the top of the work tree: files with changes, and new ones, each by itself.
fn changes(git: &Git) -> Result<Vec<String>, Trouble> {
    Ok(status(git, &["--untracked-files=all"])?.into_iter().map(|(_, name)| name).collect())
}

/// Each with git's two letters for it. Of a repository inside it only that it is on another commit: git would look into
/// that one by its own settings, which `Git::at` hasn't seen.
fn status(git: &Git, more: &[&str]) -> Result<Vec<(String, String)>, Trouble> {
    let args = [&["status", "--porcelain=v1", "-z", "--no-renames", "--ignore-submodules=dirty"], more].concat();
    let told = |line: &String| Some((line.get(..2)?.to_string(), line.get(3..)?.to_string()));
    Ok(git.list(&args)?.iter().filter_map(told).collect())
}

/// Room for what comes along, and the files that have come.
struct Room {
    files: usize,
    bytes: u64,
    came: Vec<PathBuf>,
}

/// A file, or a folder with all in it. A link stays one, and leads where it led.
fn copy(from: &Path, to: &Path, room: &mut Room, late: &dyn Fn() -> bool) -> std::io::Result<()> {
    let meta = std::fs::symlink_metadata(from)?;
    if late() || room.files == 0 {
        return Err(std::io::Error::other("it is too much"));
    }
    if let Some(folder) = to.parent() {
        std::fs::create_dir_all(folder)?;
    }
    if meta.is_dir() {
        std::fs::create_dir_all(to)?;
        for entry in std::fs::read_dir(from)?.flatten() {
            copy(&entry.path(), &to.join(entry.file_name()), room, late)?;
        }
        return Ok(());
    }
    room.files -= 1;
    room.bytes = room.bytes.checked_sub(meta.len()).ok_or_else(|| std::io::Error::other("it is too large"))?;
    if meta.file_type().is_symlink() {
        let leads = std::fs::read_link(from)?;
        // Inside the project it leads to the same place in the new one; out of it, from another place, elsewhere.
        let inside = leads.is_relative() && !leads.components().any(|part| part == std::path::Component::ParentDir);
        let leads = if inside { leads } else { std::fs::canonicalize(from)? };
        #[cfg(unix)]
        return std::os::unix::fs::symlink(leads, to);
        #[cfg(windows)]
        return if from.is_dir() {
            std::os::windows::fs::symlink_dir(leads, to)
        } else {
            std::os::windows::fs::symlink_file(leads, to)
        };
    }
    if meta.is_file() {
        std::fs::copy(from, to)?;
        // As old as it is, so that nothing takes it for new.
        if let (Ok(at), Ok(file)) = (meta.modified(), std::fs::OpenOptions::new().append(true).open(to)) {
            let _ = file.set_modified(at);
        }
        room.came.push(to.to_path_buf());
    }
    Ok(())
}

// ── What the island says of a folder before anything starts ─────────────────

/// A folder a session may start in, as far as a work tree of its own goes.
#[derive(Debug, Default, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Place {
    /// The repository's own folder, which is what the user's choices are remembered by.
    pub home: String,
    /// The branch or commit it would begin with.
    pub from: String,
    /// Files with changes in no commit, which it wouldn't have. None: too many to count in the time.
    pub changes: Option<usize>,
    /// Files with settings of this computer's that it wouldn't have either.
    pub settings: Vec<String>,
    /// Those Nobi has made there.
    pub left: Vec<Left>,
}

/// A work tree of Nobi's that is there still.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Left {
    pub path: String,
    pub name: String,
    pub branch: String,
    /// The agent's id.
    pub agent: String,
    pub at: u64,
    /// It goes by itself once nobody works in it.
    pub leaves: bool,
}

impl From<&Own> for Left {
    fn from(own: &Own) -> Self {
        Self {
            path: own.path.to_string_lossy().into_owned(),
            name: own.name.clone(),
            branch: own.branch.clone(),
            agent: own.agent.clone(),
            at: own.at,
            leaves: own.leaves.is_some(),
        }
    }
}

/// Reads git's own files and writes nothing: the user has only chosen a folder. None where no work tree can be had: no
/// repository, one without a commit, a bare one.
#[tauri::command]
pub async fn launch_place(folder: Here) -> Option<Place> {
    let folder = Some(folder).filter(|folder| crate::launch::valid_folder(folder))?;
    tauri::async_runtime::spawn_blocking(move || look(&checkout(Path::new(&folder))?)).await.ok()?
}

/// The branch a checkout is on, or its commit where it is on none.
fn stands_on(tree: &Tree) -> Option<String> {
    tree.stands_on().or_else(|| {
        // git's newer way to keep refs, in tables that only git reads.
        let git = tree.common().join("reftable").is_dir().then(|| Git::at(&tree.root).ok())??;
        let commit = git.say(&["rev-parse", "--short=7", "--verify", "--quiet", "HEAD"]).ok()?;
        Some(git.say(&["symbolic-ref", "--quiet", "--short", "HEAD"]).unwrap_or(commit))
    })
}

fn look(tree: &Tree) -> Option<Place> {
    let from = stands_on(tree)?;
    let started = Instant::now();
    let late = || started.elapsed() > LOOK;
    let listed = Names::read(&tree.root.join(LISTED), &tree.root);
    let settings = tree.unknown_by_name(&is_setting, DEEP, &late).unwrap_or_default().into_iter();
    let settings = settings.filter(|path| !listed.as_ref().is_some_and(|names| names.name(path, false)));
    let from_the_top =
        |path: PathBuf| path.strip_prefix(&tree.root).unwrap_or(&path).to_string_lossy().replace('\\', "/");
    let settings = settings.map(from_the_top).take(20).collect();
    let changed = tree.changed(&late).map(|files| files.iter().filter(|file| file.sure).count());
    let remade = |path: &Path| path.is_dir() && risk::nobody_misses(path, &tree.root, true);
    let unknown = tree.unknown(&tree.root, false, 500, &remade, &late).map(|all| tree.spoken_of(&all, &late));
    let home = tree.main().unwrap_or_else(|| tree.root.clone());
    let left = there().iter().filter(|own| own.home == home).map(Left::from).collect();
    let changes = changed.zip(unknown).map(|(changed, unknown)| changed + unknown);
    Some(Place { home: home.to_string_lossy().into_owned(), from, changes, settings, left })
}

/// Whether the work tree `path` is one that Nobi has made.
pub fn is_ours(path: &Path) -> bool {
    own(path).is_some_and(|own| own.path == path)
}

/// The work tree of Nobi's that a session is in.
#[tauri::command(async)]
pub fn worktree_of(folder: Here) -> Option<Left> {
    own(Path::new(&folder)).as_ref().map(Left::from)
}

// ── It is given back ─────────────────────────────────────────────────────────

/// What a work tree holds that nothing else does.
#[derive(Debug, Default, PartialEq)]
struct Holds {
    /// Files, and folders of them, that are in no commit and not in the checkout it came from: those git was told to
    /// ignore as well (`.env.local`, a database), and a repository in it with anything of its own. As git names them.
    files: Vec<String>,
    /// So many commits that are on no other branch, and the branch that has them.
    commits: u32,
    branch: String,
    /// They are on no branch at all.
    loose: bool,
    /// Among `files` is something that no copy of files brings back.
    for_good: bool,
    /// The commit it stands on.
    head: String,
    /// All of it, to tell whether it is still the same later.
    print: String,
}

/// What came of giving one back.
#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "is", rename_all = "camelCase")]
pub enum Back {
    /// It is gone. The branch stays where it has commits of its own. `kept`: what comes back by this id (`undo`).
    #[serde(rename_all = "camelCase")]
    Gone { branch: String, commits: u32, kept: Option<String> },
    /// These would go with it: is that all right? `print` says yes to these, and to nothing else.
    #[serde(rename_all = "camelCase")]
    Asks { files: Vec<String>, more: usize, print: String, kept_days: u32 },
    /// Somebody is still at work in it: it goes as soon as they are done.
    #[serde(rename_all = "camelCase")]
    Waits { who: String },
}

/// Files named in the question; of more only the number.
const MOST_NAMED: usize = 12;
/// The files in a folder are counted up to here.
const MOST_COUNTED: usize = 9_999;

/// The user is done with a work tree. `sure`: they were asked about what is in it, and this is what they saw.
#[tauri::command]
pub async fn worktree_give_back(app: AppHandle, path: Here, sure: Option<String>) -> Result<Back, String> {
    let days = crate::current(&app).undo_days;
    let done = tauri::async_runtime::spawn_blocking(move || {
        let own = own(Path::new(&path)).ok_or_else(|| gone_already().to_string())?;
        let back = give_back(&own, sure.as_deref(), days);
        if let Ok(Back::Waits { .. }) = &back {
            wait_for_it(&app, own.path.clone());
        } else if matches!(&back, Ok(Back::Gone { .. })) {
            let _ = app.emit(undo::CHANGED, ());
        }
        back.map_err(|why| why.message_of_removal())
    });
    done.await.map_err(|err| err.to_string())?
}

/// What is in a work tree, in a line.
#[derive(Debug, PartialEq, Serialize)]
pub struct Seen {
    /// Files, and new folders, that are in no commit.
    files: usize,
    /// Commits that are on no other branch.
    commits: u32,
}

/// What there is in one of Nobi's that nothing else has. Asks git: beside the main thread, and only while somebody looks.
#[tauri::command]
pub async fn worktree_look(path: Here) -> Option<Seen> {
    tauri::async_runtime::spawn_blocking(move || seen(Path::new(&path))).await.ok()?
}

fn seen(path: &Path) -> Option<Seen> {
    let own = own(path)?;
    let holds = held(&Git::at(&own.path).ok()?, &own).ok()?;
    Some(Seen { files: holds.files.len(), commits: holds.commits })
}

/// Not yet, after all.
#[tauri::command(async)]
pub fn worktree_keep(path: Here) {
    change(Path::new(&path), |own| own.leaves = None);
}

fn gone_already() -> &'static str {
    pick("That worktree isn't there any more.", "Bu worktree artık yerinde değil.")
}

impl Cannot {
    fn message_of_removal(&self) -> String {
        match self {
            Self::Said(words) => {
                say!("git didn't remove the worktree: {why}", "git worktree'yi kaldırmadı: {why}", why = words)
            }
            Self::Slow => {
                pick("git took too long to remove the worktree.", "git worktree'yi kaldırırken çok uzun sürdü.").into()
            }
            _ => self.message(),
        }
    }
}

/// `days`: what is taken away can come back for so long.
fn give_back(own: &Own, sure: Option<&str>, days: u32) -> Result<Back, Cannot> {
    let _in_turn = AT_WORK.lock().unwrap_or_else(PoisonError::into_inner);
    let git = Git::at(&own.path)?;
    let holds = held(&git, own)?;
    // Whoever says yes to what can come back hasn't said yes to losing it.
    let for_good = format!("{}!", holds.print);
    let asks = |days: u32| {
        let files = holds.files.iter().take(MOST_NAMED).map(|file| shown(&own.path, file)).collect();
        let print = if days == 0 { for_good.clone() } else { holds.print.clone() };
        Ok(Back::Asks { files, more: holds.files.len().saturating_sub(MOST_NAMED), print, kept_days: days })
    };
    let days = if holds.for_good { 0 } else { days };
    let all_right = holds.files.is_empty() || sure == Some(&for_good) || days > 0 && sure == Some(&holds.print);
    if !all_right {
        return asks(days);
    }
    if let Some((_, name)) = programs::inside(&own.path, false).unwrap_or_default().into_iter().next() {
        change(&own.path, |own| own.leaves = Some(sure.unwrap_or(&holds.print).to_string()));
        let who = crate::launch::agent_by_program(&name).map_or(name, |agent| agent.name().to_string());
        return Ok(Back::Waits { who });
    }
    if days > 0 && !holds.files.is_empty() && !keep(own, &holds) && sure != Some(&for_good) {
        return asks(0);
    }
    let (branch, kept) = take_away(&git, own, &holds)?;
    Ok(Back::Gone { branch, commits: holds.commits, kept })
}

/// A folder with the number of files in it, as its name alone doesn't say how much that is.
fn shown(top: &Path, file: &str) -> String {
    fn count(folder: &Path, files: &mut usize) {
        for entry in std::fs::read_dir(folder).into_iter().flatten().flatten() {
            if *files > MOST_COUNTED {
                return;
            }
            match entry.file_type().is_ok_and(|kind| kind.is_dir()) {
                true if entry.file_name() == ".git" => {}
                true => count(&entry.path(), files),
                false => *files += 1,
            }
        }
    }
    let mut files = 0;
    if file.ends_with('/') {
        count(&top.join(file), &mut files);
    }
    match files {
        0 | 1 => file.to_string(),
        2..=MOST_COUNTED => format!("{file} ({files})"),
        _ => format!("{file} ({MOST_COUNTED}+)"),
    }
}

fn held(git: &Git, own: &Own) -> Result<Holds, Cannot> {
    let started = Instant::now();
    let (late, room) = (|| started.elapsed() > SEARCH, Cell::new(MOST_FILES));
    let along = own.along.iter().cloned().collect();
    let search = Search { here: own.path.clone(), there: own.from.clone(), along, late: &late, room: &room };
    let Lost { files, for_good } = search.through(git)?;
    let head = git.say(&["rev-parse", "HEAD"])?;
    let on = stands(git)?;
    let nobody_elses = |of: &str, but: &str| -> Result<u32, Trouble> {
        let but = format!("--exclude={but}");
        let mut args = vec!["rev-list", "--count", of, "--not"];
        args.extend(if but == "--exclude=" { None } else { Some(but.as_str()) });
        args.extend(["--branches", "--tags", "--remotes"]);
        Ok(git.say(&args)?.parse().unwrap_or(u32::MAX))
    };
    let commits = nobody_elses("HEAD", &on)?;
    let mut marks = format!("{head}\n");
    let mut room = MOST_FILES;
    files.iter().for_each(|file| mark(&own.path.join(file), &mut marks, &mut room));
    let print = crate::noted::print_of(&marks);
    let branch = if commits > 0 && !on.is_empty() { on.clone() } else { String::new() };
    Ok(Holds { files, commits, branch, loose: commits > 0 && on.is_empty(), for_good, head, print })
}

/// The branch it is on, "" for none.
pub(crate) fn stands(git: &Git) -> Result<String, Trouble> {
    match git.say(&["symbolic-ref", "--quiet", "--short", "HEAD"]) {
        Err(Trouble::Said(words)) if words.is_empty() => Ok(String::new()),
        said => said,
    }
}

/// The commit it stands on, "" before the first one.
pub(crate) fn head_of(git: &Git) -> Result<String, Trouble> {
    match git.say(&["rev-parse", "--verify", "--quiet", "HEAD^{commit}"]) {
        Err(Trouble::Said(words)) if words.is_empty() => Ok(String::new()),
        said => said,
    }
}

/// Looks through a work tree for what would be lost with it. Whatever it can't tell, or not in time, would be.
struct Search<'a> {
    here: PathBuf,
    /// The checkout it came from.
    there: PathBuf,
    /// What Nobi has brought along, as it was then.
    along: HashMap<PathBuf, Stamp>,
    late: &'a dyn Fn() -> bool,
    /// So many more files are compared.
    room: &'a Cell<usize>,
}

#[derive(Default)]
struct Lost {
    files: Vec<String>,
    /// Some of it no copy of files brings back.
    for_good: bool,
}

impl Search<'_> {
    fn through(&self, git: &Git) -> Result<Lost, Trouble> {
        let mut lost = Lost::default();
        let mut named = HashSet::new();
        let index = git.list(&["ls-files", "-v", "--stage", "-z"])?;
        // "H 100644 0a1b… 0\tcart.ts"
        let index = index.iter().filter_map(|entry| entry.split_once('\t'));
        for (told, name) in index {
            let mut told = told.split(' ');
            let (tag, mode) = (told.next().unwrap_or_default(), told.next().unwrap_or_default());
            let is_told_to_pass = tag == "S" || tag.starts_with(|c: char| c.is_ascii_lowercase());
            let path = self.here.join(name);
            if !(is_told_to_pass || mode == "160000") || std::fs::symlink_metadata(&path).is_err() {
                continue;
            }
            let file = if mode == "160000" && path.join(".git").exists() {
                // Another repository in it: git says nothing of what is in there.
                if self.nothing_in(name) {
                    continue;
                }
                lost.for_good = true;
                name.to_string()
            } else if mode == "160000" && !self.is_elsewhere(&path, false) {
                // Nor of files in the empty folder where one is to come.
                format!("{name}/")
            } else if mode != "160000" && !self.is_a_copy(&path) {
                // Nor of a file it was told to pass over, changed or not.
                name.to_string()
            } else {
                continue;
            };
            named.insert(name.to_string());
            lost.files.push(file);
        }
        for (state, name) in status(git, &["--untracked-files=normal", "--ignored=matching"])? {
            let bare = name.trim_end_matches('/');
            let path = self.here.join(bare);
            let is_lost = match std::fs::symlink_metadata(&path) {
                // Deleted, and git still has it. If it isn't in the checkout either, that has been taken over there.
                Err(_) if matches!(state.as_str(), " D" | "D " | "DD") => {
                    std::fs::symlink_metadata(self.there.join(bare)).is_ok()
                }
                // Only git's index has it, or its name is none that can be asked for again.
                Err(_) => {
                    lost.for_good = true;
                    true
                }
                // A repository in it that stands on another commit than the project has noted.
                Ok(meta) if meta.is_dir() && !matches!(state.as_str(), "??" | "!!") => {
                    lost.for_good = true;
                    true
                }
                Ok(_) if state == "??" => !self.is_elsewhere(&path, false),
                Ok(_) if state == "!!" => !self.is_elsewhere(&path, true) && !self.is_in_what_nobody_misses(&path),
                // Changed, wherever it lies: somebody has put it in a commit. Changed once more since it was staged, and
                // back to what the checkout has: only git's index knows of what was in between.
                Ok(_) if self.is_a_copy(&path) => {
                    let is_staged = !state.contains(' ');
                    lost.for_good |= is_staged;
                    is_staged
                }
                Ok(_) => true,
            };
            if is_lost && named.insert(bare.to_string()) {
                lost.files.push(name);
            }
        }
        // What was brought along into a folder that a build writes to, and has been changed there.
        for (file, then) in &self.along {
            let path = self.here.join(file);
            let now = std::fs::symlink_metadata(&path).ok().and_then(|meta| Stamp::of(&meta));
            let is_named = file.ancestors().any(|part| named.contains(&slashed(part)));
            if now.is_some_and(|now| now != *then) && !is_named && !self.is_elsewhere(&path, true) {
                lost.files.push(slashed(file));
            }
        }
        Ok(lost)
    }

    /// Whether the repository `name` in it has no commit that isn't on a server, and nothing else either.
    fn nothing_in(&self, name: &str) -> bool {
        let (here, there) = (self.here.join(name), self.there.join(name));
        let inner = Search { here, there, along: HashMap::new(), late: self.late, room: self.room };
        let Ok(git) = Git::at(&inner.here) else { return false };
        let commits = git.say(&["rev-list", "--count", "--all", "HEAD", "--not", "--remotes"]);
        commits.is_ok_and(|count| count == "0") && inner.through(&git).is_ok_and(|lost| lost.files.is_empty())
    }

    /// Whether all that is at `path` is in the checkout as well, or is made again by an install or a build, or came
    /// from there and is as it was then. `is_ignored`: git passes over all of it.
    fn is_elsewhere(&self, path: &Path, is_ignored: bool) -> bool {
        if risk::nobody_misses(path, &self.here, is_ignored) {
            return true;
        }
        if std::fs::symlink_metadata(path).is_ok_and(|meta| meta.is_dir()) {
            let inside = std::fs::read_dir(path);
            return inside
                .is_ok_and(|mut all| all.all(|one| one.is_ok_and(|one| self.is_elsewhere(&one.path(), is_ignored))));
        }
        self.is_a_copy(path)
    }

    /// Whether the checkout has the file at `path`, too, or Nobi has brought it along and nobody has written in it since.
    fn is_a_copy(&self, path: &Path) -> bool {
        let (Ok(meta), Ok(rest)) = (std::fs::symlink_metadata(path), path.strip_prefix(&self.here)) else {
            return false;
        };
        let there = self.there.join(rest);
        let as_it_came = self.along.get(rest).is_some_and(|then| Stamp::of(&meta) == Some(*then));
        // The user may have deleted theirs since. What came along with a message lies elsewhere.
        let came_with_a_message = rest.ancestors().any(|folder| folder.ends_with(FILES));
        if as_it_came && (came_with_a_message || std::fs::symlink_metadata(&there).is_ok()) {
            return true;
        }
        let room = self.room.get();
        self.room.set(room.saturating_sub(1));
        room > 0 && !(self.late)() && same(path, &there)
    }

    /// `tmp/*` in a `.gitignore` has git name every file in there by itself.
    fn is_in_what_nobody_misses(&self, path: &Path) -> bool {
        let above = path.ancestors().skip(1).take_while(|folder| *folder != self.here);
        above.into_iter().any(|folder| risk::nobody_misses(folder, &self.here, true))
    }
}

fn slashed(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/")
}

/// Whether two files are the same, byte for byte, or two links lead to the same place.
fn same(one: &Path, other: &Path) -> bool {
    let kind = |path: &Path| std::fs::symlink_metadata(path).ok();
    match (kind(one), kind(other)) {
        (Some(a), Some(b)) if a.file_type() != b.file_type() || a.is_dir() => false,
        (Some(a), Some(b)) if a.is_file() => {
            let small = a.len() == b.len() && a.len() <= 64 << 20;
            small && matches!((std::fs::read(one), std::fs::read(other)), (Ok(a), Ok(b)) if a == b)
        }
        (Some(_), Some(_)) => {
            let to = |path| std::fs::read_link(path).ok();
            let end = |path| std::fs::canonicalize(path).ok();
            to(one).is_some() && to(one) == to(other) || end(one).is_some() && end(one) == end(other)
        }
        _ => false,
    }
}

/// Notes what a file, or each one in a folder, is like now.
fn mark(path: &Path, marks: &mut String, most: &mut usize) {
    let meta = std::fs::symlink_metadata(path).ok();
    marks.push_str(&format!("{} {:?}\n", path.display(), meta.as_ref().and_then(Stamp::of)));
    if meta.is_some_and(|meta| meta.is_dir()) && *most > 0 {
        *most -= 1;
        let mut inside: Vec<PathBuf> =
            std::fs::read_dir(path).into_iter().flatten().flatten().map(|e| e.path()).collect();
        inside.sort();
        inside.iter().for_each(|path| mark(path, marks, most));
    }
}

/// By what the delete goes in the store of those that can be taken back.
fn delete_of(own: &Own) -> (String, String) {
    (format!("worktree {}", own.name), format!("git worktree remove {}", own.name))
}

/// Keeps what is in no commit, as what any other command deletes is kept. False: not all of it can be.
fn keep(own: &Own, holds: &Holds) -> bool {
    let (session, command) = delete_of(own);
    let paths = holds.files.iter().map(|file| own.path.join(file.trim_end_matches('/')));
    // In a file that was deleted there is nothing to keep.
    let paths: Vec<PathBuf> = paths.filter(|path| std::fs::symlink_metadata(path).is_ok()).collect();
    let deletes = risk::Deletes { paths, ..risk::Deletes::default() };
    let cwd = own.path.to_string_lossy().into_owned();
    let way = undo::keep(&undo::About { session, cwd, command, deletes, ..undo::About::default() });
    !matches!(way, Some(undo::Way::None | undo::Way::Back { more: true, .. }))
}

/// Away with it. Says the branch that stays, "" for none, and by which id what was in it comes back.
fn take_away(git: &Git, own: &Own, holds: &Holds) -> Result<(String, Option<String>), Cannot> {
    let from_home = git.from(&own.home);
    // Somebody has said that it is to stay. Claude Code says so while a session runs in it, and one that was killed
    // leaves that behind.
    let lock = Tree::around(&own.path).map(|tree| tree.git_folder().join("locked"));
    let lock = lock.and_then(|file| std::fs::read_to_string(file).ok());
    if let Some(why) = lock.as_deref().map(str::trim).filter(|why| !why.starts_with("claude ")) {
        let why = if why.is_empty() { "locked" } else { why };
        return Err(Cannot::Said(why.chars().filter(|c| !c.is_control()).take(120).collect()));
    }
    // Commits on no branch would be nobody's: they get the one that was made for them, if that holds nothing else.
    let mut stays = holds.branch.clone();
    if holds.loose {
        let its = format!("refs/heads/{}", own.branch);
        let free = git.say(&["rev-parse", "--verify", "--quiet", &its]).is_err()
            || git.say(&["merge-base", "--is-ancestor", &its, "HEAD"]).is_ok();
        stays = if free { own.branch.clone() } else { format!("{}-{}", own.branch, &holds.print[..6]) };
        git.work(&["branch", "--force", &stays, "HEAD"])?;
    }
    let force = if lock.is_some() { "-ff" } else { "-f" };
    let args = os(&["worktree", "remove", force]);
    let done = from_home.work(&[args, vec![own.path.clone().into_os_string()]].concat());
    // What is still there is let go of, and the rest is what can be brought back.
    let (session, command) = delete_of(own);
    let kept = undo::settle(&session, "", &command).into_iter().next().map(|deleted| deleted.id);
    if let (Err(why), true) = (done, is_linked(&own.path)) {
        return Err(why.into());
    }
    log::line(format!("worktrees: one is gone ({} files, {} commits)", holds.files.len(), holds.commits));
    // What its pull request has brought into the branch everybody works on is in no danger.
    if !stays.is_empty() && crate::finish::let_branch_go(&from_home, &own.home, &stays, &holds.head) {
        stays.clear();
    }
    if stays != own.branch {
        drop_branch(&from_home, &own.branch);
    }
    sweep(own);
    remember(Own { leaves: None, gone: Some((now_ms(), holds.head.clone())), ..own.clone() });
    Ok((stays, kept))
}

/// Its folder, which git leaves empty where somebody stands in it still (Windows), and those for all of them, which go
/// with the last one. Only while there is nothing in them.
fn sweep(own: &Own) {
    for folder in own.path.ancestors().take(3).take_while(|folder| **folder != own.home) {
        let _ = std::fs::remove_dir(folder);
    }
}

/// The branch Nobi made, if there is nothing on it that isn't on another one.
fn drop_branch(git: &Git, branch: &str) {
    let whole = format!("refs/heads/{branch}");
    let Ok(commit) = git.say(&["rev-parse", "--verify", "--quiet", &whole]) else { return };
    let but = format!("--exclude={branch}");
    let own = git.say(&["rev-list", "--count", &whole, "--not", &but, "--branches", "--tags", "--remotes"]);
    if own.as_deref() == Ok("0") {
        // Only while it is still where it was looked at.
        let _ = git.work(&["update-ref", "-d", &whole, &commit]);
    }
}

// ── Later ────────────────────────────────────────────────────────────────────

/// Tells the island what became of one that was to go once nobody works in it.
pub const LEFT: &str = "worktree-left";

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct News {
    path: String,
    name: String,
    /// It has gone. False: there is more in it now than the user was told of, so it stays.
    gone: bool,
    branch: String,
    commits: u32,
    kept: Option<String>,
}

/// Waits beside everything else until nobody works in it any more, or the user has thought better of it.
fn wait_for_it(app: &AppHandle, path: PathBuf) {
    let app = app.clone();
    let _ = std::thread::Builder::new().name("nobi-worktree".into()).spawn(move || {
        while own(&path).is_some_and(|own| own.leaves.is_some()) {
            // As long as those that are in it now run, there is nothing to look at but them.
            let inside = programs::inside(&path, false).unwrap_or_default();
            if inside.is_empty() {
                leave(&app, &path);
                return;
            }
            while inside.iter().any(|(pid, _)| crate::pulse::alive(*pid)) {
                std::thread::sleep(Duration::from_secs(5));
                if !own(&path).is_some_and(|own| own.leaves.is_some()) {
                    return;
                }
            }
            // Whoever ends takes a moment to put its things away.
            std::thread::sleep(Duration::from_millis(500));
        }
    });
}

/// Nobody works in it any more, and the user has said that it may go then.
fn leave(app: &AppHandle, path: &Path) {
    let Some(own) = own(path) else { return };
    let days = crate::current(app).undo_days;
    let (path_told, name) = (own.path.to_string_lossy().into_owned(), own.name.clone());
    let news = match give_back(&own, own.leaves.as_deref(), days) {
        Ok(Back::Gone { branch, commits, kept }) => {
            let _ = app.emit(undo::CHANGED, ());
            News { path: path_told, name, gone: true, branch, commits, kept }
        }
        Ok(Back::Waits { .. }) => return wait_for_it(app, own.path.clone()),
        Ok(Back::Asks { .. }) | Err(_) => {
            change(path, |own| own.leaves = None);
            News { path: path_told, name, gone: false, branch: String::new(), commits: 0, kept: None }
        }
    };
    let _ = app.emit_to(island::WINDOW_LABEL, LEFT, news);
}

/// Those that were to go when Nobi last ended.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(20));
        let list = there();
        for own in list.iter().filter(|own| own.leaves.is_some()) {
            wait_for_it(&app, own.path.clone());
        }
        clear_away();
    });
}

/// Takes away those that nothing came of. Looks at one after the other, and lets whoever wants to start something in
/// between.
pub fn clear_away() {
    let old = now_ms().saturating_sub(NEW);
    there().iter().filter(|own| own.at < old && own.leaves.is_none()).for_each(clear);
    let gone: Vec<Own> = all().iter().flatten().filter(|own| own.gone.is_some()).cloned().collect();
    let _in_turn = AT_WORK.lock().unwrap_or_else(PoisonError::into_inner);
    gone.iter().filter(|own| own.path.is_absolute()).for_each(sweep);
}

/// A session that worked in `folder` is over: if nothing came of it, its work tree goes as soon as its agent has ended.
pub fn over(folder: &Here) {
    let Some(own) = own(Path::new(folder)).filter(|own| own.leaves.is_none()) else { return };
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(3));
        clear(&own);
    });
}

/// One goes that has nothing in it, and that nobody is in, not even a shell.
fn clear(own: &Own) {
    let _in_turn = AT_WORK.lock().unwrap_or_else(PoisonError::into_inner);
    if !programs::inside(&own.path, true).is_some_and(|all| all.is_empty()) {
        return;
    }
    let Ok(git) = Git::at(&own.path) else { return };
    if let Some(holds) = nothing_came(&git, own) {
        let _ = take_away(&git, own, &holds);
    }
}

/// What there is to say of one that nothing came of: no file, no commit, and nobody had plans for it. None where
/// something did, and where git doesn't say, or not in time: what is in doubt stays until the user gives it back.
fn nothing_came(git: &Git, own: &Own) -> Option<Holds> {
    let holds = held(git, own).ok()?;
    let on = stands(git).ok()?;
    let nothing = holds.files.is_empty() && holds.commits == 0;
    let ours = on.is_empty() || on == own.branch;
    (nothing && ours && !is_under_way(&own.path) && !knows_more(git)).then_some(holds)
}

/// git stopped in the middle of something here (`git rebase`, a merge), and somebody is to go on with it.
pub(crate) fn is_under_way(path: &Path) -> bool {
    let marks = ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "BISECT_LOG", "rebase-merge", "rebase-apply"];
    Tree::around(path).is_none_or(|tree| marks.iter().any(|mark| tree.git_folder().join(mark).exists()))
}

/// Commits were made here that no branch has any more (`git reset`, `git commit --amend`): only this work tree's own log
/// still leads to them.
fn knows_more(git: &Git) -> bool {
    let Ok(log) = git.say(&["rev-list", "--walk-reflogs", "HEAD"]) else { return true };
    let stood: HashSet<&str> = log.lines().collect();
    if stood.is_empty() || stood.len() > 200 {
        return !stood.is_empty();
    }
    let but = ["--not", "--branches", "--tags", "--remotes"];
    let args: Vec<&str> = ["rev-list", "--count"].into_iter().chain(stood).chain(but).collect();
    git.say(&args).as_deref() != Ok("0")
}

// ── It comes back ────────────────────────────────────────────────────────────

/// What was in a work tree that is gone is about to be put back: makes it anew, on the commit it stood on and its own
/// branch, without any files yet. False where that isn't Nobi's to do, or can't be: the files go back all the same.
pub fn again(path: &Path) -> bool {
    let own = all().iter().flatten().find(|own| own.path == path && own.gone.is_some()).cloned();
    let Some(own) = own else { return false };
    let _in_turn = AT_WORK.lock().unwrap_or_else(PoisonError::into_inner);
    let made = make_again(&own).is_ok();
    if made {
        change(path, |own| (own.gone, own.at) = (None, now_ms()));
    } else {
        log::line("worktrees: one doesn't come back, its files do");
    }
    made
}

fn make_again(own: &Own) -> Result<(), Cannot> {
    // An empty folder is as good as none, to git as well.
    let nothing_there = std::fs::read_dir(&own.path)
        .map_or_else(|_| std::fs::symlink_metadata(&own.path).is_err(), |mut all| all.next().is_none());
    let Some((_, commit)) = own.gone.as_ref().filter(|_| nothing_there) else {
        return Err(Cannot::Said("something is there".into()));
    };
    let git = Git::at(&own.home)?;
    let its = git.say(&["rev-parse", "--verify", "--quiet", &format!("refs/heads/{}", own.branch)]).ok();
    let args = os(&["worktree", "add", "--quiet", "--no-checkout"]);
    let path = own.path.clone().into_os_string();
    let rest: Vec<OsString> = match its {
        None => vec!["--no-track".into(), "-b".into(), own.branch.clone().into(), path, commit.into()],
        Some(its) if its == *commit => vec![path, own.branch.clone().into()],
        // Somebody has gone on with the branch.
        Some(_) => vec!["--detach".into(), path, commit.into()],
    };
    Ok(git.work(&[args, rest].concat())?)
}

/// The files of the commit, wherever none has been put back.
pub fn fill(path: &Path) {
    let Ok(git) = Git::at(path) else { return };
    let filled = git.work(&["read-tree", "HEAD"]);
    // It passes over a file that is there, and says so with an error once it is through with all of them.
    let _ = filled.and_then(|()| git.work(&["checkout-index", "--all", "--quiet"]));
}

#[cfg(test)]
mod tests;
