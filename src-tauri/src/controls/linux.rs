//! Linux: the sound through PulseAudio's `pactl`, which PipeWire answers as well, or WirePlumber's
//! `wpctl` where that is all there is. The rest over D-Bus and by the desktop's own programs.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use dbus::arg::{OwnedFd, PropMap, RefArg, Variant};
use dbus::blocking::{Connection, Proxy};
use dbus::message::MatchRule;

use super::{Audio, Mic, Output, Sound};

/// A program or a service that hasn't answered by then has nothing to say.
const PATIENCE: Duration = Duration::from_millis(1_500);

/// Runs one of the system's small programs, with its words in English, and returns what it printed.
fn ask(program: &str, args: &[&str]) -> Option<String> {
    let mut command = crate::sys::command(program);
    command.args(args).env("LC_ALL", "C");
    let out = crate::widgets::output_within(command, PATIENCE)?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
}

/// Whether one of the desktops the session calls itself by is `name` ("ubuntu:GNOME").
fn desktop(name: &str) -> bool {
    std::env::var("XDG_CURRENT_DESKTOP").is_ok_and(|all| all.split(':').any(|one| one.eq_ignore_ascii_case(name)))
}

fn installed(program: &str) -> bool {
    std::env::var_os("PATH").is_some_and(|path| std::env::split_paths(&path).any(|dir| dir.join(program).is_file()))
}

// ── Sound ────────────────────────────────────────────────────────────────────

const SINK: &str = "@DEFAULT_SINK@";
const WIREPLUMBER_SINK: &str = "@DEFAULT_AUDIO_SINK@";
const WIREPLUMBER_SOURCE: &str = "@DEFAULT_AUDIO_SOURCE@";

/// One device of a `pactl list`: a line with its number, then its properties, one tab in, and theirs,
/// two tabs in.
///
/// The plain text and not `-f json`, which says "(null)" for every name with a letter outside ASCII
/// (16.1, in Ubuntu 24.04).
struct Device<'a>(&'a str);

impl<'a> Device<'a> {
    fn all(list: &'a str) -> impl Iterator<Item = Device<'a>> {
        list.split("\n\n").filter(|block| !block.trim().is_empty()).map(Device)
    }

    fn says(&self, key: &str) -> &'a str {
        let line = |line: &'a str| line.strip_prefix('\t')?.strip_prefix(key)?.strip_prefix(':');
        self.0.lines().find_map(line).map(str::trim).unwrap_or_default()
    }

    fn silent(&self) -> bool {
        self.says("Mute") == "yes"
    }

    /// The plug it would use has nothing in it: a graphics card offers one for each of its sockets.
    fn unplugged(&self) -> bool {
        let port = self.says("Active Port");
        let its_line = |line: &str| line.strip_prefix("\t\t").is_some_and(|l| l.starts_with(&format!("{port}: ")));
        !port.is_empty() && self.0.lines().any(|line| its_line(line) && line.contains("not available"))
    }
}

/// What 100 % is in the numbers PulseAudio counts with.
const FULL: u64 = 65_536;
/// Less than anybody hears, and enough to keep the two sides apart.
const NOTHING: u64 = 64;

/// The level of each side, as it is counted: "front-left: 26214 /  40% / -23.88 dB,   front-right: …".
fn levels(volume: &str) -> Vec<u64> {
    let one = |side: &str| side.split('/').next()?.rsplit(':').next()?.trim().parse().ok();
    volume.split(',').filter_map(one).collect()
}

fn percent(level: u64) -> u8 {
    ((level * 100 + FULL / 2) / FULL).min(255) as u8
}

/// Both sides at a new level, each as far from the other as before: in fine numbers, or a balance
/// would wear away with every step, and at nothing it would be gone.
fn balanced(levels: &[u64], to: u8) -> Vec<u64> {
    let to = (FULL * u64::from(to) / 100).max(NOTHING);
    let most = levels.iter().copied().max().unwrap_or(0);
    levels.iter().map(|level| (level * to + most / 2).checked_div(most).unwrap_or(to)).collect()
}

fn audio_of(info: &str, sinks: &str, sources: &str) -> Audio {
    let default = |key: &str| info.lines().find_map(|line| line.strip_prefix(key)).map(str::trim).unwrap_or_default();
    let (sink, source) = (default("Default Sink:"), default("Default Source:"));
    let mut audio = Audio::default();
    for device in Device::all(sinks) {
        let (id, chosen) = (device.says("Name"), device.says("Name") == sink);
        // Where the sound goes on a computer without a loudspeaker.
        if id.is_empty() || id == "auto_null" || (device.unplugged() && !chosen) {
            continue;
        }
        if chosen {
            let level = levels(device.says("Volume")).into_iter().max();
            audio.sound = level.map(|level| Sound { level: percent(level), silent: device.silent() });
        }
        let name = Some(device.says("Description")).filter(|name| !name.is_empty()).unwrap_or(id);
        audio.outputs.push(Output { id: id.into(), name: name.into(), chosen });
    }
    for device in Device::all(sources) {
        // What a loudspeaker plays can be recorded, too; that is no microphone.
        if matches!(device.says("Monitor of Sink"), "" | "n/a") && !device.says("Name").is_empty() {
            let id = device.says("Name").to_string();
            audio.mics.push(Mic { chosen: id == source, off: device.silent(), id });
        }
    }
    audio
}

/// "Volume: 0.40 [MUTED]"
fn wireplumber_level(said: &str) -> Option<Sound> {
    let level: f32 = said.trim().strip_prefix("Volume:")?.split_whitespace().next()?.parse().ok()?;
    Some(Sound { level: (level * 100.0).round().clamp(0.0, 255.0) as u8, silent: said.contains("[MUTED]") })
}

pub fn audio() -> Audio {
    if let Some(info) = ask("pactl", &["info"]) {
        let list = |what| ask("pactl", &["list", what]).unwrap_or_default();
        return audio_of(&info, &list("sinks"), &list("sources"));
    }
    let level = |of| ask("wpctl", &["get-volume", of]).as_deref().and_then(wireplumber_level);
    let mic = |level: Sound| Mic { id: WIREPLUMBER_SOURCE.into(), chosen: true, off: level.silent };
    Audio {
        sound: level(WIREPLUMBER_SINK),
        outputs: Vec::new(),
        mics: level(WIREPLUMBER_SOURCE).map(mic).into_iter().collect(),
    }
}

/// Where the kernel says of each microphone it drives whether somebody listens to it.
const SOUND_CARDS: &str = "/proc/asound";
/// The adapters for Bluetooth ("hci0") and what is connected to them ("hci0:12").
const BLUETOOTH: &str = "/sys/class/bluetooth";

fn entries(folder: &Path) -> impl Iterator<Item = PathBuf> {
    std::fs::read_dir(folder).into_iter().flatten().flatten().map(|entry| entry.path())
}

/// The microphones that are listened to, by "card0/pcm0c/sub0/status": the c is for capture.
fn recording(cards: &Path) -> Vec<String> {
    let named = |path: &Path, is: fn(&str) -> bool| path.file_name().and_then(|name| name.to_str()).is_some_and(is);
    let runs = |sub: PathBuf| std::fs::read_to_string(sub.join("status")).is_ok_and(|s| s.contains("state: RUNNING"));
    entries(cards)
        .filter(|card| named(card, |name| name.starts_with("card")))
        .flat_map(|card| entries(&card))
        .filter(|pcm| named(pcm, |name| name.starts_with("pcm") && name.ends_with('c')))
        .filter(|pcm| entries(pcm).any(runs))
        .map(|pcm| pcm.to_string_lossy().into_owned())
        .collect()
}

/// The headsets without a cable that are listened to, in `pactl`'s short list: number, name, driver, format, state.
fn headsets(sources: &str) -> Vec<String> {
    let headset = |name: &&str| name.starts_with("bluez_") && !name.ends_with(".monitor");
    let runs = |line: &&str| line.trim_end().ends_with("RUNNING");
    let names = sources.lines().filter(runs).filter_map(|line| line.split('\t').nth(1));
    names.filter(headset).map(String::from).collect()
}

/// The kernel knows nothing of headsets without a cable. They are asked for only while something is connected
/// that way: it takes a program to be started, and the rest is reading a few files.
pub fn listeners() -> Option<Vec<String>> {
    let connected = entries(Path::new(BLUETOOTH)).any(|one| one.to_string_lossy().contains(':'));
    let mut all = recording(Path::new(SOUND_CARDS));
    if connected {
        all.extend(headsets(&ask("pactl", &["list", "short", "sources"]).unwrap_or_default()));
    }
    Some(all)
}

pub fn tells_listeners() -> bool {
    [SOUND_CARDS, BLUETOOTH].iter().any(|there| Path::new(there).is_dir())
}

pub fn set_sound(to: u8) -> bool {
    // One number for both sides would undo a balance the user has set.
    let now = ask("pactl", &["get-sink-volume", SINK]).unwrap_or_default();
    let mut wanted: Vec<String> = balanced(&levels(&now), to).iter().map(u64::to_string).collect();
    if wanted.is_empty() {
        wanted.push(format!("{to}%"));
    }
    let mut args = vec!["set-sink-volume", SINK];
    args.extend(wanted.iter().map(String::as_str));
    ask("pactl", &args).is_some()
        || ask("wpctl", &["set-volume", "-l", "1.0", WIREPLUMBER_SINK, &format!("{to}%")]).is_some()
}

fn switch(on: bool) -> &'static str {
    if on {
        "1"
    } else {
        "0"
    }
}

pub fn set_silent(on: bool) -> bool {
    ask("pactl", &["set-sink-mute", SINK, switch(on)]).is_some()
        || ask("wpctl", &["set-mute", WIREPLUMBER_SINK, switch(on)]).is_some()
}

pub fn choose_output(id: &str) -> bool {
    ask("pactl", &["set-default-sink", id]).is_some()
}

pub fn set_mic(id: &str, off: bool) -> bool {
    if id == WIREPLUMBER_SOURCE {
        return ask("wpctl", &["set-mute", id, switch(off)]).is_some();
    }
    ask("pactl", &["set-source-mute", id, switch(off)]).is_some()
}

// ── D-Bus ────────────────────────────────────────────────────────────────────

const LOGIN: &str = "org.freedesktop.login1";
const SAVER: &str = "org.freedesktop.ScreenSaver";

fn portal(bus: &Connection) -> Proxy<'_, &Connection> {
    bus.with_proxy("org.freedesktop.portal.Desktop", "/org/freedesktop/portal/desktop", PATIENCE)
}

/// The session the user sits at.
fn login(bus: &Connection) -> Proxy<'_, &Connection> {
    bus.with_proxy(LOGIN, "/org/freedesktop/login1/session/auto", PATIENCE)
}

fn runs(bus: &Connection, name: &str) -> bool {
    let asked: Result<(bool,), dbus::Error> = bus
        .with_proxy("org.freedesktop.DBus", "/org/freedesktop/DBus", PATIENCE)
        .method_call("org.freedesktop.DBus", "NameHasOwner", (name,));
    asked.is_ok_and(|(runs,)| runs)
}

// ── The screen ───────────────────────────────────────────────────────────────

const LIGHTS: &str = "/sys/class/backlight";

/// The folder of the built-in screen's light. Where there are several for one screen the kernel says
/// which counts: the firmware's before the platform's before the graphics driver's.
fn light(root: &Path) -> Option<PathBuf> {
    let rank = |dir: &PathBuf| match std::fs::read_to_string(dir.join("type")).unwrap_or_default().trim() {
        "firmware" => 0,
        "platform" => 1,
        _ => 2,
    };
    let mut all: Vec<PathBuf> = std::fs::read_dir(root).ok()?.flatten().map(|entry| entry.path()).collect();
    all.sort();
    all.into_iter().min_by_key(rank)
}

fn number(file: PathBuf) -> Option<u32> {
    std::fs::read_to_string(file).ok()?.trim().parse().ok()
}

fn percent_of(light: &Path) -> Option<u8> {
    let (now, most) = (number(light.join("brightness"))?, number(light.join("max_brightness"))?);
    (most > 0).then(|| ((u64::from(now) * 100 + u64::from(most) / 2) / u64::from(most)).min(100) as u8)
}

pub fn brightness() -> Option<u8> {
    percent_of(&light(Path::new(LIGHTS))?)
}

pub fn set_brightness(to: u8) -> bool {
    let set = || -> Option<()> {
        let light = light(Path::new(LIGHTS))?;
        let most = u64::from(number(light.join("max_brightness"))?);
        let value = (most * u64::from(to) / 100).max(1) as u32;
        let bus = Connection::new_system().ok()?;
        let args = ("backlight", light.file_name()?.to_str()?, value);
        login(&bus).method_call::<(), _, _, _>("org.freedesktop.login1.Session", "SetBrightness", args).ok()
    };
    set().is_some()
}

/// Desktops whose own look goes by something else than the switch GNOME and most others have for it.
const OWN_LOOK: [&str; 5] = ["X-Cinnamon", "XFCE", "MATE", "LXQt", "COSMIC"];

/// What the desktop tells every program that asks for its look.
pub fn dark() -> Option<bool> {
    if OWN_LOOK.iter().any(|name| desktop(name)) {
        return None;
    }
    let bus = Connection::new_session().ok()?;
    let what = ("org.freedesktop.appearance", "color-scheme");
    let (says,): (Variant<Box<dyn RefArg>>,) =
        portal(&bus).method_call("org.freedesktop.portal.Settings", "Read", what).ok()?;
    // 1 dark, 2 light, 0 no matter: that is light, too.
    says.0.as_u64().map(|scheme| scheme == 1)
}

pub fn set_dark(on: bool) -> bool {
    let done = if desktop("KDE") {
        plasma_scheme(on)
    } else {
        let scheme = if on { "prefer-dark" } else { "default" };
        ask("gsettings", &["set", "org.gnome.desktop.interface", "color-scheme", scheme]).is_some()
    };
    // It takes a desktop a moment to say so itself. One that goes by something else never does.
    done && (0..15).any(|_| {
        std::thread::sleep(Duration::from_millis(100));
        dark() == Some(on)
    })
}

/// Plasma has colour schemes and not a switch. The one the user had is theirs again on the way back.
fn plasma_scheme(on: bool) -> bool {
    static BEFORE: Mutex<[Option<String>; 2]> = Mutex::new([None, None]);
    let mut before = BEFORE.lock().unwrap_or_else(PoisonError::into_inner);
    let current = ask("plasma-apply-colorscheme", &["--list-schemes"]).as_deref().and_then(plasma_current);
    let next = before[usize::from(on)].clone().unwrap_or(if on { "BreezeDark".into() } else { "BreezeLight".into() });
    if dark() != Some(on) {
        before[usize::from(!on)] = current;
    }
    ask("plasma-apply-colorscheme", &[&next]).is_some()
}

/// " * BreezeDark (current color scheme)"
fn plasma_current(list: &str) -> Option<String> {
    let line = list.lines().find(|line| line.contains("(current"))?;
    let name = line.trim().trim_start_matches('*').split('(').next()?.trim();
    (!name.is_empty()).then(|| name.to_string())
}

// ── The lock, and a picture ──────────────────────────────────────────────────

pub fn can_lock() -> bool {
    Connection::new_session().is_ok_and(|bus| runs(&bus, SAVER))
        || Connection::new_system().is_ok_and(|bus| runs(&bus, LOGIN))
}

pub fn lock() -> bool {
    let by_saver = || -> Option<()> {
        let bus = Connection::new_session().ok()?;
        bus.with_proxy(SAVER, "/org/freedesktop/ScreenSaver", PATIENCE).method_call(SAVER, "Lock", ()).ok()
    };
    // GNOME has no such call; it listens to this one, as other lockers do.
    let by_login = || -> Option<()> {
        let bus = Connection::new_system().ok()?;
        login(&bus).method_call("org.freedesktop.login1.Session", "Lock", ()).ok()
    };
    by_saver().or_else(by_login).is_some()
}

/// The desktops' own programs for a picture of the screen. GNOME's is a part of its shell and comes by
/// the portal.
const CAMERAS: [(&str, &str, &[&str]); 5] = [
    ("KDE", "spectacle", &[]),
    ("XFCE", "xfce4-screenshooter", &[]),
    ("MATE", "mate-screenshot", &["--interactive"]),
    ("X-Cinnamon", "gnome-screenshot", &["--interactive"]),
    ("LXQt", "screengrab", &[]),
];

fn camera() -> Option<(&'static str, &'static [&'static str])> {
    let (_, program, args) = CAMERAS.iter().find(|(name, program, _)| desktop(name) && installed(program))?;
    Some((program, args))
}

pub fn can_shoot() -> bool {
    camera().is_some() || desktop("GNOME") && Connection::new_session().is_ok_and(|bus| runs(&bus, "org.gnome.Shell"))
}

pub fn shoot() -> bool {
    if let Some((program, args)) = camera() {
        return crate::sys::spawn_detached(crate::sys::command(program).args(args)).is_ok();
    }
    let Ok(bus) = Connection::new_session() else { return false };
    let mut options = PropMap::new();
    options.insert("interactive".into(), Variant(Box::new(true)));
    let asked: Result<(dbus::Path<'static>,), dbus::Error> =
        portal(&bus).method_call("org.freedesktop.portal.Screenshot", "Screenshot", ("", options));
    let Ok((request,)) = asked else { return false };
    // The question on the screen goes when whoever asked it does: this connection stays until the
    // user is done with it.
    let _ = std::thread::Builder::new().name("screenshot".into()).spawn(move || {
        let done = Arc::new(AtomicBool::new(false));
        let over = done.clone();
        let answer = MatchRule::new_signal("org.freedesktop.portal.Request", "Response").with_path(request);
        let _ = bus.add_match(answer, move |(): (), _, _| {
            over.store(true, Ordering::Relaxed);
            false
        });
        let end = Instant::now() + Duration::from_secs(300);
        while !done.load(Ordering::Relaxed) && Instant::now() < end {
            if bus.process(Duration::from_secs(5)).is_err() {
                break;
            }
        }
    });
    true
}

// ── Awake ────────────────────────────────────────────────────────────────────

/// Keeps the computer awake for as long as it lives. Whoever granted it lets go when the connection
/// closes, however Nobi ends.
pub struct Hold {
    _bus: Connection,
    /// logind hands out a file: closed, it is over.
    _file: Option<OwnedFd>,
}

impl Hold {
    /// `screen`: the screen stays lit, too. None: nobody here can be asked.
    pub fn new(why: &str, screen: bool) -> Option<Hold> {
        let saver = || Self::by_saver(why);
        // 4: the computer; 8: the screen, and all that happens when nobody is there.
        let portal = || Self::by_portal(why, if screen { 12 } else { 4 });
        let login = || Self::by_login(why);
        if screen {
            saver().or_else(portal).or_else(login)
        } else {
            // The first would keep the screen lit as well: better than a computer asleep.
            portal().or_else(login).or_else(saver)
        }
    }

    /// GNOME, KDE, Cinnamon, MATE, Xfce, hypridle …
    fn by_saver(why: &str) -> Option<Hold> {
        let bus = Connection::new_session().ok()?;
        let held = ["/org/freedesktop/ScreenSaver", "/ScreenSaver"].iter().any(|path| {
            let asked: Result<(u32,), dbus::Error> =
                bus.with_proxy(SAVER, *path, PATIENCE).method_call(SAVER, "Inhibit", ("Nobi", why));
            asked.is_ok()
        });
        held.then_some(Hold { _bus: bus, _file: None })
    }

    fn by_portal(why: &str, what: u32) -> Option<Hold> {
        let bus = Connection::new_session().ok()?;
        let mut options = PropMap::new();
        options.insert("reason".into(), Variant(Box::new(why.to_string())));
        let asked: Result<(dbus::Path<'static>,), dbus::Error> =
            portal(&bus).method_call("org.freedesktop.portal.Inhibit", "Inhibit", ("", what, options));
        asked.is_ok().then_some(Hold { _bus: bus, _file: None })
    }

    /// A plain window manager: the computer doesn't sleep, though its screen may go dark.
    fn by_login(why: &str) -> Option<Hold> {
        let bus = Connection::new_system().ok()?;
        let args = ("idle:sleep", "Nobi", why, "block");
        let (file,): (OwnedFd,) = bus
            .with_proxy(LOGIN, "/org/freedesktop/login1", PATIENCE)
            .method_call("org.freedesktop.login1.Manager", "Inhibit", args)
            .ok()?;
        Some(Hold { _bus: bus, _file: Some(file) })
    }
}

/// Whether it runs on its battery: one of its own empties, and nothing feeds it.
pub fn on_battery() -> bool {
    battery_empties(Path::new("/sys/class/power_supply"))
}

fn battery_empties(root: &Path) -> bool {
    let mut empties = false;
    for supply in std::fs::read_dir(root).into_iter().flatten().flatten() {
        let says = |what: &str| std::fs::read_to_string(supply.path().join(what)).unwrap_or_default();
        // A mouse or a headset has a battery as well.
        if says("scope").trim() == "Device" {
            continue;
        }
        if says("type").trim() == "Battery" {
            empties |= says("status").trim() == "Discharging";
        } else if says("online").trim() == "1" {
            return false;
        }
    }
    empties
}

#[cfg(test)]
mod tests {
    use super::*;

    const INFO: &str = "Server Name: PulseAudio (on PipeWire 1.0.5)
Default Sink: kulaklik
Default Source: mikrofon
Cookie: 5a1c:5197
";

    /// As `pactl` 16.1 prints them, shortened; the third as a graphics card's socket looks.
    const SINKS: &str = "Sink #45
\tState: SUSPENDED
\tName: kulaklik
\tDescription: Kulaklık
\tMute: no
\tVolume: front-left: 26214 /  40% / -23.88 dB,   front-right: 13107 /  20% / -41.94 dB
\t        balance -0.50
\tBase Volume: 65536 / 100% / 0.00 dB
\tProperties:
\t\tdevice.description = \"Kulaklık\"
\t\tName: nothing of the kind
\tActive Port: headphones
\tPorts:
\t\theadphones: Headphones (type: Headphones, priority: 200, availability unknown)

Sink #52
\tName: hoparlor
\tDescription: Hoparlör
\tMute: yes
\tVolume: mono: 32768 /  50% / -18.06 dB
\t        balance 0.00

Sink #60
\tName: alsa_output.pci-0000_01_00.1.hdmi-stereo
\tDescription: HDMI 1
\tMute: no
\tVolume: front-left: 65536 / 100% / 0.00 dB,   front-right: 65536 / 100% / 0.00 dB
\tPorts:
\t\thdmi-output-0: HDMI / DisplayPort (type: HDMI, priority: 5900, availability group: Legacy 2, not available)
\tActive Port: hdmi-output-0
";

    const SOURCES: &str = "Source #45
\tName: kulaklik.monitor
\tMute: no
\tMonitor of Sink: kulaklik

Source #59
\tName: mikrofon
\tMute: yes
\tMonitor of Sink: n/a

Source #66
\tName: webcam
\tMute: no
\tMonitor of Sink: n/a
";

    #[test]
    fn a_microphone_is_listened_to_while_its_stream_runs() {
        let cards = std::env::temp_dir().join(format!("nobi-cards-{}", std::process::id()));
        let say = |pcm: &str, status: &str| {
            let sub = cards.join(pcm).join("sub0");
            std::fs::create_dir_all(&sub).unwrap();
            std::fs::write(sub.join("status"), status).unwrap();
        };
        let runs = "state: RUNNING\nowner_pid   : 2101\ntrigger_time: 5021.408196112\n";
        say("card0/pcm0p", runs);
        say("card0/pcm0c", "closed\n");
        say("card1/pcm0c", "state: SETUP\nowner_pid   : 2101\n");
        assert_eq!(recording(&cards), Vec::<String>::new(), "music plays, and nobody listens");
        say("card1/pcm0c", runs);
        assert_eq!(recording(&cards), [cards.join("card1/pcm0c").to_string_lossy()]);
        std::fs::remove_dir_all(&cards).unwrap();
        assert_eq!(recording(&cards), Vec::<String>::new(), "a computer without sound");
    }

    #[test]
    fn a_headset_without_a_cable_is_listened_to_while_its_source_runs() {
        let list = "50\talsa_input.pci-0000_00_1f.3.analog-stereo\tPipeWire\ts32le 2ch 48000Hz\tRUNNING
61\tbluez_output.AC_12_2F_00_11_22.1.monitor\tPipeWire\ts16le 2ch 48000Hz\tRUNNING
64\tbluez_input.AC:12:2F:00:11:22\tPipeWire\tfloat32le 1ch 16000Hz\t";
        let with = |state: &str| headsets(&format!("{list}{state}\n"));
        assert_eq!(with("SUSPENDED"), Vec::<String>::new());
        assert_eq!(with("RUNNING"), ["bluez_input.AC:12:2F:00:11:22"]);
        assert_eq!(headsets(""), Vec::<String>::new());
    }

    #[test]
    fn what_pactl_prints_is_read_with_every_letter_of_a_name() {
        let audio = audio_of(INFO, SINKS, SOURCES);
        assert_eq!(audio.sound, Some(Sound { level: 40, silent: false }));
        let outputs: Vec<_> = audio.outputs.iter().map(|o| (o.id.as_str(), o.name.as_str(), o.chosen)).collect();
        assert_eq!(outputs, [("kulaklik", "Kulaklık", true), ("hoparlor", "Hoparlör", false)], "nobody is at HDMI 1");
        let mics: Vec<_> = audio.mics.iter().map(|m| (m.id.as_str(), m.chosen, m.off)).collect();
        assert_eq!(mics, [("mikrofon", true, true), ("webcam", false, false)]);
        assert_eq!(audio_of("", "", ""), Audio::default());
        let none = "Default Sink: auto_null\n";
        let dummy = "Sink #1\n\tName: auto_null\n\tDescription: Dummy Output\n\tVolume: mono: 1 / 9% / 0 dB\n";
        assert_eq!(audio_of(none, dummy, ""), Audio::default(), "a computer without a loudspeaker");
    }

    #[test]
    fn louder_leaves_the_balance_as_it_was() {
        let said = "Volume: front-left: 26214 /  40% / -23.88 dB,   front-right: 13107 /  20% / -41.94 dB\n        balance -0.50";
        assert_eq!(levels(said), [26_214, 13_107]);
        assert_eq!(balanced(&[26_214, 13_107], 80), [52_428, 26_214]);
        assert_eq!((percent(26_214), percent(52_428), percent(FULL * 3 / 2)), (40, 80, 150));
        let nothing = balanced(&[26_214, 13_107], 0);
        assert_eq!(
            (percent(nothing[0]), balanced(&nothing, 80)),
            (0, vec![52_428, 26_214]),
            "down to nothing and back"
        );
        assert_eq!(balanced(&[0, 0], 50), [32_768, 32_768], "from nothing at all there is none to keep");
        assert!(balanced(&[], 30).is_empty());
    }

    #[test]
    fn wireplumber_says_it_shorter() {
        assert_eq!(wireplumber_level("Volume: 0.40\n"), Some(Sound { level: 40, silent: false }));
        assert_eq!(wireplumber_level("Volume: 1.50 [MUTED]\n"), Some(Sound { level: 150, silent: true }));
        assert_eq!(wireplumber_level("Node '0' not found"), None);
    }

    #[test]
    fn plasma_names_the_scheme_in_use() {
        let list = "You have the following color schemes on your system:\n * BreezeDark\n * Nordic Bluish (current color scheme)\n";
        assert_eq!(plasma_current(list).as_deref(), Some("Nordic Bluish"));
        assert_eq!(plasma_current(" * BreezeDark\n"), None);
    }

    /// A made-up /sys folder: each device with its files.
    fn devices(name: &str, all: &[(&str, &[(&str, &str)])]) -> PathBuf {
        let root = std::env::temp_dir().join(format!("nobi-controls-{name}-{}", std::process::id()));
        for (device, files) in all {
            std::fs::create_dir_all(root.join(device)).unwrap();
            for (file, text) in *files {
                std::fs::write(root.join(device).join(file), format!("{text}\n")).unwrap();
            }
        }
        root
    }

    #[test]
    fn the_firmwares_light_goes_before_the_drivers() {
        let root = devices(
            "light",
            &[
                ("amdgpu_bl1", &[("type", "raw"), ("brightness", "3"), ("max_brightness", "255")]),
                ("acpi_video0", &[("type", "firmware"), ("brightness", "7"), ("max_brightness", "10")]),
            ],
        );
        let light = light(&root).unwrap();
        assert!(light.ends_with("acpi_video0"));
        assert_eq!(percent_of(&light), Some(70));
        std::fs::remove_dir_all(&root).unwrap();
        assert_eq!(super::light(&root), None, "a computer without a screen of its own");
    }

    #[test]
    fn a_mouse_that_empties_is_no_computer_on_its_battery() {
        let mouse: (&str, &[(&str, &str)]) = (
            "hidpp_battery_0",
            &[("type", "Battery"), ("scope", "Device"), ("status", "Discharging"), ("online", "1")],
        );
        let empties: (&str, &[(&str, &str)]) = ("BAT0", &[("type", "Battery"), ("status", "Discharging")]);
        for (name, all, on) in [
            ("desk", vec![mouse], false),
            ("train", vec![mouse, empties, ("AC", &[("type", "Mains"), ("online", "0")] as &[_])], true),
            ("cable", vec![empties, ("ucsi", &[("type", "USB"), ("online", "1")] as &[_])], false),
            ("full", vec![("BAT0", &[("type", "Battery"), ("status", "Full")] as &[_])], false),
        ] {
            let root = devices(name, &all);
            assert_eq!(battery_empties(&root), on, "{name}");
            std::fs::remove_dir_all(&root).unwrap();
        }
        assert!(!battery_empties(Path::new("/nowhere")));
    }
}
