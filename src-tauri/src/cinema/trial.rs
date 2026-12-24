//! For the CI job alone (`.github/workflows/cinema-test.yml`, feature `cinema-test`): opens the videos named in
//! `NOBI_CINEMA_TRY`, one after the other, writes a line into `NOBI_CINEMA_SAID` with what the page's title said
//! of each, and quits. None of the sites can be reached from where Nobi is written, and what YouTube says to a
//! player nobody has announced (Error 153) shows only there. A video that doesn't play is left as the site shows
//! it (page.js), and the page is asked for all it was told.
//!
//! Then come videos of our own (trial/own.html). And where one of Vimeo's didn't play it is tried once more, with
//! somebody who listens to its <video> (trial/spy.js): as the web view calls itself, by other names
//! (`NOBI_CINEMA_AGENTS`), for a site goes by that in what it hands over, and in a page as anybody would make one
//! (`NOBI_CINEMA_PLAIN`). Is it the site, our page, the window, or the computer?

use std::io::Write;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager, Url, WebviewWindow, WebviewWindowBuilder, Wry};

use super::{build, call, close, open, settle, system, window, Report, Site, Video};

/// So long one has for beginning to play, a cold start of the web view included…
const PATIENCE: Duration = Duration::from_secs(60);
/// …and so far it has to come: one that says it plays and stands still doesn't.
const FAR: f64 = 3.0;
/// It stays on the screen for so long after that: somebody takes a picture (`scripts/cinema-test.mjs`).
const SHOWN: Duration = Duration::from_secs(5);

/// Whether trial/spy.js stands in every frame of the windows that are made. Not from the start: it gets in between a site
/// and its <video>, and what is tried is the window as people have it.
static SPIES: AtomicBool = AtomicBool::new(false);
/// What the windows that are made call themselves; "": as ever.
static AGENT: Mutex<String> = Mutex::new(String::new());

fn agent() -> MutexGuard<'static, String> {
    AGENT.lock().unwrap_or_else(PoisonError::into_inner)
}

pub(super) fn dress<M: Manager<Wry>>(builder: WebviewWindowBuilder<'_, Wry, M>) -> WebviewWindowBuilder<'_, Wry, M> {
    let agent = agent();
    let builder = if agent.is_empty() { builder } else { builder.user_agent(&agent) };
    if SPIES.load(Ordering::Relaxed) {
        builder.initialization_script_for_all_frames(include_str!("trial/spy.js"))
    } else {
        builder
    }
}

/// One of the things to try. Of several videos the first that is on the air, or that anybody may see, counts.
#[derive(Deserialize, Clone)]
struct Try {
    videos: Vec<Video>,
    /// Its sound is off from the start.
    #[serde(default)]
    muted: bool,
    /// It is protected against copying: where the web view has no key to it, no other name and no other page helps.
    #[serde(default)]
    guarded: bool,
}

static MUTED: AtomicBool = AtomicBool::new(false);

/// What the page is told besides (page.js, `what.trial`).
pub(super) fn wishes() -> Value {
    json!({ "muted": MUTED.load(Ordering::Relaxed) })
}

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
        let tries: Vec<Try> = serde_json::from_str(&named).unwrap_or_default();
        // The app has its start behind it, as when somebody pastes a link.
        std::thread::sleep(Duration::from_secs(8));
        let mut lost = Vec::new();
        for one in tries.clone() {
            MUTED.store(one.muted, Ordering::Relaxed);
            let mut line = Value::Null;
            for video in one.videos {
                leave(&app);
                line = watch(&app, video.clone());
                let error = line["last"]["error"].as_str().unwrap_or_default();
                if line["off"] != true && !["NotFoundError", "PrivacyError"].contains(&error) {
                    if video.site == Site::Vimeo && line["plays"] != true {
                        lost.push((video, one.guarded));
                    }
                    break;
                }
            }
            write(&line);
            std::thread::sleep(SHOWN);
        }
        let own = include_str!("trial/own.html")
            .replace("{SOUND}", &STANDARD.encode(include_bytes!("trial/sound.mp4")))
            .replace("{STILL}", &STANDARD.encode(include_bytes!("trial/still.mp4")))
            .replace("{AV1}", &STANDARD.encode(include_bytes!("trial/av1.mp4")))
            .replace("{HEVC}", &STANDARD.encode(include_bytes!("trial/hevc.mp4")));
        write(&json!({ "own": page(&app, move |win| system::put(win, own)) }));
        SPIES.store(true, Ordering::Relaxed);
        let agents: Vec<String> =
            serde_json::from_str(&std::env::var("NOBI_CINEMA_AGENTS").unwrap_or_default()).unwrap_or_default();
        for (video, guarded) in &lost {
            let others = agents.iter().filter(|_| !guarded).cloned();
            for name in std::iter::once(String::new()).chain(others) {
                agent().clone_from(&name);
                leave(&app);
                let came = watch(&app, video.clone());
                let plays = came["plays"] == true;
                write(&json!({ "again": came, "agent": name, "guarded": guarded }));
                if plays && !name.is_empty() {
                    // By that name everything else has to go on as well.
                    for one in tries.iter().flat_map(|one| one.videos.first()).filter(|other| other.site != video.site)
                    {
                        leave(&app);
                        write(&json!({ "besides": watch(&app, one.clone()), "agent": name }));
                    }
                }
                if plays {
                    break;
                }
            }
            agent().clear();
        }
        let plain = std::env::var("NOBI_CINEMA_PLAIN").ok().and_then(|at| Url::parse(&at).ok());
        if let Some(plain) = plain.filter(|_| lost.iter().any(|(_, guarded)| !guarded)) {
            write(&json!({ "plain": page(&app, move |win| drop(win.navigate(plain))) }));
        }
        std::thread::sleep(SHOWN);
        app.exit(0);
    });
}

fn write(line: &Value) {
    let file = std::env::var_os("NOBI_CINEMA_SAID").unwrap_or_default();
    let written = std::fs::OpenOptions::new().create(true).append(true).open(file);
    println!("cinema-test: {line} {:?}", written.and_then(|mut file| writeln!(file, "{line}")));
}

/// The next one begins with a new window.
fn leave(app: &AppHandle) {
    if window(app).is_some() {
        close(app);
        std::thread::sleep(Duration::from_secs(1));
    }
}

/// Another page in the same window, and what it has to say in the end.
fn page(app: &AppHandle, put: impl FnOnce(&WebviewWindow) + Send + 'static) -> Value {
    leave(app);
    let win = match build(app) {
        Ok(win) => win,
        Err(err) => return json!({ "no window": err.to_string() }),
    };
    let (handle, shown) = (app.clone(), win.clone());
    let _ = win.run_on_main_thread(move || {
        settle(&handle, &shown, Site::Vimeo.least(), true);
        system::tend(&handle, &shown);
        put(&shown);
        let _ = shown.show();
    });
    let began = Instant::now();
    loop {
        std::thread::sleep(Duration::from_secs(1));
        let said = more(app);
        if !said["more"].is_null() || began.elapsed() > PATIENCE {
            return said;
        }
    }
}

/// What the page knows besides its title: all that the site said when it refused, and what the web view takes.
fn more(app: &AppHandle) -> Value {
    let (told, heard) = mpsc::channel();
    let ask = "({ more: window.nobi?.more ?? null, takes: window.nobi?.takes?.() ?? null, spied: window.nobiSpied })";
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
        off = channel && states.last() == Some(&0);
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
