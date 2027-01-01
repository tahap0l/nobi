//! Speaking instead of typing, into one of Nobi's own boxes: the mascot's line, a message to an agent, the
//! launcher, a note. It only writes: the words land in the box, and nothing sends them on.
//!
//! Who listens is the user's choice (`dictate_by`):
//! - the system's own dictation (Windows' voice typing, macOS Dictation), which types into the box that has the
//!   keyboard. Nobi hears nothing of it. Linux has none;
//! - OpenAI, for whoever has stored a key for it and said yes to it (`mind::agreed_to`). Then the bubble's page
//!   records for as long as the button or the key is held: it is the one page that may have the microphone
//!   (`live::may`), and it says so all the while. The sound comes here and goes to OpenAI's transcription
//!   endpoint in one request; the words come back into the box that asked.
//!
//! Neither the sound nor the words are kept, and neither stands in a log line: the log gets who listened, for
//! how long, and a word for what went wrong.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, WebviewWindow};

use crate::i18n::pick;
use crate::live::Why;
use crate::mind::{self, Who};
use crate::{island, live, log, talk};

/// OpenAI's own address for it.
const TRANSCRIPTIONS: &str = "https://api.openai.com/v1/audio/transcriptions";
/// The models that write down what is said, the newest first: not every account has that one.
const MODELS: [&str; 3] = ["gpt-transcribe", "gpt-4o-transcribe", "whisper-1"];
const CONNECTS: Duration = Duration::from_secs(10);
const ANSWERS: Duration = Duration::from_secs(40);
/// Nobody dictates for longer in one go: then the bubble is told to stop.
pub const LONGEST: Duration = Duration::from_secs(90);
/// As much sound as that takes at a web view's highest rate, and far below what OpenAI takes (25 MB).
const MOST_SOUND: usize = 6 * 1024 * 1024;
/// As long as the longest message to an agent.
const MOST_WORDS: usize = crate::tell::MAX_TEXT;
/// The key was held for at least so long: letting go of it ends the dictation. A shorter press began it, and the
/// next one ends it.
const HELD: Duration = Duration::from_millis(450);

/// The dictation the bubble records for.
struct Taking {
    id: u64,
    /// The window whose box asked, and which box that is, in that page's own word for it.
    asker: String,
    into: String,
    began: Instant,
}

static TAKING: Mutex<Option<Taking>> = Mutex::new(None);
static COUNT: AtomicU64 = AtomicU64::new(0);

fn taking() -> MutexGuard<'static, Option<Taking>> {
    TAKING.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Whether the bubble records for a dictation: then it may have the microphone (`live::may`).
pub fn is_on() -> bool {
    taking().is_some()
}

/// Which of Nobi's boxes has the keyboard, as its page says: the window, and the box. The key goes there.
static AT: Mutex<Option<(String, String)>> = Mutex::new(None);
/// When the key went down, and when it came up again.
static KEY: Mutex<(Option<Instant>, Option<Instant>)> = Mutex::new((None, None));

/// A box's name is a word of its page's, and no more.
fn is_a_box(into: &str) -> bool {
    (1..=40).contains(&into.len()) && into.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == ':')
}

/// Who listens, as things stand. The system's own only where there is one.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum By {
    System,
    OpenAi,
}

/// The user's choice, as far as it can be had: else why not, in a word for the page ("nobody": no way to on this
/// system; "key": OpenAI was chosen, and there is no key for it that the user has said yes to).
fn listener(by: &str, has_system: bool, agreed: bool, has_key: impl FnOnce() -> bool) -> Result<By, &'static str> {
    match by {
        "openai" if agreed && has_key() => Ok(By::OpenAi),
        "openai" => Err("key"),
        _ if has_system => Ok(By::System),
        _ => Err("nobody"),
    }
}

/// Whether this system has a dictation of its own that Nobi can start.
const HAS_SYSTEM: bool = cfg!(any(windows, target_os = "macos"));

/// What came of a press: the system's own dictation has begun and types by itself, or the bubble records for `id`.
#[derive(Clone, Copy, Debug, Serialize)]
pub struct Begun {
    by: By,
    id: u64,
}

/// A box's microphone was pressed, or the key while that box has the keyboard. `into`: which box, in the page's
/// own word. Rejects with a word for why not.
#[tauri::command(async)]
pub fn dictate_begin(app: AppHandle, window: WebviewWindow, into: String) -> Result<Begun, String> {
    let asker = window.label().to_string();
    if !is_a_box(&into) {
        return Err("broken".into());
    }
    // The key was held, and let go of before the page came to ask: what is said now was not meant for it.
    let key = *KEY.lock().unwrap_or_else(PoisonError::into_inner);
    if let (Some(down), Some(up)) = key {
        if up > down && up.duration_since(down) >= HELD {
            *KEY.lock().unwrap_or_else(PoisonError::into_inner) = (None, None);
            return Err("late".into());
        }
    }
    let s = crate::current(&app);
    let by = listener(&s.dictate_by, HAS_SYSTEM, mind::agreed_to(&s, Who::OpenAi), || {
        mind::keys::read(Who::OpenAi, "").ok().flatten().is_some()
    })?;
    if by == By::System {
        if asker == island::WINDOW_LABEL {
            let win = window.clone();
            let _ = crate::busy::on_main(&app, "dictate::dictate_begin", move || island::set_typing(&win, true));
        }
        by_the_system(&app)?;
        log::line("dictate: the system's own");
        return Ok(Begun { by, id: 0 });
    }
    // A talk hears the user already, through the same microphone.
    if live::is_on() {
        return Err("talk".into());
    }
    let id = COUNT.fetch_add(1, Ordering::Relaxed) + 1;
    let before = taking().replace(Taking { id, asker: asker.clone(), into, began: Instant::now() });
    if let Some(before) = before {
        let _ = app.emit_to(talk::LABEL, "dictate-stop", json!({ "id": before.id, "keep": false }));
    }
    watch(&app, id);
    // Its own line is recorded where the user is; for another window's box the bubble comes to say that it listens.
    if asker != talk::LABEL {
        talk::say(&app, "hears", &json!({ "id": id }).to_string());
    }
    Ok(Begun { by, id })
}

/// Ends `id` when it has gone on for too long.
fn watch(app: &AppHandle, id: u64) {
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(LONGEST);
        stop(&app, id, true);
    });
}

/// Tells the bubble to stop recording for `id`: with `keep` what it has is written down, without it is thrown away.
fn stop(app: &AppHandle, id: u64, keep: bool) {
    let is_it = taking().as_ref().is_some_and(|taking| taking.id == id);
    if !is_it {
        return;
    }
    if !keep {
        over(app, id, "", "");
    }
    let _ = app.emit_to(talk::LABEL, "dictate-stop", json!({ "id": id, "keep": keep }));
}

/// A talk begins: it takes the microphone, and what was being dictated goes unwritten.
pub fn give_way(app: &AppHandle) {
    let id = taking().as_ref().map(|taking| taking.id);
    if let Some(id) = id {
        stop(app, id, false);
    }
}

/// The button was pressed again, the box lost the keyboard, or the user turned away (`keep` false).
#[tauri::command(async)]
pub fn dictate_end(app: AppHandle, id: u64, keep: bool) {
    stop(&app, id, keep);
}

/// The dictation `id` is over: its box gets the words, or a word for why there are none.
fn over(app: &AppHandle, id: u64, words: &str, why: &str) {
    let done = {
        let mut taking = taking();
        if taking.as_ref().is_some_and(|taking| taking.id == id) {
            taking.take()
        } else {
            None
        }
    };
    let Some(done) = done else { return };
    live::let_go_of_the_microphone();
    log::line(format!(
        "dictate: openai, {} s: {}",
        done.began.elapsed().as_secs(),
        if why.is_empty() { "written" } else { why }
    ));
    let told = json!({ "id": id, "into": done.into, "text": words, "why": why });
    let _ = app.emit_to(done.asker.as_str(), "dictated", &told);
    // The bubble that came only to listen goes again.
    if done.asker != talk::LABEL {
        let _ = app.emit_to(talk::LABEL, "dictated", &told);
    }
}

/// The bubble's page has what was said, as the web view recorded it: `sound` in base64, `kind` its MIME type.
/// Gives nothing back: the words go to the box that asked (`dictated`).
#[tauri::command]
pub async fn dictate_heard(app: AppHandle, id: u64, sound: String, kind: String) {
    let is_it = taking().as_ref().is_some_and(|taking| taking.id == id);
    if !is_it {
        return;
    }
    let lang = crate::i18n::current().to_string();
    let written = async {
        if sound.len() > MOST_SOUND * 4 / 3 + 4 {
            return Err(Why::new("broken", "too long"));
        }
        let sound = STANDARD.decode(sound.trim()).map_err(|_| Why::new("broken", "no sound"))?;
        let form = Form::of(&kind).ok_or_else(|| Why::new("broken", "a kind of sound nobody takes"))?;
        if sound.is_empty() {
            return Ok(String::new());
        }
        let key = tauri::async_runtime::spawn_blocking(|| mind::keys::read(Who::OpenAi, "").ok().flatten())
            .await
            .ok()
            .flatten()
            .ok_or_else(|| Why::new("nobody", "no key"))?;
        let address = live::tried("NOBI_DICTATE_AT");
        write_down(address.as_deref().unwrap_or(TRANSCRIPTIONS), &key, &sound, form, &lang).await
    }
    .await;
    match written {
        Ok(words) => over(&app, id, &words, ""),
        Err(why) => over(&app, id, "", &why.code),
    }
}

/// The page says which of its boxes has the keyboard, or that none has (`into` empty).
#[tauri::command(async)]
pub fn dictate_at(window: WebviewWindow, into: String) {
    let mut at = AT.lock().unwrap_or_else(PoisonError::into_inner);
    let label = window.label();
    if is_a_box(&into) {
        *at = Some((label.to_string(), into));
    } else if at.as_ref().is_some_and(|(window, _)| window == label) {
        *at = None;
    }
}

/// The shortcut: down, it begins a dictation where the keyboard is, in the mascot's line when that is in none of
/// Nobi's boxes; up again after being held, it ends it. A short press begins, and the next one ends.
pub fn key(app: &AppHandle, down: bool) {
    let now = Instant::now();
    if !down {
        let held = {
            let mut key = KEY.lock().unwrap_or_else(PoisonError::into_inner);
            key.1 = Some(now);
            key.0.is_some_and(|went| now.duration_since(went) >= HELD)
        };
        let id = taking().as_ref().map(|taking| taking.id);
        if let Some(id) = id.filter(|_| held) {
            stop(app, id, true);
        }
        return;
    }
    let on = taking().as_ref().map(|taking| taking.id);
    if let Some(id) = on {
        *KEY.lock().unwrap_or_else(PoisonError::into_inner) = (None, None);
        return stop(app, id, true);
    }
    *KEY.lock().unwrap_or_else(PoisonError::into_inner) = (Some(now), None);
    let at = AT.lock().unwrap_or_else(PoisonError::into_inner).clone();
    match at {
        // The island's page asks for its own box, as its button would.
        Some((window, into)) if window == island::WINDOW_LABEL => {
            let _ = app.emit_to(island::WINDOW_LABEL, "dictate-key", into);
        }
        _ => talk::say(app, "dictate", ""),
    }
}

// ── The system's own ─────────────────────────────────────────────────────────

/// Starts the system's own dictation into the box that has the keyboard: Windows' voice typing (Win+H), macOS
/// Dictation. Nobi never hears the sound; the system types the words.
#[cfg(windows)]
pub fn by_the_system(_app: &AppHandle) -> Result<(), String> {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_H,
        VK_LWIN,
    };
    let key = |vk: VIRTUAL_KEY, up: bool| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                dwFlags: if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) },
                ..Default::default()
            },
        },
    };
    // Let the window with the box become the foreground window first, so voice typing writes into it.
    std::thread::sleep(Duration::from_millis(120));
    let inputs = [key(VK_LWIN, false), key(VK_H, false), key(VK_H, true), key(VK_LWIN, true)];
    // SAFETY: four key events of the right size, which the system copies.
    let sent = unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) };
    if sent as usize == inputs.len() {
        Ok(())
    } else {
        Err(pick("Couldn't start voice typing.", "Sesle yazma başlatılamadı.").to_string())
    }
}

#[cfg(target_os = "macos")]
pub fn by_the_system(app: &AppHandle) -> Result<(), String> {
    let (tx, rx) = std::sync::mpsc::channel();
    let _ = crate::busy::on_main(app, "dictate::by_the_system", move || {
        let _ = tx.send(crate::mac_panel::start_dictation());
    });
    match rx.recv_timeout(Duration::from_secs(2)) {
        Ok(true) => Ok(()),
        _ => Err(pick(
            "Turn on Dictation in System Settings → Keyboard, then try again.",
            "Sistem Ayarları → Klavye'den Dikte'yi aç ve yeniden dene.",
        )
        .to_string()),
    }
}

#[cfg(target_os = "linux")]
pub fn by_the_system(_app: &AppHandle) -> Result<(), String> {
    Err(pick("Linux has no system dictation.", "Linux'ta sistem dikte özelliği yok.").to_string())
}

// ── OpenAI ───────────────────────────────────────────────────────────────────

/// What a web view records in, as OpenAI takes it: the name its file gets says which it is.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Form {
    file: &'static str,
    kind: &'static str,
}

impl Form {
    /// By the MIME type the recorder names ("audio/webm;codecs=opus"); None for what nobody takes.
    fn of(kind: &str) -> Option<Form> {
        let kind = kind.split(';').next().unwrap_or_default().trim().to_ascii_lowercase();
        let (file, kind) = match kind.as_str() {
            "audio/webm" => ("speech.webm", "audio/webm"),
            "audio/mp4" | "audio/x-m4a" | "audio/aac" => ("speech.mp4", "audio/mp4"),
            "audio/ogg" => ("speech.ogg", "audio/ogg"),
            "audio/wav" | "audio/x-wav" | "audio/wave" => ("speech.wav", "audio/wav"),
            _ => return None,
        };
        Some(Form { file, kind })
    }
}

/// The language as OpenAI's older models take a hint of it: two letters.
fn hint(lang: &str) -> &str {
    lang.split(['-', '_']).next().unwrap_or_default()
}

/// A line that stands in nothing that is sent.
fn boundary() -> String {
    let mut bytes = [0u8; 16];
    // Without the system's randomness the clock does: it only has to be no part of the sound.
    if getrandom::fill(&mut bytes).is_err() {
        let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_nanos());
        bytes.copy_from_slice(&nanos.to_le_bytes());
    }
    format!("nobi-{}", bytes.iter().map(|b| format!("{b:02x}")).collect::<String>())
}

/// What is sent: the model, that the answer is to be plain JSON, the language where the model takes a hint, the sound.
fn body(boundary: &str, model: &str, lang: &str, sound: &[u8], form: Form) -> Vec<u8> {
    let mut out = Vec::with_capacity(sound.len() + 600);
    let mut field = |name: &str, value: &str| {
        out.extend_from_slice(
            format!("--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n").as_bytes(),
        );
    };
    field("model", model);
    field("response_format", "json");
    // The newest takes several and is told none: it tells by itself. The older ones take one.
    if model != MODELS[0] && hint(lang).len() == 2 {
        field("language", hint(lang));
    }
    out.extend_from_slice(
        format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{}\"\r\nContent-Type: {}\r\n\r\n",
            form.file, form.kind
        )
        .as_bytes(),
    );
    out.extend_from_slice(sound);
    out.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
    out
}

/// What was said, as it is put into a box: one run of text without signs that do something there, no longer than a message.
fn words_of(said: &Value) -> String {
    let text = said["text"].as_str().unwrap_or_default();
    let plain: String = text.chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    plain.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(MOST_WORDS).collect()
}

/// Has OpenAI write down what was said.
async fn write_down(address: &str, key: &str, sound: &[u8], form: Form, lang: &str) -> Result<String, Why> {
    let client = reqwest::Client::builder()
        .connect_timeout(CONNECTS)
        .timeout(ANSWERS)
        // What was said goes to OpenAI and nowhere on from there.
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| Why::new("offline", "no client"))?;
    let mut older = MODELS.into_iter().skip(1);
    let mut model = MODELS[0];
    loop {
        let boundary = boundary();
        let asked = client
            .post(address)
            .bearer_auth(key)
            .header("content-type", format!("multipart/form-data; boundary={boundary}"))
            .body(body(&boundary, model, lang, sound, form));
        // reqwest's own words for what went wrong name the address, and are of no use to anybody.
        let reply = match asked.send().await {
            Ok(reply) => reply,
            Err(err) if err.is_timeout() && !err.is_connect() => return Err(Why::new("late", "")),
            Err(_) => return Err(Why::new("offline", "")),
        };
        let status = reply.status();
        let said: Value = reply.json().await.unwrap_or_default();
        if status.is_success() {
            return Ok(words_of(&said));
        }
        let why = Why::refused(status.as_u16(), &said, "");
        if why.code.ends_with("model_not_found") {
            model = older.next().ok_or(why)?;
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

    const WEBM: Form = Form { file: "speech.webm", kind: "audio/webm" };

    #[test]
    fn nobody_listens_whom_the_user_has_not_said_yes_to() {
        let key = || true;
        assert_eq!(listener("system", true, false, key), Ok(By::System));
        assert_eq!(listener("system", false, true, key), Err("nobody"), "Linux has no dictation of its own");
        assert_eq!(listener("openai", true, true, key), Ok(By::OpenAi));
        assert_eq!(listener("openai", true, false, key), Err("key"), "a key alone is no yes");
        assert_eq!(listener("openai", true, true, || false), Err("key"), "and a yes without a key listens to nothing");
        // It never falls back to somebody the user didn't choose.
        assert_eq!(listener("openai", true, false, || panic!("nobody looks for a key then")), Err("key"));
        assert_eq!(listener("", true, true, key), Ok(By::System), "what can't be read is the system's own");
    }

    #[test]
    fn the_sound_goes_as_the_web_view_recorded_it() {
        assert_eq!(Form::of("audio/webm;codecs=opus"), Some(WEBM));
        assert_eq!(Form::of(" Audio/MP4 ").map(|form| form.file), Some("speech.mp4"));
        assert_eq!(Form::of("audio/ogg; codecs=opus").map(|form| form.kind), Some("audio/ogg"));
        for none in ["", "video/webm", "text/html", "audio/../../etc"] {
            assert_eq!(Form::of(none), None, "{none}");
        }
        assert_eq!((hint("tr"), hint("pt-BR"), hint("zh-Hans")), ("tr", "pt", "zh"));
    }

    #[test]
    fn the_request_names_the_model_and_carries_the_sound_untouched() {
        let sound = [0u8, 13, 10, 45, 45, 255, 1];
        let sent = body("nobi-x", MODELS[1], "tr", &sound, WEBM);
        let text = String::from_utf8_lossy(&sent);
        assert!(text.contains("name=\"model\"\r\n\r\ngpt-4o-transcribe\r\n"), "{text}");
        assert!(text.contains("name=\"language\"\r\n\r\ntr\r\n"));
        assert!(text.contains("name=\"file\"; filename=\"speech.webm\"\r\nContent-Type: audio/webm\r\n\r\n"));
        assert!(text.ends_with("\r\n--nobi-x--\r\n"));
        let at = sent.windows(sound.len()).position(|part| part == sound);
        assert!(at.is_some(), "byte for byte");
        // The newest model finds the language by itself.
        let newest = String::from_utf8_lossy(&body("nobi-x", MODELS[0], "tr", &sound, WEBM)).into_owned();
        assert!(!newest.contains("language"));
        assert!(boundary() != boundary() && boundary().len() == 37);
    }

    #[test]
    fn what_comes_back_is_one_run_of_plain_text() {
        assert_eq!(words_of(&json!({"text": "  Call the\nnotary\ttomorrow. \u{7}"})), "Call the notary tomorrow.");
        assert_eq!(words_of(&json!({"text": 7})), "");
        assert_eq!(words_of(&json!({})), "");
        assert_eq!(words_of(&json!({"text": "a".repeat(MOST_WORDS + 50)})).len(), MOST_WORDS);
    }

    #[test]
    fn a_box_is_named_by_a_word_and_nothing_else() {
        assert!(is_a_box("line") && is_a_box("tell:s-12") && is_a_box("note"));
        for none in ["", "a b", "../x", "<b>", &"x".repeat(41)] {
            assert!(!is_a_box(none), "{none}");
        }
    }

    /// Answers one request after another with these, and gives what was asked: the key's line, and the body.
    fn far_end(replies: Vec<(u16, &'static str)>) -> (String, std::thread::JoinHandle<Vec<(String, String, Vec<u8>)>>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}/v1/audio/transcriptions", listener.local_addr().unwrap());
        let served = std::thread::spawn(move || {
            let mut asked = Vec::new();
            for (status, body) in replies {
                let (mut stream, _) = listener.accept().unwrap();
                let mut from = BufReader::new(stream.try_clone().unwrap());
                let (mut length, mut key, mut kind) = (0, String::new(), String::new());
                for line in from.by_ref().lines().map_while(Result::ok).take_while(|line| !line.is_empty()) {
                    let low = line.to_lowercase();
                    if let Some(n) = low.strip_prefix("content-length:") {
                        length = n.trim().parse().unwrap();
                    }
                    if low.starts_with("authorization:") {
                        key = line.clone();
                    }
                    if low.starts_with("content-type:") {
                        kind = line;
                    }
                }
                let mut sent = vec![0; length];
                from.read_exact(&mut sent).unwrap();
                asked.push((key, kind, sent));
                let head = format!("HTTP/1.1 {status} x\r\ncontent-type: application/json\r\nconnection: close\r\ncontent-length: {}\r\n\r\n", body.len());
                stream.write_all(format!("{head}{body}").as_bytes()).unwrap();
            }
            asked
        });
        (address, served)
    }

    fn ask(address: &str) -> Result<String, Why> {
        tauri::async_runtime::block_on(write_down(address, "sk-test", b"RIFFsound", WEBM, "en"))
    }

    #[test]
    fn the_sound_goes_out_with_the_key_and_the_words_come_back() {
        let (address, served) = far_end(vec![(200, r#"{"text":" Remind me at eight. ","usage":{"type":"tokens"}}"#)]);
        assert_eq!(ask(&address), Ok("Remind me at eight.".into()));
        let asked = served.join().unwrap();
        let (key, kind, sent) = &asked[0];
        assert!(key.ends_with("Bearer sk-test"));
        let boundary = kind.split("boundary=").nth(1).expect("a multipart form");
        let text = String::from_utf8_lossy(sent);
        assert!(text.starts_with(&format!("--{boundary}\r\n")) && text.ends_with(&format!("--{boundary}--\r\n")));
        assert!(text.contains("gpt-transcribe") && text.contains("RIFFsound"));
    }

    #[test]
    fn an_account_without_the_newest_model_gets_the_one_before() {
        let none = r#"{"error":{"type":"invalid_request_error","code":"model_not_found","message":"no such"}}"#;
        let (address, served) = far_end(vec![(404, none), (404, none), (200, r#"{"text":"ok"}"#)]);
        assert_eq!(ask(&address), Ok("ok".into()));
        let models: Vec<_> = served
            .join()
            .unwrap()
            .iter()
            .map(|(_, _, sent)| {
                MODELS.into_iter().find(|m| String::from_utf8_lossy(sent).contains(&format!("\r\n{m}\r\n")))
            })
            .collect();
        assert_eq!(models, MODELS.map(Some));
    }

    #[test]
    fn a_refusal_is_a_word_and_never_what_openai_wrote() {
        let run = |status, body| {
            let (address, served) = far_end(vec![(status, body)]);
            let answer = ask(&address);
            served.join().unwrap();
            answer.unwrap_err()
        };
        let key = r#"{"error":{"code":"invalid_api_key","message":"Incorrect API key provided: sk-t**st"}}"#;
        assert_eq!(run(401, key), Why { code: "refused:401:invalid_api_key".into(), said: String::new() });
        assert_eq!(run(429, r#"{"error":{"code":"insufficient_quota"}}"#).code, "refused:429:insufficient_quota");
        assert_eq!(run(500, "not json").code, "refused:500");
        assert_eq!(ask("http://127.0.0.1:9/").unwrap_err().code, "offline");
    }

    #[test]
    fn a_turn_to_somewhere_else_is_not_followed() {
        let other = TcpListener::bind("127.0.0.1:0").unwrap();
        other.set_nonblocking(true).unwrap();
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}/v1/audio/transcriptions", listener.local_addr().unwrap());
        let to = other.local_addr().unwrap();
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut some = [0; 4096];
            let _ = stream.read(&mut some);
            let head = format!("HTTP/1.1 307 Elsewhere\r\nlocation: http://{to}/\r\nconnection: close\r\n");
            let _ = stream.write_all(format!("{head}content-length: 0\r\n\r\n").as_bytes());
        });
        assert_eq!(ask(&address).unwrap_err().code, "refused:307");
        assert!(other.accept().is_err(), "what was said went nowhere else");
    }

    #[test]
    fn the_bubble_has_the_microphone_while_it_records_for_a_dictation_and_no_longer() {
        use tauri::webview::{PermissionKind, PermissionResponse};
        let mic = |window: &str| matches!(live::may(window, PermissionKind::Microphone), PermissionResponse::Allow);
        let _one = ONE.lock().unwrap_or_else(PoisonError::into_inner);
        *taking() = None;
        assert!(!mic("talk"));
        *taking() = Some(Taking { id: 3, asker: "island".into(), into: "tell".into(), began: Instant::now() });
        assert!(mic("talk"), "it records for the island's box");
        assert!(!mic("island") && !mic("settings") && !mic("buddy"), "the island never has it");
        *taking() = None;
        assert!(!mic("talk"));
    }

    /// The tests that keep a dictation, one at a time.
    static ONE: Mutex<()> = Mutex::new(());
}
