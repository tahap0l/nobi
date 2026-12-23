//! Linux: WebKitGTK takes a page together with the address it is from.

use std::time::Duration;

use tauri::{AppHandle, Manager, WebviewWindow, WebviewWindowBuilder, Wry};
use webkit2gtk::WebViewExt;

/// What has to be installed for all of these sites to be seen and heard: the decoders of the one for H.264 and AAC,
/// the parsers of the other for H.264 and Opus. In an AppImage only what it carries counts: there it is "".
pub fn packages() -> Option<&'static str> {
    if std::env::var_os("GST_PLUGIN_SYSTEM_PATH_1_0").is_some() {
        return Some("");
    }
    let system = std::fs::read_to_string("/etc/os-release").unwrap_or_default().to_lowercase();
    let of = |names: &[&str]| {
        let ids = system.lines().filter(|line| line.starts_with("id=") || line.starts_with("id_like="));
        ids.flat_map(|line| line.split(|c: char| !c.is_alphanumeric())).any(|word| names.contains(&word))
    };
    Some(match () {
        () if of(&["debian", "ubuntu"]) => "gstreamer1.0-libav gstreamer1.0-plugins-bad",
        () if of(&["fedora", "rhel"]) => "gstreamer1-plugin-libav gstreamer1-plugins-bad-free",
        () if of(&["suse", "opensuse"]) => "gstreamer-plugins-libav gstreamer-plugins-bad",
        () => "gst-libav gst-plugins-bad",
    })
}

/// The corners of its strip are round where something draws what lies behind them.
fn is_round() -> bool {
    std::env::var_os("WAYLAND_DISPLAY").is_some() || crate::x11::compositing().unwrap_or(true)
}

pub fn look() -> &'static str {
    if is_round() {
        "round"
    } else {
        ""
    }
}

pub fn dress<M: Manager<Wry>>(builder: WebviewWindowBuilder<'_, Wry, M>) -> WebviewWindowBuilder<'_, Wry, M> {
    builder.decorations(false).transparent(is_round())
}

pub fn tend(app: &AppHandle, win: &WebviewWindow) {
    use gtk::glib::{timeout_add_local_once, Propagation};
    use gtk::prelude::WidgetExt;
    let app = app.clone();
    let _ = win.with_webview(move |view| {
        let view = view.inner();
        let gone = app.clone();
        view.connect_web_process_terminated(move |_, _| {
            let app = gone.clone();
            std::thread::spawn(move || super::close(&app));
        });
        // A window manager brings it to the front with every press on it, also when it was the last pressed.
        view.connect_button_press_event(move |_, _| {
            let app = app.clone();
            timeout_add_local_once(Duration::from_millis(60), move || super::make_way(&app));
            Propagation::Proceed
        });
    });
}

pub fn put(win: &WebviewWindow, page: String) {
    let _ = win.with_webview(move |view| view.inner().load_html(&page, Some(&super::home())));
}

pub fn raise(win: &WebviewWindow) {
    use gtk::prelude::WidgetExt;
    if let Some(window) = win.gtk_window().ok().and_then(|window| window.window()) {
        window.raise();
    }
}
