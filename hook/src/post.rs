//! What the user writes to a Claude Code session that waits.
//!
//! A session at work hears the user through its hooks (`words.rs`). One that waits runs none: there Nobi's
//! mod, which Claude Code itself loads (`src-tauri/src/claude_mod/register.js`), starts this once for the
//! session, `nobi-hook words <session>`. Every message Nobi has for it is printed as a line of JSON, which the
//! mod submits as the user's words, and `nobi-hook words <session> <n> took` tells Nobi what came of one.
//!
//! The same way goes what else the user presses for on the session's page, and only Claude Code itself can do:
//! compact the conversation, and end a command it left running. And the mod says how full the context is, in the
//! figures Claude Code gives its own status line (`nobi-hook words <session> usage`, on the standard input).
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
/// Says which mod started this, by a number: what it can be asked for. One from before there was anything but
/// words says nothing.
const KNOWS: &str = "NOBI_MOD";

pub fn run(args: &[String]) {
    match args {
        [session] if is_id(session) => listen(session),
        [session, what] if is_id(session) && what == "usage" => usage(session),
        [session, number, came] if is_id(session) && CAME.contains(&came.as_str()) => {
            if let Ok(number) = number.parse() {
                report(session, number, came);
            }
        }
        _ => {}
    }
}

/// A session's id, or that of a command it left running.
fn is_id(id: &str) -> bool {
    (1..=100).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_".contains(&b))
}

/// What Nobi is told: who listens, or with `came` what became of a message. The processes above say whose word it is.
fn letter(session: &str, above: &[(u32, String)], came: Option<(u64, &str)>) -> Value {
    let above: Vec<Value> = above.iter().map(|(pid, name)| json!({ "pid": pid, "name": name })).collect();
    let mut says = json!({ "hook_event_name": "Words", "session_id": session, "nobi_parents": above });
    if let Some((number, came)) = came {
        says["nobi_letter"] = json!({ "id": number, "came": came });
    }
    says
}

fn report(session: &str, number: u64, came: &str) {
    send(format!("{}\n", letter(session, &os::ancestors(12), Some((number, came)))));
}

/// The figures of the session's status line, as the mod has them: they go to Nobi as that line's own do.
fn usage(session: &str) {
    let figures = crate::read_input().and_then(|raw| serde_json::from_slice::<Value>(&raw).ok());
    let Some(figures) = figures.filter(|figures| figures["session_id"] == session) else { return };
    let entrypoint = std::env::var("CLAUDE_CODE_ENTRYPOINT").unwrap_or_default();
    if let Some(line) = crate::status_payload(&figures, &entrypoint) {
        send(line);
    }
}

/// Tells Nobi one line, and waits for nothing but that.
fn send(says: String) {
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
    let mut hello = letter(session, &os::ancestors(12), None);
    if let Some(knows) = std::env::var(KNOWS).ok().and_then(|number| number.parse::<u32>().ok()) {
        hello["nobi_mod"] = json!(knows);
    }
    let hello = format!("{hello}\n");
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

/// A line of Nobi's: words for the session, or something for the mod to do. One whose time is over (this
/// computer slept) stays unsaid: Nobi has told the user so, and it would come twice.
fn read(line: &str, now: u64) -> Line {
    let Ok(says) = serde_json::from_str::<Value>(line) else { return Line::Nothing };
    if says["over"] == true {
        return Line::Over;
    }
    let (Some(id), Some(until)) = (says["id"].as_u64(), says["until"].as_u64()) else { return Line::Nothing };
    let mut told = match (says["say"].as_str(), says["do"].as_str(), says["task"].as_str()) {
        (Some(text), ..) => json!({ "say": text }),
        (_, Some("stop"), Some(task)) if is_id(task) => json!({ "do": "stop", "task": task }),
        (_, Some(what @ ("compact" | "usage")), _) => json!({ "do": what }),
        _ => return Line::Nothing,
    };
    if until <= now {
        return Line::Nothing;
    }
    (told["id"], told["until"]) = (json!(id), json!(until));
    Line::Message(told.to_string())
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
        let says = letter("a-1", &above, None);
        assert_eq!((&says["hook_event_name"], &says["session_id"]), (&json!("Words"), &json!("a-1")));
        assert_eq!(says["nobi_parents"], json!([{ "pid": 77, "name": "claude" }, { "pid": 9, "name": "zsh" }]));
        assert!(says.get("nobi_letter").is_none());
        let says = letter("a-1", &above, Some((7, "took")));
        assert_eq!(says.to_string().lines().count(), 1);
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
    fn the_mod_is_asked_for_three_things_and_no_others() {
        let told = |line: &str| match read(line, 5) {
            Line::Message(line) => serde_json::from_str::<Value>(&line).unwrap(),
            _ => Value::Null,
        };
        assert_eq!(told(r#"{"do":"compact","id":1,"until":9}"#), json!({ "do": "compact", "id": 1, "until": 9 }));
        assert_eq!(told(r#"{"do":"usage","id":2,"until":9,"x":1}"#), json!({ "do": "usage", "id": 2, "until": 9 }));
        let stop = json!({ "do": "stop", "task": "b4bl677bv", "id": 3, "until": 9 });
        assert_eq!(told(&stop.to_string()), stop);
        for nothing in [
            r#"{"do":"compact","id":1,"until":5}"#,
            r#"{"do":"compact"}"#,
            r#"{"do":"stop","id":1,"until":9}"#,
            r#"{"do":"stop","task":"../x y","id":1,"until":9}"#,
            r#"{"do":"clear","id":1,"until":9}"#,
        ] {
            assert_eq!(told(nothing), Value::Null, "{nothing}");
        }
    }

    #[test]
    fn a_session_is_named_as_agents_name_theirs() {
        assert!(is_id("0fc2a7c4-1111-4111-8111-111111111111") && is_id("ses_4a"));
        assert!(!is_id("") && !is_id("a b") && !is_id("../x") && !is_id(&"a".repeat(101)));
    }
}
