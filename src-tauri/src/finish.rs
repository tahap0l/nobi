//! What comes after an agent's turn: the commit, the pull request, its checks, and tidying up. It stands on the session's
//! page as four stations, and each of them is a press of the user's.
//!
//! Nothing of it happens by itself, and what happens is what was shown: the files, the branch, the message, the commits,
//! the place they go to. git and gh are the user's own programs, started with fixed arguments and no shell in between, and
//! a repository gets to run nothing that a session has had its hands on (`finish/orders.rs`). Nothing is ever forced,
//! nobody's hooks are passed over in silence, and no branch is pushed that everybody works on.

mod commit;
mod forge;
mod orders;
mod ours;
mod push;
mod words;

use std::collections::{BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::Instant;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::checks::Running;
use crate::pipe::Anchor;
use crate::worktree::Tree;
use crate::worktrees::git::{Git, Trouble};
use crate::worktrees::{self, head_of};
use crate::{inputguard, island, log, snap, sys};
use commit::{Made, Shown, Wanted, Work};
use forge::{Gh, No, Pull, Target};
use orders::{Go, Step};
use ours::Ours;
use push::{Kind, Remote};

pub use ours::start;

/// Commits named for a pull request, and how much of each.
const MOST_COMMITS: usize = 30;
const MOST_SAID: usize = 2_000;
/// A pull request's title and text, in characters.
const TITLE: usize = 250;
const TEXT: usize = 60_000;

/// Why a step wasn't done: a word the page has a sentence for (`fin.w.…` in src/i18n/island.ts), and what goes with it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Sorry {
    pub why: &'static str,
    /// What git, gh or a hook said, the end of it.
    pub said: String,
    /// Files, or hooks, that it is about.
    pub names: Vec<String>,
    /// Files those take their orders from, which a session has written.
    pub changed: Vec<String>,
}

/// All the words there are for that.
#[cfg(test)]
pub const WHY: [&str; 35] = [
    "since",
    "nothing",
    "uncommitted",
    "message",
    "key",
    "underway",
    "busy",
    "branch",
    "taken",
    "who",
    "orders",
    "hook",
    "sign",
    "git",
    "late",
    "stopped",
    "nogit",
    "none",
    "much",
    "failed",
    "main",
    "behind",
    "refused",
    "login",
    "offline",
    "submodule",
    "remote",
    "pushfirst",
    "title",
    "nogh",
    "ghout",
    "gh",
    "open",
    "press",
    "someone",
];

impl Sorry {
    fn word(why: &'static str) -> Self {
        Self { why, ..Self::default() }
    }

    fn orders(go: Go) -> Self {
        let Go::No { what, changed } = go else { return Self::word("git") };
        let why = if what.is_empty() { "remote" } else { "orders" };
        Self { names: what, changed, ..Self::word(why) }
    }
}

impl From<Trouble> for Sorry {
    fn from(trouble: Trouble) -> Self {
        match trouble {
            Trouble::NoGit => Self::word("nogit"),
            Trouble::Slow => Self::word("late"),
            Trouble::Said(said) => Self { said: crate::redact::redact(&said), ..Self::word("git") },
        }
    }
}

impl From<No> for Sorry {
    fn from(no: No) -> Self {
        match no {
            No::Missing => Self::word("nogh"),
            No::SignedOut => Self::word("ghout"),
            No::Slow => Self::word("late"),
            No::Said(said) => Self { said, ..Self::word("gh") },
        }
    }
}

/// A key in a commit's message or a pull request's text is out for good.
fn has_a_key(text: &str) -> bool {
    text.lines().any(crate::redact::holds_a_key)
}

// ── How things stand ─────────────────────────────────────────────────────────

/// A commit that a pull request would have.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Commit {
    pub title: String,
    pub text: String,
}

/// Where the work stands, as far as this computer knows without asking anybody.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stand {
    /// The work tree's folder.
    pub root: String,
    /// The branch it stands on, "" for none, and the one everybody works on, "" where nobody knows.
    pub branch: String,
    pub main: String,
    /// A branch for the work, where it stands on that one or on none.
    pub propose: String,
    /// The commit it stands on, "" before the first one.
    pub head: String,
    /// Files in no commit, those of them that the session has changed, and of these the ones whose names say that they
    /// hold secrets: nobody waits for them to be committed.
    pub changes: usize,
    pub mine: usize,
    pub secrets: usize,
    /// Commits that are on no server.
    pub ahead: usize,
    /// Those a pull request would have, the oldest first.
    pub commits: Vec<Commit>,
    /// "github.com/ada/shop", "" without a server.
    pub remote: String,
    /// The branch is there, with all that is here.
    pub pushed: bool,
    /// git is in the middle of something: a merge, a rebase.
    pub underway: bool,
    /// The work is in the branch everybody works on.
    pub merged: bool,
    /// It is a work tree of Nobi's, or ("other") one of somebody else's; "" for the project's own folder.
    pub tree: &'static str,
    /// Something runs here for the user just now.
    pub running: bool,
    pub pull: Option<Pull>,
}

/// Without what the page needn't know: where its page is and that of a check, and its commits.
fn for_the_page(mut pull: Pull) -> Pull {
    (pull.url, pull.head, pull.commits) = Default::default();
    for check in pull.checks.iter_mut().filter(|check| !check.url.is_empty()) {
        check.url = "page".into();
    }
    pull
}

/// The repository's own folder, which all of its work trees share, by its real name.
fn common_of(tree: &Tree) -> PathBuf {
    std::fs::canonicalize(tree.common()).unwrap_or_else(|_| tree.common())
}

/// What a name stands for in the repository; "" where there is none of it.
fn at(git: &Git, name: &str) -> String {
    git.say(&["rev-parse", "--verify", "--quiet", &format!("{name}^{{commit}}")]).unwrap_or_default()
}

fn is_in(git: &Git, commit: &str, other: &str) -> bool {
    !commit.is_empty() && !other.is_empty() && git.say(&["merge-base", "--is-ancestor", commit, other]).is_ok()
}

/// What a pull request into `base` would have.
fn commits_since(git: &Git, base: &str) -> Vec<Commit> {
    let most = format!("--max-count={MOST_COMMITS}");
    let since = format!("{base}..HEAD");
    let ask = ["log", "-z", "--no-merges", "--no-show-signature", &most, "--format=%s%x1f%b", &since, "--"];
    let said = git.list(&ask).unwrap_or_default();
    let commit = |one: &String| {
        let (title, text) = one.split_once('\u{1f}')?;
        Some(Commit { title: title.trim().into(), text: text.trim().chars().take(MOST_SAID).collect() })
    };
    said.iter().rev().filter_map(commit).collect()
}

/// None where there is no repository.
fn stand(session: &str, cwd: &Path, task: &str, agent: &str) -> Option<Stand> {
    let tree = Tree::around(cwd)?;
    let git = Git::at(&tree.root).ok()?;
    let (head, branch) = (head_of(&git).ok()?, worktrees::stands(&git).ok()?);
    let ask = ["status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all", "--ignore-submodules=dirty"];
    let status = git.list(&ask).ok()?;
    let changed: BTreeSet<&str> = status.iter().filter_map(|line| line.get(3..)).collect();
    let mine = snap::changed_in(session, &tree.root);
    let mine: Vec<&str> = changed.iter().copied().filter(|name| mine.contains(*name)).collect();
    let remote = push::remote_of(&git, &branch);
    let name = remote.as_ref().map(|remote| remote.name.as_str());
    let main = push::main_branch(&git, name);
    let on_server =
        |branch: &str| name.map(|name| at(&git, &format!("refs/remotes/{name}/{branch}"))).unwrap_or_default();
    let (here, there) = (at(&git, &format!("refs/heads/{main}")), on_server(&main));
    let base = if there.is_empty() { &here } else { &there };
    let needs_one = !head.is_empty() && (branch.is_empty() || branch == main);
    // Once it was there, and all of it is in the other one by now.
    let was_pushed = git.say(&["config", "--get", &format!("branch.{branch}.merge")]).is_ok();
    let common = common_of(&tree);
    let pull = ours::of(&common, &branch).map(|ours| ours.pull);
    let is_own = branch != main && !branch.is_empty();
    let merged_there = pull.as_ref().is_some_and(|pull| has_merged(&git, pull, &head));
    let home = tree.main().unwrap_or_else(|| tree.root.clone());
    Some(Stand {
        propose: if needs_one { worktrees::branch_for(cwd, task, agent).unwrap_or_default() } else { String::new() },
        changes: changed.len(),
        mine: mine.len(),
        secrets: mine.iter().filter(|name| commit::is_secret(&tree.root, name)).count(),
        ahead: if remote.is_some() && !head.is_empty() { push::ahead(&git).unwrap_or(0) } else { 0 },
        commits: if base.is_empty() || head.is_empty() { Vec::new() } else { commits_since(&git, base) },
        pushed: !head.is_empty() && on_server(&branch) == head && is_own,
        underway: worktrees::is_under_way(&tree.root),
        merged: is_own && (merged_there || was_pushed && is_in(&git, &head, &there)),
        tree: if home == tree.root {
            ""
        } else if worktrees::is_ours(&tree.root) {
            "nobi"
        } else {
            "other"
        },
        running: RUNNING.lock().unwrap_or_else(PoisonError::into_inner).contains_key(&tree.root),
        remote: remote.map(|remote| remote.shown).unwrap_or_default(),
        pull: pull.map(for_the_page),
        root: tree.root.to_string_lossy().into_owned(),
        branch,
        main,
        head,
    })
}

// ── One step at a time ───────────────────────────────────────────────────────

/// What runs for the user now, by the work tree it runs in.
static RUNNING: LazyLock<Mutex<HashMap<PathBuf, Arc<Running>>>> = LazyLock::new(Mutex::default);

/// A step that has a work tree to itself until it is over.
struct Turn {
    root: PathBuf,
    running: Arc<Running>,
}

impl Turn {
    fn take(root: &Path) -> Result<Self, Sorry> {
        let mut all = RUNNING.lock().unwrap_or_else(PoisonError::into_inner);
        if all.contains_key(root) {
            return Err(Sorry::word("busy"));
        }
        let running = Arc::new(Running::default());
        all.insert(root.to_path_buf(), running.clone());
        Ok(Self { root: root.to_path_buf(), running })
    }
}

impl Drop for Turn {
    fn drop(&mut self) {
        RUNNING.lock().unwrap_or_else(PoisonError::into_inner).remove(&self.root);
    }
}

/// What the open page shows of each session.
static SHOWN: LazyLock<Mutex<HashMap<String, Arc<Shown>>>> = LazyLock::new(Mutex::default);

fn all_shown() -> MutexGuard<'static, HashMap<String, Arc<Shown>>> {
    SHOWN.lock().unwrap_or_else(PoisonError::into_inner)
}

/// What the page has shown by this name. "since": that is gone.
fn shown(session: &str, id: &str) -> Result<Arc<Shown>, Sorry> {
    all_shown().get(session).filter(|shown| shown.id() == id).cloned().ok_or(Sorry::word("since"))
}

/// A turn of `session` begins in `cwd`: what was shown after the last one is nobody's to press for any more, and what the
/// repository has git run is looked at before its agent goes to work (`orders::begins`).
pub fn turn_begins(session: &str, cwd: &Path, late: bool) {
    all_shown().remove(session);
    orders::begins(session, cwd, late);
}

/// The session is over.
pub fn forget(session: &str) {
    all_shown().remove(session);
    orders::forget(session);
}

/// The repository around a folder, its git, and the branch it stands on.
struct Here {
    tree: Tree,
    git: Git,
    branch: String,
    head: String,
}

impl Here {
    fn at(cwd: &Path) -> Result<Self, Sorry> {
        let tree = Tree::around(cwd).ok_or(Sorry::word("none"))?;
        let git = Git::at(&tree.root)?;
        let (branch, head) = (worktrees::stands(&git)?, head_of(&git)?);
        Ok(Self { tree, git, branch, head })
    }

    fn remote(&self) -> Result<Remote, Sorry> {
        push::remote_of(&self.git, &self.branch).ok_or(Sorry::word("none"))
    }

    /// The same commit on a branch made for it: everybody's own goes nowhere from here.
    fn on_a_new_branch(self, session: &str, name: &str) -> Result<Self, Sorry> {
        let name = commit::free_branch(&self.git, name)?;
        let by = match orders::go(session, &self.tree.root, Step::Switch, &[]) {
            Go::Own => self.git.as_own(),
            Go::Typed(_) => self.git.as_typed(),
            no @ Go::No { .. } => return Err(Sorry::orders(no)),
        };
        by.work(&["checkout", "-q", "-b", &name])?;
        Ok(Self { branch: name, ..self })
    }

    /// The branch and the commit have to be those that stood there; and it isn't everybody's branch. That one may go to a
    /// server that has nothing yet.
    fn may_go(&self, remote: &Remote, head: &str) -> Result<(), Sorry> {
        if self.branch.is_empty() || self.head != head {
            return Err(Sorry::word("since"));
        }
        let has_any = self.git.say(&["for-each-ref", "--count=1", &format!("refs/remotes/{}", remote.name)]);
        if has_any.is_ok_and(|any| !any.is_empty()) && self.branch == push::main_branch(&self.git, Some(&remote.name)) {
            return Err(Sorry::word("main"));
        }
        Ok(())
    }
}

/// Where a pull request would go, and by whom it can be made.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Aim {
    /// "ready", "none" (no gh here, or nothing it knows), "out" (nobody is signed in) or "failed".
    pub gh: &'static str,
    pub repo: String,
    pub base: String,
    /// There is a page on which it is made by hand.
    pub page: bool,
    /// There is one already.
    pub pull: Option<Pull>,
}

/// Asks gh where the pull request of this branch goes: on the user's press.
fn aim(here: &Here, gh: Result<Gh, No>) -> Result<(Aim, Option<Target>), Sorry> {
    let remote = here.remote()?;
    let main = push::main_branch(&here.git, Some(&remote.name));
    let by_hand = |gh: &'static str| {
        let page = remote.place.as_ref().is_some_and(|place| place.compare(&main, &here.branch).is_some());
        (Aim { gh, repo: remote.shown.clone(), base: main.clone(), page, pull: None }, None)
    };
    let Some(place) = remote.place.as_ref().filter(|place| matches!(place.kind, Kind::GitHub | Kind::Other)) else {
        return Ok(by_hand("none"));
    };
    let asked = gh.and_then(|gh| {
        let target = gh.target(&place.for_gh())?;
        let owner = place.path.split('/').next().unwrap_or_default();
        // On no branch there is none, and gh would take that for any.
        let pull = if here.branch.is_empty() { None } else { gh.of_branch(&target, owner, &here.branch)? };
        Ok((target, pull))
    });
    match asked {
        // A server gh knows nothing of says so in many ways.
        Err(_) if place.kind == Kind::Other => Ok(by_hand("none")),
        Ok((target, pull)) => {
            if let Some(pull) = &pull {
                let home = here.tree.main().unwrap_or_else(|| here.tree.root.clone());
                ours::keep(Ours::new(common_of(&here.tree), home, &here.branch, &target.repo, pull.clone()));
            }
            let base = if target.base.is_empty() { main.clone() } else { target.base.clone() };
            let aim = Aim {
                gh: "ready",
                repo: target.repo.clone(),
                base: base.clone(),
                page: true,
                pull: pull.map(for_the_page),
            };
            Ok((aim, Some(Target { base, ..target })))
        }
        Err(No::SignedOut) => Ok(by_hand("out")),
        Err(No::Missing) => Ok(by_hand("none")),
        Err(No::Slow) => Ok(by_hand("failed")),
        Err(No::Said(why)) => {
            log::line(format!("finish: gh says nothing of the repository{}", forge::code_in(&why)));
            Ok(by_hand("failed"))
        }
    }
}

// ── For the island ────────────────────────────────────────────────────────────

/// Not on one of the few threads that answer the agents.
async fn aside<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Option<T> {
    tauri::async_runtime::spawn_blocking(work).await.ok()
}

async fn step<T: Send + 'static>(work: impl FnOnce() -> Result<T, Sorry> + Send + 'static) -> Result<T, Sorry> {
    aside(work).await.unwrap_or(Err(Sorry::word("git")))
}

/// Since when a button of these is on the island; None while there is none.
static WAITS: Mutex<Option<Instant>> = Mutex::new(None);

/// A step could be pressed now: from here on a press may stand behind it.
#[tauri::command]
pub async fn finish_waits(on: bool) {
    let mut since = WAITS.lock().unwrap_or_else(PoisonError::into_inner);
    if on != since.is_some() {
        *since = on.then(Instant::now);
        inputguard::arm(inputguard::For::Finish, on);
    }
}

/// Whether a person has pressed for this. The guard's own word goes into the log alone.
fn pressed(app: &AppHandle, what: &str, anchor: Option<Anchor>) -> Result<(), Sorry> {
    let since = *WAITS.lock().unwrap_or_else(PoisonError::into_inner);
    let since = since.ok_or(Sorry::word("press"))?;
    crate::pipe::press_backs(app, what, since, anchor).map_err(|_| Sorry::word("press"))
}

/// Where the work of a session stands: nobody is asked but git here. `task`, `agent`: what a new branch is called after.
#[tauri::command]
pub async fn finish_look(
    session: crate::far::Here,
    cwd: crate::far::Here,
    task: String,
    agent: String,
) -> Option<Stand> {
    aside(move || stand(&session, Path::new(&cwd), &task, &agent)).await.flatten()
}

/// What a commit could have, with its diffs: what is shown now is what a press commits.
#[tauri::command]
pub async fn finish_files(session: crate::far::Here, cwd: crate::far::Here) -> Result<Work, Sorry> {
    step(move || {
        let (shown, work) = commit::show(&session, Path::new(&cwd))?;
        all_shown().insert(session.into(), shown);
        Ok(work)
    })
    .await
}

/// The page is closed: nobody will press for what it showed.
#[tauri::command]
pub async fn finish_close(app: AppHandle, session: crate::far::Here) {
    let was = all_shown().remove(&*session);
    // Where nothing is to be kept, it was only for that.
    if was.is_some() && crate::current(&app).undo_days == 0 {
        drop(was);
        aside(snap::let_go).await;
    }
}

/// What the user has ticked, of what was shown to them.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Ticked {
    /// Stands for what was shown (`Work::id`).
    id: String,
    files: Vec<String>,
    /// And all of the session's that aren't named, and all others.
    more_mine: bool,
    more_others: bool,
}

/// Commits it. `branch`: on another one than the folder stands on, made for this.
#[tauri::command]
pub async fn finish_commit(
    app: AppHandle,
    session: crate::far::Here,
    ticked: Ticked,
    branch: Option<String>,
    message: String,
    anchor: Option<Anchor>,
) -> Result<Made, Sorry> {
    pressed(&app, "a commit", anchor)?;
    step(move || {
        let shown = shown(&session, &ticked.id)?;
        let turn = Turn::take(shown.root())?;
        let Ticked { files, more_mine, more_others, .. } = &ticked;
        let wanted = Wanted {
            files,
            more_mine: *more_mine,
            more_others: *more_others,
            branch: branch.as_deref(),
            message: &message,
        };
        let made = shown.commit(&session, &wanted, &turn.running);
        log::line(match &made {
            Ok(made) => format!("finish: {} files committed", made.files),
            Err(sorry) => format!("finish: no commit ({})", sorry.why),
        });
        made
    })
    .await
}

/// Has whoever answers the user write the message: from the files' names and the number of their lines, or, where the user
/// has ticked that, from the changes themselves.
#[tauri::command]
pub async fn finish_words(
    app: AppHandle,
    session: crate::far::Here,
    ticked: Ticked,
    diff: bool,
) -> Result<String, crate::mind::Sorry> {
    let told = aside(move || {
        let shown = shown(&session, &ticked.id).ok()?;
        Some(words::told(&shown, &ticked.files, diff))
    });
    let told = told.await.flatten().ok_or_else(crate::mind::Sorry::default)?;
    words::ask(&app, &told).await
}

/// The same step as a line for the user's own terminal, which stands in `cwd`: a commit of these files, or with none of them
/// the push. None: a name in it doesn't go into one.
#[tauri::command]
pub async fn finish_line(
    cwd: crate::far::Here,
    place: String,
    ticked: Option<Vec<String>>,
    branch: Option<String>,
    message: String,
) -> Option<String> {
    aside(move || {
        let here = Here::at(Path::new(&place)).ok()?;
        let shell = words::Shell::of(Path::new(&cwd), &here.tree.root);
        match ticked {
            Some(files) => shell.commit(&files, branch.as_deref(), &message),
            None => shell.push(&here.remote().ok()?.name, &here.branch, branch.as_deref()),
        }
    })
    .await
    .flatten()
}

/// Where a pull request of this branch would go. Asks the server, through gh.
#[tauri::command]
pub async fn finish_target(cwd: crate::far::Here) -> Result<Aim, Sorry> {
    step(move || Ok(aim(&Here::at(Path::new(&cwd))?, Gh::here())?.0)).await
}

fn send(session: &str, cwd: &Path, head: &str, branch: Option<&str>) -> Result<(), Sorry> {
    let mut here = Here::at(cwd)?;
    let turn = Turn::take(&here.tree.root)?;
    // Before a branch is made for it: where it can't go, nothing has changed.
    here.remote()?;
    if let no @ Go::No { .. } = orders::go(session, &here.tree.root, Step::Push, &[]) {
        return Err(Sorry::orders(no));
    }
    if let Some(name) = branch.map(str::trim).filter(|name| *name != here.branch) {
        if here.head != head || worktrees::is_under_way(&here.tree.root) {
            return Err(Sorry::word("since"));
        }
        here = here.on_a_new_branch(session, name)?;
    }
    let remote = here.remote()?;
    here.may_go(&remote, head)?;
    let page = push::push(session, &here.git, &here.tree.root, &remote, &here.branch, &turn.running)?.page;
    let common = common_of(&here.tree);
    ours::goes_on(&common, &here.branch);
    let mut pages = PAGES.lock().unwrap_or_else(PoisonError::into_inner);
    pages.retain(|(of, branch, _)| !(*of == common && *branch == here.branch));
    pages.extend(page.map(|page| (common, here.branch, page)));
    Ok(())
}

/// Pushes the branch. `head`: the commit whose history was shown. `branch`: on one that is made for it, where the folder
/// stands on everybody's own or on none.
#[tauri::command]
pub async fn finish_push(
    app: AppHandle,
    session: crate::far::Here,
    cwd: crate::far::Here,
    head: String,
    branch: Option<String>,
    anchor: Option<Anchor>,
) -> Result<(), Sorry> {
    pressed(&app, "a push", anchor)?;
    step(move || {
        let sent = send(&session, Path::new(&cwd), &head, branch.as_deref());
        log::line(match &sent {
            Ok(()) => "finish: a branch was pushed".to_string(),
            Err(sorry) => format!("finish: no push ({})", sorry.why),
        });
        sent
    })
    .await
}

/// The pages that servers have offered for a pull request, by repository and branch.
static PAGES: Mutex<Vec<(PathBuf, String, String)>> = Mutex::new(Vec::new());

/// What a pull request is to say, and where the user has read that it goes.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Draft {
    repo: String,
    base: String,
    title: String,
    text: String,
    draft: bool,
}

fn open(cwd: &Path, head: &str, draft: &Draft, gh: Result<Gh, No>) -> Result<Pull, Sorry> {
    let title = draft.title.trim();
    if title.is_empty() || title.chars().count() > TITLE || draft.text.chars().count() > TEXT {
        return Err(Sorry::word("title"));
    }
    if has_a_key(title) || has_a_key(&draft.text) {
        return Err(Sorry::word("key"));
    }
    let here = Here::at(cwd)?;
    let remote = here.remote()?;
    here.may_go(&remote, head)?;
    if at(&here.git, &format!("refs/remotes/{}/{}", remote.name, here.branch)) != here.head {
        return Err(Sorry::word("pushfirst"));
    }
    let gh = gh?;
    let (aim, target) = aim(&here, Ok(gh.clone()))?;
    let target = target.ok_or(Sorry::word(if aim.gh == "out" { "ghout" } else { "gh" }))?;
    if aim.pull.is_some() {
        return Err(Sorry::word("open"));
    }
    // Nothing goes anywhere else than it says there.
    if (&aim.repo, &aim.base) != (&draft.repo, &draft.base) {
        return Err(Sorry::word("since"));
    }
    let pull = gh.create(&target, &here.branch, title, draft.text.trim(), draft.draft)?;
    let pull = Pull { head: here.head.clone(), ..pull };
    let home = here.tree.main().unwrap_or_else(|| here.tree.root.clone());
    ours::keep(Ours::new(common_of(&here.tree), home, &here.branch, &target.repo, pull.clone()));
    Ok(for_the_page(pull))
}

/// Opens the pull request, as it stands there.
#[tauri::command]
pub async fn finish_open(
    app: AppHandle,
    cwd: crate::far::Here,
    head: String,
    draft: Draft,
    anchor: Option<Anchor>,
) -> Result<Pull, Sorry> {
    pressed(&app, "a pull request", anchor)?;
    step(move || {
        let _turn = Turn::take(&Here::at(Path::new(&cwd))?.tree.root)?;
        let pull = open(Path::new(&cwd), &head, &draft, Gh::here());
        log::line(match &pull {
            Ok(_) => "finish: a pull request was opened".to_string(),
            Err(sorry) => format!("finish: no pull request ({})", sorry.why),
        });
        pull
    })
    .await
}

/// How the pull request of this branch stands now, where there is one that was opened here. `at_once`: the user asks.
#[tauri::command]
pub async fn finish_pull(app: AppHandle, cwd: crate::far::Here, at_once: bool) -> Option<Pull> {
    aside(move || {
        let here = Here::at(Path::new(&cwd)).ok()?;
        let (pull, over) = ours::look(&common_of(&here.tree), &here.branch, at_once, Gh::here())?;
        if let Some(over) = over {
            let _ = app.emit_to(island::WINDOW_LABEL, ours::OVER, over);
        }
        Some(for_the_page(pull))
    })
    .await
    .flatten()
}

/// Opens a page in the browser: "pull", "compare", or the nth check's, which has to be the one of that name.
#[tauri::command]
pub async fn finish_page(cwd: crate::far::Here, what: String, check: Option<String>) -> bool {
    let url = aside(move || {
        let here = Here::at(Path::new(&cwd)).ok()?;
        let common = common_of(&here.tree);
        let pull = || ours::of(&common, &here.branch).map(|ours| ours.pull);
        match what.as_str() {
            "pull" => pull().map(|pull| pull.url),
            "check" => pull()?.checks.into_iter().find(|one| Some(&one.name) == check.as_ref()).map(|one| one.url),
            "compare" => {
                let remote = here.remote().ok()?;
                let place = remote.place?;
                let main = push::main_branch(&here.git, Some(&remote.name));
                let pages = PAGES.lock().unwrap_or_else(PoisonError::into_inner);
                let offered = pages.iter().find(|(of, branch, _)| *of == common && *branch == here.branch);
                let offered = offered.map(|(.., page)| page.clone()).filter(|page| place.has(page));
                place.compare(&main, &here.branch).or(offered)
            }
            _ => None,
        }
    });
    url.await.flatten().filter(|url| url.starts_with("https://")).is_some_and(|url| sys::open_url(&url))
}

/// The address of the page of a check, or of the pull request, for a message to the agent.
#[tauri::command]
pub async fn finish_address(cwd: crate::far::Here, check: Option<String>) -> Option<String> {
    aside(move || {
        let here = Here::at(Path::new(&cwd)).ok()?;
        let pull = ours::of(&common_of(&here.tree), &here.branch)?.pull;
        let Some(name) = check else { return Some(pull.url) };
        pull.checks.into_iter().find(|one| one.name == name).map(|one| one.url).filter(|url| !url.is_empty())
    })
    .await
    .flatten()
}

/// Nobi needn't look after this one any more.
#[tauri::command]
pub async fn finish_forget(cwd: crate::far::Here) {
    aside(move || {
        if let Ok(here) = Here::at(Path::new(&cwd)) {
            ours::forget(&common_of(&here.tree), &here.branch);
        }
    })
    .await;
}

/// Ends the step that runs in this folder.
#[tauri::command]
pub async fn finish_stop(cwd: crate::far::Here) {
    aside(move || {
        let root = Tree::around(Path::new(&cwd)).map(|tree| tree.root);
        let running = root.and_then(|root| RUNNING.lock().unwrap_or_else(PoisonError::into_inner).get(&root).cloned());
        running.iter().for_each(|running| running.stop());
    })
    .await;
}

// ── Tidying up ────────────────────────────────────────────────────────────────

/// Whether a pull request was merged that had this commit in it.
fn has_merged(git: &Git, pull: &Pull, head: &str) -> bool {
    pull.state == "merged"
        && !head.is_empty()
        && (pull.commits.iter().any(|one| one == head) || is_in(git, head, &pull.head))
}

/// Whether the work that ends with `head` is in the branch everybody works on: by git, or by the word of whoever has merged
/// its pull request. What GitHub puts together into one commit git knows nothing of.
fn is_merged(git: &Git, common: &Path, branch: &str, head: &str) -> bool {
    if ours::of(common, branch).is_some_and(|ours| has_merged(git, &ours.pull, head)) {
        return true;
    }
    let remote = push::remote_of(git, branch);
    let main = push::main_branch(git, remote.as_ref().map(|remote| remote.name.as_str()));
    let there = remote.map(|remote| at(git, &format!("refs/remotes/{}/{main}", remote.name))).unwrap_or_default();
    main != branch && is_in(git, head, &there)
}

/// A work tree of Nobi's is gone, and its branch has stayed for the commits on it. It goes as well once those are merged.
/// True: it has gone.
pub fn let_branch_go(git: &Git, home: &Path, branch: &str, head: &str) -> bool {
    let Some(tree) = Tree::around(home) else { return false };
    let common = common_of(&tree);
    if !is_merged(git, &common, branch, head) {
        return false;
    }
    // Only while it is still where it was looked at.
    let gone = git.work(&["update-ref", "-d", &format!("refs/heads/{branch}"), head]).is_ok();
    if gone {
        let _ = git.work(&["config", "--local", "--remove-section", &format!("branch.{branch}")]);
        ours::forget(&common, branch);
    }
    gone
}

/// The project's own folder goes back to the branch everybody works on, and the one that was merged goes.
fn tidy(session: &str, cwd: &Path) -> Result<String, Sorry> {
    let here = Here::at(cwd)?;
    let _turn = Turn::take(&here.tree.root)?;
    let (git, root) = (&here.git, &here.tree.root);
    let common = common_of(&here.tree);
    if here.branch.is_empty() || !is_merged(git, &common, &here.branch, &here.head) {
        return Err(Sorry::word("since"));
    }
    if worktrees::is_under_way(root) {
        return Err(Sorry::word("underway"));
    }
    // What is open in another repository in it stays there: git would have to be started in that one, too.
    let open =
        git.list(&["status", "--porcelain=v1", "-z", "--untracked-files=normal", "--ignore-submodules=dirty"])?;
    if !open.is_empty() {
        let names = open.iter().filter_map(|line| line.get(3..)).take(12).map(String::from).collect();
        return Err(Sorry { names, ..Sorry::word("uncommitted") });
    }
    if snap::is_busy(root, "") {
        return Err(Sorry::word("someone"));
    }
    let remote = push::remote_of(git, &here.branch);
    let name = remote.as_ref().map(|remote| remote.name.as_str());
    let main = push::main_branch(git, name);
    let by = match orders::go(session, root, Step::Switch, &[]) {
        Go::Own => git.as_own(),
        Go::Typed(_) => git.as_typed(),
        no @ Go::No { .. } => return Err(Sorry::orders(no)),
    };
    let there = format!("{}/{main}", name.unwrap_or_default());
    if at(git, &format!("refs/heads/{main}")).is_empty() {
        by.work(&["checkout", "-q", "--no-recurse-submodules", "-b", &main, "--track", &there])?;
    } else {
        by.work(&["checkout", "-q", "--no-recurse-submodules", &main, "--"])?;
    }
    let_branch_go(git, root, &here.branch, &here.head);
    Ok(main)
}

/// Back to the branch everybody works on. Says which that is.
#[tauri::command]
pub async fn finish_tidy(
    app: AppHandle,
    session: crate::far::Here,
    cwd: crate::far::Here,
    anchor: Option<Anchor>,
) -> Result<String, Sorry> {
    pressed(&app, "tidying up", anchor)?;
    step(move || {
        let done = tidy(&session, Path::new(&cwd));
        log::line(match &done {
            Ok(_) => "finish: tidied up".to_string(),
            Err(sorry) => format!("finish: not tidied up ({})", sorry.why),
        });
        done
    })
    .await
}

/// Whatever still runs ends with Nobi.
pub fn stop_all() {
    RUNNING.lock().unwrap_or_else(PoisonError::into_inner).values().for_each(|running| running.stop());
}

/// What the page gets, by the name it has there (src/core/finish.ts), with everything in it: for contract.rs.
#[cfg(test)]
pub fn shapes() -> Vec<(&'static str, serde_json::Value)> {
    let of = |value: serde_json::Result<serde_json::Value>| value.unwrap();
    let check = forge::Check { name: "x".into(), is: forge::Is::Failed, url: "x".into() };
    let over = ours::Over { home: String::new(), branch: String::new(), number: 1, failed: 0, name: String::new() };
    let file = snap::File::default();
    let row = commit::Row { file, mine: true, before: false, secret: false, repo: false };
    vec![
        ("Stand", of(serde_json::to_value(Stand::default()))),
        ("Pull", of(serde_json::to_value(for_the_page(Pull { url: "x".into(), head: "x".into(), ..Pull::default() })))),
        ("PullCheck", of(serde_json::to_value(check))),
        ("WorkFile", of(serde_json::to_value(row))),
        ("Work", of(serde_json::to_value(Work::default()))),
        ("Aim", of(serde_json::to_value(Aim::default()))),
        ("Sorry", of(serde_json::to_value(Sorry::default()))),
        ("ChecksOver", of(serde_json::to_value(over))),
    ]
}

/// As if GitHub had said that the pull request of `branch` is merged, which ended with `head`.
#[cfg(test)]
pub fn is_merged_by_word(home: &Path, branch: &str, head: &str) {
    let common = common_of(&Tree::around(home).expect("a repository"));
    let pull = Pull { number: 1, state: "merged".into(), head: head.into(), ..Pull::default() };
    ours::keep(Ours::new(common, home.to_path_buf(), branch, "github.com/ada/shop", pull));
}

/// And what both sides keep to.
#[cfg(test)]
pub const LIMITS: [(&str, usize); 3] =
    [("LONGEST_MESSAGE", commit::LONGEST), ("LONGEST_TITLE", TITLE), ("LONGEST_TEXT", TEXT)];
#[cfg(test)]
pub const EVENT: &str = ours::OVER;

#[cfg(test)]
mod tests;
