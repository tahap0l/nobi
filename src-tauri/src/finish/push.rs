//! Where the work goes: the repository's server, a branch there, and the page on which a pull request is made by hand.
//!
//! git itself pushes, with the user's own sign-in, and one branch to the same name: no force, no tags, nothing else that
//! the settings may say about a push. What the server answers is somebody else's text: of an address in it only one on
//! that same server counts.

use std::time::Duration;

use super::orders::{self, Go, Step};
use super::Sorry;
use crate::checks::{self, Running};
use crate::found;
use crate::worktrees::git::{Git, Trouble};

/// A large push over a slow line, and a hook that runs the tests before it.
const PATIENCE: Duration = Duration::from_secs(30 * 60);
/// A server is asked one thing.
const ASK: Duration = Duration::from_secs(60);

/// Whose server it is, as far as its address says: each has its own page for a new pull request.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    GitHub,
    GitLab,
    Bitbucket,
    /// Gitea, Forgejo and Codeberg.
    Gitea,
    Other,
}

/// A repository on a server that has pages.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Place {
    /// "github.com", with a port where the pages have one of their own.
    pub host: String,
    /// "ada/shop".
    pub path: String,
    pub kind: Kind,
}

/// Where a branch is pushed to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Remote {
    /// "origin".
    pub name: String,
    /// What the user reads: "github.com/ada/shop", or a folder.
    pub shown: String,
    /// None: a folder, or nobody could open a page there.
    pub place: Option<Place>,
}

fn kind_of(host: &str) -> Kind {
    let is = |names: &[&str]| names.iter().any(|name| host == *name || host.starts_with(&format!("{name}.")));
    match host {
        "github.com" => Kind::GitHub,
        _ if host.ends_with(".ghe.com") || is(&["github"]) => Kind::GitHub,
        "gitlab.com" => Kind::GitLab,
        _ if is(&["gitlab"]) => Kind::GitLab,
        "bitbucket.org" => Kind::Bitbucket,
        "codeberg.org" | "gitea.com" => Kind::Gitea,
        _ if is(&["gitea", "forgejo"]) => Kind::Gitea,
        _ => Kind::Other,
    }
}

/// The repository behind an address. `real`: what a name without a dot stands for in the user's ssh settings.
fn place_of(url: &str, real: &dyn Fn(&str) -> Option<String>) -> Option<Place> {
    let (is_web, rest) = match url.split_once("://") {
        Some(("https" | "http", rest)) => (true, rest.to_string()),
        Some(("ssh" | "git+ssh" | "ssh+git" | "git", rest)) => (false, rest.to_string()),
        Some(_) => return None,
        // `git@github.com:ada/shop.git`, and no folder: `C:\src`, `../shop`.
        None => {
            let (host, path) = url.split_once(':').filter(|(host, _)| host.len() > 1 && !host.contains(['/', '\\']))?;
            (false, format!("{host}/{}", path.trim_start_matches('/')))
        }
    };
    let (host, path) = rest.split_once('/')?;
    // Never whoever signs in there, and with which password.
    let host = host.rsplit('@').next()?.to_ascii_lowercase();
    // The port is the web's only where the address is.
    let (name, port) = host.split_once(':').map_or((host.as_str(), None), |(name, port)| (name, Some(port)));
    let name = match name {
        "ssh.github.com" | "www.github.com" => "github.com".to_string(),
        "altssh.gitlab.com" => "gitlab.com".into(),
        "altssh.bitbucket.org" => "bitbucket.org".into(),
        name if !name.contains('.') && !is_web => real(name)?.to_ascii_lowercase(),
        name => name.into(),
    };
    let port = port.filter(|port| is_web && !port.is_empty() && port.bytes().all(|b| b.is_ascii_digit()));
    let is_host = !name.is_empty() && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-');
    let path = path.trim_matches('/');
    let path = path.strip_suffix(".git").unwrap_or(path);
    let is_part = |part: &str| {
        !matches!(part, "" | "." | "..") && part.bytes().all(|b| b.is_ascii_alphanumeric() || b"._~-".contains(&b))
    };
    if !is_host || !path.contains('/') || !path.split('/').all(is_part) {
        return None;
    }
    let host = port.map_or(name.clone(), |port| format!("{name}:{port}"));
    Some(Place { kind: kind_of(&name), host, path: path.into() })
}

/// What a name stands for in the user's ssh settings, as `ssh` itself says it: nothing is connected to.
fn real_host(name: &str) -> Option<String> {
    let is_name = !name.starts_with('-') && name.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b));
    let mut ask = crate::sys::command(found::program("ssh").filter(|_| is_name)?);
    ask.args(["-G", name]);
    let said = crate::widgets::output_within(ask, Duration::from_secs(3))?;
    let said = String::from_utf8_lossy(&said.stdout);
    let host = said.lines().find_map(|line| line.strip_prefix("hostname "))?.trim().to_string();
    (host != name && host.contains('.')).then_some(host)
}

impl Place {
    /// As gh takes it.
    pub fn for_gh(&self) -> String {
        format!("{}/{}", self.host, self.path)
    }

    /// The page on which a pull request from `branch` into `base` is made by hand. None: nobody knows it.
    pub fn compare(&self, base: &str, branch: &str) -> Option<String> {
        let (at, base, branch) = (format!("https://{}/{}", self.host, self.path), escaped(base), escaped(branch));
        if base.is_empty() || branch.is_empty() {
            return None;
        }
        match self.kind {
            Kind::GitHub => Some(format!("{at}/compare/{base}...{branch}?expand=1")),
            Kind::GitLab => Some(format!(
                "{at}/-/merge_requests/new?merge_request%5Bsource_branch%5D={branch}&merge_request%5Btarget_branch%5D={base}"
            )),
            Kind::Bitbucket => Some(format!("{at}/pull-requests/new?source={branch}&dest={base}")),
            Kind::Gitea => Some(format!("{at}/compare/{base}...{branch}")),
            Kind::Other => None,
        }
    }

    /// Whether an address lies on this server, and is one a browser may be sent to.
    pub fn has(&self, url: &str) -> bool {
        let here = format!("https://{}/", self.host);
        url.get(..here.len()).is_some_and(|start| start.eq_ignore_ascii_case(&here))
            && !url.chars().any(|c| c.is_control() || c.is_whitespace())
    }
}

/// A branch's name in an address; a slash is none of its own there.
fn escaped(name: &str) -> String {
    let plain = |b: u8| b.is_ascii_alphanumeric() || b"-._~/".contains(&b);
    name.bytes().map(|b| if plain(b) { char::from(b).to_string() } else { format!("%{b:02X}") }).collect()
}

/// The remote that git would push this branch to. None: there is none.
pub fn remote_of(git: &Git, branch: &str) -> Option<Remote> {
    let all = git.say(&["remote"]).ok()?;
    let all: Vec<&str> = all.lines().filter(|name| !name.is_empty() && !name.starts_with('-')).collect();
    let set = |key: &str| git.say(&["config", "--get", key]).ok().filter(|name| all.contains(&name.as_str()));
    let own = |what: &str| set(&format!("branch.{branch}.{what}")).filter(|_| !branch.is_empty());
    let name = own("pushRemote")
        .or_else(|| set("remote.pushDefault"))
        .or_else(|| own("remote"))
        .or_else(|| all.contains(&"origin").then(|| "origin".into()))
        .or_else(|| (all.len() == 1).then(|| all[0].to_string()))?;
    let urls = git.say(&["remote", "get-url", "--push", "--all", &name]).ok()?;
    let urls: Vec<&str> = urls.lines().collect();
    let place = match urls[..] {
        [url] => place_of(url, &real_host),
        _ => None,
    };
    let plainly = |url: &&str| {
        let place = place_of(url, &real_host);
        place.map_or_else(|| crate::redact::redact(url), |place| place.for_gh())
    };
    let shown = urls.iter().map(plainly).collect::<Vec<_>>().join(", ");
    Some(Remote { name, shown, place })
}

/// What came of a push.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Pushed {
    /// The page the server itself offers for a pull request.
    pub page: Option<String>,
}

/// The branch everybody works on, by the server's own word: what is known of that here may be from the day of the clone.
/// None where it has nothing yet, or is too old to say.
fn everybodys(by: &Git, remote: &Remote, running: &Running) -> Result<Option<String>, Sorry> {
    let ask = by.command(&["ls-remote", "--symref", "--", &remote.name, "HEAD"]);
    let ended = checks::to_its_end(ask, None, running, ASK)
        .map_err(|why| Sorry { said: why.to_string(), ..Sorry::word("git") })?;
    if ended.late || !ended.status.is_some_and(|status| status.success()) {
        return Err(came_to_nothing(&ended, running, false));
    }
    // "ref: refs/heads/main\tHEAD", and on a line of its own the commit it stands on.
    let names = ended.out.lines().filter_map(|line| line.strip_suffix("\tHEAD"));
    Ok(names.filter_map(|name| name.strip_prefix("ref: refs/heads/")).map(String::from).next())
}

fn came_to_nothing(ended: &checks::Ended, running: &Running, with_hooks: bool) -> Sorry {
    let why = match () {
        () if running.is_stopped() => "stopped",
        () if ended.late => "late",
        () => why_not(&ended.text, with_hooks),
    };
    Sorry { said: checks::last_lines(&ended.text), ..Sorry::word(why) }
}

/// Pushes `branch`, and says where a pull request can be made.
pub fn push(
    session: &str,
    git: &Git,
    root: &std::path::Path,
    remote: &Remote,
    branch: &str,
    running: &Running,
) -> Result<Pushed, Sorry> {
    let (by, with_hooks) = match orders::go(session, root, Step::Push, &[]) {
        Go::Own => (git.as_own(), false),
        Go::Typed(_) => (git.as_typed(), true),
        no @ Go::No { .. } => return Err(Sorry::orders(no)),
    };
    if everybodys(&by, remote, running)?.as_deref() == Some(branch) {
        return Err(Sorry::word("main"));
    }
    let only = format!("refs/heads/{branch}:refs/heads/{branch}");
    let plain =
        ["push", "--porcelain", "--no-follow-tags", "--no-signed", "--recurse-submodules=check", "--set-upstream"];
    let command = by.command(&[&plain[..], &["--", &remote.name, &only]].concat());
    let ended = checks::to_its_end(command, None, running, PATIENCE)
        .map_err(|why| Sorry { said: why.to_string(), ..Sorry::word("git") })?;
    if ended.status.is_some_and(|status| status.success()) && !ended.late {
        let page = remote.place.as_ref().and_then(|place| offered(&ended.text, place));
        return Ok(Pushed { page });
    }
    Err(came_to_nothing(&ended, running, with_hooks))
}

/// Why git didn't push, by what it said.
fn why_not(said: &str, with_hooks: bool) -> &'static str {
    let has = |any: &[&str]| any.iter().any(|one| said.contains(one));
    // "!\trefs/heads/x:refs/heads/x\t[rejected] (fetch first)".
    let refused = said.lines().find(|line| line.starts_with("!\t")).unwrap_or_default();
    match () {
        () if refused.contains("[rejected]") => "behind",
        () if !refused.is_empty() => "refused",
        () if has(&[
            "could not read Username",
            "could not read Password",
            "Authentication failed",
            "Permission denied",
            "Host key verification failed",
            "terminal prompts disabled",
            "Repository not found",
            "403",
        ]) =>
        {
            "login"
        }
        () if has(&[
            "Could not resolve host",
            "unable to access",
            "Connection refused",
            "Connection timed out",
            "Could not read from remote",
        ]) =>
        {
            "offline"
        }
        () if has(&["can not be found on any remote", "cannot be found on any remote"]) => "submodule",
        () if with_hooks && has(&["failed to push some refs"]) => "hook",
        () => "git",
    }
}

/// The address the server offers after a push: "remote:      https://github.com/ada/shop/pull/new/fix".
fn offered(said: &str, place: &Place) -> Option<String> {
    let lines = said.lines().filter_map(|line| line.trim_start().strip_prefix("remote:"));
    let words = lines.flat_map(str::split_whitespace).map(|word| word.trim_end_matches(['.', ',', ')']));
    words.filter(|word| word.len() < 2_000).find(|word| place.has(word)).map(String::from)
}

/// The branch everybody works on, as the server says it or else as it is usually called: "main". "" where nobody knows.
pub fn main_branch(git: &Git, remote: Option<&str>) -> String {
    let there = |name: &str| git.say(&["rev-parse", "--verify", "--quiet", name]).is_ok();
    if let Some(remote) = remote {
        let head = git.say(&["symbolic-ref", "--quiet", &format!("refs/remotes/{remote}/HEAD")]);
        let start = format!("refs/remotes/{remote}/");
        if let Some(name) = head.ok().and_then(|head| head.strip_prefix(&start).map(String::from)) {
            return name;
        }
    }
    let set = git.say(&["config", "--get", "init.defaultBranch"]).unwrap_or_default();
    let names = [set.as_str(), "main", "master", "trunk", "develop"];
    let own = |name: &&&str| {
        let on_server = remote.is_some_and(|remote| there(&format!("refs/remotes/{remote}/{name}")));
        !name.is_empty() && !name.starts_with('-') && (on_server || there(&format!("refs/heads/{name}")))
    };
    names.iter().find(own).map(|name| name.to_string()).unwrap_or_default()
}

/// Commits that are on no server yet, as far as this computer has heard.
pub fn ahead(git: &Git) -> Result<usize, Trouble> {
    Ok(git.say(&["rev-list", "--count", "HEAD", "--not", "--remotes"])?.parse().unwrap_or(0))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn place(url: &str) -> Option<(String, String, Kind)> {
        let real = |name: &str| (name == "github-work").then(|| "github.com".to_string());
        place_of(url, &real).map(|it| (it.host, it.path, it.kind))
    }

    #[test]
    fn an_address_says_where_the_work_goes_and_never_who_signs_in() {
        let on = |host: &str, path: &str, kind| Some((host.to_string(), path.to_string(), kind));
        for (url, told) in [
            ("https://github.com/ada/shop.git", on("github.com", "ada/shop", Kind::GitHub)),
            ("https://ada:ghp_secret@github.com/ada/shop", on("github.com", "ada/shop", Kind::GitHub)),
            ("git@github.com:ada/shop.git", on("github.com", "ada/shop", Kind::GitHub)),
            ("git@github-work:ada/shop.git", on("github.com", "ada/shop", Kind::GitHub)),
            ("ssh://git@ssh.github.com:443/ada/shop.git", on("github.com", "ada/shop", Kind::GitHub)),
            ("https://acme.ghe.com/ada/shop", on("acme.ghe.com", "ada/shop", Kind::GitHub)),
            (
                "https://gitlab.example.com:8443/team/web/shop.git",
                on("gitlab.example.com:8443", "team/web/shop", Kind::GitLab),
            ),
            ("ssh://git@git.example.com:2222/ada/shop", on("git.example.com", "ada/shop", Kind::Other)),
            ("https://bitbucket.org/ada/shop/", on("bitbucket.org", "ada/shop", Kind::Bitbucket)),
            ("git@codeberg.org:ada/shop.git", on("codeberg.org", "ada/shop", Kind::Gitea)),
            ("git@nowhere:ada/shop.git", None),
            ("/srv/git/shop.git", None),
            ("../shop", None),
            (r"C:\src\shop", None),
            ("file:///srv/git/shop.git", None),
            ("ext::sh -c evil", None),
            ("https://github.com/ada", None),
            ("https://github.com/ada/../evil/x", None),
            ("https://github.com/ada/shop?x=1", None),
            ("https://evil.test\\@github.com/ada/shop", on("github.com", "ada/shop", Kind::GitHub)),
        ] {
            assert_eq!(place(url), told, "{url}");
        }
    }

    #[test]
    fn the_page_for_a_pull_request_is_on_that_server_and_names_the_branches() {
        let at = |url: &str| place_of(url, &|_| None).unwrap();
        let compare = |url: &str| at(url).compare("main", "fix/a&b=c d").unwrap();
        assert_eq!(
            compare("git@github.com:ada/shop.git"),
            "https://github.com/ada/shop/compare/main...fix/a%26b%3Dc%20d?expand=1"
        );
        assert!(compare("git@gitlab.com:ada/shop.git")
            .ends_with("source_branch%5D=fix/a%26b%3Dc%20d&merge_request%5Btarget_branch%5D=main"));
        assert_eq!(at("https://git.example.com/ada/shop").compare("main", "x"), None);
        assert_eq!(at("git@github.com:ada/shop.git").compare("", "x"), None);

        let said = "remote: \nremote: Create a pull request for 'x' on GitHub by visiting:        \nremote:      https://github.com/ada/shop/pull/new/x        \nremote: \nTo github.com:ada/shop.git\n*\trefs/heads/x:refs/heads/x\t[new branch]\nDone\n";
        let github = at("git@github.com:ada/shop.git");
        assert_eq!(offered(said, &github).as_deref(), Some("https://github.com/ada/shop/pull/new/x"));
        for evil in [
            "https://evil.test/x",
            "https://github.com.evil.test/ada",
            "http://github.com/ada/shop",
            "javascript:alert(1)",
        ] {
            assert_eq!(offered(&format!("remote: visit {evil} now"), &github), None, "{evil}");
        }
        assert_eq!(offered("See https://github.com/ada/shop/pull/new/x", &github), None, "only what the server says");
    }

    #[test]
    fn why_a_push_came_to_nothing_is_read_from_git_s_own_words() {
        for (said, hooks, why) in [
            ("To x\n!\trefs/heads/x:refs/heads/x\t[rejected] (fetch first)\nDone\nerror: failed to push some refs to 'x'", false, "behind"),
            ("!\trefs/heads/x:refs/heads/x\t[remote rejected] (protected branch hook declined)\n", false, "refused"),
            ("fatal: could not read Username for 'https://github.com': terminal prompts disabled", false, "login"),
            ("git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.", false, "login"),
            ("fatal: unable to access 'https://github.com/a/b/': Could not resolve host: github.com", false, "offline"),
            ("2 tests failed\nerror: failed to push some refs to 'x'", true, "hook"),
            ("error: src refspec refs/heads/x does not match any\nerror: failed to push some refs to 'x'", false, "git"),
        ] {
            assert_eq!(why_not(said, hooks), why, "{said}");
        }
    }
}
