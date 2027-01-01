//! Lines the mascot has read wrongly, by the user's own word ("That's not what I meant"): what was typed, what came of it,
//! and what they wanted instead. A list for whoever wants to make it better, in Nobi's data folder. It goes nowhere: the
//! user reads it, saves it into a file or deletes it in Settings.
//!
//! What a line says of somebody isn't needed to see how it was read. Addresses, numbers and keys are taken out of it before
//! it is written down, and names as far as a capital letter tells one: not in German, where every noun has one, and not
//! where there are none.

use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, PoisonError};

use regex::{Captures, Regex};
use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::audit::now_ms;
use crate::picker::{Ask, What};
use crate::{i18n::pick, settings};

const FILE: &str = "misread.json";
const MOST: usize = 200;
/// Longest line, in characters; a longer one is a text and no wish.
const LONGEST: usize = 300;
/// The words the page has for what a line may ask for.
const WISHES: [&str; 24] = [
    "ask", "note", "timer", "sum", "day", "weather", "song", "computer", "level", "deed", "own", "look", "watch",
    "site", "open", "me", "called", "until", "one", "past", "search", "when", "cancel", "other",
];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Misread {
    at: u64,
    version: String,
    language: String,
    line: String,
    /// What came of it, and what was wanted.
    got: String,
    wanted: String,
}

static BOOK: Mutex<()> = Mutex::new(());

fn file() -> PathBuf {
    settings::local_dir().join(FILE)
}

fn read(file: &Path) -> Vec<Misread> {
    serde_json::from_slice(&crate::sys::read_at_most(file, 1 << 20).unwrap_or_default()).unwrap_or_default()
}

/// The line without what is somebody's own.
fn clean(line: &str, language: &str) -> String {
    static ADDRESS: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"(?i)\S+@\S+|\bhttps?://\S+|\bwww\.\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|dev|app|tr|de|fr|uk|eu)\b\S*").expect("a pattern")
    });
    // A number to call or to pay. A time and a length are shorter, and a date is how the line was read.
    static NUMBER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\+?\d(?:[\s().-]?\d){6,}").expect("a pattern"));
    static DATE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^(?:\d{1,2}[.-]\d{1,2}[.-]\d{4}|\d{4}-\d{2}-\d{2})\b").expect("a pattern"));
    let line = crate::redact::redact(line);
    let line = ADDRESS.replace_all(&line, "[address]");
    let line = NUMBER
        .replace_all(&line, |it: &Captures| if DATE.is_match(&it[0]) { it[0].to_string() } else { "[number]".into() })
        .into_owned();
    // In German every noun has a capital letter, and Chinese, Japanese and Korean have none.
    if language == "de" {
        return line;
    }
    let mut first = true;
    line.split_inclusive(char::is_whitespace)
        .map(|word| {
            let begins = std::mem::replace(&mut first, false);
            let bare = word.trim();
            let end = &word[word.trim_end().len()..];
            let is_name = !begins
                && bare.chars().next().is_some_and(char::is_uppercase)
                && bare.chars().skip(1).any(char::is_lowercase);
            // "Ayşe'yi": what hangs on a name says how the line is built.
            let hangs = bare.find(['\'', '’']).map_or("", |at| &bare[at..]);
            if is_name {
                format!("[name]{hangs}{end}")
            } else {
                word.to_string()
            }
        })
        .collect()
}

fn add(file: &Path, line: &str, language: &str, got: &str, wanted: &str) -> Result<usize, String> {
    if !WISHES.contains(&got) || !WISHES.contains(&wanted) || line.trim().is_empty() || line.chars().count() > LONGEST {
        return Err("line".into());
    }
    let language: String = language.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').take(10).collect();
    let _book = BOOK.lock().unwrap_or_else(PoisonError::into_inner);
    let mut all = read(file);
    all.push(Misread {
        at: now_ms(),
        version: env!("CARGO_PKG_VERSION").into(),
        line: clean(line.trim(), &language),
        language,
        got: got.into(),
        wanted: wanted.into(),
    });
    let from = all.len().saturating_sub(MOST);
    all.drain(..from);
    let text = serde_json::to_vec_pretty(&all).map_err(|e| e.to_string())?;
    settings::replace_private(file, &text).map_err(|e| e.to_string())?;
    Ok(all.len())
}

/// The user says what they had wanted instead.
#[tauri::command(async)]
pub fn misread_add(line: String, language: String, got: String, wanted: String) -> Result<(), String> {
    add(&file(), &line, &language, &got, &wanted).map(drop)
}

/// How many there are.
#[tauri::command(async)]
pub fn misread_count() -> usize {
    read(&file()).len()
}

/// Writes them into a file of the user's choice. None: they chose none.
#[tauri::command]
pub async fn misread_export(app: AppHandle) -> Result<Option<String>, String> {
    let all = read(&file());
    let ask = Ask {
        name: Some(pick("nobi-misread.json", "nobi-yanlis-anlasilan.json").into()),
        kind: Some(("JSON", &["json"])),
        ..Ask::new(pick("Save what was misread", "Yanlış anlaşılanları kaydet"), What::Save)
    };
    let Some(path) = ask.one(&app).await else { return Ok(None) };
    let text = serde_json::to_string_pretty(&all).map_err(|e| e.to_string())?;
    std::fs::write(&path, text + "\n").map_err(|e| e.to_string())?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// Deletes them all.
#[tauri::command(async)]
pub fn misread_forget() -> Result<(), String> {
    match std::fs::remove_file(file()) {
        Err(why) if why.kind() != std::io::ErrorKind::NotFound => Err(why.to_string()),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_is_somebody_s_own_is_taken_out_of_a_line() {
        for (line, language, kept) in [
            ("5 dk sonra değil 10 dk sonra hatırlat", "tr", "5 dk sonra değil 10 dk sonra hatırlat"),
            ("yarın 3'te Ayşe'yi ara", "tr", "yarın 3'te [name]'yi ara"),
            ("Yarın saat 10:75 toplantı", "tr", "Yarın saat 10:75 toplantı"),
            ("call Bob at +90 532 123 45 67 tomorrow", "en", "call [name] at [number] tomorrow"),
            ("mail ada.l@firm.example the plan", "en", "mail [address] the plan"),
            ("open https://bank.example/me?id=7 at 5", "en", "open [address] at 5"),
            ("Morgen um 3 Zahnarzt", "de", "Morgen um 3 Zahnarzt"),
            ("24.12.2026 09:30 dentist", "en", "24.12.2026 09:30 dentist"),
        ] {
            assert_eq!(clean(line, language), kept);
        }
        assert!(!clean("the key is ghp_abcdefghijklmnopqrstuvwxyz0123456789", "en").contains("ghp_abc"));
    }

    #[test]
    fn a_list_is_kept_as_long_as_it_is_useful_and_takes_nothing_else() {
        let dir = std::env::temp_dir().join(format!("nobi-misread-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join(FILE);
        assert_eq!(add(&file, " 5 dk önce ", "tr", "timer", "ask").unwrap(), 1);
        let one = &read(&file)[0];
        assert_eq!(
            (one.line.as_str(), one.language.as_str(), one.got.as_str(), one.wanted.as_str()),
            ("5 dk önce", "tr", "timer", "ask")
        );
        assert_eq!(one.version, env!("CARGO_PKG_VERSION"));
        for (line, got) in [("", "timer"), ("x", "rm -rf"), (&*"a".repeat(LONGEST + 1), "timer")] {
            assert!(add(&file, line, "tr", got, "ask").is_err());
        }
        for n in 0..MOST {
            add(&file, &format!("line {n}"), "en", "note", "ask").unwrap();
        }
        let all = read(&file);
        assert_eq!((all.len(), all[0].line.as_str()), (MOST, "line 0"), "the oldest went");
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
