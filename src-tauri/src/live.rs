//! Talking with the mascot: a call to OpenAI's voice model, one at a time.
//!
//! The sound goes straight from the bubble's web view to OpenAI and back (WebRTC, `src/talk/live.ts`) and
//! never comes through here. But a page neither holds a key nor starts a program: it makes the offer, and
//! has it answered by Rust, once the user has pressed the button and not before:
//! - by a Codex that is signed in with ChatGPT (`live/codex.rs`, `live/own.rs`); it counts towards the plan. Who
//!   isn't signed in yet can do that from here (`live/signin.rs`);
//! - or with the OpenAI key the user has stored (`live/key.rs`), which no page ever sees.
//!
//! While a talk is on the bubble may have the microphone, or while it records what the user dictates
//! (`dictate.rs`), and only then (`may`); the settings window for a few seconds after "Try" was pressed on its
//! page Voice, to show how loud it hears (`live_try`), and nobody else ever.
//! The bubble's page says every few
//! seconds that it is there and how the talk stands; the island and the mascot hear that from here. It ends
//! when the user hangs up. It also ends by itself: when nobody has said anything for a while (the page knows
//! that), when the other side is gone, when the page is, when the screen is locked or the computer slept, and
//! after an hour. What was said is written nowhere: the log gets the way, how long it took and why it ended.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant, SystemTime};

use serde::Serialize;
use serde_json::Value;
use tauri::webview::{PermissionKind, PermissionResponse};
use tauri::{AppHandle, Emitter};

use crate::{buddy, island, log, presence, talk};

mod codex;
pub mod fetch;
mod key;
pub mod notes;
pub mod own;
pub mod signin;
#[cfg(feature = "call-test")]
pub mod trial;

/// No talk is longer.
const LONGEST: Duration = Duration::from_secs(60 * 60);
/// A page that has said nothing for so long has gone, and maybe left the microphone open.
const PATIENCE: Duration = Duration::from_secs(15);
/// The clock on the wall goes on while the computer sleeps, and so far ahead of a second is no hiccup.
pub(crate) const SLEPT: Duration = Duration::from_secs(10);
/// More than any offer, and more than OpenAI takes of a prompt.
const MOST_OFFER: usize = 64 * 1024;
const MOST_PROMPT: usize = 40_000;

/// Why there is no talk, or no more.
#[derive(Clone, Debug, PartialEq)]
pub struct Why {
    /// For the page, which has the sentence for it (`src/core/live.ts`), and for the user to pass on.
    pub code: String,
    /// What the other side said. For the log alone, and never about the talk itself.
    pub said: String,
}

impl Why {
    /// For the log: the word, and what the other side said, without anything that could be a secret.
    fn in_a_line(&self) -> String {
        let said: String = crate::redact::redact(&self.said).chars().filter(|c| !c.is_control()).take(300).collect();
        if said.is_empty() {
            self.code.clone()
        } else {
            format!("{} ({said})", self.code)
        }
    }

    pub(crate) fn new(code: impl Into<String>, said: impl ToString) -> Self {
        Self { code: code.into(), said: said.to_string() }
    }

    /// OpenAI took the call for this and that reason not: "refused:429:insufficient_quota".
    pub(crate) fn refused(status: u16, sent: &Value, said: &str) -> Self {
        let error = &sent["error"];
        let word = [&error["code"], &error["type"]].into_iter().find_map(Value::as_str).unwrap_or_default();
        let plain = |c: char| c.is_ascii_alphanumeric() || c == '_' || c == '-';
        let word = if word.len() <= 60 && word.chars().all(plain) { word } else { "" };
        let code = if word.is_empty() { format!("refused:{status}") } else { format!("refused:{status}:{word}") };
        Self::new(code, said)
    }
}

/// Which way a talk goes.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Way {
    Codex,
    Key,
}

/// The talk that is on.
struct Call {
    id: u64,
    server: Option<Arc<codex::Server>>,
    /// The way and the program, for the log.
    about: String,
    began: Instant,
    /// When its page was last heard of.
    seen: Instant,
    /// Something the user asked for is being seen to.
    works: bool,
}

static CALL: Mutex<Option<Call>> = Mutex::new(None);
static COUNT: AtomicU64 = AtomicU64::new(0);

fn call() -> MutexGuard<'static, Option<Call>> {
    CALL.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Something about the talk `id`, unless that is over.
fn with<T>(id: u64, what: impl FnOnce(&mut Call) -> T) -> Option<T> {
    call().as_mut().filter(|call| call.id == id).map(what)
}

pub fn is_on() -> bool {
    call().is_some()
}

/// When the last talk ended.
static ENDED: Mutex<Option<Instant>> = Mutex::new(None);

/// Whether Nobi has the microphone, or had it until just now: PulseAudio lets go of it five seconds later.
pub fn has_microphone() -> bool {
    let ended = *ENDED.lock().unwrap_or_else(PoisonError::into_inner);
    is_on() || tries() || crate::dictate::is_on() || ended.is_some_and(|at| at.elapsed() < Duration::from_secs(6))
}

/// Something else of Nobi's that had the microphone has closed it (`dictate`): nobody takes the moment after for a call.
pub fn let_go_of_the_microphone() {
    *ENDED.lock().unwrap_or_else(PoisonError::into_inner) = Some(Instant::now());
}

// ── Trying the microphone ────────────────────────────────────────────────────

/// So long after "Try" was pressed the settings window may open the microphone. Its page closes it before that.
const TRY: Duration = Duration::from_secs(8);
/// Until when that is.
static TRY_UNTIL: Mutex<Option<Instant>> = Mutex::new(None);

/// Whether the microphone is being tried on the page Voice.
pub fn tries() -> bool {
    TRY_UNTIL.lock().unwrap_or_else(PoisonError::into_inner).is_some_and(|until| Instant::now() < until)
}

fn try_for(time: Option<Duration>) {
    let mut until = TRY_UNTIL.lock().unwrap_or_else(PoisonError::into_inner);
    if until.take().is_some() && time.is_none() {
        // It was open until now: nobody takes that for a call.
        *ENDED.lock().unwrap_or_else(PoisonError::into_inner) = Some(Instant::now());
    }
    *until = time.map(|time| Instant::now() + time);
}

/// "Try" on the page Voice: for a few seconds its window may hear the microphone, to show how loud it is and
/// which ones there are. Nothing of it is kept or sent anywhere. `on` false: it is closed again.
#[tauri::command(async)]
pub fn live_try(on: bool) {
    try_for(on.then_some(TRY));
}

/// Whether the page Voice is looked at: only then it is told how loud a talk is.
static WATCHED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// The page Voice is on show, or no more. It is told how a talk stands in either case, which is seldom.
#[tauri::command(async)]
pub fn live_watch(on: bool) {
    watched(on);
}

/// `on` false: nobody sees the settings window any more, and what was tried there is over.
pub fn watched(on: bool) {
    WATCHED.store(on, Ordering::Relaxed);
    if !on {
        try_for(None);
    }
}

/// For trying it out, a build of one's own takes an address from here.
pub(crate) fn tried(name: &str) -> Option<String> {
    if cfg!(debug_assertions) {
        std::env::var(name).ok()
    } else {
        None
    }
}

/// How a talk stands, as the bubble and the island hear it (`LiveNews` in src/core/live.ts).
#[derive(Clone, Debug, Serialize)]
struct News<'a> {
    id: u64,
    /// "opens", "on", "muted" or "over".
    state: &'a str,
    works: bool,
    /// Why it is over (`Why::code`), else "".
    why: &'a str,
}

fn tell(app: &AppHandle, news: News) {
    let _ = app.emit_to(island::WINDOW_LABEL, "live", &news);
    let _ = app.emit_to(talk::LABEL, "live", &news);
    // The page Voice shows that a talk is on, and has a button to end it.
    let _ = app.emit_to(SETTINGS, "live", &news);
}

/// The settings window, by its label.
const SETTINGS: &str = "settings";

/// Tells the mascot on the desktop how loud the two are, or that the talk is over.
fn mascot(app: &AppHandle, loud: Option<[f32; 2]>) {
    let _ = app.emit_to(buddy::LABEL, "buddy-loud", loud);
}

// ── The microphone ───────────────────────────────────────────────────────────

/// What a page may have of what it asks its web view for: the bubble the microphone, during a talk.
/// On macOS the web view would say yes to everybody, on Windows it would ask in a window of its own.
pub fn may(window: &str, what: PermissionKind) -> PermissionResponse {
    let answer = match what {
        PermissionKind::Microphone if window == talk::LABEL && (is_on() || crate::dictate::is_on()) => {
            PermissionResponse::Allow
        }
        PermissionKind::Microphone if window == SETTINGS && tries() => PermissionResponse::Allow,
        PermissionKind::Microphone | PermissionKind::Camera => PermissionResponse::Deny,
        _ => PermissionResponse::Default,
    };
    #[cfg(feature = "call-test")]
    trial::asked(window, what, &answer);
    answer
}

/// WebView2 keeps an answer for good unless it is told not to: a no from outside a talk would stand for ever,
/// and a yes would outlast the talk.
#[cfg(windows)]
pub fn keep_no_answer(win: &tauri::WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2PermissionRequestedEventArgs3;
    use webview2_com::PermissionRequestedEventHandler;
    use windows::core::Interface;
    let listens = win.with_webview(|view| {
        let handler = PermissionRequestedEventHandler::create(Box::new(|_, args| {
            if let Some(args) = args.and_then(|args| args.cast::<ICoreWebView2PermissionRequestedEventArgs3>().ok()) {
                // SAFETY: called by WebView2 on the window's own thread, with its live arguments.
                unsafe { args.SetSavesInProfile(false)? };
            }
            Ok(())
        }));
        // SAFETY: the controller is alive while Tauri lends it, on the window's own thread.
        unsafe {
            let mut token = 0;
            if let Ok(page) = view.controller().CoreWebView2() {
                let _ = page.add_PermissionRequested(&handler, &mut token);
            }
        }
    });
    if let Err(err) = listens {
        log::line(format!("live: the web view may keep its answers: {err}"));
    }
}

// ── When it ends by itself ───────────────────────────────────────────────────

/// Why a talk ends now, if it does.
fn done(lasted: Duration, unseen: Duration, passed: Duration, locked: bool) -> Option<&'static str> {
    if passed >= SLEPT {
        Some("slept")
    } else if locked {
        Some("locked")
    } else if lasted >= LONGEST {
        Some("hour")
    } else if unseen >= PATIENCE {
        Some("gone")
    } else {
        None
    }
}

/// Looks after the talk `id` once a second, for as long as it is on.
fn watch(app: &AppHandle, id: u64) {
    let app = app.clone();
    std::thread::spawn(move || {
        let mut then = SystemTime::now();
        loop {
            std::thread::sleep(Duration::from_secs(1));
            let passed = then.elapsed().unwrap_or_default();
            then = SystemTime::now();
            let Some((lasted, unseen)) = with(id, |call| (call.began.elapsed(), call.seen.elapsed())) else { return };
            if let Some(why) = done(lasted, unseen, passed, locked()) {
                over(&app, id, &Why::new(why, ""));
                if why == "gone" {
                    talk::renew(&app);
                }
                return;
            }
        }
    });
}

/// Whether the screen is locked: whoever is in front of it now isn't the one who talks.
#[cfg(windows)]
pub(crate) fn locked() -> bool {
    use windows::core::PWSTR;
    use windows::Win32::System::RemoteDesktop::{
        WTSFreeMemory, WTSQuerySessionInformationW, WTSSessionInfoEx, WTSINFOEXW, WTS_CURRENT_SESSION,
        WTS_SESSIONSTATE_LOCK,
    };
    let (mut about, mut bytes) = (PWSTR::null(), 0);
    // SAFETY: the system hands out a block of its own, as long as it says, and takes it back.
    unsafe {
        if WTSQuerySessionInformationW(None, WTS_CURRENT_SESSION, WTSSessionInfoEx, &mut about, &mut bytes).is_err() {
            return false;
        }
        let whole = bytes as usize >= std::mem::size_of::<WTSINFOEXW>();
        let is = whole && {
            let session = about.0.cast::<WTSINFOEXW>().read_unaligned();
            session.Level == 1 && session.Data.WTSInfoExLevel1.SessionFlags == WTS_SESSIONSTATE_LOCK as i32
        };
        WTSFreeMemory(about.0.cast());
        is
    }
}

#[cfg(target_os = "macos")]
pub(crate) fn locked() -> bool {
    use objc2::msg_send;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyObject, Bool};
    use objc2_foundation::ns_string;
    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        /// A dictionary that is the caller's to let go of, or nothing.
        fn CGSessionCopyCurrentDictionary() -> *mut AnyObject;
    }
    // SAFETY: a CFDictionary is an NSDictionary, and what stands under this key, if anything does, a number.
    unsafe {
        let Some(session) = Retained::from_raw(CGSessionCopyCurrentDictionary()) else { return false };
        let is: *mut AnyObject = msg_send![&*session, objectForKey: ns_string!("CGSSessionScreenIsLocked")];
        !is.is_null() && {
            let is: Bool = msg_send![is, boolValue];
            is.as_bool()
        }
    }
}

#[cfg(target_os = "linux")]
pub(crate) fn locked() -> bool {
    false
}

// ── From the press of the button to the end ──────────────────────────────────

/// Ends the talk `id`, if it is still on, and tells everybody.
fn over(app: &AppHandle, id: u64, why: &Why) {
    let ended = {
        let mut call = call();
        if call.as_ref().is_some_and(|call| call.id == id) {
            call.take()
        } else {
            None
        }
    };
    let Some(ended) = ended else { return };
    *ENDED.lock().unwrap_or_else(PoisonError::into_inner) = Some(Instant::now());
    log::line(format!("live: {}, {} s: {}", ended.about, ended.began.elapsed().as_secs(), why.in_a_line()));
    tell(app, News { id, state: "over", works: false, why: &why.code });
    mascot(app, None);
    if let Some(server) = ended.server {
        std::thread::spawn(move || server.end());
    }
}

/// Ends whatever talk there is: the bubble closes, or another talk begins.
pub fn end(app: &AppHandle, why: &str) {
    let id = call().as_ref().map(|call| call.id);
    if let Some(id) = id {
        over(app, id, &Why::new(why, ""));
    }
}

/// Nobi ends, and a talk with it. What its Codex has written down can go once that has ended, on Windows not before.
pub fn finish() {
    let server = call().take().and_then(|call| call.server);
    if let Some(server) = server {
        server.end();
    }
    notes::finish();
}

/// The first Codex that is signed in with ChatGPT, running, and the plan. Else why there is none.
fn signed_in() -> Result<(codex::Server, String), Why> {
    let nowhere = crate::mind::nowhere().map_err(|err| Why::new("codex-gone", err))?;
    let mut why = None;
    for one in own::each(false) {
        let found = codex::Server::start(&one, &nowhere).and_then(|server| Ok((server.account()?, server)));
        let not = match found {
            Ok((codex::Account::ChatGpt(plan), server)) => return Ok((server, plan)),
            Ok((_, server)) => {
                std::thread::spawn(move || server.end());
                Why::new("signed-out", "")
            }
            Err(err) => err,
        };
        // What is the matter with the user's own is what they can do something about.
        why.get_or_insert(not);
    }
    let why = why.unwrap_or_else(|| Why::new("nobody", ""));
    // One that can't start is as good as none: then there is another to be had.
    Err(if own::all(false).is_empty() { Why::new("nobody", why.said) } else { why })
}

/// Finds who takes the call, before the page opens the microphone for it.
fn who(id: u64) -> Result<Way, Why> {
    if cfg!(feature = "call-test") {
        with(id, |call| call.about = "trial".into());
        return Ok(Way::Key);
    }
    let why = match signed_in() {
        Ok((server, plan)) => {
            let server = Arc::new(server);
            let mine = server.clone();
            let kept = with(id, |call| {
                call.about = format!("codex {}, {plan}", server.version);
                call.server = Some(server);
            });
            if kept.is_none() {
                // Hung up while it was starting.
                mine.end();
            }
            return Ok(Way::Codex);
        }
        Err(why) => why,
    };
    if key::stored().is_some() {
        with(id, |call| call.about = "key".into());
        return Ok(Way::Key);
    }
    Err(why)
}

/// What the page needs to know of a talk that has begun.
#[derive(Clone, Copy, Debug, Serialize)]
pub struct Opened {
    id: u64,
    way: Way,
}

/// Runs something that waits, beside everything else.
async fn beside<T: Send + 'static>(what: impl FnOnce() -> Result<T, Why> + Send + 'static) -> Result<T, Why> {
    tauri::async_runtime::spawn_blocking(what).await.unwrap_or_else(|err| Err(Why::new("broken", err)))
}

/// The user has pressed the button: from now on the bubble may have the microphone. Says who takes the call.
#[tauri::command]
pub async fn live_open(app: AppHandle) -> Result<Opened, String> {
    end(&app, "again");
    // One microphone, one use of it: what was being dictated is let go of.
    crate::dictate::give_way(&app);
    let id = COUNT.fetch_add(1, Ordering::Relaxed) + 1;
    let now = Instant::now();
    *call() = Some(Call { id, server: None, about: "nobody yet".into(), began: now, seen: now, works: false });
    mascot(&app, Some([0.0; 2]));
    match beside(move || who(id)).await {
        Ok(way) => {
            with(id, |call| call.seen = Instant::now());
            watch(&app, id);
            Ok(Opened { id, way })
        }
        Err(why) => {
            over(&app, id, &why);
            Err(why.code)
        }
    }
}

/// Has the page's offer answered. `voice`: which of OpenAI's it would like; through Codex it is the one the user
/// has chosen in ChatGPT.
#[tauri::command]
#[cfg_attr(feature = "call-test", allow(unreachable_patterns))]
pub async fn live_call(
    app: AppHandle,
    id: u64,
    offer: String,
    prompt: String,
    voice: String,
) -> Result<String, String> {
    let answer = match with(id, |call| call.server.clone()) {
        None => return Err("over".into()),
        Some(_) if offer.len() > MOST_OFFER || prompt.len() > MOST_PROMPT => Err(Why::new("broken", "too long")),
        Some(Some(server)) => {
            let app = app.clone();
            beside(move || {
                let nowhere = crate::mind::nowhere().map_err(|err| Why::new("codex-gone", err))?;
                server.call(&nowhere, &offer, &prompt, move |why| over(&app, id, &why))
            })
            .await
        }
        #[cfg(feature = "call-test")]
        Some(None) => {
            let app = app.clone();
            beside(move || trial::answer(&app, &offer)).await
        }
        Some(None) => match beside(|| key::stored().ok_or_else(|| Why::new("nobody", "no key"))).await {
            Ok(key) => {
                let plain = voice.len() <= 40 && voice.chars().all(|c| c.is_ascii_alphanumeric());
                let wants = key::Wants { offer: &offer, prompt: &prompt, voice: if plain { &voice } else { "" } };
                key::call(&key, wants).await.map(|(answer, model)| {
                    with(id, |call| call.about = format!("key, {model}"));
                    answer
                })
            }
            Err(why) => Err(why),
        },
    };
    match answer {
        // Hung up meanwhile: nobody connects to it, and OpenAI ends it.
        Ok(_) if with(id, |_| ()).is_none() => Err("over".into()),
        Ok(answer) => Ok(answer),
        Err(why) => {
            over(&app, id, &why);
            Err(why.code)
        }
    }
}

/// Its shortcut: a talk begins, or the one that is on ends.
pub fn press(app: &AppHandle) {
    if is_on() {
        end(app, "user");
    } else {
        talk::say(app, "talk", "");
    }
}

/// From Settings: the bubble opens, and the talk begins.
#[tauri::command(async)]
pub fn live_begin(app: AppHandle) {
    talk::say(&app, "talk", "");
}

/// The page is there, and this is how the talk stands: "opens", "on" or "muted", and whether something is being
/// seen to (`works`).
#[tauri::command(async)]
pub fn live_stands(app: AppHandle, id: u64, state: String, works: bool) {
    let state = match state.as_str() {
        "opens" | "on" | "muted" => state,
        _ => return,
    };
    let worked = with(id, |call| {
        call.seen = Instant::now();
        std::mem::replace(&mut call.works, works)
    });
    let Some(worked) = worked else { return };
    tell(&app, News { id, state: &state, works, why: "" });
    if worked != works {
        talk::mascot(&app, if works { "thinks" } else { "open" });
    }
}

/// How loud the user is and how loud the voice, 0 to 1: up to 16 times a second, as long as somebody is heard.
/// The mascot that is looked at moves its ears and its mouth with it: the one on the desktop, else the island's.
#[tauri::command(async)]
pub fn live_loud(app: AppHandle, id: u64, user: f32, voice: f32) {
    if with(id, |_| ()).is_none() {
        return;
    }
    let loud = [user, voice].map(|loud| if loud.is_finite() { loud.clamp(0.0, 1.0) } else { 0.0 });
    #[cfg(feature = "call-test")]
    trial::loud(loud);
    if presence::is_out() {
        mascot(&app, Some(loud));
    } else {
        let _ = app.emit_to(island::WINDOW_LABEL, "live-loud", loud);
    }
    if WATCHED.load(Ordering::Relaxed) {
        let _ = app.emit_to(SETTINGS, "live-loud", loud);
    }
}

/// Hangs up: the user did, or the page had a reason to. Its word for it goes into the log.
#[tauri::command(async)]
pub fn live_end(app: AppHandle, id: u64, why: String) {
    let plain = why.len() <= 60 && why.chars().all(|c| c.is_ascii_alphanumeric() || "-_:".contains(c));
    over(&app, id, &Why::new(if plain { why.as_str() } else { "broken" }, ""));
}

/// The tests that change who may have the microphone, here and in `dictate`, one at a time: they share what
/// `may` looks at.
#[cfg(test)]
pub(crate) static MICROPHONE: Mutex<()> = Mutex::new(());

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_talk_ends_by_itself_when_nobody_can_be_there() {
        let s = Duration::from_secs;
        let second = Duration::from_millis(1_050);
        assert_eq!(done(s(5), s(2), second, false), None);
        assert_eq!(done(s(3_599), s(14), s(3), false), None);
        assert_eq!(done(s(3_600), s(1), second, false), Some("hour"));
        assert_eq!(done(s(5), s(15), second, false), Some("gone"));
        assert_eq!(done(s(5), s(1), second, true), Some("locked"));
        // The page had no chance to say anything while the computer slept.
        assert_eq!(done(s(5), s(600), s(600), true), Some("slept"));
    }

    #[test]
    fn the_microphone_is_the_bubbles_and_only_during_a_talk() {
        let _one = MICROPHONE.lock().unwrap_or_else(PoisonError::into_inner);
        try_for(None);
        let mic = |window: &str| matches!(may(window, PermissionKind::Microphone), PermissionResponse::Allow);
        assert!(!mic("talk") && !mic("island"), "nobody has pressed anything");
        let now = Instant::now();
        *call() = Some(Call { id: 1, server: None, about: String::new(), began: now, seen: now, works: false });
        assert!(mic("talk"));
        assert!(!mic("island") && !mic("settings") && !mic("buddy"));
        assert!(matches!(may("talk", PermissionKind::Camera), PermissionResponse::Deny));
        assert!(matches!(may("talk", PermissionKind::ClipboardRead), PermissionResponse::Default));
        *call() = None;
        assert!(!mic("talk"), "it was a yes to that talk");
    }

    #[test]
    fn the_settings_window_hears_the_microphone_only_for_a_moment_after_try() {
        let _one = MICROPHONE.lock().unwrap_or_else(PoisonError::into_inner);
        let mic = |window: &str| matches!(may(window, PermissionKind::Microphone), PermissionResponse::Allow);
        try_for(None);
        assert!(!mic("settings"), "nobody has pressed anything");
        live_try(true);
        assert!(mic("settings") && tries() && has_microphone(), "Nobi doesn't take itself for a call");
        assert!(!mic("island") && !mic("buddy") && !mic("talk"), "a try is the page's, and no talk");
        assert!(matches!(may("settings", PermissionKind::Camera), PermissionResponse::Deny));
        live_try(false);
        assert!(!mic("settings") && !tries(), "closed again");
        assert!(has_microphone(), "the system lets go of it a moment later");
        // It ends by itself: a page that never says so has it no longer than that.
        try_for(Some(Duration::ZERO));
        assert!(!mic("settings"));
        assert!(TRY <= Duration::from_secs(10), "a few seconds");
        // Whoever leaves the settings has closed it, too.
        live_try(true);
        watched(false);
        assert!(!mic("settings"));
    }

    #[test]
    fn openais_word_for_a_refusal_goes_along_if_it_is_one() {
        let code = |sent: Value| Why::refused(429, &sent, "").code;
        assert_eq!(code(json!({"error": {"code": "insufficient_quota"}})), "refused:429:insufficient_quota");
        assert_eq!(code(json!({"error": {"code": null, "type": "tokens"}})), "refused:429:tokens");
        for no_word in [json!({}), json!({"error": {"code": "a sentence"}}), json!({"error": {"type": "x".repeat(61)}})]
        {
            assert_eq!(code(no_word), "refused:429");
        }
    }
}
