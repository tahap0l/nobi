//! The player gets quieter while Nobi listens, and as loud as it was after that. Music that goes on
//! keeps a phrase from ending, and drowns it.
//!
//! What it was is written down until it is back: a mixer remembers for years what a program was set
//! to, and Nobi may be closed, or the computer switched off, in the middle of a sentence.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Mutex, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use super::volume::{self, Stream};
use super::{anybody, everybody, look, MOMENT};
use crate::{cinema, settings};

/// A program that was made quieter, and has to become as loud as it was.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
struct Lowered {
    program: String,
    was: Vec<f64>,
    is: Vec<f64>,
}

/// Nobody listens longer than this, whatever becomes of the guard.
const MOST: Duration = Duration::from_secs(20);
/// Between two songs a player has no sound for a moment.
const ONCE_MORE: Duration = Duration::from_millis(1_500);

/// One after the other: the second must not take what the first has set for what the user likes.
static TURN: Mutex<()> = Mutex::new(());
/// Something is still written down.
static OWED: AtomicBool = AtomicBool::new(false);

/// As long as it is kept, it stays quiet.
pub struct Hush(#[allow(dead_code)] mpsc::Sender<()>);

/// Makes the players that play quieter until what this returns is dropped. Waits for nothing.
pub fn while_listening(app: &AppHandle) -> Option<Hush> {
    // On a Mac a player can only be asked with a permission, and the card is what asks for that.
    begin(!cfg!(target_os = "macos") || crate::current(app).island_media)
}

/// `others`: the system's players too, and not only Nobi's own window to watch in.
fn begin(others: bool) -> Option<Hush> {
    if !anybody(others) {
        return None;
    }
    let (kept, over) = mpsc::channel::<()>();
    let quiet = move || {
        let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
        settle();
        if over.try_recv() == Err(mpsc::TryRecvError::Disconnected) {
            return;
        }
        cinema::hush(volume::QUIET);
        if !(others && lower_them() || cinema::is_open()) {
            return;
        }
        let _ = over.recv_timeout(MOST);
        cinema::hush(1.0);
        settle();
        if OWED.load(Ordering::Acquire) {
            std::thread::sleep(ONCE_MORE);
            settle();
        }
    };
    std::thread::Builder::new().name("nobi-hush".into()).spawn(quiet).ok()?;
    Some(Hush(kept))
}

/// Makes everybody quieter who can be heard, and writes down how loud they were. False: nobody was.
fn lower_them() -> bool {
    let all = volume::streams();
    let players = look(MOMENT, || everybody(true));
    // The window to watch in has been told by itself.
    let loud = players.iter().filter(|p| p.playing && p.source != cinema::SOURCE);
    let loud = loud.flat_map(|p| volume::of(p, &all, crate::jump::parents));
    let lower: Vec<(Stream, Vec<f64>)> = lower(loud);
    let note = |(stream, to): &(Stream, Vec<f64>)| Lowered {
        program: stream.program.clone(),
        was: stream.level.clone(),
        is: to.clone(),
    };
    let mut owed = read();
    owed.extend(lower.iter().map(note));
    // Without a note nothing is touched: nobody would know what it was.
    if lower.is_empty() || !write(&owed) {
        return false;
    }
    volume::fade(&lower);
    true
}

/// Makes good what is written down, if anything is. At the start, and when a player says something new.
pub fn mend() {
    if OWED.load(Ordering::Acquire) {
        let _ = std::thread::Builder::new().name("nobi-hush".into()).spawn(|| {
            let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
            settle();
        });
    }
}

/// `mend`, once at the start: nobody knows yet whether there is something.
pub fn mend_at_start() {
    OWED.store(path().is_file(), Ordering::Release);
    mend();
}

/// What each of `loud` is to be set to. One that is silent already, or stands there twice, isn't touched.
fn lower(loud: impl Iterator<Item = Stream>) -> Vec<(Stream, Vec<f64>)> {
    let mut all: Vec<(Stream, Vec<f64>)> = Vec::new();
    for stream in loud.filter(|s| s.sounds && s.level.iter().any(|v| *v > 0.0)) {
        if all.iter().all(|(other, _)| *other != stream) {
            let to = stream.level.iter().map(|v| v * volume::QUIET).collect();
            all.push((stream, to));
        }
    }
    all
}

/// Whether nobody has touched it since: a player may round what it is told.
fn alike(a: &[f64], b: &[f64]) -> bool {
    a.len() == b.len() && a.iter().zip(b).all(|(a, b)| (a - b).abs() <= a.max(*b) * 0.05)
}

/// What goes back up, and what still has to wait because its program makes no sound at the moment.
/// A volume the user has moved meanwhile is his.
fn back(owed: Vec<Lowered>, there: &[Stream]) -> (Vec<(Stream, Vec<f64>)>, Vec<Lowered>) {
    let mut up: Vec<(Stream, Vec<f64>)> = Vec::new();
    let mut wait = Vec::new();
    for note in owed {
        let mut its = there.iter().filter(|s| s.program == note.program);
        let quiet = its.clone().find(|s| alike(&s.level, &note.is) && up.iter().all(|(other, _)| other != *s));
        match quiet {
            Some(stream) => up.push((stream.clone(), note.was)),
            None if its.any(|s| s.sounds) => {}
            None => wait.push(note),
        }
    }
    (up, wait)
}

fn settle() {
    let owed = read();
    if owed.is_empty() {
        return;
    }
    let (up, wait) = back(owed, &volume::streams());
    volume::fade(&up);
    write(&wait);
}

// ── The note ─────────────────────────────────────────────────────────────────

fn path() -> PathBuf {
    settings::local_dir().join("hushed.json")
}

fn read() -> Vec<Lowered> {
    crate::sys::read_at_most(&path(), 64 * 1024).and_then(|said| serde_json::from_slice(&said).ok()).unwrap_or_default()
}

fn write(owed: &[Lowered]) -> bool {
    OWED.store(!owed.is_empty(), Ordering::Release);
    if owed.is_empty() {
        return std::fs::remove_file(path()).is_ok();
    }
    serde_json::to_vec(owed).is_ok_and(|bytes| settings::replace_private(&path(), &bytes).is_ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stream(program: &str, sounds: bool, level: &[f64]) -> Stream {
        Stream { program: program.into(), sounds, level: level.into(), ..Stream::default() }
    }
    fn note(program: &str, was: f64, is: f64) -> Lowered {
        Lowered { program: program.into(), was: vec![was], is: vec![is] }
    }

    #[test]
    fn only_what_is_heard_gets_quieter() {
        let all = [
            stream("mpv", true, &[60_000.0, 30_000.0]),
            stream("vlc", false, &[65_536.0]),
            stream("chrome", true, &[0.0, 0.0]),
        ];
        // Two players can own one sound: two names of one program.
        let lower = lower(all.iter().chain([&all[0]]).cloned());
        assert_eq!(lower.len(), 1);
        assert_eq!(lower[0].0, all[0]);
        assert_eq!(lower[0].1, [60_000.0 * volume::QUIET, 30_000.0 * volume::QUIET], "each side as before");
    }

    #[test]
    fn it_goes_back_to_what_it_was() {
        let there = [stream("mpv", true, &[27_840.0]), stream("chrome", true, &[65_536.0])];
        let (up, wait) = back(vec![note("mpv", 60_000.0, 27_840.4)], &there);
        assert_eq!(up, [(there[0].clone(), vec![60_000.0])]);
        assert!(wait.is_empty());
    }

    #[test]
    fn a_volume_the_user_moved_is_his() {
        let there = [stream("mpv", true, &[40_000.0])];
        let (up, wait) = back(vec![note("mpv", 60_000.0, 27_840.0)], &there);
        assert!(up.is_empty() && wait.is_empty());
    }

    #[test]
    fn a_player_without_a_sound_is_waited_for() {
        let owed = vec![note("spotify", 0.8, 0.08)];
        let (up, wait) = back(owed.clone(), &[]);
        assert!(up.is_empty());
        assert_eq!(wait, owed, "the song had just ended");
        // One of its other sounds, silent and at another volume, says nothing of this one.
        let (up, wait) = back(owed.clone(), &[stream("spotify", false, &[0.5])]);
        assert!(up.is_empty());
        assert_eq!(wait, owed);
        // The next song begins as quiet as the mixer remembers.
        let (up, wait) = back(owed, &[stream("spotify", true, &[0.08])]);
        assert_eq!(up[0].1, [0.8]);
        assert!(wait.is_empty());
    }

    /// With real players and a real mixer: `cargo test … -- --ignored mpris_`.
    #[cfg(target_os = "linux")]
    #[test]
    #[ignore = "needs a session bus with players, and pactl"]
    fn mpris_they_are_quiet_while_somebody_speaks() {
        let levels = || -> Vec<(String, Vec<f64>)> {
            volume::streams().into_iter().map(|s| (format!("{} {}", s.program, s.id), s.level)).collect()
        };
        let before = levels();
        assert!(!before.is_empty(), "nobody plays");
        let hush = begin(true);
        std::thread::sleep(Duration::from_millis(900));
        let meanwhile = levels();
        for ((_, was), (_, is)) in before.iter().zip(&meanwhile) {
            assert!(alike(is, &was.iter().map(|v| v * volume::QUIET).collect::<Vec<_>>()), "{was:?} {is:?}");
        }
        assert!(path().is_file(), "written down as long as it lasts");
        drop(hush);
        std::thread::sleep(Duration::from_millis(700));
        assert_eq!(levels(), before);
        assert!(!path().exists());
        // Nobi ends in the middle of it: the next one makes it good.
        let half = begin(true);
        std::thread::sleep(Duration::from_millis(900));
        std::mem::forget(half);
        assert_eq!(levels(), meanwhile);
        settle();
        assert_eq!(levels(), before);
        println!("{before:?}\n{meanwhile:?}");
    }
}
