//! Voice commands: the user holds a shortcut, or taps it, and says one of a few
//! phrases ("stop", "what's it doing", "deny"). Off until it is switched on in
//! Settings → Voice commands, which fetches the model that understands them once, on a
//! click; from then on nothing of it needs a connection.
//!
//! The microphone is open from the press to the end of the phrase, and the
//! island says so all the while. What it hears stays in this process' memory
//! until it has been understood, a moment later: it is never written, logged or
//! sent, and no text is made of it. What comes out is the name of a command.
//!
//! What a command does is the island's business (`src/core/listen.ts`). None of
//! them allows a request: a voice can come from a video as well as from the user.

use std::collections::HashMap;
use std::io::Write as _;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, LazyLock, Mutex, PoisonError};
use std::time::{Duration, Instant};

use nobi_ears::mic::{self, Fault, Stop};
use nobi_ears::turn::Turn;
use nobi_ears::{Ears, Phrases};
use serde::{Deserialize, Serialize};
use sha2::{Digest as _, Sha256};
use tauri::{AppHandle, Emitter};

use crate::island::WINDOW_LABEL;
use crate::later::Later;
use crate::settings::{self, Settings};
use crate::{i18n, log};

/// What can be said, by the names the island knows (`COMMANDS` in src/core/listen.ts).
pub const COMMANDS: [&str; 20] = [
    "stop",
    "stopAll",
    "deny",
    "allow",
    "status",
    "waiting",
    "open",
    "close",
    "quiet",
    "sound",
    "pause",
    "resume",
    "hide",
    "come",
    "write",
    "assistant",
    "settings",
    "dance",
    "trick",
    "focus",
];

// ── What can be said ──────────────────────────────────────────────────────────

/// Language → command → its phrases.
static SAID: LazyLock<HashMap<String, HashMap<String, Vec<String>>>> =
    LazyLock::new(|| serde_json::from_str(nobi_ears::PHRASES).unwrap_or_default());

/// The same for the other ways people say it, which Settings doesn't list, and under
/// "none" for what sounds like a command and is none: "don't stop".
static ALSO: LazyLock<HashMap<String, HashMap<String, Vec<String>>>> =
    LazyLock::new(|| serde_json::from_str(nobi_ears::ALSO).unwrap_or_default());
/// The place after the commands: what is none of them.
const NONE: usize = COMMANDS.len();

/// The language commands are said in: the one picked for it, or Nobi's own.
fn tongue(s: &Settings) -> &'static str {
    i18n::codes().find(|code| *code == s.listen_lang).unwrap_or_else(i18n::current)
}

/// A command's phrases in `language`, the one to show first.
fn phrases(language: &str, command: usize) -> &'static [String] {
    SAID.get(language).and_then(|all| all.get(COMMANDS[command])).map_or(&[], Vec::as_slice)
}

/// All that is listened for in `language`, while the island asks `asked`.
fn listened_for(language: &str, asked: &Asked) -> Vec<(usize, String)> {
    let also = |name: &str| ALSO.get(language).and_then(|all| all.get(name)).map_or(&[][..], Vec::as_slice);
    let commands =
        (0..NONE).flat_map(|i| phrases(language, i).iter().chain(also(COMMANDS[i])).map(move |p| (i, p.clone())));
    let others: Vec<_> = commands.chain(also("none").iter().map(|p| (NONE, p.clone()))).collect();
    // An answer goes before a command of the same words ("No"), but not before what stops an
    // agent: its own question can't take that word away.
    let stops = |what: usize| COMMANDS.get(what).is_some_and(|name| name.starts_with("stop"));
    let same = |a: &str, b: &str| a.to_lowercase() == b.to_lowercase();
    let mut all = answers(language, asked);
    all.retain(|(_, phrase)| !others.iter().any(|(what, other)| stops(*what) && same(other, phrase)));
    let left: Vec<_> = others.into_iter().filter(|(_, p)| !all.iter().any(|(_, said)| same(said, p))).collect();
    all.extend(left);
    all
}

/// What answers a question on the island, by the names the page has for it (`ANSWERS` in
/// src/core/listen.ts): one of its options, and that the answer goes out.
#[cfg(test)]
pub const ANSWERS: [&str; 2] = ["option", "send"];
/// The options stand behind the commands and what is none of them, in their order…
const OPTION: usize = NONE + 1;
/// …no more than so many…
const OPTIONS: usize = 4;
/// …and behind them, that the answer goes out.
const SEND: usize = OPTION + OPTIONS;
/// So many words of an option are said at most, each with so many letters.
const OPTION_WORDS: usize = 6;
const WORD_LETTERS: usize = 40;

/// The question in front on the island, as its card shows it; nothing while none is asked.
#[derive(Clone, Debug, Default, PartialEq)]
struct Asked {
    options: Vec<String>,
    /// All is answered, and the answer can go out.
    ready: bool,
}

static ASKED: Mutex<Asked> = Mutex::new(Asked { options: Vec::new(), ready: false });

#[tauri::command(async)]
pub fn listen_options(mut options: Vec<String>, ready: bool) {
    options.truncate(OPTIONS);
    *ASKED.lock().unwrap_or_else(PoisonError::into_inner) = Asked { options, ready };
}

/// "Send it" was heard just now, and by Nobi itself.
static SEND_SAID: Mutex<Option<Instant>> = Mutex::new(None);

/// Whether the user has just said that the answer goes out; good for one.
pub fn sends() -> bool {
    let said = SEND_SAID.lock().unwrap_or_else(PoisonError::into_inner).take();
    said.is_some_and(|at| at.elapsed() < Duration::from_secs(5))
}

/// How a question is answered in one language (ears/answers.json).
#[derive(Default, Deserialize)]
struct Answering {
    /// "The first one", "the second one"…
    nth: Vec<Vec<String>>,
    send: Vec<String>,
}

fn answering(language: &str) -> &'static Answering {
    static ALL: LazyLock<HashMap<String, Answering>> =
        LazyLock::new(|| serde_json::from_str(nobi_ears::ANSWERS).unwrap_or_default());
    static NONE: Answering = Answering { nth: Vec::new(), send: Vec::new() };
    ALL.get(language).unwrap_or(&NONE)
}

/// "PostgreSQL (Recommended)" is said without what stands in the brackets.
fn without_brackets(label: &str) -> String {
    let (mut out, mut depth) = (String::new(), 0u32);
    for c in label.chars() {
        match c {
            '(' | '[' | '（' => depth += 1,
            ')' | ']' | '）' => depth = depth.saturating_sub(1),
            _ if depth > 0 => {}
            '`' | '*' | '"' | '“' | '”' => {}
            _ => out.push(c),
        }
    }
    out
}

/// A word as it is said. Nobody says a path or an address: of one it is the last part, without
/// its ending, and with its words apart (`src/ui/PaymentForm.tsx`: "Payment Form").
fn spoken(word: &str) -> Vec<String> {
    let slashes = word.matches(['/', '\\']).count();
    let last = word.trim_end_matches(['/', '\\']).rsplit(['/', '\\']).next().unwrap_or(word);
    let ending = |(stem, end): &(&str, &str)| !stem.is_empty() && (1..=5).contains(&end.chars().count());
    let stem = last.rsplit_once('.').filter(ending).map(|(stem, _)| stem);
    let short = |word: &str| word.chars().take(WORD_LETTERS).collect::<String>();
    if slashes == 0 || slashes == 1 && stem.is_none() {
        return vec![short(word)];
    }
    let mut words = vec![String::new()];
    let mut small = false;
    for c in stem.unwrap_or(last).chars() {
        if !c.is_alphanumeric() || small && c.is_uppercase() {
            words.push(String::new());
        }
        if let Some(word) = words.last_mut().filter(|_| c.is_alphanumeric()) {
            word.push(c);
        }
        small = c.is_lowercase();
    }
    words.iter().filter(|word| !word.is_empty()).map(|word| short(word)).collect()
}

/// The ways to say the options of a question: their words, what stands before a comma or a
/// colon, a word that only one of them has, and which one it is.
fn answers(language: &str, asked: &Asked) -> Vec<(usize, String)> {
    let words = |text: &str| -> Vec<String> {
        let trim = |w: &str| w.trim_matches(|c: char| !c.is_alphanumeric()).to_string();
        text.split_whitespace().map(trim).filter(|w| !w.is_empty()).flat_map(|w| spoken(&w)).collect()
    };
    let labels: Vec<String> = asked.options.iter().map(|label| without_brackets(label)).collect();
    let Answering { nth, send } = answering(language);
    let mut out: Vec<(usize, String)> = Vec::new();
    for (i, label) in labels.iter().enumerate() {
        let all = words(label);
        let head = label.split([',', ':', ';', '–', '—']).next().map(words).unwrap_or_default();
        let elsewhere = |word: &str| {
            let has = |other: &String| words(other).iter().any(|w| w.to_lowercase() == word.to_lowercase());
            labels.iter().enumerate().any(|(j, other)| j != i && has(other))
        };
        let own = all.iter().find(|word| word.chars().count() > 3 && !elsewhere(word));
        let first = |words: &[String]| words[..words.len().min(OPTION_WORDS)].join(" ");
        let said = [Some(first(&all)), Some(first(&head)), own.cloned()];
        let ways = said.into_iter().flatten().chain(nth.get(i).into_iter().flatten().cloned());
        out.extend(ways.filter(|way| !way.is_empty()).map(|way| (OPTION + i, way)));
    }
    if asked.ready {
        out.extend(send.iter().map(|way| (SEND, way.clone())));
    }
    // What would mean two of them means neither.
    let mut whose: HashMap<String, Option<usize>> = HashMap::new();
    for (what, way) in &out {
        whose.entry(way.to_lowercase()).and_modify(|w| *w = w.filter(|w| w == what)).or_insert(Some(*what));
    }
    let mut seen = std::collections::HashSet::new();
    out.retain(|(_, way)| whose[&way.to_lowercase()].is_some() && seen.insert(way.to_lowercase()));
    out
}

#[derive(Serialize)]
pub struct Sayable {
    command: &'static str,
    phrases: Vec<&'static str>,
}

/// Everything that can be said, in the language it is said in.
#[tauri::command(async)]
pub fn listen_phrases(app: AppHandle) -> Vec<Sayable> {
    let language = tongue(&crate::current(&app));
    let all = |list: &'static [String]| list.iter().map(String::as_str).collect();
    let Answering { nth, send } = answering(language);
    let nth = nth.iter().filter_map(|ways| ways.get(1)).map(String::as_str).take(3).collect();
    (0..COMMANDS.len())
        .map(|i| Sayable { command: COMMANDS[i], phrases: all(phrases(language, i)) })
        .chain([Sayable { command: "option", phrases: nth }, Sayable { command: "send", phrases: all(send) }])
        .collect()
}

// ── The model's file ──────────────────────────────────────────────────────────

/// Made by scripts/voice/model.py and published once, by voice-model.yml.
const FILE: &str = "nobi-ears-1.bin";
const FROM: &str = "https://github.com/tahap0l/nobi/releases/download/voice-1/nobi-ears-1.bin";
const SIZE: u64 = 79_540_802;
const SHA256: &str = "6600fb9675e6ad5043713903f7d1f8768681a617746b2dec61fce98c1f5e4ecc";

fn folder() -> PathBuf {
    settings::local_dir().join("voice")
}

/// For trying it out, a build of one's own takes the file and its address from here.
pub(crate) fn tried(name: &str) -> Option<String> {
    if cfg!(debug_assertions) {
        std::env::var(name).ok()
    } else {
        None
    }
}

fn model() -> PathBuf {
    folder().join(FILE)
}

fn is_here() -> bool {
    std::fs::metadata(model()).is_ok_and(|m| m.is_file() && m.len() == SIZE)
}

/// When the file that was last found to be the right one was written.
static SOUND: Mutex<Option<std::time::SystemTime>> = Mutex::new(None);

/// Whether the file is still what was fetched: looked at once, and again when it changes.
/// A damaged one understands one command for another, or none, and says nothing of it.
fn is_whole(model: &Path) -> Result<bool, String> {
    let said = |e: std::io::Error| e.to_string();
    let written = std::fs::metadata(model).and_then(|m| m.modified()).map_err(said)?;
    let mut sound = SOUND.lock().unwrap_or_else(PoisonError::into_inner);
    if *sound == Some(written) {
        return Ok(true);
    }
    let mut sum = Sha256::new();
    std::io::copy(&mut std::fs::File::open(model).map_err(said)?, &mut sum).map_err(said)?;
    let whole = hex(&sum.finalize()) == SHA256;
    *sound = whole.then_some(written);
    Ok(whole)
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// What a fetch that Nobi did not live to see the end of left behind.
pub fn tidy() {
    let _ = std::fs::remove_file(folder().join(format!("{FILE}.part")));
}

/// Where the model stands, as Settings shows it (`listen-standing`).
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Standing {
    /// It is here: commands can be said.
    ready: bool,
    /// It is being fetched, and this much of it is here.
    percent: Option<u8>,
    /// Why the last fetch brought nothing: "unreachable", "broken" or "disk".
    failed: Option<&'static str>,
    /// How big it is, in megabytes.
    megabytes: u64,
}

/// A fetch under way, and how the last one ended.
static FETCH: Mutex<(Option<u8>, Option<&'static str>)> = Mutex::new((None, None));
static CALLED_OFF: AtomicBool = AtomicBool::new(false);

fn standing() -> Standing {
    let (percent, failed) = *FETCH.lock().unwrap_or_else(PoisonError::into_inner);
    Standing { ready: is_here(), percent, failed, megabytes: (SIZE + 500_000) / 1_000_000 }
}

fn stands(app: &AppHandle, percent: Option<u8>, failed: Option<&'static str>) {
    *FETCH.lock().unwrap_or_else(PoisonError::into_inner) = (percent, failed);
    let _ = app.emit("listen-standing", standing());
}

#[tauri::command(async)]
pub fn listen_standing() -> Standing {
    standing()
}

/// Fetches the model's file. Only ever on a click: nothing else calls it.
#[tauri::command]
pub async fn listen_fetch(app: AppHandle) {
    {
        let mut fetch = FETCH.lock().unwrap_or_else(PoisonError::into_inner);
        if fetch.0.is_some() {
            return;
        }
        *fetch = (Some(0), None);
    }
    CALLED_OFF.store(false, Ordering::Relaxed);
    stands(&app, Some(0), None);
    let from = tried("NOBI_EARS_FROM");
    let done = fetch(&app, from.as_deref().unwrap_or(FROM)).await;
    match &done {
        Ok(()) => log::line("listen: the model is here"),
        Err(why) => log::line(format!("listen: fetching the model: {why:?}")),
    }
    stands(
        &app,
        None,
        match done {
            Ok(()) | Err(Unfetched::CalledOff) => None,
            Err(Unfetched::Unreachable(_)) => Some("unreachable"),
            Err(Unfetched::Broken) => Some("broken"),
            Err(Unfetched::Disk(_)) => Some("disk"),
        },
    );
}

#[tauri::command(async)]
pub fn listen_fetch_stop() {
    CALLED_OFF.store(true, Ordering::Relaxed);
}

/// The file goes again; the switch in Settings goes off with it.
#[tauri::command(async)]
pub fn listen_forget(app: AppHandle) {
    *EARS.lock().unwrap_or_else(PoisonError::into_inner) = None;
    let _ = std::fs::remove_dir_all(folder());
    stands(&app, None, None);
}

#[derive(Debug)]
enum Unfetched {
    CalledOff,
    // Read by the log line only.
    Unreachable(#[allow(dead_code)] String),
    Broken,
    Disk(#[allow(dead_code)] String),
}

async fn fetch(app: &AppHandle, from: &str) -> Result<(), Unfetched> {
    let lost = |e: reqwest::Error| Unfetched::Unreachable(e.without_url().to_string());
    let disk = |e: std::io::Error| Unfetched::Disk(e.to_string());
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(45))
        .user_agent("Nobi")
        .build()
        .map_err(lost)?;
    let mut answer = client.get(from).send().await.and_then(reqwest::Response::error_for_status).map_err(lost)?;
    std::fs::create_dir_all(folder()).map_err(disk)?;
    let part = folder().join(format!("{FILE}.part"));
    let mut file = Half(Some(std::fs::File::create(&part).map_err(disk)?), part);
    let (mut sum, mut here, mut told) = (Sha256::new(), 0u64, 0u8);
    while let Some(some) = answer.chunk().await.map_err(lost)? {
        if CALLED_OFF.load(Ordering::Relaxed) {
            return Err(Unfetched::CalledOff);
        }
        here += some.len() as u64;
        if here > SIZE {
            return Err(Unfetched::Broken);
        }
        sum.update(&some);
        file.0.as_mut().map_or(Ok(()), |f| f.write_all(&some)).map_err(disk)?;
        let percent = (here * 100 / SIZE) as u8;
        if percent > told {
            told = percent;
            stands(app, Some(percent), None);
        }
    }
    if here != SIZE || hex(&sum.finalize()) != SHA256 {
        return Err(Unfetched::Broken);
    }
    file.whole(&model()).map_err(disk)
}

/// A file that is not whole yet: gone again unless it becomes so.
struct Half(Option<std::fs::File>, PathBuf);

impl Half {
    fn whole(mut self, name: &Path) -> std::io::Result<()> {
        if let Some(file) = self.0.take() {
            file.sync_all()?;
        }
        std::fs::rename(&self.1, name)
    }
}

impl Drop for Half {
    fn drop(&mut self) {
        // Closed first: Windows deletes no open file.
        self.0 = None;
        let _ = std::fs::remove_file(&self.1);
    }
}

// ── Understanding ─────────────────────────────────────────────────────────────

/// The model with the phrases it was last asked to listen for. Only the threads
/// that listen touch it, one after the other.
static EARS: Mutex<Option<(Ears, Lesson, Phrases)>> = Mutex::new(None);
/// What the model was taught: a language, and the options of a question.
type Lesson = (&'static str, Asked);
/// It takes some 140 MB, and a moment to open: kept only while commands keep coming.
static CLOSE: Later = Later::new("nobi-ears", Duration::from_secs(90), |_| {
    *EARS.lock().unwrap_or_else(PoisonError::into_inner) = None;
    // glibc keeps most of what was given back for itself, unless it is told not to.
    // SAFETY: it looks through the free memory of the allocator, which it may do at any time.
    #[cfg(all(target_os = "linux", target_env = "gnu"))]
    unsafe {
        libc::malloc_trim(0);
    }
});

/// Runs `then` with the model, opened and taught the phrases of `lesson` first if need be.
fn with_ears<T>(
    app: &AppHandle,
    lesson: &Lesson,
    then: impl FnOnce(&Ears, &Phrases) -> Result<T, String>,
) -> Result<T, String> {
    let mut held = EARS.lock().unwrap_or_else(PoisonError::into_inner);
    if held.as_ref().is_none_or(|(_, taught, _)| taught != lesson) {
        let ears = match held.take() {
            Some((ears, ..)) => ears,
            None if is_whole(&model())? => Ears::open(&model())?,
            None => {
                // Fetched again it is right again, and Settings says so.
                let _ = std::fs::remove_file(model());
                stands(app, None, Some("broken"));
                return Err("the model's file is damaged".into());
            }
        };
        let taught = ears.learn(lesson.0, &listened_for(lesson.0, &lesson.1))?.ok_or("no such language")?;
        *held = Some((ears, lesson.clone(), taught));
    }
    let done = held.as_ref().map_or(Err("no model".into()), |(ears, _, taught)| then(ears, taught));
    CLOSE.poke(app);
    done
}

/// What the ranking of the commands amounts to.
#[derive(Debug, PartialEq)]
enum Verdict {
    /// This one, no doubt about it.
    Heard(usize),
    /// One of these, the likeliest first: the user picks.
    Unsure(Vec<usize>),
    /// Something was said, and it was no command.
    Unknown,
}

/// Found with some 2000 clips in 17 languages, all of them synthetic voices: taken at
/// once are 88 in 100 of the phrases Settings lists and 89 of the other wordings, with
/// one in 80 another command than was meant, and 2 in 100 ordinary sentences.
fn verdict(ranking: &[(usize, f32)]) -> Verdict {
    const SURE: f32 = 0.0;
    const AHEAD: f32 = 1.5;
    const MAYBE: f32 = -2.0;
    let Some((best, score)) = ranking.first().copied() else { return Verdict::Unknown };
    if best == NONE {
        return Verdict::Unknown;
    }
    let second = ranking.get(1).map_or(f32::NEG_INFINITY, |r| r.1);
    if score >= SURE && score - second >= AHEAD {
        return Verdict::Heard(best);
    }
    if score < MAYBE {
        return Verdict::Unknown;
    }
    let close = |(_, other): &&(usize, f32)| score - other < 2.0 * AHEAD;
    let some = ranking.iter().take_while(close).map(|(what, _)| *what).filter(|what| *what != NONE);
    Verdict::Unsure(some.take(3).collect())
}

// ── Listening ─────────────────────────────────────────────────────────────────

/// Let go sooner than this, the shortcut was tapped: the end of the phrase is
/// told by the silence after it. Held longer, letting go of it ends the phrase.
const TAP: Duration = Duration::from_millis(350);
/// The last sound is still on its way when the shortcut is let go of.
const TAIL: Duration = Duration::from_millis(220);
/// A worn key comes back by itself so soon after it was let go of; no hand does.
const BOUNCE: Duration = Duration::from_millis(50);
/// However it goes, the microphone is closed after this.
const MOST: Duration = Duration::from_secs(12);
/// How often the page hears how loud it is.
const BEAT: Duration = Duration::from_millis(60);

/// A command to offer or to carry out, and the words to show for it.
#[derive(Clone, Debug, Serialize)]
struct Offer {
    /// One of `COMMANDS` or `ANSWERS`.
    command: &'static str,
    label: String,
    /// Which option of the question, from 0.
    #[serde(skip_serializing_if = "Option::is_none")]
    option: Option<usize>,
}

/// Why nothing could be heard, as the pages know it (`ListenFault` in src/core/listen.ts).
#[cfg(test)]
pub const FAULTS: [&str; 8] = ["noModel", "noMicrophone", "refused", "asked", "noRecorder", "silent", "late", "broken"];

fn why(fault: &Fault) -> &'static str {
    match fault {
        Fault::None => "noMicrophone",
        Fault::Refused => "refused",
        Fault::Asked => "asked",
        Fault::NoRecorder => "noRecorder",
        Fault::Other(_) => "broken",
    }
}

/// How the listening goes, for the page that asked (`listen`, and `listen-trial` in Settings).
#[derive(Clone, Debug, Serialize)]
#[serde(tag = "state", rename_all = "camelCase")]
enum News {
    /// The microphone is being opened: nothing said now is heard.
    Opening {
        held: bool,
    },
    /// The microphone is open. `level`: how loud it is, 0 to 1. `held`: the
    /// shortcut is still down.
    Listening {
        level: f32,
        held: bool,
    },
    /// It is closed, and what was said is being understood.
    Thinking,
    Heard {
        offer: Offer,
    },
    Unsure {
        offers: Vec<Offer>,
    },
    /// Something was said that is no command.
    Unknown,
    /// Nobody said anything.
    Nothing,
    /// The user thought better of it.
    Dropped,
    /// `why`: "noModel", "noMicrophone", "refused", "asked", "noRecorder",
    /// "silent" (it gives nothing but zeros), "late" (the shortcut was let go of
    /// before the microphone gave anything) or "broken".
    Failed {
        why: &'static str,
    },
}

#[derive(Clone)]
struct Session {
    stop: Stop,
    began: Instant,
    held: Arc<AtomicBool>,
    dropped: Arc<AtomicBool>,
    /// The phrase is over: the shortcut, held till then, was let go of, or the microphone is
    /// closed and what was said is being understood.
    over: Arc<AtomicBool>,
    /// When that was let go of, in ms after `began`; 0 while it wasn't.
    let_go: Arc<AtomicU64>,
    /// The user has something else to say by now: nobody waits for what comes of this one.
    past: Arc<AtomicBool>,
    /// As in `asked`.
    meant: bool,
}

/// The window that hears how it goes, and by which name. Settings', where it is only shown, has one
/// of its own: a page hears every event it listens for, whichever window it was sent to.
fn page_of(meant: bool) -> (&'static str, &'static str) {
    if meant {
        (WINDOW_LABEL, "listen")
    } else {
        ("settings", "listen-trial")
    }
}

/// The one that is on, until what came of it has been told.
static NOW: Mutex<Option<Session>> = Mutex::new(None);

fn with_session(then: impl FnOnce(&Session)) -> bool {
    NOW.lock().unwrap_or_else(PoisonError::into_inner).as_ref().map(then).is_some()
}

/// When Nobi last let go of the microphone.
static CLOSED: Mutex<Option<Instant>> = Mutex::new(None);

/// It has just let go of it: here, or after a talk with the mascot (`live.rs`).
pub fn let_go() {
    *CLOSED.lock().unwrap_or_else(PoisonError::into_inner) = Some(Instant::now());
}

/// Whether Nobi has the microphone itself, or had until just now: PulseAudio lets go of it five seconds later.
pub fn is_open() -> bool {
    let closed = *CLOSED.lock().unwrap_or_else(PoisonError::into_inner);
    with_session(|_| ()) || closed.is_some_and(|at| at.elapsed() < Duration::from_secs(6))
}

/// While it listens already, being asked again says that that was all; once the phrase is
/// over, that there is something else to say, which counts instead.
/// `meant`: what is said is to be done, by the island. Otherwise it is only shown.
fn asked(app: &AppHandle, held: bool, meant: bool) {
    // The microphone is open for a talk: what is said now is said to the mascot.
    if crate::live::is_on() {
        return;
    }
    let mut listens = false;
    with_session(|s| {
        let let_go = Duration::from_millis(s.let_go.load(Ordering::Acquire));
        if !let_go.is_zero() && s.began.elapsed().saturating_sub(let_go) < BOUNCE {
            listens = true;
        } else if s.over.load(Ordering::Acquire) {
            s.past.store(true, Ordering::Release);
            // The next one is the other window's: this one's would wait for its end for ever.
            if s.meant != meant {
                let (page, event) = page_of(s.meant);
                let _ = app.emit_to(page, event, News::Dropped);
            }
        } else {
            listens = true;
            s.stop.now();
        }
    });
    if !listens {
        begin(app, held, meant);
    }
}

/// The shortcut went down.
pub fn press(app: &AppHandle) {
    asked(app, true, true);
}

/// The shortcut was let go of.
pub fn release() {
    with_session(|s| {
        if s.began.elapsed() < TAP {
            s.held.store(false, Ordering::Release);
        } else if s.held.load(Ordering::Acquire) {
            s.let_go.store(s.began.elapsed().as_millis() as u64, Ordering::Release);
            s.over.store(true, Ordering::Release);
            s.stop.after(TAIL);
        }
    });
}

/// The microphone button on the island, or "Try it" in Settings: like a tap of the shortcut.
#[tauri::command(async)]
pub fn listen_start(app: AppHandle, window: tauri::WebviewWindow) {
    asked(&app, false, window.label() == WINDOW_LABEL);
}

/// Never mind: closes the microphone, and nothing is made of what it heard.
#[tauri::command(async)]
pub fn listen_drop() {
    with_session(|s| {
        s.dropped.store(true, Ordering::Release);
        s.stop.now();
    });
}

fn begin(app: &AppHandle, held: bool, meant: bool) {
    let session = Session {
        stop: Stop::within(MOST),
        began: Instant::now(),
        held: Arc::new(AtomicBool::new(held)),
        dropped: Arc::new(AtomicBool::new(false)),
        over: Arc::new(AtomicBool::new(false)),
        let_go: Arc::new(AtomicU64::new(0)),
        past: Arc::new(AtomicBool::new(false)),
        meant,
    };
    let mine = session.clone();
    {
        let mut now = NOW.lock().unwrap_or_else(PoisonError::into_inner);
        if now.as_ref().is_some_and(|s| !s.past.load(Ordering::Acquire)) {
            return;
        }
        *now = Some(session);
    }
    let (page, event) = page_of(meant);
    let app2 = app.clone();
    let thread = std::thread::Builder::new().name("nobi-listen".into()).spawn(move || {
        let Session { stop, held, dropped, over, past, .. } = mine;
        let tell = |news: News| {
            if past.load(Ordering::Acquire) {
                return;
            }
            over.fetch_or(matches!(news, News::Thinking), Ordering::AcqRel);
            // The desktop mascot listens along.
            if let (News::Listening { level, .. }, true) = (&news, meant) {
                let _ = app2.emit_to(crate::buddy::LABEL, "buddy-loud", level);
            }
            let _ = app2.emit_to(page, event, news);
        };
        let came = listen(&app2, meant, &stop, &held, &tell);
        {
            // The place may be the next one's by now.
            let mut now = NOW.lock().unwrap_or_else(PoisonError::into_inner);
            now.take_if(|s| Arc::ptr_eq(&s.past, &past));
        }
        let_go();
        tell(if dropped.load(Ordering::Acquire) { News::Dropped } else { came });
    });
    if let Err(err) = thread {
        log::line(format!("listen: {err}"));
        *NOW.lock().unwrap_or_else(PoisonError::into_inner) = None;
        let _ = app.emit_to(page, event, News::Failed { why: "broken" });
    }
}

/// From the open microphone to what was said.
fn listen(app: &AppHandle, meant: bool, stop: &Stop, held: &AtomicBool, tell: &dyn Fn(News)) -> News {
    if !is_here() {
        return News::Failed { why: "noModel" };
    }
    let language = tongue(&crate::current(app));
    let asked = if meant { ASKED.lock().unwrap_or_else(PoisonError::into_inner).clone() } else { Asked::default() };
    let lesson: Lesson = (language, asked);
    // The model opens while the user speaks.
    let warm = app.clone();
    let taught = lesson.clone();
    let _ = std::thread::Builder::new()
        .name("nobi-ears-open".into())
        .spawn(move || with_ears(&warm, &taught, |_, _| Ok(())).map_err(|e| log::line(format!("listen: {e}"))));
    let mut turn = Turn::default();
    let mut told: Option<Instant> = None;
    let program = |name: &str| crate::sys::command(name);
    // A headset may take a second to open, and a microphone that wakes gives zeros
    // first: that it listens is said when it does.
    tell(News::Opening { held: held.load(Ordering::Acquire) });
    let quiet = crate::widgets::media::hush::while_listening(app);
    let ended = mic::listen(&program, stop, |samples| {
        let over = turn.hear(samples);
        let held = held.load(Ordering::Acquire);
        if over && (!held || turn.is_full()) {
            stop.now();
        }
        if !turn.is_dead() && told.is_none_or(|at| at.elapsed() >= BEAT) {
            told = Some(Instant::now());
            tell(News::Listening { level: turn.level(), held });
        }
    });
    drop(quiet);
    if let Err(fault) = ended {
        log::line(format!("listen: no microphone: {fault:?}"));
        return News::Failed { why: why(&fault) };
    }
    if turn.is_empty() {
        return News::Failed { why: "late" };
    }
    let Some(said) = turn.said(held.load(Ordering::Acquire)) else {
        return if turn.is_dead() { News::Failed { why: "silent" } } else { News::Nothing };
    };
    tell(News::Thinking);
    let began = Instant::now();
    let ranking = match with_ears(app, &lesson, |ears, phrases| ears.hear(&said.sound, phrases)) {
        Ok(ranking) => ranking,
        Err(err) => {
            log::line(format!("listen: {err}"));
            return News::Failed { why: if is_here() { "broken" } else { "noModel" } };
        }
    };
    let offer = |what: usize| {
        let (command, label, option) = match what {
            SEND => ("send", answering(language).send.first().cloned(), None),
            OPTION.. => ("option", lesson.1.options.get(what - OPTION).cloned(), Some(what - OPTION)),
            _ => (COMMANDS[what], phrases(language, what).first().cloned(), None),
        };
        Offer { command, label: label.unwrap_or_else(|| command.to_string()), option }
    };
    let verdict = verdict(&ranking);
    log::line(format!(
        "listen: {} in {} ms",
        match &verdict {
            Verdict::Heard(what) => COMMANDS.get(*what).copied().unwrap_or("an option"),
            Verdict::Unsure(_) => "not sure",
            Verdict::Unknown => "no command",
        },
        began.elapsed().as_millis()
    ));
    match verdict {
        Verdict::Heard(what) => {
            if what == SEND {
                *SEND_SAID.lock().unwrap_or_else(PoisonError::into_inner) = Some(Instant::now());
            }
            News::Heard { offer: offer(what) }
        }
        Verdict::Unsure(some) => News::Unsure { offers: some.into_iter().map(offer).collect() },
        // Held in a loud room, and nothing like a command in it: as if nobody had spoken.
        Verdict::Unknown if !said.clear => News::Nothing,
        Verdict::Unknown => News::Unknown,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// All the way from a sound to an answer, for whoever has a voice file and clips:
    /// `NOBI_EARS` names the one, `NOBI_CLIPS` a list `[file, language, kind, what is said,
    /// the command it means or ""]` of the others (16 bits, 16 000 a second, one channel).
    #[test]
    #[ignore = "needs the voice file and sounds to listen to"]
    fn with_a_voice() {
        type Clip = (String, String, String, String, String);
        let read = |name: &str| std::env::var(name).unwrap();
        let ears = Ears::open(read("NOBI_EARS").as_ref()).unwrap();
        let clips: Vec<Clip> = serde_json::from_str(&std::fs::read_to_string(read("NOBI_CLIPS")).unwrap()).unwrap();
        let mut known: HashMap<String, Phrases> = HashMap::new();
        let mut tally = std::collections::BTreeMap::<(String, String), [usize; 4]>::new();
        for (file, language, kind, text, want) in clips {
            let phrases = known.entry(language.clone()).or_insert_with(|| {
                ears.learn(&language, &listened_for(&language, &Asked::default())).unwrap().unwrap()
            });
            let verdict = heard(&file).map(|said| verdict(&ears.hear(&said, phrases).unwrap()));
            let of = |what: &usize| COMMANDS[*what];
            // As meant, asked about, taken for (another) command, nothing done.
            let came = match &verdict {
                Some(Verdict::Heard(what)) if of(what) == want => 0,
                Some(Verdict::Heard(_)) => 2,
                Some(Verdict::Unsure(_)) => 1,
                Some(Verdict::Unknown) | None => 3,
            };
            if came == 2 {
                println!("{language} {kind}: “{text}” ({want}) -> {verdict:?}");
            }
            tally.entry((language, kind)).or_default()[came] += 1;
        }
        println!("language, kind: right, asked, another command, nothing");
        tally.iter().for_each(|((language, kind), n)| println!("{language} {kind}: {n:?}"));
    }

    /// The same while a question is on the card: `NOBI_CLIPS` lists `[file, language, the
    /// question's options, whether the answer can go out, what is said, what it means]`,
    /// the last being a command, "send", "option0"… or "".
    #[test]
    #[ignore = "needs the voice file and sounds to listen to"]
    fn with_a_voice_that_answers() {
        type Clip = (String, String, Vec<String>, bool, String, String);
        let read = |name: &str| std::env::var(name).unwrap();
        let ears = Ears::open(read("NOBI_EARS").as_ref()).unwrap();
        let clips: Vec<Clip> = serde_json::from_str(&std::fs::read_to_string(read("NOBI_CLIPS")).unwrap()).unwrap();
        let mut taught: Option<(String, Asked, Phrases)> = None;
        let (mut tally, mut learning) = (std::collections::BTreeMap::<(String, String), [usize; 4]>::new(), Vec::new());
        for (file, language, options, ready, text, want) in clips {
            let asked = Asked { options, ready };
            if taught.as_ref().is_none_or(|(l, a, _)| (l, a) != (&language, &asked)) {
                let began = Instant::now();
                let phrases = ears.learn(&language, &listened_for(&language, &asked)).unwrap().unwrap();
                learning.push(began.elapsed());
                taught = Some((language.clone(), asked, phrases));
            }
            let Some(said) = heard(&file) else {
                println!("{language}: “{text}”: nothing to be heard");
                continue;
            };
            let verdict = verdict(&ears.hear(&said, &taught.as_ref().unwrap().2).unwrap());
            let of = |what: &usize| match *what {
                SEND => "send".to_string(),
                OPTION.. => format!("option{}", what - OPTION),
                _ => COMMANDS[*what].to_string(),
            };
            let came = match &verdict {
                Verdict::Heard(what) if of(what) == want => 0,
                Verdict::Heard(_) => 2,
                Verdict::Unsure(_) => 1,
                Verdict::Unknown => 3,
            };
            if came != 0 && !(came == 3 && want.is_empty()) {
                let what = match &verdict {
                    Verdict::Heard(what) => of(what),
                    Verdict::Unsure(some) => format!("{:?}", some.iter().map(of).collect::<Vec<_>>()),
                    Verdict::Unknown => "nothing".into(),
                };
                println!("{language}: “{text}” ({want}) -> {what}");
            }
            let kind = want.trim_end_matches(|c: char| c.is_ascii_digit()).to_string();
            tally.entry((language, kind)).or_default()[came] += 1;
        }
        learning.sort();
        println!("learnt in {:?} (median), {:?} at most", learning[learning.len() / 2], learning.last());
        println!("language, meant: right, asked, another one, nothing");
        tally.iter().for_each(|((language, kind), n)| println!("{language} {kind}: {n:?}"));
    }

    /// The speech in a sound file (16 bits, 16 000 a second, one channel), as from the microphone.
    fn heard(file: &str) -> Option<Vec<f32>> {
        let wav = std::fs::read(file).unwrap();
        let at = wav.windows(4).position(|w| w == b"data").unwrap() + 8;
        let samples: Vec<i16> = wav[at..].as_chunks().0.iter().map(|b| i16::from_le_bytes(*b)).collect();
        let mut turn = Turn::default();
        samples.chunks(480).any(|some| turn.hear(some));
        turn.said(false).map(|said| said.sound)
    }

    fn asked(options: &[&str], ready: bool) -> Asked {
        Asked { options: options.iter().map(|o| o.to_string()).collect(), ready }
    }

    #[test]
    fn a_questions_options_can_be_said_by_their_words_or_their_place() {
        let of = |options: &[&str]| {
            let all = answers("en", &asked(options, false));
            let said = |n: usize| -> Vec<String> {
                all.iter().filter(|(what, _)| *what == OPTION + n).map(|(_, way)| way.clone()).collect()
            };
            (0..options.len()).map(said).collect::<Vec<_>>()
        };
        let all = of(&["PostgreSQL (Recommended)", "SQLite, in a single file", "No database: `json` files"]);
        assert_eq!(all[0][..2], ["PostgreSQL", "One"]);
        assert_eq!(all[1][..4], ["SQLite in a single file", "SQLite", "Two", "Second"]);
        assert!(all[2].contains(&"No database".to_string()) && all[2].contains(&"Third".to_string()), "{:?}", all[2]);
        // What two of them have in common names neither.
        let both = of(&["Use the cache", "Use the disk"]);
        assert!(both[0].contains(&"cache".to_string()) && !both.concat().contains(&"Use".to_string()), "{both:?}");
        assert_eq!(of(&["Yes", "Yes"])[0], ["One", "First", "The first one", "Number one"]);
        // Of a path what one would say of it, and never more than fits into a breath.
        let paths = of(&[
            "src/features/checkout/PaymentMethodSelector.tsx",
            "`docs/0001-record-decisions.md` (new)",
            "https://github.com/tahap0l/nobi",
            &"a".repeat(900),
        ]);
        assert_eq!(paths[0][0], "Payment Method Selector");
        assert_eq!(paths[1][0], "0001 record decisions");
        assert_eq!(paths[2][0], "nobi");
        assert!(paths.concat().iter().all(|way| way.chars().count() < (WORD_LETTERS + 1) * OPTION_WORDS), "{paths:?}");
        assert_eq!(of(&["TCP/IP", "read/write"])[0][0], "TCP/IP");
    }

    #[test]
    fn an_answer_goes_before_a_command_of_its_words_but_not_before_what_stops_an_agent() {
        let whose = |asked: &Asked, words: &str| -> Vec<usize> {
            let all = listened_for("en", asked);
            all.iter().filter(|(_, way)| way.eq_ignore_ascii_case(words)).map(|(what, _)| *what).collect()
        };
        let no = asked(&["Yes", "No"], false);
        assert_eq!(whose(&no, "no"), [OPTION + 1]);
        let command = |name: &str| COMMANDS.iter().position(|c| *c == name).unwrap();
        let stop = asked(&["Stop everything", "Stop", "Go on"], false);
        assert_eq!(whose(&stop, "stop"), [command("stop")]);
        assert_eq!(whose(&stop, "the second one"), [OPTION + 1]);
        // "Send it" means something once there is an answer to send.
        assert!(whose(&no, "send it").is_empty());
        assert_eq!(whose(&asked(&["Yes", "No"], true), "send it"), [SEND]);
        for language in i18n::codes() {
            let Answering { nth, send } = answering(language);
            assert!(nth.len() == OPTIONS && nth.iter().all(|n| n.len() >= 2) && send.len() >= 2, "{language}");
            let mut all: Vec<String> = nth.iter().flatten().chain(send).map(|way| way.to_lowercase()).collect();
            all.sort();
            assert!(all.windows(2).all(|two| two[0] != two[1]), "{language}: the same words twice");
        }
    }

    #[test]
    fn an_answer_that_is_sent_by_voice_is_sent_once() {
        assert!(!sends());
        *SEND_SAID.lock().unwrap() = Some(Instant::now());
        assert!(sends() && !sends());
    }

    #[test]
    fn every_command_can_be_said_in_every_language() {
        for language in i18n::codes() {
            let all = &SAID[language];
            assert_eq!(all.len(), COMMANDS.len(), "{language}: a command nobody knows");
            let mut whose: HashMap<String, &str> = HashMap::new();
            for (i, command) in COMMANDS.iter().enumerate() {
                let some = phrases(language, i);
                assert!((2..=4).contains(&some.len()), "{language}: {command}: {some:?}");
                for phrase in some {
                    assert_eq!(phrase.trim(), phrase);
                    let other = whose.insert(phrase.to_lowercase(), command);
                    assert_eq!(other, None, "{language}: “{phrase}” is two commands");
                }
            }
            // Nor is one of the others two, or one that is shown; and "don't stop" is known everywhere.
            assert!(
                ALSO[language].keys().all(|name| name == "none" || COMMANDS.contains(&name.as_str())),
                "{language}"
            );
            assert!(ALSO[language]["none"].len() >= 8, "{language}: what is no command");
            for (what, phrase) in listened_for(language, &Asked::default()) {
                assert_eq!(phrase.trim(), phrase);
                let command = COMMANDS.get(what).copied().unwrap_or("none");
                let other = whose.insert(phrase.to_lowercase(), command);
                assert!(other.is_none() || other == Some(command), "{language}: “{phrase}” is {other:?} and {command}");
            }
        }
    }

    #[test]
    fn it_is_taken_offered_or_left() {
        use Verdict::*;
        assert_eq!(verdict(&[(4, 3.1), (0, -6.0)]), Heard(4));
        assert_eq!(verdict(&[(4, 0.0), (0, -1.5)]), Heard(4));
        // Two that sound alike are offered, not guessed between.
        assert_eq!(verdict(&[(4, 3.1), (0, 2.0), (7, -5.0)]), Unsure(vec![4, 0]));
        // Not quite any, but close to one: that one is offered.
        assert_eq!(verdict(&[(4, -1.2), (0, -7.0)]), Unsure(vec![4]));
        assert_eq!(verdict(&[(4, 1.0), (0, 0.9), (1, 0.8), (2, 0.7)]), Unsure(vec![4, 0, 1]), "three at most");
        assert_eq!(verdict(&[(4, -2.1), (0, -2.2)]), Unknown);
        assert_eq!(verdict(&[]), Unknown);
        assert_eq!(verdict(&[(OPTION + 1, 4.0), (0, 1.0)]), Heard(OPTION + 1), "an option of a question");
        // "Don't stop" is nearest, then it is no command; close behind one, that one is asked about.
        assert_eq!(verdict(&[(NONE, 5.0), (0, 2.0)]), Unknown);
        assert_eq!(verdict(&[(0, 5.0), (NONE, 4.2), (1, 3.0)]), Unsure(vec![0, 1]));
        assert_eq!(verdict(&[(0, 5.0), (NONE, 1.0)]), Heard(0));
    }

    #[test]
    fn half_a_file_never_looks_like_the_whole() {
        let dir = std::env::temp_dir().join(format!("nobi-half-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let (part, whole) = (dir.join("x.part"), dir.join("x"));
        let half = Half(Some(std::fs::File::create(&part).unwrap()), part.clone());
        drop(half);
        assert!(!part.exists() && !whole.exists());
        Half(Some(std::fs::File::create(&part).unwrap()), part.clone()).whole(&whole).unwrap();
        assert!(!part.exists() && whole.exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
