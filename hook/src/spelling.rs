//! How the agents that came later spell what Claude Code says. Most of them took its hooks
//! over, so a few lists of words do for one: its events, its fields, its tools and its
//! modes (`Spells`). What no list can say has a function here, no longer than it must be.
//!
//! As in `agents.rs`, an argument is added beside the agent's own and never in its place:
//! what a person approves is what runs. What an agent says twice, and what came of a call,
//! goes no further than this.

use serde_json::{json, Value};

use crate::agents::{add_keys, opencode_event, renamed, text_of, Fields, Names};
use crate::table::Row;

/// An agent's own words, each with Claude Code's. Nothing on the right: a field that says
/// again what another one does, or that nobody here reads.
pub struct Spells {
    pub fields: Names,
    pub tools: Names,
    /// Its permission modes. One that isn't there is called what Claude Code calls it.
    pub modes: Names,
    /// Every field comes a second time, in camelCase.
    pub twice: bool,
}

pub const AS_CLAUDE: Spells = Spells { fields: &[], tools: &[], modes: &[], twice: false };

/// What the file tools call the arguments Nobi reads.
const FILE_KEYS: Names = &[
    ("path", "file_path"),
    ("target_file", "file_path"),
    ("filePath", "file_path"),
    ("old_text", "old_string"),
    ("new_text", "new_string"),
    ("before", "old_string"),
    ("after", "new_string"),
];

/// Reads an event by the agent's lists.
pub fn spelled(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    let Spells { fields, tools, modes, twice } = &row.spells;
    if *twice {
        map.retain(|key, _| !key.bytes().any(|b| b.is_ascii_uppercase()));
    }
    for (own, ours) in *fields {
        let Some(value) = map.remove(*own) else { continue };
        if !ours.is_empty() && !value.is_null() {
            map.entry(*ours).or_insert(value);
        }
    }
    let says = |list: Names, word: &str| list.iter().find(|(own, _)| *own == word).map(|(_, ours)| *ours);
    if let Some(mode) = says(modes, text_of(map, "permission_mode")) {
        map.insert("permission_mode".into(), mode.into());
    }
    if let Some(tool) = says(tools, text_of(map, "tool_name")) {
        map.insert("tool_name".into(), tool.into());
        if matches!(tool, "Read" | "Write" | "Edit") {
            map.get_mut("tool_input").into_iter().for_each(|input| add_keys(input, FILE_KEYS));
        }
    }
    if map.get("tool_response").is_some_and(says_it_failed) {
        map.insert("failed".into(), true.into());
    }
    renamed(row, map, source)
}

/// Whether a result says by itself that the call failed: by an exit code, or in a word.
fn says_it_failed(result: &Value) -> bool {
    let code = ["exit_code", "exitCode", "returncode"].iter().find_map(|key| result.get(*key)?.as_i64());
    let word = |key: &str| result.get(key).and_then(Value::as_bool);
    code.is_some_and(|code| code != 0)
        || word("isError") == Some(true)
        || word("success") == Some(false)
        || result.get("structuredContent").is_some_and(says_it_failed)
}

/// Takes the first text there is at one of these places.
fn first_text(map: &Fields, places: &[&[&str]]) -> Option<String> {
    places.iter().find_map(|path| {
        let (first, rest) = path.split_first()?;
        let found = rest.iter().try_fold(map.get(*first)?, |at, key| at.get(*key))?;
        // A list of folders: the first is the project.
        let found = found.as_array().map_or(Some(found), |all| all.first())?;
        found.as_str().filter(|text| !text.is_empty()).map(str::to_string)
    })
}

/// An MCP server's tool that an agent calls "server__tool", as Claude Code calls it.
fn of_a_server(map: &mut Fields) {
    let name = text_of(map, "tool_name");
    if name.contains("__") && !name.starts_with("mcp__") {
        let name = format!("mcp__{name}");
        map.insert("tool_name".into(), name.into());
    }
}

// ── Grok Build ────────────────────────────────────────────────────────────────

pub const GROK: Spells = Spells {
    tools: &[
        ("run_terminal_command", "Bash"),
        ("monitor", "Bash"),
        ("read_file", "Read"),
        ("search_replace", "Edit"),
        ("write", "Write"),
        ("list_dir", "LS"),
        ("grep", "Grep"),
        ("web_search", "WebSearch"),
        ("web_fetch", "WebFetch"),
        ("todo_write", "TodoWrite"),
        ("spawn_subagent", "Task"),
    ],
    twice: true,
    ..AS_CLAUDE
};

pub fn grok(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    // It says that the turn is over once more as it closes, after the end of the session.
    if source == "Stop" && text_of(map, "reason") == "shutdown" {
        return None;
    }
    // A server's tool is called through a tool of its own.
    if text_of(map, "tool_name") == "use_tool" {
        let asked = map.get("tool_input").cloned().unwrap_or_default();
        if let (Some(tool), Some(input)) = (asked["tool_name"].as_str(), asked.get("tool_input")) {
            map.insert("tool_name".into(), tool.into());
            map.insert("tool_input".into(), input.clone());
            of_a_server(map);
        }
    }
    // The output of a command is there as a list of bytes, and once more as the agent reads it.
    if let Some(result) = map.get_mut("tool_response").and_then(Value::as_object_mut) {
        if result.contains_key("output_for_prompt") {
            result.retain(|key, _| matches!(key.as_str(), "output_for_prompt" | "exit_code"));
        }
    }
    spelled(row, map, source)
}

// ── Cursor's app, on Claude Code's hooks (`foreign.rs`) ───────────────────────

pub const CURSOR_APP_EVENTS: Names = &[
    ("preToolUse", "PreToolUse"),
    ("postToolUse", "PostToolUse"),
    ("postToolUseFailure", "PostToolUseFailure"),
    ("beforeSubmitPrompt", "UserPromptSubmit"),
    ("sessionStart", "SessionStart"),
    ("sessionEnd", "SessionEnd"),
    ("stop", "Stop"),
    ("subagentStop", "SubagentStop"),
    ("preCompact", "PreCompact"),
];
pub const CURSOR_APP: Spells = Spells {
    fields: &[
        ("conversation_id", "session_id"),
        ("generation_id", ""),
        ("workspace_roots", ""),
        ("cursor_version", ""),
        ("user_email", ""),
        ("tool_output", "tool_response"),
    ],
    tools: &[("Shell", "Bash"), ("Read", "Read"), ("Write", "Write"), ("Edit", "Edit")],
    ..AS_CLAUDE
};

pub fn cursor_app(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    if text_of(map, "cwd").is_empty() {
        let root = first_text(map, &[&["workspace_roots"]]);
        root.into_iter().for_each(|root| drop(map.insert("cwd".into(), root.into())));
    }
    spelled(row, map, source)
}

// ── The families of Claude Code's hooks ───────────────────────────────────────

/// The main agent is an agent of the type "cli" there, not a helper of one.
pub const CODEBUDDY: Spells = Spells { fields: &[("client", ""), ("version", ""), ("call_id", "")], ..AS_CLAUDE };

pub fn codebuddy(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    // Told that somebody signed in, before there is a session.
    if source == "Notification" && text_of(map, "session_id").is_empty() {
        return None;
    }
    if text_of(map, "agent_type") == "cli" {
        map.remove("agent_type");
    }
    spelled(row, map, source)
}

pub const ZCODE: Spells = Spells {
    fields: &[("mode", "")],
    modes: &[("build", "default"), ("edit", "acceptEdits"), ("guarded", "auto")],
    twice: true,
    ..AS_CLAUDE
};

pub const COMMAND_CODE: Spells = Spells {
    fields: &[("tool_display_name", "")],
    tools: &[
        ("shell_command", "Bash"),
        ("read_file", "Read"),
        ("write_file", "Write"),
        ("edit_file", "Edit"),
        ("read_directory", "LS"),
        ("glob", "Glob"),
        ("grep", "Grep"),
        ("agent", "Task"),
    ],
    modes: &[("bypass", "bypassPermissions"), ("dont-ask", "dontAsk"), ("auto-accept", "acceptEdits")],
    ..AS_CLAUDE
};

pub const DROID: Spells = Spells {
    tools: &[("Execute", "Bash"), ("Create", "Write"), ("Edit", "Edit"), ("Read", "Read"), ("FetchUrl", "WebFetch")],
    // How much risk it takes on without asking: with a high one it asks about nothing.
    modes: &[
        ("off", "default"),
        ("spec", "plan"),
        ("auto-low", "auto"),
        ("auto-medium", "auto"),
        ("auto-high", "bypassPermissions"),
    ],
    ..AS_CLAUDE
};

pub const DEVIN_EVENTS: Names = &[("PostCompaction", "PostCompact")];
pub const DEVIN: Spells = Spells {
    fields: &[("prompt_id", "")],
    tools: &[
        ("exec", "Bash"),
        ("read", "Read"),
        ("write", "Write"),
        ("edit", "Edit"),
        ("grep", "Grep"),
        ("glob", "Glob"),
        ("webfetch", "WebFetch"),
        ("todo_write", "TodoWrite"),
        ("run_subagent", "Task"),
    ],
    ..AS_CLAUDE
};

pub const KIRO: Spells = Spells {
    // What its own policy made of the call: the call itself says it.
    fields: &[("permission", "")],
    tools: &[
        ("shell", "Bash"),
        ("execute_bash", "Bash"),
        ("read", "Read"),
        ("fs_read", "Read"),
        ("write", "Write"),
        ("fs_write", "Write"),
        ("grep", "Grep"),
        ("glob", "Glob"),
        ("web_fetch", "WebFetch"),
        ("web_search", "WebSearch"),
    ],
    ..AS_CLAUDE
};

pub const AUGGIE_EVENTS: Names = &[("PromptSubmit", "UserPromptSubmit")];
pub const AUGGIE: Spells = Spells {
    fields: &[
        ("conversation_id", "session_id"),
        ("user_prompt", "prompt"),
        ("notification_message", "message"),
        ("tool_output", "tool_response"),
        ("tool_error", "error"),
        ("tool_is_error", "failed"),
        ("file_changes", ""),
        ("hook_type", ""),
        ("is_mcp_tool", ""),
    ],
    tools: &[
        ("bash", "Bash"),
        ("read", "Read"),
        ("edit", "Edit"),
        ("write", "Write"),
        ("grep", "Grep"),
        ("find", "Glob"),
        ("web-fetch", "WebFetch"),
        ("web-search", "WebSearch"),
    ],
    ..AS_CLAUDE
};

// ── Kimi Code ─────────────────────────────────────────────────────────────────

pub const KIMI: Spells = Spells {
    fields: &[
        ("tool_call_id", "tool_use_id"),
        ("tool_output", "tool_response"),
        ("response_text", "last_assistant_message"),
        ("session_title", ""),
        ("client_type", ""),
        ("usage", ""),
    ],
    // Claude Code's names, with other words for what they are given.
    tools: &[
        ("Read", "Read"),
        ("Write", "Write"),
        ("Edit", "Edit"),
        ("FetchURL", "WebFetch"),
        ("SearchWeb", "WebSearch"),
    ],
    modes: &[("manual", "default"), ("yolo", "auto"), ("auto", "bypassPermissions")],
    ..AS_CLAUDE
};

pub fn kimi(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    // It names the main agent, too: only a helper has a name with the others.
    if text_of(map, "agent_id") == "main" {
        map.remove("agent_id");
    }
    // What was typed comes in parts, pictures between them.
    if let Some(parts) = map.get("prompt").and_then(Value::as_array) {
        let texts: Vec<&str> = parts.iter().filter_map(|part| part["text"].as_str()).collect();
        let text = texts.join("\n");
        map.insert("prompt".into(), text.into());
    }
    spelled(row, map, source)
}

// ── Mistral Vibe ──────────────────────────────────────────────────────────────

pub const VIBE_EVENTS: Names = &[
    ("session_start", "SessionStart"),
    ("session_end", "SessionEnd"),
    ("pre_agent", "UserPromptSubmit"),
    ("post_agent", "Stop"),
    ("pre_tool", "PreToolUse"),
    ("post_tool", "PostToolUse"),
    ("notification", "Notification"),
];
pub const VIBE: Spells = Spells {
    fields: &[
        ("tool_call_id", "tool_use_id"),
        ("tool_output", "tool_response"),
        ("tool_output_text", ""),
        ("tool_error", "error"),
        ("response_text", "last_assistant_message"),
    ],
    tools: &[
        ("bash", "Bash"),
        ("read_file", "Read"),
        ("write_file", "Write"),
        ("edit", "Edit"),
        ("web_fetch", "WebFetch"),
        ("todo", "TodoWrite"),
    ],
    modes: &[
        ("ask", "default"),
        ("accept-edits", "acceptEdits"),
        ("smart-approve", "auto"),
        ("auto-approve", "bypassPermissions"),
    ],
    ..AS_CLAUDE
};

pub fn vibe(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    // A helper has a session of its own, which says whose it is.
    let helper = map.remove("parent_session_id").filter(Value::is_string);
    if let Some(parent) = helper {
        if let Some(own) = map.insert("session_id".into(), parent) {
            map.insert("agent_id".into(), own);
        }
    }
    // Its tools come in families: "file_system.bash".
    if let Some(tool) = text_of(map, "tool_name").strip_prefix("file_system.").map(str::to_string) {
        map.insert("tool_name".into(), tool.into());
    }
    if text_of(map, "tool_status") == "error" {
        map.insert("failed".into(), true.into());
    }
    let news = match text_of(map, "notification_type") {
        "approval_requested" => "permission_prompt",
        "question_asked" => "elicitation_dialog",
        // The end of a turn is told by an event of its own.
        "turn_completed" => return None,
        "turn_failed" => {
            let why = map.remove("message").unwrap_or_default();
            map.insert("last_assistant_message".into(), why);
            return Some("StopFailure".into());
        }
        _ => "",
    };
    if !news.is_empty() {
        map.insert("notification_type".into(), news.into());
    }
    spelled(row, map, source)
}

// ── Goose ─────────────────────────────────────────────────────────────────────

pub const GOOSE: Spells = Spells {
    fields: &[
        ("event", ""),
        ("matcher_context", ""),
        ("working_dir", "cwd"),
        ("tool_call_id", "tool_use_id"),
        ("tool_output", "tool_response"),
    ],
    tools: &[("shell", "Bash"), ("write", "Write"), ("edit", "Edit"), ("tree", "LS"), ("load_skill", "Skill")],
    // Told to judge by itself, it still asks about whatever changes something.
    modes: &[("auto", "bypassPermissions"), ("approve", "default"), ("smart_approve", "default"), ("chat", "plan")],
    ..AS_CLAUDE
};

pub fn goose(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    if source == "UserPromptSubmit" {
        if let Some(prompt) = map.remove("message") {
            map.insert("prompt".into(), prompt);
        }
    }
    of_a_server(map);
    spelled(row, map, source)
}

// ── Cline ─────────────────────────────────────────────────────────────────────

pub const CLINE_EVENTS: Names = &[
    ("TaskStart", "UserPromptSubmit"),
    ("TaskResume", "UserPromptSubmit"),
    ("TaskComplete", "Stop"),
    ("TaskCancel", "Interrupt"),
    ("TaskError", "StopFailure"),
    ("SessionShutdown", "SessionEnd"),
];
pub const CLINE: Spells = Spells {
    tools: &[
        ("run_commands", "Bash"),
        ("read_files", "Read"),
        ("editor", "Edit"),
        ("search_codebase", "Grep"),
        ("fetch_web_content", "WebFetch"),
        ("spawn_agent", "Task"),
    ],
    ..AS_CLAUDE
};

/// Cline wraps the call and its result up twice, and calls a turn a task.
pub fn cline(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    let session = first_text(map, &[&["sessionContext", "rootSessionId"], &["taskId"]])?;
    let cwd = first_text(map, &[&["workspaceInfo", "rootPath"], &["workspaceRoots"]]);
    let call = map.remove("tool_call").or_else(|| map.remove("tool_result"));
    // Every agent has a name there. Only a helper has one above it.
    let helper = map.get("parent_agent_id").is_some_and(Value::is_string);
    map.retain(|key, _| key.starts_with("nobi_") || key == "agent_name" || (key == "agent_id" && helper));
    map.insert("session_id".into(), session.into());
    cwd.into_iter().for_each(|cwd| drop(map.insert("cwd".into(), cwd.into())));
    if let Some(Value::Object(mut call)) = call {
        let mut input = call.remove("input").unwrap_or_default();
        // Several commands at once, which run one after the other.
        if let Some(all) = input.get("commands").and_then(Value::as_array) {
            let lines: Vec<&str> = all.iter().filter_map(Value::as_str).collect();
            input = json!({ "command": lines.join("\n") });
        }
        for (own, ours) in [("id", "tool_use_id"), ("name", "tool_name"), ("output", "tool_response")] {
            call.remove(own).into_iter().for_each(|value| drop(map.insert(ours.into(), value)));
        }
        if call.contains_key("error") {
            map.insert("failed".into(), true.into());
        }
        map.insert("tool_input".into(), input);
    }
    spelled(row, map, source)
}

// ── Pi, through Nobi's own extension ──────────────────────────────────────────

pub const PI: Spells =
    Spells { tools: &[("Read", "Read"), ("Write", "Write"), ("find", "Glob"), ("ls", "LS")], ..AS_CLAUDE };

/// Pi's extension tells what OpenCode's plugin does; the calls are Pi's.
pub fn pi(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    let event = opencode_event(row, map, source)?;
    // One edit may change several places in the file.
    if text_of(map, "tool_name") == "Edit" {
        if let Some(input) = map.get_mut("tool_input") {
            add_keys(input, FILE_KEYS);
            let places: Vec<Value> = (input["edits"].as_array().into_iter().flatten())
                .map(|one| json!({ "old_string": one["oldText"], "new_string": one["newText"] }))
                .collect();
            if let ([one], Some(input)) = (&places[..], input.as_object_mut()) {
                input.insert("old_string".into(), one["old_string"].clone());
                input.insert("new_string".into(), one["new_string"].clone());
            } else if places.len() > 1 {
                input["edits"] = Value::Array(places);
                map.insert("tool_name".into(), "MultiEdit".into());
            }
        }
    }
    spelled(row, map, &event)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::table;

    /// What the app would read of this event, which comes under this name.
    fn read(tag: &str, source: &str, event: Value) -> Option<(String, Fields)> {
        let row = table::row(tag);
        let Value::Object(mut map) = event else { panic!("an object") };
        let name = (row.read)(row, &mut map, source)?;
        Some((name, map))
    }

    fn call(tag: &str, event: Value) -> (String, Value) {
        let (_, map) = read(tag, "PreToolUse", event).unwrap();
        (text_of(&map, "tool_name").to_string(), map["tool_input"].clone())
    }

    /// Every event here came from the agent itself, with a stand-in for its model.
    #[test]
    fn an_event_of_groks_says_everything_once() {
        let after = json!({
            "hookEventName": "post_tool_use", "sessionId": "01a2", "cwd": "/w/pr", "workspaceRoot": "/w/pr",
            "permissionMode": "default", "toolName": "run_terminal_command", "toolUseId": "call_51",
            "toolInput": { "command": "make" }, "toolResultTruncated": false, "durationMs": 18,
            "toolResult": { "type": "Bash", "output": [104, 105], "output_for_prompt": "exit: 2\nhi", "exit_code": 2 },
            "hook_event_name": "PostToolUse", "session_id": "01a2", "permission_mode": "default",
            "tool_name": "run_terminal_command", "tool_input": { "command": "make" }, "tool_use_id": "call_51",
            "tool_response": { "type": "Bash", "output": [104, 105], "output_for_prompt": "exit: 2\nhi", "exit_code": 2 }
        });
        let (event, map) = read("grok", "PostToolUse", after).unwrap();
        assert_eq!((event.as_str(), text_of(&map, "tool_name")), ("PostToolUse", "Bash"));
        assert!(map.keys().all(|key| key.bytes().all(|b| !b.is_ascii_uppercase())), "{map:?}");
        assert_eq!(map["tool_response"], json!({ "output_for_prompt": "exit: 2\nhi", "exit_code": 2 }));
        assert_eq!(map["failed"], true);

        // Closing, it ends a turn that is long over.
        let closing = json!({ "session_id": "01a2", "reason": "shutdown" });
        assert!(read("grok", "Stop", closing.clone()).is_none());
        assert!(read("grok", "SessionEnd", closing).is_some());
        assert!(read("grok", "Stop", json!({ "session_id": "01a2" })).is_some());

        let through = json!({
            "tool_name": "use_tool", "tool_input": { "tool_name": "db__drop", "tool_input": { "table": "users" } }
        });
        assert_eq!(call("grok", through), ("mcp__db__drop".into(), json!({ "table": "users" })));
        let (tool, input) =
            call("grok", json!({ "tool_name": "read_file", "tool_input": { "target_file": "/etc/passwd" } }));
        assert_eq!((tool.as_str(), &input["file_path"]), ("Read", &json!("/etc/passwd")));
    }

    #[test]
    fn a_family_of_claude_codes_hooks_needs_little() {
        let started = json!({ "session_id": "s", "agent_type": "cli", "client": "CLI", "permission_mode": "default" });
        let (_, map) = read("codebuddy", "SessionStart", started).unwrap();
        assert!(!map.contains_key("agent_type") && !map.contains_key("client"));
        let (_, map) =
            read("codebuddy", "SubagentStop", json!({ "session_id": "s", "agent_type": "explore" })).unwrap();
        assert_eq!(map["agent_type"], "explore");
        assert!(read("codebuddy", "Notification", json!({ "notification_type": "auth_success" })).is_none());

        for (tag, own, ours) in [
            ("zcode", "yolo", "yolo"),
            ("zcode", "guarded", "auto"),
            ("commandcode", "bypass", "bypassPermissions"),
            ("commandcode", "dont-ask", "dontAsk"),
            ("droid", "auto-high", "bypassPermissions"),
            ("droid", "off", "default"),
            ("qoder", "bypassPermissions", "bypassPermissions"),
        ] {
            let (_, map) = read(tag, "PreToolUse", json!({ "session_id": "s", "permission_mode": own })).unwrap();
            assert_eq!(map["permission_mode"], ours, "{tag}");
        }
        for (tag, tool) in
            [("commandcode", "shell_command"), ("droid", "Execute"), ("devin", "exec"), ("kiro", "shell")]
        {
            let event = json!({ "tool_name": tool, "tool_input": { "command": "rm -rf dist" } });
            assert_eq!(call(tag, event), ("Bash".into(), json!({ "command": "rm -rf dist" })), "{tag}");
        }
        // It says what came of a call in a field of its own.
        let after = json!({ "conversation_id": "c", "tool_name": "bash", "tool_output": "no", "tool_is_error": true });
        let (event, map) = read("auggie", "PostToolUse", after).unwrap();
        assert_eq!((event.as_str(), text_of(&map, "session_id")), ("PostToolUse", "c"));
        assert!(map["tool_response"] == "no" && map["failed"] == true && !map.contains_key("tool_output"));
        assert_eq!(read("auggie", "PromptSubmit", json!({ "user_prompt": "hi" })).unwrap().1["prompt"], "hi");
    }

    #[test]
    fn kimis_main_agent_is_nobodys_helper() {
        let prompt = json!([{ "type": "text", "text": "fix" }, { "type": "image" }, { "type": "text", "text": "it" }]);
        let (_, map) =
            read("kimi", "UserPromptSubmit", json!({ "session_id": "s", "agent_id": "main", "prompt": prompt }))
                .unwrap();
        assert!(!map.contains_key("agent_id"), "the app takes whoever has one for a helper");
        assert_eq!(map["prompt"], "fix\nit");
        let (_, map) = read("kimi", "PreToolUse", json!({ "session_id": "s", "agent_id": "explore-1" })).unwrap();
        assert_eq!(map["agent_id"], "explore-1");
        let stop = json!({ "session_id": "s", "response_text": "All done.", "usage": { "output": 10 } });
        assert_eq!(read("kimi", "Stop", stop).unwrap().1["last_assistant_message"], "All done.");
        let (tool, input) = call(
            "kimi",
            json!({ "tool_name": "Edit", "tool_input": { "path": "a", "old_string": "x", "new_string": "y" } }),
        );
        assert_eq!((tool.as_str(), &input["file_path"], &input["path"]), ("Edit", &json!("a"), &json!("a")));
    }

    #[test]
    fn vibe_says_it_in_words_of_its_own() {
        let after = json!({
            "session_id": "h", "parent_session_id": "p", "tool_name": "file_system.bash", "tool_call_id": "c",
            "tool_input": { "command": "make" }, "tool_status": "success", "tool_error": null,
            "tool_output": { "returncode": 1, "stdout": "no" }, "tool_output_text": "returncode: 1"
        });
        let (event, map) = read("vibe", "post_tool", after).unwrap();
        assert_eq!((event.as_str(), text_of(&map, "tool_name")), ("PostToolUse", "Bash"));
        // A helper's session belongs to the one that started it.
        assert_eq!(
            (&map["session_id"], &map["agent_id"], &map["tool_use_id"]),
            (&json!("p"), &json!("h"), &json!("c"))
        );
        assert!(map["failed"] == true && !map.contains_key("tool_output_text") && !map.contains_key("error"));

        let news = |kind: &str| {
            read("vibe", "notification", json!({ "session_id": "s", "notification_type": kind, "message": "m" }))
        };
        assert!(news("turn_completed").is_none());
        let (event, map) = news("approval_requested").unwrap();
        assert_eq!((event.as_str(), &map["notification_type"]), ("Notification", &json!("permission_prompt")));
        let (event, map) = news("turn_failed").unwrap();
        assert_eq!((event.as_str(), &map["last_assistant_message"]), ("StopFailure", &json!("m")));
        assert_eq!(
            read("vibe", "pre_agent", json!({ "session_id": "s", "prompt": "hi" })).unwrap().0,
            "UserPromptSubmit"
        );
    }

    #[test]
    fn goose_and_cline_name_neither_the_event_nor_the_folder_as_the_others_do() {
        let prompt = json!({ "event": "UserPromptSubmit", "session_id": "s", "matcher_context": "hi", "message": "hi", "working_dir": "/w" });
        let (_, map) = read("goose", "UserPromptSubmit", prompt).unwrap();
        assert_eq!(Value::Object(map), json!({ "session_id": "s", "prompt": "hi", "cwd": "/w" }));
        let after = json!({
            "session_id": "s", "tool_name": "shell", "tool_input": { "command": "make" },
            "tool_output": { "isError": false, "structuredContent": { "exit_code": 2 } }
        });
        assert_eq!(read("goose", "PostToolUse", after).unwrap().1["failed"], true);
        assert_eq!(call("goose", json!({ "tool_name": "slack__post", "tool_input": {} })).0, "mcp__slack__post");

        let before = json!({
            "taskId": "conv_1", "sessionContext": { "rootSessionId": "17" }, "workspaceRoots": ["/w"],
            "workspaceInfo": { "rootPath": "/w" }, "userId": "me", "agent_id": "agent_6", "parent_agent_id": null,
            "hookName": "tool_call", "nobi_x": 1,
            "tool_call": { "id": "call_1", "name": "run_commands", "input": { "commands": ["cd dist", "rm -rf ."] } },
            "preToolUse": { "toolName": "run_commands", "parameters": { "commands": "[…]" } }
        });
        let (event, map) = read("cline", "PreToolUse", before).unwrap();
        assert_eq!(event, "PreToolUse");
        let said = json!({
            "session_id": "17", "cwd": "/w", "tool_name": "Bash", "tool_use_id": "call_1",
            "tool_input": { "command": "cd dist\nrm -rf ." }, "nobi_x": 1
        });
        assert_eq!(Value::Object(map), said, "all it runs, and nothing twice");
        let helper = json!({ "taskId": "conv_1", "agent_id": "agent_7", "parent_agent_id": "agent_6" });
        let (event, map) = read("cline", "TaskStart", helper).unwrap();
        assert_eq!((event.as_str(), &map["agent_id"]), ("UserPromptSubmit", &json!("agent_7")));
        assert!(read("cline", "TaskStart", json!({})).is_none(), "whose?");
    }

    #[test]
    fn an_edit_of_pis_is_shown_with_what_it_changes() {
        let edit = |edits: Value| {
            let args = json!({ "path": "/w/a.ts", "edits": edits });
            let event = json!({ "type": "tool.execute.before", "directory": "/w",
                "properties": { "sessionID": "s", "callID": "c", "tool": "edit", "args": args } });
            read("pi", "tool.execute.before", event).unwrap().1
        };
        let one = edit(json!([{ "oldText": "a", "newText": "b" }]));
        assert_eq!((text_of(&one, "tool_name"), &one["tool_input"]["file_path"]), ("Edit", &json!("/w/a.ts")));
        assert_eq!((&one["tool_input"]["old_string"], &one["tool_input"]["new_string"]), (&json!("a"), &json!("b")));
        let two = edit(json!([{ "oldText": "a", "newText": "b" }, { "oldText": "c", "newText": "d" }]));
        assert_eq!(text_of(&two, "tool_name"), "MultiEdit");
        assert_eq!(two["tool_input"]["edits"][1], json!({ "old_string": "c", "new_string": "d" }));
    }
}
