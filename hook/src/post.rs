//! What the user writes to a Claude Code session that waits.
//!
//! A session at work hears the user through its hooks (`words.rs`). One that waits runs none: there Nobi's
//! mod, which Claude Code itself loads (`src-tauri/src/claude_mod/register.js`), starts this once for the
//! session, `nobi-hook words <session>`. Every message Nobi has for it is printed as a line of JSON, which the
//! mod submits as the user's words, and `nobi-hook words <session> <n> took` tells Nobi what came of one.
//!
//! It goes with whoever started it. A session that is closed, killed or loaded anew leaves nothing behind: one
//! thread looks after that (`until_alone`) while the other waits for Nobi. With Nobi closed it looks every few
//! seconds whether it is there again, and says nothing; it ends if the mod is gone by then, as it is when Nobi
//! was uninstalled.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};

use crate::os;

/// How often a Nobi that is closed is looked for.
const AGAIN: Duration = Duration::from_secs(3);
/// How often this looks whether anybody is left to print for. Mostly it hears of it at once.
#[cfg(unix)]
const LOOK: Duration = Duration::from_secs(5);
#[cfg(windows)]
const LOOK: Duration = Duration::from_secs(60);
/// What may have come of a message.
const CAME: [&str; 4] = ["took", "busy", "dropped", "filled"];

pub fn run(args: &[String]) {
    match args {
        [session] if is_session(session) => listen(session),
        [session, number, came] if is_session(session) && CAME.contains(&came.as_str()) => {
            if let Ok(number) = number.parse() {
                report(session, number, came);
            }
        }
        _ => {}
    }
}

fn is_session(id: &str) -> bool {
    (1..=100).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_".contains(&b))
}

/// What Nobi is told: who listens, or what came of a message. The processes above say whose word it is.
fn letter(session: &str, above: &[(u32, String)], came: Option<(u64, &str)>) -> String {
    let above: Vec<Value> = above.iter().map(|(pid, name)| json!({ "pid": pid, "name": name })).collect();
    let mut says = json!({ "hook_event_name": "Words", "session_id": session, "nobi_parents": above });
    if let Some((number, came)) = came {
        says["nobi_letter"] = json!({ "id": number, "came": came });
    }
    format!("{says}\n")
}

fn report(session: &str, number: u64, came: &str) {
    let says = letter(session, &os::ancestors(12), Some((number, came)));
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let _ = crate::talk(&says, false);
        let _ = tx.send(());
    });
    let _ = rx.recv_timeout(crate::FIRE_AND_FORGET_BUDGET);
}

fn listen(session: &str) {
    std::thread::spawn(|| {
        until_alone();
        std::process::exit(0);
    });
    let hello = letter(session, &os::ancestors(12), None);
    let started_by = the_mod();
    // Not in the project's folder for hours: Windows would let nobody delete or rename it.
    if let Some(own) = std::env::current_exe().ok().as_deref().and_then(Path::parent) {
        let _ = std::env::set_current_dir(own);
    }
    loop {
        let mut goes_on = true;
        if let Some(pipe) = os::connect() {
            crate::converse(pipe, &hello, |line| {
                goes_on = match read(&line, now_ms()) {
                    Line::Message(text) => print(&text),
                    Line::Over => false,
                    Line::Nothing => true,
                };
                goes_on
            });
        }
        if !goes_on || started_by.as_ref().is_some_and(|file| !file.exists()) {
            return;
        }
        std::thread::sleep(AGAIN);
    }
}

/// The mod this belongs to, in the folder beside this program's own (`src-tauri/src/claude_mod.rs`), if it is there.
fn the_mod() -> Option<PathBuf> {
    let program = std::env::current_exe().ok()?;
    let file = program.parent()?.parent()?.join("claude-mod/nobi/hooks/register.js");
    file.is_file().then_some(file)
}

#[derive(Debug, PartialEq)]
enum Line {
    /// For the mod, as it is printed.
    Message(String),
    /// Nobi has a newer one of these for the session, or wants none any more.
    Over,
    Nothing,
}

/// A line of Nobi's. A message whose time is over (this computer slept) stays unsaid: Nobi has told the
/// user so, and it would come twice.
fn read(line: &str, now: u64) -> Line {
    let Ok(says) = serde_json::from_str::<Value>(line) else { return Line::Nothing };
    if says["over"] == true {
        return Line::Over;
    }
    match (says["say"].as_str(), says["id"].as_u64(), says["until"].as_u64()) {
        (Some(text), Some(id), Some(until)) if until > now => {
            Line::Message(json!({ "say": text, "id": id, "until": until }).to_string())
        }
        _ => Line::Nothing,
    }
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |since| since.as_millis() as u64)
}

/// Prints a line, whole; false when nobody reads any more.
fn print(line: &str) -> bool {
    let mut out = std::io::stdout().lock();
    out.write_all(format!("{line}\n").as_bytes()).and_then(|()| out.flush()).is_ok()
}

/// Returns when there is nobody left to print for: whoever started this has ended, or reads no more.
#[cfg(unix)]
fn until_alone() {
    let boss = unsafe { libc::getppid() };
    loop {
        // Only whether the other side is closed. Linux says so unasked, macOS to who asks for it.
        let mut out = libc::pollfd { fd: 1, events: libc::POLLHUP, revents: 0 };
        let said = unsafe { libc::poll(&mut out, 1, LOOK.as_millis() as libc::c_int) };
        if said > 0 && out.revents & (libc::POLLHUP | libc::POLLERR | libc::POLLNVAL) != 0 {
            return;
        }
        if unsafe { libc::getppid() } != boss {
            return;
        }
        if said != 0 {
            // Something else, or a signal: no reason to ask without a pause.
            std::thread::sleep(LOOK);
        }
    }
}

/// The same. Whether a pipe is still read can't be asked on Windows, only tried: with an empty line, now and then.
#[cfg(windows)]
fn until_alone() {
    use windows::Win32::Foundation::WAIT_TIMEOUT;
    use windows::Win32::System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE};

    let Some((boss, _)) = os::ancestors(1).into_iter().next() else { return };
    let Ok(boss) = (unsafe { OpenProcess(PROCESS_SYNCHRONIZE, false, boss) }) else { return };
    while unsafe { WaitForSingleObject(boss, LOOK.as_millis() as u32) } == WAIT_TIMEOUT && print("") {}
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nobi_hears_who_listens_and_what_came_of_a_message() {
        let above = [(77, "claude".to_string()), (9, "zsh".to_string())];
        let says: Value = serde_json::from_str(&letter("a-1", &above, None)).unwrap();
        assert_eq!((&says["hook_event_name"], &says["session_id"]), (&json!("Words"), &json!("a-1")));
        assert_eq!(says["nobi_parents"], json!([{ "pid": 77, "name": "claude" }, { "pid": 9, "name": "zsh" }]));
        assert!(says.get("nobi_letter").is_none());
        let line = letter("a-1", &above, Some((7, "took")));
        assert!(line.ends_with("}\n") && line.lines().count() == 1);
        let says: Value = serde_json::from_str(&line).unwrap();
        assert_eq!(says["nobi_letter"], json!({ "id": 7, "came": "took" }));
    }

    #[test]
    fn only_a_message_in_its_time_is_printed_and_nothing_else_of_what_came() {
        let line = r#"{"say":"use pnpm\nnot npm","id":3,"until":2000,"more":"x"}"#;
        let Line::Message(printed) = read(line, 1999) else { panic!() };
        let says: Value = serde_json::from_str(&printed).unwrap();
        assert_eq!(says, json!({ "say": "use pnpm\nnot npm", "id": 3, "until": 2000 }));
        assert_eq!(printed.lines().count(), 1);
        assert_eq!(read(line, 2000), Line::Nothing, "Nobi has said by now that it didn't go");
        assert_eq!(read(r#"{"over":true}"#, 0), Line::Over);
        for nothing in ["", "hello", "[]", r#"{"say":"x"}"#, r#"{"say":4,"id":1,"until":9}"#, r#"{"over":"yes"}"#] {
            assert_eq!(read(nothing, 0), Line::Nothing, "{nothing}");
        }
    }

    #[test]
    fn a_session_is_named_as_agents_name_theirs() {
        assert!(is_session("0fc2a7c4-1111-4111-8111-111111111111") && is_session("ses_4a"));
        assert!(!is_session("") && !is_session("a b") && !is_session("../x") && !is_session(&"a".repeat(101)));
    }
}
