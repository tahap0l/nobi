//! The user's own Codex as the way to a talk: `codex app-server`, which speaks in lines of JSON.
//!
//! The sign-in is Codex's. All that Nobi learns of it is whether it is one with ChatGPT, and on which plan.
//! Codex hands the page's offer to OpenAI and brings the answer back, and keeps a line of its own to the
//! talk: over that it would do the work the voice asks for. That work is Nobi's, so a turn of Codex's is
//! ended the moment it begins, before it has sent anything. Its thread is kept nowhere, stands in an empty
//! folder, may only read, and has none of the user's servers, hooks, apps or tools.
//!
//! These methods are marked experimental, and do change. Tried with Codex 0.160 and 0.180.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::Path;
use std::process::{Child, ChildStderr, ChildStdin, ChildStdout, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde_json::{json, Map, Value};

use super::notes::Notes;
use super::own::{self, Codex};
use super::Why;

/// It is there in half a second, but for the first time after it was fetched or updated, when a virus scanner reads all
/// of its 400 MB first.
const STARTS: Duration = Duration::from_secs(60);
/// What it can say without a network.
const SAYS: Duration = Duration::from_secs(10);
/// What it has to ask OpenAI for. Without a network Codex gives up after 12 to 14 seconds.
const ANSWERS: Duration = Duration::from_secs(25);
/// So long it has to end by itself.
const ENDS: Duration = Duration::from_secs(2);
/// So long the user may take in the browser.
const SIGNS_IN: Duration = Duration::from_secs(10 * 60);

/// Whose page it is that the user signs in on. Whatever else Codex might name isn't opened.
const OPENAIS: &str = "https://auth.openai.com/";

/// What its thread is not to have, or start.
const WITHOUT: [&str; 11] = [
    "hooks",
    "apps",
    "plugins",
    "shell_tool",
    "unified_exec",
    "multi_agent",
    "image_generation",
    "tool_suggest",
    "goals",
    "sleep_tool",
    "memories",
];

fn lock<T>(what: &Mutex<T>) -> MutexGuard<'_, T> {
    what.lock().unwrap_or_else(PoisonError::into_inner)
}

// ── What it says ─────────────────────────────────────────────────────────────

/// A line of its output.
#[derive(Debug, PartialEq)]
enum Heard {
    /// To what was asked under that number: the result, or its code and words for no.
    Reply(u64, Result<Value, (i64, String)>),
    /// It wants something of whoever sits in front of it: a yes, an answer, a token.
    Asks(Value),
    /// A turn of its own has begun.
    Works {
        thread: String,
        turn: String,
    },
    /// OpenAI's answer to the offer.
    Answer(String),
    /// There is no talk, or no more, and why.
    Failed(String),
    Closed(String),
    /// The browser came back from signing in: it worked, or why not.
    SignedIn(Result<(), String>),
    Nothing,
}

fn heard(line: &str) -> Heard {
    let Ok(v) = serde_json::from_str::<Value>(line) else { return Heard::Nothing };
    let about = &v["params"];
    match (v["method"].as_str(), v.get("id")) {
        (None, Some(id)) => match (id.as_u64(), v.get("error")) {
            (Some(id), None) => Heard::Reply(id, Ok(v["result"].clone())),
            (Some(id), Some(no)) => {
                Heard::Reply(id, Err((no["code"].as_i64().unwrap_or_default(), word(&no["message"]))))
            }
            (None, _) => Heard::Nothing,
        },
        (Some(_), Some(id)) => Heard::Asks(id.clone()),
        (Some("turn/started"), None) => {
            Heard::Works { thread: word(&about["threadId"]), turn: word(&about["turn"]["id"]) }
        }
        (Some("thread/realtime/sdp"), None) => Heard::Answer(word(&about["sdp"])),
        (Some("thread/realtime/error"), None) => Heard::Failed(word(&about["message"])),
        (Some("thread/realtime/closed"), None) => Heard::Closed(word(&about["reason"])),
        (Some("account/login/completed"), None) => {
            Heard::SignedIn(if about["success"] == true { Ok(()) } else { Err(word(&about["error"])) })
        }
        _ => Heard::Nothing,
    }
}

fn word(v: &Value) -> String {
    v.as_str().unwrap_or_default().to_string()
}

/// So end all five sentences for a sign-in that OpenAI takes no longer: it has run out, was taken back or used already.
const SIGN_IN_AGAIN: &str = "sign in again";

/// Refusals that Codex knows it tells in words of its own, without the status.
const ITS_WORDS: [(&str, &str); 6] = [
    (SIGN_IN_AGAIN, "refused:401"),
    ("usage limit", "refused:429:usage_limit"),
    ("quota exceeded", "refused:429:insufficient_quota"),
    // "To use Codex with your ChatGPT plan, upgrade to Plus: …"
    ("upgrade to", "refused:403:usage_not_included"),
    ("high demand", "refused:503"),
    ("at capacity", "refused:503"),
];

/// What it says when it can't reach OpenAI, or not any more: "stream disconnected before completion: failed to connect
/// realtime websocket: IO error: Connection refused (os error 111)".
const NO_LINE: [&str; 6] =
    ["sending request", "connection failed", "timed out", "stream disconnected", "failed to connect", "io error"];

/// What it means that there is no talk, from Codex's words: "unexpected status 401 Unauthorized: {…}",
/// "exceeded retry limit, last status: 429 Too Many Requests", "Connection failed: error sending request".
fn refused(said: &str) -> Why {
    let low = said.to_lowercase();
    let status = low.split("status").skip(1).find_map(|rest| {
        let digits: String = rest.trim_start_matches([':', ' ']).chars().take_while(char::is_ascii_digit).collect();
        digits.parse::<u16>().ok().filter(|n| (400..600).contains(n))
    });
    // OpenAI's own word for it stands in the text it sent along.
    let sent = said.find('{').and_then(|at| {
        serde_json::Deserializer::from_str(&said[at..]).into_iter::<Value>().next().and_then(Result::ok)
    });
    let known = ITS_WORDS.iter().find(|(words, _)| low.contains(words));
    match (status, sent, known) {
        (Some(status), sent, _) => Why::refused(status, &sent.unwrap_or_default(), said),
        (_, Some(sent), _) if sent["error"].is_object() => Why::refused(400, &sent, said),
        (_, _, Some((_, code))) => Why::new(*code, said),
        _ if NO_LINE.iter().any(|words| low.contains(words)) => Why::new("offline", said),
        _ => Why::new("codex-failed", said),
    }
}

// ── The line to it ───────────────────────────────────────────────────────────

type Reply = Result<Value, (i64, String)>;
type Over = Box<dyn FnOnce(Why) + Send>;

/// Shared by whoever asks and the thread that reads.
#[derive(Default)]
struct Line {
    /// Nothing once it was closed.
    to: Mutex<Option<ChildStdin>>,
    asked: AtomicU64,
    /// Whoever waits for a reply, by its number.
    waits: Mutex<HashMap<u64, mpsc::Sender<Reply>>>,
    /// Whoever waits for OpenAI's answer.
    answer: Mutex<Option<mpsc::Sender<Result<String, Why>>>>,
    /// Told once, when the talk ends and nobody here has ended it.
    over: Mutex<Option<Over>>,
    /// Whoever waits for the user to come back from the browser.
    signed_in: Mutex<Option<mpsc::Sender<Result<(), String>>>>,
}

impl Line {
    fn write(&self, what: &Value) -> bool {
        let mut text = what.to_string();
        text.push('\n');
        lock(&self.to).as_mut().is_some_and(|to| to.write_all(text.as_bytes()).and_then(|()| to.flush()).is_ok())
    }

    /// Asks for something nobody waits for. Its number, or nothing when the program has ended.
    fn tell(&self, method: &str, params: Value) -> Option<u64> {
        let id = self.asked.fetch_add(1, Ordering::Relaxed) + 1;
        self.write(&json!({"id": id, "method": method, "params": params})).then_some(id)
    }

    /// Asks, and waits for the reply. A no to what 0.160 and later can do comes from an older one.
    fn ask(&self, method: &str, params: Value, wait: Duration) -> Result<Value, Why> {
        let ended = || Why::new("codex-gone", format!("{method}: it has ended"));
        let (tx, reply) = mpsc::channel();
        let id = {
            // Its reply may be there before the call has returned.
            let mut waits = lock(&self.waits);
            let id = self.tell(method, params).ok_or_else(ended)?;
            waits.insert(id, tx);
            id
        };
        match reply.recv_timeout(wait) {
            Ok(Ok(result)) => Ok(result),
            Ok(Err((-32602..=-32600, said))) => Err(Why::new("codex-old", format!("{method}: {said}"))),
            Ok(Err((_, said))) => Err(Why::new("codex-failed", format!("{method}: {said}"))),
            Err(mpsc::RecvTimeoutError::Timeout) => {
                lock(&self.waits).remove(&id);
                Err(Why::new("codex-gone", format!("{method}: no reply")))
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => Err(ended()),
        }
    }

    /// There is no talk, or no more: whoever waits for it hears that, or else whoever wants to know.
    fn fails(&self, mut why: Why) {
        let answer = lock(&self.answer).take();
        if let Some(answer) = answer {
            let _ = answer.send(Err(why));
            return;
        }
        // The talk was on: it isn't that Codex couldn't begin one, or that there is no line at all.
        match why.code.as_str() {
            "codex-gone" | "offline" => why.code = "cut:codex".into(),
            "codex-failed" => why.code = "ended:codex".into(),
            _ => {}
        }
        let over = lock(&self.over).take();
        if let Some(over) = over {
            over(why);
        }
    }

    /// Reads until the program ends.
    fn read(&self, out: ChildStdout) {
        for line in BufReader::new(out).lines().map_while(Result::ok) {
            match heard(&line) {
                Heard::Nothing => {}
                Heard::Reply(id, reply) => {
                    let waits = lock(&self.waits).remove(&id);
                    if let Some(waits) = waits {
                        let _ = waits.send(reply);
                    }
                }
                // Nobody sits here. A yes is the user's to give, and never through this.
                Heard::Asks(id) => {
                    self.write(&json!({"id": id, "error": {"code": -32601, "message": "nobody is here to answer"}}));
                }
                Heard::Works { thread, turn } => {
                    self.tell("turn/interrupt", json!({"threadId": thread, "turnId": turn}));
                }
                Heard::Answer(sdp) => {
                    let answer = lock(&self.answer).take();
                    if let Some(answer) = answer {
                        let _ = answer.send(Ok(sdp));
                    }
                }
                Heard::Failed(said) => self.fails(refused(&said)),
                Heard::Closed(reason) => self.fails(Why::new("cut", reason)),
                Heard::SignedIn(how) => {
                    let waits = lock(&self.signed_in).take();
                    if let Some(waits) = waits {
                        let _ = waits.send(how);
                    }
                }
            }
        }
        lock(&self.to).take();
        lock(&self.waits).clear();
        lock(&self.signed_in).take();
        self.fails(Why::new("codex-gone", "it has ended"));
    }
}

/// The first lines of what it complains about: why it didn't start.
fn complaints(from: ChildStderr) -> mpsc::Receiver<String> {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let mut from = BufReader::new(from);
        let mut first = Vec::new();
        let _ = from.by_ref().take(600).read_to_end(&mut first);
        // Read on, or it would wait for ever with a full pipe.
        let _ = std::io::copy(&mut from, &mut std::io::sink());
        let _ = tx.send(String::from_utf8_lossy(&first).trim().to_string());
    });
    rx
}

// ── The program ──────────────────────────────────────────────────────────────

/// Who is signed in to it.
#[derive(Debug, PartialEq)]
pub enum Account {
    /// With ChatGPT, on this plan.
    ChatGpt(String),
    /// With something else: a key costs by itself, and isn't used without a word.
    Other,
    Nobody,
}

/// A Codex that is running for one talk.
pub struct Server {
    line: Arc<Line>,
    child: Mutex<Option<Child>>,
    /// What it writes down meanwhile.
    notes: Mutex<Option<Notes>>,
    /// The thread the talk belongs to, once there is one.
    thread: Mutex<Option<String>>,
    /// "0.180.0".
    pub version: String,
    /// Its sign-in lies in Nobi's own folder.
    pub is_ours: bool,
}

impl Server {
    /// Starts it in the empty folder `nowhere`, and waits until it listens.
    pub fn start(codex: &Codex, nowhere: &Path) -> Result<Server, Why> {
        let begun = Instant::now();
        let (mut command, notes) = codex.command(&["app-server"], nowhere)?;
        // Over a home of Nobi's nobody stumbles (notes.rs has it start with an empty one first): then it is the program
        // that is no good, and not what the user has set in their own.
        let is_no_good = || {
            if codex.home.is_some() {
                own::cannot_start(&codex.program);
            }
        };
        #[cfg(unix)]
        std::os::unix::process::CommandExt::process_group(&mut command, 0);
        let mut child = crate::quiet_spawn(&mut command)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|err| {
                is_no_good();
                own::cant(err)
            })?;
        let line = Arc::new(Line { to: Mutex::new(child.stdin.take()), ..Line::default() });
        if let Some(out) = child.stdout.take() {
            let line = line.clone();
            std::thread::spawn(move || line.read(out));
        }
        let complains = child.stderr.take().map(complaints);
        let mut server = Server {
            line,
            child: Mutex::new(Some(child)),
            notes: Mutex::new(Some(notes)),
            thread: Mutex::default(),
            version: String::new(),
            is_ours: codex.home.is_some(),
        };
        let hello = json!({
            "clientInfo": {"name": "nobi", "title": "Nobi", "version": env!("CARGO_PKG_VERSION")},
            // It would ask us to vouch for this computer.
            "capabilities": {"experimentalApi": true, "requestAttestation": false},
        });
        // It may have been started once already (notes.rs): one that hangs isn't waited for twice as long.
        let (waits, asked) = (STARTS.saturating_sub(begun.elapsed()).max(SAYS), Instant::now());
        match server.line.ask("initialize", hello, waits) {
            Ok(about) => {
                // "nobi/0.180.0 (Ubuntu 24.4.0; x86_64) …"
                let agent = word(&about["userAgent"]);
                let version = agent.split('/').nth(1).and_then(|rest| rest.split(' ').next()).unwrap_or_default();
                server.version = version.chars().take(24).collect();
                server.line.write(&json!({"method": "initialized"}));
                Ok(server)
            }
            Err(mut why) => {
                // Not one that is only slow: it has ended by itself.
                if why.code == "codex-gone" && asked.elapsed() < waits {
                    is_no_good();
                }
                server.end();
                let said = complains.and_then(|c| c.recv_timeout(Duration::from_millis(500)).ok()).unwrap_or_default();
                if !said.is_empty() {
                    why.said = said;
                }
                Err(why)
            }
        }
    }

    pub fn account(&self) -> Result<Account, Why> {
        // No token is renewed for this: the talk does that by itself, if need be. But Codex asks OpenAI where the
        // account belongs, and has no other trouble with this than that.
        let reply = match self.line.ask("account/read", json!({"refreshToken": false}), ANSWERS) {
            // The sign-in is there, and OpenAI takes it no longer.
            Err(why) if ["(401)", SIGN_IN_AGAIN].iter().any(|w| why.said.contains(w)) => return Ok(Account::Nobody),
            Err(why) if why.code == "codex-failed" => return Err(Why::new("offline", why.said)),
            reply => reply?,
        };
        let account = &reply["account"];
        Ok(match account["type"].as_str() {
            Some("chatgpt") => Account::ChatGpt(word(&account["planType"])),
            Some(_) => Account::Other,
            None => Account::Nobody,
        })
    }

    /// Has the user sign in with ChatGPT: Codex names a page of OpenAI's, `open` opens it in the browser, and Codex
    /// hears from there. What comes of it stays with Codex. Gives the plan. `stopped`: the user won't have it after all.
    pub fn sign_in(&self, open: impl FnOnce(&str) -> bool, stopped: &AtomicBool) -> Result<String, Why> {
        let (tx, came) = mpsc::channel();
        *lock(&self.line.signed_in) = Some(tx);
        let reply = self.line.ask("account/login/start", json!({"type": "chatgpt"}), SAYS)?;
        let (page, id) = (word(&reply["authUrl"]), word(&reply["loginId"]));
        let no = |code: &str, said: &str| {
            self.line.tell("account/login/cancel", json!({"loginId": id}));
            Err(Why::new(code, said))
        };
        // It takes a while to start: meanwhile the user may have thought better of it.
        if stopped.load(Ordering::Relaxed) {
            return no("stopped", "");
        }
        if !page.starts_with(OPENAIS) || !open(&page) {
            return no("browser", "");
        }
        let until = Instant::now() + SIGNS_IN;
        loop {
            match came.recv_timeout(Duration::from_millis(200)) {
                Ok(Ok(())) => break,
                Ok(Err(said)) => return Err(Why::new("not-allowed", said)),
                Err(mpsc::RecvTimeoutError::Timeout) if stopped.load(Ordering::Relaxed) => return no("stopped", ""),
                Err(mpsc::RecvTimeoutError::Timeout) if Instant::now() > until => return no("stopped", "nobody came"),
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => return Err(Why::new("codex-gone", "it has ended")),
            }
        }
        match self.account()? {
            Account::ChatGpt(plan) => Ok(plan),
            _ => Err(Why::new("not-allowed", "not with ChatGPT")),
        }
    }

    /// Whoever is signed in is signed out, here and at OpenAI.
    pub fn sign_out(&self) {
        let _ = self.line.ask("account/logout", Value::Null, SAYS);
    }

    /// The thread a talk has to belong to. It stays idle.
    fn begin(&self, nowhere: &Path) -> Result<String, Why> {
        // Each of the user's servers is switched off by its name: an empty list would only be added to theirs.
        let config = self.line.ask("config/read", json!({"includeLayers": false}), SAYS)?;
        let servers = config["config"]["mcp_servers"].as_object().map(|all| all.keys().cloned().collect::<Vec<_>>());
        let off = |names: Vec<String>, how: Value| names.into_iter().map(|n| (n, how.clone())).collect::<Map<_, _>>();
        let reply = self.line.ask(
            "thread/start",
            json!({
                "ephemeral": true,
                "sandbox": "read-only",
                "approvalPolicy": "never",
                "cwd": nowhere,
                "environments": [],
                "baseInstructions": "Reply with the word ok.",
                "developerInstructions": "Reply with the word ok.",
                "config": {
                    "features": off(WITHOUT.map(String::from).to_vec(), json!(false)),
                    "mcp_servers": off(servers.unwrap_or_default(), json!({"enabled": false})),
                    "notify": [],
                },
            }),
            ANSWERS,
        )?;
        let thread = word(&reply["thread"]["id"]);
        if thread.is_empty() {
            return Err(Why::new("codex-failed", "thread/start: no thread"));
        }
        *lock(&self.thread) = Some(thread.clone());
        Ok(thread)
    }

    /// Has the page's `offer` answered. `over`: told once if the talk ends by itself later on.
    pub fn call(
        &self,
        nowhere: &Path,
        offer: &str,
        prompt: &str,
        over: impl FnOnce(Why) + Send + 'static,
    ) -> Result<String, Why> {
        let thread = self.begin(nowhere)?;
        let (tx, answer) = mpsc::channel();
        *lock(&self.line.answer) = Some(tx);
        *lock(&self.line.over) = Some(Box::new(over));
        let asked = self.line.ask(
            "thread/realtime/start",
            json!({
                "threadId": thread,
                "transport": {"type": "webrtc", "sdp": offer},
                "outputModality": "audio",
                "version": "v3",
                "prompt": prompt,
                // What the voice asks to have done is the page's to do and to answer.
                "clientManagedHandoffs": true,
                "delegationAckFiller": true,
                // It would tell of the user's projects and earlier work.
                "includeStartupContext": false,
            }),
            SAYS,
        );
        // That it was taken says nothing: the answer, or why there is none, comes by itself.
        let answer = asked.and_then(|_| answer.recv_timeout(ANSWERS).unwrap_or_else(|_| Err(Why::new("late", ""))));
        if answer.is_err() {
            lock(&self.line.over).take();
        }
        answer
    }

    /// What it has written down is wanted once it has ended (notes.rs).
    pub fn keep_notes(&self) -> Option<Notes> {
        lock(&self.notes).take()
    }

    /// Ends the talk and the program, which goes by itself once nobody can speak to it any more, and what it has
    /// written down goes with it. Takes two seconds at most.
    pub fn end(&self) {
        // Whoever ends it knows.
        lock(&self.line.over).take();
        lock(&self.line.answer).take();
        let Some(mut child) = lock(&self.child).take() else { return };
        let thread = lock(&self.thread).take();
        // One that has stopped reading keeps whoever writes to it, until it is ended below.
        let line = self.line.clone();
        std::thread::spawn(move || {
            if let Some(thread) = thread {
                line.tell("thread/realtime/stop", json!({"threadId": thread}));
            }
            lock(&line.to).take();
        });
        let until = Instant::now() + ENDS;
        while !matches!(child.try_wait(), Ok(Some(_))) {
            if Instant::now() > until {
                crate::mind::end(&mut child);
                let _ = child.wait();
                break;
            }
            std::thread::sleep(Duration::from_millis(40));
        }
        lock(&self.notes).take();
    }
}

/// Nobody has it any more, because something went wrong: it would run on until Nobi ends.
impl Drop for Server {
    fn drop(&mut self) {
        self.end();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn its_lines_are_told_apart() {
        assert_eq!(heard(r#"{"id":3,"result":{"account":null}}"#), Heard::Reply(3, Ok(json!({"account": null}))));
        let no = r#"{"error":{"code":-32600,"message":"Invalid request: unknown variant `v3`"},"id":4}"#;
        assert_eq!(heard(no), Heard::Reply(4, Err((-32600, "Invalid request: unknown variant `v3`".into()))));
        let asks = r#"{"method":"item/commandExecution/requestApproval","id":0,"params":{"command":"ls"}}"#;
        assert_eq!(heard(asks), Heard::Asks(json!(0)));
        let works = r#"{"method":"turn/started","params":{"threadId":"t","turn":{"id":"u","items":[]}}}"#;
        assert_eq!(heard(works), Heard::Works { thread: "t".into(), turn: "u".into() });
        let answer = r#"{"method":"thread/realtime/sdp","params":{"threadId":"t","sdp":"v=0\r\n"}}"#;
        assert_eq!(heard(answer), Heard::Answer("v=0\r\n".into()));
        let closed = r#"{"method":"thread/realtime/closed","params":{"threadId":"t","reason":"transport_closed"}}"#;
        assert_eq!(heard(closed), Heard::Closed("transport_closed".into()));
        let signed_in = r#"{"method":"account/login/completed","params":{"success":false,"error":"access_denied"}}"#;
        assert_eq!(heard(signed_in), Heard::SignedIn(Err("access_denied".into())));
        for other in ["", "not json", r#"{"method":"thread/started","params":{}}"#, "[]", "3"] {
            assert_eq!(heard(other), Heard::Nothing, "{other}");
        }
    }

    /// As 0.180 says it when the network has gone in the middle of a talk.
    const CUT: &str = "stream disconnected before completion: failed to connect realtime websocket: IO error: Connection refused (os error 111)";

    const REVOKED: &str = "Your access token could not be refreshed because your refresh token was revoked. Please log out and sign in again.";

    #[test]
    fn a_refusal_says_what_it_was() {
        let code = |said: &str| refused(said).code;
        assert_eq!(code("unexpected status 401 Unauthorized: {\"detail\":\"no\"}, url: https://x"), "refused:401");
        assert_eq!(code("unexpected status 404 Not Found: Unknown error"), "refused:404");
        assert_eq!(code("exceeded retry limit, last status: 429 Too Many Requests"), "refused:429");
        let limit = "unexpected status 429: {\"error\":{\"type\":\"usage_limit_reached\",\"plan_type\":\"plus\"}} more";
        assert_eq!(code(limit), "refused:429:usage_limit_reached");
        // As 0.160 and 0.180 say it.
        assert_eq!(code("You’ve hit your usage limit. Try again later."), "refused:429:usage_limit");
        assert_eq!(code("Quota exceeded. Check your plan and billing details."), "refused:429:insufficient_quota");
        let plus = "To use Codex with your ChatGPT plan, upgrade to Plus: https://chatgpt.com/explore/plus.";
        assert_eq!(code(plus), "refused:403:usage_not_included");
        assert_eq!(code("Selected model is at capacity. Please try a different model."), "refused:503");
        assert_eq!(code("{\"error\": {\"code\": \"invalid_value\", \"message\": \"x\"}}"), "refused:400:invalid_value");
        assert_eq!(code("Connection failed: error sending request"), "offline");
        assert_eq!(code(CUT), "offline");
        assert_eq!(code(REVOKED), "refused:401");
        assert_eq!(code("the status is unclear"), "codex-failed");
    }

    /// A stand-in for the program: a shell script that answers as Codex 0.180 does, and writes down what it hears.
    #[cfg(unix)]
    struct StandIn(std::path::PathBuf);

    #[cfg(unix)]
    impl StandIn {
        fn new(name: &str, script: &str) -> Self {
            let at = std::env::temp_dir().join(format!("nobi-live-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&at);
            std::fs::create_dir_all(&at).unwrap();
            // `sh app-server -c …` runs the file of that name.
            std::fs::write(at.join("app-server"), script).unwrap();
            Self(at)
        }
        fn start(&self) -> Result<Server, Why> {
            Server::start(&Codex { program: "/bin/sh".into(), home: None }, &self.0)
        }
        fn heard(&self) -> String {
            std::fs::read_to_string(self.0.join("heard")).unwrap_or_default()
        }
    }

    #[cfg(unix)]
    impl Drop for StandIn {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[cfg(unix)]
    const LIKE_CODEX: &str = r#"
while read -r line; do
  printf '%s\n' "$line" >> heard
  id=$(printf '%s' "$line" | sed -n 's/^{"id":\([0-9]*\).*/\1/p')
  case "$line" in
    *'"initialize"'*) echo "{\"id\":$id,\"result\":{\"userAgent\":\"nobi/0.180.0 (x)\"}}" ;;
    *account/read*) echo "{\"id\":$id,\"result\":{\"account\":{\"type\":\"chatgpt\",\"planType\":\"plus\"}}}" ;;
    *config/read*) echo "{\"id\":$id,\"result\":{\"config\":{\"mcp_servers\":{\"mine\":{\"command\":\"x\"}}}}}" ;;
    *thread/start*) echo "{\"id\":$id,\"result\":{\"thread\":{\"id\":\"t1\"}}}" ;;
    *realtime/start*)
      echo "{\"id\":$id,\"result\":{}}"
      echo '{"method":"thread/realtime/sdp","params":{"threadId":"t1","sdp":"v=0 answer"}}'
      echo '{"method":"turn/started","params":{"threadId":"t1","turn":{"id":"u1"}}}'
      echo '{"method":"item/tool/requestUserInput","id":77,"params":{}}' ;;
    *turn/interrupt*) echo '{"method":"thread/realtime/error","params":{"threadId":"t1","message":"what is this"}}' ;;
  esac
done
echo ended >> heard
"#;

    #[cfg(unix)]
    #[test]
    fn a_talk_from_its_start_to_its_end() {
        let stand_in = StandIn::new("whole", LIKE_CODEX);
        let server = stand_in.start().unwrap();
        assert_eq!(server.version, "0.180.0");
        assert_eq!(server.account().unwrap(), Account::ChatGpt("plus".into()));
        let (tx, over) = mpsc::channel();
        let answer = server.call(&stand_in.0, "v=0 offer", "Be kind.", move |why| tx.send(why).unwrap());
        assert_eq!(answer.unwrap(), "v=0 answer");
        // It was told that the talk is over, once a turn had begun and been ended.
        assert_eq!(over.recv_timeout(Duration::from_secs(5)).unwrap(), Why::new("ended:codex", "what is this"));
        server.end();
        let heard = stand_in.heard();
        for said in [
            r#""mcp_servers":{"mine":{"enabled":false}}"#,
            r#""shell_tool":false"#,
            r#""method":"turn/interrupt","params":{"threadId":"t1","turnId":"u1"}"#,
            r#"{"id":77,"error":"#,
            r#""method":"thread/realtime/stop","params":{"threadId":"t1"}"#,
            "ended",
        ] {
            assert!(heard.contains(said), "{said}\n{heard}");
        }
        // Once more does no harm.
        server.end();
    }

    #[cfg(unix)]
    #[test]
    fn one_that_nobody_has_any_more_ends() {
        let stand_in = StandIn::new("let-go", LIKE_CODEX);
        drop(stand_in.start().unwrap());
        assert!(stand_in.heard().ends_with("ended\n"));
    }

    /// Whoever still writes to it waits, and the user has long closed the bubble, or Nobi itself.
    #[cfg(unix)]
    #[test]
    fn one_that_reads_no_more_is_ended_all_the_same() {
        let deaf = r#"read -r line; echo '{"id":1,"result":{"userAgent":"nobi/0.180.0 (x)"}}'; exec sleep 60"#;
        let stand_in = StandIn::new("deaf", deaf);
        let server = stand_in.start().unwrap();
        *lock(&server.thread) = Some("t1".into());
        std::thread::scope(|all| {
            let writes = all.spawn(|| server.line.tell("thread/start", json!({"config": "x".repeat(1 << 20)})));
            std::thread::sleep(Duration::from_millis(300));
            assert!(!writes.is_finished(), "a pipe takes so much and no more");
            let begun = Instant::now();
            server.end();
            assert!(begun.elapsed() < ENDS + Duration::from_secs(3), "{:?}", begun.elapsed());
            assert_eq!(writes.join().unwrap(), None);
        });
    }

    #[cfg(unix)]
    #[test]
    fn one_that_is_too_old_or_does_not_start_says_so() {
        let old = LIKE_CODEX
            .replace("*realtime/start*)", "*realtime/start*) echo \"{\\\"id\\\":$id,\\\"error\\\":{\\\"code\\\":-32600,\\\"message\\\":\\\"unknown variant\\\"}}\" ;;\n    *never*)");
        let stand_in = StandIn::new("old", &old);
        let server = stand_in.start().unwrap();
        let never = |why: Why| panic!("nothing was on: {why:?}");
        assert_eq!(server.call(&stand_in.0, "v=0", "", never).unwrap_err().code, "codex-old");
        server.end();
        let broken = StandIn::new("broken", "echo 'config.toml:3: what is this' >&2; exit 1");
        assert_eq!(broken.start().err(), Some(Why::new("codex-gone", "config.toml:3: what is this")));
        let none = Codex { program: broken.0.join("none"), home: None };
        assert_eq!(Server::start(&none, &broken.0).err().map(|w| w.code), Some("codex-gone".into()));
    }

    #[cfg(unix)]
    #[test]
    fn whoever_openai_knows_no_longer_isnt_signed_in_and_without_a_network_nobody_can_say() {
        let run = |said: &str| {
            let no = format!(
                r#"*account/read*) echo "{{\"id\":$id,\"error\":{{\"code\":-32603,\"message\":\"{said}\"}}}}" ;;
    *never*)"#
            );
            let stand_in = StandIn::new("account", &LIKE_CODEX.replace("*account/read*)", &no));
            let server = stand_in.start().unwrap();
            let account = server.account();
            server.end();
            account.map_err(|why| why.code)
        };
        assert_eq!(run("workspace routing discovery unauthorized (401)"), Ok(Account::Nobody));
        assert_eq!(run(REVOKED), Ok(Account::Nobody), "not that OpenAI can't be reached");
        assert_eq!(run("workspace routing discovery failed"), Err("offline".into()));
    }

    /// As it is with nobody signed in, until the browser has come back with `how`.
    #[cfg(unix)]
    fn signed_out(page: &str, how: &str) -> String {
        LIKE_CODEX.replace(
            "    *account/read*)",
            &format!(
                r#"    *login/start*) echo "{{\"id\":$id,\"result\":{{\"type\":\"chatgpt\",\"loginId\":\"l1\",\"authUrl\":\"{page}\"}}}}"
      {how} ;;
    *account/read*) [ -f in ] || {{ echo "{{\"id\":$id,\"result\":{{\"account\":null}}}}"; continue; }}
"#
            ),
        )
    }

    #[cfg(unix)]
    #[test]
    fn the_user_signs_in_in_the_browser_and_codex_keeps_it() {
        let page = "https://auth.openai.com/oauth/authorize?x=1";
        let came = r#"touch in; echo '{"method":"account/login/completed","params":{"loginId":"l1","success":true}}'"#;
        let stand_in = StandIn::new("signs-in", &signed_out(page, came));
        let server = stand_in.start().unwrap();
        assert_eq!(server.account().unwrap(), Account::Nobody);
        let mut opened = String::new();
        let open = |page: &str| {
            opened = page.into();
            true
        };
        assert_eq!(server.sign_in(open, &AtomicBool::new(false)), Ok("plus".into()));
        assert_eq!(opened, page);
        server.end();
        assert!(!stand_in.heard().contains("login/cancel"));
    }

    #[cfg(unix)]
    #[test]
    fn signing_in_can_be_called_off_and_opens_nobody_elses_page() {
        let run = |name: &str, page: &str, how: &str, stopped: bool| {
            let stand_in = StandIn::new(name, &signed_out(page, how));
            let server = stand_in.start().unwrap();
            let mut opened = false;
            let why = server.sign_in(|_| (opened = true, true).1, &AtomicBool::new(stopped)).unwrap_err();
            server.end();
            (
                why.code,
                opened,
                stand_in.heard().contains(r#""method":"account/login/cancel","params":{"loginId":"l1"}"#),
            )
        };
        let page = "https://auth.openai.com/oauth/authorize";
        assert_eq!(run("stops", page, ":", true), ("stopped".into(), false, true), "nothing opens after that");
        for other in ["http://auth.openai.com/", "https://auth.openai.com.evil.example/", "file:///etc/passwd", ""] {
            assert_eq!(run("elsewhere", other, ":", false), ("browser".into(), false, true), "{other}");
        }
        let no =
            r#"echo '{"method":"account/login/completed","params":{"loginId":"l1","success":false,"error":"no"}}'"#;
        assert_eq!(run("not-allowed", page, no, false), ("not-allowed".into(), true, false));
        assert_eq!(run("dies", page, "exit 1", false), ("codex-gone".into(), true, false));
    }

    #[cfg(unix)]
    #[test]
    fn a_program_that_dies_during_a_talk_has_cut_the_line_and_so_has_a_network_that_goes() {
        let dies = LIKE_CODEX.replace("*turn/interrupt*)", "*turn/interrupt*) exit 1 ;;\n    *never*)");
        for (name, script) in [("dies", dies), ("no-line", LIKE_CODEX.replace("what is this", CUT))] {
            let stand_in = StandIn::new(name, &script);
            let server = stand_in.start().unwrap();
            let (tx, over) = mpsc::channel();
            server.call(&stand_in.0, "v=0", "", move |why| tx.send(why).unwrap()).unwrap();
            assert_eq!(over.recv_timeout(Duration::from_secs(5)).unwrap().code, "cut:codex", "{name}");
            server.end();
        }
    }

    #[cfg(unix)]
    #[test]
    fn whoever_waits_hears_that_the_program_has_ended() {
        let gone = LIKE_CODEX.replace("*thread/start*)", "*thread/start*) exit 1 ;;\n    *never*)");
        let stand_in = StandIn::new("gone", &gone);
        let server = stand_in.start().unwrap();
        let begun = Instant::now();
        let why = server.call(&stand_in.0, "v=0", "", |_| {}).unwrap_err();
        assert_eq!(why.code, "codex-gone");
        // Nor does whoever asks it something afterwards.
        assert_eq!(server.account().unwrap_err().code, "codex-gone");
        server.end();
        assert_eq!(server.account().unwrap_err().code, "codex-gone");
        assert!(begun.elapsed() < Duration::from_secs(5), "it isn't waited for");
    }
}
