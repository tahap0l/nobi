//! The other agents' events in Claude Code's words: the names of their events and
//! tools, and the arguments Nobi reads. Everything after this knows one language.
//!
//! What an agent sends beside that is left in place: the app shows it with the
//! request, so nothing is taken out of what a person approves.

use serde_json::{json, Value};

use crate::table::Row;

pub type Fields = serde_json::Map<String, Value>;
/// An agent's own words, each with Claude Code's.
pub type Names = &'static [(&'static str, &'static str)];
/// Puts an event into Claude Code's words, given the name the agent has for it, and says
/// what it is called there. None for one the island has no name for: it isn't relayed.
pub type Read = fn(&Row, &mut Fields, &str) -> Option<String>;

pub fn text_of<'a>(map: &'a Fields, key: &str) -> &'a str {
    map.get(key).and_then(Value::as_str).unwrap_or_default()
}

/// An agent that says everything as Claude Code does, but for the names of its events.
pub fn renamed(row: &Row, _map: &mut Fields, source: &str) -> Option<String> {
    Some(row.event(source).to_string())
}

/// Claude Code's Monitor runs its command in the shell, and a rule for Bash counts for it
/// there: so it does here, and it is scored and kept like one.
pub fn claude_event(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    if text_of(map, "tool_name") == "Monitor"
        && map.get("tool_input").and_then(|i| i.get("command")).is_some_and(Value::is_string)
    {
        map.insert("tool_name".into(), Value::String("Bash".into()));
    }
    renamed(row, map, source)
}

pub const CURSOR_EVENTS: Names = &[
    ("beforeSubmitPrompt", "UserPromptSubmit"),
    ("beforeShellExecution", "PermissionRequest"),
    ("beforeMCPExecution", "PermissionRequest"),
    ("afterShellExecution", "PostToolUse"),
    ("afterMCPExecution", "PostToolUse"),
    ("sessionStart", "SessionStart"),
    ("sessionEnd", "SessionEnd"),
    ("afterAgentResponse", "Stop"),
];

pub fn cursor_event(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    if !map.contains_key("session_id") {
        if let Some(id) = map
            .get("conversation_id")
            .and_then(|v| v.as_str())
            .or_else(|| map.get("generation_id").and_then(|v| v.as_str()))
        {
            map.insert("session_id".into(), Value::String(id.to_string()));
        }
    }
    if !map.contains_key("cwd") {
        if let Some(cwd) =
            map.get("workspace_roots").and_then(|v| v.as_array()).and_then(|a| a.first()).and_then(|v| v.as_str())
        {
            map.insert("cwd".into(), Value::String(cwd.to_string()));
        }
    }
    match source {
        "beforeShellExecution" | "afterShellExecution" => {
            map.insert("tool_name".into(), Value::String("Bash".into()));
            if let Some(command) = map.get("command").cloned() {
                map.insert("tool_input".into(), json!({"command": command}));
            }
        }
        "beforeMCPExecution" | "afterMCPExecution" => {
            let server = map.get("mcp_server_name").and_then(|v| v.as_str()).unwrap_or("cursor");
            let tool = map.get("tool_name").and_then(|v| v.as_str()).unwrap_or("tool");
            map.insert("tool_name".into(), Value::String(format!("mcp__{server}__{tool}")));
            if let Some(input) =
                map.get("tool_input").and_then(|v| v.as_str()).and_then(|s| serde_json::from_str::<Value>(s).ok())
            {
                map.insert("tool_input".into(), input);
            }
        }
        _ => {}
    }
    renamed(row, map, source)
}

pub const GEMINI_EVENTS: Names = &[
    ("BeforeAgent", "UserPromptSubmit"),
    ("AfterAgent", "Stop"),
    ("BeforeTool", "PreToolUse"),
    ("AfterTool", "PostToolUse"),
    ("PreCompress", "PreCompact"),
];

pub fn gemini_event(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    let asks = gemini_permission(map);
    gemini_tool_names(map);
    if asks {
        return Some("PermissionRequest".into());
    }
    renamed(row, map, source)
}

/// Qwen Code names its events as Claude Code does and its tools as Gemini CLI does.
pub fn qwen_event(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    gemini_tool_names(map);
    asks_them_itself(row, map);
    renamed(row, map, source)
}

/// An agent's own questions and plans want more than a yes: it asks them itself.
pub fn asks_them_itself(row: &Row, map: &mut Fields) {
    if matches!(text_of(map, "tool_name"), "ask_user_question" | "exit_plan_mode" | "AskUserQuestion" | "ExitPlanMode")
    {
        map.insert("nobi_agent".into(), Value::String(row.name.into()));
    }
}

/// Gemini CLI's tools under the names Nobi knows from Claude Code, where the
/// arguments mean the same: the island words them, the history scores them and
/// an edit shows its diff. Any other tool keeps its own name.
fn gemini_tool(name: &str) -> Option<&'static str> {
    Some(match name {
        "run_shell_command" => "Bash",
        "write_file" => "Write",
        // Gemini CLI's edit, and Qwen Code's.
        "replace" | "edit" => "Edit",
        "read_file" => "Read",
        "glob" => "Glob",
        "search_file_content" | "grep_search" => "Grep",
        "google_web_search" => "WebSearch",
        // Gemini CLI's takes the addresses in a `prompt`, Qwen Code's a `url`.
        "web_fetch" => "WebFetch",
        _ => return None,
    })
}

fn gemini_tool_names(map: &mut Fields) {
    // Gemini CLI writes an MCP server and its tool into one name, and says beside
    // it which is which.
    if let Some(name) = map.get("mcp_context").and_then(|of| {
        let part = |key: &str| of.get(key).and_then(Value::as_str).filter(|s| !s.is_empty());
        Some(format!("mcp__{}__{}", part("server_name")?, part("tool_name")?))
    }) {
        map.insert("tool_name".into(), Value::String(name));
        return;
    }
    let Some(name) = map.get("tool_name").and_then(|v| v.as_str()).and_then(gemini_tool) else { return };
    map.insert("tool_name".into(), Value::String(name.into()));
    // Older Gemini CLIs name the file `absolute_path`: the field Nobi reads is
    // added beside it, never in its place.
    if let Some(input) = map.get_mut("tool_input").and_then(|v| v.as_object_mut()) {
        if !input.contains_key("file_path") {
            if let Some(path) = input.get("absolute_path").cloned() {
                input.insert("file_path".into(), path);
            }
        }
    }
}

/// Antigravity's hook input under Claude Code's names. Its JSON is camelCase
/// and names the event `hookEventName`, so the command line says which it is.
/// A turn starts at the first model call (`PreInvocation` number 0, which
/// carries what the user wrote); later calls say nothing new and are dropped.
/// Tools Nobi knows get its names, with its argument keys added beside
/// Antigravity's own.
pub fn antigravity_event(_: &Row, map: &mut Fields, source: &str) -> Option<String> {
    let source = map.get("hookEventName").and_then(|v| v.as_str()).unwrap_or(source).to_string();
    let event = match source.as_str() {
        "SessionStart" => "SessionStart",
        "Stop" => "Stop",
        "PreToolUse" => "PreToolUse",
        "PostToolUse" => "PostToolUse",
        "PreInvocation" => {
            if map.get("invocationNum").and_then(|v| v.as_f64()).unwrap_or(0.0) != 0.0 {
                // It is asked once more with what came of its calls: here it can be told something.
                map.retain(|key, _| {
                    ["conversationId", "rootConversationId", "workspacePaths", "cwd", "agent_name", "nobi_agent"]
                        .contains(&key.as_str())
                });
                return antigravity_place(map).map(|()| "PreModelRequest".into());
            }
            if let Some(text) = map.get("lastUserInput").filter(|v| v.is_string()).cloned() {
                map.entry("prompt").or_insert(text);
            }
            "UserPromptSubmit"
        }
        _ => return None,
    };
    antigravity_place(map)?;
    let call = map.get("toolCall").and_then(|v| v.as_object()).cloned();
    if let Some(call) = call {
        let own = call.get("name").and_then(|v| v.as_str()).unwrap_or_default();
        let (name, keys): (&str, &[(&str, &str)]) = match own {
            "run_command" => ("Bash", &[("CommandLine", "command")]),
            "write_file" | "write_to_file" => ("Write", &[("Path", "file_path"), ("Content", "content")]),
            "edit_file" | "replace_file_content" => {
                ("Edit", &[("Path", "file_path"), ("Target", "old_string"), ("Replacement", "new_string")])
            }
            "read_file" | "view_file" => ("Read", &[("Path", "file_path")]),
            "search_web" => ("WebSearch", &[]),
            "invoke_subagent" => ("Task", &[]),
            other => (other, &[]),
        };
        let mut input = call.get("args").cloned().unwrap_or(Value::Null);
        add_keys(&mut input, keys);
        // A server's tool is called through a tool of its own.
        let of_server =
            (own == "call_mcp_tool").then(|| Some((input["ServerName"].as_str()?, input["ToolName"].as_str()?)));
        if let Some((server, tool)) = of_server.flatten() {
            map.insert("tool_name".into(), Value::String(format!("mcp__{server}__{tool}")));
            map.insert("tool_input".into(), input["Arguments"].clone());
        } else if !name.is_empty() {
            map.insert("tool_name".into(), Value::String(name.into()));
            map.insert("tool_input".into(), input);
        }
        if let Some(id) = call.get("id").filter(|id| id.is_string()) {
            map.entry("tool_use_id").or_insert(id.clone());
        }
    }
    if event == "PostToolUse" {
        if let Some(result) = map.remove("result") {
            map.entry("tool_response").or_insert(result);
        }
        if map.get("error").and_then(Value::as_str).is_some_and(|error| !error.is_empty()) {
            map.insert("failed".into(), Value::Bool(true));
        }
    }
    Some(event.into())
}

/// Which session an event of Antigravity's is of, and where it works. None: it doesn't say.
fn antigravity_place(map: &mut Fields) -> Option<()> {
    if !map.contains_key("session_id") {
        let id = map.get("conversationId").and_then(|v| v.as_str())?.to_string();
        // A helper talks in a conversation of its own, and says whose it is.
        let root =
            map.get("rootConversationId").and_then(|v| v.as_str()).filter(|root| !root.is_empty() && *root != id);
        let root = root.map(str::to_string);
        if root.is_some() {
            map.insert("agent_id".into(), Value::String(id.clone()));
        }
        map.insert("session_id".into(), Value::String(root.unwrap_or(id)));
    }
    if map.get("cwd").and_then(|v| v.as_str()).unwrap_or_default().is_empty() {
        if let Some(root) = map.get("workspacePaths").and_then(|v| v.as_array()).and_then(|a| a.first()).cloned() {
            map.insert("cwd".into(), root);
        }
    }
    Some(())
}

/// Adds Nobi's name for an argument beside the agent's own, never in its place.
pub fn add_keys(input: &mut Value, keys: &[(&str, &str)]) {
    let Some(input) = input.as_object_mut() else { return };
    for (theirs, ours) in keys {
        if !input.contains_key(*ours) {
            if let Some(value) = input.get(*theirs).cloned() {
                input.insert((*ours).into(), value);
            }
        }
    }
}

/// What a plugin knows of the files a call has changed, for `file_changes` in main.rs.
pub const CHANGES: &str = "changes";

/// An OpenCode event, as Nobi's plugin forwards it (`{ type, properties | data,
/// directory }`), rewritten into Claude Code's shape. Both plugin APIs are read:
/// the first one's bus events (`session.status`, `message.part.updated`) and
/// the second one's (`session.tool.called`, …). Only what the island shows is
/// kept — the session, the folder, the tool and its input — and an event that
/// maps to nothing, or names no session, is not relayed.
///
/// Before a call (`tool.execute.before`) the plugin waits for a word, and it passes
/// on what OpenCode itself asks (`permission.asked`), with the call it is about.
///
/// The other plugins of Nobi's speak the same way, and some know more: a helper at work
/// (`agentID` beside the session it works for), how a turn ended, what an edit changed.
pub fn opencode_event(_: &Row, map: &mut Fields, source: &str) -> Option<String> {
    let kind = map.get("type").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or(source).to_string();
    let body = ["properties", "data"]
        .iter()
        .find_map(|key| map.get(*key).filter(|v| v.is_object()).cloned())
        .unwrap_or_else(|| json!({}));
    let text = |path: &[&str]| -> Option<String> {
        let found = path.iter().try_fold(&body, |at, key| at.get(*key))?;
        found.as_str().filter(|s| !s.is_empty()).map(str::to_string)
    };
    let mut tool: Option<(String, Value)> = None;
    let event = match kind.as_str() {
        "session.created" => "SessionStart",
        "session.deleted" => "SessionEnd",
        "session.idle" => "Stop",
        "session.compacted" => "PostCompact",
        "session.status" => match text(&["status", "type"])?.as_str() {
            "busy" => "UserPromptSubmit",
            "idle" => "Stop",
            "interrupted" => "Interrupt",
            _ => return None,
        },
        "subagent.started" => "SubagentStart",
        "subagent.ended" => "SubagentStop",
        "message.part.updated" => {
            if text(&["part", "type"])? != "tool" {
                return None;
            }
            tool = Some((text(&["part", "tool"])?, body["part"]["state"]["input"].clone()));
            // What came of it, for `result.rs`.
            let state = &body["part"]["state"];
            if let Some(output) = state.get("output").or_else(|| state.get("error")) {
                map.insert("tool_response".into(), output.clone());
            }
            map.insert("failed".into(), json!(state["exit"].as_i64().is_some_and(|code| code != 0)));
            if let Some(changes) = state.get("changes").filter(|changes| changes.is_array()) {
                map.insert(CHANGES.into(), changes.clone());
            }
            match text(&["part", "state", "status"])?.as_str() {
                "running" => "PreToolUse",
                "completed" => "PostToolUse",
                "error" => "PostToolUseFailure",
                _ => return None,
            }
        }
        "tool.execute.before" => {
            tool = Some((text(&["tool"])?, body["args"].clone()));
            "PreToolUse"
        }
        "permission.asked" => {
            tool = Some(opencode_asks(&body)?);
            "PermissionRequest"
        }
        "session.execution.started" => "UserPromptSubmit",
        "session.execution.succeeded" | "session.execution.failed" | "session.execution.interrupted" => "Stop",
        "session.compaction.started" => "PreCompact",
        "session.tool.called" | "session.tool.success" | "session.tool.failed" => {
            let name = text(&["tool"]).or_else(|| text(&["tool", "name"])).or_else(|| text(&["name"]))?;
            let input = ["input", "args"].iter().find_map(|key| body.get(*key).cloned()).unwrap_or(Value::Null);
            tool = Some((name, input));
            match kind.as_str() {
                "session.tool.called" => "PreToolUse",
                "session.tool.success" => "PostToolUse",
                _ => "PostToolUseFailure",
            }
        }
        _ => return None,
    };
    let own_id = matches!(kind.as_str(), "session.created" | "session.deleted").then(|| text(&["id"])).flatten();
    let session = [
        &["sessionID"][..],
        &["sessionId"],
        &["session_id"],
        &["part", "sessionID"],
        &["info", "id"],
        &["session", "id"],
    ]
    .iter()
    .find_map(|path| text(path))
    .or(own_id)?;
    let cwd = map
        .get("directory")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| text(&["info", "directory"]))
        .or_else(|| text(&["directory"]));
    for key in ["type", "properties", "data", "directory"] {
        map.remove(key);
    }
    if let Some(call) = text(&["callID"]).or_else(|| text(&["part", "callID"])) {
        map.insert("tool_use_id".into(), Value::String(call));
    }
    for (own, ours) in [("agentID", "agent_id"), ("agentType", "agent_type")] {
        if let Some(helper) = text(&[own]) {
            map.insert(ours.into(), Value::String(helper));
        }
    }
    map.insert("session_id".into(), Value::String(session));
    if let Some(cwd) = cwd {
        map.insert("cwd".into(), Value::String(cwd));
    }
    if let Some((own, mut input)) = tool {
        let name = match own.as_str() {
            "bash" | "shell" => "Bash",
            "edit" => "Edit",
            "write" => "Write",
            "read" => "Read",
            "grep" => "Grep",
            "glob" => "Glob",
            "webfetch" => "WebFetch",
            other => other,
        };
        add_keys(&mut input, &[("filePath", "file_path"), ("oldString", "old_string"), ("newString", "new_string")]);
        map.insert("tool_name".into(), Value::String(name.into()));
        map.insert("tool_input".into(), input);
    }
    Some(event.into())
}

/// What OpenCode asks about: the call, where the plugin saw it start, else what
/// the request itself says. A command comes with its text and an edit with its
/// patch; anything else is named after the permission, with what it covers.
fn opencode_asks(body: &Value) -> Option<(String, Value)> {
    let text = |at: &Value| at.as_str().filter(|s| !s.is_empty()).map(str::to_string);
    if let Some(tool) = text(&body["tool"]) {
        return Some((tool, body["args"].clone()));
    }
    let permission = text(&body["permission"])?;
    let about = &body["metadata"];
    if let ("bash", Some(command)) = (permission.as_str(), text(&about["command"])) {
        return Some((permission, json!({ "command": command })));
    }
    if let ("edit", Some(file)) = (permission.as_str(), text(&about["filepath"])) {
        let change = from_patch(&json!({ "file_path": file, "diff": about["diff"] }));
        return Some((permission, change.map_or_else(|| json!({ "file_path": file }), |(_, input)| input)));
    }
    let mut input = about.as_object().cloned().unwrap_or_default();
    input.insert("patterns".into(), body["patterns"].clone());
    Some((permission, Value::Object(input)))
}

/// Gemini CLI asking the user in its own window: a `Notification` of type
/// `ToolPermission`, which Gemini lets no hook answer. It becomes a request
/// Nobi only shows and records (`nobi_agent`), named from the confirmation's
/// details where they say what runs; otherwise the details go as they came.
fn gemini_permission(map: &mut Fields) -> bool {
    if map.get("notification_type").and_then(|v| v.as_str()) != Some("ToolPermission") {
        return false;
    }
    let details = map.remove("details").unwrap_or(Value::Null);
    let text = |key: &str| details.get(key).and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(str::to_string);
    let named = match details.get("type").and_then(|v| v.as_str()) {
        Some("exec") => text("command").map(|command| ("Bash".to_string(), json!({ "command": command }))),
        Some("edit") => {
            text("filePath").or_else(|| text("fileName")).map(|file| ("Edit".to_string(), json!({ "file_path": file })))
        }
        Some("mcp") => match (text("serverName"), text("toolName")) {
            (Some(server), Some(tool)) => Some((
                format!("mcp__{server}__{tool}"),
                details.get("toolArgs").filter(|v| v.is_object()).cloned().unwrap_or_else(|| json!({})),
            )),
            _ => None,
        },
        _ => None,
    };
    match named {
        Some((tool, input)) => {
            map.insert("tool_name".into(), Value::String(tool));
            map.insert("tool_input".into(), input);
        }
        None if details.is_object() => {
            map.insert("tool_input".into(), details);
        }
        None => {}
    }
    true
}

/// Copilot CLI's hook input. Registered under Claude Code's names, most of its
/// events come with Claude Code's fields; the ones only Copilot has
/// (`PermissionRequest`, `Notification`) keep their own, in camelCase.
///
/// Its `PermissionRequest` runs before every call that could need a permission,
/// whether Copilot would ask about it or not, and says nothing about which. So it
/// is what `PreToolUse` is elsewhere: a call about to run, and a word to be had.
pub fn copilot_event(row: &Row, map: &mut Fields, source: &str) -> Option<String> {
    for (own, ours) in [
        ("sessionId", "session_id"),
        ("toolName", "tool_name"),
        ("toolInput", "tool_input"),
        ("toolArgs", "tool_input"),
        ("toolCallId", "tool_use_id"),
        ("notificationType", "notification_type"),
    ] {
        if let Some(value) = map.remove(own) {
            map.entry(ours).or_insert(value);
        }
    }
    let name = map.get("tool_name").and_then(Value::as_str).unwrap_or_default().to_string();
    let named = match name.as_str() {
        "bash" => "Bash".to_string(),
        "powershell" => "PowerShell".to_string(),
        "create" => "Write".to_string(),
        "edit" => "Edit".to_string(),
        "view" => "Read".to_string(),
        "web_fetch" | "fetch" => "WebFetch".to_string(),
        "web_search" => "WebSearch".to_string(),
        // "server/tool", in a request.
        other => match other.split_once('/').filter(|(server, tool)| !server.is_empty() && !tool.is_empty()) {
            Some((server, tool)) => format!("mcp__{server}__{tool}"),
            None => name.clone(),
        },
    };
    if let Some(input) = map.get_mut("tool_input") {
        add_keys(
            input,
            &[("path", "file_path"), ("file_text", "content"), ("old_str", "old_string"), ("new_str", "new_string")],
        );
        // Its description of a command is in the result and not in the request:
        // without it, the one is known by the other.
        if matches!(named.as_str(), "Bash" | "PowerShell") {
            if let Some(fields) = input.as_object_mut().filter(|fields| fields.contains_key("command")) {
                fields.retain(|key, _| key != "description");
            }
        }
    }
    let written = map.get("tool_input").and_then(from_patch);
    let named = match written {
        Some((tool, input)) if named == "Edit" => {
            map.insert("tool_input".into(), input);
            tool.to_string()
        }
        _ => named,
    };
    if !named.is_empty() {
        map.insert("tool_name".into(), Value::String(named));
    }
    if source == "PermissionRequest" {
        return Some("PreToolUse".into());
    }
    renamed(row, map, source)
}

/// A change to a file that comes as a patch, as the edit it is: what was there and
/// what is to be, the way the card and the rules read it.
fn from_patch(input: &Value) -> Option<(&'static str, Value)> {
    let (file, patch) = (input.get("file_path")?.as_str()?, input.get("diff")?.as_str()?);
    let (mut old, mut new) = (Vec::new(), Vec::new());
    let (mut inside, mut created) = (false, false);
    for line in patch.lines() {
        if line.starts_with("@@") {
            inside = true;
        } else if !inside {
            created |= line.starts_with("new file mode") || line.starts_with("create file mode");
        } else if let Some(text) = line.strip_prefix('+') {
            new.push(text);
        } else if let Some(text) = line.strip_prefix('-') {
            old.push(text);
        } else if !line.starts_with('\\') {
            let text = line.strip_prefix(' ').unwrap_or(line);
            old.push(text);
            new.push(text);
        }
    }
    if !inside {
        return None;
    }
    let (old, new) = (old.join("\n"), new.join("\n"));
    Some(if created {
        ("Write", json!({ "file_path": file, "content": new }))
    } else {
        ("Edit", json!({ "file_path": file, "old_string": old, "new_string": new }))
    })
}
