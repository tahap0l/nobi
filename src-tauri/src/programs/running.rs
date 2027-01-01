//! What a session left running: the commands and servers of its agent's that go on after a turn, with the ports they
//! wait at, and a way to end them.
//!
//! An agent that says what it has in the back is taken at its word, as Claude Code does it when a turn ends: of all that
//! runs below it only that is shown, for the servers it talks with (MCP) run there too. One that says nothing is told by
//! the mark that several put into all their commands: a variable with the session's number. The same mark finds what got
//! loose, a server that a command started with `nohup … &`: it is nobody's child any more, and the agent itself has
//! forgotten it. What an agent has in a tmux of its own is left out: the user may have opened windows there as well.
//!
//! It is looked at only while somebody has the session's page before them, or is told that its turn is over. What is
//! ended is ended politely, for the user's hand alone, and never an agent, Nobi, or what either lives in.

use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

use super::{agent_of, agents_in, arguments, here, is_nobodys_home, is_shell, line_of, number_of, over_soon};
use super::{parent_of, runs};
use super::{End, Kind, Process, Row, DEEPEST, LISTED, PATIENCE};
use crate::far::Here;
use crate::post::{self, Errand};

/// A command that the agent says it has in the back.
#[derive(Deserialize, Clone, Debug)]
pub struct Task {
    /// What the agent calls it.
    id: String,
    command: String,
}

/// A session that somebody looks at.
#[derive(Deserialize, Clone, Debug)]
pub struct Look {
    session: String,
    /// None from an agent that doesn't say.
    tasks: Option<Vec<Task>>,
    /// Its turn is over: whatever runs there now was left running.
    over: bool,
}

/// Something that goes on.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Left {
    /// Stands for its process; 0 where only the agent knows of it.
    id: u32,
    /// What the agent calls it, "" for what it doesn't know of.
    task: String,
    command: String,
    /// Those that `localhost` leads to, the smallest first.
    ports: Vec<u16>,
    /// When it began, ms since 1970; 0: nobody knows.
    since: u64,
    /// It can be ended from here.
    stop: bool,
}

/// More than any page shows.
const MOST: usize = 12;
/// A command that is over in a moment is nobody's left behind.
const YOUNG: u64 = 3_000;
/// Shorter than this a session's number could be somebody else's word by chance.
const SHORTEST: usize = 16;
/// As much of a command as fits.
const LONGEST: usize = 200;
/// What Codex shuts its commands in, by how the names begin: Linux cuts them after 15 letters.
const BOXES: [&str; 3] = ["codex-linux-san", "codex-windows-s", "codex-command-r"];
/// Tools keep these for their own next run: nobody asked for them, and they end by themselves.
const KEPT_BY_TOOLS: [&str; 12] = [
    "GradleDaemon",
    "KotlinCompileDaemon",
    "MSBuild",
    "VBCSCompiler",
    "adb",
    "bazel",
    "buck2d",
    "dmypy",
    "eslint_d",
    "prettierd",
    "sccache",
    "watchman",
];

/// When a process began, in ms since 1970. Each system counts in its own way.
fn since(began: u64) -> u64 {
    if cfg!(windows) {
        (began / 10_000).saturating_sub(11_644_473_600_000)
    } else {
        began * 1_000
    }
}

/// Something that a command can be: no window, nothing of the system's, not Nobi.
fn is_plain(process: &Process) -> bool {
    matches!(process.kind, Kind::Tool(_) | Kind::Shell(_) | Kind::Helper)
}

/// Who started whom, both ways.
struct Tree<'a> {
    by_pid: HashMap<u32, &'a Process>,
    children: HashMap<u32, Vec<&'a Process>>,
}

impl<'a> Tree<'a> {
    fn of(all: &'a [Process]) -> Self {
        let by_pid: HashMap<u32, &Process> = all.iter().map(|p| (p.pid, p)).collect();
        let mut children: HashMap<u32, Vec<&Process>> = HashMap::new();
        for process in all {
            if let Some(up) = parent_of(process, &by_pid) {
                children.entry(up.pid).or_default().push(process);
            }
        }
        for its in children.values_mut() {
            its.sort_by_key(|p| (p.began, p.pid));
        }
        Self { by_pid, children }
    }

    fn children(&self, pid: u32) -> &[&'a Process] {
        self.children.get(&pid).map_or(&[], Vec::as_slice)
    }

    /// `root` and all that it started, itself first.
    fn all_of(&self, root: &'a Process) -> Vec<&'a Process> {
        let mut found = vec![root];
        let (mut at, mut deep) = (0, HashMap::from([(root.pid, 0)]));
        while let Some(process) = found.get(at).copied() {
            at += 1;
            let depth = deep[&process.pid] + 1;
            for child in self.children(process.pid).iter().filter(|_| depth < DEEPEST) {
                if deep.insert(child.pid, depth).is_none() {
                    found.push(child);
                }
            }
        }
        found
    }

    /// Whether whoever started it is gone: what is left above it is the system.
    fn is_nobodys(&self, process: &Process) -> bool {
        parent_of(process, &self.by_pid).is_none_or(|up| up.pid == 1 || up.kind == Kind::System)
    }

    /// Whether `agent` is somewhere above, or a part of an agent right above it: the commands of a Codex are started by
    /// the server that all of its windows share.
    fn is_below(&self, process: &Process, agent: Option<u32>) -> bool {
        let above =
            agent.is_some_and(|agent| process.pid != agent && line_of(process.pid, &self.by_pid).contains(&agent));
        let by = parent_of(process, &self.by_pid).map(|up| &up.kind);
        above || matches!(by, Some(Kind::Tool(name)) if crate::found::is_agent(name))
    }
}

/// Which shell directly below the agent runs which of its tasks. Claude Code hands each command to a shell of its own,
/// in quotes among words of its own; where those can't be read (a PowerShell gets them encoded), as many shells as
/// tasks are taken for them in the order they began.
fn shells_of<'a>(shells: &[&'a Process], tasks: &[Task], args: &Asked) -> (Vec<(&'a Process, usize)>, Vec<usize>) {
    let mut shells = shells.to_vec();
    let (mut found, mut open) = (Vec::new(), Vec::new());
    for (n, task) in tasks.iter().enumerate() {
        let quoted = format!("'{}'", task.command.replace('\'', r#"'"'"'"#));
        let is_it = |shell: &&Process| args.args(shell.pid).iter().any(|arg| arg.contains(&quoted));
        match shells.iter().position(is_it).filter(|_| !task.command.is_empty()) {
            Some(at) => found.push((shells.remove(at), n)),
            None => open.push(n),
        }
    }
    if shells.len() == open.len() {
        found.extend(shells.drain(..).zip(open.drain(..)));
    }
    // It is over, where no shell is left that it could be.
    if shells.is_empty() {
        open.clear();
    }
    (found, open)
}

/// Whether a session's number can be a mark: an event may give any text for one, and `unix:path=/run/user/1000/bus`,
/// say, stands in every program of the user's.
fn is_mark(session: &str) -> bool {
    let plain = session.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
    plain && session.len() >= SHORTEST && session.bytes().any(|b| b.is_ascii_digit())
}

/// The first of each branch that bears the session's mark, beginning with the oldest: below the agent, and loose.
fn marked<'a>(all: &'a [Process], tree: &Tree<'a>, agent: Option<u32>, marks: &Asked) -> [Vec<&'a Process>; 2] {
    let mut first: Vec<&Process> = all.iter().filter(|p| marks.is_marked(p.pid)).collect();
    first.retain(|p| !parent_of(p, &tree.by_pid).is_some_and(|up| marks.is_marked(up.pid)));
    first.sort_by_key(|p| (p.began, p.pid));
    let (below, rest): (Vec<_>, Vec<_>) = first.into_iter().partition(|p| tree.is_below(p, agent));
    [below, rest.into_iter().filter(|p| tree.is_nobodys(p)).collect()]
}

/// What the system was asked about some processes: how they were started, and whether they bear a session's mark.
#[derive(Default)]
struct Asked(HashMap<u32, (Vec<String>, bool)>);

impl Asked {
    /// None of it is kept: what stands in an environment is nobody's business but its program's.
    fn of(pids: &[u32], session: &str) -> Self {
        let Ok(mut system) = System::new() else { return Self::default() };
        let pids: Vec<Pid> = pids.iter().copied().map(Pid::from_u32).collect();
        let wanted = ProcessRefreshKind::nothing().with_cmd(UpdateKind::Always).with_environ(UpdateKind::Always);
        system.refresh_processes_specifics(ProcessesToUpdate::Some(&pids), false, wanted.without_tasks());
        let of = |process: &sysinfo::Process| {
            let bears = |entry: &std::ffi::OsString| {
                entry.to_str().and_then(|entry| entry.split_once('=')).is_some_and(|(_, value)| value == session)
            };
            let marked = is_mark(session) && process.environ().iter().any(bears);
            (process.cmd().iter().map(|arg| arg.to_string_lossy().into_owned()).collect(), marked)
        };
        Self(system.processes().iter().map(|(pid, process)| (pid.as_u32(), of(process))).collect())
    }

    fn args(&self, pid: u32) -> &[String] {
        self.0.get(&pid).map_or(&[], |(args, _)| args)
    }

    fn is_marked(&self, pid: u32) -> bool {
        self.0.get(&pid).is_some_and(|(_, marked)| *marked)
    }
}

/// The box that an agent shuts a command in is a part of the command, though it may be the very program of the agent:
/// nobody is to take it for one. It is known by its name, or by standing right below an agent as a helper of its own;
/// an agent that a command started has a shell above it.
fn unbox(all: &mut [Process]) {
    let is_box =
        |p: &Process| matches!(&p.kind, Kind::Tool(name) if BOXES.iter().any(|the_box| name.starts_with(the_box)));
    for process in all.iter_mut().filter(|p| is_box(p)) {
        process.kind = Kind::Helper;
    }
    let by_pid: HashMap<u32, &Process> = all.iter().map(|p| (p.pid, p)).collect();
    let is_agent = |p: &Process| matches!(&p.kind, Kind::Tool(name) if crate::found::is_agent(name));
    let boxed = |p: &&Process| {
        let above: Vec<&Process> = line_of(p.pid, &by_pid).iter().skip(1).map(|pid| by_pid[pid]).collect();
        let helpers = above.iter().take_while(|up| up.kind == Kind::Helper).count();
        helpers > 0 && above.get(helpers).is_some_and(|up| is_agent(up))
    };
    let parts: HashSet<u32> = all.iter().filter(|p| is_agent(p)).filter(boxed).map(|p| p.pid).collect();
    for process in all.iter_mut().filter(|p| parts.contains(&p.pid)) {
        process.kind = Kind::Helper;
    }
}

/// What a shell, or a box around a command, is there for: the first thing it runs. Anything else is there for itself.
fn meant<'a>(root: &'a Process, tree: &Tree<'a>) -> &'a Process {
    let only_holds = |p: &Process| is_shell(p) || p.kind == Kind::Helper;
    let mut it = root;
    while let Some(next) = tree.children(it.pid).first().filter(|_| only_holds(it)) {
        it = next;
    }
    it
}

/// `python3 -m http.server 8000`: how a process was started, as somebody would have typed it.
fn typed(kind: &Kind, args: &[String]) -> String {
    let name = match kind {
        Kind::Tool(name) | Kind::Shell(name) => name.as_str(),
        _ => "",
    };
    let program = args.first().map_or(name, |first| first.rsplit(['/', '\\']).next().unwrap_or(first));
    let whole = std::iter::once(program).chain(args.iter().skip(1).map(String::as_str)).collect::<Vec<_>>().join(" ");
    // One whose line nobody would type goes by its name: a Java with all its options.
    if whole.chars().count() > 80 || whole.contains('\n') {
        return runs(name, args).unwrap_or_else(|| name.to_string());
    }
    whole
}

/// The first line of a command, as much of it as fits.
fn one_line(command: &str) -> String {
    let line = command.lines().map(str::trim).find(|line| !line.is_empty()).unwrap_or_default();
    let cut = line.char_indices().nth(LONGEST).map_or(line.len(), |(at, _)| at);
    let more = cut < line.len() || command.trim().lines().nth(1).is_some();
    format!("{}{}", &line[..cut], if more { " …" } else { "" })
}

/// What one session left running, among `all`.
fn look_at(look: &Look, all: &[Process], agents: &HashMap<u32, String>, sockets: &here::Listening) -> Vec<Left> {
    let tree = Tree::of(all);
    let agent = agent_of(&look.session).filter(|pid| tree.by_pid.contains_key(pid));
    let runs_errands = post::runs_errands(&look.session);
    let known = |n: &usize| look.tasks.as_deref().and_then(|tasks| tasks.get(*n));
    let shells: Vec<&Process> =
        agent.map_or(&[][..], |agent| tree.children(agent)).iter().copied().filter(|p| is_shell(p)).collect();
    // Whoever could be one of them is asked, and nobody else. A window or the system's own never is.
    let could = |p: &&Process| {
        let its_own =
            if look.tasks.is_some() { shells.iter().any(|s| s.pid == p.pid) } else { tree.is_below(p, agent) };
        is_plain(p) && Some(p.pid) != agent && (its_own || tree.is_nobodys(p))
    };
    let asked = Asked::of(&all.iter().filter(could).map(|p| p.pid).collect::<Vec<u32>>(), &look.session);

    let now = crate::audit::now_ms();
    let (mut found, mut unseen): (Vec<(&Process, Option<usize>)>, Vec<usize>) = (Vec::new(), Vec::new());
    if let Some(tasks) = &look.tasks {
        if agent.is_some() {
            let (its, rest) = shells_of(&shells, tasks, &asked);
            found.extend(its.into_iter().map(|(shell, n)| (shell, Some(n))));
            unseen = rest;
        } else {
            // It runs where Nobi can't look (a machine of its own, another computer): its word is all there is.
            unseen = (0..tasks.len()).collect();
        }
    }
    let [below, loose] = marked(all, &tree, agent, &asked);
    let ports_of = |root: &Process| {
        let mut ports: Vec<u16> = tree.all_of(root).iter().flat_map(|p| sockets.of(p.pid)).collect();
        ports.sort_unstable();
        ports.dedup();
        ports
    };
    let settled = |p: &&Process| now.saturating_sub(since(p.began)) >= YOUNG;
    if look.tasks.is_none() {
        // In the middle of a turn it may be what the agent waits for, but nobody waits for a server.
        let left = |p: &&Process| look.over || !ports_of(p).is_empty();
        found.extend(below.into_iter().filter(settled).filter(left).map(|p| (p, None)));
    }
    let of_a_tool = |p: &Process| {
        let mut its = asked.args(p.pid).iter().flat_map(|arg| arg.split(|c: char| !c.is_alphanumeric() && c != '_'));
        its.any(|word| KEPT_BY_TOOLS.contains(&word))
    };
    found.extend(loose.into_iter().filter(settled).filter(|p| !of_a_tool(p)).map(|p| (p, None)));

    let rows = found.into_iter().map(|(root, n)| {
        let task = n.as_ref().and_then(known);
        let its = tree.all_of(root);
        let free = !its.iter().any(|p| p.kind == Kind::Nobi)
            && is_nobodys_home(&its.iter().map(|p| p.pid).collect(), all, agents);
        let command = task.map(|task| one_line(&task.command)).filter(|command| !command.is_empty());
        Left {
            id: number_of(&Row::Job { pid: root.pid, began: root.began }),
            task: task.map(|task| task.id.clone()).unwrap_or_default(),
            command: command.unwrap_or_else(|| {
                let it = meant(root, &tree);
                one_line(&typed(&it.kind, &arguments(it.pid)))
            }),
            ports: ports_of(root),
            since: since(root.began),
            stop: free && (cfg!(unix) || task.is_some() && runs_errands),
        }
    });
    let mut rows: Vec<Left> = rows.collect();
    rows.extend(unseen.iter().filter_map(known).map(|task| Left {
        id: 0,
        task: task.id.clone(),
        command: one_line(&task.command),
        ports: Vec::new(),
        since: 0,
        stop: runs_errands,
    }));
    rows.truncate(MOST);
    rows
}

/// Kept from one look to the next, as it knows most of the programs by then.
static READER: Mutex<Option<(here::Reader, Instant)>> = Mutex::new(None);

/// Lets go of it once nobody has looked for so long. True when there is nothing left to let go of.
pub(super) fn forget_after(long: Duration) -> bool {
    let mut reader = READER.lock().unwrap_or_else(PoisonError::into_inner);
    if reader.as_ref().is_some_and(|(_, at)| at.elapsed() >= long) {
        *reader = None;
    }
    reader.is_none()
}

/// All that runs, and which of it are agents.
fn everything() -> Option<(Vec<Process>, HashMap<u32, String>)> {
    over_soon();
    let mut reader = READER.lock().unwrap_or_else(PoisonError::into_inner);
    if reader.is_none() {
        *reader = here::Reader::new().map(|new| (new, Instant::now()));
    }
    let (reader, at) = reader.as_mut()?;
    *at = Instant::now();
    let mut all = reader.read();
    let agents = agents_in(&all);
    unbox(&mut all);
    Some((all, agents))
}

/// Somebody looks at these sessions: what each of them left running. Those at work are asked as well how full their
/// context is by now, and that comes in by itself.
#[tauri::command]
pub async fn sessions_left(sessions: Vec<Look>) -> Vec<Vec<Left>> {
    let looked = tauri::async_runtime::spawn_blocking(move || {
        post::ask_for_figures(sessions.iter().map(|look| look.session.as_str()));
        let Some((all, agents)) = everything() else { return Vec::new() };
        let sockets = here::Listening::now();
        sessions.iter().map(|look| look_at(look, &all, &agents, &sockets)).collect()
    });
    looked.await.unwrap_or_default()
}

/// The processes that `id` stands for on this session's page, if they still are what the session left running.
fn again(session: &str, id: u32) -> Option<Vec<Process>> {
    let row = LISTED.lock().unwrap_or_else(PoisonError::into_inner).iter().find(|(known, _)| *known == id)?.1.clone();
    let Row::Job { pid, began } = row else { return None };
    let (all, agents) = everything()?;
    let tree = Tree::of(&all);
    let root = tree.by_pid.get(&pid).copied().filter(|p| p.began == began);
    let Some(root) = root else { return Some(Vec::new()) };
    let agent = agent_of(session).filter(|agent| *agent != pid);
    let its_own = agent.is_some_and(|agent| line_of(pid, &tree.by_pid).contains(&agent))
        || Asked::of(&[pid], session).is_marked(pid);
    let its: Vec<Process> = tree.all_of(root).into_iter().cloned().collect();
    let pids: HashSet<u32> = its.iter().map(|p| p.pid).collect();
    let free = is_plain(root) && !its.iter().any(|p| p.kind == Kind::Nobi) && is_nobodys_home(&pids, &all, &agents);
    (its_own && free).then_some(its)
}

/// Opens what listens at that port in the browser; false when nothing of it does any more.
#[tauri::command]
pub async fn session_left_open(session: Here, id: u32, port: u16) -> bool {
    let opened = tauri::async_runtime::spawn_blocking(move || {
        let sockets = here::Listening::now();
        let there = again(&session, id).is_some_and(|its| its.iter().any(|p| sockets.of(p.pid).contains(&port)));
        there && crate::sys::open_url(&format!("http://localhost:{port}/"))
    });
    opened.await.unwrap_or(false)
}

/// Ends something that a session left running, and waits for what comes of it. Claude Code is asked to end what it
/// knows of: told by a signal it would take that for a failure, and begin a turn about it.
#[tauri::command]
pub async fn session_left_stop(session: Here, id: u32, task: String) -> End {
    let whose = session.clone();
    let its = tauri::async_runtime::spawn_blocking(move || again(&whose, id)).await.ok().flatten();
    let named = !task.is_empty() && (id == 0 || its.is_some());
    let asked = named && post::ask(&session, Errand::Stop(&task)).await == post::Came::Took;
    let Some(its) = its else { return if asked { End::Gone } else { End::No } };
    tauri::async_runtime::spawn_blocking(move || end(&its, asked)).await.unwrap_or(End::No)
}

/// `asked`: they have been, in their agent's own way, which has a moment before the signal comes.
fn end(its: &[Process], asked: bool) -> End {
    const A_MOMENT: Duration = Duration::from_secs(2);
    let begun = Instant::now();
    let mut told = false;
    loop {
        let left: Vec<Process> = its.iter().filter(|p| crate::pulse::alive(p.pid)).cloned().collect();
        if left.is_empty() {
            return End::Gone;
        }
        if !told && (!asked || begun.elapsed() >= A_MOMENT) {
            told = true;
            // Some seconds have gone by since they were looked up: a number may be somebody else's by now.
            let Some((now, _)) = everything() else { return End::No };
            let still: Vec<Process> =
                left.into_iter().filter(|p| now.iter().any(|n| (n.pid, n.began) == (p.pid, p.began))).collect();
            if still.is_empty() {
                return End::Gone;
            }
            if !tell(&still) {
                return End::No;
            }
        }
        if begun.elapsed() >= PATIENCE {
            return End::Asks;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

#[cfg(unix)]
fn tell(its: &[Process]) -> bool {
    super::tell_to_end(its)
}

/// For what has no window there is nothing but force here.
#[cfg(windows)]
fn tell(_: &[Process]) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::super::ONE_BY_ONE;
    #[cfg(unix)]
    use super::super::{left, runs_as};
    use super::*;

    fn tool(name: &str) -> Kind {
        Kind::Tool(name.into())
    }

    fn shell() -> Kind {
        Kind::Shell("bash".into())
    }

    fn process(pid: u32, parent: u32, kind: Kind) -> Process {
        Process { pid, parent, began: 1_000 + u64::from(pid), spent: 0, memory: 0, kind }
    }

    /// As Claude Code hands a command to a shell of its own.
    fn wrapped(command: &str) -> Vec<String> {
        let quoted = command.replace('\'', r#"'"'"'"#);
        let words = format!("source /h/.claude/s.sh || true && eval '{quoted}' < /dev/null && pwd -P >| /tmp/c-1-cwd");
        vec!["/bin/bash".into(), "-c".into(), words]
    }

    fn words(line: &str) -> Vec<String> {
        line.split(' ').map(String::from).collect()
    }

    fn task(id: &str, command: &str) -> Task {
        Task { id: id.into(), command: command.into() }
    }

    #[test]
    fn a_shell_of_the_agent_s_is_known_by_the_command_it_was_given() {
        let all = [process(50, 1, tool("claude")), process(51, 50, shell()), process(53, 50, shell())];
        let shells: Vec<&Process> = all[1..].iter().collect();
        let asked =
            |first: Vec<String>, second: Vec<String>| Asked(HashMap::from([(51, (first, true)), (53, (second, true))]));
        let found = |tasks: &[Task], asked: &Asked| {
            let (found, open) = shells_of(&shells, tasks, asked);
            (found.into_iter().map(|(p, n)| (p.pid, n)).collect::<Vec<_>>(), open)
        };
        let watch = "tail -f x | grep --line-buffered 'it is'";
        let both = [task("b1", "npm run dev"), task("b2", watch)];
        let by_words = asked(wrapped(watch), wrapped("npm run dev"));
        assert_eq!(found(&both, &by_words), (vec![(53, 0), (51, 1)], vec![]));
        assert_eq!(found(&both[..1], &by_words), (vec![(53, 0)], vec![]), "a hook, or a server it talks with");
        // `npm run dev:api` isn't `npm run dev`.
        let other = asked(wrapped("npm run dev:api"), words("/bin/sh -c nobi-hook"));
        assert_eq!(found(&both[..1], &other), (vec![], vec![0]), "one of them may be it: the agent's word will do");
        let encoded = asked(words("pwsh -EncodedCommand bgBwAG0A"), words("pwsh -EncodedCommand dABhAGkA"));
        assert_eq!(found(&both, &encoded), (vec![(51, 0), (53, 1)], vec![]), "as many as there are tasks");
        assert_eq!(shells_of(&[], &both, &encoded).1, Vec::<usize>::new(), "both are over");
    }

    #[test]
    fn only_a_number_can_be_a_mark() {
        for number in ["0b3f9f3e-6f1c-4a5e-9d53-0f6a3c1b2d4e", "ses_4cXkq0r2ffeWb1", "T-0b3f9f3e-6f1c-4a5e"] {
            assert!(is_mark(number), "{number}");
        }
        for other in ["", "xterm-256color", "cinnamon-wayland", "/usr/bin/python3.13", "unix:path=/run/user/1000/bus"] {
            assert!(!is_mark(other), "{other}");
        }
    }

    #[test]
    fn what_bears_the_mark_is_found_below_the_agent_and_loose() {
        let mut all = vec![
            process(1, 0, tool("init")),
            process(2, 1, Kind::System),
            process(50, 30, tool("codex")),
            process(30, 1, Kind::App { home: "kitty".into(), name: "kitty".into() }),
            process(60, 50, shell()),
            process(61, 60, tool("node")),
            process(62, 50, tool("mcp-server")),
            process(70, 1, tool("python3")),
            process(71, 70, Kind::Helper),
            process(72, 2, tool("vite")),
            process(80, 1, Kind::App { home: "tmux".into(), name: "tmux".into() }),
            process(81, 80, tool("the user's own")),
            process(90, 1, tool("another's")),
            // The server that all windows of a Codex share, and a command of this session's.
            process(100, 1, tool("codex")),
            process(101, 100, tool("codex-linux-san")),
            process(102, 101, Kind::Helper),
            process(103, 102, tool("codex")),
            process(104, 103, tool("http.server")),
        ];
        unbox(&mut all);
        let marks = [60, 61, 70, 71, 72, 81, 101, 102, 103, 104].map(|pid| (pid, (Vec::new(), true)));
        let asked = Asked(marks.into_iter().chain([(62, (Vec::new(), false)), (90, (Vec::new(), false))]).collect());
        let tree = Tree::of(&all);
        let [below, loose] =
            marked(&all, &tree, Some(50), &asked).map(|its| its.iter().map(|p| p.pid).collect::<Vec<_>>());
        assert_eq!((below, loose), (vec![60, 101], vec![70, 72]));
        assert_eq!(
            [4, 14, 7].map(|n| meant(&all[n], &tree).pid),
            [61, 104, 70],
            "a box and a shell are there for what they run"
        );
        // It may be ended with its box, which is Codex itself; and the server of all windows may not.
        let free = |root: usize| {
            let its = tree.all_of(&all[root]).iter().map(|p| p.pid).collect();
            is_nobodys_home(&its, &all, &HashMap::from([(50, "s".to_string())]))
        };
        assert!(free(14) && !free(13) && free(4) && !free(2));
        let its = |root: usize| tree.all_of(&all[root]).iter().map(|p| p.pid).collect::<Vec<_>>();
        assert_eq!((its(2), its(7)), (vec![50, 60, 62, 61], vec![70, 71]));
        // An agent that is gone, or runs where Nobi can't look, has nothing below it but by its name.
        let [below, loose] = marked(&all, &tree, None, &asked).map(|its| its.iter().map(|p| p.pid).collect::<Vec<_>>());
        assert_eq!((below, loose), (vec![60, 101], vec![70, 72]));
    }

    /// As Codex 0.180 starts them where its window is its server as well: the box is one more of the same program, and has
    /// no name of its own.
    #[test]
    fn a_box_of_the_agent_s_own_program_is_no_agent() {
        let mut all = vec![
            process(50, 1, tool("codex")),
            process(51, 50, Kind::Helper),
            process(52, 51, Kind::Helper),
            process(53, 52, tool("codex")),
            process(54, 53, tool("python3")),
            // A command of the same session's that starts a Codex.
            process(60, 50, Kind::Helper),
            process(61, 60, tool("codex")),
            process(62, 61, shell()),
            process(63, 62, tool("codex")),
        ];
        unbox(&mut all);
        let tree = Tree::of(&all);
        assert_eq!([1, 5].map(|n| meant(&all[n], &tree).pid), [54, 63]);
        let free = |root: usize| {
            is_nobodys_home(&tree.all_of(&all[root]).iter().map(|p| p.pid).collect(), &all, &HashMap::new())
        };
        assert!(free(1) && !free(5) && !free(0));
    }

    #[test]
    fn it_is_called_what_somebody_would_have_typed() {
        let all = [
            process(60, 1, shell()),
            process(61, 60, tool("npm run dev")),
            process(62, 61, tool("node")),
            process(90, 1, shell()),
        ];
        let tree = Tree::of(&all);
        assert_eq!([0, 1, 3].map(|n| meant(&all[n], &tree).pid), [61, 61, 90], "a shell is there for what it runs");
        assert_eq!(typed(&tool("npm run dev"), &["npm run dev".into()]), "npm run dev");
        assert_eq!(
            typed(&tool("python3.12"), &words("/usr/bin/python3 -m http.server 8000")),
            "python3 -m http.server 8000"
        );
        assert_eq!(typed(&shell(), &["C:\\Git\\bin\\bash.exe".into(), "watch.sh".into()]), "bash.exe watch.sh");
        let options = "-Dsome.option=of-many ".repeat(9);
        let java = words(&format!("/opt/jdk/bin/java {}-jar /srv/games/paper.jar nogui", options));
        assert_eq!(typed(&tool("java"), &java), "paper.jar");
        assert_eq!(typed(&tool("vite"), &[]), "vite", "it doesn't say how it was started");
        assert_eq!(one_line("  cd api &&\n  npm run dev\n"), "cd api && …");
        assert_eq!(one_line("npm run dev\n"), "npm run dev");
        let long = one_line(&"ş".repeat(300));
        assert_eq!((long.chars().count(), long.ends_with(" …")), (LONGEST + 2, true));
        assert_eq!(one_line(" \n"), "");
    }

    #[test]
    fn a_port_of_this_very_program_is_found() {
        let (four, six) = (std::net::TcpListener::bind("127.0.0.1:0").unwrap(), std::net::TcpListener::bind("[::1]:0"));
        let ports = here::Listening::now().of(std::process::id());
        let port = |listens: &std::net::TcpListener| listens.local_addr().unwrap().port();
        assert!(ports.contains(&port(&four)), "{ports:?}");
        // A computer may have none of the new addresses.
        assert!(six.as_ref().map_or(true, |six| ports.contains(&port(six))), "{ports:?}");
        let (was, _) = (port(&four), drop(four));
        assert!(!here::Listening::now().of(std::process::id()).contains(&was), "it was closed");
    }

    #[test]
    fn a_process_says_when_it_began() {
        let me = std::process::id();
        let all = here::Reader::new().unwrap().read();
        let began = since(all.iter().find(|p| p.pid == me).unwrap().began);
        let ago = crate::audit::now_ms().saturating_sub(began);
        assert!(began > 1_700_000_000_000 && ago < 3_600_000, "{ago} ms ago");
    }

    /// Something that has a shell for an agent: it runs `command` as Claude Code would have, and goes on when that is
    /// over, until somebody waits for it.
    #[cfg(unix)]
    fn agent_with(session: &str, command: &str) -> std::process::Child {
        let words =
            wrapped(command)[2].replace("source /h/.claude/s.sh || true && ", "").replace("/tmp/c-1-cwd", "/dev/null");
        let mut agent = std::process::Command::new("/bin/sh");
        agent.args(["-c", r#"/bin/sh -c "$WORDS" & wait; read _ || true"#]).env("WORDS", words);
        let agent = agent.stdin(std::process::Stdio::piped()).stdout(std::process::Stdio::null());
        let agent = agent.env("THEIR_SESSION", session).spawn().unwrap();
        runs_as(session, agent.id());
        agent
    }

    #[cfg(unix)]
    #[test]
    fn a_command_left_running_is_found_and_ends_when_asked() {
        let _alone = ONE_BY_ONE.blocking_lock();
        let session = format!("running-test-{}", std::process::id());
        let mut agent = agent_with(&session, "sleep 301 && echo 'done'");
        let look = |tasks: Option<Vec<Task>>| Look { session: session.clone(), tasks, over: true };
        let at = |look: &Look| {
            let (all, agents) = everything().unwrap();
            look_at(look, &all, &agents, &here::Listening::now())
        };
        let known = look(Some(vec![task("b1", "sleep 301 && echo 'done'"), task("b2", "npm run dev")]));
        let begun = Instant::now();
        while at(&known).len() != 1 && begun.elapsed() < Duration::from_secs(10) {
            std::thread::sleep(Duration::from_millis(50));
        }
        let rows = at(&known);
        let [row] = &rows[..] else { panic!("{rows:?}") };
        assert_eq!((row.task.as_str(), row.command.as_str(), row.stop), ("b1", "sleep 301 && echo 'done'", true));
        assert!(row.id != 0 && row.since > 0 && row.ports.is_empty());
        assert!(at(&look(Some(vec![]))).is_empty(), "the agent doesn't speak of it: a hook, or a server it talks with");
        // Neither another session's page nor a number nobody gave out ends anything.
        assert!(again("running-test-of-another", row.id).is_none() && again(&session, u32::MAX).is_none());
        let its = again(&session, row.id).unwrap();
        assert_eq!(its.len(), 2, "the shell, and what it runs");
        let of_another: Vec<Process> = its.iter().cloned().map(|p| Process { began: p.began + 1, ..p }).collect();
        assert_eq!(end(&of_another, false), End::Gone, "who has the number now is told nothing");
        assert!(its.iter().all(|p| crate::pulse::alive(p.pid)));
        assert_eq!(end(&its, false), End::Gone);
        assert!(at(&known).is_empty());
        assert_eq!(again(&session, row.id).map(|its| its.len()), Some(0));
        assert!(agent.wait().unwrap().success(), "and nobody else was told anything");
        left(&session);
    }

    /// macOS keeps the environment of its own programs to itself, and there is nothing else to try this with.
    #[cfg(target_os = "linux")]
    #[test]
    fn what_got_loose_is_found_by_its_mark() {
        let _alone = ONE_BY_ONE.blocking_lock();
        let session = format!("running-loose-{}", std::process::id());
        let begun = std::process::Command::new("sh")
            .args(["-c", "exec 3>&1; (nohup sleep 302 >/dev/null 2>&1 3>&- & echo $! >&3)"])
            .env("THEIR_SESSION", &session)
            .output();
        let pid: u32 = String::from_utf8(begun.unwrap().stdout).unwrap().trim().parse().unwrap();
        let look = |tasks| Look { session: session.clone(), tasks, over: false };
        let at = |look: &Look| {
            let (all, agents) = everything().unwrap();
            look_at(look, &all, &agents, &here::Listening::now())
        };
        assert!(at(&look(None)).is_empty(), "it may be over in a moment");
        std::thread::sleep(Duration::from_millis(YOUNG + 1_100));
        let rows = at(&look(Some(vec![])));
        let [row] = &rows[..] else { panic!("{rows:?}") };
        assert_eq!((row.task.as_str(), row.command.as_str(), row.stop), ("", "sleep 302", true));
        let its = again(&session, row.id).unwrap();
        assert_eq!(its.iter().map(|p| p.pid).collect::<Vec<_>>(), [pid]);
        assert_eq!(end(&its, false), End::Gone);
    }

    #[test]
    fn an_agent_nobi_cannot_see_is_taken_at_its_word() {
        let _alone = ONE_BY_ONE.blocking_lock();
        let tasks = Some(vec![task("b7", "npm run dev")]);
        let look = Look { session: "running-nowhere-at-all".into(), tasks, over: true };
        let (all, agents) = everything().unwrap();
        let rows = look_at(&look, &all, &agents, &here::Listening::now());
        let word =
            Left { id: 0, task: "b7".into(), command: "npm run dev".into(), ports: vec![], since: 0, stop: false };
        assert_eq!(rows, [word]);
    }

    #[test]
    #[ignore = "a measurement: what looking costs here"]
    fn what_a_look_costs() {
        let look = Look { session: "running-nowhere-at-all".into(), tasks: None, over: true };
        for _ in 0..6 {
            let begun = Instant::now();
            let (all, agents) = everything().unwrap();
            let read = begun.elapsed();
            let rows = look_at(&look, &all, &agents, &here::Listening::now());
            println!(
                "{:>7.1?} for {} processes, {:>7.1?} in all, {} rows",
                read,
                all.len(),
                begun.elapsed(),
                rows.len()
            );
        }
    }
}
