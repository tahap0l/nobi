//! macOS: a few functions of the system's, declared here.
//!
//! None of them brings up a question. Nobi is signed for each build anew, and a permission given to
//! one is silently gone with the next, so nothing here goes by AppleScript, by keys pressed for the
//! user, or by a picture of our own of the screen. For the lock, the built-in screen's light and
//! dark or light there are only functions of Apple's own: each is looked for as the program runs, and
//! on a macOS that has it no more its button is gone.

use std::ffi::{c_char, c_void, CStr, CString};
use std::ptr::null;
use std::sync::{Mutex, PoisonError};

use super::{Audio, Mic, Output, Sound};

// ── Sound ────────────────────────────────────────────────────────────────────

/// `AudioObjectID`
type Id = u32;

/// `AudioObjectPropertyAddress`
#[repr(C)]
struct Address {
    selector: u32,
    scope: u32,
    element: u32,
}

const fn four(code: &[u8; 4]) -> u32 {
    u32::from_be_bytes(*code)
}

/// `kAudioObjectSystemObject`
const SYSTEM: Id = 1;
const GLOBAL: u32 = four(b"glob");
const INPUT: u32 = four(b"inpt");
const OUTPUT: u32 = four(b"outp");
const DEFAULT_OUTPUT: u32 = four(b"dOut");
const DEFAULT_INPUT: u32 = four(b"dIn ");
const DEVICES: u32 = four(b"dev#");
const NAME: u32 = four(b"lnam");
/// Its name for good: a number may be another device's after it was unplugged.
const UID: u32 = four(b"uid ");
const STREAMS: u32 = four(b"stm#");
/// Whether it may be the one: some devices exist only for a program's own use.
const MAY_BE_DEFAULT: u32 = four(b"dflt");
const VOLUME: u32 = four(b"volm");
/// The slider in the menu bar, for devices with a volume for each side alone.
const MAIN_VOLUME: u32 = four(b"vmvc");
const MUTE: u32 = four(b"mute");

/// `kAudioHardwarePropertyProcessObjectList`, since macOS 14.2: the programs that have to do with sound.
const PROGRAMS: u32 = four(b"prs#");
/// `kAudioProcessPropertyIsRunningInput`
const LISTENS: u32 = four(b"piri");
const PID: u32 = four(b"ppid");
/// What waits for "Hey Siri".
const SIRI: &str = "/corespeechd";

#[link(name = "CoreAudio", kind = "framework")]
extern "C" {
    fn AudioObjectHasProperty(id: Id, what: *const Address) -> u8;
    fn AudioObjectIsPropertySettable(id: Id, what: *const Address, settable: *mut u8) -> i32;
    fn AudioObjectGetPropertyDataSize(id: Id, what: *const Address, n: u32, more: *const c_void, size: *mut u32)
        -> i32;
    fn AudioObjectGetPropertyData(
        id: Id,
        what: *const Address,
        n: u32,
        more: *const c_void,
        size: *mut u32,
        into: *mut c_void,
    ) -> i32;
    fn AudioObjectSetPropertyData(
        id: Id,
        what: *const Address,
        n: u32,
        more: *const c_void,
        size: u32,
        from: *const c_void,
    ) -> i32;
}
#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFStringCreateWithCString(allocator: *const c_void, text: *const c_char, encoding: u32) -> *const c_void;
    fn CFStringGetCString(text: *const c_void, into: *mut c_char, size: isize, encoding: u32) -> u8;
    fn CFRelease(what: *const c_void);
}
/// `kCFStringEncodingUTF8`
const UTF8: u32 = 0x0800_0100;

/// `kAudioObjectPropertyElementMain` is 0.
fn at(selector: u32, scope: u32) -> Address {
    Address { selector, scope, element: 0 }
}

fn get<T: Default>(id: Id, what: &Address) -> Option<T> {
    let mut value = T::default();
    let mut size = std::mem::size_of::<T>() as u32;
    let into = &mut value as *mut T as *mut c_void;
    // SAFETY: `into` has room for `size` bytes, and no more are written.
    (unsafe { AudioObjectGetPropertyData(id, what, 0, null(), &mut size, into) } == 0).then_some(value)
}

fn set<T>(id: Id, what: &Address, value: &T) -> bool {
    let from = value as *const T as *const c_void;
    // SAFETY: `from` holds as many bytes as are said.
    unsafe { AudioObjectSetPropertyData(id, what, 0, null(), std::mem::size_of::<T>() as u32, from) == 0 }
}

fn list(id: Id, what: &Address) -> Vec<Id> {
    let mut size = 0u32;
    // SAFETY: it only says how much room is needed.
    if unsafe { AudioObjectGetPropertyDataSize(id, what, 0, null(), &mut size) } != 0 {
        return Vec::new();
    }
    let mut all: Vec<Id> = vec![0; size as usize / std::mem::size_of::<Id>()];
    size = (all.len() * std::mem::size_of::<Id>()) as u32;
    // SAFETY: as much room as is said.
    if unsafe { AudioObjectGetPropertyData(id, what, 0, null(), &mut size, all.as_mut_ptr() as *mut c_void) } != 0 {
        return Vec::new();
    }
    all.truncate(size as usize / std::mem::size_of::<Id>());
    all
}

/// A property that is a text.
fn name(id: Id, selector: u32) -> Option<String> {
    let text = get::<usize>(id, &at(selector, GLOBAL))? as *const c_void;
    if text.is_null() {
        return None;
    }
    let mut room = [0 as c_char; 512];
    // SAFETY: a CFString that is ours, let go of here; the buffer ends with a zero when it says so.
    unsafe {
        let read = CFStringGetCString(text, room.as_mut_ptr(), room.len() as isize, UTF8) == 1;
        CFRelease(text);
        read.then(|| CStr::from_ptr(room.as_ptr()).to_string_lossy().into_owned())
    }
}

fn default(which: u32) -> Option<Id> {
    get::<Id>(SYSTEM, &at(which, GLOBAL)).filter(|id| *id != 0)
}

/// 0 to 1. None: it has no volume of its own.
fn level(id: Id, scope: u32) -> Option<f32> {
    get(id, &at(MAIN_VOLUME, scope)).or_else(|| get(id, &at(VOLUME, scope)))
}

fn set_level(id: Id, scope: u32, to: f32) -> bool {
    set(id, &at(MAIN_VOLUME, scope), &to) || set(id, &at(VOLUME, scope), &to)
}

fn silent(id: Id, scope: u32) -> bool {
    get::<u32>(id, &at(MUTE, scope)) == Some(1)
}

fn devices(scope: u32) -> Vec<Id> {
    let there =
        |id: &Id| !list(*id, &at(STREAMS, scope)).is_empty() && get::<u32>(*id, &at(MAY_BE_DEFAULT, scope)) == Some(1);
    list(SYSTEM, &at(DEVICES, GLOBAL)).into_iter().filter(there).collect()
}

pub fn audio() -> Audio {
    let (out, input) = (default(DEFAULT_OUTPUT), default(DEFAULT_INPUT));
    let sound = |id: Id| {
        let level = (level(id, OUTPUT)? * 100.0).round().clamp(0.0, 100.0) as u8;
        Some(Sound { level, silent: silent(id, OUTPUT) })
    };
    let output = |id: Id| Some(Output { id: name(id, UID)?, name: name(id, NAME)?, chosen: Some(id) == out });
    let mic = |id: Id| {
        let off = silent(id, INPUT) || level(id, INPUT) == Some(0.0);
        Some(Mic { id: name(id, UID)?, chosen: Some(id) == input, off })
    };
    Audio {
        sound: out.and_then(sound),
        outputs: devices(OUTPUT).into_iter().filter_map(output).collect(),
        mics: devices(INPUT).into_iter().filter_map(mic).collect(),
    }
}

pub fn set_sound(to: u8) -> bool {
    default(DEFAULT_OUTPUT).is_some_and(|id| set_level(id, OUTPUT, f32::from(to) / 100.0))
}

pub fn set_silent(on: bool) -> bool {
    default(DEFAULT_OUTPUT).is_some_and(|id| set(id, &at(MUTE, OUTPUT), &u32::from(on)))
}

pub fn listeners() -> Option<Vec<String>> {
    let listens = |id: &Id| get::<u32>(*id, &at(LISTENS, GLOBAL)) == Some(1);
    let pid = |id: Id| get::<u32>(id, &at(PID, GLOBAL));
    let all = tells_listeners().then(|| list(SYSTEM, &at(PROGRAMS, GLOBAL)))?;
    let mut names = super::programs(all.into_iter().filter(listens).filter_map(pid));
    names.retain(|name| !name.contains(SIRI));
    Some(names)
}

pub fn tells_listeners() -> bool {
    // SAFETY: it only says whether there is such a list.
    unsafe { AudioObjectHasProperty(SYSTEM, &at(PROGRAMS, GLOBAL)) == 1 }
}

fn by_uid(scope: u32, uid: &str) -> Option<Id> {
    devices(scope).into_iter().find(|id| name(*id, UID).as_deref() == Some(uid))
}

pub fn choose_output(uid: &str) -> bool {
    by_uid(OUTPUT, uid).is_some_and(|id| set(SYSTEM, &at(DEFAULT_OUTPUT, GLOBAL), &id))
}

/// Many a microphone knows no "off": those are turned down to nothing, and back to where they were.
pub fn set_mic(uid: &str, off: bool) -> bool {
    static BEFORE: Mutex<Vec<(String, f32)>> = Mutex::new(Vec::new());
    let Some(id) = by_uid(INPUT, uid) else { return false };
    let mute = at(MUTE, INPUT);
    let mut settable = 0u8;
    // SAFETY: it fills one byte.
    let knows_off = unsafe {
        AudioObjectHasProperty(id, &mute) == 1
            && AudioObjectIsPropertySettable(id, &mute, &mut settable) == 0
            && settable == 1
    };
    if knows_off {
        return set(id, &mute, &u32::from(off));
    }
    let mut before = BEFORE.lock().unwrap_or_else(PoisonError::into_inner);
    let known = before.iter().position(|(other, _)| other == uid).map(|i| before.swap_remove(i).1);
    if off {
        let now = level(id, INPUT).filter(|level| *level > 0.0).or(known).unwrap_or(0.75);
        before.push((uid.to_string(), now));
        return set_level(id, INPUT, 0.0);
    }
    set_level(id, INPUT, known.unwrap_or(0.75))
}

// ── Apple's own ──────────────────────────────────────────────────────────────

/// A function of one of Apple's own libraries, if this macOS has it.
fn own(library: &CStr, name: &CStr) -> Option<*mut c_void> {
    // SAFETY: both are texts that end with a zero. The library stays loaded, as the system has it anyway.
    let found = unsafe {
        let library = libc::dlopen(library.as_ptr(), libc::RTLD_LAZY);
        if library.is_null() {
            return None;
        }
        libc::dlsym(library, name.as_ptr())
    };
    (!found.is_null()).then_some(found)
}

const LOGIN: &CStr = c"/System/Library/PrivateFrameworks/login.framework/Versions/Current/login";
const DISPLAY: &CStr = c"/System/Library/PrivateFrameworks/DisplayServices.framework/DisplayServices";
const SKYLIGHT: &CStr = c"/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight";

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGGetOnlineDisplayList(most: u32, displays: *mut u32, count: *mut u32) -> i32;
    fn CGDisplayIsBuiltin(display: u32) -> u32;
}

/// The screen that is built in; none on a Mac without one, or with its lid closed.
fn screen() -> Option<u32> {
    let (mut all, mut count) = ([0u32; 16], 0u32);
    // SAFETY: room for as many as are said.
    unsafe {
        if CGGetOnlineDisplayList(all.len() as u32, all.as_mut_ptr(), &mut count) != 0 {
            return None;
        }
        all.into_iter().take(count as usize).find(|display| CGDisplayIsBuiltin(*display) != 0)
    }
}

pub fn brightness() -> Option<u8> {
    let screen = screen()?;
    let ask = own(DISPLAY, c"DisplayServicesGetBrightness")?;
    let mut light = 0.0f32;
    // SAFETY: int DisplayServicesGetBrightness(CGDirectDisplayID, float *)
    let read = unsafe {
        let ask: extern "C" fn(u32, *mut f32) -> i32 = std::mem::transmute(ask);
        ask(screen, &mut light) == 0
    };
    read.then(|| (light * 100.0).round().clamp(0.0, 100.0) as u8)
}

pub fn set_brightness(to: u8) -> bool {
    let (Some(screen), Some(set)) = (screen(), own(DISPLAY, c"DisplayServicesSetBrightness")) else { return false };
    // SAFETY: int DisplayServicesSetBrightness(CGDirectDisplayID, float)
    unsafe {
        let set: extern "C" fn(u32, f32) -> i32 = std::mem::transmute(set);
        set(screen, f32::from(to) / 100.0) == 0
    }
}

pub fn dark() -> Option<bool> {
    let ask = own(SKYLIGHT, c"SLSGetAppearanceThemeLegacy")?;
    // Shown only where it can be changed as well.
    own(SKYLIGHT, c"SLSSetAppearanceThemeLegacy")?;
    // SAFETY: bool SLSGetAppearanceThemeLegacy(void)
    Some(unsafe {
        let ask: extern "C" fn() -> u8 = std::mem::transmute(ask);
        ask() != 0
    })
}

pub fn set_dark(on: bool) -> bool {
    let Some(set) = own(SKYLIGHT, c"SLSSetAppearanceThemeLegacy") else { return false };
    // SAFETY: void SLSSetAppearanceThemeLegacy(bool)
    unsafe {
        let set: extern "C" fn(u8) = std::mem::transmute(set);
        set(u8::from(on));
    }
    true
}

const LOCK: &CStr = c"SACLockScreenImmediate";

pub fn can_lock() -> bool {
    own(LOGIN, LOCK).is_some()
}

pub fn lock() -> bool {
    let Some(lock) = own(LOGIN, LOCK) else { return false };
    // SAFETY: int SACLockScreenImmediate(void)
    unsafe {
        let lock: extern "C" fn() -> i32 = std::mem::transmute(lock);
        lock() == 0
    }
}

pub fn can_shoot() -> bool {
    true
}

/// The system's own Screenshot program: a picture Nobi took itself would need a permission.
pub fn shoot() -> bool {
    let mut open = std::process::Command::new("/usr/bin/open");
    crate::sys::spawn_detached(open.args(["-b", "com.apple.screenshot.launcher"])).is_ok()
}

// ── Awake ────────────────────────────────────────────────────────────────────

#[link(name = "IOKit", kind = "framework")]
extern "C" {
    fn IOPMAssertionCreateWithName(kind: *const c_void, level: u32, name: *const c_void, id: *mut u32) -> i32;
    fn IOPMAssertionRelease(id: u32) -> i32;
    fn IOPSGetTimeRemainingEstimate() -> f64;
}
/// `kIOPMAssertionLevelOn`
const ON: u32 = 255;
/// `kIOPSTimeRemainingUnlimited`: it hangs on a cable, as a Mac without a battery always does.
const UNLIMITED: f64 = -2.0;

/// A text for the system, let go of when it is done.
struct Text(*const c_void);

impl Text {
    fn new(text: &str) -> Option<Text> {
        let text = CString::new(text).ok()?;
        // SAFETY: the text ends with a zero and is copied.
        let made = unsafe { CFStringCreateWithCString(null(), text.as_ptr(), UTF8) };
        // Made only then: what is dropped is let go of, and nothing can't be.
        (!made.is_null()).then(|| Text(made))
    }
}

impl Drop for Text {
    fn drop(&mut self) {
        // SAFETY: made in `new`, and let go of here alone.
        unsafe { CFRelease(self.0) };
    }
}

/// Keeps the computer awake for as long as it lives; the system lets go when Nobi ends, too.
pub struct Hold(u32);

impl Hold {
    /// `screen`: the screen stays lit, too. None: macOS won't have it.
    pub fn new(why: &str, screen: bool) -> Option<Hold> {
        let kind = if screen { "PreventUserIdleDisplaySleep" } else { "PreventUserIdleSystemSleep" };
        let (kind, name) = (Text::new(kind)?, Text::new(why)?);
        let mut id = 0;
        // SAFETY: both texts live as long as the call.
        let held = unsafe { IOPMAssertionCreateWithName(kind.0, ON, name.0, &mut id) } == 0;
        held.then(|| Hold(id))
    }
}

impl Drop for Hold {
    fn drop(&mut self) {
        // SAFETY: an id the system gave out, given back once.
        unsafe { IOPMAssertionRelease(self.0) };
    }
}

pub fn on_battery() -> bool {
    // SAFETY: nothing is handed in.
    unsafe { IOPSGetTimeRemainingEstimate() != UNLIMITED }
}
