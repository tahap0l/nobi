//! What an older Nobi has left in the data folder, and nothing reads any more. It goes at the first start that finds
//! it, whichever version that comes from. Only what is named here does, and a folder only once it is empty.

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use crate::{log, settings};

/// What 4.5.0 to 4.6.4 fetched for the user, once, to understand a spoken command with: 80 MB.
const FOLDER: &str = "voice";
const FILE: &str = "nobi-ears-1.bin";
/// A download that was cut short.
const BEGUN: &str = "nobi-ears-1.bin.part";
/// How loud the players were that they made quieter while somebody spoke: there only if they were cut short, too.
const NOTE: &str = "hushed.json";

/// Spoken commands were in use here until this start.
static HEARD: AtomicBool = AtomicBool::new(false);

/// Whether they were: the island says once that they have gone (src/core/news.ts).
pub fn voice_gone() -> bool {
    HEARD.load(Ordering::Relaxed) || was_used(&settings::local_dir())
}

fn was_used(data: &Path) -> bool {
    data.join(FOLDER).join(FILE).is_file()
}

pub fn tidy() {
    let data = settings::local_dir();
    HEARD.fetch_or(was_used(&data), Ordering::Relaxed);
    if clear(&data) {
        log::line(format!("{FOLDER}/{FILE} is gone: nothing needs it any more"));
    }
}

/// Whether it was there, and has gone.
fn clear(data: &Path) -> bool {
    let _ = std::fs::remove_file(data.join(NOTE));
    let folder = data.join(FOLDER);
    let [whole, begun] = [FILE, BEGUN].map(|name| std::fs::remove_file(folder.join(name)).is_ok());
    let gone = whole || begun;
    if gone {
        // Refused while anything else is in it.
        let _ = std::fs::remove_dir(folder);
    }
    gone
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Everything below `folder`, by its path from there.
    fn names(folder: &Path) -> Vec<String> {
        let mut all = Vec::new();
        let mut ahead = vec![folder.to_path_buf()];
        while let Some(at) = ahead.pop() {
            for one in std::fs::read_dir(at).unwrap().flatten() {
                let path = one.path();
                all.push(path.strip_prefix(folder).unwrap().to_string_lossy().replace('\\', "/"));
                if path.is_dir() {
                    ahead.push(path);
                }
            }
        }
        all.sort();
        all
    }

    #[test]
    fn the_file_nobody_needs_goes_once_and_nothing_beside_it() {
        let data = std::env::temp_dir().join(format!("nobi-leftover-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&data);
        let put = |name: &str| {
            let path = data.join(name);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, "x").unwrap();
        };
        let others = ["audit.jsonl", "nobi-ears-1.bin", "sounds/timer.wav"];
        others.iter().for_each(|name| put(name));
        let kept = names(&data);
        assert!(!clear(&data), "whoever never had it");
        assert_eq!(names(&data), kept);

        put("voice/nobi-ears-1.bin");
        put("hushed.json");
        assert!(was_used(&data) && clear(&data));
        assert_eq!(names(&data), kept, "its folder went with it");
        assert!(!was_used(&data) && !clear(&data), "once");
        put("voice/nobi-ears-1.bin.part");
        assert!(!was_used(&data) && clear(&data));
        assert_eq!(names(&data), kept, "a download that was cut short");

        // Something of the user's lies there as well.
        put("voice/nobi-ears-1.bin");
        put("voice/my own.wav");
        put("voice/takes/nobi-ears-1.bin");
        let kept: Vec<_> = names(&data).into_iter().filter(|name| name != "voice/nobi-ears-1.bin").collect();
        assert!(clear(&data));
        assert_eq!(names(&data), kept);

        // Nor does an empty folder go that it didn't come from, or one that only has the file's name.
        std::fs::remove_dir_all(data.join("voice")).unwrap();
        std::fs::create_dir_all(data.join("voice")).unwrap();
        assert!(!clear(&data) && data.join("voice").is_dir());
        put("voice/nobi-ears-1.bin/x");
        assert!(!clear(&data) && data.join("voice/nobi-ears-1.bin/x").is_file());
        std::fs::remove_dir_all(&data).unwrap();
    }
}
