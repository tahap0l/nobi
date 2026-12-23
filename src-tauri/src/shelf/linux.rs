//! Linux: a drag of GTK's out of the island's window, under the icon the desktop has for that kind of file.

use std::cell::{Cell, RefCell};
use std::path::PathBuf;
use std::rc::Rc;

use gtk::gdk::{self, DragAction, EventType, ModifierType};
use gtk::glib::translate::{ToGlibPtr, ToGlibPtrMut};
use gtk::glib::{self, Propagation, SignalHandlerId};
use gtk::prelude::*;
use gtk::{gio, TargetList, Widget};
use tauri::WebviewWindow;

/// Returns at once: the drag goes on by itself. Without one, `over` is never called and is let go.
pub fn begin(win: &WebviewWindow, paths: &[PathBuf], over: impl FnOnce(bool) + 'static) {
    let Ok(window) = win.gtk_window() else { return };
    // Let go again already: a drag that begins now would hang on the mouse until the next click.
    if !mouse(window.upcast_ref()).is_some_and(|at| at.held) {
        return;
    }
    let uris: Vec<_> = paths.iter().filter_map(|path| glib::filename_to_uri(path, None).ok()).collect();
    let targets = TargetList::new(&[]);
    targets.add_uri_targets(0);
    let Some(drag) = window.drag_begin_with_coordinates(&targets, DragAction::COPY, 1, None, -1, -1) else { return };
    if let Some(first) = paths.first() {
        let kind = if first.is_dir() { "inode/directory".into() } else { gio::content_type_guess(Some(first), &[]).0 };
        drag.drag_set_icon_gicon(&gio::content_type_get_icon(&kind), 0, 0);
    }
    // They stay until the very end: whoever takes the files asks for them after the button was let go.
    let listens: Rc<RefCell<Vec<SignalHandlerId>>> = Rc::default();
    let taken = Rc::new(Cell::new(true));
    let gives = window.connect_drag_data_get(move |_, _, data, _, _| {
        data.set_uris(&uris.iter().map(|uri| uri.as_str()).collect::<Vec<_>>());
    });
    let nobody = taken.clone();
    let fails = window.connect_drag_failed(move |_, _, _| {
        nobody.set(false);
        Propagation::Proceed
    });
    let (all, over) = (listens.clone(), Cell::new(Some(over)));
    let ends = window.connect_drag_end(move |window, _| {
        all.take().into_iter().for_each(|one| window.disconnect(one));
        if let Some(over) = over.take() {
            over(taken.get());
        }
    });
    listens.borrow_mut().extend([gives, fails, ends]);
    let _ = win.with_webview(|page| let_go(page.inner().upcast_ref()));
}

struct Mouse {
    device: gdk::Device,
    over: gdk::Window,
    /// Within that window.
    at: (f64, f64),
    held: bool,
}

fn mouse(over: &Widget) -> Option<Mouse> {
    let device = over.display().default_seat()?.pointer()?;
    let over = over.window()?;
    let (_, x, y, state) = over.device_position_double(&device);
    Some(Mouse { device, over, at: (x, y), held: state.contains(ModifierType::BUTTON1_MASK) })
}

/// The page saw the button go down, and the mouse is the drag's from now on. Unless it hears that it was let go it
/// goes on with that press: it selects text along the way, and takes the next click for the end of this one.
fn let_go(page: &Widget) {
    let Some(mouse) = mouse(page) else { return };
    let mut up = gdk::Event::new(EventType::ButtonRelease);
    up.set_device(Some(&mouse.device));
    let (left, top) = (mouse.over.origin().1, mouse.over.origin().2);
    // SAFETY: made as a release just now, so it is one of a button, all its own. The window is counted once more,
    // which GDK takes off again with the event.
    unsafe {
        let up: *mut gdk::ffi::GdkEvent = up.to_glib_none_mut().0;
        let up = &mut *up.cast::<gdk::ffi::GdkEventButton>();
        up.window = mouse.over.to_glib_full();
        (up.x, up.y) = mouse.at;
        (up.x_root, up.y_root) = (up.x + f64::from(left), up.y + f64::from(top));
        (up.button, up.state) = (1, gdk::ffi::GDK_BUTTON1_MASK);
    }
    page.event(&up);
}
