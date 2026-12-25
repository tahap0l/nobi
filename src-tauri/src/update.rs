//! Newer versions of Nobi: is there one, and installing it with one click.
//!
//! Looking asks GitHub's releases API for this repository's latest release,
//! when the user clicks the button in Settings → About, or once a day after
//! switching that on (`update_notify`, off until then). The request carries
//! nothing about this computer or this install, not even the running version:
//! the comparison happens here.
//!
//! Installing happens only on a click. This system's file and its signature
//! come from that release; what is not signed with the key built into this
//! program (`update.pub`), or was signed for another version, is thrown away.
//! A request waiting on the island is answered first: an update never takes
//! one with it.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Error as UpdaterError, UpdaterExt};

use crate::{log, pipe, settings};

const LATEST: &str = "https://api.github.com/repos/tahap0l/nobi/releases/latest";
/// The page the user is sent to. Fixed: never an address from the answer.
const RELEASES: &str = "https://github.com/tahap0l/nobi/releases/latest";
/// Where a release keeps its files, before `v<version>/<file>`.
#[cfg(not(feature = "update-test"))]
const FILES: &str = "https://github.com/tahap0l/nobi/releases/download/";
/// The update test (`.github/workflows/update-test.yml`) serves a release of its
/// own, signed with a key it throws away. No build people get has this.
#[cfg(feature = "update-test")]
const FILES: &str = env!("NOBI_TEST_UPDATE_FILES");

const DAY: u64 = 24 * 60 * 60;
/// How soon a daily look that got no answer is tried again.
const AGAIN: u64 = 2 * 60 * 60;

/// The key updates are signed with, as `tauri signer generate` prints its
/// public half. None: this build cannot tell a real update from another file.
fn key() -> Option<&'static str> {
    #[cfg(not(feature = "update-test"))]
    const FILE: &str = include_str!("../update.pub");
    #[cfg(feature = "update-test")]
    const FILE: &str = env!("NOBI_TEST_UPDATE_KEY");
    FILE.lines().map(str::trim).find(|line| !line.is_empty() && !line.starts_with('#'))
}

/// The updater plugin, which downloads, checks and installs. Its own commands
/// are granted to no window (capabilities/).
pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry, tauri_plugin_updater::Config> {
    tauri_plugin_updater::Builder::new().pubkey(key().unwrap_or_default()).build()
}

// ── Versions ──────────────────────────────────────────────────────────────────

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheck {
    /// "newer", "current" or "unreachable".
    status: &'static str,
    /// The latest release's version (`4.1.0`), when GitHub answered with one.
    latest: Option<String>,
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
}

/// `4.1.0` or `v4.1.0` as numbers. Anything else (a pre-release suffix, a
/// fourth part, text) is not a version this compares.
fn version(text: &str) -> Option<(u64, u64, u64)> {
    let mut parts = text.strip_prefix('v').unwrap_or(text).split('.');
    let mut next = || {
        let part = parts.next()?;
        (!part.is_empty() && part.len() <= 6 && part.bytes().all(|b| b.is_ascii_digit())).then(|| part.parse().ok())?
    };
    let v = (next()?, next()?, next()?);
    parts.next().is_none().then_some(v)
}

/// What to say about the release tagged `tag` to an install running `current`.
fn compare(current: &str, tag: &str) -> UpdateCheck {
    match (version(current), version(tag)) {
        (Some(mine), Some(theirs)) => UpdateCheck {
            status: if theirs > mine { "newer" } else { "current" },
            latest: Some(format!("{}.{}.{}", theirs.0, theirs.1, theirs.2)),
        },
        _ => UpdateCheck { status: "unreachable", latest: None },
    }
}

/// Whether `text` is a version above the running one.
fn is_newer(text: &str) -> bool {
    matches!((version(text), version(env!("CARGO_PKG_VERSION"))), (Some(theirs), Some(mine)) if theirs > mine)
}

// ── Where the update stands ───────────────────────────────────────────────────

/// What an install is doing.
#[derive(Serialize, Clone, Copy, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Step {
    #[default]
    Idle,
    Download,
    /// It is here and checked; a request on the island is waiting for its answer.
    Waiting,
    Install,
}

/// Why an install ended without one.
#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Fault {
    Unreachable,
    /// The release has no file (or no signature) for this system.
    Missing,
    /// The file is not what Nobi's key signed, or was signed for another version.
    Signature,
    Install,
}

/// Where the update stands, as every window shows it (`update-state`).
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Standing {
    /// A version above the running one, once GitHub named it.
    newer: Option<String>,
    /// Whether one click installs it over this copy. Otherwise the releases page does.
    here: bool,
    step: Step,
    /// How much of it is here, once its size is known.
    percent: Option<u8>,
    failed: Option<Fault>,
    /// The user put the island's note about this version away.
    put_away: bool,
    /// The version that was just installed: this is its first start.
    updated: Option<String>,
}

static STANDING: Mutex<Option<Standing>> = Mutex::new(None);

fn standing() -> Standing {
    STANDING.lock().unwrap_or_else(PoisonError::into_inner).clone().unwrap_or_default()
}

/// Changes where the update stands, and tells the windows when that shows.
fn stands(app: &AppHandle, change: impl FnOnce(&mut Standing)) {
    let now = {
        let mut held = STANDING.lock().unwrap_or_else(PoisonError::into_inner);
        let before = held.clone().unwrap_or_default();
        let mut now = before.clone();
        change(&mut now);
        if now == before {
            return;
        }
        *held = Some(now.clone());
        now
    };
    let _ = app.emit("update-state", &now);
}

// ── What is remembered between starts ─────────────────────────────────────────

/// `update.json`, beside the log.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
struct Note {
    /// When the daily look last asked, in seconds since 1970.
    asked: u64,
    /// The newest version it was told.
    latest: Option<String>,
    /// The version whose note the user put away on the island.
    put_away: Option<String>,
    /// The version an install was started for: the next start says how it went.
    installing: Option<String>,
}

fn note_path() -> PathBuf {
    settings::local_dir().join("update.json")
}

fn read_note(path: &Path) -> Note {
    std::fs::read(path).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default()
}

fn keep_note(change: impl FnOnce(&mut Note)) {
    static ONE: Mutex<()> = Mutex::new(());
    let _one = ONE.lock().unwrap_or_else(PoisonError::into_inner);
    let path = note_path();
    let mut note = read_note(&path);
    change(&mut note);
    let json = serde_json::to_vec(&note).map_err(std::io::Error::from);
    if let Err(err) = json.and_then(|json| settings::replace_private(&path, &json)) {
        log::line(format!("update: could not keep {}: {err}", path.display()));
    }
}

/// How the last start's note reads at this one: what the windows are told, and
/// what is kept of it.
fn at_start(note: &Note, current: &str) -> (Standing, Note) {
    let newer = |v: &String| matches!((version(v), version(current)), (Some(v), Some(mine)) if v > mine);
    let latest = note.latest.clone().filter(newer);
    let begun = note.installing.as_deref();
    let standing = Standing {
        put_away: latest.is_some() && note.put_away == latest,
        failed: begun.filter(|v| newer(&v.to_string())).map(|_| Fault::Install),
        updated: begun.filter(|v| version(v) == version(current)).map(String::from),
        newer: latest.clone(),
        ..Standing::default()
    };
    (standing, Note { latest, installing: None, ..note.clone() })
}

/// Reads what the last start left, and starts the daily look.
pub fn start(app: &AppHandle) {
    let note = read_note(&note_path());
    let (mut standing, kept) = at_start(&note, env!("CARGO_PKG_VERSION"));
    standing.here = can_install();
    if let Some(version) = &standing.updated {
        log::line(format!("update: {version} is installed"));
    } else if standing.failed.is_some() {
        log::line(format!("update: {} was not installed", note.installing.as_deref().unwrap_or_default()));
    }
    // The offer itself is the daily look's: with it off, nothing is said at start.
    if !crate::current(app).update_notify {
        standing.newer = None;
    }
    *STANDING.lock().unwrap_or_else(PoisonError::into_inner) = Some(standing);
    if kept != note {
        keep_note(|n| *n = kept);
    }

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        // The first minutes of a login have enough going on.
        #[cfg(not(feature = "update-test"))]
        tokio::time::sleep(Duration::from_secs(90)).await;
        #[cfg(feature = "update-test")]
        test_run(&app).await;
        loop {
            if crate::current(&app).update_notify && is_due(read_note(&note_path()).asked, now()) {
                daily(&app).await;
            }
            tokio::time::sleep(Duration::from_secs(20 * 60)).await;
        }
    });
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

/// A day has passed since the last look, or the clock was set back behind it.
fn is_due(asked: u64, now: u64) -> bool {
    now < asked || now - asked >= DAY
}

async fn daily(app: &AppHandle) {
    let found = look(app).await;
    let newer = found.latest.clone().filter(|v| is_newer(v));
    let mut told = None;
    keep_note(|n| {
        n.asked = if found.latest.is_some() { now() } else { now().saturating_sub(DAY - AGAIN) };
        if found.latest.is_some() {
            told = std::mem::replace(&mut n.latest, newer.clone());
        }
    });
    // Said in passing once for each version; the chip on the island stays.
    if let Some(version) = newer.filter(|v| told.as_ref() != Some(v)) {
        let _ = app.emit_to(crate::island::WINDOW_LABEL, "update-found", version);
    }
}

// ── Looking ───────────────────────────────────────────────────────────────────

async fn latest_tag() -> Option<String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("Nobi")
        .build()
        .ok()?;
    let response = client.get(LATEST).header("Accept", "application/vnd.github+json").send().await.ok()?;
    if response.status().is_success() {
        return Some(response.json::<Release>().await.ok()?.tag_name);
    }
    // The API answers one address sixty times an hour, and a whole office may share one. The
    // page of the last release says it as well: by where it sends a browser.
    let page = client.head(RELEASES).send().await.ok()?;
    tag_in(page.headers().get(reqwest::header::LOCATION)?.to_str().ok()?)
}

/// The version in the address a release's page has. Only the word is taken from it, and
/// read like one from the API (`version`).
fn tag_in(address: &str) -> Option<String> {
    let tag = address.strip_prefix("https://github.com/tahap0l/nobi/releases/tag/")?;
    (!tag.contains(['/', '?', '#', '%'])).then(|| tag.to_string())
}

async fn look(app: &AppHandle) -> UpdateCheck {
    let found = match latest_tag().await {
        Some(tag) => compare(env!("CARGO_PKG_VERSION"), &tag),
        None => UpdateCheck { status: "unreachable", latest: None },
    };
    if let Some(latest) = &found.latest {
        let newer = (found.status == "newer").then(|| latest.clone());
        let put_away = read_note(&note_path()).put_away;
        stands(app, |s| {
            // An install under way keeps the version it is installing.
            if s.step == Step::Idle {
                s.put_away = newer.is_some() && put_away == newer;
                s.here = can_install();
                s.newer = newer;
            }
        });
    }
    found
}

#[tauri::command]
pub async fn update_check(app: AppHandle) -> UpdateCheck {
    look(&app).await
}

/// Where the update stands, for a window that has just opened.
#[tauri::command]
pub fn update_state() -> Standing {
    standing()
}

/// The user put the island's note about this version away. The next version
/// gets a note of its own.
#[tauri::command(async)]
pub fn update_put_away(app: AppHandle) {
    let newer = standing().newer;
    keep_note(|n| n.put_away = newer.clone());
    stands(&app, |s| s.put_away = s.newer.is_some());
}

/// Opens the releases page in the browser.
#[tauri::command(async)]
pub fn update_open() -> bool {
    crate::sys::open_url(RELEASES)
}

// ── Installing ────────────────────────────────────────────────────────────────

/// How this copy of Nobi was installed, which says what replaces it.
#[derive(Clone, Copy, Debug, PartialEq)]
#[allow(dead_code)]
enum Copy {
    /// The Windows installer.
    Setup,
    /// `Nobi.app`.
    App,
    AppImage,
    Deb,
}

impl Copy {
    /// Its entry in the release's `latest.json`.
    fn target(self) -> &'static str {
        match self {
            Copy::Setup => "windows-x86_64",
            Copy::App if cfg!(target_arch = "aarch64") => "darwin-aarch64",
            Copy::App => "darwin-x86_64",
            Copy::AppImage => "linux-x86_64-appimage",
            Copy::Deb => "linux-x86_64-deb",
        }
    }
}

/// How the program at `exe` was installed; None for one Nobi's releases did not
/// put there (a build from source, a distribution's own package) or cannot
/// replace (opened from the disk image, or moved aside by macOS).
#[cfg(windows)]
fn installed(exe: &Path) -> Option<Copy> {
    exe.parent()?.join("uninstall.exe").is_file().then_some(Copy::Setup)
}

#[cfg(target_os = "macos")]
fn installed(exe: &Path) -> Option<Copy> {
    let inside = exe.parent()?.ends_with("Contents/MacOS");
    let path = exe.to_string_lossy();
    (inside && !path.starts_with("/Volumes/") && !path.contains("/AppTranslocation/")).then_some(Copy::App)
}

#[cfg(target_os = "linux")]
fn installed(exe: &Path) -> Option<Copy> {
    if cfg!(not(target_arch = "x86_64")) {
        return None;
    }
    if std::env::var_os("APPIMAGE").is_some_and(|image| Path::new(&image).is_file()) {
        return Some(Copy::AppImage);
    }
    let package = Path::new("/var/lib/dpkg/info/nobi.list").is_file();
    (exe == Path::new("/usr/bin/nobi") && package && on_path("pkexec")).then_some(Copy::Deb)
}

#[cfg(target_os = "linux")]
fn on_path(program: &str) -> bool {
    std::env::var_os("PATH").is_some_and(|path| std::env::split_paths(&path).any(|dir| dir.join(program).is_file()))
}

fn this_copy() -> Option<Copy> {
    installed(&std::env::current_exe().ok()?)
}

/// Whether one click can install an update here.
fn can_install() -> bool {
    key().is_some() && this_copy().is_some()
}

/// The release's list of files and signatures.
fn manifest(version: &str) -> String {
    format!("{FILES}v{version}/latest.json")
}

/// Whether `url` is a file of that release. The list itself is not signed.
fn is_ours(url: &str, version: &str) -> bool {
    url.strip_prefix(FILES)
        .and_then(|rest| rest.strip_prefix(&format!("v{version}/")))
        .is_some_and(|file| !file.is_empty() && file.bytes().all(|b| b.is_ascii_alphanumeric() || b".-_".contains(&b)))
}

fn fault_of(err: &UpdaterError) -> Fault {
    match err {
        UpdaterError::ReleaseNotFound | UpdaterError::TargetNotFound(_) | UpdaterError::TargetsNotFound(_) => {
            Fault::Missing
        }
        UpdaterError::Minisign(_)
        | UpdaterError::Base64(_)
        | UpdaterError::SignatureUtf8(_)
        | UpdaterError::SignedVersionMismatch { .. }
        | UpdaterError::MissingSignedVersion => Fault::Signature,
        _ => Fault::Unreachable,
    }
}

/// Set while an install runs: a second click changes nothing.
static BUSY: AtomicBool = AtomicBool::new(false);

/// Downloads `version`, checks it, installs it over this copy and starts it.
/// Says whether that began; how it goes is told by `update-state`.
#[tauri::command(async)]
pub fn update_install(app: AppHandle, version: String) -> bool {
    // Only what the windows offer: the version GitHub named, above this one.
    if standing().newer.as_deref() != Some(version.as_str()) || !is_newer(&version) {
        return false;
    }
    let Some(copy) = this_copy().filter(|_| key().is_some()) else { return false };
    if BUSY.swap(true, Ordering::AcqRel) {
        return false;
    }
    stands(&app, |s| {
        s.step = Step::Download;
        s.percent = None;
        s.failed = None;
    });
    tauri::async_runtime::spawn(async move {
        if let Err(Unfinished { fault, why }) = install(&app, copy, &version).await {
            log::line(format!("update: {version} was not installed: {why}"));
            keep_note(|n| n.installing = None);
            stands(&app, |s| {
                s.step = Step::Idle;
                s.percent = None;
                s.failed = fault;
            });
        }
        BUSY.store(false, Ordering::Release);
    });
    true
}

/// An install that came to nothing. Without a `fault` the user thought better of it, and is told nothing of it.
#[derive(Debug, PartialEq)]
struct Unfinished {
    fault: Option<Fault>,
    why: String,
}

impl From<(Fault, String)> for Unfinished {
    fn from((fault, why): (Fault, String)) -> Self {
        Self { fault: Some(fault), why }
    }
}

async fn install(app: &AppHandle, copy: Copy, version: &str) -> Result<(), Unfinished> {
    let because = |err: UpdaterError| (fault_of(&err), err.to_string());
    let asked = version.to_string();
    let list = manifest(version).parse().map_err(|err| (Fault::Missing, format!("{err}")))?;
    let found = app
        .updater_builder()
        .target(copy.target())
        .version_comparator(move |_, release| release.version.to_string() == asked)
        .configure_client(|client| {
            client.connect_timeout(Duration::from_secs(10)).read_timeout(Duration::from_secs(30))
        })
        .endpoints(vec![list])
        .and_then(|builder| builder.build())
        .map_err(because)?
        .check()
        .await
        .map_err(because)?
        .filter(|update| is_ours(update.download_url.as_str(), version))
        .ok_or_else(|| (Fault::Missing, "the release does not list this system's file".to_string()))?;

    let mut had = 0u64;
    let bytes = found
        .download(
            |chunk, size| {
                had += chunk as u64;
                let percent = size.filter(|s| *s > 0).map(|s| (had.min(s) * 100 / s) as u8);
                stands(app, |s| s.percent = percent);
            },
            || {},
        )
        .await
        .map_err(because)?;

    while app.state::<pipe::Pending>().is_waiting() {
        stands(app, |s| s.step = Step::Waiting);
        tokio::time::sleep(Duration::from_millis(300)).await;
    }
    stands(app, |s| s.step = Step::Install);
    log::line(format!("update: {version} is here and its signature is good; installing it"));
    keep_note(|n| n.installing = Some(version.to_string()));
    let handle = app.clone();
    // On Windows this ends here: the installer closes Nobi and starts it again.
    tauri::async_runtime::spawn_blocking(move || -> Result<(), Unfinished> {
        crate::keeper::finish(&handle);
        log::finish();
        match copy {
            #[cfg(target_os = "linux")]
            Copy::Deb => install_deb("pkexec", &bytes),
            _ => found.install(&bytes).map_err(|err| (Fault::Install, err.to_string()).into()),
        }
    })
    .await
    .map_err(|err| (Fault::Install, err.to_string()))??;
    app.restart()
}

/// Installs the package as root, asked for by the system's own password window.
/// Root reads it from this process, where it was checked, and keeps it in a
/// folder of its own: no file another program could swap lies in between.
#[cfg(target_os = "linux")]
fn install_deb(as_root: &str, bytes: &[u8]) -> Result<(), Unfinished> {
    use std::io::Write;
    use std::process::Stdio;

    /// pkexec(1): the user closed the password window.
    const CLOSED: i32 = 126;

    const SCRIPT: &str = r#"set -e
dir=$(mktemp -d)
trap 'rm -r "$dir"' EXIT
cat > "$dir/nobi.deb"
chmod -R a+rX "$dir"
export DEBIAN_FRONTEND=noninteractive
if command -v apt-get > /dev/null; then apt-get install -y "$dir/nobi.deb"; else dpkg -i "$dir/nobi.deb"; fi"#;

    let mut child = crate::sys::command(as_root)
        .args(["/bin/sh", "-c", SCRIPT])
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|err| (Fault::Install, format!("{as_root}: {err}")))?;
    // Refused or closed, the window leaves nobody to read: the exit code says so.
    let sent = child.stdin.take().map(|mut stdin| stdin.write_all(bytes));
    let status = child.wait().map_err(|err| (Fault::Install, err.to_string()))?;
    match sent {
        Some(Ok(())) if status.success() => Ok(()),
        _ if status.code() == Some(CLOSED) => {
            Err(Unfinished { fault: None, why: "the password window was closed".into() })
        }
        _ => Err((Fault::Install, format!("the package manager ended with {status}")).into()),
    }
}

/// The update test's own click: installs the version it names as soon as Nobi
/// is up, the way the button does.
#[cfg(feature = "update-test")]
async fn test_run(app: &AppHandle) {
    tokio::time::sleep(Duration::from_secs(5)).await;
    let Ok(version) = std::env::var("NOBI_TEST_UPDATE_TO") else { return };
    stands(app, |s| {
        s.newer = Some(version.clone());
        s.here = can_install();
    });
    let begun = update_install(app.clone(), version.clone());
    log::line(format!("update test: from {} to {version}, begun: {begun}", env!("CARGO_PKG_VERSION")));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(current: &str, tag: &str) -> (&'static str, Option<String>) {
        let c = compare(current, tag);
        (c.status, c.latest)
    }

    #[test]
    fn the_last_release_is_read_from_where_its_page_sends_a_browser() {
        assert_eq!(tag_in("https://github.com/tahap0l/nobi/releases/tag/v4.6.0").as_deref(), Some("v4.6.0"));
        for other in [
            "https://github.com/tahap0l/nobi/releases",
            "https://github.com/login?return_to=%2Ftahap0l",
            "https://github.com/tahap0l/nobi/releases/tag/v4.6.0/../../evil",
            "https://github.com/evil/nobi/releases/tag/v9.0.0",
        ] {
            assert_eq!(tag_in(other), None, "{other}");
        }
    }

    #[test]
    fn a_higher_release_is_newer_and_nothing_else_is() {
        assert_eq!(said("4.0.0", "v4.1.0"), ("newer", Some("4.1.0".into())));
        assert_eq!(said("4.9.0", "v4.10.0"), ("newer", Some("4.10.0".into())));
        assert_eq!(said("4.1.0", "v4.1.0"), ("current", Some("4.1.0".into())));
        // A build ahead of the last release is not told to go back.
        assert_eq!(said("4.2.0", "v4.1.9"), ("current", Some("4.1.9".into())));
    }

    #[test]
    fn a_tag_that_is_not_a_version_says_nothing() {
        for tag in ["", "latest", "v4.1", "v4.1.0-beta.1", "v4.1.0.1", "v4.-1.0", "v4.1.99999999999999999999"] {
            assert_eq!(said("4.0.0", tag), ("unreachable", None), "{tag}");
        }
    }

    #[test]
    fn the_running_version_is_one_this_can_compare() {
        assert!(version(env!("CARGO_PKG_VERSION")).is_some());
        assert!(!is_newer(env!("CARGO_PKG_VERSION")));
        assert!(is_newer("9999.0.0") && !is_newer("0.0.1") && !is_newer("latest"));
    }

    #[test]
    #[cfg(not(feature = "update-test"))]
    fn every_address_is_this_repository_over_https() {
        assert!(LATEST.starts_with("https://api.github.com/repos/tahap0l/nobi/"));
        assert!(RELEASES.starts_with("https://github.com/tahap0l/nobi/"));
        assert_eq!(manifest("4.3.0"), "https://github.com/tahap0l/nobi/releases/download/v4.3.0/latest.json");
    }

    /// The release's list is not signed, so it may only name the release's own files.
    #[test]
    #[cfg(not(feature = "update-test"))]
    fn only_the_same_release_s_own_files_are_downloaded() {
        let at = |rest: &str| format!("https://github.com/tahap0l/nobi/releases/download/{rest}");
        assert!(is_ours(&at("v4.3.0/Nobi-4.3.0-setup.exe"), "4.3.0"));
        assert!(is_ours(&at("v4.3.0/Nobi-4.3.0-macos-universal.app.tar.gz"), "4.3.0"));
        for bad in [
            at("v4.2.0/Nobi-4.2.0-setup.exe"),
            at("v4.3.0/"),
            at("v4.3.0/../v1.0.0/Nobi-setup.exe"),
            at("v4.3.0/Nobi-setup.exe?x=1"),
            "http://github.com/tahap0l/nobi/releases/download/v4.3.0/Nobi-setup.exe".into(),
            "https://github.com/someone/nobi/releases/download/v4.3.0/Nobi-setup.exe".into(),
            "https://github.com.example/tahap0l/nobi/releases/download/v4.3.0/Nobi-setup.exe".into(),
        ] {
            assert!(!is_ours(&bad, "4.3.0"), "{bad}");
        }
    }

    /// `update.pub` holds the key the way Tauri prints it: base64 of a minisign
    /// public key. A line that is not one would refuse every update.
    #[test]
    fn the_key_built_in_is_a_key() {
        use base64::Engine;
        let Some(key) = key() else { return };
        let text = base64::engine::general_purpose::STANDARD.decode(key).expect("base64");
        let text = String::from_utf8(text).expect("text");
        let mut lines = text.lines();
        assert!(lines.next().is_some_and(|l| l.starts_with("untrusted comment:")), "{text}");
        let raw = base64::engine::general_purpose::STANDARD.decode(lines.next().expect("the key")).expect("base64");
        assert_eq!((&raw[..2], raw.len()), (&b"Ed"[..], 42), "Ed25519: its name, its id and the key");
    }

    #[test]
    fn a_day_goes_by_between_two_looks() {
        assert!(is_due(0, 1_800_000_000), "never asked");
        assert!(!is_due(1_800_000_000, 1_800_000_000 + DAY - 1));
        assert!(is_due(1_800_000_000, 1_800_000_000 + DAY));
        // Set back, the clock would otherwise put the next look off for years.
        assert!(is_due(1_900_000_000, 1_800_000_000));
    }

    #[test]
    fn the_next_start_says_how_the_install_went() {
        let note = |latest: Option<&str>, put_away: Option<&str>, installing: Option<&str>| Note {
            asked: 7,
            latest: latest.map(Into::into),
            put_away: put_away.map(Into::into),
            installing: installing.map(Into::into),
        };
        // Installed: said once, and nothing newer is left.
        let (now, kept) = at_start(&note(Some("4.4.0"), None, Some("4.4.0")), "4.4.0");
        assert_eq!((now.updated.as_deref(), now.failed, now.newer), (Some("4.4.0"), None, None));
        assert_eq!(kept, note(None, None, None));
        // Still the old version: it did not work, and the offer stands.
        let (now, kept) = at_start(&note(Some("4.4.0"), None, Some("4.4.0")), "4.3.0");
        assert_eq!((now.updated, now.failed), (None, Some(Fault::Install)));
        assert_eq!(now.newer.as_deref(), Some("4.4.0"));
        assert_eq!(kept, note(Some("4.4.0"), None, None));
        // An ordinary start: the offer, put away or not.
        let (now, _) = at_start(&note(Some("4.4.0"), Some("4.4.0"), None), "4.3.0");
        assert!(now.put_away && now.failed.is_none() && now.updated.is_none());
        let (now, _) = at_start(&note(Some("4.5.0"), Some("4.4.0"), None), "4.3.0");
        assert!(!now.put_away, "the next version gets a note of its own");
        // Updated by hand meanwhile.
        let (now, kept) = at_start(&note(Some("4.4.0"), Some("4.4.0"), None), "4.5.0");
        assert_eq!((now, kept), (Standing::default(), note(None, Some("4.4.0"), None)));
    }

    #[test]
    fn what_is_not_nobi_s_is_called_that() {
        for err in [
            UpdaterError::MissingSignedVersion,
            UpdaterError::SignatureUtf8("x".into()),
            UpdaterError::SignedVersionMismatch { signed: "4.2.0".into(), announced: "4.3.0".into() },
        ] {
            assert_eq!(fault_of(&err), Fault::Signature, "{err}");
        }
        assert_eq!(fault_of(&UpdaterError::ReleaseNotFound), Fault::Missing);
        assert_eq!(fault_of(&UpdaterError::TargetNotFound("x".into())), Fault::Missing);
        assert_eq!(fault_of(&UpdaterError::Network("503".into())), Fault::Unreachable);
    }

    #[test]
    fn a_build_from_source_is_not_replaced() {
        let here = std::env::temp_dir().join("nobi");
        assert_eq!(installed(&here), None);
        #[cfg(target_os = "macos")]
        {
            let app = |root: &str| installed(Path::new(&format!("{root}/Nobi.app/Contents/MacOS/nobi")));
            assert_eq!(app("/Applications"), Some(Copy::App));
            assert_eq!(app("/Volumes/Nobi"), None, "opened from the disk image");
            assert_eq!(app("/private/var/folders/x/T/AppTranslocation/1234/d"), None, "moved aside by macOS");
        }
    }

    /// The package reaches the package manager whole, from a folder that is gone
    /// afterwards. `as_root` stands in for pkexec, with a package manager of the
    /// test's own first in its PATH.
    #[test]
    #[cfg(target_os = "linux")]
    fn the_package_manager_gets_the_checked_package() {
        use std::os::unix::fs::PermissionsExt;
        let dir = std::env::temp_dir().join(format!("nobi-deb-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let script = |name: &str, body: String| {
            let path = dir.join(name);
            std::fs::write(&path, format!("#!/bin/sh\n{body}\n")).unwrap();
            std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
            crate::sys::wait_until_it_can_run(&path);
            path.to_string_lossy().to_string()
        };
        let d = dir.display();
        script("apt-get", format!("cp \"$3\" '{d}/got' && echo \"$1 $2 $3\" > '{d}/asked'"));
        let as_root = script("as-root", format!("PATH='{d}':$PATH exec \"$@\""));
        let package: Vec<u8> = (0..700_000u32).map(|i| (i % 251) as u8).collect();
        install_deb(&as_root, &package).unwrap();
        assert!(std::fs::read(dir.join("got")).unwrap() == package);
        let asked = std::fs::read_to_string(dir.join("asked")).unwrap();
        let file = asked.trim().strip_prefix("install -y ").expect(&asked);
        assert!(file.ends_with("/nobi.deb") && !Path::new(file).exists(), "{file} is gone");

        let fault = |as_root: &str| install_deb(as_root, &package).unwrap_err().fault;
        assert_eq!(fault(&script("closed", "exit 126".into())), None, "the user thought better of it");
        assert_eq!(fault(&script("refused", "exit 127".into())), Some(Fault::Install));
        assert_eq!(fault("/no/such/program"), Some(Fault::Install));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
