//! What a display is called, so that the island finds the one it was put on again after a restart, or once that is
//! plugged in anew. Its own identity goes into a hash: nobody needs to read a monitor's serial number in the
//! settings. Two of the same kind that say no more of themselves are told apart from left to right.

use tauri::Monitor;

/// FNV-1a: the same on every computer and in every version.
fn hashed(identity: &str) -> String {
    let hash = identity
        .bytes()
        .fold(0xcbf2_9ce4_8422_2325_u64, |hash, byte| (hash ^ u64::from(byte)).wrapping_mul(0x0000_0100_0000_01b3));
    format!("{hash:016x}")
}

/// The names of displays with these identities, each at (x, y).
fn named(displays: &[(String, (i32, i32))]) -> Vec<String> {
    displays
        .iter()
        .map(|(identity, at)| {
            let before = displays.iter().filter(|(other, there)| other == identity && there < at).count();
            match before {
                0 => hashed(identity),
                n => format!("{}-{}", hashed(identity), n + 1),
            }
        })
        .collect()
}

/// Each display's name, in the order they are given.
pub fn names(monitors: &[Monitor]) -> Vec<String> {
    let all: Vec<_> = monitors.iter().map(|m| (identity(m), (m.position().x, m.position().y))).collect();
    named(&all)
}

/// The display of this name, if it is there.
pub fn called<'a>(monitors: &'a [Monitor], name: &str) -> Option<&'a Monitor> {
    names(monitors).iter().position(|own| own == name).map(|at| &monitors[at])
}

/// Windows: the monitor's own device path. `\\.\DISPLAY1` is only the socket's number, and changes hands.
#[cfg(windows)]
fn identity(monitor: &Monitor) -> String {
    use windows::core::HSTRING;
    use windows::Win32::Graphics::Gdi::{EnumDisplayDevicesW, DISPLAY_DEVICEW};
    use windows::Win32::UI::WindowsAndMessaging::EDD_GET_DEVICE_INTERFACE_NAME;
    let socket = monitor.name().cloned().unwrap_or_default();
    let mut device = DISPLAY_DEVICEW { cb: std::mem::size_of::<DISPLAY_DEVICEW>() as u32, ..Default::default() };
    // SAFETY: the name ends in a zero, and the answer goes into the struct above, whose size it has been told.
    let told = unsafe { EnumDisplayDevicesW(&HSTRING::from(&socket), 0, &mut device, EDD_GET_DEVICE_INTERFACE_NAME) };
    let end = device.DeviceID.iter().position(|&c| c == 0).unwrap_or(device.DeviceID.len());
    let path = String::from_utf16_lossy(&device.DeviceID[..end]);
    if told.as_bool() && !path.is_empty() {
        path
    } else {
        socket
    }
}

/// macOS: maker, model and serial number, of the display that lies there.
#[cfg(target_os = "macos")]
fn identity(monitor: &Monitor) -> String {
    use objc2_foundation::NSRect;
    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGGetActiveDisplayList(max: u32, displays: *mut u32, count: *mut u32) -> i32;
        fn CGDisplayBounds(display: u32) -> NSRect;
        fn CGDisplayVendorNumber(display: u32) -> u32;
        fn CGDisplayModelNumber(display: u32) -> u32;
        fn CGDisplaySerialNumber(display: u32) -> u32;
    }
    let (mut ids, mut count) = ([0u32; 16], 0u32);
    // SAFETY: the list holds as many ids as it is said to.
    if unsafe { CGGetActiveDisplayList(ids.len() as u32, ids.as_mut_ptr(), &mut count) } != 0 {
        return monitor.name().cloned().unwrap_or_default();
    }
    let (at, k) = (monitor.position(), monitor.scale_factor());
    let (x, y) = (f64::from(at.x) / k, f64::from(at.y) / k);
    ids[..count as usize]
        .iter()
        .find_map(|&id| {
            // SAFETY: questions about a display from the list.
            unsafe {
                let bounds = CGDisplayBounds(id);
                let here = (bounds.origin.x - x).abs() < 1.0 && (bounds.origin.y - y).abs() < 1.0;
                here.then(|| {
                    let of = (CGDisplayVendorNumber(id), CGDisplayModelNumber(id), CGDisplaySerialNumber(id));
                    format!("{}/{}/{}", of.0, of.1, of.2)
                })
            }
        })
        .unwrap_or_else(|| monitor.name().cloned().unwrap_or_default())
}

/// Linux: the socket it is plugged into, which is what X11 calls it.
#[cfg(target_os = "linux")]
fn identity(monitor: &Monitor) -> String {
    monitor.name().cloned().unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_display_keeps_its_name_and_two_alike_have_one_each() {
        let path = |n: u8| format!(r"\\?\DISPLAY#DELA0F5#5&{n}#{{e6f07b5f}}");
        let two = [(path(1), (0, 0)), (path(2), (1920, 0))];
        let names = named(&two);
        assert_eq!(names[0], "30a9b20c1fa7db55", "it is in people's settings: it never changes");
        assert_ne!(names[0], names[1]);
        assert_eq!(
            named(&[two[1].clone(), two[0].clone()]),
            [names[1].clone(), names[0].clone()],
            "whatever the order"
        );
        assert_eq!(named(&two[1..]), names[1..], "and with the other one gone");
        // Two that say nothing of themselves: the left one and the right one.
        let alike = [("HDMI".to_string(), (1920, 0)), ("HDMI".to_string(), (0, 0))];
        let names = named(&alike);
        assert_eq!(names[0], format!("{}-2", names[1]));
    }
}
