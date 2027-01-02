//! "Where did we solve that?": the sessions the user has had with their agents, looked through for a few words.
//!
//! Every agent keeps what was said and done in files of its own, on this computer and for its own use. This reads them,
//! and only when the user asks: nothing is copied, kept or sent, no agent is asked, and until it is switched on
//! (`past_sessions`) no such file is opened. Who looks is the user, in the mascot's bubble or in Settings, and who
//! answers them out loud or from elsewhere hears nothing of it (`src/core/past.ts`).
//!
//! What stands in such a file is somebody else's text. The page gets it cleaned, masked and as plain pieces (`place.rs`),
//! with a number for the session and never its path. What opens one again goes the launcher's way (`launch.rs`).
//!
//! Another agent is another small reader beside the four there are, if its sessions are files of lines.

mod claude;
mod codex;
mod files;
mod gemini;
mod line;
mod place;
mod qwen;
mod search;
mod words;

pub use place::{clean, safe};

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use regex::bytes::Regex;
use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Emitter, WebviewWindow};
use tokio::sync::oneshot;

use crate::i18n::pick;
use line::Line;
use place::Piece;
use search::{Hit, Job};
use words::{Query, Word};

/// What a window hears while it waits: the best there is so far.
const FOUND: &str = "past-found";
/// So long the question which agents have sessions here may take.
const LOOK: Duration = Duration::from_secs(3);
/// So many sessions are remembered for a window: several questions stand in one talk.
const MOST_KEPT: usize = 50;

/// How the sessions of one agent are found and read. What a line is, is told by what stands in it as it is written,
/// before it is read.
pub struct Reader {
    /// As in Settings and for the launcher.
    agent: &'static str,
    /// What takes one up again in a terminal, with its number behind it.
    resumes: &'static str,
    /// The folder they lie in.
    root: fn() -> PathBuf,
    /// The folders from there to a session; "*" is one of any name.
    folders: &'static [&'static str],
    /// The number of the session whose file is called that; "": its lines say it. None: it is none.
    named: fn(&str) -> Option<&str>,
    /// Its first line says whose it is, and where.
    begins: bool,
    /// Such a line says again all that was before it.
    again: Option<&'static str>,
    /// Where it was at work, if its lines don't say so.
    folder: fn(&Path) -> Option<String>,
    read: for<'a> fn(&'a Value) -> Line<'a>,
    /// A line nobody has said.
    noise: Option<&'static str>,
    /// One with what a tool has printed, and nothing else.
    printed: Option<&'static str>,
    /// One with the user's words in it, or with a file that was changed.
    tells: &'static str,
    /// Printed, but by a change that came to nothing.
    failed: Option<&'static str>,
}

static READERS: [&Reader; 4] = [&claude::READER, &codex::READER, &gemini::READER, &qwen::READER];

/// The same, ready for use.
pub struct Patterns {
    again: Option<Regex>,
    noise: Option<Regex>,
    printed: Option<Regex>,
    tells: Regex,
    failed: Option<Regex>,
}

static PATTERNS: LazyLock<Vec<Patterns>> =
    LazyLock::new(|| READERS.iter().map(|reader| Patterns::of(reader)).collect());

impl Patterns {
    fn of(reader: &Reader) -> Self {
        let made = |pattern: &str| Regex::new(pattern).expect("a pattern of our own");
        Self {
            again: reader.again.map(made),
            noise: reader.noise.map(made),
            printed: reader.printed.map(made),
            tells: made(reader.tells),
            failed: reader.failed.map(made),
        }
    }

    fn is_again(&self, line: &[u8]) -> bool {
        self.again.as_ref().is_some_and(|is| is.is_match(line))
    }

    fn is_noise(&self, line: &[u8]) -> bool {
        self.noise.as_ref().is_some_and(|is| is.is_match(line))
    }

    fn is_printed(&self, line: &[u8]) -> bool {
        self.printed.as_ref().is_some_and(|is| is.is_match(line))
    }

    /// Whether a second look reads this line: it has the user's words, a file that was changed or was not after all, or,
    /// in the turn that is looked at, what the agent has said.
    fn tells_more(&self, line: &[u8], its_turn: bool) -> bool {
        (self.tells.is_match(line) || its_turn && !self.is_noise(line))
            && !self.is_again(line)
            && (!self.is_printed(line) || self.failed.as_ref().is_some_and(|is| is.is_match(line)))
    }
}

/// Whether this may be the number of a session: it goes into a command line.
pub fn is_a_number(id: &str) -> bool {
    let plain = |b: u8| b.is_ascii_alphanumeric() || b == b'-';
    (8..=64).contains(&id.len()) && !id.starts_with('-') && id.bytes().all(plain)
}

// ── What the windows are shown ───────────────────────────────────────────────

/// What was found for a window. It is there as long as the window shows it, in memory alone.
#[derive(Default)]
struct Shown {
    /// The last search.
    job: Option<Arc<Job>>,
    /// The sessions it has been shown, each with the search that found it.
    hits: Vec<(Arc<Job>, Hit)>,
}

static WINDOWS: Mutex<BTreeMap<String, Shown>> = Mutex::new(BTreeMap::new());

fn windows() -> MutexGuard<'static, BTreeMap<String, Shown>> {
    WINDOWS.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Another search for this window begins, or none: the one before it is over.
fn begin(window: &str, job: Option<Arc<Job>>) {
    let mut all = windows();
    let shown = all.entry(window.into()).or_default();
    if let Some(old) = std::mem::replace(&mut shown.job, job) {
        old.stop();
    }
}

/// Keeps what was found as long as the window still waits for that. False: it doesn't any more.
fn keep(window: &str, job: &Arc<Job>, hits: &[Hit]) -> bool {
    let mut all = windows();
    let Some(shown) = all.get_mut(window) else { return false };
    let is_it = shown.job.as_ref().is_some_and(|its| Arc::ptr_eq(its, job));
    if is_it {
        // One that a better one has pushed out may still stand there.
        shown.hits.retain(|(_, old)| hits.iter().all(|hit| hit.id != old.id));
        shown.hits.extend(hits.iter().map(|hit| (job.clone(), hit.clone())));
        let old = shown.hits.len().saturating_sub(MOST_KEPT);
        shown.hits.drain(..old);
    }
    is_it
}

/// The session the page means, and the search that found it.
fn of(window: &str, id: u64) -> Option<(Arc<Job>, Hit)> {
    windows().get(window)?.hits.iter().find(|(_, hit)| hit.id == id).cloned()
}

#[derive(Clone, Serialize)]
struct Found<'a> {
    /// Which search of the page's it belongs to.
    run: u32,
    found: &'a [Hit],
}

/// Looks for `words`. The page hears of what there is so far (`FOUND`) until this comes back with the best.
#[tauri::command]
pub async fn past_search(
    app: AppHandle,
    window: WebviewWindow,
    words: Vec<Word>,
    run: u32,
) -> Result<Vec<Hit>, String> {
    if !crate::current(&app).past_sessions {
        return Err(pick("Searching past sessions is off.", "Geçmiş oturumlarda arama kapalı.").into());
    }
    let label = window.label().to_string();
    let Some(query) = Query::new(&words) else {
        begin(&label, None);
        return Ok(Vec::new());
    };
    let job = Job::new(query, crate::audit::now_ms());
    begin(&label, Some(job.clone()));
    let (done, waits) = oneshot::channel();
    let looks = move || {
        let found = search::run(&job, |found| {
            if keep(&label, &job, found) {
                let _ = app.emit_to(&label, FOUND, Found { run, found });
            }
        });
        if let Ok(found) = &found {
            keep(&label, &job, found);
        }
        let _ = done.send(found);
    };
    let unread = || pick("The sessions can't be read.", "Oturumlar okunamıyor.").to_string();
    std::thread::Builder::new().name("past-search".into()).spawn(looks).map_err(|_| unread())?;
    waits.await.ok().and_then(Result::ok).ok_or_else(unread)
}

/// More of the place in one of them.
#[tauri::command(async)]
pub fn past_more(window: WebviewWindow, id: u64) -> Vec<Piece> {
    of(window.label(), id).map_or_else(Vec::new, |(job, hit)| hit.more(job.query()))
}

/// Takes one of them up again in the user's terminal, on their press. Where it still runs its window comes forward: two
/// agents at one session would write into the same file.
#[tauri::command(async)]
pub fn past_open(window: WebviewWindow, id: u64) -> Result<(), String> {
    let gone = || pick("That session isn't there any more.", "O oturum artık yerinde değil.").to_string();
    let (_, hit) = of(window.label(), id).ok_or_else(gone)?;
    if comes_forward(&hit.number) {
        return Ok(());
    }
    crate::launch::take_up(hit.agent, &hit.folder, &hit.number)
}

/// Whether the session still runs in a window that could be shown.
fn comes_forward(number: &str) -> bool {
    let Some(agent) = crate::programs::agent_of(number).filter(|pid| crate::pulse::alive(*pid)) else { return false };
    let told = crate::its_window::chain_of(number);
    // One that was there before Nobi has told nothing of itself yet.
    let chain = if told.is_empty() { crate::jump::parents(agent) } else { told };
    crate::jump::go(number, &chain)
}

/// The window shows none of it any more.
#[tauri::command(async)]
pub fn past_stop(window: WebviewWindow) {
    forget(window.label());
}

fn forget(window: &str) {
    if let Some(job) = windows().remove(window).and_then(|old| old.job) {
        job.stop();
    }
}

/// The agents that have sessions here, for the page that shows whose are looked through.
#[tauri::command]
pub async fn past_agents() -> Vec<&'static str> {
    let (tell, told) = oneshot::channel();
    let looks = move || {
        let any = READERS.iter().filter(|reader| files::has_any(reader)).map(|reader| reader.agent).collect();
        let _ = tell.send(any);
    };
    if std::thread::Builder::new().name("past-agents".into()).spawn(looks).is_err() {
        return Vec::new();
    }
    // A home that doesn't answer has none to show.
    tokio::time::timeout(LOOK, told).await.ok().and_then(Result::ok).unwrap_or_default()
}

#[cfg(test)]
mod tests;
