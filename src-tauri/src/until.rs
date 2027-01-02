//! "Tell me when port 3000 opens", "şarj dolunca haber ver": something that is waited for, until it is so. It is said
//! once, by the mascot and in a notification, and then it is over; what hasn't come about within a day is forgotten.
//!
//! Each is looked at as seldom as will do, and only while there is one: a port every two seconds, a program and a
//! download every five, the battery once a minute. An agent isn't looked at at all: the island has its sessions before
//! it and says when one is done (`src/island/untils.ts`). With nothing to wait for the thread sleeps for good.
//!
//! Nothing but this computer is asked. A port that is to open is called, which whoever stands there hears once; one that is
//! to be free is looked up in the system's own list, as a server that is called every two seconds may take that ill.
//! Downloads are told by the names in the Downloads folder alone; not on macOS, which would ask the user for that folder.

use std::collections::{HashMap, HashSet};
use std::net::{Ipv4Addr, Ipv6Addr, SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant, SystemTime};

use serde::{Deserialize, Serialize};
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::audit::now_ms;
use crate::{hands, i18n, log, machine, programs, quiet, settings, talk};

/// What is waited for (`What` in src/core/until.ts).
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(tag = "of", rename_all = "camelCase")]
pub enum What {
    /// Somebody answers at this port of the computer's, or nobody does any more.
    Port { port: u16, opens: bool },
    /// The battery gets to so many percent.
    Battery { level: u8 },
    /// What is being downloaded is there.
    Download,
    /// An agent's turn is over, or it asks something; "" is whichever is the first.
    Agent { name: String },
    /// A program has ended.
    Program { name: String },
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Until {
    pub id: u32,
    pub what: What,
    /// When it is given up, in milliseconds since 1970, and when it was set.
    until: u64,
    since: u64,
    /// The battery was lower than that when it was set: it has to rise.
    #[serde(default)]
    rises: bool,
    /// What there was of it: the processes with the time they began at, or the files that weren't whole yet.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    its: Vec<String>,
}

/// What came of it, as the bubble says it: "" as it was waited for; of an agent "asks" or "failed", of a download "stopped".
#[derive(Serialize, Clone, Debug, PartialEq)]
struct Came {
    what: What,
    how: String,
    /// Which agent it was, where anybody would do, or which file.
    name: String,
}

const MOST: usize = 10;
const A_DAY: u64 = 24 * 3_600_000;
const LONGEST: usize = 60;
/// So long nobody must have typed when it is said.
const PAUSE: Duration = Duration::from_secs(2);
/// And so often it is asked whether it is still to be quiet: that may last for hours.
const QUIET: Duration = Duration::from_secs(20);
/// A battery is as good as full there: some never say 100.
const FULL: u8 = 99;
/// And low from here on down.
const LOW: u8 = 20;

static ALL: Mutex<Option<Vec<Until>>> = Mutex::new(None);
static CHANGED: Condvar = Condvar::new();
/// What has come and waits for a moment to be said.
static CAME: Mutex<Vec<Came>> = Mutex::new(Vec::new());

fn path() -> PathBuf {
    settings::local_dir().join("untils.json")
}

fn load(path: &Path, now: u64) -> Vec<Until> {
    let Some(bytes) = crate::sys::read_at_most(path, 64 * 1024) else { return Vec::new() };
    let mut all: Vec<Until> = serde_json::from_slice(&bytes).unwrap_or_default();
    all.retain(|one| (now..=now + A_DAY).contains(&one.until));
    all.truncate(MOST);
    all
}

fn save(all: &[Until]) {
    if let Err(err) = settings::replace_private(&path(), &serde_json::to_vec(all).unwrap_or_default()) {
        log::line(format!("until: untils.json could not be written: {err}"));
    }
}

fn all() -> MutexGuard<'static, Option<Vec<Until>>> {
    let mut all = ALL.lock().unwrap_or_else(PoisonError::into_inner);
    all.get_or_insert_with(|| {
        let those = load(&path(), now_ms());
        // What has run out while Nobi was closed is not kept in the file either.
        if path().exists() {
            save(&those);
        }
        those
    });
    all
}

fn told(app: &AppHandle, all: &[Until]) -> Vec<Until> {
    save(all);
    let _ = app.emit("untils-changed", all);
    all.to_vec()
}

// ── How things stand ─────────────────────────────────────────────────────────

/// Whoever is asked how things stand; a test answers for itself.
trait World {
    fn answers(&self, port: u16) -> bool;
    fn is_taken(&self, port: u16) -> bool;
    fn battery(&self) -> Option<u8>;
    /// Those of these processes ("pid:began") that still run.
    fn run(&self, its: &[String]) -> bool;
    /// The files in the Downloads folder: their names, and whether they were written within the last minute.
    /// None: nobody lets Nobi look in there.
    fn downloads(&self) -> Option<Vec<(String, bool)>>;
}

struct Here {
    downloads: Option<PathBuf>,
}

/// The files of a folder and which of them are new. On macOS the system asks the user at the first look whether Nobi may
/// see into Downloads, and the answer is waited for here.
fn seen_in(folder: &Path) -> Option<Vec<(String, bool)>> {
    let now = SystemTime::now();
    let fresh = |path: &Path| {
        // By its path: what a folder on Windows knows of a file that is still being written is older.
        let written = std::fs::metadata(path).ok()?.modified().ok()?;
        Some(now.duration_since(written).unwrap_or_default() < Duration::from_secs(60))
    };
    // What Safari has so far is a folder, and only what lies in that is written to.
    let is_new = |path: &Path| {
        let inside = || std::fs::read_dir(path).ok()?.flatten().take(8).find(|file| fresh(&file.path()) == Some(true));
        fresh(path) == Some(true) || (path.extension().is_some_and(|end| end == "download") && inside().is_some())
    };
    let files = std::fs::read_dir(folder).ok()?.flatten();
    Some(files.map(|file| (file.file_name().to_string_lossy().into_owned(), is_new(&file.path()))).collect())
}

impl World for Here {
    fn answers(&self, port: u16) -> bool {
        let at: [SocketAddr; 2] = [(Ipv4Addr::LOCALHOST, port).into(), (Ipv6Addr::LOCALHOST, port).into()];
        at.iter().any(|at| TcpStream::connect_timeout(at, Duration::from_millis(400)).is_ok())
    }

    fn is_taken(&self, port: u16) -> bool {
        programs::listens(port)
    }

    fn battery(&self) -> Option<u8> {
        machine::level()
    }

    fn run(&self, its: &[String]) -> bool {
        let pids: Vec<Pid> =
            its.iter().filter_map(|one| one.split_once(':')?.0.parse().ok()).map(Pid::from_u32).collect();
        // Where nobody can look, nothing is said to have ended.
        let Ok(mut system) = System::new() else { return true };
        system.refresh_processes_specifics(ProcessesToUpdate::Some(&pids), true, ProcessRefreshKind::nothing());
        // The number of one that has ended may be somebody else's by now.
        system.processes().values().any(|p| its.contains(&format!("{}:{}", p.pid(), p.start_time())))
    }

    fn downloads(&self) -> Option<Vec<(String, bool)>> {
        seen_in(self.downloads.as_deref()?)
    }
}

/// The name a file will have once it is whole; None for one that is.
fn whole(name: &str) -> Option<&str> {
    ["crdownload", "part", "partial", "opdownload", "download", "wkdownload"]
        .iter()
        .find_map(|end| name.strip_suffix(end)?.strip_suffix('.'))
}

/// Whether it is so by now, and how: `Came::how` and `name`. None: not yet.
fn came(one: &Until, world: &impl World) -> Option<(&'static str, String)> {
    let yes = |is: bool| is.then(|| ("", String::new()));
    match &one.what {
        What::Port { port, opens: true } => yes(world.answers(*port)),
        What::Port { port, opens: false } => yes(!world.is_taken(*port)),
        What::Battery { level } => {
            yes(world.battery().is_some_and(|now| if one.rises { now >= *level } else { now <= *level }))
        }
        What::Program { .. } => yes(!world.run(&one.its)),
        What::Download => {
            let files = world.downloads()?;
            if one.its.iter().any(|its| files.iter().any(|(name, _)| name == its)) {
                return None;
            }
            // Named as it was to be, or another way, but written just now: it is there. Else somebody has stopped it.
            let there =
                one.its.iter().filter_map(|its| whole(its)).find(|its| files.iter().any(|(name, _)| name == its));
            let new = || files.iter().find(|(name, is_new)| *is_new && whole(name).is_none());
            match there.map(str::to_string).or_else(|| new().map(|(name, _)| name.clone())) {
                Some(name) => Some(("", name)),
                None => Some(("stopped", String::new())),
            }
        }
        // The island says so.
        What::Agent { .. } => None,
    }
}

/// How often it is worth a look; None: somebody will say so.
fn pace(what: &What) -> Option<Duration> {
    match what {
        // macOS has no such list: every process is asked for what it has open.
        What::Port { opens: false, .. } if cfg!(target_os = "macos") => Some(Duration::from_secs(10)),
        What::Port { .. } => Some(Duration::from_secs(2)),
        What::Program { .. } | What::Download => Some(Duration::from_secs(5)),
        What::Battery { .. } => Some(Duration::from_secs(60)),
        What::Agent { .. } => None,
    }
}

/// What is asked, as it is waited for; or why not: "until_already", it is so, "until_none", there is no such thing, and "until_denied", Nobi may not look.
fn begin(
    what: What,
    now: u64,
    world: &impl World,
    running: impl Fn(&str) -> Vec<String>,
) -> Result<Until, &'static str> {
    let mut one = Until { id: 0, what, until: now + A_DAY, since: now, rises: false, its: Vec::new() };
    match &mut one.what {
        What::Port { port: 0, .. } => return Err("until_none"),
        What::Port { port, opens: false } if !world.is_taken(*port) => {
            // It answers, and isn't in the list: then nobody here could say when it is free.
            return Err(if world.answers(*port) { "until_none" } else { "until_already" });
        }
        What::Port { .. } => {}
        What::Battery { level } => {
            let stands = world.battery().ok_or("until_none")?;
            *level = (*level).clamp(1, FULL);
            // "When it is full" is so at 100, too, and "when it is low" at less than that: neither waits for a turn.
            one.rises = *level > LOW && (stands < *level || *level >= FULL);
        }
        What::Download => {
            let parts: Vec<_> = world
                .downloads()
                .ok_or("until_denied")?
                .into_iter()
                .filter(|(name, _)| whole(name).is_some())
                .collect();
            // One that was given up long ago lies there for good. Only where none is being written just now it may be
            // one of those after all: some stand still for a while.
            let lives = parts.iter().any(|(_, is_new)| *is_new);
            one.its = parts.into_iter().filter(|(_, is_new)| *is_new || !lives).map(|(name, _)| name).collect();
            one.its.truncate(MOST);
            if one.its.is_empty() {
                return Err("until_none");
            }
        }
        What::Agent { name } => *name = clean(name),
        What::Program { name } => {
            *name = clean(name);
            one.its = running(name);
            if one.its.is_empty() {
                return Err("until_none");
            }
        }
    }
    if came(&one, world).is_some() {
        return Err("until_already");
    }
    Ok(one)
}

/// One line without control characters.
fn clean(name: &str) -> String {
    let line = name.split_whitespace().collect::<Vec<_>>().join(" ");
    line.chars().filter(|c| !c.is_control()).take(LONGEST).collect()
}

/// Whether a process called `process` is the program that somebody calls `name`: "ffmpeg", "photoshop" for "Adobe Photoshop 2026".
fn is_called(process: &str, name: &str) -> bool {
    let process = process.to_lowercase();
    let process = process.strip_suffix(".exe").unwrap_or(&process);
    let name = name.to_lowercase();
    let words = |text: &str| text.split(|c: char| !c.is_alphanumeric()).map(str::to_string).collect::<HashSet<_>>();
    name.chars().count() > 1
        && (process == name || (name.chars().count() > 3 && words(&name).is_subset(&words(process))))
}

/// The processes of that program: "pid:began".
fn running(name: &str) -> Vec<String> {
    let Ok(mut system) = System::new() else { return Vec::new() };
    system.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());
    let me = std::process::id();
    let its = system.processes().values().filter(|p| {
        p.thread_kind().is_none() && p.pid().as_u32() != me && is_called(&p.name().to_string_lossy(), name)
    });
    its.take(40).map(|p| format!("{}:{}", p.pid(), p.start_time())).collect()
}

fn here(app: &AppHandle) -> Here {
    Here { downloads: app.path().download_dir().ok() }
}

// ── Commands ─────────────────────────────────────────────────────────────────

/// Waits for that from now on. Answers with all there are, or with one of `until_already`, `until_none`, `until_denied`, `until_full`.
#[tauri::command(async)]
pub async fn until_set(app: AppHandle, what: What) -> Result<Vec<Until>, String> {
    // Not where the windows are drawn: macOS may ask something first, and the user takes their time.
    let world = here(&app);
    let one = tauri::async_runtime::spawn_blocking(move || begin(what, now_ms(), &world, running));
    let one = one.await.map_err(|_| "until_none")??;
    let mut guard = all();
    let all = guard.get_or_insert_default();
    all.retain(|other| other.what != one.what);
    if all.len() >= MOST {
        return Err("until_full".into());
    }
    let id = all.iter().map(|other| other.id).max().unwrap_or_default() + 1;
    all.push(Until { id, ..one });
    let now = told(&app, all);
    CHANGED.notify_all();
    Ok(now)
}

/// All that is waited for.
#[tauri::command(async)]
pub fn untils() -> Vec<Until> {
    all().get_or_insert_default().clone()
}

/// Nobody waits for that one any more.
#[tauri::command(async)]
pub fn until_stop(app: AppHandle, id: u32) -> Vec<Until> {
    let mut guard = all();
    let all = guard.get_or_insert_default();
    all.retain(|one| one.id != id);
    told(&app, all)
}

/// Whether a program of that name runs: only then it can be waited for.
#[tauri::command(async)]
pub fn until_runs(name: String) -> bool {
    !running(&clean(&name)).is_empty()
}

/// The island has seen what an agent did that somebody waits for. `how`: "", "asks" or "failed".
#[tauri::command(async)]
pub fn until_over(app: AppHandle, id: u32, how: String, name: String) {
    let mut guard = all();
    let all = guard.get_or_insert_default();
    let Some(at) = all.iter().position(|one| one.id == id && matches!(one.what, What::Agent { .. })) else { return };
    let one = all.remove(at);
    told(&app, all);
    let how = if ["asks", "failed"].contains(&how.as_str()) { how } else { String::new() };
    // While the list is held, as the thread looks at both with it in its hand before it sleeps.
    CAME.lock().unwrap_or_else(PoisonError::into_inner).push(Came { what: one.what, how, name: clean(&name) });
    CHANGED.notify_all();
}

// ── Waiting ──────────────────────────────────────────────────────────────────

/// When each was looked at last: a battery isn't asked every two seconds because a port is.
#[derive(Default)]
struct Looked(HashMap<u32, Instant>);

impl Looked {
    /// So long until it is worth a look; None: somebody will say so.
    fn left(&self, one: &Until, now: Instant) -> Option<Duration> {
        let pace = pace(&one.what)?;
        Some(self.0.get(&one.id).map_or(Duration::ZERO, |at| pace.saturating_sub(now.duration_since(*at))))
    }

    /// Those that are to be looked at now.
    fn due(&mut self, all: &[Until], now: Instant) -> Vec<u32> {
        self.0.retain(|id, _| all.iter().any(|one| one.id == *id));
        let due: Vec<u32> =
            all.iter().filter(|one| self.left(one, now) == Some(Duration::ZERO)).map(|one| one.id).collect();
        self.0.extend(due.iter().map(|id| (*id, now)));
        due
    }

    /// When the next one is.
    fn next<'a>(&self, all: impl Iterator<Item = &'a Until>, now: Instant) -> Option<Duration> {
        all.filter_map(|one| self.left(one, now)).min()
    }
}

/// Waits for as long as Nobi runs.
pub fn spawn(app: AppHandle) {
    let mut looked = Looked::default();
    let _ = std::thread::Builder::new().name("untils".into()).spawn(move || loop {
        let ones = untils();
        let world = here(&app);
        let due = looked.due(&ones, Instant::now());
        let over: Vec<(u32, Came)> = ones
            .iter()
            .filter(|one| due.contains(&one.id))
            .filter_map(|one| {
                came(one, &world).map(|(how, name)| (one.id, Came { what: one.what.clone(), how: how.into(), name }))
            })
            .collect();
        let now = now_ms();
        if !over.is_empty() || ones.iter().any(|one| one.until < now) {
            let mut guard = all();
            let all = guard.get_or_insert_default();
            // One that was taken back meanwhile is nobody's any more.
            let mut still = Vec::new();
            for (id, came) in over {
                let before = all.len();
                all.retain(|one| one.id != id);
                still.extend((all.len() < before).then_some(came));
            }
            all.retain(|one| one.until >= now);
            told(&app, all);
            drop(guard);
            CAME.lock().unwrap_or_else(PoisonError::into_inner).extend(still);
        }
        let in_quiet = !say(&app);
        let guard = all();
        let waits = !CAME.lock().unwrap_or_else(PoisonError::into_inner).is_empty();
        let next = looked.next(guard.iter().flatten(), Instant::now());
        // What only the island can say still has its end.
        let end = guard.iter().flatten().map(|one| Duration::from_millis(one.until.saturating_sub(now) + 1_000)).min();
        let pause = waits.then_some(if in_quiet { QUIET } else { PAUSE });
        let next = [next, end, pause].into_iter().flatten().min();
        match next {
            Some(next) => drop(CHANGED.wait_timeout(guard, next).unwrap_or_else(PoisonError::into_inner)),
            None => drop(CHANGED.wait(guard).unwrap_or_else(PoisonError::into_inner)),
        }
    });
}

/// Says what has come, once nobody types and nothing asks for quiet. False: something does ask for it.
fn say(app: &AppHandle) -> bool {
    let mut came = CAME.lock().unwrap_or_else(PoisonError::into_inner);
    if came.is_empty() || hands::idle().is_some_and(|idle| idle < PAUSE) {
        return true;
    }
    let s = crate::current(app);
    if quiet::reason(&s).is_some() {
        return false;
    }
    let all = std::mem::take(&mut *came);
    drop(came);
    log::line(format!("waited for and come: {}", all.len()));
    // All of them at once: a bubble that is on its way has room for one wish.
    talk::say(app, "until", &serde_json::to_string(&all).unwrap_or_default());
    for one in all {
        if s.toast_enabled {
            let body = crate::redact::redact(&words(&one, i18n::pick));
            #[cfg(target_os = "linux")]
            let body = if crate::sys::notifications_read_markup() { crate::sys::escape_markup(&body) } else { body };
            let _ = app.notification().builder().title("Nobi").body(body).show();
        }
    }
    true
}

/// The notification's line.
fn words(one: &Came, pick: impl Fn(&'static str, &'static str) -> &'static str) -> String {
    let named = |line: &str, name: &str| line.replace("{name}", name);
    match (&one.what, one.how.as_str()) {
        (What::Port { port, opens: true }, _) => {
            pick("Port {name} is open.", "{name} portu açıldı.").replace("{name}", &port.to_string())
        }
        (What::Port { port, .. }, _) => {
            pick("Port {name} is free.", "{name} portu boş.").replace("{name}", &port.to_string())
        }
        (What::Battery { level }, _) if *level >= FULL => pick("The battery is full.", "Pil doldu.").into(),
        (What::Battery { level }, _) => {
            pick("The battery is at {name}%.", "Pil %{name}.").replace("{name}", &level.to_string())
        }
        (What::Download, "stopped") => pick("The download has stopped.", "İndirme durdu.").into(),
        (What::Download, _) => named(pick("{name} is downloaded.", "{name} indi."), &one.name),
        (What::Agent { .. }, "asks") => named(pick("{name} asks something.", "{name} bir şey soruyor."), &one.name),
        (What::Agent { .. }, "failed") => named(pick("{name} has failed.", "{name} hata verdi."), &one.name),
        (What::Agent { .. }, _) => named(pick("{name} is done.", "{name} bitti."), &one.name),
        (What::Program { name }, _) => named(pick("{name} has ended.", "{name} kapandı."), name),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Default)]
    struct Pretend {
        answers: bool,
        taken: bool,
        battery: Option<u8>,
        runs: bool,
        files: Vec<(&'static str, bool)>,
        /// Nobody lets it look into Downloads.
        shut: bool,
    }
    impl World for Pretend {
        fn answers(&self, _: u16) -> bool {
            self.answers
        }
        fn is_taken(&self, _: u16) -> bool {
            self.taken
        }
        fn battery(&self) -> Option<u8> {
            self.battery
        }
        fn run(&self, _: &[String]) -> bool {
            self.runs
        }
        fn downloads(&self) -> Option<Vec<(String, bool)>> {
            (!self.shut).then(|| self.files.iter().map(|(name, new)| (name.to_string(), *new)).collect())
        }
    }
    fn set(what: What, world: &Pretend) -> Result<Until, &'static str> {
        begin(what, 1_000, world, |_| if world.runs { vec!["7:1".into()] } else { Vec::new() })
    }
    const OPENS: What = What::Port { port: 3000, opens: true };
    const FREE: What = What::Port { port: 3000, opens: false };

    #[test]
    fn a_port_opens_and_closes() {
        let closed = Pretend::default();
        let open = Pretend { answers: true, taken: true, ..Pretend::default() };
        let one = set(OPENS, &closed).unwrap();
        assert_eq!((came(&one, &closed), came(&one, &open)), (None, Some(("", String::new()))));
        assert_eq!(set(OPENS, &open), Err("until_already"));
        let one = set(FREE, &open).unwrap();
        assert_eq!((came(&one, &open), came(&one, &closed)), (None, Some(("", String::new()))));
        assert_eq!(set(FREE, &closed), Err("until_already"));
        // Somebody else's server, which the system doesn't tell of: nobody could say when it goes.
        assert_eq!(set(FREE, &Pretend { answers: true, ..Pretend::default() }), Err("until_none"));
        assert_eq!(set(What::Port { port: 0, opens: true }, &closed), Err("until_none"));
    }

    #[test]
    fn a_battery_gets_there_from_either_side() {
        let at = |level| Pretend { battery: Some(level), ..Pretend::default() };
        let full = set(What::Battery { level: 100 }, &at(60)).unwrap();
        assert_eq!((came(&full, &at(98)), came(&full, &at(99)).is_some()), (None, true), "some never say 100");
        let low = set(What::Battery { level: 20 }, &at(60)).unwrap();
        assert_eq!((came(&low, &at(21)), came(&low, &at(20)).is_some()), (None, true));
        assert_eq!(set(What::Battery { level: 100 }, &at(100)), Err("until_already"));
        assert_eq!(set(What::Battery { level: 20 }, &at(15)), Err("until_already"));
        let eighty = set(What::Battery { level: 80 }, &at(60)).unwrap();
        assert_eq!((came(&eighty, &at(79)), came(&eighty, &at(80)).is_some()), (None, true));
        assert_eq!(set(What::Battery { level: 100 }, &Pretend::default()), Err("until_none"));
    }

    #[test]
    fn a_download_is_there_or_has_stopped() {
        let files = |files: &[(&'static str, bool)]| Pretend { files: files.to_vec(), ..Pretend::default() };
        let loads = files(&[("old.zip", false), ("film.mkv.crdownload", true)]);
        let one = set(What::Download, &loads).unwrap();
        assert_eq!(came(&one, &loads), None);
        assert_eq!(came(&one, &files(&[("film.mkv", true)])), Some(("", "film.mkv".into())));
        assert_eq!(
            came(&one, &files(&[("old.zip", false)])),
            Some(("stopped", String::new())),
            "somebody has cancelled it"
        );
        // Chrome gives some of them their name at the end only.
        let one = set(What::Download, &files(&[("Unconfirmed 12.crdownload", true)])).unwrap();
        assert_eq!(came(&one, &files(&[("old.zip", false), ("tea.pdf", true)])), Some(("", "tea.pdf".into())));
        assert_eq!(set(What::Download, &files(&[("old.zip", true)])), Err("until_none"));
        // What somebody gave up last year is not waited for, unless it is all there is.
        let both = files(&[("given-up.iso.part", false), ("film.mkv.part", true)]);
        let one = set(What::Download, &both).unwrap();
        assert_eq!(one.its, ["film.mkv.part"]);
        let there = files(&[("given-up.iso.part", false), ("film.mkv", true)]);
        assert_eq!(came(&one, &there), Some(("", "film.mkv".into())));
        assert_eq!(set(What::Download, &files(&[("slow.iso.part", false)])).unwrap().its, ["slow.iso.part"]);
        // macOS asks the user first, and they may say no: that is no folder without a download, and nothing that has stopped.
        let shut = Pretend { shut: true, ..files(&[("film.mkv.part", true)]) };
        assert_eq!(set(What::Download, &shut), Err("until_denied"));
        assert_eq!(came(&one, &shut), None);
    }

    /// What Safari has of a download is a folder by the name it will have, and only the file in it is written to.
    #[cfg(unix)]
    #[test]
    fn a_download_of_safari_s_is_seen_to_live() {
        let folder = std::env::temp_dir().join(format!("nobi-until-{}", std::process::id()));
        let old = SystemTime::now() - Duration::from_secs(600);
        let inside = folder.join("film.mkv.download");
        std::fs::create_dir_all(&inside).unwrap();
        std::fs::write(inside.join("film.mkv"), "half of it").unwrap();
        std::fs::File::open(&inside).unwrap().set_modified(old).unwrap();
        let seen = seen_in(&folder);
        std::fs::File::options().append(true).open(inside.join("film.mkv")).unwrap().set_modified(old).unwrap();
        let later = seen_in(&folder);
        std::fs::remove_dir_all(&folder).unwrap();
        assert_eq!(seen, Some(vec![("film.mkv.download".into(), true)]));
        assert_eq!(later, Some(vec![("film.mkv.download".into(), false)]));
        assert_eq!(seen_in(&folder), None, "and a folder that can't be read is no empty one");
        assert_eq!(whole("film.mkv.download"), Some("film.mkv"));
    }

    #[test]
    fn each_is_looked_at_at_its_own_pace() {
        let port = Until { id: 1, ..set(OPENS, &Pretend::default()).unwrap() };
        let at_60 = Pretend { battery: Some(60), ..Pretend::default() };
        let battery = Until { id: 2, ..set(What::Battery { level: 100 }, &at_60).unwrap() };
        let agent = Until { id: 3, ..set(What::Agent { name: String::new() }, &at_60).unwrap() };
        let all = [port, battery, agent];
        let (mut looked, began) = (Looked::default(), Instant::now());
        let at = |seconds| began + Duration::from_secs(seconds);
        assert_eq!(looked.due(&all, at(0)), [1, 2]);
        assert_eq!(looked.next(all.iter(), at(0)), Some(Duration::from_secs(2)));
        assert!(looked.due(&all, at(1)).is_empty());
        assert_eq!(looked.due(&all, at(2)), [1]);
        assert_eq!(looked.due(&all, at(60)), [1, 2]);
        assert_eq!(looked.next(all[1..].iter(), at(70)), Some(Duration::from_secs(50)));
        assert_eq!(looked.next(all[2..].iter(), at(70)), None, "the island says so");
    }

    #[test]
    fn a_program_is_known_by_its_name_and_ends() {
        for (process, name, is) in [
            ("ffmpeg", "ffmpeg", true),
            ("Photoshop.exe", "photoshop", true),
            ("Adobe Photoshop 2026", "Photoshop", true),
            ("code", "node", false),
            ("gs", "gs", true),
            ("gst-plugin-scan", "gst", false),
            ("a", "a", false),
        ] {
            assert_eq!(is_called(process, name), is, "{process} {name}");
        }
        let runs = Pretend { runs: true, ..Pretend::default() };
        let one = set(What::Program { name: " ffmpeg\n".into() }, &runs).unwrap();
        assert_eq!((&one.what, came(&one, &runs)), (&What::Program { name: "ffmpeg".into() }, None));
        assert!(came(&one, &Pretend::default()).is_some());
        assert_eq!(set(What::Program { name: "ffmpeg".into() }, &Pretend::default()), Err("until_none"));
    }

    #[test]
    fn a_real_program_is_seen_to_end() {
        #[cfg(unix)]
        {
            let mut child = std::process::Command::new("sleep").arg("600").spawn().unwrap();
            let its =
                vec![running("sleep").into_iter().find(|one| one.starts_with(&format!("{}:", child.id()))).unwrap()];
            let world = Here { downloads: None };
            assert!(world.run(&its));
            child.kill().unwrap();
            child.wait().unwrap();
            assert!(!world.run(&its));
        }
    }

    #[test]
    fn a_real_port_is_seen_to_open_and_close() {
        let world = Here { downloads: None };
        let server = std::net::TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let port = server.local_addr().unwrap().port();
        assert!(world.answers(port) && world.is_taken(port));
        drop(server);
        // A program that another test starts in this very moment may hold it a little longer.
        let until = std::time::Instant::now() + Duration::from_secs(10);
        while world.answers(port) || world.is_taken(port) {
            assert!(std::time::Instant::now() < until, "nobody holds it any more");
            std::thread::sleep(Duration::from_millis(100));
        }
    }

    #[test]
    fn nothing_is_looked_at_for_an_agent_and_every_one_has_an_end() {
        let one = set(What::Agent { name: "shop-web".into() }, &Pretend::default()).unwrap();
        assert_eq!((pace(&one.what), one.until), (None, 1_000 + A_DAY));
        let dir = std::env::temp_dir().join(format!("nobi-untils-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("untils.json");
        std::fs::write(&file, serde_json::to_vec(std::slice::from_ref(&one)).unwrap()).unwrap();
        assert_eq!(load(&file, 2_000), [one]);
        assert!(load(&file, 2_000 + A_DAY).is_empty(), "nobody waits for that any more");
        std::fs::write(&file, "[{\"what\":{\"of\":\"weather\"}}]").unwrap();
        assert!(load(&file, 2_000).is_empty());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn the_notification_says_what_has_come() {
        let say =
            |what: What, how: &str, name: &str| words(&Came { what, how: how.into(), name: name.into() }, |en, _| en);
        assert_eq!(say(OPENS, "", ""), "Port 3000 is open.");
        assert_eq!(say(FREE, "", ""), "Port 3000 is free.");
        assert_eq!(say(What::Battery { level: 99 }, "", ""), "The battery is full.");
        assert_eq!(say(What::Battery { level: 20 }, "", ""), "The battery is at 20%.");
        assert_eq!(say(What::Download, "", "film.mkv"), "film.mkv is downloaded.");
        assert_eq!(say(What::Agent { name: String::new() }, "asks", "shop-web"), "shop-web asks something.");
        assert_eq!(say(What::Program { name: "ffmpeg".into() }, "", ""), "ffmpeg has ended.");
    }
}
