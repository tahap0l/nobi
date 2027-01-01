//! The search: every file there is, the newest first, a few at a time, and no index. A gigabyte of sessions takes about a
//! second that way, so there is no second copy of what people told their agents.
//!
//! A line is folded to plain letters and looked through for the words as it stands; only one that may have them is read.
//! Each session counts by how many of the words it has, by whose words they are, and by how close together they stand.
//! Of the best five a second look learns what was asked for there and which files came of it.
//!
//! Whatever touches the disk does so in threads of its own. A home on a network that is gone never answers, and nothing
//! can end a thread that waits for it: the search gives up on it, and there are never more than a few of them.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, AtomicUsize, Ordering::Relaxed};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::Value;

use super::files::{roots, sessions, Lines, Session};
use super::gemini::is_a_document;
use super::line::{Said, Voice};
use super::place::{around, one_line, shown, Much, Piece};
use super::words::{fold, unfolded, Heard, Query, MOST_WORDS};
use super::{is_a_number, Reader};
use crate::pipe::folder_name;

/// So many are shown, and so many of the files that were changed in each.
pub const MOST: usize = 5;
const MOST_FILES: usize = 4;
/// What the project is called, and the agent, counts as much as this for a word (`Voice::weight` has the others).
const CALLED: f32 = 0.7;
/// A session of today is worth so much more than one that is years old: between two that are alike the newer comes first.
const NEWER: f32 = 0.08;
/// What is so much worse than the best has nothing to do with the question.
const WEAK: f32 = 0.45;
/// In one session so much of what tools have printed is read that says nothing new. It counts least, and is the most.
const IDLE: usize = 40;
/// A second look takes no longer.
const SECOND: Duration = Duration::from_millis(1_500);

/// What was found is told so often.
const EVERY: Duration = Duration::from_millis(120);
/// For so long the disk may say nothing at all.
const STILL: Duration = Duration::from_secs(6);
/// After that it is over, however much there is: what is left is the oldest.
const LONGEST: Duration = Duration::from_secs(60);
/// Threads that may be at it or hang, of all searches together.
const MOST_AT_WORK: usize = 12;

static AT_WORK: AtomicUsize = AtomicUsize::new(0);
static LAST: AtomicU64 = AtomicU64::new(1);

/// A place in a session.
#[derive(Clone, Debug)]
struct Spot {
    voice: Voice,
    /// What stands around it.
    text: String,
    /// When that was said, as it stands there.
    at: Option<String>,
    /// Which line, and which of the texts in it.
    line: (u64, usize),
    worth: f32,
}

/// A session with the words in it, as the page gets it: with a number for the file and never its path.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Hit {
    pub id: u64,
    pub agent: &'static str,
    pub project: String,
    /// When that was said, in milliseconds.
    at: u64,
    /// What was asked for there: the user's own line.
    pub asked: Vec<Piece>,
    /// Two lines of the place, or what was answered when the words stand in what was asked.
    pub place: Vec<Piece>,
    /// What was changed for it first, then the rest, and how many more there are.
    pub files: Vec<String>,
    others: usize,
    /// The line that takes it up again in a terminal; empty: there is none.
    pub line: String,
    /// Nobi can start that.
    pub opens: bool,
    #[serde(skip)]
    pub number: String,
    #[serde(skip)]
    pub folder: String,
    #[serde(skip)]
    worth: f32,
    #[serde(skip)]
    changed: u64,
    #[serde(skip)]
    spot: Option<Spot>,
    #[serde(skip)]
    answer: String,
}

impl Hit {
    /// More of the place, for whoever wants to read on.
    pub fn more(&self, query: &Query) -> Vec<Piece> {
        let Some(spot) = &self.spot else { return Vec::new() };
        let (mut pieces, _) = shown(&spot.text, query, Much::More);
        if spot.voice == Voice::User && !self.answer.is_empty() {
            pieces.push(Piece { text: "\n\n".into(), hit: false });
            pieces.extend(shown(&self.answer, query, Much::More).0);
        }
        pieces
    }
}

/// One search.
pub struct Job {
    query: Query,
    now: u64,
    /// Where the sessions lie.
    roots: Vec<PathBuf>,
    stopped: AtomicBool,
    /// Grows while the disk answers.
    pulse: AtomicU64,
    files: OnceLock<Vec<Session>>,
    next: AtomicUsize,
    /// What a session has to be worth by now, as the bits of an f32.
    bar: AtomicU32,
}

impl Job {
    pub fn new(query: Query, now: u64) -> Arc<Self> {
        Arc::new(Self {
            query,
            now,
            roots: roots(),
            stopped: AtomicBool::new(false),
            pulse: AtomicU64::new(0),
            files: OnceLock::new(),
            next: AtomicUsize::new(0),
            bar: AtomicU32::new(0),
        })
    }

    pub fn query(&self) -> &Query {
        &self.query
    }

    /// Nobody waits for it any more.
    pub fn stop(&self) {
        self.stopped.store(true, Relaxed);
    }

    fn goes_on(&self) -> bool {
        self.pulse.fetch_add(1, Relaxed);
        !self.stopped.load(Relaxed)
    }

    fn bar(&self) -> f32 {
        f32::from_bits(self.bar.load(Relaxed))
    }

    /// What a session gets for being new.
    fn newer(&self, session: &Session) -> f32 {
        let days = self.now.saturating_sub(session.changed) as f32 / 86_400_000.0;
        NEWER / (1.0 + days / 30.0)
    }

    /// The next file, the newest first. None: there is no more, or nothing in what is left could still count.
    fn next(&self) -> Option<&Session> {
        let session = self.files.get()?.get(self.next.fetch_add(1, Relaxed))?;
        (1.0 + self.newer(session) > self.bar() && !self.stopped.load(Relaxed)).then_some(session)
    }
}

// ── One session ──────────────────────────────────────────────────────────────

/// Room that is used again for the next file.
#[derive(Default)]
struct Room {
    line: Vec<u8>,
    text: Vec<u8>,
}

/// What has been found in a session so far.
struct Look<'a> {
    query: &'a Query,
    /// How much each of the words counts where it stands best.
    cover: Heard,
    /// How much the best place counts.
    close: f32,
    spot: Option<Spot>,
    /// The user's own line that says most of it, if it says enough.
    asked: Option<Spot>,
    title: Option<String>,
    folder: Option<String>,
    number: Option<String>,
}

impl<'a> Look<'a> {
    fn new(query: &'a Query, agent: &str) -> Self {
        let none = [0.0; MOST_WORDS];
        let mut look =
            Look { query, cover: none, close: 0.0, spot: None, asked: None, title: None, folder: None, number: None };
        look.is_called(crate::agents::name_of(agent));
        look
    }

    /// A name that stands for the whole session.
    fn is_called(&mut self, name: &str) {
        let mut folded = Vec::new();
        fold(name.as_bytes(), &mut folded);
        self.covers(&self.query.fit(&folded).heard, CALLED);
    }

    fn covers(&mut self, heard: &Heard, weight: f32) {
        for (has, heard) in self.cover.iter_mut().zip(heard) {
            *has = has.max(heard * weight);
        }
    }

    fn has_folder(&mut self, folder: &str) {
        if self.folder.is_none() && !folder.is_empty() {
            self.is_called(&folder_name(folder));
            self.folder = Some(folder.into());
        }
    }

    /// Whether what a tool has printed can still count, if all the words that `may` be in it are.
    fn gains_by_a_tool(&self, may: [bool; MOST_WORDS]) -> bool {
        let weight = Voice::Tool.weight();
        let count = may.iter().filter(|may| **may).count();
        weight * count as f32 / self.query.len() as f32 > self.close
            || may.iter().zip(&self.cover).any(|(may, has)| *may && weight > *has)
    }

    fn hears(&mut self, said: &Said, line: (u64, usize), room: &mut Vec<u8>) {
        fold(said.text.as_bytes(), room);
        if !self.query.may_be_in(room) {
            return;
        }
        let fit = self.query.fit(room);
        let weight = said.voice.weight();
        self.covers(&fit.heard, weight);
        let worth = fit.close * weight;
        if worth <= 0.0 {
            return;
        }
        if said.voice == Voice::Title {
            self.close = self.close.max(worth);
            self.title = Some(said.text.chars().take(400).collect());
            return;
        }
        let better = |than: &Option<Spot>| than.as_ref().is_none_or(|than| worth > than.worth);
        let asks = said.voice == Voice::User && better(&self.asked) && self.query.has_enough(&fit.heard);
        let is_best = better(&self.spot);
        if !asks && !is_best {
            return;
        }
        let text = around(said.text, unfolded(said.text, fit.at));
        let spot = Spot { voice: said.voice, text, at: said.at.map(String::from), line, worth };
        if asks {
            // Its beginning is what is shown of it.
            let text = said.text.chars().take(2_000).collect();
            self.asked = Some(Spot { text, ..spot.clone() });
        }
        if is_best {
            self.close = self.close.max(worth);
            self.spot = Some(spot);
        }
    }

    fn worth(&self) -> f32 {
        let words = self.query.len() as f32;
        0.5 * self.cover.iter().sum::<f32>() / words + 0.5 * self.close
    }

    /// Enough of the words are there, and somebody has said one of them.
    fn counts(&self) -> bool {
        self.query.has_enough(&self.cover) && self.close > 0.0
    }

    /// The user's own line with all of it: there is none better.
    fn is_perfect(&self) -> bool {
        self.close >= 1.0
    }
}

/// None: the words aren't there, or it is no session of the user's.
fn look_through<'a>(session: &Session, job: &'a Job, room: &mut Room) -> Option<Look<'a>> {
    let (query, is) = (&job.query, session.patterns);
    let goes_on = || job.goes_on();
    let document = is_a_document(&session.path);
    let mut look = Look::new(query, session.reader.agent);
    let mut lines = Lines::open(&session.path, document)?;
    // The last line that says again all that was before it.
    let mut again = None;
    let mut idle = 0;
    while let Some(at) = lines.next(&goes_on) {
        if is.is_again(lines.line()) {
            again = Some(at);
            continue;
        }
        let begins = at == 0 && session.reader.begins && !document;
        if !begins {
            fold(lines.line(), &mut room.line);
            if !query.may_be_in(&room.line) || is.is_noise(lines.line()) {
                continue;
            }
            if is.is_printed(lines.line()) {
                if idle > IDLE || !look.gains_by_a_tool(query.may_hold(&room.line)) {
                    continue;
                }
                idle += 1;
            }
        }
        let before = look.worth();
        hear(session, lines.line(), at, &mut look, &mut room.text)?;
        if look.worth() > before {
            idle = 0;
        }
        if look.is_perfect() {
            break;
        }
    }
    if let Some(begins) = again.filter(|_| !look.is_perfect()) {
        let mut lines = Lines::open(&session.path, false)?;
        lines.go_to(begins)?;
        if let Some(at) = lines.next(&goes_on) {
            hear(session, lines.line(), at, &mut look, &mut room.text)?;
        }
    }
    room.line.shrink_to(1 << 20);
    room.text.shrink_to(1 << 20);
    (!job.stopped.load(Relaxed) && look.counts()).then_some(look)
}

/// Hears what one line says. None: another agent has started this session.
fn hear(session: &Session, line: &[u8], at: u64, look: &mut Look, room: &mut Vec<u8>) -> Option<()> {
    // Half a line, or none of theirs: it says nothing.
    let Ok(row) = serde_json::from_slice::<Value>(line) else { return Some(()) };
    let line = (session.reader.read)(&row);
    if line.helper {
        return None;
    }
    if let Some(folder) = line.folder {
        look.has_folder(folder);
    }
    if let Some(number) = line.session.filter(|_| look.number.is_none()) {
        look.number = Some(number.into());
    }
    for (nth, said) in line.said.iter().enumerate() {
        look.hears(said, (at, nth), room);
    }
    Some(())
}

/// What was asked for before that place, what was answered in the end, and which files were changed.
#[derive(Default)]
struct Around {
    asked: String,
    answer: String,
    files: Vec<String>,
}

/// The second look: the first one leaves out whatever has none of the words in it.
fn look_around(session: &Session, spot: Option<&Spot>, job: &Job) -> Around {
    let until = Instant::now() + SECOND;
    let goes_on = || job.goes_on() && Instant::now() < until;
    let Some(mut lines) = Lines::open(&session.path, is_a_document(&session.path)) else { return Around::default() };
    let place = spot.map_or((u64::MAX, 0), |spot| spot.line);
    let said_then = spot.and_then(|spot| spot.at.as_deref());
    let (mut asked, mut answer) = (String::new(), String::new());
    // The file, the call that changed it, and whether that was for what was asked there.
    let mut files: Vec<(String, Option<String>, bool)> = Vec::new();
    // From the place on until the user says something else.
    let mut its_turn = false;
    let head = |text: &str| text.chars().take(2_000).collect::<String>();
    while let Some(at) = lines.next(&goes_on) {
        if at != place.0 && !session.patterns.tells_more(lines.line(), its_turn) {
            continue;
        }
        let Ok(row) = serde_json::from_slice::<Value>(lines.line()) else { continue };
        let line = (session.reader.read)(&row);
        for (nth, said) in line.said.iter().enumerate() {
            let here = (at, nth);
            match said.voice {
                Voice::User if here <= place => asked = head(said.text),
                // The same message may have several parts.
                Voice::User if at != place.0 || said.at != said_then => its_turn = false,
                Voice::Agent if its_turn => answer = head(said.text),
                _ => {}
            }
            its_turn |= here == place;
        }
        files.extend(line.files.iter().map(|one| (one.file.into(), one.call.map(String::from), its_turn)));
        for undone in &line.undone {
            let is_that = |one: &(String, Option<String>, bool)| one.1.as_deref() == Some(*undone) || one.0 == *undone;
            if let Some(at) = files.iter().rposition(is_that) {
                files.remove(at);
            }
        }
    }
    files.sort_by_key(|(_, _, its)| !its);
    Around { asked, answer, files: files.into_iter().map(|(file, ..)| file).collect() }
}

/// A session as it is shown, with a second look at it.
fn hit(session: &Session, look: Look, worth: f32, job: &Job) -> Hit {
    let Session { reader, path, changed, .. } = session;
    let query = look.query;
    let Around { asked: before, answer, files } = look_around(session, look.spot.as_ref(), job);
    // The user's own line with the words in it, else the one that led there; else what the session is called.
    let own = look.asked.map(|spot| spot.text);
    let led = look.spot.is_some() && !before.is_empty();
    let asked = own.or(led.then_some(before)).or(look.title).unwrap_or_default();
    let (asked, says_all) = shown(&asked, query, Much::Head);
    let place = match &look.spot {
        // The words stand there to be read already: beside them stands what came of it.
        Some(spot) if spot.voice == Voice::User && says_all => shown(&answer, query, Much::Short).0,
        Some(spot) => shown(&spot.text, query, Much::Short).0,
        None => Vec::new(),
    };
    let folder = look.folder.or_else(|| (reader.folder)(path)).unwrap_or_default();
    let number = Some(session.number.clone()).filter(|number| !number.is_empty()).or(look.number).unwrap_or_default();
    let line = if is_a_number(&number) { format!("{} {number}", reader.resumes) } else { String::new() };
    let mut names: Vec<String> = Vec::new();
    for name in files.iter().map(|file| below(&folder, file)) {
        if !names.contains(&name) {
            names.push(name);
        }
    }
    Hit {
        id: LAST.fetch_add(1, Relaxed),
        agent: reader.agent,
        project: one_line(&folder_name(&folder), 40),
        at: look
            .spot
            .as_ref()
            .and_then(|spot| moment(spot.at.as_deref()?))
            .filter(|at| *at <= job.now)
            .unwrap_or(*changed),
        asked,
        place,
        others: names.len().saturating_sub(MOST_FILES),
        files: names.iter().take(MOST_FILES).map(|name| one_line(name, 80)).collect(),
        opens: !line.is_empty() && opens(reader, &folder),
        line,
        number,
        folder,
        worth,
        changed: *changed,
        spot: look.spot,
        answer,
    }
}

/// Whether the launcher can take it up again, which it does in its own folder.
fn opens(reader: &Reader, folder: &str) -> bool {
    crate::launch::takes_up(reader.agent) && crate::launch::valid_folder(folder)
}

/// The time of a line, in milliseconds.
fn moment(at: &str) -> Option<u64> {
    at.parse::<jiff::Timestamp>().ok().and_then(|at| u64::try_from(at.as_millisecond()).ok())
}

/// A file's name as the project calls it, or by itself where it lies elsewhere.
fn below(folder: &str, file: &str) -> String {
    let ends = ['/', '\\'];
    let inside =
        file.strip_prefix(folder.trim_end_matches(ends)).filter(|rest| !folder.is_empty() && rest.starts_with(ends));
    let is_whole = file.starts_with(ends) || file.chars().nth(1) == Some(':');
    let name = match inside {
        Some(inside) => inside.trim_start_matches(ends),
        None if is_whole => file.rsplit(ends).next().unwrap_or_default(),
        None => file,
    };
    // A patch names it with the one sign on every system, and the system with its own.
    name.replace('\\', "/")
}

// ── All of them ──────────────────────────────────────────────────────────────

pub enum Told {
    /// The files are known.
    Listed,
    Hit(Box<Hit>),
    /// A thread has nothing more to do.
    Done,
}

/// Counts the threads that are at it, also one that ends badly.
struct AtWork(Sender<Told>);

impl Drop for AtWork {
    fn drop(&mut self) {
        AT_WORK.fetch_sub(1, Relaxed);
        let _ = self.0.send(Told::Done);
    }
}

/// Starts a thread that says when it is done. False: there are too many already.
fn start(job: &Arc<Job>, tell: &Sender<Told>, work: fn(&Job, &Sender<Told>)) -> bool {
    if AT_WORK.fetch_add(1, Relaxed) >= MOST_AT_WORK {
        AT_WORK.fetch_sub(1, Relaxed);
        return false;
    }
    let (job, at_work) = (job.clone(), AtWork(tell.clone()));
    // One that the system doesn't start says so, too: `at_work` is dropped with it.
    let _ = std::thread::Builder::new().name("past".into()).spawn(move || work(&job, &at_work.0));
    true
}

fn list(job: &Job, tell: &Sender<Told>) {
    let _ = job.files.set(sessions(&job.roots, &|| job.goes_on()));
    let _ = tell.send(Told::Listed);
}

fn look(job: &Job, tell: &Sender<Told>) {
    let mut room = Room::default();
    while let Some(session) = job.next() {
        let Some(found) = look_through(session, job, &mut room) else { continue };
        let worth = found.worth() + job.newer(session);
        if worth > job.bar() && tell.send(Told::Hit(Box::new(hit(session, found, worth, job)))).is_err() {
            return;
        }
    }
}

/// Half of what the computer has, so that whoever works on it goes on undisturbed; two also where there is less, as one
/// of them waits for the disk.
fn threads() -> usize {
    std::thread::available_parallelism().map_or(1, |cores| cores.get() / 2).clamp(2, 4)
}

/// The disk said nothing, so nobody knows whether there is anything.
#[derive(Debug, PartialEq, Eq)]
pub struct NoAnswer;

/// Looks for it and waits for the end. `tell` hears the best so far whenever there are others.
pub fn run(job: &Arc<Job>, tell: impl FnMut(&[Hit])) -> Result<Vec<Hit>, NoAnswer> {
    run_with(job, list, STILL, tell)
}

pub fn run_with(
    job: &Arc<Job>,
    list: fn(&Job, &Sender<Told>),
    still: Duration,
    mut tell: impl FnMut(&[Hit]),
) -> Result<Vec<Hit>, NoAnswer> {
    let (to, told): (_, Receiver<Told>) = channel();
    let began = Instant::now();
    let mut best: Vec<Hit> = Vec::new();
    let mut at_work = usize::from(start(job, &to, list));
    let mut answers = at_work > 0;
    let (mut heard, mut last_heard) = (0, began);
    let (mut is_new, mut last_told) = (false, None::<Instant>);
    while at_work > 0 && !job.stopped.load(Relaxed) && began.elapsed() < LONGEST {
        match told.recv_timeout(EVERY / 4) {
            Ok(Told::Listed) => {
                let more = (0..threads()).filter(|_| start(job, &to, look)).count();
                at_work += more;
                answers = more > 0;
            }
            Ok(Told::Hit(hit)) => {
                add(&mut best, *hit);
                job.bar.store(bar(&best).to_bits(), Relaxed);
                is_new = true;
            }
            Ok(Told::Done) => at_work -= 1,
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => break,
        }
        let pulse = job.pulse.load(Relaxed);
        if pulse != heard {
            (heard, last_heard) = (pulse, Instant::now());
        } else if last_heard.elapsed() > still {
            answers = false;
            break;
        }
        // The first at once, and then no faster than anybody reads.
        if is_new && last_told.is_none_or(|at| at.elapsed() >= EVERY) {
            tell(&best);
            (is_new, last_told) = (false, Some(Instant::now()));
        }
    }
    // Whoever still looks stops.
    job.stop();
    if best.is_empty() && !answers {
        return Err(NoAnswer);
    }
    Ok(best)
}

/// What another one has to be worth to be shown beside these.
fn bar(best: &[Hit]) -> f32 {
    let last = best.get(MOST - 1).map_or(0.0, |hit| hit.worth);
    best.first().map_or(0.0, |first| first.worth * WEAK).max(last)
}

/// Puts it where it belongs, the best first.
fn add(best: &mut Vec<Hit>, hit: Hit) {
    // A session that was taken up in a file of its own has the old one in it: the same words at the same time.
    let same = |old: &Hit| match (&old.spot, &hit.spot) {
        (Some(old), Some(new)) => old.at.is_some() && old.at == new.at && old.text == new.text,
        _ => false,
    };
    if let Some(same) = best.iter().position(same) {
        if best[same].changed >= hit.changed {
            return;
        }
        best.remove(same);
    }
    let at = best.iter().position(|old| old.worth < hit.worth).unwrap_or(best.len());
    best.insert(at, hit);
    let least = best[0].worth * WEAK;
    best.retain(|hit| hit.worth >= least);
    best.truncate(MOST);
}
