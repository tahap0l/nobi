//! macOS: an app is its bundle, and whatever runs inside of it is a part of it. Of the pages, players
//! and virtual machines that run for an app in processes of the system's, the system knows for whom.

use std::collections::{HashMap, HashSet};
use std::ffi::c_void;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use objc2::runtime::{AnyClass, AnyObject};
use objc2::{msg_send, sel};
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

use super::ports::{in_socket_info, SOCKET_INFO};
use super::{Kind, Process, Row, Strain, KEEP_SHELLS, SETTLED, SHELLS, STARTERS};
use crate::{focus, open};

/// What other users' processes take, the system's among them, isn't told: it is what the others leave.
pub const TELLS_ALL: bool = false;

pub struct Reader {
    system: System,
    /// What each is, and for whom it works where that isn't who started it.
    known: HashMap<(u32, u64), (Kind, Option<u32>)>,
}

impl Reader {
    pub fn new() -> Option<Self> {
        Some(Self { system: System::new().ok()?, known: HashMap::new() })
    }

    pub fn read(&mut self) -> Vec<Process> {
        let wanted = ProcessRefreshKind::nothing().with_cpu().with_memory().with_user(UpdateKind::OnlyIfNotSet);
        self.system.refresh_processes_specifics(ProcessesToUpdate::All, true, wanted);
        // SAFETY: nothing is handed in.
        let me = unsafe { libc::geteuid() };
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
        let mut known = HashMap::with_capacity(self.known.len());
        let all = self.system.processes().iter().map(|(pid, p)| {
            let id = (pid.as_u32(), p.start_time());
            let (kind, works_for) = self.known.remove(&id).unwrap_or_else(|| {
                let mine = p.effective_user_id().is_some_and(|uid| **uid == me);
                let kind = kind_of(focus::program_of(id.0).as_deref(), mine);
                let works_for = (kind == Kind::Helper).then(|| responsible(id.0)).flatten();
                (kind, works_for)
            });
            if id.1 + SETTLED < now {
                known.insert(id, (kind.clone(), works_for));
            }
            let parent = works_for.or(p.parent().map(|up| up.as_u32())).unwrap_or(0);
            Process { pid: id.0, parent, began: id.1, spent: p.accumulated_cpu_time(), memory: p.memory(), kind }
        });
        let all = all.collect();
        self.known = known;
        all
    }

    pub fn strain(&mut self, _: &System) -> Strain {
        let (mut level, mut size) = (0i32, std::mem::size_of::<i32>());
        // SAFETY: it writes at most `size` bytes into the number. 1: enough, 2: short, 4: out of it.
        let told = unsafe {
            let into = (&raw mut level).cast::<c_void>();
            libc::sysctlbyname(
                c"kern.memorystatus_vm_pressure_level".as_ptr(),
                into,
                &mut size,
                std::ptr::null_mut(),
                0,
            )
        };
        let (hot, saving) = holds_back().unwrap_or_default();
        Strain { short: told == 0 && level >= 2, hot, saving }
    }
}

/// Whether it holds itself back for its heat, and to save its battery.
fn holds_back() -> Option<(bool, bool)> {
    let class = AnyClass::get(c"NSProcessInfo")?;
    // SAFETY: the one object of its class, there for as long as the program; both questions take nothing.
    // The second came with macOS 12.
    unsafe {
        let info: *mut AnyObject = msg_send![class, processInfo];
        if info.is_null() {
            return None;
        }
        // NSProcessInfoThermalStateSerious
        let heat: isize = msg_send![info, thermalState];
        let knows: bool = msg_send![info, respondsToSelector: sel!(isLowPowerModeEnabled)];
        let saves: bool = knows && msg_send![info, isLowPowerModeEnabled];
        Some((heat >= 2, saves))
    }
}

/// Whom a process of the system's works for: Safari for one of its pages, Docker for its machine. A
/// function of Apple's own, looked for as Nobi runs.
fn responsible(pid: u32) -> Option<u32> {
    // SAFETY: takes a process and gives one; where it is missing, nothing is called.
    let whose = unsafe {
        let f = libc::dlsym(libc::RTLD_DEFAULT, c"responsibility_get_pid_responsible_for_pid".as_ptr());
        if f.is_null() {
            return None;
        }
        std::mem::transmute::<*mut c_void, extern "C" fn(i32) -> i32>(f)(pid as i32)
    };
    u32::try_from(whose).ok().filter(|whose| *whose > 1 && *whose != pid)
}

/// Where the system keeps what is its own.
const SYSTEMS: [&str; 6] = ["/System/", "/usr/libexec/", "/usr/sbin/", "/usr/lib/", "/sbin/", "/Library/Apple/"];

fn kind_of(file: Option<&Path>, mine: bool) -> Kind {
    let me = std::env::current_exe().ok();
    let Some(path) = file.and_then(Path::to_str) else { return Kind::System };
    let name = path.rsplit('/').next().unwrap_or_default();
    let bundle = focus::app_bundle(path);
    let ours = me.as_deref().and_then(Path::to_str);
    if ours == Some(path) || name == "nobi-hook" || bundle.is_some() && bundle == ours.and_then(focus::app_bundle) {
        return Kind::Nobi;
    }
    let shown = |bundle: &str| open::shown_name(Path::new(bundle)).unwrap_or_else(|| last(bundle).to_string());
    sort(path, mine, shown)
}

/// What one process is, for whoever has its window.
pub fn kind(pid: u32) -> Option<Kind> {
    focus::program_of(pid).map(|path| kind_of(Some(&path), true))
}

fn last(bundle: &str) -> &str {
    let name = bundle.rsplit('/').next().unwrap_or_default();
    name.strip_suffix(".app").unwrap_or(name)
}

fn sort(path: &str, mine: bool, shown: impl Fn(&str) -> String) -> Kind {
    if !mine {
        return Kind::System;
    }
    let name = path.rsplit('/').next().unwrap_or_default();
    // Finder, the Dock, the menu bar.
    let desktops = path.starts_with("/System/Library/CoreServices/");
    if let Some(bundle) = focus::app_bundle(path).filter(|_| !desktops) {
        return Kind::App { home: bundle.into(), name: shown(bundle) };
    }
    if SYSTEMS.iter().any(|folder| path.starts_with(folder)) {
        return if path.contains(".xpc/") && !desktops { Kind::Helper } else { Kind::System };
    }
    if SHELLS.contains(&name) || STARTERS.contains(&name) {
        return Kind::Shell(name.into());
    }
    if let Some(keeps) = KEEP_SHELLS.iter().find(|keeps| name == **keeps) {
        return Kind::App { home: (*keeps).into(), name: (*keeps).into() };
    }
    Kind::Tool(name.into())
}

// ── What it takes, and what can be done ──────────────────────────────────────

/// What they really take, as the Activity Monitor has it.
pub fn memory(its: &[&Process]) -> Option<u64> {
    let real = |p: &Process| {
        let mut usage = std::mem::MaybeUninit::<libc::rusage_info_v0>::zeroed();
        // SAFETY: room for the kind of answer that is asked for; numbers only, for which nothing is fine.
        unsafe {
            let into = usage.as_mut_ptr().cast();
            (libc::proc_pid_rusage(p.pid as i32, libc::RUSAGE_INFO_V0, into) == 0)
                .then(|| usage.assume_init().ri_phys_footprint)
        }
    };
    Some(its.iter().map(|p| real(p).unwrap_or(p.memory)).sum())
}

/// Who waits to be called, and at which port of this computer's. Each process tells of its own sockets, one by one.
pub struct Listening;

impl Listening {
    pub fn now() -> Self {
        Self
    }

    /// Whether anybody does at this one. Only the user's own processes tell.
    pub fn has(&self, port: u16) -> bool {
        // Where nobody can look, no port is said to be free.
        let Ok(mut system) = sysinfo::System::new() else { return true };
        let nothing = sysinfo::ProcessRefreshKind::nothing();
        system.refresh_processes_specifics(sysinfo::ProcessesToUpdate::All, true, nothing);
        system.processes().keys().any(|pid| self.of(pid.as_u32()).contains(&port))
    }

    pub fn of(&self, pid: u32) -> Vec<u16> {
        const ABOUT_A_SOCKET: i32 = 3;
        const ONE: usize = std::mem::size_of::<libc::proc_fdinfo>();
        let pid = pid as i32;
        // SAFETY: with no room to write to it says how much it needs.
        let needs = unsafe { libc::proc_pidinfo(pid, libc::PROC_PIDLISTFDS, 0, std::ptr::null_mut(), 0) };
        let nothing = libc::proc_fdinfo { proc_fd: 0, proc_fdtype: 0 };
        let mut open = vec![nothing; usize::try_from(needs).unwrap_or(0) / ONE];
        // SAFETY: as much room as is said.
        let wrote = unsafe {
            let into = open.as_mut_ptr().cast::<c_void>();
            libc::proc_pidinfo(pid, libc::PROC_PIDLISTFDS, 0, into, (open.len() * ONE) as i32)
        };
        open.truncate(usize::try_from(wrote).unwrap_or(0) / ONE);
        let about = |file: &libc::proc_fdinfo| {
            let mut info = [0u64; SOCKET_INFO.div_ceil(8)];
            // SAFETY: as much room as is said, and read as the plain bytes it is.
            let bytes = unsafe {
                let into = info.as_mut_ptr().cast::<c_void>();
                let wrote = libc::proc_pidfdinfo(pid, file.proc_fd, ABOUT_A_SOCKET, into, SOCKET_INFO as i32);
                let wrote = usize::try_from(wrote).unwrap_or(0).min(SOCKET_INFO);
                std::slice::from_raw_parts(info.as_ptr().cast::<u8>(), wrote)
            };
            in_socket_info(bytes)
        };
        open.iter().filter(|file| file.proc_fdtype == libc::PROX_FDTYPE_SOCKET as u32).filter_map(about).collect()
    }
}

/// The app a process is, if the system knows it as one, and how it shows itself: 0 in the Dock, 1 in
/// the menu bar, 2 nowhere.
fn app(pid: u32) -> Option<(*mut AnyObject, isize)> {
    let class = AnyClass::get(c"NSRunningApplication")?;
    // SAFETY: it may be asked on any thread. The object is of the thread's own pool, and used at once.
    unsafe {
        let app: *mut AnyObject = msg_send![class, runningApplicationWithProcessIdentifier: pid as i32];
        if app.is_null() {
            return None;
        }
        let shows: isize = msg_send![app, activationPolicy];
        Some((app, shows))
    }
}

/// Which of `pids` have windows of their own: an app that stands in the Dock.
pub fn windows(pids: &[u32]) -> HashSet<u32> {
    objc2::rc::autoreleasepool(|_| {
        pids.iter().copied().filter(|pid| app(*pid).is_some_and(|(_, shows)| shows == 0)).collect()
    })
}

/// An app is asked as its own "Quit" would, one in the menu bar as well, and what somebody had a shell
/// run by a signal.
pub fn can_end(row: &Row, its: &[&Process], own_window: bool) -> bool {
    let asked = || objc2::rc::autoreleasepool(|_| its.iter().any(|p| app(p.pid).is_some_and(|(_, shows)| shows < 2)));
    own_window || matches!(row, Row::Job { .. }) || asked()
}

pub fn end(row: &Row, its: &[Process]) -> bool {
    if matches!(row, Row::Job { .. }) {
        return super::tell_to_end(its);
    }
    objc2::rc::autoreleasepool(|_| {
        let mut asked = false;
        for (app, _) in its.iter().filter_map(|p| app(p.pid)).filter(|(_, shows)| *shows < 2) {
            // SAFETY: an app from just now; it is asked, not forced.
            let told: bool = unsafe { msg_send![app, terminate] };
            asked |= told;
        }
        asked
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_process_belongs_to_the_app_around_it() {
        let of = |path: &str| sort(path, true, |bundle| last(bundle).to_string());
        let app = |home: &str, name: &str| Kind::App { home: home.into(), name: name.into() };
        let chrome = "/Applications/Google Chrome.app";
        let helper = "Contents/Frameworks/Google Chrome Framework.framework/Versions/145.0/Helpers/Google Chrome Helper (Renderer).app/Contents/MacOS/Google Chrome Helper (Renderer)";
        assert_eq!(of(&format!("{chrome}/{helper}")), app(chrome, "Google Chrome"));
        assert_eq!(
            of("/System/Applications/Music.app/Contents/MacOS/Music"),
            app("/System/Applications/Music.app", "Music")
        );
        assert_eq!(of("/System/Library/CoreServices/Finder.app/Contents/MacOS/Finder"), Kind::System);
        assert_eq!(of("/usr/libexec/trustd"), Kind::System);
        let page = "/System/Library/Frameworks/WebKit.framework/Versions/A/XPCServices/com.apple.WebKit.WebContent.xpc/Contents/MacOS/com.apple.WebKit.WebContent";
        assert_eq!(of(page), Kind::Helper, "a page of Safari's, or of somebody else's");
        assert_eq!(of("/bin/zsh"), Kind::Shell("zsh".into()));
        assert_eq!(of("/opt/homebrew/bin/node"), Kind::Tool("node".into()));
        assert_eq!(sort("/opt/homebrew/bin/node", false, |_| String::new()), Kind::System, "another user's");
    }
}
