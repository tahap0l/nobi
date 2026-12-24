//! Windows: the pixels of the screen through GDI, which needs no permission. For that moment Nobi's windows are
//! kept out of every picture that is taken: what lies behind them is in it, and on the screen nothing changes.
//! Windows 10 knows how from version 2004 on; before that they are in the picture.

use std::ffi::c_void;
use std::time::Duration;

use tauri::WebviewWindow;
use windows::Win32::Foundation::HWND;
use windows::Win32::Graphics::Gdi::{
    BitBlt, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GdiFlush, GetDC, ReleaseDC, SelectObject,
    BITMAPINFO, BITMAPINFOHEADER, BI_RGB, CAPTUREBLT, DIB_RGB_COLORS, HDC, SRCCOPY,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindowDisplayAffinity, SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_NONE, WINDOW_DISPLAY_AFFINITY,
};

use super::{Image, Pixels, Trouble};
use crate::buddy::Area;

/// Windows puts the screen together without them in the next frame or two.
const NEXT_FRAMES: Duration = Duration::from_millis(60);

pub fn take(ours: &[WebviewWindow], of: &Area) -> Result<Image, Trouble> {
    let _unseen = Unseen::new(ours);
    std::thread::sleep(NEXT_FRAMES);
    pixels(of).map(Image::Pixels).ok_or(Trouble::Failed)
}

/// What is on the screen there just now, Nobi's own windows and all.
pub fn glance(of: &Area) -> Option<Pixels> {
    pixels(of)
}

/// Nobi's windows, out of every picture for as long as this lives.
struct Unseen(Vec<HWND>);

impl Unseen {
    /// One that is kept out anyway ("Not in shared screens", `island::keep_from_view`) stays as it is, afterwards, too.
    fn new(ours: &[WebviewWindow]) -> Unseen {
        let windows = ours.iter().filter_map(|win| win.hwnd().ok()).map(|hwnd| HWND(hwnd.0));
        Unseen(windows.filter(|&hwnd| !is_unseen(hwnd) && affinity(hwnd, WDA_EXCLUDEFROMCAPTURE)).collect())
    }
}

impl Drop for Unseen {
    fn drop(&mut self) {
        for &hwnd in &self.0 {
            affinity(hwnd, WDA_NONE);
        }
    }
}

fn is_unseen(hwnd: HWND) -> bool {
    let mut now = WDA_NONE.0;
    // SAFETY: a window of this process, and `now` is written to only during the call.
    unsafe { GetWindowDisplayAffinity(hwnd, &mut now) }.is_ok() && now != WDA_NONE.0
}

fn affinity(hwnd: HWND, to: WINDOW_DISPLAY_AFFINITY) -> bool {
    // SAFETY: a window of this process; one that is gone is an error, and no more.
    unsafe { SetWindowDisplayAffinity(hwnd, to) }.is_ok()
}

/// What is on the screen there.
fn pixels(of: &Area) -> Option<Pixels> {
    // SAFETY: the screen's own drawing surface, given back below.
    let screen = unsafe { GetDC(None) };
    if screen.is_invalid() {
        return None;
    }
    let picture = copied(screen, of);
    // SAFETY: as it was handed out above.
    unsafe { ReleaseDC(None, screen) };
    picture
}

fn copied(screen: HDC, of: &Area) -> Option<Pixels> {
    let (wide, tall) = (of.w as i32, of.h as i32);
    if wide < 1 || tall < 1 {
        return None;
    }
    let head = BITMAPINFOHEADER {
        biSize: size_of::<BITMAPINFOHEADER>() as u32,
        biWidth: wide,
        // Less than nothing: the highest row first.
        biHeight: -tall,
        biPlanes: 1,
        biBitCount: 32,
        biCompression: BI_RGB.0,
        ..Default::default()
    };
    let info = BITMAPINFO { bmiHeader: head, ..Default::default() };
    let mut bits: *mut c_void = std::ptr::null_mut();
    // SAFETY: `info` describes a picture of 32 bits a pixel, whose rows need no filling up: `bits` points at
    // `wide * tall * 4` bytes for as long as the picture lives, which goes last. GDI has written them when
    // `GdiFlush` returns.
    unsafe {
        let copy = CreateCompatibleDC(Some(screen));
        if copy.is_invalid() {
            return None;
        }
        let mut taken = None;
        if let Ok(picture) = CreateDIBSection(Some(screen), &info, DIB_RGB_COLORS, &mut bits, None, 0) {
            let before = SelectObject(copy, picture.into());
            let (x, y) = (of.x as i32, of.y as i32);
            if BitBlt(copy, 0, 0, wide, tall, Some(screen), x, y, SRCCOPY | CAPTUREBLT).is_ok() && !bits.is_null() {
                let _ = GdiFlush();
                let bytes = std::slice::from_raw_parts(bits.cast::<u8>(), wide as usize * tall as usize * 4);
                taken = Pixels::new(wide as usize, tall as usize, bytes.to_vec());
            }
            SelectObject(copy, before);
            let _ = DeleteObject(picture.into());
        }
        let _ = DeleteDC(copy);
        taken
    }
}
