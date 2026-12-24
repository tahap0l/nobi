// macOS: is a full-screen app, game or presentation in front?
//
// There is no public "full-screen app in front" query, but the window list says
// enough. Windows are listed front to back; the first ordinary one (layer 0, the
// level of document windows) belongs to the app in front. A full-screen window
// covers its whole display exactly — a zoomed window stops at the menu bar and
// the Dock — so its bounds match the display's.
//
// Window bounds and layers are readable without the Screen Recording permission
// (only window titles need it), so this asks for nothing.

use std::ffi::c_void;

type CFTypeRef = *const c_void;
type CFArrayRef = *const c_void;
type CFDictionaryRef = *const c_void;
type CFStringRef = *const c_void;
type CFIndex = isize;

#[repr(C)]
#[derive(Clone, Copy, Default, Debug, PartialEq)]
struct CGPoint {
    x: f64,
    y: f64,
}

#[repr(C)]
#[derive(Clone, Copy, Default, Debug, PartialEq)]
struct CGSize {
    width: f64,
    height: f64,
}

#[repr(C)]
#[derive(Clone, Copy, Default, Debug, PartialEq)]
struct CGRect {
    origin: CGPoint,
    size: CGSize,
}

const ON_SCREEN_ONLY: u32 = 1 << 0;
const EXCLUDE_DESKTOP_ELEMENTS: u32 = 1 << 4;
const NUMBER_SINT32: CFIndex = 3;
const NUMBER_FLOAT64: CFIndex = 6;

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    static kCGWindowLayer: CFStringRef;
    static kCGWindowBounds: CFStringRef;
    static kCGWindowNumber: CFStringRef;
    static kCGWindowOwnerPID: CFStringRef;
    static kCGWindowIsOnscreen: CFStringRef;
    static kCGWindowAlpha: CFStringRef;
    fn CGWindowListCopyWindowInfo(option: u32, relative_to: u32) -> CFArrayRef;
    fn CGWindowListCreateDescriptionFromArray(windows: CFArrayRef) -> CFArrayRef;
    fn CGRectMakeWithDictionaryRepresentation(dict: CFDictionaryRef, rect: *mut CGRect) -> bool;
    fn CGGetActiveDisplayList(max: u32, displays: *mut u32, count: *mut u32) -> i32;
    fn CGDisplayBounds(display: u32) -> CGRect;
}

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFArrayCreate(owner: CFTypeRef, values: *const CFTypeRef, count: CFIndex, kind: *const c_void) -> CFArrayRef;
    fn CFArrayGetCount(array: CFArrayRef) -> CFIndex;
    fn CFArrayGetValueAtIndex(array: CFArrayRef, index: CFIndex) -> CFTypeRef;
    fn CFDictionaryGetValue(dict: CFDictionaryRef, key: CFTypeRef) -> CFTypeRef;
    fn CFNumberGetValue(number: CFTypeRef, kind: CFIndex, out: *mut c_void) -> u8;
    fn CFBooleanGetValue(value: CFTypeRef) -> u8;
    fn CFRelease(value: CFTypeRef);
}

fn displays() -> Vec<CGRect> {
    let mut ids = [0u32; 16];
    let mut count = 0u32;
    // SAFETY: the buffer holds `ids.len()` display ids.
    if unsafe { CGGetActiveDisplayList(ids.len() as u32, ids.as_mut_ptr(), &mut count) } != 0 {
        return Vec::new();
    }
    ids[..count as usize].iter().map(|&id| unsafe { CGDisplayBounds(id) }).collect()
}

fn int(dict: CFDictionaryRef, key: CFStringRef) -> Option<i32> {
    let value = unsafe { CFDictionaryGetValue(dict, key) };
    if value.is_null() {
        return None;
    }
    let mut out = 0i32;
    let said = unsafe { CFNumberGetValue(value, NUMBER_SINT32, &mut out as *mut i32 as *mut c_void) };
    (said != 0).then_some(out)
}

/// Whether nobody has a window there (`desk::is_veil`). That the mouse goes through one, a Mac tells nobody.
fn is_unseen(window: CFDictionaryRef) -> bool {
    let mut alpha = 1f64;
    // SAFETY: a look into a dictionary the caller holds, and a number written to here.
    let told = unsafe {
        let value = CFDictionaryGetValue(window, kCGWindowAlpha);
        !value.is_null() && CFNumberGetValue(value, NUMBER_FLOAT64, &mut alpha as *mut f64 as *mut c_void) != 0
    };
    crate::desk::is_veil(false, told.then_some(alpha))
}

/// The two rectangles cover the same pixels, give or take rounding.
fn same(a: &CGRect, b: &CGRect) -> bool {
    let close = |x: f64, y: f64| (x - y).abs() < 1.0;
    close(a.origin.x, b.origin.x)
        && close(a.origin.y, b.origin.y)
        && close(a.size.width, b.size.width)
        && close(a.size.height, b.size.height)
}

pub fn fullscreen() -> bool {
    let screens = displays();
    front().is_some_and(|(_, rect)| rect.is_some_and(|rect| screens.iter().any(|s| same(s, &rect))))
}

/// The process whose ordinary window is in front.
pub fn front_pid() -> Option<i32> {
    front().map(|(pid, _)| pid)
}

/// The frontmost ordinary window: whose it is, and where. Our own (the island, the
/// settings) do not count.
fn front() -> Option<(i32, Option<CGRect>)> {
    let me = std::process::id() as i32;
    let mut answer = None;
    each_window(|layer, _, owner, rect| {
        answer = owner.filter(|pid| layer == Some(0) && *pid != me).map(|pid| (pid, rect));
        // Only the frontmost ordinary window decides.
        answer.is_none()
    });
    answer
}

/// Goes through the windows on the screen that can be seen, the front one first: its layer, its number, whose it
/// is and where, for as long as `look` wants to see more.
fn each_window(mut look: impl FnMut(Option<i32>, Option<i32>, Option<i32>, Option<CGRect>) -> bool) {
    // SAFETY: Core Foundation calls on the array this function owns and releases.
    unsafe {
        let list = CGWindowListCopyWindowInfo(ON_SCREEN_ONLY | EXCLUDE_DESKTOP_ELEMENTS, 0);
        if list.is_null() {
            return;
        }
        for i in 0..CFArrayGetCount(list) {
            let window = CFArrayGetValueAtIndex(list, i);
            if window.is_null() || is_unseen(window) {
                continue;
            }
            let (layer, number) = (int(window, kCGWindowLayer), int(window, kCGWindowNumber));
            if !look(layer, number, int(window, kCGWindowOwnerPID), bounds(window)) {
                break;
            }
        }
        CFRelease(list);
    }
}

/// Where a window is, out of what the list says of it.
fn bounds(window: CFDictionaryRef) -> Option<CGRect> {
    let mut rect = CGRect::default();
    // SAFETY: a look into a dictionary the caller holds, and a rectangle written to here.
    let known = unsafe {
        let at = CFDictionaryGetValue(window, kCGWindowBounds);
        !at.is_null() && CGRectMakeWithDictionaryRepresentation(at, &mut rect)
    };
    known.then_some(rect)
}

/// Where the window of this number is seen; none when it isn't. Only that one is asked about.
pub fn window(number: u32) -> Option<Area> {
    // SAFETY: the array holds the number itself, as this call wants it; what is made here is let go of here.
    unsafe {
        let which = [number as usize as CFTypeRef];
        let asked = CFArrayCreate(std::ptr::null(), which.as_ptr(), 1, std::ptr::null());
        if asked.is_null() {
            return None;
        }
        let told = CGWindowListCreateDescriptionFromArray(asked);
        CFRelease(asked);
        if told.is_null() {
            return None;
        }
        let window = if CFArrayGetCount(told) > 0 { CFArrayGetValueAtIndex(told, 0) } else { std::ptr::null() };
        let seen = !window.is_null() && {
            let shows = CFDictionaryGetValue(window, kCGWindowIsOnscreen);
            !shows.is_null() && CFBooleanGetValue(shows) != 0
        };
        let at = if seen { bounds(window) } else { None };
        CFRelease(told);
        at.map(area)
    }
}

/// x, y, width, height, in points.
type Area = (f64, f64, f64, f64);

/// The layer of the menu bar, a window of the system's on every display that shows one.
const MENU_BAR: i32 = 24;
/// Beside a notch a full-screen window begins this far down at most, under a black strip.
const NOTCH: f64 = 60.0;

fn area(r: CGRect) -> Area {
    (r.origin.x, r.origin.y, r.size.width, r.size.height)
}

/// The ordinary windows on the screen, the front one first, each with its number and its process; none of
/// ours. One in full screen on a display with a notch counts as the whole display.
pub fn windows() -> Vec<(u32, i32, Area)> {
    let me = std::process::id() as i32;
    let (mut all, mut bars) = (Vec::new(), Vec::new());
    each_window(|layer, number, owner, rect| {
        match (layer, owner, rect) {
            (Some(0), Some(pid), Some(rect)) if pid != me => {
                all.push((number.unwrap_or(0) as u32, pid, area(rect)));
            }
            (Some(MENU_BAR), _, Some(rect)) => bars.push(area(rect)),
            _ => {}
        }
        true
    });
    let screens: Vec<Area> = displays().into_iter().map(area).collect();
    let whole = |at: Area| beside_the_notch(at, &screens, &bars).unwrap_or(at);
    all.into_iter().map(|(number, pid, at)| (number, pid, whole(at))).collect()
}

/// The display a window fills but for the strip a notch cuts off at the top, where nobody shows a menu
/// bar. (With one, the window is only as large as it can be.)
fn beside_the_notch(at: Area, screens: &[Area], bars: &[Area]) -> Option<Area> {
    let close = |x: f64, y: f64| (x - y).abs() < 1.0;
    let screen = screens.iter().copied().find(|s| {
        let strip = (1.0..=NOTCH).contains(&(at.1 - s.1));
        strip && close(at.0, s.0) && close(at.2, s.2) && close(at.1 + at.3, s.1 + s.3)
    })?;
    let has_bar = bars.iter().any(|bar| close(bar.0, screen.0) && close(bar.1, screen.1));
    (!has_bar).then_some(screen)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The mascot sits on a window: this is asked once a second, and 30 times while a button is down.
    #[test]
    fn a_look_at_one_window_is_cheap() {
        let Some((number, ..)) = windows().into_iter().next() else { return };
        let start = std::time::Instant::now();
        for _ in 0..100 {
            window(number);
        }
        let each = start.elapsed() / 100;
        assert!(each < std::time::Duration::from_millis(5), "{each:?} for one look");
    }

    #[test]
    fn full_screen_under_a_notch_is_the_whole_display() {
        let screens = [(0.0, 0.0, 1512.0, 982.0), (1512.0, 0.0, 1920.0, 1080.0)];
        let film = (0.0, 37.0, 1512.0, 945.0);
        assert_eq!(beside_the_notch(film, &screens, &[]), Some(screens[0]));
        let bar = (0.0, 0.0, 1512.0, 37.0);
        assert_eq!(beside_the_notch(film, &screens, &[bar]), None, "a large window under the menu bar");
        assert_eq!(beside_the_notch(film, &screens, &[(1512.0, 0.0, 1920.0, 24.0)]), Some(screens[0]), "next door's");
        assert_eq!(beside_the_notch((0.0, 200.0, 1512.0, 782.0), &screens, &[]), None);
    }
}
