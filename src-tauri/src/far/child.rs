//! The program a machine is spoken with, `ssh` or `docker`, and the line through it.
//!
//! It gets both its ends from us and nothing else: no terminal, no window, nobody it could ask anything. Nothing of ours
//! listens anywhere; whoever wants to be heard has to come through these two pipes. Three threads see to them: one reads,
//! one writes, one keeps the end of what the program complains about.
//!
//! What comes waits until somebody takes it (`Line::next`), a few lines at most. Whoever takes nothing for a while holds
//! the other machine up, not this one: its pipe fills, then `ssh`'s window, and there it stops.

use std::io::{BufRead, BufReader, Read, Write};
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender, SyncSender};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use super::line::{self, Greeting, Hello, Lines, Up, MOST, MOST_NOISE};

/// Lines that wait to be taken, and words that wait to leave.
const WAITING: usize = 8;
const LEAVING: usize = 64;
/// How often Nobi says that it is here, in seconds: while a session works there, and else.
const BUSY: u64 = 15;
const CALM: u64 = 60;
/// Signs of life missed, one after the other, before nobody is there (`MISSED` in the relay's serve.rs).
const MISSED: u32 = 3;
/// How much of what the program complains about is kept: the end of it.
const COMPLAINTS: usize = 4 * 1024;
/// How long a program that has closed its ends gets to say how it ended, and its last complaint to arrive.
const ENDS_WITHIN: Duration = Duration::from_secs(1);
const COMPLAINS_WITHIN: Duration = Duration::from_millis(200);

/// What is left of a connection that is over, or never came to be one.
#[derive(Default)]
pub struct Ended {
    /// The end of what the program complained about. It is only looked up (`ssh::why`, `docker::why`): never shown,
    /// and never logged, as it names machines and accounts.
    pub said: String,
    pub code: Option<i32>,
    /// It was there, and nobody had answered in time.
    pub late: bool,
    /// A relay answered, one of another time.
    pub other: bool,
}

impl std::fmt::Debug for Ended {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        write!(f, "ended with {:?}{}", self.code, if self.late { ", late" } else { "" })
    }
}

/// Why a machine isn't there.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Why {
    /// Nobody answers, or no way leads there.
    Away,
    /// The user's ssh has never seen this machine, and nobody but the user says that it is the right one.
    Unknown,
    /// It shows another key than it always did.
    Changed,
    /// It doesn't take the user's key, or the key is locked.
    Refused,
    /// It let us in, or was about to, and nothing came: a key that waits for a finger, or a shell that waits for more.
    Silent,
    /// The user's ssh doesn't understand its own settings.
    Settings,
    /// There is no relay of ours there, or none that can work.
    NoRelay,
    /// There is one of another time.
    OldRelay,
    /// The container doesn't run.
    Stopped,
    /// This computer has no engine for containers, or it doesn't run.
    NoEngine,
    /// It has no ssh.
    NoSsh,
    /// It runs another system than the one relays are made for.
    NotLinux,
}

impl Why {
    #[cfg(test)]
    pub const ALL: [Why; 12] = [
        Why::Away,
        Why::Unknown,
        Why::Changed,
        Why::Refused,
        Why::Silent,
        Why::Settings,
        Why::NoRelay,
        Why::OldRelay,
        Why::Stopped,
        Why::NoEngine,
        Why::NoSsh,
        Why::NotLinux,
    ];

    /// Whether it is worth another try without the user. Whoever was refused is not asked again and again: an account is
    /// locked for that, and a key that wants a finger on it would blink at nobody.
    pub fn may_pass(self) -> bool {
        matches!(self, Why::Away | Why::Stopped | Why::NoEngine | Why::NoSsh)
    }
}

/// The program, and what its threads know of each other.
struct Shared {
    child: Mutex<Child>,
    complaints: Mutex<Vec<u8>>,
    /// Hangs up once the last of them has been read.
    complains: Mutex<Receiver<()>>,
    /// Since when nothing has come although somebody waits for it. None while a line waits to be taken: then it is us
    /// who hold it up.
    silent: Mutex<Option<Instant>>,
    beat: AtomicU64,
}

fn lock<T>(what: &Mutex<T>) -> MutexGuard<'_, T> {
    what.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Shared {
    fn kill(&self) {
        let mut child = lock(&self.child);
        // With whatever it has started itself: another ssh for the host on the way.
        #[cfg(unix)]
        if matches!(child.try_wait(), Ok(None)) {
            // SAFETY: a signal to the group this child leads, which nobody has waited for yet: the number is its own.
            unsafe { libc::killpg(child.id().cast_signed(), libc::SIGKILL) };
        }
        let _ = child.kill();
    }

    /// How long until nobody is there. None while nothing is waited for.
    fn left(&self) -> Option<Duration> {
        let silent = (*lock(&self.silent))?;
        let most = Duration::from_secs(self.beat.load(Ordering::Relaxed)) * MISSED;
        Some(most.saturating_sub(silent.elapsed()))
    }

    /// How it ended. It is over by then, or soon.
    fn ended(&self) -> Ended {
        let began = Instant::now();
        let code = loop {
            match lock(&self.child).try_wait() {
                Ok(Some(status)) => break status.code(),
                Ok(None) if began.elapsed() < ENDS_WITHIN => {}
                _ => break None,
            }
            std::thread::sleep(Duration::from_millis(10));
        };
        self.kill();
        let _ = lock(&self.child).wait();
        let _ = lock(&self.complains).recv_timeout(COMPLAINS_WITHIN);
        let said = String::from_utf8_lossy(&lock(&self.complaints)).into_owned();
        Ended { said, code, ..Ended::default() }
    }
}

/// A line to a machine that has answered. Dropped, it is over, there too.
pub struct Line {
    heard: Receiver<Up>,
    speaker: Speaker,
    shared: Arc<Shared>,
}

/// Says something into the line, from wherever.
#[derive(Clone)]
pub struct Speaker {
    words: SyncSender<String>,
    shared: Arc<Shared>,
}

impl Speaker {
    /// A word for the relay `number`, one line of it. False: it is on no way there.
    pub fn word(&self, number: u64, word: &str) -> bool {
        line::word(number, word).is_some_and(|line| self.say(line))
    }

    /// Ends the line, from wherever.
    pub fn hangs_up(&self) {
        self.shared.kill();
    }

    pub fn nothing_more(&self, number: u64) -> bool {
        self.say(line::nothing_more(number))
    }

    fn say(&self, line: String) -> bool {
        let goes = self.words.try_send(line).is_ok();
        if !goes {
            // So many words wait to leave that none has for a long time.
            self.shared.kill();
        }
        goes
    }
}

/// Starts `command` with both its ends in our hands.
fn start(command: &mut Command) -> Result<(Arc<Shared>, ChildStdin, ChildStdout), Ended> {
    alone(command);
    command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = crate::quiet_spawn(command).spawn().map_err(|_| Ended::default())?;
    let (Some(to), Some(from), Some(complains)) = (child.stdin.take(), child.stdout.take(), child.stderr.take()) else {
        let _ = child.kill();
        return Err(Ended::default());
    };
    let (complaining, quiet) = mpsc::channel();
    let shared = Arc::new(Shared {
        child: Mutex::new(child),
        complaints: Mutex::default(),
        complains: Mutex::new(quiet),
        silent: Mutex::default(),
        beat: AtomicU64::new(CALM),
    });
    let about = shared.clone();
    std::thread::spawn(move || {
        keep_the_end(complains, &about.complaints);
        drop(complaining);
    });
    Ok((shared, to, from))
}

/// Starts `command`, and waits until the relay there has said who it is: `within` at most.
pub fn call(mut command: Command, number: &str, within: Duration) -> Result<(Hello, Line), Ended> {
    let (shared, to, from) = start(&mut command)?;
    let (greets, greeted) = mpsc::channel();
    let (hears, heard) = mpsc::sync_channel(WAITING);
    let (words, leaving) = mpsc::sync_channel(LEAVING);
    let speaker = Speaker { words, shared: shared.clone() };

    let (about, answers, number) = (shared.clone(), speaker.clone(), number.to_string());
    std::thread::spawn(move || {
        listen(Watched { from, shared: about }, &number, &greets, &hears, &answers);
    });
    let about = shared.clone();
    std::thread::spawn(move || speak(to, &leaving, &about.beat));

    let line = Line { heard, speaker, shared };
    match greeted.recv_timeout(within) {
        Ok(Greeting::Hello(hello)) => {
            line.say_here();
            Ok((hello, line))
        }
        Ok(Greeting::Other) => Err(Ended { other: true, ..line.ends() }),
        Err(RecvTimeoutError::Timeout) => {
            line.shared.kill();
            Err(Ended { late: true, ..line.ends() })
        }
        Err(RecvTimeoutError::Disconnected) => Err(line.ends()),
    }
}

/// What came of something done once.
#[derive(Debug)]
pub struct Done {
    /// All it said, up to `MOST_SAID`.
    pub said: Vec<u8>,
    pub ended: Ended,
}

/// The most that is taken of what a machine says to one thing: its settings files, each of a megabyte at most.
const MOST_SAID: u64 = 32 << 20;

/// Has `command` do one thing: hands it `what`, and takes what it says until it is through, `within` at most.
pub fn ask(mut command: Command, what: Vec<u8>, within: Duration) -> Done {
    let Ok((shared, mut to, from)) = start(&mut command) else {
        return Done { said: Vec::new(), ended: Ended::default() };
    };
    std::thread::spawn(move || {
        // Whoever has gone takes nothing, and says why in another way.
        let _ = to.write_all(&what);
    });
    let (says, came) = mpsc::channel();
    std::thread::spawn(move || {
        let mut said = Vec::new();
        let _ = from.take(MOST_SAID).read_to_end(&mut said);
        let _ = says.send(said);
    });
    let said = came.recv_timeout(within);
    let late = said.is_err();
    if late {
        shared.kill();
    }
    Done { said: said.unwrap_or_default(), ended: Ended { late, ..shared.ended() } }
}

impl Line {
    /// The next thing said there. None: the line is over.
    pub fn next(&self) -> Option<Up> {
        loop {
            let left = self.shared.left();
            match self.heard.recv_timeout(left.unwrap_or(Duration::from_secs(BUSY)).max(Duration::from_millis(50))) {
                Ok(up) => return Some(up),
                Err(RecvTimeoutError::Disconnected) => return None,
                // It may have been heard from while this waited.
                Err(RecvTimeoutError::Timeout) if self.shared.left().is_some_and(|left| left.is_zero()) => {
                    self.shared.kill();
                    return None;
                }
                Err(RecvTimeoutError::Timeout) => {}
            }
        }
    }

    pub fn speaker(&self) -> Speaker {
        self.speaker.clone()
    }

    /// Whether a session works there: then a line that is lost is missed sooner.
    pub fn busy(&self, is: bool) {
        let beat = if is { BUSY } else { CALM };
        if self.shared.beat.swap(beat, Ordering::Relaxed) != beat {
            self.say_here();
        }
    }

    /// For a test that stops or kills it (hook/tests/far).
    #[cfg(test)]
    #[allow(dead_code)]
    pub fn pid(&self) -> i32 {
        lock(&self.shared.child).id().cast_signed()
    }

    fn say_here(&self) {
        self.speaker.say(line::here(self.shared.beat.load(Ordering::Relaxed)));
    }

    /// It is over, and this is how.
    pub fn ends(self) -> Ended {
        self.shared.ended()
    }
}

impl Drop for Line {
    fn drop(&mut self) {
        self.shared.kill();
        let _ = lock(&self.shared.child).wait();
    }
}

/// Nobody can be asked anything by it: it has a session of its own, without the terminal Nobi may have been started
/// from. On Windows it has no window (`quiet_spawn`).
fn alone(command: &mut Command) {
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        // SAFETY: setsid may be called between fork and exec, and touches no memory.
        unsafe {
            command.pre_exec(|| {
                libc::setsid();
                Ok(())
            });
        }
    }
    #[cfg(not(unix))]
    let _ = command;
}

/// Notes since when nothing has come.
struct Watched<R> {
    from: R,
    shared: Arc<Shared>,
}

impl<R: Read> Read for Watched<R> {
    fn read(&mut self, into: &mut [u8]) -> std::io::Result<usize> {
        *lock(&self.shared.silent) = Some(Instant::now());
        let n = self.from.read(into);
        *lock(&self.shared.silent) = None;
        n
    }
}

/// What the next line is.
enum Next {
    Line(Vec<u8>),
    /// The program has closed its end. How it ended says why (`Shared::ended`).
    Over,
    /// Longer than any.
    TooLong,
}

/// Reads until the line ends, or somebody says what no relay of ours does: that ends it from here.
fn listen<R: Read>(
    from: Watched<R>,
    number: &str,
    greets: &Sender<Greeting>,
    hears: &SyncSender<Up>,
    answers: &Speaker,
) {
    let shared = from.shared.clone();
    let mut from = BufReader::with_capacity(64 * 1024, from);
    let mut next = |most: usize| {
        let mut line = Vec::new();
        match from.by_ref().take(most as u64 + 1).read_until(b'\n', &mut line) {
            Ok(_) if line.ends_with(b"\n") => {
                line.pop();
                Next::Line(line)
            }
            Ok(n) if n > most => Next::TooLong,
            _ => Next::Over,
        }
    };
    let mut noise = 0;
    let greeting = loop {
        let line = match next(MOST_NOISE) {
            Next::Line(line) if noise <= MOST_NOISE => line,
            Next::Over => return,
            _ => return shared.kill(),
        };
        noise += line.len() + 1;
        if let Some(greeting) = line::greeting(&line, number) {
            break greeting;
        }
    };
    let goes_on = matches!(greeting, Greeting::Hello(_));
    if greets.send(greeting).is_err() || !goes_on {
        return shared.kill();
    }
    let mut lines = Lines::default();
    loop {
        // A number, a sign and a space before what a relay says.
        let up = match next(MOST + 32) {
            Next::Line(line) => lines.read(&line),
            Next::Over => return,
            Next::TooLong => None,
        };
        let goes_on = match up {
            Some(Up::Here) => true,
            Some(Up::Asks) => answers.say(line::here(shared.beat.load(Ordering::Relaxed))),
            Some(up) => hears.send(up).is_ok(),
            None => false,
        };
        if !goes_on {
            return shared.kill();
        }
    }
}

/// Writes what is to be said, and now and then that Nobi is here.
fn speak(mut to: ChildStdin, leaving: &Receiver<String>, beat: &AtomicU64) {
    loop {
        let every = beat.load(Ordering::Relaxed);
        let line = match leaving.recv_timeout(Duration::from_secs(every)) {
            Ok(line) => line,
            Err(RecvTimeoutError::Timeout) => line::here(every),
            Err(RecvTimeoutError::Disconnected) => return,
        };
        if to.write_all(line.as_bytes()).and_then(|()| to.flush()).is_err() {
            return;
        }
    }
}

fn keep_the_end(mut from: impl Read, into: &Mutex<Vec<u8>>) {
    let mut chunk = [0u8; 1024];
    loop {
        let n = match from.read(&mut chunk) {
            Ok(0) => return,
            Ok(n) => n,
            Err(err) if err.kind() == std::io::ErrorKind::Interrupted => continue,
            Err(_) => return,
        };
        let mut kept = lock(into);
        kept.extend_from_slice(&chunk[..n]);
        let too_much = kept.len().saturating_sub(COMPLAINTS);
        kept.drain(..too_much);
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    const NUMBER: &str = "0123456789abcdef";
    const HELLO: &str = r#"echo "nobi-far 1 0123456789abcdef {\"version\":\"4.9.1\",\"arch\":\"x86_64\",\"uid\":1,\"home\":\"/home/ada\"}";"#;

    /// A machine that is a line of shell.
    fn machine(script: &str) -> Command {
        let mut command = Command::new("/bin/sh");
        command.args(["-c", script]);
        command
    }

    fn calls(script: &str) -> Result<(Hello, Line), Ended> {
        call(machine(script), NUMBER, Duration::from_secs(10))
    }

    /// What it hears until the line is over.
    fn all(line: &Line) -> Vec<Up> {
        std::iter::from_fn(|| line.next()).collect()
    }

    #[test]
    fn it_is_heard_after_whatever_the_shell_says() {
        let (hello, line) = calls(&format!(
            "echo Welcome to prod; printf 'no line\\r\\n'; {HELLO} echo '='; echo '+1 {{}}'; echo '*1'; echo '-1'; echo '!over'"
        ))
        .unwrap();
        assert_eq!((hello.home.as_str(), hello.uid), ("/home/ada", 1));
        assert_eq!(all(&line), [Up::Says(1, b"{}".to_vec()), Up::Reached(1), Up::Gone(1), Up::Over]);
        assert_eq!(line.ends().code, Some(0));
    }

    #[test]
    fn what_is_said_gets_there_and_nobi_says_first_that_it_is_here() {
        // It answers every line with the same one, as a relay's.
        let echo = format!("{HELLO} n=0; while read -r line; do n=$((n+1)); echo \"+$n $line\"; done");
        let (_, line) = calls(&echo).unwrap();
        let says = line.speaker();
        assert!(says.word(1, r#"{"behavior":"deny"}"#) && says.nothing_more(1));
        line.busy(true);
        line.busy(true);
        assert!(!says.word(1, "{}\n+2 {}"), "two lines are no word");
        let heard: Vec<String> = (0..4)
            .map(|_| match line.next() {
                Some(Up::Says(_, said)) => String::from_utf8(said).unwrap(),
                other => panic!("{other:?}"),
            })
            .collect();
        assert_eq!(heard, ["=60", r#"+1 {"behavior":"deny"}"#, "-1", "=15"]);
        // It is asked, and answers by itself.
        let (_, line) = calls(&format!("{HELLO} read -r here; echo '?'; read -r again; echo \"+1 $again\"")).unwrap();
        assert_eq!(all(&line), [Up::Says(1, b"=60".to_vec())]);
    }

    #[test]
    fn a_line_of_nobody_s_ends_it() {
        for wrong in ["hello", "+1 {}\\n+1 {}", "*9", "{\\\"behavior\\\":\\\"allow\\\"}"] {
            let (_, line) = calls(&format!("{HELLO} printf '+1 {{}}\\n'; printf \"{wrong}\\n\"; sleep 30")).unwrap();
            let began = Instant::now();
            // What came before it was said all right.
            assert_eq!(line.next(), Some(Up::Says(1, b"{}".to_vec())), "{wrong}");
            assert_eq!(all(&line), [], "{wrong}");
            assert!(began.elapsed() < Duration::from_secs(5), "{wrong}");
        }
        // One that never ends.
        let (_, line) =
            calls(&format!("{HELLO} printf '+1 '; head -c 3000000 /dev/zero | tr '\\0' x; sleep 30")).unwrap();
        assert_eq!(all(&line), []);
    }

    #[test]
    fn whoever_does_not_greet_is_no_relay() {
        let why = |script: &str, within: u64| {
            call(machine(script), NUMBER, Duration::from_millis(within)).map(|_| ()).unwrap_err()
        };
        let ended = why("echo nobody here >&2; exit 127", 10_000);
        assert_eq!((ended.code, ended.said.trim(), ended.late), (Some(127), "nobody here", false));
        assert!(!format!("{ended:?}").contains("nobody"), "what it said stands in no log");
        assert!(why("sleep 30", 300).late);
        assert!(why("echo 'nobi-far 2 0123456789abcdef {}'; sleep 30", 10_000).other);
        // Another call's number, and a flood before it.
        assert!(why(&HELLO.replace(NUMBER, "ffffffffffffffff"), 10_000).code.is_some());
        let began = Instant::now();
        why(&format!("yes | head -c 100000; {HELLO} sleep 30"), 10_000);
        assert!(began.elapsed() < Duration::from_secs(5));
        assert!(call(Command::new("/nowhere/ssh"), NUMBER, Duration::from_secs(1)).is_err());
    }

    #[test]
    fn one_thing_is_done_and_over() {
        let within = Duration::from_secs(10);
        let done = ask(machine("cat; echo so >&2; exit 3"), b"hello\n".to_vec(), within);
        assert_eq!((done.said.as_slice(), done.ended.code, done.ended.said.trim()), (&b"hello\n"[..], Some(3), "so"));
        // One that takes nothing, and one that never ends.
        let done = ask(machine("exec <&-; echo no; exit 1"), vec![b'x'; 1 << 20], within);
        assert_eq!((done.said.as_slice(), done.ended.code), (&b"no\n"[..], Some(1)));
        let began = Instant::now();
        let done = ask(machine("echo half; sleep 30"), Vec::new(), Duration::from_millis(300));
        assert!(done.ended.late && done.said.is_empty() && began.elapsed() < Duration::from_secs(5));
        assert!(ask(Command::new("/nowhere/ssh"), Vec::new(), within).ended.code.is_none());
    }

    #[test]
    fn whoever_floods_holds_up_itself() {
        // It writes as fast as it can, four kilobytes at a time, and notes how far it got.
        let note = std::env::temp_dir().join(format!("nobi-flood-{}", std::process::id()));
        let flood = format!(
            "x=$(head -c 4000 /dev/zero | tr '\\0' x); {HELLO} n=0; \
             while :; do n=$((n+1)); echo \"+$n $x\"; echo $n > '{}'; done",
            note.display()
        );
        let (_, line) = calls(&flood).unwrap();
        let far = || std::fs::read_to_string(&note).ok().and_then(|n| n.trim().parse::<u64>().ok()).unwrap_or(0);
        // Nobody takes anything: it stops by itself, at what the pipes hold.
        let mut before = 0;
        let stands = (0..100).any(|_| {
            std::thread::sleep(Duration::from_millis(100));
            let now = far();
            now > 0 && std::mem::replace(&mut before, now) == now
        });
        assert!(stands, "still writing at {before}");
        assert!(matches!(line.next(), Some(Up::Says(1, _))), "and nothing of it was lost");
        drop(line);
        let _ = std::fs::remove_file(&note);
    }

    #[test]
    fn with_the_line_goes_all_that_was_started_for_it() {
        let note = std::env::temp_dir().join(format!("nobi-child-{}", std::process::id()));
        let (_, line) = calls(&format!("sleep 60 & echo $! > '{}'; {HELLO} wait", note.display())).unwrap();
        let other = std::fs::read_to_string(&note).unwrap();
        let _ = std::fs::remove_file(&note);
        // `kill -0` still finds one that has ended and waits to be fetched: its state says which.
        let is_there = || {
            let state = Command::new("ps").args(["-o", "stat=", "-p", other.trim()]).output().unwrap().stdout;
            !state.is_empty() && !state.starts_with(b"Z")
        };
        assert!(is_there());
        drop(line);
        assert!((0..100).any(|_| {
            std::thread::sleep(Duration::from_millis(20));
            !is_there()
        }));
    }

    #[test]
    fn nobody_is_there_after_three_signs_and_not_before() {
        let (_, line) = calls(&format!("{HELLO} sleep 60")).unwrap();
        // As if it had been quiet for long: nobody waits three minutes in a test.
        let ago = |seconds: u64| Instant::now().checked_sub(Duration::from_secs(seconds));
        std::thread::sleep(Duration::from_millis(100));
        *lock(&line.shared.silent) = ago(CALM * 3 - 20);
        assert!(line.shared.left().is_some_and(|left| left > Duration::from_secs(15)));
        *lock(&line.shared.silent) = ago(CALM * 3);
        assert_eq!(line.next(), None);
    }

    #[test]
    fn only_what_may_pass_is_tried_again() {
        let again = [Why::Away, Why::Stopped, Why::NoEngine, Why::NoSsh];
        let not = [Why::Unknown, Why::Changed, Why::Refused, Why::Silent, Why::Settings, Why::NoRelay, Why::OldRelay];
        assert!(again.iter().all(|why| why.may_pass()) && !not.iter().any(|why| why.may_pass()));
    }
}
