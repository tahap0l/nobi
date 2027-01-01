//! Claude Code: `~/.claude/projects/<the folder>/<session>.jsonl`, a line for everything that happened. Looked at as
//! 2.1.358 writes it, in a pretend home; older versions write less.
//!
//! Most of a file is nobody's words: the system prompt, the list of tools and whole requests, over and over. Only lines
//! of the type `user` and `assistant` count, and what a session is called.

use serde_json::Value;

use super::line::{text, Changed, Line, Voice};
use super::{is_a_number, Reader};

pub static READER: Reader = Reader {
    agent: "claude",
    resumes: "claude --resume",
    root: || crate::hooks::settings_path().with_file_name("projects"),
    folders: &["*"],
    // Beside them lie `agent-….jsonl`, which older versions wrote for what the agent has others do.
    named: |name| name.strip_suffix(".jsonl").filter(|id| is_a_number(id) && !id.starts_with("agent-")),
    begins: false,
    again: None,
    folder: |_| None,
    read,
    noise: Some(r#"^\{"type": ?"api-request|"attachment": ?\{"type": ?"#),
    printed: Some(r#""type": ?"tool_result""#),
    tells: r#""type": ?"user"|"name": ?"(?:Edit|Write|MultiEdit|NotebookEdit)""#,
    failed: Some(r#""is_error": ?true"#),
};

const WRITES: [&str; 4] = ["Edit", "Write", "MultiEdit", "NotebookEdit"];

fn read(row: &Value) -> Line<'_> {
    let mut line = Line { folder: text(row, "cwd"), ..Line::default() };
    let at = text(row, "timestamp");
    let is = |key: &str| row.get(key).and_then(Value::as_bool) == Some(true);
    let content = row.pointer("/message/content");
    match text(row, "type") {
        Some("custom-title") => line.says(Voice::Title, text(row, "customTitle").unwrap_or_default(), at),
        Some("ai-title") => line.says(Voice::Title, text(row, "aiTitle").unwrap_or_default(), at),
        // Before it gave them titles.
        Some("summary") => line.says(Voice::Title, text(row, "summary").unwrap_or_default(), at),
        Some("user") => {
            // What it tells itself in the user's name, and what it sums a long talk up to.
            let own =
                !is("isMeta") && !is("isCompactSummary") && !is("isSidechain") && !is("isVisibleInTranscriptOnly");
            let own = own && row.pointer("/origin/kind").and_then(Value::as_str).is_none_or(|kind| kind == "human");
            let words = match content {
                Some(Value::String(words)) => vec![words.as_str()],
                Some(Value::Array(blocks)) => blocks.iter().filter_map(|block| text(block, "text")).collect(),
                _ => Vec::new(),
            };
            words.into_iter().filter_map(typed).filter(|_| own).for_each(|words| line.says(Voice::User, words, at));
            let blocks = content.and_then(Value::as_array).into_iter().flatten();
            for block in blocks.filter(|block| text(block, "type") == Some("tool_result")) {
                line.tool(block.get("content").unwrap_or(&Value::Null), at);
                // The user said no, or it didn't work: that file was not changed.
                if block.get("is_error") == Some(&Value::Bool(true)) {
                    line.undone.extend(text(block, "tool_use_id"));
                }
            }
        }
        Some("assistant") => {
            for block in content.and_then(Value::as_array).into_iter().flatten() {
                match text(block, "type") {
                    Some("text") => line.says(Voice::Agent, text(block, "text").unwrap_or_default(), at),
                    Some("tool_use") => {
                        let Some(told) = block.get("input") else { continue };
                        if text(block, "name").is_some_and(|name| WRITES.contains(&name)) {
                            let file = text(told, "file_path").or_else(|| text(told, "notebook_path"));
                            line.files.extend(file.map(|file| Changed { file, call: text(block, "id") }));
                        }
                        line.tool(told, at);
                    }
                    _ => {}
                }
            }
        }
        _ => {}
    }
    line
}

/// What the user has typed, out of what stands in their name; None: nothing. A command of Claude Code's own comes as
/// `<command-name>…` with the words behind it in `<command-args>`, and a line for the shell as `<bash-input>`.
fn typed(words: &str) -> Option<&str> {
    let words = words.trim();
    let within = |tag: &str| {
        let (_, rest) = words.split_once(&format!("<{tag}>"))?;
        rest.split_once(&format!("</{tag}>")).map(|(inside, _)| inside.trim())
    };
    if words.starts_with("<command-") {
        return within("command-args").filter(|args| !args.is_empty());
    }
    if words.starts_with("<bash-input>") {
        return within("bash-input");
    }
    let harness = ["<local-command-", "<bash-std", "<system-reminder>", "<task-notification>", "[Request interrupted"];
    (!harness.iter().any(|tag| words.starts_with(tag))).then_some(words)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::past::line::Said;
    use serde_json::json;

    fn said(row: &Value) -> Vec<(Voice, &str)> {
        read(row).said.into_iter().map(|Said { voice, text, .. }| (voice, text)).collect()
    }

    #[test]
    fn the_users_own_words_are_told_from_what_stands_in_their_name() {
        let user = |content: Value| json!({"type": "user", "message": {"role": "user", "content": content}});
        assert_eq!(said(&user(json!("fix the login test"))), [(Voice::User, "fix the login test")]);
        assert_eq!(said(&user(json!([{"type": "text", "text": "and this"}]))), [(Voice::User, "and this")]);
        assert_eq!(
            said(&user(json!("<command-message>plan</command-message>\n<command-name>/plan</command-name>\n<command-args>the cart</command-args>"))),
            [(Voice::User, "the cart")]
        );
        assert_eq!(said(&user(json!("<bash-input>npm test</bash-input>"))), [(Voice::User, "npm test")]);
        for other in [
            "<command-name>/compact</command-name>\n<command-args></command-args>",
            "<local-command-stdout>Compacted</local-command-stdout>",
            "<bash-stdout>ok</bash-stdout><bash-stderr></bash-stderr>",
            "<system-reminder>\nToday's date is…",
            "<task-notification>done</task-notification>",
            "[Request interrupted by user]",
            "  ",
        ] {
            assert_eq!(said(&user(json!(other))), [], "{other}");
        }
        for flag in ["isMeta", "isCompactSummary", "isSidechain"] {
            let mut row = user(json!("not theirs"));
            row[flag] = true.into();
            assert_eq!(said(&row), [], "{flag}");
        }
        let mut row = user(json!("from another session"));
        row["origin"] = json!({"kind": "peer"});
        assert_eq!(said(&row), []);
        row["origin"] = json!({"kind": "human"});
        assert_eq!(said(&row).len(), 1);
    }

    #[test]
    fn what_it_changed_is_told_by_its_tools() {
        let uses = |name: &str, input: Value| {
            json!({"type": "assistant", "message": {"content": [{"type": "thinking", "thinking": "hm"}, {"type": "text", "text": "Done."},
                {"type": "tool_use", "id": "toolu_1", "name": name, "input": input}]}})
        };
        let row = uses("Edit", json!({"file_path": "/w/a.ts", "old_string": "old", "new_string": "new"}));
        assert_eq!(read(&row).files, [Changed { file: "/w/a.ts", call: Some("toolu_1") }]);
        let all = [(Voice::Agent, "Done."), (Voice::Tool, "/w/a.ts"), (Voice::Tool, "old"), (Voice::Tool, "new")];
        assert_eq!(said(&row), all, "what it thinks is its own");
        assert_eq!(read(&uses("NotebookEdit", json!({"notebook_path": "/w/b.ipynb"}))).files[0].file, "/w/b.ipynb");
        assert!(read(&uses("Read", json!({"file_path": "/w/a.ts"}))).files.is_empty(), "one that it only read");
        let came = |is_error: bool| {
            let came = json!({"type": "tool_result", "tool_use_id": "toolu_1", "content": "no", "is_error": is_error});
            json!({"type": "user", "message": {"content": [came]}})
        };
        assert_eq!((read(&came(true)).undone, read(&came(false)).undone), (vec!["toolu_1"], vec![]));
    }

    #[test]
    fn nothing_odd_stops_it() {
        for odd in [
            json!(null),
            json!([]),
            json!("x"),
            json!({"type": 4}),
            json!({"type": "user"}),
            json!({"type": "user", "message": "x"}),
            json!({"type": "user", "message": {"content": 7}}),
            json!({"type": "user", "message": {"content": [null, 3, {"type": "tool_result"}]}}),
            json!({"type": "assistant", "message": {"content": {"a": 1}}}),
            json!({"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "Edit"}]}}),
            json!({"type": "custom-title"}),
            json!({"type": "something-new", "message": {"content": "x"}}),
        ] {
            assert_eq!(read(&odd).said, [], "{odd}");
        }
    }
}
