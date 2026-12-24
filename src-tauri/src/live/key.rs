//! The user's own OpenAI key as the way to a talk: one request, in which the page's offer goes out and
//! OpenAI's answer comes back. The key stays here; no page and no log line ever has it.

use std::time::Duration;

use serde_json::{json, Value};

use super::Why;
use crate::mind::{keys, Who};

const SESSIONS: &str = "https://api.openai.com/v1/live/sessions";
/// The voice model, the newest first: not every account has that one yet.
const MODELS: [&str; 2] = ["gpt-live-1.2", "gpt-live-1"];
const CONNECTS: Duration = Duration::from_secs(10);
const ANSWERS: Duration = Duration::from_secs(25);

/// The key the user has given Nobi for OpenAI. The system's store may ask the user for it, and wait.
pub fn stored() -> Option<String> {
    keys::read(Who::OpenAi, "").ok().flatten()
}

/// What the page has for the other side: its offer, what the voice is told, and which voice it is ("": any).
#[derive(Clone, Copy)]
pub struct Wants<'a> {
    pub offer: &'a str,
    pub prompt: &'a str,
    pub voice: &'a str,
}

fn session(model: &str, Wants { offer, prompt, voice }: Wants) -> Value {
    let mut session = json!({
        "model": model,
        "instructions": prompt,
        // What the voice asks to have done is the page's to do and to answer.
        "delegation": {"type": "client"},
        // Nothing of the talk is to be kept for looking at it later.
        "store": false,
    });
    if !voice.is_empty() {
        session["audio"] = json!({"output": {"voice": voice}});
    }
    json!({"session": session, "transport": {"type": "webrtc", "sdp": offer}})
}

/// Has the page's offer answered. Gives the answer, and which model it is.
pub async fn call(key: &str, wants: Wants<'_>) -> Result<(String, &'static str), Why> {
    let address = crate::listen::tried("NOBI_LIVE_AT");
    call_at(address.as_deref().unwrap_or(SESSIONS), key, wants).await
}

async fn call_at(address: &str, key: &str, mut wants: Wants<'_>) -> Result<(String, &'static str), Why> {
    let client = reqwest::Client::builder()
        .connect_timeout(CONNECTS)
        .timeout(ANSWERS)
        // What is told to OpenAI, and this computer's addresses, go nowhere on from there.
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| Why::new("offline", "no client"))?;
    let mut older = MODELS.into_iter().skip(1);
    let mut model = MODELS[0];
    loop {
        // reqwest's own words for what went wrong name the address, and are of no use to anybody.
        let reply = match client.post(address).bearer_auth(key).json(&session(model, wants)).send().await {
            Ok(reply) => reply,
            Err(err) if err.is_timeout() && !err.is_connect() => return Err(Why::new("late", "")),
            Err(_) => return Err(Why::new("offline", "")),
        };
        let status = reply.status();
        let said: Value = reply.json().await.unwrap_or_default();
        if status.is_success() {
            let answer = said["transport"]["sdp"].as_str().filter(|sdp| !sdp.is_empty());
            return answer
                .map(|sdp| (sdp.to_string(), model))
                .ok_or_else(|| Why::new("late", "no answer in the reply"));
        }
        let why = Why::refused(status.as_u16(), &said, "");
        if why.code.ends_with("model_not_found") {
            model = older.next().ok_or(why)?;
        } else if status == 400 && !wants.voice.is_empty() {
            // OpenAI may have that voice no longer: better another one than none.
            wants.voice = "";
        } else {
            return Err(why);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::TcpListener;

    fn wants(voice: &'static str) -> Wants<'static> {
        Wants { offer: "v=0 offer", prompt: "Be kind.", voice }
    }

    /// Answers one request after another with these, and gives what was asked.
    fn far_end(replies: Vec<(u16, &'static str)>) -> (String, std::thread::JoinHandle<Vec<(String, Value)>>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}/v1/live/sessions", listener.local_addr().unwrap());
        let served = std::thread::spawn(move || {
            let mut asked = Vec::new();
            for (status, body) in replies {
                let (mut stream, _) = listener.accept().unwrap();
                let mut from = BufReader::new(stream.try_clone().unwrap());
                let (mut length, mut key) = (0, String::new());
                for line in from.by_ref().lines().map_while(Result::ok).take_while(|line| !line.is_empty()) {
                    let low = line.to_lowercase();
                    if let Some(n) = low.strip_prefix("content-length:") {
                        length = n.trim().parse().unwrap();
                    }
                    if low.starts_with("authorization:") {
                        key = line;
                    }
                }
                let mut body_in = vec![0; length];
                from.read_exact(&mut body_in).unwrap();
                asked.push((key, serde_json::from_slice(&body_in).unwrap()));
                let head = format!("HTTP/1.1 {status} x\r\ncontent-type: application/json\r\nconnection: close\r\ncontent-length: {}\r\n\r\n", body.len());
                stream.write_all(format!("{head}{body}").as_bytes()).unwrap();
            }
            asked
        });
        (address, served)
    }

    #[test]
    fn the_offer_goes_out_and_the_answer_comes_back() {
        let ok = r#"{"session":{"id":"live_1"},"transport":{"type":"webrtc","sdp":"v=0 answer"}}"#;
        let (address, served) = far_end(vec![(201, ok)]);
        let answer = tauri::async_runtime::block_on(call_at(&address, "sk-test", wants("yaz")));
        assert_eq!(answer, Ok(("v=0 answer".into(), MODELS[0])));
        let asked = served.join().unwrap();
        let (key, body) = &asked[0];
        assert!(key.ends_with("Bearer sk-test"));
        assert_eq!(body["transport"], json!({"type": "webrtc", "sdp": "v=0 offer"}));
        assert_eq!(body["session"]["instructions"], "Be kind.");
        assert_eq!(body["session"]["audio"]["output"]["voice"], "yaz");
        assert_eq!(body["session"]["delegation"]["type"], "client");
        assert_eq!(body["session"]["store"], false);
    }

    #[test]
    fn a_turn_to_somewhere_else_is_not_followed() {
        let other = TcpListener::bind("127.0.0.1:0").unwrap();
        other.set_nonblocking(true).unwrap();
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}/v1/live/sessions", listener.local_addr().unwrap());
        let to = other.local_addr().unwrap();
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut some = [0; 4096];
            let _ = stream.read(&mut some);
            let head = format!("HTTP/1.1 307 Elsewhere\r\nlocation: http://{to}/\r\nconnection: close\r\n");
            let _ = stream.write_all(format!("{head}content-length: 0\r\n\r\n").as_bytes());
        });
        let answer = tauri::async_runtime::block_on(call_at(&address, "sk-test", wants("")));
        assert_eq!(answer.unwrap_err().code, "refused:307");
        assert!(other.accept().is_err(), "nobody came there");
    }

    #[test]
    fn an_account_without_the_newest_model_gets_the_one_before() {
        let none = r#"{"error":{"type":"invalid_request_error","code":"model_not_found","message":"no such"}}"#;
        let ok = r#"{"transport":{"type":"webrtc","sdp":"v=0 answer"}}"#;
        let (address, served) = far_end(vec![(404, none), (201, ok)]);
        let answer = tauri::async_runtime::block_on(call_at(&address, "sk-test", wants("")));
        assert_eq!(answer.unwrap().1, MODELS[1]);
        let asked: Vec<_> = served.join().unwrap().iter().map(|(_, body)| body["session"]["model"].clone()).collect();
        assert_eq!(asked, MODELS);
    }

    #[test]
    fn a_voice_openai_does_not_know_is_no_reason_not_to_talk() {
        let unknown = r#"{"error":{"type":"invalid_request_error","code":"invalid_value","param":"voice"}}"#;
        let ok = r#"{"transport":{"type":"webrtc","sdp":"v=0 answer"}}"#;
        let (address, served) = far_end(vec![(400, unknown), (201, ok)]);
        let answer = tauri::async_runtime::block_on(call_at(&address, "sk-test", wants("gone")));
        assert_eq!(answer.unwrap().1, MODELS[0]);
        let asked = served.join().unwrap();
        assert_eq!(asked[0].1["session"]["audio"]["output"]["voice"], "gone");
        assert_eq!(asked[1].1["session"]["audio"], Value::Null, "OpenAI's first choice then");
    }

    #[test]
    fn a_refusal_carries_its_status_and_openais_word_for_it() {
        let run = |status, body| {
            let (address, served) = far_end(vec![(status, body)]);
            let answer = tauri::async_runtime::block_on(call_at(&address, "sk-test", wants("")));
            served.join().unwrap();
            answer.unwrap_err()
        };
        let quota = r#"{"error":{"type":"insufficient_quota","code":"insufficient_quota","message":"You exceeded"}}"#;
        assert_eq!(run(429, quota).code, "refused:429:insufficient_quota");
        // The message has a part of the key in it: it goes nowhere.
        let key = r#"{"error":{"code":"invalid_api_key","message":"Incorrect API key provided: sk-t**st"}}"#;
        assert_eq!(run(401, key), Why { code: "refused:401:invalid_api_key".into(), said: String::new() });
        assert_eq!(run(500, "not json").code, "refused:500");
        assert_eq!(run(201, "{}").code, "late");
        let nobody = tauri::async_runtime::block_on(call_at("http://127.0.0.1:9/", "sk-test", wants("")));
        assert_eq!(nobody.unwrap_err().code, "offline");
    }
}
