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

/// From now on `again` puts the window where it is meant to be, and as large, whenever its scale has changed. It is
/// called on the main thread.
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
                let _ = crate::busy::on_main(&win.clone(), "rescale::again", move || {
                    again(win.app_handle());
                    let _ = win.app_handle().emit_to(win.label(), ASKED, ());
                });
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
/// speak up. While the display changes that may be lost as well, so it is looked at until it is right.
#[cfg(target_os = "linux")]
fn measured_anew(win: &WebviewWindow) {
    use gtk::prelude::WidgetExt;
    for _ in 0..6 {
        // What it is meant to have, unless the X server says that it does.
        let wanted = of_gtk(win, |window| {
            let (_, _, w, h) = window.window()?.geometry();
            let wanted = window.size_request();
            (wanted.0 > 1 && wanted != (w, h)).then_some(wanted)
        });
        let Some((w, h)) = wanted else { return };
        of_gtk(win, move |window| {
            window.set_size_request(w + 1, h);
            Some(())
        });
        // Taken back before GTK has laid it out, it would never have been. Until then it says all sorts of sizes.
        for _ in 0..25 {
            std::thread::sleep(Duration::from_millis(40));
            if of_gtk(win, |window| Some(window.allocated_width())).is_none_or(|now| now == w + 1) {
                break;
            }
        }
        of_gtk(win, move |window| {
            // Somebody may have given it another size since.
            if window.size_request() == (w + 1, h) {
                window.set_size_request(w, h);
            }
            Some(())
        });
        std::thread::sleep(Duration::from_millis(150));
    }
}

/// Has something done with a window of GTK's, on the main thread, and waits for what comes of it.
#[cfg(target_os = "linux")]
fn of_gtk<T: Send + 'static>(
    win: &WebviewWindow,
    act: impl FnOnce(&gtk::ApplicationWindow) -> Option<T> + Send + 'static,
) -> Option<T> {
    let (its, (tell, told)) = (win.clone(), std::sync::mpsc::channel());
    let _ = crate::busy::on_main(win, "rescale::of_gtk", move || {
        let _ = tell.send(its.gtk_window().ok().and_then(|window| act(&window)));
    });
    told.recv_timeout(Duration::from_secs(5)).ok().flatten()
}
