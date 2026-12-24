//! Windows: WebView2 asks for the page's address like for any other, and is answered from here.

use std::sync::{Mutex, PoisonError};

use tauri::webview::PlatformWebview;
use tauri::{AppHandle, Manager, WebviewWindow, WebviewWindowBuilder, Wry};
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2Environment, ICoreWebView2WebResourceRequestedEventArgs, COREWEBVIEW2_PROCESS_FAILED_KIND,
    COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED, COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
};
use webview2_com::{take_pwstr, ProcessFailedEventHandler, WebResourceRequestedEventHandler};
use windows::core::{Result, HSTRING, PWSTR};
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::Shell::SHCreateMemStream;
use windows::Win32::UI::WindowsAndMessaging::{SetWindowPos, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE};

static PAGE: Mutex<String> = Mutex::new(String::new());

/// The system brings along all that these sites need.
pub fn packages() -> Option<&'static str> {
    None
}

pub fn look() -> &'static str {
    ""
}

/// With a shadow it has the round corners of Windows 11 as well.
pub fn dress<M: Manager<Wry>>(builder: WebviewWindowBuilder<'_, Wry, M>) -> WebviewWindowBuilder<'_, Wry, M> {
    builder.decorations(false).shadow(true)
}

pub fn tend(app: &AppHandle, win: &WebviewWindow) {
    let app = app.clone();
    let _ = win.with_webview(move |view| {
        if let Err(err) = answer(&view).and_then(|()| listen(&view, app)) {
            crate::log::line(format!("the window to watch in gets no page: {err}"));
        }
    });
}

/// When its page's process ends, the strip to close the window by is gone as well.
fn listen(view: &PlatformWebview, app: AppHandle) -> Result<()> {
    let handler = ProcessFailedEventHandler::create(Box::new(move |_, args| {
        let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
        if let Some(args) = args {
            // SAFETY: called by WebView2 on the window's own thread, with its live arguments.
            unsafe { args.ProcessFailedKind(&mut kind)? };
        }
        if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED {
            let app = app.clone();
            std::thread::spawn(move || super::close(&app));
        }
        Ok(())
    }));
    // SAFETY: the window's own live web view, on its thread.
    unsafe { view.controller().CoreWebView2()?.add_ProcessFailed(&handler, &mut 0) }
}

/// Everything under the page's address is answered here, and nobody else hears of it.
fn answer(view: &PlatformWebview) -> Result<()> {
    let around = view.environment();
    let handler = WebResourceRequestedEventHandler::create(Box::new(move |_, args| match args {
        Some(args) => reply(&around, &args),
        None => Ok(()),
    }));
    // SAFETY: the window's own live web view, on its thread.
    unsafe {
        let page = view.controller().CoreWebView2()?;
        page.AddWebResourceRequestedFilter(
            &HSTRING::from(format!("{}*", super::home())),
            COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
        )?;
        page.add_WebResourceRequested(&handler, &mut 0)
    }
}

fn reply(around: &ICoreWebView2Environment, args: &ICoreWebView2WebResourceRequestedEventArgs) -> Result<()> {
    // SAFETY: called by WebView2 on the window's own thread, with its live arguments.
    unsafe {
        let mut address = PWSTR::null();
        args.Request()?.Uri(&mut address)?;
        let address = take_pwstr(address);
        // The app's own pages are answered elsewhere.
        if !address.starts_with(&super::home()) {
            return Ok(());
        }
        let found = address == super::home();
        let page = PAGE.lock().unwrap_or_else(PoisonError::into_inner).clone();
        let body = if found { SHCreateMemStream(Some(page.as_bytes())) } else { None };
        let (code, word) = if found { (200, "OK") } else { (404, "Not Found") };
        let headers = HSTRING::from("Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
        let response = around.CreateWebResourceResponse(body.as_ref(), code, &HSTRING::from(word), &headers)?;
        args.SetResponse(&response)
    }
}

pub fn put(win: &WebviewWindow, page: String) {
    *PAGE.lock().unwrap_or_else(PoisonError::into_inner) = page;
    let _ = win.with_webview(|view| {
        // SAFETY: as above.
        let gone =
            unsafe { view.controller().CoreWebView2().and_then(|page| page.Navigate(&HSTRING::from(super::home()))) };
        if let Err(err) = gone {
            crate::log::line(format!("the window to watch in doesn't load: {err}"));
        }
    });
}

/// The last to be called topmost stands before the others.
pub fn raise(win: &WebviewWindow) {
    if let Ok(hwnd) = win.hwnd() {
        // SAFETY: a live window of ours, on its own thread.
        let _ = unsafe {
            SetWindowPos(HWND(hwnd.0), Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
        };
    }
}
