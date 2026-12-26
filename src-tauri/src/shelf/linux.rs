//! Linux: a drag of GTK's out of the island's window, under the icon the desktop has for that kind of file.

use std::cell::{Cell, RefCell};
use std::path::PathBuf;
use std::rc::Rc;

use gtk::gdk::{DragAction, ModifierType};
use gtk::glib::{self, Propagation, SignalHandlerId};
use gtk::prelude::*;
use gtk::{gio, TargetList, Widget};
use tauri::WebviewWindow;

use crate::let_go::{self, Button};

/// Returns at once: the drag goes on by itself. Without one, `over` is never called and is let go.
pub fn begin(win: &WebviewWindow, paths: &[PathBuf], over: impl FnOnce(bool) + 'static) {
    let Ok(window) = win.gtk_window() else { return };
    // Let go again already: a drag that begins now would hang on the mouse until the next click.
    if is_held(window.upcast_ref()) != Some(true) {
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
    let_go::tell(win, Button::Left);
}

/// Its first button is down.
fn is_held(over: &Widget) -> Option<bool> {
    let mouse = over.display().default_seat()?.pointer()?;
    Some(over.window()?.device_position(&mouse).3.contains(ModifierType::BUTTON1_MASK))
}
