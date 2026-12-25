//! `nobi mcp`: `notify` and `ask` as tools of an agent, over the Model Context Protocol on the standard streams.
//!
//! Two ages of that protocol are spoken. Until 2025-11-25 a client begins with `initialize` and says once who it
//! is; since 2026-07-28 every request says it, and `server/discover` stands where the greeting was.
//!
//! Each open question has a process of its own (`nobi-hook hold`), which holds the connection to the app for as
//! long as its input is open. Letting go of that input takes the question back from the island: when the agent
//! calls it off, and also when this server is gone, however it went. No thread here waits for the app in a way
//! that only a different trick on each system could end.

use std::collections::HashMap;
use std::io::{BufRead, Read, Write};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{mpsc, Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde_json::{json, Value};

use crate::say::{self, Came, Kind, Says, Why};
use crate::{clean_name, sender, table};

const NEW: &str = "2026-07-28";
/// Those that begin with `initialize`, the latest first.
const OLD: [&str; 4] = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
/// Longer than any call of these tools can sensibly be.
const MAX_LINE: usize = 1 << 20;

const PARSE_ERROR: i64 = -32700;
const INVALID_REQUEST: i64 = -32600;
const NO_SUCH_METHOD: i64 = -32601;
const INVALID_PARAMS: i64 = -32602;
const UNKNOWN_VERSION: i64 = -32022;

/// When a model should think of these at all: with many tools, this may be all that it sees of them at first.
const INSTRUCTIONS: &str = "Nobi reaches the user on their screen, outside this conversation. Use `ask` when you \
need a decision to go on and the user may be looking elsewhere, and `notify` when something they wait for is done.";

/// Questions that wait for their answer, by the id of the request: letting go of one takes it from the island.
type Open = Arc<Mutex<HashMap<String, ChildStdin>>>;

fn locked(open: &Open) -> MutexGuard<'_, HashMap<String, ChildStdin>> {
    open.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Serves the agent until it closes the input. `from`: a name to use instead of the one the agent gives itself.
pub fn serve(from: &str) {
    let mut server = Server { from: clean_name(from, sender::MAX_NAME), client: String::new(), open: Open::default() };
    let mut input = std::io::stdin().lock();
    let mut line = Vec::new();
    loop {
        line.clear();
        match (&mut input).take(MAX_LINE as u64 + 1).read_until(b'\n', &mut line) {
            Ok(0) | Err(_) => return,
            Ok(_) if line.len() > MAX_LINE => return print(&failed(&Value::Null, INVALID_REQUEST, "too long")),
            Ok(_) => {}
        }
        if line.trim_ascii().is_empty() {
            continue;
        }
        let reply = match serde_json::from_slice::<Value>(&line) {
            Ok(message) => server.reply(&message),
            Err(_) => Some(failed(&Value::Null, PARSE_ERROR, "not JSON")),
        };
        if let Some(reply) = reply {
            print(&reply);
        }
    }
}

/// One line, whole, whichever thread has it.
fn print(message: &Value) {
    let mut out = std::io::stdout().lock();
    let _ = out.write_all(format!("{message}\n").as_bytes()).and_then(|()| out.flush());
}

fn failed(id: &Value, code: i64, message: &str) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
}

struct Server {
    from: String,
    /// Who greeted, for the clients that say it once.
    client: String,
    open: Open,
}

impl Server {
    /// The answer to a message, if it has one now: a call answers by itself once it is through.
    fn reply(&mut self, message: &Value) -> Option<Value> {
        let Some(method) = message["method"].as_str() else {
            // An answer to something we never ask, or no message at all.
            let is_answer = message.get("result").or_else(|| message.get("error")).is_some();
            return (!is_answer).then(|| failed(&Value::Null, INVALID_REQUEST, "no method"));
        };
        let params = &message["params"];
        let Some(id) = message.get("id") else {
            if method == "notifications/cancelled" {
                locked(&self.open).remove(&params["requestId"].to_string());
            }
            return None;
        };
        let version = params["_meta"]["io.modelcontextprotocol/protocolVersion"].as_str();
        if let Some(asked) = version.filter(|asked| *asked != NEW) {
            let mut no = failed(id, UNKNOWN_VERSION, "Unsupported protocol version");
            no["error"]["data"] = json!({ "supported": [NEW], "requested": asked });
            return Some(no);
        }
        let is_new = version.is_some();
        let result = match method {
            "initialize" => {
                self.client = client(&params["clientInfo"]);
                let asked = params["protocolVersion"].as_str().unwrap_or_default();
                let agreed = OLD.iter().find(|known| **known == asked).unwrap_or(&OLD[0]);
                json!({
                    "protocolVersion": agreed, "capabilities": { "tools": {} }, "serverInfo": us(),
                    "instructions": INSTRUCTIONS,
                })
            }
            "server/discover" => {
                json!({ "supportedVersions": [NEW], "capabilities": { "tools": {} }, "instructions": INSTRUCTIONS })
            }
            "ping" => json!({}),
            "tools/list" => json!({ "tools": tools() }),
            "tools/call" => {
                let from = client(&params["_meta"]["io.modelcontextprotocol/clientInfo"]);
                let from = [&self.from, &from, &self.client].into_iter().find(|name| !name.is_empty());
                let says = match call(&params["name"], &params["arguments"]) {
                    Ok(Ok(says)) => Says { from: from.cloned().unwrap_or_default(), ..says },
                    // What is wrong with it the model is to read, so that it can put it right.
                    Ok(Err(why)) => return Some(answered(id, said(&why, true), is_new)),
                    Err(unknown) => return Some(failed(id, INVALID_PARAMS, &unknown)),
                };
                self.carry_out(id.clone(), says, params["_meta"]["progressToken"].clone(), is_new);
                return None;
            }
            _ => return Some(failed(id, NO_SUCH_METHOD, "Method not found")),
        };
        Some(answered(id, result, is_new))
    }

    /// Says it on a thread of its own, which answers the call.
    fn carry_out(&self, id: Value, says: Says, token: Value, is_new: bool) {
        let key = id.to_string();
        let held = if says.kind == Kind::Ask { hold(&says) } else { None };
        let (lines, child) = match held {
            Some((lines, input, child)) => {
                locked(&self.open).insert(key.clone(), input);
                (Some(lines), Some(child))
            }
            None => (None, None),
        };
        let open = self.open.clone();
        std::thread::spawn(move || {
            let came = match &lines {
                Some(lines) => say::hear(lines, &says, |waited| {
                    if !token.is_null() {
                        print(&still(&token, waited, says.within));
                    }
                }),
                None if says.kind == Kind::Ask => Came::NotThere(Why::NotRunning),
                None => say::say(&says),
            };
            // One that was called off has nobody left who waits for its answer.
            let is_wanted = lines.is_none() || locked(&open).remove(&key).is_some();
            if is_wanted {
                print(&answered(&id, told(&came, &says), is_new));
            }
            if let Some(mut child) = child {
                let _ = child.wait();
            }
        });
    }
}

/// Has a process of its own hold the question: what the app says of it, the input that keeps it, and the process.
fn hold(says: &Says) -> Option<(mpsc::Receiver<String>, ChildStdin, Child)> {
    let mut command = Command::new(this_program()?);
    command.arg(HOLD).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // CREATE_NO_WINDOW: an agent without a console would see one flash up.
        command.creation_flags(0x0800_0000);
    }
    let mut child = command.spawn().ok()?;
    let mut input = child.stdin.take()?;
    let output = child.stdout.take()?;
    input.write_all(format!("{}\n", says.told()).as_bytes()).and_then(|()| input.flush()).ok()?;
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let lines = std::io::BufReader::new(output).lines().map_while(Result::ok);
        lines.take_while(|line| tx.send(line.clone()).is_ok()).for_each(drop);
    });
    Some((rx, input, child))
}

/// This program, for as long as the agent runs. An update puts a new one in its place meanwhile: Linux then knows
/// no path to the old one any more, but still starts it by this name; elsewhere the new one is started, so the two
/// have to understand each other.
fn this_program() -> Option<std::path::PathBuf> {
    if cfg!(target_os = "linux") {
        return Some("/proc/self/exe".into());
    }
    std::env::current_exe().ok()
}

/// The word this program starts itself with, for nobody else to use.
pub const HOLD: &str = "hold";

/// `nobi-hook hold`: asks the question on the first line of its input and prints what the app says of it, for as long
/// as somebody keeps the input open. What goes to the app is made here: an event of somebody's session would pass for
/// one that its agent sent.
pub fn hold_one() {
    let mut line = String::new();
    let mut input = std::io::stdin().lock();
    if (&mut input).take(MAX_LINE as u64).read_line(&mut line).is_err() {
        return;
    }
    drop(input);
    let Some(says) = serde_json::from_str(&line).ok().and_then(|told| Says::question(&told)) else { return };
    std::thread::spawn(|| {
        let _ = std::io::copy(&mut std::io::stdin().lock(), &mut std::io::sink());
        std::process::exit(0);
    });
    if let Some(pipe) = crate::os::connect() {
        crate::converse(pipe, &says.frame(), |line| {
            let mut out = std::io::stdout().lock();
            out.write_all(format!("{line}\n").as_bytes()).and_then(|()| out.flush()).is_ok()
        });
    }
}

/// The result of a request, in the words of its age.
fn answered(id: &Value, mut result: Value, is_new: bool) -> Value {
    if is_new {
        result["resultType"] = json!("complete");
        result["_meta"] = json!({ "io.modelcontextprotocol/serverInfo": us() });
        if result.get("tools").or_else(|| result.get("supportedVersions")).is_some() {
            // They are the same for as long as this version of the program is.
            result["ttlMs"] = json!(60 * 60 * 1000);
            result["cacheScope"] = json!("public");
        }
    }
    json!({ "jsonrpc": "2.0", "id": id, "result": result })
}

/// That a question still waits, for clients that give up on a call which says nothing for long.
fn still(token: &Value, waited: Duration, within: Duration) -> Value {
    let params = json!({
        "progressToken": token, "progress": waited.as_secs(), "total": within.as_secs(),
        "message": "The question is on the user's screen",
    });
    json!({ "jsonrpc": "2.0", "method": "notifications/progress", "params": params })
}

fn us() -> Value {
    json!({ "name": "nobi", "title": "Nobi", "version": env!("CARGO_PKG_VERSION") })
}

/// The agent's name for its user, from what it says of itself: `codex-mcp-client` is Codex.
fn client(info: &Value) -> String {
    let name = info["name"].as_str().unwrap_or_default();
    let lower = name.to_lowercase();
    let its = |tag: &str| lower.strip_prefix(tag).is_some_and(|rest| rest.is_empty() || rest.starts_with(['-', ' ']));
    let agent = table::ROWS.iter().find(|row| its(row.tag)).and_then(|row| table::called(row.tag));
    // The app of that name is no agent.
    let known = if its("claude-ai") { Some("Claude") } else { agent };
    clean_name(known.or_else(|| info["title"].as_str()).unwrap_or(name), sender::MAX_NAME)
}

fn tools() -> Value {
    let short = |what: &str, most: usize| json!({ "type": "string", "description": what, "maxLength": most });
    json!([
        {
            "name": "ask",
            "title": "Ask the user",
            "description": "Asks the user a question on their screen, outside this conversation, and waits for the \
                answer. For a decision you need to go on, when they may be looking at something else. Without \
                `options` and `text` it is a yes or no question.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "question": short("The question, on one line.", say::MAX_TITLE),
                    "details": short("What the user has to know to decide, in plain text.", say::MAX_BODY),
                    "options": {
                        "type": "array", "items": short("An answer to pick, in a few words.", say::MAX_OPTION),
                        "maxItems": say::MOST_OPTIONS, "description": "The answers to pick from.",
                    },
                    "text": { "type": "boolean", "description": "Whether the user may write an answer." },
                    "timeout_seconds": {
                        "type": "integer", "minimum": 1, "maximum": say::MOST_PATIENCE.as_secs(),
                        "description": "How long to wait. Without it, ten minutes.",
                    },
                },
                "required": ["question"],
            },
            "annotations": { "title": "Ask the user", "readOnlyHint": true, "openWorldHint": false },
        },
        {
            "name": "notify",
            "title": "Tell the user",
            "description": "Puts one line on the user's screen, outside this conversation. For something they wait \
                for: that a long task is done, or why it can't go on.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "title": short("What happened, on one line.", say::MAX_TITLE),
                    "details": short("More about it, in plain text.", say::MAX_BODY),
                },
                "required": ["title"],
            },
            "annotations": { "title": "Tell the user", "readOnlyHint": true, "openWorldHint": false },
        },
    ])
}

/// What a call is to say. The outer error: there is no such tool; the inner one: what is wrong with its arguments.
fn call(name: &Value, arguments: &Value) -> Result<Result<Says, String>, String> {
    let (kind, title) = match name.as_str() {
        Some("ask") => (Kind::Ask, "question"),
        Some("notify") => (Kind::Notify, "title"),
        other => return Err(format!("Unknown tool: {}", clean_name(other.unwrap_or_default(), 60))),
    };
    Ok(arguments_of(kind, title, arguments))
}

fn arguments_of(kind: Kind, title: &str, arguments: &Value) -> Result<Says, String> {
    let text = |key: &str| match &arguments[key] {
        Value::Null => Ok(""),
        Value::String(text) => Ok(text.as_str()),
        _ => Err(format!("{key} must be a string")),
    };
    let mut says = Says::new(kind, text(title)?, text("details")?);
    if says.is_empty() {
        return Err(format!("{title} is missing"));
    }
    if kind != Kind::Ask {
        return Ok(says);
    }
    if let Some(options) = arguments.get("options").filter(|options| !options.is_null()) {
        let all = options.as_array().and_then(|all| all.iter().map(|one| one.as_str().map(String::from)).collect());
        says.options = all.ok_or("options must be a list of strings")?;
        say::options(&says.options).map_err(|why| format!("options: {why}"))?;
    }
    says.text = arguments["text"] == true;
    if let Some(seconds) = arguments.get("timeout_seconds").filter(|seconds| !seconds.is_null()) {
        let seconds = seconds.as_f64().filter(|seconds| (1.0..=say::MOST_PATIENCE.as_secs_f64()).contains(seconds));
        says.within = Duration::from_secs(seconds.ok_or("timeout_seconds must be from 1 to 86400")? as u64);
    }
    Ok(says)
}

fn said(text: &str, is_error: bool) -> Value {
    let mut result = json!({ "content": [{ "type": "text", "text": text }] });
    if is_error {
        result["isError"] = json!(true);
    }
    result
}

/// What came of a call, as the model reads it.
fn told(came: &Came, says: &Says) -> Value {
    match came {
        Came::Sent => said("It is on the user's screen.", false),
        Came::Yes => said("The user answered: yes", false),
        Came::No => said("The user answered: no", false),
        Came::Picked(option) => said(&format!("The user picked: {option}"), false),
        Came::Wrote(text) => said(&format!("The user wrote: {text}"), false),
        Came::Closed => said("The user put the question away without an answer.", false),
        Came::TimeOver => said(&format!("The user didn't answer within {}.", say::span(says.within)), false),
        Came::NotThere(why) => {
            let why = match why {
                Why::NotRunning => "Nobi isn't running",
                Why::Paused => "Nobi is paused",
                Why::TooMany => "Nobi has been told too much at once",
            };
            said(&format!("{why}, so the user hasn't seen this. Go on in the conversation instead."), true)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn server() -> Server {
        Server { from: String::new(), client: String::new(), open: Open::default() }
    }

    fn request(method: &str, params: Value) -> Value {
        json!({ "jsonrpc": "2.0", "id": 7, "method": method, "params": params })
    }

    /// A request of the new age, which says in itself who asks.
    fn new(method: &str, mut params: Value) -> Value {
        params["_meta"] = json!({
            "io.modelcontextprotocol/protocolVersion": NEW,
            "io.modelcontextprotocol/clientInfo": { "name": "goose", "version": "1" },
            "io.modelcontextprotocol/clientCapabilities": {},
        });
        request(method, params)
    }

    #[test]
    fn a_client_of_the_old_age_is_greeted_and_told_the_tools() {
        let mut server = server();
        for (asked, agreed) in [("2025-06-18", "2025-06-18"), ("2024-11-05", "2024-11-05"), ("2031-01-01", OLD[0])] {
            let hello =
                json!({ "protocolVersion": asked, "capabilities": {}, "clientInfo": { "name": "claude-code" } });
            let reply = server.reply(&request("initialize", hello)).unwrap();
            assert_eq!((&reply["id"], &reply["jsonrpc"]), (&json!(7), &json!("2.0")));
            assert_eq!(reply["result"]["protocolVersion"], agreed);
            assert_eq!(reply["result"]["serverInfo"]["name"], "nobi");
            assert!(reply["result"].get("resultType").is_none(), "a word of the new age");
        }
        assert_eq!(server.client, "Claude Code");
        assert!(server.reply(&json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })).is_none());
        let tools = server.reply(&request("tools/list", json!({}))).unwrap();
        let names: Vec<&str> =
            tools["result"]["tools"].as_array().unwrap().iter().filter_map(|t| t["name"].as_str()).collect();
        assert_eq!(names, ["ask", "notify"]);
        assert_eq!(server.reply(&request("ping", json!({}))).unwrap()["result"], json!({}));
    }

    #[test]
    fn a_client_of_the_new_age_needs_no_greeting() {
        let mut server = server();
        let found = server.reply(&new("server/discover", json!({}))).unwrap();
        assert_eq!(found["result"]["supportedVersions"], json!([NEW]));
        for (method, reply) in [("discover", found), ("list", server.reply(&new("tools/list", json!({}))).unwrap())] {
            let result = &reply["result"];
            assert_eq!(
                (&result["resultType"], &result["cacheScope"]),
                (&json!("complete"), &json!("public")),
                "{method}"
            );
            assert!(result["ttlMs"].is_u64());
            assert_eq!(result["_meta"]["io.modelcontextprotocol/serverInfo"]["name"], "nobi");
        }
        let mut other = new("tools/list", json!({}));
        other["params"]["_meta"]["io.modelcontextprotocol/protocolVersion"] = json!("2030-01-01");
        let no = server.reply(&other).unwrap();
        assert_eq!(no["error"]["code"], UNKNOWN_VERSION);
        assert_eq!(no["error"]["data"], json!({ "supported": [NEW], "requested": "2030-01-01" }));
    }

    #[test]
    fn what_is_no_request_of_ours_gets_the_answer_the_protocol_has_for_it() {
        let mut server = server();
        let code = |reply: Option<Value>| reply.unwrap()["error"]["code"].as_i64().unwrap();
        assert_eq!(code(server.reply(&request("resources/list", json!({})))), NO_SUCH_METHOD);
        assert_eq!(
            code(server.reply(&request("tools/call", json!({ "name": "run", "arguments": {} })))),
            INVALID_PARAMS
        );
        assert_eq!(code(server.reply(&json!([{ "id": 1 }]))), INVALID_REQUEST);
        assert!(server.reply(&json!({ "jsonrpc": "2.0", "id": 1, "result": {} })).is_none());
        assert!(server
            .reply(&json!({ "jsonrpc": "2.0", "method": "notifications/cancelled", "params": {} }))
            .is_none());
        // Wrong arguments the model reads, and can put right.
        let reply = server.reply(&request("tools/call", json!({ "name": "ask", "arguments": {} }))).unwrap();
        assert_eq!(reply["result"]["isError"], true);
        assert_eq!(reply["result"]["content"][0]["text"], "question is missing");
    }

    #[test]
    fn a_call_becomes_what_the_command_line_would_say() {
        let of = |name: &str, arguments: Value| call(&json!(name), &arguments).unwrap();
        let asked = of(
            "ask",
            json!({ "question": "Which\nregion?", "details": "a\nb", "options": ["eu", "us"], "text": true, "timeout_seconds": 90 }),
        )
        .unwrap();
        assert_eq!((asked.kind, asked.title.as_str(), asked.body.as_str()), (Kind::Ask, "Which region?", "a\nb"));
        assert_eq!((asked.options.len(), asked.text, asked.within), (2, true, Duration::from_secs(90)));
        let plain = of("ask", json!({ "question": "Sure?", "options": null, "details": null })).unwrap();
        assert_eq!((plain.options.len(), plain.text, plain.within), (0, false, say::PATIENCE));
        assert_eq!(of("notify", json!({ "title": "Done", "options": ["x"] })).unwrap().options.len(), 0);
        for (arguments, why) in [
            (json!({ "question": 4 }), "question must be a string"),
            (json!({ "question": "x", "options": "a" }), "options must be a list of strings"),
            (json!({ "question": "x", "options": ["a", 1] }), "options must be a list of strings"),
            (json!({ "question": "x", "options": ["a", "a"] }), "options: a is there twice"),
            (json!({ "question": "x", "timeout_seconds": 0 }), "timeout_seconds must be from 1 to 86400"),
            (json!({ "question": "x", "timeout_seconds": "9" }), "timeout_seconds must be from 1 to 86400"),
        ] {
            assert_eq!(of("ask", arguments).unwrap_err(), why);
        }
    }

    #[test]
    fn the_agent_stands_there_under_the_name_its_user_knows() {
        let name = |info: Value| client(&info);
        assert_eq!(name(json!({ "name": "claude-code", "version": "2" })), "Claude Code");
        assert_eq!(name(json!({ "name": "codex-mcp-client", "title": "Codex CLI" })), "Codex");
        assert_eq!(name(json!({ "name": "gemini-cli-mcp-client" })), "Gemini");
        assert_eq!(name(json!({ "name": "claude-ai" })), "Claude");
        assert_eq!(name(json!({ "name": "pipeline" })), "pipeline", "which isn't Pi");
        assert_eq!(name(json!({ "name": "zed", "title": "Zed\u{202E} Editor" })), "Zed Editor");
        assert_eq!(name(json!({ "name": "mytool" })), "mytool");
        assert_eq!(name(json!(null)), "");
    }

    #[test]
    fn the_model_reads_what_came_of_it_and_only_a_question_nobody_saw_is_an_error() {
        let says = Says::new(Kind::Ask, "Where to?", "");
        let read = |came: Came| {
            let told = told(&came, &says);
            (told["content"][0]["text"].as_str().unwrap().to_string(), told["isError"] == true)
        };
        assert_eq!(read(Came::Picked("Staging".into())), ("The user picked: Staging".into(), false));
        assert_eq!(read(Came::No), ("The user answered: no".into(), false));
        assert_eq!(read(Came::TimeOver), ("The user didn't answer within 10m.".into(), false));
        let (text, is_error) = read(Came::NotThere(Why::Paused));
        assert!(is_error && text.starts_with("Nobi is paused, so the user hasn't seen this"), "{text}");
    }
}
