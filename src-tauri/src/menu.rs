//! The menus of the mascot and of the island, as a right click brings them up. They are the system's, so they look
//! and work like every other one there, keyboard and screen reader included. What stands in one is plain data
//! (`Entry`), made for how things are at that moment.
//!
//! A menu stays open until something is chosen, and the systems wait for that inside the call that shows it. Called
//! from one of tao's own callbacks, that would hold back everything else the windows are told until then, a request
//! that needs the user included: so it is shown from outside of them.

use std::borrow::Cow;
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{AppHandle, Emitter, WebviewWindow};

pub use native::show;

pub enum Entry {
    Item(String, Cow<'static, str>),
    /// With a mark while it is on.
    Check(String, Cow<'static, str>, bool),
    More(Cow<'static, str>, Vec<Entry>),
    Line,
}

/// One of them is on the screen.
static OPEN: AtomicBool = AtomicBool::new(false);

/// Whose menu is open stays where it is: the mascot doesn't stroll away from under it.
pub fn is_open() -> bool {
    OPEN.load(Ordering::SeqCst)
}

/// The page it was asked from hears that it is there, and that it is gone.
fn opens(window: &WebviewWindow, open: bool) {
    OPEN.store(open, Ordering::SeqCst);
    let _ = window.emit_to(window.label(), "menu-open", open);
}

/// Something was chosen in a menu; false for one of the tray's items. Each menu's ids begin with its own word.
pub fn chosen(app: &AppHandle, id: &str) -> bool {
    crate::mascot_menu::chosen(app, id) || crate::island_menu::chosen(app, id)
}

/// Linux: a GTK menu, which needs nobody to wait for it.
#[cfg(target_os = "linux")]
mod native {
    use std::cell::RefCell;
    use std::time::{Duration, Instant};

    use gtk::gdk::{self, prelude::*};
    use gtk::glib::{self, translate::ToGlibPtr};
    use gtk::prelude::*;
    use tauri::{AppHandle, WebviewWindow};

    use super::{opens, Entry};
    use crate::let_go::{self, Button};
    use crate::x11::Conn;

    thread_local! {
        /// The menu on the screen: gone as soon as nobody holds it.
        static SHOWN: RefCell<Option<gtk::Menu>> = const { RefCell::new(None) };
    }

    /// So long the pointer is off a menu before that goes, in a Wayland session, and so long it may take to come.
    const LEFT: Duration = Duration::from_millis(700);
    const COMES: Duration = Duration::from_secs(8);

    /// The pointer is on the menu, or on one that has opened from it.
    fn is_on(menu: &gtk::Menu, at: Option<&gdk::Window>) -> bool {
        let Some(at) = at else { return false };
        if menu.window().is_some_and(|own| own.toplevel() == at.toplevel()) {
            return true;
        }
        let more = menu.children().into_iter().filter_map(|item| item.downcast::<gtk::MenuItem>().ok()?.submenu());
        more.filter_map(|more| more.downcast::<gtk::Menu>().ok()).any(|more| is_on(&more, Some(at)))
    }

    /// A Wayland session: a menu of an X11 program's hears of the pointer and the keys while they are at one of those, and
    /// of nothing else. A click beside it and Escape are for somebody else, so it would stand there until something in
    /// it was chosen. It goes by itself instead, once the pointer has left it. Where nobody says that it has, it goes
    /// once the pointer has been still on it for long.
    fn goes_by_itself(menu: &gtk::Menu, pointer: &gdk::Device) {
        let (menu, pointer, x11) = (menu.downgrade(), pointer.clone(), Conn::open());
        let (mut came, mut last) = (false, Instant::now());
        let (mut seen, mut moved) = ((0, 0), last);
        glib::timeout_add_local(Duration::from_millis(100), move || {
            let Some(menu) = menu.upgrade().filter(|_| super::is_open()) else { return glib::ControlFlow::Break };
            let (window, x, y) = pointer.window_at_position();
            let is_there = is_on(&menu, window.as_ref());
            if is_there {
                (came, last) = (true, Instant::now());
            }
            if (x, y) != seen {
                (seen, moved) = ((x, y), Instant::now());
            }
            let left = last.elapsed() > if came { LEFT } else { COMES };
            let lost = is_there && moved.elapsed() > COMES && x11.as_ref().is_some_and(Conn::loses_pointer);
            if left || lost {
                menu.popdown();
                return glib::ControlFlow::Break;
            }
            glib::ControlFlow::Continue
        });
    }

    fn made(app: &AppHandle, entries: Vec<Entry>) -> gtk::Menu {
        let menu = gtk::Menu::new();
        let answers = |item: &gtk::MenuItem, id: String| {
            let app = app.clone();
            item.connect_activate(move |_| {
                super::chosen(&app, &id);
            });
        };
        for entry in entries {
            let item: gtk::MenuItem = match entry {
                Entry::Line => gtk::SeparatorMenuItem::new().upcast(),
                Entry::Item(id, text) => {
                    let item = gtk::MenuItem::with_label(&text);
                    answers(&item, id);
                    item
                }
                Entry::Check(id, text, on) => {
                    let item = gtk::CheckMenuItem::with_label(&text);
                    // Before it answers: the mark is no choice.
                    item.set_active(on);
                    answers(item.upcast_ref(), id);
                    item.upcast()
                }
                Entry::More(text, entries) => {
                    let item = gtk::MenuItem::with_label(&text);
                    item.set_submenu(Some(&made(app, entries)));
                    item
                }
            };
            menu.append(&item);
        }
        menu
    }

    pub fn show(app: &AppHandle, window: &WebviewWindow, entries: Vec<Entry>) {
        let Some(root) = gdk::Screen::default().and_then(|screen| screen.root_window()) else { return };
        let Some(pointer) = root.display().default_seat().and_then(|seat| seat.pointer()) else { return };
        let menu = made(app, entries);
        menu.show_all();
        let (_, x, y) = pointer.position();
        // GTK wants to know the click a menu is for, or it goes away again when
        // the button is let go of.
        let mut click = gdk::Event::new(gdk::EventType::ButtonPress);
        click.set_device(Some(&pointer));
        let raw: *mut gdk::ffi::GdkEvent = click.to_glib_none().0;
        // SAFETY: `click` is a button event, made above and alive; GTK's event times are the monotonic clock's milliseconds.
        unsafe { (*raw).button.time = (glib::monotonic_time() / 1000) as u32 };
        let here = gdk::Rectangle::new(x, y, 0, 0);
        // Before the new one is there: it says that it is gone.
        if let Some(last) = SHOWN.with(RefCell::take) {
            last.popdown();
        }
        let its = window.clone();
        menu.connect_hide(move |_| opens(&its, false));
        menu.popup_at_rect(&root, &here, gdk::Gravity::NorthWest, gdk::Gravity::NorthWest, Some(&click));
        // It isn't there where something else holds the mouse.
        opens(window, menu.is_visible());
        let_go::tell(window, Button::Right);
        if crate::way::is_wayland() {
            goes_by_itself(&menu, &pointer);
        }
        SHOWN.with(|shown| shown.replace(Some(menu)));
    }
}

/// Windows and macOS: the menu as Tauri makes it.
#[cfg(not(target_os = "linux"))]
mod native {
    use tauri::menu::{CheckMenuItem, ContextMenu, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
    use tauri::{AppHandle, WebviewWindow, Wry};

    use super::{opens, Entry};
    use crate::log;

    fn fill(
        app: &AppHandle,
        entries: Vec<Entry>,
        add: &dyn Fn(&dyn IsMenuItem<Wry>) -> tauri::Result<()>,
    ) -> tauri::Result<()> {
        for entry in entries {
            match entry {
                Entry::Line => add(&PredefinedMenuItem::separator(app)?)?,
                Entry::Item(id, text) => add(&MenuItem::with_id(app, id, text, true, None::<&str>)?)?,
                Entry::Check(id, text, on) => add(&CheckMenuItem::with_id(app, id, text, true, on, None::<&str>)?)?,
                Entry::More(text, entries) => {
                    let more = Submenu::new(app, text, true)?;
                    fill(app, entries, &|item| more.append(item))?;
                    add(&more)?;
                }
            }
        }
        Ok(())
    }

    pub fn show(app: &AppHandle, window: &WebviewWindow, entries: Vec<Entry>) {
        let made = Menu::new(app).and_then(|menu| fill(app, entries, &|item| menu.append(item)).map(|()| menu));
        let menu = match made {
            Ok(menu) => menu,
            Err(err) => return log::line(format!("a menu: {err}")),
        };
        let window = window.clone();
        crate::busy::outside(move || {
            // Windows gives a menu's window the foreground; the one that had it gets it back.
            #[cfg(windows)]
            let before = crate::island::foreground();
            opens(&window, true);
            if let Err(err) = menu.popup(window.as_ref().window()) {
                log::line(format!("a menu: {err}"));
            }
            opens(&window, false);
            #[cfg(target_os = "macos")]
            crate::let_go::tell(&window, crate::let_go::Button::Right);
            #[cfg(windows)]
            if let Ok(hwnd) = window.hwnd() {
                crate::island::give_back(before, hwnd.0 as isize);
            }
        });
    }
}
