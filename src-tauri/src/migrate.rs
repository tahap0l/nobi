//! Before 3.0 the app had another name. On the first start after the rename the
//! old install's settings, rules, history and agenda are copied over, the old
//! OpenAI key moves to the new credential-store entry, and the old login entry
//! is taken out (the new one is made when the copied settings ask for it).
//!
//! Nothing here touches `~/.claude/settings.json` or Codex's and Cursor's
//! hooks.json: hooks that still run the old relay show as out of date in
//! Settings and are replaced through the reviewed diff like any other update.
//! Until then they keep working: at every start the old relay, where it is
//! still in place, gets the current relay's bytes (`hooks::ensure_hook_exe`).
//! The old relay itself talks only to the old app's socket, and up to 2.4.1 it
//! denies every Cursor command it cannot ask about. On Windows the installer
//! runs the old uninstaller as an update, which leaves the hooks alone, and
//! puts the relay back where an uninstaller up to 2.4.1 deleted it
//! (src-tauri/nsis/hooks.nsh). 3.0.0's installer ran it as a full uninstall,
//! which took every agent's entries out: for two weeks after such a move
//! (`recent_move`) Settings points at the Codex and Cursor connections it took
//! (`agent_hooks::lost_in_move`), to be connected again the reviewed way.
//!
//! The copy happens once. A marker in the new config folder says so, and one
//! in the old folders too, so data deleted from Nobi's own folders later (by
//! the uninstaller's "Delete the application data", or by hand) is never
//! brought back from the old ones. A file that could not be copied (unreadable, a
//! full disk) is named in a list beside the marker and tried again at the next
//! starts, never over a file Nobi has made since. A file the old install kept as
//! a symlink (a dotfiles setup) stays a link to the same file. The old folders
//! are otherwise left as they are: a user may go back to the old version, and
//! its hooks may still run its relay.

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
/// Beside `MARKER` while files the move could not copy are still to be tried,
/// one name per line. Gone once each has come over or can't any more.
const PENDING: &str = ".migrate-pending";
/// How long after the move Settings keeps pointing at agent connections the
/// move took out (`agent_hooks::lost_in_move`).
const RECENT: Duration = Duration::from_secs(14 * 24 * 60 * 60);

/// The old install's folder beside a new one.
fn legacy_of(new: &Path) -> Option<PathBuf> {
    new.parent().map(|p| p.join(LEGACY_DIR))
}

/// Where the old install kept its relay, beside Nobi's: the program that hook
/// entries written before 3.0 still run.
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
        || lower == LEGACY_MARKER
        || lower == PENDING)
}

/// How a file is copied: `fs::copy`, which keeps the permission bits (0600
/// history stays 0600). A stand-in in the tests.
type Copier = dyn Fn(&Path, &Path) -> std::io::Result<()>;

fn fs_copy(src: &Path, dest: &Path) -> std::io::Result<()> {
    std::fs::copy(src, dest).map(|_| ())
}

/// What a migration did. `copied` > 0 means the old install's data came over;
/// `failed` files are tried again at the next start; `notes` are for the log.
#[derive(Default)]
pub struct Outcome {
    pub copied: usize,
    pub failed: Vec<String>,
    pub notes: Vec<String>,
}

impl Outcome {
    fn add(&mut self, other: Outcome) {
        self.copied += other.copied;
        self.failed.extend(other.failed);
        self.notes.extend(other.notes);
    }
}

/// Copies the top-level files of `old` that `keep` allows (only those named in
/// `only`, when given) into `new`, never over anything already there, a link
/// to nothing included. A symlink (a dotfiles setup) comes over as a link to
/// the same file where the system makes links, else as a copy of that file; a
/// link to nothing or to a folder is left behind. Each copy is made under a
/// temporary name and then renamed, so a failure leaves no partial file that
/// would keep the next try from copying.
fn copy_files(old: &Path, new: &Path, only: Option<&[String]>, copy: &Copier) -> Outcome {
    let mut done = Outcome::default();
    let Ok(entries) = std::fs::read_dir(old) else { return done };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(text) = name.to_str() else { continue };
        if !keep(text) || only.is_some_and(|names| !names.iter().any(|n| n == text)) {
            continue;
        }
        let src = entry.path();
        let Ok(meta) = std::fs::symlink_metadata(&src) else { continue };
        // A link is resolved here, once, never through the old folder later.
        let linked = if meta.file_type().is_symlink() {
            match std::fs::canonicalize(&src) {
                Ok(target) if std::fs::metadata(&target).is_ok_and(|m| m.is_file()) => Some(target),
                _ => {
                    done.notes.push(format!("not migrating {}: it does not link to a file", src.display()));
                    continue;
                }
            }
        } else if meta.is_file() {
            None
        } else {
            continue;
        };
        let dest = new.join(&name);
        if std::fs::symlink_metadata(&dest).is_ok() {
            continue;
        }
        let result = std::fs::create_dir_all(new).and_then(|()| match &linked {
            Some(target) => link_or_copy(target, &dest, copy),
            None => copy_into_place(&src, &dest, copy),
        });
        match result {
            Ok(()) => done.copied += 1,
            Err(err) => {
                done.notes.push(format!("could not migrate {}: {err}", src.display()));
                done.failed.push(text.to_owned());
            }
        }
    }
    done
}

/// Copies `src` to a temporary name beside `dest` and renames it into place.
/// On failure the temporary file goes, and `dest` is still not there.
fn copy_into_place(src: &Path, dest: &Path, copy: &Copier) -> std::io::Result<()> {
    let temp = settings::temp_beside(dest, "migrating");
    let result = copy(src, &temp).and_then(|()| std::fs::rename(&temp, dest));
    if result.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    result
}

/// A file the old install kept as a link stays a link to the same file where
/// links can be made: Nobi writes through it, as the old version did.
fn link_or_copy(target: &Path, dest: &Path, copy: &Copier) -> std::io::Result<()> {
    #[cfg(unix)]
    if std::os::unix::fs::symlink(target, dest).is_ok() {
        return Ok(());
    }
    copy_into_place(target, dest, copy)
}

/// Runs before the settings are first read. Pairs of (old, new) folders are
/// copied only while the new install has no settings of its own.
pub fn run() -> Outcome {
    let config = settings::config_dir();
    let local = settings::local_dir();
    let outcome = migrate_dirs(&config, &local, &fs_copy);
    for note in &outcome.notes {
        crate::log::line(note);
    }
    if outcome.copied > 0 || !outcome.failed.is_empty() {
        let mut summary = format!("migrated {} file(s) from the install before 3.0", outcome.copied);
        if !outcome.failed.is_empty() {
            summary.push_str(&format!(
                ", {} could not be copied and are tried again at the next start",
                outcome.failed.len()
            ));
        }
        crate::log::line(summary);
    }
    outcome
}

fn migrate_dirs(config: &Path, local: &Path, copy: &Copier) -> Outcome {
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
        // new folder): only what it could not copy is tried again.
        let outcome = retry_pending(config, &pairs, copy);
        mark_legacy(&olds);
        return outcome;
    }
    if config.join("settings.json").exists() || olds.iter().any(|old| old.join(LEGACY_MARKER).exists()) {
        return Outcome::default();
    }
    let mut outcome = Outcome::default();
    for (old, new) in &pairs {
        outcome.add(copy_files(old, new, None, copy));
    }
    if !olds.is_empty() {
        if std::fs::create_dir_all(config).is_ok() {
            let _ = std::fs::write(&marker, b"");
            note_pending(config, &outcome.failed, &mut outcome.notes);
        }
        mark_legacy(&olds);
    }
    outcome
}

/// Tries again the files an earlier start could not copy, never over one Nobi
/// has made since. One that is now there, or no longer in the old folder, is
/// settled: only what failed again stays on the list.
fn retry_pending(config: &Path, pairs: &[(PathBuf, &Path)], copy: &Copier) -> Outcome {
    let Ok(text) = std::fs::read_to_string(config.join(PENDING)) else { return Outcome::default() };
    let names: Vec<String> = text.lines().map(str::trim).filter(|l| !l.is_empty()).map(str::to_owned).collect();
    let mut outcome = Outcome::default();
    for (old, new) in pairs {
        outcome.add(copy_files(old, new, Some(&names), copy));
    }
    note_pending(config, &outcome.failed, &mut outcome.notes);
    outcome
}

/// Writes the list of files still to be tried, or removes it when there are none.
fn note_pending(config: &Path, failed: &[String], notes: &mut Vec<String>) {
    let path = config.join(PENDING);
    let written = if failed.is_empty() {
        match std::fs::remove_file(&path) {
            Err(err) if err.kind() != std::io::ErrorKind::NotFound => Err(err),
            _ => Ok(()),
        }
    } else {
        std::fs::write(&path, failed.join("\n") + "\n")
    };
    if let Err(err) = written {
        notes.push(format!("could not note the files still to migrate in {}: {err}", path.display()));
    }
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

/// When this install's data came over from an old one (the marker's time), if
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
                crate::log::line("removed the login entry from before 3.0");
                true
            }
            Err(err) => {
                crate::log::line(format!("could not remove the login entry from before 3.0: {err}"));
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

        assert_eq!(migrate_dirs(&cfg, &local, &fs_copy).copied, 3);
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
        assert_eq!(migrate_dirs(&cfg, &local, &fs_copy).copied, 0);
        assert!(!cfg.join("agenda.json").exists());

        // Nor once Nobi's folders are gone altogether ("Delete the application
        // data", or by hand): the history is not brought back.
        std::fs::remove_dir_all(&cfg).unwrap();
        std::fs::remove_dir_all(&local).unwrap();
        assert_eq!(migrate_dirs(&cfg, &local, &fs_copy).copied, 0);
        assert!(!local.join("audit.jsonl").exists() && !cfg.exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    /// A file that can't be copied leaves nothing half-written, is named for
    /// the next start, and comes over then, never over one made since.
    #[test]
    fn a_file_that_could_not_be_copied_is_tried_again() {
        let root = temp("retry");
        let (old, cfg) = (root.join(LEGACY_DIR), root.join("Nobi"));
        std::fs::create_dir_all(&old).unwrap();
        for name in ["settings.json", "agenda.json", "rules.json"] {
            std::fs::write(old.join(name), name).unwrap();
        }
        // A disk that fills up halfway through two of the files.
        let failing = |src: &Path, dest: &Path| -> std::io::Result<()> {
            if src.ends_with("settings.json") || src.ends_with("rules.json") {
                std::fs::write(dest, b"half")?;
                return Err(std::io::Error::other("disk full"));
            }
            fs_copy(src, dest)
        };
        let first = migrate_dirs(&cfg, &cfg, &failing);
        assert_eq!(first.copied, 1);
        let mut failed = first.failed.clone();
        failed.sort();
        assert_eq!(failed, ["rules.json", "settings.json"]);
        assert!(first.notes.iter().filter(|n| n.contains("disk full")).count() == 2, "{:?}", first.notes);
        // Nothing half-written, no temporary file left behind.
        let mut left: Vec<String> =
            std::fs::read_dir(&cfg).unwrap().flatten().map(|e| e.file_name().into_string().unwrap()).collect();
        left.sort();
        let mut want = vec![MARKER, PENDING, "agenda.json"];
        want.sort();
        assert_eq!(left, want);
        assert!(old.join(LEGACY_MARKER).exists());

        // Nobi has made a rules.json of its own since: that one stays.
        std::fs::write(cfg.join("rules.json"), "mine").unwrap();
        let second = migrate_dirs(&cfg, &cfg, &fs_copy);
        assert_eq!((second.copied, second.failed.len()), (1, 0));
        assert_eq!(std::fs::read_to_string(cfg.join("settings.json")).unwrap(), "settings.json");
        assert_eq!(std::fs::read_to_string(cfg.join("rules.json")).unwrap(), "mine");
        assert!(!cfg.join(PENDING).exists());
        // Then nothing more comes over, not even a file deleted since.
        std::fs::remove_file(cfg.join("agenda.json")).unwrap();
        assert_eq!(migrate_dirs(&cfg, &cfg, &fs_copy).copied, 0);
        assert!(!cfg.join("agenda.json").exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    /// Settings kept in a dotfiles repository stay there: a link comes over as
    /// a link to the same file, which outlives the old folder.
    #[cfg(unix)]
    #[test]
    fn a_linked_settings_file_stays_a_link() {
        use std::os::unix::fs::symlink;
        let root = temp("links");
        let (old, cfg) = (root.join("cfg").join(LEGACY_DIR), root.join("cfg").join("Nobi"));
        let dotfiles = root.join("dotfiles");
        std::fs::create_dir_all(&old).unwrap();
        std::fs::create_dir_all(&dotfiles).unwrap();
        std::fs::write(dotfiles.join("nobi.json"), "linked settings").unwrap();
        std::fs::write(dotfiles.join("agenda.json"), "linked agenda").unwrap();
        // A relative link, an absolute one, one to nothing and one to a folder.
        symlink("../../dotfiles/nobi.json", old.join("settings.json")).unwrap();
        symlink(dotfiles.join("agenda.json"), old.join("agenda.json")).unwrap();
        symlink(root.join("gone.json"), old.join("rules.json")).unwrap();
        symlink(&dotfiles, old.join("folder")).unwrap();

        let outcome = migrate_dirs(&cfg, &cfg, &fs_copy);
        assert_eq!((outcome.copied, outcome.failed.len()), (2, 0));
        assert_eq!(outcome.notes.len(), 2, "{:?}", outcome.notes);
        let real = std::fs::canonicalize(&dotfiles).unwrap();
        for (name, target) in [("settings.json", "nobi.json"), ("agenda.json", "agenda.json")] {
            let dest = cfg.join(name);
            assert!(std::fs::symlink_metadata(&dest).unwrap().file_type().is_symlink(), "{name}");
            assert_eq!(std::fs::read_link(&dest).unwrap(), real.join(target));
        }
        assert!(std::fs::symlink_metadata(cfg.join("rules.json")).is_err());
        assert!(std::fs::symlink_metadata(cfg.join("folder")).is_err());
        // The old folder can go: the links never pass through it.
        std::fs::remove_dir_all(&old).unwrap();
        assert_eq!(std::fs::read_to_string(cfg.join("settings.json")).unwrap(), "linked settings");
        assert_eq!(std::fs::read_to_string(cfg.join("agenda.json")).unwrap(), "linked agenda");
        assert_eq!(migrate_dirs(&cfg, &cfg, &fs_copy).copied, 0);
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
        assert_eq!(migrate_dirs(&cfg, &cfg, &fs_copy).copied, 0);
        assert!(old.join(LEGACY_MARKER).exists());
        std::fs::remove_dir_all(&cfg).unwrap();
        assert_eq!(migrate_dirs(&cfg, &cfg, &fs_copy).copied, 0);
        assert!(!cfg.exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_fresh_install_without_an_old_one_writes_nothing() {
        let root = temp("fresh");
        let cfg = root.join("Nobi");
        assert_eq!(migrate_dirs(&cfg, &cfg, &fs_copy).copied, 0);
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
        migrate_dirs(&cfg, &cfg, &fs_copy);
        let at = moved_within(&cfg, now).expect("the marker says when");
        assert_eq!(Some(at), std::fs::metadata(cfg.join(MARKER)).unwrap().modified().ok());
        let day = Duration::from_secs(24 * 60 * 60);
        assert_eq!(moved_within(&cfg, at + 13 * day), Some(at));
        assert_eq!(moved_within(&cfg, at + 15 * day), None);
        // A marker ahead of the clock is a move just now.
        assert_eq!(moved_within(&cfg, at - day), Some(at));
        let _ = std::fs::remove_dir_all(&root);
    }

    /// Where the old relay was, so hooks written before 3.0 keep a relay that
    /// reaches Nobi (`hooks::ensure_hook_exe`).
    #[test]
    fn the_old_relay_is_where_the_old_install_kept_it() {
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
        assert_eq!(migrate_dirs(&cfg, &cfg, &fs_copy).copied, 0);
        assert_eq!(std::fs::read_to_string(cfg.join("settings.json")).unwrap(), "new");
        // Nothing moved, so the old folder is left exactly as it was.
        assert!(!old.join(LEGACY_MARKER).exists());
        let _ = std::fs::remove_dir_all(&root);
    }
}
