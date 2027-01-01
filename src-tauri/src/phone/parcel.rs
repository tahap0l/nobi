//! Files there and back: a picture that its user sends from the phone, and what they have asked for by its name: a diff,
//! a picture an agent has made. Both go by Telegram's own server and by no other.

use std::time::Duration;

use serde::Deserialize;
use serde_json::{json, Value};

use super::{fresh_word, Line, Paired, Sent, Trouble, LONGEST_ANSWER};
use crate::picture_head;

/// What a bot may fetch.
pub const MOST_IN: usize = 20 << 20;
/// What Telegram takes for a picture; a larger one goes as a file.
const MOST_PICTURE: usize = 10 << 20;
/// A picture's sides together, and how much longer one may be than the other.
const SIDES: u32 = 10_000;
const LONG: u32 = 20;
/// The largest file that goes there.
pub const MOST_OUT: usize = 20 << 20;
/// A phone's connection is slow, and so may be the computer's.
const PATIENCE: Duration = Duration::from_secs(60);

#[derive(Deserialize)]
struct Lies {
    file_path: Option<String>,
}

/// A way on Telegram's server, as it names one: `photos/file_12.jpg`. Nothing that leads anywhere else.
fn is_a_way(path: &str) -> bool {
    let plain = |part: &str| {
        !part.is_empty()
            && !part.starts_with('.')
            && part.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-' | b'.'))
    };
    path.len() <= 200 && path.split('/').all(plain)
}

/// What a file is called there: its own name, and nothing that could end the line it stands in.
fn called(name: &str) -> String {
    let own = name.rsplit(['/', '\\']).next().unwrap_or_default();
    let plain = |c: char| if c.is_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '_' };
    let name: String = own.chars().map(plain).collect();
    let skip = name.chars().count().saturating_sub(80);
    let name: String = name.chars().skip(skip).collect();
    if name.is_empty() {
        "file".into()
    } else {
        name
    }
}

/// A form with one file in it. `mark`: 128 random bits, which stand in no file.
fn form(fields: &[(&str, String)], file: (&str, &str, &str, &[u8]), mark: &str) -> Vec<u8> {
    let (field, name, mime, bytes) = file;
    let mut out = Vec::with_capacity(bytes.len() + 1_024);
    for (key, value) in fields {
        let part = format!("--{mark}\r\nContent-Disposition: form-data; name=\"{key}\"\r\n\r\n{value}\r\n");
        out.extend_from_slice(part.as_bytes());
    }
    let head = format!(
        "--{mark}\r\nContent-Disposition: form-data; name=\"{field}\"; filename=\"{}\"\r\nContent-Type: {mime}\r\n\r\n",
        called(name)
    );
    out.extend_from_slice(head.as_bytes());
    out.extend_from_slice(bytes);
    out.extend_from_slice(format!("\r\n--{mark}--\r\n").as_bytes());
    out
}

impl Line {
    /// The bytes of a file somebody has sent to the bot, `most` of them at most.
    pub(super) async fn fetch(&self, token: &str, file: &str, most: usize) -> Result<Vec<u8>, Trouble> {
        let lies: Lies = self.ask(token, "getFile", &json!({ "file_id": file })).await?;
        let path = lies.file_path.filter(|path| is_a_way(path)).ok_or(Trouble::Refused)?;
        let http = self.http.as_ref().ok_or(Trouble::Offline)?;
        let sent = http.get(format!("{}/file/bot{token}/{path}", self.base)).timeout(PATIENCE).send().await;
        let mut response = sent.map_err(|_| Trouble::Offline)?;
        if response.status().as_u16() != 200 {
            return Err(Trouble::Refused);
        }
        let mut bytes = Vec::new();
        while let Some(part) = response.chunk().await.map_err(|_| Trouble::Offline)? {
            if bytes.len() + part.len() > most {
                return Err(Trouble::Refused);
            }
            bytes.extend_from_slice(&part);
        }
        Ok(bytes)
    }

    async fn hand(&self, to: &Paired, way: (&str, &str), name: &str, mime: &str, bytes: &[u8]) -> Result<i64, Trouble> {
        let (method, field) = way;
        let http = self.http.as_ref().ok_or(Trouble::Offline)?;
        let mark = fresh_word().ok_or(Trouble::Refused)?;
        let body = form(&[("chat_id", to.chat.to_string())], (field, name, mime, bytes), &mark);
        let asked = http
            .post(format!("{}/bot{}/{method}", self.base, to.token))
            .header("content-type", format!("multipart/form-data; boundary={mark}"))
            .timeout(PATIENCE)
            .body(body);
        self.answer::<Sent>(asked, LONGEST_ANSWER).await.map(|(sent, _)| sent.message_id)
    }

    /// A text as a file.
    pub(super) async fn hand_text(&self, to: &Paired, name: &str, text: &str) -> Result<i64, Trouble> {
        self.hand(to, ("sendDocument", "document"), name, "text/plain; charset=utf-8", text.as_bytes()).await
    }

    /// A picture, which `picture_head` has passed.
    pub(super) async fn hand_picture(&self, to: &Paired, name: &str, bytes: &[u8]) -> Result<i64, Trouble> {
        let head = picture_head::passes(bytes).map_err(|_| Trouble::Refused)?;
        let (short, long) = (head.wide.min(head.tall), head.wide.max(head.tall));
        let as_picture = bytes.len() <= MOST_PICTURE
            && head.mime != "image/gif"
            && head.wide.saturating_add(head.tall) <= SIDES
            && long <= short.saturating_mul(LONG);
        let way = if as_picture { ("sendPhoto", "photo") } else { ("sendDocument", "document") };
        self.hand(to, way, name, head.mime, bytes).await
    }
}

/// The largest of the sizes a photo comes in, or a picture sent as a file: its number there, and how large it says it is.
pub(super) fn picture_of(photo: &[Value], document: Option<&Value>) -> Option<(String, u64)> {
    let of = |one: &Value| {
        let id = one["file_id"].as_str().filter(|id| !id.is_empty() && id.len() <= 300)?;
        Some((id.to_string(), one["file_size"].as_u64().unwrap_or_default()))
    };
    let wide = |one: &&Value| one["width"].as_u64().unwrap_or_default();
    photo.iter().max_by_key(wide).and_then(of).or_else(|| {
        let is_one = |one: &&Value| one["mime_type"].as_str().is_some_and(|mime| mime.starts_with("image/"));
        document.filter(is_one).and_then(of)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_way_leads_nowhere_else() {
        for way in ["photos/file_12.jpg", "documents/file_3", "a-b_c.png"] {
            assert!(is_a_way(way), "{way}");
        }
        for other in [
            "",
            "/etc/passwd",
            "../x",
            "a/../b",
            "a//b",
            "a/",
            "a?b",
            "a#b",
            "a b",
            "a%2e%2e/b",
            "https://x.example/a",
            "a\\b",
        ] {
            assert!(!is_a_way(other), "{other}");
        }
        assert!(!is_a_way(&"a".repeat(201)));
    }

    #[test]
    fn a_form_says_what_it_holds_and_no_name_ends_its_line() {
        let form = form(
            &[("chat_id", "77".into())],
            ("document", "src/a\"\r\nContent-Type: x\r\n\r\n.diff", "text/plain", b"+ a\r\n--mark"),
            "0123",
        );
        let text = String::from_utf8(form).unwrap();
        assert_eq!(
            text,
            "--0123\r\nContent-Disposition: form-data; name=\"chat_id\"\r\n\r\n77\r\n\
             --0123\r\nContent-Disposition: form-data; name=\"document\"; \
             filename=\"a___Content-Type__x____.diff\"\r\nContent-Type: text/plain\r\n\r\n\
             + a\r\n--mark\r\n--0123--\r\n"
        );
        assert_eq!((called("dükkân.ts").as_str(), called("a/").as_str()), ("dükkân.ts", "file"));
        assert!(called(&format!("{}.diff", "x".repeat(300))).ends_with(".diff"));
    }

    #[test]
    fn the_largest_size_of_a_photo_counts_and_no_other_file() {
        let sizes = [json!({ "file_id": "s", "width": 90 }), json!({ "file_id": "l", "width": 1280, "file_size": 5 })];
        assert_eq!(picture_of(&sizes, None), Some(("l".into(), 5)));
        let png = json!({ "file_id": "d", "mime_type": "image/png", "file_name": "a.png" });
        assert_eq!(picture_of(&[], Some(&png)).map(|(id, _)| id).as_deref(), Some("d"));
        for other in [json!({ "file_id": "d", "mime_type": "application/pdf" }), json!({ "file_id": 5 }), json!("x")] {
            assert_eq!(picture_of(&[], Some(&other)), None);
        }
    }
}
