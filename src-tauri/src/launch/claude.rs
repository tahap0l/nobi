//! What Claude Code itself has been told about work trees. `claude --worktree <name>` makes one, or opens the one that is
//! there, and takes it away as its session ends: with every file git ignores, as 2.1.357 calls that "no changes". So it is
//! started that way only where the user has told it how to make them; in one of Nobi's it starts like any other agent.

use std::path::{Path, PathBuf};

use serde_json::Value;

/// `~/.claude.json` grows with every project.
const MOST_BYTES: u64 = 64 << 20;

/// Whether the user has told Claude Code that they trust `folder`, or one it lies in. Where they haven't, `--worktree` ends
/// it at once, and without that it asks them.
pub fn trusts(folder: &Path) -> bool {
    let (_, moved) = crate::risk::user_folders();
    trusts_by(&moved.map_or_else(crate::sys::home, PathBuf::from).join(".claude.json"), folder)
}

fn trusts_by(file: &Path, folder: &Path) -> bool {
    let known: Value = read(file);
    let Some(projects) = known["projects"].as_object() else { return false };
    let plain = |path: &str| {
        let path = path.replace('\\', "/");
        if cfg!(windows) {
            path.to_lowercase()
        } else {
            path
        }
    };
    let trusted = |folder: &Path| {
        let folder = plain(&folder.to_string_lossy());
        projects.iter().any(|(path, its)| plain(path) == folder && its["hasTrustDialogAccepted"] == true)
    };
    folder.ancestors().any(trusted)
}

/// Whether the user has a way of their own to have work trees made: a hook that makes them, or folders to link and to
/// leave out. That is Claude Code's to follow, so it makes the work tree then, and Nobi only names it.
pub fn has_a_way(project: &Path) -> bool {
    let own = project.join(".claude");
    let files = [crate::hooks::settings_path(), own.join("settings.json"), own.join("settings.local.json")];
    files.iter().any(|file| {
        let settings = read(file);
        let set = |value: &Value| match value {
            Value::Object(map) => !map.is_empty(),
            Value::Array(list) => !list.is_empty(),
            _ => false,
        };
        set(&settings["worktree"]) || set(&settings["hooks"]["WorktreeCreate"])
    })
}

fn read(file: &Path) -> Value {
    let bytes = crate::sys::read_at_most(file, MOST_BYTES).unwrap_or_default();
    serde_json::from_slice(&bytes).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_folder_is_trusted_with_all_that_is_in_it() {
        let dir = std::env::temp_dir().join(format!("nobi-trusts-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join(".claude.json");
        assert!(!trusts_by(&file, Path::new("/src/shop")), "there is no such file");
        let known = r#"{"projects":{"/src/shop":{"hasTrustDialogAccepted":true},"/src/other":{"allowedTools":[]},
            "/src/no":{"hasTrustDialogAccepted":false}}}"#;
        std::fs::write(&file, known).unwrap();
        assert!(trusts_by(&file, Path::new("/src/shop")));
        assert!(trusts_by(&file, Path::new("/src/shop/api")));
        for folder in ["/src", "/src/shopping", "/src/other", "/src/no"] {
            assert!(!trusts_by(&file, Path::new(folder)), "{folder}");
        }
        std::fs::write(&file, "{").unwrap();
        assert!(!trusts_by(&file, Path::new("/src/shop")));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_users_own_way_is_found_in_the_project() {
        let dir = std::env::temp_dir().join(format!("nobi-own-way-{}", std::process::id()));
        std::fs::create_dir_all(dir.join(".claude")).unwrap();
        let says = |file: &str, text: &str| {
            std::fs::write(dir.join(".claude").join(file), text).unwrap();
            has_a_way(&dir)
        };
        assert!(!says("settings.json", r#"{"hooks":{"Stop":[{}]},"worktree":{}}"#));
        assert!(says("settings.local.json", r#"{"worktree":{"symlinkDirectories":["node_modules"]}}"#));
        assert!(!says("settings.local.json", "{}"));
        assert!(says("settings.json", r#"{"hooks":{"WorktreeCreate":[{"hooks":[]}]}}"#));
        std::fs::remove_dir_all(dir).unwrap();
    }
}
