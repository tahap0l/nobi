//! The user's own ChatGPT account behind the mascot's answers: "Sign in with ChatGPT", which OpenAI offers to
//! open-source apps that run on the user's computer (developers.openai.com/siwc/token-sharing-open-source).
//!
//! The user signs in at OpenAI, in the browser, and allows Nobi, by its own name, to use the plan. What comes
//! back is good for questions to OpenAI's Responses API and for nothing else: Nobi sees no password and none of
//! the user's chats. How much of the plan it may use is set at OpenAI (`USAGE`), and it is taken back there, too.
//!
//! What renews the access is kept in the system's credential store, the access itself only in memory; neither
//! is written to a file or a log, nor told to a page. `chatgpt.json` keeps what is no secret: who is signed in,
//! and the names this computer and this sign-in go by at OpenAI, so that signing in again is the same app in
//! the user's list there and not another one.

use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest as _, Sha256};
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt as _, AsyncWriteExt as _};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{mpsc, Notify};

use crate::i18n::{pick, say};
use crate::mind::heard::{self, unless_stopped, Ear, Ended, Said, SILENCE};
use crate::mind::models::{self, Can, Model};
use crate::mind::{self, responses, Question, Who};
use crate::{log, presence, settings, sys};

const ISSUER: &str = "https://auth.openai.com";
const API: &str = "https://api.openai.com/v1";
/// Where the user sees what Nobi has used of the plan, and sets how much it may.
const USAGE: &str = "https://chatgpt.com/settings/usage";
/// What Nobi asks for: who it is, to stay signed in, and questions on the plan. Nothing of the user's account.
const SCOPE: &str = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
/// The one without which the rest is of no use.
const ON_THE_PLAN: &str = "chatgpt.tokens.use.direct";
/// What an app calls itself that has no name at OpenAI yet; it is given one with the first sign-in.
const NEW_HERE: &str = "dynamic_agent_client";
const BACK: &str = "/auth/callback";
/// How long the user may take in the browser.
const SIGNING_IN: Duration = Duration::from_secs(10 * 60);
/// An access that ends within a minute is renewed before it is used.
const MARGIN: u64 = 60;

/// Where OpenAI is. A developer's build can be pointed at a stand-in (`NOBI_OPENAI=http://127.0.0.1:…`); a build
/// that people get can't, or whoever sets a variable gets the user's access.
fn stand_in() -> Option<String> {
    if !cfg!(debug_assertions) {
        return None;
    }
    std::env::var("NOBI_OPENAI").ok().filter(|at| at.starts_with("http://127.0.0.1:"))
}
fn issuer() -> String {
    stand_in().unwrap_or_else(|| ISSUER.into())
}
fn api() -> String {
    stand_in().map_or_else(|| API.into(), |at| format!("{at}/v1"))
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

/// Letters that nobody can guess.
fn secret() -> Result<String, Trouble> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|e| Trouble::Other(e.to_string()))?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

// ── What can go wrong ────────────────────────────────────────────────────────

#[derive(Clone, Debug, PartialEq)]
pub enum Trouble {
    /// The user has stopped it. Nothing to say.
    Stopped,
    Offline,
    /// It has said nothing for too long.
    Slow,
    /// The sign-in is over: taken back at OpenAI, or not used for a month.
    SignedOut,
    /// The user left the page in the browser, or didn't allow the plan to be used.
    NotAllowed,
    /// Somebody else's account than the one that was signed in.
    AnotherAccount,
    /// Apps may use the plans Plus and Pro.
    NoPlan,
    /// The plan's limit, or the one the user has set for Nobi.
    Limit,
    Busy,
    /// The answer ended before its end.
    Cut,
    /// It won't answer that; its own words for it, if it has any.
    Refused(String),
    /// What OpenAI calls it.
    Other(String),
}

impl Trouble {
    pub fn words(&self) -> String {
        match self {
            Trouble::Stopped => String::new(),
            Trouble::Offline => {
                pick("Couldn't reach ChatGPT. Are you online?", "ChatGPT'ye ulaşılamadı. İnternete bağlı mısın?").into()
            }
            Trouble::Slow => heard::too_slow(SILENCE).into(),
            Trouble::SignedOut => pick(
                "You are signed out of ChatGPT. Sign in again, and I'll ask.",
                "ChatGPT oturumun kapanmış. Yeniden giriş yap, sorayım.",
            )
            .into(),
            Trouble::NotAllowed => pick(
                "You haven't let me use your ChatGPT plan. That's fine: nothing was sent.",
                "ChatGPT planını kullanmama izin vermedin. Sorun değil: hiçbir şey gönderilmedi.",
            )
            .into(),
            Trouble::AnotherAccount => pick(
                "That was another ChatGPT account than the one I know. For that one, choose “Use another account”.",
                "Bu, bildiğimden başka bir ChatGPT hesabı. Onun için “Başka hesap kullan”ı seç.",
            )
            .into(),
            Trouble::NoPlan => pick(
                "ChatGPT lets apps answer with the plans Plus and Pro. This account has another one.",
                "ChatGPT, uygulamalara Plus ve Pro planlarıyla yanıt verdiriyor. Bu hesapta başka bir plan var.",
            )
            .into(),
            Trouble::Limit => pick(
                "Your ChatGPT plan has reached its limit, or the one you set for Nobi.",
                "ChatGPT planının sınırına ya da Nobi için koyduğun sınıra ulaşıldı.",
            )
            .into(),
            Trouble::Busy => pick(
                "ChatGPT is busy right now. Try again in a moment.",
                "ChatGPT şu anda yoğun. Biraz sonra yeniden dene.",
            )
            .into(),
            Trouble::Cut => {
                pick("The connection broke off in the middle of the answer.", "Yanıtın ortasında bağlantı koptu.")
                    .into()
            }
            Trouble::Refused(words) if !words.is_empty() => words.clone(),
            Trouble::Refused(_) => pick("ChatGPT won't answer that.", "ChatGPT buna yanıt vermiyor.").into(),
            Trouble::Other(code) => {
                say!("ChatGPT couldn't answer ({code}).", "ChatGPT yanıt veremedi ({code}).", code = code)
            }
        }
    }

    /// What helps: the button that stands beside the words ("signin", "usage"), or "".
    pub fn help(&self) -> &'static str {
        match self {
            Trouble::SignedOut | Trouble::NotAllowed => "signin",
            Trouble::Limit | Trouble::NoPlan => "usage",
            _ => "",
        }
    }
}

fn away(err: reqwest::Error) -> Trouble {
    // Its text names the address, which may hold what is nobody's business.
    log::line(format!("chatgpt: no connection ({})", if err.is_timeout() { "too slow" } else { "failed" }));
    Trouble::Offline
}

/// OpenAI's own word for what went wrong, wherever it stands in what came back.
fn code_in(said: &Value) -> &str {
    let part = [&said["response"]["error"], &said["error"], &said["detail"], said].into_iter().find(|v| !v.is_null());
    let part = part.unwrap_or(said);
    let code = part["code"].as_str().or_else(|| part["error"].as_str()).or_else(|| part.as_str()).unwrap_or("");
    // A word to look up, never a sentence: that could repeat what was asked.
    let is_word = code.len() <= 80 && code.bytes().all(|b| b.is_ascii_alphanumeric() || b"_.-".contains(&b));
    if is_word {
        code
    } else {
        ""
    }
}

fn trouble(status: u16, code: &str) -> Trouble {
    let has = |words: &[&str]| words.iter().any(|w| code.contains(w));
    if has(&["usage_limit_exceeded"]) {
        Trouble::Limit
    } else if has(&["not_eligible"]) {
        Trouble::NoPlan
    } else if has(&["access_denied"]) {
        Trouble::NotAllowed
    } else if has(&["invalid_grant", "refresh_token", "token_expired", "invalid_token"]) || status == 401 {
        Trouble::SignedOut
    } else if has(&["unavailable", "overloaded", "server_error"]) || status == 429 || status >= 500 {
        Trouble::Busy
    } else if code.is_empty() {
        Trouble::Other(status.to_string())
    } else {
        Trouble::Other(code.into())
    }
}

// ── What is known, and what is secret ────────────────────────────────────────

/// `chatgpt.json`. No secret in it.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
struct Known {
    /// This computer, as OpenAI tells it from the user's others: a number made up once, which says nothing about it.
    host: String,
    /// What this sign-in was named there.
    client: String,
    /// Whose it is: the account's number there, and the address the user sees in Settings.
    account: String,
    email: String,
    on: bool,
}

fn path() -> std::path::PathBuf {
    settings::config_dir().join("chatgpt.json")
}

fn known() -> Known {
    std::fs::read(path()).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default()
}

fn remember(known: &Known) {
    let bytes = serde_json::to_vec_pretty(known).unwrap_or_default();
    if let Err(err) = settings::replace_private(&path(), &bytes) {
        log::line(format!("chatgpt: chatgpt.json could not be written: {err}"));
    }
}

/// A made-up number for this computer, in the form OpenAI asks for (UUID, version 4).
fn new_host() -> Result<String, Trouble> {
    let mut b = [0u8; 16];
    getrandom::fill(&mut b).map_err(|e| Trouble::Other(e.to_string()))?;
    b[6] = b[6] & 0x0f | 0x40;
    b[8] = b[8] & 0x3f | 0x80;
    let hex: String = b.iter().map(|b| format!("{b:02x}")).collect();
    Ok(format!("urn:uuid:{}-{}-{}-{}-{}", &hex[..8], &hex[8..12], &hex[12..16], &hex[16..20], &hex[20..]))
}

/// Windows' credential store takes 2,560 bytes in one piece.
const PIECE: usize = 2_400;
const PIECES: usize = 8;

fn piece(n: usize) -> Result<keyring::Entry, keyring::Error> {
    keyring::Entry::new("Nobi", &if n == 0 { "chatgpt".into() } else { format!("chatgpt.{}", n + 1) })
}

/// What renews the access, from the credential store. It may ask the user, and wait: never on the main thread.
fn kept() -> Option<String> {
    joined(|n| piece(n).and_then(|entry| entry.get_secret()).ok())
}

fn joined(read: impl Fn(usize) -> Option<Vec<u8>>) -> Option<String> {
    let all: Vec<u8> = (0..PIECES).map_while(read).flatten().collect();
    String::from_utf8(all).ok().filter(|key| !key.is_empty())
}

/// Whether it could be kept. Without a credential store (a Linux desktop with neither GNOME Keyring nor KWallet)
/// the user stays signed in until Nobi closes.
fn keep(key: &str) -> bool {
    let is_kept = split(key, |n, part| {
        let Ok(entry) = piece(n) else { return false };
        match part {
            Some(part) => entry.set_secret(part).is_ok(),
            None => {
                let _ = entry.delete_credential();
                true
            }
        }
    });
    if !is_kept {
        // Half of it is worth nothing.
        drop_kept();
    }
    is_kept
}

/// `write` gets each piece, and for what is left of a longer one before, nothing.
fn split(key: &str, mut write: impl FnMut(usize, Option<&[u8]>) -> bool) -> bool {
    let mut parts = key.as_bytes().chunks(PIECE);
    (0..PIECES).all(|n| write(n, parts.next())) && parts.next().is_none()
}

fn drop_kept() {
    for n in 0..PIECES {
        let _ = piece(n).map(|entry| entry.delete_credential());
    }
}

/// The open access. Held while it is renewed: what renews it is good for one time only.
struct Open {
    /// Whose it is (`Known::account`).
    account: String,
    renew: String,
    token: String,
    until: u64,
}

impl Open {
    fn access(&self) -> Access {
        Access { account: self.account.clone(), token: self.token.clone() }
    }
}

static OPEN: tokio::sync::Mutex<Option<Open>> = tokio::sync::Mutex::const_new(None);

/// Whether somebody is signed in, as far as this computer knows. Without a credential store that lives only
/// as long as Nobi does; while it is being renewed there is somebody.
pub fn signed_in() -> bool {
    known().on || OPEN.try_lock().map_or(true, |open| open.is_some())
}

// ── Talking to OpenAI ────────────────────────────────────────────────────────

fn client() -> Result<reqwest::Client, Trouble> {
    reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        // Nothing of the user's goes on to an address that somebody else names.
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| Trouble::Other(e.to_string()))
}

async fn json_of(answer: reqwest::Response) -> Result<Value, Trouble> {
    let status = answer.status();
    let body = answer.bytes().await.map_err(away)?;
    let said: Value = serde_json::from_slice(&body).unwrap_or(Value::Null);
    if status.is_success() && said.is_object() {
        return Ok(said);
    }
    let code = code_in(&said);
    log::line(format!("chatgpt: {} {code}", status.as_u16()));
    Err(trouble(status.as_u16(), code))
}

/// OpenAI's own addresses for signing in, as it publishes them.
struct Doors {
    authorize: String,
    token: String,
    revoke: String,
    keys: String,
}

async fn doors(client: &reqwest::Client) -> Result<Doors, Trouble> {
    let at = issuer();
    let answer = client.get(format!("{at}/.well-known/openid-configuration")).timeout(Duration::from_secs(20));
    let said = json_of(answer.send().await.map_err(away)?).await?;
    let door = |name: &str| {
        said[name].as_str().filter(|url| url.starts_with(&format!("{at}/"))).map(str::to_string).unwrap_or_default()
    };
    let doors = Doors {
        authorize: door("authorization_endpoint"),
        token: door("token_endpoint"),
        revoke: door("revocation_endpoint"),
        keys: door("jwks_uri"),
    };
    if said["issuer"] != at.as_str() || [&doors.authorize, &doors.token, &doors.keys].iter().any(|d| d.is_empty()) {
        return Err(Trouble::Other("discovery".into()));
    }
    Ok(doors)
}

/// What a sign-in, or its renewal, brings.
#[derive(Deserialize)]
struct Tokens {
    access_token: String,
    expires_in: f64,
    #[serde(default)]
    refresh_token: Option<String>,
    #[serde(default)]
    id_token: Option<String>,
    #[serde(default)]
    scope: Option<String>,
}

async fn tokens(client: &reqwest::Client, door: &str, form: &[(&str, &str)]) -> Result<Tokens, Trouble> {
    let answer = client.post(door).form(form).timeout(Duration::from_secs(30)).send().await.map_err(away)?;
    let said = json_of(answer).await?;
    serde_json::from_value(said).map_err(|_| Trouble::Other("token_response".into()))
}

fn until(tokens: &Tokens) -> u64 {
    now() + tokens.expires_in.clamp(0.0, 86_400.0) as u64
}

/// The access as a request takes it, and whose it is.
struct Access {
    account: String,
    token: String,
}

/// One that is good now.
async fn access(app: &AppHandle) -> Result<Access, Trouble> {
    let mut open = OPEN.lock().await;
    if open.is_none() {
        let known = known();
        let kept = if known.on { tauri::async_runtime::spawn_blocking(kept).await.unwrap_or(None) } else { None };
        *open = kept.map(|renew| Open { account: known.account, renew, token: String::new(), until: 0 });
    }
    let Some(this) = open.as_mut() else {
        signed_out(app);
        return Err(Trouble::SignedOut);
    };
    if this.until > now() + MARGIN {
        return Ok(this.access());
    }
    let client = client()?;
    let token = doors(&client).await?.token;
    let known = known();
    let form = [
        ("grant_type", "refresh_token"),
        ("client_id", &known.client),
        ("refresh_token", &this.renew),
        ("resource", API),
    ];
    match tokens(&client, &token, &form).await {
        Ok(fresh) => {
            this.until = until(&fresh);
            this.token = fresh.access_token;
            if let Some(renew) = fresh.refresh_token {
                // The old one is worth nothing any more: kept before anything else can go wrong.
                this.renew = renew.clone();
                let _ = tauri::async_runtime::spawn_blocking(move || keep(&renew)).await;
            }
            Ok(this.access())
        }
        Err(Trouble::SignedOut) => {
            *open = None;
            signed_out(app);
            Err(Trouble::SignedOut)
        }
        Err(other) => Err(other),
    }
}

/// OpenAI doesn't know this sign-in any more.
fn signed_out(app: &AppHandle) {
    let mut known = known();
    if known.on {
        known.on = false;
        remember(&known);
    }
    changed(app);
}

fn changed(app: &AppHandle) {
    let _ = app.emit("chatgpt-changed", account());
}

// ── Who it is ────────────────────────────────────────────────────────────────

#[derive(Debug, PartialEq)]
struct Identity {
    account: String,
    email: String,
}

/// Reads who signed in, and checks that it was OpenAI who says so, to this app, in answer to this sign-in.
fn identity(token: &str, keys: &Value, client: &str, nonce: &str, now: u64) -> Option<Identity> {
    let mut parts = token.split('.');
    let (head, claims, seal) = (parts.next()?, parts.next()?, parts.next()?);
    let read = |part: &str| URL_SAFE_NO_PAD.decode(part).ok();
    let kind: Value = serde_json::from_slice(&read(head)?).ok()?;
    let key = keys["keys"].as_array()?.iter().find(|key| key["kid"] == kind["kid"] && key["kty"] == "RSA")?;
    if parts.next().is_some() || kind["alg"] != "RS256" {
        return None;
    }
    aws_lc_rs::signature::RsaPublicKeyComponents { n: read(key["n"].as_str()?)?, e: read(key["e"].as_str()?)? }
        .verify(
            &aws_lc_rs::signature::RSA_PKCS1_2048_8192_SHA256,
            &token.as_bytes()[..head.len() + 1 + claims.len()],
            &read(seal)?,
        )
        .ok()?;
    let said: Value = serde_json::from_slice(&read(claims)?).ok()?;
    let to_us = said["aud"] == client
        || said["aud"].as_array().is_some_and(|all| all.iter().any(|to| to == client) && said["azp"] == client);
    // A computer's clock may be a few minutes off.
    let in_time = said["exp"].as_f64().is_some_and(|end| end + 300.0 > now as f64);
    let account = said["sub"].as_str().filter(|sub| !sub.is_empty())?.to_string();
    (said["iss"] == issuer().as_str() && to_us && in_time && said["nonce"] == nonce)
        .then(|| Identity { account, email: said["email"].as_str().unwrap_or_default().to_string() })
}

// ── Signing in ───────────────────────────────────────────────────────────────

/// The user is in the browser; a word here calls it off.
static SIGNING: Mutex<Option<Arc<Notify>>> = Mutex::new(None);

fn signing() -> std::sync::MutexGuard<'static, Option<Arc<Notify>>> {
    SIGNING.lock().unwrap_or_else(PoisonError::into_inner)
}

/// What the browser came with.
#[derive(Debug, PartialEq)]
enum Visit {
    /// Something else wanted something else.
    Nobody,
    /// The way back from OpenAI: the code, and the name this app was given.
    Back { code: String, client: Option<String> },
    /// The way back, without a code.
    Refused(String),
}

/// `head`: the first lines of a request. Only the browser's way back counts, with the word that was sent along.
fn visit(head: &str, port: u16, state: &str) -> Visit {
    let mut lines = head.split("\r\n");
    let mut first = lines.next().unwrap_or_default().split(' ');
    let (Some("GET"), Some(target)) = (first.next(), first.next()) else { return Visit::Nobody };
    let host = lines.filter_map(|line| line.split_once(':')).find(|(name, _)| name.eq_ignore_ascii_case("host"));
    // A page that gives itself this address' name can't answer for OpenAI.
    if host.map(|(_, value)| value.trim()) != Some(&format!("127.0.0.1:{port}")) {
        return Visit::Nobody;
    }
    let Ok(url) = reqwest::Url::parse(&format!("http://127.0.0.1:{port}{target}")) else { return Visit::Nobody };
    let one = |name: &str| {
        let mut all = url.query_pairs().filter(|(key, _)| key == name).map(|(_, value)| value.into_owned());
        all.next().filter(|_| all.next().is_none())
    };
    if url.path() != BACK || one("state").as_deref() != Some(state) {
        return Visit::Nobody;
    }
    match (one("code"), one("error")) {
        (Some(code), None) if !code.is_empty() => Visit::Back { code, client: one("client_id") },
        (_, error) => Visit::Refused(error.unwrap_or_default()),
    }
}

/// The first lines of a request, as far as they come.
async fn head(socket: &mut TcpStream) -> String {
    let mut all = Vec::new();
    let mut some = [0u8; 2048];
    while all.len() < 16 * 1024 && !all.windows(4).any(|w| w == b"\r\n\r\n") {
        match tokio::time::timeout(Duration::from_secs(10), socket.read(&mut some)).await {
            Ok(Ok(n)) if n > 0 => all.extend_from_slice(&some[..n]),
            _ => break,
        }
    }
    String::from_utf8_lossy(&all).into_owned()
}

async fn answer_browser(mut socket: TcpStream, status: &str, page: &str) {
    let head = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\n\
         Referrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\n\
         Connection: close\r\n\r\n",
        page.len()
    );
    let _ = socket.write_all(head.as_bytes()).await;
    let _ = socket.write_all(page.as_bytes()).await;
    let _ = socket.shutdown().await;
}

/// What the user reads in the browser when all is done.
fn page(title: &str, text: &str) -> String {
    let plain = |s: &str| s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
    format!(
        "<!doctype html><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\">\
         <meta name=\"color-scheme\" content=\"light dark\"><title>Nobi</title><style>\
         body{{font:17px/1.5 system-ui,sans-serif;max-width:30rem;margin:22vh auto;padding:0 24px}}\
         h1{{font-size:25px;line-height:1.25;margin:0 0 8px}}p{{margin:0;opacity:.75}}</style>\
         <h1>{}</h1><p>{}</p>",
        plain(title),
        plain(text)
    )
}

/// Waits for the browser to come back. Its request is answered when it is known what became of it.
async fn come_back(
    door: TcpListener,
    port: u16,
    state: String,
) -> Result<(TcpStream, String, Option<String>), Trouble> {
    let (tell, mut told) = mpsc::channel(4);
    loop {
        tokio::select! {
            visitor = door.accept() => {
                let Ok((mut socket, _)) = visitor else { return Err(Trouble::Other("listener".into())) };
                // Browsers open connections they may never use: each has its own time.
                let (tell, state) = (tell.clone(), state.clone());
                tokio::spawn(async move {
                    let head = head(&mut socket).await;
                    match visit(&head, port, &state) {
                        Visit::Nobody => answer_browser(socket, "404 Not Found", "").await,
                        back => { let _ = tell.send((socket, back)).await; }
                    }
                });
            }
            back = told.recv() => match back {
                Some((socket, Visit::Back { code, client })) => return Ok((socket, code, client)),
                Some((socket, Visit::Refused(why))) => {
                    let trouble = if why.is_empty() { Trouble::NotAllowed } else { trouble(400, &why) };
                    answer_browser(socket, "200 OK", &page("Nobi", &trouble.words())).await;
                    return Err(trouble);
                }
                _ => {}
            },
        }
    }
}

/// `another`: not the account this computer knows. That is a new app for OpenAI, so it gets a new name there.
async fn sign_in(another: bool) -> Result<(), Trouble> {
    let mut known = known();
    if known.host.is_empty() {
        known.host = new_host()?;
        remember(&known);
    }
    if another {
        known = Known { host: known.host, ..Known::default() };
    }
    let client = client()?;
    let doors = doors(&client).await?;
    let door = TcpListener::bind(("127.0.0.1", 0)).await.map_err(|e| Trouble::Other(e.to_string()))?;
    let port = door.local_addr().map_err(|e| Trouble::Other(e.to_string()))?.port();
    let back = format!("http://127.0.0.1:{port}{BACK}");
    let (state, nonce, word) = (secret()?, secret()?, secret()?);
    let sealed = URL_SAFE_NO_PAD.encode(Sha256::digest(word.as_bytes()));
    let is_new = known.client.is_empty();
    let mut asks = vec![
        ("client_id", if is_new { NEW_HERE } else { &known.client }),
        ("response_type", "code"),
        ("redirect_uri", &back),
        ("scope", SCOPE),
        ("resource", API),
        ("ext_agent_host_id", &known.host),
        ("state", &state),
        ("nonce", &nonce),
        ("code_challenge_method", "S256"),
        ("code_challenge", &sealed),
    ];
    if is_new {
        asks.push(("agent_name_hint", "Nobi"));
    } else if !known.email.is_empty() {
        asks.push(("login_hint", &known.email));
    }
    let url = reqwest::Url::parse_with_params(&doors.authorize, &asks).map_err(|e| Trouble::Other(e.to_string()))?;
    if !sys::open_url(url.as_str()) {
        return Err(Trouble::Other("browser".into()));
    }
    let (socket, code, named) = come_back(door, port, state).await?;
    let done = finish(&client, &doors, known, &code, named, &word, &back, &nonce).await;
    let page = match &done {
        Ok(()) => page(
            pick("Nobi is connected to ChatGPT", "Nobi, ChatGPT'ye bağlandı"),
            pick(
                "You can close this tab: your mascot is waiting.",
                "Bu sekmeyi kapatabilirsin: maskotun seni bekliyor.",
            ),
        ),
        Err(trouble) => page(pick("That didn't work", "Olmadı"), &trouble.words()),
    };
    answer_browser(socket, "200 OK", &page).await;
    done
}

#[allow(clippy::too_many_arguments)]
async fn finish(
    client: &reqwest::Client,
    doors: &Doors,
    mut known: Known,
    code: &str,
    named: Option<String>,
    word: &str,
    back: &str,
    nonce: &str,
) -> Result<(), Trouble> {
    // A new app hears its name with the code; one that has a name keeps it.
    let is_name = |name: &str| {
        name != NEW_HERE
            && (1..=200).contains(&name.len())
            && name.bytes().all(|b| b.is_ascii_alphanumeric() || b"_-".contains(&b))
    };
    let was_known = !known.client.is_empty();
    match named.filter(|name| is_name(name)) {
        Some(name) if was_known && name != known.client => return Err(Trouble::Other("client_id".into())),
        Some(name) if !was_known => known.client = name,
        None if !was_known => return Err(Trouble::Other("registration".into())),
        _ => {}
    }
    let form = [
        ("grant_type", "authorization_code"),
        ("client_id", &known.client),
        ("code", code),
        ("code_verifier", word),
        ("redirect_uri", back),
        ("resource", API),
    ];
    let got = tokens(client, &doors.token, &form).await?;
    let keys = json_of(client.get(&doors.keys).timeout(Duration::from_secs(20)).send().await.map_err(away)?).await?;
    let who = got.id_token.as_deref().and_then(|token| identity(token, &keys, &known.client, nonce, now()));
    let who = who.ok_or(Trouble::Other("id_token".into()))?;
    if !known.account.is_empty() && known.account != who.account {
        return Err(Trouble::AnotherAccount);
    }
    let may = got.scope.as_deref().is_some_and(|all| all.split_whitespace().any(|one| one == ON_THE_PLAN));
    known.account = who.account;
    known.email = who.email;
    let Some(renew) = got.refresh_token.clone().filter(|_| may) else {
        // Signed in, but not for questions. The name is kept, so that the next try is the same app.
        remember(&known);
        return Err(Trouble::NotAllowed);
    };
    known.on = true;
    let to_keep = renew.clone();
    if !tauri::async_runtime::spawn_blocking(move || keep(&to_keep)).await.unwrap_or(false) {
        log::line("chatgpt: there is no credential store; signed in until Nobi closes");
        known.on = false;
    }
    *OPEN.lock().await =
        Some(Open { account: known.account.clone(), renew, until: until(&got), token: got.access_token });
    remember(&known);
    models::forget(Who::ChatGpt.name());
    Ok(())
}

// ── The models ───────────────────────────────────────────────────────────────

/// Those a user may choose from, in OpenAI's order.
fn models_in(said: &Value) -> Vec<Model> {
    let short = |v: &Value| v.as_str().map(str::trim).filter(|s| !s.is_empty() && s.len() <= 120).map(str::to_string);
    let all = said["models"].as_array().into_iter().flatten().filter(|m| m["visibility"] == "list");
    all.filter_map(|m| {
        let id = short(&m["slug"])?;
        let efforts = m["supported_reasoning_levels"].as_array().into_iter().flatten();
        let efforts = efforts.filter_map(|level| short(&level["effort"]).or_else(|| short(level))).collect();
        let name = short(&m["display_name"]).unwrap_or_else(|| id.clone());
        Some(Model { can: Can { efforts: Some(efforts), ..Can::default() }, ..Model::new(&id, &name) })
    })
    .collect()
}

/// Those the account has now. What the user had chosen from another list, and isn't in this one, is let go of.
pub async fn models(app: &AppHandle) -> Result<Vec<Model>, Trouble> {
    let all = match models::known(Who::ChatGpt.name()) {
        Some(all) => all,
        None => {
            let Access { token, .. } = access(app).await?;
            let ask = client()?.get(format!("{}/models", api())).bearer_auth(token).timeout(Duration::from_secs(20));
            let all = models_in(&json_of(ask.send().await.map_err(away)?).await?);
            if all.is_empty() {
                return Err(Trouble::Other("no_models".into()));
            }
            models::remember(Who::ChatGpt.name(), &all);
            // The page may still show an older list, and by that the one that answers.
            changed(app);
            all
        }
    };
    if mind::let_go(&mut crate::current(app), Who::ChatGpt, &all) {
        presence::keep(app, |s| {
            mind::let_go(s, Who::ChatGpt, &all);
        });
    }
    Ok(all)
}

// ── Asking ───────────────────────────────────────────────────────────────────

/// Puts a question, and once more where that helps: to the account that it was put to first, and to no other.
async fn put(
    door: &str,
    body: &mut Value,
    stopped: &AtomicBool,
    access: impl AsyncFn() -> Result<Access, Trouble>,
) -> Result<reqwest::Response, Trouble> {
    let mut again = 2;
    let mut whose: Option<String> = None;
    loop {
        let Access { account, token } = access().await?;
        // Somebody else has signed in since: it wasn't put to that account.
        if *whose.get_or_insert_with(|| account.clone()) != account {
            return Err(Trouble::Stopped);
        }
        let ask = client()?.post(door).bearer_auth(token).json(&body);
        let sent = tokio::time::timeout(SILENCE, unless_stopped(stopped, ask.send())).await;
        let answer = sent.map_err(|_| Trouble::Slow)?.ok_or(Trouble::Stopped)?.map_err(away)?;
        if answer.status().is_success() {
            return Ok(answer);
        }
        let status = answer.status().as_u16();
        let said: Value = serde_json::from_slice(&answer.bytes().await.map_err(away)?).unwrap_or(Value::Null);
        let code = code_in(&said).to_string();
        log::line(format!("chatgpt: no answer: {status} {code}"));
        again -= 1;
        match trouble(status, &code) {
            // The computer has slept, or the access was ended before its time: once more with a new one.
            Trouble::SignedOut if again > 0 => {
                if let Some(open) = OPEN.lock().await.as_mut() {
                    open.until = 0;
                }
            }
            // The plan's way of asking knows no search (yet): then without.
            Trouble::Other(_) if again > 0 && code.contains("unsupported") && body["tools"].is_array() => {
                body.as_object_mut().map(|all| all.remove("tools"));
            }
            other => return Err(other),
        }
    }
}

/// The answer, told as it comes.
pub async fn answer(
    app: &AppHandle,
    what_you_are: &str,
    question: Question<'_>,
    thought: &str,
    stopped: &AtomicBool,
    told: impl FnMut(&str, &'static str),
) -> Result<Said, Trouble> {
    let all = models(app).await?;
    let s = crate::current(app);
    let chosen = all.iter().find(|m| m.id == mind::model(&s, Who::ChatGpt));
    let model = chosen.or_else(|| models::first(Who::ChatGpt, &all)).ok_or(Trouble::Other("no_models".into()))?;
    let effort = models::effort(model.can.efforts.as_deref(), thought);
    let text = mind::places::asked(question.text, Who::ChatGpt, &model.id);
    let question = Question { text: &text, ..question };
    let mut body = responses::body(&model.id, effort, what_you_are, &question, json!({"type": "web_search"}));
    let answer = put(&format!("{}/responses", api()), &mut body, stopped, async || access(app).await).await?;
    let ear = Ear { means: responses::means, patience: SILENCE, loosely: false };
    let said = heard::read(answer, ear, stopped, mind::MOST_SAID, told).await.map_err(|ended| match ended {
        Ended::Stopped => Trouble::Stopped,
        Ended::Slow => Trouble::Slow,
        Ended::Cut => Trouble::Cut,
        Ended::Empty => Trouble::Other("no_text".into()),
        Ended::Refused(words) => Trouble::Refused(words),
        Ended::Failed(event) => {
            let code = code_in(&event);
            log::line(format!("chatgpt: the answer failed: {code}"));
            trouble(0, code)
        }
    });
    Ok(Said { by: model.id.clone(), ..said? })
}

// ── What the pages ask for ───────────────────────────────────────────────────

/// What a page knows of the sign-in.
#[derive(Clone, Default, Serialize)]
pub struct Account {
    on: bool,
    /// Whose account it is, or was.
    email: String,
    /// The user is in the browser.
    signing: bool,
}

fn account() -> Account {
    Account { on: signed_in(), email: known().email, signing: signing().is_some() }
}

#[tauri::command(async)]
pub fn chatgpt_account() -> Account {
    account()
}

/// Ends when the user is back from the browser, or doesn't come. Signed in, it is ChatGPT who answers from now on.
/// The error is in the user's words.
#[tauri::command]
pub async fn chatgpt_sign_in(app: AppHandle, another: bool) -> Result<Account, String> {
    let off = Arc::new(Notify::new());
    if let Some(before) = signing().replace(off.clone()) {
        before.notify_one();
    }
    changed(&app);
    let done = tokio::select! {
        done = tokio::time::timeout(SIGNING_IN, sign_in(another)) => done.unwrap_or(Err(Trouble::NotAllowed)),
        _ = off.notified() => Err(Trouble::Stopped),
    };
    {
        let mut signing = signing();
        if signing.as_ref().is_some_and(|this| Arc::ptr_eq(this, &off)) {
            signing.take();
        }
    }
    changed(&app);
    match done {
        Ok(()) => {
            presence::keep(&app, |s| mind::choose(s, Who::ChatGpt));
            Ok(account())
        }
        Err(trouble) => {
            log::line(format!("chatgpt: not signed in: {trouble:?}"));
            Err(trouble.words())
        }
    }
}

#[tauri::command(async)]
pub fn chatgpt_cancel() {
    if let Some(off) = signing().as_ref() {
        off.notify_one();
    }
}

/// Forgets the access here, and has OpenAI end it. The name this app has there is kept for the next sign-in.
#[tauri::command]
pub async fn chatgpt_sign_out(app: AppHandle) -> Account {
    let open = OPEN.lock().await.take();
    let renew = match open {
        Some(open) => Some(open.renew),
        None => tauri::async_runtime::spawn_blocking(kept).await.unwrap_or(None),
    };
    let _ = tauri::async_runtime::spawn_blocking(drop_kept).await;
    let mut known = known();
    known.on = false;
    remember(&known);
    presence::keep(&app, |s| mind::leave(s, Who::ChatGpt));
    changed(&app);
    if let (Some(renew), Ok(client)) = (renew, client()) {
        if let Ok(doors) = doors(&client).await {
            let form = [("token", renew.as_str()), ("token_type_hint", "refresh_token"), ("client_id", &known.client)];
            let ended = client.post(&doors.revoke).form(&form).timeout(Duration::from_secs(15)).send().await;
            if !ended.is_ok_and(|answer| answer.status().is_success()) {
                log::line("chatgpt: signed out here; OpenAI could not be told");
            }
        }
    }
    account()
}

/// Opens the page where the user sees and sets what Nobi may use.
#[tauri::command(async)]
pub fn chatgpt_usage() -> bool {
    sys::open_url(USAGE)
}

#[cfg(test)]
mod tests {
    use super::*;
    use aws_lc_rs::rand::SystemRandom;
    use aws_lc_rs::rsa::{KeyPair, KeySize};
    use aws_lc_rs::signature::{KeyPair as _, RSA_PKCS1_SHA256};

    /// The first answer says that its access is over. Meanwhile somebody else may have signed in.
    #[test]
    fn a_question_is_put_once_more_to_the_same_account_and_to_no_other() {
        use crate::mind::server::{events, json, Server};
        let ask = |then: &'static str| {
            tauri::async_runtime::block_on(async move {
                let over = || json(401, json!({"error": {"code": "invalid_token"}}));
                let server = Server::new(vec![over(), events(&[])]).await;
                let times = std::cell::Cell::new(0);
                let access = async || {
                    times.set(times.get() + 1);
                    let account = if times.get() == 1 { "ada" } else { then };
                    Ok(Access { account: account.into(), token: format!("{account}-{}", times.get()) })
                };
                let mut body = json!({"input": "for Ada's account"});
                let came = put(&format!("{}/responses", server.at), &mut body, &AtomicBool::new(false), access).await;
                let asked = server.asked();
                let whose = asked.iter().map(|one| one.header("authorization").unwrap_or_default().to_string());
                (came.map(|answer| answer.status().as_u16()), whose.collect::<Vec<_>>())
            })
        };
        assert_eq!(ask("ada"), (Ok(200), vec!["Bearer ada-1".into(), "Bearer ada-2".into()]));
        assert_eq!(ask("bob"), (Err(Trouble::Stopped), vec!["Bearer ada-1".into()]), "Bob's account never hears it");
    }

    /// A signature of a stand-in for OpenAI, and the key to check it with, as it would be published.
    fn signed(key: &KeyPair, head: Value, claims: Value) -> String {
        let part = |v: &Value| URL_SAFE_NO_PAD.encode(v.to_string());
        let text = format!("{}.{}", part(&head), part(&claims));
        let mut seal = vec![0u8; key.public_modulus_len()];
        key.sign(&RSA_PKCS1_SHA256, &SystemRandom::new(), text.as_bytes(), &mut seal).unwrap();
        format!("{text}.{}", URL_SAFE_NO_PAD.encode(seal))
    }

    fn published(key: &KeyPair) -> Value {
        // Two numbers in a list, each with its length before it; the first is longer than 127 bytes.
        let der = key.public_key().as_ref();
        let (long, short) =
            (|at: usize| usize::from(der[at]) << 8 | usize::from(der[at + 1]), |at: usize| usize::from(der[at]));
        assert_eq!((der[0], der[4], der[5]), (0x30, 0x02, 0x82));
        let n = &der[8..8 + long(6)];
        let e = &der[8 + n.len() + 2..];
        assert_eq!(e.len(), short(8 + n.len() + 1));
        let part = |bytes: &[u8]| URL_SAFE_NO_PAD.encode(bytes.strip_prefix(&[0]).unwrap_or(bytes));
        json!({"keys": [{"kid": "a", "kty": "RSA", "alg": "RS256", "n": part(n), "e": part(e)}]})
    }

    #[test]
    fn who_signed_in_is_believed_only_from_openai_to_this_app_now() {
        let key = KeyPair::generate(KeySize::Rsa2048).unwrap();
        let keys = published(&key);
        let good = json!({"iss": ISSUER, "aud": "oaiapp_1", "sub": "user-1", "email": "a@example.com", "nonce": "n", "exp": 2000});
        let head = json!({"alg": "RS256", "kid": "a"});
        let read = |token: &str| identity(token, &keys, "oaiapp_1", "n", 1000);
        let who = Identity { account: "user-1".into(), email: "a@example.com".into() };
        assert_eq!(read(&signed(&key, head.clone(), good.clone())), Some(who));

        let with = |name: &str, value: Value| {
            let mut claims = good.clone();
            claims[name] = value;
            read(&signed(&key, head.clone(), claims))
        };
        assert_eq!(with("iss", json!("https://example.com")), None, "somebody else");
        assert_eq!(with("aud", json!("oaiapp_2")), None, "another app");
        assert_eq!(with("aud", json!(["oaiapp_1", "oaiapp_2"])), None, "several apps, and it isn't said for whom");
        assert_eq!(with("nonce", json!("m")), None, "another sign-in");
        assert_eq!(with("exp", json!(600)), None, "long over");
        assert!(with("exp", json!(900)).is_some(), "a clock that is a little fast");
        assert_eq!(with("sub", json!("")), None);

        // Not sealed by the published key, sealed in another way, or changed afterwards.
        let other = KeyPair::generate(KeySize::Rsa2048).unwrap();
        assert_eq!(read(&signed(&other, head.clone(), good.clone())), None);
        assert_eq!(read(&signed(&key, json!({"alg": "none", "kid": "a"}), good.clone())), None);
        assert_eq!(read(&signed(&key, json!({"alg": "RS256", "kid": "b"}), good.clone())), None);
        let token = signed(&key, head, good.clone());
        let mut claims = good;
        claims["sub"] = json!("user-2");
        let seal = token.rsplit('.').next().unwrap();
        let forged =
            format!("{}.{}.{seal}", token.split('.').next().unwrap(), URL_SAFE_NO_PAD.encode(claims.to_string()));
        assert_eq!(read(&forged), None);
        assert_eq!(read("a.b"), None);
        assert_eq!(read(""), None);
    }

    #[test]
    fn only_the_browser_s_way_back_counts() {
        let from = |target: &str, host: &str| {
            visit(&format!("GET {target} HTTP/1.1\r\nHost: {host}\r\nAccept: */*\r\n\r\n"), 4711, "word")
        };
        let here = "127.0.0.1:4711";
        assert_eq!(
            from("/auth/callback?code=c%2F1&state=word&client_id=oaiapp_1", here),
            Visit::Back { code: "c/1".into(), client: Some("oaiapp_1".into()) }
        );
        assert_eq!(from("/auth/callback?code=c&state=word", here), Visit::Back { code: "c".into(), client: None });
        assert_eq!(from("/auth/callback?error=access_denied&state=word", here), Visit::Refused("access_denied".into()));
        assert_eq!(from("/auth/callback?state=word", here), Visit::Refused(String::new()));
        // Without the word that was sent along, with two of them, for another path or by another name.
        assert_eq!(from("/auth/callback?code=c&state=other", here), Visit::Nobody);
        assert_eq!(from("/auth/callback?code=c", here), Visit::Nobody);
        assert_eq!(from("/auth/callback?code=c&state=word&state=word", here), Visit::Nobody);
        assert_eq!(from("/favicon.ico", here), Visit::Nobody);
        assert_eq!(from("/auth/callback?code=c&state=word", "evil.example:4711"), Visit::Nobody);
        assert_eq!(
            visit("POST /auth/callback?code=c&state=word HTTP/1.1\r\nHost: 127.0.0.1:4711", 4711, "word"),
            Visit::Nobody
        );
        assert_eq!(visit("", 4711, "word"), Visit::Nobody);
    }

    #[test]
    fn what_went_wrong_is_told_by_openai_s_own_word() {
        assert_eq!(code_in(&json!({"error": "invalid_grant", "error_description": "x"})), "invalid_grant");
        assert_eq!(code_in(&json!({"error": {"code": "model_not_found"}})), "model_not_found");
        assert_eq!(
            code_in(&json!({"detail": {"code": "subscription_sharing_user_not_eligible"}})),
            "subscription_sharing_user_not_eligible"
        );
        // A sentence may repeat what was asked: it is neither shown nor logged.
        assert_eq!(code_in(&json!({"detail": "Your question “where do I live” is …"})), "");
        assert_eq!(code_in(&Value::Null), "");
        let limit = "subscription_sharing_usage_limit_exceeded";
        assert_eq!(code_in(&json!({"type": "response.failed", "response": {"error": {"code": limit}}})), limit);
        assert_eq!(code_in(&json!({"type": "error", "code": "server_error"})), "server_error");

        assert_eq!(trouble(429, "subscription_sharing_usage_limit_exceeded"), Trouble::Limit);
        assert_eq!(trouble(403, "subscription_sharing_user_not_eligible"), Trouble::NoPlan);
        assert_eq!(trouble(400, "invalid_grant"), Trouble::SignedOut);
        assert_eq!(trouble(400, "refresh_token_reused"), Trouble::SignedOut);
        assert_eq!(trouble(401, ""), Trouble::SignedOut);
        assert_eq!(trouble(503, "subscription_sharing_usage_unavailable"), Trouble::Busy);
        assert_eq!(trouble(429, ""), Trouble::Busy);
        assert_eq!(trouble(400, "access_denied"), Trouble::NotAllowed);
        assert_eq!(trouble(404, "model_not_found"), Trouble::Other("model_not_found".into()));
        assert_eq!(trouble(418, ""), Trouble::Other("418".into()));
        assert_eq!((Trouble::Limit.help(), Trouble::SignedOut.help(), Trouble::Busy.help()), ("usage", "signin", ""));
    }

    #[test]
    fn the_models_of_the_plan_come_in_openai_s_order_with_what_they_can() {
        let level = |e: &str| json!({"effort": e, "description": "…"});
        let list = json!({"models": [
            {"slug": "big", "display_name": "Big", "visibility": "list", "supported_reasoning_levels": [level("low"), level("medium"), level("high")]},
            {"slug": "hidden", "display_name": "Hidden", "visibility": "hide"},
            {"slug": "plain", "visibility": "list"},
            {"display_name": "Nameless", "visibility": "list"},
        ]});
        let all = models_in(&list);
        assert_eq!(
            all.iter().map(|m| (m.id.as_str(), m.name.as_str())).collect::<Vec<_>>(),
            [("big", "Big"), ("plain", "plain")]
        );
        assert!(models_in(&json!({"data": []})).is_empty());
        let effort = |of: &Model, thought| models::effort(of.can.efforts.as_deref(), thought);
        assert_eq!(["quick", "balanced", "thorough"].map(|t| effort(&all[0], t)), ["low", "medium", "high"].map(Some));
        assert_eq!(effort(&all[1], "thorough"), None, "a model that knows no levels is told none");
    }

    #[test]
    fn a_long_key_is_kept_in_pieces() {
        let mut store: Vec<Option<Vec<u8>>> = vec![None; PIECES];
        let mut put = |key: &str| {
            let is_kept = split(key, |n, part| {
                store[n] = part.map(<[u8]>::to_vec);
                true
            });
            assert!(store.iter().flatten().all(|part| part.len() <= PIECE));
            (is_kept, joined(|n| store[n].clone()))
        };
        let long = "x".repeat(2 * PIECE + 7);
        assert_eq!(put(&long), (true, Some(long)));
        assert_eq!(put("short"), (true, Some("short".into())), "nothing of the longer one is left");
        assert!(!put(&"y".repeat(PIECES * PIECE + 1)).0);
        assert_eq!(joined(|_| None), None);
        assert!(!split("key", |_, _| false), "a store that refuses");
    }

    #[test]
    fn this_computer_s_number_is_made_up_and_well_formed() {
        let (a, b) = (new_host().unwrap(), new_host().unwrap());
        assert_ne!(a, b);
        let form = regex::Regex::new(r"^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$")
            .unwrap();
        assert!(form.is_match(&a), "{a}");
    }

    #[test]
    fn the_page_in_the_browser_shows_text_and_runs_nothing() {
        let page = page("<b>1</b>", "a & b");
        assert!(page.contains("&lt;b&gt;1&lt;/b&gt;") && page.contains("a &amp; b"));
        assert!(!page.contains("<script"));
    }
}
