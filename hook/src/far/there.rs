//! `nobi-hook there write <number>`: puts a settings file in the place of the one the user was shown.
//!
//! The same rules as on the user's own computer (`write_change` in src-tauri/src/hooks.rs), kept where the file is, so
//! that nothing can come between the look and the write: it goes only over exactly what was shown, after a dated copy of
//! that beside it, through a link to the file it leads to, with the mode it had, and whole or not at all.
//!
//! One line of JSON comes in: `path`, `before` (null: there was no file), `after` (null: the file goes), and `backup`,
//! where the copy is to lie. One line goes out, with what became of it.

use std::fs::{File, OpenOptions, Permissions};
use std::io::{BufRead, ErrorKind, Read, Write};
use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::path::{Component, Path, PathBuf};

use serde_json::{json, Value};

/// The longest line: two settings files of a megabyte, with all that JSON escapes.
const MAX_LINE: u64 = 16 << 20;

/// What kept a file from being written, in a word Nobi looks up.
#[derive(Debug, PartialEq)]
enum No {
    /// It is no longer what was shown.
    Changed,
    Denied,
    Full,
    /// The line isn't one of Nobi's.
    Unclear,
    Failed,
}

impl No {
    fn word(&self) -> &'static str {
        match self {
            No::Changed => "changed",
            No::Denied => "denied",
            No::Full => "full",
            No::Unclear => "unclear",
            No::Failed => "failed",
        }
    }
}

impl From<std::io::Error> for No {
    fn from(err: std::io::Error) -> Self {
        match (err.kind(), err.raw_os_error()) {
            (ErrorKind::PermissionDenied, _) | (_, Some(libc::EROFS)) => No::Denied,
            (_, Some(libc::ENOSPC | libc::EDQUOT)) => No::Full,
            _ => No::Failed,
        }
    }
}

pub fn run(number: &str) -> i32 {
    let mut line = Vec::new();
    let read = std::io::stdin().lock().take(MAX_LINE).read_until(b'\n', &mut line);
    let came = match read {
        Ok(_) if line.ends_with(b"\n") => write(&line),
        _ => Err(No::Unclear),
    };
    let says = match &came {
        Ok(kept) => json!({ "done": true, "kept": kept }),
        Err(no) => json!({ "done": false, "why": no.word() }),
    };
    let _ = writeln!(std::io::stdout(), "nobi-there 1 {number} {says}");
    i32::from(came.is_err())
}

/// A path as Nobi knows it from the look: whole, and without a way back up in it.
fn path_of(wish: &Value, key: &str) -> Option<PathBuf> {
    let path = PathBuf::from(wish[key].as_str()?);
    let plain =
        path.is_absolute() && path.file_name().is_some() && !path.components().any(|c| c == Component::ParentDir);
    plain.then_some(path)
}

/// Does it, and says where the copy of what was there lies.
fn write(line: &[u8]) -> Result<Option<PathBuf>, No> {
    let wish: Value = serde_json::from_slice(line).map_err(|_| No::Unclear)?;
    let path = path_of(&wish, "path").ok_or(No::Unclear)?;
    let text = |key: &str| match &wish[key] {
        Value::String(text) => Ok(Some(text.as_bytes())),
        Value::Null if wish.get(key).is_some() => Ok(None),
        _ => Err(No::Unclear),
    };
    let (before, after) = (text("before")?, text("after")?);
    // What stands there is never written over without a copy beside it.
    let backup = path_of(&wish, "backup").filter(|backup| backup.parent() == path.parent() && *backup != path);
    if before.is_some() && backup.is_none() || before == after {
        return Err(No::Unclear);
    }
    let unchanged = || match std::fs::read(&path) {
        Ok(now) if Some(now.as_slice()) == before => Ok(()),
        Err(err) if err.kind() == ErrorKind::NotFound && before.is_none() => Ok(()),
        Err(err) if err.kind() != ErrorKind::NotFound => Err(err.into()),
        _ => Err(No::Changed),
    };
    unchanged()?;
    let keep = || match (before, &backup) {
        (Some(bytes), Some(backup)) => write_new(backup, bytes).map(Some),
        _ => Ok(None),
    };
    let Some(after) = after else {
        let kept = keep()?;
        unchanged()?;
        std::fs::remove_file(&path)?;
        return Ok(kept);
    };
    let target = real_path(&path);
    if let Some(folder) = target.parent() {
        std::fs::create_dir_all(folder)?;
    }
    let fresh = beside(&target, &format!("nobi-{}", std::process::id()));
    let done = (|| {
        let _ = std::fs::remove_file(&fresh);
        let mut file = private(&fresh)?;
        file.write_all(after)?;
        if let Ok(meta) = std::fs::metadata(&target) {
            file.set_permissions(meta.permissions())?;
        }
        file.sync_all()?;
        let kept = keep()?;
        unchanged()?;
        std::fs::rename(&fresh, &target)?;
        Ok(kept)
    })();
    if done.is_err() {
        let _ = std::fs::remove_file(&fresh);
    }
    done
}

/// A file of this account's alone, where there was none.
fn private(path: &Path) -> std::io::Result<File> {
    let file = OpenOptions::new().write(true).create_new(true).mode(0o600).open(path)?;
    // Whatever mask the shell there has set.
    file.set_permissions(Permissions::from_mode(0o600))?;
    Ok(file)
}

fn beside(path: &Path, end: &str) -> PathBuf {
    let name = path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default();
    path.with_file_name(format!("{name}.{end}"))
}

/// Never over a copy that lies there already: `-2`, `-3`… then. Where it went.
fn write_new(path: &Path, bytes: &[u8]) -> Result<PathBuf, No> {
    let name = path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default();
    for n in 1..100 {
        let here = if n == 1 { path.to_path_buf() } else { path.with_file_name(format!("{name}-{n}")) };
        match private(&here) {
            Ok(mut file) => {
                file.write_all(bytes)?;
                file.sync_all()?;
                return Ok(here);
            }
            Err(err) if err.kind() == ErrorKind::AlreadyExists => {}
            Err(err) => return Err(err.into()),
        }
    }
    Err(No::Failed)
}

/// The file the path leads to: a link into somebody's dotfiles stays one.
fn real_path(path: &Path) -> PathBuf {
    let mut here = path.to_path_buf();
    for _ in 0..32 {
        let Ok(next) = std::fs::read_link(&here) else { break };
        // An absolute one takes the place of all before it.
        here = here.parent().unwrap_or(Path::new("/")).join(next);
    }
    here
}

#[cfg(test)]
mod tests {
    use super::super::door::tests::Somewhere;
    use super::*;

    fn home(tag: &str) -> Somewhere {
        let home = Somewhere::new(tag);
        std::fs::create_dir_all(home.0.join(".claude")).unwrap();
        home
    }

    fn wish(path: &Path, before: Option<&str>, after: Option<&str>) -> Vec<u8> {
        let backup = beside(path, "bak-20270101-120000");
        json!({ "path": path, "before": before, "after": after, "backup": backup }).to_string().into_bytes()
    }

    fn names(folder: &Path) -> Vec<String> {
        let all = std::fs::read_dir(folder).unwrap().flatten();
        let mut names: Vec<_> = all.map(|it| it.file_name().to_string_lossy().into_owned()).collect();
        names.sort();
        names
    }

    fn mode(path: &Path) -> u32 {
        std::fs::metadata(path).unwrap().permissions().mode() & 0o777
    }

    #[test]
    fn it_goes_over_what_was_shown_and_keeps_a_copy() {
        let home = home("write");
        let path = home.0.join(".claude/settings.json");
        std::fs::write(&path, "{\"a\":1}\n").unwrap();
        std::fs::set_permissions(&path, Permissions::from_mode(0o640)).unwrap();
        let kept = write(&wish(&path, Some("{\"a\":1}\n"), Some("{\"a\":2}\n"))).unwrap().unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "{\"a\":2}\n");
        assert_eq!(std::fs::read_to_string(&kept).unwrap(), "{\"a\":1}\n");
        assert_eq!((mode(&path), mode(&kept)), (0o640, 0o600), "it keeps its mode, and the copy is the user's alone");
        // The same second once more: the first copy stays.
        let again = write(&wish(&path, Some("{\"a\":2}\n"), Some("{}\n"))).unwrap().unwrap();
        assert!(again != kept && std::fs::read_to_string(&again).unwrap() == "{\"a\":2}\n");
        assert_eq!(
            names(&home.0.join(".claude")),
            ["settings.json", "settings.json.bak-20270101-120000", "settings.json.bak-20270101-120000-2"]
        );
    }

    #[test]
    fn what_has_changed_since_is_left_alone() {
        let home = home("since");
        let path = home.0.join(".claude/settings.json");
        // It came, it changed, and it went.
        std::fs::write(&path, "theirs").unwrap();
        assert_eq!(write(&wish(&path, None, Some("ours"))), Err(No::Changed));
        assert_eq!(write(&wish(&path, Some("as shown"), Some("ours"))), Err(No::Changed));
        assert_eq!(write(&wish(&path, Some("as shown"), None)), Err(No::Changed));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "theirs");
        std::fs::remove_file(&path).unwrap();
        assert_eq!(write(&wish(&path, Some("as shown"), Some("ours"))), Err(No::Changed));
        assert!(names(&home.0.join(".claude")).is_empty(), "and nothing lies about");
    }

    #[test]
    fn a_new_file_gets_its_folder_and_one_that_goes_leaves_a_copy() {
        let home = home("new");
        let path = home.0.join(".gemini/config/hooks.json");
        assert_eq!(write(&wish(&path, None, Some("{}"))), Ok(None));
        assert_eq!((std::fs::read_to_string(&path).unwrap().as_str(), mode(&path)), ("{}", 0o600));
        let kept = write(&wish(&path, Some("{}"), None)).unwrap().unwrap();
        assert!(!path.exists() && kept.is_file());
    }

    #[test]
    fn a_link_stays_a_link() {
        let home = home("dots");
        std::fs::create_dir(home.0.join("dots")).unwrap();
        let (real, path) = (home.0.join("dots/claude.json"), home.0.join(".claude/settings.json"));
        std::fs::write(&real, "{}").unwrap();
        std::os::unix::fs::symlink("../dots/claude.json", &path).unwrap();
        write(&wish(&path, Some("{}"), Some("[]"))).unwrap();
        assert!(std::fs::symlink_metadata(&path).unwrap().file_type().is_symlink());
        assert_eq!(std::fs::read_to_string(&real).unwrap(), "[]");
    }

    #[test]
    fn a_line_that_isnt_nobis_writes_nothing() {
        let home = home("unclear");
        let path = home.0.join(".claude/settings.json");
        std::fs::write(&path, "{}").unwrap();
        let with = |key: &str, value: Value| {
            let mut wish: Value = serde_json::from_slice(&wish(&path, Some("{}"), Some("[]"))).unwrap();
            wish[key] = value;
            wish.to_string().into_bytes()
        };
        let up = home.0.join(".claude/../settings.json");
        for line in [
            b"not json\n".to_vec(),
            b"{}\n".to_vec(),
            with("path", json!("settings.json")),
            with("path", json!(up)),
            with("path", json!("/")),
            with("before", json!(7)),
            // No copy, one elsewhere, and one in the place of the file itself.
            with("backup", Value::Null),
            with("backup", json!(home.0.join("elsewhere"))),
            with("backup", json!(path)),
            with("after", json!("{}")),
        ] {
            assert_eq!(write(&line), Err(No::Unclear), "{}", String::from_utf8_lossy(&line));
        }
        assert_eq!(names(&home.0.join(".claude")), ["settings.json"]);
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "{}");
    }

    #[test]
    fn what_went_wrong_is_one_word() {
        let word = |code: i32| No::from(std::io::Error::from_raw_os_error(code)).word();
        assert_eq!((word(libc::EACCES), word(libc::EPERM), word(libc::EROFS)), ("denied", "denied", "denied"));
        assert_eq!((word(libc::ENOSPC), word(libc::EDQUOT), word(libc::EIO)), ("full", "full", "failed"));
    }
}
