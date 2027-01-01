//! "Look at my screen": a picture of one display as it is at that moment, for a question about it.
//!
//! It is taken when the user presses for it, or sets the mascot down on what is meant (`stoop.rs`), and never by itself.
//! The mascot's bubble shows what was taken
//! (`src/talk/look.ts`); there the user marks the part that is meant, and asks. Nothing is sent before that.
//! One that was asked for on a session's page is shown there in the same way (`src/ui/picture.ts`), and goes with the
//! message that is written to its agent (`enclosed.rs`).
//! The picture stays in memory: here until the page has fetched it, there until it is put away. Until then it is
//! remembered here where it was taken and what stood out in it (`same`): an answer may say where something is in it
//! (`point`), and that is on the screen only as long as the screen is still that one.
//!
//! The mascot, its bubble and the island are not in it: what the user asks about lies behind them.

use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::ipc::Response;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use self::same::{Marks, Part};
use crate::buddy::{self, Area, Pair};
use crate::later::Later;
use crate::presence::Display;
use crate::{island, log, point, stand, talk};

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "linux")]
use linux as here;
#[cfg(target_os = "macos")]
mod mac;
#[cfg(target_os = "macos")]
use mac as here;
#[cfg(windows)]
mod win;
#[cfg(windows)]
use win as here;
mod same;

/// The windows that are left out: those that float above everything else.
const OURS: [&str; 4] = [island::WINDOW_LABEL, buddy::LABEL, talk::LABEL, point::LABEL];
/// A menu fades away once something is chosen in it.
const MENU_GOES: Duration = Duration::from_millis(300);
/// A display with more pixels than that a side shows everything twice as large as it need be.
const MOST: usize = 4096;

/// Where the user asked for it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Door {
    /// The shortcut: the mouse is on what is meant, as likely as not.
    Key,
    /// The mascot's menu.
    Menu,
    /// The bubble. A number: that display, to look at it again or at another one.
    Page(Option<usize>),
    /// The mascot has been set down on this piece of the screen.
    Over(Rect),
    /// The box on a session's page: the display the island is on, or that one.
    Session(Option<usize>),
}

/// Why there is no picture.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Trouble {
    /// macOS: the user hasn't allowed it, or macOS has forgotten that with an update.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    Permission,
    /// Wayland: the desktop has asked the user, who said no; or it knows no way to ask.
    #[cfg_attr(not(target_os = "linux"), allow(dead_code))]
    Refused,
    Failed,
}

/// The pixels of a picture in rows from the top: blue, green, red, and a byte that says nothing.
pub struct Pixels {
    wide: usize,
    tall: usize,
    bytes: Vec<u8>,
}

/// What each system's own file gives.
pub enum Image {
    Pixels(Pixels),
    /// All displays in one picture, in the form of a file: so the desktops hand it over on Wayland.
    #[cfg(target_os = "linux")]
    File(Vec<u8>),
}

impl Pixels {
    /// None when there aren't as many bytes as that takes.
    pub fn new(wide: usize, tall: usize, bytes: Vec<u8>) -> Option<Pixels> {
        (wide > 0 && tall > 0 && bytes.len() == wide * tall * 4).then_some(Pixels { wide, tall, bytes })
    }

    /// Halved for as long as a side is longer than `most`, and there is something to halve. None: it is small enough.
    fn at_most(&self, most: usize) -> Option<Pixels> {
        (self.wide.max(self.tall) > most && self.wide.min(self.tall) > 1).then(|| {
            let half = self.halved();
            half.at_most(most).unwrap_or(half)
        })
    }

    /// Half as wide and half as tall: each pixel is the middle of four.
    fn halved(&self) -> Pixels {
        let (wide, tall) = (self.wide / 2, self.tall / 2);
        let row = self.wide * 4;
        let mut bytes = Vec::with_capacity(wide * tall * 4);
        for y in 0..tall {
            let two = &self.bytes[2 * y * row..(2 * y + 2) * row];
            for x in 0..wide {
                let at = |byte: usize| u16::from(two[8 * x + byte]);
                bytes.extend((0..4).map(|c| ((at(c) + at(c + 4) + at(row + c) + at(row + c + 4)) / 4) as u8));
            }
        }
        Pixels { wide, tall, bytes }
    }

    /// As a file that any page can show (BMP: 24 bits, the lowest row first). Nothing is pressed together: it
    /// only goes from here to the page, and making it small would take longer than handing it over.
    fn file(&self) -> Vec<u8> {
        const HEAD: usize = 54;
        let row = (self.wide * 3).next_multiple_of(4);
        let (wide, tall, pixels) = (self.wide as u32, self.tall as u32, (row * self.tall) as u32);
        let mut out = vec![0; HEAD + row * self.tall];
        let (head, rows) = out.split_at_mut(HEAD);
        head[..2].copy_from_slice(b"BM");
        // Its size, nothing, where the pixels begin; then the size of what follows, the picture's, its one plane and
        // the bits of a pixel, not pressed together, the pixels' size, and nothing else to say.
        let says = [HEAD as u32 + pixels, 0, HEAD as u32, 40, wide, tall, 1 | 24 << 16, 0, pixels, 0, 0, 0, 0];
        for (to, n) in head[2..].as_chunks_mut::<4>().0.iter_mut().zip(says) {
            *to = n.to_le_bytes();
        }
        for (line, to) in self.bytes.chunks_exact(self.wide * 4).rev().zip(rows.chunks_exact_mut(row)) {
            for (pixel, to) in line.as_chunks::<4>().0.iter().zip(to.as_chunks_mut::<3>().0) {
                to.copy_from_slice(&pixel[..3]);
            }
        }
        out
    }
}

/// What the page is told: that a picture waits for it (`look_picture`), or why there is none.
#[derive(Clone, Debug, PartialEq, Serialize)]
struct News {
    id: u32,
    trouble: Option<Trouble>,
    /// How large it is, in pixels: the page makes room for it before it comes.
    size: (usize, usize),
    /// Which of so many displays it is.
    display: usize,
    displays: usize,
    /// Where the mouse was, in parts of the picture's width and height.
    pointer: Option<Pair>,
    /// What an answer says of a place in it can be shown on the screen (`point`).
    points: bool,
    /// What the mascot was set down on: marked from the first.
    #[serde(skip_serializing_if = "Option::is_none")]
    part: Option<Piece>,
}

/// A piece of the picture, in parts of its width and height.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
struct Piece {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

impl Piece {
    /// What `on` shows of a rectangle on the screen. None: nothing, or nobody could tell what.
    fn of(on: &Area, (x, y, w, h): Rect) -> Option<Piece> {
        let (left, top) = (x.max(on.x), y.max(on.y));
        let (wide, tall) = ((x + w).min(on.x + on.w) - left, (y + h).min(on.y + on.h) - top);
        let piece = Piece { x: (left - on.x) / on.w, y: (top - on.y) / on.h, w: wide / on.w, h: tall / on.h };
        (wide > 1.0 && tall > 1.0).then_some(piece)
    }
}

/// One at a time. Let go of when it is over, however that comes.
static BUSY: AtomicBool = AtomicBool::new(false);
struct Busy;
impl Drop for Busy {
    fn drop(&mut self) {
        BUSY.store(false, Ordering::SeqCst);
    }
}

/// The picture that waits for the page, by its number.
static TAKEN: Mutex<Option<(u32, Vec<u8>)>> = Mutex::new(None);
static COUNT: AtomicU32 = AtomicU32::new(0);
/// A page that hasn't fetched it by then never will.
static FORGET: Later = Later::new("look-forget", Duration::from_secs(60), |_| {
    taken().take();
});

fn taken() -> std::sync::MutexGuard<'static, Option<(u32, Vec<u8>)>> {
    TAKEN.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The last picture's number, the display it shows, and what stood out in it. None where a window can't be put to a place
/// in it, or nobody could look again: on Wayland.
struct Kept {
    id: u32,
    on: Area,
    marks: Marks,
}
static KEPT: Mutex<Option<Kept>> = Mutex::new(None);

fn kept() -> std::sync::MutexGuard<'static, Option<Kept>> {
    KEPT.lock().unwrap_or_else(PoisonError::into_inner)
}

/// A rectangle on the screen: x, y, width, height, in the unit of `buddy::Area`.
pub type Rect = (f64, f64, f64, f64);

/// The display that the picture `id` shows. None: it isn't the last one, or it has been put away.
pub fn display_of(id: u32) -> Option<Area> {
    kept().as_ref().filter(|kept| kept.id == id).map(|kept| kept.on)
}

/// Those of `OURS` that are there.
fn floating(app: &AppHandle) -> Vec<WebviewWindow> {
    let windows = OURS.into_iter().filter_map(|label| app.get_webview_window(label));
    windows.filter(|win| win.is_visible().unwrap_or(false)).collect()
}

/// Whether the screen shows on `part` what the picture `id` shows there, but for what is `covered` by windows of Nobi's.
/// None: nobody can look.
pub fn is_still(id: u32, part: Rect, covered: &[Rect]) -> Option<bool> {
    still(id, part, covered, here::glance)
}

/// The same behind Nobi's own windows, which are out of sight for that moment.
pub fn is_still_behind(app: &AppHandle, id: u32, part: Rect) -> Option<bool> {
    still(id, part, &[], |of| match here::take(&floating(app), of) {
        Ok(Image::Pixels(now)) => Some(now),
        _ => None,
    })
}

fn still(id: u32, part: Rect, covered: &[Rect], look: impl FnOnce(&Area) -> Option<Pixels>) -> Option<bool> {
    let on = display_of(id)?;
    // Whole units, and no further than the display goes.
    let (left, top) = (part.0.max(on.x).floor(), part.1.max(on.y).floor());
    let (right, low) = ((part.0 + part.2).min(on.x + on.w).ceil(), (part.1 + part.3).min(on.y + on.h).ceil());
    let of = Area { x: left, y: top, w: right - left, h: low - top, scale: on.scale };
    let now = look(&of)?;
    let kept = kept();
    let kept = kept.as_ref().filter(|kept| kept.id == id)?;
    // So many of its pixels are one unit: two where a Mac counts in points.
    let k = kept.marks.wide() as f64 / on.w;
    if now.wide != (of.w * k).round() as usize || now.tall != (of.h * k).round() as usize {
        return None;
    }
    let pixel = |v: f64, from: f64| ((v - from) * k).round().max(0.0) as usize;
    let over = |&(x, y, w, h): &Rect| -> Part {
        let (x0, y0) = (pixel(x, left), pixel(y, top));
        (x0, y0, pixel(x + w, left) - x0, pixel(y + h, top) - y0)
    };
    let covered: Vec<Part> = covered.iter().map(over).collect();
    // Where nothing stands out, and nothing did, it is as it was.
    Some(kept.marks.stay((pixel(left, on.x), pixel(top, on.y)), &now, &covered).unwrap_or(true))
}

/// The display the mouse is on; the first where nobody knows.
fn display_at(displays: &[Display], pointer: Option<Pair>) -> usize {
    let on = |d: &Display| pointer.is_some_and(|at| within(d, at).is_some());
    displays.iter().position(on).unwrap_or(0)
}

/// Where on it that is, in parts of its width and height; None beside it.
fn within(display: &Display, (x, y): Pair) -> Option<Pair> {
    let a = display.whole;
    let at = ((x - a.x) / a.w, (y - a.y) / a.h);
    ((0.0..1.0).contains(&at.0) && (0.0..1.0).contains(&at.1)).then_some(at)
}

/// Where the mascot, its bubble and the island are, as far as they are there.
fn ours(app: &AppHandle) -> [Option<(f64, f64, f64, f64)>; 3] {
    let mascot = stand::mascot().filter(|_| crate::presence::is_out());
    [mascot.map(|(at, size)| (at.0, at.1, size.0, size.1)), talk::shown(), crate::stroll::island(app)]
}

/// The mouse says what is meant only with the shortcut, and only beside Nobi's own windows: on them it points
/// at nothing that is in the picture, and with the other ways in it is on Nobi, or on its way from there.
fn points(at: Pair, door: Door, ours: &[Option<(f64, f64, f64, f64)>]) -> bool {
    let on = |&(x, y, w, h): &(f64, f64, f64, f64)| at.0 >= x && at.0 < x + w && at.1 >= y && at.1 < y + h;
    door == Door::Key && !ours.iter().flatten().any(on)
}

/// Takes the picture and opens the bubble with it. Returns at once; false: one is being taken already.
pub fn now(app: &AppHandle, door: Door) -> bool {
    if BUSY.swap(true, Ordering::SeqCst) {
        return false;
    }
    let (app, busy) = (app.clone(), Busy);
    let looks = std::thread::Builder::new().name("look".into()).spawn(move || {
        let _busy = busy;
        let (news, of) = look(&app, door);
        if matches!(door, Door::Session(_)) {
            // It goes to somebody who says nothing of places in it: nothing of the screen is remembered for it.
            let _ = app.emit_to(island::WINDOW_LABEL, "session-look", &news);
            return;
        }
        if let Ok(about) = serde_json::to_string(&news) {
            talk::say(&app, "look", &about);
        }
        // The page is on its way with it: nobody waits for this.
        *kept() = of.map(|(on, pixels)| Kept { id: news.id, on, marks: Marks::of(&pixels) });
    });
    looks.is_ok()
}

/// What the page is told, and the pixels it was made of with the display they show.
fn look(app: &AppHandle, door: Door) -> (News, Option<(Area, Pixels)>) {
    let begun = Instant::now();
    let (mouse, displays) = (island::pointer_now(app), buddy::displays(app));
    let display = match door {
        Door::Page(Some(n)) | Door::Session(Some(n)) if n < displays.len() => n,
        Door::Over((x, y, w, h)) => display_at(&displays, Some((x + w / 2.0, y + h / 2.0))),
        _ => display_at(&displays, mouse),
    };
    let mouse = mouse.filter(|&at| points(at, door, &ours(app)));
    let mut news = News {
        id: 0,
        trouble: Some(Trouble::Failed),
        size: (0, 0),
        display,
        displays: displays.len().max(1),
        pointer: None,
        points: false,
        part: None,
    };
    let Some(on) = displays.get(display) else { return (news, None) };
    if door == Door::Menu {
        std::thread::sleep(MENU_GOES);
    }
    #[cfg(target_os = "linux")]
    if linux::on_wayland() {
        linux::with_the_keyboard(app, door);
    }
    point::out_of_sight(app);
    let (file, of) = match here::take(&floating(app), &on.whole) {
        Ok(Image::Pixels(pixels)) => {
            let small = pixels.at_most(MOST);
            let shown = small.as_ref().unwrap_or(&pixels);
            news.pointer = mouse.and_then(|at| within(on, at));
            news.size = (shown.wide, shown.tall);
            news.points = true;
            if let Door::Over(piece) = door {
                news.part = Piece::of(&on.whole, piece);
            }
            (shown.file(), Some((on.whole, pixels)))
        }
        #[cfg(target_os = "linux")]
        Ok(Image::File(file)) => {
            (news.display, news.displays) = (0, 1);
            news.size = linux::size_of(&file).unwrap_or((on.whole.w as usize, on.whole.h as usize));
            (file, None)
        }
        Err(trouble) => {
            log::line(format!("look: no picture of the screen ({trouble:?})"));
            news.trouble = Some(trouble);
            return (news, None);
        }
    };
    news.trouble = None;
    news.id = COUNT.fetch_add(1, Ordering::Relaxed) + 1;
    let whose = if matches!(door, Door::Session(_)) { "a session" } else { "the bubble" };
    log::line(format!("look: a picture of the screen for {whose}, in {} ms", begun.elapsed().as_millis()));
    *taken() = Some((news.id, file));
    FORGET.poke(app);
    (news, of)
}

/// The bubble's own way in, and its picture's.
#[tauri::command(async)]
pub fn look_now(app: AppHandle, display: Option<usize>) -> bool {
    now(&app, Door::Page(display))
}

/// The box on a session's page asks for one: it comes as `session-look`.
#[tauri::command(async)]
pub fn session_look(app: AppHandle, display: Option<usize>) -> bool {
    now(&app, Door::Session(display))
}

/// The picture itself, handed over once.
#[tauri::command(async)]
pub fn look_picture(id: u32) -> Result<Response, &'static str> {
    let mut taken = taken();
    match taken.take_if(|(number, _)| *number == id) {
        Some((_, file)) => Ok(Response::new(file)),
        None => Err("gone"),
    }
}

/// The picture has been put away: nothing of it is remembered any more.
#[tauri::command(async)]
pub fn look_away(id: u32) {
    kept().take_if(|kept| kept.id == id);
}

/// Whether the system lets Nobi see the screen without asking its user first.
pub fn may_now() -> bool {
    #[cfg(target_os = "macos")]
    return mac::may();
    #[cfg(not(target_os = "macos"))]
    true
}

/// Opens the system's page of who may see the screen. False where there is none.
#[tauri::command(async)]
pub fn look_allow() -> bool {
    #[cfg(target_os = "macos")]
    return mac::settings();
    #[cfg(not(target_os = "macos"))]
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A picture of one colour a pixel: `rows` from the top, each letter a pixel of that brightness.
    fn picture(rows: &[&[u8]]) -> Pixels {
        let bytes = rows.iter().flat_map(|row| row.iter().flat_map(|&n| [n, n + 1, n + 2, 255])).collect();
        Pixels::new(rows[0].len(), rows.len(), bytes).expect("as many bytes as pixels")
    }

    #[test]
    fn the_page_gets_a_file_it_can_show() {
        let file = picture(&[&[10, 20, 30], &[40, 50, 60]]).file();
        let word = |at: usize| u32::from_le_bytes(file[at..at + 4].try_into().unwrap());
        assert_eq!(&file[..2], b"BM");
        assert_eq!((word(2) as usize, word(10), word(14)), (file.len(), 54, 40));
        assert_eq!((word(18), word(22), word(26)), (3, 2, 1 | 24 << 16), "three wide, two tall, 24 bits");
        // The lowest row first, and each filled up to four bytes.
        assert_eq!(file[54..66], [40, 41, 42, 50, 51, 52, 60, 61, 62, 0, 0, 0]);
        assert_eq!(file[66..], [10, 11, 12, 20, 21, 22, 30, 31, 32, 0, 0, 0]);
    }

    #[test]
    fn a_very_large_one_is_halved() {
        let half = picture(&[&[10, 20, 0, 0, 9], &[30, 40, 0, 8, 9], &[1, 1, 1, 1, 1]]).halved();
        assert_eq!((half.wide, half.tall), (2, 1), "an odd column and row are left out");
        assert_eq!(half.bytes, [25, 26, 27, 255, 2, 3, 4, 255]);
        let small = |wide: usize, tall: usize| {
            let p = Pixels::new(wide, tall, vec![7; wide * tall * 4]).unwrap();
            let p = p.at_most(10).unwrap_or(p);
            (p.wide, p.tall)
        };
        assert_eq!((small(10, 4), small(11, 4), small(48, 20), small(1, 50)), ((10, 4), (5, 2), (6, 2), (1, 50)));
    }

    #[test]
    fn too_few_bytes_are_no_picture() {
        assert!(Pixels::new(2, 2, vec![0; 15]).is_none());
        assert!(Pixels::new(0, 2, vec![]).is_none());
    }

    #[test]
    fn it_looks_at_the_display_the_mouse_is_on() {
        let display = |x: f64, w: f64| {
            let whole = Area { x, y: 0.0, w, h: 1000.0, scale: 1.0 };
            Display { whole, work: whole }
        };
        let two = [display(0.0, 2000.0), display(-1000.0, 1000.0)];
        assert_eq!(display_at(&two, Some((1999.0, 10.0))), 0);
        assert_eq!(display_at(&two, Some((-1.0, 10.0))), 1);
        assert_eq!(display_at(&two, Some((2000.0, 10.0))), 0, "beside both");
        assert_eq!(display_at(&two, None), 0);
        assert_eq!(within(&two[1], (-750.0, 500.0)), Some((0.25, 0.5)));
        assert_eq!(within(&two[0], (-750.0, 500.0)), None);
    }

    #[test]
    fn the_mouse_counts_with_the_shortcut_and_beside_nobi_only() {
        let bubble = [None, Some((100.0, 100.0, 392.0, 300.0)), None];
        assert!(points((50.0, 50.0), Door::Key, &bubble));
        assert!(!points((150.0, 150.0), Door::Key, &bubble), "what lies behind the bubble isn't meant");
        assert!(points((150.0, 150.0), Door::Key, &[None; 3]), "nor is it there any more");
        for door in [Door::Menu, Door::Page(None), Door::Page(Some(0))] {
            assert!(!points((50.0, 50.0), door, &bubble), "{door:?}");
        }
    }

    #[test]
    fn the_page_is_told_of_it_in_its_own_words() {
        let news = News {
            id: 3,
            trouble: None,
            size: (1920, 1080),
            display: 0,
            displays: 2,
            pointer: Some((0.5, 0.25)),
            points: true,
            part: None,
        };
        let said =
            r#"{"id":3,"trouble":null,"size":[1920,1080],"display":0,"displays":2,"pointer":[0.5,0.25],"points":true}"#;
        assert_eq!(serde_json::to_string(&news).unwrap(), said);
        let why = News { trouble: Some(Trouble::Permission), pointer: None, ..news };
        assert!(serde_json::to_string(&why).unwrap().contains(r#""trouble":"permission""#));
    }

    #[test]
    fn what_the_mascot_was_set_down_on_is_told_in_parts_of_the_picture() {
        let on = Area { x: -1000.0, y: 100.0, w: 1000.0, h: 800.0, scale: 1.0 };
        let piece = Piece::of(&on, (-750.0, 300.0, 250.0, 200.0)).unwrap();
        assert_eq!(serde_json::to_string(&piece).unwrap(), r#"{"x":0.25,"y":0.25,"w":0.25,"h":0.25}"#);
        // No further than the display goes, and none at all beside it.
        assert_eq!(Piece::of(&on, (-100.0, 800.0, 400.0, 400.0)), Some(Piece { x: 0.9, y: 0.875, w: 0.1, h: 0.125 }));
        assert_eq!(Piece::of(&on, (100.0, 300.0, 400.0, 400.0)), None);
        assert!(!points((50.0, 50.0), Door::Over((0.0, 0.0, 400.0, 200.0)), &[None; 3]), "the mouse has the mascot");
    }

    #[test]
    fn a_picture_is_handed_over_once_and_only_by_its_number() {
        *taken() = Some((7, vec![1, 2, 3]));
        assert!(look_picture(6).is_err(), "an older one's page has nothing to say here");
        assert!(look_picture(7).is_ok());
        assert!(look_picture(7).is_err());
    }
}
