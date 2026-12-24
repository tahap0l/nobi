//! "Continue with ChatGPT", for whoever has no terminal: Nobi has the Codex on this computer do it (`codex.rs`), in
//! the browser. Where there is none it is fetched first (`fetch.rs`); the button has said how much that is. From then
//! on the talk goes through it, and it answers questions, too, if nobody does yet.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use super::codex::{Account, Server};
use super::{beside, fetch, own, Why};
use crate::{log, mind, presence, sys, talk};

/// How far it is, as the bubble and Settings show it (`LiveSigning` in src/core/live.ts).
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Signing {
    /// "fetches", "starts", "browser" (the user is there), "in" once it is done; "": nothing goes on.
    state: &'static str,
    /// How much of what is fetched is here.
    percent: u8,
    /// Why it came to nothing (`Why::code`), else "".
    why: String,
    /// How much there is to fetch before anybody can sign in, in megabytes. 0: nothing, there is a Codex. Known
    /// only while nothing goes on.
    size: u64,
}

impl Signing {
    fn at(state: &'static str, percent: u8) -> Self {
        Self { state, percent, ..Self::default() }
    }

    fn none(why: &str) -> Self {
        let size = if own::all(true).is_empty() { fetch::size() } else { 0 };
        Self { why: why.into(), size, ..Self::default() }
    }
}

/// Set by whoever calls it off.
type Stopped = Arc<AtomicBool>;

/// The one that goes on, and how far it is. One at a time.
static NOW: Mutex<Option<(Stopped, Signing)>> = Mutex::new(None);

fn now() -> MutexGuard<'static, Option<(Stopped, Signing)>> {
    NOW.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Calls off what goes on, and lets `next` take its place.
fn take_over(app: &AppHandle, next: Option<Stopped>, news: Signing) {
    let before = std::mem::replace(&mut *now(), next.map(|next| (next, news.clone())));
    if let Some((stopped, _)) = before {
        stopped.store(true, Ordering::Relaxed);
    }
    emit(app, &news);
}

/// How far the one is that is `mine`; nothing is said of it any more once it was called off.
fn tell(app: &AppHandle, mine: &Stopped, news: Signing) {
    {
        let mut now = now();
        if !now.as_ref().is_some_and(|(one, _)| Arc::ptr_eq(one, mine)) {
            return;
        }
        let goes_on = !matches!(news.state, "" | "in");
        *now = goes_on.then(|| (mine.clone(), news.clone()));
    }
    emit(app, &news);
}

fn emit(app: &AppHandle, news: &Signing) {
    for window in [talk::LABEL, "settings"] {
        let _ = app.emit_to(window, "live-signing", news);
    }
}

/// On a thread that may wait. `anew`: OpenAI takes the sign-in that is there no longer.
fn sign_in(app: &AppHandle, anew: bool, mine: &Stopped) -> Result<String, Why> {
    let nowhere = mind::nowhere().map_err(|err| Why::new("codex-gone", err))?;
    let mut why = Why::new("nobody", "");
    for codex in own::each(true) {
        if mine.load(Ordering::Relaxed) {
            return Err(Why::new("stopped", ""));
        }
        let server = match Server::start(&codex, &nowhere) {
            Ok(server) => server,
            Err(err) => {
                why = err;
                continue;
            }
        };
        let open = |page: &str| {
            tell(app, mine, Signing::at("browser", 0));
            sys::open_url(page)
        };
        let done = match server.account() {
            Ok(Account::ChatGpt(plan)) if !anew => Some(Ok(plan)),
            // It stays signed in with its key; the next one is Nobi's own.
            Ok(Account::Other) => None,
            Ok(_) => Some(server.sign_in(open, mine)),
            Err(err) => Some(Err(err)),
        };
        server.end();
        if let Some(done) = done {
            return done;
        }
    }
    Err(why)
}

async fn signed_in(app: &AppHandle, anew: bool, mine: &Stopped) -> Result<String, Why> {
    if own::all(true).is_empty() {
        tell(app, mine, Signing::at("fetches", 0));
        // All of it is here: it is checked, unpacked and, on Windows, looked at by whoever looks for viruses.
        let how = |percent| if percent < 100 { Signing::at("fetches", percent) } else { Signing::at("starts", 0) };
        fetch::fetch(mine, |percent| tell(app, mine, how(percent))).await?;
        log::line(format!("live: Codex {} is here", fetch::VERSION));
    }
    let (app, mine) = (app.clone(), mine.clone());
    beside(move || sign_in(&app, anew, &mine)).await
}

/// The user has pressed "Continue with ChatGPT". What comes of it is told as it goes.
#[tauri::command(async)]
pub fn live_sign_in(app: AppHandle, anew: bool) {
    let mine = Stopped::default();
    take_over(&app, Some(mine.clone()), Signing::at("starts", 0));
    tauri::async_runtime::spawn(async move {
        let news = match signed_in(&app, anew, &mine).await {
            Ok(plan) => {
                log::line(format!("live: signed in with ChatGPT, {plan}"));
                mind::codex_is_in(&app);
                Signing::at("in", 0)
            }
            Err(why) => {
                log::line(format!("live: signing in: {}", why.in_a_line()));
                Signing::none(&why.code)
            }
        };
        tell(&app, &mine, news);
    });
}

/// The user won't have it after all.
#[tauri::command(async)]
pub fn live_sign_in_stop(app: AppHandle) {
    take_over(&app, None, Signing::none("stopped"));
}

/// How it stands, for a page that is opened meanwhile, or that wants to offer it.
#[tauri::command(async)]
pub fn live_signing() -> Signing {
    let goes_on = now().as_ref().map(|(_, signing)| signing.clone());
    goes_on.unwrap_or_else(|| Signing::none(""))
}

/// Who takes a call as things stand, for Settings.
#[derive(Clone, Debug, Default, Serialize)]
pub struct Standing {
    /// "codex", "key", or "": nobody.
    way: &'static str,
    /// The plan it counts towards, as OpenAI names it.
    plan: String,
    /// There is a sign-in that is Nobi's own, and no other takes the calls: one can sign out here.
    ours: bool,
    /// The room that the Codex takes which Nobi has fetched, in megabytes. 0: none was.
    takes: u64,
    /// Why nobody does (`Why::code`), else "".
    why: String,
}

#[tauri::command]
pub async fn live_standing() -> Standing {
    let look = || {
        let mut now = Standing { takes: fetch::takes(), ours: own::is_signed_in(), ..Standing::default() };
        match super::signed_in() {
            Ok((server, plan)) => {
                (now.way, now.plan, now.ours) = ("codex", plan, server.is_ours);
                server.end();
            }
            Err(_) if super::key::stored().is_some() => now.way = "key",
            Err(why) => now.why = why.code,
        }
        Ok(now)
    };
    beside(look).await.unwrap_or_default()
}

/// Away with the sign-in that is Nobi's own. `program`: and with the Codex that Nobi has fetched. Whether it is gone.
#[tauri::command]
pub async fn live_forget(app: AppHandle, program: bool) -> bool {
    super::end(&app, "user");
    // Somebody who is just signing in would bring back what goes here.
    if now().is_some() {
        live_sign_in_stop(app.clone());
    }
    let gone = beside(move || {
        let nowhere = mind::nowhere().map_err(|err| Why::new("codex-gone", err))?;
        for codex in own::all(false).iter().filter(|codex| codex.home.is_some()) {
            // OpenAI is told as well. Where that doesn't work the sign-in is gone from here all the same.
            if let Ok(server) = Server::start(codex, &nowhere) {
                server.sign_out();
                server.end();
            }
        }
        let gone = own::forget().and_then(|()| if program { fetch::remove() } else { Ok(()) });
        gone.map_err(|err| Why::new("fetch:disk", err))
    });
    let (what, gone) = (if program { "sign-in and Codex" } else { "sign-in" }, gone.await);
    log::line(match &gone {
        Ok(()) => format!("live: gone: Nobi's own {what}"),
        Err(why) => format!("live: Nobi's own {what} can't go: {}", why.in_a_line()),
    });
    if own::for_answers().is_none() {
        presence::keep(&app, |s| mind::leave(s, mind::Who::Codex));
    }
    gone.is_ok()
}
