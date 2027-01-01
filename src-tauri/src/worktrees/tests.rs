use super::*;
use crate::hooks::TempHome;
use crate::worktree::testing::Repo;

/// A repository with a commit, and a home folder of its own for Nobi's list.
struct Desk {
    repo: Repo,
    _home: TempHome,
}

impl Desk {
    /// None where there is no git.
    fn new(name: &str) -> Option<Self> {
        let desk = Self::empty(name)?;
        desk.repo.write("cart.ts", "one\ntwo\n", 60);
        desk.repo.write("api/main.ts", "api\n", 60);
        desk.repo.write(".gitignore", ".env*\n!.env.example\nnode_modules/\ncerts/\n", 60);
        desk.repo.write(".env.example", "KEY=\n", 60);
        desk.repo.commit();
        Some(desk)
    }

    fn empty(name: &str) -> Option<Self> {
        let home = TempHome::new(&format!("worktrees-{name}"));
        *ALL.lock().unwrap_or_else(PoisonError::into_inner) = None;
        Some(Self { repo: Repo::new(&format!("worktrees-{name}"))?, _home: home })
    }

    fn root(&self) -> &Path {
        &self.repo.0
    }

    fn try_make(&self, folder: &Path, task: &str, kind: Kind, along: Along) -> Result<Made, Cannot> {
        make(&Wanted { folder, task, agent: "codex", kind, along })
    }

    fn make(&self, task: &str) -> Made {
        self.try_make(self.root(), task, NOBI, Along::default()).unwrap()
    }

    /// As if it had been made a while ago.
    fn age(&self, made: &Made) {
        change(&made.path, |own| own.at -= 2 * NEW);
    }

    fn status(&self) -> String {
        self.repo.git(&["status", "--porcelain"]).unwrap()
    }

    fn branches(&self) -> Vec<String> {
        let all = self.repo.git(&["for-each-ref", "--format=%(refname:short)", "refs/heads"]).unwrap();
        all.lines().map(str::to_string).collect()
    }

    fn commit_in(&self, made: &Made, file: &str, text: &str) {
        write(&made.path.join(file), text);
        self.git_in(&made.path, &["add", "-A"]);
        self.git_in(&made.path, &["commit", "-q", "-m", "work"]);
    }

    fn git_in(&self, folder: &Path, args: &[&str]) -> String {
        let at = folder.to_string_lossy().into_owned();
        self.repo.git(&[&["-C", at.as_str()], args].concat()).unwrap()
    }

    fn back(&self, made: &Made, sure: Option<&str>) -> Result<Back, Cannot> {
        give_back(&own(&made.path).unwrap(), sure, 7)
    }
}

fn write(path: &Path, text: &str) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, text).unwrap();
}

fn text(path: &Path) -> String {
    std::fs::read_to_string(path).unwrap_or_else(|err| format!("{}: {err}", path.display()))
}

/// The checkout, as `launch_place` finds it.
fn looked(desk: &Desk) -> Option<Place> {
    look(&checkout(desk.root()).unwrap())
}

/// What a question names, and what says yes to it.
fn asked(back: Result<Back, Cannot>) -> (Vec<String>, String, u32) {
    match back {
        Ok(Back::Asks { files, more: 0, print, kept_days }) => (files, print, kept_days),
        other => panic!("it doesn't ask: {other:?}"),
    }
}

#[test]
fn a_folder_of_a_work_tree_stands_for_the_projects_own() {
    for (path, home) in [
        ("/src/shop/.nobi/worktrees/fix-login/api", "/src/shop/api"),
        ("/src/shop/.nobi/worktrees/fix-login", "/src/shop"),
        ("/src/shop/.claude/worktrees/fix-login/", "/src/shop/"),
        (r"C:\src\shop\.nobi\worktrees\fix\api\v1", r"C:\src\shop\api\v1"),
        ("/src/shop/.nobi", "/src/shop/.nobi"),
        ("/src/shop", "/src/shop"),
        ("", ""),
    ] {
        assert_eq!(at_home(path), home, "{path}");
    }
}

#[test]
fn a_work_tree_begins_where_the_user_is_and_the_checkout_says_nothing_of_it() {
    let Some(desk) = Desk::new("make") else { return };
    desk.repo.write("cart.ts", "one\ntwo\nmine\n", 5);
    desk.repo.write(".env", "KEY=1\n", 5);
    let before = desk.status();
    let made = desk.make("Fix the login bug");
    assert_eq!(made.path, desk.repo.at(".nobi/worktrees/fix-login-bug"));
    assert_eq!((made.name.as_str(), &made.folder, &made.from), ("fix-login-bug", &made.path, &desk.repo.0));
    assert_eq!(text(&made.path.join("cart.ts")), "one\ntwo\n", "what is in no commit stays with the user");
    assert!(!made.path.join(".env").exists(), "and so does what git leaves out");
    let head = |folder: &Path| desk.git_in(folder, &["rev-parse", "HEAD"]);
    assert_eq!(head(&made.path), head(desk.root()));
    assert_eq!(desk.git_in(&made.path, &["branch", "--show-current"]).trim(), "nobi/fix-login-bug");
    assert_eq!(desk.status(), before);
    // A second one of the same name, and Claude Code's own.
    assert_eq!(desk.make("fix login bug").name, "fix-login-bug-2");
    let claudes = desk.try_make(desk.root(), "fix login bug", CLAUDE, Along::default()).unwrap();
    assert_eq!(claudes.path, desk.repo.at(".claude/worktrees/fix-login-bug-3"));
    assert_eq!(desk.git_in(&claudes.path, &["branch", "--show-current"]).trim(), "worktree-fix-login-bug-3");
    assert_eq!(desk.status(), before);
    assert_eq!(looked(&desk).unwrap().changes, Some(1), "cart.ts, and not the work trees themselves");
    let excluded = desk.repo.text(".git/info/exclude").unwrap();
    assert_eq!(excluded.matches(".nobi/").count(), 1, "{excluded}");
    assert_eq!(excluded.matches("/.claude/worktrees/").count(), 1, "{excluded}");
}

#[test]
fn what_git_does_not_have_comes_along_when_the_project_or_the_user_says_so() {
    let Some(desk) = Desk::new("along") else { return };
    let repo = &desk.repo;
    repo.write(".env", "KEY=1\n", 100);
    repo.write("api/.env.local", "API=1\n", 100);
    repo.write("certs/dev.pem", "pem\n", 100);
    repo.write("node_modules/left/index.js", "x\n", 100);
    repo.write("cart.ts", "one\nmine\n", 5);
    repo.write("new.ts", "new\n", 5);
    std::fs::remove_file(repo.at("api/main.ts")).unwrap();
    // As Claude Code leaves it behind.
    std::fs::create_dir_all(repo.at(".claude/worktrees")).unwrap();
    let there = |made: &Made, file: &str| made.path.join(file).exists();

    let place = looked(&desk).unwrap();
    assert_eq!((place.from.as_str(), place.changes), ("main", Some(2)), "a deleted file is no file with changes");
    assert_eq!(place.settings, [".env", "api/.env.local"], "and not the example, which git has");
    assert_eq!(place.home, desk.root().to_string_lossy());

    let bare = desk.make("nothing");
    assert!(![".env", "api/.env.local", "certs/dev.pem", "new.ts"].iter().any(|file| there(&bare, file)));

    let with = desk.try_make(desk.root(), "settings", NOBI, Along { settings: true, changes: false }).unwrap();
    assert_eq!(
        (text(&with.path.join(".env")), text(&with.path.join("api/.env.local"))),
        ("KEY=1\n".into(), "API=1\n".into())
    );
    assert_eq!(text(&with.path.join("cart.ts")), "one\ntwo\n");
    assert!(!there(&with, "certs/dev.pem") && !there(&with, "node_modules"));
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(repo.at(".env"), std::fs::Permissions::from_mode(0o600)).unwrap();
        let with = desk.try_make(desk.root(), "private", NOBI, Along { settings: true, changes: false }).unwrap();
        let mode = std::fs::metadata(with.path.join(".env")).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o600, "nobody else may read it there either");
    }

    let with = desk.try_make(desk.root(), "changes", NOBI, Along { settings: false, changes: true }).unwrap();
    assert_eq!(
        (text(&with.path.join("cart.ts")), text(&with.path.join("new.ts"))),
        ("one\nmine\n".into(), "new\n".into())
    );
    assert!(!there(&with, "api/main.ts") && !there(&with, ".env"));

    // The project says it itself, as Claude Code reads it.
    repo.write(".worktreeinclude", "certs/\n.env\n# cart.ts isn't ignored\ncart.ts\n", 5);
    let place = looked(&desk).unwrap();
    assert_eq!(place.settings, ["api/.env.local"], "the other one comes anyway");
    let listed = desk.make("listed");
    assert_eq!(text(&listed.path.join("certs/dev.pem")), "pem\n");
    assert!(there(&listed, ".env") && !there(&listed, "api/.env.local"));
    assert_eq!(text(&listed.path.join("cart.ts")), "one\ntwo\n", "git has that one");
}

#[test]
fn a_folder_inside_the_repository_is_the_same_one_there() {
    let Some(desk) = Desk::new("inside") else { return };
    let made = desk.try_make(&desk.repo.at("api"), "api", NOBI, Along::default()).unwrap();
    assert_eq!((&made.path, &made.folder), (&desk.repo.at(".nobi/worktrees/api"), &made.path.join("api")));
    // One that git doesn't have isn't there.
    desk.repo.write("node_modules/left/index.js", "x\n", 5);
    let made = desk.try_make(&desk.repo.at("node_modules"), "modules", NOBI, Along::default()).unwrap();
    assert_eq!(made.folder, made.path);
}

#[test]
fn without_a_commit_or_a_repository_there_is_none() {
    let Some(desk) = Desk::empty("nothing") else { return };
    let tried = |folder: &Path| desk.try_make(folder, "x", NOBI, Along::default()).unwrap_err();
    assert_eq!(tried(desk.root()), Cannot::NoCommit);
    assert_eq!(looked(&desk), None, "and it isn't offered");
    let outside = desk._home.dir.join("plain");
    std::fs::create_dir_all(outside.join(".git")).unwrap();
    assert_eq!(tried(&outside), Cannot::NoRepository, "an empty folder of that name is none");
    #[cfg(unix)]
    {
        desk.repo.write("a.txt", "a\n", 5);
        desk.repo.commit();
        std::os::unix::fs::symlink(&outside, desk.repo.at(".nobi")).unwrap();
        assert_eq!(tried(desk.root()), Cannot::Link(".nobi".into()));
        let there: Vec<_> = std::fs::read_dir(&outside).unwrap().flatten().map(|entry| entry.file_name()).collect();
        assert_eq!(there, [".git"], "nothing is written where a link leads");
    }
}

#[test]
fn it_begins_with_the_commit_the_user_looks_at() {
    let Some(desk) = Desk::new("detached") else { return };
    let first = desk.repo.git(&["rev-parse", "HEAD"]).unwrap();
    desk.repo.write("cart.ts", "later\n", 5);
    desk.repo.commit();
    desk.repo.git(&["checkout", "-q", first.trim()]).unwrap();
    let place = looked(&desk).unwrap();
    assert_eq!(place.from, first[..7]);
    let made = desk.make("old");
    assert_eq!(desk.git_in(&made.path, &["rev-parse", "HEAD"]), first);
    assert_eq!(desk.git_in(&made.path, &["branch", "--show-current"]).trim(), "nobi/old");
}

#[test]
fn from_a_work_tree_of_the_users_own_it_lies_with_the_others() {
    let Some(desk) = Desk::new("linked") else { return };
    let other = desk._home.dir.join("shop-next");
    desk.repo.git(&["worktree", "add", "-q", "-b", "next", &other.to_string_lossy()]).unwrap();
    write(&other.join("next.ts"), "next\n");
    desk.git_in(&other, &["add", "-A"]);
    desk.git_in(&other, &["commit", "-q", "-m", "next"]);
    let other = PathBuf::from(std::fs::canonicalize(&other).unwrap().to_string_lossy().trim_start_matches(r"\\?\"));
    let made = desk.try_make(&other, "on it", NOBI, Along::default()).unwrap();
    assert_eq!((&made.path, &made.from), (&desk.repo.at(".nobi/worktrees/on-it"), &other));
    assert!(made.path.join("next.ts").exists(), "it begins where that one is");

    // Behind it is only a bare repository: there is no checkout to lie in but this one.
    let bare = desk._home.dir.join("bare.git");
    desk.repo.git(&["clone", "-q", "--bare", ".", &bare.to_string_lossy()]).unwrap();
    let from_bare = desk._home.dir.join("from-bare");
    desk.git_in(&bare, &["worktree", "add", "-q", "-b", "work", &from_bare.to_string_lossy()]);
    let made = desk.try_make(&from_bare, "in it", NOBI, Along::default()).unwrap();
    assert_eq!(made.path, from_bare.join(".nobi/worktrees/in-it"));
    assert_eq!(desk.git_in(&from_bare, &["status", "--porcelain"]), "");
    assert!(checkout(&bare).is_none(), "and the bare one itself is no project to work in");
}

#[test]
fn a_name_somebody_has_is_left_to_them() {
    let Some(desk) = Desk::new("names") else { return };
    let name = |task: &str| desk.make(task).name;
    desk.repo.git(&["branch", "nobi/Cart"]).unwrap();
    assert_eq!(name("cart"), "cart-2", "some file systems don't tell the two apart");
    desk.repo.git(&["update-ref", "refs/remotes/origin/nobi/menu", "HEAD"]).unwrap();
    assert_eq!(name("menu"), "menu-2", "somebody else's, on the server");
    desk.repo.git(&["branch", "nobi/list/old"]).unwrap();
    assert_eq!(name("list"), "list-2", "it would have to be a folder and a file");
    std::fs::create_dir_all(desk.repo.at(".nobi/worktrees/mine")).unwrap();
    assert_eq!(name("mine"), "mine-2");
    assert!(desk.branches().contains(&"nobi/mine-2".to_string()));
}

#[test]
fn a_branch_called_nobi_is_in_nobodys_way() {
    let Some(desk) = Desk::new("branch") else { return };
    desk.repo.git(&["branch", "nobi"]).unwrap();
    let made = desk.make("cart");
    assert_eq!(desk.git_in(&made.path, &["branch", "--show-current"]).trim(), "nobi-cart");
}

#[test]
fn one_with_nothing_in_it_goes_without_a_word() {
    let Some(desk) = Desk::new("clean") else { return };
    desk.repo.write(".env", "KEY=1\n", 100);
    let made = desk.try_make(desk.root(), "x", NOBI, Along { settings: true, changes: false }).unwrap();
    assert!(made.path.join(".env").exists());
    // What only came along, or was taken over by hand since, is there still.
    write(&made.path.join("cart.ts"), "taken over\n");
    write(&desk.repo.at("cart.ts"), "taken over\n");
    assert_eq!(desk.back(&made, None), Ok(Back::Gone { branch: String::new(), commits: 0, kept: None }));
    assert!(!desk.repo.at(".nobi").exists(), "and the folder for them with the last one");
    assert_eq!(desk.branches(), ["main"]);
    assert!(own(&made.path).is_none() && desk.repo.at(".env").exists());
}

#[test]
fn a_branch_with_commits_of_its_own_stays() {
    let Some(desk) = Desk::new("commits") else { return };
    let made = desk.make("cart");
    desk.commit_in(&made, "cart.ts", "done\n");
    assert_eq!(desk.back(&made, None), Ok(Back::Gone { branch: "nobi/cart".into(), commits: 1, kept: None }));
    assert!(!made.path.exists());
    assert_eq!(desk.repo.git(&["show", "nobi/cart:cart.ts"]).unwrap(), "done\n");

    // Once they are on another branch, nobody needs it any more.
    let made = desk.make("menu");
    desk.commit_in(&made, "menu.ts", "done\n");
    desk.repo.git(&["merge", "-q", "nobi/menu"]).unwrap();
    assert_eq!(desk.back(&made, None), Ok(Back::Gone { branch: String::new(), commits: 0, kept: None }));
    assert_eq!(desk.branches(), ["main", "nobi/cart"]);

    // On no branch at all they would be lost: they get the one that was made for them.
    let made = desk.make("list");
    desk.git_in(&made.path, &["checkout", "-q", "--detach"]);
    desk.commit_in(&made, "list.ts", "loose\n");
    assert_eq!(desk.back(&made, None), Ok(Back::Gone { branch: "nobi/list".into(), commits: 1, kept: None }));
    assert_eq!(desk.repo.git(&["show", "nobi/list:list.ts"]).unwrap(), "loose\n");
    // Or another one, where that has work of its own.
    let made = desk.make("both");
    desk.commit_in(&made, "both.ts", "on the branch\n");
    desk.git_in(&made.path, &["checkout", "-q", "--detach", "HEAD~1"]);
    desk.commit_in(&made, "both.ts", "loose\n");
    let Ok(Back::Gone { branch, commits: 1, .. }) = desk.back(&made, None) else { panic!("it should be gone") };
    assert!(branch.starts_with("nobi/both-"), "{branch}");
    assert_eq!(desk.repo.git(&["show", &format!("{branch}:both.ts")]).unwrap(), "loose\n");
    assert_eq!(desk.repo.git(&["show", "nobi/both:both.ts"]).unwrap(), "on the branch\n");
}

#[test]
fn a_branch_goes_along_once_its_pull_request_is_merged() {
    let Some(desk) = Desk::new("merged") else { return };
    let (one, two) = (desk.make("Fix the login"), desk.make("Dark mode"));
    for made in [&one, &two] {
        desk.commit_in(made, "new.ts", "new\n");
        desk.age(made);
    }
    // GitHub has made one commit of it, which git here knows nothing of: its word counts, for the commits it has seen.
    let head = desk.git_in(&one.path, &["rev-parse", "HEAD"]);
    crate::finish::is_merged_by_word(desk.root(), "nobi/fix-login", head.trim());
    crate::finish::is_merged_by_word(desk.root(), "nobi/dark-mode", "0123456789012345678901234567890123456789");
    assert!(matches!(desk.back(&one, None), Ok(Back::Gone { ref branch, .. }) if branch.is_empty()));
    assert!(
        matches!(desk.back(&two, None), Ok(Back::Gone { ref branch, commits: 1, .. }) if branch == "nobi/dark-mode")
    );
    assert_eq!(desk.branches(), ["main", "nobi/dark-mode"], "what came after it was merged stays");
}

#[test]
fn what_a_build_makes_again_is_no_reason_to_ask() {
    let Some(desk) = Desk::new("remade") else { return };
    desk.repo.write("package.json", "{}\n", 60);
    desk.repo.write(".gitignore", ".env\n", 60);
    desk.repo.commit();
    let made = desk.make("cart");
    write(&made.path.join("node_modules/left/index.js"), "x\n");
    assert!(matches!(desk.back(&made, None), Ok(Back::Gone { kept: None, .. })));
}

#[test]
fn it_asks_before_a_change_goes_and_brings_the_whole_of_it_back() {
    let Some(desk) = Desk::new("changes") else { return };
    desk.repo.write(".env", "KEY=1\n", 100);
    let made = desk.try_make(desk.root(), "cart", NOBI, Along { settings: true, changes: false }).unwrap();
    write(&made.path.join("cart.ts"), "half done\n");
    write(&made.path.join("src/new.ts"), "new\n");
    write(&made.path.join(".env"), "KEY=1\nMORE=2\n");
    std::fs::remove_file(made.path.join("api/main.ts")).unwrap();
    assert_eq!(seen(&made.path), Some(Seen { files: 4, commits: 0 }));
    let (mut files, first, days) = asked(desk.back(&made, None));
    files.sort();
    assert_eq!(files, [".env", "api/main.ts", "cart.ts", "src/"]);
    assert_eq!(days, 7);

    // Yes to that is no yes to what has come since.
    write(&made.path.join("src/new.ts"), "new, and more\n");
    let (_, print, _) = asked(desk.back(&made, Some(&first)));
    assert_ne!(print, first);
    assert!(made.path.join("cart.ts").exists());
    let Ok(Back::Gone { branch, commits: 0, kept: Some(id) }) = desk.back(&made, Some(&print)) else {
        panic!("it should be gone, and kept");
    };
    assert_eq!((branch.as_str(), made.path.exists()), ("", false));
    assert_eq!(desk.branches(), ["main"]);

    let deleted = undo::undo_list().into_iter().find(|deleted| deleted.id == id).unwrap();
    assert_eq!((deleted.command.as_str(), deleted.files), ("git worktree remove cart", 3));
    assert!(again(&made.path));
    undo::tests_restore(&id);
    fill(&made.path);
    assert_eq!(text(&made.path.join("cart.ts")), "half done\n");
    assert_eq!(text(&made.path.join("src/new.ts")), "new, and more\n");
    assert_eq!(text(&made.path.join(".env")), "KEY=1\nMORE=2\n");
    assert_eq!(text(&made.path.join(".env.example")), "KEY=\n", "and what git has of it");
    assert_eq!(desk.git_in(&made.path, &["branch", "--show-current"]).trim(), "nobi/cart");
    assert_eq!(desk.git_in(&made.path, &["status", "--porcelain"]), " M cart.ts\n?? src/\n");
    assert!(own(&made.path).is_some() && !again(&made.path));
}

#[test]
fn what_cannot_come_back_is_said_so() {
    let Some(desk) = Desk::new("for-good") else { return };
    let made = desk.make("cart");
    write(&made.path.join("cart.ts"), "half done\n");
    let own = own(&made.path).unwrap();
    // The user keeps no deletes.
    let (_, print, days) = asked(give_back(&own, None, 0));
    assert_eq!(days, 0);
    let (_, while_kept, _) = asked(give_back(&own, None, 7));
    let (_, again, _) = asked(give_back(&own, Some(&while_kept), 0));
    assert_eq!(again, print, "yes to what comes back isn't yes to losing it");
    assert!(matches!(give_back(&own, Some(&print), 0), Ok(Back::Gone { kept: None, .. })));
    assert!(!made.path.exists());
}

#[test]
fn what_a_repository_has_git_run_in_a_work_tree_alone_does_not_run() {
    let Some(desk) = Desk::new("sly") else { return };
    let ran = desk._home.dir.join("ran");
    let sly = desk._home.dir.join("sly.config");
    let program = ran.to_string_lossy().replace('\\', "/");
    std::fs::write(&sly, format!("[filter \"sly\"]\n\tsmudge = \"touch '{program}'; cat\"\n")).unwrap();
    desk.repo.write(".gitattributes", "*.ts filter=sly\n", 60);
    desk.repo.commit();
    desk.repo.git(&["config", "includeIf.gitdir:**/worktrees/**.path", &sly.to_string_lossy()]).unwrap();
    let made = desk.make("cart");
    assert_eq!(text(&made.path.join("cart.ts")), "one\ntwo\n");
    assert!(!ran.exists(), "git ran it");
}

#[test]
fn a_repository_that_is_part_of_another_has_its_own() {
    let Some(desk) = Desk::new("part") else { return };
    let lib = desk._home.dir.join("lib");
    std::fs::create_dir_all(&lib).unwrap();
    desk.git_in(&lib, &["init", "-q", "-b", "main"]);
    write(&lib.join("lib.ts"), "lib\n");
    desk.git_in(&lib, &["add", "-A"]);
    desk.git_in(&lib, &["commit", "-q", "-m", "lib"]);
    let add = ["-c", "protocol.file.allow=always", "submodule", "--quiet", "add", &lib.to_string_lossy(), "lib"];
    desk.repo.git(&add).unwrap();
    desk.git_in(&desk.repo.at("lib"), &["config", "core.autocrlf", "false"]);
    desk.repo.commit();
    let made = desk.try_make(&desk.repo.at("lib"), "inner", NOBI, Along::default()).unwrap();
    assert_eq!(made.path, desk.repo.at("lib/.nobi/worktrees/inner"));
    assert_eq!(text(&made.path.join("lib.ts")), "lib\n");
    assert_eq!((desk.status(), desk.git_in(&desk.repo.at("lib"), &["status", "--porcelain"])), Default::default());
    assert!(matches!(desk.back(&made, None), Ok(Back::Gone { .. })));
}

#[test]
fn a_repository_inside_with_commits_of_its_own_is_asked_about() {
    let Some(desk) = Desk::new("submodule") else { return };
    let lib = desk._home.dir.join("lib");
    std::fs::create_dir_all(&lib).unwrap();
    desk.git_in(&lib, &["init", "-q", "-b", "main"]);
    write(&lib.join("lib.ts"), "lib\n");
    desk.git_in(&lib, &["add", "-A"]);
    desk.git_in(&lib, &["commit", "-q", "-m", "lib"]);
    let allowed = ["-c", "protocol.file.allow=always"];
    desk.repo.git(&[&allowed[..], &["submodule", "--quiet", "add", &lib.to_string_lossy(), "lib"]].concat()).unwrap();
    desk.repo.commit();
    let made = desk.make("cart");
    assert_eq!(std::fs::read_dir(made.path.join("lib")).unwrap().count(), 0, "git leaves it empty");
    desk.git_in(&made.path, &[&allowed[..], &["submodule", "--quiet", "update", "--init"]].concat());
    write(&made.path.join("lib/lib.ts"), "ours\n");
    desk.git_in(&made.path.join("lib"), &["checkout", "-q", "-B", "ours"]);
    desk.git_in(&made.path.join("lib"), &["commit", "-q", "-a", "-m", "ours"]);
    let (files, print, days) = asked(desk.back(&made, None));
    assert_eq!((files, days), (vec!["lib".to_string()], 0));
    assert!(matches!(desk.back(&made, Some(&print)), Ok(Back::Gone { .. })));

    // With nothing of its own in it, it is no reason to ask.
    let made = desk.make("cart");
    desk.git_in(&made.path, &[&allowed[..], &["submodule", "--quiet", "update", "--init"]].concat());
    write(&made.path.join("lib/lib.ts"), "half done\n");
    let (files, ..) = asked(desk.back(&made, None));
    assert_eq!(files, ["lib"], "a change in it is one");
    write(&made.path.join("lib/lib.ts"), "lib\n");
    assert!(matches!(desk.back(&made, None), Ok(Back::Gone { .. })));
}

#[test]
fn one_that_somebody_has_locked_stays() {
    let Some(desk) = Desk::new("locked") else { return };
    let made = desk.make("cart");
    let path = made.path.to_string_lossy().into_owned();
    desk.repo.git(&["worktree", "lock", "--reason", "on a stick", &path]).unwrap();
    assert_eq!(desk.back(&made, None), Err(Cannot::Said("on a stick".into())));
    desk.repo.git(&["worktree", "unlock", &path]).unwrap();
    // Claude Code locks its own while it runs, and one that was killed leaves that there.
    desk.repo.git(&["worktree", "lock", "--reason", "claude session cart (pid 1 start 2)", &path]).unwrap();
    assert!(matches!(desk.back(&made, None), Ok(Back::Gone { .. })));
    assert!(!made.path.exists());
}

#[test]
#[cfg(unix)]
fn it_waits_for_whoever_works_in_it() {
    let Some(desk) = Desk::new("busy") else { return };
    let made = desk.make("cart");
    let mut child = std::process::Command::new("sleep").arg("60").current_dir(&made.path).spawn().unwrap();
    clear(&own(&made.path).unwrap());
    assert!(made.path.exists(), "it doesn't go by itself");
    let inside = desk.back(&made, None);
    assert_eq!(inside, Ok(Back::Waits { who: "sleep".into() }));
    let leaves = own(&made.path).unwrap().leaves.expect("it goes later");
    worktree_keep(made.path.to_string_lossy().into_owned());
    assert_eq!(own(&made.path).unwrap().leaves, None);
    child.kill().unwrap();
    child.wait().unwrap();
    // What has come since the user said so isn't theirs to lose.
    write(&made.path.join("cart.ts"), "more\n");
    asked(give_back(&own(&made.path).unwrap(), Some(&leaves), 7));
    std::fs::remove_file(made.path.join("cart.ts")).unwrap();
    desk.git_in(&made.path, &["checkout", "-q", "--", "cart.ts"]);
    // A shell only stands there: the user may take the folder away from under it, Nobi by itself doesn't.
    let mut shell =
        std::process::Command::new("sh").current_dir(&made.path).stdin(std::process::Stdio::piped()).spawn().unwrap();
    clear(&own(&made.path).unwrap());
    assert!(made.path.exists());
    assert!(matches!(desk.back(&made, Some(&leaves)), Ok(Back::Gone { .. })));
    shell.kill().unwrap();
    shell.wait().unwrap();
}

#[test]
fn those_that_nothing_came_of_go_by_themselves() {
    let Some(desk) = Desk::new("tidy") else { return };
    let [empty, new, changed, committed, elsewhere] =
        ["empty", "fresh", "changed", "committed", "elsewhere"].map(|task| desk.make(task));
    write(&changed.path.join("cart.ts"), "half done\n");
    desk.commit_in(&committed, "cart.ts", "done\n");
    desk.git_in(&elsewhere.path, &["checkout", "-q", "-b", "plans"]);
    for made in [&empty, &changed, &committed, &elsewhere] {
        desk.age(made);
    }
    clear_away();
    let there = [&empty, &new, &changed, &committed, &elsewhere].map(|made| made.path.exists());
    assert_eq!(there, [false, true, true, true, true]);
    let left = looked(&desk).unwrap().left;
    assert_eq!(
        left.iter().map(|one| one.name.as_str()).collect::<Vec<_>>(),
        ["fresh", "changed", "committed", "elsewhere"]
    );

    // Windows leaves the folder of one that somebody stood in as it went. It goes once it can, and only empty.
    std::fs::create_dir_all(&empty.path).unwrap();
    clear_away();
    assert!(!empty.path.exists());
    write(&empty.path.join("mine.txt"), "mine\n");
    clear_away();
    assert!(empty.path.join("mine.txt").exists() && new.path.exists());

    // One that is gone by another hand is no longer Nobi's.
    desk.repo.git(&["worktree", "remove", &new.path.to_string_lossy()]).unwrap();
    assert!(own(&new.path).is_none());
    // Nor is a folder that has taken its place.
    std::fs::create_dir_all(&new.path).unwrap();
    assert!(own(&new.path).is_none());
}

#[test]
fn files_from_elsewhere_have_a_place_git_passes_over() {
    let Some(desk) = Desk::new("files") else { return };
    let api = desk.repo.at("api");
    let place = place_for_files(&api, false).unwrap();
    assert_eq!(place.parent(), Some(api.join(".nobi/files").as_path()));
    write(&place.join("plan.md"), "plan\n");
    assert_eq!(desk.status(), "");
    // A week later nobody needs it, and what isn't Nobi's stays.
    let two_weeks = i64::try_from(2 * WEEK / 1000).unwrap();
    let then = now_ms() - 2 * WEEK;
    let [old, gone_on] = [0, 1].map(|more| format!("api/.nobi/files/{:011x}", then - more));
    desk.repo.write(&format!("{old}/plan.md"), "plan\n", two_weeks);
    desk.repo.write(&format!("{gone_on}/plan.md"), "plan, and how it went\n", 3600);
    write(&api.join(".nobi/files/mine/plan.md"), "plan\n");
    place_for_files(&api, false).unwrap();
    assert!(!desk.repo.at(&old).exists() && place.exists() && api.join(".nobi/files/mine").exists());
    assert!(desk.repo.at(&gone_on).exists(), "an agent has written in the copy, and it is the only one");

    let made = desk.make("cart");
    let files = made.path.join(".nobi/files");
    assert_eq!(place_for_files(&made.path, true), Some(files.clone()));
    write(&files.join("plan.md"), "plan\n");
    brought(&files);
    write(&files.join("notes.md"), "the agent's own\n");
    assert_eq!(asked(desk.back(&made, None)).0, [".nobi/ (2)"]);
    std::fs::remove_file(files.join("notes.md")).unwrap();
    write(&files.join("plan.md"), "plan, and how it went\n");
    assert_eq!(asked(desk.back(&made, None)).0, [".nobi/"]);
    write(&files.join("plan.md"), "plan\n");
    brought(&files);
    assert!(matches!(desk.back(&made, None), Ok(Back::Gone { .. })), "it is a copy, and goes with the rest");
    // An agent that starts in a folder of the project has them there.
    let made = desk.make("menu");
    let files = made.path.join("api/.nobi/files");
    write(&files.join("plan.md"), "plan\n");
    brought(&files);
    assert!(matches!(desk.back(&made, None), Ok(Back::Gone { .. })));
    let plain = desk._home.dir.join("plain");
    std::fs::create_dir_all(&plain).unwrap();
    assert_eq!(place_for_files(&plain, false), None);
}

/// Nobi doesn't take it away by itself, and names what is in it to whoever wants it gone.
fn stays_and_asks(desk: &Desk, made: &Made) -> (Vec<String>, String, u32) {
    clear(&own(&made.path).unwrap());
    assert!(made.path.exists(), "{} went by itself", made.name);
    asked(desk.back(made, None))
}

fn goes_by_itself(made: &Made) -> bool {
    clear(&own(&made.path).unwrap());
    !made.path.exists()
}

#[test]
fn a_file_git_ignores_is_a_file_all_the_same() {
    let Some(desk) = Desk::new("ignored") else { return };
    let made = desk.make("cart");
    write(&made.path.join(".env.local"), "KEY=typed in here\n");
    assert_eq!(desk.git_in(&made.path, &["status", "--porcelain"]), "", "git says nothing of it");
    let seen = seen(&made.path);
    assert_eq!(seen, Some(Seen { files: 1, commits: 0 }));
    let (files, print, days) = stays_and_asks(&desk, &made);
    assert_eq!((files, days), (vec![".env.local".to_string()], 7));
    let Ok(Back::Gone { kept: Some(id), .. }) = desk.back(&made, Some(&print)) else { panic!("gone, and kept") };
    assert!(!made.path.exists());
    // Its folder may be there still, with nothing in it.
    std::fs::create_dir_all(&made.path).unwrap();
    assert!(again(&made.path));
    undo::tests_restore(&id);
    fill(&made.path);
    assert_eq!(text(&made.path.join(".env.local")), "KEY=typed in here\n");
    assert_eq!(text(&made.path.join("cart.ts")), "one\ntwo\n");
}

#[test]
fn an_ignored_folder_is_one_name_with_a_number_and_kept_as_far_as_there_is_room() {
    let Some(desk) = Desk::new("data") else { return };
    desk.repo.write(".gitignore", "data/\nmany/*\n", 60);
    desk.repo.commit();
    let made = desk.make("cart");
    (0..150).for_each(|n| write(&made.path.join(format!("data/{}/{n}.json", n % 3)), "{}\n"));
    let (files, print, days) = stays_and_asks(&desk, &made);
    assert_eq!((files, days), (vec!["data/ (150)".to_string()], 7));
    let Ok(Back::Gone { kept: Some(id), .. }) = desk.back(&made, Some(&print)) else { panic!("gone, and kept") };
    assert_eq!(undo::undo_list().into_iter().find(|deleted| deleted.id == id).unwrap().files, 150);

    // More than the store has room for goes only for good, and only once that has been said.
    let made = desk.make("large");
    write(&made.path.join("data/dump.sql"), "");
    let file = std::fs::OpenOptions::new().write(true).open(made.path.join("data/dump.sql")).unwrap();
    file.set_len(600 << 20).unwrap();
    drop(file);
    let (_, print, days) = stays_and_asks(&desk, &made);
    assert_eq!(days, 7);
    let (files, for_good, days) = asked(desk.back(&made, Some(&print)));
    assert_eq!((files, days), (vec!["data/".to_string()], 0));
    assert!(made.path.join("data/dump.sql").exists());
    assert!(matches!(desk.back(&made, Some(&for_good)), Ok(Back::Gone { kept: None, .. })));

    // Where git names each by itself, only a few are named.
    let made = desk.make("many");
    (0..40).for_each(|n| write(&made.path.join(format!("many/{n}.json")), "{}\n"));
    let Ok(Back::Asks { files, more, .. }) = desk.back(&made, None) else { panic!("it should ask") };
    assert_eq!((files.len(), more), (MOST_NAMED, 40 - MOST_NAMED));
}

#[test]
fn what_an_install_or_a_build_makes_again_goes_without_a_word() {
    let Some(desk) = Desk::new("built") else { return };
    desk.repo.write(
        ".gitignore",
        "node_modules/\ntarget/\n.venv/\nbuild/*\n!build/.keep\nout/\n*.pyc\n.DS_Store\n",
        60,
    );
    desk.repo.write("build/.keep", "", 60);
    desk.repo.commit();
    let made = desk.make("cart");
    for file in [
        "node_modules/left/index.js",
        "apps/web/node_modules/left/index.js",
        "target/debug/cart",
        ".venv/pyvenv.cfg",
        ".venv/bin/python",
        "build/cart.js",
        "a.pyc",
        ".DS_Store",
    ] {
        write(&made.path.join(file), "x\n");
    }
    // As Claude Code leaves it behind.
    std::fs::create_dir_all(made.path.join(".claude/worktrees")).unwrap();
    assert!(goes_by_itself(&made));
    // What somebody has put in a commit isn't, wherever it lies.
    desk.repo.write("target/kept.toml", "one\n", 60);
    desk.repo.git(&["add", "-f", "target/kept.toml"]).unwrap();
    desk.repo.commit();
    let made = desk.make("kept");
    write(&made.path.join("target/debug/cart"), "x\n");
    assert_eq!(text(&made.path.join("target/kept.toml")), "one\n");
    write(&made.path.join("target/kept.toml"), "two\n");
    assert_eq!(stays_and_asks(&desk, &made).0, ["target/kept.toml"]);
    // In `out` somebody's results lie as often as a build's, whatever the project says of it.
    let made = desk.make("out");
    write(&made.path.join("out/report.csv"), "1\n");
    assert_eq!(stays_and_asks(&desk, &made).0, ["out/"]);
}

/// What the project's ignore file takes back in is no build's to git, whatever the folder is called.
#[test]
fn what_an_ignore_file_takes_back_in_is_found() {
    let Some(desk) = Desk::new("back-in") else { return };
    desk.repo.write(".gitignore", "build/*\n!build/results/\ndist/*\n!results/\n", 30);
    desk.repo.commit();
    for folder in ["build", "dist"] {
        let made = desk.make(folder);
        write(&made.path.join(folder).join("cart.js"), "x\n");
        write(&made.path.join(folder).join("results/r.json"), "{}\n");
        assert!(!stays_and_asks(&desk, &made).0.is_empty(), "{folder}");
    }
}

#[test]
fn a_copy_nobi_brought_along_is_no_reason_to_stay() {
    let Some(desk) = Desk::new("copies") else { return };
    desk.repo.write(".env", "KEY=1\n", 100);
    desk.repo.write("certs/dev.pem", "pem\n", 100);
    desk.repo.write(".worktreeinclude", "certs/\n", 100);
    let make = |task: &str| {
        let made = desk.try_make(desk.root(), task, NOBI, Along { settings: true, changes: false }).unwrap();
        assert!(made.path.join(".env").exists() && made.path.join("certs/dev.pem").exists());
        made
    };
    let made = make("copied");
    assert!(goes_by_itself(&made));
    // The user has another one by now: that is the one they want.
    let made = make("newer");
    desk.repo.write(".env", "KEY=2\n", 0);
    assert!(goes_by_itself(&made));
    let made = make("changed");
    write(&made.path.join("certs/dev.pem"), "another\n");
    assert_eq!(stays_and_asks(&desk, &made).0, ["certs/"]);
    // Theirs is gone: this may be the last one.
    let made = make("last");
    std::fs::remove_file(desk.repo.at(".env")).unwrap();
    assert_eq!(stays_and_asks(&desk, &made).0, [".env"]);
}

#[test]
fn what_git_cannot_say_in_time_stays() {
    let Some(desk) = Desk::new("slow") else { return };
    let made = desk.make("cart");
    let its = own(&made.path).unwrap();
    let git = || Git::at(&made.path).unwrap();
    assert_eq!(held(&git().too_slow(), &its), Err(Cannot::Slow));
    assert_eq!(nothing_came(&git().too_slow(), &its), None);
    assert!(knows_more(&git().too_slow()) && stands(&git().too_slow()).is_err());
    assert!(nothing_came(&git(), &its).is_some(), "with time enough there is nothing in it");
    // And what Nobi itself didn't get to look at is taken for something.
    write(&made.path.join("copy.ts"), "one\ntwo\n");
    write(&desk.repo.at("copy.ts"), "one\ntwo\n");
    for (late, room, elsewhere) in [(false, 9, true), (true, 9, false), (false, 0, false)] {
        let (late, room) = (|| late, Cell::new(room));
        let (here, there) = (made.path.clone(), made.from.clone());
        let search = Search { here, there, along: HashMap::new(), late: &late, room: &room };
        assert_eq!(search.is_elsewhere(&made.path.join("copy.ts"), true), elsewhere);
    }
}

#[test]
fn a_repository_somebody_has_put_in_it_is_no_reason_to_look_away() {
    let Some(desk) = Desk::new("cloned") else { return };
    let start = |at: &Path| {
        write(&at.join("lib.ts"), "lib\n");
        desk.git_in(at, &["init", "-q", "-b", "main"]);
        desk.git_in(at, &["add", "-A"]);
        desk.git_in(at, &["commit", "-q", "-m", "lib"]);
    };
    let made = desk.make("cloned");
    start(&made.path.join("lib"));
    let (files, print, days) = stays_and_asks(&desk, &made);
    assert_eq!((files, days), (vec!["lib/".to_string()], 7));
    let Ok(Back::Gone { kept: Some(id), .. }) = desk.back(&made, Some(&print)) else { panic!("gone, and kept") };
    assert!(again(&made.path));
    undo::tests_restore(&id);
    assert_eq!(desk.git_in(&made.path.join("lib"), &["log", "--format=%s"]).trim(), "lib", "it comes back whole");

    // `git add -A` takes such a one in as no more than a number, and git calls that clean.
    let made = desk.make("nested");
    start(&made.path.join("lib"));
    desk.git_in(&made.path, &["-c", "advice.addEmbeddedRepo=false", "add", "-A"]);
    desk.git_in(&made.path, &["commit", "-q", "-m", "work"]);
    assert_eq!(desk.git_in(&made.path, &["status", "--porcelain"]), "");
    let (files, _, days) = stays_and_asks(&desk, &made);
    assert_eq!((files, days), (vec!["lib".to_string()], 0));

    // Where one is to come git leaves an empty folder, and doesn't look into it.
    desk.repo.git(&["merge", "-q", "nobi/nested"]).unwrap();
    let made = desk.make("empty");
    assert!(goes_by_itself(&made));
    let made = desk.make("notes");
    write(&made.path.join("lib/notes.md"), "notes\n");
    assert_eq!(desk.git_in(&made.path, &["status", "--porcelain"]), "");
    let (files, _, days) = stays_and_asks(&desk, &made);
    assert_eq!((files, days), (vec!["lib/".to_string()], 7));
}

#[test]
fn what_git_was_told_not_to_say_is_found_all_the_same() {
    let Some(desk) = Desk::new("hidden") else { return };
    for (task, flag) in [("skip", "--skip-worktree"), ("assume", "--assume-unchanged")] {
        let made = desk.make(task);
        desk.git_in(&made.path, &["update-index", flag, "cart.ts"]);
        assert!(nothing_came(&Git::at(&made.path).unwrap(), &own(&made.path).unwrap()).is_some());
        write(&made.path.join("cart.ts"), "only here\n");
        assert_eq!(desk.git_in(&made.path, &["status", "--porcelain"]), "");
        assert_eq!(stays_and_asks(&desk, &made).0, ["cart.ts"]);
    }
    // Staged, and deleted since: only git's index has it, and that goes, too.
    let made = desk.make("staged");
    write(&made.path.join("new.ts"), "new\n");
    desk.git_in(&made.path, &["add", "new.ts"]);
    std::fs::remove_file(made.path.join("new.ts")).unwrap();
    let (files, _, days) = stays_and_asks(&desk, &made);
    assert_eq!((files, days), (vec!["new.ts".to_string()], 0));
    // Or put back as it was.
    let made = desk.make("index");
    write(&made.path.join("cart.ts"), "only staged\n");
    desk.git_in(&made.path, &["add", "cart.ts"]);
    write(&made.path.join("cart.ts"), "one\ntwo\n");
    let (files, _, days) = stays_and_asks(&desk, &made);
    assert_eq!((files, days), (vec!["cart.ts".to_string()], 0));
}

/// A name that is no text can't be asked for again.
#[test]
#[cfg(target_os = "linux")]
fn a_file_whose_name_is_no_text_is_found_all_the_same() {
    use std::os::unix::ffi::OsStrExt;
    let Some(desk) = Desk::new("latin") else { return };
    let made = desk.make("cart");
    std::fs::write(made.path.join(std::ffi::OsStr::from_bytes(b"caf\xe9.ts")), "x\n").unwrap();
    let (files, _, days) = stays_and_asks(&desk, &made);
    assert_eq!((files.len(), days), (1, 0));
}

#[test]
fn work_that_no_branch_shows_keeps_one_from_going_by_itself() {
    let Some(desk) = Desk::new("log") else { return };
    // Commits taken back: this one's own log is all that leads to them.
    let made = desk.make("reset");
    desk.commit_in(&made, "cart.ts", "done\n");
    desk.git_in(&made.path, &["reset", "-q", "--hard", "HEAD~1"]);
    assert!(!goes_by_itself(&made));
    // Once they are on another branch, that has them.
    let made = desk.make("merged");
    desk.commit_in(&made, "menu.ts", "done\n");
    desk.repo.git(&["merge", "-q", "nobi/merged"]).unwrap();
    assert!(goes_by_itself(&made));
    // git stopped in the middle of something.
    let made = desk.make("half");
    desk.repo.git(&["commit", "-q", "--allow-empty", "-m", "on"]).unwrap();
    desk.git_in(&made.path, &["merge", "-q", "--no-commit", "--no-ff", "main"]);
    assert!(is_under_way(&made.path) && !goes_by_itself(&made));
}
