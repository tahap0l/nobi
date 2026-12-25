//! A floating window whose display takes another scale: a monitor is plugged in or out, a computer wakes up on another
//! one, somebody changes it in the system's settings.
//!
//! The display has its new scale first, and each window hears of it some time after. Windows' word for it makes tao
//! size the window anew by the two scales, but Nobi gives these windows their size itself, by the display's: what had
//! the new one already would get it twice. And a page that is asked in between how large its pixels are takes the
//! difference for the system's text size (`zoom.rs`). So once that is over the window is put once more where it is
//! meant to be, and its page asked again.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager, WebviewWindow, WindowEvent};

/// The page of a window hears that its display has another scale, and says how large its pixels are now.
const ASKED: &str = "page-scale";

/// Several of these words may come in a row, for each display that changes one.
const SETTLES: Duration = Duration::from_millis(120);

/// From now on `again` puts the window where it is meant to be, and as large, whenever its scale has changed.
pub fn watch(win: &WebviewWindow, again: fn(&AppHandle)) {
    let (app, label, last) = (win.app_handle().clone(), win.label().to_string(), Arc::new(AtomicU64::new(0)));
    win.on_window_event(move |event| {
        if !matches!(event, WindowEvent::ScaleFactorChanged { .. }) {
            return;
        }
        let this = last.fetch_add(1, Ordering::SeqCst) + 1;
        let (app, label, last) = (app.clone(), label.clone(), last.clone());
        let _ = std::thread::Builder::new().name("rescale".into()).spawn(move || {
            std::thread::sleep(SETTLES);
            if last.load(Ordering::SeqCst) == this {
                again(&app);
                let _ = app.emit_to(label, ASKED, ());
            }
        });
    });
}
