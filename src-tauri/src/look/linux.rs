//! Linux. On X11 the server hands out the pixels of the screen. On Wayland no program sees what another one
//! shows: there the desktop takes the picture itself, once the user has allowed it, and hands over a file (the
//! screenshot portal).

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant, SystemTime};

use dbus::arg::{prop_cast, PropMap, Variant};
use dbus::blocking::Connection;
use dbus::message::MatchRule;
use tauri::{AppHandle, WebviewWindow};
use x11rb::connection::Connection as _;
use x11rb::errors::ReplyError;
use x11rb::protocol::shape::{ConnectionExt as _, SK, SO};
use x11rb::protocol::xproto::{ClipOrdering, ConnectionExt as _, ImageFormat, ImageOrder, Rectangle, Screen, Window};
use x11rb::rust_connection::RustConnection;
use x11rb::wrapper::ConnectionExt as _;

use super::{Door, Image, Pixels, Trouble};
use crate::buddy::Area;
use crate::x11::{self, Shape};
use crate::{log, talk};

/// A compositor shows what lies behind a window with its next frame or two; without one the program there has
/// to draw it anew.
const BEHIND: Duration = Duration::from_millis(100);
const DRAWN_ANEW: Duration = Duration::from_millis(220);
/// How long the user may think about the desktop's question …
const ANSWERED_BY: Duration = Duration::from_secs(60);
/// … and how long Nobi's windows stay out of sight for it. After that there is a question to be read.
const OUT_OF_SIGHT: Duration = Duration::from_millis(2_500);
/// Where the bubble has to have the keyboard, it has it by then: its page may have to be made first, for which
/// it is given five seconds (`talk`).
const KEYBOARD_BY: Duration = Duration::from_secs(8);

pub fn on_wayland() -> bool {
    std::env::var_os("WAYLAND_DISPLAY").is_some()
}

fn window_of(win: &WebviewWindow) -> Option<Window> {
    x11::own_window(&win.title().ok()?).and_then(|id| Window::try_from(id).ok())
}

/// GNOME asks the user only on behalf of the window that has the keyboard: the bubble first, then. The island's page has
/// asked for it by itself before it wants a picture.
pub fn with_the_keyboard(app: &AppHandle, door: Door) {
    let on_the_island = matches!(door, Door::Session(_));
    if !on_the_island && !talk::is_open() {
        talk::say(app, "ask", "");
    }
    let until = Instant::now() + KEYBOARD_BY;
    while Instant::now() < until {
        let own = match on_the_island {
            true => crate::island::window(app),
            false => talk::window(app).filter(|_| talk::is_open()),
        };
        let own = own.and_then(|win| window_of(&win));
        if own.is_some_and(|own| x11::focus_within(own.into())) {
            return;
        }
        std::thread::sleep(Duration::from_millis(80));
    }
}

pub fn take(ours: &[WebviewWindow], of: &Area) -> Result<Image, Trouble> {
    let x = x11rb::connect(None).ok();
    let windows: Vec<Window> = ours.iter().filter_map(window_of).collect();
    if on_wayland() {
        let bubble = ours.iter().find(|win| win.label() == talk::LABEL).and_then(window_of);
        let asks = windows.iter().copied().find(|own| x11::focus_within((*own).into())).or(bubble);
        let unseen = x.map(|(x, _)| Unseen::new(x, windows));
        std::thread::sleep(BEHIND);
        return by_the_desktop(asks, unseen).map(Image::File);
    }
    let (x, screen) = x.ok_or(Trouble::Failed)?;
    let unseen = Unseen::new(x, windows);
    std::thread::sleep(if x11::compositing().unwrap_or(true) { BEHIND } else { DRAWN_ANEW });
    let screen = unseen.x.setup().roots.get(screen).ok_or(Trouble::Failed)?;
    pixels(&unseen.x, screen, of).map(Image::Pixels).ok_or(Trouble::Failed)
}

/// What is on the screen there just now, Nobi's own windows and all. None on Wayland, where nobody may look.
pub fn glance(of: &Area) -> Option<Pixels> {
    if on_wayland() {
        return None;
    }
    let (x, screen) = x11rb::connect(None).ok()?;
    pixels(&x, x.setup().roots.get(screen)?, of)
}

/// Nobi's windows cut down to next to nothing, so that what lies behind them shows. They keep their place and the
/// keyboard, and no window manager plays them out and in again, as it would if they were hidden. Dropped, each
/// has its shape back.
struct Unseen {
    x: RustConnection,
    windows: Vec<Window>,
}

impl Unseen {
    fn new(x: RustConnection, ours: Vec<Window>) -> Unseen {
        let mut unseen = Unseen { x, windows: Vec::new() };
        for window in ours {
            if x11::hold_shape(window.into(), || unseen.shape(window)).is_ok() {
                unseen.windows.push(window);
                // A pixel in its corner, which is empty: a window without any shape is taken for a whole one.
                unseen.cut(window, Some(vec![(0, 0, 1, 1)]));
            }
        }
        let _ = unseen.x.sync();
        unseen
    }

    fn shape(&self, window: Window) -> Result<Shape, ReplyError> {
        if !self.x.shape_query_extents(window)?.reply()?.bounding_shaped {
            return Ok(None);
        }
        let all = self.x.shape_get_rectangles(window, SK::BOUNDING)?.reply()?.rectangles;
        Ok(Some(all.iter().map(|r| (r.x.into(), r.y.into(), r.width.into(), r.height.into())).collect()))
    }

    fn cut(&self, window: Window, to: Shape) {
        let _ = match to {
            None => self.x.shape_mask(SO::SET, SK::BOUNDING, window, 0, 0, x11rb::NONE),
            Some(rects) => {
                let rect = |&(x, y, w, h): &(i32, i32, u32, u32)| Rectangle {
                    x: x as i16,
                    y: y as i16,
                    width: w as u16,
                    height: h as u16,
                };
                let rects: Vec<Rectangle> = rects.iter().map(rect).collect();
                self.x.shape_rectangles(SO::SET, SK::BOUNDING, ClipOrdering::UNSORTED, window, 0, 0, &rects)
            }
        };
    }
}

impl Drop for Unseen {
    fn drop(&mut self) {
        for &window in &self.windows {
            x11::release_shape(window.into(), |shape| self.cut(window, shape));
        }
        let _ = self.x.sync();
    }
}

/// What is on the screen there.
fn pixels(x: &RustConnection, screen: &Screen, of: &Area) -> Option<Pixels> {
    // No further than the screen goes, or the server says no to all of it.
    let (left, top) = (of.x.max(0.0), of.y.max(0.0));
    let right = (of.x + of.w).min(f64::from(screen.width_in_pixels));
    let low = (of.y + of.h).min(f64::from(screen.height_in_pixels));
    if right - left < 1.0 || low - top < 1.0 {
        return None;
    }
    let (wide, tall) = ((right - left) as u16, (low - top) as u16);
    let asked = x.get_image(ImageFormat::Z_PIXMAP, screen.root, left as i16, top as i16, wide, tall, !0).ok()?;
    let image = asked.reply().ok()?;
    let setup = x.setup();
    let bits = setup.pixmap_formats.iter().find(|f| f.depth == image.depth)?.bits_per_pixel;
    let visual = screen.allowed_depths.iter().flat_map(|d| &d.visuals).find(|v| v.visual_id == image.visual)?;
    if bits != 32 || setup.image_byte_order != ImageOrder::LSB_FIRST {
        return None;
    }
    let bytes = blue_first(image.data, [visual.blue_mask, visual.green_mask, visual.red_mask]);
    Pixels::new(wide.into(), tall.into(), bytes)
}

/// Each pixel's blue, green and red in a byte of their own: most screens have them so, one with a billion colours
/// has ten bits for each.
fn blue_first(mut data: Vec<u8>, masks: [u32; 3]) -> Vec<u8> {
    if masks == [0xff, 0xff00, 0xff_0000] {
        return data;
    }
    for pixel in data.as_chunks_mut::<4>().0 {
        let all = u32::from_le_bytes(*pixel);
        for (byte, mask) in pixel.iter_mut().zip(masks) {
            let most = u64::from(mask >> mask.trailing_zeros().min(31));
            let part = u64::from((all & mask) >> mask.trailing_zeros().min(31));
            *byte = (part * 255).checked_div(most).unwrap_or(0) as u8;
        }
    }
    data
}

// ── By the desktop ───────────────────────────────────────────────────────────

/// What the desktop answered: how it went (0: well), and where the picture lies.
type Answer = (u32, String);

fn by_the_desktop(asks: Option<Window>, unseen: Option<Unseen>) -> Result<Vec<u8>, Trouble> {
    let refused = |err: dbus::Error| {
        log::line(format!("look: the desktop gives no picture: {err}"));
        Trouble::Refused
    };
    let bus = Connection::new_session().map_err(refused)?;
    let answer: Arc<Mutex<Option<Answer>>> = Arc::default();
    let heard = answer.clone();
    // Listened for before it is asked: the answer may be quicker than the word that it was. Only this
    // connection's own question is answered on it.
    let answers = MatchRule::new_signal("org.freedesktop.portal.Request", "Response");
    bus.add_match(answers, move |(code, results): (u32, PropMap), _, _| {
        let file = prop_cast::<String>(&results, "uri").cloned().unwrap_or_default();
        *heard.lock().unwrap_or_else(PoisonError::into_inner) = Some((code, file));
        false
    })
    .map_err(refused)?;
    let portal =
        bus.with_proxy("org.freedesktop.portal.Desktop", "/org/freedesktop/portal/desktop", Duration::from_secs(5));
    let mut options = PropMap::new();
    options.insert("interactive".into(), Variant(Box::new(false)));
    let window = asks.map_or_else(String::new, |id| format!("x11:{id:x}"));
    let begun = (Instant::now(), SystemTime::now());
    let asked: Result<(dbus::Path<'static>,), dbus::Error> =
        portal.method_call("org.freedesktop.portal.Screenshot", "Screenshot", (window, options));
    asked.map_err(refused)?;
    let mut unseen = unseen;
    let (code, file) = loop {
        if let Some(answer) = answer.lock().unwrap_or_else(PoisonError::into_inner).take() {
            break answer;
        }
        if begun.0.elapsed() > OUT_OF_SIGHT {
            unseen = None;
        }
        if begun.0.elapsed() > ANSWERED_BY || bus.process(Duration::from_millis(100)).is_err() {
            return Err(Trouble::Refused);
        }
    };
    drop(unseen);
    if code != 0 {
        log::line(format!("look: the desktop gives no picture (answer {code})"));
        return Err(Trouble::Refused);
    }
    let file = place_of(&file).ok_or(Trouble::Failed)?;
    fetch(&file, begun.1).ok_or(Trouble::Failed)
}

/// The path in a `file://` address.
fn place_of(address: &str) -> Option<PathBuf> {
    reqwest::Url::parse(address).ok()?.to_file_path().ok()
}

/// The picture out of its file, which goes: GNOME leaves it among the user's own pictures, who never asked for
/// it. One that was there before is somebody else's, and stays.
fn fetch(file: &Path, asked: SystemTime) -> Option<Vec<u8>> {
    let about = std::fs::symlink_metadata(file).ok()?;
    if !about.is_file() || about.len() > 200_000_000 {
        return None;
    }
    let bytes = std::fs::read(file).ok()?;
    // Some file systems keep time in steps of two seconds.
    let new = about.modified().is_ok_and(|at| at + Duration::from_secs(2) >= asked);
    let picture = bytes.starts_with(b"\x89PNG") || bytes.starts_with(b"\xff\xd8");
    if new && picture {
        let _ = std::fs::remove_file(file);
    }
    picture.then_some(bytes)
}

/// How wide and tall a PNG says it is.
pub fn size_of(file: &[u8]) -> Option<(usize, usize)> {
    let head = file.get(..24).filter(|head| head.starts_with(b"\x89PNG"))?;
    let number = |at: usize| u32::from_be_bytes([head[at], head[at + 1], head[at + 2], head[at + 3]]) as usize;
    Some((number(16), number(20))).filter(|&(wide, tall)| wide > 0 && tall > 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_screen_with_a_billion_colours_is_read_as_well() {
        let usual = vec![1, 2, 3, 0];
        assert_eq!(blue_first(usual.clone(), [0xff, 0xff00, 0xff_0000]), usual);
        let deep = |red: u32, green: u32, blue: u32| (red << 20 | green << 10 | blue).to_le_bytes().to_vec();
        let masks = [0x3ff, 0x3ff << 10, 0x3ff << 20];
        assert_eq!(blue_first(deep(1023, 0, 512), masks)[..3], [127, 0, 255]);
        assert_eq!(blue_first(vec![9; 4], [0; 3])[..3], [0, 0, 0], "no colours, no crash");
    }

    #[test]
    fn the_picture_is_fetched_from_where_the_desktop_put_it() {
        let place = |address| place_of(address).map(|p| p.to_string_lossy().into_owned());
        let gnome = "file:///home/ay%C5%9Fe/Resimler/Screenshot%20from%202026-12-23.png";
        assert_eq!(place(gnome).as_deref(), Some("/home/ayşe/Resimler/Screenshot from 2026-12-23.png"));
        for none in ["", "https://example.com/a.png", "/tmp/a.png", "file://elsewhere/a.png"] {
            assert_eq!(place(none), None, "{none}");
        }
    }

    #[test]
    fn a_png_says_how_large_it_is() {
        let head = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\x07\x80\0\0\x04\x38\x08\x06";
        assert_eq!(size_of(head), Some((1920, 1080)));
        assert_eq!((size_of(&head[..20]), size_of(b"\xff\xd8 and so on, longer than that")), (None, None));
    }

    #[test]
    fn it_leaves_no_picture_behind_and_takes_nobody_elses() {
        let dir = std::env::temp_dir().join(format!("nobi-look-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = |name: &str, holds: &[u8]| {
            let path = dir.join(name);
            std::fs::write(&path, holds).unwrap();
            path
        };
        let now = SystemTime::now();
        let new = file("new.png", b"\x89PNG and so on");
        assert_eq!(fetch(&new, now).as_deref(), Some(&b"\x89PNG and so on"[..]));
        assert!(!new.exists());

        let old = file("old.png", b"\x89PNG of last summer");
        assert!(fetch(&old, now + Duration::from_secs(60)).is_some());
        assert!(old.exists(), "it was there before anybody asked");

        let letter = file("letter.txt", b"Dear Ada");
        assert_eq!(fetch(&letter, now), None);
        assert!(letter.exists());
        let link = dir.join("link.png");
        std::os::unix::fs::symlink(&old, &link).unwrap();
        assert_eq!(fetch(&link, now), None);
        assert!(old.exists() && std::fs::symlink_metadata(&link).is_ok());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    /// `xvfb-run -s "-noreset -screen 0 640x480x24" cargo test … -- --ignored look::`: without that word the display
    /// starts anew between two tests, and may turn the second one away.
    #[test]
    #[ignore = "looks at the screen of this X display"]
    fn the_screen_itself() {
        let (x, n) = x11rb::connect(None).unwrap();
        let screen = &x.setup().roots[n];
        let (w, h) = (f64::from(screen.width_in_pixels), f64::from(screen.height_in_pixels));
        let whole = pixels(&x, screen, &Area { x: 0.0, y: 0.0, w, h, scale: 1.0 }).expect("a picture");
        assert_eq!((whole.wide as f64, whole.tall as f64), (w, h));
        let over = pixels(&x, screen, &Area { x: w - 10.0, y: -5.0, w: 100.0, h: 25.0, scale: 1.0 }).expect("a part");
        assert_eq!((over.wide, over.tall), (10, 20), "no more than there is");
        assert!(pixels(&x, screen, &Area { x: w, y: 0.0, w: 10.0, h: 10.0, scale: 1.0 }).is_none());
    }

    /// A window of 60 × 40 all red, cut to its left third, which is out of sight for a picture.
    #[test]
    #[ignore = "puts a window on the screen of this X display"]
    fn a_window_out_of_sight_comes_back_in_the_shape_it_is_to_have() {
        use x11rb::protocol::xproto::{CreateWindowAux, WindowClass};
        let (x, n) = x11rb::connect(None).unwrap();
        let screen = x.setup().roots[n].clone();
        let window = x.generate_id().unwrap();
        // Placed by itself: no window manager puts it elsewhere.
        let red = CreateWindowAux::new().background_pixel(0xff_0000).override_redirect(1);
        x.create_window(0, window, screen.root, 100, 100, 60, 40, 0, WindowClass::INPUT_OUTPUT, 0, &red).unwrap();
        x.map_window(window).unwrap();
        x.sync().unwrap();
        let place = Area { x: 100.0, y: 100.0, w: 60.0, h: 40.0, scale: 1.0 };
        let red_pixels = || {
            std::thread::sleep(DRAWN_ANEW);
            let seen = pixels(&x, &screen, &place).expect("a picture");
            seen.bytes.as_chunks::<4>().0.iter().filter(|pixel| pixel[..3] == [0, 0, 255]).count()
        };
        let unseen = || Unseen::new(x11rb::connect(None).unwrap().0, vec![window]);
        assert_eq!(red_pixels(), 60 * 40);
        let away = unseen();
        assert!(red_pixels() <= 1);
        drop(away);
        assert_eq!(red_pixels(), 60 * 40, "whole, as it was");

        assert!(x11::set_shape(window.into(), Some((0, 0, 20, 40))));
        let away = unseen();
        assert!(red_pixels() <= 1);
        drop(away);
        assert_eq!(red_pixels(), 20 * 40, "cut, as it was");

        let away = unseen();
        assert!(x11::set_shape(window.into(), Some((30, 0, 30, 20))));
        assert!(red_pixels() <= 1, "what it is given meanwhile waits");
        drop(away);
        assert_eq!(red_pixels(), 30 * 20);
    }
}
