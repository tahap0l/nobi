//! Asks a calendar's server for its file. The address is a password (whoever has it reads the calendar), and
//! `reqwest`'s errors name what was asked: none of them leaves this file.

use std::time::Duration;

use reqwest::header::{HeaderMap, HeaderName, ACCEPT, ETAG, IF_MODIFIED_SINCE, IF_NONE_MATCH, LAST_MODIFIED};
use reqwest::{redirect, Client, Url};

/// What went wrong, as the code Settings has words for.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Trouble {
    /// What was typed is no address.
    Address,
    /// There is something else at the address, mostly a web page.
    Page,
    /// The server knows the calendar no more, or no longer gives it out.
    Gone,
    /// No answer, or none that says anything of the calendar.
    Away,
    Large,
    /// The credential store did not take the address, or doesn't give it back.
    Store,
    /// It is there already.
    Known,
    /// There is no room for another one.
    Many,
}

impl Trouble {
    pub fn code(self) -> &'static str {
        match self {
            Self::Address => "address",
            Self::Page => "page",
            Self::Gone => "gone",
            Self::Away => "away",
            Self::Large => "large",
            Self::Store => "store",
            Self::Known => "known",
            Self::Many => "many",
        }
    }
}

const PATIENCE: Duration = Duration::from_secs(10);
/// For all of it: a large calendar on a slow line takes its time.
const IN_ALL: Duration = Duration::from_secs(60);
/// Twenty years of meetings are some 7 MB.
pub const LARGEST: usize = 10 << 20;
const MOST_TURNS: usize = 5;
/// Windows keeps no longer a secret.
const LONGEST: usize = 1_200;

/// What was typed as the address to ask, always by https: "webcal:" only says that it is a calendar's.
pub fn address(typed: &str) -> Option<String> {
    let typed = typed.trim().trim_matches(['<', '>', '"']);
    let rest = typed.split_once("://").map_or(Some(typed), |(scheme, rest)| {
        let scheme = scheme.to_ascii_lowercase();
        matches!(scheme.as_str(), "https" | "http" | "webcal" | "webcals").then_some(rest)
    })?;
    // Outlook gives out two that differ in this alone, and the page is the first of them.
    let rest = rest.strip_suffix("/calendar.html").map_or(rest.to_string(), |rest| format!("{rest}/calendar.ics"));
    let address = format!("https://{rest}");
    let url = Url::parse(&address).ok()?;
    let real = url.host_str()?.contains('.') && url.path().len() > 1;
    (real && address.len() <= LONGEST && !address.contains(char::is_whitespace)).then_some(address)
}

/// Where it is asked: all of an address that may be shown.
pub fn host(address: &str) -> String {
    Url::parse(address).ok().and_then(|url| url.host_str().map(str::to_string)).unwrap_or_default()
}

/// Whose calendar it is, as a mail address, where the address says so (Google's own do).
pub fn owner(address: &str) -> String {
    let after = address.split_once("/ical/").map_or("", |(_, rest)| rest);
    let name = after.split('/').next().unwrap_or("").replace("%40", "@").to_ascii_lowercase();
    if name.contains('@') {
        name
    } else {
        String::new()
    }
}

/// What the server called the copy it gave: asked with it, it can answer that nothing is new.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Since {
    tag: Option<String>,
    changed: Option<String>,
}

#[derive(Debug, PartialEq)]
pub enum Got {
    New(Vec<u8>, Since),
    /// The copy at hand is still what it has.
    Same,
}

/// Follows a calendar that has moved, but never to where anybody on the way could read along.
fn may_turn(turns: usize, to: &Url) -> bool {
    turns <= MOST_TURNS && to.scheme() == "https"
}

fn client() -> Option<Client> {
    that_turns(may_turn)
}

fn that_turns(may_turn: fn(usize, &Url) -> bool) -> Option<Client> {
    let turn = move |to: redirect::Attempt| {
        if may_turn(to.previous().len(), to.url()) {
            to.follow()
        } else {
            to.stop()
        }
    };
    Client::builder()
        .user_agent("Nobi")
        // Whoever a calendar has moved to isn't told where it was: that address is a password.
        .referer(false)
        .connect_timeout(PATIENCE)
        .timeout(IN_ALL)
        // The next question is half an hour away.
        .pool_max_idle_per_host(0)
        .redirect(redirect::Policy::custom(turn))
        .build()
        .ok()
}

pub async fn get(address: &str, since: &Since) -> Result<Got, Trouble> {
    let mut ask = client().ok_or(Trouble::Away)?.get(address).header(ACCEPT, "text/calendar, */*;q=0.1");
    if let Some(tag) = &since.tag {
        ask = ask.header(IF_NONE_MATCH, tag);
    }
    if let Some(changed) = &since.changed {
        ask = ask.header(IF_MODIFIED_SINCE, changed);
    }
    let mut answer = ask.send().await.map_err(|_| Trouble::Away)?;
    match answer.status().as_u16() {
        200 => {}
        304 => return Ok(Got::Same),
        408 | 429 => return Err(Trouble::Away),
        400..=499 => return Err(Trouble::Gone),
        _ => return Err(Trouble::Away),
    }
    let said = |headers: &HeaderMap, name: HeaderName| Some(headers.get(name)?.to_str().ok()?.to_string());
    let since = Since { tag: said(answer.headers(), ETAG), changed: said(answer.headers(), LAST_MODIFIED) };
    let mut bytes = Vec::new();
    // Counted as it comes out of its gzip: a small one can hold gigabytes.
    while let Some(part) = answer.chunk().await.map_err(|_| Trouble::Away)? {
        if bytes.len() + part.len() > LARGEST {
            return Err(Trouble::Large);
        }
        bytes.extend_from_slice(&part);
    }
    Ok(Got::New(bytes, since))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    const FILE: &str = "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n";

    /// A server on this computer that gives every question the same answer, and what it was asked last.
    async fn server(answer: Vec<u8>) -> (String, std::sync::Arc<std::sync::Mutex<String>>) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = format!("http://{}/private-secret/basic.ics", listener.local_addr().unwrap());
        let asked = std::sync::Arc::new(std::sync::Mutex::new(String::new()));
        let last = asked.clone();
        tokio::spawn(async move {
            while let Ok((mut stream, _)) = listener.accept().await {
                let mut request = vec![0u8; 8192];
                let n = stream.read(&mut request).await.unwrap_or(0);
                *last.lock().unwrap() = String::from_utf8_lossy(&request[..n]).to_ascii_lowercase();
                let _ = stream.write_all(&answer).await;
            }
        });
        (address, asked)
    }

    fn says(status: &str, headers: &str, body: &[u8]) -> Vec<u8> {
        let head = format!("HTTP/1.1 {status}\r\ncontent-length: {}\r\nconnection: close\r\n{headers}\r\n", body.len());
        [head.as_bytes(), body].concat()
    }

    #[test]
    fn what_is_typed_becomes_an_address_by_https() {
        let good = "https://calendar.google.com/calendar/ical/a%40b.c/private-0/basic.ics";
        for typed in [good, &format!("  {good}\n"), &format!("<{good}>"), &good.replace("https", "webcal"), &good[8..]]
        {
            assert_eq!(address(typed).as_deref(), Some(good), "{typed}");
        }
        assert_eq!(address("HTTP://cloud.example.org/x?export").as_deref(), Some("https://cloud.example.org/x?export"));
        assert_eq!(
            address("https://outlook.live.com/owa/calendar/0/1/calendar.html").as_deref(),
            Some("https://outlook.live.com/owa/calendar/0/1/calendar.ics"),
            "the page that stands beside the calendar"
        );
        for typed in [
            "",
            "hello",
            "file:///etc/passwd",
            "ftp://example.org/a.ics",
            "https://",
            "https://example.org",
            "https://a.b/c d",
        ] {
            assert_eq!(address(typed), None, "{typed}");
        }
        assert_eq!(host("https://me:secret@cloud.example.org/x"), "cloud.example.org");
        assert_eq!((owner(good), owner("https://a.example/ical/x/y.ics")), ("a@b.c".into(), String::new()));
    }

    #[test]
    fn it_follows_five_turns_and_none_away_from_https() {
        let to = |url: &str| Url::parse(url).unwrap();
        assert!(may_turn(1, &to("https://p42-caldav.icloud.com/published/2/x")));
        assert!(!may_turn(6, &to("https://p42-caldav.icloud.com/published/2/x")));
        assert!(!may_turn(1, &to("http://p42-caldav.icloud.com/published/2/x")));
    }

    #[tokio::test]
    async fn where_a_calendar_has_moved_to_nobody_hears_of_the_address_it_had() {
        let (new, asked) = server(says("200 OK", "", FILE.as_bytes())).await;
        let new = new.replace("private-secret", "moved");
        let (old, _) = server(says("301 Moved Permanently", &format!("location: {new}\r\n"), b"")).await;
        // On this computer they speak without https, where nothing is followed otherwise.
        let answer = that_turns(|_, _| true).unwrap().get(&old).send().await.unwrap();
        assert_eq!(answer.bytes().await.unwrap(), FILE.as_bytes());
        let asked = asked.lock().unwrap().clone();
        assert!(asked.starts_with("get /moved/") && asked.contains("user-agent: nobi"), "{asked}");
        assert!(!asked.contains("private-secret") && !asked.contains("referer"), "{asked}");
    }

    #[tokio::test]
    async fn a_calendar_comes_and_the_next_time_only_what_is_new() {
        let named = "etag: \"v1\"\r\nlast-modified: Wed, 23 Dec 2026 10:00:00 GMT\r\n";
        let (address, asked) = server(says("200 OK", named, FILE.as_bytes())).await;
        let Ok(Got::New(bytes, since)) = get(&address, &Since::default()).await else { panic!("nothing came") };
        assert_eq!(bytes, FILE.as_bytes());
        assert!(!asked.lock().unwrap().contains("if-none-match"));

        let (address, asked) = server(says("304 Not Modified", "", b"")).await;
        assert_eq!(get(&address, &since).await, Ok(Got::Same));
        let asked = asked.lock().unwrap().clone();
        assert!(asked.contains("if-none-match: \"v1\"") && asked.contains("if-modified-since: wed, 23 dec 2026"));
    }

    #[tokio::test]
    async fn what_a_server_can_answer_instead() {
        for (status, trouble) in [
            ("400 Bad Request", Trouble::Gone),
            ("404 Not Found", Trouble::Gone),
            ("410 Gone", Trouble::Gone),
            ("403 Forbidden", Trouble::Gone),
            ("500 Oh", Trouble::Away),
            ("429 Too Many Requests", Trouble::Away),
        ] {
            let (address, _) = server(says(status, "", b"no")).await;
            assert_eq!(get(&address, &Since::default()).await, Err(trouble), "{status}");
        }
        let (address, _) = server(says("302 Found", "location: http://127.0.0.1:1/other.ics\r\n", b"")).await;
        assert_eq!(get(&address, &Since::default()).await, Err(Trouble::Away), "a turn away from https is none");
        assert_eq!(get("http://127.0.0.1:1/x.ics", &Since::default()).await, Err(Trouble::Away), "nobody there");
    }

    #[tokio::test]
    async fn no_more_is_taken_than_a_calendar_can_hold() {
        // Eleven megabytes of blanks, eleven kilobytes on the way.
        let mut small = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
        small.write_all(&vec![b' '; LARGEST + 1_000_000]).unwrap();
        let (address, _) = server(says("200 OK", "content-encoding: gzip\r\n", &small.finish().unwrap())).await;
        assert_eq!(get(&address, &Since::default()).await, Err(Trouble::Large));
    }
}
