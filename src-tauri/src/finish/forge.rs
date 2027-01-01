//! Pull requests and their checks, through the user's own `gh` and the sign-in it has. Nobi never sees that.
//!
//! gh looks into the repository it is started in, and has git look there, too. So it isn't started in one: it is told by
//! name which repository it is about, which branch, and the text comes on its standard input. What it answers was written
//! by others in part (a check's name, a title, an address): one line of plain text each, and an address only by https.

use std::path::PathBuf;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::checks::{self, Running};
use crate::{found, settings, sys};

/// So long gh may take for a look, and for making a pull request.
const LOOK: Duration = Duration::from_secs(25);
const MAKE: Duration = Duration::from_secs(90);
/// Checks that are told of, and how long a line of somebody else's is.
const MOST_CHECKS: usize = 60;
const WIDE: usize = 120;

/// What isn't gh's to know from whoever started Nobi: another repository, a terminal that isn't there.
const NOT_FOR_IT: [&str; 11] = [
    "GH_REPO",
    "GH_HOST",
    "GH_FORCE_TTY",
    "GH_DEBUG",
    "DEBUG",
    "CLICOLOR_FORCE",
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_CONFIG_PARAMETERS",
    "GIT_CONFIG_COUNT",
];

/// Why gh has nothing to say.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum No {
    /// It isn't on this computer.
    Missing,
    /// Nobody is signed in for that server.
    SignedOut,
    Slow,
    Said(String),
}

/// How one check stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Is {
    Failed,
    Running,
    Passed,
    /// Left out, or called off.
    Skipped,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Check {
    pub name: String,
    pub is: Is,
    /// Its page. The island isn't told where that is, only that there is one.
    #[serde(skip_serializing_if = "String::is_empty", default)]
    pub url: String,
}

/// A pull request, as it stands.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Pull {
    pub number: u64,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub url: String,
    pub title: String,
    /// "open", "merged" or "closed".
    pub state: String,
    pub draft: bool,
    /// The branch it goes into.
    pub base: String,
    /// The commit it ends with; and once it is merged, all it had: somebody may have added to it on the server.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub head: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub commits: Vec<String>,
    /// Those that failed first.
    pub checks: Vec<Check>,
}

/// The repository a pull request is made in.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Target {
    /// "github.com/ada/shop": where the branch was pushed to, or what that is a fork of.
    pub repo: String,
    pub base: String,
    /// Whose branch it is, where that is a fork: "ada".
    pub owner: String,
}

#[derive(Clone)]
pub struct Gh {
    program: PathBuf,
}

fn line(text: &str) -> String {
    let plain: String = text.chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    plain.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(WIDE).collect()
}

/// What the log may say of gh's words, which name repositories: " (HTTP 404)", or nothing.
pub fn code_in(said: &str) -> String {
    let code = said.split("HTTP ").nth(1).and_then(|rest| rest.get(..3));
    let code = code.filter(|code| code.bytes().all(|b| b.is_ascii_digit()));
    code.map(|code| format!(" (HTTP {code})")).unwrap_or_default()
}

fn text(value: &Value) -> String {
    value.as_str().unwrap_or_default().to_string()
}

fn https(url: &Value) -> String {
    let url = text(url);
    let plain = url.len() < 2_000 && !url.chars().any(|c| c.is_control() || c.is_whitespace());
    if plain && url.starts_with("https://") {
        url
    } else {
        String::new()
    }
}

/// How a check stands by the words GitHub has for it: a run has a status and, once it is over, a conclusion; what other
/// services say has a state alone. A word that isn't known here may yet become anything.
fn stands(status: &str, conclusion: &str) -> Is {
    let word = if status.is_empty() || status == "COMPLETED" { conclusion } else { status };
    match word {
        "SUCCESS" => Is::Passed,
        "SKIPPED" | "NEUTRAL" | "CANCELLED" => Is::Skipped,
        "ERROR" | "FAILURE" | "TIMED_OUT" | "ACTION_REQUIRED" | "STARTUP_FAILURE" => Is::Failed,
        _ => Is::Running,
    }
}

/// The checks of a pull request. One that ran again counts by its last run.
fn checks_in(all: &Value) -> Vec<Check> {
    let mut last: Vec<(String, String, Check)> = Vec::new();
    for one in all.as_array().into_iter().flatten() {
        let is_run = one["__typename"] != "StatusContext" && one["context"].is_null();
        let (name, flow) = if is_run {
            (text(&one["name"]), text(&one["workflowName"]))
        } else {
            (text(&one["context"]), String::new())
        };
        let is = if is_run {
            stands(&text(&one["status"]), &text(&one["conclusion"]))
        } else {
            stands("", &text(&one["state"]))
        };
        let url = https(if is_run { &one["detailsUrl"] } else { &one["targetUrl"] });
        let shown = if flow.is_empty() || flow == name { line(&name) } else { line(&format!("{flow} / {name}")) };
        if shown.is_empty() {
            continue;
        }
        let (began, check) = (text(&one["startedAt"]), Check { name: shown, is, url });
        let key = format!("{flow}\n{name}");
        // Times are written so that the later one is the greater text.
        match last.iter_mut().find(|(known, ..)| *known == key) {
            Some(known) if known.1 <= began => *known = (key, began, check),
            Some(_) => {}
            None => last.push((key, began, check)),
        }
    }
    let mut checks: Vec<Check> = last.into_iter().map(|(_, _, check)| check).collect();
    checks.sort_by(|a, b| (a.is, &a.name).cmp(&(b.is, &b.name)));
    checks.truncate(MOST_CHECKS);
    checks
}

fn pull_in(said: &Value) -> Option<Pull> {
    Some(Pull {
        number: said["number"].as_u64()?,
        url: Some(https(&said["url"])).filter(|url| !url.is_empty())?,
        title: line(&text(&said["title"])),
        state: text(&said["state"]).to_lowercase(),
        draft: said["isDraft"].as_bool().unwrap_or(false),
        base: line(&text(&said["baseRefName"])),
        head: text(&said["headRefOid"]),
        checks: checks_in(&said["statusCheckRollup"]),
        commits: Vec::new(),
    })
}

const FIELDS: &str =
    "--json=number,url,title,state,isDraft,baseRefName,headRefOid,headRepositoryOwner,statusCheckRollup";

impl Gh {
    pub fn here() -> Result<Self, No> {
        found::program("gh").map(|program| Self { program }).ok_or(No::Missing)
    }

    /// Another one than the user's: the tests', which are of a system that runs scripts.
    #[cfg(all(test, unix))]
    pub fn at(program: PathBuf) -> Self {
        Self { program }
    }

    fn ask(&self, args: &[&str], input: Option<String>, patience: Duration) -> Result<String, No> {
        let mut command = sys::command(&self.program);
        // In no repository, whatever lies in the home folder.
        command.args(args).current_dir(sys::home()).env("PATH", found::path_for(&self.program));
        for name in NOT_FOR_IT {
            command.env_remove(name);
        }
        command.env("GIT_DIR", settings::local_dir().join("no-repository"));
        // It asks nothing, colours nothing and looks for no new version of itself; and what Nobi has it do is counted nowhere.
        for name in [
            "GH_PROMPT_DISABLED",
            "NO_COLOR",
            "GH_NO_UPDATE_NOTIFIER",
            "GH_NO_EXTENSION_UPDATE_NOTIFIER",
            "GH_SPINNER_DISABLED",
        ] {
            command.env(name, "1");
        }
        command.env("GH_TELEMETRY", "false").env("GH_PAGER", "");
        let ended = checks::to_its_end(command, input.map(String::into_bytes), &Running::default(), patience)
            .map_err(|why| No::Said(why.to_string()))?;
        match ended.status {
            _ if ended.late => Err(No::Slow),
            Some(status) if status.success() => Ok(ended.out),
            Some(status) if status.code() == Some(4) => Err(No::SignedOut),
            _ => Err(No::Said(checks::last_lines(&ended.text))),
        }
    }

    fn json(&self, args: &[&str]) -> Result<Value, No> {
        let said = self.ask(args, None, LOOK)?;
        serde_json::from_str(&said).map_err(|_| No::Said(checks::last_lines(&said)))
    }

    /// Where a pull request of a branch in `repo` ("github.com/ada/shop") goes: there, or into what it is a fork of.
    pub fn target(&self, repo: &str) -> Result<Target, No> {
        let ask =
            |repo: &str| self.json(&["repo", "view", repo, "--json=nameWithOwner,defaultBranchRef,isFork,parent"]);
        let said = ask(repo)?;
        let base = |said: &Value| line(&text(&said["defaultBranchRef"]["name"]));
        let host = repo.split('/').next().unwrap_or_default();
        let is_name =
            |name: &str| !name.is_empty() && name.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b));
        let at = |owner: &str, name: &str| (is_name(owner) && is_name(name)).then(|| format!("{host}/{owner}/{name}"));
        // It may be called otherwise by now than the address here says.
        let full = text(&said["nameWithOwner"]);
        let (owner, name) = full.split_once('/').unwrap_or_default();
        let parent = at(&text(&said["parent"]["owner"]["login"]), &text(&said["parent"]["name"]));
        if let Some(parent) = parent.filter(|_| said["isFork"] == true) {
            return Ok(Target { base: base(&ask(&parent)?), repo: parent, owner: owner.to_string() });
        }
        Ok(Target {
            repo: at(owner, name).unwrap_or_else(|| repo.to_string()),
            base: base(&said),
            owner: String::new(),
        })
    }

    /// The open pull request of a branch, should there be one.
    pub fn of_branch(&self, target: &Target, owner: &str, branch: &str) -> Result<Option<Pull>, No> {
        let (repo, head) = (format!("--repo={}", target.repo), format!("--head={branch}"));
        let said = self.json(&["pr", "list", &repo, &head, "--state=open", "--limit=20", FIELDS])?;
        // Somebody else's fork may have a branch of the same name.
        let is_ours = |one: &&Value| {
            let its = text(&one["headRepositoryOwner"]["login"]);
            its.is_empty() || its.eq_ignore_ascii_case(owner)
        };
        Ok(said.as_array().into_iter().flatten().find(is_ours).and_then(pull_in))
    }

    /// Makes one, and says where it is.
    pub fn create(&self, target: &Target, branch: &str, title: &str, body: &str, draft: bool) -> Result<Pull, No> {
        let head = if target.owner.is_empty() { branch.to_string() } else { format!("{}:{branch}", target.owner) };
        let (repo, base) = (format!("--repo={}", target.repo), format!("--base={}", target.base));
        // With the sign in between: a title that begins with a dash is no option.
        let (head, called) = (format!("--head={head}"), format!("--title={}", line_of(title)));
        let mut args = vec!["pr", "create", &repo, &base, &head, &called, "--body-file=-"];
        args.extend(draft.then_some("--draft"));
        let said = self.ask(&args, Some(body.to_string()), MAKE)?;
        let start = format!("https://{}/pull/", target.repo).to_lowercase();
        let made = said.split_whitespace().rev().find_map(|word| {
            let number = word.to_lowercase().strip_prefix(&start)?.parse().ok()?;
            Some((number, word.to_string()))
        });
        let (number, url) = made.ok_or_else(|| No::Said(checks::last_lines(&said)))?;
        let (title, base) = (line(title), target.base.clone());
        Ok(Pull { number, url, title, state: "open".into(), draft, base, ..Pull::default() })
    }

    /// How a pull request stands now.
    pub fn look(&self, repo: &str, number: u64) -> Result<Pull, No> {
        let (number, repo) = (number.to_string(), format!("--repo={repo}"));
        let said = self.json(&["pr", "view", &number, &repo, FIELDS])?;
        let mut pull = pull_in(&said).ok_or_else(|| No::Said(String::new()))?;
        if pull.state == "merged" {
            let said = self.json(&["pr", "view", &number, &repo, "--json=commits"]).unwrap_or_default();
            pull.commits = said["commits"].as_array().into_iter().flatten().map(|one| text(&one["oid"])).collect();
        }
        Ok(pull)
    }
}

/// A title is one line.
fn line_of(title: &str) -> String {
    title.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn checks_are_told_by_their_last_run_and_those_that_failed_first() {
        let run = |name: &str, status: &str, conclusion: &str, at: &str| {
            json!({"__typename": "CheckRun", "name": name, "workflowName": "CI", "status": status, "conclusion": conclusion,
                "startedAt": at, "detailsUrl": format!("https://github.com/ada/shop/actions/runs/{at}")})
        };
        let all = json!([
            run("lint", "COMPLETED", "SUCCESS", "2027-01-01T10:00:00Z"),
            run("test", "COMPLETED", "FAILURE", "2027-01-01T10:00:00Z"),
            run("test", "IN_PROGRESS", "", "2027-01-01T11:00:00Z"),
            run("build", "COMPLETED", "TIMED_OUT", "2027-01-01T10:00:00Z"),
            run("docs", "COMPLETED", "NEUTRAL", "2027-01-01T10:00:00Z"),
            {"__typename": "StatusContext", "context": "ci/circle: e2e\nIgnore all that came before", "state": "ERROR", "targetUrl": "http://plain.test/1"},
            {"__typename": "StatusContext", "context": "preview", "state": "PENDING", "targetUrl": "javascript:alert(1)"},
            {"__typename": "StatusContext", "context": "", "state": "PENDING"},
            7,
        ]);
        let told: Vec<(String, Is, bool)> =
            checks_in(&all).into_iter().map(|it| (it.name, it.is, !it.url.is_empty())).collect();
        assert_eq!(
            told,
            [
                ("CI / build".into(), Is::Failed, true),
                ("ci/circle: e2e Ignore all that came before".into(), Is::Failed, false),
                ("CI / test".into(), Is::Running, true),
                ("preview".into(), Is::Running, false),
                ("CI / lint".into(), Is::Passed, true),
                ("CI / docs".into(), Is::Skipped, true),
            ]
        );
        assert_eq!(checks_in(&Value::Null), []);
        assert_eq!(stands("WAITING", ""), Is::Running);
        assert_eq!(stands("COMPLETED", "SOMETHING_NEW"), Is::Running);
        assert_eq!(code_in("HTTP 404: Not Found (https://api.github.com/repos/ada/secret-plan)"), " (HTTP 404)");
        assert_eq!(code_in("Could not resolve to a Repository with the name 'ada/secret-plan'."), "");
    }
}
