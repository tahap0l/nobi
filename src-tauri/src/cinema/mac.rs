//! macOS: WKWebView takes a page together with the address it is from.

use objc2::msg_send;
use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2_foundation::{NSString, NSURL};
use tauri::{AppHandle, Manager, TitleBarStyle, WebviewWindow, WebviewWindowBuilder, Wry};

/// Over every ordinary window, and under everything of Nobi's that floats (NSFloatingWindowLevel, 3): so the
/// island needs no bringing to the front.
const LEVEL: isize = 2;

/// The system brings along all that these sites need.
pub fn packages() -> Option<&'static str> {
    None
}

/// Its own three buttons stand in the strip.
pub fn look() -> &'static str {
    "lights"
}

pub fn dress<M: Manager<Wry>>(builder: WebviewWindowBuilder<'_, Wry, M>) -> WebviewWindowBuilder<'_, Wry, M> {
    builder.title_bar_style(TitleBarStyle::Overlay).hidden_title(true)
}

pub fn tend(_app: &AppHandle, win: &WebviewWindow) {
    let Ok(raw) = win.ns_window() else { return };
    if raw.is_null() {
        return;
    }
    // SAFETY: `raw` is a live NSWindow of ours; called on the main thread.
    unsafe {
        let window = &*(raw as *const AnyObject);
        let _: () = msg_send![window, setLevel: LEVEL];
    }
}

pub fn put(win: &WebviewWindow, page: String) {
    let _ = win.with_webview(move |view| {
        let page = NSString::from_str(&page);
        let home: Option<Retained<NSURL>> = NSURL::URLWithString(&NSString::from_str(&super::home()));
        let raw = view.inner();
        if raw.is_null() {
            return;
        }
        // SAFETY: `raw` is the window's live WKWebView; called on the main thread. It answers the navigation,
        // which nobody follows.
        unsafe {
            let view = &*(raw as *const AnyObject);
            let _: Option<Retained<AnyObject>> = msg_send![view, loadHTMLString: &*page, baseURL: home.as_deref()];
        }
    });
}

pub fn raise(_win: &WebviewWindow) {}
