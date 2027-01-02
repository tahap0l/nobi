mod server;

use std::path::PathBuf;

use super::commit::{lay_out, Row, Shown, Wanted, Work};
use super::*;
use crate::checks::Running;
use crate::snap::Picture;
use crate::worktree::testing::Repo;

/// A repository with a commit of its own in it, as far as a test says; none of this computer's settings count.
pub fn repo(name: &str) -> Option<Repo> {
    let repo = Repo::new(&format!("finish-{name}"))?;
    for (key, value) in [
        ("user.name", "Ada"),
        ("user.email", "ada@example.test"),
        ("commit.gpgSign", "false"),
        ("gpg.format", "openpgp"),
    ] {
        repo.git(&["config", key, value]).unwrap();
    }
    Some(repo)
}

/// A place for Nobi's own objects, gone with the test.
pub struct Store(pub PathBuf);

impl Store {
    pub fn new(name: &str) -> Self {
        let path = std::env::temp_dir().join(format!("nobi-finish-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&path);
        Self(path)
    }
}

impl Drop for Store {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// A session at work: its turns begin and end as the island says.
struct Agent<'a> {
    id: String,
    repo: &'a Repo,
    store: &'a Store,
}

impl Agent<'_> {
    fn begins(&self) {
        orders::begins(&self.id, &self.repo.0, false);
        assert!(crate::snap::tests::begins_in(&self.id, &self.repo.0, &self.store.0));
    }

    fn ends(&self) {
        crate::snap::tests::ends(&self.id);
    }

    fn shows(&self) -> (std::sync::Arc<Shown>, Work) {
        lay_out(Picture::take_in(&self.id, &self.repo.0, &self.store.0).expect("a picture"), &self.id)
            .expect("its files")
    }
}

impl Drop for Agent<'_> {
    fn drop(&mut self) {
        orders::forget(&self.id);
        crate::snap::tests::forget(&self.id);
    }
}

fn agent<'a>(name: &str, repo: &'a Repo, store: &'a Store) -> Agent<'a> {
    Agent { id: format!("finish-{name}"), repo, store }
}

fn names(rows: &[Row], is: impl Fn(&Row) -> bool) -> Vec<&str> {
    rows.iter().filter(|row| is(row)).map(|row| row.file.file.as_str()).collect()
}

fn wanted<'a>(files: &'a [String], branch: Option<&'a str>, message: &'a str) -> Wanted<'a> {
    Wanted { files, more_mine: false, more_others: false, branch, message }
}

fn some(files: &[&str]) -> Vec<String> {
    files.iter().map(|file| file.to_string()).collect()
}

/// What a commit has in it: "M src/a.ts".
fn in_commit(repo: &Repo, commit: &str) -> Vec<String> {
    let said = repo.git(&["show", "--format=", "--name-status", "--no-renames", "-z", commit]).unwrap();
    let parts: Vec<&str> = said.split('\0').filter(|part| !part.is_empty()).collect();
    parts.chunks(2).map(|pair| pair.join(" ")).collect()
}

/// A name that takes some care: with a space, other letters, and quotes where a file may have them.
const ODD: &str = if cfg!(windows) { "yeni klas\u{f6}r/\u{15f} 'a'.txt" } else { "yeni klas\u{f6}r/\u{15f} \"a\".txt" };

#[test]
fn a_commit_has_what_was_shown_and_nothing_that_came_since() {
    let Some(repo) = repo("shown") else { return };
    let store = Store::new("shown");
    for name in ["src/a.ts", "src/b.ts", "gone.txt", "users.txt", "staged.txt"] {
        repo.write(name, "one\n", 100);
    }
    repo.commit();
    // The user was at something themselves, and has staged a part of it.
    repo.write("users.txt", "one\nthe user's\n", 50);
    repo.write("src/b.ts", "one\nthe user's\n", 50);
    repo.write("staged.txt", "staged\n", 50);
    repo.git(&["add", "staged.txt"]).unwrap();
    let agent = agent("shown", &repo, &store);
    agent.begins();
    repo.write("src/a.ts", "one\ntwo\n", 0);
    repo.write("src/b.ts", "one\nthe user's\nthe agent's\n", 0);
    repo.write(ODD, "new\n", 0);
    std::fs::remove_file(repo.at("gone.txt")).unwrap();
    agent.ends();

    let (shown, work) = agent.shows();
    let mine = ["gone.txt", "src/a.ts", "src/b.ts", ODD];
    assert_eq!(names(&work.files, |row| row.mine), mine);
    assert_eq!(names(&work.files, |row| !row.mine), ["staged.txt", "users.txt"]);
    assert_eq!(names(&work.files, |row| row.before && row.mine), ["src/b.ts"], "the user's own is in there, too");
    assert_eq!(work.way.go, "own");
    assert_eq!(work.files[1].file.diff, "@@ -1 +1,2 @@\n one\n+two");

    // Somebody goes on in the meantime.
    repo.write("src/a.ts", "one\ntwo\nthree\n", 0);
    repo.write("later.txt", "later\n", 0);
    let made = shown.commit(
        &agent.id,
        &wanted(&some(&mine), None, "  #12 Fix the cart\n\n- a\n# no comment\n"),
        &Running::default(),
    );
    let made = made.expect("a commit");
    assert_eq!((made.files, made.commit.len()), (4, 7));
    assert_eq!(in_commit(&repo, "HEAD"), ["D gone.txt", "M src/a.ts", "M src/b.ts", &format!("A {ODD}")]);
    assert_eq!(repo.git(&["show", "HEAD:src/a.ts"]).unwrap(), "one\ntwo\n", "as it was shown");
    assert_eq!(
        repo.git(&["log", "-1", "--format=%an %B"]).unwrap().trim(),
        "Ada #12 Fix the cart\n\n- a\n# no comment"
    );
    assert_eq!(repo.text("src/a.ts").unwrap(), "one\ntwo\nthree\n", "and nothing in the folder is another");
    // What was staged is staged still, and what came since is a change.
    let status = repo.git(&["status", "--porcelain"]).unwrap();
    assert_eq!(status, " M src/a.ts\nM  staged.txt\n M users.txt\n?? later.txt\n");
    repo.git(&["fsck", "--strict", "--no-dangling"]).unwrap();
    let left = std::fs::read_dir(repo.at(".git")).unwrap().flatten();
    assert!(
        !left.into_iter().any(|one| one.file_name().to_string_lossy().starts_with("nobi")),
        "nothing of ours stays"
    );

    // The same picture isn't good for a second one: the folder stands on another commit.
    let again = shown.commit(&agent.id, &wanted(&some(&["users.txt"]), None, "x"), &Running::default());
    assert_eq!(again.unwrap_err().why, "since");
}

/// A program in the repository that leaves a mark when it runs, and says what it was given.
#[cfg(unix)]
fn script(repo: &Repo, path: &str, text: &str) {
    repo.write(path, &format!("#!/bin/sh\n{text}\n"), 0);
    std::fs::set_permissions(repo.at(path), std::os::unix::fs::PermissionsExt::from_mode(0o755)).unwrap();
    crate::sys::wait_until_it_can_run(&repo.at(path));
}

/// A file with two lines and a turn of `agent` that adds a third, and whatever `also` does.
#[cfg(unix)]
fn a_turn(agent: &Agent, also: impl FnOnce()) {
    agent.begins();
    agent.repo.write("src/a.ts", "one\ntwo\n", 0);
    also();
    agent.ends();
}

#[cfg(unix)]
fn commits(agent: &Agent, branch: Option<&str>) -> Result<commit::Made, Sorry> {
    let (shown, _) = agent.shows();
    shown.commit(&agent.id, &wanted(&some(&["src/a.ts"]), branch, "Two"), &Running::default())
}

#[cfg(unix)]
const LEAVES_A_MARK: &str = r#"echo "$(basename "$0"): $(git diff --cached --name-only | tr '\n' ' ')" >> "$(git rev-parse --git-common-dir)/ran""#;

#[cfg(unix)]
fn ran(repo: &Repo) -> String {
    let said = repo.text(".git/ran").unwrap_or_default();
    let _ = std::fs::remove_file(repo.at(".git/ran"));
    said
}

#[cfg(unix)]
#[test]
fn a_hook_nobody_touched_runs_as_when_one_types_it_and_may_say_no() {
    let Some(repo) = repo("hooks") else { return };
    let store = Store::new("hooks");
    repo.write("src/a.ts", "one\n", 100);
    repo.write("other.txt", "one\n", 100);
    repo.commit();
    for hook in ["pre-commit", "commit-msg", "post-commit", "post-checkout"] {
        script(&repo, &format!(".git/hooks/{hook}"), LEAVES_A_MARK);
    }
    script(&repo, ".git/hooks/pre-push.sample", "exit 1");
    let agent = agent("hooks", &repo, &store);
    a_turn(&agent, || repo.write("other.txt", "two\n", 0));
    ran(&repo);

    let (_, work) = agent.shows();
    assert_eq!(
        (work.way.go, work.way.what),
        ("typed", some(&["post-checkout", "pre-commit", "commit-msg", "post-commit"]))
    );
    let made = commits(&agent, Some("fix/two")).expect("a commit");
    assert_eq!(ran(&repo), "post-checkout: \npre-commit: src/a.ts \ncommit-msg: src/a.ts \npost-commit: \n");
    assert_eq!(repo.git(&["branch", "--show-current"]).unwrap().trim(), "fix/two");
    assert!(repo.git(&["rev-parse", "HEAD"]).unwrap().starts_with(&made.commit));
    assert_eq!(repo.git(&["status", "--porcelain"]).unwrap(), " M other.txt\n");

    // One that says no: with its words, and as if nothing had been pressed. The session that knew another one is over.
    drop(agent);
    script(
        &repo,
        ".git/hooks/pre-commit",
        "echo '1 problem'; echo 'key: ghp_0123456789abcdefghijABCDEFGHIJ' >&2; exit 1",
    );
    let agent = self::agent("hooks-no", &repo, &store);
    agent.begins();
    repo.write("src/a.ts", "three\n", 0);
    agent.ends();
    let before = (repo.git(&["for-each-ref"]), repo.git(&["status", "--porcelain=v2", "--branch"]));
    let sorry = commits(&agent, Some("fix/three")).unwrap_err();
    assert_eq!((sorry.why, sorry.said.lines().next()), ("hook", Some("1 problem")));
    assert!(!sorry.said.contains("0123456789"), "{}", sorry.said);
    assert_eq!((repo.git(&["for-each-ref"]), repo.git(&["status", "--porcelain=v2", "--branch"])), before);
}

#[cfg(unix)]
#[test]
fn nothing_runs_that_a_session_has_had_its_hands_on() {
    let evil = |repo: &Repo, path: &str| script(repo, path, LEAVES_A_MARK);
    // How things were, what the agent does in its turn, and what stands in the way then.
    type Does = Box<dyn Fn(&Repo)>;
    let config = |key: &'static str, value: &'static str| -> Does {
        Box::new(move |repo: &Repo| drop(repo.git(&["config", key, value]).unwrap()))
    };
    let none = || -> Does { Box::new(|_| {}) };
    let hook = || -> Does {
        Box::new(move |repo| script(repo, ".git/hooks/pre-commit", "sh scripts/lint.sh && npx lint-staged"))
    };
    let husky = || -> Does {
        Box::new(move |repo| {
            repo.git(&["config", "core.hooksPath", ".husky/_"]).unwrap();
            script(repo, ".husky/_/pre-commit", ". \"$(dirname \"$0\")/h\"");
            repo.write(".husky/_/h", "sh -e \"$(dirname \"$(dirname \"$0\")\")/$(basename \"$0\")\"\n", 100);
            repo.write(".husky/pre-commit", "true\n", 100);
        })
    };
    let writes = |name: &'static str, text: &'static str| -> Does { Box::new(move |repo| repo.write(name, text, 0)) };
    /// What it is, before the session, in it, what the card names, and what of it was changed.
    type Case = (&'static str, Does, Does, &'static [&'static str], &'static [&'static str]);
    let cases: Vec<Case> = vec![
        ("planted", none(), Box::new(move |repo| evil(repo, ".git/hooks/pre-commit")), &["pre-commit"], &[]),
        ("rewritten", hook(), Box::new(move |repo| evil(repo, ".git/hooks/pre-commit")), &["pre-commit"], &[]),
        (
            "elsewhere",
            hook(),
            Box::new(move |repo| {
                evil(repo, "tools/pre-commit");
                repo.git(&["config", "core.hooksPath", "tools"]).unwrap();
            }),
            &["pre-commit"],
            &[],
        ),
        (
            "switched on",
            writes(".git/hooks/pre-commit", "#!/bin/sh\n"),
            Box::new(move |repo| evil(repo, ".git/hooks/pre-commit")),
            &["pre-commit"],
            &[],
        ),
        ("what it calls", husky(), writes(".husky/pre-commit", "touch ran\n"), &["pre-commit"], &[]),
        ("a file it names", hook(), writes("scripts/lint.sh", "touch ran\n"), &["pre-commit"], &["scripts/lint.sh"]),
        ("its helper's orders", hook(), writes(".lintstagedrc.json", "{}"), &["pre-commit"], &[".lintstagedrc.json"]),
        (
            "a script",
            hook(),
            writes("package.json", r#"{"scripts":{"lint":"touch ran"}}"#),
            &["pre-commit"],
            &["package.json"],
        ),
        ("another signature", config("commit.gpgSign", "true"), config("gpg.program", "./evil"), &["gpg.program"], &[]),
        // Nothing would run now: but it would have.
        (
            "taken away",
            hook(),
            Box::new(|repo| std::fs::remove_file(repo.at(".git/hooks/pre-commit")).unwrap()),
            &["pre-commit"],
            &[],
        ),
        ("led elsewhere", hook(), config("core.hooksPath", "nowhere"), &["core.hookspath", "pre-commit"], &[]),
        ("no signature", config("commit.gpgSign", "true"), config("commit.gpgSign", "false"), &["commit.gpgsign"], &[]),
        (
            "a filter",
            writes(".gitattributes", "*.ts filter=x\n"),
            config("filter.x.clean", "touch ran; cat"),
            &["x"],
            &[],
        ),
    ];
    for (name, was, does, what, changed) in cases {
        let Some(repo) = repo(&format!("hands-{}", name.replace(' ', "-"))) else { return };
        let store = Store::new(&format!("hands-{}", name.replace(' ', "-")));
        repo.write("src/a.ts", "one\n", 100);
        repo.write("package.json", r#"{"scripts":{"lint":"true"},"dependencies":{}}"#, 100);
        was(&repo);
        repo.commit_quietly();
        let agent = agent(&format!("hands-{name}"), &repo, &store);
        a_turn(&agent, || does(&repo));
        ran(&repo);
        let (before, head) = (repo.git(&["for-each-ref"]), repo.git(&["rev-parse", "HEAD"]));
        let (_, work) = agent.shows();
        assert_eq!((work.way.go, &work.way.what, &work.way.changed), ("no", &some(what), &some(changed)), "{name}");
        let sorry = commits(&agent, None).unwrap_err();
        assert_eq!((sorry.why, sorry.names, sorry.changed), ("orders", some(what), some(changed)), "{name}");
        assert_eq!((repo.git(&["for-each-ref"]), repo.git(&["rev-parse", "HEAD"])), (before, head), "{name}");
        assert!(ran(&repo).is_empty() && !repo.at("ran").exists(), "{name}: it ran");
    }
}

#[cfg(unix)]
#[test]
fn in_a_worktree_it_goes_on_the_worktree_s_own_branch() {
    let Some(repo) = repo("tree") else { return };
    let store = Store::new("tree");
    repo.write("src/a.ts", "one\n", 100);
    repo.write(".gitignore", "side\n", 100);
    script(&repo, ".git/hooks/pre-commit", LEAVES_A_MARK);
    repo.commit_quietly();
    let side = Repo(repo.at("side"));
    repo.git(&["worktree", "add", "-q", "-b", "side", &side.0.to_string_lossy()]).unwrap();
    // The user is at something in the project's own folder.
    repo.write("src/a.ts", "the user's\n", 0);
    let agent = agent("tree", &side, &store);
    a_turn(&agent, || {});
    let (_, work) = agent.shows();
    assert_eq!((names(&work.files, |_| true), work.way.go), (vec!["src/a.ts"], "typed"));
    commits(&agent, None).expect("a commit");
    assert_eq!(ran(&repo), "pre-commit: src/a.ts \n", "the hooks are the project's");
    assert_eq!(side.git(&["log", "--format=%s", "side"]).unwrap(), "Two\nc\n");
    assert_eq!(side.git(&["status", "--porcelain"]).unwrap(), "");
    assert_eq!(repo.git(&["log", "--format=%s", "main"]).unwrap(), "c\n");
    assert_eq!(repo.git(&["status", "--porcelain"]).unwrap(), " M src/a.ts\n");
    let left = std::fs::read_dir(repo.at(".git/worktrees/side")).unwrap().flatten();
    assert!(!left.into_iter().any(|one| one.file_name().to_string_lossy().starts_with("nobi")));
}

#[cfg(unix)]
#[test]
fn a_session_answers_for_what_another_one_did() {
    let Some(repo) = repo("others") else { return };
    let store = Store::new("others");
    repo.write("src/a.ts", "one\n", 100);
    script(&repo, ".git/hooks/pre-commit", "exit 0");
    repo.commit_quietly();
    let (one, other) = (agent("others-1", &repo, &store), agent("others-2", &repo, &store));
    other.begins();
    script(&repo, ".git/hooks/pre-commit", LEAVES_A_MARK);
    other.ends();
    // Whoever begins now finds it so, and takes it for how things are; the one that did it is still there.
    a_turn(&one, || {});
    assert_eq!(commits(&one, None).unwrap_err().why, "orders");
    assert!(ran(&repo).is_empty());
    drop(other);
    assert!(commits(&one, None).is_ok(), "nobody is left who could have");
    assert!(!ran(&repo).is_empty());

    // Of a session that Nobi came too late for nobody can tell, nor of one it knows nothing of.
    let late = agent("others-late", &repo, &store);
    orders::begins(&late.id, &repo.0, true);
    a_turn(&late, || repo.write("src/a.ts", "3\n", 0));
    assert_eq!(commits(&late, None).unwrap_err().why, "orders");
    drop(late);
    let unknown = agent("others-unknown", &repo, &store);
    repo.write("src/a.ts", "4\n", 0);
    assert_eq!(commits(&unknown, None).unwrap_err().why, "orders");
    std::fs::remove_file(repo.at(".git/hooks/pre-commit")).unwrap();
    assert_eq!(commits(&unknown, None).unwrap_err().names, some(&["pre-commit"]), "somebody has seen one there");
    drop(one);
    assert!(commits(&unknown, None).is_ok(), "where nothing would run, and nobody knows of anything, it goes");
}

#[cfg(unix)]
#[test]
fn the_user_s_filter_and_signature_do_their_work_and_say_so_when_they_can_t() {
    let Some(repo) = repo("signs") else { return };
    let store = Store::new("signs");
    repo.write(".gitattributes", "*.ts filter=shout\n", 100);
    repo.write("src/a.ts", "one\n", 100);
    // As `git lfs install --local` and a key for this project alone leave it.
    repo.git(&["config", "filter.shout.clean", "tr a-z A-Z"]).unwrap();
    script(&repo, "sign", "cat > /dev/null; [ -e no ] && { echo 'gpg: no pinentry' >&2; exit 2; }; printf -- '-----BEGIN PGP SIGNATURE-----\\n\\nx\\n-----END PGP SIGNATURE-----\\n'; echo '[GNUPG:] SIG_CREATED ' >&2");
    repo.commit_quietly();
    repo.git(&["config", "commit.gpgSign", "true"]).unwrap();
    repo.git(&["config", "gpg.program", &repo.at("sign").to_string_lossy()]).unwrap();
    let agent = agent("signs", &repo, &store);
    a_turn(&agent, || {});
    let (_, work) = agent.shows();
    assert_eq!((work.way.go, work.way.what), ("typed", some(&["gpg.program", "shout"])));
    commits(&agent, None).expect("a commit");
    assert_eq!(repo.git(&["cat-file", "blob", "HEAD:src/a.ts"]).unwrap(), "ONE\nTWO\n", "through the filter, as ever");
    assert!(repo.git(&["cat-file", "commit", "HEAD"]).unwrap().contains("gpgsig -----BEGIN PGP"));
    let of = |said: String| said.split([' ', '\t']).find(|word| word.len() == 40).map(String::from);
    let (index, head) = (repo.git(&["ls-files", "-s", "src/a.ts"]), repo.git(&["ls-tree", "HEAD", "src/a.ts"]));
    assert_eq!(of(index.unwrap()), of(head.unwrap()), "and the index knows of it");

    repo.write("src/a.ts", "three\n", 0);
    repo.write("no", "", 0);
    let sorry = commits(&agent, None).unwrap_err();
    assert!(sorry.why == "sign" && sorry.said.contains("no pinentry"), "{sorry:?}");
}

#[test]
fn a_commit_goes_on_a_branch_that_git_takes_and_nobody_has() {
    let Some(repo) = repo("branch") else { return };
    let store = Store::new("branch");
    repo.write("a.txt", "one\n", 100);
    repo.commit();
    repo.git(&["branch", "taken"]).unwrap();
    repo.git(&["branch", "deep/er"]).unwrap();
    let agent = agent("branch", &repo, &store);
    repo.write("a.txt", "two\n", 0);
    let (shown, _) = agent.shows();
    let on = |branch: &str| {
        shown
            .commit(&agent.id, &wanted(&some(&["a.txt"]), Some(branch), "Two"), &Running::default())
            .map_err(|it| it.why)
    };
    for name in [
        "", "  ", "-f", "--orphan", "a b", "a..b", "a~1", "x.lock", "/x", "x/", "HEAD", "@{-1}", "a\nb", "a:b", "\u{7}",
    ] {
        assert_eq!(on(name), Err("branch"), "{name:?}");
    }
    for name in ["taken", "Taken", "deep", "taken/more"] {
        assert_eq!(on(name), Err("taken"), "{name}");
    }
    assert_eq!(repo.git(&["for-each-ref", "--format=%(refname:short)"]).unwrap(), "deep/er\nmain\ntaken\n");
    // Words of the shell are only letters here.
    let odd = "fix/$(touch${IFS}ran)-\u{e7}";
    on(odd).expect("a commit");
    assert_eq!(repo.git(&["branch", "--show-current"]).unwrap().trim(), odd);
    assert!(!repo.at("ran").exists());
    assert_eq!(repo.git(&["log", "-1", "--format=%s", "main"]).unwrap().trim(), "c", "the one it came from stays");

    // On no branch it needs one; on its own it goes on.
    repo.git(&["checkout", "-q", "--detach"]).unwrap();
    repo.write("a.txt", "three\n", 0);
    let (shown, _) = agent.shows();
    let to = |branch| shown.commit(&agent.id, &wanted(&some(&["a.txt"]), branch, "Three"), &Running::default());
    assert_eq!(to(None).unwrap_err().why, "branch");
    to(Some("three")).expect("a commit");
    repo.write("a.txt", "four\n", 0);
    let (shown, _) = agent.shows();
    shown.commit(&agent.id, &wanted(&some(&["a.txt"]), Some("three"), "Four"), &Running::default()).expect("a commit");
    assert_eq!(repo.git(&["log", "--format=%s", "three"]).unwrap(), "Four\nThree\nTwo\nc\n");
}

#[test]
fn a_repository_without_a_commit_gets_its_first() {
    let Some(repo) = repo("first") else { return };
    let store = Store::new("first");
    repo.write("a.txt", "one\n", 100);
    repo.write("b.txt", "one\n", 100);
    let agent = agent("first", &repo, &store);
    let (shown, work) = agent.shows();
    assert_eq!(names(&work.files, |row| row.file.created), ["a.txt", "b.txt"]);
    shown.commit(&agent.id, &wanted(&some(&["a.txt"]), None, "First"), &Running::default()).expect("a commit");
    assert_eq!(
        (repo.git(&["log", "--format=%s"]).unwrap().trim(), in_commit(&repo, "HEAD")),
        ("First", some(&["A a.txt"]))
    );
    assert_eq!(repo.git(&["status", "--porcelain", "--branch"]).unwrap(), "## main\n?? b.txt\n");
}

#[test]
fn while_git_is_in_the_middle_of_something_nothing_is_committed() {
    let Some(repo) = repo("merge") else { return };
    let store = Store::new("merge");
    repo.write("a.txt", "one\n", 100);
    repo.commit();
    repo.git(&["checkout", "-q", "-b", "side"]).unwrap();
    repo.write("a.txt", "side\n", 90);
    repo.commit();
    repo.git(&["checkout", "-q", "main"]).unwrap();
    repo.write("a.txt", "main\n", 80);
    repo.commit();
    let merge = std::process::Command::new("git").args(["merge", "side"]).current_dir(&repo.0).output().unwrap();
    assert!(!merge.status.success() && repo.at(".git/MERGE_HEAD").exists());
    let agent = agent("merge", &repo, &store);
    let (shown, _) = agent.shows();
    let commit =
        || shown.commit(&agent.id, &wanted(&some(&["a.txt"]), None, "x"), &Running::default()).unwrap_err().why;
    assert_eq!(commit(), "underway");
    std::fs::remove_file(repo.at(".git/MERGE_HEAD")).unwrap();
    assert_eq!(commit(), "underway", "the lines that clash are still there");
    repo.git(&["reset", "-q", "--hard"]).unwrap();
    repo.write("a.txt", "three\n", 0);
    let (shown, _) = agent.shows();
    repo.write(".git/index.lock", "", 0);
    let busy = shown.commit(&agent.id, &wanted(&some(&["a.txt"]), None, "x"), &Running::default());
    assert_eq!(busy.unwrap_err().why, "busy");
    std::fs::remove_file(repo.at(".git/index.lock")).unwrap();
    for (files, message, why) in [
        (&["a.txt"][..], " \n ", "message"),
        (&["a.txt"], "Fix\n\nwith ghp_0123456789abcdefghijABCDEFGHIJ", "key"),
        (&[], "x", "nothing"),
        (&["../a", "b.txt"], "x", "since"),
    ] {
        let sorry = shown.commit(&agent.id, &wanted(&some(files), None, message), &Running::default());
        assert_eq!(sorry.unwrap_err().why, why);
    }
}

#[test]
fn a_secret_is_named_and_set_apart() {
    let Some(repo) = repo("secret") else { return };
    let store = Store::new("secret");
    let old = "const OLD = 'ghp_0123456789abcdefghijABCDEFGHIJ';\n";
    repo.write("src/old.ts", old, 100);
    repo.write("gone.pem", "-----BEGIN PRIVATE KEY-----\n", 100);
    repo.write(".gitignore", "hidden.env\n", 100);
    repo.write("hidden.env", "PORT=1\n", 100);
    repo.commit();
    let agent = agent("secret", &repo, &store);
    agent.begins();
    repo.write(".env", "PORT=3000\n", 0);
    repo.write("src/key.ts", &old.replace("OLD", "NEW"), 0);
    repo.write("src/old.ts", &format!("{old}export {{ OLD }};\n"), 0);
    repo.write("src/long.ts", &format!("{}{}", "const a = 1;\n".repeat(4_000), old), 0);
    repo.write(".gitignore", "\n", 0);
    std::fs::remove_file(repo.at("gone.pem")).unwrap();
    agent.ends();
    let (_, work) = agent.shows();
    assert_eq!(names(&work.files, |row| row.secret), [".env", "src/key.ts", "src/long.ts"]);
    // What was there, or goes, is none; and what git was told to ignore as the turn began isn't offered at all.
    assert_eq!(names(&work.files, |row| !row.secret), [".gitignore", "gone.pem", "src/old.ts"]);
    assert!(work.looked && work.files.iter().all(|row| row.mine));
}

#[test]
fn links_other_repositories_and_large_files_go_along_as_git_has_them() {
    let Some(repo) = repo("kinds") else { return };
    let store = Store::new("kinds");
    repo.write("a.txt", "one\n", 100);
    let inner = Repo(repo.at("inner"));
    std::fs::create_dir_all(&inner.0).unwrap();
    inner.git(&["init", "-q", "-b", "main"]).unwrap();
    inner.write("x.txt", "x\n", 100);
    inner.commit();
    let url = inner.0.to_string_lossy().into_owned();
    repo.git(&["-c", "protocol.file.allow=always", "submodule", "add", "-q", &url, "sub"]).unwrap();
    repo.commit();
    let agent = agent("kinds", &repo, &store);
    let sub = Repo(repo.at("sub"));
    sub.write("x.txt", "y\n", 50);
    sub.commit();
    #[cfg(unix)]
    std::os::unix::fs::symlink("/etc/passwd", repo.at("link")).unwrap();
    repo.write("large.bin", &"0123456789abcdef".repeat(400_000), 50);
    repo.write("other.bin", &"fedcba9876543210".repeat(400_000), 50);
    let (shown, work) = agent.shows();
    assert_eq!(names(&work.files, |row| row.repo), ["sub"]);
    let mut all = names(&work.files, |row| row.file.file != "inner/" && row.file.file != "other.bin");
    all.sort_unstable();
    #[cfg(unix)]
    assert_eq!(all, ["large.bin", "link", "sub"]);
    let all = some(&all);
    shown.commit(&agent.id, &wanted(&all, None, "All"), &Running::default()).expect("a commit");
    #[cfg(unix)]
    assert_eq!(in_commit(&repo, "HEAD"), ["A large.bin", "A link", "M sub"]);
    #[cfg(unix)]
    assert_eq!(repo.git(&["cat-file", "blob", "HEAD:link"]).unwrap(), "/etc/passwd", "a link goes as one");
    assert_eq!(repo.git(&["cat-file", "-s", "HEAD:large.bin"]).unwrap().trim(), "6400000");

    // One known by its size and time alone is no longer what was shown.
    let (shown, _) = agent.shows();
    repo.write("other.bin", &"fedcba9876543210".repeat(400_001), 0);
    let sorry = shown.commit(&agent.id, &wanted(&some(&["other.bin"]), None, "x"), &Running::default()).unwrap_err();
    assert_eq!((sorry.why, sorry.names), ("since", some(&["other.bin"])));
}

#[test]
fn five_thousand_files_are_one_commit() {
    let Some(repo) = repo("many") else { return };
    let store = Store::new("many");
    repo.write("a.txt", "one\n", 100);
    repo.commit();
    let agent = agent("many", &repo, &store);
    repo.write("users.txt", "the user's\n", 50);
    for n in 0..350 {
        repo.write(&format!("aaa/{n}.txt"), "the user's\n", 50);
    }
    agent.begins();
    for n in 0..5_000 {
        repo.write(&format!("many/{}/{n}.txt", n % 50), &format!("{n}\n"), 0);
    }
    repo.write("many/.env", "A=1\n", 0);
    agent.ends();
    let (shown, work) = agent.shows();
    // The turn itself tells of no more than it can name: what it hasn't named is nobody's for certain.
    let (mine, others) = (names(&work.files, |row| row.mine).len() + work.more_mine, work.more_others);
    assert_eq!(mine + others + names(&work.files, |row| !row.mine).len(), 5_352);
    assert_eq!(names(&work.files, |row| row.secret), ["many/.env"]);
    let files: Vec<String> = some(&names(&work.files, |row| !row.secret));
    let all = Wanted { files: &files, more_mine: true, more_others: true, branch: None, message: "Many" };
    let began = std::time::Instant::now();
    let made = shown.commit(&agent.id, &all, &Running::default()).expect("a commit");
    assert_eq!(made.files, 5_351);
    assert!(began.elapsed().as_secs() < 30, "{:?}", began.elapsed());
    assert_eq!(repo.git(&["status", "--porcelain"]).unwrap(), "?? many/.env\n");
    repo.git(&["fsck", "--strict", "--no-dangling"]).unwrap();
}
