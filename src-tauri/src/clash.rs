//! Whether two work trees of a project could be put together: what git would say if somebody merged them now, with all
//! that is in no commit yet, and without a branch, an index or a file of either being touched.
//!
//! Each is taken as it is (`snap.rs`), as a commit that only Nobi has, and git merges the two in its memory. It speaks of
//! lines: that nothing clashes doesn't mean that what comes of it works.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::Serialize;

use crate::far::Here;
use crate::snap;
use crate::worktree::Tree;
use crate::worktrees::git::{Git, Trouble};

/// Other work trees looked at, and files named of each.
const MOST_TREES: usize = 6;
const MOST_FILES: usize = 50;
const PATIENCE: Duration = Duration::from_secs(8);

/// Another work tree, beside the one asked about.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize)]
pub struct Clash {
    pub root: String,
    /// The branch it is on, or the start of its commit.
    pub branch: String,
    /// The commit both come from, its start.
    pub base: String,
    /// Files whose lines git can't put together.
    pub files: Vec<String>,
    /// Files both have changed, which git can put together.
    pub both: Vec<String>,
    /// Files it has changed since that commit.
    pub changed: usize,
}

#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize)]
pub struct Clashes {
    pub others: Vec<Clash>,
    /// So many more work trees weren't looked at.
    pub more: usize,
    /// "old": git is older than 2.38 and can't tell. "failed".
    pub why: Option<&'static str>,
}

/// `git version 2.43.0.windows.1`: whether it merges without a work tree.
fn is_new_enough(said: &str) -> bool {
    let number = said.split(' ').find(|word| word.starts_with(|c: char| c.is_ascii_digit())).unwrap_or_default();
    let mut parts = number.split('.').map(|part| part.parse::<u32>().unwrap_or(0));
    (parts.next().unwrap_or(0), parts.next().unwrap_or(0)) >= (2, 38)
}

/// The folders of a repository's work trees, by `git worktree list --porcelain`.
fn folders_in(said: &str) -> Vec<PathBuf> {
    let of = |block: &str| {
        let folder = block.lines().find_map(|line| line.strip_prefix("worktree "))?;
        let there = !block.lines().any(|line| line == "bare" || line.starts_with("prunable"));
        there.then(|| PathBuf::from(folder))
    };
    said.replace("\r\n", "\n").split("\n\n").filter_map(of).collect()
}

/// Takes a work tree as it is (`snap::tree_of`).
type Take<'a> = dyn Fn(&Tree) -> Option<(String, PathBuf, PathBuf)> + 'a;

/// What only Nobi has of a work tree: a commit of all that is in it, on the one it stands on.
struct Taken {
    commit: String,
    objects: PathBuf,
}

/// In a git that writes there and reads what lies in all of `from`.
fn git_in(folder: &Path, store: &Path, from: &[&Path]) -> Result<Git, Trouble> {
    std::fs::create_dir_all(store).map_err(|why| Trouble::Said(why.to_string()))?;
    Ok(Git::apart(folder, &store.join("index"), store, from)?.within(PATIENCE))
}

/// Its name on the commits it makes for itself: git wants one, and a time, which mustn't make two of the same differ.
const NOBODY: [&str; 6] = ["-c", "user.name=nobi", "-c", "user.email=nobi@localhost", "-c", "commit.gpgSign=false"];

fn commit_of(tree: &Tree, take: &Take) -> Option<Taken> {
    let head = tree.head().filter(|head| !head.is_empty())?;
    let (made, objects, theirs) = take(tree)?;
    let git = git_in(&tree.root, &objects, &[&theirs]).ok()?;
    let mut args = NOBODY.to_vec();
    args.extend(["commit-tree", "-p", &head, "-m", "nobi", &made]);
    Some(Taken { commit: git.say(&args).ok()?, objects })
}

fn between(git: &Git, one: &str, other: &str) -> Result<Clash, Trouble> {
    let base = git.say(&["merge-base", one, other])?;
    let names = |commit: &str| git.list(&["diff-tree", "-r", "--no-renames", "--name-only", "-z", &base, commit]);
    let (ours, theirs) = (names(one)?.into_iter().collect::<HashSet<_>>(), names(other)?);
    let changed = theirs.len();
    let mut both: Vec<String> = theirs.into_iter().filter(|name| ours.contains(name)).collect();
    // First the tree that came of it, then the files that didn't go together.
    let (_, said) = git.agrees(&["merge-tree", "--write-tree", "--name-only", "--no-messages", "-z", one, other])?;
    let mut files: Vec<String> = Vec::new();
    for name in said.into_iter().skip(1) {
        if !files.contains(&name) {
            files.push(name);
        }
    }
    both.retain(|name| !files.contains(name));
    both.sort();
    files.truncate(MOST_FILES);
    both.truncate(MOST_FILES);
    Ok(Clash { base: base.chars().take(7).collect(), files, both, changed, ..Clash::default() })
}

fn clashes(cwd: &Path, take: &Take) -> Clashes {
    let failed = || Clashes { why: Some("failed"), ..Clashes::default() };
    let Some(tree) = Tree::around(cwd) else { return Clashes::default() };
    let Ok(git) = Git::at(&tree.root) else { return Clashes::default() };
    let Ok(said) = git.say(&["worktree", "list", "--porcelain"]) else { return failed() };
    let real = |path: &Path| std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let own = real(&tree.root);
    let mut others: Vec<Tree> = folders_in(&said)
        .iter()
        .filter(|folder| real(folder) != own)
        .filter_map(|folder| Tree::around(folder))
        .collect();
    if others.is_empty() {
        return Clashes::default();
    }
    if !git.say(&["version"]).is_ok_and(|said| is_new_enough(&said)) {
        return Clashes { why: Some("old"), ..Clashes::default() };
    }
    let more = others.len().saturating_sub(MOST_TREES);
    others.truncate(MOST_TREES);
    let Some(ours) = commit_of(&tree, take) else { return failed() };
    let theirs = tree.common().join("objects");
    let look = |other: &Tree| {
        let taken = commit_of(other, take)?;
        let git = git_in(&tree.root, &ours.objects, &[&theirs, &taken.objects]).ok()?;
        let clash = between(&git, &ours.commit, &taken.commit).ok()?;
        let (root, branch) = (other.root.to_string_lossy().into_owned(), other.stands_on().unwrap_or_default());
        Some(Clash { root, branch, ..clash })
    };
    let looked: Vec<Clash> = others.iter().filter_map(look).collect();
    let why = (looked.len() < others.len()).then_some("failed");
    Clashes { others: looked, more, why }
}

/// The project's other work trees, and whether what is in them goes together with what is in this one.
#[tauri::command]
pub async fn tree_clashes(cwd: Here) -> Clashes {
    let look = move || clashes(Path::new(&cwd), &snap::tree_of);
    // Not on one of the few threads that answer the agents.
    tauri::async_runtime::spawn_blocking(look).await.unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::worktree::testing::Repo;

    #[test]
    fn a_git_that_can_t_is_known_by_its_version() {
        for (said, can) in [
            ("git version 2.43.0", true),
            ("git version 2.38.1.windows.1", true),
            ("git version 3.0", true),
            ("git version 2.37.7 (Apple Git-117)", false),
            ("git version 1.9", false),
            ("", false),
        ] {
            assert_eq!(is_new_enough(said), can, "{said}");
        }
        let said = "worktree /a b\nHEAD 1\nbranch refs/heads/main\n\nworktree /bare\nbare\n\nworktree /gone\nHEAD 2\ndetached\nprunable gitdir file points to non-existent location\n";
        assert_eq!(folders_in(said), [PathBuf::from("/a b")]);
    }

    /// Everything git keeps of the repository, but for its log of worktree list.
    fn state(repo: &Repo, trees: &[&Repo]) -> Vec<String> {
        let mut out = vec![repo.git(&["for-each-ref"]).unwrap(), repo.git(&["count-objects", "-v"]).unwrap()];
        out.extend(trees.iter().map(|tree| tree.git(&["status", "--porcelain=v2"]).unwrap()));
        out
    }

    #[test]
    fn two_work_trees_are_put_together_in_the_mind_only() {
        let Some(repo) = Repo::new("clash") else { return };
        let git = Git::at(&repo.0).unwrap();
        if !is_new_enough(&git.say(&["version"]).unwrap()) {
            return;
        }
        let lines = |change: &[(usize, &str)]| {
            let mut all: Vec<String> = (1..=30).map(|n| format!("line {n}")).collect();
            change.iter().for_each(|(n, text)| all[n - 1] = (*text).to_string());
            all.join("\n") + "\n"
        };
        for name in ["same.txt", "far.txt", "goes.txt", "\u{f6}teki dosya.txt", "one.txt"] {
            repo.write(name, &lines(&[]), 100);
        }
        repo.write(".gitattributes", "*.lock merge=own\n", 100);
        repo.write("a.lock", "0\n", 100);
        repo.commit();
        let ran = repo.at("../clash-ran");
        let _ = std::fs::remove_file(&ran);
        repo.git(&["config", "merge.own.driver", &format!("touch '{}'", ran.display())]).unwrap();
        repo.git(&["worktree", "add", "-q", "-b", "fix/login", "../clash-one"]).unwrap();
        repo.git(&["worktree", "add", "-q", "-b", "other", "../clash-two"]).unwrap();
        let folder = |name: &str| Repo(repo.0.parent().unwrap().join(name));
        let (one, two) = (folder("clash-one"), folder("clash-two"));

        // One has committed some of it, the other nothing.
        one.write("same.txt", &lines(&[(5, "one's")]), 0);
        one.write("far.txt", &lines(&[(2, "one's")]), 0);
        one.commit();
        one.write("goes.txt", &lines(&[(9, "one's")]), 0);
        one.write("\u{f6}teki dosya.txt", &lines(&[(9, "one's")]), 0);
        one.write("born.txt", "one\n", 0);
        one.write("a.lock", "1\n", 0);
        two.write("same.txt", &lines(&[(5, "two's")]), 0);
        two.write("far.txt", &lines(&[(29, "two's")]), 0);
        two.write("\u{f6}teki dosya.txt", &lines(&[(9, "two's")]), 0);
        two.write("born.txt", "two\n", 0);
        two.write("a.lock", "2\n", 0);
        std::fs::remove_file(two.at("goes.txt")).unwrap();
        let before = state(&repo, &[&repo, &one, &two]);

        let store = std::env::temp_dir().join(format!("nobi-clash-{}", std::process::id()));
        let take = |tree: &Tree| snap::tests::tree_in(tree, &store);
        let found = clashes(&one.0, &take);
        assert_eq!((found.why, found.more, found.others.len()), (None, 0, 2));
        let of = |found: &Clashes, name: &str| found.others.iter().find(|one| one.branch == name).unwrap().clone();
        let main = of(&found, "main");
        assert_eq!((main.files.len(), main.both.len(), main.changed), (0, 0, 0), "nothing was done there");
        let other = of(&found, "other");
        assert_eq!(PathBuf::from(&other.root), two.0);
        let mut files = other.files.clone();
        files.sort();
        assert_eq!(files, ["a.lock", "born.txt", "goes.txt", "same.txt", "\u{f6}teki dosya.txt"]);
        assert_eq!((other.both, other.changed, other.base.len()), (vec!["far.txt".to_string()], 6, 7));
        assert_eq!(state(&repo, &[&repo, &one, &two]), before, "nothing in the repository is another");
        assert!(!ran.exists(), "and no program of the repository's ran");
        assert_eq!(of(&clashes(&two.0, &take), "fix/login").files.len(), 5, "the same from the other side");

        // Alone, there is nothing to say.
        for name in ["../clash-one", "../clash-two"] {
            repo.git(&["worktree", "remove", "--force", name]).unwrap();
        }
        assert_eq!(clashes(&repo.0, &take), Clashes::default());
        let _ = std::fs::remove_dir_all(&store);
    }
}
