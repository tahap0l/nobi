//! `nobi-hook serve <number>`: the relays of this account on one side, the Nobi that called on the other.
//!
//! One thread and `poll`: nobody here ever waits for anybody else. What a relay says goes up as it is, under a number
//! that is used once; what Nobi says to that number goes back to it. Nothing is read, kept or written down on the way.
//!
//! Lines go both ways (`src-tauri/src/far/line.rs` has the other end):
//!
//! | up | | down | |
//! |---|---|---|---|
//! | `+7 {event}` | a relay says this | `+7 {word}` | a word for it |
//! | `-7` | it has hung up | `-7` | there is nothing more to say to it |
//! | `*7` | the word has reached it | | |
//! | `=` | the answer to `=15` | `=15` | Nobi is there, and says so again within 15 s |
//! | `?` | is anybody there? | | |
//! | `!over` | another Nobi has the door now | | |
//!
//! Somebody's computer may fall asleep with the connection standing. So a first word that doesn't come, or a silence
//! too long, shuts the door: from then on whoever knocks is hung up on at once, and its agent goes on as it would
//! without Nobi. The next line from there, whatever it says, opens it again.

use std::fs::File;
use std::io::{ErrorKind, IsTerminal, Read, Write};
use std::os::fd::{AsFd, AsRawFd, OwnedFd, RawFd};
use std::os::unix::net::UnixStream;
use std::path::Path;
use std::time::{Duration, Instant};

use serde_json::json;

use super::door::{self, Door, OVER};
use crate::{CHECK_FLAG, MAX_FRAME};

/// Relays at once: each is an agent that waits, or an event on its way.
const MOST: usize = 16;
/// Those, and whoever is being sent away.
const MOST_AT_THE_DOOR: usize = 64;
/// With more than this on its way up, nobody else is read from.
const MOST_UP: usize = 2 * MAX_FRAME;
/// How long the last words get to leave.
const LAST_WORDS: Duration = Duration::from_millis(200);

/// How long is too long. The tests have less patience.
#[derive(Clone, Copy)]
struct Times {
    /// For the first word on a call. Less than the relay itself waits (`FIRST_WORD` in words.rs).
    first_word: Duration,
    /// A relay that waited this long for a word and then hung up got none (`AFTERWORD` there).
    afterword: Duration,
    /// For the answer to `?`.
    answer: Duration,
    /// For a relay's line: it writes the moment it has come.
    line: Duration,
    /// Until Nobi has said how often it will be heard from.
    beat: Duration,
    /// For a Nobi that has fallen silent, before this ends.
    stays: Duration,
}

const TIMES: Times = Times {
    first_word: Duration::from_millis(2_500),
    afterword: Duration::from_millis(1_400),
    answer: Duration::from_secs(5),
    line: Duration::from_secs(2),
    beat: Duration::from_secs(60),
    stays: Duration::from_secs(600),
};

/// Signs of life missed, one after the other, before nobody is there.
const MISSED: u32 = 3;

/// Somebody at the door.
struct Relay {
    stream: UnixStream,
    came: Instant,
    /// What it has said so far, until its line is whole.
    said: Vec<u8>,
    /// Its number, once its line has gone up.
    number: Option<u64>,
    /// Since when it has waited for its first word.
    waits: Option<Instant>,
    /// Words it hasn't taken yet, and how many.
    owed: Vec<u8>,
    words: usize,
    /// Nothing more is to come for it.
    ends: bool,
    gone: bool,
}

struct Bridge {
    from: File,
    to: File,
    door: Door,
    times: Times,
    relays: Vec<Relay>,
    /// The last number given.
    last: u64,
    up: Vec<u8>,
    down: Vec<u8>,
    /// When Nobi was heard last, and how soon it said it would be again.
    heard: Instant,
    beat: Duration,
    /// Since when the door has been shut.
    shut: Option<Instant>,
    /// Another Nobi has come.
    over: bool,
}

pub fn run(number: &str) -> i32 {
    // By hand there is nobody at the other end.
    if std::io::stdin().is_terminal() || std::io::stdout().is_terminal() {
        return super::WRONG_USE;
    }
    let own = |fd: std::os::fd::BorrowedFd| fd.try_clone_to_owned();
    let (Ok(from), Ok(to)) = (own(std::io::stdin().as_fd()), own(std::io::stdout().as_fd())) else {
        return super::WRONG_USE;
    };
    let door = match Door::open() {
        Ok(door) => door,
        Err(code) => return code,
    };
    let Some(mut bridge) = Bridge::new(from, to, door, TIMES) else { return super::WRONG_USE };
    bridge.say(greeting(number).as_bytes());
    while bridge.turn() {}
    0
}

/// Who is there. `claude`: the folder Claude Code was told to keep its files in, if it was.
fn greeting(number: &str) -> String {
    let folder = |name: &str| std::env::var(name).ok().filter(|folder| Path::new(folder).is_absolute());
    let hello = json!({
        "version": env!("CARGO_PKG_VERSION"),
        "arch": std::env::consts::ARCH,
        "uid": door::me(),
        "home": folder("HOME"),
        "claude": folder("CLAUDE_CONFIG_DIR"),
    });
    format!("nobi-far 1 {number} {hello}")
}

impl Bridge {
    fn new(from: OwnedFd, to: OwnedFd, door: Door, times: Times) -> Option<Self> {
        never_waits(from.as_raw_fd())?;
        never_waits(to.as_raw_fd())?;
        Some(Self {
            from: from.into(),
            to: to.into(),
            door,
            times,
            relays: Vec::new(),
            last: 0,
            up: Vec::new(),
            down: Vec::new(),
            heard: Instant::now(),
            beat: times.beat,
            shut: None,
            over: false,
        })
    }

    /// Waits for the next thing to happen, and sees to it. False: that was all.
    fn turn(&mut self) -> bool {
        let full = self.up.len() > MOST_UP;
        let watch = |fd: RawFd, events: i16| libc::pollfd { fd, events, revents: 0 };
        let mut fds = vec![
            watch(self.from.as_raw_fd(), libc::POLLIN),
            watch(self.to.as_raw_fd(), if self.up.is_empty() { 0 } else { libc::POLLOUT }),
            // A negative number is passed over.
            watch(if self.relays.len() < MOST_AT_THE_DOOR { self.door.listener.as_raw_fd() } else { -1 }, libc::POLLIN),
        ];
        fds.extend(self.relays.iter().map(|relay| {
            let reads = if relay.number.is_some() || !full { libc::POLLIN } else { 0 };
            let writes = if relay.owed.is_empty() { 0 } else { libc::POLLOUT };
            watch(relay.stream.as_raw_fd(), reads | writes)
        }));
        if !poll(&mut fds, self.next_look()) {
            return false;
        }
        // Said of the way up even when nothing is to go there: nobody reads it any more.
        if fds[1].revents & (libc::POLLERR | libc::POLLHUP | libc::POLLNVAL) != 0 {
            return false;
        }
        // Nobi first: what it says may open the door again, or end a wait.
        if fds[0].revents != 0 && !self.hear() {
            return false;
        }
        for (i, fd) in fds[3..].iter().enumerate() {
            if fd.revents != 0 {
                self.attend(i);
            }
            // It has gone, and with the way up full nobody has read that.
            let gone = fd.revents & (libc::POLLERR | libc::POLLHUP) != 0;
            self.relays[i].gone |= gone && full && self.relays[i].number.is_none();
        }
        if fds[2].revents != 0 {
            self.let_in();
        }
        let goes_on = self.keep_time(Instant::now());
        self.relays.retain(|relay| !relay.gone);
        if self.over {
            self.say(b"!over");
            self.last_words();
            return false;
        }
        self.flush() && goes_on
    }

    /// Says a line to Nobi, as soon as it takes it.
    fn say(&mut self, line: &[u8]) {
        self.up.extend_from_slice(line);
        self.up.push(b'\n');
        self.flush();
    }

    /// False once nobody can hear it any more.
    fn flush(&mut self) -> bool {
        match write_to(&mut self.to, &self.up) {
            Some(n) => {
                self.up.drain(..n);
                true
            }
            None => false,
        }
    }

    fn last_words(&mut self) {
        let end = Instant::now() + LAST_WORDS;
        while self.flush() && !self.up.is_empty() && Instant::now() < end {
            std::thread::sleep(Duration::from_millis(5));
        }
    }

    /// Takes what Nobi says. False once it has closed its end.
    fn hear(&mut self) -> bool {
        let mut chunk = [0u8; 16 * 1024];
        loop {
            let n = match self.from.read(&mut chunk) {
                Ok(0) => return false,
                Ok(n) => n,
                Err(err) if err.kind() == ErrorKind::WouldBlock => return true,
                Err(err) if err.kind() == ErrorKind::Interrupted => continue,
                Err(_) => return false,
            };
            let mut rest = &chunk[..n];
            while let Some(end) = rest.iter().position(|&b| b == b'\n') {
                self.down.extend_from_slice(&rest[..end]);
                rest = &rest[end + 1..];
                let line = std::mem::take(&mut self.down);
                self.told(&line);
            }
            self.down.extend_from_slice(rest);
            if self.down.len() > MAX_FRAME + 64 {
                return false;
            }
        }
    }

    fn told(&mut self, line: &[u8]) {
        self.heard = Instant::now();
        self.shut = None;
        let Some((kind, rest)) = line.split_first() else { return };
        let (number, word) = match rest.iter().position(|&b| b == b' ') {
            Some(at) => (&rest[..at], &rest[at + 1..]),
            None => (rest, &rest[..0]),
        };
        let Some(number) = std::str::from_utf8(number).ok().and_then(|text| text.parse::<u64>().ok()) else { return };
        match kind {
            b'=' => {
                self.beat = Duration::from_secs(number.clamp(1, 3_600));
                self.say(b"=");
            }
            b'+' | b'-' => {
                // It may have hung up in the meantime; Nobi has been told.
                let Some(i) = self.relays.iter().position(|relay| relay.number == Some(number)) else { return };
                let relay = &mut self.relays[i];
                relay.waits = None;
                if *kind == b'+' {
                    relay.owed.extend_from_slice(word);
                    relay.owed.push(b'\n');
                    relay.words += 1;
                } else {
                    relay.ends = true;
                }
                self.give(i);
            }
            // A word of a newer Nobi's.
            _ => {}
        }
    }

    /// Hands a relay what it is owed, and hangs up on it after the last of it.
    fn give(&mut self, i: usize) {
        let relay = &mut self.relays[i];
        match write_to(&mut relay.stream, &relay.owed) {
            Some(n) => drop(relay.owed.drain(..n)),
            None => return self.lost(i),
        }
        if !relay.owed.is_empty() {
            return;
        }
        relay.gone |= relay.ends;
        if let Some(number) = relay.number {
            for _ in 0..std::mem::take(&mut relay.words) {
                self.say(format!("*{number}").as_bytes());
            }
        }
    }

    /// Somebody knocks. Only this account can, and the kernel says whether it does.
    fn let_in(&mut self) {
        while self.relays.len() < MOST_AT_THE_DOOR {
            let Ok((stream, _)) = self.door.listener.accept() else { return };
            if crate::linux::peer_uid(&stream) != Some(door::me()) || stream.set_nonblocking(true).is_err() {
                continue;
            }
            self.relays.push(Relay {
                stream,
                came: Instant::now(),
                said: Vec::new(),
                number: None,
                waits: None,
                owed: Vec::new(),
                words: 0,
                ends: false,
                gone: false,
            });
            // It has usually written already.
            self.attend(self.relays.len() - 1);
        }
    }

    /// Listens to a relay, and hands it what it is owed.
    fn attend(&mut self, i: usize) {
        if !self.relays[i].owed.is_empty() {
            self.give(i);
        }
        let mut chunk = [0u8; 16 * 1024];
        while !self.relays[i].gone && (self.relays[i].number.is_some() || self.up.len() <= MOST_UP) {
            let relay = &mut self.relays[i];
            match relay.stream.read(&mut chunk) {
                Ok(0) => return self.lost(i),
                Ok(n) => self.listen_to(i, &chunk[..n]),
                Err(err) if err.kind() == ErrorKind::WouldBlock => return,
                Err(err) if err.kind() == ErrorKind::Interrupted => {}
                Err(_) => return self.lost(i),
            }
        }
    }

    fn listen_to(&mut self, i: usize, part: &[u8]) {
        let room = self.shut.is_none() && self.relays.iter().filter(|relay| relay.number.is_some()).count() < MOST;
        let relay = &mut self.relays[i];
        // After its line a relay only listens.
        if relay.number.is_some() {
            return;
        }
        let end = part.iter().position(|&b| b == b'\n');
        relay.said.extend_from_slice(&part[..end.unwrap_or(part.len())]);
        if relay.said.starts_with(OVER.as_bytes()) {
            self.over = true;
            return;
        }
        // Whoever is sent away is so at once, and not after a megabyte.
        let could_be = OVER.as_bytes().starts_with(&relay.said) && end.is_none();
        if (!room && !could_be) || relay.said.len() > MAX_FRAME {
            relay.gone = true;
            return;
        }
        if end.is_none() {
            return;
        }
        let said = std::mem::take(&mut relay.said);
        self.last += 1;
        relay.number = Some(self.last);
        relay.waits = has_flag(&said).then(Instant::now);
        let mut line = format!("+{} ", self.last).into_bytes();
        line.extend_from_slice(&said);
        self.say(&line);
    }

    /// It has hung up. One that waited in vain says something about Nobi, too.
    fn lost(&mut self, i: usize) {
        let relay = &mut self.relays[i];
        relay.gone = true;
        let in_vain = relay.waits.is_some_and(|since| since.elapsed() >= self.times.afterword);
        if let Some(number) = relay.number {
            self.say(format!("-{number}").as_bytes());
        }
        if in_vain {
            self.shut();
        }
    }

    /// Nobody is there, or so it looks: who waits for a first word goes at once, and is not the last one to hear it.
    fn shut(&mut self) {
        if self.shut.is_some() {
            return;
        }
        self.shut = Some(Instant::now());
        self.hang_up(|relay| relay.waits.is_some());
        self.say(b"?");
    }

    fn hang_up(&mut self, who: impl Fn(&Relay) -> bool) {
        let mut numbers = Vec::new();
        for relay in self.relays.iter_mut().filter(|relay| !relay.gone && who(relay)) {
            relay.gone = true;
            numbers.extend(relay.number);
        }
        for number in numbers {
            self.say(format!("-{number}").as_bytes());
        }
    }

    /// Whatever has taken too long ends here. False: Nobi has been silent for so long that nobody holds this any more,
    /// or the door is no longer ours.
    fn keep_time(&mut self, now: Instant) -> bool {
        let times = self.times;
        let silent = now.saturating_duration_since(self.heard);
        let late = |since: Option<Instant>, most: Duration| {
            since.is_some_and(|since| now.saturating_duration_since(since) >= most)
        };
        for relay in &mut self.relays {
            relay.gone |= relay.number.is_none() && late(Some(relay.came), times.line);
        }
        if self.relays.iter().any(|relay| !relay.gone && late(relay.waits, times.first_word))
            || silent >= self.beat * MISSED
        {
            self.shut();
        }
        // A request waits for a person, and so for longer than any word: until it is clear that nobody is there.
        if late(self.shut, times.answer) {
            self.hang_up(|_| true);
        }
        silent < self.beat * MISSED + times.stays && self.door.is_ours()
    }

    /// How long nothing has to be looked at.
    fn next_look(&self) -> Duration {
        let now = Instant::now();
        let left = |since: Instant, most: Duration| (since + most).saturating_duration_since(now);
        let relays = self.relays.iter().filter_map(|relay| match (relay.number, relay.waits) {
            (None, _) => Some(left(relay.came, self.times.line)),
            (Some(_), Some(since)) => Some(left(since, self.times.first_word)),
            (Some(_), None) => None,
        });
        let silence = self.beat * MISSED;
        let nobi = match self.shut {
            Some(since) if self.relays.iter().any(|relay| relay.number.is_some()) => left(since, self.times.answer),
            Some(_) => left(self.heard, silence + self.times.stays),
            None => left(self.heard, silence),
        };
        // Now and then whether the door is still ours.
        relays.chain([nobi, Duration::from_secs(30)]).min().unwrap_or_default()
    }
}

/// Whether the relay waits for a word (`words.rs`). In a string the quotes would be escaped.
fn has_flag(line: &[u8]) -> bool {
    let flag = format!("\"{CHECK_FLAG}\":true");
    line.windows(flag.len()).any(|part| part == flag.as_bytes())
}

/// From here on reading and writing never wait.
fn never_waits(fd: RawFd) -> Option<()> {
    unsafe {
        let flags = libc::fcntl(fd, libc::F_GETFL);
        (flags >= 0 && libc::fcntl(fd, libc::F_SETFL, flags | libc::O_NONBLOCK) >= 0).then_some(())
    }
}

/// As much as it takes right now. None: nobody is at the other end.
fn write_to(there: &mut impl Write, what: &[u8]) -> Option<usize> {
    let mut done = 0;
    while done < what.len() {
        match there.write(&what[done..]) {
            Ok(0) => return None,
            Ok(n) => done += n,
            Err(err) if err.kind() == ErrorKind::WouldBlock => break,
            Err(err) if err.kind() == ErrorKind::Interrupted => {}
            Err(_) => return None,
        }
    }
    Some(done)
}

/// False when it can't be waited for, which doesn't happen.
fn poll(fds: &mut [libc::pollfd], most: Duration) -> bool {
    // A little later rather than a little too early, and then once more.
    let ms = most.as_millis().min(60_000) as libc::c_int + 1;
    let n = unsafe { libc::poll(fds.as_mut_ptr(), fds.len() as libc::nfds_t, ms) };
    if n < 0 {
        // Interrupted: what stands in the answers means nothing.
        fds.iter_mut().for_each(|fd| fd.revents = 0);
        return std::io::Error::last_os_error().kind() == ErrorKind::Interrupted;
    }
    true
}

#[cfg(test)]
mod tests {
    use super::super::door::tests::Somewhere;
    use super::*;
    use std::io::{BufRead, BufReader};

    /// Quick, so that a test is over soon, and apart from each other by enough for a busy computer.
    const QUICK: Times = Times {
        first_word: Duration::from_millis(400),
        afterword: Duration::from_millis(150),
        answer: Duration::from_millis(600),
        line: Duration::from_millis(500),
        beat: Duration::from_secs(30),
        stays: Duration::from_secs(30),
    };

    /// Nobi's end of a bridge that runs in a thread of its own.
    struct Nobi {
        says: Option<UnixStream>,
        hears: BufReader<UnixStream>,
        place: Somewhere,
        ends: Option<std::thread::JoinHandle<()>>,
    }

    impl Nobi {
        fn calls(tag: &str, times: Times) -> Self {
            let place = Somewhere::new(tag);
            Self::calls_at(place, times)
        }

        fn calls_at(place: Somewhere, times: Times) -> Self {
            let door = Door::open_at(&place.door(), true, Duration::from_secs(5)).unwrap();
            let (from, says) = UnixStream::pair().unwrap();
            let (to, hears) = UnixStream::pair().unwrap();
            let ends = std::thread::spawn(move || {
                let mut bridge = Bridge::new(from.into(), to.into(), door, times).unwrap();
                while bridge.turn() {}
            });
            hears.set_read_timeout(Some(Duration::from_secs(10))).unwrap();
            Self { says: Some(says), hears: BufReader::new(hears), place, ends: Some(ends) }
        }

        fn say(&mut self, line: &str) {
            self.says.as_mut().unwrap().write_all(format!("{line}\n").as_bytes()).unwrap();
        }

        /// The next line, "" at the end.
        fn hears(&mut self) -> String {
            let mut line = String::new();
            self.hears.read_line(&mut line).expect("a line in time");
            line.trim_end().to_string()
        }

        fn knock(&self) -> UnixStream {
            knock(&self.place.door())
        }

        /// It lets go, and the bridge ends. Whether the door has gone with it.
        fn leaves(mut self) -> bool {
            let door = self.place.door();
            assert!(std::fs::symlink_metadata(&door).is_ok());
            drop(self.says.take());
            self.ends.take().unwrap().join().unwrap();
            std::fs::symlink_metadata(&door).is_err()
        }
    }

    fn knock(door: &Path) -> UnixStream {
        let relay = UnixStream::connect(door).unwrap();
        relay.set_read_timeout(Some(Duration::from_secs(10))).unwrap();
        relay
    }

    fn says(mut relay: &UnixStream, line: &str) {
        // Whoever is sent away may find the door shut before it has said all.
        let _ = relay.write_all(format!("{line}\n").as_bytes());
    }

    /// What a relay hears until it is hung up on, and how long that took.
    fn hears(mut relay: &UnixStream) -> (String, Duration) {
        let (mut all, began) = (Vec::new(), Instant::now());
        let mut chunk = [0u8; 1024];
        loop {
            match relay.read(&mut chunk) {
                Ok(0) => break,
                Ok(n) => all.extend_from_slice(&chunk[..n]),
                Err(err) if err.kind() == ErrorKind::ConnectionReset => break,
                Err(err) => panic!("nobody hung up: {err}"),
            }
        }
        (String::from_utf8(all).unwrap(), began.elapsed())
    }

    const CALL: &str = r#"{"hook_event_name":"PreToolUse","nobi_check":true}"#;
    const ASKS: &str = r#"{"hook_event_name":"PermissionRequest"}"#;

    #[test]
    fn a_word_finds_its_way_there_and_back() {
        let mut nobi = Nobi::calls("way", QUICK);
        let (one, two) = (nobi.knock(), nobi.knock());
        says(&one, CALL);
        assert_eq!(nobi.hears(), format!("+1 {CALL}"));
        says(&two, ASKS);
        assert_eq!(nobi.hears(), format!("+2 {ASKS}"));
        // Each hears its own, more than once if there is more to say, and nobody else's.
        nobi.say(r#"+2 {"behavior":"allow"}"#);
        nobi.say("-2");
        assert_eq!(nobi.hears(), "*2");
        assert_eq!(hears(&two).0, "{\"behavior\":\"allow\"}\n");
        nobi.say(r#"+1 {"behavior":"hold","ms":9000}"#);
        nobi.say(r#"+1 {"behavior":"deny"}"#);
        nobi.say("-1");
        assert_eq!((nobi.hears(), nobi.hears()), ("*1".into(), "*1".into()));
        assert_eq!(hears(&one).0, "{\"behavior\":\"hold\",\"ms\":9000}\n{\"behavior\":\"deny\"}\n");
        // An event nobody waits on, and a number that is over.
        says(&nobi.knock(), r#"{"hook_event_name":"SessionEnd"}"#);
        assert_eq!(nobi.hears(), r#"+3 {"hook_event_name":"SessionEnd"}"#);
        assert_eq!(nobi.hears(), "-3");
        nobi.say(r#"+3 {"behavior":"allow"}"#);
        nobi.say("=30");
        assert_eq!(nobi.hears(), "=", "no word of it, and nothing wrong");
        assert!(nobi.leaves(), "the door went with the call");
    }

    #[test]
    fn it_ends_when_nobody_reads_it() {
        let nobi = Nobi::calls("unread", QUICK);
        let Nobi { says, hears, place, ends } = nobi;
        // Only the way up is gone: nothing was to go there, and it is noticed all the same.
        drop(hears);
        ends.unwrap().join().unwrap();
        assert!(says.is_some() && std::fs::symlink_metadata(place.door()).is_err());
    }

    #[test]
    fn a_relay_that_goes_is_heard_of_at_once() {
        let mut nobi = Nobi::calls("goes", QUICK);
        let relay = nobi.knock();
        says(&relay, ASKS);
        nobi.hears();
        let began = Instant::now();
        drop(relay);
        assert_eq!(nobi.hears(), "-1");
        assert!(began.elapsed() < Duration::from_millis(300));
        // Somebody pressed Escape: that says nothing about Nobi, and the door stays open.
        let relay = nobi.knock();
        says(&relay, CALL);
        nobi.hears();
        drop(relay);
        assert_eq!(nobi.hears(), "-2");
        says(&nobi.knock(), CALL);
        assert_eq!(nobi.hears(), format!("+3 {CALL}"));
    }

    #[test]
    fn a_computer_asleep_costs_one_call_and_then_none() {
        let mut nobi = Nobi::calls("sleeps", QUICK);
        let (waits, asks) = (nobi.knock(), nobi.knock());
        says(&asks, ASKS);
        nobi.hears();
        says(&waits, CALL);
        nobi.hears();
        let (word, took) = hears(&waits);
        assert!(word.is_empty() && took >= Duration::from_millis(300), "{took:?}");
        // The next ones are told at once, a request and the largest line there is too.
        for line in [CALL, ASKS, &format!("{{\"x\":\"{}\"}}", "y".repeat(900_000))] {
            let relay = nobi.knock();
            let began = Instant::now();
            says(&relay, line);
            assert!(hears(&relay).0.is_empty() && began.elapsed() < Duration::from_millis(250));
        }
        // The one that waits for a person goes as well, once it is clear that nobody is there.
        assert!(hears(&asks).1 < Duration::from_millis(1_500));
        assert_eq!((nobi.hears(), nobi.hears(), nobi.hears()), ("-2".into(), "?".into(), "-1".into()));
        // It wakes, and says nothing but that.
        nobi.say("=30");
        assert_eq!(nobi.hears(), "=");
        says(&nobi.knock(), CALL);
        assert_eq!(nobi.hears(), format!("+3 {CALL}"));
    }

    #[test]
    fn a_request_outlives_one_late_word() {
        let mut nobi = Nobi::calls("late", QUICK);
        let (asks, waits) = (nobi.knock(), nobi.knock());
        says(&asks, ASKS);
        nobi.hears();
        says(&waits, CALL);
        nobi.hears();
        assert_eq!((nobi.hears(), nobi.hears()), ("-2".into(), "?".into()));
        nobi.say("=30");
        assert_eq!(nobi.hears(), "=");
        std::thread::sleep(QUICK.answer + Duration::from_millis(200));
        nobi.say(r#"+1 {"behavior":"allow"}"#);
        nobi.say("-1");
        assert_eq!(hears(&asks).0, "{\"behavior\":\"allow\"}\n");
    }

    #[test]
    fn a_word_that_was_waited_for_in_vain_shuts_the_door_too() {
        let mut nobi = Nobi::calls("vain", QUICK);
        let relay = nobi.knock();
        says(&relay, r#"{"hook_event_name":"PostToolUse","nobi_check":true}"#);
        nobi.hears();
        // The relay itself gives up first, after a call.
        std::thread::sleep(QUICK.afterword + Duration::from_millis(60));
        drop(relay);
        assert_eq!((nobi.hears(), nobi.hears()), ("-1".into(), "?".into()));
        let relay = nobi.knock();
        says(&relay, CALL);
        assert!(hears(&relay).1 < Duration::from_millis(250));
    }

    #[test]
    fn silence_shuts_it_and_a_long_one_ends_it() {
        let times = Times { stays: Duration::from_millis(700), ..QUICK };
        let mut nobi = Nobi::calls("silent", times);
        nobi.say("=1");
        assert_eq!(nobi.hears(), "=");
        let asks = nobi.knock();
        says(&asks, ASKS);
        nobi.hears();
        let (word, took) = hears(&asks);
        assert!(word.is_empty() && took >= Duration::from_millis(2_500), "three signs missed: {took:?}");
        assert_eq!((nobi.hears(), nobi.hears(), nobi.hears()), ("?".into(), "-1".into(), String::new()));
    }

    #[test]
    fn only_so_many_come_in() {
        let mut nobi = Nobi::calls("many", QUICK);
        let all: Vec<_> = (0..MOST).map(|_| nobi.knock()).collect();
        for relay in &all {
            says(relay, ASKS);
            nobi.hears();
        }
        let one_more = nobi.knock();
        says(&one_more, ASKS);
        assert!(hears(&one_more).1 < Duration::from_millis(250));
        drop(all);
        for _ in 0..MOST {
            assert!(nobi.hears().starts_with('-'));
        }
        says(&nobi.knock(), ASKS);
        assert_eq!(nobi.hears(), format!("+{} {ASKS}", MOST + 1));
    }

    #[test]
    fn what_is_no_line_goes_nowhere() {
        let mut nobi = Nobi::calls("line", QUICK);
        // One that says nothing, one that never ends its line, and one that is larger than any.
        let (silent, endless, large) = (nobi.knock(), nobi.knock(), nobi.knock());
        (&endless).write_all(b"{\"hook_event_name\":").unwrap();
        let big = vec![b'x'; MAX_FRAME + 2];
        let _ = (&large).write_all(&big);
        assert!(hears(&large).1 < Duration::from_millis(400));
        assert!(hears(&silent).1 < Duration::from_secs(2) && hears(&endless).1 < Duration::from_secs(2));
        says(&nobi.knock(), ASKS);
        assert_eq!(nobi.hears(), format!("+1 {ASKS}"), "no number was spent on them");
    }

    #[test]
    fn a_nobi_that_reads_nothing_holds_nobody() {
        let nobi = Nobi::calls("deaf", QUICK);
        let large = format!("{{\"nobi_check\":true,\"x\":\"{}\"}}", "y".repeat(900_000));
        let began = Instant::now();
        let all: Vec<_> = (0..6).map(|_| nobi.knock()).collect();
        std::thread::scope(|scope| {
            for relay in &all {
                scope.spawn(|| {
                    says(relay, &large);
                    hears(relay)
                });
            }
        });
        assert!(began.elapsed() < Duration::from_secs(3), "{:?}", began.elapsed());
    }

    #[test]
    fn the_newest_nobi_has_the_door() {
        let mut first = Nobi::calls("newest", QUICK);
        let door = first.place.door();
        let asks = first.knock();
        says(&asks, ASKS);
        first.hears();
        // The folder is the same one; the tests' own must not go with the first.
        let same = Somewhere(first.place.0.clone());
        let mut second = Nobi::calls_at(same, QUICK);
        assert_eq!((first.hears(), first.hears()), ("!over".into(), String::new()));
        assert!(hears(&asks).0.is_empty(), "its request is asked elsewhere");
        says(&knock(&door), CALL);
        assert_eq!(second.hears(), format!("+1 {CALL}"));
        // Also one whose computer is asleep, with its door shut.
        let mut waits = second.knock();
        says(&waits, CALL);
        while hears(&waits).1 > Duration::from_millis(200) {
            waits = second.knock();
            says(&waits, CALL);
        }
        let same = Somewhere(second.place.0.clone());
        let mut third = Nobi::calls_at(same, QUICK);
        says(&knock(&door), CALL);
        assert_eq!(third.hears(), format!("+1 {CALL}"));
    }

    #[test]
    fn it_says_who_is_there_and_nothing_else() {
        let number = "0123456789abcdef";
        let line = greeting(number);
        let hello = line.strip_prefix("nobi-far 1 0123456789abcdef ").unwrap();
        let hello: serde_json::Value = serde_json::from_str(hello).unwrap();
        let mut says: Vec<_> = hello.as_object().unwrap().keys().cloned().collect();
        says.sort();
        assert_eq!(says, ["arch", "claude", "home", "uid", "version"]);
        assert_eq!(hello["version"], env!("CARGO_PKG_VERSION"));
        assert!(has_flag(CALL.as_bytes()) && !has_flag(ASKS.as_bytes()));
        assert!(!has_flag(br#"{"command":"echo \"nobi_check\":true"}"#), "in a command it is text");
    }
}
