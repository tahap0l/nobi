//! A window whose page died gets it back.
//!
//! The pages run in processes of their own, and those can go while Nobi lives on: the
//! system ends one for want of memory, a graphics driver takes one along. The last picture
//! then stays on the screen and answers nothing, and every request goes unseen. macOS'
//! part of Tauri loads such a page again; Linux and Windows leave it at that. So Nobi
//! listens for it, and when the island doesn't take a request, it asks its page for a sign
//! of life. The page that comes back fetches the requests that wait (`approval_pending`).

use crate::i18n::pick;
use crate::{island, log};
use std::collections::{BTreeMap, BTreeSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use tauri_plugin_notification::NotificationExt;

/// So often a window's page is loaded again within `SPAN`. One that ends its own process
/// each time would go on for ever.
const MOST: usize = 5;
const SPAN: Duration = Duration::from_secs(10 * 60);
/// How long the island's page has for a sign of life. It may have been asleep with the
/// computer a moment ago, or have a compiler beside it.
const PATIENCE: Duration = Duration::from_secs(6);

/// When each window's page was loaded again.
static AGAIN: Mutex<BTreeMap<String, Vec<Instant>>> = Mutex::new(BTreeMap::new());
/// Counts the island's signs of life.
static SIGNS: AtomicU64 = AtomicU64::new(0);
/// The island's page is being asked for one.
static ASKING: Mutex<bool> = Mutex::new(false);
/// The windows whose pages were left alone: `wanted` tries again.
static LEFT: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());

/// Whether a page that was loaded again at `times` may be so once more, `now`.
fn once_more(times: &mut Vec<Instant>, now: Instant) -> bool {
    times.retain(|then| now.saturating_duration_since(*then) < SPAN);
    let may = times.len() < MOST;
    if may {
        times.push(now);
    }
    may
}

/// The page of `label` is gone: load it again, unless that has been of no use.
fn gone(app: &AppHandle, label: &str, why: &str) {
    let may = {
        let mut again = AGAIN.lock().unwrap_or_else(PoisonError::into_inner);
        once_more(again.entry(label.to_string()).or_default(), Instant::now())
    };
    let Some(win) = app.get_webview_window(label) else { return };
    // Where the island was takes no clicks while there is none.
    if label == island::WINDOW_LABEL {
        app.state::<crate::Shared>().gate.set_rect(island::IslandRect::default());
        // A second start and a shortcut ask for it from threads of their own (`wanted`).
        #[cfg(target_os = "linux")]
        {
            let handle = app.clone();
            let _ = crate::busy::on_main(app, "revive::gone", move || {
                crate::fit_to_island(&handle, &handle.state::<crate::Shared>().gate);
            });
        }
    }
    if !may {
        log::line(format!("{label}: its page went again ({why}); left alone now"));
        let _ = win.hide();
        LEFT.lock().unwrap_or_else(PoisonError::into_inner).insert(label.to_string());
        tell(app);
        return;
    }
    log::line(format!("{label}: its page went ({why}); loading it again"));
    if let Err(err) = win.reload() {
        log::line(format!("{label}: that failed: {err}"));
    }
}

/// The user asks for this window, whichever way: a page that was left alone gets another chance.
pub fn wanted(app: &AppHandle, label: &str) {
    if !LEFT.lock().unwrap_or_else(PoisonError::into_inner).remove(label) {
        return;
    }
    AGAIN.lock().unwrap_or_else(PoisonError::into_inner).remove(label);
    gone(app, label, "asked for");
    // The others are shown by whoever asks.
    if let Some(win) = island::window(app).filter(|_| label == island::WINDOW_LABEL) {
        island::show(&win);
    }
}

/// Says so once more has been of no use. From a thread: on Linux the first notification asks
/// the server for it what it can show.
fn tell(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        let title = pick("Nobi needs a new start", "Nobi'nin yeniden başlaması gerek");
        let body = pick(
            "One of its windows keeps failing. Quit Nobi from its menu and open it again.",
            "Pencerelerinden biri açık kalamıyor. Nobi'den menüsüyle çık ve onu yeniden aç.",
        );
        let _ = app.notification().builder().title(title).body(body).show();
    });
}

/// Listens for the end of the window's page. macOS: `on_macos`, for all windows at once.
#[cfg(target_os = "linux")]
pub fn guard(win: &WebviewWindow) {
    use webkit2gtk::WebViewExt;
    let (app, label) = (win.app_handle().clone(), win.label().to_string());
    let listens = win.with_webview(move |view| {
        view.inner().connect_web_process_terminated(move |_, reason| gone(&app, &label, &format!("{reason:?}")));
    });
    if let Err(err) = listens {
        log::line(format!("{}: nobody listens for the end of its page: {err}", win.label()));
    }
}

#[cfg(windows)]
pub fn guard(win: &WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_PROCESS_FAILED_KIND, COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED,
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED,
    };
    use webview2_com::ProcessFailedEventHandler;
    began();
    let (app, label) = (win.app_handle().clone(), win.label().to_string());
    let listens = win.with_webview(move |view| {
        let handler = ProcessFailedEventHandler::create(Box::new(move |_, args| {
            let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
            if let Some(args) = args {
                // SAFETY: called by WebView2 on the window's own thread, with its live arguments.
                unsafe { args.ProcessFailedKind(&mut kind)? };
            }
            match kind {
                // What the page showed is an error page now.
                COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED => gone(&app, &label, "render process"),
                // Every window of ours has lost its page, and none can load one again.
                COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED => browser_gone(&app),
                // The helpers (graphics, sound, plugins) come back by themselves, and a page
                // that hangs is noticed when it doesn't take a request (`unseen`).
                other => log::line(format!("{label}: WebView2 lost a process of kind {}", other.0)),
            }
            Ok(())
        }));
        // SAFETY: the controller is alive while Tauri lends it, on the window's own thread.
        unsafe {
            let mut token = 0;
            if let Ok(page) = view.controller().CoreWebView2() {
                let _ = page.add_ProcessFailed(&handler, &mut token);
                let mut process = 0;
                if page.BrowserProcessId(&mut process).is_ok() {
                    BROWSER.store(process, Ordering::Relaxed);
                }
            }
        }
    });
    if let Err(err) = listens {
        log::line(format!("{}: nobody listens for the end of its page: {err}", win.label()));
    }
}

#[cfg(target_os = "macos")]
pub fn guard(_: &WebviewWindow) {}

/// macOS: Tauri asks what to do when a page's process ended.
#[cfg(target_os = "macos")]
pub fn on_macos(webview: &tauri::Webview) {
    // The window to watch in got its page from Nobi, and there is nothing to load again.
    if webview.label() == crate::cinema::LABEL {
        return crate::cinema::close(webview.app_handle());
    }
    gone(webview.app_handle(), webview.label(), "web content process");
}

/// WebView2's main process, which draws all of our windows.
#[cfg(windows)]
static BROWSER: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);

#[cfg(windows)]
pub fn browser() -> Option<u32> {
    Some(BROWSER.load(Ordering::Relaxed)).filter(|&process| process != 0)
}

/// When the first window was watched: as good as when Nobi started.
#[cfg(windows)]
fn began() -> Instant {
    static BEGAN: std::sync::LazyLock<Instant> = std::sync::LazyLock::new(Instant::now);
    *BEGAN
}

/// WebView2's main process went, and all windows with it: only a new start helps. Not by
/// itself right after one, or a fault at the start would start Nobi for ever.
#[cfg(windows)]
fn browser_gone(app: &AppHandle) {
    use std::sync::Once;
    static ONCE: Once = Once::new();
    // Every window tells of it.
    ONCE.call_once(|| {
        if began().elapsed() < Duration::from_secs(120) {
            log::line("WebView2 went right after the start");
            tell(app);
            return;
        }
        log::line("WebView2 went; starting again");
        app.request_restart();
    });
}

/// The island didn't take a request. Is its page still there?
pub fn unseen(app: &AppHandle) {
    {
        let mut asking = ASKING.lock().unwrap_or_else(PoisonError::into_inner);
        if std::mem::replace(&mut *asking, true) {
            return;
        }
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let before = SIGNS.load(Ordering::Relaxed);
        let _ = app.emit_to(island::WINDOW_LABEL, "alive", ());
        let asked = Instant::now();
        while asked.elapsed() < PATIENCE && SIGNS.load(Ordering::Relaxed) == before {
            std::thread::sleep(Duration::from_millis(100));
        }
        if SIGNS.load(Ordering::Relaxed) == before {
            log::line("island: its page doesn't answer");
            let again = app.clone();
            let _ = crate::busy::on_main(&app, "revive::unseen", move || end_hung(&again));
        }
        *ASKING.lock().unwrap_or_else(PoisonError::into_inner) = false;
    });
}

/// The island's page is there and answers.
#[tauri::command]
pub fn alive() {
    SIGNS.fetch_add(1, Ordering::Relaxed);
}

/// A page that hangs doesn't hear "load again" either: on Linux its process is ended first,
/// and `guard` then hears of that.
fn end_hung(app: &AppHandle) {
    #[cfg(target_os = "linux")]
    if let Some(win) = island::window(app) {
        use webkit2gtk::WebViewExt;
        let _ = win.with_webview(|view| view.inner().terminate_web_process());
        return;
    }
    gone(app, island::WINDOW_LABEL, "no answer");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_that_keeps_failing_is_left_alone_after_a_while() {
        let start = Instant::now();
        let mut times = Vec::new();
        for i in 0..MOST as u64 {
            assert!(once_more(&mut times, start + Duration::from_secs(i)));
        }
        let soon = start + Duration::from_secs(60);
        assert!(!once_more(&mut times, soon) && !once_more(&mut times, soon));
        // One that fails now and then over the weeks is always brought back.
        assert!(once_more(&mut times, start + SPAN));
        assert_eq!(times.len(), MOST, "what is long ago is forgotten");
    }
}
