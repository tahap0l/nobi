// The relay server for nobi-hook.
//
// The transport is per OS — a named pipe on Windows (`pipe/named_pipe.rs`), a
// Unix socket on macOS and Linux (`pipe/unix_socket.rs`); everything below it is
// shared. One connection per hook event. Every hook event is forwarded to the
// island as a `hook` event. `PermissionRequest` is the only one
// that keeps its connection open: it goes through the rules (`rules::evaluate`),
// is answered on the spot when a rule, a trusted project or a session grant
// decides, and otherwise waits for a person on the island — and for the relay to
// hang up, which it does when the agent stops waiting (`wait_or_gone`). Every
// outcome lands in the history (`audit`) — including the requests nobody here
// could answer: one too large to read, a question or plan handed straight back,
// one the agent stopped waiting for, and an answer the relay was no longer there
// to receive.
//
// A `PreToolUse` of Claude Code waits as well, for one word: whether the call it
// is about to run is one to ask about (`check`, `brake.rs`). That word is worked
// out here, without a person, and the relay goes on without it soon enough.
//
// Claude Code is never blocked by us. Three things guarantee it:
//   * nobi-hook exits cleanly if we are closed, and gives up on connecting
//     within 300 ms when we are there but take nothing: a busy pipe on
//     Windows, a listen queue that stays full on Linux (macOS refuses a full
//     queue at once). An event nobody waits on has 2 s in all;
//   * we only wait for a person once the island has *confirmed* the card is on
//     screen (or queued), so a paused island or a webview that is not listening
//     costs a few hundred milliseconds, not two minutes;
//   * whatever happens we drop the connection after the decision timeout, and
//     the terminal takes over.
// What none of this covers is this process frozen (suspended, stopped in a
// debugger): the kernel still queues the relay's connection and frame, nothing
// here reads them, and a permission request waits the relay's full 110 s.
//
// What we write back is a small JSON line (`{"behavior":"deny","message":…,
// "interrupt":…,"stop":…}`). Turning that into the documented hookSpecificOutput
// is nobi-hook's job, so the wire format Claude Code expects lives in exactly
// one place.

use std::collections::HashMap;
use std::future::Future;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::task::Poll;
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
use tokio::sync::{mpsc, Semaphore};

use crate::audit::{self, Entry, Log};
use crate::brake::{self, Word};
use crate::i18n::{both, fill, pick, say, told, Both};
use crate::inputguard;
use crate::island::WINDOW_LABEL;
use crate::log;
use crate::risk::{Kind, Level};
use crate::rules::{self, Outcome, SessionGrants};
use crate::{undo, Shared};

/// Slightly under nobi-hook's own 110 s wait, so we always answer first.
pub(crate) const DECISION_TIMEOUT: Duration = Duration::from_secs(108);
/// How long the island gets to say "the card is up" (or "it is queued").
const ACK_TIMEOUT: Duration = Duration::from_millis(800);
const MAX_PAYLOAD: usize = 1 << 20;
const FRAME_TIMEOUT: Duration = Duration::from_secs(2);
/// How long writing an answer may take. The relay is already reading by then;
/// one that is gone fails the write at once.
const WRITE_TIMEOUT: Duration = Duration::from_secs(5);
/// How long a card has to have been in front before it can be approved. The
/// second half of a double click, or the release that ends a hold, otherwise
/// lands on whatever card came up next — unread.
const MIN_VIEW: Duration = Duration::from_millis(350);
/// How long after a card comes up — or its Allow, Send, Approve or batch
/// button moves (`shown`) — the island takes no press (views.ts `ARM_MS`, the
/// same 400 ms: keep them together). A press that began in that time made no
/// click there, so it backs no approval: the second half of a double click
/// must not stand behind a click a program fakes a moment later. Not a
/// millisecond less: a press the island ignored would count here.
pub(crate) const ARMED_AFTER: Duration = Duration::from_millis(400);
/// How soon after a real press of the allow shortcut its approval must arrive.
const HOTKEY_WINDOW: Duration = Duration::from_millis(1500);
static CONNECTIONS: Semaphore = Semaphore::const_new(64);
/// The event name the health check sends through the real relay.
pub const PING_EVENT: &str = "NobiPing";

/// A decision on its way back to the relay.
pub struct Answer {
    /// The JSON line nobi-hook turns into Claude Code's output.
    pub reply: String,
    pub decision: &'static str,
    pub by: &'static str,
    pub message: String,
}

/// What the island can say about a permission request.
pub enum Reply {
    /// The card is on screen or queued, and a person can act on it.
    Ack,
    Decision(Answer),
    /// Nobody will act on it here — the terminal takes it. Carries the reason.
    Decline(&'static str),
}

struct Waiting {
    tx: mpsc::Sender<Reply>,
    level: Level,
    /// The level before any user rule re-scored it (see `rules::Evaluation`).
    engine_level: Level,
    /// The rules would honour a session grant for this request.
    grantable: bool,
    /// What went by before the card could come up (`packages::look`): it comes
    /// off the time a person has.
    spent: Duration,
    queued_at: Instant,
    /// When the island said the card is on screen or queued.
    acked_at: Option<Instant>,
    /// When the card last became the island's front, interactive card.
    shown_at: Option<Instant>,
    session: String,
    tool: String,
    target: String,
    /// Where a session grant for it holds (`rules::Evaluation::grant_place`):
    /// the file a path resolves to, or the folder a command runs in.
    resolved: String,
    /// "permission", or "question" / "plan" for Claude's own interactive tools.
    kind: &'static str,
    /// A file write or edit. Its target is only the path: what goes into the
    /// file is on its own card, never in the batch row, so no batch allows it.
    writes: bool,
    /// What the island was sent, for an island that reloads while it waits. Its
    /// `tool_input` is echoed back with the answer to a question or a plan.
    payload: Value,
}

impl Waiting {
    /// Since when a person can have been looking at this card.
    fn on_screen_since(&self) -> Instant {
        self.shown_at.or(self.acked_at).unwrap_or(self.queued_at)
    }

    /// Batch approval material: a permission request that is low as scored now
    /// and was low before any rule calmed it down, and that the batch row shows
    /// whole — not a file write, whose content only its own card shows.
    fn batchable(&self) -> bool {
        self.kind == "permission" && !self.writes && self.level == Level::Low && self.engine_level == Level::Low
    }
}

/// Claude's tools that wait for the user rather than for permission. They are
/// answered with the input sent back (plus the answers), never by a rule.
/// A question or a plan: nothing to score and nothing a rule, a trusted
/// project or a grant may answer — only the user can (CLAUDE.md). A rule whose
/// pattern happens to match the question's or the plan's text decided nothing,
/// so the history doesn't name it either.
fn user_only(eval: &mut rules::Evaluation) {
    eval.outcome = Outcome::Ask;
    eval.assessment.level = Level::Low;
    eval.engine_level = Level::Low;
    eval.assessment.findings.clear();
    eval.grantable = false;
    eval.note = None;
    eval.rule = None;
    eval.by = None;
    eval.message = None;
}

fn interactive_kind(tool: &str) -> Option<&'static str> {
    match tool {
        "AskUserQuestion" => Some("question"),
        "ExitPlanMode" => Some("plan"),
        _ => None,
    }
}

/// Permission requests the island has been told about.
#[derive(Default)]
pub struct Pending(Mutex<HashMap<String, Waiting>>);

impl Pending {
    /// Notes the island's acknowledgement of a card (the first one counts) and
    /// hands back the request's channel — None when nothing waits for it any
    /// more.
    fn ack(&self, request_id: &str, now: Instant) -> Option<mpsc::Sender<Reply>> {
        let mut map = self.0.lock().unwrap();
        let waiting = map.get_mut(request_id)?;
        waiting.acked_at.get_or_insert(now);
        Some(waiting.tx.clone())
    }

    /// Whether a request is waiting for its answer right now. An update waits for it.
    pub fn is_waiting(&self) -> bool {
        !self.0.lock().unwrap().is_empty()
    }
}

#[derive(Default)]
pub struct Health {
    pub ping: Mutex<Option<String>>,
    pub codex_activity: Mutex<Option<AgentActivity>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentActivity {
    pub event: String,
    pub at: u64,
}

static COUNTER: AtomicU64 = AtomicU64::new(1);

fn next_id() -> String {
    format!("{}-{}", std::process::id(), COUNTER.fetch_add(1, Ordering::Relaxed))
}

#[cfg(windows)]
mod named_pipe;
#[cfg(unix)]
mod unix_socket;

#[cfg(windows)]
use named_pipe as transport;
#[cfg(unix)]
use unix_socket as transport;

/// One connection from nobi-hook, whatever carries it.
trait Conn: AsyncRead + AsyncWrite + Unpin + Send + 'static {
    /// Ends the conversation once the relay has had whatever we wrote; it then
    /// sees end-of-file.
    fn close(&mut self) -> impl Future<Output = ()> + Send;
}

/// Starts listening for nobi-hook.
pub fn start(app: AppHandle) {
    transport::start(app);
}

fn str_of<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key).and_then(Value::as_str).unwrap_or("")
}

pub(crate) fn folder_name(cwd: &str) -> String {
    cwd.trim_end_matches(['\\', '/']).rsplit(['\\', '/']).next().unwrap_or("").to_string()
}

/// What the island is told when a rule decided without it.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct AutoDecision<'a> {
    session_id: &'a str,
    cwd: &'a str,
    tool: &'a str,
    target: &'a str,
    level: Level,
    outcome: Outcome,
    by: Option<&'static str>,
    rule: Option<&'a str>,
    note: Option<&'a str>,
}

/// One line from the relay.
#[derive(Debug, PartialEq)]
enum Frame {
    Line(Vec<u8>),
    /// Longer than MAX_PAYLOAD: refused, with as much of it as had arrived.
    TooLong(Vec<u8>),
}

/// The next line, or None when the relay hung up (or failed) before ending one.
async fn read_frame(pipe: &mut (impl AsyncRead + Unpin)) -> Option<Frame> {
    let mut frame = Vec::new();
    let mut chunk = [0u8; 4096];
    loop {
        let n = pipe.read(&mut chunk).await.ok()?;
        if n == 0 {
            return None;
        }
        let newline = chunk[..n].iter().position(|&b| b == b'\n');
        let end = newline.unwrap_or(n);
        if frame.len() + end > MAX_PAYLOAD {
            return Some(Frame::TooLong(frame));
        }
        frame.extend_from_slice(&chunk[..end]);
        if newline.is_some() {
            return Some(Frame::Line(frame));
        }
    }
}

/// The top-level string fields of a JSON object that may be cut off anywhere:
/// enough to say what an oversized request was. Nested objects and arrays are
/// skipped, so a `tool_name` inside the tool's own input cannot pose as the
/// request's.
fn top_level_strings(data: &[u8], wanted: &[&str]) -> HashMap<String, String> {
    let mut found = HashMap::new();
    let (mut depth, mut i) = (0usize, 0usize);
    let mut key: Option<String> = None;
    let mut value_next = false;
    while i < data.len() {
        match data[i] {
            b'"' => {
                let start = i;
                i += 1;
                while i < data.len() && data[i] != b'"' {
                    i += if data[i] == b'\\' { 2 } else { 1 };
                }
                // Cut inside a string: nothing more to read.
                let Some(token) = data.get(start..=i) else { break };
                if depth == 1 {
                    let text = serde_json::from_slice::<String>(token).ok();
                    if value_next {
                        if let (Some(k), Some(v)) = (key.take(), text) {
                            if wanted.contains(&k.as_str()) {
                                found.insert(k, v);
                            }
                        }
                        value_next = false;
                    } else {
                        key = text;
                    }
                }
            }
            b':' if depth == 1 => value_next = true,
            b',' if depth == 1 => {
                key = None;
                value_next = false;
            }
            b'{' | b'[' => {
                depth += 1;
                if depth > 1 {
                    value_next = false;
                }
            }
            b'}' | b']' => depth = depth.saturating_sub(1),
            _ => {}
        }
        i += 1;
    }
    found
}

fn accept<C: Conn>(app: AppHandle, pipe: C) {
    let Ok(permit) = CONNECTIONS.try_acquire() else { return };
    tauri::async_runtime::spawn(async move {
        let _permit = permit;
        handle(app, pipe).await;
    });
}

async fn handle<C: Conn>(app: AppHandle, mut pipe: C) {
    let line = match tokio::time::timeout(FRAME_TIMEOUT, read_frame(&mut pipe)).await {
        Ok(Some(Frame::Line(line))) => line,
        Ok(Some(Frame::TooLong(start))) => {
            pipe.close().await;
            too_long(&app, &start);
            return;
        }
        _ => return,
    };
    let Ok(mut payload) = serde_json::from_slice::<Value>(&line) else { return };
    if !payload.is_object() {
        return;
    }
    // A request the relay could not read: history only — before any card,
    // rule or grant could see it. Nothing waits for an answer.
    if payload.get(UNREADABLE).and_then(Value::as_bool) == Some(true) {
        pipe.close().await;
        unreadable(&app, &payload);
        return;
    }

    let mut event = str_of(&payload, "hook_event_name").to_string();
    if event == PING_EVENT {
        let nonce = str_of(&payload, "nonce").to_string();
        *app.state::<Health>().ping.lock().unwrap() = Some(nonce);
        pipe.close().await;
        return;
    }
    if !event.is_empty() && str_of(&payload, "agent_name") == "Codex" {
        *app.state::<Health>().codex_activity.lock().unwrap() =
            Some(AgentActivity { event: event.clone(), at: audit::now_ms() });
    }

    // The page has no use for where in its terminal a session runs.
    let place = payload.as_object_mut().and_then(|fields| fields.remove("nobi_place"));
    crate::jump::note(str_of(&payload, "session_id"), place.as_ref());

    let settings = app.state::<Shared>().settings.lock().unwrap().clone();
    payload["nobi_quiet"] = json!(crate::quiet::reason(&settings));

    if matches!(event.as_str(), "Stop" | "StopFailure" | "SessionEnd") {
        for call in brake::left_alone(str_of(&payload, "session_id")) {
            nobody_to_ask(&app, &settings, call, str_of(&payload, "cwd"));
        }
    }
    // What the turn left open of its deletes is settled with it.
    if matches!(event.as_str(), "Stop" | "StopFailure" | "SessionEnd" | "UserPromptSubmit") {
        settle_deletes(&app, &mut payload, true).await;
    }
    if event == "SessionEnd" {
        app.state::<SessionGrants>().forget_session(str_of(&payload, "session_id"));
        brake::forget_session(str_of(&payload, "session_id"));
        crate::jump::forget(str_of(&payload, "session_id"));
    }
    if event == "PreToolUse" && payload.get(CHECK).and_then(Value::as_bool) == Some(true) {
        if !check(&app, &settings, &mut pipe, &mut payload).await {
            pipe.close().await;
            return;
        }
        // The island asks, on this connection.
        event = str_of(&payload, "hook_event_name").to_string();
    }
    if event != "PermissionRequest" {
        if matches!(event.as_str(), "PostToolUse" | "PostToolUseFailure") {
            crate::mcp::ran(str_of(&payload, "session_id"), str_of(&payload, "tool_name"));
            ran_unasked(&app, &settings, &mut payload);
            settle_deletes(&app, &mut payload, false).await;
        }
        let starts = (event == "SessionStart" && !off(&settings, crate::mcp::CHANGED)).then(|| {
            let of = |key: &str| str_of(&payload, key).to_string();
            (of("session_id"), of("cwd"), of("agent_name"))
        });
        let _ = app.emit_to(WINDOW_LABEL, "hook", payload);
        pipe.close().await;
        if let Some((session, cwd, agent)) = starts {
            tell_mcp_changes(&app, session, cwd, agent).await;
        }
        return;
    }

    // An agent Nobi only shows (`nobi-hook --agent <name>`): no card, no answer.
    let shown_only = str_of(&payload, "nobi_agent").to_string();
    if !shown_only.is_empty() {
        pipe.close().await;
        left_to_agent(&app, &settings, payload, &shown_only);
        return;
    }

    let tool = str_of(&payload, "tool_name").to_string();
    let cwd = str_of(&payload, "cwd").to_string();
    let session = str_of(&payload, "session_id").to_string();
    let input = payload.get("tool_input").cloned().unwrap_or(Value::Null);
    let truncated = payload.get("nobi_truncated").and_then(Value::as_bool).unwrap_or(false);

    let interactive = interactive_kind(&tool);
    // Whether it is asked at all because of the brake.
    let stopped = brake::asked(&session, &tool, &input);
    // What the registries say about the packages it installs, before anything
    // could let it through: a cut command may hide one, so it goes unasked.
    let arrived = Instant::now();
    let mut learned = if settings.package_check && interactive.is_none() && !truncated {
        crate::packages::look(&tool, &input, &cwd).await
    } else {
        Vec::new()
    };
    let deletes = settings.undo_days > 0 && interactive.is_none() && crate::risk::may_delete(&tool, &input);
    let way_back = if deletes { keep_deletes(&payload, &input).await } else { None };
    let spent = arrived.elapsed();
    // Whether the MCP server behind it is still the one allowed before.
    let mut server = if off(&settings, crate::mcp::CHANGED) {
        crate::mcp::Look::default()
    } else {
        crate::mcp::look(&tool, &cwd, str_of(&payload, "agent_name")).await
    };
    learned.append(&mut server.findings);
    let mut eval = rules::evaluate_with(
        &rules::Request { tool: &tool, input: &input, cwd: &cwd, session: &session, truncated },
        &learned,
        &settings,
        &app.state::<SessionGrants>(),
    );
    if interactive.is_some() {
        user_only(&mut eval);
    }
    if let Some(why) = stopped.and_then(brake::note) {
        eval.note = Some(eval.note.map_or_else(|| why.to_string(), |note| format!("{why} {note}")));
    }
    let kind = interactive.unwrap_or("permission");
    let id = next_id();
    let started = audit::now_ms();
    let mut entry = entry_of(&id, started, &session, &cwd, &tool, &eval);
    entry.stopped_in = stopped.map(|mode| mode.word().to_string()).unwrap_or_default();
    let a = &eval.assessment;
    log::line(format!("PermissionRequest id={id} tool={tool} risk={:?} outcome={:?}", a.level, eval.outcome));

    // Where the request goes when nobody here decides it: the terminal, or the
    // host's own prompt — Cursor's, the Claude app's.
    let (agent, entrypoint) = (str_of(&payload, "agent_name").to_string(), str_of(&payload, "entrypoint").to_string());
    let host = host_of(&agent, &entrypoint);

    // A question or a plan the island cannot answer whole goes straight back:
    // turned off in Settings, or cut by the relay (the answer echoes the input,
    // and a cut plan must never be handed back as if it were the real one).
    if interactive.is_some() && (!settings.island_questions || truncated) {
        pipe.close().await;
        entry.decision = "none".into();
        entry.by = host.into();
        let who = told(who_asks(&agent, host));
        entry.message = if truncated {
            say!(
                "Cut by the relay: a cut question or plan is never answered here, so {who}.",
                "Aktarıcı kesti: kesilmiş soru ya da plan burada cevaplanmaz, {who}.",
                who = who
            )
        } else {
            say!("Questions and plans on the island are off, so {who}.", "Adada soru ve plan kapalı, {who}.", who = who)
        };
        record(&app, &settings, entry);
        return;
    }

    // A rule, a trusted project or a session grant decided: answer now.
    if eval.outcome != Outcome::Ask {
        let allowed = eval.outcome == Outcome::Allow;
        if decided(&app, &settings, &mut pipe, &eval, entry, &agent).await && allowed {
            crate::mcp::remember(server);
        }
        pipe.close().await;
        if deletes && !allowed {
            settle_deletes(&app, &mut payload, false).await;
        }
        return;
    }

    payload["request_id"] = json!(id);
    payload["nobi_kind"] = json!(kind);
    let mut risk = serde_json::to_value(a).unwrap_or(Value::Null);
    if let Some(risk) = risk.as_object_mut() {
        risk.insert("engineLevel".into(), json!(eval.engine_level));
    }
    payload["risk"] = risk;
    payload["rule_note"] = json!(eval.note);
    payload["policy"] = json!(eval.policy);
    payload["grantable"] = json!(eval.grantable);
    if let Some(way) = way_back {
        payload["nobi_undo"] = way.told();
    }
    if spent >= Duration::from_millis(1) {
        payload["nobi_spent_ms"] = json!(u64::try_from(spent.as_millis()).unwrap_or(u64::MAX));
    }

    let (tx, mut rx) = mpsc::channel::<Reply>(4);
    {
        let pending = app.state::<Pending>();
        let mut map = pending.0.lock().unwrap();
        if map.is_empty() {
            inputguard::arm(true);
        }
        map.insert(
            id.clone(),
            Waiting {
                tx,
                level: a.level,
                engine_level: eval.engine_level,
                grantable: eval.grantable,
                spent,
                queued_at: Instant::now(),
                acked_at: None,
                shown_at: None,
                session: session.clone(),
                tool: tool.clone(),
                target: a.target.clone(),
                resolved: eval.grant_place.clone(),
                kind,
                writes: a.kind == Kind::Write,
                payload: payload.clone(),
            },
        );
    }
    let _ = app.emit_to(WINDOW_LABEL, "hook", &payload);
    // The connected phone hears of it too, when nobody answers it here first.
    let phone = crate::phone::offer(
        &app,
        &settings,
        &crate::phone::Asked {
            id: &id,
            agent: &agent,
            project: &entry.project,
            tool: &tool,
            input: &input,
            kind,
            risk: a,
            engine_level: eval.engine_level,
            truncated,
        },
    );

    let outcome = wait_or_gone(&id, &mut pipe, &mut rx, DECISION_TIMEOUT.saturating_sub(spent)).await;
    forget(&app, &id);
    // A decision that came in as the relay went was still given: it goes the
    // way of any other, delivered if the relay can take it, else recorded as
    // never delivered.
    let outcome = match outcome {
        Err(GONE) => match rx.try_recv() {
            Ok(Reply::Decision(answer)) => Ok(answer),
            _ => Err(GONE),
        },
        other => other,
    };

    entry.ms = audit::now_ms().saturating_sub(started);
    match outcome {
        // A reply here is the whole point; nobi-hook turns it into output.
        Ok(answer) => {
            // The card may have been up for a while: what is deleted now is kept
            // as it is now. Only while the relay is sure to wait for it.
            let allowed = answer.decision == "allow";
            if deletes && allowed && Duration::from_millis(entry.ms) + spent + KEEP < DECISION_TIMEOUT {
                keep_deletes(&payload, &input).await;
            }
            let delivered = deliver(&mut pipe, &answer.reply).await;
            if deletes && !allowed {
                settle_deletes(&app, &mut payload, false).await;
            }
            entry.message = answer.message;
            if delivered {
                entry.decision = answer.decision.into();
                entry.by = answer.by.into();
                if answer.decision == "allow" {
                    crate::mcp::remember(server);
                }
            } else {
                log::line(format!("id={id} {} could not be delivered: the relay was gone", answer.decision));
                undelivered(&mut entry, answer.decision, &agent);
                // The island already wrote the decision on its timeline.
                let _ = app.emit_to(WINDOW_LABEL, UNDELIVERED_EVENT, request_notice(&id));
            }
        }
        // No decision: say nothing at all. nobi-hook then writes nothing to
        // stdout and Claude Code asks in the terminal, as if Nobi were closed
        // (Cursor is told to ask itself; the Claude app shows its own dialog).
        Err(reason) => {
            entry.decision = "none".into();
            entry.by = taken_by(reason, host).into();
            crate::mcp::left(&session, &tool, server);
            if reason == GONE {
                // The agent stopped waiting: nobody should be left looking at
                // the card, let alone answering it.
                let _ = app.emit_to(WINDOW_LABEL, GONE_EVENT, request_notice(&id));
            }
        }
    }
    pipe.close().await;
    phone.over(&entry.decision, &entry.by);
    record(&app, &settings, entry);
}

/// What the history starts from for a request, or a call, `eval` judged.
fn entry_of(id: &str, ts: u64, session: &str, cwd: &str, tool: &str, eval: &rules::Evaluation) -> Entry {
    let a = &eval.assessment;
    Entry {
        ts,
        id: id.into(),
        session: session.into(),
        project: folder_name(cwd),
        cwd: cwd.into(),
        tool: tool.into(),
        kind: word_of(&a.kind),
        target: a.target.clone(),
        level: word_of(&a.level),
        engine_level: audit::engine_level(eval.engine_level, a.level),
        labels: a.findings.iter().map(|f| f.label.to_string()).collect(),
        categories: a.findings.iter().map(|f| f.category.to_string()).collect(),
        rule: eval.rule.clone().unwrap_or_default(),
        ..Entry::default()
    }
}

/// A kind or a level as it is written: "command", "high".
fn word_of(value: &impl Serialize) -> String {
    serde_json::to_value(value).ok().and_then(|v| v.as_str().map(String::from)).unwrap_or_default()
}

/// Answers with what a rule, a trusted project or a session grant decided, and
/// tells the history and the island. False when the relay was no longer there.
async fn decided<C: Conn>(
    app: &AppHandle,
    settings: &crate::settings::Settings,
    pipe: &mut C,
    eval: &rules::Evaluation,
    mut entry: Entry,
    agent: &str,
) -> bool {
    let (reply, decision, message) = rule_answer(eval.outcome, eval.message.as_deref());
    let delivered = deliver(pipe, &reply).await;
    entry.message = message;
    if !delivered {
        log::line(format!("id={} {decision} by rule could not be delivered: the relay was gone", entry.id));
        undelivered(&mut entry, decision, agent);
        record(app, settings, entry);
        return false;
    }
    entry.decision = decision.into();
    entry.by = eval.by.unwrap_or("rule").into();
    let news = AutoDecision {
        session_id: &entry.session,
        cwd: &entry.cwd,
        tool: &entry.tool,
        target: &eval.assessment.target,
        level: eval.assessment.level,
        outcome: eval.outcome,
        by: eval.by,
        rule: eval.rule.as_deref(),
        note: eval.note.as_deref(),
    };
    let _ = app.emit_to(WINDOW_LABEL, "auto-decision", news);
    record(app, settings, entry);
    true
}

// ── The brake ─────────────────────────────────────────────────────────────────

/// Set by the relay on a `PreToolUse` it waits for a word on (`CHECK_FLAG` in
/// hook/src/main.rs).
const CHECK: &str = "nobi_check";
/// How much more time the relay is asked for when something has to be looked up:
/// longer than `packages` and `mcp` take at most, together.
const LOOK_UP: Duration = Duration::from_secs(6);
/// Longest text of a call the island is sent: it names the step, no more.
const STEP_TEXT: usize = 2_000;

/// The brake's word on a call Claude Code is about to run (`brake.rs`), said to
/// the relay that waits for it. True when the island is to ask on this very
/// connection — in the Claude desktop app, which never runs `PermissionRequest`
/// hooks — and `payload` is that request then.
async fn check<C: Conn>(
    app: &AppHandle,
    settings: &crate::settings::Settings,
    pipe: &mut C,
    payload: &mut Value,
) -> bool {
    let of = |key: &str| str_of(payload, key).to_string();
    let (tool, cwd, session, call) = (of("tool_name"), of("cwd"), of("session_id"), of("tool_use_id"));
    let mode = brake::Mode::of(str_of(payload, "permission_mode"));
    let input = payload.get("tool_input").cloned().unwrap_or(Value::Null);
    let to_island = |payload: &mut Value, level: Option<Level>| {
        clip(payload, STEP_TEXT);
        if let Some(level) = level {
            payload["nobi_level"] = json!(level);
        }
        let _ = app.emit_to(WINDOW_LABEL, "hook", payload.clone());
    };
    let deletes = settings.undo_days > 0 && crate::risk::may_delete(&tool, &input);
    if brake::paused() {
        if deletes {
            keep_deletes_first(pipe, payload, &input).await;
        }
        deliver(pipe, &json!({})).await;
        to_island(payload, None);
        return false;
    }
    // What a file is given may be cut for its length, and says little about the
    // risk of writing it. A command that was cut may hide anything.
    let writes = matches!(tool.as_str(), "Write" | "Edit" | "MultiEdit" | "NotebookEdit");
    let truncated = !writes && payload.get("nobi_truncated").and_then(Value::as_bool).unwrap_or(false);

    let packages = settings.package_check
        && !truncated
        && crate::risk::packages_of(&tool, &input).is_some_and(|w| !w.packages.is_empty());
    let server = tool.starts_with("mcp__") && !off(settings, crate::mcp::CHANGED);
    let mut learned = Vec::new();
    if packages || server {
        let ms = u64::try_from(LOOK_UP.as_millis()).unwrap_or_default();
        deliver(pipe, &json!({ "behavior": "wait", "ms": ms })).await;
        if packages {
            learned = crate::packages::look(&tool, &input, &cwd).await;
        } else {
            learned = crate::mcp::look(&tool, &cwd, str_of(payload, "agent_name")).await.findings;
        }
    }
    let req = rules::Request { tool: &tool, input: &input, cwd: &cwd, session: &session, truncated };
    let eval = rules::evaluate_with(&req, &learned, settings, &app.state::<SessionGrants>());
    let serious = brake::serious(&req, &eval, settings);
    let word = brake::word(&req, &eval, serious, settings, mode);
    let level = eval.assessment.level;
    let (stops, asks_here) = (matches!(word, Word::Ask(_)), str_of(payload, "entrypoint") == DESKTOP);
    if deletes && word != Word::Deny {
        keep_deletes_first(pipe, payload, &input).await;
    }
    let delivered = match &word {
        Word::Go => deliver(pipe, &json!({})).await,
        Word::Ask(why) => {
            let behavior = if asks_here { "hold" } else { "ask" };
            deliver(pipe, &json!({ "behavior": behavior, "message": why })).await
        }
        // Said below, with the history.
        Word::Deny => true,
    };
    if stops {
        log::line(format!("PreToolUse tool={tool} risk={level:?} mode={}: asked about", mode.word()));
        if !delivered {
            log::line("…but the relay was gone: the call went on unasked");
        }
    }
    brake::starts(&call, &req, &eval, mode, (serious, stops && delivered));
    to_island(payload, serious.then_some(level));
    if word == Word::Deny {
        let entry = entry_of(&next_id(), audit::now_ms(), &session, &cwd, &tool, &eval);
        decided(app, settings, pipe, &eval, entry, "").await;
        // Nothing will come of it.
        let _ = brake::over(&session, &call);
        return false;
    }
    if stops && delivered && asks_here {
        payload["hook_event_name"] = json!("PermissionRequest");
        payload["nobi_via"] = json!("PreToolUse");
        payload["tool_input"] = input;
        return true;
    }
    false
}

/// `CLAUDE_CODE_ENTRYPOINT` in the Code tab of the Claude desktop app.
const DESKTOP: &str = "claude-desktop";

// ── Taking back a delete ──────────────────────────────────────────────────────

/// Longest a command waits for what it deletes to be kept. `undo` gives up on its
/// own before that; this is for a disk that hangs.
const KEEP: Duration = Duration::from_millis(2_500);

/// Keeps what the command in `payload` is about to delete (`undo`). None when it
/// deletes nothing that can be named.
async fn keep_deletes(payload: &Value, input: &Value) -> Option<undo::Way> {
    let of = |key: &str| str_of(payload, key).to_string();
    let about = undo::About {
        call: of("tool_use_id"),
        session: of("session_id"),
        cwd: of("cwd"),
        command: str_of(input, "command").to_string(),
        background: input.get("run_in_background").and_then(Value::as_bool).unwrap_or(false),
        ..undo::About::default()
    };
    let (tool, input) = (of("tool_name"), input.clone());
    let kept = tauri::async_runtime::spawn_blocking(move || {
        let (paths, spoils) = crate::risk::deletes_of(&tool, &input, &about.cwd)?;
        undo::keep(&undo::About { paths, spoils, ..about })
    });
    match tokio::time::timeout(KEEP, kept).await {
        Ok(Ok(way)) => way,
        _ => Some(undo::Way::None),
    }
}

/// `keep_deletes` while the relay waits for a word: it is asked for the time.
async fn keep_deletes_first<C: Conn>(pipe: &mut C, payload: &Value, input: &Value) {
    let ms = u64::try_from(KEEP.as_millis()).unwrap_or_default() + 500;
    deliver(pipe, &json!({ "behavior": "wait", "ms": ms })).await;
    keep_deletes(payload, input).await;
}

/// What the call in `payload` deleted, or, with `all`, whatever its session still
/// has open: told to the island on the payload, and to the settings window.
async fn settle_deletes(app: &AppHandle, payload: &mut Value, all: bool) {
    let session = str_of(payload, "session_id").to_string();
    if !undo::is_open(&session) {
        return;
    }
    let call = str_of(payload, "tool_use_id").to_string();
    let command = payload.get("tool_input").map(|i| str_of(i, "command")).unwrap_or_default().to_string();
    let settled = tauri::async_runtime::spawn_blocking(move || {
        if all {
            undo::settle_session(&session)
        } else {
            undo::settle(&session, &call, &command).into_iter().collect()
        }
    })
    .await
    .unwrap_or_default();
    if !settled.is_empty() {
        payload["nobi_deleted"] = json!(settled);
        let _ = app.emit(undo::CHANGED, ());
    }
}

/// Cuts every text in `value` to `limit` characters.
fn clip(value: &mut Value, limit: usize) {
    match value {
        Value::String(text) => {
            if let Some((end, _)) = text.char_indices().nth(limit) {
                text.truncate(end);
                text.push('…');
            }
        }
        Value::Array(items) => items.iter_mut().for_each(|item| clip(item, limit)),
        Value::Object(fields) => fields.values_mut().for_each(|field| clip(field, limit)),
        _ => {}
    }
}

/// A call is over: when nobody was asked about it, the island counts it, and one
/// that would have taken a hold goes in the history. Only where Claude Code's
/// requests come to Nobi at all; elsewhere nobody here knows who was asked.
fn ran_unasked(app: &AppHandle, settings: &crate::settings::Settings, payload: &mut Value) {
    let (session, cwd) = (str_of(payload, "session_id").to_string(), str_of(payload, "cwd").to_string());
    let Some(call) = brake::over(&session, str_of(payload, "tool_use_id")) else { return };
    if !settings.hook_events.iter().any(|e| e == "PermissionRequest") {
        return;
    }
    payload["nobi_unasked"] = brake::told(&call);
    if !call.serious {
        return;
    }
    let by = call.mode.word().into();
    record(app, settings, Entry { decision: audit::RAN.into(), by, ..entry_of_call(call, &cwd) });
}

/// The brake stopped a call, and Claude Code had nobody to ask: it left it.
fn nobody_to_ask(app: &AppHandle, settings: &crate::settings::Settings, call: brake::Call, cwd: &str) {
    let stopped_in = call.mode.word().into();
    let message = pick(
        "Nobi had Claude Code ask about this, and in a script there is nobody to ask: it didn't run.",
        "Nobi bunu Claude Code'a sordurdu; betikte soracak kimse olmadığı için çalıştırılmadı.",
    );
    let entry = Entry {
        decision: "deny".into(),
        by: "unattended".into(),
        message: message.into(),
        stopped_in,
        ..entry_of_call(call, cwd)
    };
    record(app, settings, entry);
}

/// What the history starts from for a call remembered since it was about to run.
fn entry_of_call(call: brake::Call, cwd: &str) -> Entry {
    Entry {
        ts: audit::now_ms(),
        id: next_id(),
        session: call.session,
        project: folder_name(cwd),
        cwd: cwd.into(),
        tool: call.tool,
        kind: word_of(&call.kind),
        target: call.target,
        level: word_of(&call.level),
        engine_level: audit::engine_level(call.engine_level, call.level),
        labels: call.labels.iter().map(|l| (*l).to_string()).collect(),
        categories: call.categories.iter().map(|c| (*c).to_string()).collect(),
        ..Entry::default()
    }
}

/// Whether the user switched a risk category off.
fn off(settings: &crate::settings::Settings, category: &str) -> bool {
    settings.disabled_categories.iter().any(|c| c == category)
}

/// Tells the island, once, that MCP servers of a session that just started are
/// something else than they were.
async fn tell_mcp_changes(app: &AppHandle, session: String, cwd: String, agent: String) {
    let place = cwd.clone();
    let looked = tauri::async_runtime::spawn_blocking(move || crate::mcp::changes(&place, &agent)).await;
    let servers = looked.unwrap_or_default();
    if servers.is_empty() {
        return;
    }
    let names: Vec<&str> = servers.iter().map(|s| s.name.as_str()).collect();
    log::line(format!("MCP servers changed since the last session: {}", names.join(", ")));
    let _ = app.emit_to(WINDOW_LABEL, "mcp-changed", json!({ "sessionId": session, "cwd": cwd, "servers": servers }));
}

/// What the island is told when an answer it sent never reached the relay.
const UNDELIVERED_EVENT: &str = "approval-undelivered";
/// What the island is told when the agent stopped waiting for a request, so
/// its card goes.
const GONE_EVENT: &str = "approval-gone";

/// What the island is told when the phone answered a request, so its card goes.
const PHONE_EVENT: &str = "approval-answered";

/// Which request an event to the island is about.
fn request_notice(request_id: &str) -> Value {
    json!({ "requestId": request_id })
}

/// A permission request from an agent Nobi only shows (`nobi-hook --agent
/// <name>`): never answered and never a card. It is scored for the history (no
/// rule, trusted project or session grant decides it), recorded as left to the
/// agent, and the island shows on the session that the agent waits.
fn left_to_agent(app: &AppHandle, settings: &crate::settings::Settings, mut payload: Value, agent: &str) {
    let tool = str_of(&payload, "tool_name").to_string();
    let cwd = str_of(&payload, "cwd").to_string();
    let session = str_of(&payload, "session_id").to_string();
    let input = payload.get("tool_input").cloned().unwrap_or(Value::Null);
    let truncated = payload.get("nobi_truncated").and_then(Value::as_bool).unwrap_or(false);
    let eval = rules::evaluate(
        &rules::Request { tool: &tool, input: &input, cwd: &cwd, session: &session, truncated },
        settings,
        &app.state::<SessionGrants>(),
    );
    let a = &eval.assessment;
    let id = next_id();
    log::line(format!("PermissionRequest id={id} tool={tool} risk={:?} left to {agent} (shown only)", a.level));
    let entry = Entry {
        ts: audit::now_ms(),
        id,
        session,
        project: folder_name(&cwd),
        cwd,
        tool,
        kind: serde_json::to_value(a.kind).ok().and_then(|v| v.as_str().map(String::from)).unwrap_or_default(),
        target: a.target.clone(),
        level: serde_json::to_value(a.level).ok().and_then(|v| v.as_str().map(String::from)).unwrap_or_default(),
        engine_level: audit::engine_level(eval.engine_level, a.level),
        labels: a.findings.iter().map(|f| f.label.to_string()).collect(),
        categories: a.findings.iter().map(|f| f.category.to_string()).collect(),
        decision: "none".into(),
        by: "agent".into(),
        message: left_to_agent_note(agent),
        ..Entry::default()
    };
    payload["hook_event_name"] = json!(ELSEWHERE_EVENT);
    payload["nobi_level"] = json!(a.level);
    record(app, settings, entry);
    let _ = app.emit_to(WINDOW_LABEL, "hook", payload);
}

/// The island's name for a request an agent asks in its own way (`left_to_agent`).
const ELSEWHERE_EVENT: &str = "PermissionElsewhere";

/// The history's word on a request left to an agent Nobi only shows.
fn left_to_agent_note(agent: &str) -> String {
    say!(
        "Left to {agent}: Nobi only shows its sessions and never answers its requests.",
        "{agent} ajanına bırakıldı: Nobi yalnızca oturumlarını gösterir, isteklerini cevaplamaz.",
        agent = agent
    )
}

/// What takes over a request nobody here decides, for the history: Cursor's
/// own prompt, the Claude desktop app's own dialog, or the terminal (Claude
/// Code's, Codex's).
fn host_of(agent: &str, entrypoint: &str) -> &'static str {
    if agent == "Cursor" {
        "cursor"
    } else if entrypoint == DESKTOP {
        "app"
    } else {
        "terminal"
    }
}

/// The history's `by` for a request that went without a decision: the reason
/// — paused, busy, timed out, not seen, answered elsewhere (the island saw the
/// agent move on, or the agent stopped waiting) — or, when it was handed back,
/// what took it over (`host_of`).
fn taken_by(reason: &'static str, host: &'static str) -> &'static str {
    match reason {
        "terminal" => host,
        GONE => "resolved",
        _ => reason,
    }
}

/// Who asked instead of Nobi, for a history message: English, Turkish.
fn who_asks(agent: &str, host: &str) -> Both {
    match (agent, host) {
        ("Cursor", _) => both("Cursor asked the user itself", "Cursor kullanıcıya kendisi sordu"),
        (_, "app") => both("the Claude app asked", "Claude uygulaması sordu"),
        ("Codex", _) => both("Codex asked in the terminal", "Codex terminalde sordu"),
        _ => both("Claude Code asked in the terminal", "Claude Code terminalde sordu"),
    }
}

/// Writes the answer line. False when it never got to the relay: the relay was
/// gone (the request was answered in the terminal, or Claude Code stopped
/// waiting), so the write failed.
async fn deliver<C: Conn>(pipe: &mut C, reply: &impl std::fmt::Display) -> bool {
    let line = format!("{reply}\n");
    let write = async { pipe.write_all(line.as_bytes()).await.is_ok() && pipe.flush().await.is_ok() };
    tokio::time::timeout(WRITE_TIMEOUT, write).await.unwrap_or(false)
}

/// What the history says about an answer the relay never got, naming the
/// agent that asked, as (English, Turkish). Whole sentences for each agent:
/// a Turkish suffix follows the name's vowels ("Cursor'a", "Codex'e",
/// "Claude Code'a"), so none is ever added to a name. The Claude desktop app
/// runs Claude Code.
fn undelivered_text(agent: &str, allowed: bool) -> Both {
    match (agent, allowed) {
        ("Cursor", true) => both(
            "Allowed through Nobi, but the request had already ended: Cursor never got the answer.",
            "Nobi üzerinden izin verildi, ama istek çoktan bitmişti: cevap Cursor'a ulaşmadı.",
        ),
        ("Cursor", false) => both(
            "Denied through Nobi, but the request had already ended: Cursor never got the answer.",
            "Nobi üzerinden reddedildi, ama istek çoktan bitmişti: cevap Cursor'a ulaşmadı.",
        ),
        ("Codex", true) => both(
            "Allowed through Nobi, but the request had already ended: Codex never got the answer.",
            "Nobi üzerinden izin verildi, ama istek çoktan bitmişti: cevap Codex'e ulaşmadı.",
        ),
        ("Codex", false) => both(
            "Denied through Nobi, but the request had already ended: Codex never got the answer.",
            "Nobi üzerinden reddedildi, ama istek çoktan bitmişti: cevap Codex'e ulaşmadı.",
        ),
        (_, true) => both(
            "Allowed through Nobi, but the request had already ended: Claude Code never got the answer.",
            "Nobi üzerinden izin verildi, ama istek çoktan bitmişti: cevap Claude Code'a ulaşmadı.",
        ),
        (_, false) => both(
            "Denied through Nobi, but the request had already ended: Claude Code never got the answer.",
            "Nobi üzerinden reddedildi, ama istek çoktan bitmişti: cevap Claude Code'a ulaşmadı.",
        ),
    }
}

/// The history says what happened — an answer nobody received — rather than
/// claiming a decision the agent never got.
fn undelivered(entry: &mut Entry, decision: &str, agent: &str) {
    let what = told(undelivered_text(agent, decision == "allow"));
    // A reason the user gave is kept; the stock one says nothing new.
    let stock = [DEFAULT_DENY.0, DEFAULT_DENY.1, told(DEFAULT_DENY)];
    entry.message = if entry.message.is_empty() || stock.contains(&entry.message.as_str()) {
        what.to_string()
    } else {
        format!("{what} ({})", entry.message)
    };
    entry.decision = "none".into();
    entry.by = "undelivered".into();
}

/// What Claude is told when the user denies without a reason: English, Turkish.
const DEFAULT_DENY: Both = both("The user denied this through Nobi.", "Kullanıcı Nobi üzerinden reddetti.");

/// The relay's mark on a permission request it could not read
/// (`unreadable_frame` in hook/src/main.rs): only where it came from is known.
const UNREADABLE: &str = "nobi_unreadable";

/// A permission request the relay could not read — a lone UTF-16 surrogate
/// from a string cut through an emoji, nesting past the parser's limit — goes
/// to the history like one too long to take: no decision, and what asked
/// instead. Never a card, a rule or a grant.
fn unreadable(app: &AppHandle, payload: &Value) {
    let field = |key: &str| str_of(payload, key).to_string();
    log::line(format!("the relay could not read a permission request (tool {})", field("tool_name")));
    if str_of(payload, "hook_event_name") != "PermissionRequest" {
        return;
    }
    let entry = unseen_entry(&field, NOT_READ);
    let settings = app.state::<Shared>().settings.lock().unwrap().clone();
    record(app, &settings, entry);
}

/// Why Nobi never saw a request whole, and who asked instead.
const NOT_READ: Both =
    both("Unreadable: Nobi couldn't read this request, so {who}.", "Okunamadı: Nobi bu isteği okuyamadığı için {who}.");
const NOT_WHOLE: Both = both(
    "Over 1 MiB: too large for Nobi to show whole, so {who}.",
    "1 MiB'tan büyük: Nobi tamamını gösteremeyeceği için {who}.",
);

/// The history entry for a permission request Nobi never saw whole: where it
/// came from, the tool, and `why`. Never scored, and never shown: what a cut
/// request gets.
fn unseen_entry(field: &dyn Fn(&str) -> String, why: Both) -> Entry {
    let cwd = field("cwd");
    let agent = field("agent_name");
    let host = host_of(&agent, &field("entrypoint"));
    let shown_only = field("nobi_agent");
    let (by, message) = if !shown_only.is_empty() {
        ("agent", left_to_agent_note(&shown_only))
    } else {
        (host, fill(told(why), &[("who", &told(who_asks(&agent, host)))]))
    };
    Entry {
        ts: audit::now_ms(),
        id: next_id(),
        session: field("session_id"),
        project: folder_name(&cwd),
        cwd,
        tool: field("tool_name"),
        level: "high".into(),
        decision: "none".into(),
        by: by.into(),
        message,
        ..Entry::default()
    }
}

/// A frame over MAX_PAYLOAD is refused unread, and Claude Code asks in the
/// terminal (Cursor asks itself, the Claude app shows its dialog). It is still
/// logged and, if it was a permission request, written to the history — with
/// whatever its first megabyte says about it.
fn too_long(app: &AppHandle, start: &[u8]) {
    let fields = top_level_strings(
        start,
        &["hook_event_name", "session_id", "cwd", "tool_name", "agent_name", "entrypoint", "nobi_agent"],
    );
    let field = |key: &str| fields.get(key).cloned().unwrap_or_default();
    let (event, tool) = (field("hook_event_name"), field("tool_name"));
    log::line(format!(
        "relay frame over {MAX_PAYLOAD} bytes refused (event {}, tool {})",
        if event.is_empty() { "?" } else { &event },
        if tool.is_empty() { "?" } else { &tool },
    ));
    if event != "PermissionRequest" {
        return;
    }
    let entry = unseen_entry(&field, NOT_WHOLE);
    let settings = app.state::<Shared>().settings.lock().unwrap().clone();
    record(app, &settings, entry);
}

fn record(app: &AppHandle, settings: &crate::settings::Settings, mut entry: Entry) {
    if !settings.audit_enabled {
        return;
    }
    // The card showed the request whole; what lingers on disk must not carry
    // live tokens.
    entry.target = crate::redact::redact_target(&entry.target);
    entry.message = crate::redact::redact(&entry.message);
    if let Err(err) = app.state::<Log>().append(entry, settings.audit_max_mb) {
        log::line(format!("history write failed: {err}"));
    }
    let _ = app.emit("history-changed", ());
}

/// Why a wait ended when the relay hung up (`wait_or_gone`). The history calls
/// it answered elsewhere (`taken_by`).
const GONE: &str = "gone";

/// `wait_for_decision`, watching the relay all along. The agent stops waiting
/// when the request is answered in the terminal, the turn is interrupted or the
/// session closes, and the relay goes with it: the wait then ends at once with
/// `GONE`, rather than keep a card nobody can answer on the island until the
/// timeout. A decision that is already there is taken first.
async fn wait_or_gone(
    id: &str,
    pipe: &mut (impl AsyncRead + Unpin),
    rx: &mut mpsc::Receiver<Reply>,
    within: Duration,
) -> Result<Answer, &'static str> {
    let mut decision = std::pin::pin!(wait_for_decision(id, rx, within));
    let mut gone = std::pin::pin!(hung_up(pipe));
    std::future::poll_fn(|cx| {
        if let Poll::Ready(outcome) = decision.as_mut().poll(cx) {
            return Poll::Ready(outcome);
        }
        gone.as_mut().poll(cx).map(|()| {
            log::line(format!("id={id} the relay hung up — the agent stopped waiting"));
            Err(GONE)
        })
    })
    .await
}

/// Ends when the relay hangs up. After its line the relay only reads, and it
/// never closes its sending half while it waits (`talk` in hook/src/main.rs):
/// end-of-file or an error here means it is gone. Anything it does send is read
/// and ignored, never taken for a hang-up.
async fn hung_up(pipe: &mut (impl AsyncRead + Unpin)) {
    let mut ignored = [0u8; 256];
    while let Ok(n) = pipe.read(&mut ignored).await {
        if n == 0 {
            return;
        }
    }
}

/// Two waits: a short one for "the card is up", then the long one for a
/// person, who has `within`.
async fn wait_for_decision(id: &str, rx: &mut mpsc::Receiver<Reply>, within: Duration) -> Result<Answer, &'static str> {
    match tokio::time::timeout(ACK_TIMEOUT, rx.recv()).await {
        Ok(Some(Reply::Ack)) => {}
        // A click that beats the ack is still a click.
        Ok(Some(Reply::Decision(a))) => {
            log::line(format!("id={id} answered {} by {}", a.decision, a.by));
            return Ok(a);
        }
        Ok(Some(Reply::Decline(reason))) => {
            log::line(format!("id={id} not shown ({reason}) — terminal takes over"));
            return Err(reason);
        }
        Ok(None) => return Err("unseen"),
        Err(_) => {
            log::line(format!("id={id} island never acknowledged — terminal takes over"));
            return Err("unseen");
        }
    }

    let deadline = tokio::time::Instant::now() + within;
    loop {
        match tokio::time::timeout_at(deadline, rx.recv()).await {
            // Acknowledged again — an island that reloaded and put its cards
            // back: nothing changes, the wait goes on.
            Ok(Some(Reply::Ack)) => continue,
            Ok(Some(Reply::Decision(a))) => {
                log::line(format!("id={id} answered {} by {}", a.decision, a.by));
                return Ok(a);
            }
            Ok(Some(Reply::Decline(reason))) => {
                log::line(format!("id={id} released ({reason})"));
                return Err(reason);
            }
            _ => {
                log::line(format!("id={id} timed out — terminal takes over"));
                return Err("timeout");
            }
        }
    }
}

/// Drops a request from the waiting list; the click guard stops listening once
/// nothing waits.
fn forget(app: &AppHandle, request_id: &str) {
    let pending = app.state::<Pending>();
    let mut map = pending.0.lock().unwrap();
    map.remove(request_id);
    if map.is_empty() {
        inputguard::arm(false);
    }
}

/// Hands `reply` to the request's wait; false when nothing waits for it any more.
fn send(app: &AppHandle, request_id: &str, reply: Reply, keep: bool) -> bool {
    let sender = {
        let pending = app.state::<Pending>();
        let mut map = pending.0.lock().unwrap();
        let tx = if keep { map.get(request_id).map(|w| w.tx.clone()) } else { map.remove(request_id).map(|w| w.tx) };
        if map.is_empty() {
            inputguard::arm(false);
        }
        tx
    };
    match sender {
        Some(tx) => {
            let _ = tx.try_send(reply);
            true
        }
        None => false,
    }
}

/// `send`, with a line in the log when nothing waited for the reply.
fn send_or_note(app: &AppHandle, request_id: &str, reply: Reply, keep: bool) {
    if !send(app, request_id, reply, keep) {
        log::line(format!("reply for id={request_id} — no pending request"));
    }
}

/// The island has the card on screen or queued; the long wait may begin. False
/// when nothing waits for it any more — the acknowledgement came after
/// `ACK_TIMEOUT`, or the request is over — and the island then drops the card.
pub fn acknowledge(app: &AppHandle, request_id: &str) -> bool {
    match app.state::<Pending>().ack(request_id, Instant::now()) {
        Some(tx) => {
            let _ = tx.try_send(Reply::Ack);
            true
        }
        None => {
            log::line(format!("ack for id={request_id} — it no longer waits; the island drops the card"));
            false
        }
    }
}

/// The card became the island's front, interactive card — or a button that
/// approves it moved, and the island ignores presses on it for a moment again.
/// It can be approved once a person has had a moment to look at it
/// (`MIN_VIEW`), and only with a press that started once it was ready
/// (`ARMED_AFTER`). Only ever moves that moment later: an island that says so
/// when nothing moved makes approving it stricter, never looser.
pub fn shown(app: &AppHandle, request_id: &str) {
    if let Some(w) = app.state::<Pending>().0.lock().unwrap().get_mut(request_id) {
        w.shown_at = Some(Instant::now());
    }
}

/// Every request still waiting, oldest first, as the island was sent it in the
/// `hook` event — for an island that reloaded and lost its cards. Each also says
/// how long it has waited (`nobi_waited_ms`), so a card put back counts down
/// to the moment this side gives up, not from the start again.
pub fn pending(app: &AppHandle) -> Vec<Value> {
    payloads(&app.state::<Pending>().0.lock().unwrap(), Instant::now())
}

fn payloads(map: &HashMap<String, Waiting>, now: Instant) -> Vec<Value> {
    let mut waiting: Vec<&Waiting> = map.values().collect();
    waiting.sort_by_key(|w| w.queued_at);
    waiting
        .into_iter()
        .map(|w| {
            // The long wait (DECISION_TIMEOUT) starts at the ack.
            let waited = w.spent + now.saturating_duration_since(w.acked_at.unwrap_or(w.queued_at));
            let mut payload = w.payload.clone();
            payload["nobi_waited_ms"] = json!(u64::try_from(waited.as_millis()).unwrap_or(u64::MAX));
            payload
        })
        .collect()
}

/// Nobody will act on this one here — the terminal takes it right away.
pub fn decline(app: &AppHandle, request_id: &str, reason: &str) {
    let gone = !send(app, request_id, Reply::Decline(decline_reason(reason)), false);
    if gone && worth_noting_gone(reason) {
        log::line(format!("reply for id={request_id} — no pending request"));
    }
}

/// Whether a decline for a request that no longer waits is worth a line in the
/// log. The island's countdown ending (`expired`) a moment after ours did is
/// the normal course of things, not news.
fn worth_noting_gone(reason: &str) -> bool {
    reason != "expired"
}

/// How the history names why the island let a request go.
fn decline_reason(reason: &str) -> &'static str {
    match reason {
        "paused" => "paused",
        "busy" => "busy",
        "resolved" => "resolved",
        // The island's countdown ran out (its clock may have jumped, or the
        // machine slept): recorded like our own timeout.
        "expired" => "timeout",
        _ => "terminal",
    }
}

/// Where the press has to have landed: the Allow button (plus a few pixels of
/// slack). Without an anchor, the visible island. Never the whole transparent
/// panel — other windows show through it, and a real click on one of them must
/// not vouch for an invoke on our button.
///
/// Both come from the page, so neither is taken on trust: whatever it says is
/// cut to the island's own window, an anchor bigger than any button the island
/// draws (`MAX_ANCHOR`) is no anchor at all — the press then counts as made
/// elsewhere — and the button counts only as far as it lies inside the visible
/// island, the part of the window that takes clicks (`island::Gate`). A page
/// that lies can no longer make every real press on the screen, a long one
/// anywhere, or a click on another window behind the transparent panel count
/// as one on Allow.
fn anchor_rect(app: &AppHandle, anchor: Option<Anchor>) -> Option<inputguard::Rect> {
    let win = app.get_webview_window(WINDOW_LABEL)?;
    let scale = win.scale_factor().ok().filter(|s| *s > 0.0)?;
    let size = win.inner_size().ok()?;
    let window = (f64::from(size.width) / scale, f64::from(size.height) / scale);
    let r = *app.state::<crate::Shared>().gate.rect.lock().unwrap();
    let area = button_area(anchor, Area { x: r.x, y: r.y, w: r.w, h: r.h }, window);
    let Some(Area { x, y, w, h }) = area else {
        log::line(
            "click guard: the place the island gave for the button is not inside the island — counted as elsewhere",
        );
        return None;
    };
    inputguard::island_rect(&win, x, y, w, h)
}

/// A rectangle in the island window, logical pixels.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Area {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

/// The largest button the island draws, with room to spare (its widest Allow
/// button is under 200 px): a bigger "button" is no button.
const MAX_ANCHOR: (f64, f64) = (480.0, 120.0);
/// Slack around the button, for a press on its very edge.
const ANCHOR_SLACK: f64 = 4.0;

/// Where a press backs the approval: the button the page named (`anchor`),
/// cut to the visible island, or without one the visible island itself — all
/// of it cut to the window (`width`, `height`). None when no part of it is left.
fn button_area(anchor: Option<Anchor>, visible: Area, window: (f64, f64)) -> Option<Area> {
    let visible = within(visible, Area { x: 0.0, y: 0.0, w: window.0, h: window.1 })?;
    match anchor {
        None => Some(visible),
        Some(a) => within(anchor_area(a)?, visible),
    }
}

/// The Allow button's area with its slack, if the page's anchor can be a button
/// of the island at all.
fn anchor_area(a: Anchor) -> Option<Area> {
    if !(a.w > 0.0 && a.h > 0.0 && a.w <= MAX_ANCHOR.0 && a.h <= MAX_ANCHOR.1) {
        return None;
    }
    let s = ANCHOR_SLACK;
    Some(Area { x: a.x - s, y: a.y - s, w: a.w + 2.0 * s, h: a.h + 2.0 * s })
}

/// `area` cut to `bounds`; None when nothing of it is in there, or either is
/// not a rectangle at all (NaN, infinite, empty).
fn within(area: Area, bounds: Area) -> Option<Area> {
    let real = |r: Area| [r.x, r.y, r.w, r.h].iter().all(|v| v.is_finite()) && r.w > 0.0 && r.h > 0.0;
    if !real(area) || !real(bounds) {
        return None;
    }
    let (left, top) = (area.x.max(bounds.x), area.y.max(bounds.y));
    let (right, bottom) = ((area.x + area.w).min(bounds.x + bounds.w), (area.y + area.h).min(bounds.y + bounds.h));
    (right > left && bottom > top).then_some(Area { x: left, y: top, w: right - left, h: bottom - top })
}

/// What a decision is allowed to mean for a request at this level. Errors are
/// codes the island turns into words. `holds`: whether this platform can vouch
/// for a physical hold (`inputguard::vouches_for_holds`).
fn resolve(
    decision: &str,
    level: Level,
    engine_level: Level,
    via: &str,
    holds: bool,
) -> Result<&'static str, &'static str> {
    match (decision, via) {
        ("deny", _) => Ok("deny"),
        // High and critical need a hold. Where nothing can vouch for one — on
        // Linux a program can press through the real mouse device — no
        // allow from the island stands, click, hold or key alike: the request
        // is decided in the terminal.
        ("allow" | "allow_confirmed", _) if level >= Level::High && !holds => Err("terminal_only"),
        // The phone has no button to hold and shows less than the card, so it
        // allows up to medium, as scored now and as the engine scored it.
        ("allow", "phone") if level <= Level::Medium && engine_level <= Level::Medium => Ok("allow"),
        ("allow" | "allow_confirmed", "phone") => Err("computer_only"),
        // Keystrokes can be synthesised by any program and cannot be told apart
        // from real ones, so the allow hotkey only ever covers low risk — low as
        // scored now and as the engine scored it before a rule calmed it down.
        ("allow", "hotkey") if level == Level::Low && engine_level == Level::Low => Ok("allow"),
        ("allow" | "allow_confirmed", "hotkey") => Err("hotkey_low_only"),
        ("allow_confirmed", _) => Ok("allow"),
        // A plain click is not enough for high or critical risk: the island has
        // to prove the user held the button. Refusing here keeps that rule true
        // even if the front end has a bug.
        ("allow", _) if level < Level::High => Ok("allow"),
        ("allow", _) => Err("hold_required"),
        _ => Err("unknown_decision"),
    }
}

/// The card has not been in front long enough to have been read.
fn too_soon(since: Instant, now: Instant) -> bool {
    now.saturating_duration_since(since) < MIN_VIEW
}

/// Since when the allow shortcut may back an approval of a card: from the
/// moment the island showed it in front of the user. A card that never was —
/// the island folded, quiet, on another view — waits for its first look
/// (`not_shown`); the moment it was queued says nothing about being seen.
fn hotkey_since(shown: Option<Instant>) -> Result<Instant, &'static str> {
    shown.ok_or("not_shown")
}

/// Since when one press may allow the batch row's requests: the newest of them
/// came up and the approval view, which holds the row, was on screen — the last
/// time the island showed any waiting card. A row no card was ever shown with
/// backs nothing.
fn batch_since(newest: Instant, view_shown: Option<Instant>) -> Result<Instant, &'static str> {
    view_shown.map(|v| v.max(newest)).ok_or("not_shown")
}

/// The allow shortcut backs an approval when it was really pressed (`hotkeys`
/// records every press the OS reports), just now, while this card was in front.
fn hotkey_backs(press: Option<Instant>, since: Instant) -> Result<(), &'static str> {
    match press {
        None => Err("no_hotkey"),
        Some(at) if at < since => Err("too_soon"),
        Some(_) => Ok(()),
    }
}

/// What has to stand behind an allow.
#[derive(Debug, PartialEq)]
enum Backing {
    /// A press of the allow shortcut.
    Hotkey,
    /// A click — or a hold of `hold` — on the island, checked by the click
    /// guard when it is on (and always for a hold).
    Click { hold: Duration, guard: bool, anchor: Option<Anchor> },
}

/// Checks an allow before it goes anywhere: the card has been in front for a
/// moment, and a person did it. Errors are codes the island turns into words;
/// `too_soon` it drops without a word, since it is a click meant for the card
/// before (the second half of a double click, the end of a hold).
fn back_allow(app: &AppHandle, what: &str, since: Instant, backing: Backing) -> Result<(), String> {
    if too_soon(since, Instant::now()) {
        log::line(format!("{what}: the card had only just come up — ignored"));
        return Err("too_soon".into());
    }
    let result = match backing {
        Backing::Hotkey => hotkey_backs(crate::hotkeys::take_allow_press(HOTKEY_WINDOW), since).inspect_err(|why| {
            if *why == "no_hotkey" {
                log::line(format!("SUSPICIOUS: {what} via the allow hotkey, but it was not pressed — refused"));
            }
        }),
        Backing::Click { guard: false, .. } => Ok(()),
        // The press began once the island took presses (`ARMED_AFTER`).
        Backing::Click { hold, anchor, .. } => {
            inputguard::check_and_consume(hold, since + ARMED_AFTER, anchor_rect(app, anchor)).inspect_err(|why| {
                if *why == "too_soon" {
                    log::line(format!("{what}: a click meant for the card before — ignored"));
                } else {
                    log::line(format!("SUSPICIOUS: {what} without a physical click ({why}) — refused"));
                }
            })
        }
    };
    result.map_err(|why| {
        match why {
            "too_soon" | "no_hotkey" | "hold_incomplete" | "guard_unavailable" | "terminal_only" => why,
            _ => "input_not_physical",
        }
        .to_string()
    })
}

/// What has to stand behind an allow from the island (`answer`): a press of
/// the allow shortcut, or a click — held for `hold_ms` at HIGH and
/// `hold_critical_ms` at CRITICAL — that the click guard checks when it is on,
/// and always when it is a hold.
fn backing_for(level: Level, via: &str, settings: &crate::settings::Settings, anchor: Option<Anchor>) -> Backing {
    if via == "hotkey" {
        return Backing::Hotkey;
    }
    let held = level >= Level::High;
    let hold_ms = if level == Level::Critical { settings.hold_critical_ms } else { settings.hold_ms };
    Backing::Click {
        hold: if held { Duration::from_millis(u64::from(hold_ms)) } else { Duration::ZERO },
        guard: settings.input_guard || held,
        anchor,
    }
}

/// "Don't ask again" grants the request for the rest of the session only where
/// the rules would honour a grant for it, and never above MEDIUM.
fn grants(remember: bool, grantable: bool, level: Level) -> bool {
    remember && grantable && level <= Level::Medium
}

/// The batch row's requests one press may allow: of the first 64 ids the
/// island listed, each once, those still waiting and batchable. With them, the
/// moment the newest of them could first be seen, and the approval view's last
/// showing (`batch_since`).
fn batch_of(map: &HashMap<String, Waiting>, ids: &[String]) -> (Vec<String>, Option<Instant>, Option<Instant>) {
    // The row sits on the front card's view: shown when that card was.
    let view_shown = map.values().filter_map(|w| w.shown_at).max();
    let mut chosen: Vec<String> = Vec::new();
    let mut newest: Option<Instant> = None;
    for id in ids.iter().take(64) {
        if chosen.contains(id) {
            continue;
        }
        if let Some(w) = map.get(id).filter(|w| w.batchable()) {
            newest = newest.max(Some(w.on_screen_since()));
            chosen.push(id.clone());
        }
    }
    (chosen, newest, view_shown)
}

/// The Allow button's rectangle in the island window, logical pixels.
#[derive(Clone, Copy, Debug, PartialEq, serde::Deserialize)]
pub struct Anchor {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

pub struct Choice<'a> {
    pub decision: &'a str,
    /// Where the Allow button was when it was pressed.
    pub anchor: Option<Anchor>,
    /// Told to Claude on a denial.
    pub message: Option<&'a str>,
    /// "Deny and stop": deny and end Claude's turn.
    pub stop: bool,
    /// Allow this exact request again for the rest of the session.
    pub remember: bool,
    /// "hotkey" when it came from a global shortcut.
    pub via: &'a str,
}

/// Called by the island's Allow / Deny controls and the global shortcuts.
pub fn answer(app: &AppHandle, request_id: &str, c: Choice) -> Result<(), String> {
    let (level, engine_level, grantable, since, shown_at, session, tool, target, resolved, kind, agent, unsandboxed) = {
        let pending = app.state::<Pending>();
        let map = pending.0.lock().unwrap();
        match map.get(request_id) {
            Some(w) => (
                w.level,
                w.engine_level,
                w.grantable,
                w.on_screen_since(),
                w.shown_at,
                w.session.clone(),
                w.tool.clone(),
                w.target.clone(),
                w.resolved.clone(),
                w.kind,
                str_of(&w.payload, "agent_name").to_string(),
                crate::rules::unsandboxed(w.payload.get("tool_input").unwrap_or(&Value::Null)),
            ),
            None => return Err("not_pending".into()),
        }
    };
    // A question or plan is allowed only with its answer (`respond`).
    if kind != "permission" && c.decision != "deny" {
        return Err("needs_answer".into());
    }
    let word = resolve(c.decision, level, engine_level, c.via, inputguard::vouches_for_holds()).map_err(|why| {
        if why == "terminal_only" {
            log::line(format!(
                "decision id={request_id} rejected: terminal_only — {level:?} needs a hold, and this platform \
                 cannot tell a program's fake click from a real one; the request waits for the terminal or a deny"
            ));
        } else {
            log::line(format!("decision id={request_id} rejected: {why}"));
        }
        why.to_string()
    })?;
    let by: &'static str = if c.via == "hotkey" { "hotkey" } else { "user" };

    // An approval must be backed by a person: a real press of the allow shortcut,
    // or a real mouse press on the island's Allow button — not SendInput, not a
    // UI Automation invoke, not a click elsewhere a moment ago. A click is fresh
    // within seconds; a hold takes its own time.
    if word == "allow" {
        // The shortcut counts only from the card's first look (`hotkey_since`).
        let since = if by == "hotkey" {
            hotkey_since(shown_at).map_err(|why| {
                log::line(format!(
                    "decision id={request_id} via the allow hotkey: the card was never on screen — not allowed"
                ));
                why.to_string()
            })?
        } else {
            since
        };
        let backing = backing_for(level, c.via, &app.state::<crate::Shared>().settings.lock().unwrap(), c.anchor);
        back_allow(app, &format!("approval id={request_id}"), since, backing)?;
    }

    let (reply, message) = if word == "allow" {
        if grants(c.remember, grantable, level) {
            app.state::<SessionGrants>().grant_at(&session, &tool, &target, &resolved, unsandboxed, level);
        }
        (json!({ "behavior": "allow" }), String::new())
    } else {
        let message = c
            .message
            .map(str::trim)
            .filter(|m| !m.is_empty())
            .unwrap_or(told(DEFAULT_DENY))
            .chars()
            .take(500)
            .collect::<String>();
        // Codex and Cursor take a deny but no stop: their hooks have no way to
        // end the agent's turn. They get the plain deny (with the words, which
        // still ask the agent to stop), and the history says so.
        let stop = c.stop && can_stop(&agent);
        let recorded = if c.stop && !stop {
            log::line(format!("id={request_id}: {agent} cannot be stopped through its hook — a plain deny"));
            format!("{message} ({})", not_stopped(&agent))
        } else {
            message.clone()
        };
        (deny_reply(&message, stop), recorded)
    };
    send_or_note(
        app,
        request_id,
        Reply::Decision(Answer { reply: reply.to_string(), decision: word, by, message }),
        false,
    );
    Ok(())
}

/// An answer from the connected phone (`phone.rs`, which made sure who sent it).
/// It needs no press on this computer: no program here can make one of these.
/// What it may allow is less instead (`resolve`), and a question or a plan it
/// cannot answer at all.
pub fn answer_from_phone(app: &AppHandle, request_id: &str, allow: bool) -> Result<(), &'static str> {
    let (level, engine_level, kind) = {
        let pending = app.state::<Pending>();
        let map = pending.0.lock().unwrap();
        map.get(request_id).map(|w| (w.level, w.engine_level, w.kind)).ok_or("not_pending")?
    };
    if kind != "permission" {
        return Err("computer_only");
    }
    let asked = if allow { "allow" } else { "deny" };
    let decision =
        resolve(asked, level, engine_level, "phone", inputguard::vouches_for_holds()).inspect_err(|why| {
            log::line(format!("decision id={request_id} from the phone rejected: {why}"));
        })?;
    let (reply, message) = if decision == "allow" {
        (json!({ "behavior": "allow" }), String::new())
    } else {
        let message = told(DEFAULT_DENY).to_string();
        (deny_reply(&message, false), message)
    };
    // Said first: the agent's next event must not reach the island before this.
    let mut notice = request_notice(request_id);
    notice["decision"] = json!(decision);
    let _ = app.emit_to(WINDOW_LABEL, PHONE_EVENT, notice);
    let answer = Answer { reply: reply.to_string(), decision, by: "phone", message };
    send(app, request_id, Reply::Decision(answer), false).then_some(()).ok_or("not_pending")
}

/// Whether "Deny and stop" can end the agent's turn: Claude Code's hooks can
/// (`continue: false`), Codex's and Cursor's cannot — Codex refuses a hook
/// answer that asks to interrupt, and Cursor's permission answer has no field
/// for it.
fn can_stop(agent: &str) -> bool {
    !matches!(agent, "Codex" | "Cursor")
}

/// The history's note when an agent was only denied, not stopped.
fn not_stopped(agent: &str) -> String {
    say!(
        "{agent} can't be stopped through its hook, so it was only denied",
        "{agent} hook'u üzerinden durdurulamıyor, yalnızca reddedildi",
        agent = agent
    )
}

/// The line for a denial. A plain Deny — a person's, a rule's, a plan sent back
/// with a note — tells Claude why and lets it carry on; "Deny and stop" also ends
/// its turn. Both flags are always spelled out, so the relay never has to guess.
fn deny_reply(message: &str, stop: bool) -> Value {
    json!({ "behavior": "deny", "message": message, "interrupt": stop, "stop": stop })
}

/// The answer to a request a rule, a trusted project or a session grant
/// decided, and the message the history keeps with it. A deny is a plain Deny:
/// the agent reads why and carries on. Its message goes as the relay passes it
/// on (`clean_text`) — a rule's message has no length limit of its own — so
/// the history holds exactly what the agent read.
fn rule_answer(outcome: Outcome, message: Option<&str>) -> (Value, &'static str, String) {
    if outcome == Outcome::Allow {
        return (json!({ "behavior": "allow" }), "allow", String::new());
    }
    let mut message = clean_text(message.unwrap_or_default());
    if message.is_empty() {
        // Nothing of it would reach the agent (control characters alone): say
        // who denied it rather than leave that to the relay's stock words.
        message = pick("Denied by a Nobi rule.", "Nobi kuralı reddetti.").to_string();
    }
    (deny_reply(&message, false), "deny", message)
}

/// The user's answer to a question or a plan.
pub enum Response {
    /// AskUserQuestion: question text → chosen label(s), or the user's own words.
    Answers(serde_json::Map<String, Value>),
    /// ExitPlanMode: go ahead with the plan.
    ApprovePlan,
    /// ExitPlanMode: keep planning, with this feedback for Claude.
    Revise(String),
}

/// Longest answer, feedback or rule message passed back to the agent, in
/// characters. The relay passes a deny message on up to its own `MAX_MESSAGE`
/// (hook/src/main.rs), which must stay at least this: the history records
/// what was sent here, and the agent has to read all of it.
const MAX_ANSWER: usize = 2_000;

/// Text as the relay passes it on: control characters but the newline dropped,
/// at most `MAX_ANSWER` characters, trimmed.
fn clean_text(text: &str) -> String {
    text.chars().filter(|c| !c.is_control() || *c == '\n').take(MAX_ANSWER).collect::<String>().trim().to_string()
}

/// The question texts in an AskUserQuestion input.
fn question_texts(input: &Value) -> Vec<String> {
    input
        .get("questions")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|q| q.get("question").and_then(Value::as_str).map(str::to_string))
        .collect()
}

/// The JSON line for a question's or plan's answer. Answers are kept only for
/// questions that were asked, and every question must have one.
fn response_reply(
    kind: &str,
    input: &Value,
    response: Response,
) -> Result<(Value, &'static str, String), &'static str> {
    match (kind, response) {
        ("question", Response::Answers(given)) => {
            let mut answers = serde_json::Map::new();
            for q in question_texts(input) {
                let a = given.get(&q).and_then(Value::as_str).map(clean_text).unwrap_or_default();
                if a.is_empty() {
                    return Err("unanswered");
                }
                answers.insert(q, Value::String(a));
            }
            if answers.is_empty() {
                return Err("unanswered");
            }
            let summary = answers.values().filter_map(Value::as_str).collect::<Vec<_>>().join(" · ");
            let mut updated = input.clone();
            updated["answers"] = Value::Object(answers);
            Ok((json!({ "behavior": "allow", "updatedInput": updated }), "allow", summary))
        }
        ("plan", Response::ApprovePlan) => {
            Ok((json!({ "behavior": "allow", "updatedInput": input.clone() }), "allow", String::new()))
        }
        ("plan", Response::Revise(feedback)) => {
            let feedback = clean_text(&feedback);
            if feedback.is_empty() {
                return Err("unanswered");
            }
            // No interrupt: Claude reads the feedback and keeps planning.
            Ok((deny_reply(&feedback, false), "deny", feedback))
        }
        _ => Err("wrong_kind"),
    }
}

/// Answers a question or a plan from the island. Backed by a real click on the
/// island like any approval when the click guard is on.
pub fn respond(app: &AppHandle, request_id: &str, response: Response, anchor: Option<Anchor>) -> Result<(), String> {
    let (kind, input, since) = {
        let pending = app.state::<Pending>();
        let map = pending.0.lock().unwrap();
        match map.get(request_id) {
            Some(w) => (w.kind, w.payload.get("tool_input").cloned().unwrap_or(Value::Null), w.on_screen_since()),
            None => return Err("not_pending".into()),
        }
    };
    let (reply, decision, message) = response_reply(kind, &input, response).map_err(str::to_string)?;
    if decision == "allow" {
        let guard = app.state::<crate::Shared>().settings.lock().unwrap().input_guard;
        let backing = Backing::Click { hold: Duration::ZERO, guard, anchor };
        back_allow(app, &format!("answer id={request_id}"), since, backing)?;
    }
    send_or_note(
        app,
        request_id,
        Reply::Decision(Answer { reply: reply.to_string(), decision, by: "user", message }),
        false,
    );
    Ok(())
}

/// Allows, with one click, the low-risk permission requests the island listed in
/// its batch row — those of them still waiting. Low means low twice over: as
/// scored now, and as the engine scored it before any rule calmed it down.
/// Medium and above, questions, plans and file writes (the row shows a write's
/// path, not what it writes) are never part of it: they stay on their cards.
/// Returns how many were allowed.
pub fn allow_low(app: &AppHandle, anchor: Option<Anchor>, ids: &[String]) -> Result<usize, String> {
    let (chosen, newest, view_shown) = batch_of(&app.state::<Pending>().0.lock().unwrap(), ids);
    let Some(newest) = newest else { return Ok(0) };
    // One press, after the newest of them came up and while the row was shown.
    let since = batch_since(newest, view_shown).map_err(|why| {
        log::line("batch approval: the approval view was never on screen — not allowed");
        why.to_string()
    })?;
    let guard = app.state::<crate::Shared>().settings.lock().unwrap().input_guard;
    back_allow(app, "batch approval", since, Backing::Click { hold: Duration::ZERO, guard, anchor })?;
    for id in &chosen {
        let reply = json!({ "behavior": "allow" }).to_string();
        send_or_note(
            app,
            id,
            Reply::Decision(Answer { reply, decision: "allow", by: "batch", message: String::new() }),
            false,
        );
    }
    log::line(format!("batch: allowed {} low-risk requests", chosen.len()));
    Ok(chosen.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn question_input() -> Value {
        json!({ "questions": [
            { "question": "Which framework?", "header": "Framework", "options": [{ "label": "React" }, { "label": "Vue" }] },
            { "question": "Tests?", "header": "Tests", "options": [{ "label": "Yes" }, { "label": "No" }], "multiSelect": true },
        ] })
    }

    #[test]
    fn no_rule_answers_or_is_named_for_a_question_or_a_plan() {
        use crate::settings::{Settings, UserRule};
        let rule = |action: &str, pattern: &str| UserRule {
            name: format!("{action} {pattern}"),
            pattern: pattern.into(),
            action: action.into(),
            message: "no".into(),
            ..UserRule::default()
        };
        let question = json!({ "questions": [{ "question": "Should I deploy now?", "header": "H", "options": [{ "label": "Yes" }] }] });
        let plan = json!({ "plan": "1. Deploy" });
        for (tool, input, action) in [
            ("AskUserQuestion", &question, "deny"),
            ("AskUserQuestion", &question, "allow"),
            ("ExitPlanMode", &plan, "allow"),
            ("ExitPlanMode", &plan, "deny"),
        ] {
            let settings = Settings { rules: vec![rule(action, "deploy")], ..Settings::default() };
            let request = rules::Request { tool, input, cwd: "/work/app", session: "s", truncated: false };
            let mut eval = rules::evaluate(&request, &settings, &SessionGrants::default());
            assert!(eval.rule.is_some(), "{tool} {action}: the rule matches the text");
            user_only(&mut eval);
            assert_eq!(eval.outcome, Outcome::Ask, "{tool} {action}");
            assert_eq!((eval.rule, eval.by, eval.message, eval.note), (None, None, None, None), "{tool} {action}");
            assert_eq!((eval.assessment.level, eval.engine_level), (Level::Low, Level::Low));
            assert!(eval.assessment.findings.is_empty() && !eval.grantable);
        }
    }

    #[test]
    fn answers_echo_the_questions_and_cover_every_one() {
        let mut given = serde_json::Map::new();
        given.insert("Which framework?".into(), json!("React"));
        given.insert("Tests?".into(), json!("Yes, No"));
        given.insert("Not asked".into(), json!("ignored"));
        let (reply, decision, summary) =
            response_reply("question", &question_input(), Response::Answers(given)).unwrap();
        assert_eq!(decision, "allow");
        assert_eq!(reply["updatedInput"]["questions"], question_input()["questions"]);
        assert_eq!(reply["updatedInput"]["answers"]["Tests?"], "Yes, No");
        assert!(reply["updatedInput"]["answers"].get("Not asked").is_none());
        assert_eq!(summary, "React · Yes, No");

        let mut partial = serde_json::Map::new();
        partial.insert("Which framework?".into(), json!("React"));
        assert_eq!(response_reply("question", &question_input(), Response::Answers(partial)).err(), Some("unanswered"));
        let mut blank = serde_json::Map::new();
        blank.insert("Which framework?".into(), json!("  "));
        blank.insert("Tests?".into(), json!("Yes"));
        assert_eq!(response_reply("question", &question_input(), Response::Answers(blank)).err(), Some("unanswered"));
    }

    #[test]
    fn plans_are_approved_with_their_input_or_sent_back_with_feedback() {
        let input = json!({ "plan": "## Plan\n1. Do it", "planFilePath": "/p.md" });
        let (reply, decision, _) = response_reply("plan", &input, Response::ApprovePlan).unwrap();
        assert_eq!((decision, &reply["updatedInput"]), ("allow", &input));
        let (reply, decision, message) =
            response_reply("plan", &input, Response::Revise(" Add tests ".into())).unwrap();
        assert_eq!(decision, "deny");
        assert_eq!((&reply["interrupt"], &reply["stop"]), (&json!(false), &json!(false)));
        assert_eq!(message, "Add tests");
        assert_eq!(response_reply("plan", &input, Response::Revise("".into())).err(), Some("unanswered"));
        assert_eq!(response_reply("question", &input, Response::ApprovePlan).err(), Some("wrong_kind"));
        assert_eq!(response_reply("permission", &input, Response::ApprovePlan).err(), Some("wrong_kind"));
    }

    #[test]
    fn a_long_plan_note_is_sent_whole_up_to_what_the_relay_passes_on() {
        // The island's note box takes 2 000 characters (src/ui/views.ts).
        assert_eq!(MAX_ANSWER, 2_000);
        let input = json!({ "plan": "## Plan" });
        let note = "ş".repeat(MAX_ANSWER);
        let (reply, _, message) = response_reply("plan", &input, Response::Revise(note.clone())).unwrap();
        assert_eq!((reply["message"].as_str(), message.as_str()), (Some(note.as_str()), note.as_str()));
        let longer = "ş".repeat(MAX_ANSWER + 100);
        let (reply, _, message) = response_reply("plan", &input, Response::Revise(longer)).unwrap();
        assert_eq!(message.chars().count(), MAX_ANSWER);
        assert_eq!(reply["message"].as_str(), Some(message.as_str()), "the history keeps what was sent");
    }

    #[test]
    fn the_relay_passes_on_the_longest_message_the_app_sends() {
        // Two crates, one limit: the relay cuts a deny message at its
        // MAX_MESSAGE, and the history records what was sent from here.
        let relay = include_str!("../../hook/src/main.rs");
        let cap: usize = relay
            .lines()
            .find_map(|line| line.strip_prefix("const MAX_MESSAGE: usize = "))
            .and_then(|value| value.trim_end_matches(';').replace('_', "").parse().ok())
            .expect("the relay's MAX_MESSAGE");
        assert!(cap >= MAX_ANSWER, "the relay cuts at {cap} characters, the app sends up to {MAX_ANSWER}");
    }

    #[test]
    fn a_rule_s_deny_message_is_recorded_as_the_agent_reads_it() {
        // A rule's message has no length limit of its own.
        let long = format!("{}\u{7}", "r".repeat(MAX_ANSWER + 1_000));
        let (reply, decision, message) = rule_answer(Outcome::Deny, Some(&long));
        assert_eq!(decision, "deny");
        assert_eq!(message, "r".repeat(MAX_ANSWER));
        assert_eq!(reply, deny_reply(&message, false), "a plain deny, carrying what the history keeps");
        // Control characters go, as the relay drops them; line breaks stay.
        let (_, _, message) = rule_answer(Outcome::Deny, Some(" Use the safe script\u{7}\r\nplease "));
        assert_eq!(message, "Use the safe script\nplease");
        // Nothing of it would reach the agent: it still learns a rule said no.
        let (reply, _, message) = rule_answer(Outcome::Deny, Some("\u{7}\u{1b}"));
        assert!(!message.is_empty());
        assert_eq!(reply["message"].as_str(), Some(message.as_str()));
        // An allow carries no message.
        assert_eq!(rule_answer(Outcome::Allow, None), (json!({ "behavior": "allow" }), "allow", String::new()));
    }

    #[test]
    fn a_plain_deny_lets_claude_carry_on_and_deny_and_stop_ends_the_turn() {
        let plain = deny_reply("Use the safe script", false);
        assert_eq!(
            plain,
            json!({ "behavior": "deny", "message": "Use the safe script", "interrupt": false, "stop": false })
        );
        let stop = deny_reply("Stop here", true);
        assert_eq!(stop, json!({ "behavior": "deny", "message": "Stop here", "interrupt": true, "stop": true }));
    }

    #[test]
    fn only_claudes_interactive_tools_are_questions_or_plans() {
        assert_eq!(interactive_kind("AskUserQuestion"), Some("question"));
        assert_eq!(interactive_kind("ExitPlanMode"), Some("plan"));
        assert_eq!(interactive_kind("Bash"), None);
    }

    #[test]
    fn relay_frames_must_be_terminated_and_bounded() {
        let runtime = tokio::runtime::Builder::new_current_thread().build().unwrap();
        runtime.block_on(async {
            assert_eq!(read_frame(&mut &b"{}\nignored"[..]).await, Some(Frame::Line(b"{}".to_vec())));
            assert!(read_frame(&mut &b"{}"[..]).await.is_none());
            let mut limit = vec![b'x'; MAX_PAYLOAD];
            limit.push(b'\n');
            assert!(matches!(read_frame(&mut limit.as_slice()).await, Some(Frame::Line(l)) if l.len() == MAX_PAYLOAD));
            // One byte over: refused, but what arrived is kept to say what it was.
            limit.insert(0, b'x');
            match read_frame(&mut limit.as_slice()).await {
                Some(Frame::TooLong(start)) => assert!(!start.is_empty() && start.len() <= MAX_PAYLOAD),
                other => panic!("expected TooLong, got {:?}", other.map(|_| "a line")),
            }
        });
    }

    #[test]
    fn an_oversized_request_still_says_what_it_was() {
        // Claude Code's own key order, cut in the middle of the tool's input.
        let mut cut = br#"{"session_id":"s1","cwd":"C:\\Users\\dev\\proj","hook_event_name":"PermissionRequest","tool_name":"MultiEdit","tool_input":{"tool_name":"spoof","cwd":"/elsewhere","edits":[{"old_string":"aaa"#.to_vec();
        cut.extend(std::iter::repeat_n(b'a', 1000));
        let f = top_level_strings(&cut, &["hook_event_name", "session_id", "cwd", "tool_name"]);
        assert_eq!(f.get("hook_event_name").map(String::as_str), Some("PermissionRequest"));
        assert_eq!(f.get("session_id").map(String::as_str), Some("s1"));
        assert_eq!(f.get("cwd").map(String::as_str), Some(r"C:\Users\dev\proj"));
        assert_eq!(f.get("tool_name").map(String::as_str), Some("MultiEdit"), "never the nested one");
        // Sorted keys put the tool's name after its (huge) input: it is then
        // simply not known, never taken from inside the input.
        let sorted =
            br#"{"cwd":"/p","hook_event_name":"PermissionRequest","tool_input":{"tool_name":"spoof","content":"a\"b"#;
        let f = top_level_strings(sorted, &["hook_event_name", "tool_name", "cwd"]);
        assert_eq!(f.get("tool_name"), None);
        assert_eq!(f.get("cwd").map(String::as_str), Some("/p"));
        // Numbers, nested values and escapes do not throw the reader off.
        let mixed = br#"{"n":5,"o":{"cwd":"x"},"a":["cwd"],"cwd":"\u00e7\"q","hook_event_name":"Stop"}"#;
        let f = top_level_strings(mixed, &["cwd", "hook_event_name"]);
        assert_eq!(f.get("cwd").map(String::as_str), Some("ç\"q"));
        assert_eq!(f.get("hook_event_name").map(String::as_str), Some("Stop"));
        assert!(top_level_strings(b"", &["cwd"]).is_empty());
        assert!(top_level_strings(br#"{"cwd":"unterminated"#, &["cwd"]).is_empty());
    }

    #[test]
    fn a_request_nobody_could_read_is_recorded_as_asked_elsewhere() {
        let frame = json!({
            "hook_event_name": "PermissionRequest",
            "session_id": "s1",
            "cwd": "/home/dev/app",
            "tool_name": "Bash",
            "entrypoint": "claude-desktop",
            UNREADABLE: true,
        });
        let field = |key: &str| str_of(&frame, key).to_string();
        let e = unseen_entry(&field, NOT_READ);
        assert_eq!((e.session.as_str(), e.cwd.as_str(), e.tool.as_str()), ("s1", "/home/dev/app", "Bash"));
        assert_eq!((e.level.as_str(), e.decision.as_str(), e.by.as_str()), ("high", "none", "app"));
        assert!(e.target.is_empty(), "nothing of what was asked");
        let said = [
            "Unreadable: Nobi couldn't read this request, so the Claude app asked.",
            "Okunamadı: Nobi bu isteği okuyamadığı için Claude uygulaması sordu.",
        ];
        assert!(said.contains(&e.message.as_str()), "{}", e.message);
        // The relay's own field: an event can't bring it in (`prepare` strips
        // every `nobi_*` field), so only the relay's record frame carries it.
        assert_eq!(UNREADABLE, "nobi_unreadable");
        // A tool Nobi only shows keeps its own wording.
        let shown = json!({ "hook_event_name": "PermissionRequest", "session_id": "s", "nobi_agent": "aider" });
        let e = unseen_entry(&|key: &str| str_of(&shown, key).to_string(), NOT_READ);
        assert_eq!(e.by, "agent");
        assert!(e.message.contains("aider"), "{}", e.message);
    }

    #[test]
    fn a_request_left_to_an_agent_nobi_only_shows_names_it() {
        // Its tag comes first in the relay's frame (LEAD_KEYS), so even a request
        // too large to take is recorded as left to that agent.
        let mut cut = br#"{"hook_event_name":"PermissionRequest","session_id":"aider:/w","cwd":"/w","tool_name":"Bash","agent_name":"aider","entrypoint":"","nobi_agent":"aider","tool_input":{"command":"aaa"#.to_vec();
        cut.extend(std::iter::repeat_n(b'a', 1000));
        let f = top_level_strings(&cut, &["hook_event_name", "agent_name", "nobi_agent"]);
        assert_eq!(f.get("nobi_agent").map(String::as_str), Some("aider"));
        let note = left_to_agent_note("aider");
        assert!(note.contains("aider") && note.contains("Nobi"), "{note}");
        assert_eq!(ELSEWHERE_EVENT, "PermissionElsewhere", "the island's src/island/hooks.ts handles it by name");
    }

    /// Windows and macOS: the guard vouches for a hold.
    const HOLDS: bool = true;

    #[test]
    fn high_risk_needs_a_confirmed_allow() {
        use Level::*;
        assert_eq!(resolve("allow", Low, Low, "user", HOLDS), Ok("allow"));
        assert_eq!(resolve("allow", Medium, Medium, "user", HOLDS), Ok("allow"));
        assert_eq!(resolve("allow", High, High, "user", HOLDS), Err("hold_required"));
        assert_eq!(resolve("allow", Critical, Critical, "user", HOLDS), Err("hold_required"));
        assert_eq!(resolve("allow_confirmed", Critical, Critical, "user", HOLDS), Ok("allow"));
        assert_eq!(resolve("deny", Critical, Critical, "user", HOLDS), Ok("deny"));
        assert_eq!(resolve("always", Low, Low, "user", HOLDS), Err("unknown_decision"));
        // A rule that calmed a high request down to low makes it a plain click.
        assert_eq!(resolve("allow", Low, High, "user", HOLDS), Ok("allow"));
    }

    #[test]
    fn the_allow_hotkey_covers_low_risk_only() {
        use Level::*;
        assert_eq!(resolve("allow", Low, Low, "hotkey", HOLDS), Ok("allow"));
        assert_eq!(resolve("allow", Medium, Medium, "hotkey", HOLDS), Err("hotkey_low_only"));
        assert_eq!(resolve("allow_confirmed", Critical, Critical, "hotkey", HOLDS), Err("hotkey_low_only"));
        assert_eq!(resolve("deny", Critical, Critical, "hotkey", HOLDS), Ok("deny"));
        // "git push" → low must not let `git push --force` through on a keystroke.
        assert_eq!(resolve("allow", Low, High, "hotkey", HOLDS), Err("hotkey_low_only"));
        assert_eq!(resolve("allow", Low, Medium, "hotkey", HOLDS), Err("hotkey_low_only"));
        // The phone: up to medium, whatever a rule made of it, and any deny.
        for holds in [true, false] {
            assert_eq!(resolve("allow", Low, Medium, "phone", holds), Ok("allow"));
            assert_eq!(resolve("allow", Medium, Medium, "phone", holds), Ok("allow"));
            assert_eq!(resolve("deny", Critical, Critical, "phone", holds), Ok("deny"));
            for (level, engine) in [(High, High), (Medium, High), (High, Medium), (Critical, Critical), (Low, Critical)]
            {
                assert!(resolve("allow", level, engine, "phone", holds).is_err(), "{level:?} {engine:?}");
                assert!(resolve("allow_confirmed", level, engine, "phone", holds).is_err(), "{level:?} {engine:?}");
            }
            assert!(resolve("allow_confirmed", Low, Low, "phone", holds).is_err());
        }
    }

    /// Where the guard cannot vouch for a hold (Linux), nothing
    /// that needs one is approved on the island; the request stays for the
    /// terminal, and deny still works. LOW and MEDIUM are as before.
    #[test]
    fn without_a_hold_to_trust_high_and_critical_are_for_the_terminal() {
        use Level::*;
        let holds = false;
        for (decision, via) in
            [("allow", "user"), ("allow_confirmed", "user"), ("allow", "hotkey"), ("allow_confirmed", "hotkey")]
        {
            for level in [High, Critical] {
                assert_eq!(
                    resolve(decision, level, level, via, holds),
                    Err("terminal_only"),
                    "{decision} {via} {level:?}"
                );
            }
        }
        assert_eq!(resolve("deny", Critical, Critical, "user", holds), Ok("deny"));
        assert_eq!(resolve("deny", High, High, "hotkey", holds), Ok("deny"));
        // LOW and MEDIUM: unchanged, the guard's speed bump still applies.
        assert_eq!(resolve("allow", Low, Low, "user", holds), Ok("allow"));
        assert_eq!(resolve("allow", Medium, Medium, "user", holds), Ok("allow"));
        assert_eq!(resolve("allow_confirmed", Medium, Medium, "user", holds), Ok("allow"));
        assert_eq!(resolve("allow", Low, Low, "hotkey", holds), Ok("allow"));
        assert_eq!(resolve("allow", Medium, Medium, "hotkey", holds), Err("hotkey_low_only"));
        // A rule that calmed a high request down to low makes it a plain click,
        // as everywhere — but never a keystroke.
        assert_eq!(resolve("allow", Low, High, "user", holds), Ok("allow"));
        assert_eq!(resolve("allow", Low, High, "hotkey", holds), Err("hotkey_low_only"));
        // The island learns which it is from the platform's own answer.
        assert_eq!(inputguard::vouches_for_holds(), !cfg!(target_os = "linux"));
    }

    #[test]
    fn the_button_s_place_is_a_button_inside_the_visible_island() {
        // The island window is 720×460; the island shows a
        // 640×300 card at the top centre, the rest is transparent and lets
        // clicks through to the windows behind it.
        let window = (720.0, 460.0);
        let visible = Area { x: 40.0, y: 0.0, w: 640.0, h: 300.0 };
        let anchor = |x, y, w, h| Some(Anchor { x, y, w, h });
        // An ordinary Allow button, with four pixels of slack around it.
        let allow = button_area(anchor(520.0, 230.0, 112.0, 32.0), visible, window);
        assert_eq!(allow, Some(Area { x: 516.0, y: 226.0, w: 120.0, h: 40.0 }));
        // On the island's edge: cut to the island, never past it.
        let edge = button_area(anchor(600.0, 280.0, 112.0, 32.0), visible, window);
        assert_eq!(edge, Some(Area { x: 596.0, y: 276.0, w: 84.0, h: 24.0 }));
        // A page that lies: a screen-sized "button", the whole window, a button
        // in the transparent part (over another window), one off the window, or
        // nonsense, vouches for nothing.
        for lie in [
            anchor(-5000.0, -5000.0, 20000.0, 20000.0),
            anchor(0.0, 0.0, 720.0, 460.0),
            anchor(100.0, 380.0, 112.0, 32.0),
            anchor(2000.0, 900.0, 100.0, 30.0),
            anchor(10.0, 10.0, 0.0, 30.0),
            anchor(f64::NAN, 10.0, 100.0, 30.0),
            anchor(10.0, 10.0, f64::INFINITY, 30.0),
        ] {
            assert_eq!(button_area(lie, visible, window), None, "{lie:?}");
        }
        // No anchor: the visible island, itself cut to the window.
        assert_eq!(button_area(None, visible, window), Some(visible));
        let huge = Area { x: -100.0, y: 0.0, w: 5000.0, h: 5000.0 };
        assert_eq!(button_area(None, huge, window), Some(Area { x: 0.0, y: 0.0, w: 720.0, h: 460.0 }));
        // A visible island the page placed off the window takes no press at all.
        let off = Area { x: 800.0, y: 0.0, w: 10.0, h: 10.0 };
        assert_eq!(button_area(None, off, window), None);
        assert_eq!(button_area(anchor(520.0, 230.0, 112.0, 32.0), off, window), None);
    }

    #[test]
    fn only_claude_code_can_be_stopped() {
        assert!(can_stop(""), "Claude Code sends no agent name");
        assert!(!can_stop("Codex"));
        assert!(!can_stop("Cursor"));
        let note = not_stopped("Cursor");
        assert!(note.contains("Cursor"), "{note}");
    }

    #[test]
    fn what_takes_over_is_named_in_the_history() {
        // A hand-back names the place that asks instead.
        assert_eq!(host_of("Cursor", ""), "cursor");
        assert_eq!(host_of("", "claude-desktop"), "app");
        assert_eq!(host_of("", "cli"), "terminal");
        assert_eq!(host_of("Codex", ""), "terminal");
        assert_eq!(taken_by("terminal", "cursor"), "cursor");
        assert_eq!(taken_by("terminal", "app"), "app");
        assert_eq!(taken_by("terminal", "terminal"), "terminal");
        // Other reasons say why, wherever it went.
        for reason in ["timeout", "unseen", "paused", "busy", "resolved"] {
            assert_eq!(taken_by(reason, "cursor"), reason);
        }
        // The agent stopped waiting: answered elsewhere, as when the island
        // sees it move on.
        assert_eq!(taken_by(GONE, "terminal"), "resolved");
        assert_eq!(taken_by(GONE, "cursor"), "resolved");
        assert_eq!(who_asks("Cursor", "cursor").0, "Cursor asked the user itself");
        assert_eq!(who_asks("", "app").1, "Claude uygulaması sordu");
        assert_eq!(who_asks("Codex", "terminal").0, "Codex asked in the terminal");
        assert_eq!(who_asks("", "terminal").0, "Claude Code asked in the terminal");
    }

    #[test]
    fn the_island_hears_of_an_answer_that_never_arrived() {
        assert_eq!(UNDELIVERED_EVENT, "approval-undelivered");
        assert_eq!(request_notice("123-4"), json!({ "requestId": "123-4" }));
    }

    #[test]
    fn the_island_hears_of_a_request_the_agent_stopped_waiting_for() {
        // src/island/island.ts listens for it.
        assert_eq!(GONE_EVENT, "approval-gone");
    }

    #[test]
    fn an_expired_card_after_our_own_timeout_is_no_news() {
        assert!(!worth_noting_gone("expired"));
        for reason in ["terminal", "paused", "busy", "resolved"] {
            assert!(worth_noting_gone(reason), "{reason}");
        }
    }

    #[test]
    fn a_card_must_be_in_front_for_a_moment() {
        let shown = Instant::now();
        assert!(too_soon(shown, shown));
        assert!(too_soon(shown, shown + MIN_VIEW - Duration::from_millis(1)));
        assert!(!too_soon(shown, shown + MIN_VIEW));
        // A clock that reads earlier than the card (it cannot, but) is not "later".
        if let Some(before) = shown.checked_sub(Duration::from_secs(1)) {
            assert!(too_soon(shown, before));
        }
    }

    #[test]
    fn the_hotkey_must_really_have_been_pressed_for_this_card() {
        let shown = Instant::now();
        assert_eq!(hotkey_backs(None, shown), Err("no_hotkey"));
        assert_eq!(hotkey_backs(Some(shown + Duration::from_millis(500)), shown), Ok(()));
        if let Some(before) = shown.checked_sub(Duration::from_millis(10)) {
            assert_eq!(hotkey_backs(Some(before), shown), Err("too_soon"), "pressed for the card before");
        }
    }

    /// unseen-card-counts-from-ack: a card the island never put in front of the
    /// user (folded, quiet, another view) is not allowed by the shortcut, however
    /// long ago it was queued; once shown, it counts from that moment.
    #[test]
    fn the_hotkey_allows_only_a_card_that_was_shown() {
        assert_eq!(hotkey_since(None), Err("not_shown"));
        let shown = Instant::now();
        assert_eq!(hotkey_since(Some(shown)), Ok(shown));
        let since = hotkey_since(Some(shown)).unwrap();
        assert!(too_soon(since, shown + Duration::from_millis(100)));
        assert_eq!(hotkey_backs(Some(shown + Duration::from_millis(400)), since), Ok(()));
        if let Some(before) = shown.checked_sub(Duration::from_millis(10)) {
            assert_eq!(hotkey_backs(Some(before), since), Err("too_soon"));
        }
        // A card queued long ago but never shown: its ack doesn't stand in.
        let mut w = waiting("permission", Level::Low, Level::Low);
        w.acked_at = Some(shown);
        assert_eq!(hotkey_since(w.shown_at), Err("not_shown"));
    }

    /// The batch row's one press counts from the later of the newest request
    /// it lists and the approval view's last showing; never without a showing.
    #[test]
    fn a_batch_counts_from_the_view_being_shown() {
        let newest = Instant::now();
        assert_eq!(batch_since(newest, None), Err("not_shown"));
        let later = newest + Duration::from_millis(800);
        assert_eq!(batch_since(newest, Some(later)), Ok(later), "never earlier than the view");
        if let Some(earlier) = newest.checked_sub(Duration::from_millis(800)) {
            assert_eq!(batch_since(newest, Some(earlier)), Ok(newest), "nor than the newest request");
        }
    }

    fn waiting(kind: &'static str, level: Level, engine_level: Level) -> Waiting {
        let (tx, _rx) = mpsc::channel(1);
        Waiting {
            tx,
            level,
            engine_level,
            grantable: false,
            spent: Duration::ZERO,
            queued_at: Instant::now(),
            acked_at: None,
            shown_at: None,
            session: String::new(),
            tool: String::new(),
            target: String::new(),
            resolved: String::new(),
            kind,
            writes: false,
            payload: Value::Null,
        }
    }

    #[test]
    fn a_batch_takes_low_and_low_before_any_rule_only() {
        use Level::*;
        assert!(waiting("permission", Low, Low).batchable());
        assert!(!waiting("permission", Low, High).batchable(), "re-scored down by a rule");
        assert!(!waiting("permission", Low, Medium).batchable());
        assert!(!waiting("permission", Medium, Medium).batchable());
        assert!(!waiting("question", Low, Low).batchable());
        assert!(!waiting("plan", Low, Low).batchable());
    }

    #[test]
    fn a_batch_never_takes_a_file_write() {
        // The batch row shows a write's path, not what it writes (a LOW write
        // to tests/conftest.py may hold anything): it is allowed on its card.
        let mut write = waiting("permission", Level::Low, Level::Low);
        write.writes = true;
        assert!(!write.batchable());
    }

    #[test]
    fn a_card_is_on_screen_from_when_the_island_showed_it() {
        let mut w = waiting("permission", Level::Low, Level::Low);
        assert_eq!(w.on_screen_since(), w.queued_at, "a click that beats the ack");
        let acked = w.queued_at + Duration::from_millis(20);
        w.acked_at = Some(acked);
        assert_eq!(w.on_screen_since(), acked, "queued behind another card: the ack");
        let shown = acked + Duration::from_secs(4);
        w.shown_at = Some(shown);
        assert_eq!(w.on_screen_since(), shown);
    }

    fn answer_of(decision: &'static str) -> Reply {
        Reply::Decision(Answer { reply: "{}".into(), decision, by: "user", message: String::new() })
    }

    #[test]
    fn acknowledging_again_does_not_end_the_wait() {
        let runtime = tokio::runtime::Builder::new_current_thread().enable_time().build().unwrap();
        runtime.block_on(async {
            // A reloaded island puts its cards back and acknowledges them again.
            let (tx, mut rx) = mpsc::channel(4);
            for reply in [Reply::Ack, Reply::Ack, answer_of("deny")] {
                assert!(tx.try_send(reply).is_ok());
            }
            assert_eq!(wait_for_decision("t1", &mut rx, DECISION_TIMEOUT).await.map(|a| a.decision).ok(), Some("deny"));

            let (tx, mut rx) = mpsc::channel(4);
            for reply in [Reply::Ack, Reply::Ack, Reply::Decline(decline_reason("expired"))] {
                assert!(tx.try_send(reply).is_ok());
            }
            assert_eq!(wait_for_decision("t2", &mut rx, DECISION_TIMEOUT).await.err(), Some("timeout"));
        });
    }

    fn runtime() -> tokio::runtime::Runtime {
        tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap()
    }

    /// A relay that is still connected is waited on; once it hangs up the wait
    /// ends at once — before the island's moment to acknowledge is even over.
    async fn watches_the_relay(mut server: impl AsyncRead + Unpin, relay: impl Sized) {
        let (tx, mut rx) = mpsc::channel(4);
        assert!(tx.try_send(Reply::Ack).is_ok());
        let live =
            tokio::time::timeout(Duration::from_millis(300), wait_or_gone("w", &mut server, &mut rx, DECISION_TIMEOUT))
                .await;
        assert!(live.is_err(), "a relay that is still there is waited on");
        drop(relay);
        let gone =
            tokio::time::timeout(ACK_TIMEOUT / 2, wait_or_gone("w", &mut server, &mut rx, DECISION_TIMEOUT)).await;
        assert_eq!(gone.map(|outcome| outcome.err()), Ok(Some(GONE)));
    }

    #[test]
    fn a_relay_that_hangs_up_ends_the_wait_and_one_that_waits_does_not() {
        runtime().block_on(async {
            let (server, relay) = tokio::io::duplex(64);
            watches_the_relay(server, relay).await;

            // Whatever a relay that is still there sends is no hang-up.
            let (mut server, mut relay) = tokio::io::duplex(64);
            relay.write_all(b"more\n").await.unwrap();
            let (tx, mut rx) = mpsc::channel(4);
            assert!(tx.try_send(Reply::Ack).is_ok());
            let live = tokio::time::timeout(
                Duration::from_millis(200),
                wait_or_gone("w2", &mut server, &mut rx, DECISION_TIMEOUT),
            )
            .await;
            assert!(live.is_err());
            // An answer that is already there comes first, hang-up or not: it
            // was given, and goes on to be delivered or recorded as undelivered.
            drop(relay);
            assert!(tx.try_send(answer_of("allow")).is_ok());
            let outcome = wait_or_gone("w2", &mut server, &mut rx, DECISION_TIMEOUT).await;
            assert_eq!(outcome.map(|a| a.decision).ok(), Some("allow"));

            // The island's other words end the wait as before.
            let (mut server, _relay) = tokio::io::duplex(64);
            let (tx, mut rx) = mpsc::channel(4);
            assert!(tx.try_send(Reply::Decline("busy")).is_ok());
            assert_eq!(wait_or_gone("w3", &mut server, &mut rx, DECISION_TIMEOUT).await.err(), Some("busy"));
        });
    }

    #[cfg(unix)]
    #[test]
    fn a_relay_that_hangs_up_its_socket_ends_the_wait() {
        runtime().block_on(async {
            let (server, relay) = tokio::net::UnixStream::pair().unwrap();
            watches_the_relay(server, relay).await;
        });
    }

    #[cfg(windows)]
    #[test]
    fn a_relay_that_hangs_up_its_pipe_ends_the_wait() {
        use tokio::net::windows::named_pipe::ServerOptions;
        runtime().block_on(async {
            let name = format!(r"\\.\pipe\nobi-test-{}", next_id());
            let server = ServerOptions::new().first_pipe_instance(true).create(&name).unwrap();
            // Opened the way the relay opens it (hook/src/win.rs): a plain file.
            let relay = std::fs::OpenOptions::new().read(true).write(true).open(&name).unwrap();
            server.connect().await.unwrap();
            watches_the_relay(server, relay).await;
        });
    }

    #[test]
    fn an_acknowledgement_says_whether_the_request_still_waits() {
        let pending = Pending::default();
        let now = Instant::now();
        assert!(pending.ack("1-1", now).is_none(), "given up on, or over: the island drops the card");
        pending.0.lock().unwrap().insert("1-2".into(), waiting("permission", Level::Low, Level::Low));
        assert!(pending.ack("1-2", now).is_some());
        assert!(pending.ack("1-2", now + Duration::from_secs(1)).is_some(), "again, after a reload");
        assert_eq!(pending.0.lock().unwrap()["1-2"].acked_at, Some(now), "the first one counts");
    }

    #[test]
    fn an_expired_card_is_recorded_as_a_timeout() {
        assert_eq!(decline_reason("expired"), "timeout");
        assert_eq!(decline_reason("paused"), "paused");
        assert_eq!(decline_reason("busy"), "busy");
        assert_eq!(decline_reason("resolved"), "resolved");
        assert_eq!(decline_reason("terminal"), "terminal");
        assert_eq!(decline_reason("anything else"), "terminal");
    }

    #[test]
    fn a_reloaded_island_gets_every_waiting_card_back_in_order() {
        let mut first = waiting("permission", Level::Low, Level::High);
        first.payload = json!({ "request_id": "a", "risk": { "level": "low", "engineLevel": "high" } });
        let mut second = waiting("question", Level::Low, Level::Low);
        second.queued_at = first.queued_at + Duration::from_millis(5);
        second.payload = json!({ "request_id": "b" });
        first.acked_at = Some(first.queued_at + Duration::from_secs(10));
        let now = first.queued_at + Duration::from_secs(30);
        let map = HashMap::from([("b".to_string(), second), ("a".to_string(), first)]);
        let back = payloads(&map, now);
        assert_eq!(back.iter().map(|p| p["request_id"].clone()).collect::<Vec<_>>(), [json!("a"), json!("b")]);
        assert_eq!(back[0]["risk"]["engineLevel"], "high", "what the hook event carried");
        assert_eq!(back[0]["nobi_waited_ms"], 20_000, "counted from the ack, like the long wait");
        assert_eq!(back[1]["nobi_waited_ms"], 29_995, "never acknowledged: from its arrival");
        assert!(payloads(&HashMap::new(), now).is_empty());
    }

    #[test]
    fn an_answer_the_relay_never_got_is_recorded_as_such() {
        let mut e = Entry { id: "x".into(), message: DEFAULT_DENY.0.into(), ..Entry::default() };
        undelivered(&mut e, "deny", "");
        assert_eq!((e.decision.as_str(), e.by.as_str()), ("none", "undelivered"));
        assert!(!e.message.contains('('), "the stock reason adds nothing: {}", e.message);
        let mut e = Entry { id: "y".into(), message: "Use the safe script".into(), ..Entry::default() };
        undelivered(&mut e, "deny", "Cursor");
        assert!(e.message.ends_with("(Use the safe script)"), "{}", e.message);
        assert!(e.message.contains("Cursor") && !e.message.contains("Claude"), "{}", e.message);
        let mut e = Entry { id: "z".into(), ..Entry::default() };
        undelivered(&mut e, "allow", "Codex");
        assert_eq!(e.by, "undelivered");
        assert!(e.message.contains("Codex"), "{}", e.message);
    }

    #[test]
    fn an_undelivered_answer_names_the_agent_that_asked() {
        for allowed in [true, false] {
            for (agent, name, suffixed) in [
                ("Cursor", "Cursor", "Cursor'a"),
                ("Codex", "Codex", "Codex'e"),
                ("", "Claude Code", "Claude Code'a"),
                ("Claude Code", "Claude Code", "Claude Code'a"),
            ] {
                let (en, tr) = undelivered_text(agent, allowed);
                assert!(en.contains(&format!("{name} never got the answer")), "{en}");
                assert!(tr.contains(&format!("cevap {suffixed} ulaşmadı")), "{tr}");
                if name != "Claude Code" {
                    assert!(!en.contains("Claude") && !tr.contains("Claude"), "{en} / {tr}");
                }
                assert_eq!(en.starts_with("Allowed"), allowed);
                assert_eq!(tr.contains("izin verildi"), allowed);
            }
        }
    }

    #[test]
    fn folder_names() {
        assert_eq!(folder_name(r"C:\Users\dev\project\"), "project");
        assert_eq!(folder_name("/c/Users/dev/web"), "web");
        assert_eq!(folder_name(""), "");
    }

    fn holds(hold_ms: u32, hold_critical_ms: u32, input_guard: bool) -> crate::settings::Settings {
        crate::settings::Settings { hold_ms, hold_critical_ms, input_guard, ..crate::settings::Settings::default() }
    }

    #[test]
    fn a_hold_is_asked_for_by_level_and_always_checked() {
        use Level::*;
        let anchor = Some(Anchor { x: 10.0, y: 20.0, w: 80.0, h: 28.0 });
        let click = |ms: u64, guard: bool| Backing::Click { hold: Duration::from_millis(ms), guard, anchor };
        let off = holds(1500, 3000, false);
        // A hold is checked by the click guard even with the guard switched off.
        assert_eq!(backing_for(High, "click", &off, anchor), click(1500, true));
        assert_eq!(backing_for(Critical, "click", &off, anchor), click(3000, true));
        assert_eq!(backing_for(Medium, "click", &off, anchor), click(0, false));
        assert_eq!(backing_for(Low, "click", &off, anchor), click(0, false));
        let on = holds(1500, 3000, true);
        assert_eq!(backing_for(Low, "click", &on, anchor), click(0, true));
        assert_eq!(backing_for(Critical, "click", &on, anchor), click(3000, true));
        // The shortcut is backed by its own press (`resolve` lets it allow LOW only).
        assert_eq!(backing_for(Low, "hotkey", &on, anchor), Backing::Hotkey);
        assert_eq!(backing_for(High, "hotkey", &off, None), Backing::Hotkey);
    }

    #[test]
    fn dont_ask_again_holds_only_where_grants_count_and_never_above_medium() {
        use Level::*;
        assert!(grants(true, true, Low));
        assert!(grants(true, true, Medium));
        assert!(!grants(true, true, High));
        assert!(!grants(true, true, Critical));
        assert!(!grants(true, false, Medium), "the rules would not honour a grant");
        assert!(!grants(false, true, Low), "not asked for");
    }

    #[test]
    fn one_press_allows_each_listed_batchable_request_once() {
        use Level::*;
        let start = Instant::now();
        let at = |ms: u64| start + Duration::from_millis(ms);
        let mut map = HashMap::new();
        let low = |shown: u64| {
            let mut w = waiting("permission", Low, Low);
            w.shown_at = Some(at(shown));
            w
        };
        map.insert("a".to_string(), low(100));
        map.insert("f".to_string(), low(900));
        map.insert("b".to_string(), waiting("permission", Medium, Medium));
        map.insert("e".to_string(), waiting("permission", Low, High));
        map.insert("d".to_string(), waiting("question", Low, Low));
        let mut write = waiting("permission", Low, Low);
        write.writes = true;
        map.insert("c".to_string(), write);
        let mut front = waiting("permission", High, High);
        front.shown_at = Some(at(1200));
        map.insert("h".to_string(), front);
        let ids: Vec<String> = ["a", "b", "c", "d", "e", "f", "a", "gone"].map(String::from).to_vec();
        let (chosen, newest, view) = batch_of(&map, &ids);
        assert_eq!(chosen, ["a", "f"]);
        assert_eq!(newest, Some(at(900)), "the newest of those chosen");
        assert_eq!(view, Some(at(1200)), "the view was last shown with the front card");
        // Only the first 64 ids the island listed are read.
        let mut many: Vec<String> = (0..64).map(|i| format!("gone{i}")).collect();
        many.push("a".into());
        assert_eq!(batch_of(&map, &many), (Vec::new(), None, Some(at(1200))));
        assert_eq!(batch_of(&HashMap::new(), &ids), (Vec::new(), None, None));
    }
}
