//! A machine for a test, and a day of work on it.

use std::io::Write;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use crate::far::child::{self, Line};
use crate::far::line::{Hello, Up};
use crate::far::machine::{Kind, Machine};
use crate::far::said::said;
use crate::far::there::{self, No, Order};

/// How long an agent may be held up where nobody is there. Starting the relay is most of it, on a busy computer.
pub const SHORTLY: Duration = Duration::from_millis(1_200);

/// The relay as it is built for another machine. `NOBI_TEST_RELAY` names one that lies elsewhere, a static one for
/// example.
///
/// A debug build of the app copies the release's relay over the one cargo has made for this test (tauri-build, for its
/// resources), and cargo doesn't see it. So it is asked first whether it is the right one.
pub fn relay() -> PathBuf {
    static RELAY: OnceLock<PathBuf> = OnceLock::new();
    let find = || {
        let relay = std::env::var_os("NOBI_TEST_RELAY");
        let relay = relay.map_or_else(|| env!("CARGO_BIN_EXE_nobi-hook").into(), PathBuf::from);
        let ended =
            Command::new(&relay).args(["serve", "?"]).stdin(Stdio::null()).stdout(Stdio::null()).status().unwrap();
        assert_eq!(ended.code(), Some(64), "{relay:?} isn't built with `far`: touch hook/src/main.rs and try again");
        relay
    };
    RELAY.get_or_init(find).clone()
}

/// A number for a call, as Nobi makes them up.
pub fn number() -> String {
    static NEXT: AtomicU32 = AtomicU32::new(0);
    format!("{:08x}{:08x}", std::process::id(), NEXT.fetch_add(1, Ordering::Relaxed))
}

/// An account of its own: a home in a temporary folder, and the door in it.
pub struct World {
    pub home: PathBuf,
}

impl World {
    pub fn new(tag: &str) -> Self {
        let home = std::env::temp_dir().join(format!("nobi-f{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&home);
        std::fs::create_dir_all(&home).unwrap();
        Self { home: home.canonicalize().unwrap() }
    }

    /// Its own, which a debug build takes (`NOBI_FAR_DOOR`).
    fn own_door(&self) -> PathBuf {
        self.home.join("door/far.sock")
    }

    /// Where the door is now. What is released has it in one place for the whole account: with such a relay
    /// (`NOBI_TEST_RELAY`) the tests take turns, by `--test-threads=1`.
    pub fn door(&self) -> PathBuf {
        let me = std::fs::metadata(&self.home).unwrap().uid();
        let all =
            [self.own_door(), format!("/run/user/{me}/nobi.sock").into(), format!("/tmp/nobi-{me}/far.sock").into()];
        all.into_iter().find(|door| door.exists()).unwrap_or_else(|| self.own_door())
    }

    /// What this account's shell finds in its environment.
    pub fn env(&self) -> [(&'static str, String); 3] {
        [
            ("HOME", self.home.to_string_lossy().into_owned()),
            ("PATH", "/usr/bin:/bin".into()),
            // Known to a debug build alone.
            ("NOBI_FAR_DOOR", self.own_door().to_string_lossy().into_owned()),
        ]
    }

    /// Does what an sshd does with an order: hands it to the shell of the account.
    pub fn command(&self, order: &Order) -> Command {
        let mut command = Command::new("/bin/sh");
        command.args(["-c", &order.line()]).env_clear().envs(self.env());
        command
    }

    /// Nobi calls.
    pub fn calls(&self) -> (Hello, Line) {
        call(&|order| self.command(order))
    }

    /// Where the relay lies.
    pub fn there(&self) -> PathBuf {
        self.home.join(".local/share/nobi/far/bin/nobi-hook")
    }

    /// An agent that works there, as its hook runs for `event`.
    pub fn agent(&self, event: &str) -> Agent {
        let mut command = Command::new(self.there());
        command.arg(event).env_clear().envs(self.env());
        Agent::new(command, event)
    }

    pub fn write(&self, file: &str, text: &str) {
        let path = self.home.join(file);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }

    /// Every file and folder in the home, by name.
    pub fn all(&self) -> Vec<String> {
        fn into(folder: &Path, home: &Path, all: &mut Vec<String>) {
            for entry in std::fs::read_dir(folder).unwrap().flatten() {
                all.push(entry.path().strip_prefix(home).unwrap().to_string_lossy().into_owned());
                if entry.file_type().unwrap().is_dir() {
                    into(&entry.path(), home, all);
                }
            }
        }
        let mut all = Vec::new();
        into(&self.home, &self.home, &mut all);
        all.sort();
        all
    }
}

impl Drop for World {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.home);
    }
}

/// A hook that runs: the agent waits for it.
pub struct Agent {
    hook: Child,
    began: Instant,
    /// Ends the hook where it runs, if that isn't here.
    ends: Option<Command>,
}

impl Agent {
    pub fn new(command: Command, event: &str) -> Self {
        Self::says(command, &event_of(event).to_string())
    }

    pub fn says(mut command: Command, event: &str) -> Self {
        let began = Instant::now();
        let mut hook = command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap();
        hook.stdin.take().unwrap().write_all(event.as_bytes()).unwrap();
        Self { hook, began, ends: None }
    }

    /// One that runs elsewhere: killing what has started it from here leaves it waiting there.
    pub fn ended_by(self, command: Command) -> Self {
        Self { ends: Some(command), ..self }
    }

    /// Somebody presses Escape there.
    fn escape(mut self) {
        if let Some(mut ends) = self.ends.take() {
            assert!(ends.status().unwrap().success());
        }
        let _ = self.hook.kill();
        let _ = self.hook.wait();
    }

    /// What the agent reads once its hook has ended, and how long that took.
    pub fn hears(self) -> (String, Duration) {
        let out = self.hook.wait_with_output().unwrap();
        assert!(out.status.success(), "a hook that fails is a complaint on somebody's screen");
        (String::from_utf8(out.stdout).unwrap(), self.began.elapsed())
    }
}

/// What Claude Code says at `event`.
pub fn event_of(event: &str) -> Value {
    json!({
        "hook_event_name": event, "session_id": "s-1", "cwd": "/srv/shop", "permission_mode": "default",
        "transcript_path": "/srv/shop/none.jsonl", "tool_name": "Bash", "tool_use_id": "toolu_1",
        "tool_input": { "command": "rm -rf src" }, "prompt": "Tidy up"
    })
}

/// Calls the machine on which `run` has things done.
pub fn call(run: &dyn Fn(&Order) -> Command) -> (Hello, Line) {
    let number = number();
    child::call(run(&Order::serve(&number).unwrap()), &number, Duration::from_secs(30)).expect("the relay answers")
}

/// Puts the relay there, and says which one it is.
pub fn put_the_relay(run: &dyn Fn(&Order) -> Command) -> Result<String, No> {
    let (relay, number) = (std::fs::read(relay()).unwrap(), number());
    let order = Order::put(&number, relay.len()).unwrap();
    let done = child::ask(run(&order), relay, Duration::from_secs(60));
    there::put(&done.said, &number)
}

/// The next event there, and its number.
pub fn next_event(line: &Line) -> (u64, Vec<u8>) {
    loop {
        match line.next() {
            Some(Up::Says(number, event)) => return (number, event),
            Some(Up::Gone(_)) => {}
            other => panic!("no event: {other:?}"),
        }
    }
}

/// Waits for `this`. Whoever has had its answer may hang up before it is hung up on.
pub fn waits_for(line: &Line, this: &Up) {
    loop {
        match line.next() {
            Some(up) if up == *this => return,
            Some(Up::Gone(_)) => {}
            other => panic!("{other:?} instead of {this:?}"),
        }
    }
}

/// Answers the relay `number`, and waits until it has the word.
pub fn answer(line: &Line, number: u64, word: &Value) {
    let speaker = line.speaker();
    assert!(speaker.word(number, &word.to_string()) && speaker.nothing_more(number));
    waits_for(line, &Up::Reached(number));
}

/// A session works on the machine on which `run` has things done and `agent` runs a hook; `home` is its home.
pub fn a_day(run: &dyn Fn(&Order) -> Command, agent: &dyn Fn(&str) -> Agent, home: &str) {
    let at = Machine::new(Kind::Ssh, "prod").unwrap();
    let (hello, line) = call(run);
    assert_eq!((hello.home.as_str(), hello.version.as_str()), (home, env!("CARGO_PKG_VERSION")));
    line.busy(true);

    // It begins. Nobody waits for anything.
    let begins = agent("SessionStart");
    let (number, event) = next_event(&line);
    let begun = said(&event, &at).unwrap();
    assert_eq!(begun.payload["session_id"], "ssh://prod#s-1");
    assert_eq!((begun.payload["cwd"].as_str(), begun.folder.as_str()), (Some("ssh://prod/srv/shop"), "/srv/shop"));
    for ours in ["nobi_parents", "nobi_place", "nobi_pulse", "term_program", "vscode_pid", "transcript_path"] {
        assert!(begun.payload.get(ours).is_none(), "{ours} came along");
    }
    waits_for(&line, &Up::Gone(number));
    assert!(begins.hears().0.is_empty());

    // It is about to run something, and Nobi wants it asked.
    let call = agent("PreToolUse");
    let (number, event) = next_event(&line);
    let call_there = said(&event, &at).unwrap().payload;
    assert_eq!((&call_there["nobi_check"], &call_there["tool_input"]["command"]), (&json!(true), &json!("rm -rf src")));
    answer(&line, number, &json!({ "behavior": "ask", "message": "Nobi: look at this" }));
    let hears: Value = serde_json::from_str(&call.hears().0).unwrap();
    assert_eq!(hears["hookSpecificOutput"]["permissionDecision"], "ask");

    // It asks: one is allowed, one refused, each hears its own, in whatever order.
    let (one, two) = (agent("PermissionRequest"), agent("PermissionRequest"));
    let ((first, _), (second, _)) = (next_event(&line), next_event(&line));
    answer(&line, second, &json!({ "behavior": "deny", "message": "not that" }));
    answer(&line, first, &json!({ "behavior": "allow" }));
    let mut heard: Vec<String> = [one, two]
        .into_iter()
        .map(|agent| serde_json::from_str::<Value>(&agent.hears().0).unwrap())
        .map(|hears| hears["hookSpecificOutput"]["decision"]["behavior"].as_str().unwrap().to_string())
        .collect();
    heard.sort();
    assert_eq!(heard, ["allow", "deny"]);

    // It has run it, and is told something by the user.
    let ran = agent("PostToolUse");
    let (number, _) = next_event(&line);
    answer(&line, number, &json!({ "behavior": "tell", "context": "And the tests, too" }));
    assert!(ran.hears().0.contains("And the tests, too"));

    // Somebody presses Escape there while the card is up.
    let gone = agent("PermissionRequest");
    let (number, _) = next_event(&line);
    gone.escape();
    waits_for(&line, &Up::Gone(number));

    // Nobi ends while another waits: its agent asks by itself, at once.
    let waits = agent("PermissionRequest");
    next_event(&line);
    let began = Instant::now();
    drop(line);
    assert!(waits.hears().0.is_empty() && began.elapsed() < Duration::from_secs(5), "{:?}", began.elapsed());
}
