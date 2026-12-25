//! macOS: a window that was made a panel (mac_panel.rs) can go again. A real window with a real web view, on the main
//! thread, where AppKit wants them and the test harness has nobody: so this one has none (`harness = false`). What went
//! wrong was an Objective-C exception, which nobody can catch: the test ends with a crash then, as Nobi did.

#[cfg(not(target_os = "macos"))]
fn main() {}

#[cfg(target_os = "macos")]
fn main() {
    use std::sync::mpsc::channel;
    use std::time::Duration;

    use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

    const A_MOMENT: Duration = Duration::from_millis(500);

    std::thread::spawn(|| {
        std::thread::sleep(Duration::from_secs(120));
        eprintln!("mac_panel: nothing has come of it in two minutes");
        std::process::exit(2);
    });
    let app = tauri::Builder::default()
        .build(tauri::test::mock_context(tauri::test::noop_assets()))
        .expect("an app without anything in it");
    let handle = app.handle().clone();
    std::thread::spawn(move || {
        for (label, keyboard) in [("talk", true), ("ring", false)] {
            let blank = WebviewUrl::External("about:blank".parse().expect("an address"));
            let win = WebviewWindowBuilder::new(&handle, label, blank)
                .decorations(false)
                .focused(false)
                .visible(false)
                .build()
                .expect("a window");
            let (tx, rx) = channel();
            let panel = win.clone();
            win.set_visible_on_all_workspaces(true).expect("a window for every Space");
            win.run_on_main_thread(move || {
                nobi_lib::mac_panel::make_panel(&panel, keyboard);
                nobi_lib::mac_panel::order_front(&panel);
                // SAFETY: the window's own, asked on the main thread.
                let how: usize = unsafe {
                    let window = &*(panel.ns_window().expect("a window") as *const objc2::runtime::AnyObject);
                    objc2::msg_send![window, collectionBehavior]
                };
                let _ = tx.send(how);
            })
            .expect("a main thread");
            let how = rx.recv().expect("a panel");
            // On every Space, and left alone when the others make room for the desktop.
            assert_eq!(how & 0b11101, 0b10001, "{label}: {how:#b}");
            std::thread::sleep(A_MOMENT);
            win.destroy().expect("a window that can go");
            // A slow Mac takes its time; what goes wrong does so at once, or just after.
            for _ in 0..60 {
                std::thread::sleep(A_MOMENT);
                if handle.get_webview_window(label).is_none() {
                    break;
                }
            }
            assert!(handle.get_webview_window(label).is_none(), "{label} is still there");
            std::thread::sleep(A_MOMENT);
            println!("{label}: made a panel, and gone");
        }
        handle.exit(0);
    });
    app.run(|_, event| {
        if let RunEvent::ExitRequested { code: None, api, .. } = event {
            api.prevent_exit();
        }
    });
}
