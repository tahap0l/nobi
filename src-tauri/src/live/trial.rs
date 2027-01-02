//! For the CI job alone (`.github/workflows/call-test.yml`, feature `call-test`), on systems that Nobi's makers don't
//! have at hand. Two things are tried, both with the app's own code, and what came of each goes into the file
//! `NOBI_CALL_SAID` as a line of JSON; then the app quits. Nobody signs in, and nobody is called.
//! - The way to OpenAI's Codex where there is none: the real package from the real registry, the program in it, the
//!   page that signing in begins with (which isn't opened), and away with all of it.
//! - A talk from the press to the end in the system's web view: the bubble opens, the page asks for the microphone and
//!   makes its offer. Only OpenAI is somebody else, a second connection in the same web view (`trial.js`).

use std::io::Write as _;
use std::sync::atomic::AtomicBool;
use std::sync::{mpsc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::webview::{PermissionKind, PermissionResponse};
use tauri::AppHandle;

use super::codex::Server;
use super::notes::Notes;
use super::{fetch, own, press, signin, talk, Why};
use crate::settings;

/// So long it may take from the press until the two hear each other, a cold start of the sound included.
const PATIENCE: Duration = Duration::from_secs(45);
/// What is asked of the page is answered at once, unless it hangs.
const ANSWERS: Duration = Duration::from_secs(5);
/// It stays on the screen for so long after that: somebody takes a picture (`scripts/call-test.mjs`).
const SHOWN: Duration = Duration::from_secs(4);

/// In seconds, to a tenth.
fn since(then: Instant) -> f64 {
    (then.elapsed().as_secs_f64() * 10.0).round() / 10.0
}

// ── OpenAI's Codex ───────────────────────────────────────────────────────────

fn names(folder: &std::path::Path) -> Vec<String> {
    let all = std::fs::read_dir(folder).into_iter().flatten().flatten();
    let mut all: Vec<_> = all.map(|one| one.file_name().to_string_lossy().into_owned()).collect();
    all.sort();
    all
}

fn codex(app: &AppHandle) -> Value {
    let folder = settings::local_dir().join("codex");
    let mut out = json!({"size": fetch::size(), "there": own::all(true).len()});
    let then = Instant::now();
    let never = AtomicBool::new(false);
    let fetched = tauri::async_runtime::block_on(fetch::fetch(&never, |_| ()));
    out["fetching"] = json!(since(then));
    out["takes"] = json!(fetch::takes());
    out["holds"] = json!(names(&folder.join(fetch::VERSION)));
    if let Err(why) = fetched {
        out["why"] = json!(why.in_a_line());
        return out;
    }
    let begun = crate::mind::nowhere().map_err(|err| Why::new("nowhere", err)).and_then(|nowhere| {
        let one = own::all(true).pop().ok_or_else(|| Why::new("nobody", ""))?;
        let then = Instant::now();
        let server = Server::start(&one, &nowhere)?;
        out["starting"] = json!(since(then));
        out["version"] = json!(server.version);
        out["account"] = json!(format!("{:?}", server.account()?));
        // Named and not opened, as if there were no browser: then it is called off.
        let mut page = String::new();
        let how = server.sign_in(|named| (page = named.into(), false).1, &never);
        out["page"] = json!(page.split('?').next());
        out["called off"] = json!(how.err().map(|why| why.code));
        server.end();
        // As for somebody with sessions of their own: it finds its databases there, copied (notes.rs).
        let (theirs, then) = (own::Codex { home: None, ..one }, Instant::now());
        let ahead = Notes::of(&theirs, true, &nowhere)?;
        out["ahead"] = json!({"seconds": since(then), "files": names(ahead.folder())});
        let then = Instant::now();
        Server::start(&theirs, &nowhere)?.end();
        out["ahead"]["starting"] = json!(since(then));
        Ok(())
    });
    if let Err(why) = begun {
        out["why"] = json!(why.in_a_line());
    }
    let then = Instant::now();
    tauri::async_runtime::block_on(signin::live_forget(app.clone(), true));
    out["going"] = json!(since(then));
    out["left"] = json!(names(&folder));
    out
}

// ── A talk ───────────────────────────────────────────────────────────────────

/// What Rust has seen of the talk itself.
#[derive(Default)]
struct Seen {
    /// What the web view asked for, and what it was told.
    asked: Vec<String>,
    offer: String,
    /// The loudest that the page has heard of the microphone and of the far end.
    loud: [f32; 2],
}

static SEEN: Mutex<Seen> = Mutex::new(Seen { asked: Vec::new(), offer: String::new(), loud: [0.0; 2] });

fn seen() -> MutexGuard<'static, Seen> {
    SEEN.lock().unwrap_or_else(PoisonError::into_inner)
}

pub(super) fn asked(window: &str, what: PermissionKind, answer: &PermissionResponse) {
    let answer = match answer {
        PermissionResponse::Allow => "yes",
        PermissionResponse::Deny => "no",
        _ => "as you like",
    };
    seen().asked.push(format!("{window}, {what:?}: {answer}"));
}

pub(super) fn loud(loud: [f32; 2]) {
    let mut seen = seen();
    seen.loud = [seen.loud[0].max(loud[0]), seen.loud[1].max(loud[1])];
}

/// What the page answers to this, as a text.
fn ask(app: &AppHandle, js: &str) -> String {
    let (tx, answer) = mpsc::channel();
    let Some(win) = talk::window(app) else { return String::new() };
    let _ = win.eval_with_callback(js, move |said| {
        let _ = tx.send(said);
    });
    let said = answer.recv_timeout(ANSWERS).unwrap_or_default();
    serde_json::from_str(&said).unwrap_or_default()
}

fn now(app: &AppHandle) -> Value {
    serde_json::from_str(&ask(app, "window.__trial ? __trial.now() : ''")).unwrap_or_default()
}

/// OpenAI's part: the far end's answer to the page's offer.
pub(super) fn answer(app: &AppHandle, offer: &str) -> Result<String, Why> {
    seen().offer = offer.into();
    ask(app, &format!("__trial.call({})", json!(offer)));
    let then = Instant::now();
    while then.elapsed() < Duration::from_secs(10) {
        std::thread::sleep(Duration::from_millis(100));
        let answer = ask(app, "__trial.answer || (__trial.error && '!' + __trial.error)");
        match answer.strip_prefix('!') {
            Some(error) => return Err(Why::new("trial", error)),
            None if answer.is_empty() => {}
            None => return Ok(answer),
        }
    }
    Err(Why::new("late", ""))
}

/// A Mac in a data centre has no microphone, and nobody in front of it to allow one. WebKit brings one along for its own
/// tests, which can be asked for as any other.
#[cfg(target_os = "macos")]
fn bring_a_microphone(app: &AppHandle) {
    use objc2::runtime::AnyObject;
    use objc2::{msg_send, sel};
    let Some(win) = talk::window(app) else { return };
    let _ = win.with_webview(|view| {
        // SAFETY: the web view is alive while Tauri lends it, on the main thread; the switch isn't one of WebKit's
        // public ones, so it is asked for first.
        unsafe {
            let view: &AnyObject = &*view.inner().cast();
            let configuration: *mut AnyObject = msg_send![view, configuration];
            let preferences: *mut AnyObject = msg_send![&*configuration, preferences];
            let there: bool = msg_send![&*preferences, respondsToSelector: sel!(_setMockCaptureDevicesEnabled:)];
            println!("call-test: WebKit's own microphone for tests: {there}");
            if there {
                let _: () = msg_send![&*preferences, _setMockCaptureDevicesEnabled: true];
            }
        }
    });
}

/// Waits until the page is as it should be. Gives it as it was last.
fn until(app: &AppHandle, wait: Duration, is: impl Fn(&Value) -> bool) -> Value {
    let then = Instant::now();
    loop {
        let page = now(app);
        if is(&page) || then.elapsed() > wait {
            return page;
        }
        std::thread::sleep(Duration::from_millis(250));
    }
}

/// One talk. `pretends`: the page is given a tone instead of the microphone.
fn talk_once(app: &AppHandle, pretends: bool) -> Value {
    *seen() = Seen::default();
    talk::say(app, "ask", "");
    std::thread::sleep(Duration::from_secs(3));
    #[cfg(target_os = "macos")]
    bring_a_microphone(app);
    ask(app, include_str!("trial.js"));
    if pretends {
        ask(app, "__trial.pretend()");
    }
    let page = now(app);
    if page["can"] != true {
        return json!({"page": page});
    }
    let then = Instant::now();
    press(app);
    let hears = |page: &Value| {
        let [user, voice] = seen().loud;
        let all = page["said"].as_array().is_some_and(|said| said.len() >= 2) && page["heard"].as_u64() > Some(20);
        (page["state"] == "on" && all && user > 0.0 && voice > 0.0) || page["code"] != ""
    };
    let page = until(app, PATIENCE, hears);
    let mut out = json!({"page": page, "seconds": since(then)});
    if page["state"] == "on" {
        std::thread::sleep(SHOWN);
        // The microphone closes, and opens again.
        for (what, state) in [("muted", "muted"), ("again", "on")] {
            ask(app, "(document.querySelector('.live-bar:not(.dictate-bar) .tool').click(), '')");
            out[what] = json!(until(app, Duration::from_secs(8), |page| page["state"] == state)["state"] == state);
        }
        press(app);
        let last = until(app, Duration::from_secs(8), |page| page["state"] == "" && page["messages"] != json!([]));
        out["ended"] = json!(last["state"] == "");
        out["messages"] = last["messages"].clone();
    }
    let seen = seen();
    let has = |what: &str| seen.offer.contains(what);
    out["asked"] = json!(seen.asked);
    out["loud"] = json!(seen.loud);
    out["offer"] = json!({
        "bytes": seen.offer.len(),
        "sound": has("m=audio") && has("opus/48000") && has("a=sendrecv") && has("a=ssrc"),
        "messages": has("m=application"),
        "ways": seen.offer.matches("a=candidate").count(),
    });
    out
}

fn say(line: &Value) {
    let file = std::env::var_os("NOBI_CALL_SAID").unwrap_or_default();
    let written = std::fs::OpenOptions::new().create(true).append(true).open(file);
    println!("call-test: {line} {:?}", written.and_then(|mut file| writeln!(file, "{line}")));
}

pub fn begin(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        // The app has its start behind it, as when somebody presses the wave.
        std::thread::sleep(Duration::from_secs(8));
        say(&json!({"codex": codex(&app)}));
        let own = talk_once(&app, false);
        let none = own["page"]["code"].as_str().is_some_and(|code| code.contains("mic-"));
        say(&json!({"talk": own}));
        // No microphone here: the offer and the line can be tried all the same.
        if none {
            say(&json!({"talk": talk_once(&app, true)}));
        }
        std::thread::sleep(Duration::from_secs(2));
        app.exit(0);
    });
}
