//! The bounds of a task, as the user set them when they started it from the island: folders it is to keep to, files
//! it is to leave alone, whether it asks before it goes to the network or runs a command, and how long it may take.
//!
//! They only ever add a question. What the engine, a rule or a project's own setting makes of a call stands
//! (`rules::judge`); one that crosses a bound is asked about as well, whoever would have let it through. They are no
//! wall: a script can write anywhere, and nobody sees it coming. So what the turn really changed is held to them
//! afterwards, too, by the files themselves (`bounds_crossed`, for the card of its result).

use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::audit::now_ms;
use crate::i18n::{pick, say};
use crate::risk::{self, Assessment, Kind};
use crate::settings;

const FILE: &str = "bounds.json";
/// So many tasks at once, and each for so long: somebody comes back to a session after a weekend.
const MOST: usize = 40;
const DAYS: u64 = 14;
/// So many folders and files each way, of so many characters.
const NAMES: usize = 20;
const LONG: usize = 300;
/// Longest a task may be given, in minutes.
const LONGEST: u32 = 24 * 60;
/// What a command does on the network, by the engine's own findings.
const NETWORK: [&str; 11] = [
    "network",
    "download_exec",
    "exfil",
    "exfil_known",
    "secret_exfil",
    "package_install",
    "git_push",
    "force_push",
    "publish",
    "tunnel",
    "reverse_shell",
];

/// What the user said when they started it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Bounds {
    /// It keeps to these folders and files; empty: anywhere in the project.
    only: Vec<String>,
    /// It leaves these alone.
    keep: Vec<String>,
    /// It asks before it goes to the network.
    network: bool,
    /// It asks before a command that isn't one of the project's checks.
    commands: bool,
    /// So many minutes; 0: as long as it takes.
    minutes: u32,
}

impl Bounds {
    fn cleaned(mut self) -> Self {
        for names in [&mut self.only, &mut self.keep] {
            for name in names.iter_mut() {
                *name = name.trim().trim_matches('"').replace('\\', "/");
                name.truncate(name.char_indices().nth(LONG).map_or(name.len(), |(at, _)| at));
            }
            names.retain(|name| !name.trim_matches(['/', '.', '*']).is_empty());
            names.truncate(NAMES);
        }
        self.minutes = self.minutes.min(LONGEST);
        self
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Task {
    at: u64,
    /// Where it was started: in its work tree, or where its agent makes one.
    folder: String,
    /// The first session heard from there since, and the folder that one began in.
    session: Option<String>,
    #[serde(default)]
    root: String,
    bounds: Bounds,
}

#[derive(Default)]
struct Book {
    tasks: Vec<Task>,
    /// Sessions heard from: whoever was there before a task began isn't the one it was given to.
    heard: VecDeque<String>,
}

static BOOK: LazyLock<Mutex<Book>> = LazyLock::new(|| {
    let bytes = crate::sys::read_at_most(&file(), 1 << 20).unwrap_or_default();
    let tasks = if cfg!(test) { Vec::new() } else { serde_json::from_slice(&bytes).unwrap_or_default() };
    Mutex::new(Book { tasks, heard: VecDeque::new() })
});

fn file() -> PathBuf {
    settings::local_dir().join(FILE)
}

fn book() -> MutexGuard<'static, Book> {
    BOOK.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Book {
    fn keep(&mut self) {
        let since = now_ms().saturating_sub(DAYS * 24 * 3_600_000);
        self.tasks.retain(|task| task.at >= since);
        let from = self.tasks.len().saturating_sub(MOST);
        self.tasks.drain(..from);
        if cfg!(test) {
            return;
        }
        if let Err(why) = serde_json::to_vec(&self.tasks)
            .map_err(|e| e.to_string())
            .and_then(|text| settings::replace_private(&file(), &text).map_err(|e| e.to_string()))
        {
            crate::log::line(format!("bounds: not kept: {why}"));
        }
    }

    fn heard(&mut self, session: &str, cwd: &str, home: &str) -> bool {
        if session.is_empty() || self.heard.iter().any(|it| it == session) {
            return false;
        }
        self.heard.push_back(session.into());
        if self.heard.len() > 400 {
            self.heard.pop_front();
        }
        if self.tasks.iter().any(|task| task.session.as_deref() == Some(session)) {
            return false;
        }
        // The one that began last, where two were started in one folder.
        let its = self.tasks.iter_mut().rev().find(|task| task.session.is_none() && inside(cwd, &task.folder, home));
        let Some(task) = its else { return false };
        (task.session, task.root) = (Some(session.into()), cwd.into());
        true
    }
}

fn inside(path: &str, folder: &str, home: &str) -> bool {
    let real = |path: &str| risk::norm(&risk::placed(path, home).unwrap_or_else(|| path.into()));
    let (path, folder) = (real(path), real(folder));
    !folder.is_empty() && (path == folder || path.starts_with(&format!("{folder}/")))
}

/// A task begins in `folder`, with bounds.
pub fn begins(folder: &str, bounds: Bounds) {
    let bounds = bounds.cleaned();
    if bounds == Bounds::default() {
        return;
    }
    let mut book = book();
    book.tasks.push(Task { at: now_ms(), folder: folder.into(), session: None, root: String::new(), bounds });
    book.keep();
}

/// It came to nothing.
pub fn never_began(folder: &str) {
    let mut book = book();
    if let Some(at) = book.tasks.iter().rposition(|task| task.session.is_none() && task.folder == folder) {
        book.tasks.remove(at);
        book.keep();
    }
}

/// A session was heard from: the first new one in a task's folder is the task's.
pub fn heard(session: &str, cwd: &str) {
    let mut book = book();
    if book.heard(session, cwd, &risk::user_folders().0) {
        book.keep();
    }
}

/// Whether `name`, one the user gave, is about the file of this path. "src/login" and "/x/y": that folder or file;
/// "payments" and "*.env": whatever is called so, wherever it lies.
fn is_about(name: &str, path: &str, root: &str, home: &str) -> bool {
    let name = name.trim_end_matches('/');
    let fold = |part: &str| part.to_lowercase();
    let parts: Vec<String> = risk::norm(path).split('/').map(fold).collect();
    if !name.trim_start_matches("./").contains('/') {
        let name = fold(name.trim_start_matches("./"));
        // Of the project's own folders and files, not of what the project lies in.
        let above = risk::norm(root).split('/').count();
        let own = if inside(path, root, home) { &parts[above.min(parts.len())..] } else { &parts[..] };
        return own.iter().any(|part| wild(&name, part));
    }
    let whole = risk::norm(&risk::resolve(root, &rules_home(name, home)));
    let whole: Vec<&str> = whole.split('/').collect();
    whole.len() <= parts.len() && whole.iter().zip(&parts).all(|(name, part)| wild(name, part))
}

fn rules_home(name: &str, home: &str) -> String {
    name.strip_prefix("~/").map_or_else(|| name.into(), |rest| format!("{home}/{rest}"))
}

/// `*` stands for any part of a name.
fn wild(name: &str, part: &str) -> bool {
    let Some((first, rest)) = name.split_once('*') else { return name == part };
    let Some(mut left) = part.strip_prefix(first) else { return false };
    let mut rest: Vec<&str> = rest.split('*').collect();
    let last = rest.pop().unwrap_or_default();
    for middle in rest {
        let Some(at) = left.find(middle) else { return false };
        left = &left[at + middle.len()..];
    }
    left.ends_with(last)
}

/// Which bound a file crosses, in the user's own words for it.
fn crossed_by(bounds: &Bounds, path: &str, root: &str, home: &str) -> Option<String> {
    if let Some(name) = bounds.keep.iter().find(|name| is_about(name, path, root, home)) {
        return Some(say!("This task leaves {name} alone.", "Bu görevde {name} dokunulmaz.", name = name));
    }
    let free = bounds.only.is_empty() || bounds.only.iter().any(|name| is_about(name, path, root, home));
    (!free).then(|| {
        let name = path.replace('\\', "/");
        let name = name.rsplit('/').next().unwrap_or_default().to_string();
        say!("{name} lies outside this task's folders.", "{name} bu görevin klasörlerinin dışında.", name = name)
    })
}

/// The files a call would write or delete, by where they lead.
fn writes(tool: &str, input: &Value, a: &Assessment, cwd: &str) -> Vec<String> {
    let mut all = Vec::new();
    if a.kind == Kind::Write {
        all.push(a.resolved_path().to_string());
    } else if tool.eq_ignore_ascii_case("apply_patch") {
        all.extend(a.arg_paths.iter().filter_map(|path| path.names.first().cloned()));
    }
    if risk::may_delete(tool, input) {
        let gone = risk::deletes_of(tool, input, cwd).map(|its| its.paths).unwrap_or_default();
        all.extend(gone.iter().map(|path| path.to_string_lossy().into_owned()));
    }
    all.retain(|path| !path.is_empty());
    all
}

/// Whether a command names one of the files that are to be left alone: `cat x > .env`, `sed -i … ci.yml`.
fn names_kept<'b>(bounds: &'b Bounds, command: &str, root: &str, cwd: &str, home: &str) -> Option<&'b String> {
    let words =
        command.split(|c: char| c.is_whitespace() || "\"'`;|&()<>=,".contains(c)).filter(|word| !word.is_empty());
    words.take(400).find_map(|word| {
        let path = risk::resolve(cwd, &rules_home(word, home));
        bounds.keep.iter().find(|name| is_about(name, &path, root, home))
    })
}

/// What a call of `session` crosses, as a sentence for the card. None for whoever has no bounds.
pub fn crossed(session: &str, tool: &str, input: &Value, a: &Assessment, cwd: &str) -> Option<String> {
    let task = {
        let book = book();
        book.tasks.iter().rev().find(|task| task.session.as_deref() == Some(session)).cloned()?
    };
    let home = risk::user_folders().0;
    let Task { bounds, root, .. } = &task;
    if let Some(why) = writes(tool, input, a, cwd).iter().find_map(|path| crossed_by(bounds, path, root, &home)) {
        return Some(why);
    }
    if a.kind == Kind::Command {
        if let Some(name) = names_kept(bounds, &a.target, root, cwd, &home) {
            return Some(say!("This task leaves {name} alone.", "Bu görevde {name} dokunulmaz.", name = name));
        }
    }
    let online = a.kind == Kind::Web || a.findings.iter().any(|it| NETWORK.contains(&it.category));
    if bounds.network && online {
        return Some(pick("This task asks before it goes to the network.", "Bu görev ağa çıkmadan önce sorar.").into());
    }
    if bounds.commands && a.kind == Kind::Command && !crate::checks::is_own(Path::new(cwd), &a.target) {
        return Some(
            pick("This task asks before it runs a command.", "Bu görev komut çalıştırmadan önce sorar.").into(),
        );
    }
    None
}

/// What the card of a session has to say about its task.
#[derive(Debug, Serialize)]
pub struct Shown {
    at: u64,
    #[serde(flatten)]
    bounds: Bounds,
}

/// The bounds a session's task was given; null where it has none.
#[tauri::command(async)]
pub fn bounds_of(session: String) -> Option<Shown> {
    let book = book();
    let task = book.tasks.iter().rev().find(|task| task.session.as_deref() == Some(&*session))?;
    Some(Shown { at: task.at, bounds: task.bounds.clone() })
}

/// Which of the files a turn really changed lie outside its task's bounds.
#[tauri::command(async)]
pub fn bounds_crossed(session: String, files: Vec<String>) -> Vec<String> {
    let task = {
        let book = book();
        book.tasks.iter().rev().find(|task| task.session.as_deref() == Some(&*session)).cloned()
    };
    let Some(Task { bounds, root, .. }) = task else { return Vec::new() };
    let home = risk::user_folders().0;
    files.into_iter().filter(|file| crossed_by(&bounds, &risk::resolve(&root, file), &root, &home).is_some()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rules::{evaluate, Outcome, Request, SessionGrants};
    use crate::settings::{Settings, UserRule};
    use serde_json::json;

    const ROOT: &str = "/w/shop";

    fn bounds(only: &[&str], keep: &[&str]) -> Bounds {
        let own = |names: &[&str]| names.iter().map(ToString::to_string).collect();
        Bounds { only: own(only), keep: own(keep), ..Bounds::default() }
    }

    /// A task of its own for every test: the book is one for all.
    fn begun(session: &str, folder: &str, its: Bounds) {
        begins(folder, its);
        heard(session, folder);
    }

    fn judged(settings: &Settings, session: &str, tool: &str, input: &Value, cwd: &str) -> crate::rules::Evaluation {
        evaluate(&Request { tool, input, cwd, session, truncated: false }, settings, &SessionGrants::default())
    }

    #[test]
    fn a_name_is_a_folder_of_the_project_or_whatever_is_called_so() {
        let about = |name: &str, path: &str| is_about(name, &format!("{ROOT}/{path}"), ROOT, "/home/u");
        for (name, path, is) in [
            ("src/login", "src/login/form.ts", true),
            ("src/login/", "src/login/form.ts", true),
            ("./src/login", "src/login", true),
            ("src/login", "src/login2/form.ts", false),
            ("src/login", "lib/src/login/form.ts", false),
            ("payments", "src/payments/card.ts", true),
            ("payments", "src/payments.ts", false),
            ("*.env", "config/prod.env", true),
            (".env*", ".env.local", true),
            (".env*", "src/env.ts", false),
            ("src/*/index.ts", "src/a/index.ts", true),
            ("src/*/index.ts", "src/a/b/index.ts", false),
            (".github", ".github/workflows/ci.yml", true),
            // The folder the project lies in is no part of it.
            ("shop", "src/a.ts", false),
            ("w", "src/a.ts", false),
        ] {
            assert_eq!(about(name, path), is, "{name} {path}");
        }
    }

    #[test]
    fn what_crosses_a_bound_is_asked_about_whoever_would_let_it_through() {
        let folder = "/w/bounds-asked";
        begun("bounds-asked", folder, bounds(&["src/login"], &[".env*", ".github"]));
        // A project the user trusts, where a low edit goes through by itself.
        let trusted = Settings {
            projects: vec![crate::settings::ProjectPolicy {
                path: folder.into(),
                mode: "trusted".into(),
                note: String::new(),
            }],
            ..Settings::default()
        };
        let edit =
            |file: &str| json!({ "file_path": format!("{folder}/{file}"), "old_string": "a", "new_string": "b" });
        let of = |file: &str| judged(&trusted, "bounds-asked", "Edit", &edit(file), folder);
        assert_eq!(of("src/login/form.ts").outcome, Outcome::Allow);
        for file in ["src/pay/card.ts", "README.md", ".github/workflows/ci.yml", "src/login/.env.local"] {
            let it = of(file);
            assert_eq!(
                (it.outcome, it.always_ask, it.by_pattern, it.grantable),
                (Outcome::Ask, true, true, false),
                "{file}"
            );
            assert!(it.note.is_some(), "{file}");
        }
        // Somebody else in the same folder has no bounds, and neither has a session from before.
        assert_eq!(judged(&trusted, "bounds-else", "Edit", &edit("README.md"), folder).outcome, Outcome::Allow);
        // A command that names what is to be left alone.
        let run =
            |command: &str| judged(&trusted, "bounds-asked", "Bash", &json!({ "command": command }), folder).always_ask;
        assert!(
            run("sed -i s/a/b/ .github/workflows/ci.yml") && run("echo A=1 >> .env") && run("cp x ./.env.production")
        );
        assert!(!run("npm test") && !run("ls src"));
    }

    #[test]
    fn a_bound_never_takes_a_no_away() {
        let folder = "/w/bounds-no";
        begun("bounds-no", folder, Bounds { network: true, commands: true, ..bounds(&["src"], &[]) });
        let no = UserRule {
            action: "deny".into(),
            pattern: "curl".into(),
            tool: "Bash".into(),
            ..serde_json::from_value(json!({ "id": "r", "enabled": true })).unwrap()
        };
        let settings = Settings { rules: vec![no], ..Settings::default() };
        let run = |command: &str| judged(&settings, "bounds-no", "Bash", &json!({ "command": command }), folder);
        assert_eq!(run("curl https://example.com").outcome, Outcome::Deny);
        let wipes = run("rm -rf ~/");
        assert_eq!(
            (wipes.outcome, wipes.assessment.level),
            (Outcome::Ask, crate::risk::Level::Critical),
            "the level is the engine's"
        );
    }

    #[test]
    fn the_network_and_commands_are_asked_about_where_the_task_says_so() {
        let folder = "/w/bounds-net";
        begun("bounds-net", folder, Bounds { network: true, ..Bounds::default() });
        let asks = |session: &str, tool: &str, input: Value| {
            judged(&Settings::default(), session, tool, &input, folder).always_ask
        };
        assert!(asks("bounds-net", "WebFetch", json!({ "url": "https://example.com" })));
        assert!(asks("bounds-net", "Bash", json!({ "command": "npm install left-pad" })));
        assert!(!asks("bounds-net", "Bash", json!({ "command": "npm test" })));
        begun("bounds-cmd", "/w/bounds-cmd", Bounds { commands: true, ..Bounds::default() });
        assert!(asks("bounds-cmd", "Bash", json!({ "command": "npm test" })));
        assert!(!asks("bounds-cmd", "Read", json!({ "file_path": "/w/bounds-cmd/a.ts" })));
    }

    #[test]
    fn a_task_is_the_first_new_session_s_in_its_folder() {
        let folder = "/w/bounds-whose";
        heard("bounds-old", folder);
        begins(folder, bounds(&[], &["ci.yml"]));
        heard("bounds-old", folder);
        assert!(bounds_of("bounds-old".into()).is_none(), "it was there before");
        heard("bounds-elsewhere", "/w/bounds-whose2");
        heard("bounds-new", &format!("{folder}/.claude/worktrees/x"));
        heard("bounds-third", folder);
        assert!(bounds_of("bounds-elsewhere".into()).is_none() && bounds_of("bounds-third".into()).is_none());
        assert_eq!(bounds_of("bounds-new".into()).unwrap().bounds.keep, ["ci.yml"]);
        // What was really changed is held to them, by its names in the work tree.
        let files = ["a.ts", "ci.yml", "deep/ci.yml"].map(String::from).to_vec();
        assert_eq!(bounds_crossed("bounds-new".into(), files), ["ci.yml", "deep/ci.yml"]);
    }

    #[test]
    fn nothing_said_is_no_bound() {
        begins("/w/bounds-none", bounds(&[" ", "/", "**", "."], &[]));
        heard("bounds-none", "/w/bounds-none");
        assert!(bounds_of("bounds-none".into()).is_none());
    }
}
