//! Telegram, on this computer, for the tests of `work.rs`: what it was asked, what it says next, and whatever a hostile one,
//! or a hostile person, could have it say. And a computer with sessions on it, without any.

use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::Notify;

use super::form::{Place, Starts};
use super::work::{Bench, Changed, Did, Habit, Known, Later, Letter, Picture, Reply, Session, Shut, Went, Wish, Work};
use super::{Desk, Inner, Kept, Line, Paired};
use crate::brake;
use crate::rules::{self, Request, SessionGrants};
use crate::settings::{ProjectPolicy, Settings};

pub const TOKEN: &str = "123456789:AAE-test_token_test_token_test";
pub const DENIZ: i64 = 77;
/// When it is there, whatever this computer's clock says.
pub const NOW: i64 = 1_798_832_520;
const DATE: &str = "Fri, 01 Jan 2027 19:42:00 GMT";

#[derive(Default)]
pub struct Telegram {
    asked: Mutex<Vec<(String, Value)>>,
    updates: Mutex<VecDeque<Value>>,
    numbers: AtomicI64,
    messages: AtomicI64,
    /// Files that were sent to the bot, by the way they lie there.
    pub files: Mutex<HashMap<String, Vec<u8>>>,
    /// How many ask for updates at this moment, and how many ever did at once.
    polls: AtomicUsize,
    pub most_polls: AtomicUsize,
    /// It holds an answer back for as long as it was asked to, in place of a moment.
    pub holds: AtomicBool,
    /// Every update at once, however many, and again and again.
    pub floods: AtomicBool,
    /// It answers everything with this status.
    pub refuses: Mutex<Option<u16>>,
}

fn part<'a>(bytes: &'a [u8], from: &[u8], to: &[u8]) -> Option<&'a [u8]> {
    let find = |hay: &[u8], what: &[u8]| hay.windows(what.len()).position(|window| window == what);
    let rest = &bytes[find(bytes, from)? + from.len()..];
    Some(&rest[..find(rest, to)?])
}

impl Telegram {
    pub async fn open() -> (Arc<Self>, String) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let this = Arc::new(Self { numbers: AtomicI64::new(1_000), messages: AtomicI64::new(100), ..Self::default() });
        let its = this.clone();
        tokio::spawn(async move {
            while let Ok((stream, _)) = listener.accept().await {
                tokio::spawn(its.clone().serve(stream));
            }
        });
        (this, base)
    }

    async fn serve(self: Arc<Self>, mut stream: tokio::net::TcpStream) {
        let (mut request, mut buffer) = (Vec::new(), [0u8; 16_384]);
        let (head, body) = loop {
            let n = stream.read(&mut buffer).await.unwrap_or(0);
            request.extend_from_slice(&buffer[..n]);
            let Some(at) = request.windows(4).position(|end| end == b"\r\n\r\n") else {
                if n == 0 {
                    return;
                }
                continue;
            };
            let head = String::from_utf8_lossy(&request[..at]).to_string();
            let length = head.lines().find_map(|line| {
                let (key, value) = line.split_once(':')?;
                key.eq_ignore_ascii_case("content-length").then(|| value.trim().parse::<usize>().ok())?
            });
            if request.len() >= at + 4 + length.unwrap_or(0) || n == 0 {
                break (head, request[at + 4..].to_vec());
            }
        };
        let path = head.split(' ').nth(1).unwrap_or_default().to_string();
        let method = path.rsplit('/').next().unwrap_or_default().to_string();
        let refuses = *self.refuses.lock().unwrap();
        let (status, answer) = if let Some(status) = refuses {
            (status, b"{\"ok\":false}".to_vec())
        } else if let Some(way) = path.strip_prefix(&format!("/file/bot{TOKEN}/")) {
            match self.files.lock().unwrap().get(way) {
                Some(bytes) => (200, bytes.clone()),
                None => (404, Vec::new()),
            }
        } else if path == format!("/bot{TOKEN}/{method}") {
            let said = serde_json::from_slice(&body).unwrap_or_else(|_| {
                let of = |key: &str| {
                    let head = format!("name=\"{key}\"\r\n\r\n");
                    part(&body, head.as_bytes(), b"\r\n--").map(|value| String::from_utf8_lossy(value).to_string())
                };
                let name = part(&body, b"filename=\"", b"\"").map(|name| String::from_utf8_lossy(name).to_string());
                // The file itself: from the empty line behind its head to the mark that stands before every part.
                let mark = body.split(|b| *b == b'\r').next().unwrap_or_default();
                let its = part(&body, b"filename=", &[b"\r\n", mark].concat()).unwrap_or_default();
                let head = its.windows(4).position(|end| end == b"\r\n\r\n").map_or(0, |at| at + 4);
                let text = &its[head..];
                json!({ "chat_id": of("chat_id").and_then(|id| id.parse::<i64>().ok()), "name": name,
                    "text": String::from_utf8_lossy(text) })
            });
            (200, self.answers(&method, &said).await.to_string().into_bytes())
        } else {
            (401, b"{\"ok\":false}".to_vec())
        };
        let head = format!(
            "HTTP/1.1 {status} X\r\ndate: {DATE}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
            answer.len()
        );
        let _ = stream.write_all(&[head.as_bytes(), &answer].concat()).await;
    }

    async fn answers(&self, method: &str, said: &Value) -> Value {
        self.asked.lock().unwrap().push((method.to_string(), said.clone()));
        let result = match method {
            "getUpdates" => {
                let now = self.polls.fetch_add(1, Ordering::SeqCst) + 1;
                self.most_polls.fetch_max(now, Ordering::SeqCst);
                let told = self.next(said).await;
                self.polls.fetch_sub(1, Ordering::SeqCst);
                told
            }
            "getMe" => json!({ "id": 9, "is_bot": true, "first_name": "N", "username": "my_nobi_bot" }),
            "getFile" => json!({ "file_id": said["file_id"], "file_path": said["file_id"] }),
            "sendMessage" | "sendDocument" | "sendPhoto" => {
                json!({ "message_id": self.messages.fetch_add(1, Ordering::SeqCst) + 1 })
            }
            _ => json!(true),
        };
        json!({ "ok": true, "result": result })
    }

    async fn next(&self, said: &Value) -> Value {
        let from = said["offset"].as_i64().unwrap_or_default();
        let waits = if self.holds.load(Ordering::SeqCst) { said["timeout"].as_u64().unwrap_or(0) * 50 } else { 1 };
        for _ in 0..waits.max(1) {
            {
                let mut all = self.updates.lock().unwrap();
                if self.floods.load(Ordering::SeqCst) {
                    return json!(all.iter().cloned().collect::<Vec<_>>());
                }
                all.retain(|one| one["update_id"].as_i64().unwrap_or_default() >= from);
                if !all.is_empty() {
                    let most = said["limit"].as_u64().unwrap_or(100).min(100) as usize;
                    return json!(all.iter().take(most).cloned().collect::<Vec<_>>());
                }
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
        json!([])
    }

    /// All it was asked by this name.
    pub fn of(&self, method: &str) -> Vec<Value> {
        self.asked.lock().unwrap().iter().filter(|(m, _)| m == method).map(|(_, body)| body.clone()).collect()
    }

    /// The texts of all messages that went there, and what became of them, the last one last.
    pub fn said(&self) -> Vec<String> {
        let asked = self.asked.lock().unwrap();
        let is_one = |m: &str| matches!(m, "sendMessage" | "editMessageText");
        asked.iter().filter(|(m, _)| is_one(m)).map(|(_, b)| b["text"].as_str().unwrap_or("").to_string()).collect()
    }

    /// The number of the message that was sent last.
    pub fn last(&self) -> i64 {
        self.messages.load(Ordering::SeqCst)
    }

    /// The buttons that stand there now: what is on each, and what it sends.
    pub fn keys(&self) -> Vec<(String, String)> {
        let asked = self.asked.lock().unwrap();
        let last = asked.iter().rev().find(|(m, _)| m == "sendMessage" || m == "editMessageText");
        let rows = last.map(|(_, body)| body["reply_markup"]["inline_keyboard"].clone()).unwrap_or_default();
        let text = |value: &Value| value.as_str().unwrap_or_default().to_string();
        let keys = rows.as_array().into_iter().flatten().flat_map(|row| row.as_array().cloned().unwrap_or_default());
        keys.map(|key| (text(&key["text"]), text(&key["callback_data"]))).collect()
    }

    /// What the button with this on it sends.
    pub fn key(&self, says: &str) -> String {
        let keys = self.keys();
        let found = keys.iter().find(|(text, _)| text.contains(says));
        found.unwrap_or_else(|| panic!("no button {says:?} among {keys:?}")).1.clone()
    }

    /// An update as it is.
    pub fn tell(&self, mut update: Value) {
        update["update_id"] = json!(self.numbers.fetch_add(1, Ordering::SeqCst) + 1);
        self.updates.lock().unwrap().push_back(update);
    }

    /// One that comes with a number of its own.
    pub fn tell_as(&self, number: i64, mut update: Value) {
        update["update_id"] = json!(number);
        self.numbers.fetch_max(number, Ordering::SeqCst);
        self.updates.lock().unwrap().push_back(update);
    }

    pub fn number(&self) -> i64 {
        self.numbers.load(Ordering::SeqCst)
    }

    pub fn message(more: Value) -> Value {
        let mut message = json!({
            "message_id": 7, "date": NOW - 3, "chat": { "id": DENIZ, "type": "private" },
            "from": { "id": DENIZ, "is_bot": false, "first_name": "Deniz" }
        });
        message.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        json!({ "message": message })
    }

    /// The connected person writes this.
    pub fn writes(&self, text: &str) {
        self.tell(Self::message(json!({ "text": text })));
    }

    pub fn replies(&self, to: i64, text: &str) {
        self.tell(Self::message(json!({ "text": text, "reply_to_message": { "message_id": to } })));
    }

    pub fn press(who: i64, chat: i64, data: &str) -> Value {
        json!({ "callback_query": {
            "id": format!("{who} {data}"), "from": { "id": who, "is_bot": false }, "data": data, "chat_instance": "1",
            "message": { "message_id": 5, "date": 0, "chat": { "id": chat, "type": "private" } }
        } })
    }

    pub fn presses(&self, data: &str) {
        self.tell(Self::press(DENIZ, DENIZ, data));
    }
}

// ── The computer ──────────────────────────────────────────────────────────────

/// What was done, and how things stand.
#[derive(Default)]
pub struct Table {
    pub on: AtomicBool,
    pub known: Mutex<Option<Known>>,
    pub changed: Mutex<Vec<Changed>>,
    pub diff: Mutex<String>,
    pub went: Mutex<Option<Went>>,
    /// Sessions that nobody gets a word to.
    pub shut_off: Mutex<HashSet<String>>,
    /// Sessions with a HIGH request that waits.
    pub holds: Mutex<HashSet<String>>,
    /// One comes in just as the next message goes out.
    pub holds_meanwhile: AtomicBool,
    pub told: Mutex<Vec<(String, Letter)>>,
    /// What was taken back before its agent had read it.
    pub untold: Mutex<Vec<u64>>,
    pub stopped: Mutex<Vec<String>>,
    pub started: Mutex<Vec<Wish>>,
    pub start_takes: AtomicU64,
    /// Nothing is heard of what was started.
    pub silent: AtomicBool,
    /// Somebody writes down what is spoken; here the sound is the words.
    pub hears: AtomicBool,
    pub replied: Mutex<Vec<(String, Reply)>>,
    pub refuses: AtomicBool,
    pub did: Mutex<Vec<Did>>,
    pub shut: Mutex<Vec<Shut>>,
    /// So often Settings was told that something is another way.
    pub changes: AtomicU64,
    /// Requests from before there was any of this.
    pub answers: Mutex<Vec<(String, bool)>>,
}

#[derive(Default)]
pub struct Hands(pub Arc<Table>);

impl Table {
    pub fn is_on(&self) -> bool {
        self.on.load(Ordering::SeqCst)
    }
}

fn now<T: Send + 'static>(value: T) -> Later<'static, T> {
    Box::pin(std::future::ready(value))
}

impl Bench for Hands {
    fn is_on(&self) -> bool {
        self.0.on.load(Ordering::SeqCst)
    }
    fn shut(&self, why: Shut) {
        self.0.on.store(false, Ordering::SeqCst);
        self.0.shut.lock().unwrap().push(why);
    }
    fn known(&self) -> Later<'_, Option<Known>> {
        now(self.0.known.lock().unwrap().clone())
    }
    fn changes(&self, _: String) -> Later<'_, Option<Vec<Changed>>> {
        now(Some(self.0.changed.lock().unwrap().clone()))
    }
    fn diff(&self, _: String, _: String) -> Later<'_, Option<String>> {
        now(Some(self.0.diff.lock().unwrap().clone()))
    }
    fn picture(&self, _: String, id: String) -> Later<'_, Option<Vec<u8>>> {
        now((id == "p1").then(|| crate::picture_head::tests::png_of(40, 30)))
    }
    fn can_be_held(&self, agent: &str) -> bool {
        crate::agents::can_be_held(agent)
    }
    fn waits_for_a_hold(&self, session: &str) -> bool {
        self.0.holds.lock().unwrap().contains(session)
    }
    fn reaches(&self, session: String) -> Later<'_, bool> {
        now(!self.0.shut_off.lock().unwrap().contains(&session))
    }
    fn tell(&self, session: String, letter: Letter) -> Later<'_, Went> {
        Box::pin(async move {
            let way = async {
                self.0.told.lock().unwrap().push((session.clone(), letter));
                if self.0.holds_meanwhile.swap(false, Ordering::SeqCst) {
                    self.0.holds.lock().unwrap().insert(session.clone());
                }
                self.0.went.lock().unwrap().clone().unwrap_or(Went::Has)
            };
            super::bench::marked(&session, "/w", way).await
        })
    }
    fn untell(&self, _: &str, id: u64) -> bool {
        self.0.untold.lock().unwrap().push(id);
        true
    }
    fn stop(&self, session: String) -> Later<'_, bool> {
        self.0.stopped.lock().unwrap().push(session);
        now(true)
    }
    fn tree(&self, folder: String, _: Vec<(String, Habit)>) -> Later<'_, Option<bool>> {
        now(folder.ends_with("shop-web").then_some(true))
    }
    fn start(&self, wish: Wish, _: Vec<(String, Habit)>) -> Later<'_, Result<u64, String>> {
        Box::pin(async move {
            tokio::time::sleep(Duration::from_millis(self.0.start_takes.load(Ordering::SeqCst))).await;
            let mut started = self.0.started.lock().unwrap();
            started.push(wish);
            Ok(started.len() as u64)
        })
    }
    fn session_of(&self, began: u64) -> Option<String> {
        (!self.0.silent.load(Ordering::SeqCst)).then(|| format!("new-{began}"))
    }
    fn respond(&self, request: &str, reply: Reply) -> Result<(), &'static str> {
        if self.0.refuses.load(Ordering::SeqCst) {
            return Err("computer_only");
        }
        self.0.replied.lock().unwrap().push((request.into(), reply));
        Ok(())
    }
    fn hears(&self) -> bool {
        self.0.hears.load(Ordering::SeqCst)
    }
    fn heard(&self, sound: Vec<u8>, _: String) -> Later<'_, Option<String>> {
        now(String::from_utf8(sound).ok())
    }
    fn did(&self, did: Did) {
        self.0.did.lock().unwrap().push(did);
    }
}

impl Desk for Hands {
    fn answer(&self, request: &str, allow: bool) -> Result<(), &'static str> {
        self.0.answers.lock().unwrap().push((request.to_string(), allow));
        Ok(())
    }
    fn read(&self) -> Option<Paired> {
        Some(Paired { token: TOKEN.into(), bot: "my_nobi_bot".into(), chat: DENIZ, user: DENIZ, name: "Deniz".into() })
    }
    fn write(&self, _: Option<&Paired>) -> Result<(), ()> {
        Ok(())
    }
    fn switched(&self, _: bool) {}
    fn changed(&self) {
        self.0.changes.fetch_add(1, Ordering::SeqCst);
    }
}

pub struct Set {
    pub telegram: Arc<Telegram>,
    pub table: Arc<Table>,
    pub phone: Arc<Inner>,
}

pub fn session(id: &str, name: &str, is: &str) -> Session {
    Session {
        id: id.into(),
        name: name.into(),
        agent: "Claude Code".into(),
        is: is.into(),
        stands: is.into(),
        stops: is == "works",
        ..Session::default()
    }
}

pub fn desk() -> Known {
    let place = |name: &str| Place { folder: format!("/w/{name}"), name: name.into() };
    let agent = |id: &str, name: &str| Starts { id: id.into(), name: name.into() };
    let mut done = session("s-api", "api", "done");
    done.says = "All tests pass.".into();
    done.pictures = vec![Picture { id: "p1".into(), file: "out/chart.png".into() }];
    Known {
        sessions: vec![session("s-shop", "shop-web", "works"), done],
        limits: vec!["Claude · 41 %".into()],
        planned: vec!["03:00 · Codex · api".into()],
        places: vec![place("shop-web"), place("api")],
        agents: vec![agent("claude", "Claude Code"), agent("codex", "Codex"), agent("cursor", "Cursor")],
        last: "claude".into(),
        ..Known::default()
    }
}

impl Set {
    /// A computer with two sessions and a phone. `on`: its user works from there.
    pub async fn new(on: bool) -> Self {
        let (telegram, base) = Telegram::open().await;
        let table = Arc::new(Table::default());
        table.on.store(on, Ordering::SeqCst);
        *table.known.lock().unwrap() = Some(desk());
        let (desk, work) = (Box::new(Hands(table.clone())), Work::new(Box::new(Hands(table.clone()))));
        let kept = Mutex::new(Kept::default());
        let phone = Arc::new(Inner { line: Line::new(&base), desk, kept, work, news: Notify::new() });
        phone.work_settles().await;
        Self { telegram, table, phone }
    }

    /// Waits until something is so, for ten seconds at most.
    pub async fn until(&self, what: &str, so: impl Fn(&Self) -> bool) {
        for _ in 0..1_000 {
            if so(self) {
                return;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        panic!("never: {what}; the phone has {:#?}", self.telegram.said());
    }

    /// Waits until this was said there, and says with how many messages it came.
    pub async fn hears(&self, text: &str) -> usize {
        self.until(text, |s| s.telegram.said().iter().any(|said| said.contains(text))).await;
        self.telegram.said().len()
    }

    /// Everything that was told so far has been read and worked through.
    pub async fn settled(&self) {
        let last = self.telegram.number();
        // Whoever asks for what comes after it has handed on all that came before.
        let asks_on =
            |s: &Self| s.telegram.of("getUpdates").last().is_some_and(|ask| ask["offset"].as_i64() > Some(last));
        self.until("it has read all", |s| asks_on(s) || !s.phone.kept().listening).await;
        self.until("it has done all", |s| s.phone.work.is_idle()).await;
        tokio::time::sleep(Duration::from_millis(30)).await;
    }

    /// Presses the button that says so now.
    pub async fn press(&self, says: &str) {
        self.telegram.presses(&self.telegram.key(says));
        self.settled().await;
    }

    pub fn told(&self) -> Vec<(String, String)> {
        self.table.told.lock().unwrap().iter().map(|(s, letter)| (s.clone(), letter.text.clone())).collect()
    }
}

/// Whether somebody is asked at the computer before `session` pushes by force: in a project its user trusts, with a rule
/// that calms it down, the brake off and an agent that never asks. Without the phone nobody is.
pub fn asks_here(session: &str) -> bool {
    let calm = serde_json::from_value(json!({
        "id": "r", "enabled": true, "action": "low", "tool": "Bash", "pattern": "git push"
    }));
    let trusted = ProjectPolicy { path: "/w".into(), mode: "trusted".into(), note: String::new() };
    let easy = Settings {
        brake: "off".into(),
        brake_bypass: "off".into(),
        auto_allow_max: "medium".into(),
        rules: vec![calm.unwrap()],
        projects: vec![trusted],
        ..Settings::default()
    };
    let input = json!({ "command": "git push --force origin main" });
    let asks = Request { tool: "Bash", input: &input, cwd: "/w/shop-web", session, truncated: false };
    let eval = rules::evaluate(&asks, &easy, &SessionGrants::default());
    let serious = brake::serious(&asks, &eval);
    matches!(brake::word(&asks, &eval, serious, &easy, brake::Mode::Never), brake::Word::Ask(_))
}

pub fn run<T>(test: impl std::future::Future<Output = T>) -> T {
    tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build().unwrap().block_on(test)
}
