//! For the tests: somebody at the other end of the line, who gives to one request after the other the answers that
//! it was handed, and keeps what it was asked.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::Value;
use tokio::io::{AsyncReadExt as _, AsyncWriteExt as _};
use tokio::net::{TcpListener, TcpStream};

pub struct Answer {
    status: u16,
    kind: &'static str,
    body: String,
    /// It goes on after that, and never comes to an end.
    waits: bool,
    /// Headers of its own, each with its end of line.
    more: String,
}

pub fn json(status: u16, body: Value) -> Answer {
    Answer {
        status,
        kind: "application/json; charset=utf-8",
        body: body.to_string(),
        waits: false,
        more: String::new(),
    }
}

pub fn page(status: u16) -> Answer {
    Answer {
        status,
        kind: "text/html",
        body: "<!doctype html><h1>Hello</h1>".into(),
        waits: false,
        more: String::new(),
    }
}

/// Events as the web has them, each with its name before it.
pub fn events(all: &[Value]) -> Answer {
    let line = |event: &Value| {
        let name = event["type"].as_str().or(event["event_type"].as_str()).unwrap_or("message");
        format!("event: {name}\ndata: {event}\n\n")
    };
    let body = all.iter().map(line).collect::<String>() + "data: [DONE]\n\n";
    Answer { status: 200, kind: "text/event-stream", body, waits: false, more: String::new() }
}

/// Bare lines, as Ollama sends them.
pub fn lines(all: &[Value]) -> Answer {
    let body = all.iter().map(|line| format!("{line}\n")).collect();
    Answer { status: 200, kind: "application/x-ndjson", body, waits: false, more: String::new() }
}

impl Answer {
    pub fn with(self, header: &str) -> Self {
        Answer { more: self.more.clone() + header + "\r\n", ..self }
    }

    pub fn and_waits(self) -> Self {
        Answer { waits: true, body: self.body.replace("data: [DONE]\n\n", ""), ..self }
    }
}

/// What was asked.
#[derive(Clone, Debug)]
pub struct Request {
    head: String,
    pub body: Value,
}

impl Request {
    /// "GET /models?limit=100"
    pub fn line(&self) -> &str {
        self.head.lines().next().and_then(|line| line.rsplit_once(' ')).map_or("", |(line, _)| line)
    }

    pub fn header(&self, name: &str) -> Option<&str> {
        let all = self.head.lines().filter_map(|line| line.split_once(':'));
        all.filter(|(of, _)| of.eq_ignore_ascii_case(name)).map(|(_, value)| value.trim()).next()
    }
}

pub struct Server {
    pub at: String,
    asked: Arc<Mutex<Vec<Request>>>,
}

impl Server {
    pub async fn new(answers: Vec<Answer>) -> Server {
        let door = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let at = format!("http://{}", door.local_addr().unwrap());
        let asked = Arc::<Mutex<Vec<Request>>>::default();
        let keeps = asked.clone();
        tokio::spawn(async move {
            for answer in answers {
                let Ok((mut socket, _)) = door.accept().await else { return };
                let asked = request(&mut socket).await;
                keeps.lock().unwrap().push(asked);
                tokio::spawn(give(socket, answer));
            }
        });
        Server { at, asked }
    }

    pub fn asked(&self) -> Vec<Request> {
        self.asked.lock().unwrap().clone()
    }
}

async fn request(socket: &mut TcpStream) -> Request {
    let (mut all, mut some) = (Vec::new(), [0u8; 4096]);
    loop {
        let end = all.windows(4).position(|w| w == b"\r\n\r\n").map(|at| at + 4);
        if let Some(end) = end {
            let head = String::from_utf8_lossy(&all[..end]).into_owned();
            let mut asked = Request { head, body: Value::Null };
            let long = asked.header("content-length").and_then(|n| n.parse().ok()).unwrap_or(0);
            if all.len() >= end + long {
                asked.body = serde_json::from_slice(&all[end..]).unwrap_or(Value::Null);
                return asked;
            }
        }
        match socket.read(&mut some).await {
            Ok(n) if n > 0 => all.extend_from_slice(&some[..n]),
            _ => panic!("half a request: {}", String::from_utf8_lossy(&all)),
        }
    }
}

/// In pieces that care for no line and no letter, as a network does.
async fn give(mut socket: TcpStream, answer: Answer) {
    let Answer { status, kind, body, waits, more } = answer;
    let long = if waits { String::new() } else { format!("Content-Length: {}\r\n", body.len()) };
    let head = format!("HTTP/1.1 {status} Such\r\nContent-Type: {kind}\r\n{long}{more}Connection: close\r\n\r\n");
    let _ = socket.write_all(head.as_bytes()).await;
    for piece in body.as_bytes().chunks(body.len() / 5 + 1) {
        let _ = socket.write_all(piece).await;
        let _ = socket.flush().await;
        tokio::time::sleep(Duration::from_millis(3)).await;
    }
    if waits {
        tokio::time::sleep(Duration::from_secs(60)).await;
    }
    let _ = socket.shutdown().await;
}
