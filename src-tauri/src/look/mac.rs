//! macOS: the windows of all programs as they lie on the screen, but for Nobi's own that float above them. For
//! that macOS wants the permission called Screen Recording, and shows it to nobody without: only the wallpaper.
//!
//! Nobi is signed for each build anew. A permission belongs to one build, so an update loses it, while the switch
//! in System Settings still looks on. It is asked about each time, and the bubble says what to do.
//!
//! What puts the windows together is looked for as the program runs: Apple wants to be rid of it one day, and a
//! program that can't start without it would then not start any more.

use std::ffi::{c_void, CStr};
use std::process::Command;
use std::ptr::null;

use tauri::WebviewWindow;

use super::{Image, Pixels, Trouble};
use crate::buddy::Area;

/// `CGRect`
#[repr(C)]
#[derive(Clone, Copy)]
struct Rect {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

/// `CGWindowListCreateImageFromArray`: the place on the screen, the windows' numbers, and what else is wanted.
type PutTogether = unsafe extern "C" fn(Rect, *const c_void, u32) -> *const c_void;
const PUT_TOGETHER: &CStr = c"CGWindowListCreateImageFromArray";

/// `kCGWindowListOptionOnScreenOnly`
const ON_SCREEN: u32 = 1;
/// `kCFNumberSInt32Type`
const I32: isize = 3;
/// `kCGImageAlphaNoneSkipFirst | kCGBitmapByteOrder32Little`: blue, green, red and a byte that says nothing.
const BLUE_FIRST: u32 = 6 | 2 << 12;

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFArrayCreate(
        allocator: *const c_void,
        values: *const *const c_void,
        count: isize,
        callbacks: *const c_void,
    ) -> *const c_void;
    fn CFArrayGetCount(array: *const c_void) -> isize;
    fn CFArrayGetValueAtIndex(array: *const c_void, index: isize) -> *const c_void;
    fn CFDictionaryGetValue(dictionary: *const c_void, key: *const c_void) -> *const c_void;
    fn CFNumberGetValue(number: *const c_void, kind: isize, into: *mut c_void) -> u8;
    fn CFRelease(what: *const c_void);
}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    static kCGWindowNumber: *const c_void;
    static kCGWindowLayer: *const c_void;
    static kCGWindowOwnerPID: *const c_void;
    static kCGColorSpaceSRGB: *const c_void;
    fn CGPreflightScreenCaptureAccess() -> bool;
    fn CGRequestScreenCaptureAccess() -> bool;
    fn CGWindowListCopyWindowInfo(option: u32, window: u32) -> *const c_void;
    fn CGImageGetWidth(image: *const c_void) -> usize;
    fn CGImageGetHeight(image: *const c_void) -> usize;
    fn CGImageRelease(image: *const c_void);
    fn CGColorSpaceCreateWithName(name: *const c_void) -> *const c_void;
    fn CGColorSpaceRelease(space: *const c_void);
    fn CGBitmapContextCreate(
        data: *mut c_void,
        width: usize,
        height: usize,
        bits: usize,
        row: usize,
        space: *const c_void,
        info: u32,
    ) -> *mut c_void;
    fn CGContextDrawImage(context: *mut c_void, place: Rect, image: *const c_void);
    fn CGContextRelease(context: *mut c_void);
}

/// Whether it has the permission, which is asked without anything to be seen.
pub fn may() -> bool {
    // SAFETY: a question without arguments.
    unsafe { CGPreflightScreenCaptureAccess() }
}

pub fn take(_: &[WebviewWindow], of: &Area) -> Result<Image, Trouble> {
    // SAFETY: two questions to macOS. The second shows its own window the first time, and nothing after that.
    if !unsafe { CGPreflightScreenCaptureAccess() } && !unsafe { CGRequestScreenCaptureAccess() } {
        return Err(Trouble::Permission);
    }
    pixels(of).map(Image::Pixels).ok_or(Trouble::Failed)
}

/// What is on the screen there just now, but for Nobi's windows that float. Who has a picture had the permission.
pub fn glance(of: &Area) -> Option<Pixels> {
    pixels(of)
}

/// The page of System Settings with that permission on it.
pub fn settings() -> bool {
    let page = "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture";
    crate::sys::spawn_detached(Command::new("/usr/bin/open").arg(page)).is_ok()
}

fn put_together() -> Option<PutTogether> {
    // SAFETY: the name ends with a nought. What stands under it has had this shape since macOS 10.5.
    unsafe {
        let found = libc::dlsym(libc::RTLD_DEFAULT, PUT_TOGETHER.as_ptr());
        (!found.is_null()).then(|| std::mem::transmute::<*mut c_void, PutTogether>(found))
    }
}

/// What is on the screen there, in points.
fn pixels(of: &Area) -> Option<Pixels> {
    let put_together = put_together()?;
    let windows = others();
    // SAFETY: a list of plain numbers, which nobody has to keep hold of, made and let go of here; and so is the picture.
    unsafe {
        let list = CFArrayCreate(null(), windows.as_ptr(), windows.len() as isize, null());
        if list.is_null() {
            return None;
        }
        let image = put_together(Rect { x: of.x, y: of.y, w: of.w, h: of.h }, list, 0);
        CFRelease(list);
        if image.is_null() {
            return None;
        }
        let pixels = drawn(image);
        CGImageRelease(image);
        pixels
    }
}

/// The numbers of the windows on the screen, as a list of the kind that macOS wants to have: but for those of
/// Nobi's that float above the ordinary ones.
fn others() -> Vec<*const c_void> {
    let me = std::process::id() as i32;
    let mut out = Vec::new();
    // SAFETY: a list of dictionaries, each of them alive as long as the list, which is let go of last.
    unsafe {
        let all = CGWindowListCopyWindowInfo(ON_SCREEN, 0);
        if all.is_null() {
            return out;
        }
        for n in 0..CFArrayGetCount(all) {
            let window = CFArrayGetValueAtIndex(all, n);
            let says = |key| {
                let (number, mut value) = (CFDictionaryGetValue(window, key), 0i32);
                let said = !number.is_null() && CFNumberGetValue(number, I32, (&raw mut value).cast()) != 0;
                said.then_some(value)
            };
            let floats_and_is_ours = says(kCGWindowOwnerPID) == Some(me) && says(kCGWindowLayer) != Some(0);
            if let Some(id) = says(kCGWindowNumber).filter(|_| !floats_and_is_ours) {
                out.push(id as u32 as usize as *const c_void);
            }
        }
        CFRelease(all);
    }
    out
}

/// Whatever form the picture has, and whatever colours the display knows: in the plain ones every page shows.
///
/// # Safety
/// `image` is a `CGImage` that lives.
unsafe fn drawn(image: *const c_void) -> Option<Pixels> {
    let (wide, tall) = (CGImageGetWidth(image), CGImageGetHeight(image));
    let mut bytes = vec![0u8; wide.checked_mul(tall)?.checked_mul(4)?];
    let colours = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    let context = CGBitmapContextCreate(bytes.as_mut_ptr().cast(), wide, tall, 8, wide * 4, colours, BLUE_FIRST);
    CGColorSpaceRelease(colours);
    if context.is_null() {
        return None;
    }
    CGContextDrawImage(context, Rect { x: 0.0, y: 0.0, w: wide as f64, h: tall as f64 }, image);
    CGContextRelease(context);
    Pixels::new(wide, tall, bytes)
}
