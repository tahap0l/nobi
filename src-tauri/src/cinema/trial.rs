//! For the CI job alone (`.github/workflows/cinema-test.yml`, feature `cinema-test`): opens the videos named in
//! `NOBI_CINEMA_TRY`, one after the other, writes a line into `NOBI_CINEMA_SAID` with what the page's title said
//! of each, and quits. None of the sites can be reached from where Nobi is written, and what YouTube says to a
//! player nobody has announced (Error 153) shows only there. A video that doesn't play is left as the site shows
//! it (page.js), and the page is asked for all it was told.

use std::io::Write;
use std::sync::{mpsc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::AppHandle;

use super::{call, close, open, window, Report, Video};

/// So long one has for beginning to play, a cold start of the web view included…
const PATIENCE: Duration = Duration::from_secs(60);
/// …and so far it has to come: one that says it plays and stands still doesn't.
const FAR: f64 = 3.0;
/// It stays on the screen for so long after that: somebody takes a picture (`scripts/cinema-test.mjs`).
const SHOWN: Duration = Duration::from_secs(5);

static SAID: Mutex<Vec<Report>> = Mutex::new(Vec::new());

fn said() -> MutexGuard<'static, Vec<Report>> {
    SAID.lock().unwrap_or_else(PoisonError::into_inner)
}

pub(super) fn heard(report: &Report) {
    said().push(report.clone());
}

pub fn begin(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        let named = std::env::var("NOBI_CINEMA_TRY").unwrap_or_default();
        // Of each a few to choose from: the first that is on the air counts.
        let tries: Vec<Vec<Video>> = serde_json::from_str(&named).unwrap_or_default();
        // The app has its start behind it, as when somebody pastes a link.
        std::thread::sleep(Duration::from_secs(8));
        for videos in tries {
            let mut line = Value::Null;
            for video in videos {
                close(&app);
                line = watch(&app, video);
                if line["off"] != true {
                    break;
                }
            }
            let file = std::env::var_os("NOBI_CINEMA_SAID").unwrap_or_default();
            let written = std::fs::OpenOptions::new().create(true).append(true).open(file);
            println!("cinema-test: {line} {:?}", written.and_then(|mut file| writeln!(file, "{line}")));
            std::thread::sleep(SHOWN);
            close(&app);
            std::thread::sleep(Duration::from_secs(1));
        }
        app.exit(0);
    });
}

/// What the page knows besides its title: all that the site said when it refused, and what the web view takes.
fn more(app: &AppHandle) -> Value {
    let (told, heard) = mpsc::channel();
    let ask = "({ more: window.nobi?.more ?? null, takes: window.nobi?.takes?.() ?? null })";
    let asked = window(app).is_some_and(|win| win.eval_with_callback(ask, move |said| drop(told.send(said))).is_ok());
    let said = asked.then(|| heard.recv_timeout(Duration::from_secs(5)).ok()).flatten();
    said.and_then(|said| serde_json::from_str(&said).ok()).unwrap_or(Value::Null)
}

fn watch(app: &AppHandle, video: Video) -> Value {
    said().clear();
    let (address, began, far) = (video.address(0), Instant::now(), f64::from(video.at) + FAR);
    let channel = video.channel;
    let opened = video.is_sound() && open(app, video);
    let mut last = Report::default();
    let mut states: Vec<i8> = Vec::new();
    let (mut plays, mut off, mut pressed) = (false, false, false);
    while opened && began.elapsed() < PATIENCE && last.error.is_empty() && !plays && !off {
        std::thread::sleep(Duration::from_millis(500));
        for report in said().drain(..) {
            if states.last() != Some(&report.state) {
                states.push(report.state);
            }
            last = report;
        }
        // A live one has no place in it: that it says it plays has to do.
        plays = last.state == 1 && (last.at >= far || last.long == 0.0);
        off = channel && last.state == 0;
        // There, and it hasn't begun by itself: does it when it is told to, as by the card's button?
        if last.state == 5 && !pressed {
            pressed = call("play()");
        }
    }
    let seconds = (began.elapsed().as_secs_f64() * 10.0).round() / 10.0;
    json!({
        "address": address, "opened": opened, "plays": plays, "pressed": pressed, "off": off, "states": states,
        "seconds": seconds, "last": last, "page": more(app),
    })
}
