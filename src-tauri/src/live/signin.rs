//! "Continue with ChatGPT", for whoever has no terminal: Nobi has the Codex on this computer do it (`codex.rs`), in
//! the browser. From then on the talk goes through it, and it answers questions, too, if nobody does yet.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use super::codex::{Account, Server};
use super::{beside, own, Why};
use crate::{log, mind, sys, talk};

/// How far it is, as the bubble and Settings show it (`LiveSigning` in src/core/live.ts).
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
pub struct Signing {
    /// "starts", "browser" (the user is there), or "": nothing goes on.
    state: &'static str,
}

/// The one that goes on: one at a time.
static NOW: Mutex<Option<Arc<AtomicBool>>> = Mutex::new(None);

/// Calls off what goes on, and lets `next` take its place.
fn take_over(next: Option<Arc<AtomicBool>>) {
    let before = std::mem::replace(&mut *NOW.lock().unwrap_or_else(PoisonError::into_inner), next);
    if let Some(before) = before {
        before.store(true, Ordering::Relaxed);
    }
}

fn tell(app: &AppHandle, state: &'static str) {
    for window in [talk::LABEL, "settings"] {
        let _ = app.emit_to(window, "live-signing", Signing { state });
    }
}

/// On a thread that may wait. `anew`: OpenAI takes the sign-in that is there no longer.
fn sign_in(app: &AppHandle, anew: bool, stopped: &AtomicBool) -> Result<String, Why> {
    let nowhere = mind::nowhere().map_err(|err| Why::new("codex-gone", err))?;
    let mut why = Why::new("nobody", "");
    for codex in own::all(true) {
        let server = match Server::start(&codex, &nowhere) {
            Ok(server) => server,
            Err(err) => {
                why = err;
                continue;
            }
        };
        let done = match server.account() {
            Ok(Account::ChatGpt(plan)) if !anew => Some(Ok(plan)),
            // It stays signed in with its key; the next one is Nobi's own.
            Ok(Account::Other) => None,
            Ok(_) => Some(server.sign_in(
                |page| {
                    tell(app, "browser");
                    sys::open_url(page)
                },
                stopped,
            )),
            Err(err) => Some(Err(err)),
        };
        server.end();
        if let Some(done) = done {
            return done;
        }
    }
    Err(why)
}

/// The user has pressed "Continue with ChatGPT". Is over once they are signed in; else rejects with a word for why.
#[tauri::command]
pub async fn live_sign_in(app: AppHandle, anew: bool) -> Result<(), String> {
    let stopped = Arc::new(AtomicBool::new(false));
    take_over(Some(stopped.clone()));
    tell(&app, "starts");
    let (handle, flag) = (app.clone(), stopped.clone());
    let done = beside(move || sign_in(&handle, anew, &flag)).await;
    // Another one may go on by now.
    if !stopped.load(Ordering::Relaxed) {
        take_over(None);
        tell(&app, "");
    }
    match done {
        Ok(plan) => {
            log::line(format!("live: signed in with ChatGPT, {plan}"));
            mind::codex_is_in(&app);
            Ok(())
        }
        Err(why) => {
            log::line(format!("live: signing in: {}", why.in_a_line()));
            Err(why.code)
        }
    }
}

/// The user won't have it after all.
#[tauri::command(async)]
pub fn live_sign_in_stop(app: AppHandle) {
    take_over(None);
    tell(&app, "");
}
