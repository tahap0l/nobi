// What Claude Code itself says about its sessions.
//
// Hooks tell what happens, not all of what ends: a question answered in the
// terminal, Escape, a terminal that was closed by force. Claude Code keeps a small
// file per running session, `<its folder>/sessions/<pid>.json`, with the state it
// shows in its own list: `busy`, `waiting` (for a person) or `idle`. The relay says
// which file is a session's (`nobi_pulse`), and this reads it while the session is
// at work and tells the island what changed.
//
// Read here: `status`, `sessionId`, and the process number in the file's name.
// Nothing is written, nothing is kept, and a Claude Code without such a file is
// shown as it was before. It is a file of Claude Code's own that no document
// promises, so all it may do is correct what the island shows: it never answers,
// allows or refuses anything.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};

use crate::island::WINDOW_LABEL;

/// What the island is told.
pub const EVENT: &str = "session-pulse";

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Says {
    Busy,
    /// It asks, and somebody has to answer it.
    Waiting,
    Idle,
    /// Its process is no more.
    Gone,
}

/// How soon a file is looked at again: often while somebody is asked, seldom
/// while nothing goes on (only its end is of interest then).
fn pace(says: Says) -> Duration {
    match says {
        Says::Waiting => Duration::from_millis(500),
        Says::Busy => Duration::from_millis(1200),
        Says::Idle | Says::Gone => Duration::from_secs(12),
    }
}

/// A change is looked at again this soon, and counts once it has stood for a few looks.
const AGAIN: Duration = Duration::from_millis(300);
/// Looks before a session that was never seen at work since its last prompt counts as
/// idle: a slow hook of the user's holds the turn up before it begins.
const NEVER_BEGAN: u32 = 15;
/// More sessions than anybody runs at once.
const MOST: usize = 64;
/// The file is a few hundred bytes.
const MOST_BYTES: u64 = 64 * 1024;

struct Watched {
    file: PathBuf,
    pid: u32,
    /// What it was last taken to say.
    told: Option<Says>,
    /// Something else, and how many looks it has stood for.
    seen: Option<(Says, u32)>,
    /// Seen at work since the last prompt.
    began: bool,
    next: Instant,
}

impl Watched {
    fn new(file: PathBuf, pid: u32, now: Instant) -> Self {
        Watched { file, pid, told: None, seen: None, began: false, next: now }
    }

    /// Takes one look in and says what the island should hear of, if anything.
    fn look(&mut self, says: Option<Says>, now: Instant) -> Option<Says> {
        let Some(says) = says else {
            // Written at this moment, or another session's by now.
            self.next = now + pace(self.told.unwrap_or(Says::Busy));
            return None;
        };
        if self.told == Some(says) {
            self.seen = None;
            self.next = now + pace(says);
            return None;
        }
        let stood = match self.seen {
            Some((last, n)) if last == says => n + 1,
            _ => 1,
        };
        let enough = match says {
            Says::Idle if self.began => 3,
            Says::Idle => NEVER_BEGAN,
            _ => 2,
        };
        if stood < enough {
            self.seen = Some((says, stood));
            self.next = now + AGAIN;
            return None;
        }
        let before = self.told.replace(says);
        self.seen = None;
        self.next = now + pace(says);
        match says {
            // At work is no news in itself, only that a question is settled.
            Says::Busy => {
                self.began = true;
                (before == Some(Says::Waiting)).then_some(says)
            }
            Says::Waiting => {
                self.began = true;
                Some(says)
            }
            Says::Idle => {
                self.began = false;
                Some(says)
            }
            Says::Gone => Some(says),
        }
    }
}

type Sessions = HashMap<String, Watched>;

static SESSIONS: Mutex<Option<Sessions>> = Mutex::new(None);
static NEWS: Condvar = Condvar::new();

fn sessions() -> MutexGuard<'static, Option<Sessions>> {
    SESSIONS.lock().unwrap_or_else(|e| e.into_inner())
}

/// The process a file is about, for a path that can only be one of Claude Code's:
/// `…/sessions/<pid>.json`.
pub(crate) fn pid_of(file: &Path) -> Option<u32> {
    let folder = file.parent()?.file_name()?;
    if !file.is_absolute() || folder != "sessions" || file.extension()? != "json" {
        return None;
    }
    let name = file.file_stem()?.to_str()?;
    if name.is_empty() || name.len() > 10 || !name.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    name.parse().ok().filter(|pid| *pid > 1)
}

/// Takes in where a session's file is, off the relay's event. The page has no use for it.
pub fn note(app: &AppHandle, payload: &mut Value) {
    let file = payload.as_object_mut().and_then(|fields| fields.remove("nobi_pulse"));
    let text = |key: &str| payload.get(key).and_then(Value::as_str).unwrap_or_default();
    let (session, event) = (text("session_id"), text("hook_event_name"));
    if session.is_empty() {
        return;
    }
    let named = file.as_ref().and_then(Value::as_str).map(PathBuf::from).and_then(|f| pid_of(&f).map(|pid| (f, pid)));
    let mut guard = sessions();
    let begins = event == "UserPromptSubmit";
    let now = Instant::now();
    let Some((file, pid)) = named else {
        // Anything it does is a reason to look, if it was thought to do nothing.
        if let Some(w) = guard.as_mut().and_then(|all| all.get_mut(session)) {
            if w.told == Some(Says::Idle) || begins {
                w.next = now;
                NEWS.notify_all();
            }
        }
        return;
    };
    let first = guard.is_none();
    let all = guard.get_or_insert_with(HashMap::new);
    // One process has one session at a time: `/clear` and `/resume` give it another.
    all.retain(|id, w| id == session || w.file != file);
    if all.len() >= MOST && !all.contains_key(session) {
        return;
    }
    let known = all.entry(session.to_string()).or_insert_with(|| Watched::new(file.clone(), pid, now));
    if known.file != file {
        *known = Watched::new(file, pid, now);
    }
    if begins {
        (known.told, known.seen, known.began) = (None, None, false);
    }
    known.next = known.next.min(now + AGAIN);
    drop(guard);
    if first {
        let app = app.clone();
        let _ = std::thread::Builder::new().name("nobi-pulse".into()).spawn(move || watch(&app));
    }
    NEWS.notify_all();
}

/// What the session was last taken to say of itself. None: it has no such file, or hasn't said
/// anything since its last prompt.
pub(crate) fn says(session: &str) -> Option<Says> {
    sessions().as_ref()?.get(session)?.told
}

/// Whether one of them asks something in its own window, and somebody has to answer it.
pub(crate) fn somebody_waits() -> bool {
    sessions().iter().flatten().any(|(_, watched)| watched.told == Some(Says::Waiting))
}

/// The session is over: nothing to look at any more.
pub fn forget(session: &str) {
    if let Some(all) = sessions().as_mut() {
        all.remove(session);
    }
}

fn watch(app: &AppHandle) {
    loop {
        let due = {
            let mut guard = sessions();
            loop {
                let now = Instant::now();
                let next = guard.as_ref().and_then(|all| all.values().map(|w| w.next).min());
                match next {
                    Some(at) if at <= now => break,
                    Some(at) => guard = NEWS.wait_timeout(guard, at - now).unwrap_or_else(|e| e.into_inner()).0,
                    None => guard = NEWS.wait(guard).unwrap_or_else(|e| e.into_inner()),
                }
            }
            let now = Instant::now();
            let all = guard.iter().flatten().filter(|(_, w)| w.next <= now);
            all.map(|(id, w)| (id.clone(), w.file.clone(), w.pid)).collect::<Vec<_>>()
        };
        // Nothing is locked while a disk is read.
        for (session, file, pid) in due {
            let says = read(&file, pid, &session);
            let news = {
                let mut guard = sessions();
                let Some(all) = guard.as_mut() else { continue };
                let Some(w) = all.get_mut(&session).filter(|w| w.file == file) else { continue };
                let news = w.look(says, Instant::now());
                if news == Some(Says::Gone) {
                    all.remove(&session);
                }
                news
            };
            if let Some(says) = news {
                crate::log::line(format!("a session's own word: {says:?}"));
                let _ = app.emit_to(WINDOW_LABEL, EVENT, json!({ "sessionId": session, "says": says }));
            }
        }
    }
}

/// All that a session's file says.
pub(crate) fn file(file: &Path) -> Option<Value> {
    let meta = std::fs::symlink_metadata(file).ok().filter(|m| m.is_file() && m.len() <= MOST_BYTES)?;
    let mut text = Vec::with_capacity(usize::try_from(meta.len()).unwrap_or(0));
    use std::io::Read as _;
    std::fs::File::open(file).ok()?.take(MOST_BYTES).read_to_end(&mut text).ok()?;
    serde_json::from_slice(&text).ok()
}

/// Claude Code says "waiting" of a dialog the user opened as well (`/config`, `/model`), while
/// nobody asks anything.
pub(crate) fn own_dialog(says: &Value) -> bool {
    says.get("waitingFor").and_then(Value::as_str) == Some("dialog open")
}

/// What the file says about `session`: nothing when it can't be read or is about another.
fn read(file: &Path, pid: u32, session: &str) -> Option<Says> {
    if !alive(pid) {
        return Some(Says::Gone);
    }
    let says = self::file(file)?;
    if says.get("sessionId").and_then(Value::as_str) != Some(session) {
        return None;
    }
    match says.get("status").and_then(Value::as_str)? {
        "busy" => Some(Says::Busy),
        "waiting" if !own_dialog(&says) => Some(Says::Waiting),
        // Its turn is over, and a command it left in the back goes on.
        "idle" | "shell" => Some(Says::Idle),
        _ => None,
    }
}

/// Whether there is a process with that number. When in doubt there is.
#[cfg(unix)]
pub(crate) fn alive(pid: u32) -> bool {
    // One that has ended keeps its number until whoever started it has asked how.
    #[cfg(target_os = "linux")]
    if std::fs::read_to_string(format!("/proc/{pid}/stat"))
        .is_ok_and(|stat| stat.rsplit_once(')').is_some_and(|(_, state)| state.trim_start().starts_with('Z')))
    {
        return false;
    }
    let Ok(pid) = libc::pid_t::try_from(pid) else { return true };
    // SAFETY: signal 0 only asks.
    unsafe { libc::kill(pid, 0) == 0 || std::io::Error::last_os_error().raw_os_error() != Some(libc::ESRCH) }
}

#[cfg(windows)]
pub(crate) fn alive(pid: u32) -> bool {
    use windows::Win32::Foundation::{CloseHandle, ERROR_INVALID_PARAMETER};
    use windows::Win32::System::Threading::{GetExitCodeProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
    /// `STILL_ACTIVE`: what the exit code of a running process reads as.
    const RUNNING: u32 = 259;
    // SAFETY: the handle is ours and closed here.
    unsafe {
        match OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            Ok(process) => {
                let mut code = 0;
                let known = GetExitCodeProcess(process, &mut code).is_ok();
                let _ = CloseHandle(process);
                !known || code == RUNNING
            }
            Err(e) => e.code() != ERROR_INVALID_PARAMETER.to_hresult(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// What the island hears while the file says `each` for that many looks.
    fn hears(w: &mut Watched, each: &[(Option<Says>, u32)]) -> Vec<Says> {
        let now = Instant::now();
        each.iter()
            .flat_map(|(says, n)| std::iter::repeat_n(*says, *n as usize))
            .filter_map(|s| w.look(s, now))
            .collect()
    }

    fn fresh() -> Watched {
        Watched::new(PathBuf::from("/x/sessions/77.json"), 77, Instant::now())
    }

    #[test]
    fn a_question_answered_in_the_terminal_and_escape_are_news() {
        let mut w = fresh();
        let (busy, waiting, idle) = (Some(Says::Busy), Some(Says::Waiting), Some(Says::Idle));
        assert_eq!(hears(&mut w, &[(busy, 5)]), [], "at work is what the hooks said");
        assert_eq!(hears(&mut w, &[(waiting, 1), (busy, 3)]), [], "a question a rule answered at once");
        assert_eq!(hears(&mut w, &[(waiting, 4)]), [Says::Waiting]);
        assert_eq!(hears(&mut w, &[(busy, 4)]), [Says::Busy], "answered there");
        assert_eq!(hears(&mut w, &[(idle, 2), (busy, 2)]), []);
        assert_eq!(hears(&mut w, &[(None, 2), (idle, 6)]), [Says::Idle], "once");
        assert_eq!(hears(&mut w, &[(Some(Says::Gone), 2)]), [Says::Gone]);
    }

    #[test]
    fn a_turn_that_is_slow_to_begin_is_not_over() {
        let mut w = fresh();
        let idle = Some(Says::Idle);
        assert_eq!(hears(&mut w, &[(idle, NEVER_BEGAN - 1), (Some(Says::Busy), 2)]), []);
        assert_eq!(hears(&mut w, &[(idle, 3)]), [Says::Idle]);
        let mut w = fresh();
        assert_eq!(hears(&mut w, &[(idle, NEVER_BEGAN)]), [Says::Idle], "Escape before it was seen at work");
    }

    #[test]
    fn it_looks_often_only_while_somebody_is_asked() {
        let mut w = fresh();
        let now = Instant::now();
        for (says, wait) in [(Says::Waiting, 500), (Says::Busy, 1200), (Says::Idle, 12_000)] {
            for _ in 0..3 {
                w.look(Some(says), now);
            }
            assert_eq!(w.next, now + Duration::from_millis(wait), "{says:?}");
        }
        w.look(Some(Says::Busy), now);
        assert_eq!(w.next, now + AGAIN, "a change is looked at again at once");
    }

    #[test]
    fn only_a_file_of_claude_codes_is_read() {
        for no in [
            "sessions/7.json",
            "/h/.claude/sessions/x7.json",
            "/h/.claude/sessions/7.txt",
            "/h/.claude/7.json",
            "/h/sessions/.json",
            "/h/sessions/1.json",
            "/h/sessions/99999999999.json",
        ] {
            assert_eq!(pid_of(Path::new(no)), None, "{no}");
        }
        if cfg!(unix) {
            assert_eq!(pid_of(Path::new("/h/.claude/sessions/4711.json")), Some(4711));
        } else {
            assert_eq!(pid_of(Path::new("C:\\h\\.claude\\sessions\\4711.json")), Some(4711));
        }
    }

    #[test]
    fn it_reads_the_session_it_is_about_and_sees_a_process_go() {
        let dir = std::env::temp_dir().join(format!("nobi-pulse-{}", std::process::id())).join("sessions");
        std::fs::create_dir_all(&dir).unwrap();
        let me = std::process::id();
        let file = dir.join(format!("{me}.json"));
        for (status, what, says) in [
            ("busy", None, Some(Says::Busy)),
            ("waiting", Some("permission prompt"), Some(Says::Waiting)),
            ("waiting", None, Some(Says::Waiting)),
            // `/config` and the like: the user's own, nobody is asked.
            ("waiting", Some("dialog open"), None),
            ("idle", None, Some(Says::Idle)),
            ("shell", None, Some(Says::Idle)),
            ("dreaming", None, None),
        ] {
            let text = json!({ "pid": me, "sessionId": "s", "status": status, "waitingFor": what }).to_string();
            std::fs::write(&file, text).unwrap();
            assert_eq!(read(&file, me, "s"), says, "{status} {what:?}");
            assert_eq!(read(&file, me, "another"), None);
        }
        std::fs::write(&file, "{ \"sessionId\": \"s\", \"sta").unwrap();
        assert_eq!(read(&file, me, "s"), None, "caught half written");
        std::fs::remove_dir_all(dir.parent().unwrap()).unwrap();
        assert_eq!(read(&file, me, "s"), None);
        let mut child = std::process::Command::new(std::env::current_exe().unwrap())
            .args(["--list"])
            .stdout(std::process::Stdio::null())
            .spawn()
            .unwrap();
        let pid = child.id();
        assert!(alive(std::process::id()));
        // Ended, and nobody has asked how yet.
        #[cfg(target_os = "linux")]
        while alive(pid) {
            std::thread::sleep(Duration::from_millis(5));
        }
        child.wait().unwrap();
        assert_eq!(read(&file, pid, "s"), Some(Says::Gone));
    }
}
