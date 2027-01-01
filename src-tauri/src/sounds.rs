//! The user's own sounds. Every cue is synthesised by the page (`src/core/sound.ts`);
//! a file named after a cue in the `sounds` folder next to the settings is played
//! in its place. Only local files, only by those fixed names: nothing is downloaded,
//! and nothing but the cue's own name decides which file is read.

use std::path::{Path, PathBuf};

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Serialize;
use tauri::{Emitter, Manager};

/// The cues, as `sound.ts` names them (`contract.rs` keeps the two the same).
pub const CUES: [&str; 19] = [
    "hoot", "peek", "open", "close", "approval", "danger", "allow", "deny", "finish", "error", "tick", "poke", "dizzy",
    "blip", "focus", "timer", "reminder", "knock", "talk",
];

/// The formats looked for, in this order when a cue has more than one file.
pub const EXTENSIONS: [&str; 5] = ["wav", "mp3", "m4a", "ogg", "flac"];

/// A cue is a second or two; anything larger is not one.
pub const MAX_BYTES: u64 = 1024 * 1024;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CustomSound {
    pub name: String,
    pub file: String,
    /// The file, base64.
    pub data: String,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CustomSounds {
    pub folder: String,
    pub sounds: Vec<CustomSound>,
    /// Files with a cue's name that are over the limit, so the page can say so.
    pub too_large: Vec<String>,
    /// Files no sound is played from: their names are none of a sound's.
    pub unknown: Vec<String>,
}

/// So many of the files nothing is played from are named.
const MOST_UNKNOWN: usize = 12;

pub fn dir() -> PathBuf {
    crate::settings::config_dir().join("sounds")
}

/// What the folder holds: for each cue, its first readable file within the limit.
pub fn scan(dir: &Path) -> CustomSounds {
    let mut sounds = Vec::new();
    let mut too_large = Vec::new();
    let entries = std::fs::read_dir(dir).into_iter().flatten().flatten().take(500);
    let mut there: Vec<String> = entries.map(|e| e.file_name().to_string_lossy().into_owned()).collect();
    there.sort();
    for cue in CUES {
        for ext in EXTENSIONS {
            // "Finish.WAV" is meant for the same sound, also where file names tell case apart.
            let name = format!("{cue}.{ext}");
            let Some(file) = there.iter().find(|f| f.eq_ignore_ascii_case(&name)).cloned() else { continue };
            let path = dir.join(&file);
            // A regular file of the user's, not a link to somewhere else.
            let Ok(meta) = std::fs::symlink_metadata(&path) else { continue };
            if !meta.is_file() {
                continue;
            }
            if meta.len() == 0 {
                continue;
            }
            if meta.len() > MAX_BYTES {
                too_large.push(file);
                continue;
            }
            let Ok(bytes) = std::fs::read(&path) else { continue };
            if bytes.len() as u64 > MAX_BYTES {
                too_large.push(file);
                continue;
            }
            sounds.push(CustomSound { name: cue.to_string(), file, data: STANDARD.encode(bytes) });
            break;
        }
    }
    let known = |file: &str| {
        let (cue, ext) = file.rsplit_once('.').unwrap_or((file, ""));
        let any = |list: &[&str], word: &str| list.iter().any(|w| w.eq_ignore_ascii_case(word));
        any(&CUES, cue) && any(&EXTENSIONS, ext)
    };
    // What the system itself leaves in a folder is nobody's sound.
    let unknown = there.iter().filter(|f| !f.starts_with('.') && !f.eq_ignore_ascii_case("desktop.ini") && !known(f));
    let unknown = unknown.take(MOST_UNKNOWN).cloned().collect();
    CustomSounds { folder: dir.display().to_string(), sounds, too_large, unknown }
}

/// The user's sound files. The settings window passes `announce` after the
/// user asks for the folder to be read again, so the island reads it too.
#[tauri::command(async)]
pub fn custom_sounds(window: tauri::WebviewWindow, announce: bool) -> CustomSounds {
    let found = scan(&dir());
    if announce && window.label() != crate::island::WINDOW_LABEL {
        let _ = window.app_handle().emit_to(crate::island::WINDOW_LABEL, "sounds-changed", ());
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("nobi-sounds-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn a_missing_folder_is_no_sounds() {
        let d = std::env::temp_dir().join(format!("nobi-sounds-none-{}", std::process::id()));
        let found = scan(&d);
        assert!(found.sounds.is_empty() && found.too_large.is_empty());
    }

    #[test]
    fn only_files_named_after_a_cue_are_read() {
        let d = folder("names");
        std::fs::write(d.join("finish.wav"), b"RIFF").unwrap();
        std::fs::write(d.join("finish.mp3"), b"second choice").unwrap();
        std::fs::write(d.join("song.mp3"), b"not a cue").unwrap();
        std::fs::write(d.join("hoot.txt"), b"not a sound").unwrap();
        std::fs::write(d.join("deny.ogg"), b"").unwrap();
        std::fs::create_dir(d.join("allow.wav")).unwrap();
        let found = scan(&d);
        assert_eq!(
            found.sounds,
            vec![CustomSound { name: "finish".into(), file: "finish.wav".into(), data: STANDARD.encode(b"RIFF") }]
        );
        assert!(found.too_large.is_empty());
        assert_eq!(found.unknown, ["hoot.txt", "song.mp3"]);
        std::fs::write(d.join("Allow.MP3"), b"loud").unwrap();
        assert_eq!(scan(&d).sounds.iter().map(|s| s.file.as_str()).collect::<Vec<_>>(), ["Allow.MP3", "finish.wav"]);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn a_file_over_the_limit_is_named_not_read() {
        let d = folder("large");
        std::fs::write(d.join("error.wav"), vec![0u8; MAX_BYTES as usize + 1]).unwrap();
        std::fs::write(d.join("error.mp3"), b"small").unwrap();
        let found = scan(&d);
        assert_eq!(found.too_large, vec!["error.wav".to_string()]);
        // The next format for the same cue still counts.
        assert_eq!(found.sounds.len(), 1);
        assert_eq!(found.sounds[0].file, "error.mp3");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[cfg(unix)]
    #[test]
    fn a_link_is_not_followed() {
        let d = folder("link");
        let elsewhere = d.join("elsewhere.bin");
        std::fs::write(&elsewhere, b"secret").unwrap();
        std::os::unix::fs::symlink(&elsewhere, d.join("hoot.wav")).unwrap();
        assert!(scan(&d).sounds.is_empty());
        let _ = std::fs::remove_dir_all(&d);
    }
}
