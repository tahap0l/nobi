//! Linux: disks out of the list of what is mounted, the battery out of `/sys`, and the network out of
//! NetworkManager, or where that doesn't run out of the kernel's own files.

use std::ffi::CString;
use std::os::unix::ffi::OsStrExt;
use std::path::Path;
use std::time::Duration;

use dbus::arg::Get;
use dbus::blocking::stdintf::org_freedesktop_dbus::Properties;
use dbus::blocking::Connection;

use super::{Battery, Disk, Found};

// ── Disks ────────────────────────────────────────────────────────────────────

/// What a disk of one's own is made as. Not a network's, which can hold up whoever asks when it is gone,
/// and not what only looks like one.
const KINDS: [&str; 14] = [
    "bcachefs", "btrfs", "exfat", "ext2", "ext3", "ext4", "f2fs", "fuseblk", "jfs", "ntfs", "ntfs3", "vfat", "xfs",
    "zfs",
];

/// Something mounted that a user may fill: where, and which it is.
#[derive(Debug, PartialEq)]
struct Mount {
    at: String,
    source: String,
}

/// `/proc/self/mountinfo`: "36 35 98:0 /root /mnt rw,noatime shared:1 - ext4 /dev/sda1 rw"
fn mounts(info: &str) -> Vec<Mount> {
    let plain = |text: &str| text.replace("\\040", " ").replace("\\011", "\t").replace("\\134", "\\");
    let mut all: Vec<Mount> = Vec::new();
    for line in info.lines() {
        let Some((where_, what)) = line.split_once(" - ") else { continue };
        let mut where_ = where_.split(' ').skip(4);
        let (Some(at), Some(how)) = (where_.next(), where_.next()) else { continue };
        let mut what = what.split(' ');
        let (Some(kind), Some(source)) = (what.next(), what.next()) else { continue };
        let read_only = how.split(',').any(|option| option == "ro");
        let systems =
            ["/boot", "/efi", "/snap", "/var/", "/run/", "/etc/", "/usr/"].iter().any(|its| at.starts_with(its));
        let media = at.starts_with("/run/media/");
        if read_only || systems && !media || !KINDS.contains(&kind) {
            continue;
        }
        // One disk may be mounted in several places: the first counts.
        if !all.iter().any(|known| known.source == source) {
            all.push(Mount { at: plain(at), source: source.into() });
        }
    }
    all
}

fn room(at: &Path, name: &str) -> Option<Disk> {
    let at = CString::new(at.as_os_str().as_bytes()).ok()?;
    let mut says = std::mem::MaybeUninit::<libc::statvfs>::zeroed();
    // SAFETY: a text that ends, and room for the answer.
    let says = unsafe { (libc::statvfs(at.as_ptr(), says.as_mut_ptr()) == 0).then(|| says.assume_init()) }?;
    let block = says.f_frsize as u64;
    let (free, total) = (says.f_bavail as u64 * block, says.f_blocks as u64 * block);
    (total > 0).then(|| Disk { name: name.into(), free: free.min(total), total })
}

pub fn home_disk() -> Option<Disk> {
    room(&crate::sys::home(), "")
}

pub fn disks() -> Vec<Disk> {
    let all = mounts(&std::fs::read_to_string("/proc/self/mountinfo").unwrap_or_default());
    let home = crate::sys::home();
    // The one that lies nearest above the user's folder.
    let own = all.iter().filter(|m| home.starts_with(&m.at)).max_by_key(|m| m.at.len()).map(|m| m.source.clone());
    let others = all.iter().filter(|m| Some(&m.source) != own.as_ref()).filter_map(|m| {
        let name = m.at.rsplit('/').next().filter(|name| !name.is_empty()).unwrap_or("/");
        room(Path::new(&m.at), name)
    });
    home_disk().into_iter().chain(others).collect()
}

// ── Battery ──────────────────────────────────────────────────────────────────

pub fn battery() -> Option<Battery> {
    battery_in(Path::new("/sys/class/power_supply"))
}

/// Some computers have two: what both have, of what both hold.
fn battery_in(root: &Path) -> Option<Battery> {
    let (mut now, mut full, mut flows, mut levels) = (0.0, 0.0, 0.0, Vec::new());
    let (mut empties, mut cable) = (false, false);
    for supply in std::fs::read_dir(root).ok()?.flatten() {
        let says =
            |what: &str| std::fs::read_to_string(supply.path().join(what)).unwrap_or_default().trim().to_string();
        let number = |what: &str| says(what).parse::<f64>().ok();
        // A mouse or a headset has a battery as well.
        if says("scope") == "Device" {
            continue;
        }
        if says("type") != "Battery" {
            cable |= says("online") == "1";
            continue;
        }
        let Some(level) = number("capacity") else { continue };
        levels.push(level);
        empties |= says("status") == "Discharging";
        // In energy, or in charge: which of them, no matter, as long as it is the same throughout.
        now += number("energy_now").or_else(|| number("charge_now")).unwrap_or(level);
        full += number("energy_full").or_else(|| number("charge_full")).unwrap_or(100.0);
        flows += number("power_now").or_else(|| number("current_now")).unwrap_or(0.0).abs();
    }
    if levels.is_empty() {
        return None;
    }
    let level = if levels.len() == 1 { levels[0] } else { now / full.max(1.0) * 100.0 };
    let plugged = cable || !empties;
    let to_go = if plugged { full - now } else { now };
    let minutes = (flows > 0.0 && to_go > 0.0).then(|| (to_go / flows * 60.0).round()).filter(|m| *m < 48.0 * 60.0);
    Some(Battery { level: level.clamp(0.0, 100.0).round() as u8, plugged, minutes: minutes.map(|m| m as u32) })
}

// ── Network ──────────────────────────────────────────────────────────────────

const PATIENCE: Duration = Duration::from_millis(400);
const MANAGER: &str = "org.freedesktop.NetworkManager";

pub fn network() -> Option<Found> {
    let told = managed();
    let interface = told.as_ref().and_then(|(_, interface)| interface.clone()).or_else(way_out);
    let mut found = match told {
        Some((found, _)) => found,
        // Nobody manages it: the kernel knows a way out, and no more.
        None => Found::default(),
    };
    let interface = interface?;
    let folder = Path::new("/sys/class/net").join(&interface);
    let count = |what: &str| std::fs::read_to_string(folder.join("statistics").join(what)).ok()?.trim().parse().ok();
    found.wifi = found.wifi.or_else(|| folder.exists().then(|| folder.join("wireless").exists()));
    found.through = count("rx_bytes").zip(count("tx_bytes")).map(|(down, up)| (interface, down, up));
    Some(found)
}

type Path_ = dbus::Path<'static>;

fn ask<T: for<'a> Get<'a> + 'static>(bus: &Connection, path: &str, of: &str, what: &str) -> Option<T> {
    bus.with_proxy(MANAGER, path.to_string(), PATIENCE).get(&format!("{MANAGER}{of}"), what).ok()
}

/// What NetworkManager says of the connection that comes first, and which interface that is.
fn managed() -> Option<(Found, Option<String>)> {
    const ACTIVE: &str = ".Connection.Active";
    let bus = Connection::new_system().ok()?;
    let itself = "/org/freedesktop/NetworkManager";
    // 1 none, 2 a page to sign in at, 3 not all of it, 4 all of it.
    let online = match ask::<u32>(&bus, itself, "", "Connectivity")? {
        4 => Some(true),
        1..=3 => Some(false),
        _ => None,
    };
    let is_wifi = |way: &Path_| ask::<String>(&bus, way, ACTIVE, "Type").map(|kind| kind == "802-11-wireless");
    // As it calls itself: the connection may have been given another name.
    let in_the_air = |way: &Path_| {
        let point: Path_ = ask(&bus, way, ACTIVE, "SpecificObject")?;
        let name: Vec<u8> = ask(&bus, &point, ".AccessPoint", "Ssid")?;
        Some(String::from_utf8_lossy(&name).into_owned())
    };
    let named = |way: &Path_| {
        let own = || ask::<String>(&bus, way, ACTIVE, "Id");
        in_the_air(way).or_else(own).filter(|name| !name.is_empty())
    };
    let ways: Vec<Path_> = ask(&bus, itself, "", "ActiveConnections").unwrap_or_default();
    let air = ways.iter().find(|way| is_wifi(way) == Some(true)).and_then(named);
    let first = ask::<Path_>(&bus, itself, "", "PrimaryConnection").filter(|first| &**first != "/");
    let Some(first) = first else { return Some((Found { online, air, ..Found::default() }, None)) };
    let interface = ask::<Vec<Path_>>(&bus, &first, ACTIVE, "Devices")
        .and_then(|devices| ask::<String>(&bus, devices.first()?, ".Device", "Interface"));
    let found = Found { name: named(&first), wifi: is_wifi(&first), online, through: None, air };
    Some((found, interface))
}

/// The interface everything goes out by that has no nearer way.
fn way_out() -> Option<String> {
    default_route(&std::fs::read_to_string("/proc/net/route").ok()?)
}

fn default_route(table: &str) -> Option<String> {
    let mut ways: Vec<(u32, &str)> = table
        .lines()
        .skip(1)
        .filter_map(|line| {
            let parts: Vec<&str> = line.split_whitespace().collect();
            let everywhere = parts.get(1) == Some(&"00000000") && parts.get(7) == Some(&"00000000");
            everywhere.then(|| Some((parts.get(6)?.parse().ok()?, *parts.first()?))).flatten()
        })
        .collect();
    ways.sort_unstable();
    ways.first().map(|(_, interface)| (*interface).to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_disk_is_what_a_user_can_fill() {
        let info = "\
22 1 259:2 / / rw,relatime shared:1 - ext4 /dev/nvme0n1p2 rw
23 22 0:21 / /proc rw,nosuid - proc proc rw
24 22 259:1 / /boot/efi rw,relatime - vfat /dev/nvme0n1p1 rw
25 22 7:1 / /snap/firefox/4848 ro,nodev - squashfs /dev/loop1 ro
26 22 259:3 / /home rw,relatime - btrfs /dev/nvme0n1p3 rw,subvol=/@home
27 22 259:3 /@log /var/log rw,relatime - btrfs /dev/nvme0n1p3 rw,subvol=/@log
28 22 0:52 / /mnt/nas rw,relatime - cifs //nas/film rw
29 22 0:53 / /mnt/uzak rw,nosuid - fuse.sshfs a@b:/ rw
30 22 8:17 / /run/media/ay\u{15f}e/Yaz\\040foto rw,nosuid - exfat /dev/sdb1 rw
31 22 8:33 / /media/a/CD ro,nosuid - iso9660 /dev/sr0 ro";
        let at: Vec<String> = mounts(info).into_iter().map(|mount| mount.at).collect();
        assert_eq!(at, ["/", "/home", "/run/media/ay\u{15f}e/Yaz foto"]);
    }

    /// Batteries as they stand in `/sys/class/power_supply`, each with its files.
    fn with(name: &str, supplies: &[(&str, &[(&str, &str)])]) -> Option<Battery> {
        let root = std::env::temp_dir().join(format!("nobi-machine-{name}-{}", std::process::id()));
        for (supply, files) in supplies {
            std::fs::create_dir_all(root.join(supply)).unwrap();
            for (file, says) in *files {
                std::fs::write(root.join(supply).join(file), format!("{says}\n")).unwrap();
            }
        }
        let battery = battery_in(&root);
        let _ = std::fs::remove_dir_all(&root);
        battery
    }

    #[test]
    fn a_battery_says_how_much_and_how_long() {
        let empties: &[(&str, &str)] = &[
            ("type", "Battery"),
            ("status", "Discharging"),
            ("capacity", "62"),
            ("energy_now", "31000000"),
            ("energy_full", "50000000"),
            ("power_now", "10000000"),
        ];
        let mouse: &[(&str, &str)] = &[("type", "Battery"), ("scope", "Device"), ("capacity", "8")];
        let pulled: &[(&str, &str)] = &[("type", "Mains"), ("online", "0")];
        assert_eq!(
            with("one", &[("BAT0", empties), ("mouse", mouse), ("AC", pulled)]),
            Some(Battery { level: 62, plugged: false, minutes: Some(186) })
        );
        let fills: &[(&str, &str)] = &[
            ("type", "Battery"),
            ("status", "Charging"),
            ("capacity", "50"),
            ("charge_now", "2000000"),
            ("charge_full", "4000000"),
            ("current_now", "1000000"),
        ];
        let cable: &[(&str, &str)] = &[("type", "Mains"), ("online", "1")];
        assert_eq!(
            with("cable", &[("BAT0", fills), ("AC", cable)]),
            Some(Battery { level: 50, plugged: true, minutes: Some(120) })
        );
        let second: &[(&str, &str)] = &[
            ("type", "Battery"),
            ("status", "Not charging"),
            ("capacity", "100"),
            ("energy_now", "20000000"),
            ("energy_full", "20000000"),
            ("power_now", "0"),
        ];
        let two = with("two", &[("BAT0", empties), ("BAT1", second)]).unwrap();
        assert_eq!((two.level, two.plugged), (73, false), "51 of 70 Wh");
        assert_eq!(with("desk", &[("mouse", mouse), ("AC", cable)]), None);
        assert_eq!(battery_in(Path::new("/nowhere")), None);
    }

    #[test]
    fn the_way_out_is_the_one_that_costs_least() {
        let table = "Iface\tDestination\tGateway\tFlags\tRefCnt\tUse\tMetric\tMask\tMTU\tWindow\tIRTT
wlp2s0\t00000000\t0101A8C0\t0003\t0\t0\t600\t00000000\t0\t0\t0
enp3s0\t00000000\t0101A8C0\t0003\t0\t0\t100\t00000000\t0\t0\t0
enp3s0\t0001A8C0\t00000000\t0001\t0\t0\t100\t00FFFFFF\t0\t0\t0";
        assert_eq!(default_route(table).as_deref(), Some("enp3s0"));
        assert_eq!(default_route("Iface\tDestination\n"), None);
    }
}
