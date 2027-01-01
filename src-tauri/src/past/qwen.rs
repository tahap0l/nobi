//! Qwen Code: `~/.qwen/projects/<the folder>/chats/<session>.jsonl`. By its maker's documents and published
//! descriptions: nobody has tried it here. It came from Gemini CLI, and what a message is made of looks like there.

use serde_json::Value;

use super::line::{text, Changed, Line, Voice};
use super::{is_a_number, Reader};
use crate::agent_hooks::Provider;

pub static READER: Reader = Reader {
    agent: "qwen",
    resumes: "qwen --resume",
    root: || crate::agent_hooks::folder_of(Provider::Qwen).join("projects"),
    folders: &["*", "chats"],
    named: |name| name.strip_suffix(".jsonl").filter(|id| is_a_number(id)),
    begins: false,
    again: None,
    folder: |_| None,
    read,
    noise: None,
    printed: Some(r#""type": ?"tool_result""#),
    tells: r#""type": ?"user"|"name": ?"(?:write_file|replace|edit)""#,
    failed: Some(r#""status": ?"(?:error|cancelled)""#),
};

const WRITES: [&str; 3] = ["write_file", "replace", "edit"];

fn read(row: &Value) -> Line<'_> {
    let mut line = Line { folder: text(row, "cwd"), ..Line::default() };
    let at = text(row, "timestamp");
    let parts = || row.pointer("/message/parts").and_then(Value::as_array).into_iter().flatten();
    match text(row, "type") {
        // With a subtype it is a notice, or what a command has brought.
        Some("user") if row.get("subtype").is_none_or(Value::is_null) => {
            parts().filter_map(|part| text(part, "text")).for_each(|words| line.says(Voice::User, words, at));
        }
        Some("assistant") => {
            for part in parts() {
                if let Some(words) = text(part, "text").filter(|_| part.get("thought") != Some(&Value::Bool(true))) {
                    line.says(Voice::Agent, words, at);
                }
                let Some(call) = part.get("functionCall") else { continue };
                let told = call.get("args").unwrap_or(&Value::Null);
                if text(call, "name").is_some_and(|name| WRITES.contains(&name)) {
                    line.files.extend(text(told, "file_path").map(|file| Changed { file, call: text(call, "id") }));
                }
                line.tool(told, at);
            }
        }
        Some("tool_result") => {
            for came in parts().filter_map(|part| part.pointer("/functionResponse/response")) {
                line.tool(came, at);
            }
            let came = row.get("toolCallResult").unwrap_or(&Value::Null);
            if matches!(text(came, "status"), Some("error" | "cancelled")) {
                line.undone.extend(text(came, "callId"));
            }
        }
        Some("system") if text(row, "subtype") == Some("custom_title") => {
            let title = row.pointer("/systemPayload/customTitle").and_then(Value::as_str);
            line.says(Voice::Title, title.unwrap_or_default(), at);
        }
        _ => {}
    }
    line
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn said(row: &Value) -> Vec<(Voice, &str)> {
        read(row).said.into_iter().map(|said| (said.voice, said.text)).collect()
    }

    #[test]
    fn each_kind_of_line_is_read_for_what_it_is() {
        let row =
            |kind: &str, parts: Value| json!({"type": kind, "cwd": "/w", "message": {"role": kind, "parts": parts}});
        let user = row("user", json!([{"text": "fix the login test"}]));
        assert_eq!((said(&user), read(&user).folder), (vec![(Voice::User, "fix the login test")], Some("/w")));
        let mut notice = user.clone();
        notice["subtype"] = "notification".into();
        assert!(said(&notice).is_empty());
        let edit = json!({"functionCall": {"id": "c-1", "name": "edit", "args": {"file_path": "/w/a.ts"}}});
        let call = json!([{"text": "hm", "thought": true}, {"text": "Done."}, edit]);
        let call = row("assistant", call);
        assert_eq!(said(&call), [(Voice::Agent, "Done."), (Voice::Tool, "/w/a.ts")]);
        assert_eq!(read(&call).files, [Changed { file: "/w/a.ts", call: Some("c-1") }]);
        let mut came =
            row("tool_result", json!([{"functionResponse": {"name": "edit", "response": {"output": "Changed."}}}]));
        assert_eq!((said(&came), read(&came).undone), (vec![(Voice::Tool, "Changed.")], vec![]));
        came["toolCallResult"] = json!({"callId": "c-1", "status": "error"});
        assert_eq!(read(&came).undone, ["c-1"]);
        let title = json!({"type": "system", "subtype": "custom_title", "systemPayload": {"customTitle": "Login"}});
        assert_eq!(said(&title), [(Voice::Title, "Login")]);
    }

    #[test]
    fn nothing_odd_stops_it() {
        for odd in [
            json!([]),
            json!({"type": "user"}),
            json!({"type": "user", "message": {"parts": "x"}}),
            json!({"type": "system"}),
            json!({"type": "assistant", "message": {"parts": [null, {"functionCall": 3}, {"text": 4}]}}),
        ] {
            assert!(said(&odd).is_empty(), "{odd}");
        }
    }
}
