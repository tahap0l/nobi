//! The system's dialog to choose a file or a folder, asked for by something of Nobi's that floats: the island or the
//! mascot's bubble. Those lie above every other window and belong to none, so the dialog has nothing to hang on, and has
//! to be kept from under them.

use std::path::PathBuf;

use tauri::AppHandle;

#[derive(Clone, Copy, PartialEq)]
pub enum What {
    Folder,
    File,
    Files,
}

/// What the user chooses; nothing if they think better of it. It begins in `start`.
pub async fn choose(app: &AppHandle, title: &'static str, what: What, start: Option<PathBuf>) -> Vec<PathBuf> {
    let (tell, told) = tokio::sync::oneshot::channel();
    ask(app, title, what, start, Box::new(move |chosen| drop(tell.send(chosen))));
    told.await.unwrap_or_default()
}

/// Hears what was chosen.
type Tell = Box<dyn FnOnce(Vec<PathBuf>) + Send>;

/// The plugin's dialog, on its own.
#[cfg(not(target_os = "macos"))]
fn ask(app: &AppHandle, title: &'static str, what: What, start: Option<PathBuf>, tell: Tell) {
    use tauri_plugin_dialog::{DialogExt, FilePath};
    let mut dialog = app.dialog().file().set_title(title);
    if let Some(start) = start {
        dialog = dialog.set_directory(start);
    }
    #[cfg(windows)]
    aside::keep_clear(app);
    let paths = |files: Vec<FilePath>| files.into_iter().filter_map(|file| file.into_path().ok()).collect();
    match what {
        What::Folder => dialog.pick_folder(move |one| tell(paths(one.into_iter().collect()))),
        What::File => dialog.pick_file(move |one| tell(paths(one.into_iter().collect()))),
        What::Files => dialog.pick_files(move |all| tell(paths(all.unwrap_or_default()))),
    }
}

/// macOS: the plugin hangs its dialog on some window, and with none named that is the island's: a sheet across a window
/// nobody sees, with a grey field all around it. So it is asked for here, as a window of its own.
#[cfg(target_os = "macos")]
fn ask(_: &AppHandle, title: &'static str, what: What, start: Option<PathBuf>, tell: Tell) {
    // As the plugin does it, and not by `busy::on_main`, which is in the middle of a turn of tao's own loop: the system
    // may take a second to make the dialog, and more turns of that until it is there.
    dispatch2::DispatchQueue::main().exec_async(move || native::open(title, what, start, tell));
}

#[cfg(target_os = "macos")]
mod native {
    use std::cell::Cell;
    use std::path::PathBuf;

    use block2::RcBlock;
    use objc2::MainThreadMarker;
    use objc2_app_kit::{
        NSApplication, NSApplicationActivationOptions, NSModalPanelWindowLevel, NSModalResponse, NSModalResponseOK,
        NSOpenPanel, NSRunningApplication, NSWorkspace,
    };
    use objc2_foundation::{NSString, NSURL};

    use super::{Tell, What};

    pub fn open(title: &str, what: What, start: Option<PathBuf>, tell: Tell) {
        let Some(main) = MainThreadMarker::new() else { return };
        let (app, panel) = (NSApplication::sharedApplication(main), NSOpenPanel::openPanel(main));
        panel.setCanChooseDirectories(what == What::Folder);
        panel.setCanChooseFiles(what != What::Folder);
        panel.setAllowsMultipleSelection(what == What::Files);
        panel.setMessage(Some(&NSString::from_str(title)));
        if let Some(start) = start {
            let start = NSString::from_str(&start.to_string_lossy());
            panel.setDirectoryURL(Some(&NSURL::fileURLWithPath_isDirectory(&start, true)));
        }
        // Nobi is no active app: a click on what floats leaves the one the user works in alone. This dialog takes the
        // keyboard, though, and that one gets it back.
        let (keys, me) = (app.keyWindow(), NSRunningApplication::currentApplication());
        let before = NSWorkspace::sharedWorkspace().frontmostApplication().filter(|one| *one != me);
        let (of, tell) = (panel.clone(), Cell::new(Some(tell)));
        let done = RcBlock::new(move |answer: NSModalResponse| {
            let Some(tell) = tell.take() else { return };
            let chosen = if answer == NSModalResponseOK { of.URLs().to_vec() } else { Vec::new() };
            tell(chosen.iter().filter_map(|url| Some(PathBuf::from(url.path()?.to_string()))).collect());
            if let Some(before) = &before {
                before.activateWithOptions(NSApplicationActivationOptions::empty());
            }
            if let Some(keys) = keys.as_ref().filter(|window| window.isVisible()) {
                keys.makeKeyWindow();
            }
        });
        panel.beginWithCompletionHandler(&done);
        // Above what floats: that lies on NSFloatingWindowLevel.
        panel.setLevel(NSModalPanelWindowLevel);
        #[allow(deprecated)] // What came for it needs macOS 14.
        app.activateIgnoringOtherApps(true);
        panel.makeKeyAndOrderFront(None);
    }
}

/// Where a window goes so that none of `ours` covers a part of it: below one of them, above or beside it, whichever is
/// nearest. None if there isn't the room, and its own place if it is well there.
#[cfg(any(windows, test))]
fn clear_of(ours: &[crate::desk::Rect], window: crate::desk::Rect, room: crate::desk::Rect) -> Option<(f64, f64)> {
    const GAP: f64 = 8.0;
    let (x, y, w, h) = window;
    let covered = |x: f64, y: f64| ours.iter().any(|&(a, b, c, d)| x < a + c && a < x + w && y < b + d && b < y + h);
    if !covered(x, y) {
        return Some((x, y));
    }
    let fits = |&(x, y): &(f64, f64)| {
        x >= room.0 && y >= room.1 && x + w <= room.0 + room.2 && y + h <= room.1 + room.3 && !covered(x, y)
    };
    // Along the side it goes to, it stays where it is as far as the screen lets it.
    let along = (x.min(room.0 + room.2 - w).max(room.0), y.min(room.1 + room.3 - h).max(room.1));
    let sides = ours.iter().flat_map(|&(a, b, c, d)| {
        [(along.0, b + d + GAP), (along.0, b - GAP - h), (a + c + GAP, along.1), (a - GAP - w, along.1)]
    });
    let far = |&(a, b): &(f64, f64)| (a - x).hypot(b - y);
    sides.filter(fits).min_by(|a, b| far(a).total_cmp(&far(b)))
}

/// Windows: the dialog opens where the last one was, or in the middle, and what floats lies on top of it.
#[cfg(windows)]
mod aside {
    use std::time::{Duration, Instant};

    use tauri::AppHandle;
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetClassNameW, GetWindowRect, GetWindowThreadProcessId, IsWindowVisible, SetWindowPos,
        HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
    };

    /// So long the dialog may take to come.
    const COMES: Duration = Duration::from_secs(5);

    /// Nobi's own dialogs.
    fn dialogs() -> Vec<HWND> {
        unsafe extern "system" fn collect(win: HWND, all: LPARAM) -> BOOL {
            let (mut owner, mut class) = (0u32, [0u16; 8]);
            // SAFETY: questions about a window, answered into the two above; the list below lives as long as the
            // enumeration.
            unsafe {
                GetWindowThreadProcessId(win, Some(&mut owner));
                let long = GetClassNameW(win, &mut class);
                if owner == std::process::id() && String::from_utf16_lossy(&class[..long.max(0) as usize]) == "#32770" {
                    (*(all.0 as *mut Vec<HWND>)).push(win);
                }
            }
            true.into()
        }
        let mut all: Vec<HWND> = Vec::new();
        // SAFETY: `collect` runs before this returns, on this thread.
        let _ = unsafe { EnumWindows(Some(collect), LPARAM(&raw mut all as isize)) };
        all
    }

    /// The next dialog that opens gets a place where all of it can be seen; without one it goes on top.
    pub fn keep_clear(app: &AppHandle) {
        let (app, there) = (app.clone(), dialogs().iter().map(|win| win.0 as usize).collect::<Vec<_>>());
        let _ = std::thread::Builder::new().name("picker".into()).spawn(move || {
            let begun = Instant::now();
            while begun.elapsed() < COMES {
                std::thread::sleep(Duration::from_millis(15));
                let new = dialogs().into_iter().find(|win| !there.contains(&(win.0 as usize)));
                // SAFETY: a question about a window.
                if let Some(win) = new.filter(|win| unsafe { IsWindowVisible(*win) }.as_bool()) {
                    return put(&app, win);
                }
            }
        });
    }

    fn put(app: &AppHandle, win: HWND) {
        let mut r = RECT::default();
        // SAFETY: a question about a window, answered into the rectangle above.
        if unsafe { GetWindowRect(win, &mut r) }.is_err() {
            return;
        }
        let at = (f64::from(r.left), f64::from(r.top), f64::from(r.right - r.left), f64::from(r.bottom - r.top));
        let ours: Vec<_> = [crate::stroll::island(app), crate::talk::shown()].into_iter().flatten().collect();
        let middle = (at.0 + at.2 / 2.0, at.1 + at.3 / 2.0);
        let holds =
            |a: &crate::buddy::Area| middle.0 >= a.x && middle.0 < a.x + a.w && middle.1 >= a.y && middle.1 < a.y + a.h;
        let Some(room) = crate::buddy::displays(app).into_iter().find(|d| holds(&d.whole)).map(|d| d.work) else {
            return;
        };
        let to = super::clear_of(&ours, at, (room.x, room.y, room.w, room.h));
        if to == Some((at.0, at.1)) {
            return;
        }
        // SAFETY: a window of this process is moved, or put above the others; it stays as large, and awake or not.
        let _ = unsafe {
            match to {
                Some((x, y)) => {
                    let how = SWP_NOACTIVATE | SWP_NOSIZE | SWP_NOZORDER;
                    SetWindowPos(win, None, x.round() as i32, y.round() as i32, 0, 0, how)
                }
                None => SetWindowPos(win, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE),
            }
        };
    }
}

#[cfg(test)]
mod tests {
    use super::clear_of;

    const SCREEN: crate::desk::Rect = (0.0, 0.0, 1920.0, 1032.0);

    #[test]
    fn a_dialog_goes_where_the_island_does_not_cover_it() {
        let island = (620.0, 0.0, 680.0, 420.0);
        // It is well where it is.
        assert_eq!(clear_of(&[island], (100.0, 440.0, 940.0, 560.0), SCREEN), Some((100.0, 440.0)));
        // In the middle of the screen: a little down, and no further to a side than it has to.
        assert_eq!(clear_of(&[island], (490.0, 236.0, 940.0, 560.0), SCREEN), Some((490.0, 428.0)));
        // The island below: over it.
        let low = (620.0, 700.0, 680.0, 320.0);
        assert_eq!(clear_of(&[low], (490.0, 236.0, 940.0, 560.0), SCREEN), Some((490.0, 132.0)));
        // Too tall to go below: beside it, all of it on the screen.
        let corner = (0.0, 0.0, 680.0, 420.0);
        assert_eq!(clear_of(&[corner], (490.0, 236.0, 940.0, 800.0), SCREEN), Some((688.0, 232.0)));
        // No room anywhere: it is told, and puts the dialog on top.
        assert_eq!(clear_of(&[island], (490.0, 236.0, 940.0, 800.0), SCREEN), None);
        // Not out from under the island and under the bubble.
        let bubble = (1200.0, 430.0, 300.0, 300.0);
        let (x, y) = clear_of(&[island, bubble], (490.0, 236.0, 600.0, 400.0), SCREEN).unwrap();
        assert!(y >= 420.0 && x + 600.0 <= 1200.0, "{x}, {y}");
        assert_eq!(clear_of(&[], (490.0, 236.0, 940.0, 560.0), SCREEN), Some((490.0, 236.0)));
    }
}
