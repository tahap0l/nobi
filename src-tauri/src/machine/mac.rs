//! macOS: a few functions of the system's, declared here. The name of a Wi-Fi it gives only to programs
//! that may know where the user is, which Nobi never asks for: there it is not known.

use std::ffi::{c_char, c_void, CStr, CString};
use std::os::unix::ffi::OsStrExt;
use std::path::Path;
use std::ptr::{null, null_mut};

use super::{Battery, Disk, Found};

type Ref = *const c_void;

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    static kCFURLVolumeAvailableCapacityForImportantUsageKey: Ref;
    fn CFStringCreateWithCString(allocator: Ref, text: *const c_char, encoding: u32) -> Ref;
    fn CFStringGetCString(text: Ref, into: *mut c_char, size: isize, encoding: u32) -> u8;
    fn CFStringGetTypeID() -> usize;
    fn CFNumberGetTypeID() -> usize;
    fn CFDictionaryGetTypeID() -> usize;
    fn CFGetTypeID(what: Ref) -> usize;
    fn CFNumberGetValue(number: Ref, kind: isize, into: *mut c_void) -> u8;
    fn CFDictionaryGetValue(dictionary: Ref, key: Ref) -> Ref;
    fn CFArrayGetCount(array: Ref) -> isize;
    fn CFArrayGetValueAtIndex(array: Ref, at: isize) -> Ref;
    fn CFURLCreateFromFileSystemRepresentation(allocator: Ref, path: *const u8, long: isize, folder: u8) -> Ref;
    fn CFURLCopyResourcePropertyForKey(url: Ref, key: Ref, into: *mut Ref, error: *mut Ref) -> u8;
    fn CFRelease(what: Ref);
}
#[link(name = "IOKit", kind = "framework")]
extern "C" {
    fn IOPSCopyPowerSourcesInfo() -> Ref;
    fn IOPSCopyPowerSourcesList(info: Ref) -> Ref;
    fn IOPSGetPowerSourceDescription(info: Ref, source: Ref) -> Ref;
}
#[link(name = "SystemConfiguration", kind = "framework")]
extern "C" {
    fn SCDynamicStoreCopyValue(store: Ref, key: Ref) -> Ref;
    fn SCNetworkInterfaceCopyAll() -> Ref;
    fn SCNetworkInterfaceGetBSDName(interface: Ref) -> Ref;
    fn SCNetworkInterfaceGetInterfaceType(interface: Ref) -> Ref;
}
/// `kCFStringEncodingUTF8`
const UTF8: u32 = 0x0800_0100;
/// `kCFNumberSInt64Type`
const LONG: isize = 4;

/// Something of the system's that is ours to let go.
struct Own(Ref);

impl Own {
    fn new(what: Ref) -> Option<Self> {
        (!what.is_null()).then_some(Self(what))
    }

    fn text(text: &str) -> Option<Self> {
        let text = CString::new(text).ok()?;
        // SAFETY: a text that ends; it is copied.
        Self::new(unsafe { CFStringCreateWithCString(null(), text.as_ptr(), UTF8) })
    }

    /// The things in it, which live as long as it is held; it has to be a list.
    fn each(&self) -> Vec<Ref> {
        // SAFETY: a list, and places in it.
        let count = unsafe { CFArrayGetCount(self.0) };
        (0..count).map(|at| unsafe { CFArrayGetValueAtIndex(self.0, at) }).filter(|it| !it.is_null()).collect()
    }
}

impl Drop for Own {
    fn drop(&mut self) {
        // SAFETY: ours, and never null.
        unsafe { CFRelease(self.0) };
    }
}

fn text(what: Ref) -> Option<String> {
    let mut room: [c_char; 512] = [0; 512];
    // SAFETY: only of a text, into as much room as is said.
    unsafe {
        let is = !what.is_null() && CFGetTypeID(what) == CFStringGetTypeID();
        let there = is && CFStringGetCString(what, room.as_mut_ptr(), room.len() as isize, UTF8) != 0;
        there.then(|| CStr::from_ptr(room.as_ptr()).to_string_lossy().into_owned())
    }
}

fn number(what: Ref) -> Option<i64> {
    let mut value = 0i64;
    // SAFETY: only of a number, into one of the size that is said.
    unsafe {
        let is = !what.is_null() && CFGetTypeID(what) == CFNumberGetTypeID();
        (is && CFNumberGetValue(what, LONG, (&raw mut value).cast()) != 0).then_some(value)
    }
}

/// What a dictionary says to `key`; nothing if it is none.
fn says(dictionary: Ref, key: &str) -> Ref {
    let Some(key) = Own::text(key) else { return null() };
    // SAFETY: only of a dictionary. The answer lives as long as that.
    unsafe {
        if dictionary.is_null() || CFGetTypeID(dictionary) != CFDictionaryGetTypeID() {
            return null();
        }
        CFDictionaryGetValue(dictionary, key.0)
    }
}

// ── Disks ────────────────────────────────────────────────────────────────────

/// What the Finder calls available: with what the system would clear away by itself.
fn available(at: &Path) -> Option<u64> {
    let path = at.as_os_str().as_bytes();
    // SAFETY: a path as long as is said; the answer is ours to let go.
    let value = unsafe {
        let url = CFURLCreateFromFileSystemRepresentation(null(), path.as_ptr(), path.len() as isize, 1);
        let url = Own::new(url)?;
        let mut value = null();
        let key = kCFURLVolumeAvailableCapacityForImportantUsageKey;
        let told = CFURLCopyResourcePropertyForKey(url.0, key, &mut value, null_mut()) != 0;
        Own::new(value).filter(|_| told)?
    };
    // 0: it doesn't know, as of a disk that isn't Apple's own kind.
    number(value.0).and_then(|bytes| u64::try_from(bytes).ok()).filter(|bytes| *bytes > 0)
}

fn room(at: &Path) -> Option<(u64, u64)> {
    let path = CString::new(at.as_os_str().as_bytes()).ok()?;
    let mut says = std::mem::MaybeUninit::<libc::statfs>::zeroed();
    // SAFETY: a text that ends, and room for the answer.
    let says = unsafe { (libc::statfs(path.as_ptr(), says.as_mut_ptr()) == 0).then(|| says.assume_init()) }?;
    let block = u64::from(says.f_bsize);
    Some((says.f_bavail * block, says.f_blocks * block)).filter(|(_, total)| *total > 0)
}

fn disk(at: &Path, name: &str) -> Option<Disk> {
    let (free, total) = room(at)?;
    Some(Disk { name: name.into(), free: available(at).unwrap_or(free).min(total), total })
}

pub fn home_disk() -> Option<Disk> {
    disk(&crate::sys::home(), "")
}

pub fn disks() -> Vec<Disk> {
    let mut all = vec![std::mem::MaybeUninit::<libc::statfs>::zeroed(); 64];
    let size = std::mem::size_of_val(all.as_slice()) as i32;
    // SAFETY: as much room as is said; what it filled is counted. Without waiting for any of them.
    let count = unsafe { libc::getfsstat(all.as_mut_ptr().cast(), size, libc::MNT_NOWAIT) };
    let others = all.iter().take(count.max(0) as usize).filter_map(|it| {
        // SAFETY: filled by the system, as counted.
        let it = unsafe { it.assume_init_ref() };
        let flags = it.f_flags as i32;
        let ones_own = flags & libc::MNT_LOCAL != 0 && flags & (libc::MNT_RDONLY | libc::MNT_DONTBROWSE) == 0;
        // SAFETY: the system ends its texts.
        let at = unsafe { CStr::from_ptr(it.f_mntonname.as_ptr()) }.to_str().ok()?;
        let name = at.strip_prefix("/Volumes/").filter(|name| ones_own && !name.contains('/'))?;
        disk(Path::new(at), name)
    });
    home_disk().into_iter().chain(others).collect()
}

// ── Battery ──────────────────────────────────────────────────────────────────

pub fn battery() -> Option<Battery> {
    // SAFETY: both are ours to let go; what is said of a source lives as long as the first.
    let (info, list) = unsafe {
        let info = Own::new(IOPSCopyPowerSourcesInfo())?;
        let list = Own::new(IOPSCopyPowerSourcesList(info.0))?;
        (info, list)
    };
    list.each().into_iter().find_map(|source| {
        // SAFETY: as above.
        let about = unsafe { IOPSGetPowerSourceDescription(info.0, source) };
        if text(says(about, "Type")).as_deref() != Some("InternalBattery") {
            return None;
        }
        let (now, full) = (number(says(about, "Current Capacity"))?, number(says(about, "Max Capacity"))?);
        let plugged = text(says(about, "Power Source State")).as_deref() == Some("AC Power");
        // -1 while the system is still at it.
        let minutes = number(says(about, if plugged { "Time to Full Charge" } else { "Time to Empty" }));
        Some(Battery {
            level: (now * 100 / full.max(1)).clamp(0, 100) as u8,
            plugged,
            minutes: minutes.and_then(|minutes| u32::try_from(minutes).ok()).filter(|minutes| *minutes > 0),
        })
    })
}

// ── Network ──────────────────────────────────────────────────────────────────

pub fn network() -> Option<Found> {
    let interface = way_out()?;
    Some(Found { wifi: is_wifi(&interface), through: counted(&interface), ..Found::default() })
}

/// The interface most goes out by.
fn way_out() -> Option<String> {
    ["State:/Network/Global/IPv4", "State:/Network/Global/IPv6"].iter().find_map(|key| {
        let key = Own::text(key)?;
        // SAFETY: without a store of one's own it takes one for this question. The answer is ours to let go.
        let about = Own::new(unsafe { SCDynamicStoreCopyValue(null(), key.0) })?;
        text(says(about.0, "PrimaryInterface"))
    })
}

fn is_wifi(interface: &str) -> Option<bool> {
    // SAFETY: ours to let go; what is asked of each lives as long.
    let all = Own::new(unsafe { SCNetworkInterfaceCopyAll() })?;
    let named = |it: &Ref| text(unsafe { SCNetworkInterfaceGetBSDName(*it) }).as_deref() == Some(interface);
    let it = all.each().into_iter().find(named)?;
    text(unsafe { SCNetworkInterfaceGetInterfaceType(it) }).map(|kind| kind == "IEEE80211")
}

/// What has gone through it. The numbers begin anew after four gigabytes.
fn counted(interface: &str) -> Option<(String, u64, u64)> {
    let mut all: *mut libc::ifaddrs = null_mut();
    // SAFETY: a list of the system's, gone through once and given back.
    unsafe {
        if libc::getifaddrs(&mut all) != 0 {
            return None;
        }
        let (mut at, mut found) = (all, None);
        while let Some(it) = at.as_ref() {
            let link = !it.ifa_addr.is_null() && i32::from((*it.ifa_addr).sa_family) == libc::AF_LINK;
            if link && !it.ifa_data.is_null() && CStr::from_ptr(it.ifa_name).to_bytes() == interface.as_bytes() {
                let data = &*it.ifa_data.cast::<libc::if_data>();
                found = Some((interface.to_string(), u64::from(data.ifi_ibytes), u64::from(data.ifi_obytes)));
                break;
            }
            at = it.ifa_next;
        }
        libc::freeifaddrs(all);
        found
    }
}
