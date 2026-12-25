//! The mode an agent works in, for those whose events don't say: whether it asks about
//! what it does, or about nothing. The brake goes by it (`brake.rs` in the app).
//!
//! Each of them keeps it in a file of its own, which is looked into for this one word and
//! for no longer than the relay waits for a disk (`in_time`). What can't be told is a mode
//! that asks, as for an agent that keeps it to itself.

use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::agents::{text_of, Fields};
use crate::{in_time, os};

/// Finds the mode, in the agent's own word for it.
pub type Look = fn(&Fields) -> Option<String>;

/// The most of a file that is read, from its end.
const MOST: u64 = 32 << 20;
/// Projects looked through for a session's folder.
const MOST_PROJECTS: usize = 512;

/// The user's folder as the agent has it.
pub fn home() -> Option<PathBuf> {
    let name = if cfg!(windows) { "USERPROFILE" } else { "HOME" };
    std::env::var_os(name).map(PathBuf::from).filter(|dir| dir.is_absolute())
}

/// The agent's own folder: where this variable says, or below the user's.
pub fn folder(variable: &str, below_home: &str) -> Option<PathBuf> {
    let told = std::env::var_os(variable).map(PathBuf::from).filter(|dir| dir.is_absolute());
    told.or_else(|| Some(home()?.join(below_home)))
}

fn ending(path: &Path) -> Option<Vec<u8>> {
    if !std::fs::symlink_metadata(path).ok()?.is_file() {
        return None;
    }
    let mut file = os::open_plain_file(path)?;
    let size = file.metadata().ok()?.len();
    file.seek(SeekFrom::Start(size.saturating_sub(MOST))).ok()?;
    let mut read = Vec::new();
    file.take(MOST).read_to_end(&mut read).ok()?;
    Some(read)
}

/// Kimi Code writes each change of it into the record of the session: the last one counts.
pub fn kimi(map: &Fields) -> Option<String> {
    let session = text_of(map, "session_id").to_string();
    // It is part of a path.
    if session.is_empty() || !session.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_')) {
        return None;
    }
    let folder = folder("KIMI_CODE_HOME", ".kimi-code")?;
    in_time(move || in_kimis_record(&folder, &session))
}

fn in_kimis_record(folder: &Path, session: &str) -> Option<String> {
    let projects = std::fs::read_dir(folder.join("sessions")).ok()?;
    let mut records =
        projects.flatten().take(MOST_PROJECTS).map(|at| at.path().join(session).join("agents/main/wire.jsonl"));
    let record = ending(&records.find(|file| file.is_file())?)?;
    let marker = b"\"permission.set_mode\"";
    let mut changes = record.rsplit(|b| *b == b'\n').filter(|line| line.windows(marker.len()).any(|w| w == marker));
    changes.find_map(|line| {
        let change = serde_json::from_slice::<Value>(line).ok()?;
        (change["type"] == "permission.set_mode").then(|| change["mode"].as_str().map(str::to_string))?
    })
}

/// Mistral Vibe keeps what its list of sessions shows beside the session.
pub fn vibe(map: &Fields) -> Option<String> {
    let session = PathBuf::from(text_of(map, "transcript_path"));
    in_time(move || in_vibes_summary(&session))
}

fn in_vibes_summary(session: &Path) -> Option<String> {
    if !session.is_absolute() {
        return None;
    }
    let summary = serde_json::from_slice::<Value>(&ending(&session.join("listing-summary.json"))?).ok()?;
    summary["entry"]["metadata"]["agent_name"].as_str().map(str::to_string)
}

/// Goose goes by a variable, else by its settings, and asks about nothing where neither says.
pub fn goose(_: &Fields) -> Option<String> {
    if let Some(said) = std::env::var("GOOSE_MODE").ok().filter(|mode| !mode.is_empty()) {
        return Some(said);
    }
    let settings = if cfg!(windows) {
        folder("APPDATA", "AppData/Roaming")?.join("Block/goose/config/config.yaml")
    } else {
        folder("XDG_CONFIG_HOME", ".config")?.join("goose/config.yaml")
    };
    Some(in_time(move || in_gooses_settings(&settings)).unwrap_or_else(|| "auto".into()))
}

fn in_gooses_settings(path: &Path) -> Option<String> {
    let text = String::from_utf8(ending(path)?).ok()?;
    let said = text.lines().find_map(|line| line.strip_prefix("GOOSE_MODE:"))?;
    let word = said.split('#').next()?.trim().trim_matches(['"', '\'']);
    (!word.is_empty()).then(|| word.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Folder(PathBuf);

    impl Folder {
        fn new(name: &str) -> Self {
            let at = std::env::temp_dir().join(format!("nobi-mode-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&at);
            Self(at)
        }
        fn write(&self, path: &str, text: &str) -> PathBuf {
            let at = self.0.join(path);
            std::fs::create_dir_all(at.parent().unwrap()).unwrap();
            std::fs::write(&at, text).unwrap();
            at
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn kimis_last_change_counts() {
        let f = Folder::new("kimi");
        let record = "sessions/wd_pr_1/session_a/agents/main/wire.jsonl";
        assert_eq!(in_kimis_record(&f.0, "session_a"), None);
        f.write("sessions/wd_other_2/session_b/agents/main/wire.jsonl", "{}\n");
        f.write(
            record,
            concat!(
                r#"{"type":"metadata"}"#,
                "\n",
                r#"{"type":"permission.set_mode","agentId":"main","mode":"manual","time":1}"#,
                "\n",
                r#"{"type":"permission.set_mode","agentId":"main","mode":"auto","time":2}"#,
                "\n",
                r#"{"type":"text","text":"{\"type\":\"permission.set_mode\",\"mode\":\"manual\"}"}"#,
                "\n"
            ),
        );
        assert_eq!(in_kimis_record(&f.0, "session_a").as_deref(), Some("auto"));
        assert_eq!(in_kimis_record(&f.0, "session_b"), None);
        let asked = |id: &str| kimi(serde_json::json!({ "session_id": id }).as_object().unwrap());
        assert_eq!((asked("../../etc"), asked("")), (None, None), "no way out of its folder");
    }

    #[test]
    fn vibes_and_gooses_are_one_word_in_a_file() {
        let f = Folder::new("others");
        let said = r#"{"summary_version":1,"entry":{"metadata":{"cwd":"/w","agent_name":"auto-approve"}}}"#;
        f.write("unified/s/listing-summary.json", said);
        assert_eq!(in_vibes_summary(&f.0.join("unified/s")).as_deref(), Some("auto-approve"));
        assert_eq!(in_vibes_summary(&f.0.join("unified/t")), None);
        assert_eq!(in_vibes_summary(Path::new("unified/s")), None);

        let mode = |text: &str| in_gooses_settings(&f.write("goose/config.yaml", text));
        assert_eq!(mode("GOOSE_MODEL: mock\nGOOSE_MODE: approve\nextensions:\n").as_deref(), Some("approve"));
        assert_eq!(mode("GOOSE_MODE: \"smart_approve\" # mine\n").as_deref(), Some("smart_approve"));
        assert_eq!(mode("extensions:\n  x:\n    GOOSE_MODE: no\n"), None);
    }
}
