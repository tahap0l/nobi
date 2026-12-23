//! For the CI job alone (`.github/workflows/call-test.yml`, feature `call-test`): a talk from the press to the end in
//! the web views of Windows and macOS, which Nobi's makers don't have at hand. The bubble opens, the page asks for the
//! microphone and makes its offer, all as in the app; only OpenAI is somebody else, a second connection in the same web
//! view (`trial.js`). What came of it goes into the file `NOBI_CALL_SAID`, as one line of JSON, and the app quits.

use std::sync::{mpsc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::webview::{PermissionKind, PermissionResponse};
use tauri::AppHandle;

use super::{press, talk, Why};

/// So long it may take from the press until the two hear each other, a cold start of the sound included.
const PATIENCE: Duration = Duration::from_secs(45);
/// What is asked of the page is answered at once, unless it hangs.
const ANSWERS: Duration = Duration::from_secs(5);
/// It stays on the screen for so long after that: somebody takes a picture (`scripts/call-test.mjs`).
const SHOWN: Duration = Duration::from_secs(4);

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
    let since = Instant::now();
    while since.elapsed() < Duration::from_secs(10) {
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
    let since = Instant::now();
    loop {
        let page = now(app);
        if is(&page) || since.elapsed() > wait {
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
    let since = Instant::now();
    press(app);
    let hears = |page: &Value| {
        let [user, voice] = seen().loud;
        let all = page["said"].as_array().is_some_and(|said| said.len() >= 2) && page["heard"].as_u64() > Some(20);
        (page["state"] == "on" && all && user > 0.0 && voice > 0.0) || page["code"] != ""
    };
    let page = until(app, PATIENCE, hears);
    let seconds = (since.elapsed().as_secs_f64() * 10.0).round() / 10.0;
    let mut out = json!({"page": page, "seconds": seconds});
    if page["state"] == "on" {
        std::thread::sleep(SHOWN);
        // The microphone closes, and opens again.
        for (what, state) in [("muted", "muted"), ("again", "on")] {
            ask(app, "(document.querySelector('.live-bar .tool').click(), '')");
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

pub fn begin(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        // The app has its start behind it, as when somebody presses the wave.
        std::thread::sleep(Duration::from_secs(8));
        let mut all = vec![talk_once(&app, false)];
        // No microphone here: the offer and the line can be tried all the same.
        if all[0]["page"]["code"].as_str().is_some_and(|code| code.contains("mic-")) {
            all.push(talk_once(&app, true));
        }
        let line = json!(all).to_string();
        let file = std::env::var_os("NOBI_CALL_SAID").unwrap_or_default();
        println!("call-test: {line} {:?}", std::fs::write(file, &line));
        std::thread::sleep(Duration::from_secs(2));
        app.exit(0);
    });
}
