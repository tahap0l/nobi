//! An answer that comes over the network bit by bit, whoever sends it: its events, read as they come, to its end.

use std::future::Future;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;

use crate::i18n::pick;

/// Nothing heard for so long: there is nobody any more.
pub const SILENCE: Duration = Duration::from_secs(120);
/// The same for a model on this computer, which is read from the disk first and thinks with whatever there is.
pub const AT_HOME: Duration = Duration::from_secs(300);
/// No event is as long as that, whatever a server sends.
const LONGEST: usize = 32 * 1024 * 1024;
/// More pages than that help nobody.
const MOST_SOURCES: usize = 8;

/// A page that an answer rests on. Whoever searches the web for us wants it shown beside what was found there.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Source {
    pub title: String,
    pub url: String,
}

/// An answer.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Said {
    pub text: String,
    /// The model it comes from, where that is known.
    pub by: String,
    pub sources: Vec<Source>,
    /// There was no more room for it: it ends before its end.
    pub is_cut: bool,
}

impl From<String> for Said {
    fn from(text: String) -> Self {
        Said { text, ..Said::default() }
    }
}

/// What an event of an answer means, whoever sends it: a server, or a program on this computer (`mind::run`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Heard {
    /// More of the answer.
    Part(String),
    /// All of it in one piece, whatever came of it before.
    All(String),
    /// It looks something up: what it said until now was only on the way there.
    Searches,
    /// A page the answer rests on.
    Rests(Source),
    /// That was all of it.
    Whole,
    /// There is no more room for it: this is as far as it comes.
    Full,
    /// It won't answer that; its own words for it, if it has any.
    Refused(String),
    /// Something went wrong there; what, the event says (`makers::trouble`, `mind::why`).
    Failed,
}

/// Why there is no answer.
#[derive(Clone, Debug, PartialEq)]
pub enum Ended {
    /// The user has stopped it.
    Stopped,
    /// It has said nothing for as long as anybody waits.
    Slow,
    /// Whoever sent it was gone in the middle.
    Cut,
    /// It has said that this was all, and that was nothing.
    Empty,
    Refused(String),
    /// The event that said so.
    Failed(Value),
}

/// What the user reads when nothing came for that long, `SILENCE` or `AT_HOME`. Who is slow isn't missing: told so,
/// people went to start an Ollama that was running all the while.
pub fn too_slow(patience: Duration) -> &'static str {
    if patience > SILENCE {
        pick(
            "The model took longer than 5 minutes to answer. Try a smaller model or a shorter text.",
            "Model 5 dakikada yanıt vermedi. Daha küçük bir model ya da daha kısa bir metin dene.",
        )
    } else {
        pick(
            "The model took longer than 2 minutes to answer. Try a smaller model or a shorter text.",
            "Model 2 dakikada yanıt vermedi. Daha küçük bir model ya da daha kısa bir metin dene.",
        )
    }
}

/// How somebody's answer is heard.
#[derive(Clone, Copy)]
pub struct Ear {
    /// What an event means: one may mean several things.
    pub means: fn(&Value) -> Vec<Heard>,
    /// How long it may say nothing.
    pub patience: Duration,
    /// A server of the user's own choosing: its model may think aloud before it answers, and it may hang up
    /// without a word when it is done.
    pub loosely: bool,
}

impl Ear {
    /// What of its words is meant for the user.
    fn spoken(self, text: &str) -> &str {
        if self.loosely {
            after_thinking(text)
        } else {
            text
        }
    }
}

/// The events of an answer: a line of JSON each, as the web has it (`data: {…}`), or bare, as Ollama sends it.
#[derive(Default)]
pub struct Events {
    waits: Vec<u8>,
    /// It is one piece of JSON over as many lines as it likes: who was asked doesn't answer bit by bit.
    in_one: bool,
}

impl Events {
    /// Those that are whole by now.
    pub fn more(&mut self, bytes: &[u8]) -> Vec<Value> {
        self.waits.extend_from_slice(bytes);
        if self.waits.len() > LONGEST {
            self.waits.clear();
        }
        let end = self.waits.iter().rposition(|b| *b == b'\n').filter(|_| !self.in_one);
        let Some(end) = end else { return Vec::new() };
        let whole: Vec<u8> = self.waits.drain(..=end).collect();
        whole.split(|b| *b == b'\n').filter_map(event).collect()
    }

    /// What is left when nothing more comes: one piece, or, whatever was said of it before, lines all the same.
    fn rest(&mut self) -> Vec<Value> {
        let rest = std::mem::take(&mut self.waits);
        event(&rest).map_or_else(|| rest.split(|b| *b == b'\n').filter_map(event).collect(), |one| vec![one])
    }
}

/// Anything but JSON says nothing: the name of an event, a word to keep the line open, `[DONE]`.
fn event(line: &[u8]) -> Option<Value> {
    let line = line.strip_prefix(b"data:").unwrap_or(line);
    serde_json::from_slice(line).ok().filter(Value::is_object)
}

/// What is said once the thinking is done: some servers leave a model's thoughts in its answer, at the
/// beginning and between `<think>` and `</think>`, or without the first of the two.
fn after_thinking(text: &str) -> &str {
    if let Some((_, said)) = text.split_once("</think>") {
        return said.trim_start();
    }
    let begun = text.trim_start();
    let thinks = begun.starts_with("<think>") || (!begun.is_empty() && "<think>".starts_with(begun));
    if thinks {
        ""
    } else {
        text
    }
}

/// Reads an answer to its end and tells of it as it comes. `most`: so many bytes are more than anybody reads. A model
/// that runs in circles would go on for ever, on this computer too: hanging up ends that.
pub async fn read(
    mut answer: reqwest::Response,
    ear: Ear,
    stopped: &AtomicBool,
    most: usize,
    mut told: impl FnMut(&str, &'static str),
) -> Result<Said, Ended> {
    let kind = answer.headers().get(reqwest::header::CONTENT_TYPE).and_then(|kind| kind.to_str().ok());
    let in_one = kind.is_some_and(|kind| kind.starts_with("application/json"));
    let (mut events, mut said) = (Events { in_one, ..Events::default() }, Said::default());
    let whole = |said: Said| {
        let text = ear.spoken(&said.text).trim().to_string();
        if text.is_empty() {
            Err(Ended::Empty)
        } else {
            Ok(Said { text, ..said })
        }
    };
    loop {
        let more = tokio::time::timeout(ear.patience, unless_stopped(stopped, answer.chunk())).await;
        let silent = |_| if said.text.is_empty() { Ended::Slow } else { Ended::Cut };
        let more = more.map_err(silent)?.ok_or(Ended::Stopped)?.map_err(|_| Ended::Cut)?;
        let come = match &more {
            Some(bytes) => events.more(bytes),
            None => events.rest(),
        };
        for event in come {
            for heard in (ear.means)(&event) {
                match heard {
                    Heard::Part(part) => {
                        said.text.push_str(&part);
                        told(ear.spoken(&said.text), "thinks");
                        if said.text.len() > most {
                            return whole(Said { is_cut: true, ..said });
                        }
                    }
                    Heard::Searches => {
                        said.text.clear();
                        told("", "searches");
                    }
                    Heard::Rests(source) => {
                        let is_known = said.sources.iter().any(|known| known.url == source.url);
                        if !is_known && said.sources.len() < MOST_SOURCES {
                            said.sources.push(source);
                        }
                    }
                    Heard::All(text) => return whole(Said { text, ..said }),
                    Heard::Whole => return whole(said),
                    Heard::Full => return whole(Said { is_cut: true, ..said }),
                    Heard::Refused(words) => return Err(Ended::Refused(words)),
                    Heard::Failed => return Err(Ended::Failed(event)),
                }
            }
        }
        if more.is_none() {
            return if ear.loosely { whole(said) } else { Err(Ended::Cut) };
        }
    }
}

/// Waits for `it`; nothing once the user has stopped the question.
pub async fn unless_stopped<T>(stopped: &AtomicBool, it: impl Future<Output = T>) -> Option<T> {
    tokio::pin!(it);
    loop {
        if stopped.load(Ordering::SeqCst) {
            return None;
        }
        if let Ok(done) = tokio::time::timeout(Duration::from_millis(150), &mut it).await {
            return Some(done);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::responses;
    use super::super::server::{events, Answer, Server};
    use super::*;
    use serde_json::json;

    /// What is heard of it by somebody who waits no longer than a second and reads a hundred letters.
    fn heard(answer: Answer) -> Result<Said, Ended> {
        tauri::async_runtime::block_on(async {
            let server = Server::new(vec![answer]).await;
            let client = reqwest::Client::builder().no_proxy().build().unwrap();
            let answer = client.get(&server.at).send().await.unwrap();
            let ear = Ear { means: responses::means, patience: Duration::from_secs(1), loosely: false };
            read(answer, ear, &AtomicBool::new(false), 100, |_, _| {}).await
        })
    }

    #[test]
    fn nobody_waits_for_ever_nor_listens_to_what_has_no_end() {
        let part = |text: &str| json!({"type": "response.output_text.delta", "delta": text});
        let thinks = json!({"type": "response.created"});
        assert_eq!(heard(events(&[thinks]).and_waits()), Err(Ended::Slow), "it is there, and says nothing");
        assert_eq!(heard(events(&[part("Mer")]).and_waits()), Err(Ended::Cut), "gone in the middle");
        let said = heard(events(&vec![part("and again "); 50]).and_waits()).unwrap();
        assert_eq!((said.text.as_str(), said.is_cut), ("and again ".repeat(11).trim_end(), true));
        assert_ne!(too_slow(SILENCE), too_slow(AT_HOME));
    }

    #[test]
    fn events_are_put_together_from_whatever_comes() {
        let mut events = Events::default();
        assert!(events.more(b"event: response.created\ndata: {\"type\":\"resp").is_empty(), "half a line waits");
        let all =
            events.more("onse.created\"}\r\n\r\n: keep-alive\n\ndata: {\"n\":\"Gün\"}\n\ndata: [DONE]\n".as_bytes());
        assert_eq!(all, [json!({"type": "response.created"}), json!({"n": "Gün"})]);
        // Ollama's lines are bare, and a letter may come in two halves.
        let line = "{\"say\":\"ş\"}\n".as_bytes();
        assert!(events.more(&line[..9]).is_empty());
        assert_eq!(events.more(&line[9..]), [json!({"say": "ş"})]);
        // The last line has no end of its own.
        assert!(events.more(b"data: {\"last\":1}").is_empty());
        assert_eq!(events.rest(), [json!({"last": 1})]);
        assert!(events.rest().is_empty());
    }

    #[test]
    fn an_answer_in_one_piece_is_read_as_one() {
        let mut events = Events { in_one: true, ..Events::default() };
        assert!(events.more(b"{\n  \"choices\": [\n").is_empty());
        assert!(events.more(b"  ]\n}\n").is_empty());
        assert_eq!(events.rest(), [json!({"choices": []})]);
        // Some call lines of events by that name.
        assert!(events.more(b"data: {\"n\":1}\n\ndata: {\"n\":2}\n\n").is_empty());
        assert_eq!(events.rest(), [json!({"n": 1}), json!({"n": 2})]);
    }

    #[test]
    fn thoughts_are_not_said() {
        for thinking in ["<", "<think", " \n<think>", "<think>Let me see. The user"] {
            assert_eq!(after_thinking(thinking), "", "{thinking}");
        }
        assert_eq!(after_thinking("<think>\nHm.\n</think>\n\nHello."), "Hello.");
        assert_eq!(after_thinking("Hm.\n</think>\nHello."), "Hello.", "where the server ate the beginning");
        for said in ["Hello.", "<b>Hello</b>", "I think"] {
            assert_eq!(after_thinking(said), said);
        }
    }
}
