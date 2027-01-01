//! Approvals from the phone: a request nobody answers at the computer goes to a
//! Telegram bot of the user's own, with Allow and Deny under it.
//!
//! Nothing here runs until the user connects a bot in Settings (Safety). It
//! only ever calls out, to api.telegram.org, and listens there only while a
//! request waits on the phone or a phone is being connected: no port is opened
//! on this computer.
//!
//! The phone can do less than the island:
//! - Allow is there for low and medium risk, never above; `pipe` holds to that
//!   whatever arrives (`answer_from_phone`). Anything can be denied.
//! - Allow is there only when the message shows all of the request. One that is
//!   too long for it, or that a secret was taken out of, is allowed at the
//!   computer.
//! - Only the person who sent the pairing code counts, in their own chat with
//!   the bot. A button works once, for its one request.
//!
//! Telegram carries the messages and can read them, so what looks like a secret
//! is taken out first, and once a request is over its message shrinks to one
//! line without the command. The bot's token, and whom it is connected to, are
//! in the system's credential store — not in the settings, never in the log.
//!
//! With a switch of its own, off at first, the same person works from there, too
//! (`phone/work.rs`). Then the bot is listened to all the while. It has one reader
//! for both: two would take each other's messages away.

mod bench;
mod form;
mod gate;
mod parcel;
mod plan;
#[cfg(test)]
mod pretend;
mod words;
mod work;

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use keyring::Entry;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::{oneshot, Notify};

use crate::i18n::{pick, say};
use crate::log;
use crate::redact::redact;
use crate::risk::{Assessment, Level};
use crate::settings::Settings;

const TELEGRAM: &str = "https://api.telegram.org";
/// How long Telegram may take over an answer…
const PATIENCE: Duration = Duration::from_secs(10);
/// …besides the seconds it is asked to hold one back while nobody presses
/// anything (`getUpdates`). Listening ends at most this long after the last
/// request did.
const HELD: u64 = 10;
/// The same while nothing waits and somebody may write at any moment: as long as Telegram holds one back.
const HELD_LONG: u64 = 50;
/// While nothing waits nobody tries again more often than this, in seconds, once the net is gone.
const REST: u64 = 60;
/// After a week without any, Telegram begins at another number, which may be a smaller one.
const A_WEEK: Duration = Duration::from_secs(6 * 24 * 3600);
/// The longest answer read.
const LONGEST_ANSWER: usize = 1 << 20;
/// So many presses and messages are asked for at once, and so long may they be together. Anybody can write to a bot: no
/// pile of long messages may stand between it and its user's presses.
const AT_ONCE: u64 = 20;
const LONGEST_NEWS: usize = 8 << 20;

/// How long a pairing code holds, and how many wrong ones it survives.
const PAIRING: Duration = Duration::from_secs(5 * 60);
const MOST_WRONG: u8 = 5;

/// Requests on the phone at once; more wait at the computer alone.
const MOST_OPEN: usize = 8;
/// The most of a request a message shows, in UTF-16 units: Telegram takes 4096
/// for all of it, and the rest needs room.
const LONGEST_REQUEST: usize = 3000;
/// A tool's name.
const LONGEST_NAME: usize = 200;
const LONGEST_FINDINGS: usize = 600;

/// Without a connection a message shrinks at one of these, each so long after the one before.
const AGAIN: [Duration; 3] = if cfg!(test) {
    [Duration::ZERO; 3]
} else {
    [Duration::from_secs(5), Duration::from_secs(60), Duration::from_secs(600)]
};
/// Nobi ends no later for that than this.
const GOES_WITHIN: Duration = Duration::from_secs(2);

const KEYRING_SERVICE: &str = "Nobi";
const KEYRING_USER: &str = "telegram-bot";

/// The bot and the one person it talks to. No `Debug`: the token is a secret.
#[derive(Clone, Serialize, Deserialize)]
struct Paired {
    token: String,
    /// The bot's name, without the @.
    bot: String,
    chat: i64,
    user: i64,
    /// The person's first name, for Settings.
    name: String,
}

/// What went wrong with Telegram, as the code Settings has words for.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Trouble {
    /// The token is not, or no longer, a bot's.
    Token,
    /// Another program reads this bot's messages.
    Busy,
    /// The user blocked the bot, or deleted the chat.
    Blocked,
    Offline,
    Refused,
    /// Too many wrong codes: pairing starts over.
    Codes,
    /// The credential store did not take it.
    Store,
}

impl Trouble {
    fn code(self) -> &'static str {
        match self {
            Self::Token => "token",
            Self::Busy => "busy",
            Self::Blocked => "blocked",
            Self::Offline => "offline",
            Self::Refused => "refused",
            Self::Codes => "codes",
            Self::Store => "store",
        }
    }
}

// ── What goes to the phone ────────────────────────────────────────────────────

/// A request, as `pipe` hands it over.
pub struct Asked<'a> {
    pub id: &'a str,
    /// The agent's name; empty for Claude Code.
    pub agent: &'a str,
    pub project: &'a str,
    pub tool: &'a str,
    pub input: &'a Value,
    /// "permission", or "question" / "plan", which are answered on the island.
    pub kind: &'static str,
    pub risk: &'a Assessment,
    pub engine_level: Level,
    /// The relay cut it.
    pub truncated: bool,
}

/// A message being written: its text, and which parts are bold or a block.
/// Telegram is told so by position, in UTF-16 units, so nothing in a command
/// can pass for formatting.
#[derive(Default)]
struct Text {
    text: String,
    marks: Vec<Value>,
}

fn units(text: &str) -> usize {
    text.encode_utf16().count()
}

/// The first `most` UTF-16 units of `text`, and whether that was all of it.
fn cut(text: &str, most: usize) -> (&str, bool) {
    let mut used = 0;
    for (at, c) in text.char_indices() {
        used += c.len_utf16();
        if used > most {
            return (&text[..at], false);
        }
    }
    (text, true)
}

impl Text {
    fn plain(text: &str) -> Self {
        Self { text: text.into(), marks: Vec::new() }
    }

    fn put(&mut self, text: &str) -> &mut Self {
        self.text.push_str(text);
        self
    }

    fn mark(&mut self, kind: &str, text: &str) -> &mut Self {
        if !text.is_empty() {
            self.marks.push(json!({ "type": kind, "offset": units(&self.text), "length": units(text) }));
        }
        self.put(text)
    }
}

/// What a message says, and whether it carries Allow and Deny.
struct Message {
    text: Text,
    allow: bool,
    deny: bool,
    /// "Bash · shop-web": what is left of it once the request is over.
    about: String,
    /// The session it is about: with *Work from your phone* a reply goes there.
    session: String,
}

fn level_name(level: Level) -> &'static str {
    match level {
        Level::Low => pick("LOW", "DÜŞÜK"),
        Level::Medium => pick("MEDIUM", "ORTA"),
        Level::High => pick("HIGH", "YÜKSEK"),
        Level::Critical => pick("CRITICAL", "KRİTİK"),
    }
}

/// All a request asks for, in words: the command, or the file and what goes
/// into it. Every other thing it says is written out below, so what the phone
/// shows is what runs.
fn whole(tool: &str, input: &Value) -> String {
    let text = |key: &str| input.get(key).and_then(Value::as_str);
    let (mut out, told): (String, &[&str]) = match tool {
        "Bash" | "PowerShell" if text("command").is_some() => {
            (text("command").unwrap_or("").to_string(), &["command", "description"])
        }
        "Write" if text("file_path").is_some() && text("content").is_some() => (
            format!("{}\n\n{}", text("file_path").unwrap_or(""), text("content").unwrap_or("")),
            &["file_path", "content"],
        ),
        "Edit" if text("file_path").is_some() && text("new_string").is_some() => {
            let side = |mark: &str, key: &str| {
                text(key).unwrap_or("").lines().map(|l| format!("{mark} {l}\n")).collect::<String>()
            };
            let changes = format!("{}{}", side("-", "old_string"), side("+", "new_string"));
            (
                format!("{}\n\n{}", text("file_path").unwrap_or(""), changes.trim_end()),
                &["file_path", "old_string", "new_string"],
            )
        }
        "WebFetch" if text("url").is_some() => (text("url").unwrap_or("").to_string(), &["url"]),
        _ => (serde_json::to_string_pretty(input).unwrap_or_default(), &[]),
    };
    if !told.is_empty() {
        for (key, value) in input.as_object().into_iter().flatten().filter(|(k, _)| !told.contains(&k.as_str())) {
            // A switch that is off, or a value that is not there, asks for nothing.
            if !matches!(value, Value::Null | Value::Bool(false)) {
                out.push_str(&format!("\n{key}: {value}"));
            }
        }
    }
    out
}

fn compose(a: &Asked) -> Message {
    let agent = if a.agent.is_empty() { "Claude Code" } else { a.agent };
    let project = cut(a.project, 60).0;
    // An MCP tool's name ends in what it does (`…__share_with_anyone`): whole, or no Allow.
    let (tool, named) = cut(a.tool, LONGEST_NAME);
    let about = format!("{tool} · {project}");
    let mut text = Text::default();
    if a.kind != "permission" {
        let what = if a.kind == "plan" {
            say!("{agent} has a plan for you.", "{agent} bir plan hazırladı.", agent = agent)
        } else {
            say!("{agent} has a question for you.", "{agent} sana bir soru soruyor.", agent = agent)
        };
        text.mark("bold", project).put(&format!("\n{what}\n"));
        text.put(pick("It is waiting at the computer.", "Cevabını bilgisayarda bekliyor."));
        return Message { text, allow: false, deny: false, about: project.to_string(), session: String::new() };
    }

    let full = whole(a.tool, a.input);
    // Far more than is shown, so that a secret at the end of what is shown is
    // still seen whole and taken out.
    let (head, fits) = cut(&full, 4 * LONGEST_REQUEST);
    let safe = redact(head);
    let (shown, shows_it) = cut(&safe, LONGEST_REQUEST);
    let shows_it = shows_it && fits;
    let all = shows_it && named;
    text.mark("bold", &format!("{} · {project}", level_name(a.risk.level)));
    text.put(&format!("\n{agent} · {tool}{}\n\n", if named { "" } else { "…" }));
    text.mark("pre", shown);
    if !shows_it {
        text.put("…");
    }
    text.put("\n\n");
    let mut room = LONGEST_FINDINGS;
    let mut said: Vec<&str> = Vec::new();
    for f in &a.risk.findings {
        let line = redact(&if f.detail.is_empty() {
            format!("• {}\n", f.label)
        } else {
            format!("• {}: {}\n", f.label, f.detail)
        });
        if units(&line) > room || said.contains(&f.label) && f.detail.is_empty() {
            continue;
        }
        said.push(f.label);
        room -= units(&line);
        text.put(&line);
    }

    let why = if a.risk.level.max(a.engine_level) > Level::Medium {
        Some(pick("This risk is allowed only at the computer.", "Bu riske yalnızca bilgisayarda izin verilir."))
    } else if a.truncated || !all {
        Some(pick(
            "There is more of it than fits here, so it is allowed only at the computer.",
            "Tamamı buraya sığmıyor; izin yalnızca bilgisayarda verilir.",
        ))
    } else if safe != head {
        Some(pick(
            "Something that looks like a secret was taken out, so it is allowed only at the computer.",
            "Gizli görünen bir değer çıkarıldı; izin yalnızca bilgisayarda verilir.",
        ))
    } else {
        None
    };
    if let Some(why) = why {
        text.put(&format!("\n{why}"));
    }
    Message { text, allow: why.is_none(), deny: true, about, session: String::new() }
}

/// The one line a message becomes when its request is over. `asked`: it was a
/// permission request, not a question or a plan.
fn closing(asked: bool, decision: &str, by: &str) -> &'static str {
    match (decision, by) {
        ("allow" | "deny", "phone") if !asked => work::closes(decision),
        ("allow" | "deny", _) if !asked => pick("✓ Answered at the computer", "✓ Bilgisayarda cevaplandı"),
        ("allow", "phone") => pick("✓ Allowed", "✓ İzin verildi"),
        ("deny", "phone") => pick("✕ Denied", "✕ Reddedildi"),
        ("allow", _) => pick("✓ Allowed at the computer", "✓ Bilgisayarda izin verildi"),
        ("deny", _) => pick("✕ Denied at the computer", "✕ Bilgisayarda reddedildi"),
        (_, "timeout") => {
            pick("⏱ Nobody answered; it is asked at the computer now", "⏱ Cevaplanmadı; artık bilgisayarda soruluyor")
        }
        (_, "undelivered") => {
            pick("⚠ Too late: the request was over already", "⚠ Geç kaldı: istek çoktan sona ermişti")
        }
        _ => pick("No longer waiting", "Artık beklemiyor"),
    }
}

// ── Telegram ──────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct Update {
    update_id: i64,
    message: Option<Said>,
    callback_query: Option<Press>,
}

/// A message. What is an `Option<Value>` is only looked for, whatever stands in it.
#[derive(Deserialize)]
struct Said {
    #[serde(default)]
    from: Option<Person>,
    chat: Chat,
    /// Seconds since 1970.
    #[serde(default)]
    date: i64,
    #[serde(default)]
    text: String,
    #[serde(default)]
    caption: String,
    #[serde(default)]
    reply_to_message: Option<Replied>,
    #[serde(default)]
    photo: Vec<Value>,
    document: Option<Value>,
    voice: Option<Value>,
    // Marks of what its sender hasn't written there and just now (`phone/gate.rs`).
    forward_origin: Option<Value>,
    forward_from: Option<Value>,
    forward_from_chat: Option<Value>,
    forward_sender_name: Option<Value>,
    forward_date: Option<Value>,
    is_automatic_forward: Option<Value>,
    via_bot: Option<Value>,
    edit_date: Option<Value>,
    sender_chat: Option<Value>,
}

#[derive(Deserialize)]
struct Replied {
    message_id: i64,
}

#[derive(Deserialize)]
struct Press {
    id: String,
    from: Person,
    message: Option<Where>,
    data: Option<String>,
}

#[derive(Deserialize)]
struct Where {
    chat: Chat,
}

#[derive(Deserialize)]
struct Person {
    id: i64,
    #[serde(default)]
    is_bot: bool,
    #[serde(default)]
    first_name: String,
    username: Option<String>,
}

#[derive(Deserialize)]
struct Chat {
    id: i64,
    #[serde(rename = "type", default)]
    kind: String,
}

#[derive(Deserialize)]
struct Sent {
    message_id: i64,
}

struct Line {
    http: Option<reqwest::Client>,
    base: String,
}

impl Line {
    fn new(base: &str) -> Self {
        let http = reqwest::Client::builder()
            .connect_timeout(PATIENCE)
            .timeout(PATIENCE + Duration::from_secs(HELD))
            .redirect(reqwest::redirect::Policy::none())
            .build();
        Self { http: http.ok(), base: base.to_string() }
    }

    /// Asks Telegram one thing. An error says only what kind it is: the address
    /// asked holds the token, and reqwest's own errors name the address.
    async fn ask<T: DeserializeOwned>(&self, token: &str, method: &str, body: &Value) -> Result<T, Trouble> {
        let http = self.http.as_ref().ok_or(Trouble::Offline)?;
        let asked = http.post(format!("{}/bot{token}/{method}", self.base)).json(body);
        self.answer(asked, LONGEST_ANSWER).await.map(|(result, _)| result)
    }

    /// What comes back, `most` bytes of it, and when that was by Telegram's clock, in seconds since 1970.
    async fn answer<T: DeserializeOwned>(
        &self,
        asked: reqwest::RequestBuilder,
        most: usize,
    ) -> Result<(T, Option<i64>), Trouble> {
        #[derive(Deserialize)]
        struct Answer<T> {
            result: Option<T>,
        }
        let mut response = asked.send().await.map_err(|_| Trouble::Offline)?;
        let status = response.status().as_u16();
        let at = response.headers().get("date").and_then(|date| gate::time_of(date.to_str().ok()?));
        let mut bytes = Vec::new();
        while let Some(part) = response.chunk().await.map_err(|_| Trouble::Offline)? {
            if bytes.len() + part.len() > most {
                return Err(Trouble::Refused);
            }
            bytes.extend_from_slice(&part);
        }
        match status {
            200 => {
                let answer: Option<Answer<T>> = serde_json::from_slice(&bytes).ok();
                answer.and_then(|a| a.result).map(|result| (result, at)).ok_or(Trouble::Refused)
            }
            401 | 404 => Err(Trouble::Token),
            403 => Err(Trouble::Blocked),
            409 => Err(Trouble::Busy),
            429 | 500.. => Err(Trouble::Offline),
            _ => Err(Trouble::Refused),
        }
    }

    async fn send(&self, to: &Paired, message: &Message, word: &str) -> Result<i64, Trouble> {
        let button = |text: &str, what: &str| json!({ "text": text, "callback_data": format!("{what}:{word}") });
        let mut row = Vec::new();
        if message.deny {
            row.push(button(pick("✕ Deny", "✕ Reddet"), "d"));
        }
        if message.allow {
            row.push(button(pick("✓ Allow once", "✓ Bir kez izin ver"), "a"));
        }
        let mut body = json!({
            "chat_id": to.chat,
            "text": message.text.text,
            "entities": message.text.marks,
            "link_preview_options": { "is_disabled": true },
        });
        if !row.is_empty() {
            body["reply_markup"] = json!({ "inline_keyboard": [row] });
        }
        self.ask::<Sent>(&to.token, "sendMessage", &body).await.map(|s| s.message_id)
    }

    /// A message with whatever is to stand under it (`reply_markup`). Its number there.
    async fn post(&self, to: &Paired, text: &Text, markup: Option<Value>) -> Result<i64, Trouble> {
        let mut body = json!({
            "chat_id": to.chat, "text": text.text, "entities": text.marks,
            "link_preview_options": { "is_disabled": true },
        });
        if let Some(markup) = markup {
            body["reply_markup"] = markup;
        }
        self.ask::<Sent>(&to.token, "sendMessage", &body).await.map(|sent| sent.message_id)
    }

    async fn say(&self, token: &str, chat: i64, text: &str) -> Result<Sent, Trouble> {
        self.ask(token, "sendMessage", &json!({ "chat_id": chat, "text": text })).await
    }

    /// The next presses and messages, from number `next` on. Telegram holds the
    /// answer back for `held` seconds while there are none.
    async fn updates(&self, token: &str, next: i64, held: u64) -> Result<Vec<Update>, Trouble> {
        self.news(token, next, held).await.map(|(updates, _)| updates)
    }

    /// The same, and when that was by Telegram's clock.
    async fn news(&self, token: &str, next: i64, held: u64) -> Result<(Vec<Update>, Option<i64>), Trouble> {
        let allowed = ["message", "callback_query"];
        let body = json!({ "offset": next, "limit": AT_ONCE, "timeout": held, "allowed_updates": allowed });
        let http = self.http.as_ref().ok_or(Trouble::Offline)?;
        let asked = http.post(format!("{}/bot{token}/getUpdates", self.base)).json(&body);
        let asked = asked.timeout(PATIENCE + Duration::from_secs(held));
        let (told, at): (Vec<Value>, _) = self.answer(asked, LONGEST_NEWS).await?;
        // One this cannot read still counts by its number, or it would come again for ever.
        let read = |v: Value| {
            let update_id = v.get("update_id").and_then(Value::as_i64)?;
            Some(serde_json::from_value(v).unwrap_or(Update { update_id, message: None, callback_query: None }))
        };
        Ok((told.into_iter().filter_map(read).collect(), at))
    }
}

// ── The phone's side ──────────────────────────────────────────────────────────

/// What this needs of the app. Tests stand in for it.
trait Desk: Send + Sync + 'static {
    /// Answers a waiting request; an error when it cannot be, or may not be.
    fn answer(&self, request: &str, allow: bool) -> Result<(), &'static str>;
    /// The connection as the credential store has it.
    fn read(&self) -> Option<Paired>;
    fn write(&self, paired: Option<&Paired>) -> Result<(), ()>;
    /// A phone was connected (true) or taken off (false).
    fn switched(&self, on: bool);
    /// Something Settings shows has changed.
    fn changed(&self);
}

struct Pairing {
    token: String,
    bot: String,
    code: String,
    until: Instant,
    wrong: u8,
}

/// A message whose buttons still count.
struct Open {
    request: String,
    allow: bool,
}

/// A message with a request in it, until one line stands in its place.
#[derive(Clone)]
struct Stands {
    to: Arc<Paired>,
    id: i64,
    asked: bool,
    about: String,
}

#[derive(Default)]
struct Kept {
    paired: Option<Arc<Paired>>,
    /// The credential store has been read.
    read: bool,
    pairing: Option<Pairing>,
    /// By the word a message's buttons carry.
    open: HashMap<String, Open>,
    /// By the same word.
    stands: HashMap<String, Stands>,
    listening: bool,
    /// The number of the next update wanted from Telegram, and when one came last.
    next: i64,
    came: Option<Instant>,
    trouble: Option<Trouble>,
    /// Nobody works from there any more, as too much that was wrong came at once.
    flood: bool,
    /// When a press of somebody else's was written down last.
    strange: Option<Instant>,
}

struct Inner {
    line: Line,
    desk: Box<dyn Desk>,
    kept: Mutex<Kept>,
    work: work::Work,
    /// Whoever listens looks anew whether there is anything to listen for.
    news: Notify,
}

/// How a request ended, for the message about it.
struct End {
    decision: String,
    by: String,
}

/// A request's way to the phone. `over` ends it, wherever it was answered.
#[must_use]
pub struct Trip(Option<oneshot::Sender<End>>);

impl Trip {
    pub fn over(self, decision: &str, by: &str) {
        if let Some(tx) = self.0 {
            let _ = tx.send(End { decision: decision.to_string(), by: by.to_string() });
        }
    }
}

/// A word nobody can guess: 128 random bits.
fn fresh_word() -> Option<String> {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).ok()?;
    Some(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

/// Six digits, for a person to type.
fn fresh_code() -> Option<String> {
    let mut bytes = [0u8; 8];
    getrandom::fill(&mut bytes).ok()?;
    Some(format!("{:06}", u64::from_le_bytes(bytes) % 1_000_000))
}

/// `123456789:AAE…`, as BotFather writes them.
fn looks_like_token(text: &str) -> bool {
    text.split_once(':').is_some_and(|(id, secret)| {
        (5..=20).contains(&id.len())
            && id.bytes().all(|b| b.is_ascii_digit())
            && (20..=100).contains(&secret.len())
            && secret.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    })
}

impl Inner {
    fn kept(&self) -> MutexGuard<'_, Kept> {
        self.kept.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Notes what went wrong, or that nothing does any more, for Settings.
    fn trouble(&self, trouble: Option<Trouble>) {
        let news = {
            let mut kept = self.kept();
            std::mem::replace(&mut kept.trouble, trouble) != trouble
        };
        if news {
            if let Some(t) = trouble {
                log::line(format!("phone: {}", t.code()));
            }
            self.desk.changed();
        }
    }

    /// Whom to write to. The credential store is asked once, off the runtime's
    /// own threads: it may show a prompt and wait for the user.
    async fn paired(self: &Arc<Self>) -> Option<Arc<Paired>> {
        if self.kept().read {
            return self.kept().paired.clone();
        }
        let me = self.clone();
        let found = tauri::async_runtime::spawn_blocking(move || me.desk.read()).await.ok().flatten();
        let mut kept = self.kept();
        if !kept.read {
            kept.read = true;
            kept.paired = found.map(Arc::new);
        }
        kept.paired.clone()
    }

    /// One request's way: it goes out when nobody answered it for `after`, and
    /// its message shrinks when it is over.
    async fn carry(
        self: Arc<Self>,
        message: Message,
        request: String,
        after: Duration,
        mut over: oneshot::Receiver<End>,
    ) {
        if tokio::time::timeout(after, &mut over).await.is_ok() {
            return;
        }
        let (Some(to), Some(word)) = (self.paired().await, fresh_word()) else { return };
        if message.deny {
            let mut kept = self.kept();
            if kept.open.len() >= MOST_OPEN {
                return;
            }
            kept.open.insert(word.clone(), Open { request: request.clone(), allow: message.allow });
        }
        let sent = self.line.send(&to, &message, &word).await;
        self.trouble(sent.as_ref().err().copied());
        let Ok(id) = sent else {
            self.kept().open.remove(&word);
            return;
        };
        log::line(format!("id={request} sent to the phone"));
        self.work_about(id, &message.session);
        let stands = Stands { to, id, asked: message.deny, about: message.about };
        self.kept().stands.insert(word.clone(), stands.clone());
        self.clone().listen();
        let end = over.await.unwrap_or(End { decision: "none".into(), by: String::new() });
        self.kept().open.remove(&word);
        self.shrinks(&word, &stands, &end).await;
    }

    /// The message shrinks, a little later where there is no connection just now.
    async fn shrinks(&self, word: &str, stands: &Stands, end: &End) {
        let mut again = AGAIN.into_iter();
        while self.shrink(stands, end).await == Err(Trouble::Offline) {
            let Some(pause) = again.next() else { return };
            tokio::time::sleep(pause).await;
        }
        self.kept().stands.remove(word);
    }

    /// Takes the request out of its message: one line says what became of it.
    async fn shrink(&self, Stands { to, id, asked, about }: &Stands, end: &End) -> Result<(), Trouble> {
        let text = format!("{} · {about}", closing(*asked, &end.decision, &end.by));
        let body = json!({ "chat_id": to.chat, "message_id": id, "text": text });
        self.line.ask::<Value>(&to.token, "editMessageText", &body).await.map(drop)
    }

    /// Nobi ends, and no request that still stands there is waited for any more.
    async fn shrink_all(self: Arc<Self>, all: Vec<Stands>) {
        let mut shrinks = tokio::task::JoinSet::new();
        for stands in all {
            let me = self.clone();
            shrinks.spawn(async move {
                let _ = me.shrink(&stands, &End { decision: "none".into(), by: String::new() }).await;
            });
        }
        let _ = tokio::time::timeout(GOES_WITHIN, async { while shrinks.join_next().await.is_some() {} }).await;
    }

    /// Reads what the bot is told, as long as there is something to be told: a
    /// message with buttons, a pairing, or whatever its user may write with
    /// *Work from your phone* switched on.
    fn listen(self: Arc<Self>) {
        if std::mem::replace(&mut self.kept().listening, true) {
            return;
        }
        tauri::async_runtime::spawn(async move {
            let mut failed = 0u32;
            loop {
                // Whoever switches it off from here on is heard.
                let news = self.news.notified();
                let works = self.work.bench.is_on();
                let (token, next, over, waits) = {
                    let mut kept = self.kept();
                    let over = kept.pairing.take_if(|p| Instant::now() >= p.until).is_some();
                    let waits = kept.pairing.is_some() || !kept.open.is_empty();
                    let token = match &kept.pairing {
                        Some(p) => Some(p.token.clone()),
                        None if !waits && !works => None,
                        None => kept.paired.as_ref().map(|p| p.token.clone()),
                    };
                    // A token that is none any more stays none.
                    let token = token.filter(|_| waits || failed == 0 || kept.trouble != Some(Trouble::Token));
                    kept.listening = token.is_some();
                    if kept.came.is_some_and(|at| at.elapsed() > A_WEEK) {
                        (kept.next, kept.came) = (0, None);
                    }
                    (token, kept.next, over, waits)
                };
                if over {
                    self.desk.changed();
                }
                let Some(token) = token else { return };
                let held = if waits { HELD } else { HELD_LONG };
                let told = tokio::select! {
                    told = self.line.news(&token, next, held) => told,
                    // What it might just have been told comes again: nobody has said that it was heard.
                    () = news => continue,
                };
                match told {
                    Ok((updates, at)) => {
                        failed = 0;
                        self.trouble(None);
                        let at = at.unwrap_or_else(|| (crate::audit::now_ms() / 1_000) as i64);
                        for update in updates {
                            {
                                // Each is read once, whatever its server says.
                                let mut kept = self.kept();
                                if update.update_id < kept.next {
                                    continue;
                                }
                                (kept.next, kept.came) = (update.update_id + 1, Some(Instant::now()));
                            }
                            self.take(update, at).await;
                        }
                    }
                    Err(trouble) => {
                        self.trouble(Some(trouble));
                        failed += 1;
                        let rest = if waits { 1 << failed.min(4) } else { (1 << failed.min(6)).min(REST) };
                        let _ = tokio::time::timeout(Duration::from_secs(rest), self.news.notified()).await;
                    }
                }
            }
        });
    }

    async fn take(self: &Arc<Self>, update: Update, at: i64) {
        if let Some(press) = update.callback_query {
            self.pressed(press).await;
        } else if let Some(said) = update.message {
            self.said(said, at).await;
        } else {
            self.work_wrong();
        }
    }

    /// A button was pressed.
    async fn pressed(self: &Arc<Self>, press: Press) {
        let Some(to) = self.kept().paired.clone() else { return };
        if press.from.id != to.user || press.message.as_ref().is_none_or(|m| m.chat.id != to.chat) {
            let strange = self.kept().strange.replace(Instant::now());
            if strange.is_none_or(|at| at.elapsed() >= Duration::from_secs(60)) {
                log::line("phone: a press from somebody else was ignored");
            }
            self.work_wrong();
            return;
        }
        if press.data.as_deref().is_some_and(work::is_ours) {
            if self.work.bench.is_on() {
                self.work_pressed(&to, press);
            }
            return;
        }
        let data = press.data.unwrap_or_default();
        let (what, word) = data.split_once(':').unwrap_or_default();
        let allow = what == "a";
        if !allow && what != "d" {
            return;
        }
        let open = self.kept().open.remove(word);
        if open.is_none() {
            self.work_wrong();
        }
        let done = match open {
            None => Err("not_pending"),
            // The message had no such button.
            Some(o) if allow && !o.allow => Err("computer_only"),
            Some(o) => self.desk.answer(&o.request, allow),
        };
        let text = match done {
            Ok(()) if allow => pick("Allowed", "İzin verildi"),
            Ok(()) => pick("Denied", "Reddedildi"),
            Err("not_pending") => pick("It is no longer waiting.", "Bu istek artık beklemiyor."),
            Err(_) => pick("This one is allowed only at the computer.", "Buna yalnızca bilgisayarda izin verilir."),
        };
        let body = json!({ "callback_query_id": press.id, "text": text });
        let _ = self.line.ask::<Value>(&to.token, "answerCallbackQuery", &body).await;
    }

    /// The bot was written to: the pairing code, if one is waited for, or what its
    /// user wants done from there.
    async fn said(self: &Arc<Self>, said: Said, at: i64) {
        let works = {
            let kept = self.kept();
            kept.paired.clone().filter(|_| kept.pairing.is_none())
        };
        if let Some(to) = works.filter(|_| self.work.bench.is_on()) {
            self.work_said(&to, said, at);
            return;
        }
        // Only a person, in their own chat with the bot: in a group anyone
        // could press the buttons.
        let Some(from) = said.from.filter(|f| !f.is_bot && said.chat.kind == "private") else { return };
        let text = said.text.trim();
        let code = text.strip_prefix("/start").unwrap_or(text).trim().replace(' ', "");
        enum Then {
            Pair(Paired),
            Ask,
            Wrong,
            Enough,
        }
        let (token, then) = {
            let mut kept = self.kept();
            let Some(p) = kept.pairing.as_mut() else { return };
            let token = p.token.clone();
            let then = if code.is_empty() {
                Then::Ask
            } else if code == p.code {
                let name = if from.first_name.is_empty() { from.username.unwrap_or_default() } else { from.first_name };
                Then::Pair(Paired { token: token.clone(), bot: p.bot.clone(), chat: said.chat.id, user: from.id, name })
            } else {
                p.wrong += 1;
                if p.wrong >= MOST_WRONG {
                    Then::Enough
                } else {
                    Then::Wrong
                }
            };
            if matches!(then, Then::Pair(_) | Then::Enough) {
                kept.pairing = None;
            }
            (token, then)
        };
        let reply = match then {
            Then::Ask => pick(
                "Send me the six digits Nobi's settings show.",
                "Nobi'nin ayarlarında görünen altı haneyi bana gönder.",
            ),
            Then::Wrong => pick("That is not the code Nobi shows.", "Bu, Nobi'nin gösterdiği kod değil."),
            Then::Enough => {
                self.trouble(Some(Trouble::Codes));
                pick("Too many wrong codes. Start again in Nobi.", "Çok fazla yanlış kod. Nobi'de yeniden başla.")
            }
            Then::Pair(paired) => {
                let me = self.clone();
                let kept = paired.clone();
                let stored = tauri::async_runtime::spawn_blocking(move || me.desk.write(Some(&kept))).await;
                if matches!(stored, Ok(Ok(()))) {
                    {
                        let mut kept = self.kept();
                        (kept.read, kept.paired) = (true, Some(Arc::new(paired)));
                    }
                    log::line("phone: connected");
                    self.desk.switched(true);
                    self.desk.changed();
                    pick(
                        "Connected. Requests nobody answers at the computer come here. High risk is allowed only there.",
                        "Bağlandı. Bilgisayarda cevaplanmayan istekler buraya gelir. Yüksek riske yalnızca orada izin verilir.",
                    )
                } else {
                    self.trouble(Some(Trouble::Store));
                    pick("Nobi could not save the connection.", "Nobi bağlantıyı kaydedemedi.")
                }
            }
        };
        let _ = self.line.say(&token, said.chat.id, reply).await;
    }

    /// Checks the token and waits for its owner to send the code.
    async fn connect(self: &Arc<Self>, token: &str) -> Result<(), &'static str> {
        let token = token.trim();
        if !looks_like_token(token) {
            return Err("shape");
        }
        let me: Person = self.line.ask(token, "getMe", &json!({})).await.map_err(Trouble::code)?;
        let bot = me.username.filter(|_| me.is_bot).ok_or("token")?;
        // Whatever the bot was told before is over: -1 is the last of it, and
        // asking for the one after forgets the rest.
        let last = self.line.updates(token, -1, 0).await.map_err(Trouble::code)?;
        let code = fresh_code().ok_or("refused")?;
        {
            let mut kept = self.kept();
            kept.next = last.last().map_or(0, |u| u.update_id + 1);
            kept.trouble = None;
            let until = Instant::now() + PAIRING;
            kept.pairing = Some(Pairing { token: token.to_string(), bot, code, until, wrong: 0 });
        }
        self.clone().listen();
        self.desk.changed();
        Ok(())
    }

    /// Forgets the phone. Nothing is told to Telegram: the bot is the user's,
    /// to keep or to delete there.
    fn disconnect(&self) -> Result<(), &'static str> {
        self.desk.write(None).map_err(|()| "store")?;
        let mut kept = self.kept();
        (kept.read, kept.paired, kept.pairing, kept.trouble, kept.flood) = (true, None, None, None, false);
        kept.open.clear();
        drop(kept);
        self.news.notify_waiters();
        self.desk.switched(false);
        self.desk.changed();
        Ok(())
    }
}

// ── The app ───────────────────────────────────────────────────────────────────

struct App(AppHandle);

impl App {
    fn entry() -> Result<Entry, ()> {
        Entry::new(KEYRING_SERVICE, KEYRING_USER).map_err(|_| ())
    }
}

impl Desk for App {
    fn answer(&self, request: &str, allow: bool) -> Result<(), &'static str> {
        crate::pipe::answer_from_phone(&self.0, request, allow)
    }

    fn read(&self) -> Option<Paired> {
        if stand_in().is_some() {
            return IN_MEMORY.lock().unwrap_or_else(PoisonError::into_inner).clone();
        }
        serde_json::from_str(&Self::entry().ok()?.get_password().ok()?).ok()
    }

    fn write(&self, paired: Option<&Paired>) -> Result<(), ()> {
        if stand_in().is_some() {
            *IN_MEMORY.lock().unwrap_or_else(PoisonError::into_inner) = paired.cloned();
            return Ok(());
        }
        let entry = Self::entry()?;
        match paired {
            Some(p) => entry.set_password(&serde_json::to_string(p).map_err(|_| ())?).map_err(|_| ()),
            None => match entry.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
                Err(_) => Err(()),
            },
        }
    }

    fn switched(&self, on: bool) {
        let mut s = crate::current(&self.0);
        // Another phone, or none: whether somebody may work from there is asked anew.
        if (s.phone_approvals, s.phone_work) != (on, false) {
            (s.phone_approvals, s.phone_work) = (on, false);
            crate::store(&self.0, s);
        }
    }

    fn changed(&self) {
        let _ = self.0.emit_to("settings", "phone-changed", ());
    }
}

pub struct Phone(Arc<Inner>);

impl Phone {
    pub fn new(app: AppHandle) -> Self {
        let work = work::Work::new(Box::new(bench::App(app.clone())));
        let line = Line::new(&host());
        Self(Arc::new(Inner { line, desk: Box::new(App(app)), kept: Mutex::default(), work, news: Notify::new() }))
    }
}

/// Where Telegram is. A developer's build can be pointed at a stand-in
/// (`NOBI_TELEGRAM=http://127.0.0.1:…`), and the connection lies in memory then;
/// a build that is released doesn't know the variable.
fn host() -> String {
    stand_in().unwrap_or_else(|| TELEGRAM.into())
}

#[cfg(debug_assertions)]
fn stand_in() -> Option<String> {
    std::env::var("NOBI_TELEGRAM").ok().filter(|at| at.starts_with("http://127.0.0.1:"))
}

#[cfg(not(debug_assertions))]
fn stand_in() -> Option<String> {
    None
}

/// What a stand-in's connection is kept in.
static IN_MEMORY: Mutex<Option<Paired>> = Mutex::new(None);

/// *Work from your phone*, the language or the phone is another, or Nobi has just
/// begun: who listens, and what the bot's menu has.
pub fn settle(app: &AppHandle) {
    let Some(phone) = app.try_state::<Phone>().map(|phone| phone.0.clone()) else { return };
    tauri::async_runtime::spawn(async move { phone.work_settles().await });
}

/// A request that takes a hold waits at the computer now: what the phone has said to
/// its session and nobody has read yet waits with it.
pub fn a_hold_waits(app: &AppHandle, session: &str) {
    let _ = app.state::<Phone>().0.work_waits(session);
}

/// A session is being stopped, before anything that waits in it is denied for that. `unread`: the messages it won't get
/// to any more.
pub fn stops(app: &AppHandle, session: &str, unread: &[u64]) {
    app.state::<Phone>().0.work_stops(session, unread);
}

/// Whether a plan asks for so little that it may be approved from there.
pub fn may_approve(input: &Value, cwd: &str) -> bool {
    plan::level_of(input, cwd).is_some_and(|level| level <= Level::Medium)
}

/// A request of the session's is over. `here`: it was answered here, or denied from
/// there; else its agent asks in its own window now.
pub fn goes_on(app: &AppHandle, session: &str, here: bool) {
    let (phone, session) = (app.state::<Phone>().0.clone(), session.to_string());
    tauri::async_runtime::spawn(async move { phone.work_goes_on(&session, here).await });
}

/// Nobi ends: what stands on the phone of a request doesn't stay there. It begins at once, and what this gives waits
/// for it.
pub fn finish(app: &AppHandle) -> impl FnOnce() {
    let phone = app.try_state::<Phone>().map(|phone| phone.0.clone());
    let shrinks = phone.and_then(|phone| {
        let all: Vec<Stands> = phone.kept().stands.drain().map(|(_, stands)| stands).collect();
        (!all.is_empty()).then(|| tauri::async_runtime::spawn(phone.shrink_all(all)))
    });
    move || {
        let _ = shrinks.map(tauri::async_runtime::block_on);
    }
}

/// Sends a request to the phone if nobody answers it here first. Quiet hours
/// and do-not-disturb hold for the phone as well; full screen does not.
pub fn offer(app: &AppHandle, settings: &Settings, asked: &Asked, (session, cwd): (&str, &str)) -> Trip {
    if !settings.phone_approvals || crate::quiet::asked_for(settings).is_some() {
        return Trip(None);
    }
    let (tx, over) = oneshot::channel();
    let after = Duration::from_secs(u64::from(settings.phone_after_secs));
    let phone = app.state::<Phone>().0.clone();
    let message = Message { session: session.into(), ..compose(asked) };
    let request = asked.id.to_string();
    let form = (settings.phone_work && asked.kind != "permission" && !asked.truncated).then(|| work::Asks {
        request: request.clone(),
        kind: asked.kind,
        agent: asked.agent.into(),
        project: asked.project.into(),
        input: asked.input.clone(),
        session: session.into(),
        cwd: cwd.into(),
    });
    tauri::async_runtime::spawn(async move {
        let read = form.map(|form| tauri::async_runtime::spawn_blocking(|| work::Waits::of(form)));
        let waits = match read {
            Some(read) => read.await.ok().flatten(),
            None => None,
        };
        match waits {
            Some(waits) => phone.carry_form(waits, after, over).await,
            None => phone.carry(message, request, after, over).await,
        }
    });
    Trip(Some(tx))
}

/// What Settings shows.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// The connected bot and the person it writes to.
    bot: Option<String>,
    name: Option<String>,
    pairing: Option<PairingStatus>,
    trouble: Option<&'static str>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PairingStatus {
    bot: String,
    code: String,
    seconds: u64,
}

impl Inner {
    async fn status(self: &Arc<Self>) -> Status {
        let paired = self.paired().await;
        let kept = self.kept();
        Status {
            bot: paired.as_ref().map(|p| p.bot.clone()),
            name: paired.as_ref().map(|p| p.name.clone()),
            pairing: kept.pairing.as_ref().map(|p| PairingStatus {
                bot: p.bot.clone(),
                code: p.code.clone(),
                seconds: p.until.saturating_duration_since(Instant::now()).as_secs(),
            }),
            trouble: kept.trouble.map(Trouble::code).or(kept.flood.then_some("flood")),
        }
    }
}

#[tauri::command]
pub async fn phone_status(phone: State<'_, Phone>) -> Result<Status, String> {
    Ok(phone.0.status().await)
}

#[tauri::command]
pub async fn phone_connect(phone: State<'_, Phone>, token: String) -> Result<Status, String> {
    phone.0.connect(&token).await?;
    Ok(phone.0.status().await)
}

/// Stops waiting for the pairing code.
#[tauri::command]
pub async fn phone_cancel(phone: State<'_, Phone>) -> Result<Status, String> {
    phone.0.kept().pairing = None;
    Ok(phone.0.status().await)
}

#[tauri::command]
pub async fn phone_disconnect(phone: State<'_, Phone>) -> Result<Status, String> {
    let inner = phone.0.clone();
    inner.work_leaves().await;
    let done = tauri::async_runtime::spawn_blocking(move || inner.disconnect()).await;
    done.unwrap_or(Err("store"))?;
    Ok(phone.0.status().await)
}

/// What an agent's turn came to, for a phone: one line, with nothing in it that would be taken out of a request, and no
/// address or folder. "" for what is no such line.
fn news(line: &str) -> String {
    let line = redact(line.split('\n').next().unwrap_or_default());
    let is_place = |word: &str| word.contains("://") || word.matches(['/', '\\']).count() > 1;
    let words: Vec<&str> = line.split_whitespace().filter(|word| !is_place(word)).collect();
    cut(&words.join(" "), LONGEST_NAME).0.to_string()
}

/// An agent's turn is over, and its user may be somewhere else: after as long as a request waits, the phone hears how it
/// ended. Nothing goes while somebody is at the computer, or where nobody can tell whether there is; nothing is listened for because of it.
/// `asks`: it has ended with a question, which goes there where its user works from the phone, and can be answered there.
#[tauri::command]
pub async fn phone_done(
    app: AppHandle,
    phone: State<'_, Phone>,
    session: String,
    line: String,
    asks: Option<Ends>,
) -> Result<(), String> {
    let done = |s: &Settings| s.phone_approvals && s.phone_done;
    let works = |s: &Settings| s.phone_approvals && s.phone_work && crate::quiet::asked_for(s).is_none();
    let settings = crate::current(&app);
    let line = news(&line);
    let asks = asks.filter(|asks| !asks.says.trim().is_empty());
    if !(done(&settings) && !line.is_empty() || asks.is_some() && works(&settings)) {
        return Ok(());
    }
    let after = Duration::from_secs(settings.phone_after_secs.into());
    tokio::time::sleep(after).await;
    let idle = tauri::async_runtime::spawn_blocking(crate::hands::idle).await.ok().flatten();
    if idle.is_none_or(|idle| idle < after) {
        return Ok(());
    }
    let settings = crate::current(&app);
    if let Some(asks) = asks.filter(|_| works(&settings)) {
        if phone.0.work_asks(&session, &asks.project, &asks.agent, &asks.says).await {
            return Ok(());
        }
    }
    if !done(&settings) || line.is_empty() {
        return Ok(());
    }
    if let Some(to) = phone.0.paired().await {
        let sent = phone.0.line.say(&to.token, to.chat, &line).await;
        phone.0.trouble(sent.as_ref().err().copied());
        if let Ok(sent) = sent {
            phone.0.work_about(sent.message_id, &session);
        }
    }
    Ok(())
}

/// The question a turn has ended with.
#[derive(Deserialize)]
pub struct Ends {
    project: String,
    agent: String,
    says: String,
}

/// What the island's page was asked (`bench.rs`).
#[tauri::command(async)]
pub fn phone_tells(ask: u64, tells: Value) {
    bench::told(ask, tells);
}

/// A message to see that it arrives.
#[tauri::command]
pub async fn phone_test(phone: State<'_, Phone>) -> Result<(), String> {
    let to = phone.0.paired().await.ok_or("token")?;
    let text = pick("This is how Nobi reaches you.", "Nobi sana buradan ulaşacak.");
    let sent = phone.0.line.say(&to.token, to.chat, text).await;
    phone.0.trouble(sent.as_ref().err().copied());
    sent.map(|_| ()).map_err(|t| t.code().to_string())
}

#[cfg(test)]
pub(crate) use pretend::asks_here;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::risk::Finding;
    use std::collections::VecDeque;
    use std::future::Future;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    const TOKEN: &str = "123456789:AAE-test_token_test_token_test";
    const TAHA: i64 = 77;

    /// Telegram, on this computer: what it was asked, and what it will say next.
    #[derive(Default)]
    struct Telegram {
        asked: Mutex<Vec<(String, Value)>>,
        updates: Mutex<VecDeque<Value>>,
        /// Answers `sendMessage` with this status instead.
        refuse: Mutex<Option<u16>>,
        /// So many times nothing can be edited.
        away: Mutex<u32>,
        numbers: Mutex<i64>,
    }

    impl Telegram {
        fn of(&self, method: &str) -> Vec<Value> {
            self.asked.lock().unwrap().iter().filter(|(m, _)| m == method).map(|(_, b)| b.clone()).collect()
        }

        fn tell(&self, what: Value) {
            let mut n = self.numbers.lock().unwrap();
            *n += 1;
            let mut update = what;
            update["update_id"] = json!(*n + 1000);
            self.updates.lock().unwrap().push_back(update);
        }

        fn says(&self, who: i64, text: &str) {
            let from = json!({ "id": who, "is_bot": false, "first_name": "Taha" });
            self.tell(json!({ "message": { "message_id": 1, "from": from, "chat": { "id": who, "type": "private" }, "text": text } }));
        }

        fn presses(&self, who: i64, data: &str) {
            let from = json!({ "id": who, "is_bot": false, "first_name": "x" });
            let message = json!({ "message_id": 5, "date": 0, "chat": { "id": who, "type": "private" } });
            let id = format!("{who} {data}");
            self.tell(json!({ "callback_query": { "id": id, "from": from, "message": message, "chat_instance": "1", "data": data } }));
        }

        fn answer(&self, method: &str, body: &Value) -> (u16, Value) {
            self.asked.lock().unwrap().push((method.to_string(), body.clone()));
            let ok = |result: Value| (200, json!({ "ok": true, "result": result }));
            match method {
                "getMe" => ok(json!({ "id": 9, "is_bot": true, "first_name": "N", "username": "my_nobi_bot" })),
                "getUpdates" => {
                    let from = body["offset"].as_i64().unwrap();
                    let mut waiting = self.updates.lock().unwrap();
                    if from == -1 {
                        return ok(json!(waiting.back().cloned().into_iter().collect::<Vec<_>>()));
                    }
                    waiting.retain(|u| u["update_id"].as_i64().unwrap() >= from);
                    ok(json!(waiting.iter().cloned().collect::<Vec<_>>()))
                }
                "sendMessage" => match *self.refuse.lock().unwrap() {
                    Some(status) => (status, json!({ "ok": false, "error_code": status, "description": "no" })),
                    None => ok(json!({ "message_id": 5 })),
                },
                "editMessageText" if *self.away.lock().unwrap() > 0 => {
                    *self.away.lock().unwrap() -= 1;
                    (502, Value::Null)
                }
                _ => ok(json!(true)),
            }
        }
    }

    async fn telegram() -> (Arc<Telegram>, String) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let telegram = Arc::new(Telegram::default());
        let this = telegram.clone();
        tokio::spawn(async move {
            while let Ok((mut stream, _)) = listener.accept().await {
                let this = this.clone();
                tokio::spawn(async move {
                    let mut request = Vec::new();
                    let mut buffer = [0u8; 8192];
                    let (path, body) = loop {
                        let n = stream.read(&mut buffer).await.unwrap_or(0);
                        request.extend_from_slice(&buffer[..n]);
                        let text = String::from_utf8_lossy(&request).to_string();
                        let Some((head, body)) = text.split_once("\r\n\r\n") else {
                            if n == 0 {
                                return;
                            }
                            continue;
                        };
                        let length = head.lines().find_map(|l| {
                            let (key, value) = l.split_once(':')?;
                            key.eq_ignore_ascii_case("content-length").then(|| value.trim().parse::<usize>().ok())?
                        });
                        if body.len() >= length.unwrap_or(0) || n == 0 {
                            let path = head.split(' ').nth(1).unwrap_or("").to_string();
                            break (path, serde_json::from_str::<Value>(body).unwrap_or(Value::Null));
                        }
                    };
                    let method = path.rsplit('/').next().unwrap_or("").to_string();
                    let right = path == format!("/bot{TOKEN}/{method}");
                    let (status, answer) =
                        if right { this.answer(&method, &body) } else { (401, json!({ "ok": false })) };
                    // Nothing new: Telegram would hold the answer back; a moment is enough here.
                    if method == "getUpdates" && answer["result"].as_array().is_some_and(Vec::is_empty) {
                        tokio::time::sleep(Duration::from_millis(20)).await;
                    }
                    let answer = answer.to_string();
                    let head =
                        format!("HTTP/1.1 {status} X\r\ncontent-length: {}\r\nconnection: close\r\n\r\n", answer.len());
                    let _ = stream.write_all((head + &answer).as_bytes()).await;
                });
            }
        });
        (telegram, base)
    }

    /// The app: what was answered, and a credential store of its own.
    #[derive(Default)]
    struct Shelf {
        answers: Mutex<Vec<(String, bool)>>,
        stored: Mutex<Option<Paired>>,
        on: Mutex<Option<bool>>,
        full: bool,
    }

    struct Table(Arc<Shelf>);

    impl Desk for Table {
        fn answer(&self, request: &str, allow: bool) -> Result<(), &'static str> {
            self.0.answers.lock().unwrap().push((request.to_string(), allow));
            Ok(())
        }
        fn read(&self) -> Option<Paired> {
            self.0.stored.lock().unwrap().clone()
        }
        fn write(&self, paired: Option<&Paired>) -> Result<(), ()> {
            if self.0.full {
                return Err(());
            }
            *self.0.stored.lock().unwrap() = paired.cloned();
            Ok(())
        }
        fn switched(&self, on: bool) {
            *self.0.on.lock().unwrap() = Some(on);
        }
        fn changed(&self) {}
    }

    fn taha() -> Paired {
        Paired { token: TOKEN.into(), bot: "my_nobi_bot".into(), chat: TAHA, user: TAHA, name: "Taha".into() }
    }

    struct Set {
        telegram: Arc<Telegram>,
        shelf: Arc<Shelf>,
        phone: Arc<Inner>,
    }

    async fn set(shelf: Shelf) -> Set {
        let (telegram, base) = telegram().await;
        let shelf = Arc::new(shelf);
        let desk = Box::new(Table(shelf.clone()));
        let work = work::Work::new(Box::new(pretend::Hands::default()));
        let (line, kept) = (Line::new(&base), Mutex::default());
        let phone = Arc::new(Inner { line, desk, kept, work, news: Notify::new() });
        Set { telegram, shelf, phone }
    }

    async fn connected() -> Set {
        set(Shelf { stored: Mutex::new(Some(taha())), ..Shelf::default() }).await
    }

    fn run<T>(test: impl Future<Output = T>) -> T {
        tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build().unwrap().block_on(test)
    }

    /// Waits until something is so, for five seconds at most.
    async fn until(what: &str, so: impl Fn() -> bool) {
        for _ in 0..500 {
            if so() {
                return;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        panic!("never: {what}");
    }

    fn risk(level: Level, findings: Vec<Finding>) -> Assessment {
        let mut a = crate::risk::assess_at(
            "Bash",
            &json!({ "command": "true" }),
            "/w",
            false,
            &crate::risk::Disabled::new(),
            ("/home/dev", None),
        );
        (a.level, a.findings) = (level, findings);
        a
    }

    fn message(tool: &str, input: Value, level: Level, engine_level: Level) -> Message {
        let risk = risk(level, Vec::new());
        let (id, agent, project, kind) = ("r1", "", "shop-web", "permission");
        compose(&Asked { id, agent, project, tool, input: &input, kind, risk: &risk, engine_level, truncated: false })
    }

    fn bash(command: &str) -> Message {
        message("Bash", json!({ "command": command }), Level::Medium, Level::Medium)
    }

    impl Set {
        /// Sends a message on its way at once; what ends it comes back.
        fn carry(&self, message: Message) -> Trip {
            let (tx, over) = oneshot::channel();
            tokio::spawn(self.phone.clone().carry(message, "r1".into(), Duration::ZERO, over));
            Trip(Some(tx))
        }

        /// What the buttons of the last message sent carry.
        fn buttons(&self) -> Vec<String> {
            let sent = self.telegram.of("sendMessage");
            let row = sent.last().map(|m| m["reply_markup"]["inline_keyboard"][0].clone()).unwrap_or(Value::Null);
            row.as_array().into_iter().flatten().map(|b| b["callback_data"].as_str().unwrap().to_string()).collect()
        }

        async fn sent(&self) {
            until("a message is sent", || !self.telegram.of("sendMessage").is_empty()).await;
        }
    }

    #[test]
    fn what_a_turn_came_to_is_one_line_without_places_or_secrets() {
        assert_eq!(
            news("✓ shop-web: Doğrulandı · 128 geçti · 3 dosya"),
            "✓ shop-web: Doğrulandı · 128 geçti · 3 dosya"
        );
        assert_eq!(news("✓ a/b done /home/me/x C:\\Users\\me https://x.example/y\nrm -rf"), "✓ a/b done");
        assert!(!news("✓ ghp_abcdefghijklmnopqrstuvwxyz0123456789").contains("ghp_abc"));
        assert_eq!(news("  \n x"), "");
        assert!(news(&"word ".repeat(200)).encode_utf16().count() <= LONGEST_NAME);
    }

    #[test]
    fn a_long_tool_name_is_shown_whole_or_not_allowed() {
        let tool = "mcp__plugin_company-tools_google-workspace-connector__docs_share_with_anyone";
        let m = message(tool, json!({ "id": "1" }), Level::Medium, Level::Medium);
        assert!(m.allow && m.text.text.contains(tool), "{}", m.text.text);
        let longer = format!("mcp__{}__share_with_anyone", "x".repeat(300));
        let m = message(&longer, json!({ "id": "1" }), Level::Medium, Level::Medium);
        assert!(!m.allow, "{}", m.text.text);
    }

    #[test]
    fn a_press_answers_the_request_once_and_the_message_shrinks() {
        run(async {
            let s = connected().await;
            let trip = s.carry(bash("npm install zod"));
            s.sent().await;
            let sent = &s.telegram.of("sendMessage")[0];
            assert_eq!(sent["chat_id"], TAHA);
            assert!(sent["text"].as_str().unwrap().contains("npm install zod"));
            let buttons = s.buttons();
            assert_eq!(buttons.len(), 2);
            assert!(buttons.iter().all(|b| b.len() <= 64), "{buttons:?}");
            let allow = buttons.iter().find(|b| b.starts_with("a:")).unwrap();
            s.telegram.presses(TAHA, allow);
            until("it is answered", || !s.shelf.answers.lock().unwrap().is_empty()).await;
            assert_eq!(*s.shelf.answers.lock().unwrap(), [("r1".to_string(), true)]);
            trip.over("allow", "phone");
            until("the message shrinks", || !s.telegram.of("editMessageText").is_empty()).await;
            let left = s.telegram.of("editMessageText")[0]["text"].as_str().unwrap().to_string();
            assert!(!left.contains("zod") && left.contains("Bash · shop-web"), "{left}");
            // The same button again: nothing is answered, and it stops listening.
            s.telegram.presses(TAHA, allow);
            until("it stops listening", || !s.phone.kept().listening).await;
            assert_eq!(s.shelf.answers.lock().unwrap().len(), 1);
        });
    }

    #[test]
    fn a_request_does_not_stay_on_the_phone_when_nobi_ends_or_the_line_was_down() {
        run(async {
            let s = connected().await;
            // Answered while there was no connection: a little later.
            *s.telegram.away.lock().unwrap() = 2;
            let trip = s.carry(bash("npm install zod"));
            s.sent().await;
            trip.over("deny", "user");
            until("it is given up on or done", || s.telegram.of("editMessageText").len() == 3).await;
            until("nothing stands there", || s.phone.kept().stands.is_empty()).await;

            // Nobi ends while two of them wait.
            let _waits = [s.carry(bash("npm install react")), s.carry(bash("npm install preact"))];
            until("both stand there", || s.phone.kept().stands.len() == 2).await;
            let all: Vec<Stands> = s.phone.kept().stands.drain().map(|(_, stands)| stands).collect();
            s.phone.clone().shrink_all(all).await;
            let left = s.telegram.of("editMessageText");
            assert_eq!(left.len(), 5);
            for text in left.iter().map(|edit| edit["text"].as_str().unwrap()) {
                assert!(!text.contains("install") && text.ends_with(" · Bash · shop-web"), "{text}");
            }
        });
    }

    #[test]
    fn only_the_connected_person_s_presses_count() {
        run(async {
            let s = connected().await;
            let _trip = s.carry(bash("npm test"));
            s.sent().await;
            let deny = s.buttons().into_iter().find(|b| b.starts_with("d:")).unwrap();
            // Somebody else, a word nobody was given, a button of another kind.
            s.telegram.presses(4242, &deny);
            s.telegram.presses(TAHA, "a:0000");
            s.telegram.presses(TAHA, "x:1");
            s.telegram.tell(json!({ "callback_query": { "odd": true } }));
            s.telegram.tell(json!({ "poll": {} }));
            s.telegram.presses(TAHA, &deny);
            // Presses are read one after the other: once the last is confirmed, all are.
            let told = || -> Vec<Value> {
                s.telegram.of("answerCallbackQuery").iter().map(|a| a["callback_query_id"].clone()).collect()
            };
            let last = json!(format!("{TAHA} {deny}"));
            until("the last press is confirmed", || told().contains(&last)).await;
            assert_eq!(*s.shelf.answers.lock().unwrap(), [("r1".to_string(), false)]);
            assert_eq!(told(), [json!(format!("{TAHA} a:0000")), last], "the stranger is told nothing");
        });
    }

    #[test]
    fn high_risk_has_no_allow_and_a_made_up_one_does_nothing() {
        run(async {
            let s = connected().await;
            let _trip = s.carry(message("Bash", json!({ "command": "rm -rf x" }), Level::High, Level::High));
            s.sent().await;
            let buttons = s.buttons();
            assert_eq!(buttons.len(), 1);
            let word = buttons[0].strip_prefix("d:").unwrap();
            s.telegram.presses(TAHA, &format!("a:{word}"));
            until("the press is answered", || !s.telegram.of("answerCallbackQuery").is_empty()).await;
            assert!(s.shelf.answers.lock().unwrap().is_empty());
        });
        // Whatever a rule made of it.
        assert!(!message("Bash", json!({ "command": "x" }), Level::Low, Level::High).allow);
        assert!(message("Bash", json!({ "command": "x" }), Level::Low, Level::Medium).allow);
    }

    #[test]
    fn what_is_answered_here_in_time_never_leaves() {
        run(async {
            let s = connected().await;
            let (tx, over) = oneshot::channel();
            let way = tokio::spawn(s.phone.clone().carry(bash("npm test"), "r1".into(), Duration::from_secs(5), over));
            Trip(Some(tx)).over("allow", "user");
            way.await.unwrap();
            // Nor does anything before a phone is connected.
            let none = set(Shelf::default()).await;
            none.carry(bash("npm test")).over("none", "timeout");
            tokio::time::sleep(Duration::from_millis(100)).await;
            for t in [&s.telegram, &none.telegram] {
                assert!(t.asked.lock().unwrap().is_empty());
            }
        });
    }

    #[test]
    fn a_phone_is_connected_by_the_code_and_nothing_else() {
        run(async {
            let s = set(Shelf::default()).await;
            // What the bot was told before the code was made does not count.
            s.telegram.says(4242, "/start 000000");
            assert_eq!(s.phone.connect("not a token").await, Err("shape"));
            assert_eq!(s.phone.connect("987654321:AAE-another_token_another_token").await, Err("token"));
            s.phone.connect(&format!(" {TOKEN}\n")).await.unwrap();
            let status = s.phone.status().await;
            let code = status.pairing.unwrap().code;
            assert!(code.len() == 6 && status.bot.is_none());
            // A greeting is no wrong code; a group and a bot are nobody.
            s.telegram.says(TAHA, "/start");
            let group = json!({ "id": -5, "type": "group" });
            let bot = json!({ "id": 8, "is_bot": true });
            let person = json!({ "id": TAHA, "is_bot": false });
            s.telegram.tell(json!({ "message": { "from": person, "chat": group, "text": code } }));
            s.telegram
                .tell(json!({ "message": { "from": bot, "chat": { "id": 8, "type": "private" }, "text": code } }));
            s.telegram.says(4242, "123");
            s.telegram.says(TAHA, &format!("/start {code}"));
            until("it is connected", || s.shelf.stored.lock().unwrap().is_some()).await;
            let stored = s.shelf.stored.lock().unwrap().clone().unwrap();
            assert_eq!((stored.user, stored.chat, stored.bot.as_str()), (TAHA, TAHA, "my_nobi_bot"));
            until("the switch is on", || *s.shelf.on.lock().unwrap() == Some(true)).await;
            assert_eq!(s.phone.status().await.name.as_deref(), Some("Taha"));
            // The code is spent.
            until("it stops listening", || !s.phone.kept().listening).await;

            s.phone.disconnect().unwrap();
            assert!(s.shelf.stored.lock().unwrap().is_none() && s.phone.status().await.bot.is_none());
            assert_eq!(*s.shelf.on.lock().unwrap(), Some(false));
        });
    }

    #[test]
    fn guessing_the_code_ends_the_pairing() {
        run(async {
            let s = set(Shelf::default()).await;
            s.phone.connect(TOKEN).await.unwrap();
            let code = s.phone.status().await.pairing.unwrap().code;
            for n in 0..MOST_WRONG {
                s.telegram.says(4242, &format!("9{n}"));
            }
            s.telegram.says(4242, &code);
            until("pairing ends", || !s.phone.kept().listening).await;
            let status = s.phone.status().await;
            assert!(status.pairing.is_none() && status.bot.is_none());
            assert_eq!(status.trouble, Some("codes"));
            assert!(s.shelf.stored.lock().unwrap().is_none());
        });
    }

    #[test]
    fn a_store_that_takes_nothing_connects_nothing() {
        run(async {
            let s = set(Shelf { full: true, ..Shelf::default() }).await;
            s.phone.connect(TOKEN).await.unwrap();
            let code = s.phone.status().await.pairing.unwrap().code;
            s.telegram.says(TAHA, &code);
            until("it says so", || s.phone.kept().trouble == Some(Trouble::Store)).await;
            assert!(s.phone.status().await.bot.is_none() && s.shelf.on.lock().unwrap().is_none());
        });
    }

    #[test]
    fn a_blocked_bot_is_said_and_the_request_goes_on_here() {
        run(async {
            let s = connected().await;
            *s.telegram.refuse.lock().unwrap() = Some(403);
            let _trip = s.carry(bash("npm test"));
            until("it says so", || s.phone.kept().trouble == Some(Trouble::Blocked)).await;
            until("its buttons are forgotten", || s.phone.kept().open.is_empty()).await;
            // Nobody there at all.
            let nobody = Line::new("http://127.0.0.1:9");
            assert_eq!(nobody.updates(TOKEN, 0, 0).await.err(), Some(Trouble::Offline));
        });
    }

    #[test]
    fn a_message_shows_all_of_a_request_or_has_no_allow() {
        let shown = |m: &Message| m.text.text.clone();
        // Every other thing the request says is there.
        let m = message(
            "Bash",
            json!({ "command": "npm run dev", "description": "x", "run_in_background": true, "timeout": 5, "z": false }),
            Level::Low,
            Level::Low,
        );
        assert!(m.allow && shown(&m).contains("run_in_background: true") && shown(&m).contains("timeout: 5"));
        assert!(!shown(&m).contains("description") && !shown(&m).contains("z: "));
        let m = message(
            "Edit",
            json!({ "file_path": "/w/a.ts", "old_string": "a\nb", "new_string": "c", "replace_all": true }),
            Level::Low,
            Level::Low,
        );
        assert!(shown(&m).contains("/w/a.ts\n\n- a\n- b\n+ c\nreplace_all: true"), "{}", shown(&m));
        let m = message("mcp__github__create_issue", json!({ "title": "Fix it" }), Level::Medium, Level::Medium);
        assert!(m.allow && shown(&m).contains("\"title\": \"Fix it\""));

        // Too long, cut by the relay, or with a secret in it: only at the computer.
        let long = bash(&format!("echo {}", "ğ😀".repeat(2000)));
        assert!(!long.allow && long.deny && units(&shown(&long)) < 4096);
        let key = format!("ghp_{}", "a1B2c3D4e5F6".repeat(3));
        let secret = bash(&format!("curl -H 'Authorization: Bearer {key}' https://api.github.com"));
        assert!(!secret.allow && !shown(&secret).contains(&key));
        let input = json!({ "command": "ls" });
        let low = risk(Level::Low, Vec::new());
        let (id, agent, project, tool, kind) = ("r", "", "p", "Bash", "permission");
        let asked = |truncated, kind| Asked {
            id,
            agent,
            project,
            tool,
            input: &input,
            kind,
            risk: &low,
            engine_level: Level::Low,
            truncated,
        };
        assert!(compose(&asked(false, kind)).allow && !compose(&asked(true, kind)).allow);
        // A question's text stays here; nothing of it is answered there.
        let question = compose(&asked(false, "question"));
        assert!(!question.allow && !question.deny && !shown(&question).contains("ls"));
    }

    /// Telegram finds the bold line and the block by position in UTF-16 units:
    /// a letter outside the first plane counts twice.
    #[test]
    fn the_marks_stand_where_telegram_looks_for_them() {
        let findings = vec![Finding {
            category: "x",
            level: Level::Medium,
            label: "Installs a package",
            detail: "zod 4 😀".into(),
            excerpt: String::new(),
        }];
        let (input, risk) = (json!({ "command": "echo '🦉 ığüşöç' && ls" }), risk(Level::Medium, findings));
        let (id, agent, project, tool, kind) = ("r", "Codex", "dükkân 🛒", "Bash", "permission");
        let engine_level = Level::Medium;
        let m = compose(&Asked {
            id,
            agent,
            project,
            tool,
            input: &input,
            kind,
            risk: &risk,
            engine_level,
            truncated: false,
        });
        let all: Vec<u16> = m.text.text.encode_utf16().collect();
        let part = |i: usize| {
            let (at, len) = (m.text.marks[i]["offset"].as_u64().unwrap(), m.text.marks[i]["length"].as_u64().unwrap());
            String::from_utf16(&all[at as usize..(at + len) as usize]).unwrap()
        };
        assert!(part(0).ends_with("dükkân 🛒"), "{}", part(0));
        assert_eq!((part(1).as_str(), m.text.marks[1]["type"].as_str()), ("echo '🦉 ığüşöç' && ls", Some("pre")));
        assert!(m.text.text.contains("• Installs a package: zod 4 😀"));
    }

    #[test]
    fn words_and_codes_are_never_the_same_twice() {
        let words: std::collections::HashSet<String> = (0..200).filter_map(|_| fresh_word()).collect();
        assert_eq!(words.len(), 200);
        assert!((0..200).filter_map(|_| fresh_code()).all(|c| c.len() == 6 && c.bytes().all(|b| b.is_ascii_digit())));
        assert!(looks_like_token(TOKEN) && !looks_like_token("abc:def") && !looks_like_token("123456789:short"));
    }
}
