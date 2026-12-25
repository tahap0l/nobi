//! The relay binary as the hosts run it. Every case here stops before the relay
//! would connect (the input cannot be read, or is not a status message), so the
//! tests never reach a Nobi that happens to be running on this machine. What waits
//! for the user's words would, as a session that Nobi knows nothing of.

use std::io::Write;
use std::process::{Command, Stdio};

/// Runs the relay with `args` and `stdin`; returns stdout and the exit code.
fn relay(args: &[&str], stdin: &[u8]) -> (Vec<u8>, i32) {
    let mut child = Command::new(env!("CARGO_BIN_EXE_nobi-hook"))
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .expect("start the relay");
    child.stdin.take().unwrap().write_all(stdin).unwrap();
    let out = child.wait_with_output().unwrap();
    (out.stdout, out.status.code().unwrap_or(-1))
}

/// A new Windows has no `vcruntime140.dll`: a relay that asks for it doesn't start there, and says nothing (build.rs).
#[cfg(windows)]
#[test]
fn it_brings_all_that_a_new_windows_does_not_have() {
    let program = std::fs::read(env!("CARGO_BIN_EXE_nobi-hook")).unwrap();
    let asks_for = |name: &str| program.windows(name.len()).any(|some| some.eq_ignore_ascii_case(name.as_bytes()));
    assert!(asks_for("kernel32.dll"), "that is how the names stand in it");
    for name in ["vcruntime140.dll", "vcruntime140_1.dll", "msvcp140.dll"] {
        assert!(!asks_for(name), "{name}");
    }
}

fn json_line(stdout: &[u8]) -> serde_json::Value {
    let text = std::str::from_utf8(stdout).unwrap();
    assert!(text.ends_with('\n') && text.trim_end().lines().count() == 1, "one line: {text:?}");
    serde_json::from_str(text.trim_end()).unwrap()
}

#[test]
fn cursor_asks_when_the_relay_cannot_read_the_request() {
    // Not JSON, nothing at all, and a lone surrogate serde_json refuses.
    let cases: [(&str, &[u8]); 3] = [
        ("beforeShellExecution", b"{not json"),
        ("beforeShellExecution", b""),
        ("beforeMCPExecution", br#"{"tool_name":"q","tool_input":"{\"x\":\"\ud83d\"}","command":"\ud83d"}"#),
    ];
    for (event, input) in cases {
        let (stdout, code) = relay(&["cursor", event], input);
        assert_eq!(code, 0);
        let answer = json_line(&stdout);
        assert_eq!(answer["permission"], "ask", "{event}: {answer}");
        assert!(answer["user_message"].as_str().unwrap().contains("Cursor"));
    }
}

#[test]
fn a_cursor_prompt_always_continues() {
    let (stdout, code) = relay(&["cursor", "beforeSubmitPrompt"], b"");
    assert_eq!(code, 0);
    assert_eq!(json_line(&stdout), serde_json::json!({ "continue": true }));
}

#[test]
fn the_status_line_says_whom_one_talks_with() {
    let (stdout, _) = relay(&["statusline"], br#"{"model":{"display_name":"Opus"}}"#);
    assert_eq!(String::from_utf8_lossy(&stdout), "Nobi · Opus\n");
}

#[test]
fn claude_code_and_codex_hear_nothing_and_ask_themselves() {
    for args in
        [&["PermissionRequest"][..], &["codex", "PermissionRequest"][..], &["cursor", "afterShellExecution"][..]]
    {
        let (stdout, code) = relay(args, b"{broken");
        assert_eq!(code, 0, "{args:?}");
        assert!(stdout.is_empty(), "{args:?}: {:?}", String::from_utf8_lossy(&stdout));
    }
}

#[test]
fn the_browser_bridge_answers_in_native_messaging_framing() {
    // Not a status message: refused without being sent anywhere.
    let message = br#"{"id":"74c1ae1a-5288-4150-95c4-1cef4c65f43a","status":"working","title":"chat"}"#;
    let mut input = (message.len() as u32).to_ne_bytes().to_vec();
    input.extend_from_slice(message);
    let (stdout, code) = relay(&["chrome-extension://abcdefghijklmnopabcdefghijklmnop/"], &input);
    assert_eq!(code, 0);
    let reply = br#"{"ok":false}"#;
    let mut expected = (reply.len() as u32).to_ne_bytes().to_vec();
    expected.extend_from_slice(reply);
    assert_eq!(stdout, expected);
}

/// Whoever waits for the user's words goes with the session it was started for, however that ends.
#[cfg(unix)]
mod whoever_waits_for_words {
    use super::*;
    use std::time::{Duration, Instant};

    const RELAY: &str = env!("CARGO_BIN_EXE_nobi-hook");

    fn ends_within(seconds: u64, mut ended: impl FnMut() -> bool) -> bool {
        let start = Instant::now();
        while start.elapsed() < Duration::from_secs(seconds) {
            if ended() {
                return true;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        false
    }

    fn is_there(pid: &str) -> bool {
        Command::new("kill").args(["-0", pid]).stderr(Stdio::null()).status().unwrap().success()
    }

    #[test]
    fn ends_as_soon_as_nobody_reads_it() {
        let mut waits = Command::new(RELAY)
            .args(["words", "relay-cli-1"])
            .stdout(Stdio::piped())
            .stdin(Stdio::null())
            .spawn()
            .unwrap();
        std::thread::sleep(Duration::from_millis(700));
        assert!(waits.try_wait().unwrap().is_none(), "with nobody to listen to it stays");
        drop(waits.stdout.take());
        assert!(ends_within(3, || waits.try_wait().unwrap().is_some_and(|how| how.success())));
    }

    #[test]
    fn ends_when_the_one_that_started_it_is_gone() {
        // Nobody closes what it prints to, and its number is all that is left of it.
        let start = "\"$0\" words relay-cli-2 >/dev/null </dev/null & echo $!; sleep 0.5";
        let said = Command::new("sh").args(["-c", start, RELAY]).output().unwrap();
        let pid = String::from_utf8(said.stdout).unwrap().trim().to_string();
        assert!(ends_within(9, || !is_there(&pid)), "{pid} was left behind");
    }

    #[test]
    fn ends_when_its_mod_is_gone_by_the_time_it_looks_for_nobi_again() {
        // As it stands in Nobi's folder: the program in one, the mod in another beside it.
        let root = std::env::temp_dir().join(format!("nobi-relay-mod-{}", std::process::id()));
        let (program, hooks) = (root.join("bin/nobi-hook"), root.join("claude-mod/nobi/hooks"));
        std::fs::create_dir_all(program.parent().unwrap()).unwrap();
        std::fs::create_dir_all(&hooks).unwrap();
        std::fs::copy(RELAY, &program).unwrap();
        std::fs::write(hooks.join("register.js"), "").unwrap();
        let mut start = Command::new(&program);
        start.args(["words", "relay-cli-3"]).stdout(Stdio::piped()).stdin(Stdio::null());
        // A child that another test starts while this copy is written has it open too, for a moment, and until
        // then Linux doesn't run it.
        let mut waits = None;
        assert!(ends_within(10, || {
            let started = start.spawn();
            let busy = started.as_ref().is_err_and(|e| e.kind() == std::io::ErrorKind::ExecutableFileBusy);
            waits = (!busy).then(|| started.unwrap());
            !busy
        }));
        let mut waits = waits.unwrap();
        std::thread::sleep(Duration::from_millis(4_000));
        assert!(waits.try_wait().unwrap().is_none(), "it is there: it goes on looking for Nobi");
        // Windows lets nobody delete a folder that a program stands in: not in the project's, for hours.
        #[cfg(target_os = "linux")]
        assert_eq!(std::fs::read_link(format!("/proc/{}/cwd", waits.id())).unwrap(), program.parent().unwrap());
        std::fs::remove_dir_all(root.join("claude-mod")).unwrap();
        assert!(ends_within(5, || waits.try_wait().unwrap().is_some_and(|how| how.success())));
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn takes_no_word_it_does_not_know() {
        for args in [&["words"][..], &["words", "../x"], &["words", "a", "1", "maybe"], &["words", "a", "x", "took"]] {
            assert_eq!(relay(args, b""), (Vec::new(), 0), "{args:?}");
        }
        // Figures are taken for the session they are of, and nothing is said to whoever brings them.
        for figures in [&b""[..], b"not json", br#"{"session_id":"b","context_window":{"used_percentage":7}}"#] {
            assert_eq!(relay(&["words", "a", "usage"], figures), (Vec::new(), 0));
        }
    }
}
