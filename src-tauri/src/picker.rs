//! The system's dialog to choose a file or a folder. The island and the mascot's bubble lie above every other window and
//! belong to none, so a dialog of theirs has nothing to hang on, and has to be kept from under them; one of the settings
//! window's belongs to that.

use std::path::PathBuf;

use tauri::{AppHandle, WebviewWindow};

#[derive(Clone, Copy, PartialEq)]
pub enum What {
    Folder,
    File,
    Files,
    /// Where a file is to go.
    Save,
}

/// What the files are called, and how their names end.
pub type Kind = (&'static str, &'static [&'static str]);

/// What a dialog is to ask.
pub struct Ask {
    pub title: &'static str,
    pub what: What,
    /// It begins in this folder.
    pub start: Option<PathBuf>,
    /// The name a file to be saved has until the user gives it another.
    pub name: Option<String>,
    /// Files of this kind alone.
    pub kind: Option<Kind>,
    /// The window it belongs to; none for what floats.
    pub over: Option<WebviewWindow>,
}

impl Ask {
    pub fn new(title: &'static str, what: What) -> Self {
        Ask { title, what, start: None, name: None, kind: None, over: None }
    }

    /// The one file or folder the user chooses; none if they think better of it.
    pub async fn one(self, app: &AppHandle) -> Option<PathBuf> {
        self.all(app).await.into_iter().next()
    }

    /// The dialog stands open for as long as they like, and no thread waits for that: a small computer has one or two
    /// for everything, what the agents ask among it.
    pub async fn all(self, app: &AppHandle) -> Vec<PathBuf> {
        let (tell, told) = tokio::sync::oneshot::channel();
        open(app, self, Box::new(move |chosen| drop(tell.send(chosen))));
        told.await.unwrap_or_default()
    }
}

/// What the user chooses; nothing if they think better of it. It begins in `start`.
pub async fn choose(app: &AppHandle, title: &'static str, what: What, start: Option<PathBuf>) -> Vec<PathBuf> {
    Ask { start, ..Ask::new(title, what) }.all(app).await
}

/// Hears what was chosen.
type Tell = Box<dyn FnOnce(Vec<PathBuf>) + Send>;

/// The plugin's dialog.
#[cfg(not(target_os = "linux"))]
fn plugins(app: &AppHandle, ask: Ask, tell: Tell) {
    use tauri_plugin_dialog::{DialogExt, FilePath};
    let mut dialog = app.dialog().file().set_title(ask.title);
    if let Some(start) = ask.start {
        dialog = dialog.set_directory(start);
    }
    if let Some(name) = ask.name {
        dialog = dialog.set_file_name(name);
    }
    if let Some((called, ends)) = ask.kind {
        dialog = dialog.add_filter(called, ends);
    }
    if let Some(over) = &ask.over {
        dialog = dialog.set_parent(over);
    }
    let paths = |files: Vec<FilePath>| files.into_iter().filter_map(|file| file.into_path().ok()).collect();
    match ask.what {
        What::Folder => dialog.pick_folder(move |one| tell(paths(one.into_iter().collect()))),
        What::File => dialog.pick_file(move |one| tell(paths(one.into_iter().collect()))),
        What::Files => dialog.pick_files(move |all| tell(paths(all.unwrap_or_default()))),
        What::Save => dialog.save_file(move |one| tell(paths(one.into_iter().collect()))),
    }
}

#[cfg(windows)]
fn open(app: &AppHandle, ask: Ask, tell: Tell) {
    if ask.over.is_none() {
        aside::keep_clear(app);
    }
    plugins(app, ask, tell);
}

/// macOS: the plugin hangs its dialog on some window, and with none named that is the island's: a sheet across a window
/// nobody sees, with a grey field all around it. So it is asked for here, as a window of its own.
#[cfg(target_os = "macos")]
fn open(app: &AppHandle, ask: Ask, tell: Tell) {
    if ask.over.is_some() {
        return plugins(app, ask, tell);
    }
    // As the plugin does it, and not by `busy::on_main`, which is in the middle of a turn of tao's own loop: the system
    // may take a second to make the dialog, and more turns of that until it is there.
    dispatch2::DispatchQueue::main().exec_async(move || native::open(&ask, tell));
}

/// Linux: GTK's dialog is asked for here. The plugin lets a thread of its own turn GTK's loop from then on, for good,
/// beside the one all windows live on, and takes the size GTK gives the dialog: 822 points high, whatever the screen.
#[cfg(target_os = "linux")]
fn open(app: &AppHandle, ask: Ask, tell: Tell) {
    let asked = crate::busy::on_main(app, "picker::open", move || gtk3::open(ask, tell));
    if let Err(err) = asked {
        crate::log::line(format!("no dialog: {err}"));
    }
}

/// The size of a dialog that would be `size` large, on a screen with so much room: with its title bar and a little air
/// it is all there. Never below what it needs at the least; where that is more than there is, less than all of it shows.
#[cfg(any(target_os = "linux", test))]
fn fitting(size: (i32, i32), least: (i32, i32), room: (i32, i32)) -> (i32, i32) {
    /// Room left beside it, and above and below it, where a title bar has its place too.
    const AIR: (i32, i32) = (32, 72);
    let fit = |size: i32, least: i32, room: i32, air: i32| size.min(room - air).max(least.min(size));
    (fit(size.0, least.0, room.0, AIR.0), fit(size.1, least.1, room.1, AIR.1))
}

#[cfg(target_os = "linux")]
mod gtk3 {
    use std::cell::RefCell;
    use std::rc::Rc;

    use gtk::prelude::*;
    use gtk::{gdk, glib};

    use super::{Ask, Tell, What};

    pub fn open(ask: Ask, tell: Tell) {
        let action = match ask.what {
            What::Folder => gtk::FileChooserAction::SelectFolder,
            What::File | What::Files => gtk::FileChooserAction::Open,
            What::Save => gtk::FileChooserAction::Save,
        };
        let over = ask.over.as_ref().and_then(|over| over.gtk_window().ok());
        let there = windows();
        let dialog = gtk::FileChooserNative::new(Some(ask.title), over.as_ref(), action, None, None);
        dialog.set_select_multiple(ask.what == What::Files);
        dialog.set_do_overwrite_confirmation(true);
        if let Some(start) = &ask.start {
            dialog.set_current_folder(start);
        }
        if let Some(name) = &ask.name {
            dialog.set_current_name(name);
        }
        if let Some((called, ends)) = ask.kind {
            let filter = gtk::FileFilter::new();
            filter.set_name(Some(called));
            ends.iter().for_each(|end| filter.add_pattern(&format!("*.{end}")));
            dialog.add_filter(filter);
        }
        // It lives until it is answered: it has itself until then.
        let (it, tell) = (Rc::new(RefCell::new(None)), RefCell::new(Some(tell)));
        let own = it.clone();
        dialog.connect_response(move |dialog, answer| {
            let chosen = if answer == gtk::ResponseType::Accept { dialog.filenames() } else { Vec::new() };
            dialog.hide();
            if let Some(tell) = tell.borrow_mut().take() {
                tell(chosen);
            }
            // Not in the middle of its own signal.
            let it = own.borrow_mut().take();
            glib::idle_add_local_once(move || drop::<Option<gtk::FileChooserNative>>(it));
        });
        // The window behind it, which is there and not shown yet.
        for window in windows().into_iter().filter(|window| !there.contains(window)) {
            // The island and the mascot's bubble lie above every other window.
            window.set_keep_above(over.is_none());
            // GTK sizes it more than once until it is on the screen, and says so each time.
            if let Some(inside) = inside(window.upcast_ref()) {
                let window = window.downgrade();
                inside.connect_local("default-size-changed", true, move |_| {
                    window.upgrade().iter().for_each(fit);
                    None
                });
            }
        }
        dialog.show();
        it.replace(Some(dialog));
    }

    /// GTK's own dialogs, shown or not.
    fn windows() -> Vec<gtk::Window> {
        let all = gtk::Window::list_toplevels().into_iter().filter_map(|one| one.downcast::<gtk::Window>().ok());
        all.filter(gtk::Window::is::<gtk::FileChooserDialog>).collect()
    }

    /// What such a window is filled with.
    fn inside(widget: &gtk::Widget) -> Option<gtk::FileChooserWidget> {
        if let Some(it) = widget.downcast_ref::<gtk::FileChooserWidget>() {
            return Some(it.clone());
        }
        let mut found = None;
        if let Some(holds) = widget.downcast_ref::<gtk::Container>() {
            holds.forall(|one| found = found.take().or_else(|| inside(one)));
        }
        found
    }

    /// GTK has just given it a size, by its letters or as the last one was left, on whatever screen that was.
    fn fit(window: &gtk::Window) {
        let Some(room) = room(window) else { return };
        let (least, _) = window.preferred_size();
        let size = window.size();
        let to = super::fitting(size, (least.width, least.height), (room.width(), room.height()));
        // Even to the size it has: that is what is on the screen, and GTK may have asked for another since.
        window.resize(to.0, to.1);
    }

    /// What a panel leaves of the screen it comes up on: its parent's, or the one the mouse is on.
    fn room(window: &gtk::Window) -> Option<gdk::Rectangle> {
        let display = gtk::prelude::WidgetExt::display(window);
        let parents = window.transient_for().and_then(|parent| display.monitor_at_window(&parent.window()?));
        let monitor = parents.or_else(|| {
            let (_, x, y) = display.default_seat()?.pointer()?.position();
            display.monitor_at_point(x, y)
        });
        monitor.or_else(|| display.primary_monitor()).map(|monitor| monitor.workarea())
    }

    /// On a screen of its own (`xvfb-run -s "-screen 0 1366x768x24" cargo test --lib -- --ignored a_real_dialog`).
    #[test]
    #[ignore = "needs a display"]
    fn a_real_dialog_is_all_on_the_screen() {
        gtk::init().unwrap();
        let (tell, told) = std::sync::mpsc::channel();
        let ask = Ask { start: Some(crate::sys::home()), ..Ask::new("Choose a folder", What::Folder) };
        open(ask, Box::new(move |chosen| tell.send(chosen).unwrap()));
        let until = std::time::Instant::now() + std::time::Duration::from_secs(2);
        while std::time::Instant::now() < until {
            gtk::main_iteration_do(false);
        }
        let all = windows();
        let [window] = &all[..] else { panic!("{} dialogs", all.len()) };
        let room = room(window).unwrap();
        let (w, h) = window.size();
        assert!(w <= room.width() && h <= room.height() - 40, "{w}x{h} in {room:?}");
        window.close();
        while told.try_recv().is_err() {
            gtk::main_iteration_do(true);
        }
    }
}

#[cfg(target_os = "macos")]
mod native {
    use std::cell::Cell;
    use std::path::PathBuf;

    use block2::RcBlock;
    use objc2::rc::Retained;
    use objc2::MainThreadMarker;
    use objc2_app_kit::{
        NSApplication, NSApplicationActivationOptions, NSModalPanelWindowLevel, NSModalResponse, NSModalResponseOK,
        NSOpenPanel, NSRunningApplication, NSSavePanel, NSWorkspace,
    };
    use objc2_foundation::{NSArray, NSString, NSURL};

    use super::{Ask, Tell, What};

    pub fn open(ask: &Ask, tell: Tell) {
        let Some(main) = MainThreadMarker::new() else { return };
        let app = NSApplication::sharedApplication(main);
        let opens = (ask.what != What::Save).then(|| NSOpenPanel::openPanel(main));
        if let Some(panel) = &opens {
            panel.setCanChooseDirectories(ask.what == What::Folder);
            panel.setCanChooseFiles(ask.what != What::Folder);
            panel.setAllowsMultipleSelection(ask.what == What::Files);
        }
        // One that opens is one that saves, and more.
        let panel = opens.clone().map_or_else(|| NSSavePanel::savePanel(main), Retained::into_super);
        panel.setMessage(Some(&NSString::from_str(ask.title)));
        if let Some(start) = &ask.start {
            let start = NSString::from_str(&start.to_string_lossy());
            panel.setDirectoryURL(Some(&NSURL::fileURLWithPath_isDirectory(&start, true)));
        }
        if let Some(name) = &ask.name {
            panel.setNameFieldStringValue(&NSString::from_str(name));
        }
        if let Some((_, ends)) = ask.kind {
            let ends: Vec<_> = ends.iter().map(|end| NSString::from_str(end)).collect();
            #[allow(deprecated)] // What came for it wants the kinds of files by the system's own names.
            panel.setAllowedFileTypes(Some(&NSArray::from_retained_slice(&ends)));
        }
        // Nobi is no active app: a click on what floats leaves the one the user works in alone. This dialog takes the
        // keyboard, though, and that one gets it back.
        let (keys, me) = (app.keyWindow(), NSRunningApplication::currentApplication());
        let before = NSWorkspace::sharedWorkspace().frontmostApplication().filter(|one| *one != me);
        let (of, tell) = (panel.clone(), Cell::new(Some(tell)));
        let urls = move || opens.as_ref().map_or_else(|| of.URL().into_iter().collect(), |panel| panel.URLs().to_vec());
        let done = RcBlock::new(move |answer: NSModalResponse| {
            let Some(tell) = tell.take() else { return };
            let chosen = if answer == NSModalResponseOK { urls() } else { Vec::new() };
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
    use super::{clear_of, fitting};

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

    /// GTK's folder chooser wants 1096 by 822 and needs 590 by 326, whatever the screen.
    #[test]
    fn a_dialog_is_no_larger_than_the_screen() {
        let (wants, least) = ((1096, 822), (590, 326));
        let room = |w, h| fitting(wants, least, (w, h));
        // As it wants to be, where there is room.
        assert_eq!(room(1920, 1048), wants);
        assert_eq!(room(2560, 1408), wants);
        // Under a panel of 32 on small screens, and on larger ones seen from closer: 1366x768 at 125 %, 1280x720 at 150 %.
        assert_eq!(room(1366, 736), (1096, 664));
        assert_eq!(room(1280, 688), (1096, 616));
        assert_eq!(room(1093, 582), (1061, 510));
        assert_eq!(room(853, 448), (821, 376));
        for (w, h) in [(1366, 736), (1280, 688), (1280, 768), (1093, 582), (853, 448), (960, 508), (640, 398)] {
            let (a, b) = room(w, h);
            assert!(a <= w && b <= h - 37, "{w}x{h}: {a}x{b}, and its title bar");
        }
        // Never less than it can be drawn in, and one that is small already stays so.
        assert_eq!(room(500, 300), least);
        assert_eq!(fitting((400, 200), least, (1366, 736)), (400, 200));
    }
}
