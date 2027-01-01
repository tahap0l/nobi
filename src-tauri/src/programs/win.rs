//! Windows: the list the system itself keeps has every process, the services among them, with what each
//! spent and how much of its memory is its own. No process has to be opened for that.

use std::collections::{HashMap, HashSet};
use std::ffi::c_void;
use std::io::Read;
use std::path::Path;

use sysinfo::System;
use windows::core::{w, PCWSTR};
use windows::Wdk::System::SystemInformation::{NtQuerySystemInformation, SystemProcessInformation};
use windows::Win32::Foundation::{ERROR_INSUFFICIENT_BUFFER, NO_ERROR, STATUS_INFO_LENGTH_MISMATCH, UNICODE_STRING};
use windows::Win32::NetworkManagement::IpHelper::{GetExtendedTcpTable, TCP_TABLE_OWNER_PID_LISTENER};
use windows::Win32::Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

use super::ports::in_tcp_table;
use super::{Kind, Process, Row, Strain, SHELLS};
use crate::focus;

/// The list has the services as well, and what they take.
pub const TELLS_ALL: bool = true;

pub struct Reader {
    room: Vec<u64>,
    known: HashMap<(u32, u64), Kind>,
    /// What the makers call their programs, by the file.
    names: HashMap<String, String>,
}

/// `SYSTEM_PROCESS_INFORMATION`, as far as it is read. The part Microsoft calls reserved has been the same
/// since Windows 7: the Task Manager lives on it.
#[repr(C)]
struct Entry {
    /// So many bytes on; 0: the last one.
    next: u32,
    threads: u32,
    own_memory: i64,
    hard_faults: u32,
    most_threads: u32,
    cycles: u64,
    /// These three in steps of 100 ns.
    began: i64,
    user: i64,
    kernel: i64,
    image: UNICODE_STRING,
    priority: i32,
    pid: *mut c_void,
    parent: *mut c_void,
    handles: u32,
    session: u32,
}

/// What the list says of one.
struct Listed {
    pid: u32,
    parent: u32,
    session: u32,
    began: u64,
    spent: u64,
    memory: u64,
    image: String,
}

impl Reader {
    pub fn new() -> Option<Self> {
        Some(Self { room: vec![0; 64 * 1024], known: HashMap::new(), names: HashMap::new() })
    }

    fn list(&mut self) -> Vec<Listed> {
        for _ in 0..6 {
            let (size, mut wanted) = ((self.room.len() * 8) as u32, 0);
            // SAFETY: as much room as is said.
            let answer = unsafe {
                NtQuerySystemInformation(SystemProcessInformation, self.room.as_mut_ptr().cast(), size, &mut wanted)
            };
            if answer.is_ok() {
                return self.entries();
            }
            if answer != STATUS_INFO_LENGTH_MISMATCH {
                return Vec::new();
            }
            // Some more: others begin while this one asks.
            self.room = vec![0; (wanted.max(size) as usize + 64 * 1024).div_ceil(8)];
        }
        Vec::new()
    }

    fn entries(&self) -> Vec<Listed> {
        let (mut all, mut at) = (Vec::new(), 0usize);
        let whole = self.room.len() * 8;
        while at + std::mem::size_of::<Entry>() <= whole {
            // SAFETY: inside the room, at a place the system named, which keeps to eight bytes. The name lies in
            // the same room.
            let (entry, image) = unsafe {
                let entry = &*self.room.as_ptr().cast::<u8>().add(at).cast::<Entry>();
                let letters = usize::from(entry.image.Length) / 2;
                let image = if entry.image.Buffer.is_null() {
                    String::new()
                } else {
                    String::from_utf16_lossy(std::slice::from_raw_parts(entry.image.Buffer.0, letters))
                };
                (entry, image)
            };
            all.push(Listed {
                pid: entry.pid as usize as u32,
                parent: entry.parent as usize as u32,
                session: entry.session,
                began: entry.began.max(0) as u64,
                spent: (entry.user.max(0) as u64 + entry.kernel.max(0) as u64) / 10_000,
                memory: entry.own_memory.max(0) as u64,
                image,
            });
            if entry.next == 0 {
                break;
            }
            at += entry.next as usize;
        }
        all
    }

    pub fn read(&mut self) -> Vec<Process> {
        let all = self.list();
        let me = std::process::id();
        let session = all.iter().find(|p| p.pid == me).map_or(u32::MAX, |p| p.session);
        let mut before = std::mem::take(&mut self.known);
        let mut processes = Vec::with_capacity(all.len());
        // 0 is what the processor does when there is nothing to do.
        for p in all.into_iter().filter(|p| p.pid != 0) {
            let id = (p.pid, p.began);
            let kind = before.remove(&id).unwrap_or_else(|| self.kind_of(&p, session));
            self.known.insert(id, kind.clone());
            let Listed { pid, parent, began, spent, memory, .. } = p;
            processes.push(Process { pid, parent, began, spent, memory, kind });
        }
        processes
    }

    fn kind_of(&mut self, p: &Listed, session: u32) -> Kind {
        let ours = ["nobi.exe", "nobi-hook.exe"].iter().any(|name| p.image.eq_ignore_ascii_case(name));
        if p.pid == std::process::id() || ours {
            return Kind::Nobi;
        }
        // The Linux inside Windows, whatever runs in it: a machine of its own, whose file nobody may name.
        if ["vmmem", "vmmemwsl"].contains(&p.image.trim_end_matches(".exe").to_ascii_lowercase().as_str()) {
            return Kind::App { home: "wsl".into(), name: "Linux (WSL)".into() };
        }
        let path = (p.session == session).then(|| focus::program_of(p.pid)).flatten();
        let Some(path) = path else { return Kind::System };
        let windows = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        let names = &mut self.names;
        sort(
            &path.to_string_lossy(),
            &windows.to_string_lossy(),
            || is_windowed(&path),
            |file| names.entry(file.to_string()).or_insert_with(|| told_name(file).unwrap_or_default()).clone(),
        )
    }

    pub fn strain(&mut self, system: &System) -> Strain {
        let mut power = SYSTEM_POWER_STATUS::default();
        // SAFETY: it fills what it is given.
        let saving = unsafe { GetSystemPowerStatus(&mut power) }.is_ok() && power.SystemStatusFlag == 1;
        let (left, all) = (system.available_memory(), system.total_memory());
        Strain { short: all > 0 && left < all / 100 * 8, hot: false, saving }
    }
}

/// Programs in the system's own folder that somebody opens and closes.
const OPENED: [&str; 8] = [
    "notepad.exe",
    "mspaint.exe",
    "taskmgr.exe",
    "mstsc.exe",
    "charmap.exe",
    "perfmon.exe",
    "regedit.exe",
    "winver.exe",
];
/// The page of a program that is made of pages, as Nobi is.
const HELPERS: [&str; 2] = ["msedgewebview2.exe", "crashpad_handler.exe"];

/// `windowed`: it is made to have windows, and not for a console. `name`: what its maker calls it.
fn sort(path: &str, windows: &str, windowed: impl Fn() -> bool, mut name: impl FnMut(&str) -> String) -> Kind {
    let file = path.rsplit('\\').next().unwrap_or(path);
    let small = file.to_ascii_lowercase();
    let bare = small.strip_suffix(".exe").unwrap_or(&small);
    if SHELLS.contains(&bare) || ["cmd", "powershell"].contains(&bare) {
        return Kind::Shell(bare.into());
    }
    if HELPERS.contains(&small.as_str()) {
        return Kind::Helper;
    }
    let systems = path.get(..windows.len()).is_some_and(|start| start.eq_ignore_ascii_case(windows))
        && path[windows.len()..].starts_with('\\');
    if systems && !OPENED.contains(&small.as_str()) {
        return Kind::System;
    }
    let plain = file.get(..bare.len()).unwrap_or(file);
    if !windowed() {
        return Kind::Tool(plain.into());
    }
    let named = name(path);
    Kind::App { home: path.to_ascii_lowercase(), name: if named.is_empty() { plain.into() } else { named } }
}

/// What one process is, for whoever has its window.
pub fn kind(pid: u32) -> Option<Kind> {
    if pid == std::process::id() {
        return Some(Kind::Nobi);
    }
    let path = focus::program_of(pid)?;
    let windows = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
    let name = |file: &str| told_name(file).unwrap_or_default();
    Some(sort(&path.to_string_lossy(), &windows.to_string_lossy(), || true, name))
}

/// Whether a program is made for windows, and not for a console: its own file says so.
fn is_windowed(path: &Path) -> bool {
    let mut head = Vec::with_capacity(4096);
    let read = std::fs::File::open(path).and_then(|file| file.take(4096).read_to_end(&mut head));
    read.is_ok() && subsystem(&head) == Some(2)
}

/// `IMAGE_OPTIONAL_HEADER.Subsystem`: 2 for windows, 3 for a console.
fn subsystem(head: &[u8]) -> Option<u16> {
    let at = u32::from_le_bytes(head.get(0x3c..0x40)?.try_into().ok()?) as usize;
    let header = head.get(at..)?.strip_prefix(b"PE\0\0")?;
    Some(u16::from_le_bytes(header.get(20 + 68..20 + 70)?.try_into().ok()?))
}

/// "Google Chrome" for chrome.exe: what its maker wrote into it, as the Task Manager shows it.
fn told_name(file: &str) -> Option<String> {
    let file: Vec<u16> = file.encode_utf16().chain([0]).collect();
    let file = PCWSTR(file.as_ptr());
    // SAFETY: the room is as large as the system asked for, and what is found lies inside of it, as long as is said.
    unsafe {
        let size = GetFileVersionInfoSizeW(file, None);
        if size == 0 {
            return None;
        }
        let mut about = vec![0u8; size as usize];
        GetFileVersionInfoW(file, None, size, about.as_mut_ptr().cast()).ok()?;
        let find = |what: PCWSTR| {
            let (mut at, mut long) = (std::ptr::null_mut::<c_void>(), 0u32);
            let there = VerQueryValueW(about.as_ptr().cast(), what, &mut at, &mut long).as_bool();
            (there && !at.is_null() && long > 0).then_some((at, long as usize))
        };
        let (languages, _) = find(w!("\\VarFileInfo\\Translation")).filter(|(_, long)| *long >= 4)?;
        let (language, page) = (*languages.cast::<u16>(), *languages.cast::<u16>().add(1));
        let what = format!("\\StringFileInfo\\{language:04x}{page:04x}\\FileDescription\0");
        let what: Vec<u16> = what.encode_utf16().collect();
        let (text, long) = find(PCWSTR(what.as_ptr()))?;
        let text = String::from_utf16_lossy(std::slice::from_raw_parts(text.cast::<u16>(), long));
        let text = text.trim_end_matches('\0').trim();
        (!text.is_empty() && text.chars().count() <= 80).then(|| text.to_string())
    }
}

// ── What can be done ─────────────────────────────────────────────────────────

/// The list already says how much of its memory is each one's own.
pub fn memory(_: &[&Process]) -> Option<u64> {
    None
}

/// Who waits to be called, and at which port of this computer's: by process.
pub struct Listening(Vec<(u32, u16)>);

impl Listening {
    pub fn now() -> Self {
        // AF_INET and AF_INET6, with the length of their addresses.
        let both = [(2, 4), (23, 16)];
        Self(both.iter().flat_map(|(family, address)| in_tcp_table(&listeners(*family), *address)).collect())
    }

    /// Whether anybody does at this one.
    pub fn has(&self, port: u16) -> bool {
        self.0.iter().any(|(_, its)| *its == port)
    }

    pub fn of(&self, pid: u32) -> Vec<u16> {
        self.0.iter().filter(|(whose, _)| *whose == pid).map(|(_, port)| *port).collect()
    }
}

/// The system's table of those, for one kind of address.
fn listeners(family: u32) -> Vec<u8> {
    let (mut room, mut size) = (Vec::<u32>::new(), 0u32);
    for _ in 0..4 {
        let into = (!room.is_empty()).then(|| room.as_mut_ptr().cast::<c_void>());
        // SAFETY: as much room as is said, or none, and then it says how much it needs.
        let answer = unsafe { GetExtendedTcpTable(into, &mut size, false, family, TCP_TABLE_OWNER_PID_LISTENER, 0) };
        if answer == NO_ERROR.0 && into.is_some() {
            return room.iter().flat_map(|part| part.to_le_bytes()).collect();
        }
        if answer != ERROR_INSUFFICIENT_BUFFER.0 {
            return Vec::new();
        }
        // Some more: others begin while this one asks.
        size += 1024;
        room = vec![0; (size as usize).div_ceil(4)];
    }
    Vec::new()
}

/// Which of `pids` have a window, as Alt+Tab would show them.
pub fn windows(pids: &[u32]) -> HashSet<u32> {
    let owners: HashSet<u32> = focus::window_owners().into_iter().collect();
    pids.iter().copied().filter(|pid| owners.contains(pid)).collect()
}

/// Only a window can be asked to close here; for anything else there is nothing but force.
pub fn can_end(_: &Row, _: &[&Process], own_window: bool) -> bool {
    own_window
}

pub fn end(_: &Row, its: &[Process]) -> bool {
    let pids: Vec<u32> = its.iter().map(|p| p.pid).collect();
    focus::close_windows(&pids)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_list_has_this_process_and_what_it_spent() {
        let mut reader = Reader::new().unwrap();
        let find = |all: Vec<Process>| all.into_iter().find(|p| p.pid == std::process::id()).unwrap();
        let before = find(reader.read());
        assert_eq!(before.kind, Kind::Nobi);
        assert!(before.parent != 0 && before.began > 0 && before.memory > 100_000, "{before:?}");
        let begun = std::time::Instant::now();
        while begun.elapsed().as_millis() < 300 {
            std::hint::black_box(begun);
        }
        let after = find(reader.read());
        assert_eq!((after.began, after.parent), (before.began, before.parent));
        assert!((100..3_000).contains(&(after.spent - before.spent)), "{} ms", after.spent - before.spent);
        assert!(reader.read().iter().filter(|p| p.kind == Kind::System).count() > 5, "the services");
    }

    #[test]
    fn a_program_is_sorted_by_its_file() {
        let of = |path: &str, windowed: bool| {
            sort(
                path,
                "C:\\Windows",
                || windowed,
                |file| if file.contains("chrome") { "Google Chrome".into() } else { String::new() },
            )
        };
        let app = |home: &str, name: &str| Kind::App { home: home.into(), name: name.into() };
        let chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
        assert_eq!(of(chrome, true), app(&chrome.to_ascii_lowercase(), "Google Chrome"));
        assert_eq!(
            of("D:\\Oyun\\Şimşek.exe", true),
            app("d:\\oyun\\Şimşek.exe", "Şimşek"),
            "without a name of its maker's"
        );
        assert_eq!(of("C:\\Program Files\\nodejs\\node.exe", false), Kind::Tool("node".into()));
        assert_eq!(of("C:\\WINDOWS\\System32\\svchost.exe", true), Kind::System);
        assert_eq!(
            of("C:\\WindowsApps\\x\\Calculator.exe", true),
            app("c:\\windowsapps\\x\\calculator.exe", "Calculator")
        );
        assert_eq!(of("C:\\Windows\\System32\\cmd.exe", false), Kind::Shell("cmd".into()));
        assert_eq!(of("C:\\Program Files\\PowerShell\\7\\pwsh.exe", false), Kind::Shell("pwsh".into()));
        assert_eq!(of("C:\\Windows\\explorer.exe", true), Kind::System, "the desktop");
        assert!(matches!(of("C:\\Windows\\notepad.exe", true), Kind::App { .. }));
        assert_eq!(of("C:\\Program Files (x86)\\Microsoft\\EdgeWebView\\msedgewebview2.exe", true), Kind::Helper);
    }

    #[test]
    fn a_file_says_whether_it_is_made_for_windows() {
        let mut head = vec![0u8; 512];
        head[0x3c] = 0x80;
        head[0x80..0x84].copy_from_slice(b"PE\0\0");
        head[0x84 + 20 + 68] = 2;
        assert_eq!(subsystem(&head), Some(2));
        assert_eq!(subsystem(&head[..200]), None, "cut short");
        assert_eq!(subsystem(b"#!/bin/sh"), None);
        assert!(!is_windowed(&std::env::current_exe().unwrap()), "a test runs in a console");
        assert!(is_windowed(Path::new("C:\\Windows\\explorer.exe")));
    }
}
