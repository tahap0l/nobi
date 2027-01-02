//! The way to a Claude Code session that waits.
//!
//! A session at work hears the user through its hooks (`tell.rs`); one that waits runs none. Claude Code
//! loads Nobi's mod (`claude_mod/register.js`), which has the relay wait for the user's words once per session
//! (hook/src/post.rs), and submits them there as if they had been typed.
//!
//! Whoever waits so is believed only if the session's own Claude Code started it, as its events have said
//! which process that is. A connection of this kind stays open for as long as the session does, so it has
//! places of its own and never one that a request could need.
//!
//! A message is sent once. It is good for a moment (`LASTS`): what has not begun by then never will, and the
//! user, who is told so, can paste it without its coming twice.
//!
//! The same way goes what the user presses for on a session's page and only Claude Code itself can do (`Errand`).

use std::collections::{HashMap, VecDeque};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tokio::sync::{mpsc, oneshot, Semaphore};

use crate::far::Here;
use crate::pipe::{self, Conn};
use crate::{programs, pulse, tell};

/// What the relay says it is, in the place of a hook's event.
pub const EVENT: &str = "Words";
/// Sessions that are listened for at once.
const MOST: usize = 64;
static PLACES: Semaphore = Semaphore::const_new(MOST);
/// How long after it was sent a message may still be submitted.
const LASTS: Duration = Duration::from_secs(3);
/// How long the user waits to hear what came of it.
const PROOF: Duration = Duration::from_secs(4);

/// What came of a message.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Came {
    /// The session has begun with it.
    Took,
    /// It is at work after all.
    Busy,
    /// The user has stopped it, and nobody else may begin a turn: the message stands in its box, for them to send.
    Filled,
    /// Claude Code wouldn't have it, or nobody said anything in time.
    Unsaid,
    /// Nobody listens for this session.
    Nobody,
}

/// What the island has to hear of.
#[derive(Debug, PartialEq)]
pub enum News<'a> {
    /// A session has loaded the mod: what is written to it goes straight in.
    Listens(&'a str),
    /// Claude Code took a message into its queue and threw it out after all: the text is the user's again.
    Lost(&'a str, String),
}

/// What the mod does beside handing on words.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Errand<'a> {
    /// Compacts the conversation, as `/compact` does. Not under a turn: Claude Code won't.
    Compact,
    /// Ends the command of this name that the agent left running, without waking the agent.
    Stop(&'a str),
}

/// The first of the mods that can be asked for anything but words (`KNOWS` in register.js).
const RUNS_ERRANDS: u64 = 2;

struct Listener {
    number: u64,
    session: String,
    /// Which mod it is; one that doesn't say is the first.
    knows: u64,
    /// The processes above it, nearest first.
    above: Vec<(u32, String)>,
    tx: mpsc::UnboundedSender<(u64, String)>,
}

/// A message on its way, or an errand, which has no text.
struct Sent {
    session: String,
    text: Option<String>,
    came: oneshot::Sender<Came>,
}

static LISTENERS: Mutex<Vec<Listener>> = Mutex::new(Vec::new());
static SENT: LazyLock<Mutex<HashMap<u64, Sent>>> = LazyLock::new(Mutex::default);
/// Taken into Claude Code's queue as their time was over, and not heard of since: number, session, text.
static IN_LINE: Mutex<VecDeque<(u64, String, String)>> = Mutex::new(VecDeque::new());
/// A queue of Claude Code's empties itself as its turn ends: nobody has more than a few in it.
const MOST_IN_LINE: usize = 16;
static NEXT: AtomicU64 = AtomicU64::new(1);

fn listeners() -> MutexGuard<'static, Vec<Listener>> {
    LISTENERS.lock().unwrap_or_else(PoisonError::into_inner)
}

fn sent() -> MutexGuard<'static, HashMap<u64, Sent>> {
    SENT.lock().unwrap_or_else(PoisonError::into_inner)
}

fn in_line() -> MutexGuard<'static, VecDeque<(u64, String, String)>> {
    IN_LINE.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Whether the session's Claude Code, process `agent`, started what has these processes above it: itself or
/// through a second process of the same program. What a command of its agent's starts has a shell in between.
fn is_from(above: &[(u32, String)], agent: u32) -> bool {
    let Some(at) = above.iter().position(|(pid, _)| *pid == agent) else { return false };
    above[..at].iter().all(|(_, name)| *name == above[at].1)
}

/// Serves the relay that said `EVENT`, for as long as it stays: one that listens for its session, or that
/// tells what came of a message.
pub(crate) async fn serve<C: Conn>(pipe: &mut C, says: &Value, above: Vec<(u32, String)>, tell: impl Fn(News)) {
    let session = says["session_id"].as_str().unwrap_or_default();
    if session.is_empty() || session.len() > 100 {
        return;
    }
    if let Some(letter) = says.get("nobi_letter") {
        let from_there = programs::agent_of(session).is_some_and(|agent| is_from(&above, agent));
        let came = match letter["came"].as_str() {
            Some("took") => Came::Took,
            Some("busy") => Came::Busy,
            Some("filled") => Came::Filled,
            _ => Came::Unsaid,
        };
        if let Some(number) = letter["id"].as_u64().filter(|_| from_there) {
            if let Some(text) = settled(number, session, came) {
                tell(News::Lost(session, text));
            }
        }
        return;
    }
    let Ok(_place) = PLACES.try_acquire() else { return };
    let (number, mut words) = listen(session, above, says["nobi_mod"].as_u64().unwrap_or(1));
    if hears(session) {
        tell(News::Listens(session));
    }
    loop {
        tokio::select! {
            () = pipe::hung_up(pipe) => break,
            word = words.recv() => {
                let Some((message, line)) = word else {
                    pipe::deliver(pipe, &json!({ "over": true })).await;
                    break;
                };
                if !pipe::deliver(pipe, &line).await {
                    settle(message, |_| true, Came::Unsaid);
                    break;
                }
            }
        }
    }
    listeners().retain(|listener| listener.number != number);
}

/// Adds a listener. The one the same process had for this session before is over: a mod that was loaded anew.
fn listen(session: &str, above: Vec<(u32, String)>, knows: u64) -> (u64, mpsc::UnboundedReceiver<(u64, String)>) {
    let (tx, rx) = mpsc::unbounded_channel();
    let number = NEXT.fetch_add(1, Ordering::Relaxed);
    let mut all = listeners();
    let boss = |above: &[(u32, String)]| above.first().map(|(pid, _)| *pid);
    all.retain(|other| other.session != session || boss(&other.above) != boss(&above));
    all.push(Listener { number, session: session.to_string(), knows, above, tx });
    (number, rx)
}

/// Nobody is to listen any more: the connection to Claude Code was taken out.
pub fn over() {
    listeners().clear();
}

/// The listener for the session whose word counts, and what `look` makes of it.
fn with_listener<T>(session: &str, look: impl FnOnce(&Listener) -> T) -> Option<T> {
    let agent = programs::agent_of(session)?;
    let all = listeners();
    let mut its = all.iter().rev().filter(|listener| listener.session == session);
    its.find(|listener| is_from(&listener.above, agent)).map(look)
}

/// Whether somebody listens for the session whose word counts.
pub fn hears(session: &str) -> bool {
    with_listener(session, |_| ()).is_some()
}

/// Whether that somebody runs errands as well.
pub fn runs_errands(session: &str) -> bool {
    with_listener(session, |listener| listener.knows >= RUNS_ERRANDS) == Some(true)
}

/// Whoever waits to hear what came of a message hears it; the message, if somebody did.
fn settle(number: u64, is_it: impl FnOnce(&Sent) -> bool, came: Came) -> Option<String> {
    let mut all = sent();
    let sent = all.get(&number).is_some_and(is_it).then(|| all.remove(&number)).flatten()?;
    let _ = sent.came.send(came);
    sent.text
}

/// The same from the session's mod, which may have to take it back: the text, if a message that counted as
/// taken came to nothing.
fn settled(number: u64, session: &str, came: Came) -> Option<String> {
    let text = settle(number, |sent| sent.session == session, came);
    let mut line = in_line();
    if let (Some(text), Came::Took) = (&text, came) {
        line.push_back((number, session.to_string(), text.clone()));
        let extra = line.len().saturating_sub(MOST_IN_LINE);
        line.drain(..extra);
    }
    let at = line.iter().position(|(n, its, _)| *n == number && its == session).filter(|_| came == Came::Unsaid)?;
    line.remove(at).map(|(.., text)| text)
}

/// Has `text` submitted in a session that waits, and says what came of it, at most `PROOF` later.
pub async fn say(session: &str, text: &str) -> Came {
    // Claude Code runs no command that a mod submits, and says so in the terminal.
    if text.trim_start().starts_with('/') {
        return Came::Nobody;
    }
    send(session, json!({ "say": text }), Some(text), 1).await
}

/// Has the session's mod do what the user pressed for. `Took`: it has begun, or is done.
pub async fn ask(session: &str, errand: Errand<'_>) -> Came {
    let line = match errand {
        Errand::Compact => json!({ "do": "compact" }),
        Errand::Stop(task) => {
            stopped().push_back((session.to_string(), task.to_string(), Instant::now()));
            json!({ "do": "stop", "task": task })
        }
    };
    send(session, line, None, RUNS_ERRANDS).await
}

/// The commands that were to end so, not long ago: session, name, when.
static STOPPED: Mutex<VecDeque<(String, String, Instant)>> = Mutex::new(VecDeque::new());
/// Claude Code tells of one within moments.
const TELLS_OF_IT: Duration = Duration::from_secs(20);

fn stopped() -> MutexGuard<'static, VecDeque<(String, String, Instant)>> {
    let mut all = STOPPED.lock().unwrap_or_else(PoisonError::into_inner);
    all.retain(|(.., at)| at.elapsed() < TELLS_OF_IT);
    all
}

/// Whether an event tells of an errand of ours. Claude Code runs its hooks for the end of a command as if its agent had
/// ended it, and a turn would seem to begin with that and never be over.
pub fn is_errand(event: &Value) -> bool {
    let of = |key: &str| event[key].as_str().unwrap_or_default();
    let (session, task) = (of("session_id"), event["tool_input"]["task_id"].as_str().unwrap_or_default());
    of("tool_name") == "TaskStop" && stopped().iter().any(|(whose, its, _)| whose == session && its == task)
}

/// `line` with its number and its time, to a mod that `knows` as much.
async fn send(session: &str, mut line: Value, text: Option<&str>, knows: u64) -> Came {
    let number = NEXT.fetch_add(1, Ordering::Relaxed);
    let (came, proof) = oneshot::channel();
    sent().insert(number, Sent { session: session.to_string(), text: text.map(String::from), came });
    let until = crate::audit::now_ms() + LASTS.as_millis() as u64;
    (line["id"], line["until"]) = (json!(number), json!(until));
    let went = with_listener(session, |to| to.knows >= knows && to.tx.send((number, line.to_string())).is_ok());
    let came = match went {
        Some(true) => tokio::time::timeout(PROOF, proof).await.ok().and_then(Result::ok).unwrap_or(Came::Unsaid),
        _ => Came::Nobody,
    };
    sent().remove(&number);
    came
}

/// How long a session at work is taken at its last word on how full its context is.
const FIGURES_KEEP: Duration = Duration::from_secs(10);

/// Somebody looks: whoever is in the middle of a turn is asked how full its context is by now. It says so by
/// itself as each turn ends, and its answer comes in as its status line's would.
pub fn ask_for_figures<'a>(sessions: impl Iterator<Item = &'a str>) {
    static ASKED: LazyLock<Mutex<HashMap<String, Instant>>> = LazyLock::new(Mutex::default);
    let mut asked = ASKED.lock().unwrap_or_else(PoisonError::into_inner);
    asked.retain(|_, at| at.elapsed() < FIGURES_KEEP);
    for session in sessions.filter(|session| pulse::says(session) == Some(pulse::Says::Busy)) {
        if asked.contains_key(session) {
            continue;
        }
        let number = NEXT.fetch_add(1, Ordering::Relaxed);
        let until = crate::audit::now_ms() + LASTS.as_millis() as u64;
        let line = json!({ "do": "usage", "id": number, "until": until }).to_string();
        let went = with_listener(session, |to| to.knows >= RUNS_ERRANDS && to.tx.send((number, line)).is_ok());
        if went == Some(true) {
            asked.insert(session.to_string(), Instant::now());
        }
    }
}

/// The session was asked `prompt`. If that is what the user has just written here, it has arrived.
pub fn asked(session: &Here, prompt: &str) {
    in_line().retain(|(_, its, text)| its != session || !is_same(text, prompt));
    let mut all = sent();
    let is_it = |sent: &Sent| sent.session == *session && sent.text.as_ref().is_some_and(|text| is_same(text, prompt));
    let number = all.iter().find(|(_, sent)| is_it(sent)).map(|(n, _)| *n);
    if let Some(sent) = number.and_then(|number| all.remove(&number)) {
        let _ = sent.came.send(Came::Took);
    }
}

/// Whether a prompt, which the relay hands on up to a length, is this text.
fn is_same(text: &str, prompt: &str) -> bool {
    match prompt.strip_suffix('…') {
        Some(start) if start.len() > 1_900 && text.len() > start.len() => text.starts_with(start),
        _ => tell::clean(prompt) == text,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use programs::ONE_BY_ONE;
    use tokio::io::{AsyncBufReadExt, BufReader, DuplexStream};

    impl Conn for DuplexStream {
        async fn close(&mut self) {}
    }

    fn above(pid: u32) -> Vec<(u32, String)> {
        vec![(pid, "claude".into()), (3, "zsh".into())]
    }

    /// A relay of that session, started by process `pid`, and what it is sent.
    fn relay(session: &str, pid: u32) -> BufReader<DuplexStream> {
        relay_of(session, pid, json!({}))
    }

    /// The same for a mod that says of itself what it `knows`.
    fn relay_of(session: &str, pid: u32, knows: Value) -> BufReader<DuplexStream> {
        let (mut app, relay) = tokio::io::duplex(1 << 16);
        let mut says = json!({ "hook_event_name": EVENT, "session_id": session });
        says.as_object_mut().unwrap().extend(knows.as_object().unwrap().clone());
        tokio::spawn(async move { serve(&mut app, &says, above(pid), |_| {}).await });
        BufReader::new(relay)
    }

    async fn line(relay: &mut BufReader<DuplexStream>) -> Value {
        let mut line = String::new();
        tokio::time::timeout(Duration::from_secs(5), relay.read_line(&mut line)).await.unwrap().unwrap();
        serde_json::from_str(&line).unwrap_or(Value::Null)
    }

    async fn report(session: &str, pid: u32, id: &Value, came: &str) {
        let (mut app, _relay) = tokio::io::duplex(1024);
        let says = json!({ "session_id": session, "nobi_letter": { "id": id, "came": came } });
        serve(&mut app, &says, above(pid), |_| {}).await;
    }

    #[tokio::test]
    async fn a_message_reaches_the_session_that_waits_and_what_came_of_it_comes_back() {
        let _alone = ONE_BY_ONE.lock().await;
        let s = "post-1";
        assert_eq!(say(s, "hi").await, Came::Nobody, "a session nobody knows");
        programs::runs_as(s, 4_100_000_001);
        let mut relay = relay(s, 4_100_000_001);
        while !hears(s) {
            tokio::task::yield_now().await;
        }
        let words = [("took", Came::Took), ("busy", Came::Busy), ("filled", Came::Filled), ("dropped", Came::Unsaid)];
        for (word, came) in words {
            let said = tokio::spawn(say(s, "use pnpm\nnot npm"));
            let got = line(&mut relay).await;
            assert_eq!(got["say"], "use pnpm\nnot npm");
            let left = got["until"].as_u64().unwrap().saturating_sub(crate::audit::now_ms());
            assert!(left > 1_000 && left <= LASTS.as_millis() as u64 && LASTS < PROOF, "{left}");
            // Neither another process nor another session can speak for it.
            report(s, 4_100_000_009, &got["id"], "dropped").await;
            report("post-other", 4_100_000_001, &got["id"], "dropped").await;
            assert!(!said.is_finished());
            report(s, 4_100_000_001, &got["id"], word).await;
            assert_eq!(said.await.unwrap(), came);
        }
        // The session's own event is as good, for that text and that session alone.
        let said = tokio::spawn(say(s, "and test it"));
        line(&mut relay).await;
        asked(&"post-other".into(), "and test it");
        asked(&s.into(), "something else");
        assert!(!said.is_finished());
        asked(&s.into(), "and test it\n");
        assert_eq!(said.await.unwrap(), Came::Took);
        assert!(sent().values().all(|sent| sent.session != s));
        // Its time was over with the message in Claude Code's queue: that counts as taken, until it is thrown out.
        let lost = |number: u64| settled(number, s, Came::Unsaid);
        for (heard_of, back) in [(false, Some("late".to_string())), (true, None)] {
            let said = tokio::spawn(say(s, "late"));
            let got = line(&mut relay).await;
            let number = got["id"].as_u64().unwrap();
            report(s, 4_100_000_001, &got["id"], "took").await;
            assert_eq!(said.await.unwrap(), Came::Took);
            if heard_of {
                asked(&s.into(), "late");
            }
            assert_eq!((settled(number, "post-other", Came::Unsaid), lost(number), lost(number)), (None, back, None));
        }
        // A command is the user's to type.
        assert_eq!(say(s, "/clear").await, Came::Nobody);
        programs::left(s);
    }

    #[tokio::test]
    async fn what_only_claude_code_can_do_is_asked_of_a_mod_that_knows_how() {
        let _alone = ONE_BY_ONE.lock().await;
        let (s, old) = ("post-errand", "post-errand-old");
        programs::runs_as(s, 4_100_000_031);
        programs::runs_as(old, 4_100_000_032);
        let mut new_one = relay_of(s, 4_100_000_031, json!({ "nobi_mod": 2 }));
        let _old_one = relay(old, 4_100_000_032);
        while !hears(s) || !hears(old) {
            tokio::task::yield_now().await;
        }
        assert!(runs_errands(s) && !runs_errands(old));
        assert_eq!(ask(old, Errand::Compact).await, Came::Nobody, "it would let the line lie");
        for (errand, line_of) in [
            (Errand::Compact, json!({ "do": "compact" })),
            (Errand::Stop("bhf8vac8v"), json!({ "do": "stop", "task": "bhf8vac8v" })),
        ] {
            for (word, came) in [("took", Came::Took), ("dropped", Came::Unsaid)] {
                let asked_for = tokio::spawn(async move { ask(s, errand).await });
                let mut got = line(&mut new_one).await;
                // A prompt that has no text is none of these.
                asked(&s.into(), "");
                assert!(!asked_for.is_finished());
                report(s, 4_100_000_031, &got["id"], word).await;
                assert_eq!(asked_for.await.unwrap(), came);
                let fields = got.as_object_mut().unwrap();
                assert!(fields.shift_remove("id").is_some() && fields.shift_remove("until").is_some());
                assert_eq!(got, line_of);
            }
        }
        assert!(sent().values().all(|sent| sent.session != s) && in_line().iter().all(|(_, its, _)| its != s));
        // Its hooks tell of the end of the command, as if the agent had ended it.
        let tells = |session: &str, tool: &str, task: &str| {
            is_errand(&json!({ "session_id": session, "tool_name": tool, "tool_input": { "task_id": task } }))
        };
        assert!(tells(s, "TaskStop", "bhf8vac8v"));
        assert!(!tells(s, "TaskStop", "another") && !tells(old, "TaskStop", "bhf8vac8v"), "the agent's own");
        assert!(!tells(s, "TaskOutput", "bhf8vac8v") && !is_errand(&json!({ "hook_event_name": "Stop" })));
        programs::left(s);
        programs::left(old);
    }

    #[tokio::test]
    async fn only_whom_the_session_s_own_claude_code_started_is_believed() {
        let _alone = ONE_BY_ONE.lock().await;
        let s = "post-2";
        programs::runs_as(s, 4_100_000_002);
        let _somebody = relay(s, 4_100_000_022);
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert!(!hears(s) && say(s, "secret").await == Came::Nobody);
        // The right one comes, and a stranger's coming after it changes nothing.
        let mut first = relay(s, 4_100_000_002);
        while !hears(s) {
            tokio::task::yield_now().await;
        }
        let _stranger = relay(s, 4_100_000_023);
        tokio::time::sleep(Duration::from_millis(50)).await;
        let said = tokio::spawn(say(s, "for you"));
        let got = line(&mut first).await;
        assert_eq!(got["say"], "for you");
        report(s, 4_100_000_002, &got["id"], "took").await;
        assert_eq!(said.await.unwrap(), Came::Took);
        // The mod was loaded anew: the older one ends, and only that.
        let mut second = relay(s, 4_100_000_002);
        assert_eq!(line(&mut first).await, json!({ "over": true }));
        assert_eq!(line(&mut first).await, Value::Null, "and its connection is closed");
        let said = tokio::spawn(say(s, "again"));
        let got = line(&mut second).await;
        report(s, 4_100_000_002, &got["id"], "took").await;
        assert_eq!(said.await.unwrap(), Came::Took);
        // It hangs up: nobody listens, and nobody is made to wait for it.
        drop(second);
        while hears(s) {
            tokio::task::yield_now().await;
        }
        assert_eq!(say(s, "gone").await, Came::Nobody);
        programs::left(s);
    }

    #[test]
    fn a_command_of_the_agent_s_is_not_its_claude_code() {
        let of = |names: &[&str]| -> Vec<(u32, String)> {
            names.iter().enumerate().map(|(i, name)| (10 + i as u32, name.to_string())).collect()
        };
        assert!(is_from(&of(&["claude", "zsh", "kitty"]), 10));
        assert!(is_from(&of(&["claude", "claude", "zsh"]), 11), "a second process of the same program");
        assert!(!is_from(&of(&["bash", "claude", "zsh"]), 11));
        assert!(!is_from(&of(&["node", "claude"]), 11), "an MCP server");
        assert!(!is_from(&of(&["claude"]), 11) && !is_from(&[], 11));
    }

    #[test]
    fn a_long_prompt_is_known_by_its_beginning() {
        let text = "é".repeat(1_500);
        assert!(is_same(&text, &format!("{}…", &text[..2_000])));
        assert!(!is_same(&text, &format!("{}…", "e".repeat(2_000))));
        assert!(is_same("wait…", " wait…\r\n") && !is_same("wait… no", "wait…"));
    }

    #[tokio::test]
    async fn there_are_places_for_so_many_and_they_are_used_again() {
        let _alone = ONE_BY_ONE.lock().await;
        let mut stay: Vec<_> =
            (0..MOST + 20).map(|i| relay(&format!("post-many-{i}"), 4_100_100_000 + i as u32)).collect();
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert!(listeners().iter().filter(|l| l.session.starts_with("post-many-")).count() <= MOST);
        // One too many is sent away, and finds a place once another has gone.
        assert_eq!(line(stay.last_mut().unwrap()).await, Value::Null);
        stay.clear();
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert!(listeners().iter().all(|l| !l.session.starts_with("post-many-")));
    }
}
