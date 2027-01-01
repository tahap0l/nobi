//! Gemini CLI: `~/.gemini/tmp/<the project>/chats/session-<when>-<eight signs>.jsonl`, and in older versions one
//! document each (`.json`). By its maker's documents and published descriptions: nobody has tried it here.
//!
//! The first line says what it is, then follows one for each message. Until October 2026 it wrote all of them again
//! after every turn (`$set`): files of hundreds of megabytes with a few hundred lines in them.

use std::path::Path;

use serde_json::Value;

use super::line::{text, Changed, Line, Voice};
use super::Reader;
use crate::agent_hooks::Provider;

pub static READER: Reader = Reader {
    agent: "gemini",
    resumes: "gemini --resume",
    root: || crate::agent_hooks::folder_of(Provider::Gemini).join("tmp"),
    folders: &["*", "chats"],
    // The name has the first eight signs of the session's number: the lines say all of it.
    named: |name| {
        name.strip_prefix("session-").filter(|_| name.ends_with(".jsonl") || name.ends_with(".json")).map(|_| "")
    },
    begins: true,
    again: Some(r#"^\{"\$set": ?\{[^\[]{0,400}"messages": ?\["#),
    folder: |path| {
        // The path, in a file of its own beside the sessions' folder.
        let root = crate::sys::read_at_most(&path.parent()?.parent()?.join(".project_root"), 8_192)?;
        Some(String::from_utf8(root).ok()?.trim().to_string())
    },
    read,
    noise: None,
    printed: None,
    tells: r#""type": ?"user"|"name": ?"(?:write_file|replace|edit)""#,
    failed: None,
};

const WRITES: [&str; 3] = ["write_file", "replace", "edit"];

pub fn is_a_document(path: &Path) -> bool {
    path.extension().is_some_and(|ending| ending == "json")
}

fn read(row: &Value) -> Line<'_> {
    let set = row.get("$set");
    let whole = set.unwrap_or(row);
    let mut line = Line {
        session: text(whole, "sessionId"),
        folder: whole.pointer("/directories/0").and_then(Value::as_str),
        helper: text(whole, "kind") == Some("subagent"),
        ..Line::default()
    };
    line.says(Voice::Title, text(whole, "summary").unwrap_or_default(), None);
    match whole.get("messages").and_then(Value::as_array) {
        Some(all) => all.iter().for_each(|one| message(one, &mut line)),
        None if set.is_none() => message(row, &mut line),
        None => {}
    }
    line
}

fn message<'a>(one: &'a Value, line: &mut Line<'a>) {
    let at = text(one, "timestamp");
    match text(one, "type") {
        Some("user") => {
            // As it was typed; `content` may have the files in it that it speaks of.
            let words = one.get("displayContent").or_else(|| one.get("content"));
            match words {
                Some(Value::String(words)) => typed(words, line, at),
                Some(Value::Array(parts)) => {
                    let mut own = true;
                    for words in parts.iter().filter_map(|part| part.as_str().or_else(|| text(part, "text"))) {
                        own &= !words.trim_start().starts_with("--- Content from referenced files ---");
                        if own {
                            typed(words, line, at);
                        } else {
                            line.says(Voice::Tool, words, at);
                        }
                    }
                }
                _ => {}
            }
        }
        Some("gemini") => {
            match one.get("content") {
                Some(Value::String(words)) => line.says(Voice::Agent, words, at),
                Some(Value::Array(parts)) => {
                    let said = parts.iter().filter(|part| part.get("thought") != Some(&Value::Bool(true)));
                    said.filter_map(|part| text(part, "text")).for_each(|words| line.says(Voice::Agent, words, at));
                }
                _ => {}
            }
            for call in one.get("toolCalls").and_then(Value::as_array).into_iter().flatten() {
                let told = call.get("args").unwrap_or(&Value::Null);
                let worked = text(call, "status").is_none_or(|status| status == "success");
                if worked && text(call, "name").is_some_and(|name| WRITES.contains(&name)) {
                    line.files.extend(text(told, "file_path").map(|file| Changed { file, call: None }));
                }
                line.tool(told, at);
                // What it printed stands there twice, for the model and for the screen.
                line.tool(call.get("result").or_else(|| call.get("resultDisplay")).unwrap_or(&Value::Null), at);
            }
        }
        _ => {}
    }
}

/// What the program tells the model of the computer comes in the user's name, too.
fn typed<'a>(words: &'a str, line: &mut Line<'a>, at: Option<&'a str>) {
    let begins = words.trim_start();
    if !begins.starts_with("<session_context>") && !begins.starts_with("This is the Gemini CLI. We are setting up") {
        line.says(Voice::User, words, at);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_message_is_read_from_a_line_from_a_list_and_from_a_document() {
        let one = json!({"id": "a", "timestamp": "2026-12-10T09:00:00.000Z", "type": "user",
            "content": [{"text": "fix the login test"}]});
        let two = json!({"id": "b", "timestamp": "2026-12-10T09:00:09.000Z", "type": "gemini", "content": "Done.",
            "thoughts": [{"subject": "hm"}], "toolCalls": [{"id": "c", "name": "replace",
                "args": {"file_path": "/w/login.test.ts", "new_string": "expect(1)"},
                "result": [{"functionResponse": {"response": {"output": "Changed."}}}], "resultDisplay": "Changed."}]});
        assert_eq!((read(&one).said[0].voice, read(&one).said[0].text), (Voice::User, "fix the login test"));
        let second = read(&two);
        assert_eq!(second.files[0].file, "/w/login.test.ts");
        let said: Vec<_> = second.said.iter().map(|said| (said.voice, said.text)).collect();
        let tool = |text| (Voice::Tool, text);
        assert_eq!(said, [(Voice::Agent, "Done."), tool("/w/login.test.ts"), tool("expect(1)"), tool("Changed.")]);
        for all in [
            json!({"sessionId": "s-1", "kind": "main", "directories": ["/w"], "messages": [one, two]}),
            json!({"$set": {"sessionId": "s-1", "directories": ["/w"], "messages": [one, two]}}),
        ] {
            let line = read(&all);
            assert_eq!((line.said.len(), line.session, line.folder, line.helper), (5, Some("s-1"), Some("/w"), false));
        }
        assert!(read(&json!({"sessionId": "s-2", "kind": "subagent"})).helper);
    }

    #[test]
    fn files_that_go_along_with_a_line_are_not_the_users_words() {
        let parts = json!({"type": "user", "content": [{"text": "what is in @a.ts"},
            {"text": "\n--- Content from referenced files ---"}, {"text": "login"}]});
        let voices: Vec<_> = read(&parts).said.iter().map(|said| said.voice).collect();
        assert_eq!(voices, [Voice::User, Voice::Tool, Voice::Tool]);
        let both =
            json!({"type": "user", "content": [{"text": "a whole file"}], "displayContent": [{"text": "@a.ts"}]});
        assert_eq!(read(&both).said[0].text, "@a.ts");
        assert!(read(&json!({"type": "user", "content": "<session_context>\nToday is"})).said.is_empty());
    }

    #[test]
    fn lines_that_say_everything_again_are_known_without_reading_them() {
        let again = regex::bytes::Regex::new(READER.again.unwrap()).unwrap();
        assert!(again.is_match(br#"{"$set":{"lastUpdated":"2026-09-01T10:00:00.000Z","messages":[{"id":"#));
        assert!(!again.is_match(br#"{"$set":{"lastUpdated":"2026-09-01T10:00:00.000Z"}}"#));
        assert!(!again.is_match(br#"{"id":"a","type":"user","content":"{\"$set\":{\"messages\":["}"#));
    }

    #[test]
    fn nothing_odd_stops_it() {
        for odd in [
            json!(null),
            json!({"$set": 3}),
            json!({"$rewindTo": "a"}),
            json!({"messages": {"a": 1}}),
            json!({"type": "user"}),
            json!({"type": "gemini", "content": 3, "toolCalls": [null, {}, {"name": "replace"}]}),
            json!({"type": "info", "content": "x"}),
        ] {
            assert!(read(&odd).said.is_empty(), "{odd}");
        }
    }
}
