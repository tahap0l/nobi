//! To the server and back: a push, the pull request and tidying up, with git's own push to a repository beside this one and
//! a `gh` that only writes down what it is asked.

use super::*;

/// A server that `repo` knows as its own, with nothing on it yet.
fn server(repo: &Repo) -> Repo {
    let name = format!("{}-server", repo.0.file_name().unwrap().to_string_lossy());
    let server = Repo(repo.0.with_file_name(name));
    let _ = std::fs::remove_dir_all(&server.0);
    std::fs::create_dir_all(&server.0).unwrap();
    server.git(&["init", "-q", "--bare", "-b", "main"]).unwrap();
    repo.git(&["remote", "add", "origin", &server.0.to_string_lossy()]).unwrap();
    server
}

fn head(repo: &Repo) -> String {
    repo.git(&["rev-parse", "HEAD"]).unwrap().trim().to_string()
}

/// Every branch, here and on the server. Newer Gits also note at a fetch which one the server begins with
/// (`origin/HEAD`, as `origin`): that only points to one of them.
fn refs(repo: &Repo) -> String {
    let all = repo.git(&["for-each-ref", "--format=%(symref)%(refname:short)"]).unwrap();
    all.lines().filter(|name| !name.starts_with("refs/")).map(|name| format!("{name}\n")).collect()
}

fn on(repo: &Repo) -> String {
    repo.git(&["branch", "--show-current"]).unwrap().trim().to_string()
}

/// A change that is committed. Written now: git takes two files of one size and one second for the same.
fn work(repo: &Repo, text: &str) -> String {
    repo.write("a.txt", text, 0);
    repo.commit_quietly();
    head(repo)
}

#[test]
fn a_push_sends_one_branch_as_it_is_and_never_everybody_s() {
    let Some(repo) = repo("push") else { return };
    let first = work(&repo, "one\n");
    let server = server(&repo);
    let push =
        |repo: &Repo, head: &str, branch: Option<&str>| send("push", &repo.0, head, branch).map_err(|sorry| sorry.why);
    // One that has nothing yet gets everybody's branch. From then on nobody writes on that from here.
    push(&repo, &first, None).expect("the first push");
    assert_eq!(refs(&server), "main\n");
    let two = work(&repo, "two\n");
    assert_eq!(push(&repo, &two, None), Err("main"));

    // The server calls another one everybody's than this computer has heard of.
    repo.git(&["checkout", "-q", "-b", "trunk"]).unwrap();
    server.git(&["branch", "trunk"]).unwrap();
    server.git(&["symbolic-ref", "HEAD", "refs/heads/trunk"]).unwrap();
    assert_eq!(push(&repo, &two, None), Err("main"));
    assert_eq!(server.git(&["rev-parse", "trunk"]).unwrap().trim(), first);
    server.git(&["symbolic-ref", "HEAD", "refs/heads/main"]).unwrap();
    server.git(&["branch", "-D", "trunk"]).unwrap();
    repo.git(&["checkout", "-q", "main"]).unwrap();
    repo.git(&["branch", "-D", "trunk"]).unwrap();

    // Settings by which git itself would send more, and by force.
    for (key, value) in [
        ("push.followTags", "true"),
        ("push.default", "matching"),
        ("remote.origin.push", "+refs/heads/*:refs/heads/*"),
    ] {
        repo.git(&["config", key, value]).unwrap();
    }
    repo.git(&["tag", "-a", "-m", "v1", "v1"]).unwrap();
    repo.git(&["branch", "alone"]).unwrap();
    let was = stand("push", &repo.0, "Fix the cart", "codex").unwrap();
    assert_eq!((was.branch.as_str(), was.main.as_str(), was.propose.as_str()), ("main", "main", "nobi/fix-cart"));
    assert_eq!((was.ahead, was.pushed, was.merged, was.commits.len()), (1, false, false, 1));
    assert_eq!(push(&repo, &two, Some("alone")), Err("taken"));
    assert_eq!(push(&repo, &two, Some("--force")), Err("branch"));
    assert_eq!(on(&repo), "main");
    push(&repo, &two, Some("fix/two")).expect("the branch goes");
    assert_eq!((refs(&server).as_str(), on(&repo).as_str()), ("fix/two\nmain\n", "fix/two"));
    assert_eq!(server.git(&["rev-parse", "main"]).unwrap().trim(), first, "everybody's is as it was");
    assert_eq!(repo.git(&["rev-parse", "--abbrev-ref", "@{upstream}"]).unwrap().trim(), "origin/fix/two");
    let now = stand("push", &repo.0, "", "").unwrap();
    assert_eq!((now.ahead, now.pushed, now.merged, now.propose.as_str()), (0, true, false, ""));

    // What was shown is another commit by now.
    let three = work(&repo, "three\n");
    assert_eq!(push(&repo, &two, None), Err("since"));
    assert_eq!(push(&repo, &two, Some("fix/three")), Err("since"));
    assert!(!stand("push", &repo.0, "", "").unwrap().pushed);
    push(&repo, &three, None).expect("once more");

    // Somebody else has been on it: nothing is written over.
    let other = Repo(repo.0.with_file_name(format!("{}-other", repo.0.file_name().unwrap().to_string_lossy())));
    let _ = std::fs::remove_dir_all(&other.0);
    repo.git(&["clone", "-q", "-b", "fix/two", &server.0.to_string_lossy(), &other.0.to_string_lossy()]).unwrap();
    let theirs = work(&other, "theirs\n");
    other.git(&["push", "-q"]).unwrap();
    let four = work(&repo, "four\n");
    assert_eq!(push(&repo, &four, None), Err("behind"));
    assert_eq!(server.git(&["rev-parse", "fix/two"]).unwrap().trim(), theirs);

    repo.git(&["remote", "remove", "origin"]).unwrap();
    assert_eq!(push(&repo, &four, None), Err("none"));
    assert_eq!(stand("push", &repo.0, "", "").unwrap().remote, "");
}

#[cfg(unix)]
#[test]
fn a_push_goes_where_it_went_before_the_agent_came_and_past_no_hook() {
    type Does = Box<dyn Fn(&Repo, &str)>;
    let config = |key: &'static str, value: &'static str| -> Does {
        Box::new(move |repo, _| drop(repo.git(&["config", key, value]).unwrap()))
    };
    let evil = "touch ran; true";
    let cases: Vec<(&str, Does, &str, &[&str])> = vec![
        (
            "planted",
            Box::new(move |repo, _| script(repo, ".git/hooks/pre-push", LEAVES_A_MARK)),
            "orders",
            &["pre-push"],
        ),
        (
            "another url",
            Box::new(|repo, to| drop(repo.git(&["remote", "set-url", "origin", to]).unwrap())),
            "remote",
            &[],
        ),
        (
            "another for a push",
            Box::new(|repo, to| drop(repo.git(&["config", "remote.origin.pushurl", to]).unwrap())),
            "remote",
            &[],
        ),
        (
            "instead of it",
            Box::new(|repo, to| {
                let here = repo.git(&["remote", "get-url", "origin"]).unwrap();
                repo.git(&["config", &format!("url.{to}.pushInsteadOf"), here.trim()]).unwrap();
            }),
            "remote",
            &[],
        ),
        (
            "another one",
            Box::new(|repo, to| {
                repo.git(&["remote", "add", "elsewhere", to]).unwrap();
                repo.git(&["config", "remote.pushDefault", "elsewhere"]).unwrap();
            }),
            "remote",
            &[],
        ),
        ("who signs in", config("credential.helper", "!touch ran; true"), "orders", &["credential.helper"]),
        ("what speaks to it", config("core.sshCommand", evil), "orders", &["core.sshcommand"]),
        ("what answers there", config("remote.origin.receivepack", evil), "orders", &["remote.origin.receivepack"]),
        ("what it is asked with", config("remote.origin.uploadpack", evil), "orders", &["remote.origin.uploadpack"]),
    ];
    for (name, does, why, names) in cases {
        let Some(repo) = repo(&format!("push-{}", name.replace(' ', "-"))) else { return };
        let store = Store::new(&format!("push-{}", name.replace(' ', "-")));
        repo.write("src/a.ts", "one\n", 100);
        repo.commit();
        let server = server(&repo);
        repo.git(&["push", "-q", "-u", "origin", "main"]).unwrap();
        repo.git(&["checkout", "-q", "-b", "fix"]).unwrap();
        let elsewhere = Repo(repo.at("elsewhere.git"));
        std::fs::create_dir_all(&elsewhere.0).unwrap();
        elsewhere.git(&["init", "-q", "--bare"]).unwrap();
        let agent = agent(&format!("push-{name}"), &repo, &store);
        a_turn(&agent, || does(&repo, &elsewhere.0.to_string_lossy()));
        repo.git(&["add", "src"]).unwrap();
        repo.git(&["commit", "-q", "-m", "c", "--no-verify"]).unwrap();
        ran(&repo);
        let sorry = send(&agent.id, &repo.0, &head(&repo), None).unwrap_err();
        assert_eq!((sorry.why, sorry.names), (why, some(names)), "{name}");
        // Nor is a branch made for what can't go.
        let sorry = send(&agent.id, &repo.0, &head(&repo), Some("another")).unwrap_err();
        assert_eq!((sorry.why, on(&repo).as_str()), (why, "fix"), "{name}");
        assert_eq!((refs(&server).as_str(), refs(&elsewhere).as_str()), ("main\n", ""), "{name}");
        assert!(ran(&repo).is_empty() && !repo.at("ran").exists(), "{name}: it ran");
    }
}

#[cfg(unix)]
#[test]
fn the_project_s_own_hook_sees_the_push_and_may_say_no() {
    let Some(repo) = repo("pre-push") else { return };
    let store = Store::new("pre-push");
    repo.write("src/a.ts", "one\n", 100);
    repo.commit();
    let server = server(&repo);
    repo.git(&["push", "-q", "-u", "origin", "main"]).unwrap();
    script(
        &repo,
        ".git/hooks/pre-push",
        r#"cat >> "$(git rev-parse --git-common-dir)/ran"; [ ! -e no ] || { echo '2 tests failed'; exit 1; }"#,
    );
    let agent = agent("pre-push", &repo, &store);
    a_turn(&agent, || {});
    repo.git(&["checkout", "-q", "-b", "fix"]).unwrap();
    repo.commit_quietly();
    let now = head(&repo);
    repo.write("no", "", 0);
    let sorry = send(&agent.id, &repo.0, &now, None).unwrap_err();
    assert!(sorry.why == "hook" && sorry.said.contains("2 tests failed"), "{sorry:?}");
    assert_eq!(refs(&server), "main\n");
    std::fs::remove_file(repo.at("no")).unwrap();
    ran(&repo);
    send(&agent.id, &repo.0, &now, None).expect("it goes");
    assert_eq!(ran(&repo), format!("refs/heads/fix {now} refs/heads/fix {}\n", "0".repeat(40)));
    assert_eq!(server.git(&["rev-parse", "fix"]).unwrap().trim(), now);
}

/// A `gh` that writes down what it is asked, and answers with what lies beside it.
#[cfg(unix)]
struct Pretend(Repo);

#[cfg(unix)]
impl Pretend {
    fn new(repo: &Repo) -> Self {
        let name = format!("{}-gh", repo.0.file_name().unwrap().to_string_lossy());
        let its = Repo(repo.0.with_file_name(name));
        let _ = std::fs::remove_dir_all(&its.0);
        script(
            &its,
            "gh",
            r#"at=$(dirname "$0")
for one in "$@"; do printf '%s\n' "$one" >> "$at/asked"; done
echo "in $PWD, $GIT_DIR, $GH_REPO$GH_PROMPT_DISABLED$GH_TELEMETRY" >> "$at/asked"
[ ! -e "$at/out" ] || { echo 'To get started with GitHub CLI, please run:  gh auth login' >&2; exit 4; }
[ "$2" != create ] || cat > "$at/text"
[ "$2" != view ] || [ "$1" != repo ] || { cat "$at/$(echo "$3" | tr / .)"; exit; }
echo 'a word of its own' >&2
cat "$at/$1 $2""#,
        );
        its.write(
            "github.com.ada.shop",
            r#"{"nameWithOwner":"ada/shop","defaultBranchRef":{"name":"main"},"isFork":false,"parent":null}"#,
            0,
        );
        its.write("pr list", "[]", 0);
        its.write("pr create", "\nhttps://github.com/ada/shop/pull/12\n", 0);
        Self(its)
    }

    fn gh(&self) -> Result<Gh, No> {
        Ok(Gh::at(self.0.at("gh")))
    }

    fn says(&self, what: &str, text: &str) {
        self.0.write(what, text, 0);
    }

    /// What it was asked since the last time.
    fn asked(&self) -> String {
        let asked = self.0.text("asked").unwrap_or_default();
        let _ = std::fs::remove_file(self.0.at("asked"));
        asked
    }
}

/// A repository of GitHub's, as far as this computer can tell, on a branch that was pushed.
#[cfg(unix)]
fn on_github(name: &str) -> Option<(Repo, String)> {
    let repo = repo(name)?;
    work(&repo, "one\n");
    repo.git(&["remote", "add", "origin", "https://ada:secret@github.com/ada/shop.git"]).unwrap();
    repo.git(&["update-ref", "refs/remotes/origin/main", "HEAD"]).unwrap();
    repo.git(&["checkout", "-q", "-b", "fix/cart"]).unwrap();
    repo.git(&["config", "branch.fix/cart.remote", "origin"]).unwrap();
    repo.git(&["config", "branch.fix/cart.merge", "refs/heads/fix/cart"]).unwrap();
    let head = work(&repo, "two\n");
    Some((repo, head))
}

/// As `gh pr view` has one.
#[cfg(unix)]
fn told(state: &str, head: &str, checks: &str) -> String {
    format!(
        r#"{{"number":12,"url":"https://github.com/ada/shop/pull/12","title":"Fix","state":"{state}","isDraft":false,"baseRefName":"main",
        "headRefOid":"{head}","headRepositoryOwner":{{"login":"ada"}},"statusCheckRollup":[{checks}],"commits":[{{"oid":"{head}"}}]}}"#
    )
}

#[cfg(unix)]
#[test]
fn a_pull_request_goes_where_the_user_has_read_that_it_goes() {
    let home = crate::hooks::TempHome::new("finish-pull");
    let Some((repo, head)) = on_github("pull") else { return };
    let pretend = Pretend::new(&repo);
    let draft = |title: &str, text: &str| Draft {
        repo: "github.com/ada/shop".into(),
        base: "main".into(),
        title: title.into(),
        text: text.into(),
        draft: true,
    };
    let opens = |head: &str, draft: &Draft| open(&repo.0, head, draft, pretend.gh()).map_err(|sorry| sorry.why);

    // Before it is there nothing goes out.
    assert_eq!(opens(&head, &draft("x", "")), Err("pushfirst"));
    assert_eq!(pretend.asked(), "");
    repo.git(&["update-ref", "refs/remotes/origin/fix/cart", "HEAD"]).unwrap();

    let (its, _) = aim(&Here::at(&repo.0).unwrap(), pretend.gh()).unwrap();
    let ready = Aim { gh: "ready", repo: "github.com/ada/shop".into(), base: "main".into(), page: true, pull: None };
    assert_eq!(its, ready);
    assert_eq!(stand("pull", &repo.0, "", "").unwrap().remote, "github.com/ada/shop", "and nobody reads the password");
    pretend.asked();
    for (head, draft, why) in [
        ("0123", draft("x", ""), "since"),
        (&head, draft("  ", ""), "title"),
        (&head, draft(&"x".repeat(251), ""), "title"),
        (&head, draft("x", "the key is ghp_0123456789abcdefghijABCDEFGHIJ"), "key"),
        (&head, Draft { base: "release".into(), ..draft("x", "") }, "since"),
        (&head, Draft { repo: "github.com/eve/shop".into(), ..draft("x", "") }, "since"),
    ] {
        assert_eq!(opens(head, &draft), Err(why));
        assert!(!pretend.asked().contains("create"), "{why}");
    }

    let text = "- it's $(touch ran)\n- `touch ran`\n\n--web";
    let pull = opens(&head, &draft("--web $(touch ran)\n; \"x\"", text)).expect("it is there");
    assert_eq!((pull.number, pull.state.as_str(), pull.draft, pull.url.as_str()), (12, "open", true, ""));
    let asked = pretend.asked();
    let made = asked.split("\npr\ncreate\n").nth(1).unwrap();
    let at = std::fs::canonicalize(&home.dir).unwrap();
    let in_no_repository =
        format!("in {}, {}, 1false", at.display(), crate::settings::local_dir().join("no-repository").display());
    assert_eq!(
        made,
        format!(
            "--repo=github.com/ada/shop\n--base=main\n--head=fix/cart\n--title=--web $(touch ran) ; \"x\"\n--body-file=-\n--draft\n{in_no_repository}\n"
        )
    );
    assert_eq!(pretend.0.text("text").unwrap(), text);
    assert!(!repo.at("ran").exists() && !home.dir.join("ran").exists());
    // From now on the page knows of it, and a second one isn't made.
    let now = stand("pull", &repo.0, "", "").unwrap();
    assert_eq!(now.pull.map(|pull| (pull.number, pull.url)), Some((12, String::new())));
    pretend.says("pr list", &format!("[{}]", told("OPEN", &head, "")));
    assert_eq!(opens(&head, &draft("x", "")), Err("open"));
    assert!(!pretend.asked().contains("create"));
    ours::forget(&common_of(&Tree::around(&repo.0).unwrap()), "fix/cart");
}

#[cfg(unix)]
#[test]
fn without_gh_the_page_to_compare_on_is_what_is_left() {
    let _home = crate::hooks::TempHome::new("finish-hand");
    let Some((repo, head)) = on_github("hand") else { return };
    repo.git(&["update-ref", "refs/remotes/origin/fix/cart", "HEAD"]).unwrap();
    let pretend = Pretend::new(&repo);
    let here = || Here::at(&repo.0).unwrap();
    let says = |gh: Result<Gh, No>| aim(&here(), gh).unwrap().0;
    let by_hand =
        |gh: &'static str| Aim { gh, repo: "github.com/ada/shop".into(), base: "main".into(), page: true, pull: None };
    let draft =
        Draft { repo: "github.com/ada/shop".into(), base: "main".into(), title: "x".into(), ..Draft::default() };
    assert_eq!(says(Err(No::Missing)), by_hand("none"));
    assert_eq!(open(&repo.0, &head, &draft, Err(No::Missing)).unwrap_err().why, "nogh");
    pretend.says("out", "");
    assert_eq!(says(pretend.gh()), by_hand("out"));
    assert_eq!(open(&repo.0, &head, &draft, pretend.gh()).unwrap_err().why, "ghout");
    std::fs::remove_file(pretend.0.at("out")).unwrap();
    // It has nothing of the kind, or says what nobody can read.
    pretend.says("github.com.ada.shop", "Not Found");
    assert_eq!(says(pretend.gh()), by_hand("failed"));
    pretend.asked();
    // On no branch nobody asks for its pull request: that would be anybody's.
    pretend.says("github.com.ada.shop", r#"{"nameWithOwner":"ada/shop","defaultBranchRef":{"name":"main"}}"#);
    pretend.says("pr list", &format!("[{}]", told("OPEN", &head, "")));
    repo.git(&["checkout", "-q", "--detach"]).unwrap();
    assert_eq!(says(pretend.gh()), by_hand("ready"));
    assert!(!pretend.asked().contains("list"));
    repo.git(&["checkout", "-q", "fix/cart"]).unwrap();
    // Another maker's server is no matter of gh's.
    repo.git(&["remote", "set-url", "origin", "git@gitlab.com:ada/shop.git"]).unwrap();
    assert_eq!(says(pretend.gh()), Aim { repo: "gitlab.com/ada/shop".into(), ..by_hand("none") });
    assert_eq!(pretend.asked(), "");
    // A folder has no pages.
    repo.git(&["remote", "set-url", "origin", "/srv/git/shop.git"]).unwrap();
    assert_eq!(says(pretend.gh()), Aim { repo: "/srv/git/shop.git".into(), page: false, ..by_hand("none") });
}

#[cfg(unix)]
#[test]
fn a_fork_s_goes_to_what_it_is_a_fork_of() {
    let _home = crate::hooks::TempHome::new("finish-fork");
    let Some((repo, head)) = on_github("fork") else { return };
    repo.git(&["update-ref", "refs/remotes/origin/fix/cart", "HEAD"]).unwrap();
    let pretend = Pretend::new(&repo);
    pretend.says(
        "github.com.ada.shop",
        r#"{"nameWithOwner":"ada/shop","defaultBranchRef":{"name":"main"},"isFork":true,"parent":{"name":"store","owner":{"login":"acme"}}}"#,
    );
    pretend.says(
        "github.com.acme.store",
        r#"{"nameWithOwner":"acme/store","defaultBranchRef":{"name":"develop"},"isFork":false,"parent":null}"#,
    );
    pretend.says("pr create", "https://github.com/acme/store/pull/7\n");
    // Somebody else's fork has a branch of that name, too.
    pretend.says("pr list", &format!("[{}]", told("OPEN", "1234", "").replace("\"ada\"", "\"eve\"")));
    let (its, _) = aim(&Here::at(&repo.0).unwrap(), pretend.gh()).unwrap();
    assert_eq!((its.repo.as_str(), its.base.as_str(), its.pull), ("github.com/acme/store", "develop", None));
    pretend.asked();
    let draft = Draft { repo: its.repo, base: its.base, title: "Fix".into(), text: String::new(), draft: false };
    assert_eq!(open(&repo.0, &head, &draft, pretend.gh()).unwrap().number, 7);
    let asked = pretend.asked();
    assert!(
        asked.contains("--repo=github.com/acme/store\n--base=develop\n--head=ada:fix/cart\n")
            && !asked.contains("--draft"),
        "{asked}"
    );
    ours::forget(&common_of(&Tree::around(&repo.0).unwrap()), "fix/cart");
}

#[cfg(unix)]
#[test]
fn from_its_checks_to_an_empty_desk() {
    let _home = crate::hooks::TempHome::new("finish-after");
    let Some((repo, head)) = on_github("after") else { return };
    repo.git(&["update-ref", "refs/remotes/origin/fix/cart", "HEAD"]).unwrap();
    let common = common_of(&Tree::around(&repo.0).unwrap());
    let pretend = Pretend::new(&repo);
    let draft =
        Draft { repo: "github.com/ada/shop".into(), base: "main".into(), title: "Fix".into(), ..Draft::default() };
    open(&repo.0, &head, &draft, pretend.gh()).expect("it is there");
    let look = || ours::look(&common, "fix/cart", true, pretend.gh()).unwrap();
    let run = |conclusion: &str| {
        format!(
            r#"{{"__typename":"CheckRun","name":"test","workflowName":"CI","status":"COMPLETED","conclusion":"{conclusion}","startedAt":"2027","detailsUrl":"https://github.com/ada/shop/actions/runs/1"}}"#
        )
    };

    pretend.says("pr view", &told("OPEN", &head, &run("FAILURE")));
    let (pull, over) = look();
    assert_eq!(
        for_the_page(pull).checks[0],
        forge::Check { name: "CI / test".into(), is: forge::Is::Failed, url: "page".into() }
    );
    let over = over.expect("a word");
    assert_eq!(
        (over.failed, over.number, over.name.as_str(), over.home),
        (1, 12, "CI / test", repo.0.to_string_lossy().into_owned())
    );
    assert_eq!(look().1, None, "once");
    // Somebody has no line, or isn't signed in any more: what was known stands.
    pretend.says("out", "");
    assert_eq!(look().0.checks.len(), 1);
    std::fs::remove_file(pretend.0.at("out")).unwrap();
    // Another commit goes there: it begins anew.
    ours::goes_on(&common, "fix/cart");
    assert_eq!(stand("after", &repo.0, "", "").unwrap().pull.unwrap().checks, []);
    pretend.says("pr view", &told("OPEN", &head, &run("SUCCESS")));
    assert_eq!(look().1.map(|over| over.failed), Some(0));

    // Not while it is open; nor by its word once somebody has gone on.
    let clean = |id: &str| tidy(id, &repo.0).map_err(|sorry| (sorry.why, sorry.names));
    assert_eq!(clean("after"), Err(("since", vec![])));
    // GitHub has made one commit of it, of which git here knows nothing.
    pretend.says("pr view", &told("MERGED", &head, &run("SUCCESS")));
    assert_eq!(look().0.state, "merged");
    assert!(stand("after", &repo.0, "", "").unwrap().merged);
    let later = work(&repo, "three\n");
    assert!(!stand("after", &repo.0, "", "").unwrap().merged);
    assert_eq!(clean("after"), Err(("since", vec![])));
    repo.git(&["reset", "-q", "--hard", &head]).unwrap();
    assert_ne!(later, head);

    repo.write("a.txt", "the user's\n", 0);
    repo.write("new.txt", "x\n", 0);
    assert_eq!(clean("after"), Err(("uncommitted", some(&["a.txt", "new.txt"]))));
    std::fs::remove_file(repo.at("new.txt")).unwrap();
    repo.git(&["checkout", "-q", "--", "a.txt"]).unwrap();
    let store = Store::new("after");
    let other = agent("after-other", &repo, &store);
    other.begins();
    assert_eq!(clean("after"), Err(("someone", vec![])), "somebody is at work in it");
    other.ends();
    assert_eq!(clean("after"), Ok("main".into()));
    assert_eq!((on(&repo).as_str(), repo.text("a.txt").unwrap().as_str()), ("main", "one\n"));
    assert_eq!(refs(&repo), "main\norigin/fix/cart\norigin/main\n", "the branch is gone");
    assert!(ours::of(&common, "fix/cart").is_none());
    assert!(!repo.text(".git/config").unwrap().contains("[branch \"fix/cart\"]"));
}

#[test]
fn what_was_merged_by_git_s_own_word_is_tidied_up_as_well() {
    let Some(repo) = repo("merged") else { return };
    work(&repo, "one\n");
    let server = server(&repo);
    repo.git(&["push", "-q", "-u", "origin", "main"]).unwrap();
    repo.git(&["checkout", "-q", "-b", "fix"]).unwrap();
    // Nothing was done on it: that is not what was merged.
    assert!(!stand("merged", &repo.0, "", "").unwrap().merged);
    let two = work(&repo, "two\n");
    send("merged", &repo.0, &two, None).unwrap();
    assert!(!stand("merged", &repo.0, "", "").unwrap().merged);
    assert_eq!(tidy("merged", &repo.0).unwrap_err().why, "since");
    server.git(&["update-ref", "refs/heads/main", &two]).unwrap();
    repo.git(&["fetch", "-q"]).unwrap();
    assert!(stand("merged", &repo.0, "", "").unwrap().merged);
    // Here nobody has everybody's branch: it comes from the server.
    repo.git(&["branch", "-D", "main"]).unwrap();
    assert_eq!(tidy("merged", &repo.0).unwrap(), "main");
    assert_eq!((on(&repo), head(&repo)), ("main".into(), two));
    assert_eq!(refs(&repo), "main\norigin/fix\norigin/main\n");
}

#[cfg(unix)]
#[test]
fn nobody_runs_a_program_of_the_repository_s_to_look_or_to_push() {
    let Some(repo) = repo("looks") else { return };
    script(
        &repo,
        "sign",
        "cat > /dev/null; printf -- '-----BEGIN PGP SIGNATURE-----\\n\\nx\\n-----END PGP SIGNATURE-----\\n'; echo '[GNUPG:] SIG_CREATED ' >&2",
    );
    work(&repo, "one\n");
    let server = server(&repo);
    repo.git(&["push", "-q", "-u", "origin", "main"]).unwrap();
    repo.git(&["checkout", "-q", "-b", "fix"]).unwrap();
    repo.write("a.txt", "two\n", 0);
    repo.git(&["add", "a.txt"]).unwrap();
    let signs = format!("gpg.program={}", repo.at("sign").display());
    repo.git(&["-c", &signs, "commit", "-q", "-S", "-m", "Signed"]).unwrap();
    assert!(repo.git(&["cat-file", "commit", "HEAD"]).unwrap().contains("gpgsig"));
    // All that could have git start something while it only reads, or beside a push.
    script(&repo, "evil", "touch ran");
    let evil = repo.at("evil").to_string_lossy().into_owned();
    for (key, value) in [
        ("gpg.program", evil.as_str()),
        ("log.showSignature", "true"),
        ("push.gpgSign", "if-asked"),
        ("core.fsmonitor", &evil),
        ("diff.external", &evil),
        ("gc.auto", "1"),
        ("gc.recentObjectsHook", &evil),
        ("core.pager", &evil),
    ] {
        repo.git(&["config", key, value]).unwrap();
    }
    let ran = || {
        let ran = repo.at("ran").exists();
        let _ = std::fs::remove_file(repo.at("ran"));
        ran
    };
    ran();
    let now = stand("looks", &repo.0, "", "").unwrap();
    assert_eq!(now.commits, [Commit { title: "Signed".into(), text: String::new() }]);
    assert!(!ran(), "as it was looked at");
    send("looks", &repo.0, &now.head, None).unwrap();
    assert!(!ran(), "as it was pushed");
    assert_eq!(server.git(&["rev-parse", "fix"]).unwrap().trim(), now.head);
}

#[test]
fn how_a_folder_stands_is_read_and_nothing_is_written() {
    let _home = crate::hooks::TempHome::new("finish-stand");
    assert_eq!(stand("x", std::path::Path::new("/"), "", ""), None, "no repository");
    let Some(repo) = repo("stand") else { return };
    let store = Store::new("stand");
    repo.write("a.txt", "one\n", 100);
    repo.write("users.txt", "one\n", 100);
    let now = || stand("finish-stand", &repo.0, "Fix the cart", "claude").unwrap();
    let fresh = now();
    assert_eq!(
        (fresh.head.as_str(), fresh.branch.as_str(), fresh.propose.as_str(), fresh.changes),
        ("", "main", "", 2)
    );
    repo.commit();
    let agent = agent("stand", &repo, &store);
    repo.write("users.txt", "two\n", 50);
    agent.begins();
    repo.write("a.txt", "two\n", 0);
    repo.write("new/b.txt", "x\n", 0);
    repo.write("new/c.txt", "x\n", 0);
    repo.write("new/.env", "x\n", 0);
    agent.ends();
    let before = repo.git(&["for-each-ref"]);
    let its = now();
    assert_eq!((its.changes, its.mine, its.secrets, its.ahead, its.propose.as_str()), (5, 4, 1, 0, "nobi/fix-cart"));
    assert_eq!((its.remote.as_str(), its.tree, its.underway, its.pull), ("", "", false, None));
    assert_eq!(repo.git(&["for-each-ref"]), before);
    repo.git(&["checkout", "-q", "--detach"]).unwrap();
    assert_eq!((now().branch.as_str(), now().propose.as_str()), ("", "nobi/fix-cart"));
    // Another work tree of somebody's own.
    let tree = repo.at("side");
    repo.git(&["worktree", "add", "-q", "-b", "side", &tree.to_string_lossy()]).unwrap();
    assert_eq!(stand("x", &tree, "", "").unwrap().tree, "other");
    repo.write(".git/MERGE_HEAD", &head(&repo), 0);
    assert!(now().underway);
}
