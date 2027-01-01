//! Codex: `~/.codex/sessions/<year>/<month>/<day>/rollout-<when>-<session>.jsonl`. Looked at as 0.180 writes it, in a
//! pretend home. Everything stands there twice, as the model got it (`response_item`) and as the screen showed it
//! (`event_msg`): the first is read, and of the second only which files a patch has changed.
//!
//! What was archived (`archived_sessions`) its user has put away. Those it can write in a smaller form
//! (`.jsonl.zst`) are an experiment nobody has switched on: they are passed over.

use serde_json::Value;

use super::line::{patched, text, texts, Changed, Line, Voice};
use super::{is_a_number, Reader};

pub static READER: Reader = Reader {
    agent: "codex",
    resumes: "codex resume",
    root: || crate::agent_hooks::codex_home().join("sessions"),
    folders: &["*", "*", "*"],
    named: |name| {
        let name = name.strip_prefix("rollout-")?.strip_suffix(".jsonl")?;
        name.get(name.len().checked_sub(36)?..).filter(|id| is_a_number(id))
    },
    begins: true,
    again: None,
    folder: |_| None,
    read,
    noise: Some(r#""type": ?"(?:event_msg|world_state|turn_context|token_usage_record|compacted)""#),
    printed: Some(r#""type": ?"(?:function|custom_tool)_call_output""#),
    tells: r#""role": ?"user"|"FileChange"|"patch_apply_end"|\*\*\* (?:Update|Add|Delete) File: "#,
    failed: None,
};

fn read(row: &Value) -> Line<'_> {
    let mut line = Line::default();
    let at = text(row, "timestamp");
    let Some(item) = row.get("payload") else { return line };
    match (text(row, "type"), text(item, "type")) {
        (Some("session_meta"), _) => {
            line.folder = text(item, "cwd");
            line.session = text(item, "id");
            let source = item.get("source");
            line.helper = source.is_some_and(|source| source.get("subagent").is_some())
                || text(item, "thread_source") == Some("subagent");
        }
        (Some("response_item"), Some("message")) => {
            let voice = match text(item, "role") {
                Some("user") => Voice::User,
                Some("assistant") => Voice::Agent,
                _ => return line,
            };
            for words in item.get("content").and_then(Value::as_array).into_iter().flatten() {
                let words = text(words, "text").unwrap_or_default();
                if voice == Voice::Agent || is_typed(words) {
                    line.says(voice, words, at);
                }
            }
        }
        (Some("response_item"), Some("function_call" | "custom_tool_call" | "local_shell_call")) => {
            for told in ["arguments", "input", "action"].iter().filter_map(|key| item.get(key)) {
                line.tool(told, at);
                let mut files = Vec::new();
                texts(told, &mut |text| files.extend(patched(text).map(|file| Changed { file, call: None })));
                line.files.append(&mut files);
            }
        }
        (Some("response_item"), Some("function_call_output" | "custom_tool_call_output")) => {
            line.tool(item.get("output").unwrap_or(&Value::Null), at);
        }
        (Some("event_msg"), _) => {
            let patch = item.get("item").unwrap_or(item);
            let files =
                patch.get("changes").and_then(Value::as_object).into_iter().flatten().map(|(file, _)| file.as_str());
            // The user said no, or it didn't fit.
            let failed = patch.get("success") == Some(&Value::Bool(false))
                || matches!(text(patch, "status"), Some("failed" | "declined"));
            if failed {
                line.undone.extend(files);
            } else {
                line.files.extend(files.map(|file| Changed { file, call: None }));
            }
        }
        _ => {}
    }
    line
}

/// Codex tells the model of the computer, of the project and of much else in the user's name, each in a tag of its own.
fn is_typed(words: &str) -> bool {
    let words = words.trim_start();
    !words.starts_with("# AGENTS.md instructions")
        && !words.strip_prefix('<').is_some_and(|rest| {
            let name = rest.split(['>', ' ', '\n']).next().unwrap_or_default();
            name.len() > 3 && name.bytes().all(|b| b.is_ascii_lowercase() || b == b'_')
                || name.bytes().all(|b| b.is_ascii_uppercase())
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn item(payload: Value) -> Value {
        json!({"timestamp": "2027-01-01T16:31:14.189Z", "type": "response_item", "payload": payload})
    }

    #[test]
    fn what_it_says_in_the_users_name_is_not_theirs() {
        let user = |words: &str| {
            item(json!({"type": "message", "role": "user", "content": [{"type": "input_text", "text": words}]}))
        };
        assert_eq!(read(&user("the cart is off by a cent")).said.len(), 1);
        assert_eq!(read(&user("<b> isn't bold, fix it")).said.len(), 1, "a tag of theirs");
        for other in [
            "<environment_context>\n  <cwd>/w</cwd>",
            "<user_instructions>\n…",
            "# AGENTS.md instructions for /w\n\n<INSTRUCTIONS>",
            "<turn_aborted>\nThe user interrupted",
            "<INSTRUCTIONS>",
        ] {
            assert!(read(&user(other)).said.is_empty(), "{other}");
        }
        let developer = item(json!({"type": "message", "role": "developer", "content": [{"text": "You are Codex"}]}));
        assert!(read(&developer).said.is_empty());
    }

    #[test]
    fn files_are_told_by_a_patch_or_by_what_came_of_it() {
        let patch = "*** Begin Patch\n*** Update File: src/cart.js\n*** End Patch";
        let call = item(json!({"type": "custom_tool_call", "name": "apply_patch", "input": patch}));
        let files = |row: &Value| read(row).files.iter().map(|one| one.file.to_string()).collect::<Vec<_>>();
        assert_eq!(files(&call), ["src/cart.js"]);
        let shell = item(json!({"type": "local_shell_call", "action": {"command": ["apply_patch", patch]}}));
        assert_eq!(files(&shell), ["src/cart.js"]);
        let now = json!({"type": "FileChange", "changes": {"/w/a.js": {}, "/w/b.js": {}}});
        let now = json!({"type": "event_msg", "payload": {"type": "item_completed", "item": now}});
        assert_eq!(files(&now), ["/w/a.js", "/w/b.js"]);
        let before = |success: bool| {
            let patch = json!({"type": "patch_apply_end", "success": success, "changes": {"/w/a.js": {}}});
            json!({"type": "event_msg", "payload": patch})
        };
        assert_eq!((files(&before(true)), read(&before(true)).said), (vec!["/w/a.js".into()], vec![]));
        assert_eq!((files(&before(false)), read(&before(false)).undone), (vec![], vec!["/w/a.js"]));
    }

    #[test]
    fn a_session_another_agent_has_started_is_none_of_the_users() {
        let meta = |more: Value| {
            let mut payload = json!({"id": "0199-a", "cwd": "/w", "source": "cli"});
            payload.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
            json!({"type": "session_meta", "payload": payload})
        };
        let own = meta(json!({}));
        let own = read(&own);
        assert_eq!((own.session, own.folder, own.helper), (Some("0199-a"), Some("/w"), false));
        assert!(read(&meta(json!({"source": {"subagent": {"thread_spawn": {}}}}))).helper);
        assert!(read(&meta(json!({"thread_source": "subagent"}))).helper);
    }

    #[test]
    fn nothing_odd_stops_it() {
        for odd in [
            json!(3),
            json!({}),
            json!({"type": "response_item"}),
            item(json!(null)),
            item(json!({"type": "message", "role": "user"})),
            item(json!({"type": "message", "role": "user", "content": "x"})),
            item(json!({"type": "function_call_output"})),
            json!({"type": "event_msg", "payload": {"changes": 3}}),
            json!({"type": "session_meta", "payload": []}),
        ] {
            let line = read(&odd);
            assert!(line.said.is_empty() && line.files.is_empty(), "{odd}");
        }
    }
}
