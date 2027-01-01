//! Where a Codex session really runs.
//!
//! Codex has one process in the background run the hooks of all its sessions
//! (`codex app-server … --managed-daemon`, since 0.160). So what the relay reads from its
//! surroundings — the processes above it, the pane, the window — is the place of the terminal
//! that happened to start that process, and that may be closed by now. A session's own terminal
//! is the one with a `codex` at work on its folder. Where there is none, or several, nobody can
//! tell, and no window is better than somebody else's.
//!
//! That process has its good side: through it a message reaches a session that waits for its
//! user, whatever terminal it is in (`queue`).

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, OnceLock, PoisonError};
use std::time::Duration;

use serde_json::{Map, Value};
use sysinfo::{Pid, Process, ProcessesToUpdate, System, UpdateKind};

use crate::far::Here;
use crate::surroundings::{self, names};

/// Which process runs the hooks of a session, where that is the one that serves them all.
fn served() -> MutexGuard<'static, HashMap<String, u32>> {
    static SERVED: OnceLock<Mutex<HashMap<String, u32>>> = OnceLock::new();
    SERVED.get_or_init(Mutex::default).lock().unwrap_or_else(PoisonError::into_inner)
}

/// More sessions than anybody runs at once.
const MOST: usize = 64;

pub fn forget(session: &str) {
    served().remove(session);
}

/// A `codex` a user works with.
#[derive(Debug, PartialEq)]
struct Client {
    pid: u32,
    args: Vec<String>,
    folder: PathBuf,
}

impl Client {
    /// The folder it works on: its own, unless it was told another one.
    fn works_on(&self) -> PathBuf {
        let mut args = self.args.iter();
        while let Some(arg) = args.next() {
            let told = match arg.as_str() {
                "-C" | "--cd" => args.next().map(String::as_str),
                _ => arg.strip_prefix("--cd="),
            };
            if let Some(told) = told {
                return self.folder.join(told);
            }
        }
        self.folder.clone()
    }
}

fn is_codex(name: &str) -> bool {
    let name = name.to_ascii_lowercase();
    // Its sandbox helper (`codex-linux-sandbox`) works on the same folder, and is nobody's terminal.
    matches!(name.as_str(), "codex" | "codex.exe") || name.starts_with("codex-x86") || name.starts_with("codex-a")
}

/// Whether this is the process that serves them all.
fn serves(args: &[String]) -> bool {
    args.iter().skip(1).any(|arg| arg == "app-server")
}

/// The same of any process, by its name and arguments: it, and what keeps it up to date.
pub fn serves_all(name: &str, args: &[String]) -> bool {
    is_codex(name) && serves(args)
}

fn same_folder(a: &Path, b: &Path) -> bool {
    let real = |p: &Path| std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
    a == b || real(a) == real(b)
}

/// The one of `clients` that shows `session`: the one started with its id, else the only one on its folder.
fn which<'a>(clients: &'a [Client], session: &str, cwd: &Path) -> Option<&'a Client> {
    let only = |fits: &dyn Fn(&Client) -> bool| {
        let mut fitting = clients.iter().filter(|c| fits(c));
        fitting.next().filter(|_| fitting.next().is_none())
    };
    only(&|c| !session.is_empty() && c.args.iter().any(|arg| arg == session))
        .or_else(|| only(&|c| same_folder(&c.works_on(), cwd)))
}

fn args_of(process: &Process) -> Vec<String> {
    process.cmd().iter().map(|arg| arg.to_string_lossy().into_owned()).collect()
}

/// Every `codex` that runs, looked at closely.
fn look() -> Option<(System, Vec<Pid>)> {
    let mut system = System::new().ok()?;
    system.refresh_processes_specifics(ProcessesToUpdate::All, true, names());
    let all: Vec<Pid> =
        system.processes().values().filter(|p| is_codex(&p.name().to_string_lossy())).map(Process::pid).collect();
    let closer = names().with_cmd(UpdateKind::Always).with_cwd(UpdateKind::Always).with_environ(UpdateKind::Always);
    system.refresh_processes_specifics(ProcessesToUpdate::Some(&all), false, closer);
    Some((system, all))
}

/// Whether there is a process that serves this session, and could take a message for it.
pub fn takes(session: &str) -> bool {
    served().contains_key(session)
}

/// Hands `text` to a session that waits for its user, by Codex's own command: it goes to that
/// session, not to a place on the screen. False where this Codex has no such command, or no
/// process that would take the message on at once.
pub fn queue(session: &Here, text: &str) -> bool {
    if session.is_empty() || !session.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return false;
    }
    let Some(pid) = served().get(&**session).map(|pid| Pid::from_u32(*pid)) else { return false };
    let Ok(mut system) = System::new() else { return false };
    let closer = names().with_cmd(UpdateKind::Always).with_exe(UpdateKind::Always).with_environ(UpdateKind::Always);
    system.refresh_processes_specifics(ProcessesToUpdate::Some(&[pid]), true, closer);
    // Its number may be another program's by now.
    let serving = system.process(pid).filter(|p| serves(&args_of(p)));
    let Some((serving, exe)) = serving.and_then(|p| Some((p, p.exe()?))) else { return false };
    let mut cmd = crate::sys::command(exe);
    cmd.args(["queue".to_string(), format!("--thread={session}"), format!("--message={text}")]);
    // The one it serves, also where that isn't the usual folder.
    for name in ["HOME", "CODEX_HOME"] {
        if let Some(value) = surroundings::var(serving, name) {
            cmd.env(name, value);
        }
    }
    crate::jump::run(cmd, Duration::from_secs(5)).is_some()
}

/// What an event of Codex should say about where its session is, in the relay's fields; None where
/// the relay's own word holds. Reads the process list: not for a thread that others wait for.
pub fn whereabouts(above: &[(u32, String)], session: &str, cwd: &str) -> Option<Map<String, Value>> {
    let near: Vec<Pid> = above.iter().filter(|(_, name)| is_codex(name)).map(|(pid, _)| Pid::from_u32(*pid)).collect();
    if near.is_empty() {
        return None;
    }
    let mut system = System::new().ok()?;
    system.refresh_processes_specifics(ProcessesToUpdate::Some(&near), true, names().with_cmd(UpdateKind::Always));
    let serving = near.iter().filter_map(|pid| system.process(*pid)).find(|p| serves(&args_of(p)))?;
    {
        let mut served = served();
        if served.len() < MOST || served.contains_key(session) {
            served.insert(session.to_string(), serving.pid().as_u32());
        }
    }
    let (system, all) = look()?;
    let clients: Vec<Client> = all
        .iter()
        .filter_map(|pid| system.process(*pid))
        // One that a `codex` started is part of that one.
        .filter(|p| p.parent().is_none_or(|parent| !all.contains(&parent)))
        .filter_map(|p| Some(Client { pid: p.pid().as_u32(), args: args_of(p), folder: p.cwd()?.to_path_buf() }))
        .filter(|c| !serves(&c.args))
        .collect();

    let of = which(&clients, session, Path::new(cwd)).and_then(|c| system.process(Pid::from_u32(c.pid)));
    Some(surroundings::of(&system, of))
}

/// Puts `says` in the place of what the relay said.
pub fn correct(payload: &mut Value, says: Map<String, Value>) {
    let Some(fields) = payload.as_object_mut() else { return };
    fields.remove("nobi_parents");
    fields.remove("nobi_place");
    fields.extend(says);
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn client(pid: u32, args: &[&str], folder: &str) -> Client {
        Client { pid, args: args.iter().map(ToString::to_string).collect(), folder: folder.into() }
    }

    #[test]
    fn a_session_is_in_the_terminal_that_works_on_its_folder() {
        let clients = [
            client(1, &["codex"], "/w/shop"),
            client(2, &["codex", "--cd", "bank", "-m", "gpt"], "/w"),
            client(3, &["codex", "resume", "0199-aa"], "/w/shop"),
            client(4, &["codex"], "/w/api"),
        ];
        let pid = |session: &str, cwd: &str| which(&clients, session, Path::new(cwd)).map(|c| c.pid);
        assert_eq!(pid("x", "/w/api"), Some(4));
        assert_eq!(pid("x", "/w/bank"), Some(2), "told another folder");
        assert_eq!(pid("0199-aa", "/w/shop"), Some(3), "started with its id");
        assert_eq!(pid("x", "/w/shop"), None, "either of two");
        assert_eq!(pid("x", "/w"), None);
        assert_eq!(pid("", "/w/none"), None);
    }

    #[test]
    fn only_the_process_that_serves_them_all_is_passed_over() {
        let args = |line: &str| line.split(' ').map(String::from).collect::<Vec<_>>();
        assert!(serves(&args("/x/codex app-server --listen unix:// --managed-daemon")));
        assert!(serves_all("codex", &args("/x/codex app-server daemon pid-update-loop")), "stays behind like it");
        assert!(!serves_all("node", &args("node server.js app-server")), "somebody's own");
        assert!(!serves(&args("codex resume")));
        assert!(!serves(&args("app-server")), "its own name says nothing");
        for name in ["codex", "Codex.exe", "codex-x86_64-un", "codex-aarch64-a"] {
            assert!(is_codex(name), "{name}");
        }
        for name in ["codex-linux-san", "node", "codexium", ""] {
            assert!(!is_codex(name), "{name}");
        }
    }

    #[test]
    fn what_the_relay_said_goes_and_the_rest_stays() {
        let mut event = json!({
            "session_id": "s", "term_program": "tmux", "wt_session": "", "nobi_place": { "TMUX_PANE": "%0" },
            "nobi_parents": [{ "pid": 9, "name": "codex" }],
        });
        correct(&mut event, Map::from_iter([("term_program".into(), json!(""))]));
        assert_eq!(event, json!({ "session_id": "s", "term_program": "", "wt_session": "" }));
    }

    /// Beside real sessions: `NOBI_CODEX="pid of the serving process|session|folder|message"`.
    #[test]
    #[ignore]
    fn with_a_real_codex() {
        let told = std::env::var("NOBI_CODEX").unwrap();
        let [pid, session, folder, message] = told.splitn(4, '|').collect::<Vec<_>>()[..] else { panic!("{told}") };
        let says = whereabouts(&[(pid.parse().unwrap(), "codex".into())], session, folder);
        println!("{}", serde_json::to_string_pretty(&says).unwrap());
        if !message.is_empty() {
            println!("queued: {}", queue(&session.into(), message));
        }
    }

    /// Any process but the serving one keeps the relay's word.
    #[test]
    fn without_a_serving_process_the_relays_word_holds() {
        assert!(whereabouts(&[(std::process::id(), "codex".into())], "s", "/").is_none());
        assert!(whereabouts(&[], "s", "/").is_none());
    }
}
