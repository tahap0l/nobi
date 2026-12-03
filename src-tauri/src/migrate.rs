//! Nobi was called Nöbetçi before 3.0. On the first start after the rename the
//! old install's settings, rules, history and agenda are copied over, the old
//! OpenAI key moves to the new credential-store entry, and the old login entry
//! is taken out (the new one is made when the copied settings ask for it).
//!
//! Nothing here touches `~/.claude/settings.json` or Codex's and Cursor's
//! hooks.json: hooks that still run the old relay show as out of date in
//! Settings and are replaced through the reviewed diff like any other update.
//! Until then they keep working: at every start the old relay, where it is
//! still in place, gets the current relay's bytes (`hooks::ensure_hook_exe`).
//! Nöbetçi's own relay talks only to Nöbetçi's socket, and up to 2.4.1 it
//! denies every Cursor command it cannot ask about. On Windows the installer
//! runs Nöbetçi's uninstaller as an update, which leaves the hooks alone, and
//! puts the relay back where an uninstaller up to 2.4.1 deleted it
//! (src-tauri/nsis/hooks.nsh). 3.0.0's installer ran it as a full uninstall,
//! which took every agent's entries out: for two weeks after such a move
//! (`recent_move`) Settings points at the Codex and Cursor connections it took
//! (`agent_hooks::lost_in_move`), to be connected again the reviewed way.
//!
//! The copy happens once. A marker in the new config folder says so, and one
//! in the old folders too, so data deleted from Nobi's own folders later (by
//! the uninstaller's "Delete the application data", or by hand) is never
//! brought back from Nöbetçi's. The old folders are otherwise left as they are:
//! a user may go back to Nöbetçi, and its hooks may still run its relay.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use crate::settings;

/// The folder name before 3.0, next to the new one.
const LEGACY_DIR: &str = if cfg!(target_os = "linux") { "nobetci" } else { "Nobetci" };
/// The relay's file name before 3.0, in the old folder's `bin`.
const LEGACY_RELAY: &str = if cfg!(windows) { "nobetci-hook.exe" } else { "nobetci-hook" };
/// The product name before 3.0: what the old login entry is named after.
const LEGACY_APP_NAME: &str = "Nobetci";
/// Written into the new config folder once a migration has run, so a later
/// start never copies over the user's newer data.
const MARKER: &str = ".migrated-from-nobetci";
/// Written into the old folders once their data has come over, so it never
/// comes over again, not even once Nobi's own folders are gone.
const LEGACY_MARKER: &str = ".migrated-to-nobi";
/// How long after the move Settings keeps pointing at agent connections the
/// move took out (`agent_hooks::lost_in_move`).
const RECENT: Duration = Duration::from_secs(14 * 24 * 60 * 60);

/// The old folder beside a new one: `…/Nobi` → `…/Nobetci`.
fn legacy_of(new: &Path) -> Option<PathBuf> {
    new.parent().map(|p| p.join(LEGACY_DIR))
}

/// Where Nöbetçi kept its relay, beside Nobi's: the program that hook entries
/// written before 3.0 still run.
pub fn legacy_relay_path() -> Option<PathBuf> {
    legacy_of(&settings::local_dir()).map(|dir| dir.join("bin").join(LEGACY_RELAY))
}

/// Files of the old install that are not data: the relay and its uninstaller
/// are reinstalled under the new name, the log and socket are per run.
fn keep(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    !(lower.ends_with(".log")
        || lower.contains(".log.")
        || lower.ends_with(".sock")
        || lower.ends_with(".exe")
        || lower.ends_with(".tmp")
        || lower == MARKER
        || lower == LEGACY_MARKER)
}

/// Copies the top-level files of `old` that `keep` allows into `new`, never
/// over a file already there. Returns how many were copied.
fn copy_files(old: &Path, new: &Path) -> usize {
    let Ok(entries) = std::fs::read_dir(old) else { return 0 };
    let mut copied = 0;
    for entry in entries.flatten() {
        let Ok(kind) = entry.file_type() else { continue };
        let name = entry.file_name();
        let Some(text) = name.to_str() else { continue };
        if !kind.is_file() || !keep(text) {
            continue;
        }
        let dest = new.join(&name);
        if dest.exists() || std::fs::create_dir_all(new).is_err() {
            continue;
        }
        // fs::copy keeps the permission bits (0600 history stays 0600).
        if std::fs::copy(entry.path(), &dest).is_ok() {
            copied += 1;
        }
    }
    copied
}

/// What a migration found; `copied` > 0 means the old install's data came over.
pub struct Outcome {
    pub copied: usize,
}

/// Runs before the settings are first read. Pairs of (old, new) folders are
/// copied only while the new install has no settings of its own.
pub fn run() -> Outcome {
    let config = settings::config_dir();
    let local = settings::local_dir();
    let outcome = migrate_dirs(&config, &local);
    if outcome.copied > 0 {
        crate::log::line(format!("migrated {} file(s) from the Nöbetçi install", outcome.copied));
    }
    outcome
}

fn migrate_dirs(config: &Path, local: &Path) -> Outcome {
    let marker = config.join(MARKER);
    let mut pairs = vec![(legacy_of(config), config)];
    if local != config {
        pairs.push((legacy_of(local), local));
    }
    let pairs: Vec<(PathBuf, &Path)> =
        pairs.into_iter().filter_map(|(old, new)| old.filter(|o| o.is_dir()).map(|o| (o, new))).collect();
    let olds: Vec<PathBuf> = pairs.iter().map(|(old, _)| old.clone()).collect();
    if marker.exists() {
        // Moved by an earlier start (3.0.0's included, which marked only the
        // new folder).
        mark_legacy(&olds);
        return Outcome { copied: 0 };
    }
    if config.join("settings.json").exists() || olds.iter().any(|old| old.join(LEGACY_MARKER).exists()) {
        return Outcome { copied: 0 };
    }
    let copied = pairs.iter().map(|(old, new)| copy_files(old, new)).sum();
    if !olds.is_empty() {
        if std::fs::create_dir_all(config).is_ok() {
            let _ = std::fs::write(&marker, b"");
        }
        mark_legacy(&olds);
    }
    Outcome { copied }
}

/// Leaves `LEGACY_MARKER` in each old folder that lacks it. A folder that
/// can't be written to only means the next start tries again: Nobi's own
/// marker keeps the copy from happening twice while its folders are there.
fn mark_legacy(olds: &[PathBuf]) {
    for old in olds {
        let path = old.join(LEGACY_MARKER);
        if !path.exists() {
            if let Err(err) = std::fs::write(&path, b"") {
                crate::log::line(format!("could not mark {} as moved to Nobi: {err}", old.display()));
            }
        }
    }
}

/// When this install's data came over from Nöbetçi (the marker's time), if
/// that was in the last two weeks: also for installs moved by an earlier
/// start, 3.0.0's included.
pub fn recent_move() -> Option<SystemTime> {
    moved_within(&settings::config_dir(), SystemTime::now())
}

fn moved_within(config: &Path, now: SystemTime) -> Option<SystemTime> {
    let at = std::fs::metadata(config.join(MARKER)).and_then(|meta| meta.modified()).ok()?;
    // A time ahead of the clock counts as just now.
    (now.duration_since(at).unwrap_or_default() <= RECENT).then_some(at)
}

/// Takes out the old install's login entry: its name was the old product name,
/// and it starts a program the rename has replaced. Whether the new one is made
/// follows the copied `autostart` setting (see `lib.rs`).
pub fn remove_legacy_login_entry() -> bool {
    let mut builder = auto_launch::AutoLaunchBuilder::new();
    builder.set_app_name(LEGACY_APP_NAME);
    let exe = std::env::current_exe().map(|p| p.display().to_string()).unwrap_or_default();
    builder.set_app_path(&exe);
    #[cfg(target_os = "macos")]
    builder.set_macos_launch_mode(auto_launch::MacOSLaunchMode::LaunchAgent);
    let Ok(old) = builder.build() else { return false };
    match old.is_enabled() {
        Ok(true) => match old.disable() {
            Ok(()) => {
                crate::log::line("removed the Nöbetçi login entry");
                true
            }
            Err(err) => {
                crate::log::line(format!("could not remove the Nöbetçi login entry: {err}"));
                false
            }
        },
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("nobi-migrate-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn the_old_install_comes_over_once_and_never_over_new_data() {
        let root = temp("once");
        let (old_cfg, old_local) = (root.join("cfg").join(LEGACY_DIR), root.join("local").join(LEGACY_DIR));
        let (cfg, local) = (root.join("cfg").join("Nobi"), root.join("local").join("Nobi"));
        std::fs::create_dir_all(old_cfg.join("bin")).unwrap();
        std::fs::create_dir_all(&old_local).unwrap();
        for (dir, name) in [
            (&old_cfg, "settings.json"),
            (&old_cfg, "agenda.json"),
            (&old_local, "audit.jsonl"),
            (&old_local, "nobetci.log"),
            (&old_local, "uninstall.exe"),
        ] {
            std::fs::write(dir.join(name), name).unwrap();
        }
        std::fs::write(old_cfg.join("bin").join("nobetci-hook.exe"), "x").unwrap();

        assert_eq!(migrate_dirs(&cfg, &local).copied, 3);
        assert_eq!(std::fs::read_to_string(cfg.join("settings.json")).unwrap(), "settings.json");
        assert!(cfg.join("agenda.json").exists() && local.join("audit.jsonl").exists());
        assert!(!local.join("nobetci.log").exists() && !local.join("uninstall.exe").exists());
        assert!(!cfg.join("bin").exists());
        // The old folders stay, marked as moved; the marks never come over.
        assert!(old_cfg.join("settings.json").exists());
        assert!(old_cfg.join(LEGACY_MARKER).exists() && old_local.join(LEGACY_MARKER).exists());
        assert!(!cfg.join(LEGACY_MARKER).exists() && !local.join(LEGACY_MARKER).exists());

        // A second start copies nothing, even once the new settings are gone.
        std::fs::write(cfg.join("settings.json"), "mine").unwrap();
        std::fs::remove_file(cfg.join("agenda.json")).unwrap();
        assert_eq!(migrate_dirs(&cfg, &local).copied, 0);
        assert!(!cfg.join("agenda.json").exists());

        // Nor once Nobi's folders are gone altogether ("Delete the application
        // data", or by hand): the history is not brought back.
        std::fs::remove_dir_all(&cfg).unwrap();
        std::fs::remove_dir_all(&local).unwrap();
        assert_eq!(migrate_dirs(&cfg, &local).copied, 0);
        assert!(!local.join("audit.jsonl").exists() && !cfg.exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    /// An install 3.0.0 moved marked only its own folder: the old ones get
    /// their mark at the next start, before Nobi's folders could go.
    #[test]
    fn an_earlier_move_marks_the_old_folders_too() {
        let root = temp("earlier");
        let (old, cfg) = (root.join(LEGACY_DIR), root.join("Nobi"));
        std::fs::create_dir_all(&old).unwrap();
        std::fs::create_dir_all(&cfg).unwrap();
        std::fs::write(old.join("audit.jsonl"), "old").unwrap();
        std::fs::write(cfg.join(MARKER), "").unwrap();
        assert_eq!(migrate_dirs(&cfg, &cfg).copied, 0);
        assert!(old.join(LEGACY_MARKER).exists());
        std::fs::remove_dir_all(&cfg).unwrap();
        assert_eq!(migrate_dirs(&cfg, &cfg).copied, 0);
        assert!(!cfg.exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_fresh_install_without_an_old_one_writes_nothing() {
        let root = temp("fresh");
        let cfg = root.join("Nobi");
        assert_eq!(migrate_dirs(&cfg, &cfg).copied, 0);
        assert!(!cfg.exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    /// The move's time comes from the marker, for two weeks after it.
    #[test]
    fn a_move_counts_as_recent_for_two_weeks() {
        let root = temp("recent");
        let (old, cfg) = (root.join(LEGACY_DIR), root.join("Nobi"));
        let now = SystemTime::now();
        assert_eq!(moved_within(&cfg, now), None, "nothing moved yet");
        std::fs::create_dir_all(&old).unwrap();
        std::fs::write(old.join("settings.json"), "old").unwrap();
        migrate_dirs(&cfg, &cfg);
        let at = moved_within(&cfg, now).expect("the marker says when");
        assert_eq!(Some(at), std::fs::metadata(cfg.join(MARKER)).unwrap().modified().ok());
        let day = Duration::from_secs(24 * 60 * 60);
        assert_eq!(moved_within(&cfg, at + 13 * day), Some(at));
        assert_eq!(moved_within(&cfg, at + 15 * day), None);
        // A marker ahead of the clock is a move just now.
        assert_eq!(moved_within(&cfg, at - day), Some(at));
        let _ = std::fs::remove_dir_all(&root);
    }

    /// Where Nöbetçi's relay was, so hooks written before 3.0 keep a relay that
    /// reaches Nobi (`hooks::ensure_hook_exe`).
    #[test]
    fn the_old_relay_is_where_nobetci_kept_it() {
        let home = crate::hooks::TempHome::new("legacy-relay-path");
        let path = legacy_relay_path().unwrap();
        #[cfg(target_os = "linux")]
        assert_eq!(path, home.dir.join(".local/share/nobetci/bin/nobetci-hook"));
        #[cfg(target_os = "macos")]
        assert_eq!(path, home.dir.join("Library/Application Support/Nobetci/bin/nobetci-hook"));
        #[cfg(windows)]
        assert_eq!(path, home.dir.join("Nobetci").join("bin").join("nobetci-hook.exe"));
        // Beside Nobi's own relay, under the old folder's name.
        assert_eq!(path.parent(), legacy_of(&settings::local_dir()).map(|d| d.join("bin")).as_deref());
        drop(home);
    }

    #[test]
    fn new_settings_written_first_win() {
        let root = temp("new-first");
        let (old, cfg) = (root.join(LEGACY_DIR), root.join("Nobi"));
        std::fs::create_dir_all(&old).unwrap();
        std::fs::create_dir_all(&cfg).unwrap();
        std::fs::write(old.join("settings.json"), "old").unwrap();
        std::fs::write(cfg.join("settings.json"), "new").unwrap();
        assert_eq!(migrate_dirs(&cfg, &cfg).copied, 0);
        assert_eq!(std::fs::read_to_string(cfg.join("settings.json")).unwrap(), "new");
        // Nothing moved, so the old folder is left exactly as it was.
        assert!(!old.join(LEGACY_MARKER).exists());
        let _ = std::fs::remove_dir_all(&root);
    }
}
