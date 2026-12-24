//! Short lists of fingerprints in Nobi's data folder: what the user said once and need
//! not say again. A list never holds the thing itself.

use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};

use crate::settings;

/// Longest list; the oldest go first.
const MOST: usize = 500;

/// Texts that give agents orders and that the user called fine (trap.rs).
pub const FINE_TEXTS: &str = "fine-texts.json";
/// Sessions that read such a text, and which (trap.rs).
pub const WARY_SESSIONS: &str = "wary-sessions.json";
/// Suggested rules the user doesn't want (suggest.rs).
pub const UNWANTED_RULES: &str = "unwanted-rules.json";

/// Stands for `text`.
pub fn print_of(text: &str) -> String {
    Sha256::digest(text.as_bytes()).iter().take(12).map(|byte| format!("{byte:02x}")).collect()
}

pub fn file(name: &str) -> PathBuf {
    settings::local_dir().join(name)
}

/// What the list holds; nothing when there is none, or none that can be read.
pub fn read(list: &Path) -> Vec<String> {
    std::fs::read(list).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default()
}

pub fn add(list: &Path, print: &str) {
    let mut known = read(list);
    if known.iter().any(|p| p == print) {
        return;
    }
    known.push(print.to_string());
    let first = known.len().saturating_sub(MOST);
    let json = serde_json::to_vec(&known[first..]).unwrap_or_default();
    if let Err(err) = settings::replace_private(list, &json) {
        crate::log::line(format!("{} could not be written: {err}", list.display()));
    }
}

/// The user thought better of it.
pub fn remove(list: &Path, print: &str) {
    let mut known = read(list);
    let had = known.len();
    known.retain(|p| p != print);
    if known.len() == had {
        return;
    }
    if let Err(err) = settings::replace_private(list, &serde_json::to_vec(&known).unwrap_or_default()) {
        crate::log::line(format!("{} could not be written: {err}", list.display()));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_list_keeps_what_is_new_and_drops_the_oldest() {
        let folder = std::env::temp_dir().join(format!("nobi-noted-{}", std::process::id()));
        let list = folder.join("list.json");
        assert!(read(&list).is_empty());
        add(&list, &print_of("a"));
        add(&list, &print_of("a"));
        add(&list, &print_of("b"));
        assert_eq!(read(&list), [print_of("a"), print_of("b")]);
        remove(&list, &print_of("a"));
        remove(&list, "never there");
        assert_eq!(read(&list), [print_of("b")]);
        std::fs::write(&list, serde_json::to_string(&(0..MOST).map(|i| i.to_string()).collect::<Vec<_>>()).unwrap())
            .unwrap();
        add(&list, "new");
        let kept = read(&list);
        assert_eq!((kept.len(), kept[0].as_str(), kept[MOST - 1].as_str()), (MOST, "1", "new"));
        std::fs::write(&list, "{").unwrap();
        assert!(read(&list).is_empty());
        let _ = std::fs::remove_dir_all(&folder);
    }
}
