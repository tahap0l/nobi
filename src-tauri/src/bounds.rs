//! The bounds of a task, as the user set them when they started it from the island: folders it is to keep to, files
//! it is to leave alone, whether it asks before it goes to the network or runs a command, and how long it may take.
//!
//! They only ever add a question. What the engine, a rule or a project's own setting makes of a call stands
//! (`rules::judge`); one that crosses a bound is asked about as well, whoever would have let it through. They are no
//! wall: a script can write anywhere, and nobody sees it coming. So what the turn really changed is held to them
//! afterwards, too, by the files themselves (`bounds_crossed`, for the card of its result).
//!
//! One bound nobody sets: a session that was started from the phone, or told something from there (`phone/work.rs`), is
//! asked about whatever is HIGH or CRITICAL at the computer, in any mode, until its user speaks to it here again. So no
//! word from the phone is ever a yes to such a thing (`is_from_phone`).

use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};

use regex::Regex;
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
/// So many sessions the phone has spoken to. They never cost a task its bounds.
const MOST_PHONED: usize = 200;
/// A task whose agent isn't heard from for so long isn't waited for any more: its question whether to trust the folder may
/// have been answered with no.
const WAITS: u64 = 30 * 60_000;
/// One that the phone has started is waited for all day: nobody is there to answer that question.
const WAITS_ALL_DAY: u64 = 24 * 3_600_000;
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
    /// The first session heard from there since, the folder that one began in, and the process of its agent.
    session: Option<String>,
    #[serde(default)]
    root: String,
    #[serde(default)]
    agent: Option<u32>,
    bounds: Bounds,
    /// It was started from the phone, or its session has heard from there last.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    phone: bool,
    /// Started there, and its first prompt, which is the phone's too, hasn't come yet.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    first: bool,
    /// What the phone has told it: as a prompt of the session's it comes back. In memory only.
    #[serde(skip)]
    said: VecDeque<String>,
}

impl Task {
    /// Nobody has set it any bounds, and nothing is known of it but where it is.
    fn is_bare(&self) -> bool {
        self.bounds == Bounds::default() && !self.phone
    }

    fn waits(&self) -> u64 {
        if self.phone {
            WAITS_ALL_DAY
        } else {
            WAITS
        }
    }
}

#[derive(Default)]
struct Book {
    tasks: Vec<Task>,
    /// Sessions heard from: whoever was there before a task began isn't the one it was given to.
    heard: VecDeque<String>,
    /// When this run of Nobi began.
    since: u64,
}

static BOOK: LazyLock<Mutex<Book>> = LazyLock::new(|| {
    let bytes = crate::sys::read_at_most(&file(), 1 << 20).unwrap_or_default();
    let tasks = if cfg!(test) { Vec::new() } else { serde_json::from_slice(&bytes).unwrap_or_default() };
    Mutex::new(Book { tasks, heard: VecDeque::new(), since: now_ms() })
});

fn file() -> PathBuf {
    settings::local_dir().join(FILE)
}

fn book() -> MutexGuard<'static, Book> {
    BOOK.lock().unwrap_or_else(PoisonError::into_inner)
}

/// An event of a session, as far as it says whose task it is.
pub struct Heard<'a> {
    pub session: &'a str,
    pub cwd: &'a str,
    /// It begins with this one.
    pub starts: bool,
    /// The process of its agent, where it is known.
    pub agent: Option<u32>,
}

impl Book {
    fn keep(&mut self) {
        let since = now_ms().saturating_sub(DAYS * 24 * 3_600_000);
        let waits = now_ms().saturating_sub(WAITS);
        self.tasks.retain(|task| task.at >= if task.is_bare() { waits } else { since });
        let phoned = |task: &Task| task.phone && task.bounds == Bounds::default();
        for (of_these, most) in [(true, MOST_PHONED), (false, MOST)] {
            let count = self.tasks.iter().filter(|task| phoned(task) == of_these).count();
            // The first ones go.
            let mut extra = count.saturating_sub(most);
            self.tasks.retain(|task| {
                let goes = extra > 0 && phoned(task) == of_these;
                extra -= usize::from(goes);
                !goes
            });
        }
        if cfg!(test) {
            return;
        }
        let text = serde_json::to_vec(&self.tasks).map_err(|e| e.to_string());
        if let Err(why) = text.and_then(|text| settings::replace_private(&file(), &text).map_err(|e| e.to_string())) {
            crate::log::line(format!("bounds: not kept: {why}"));
        }
    }

    /// True when a task has found its session.
    fn heard(&mut self, it: &Heard, home: &str, now: u64) -> bool {
        if it.session.is_empty() || self.heard.iter().any(|known| known == it.session) {
            return false;
        }
        self.heard.push_back(it.session.into());
        if self.heard.len() > 400 {
            self.heard.pop_front();
        }
        if let Some(task) = self.tasks.iter_mut().find(|task| task.session.as_deref() == Some(it.session)) {
            // It went on while Nobi didn't.
            task.agent = it.agent.or(task.agent);
            return false;
        }
        // The same program with a conversation begun anew (`/clear`): the task is still the one it was given.
        let same = |task: &&Task| {
            it.agent.is_some() && task.agent == it.agent && task.session.is_some() && inside(it.cwd, &task.folder, home)
        };
        if let Some(at) = self.tasks.iter().rposition(|task| same(&task)) {
            let was = self.tasks[at].session.replace(it.session.into());
            // An agent can say of itself that it began anew: what the phone has told the other one stays told.
            if let (Some(was), true) = (was, self.tasks[at].phone) {
                let mark = Task { session: Some(was), bounds: Bounds::default(), ..self.tasks[at].clone() };
                self.tasks.insert(at, mark);
            }
            return true;
        }
        // Nobody's yet, and not long ago. Of a run of Nobi's before this one only by the first word of a session: any
        // other may have been there all along.
        let may = |task: &Task| {
            task.session.is_none()
                && now.saturating_sub(task.at) < task.waits()
                && (it.starts || task.at >= self.since)
                && inside(it.cwd, &task.folder, home)
        };
        // The nearest folder, and of two in the same one the first that was started.
        let its = (0..self.tasks.len()).filter(|n| may(&self.tasks[*n]));
        let near = |n: &usize| (self.tasks[*n].folder.len(), std::cmp::Reverse(*n));
        let Some(n) = its.max_by_key(near) else { return false };
        if self.tasks[n].is_bare() {
            self.tasks.remove(n);
            return true;
        }
        let task = &mut self.tasks[n];
        (task.session, task.root, task.agent) = (Some(it.session.into()), it.cwd.into(), it.agent);
        true
    }
}

fn inside(path: &str, folder: &str, home: &str) -> bool {
    let real = |path: &str| risk::norm(&risk::placed(path, home).unwrap_or_else(|| path.into()));
    let (path, folder) = (real(path), real(folder));
    !folder.is_empty() && (path == folder || path.starts_with(&format!("{folder}/")))
}

/// A task begins in `folder`, set going here or from the `phone`. One without bounds is written down as well, until its
/// session is heard from: that one is not to be taken for another's. Says when that was.
pub fn begins(folder: &str, bounds: Bounds, phone: bool) -> u64 {
    let bounds = bounds.cleaned();
    let mut book = book();
    // Two in one moment are two all the same.
    let now = now_ms();
    let at = book.tasks.iter().map(|task| task.at + 1).filter(|at| *at > now).max().unwrap_or(now);
    let (root, said) = (String::new(), VecDeque::new());
    let task = Task { at, folder: folder.into(), session: None, root, agent: None, bounds, phone, first: phone, said };
    book.tasks.push(task);
    book.keep();
    at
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
pub fn heard(it: &Heard) {
    let mut book = book();
    if book.heard(it, &risk::user_folders().0, now_ms()) {
        book.keep();
    }
}

// ── From the phone ───────────────────────────────────────────────────────────

impl Book {
    fn of(&self, session: &str) -> Option<&Task> {
        self.tasks.iter().rev().find(|task| task.session.as_deref() == Some(session))
    }

    fn phoned(&mut self, session: &str, cwd: &str, text: &str, now: u64) {
        let known = self.tasks.iter().rposition(|task| task.session.as_deref() == Some(session));
        let at = known.unwrap_or_else(|| {
            self.tasks.push(Task {
                at: now,
                folder: cwd.into(),
                session: Some(session.into()),
                root: cwd.into(),
                agent: None,
                bounds: Bounds::default(),
                phone: true,
                first: false,
                said: VecDeque::new(),
            });
            self.tasks.len() - 1
        });
        let task = &mut self.tasks[at];
        task.phone = true;
        if !text.trim().is_empty() {
            task.said.push_back(heart_of(text));
            let extra = task.said.len().saturating_sub(SAID);
            task.said.drain(..extra);
        }
    }

    /// A prompt of the session's: the phone's own words, which come back so, or its user's, if they are `here`. True when
    /// that is news.
    fn prompted(&mut self, session: &str, prompt: &str, here: bool) -> bool {
        let Some(task) = self.tasks.iter_mut().rev().find(|task| task.session.as_deref() == Some(session)) else {
            return false;
        };
        if !task.phone {
            return false;
        }
        if std::mem::take(&mut task.first) {
            return true;
        }
        let prompt = on_one_line(prompt);
        if let Some(at) = task.said.iter().position(|said| prompt.contains(said.as_str())) {
            task.said.remove(at);
            return false;
        }
        here && self.spoken_to(session)
    }

    /// True when that is news.
    fn spoken_to(&mut self, session: &str) -> bool {
        let Some(at) = self.tasks.iter().rposition(|task| task.session.as_deref() == Some(session) && task.phone)
        else {
            return false;
        };
        (self.tasks[at].phone, self.tasks[at].first) = (false, false);
        self.tasks[at].said.clear();
        if self.tasks[at].is_bare() {
            self.tasks.remove(at);
        }
        true
    }
}

/// So many of the phone's messages to one session may still come back as its prompts.
const SAID: usize = 8;
/// As much of one as tells it from any other: of a long prompt an event brings the beginning alone.
const HEART: usize = 200;

fn on_one_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn heart_of(text: &str) -> String {
    on_one_line(text).chars().take(HEART).collect()
}

/// The phone says `text` to this session, or answers what it asks: from now on whatever it does that is HIGH or CRITICAL
/// is asked about here.
pub fn from_phone(session: &str, cwd: &str, text: &str) {
    let mut book = book();
    book.phoned(session, cwd, text, now_ms());
    book.keep();
}

/// This prompt came in: what the phone has just told the session, or what its user has typed in its own window. An agent
/// can say that of itself, with a hook it runs (`hook/src/main.rs`); hands on the keyboard it hasn't got. So `here` is
/// that somebody has touched something at this computer just now.
pub fn prompted(session: &str, prompt: &str, here: bool) {
    let mut book = book();
    if book.prompted(session, prompt, here) {
        book.keep();
    }
}

/// Its user has spoken to it from the island since.
pub fn at_the_computer(session: &str) {
    let mut book = book();
    if book.spoken_to(session) {
        book.keep();
    }
}

/// Whether the phone was the last to speak to this session, or has started it.
pub fn is_from_phone(session: &str) -> bool {
    book().of(session).is_some_and(|task| task.phone)
}

/// The session of the task that began `at` that moment (`begins`), once it was heard from.
pub fn session_of(at: u64) -> Option<String> {
    book().tasks.iter().find(|task| task.at == at).and_then(|task| task.session.clone())
}

/// What the card says of such a call.
pub fn why_here() -> &'static str {
    pick(
        "This session was last told something from the phone, so this is asked here.",
        "Bu oturuma en son telefondan yazıldı; o yüzden burada soruluyor.",
    )
}

/// What the agent is told where nobody can be asked.
pub fn why_not() -> &'static str {
    pick(
        "The user last spoke to this session from their phone, and a call of this risk is allowed only at the computer, where nobody can be asked about it now. It wasn't run. Don't try it again another way: say what is needed and wait for them.",
        "Kullanıcı bu oturuma en son telefonundan yazdı; bu riskte bir çağrıya yalnızca bilgisayarda izin verilir ve şu an orada sorulacak kimse yok. Çalıştırılmadı. Başka yoldan deneme: ne gerektiğini söyle ve onu bekle.",
    )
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

/// Where a path really leads: what is there of the way is followed, link by link.
fn real(path: &str) -> String {
    let whole = Path::new(path);
    let there = whole.ancestors().find_map(|at| Some((at, std::fs::canonicalize(at).ok()?)));
    let Some((at, real)) = there else { return path.into() };
    let rest = whole.strip_prefix(at).unwrap_or(Path::new(""));
    real.join(rest).to_string_lossy().trim_start_matches(r"\\?\").into()
}

/// Which bound a file crosses, in the user's own words for it: by its name, and by the one it goes by without links.
fn crossed_by(bounds: &Bounds, path: &str, root: &str, home: &str) -> Option<String> {
    let ways = [(path.to_string(), root.to_string()), (real(path), real(root))];
    let is = |name: &String, (path, root): &(String, String)| is_about(name, path, root, home);
    if let Some(name) = bounds.keep.iter().find(|name| ways.iter().any(|way| is(name, way))) {
        return Some(say!("This task leaves {name} alone.", "Bu görevde {name} dokunulmaz.", name = name));
    }
    let free = bounds.only.is_empty() || ways.iter().all(|way| bounds.only.iter().any(|name| is(name, way)));
    (!free).then(|| {
        let name = path.replace('\\', "/");
        let name = name.rsplit('/').next().unwrap_or_default().to_string();
        say!("{name} lies outside this task's folders.", "{name} bu görevin klasörlerinin dışında.", name = name)
    })
}

/// A word in the name of an MCP tool that changes something, and one of a tool that goes to the network.
static CHANGES: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)writ|edit|creat|delet|remov|mov|renam|patch|updat|sav|append|insert|replac|mkdir|copy|upload")
        .expect("a pattern")
});
static FETCHES: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)fetch|search|brows|navigat|http|web|download|url|crawl|scrap").expect("a pattern")
});
/// Commands that speak with another computer, beside what the engine finds by itself.
static NET: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"(?xi)
        \bgit\s+(?:-\S+\s+(?:\S+\s+)?)*(?:pull|fetch|push|clone|ls-remote|remote\s+update|submodule\s+(?:update|add))\b
        |(?:^|[\s;|&(`])(?:ssh|scp|sftp|rsync|ftp|telnet|curl|wget|aria2c|nc|ncat|dig|nslookup|ping|gh|glab|aws|gcloud|az|kubectl|helm|heroku|vercel|netlify|flyctl)\s
        |\b(?:docker|podman)\s+(?:pull|push|login|search)\b
        |\b(?:npm|pnpm|yarn|bun)\s+(?:view|info|audit|outdated|publish|login)\b
        |\burllib\b|\brequests\.(?:get|post|put|patch|delete|head|request)\b|\bhttp\.client\b|\bfetch\s*\(",
    )
    .expect("a pattern")
});

/// The computer an address leads to.
static ADDRESS: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)\b(?:https?|wss?|ftp)://(?:[^\s/@]*@)?(\[[^\]]*\]|[\w.-]*)").expect("a pattern"));

/// Whether a command speaks with another computer, by what it is or by an address in it.
fn goes_out(text: &str) -> bool {
    let elsewhere = |host: &str| {
        let host = host.to_ascii_lowercase();
        !matches!(&*host, "localhost" | "127.0.0.1" | "0.0.0.0" | "[::1]") && !host.ends_with(".localhost")
    };
    NET.is_match(text) || ADDRESS.captures_iter(text).any(|it| elsewhere(&it[1]))
}

/// The files a call would write or delete, by where they lead, and whether it writes to one that nobody can tell.
fn writes(tool: &str, input: &Value, a: &Assessment, cwd: &str, home: &str) -> (Vec<String>, bool) {
    let (mut all, mut unknown) = (Vec::new(), false);
    let handed = || a.arg_paths.iter().filter_map(|path| path.names.first().cloned());
    match a.kind {
        Kind::Write => all.push(a.resolved_path().to_string()),
        Kind::Command => (all, unknown) = risk::written_by(&a.target, tool, cwd, home),
        Kind::Mcp if CHANGES.is_match(tool.rsplit("__").next().unwrap_or(tool)) => all.extend(handed()),
        _ if tool.eq_ignore_ascii_case("apply_patch") => all.extend(handed()),
        _ => {}
    }
    if risk::may_delete(tool, input) {
        let gone = risk::deletes_of(tool, input, cwd).map(|its| its.paths).unwrap_or_default();
        all.extend(gone.iter().map(|path| path.to_string_lossy().into_owned()));
    }
    all.retain(|path| !path.is_empty());
    (all, unknown)
}

/// Whether a command names one of the files that are to be left alone: `python fix.py .env`.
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
    let task = book().of(session).filter(|task| task.bounds != Bounds::default()).cloned()?;
    let home = risk::user_folders().0;
    let Task { bounds, root, .. } = &task;
    let (paths, unknown) = writes(tool, input, a, cwd, &home);
    if let Some(why) = paths.iter().find_map(|path| crossed_by(bounds, path, root, &home)) {
        return Some(why);
    }
    if unknown && !bounds.only.is_empty() {
        let why = pick("Where this writes to can't be told.", "Bunun nereye yazdığı anlaşılamıyor.");
        return Some(why.into());
    }
    if a.kind == Kind::Command {
        if let Some(name) = names_kept(bounds, &a.target, root, cwd, &home) {
            return Some(say!("This task leaves {name} alone.", "Bu görevde {name} dokunulmaz.", name = name));
        }
    }
    let online = match a.kind {
        Kind::Web => true,
        Kind::Command => goes_out(&a.target),
        Kind::Mcp => FETCHES.is_match(tool.rsplit("__").next().unwrap_or(tool)) || goes_out(&a.target),
        _ => false,
    } || a.findings.iter().any(|it| NETWORK.contains(&it.category));
    if bounds.network && online {
        return Some(
            pick(
                "It goes to the network, and this task was to ask first.",
                "Ağa çıkıyor; bu görevde önce sorulacaktı.",
            )
            .into(),
        );
    }
    if bounds.commands && a.kind == Kind::Command && !crate::checks::is_own(Path::new(cwd), &a.target, task.at) {
        return Some(
            pick(
                "It runs a command, and this task was to ask first.",
                "Komut çalıştırıyor; bu görevde önce sorulacaktı.",
            )
            .into(),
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
    let task = book.of(&session).filter(|task| task.bounds != Bounds::default())?;
    Some(Shown { at: task.at, bounds: task.bounds.clone() })
}

/// Which of the files a turn really changed lie outside its task's bounds. Their names begin at `at`, the top of the work
/// tree, which may lie above the folder the session began in.
#[tauri::command(async)]
pub fn bounds_crossed(session: String, at: String, files: Vec<String>) -> Vec<String> {
    let Some(Task { bounds, root, .. }) = book().of(&session).cloned() else { return Vec::new() };
    let home = risk::user_folders().0;
    files.into_iter().filter(|file| crossed_by(&bounds, &risk::resolve(&at, file), &root, &home).is_some()).collect()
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
        begins(folder, its, false);
        hear(session, folder);
    }

    fn hear(session: &str, cwd: &str) {
        heard(&Heard { session, cwd, starts: false, agent: None });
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
        for command in [
            "npm install left-pad",
            "git pull",
            "git -C /x fetch origin",
            "ssh host ls",
            "gh pr list",
            "docker pull redis",
            "python3 -c \"import urllib.request\"",
            "node -e \"fetch('x')\"",
            "xh https://example.com",
        ] {
            assert!(asks("bounds-net", "Bash", json!({ "command": command })), "{command}");
        }
        for command in ["git status", "git log --fetch-notes", "http-server .", "open http://localhost:3000"] {
            assert!(!asks("bounds-net", "Bash", json!({ "command": command })), "{command}");
        }
        assert!(asks("bounds-net", "mcp__web__fetch", json!({ "url": "https://example.com" })));
        assert!(!asks("bounds-net", "mcp__db__list_tables", json!({ "schema": "public" })));
        assert!(!asks("bounds-net", "Bash", json!({ "command": "npm test" })));
        begun("bounds-cmd", "/w/bounds-cmd", Bounds { commands: true, ..Bounds::default() });
        assert!(asks("bounds-cmd", "Bash", json!({ "command": "npm test" })));
        assert!(!asks("bounds-cmd", "Read", json!({ "file_path": "/w/bounds-cmd/a.ts" })));
    }

    #[test]
    fn a_task_is_the_first_new_session_s_in_its_folder() {
        let folder = "/w/bounds-whose";
        hear("bounds-old", folder);
        begins(folder, bounds(&[], &["ci.yml"]), false);
        hear("bounds-old", folder);
        assert!(bounds_of("bounds-old".into()).is_none(), "it was there before");
        hear("bounds-elsewhere", "/w/bounds-whose2");
        hear("bounds-new", &format!("{folder}/.claude/worktrees/x"));
        hear("bounds-third", folder);
        assert!(bounds_of("bounds-elsewhere".into()).is_none() && bounds_of("bounds-third".into()).is_none());
        assert_eq!(bounds_of("bounds-new".into()).unwrap().bounds.keep, ["ci.yml"]);
        // What was really changed is held to them, by its names in the work tree.
        let files = ["a.ts", "ci.yml", "deep/ci.yml"].map(String::from).to_vec();
        assert_eq!(bounds_crossed("bounds-new".into(), folder.into(), files), ["ci.yml", "deep/ci.yml"]);
    }

    fn book_with(tasks: &[(&str, &str, u64)], since: u64) -> Book {
        let task = |(folder, keep, at): &(&str, &str, u64)| Task {
            at: *at,
            folder: (*folder).into(),
            session: None,
            root: String::new(),
            agent: None,
            bounds: if keep.is_empty() { Bounds::default() } else { bounds(&[], &[keep]) },
            phone: false,
            first: false,
            said: VecDeque::new(),
        };
        Book { tasks: tasks.iter().map(task).collect(), heard: VecDeque::new(), since }
    }

    #[test]
    fn each_task_finds_its_own_session() {
        let of = |book: &Book, session: &str| {
            book.tasks
                .iter()
                .find(|task| task.session.as_deref() == Some(session))
                .map(|task| task.bounds.keep.join(","))
        };
        let event = |session: &'static str, cwd: &'static str| Heard { session, cwd, starts: false, agent: None };
        // One in a work tree inside the project, one in the project itself: the nearer folder wins, whoever comes first.
        let mut book = book_with(&[("/p/.nobi/worktrees/a", "in-a", 1_000), ("/p", "in-p", 1_100)], 0);
        assert!(book.heard(&event("a", "/p/.nobi/worktrees/a"), "/home/u", 2_000));
        assert!(book.heard(&event("p", "/p"), "/home/u", 2_000));
        assert_eq!((of(&book, "a").as_deref(), of(&book, "p").as_deref()), (Some("in-a"), Some("in-p")));
        // Of two in one folder the first that was started; and one without bounds is nobody else's.
        let mut book = book_with(&[("/p", "", 1_000), ("/p", "second", 1_100)], 0);
        assert!(book.heard(&event("one", "/p"), "/home/u", 2_000) && book.heard(&event("two", "/p"), "/home/u", 2_000));
        assert_eq!((of(&book, "one"), of(&book, "two").as_deref()), (None, Some("second")));
        // Nobody came: half an hour later it is no newcomer's.
        let mut book = book_with(&[("/p", "x", 1_000)], 0);
        assert!(!book.heard(&event("late", "/p"), "/home/u", 1_001 + WAITS));
        // Nobi was started anew since: only who begins now can be the one.
        let mut book = book_with(&[("/p", "x", 1_000)], 5_000);
        assert!(!book.heard(&event("old", "/p"), "/home/u", 6_000));
        assert!(book.heard(&Heard { starts: true, ..event("new", "/p") }, "/home/u", 6_000));
        // The same program with a new conversation goes on with the task; another one doesn't.
        let mut book = book_with(&[("/p", "x", 1_000)], 0);
        assert!(book.heard(&Heard { agent: Some(7), ..event("first", "/p") }, "/home/u", 2_000));
        assert!(!book.heard(&Heard { agent: Some(8), ..event("other", "/p") }, "/home/u", 3_000));
        assert!(book.heard(&Heard { agent: Some(7), ..event("cleared", "/p") }, "/home/u", 4_000));
        assert_eq!((of(&book, "first"), of(&book, "cleared").as_deref()), (None, Some("x")));
    }

    #[test]
    fn what_a_command_writes_is_held_to_the_folders_too() {
        let folder = "/w/bounds-writes";
        begun("bounds-writes", folder, bounds(&["src/login"], &["config/prod.yml"]));
        let asks = |command: &str| {
            judged(&Settings::default(), "bounds-writes", "Bash", &json!({ "command": command }), folder)
                .bound
                .is_some()
        };
        for command in [
            "echo x > README.md",
            "cp src/login/a.ts src/pay/a.ts",
            "sed -i s/a/b/ docs/x.md",
            "mv src/login/a.ts lib/",
            "cd config && sed -i s/a/b/ prod.yml",
            "echo x > \"$OUT\"",
            "echo x | tee notes.txt",
        ] {
            assert!(asks(command), "{command}");
        }
        for command in [
            "npm test 2>&1",
            "npm test > /dev/null",
            "echo x > src/login/b.ts",
            "cat README.md",
            "npm test > /tmp/out.txt",
            "git diff --stat",
        ] {
            assert!(!asks(command), "{command}");
        }
        let tool = |name: &str, path: &str| {
            judged(&Settings::default(), "bounds-writes", name, &json!({ "path": path, "content": "x" }), folder)
                .bound
                .is_some()
        };
        // A project in the folder for temporary files is one as well.
        begun("bounds-temp", "/tmp/shop", bounds(&["src/login"], &[]));
        let there = |command: &str| {
            let input = json!({ "command": command });
            judged(&Settings::default(), "bounds-temp", "Bash", &input, "/tmp/shop").bound.is_some()
        };
        assert!(there("cp src/login/a.ts src/pay/a.ts") && !there("npm test > /tmp/out.txt"));
        assert!(
            tool("mcp__files__write_file", "/w/bounds-writes/README.md")
                && !tool("mcp__files__write_file", "/w/bounds-writes/src/login/a.ts")
        );
        assert!(!tool("mcp__files__read_file", "/w/bounds-writes/README.md"));
    }

    #[test]
    #[cfg(unix)]
    fn a_link_leads_nowhere_a_name_would_not() {
        let root =
            std::fs::canonicalize(std::env::temp_dir()).unwrap().join(format!("nobi-bounds-{}", std::process::id()));
        std::fs::create_dir_all(root.join("src/login")).unwrap();
        std::fs::create_dir_all(root.join("src/pay")).unwrap();
        std::fs::write(root.join(".env"), "A=1").unwrap();
        std::os::unix::fs::symlink("../../.env", root.join("src/login/current")).unwrap();
        std::os::unix::fs::symlink("../pay", root.join("src/login/pay")).unwrap();
        let folder = root.to_string_lossy().into_owned();
        begun("bounds-links", &folder, bounds(&["src/login"], &[".env*"]));
        let edit = |file: &str| {
            let input = json!({ "file_path": format!("{folder}/{file}"), "old_string": "a", "new_string": "b" });
            judged(&Settings::default(), "bounds-links", "Edit", &input, &folder).bound.is_some()
        };
        assert!(!edit("src/login/form.ts"));
        assert!(edit("src/login/current") && edit("src/login/pay/card.ts"));
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn the_phone_s_word_counts_until_its_user_speaks_here_again() {
        let s = "bounds-phone";
        assert!(!is_from_phone(s));
        from_phone(s, "/w/bounds-phone", "  fix the\n login test ");
        from_phone(s, "/w/bounds-phone", "");
        assert!(is_from_phone(s) && bounds_of(s.into()).is_none(), "its page has no card for that");
        // It comes back as the session's own prompt, once, with what an agent or a way puts around it.
        prompted(s, " fix the login test \"/p/shot.png\" ", true);
        assert!(is_from_phone(s));
        prompted("bounds-phone-other", "go on", true);
        assert!(is_from_phone(s), "somebody else's prompt");
        prompted(s, "go on", false);
        assert!(is_from_phone(s), "nobody has touched this computer: its agent may have said so itself");
        prompted(s, "go on", true);
        assert!(!is_from_phone(s));
        // From the island, too. A message that never went leaves no mark behind.
        from_phone(s, "/w/bounds-phone", "and now?");
        at_the_computer(s);
        assert!(!is_from_phone(s));
        // A long one comes back cut.
        let long = "x ".repeat(3_000);
        from_phone(s, "/w/bounds-phone", &long);
        prompted(s, &format!("{}\u{2026}", &long[..2_000]), true);
        assert!(is_from_phone(s));
        at_the_computer(s);
    }

    #[test]
    fn what_the_phone_has_started_is_known_by_its_folder() {
        let folder = "/w/bounds-phone-new";
        let at = begins(folder, Bounds::default(), true);
        assert_eq!(session_of(at), None);
        hear("bounds-phone-new", folder);
        assert_eq!(session_of(at).as_deref(), Some("bounds-phone-new"));
        assert!(is_from_phone("bounds-phone-new"));
        // Its first prompt is the phone's, however its agent was told of it.
        prompted("bounds-phone-new", " fix", true);
        assert!(is_from_phone("bounds-phone-new"));
        prompted("bounds-phone-new", "thanks, go on", true);
        assert!(!is_from_phone("bounds-phone-new"));
        // Hours later, once somebody has told it to trust the folder.
        let mut book = book_with(&[("/p", "", 1_000)], 0);
        (book.tasks[0].phone, book.tasks[0].first) = (true, true);
        let late = Heard { session: "late", cwd: "/p", starts: true, agent: None };
        assert!(book.heard(&late, "/home/u", 1_000 + 20 * WAITS));
        assert!(book.of("late").is_some_and(|task| task.phone));
        // A new conversation in the same program goes on with the task, and the one before keeps its mark: whether it is
        // over only its agent says.
        let (first, second) = ("first", "cleared");
        let event = |session: &'static str| Heard { session, cwd: "/p", starts: true, agent: Some(7) };
        let mut book = book_with(&[("/p", "", 1_000)], 0);
        book.tasks[0].phone = true;
        assert!(book.heard(&event(first), "/home/u", 2_000) && book.heard(&event(second), "/home/u", 3_000));
        assert!([first, second].iter().all(|session| book.of(session).is_some_and(|task| task.phone)));
    }

    #[test]
    fn what_the_phone_does_costs_no_task_its_bounds_and_lasts_over_a_restart() {
        let now = now_ms();
        let many: Vec<(String, u64)> = (0..MOST as u64).map(|n| (format!("/many/{n}"), now + n)).collect();
        let tasks: Vec<(&str, &str, u64)> = many.iter().map(|(folder, at)| (folder.as_str(), "ci.yml", *at)).collect();
        let mut book = book_with(&tasks, 0);
        for n in 0..MOST_PHONED + 30 {
            book.phoned(&format!("s{n}"), "/p", "hi", now + n as u64);
        }
        book.keep();
        let bound = book.tasks.iter().filter(|task| !task.phone).count();
        assert_eq!((bound, book.tasks.len()), (MOST, MOST + MOST_PHONED));
        assert!(book.of("s0").is_none() && book.of(&format!("s{}", MOST_PHONED + 29)).is_some(), "the first ones go");
        let text = serde_json::to_string(&book.tasks).unwrap();
        assert!(!text.contains("hi"), "what was said is written nowhere");
        let again: Vec<Task> = serde_json::from_str(&text).unwrap();
        assert!(again.iter().filter(|task| task.phone).count() == MOST_PHONED);
        // One from before this was known.
        let old: Task = serde_json::from_value(json!({ "at": 1, "folder": "/p", "session": "a", "bounds": {} })).unwrap();
        assert!(!old.phone && !old.first);
    }

    #[test]
    fn nothing_said_is_no_bound() {
        begins("/w/bounds-none", bounds(&[" ", "/", "**", "."], &[]), false);
        hear("bounds-none", "/w/bounds-none");
        assert!(bounds_of("bounds-none".into()).is_none());
    }
}
