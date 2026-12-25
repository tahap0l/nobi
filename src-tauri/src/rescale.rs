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

use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

/// The page of a window hears that its display has another scale, and says how large its pixels are now.
const ASKED: &str = "page-scale";

/// Several of these words may come in a row, for each display that changes one.
const SETTLES: Duration = Duration::from_millis(120);

/// From now on `again` puts the window where it is meant to be, and as large, whenever its scale has changed.
pub fn watch(win: &WebviewWindow, again: fn(&AppHandle)) {
    let (its, last) = (win.clone(), Arc::new(AtomicU64::new(0)));
    hears(win, move || {
        let this = last.fetch_add(1, Ordering::SeqCst) + 1;
        let (win, last) = (its.clone(), last.clone());
        let _ = std::thread::Builder::new().name("rescale".into()).spawn(move || {
            std::thread::sleep(SETTLES);
            if last.load(Ordering::SeqCst) == this {
                #[cfg(target_os = "linux")]
                measured_anew(&win);
                again(win.app_handle());
                let _ = win.app_handle().emit_to(win.label(), ASKED, ());
            }
        });
    });
}

#[cfg(not(target_os = "linux"))]
fn hears(win: &WebviewWindow, act: impl Fn() + Send + 'static) {
    win.on_window_event(move |event| {
        if matches!(event, tauri::WindowEvent::ScaleFactorChanged { .. }) {
            act();
        }
    });
}

/// Linux: tao has no word for it, and GTK does.
#[cfg(target_os = "linux")]
fn hears(win: &WebviewWindow, act: impl Fn() + Send + 'static) {
    let its = win.clone();
    let _ = crate::busy::on_main(win, "rescale::hears", move || {
        use gtk::prelude::WidgetExt;
        if let Ok(window) = its.gtk_window() {
            window.connect_scale_factor_notify(move |_| act());
        }
    });
}

/// Linux: a window that nobody can resize stays as many pixels as it was: a quarter of the island is left at twice the
/// scale, and at half of it as much again hangs over. To GTK its size, in its own pixels, is the same as before, so it
/// says nothing to the window manager, which holds the window to what it was told last. Another one for a moment has it
/// speak up.
#[cfg(target_os = "linux")]
fn measured_anew(win: &WebviewWindow) {
    use gtk::prelude::WidgetExt;
    let (tell, told) = std::sync::mpsc::channel();
    let on_it = |act: fn(&gtk::ApplicationWindow, Option<(i32, i32)>) -> Option<(i32, i32)>, was| {
        let (its, tell) = (win.clone(), tell.clone());
        let _ = crate::busy::on_main(win, "rescale::measured_anew", move || {
            let _ = tell.send(its.gtk_window().ok().and_then(|window| act(&window, was)));
        });
        told.recv_timeout(Duration::from_secs(5)).ok().flatten()
    };
    let was = on_it(
        |window, _| {
            let (w, h) = window.size_request();
            (w > 1).then(|| window.set_size_request(w + 1, h)).map(|()| (w, h))
        },
        None,
    );
    let Some((w, h)) = was else { return };
    // Taken back before GTK has laid it out, it would never have been.
    for _ in 0..25 {
        std::thread::sleep(Duration::from_millis(40));
        if on_it(|window, _| Some((window.allocated_width(), 0)), None).is_none_or(|(now, _)| now > w) {
            break;
        }
    }
    on_it(
        |window, was| {
            // Somebody may have given it another size since.
            let was = was.filter(|(w, h)| window.size_request() == (w + 1, *h));
            was.inspect(|(w, h)| window.set_size_request(*w, *h))
        },
        Some((w, h)),
    );
}
