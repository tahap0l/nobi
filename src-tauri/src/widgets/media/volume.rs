//! How loud one program is, in the system's own mixer: PulseAudio's or PipeWire's on Linux, the
//! sessions of Windows, the two players' own volume on macOS. `hush` asks for it, and the wheel over the card's
//! cover.
//!
//! What can't be read or set stays as it is.

use std::time::{Duration, Instant};

use super::{name_in, Media};

/// One of the sounds a program makes.
#[derive(Clone, Debug, PartialEq, Default)]
pub struct Stream {
    /// The name of this one, gone with it…
    pub id: String,
    /// …and of its program, which makes the next one too.
    pub program: String,
    /// What else the program calls itself.
    pub names: Vec<String>,
    pub pid: u32,
    /// It can be heard now.
    pub sounds: bool,
    /// A number for each channel, as the mixer counts them.
    pub level: Vec<f64>,
}

pub use system::{streams, QUIET};

/// Makes the program of `player` louder by so many percent, or quieter, and says how loud it is then. None: it has
/// no sound now that could be told, or the mixer can't be asked.
pub fn louder(player: &Media, by: f64) -> Option<u32> {
    let full = system::FULL;
    let its = of(player, &streams(), crate::jump::parents);
    let levels = its.iter().map(|stream| {
        let level = turned(&stream.level, by / 100.0 * full, full);
        system::set(stream, &level);
        loudest(&level)
    });
    levels.reduce(f64::max).map(|level| (level / full * 100.0).round() as u32)
}

fn loudest(level: &[f64]) -> f64 {
    level.iter().copied().fold(0.0, f64::max)
}

/// `level` by so much louder, each channel as it stands to the others. Above `full` nothing gets by this, and what is
/// there already comes down only when it is told to.
fn turned(level: &[f64], by: f64, full: f64) -> Vec<f64> {
    let now = loudest(level);
    let to = (now + by).clamp(0.0, full.max(now));
    level.iter().map(|channel| if now > 0.0 { channel * to / now } else { to }).collect()
}

/// The sounds of `player`: those of its process and of the ones it started. A player that lives in a
/// box of its own (Flatpak, Snap) doesn't know its real number: it is found by its name.
pub fn of(player: &Media, all: &[Stream], parents: impl Fn(u32) -> Vec<u32>) -> Vec<Stream> {
    let its = |s: &&Stream| player.pid != 0 && s.pid != 0 && parents(s.pid).contains(&player.pid);
    let by_process: Vec<Stream> = all.iter().filter(its).cloned().collect();
    if !by_process.is_empty() {
        return by_process;
    }
    let known = [&player.player, &name_in(&player.source)];
    let called = |s: &&Stream| {
        let mut names = s.names.iter().chain([&s.program]);
        names.any(|name| known.iter().any(|known| same_program(known, name)))
    };
    all.iter().filter(called).cloned().collect()
}

/// Whether a program people call `known` is the file `program`: "Google Chrome" is chrome.exe, "VLC
/// media player" vlc, "Media Player" Microsoft.Media.Player.exe.
pub fn same_program(known: &str, program: &str) -> bool {
    let plain = |s: &str| s.chars().filter(|c| c.is_alphanumeric()).flat_map(char::to_lowercase).collect::<String>();
    let (a, b) = (plain(known), plain(program));
    let within = |long: &str, short: &str| short.chars().count() > 3 && long.contains(short);
    let a_word = || known.split(|c: char| !c.is_alphanumeric()).any(|word| plain(word) == b);
    !a.is_empty() && !b.is_empty() && (a == b || within(&a, &b) || within(&b, &a) || a_word())
}

/// From one loudness to another it takes so long, in steps: a jump would be heard. On macOS a script of
/// its own is needed each time, and one has to do.
const FADE: Duration = Duration::from_millis(if cfg!(target_os = "macos") { 0 } else { 160 });
const STEP: Duration = Duration::from_millis(40);

/// Brings every one of them to the level beside it. Where the mixer is slow it takes fewer steps.
pub fn fade(all: &[(Stream, Vec<f64>)]) {
    let began = Instant::now();
    loop {
        let round = Instant::now();
        let gone = (began.elapsed() + STEP).as_secs_f64();
        let share = if gone < FADE.as_secs_f64() { gone / FADE.as_secs_f64() } else { 1.0 };
        for (stream, to) in all {
            let level: Vec<f64> = stream.level.iter().zip(to).map(|(from, to)| from + (to - from) * share).collect();
            system::set(stream, &level);
        }
        if all.is_empty() || share >= 1.0 {
            return;
        }
        std::thread::sleep(STEP.saturating_sub(round.elapsed()));
    }
}

#[cfg(target_os = "linux")]
mod system {
    use std::collections::HashMap;
    use std::time::Duration;

    use serde::Deserialize;

    use super::Stream;

    /// 20 dB less, which is a quarter as loud to the ear. The mixer counts in cube roots.
    pub const QUIET: f64 = 0.464;
    /// What it calls 100 %.
    pub const FULL: f64 = 65_536.0;
    const PATIENCE: Duration = Duration::from_millis(800);

    #[derive(Deserialize)]
    struct Input {
        index: u32,
        #[serde(default)]
        corked: bool,
        /// The channels in their order, which `volume` doesn't keep.
        channel_map: String,
        volume: HashMap<String, Channel>,
        #[serde(default)]
        properties: HashMap<String, serde_json::Value>,
    }
    #[derive(Deserialize)]
    struct Channel {
        value: u32,
    }

    /// `pactl` speaks to PulseAudio and to PipeWire alike. Where it is missing nothing gets quieter.
    fn pactl(args: &[&str]) -> Option<Vec<u8>> {
        let mut command = crate::sys::command("pactl");
        // In a locale without them, it says "(null)" for names with other letters.
        command.env("LC_ALL", "C.UTF-8").args(args);
        let out = crate::widgets::output_within(command, PATIENCE)?;
        out.status.success().then_some(out.stdout)
    }

    pub(super) fn read(said: &[u8]) -> Vec<Stream> {
        // One by one: a stream that says something else must not cost the others.
        let all: Vec<serde_json::Value> = serde_json::from_slice(said).unwrap_or_default();
        let stream = |said: serde_json::Value| -> Option<Stream> {
            let input: Input = serde_json::from_value(said).ok()?;
            let channel = |name: &str| input.volume.get(name.trim()).map(|c| f64::from(c.value));
            let property = |name: &str| input.properties.get(name)?.as_str().map(str::to_string);
            let names = ["application.name", "application.id", "application.icon_name"];
            let names: Vec<String> = names.iter().filter_map(|name| property(name)).collect();
            Some(Stream {
                id: input.index.to_string(),
                program: property("application.process.binary").or_else(|| names.first().cloned())?,
                pid: property("application.process.id").and_then(|pid| pid.parse().ok()).unwrap_or(0),
                sounds: !input.corked,
                level: input.channel_map.split(',').map(channel).collect::<Option<_>>()?,
                names,
            })
        };
        all.into_iter().filter_map(stream).collect()
    }

    pub fn streams() -> Vec<Stream> {
        pactl(&["-f", "json", "list", "sink-inputs"]).map(|said| read(&said)).unwrap_or_default()
    }

    pub fn set(stream: &Stream, level: &[f64]) {
        let level: Vec<String> = level.iter().map(|v| format!("{}", v.max(0.0).round() as u32)).collect();
        let mut args = vec!["set-sink-input-volume", &stream.id];
        args.extend(level.iter().map(String::as_str));
        pactl(&args);
    }
}

#[cfg(windows)]
mod system {
    use windows::core::{Interface, Result};
    use windows::Win32::Media::Audio::{
        eRender, AudioSessionStateActive, AudioSessionStateExpired, IAudioSessionControl2, IAudioSessionManager2,
        IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    use super::Stream;

    /// 20 dB less, which is a quarter as loud to the ear. The mixer counts what comes out.
    pub const QUIET: f64 = 0.1;
    /// What it calls 100 %.
    pub const FULL: f64 = 1.0;

    /// Every sound of every program, on every loudspeaker. One that has just ended is passed over.
    fn each(then: &mut dyn FnMut(Stream, &ISimpleAudioVolume)) -> Result<()> {
        // SAFETY: plain COM calls on a thread that has COM (`with_com`).
        unsafe {
            let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let devices = devices.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
            for i in 0..devices.GetCount()? {
                let Ok(manager) = devices.Item(i)?.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
                    continue;
                };
                let sessions = manager.GetSessionEnumerator()?;
                for j in 0..sessions.GetCount()? {
                    let volume = sessions.GetSession(j).and_then(|session| session.cast::<ISimpleAudioVolume>());
                    if let Some((stream, volume)) = volume.ok().and_then(|volume| Some((read(&volume).ok()??, volume)))
                    {
                        then(stream, &volume);
                    }
                }
            }
        }
        Ok(())
    }

    /// Whose it is, and how loud. None for Windows' own sounds, which have no process, and for one that is over.
    ///
    /// # Safety
    /// The thread has COM.
    unsafe fn read(volume: &ISimpleAudioVolume) -> Result<Option<Stream>> {
        // SAFETY: as above; the string is copied and given back.
        unsafe {
            let session: IAudioSessionControl2 = volume.cast()?;
            let (state, pid) = (session.GetState()?, session.GetProcessId()?);
            let file = crate::focus::program_of(pid).filter(|_| pid != 0 && state != AudioSessionStateExpired);
            let Some(program) = file.and_then(|file| Some(file.file_stem()?.to_string_lossy().into_owned())) else {
                return Ok(None);
            };
            let id = session.GetSessionInstanceIdentifier()?;
            let own = id.to_string().unwrap_or_default();
            CoTaskMemFree(Some(id.0 as *const _));
            let level = vec![f64::from(volume.GetMasterVolume()?)];
            Ok(Some(Stream {
                id: own,
                program,
                names: Vec::new(),
                pid,
                sounds: state == AudioSessionStateActive,
                level,
            }))
        }
    }

    fn with_com<T>(then: impl FnOnce() -> T) -> T {
        // SAFETY: undone on the same thread below, when nothing of COM is left.
        let ready = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        let out = then();
        if ready.is_ok() {
            // SAFETY: as above.
            unsafe { CoUninitialize() };
        }
        out
    }

    pub fn streams() -> Vec<Stream> {
        with_com(|| {
            let mut all = Vec::new();
            let _ = each(&mut |stream, _| all.push(stream));
            all
        })
    }

    pub fn set(stream: &Stream, level: &[f64]) {
        let Some(level) = level.first().map(|v| v.clamp(0.0, 1.0) as f32) else { return };
        with_com(|| {
            let _ = each(&mut |there, volume| {
                if there.id == stream.id {
                    // SAFETY: a plain call on a volume that lives; nobody asks who it was.
                    let _ = unsafe { volume.SetMasterVolume(level, std::ptr::null()) };
                }
            });
        });
    }
}

#[cfg(target_os = "macos")]
mod system {
    use super::super::mac;
    use super::Stream;

    /// The players' own sliders count much as the ear does.
    pub const QUIET: f64 = 0.45;
    pub const FULL: f64 = 100.0;

    /// Only of the two that can be told.
    pub fn streams() -> Vec<Stream> {
        let stream = |(app, sounds, level): (&str, bool, f64)| Stream {
            id: app.into(),
            program: app.into(),
            sounds,
            level: vec![level],
            ..Stream::default()
        };
        mac::volumes().into_iter().map(stream).collect()
    }

    pub fn set(stream: &Stream, level: &[f64]) {
        if let Some(level) = level.first() {
            mac::set_volume(&stream.id, *level);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_wheel_turns_all_channels_alike() {
        let near = |a: Vec<f64>, b: &[f64]| a.iter().zip(b).all(|(a, b)| (a - b).abs() < 1e-9) && a.len() == b.len();
        assert!(near(turned(&[0.5, 0.25], 0.1, 1.0), &[0.6, 0.3]), "the left one stays twice as loud");
        assert!(near(turned(&[0.95, 0.95], 0.1, 1.0), &[1.0, 1.0]));
        assert!(near(turned(&[0.05], -0.1, 1.0), &[0.0]));
        assert!(near(turned(&[0.0, 0.0], 0.1, 1.0), &[0.1, 0.1]), "out of silence");
        assert!(near(turned(&[1.4], 0.1, 1.0), &[1.4]), "somebody has set it above, and it goes no further");
        assert!(near(turned(&[1.4], -0.1, 1.0), &[1.3]));
    }

    #[test]
    fn a_program_is_known_by_what_people_call_it() {
        for (known, program) in [
            ("Google Chrome", "chrome"),
            ("VLC media player", "vlc"),
            ("mpv", "mpv"),
            ("Media Player", "Microsoft.Media.Player"),
            ("Apple Music", "AppleMusic"),
            ("Spotify", "spotify"),
            ("deezer-desktop", "Deezer"),
            ("Microsoft Edge", "microsoft-edge"),
        ] {
            assert!(same_program(known, program), "{known} is {program}");
        }
        for (known, other) in [
            ("Spotify", "discord"),
            ("Google Chrome", "chromium"),
            ("mpv", "mpvd"),
            ("VLC media player", "lc"),
            ("Firefox", ""),
            ("", "firefox"),
        ] {
            assert!(!same_program(known, other), "{known} is not {other}");
        }
    }

    fn stream(program: &str, pid: u32) -> Stream {
        Stream { id: format!("{program}{pid}"), program: program.into(), pid, ..Stream::default() }
    }

    #[test]
    fn a_players_sounds_are_those_of_its_processes() {
        // A browser hands its sound to a process of its own.
        let parents = |pid: u32| if pid == 41 { vec![41, 40, 1] } else { vec![pid] };
        let all = [stream("chrome", 41), stream("chrome", 77), stream("spotify", 9)];
        let chrome = Media { player: "Google Chrome".into(), pid: 40, ..Media::default() };
        assert_eq!(of(&chrome, &all, parents), [all[0].clone()], "not the other Chrome's");
        // In a box of its own a program believes it is number 2.
        let boxed = [stream("spotify", 2), stream("mpv", 50)];
        let spotify = Media { player: "Spotify".into(), pid: 900, ..Media::default() };
        assert_eq!(of(&spotify, &boxed, parents), [boxed[0].clone()]);
        // Its file may be called anything.
        let other = [Stream { names: vec!["Lollypop".into()], ..stream("python3.12", 2) }];
        let lollypop = Media { player: "Lollypop".into(), pid: 901, ..Media::default() };
        assert_eq!(of(&lollypop, &other, parents).len(), 1);
        assert!(of(&Media { player: "Elisa".into(), pid: 902, ..Media::default() }, &all, parents).is_empty());
    }

    /// As `pactl` 16.1 said it of Chrome, shortened, and a film with a centre channel.
    #[cfg(target_os = "linux")]
    #[test]
    fn the_mixers_answer_is_read() {
        let said = br#"[
            {"index":1,"channel_map":"mono","corked":false,"mute":false,
             "volume":{"mono":{"value":65536,"value_percent":"100%","db":"0.00 dB"}},"balance":0.0,
             "properties":{"application.icon_name":"chromium-browser","media.name":"Playback",
              "application.name":"Chromium","application.process.id":"23155","application.process.binary":"chrome"}},
            {"index":7,"channel_map":"front-left,front-right,front-center","corked":true,
             "volume":{"front-center":{"value":3},"front-left":{"value":1},"front-right":{"value":2}},
             "properties":{"application.name":"Film"}},
            {"index":8,"channel_map":"mono","volume":{},"properties":{"application.name":"No level"}},
            {"index":"nine"}]"#;
        let all = system::read(said);
        assert_eq!(all.len(), 2, "what it can't read it leaves out");
        assert_eq!((all[0].program.as_str(), all[0].pid, all[0].sounds), ("chrome", 23155, true));
        assert_eq!((all[0].id.as_str(), all[0].level.as_slice()), ("1", [65536.0].as_slice()));
        assert_eq!((all[1].program.as_str(), all[1].sounds), ("Film", false));
        assert_eq!(all[1].level, [1.0, 2.0, 3.0], "in the order of its loudspeakers");
        assert!(system::read(b"not json").is_empty());
    }
}
