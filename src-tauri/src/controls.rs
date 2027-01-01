//! The computer's own controls: how loud it is and where its sound comes out, the microphone, the
//! light of the screen, dark or light, the lock, a picture of the screen, and staying awake
//! (`awake.rs`).
//!
//! They answer the user's own hand: the row on the island's system card, and what is typed to the
//! mascot. No agent, no rule and no event can reach them. What this computer hasn't got, or gives
//! to a program only with a permission, is missing from what is read here, and so is its button.
//!
//! Each system has ways of its own (`controls/`). They are read when somebody looks, never in the
//! background.

use std::sync::{Mutex, PoisonError};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::{awake, log};

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "linux")]
use linux as here;
#[cfg(target_os = "macos")]
mod mac;
#[cfg(target_os = "macos")]
use mac as here;
#[cfg(windows)]
mod win;
#[cfg(windows)]
use win as here;

pub(crate) use here::{on_battery, Hold};

/// How loud the loudspeakers are, in percent, and whether they are silent all the same.
#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
pub struct Sound {
    level: u8,
    silent: bool,
}

/// A device the sound can come out of. `id` is the system's own name for it.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Output {
    pub id: String,
    pub name: String,
    pub chosen: bool,
}

/// A microphone, and whether it is silent.
#[derive(Clone, Debug, PartialEq)]
struct Mic {
    id: String,
    /// The one programs take when they aren't told.
    chosen: bool,
    off: bool,
}

/// All that has to do with sound: one look for the lot, as some systems tell it in one breath.
#[derive(Default, Debug, PartialEq)]
struct Audio {
    /// None: the device has no volume of its own, as many a screen on a cable.
    sound: Option<Sound>,
    outputs: Vec<Output>,
    mics: Vec<Mic>,
}

/// What the controls stand at. What this computer can't do is null, false or empty.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Controls {
    sound: Option<Sound>,
    outputs: Vec<Output>,
    /// Every microphone is off; null where there is none.
    mic_off: Option<bool>,
    /// The built-in screen's, in percent.
    brightness: Option<u8>,
    dark: Option<bool>,
    lock: bool,
    shot: bool,
    /// It lets itself be kept awake, or hasn't been asked yet.
    cup: bool,
    awake: Option<awake::Awake>,
    /// An agent at work keeps it awake; on a battery only where that was pressed there.
    while_agents: bool,
}

/// What can be done about them.
#[derive(Deserialize, Clone, Debug, PartialEq)]
#[serde(tag = "do", rename_all = "camelCase")]
pub enum Deed {
    /// To so many percent. One that is silent stays silent.
    Sound {
        to: f64,
    },
    Silent {
        on: bool,
    },
    /// The sound comes out there from now on.
    Output {
        id: String,
    },
    /// All microphones, or as they were.
    Mic {
        off: bool,
    },
    Brightness {
        to: f64,
    },
    Dark {
        on: bool,
    },
    Lock,
    /// The system's own way to take a picture of the screen.
    Shot,
    Awake {
        wish: awake::Wish,
    },
}

/// The devices the sound can come out of, for whoever has a list to show.
pub fn outputs() -> Vec<Output> {
    here::audio().outputs
}

/// Whoever listens to a microphone at this moment, by a name that stays the same (`call.rs`): on Windows and
/// macOS the programs, Nobi aside, on Linux the microphones that are listened to. None: nobody can tell.
pub fn listeners() -> Option<Vec<String>> {
    here::listeners()
}

/// Whether this computer can tell.
pub fn tells_listeners() -> bool {
    here::tells_listeners()
}

/// The programs behind `pids`: one that was started anew is still the same.
#[cfg(not(target_os = "linux"))]
fn programs(pids: impl Iterator<Item = u32>) -> Vec<String> {
    let name =
        |pid| crate::focus::program_of(pid).map_or_else(|| pid.to_string(), |path| path.to_string_lossy().into());
    pids.filter(|pid| *pid != std::process::id()).map(name).collect()
}

/// The sound comes out there from now on; false when there is no such device, or it isn't let.
pub fn choose_output(id: &str) -> bool {
    // It goes to a program as an argument: only a name the system itself has just said.
    outputs().iter().any(|output| output.id == id) && here::choose_output(id)
}

/// The microphones Nobi has turned off, by their ids.
static OURS: Mutex<Vec<String>> = Mutex::new(Vec::new());

/// Which microphones to change so that all are off, or heard again. One the user had off before
/// stays off; the one programs take by themselves is always among those that come back.
fn mics_to_change(mics: &[Mic], off: bool, ours: &[String]) -> Vec<String> {
    let wanted = |mic: &&Mic| mic.off != off && (off || mic.chosen || ours.contains(&mic.id));
    mics.iter().filter(wanted).map(|mic| mic.id.clone()).collect()
}

fn set_mics(off: bool) -> bool {
    let mut ours = OURS.lock().unwrap_or_else(PoisonError::into_inner);
    let change = mics_to_change(&here::audio().mics, off, &ours);
    for id in &change {
        here::set_mic(id, off);
    }
    if off {
        ours.extend(change);
    } else {
        ours.clear();
    }
    // "The microphone is off" is a promise: what the system says of it counts, not what it was told.
    all_off(&here::audio().mics) == Some(off)
}

/// Whether nothing can be heard; None without a microphone.
fn all_off(mics: &[Mic]) -> Option<bool> {
    (!mics.is_empty()).then(|| mics.iter().all(|mic| mic.off))
}

/// A share as a page sends it, in whole percent.
fn percent(to: f64) -> u8 {
    if to.is_finite() {
        to.round().clamp(0.0, 100.0) as u8
    } else {
        0
    }
}

fn read() -> Controls {
    let audio = here::audio();
    Controls {
        sound: audio.sound,
        mic_off: all_off(&audio.mics),
        outputs: audio.outputs,
        brightness: here::brightness(),
        dark: here::dark(),
        lock: here::can_lock(),
        shot: here::can_shoot(),
        cup: awake::can(),
        awake: awake::now(),
        while_agents: awake::while_agents(),
    }
}

fn act(app: &AppHandle, deed: Deed) -> bool {
    match deed {
        Deed::Sound { to } => here::set_sound(percent(to)),
        Deed::Silent { on } => here::set_silent(on),
        Deed::Output { id } => choose_output(&id),
        Deed::Mic { off } => set_mics(off),
        // Never quite dark: nobody would find the way back.
        Deed::Brightness { to } => here::set_brightness(percent(to).max(1)),
        Deed::Dark { on } => here::set_dark(on),
        Deed::Lock => here::lock(),
        Deed::Shot => here::shoot(),
        Deed::Awake { wish } => awake::ask(app, wish),
    }
}

/// What they stand at. It may take a moment: on Linux small programs are asked.
#[tauri::command]
pub async fn controls() -> Option<Controls> {
    tauri::async_runtime::spawn_blocking(read).await.ok()
}

/// Does one thing; false when this computer didn't.
#[tauri::command]
pub async fn control(app: AppHandle, deed: Deed) -> bool {
    let name = format!("{deed:?}");
    let done = tauri::async_runtime::spawn_blocking(move || act(&app, deed)).await.unwrap_or(false);
    if !done {
        // Its kind only: what follows may be the name of somebody's device.
        log::line(format!("controls: {} didn't work", name.split([' ', '{']).next().unwrap_or_default()));
    }
    done
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mic(id: &str, chosen: bool, off: bool) -> Mic {
        Mic { id: id.into(), chosen, off }
    }

    #[test]
    fn all_microphones_go_off_and_only_those_come_back() {
        // The webcam's was off before.
        let before = [mic("desk", true, false), mic("webcam", false, true), mic("headset", false, false)];
        assert_eq!(all_off(&before), Some(false));
        let ours = mics_to_change(&before, true, &[]);
        assert_eq!(ours, ["desk", "headset"]);

        let after = [mic("desk", true, true), mic("webcam", false, true), mic("headset", false, true)];
        assert_eq!(all_off(&after), Some(true));
        assert!(mics_to_change(&after, true, &ours).is_empty(), "off already");
        assert_eq!(mics_to_change(&after, false, &ours), ["desk", "headset"], "the webcam's stays as the user had it");
        assert_eq!(mics_to_change(&after, false, &[]), ["desk"], "Nobi was started anew: at least the usual one");

        // One that was plugged in meanwhile hears: that is no "off".
        let new = [mic("desk", false, true), mic("usb", true, false)];
        assert_eq!(all_off(&new), Some(false));
        assert_eq!(all_off(&[]), None, "no microphone, no button");
    }

    #[test]
    fn a_page_says_what_to_do_in_these_words() {
        let deed = |json: &str| serde_json::from_str::<Deed>(json).unwrap();
        assert_eq!(deed(r#"{"do":"sound","to":40.4}"#), Deed::Sound { to: 40.4 });
        assert_eq!(deed(r#"{"do":"output","id":"a.b"}"#), Deed::Output { id: "a.b".into() });
        assert_eq!(deed(r#"{"do":"mic","off":true}"#), Deed::Mic { off: true });
        assert_eq!(deed(r#"{"do":"lock"}"#), Deed::Lock);
        assert_eq!(deed(r#"{"do":"awake","wish":"done"}"#), Deed::Awake { wish: awake::Wish::Done });
        assert!(serde_json::from_str::<Deed>(r#"{"do":"shutdown"}"#).is_err());
        assert!(serde_json::from_str::<Deed>(r#"{"do":"sound"}"#).is_err());
        assert_eq!((percent(40.4), percent(-3.0), percent(1e9), percent(f64::NAN)), (40, 0, 100, 0));
    }

    /// Whatever this machine has or hasn't: it is told, and nothing breaks.
    #[test]
    fn a_computer_without_any_of_it_says_so() {
        let sent = serde_json::to_value(read()).unwrap();
        for key in ["sound", "outputs", "micOff", "brightness", "dark", "lock", "shot", "awake", "whileAgents"] {
            assert!(sent.get(key).is_some(), "{key}: {sent}");
        }
    }
}
