//! OpenAI's way of asking and of answering, the Responses API: for the user's ChatGPT plan (`chatgpt.rs`), for a
//! key of OpenAI's, and for OpenRouter, which speaks it too (`makers.rs`).

use serde_json::{json, Value};

use super::heard::{Heard, Source};
use super::{Attached, Question};

/// A question. `search`: what the web is searched with, where it may be (`Question::web`).
pub fn body(model: &str, effort: Option<&str>, what_you_are: &str, question: &Question, search: Value) -> Value {
    let mut content = Vec::new();
    if let Some(it) = question.attached {
        content.push(beside(it));
    }
    content.push(json!({"type": "input_text", "text": question.text}));
    let mut body = json!({
        "model": model,
        "instructions": what_you_are,
        "input": [{"role": "user", "content": content}],
        // Neither question nor answer is kept there for this app.
        "store": false,
        "stream": true,
    });
    if let Some(effort) = effort {
        body["reasoning"] = json!({"effort": effort});
    }
    if question.web {
        body["tools"] = json!([search]);
    }
    body
}

/// A picture or a file as it stands beside the words.
fn beside(it: &Attached) -> Value {
    if it.is_pdf() {
        json!({"type": "input_file", "filename": "file.pdf", "file_data": it.data_url()})
    } else {
        json!({"type": "input_image", "image_url": it.data_url()})
    }
}

pub fn means(event: &Value) -> Vec<Heard> {
    let text = |v: &Value| v.as_str().unwrap_or_default().to_string();
    let one = match event["type"].as_str().unwrap_or_default() {
        "response.output_text.delta" => Heard::Part(text(&event["delta"])),
        "response.output_text.annotation.added" => return rests(&event["annotation"]).into_iter().collect(),
        "response.output_item.added" if is_a_search(&event["item"]["type"]) => Heard::Searches,
        "response.refusal.done" => Heard::Refused(text(&event["refusal"])),
        "response.completed" => Heard::Whole,
        "response.incomplete" if event["response"]["incomplete_details"]["reason"] == "content_filter" => {
            Heard::Refused(String::new())
        }
        "response.incomplete" => Heard::Full,
        "response.failed" | "error" => Heard::Failed,
        // An error alone, in the place of an answer.
        "" if !event["error"].is_null() => Heard::Failed,
        _ => return Vec::new(),
    };
    vec![one]
}

fn is_a_search(kind: &Value) -> bool {
    kind.as_str().is_some_and(|kind| kind.contains("web_search"))
}

/// The page that a note beside the answer names.
pub fn rests(note: &Value) -> Option<Heard> {
    let url = note["url"].as_str().filter(|url| url.starts_with("https://") || url.starts_with("http://"))?;
    let title = note["title"].as_str().unwrap_or_default().trim().to_string();
    Some(Heard::Rests(Source { title, url: url.into() }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_question_says_what_it_is_and_no_more() {
        let question = Question { text: "Why is the sky blue?", attached: None, web: true };
        assert_eq!(
            body("big", Some("low"), "You are…", &question, json!({"type": "web_search"})),
            json!({
                "model": "big", "instructions": "You are…", "store": false, "stream": true,
                "input": [{"role": "user", "content": [{"type": "input_text", "text": "Why is the sky blue?"}]}],
                "reasoning": {"effort": "low"}, "tools": [{"type": "web_search"}],
            })
        );
        // Beside something of the user's own there is no search; a model that knows no levels is told none.
        let own = body("plain", None, "", &Question { web: false, ..question }, json!({"type": "web_search"}));
        assert!(own["tools"].is_null() && own["reasoning"].is_null());
    }

    #[test]
    fn a_picture_and_a_file_come_before_the_words() {
        let with = |mime: &str| {
            let it = Attached { mime: mime.into(), base64: "aGk=".into() };
            let asked = body("m", None, "", &Question { text: "What?", attached: Some(&it), web: false }, Value::Null);
            asked["input"][0]["content"].clone()
        };
        let words = json!({"type": "input_text", "text": "What?"});
        assert_eq!(
            with("image/png"),
            json!([{"type": "input_image", "image_url": "data:image/png;base64,aGk="}, words])
        );
        let file = "data:application/pdf;base64,aGk=";
        assert_eq!(
            with("application/pdf"),
            json!([{"type": "input_file", "filename": "file.pdf", "file_data": file}, words])
        );
    }

    #[test]
    fn an_answer_is_heard_as_it_comes() {
        let of = |v: Value| means(&v);
        assert_eq!(of(json!({"type": "response.output_text.delta", "delta": "Gün"})), [Heard::Part("Gün".into())]);
        assert_eq!(
            of(json!({"type": "response.output_item.added", "item": {"type": "web_search_call"}})),
            [Heard::Searches]
        );
        assert_eq!(of(json!({"type": "response.output_item.added", "item": {"type": "message"}})), []);
        assert_eq!(of(json!({"type": "response.created", "response": {}})), []);
        assert_eq!(of(json!({"type": "response.completed"})), [Heard::Whole]);
        assert_eq!(of(json!({"type": "response.failed", "response": {}})), [Heard::Failed]);
        assert_eq!(of(json!({"type": "error", "code": "server_error"})), [Heard::Failed]);
        assert_eq!(of(json!({"error": {"code": 502, "message": "Provider returned error"}})), [Heard::Failed]);
        let because = |reason: &str| {
            of(json!({"type": "response.incomplete", "response": {"incomplete_details": {"reason": reason}}}))
        };
        assert_eq!(because("max_output_tokens"), [Heard::Full]);
        assert_eq!(because("content_filter"), [Heard::Refused(String::new())]);
        assert_eq!(
            of(json!({"type": "response.refusal.done", "refusal": "I can't help with that."})),
            [Heard::Refused("I can't help with that.".into())]
        );
    }

    #[test]
    fn the_pages_it_rests_on_are_told() {
        let note = |url: &str| {
            json!({"type": "response.output_text.annotation.added",
                   "annotation": {"type": "url_citation", "title": " Example ", "url": url, "start_index": 1}})
        };
        let page = Source { title: "Example".into(), url: "https://example.com/a".into() };
        assert_eq!(means(&note("https://example.com/a")), [Heard::Rests(page)]);
        assert_eq!(means(&note("javascript:alert(1)")), [], "nothing but a page");
        let file = json!({"type": "response.output_text.annotation.added", "annotation": {"type": "file_citation"}});
        assert_eq!(means(&file), []);
    }
}
