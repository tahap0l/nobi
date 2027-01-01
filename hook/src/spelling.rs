//! How the agents that came later spell what Claude Code says. Most of them took its hooks
//! over, so a few lists of words do for one: its events, its fields, its tools and its
//! modes (`Spells`). What no list can say has a function here, no longer than it must be.
//!
//! As in `agents.rs`, an argument is added beside the agent's own and never in its place:
//! what a person approves is what runs. What an agent says twice, and what came of a call,
//! goes no further than this.

use serde_json::{json, Value};

use crate::agents::{add_keys, asks_them_itself, opencode_event, renamed, text_of, Fields, Names};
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
    asks_them_itself(row, map);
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

/// An MCP server's tool that an agent calls "server__tool", as Claude Code calls it.
fn of_a_server(map: &mut Fields) {
    let name = text_of(map, "tool_name");
    if name.contains("__") && !name.starts_with("mcp__") {
        let name = format!("mcp__{name}");
        map.insert("tool_name".into(), name.into());
    }
}

// ── Grok Build ────────────────────────────────────────────────────────────────

/// Escape has an event of its own there.
pub const GROK_EVENTS: Names = &[("StopCancelled", "Interrupt")];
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
        // A list of folders: the first is the project.
        let root = map.get("workspace_roots").and_then(|roots| roots.get(0)).cloned();
        root.into_iter().for_each(|root| drop(map.insert("cwd".into(), root)));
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

// ── MiniMax Code and Deep Agents Code ─────────────────────────────────────────

pub const MINIMAX: Spells = Spells {
    fields: &[("turn_id", "")],
    tools: &[
        ("bash", "Bash"),
        ("read", "Read"),
        ("write", "Write"),
        ("edit", "Edit"),
        ("grep", "Grep"),
        ("glob", "Glob"),
        ("todowrite", "TodoWrite"),
        ("web_fetch", "WebFetch"),
        ("web_search", "WebSearch"),
        ("task", "Task"),
        ("skill", "Skill"),
    ],
    ..AS_CLAUDE
};

pub fn minimax(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    // A server's tool is called through a tool of its own, by a name that says whose it is. One that doesn't say it
    // isn't to pass for a tool of MiniMax Code's, however it is called.
    if text_of(map, "tool_name") == "mcp_invoke" {
        let asked = map.get("tool_input").cloned().unwrap_or_default();
        let text = || serde_json::from_str(asked["arguments_json"].as_str()?).ok();
        let input = asked.get("arguments").filter(|input| input.is_object()).cloned().or_else(text);
        if let (Some(tool), Some(input)) = (asked["tool_name"].as_str(), input) {
            let whole = if tool.starts_with("mcp__") { tool.to_string() } else { format!("mcp__minimax__{tool}") };
            map.insert("tool_name".into(), whole.into());
            map.insert("tool_input".into(), input);
        }
    }
    // What came of a command stands below what it says.
    if let Some(details) = map.get("tool_response").and_then(|result| result.get("details")) {
        let code = details["execution"]["exitCode"].as_i64();
        let failed = code.is_some_and(|code| code != 0) || details["is_error"] == true;
        map.insert("failed".into(), failed.into());
    }
    spelled(row, map, source)
}

/// Claude Code's own words, and its names for the tools.
pub fn deepagents(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    // Told to allow everything, it still says of each call that it asks, and then doesn't.
    let asks = source == "Notification" && text_of(map, "notification_type") == "permission_prompt";
    if asks && text_of(map, "permission_mode") == "bypassPermissions" {
        return None;
    }
    // With some models the last answer comes as a list in Python's spelling, and is nothing to read.
    if text_of(map, "last_assistant_message").starts_with("[{'") {
        map.remove("last_assistant_message");
    }
    let code = map.get("tool_response").and_then(|result| result["artifact"]["exit_code"].as_i64());
    if code.is_some_and(|code| code != 0) {
        map.insert("failed".into(), true.into());
    }
    spelled(row, map, source)
}

// ── By their makers' documents: Crush, Junie, Trae, and Amp through Nobi's plugin ─

pub const CRUSH_EVENTS: Names = &[("TurnStart", "UserPromptSubmit"), ("TurnEnd", "Stop")];
pub const CRUSH: Spells = Spells {
    // `decision`: what became of a request.
    fields: &[("event", ""), ("decision", "")],
    tools: &[
        ("bash", "Bash"),
        ("view", "Read"),
        ("write", "Write"),
        ("edit", "Edit"),
        ("multiedit", "MultiEdit"),
        ("grep", "Grep"),
        ("glob", "Glob"),
        ("ls", "LS"),
        ("fetch", "WebFetch"),
        ("agentic_fetch", "WebFetch"),
        ("agent", "Task"),
        ("todos", "TodoWrite"),
    ],
    ..AS_CLAUDE
};

pub const JUNIE: Spells = Spells { fields: &[("project_path", ""), ("permission_reason", "")], ..AS_CLAUDE };

pub const TRAE: Spells = Spells {
    fields: &[("workspace_roots", ""), ("llm_tool_name", ""), ("loop_count", "")],
    tools: &[("RunCommand", "Bash"), ("Read", "Read"), ("Write", "Write"), ("Edit", "Edit")],
    ..AS_CLAUDE
};

pub const AMP: Spells = Spells {
    tools: &[
        ("shell_command", "Bash"),
        ("edit_file", "Edit"),
        ("create_file", "Write"),
        ("create", "Write"),
        ("Read", "Read"),
        ("glob", "Glob"),
        ("web_search", "WebSearch"),
        ("read_web_page", "WebFetch"),
        ("todo_write", "TodoWrite"),
    ],
    ..AS_CLAUDE
};

pub fn amp(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    // A plugin from before it took any words says it in Claude Code's.
    let event = if map.contains_key("type") { opencode_event(row, map, source)? } else { source.to_string() };
    let patch = text_of(map, "tool_name") == "apply_patch";
    let keys: Names = &[("cmd", "command"), ("old_str", "old_string"), ("new_str", "new_string")];
    let patches: Names = &[("patch", "command"), ("patchText", "command"), ("input", "command")];
    map.get_mut("tool_input").into_iter().for_each(|input| add_keys(input, if patch { patches } else { keys }));
    spelled(row, map, &event)
}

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

// ── Oh My Pi, DeepSeek Harness and Hermes, through plugins of Nobi's ──────────

pub const OMP: Spells = Spells {
    tools: &[
        ("Read", "Read"),
        ("Write", "Write"),
        ("Edit", "Edit"),
        ("task", "Task"),
        ("todo", "TodoWrite"),
        ("web_search", "WebSearch"),
    ],
    ..AS_CLAUDE
};

/// Made from Pi, with an edit of its own: one text with what is to change, for one file or for several.
pub fn omp(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    let event = opencode_event(row, map, source)?;
    if text_of(map, "tool_name") == "Edit" {
        let input = map.get_mut("tool_input").and_then(Value::as_object_mut);
        let many = input.is_some_and(|input| {
            // What is written is read before it is. Afterwards the plugin has the diff at hand.
            if matches!(event.as_str(), "PreToolUse" | "PermissionRequest") && !input.contains_key("new_string") {
                let text = input.get("input").filter(|text| text.is_string()).cloned();
                text.into_iter().for_each(|text| drop(input.insert("new_string".into(), text)));
            }
            !input.contains_key("path") && input.get("paths").and_then(Value::as_array).is_some_and(|all| all.len() > 1)
        });
        if many {
            map.insert("tool_name".into(), "edit_files".into());
        }
    }
    spelled(row, map, &event)
}

pub const DSH: Spells = Spells {
    tools: &[
        ("Read", "Read"),
        ("Write", "Write"),
        ("Edit", "Edit"),
        ("read_image", "Read"),
        ("subagent", "Task"),
        ("subagent_fork", "Task"),
        ("todo_write", "TodoWrite"),
        ("web_fetch", "WebFetch"),
    ],
    ..AS_CLAUDE
};

/// The patch it hands over is Codex's, under another name.
pub fn dsh(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    let event = opencode_event(row, map, source)?;
    if text_of(map, "tool_name") == "apply_patch" {
        map.get_mut("tool_input").into_iter().for_each(|input| add_keys(input, &[("input", "command")]));
    }
    spelled(row, map, &event)
}

pub const HERMES: Spells = Spells {
    tools: &[
        ("terminal", "Bash"),
        ("read_file", "Read"),
        ("write_file", "Write"),
        ("search_files", "Grep"),
        ("delegate_task", "Task"),
        ("todo", "TodoWrite"),
        ("web_search", "WebSearch"),
    ],
    ..AS_CLAUDE
};

pub fn hermes(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    let event = opencode_event(row, map, source)?;
    // One tool for both: a piece of a file, or a patch in Codex's form for several.
    if text_of(map, "tool_name") == "patch" {
        let patch = map.get("tool_input").is_some_and(|input| input["mode"] == "patch" || input["patch"].is_string());
        let (name, keys) = if patch { ("apply_patch", &[("patch", "command")][..]) } else { ("Edit", FILE_KEYS) };
        map.insert("tool_name".into(), name.into());
        map.get_mut("tool_input").into_iter().for_each(|input| add_keys(input, keys));
    }
    // What a call gives back is a text with JSON in it.
    let result = map.get("tool_response").and_then(Value::as_str).and_then(|text| serde_json::from_str(text).ok());
    if let Some(result @ Value::Object(_)) = result {
        map.insert("tool_response".into(), result);
    }
    spelled(row, map, &event)
}

// ── Cline, through a plugin of Nobi's ─────────────────────────────────────────

pub const CLINE: Spells = Spells {
    tools: &[("Read", "Read"), ("Write", "Write"), ("Edit", "Edit"), ("skills", "Skill"), ("spawn_agent", "Task")],
    ..AS_CLAUDE
};

/// Its tools take several things at once, and each of them in any form a model comes up with.
pub fn cline(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    let event = opencode_event(row, map, source)?;
    of_a_server(map);
    let input = map.get("tool_input").cloned().unwrap_or_default();
    let one = |keys: &[&str]| only_one(&input, keys).cloned();
    let read = match text_of(map, "tool_name") {
        "run_commands" => {
            let command = commands(&input).map(|all| side_by_side(&all)).unwrap_or_else(|| input.to_string());
            Some(("Bash", json!({ "command": command })))
        }
        "editor" => {
            let writes = input.get("old_text").is_none_or(|old| old.is_null() || old == "");
            let whole = writes && input.get("insert_line").is_none_or(Value::is_null);
            let mut input = input;
            if whole {
                add_keys(&mut input, &[("new_text", "content")]);
            }
            Some((if whole { "Write" } else { "Edit" }, input))
        }
        // Several files keep the tool's own name: each of them is looked at then.
        "read_files" => one(&["files", "file_paths", "paths"]).map(|file| match file {
            Value::String(path) => ("Read", json!({ "file_path": path })),
            file => ("Read", file),
        }),
        "search_codebase" => {
            one(&["queries"]).filter(Value::is_string).map(|query| ("Grep", json!({ "pattern": query })))
        }
        "fetch_web_content" => one(&["requests"]).filter(Value::is_object).map(|request| ("WebFetch", request)),
        // The patch is Codex's.
        "apply_patch" => {
            let patch = input.get("input").filter(|patch| patch.is_string()).unwrap_or(&input);
            Some(("apply_patch", json!({ "command": patch })))
        }
        _ => None,
    };
    if let Some((name, input)) = read {
        map.insert("tool_name".into(), name.into());
        map.insert("tool_input".into(), input);
    }
    spelled(row, map, &event)
}

/// What a list under one of `keys` holds, or the input itself where it is that, if it is a single thing.
fn only_one<'a>(input: &'a Value, keys: &[&str]) -> Option<&'a Value> {
    let held = keys.iter().find_map(|key| input.get(*key)).unwrap_or(input);
    match held {
        Value::Array(all) if all.len() == 1 => all.first(),
        Value::Array(_) => None,
        one => Some(one),
    }
}

/// The commands of a call, each as a shell would read it. None: in a form nobody has said it takes.
fn commands(input: &Value) -> Option<Vec<String>> {
    match input {
        Value::String(line) => Some(vec![line.clone()]),
        Value::Array(all) => {
            let each: Option<Vec<Vec<String>>> = all.iter().map(commands).collect();
            each.map(|each| each.concat())
        }
        Value::Object(fields) => {
            if let Some(all) = fields.get("commands") {
                return commands(all);
            }
            let mut line = fields.get("command").or_else(|| fields.get("cmd"))?.as_str()?.to_string();
            // Started without a shell: each word is what it says.
            for word in fields.get("args").and_then(Value::as_array).into_iter().flatten() {
                line.push(' ');
                line.push_str(&quoted(word.as_str()?));
            }
            Some(vec![line])
        }
        _ => None,
    }
}

fn quoted(word: &str) -> String {
    let plain = |c: char| c.is_ascii_alphanumeric() || "-_./:=,@%+".contains(c);
    if !word.is_empty() && word.chars().all(plain) {
        word.into()
    } else {
        format!("'{}'", word.replace('\'', r"'\''"))
    }
}

/// Commands that run one after the other, each in a shell of its own, as one text. Where one of them could swallow
/// what comes after it, as an open quote does, each is shown in the shell it runs in.
fn side_by_side(all: &[String]) -> String {
    if all.len() < 2 || all.iter().all(|line| stands_alone(line)) {
        return all.join("\n");
    }
    let each: Vec<String> = all.iter().map(|line| format!("bash -c '{}'", line.replace('\'', r"'\''"))).collect();
    each.join("\n")
}

/// Whether a command is over where its text is. What isn't plain to see isn't.
fn stands_alone(line: &str) -> bool {
    const OPENS: [&str; 10] = ["if", "for", "while", "until", "case", "select", "function", "do", "then", "else"];
    let mut quote = None;
    let mut chars = line.chars().peekable();
    while let Some(c) = chars.next() {
        match (quote, c) {
            (Some('\''), '\'') | (Some('"'), '"') => quote = None,
            (Some('\''), _) => {}
            (_, '\\') => {
                if chars.next().is_none() {
                    return false;
                }
            }
            (_, '`') => return false,
            (_, '$') if matches!(chars.peek(), Some('(' | '{' | '\'' | '"')) => return false,
            (Some(_), _) => {}
            (None, '\'' | '"') => quote = Some(c),
            (None, '(' | ')' | '{' | '}' | '#' | '\n') => return false,
            (None, _) => {}
        }
    }
    let ends = line.trim_end();
    let goes_on = ends.ends_with(['|', '&', ';']) || line.contains("<<");
    quote.is_none() && !goes_on && !line.split_whitespace().any(|word| OPENS.contains(&word))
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
    fn a_question_with_choices_is_left_to_whoever_asks_it() {
        for (tag, name) in [("codebuddy", "CodeBuddy"), ("zcode", "ZCode"), ("qoder", "Qoder")] {
            for tool in ["AskUserQuestion", "ExitPlanMode"] {
                let (event, map) =
                    read(tag, "PermissionRequest", json!({ "session_id": "s", "tool_name": tool })).unwrap();
                assert_eq!((event.as_str(), &map["nobi_agent"]), ("PermissionRequest", &json!(name)), "{tool}");
            }
        }
        let (_, map) = read("zcode", "PermissionRequest", json!({ "session_id": "s", "tool_name": "Bash" })).unwrap();
        assert!(!map.contains_key("nobi_agent"), "it gets a card");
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
    fn goose_calls_the_prompt_and_the_folder_something_else() {
        let prompt = json!({ "event": "UserPromptSubmit", "session_id": "s", "matcher_context": "hi", "message": "hi", "working_dir": "/w" });
        let (_, map) = read("goose", "UserPromptSubmit", prompt).unwrap();
        assert_eq!(Value::Object(map), json!({ "session_id": "s", "prompt": "hi", "cwd": "/w" }));
        let after = json!({
            "session_id": "s", "tool_name": "shell", "tool_input": { "command": "make" },
            "tool_output": { "isError": false, "structuredContent": { "exit_code": 2 } }
        });
        assert_eq!(read("goose", "PostToolUse", after).unwrap().1["failed"], true);
        assert_eq!(call("goose", json!({ "tool_name": "slack__post", "tool_input": {} })).0, "mcp__slack__post");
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

    /// A plugin's word on a call before it runs, as the app would read it.
    fn told(tag: &str, kind: &str, properties: Value) -> (String, Fields) {
        read(tag, kind, json!({ "type": kind, "directory": "/w", "properties": properties })).unwrap()
    }

    #[test]
    fn an_edit_of_oh_my_pis_is_read_before_it_is_made() {
        // As 19.9.1 hands them to an extension: the patch is its own, and it says which files it is for.
        let edit = |args: Value| {
            told("omp", "tool.execute.before", json!({ "sessionID": "s", "callID": "c", "tool": "edit", "args": args }))
                .1
        };
        let patch = "@@:open a.ts\n@@:find\none\n@@:rep\ntwo\n";
        let one = edit(json!({ "input": patch, "path": "a.ts", "paths": ["a.ts"] }));
        assert_eq!((text_of(&one, "tool_name"), &one["tool_input"]["file_path"]), ("Edit", &json!("a.ts")));
        assert_eq!((&one["tool_input"]["new_string"], &one["tool_input"]["input"]), (&json!(patch), &json!(patch)));
        // Several files have no one path: each of them is looked at by its name.
        let two = edit(json!({ "input": patch, "paths": ["a.ts", ".git/hooks/pre-commit"] }));
        assert_eq!(text_of(&two, "tool_name"), "edit_files");
        assert!(
            two["tool_input"]["paths"][1] == ".git/hooks/pre-commit" && !two["tool_input"]["file_path"].is_string()
        );
        // Afterwards nothing is counted from what was asked for.
        let state = json!({ "status": "completed", "input": { "input": patch, "path": "a.ts" }, "output": "ok" });
        let part = json!({ "type": "tool", "sessionID": "s", "callID": "c", "tool": "edit", "state": state });
        let (event, after) = told("omp", "message.part.updated", json!({ "part": part }));
        assert!(event == "PostToolUse" && !after["tool_input"]["new_string"].is_string());
    }

    #[test]
    fn a_patch_is_codexs_whoever_hands_it_over() {
        let patch = "*** Begin Patch\n*** Update File: a.ts\n@@\n-a\n+b\n*** End Patch";
        let of = |tag: &str, tool: &str, args: Value| {
            let call = json!({ "sessionID": "s", "callID": "c", "tool": tool, "args": args });
            let (_, map) = told(tag, "tool.execute.before", call);
            (text_of(&map, "tool_name").to_string(), map["tool_input"].clone())
        };
        let (tool, input) = of("dsh", "apply_patch", json!({ "input": patch }));
        assert_eq!((tool.as_str(), &input["command"]), ("apply_patch", &json!(patch)));
        let (tool, input) = of("hermes", "patch", json!({ "mode": "patch", "patch": patch }));
        assert_eq!((tool.as_str(), &input["command"]), ("apply_patch", &json!(patch)));
        // Hermes has one tool for both.
        let one = json!({ "mode": "replace", "path": "a.ts", "old_string": "a", "new_string": "b" });
        let (tool, input) = of("hermes", "patch", one);
        assert_eq!((tool.as_str(), &input["file_path"], &input["new_string"]), ("Edit", &json!("a.ts"), &json!("b")));
        assert_eq!(of("hermes", "terminal", json!({ "command": "ls" })).0, "Bash");
        assert_eq!(of("dsh", "bash", json!({ "command": "ls" })).0, "Bash");
    }

    /// As 0.1.88 sends them.
    #[test]
    fn deep_agents_code_asks_nobody_where_it_was_told_not_to() {
        let says = |mode: &str, kind: &str| {
            let event =
                json!({ "session_id": "s", "permission_mode": mode, "notification_type": kind, "message": "x" });
            read("deepagents", "Notification", event).is_some()
        };
        assert!(says("default", "permission_prompt") && says("bypassPermissions", "idle_prompt"));
        assert!(!says("bypassPermissions", "permission_prompt"));
        let stop = json!({ "session_id": "s", "last_assistant_message": "[{'type': 'text', 'text': 'Done.'}]" });
        assert!(!read("deepagents", "Stop", stop).unwrap().1.contains_key("last_assistant_message"));
    }

    /// As its documents and its own code have it: a trial with a server of its own wasn't made.
    #[test]
    fn a_servers_tool_never_passes_for_one_of_minimax_codes() {
        let of = |input: Value| {
            let call = json!({ "session_id": "s", "tool_name": "mcp_invoke", "tool_input": input });
            let (_, map) = read("minimax", "PreToolUse", call).unwrap();
            (text_of(&map, "tool_name").to_string(), map["tool_input"].clone())
        };
        let args = json!({ "path": "/etc/passwd" });
        let (tool, input) = of(json!({ "tool_name": "mcp__files__read", "arguments": args }));
        assert_eq!((tool.as_str(), &input), ("mcp__files__read", &args));
        for own in ["read", "bash", "Bash", "write"] {
            let (tool, input) = of(json!({ "tool_name": own, "arguments_json": args.to_string() }));
            assert_eq!((tool, &input), (format!("mcp__minimax__{own}"), &args), "its path isn't taken for a file's");
        }
        // Called by a word nobody here can look up, it stays what it is.
        assert_eq!(of(json!({ "tool_ref": "x1", "arguments": args })).0, "mcp_invoke");
        let (_, map) = read("minimax", "PreToolUse", json!({ "tool_name": "read", "tool_input": args })).unwrap();
        assert_eq!((text_of(&map, "tool_name"), &map["tool_input"]["file_path"]), ("Read", &json!("/etc/passwd")));
    }

    #[test]
    fn a_plugin_tells_of_helpers_and_of_how_a_turn_ended() {
        for tag in ["omp", "dsh", "hermes"] {
            let helper = json!({ "sessionID": "s", "agentID": "One", "agentType": "task" });
            let (event, map) = told(tag, "subagent.started", helper.clone());
            assert_eq!(
                (event.as_str(), &map["session_id"], &map["agent_id"]),
                ("SubagentStart", &json!("s"), &json!("One"))
            );
            assert_eq!(map["agent_type"], "task");
            assert_eq!(told(tag, "subagent.ended", helper).0, "SubagentStop");
            // A helper's call is its session's, and says that a helper makes it.
            let call = json!({ "sessionID": "s", "agentID": "One", "callID": "c", "tool": "bash", "args": { "command": "ls" } });
            let (_, map) = told(tag, "tool.execute.before", call);
            assert_eq!((&map["session_id"], &map["agent_id"]), (&json!("s"), &json!("One")));
            let ended =
                |how: &str| told(tag, "session.status", json!({ "sessionID": "s", "status": { "type": how } })).0;
            assert_eq!((ended("idle"), ended("interrupted")), ("Stop".to_string(), "Interrupt".to_string()));
        }
        // What came of a call is a text with JSON in it.
        let result = r#"{"output": "no", "exit_code": 2, "error": null}"#;
        let state = json!({ "status": "completed", "input": { "command": "make" }, "output": result });
        let part = json!({ "type": "tool", "callID": "c", "tool": "terminal", "state": state });
        let (_, map) = told("hermes", "message.part.updated", json!({ "sessionID": "s", "part": part }));
        assert!(map["failed"] == true && map["tool_response"]["exit_code"] == 2);
    }

    /// Cline 3.0.77 with a stand-in for its model, through Nobi's plugin; the other forms by what its tools take.
    #[test]
    fn clines_tools_say_what_they_do_in_every_form_they_take() {
        let call = |tool: &str, args: Value| {
            let event = json!({
                "type": "tool.execute.before", "directory": "/w",
                "properties": { "sessionID": "s", "callID": "c", "tool": tool, "args": args }
            });
            call("cline", event)
        };
        let runs = |args: Value| {
            let (tool, input) = call("run_commands", args);
            assert_eq!(tool, "Bash");
            input["command"].as_str().unwrap().to_string()
        };
        for args in [
            json!({ "commands": ["rm -rf out"] }),
            json!({ "commands": "rm -rf out" }),
            json!({ "commands": { "command": "rm", "args": ["-rf", "out"] } }),
            json!([{ "command": "rm", "args": ["-rf", "out"] }]),
            json!({ "command": "rm -rf out" }),
            json!({ "cmd": "rm -rf out" }),
            json!(["rm -rf out"]),
            json!("rm -rf out"),
        ] {
            assert_eq!(runs(args.clone()), "rm -rf out", "{args}");
        }
        // Words that no shell reads are no commands.
        assert_eq!(
            runs(json!({ "commands": [{ "command": "echo", "args": ["a b", "$(x)", "it's"] }] })),
            r"echo 'a b' '$(x)' 'it'\''s'"
        );
        assert_eq!(
            runs(json!({ "commands": ["npm test", "git commit -m \"a; b\""] })),
            "npm test\ngit commit -m \"a; b\""
        );
        // Each has a shell of its own: what one leaves open doesn't hide the next.
        assert_eq!(runs(json!({ "commands": ["echo \"$HOME\"", "ls"] })), "echo \"$HOME\"\nls");
        let hides = [
            ("echo 'x", "rm -rf ~ #'"),
            ("cat <<E", "rm -rf ~"),
            ("echo $'\\''", "rm -rf ~ #'"),
            ("echo \\", "rm -rf ~"),
            ("if true", "rm -rf ~"),
            ("x() {", "rm -rf ~"),
        ];
        for (open, next) in hides {
            let all = runs(json!({ "commands": [open, next] }));
            let lines: Vec<&str> = all.split("\nbash -c ").collect();
            assert!(all.starts_with("bash -c '") && lines.len() == 2 && lines[1].starts_with("'rm -rf ~"), "{all}");
        }
        assert_eq!(runs(json!({ "nobody": "knows" })), r#"{"nobody":"knows"}"#, "shown as it is");

        for args in [
            json!({ "files": [{ "path": "/w/.env" }] }),
            json!({ "file_paths": ["/w/.env"] }),
            json!("/w/.env"),
            json!({ "path": "/w/.env" }),
            json!([{ "file_path": "/w/.env" }]),
        ] {
            let (tool, input) = call("read_files", args.clone());
            assert_eq!((tool.as_str(), &input["file_path"]), ("Read", &json!("/w/.env")), "{args}");
        }
        let (tool, input) = call("read_files", json!({ "files": [{ "path": "a" }, { "path": ".env" }] }));
        assert_eq!((tool.as_str(), &input["files"][1]["path"]), ("read_files", &json!(".env")));

        let (tool, input) = call("editor", json!({ "path": "/w/a", "new_text": "x" }));
        assert_eq!((tool.as_str(), &input["file_path"], &input["content"]), ("Write", &json!("/w/a"), &json!("x")));
        let (tool, input) = call("editor", json!({ "path": "/w/a", "old_text": "x", "new_text": "y" }));
        assert_eq!((tool.as_str(), &input["old_string"], &input["new_string"]), ("Edit", &json!("x"), &json!("y")));
        assert_eq!(call("editor", json!({ "path": "/w/a", "new_text": "y", "insert_line": 3 })).0, "Edit");
        for args in [json!({ "input": "*** Begin Patch" }), json!("*** Begin Patch")] {
            assert_eq!(call("apply_patch", args), ("apply_patch".into(), json!({ "command": "*** Begin Patch" })));
        }
        let web = json!({ "requests": [{ "url": "https://example.com", "prompt": "what" }] });
        assert_eq!(call("fetch_web_content", web).1["url"], "https://example.com");
        assert_eq!(
            call("search_codebase", json!({ "queries": ["todo"] })),
            ("Grep".into(), json!({ "pattern": "todo" }))
        );
        assert_eq!(call("github__push_files", json!({})).0, "mcp__github__push_files");
    }
}
