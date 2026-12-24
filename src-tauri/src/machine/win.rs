//! Windows: the name of a network comes from the list Windows itself keeps of them (`INetworkListManager`).
//! The functions for Wi-Fi would ask the user whether Nobi may know where they are.

use windows::core::{Interface, Result, PCWSTR};
use windows::Win32::NetworkManagement::IpHelper::{
    ConvertInterfaceGuidToLuid, GetIfEntry2, IF_TYPE_ETHERNET_CSMACD, IF_TYPE_IEEE80211, MIB_IF_ROW2,
};
use windows::Win32::Networking::NetworkListManager::{INetworkConnection, INetworkListManager, NetworkListManager};
use windows::Win32::Storage::FileSystem::{
    GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW,
};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

use super::{Battery, Disk, Found};

// ── Disks ────────────────────────────────────────────────────────────────────

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain([0]).collect()
}

fn room(root: &str, name: String) -> Option<Disk> {
    let root = wide(root);
    let (mut free, mut total) = (0, 0);
    // SAFETY: a text that ends, and two numbers to fill.
    unsafe { GetDiskFreeSpaceExW(PCWSTR(root.as_ptr()), Some(&mut free), Some(&mut total), None) }.ok()?;
    (total > 0).then_some(Disk { name, free, total })
}

/// "C:\" for the disk the user's folder is on.
fn home() -> String {
    let home = crate::sys::home().to_string_lossy().into_owned();
    match home.as_bytes() {
        [letter, b':', ..] if letter.is_ascii_alphabetic() => format!("{}:\\", letter.to_ascii_uppercase() as char),
        _ => home,
    }
}

pub fn home_disk() -> Option<Disk> {
    room(&home(), String::new())
}

/// Built in, or plugged in: not a network's, which can hold up whoever asks when it is gone.
const REMOVABLE: u32 = 2;
const FIXED: u32 = 3;

pub fn disks() -> Vec<Disk> {
    let home = home();
    // SAFETY: nothing is handed in.
    let there = unsafe { GetLogicalDrives() };
    let roots = (0..26u8).filter(|at| there >> at & 1 == 1).map(|at| format!("{}:\\", (b'A' + at) as char));
    let others = roots.filter(|root| *root != home).filter_map(|root| {
        let path = wide(&root);
        // SAFETY: a text that ends.
        let kind = unsafe { GetDriveTypeW(PCWSTR(path.as_ptr())) };
        if kind != FIXED && kind != REMOVABLE {
            return None;
        }
        let mut label = [0u16; 64];
        // SAFETY: as much room as is said.
        let named = unsafe { GetVolumeInformationW(PCWSTR(path.as_ptr()), Some(&mut label), None, None, None, None) };
        let label = String::from_utf16_lossy(&label);
        let label = label.split('\0').next().filter(|label| named.is_ok() && !label.is_empty());
        let letter = &root[..2];
        room(&root, label.map_or_else(|| letter.to_string(), |label| format!("{label} ({letter})")))
    });
    home_disk().into_iter().chain(others).collect()
}

// ── Battery ──────────────────────────────────────────────────────────────────

pub fn battery() -> Option<Battery> {
    let mut power = SYSTEM_POWER_STATUS::default();
    // SAFETY: it fills what it is given.
    unsafe { GetSystemPowerStatus(&mut power) }.ok()?;
    told(&power)
}

fn told(power: &SYSTEM_POWER_STATUS) -> Option<Battery> {
    // 128: there is none; 255: nobody knows.
    if power.BatteryFlag & 128 != 0 || power.BatteryLifePercent > 100 {
        return None;
    }
    let plugged = power.ACLineStatus != 0;
    let minutes = (!plugged && power.BatteryLifeTime != u32::MAX).then_some(power.BatteryLifeTime / 60);
    Some(Battery { level: power.BatteryLifePercent, plugged, minutes })
}

// ── Network ──────────────────────────────────────────────────────────────────

pub fn network() -> Option<Found> {
    best(connections().unwrap_or_default().into_iter().filter_map(|it| about(&it).ok()).collect())
}

fn connections() -> Result<Vec<INetworkConnection>> {
    let mut all = Vec::new();
    // SAFETY: the class and its interface belong together; each answer has room for one.
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let manager: INetworkListManager = CoCreateInstance(&NetworkListManager, None, CLSCTX_ALL)?;
        let each = manager.GetNetworkConnections()?;
        for _ in 0..32 {
            let (mut next, mut got) = ([None], 0);
            if each.Next(&mut next, Some(&mut got)).is_err() || got == 0 {
                break;
            }
            all.extend(next[0].take());
        }
    }
    Ok(all)
}

/// A connection, whether it is a real one, and what the system calls its network.
struct Way {
    found: Found,
    /// Not a tunnel, and not a switch between programs.
    real: bool,
}

fn about(connection: &INetworkConnection) -> Result<Way> {
    // SAFETY: questions to an object that is held; the row is as large as the system fills it.
    unsafe {
        debug_assert!(!connection.as_raw().is_null());
        let online = connection.IsConnectedToInternet()?.as_bool();
        let name = connection.GetNetwork()?.GetName()?.to_string();
        let mut row = MIB_IF_ROW2::default();
        let known = ConvertInterfaceGuidToLuid(&connection.GetAdapterId()?, &mut row.InterfaceLuid).is_ok()
            && GetIfEntry2(&mut row).is_ok();
        let real = known && [IF_TYPE_IEEE80211, IF_TYPE_ETHERNET_CSMACD].contains(&row.Type);
        Ok(Way {
            found: Found {
                name: (!name.is_empty()).then_some(name),
                wifi: known.then_some(row.Type == IF_TYPE_IEEE80211),
                online: Some(online),
                through: known.then(|| (format!("{:?}", row.InterfaceGuid), row.InOctets, row.OutOctets)),
                air: None,
            },
            real,
        })
    }
}

/// The one with internet before one without, a real one before a tunnel, and of those the one most went through.
fn best(mut ways: Vec<Way>) -> Option<Found> {
    let through = |way: &Way| way.found.through.as_ref().map_or(0, |(_, down, up)| down + up);
    ways.sort_by_key(|way| (way.found.online == Some(true), way.real, through(way)));
    let air = ways.iter().rev().find(|way| way.found.wifi == Some(true)).and_then(|way| way.found.name.clone());
    ways.pop().map(|way| Found { air, ..way.found })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_battery_that_is_not_there_is_none() {
        let power = |flag: u8, percent: u8, cable: u8, seconds: u32| SYSTEM_POWER_STATUS {
            BatteryFlag: flag,
            BatteryLifePercent: percent,
            ACLineStatus: cable,
            BatteryLifeTime: seconds,
            ..Default::default()
        };
        assert_eq!(told(&power(128, 255, 1, u32::MAX)), None);
        assert_eq!(told(&power(255, 255, 255, u32::MAX)), None);
        assert_eq!(told(&power(0, 62, 0, 7_290)), Some(Battery { level: 62, plugged: false, minutes: Some(121) }));
        assert_eq!(told(&power(8, 100, 1, u32::MAX)), Some(Battery { level: 100, plugged: true, minutes: None }));
    }

    #[test]
    fn the_network_is_the_real_one_with_internet() {
        let way = |name: &str, wifi: bool, online: bool, real: bool, bytes: u64| Way {
            found: Found {
                name: Some(name.into()),
                wifi: Some(wifi),
                online: Some(online),
                through: Some((name.into(), bytes, 0)),
                air: None,
            },
            real,
        };
        let found = best(vec![
            way("Şirket VPN", false, true, false, 90),
            way("Ev 5G", true, true, true, 80),
            way("vEthernet", false, false, true, 99),
        ])
        .unwrap();
        assert_eq!((found.name.as_deref(), found.air.as_deref()), (Some("Ev 5G"), Some("Ev 5G")));
        let both = best(vec![way("Ev 5G", true, true, true, 3), way("Ağ 2", false, true, true, 80)]).unwrap();
        assert_eq!(
            (both.name.as_deref(), both.air.as_deref()),
            (Some("Ağ 2"), Some("Ev 5G")),
            "a cable, and the air as well"
        );
        assert!(best(Vec::new()).is_none());
    }
}
