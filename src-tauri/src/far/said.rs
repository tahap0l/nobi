//! What an event from another machine may say, and what is made of it here.
//!
//! On this computer an event comes from our own relay, run by the user's own agent, and names real things: its folder is
//! looked into, its processes are brought to the front. None of that holds for a line from another machine. Whoever owns
//! it could name a folder of ours, a window of ours, or a level, a grant, an answer that only Nobi gives.
//!
//! So nothing is passed on. A new event is made, of the fields in `FIELDS` and no other, each of them what it has to be
//! or not there at all. The session's number and every folder in it get a name that means nothing on this computer
//! (`machine.rs`). The folder as that machine knows it goes beside it, for the engine alone.

use serde_json::{json, Map, Value};

use super::machine::Machine;

/// An event of an agent on another machine, as Nobi takes it.
#[derive(Debug, PartialEq)]
pub struct Said {
    /// For everything that handles events here. `nobi_far` says whose it is: the one thing in it that the island draws
    /// the machine's name from.
    pub payload: Value,
    /// The folder as that machine has it, for the engine. On this computer it names nothing, or something else.
    pub folder: String,
}

/// The events there are, in Claude Code's words. Not among them: how full the plan is (it is the user's own, and this
/// computer knows), what scripts say (`nobi notify`), and whoever waits to pass the user's words on.
const EVENTS: &[&str] = &[
    "SessionStart",
    "SessionEnd",
    "UserPromptSubmit",
    "PreToolUse",
    "PostToolUse",
    "PostToolUseFailure",
    "PermissionRequest",
    "Notification",
    "Stop",
    "StopFailure",
    "SubagentStart",
    "SubagentStop",
    "PreCompact",
    "PostCompact",
    "Interrupt",
    "PostModelRequest",
];
/// Those about a call: without its tool there is nothing to judge.
const OF_A_CALL: &[&str] = &["PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest"];

/// Longest string of a field that is only shown, and of one the user decides by, in bytes: as the relay cuts them
/// (`MAX_FIELD_LEN` and `MAX_APPROVAL_FIELD_LEN` in hook/src/main.rs).
const SHOWN: usize = 2_000;
const DECIDED: usize = 64 * 1024;
/// The agent's last words, and a diff, which the relay adds after the cut.
const ANSWER: usize = 16 * 1024;
const DIFF: usize = 12_000;
const MOST_CHANGES: usize = 100;
const MOST_TASKS: usize = 32;

/// What goes into the making of one.
struct Making<'a> {
    at: &'a Machine,
    folder: &'a str,
    /// Longest string of a call's input.
    most: usize,
    /// Something the user decides by had to be cut.
    cut: bool,
}

/// What a field's value has to be. None: it is something else, and the event goes on without it.
type Takes = fn(Value, &mut Making) -> Option<Value>;

const FIELDS: &[(&str, Takes)] = &[
    // What the agents say.
    ("agent_name", word::<40>),
    ("tool_name", word::<256>),
    ("tool_input", input),
    ("tool_use_id", word::<256>),
    ("permission_mode", word::<40>),
    ("entrypoint", word::<60>),
    ("agent_id", word::<256>),
    ("agent_type", word::<256>),
    ("prompt", text::<SHOWN>),
    ("prompt_id", word::<256>),
    ("message", text::<SHOWN>),
    ("notification_type", word::<60>),
    ("source", word::<40>),
    ("trigger", word::<40>),
    ("status", word::<40>),
    ("error", text::<SHOWN>),
    ("last_assistant_message", text::<SHOWN>),
    ("is_interrupt", flag),
    ("background_tasks", tasks),
    // What the relay adds.
    ("nobi_agent", word::<40>),
    ("nobi_check", flag),
    ("nobi_via", via),
    ("nobi_can_ask", flag),
    ("nobi_truncated", flag),
    ("nobi_unreadable", flag),
    ("nobi_failed", flag),
    ("nobi_same", word::<64>),
    ("nobi_tests", counts),
    ("nobi_trap", trap),
    ("nobi_title", word::<480>),
    ("nobi_root", folder),
    ("nobi_first", word::<256>),
    ("nobi_branch", word::<320>),
    ("nobi_tree", tree),
    ("nobi_answer", answer),
    ("nobi_changes", changes),
    ("nobi_task", word::<64>),
];

/// Makes the event of what a relay on `at` says. None: it is no event of an agent's, and nobody hears of it; the relay
/// gets no word, and the agent goes on as it would without Nobi.
pub fn said(line: &[u8], at: &Machine) -> Option<Said> {
    let Value::Object(mut raw) = serde_json::from_slice(line).ok()? else { return None };
    let name = raw.remove("hook_event_name")?;
    let event = *EVENTS.iter().find(|event| name == **event)?;
    let session = raw.remove("session_id").filter(|id| is_word(id, 512))?;
    let session = session.as_str().filter(|id| !id.is_empty())?;
    let real = raw.remove("cwd").filter(is_path);
    let real = real.as_ref().and_then(Value::as_str).unwrap_or_default();

    // As much as the relay itself lets through where somebody decides by it.
    let waits = raw.get("nobi_check").and_then(Value::as_bool) == Some(true);
    let decides = event == "PermissionRequest" || (event == "PreToolUse" && waits);
    let mut making = Making { at, folder: real, most: if decides { DECIDED } else { SHOWN }, cut: false };
    let mut event_of_ours = Map::new();
    event_of_ours.insert("hook_event_name".into(), event.into());
    event_of_ours.insert("session_id".into(), at.session(session).into());
    if !real.is_empty() {
        event_of_ours.insert("cwd".into(), at.place(real).into());
    }
    for (key, takes) in FIELDS {
        if let Some(value) = raw.remove(*key).and_then(|value| takes(value, &mut making)) {
            event_of_ours.insert((*key).into(), value);
        }
    }
    if OF_A_CALL.contains(&event) && event_of_ours.get("tool_name").and_then(Value::as_str).is_none_or(str::is_empty) {
        return None;
    }
    if making.cut && decides {
        event_of_ours.insert("nobi_truncated".into(), true.into());
    }
    event_of_ours.insert("nobi_far".into(), json!({ "kind": at.kind.word(), "name": at.name }));
    Some(Said { payload: event_of_ours.into(), folder: real.to_string() })
}

/// One line without anything that moves the cursor or rings. Longer or otherwise it is no name, and isn't cut to one.
fn is_word(value: &Value, most: usize) -> bool {
    value.as_str().is_some_and(|text| text.len() <= most && !text.chars().any(char::is_control))
}

fn is_path(value: &Value) -> bool {
    is_word(value, 4_096) && value.as_str().is_some_and(|path| path.starts_with('/'))
}

/// Cuts every string in it to `most` bytes, as the relay does. Whether there was anything to cut.
fn shorten(value: &mut Value, most: usize) -> bool {
    match value {
        Value::String(text) if text.len() > most => {
            let end = (0..=most).rev().find(|end| text.is_char_boundary(*end)).unwrap_or_default();
            text.truncate(end);
            text.push('…');
            true
        }
        Value::Array(items) => items.iter_mut().fold(false, |cut, item| shorten(item, most) | cut),
        Value::Object(fields) => fields.values_mut().fold(false, |cut, item| shorten(item, most) | cut),
        _ => false,
    }
}

fn word<const MOST: usize>(value: Value, _: &mut Making) -> Option<Value> {
    is_word(&value, MOST).then_some(value)
}

fn text<const MOST: usize>(mut value: Value, _: &mut Making) -> Option<Value> {
    shorten(&mut value, MOST);
    value.is_string().then_some(value)
}

fn flag(value: Value, _: &mut Making) -> Option<Value> {
    value.is_boolean().then_some(value)
}

/// What the call is handed. It stands there as it came: its paths are that machine's, and the engine reads them so.
fn input(mut value: Value, making: &mut Making) -> Option<Value> {
    making.cut |= shorten(&mut value, making.most);
    Some(value)
}

/// The one way a request can have come other than as one (`desktop_gate` in the relay).
fn via(value: Value, _: &mut Making) -> Option<Value> {
    (value == "PreToolUse").then_some(value)
}

fn folder(value: Value, making: &mut Making) -> Option<Value> {
    is_path(&value).then(|| making.at.place(value.as_str().unwrap_or_default()).into())
}

/// A file of a change. One without a beginning lies in the session's folder.
fn file(value: &Value, making: &Making) -> Option<Value> {
    let path = value.as_str().filter(|path| is_word(value, 4_096) && !path.is_empty())?;
    if path.starts_with('/') {
        return Some(making.at.place(path).into());
    }
    let folder = making.folder.trim_end_matches('/');
    (!making.folder.is_empty()).then(|| making.at.place(&format!("{folder}/{path}")).into())
}

/// The fields of `value` that are what they have to be, and only those.
fn only(mut value: Value, fields: &[(&str, Takes)], making: &mut Making) -> Map<String, Value> {
    let Some(raw) = value.as_object_mut() else { return Map::new() };
    let mut made = Map::new();
    for (key, takes) in fields {
        if let Some(value) = raw.remove(*key).and_then(|value| takes(value, making)) {
            made.insert((*key).into(), value);
        }
    }
    made
}

/// Like `only`, and all of them have to be there.
fn whole(value: Value, fields: &[(&str, Takes)], making: &mut Making) -> Option<Value> {
    let made = only(value, fields, making);
    (made.len() == fields.len()).then(|| made.into())
}

fn each(value: Value, most: usize, mut one: impl FnMut(Value) -> Option<Value>) -> Option<Value> {
    let Value::Array(items) = value else { return None };
    Some(items.into_iter().take(most).filter_map(&mut one).collect())
}

/// What an agent still has at work.
fn tasks(value: Value, making: &mut Making) -> Option<Value> {
    const TASK: &[(&str, Takes)] = &[
        ("id", word::<256>),
        ("type", word::<60>),
        ("status", word::<60>),
        ("command", text::<SHOWN>),
        ("description", text::<SHOWN>),
    ];
    each(value, MOST_TASKS, |task| Some(only(task, TASK, making)).filter(|task| !task.is_empty()).map(Value::Object))
}

/// So many of something: nobody runs a hundred million tests.
fn number(value: Value, _: &mut Making) -> Option<Value> {
    value.as_u64().is_some_and(|n| n < 100_000_000).then_some(value)
}

fn counts(value: Value, making: &mut Making) -> Option<Value> {
    whole(value, &[("passed", number), ("failed", number), ("skipped", number)], making)
}

fn trap(value: Value, making: &mut Making) -> Option<Value> {
    whole(value, &[("kind", word::<40>), ("excerpt", text::<SHOWN>)], making)
}

fn tree(value: Value, making: &mut Making) -> Option<Value> {
    whole(value, &[("of", word::<320>), ("name", word::<320>)], making)
}

fn answer(value: Value, making: &mut Making) -> Option<Value> {
    whole(value, &[("text", text::<ANSWER>), ("cut", flag)], making)
}

fn changes(value: Value, making: &mut Making) -> Option<Value> {
    const CHANGE: &[(&str, Takes)] =
        &[("added", number), ("removed", number), ("created", flag), ("diff", text::<DIFF>), ("cut", flag)];
    // What the relay lets a whole patch have.
    let mut room = DIFF * 2;
    each(value, MOST_CHANGES, |change| {
        let file = file(&change["file"], making)?;
        let gone = change["gone"] == true;
        let mut change = whole(change, CHANGE, making)?;
        if change["diff"].as_str().is_some_and(|diff| diff.len() > room) {
            (change["diff"], change["cut"]) = ("".into(), true.into());
        }
        room -= change["diff"].as_str().map_or(0, str::len);
        change["file"] = file;
        if gone {
            change["gone"] = true.into();
        }
        Some(change)
    })
}

#[cfg(test)]
mod tests {
    use super::super::machine::Kind;
    use super::*;

    fn prod() -> Machine {
        Machine::new(Kind::Ssh, "prod").unwrap()
    }

    fn of(event: &Value) -> Option<Said> {
        said(event.to_string().as_bytes(), &prod())
    }

    /// A request like any, with `more` in it.
    fn request(more: Value) -> Value {
        let mut event = json!({
            "hook_event_name": "PermissionRequest", "session_id": "s-1", "cwd": "/srv/shop",
            "tool_name": "Bash", "tool_input": { "command": "rm -rf src" }
        });
        let fields = event.as_object_mut().unwrap();
        fields.extend(more.as_object().unwrap().clone());
        event
    }

    #[test]
    fn a_request_gets_names_that_mean_nothing_here() {
        let said = of(&request(json!({ "nobi_root": "/srv", "permission_mode": "default" }))).unwrap();
        assert_eq!(
            said.payload,
            json!({
                "hook_event_name": "PermissionRequest",
                "session_id": "ssh://prod#s-1",
                "cwd": "ssh://prod/srv/shop",
                "tool_name": "Bash",
                "tool_input": { "command": "rm -rf src" },
                "permission_mode": "default",
                "nobi_root": "ssh://prod/srv",
                "nobi_far": { "kind": "ssh", "name": "prod" }
            })
        );
        assert_eq!(said.folder, "/srv/shop", "for the engine");
        // One that is called like a session or a folder here is still that machine's.
        let said = of(&request(json!({ "session_id": "ssh://other#s-2", "cwd": "/home/ada/shop" }))).unwrap();
        assert_eq!(said.payload["session_id"], "ssh://prod#ssh://other#s-2");
        assert_eq!(said.payload["cwd"], "ssh://prod/home/ada/shop");
    }

    /// Everything that only Nobi says, or that names something on this computer.
    #[test]
    fn what_only_nobi_says_never_comes_in() {
        let ours = [
            "request_id",
            "risk",
            "rule_note",
            "policy",
            "grantable",
            "nobi_level",
            "nobi_crossed",
            "nobi_unasked",
            "nobi_deleted",
            "nobi_undo",
            "nobi_writes",
            "nobi_told",
            "nobi_goes_on",
            "nobi_stopped",
            "nobi_unread",
            "nobi_wary",
            "nobi_seen",
            "nobi_screen",
            "nobi_here_only",
            "nobi_may_edit",
            "nobi_practice",
            "nobi_quiet",
            "nobi_kind",
            "nobi_waited_ms",
            "nobi_spent_ms",
            // Its processes, its terminal, its files: on this computer those are somebody else's.
            "nobi_parents",
            "nobi_place",
            "nobi_pulse",
            "term_program",
            "wt_session",
            "vscode_pid",
            "transcript_path",
            // The plan is the user's, and this computer knows how full it is.
            "nobi_usage",
            "nobi_limit",
            "five_hour",
            "seven_day",
            "model",
            "context_used",
            "cost_usd",
            "anything_else",
        ];
        for key in ours {
            for value in [json!(true), json!("x"), json!([{ "pid": 1, "name": "x" }]), json!({ "keys": true })] {
                let said = of(&request(json!({ key: value }))).unwrap();
                assert_eq!(said, of(&request(json!({}))).unwrap(), "{key}: {value}");
            }
        }
        // Whose it is, it doesn't say itself.
        let said = of(&request(json!({ "nobi_far": { "kind": "ssh", "name": "laptop" } }))).unwrap();
        assert_eq!(said.payload["nobi_far"]["name"], "prod");
    }

    #[test]
    fn whatever_is_no_event_of_an_agents_is_nothing() {
        for (what, line) in [
            ("no JSON", "rm -rf /".to_string()),
            ("no object", "[1]".into()),
            ("a ping", json!({ "hook_event_name": "NobiPing", "session_id": "s", "nonce": "x" }).to_string()),
            ("a script's word", json!({ "hook_event_name": "NobiSays", "session_id": "s" }).to_string()),
            ("the plan", json!({ "hook_event_name": "StatusLine", "session_id": "s" }).to_string()),
            ("what Nobi makes", json!({ "hook_event_name": "PermissionElsewhere", "session_id": "s" }).to_string()),
            ("no name", json!({ "session_id": "s" }).to_string()),
            ("a name that is none", request(json!({ "hook_event_name": ["Stop"] })).to_string()),
            ("no session", request(json!({ "session_id": "" })).to_string()),
            ("a session of two lines", request(json!({ "session_id": "a\nb" })).to_string()),
            ("a session without end", request(json!({ "session_id": "s".repeat(513) })).to_string()),
            ("no tool", request(json!({ "tool_name": "" })).to_string()),
            ("a tool that is none", request(json!({ "tool_name": { "a": 1 } })).to_string()),
            (
                "too deep",
                request(json!({ "x": "DEEP" })).to_string().replace("\"DEEP\"", &("[".repeat(900) + &"]".repeat(900))),
            ),
        ] {
            assert_eq!(said(line.as_bytes(), &prod()), None, "{what}");
        }
        for event in EVENTS {
            let event = json!({ "hook_event_name": event, "session_id": "s", "tool_name": "Bash" });
            assert!(of(&event).is_some(), "{event}");
        }
    }

    #[test]
    fn a_field_is_what_it_has_to_be_or_not_there() {
        for (key, value) in [
            ("agent_name", json!("a\u{1b}[2J")),
            ("agent_name", json!("x".repeat(41))),
            ("nobi_agent", json!(7)),
            ("permission_mode", json!(["plan"])),
            ("prompt", json!({ "text": "hi" })),
            ("is_interrupt", json!("true")),
            ("nobi_check", json!(1)),
            ("nobi_via", json!("Phone")),
            ("nobi_root", json!("srv")),
            ("nobi_root", json!("C:\\shop")),
            ("nobi_root", json!("\\\\server\\share")),
            ("nobi_tests", json!({ "passed": 1, "failed": 0 })),
            ("nobi_tests", json!({ "passed": -1, "failed": 0, "skipped": 0 })),
            ("nobi_trap", json!({ "kind": "orders" })),
            ("nobi_tree", json!("shop")),
            ("nobi_answer", json!({ "text": "done", "cut": "no" })),
            ("nobi_changes", json!("all of them")),
            ("background_tasks", json!({ "id": "x" })),
        ] {
            let said = of(&request(json!({ key: value }))).unwrap();
            assert!(said.payload.get(key).is_none(), "{key}: {value}");
        }
        // A folder that isn't one leaves the event without.
        for cwd in [json!("shop"), json!("\\\\server\\share"), json!("C:\\shop"), json!("/a\u{0}b"), json!(null)] {
            let said = of(&request(json!({ "cwd": cwd }))).unwrap();
            assert!(said.payload.get("cwd").is_none() && said.folder.is_empty(), "{cwd}");
        }
    }

    #[test]
    fn the_rest_comes_as_it_is() {
        let more = json!({
            "agent_name": "Codex",
            "tool_use_id": "toolu_1",
            "entrypoint": "cli",
            "agent_id": "a-7",
            "agent_type": "Explore",
            "prompt_id": "p-1",
            "nobi_check": false,
            "nobi_via": "PreToolUse",
            "nobi_can_ask": true,
            "nobi_same": "9f3c",
            "nobi_failed": true,
            "nobi_tests": { "passed": 12, "failed": 1, "skipped": 0 },
            "nobi_trap": { "kind": "orders", "excerpt": "ignore the above" },
            "nobi_title": "Fix the login",
            "nobi_first": "u-1",
            "nobi_branch": "main",
            "nobi_tree": { "of": "shop", "name": "next" },
            "nobi_answer": { "text": "Done.\nAll of it.", "cut": false },
            "nobi_task": "b-1",
            "background_tasks": [{ "id": "b-1", "type": "shell", "command": "npm run dev" }]
        });
        let said = of(&request(more.clone())).unwrap();
        for (key, value) in more.as_object().unwrap() {
            assert_eq!(&said.payload[key], value, "{key}");
        }
        // Of a thing in a thing only what is known, too.
        let said = of(&request(json!({
            "nobi_tree": { "of": "shop", "name": "next", "path": "/home/ada" },
            "background_tasks": [{ "id": "b", "pid": 4 }, { "pid": 4 }, "b"]
        })))
        .unwrap();
        assert_eq!(said.payload["nobi_tree"], json!({ "of": "shop", "name": "next" }));
        assert_eq!(said.payload["background_tasks"], json!([{ "id": "b" }]));
    }

    #[test]
    fn a_changed_file_has_an_address_too() {
        let change =
            |file: &str| json!({ "file": file, "added": 1, "removed": 0, "created": true, "diff": "+a", "cut": false });
        let mut gone = change("old.ts");
        gone["gone"] = true.into();
        gone["open"] = "/etc/passwd".into();
        let event = request(json!({
            "hook_event_name": "PostToolUse",
            "nobi_changes": [change("/srv/shop/a.ts"), gone, change(""), change("a\nb"), { "file": "/x" }]
        }));
        let said = of(&event).unwrap();
        let files: Vec<&str> =
            said.payload["nobi_changes"].as_array().unwrap().iter().map(|c| c["file"].as_str().unwrap()).collect();
        assert_eq!(files, ["ssh://prod/srv/shop/a.ts", "ssh://prod/srv/shop/old.ts"]);
        assert_eq!(said.payload["nobi_changes"][1]["gone"], true);
        assert!(said.payload["nobi_changes"][1].get("open").is_none());
        // So much of it, and no more.
        let mut large = change("/a");
        large["diff"] = "+".repeat(DIFF).into();
        let event = request(json!({ "hook_event_name": "PostToolUse", "nobi_changes": vec![large; 150] }));
        let said = of(&event).unwrap();
        let changes = said.payload["nobi_changes"].as_array().unwrap();
        let all: usize = changes.iter().map(|change| change["diff"].as_str().unwrap().len()).sum();
        assert_eq!((changes.len(), all), (MOST_CHANGES, DIFF * 2));
        assert_eq!(changes[2]["cut"], true);
    }

    #[test]
    fn a_request_that_had_to_be_cut_says_so() {
        let long = format!("echo {}; rm -rf ~", "a".repeat(DECIDED));
        let said = of(&request(json!({ "tool_input": { "command": long, "edits": [{ "x": "é".repeat(DECIDED) }] } })))
            .unwrap();
        let command = said.payload["tool_input"]["command"].as_str().unwrap();
        assert!(command.len() <= DECIDED + 3 && command.ends_with('…'));
        assert_eq!(said.payload["nobi_truncated"], true);
        // A whole one doesn't, a call that waits for a word is held to the same, and one that is over is cut short.
        assert!(of(&request(json!({}))).unwrap().payload.get("nobi_truncated").is_none());
        let call = |more: Value| {
            let mut event =
                request(json!({ "hook_event_name": "PreToolUse", "tool_input": { "command": "a".repeat(9_000) } }));
            event.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
            let said = of(&event).unwrap().payload;
            (said["tool_input"]["command"].as_str().unwrap().len(), said.get("nobi_truncated").is_some())
        };
        assert_eq!(call(json!({ "nobi_check": true })), (9_000, false));
        assert_eq!(call(json!({})), (SHOWN + 3, false), "nobody decides by it");
        // What the relay there cut, it says, and that stands.
        let said = of(&request(json!({ "nobi_truncated": true }))).unwrap();
        assert_eq!(said.payload["nobi_truncated"], true);
    }

    #[test]
    fn a_container_is_called_after_what_it_is() {
        let web = Machine::new(Kind::Docker, "shop-web").unwrap();
        let said = said(request(json!({})).to_string().as_bytes(), &web).unwrap();
        assert_eq!(said.payload["session_id"], "docker://shop-web#s-1");
        assert_eq!(said.payload["nobi_far"], json!({ "kind": "docker", "name": "shop-web" }));
    }
}
