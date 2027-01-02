//! What slows the computer down, in a person's words: the few programs that took the most of the
//! processor or of the memory over the last half minute, by the names people know. A program is one
//! row, however many processes it is made of; so is an agent with all it started, and what somebody
//! had a shell run.
//!
//! It costs nothing while nobody looks. The pages ask while the card is open or the mascot was asked;
//! soon after the last question everything is forgotten.
//!
//! Two things can be done about a program: to see it, and to have it end. It is asked to, the way its
//! own ✕ or a Ctrl+C would, so that one with something unsaved still says so. Never by force, and never
//! the system's own, Nobi, an agent, or the window an agent lives in.

use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

use crate::far::Here;
use crate::log;

#[cfg(target_os = "linux")]
#[path = "programs/linux.rs"]
mod here;
#[cfg(target_os = "macos")]
#[path = "programs/mac.rs"]
mod here;
#[cfg(windows)]
#[path = "programs/win.rs"]
mod here;
mod ports;
pub mod running;

/// Whether a program waits to be called at this port of the computer's.
pub fn listens(port: u16) -> bool {
    here::Listening::now().has(port)
}

/// What a process is, as far as its row goes.
#[derive(Clone, Debug, PartialEq)]
enum Kind {
    Nobi,
    /// The system's own, the desktop's, or another user's.
    System,
    /// A program people know by `name`. All with the same `home` are one.
    App {
        home: String,
        name: String,
    },
    /// Somebody types into it, or it only starts others: what it runs is each a thing of its own.
    Shell(String),
    /// A part of whatever started it, under a name nobody knows.
    Helper,
    /// Any other, by its own name.
    Tool(String),
}

/// The file of the program that has the window of this process, without its folder: `chrome.exe`, `Google Chrome.app`.
/// The rules for the island go by it (`aside.rs`): an update that moves the program keeps it.
pub fn file_of(pid: u32) -> Option<String> {
    let path = crate::focus::program_of(pid)?;
    let whole = path.to_string_lossy();
    let app = crate::focus::app_bundle(&whole).filter(|_| cfg!(target_os = "macos")).unwrap_or(&whole);
    std::path::Path::new(app).file_name().map(|name| name.to_string_lossy().into_owned())
}

/// The same with the name people know. None for the desktop itself, and for whatever nobody chose to start.
pub fn app_of(pid: u32) -> Option<(String, String)> {
    let file = file_of(pid)?;
    let name = match here::kind(pid)? {
        Kind::App { name, .. } | Kind::Tool(name) | Kind::Shell(name) => name,
        Kind::Nobi | Kind::System | Kind::Helper => return None,
    };
    Some((file, name))
}

/// A process, as its system tells of it.
#[derive(Clone, Debug)]
struct Process {
    pid: u32,
    /// Who started it, or whom it works for; 0: nobody knows.
    parent: u32,
    /// When it began, as this system counts. With the number that is one process and no other.
    began: u64,
    /// What it has had of the processor, in ms.
    spent: u64,
    memory: u64,
    kind: Kind,
}

/// What a process counts for.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
enum Row {
    /// By its session.
    Agent(String),
    Nobi,
    System,
    /// By its home.
    App(String),
    /// By the process it began with.
    Job {
        pid: u32,
        began: u64,
    },
}

/// What people type into.
const SHELLS: [&str; 11] = ["sh", "bash", "zsh", "dash", "fish", "ksh", "tcsh", "nu", "pwsh", "xonsh", "elvish"];
/// They start something else and wait for it: what they were to start is what somebody wanted.
#[cfg(unix)]
const STARTERS: [&str; 15] = [
    "caffeinate",
    "chrt",
    "dbus-run-session",
    "env",
    "flock",
    "ionice",
    "nice",
    "nohup",
    "setsid",
    "stdbuf",
    "strace",
    "taskset",
    "time",
    "timeout",
    "unshare",
];
/// They keep shells for later, and are nobody's work.
#[cfg(unix)]
const KEEP_SHELLS: [&str; 5] = ["tmux", "screen", "zellij", "dtach", "abduco"];
/// Whoever starts a program is that program a moment later: only then is it looked at for good (s).
#[cfg(unix)]
const SETTLED: u64 = 5;

/// Further up than this nobody is anybody's child.
const DEEPEST: usize = 64;

/// Which row each process counts for. `agents`: their processes, by session.
fn rows(all: &[Process], agents: &HashMap<u32, String>) -> HashMap<u32, Row> {
    let by_pid: HashMap<u32, &Process> = all.iter().map(|p| (p.pid, p)).collect();
    let mut found = HashMap::with_capacity(all.len());
    for process in all {
        row_of(process, &by_pid, agents, &mut found, 0);
    }
    found
}

fn row_of(
    process: &Process,
    by_pid: &HashMap<u32, &Process>,
    agents: &HashMap<u32, String>,
    found: &mut HashMap<u32, Row>,
    deep: usize,
) -> Row {
    if let Some(row) = found.get(&process.pid) {
        return row.clone();
    }
    let itself = |p: &Process| Row::Job { pid: p.pid, began: p.began };
    let above = parent_of(process, by_pid).filter(|_| deep < DEEPEST);
    let above = above.map(|up| (up, row_of(up, by_pid, agents, found, deep + 1)));
    let row = match (&process.kind, above) {
        _ if agents.contains_key(&process.pid) => Row::Agent(agents[&process.pid].clone()),
        // Whatever it started is the agent's.
        (_, Some((_, row @ Row::Agent(_)))) => row,
        (Kind::Nobi, _) => Row::Nobi,
        (Kind::System, _) => Row::System,
        (Kind::App { home, .. }, _) => Row::App(home.clone()),
        // `sh -c` in the middle of something is a part of it.
        (Kind::Shell(_), Some((up, row))) if matches!(up.kind, Kind::Tool(_) | Kind::Helper) => row,
        (Kind::Shell(_), _) => itself(process),
        // What the desktop started, or somebody typed.
        (Kind::Tool(_), Some((up, row))) if up.kind == Kind::System || row == itself(up) && is_shell(up) => {
            itself(process)
        }
        (Kind::Tool(_) | Kind::Helper, Some((_, row))) => row,
        (Kind::Tool(_) | Kind::Helper, None) => itself(process),
    };
    found.insert(process.pid, row.clone());
    row
}

/// A number that was used again is nobody's parent: whoever started a process was there before it.
fn parent_of<'a>(process: &Process, by_pid: &HashMap<u32, &'a Process>) -> Option<&'a Process> {
    by_pid.get(&process.parent).copied().filter(|up| up.pid != process.pid && up.began <= process.began)
}

fn is_shell(process: &Process) -> bool {
    matches!(process.kind, Kind::Shell(_))
}

/// `pid` and those above it, nearest first.
fn line_of(pid: u32, by_pid: &HashMap<u32, &Process>) -> Vec<u32> {
    let mut line = Vec::new();
    let mut next = by_pid.get(&pid).copied();
    while let Some(process) = next.filter(|p| line.len() < DEEPEST && !line.contains(&p.pid)) {
        line.push(process.pid);
        next = parent_of(process, by_pid);
    }
    line
}

// ── The last half minute ─────────────────────────────────────────────────────

const HALF_A_MINUTE: Duration = Duration::from_secs(30);
/// Looks further apart than this have a gap between them, and what went on in it nobody saw.
const GAP: Duration = Duration::from_secs(6);

/// What went on between two looks, in ms of one processor.
struct Slice {
    lasted: Duration,
    spent: HashMap<Row, u64>,
    /// How much of the whole processor was at work, percent.
    all: f32,
}

#[derive(Default)]
struct Watch {
    at: Option<Instant>,
    /// What each process had spent by then.
    before: HashMap<(u32, u64), u64>,
    slices: VecDeque<Slice>,
    /// What worked most in each row at the last look, and how much of one processor it took.
    busiest: HashMap<Row, (u32, f32)>,
}

impl Watch {
    /// `busy`: how much of the whole processor was at work since the last look, percent.
    fn look(&mut self, now: Instant, all: &[Process], rows: &HashMap<u32, Row>, busy: f32) {
        let spent = all.iter().map(|p| ((p.pid, p.began), p.spent)).collect();
        let before = std::mem::replace(&mut self.before, spent);
        let lasted = self.at.replace(now).map(|at| now.saturating_duration_since(at));
        self.busiest.clear();
        let Some(lasted) = lasted.filter(|lasted| *lasted <= GAP && *lasted >= Duration::from_millis(1)) else {
            self.slices.clear();
            return;
        };
        let mut slice = Slice { lasted, spent: HashMap::new(), all: busy };
        for process in all {
            let Some(row) = rows.get(&process.pid) else { continue };
            // One that is new since then has done all of it since then.
            let known = before.get(&(process.pid, process.began)).copied().unwrap_or(0);
            let spent = process.spent.saturating_sub(known);
            *slice.spent.entry(row.clone()).or_default() += spent;
            let share = spent as f32 / lasted.as_millis() as f32 * 100.0;
            let most = self.busiest.entry(row.clone()).or_insert((process.pid, 0.0));
            if share > most.1 {
                *most = (process.pid, share);
            }
        }
        self.slices.push_back(slice);
        while self.slices.len() > 1 && self.lasted() - self.slices[0].lasted >= HALF_A_MINUTE {
            self.slices.pop_front();
        }
    }

    /// The time that has been looked at.
    fn lasted(&self) -> Duration {
        self.slices.iter().map(|slice| slice.lasted).sum()
    }

    /// Percent of the whole processor that was at work over that time.
    fn busy(&self) -> f32 {
        let lasted = self.lasted().as_secs_f32();
        let all: f32 = self.slices.iter().map(|slice| slice.all * slice.lasted.as_secs_f32()).sum();
        if lasted > 0.0 {
            (all / lasted).clamp(0.0, 100.0)
        } else {
            0.0
        }
    }

    /// Percent of all processors one row took, over that time.
    fn share(&self, row: &Row, cores: usize) -> f32 {
        let spent: u64 = self.slices.iter().filter_map(|slice| slice.spent.get(row)).sum();
        let all = self.lasted().as_millis() as f32 * cores.max(1) as f32;
        if all > 0.0 {
            (spent as f32 / all * 100.0).clamp(0.0, 100.0)
        } else {
            0.0
        }
    }
}

// ── What it is called ────────────────────────────────────────────────────────

/// Programs that only run what others wrote: the name to tell is that of what they run.
const RUNS_OTHERS: [&str; 9] = ["node", "nodejs", "python", "java", "ruby", "perl", "php", "deno", "bun"];
/// Files that are called the same everywhere.
const NO_NAMES: [&str; 8] = ["index", "main", "cli", "app", "server", "start", "__main__", "manage"];

/// What npm was asked for: "vite" for `npm exec vite --port 1420`, "npm run dev" for itself.
fn npm<'a>(asked: impl Iterator<Item = &'a str>) -> Option<String> {
    let asked: Vec<&str> = asked.take_while(|word| !word.starts_with('-')).take(2).collect();
    match asked[..] {
        [] | ["exec" | "x"] => None,
        ["exec" | "x", what] => Some(what.to_string()),
        _ => Some(format!("npm {}", asked.join(" "))),
    }
    .filter(|name| name.chars().count() <= 40 && !name.chars().any(char::is_control))
}

/// "vite" for `node …/node_modules/.bin/vite --port 1420`, "build.sh" for `bash build.sh`: the name of what
/// such a program runs.
fn runs(name: &str, args: &[String]) -> Option<String> {
    // npm writes its whole line over its own name, and of that the system tells the beginning.
    if let Some(asked) = args.first().and_then(|line| line.strip_prefix("npm ")) {
        return npm(asked.split_whitespace());
    }
    let plain = name.trim_end_matches(|c: char| c.is_ascii_digit() || c == '.').to_ascii_lowercase();
    if !RUNS_OTHERS.contains(&plain.as_str()) && !SHELLS.contains(&plain.as_str()) {
        return None;
    }
    let mut args = args.iter().skip(1).map(String::as_str);
    let file = loop {
        match args.next()? {
            "-m" | "-jar" | "run" => break args.next()?,
            // What follows is the program itself, and nobody's name for it.
            "-c" | "-e" | "-p" | "--eval" | "--print" => return None,
            option if option.starts_with('-') => {}
            file => break file,
        }
    };
    let file = file.trim_end_matches(['/', '\\']).rsplit(['/', '\\']).next()?;
    let bare = ["js", "mjs", "cjs", "ts"].iter().find_map(|end| file.strip_suffix(&format!(".{end}")));
    let bare = bare.unwrap_or(file);
    match bare {
        "npm" | "npm-cli" => return npm(args).or(Some("npm".into())),
        "npx" | "npx-cli" => return npm(std::iter::once("exec").chain(args)).or(Some("npx".into())),
        _ => {}
    }
    let says_nothing = NO_NAMES.contains(&bare.split('.').next().unwrap_or_default());
    let fine = !bare.is_empty() && bare.chars().count() <= 40 && !bare.chars().any(char::is_control);
    (fine && !says_nothing).then(|| bare.to_string())
}

/// How a process was started; not of another user's.
fn arguments(pid: u32) -> Vec<String> {
    let Ok(mut system) = System::new() else { return Vec::new() };
    let pid = Pid::from_u32(pid);
    let wanted = ProcessRefreshKind::nothing().with_cmd(UpdateKind::Always).without_tasks();
    system.refresh_processes_specifics(ProcessesToUpdate::Some(&[pid]), false, wanted);
    let args = system.process(pid).map(|p| p.cmd().iter().map(|arg| arg.to_string_lossy().into_owned()).collect());
    args.unwrap_or_default()
}

/// The programs that work in `folder` or below it, by the names people know: whoever wants to take the folder away asks
/// first. `shells`: and those that only stand there. None where the system doesn't say. Goes through all processes:
/// beside the main thread.
pub fn inside(folder: &std::path::Path, shells: bool) -> Option<Vec<(u32, String)>> {
    // A link on the way there isn't on the system's own.
    let real = std::fs::canonicalize(folder).unwrap_or_else(|_| folder.to_path_buf());
    let plain = |path: &std::path::Path| path.to_string_lossy().trim_start_matches(r"\\?\").to_string();
    let (folder, real) = (std::path::PathBuf::from(plain(folder)), std::path::PathBuf::from(plain(&real)));
    let mut system = System::new().ok()?;
    let wanted = ProcessRefreshKind::nothing().with_cwd(UpdateKind::Always).with_cmd(UpdateKind::Always);
    system.refresh_processes_specifics(ProcessesToUpdate::All, false, wanted.without_tasks());
    let mut found = Vec::new();
    for (pid, process) in system.processes() {
        let at = process.cwd().map(plain).map(std::path::PathBuf::from).unwrap_or_default();
        if pid.as_u32() == std::process::id() || !(at.starts_with(&folder) || at.starts_with(&real)) {
            continue;
        }
        let name = process.name().to_string_lossy().trim_end_matches(".exe").to_string();
        let args: Vec<String> = process.cmd().iter().map(|arg| arg.to_string_lossy().into_owned()).collect();
        // It stays where the first session of all was started, and doesn't miss the folder.
        if crate::codex::serves_all(&name, &args) {
            continue;
        }
        let known = runs(&name, &args);
        // `bash build.sh` is somebody's work, a shell that waits for the user isn't.
        let only_stands = known.is_none() && SHELLS.contains(&name.to_ascii_lowercase().trim_start_matches('-'))
            || matches!(name.as_str(), "conhost" | "OpenConsole" | "cmd" | "powershell");
        if shells || !only_stands {
            found.push((pid.as_u32(), known.unwrap_or(name)));
        }
    }
    found.sort();
    Some(found)
}

// ── The agents ───────────────────────────────────────────────────────────────

/// Where each session's agent runs: its process, and once that was seen when it began. A number may
/// be another process's by the time somebody looks.
static AGENTS: Mutex<Vec<(String, u32, Option<u64>)>> = Mutex::new(Vec::new());
/// More sessions than anybody has.
const MOST_AGENTS: usize = 64;

fn agents() -> MutexGuard<'static, Vec<(String, u32, Option<u64>)>> {
    AGENTS.lock().unwrap_or_else(PoisonError::into_inner)
}

/// A look at the programs forgets every session whose process isn't there, and the numbers in the tests are
/// nobody's: whoever looks and whoever needs a session known go one after the other.
#[cfg(test)]
pub static ONE_BY_ONE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// The process that is this session's agent, as its events have said.
pub fn agent_of(session: &str) -> Option<u32> {
    agents().iter().find(|(known, ..)| known == session).map(|(_, pid, _)| *pid)
}

/// A session was heard of; `above`: the processes above its hook.
pub fn works_for(session: &Here, above: &[(u32, String)]) {
    if let Some(pid) = crate::awake::agent_among(above).filter(|_| !session.is_empty()) {
        runs_as(session, pid);
    }
}

/// A session's agent is this process.
pub fn runs_as(session: &str, pid: u32) {
    let mut all = agents();
    if all.iter().any(|(known, its, _)| known == session && *its == pid) {
        return;
    }
    all.retain(|(known, ..)| known != session);
    if all.len() >= MOST_AGENTS {
        all.remove(0);
    }
    all.push((session.to_string(), pid, None));
}

/// A session is over.
pub fn left(session: &str) {
    agents().retain(|(known, ..)| known != session);
}

/// The agents among `all`, by their processes. One that has ended is forgotten.
fn agents_in(all: &[Process]) -> HashMap<u32, String> {
    let began: HashMap<u32, u64> = all.iter().map(|p| (p.pid, p.began)).collect();
    let mut known = agents();
    known.retain_mut(|(_, pid, then)| {
        let now = began.get(pid).copied();
        now.is_some() && *then.get_or_insert(now.unwrap_or_default()) == now.unwrap_or_default()
    });
    known.iter().map(|(session, pid, _)| (*pid, session.clone())).collect()
}

/// Whether none of `these` is an agent, or has one somewhere below it: the terminal and the editor
/// it lives in.
fn is_nobodys_home(these: &HashSet<u32>, all: &[Process], agents: &HashMap<u32, String>) -> bool {
    let by_pid: HashMap<u32, &Process> = all.iter().map(|p| (p.pid, p)).collect();
    // One Nobi has not heard of is an agent all the same.
    let by_name = |p: &&Process| matches!(&p.kind, Kind::Tool(name) if crate::found::is_agent(name));
    let everybody = agents.keys().copied().chain(all.iter().filter(by_name).map(|p| p.pid));
    everybody.into_iter().all(|agent| !line_of(agent, &by_pid).iter().any(|pid| these.contains(pid)))
        && !these.iter().any(|pid| crate::quiet::is_at_work(*pid))
}

// ── What the pages get ───────────────────────────────────────────────────────

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Program {
    id: u32,
    name: String,
    /// What works most in it, where that goes by another name.
    busiest: String,
    /// Percent of all processors.
    cpu: f32,
    memory: u64,
    /// It has a window that can be brought to the front.
    show: bool,
    /// It can be asked to end.
    quit: bool,
}

/// What an agent takes, with everything it started.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Share {
    /// Its session.
    id: String,
    cpu: f32,
    memory: u64,
    busiest: String,
}

#[derive(Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Load {
    /// How long it has been looked at, up to half a minute. 0: this was the first look.
    seconds: f32,
    cores: usize,
    /// Percent of the whole processor.
    cpu: f32,
    /// All there is of it.
    memory: u64,
    /// The most demanding first.
    programs: Vec<Program>,
    agents: Vec<Share>,
    /// What the system itself takes.
    system: f32,
    #[serde(flatten)]
    strain: Strain,
}

/// What else makes a computer slow, as the system says of itself.
#[derive(Serialize, Clone, Copy, Debug, Default, PartialEq)]
struct Strain {
    /// There is too little memory for what is open.
    short: bool,
    /// It holds itself back because it is hot,
    hot: bool,
    /// or to save its battery.
    saving: bool,
}

/// More rows than any page shows.
const MOST: usize = 9;
/// From here on what works in a program is worth its name, percent of one processor.
const WORKS: f32 = 3.0;
/// The real share of a program's memory is asked for again after so long.
const MEMORY_KEEPS: Duration = Duration::from_secs(10);
/// Two that ask at the same time get the same answer.
const AT_ONCE: Duration = Duration::from_millis(300);
/// Nobody has asked for so long: it is over.
const OVER: Duration = Duration::from_secs(40);

struct Sampler {
    reader: here::Reader,
    system: System,
    watch: Watch,
    told: Load,
    /// What each row's memory really is, against what the list says of it.
    memory: HashMap<Row, (Instant, f64)>,
    /// What a program that runs others' files runs.
    names: HashMap<(u32, u64), Option<String>>,
}

static SAMPLER: Mutex<Option<Sampler>> = Mutex::new(None);
/// What the pages' numbers stand for. They outlive the looking: an answer in the bubble may be
/// pressed minutes later.
static LISTED: Mutex<Vec<(u32, Row)>> = Mutex::new(Vec::new());

fn number_of(row: &Row) -> u32 {
    static NEXT: AtomicU32 = AtomicU32::new(1);
    let mut listed = LISTED.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some((id, _)) = listed.iter().find(|(_, known)| known == row) {
        return *id;
    }
    if listed.len() >= 200 {
        listed.drain(..100);
    }
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    listed.push((id, row.clone()));
    id
}

impl Sampler {
    fn new() -> Option<Self> {
        let system = System::new().ok()?;
        let reader = here::Reader::new()?;
        let (watch, told) = Default::default();
        Some(Self { reader, system, watch, told, memory: HashMap::new(), names: HashMap::new() })
    }

    fn look(&mut self) -> Load {
        let now = Instant::now();
        if self.watch.at.is_some_and(|at| now.duration_since(at) < AT_ONCE) {
            return self.told.clone();
        }
        self.system.refresh_cpu_usage();
        self.system.refresh_memory();
        let all = self.reader.read();
        let agents = agents_in(&all);
        let rows = rows(&all, &agents);
        self.watch.look(now, &all, &rows, self.system.global_cpu_usage());
        self.told = self.tell(&all, &rows, &agents, now);
        self.told.clone()
    }

    fn tell(&mut self, all: &[Process], rows: &HashMap<u32, Row>, agents: &HashMap<u32, String>, now: Instant) -> Load {
        let (cores, memory) = (self.system.cpus().len().max(1), self.system.total_memory());
        let mut members: HashMap<&Row, Vec<&Process>> = HashMap::new();
        for process in all {
            members.entry(&rows[&process.pid]).or_default().push(process);
        }
        let mut each: Vec<(&Row, Vec<&Process>, f32, u64)> = members
            .into_iter()
            .map(|(row, its)| {
                let listed = its.iter().map(|p| p.memory).sum();
                (row, its, self.watch.share(row, cores), listed)
            })
            .collect();
        let busy = self.watch.busy();
        let of_system = |row: &Row| *row == Row::System;
        let system = if here::TELLS_ALL {
            each.iter().filter(|(row, ..)| of_system(row)).map(|(_, _, cpu, _)| cpu).sum()
        } else {
            let others: f32 = each.iter().filter(|(row, ..)| !of_system(row)).map(|(_, _, cpu, _)| cpu).sum();
            (busy - others).max(0.0)
        };
        each.retain(|(row, ..)| !of_system(row));
        let strain = self.reader.strain(&self.system);
        // The one that takes most of either. Memory slows nobody down while there is enough of it.
        let weight = if strain.short { 1.0 } else { 0.5 };
        let ranks = |cpu: f32, bytes: u64| cpu.max(bytes as f32 / memory.max(1) as f32 * 100.0 * weight);
        each.sort_by(|a, b| ranks(b.2, b.3).total_cmp(&ranks(a.2, a.3)));

        let mut programs = 0;
        each.retain(|(row, ..)| {
            let agent = matches!(row, Row::Agent(_));
            programs += usize::from(!agent);
            agent || programs <= MOST
        });
        self.memory.retain(|row, _| each.iter().any(|(shown, ..)| *shown == row));
        let by_pid: HashMap<u32, &Process> = all.iter().map(|p| (p.pid, p)).collect();
        self.names.retain(|(pid, began), _| by_pid.get(pid).is_some_and(|p| p.began == *began));
        // Whose window could be shown: its own, or that of the terminal it was typed into.
        let near = |row: &Row, its: &[&Process]| match row {
            Row::Job { pid, .. } => line_of(*pid, &by_pid),
            _ => its.iter().map(|p| p.pid).collect(),
        };
        let asked: Vec<u32> = each.iter().flat_map(|(row, its, ..)| near(row, its)).collect();
        let windows = here::windows(&asked);

        let mut told = Load {
            seconds: self.watch.lasted().as_secs_f32(),
            cores,
            cpu: busy,
            memory,
            programs: Vec::new(),
            agents: Vec::new(),
            system,
            strain,
        };
        for (row, its, cpu, listed) in each {
            let bytes = self.real(row, &its, listed, now);
            let name = self.name_of(row, &its);
            let busiest = self.watch.busiest.get(row).filter(|(_, share)| *share >= WORKS);
            let own = its.iter().find(|p| is_first(row, p.pid)).map(|p| &p.kind);
            let busiest = busiest.and_then(|(pid, _)| by_pid.get(pid)).and_then(|works| match &works.kind {
                kind @ Kind::Tool(its) if Some(kind) != own => Some(self.called(works, its)),
                _ => None,
            });
            let busiest = busiest.filter(|busiest| *busiest != name).unwrap_or_default();
            if let Row::Agent(id) = row {
                told.agents.push(Share { id: id.clone(), cpu, memory: bytes, busiest });
                continue;
            }
            let has_window = near(row, &its).iter().any(|pid| windows.contains(pid));
            let mine: HashSet<u32> = its.iter().map(|p| p.pid).collect();
            let own_window = mine.iter().any(|pid| windows.contains(pid));
            told.programs.push(Program {
                id: number_of(row),
                name,
                busiest,
                cpu,
                memory: bytes,
                show: has_window && *row != Row::Nobi,
                quit: *row != Row::Nobi && here::can_end(row, &its, own_window) && is_nobodys_home(&mine, all, agents),
            });
        }
        told
    }

    /// What a row's memory really is: in the list each process may have all of what several share.
    fn real(&mut self, row: &Row, its: &[&Process], listed: u64, now: Instant) -> u64 {
        let known = self.memory.get(row).filter(|(asked, _)| now.duration_since(*asked) < MEMORY_KEEPS);
        let part = known.map(|(_, part)| *part).unwrap_or_else(|| {
            let part = here::memory(its).map_or(1.0, |bytes| bytes as f64 / listed.max(1) as f64);
            self.memory.insert(row.clone(), (now, part));
            part
        });
        (listed as f64 * part) as u64
    }

    fn name_of(&mut self, row: &Row, its: &[&Process]) -> String {
        let first = its.iter().find(|p| is_first(row, p.pid)).or(its.first());
        match (row, first.map(|p| &p.kind)) {
            (Row::Nobi, _) => "Nobi".into(),
            (Row::App(_), _) => {
                let named = its.iter().find_map(|p| match &p.kind {
                    Kind::App { name, .. } => Some(name.clone()),
                    _ => None,
                });
                named.unwrap_or_default()
            }
            (_, Some(Kind::Tool(name) | Kind::Shell(name))) => first.map(|p| self.called(p, name)).unwrap_or_default(),
            _ => String::new(),
        }
    }

    /// `name`, or that of what it runs, where it only runs what others wrote: "vitest" for a node.
    fn called(&mut self, process: &Process, name: &str) -> String {
        let one = (process.pid, process.began);
        let runs = self.names.entry(one).or_insert_with(|| runs(name, &arguments(process.pid)));
        runs.clone().unwrap_or_else(|| name.to_string())
    }
}

/// Whether this is the process its row goes by.
fn is_first(row: &Row, pid: u32) -> bool {
    matches!(row, Row::Job { pid: first, .. } if *first == pid)
}

/// The sampler goes once nobody has asked for a while, and what `running` keeps.
fn over_soon() {
    static WAITS: Mutex<bool> = Mutex::new(false);
    let mut waits = WAITS.lock().unwrap_or_else(PoisonError::into_inner);
    if *waits {
        return;
    }
    let begun = std::thread::Builder::new().name("programs".into()).spawn(|| loop {
        std::thread::sleep(OVER);
        let mut waits = WAITS.lock().unwrap_or_else(PoisonError::into_inner);
        let mut sampler = SAMPLER.lock().unwrap_or_else(PoisonError::into_inner);
        let asked = sampler.as_ref().and_then(|sampler| sampler.watch.at);
        if asked.is_none_or(|at| at.elapsed() >= OVER) {
            *sampler = None;
            if running::forget_after(OVER) {
                *waits = false;
                return;
            }
        }
    });
    *waits = begun.is_ok();
}

fn look() -> Load {
    over_soon();
    let mut sampler = SAMPLER.lock().unwrap_or_else(PoisonError::into_inner);
    if sampler.is_none() {
        *sampler = Sampler::new();
    }
    sampler.as_mut().map(Sampler::look).unwrap_or_default()
}

/// Who took how much of the computer. Whoever wants to know goes on asking: the first answer has no
/// time to speak of yet.
#[tauri::command]
pub async fn programs() -> Load {
    tauri::async_runtime::spawn_blocking(look).await.unwrap_or_default()
}

// ── To see it, and to have it end ────────────────────────────────────────────

/// The processes a page's number stands for, as they are now, and everybody else.
fn now(id: u32) -> Option<(Row, Vec<Process>, Vec<Process>)> {
    let listed = LISTED.lock().unwrap_or_else(PoisonError::into_inner);
    let row = listed.iter().find(|(known, _)| *known == id)?.1.clone();
    drop(listed);
    let all = here::Reader::new()?.read();
    let rows = rows(&all, &agents_in(&all));
    let its = all.iter().filter(|p| rows.get(&p.pid) == Some(&row)).cloned().collect();
    Some((row, its, all))
}

/// Brings its window to the front; false when there is none any more.
#[tauri::command]
pub async fn program_show(id: u32) -> bool {
    tauri::async_runtime::spawn_blocking(move || show(id)).await.unwrap_or(false)
}

/// Asks it to end, and waits for what comes of it.
#[tauri::command]
pub async fn program_quit(id: u32) -> End {
    tauri::async_runtime::spawn_blocking(move || quit(id)).await.unwrap_or(End::No)
}

fn show(id: u32) -> bool {
    let Some((row, its, all)) = now(id) else { return false };
    let by_pid: HashMap<u32, &Process> = all.iter().map(|p| (p.pid, p)).collect();
    let near: Vec<u32> = match row {
        Row::Job { pid, .. } => line_of(pid, &by_pid),
        _ => its.iter().map(|p| p.pid).collect(),
    };
    let windows = here::windows(&near);
    let with: Vec<u32> = near.into_iter().filter(|pid| windows.contains(pid)).collect();
    !with.is_empty() && crate::focus::focus_chain(&with)
}

/// What came of asking a program to end.
#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum End {
    Gone,
    /// Its window still stands there: it may have a question of its own.
    Asks,
    /// Its window went, and it goes on without one.
    Stays,
    /// It can't be asked, or not by Nobi.
    No,
}

/// How long a program has to end.
const PATIENCE: Duration = Duration::from_secs(6);
/// One that still stands there after this is brought to the front, for its question to be seen.
const HAS_A_QUESTION: Duration = Duration::from_millis(1_500);

/// What it is, and whether it may be asked, is looked at anew: the page's word is as old as the page.
fn quit(id: u32) -> End {
    let Some((row, its, all)) = now(id) else { return End::No };
    if its.is_empty() {
        return End::Gone;
    }
    let pids: HashSet<u32> = its.iter().map(|p| p.pid).collect();
    let near: Vec<u32> = pids.iter().copied().collect();
    let has_window = !here::windows(&near).is_empty();
    let may = matches!(row, Row::App(_) | Row::Job { .. })
        && here::can_end(&row, &its.iter().collect::<Vec<_>>(), has_window)
        && is_nobodys_home(&pids, &all, &agents_in(&all));
    if !may || !here::end(&row, &its) {
        log::line("programs: one that was to end can't be asked");
        return End::No;
    }
    let (asked, mut shown) = (Instant::now(), false);
    loop {
        std::thread::sleep(Duration::from_millis(200));
        let left: Vec<u32> = its.iter().map(|p| p.pid).filter(|pid| crate::pulse::alive(*pid)).collect();
        // What holds the others together has gone, and with it the program.
        if left.is_empty() {
            return End::Gone;
        }
        let waited = asked.elapsed();
        if has_window && !shown && waited >= HAS_A_QUESTION {
            shown = true;
            let windows = here::windows(&left);
            let with: Vec<u32> = left.iter().copied().filter(|pid| windows.contains(pid)).collect();
            if !with.is_empty() {
                crate::focus::focus_chain(&with);
            }
        }
        if waited >= PATIENCE {
            return if has_window && here::windows(&left).is_empty() { End::Stays } else { End::Asks };
        }
    }
}

/// As a Ctrl+C would have it, for all of it at once: each may put its things in order.
#[cfg(unix)]
fn tell_to_end(its: &[Process]) -> bool {
    let mut told = false;
    for pid in its.iter().filter(|p| p.pid > 1).filter_map(|p| libc::pid_t::try_from(p.pid).ok()) {
        // SAFETY: a process of this user's, from the list of just now.
        told |= unsafe { libc::kill(pid, libc::SIGTERM) } == 0;
    }
    told
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app(name: &str) -> Kind {
        Kind::App { home: format!("{name}.desktop"), name: name.into() }
    }

    fn tool(name: &str) -> Kind {
        Kind::Tool(name.into())
    }

    fn shell() -> Kind {
        Kind::Shell("zsh".into())
    }

    fn process(pid: u32, parent: u32, kind: Kind) -> Process {
        Process { pid, parent, began: 1_000 + u64::from(pid), spent: 0, memory: 0, kind }
    }

    /// A desktop with a browser, a terminal, an editor, an agent in it, and Nobi.
    fn desktop() -> Vec<Process> {
        vec![
            process(1, 0, Kind::System),
            process(10, 1, Kind::System),
            process(20, 10, app("Chrome")),
            process(21, 20, tool("chrome")),
            process(30, 10, app("Kitty")),
            process(31, 30, shell()),
            process(32, 31, tool("npm run dev")),
            process(33, 32, shell()),
            process(34, 33, tool("node")),
            process(35, 31, tool("make")),
            process(36, 35, tool("cc1")),
            process(37, 31, shell()),
            process(38, 37, tool("htop")),
            process(40, 10, app("Code")),
            process(41, 40, tool("rust-analyzer")),
            process(42, 40, shell()),
            process(43, 42, tool("cargo")),
            process(50, 42, tool("claude")),
            process(51, 50, shell()),
            process(52, 51, tool("vitest")),
            process(53, 51, app("Firefox")),
            process(60, 10, Kind::Nobi),
            process(61, 60, Kind::Helper),
            process(62, 60, app("Firefox")),
            process(70, 1, app("tmux")),
            process(71, 70, shell()),
            process(72, 71, tool("pytest")),
            process(80, 1, tool("syncthing")),
        ]
    }

    #[test]
    fn many_processes_are_one_program_and_what_a_shell_runs_is_a_program_of_its_own() {
        let all = desktop();
        let agents = HashMap::from([(50, "s1".to_string())]);
        let found = rows(&all, &agents);
        let job = |pid: u32| Row::Job { pid, began: 1_000 + u64::from(pid) };
        let of = |name: &str| Row::App(format!("{name}.desktop"));
        let agent = Row::Agent("s1".into());
        for (pid, row, why) in [
            (1, Row::System, "the first of all"),
            (21, of("Chrome"), "a page is the browser"),
            (31, job(31), "a shell itself"),
            (32, job(32), "typed into it"),
            (34, job(32), "a shell in the middle of a job is a part of it"),
            (36, job(35), "a compiler works for make"),
            (38, job(38), "a shell in a shell"),
            (41, of("Code"), "an editor's helper is the editor"),
            (43, job(43), "what is typed into an editor's terminal is not"),
            (50, agent.clone(), "an agent"),
            (52, agent.clone(), "and what it started"),
            (53, agent, "a browser as well"),
            (61, Row::Nobi, "a page of Nobi's"),
            (62, of("Firefox"), "opened from the bubble it is no part of Nobi"),
            (72, job(72), "in tmux"),
            (80, job(80), "in the background"),
        ] {
            assert_eq!(found[&pid], row, "{why}");
        }
        // Numbers are used again: a parent that began later is none, nor is one's own child.
        let mut odd = vec![process(90, 32, tool("a")), process(91, 92, tool("b")), process(92, 91, tool("c"))];
        odd[0].began = 7;
        (odd[1].began, odd[2].began) = (5, 5);
        odd.push(process(32, 1, tool("late")));
        let found = rows(&odd, &HashMap::new());
        assert_eq!(found[&90], Row::Job { pid: 90, began: 7 });
        assert!(matches!(found[&91], Row::Job { .. }) && matches!(found[&92], Row::Job { .. }));
    }

    #[test]
    fn whom_an_agent_lives_with_is_never_to_end() {
        let all = desktop();
        let agents = HashMap::from([(50, "s1".to_string())]);
        let free = |pids: &[u32], agents: &HashMap<u32, String>| {
            is_nobodys_home(&pids.iter().copied().collect(), &all, agents)
        };
        assert!(free(&[20, 21], &agents) && free(&[30], &agents) && free(&[43], &agents));
        assert!(!free(&[40, 41], &agents), "the editor whose terminal it runs in");
        assert!(!free(&[42], &agents) && !free(&[50], &agents));
        assert!(!free(&[40], &HashMap::new()), "one Nobi hasn't heard of yet is told by its name");
    }

    #[test]
    fn it_is_counted_over_half_a_minute() {
        let (mut watch, begin) = (Watch::default(), Instant::now());
        let mut all = vec![process(20, 1, app("Chrome")), process(32, 1, tool("make"))];
        let (chrome, make) = (Row::App("Chrome.desktop".into()), Row::Job { pid: 32, began: 1_032 });
        let look = |watch: &mut Watch, all: &[Process], seconds: u64| {
            watch.look(begin + Duration::from_secs(seconds), all, &rows(all, &HashMap::new()), 40.0);
        };
        all[0].spent = 900_000;
        look(&mut watch, &all, 0);
        assert_eq!((watch.lasted(), watch.share(&chrome, 4)), (Duration::ZERO, 0.0), "what it spent before nobody saw");
        // One processor of four for ten seconds, then nothing.
        for second in 1..=5 {
            all[0].spent += 2_000;
            look(&mut watch, &all, second * 2);
        }
        assert_eq!((watch.lasted().as_secs(), watch.share(&chrome, 4), watch.busy()), (10, 25.0, 40.0));
        assert_eq!(watch.busiest[&chrome], (20, 100.0));
        // A process of make's begins, works on two processors, and is gone before the next look.
        all.push(process(36, 32, tool("cc1")));
        all[2].spent = 4_000;
        look(&mut watch, &all, 12);
        assert_eq!(watch.share(&make, 4), 4_000.0 / 48_000.0 * 100.0);
        assert_eq!(watch.busiest[&make], (36, 200.0));
        all.pop();
        for second in 7..=30 {
            look(&mut watch, &all, second * 2);
        }
        assert_eq!((watch.lasted(), watch.share(&chrome, 4), watch.share(&make, 4)), (HALF_A_MINUTE, 0.0, 0.0));
        look(&mut watch, &all, 90);
        assert_eq!(watch.lasted(), Duration::ZERO, "nobody looked for a while");
    }

    #[test]
    fn what_runs_others_files_goes_by_the_name_of_those() {
        let of = |name: &str, args: &str| {
            let args: Vec<String> = args.split(' ').map(String::from).collect();
            runs(name, &args).unwrap_or_default()
        };
        assert_eq!(of("node", "node /w/shop/node_modules/.bin/vite --port 1420"), "vite");
        assert_eq!(
            of("node", "/usr/bin/node --max-old-space-size=4096 /w/node_modules/eslint/bin/eslint.js ."),
            "eslint"
        );
        assert_eq!(of("python3.12", "python3 train.py --epochs 3"), "train.py");
        assert_eq!(of("python3", "python3 -m http.server 8000"), "http.server");
        assert_eq!(of("java", "java -Xmx2g -jar C:\\games\\server\\paper.jar nogui"), "paper.jar");
        assert_eq!(of("bash", "bash ./build.sh --all"), "build.sh");
        assert_eq!(of("bash", "bash -c rm -r /tmp/x"), "", "that is no name");
        assert_eq!(of("python3", "python3 -c print(1)"), "");
        assert_eq!(of("node", "node dist/index.js"), "", "that says nothing: node");
        assert_eq!(of("node", "node"), "");
        assert_eq!(of("make", "make -j8 all"), "", "a program with a name of its own");
        // npm, whose line is one word to the system, and where it isn't.
        let titled = |line: &str| runs(&line[..line.len().min(15)], &[line.into()]).unwrap_or_default();
        assert_eq!(titled("npm exec vite --port 1430 --strictPort"), "vite");
        assert_eq!(titled("npm run dev"), "npm run dev");
        assert_eq!(titled("npm run build --silent -- --mode x"), "npm run build");
        assert_eq!(titled("npm install"), "npm install");
        assert_eq!(titled("npm exec -- x"), "", "npm's own name will do");
        assert_eq!(of("node", "node C:\\nodejs\\node_modules\\npm\\bin\\npx-cli.js vitest --run"), "vitest");
        assert_eq!(of("node", "node /usr/lib/node_modules/npm/bin/npm-cli.js run dev"), "npm run dev");
        assert_eq!(of("node", "node /usr/bin/npm"), "npm");
    }

    #[test]
    fn a_session_is_known_by_its_process_for_as_long_as_that_is_the_same() {
        let _alone = ONE_BY_ONE.blocking_lock();
        let session = "programs-test";
        works_for(&session.into(), &[(4_000_000_001, "sh".into()), (4_000_000_002, "claude".into())]);
        let one = |began: u64| vec![Process { began, ..process(4_000_000_002, 1, tool("claude")) }];
        assert_eq!(agents_in(&one(5)).get(&4_000_000_002).map(String::as_str), Some(session));
        assert!(agents_in(&one(6)).is_empty(), "the number is somebody else's now");
        works_for(&session.into(), &[(4_000_000_002, "claude".into())]);
        left(session);
        assert!(agents_in(&one(5)).is_empty());
    }

    #[test]
    fn this_computer_has_programs_and_this_one_is_nobi() {
        let _alone = ONE_BY_ONE.blocking_lock();
        let mut sampler = Sampler::new().unwrap();
        assert_eq!(sampler.look().seconds, 0.0);
        std::thread::sleep(AT_ONCE + Duration::from_millis(50));
        let load = sampler.look();
        assert!(load.seconds >= 0.3 && load.cores > 0 && load.memory > 0);
        assert!(!load.programs.is_empty() && load.programs.len() <= MOST);
        for program in &load.programs {
            assert!((0.0..=100.0).contains(&program.cpu) && !program.name.is_empty(), "{program:?}");
        }
        let nobi = load.programs.iter().find(|p| p.name == "Nobi");
        assert!(nobi.is_none_or(|p| !p.quit && !p.show && p.memory > 0));
        assert_eq!(quit(u32::MAX), End::No, "a number nobody gave out");
    }

    #[test]
    #[ignore = "a measurement: what looking costs here"]
    fn what_a_look_costs() {
        let mut sampler = Sampler::new().unwrap();
        for _ in 0..8 {
            let begun = Instant::now();
            let load = sampler.look();
            println!("{:>7.1?}  {} rows, {:?}", begun.elapsed(), load.programs.len(), load.programs.first());
            std::thread::sleep(Duration::from_millis(500));
        }
    }

    /// A process that outlives the shell that started it, as one in the background does.
    #[cfg(target_os = "linux")]
    fn in_the_background(what: &str) -> Process {
        let begun =
            std::process::Command::new("sh").args(["-c", &format!("{what} >/dev/null 2>&1 & echo $!")]).output();
        let pid: u32 = String::from_utf8(begun.unwrap().stdout).unwrap().trim().parse().unwrap();
        std::thread::sleep(Duration::from_millis(100));
        let all = here::Reader::new().unwrap().read();
        all.into_iter().find(|p| p.pid == pid).unwrap()
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn one_is_asked_to_end_and_ends() {
        let _alone = ONE_BY_ONE.blocking_lock();
        let it = in_the_background("exec sleep 300");
        assert_eq!(it.kind, tool("sleep"));
        let id = number_of(&Row::Job { pid: it.pid, began: it.began });
        assert_eq!(id, number_of(&Row::Job { pid: it.pid, began: it.began }), "its number stays");
        assert_eq!(quit(id), End::Gone);
        assert!(!crate::pulse::alive(it.pid));
        assert_eq!(quit(id), End::Gone, "asked once more");
        // An agent, by its name: never.
        let folder = std::env::temp_dir().join(format!("nobi-programs-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::copy("/bin/sleep", folder.join("claude")).unwrap();
        crate::sys::wait_until_it_can_run(&folder.join("claude"));
        let it = in_the_background(&format!("exec {} 300", folder.join("claude").display()));
        assert_eq!(it.kind, tool("claude"));
        assert_eq!(quit(number_of(&Row::Job { pid: it.pid, began: it.began })), End::No);
        assert!(crate::pulse::alive(it.pid));
        tell_to_end(&[it]);
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
