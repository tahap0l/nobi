//! The commit: the files as they were shown, on the branch and with the message that stood there, and nothing else.
//!
//! What is shown is a picture of the folder (`snap::Picture`). The commit is made of what is in it: its contents go into
//! the repository, an index of its own is made of the last commit and of them, and `git commit` commits that index. So a
//! file that was written since goes along as it was shown and stays a change, and what somebody has staged stays staged.
//! It is git's own commit all the same, with the user's name and signature, and with the hooks wherever `orders.rs` lets
//! them run: they find in the index what is to be committed, as ever.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;

use super::orders::{self, Go, Step};
use super::Sorry;
use crate::audit::now_ms;
use crate::checks::{self, Running};
use crate::snap::{File, Picture};
use crate::worktree::Tree;
use crate::worktrees::git::{Git, Trouble};
use crate::worktrees::{self, head_of};
use crate::{redact, risk};

/// Files that are shown by name; of more there is a number.
const MOST_SHOWN: usize = 300;
/// A hook may run the project's tests.
const PATIENCE: Duration = Duration::from_secs(15 * 60);
/// So many objects are written one by one, each to a file: git's own limit at a fetch.
const LOOSE: usize = 100;
/// So long somebody else may have the repository's index.
const BUSY: Duration = Duration::from_secs(3);
/// A message, in characters, and a branch's name.
pub const LONGEST: usize = 20_000;
const LONGEST_NAME: usize = 200;

/// A file that a commit could have.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    #[serde(flatten)]
    pub file: File,
    /// The session has changed it.
    pub mine: bool,
    /// It had changes before the session came to it.
    pub before: bool,
    /// Keys are kept in it, or there is one in a line that is new.
    pub secret: bool,
    /// It is another repository in this one.
    pub repo: bool,
}

/// How a step may go, for the page (`orders::Go`).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Way {
    /// "own", "typed" or "no".
    pub go: &'static str,
    /// The hooks that run with it, or stand in its way.
    pub what: Vec<String>,
    pub changed: Vec<String>,
}

impl From<Go> for Way {
    fn from(go: Go) -> Self {
        let (go, what, changed) = match go {
            Go::Own => ("own", Vec::new(), Vec::new()),
            Go::Typed(what) => ("typed", what, Vec::new()),
            Go::No { what, changed } => ("no", what, changed),
        };
        Self { go, what, changed }
    }
}

/// What a commit could have, as the page shows it.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Work {
    /// Stands for the picture.
    pub id: String,
    pub files: Vec<Row>,
    /// So many more that the session has changed, and so many others.
    pub more_mine: usize,
    pub more_others: usize,
    /// All of them were looked through for keys.
    pub looked: bool,
    /// Files nobody could read: they can't be in it.
    pub missed: usize,
    pub way: Way,
}

/// What was shown, for as long as its page is open.
pub struct Shown {
    picture: Picture,
    /// Those that aren't named: the session's, and the others.
    more: [Vec<String>; 2],
}

/// What the user wants committed.
pub struct Wanted<'a> {
    pub files: &'a [String],
    /// And all those of the session's that aren't named, and all the others.
    pub more_mine: bool,
    pub more_others: bool,
    /// Another branch than the one it stands on, made for this.
    pub branch: Option<&'a str>,
    pub message: &'a str,
}

/// It is there.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Made {
    /// The start of its name.
    pub commit: String,
    pub files: usize,
}

/// Its name says that it holds secrets.
pub(super) fn is_secret(root: &Path, file: &str) -> bool {
    risk::is_secret_file(&slashed(&root.join(file)))
}

/// Takes a picture of the folder and lays it out: what is named, in which order, and what is set apart.
pub fn show(session: &str, cwd: &Path) -> Result<(Arc<Shown>, Work), Sorry> {
    lay_out(Picture::take(session, cwd).map_err(Sorry::word)?, session)
}

pub(super) fn lay_out(picture: Picture, session: &str) -> Result<(Arc<Shown>, Work), Sorry> {
    let with_keys = picture.with_a_line(&redact::holds_a_key);
    let looked = with_keys.is_some();
    let with_keys = with_keys.unwrap_or_default();
    let of = |file: File| Row {
        mine: picture.mine.contains(&file.file),
        before: picture.before.contains(&file.file),
        secret: !file.gone && (with_keys.contains(&file.file) || is_secret(&picture.root, &file.file)),
        repo: picture.entry(&file.file).is_some_and(|now| now.as_ref().is_some_and(|(mode, _)| mode == "160000")),
        file,
    };
    // What needs a look is named in any case, then the session's own.
    let (mut rows, mut rest): (Vec<Row>, Vec<Row>) =
        picture.files.iter().cloned().map(of).partition(|row| row.secret || row.repo);
    rest.sort_by_key(|row| !row.mine);
    let more = rest.split_off(rest.len().min(MOST_SHOWN));
    rows.append(&mut rest);
    let (mine, others): (Vec<Row>, Vec<Row>) = more.into_iter().partition(|row| row.mine);
    rows.sort_by(|a, b| (!a.mine, &a.file.file).cmp(&(!b.mine, &b.file.file)));
    let mut files: Vec<File> = rows.iter().map(|row| row.file.clone()).collect();
    picture.with_diffs(&mut files);
    rows.iter_mut().zip(files).for_each(|(row, file)| row.file = file);
    let names = |rows: &[Row]| rows.iter().map(|row| row.file.file.clone()).collect::<Vec<_>>();
    let shown = Shown { more: [names(&mine), names(&others)], picture };
    let way = shown.way(session, rows.iter().filter(|row| row.mine).map(|row| row.file.file.as_str()));
    let work = Work {
        id: shown.picture.id.clone(),
        files: rows,
        more_mine: mine.len(),
        more_others: others.len(),
        looked,
        missed: shown.picture.missed,
        way,
    };
    Ok((Arc::new(shown), work))
}

fn slashed(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/")
}

/// The filter each of `names` goes through, where it goes through one.
fn filters_of(git: &Git, names: &BTreeSet<&str>) -> Result<HashMap<String, String>, Trouble> {
    let input: Vec<u8> = names.iter().flat_map(|name| [name.as_bytes(), b"\0"].concat()).collect();
    let said = git.fed(&["check-attr", "-z", "--stdin", "filter"], input)?;
    let said: Vec<String> = said.split(|b| *b == 0).map(|part| String::from_utf8_lossy(part).into_owned()).collect();
    // A name, "filter", and what it says.
    let set = said.as_chunks::<3>().0.iter().filter(|one| !matches!(&*one[2], "unspecified" | "unset" | "set"));
    Ok(set.map(|[name, _, filter]| (name.clone(), filter.clone())).collect())
}

/// A name for a branch that git takes and that nobody has. Rejects with "branch", or "taken".
pub fn free_branch(git: &Git, name: &str) -> Result<String, Sorry> {
    let name = name.trim();
    let whole = format!("refs/heads/{name}");
    let is_one = !name.is_empty() && name.len() <= LONGEST_NAME && !name.starts_with('-') && name != "HEAD";
    if !is_one || git.say(&["check-ref-format", &whole]).is_err() {
        return Err(Sorry::word("branch"));
    }
    // git keeps them as files in most repositories: where there is `a`, there is no room for `a/b`.
    let all = git.say(&["for-each-ref", "--format=%(refname)", "refs/heads"])?;
    let in_the_way = |other: &str| {
        let (one, other) = (whole.to_lowercase(), other.to_lowercase());
        one == other || one.starts_with(&format!("{other}/")) || other.starts_with(&format!("{one}/"))
    };
    if all.lines().any(in_the_way) {
        return Err(Sorry::word("taken"));
    }
    Ok(name.to_string())
}

/// An index for one commit, beside the repository's own, which git makes in the same place for `git commit -- <files>`.
struct OwnIndex(PathBuf);

impl OwnIndex {
    fn new(tree: &Tree) -> Self {
        let here = tree.git_folder();
        let own = Self(here.join(format!("nobi-index-{}-{}", std::process::id(), now_ms())));
        // What git knows of the files' times comes along, or it would read all of them anew.
        let _ = std::fs::copy(here.join("index"), &own.0);
        own
    }
}

impl Drop for OwnIndex {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
        let _ = std::fs::remove_file(self.0.with_extension("lock"));
    }
}

/// Tells an index what is in it: for each name a mode and an object, or that there is none. `head`: a commit there is, whose
/// name is as long as an object's.
fn into_index<'a>(
    git: &Git,
    head: &str,
    entries: impl Iterator<Item = (&'a str, Option<(&'a str, &'a str)>)>,
) -> Result<(), Trouble> {
    let (mut input, none) = (Vec::new(), "0".repeat(head.len()));
    for (name, entry) in entries {
        let (mode, object) = entry.unwrap_or(("0", &none));
        input.extend_from_slice(format!("{mode} {object} 0\t{name}\0").as_bytes());
    }
    git.fed(&["update-index", "-z", "--index-info"], input).map(drop)
}

impl Shown {
    pub fn id(&self) -> &str {
        &self.picture.id
    }

    pub fn root(&self) -> &Path {
        &self.picture.root
    }

    pub fn picture(&self) -> &Picture {
        &self.picture
    }

    /// What the last commits here are called.
    pub fn subjects(&self) -> Vec<String> {
        let git = Git::at(&self.picture.root);
        git.and_then(|git| git.list(&["log", "-z", "-20", "--no-merges", "--no-show-signature", "--format=%s"]))
            .unwrap_or_default()
    }

    /// Whether these may be committed from here.
    fn way<'a>(&self, session: &str, names: impl Iterator<Item = &'a str>) -> Way {
        let Ok(git) = Git::at(&self.picture.root) else { return Go::Own.into() };
        let filters = self.own_filters(&git, &names.collect()).unwrap_or_default();
        orders::go(session, &self.picture.root, Step::Commit { on_new_branch: true }, &filters).into()
    }

    /// The filters of the repository's own that files of these names go through.
    fn own_filters(&self, git: &Git, names: &BTreeSet<&str>) -> Result<Vec<String>, Trouble> {
        let all: BTreeSet<String> = filters_of(git, names)?.into_values().filter(|one| git.switches_off(one)).collect();
        Ok(all.into_iter().collect())
    }

    /// What the user has ticked. "since": one of them isn't in the picture.
    fn names<'a>(&'a self, wanted: &Wanted<'a>) -> Result<BTreeSet<&'a str>, Sorry> {
        let known: BTreeSet<&str> = self.picture.files.iter().map(|file| file.file.as_str()).collect();
        let mut names: BTreeSet<&str> = wanted.files.iter().map(String::as_str).collect();
        if !names.is_subset(&known) {
            return Err(Sorry::word("since"));
        }
        for (more, all) in [(wanted.more_mine, &self.more[0]), (wanted.more_others, &self.more[1])] {
            names.extend(all.iter().filter(|_| more).map(String::as_str));
        }
        if names.is_empty() {
            return Err(Sorry::word("nothing"));
        }
        Ok(names)
    }

    /// Commits them. Whatever goes wrong, the repository is as it was.
    pub fn commit(&self, session: &str, wanted: &Wanted, running: &Running) -> Result<Made, Sorry> {
        let message = wanted.message.trim();
        if message.is_empty() || message.chars().count() > LONGEST {
            return Err(Sorry::word("message"));
        }
        if super::has_a_key(message) {
            return Err(Sorry::word("key"));
        }
        let (picture, names) = (&self.picture, self.names(wanted)?);
        let tree = Tree::around(&picture.root).filter(|tree| tree.root == picture.root).ok_or(Sorry::word("since"))?;
        let git = Git::at(&picture.root)?;
        if worktrees::is_under_way(&picture.root) || !git.list(&["ls-files", "--unmerged", "-z"])?.is_empty() {
            return Err(Sorry::word("underway"));
        }
        // Somebody has committed meanwhile, or gone to another one: what was shown was held against something else.
        if head_of(&git)? != picture.head {
            return Err(Sorry::word("since"));
        }
        if let Err(Trouble::Said(why)) = git.say(&["var", "GIT_AUTHOR_IDENT"]) {
            return Err(Sorry { said: why, ..Sorry::word("who") });
        }
        wait_for_the_index(&tree)?;
        let on = worktrees::stands(&git)?;
        let new = wanted.branch.filter(|name| name.trim() != on).map(|name| free_branch(&git, name)).transpose()?;
        if on.is_empty() && new.is_none() {
            return Err(Sorry::word("branch"));
        }
        let step = Step::Commit { on_new_branch: new.is_some() };
        let by = match orders::go(session, &picture.root, step, &self.own_filters(&git, &names)?) {
            Go::Own => git.as_own(),
            Go::Typed(_) => git.as_typed(),
            no @ Go::No { .. } => return Err(Sorry::orders(no)),
        };
        let index = OwnIndex::new(&tree);
        self.fill(&git, &by, &index, &names)?;
        let made = new.as_ref().map_or(Ok(()), |new| by.work(&["checkout", "-q", "-b", new]).map_err(Sorry::from));
        let done = made.and_then(|()| self.run(&by.with_index(&index.0), message, running));
        let head = head_of(&git)?;
        // Once it is there, nothing that came after it takes it back: a hook that was too slow, say.
        if head == picture.head {
            if let Some(new) = new.filter(|new| worktrees::stands(&git).as_ref() == Ok(new)) {
                go_back(&git, &on, &new, &head);
            }
            return Err(done.err().unwrap_or(Sorry::word("git")));
        }
        // The repository's own index still has those files as they were before.
        if let Err(why) = wait_for_the_index(&tree).and_then(|()| Ok(catch_up(&git, &picture.head, &head)?)) {
            crate::log::line(format!("finish: the index doesn't know of the commit yet: {}", why.why));
        }
        Ok(Made { commit: head.chars().take(7).collect(), files: names.len() })
    }

    /// Puts what the picture has of `names` into the repository, and into `index` on top of the last commit.
    fn fill(&self, git: &Git, by: &Git, index: &OwnIndex, names: &BTreeSet<&str>) -> Result<(), Sorry> {
        let picture = &self.picture;
        let (known, others): (Vec<&str>, Vec<&str>) = names.iter().partition(|name| picture.entry(name).is_some());
        // Those that git has nothing of are known by their size and time: it takes them from the folder, if they still have both.
        let as_shown = || others.iter().all(|name| picture.is_as_it_was(name) || !picture.root.join(name).exists());
        if !as_shown() {
            return Err(Sorry { names: others.iter().map(|name| name.to_string()).collect(), ..Sorry::word("since") });
        }
        let entries: BTreeMap<&str, Option<(&str, &str)>> = known
            .iter()
            .filter_map(|name| Some((*name, picture.entry(name)?.as_ref().map(|(mode, object)| (&**mode, &**object)))))
            .collect();
        let objects: BTreeSet<&str> =
            entries.values().flatten().filter(|(mode, _)| *mode != "160000").map(|(_, object)| *object).collect();
        if !objects.is_empty() {
            let objects: Vec<&str> = objects.into_iter().collect();
            // It isn't there any more where the session has ended meanwhile, or nothing is to be kept.
            let pack = picture.packed(&objects).map_err(|_| Sorry::word("since"))?;
            // Many stay the one pack they come in, as after a fetch.
            let put: &[&str] =
                if objects.len() > LOOSE { &["index-pack", "--stdin"] } else { &["unpack-objects", "-q"] };
            git.fed(put, pack)?;
        }
        let into = git.with_index(&index.0);
        let base: &[&str] =
            if picture.head.is_empty() { &["read-tree", "--empty"] } else { &["read-tree", "--reset", "HEAD"] };
        into.work(base)?;
        into_index(&into, &picture.head, entries.iter().map(|(name, entry)| (*name, *entry)))?;
        if !others.is_empty() {
            let input: Vec<u8> = others.iter().flat_map(|name| [name.as_bytes(), b"\0"].concat()).collect();
            let add = ["--literal-pathspecs", "add", "--all", "--pathspec-from-file=-", "--pathspec-file-nul"];
            by.with_index(&index.0).fed(&add, input)?;
            if !as_shown() {
                return Err(Sorry {
                    names: others.iter().map(|name| name.to_string()).collect(),
                    ..Sorry::word("since")
                });
            }
        }
        Ok(())
    }

    fn run(&self, by: &Git, message: &str, running: &Running) -> Result<(), Sorry> {
        // The message goes out as it stands there: a line that begins with # is no comment.
        let command = by.command(&["commit", "-q", "--cleanup=whitespace", "-F", "-"]);
        let ended = checks::to_its_end(command, Some(format!("{message}\n").into_bytes()), running, PATIENCE)
            .map_err(|why| Sorry { said: why.to_string(), ..Sorry::word("git") })?;
        let why = match ended.status {
            _ if running.is_stopped() => "stopped",
            _ if ended.late => "late",
            Some(status) if status.success() => return Ok(()),
            // A hook that says no ends with 1; git itself, as when it can't sign, with 128.
            Some(status) if status.code() == Some(128) && self.signs(by) => "sign",
            Some(status) if status.code() == Some(1) => "hook",
            _ => "git",
        };
        Err(Sorry { said: checks::last_lines(&ended.text), ..Sorry::word(why) })
    }

    fn signs(&self, git: &Git) -> bool {
        git.say(&["config", "--type=bool", "--get", "commit.gpgSign"]).as_deref() == Ok("true")
    }
}

/// Somebody else may be at work in the repository, for a moment. Rejects with "busy" when it takes longer.
fn wait_for_the_index(tree: &Tree) -> Result<(), Sorry> {
    let lock = tree.git_folder().join("index.lock");
    let began = std::time::Instant::now();
    while lock.exists() {
        if began.elapsed() > BUSY {
            return Err(Sorry::word("busy"));
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    Ok(())
}

/// Nothing was committed: back to the branch it stood on, and the one that was made for it goes again.
fn go_back(git: &Git, on: &str, new: &str, head: &str) {
    let back = if on.is_empty() {
        git.work(&["update-ref", "--no-deref", "HEAD", head])
    } else {
        git.work(&["symbolic-ref", "HEAD", &format!("refs/heads/{on}")])
    };
    let whole = format!("refs/heads/{new}");
    // Before the first commit there is no branch yet, only its name.
    let gone = back.and_then(|()| if head.is_empty() { Ok(()) } else { git.work(&["update-ref", "-d", &whole, head]) });
    if gone.is_err() {
        crate::log::line("finish: a branch that was made for a commit stays");
    }
}

/// Has the repository's own index know of what a commit changed, and of nothing else.
fn catch_up(git: &Git, before: &str, after: &str) -> Result<(), Trouble> {
    let tree = |commit: &str| match commit {
        "" => {
            Ok(String::from_utf8_lossy(&git.fed(&["hash-object", "-t", "tree", "--stdin"], Vec::new())?).trim().into())
        }
        commit => git.say(&["rev-parse", "--verify", &format!("{commit}^{{tree}}")]),
    };
    let (from, to): (String, String) = (tree(before)?, tree(after)?);
    // ":100644 100644 <before> <after> M", then the name.
    let raw = git.list(&["diff-tree", "-r", "-z", "--raw", "--no-renames", &from, &to])?;
    let entries = raw.as_chunks::<2>().0.iter().filter_map(|[line, name]| {
        let mut parts = line.trim_start_matches(':').split(' ').skip(1);
        let (mode, object) = (parts.next()?, parts.nth(1)?);
        Some((name.as_str(), (mode != "000000").then_some((mode, object))))
    });
    into_index(git, after, entries)
}
