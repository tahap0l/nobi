//! The checks of a project: commands its user chose, run on their word in the folder a turn has left (`snap.rs`).
//!
//! Nothing in a repository says what runs. A script in `package.json` is offered by its name; it runs once the user has
//! picked it, and as long as its program stays the one it was. No shell is in between: a check is one program and what it
//! is told, and a line that asks for more than that is refused. It runs with the user's own rights, like anything they
//! start themselves, and what it runs may be what an agent wrote a minute ago: so it never starts by itself, a person has
//! to press the button as they do to allow a request (`inputguard.rs`), and it doesn't start at all for a session that has
//! read orders meant for its agent (`trap.rs`). Where nothing can vouch for a hand on the mouse (Linux), a check whose own
//! command the turn has rewritten is for the terminal.
//!
//! What came of it holds for the content it ran on, the command and what it found there of this computer: `Ran` says all
//! three, and the page compares them with what is there now.

use std::collections::{BTreeMap, HashMap};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::audit::now_ms;
use crate::far::Here;
use crate::noted::print_of;
use crate::worktree::Tree;
use crate::{found, inputguard, settings, snap};

#[path = "../../hook/src/counted.rs"]
mod counted;

const FILE: &str = "checks.json";
/// Checks of one project, and projects with any.
const MOST: usize = 6;
const MOST_PROJECTS: usize = 200;
/// Longest line, in characters.
const LONGEST: usize = 400;
/// A check that takes longer is ended.
const PATIENCE: Duration = Duration::from_secs(20 * 60);
/// So much of the end of its output is read, in bytes, and so many of its last lines are shown.
const END: usize = 256 * 1024;
const LINES: usize = 40;
const WIDE: usize = 300;

/// A check as it is written down.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Check {
    id: String,
    /// As the user wrote it.
    line: String,
    /// Where its program was then.
    at: PathBuf,
}

/// A check as the page shows it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Shown {
    pub id: String,
    pub line: String,
    /// What it would find on this computer now: another print, another result.
    pub env: String,
    /// Its program is another one now, or gone: it has to be picked again.
    pub moved: bool,
}

/// A project's checks, and what could be one.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize)]
pub struct Checks {
    pub checks: Vec<Shown>,
    pub offers: Vec<String>,
}

/// What came of a check.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize)]
pub struct Ran {
    pub check: String,
    pub line: String,
    /// "passed", "failed", "empty" (it ran no test at all), "stopped", "late", "moved", "not": it couldn't be started.
    pub outcome: &'static str,
    /// Passed, failed, left out; None where it says no numbers.
    pub counts: Option<(u32, u32, u32)>,
    /// What it exited with, when it did.
    pub code: Option<i32>,
    pub ms: u64,
    /// Stands for the folder's content when it began. None: nobody knows.
    pub tree: Option<String>,
    pub env: String,
    /// It has changed that content itself.
    pub wrote: bool,
    /// The end of what it said, with secrets masked.
    pub said: String,
}

type Book = BTreeMap<String, Vec<Check>>;

static BOOK: Mutex<()> = Mutex::new(());

fn held<T>(lock: &Mutex<T>) -> MutexGuard<'_, T> {
    lock.lock().unwrap_or_else(PoisonError::into_inner)
}

fn read_book(file: &Path) -> Book {
    let text = crate::sys::read_at_most(file, 1 << 20).unwrap_or_default();
    serde_json::from_slice(&text).unwrap_or_default()
}

fn write_book(file: &Path, book: &Book) -> Result<(), String> {
    let text = serde_json::to_vec_pretty(book).map_err(|e| e.to_string())?;
    settings::replace_private(file, &text).map_err(|e| e.to_string())
}

/// The work tree `cwd` is in, and the project it belongs to: all its work trees have the same checks.
fn project(cwd: &Path) -> Option<(PathBuf, String)> {
    let tree = Tree::around(cwd)?;
    let home = tree.main().unwrap_or_else(|| tree.root.clone());
    let home = std::fs::canonicalize(&home).unwrap_or(home);
    Some((tree.root, home.to_string_lossy().trim_start_matches(r"\\?\").to_string()))
}

// ── A line and its program ────────────────────────────────────────────────────

/// The words of a line. None when it asks for a shell: a pipe, a second command, a variable.
fn words(line: &str) -> Option<Vec<String>> {
    let mut out: Vec<String> = Vec::new();
    let mut word: Option<String> = None;
    let mut chars = line.chars();
    while let Some(c) = chars.next() {
        match c {
            '\'' | '"' => {
                let into = word.get_or_insert_default();
                loop {
                    match chars.next()? {
                        end if end == c => break,
                        '$' | '`' if c == '"' => return None,
                        '\\' if c == '"' && !cfg!(windows) => into.push(chars.next()?),
                        other => into.push(other),
                    }
                }
            }
            '\\' if !cfg!(windows) => word.get_or_insert_default().push(chars.next()?),
            '|' | '&' | ';' | '<' | '>' | '(' | ')' | '`' | '$' | '\n' | '\r' | '\0' => return None,
            '%' | '^' | '!' if cfg!(windows) => return None,
            c if c.is_whitespace() => out.extend(word.take()),
            c => word.get_or_insert_default().push(c),
        }
    }
    out.extend(word);
    // `CI=1 npm test` sets a variable for a shell.
    let first = out.first()?;
    (!first.is_empty() && !first.starts_with('-') && !first.contains('=')).then_some(out)
}

/// Where the program of that name is: on this computer, or, named by its path, in the project's folder.
fn program(name: &str, root: &Path) -> Option<PathBuf> {
    if !name.contains(['/', '\\']) {
        return found::program(name);
    }
    let path = root.join(name);
    let ends: &[&str] = if cfg!(windows) { &["", ".exe", ".cmd", ".bat"] } else { &[""] };
    ends.iter().map(|end| PathBuf::from(format!("{}{end}", path.display()))).find(|path| path.is_file())
}

/// The program where its name says it is: for one in the folder, the name alone, for each work tree has its own.
fn at(name: &str, root: &Path) -> Option<PathBuf> {
    let path = program(name, root)?;
    Some(path.strip_prefix(root).map(Path::to_path_buf).unwrap_or(path))
}

/// What a check finds on this computer besides the folder's content: its program, the settings git doesn't have, and the
/// packages that are there. Not the environment's variables, and nothing of what is in those files goes any further.
fn env_of(at: &Path, root: &Path) -> String {
    let stamp = |path: &Path| {
        let meta = std::fs::metadata(path).ok()?;
        let at = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis();
        Some(format!("{}\0{}\0{at}", path.display(), meta.len()))
    };
    let mut parts = vec![std::env::consts::OS.to_string(), std::env::consts::ARCH.to_string()];
    parts.extend(stamp(&root.join(at)));
    let mut own: Vec<PathBuf> = std::fs::read_dir(root)
        .into_iter()
        .flatten()
        .flatten()
        .take(2_000)
        .filter(|entry| entry.file_name().to_string_lossy().starts_with(".env"))
        .map(|entry| entry.path())
        .collect();
    own.sort();
    let packages = [
        "node_modules/.package-lock.json",
        "node_modules/.modules.yaml",
        "node_modules/.yarn-state.yml",
        ".venv/pyvenv.cfg",
        "vendor/composer/installed.json",
    ];
    own.extend(packages.iter().map(|path| root.join(path)));
    parts.extend(own.iter().filter_map(|path| stamp(path)));
    print_of(&parts.join("\n"))
}

// ── The book of them ──────────────────────────────────────────────────────────

fn shown(check: &Check, root: &Path) -> Shown {
    let now = words(&check.line).and_then(|words| at(&words[0], root));
    let moved = now.as_ref() != Some(&check.at);
    Shown { id: check.id.clone(), line: check.line.clone(), env: env_of(&check.at, root), moved }
}

fn checks_in(file: &Path, cwd: &Path) -> Checks {
    let Some((root, home)) = project(cwd) else { return Checks::default() };
    let all = held(&BOOK);
    let book = read_book(file);
    drop(all);
    let checks: Vec<Shown> =
        book.get(&home).into_iter().flatten().take(MOST).map(|check| shown(check, &root)).collect();
    let offers = offers(&root).into_iter().filter(|line| checks.iter().all(|check| check.line != *line)).collect();
    Checks { checks, offers }
}

/// Whether `command` is one of the checks the user has picked for the project `cwd` is in, as they wrote it, and nothing
/// it takes its orders from was written since that moment.
pub fn is_own(cwd: &Path, command: &str, since: u64) -> bool {
    let command = command.trim();
    if !checks_in(&file(), cwd).checks.iter().any(|check| check.line == command && !check.moved) {
        return false;
    }
    let Some((root, _)) = project(cwd) else { return false };
    let said = words(command).unwrap_or_default();
    let mut names = ORDERS.iter().copied().chain(["package.json"]).chain(said.iter().map(String::as_str));
    let is_new = |path: PathBuf| {
        let at = std::fs::metadata(path).ok().filter(std::fs::Metadata::is_file).and_then(|meta| meta.modified().ok());
        let at = at.and_then(|at| at.duration_since(std::time::UNIX_EPOCH).ok());
        at.is_some_and(|at| u64::try_from(at.as_millis()).unwrap_or(u64::MAX) >= since)
    };
    !names.any(|name| is_new(root.join(name)) || is_new(cwd.join(name)))
}

/// Picks a check. The error is a word the page has a sentence for.
fn add(file: &Path, cwd: &Path, line: &str) -> Result<Checks, String> {
    let line = line.trim();
    if line.is_empty() || line.chars().count() > LONGEST {
        return Err("line".into());
    }
    let (root, home) = project(cwd).ok_or("project")?;
    let words = words(line).ok_or("shell")?;
    let at = at(&words[0], &root).ok_or("program")?;
    {
        let _book = held(&BOOK);
        let mut book = read_book(file);
        if !book.contains_key(&home) && book.len() >= MOST_PROJECTS {
            return Err("many".into());
        }
        let checks = book.entry(home).or_default();
        // The same line again: its program is another one now, and the user says yes to that one.
        checks.retain(|check| check.line != line);
        if checks.len() >= MOST {
            return Err("many".into());
        }
        let id = print_of(&format!("{line}\n{}", now_ms()));
        checks.push(Check { id, line: line.to_string(), at });
        write_book(file, &book)?;
    }
    Ok(checks_in(file, cwd))
}

fn remove(file: &Path, cwd: &Path, id: &str) -> Checks {
    if let Some((_, home)) = project(cwd) {
        let _book = held(&BOOK);
        let mut book = read_book(file);
        if let Some(checks) = book.get_mut(&home) {
            checks.retain(|check| check.id != id);
            if checks.is_empty() {
                book.remove(&home);
            }
            if let Err(why) = write_book(file, &book) {
                crate::log::line(format!("checks: not written down: {why}"));
            }
        }
    }
    checks_in(file, cwd)
}

/// What could be a check of the project, by what lies in its folder. Only names of Nobi's own are in it, and names of
/// scripts that are plain words: a repository doesn't get to write a command here.
fn offers(root: &Path) -> Vec<String> {
    let there = |name: &str| root.join(name).is_file();
    let mut out: Vec<String> = Vec::new();
    if let Some(text) = crate::sys::read_at_most(&root.join("package.json"), 1 << 20) {
        let manager = match () {
            () if there("pnpm-lock.yaml") => "pnpm",
            () if there("yarn.lock") => "yarn",
            () if there("bun.lock") || there("bun.lockb") => "bun",
            () => "npm",
        };
        let package: serde_json::Value = serde_json::from_slice(&text).unwrap_or_default();
        let has = |name: &str| package["scripts"][name].is_string();
        if has("test") && manager != "bun" {
            out.push(format!("{manager} test"));
        }
        let scripts = ["test", "test:unit", "check", "typecheck", "lint", "build"];
        let skip = |name: &str| name == "test" && manager != "bun";
        out.extend(
            scripts.into_iter().filter(|name| has(name) && !skip(name)).map(|name| format!("{manager} run {name}")),
        );
    }
    if there("Cargo.toml") {
        out.push("cargo test".into());
    }
    if there("go.mod") {
        out.push("go test ./...".into());
    }
    if ["pyproject.toml", "pytest.ini", "setup.py", "tox.ini", "conftest.py"].iter().any(|name| there(name)) {
        out.push(if there("uv.lock") { "uv run pytest" } else { "pytest" }.into());
    }
    if there("deno.json") || there("deno.jsonc") {
        out.push("deno test".into());
    }
    if there("gradlew") {
        out.push("./gradlew test".into());
    }
    if there("pom.xml") {
        out.push("mvn test".into());
    }
    if there("Gemfile") && root.join("spec").is_dir() {
        out.push("bundle exec rspec".into());
    }
    if there("Package.swift") {
        out.push("swift test".into());
    }
    let ends = |end: &str| {
        let all = std::fs::read_dir(root).into_iter().flatten().flatten().take(2_000);
        all.into_iter().any(|entry| entry.file_name().to_string_lossy().ends_with(end))
    };
    if ends(".sln") || ends(".slnx") || ends(".csproj") {
        out.push("dotnet test".into());
    }
    let is_here = |line: &String| words(line).and_then(|words| program(&words[0], root)).is_some();
    out.into_iter().filter(is_here).take(MOST).collect()
}

// ── It runs ───────────────────────────────────────────────────────────────────

/// A program that runs for the user and that they can end: a check, or a step of `finish.rs`.
#[derive(Default)]
pub struct Running {
    child: Mutex<Option<Child>>,
    stopped: AtomicBool,
}

/// The checks that run, by the session each runs for.
static RUNNING: LazyLock<Mutex<HashMap<String, Arc<Running>>>> = LazyLock::new(Mutex::default);

impl Running {
    pub fn stop(&self) {
        self.stopped.store(true, Ordering::SeqCst);
        if let Some(child) = held(&self.child).as_mut() {
            end(child);
        }
    }

    pub fn is_stopped(&self) -> bool {
        self.stopped.load(Ordering::SeqCst)
    }
}

/// How a program came to its end.
pub struct Ended {
    /// None: nobody knows, or it wouldn't end.
    pub status: Option<std::process::ExitStatus>,
    /// Its time was over.
    pub late: bool,
    /// What it said, on either way, and what of that it was asked for.
    pub text: String,
    pub out: String,
    pub ms: u64,
}

/// Ends it and what it has started. What doesn't go when it is told to is ended a moment later: the child is still held
/// here, and nobody else can have its number.
fn end(child: &mut Child) {
    crate::mind::end(child);
    #[cfg(unix)]
    {
        std::thread::sleep(Duration::from_millis(300));
        // SAFETY: a signal to the process group this child was started in, and leads.
        unsafe {
            libc::kill(-(child.id() as i32), libc::SIGKILL);
        }
    }
}

/// What such a program needn't know of whoever started Nobi: an agent that runs in it would take itself for a part of that one.
const NOT_FOR_IT: [&str; 5] =
    ["CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_CHILD_SESSION", "CLAUDE_CODE_SESSION_ID", "NOBI_HOOK_SOCKET"];

/// Runs `line` in `root` to its end.
fn run(line: &str, at: &Path, root: &Path, running: &Running, patience: Duration) -> Ran {
    let mut ran = Ran { line: line.to_string(), outcome: "not", ..Ran::default() };
    let Some(words) = words(line) else { return ran };
    let program = root.join(at);
    let mut command = crate::sys::command(&program);
    command.args(&words[1..]).current_dir(root).env("PATH", found::path_for(&program));
    // No watching, no questions, no colours: what a runner does where nobody sits before it.
    command.env("CI", "1").env("NO_COLOR", "1").env("FORCE_COLOR", "0").env("TERM", "dumb");
    let ended = match to_its_end(command, None, running, patience) {
        Ok(ended) => ended,
        Err(why) => {
            ran.said = why.to_string();
            return ran;
        }
    };
    ran.ms = ended.ms;
    let counts = counted::read(&ended.text);
    ran.counts = counts.map(|n| (n.passed, n.failed, n.skipped));
    ran.said = last_lines(&ended.text);
    ran.code = ended.status.and_then(|status| status.code());
    ran.outcome = match ended.status {
        _ if ended.late => "late",
        _ if running.is_stopped() => "stopped",
        // One that ran nothing has shown nothing, whatever it says of itself.
        Some(status) if status.success() && counts.is_some_and(|n| n.passed + n.failed == 0) => "empty",
        Some(status) if status.success() && counts.is_none_or(|n| n.failed == 0) => "passed",
        Some(_) => "failed",
        None => "not",
    };
    ran
}

/// Runs a program to its end, with `input` for it to read. Nobody sits before it: what asks something in a terminal gets
/// no answer, and doesn't wait for one.
pub fn to_its_end(
    mut command: std::process::Command,
    input: Option<Vec<u8>>,
    running: &Running,
    patience: Duration,
) -> std::io::Result<Ended> {
    for name in NOT_FOR_IT {
        command.env_remove(name);
    }
    let began = Instant::now();
    // The first of its group, in a session of its own, where there is no terminal: with it ends whatever it has started
    // (`end`).
    // SAFETY: setsid may be called between fork and exec, and touches no memory.
    #[cfg(unix)]
    unsafe {
        std::os::unix::process::CommandExt::pre_exec(&mut command, || {
            libc::setsid();
            Ok(())
        });
    }
    command.stdin(if input.is_some() { Stdio::piped() } else { Stdio::null() });
    command.stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = crate::quiet_spawn(&mut command).spawn()?;
    if let Some((mut to, input)) = child.stdin.take().zip(input) {
        std::thread::spawn(move || to.write_all(&input));
    }
    let (said, out) = (Arc::new(Mutex::new(Vec::new())), Arc::new(Mutex::new(Vec::new())));
    let readers =
        [reader(child.stdout.take(), vec![said.clone(), out.clone()]), reader(child.stderr.take(), vec![said.clone()])];
    *held(&running.child) = Some(child);
    if running.is_stopped() {
        running.stop();
    }
    let mut late = false;
    let status = loop {
        let status = held(&running.child).as_mut().map(Child::try_wait);
        match status {
            Some(Ok(None)) if began.elapsed() < patience => std::thread::sleep(Duration::from_millis(50)),
            Some(Ok(None)) => {
                late = true;
                held(&running.child).as_mut().map(end);
                break held(&running.child).as_mut().and_then(|child| child.wait().ok());
            }
            Some(Ok(status)) => break status,
            Some(Err(_)) | None => break None,
        }
    };
    let ms = u64::try_from(began.elapsed().as_millis()).unwrap_or(u64::MAX);
    // Something it started may still hold the pipe: what has come by now has to do.
    let until = Instant::now() + Duration::from_secs(2);
    while readers.iter().any(|reader| !reader.is_finished()) && Instant::now() < until {
        std::thread::sleep(Duration::from_millis(20));
    }
    *held(&running.child) = None;
    let text = |of: &Mutex<Vec<u8>>| String::from_utf8_lossy(&held(of)).into_owned();
    Ok(Ended { status, late, text: text(&said), out: text(&out), ms })
}

/// Reads on to the end, and keeps the end.
fn reader(pipe: Option<impl Read + Send + 'static>, into: Vec<Arc<Mutex<Vec<u8>>>>) -> std::thread::JoinHandle<()> {
    std::thread::spawn(move || {
        let Some(mut pipe) = pipe else { return };
        let mut some = [0; 16 * 1024];
        while let Ok(n @ 1..) = pipe.read(&mut some) {
            for into in &into {
                let mut into = held(into);
                into.extend_from_slice(&some[..n]);
                if into.len() > 2 * END {
                    let from = into.len() - END;
                    into.drain(..from);
                }
            }
        }
    })
}

/// The end of what it said: without what colours it, no line wider than one can read, and no secret in it.
pub fn last_lines(text: &str) -> String {
    let plain: String = {
        let mut out = String::with_capacity(text.len());
        let mut chars = text.chars();
        while let Some(c) = chars.next() {
            match c {
                '\u{1b}' if chars.next() == Some('[') => drop(chars.by_ref().find(char::is_ascii_alphabetic)),
                '\u{1b}' | '\r' => {}
                c if c.is_control() && c != '\n' && c != '\t' => {}
                c => out.push(c),
            }
        }
        out
    };
    let lines: Vec<&str> = plain.lines().map(str::trim_end).collect();
    let end = lines.iter().rposition(|line| !line.is_empty()).map_or(0, |last| last + 1);
    let shown = lines[end.saturating_sub(LINES)..end].iter().skip_while(|line| line.is_empty());
    let shown = shown.map(|line| line.chars().take(WIDE).collect::<String>());
    crate::redact::redact(&shown.collect::<Vec<_>>().join("\n"))
}

// ── For the island ────────────────────────────────────────────────────────────

fn file() -> PathBuf {
    settings::local_dir().join(FILE)
}

/// Whatever still runs ends with Nobi.
pub fn stop_all() {
    held(&RUNNING).values().for_each(|running| running.stop());
}

/// Not on one of the few threads that answer the agents.
async fn aside<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Option<T> {
    tauri::async_runtime::spawn_blocking(work).await.ok()
}

/// The checks of the project a folder is in, and what could be one.
#[tauri::command]
pub async fn checks_of(cwd: Here) -> Checks {
    aside(move || checks_in(&file(), Path::new(&cwd))).await.unwrap_or_default()
}

/// The user picks one. Rejects with a word for why not: "line", "shell", "program", "project", "many".
#[tauri::command]
pub async fn check_add(cwd: Here, line: String) -> Result<Checks, String> {
    aside(move || add(&file(), Path::new(&cwd), &line)).await.unwrap_or_else(|| Err("line".into()))
}

#[tauri::command]
pub async fn check_remove(cwd: Here, id: String) -> Checks {
    aside(move || remove(&file(), Path::new(&cwd), &id)).await.unwrap_or_default()
}

/// Since when a check's button is on the island; None while there is none.
static SHOWN: Mutex<Option<Instant>> = Mutex::new(None);

/// A check could be run now: from here on a press may stand behind it.
#[tauri::command]
pub async fn checks_wait(on: bool) {
    let mut shown = held(&SHOWN);
    if on != shown.is_some() {
        *shown = on.then(Instant::now);
        inputguard::arm(inputguard::For::Checks, on);
    }
}

/// Files a runner takes its orders from: what a command does is written there, not in the command.
const ORDERS: [&str; 30] = [
    ".npmrc",
    ".yarnrc",
    ".yarnrc.yml",
    ".pnpmfile.cjs",
    "pnpm-workspace.yaml",
    "Cargo.toml",
    "Makefile",
    "makefile",
    "GNUmakefile",
    "justfile",
    "Justfile",
    "Taskfile.yml",
    "Rakefile",
    "build.rs",
    "config.toml",
    "conftest.py",
    "pytest.ini",
    "tox.ini",
    "setup.py",
    "noxfile.py",
    "pyproject.toml",
    "build.gradle",
    "build.gradle.kts",
    "settings.gradle",
    "settings.gradle.kts",
    "gradle-wrapper.properties",
    "pom.xml",
    "deno.json",
    "deno.jsonc",
    "Package.swift",
];

/// Whether a runner of some kind takes its orders from files of this name.
pub fn gives_orders(name: &str) -> bool {
    ORDERS.contains(&name) || name.contains(".config.") || name.starts_with(".mocharc")
}

/// Whether the turn has changed what `line` itself does: its program, a script it is told to run, or the file its runner
/// takes its orders from. Of a `package.json` only the scripts count.
fn rewritten(line: &str, changed: &[String], scripts: &dyn Fn(&str) -> bool) -> bool {
    let words = words(line).unwrap_or_default();
    let named = |file: &String| words.iter().any(|word| word.trim_start_matches("./").replace('\\', "/") == *file);
    changed.iter().any(|file| {
        let name = file.rsplit('/').next().unwrap_or_default();
        named(file) || gives_orders(name) || name == "package.json" && scripts(file)
    })
}

/// Runs checks of the project's, one after the other, where the session's last turn has worked, and tells what came of
/// them once they are over. None of them where there is no such turn, or when some run already. Rejects with a word for
/// why they don't start: "orders", "terminal_only", and what the click guard says of the press.
#[tauri::command]
pub async fn check_run(
    app: AppHandle,
    session: Here,
    ids: Vec<String>,
    anchor: Option<crate::pipe::Anchor>,
) -> Result<Vec<Ran>, String> {
    if crate::trap::wary(&session) {
        return Err("orders".into());
    }
    let since = *held(&SHOWN);
    let Some(since) = since else { return Err("no_click".into()) };
    crate::pipe::press_backs(&app, "a check", since, anchor)?;
    let running = Arc::new(Running::default());
    {
        let mut all = held(&RUNNING);
        if all.contains_key(&*session) {
            return Ok(Vec::new());
        }
        all.insert(session.to_string(), running.clone());
    }
    let name = session.clone();
    let ran = aside(move || {
        let Some((root, _)) = snap::now_of(&session) else { return Ok(Vec::new()) };
        let Some((_, home)) = project(&root) else { return Ok(Vec::new()) };
        let mut checks = read_book(&file()).remove(&home).unwrap_or_default();
        checks.retain(|check| ids.contains(&check.id));
        if !inputguard::vouches_for_holds() {
            let (changed, scripts) = snap::changed_by(&session);
            let is_other = |file: &str| scripts.iter().any(|one| one == file);
            if checks.iter().any(|check| rewritten(&check.line, &changed, &is_other)) {
                return Err("terminal_only".to_string());
            }
        }
        let mut all = Vec::new();
        for check in checks {
            if running.is_stopped() {
                break;
            }
            // Each on what is there as it begins: the one before may have written something.
            let tree = snap::now_of(&session).and_then(|(_, print)| print);
            let mut ran = if shown(&check, &root).moved {
                Ran { line: check.line.clone(), outcome: "moved", ..Ran::default() }
            } else {
                let env = env_of(&check.at, &root);
                Ran { env, ..run(&check.line, &check.at, &root, &running, PATIENCE) }
            };
            ran.wrote = tree.is_some() && snap::now_of(&session).is_some_and(|(_, now)| now != tree);
            (ran.check, ran.tree) = (check.id, tree);
            crate::log::line(format!("a check: {} after {} ms", ran.outcome, ran.ms));
            all.push(ran);
        }
        Ok(all)
    })
    .await;
    held(&RUNNING).remove(&*name);
    ran.unwrap_or_else(|| Ok(Vec::new()))
}

/// Ends the check that runs for a session.
#[tauri::command]
pub async fn check_stop(session: Here) {
    let running = held(&RUNNING).get(&*session).cloned();
    if let Some(running) = running {
        let _ = aside(move || running.stop()).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::worktree::testing::Repo;

    fn split(line: &str) -> Option<Vec<String>> {
        words(line)
    }

    #[test]
    fn a_line_is_one_program_and_what_it_is_told() {
        assert_eq!(split("npm test").unwrap(), ["npm", "test"]);
        assert_eq!(split("  go   test ./...  ").unwrap(), ["go", "test", "./..."]);
        assert_eq!(split(r#"pytest -k "adds up" 'it''s'"#).unwrap(), ["pytest", "-k", "adds up", "its"]);
        assert_eq!(split(r#"node -e """#).unwrap(), ["node", "-e", ""]);
        #[cfg(unix)]
        assert_eq!(split(r"cat a\ b").unwrap(), ["cat", "a b"]);
        #[cfg(windows)]
        assert_eq!(split(r"tools\test.cmd a").unwrap(), [r"tools\test.cmd", "a"]);
        for shell in [
            "npm test | tee log",
            "npm test && rm -rf /",
            "npm test; ls",
            "npm test > out",
            "echo $HOME",
            "echo `id`",
            "(npm test)",
            "npm test\nrm x",
            "npm test &",
            "CI=1 npm test",
            r#"echo "$HOME""#,
            "echo \"never ends",
            "",
            "   ",
            "--help",
        ] {
            assert_eq!(split(shell), None, "{shell}");
        }
    }

    #[test]
    fn what_rewrites_a_check_s_own_command_is_known() {
        let of = |line: &str, file: &str, scripts: bool| rewritten(line, &[file.to_string()], &|_| scripts);
        for (line, file, scripts) in [
            ("npm test", "package.json", true),
            ("make test", "Makefile", false),
            ("./tools/test.sh -q", "tools/test.sh", false),
            ("node scripts/check.mjs", "scripts/check.mjs", false),
            ("pytest", "tests/conftest.py", false),
            ("cargo test", "crates/a/build.rs", false),
            ("npx vitest", "web/vitest.config.ts", false),
        ] {
            assert!(of(line, file, scripts), "{line}: {file}");
        }
        for (line, file) in [
            ("npm test", "package.json"),
            ("npm test", "src/app.ts"),
            ("cargo test", "src/lib.rs"),
            ("pytest", "tests/test_a.py"),
        ] {
            assert!(!of(line, file, false), "{line}: {file}");
        }
    }

    #[test]
    fn a_project_is_offered_what_its_folder_has_and_nothing_it_wrote_itself() {
        let Some(repo) = Repo::new("checks-offers") else { return };
        repo.write("Cargo.toml", "[package]", 0);
        repo.write("gradlew", "#!/bin/sh\n", 0);
        repo.write("package.json", r#"{"scripts":{"test":"x","build":"x","evil; rm -rf ~":"x","lint":7}}"#, 0);
        let offers = offers(&repo.0);
        assert!(offers.contains(&"./gradlew test".to_string()), "{offers:?}");
        if found::program("npm").is_some() {
            assert_eq!(offers[..2], ["npm test", "npm run build"]);
        }
        assert!(offers.iter().all(|line| !line.contains("evil") && !line.contains("lint")), "{offers:?}");
        repo.write("package.json", "not json", 0);
        assert!(!super::offers(&repo.0).iter().any(|line| line.starts_with("npm")));
    }

    #[test]
    fn a_check_is_kept_for_its_project_and_for_the_program_it_was() {
        let Some(repo) = Repo::new("checks-book") else { return };
        repo.write("tool.sh", "#!/bin/sh\nexit 0\n", 0);
        repo.commit();
        repo.git(&["worktree", "add", "-q", "-b", "side", "../checks-book-side"]).unwrap();
        let side = Repo(repo.0.parent().unwrap().join("checks-book-side"));
        let book = repo.at(".git/checks.json");
        for (line, why) in [
            ("git log | cat", "shell"),
            ("no-such-program-anywhere", "program"),
            ("", "line"),
            ("./gone.sh", "program"),
        ] {
            assert_eq!(add(&book, &repo.0, line).unwrap_err(), why, "{line}");
        }
        let nowhere = std::env::temp_dir();
        if Tree::around(&nowhere).is_none() {
            assert_eq!(add(&book, &nowhere, "git log").unwrap_err(), "project");
        }
        let checks = add(&book, &repo.0, "git status").unwrap();
        assert_eq!(
            (checks.checks.len(), checks.checks[0].line.as_str(), checks.checks[0].moved),
            (1, "git status", false)
        );
        assert_eq!(add(&book, &repo.0, "git status").unwrap().checks.len(), 1, "once is enough");
        assert_eq!(checks_in(&book, &side.0).checks.len(), 1, "a work tree of it has the same");
        add(&book, &repo.0, "./tool.sh").unwrap();
        assert!(!checks_in(&book, &side.0).checks[1].moved, "one of the project's own is in each work tree");
        std::fs::remove_file(side.at("tool.sh")).unwrap();
        assert!(checks_in(&book, &side.0).checks[1].moved);
        // The program it was isn't the one found by its name any more.
        let mut other = read_book(&book);
        other.values_mut().next().unwrap()[0].at = PathBuf::from("/elsewhere/git");
        write_book(&book, &other).unwrap();
        assert!(checks_in(&book, &repo.0).checks[0].moved);
        assert!(!add(&book, &repo.0, "git status").unwrap().checks[1].moved, "picked anew");
        let id = checks_in(&book, &repo.0).checks[0].id.clone();
        assert_eq!(remove(&book, &repo.0, &id).checks.len(), 1);
        for n in 0..MOST - 1 {
            add(&book, &repo.0, &format!("git log -{n}")).unwrap();
        }
        assert_eq!(add(&book, &repo.0, "git log -99").unwrap_err(), "many");
        std::fs::write(&book, "broken").unwrap();
        assert_eq!(checks_in(&book, &repo.0).checks, []);
    }

    #[test]
    fn another_program_setting_or_package_is_another_print() {
        let Some(repo) = Repo::new("checks-env") else { return };
        repo.write("tool.sh", "a", 100);
        let of = || env_of(Path::new("tool.sh"), &repo.0);
        let first = of();
        assert_eq!(of(), first);
        repo.write("src.ts", "a", 0);
        assert_eq!(of(), first, "the folder's content is the tree's matter");
        repo.write(".env.local", "KEY=1", 50);
        let second = of();
        assert_ne!(second, first);
        repo.write("node_modules/.package-lock.json", "{}", 50);
        assert_ne!(of(), second);
        repo.write("tool.sh", "b", 10);
        assert_ne!(of(), second);
    }

    #[cfg(unix)]
    mod runs {
        use super::*;

        fn script(repo: &Repo, name: &str, text: &str) -> PathBuf {
            repo.write(name, &format!("#!/bin/sh\n{text}\n"), 0);
            let path = repo.at(name);
            std::fs::set_permissions(&path, std::os::unix::fs::PermissionsExt::from_mode(0o755)).unwrap();
            crate::sys::wait_until_it_can_run(&path);
            PathBuf::from(name)
        }

        fn outcome(repo: &Repo, name: &str, text: &str) -> Ran {
            let at = script(repo, name, text);
            run(&format!("./{name} 'a b' $"), &at, &repo.0, &Running::default(), PATIENCE);
            run(&format!("./{name} 'a b'"), &at, &repo.0, &Running::default(), PATIENCE)
        }

        #[test]
        fn what_came_of_a_check_is_told_as_it_is() {
            let Some(repo) = Repo::new("checks-run") else { return };
            let ran = outcome(&repo, "good", r#"echo "$1 $CI"; pwd; echo '14 passed, 2 skipped in 0.10s'"#);
            assert_eq!((ran.outcome, ran.counts, ran.code), ("passed", Some((14, 0, 2)), Some(0)));
            assert_eq!(ran.said, format!("a b 1\n{}\n14 passed, 2 skipped in 0.10s", repo.0.display()));
            let bad = outcome(&repo, "bad", "echo '3 failed, 10 passed in 0.10s'; exit 1");
            assert_eq!((bad.outcome, bad.counts, bad.code), ("failed", Some((10, 3, 0)), Some(1)));
            // Its exit code says all is well, its own numbers don't.
            assert_eq!(outcome(&repo, "lies", "echo '3 failed, 10 passed in 0.10s'").outcome, "failed");
            assert_eq!(outcome(&repo, "none", "echo 'no tests ran in 0.01s'").outcome, "empty");
            let quiet = outcome(&repo, "quiet", "true");
            assert_eq!((quiet.outcome, quiet.counts, quiet.said.as_str()), ("passed", None, ""));
            assert_eq!(outcome(&repo, "quiet-bad", "echo oops >&2; exit 3").said, "oops");
            let secret = outcome(
                &repo,
                "secret",
                "printf '\\033[31mkey: ghp_%s\\033[0m\\n' 0123456789abcdefghijABCDEFGHIJ012345",
            );
            assert!(
                !secret.said.contains("0123456789abcdefghij") && !secret.said.contains('\u{1b}'),
                "{}",
                secret.said
            );
            let gone = run("./nothing", Path::new("nothing"), &repo.0, &Running::default(), PATIENCE);
            assert_eq!(gone.outcome, "not");
        }

        #[test]
        fn a_check_ends_with_all_it_started_when_it_is_stopped_or_takes_too_long() {
            let Some(repo) = Repo::new("checks-stop") else { return };
            let at = script(&repo, "long", "sh -c \"trap '' TERM; while :; do sleep 1; done\" & echo $! > pid; wait");
            let ended = |repo: &Repo| {
                let pid: i32 = repo.text("pid").unwrap().trim().parse().unwrap();
                (0..100).any(|_| {
                    std::thread::sleep(Duration::from_millis(20));
                    // A child whose parent is gone is taken by init, which may not be there in a container: a zombie has ended.
                    let state = std::fs::read_to_string(format!("/proc/{pid}/stat")).unwrap_or_default();
                    // SAFETY: signal 0 only asks whether the process is there.
                    unsafe { libc::kill(pid, 0) != 0 || state.contains(") Z ") }
                })
            };
            let late = run("./long", &at, &repo.0, &Running::default(), Duration::from_millis(300));
            assert_eq!(late.outcome, "late");
            assert!(ended(&repo));
            let running = Arc::new(Running::default());
            let stops = running.clone();
            let stopper = std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(300));
                stops.stop();
            });
            let began = Instant::now();
            assert_eq!(run("./long", &at, &repo.0, &running, PATIENCE).outcome, "stopped");
            assert!(began.elapsed() < Duration::from_secs(10));
            stopper.join().unwrap();
            assert!(ended(&repo));
        }

        #[test]
        fn a_long_output_keeps_its_end() {
            let Some(repo) = Repo::new("checks-long") else { return };
            let ran = outcome(
                &repo,
                "loud",
                "yes 'a line of noise that says nothing' | head -c 3000000; echo; echo '7 passed in 1.0s'",
            );
            assert_eq!((ran.outcome, ran.counts), ("passed", Some((7, 0, 0))));
            assert_eq!(ran.said.lines().count(), LINES);
            assert!(ran.said.ends_with("7 passed in 1.0s"));
        }
    }
}
