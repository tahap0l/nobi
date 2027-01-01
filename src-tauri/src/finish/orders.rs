//! What a repository has git run, and where it has it send: read here, and never run.
//!
//! git takes orders from the repository it works in: its hooks, the filters its files go through, what signs a commit,
//! what speaks to a server and which server that is. Whoever types `git commit` has all of that run, and a press on the
//! island is to do the same. But an agent can write every bit of it, and then that press would run what the agent wrote,
//! with the user's own rights and past everything that is asked about. So all of it is looked at as a session's first
//! turn begins, and again at the press:
//! - Where nothing of the repository's would run, nothing does. git is started without any hook (`Git::as_own`), so that
//!   one which has come there this very moment doesn't run either. Unless something would have as a session came: what an
//!   agent has taken away, a hook that looks for mistakes or the user's signature, isn't left out without a word.
//! - Where something would, and all of it is what every session that is still there has found, and none of them has
//!   written a file it takes its orders from, git runs as it does for whoever types it (`Git::as_typed`).
//! - In every other case nothing runs. The user does it in their terminal, or has the agent do it, which is then asked
//!   about like any other command. It is never done quietly without the hooks.
//!
//! What a hook runs in its turn (a linter, the project's tests) is code of the project, as with the user's own checks
//! (`checks.rs`): what counts is that nobody has changed what it is told to run. Only prints are kept, in memory.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use crate::audit::now_ms;
use crate::noted::print_of;
use crate::snap;
use crate::worktree::Tree;
use crate::worktrees::git::Git;

/// The files of a hooks' folder looked at, in all, and as far as one is read.
const MOST_FILES: usize = 300;
const MOST_BYTES: u64 = 4 << 20;
const DEEP: usize = 5;
/// A hook that is longer isn't looked through for the files it names.
const LONG: usize = 64 * 1024;

/// What of a repository one of Nobi's steps could set off.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Step {
    /// A commit, on a branch that is made for it or not.
    Commit {
        on_new_branch: bool,
    },
    Push,
    /// Another branch is checked out.
    Switch,
}

impl Step {
    /// The hooks git calls on the way.
    fn events(self) -> &'static [&'static str] {
        match self {
            Self::Commit { on_new_branch: false } => &COMMIT[1..],
            Self::Commit { .. } => &COMMIT,
            Self::Push => &["pre-push", "reference-transaction"],
            Self::Switch => &["post-checkout", "post-index-change", "reference-transaction"],
        }
    }

    /// Whether what stands under this name is any matter to it.
    fn minds(self, name: &str) -> bool {
        let section = name.split_once('.').map_or(name, |(section, _)| section);
        // Files have a slash in front.
        section.starts_with('/')
            || matches!(section, "core" | "hook" | "lfs" | "include" | "includeif")
            || match self {
                Self::Push => !matches!(section, "gpg" | "user" | "commit" | "filter"),
                _ => matches!(section, "gpg" | "user" | "commit" | "filter"),
            }
    }
}

const COMMIT: [&str; 7] = [
    "post-checkout",
    "pre-commit",
    "prepare-commit-msg",
    "commit-msg",
    "post-commit",
    "post-index-change",
    "reference-transaction",
];

/// Files that the usual helpers of hooks take their orders from, by how their names begin (`checks::gives_orders` has the
/// runners').
const HELPERS: [&str; 12] = [
    ".pre-commit-config.",
    "lefthook.",
    ".lefthook",
    ".lintstagedrc",
    ".huskyrc",
    ".commitlintrc",
    ".eslintrc",
    ".prettierrc",
    ".stylelintrc",
    ".overcommit.yml",
    ".lfsconfig",
    ".gitattributes",
];
/// And what they read in a `package.json`.
const IN_PACKAGE: [&str; 9] = [
    "scripts",
    "husky",
    "lint-staged",
    "commitlint",
    "simple-git-hooks",
    "gitHooks",
    "pre-commit",
    "eslintConfig",
    "prettier",
];

/// What stands for each thing, by its name: a setting's, or a file's with a slash in front. What lies in the work tree
/// itself, of which another one has its own, begins with "/./".
type Prints = BTreeMap<String, String>;

/// A setting, and whether it is the repository's own rather than the user's.
struct Setting {
    name: String,
    value: Option<String>,
    own: bool,
}

/// All there is of it, as it stands now.
#[derive(Default)]
struct Orders {
    prints: Prints,
    /// The hooks that would run: git's event, and what to call it.
    hooks: Vec<(String, String)>,
    /// What the files of their folder say.
    says: String,
    /// Programs that the repository's own settings name: for signing a commit, and for speaking to a server.
    signs: Vec<String>,
    speaks: Vec<String>,
    /// Nobody can tell what all of it is.
    unread: bool,
}

/// How one of the steps may go.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Go {
    /// Nothing of the repository's would run.
    Own,
    /// These would, and nobody has touched them: as the user would type it.
    Typed(Vec<String>),
    /// These would, or this is where it would go, and it isn't what it was, or nobody can tell. `changed`: files they take
    /// their orders from that a session has written.
    No { what: Vec<String>, changed: Vec<String> },
}

/// The settings that say what runs and where something is sent.
fn counts(name: &str) -> bool {
    let (Some((section, _)), Some((_, last))) = (name.split_once('.'), name.rsplit_once('.')) else { return false };
    match section {
        "core" => matches!(
            last,
            "hookspath"
                | "sshcommand"
                | "askpass"
                | "gitproxy"
                | "fsmonitor"
                | "alternaterefscommand"
                | "attributesfile"
        ),
        "user" => last == "signingkey",
        "commit" => last == "gpgsign",
        // What the programs write there by themselves.
        "remote" => !matches!(last, "fetch" | "gh-resolved" | "tagopt" | "prune" | "skipfetchall"),
        "lfs" => !matches!(last, "repositoryformatversion" | "access" | "locksverify"),
        _ => {
            matches!(
                section,
                "gpg"
                    | "push"
                    | "credential"
                    | "filter"
                    | "hook"
                    | "url"
                    | "http"
                    | "https"
                    | "protocol"
                    | "ssh"
                    | "include"
            ) || section == "includeif"
        }
    }
}

/// All settings as git takes them in this work tree, the last one counting. None where it can't say whose each is (before
/// 2.26).
fn settings_of(git: &Git) -> Option<Vec<Setting>> {
    let all = git.list(&["config", "--show-scope", "--includes", "-z", "--list"]).ok()?;
    // git leaves out nothing between the two: a scope, then the name and, on a line of its own, the value.
    let pairs = all.as_chunks::<2>().0.iter().filter(|[scope, _]| scope != "command");
    let setting = |[scope, said]: &[String; 2]| {
        let (name, value) = said.split_once('\n').map_or((said.as_str(), None), |(name, value)| (name, Some(value)));
        Setting { name: name.into(), value: value.map(String::from), own: matches!(&**scope, "local" | "worktree") }
    };
    Some(pairs.map(setting).collect())
}

/// Whether a setting says yes: without a value it does.
fn is_on(setting: &Setting) -> bool {
    setting.value.as_deref().is_none_or(|value| matches!(&*value.to_lowercase(), "true" | "yes" | "on" | "1"))
}

/// The folder git looks for hooks in. None: nobody can tell.
fn hooks_folder(tree: &Tree, all: &[Setting]) -> Option<PathBuf> {
    let Some(set) = all.iter().rev().find(|set| set.name == "core.hookspath") else {
        return Some(tree.common().join("hooks"));
    };
    let set = set.value.as_deref().filter(|set| !set.is_empty())?;
    if let Some(rest) = set.strip_prefix("~/") {
        return Some(crate::sys::home().join(rest));
    }
    if set.starts_with('~') || set.starts_with("%(") {
        return None;
    }
    // From the top of the work tree, which is where hooks run.
    Some(tree.root.join(set))
}

/// Whether git would run this file as a hook.
fn is_active(path: &Path) -> bool {
    let Ok(meta) = std::fs::metadata(path) else { return false };
    #[cfg(unix)]
    let may_run = std::os::unix::fs::PermissionsExt::mode(&meta.permissions()) & 0o111 != 0;
    #[cfg(not(unix))]
    let may_run = true;
    meta.is_file() && may_run
}

/// The files below `folder`, by their paths. None: there are too many, or too much is in them.
fn files_below(folder: &Path) -> Option<Vec<PathBuf>> {
    let (mut out, mut todo, mut bytes) = (Vec::new(), vec![(folder.to_path_buf(), 0)], 0);
    while let Some((at, deep)) = todo.pop() {
        for entry in std::fs::read_dir(at).into_iter().flatten().flatten() {
            let path = entry.path();
            if entry.file_type().is_ok_and(|kind| kind.is_dir()) {
                if deep == DEEP {
                    return None;
                }
                todo.push((path, deep + 1));
                continue;
            }
            bytes += std::fs::metadata(&path).map_or(0, |meta| meta.len());
            if out.len() == MOST_FILES || bytes > MOST_BYTES {
                return None;
            }
            out.push(path);
        }
    }
    out.sort();
    Some(out)
}

impl Orders {
    fn read(tree: &Tree) -> Self {
        let mut orders = Self::default();
        let Some(all) = Git::at(&tree.root).ok().and_then(|git| settings_of(&git)) else {
            orders.unread = true;
            return orders;
        };
        let mut values: BTreeMap<&str, Vec<String>> = BTreeMap::new();
        for set in all.iter().filter(|set| counts(&set.name)) {
            values.entry(&set.name).or_default().push(format!("{}{:?}", u8::from(set.own), set.value));
        }
        orders.prints = values.into_iter().map(|(name, all)| (name.to_string(), print_of(&all.join("\n")))).collect();
        let last = |name: &str| all.iter().rev().find(|set| set.name == name);
        let own = || all.iter().filter(|set| set.own && set.value.as_deref().is_some_and(|value| !value.is_empty()));
        let ends = |set: &&Setting, ends: &[&str]| ends.iter().any(|end| set.name.ends_with(end));
        if last("commit.gpgsign").is_some_and(is_on) {
            let signs = own().filter(|set| set.name.starts_with("gpg."));
            orders.signs = signs
                .filter(|set| ends(set, &[".program", ".defaultkeycommand"]))
                .map(|set| set.name.clone())
                .collect();
        }
        let speaks = own().filter(|set| {
            matches!(&*set.name, "core.sshcommand" | "core.askpass" | "core.gitproxy")
                || set.name.starts_with("credential.") && ends(set, &[".helper"])
                || set.name.starts_with("remote.") && ends(set, &[".receivepack", ".uploadpack", ".vcs"])
        });
        orders.speaks = speaks.map(|set| set.name.clone()).collect();
        orders.hooks_of_settings(&all);
        match hooks_folder(tree, &all) {
            Some(folder) => orders.hooks_of_folder(tree, &folder),
            None => orders.unread = true,
        }
        orders
    }

    /// Those that stand in the settings (git 2.54): `hook.<name>.event`, each with the command it runs.
    fn hooks_of_settings(&mut self, all: &[Setting]) {
        let of = |set: &Setting, what: &str| Some(set.name.strip_prefix("hook.")?.strip_suffix(what)?.to_string());
        let mut events: BTreeMap<String, Vec<String>> = BTreeMap::new();
        for set in all {
            if let (Some(name), Some(event)) = (of(set, ".event"), &set.value) {
                let its = events.entry(name).or_default();
                // An empty one takes back those before it.
                if event.is_empty() {
                    its.clear()
                } else {
                    its.push(event.clone())
                }
            }
        }
        for (name, its) in events {
            let is_off =
                all.iter().rev().find(|set| of(set, ".enabled").as_ref() == Some(&name)).is_some_and(|set| !is_on(set));
            if !is_off {
                self.hooks.extend(its.into_iter().map(|event| (event, name.clone())));
            }
        }
    }

    /// Those that lie in the folder for them.
    fn hooks_of_folder(&mut self, tree: &Tree, folder: &Path) {
        for event in COMMIT.iter().chain(&["pre-push"]) {
            let ends: &[&str] = if cfg!(windows) { &["", ".exe"] } else { &[""] };
            if ends.iter().any(|end| is_active(&folder.join(format!("{event}{end}")))) {
                self.hooks.push((event.to_string(), event.to_string()));
            }
        }
        if self.hooks.is_empty() {
            return;
        }
        // What a hook in the project calls lies beside it or in the folder above: `.husky/_/pre-commit` runs
        // `.husky/pre-commit`.
        let real = |path: &Path| std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
        let (root, folder) = (real(&tree.root), real(folder));
        let inside = folder.strip_prefix(&root).ok().filter(|_| !folder.starts_with(real(&tree.common())));
        let above = inside.and_then(|rest| Some(root.join(rest.components().next()?)));
        let files = above.as_deref().and_then(files_below).or_else(|| files_below(&folder));
        let Some(files) = files else {
            self.unread = true;
            return;
        };
        for path in files {
            let here = path.strip_prefix(&root).ok().filter(|_| inside.is_some());
            let name = here.map_or_else(|| format!("/{}", path.display()), |rest| format!("/./{}", rest.display()));
            let text = std::fs::read(&path).unwrap_or_default();
            let leads = std::fs::read_link(&path).map(|to| to.display().to_string()).unwrap_or_default();
            let what = format!("{}\n{leads}\n{}", is_active(&path), print_of(&String::from_utf8_lossy(&text)));
            self.prints.insert(name.replace('\\', "/"), print_of(&what));
            if text.len() <= LONG {
                self.says.push_str(&String::from_utf8_lossy(&text));
                self.says.push('\n');
            }
        }
    }

    /// What is another than `then` of all that has a say in this step, by its name. `elsewhere`: that was another work tree
    /// of the same repository, which has files of its own.
    fn moved(&self, then: &Prints, step: Step, elsewhere: bool) -> BTreeSet<String> {
        let names = self.prints.keys().chain(then.keys()).filter(|name| self.prints.get(*name) != then.get(*name));
        names.filter(|name| step.minds(name) && !(elsewhere && name.starts_with("/./"))).cloned().collect()
    }
}

// ── How it was ────────────────────────────────────────────────────────────────

/// What a session has found in one work tree.
struct Found {
    root: PathBuf,
    /// The repository's own folder, which its work trees share.
    common: PathBuf,
    prints: Prints,
    /// It was so before the session had done anything.
    sure: bool,
}

struct Session {
    /// When its first turn began, as far as Nobi was there.
    began: u64,
    found: Vec<Found>,
}

static SESSIONS: Mutex<Option<HashMap<String, Session>>> = Mutex::new(None);

fn sessions() -> MutexGuard<'static, Option<HashMap<String, Session>>> {
    SESSIONS.lock().unwrap_or_else(PoisonError::into_inner)
}

/// A turn of `session` begins in `cwd`. Of each work tree only the first time counts. `late`: with a call that is on its
/// way already, so that nobody saw how things were before.
pub fn begins(session: &str, cwd: &Path, late: bool) {
    let Some(tree) = Tree::around(cwd) else { return };
    let began = {
        let mut all = sessions();
        let all = all.get_or_insert_default();
        let is_first = !all.contains_key(session);
        let its = all.entry(session.to_string()).or_insert_with(|| Session { began: now_ms(), found: Vec::new() });
        if its.found.iter().any(|found| found.root == tree.root) {
            return;
        }
        (!is_first).then_some(its.began)
    };
    let orders = Orders::read(&tree);
    // One that it comes to later it may have written to before.
    let sure = !orders.unread && !late && began.is_none_or(|began| !touched_since(&tree, &orders, began));
    let common = tree.common();
    let found = Found {
        common: std::fs::canonicalize(&common).unwrap_or(common),
        root: tree.root,
        prints: orders.prints,
        sure,
    };
    if let Some(its) = sessions().get_or_insert_default().get_mut(session) {
        its.found.push(found);
    }
}

/// Whether the settings or a file of the hooks' folder were written since.
fn touched_since(tree: &Tree, orders: &Orders, moment: u64) -> bool {
    let settings = [tree.common().join("config"), tree.git_folder().join("config.worktree")];
    let files = orders.prints.keys().filter_map(|name| match name.strip_prefix("/./") {
        Some(rest) => Some(tree.root.join(rest)),
        None => name.strip_prefix('/').map(PathBuf::from),
    });
    let there = settings.into_iter().chain(files).filter(|path| path.exists());
    there.into_iter().any(|path| snap::came_since(&path, moment))
}

/// The session is over.
pub fn forget(session: &str) {
    sessions().get_or_insert_default().remove(session);
}

/// Goes through what the sessions that are still there have found in this repository: who, whether it was before they had
/// done anything, whether it was in this very work tree, and what is another now.
fn look_back(tree: &Tree, orders: &Orders, step: Step, mut each: impl FnMut(&str, bool, bool, BTreeSet<String>)) {
    let common = std::fs::canonicalize(tree.common()).unwrap_or_else(|_| tree.common());
    for (id, its) in sessions().iter().flatten() {
        for found in its.found.iter().filter(|found| found.common == common) {
            let here = found.root == tree.root;
            each(id, found.sure, here, orders.moved(&found.prints, step, !here));
        }
    }
}

/// Whether all of it is what this session and every other that is still there have found.
fn is_known(session: &str, tree: &Tree, orders: &Orders, step: Step) -> bool {
    let (mut its_own, mut all) = (false, true);
    look_back(tree, orders, step, |id, sure, here, moved| {
        its_own |= id == session && here;
        all &= sure && moved.is_empty();
    });
    its_own && all
}

/// What any of them has found otherwise.
fn moved(tree: &Tree, orders: &Orders, step: Step) -> BTreeSet<String> {
    let mut all = BTreeSet::new();
    look_back(tree, orders, step, |_, _, _, moved| all.extend(moved));
    all
}

/// Nothing would run, and yet a step may be another one than it was as somebody came. Then it is what has gone, by name: a
/// hook, or the signature. Or, with no name, it is where a push goes to: that its user reads on the card, but not that it
/// was elsewhere a while ago.
fn taken_away(tree: &Tree, orders: &Orders, step: Step) -> Option<Vec<String>> {
    let moved = moved(tree, orders, step);
    let gone = |name: &String| match name.strip_prefix('/') {
        Some(path) => {
            let last = path.rsplit('/').next().unwrap_or_default();
            step.events().contains(&last.trim_end_matches(".exe")).then(|| last.to_string())
        }
        None => {
            let signs = matches!(step, Step::Commit { .. }) && matches!(&**name, "commit.gpgsign" | "user.signingkey");
            (signs || name.starts_with("hook.") || name == "core.hookspath").then(|| name.clone())
        }
    };
    let gone: BTreeSet<String> = moved.iter().filter_map(gone).collect();
    if !gone.is_empty() {
        return Some(gone.into_iter().collect());
    }
    let leads = |name: &String| match name.split_once('.') {
        Some(("core", last)) => matches!(last, "sshcommand" | "askpass" | "gitproxy"),
        Some((section, _)) => {
            matches!(section, "remote" | "url" | "http" | "https" | "credential" | "protocol" | "ssh" | "push")
        }
        None => false,
    };
    (step == Step::Push && moved.iter().any(leads)).then(Vec::new)
}

/// What a `package.json` has its helpers do.
fn in_package(text: &[u8]) -> Option<Vec<serde_json::Value>> {
    let package: serde_json::Value = serde_json::from_slice(text).ok()?;
    Some(IN_PACKAGE.iter().map(|name| package[name].clone()).collect())
}

/// Of the files that sessions have written here, those that what runs takes its orders from.
fn taken_from(root: &Path, written: &BTreeSet<String>, says: &str) -> Vec<String> {
    let gives = |name: &&String| {
        let last = name.rsplit('/').next().unwrap_or_default();
        if last == "package.json" {
            let now = in_package(&std::fs::read(root.join(name)).unwrap_or_default());
            let same = |then: Option<Vec<u8>>| now.is_some() && then.and_then(|then| in_package(&then)) == now;
            return !snap::as_it_was(root, name).into_iter().all(same);
        }
        // A name of its own, and not a word that any script has: `lint.mjs`, `scripts/check`.
        let is_named =
            says.contains(name.as_str()) && name.contains(['/', '.']) || last.contains('.') && says.contains(last);
        crate::checks::gives_orders(last) || HELPERS.iter().any(|start| last.starts_with(start)) || is_named
    };
    written.iter().filter(gives).cloned().collect()
}

/// How `step` may go in the work tree `root`. `filters`: those that the files of the commit go through and that the
/// repository has set up itself.
pub fn go(session: &str, root: &Path, step: Step, filters: &[String]) -> Go {
    let Some(tree) = Tree::around(root) else { return Go::No { what: Vec::new(), changed: Vec::new() } };
    let orders = Orders::read(&tree);
    let mut what: Vec<String> = Vec::new();
    let hooks = orders.hooks.iter().filter(|(event, _)| step.events().contains(&event.as_str())).map(|(_, name)| name);
    let programs = if step == Step::Push { &orders.speaks } else { &orders.signs };
    for name in hooks.chain(programs.iter()).chain(filters) {
        if !what.contains(name) {
            what.push(name.clone());
        }
    }
    // One that has read orders meant for its agent is believed in nothing.
    let known = || !crate::trap::wary(session) && is_known(session, &tree, &orders, step);
    if orders.unread {
        return Go::No { what, changed: Vec::new() };
    }
    if what.is_empty() {
        // Another branch is checked out with or without a hook that looks on.
        let gone = if step == Step::Switch { None } else { taken_away(&tree, &orders, step) };
        return gone.map_or(Go::Own, |what| Go::No { what, changed: Vec::new() });
    }
    let changed = taken_from(&tree.root, &snap::all_changed(&tree.root), &orders.says);
    if known() && changed.is_empty() {
        return Go::Typed(what);
    }
    Go::No { what, changed }
}
