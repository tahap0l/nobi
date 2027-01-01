//! Linux: which program a process is of, the desktop itself tells: it starts each in a unit of its own,
//! named after it. Where it doesn't, the file that runs is looked for among the installed programs.

use std::collections::{HashMap, HashSet};
use std::os::unix::fs::MetadataExt;
use std::path::Path;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System};

use super::ports::in_proc_net;
use super::{Kind, Process, Row, Strain, KEEP_SHELLS, SETTLED, SHELLS, STARTERS};
use crate::{open, x11};

/// Of other users' processes it is known as well what they take.
pub const TELLS_ALL: bool = true;

pub struct Reader {
    system: System,
    known: HashMap<(u32, u64), Kind>,
    /// Since when the processor had to hold itself back for its heat, by its own count (ms).
    held_back: Option<(Instant, u64)>,
}

impl Reader {
    pub fn new() -> Option<Self> {
        Some(Self { system: System::new().ok()?, known: HashMap::new(), held_back: None })
    }

    pub fn read(&mut self) -> Vec<Process> {
        let wanted = ProcessRefreshKind::nothing().with_cpu().with_memory().without_tasks();
        self.system.refresh_processes_specifics(ProcessesToUpdate::All, true, wanted);
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
        let mut known = HashMap::with_capacity(self.known.len());
        let all = self.system.processes().iter().map(|(pid, p)| {
            let (pid, parent) = (pid.as_u32(), p.parent().map_or(0, |up| up.as_u32()));
            let id = (pid, p.start_time());
            let kind = self.known.remove(&id).unwrap_or_else(|| kind_of(pid, parent));
            if id.1 + SETTLED < now {
                known.insert(id, kind.clone());
            }
            Process { pid, parent, began: id.1, spent: p.accumulated_cpu_time(), memory: p.memory(), kind }
        });
        let all = all.collect();
        self.known = known;
        all
    }

    pub fn strain(&mut self, system: &System) -> Strain {
        let says = |file: &str| std::fs::read_to_string(file).unwrap_or_default();
        let count = says("/sys/devices/system/cpu/cpu0/thermal_throttle/package_throttle_total_time_ms").trim().parse();
        let now = count.ok().map(|count| (Instant::now(), count));
        let before = std::mem::replace(&mut self.held_back, now);
        let hot = before.zip(now).is_some_and(|((then, was), (now, is))| {
            // A tenth of the time and more.
            is.saturating_sub(was) as u128 * 10 > now.duration_since(then).as_millis().max(1)
        });
        let pressure = says("/proc/pressure/memory");
        Strain {
            short: waits_for_memory(&pressure).unwrap_or_else(|| scarce(system)),
            hot,
            saving: says("/sys/firmware/acpi/platform_profile").trim() == "low-power",
        }
    }
}

/// Where the system doesn't say how much it waits for memory: next to none is left.
fn scarce(system: &System) -> bool {
    system.total_memory() > 0 && system.available_memory() < system.total_memory() / 20
}

/// Whether something had to wait for memory for more than a tenth of the last ten seconds.
fn waits_for_memory(pressure: &str) -> Option<bool> {
    let some = pressure.lines().find_map(|line| line.strip_prefix("some "))?;
    let share: f32 = some.split_whitespace().find_map(|part| part.strip_prefix("avg10="))?.parse().ok()?;
    Some(share > 10.0)
}

// ── What a process is ────────────────────────────────────────────────────────

/// Parts of other programs.
const HELPERS: [&str; 7] = [
    "WebKitWebProcess",
    "WebKitNetworkProcess",
    "WebKitGPUProcess",
    "bwrap",
    "xdg-dbus-proxy",
    "chrome_crashpad_handler",
    "crashpad_handler",
];
/// The desktop itself. Whatever stands in a `libexec` folder belongs to it as well.
const DESKTOP: [&str; 52] = [
    "Hyprland",
    "Xorg",
    "Xwayland",
    "at-spi-bus-launcher",
    "at-spi2-registryd",
    "awesome",
    "baloo_file",
    "bspwm",
    "budgie-panel",
    "budgie-wm",
    "cinnamon",
    "dbus-broker",
    "dbus-broker-launch",
    "dbus-daemon",
    "fcitx5",
    "gnome-keyring-daemon",
    "gnome-session-binary",
    "gnome-shell",
    "gpg-agent",
    "i3",
    "ibus-daemon",
    "kactivitymanagerd",
    "kded5",
    "kded6",
    "ksmserver",
    "kwin_wayland",
    "kwin_x11",
    "labwc",
    "lxqt-panel",
    "marco",
    "mate-panel",
    "mutter",
    "mutter-x11-frames",
    "niri",
    "openbox",
    "picom",
    "pipewire",
    "pipewire-pulse",
    "plasmashell",
    "polybar",
    "pulseaudio",
    "river",
    "ssh-agent",
    "sway",
    "systemd",
    "waybar",
    "wireplumber",
    "xfce4-panel",
    "xfce4-session",
    "xfdesktop",
    "xfsettingsd",
    "xfwm4",
];

/// What can be told of a process, for `sort`.
struct Seen<'a> {
    name: &'a str,
    /// The file it runs; none of another user's.
    file: Option<&'a Path>,
    cgroup: &'a str,
    /// The cgroup of the one that started it, and what that runs.
    above: &'a str,
    above_file: Option<&'a Path>,
    /// It is this user's.
    mine: bool,
}

fn kind_of(pid: u32, parent: u32) -> Kind {
    let says = |pid: u32, what: &str| std::fs::read_to_string(format!("/proc/{pid}/{what}")).unwrap_or_default();
    let file = crate::focus::program_of(pid);
    let owner = std::fs::metadata(format!("/proc/{pid}")).map(|about| about.uid());
    let me = crate::focus::program_of(std::process::id());
    let named = file.as_deref().and_then(Path::file_name);
    if file.is_some() && file == me || named.is_some_and(|name| name == "nobi" || name == "nobi-hook") {
        return Kind::Nobi;
    }
    let (name, cgroup, above) = (says(pid, "comm"), says(pid, "cgroup"), says(parent, "cgroup"));
    let above_file = crate::focus::program_of(parent);
    let seen = Seen {
        name: name.trim_end(),
        file: file.as_deref(),
        cgroup: &cgroup,
        above: &above,
        above_file: above_file.as_deref(),
        // SAFETY: nothing is handed in.
        mine: owner.is_ok_and(|uid| uid == unsafe { libc::geteuid() }),
    };
    sort(&seen, open::installed)
}

/// What one process is, for whoever has its window.
pub fn kind(pid: u32) -> Option<Kind> {
    Some(kind_of(pid, 0))
}

/// `installed` finds a program by the name of its .desktop file, or of the one it runs: its id and name.
fn sort(seen: &Seen, installed: impl Fn(Option<&str>, &str) -> Option<(String, String)>) -> Kind {
    let app = |home: &str, name: &str| Kind::App { home: home.into(), name: name.into() };
    // Whoever they belong to on this computer: people know by whom they were started.
    if seen.cgroup.contains("libpod-") {
        return app("podman", "Podman");
    }
    if seen.cgroup.contains("docker-") || seen.cgroup.contains("/docker/") {
        return app("docker", "Docker");
    }
    let Some(path) = seen.file.filter(|_| seen.mine) else { return Kind::System };
    let file = path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default();
    // The system cuts a name after 15 bytes.
    let name = if file.starts_with(seen.name) { file.as_str() } else { seen.name };
    if HELPERS.contains(&name) {
        return Kind::Helper;
    }
    if DESKTOP.contains(&name) || path.components().any(|part| part.as_os_str() == "libexec") {
        return Kind::System;
    }
    // By its own name: a script that a shell runs goes by the script's.
    if SHELLS.contains(&seen.name) || STARTERS.contains(&seen.name) {
        return Kind::Shell(name.into());
    }
    if let Some(keeps) = KEEP_SHELLS.iter().find(|keeps| seen.name.starts_with(**keeps)) {
        return app(keeps, keeps);
    }
    // One more of the same: a page of a browser's, a worker of a server's.
    if seen.above_file == Some(path) {
        return Kind::Helper;
    }
    let unit = unit_of(seen.cgroup);
    // Of all in an app's unit the first one is the app. The others say who they are, and belong to it.
    if let Some(unit) = unit.filter(|unit| unit_of(seen.above).as_ref() != Some(unit)) {
        let (home, name) = installed(Some(&unit), &file).unwrap_or_else(|| (unit, name.into()));
        return app(&home, &name);
    }
    match installed(None, &file) {
        Some((home, name)) => app(&home, &name),
        None => Kind::Tool(name.into()),
    }
}

/// The app a desktop started this as, by the name of its unit: that of its .desktop file
/// (systemd.io/DESKTOP_ENVIRONMENTS). Whatever it starts itself is in the same one.
fn unit_of(cgroup: &str) -> Option<String> {
    let path = cgroup.lines().find_map(|line| line.strip_prefix("0::"))?;
    path.rsplit('/').find_map(|unit| {
        // snap.firefox.firefox-5f0e….scope: the package, and the app in it.
        if let Some(snap) = unit.strip_prefix("snap.") {
            let mut parts = snap.split('.');
            let (package, app) = (parts.next()?, parts.next()?.split('-').next()?);
            return Some(format!("{package}_{app}"));
        }
        let rest = unit.strip_prefix("app-")?;
        let id = if let Some(service) = rest.strip_suffix(".service") {
            service.split('@').next()?
        } else {
            // Its own number at the end.
            rest.strip_suffix(".scope")?.rsplit_once('-')?.0
        };
        // The launcher's name may stand in front ("gnome-firefox"); a "-" of the app's own is written \x2d.
        let id = id.split_once('-').map_or(id, |(_, app)| app);
        (!id.is_empty()).then(|| id.replace("\\x2d", "-"))
    })
}

// ── What it takes, and what can be done ──────────────────────────────────────

/// More processes than this aren't asked one by one.
const MOST: usize = 80;

/// What they really take: the parts that several of them use are counted once.
pub fn memory(its: &[&Process]) -> Option<u64> {
    let mut its = its.to_vec();
    its.sort_by_key(|p| std::cmp::Reverse(p.memory));
    let real = |p: &Process| {
        let says = std::fs::read_to_string(format!("/proc/{}/smaps_rollup", p.pid)).ok()?;
        let kilobytes = says.lines().find_map(|line| line.strip_prefix("Pss:"))?.trim().strip_suffix("kB")?;
        kilobytes.trim().parse::<u64>().ok().map(|kilobytes| kilobytes * 1024)
    };
    let (few, many) = its.split_at(its.len().min(MOST));
    let asked: u64 = few.iter().map(|p| real(p).unwrap_or(p.memory)).sum();
    Some(asked + many.iter().map(|p| p.memory).sum::<u64>())
}

/// Who waits to be called, and at which port of this computer's: by socket. One in a network of its own has none here.
pub struct Listening(HashMap<u64, u16>);

impl Listening {
    pub fn now() -> Self {
        let says = |file: &str| std::fs::read_to_string(file).unwrap_or_default();
        Self(["/proc/net/tcp", "/proc/net/tcp6"].iter().flat_map(|file| in_proc_net(&says(file))).collect())
    }

    /// Whether anybody does at this one.
    pub fn has(&self, port: u16) -> bool {
        self.0.values().any(|its| *its == port)
    }

    pub fn of(&self, pid: u32) -> Vec<u16> {
        let open = std::fs::read_dir(format!("/proc/{pid}/fd")).into_iter().flatten().flatten();
        let socket = |file: std::fs::DirEntry| {
            let to = std::fs::read_link(file.path()).ok()?;
            to.to_str()?.strip_prefix("socket:[")?.strip_suffix(']')?.parse().ok()
        };
        open.filter_map(socket).filter_map(|socket: u64| self.0.get(&socket).copied()).collect()
    }
}

/// Which of `pids` have a window. One that draws through Wayland isn't known here.
pub fn windows(pids: &[u32]) -> HashSet<u32> {
    let owners: HashSet<u32> = x11::owners().into_iter().collect();
    pids.iter().copied().filter(|pid| owners.contains(pid)).collect()
}

/// A program with a window is asked by its window, and what somebody had a shell run by a signal. One
/// whose window can't be seen from here can't be asked: a signal would take what it hasn't saved.
pub fn can_end(row: &Row, _: &[&Process], own_window: bool) -> bool {
    own_window || matches!(row, Row::Job { .. })
}

pub fn end(row: &Row, its: &[Process]) -> bool {
    let pids: Vec<u32> = its.iter().map(|p| p.pid).collect();
    if x11::close(&pids) {
        return true;
    }
    matches!(row, Row::Job { .. }) && super::tell_to_end(its)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn unit(name: &str) -> String {
        format!("0::/user.slice/user-1000.slice/user@1000.service/app.slice/{name}\n")
    }

    #[test]
    fn a_unit_names_its_app() {
        for (name, app) in [
            ("app-gnome-firefox-4242.scope", "firefox"),
            ("app-gnome-org.gnome.Nautilus-998.scope", "org.gnome.Nautilus"),
            ("app-org.gnome.Evince-12345.scope", "org.gnome.Evince"),
            (r"app-gnome-google\x2dchrome-7711.scope", "google-chrome"),
            ("app-flatpak-com.spotify.Client-3141592.scope", "com.spotify.Client"),
            ("app-org.kde.konsole@8dc1a2f0c1e44e3e9a5a6b7c.service", "org.kde.konsole"),
            ("app-org.kde.amarok.service", "org.kde.amarok"),
            ("snap.firefox.firefox-5f0e2d9a-1c2b.scope", "firefox_firefox"),
        ] {
            assert_eq!(unit_of(&unit(name)).as_deref(), Some(app), "{name}");
        }
        assert_eq!(unit_of(&unit("app-org.gnome.Terminal.slice/vte-spawn-1f.scope")), None, "a tab of a terminal");
        assert_eq!(unit_of("0::/system.slice/cups.service"), None);
        assert_eq!(unit_of("12:pids:/user.slice\n1:name=systemd:/user.slice"), None, "the older kind of cgroups");
    }

    #[test]
    fn a_process_is_sorted_by_who_started_it_and_what_it_runs() {
        let installed = |id: Option<&str>, file: &str| {
            let known = [
                ("google-chrome.desktop", "google-chrome-stable", "Google Chrome"),
                ("firefox.desktop", "firefox", "Firefox"),
            ];
            let found = known.iter().find(|(its, runs, _)| match id {
                Some(id) => *its == format!("{id}.desktop"),
                None => *runs == file,
            });
            found.map(|(id, _, name)| (id.to_string(), name.to_string()))
        };
        let by = |name: &str, file: &str, cgroup: &str, above: &str, above_file: Option<&Path>, mine: bool| {
            let path = Path::new(file);
            sort(&Seen { name, file: (!file.is_empty()).then_some(path), cgroup, above, above_file, mine }, installed)
        };
        let of =
            |name: &str, file: &str, cgroup: &str, above: &str, mine: bool| by(name, file, cgroup, above, None, mine);
        let app = |home: &str, name: &str| Kind::App { home: home.into(), name: name.into() };
        let chrome = unit(r"app-gnome-google\x2dchrome-7711.scope");
        let shell = unit("session.slice/org.gnome.Shell@wayland.service");
        assert_eq!(
            of("chrome", "/opt/google/chrome/chrome", &chrome, &shell, true),
            app("google-chrome.desktop", "Google Chrome")
        );
        let itself = Path::new("/opt/google/chrome/chrome");
        assert_eq!(
            by("chrome", "/opt/google/chrome/chrome", &chrome, &chrome, Some(itself), true),
            Kind::Helper,
            "a page"
        );
        assert_eq!(
            by("nacl_helper", "/opt/google/chrome/nacl_helper", &chrome, &chrome, Some(itself), true),
            Kind::Tool("nacl_helper".into())
        );
        assert_eq!(
            of("firefox", "/usr/lib/firefox/firefox", "", "", true),
            app("firefox.desktop", "Firefox"),
            "typed into a shell"
        );
        let odd = unit("app-gnome-obs-9.scope");
        assert_eq!(of("obs", "/usr/bin/obs", &odd, &shell, true), app("obs", "obs"), "nobody lists it");
        assert_eq!(
            of("rust-analyzer-p", "/home/a/.cargo/bin/rust-analyzer-proc-macro-srv", "", "", true),
            Kind::Tool("rust-analyzer-proc-macro-srv".into())
        );
        assert_eq!(of("npm run dev", "/usr/bin/node", "", "", true), Kind::Tool("npm run dev".into()));
        assert_eq!(of("build.sh", "/usr/bin/bash", "", "", true), Kind::Tool("build.sh".into()));
        assert_eq!(of("bash", "/usr/bin/bash", "", "", true), Kind::Shell("bash".into()));
        assert_eq!(
            of("flock", "/usr/bin/flock", "", "", true),
            Kind::Shell("flock".into()),
            "it waits for its turn, and starts something"
        );
        assert_eq!(of("tmux: server", "/usr/bin/tmux", "", "", true), app("tmux", "tmux"));
        assert_eq!(of("gnome-shell", "/usr/bin/gnome-shell", &shell, "", true), Kind::System);
        assert_eq!(of("gsd-power", "/usr/libexec/gsd-power", "", "", true), Kind::System);
        assert_eq!(of("postgres", "", "0::/system.slice/postgresql.service", "", false), Kind::System);
        assert_eq!(of("postgres", "", "0::/system.slice/docker-4f1e.scope", "", false), app("docker", "Docker"));
    }

    #[test]
    fn it_waits_for_memory_when_the_system_says_so() {
        let says = |avg10: &str| {
            format!("some avg10={avg10} avg60=2.29 avg300=1.55 total=1182108812\nfull avg10=90.00 avg60=0.38 avg300=0.22 total=1\n")
        };
        assert_eq!(waits_for_memory(&says("1.87")), Some(false));
        assert_eq!(waits_for_memory(&says("24.10")), Some(true));
        assert_eq!(waits_for_memory(""), None);
    }
}
