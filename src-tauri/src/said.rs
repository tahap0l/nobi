//! What scripts, jobs and agents say on the island: a line (`nobi notify`), a question (`nobi ask`), and a line
//! that fills up (`nobi progress`). The words themselves are the relay's (hook/src/say.rs).
//!
//! It comes over the same pipe as the agents' events, so from the user's own programs only, and is somebody else's
//! text all the same: an agent can say something here as well as a script can. So it stands under its sender's
//! name, there is never much of it, and an answer goes back to whoever asked and to nobody else. It allows nothing
//! in Nobi, touches no request, and no request waits for it.
//!
//! What stands there is kept here, in memory, and goes after ten minutes: a page that is loaded anew gets it back,
//! and nothing of it is written down.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{oneshot, SemaphorePermit};

use crate::island::WINDOW_LABEL;
use crate::pipe::{self, Conn};
use crate::{audit, brake, log, quiet, Shared};

/// What the relay says this is, in the place of a hook's event.
pub const EVENT: &str = "NobiSaid";

/// How long a line stays, and one that fills up without having moved.
const LASTS: Duration = Duration::from_secs(10 * 60);
/// How long a line that is full stays to be seen so.
const FULL: Duration = Duration::from_secs(3);
/// A question's time: as long as the relay takes one for (`MOST_PATIENCE` there).
const MOST_PATIENCE: Duration = Duration::from_secs(24 * 60 * 60);

/// What may be said in a minute: by one sender, and by all of them. A loop that has gone wild gets no further.
const A_MINUTE: Duration = Duration::from_secs(60);
const FROM_ONE: usize = 10;
const FROM_ALL: usize = 30;
/// What stands there at once: questions, which are turned away beyond that, and lines, of which the oldest go.
const MOST_QUESTIONS: usize = 8;
const MOST_LINES: usize = 20;
const MOST_FILLING: usize = 6;

/// The relay cuts to the same lengths and says so; whatever else comes over the pipe is cut here.
const MAX_NAME: usize = 40;
const MAX_TITLE: usize = 200;
const MAX_BODY: usize = 1_000;
const MOST_OPTIONS: usize = 9;
const MAX_OPTION: usize = 80;
/// What a user may write as an answer.
const MAX_ANSWER: usize = 4_000;

/// Lines that fill up move as often as their script likes; the page hears of it this often.
const NOT_SO_FAST: Duration = Duration::from_millis(100);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Notify,
    Ask,
    Progress,
}

/// One thing that stands on the island, as the page gets it (`Said` in src/core/said.ts).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Said {
    pub id: u64,
    pub kind: Kind,
    /// Who says it; "" where nobody can be named.
    pub from: String,
    /// The folder it was said in, by its name, where that tells anything.
    pub place: String,
    pub title: String,
    pub body: String,
    /// Since when, in ms since the epoch.
    pub at: u64,
    /// When a question's time is over.
    pub until: u64,
    pub options: Vec<String>,
    /// The answer may be written.
    pub text: bool,
    pub percent: f64,
    /// The processes above it, nearest first: the way to its window.
    pub parents: Vec<u32>,
}

/// The user's answer, in the words the relay gets it in.
#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Answer {
    Yes(bool),
    Option(usize),
    Text(String),
}

/// How a question ended.
#[derive(Debug, PartialEq)]
enum End {
    Answered(Answer),
    /// Put away without an answer.
    Closed,
    /// Nobi was paused over it.
    Paused,
}

struct Item {
    said: Said,
    over: Instant,
    /// Who waits for the answer.
    asks: Option<oneshot::Sender<End>>,
}

/// Everything that stands on the island, in the order it came.
#[derive(Default)]
struct Board {
    last: u64,
    all: Vec<Item>,
    /// Who said something new when, within the last minute.
    heard: VecDeque<(Instant, String)>,
}

static BOARD: Mutex<Board> = Mutex::new(Board { last: 0, all: Vec::new(), heard: VecDeque::new() });

fn board() -> MutexGuard<'static, Board> {
    BOARD.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Where something new has come to stand.
#[derive(Debug, PartialEq)]
enum Stands {
    /// Under this number, for so long.
    New(u64, Duration),
    /// A line there has moved.
    Moved(Duration),
    /// There was nothing to put there: the end of a line that is gone.
    Nothing,
}

impl Board {
    /// Whether this sender may say one more thing now; if so, it counts.
    fn may(&mut self, from: &str, now: Instant) -> bool {
        while self.heard.front().is_some_and(|(at, _)| now.duration_since(*at) >= A_MINUTE) {
            self.heard.pop_front();
        }
        let its = self.heard.iter().filter(|(_, who)| who == from).count();
        let may = self.heard.len() < FROM_ALL && its < FROM_ONE;
        if may {
            self.heard.push_back((now, from.to_string()));
        }
        may
    }

    /// Puts something there; None when it is too much. `within`: how long a question waits.
    fn put(
        &mut self,
        mut said: Said,
        within: Duration,
        asks: Option<oneshot::Sender<End>>,
        now: Instant,
    ) -> Option<Stands> {
        let lasts = match said.kind {
            Kind::Ask => within,
            Kind::Progress if said.percent >= 100.0 => FULL,
            _ => LASTS,
        };
        if said.kind == Kind::Progress {
            let same = |item: &&mut Item| {
                let there = &item.said;
                there.kind == Kind::Progress && there.from == said.from && there.title == said.title
            };
            if let Some(there) = self.all.iter_mut().find(same) {
                there.said.percent = said.percent;
                there.over = now + lasts;
                return Some(Stands::Moved(lasts));
            }
            if said.percent >= 100.0 {
                return Some(Stands::Nothing);
            }
        }
        let questions = self.all.iter().filter(|item| item.said.kind == Kind::Ask).count();
        if said.kind == Kind::Ask && questions >= MOST_QUESTIONS || !self.may(&said.from, now) {
            return None;
        }
        // The same line once more takes the place of the first.
        if said.kind == Kind::Notify {
            let key = |of: &Said| (of.kind, of.from.clone(), of.title.clone(), of.body.clone());
            self.all.retain(|item| key(&item.said) != key(&said));
        }
        let most = if said.kind == Kind::Notify { MOST_LINES } else { MOST_FILLING };
        if said.kind != Kind::Ask {
            let same_kind = |item: &Item| item.said.kind == said.kind;
            while self.all.iter().filter(|item| same_kind(item)).count() >= most {
                let oldest = self.all.iter().position(same_kind);
                oldest.map(|at| self.all.remove(at));
            }
        }
        self.last += 1;
        said.id = self.last;
        self.all.push(Item { said, over: now + lasts, asks });
        Some(Stands::New(self.last, lasts))
    }

    /// Hands a question its end, if that fits it; whether it did.
    fn end(&mut self, id: u64, end: End) -> bool {
        let Some(at) = self.all.iter().position(|item| item.said.id == id) else { return false };
        let said = &self.all[at].said;
        let fits = match &end {
            End::Closed | End::Paused => true,
            _ if said.kind != Kind::Ask => false,
            End::Answered(Answer::Yes(_)) => said.options.is_empty() && !said.text,
            End::Answered(Answer::Option(option)) => *option < said.options.len(),
            End::Answered(Answer::Text(text)) => said.text && !text.is_empty(),
        };
        if fits {
            let item = self.all.remove(at);
            if let Some(asks) = item.asks {
                let _ = asks.send(end);
            }
        }
        fits
    }

    /// Nobi is paused: whoever asks is told so, and nothing fills up that nobody moves any more.
    fn pause(&mut self) {
        let moves = |item: &Item| item.said.kind != Kind::Notify;
        let ends: Vec<u64> = self.all.iter().filter(|item| moves(item)).map(|item| item.said.id).collect();
        ends.into_iter().for_each(|id| {
            self.end(id, End::Paused);
        });
    }

    /// Takes it away, whatever it was; whether it was there.
    fn remove(&mut self, id: u64) -> bool {
        let before = self.all.len();
        self.all.retain(|item| item.said.id != id);
        self.all.len() < before
    }

    /// Takes away the lines whose time is over; whether there were any. A question is ended by whoever serves it.
    fn sweep(&mut self, now: Instant) -> bool {
        let before = self.all.len();
        self.all.retain(|item| item.said.kind == Kind::Ask || item.over > now);
        self.all.len() < before
    }
}

/// All of a text on one line. What hides something in it stays: the page marks it (src/ui/reveal.ts).
fn one_line(text: &str, most: usize) -> String {
    let words = text.split(|c: char| c.is_whitespace() || c.is_control()).filter(|word| !word.is_empty());
    words.collect::<Vec<_>>().join(" ").chars().take(most).collect()
}

fn lines(text: &str) -> String {
    let text = text.replace("\r\n", "\n");
    text.chars().filter(|c| !c.is_control() || *c == '\n').take(MAX_BODY).collect::<String>().trim_end().to_string()
}

/// Who says it. Nobody goes by Nobi's own name: it would look as if the island itself had said it.
fn sender(name: &str) -> String {
    let shown: String = name.chars().filter(|c| c.is_whitespace() || !crate::risk::is_hidden(*c)).collect();
    let name = one_line(&shown, MAX_NAME);
    let letters = |text: &str| text.chars().filter(|c| c.is_alphanumeric()).map(as_seen).collect::<String>();
    let is_ours =
        [name.as_str(), name.split(' ').next().unwrap_or_default()].map(letters).contains(&"nobi".to_string());
    if is_ours {
        String::new()
    } else {
        name
    }
}

/// The letter of Nobi's name that somebody takes this one for: the twins it has in other alphabets, here as they are
/// when small, and the same one with a sign on it or in another shape. Any other is itself.
fn as_seen(c: char) -> char {
    // The two that Turkish has are escapes: tests/languages.test.mjs takes a string with such a letter for something said.
    const TWINS: [(char, &str); 4] = [
        ('n', "ñńņňṅṇǹŉŋɲɴⁿηνոռп"),
        ('o', "0òóôõ\u{f6}øōŏőơǒǫọỏṓɵᴏοоօөӧᎾ०੦૦๐໐"),
        ('b', "8ḃḅḇƀɓɃʙᏏβвьƅъ"),
        ('i', "1lìíîïĩīĭį\u{131}ǐỉịɪɩιίϊіїӏлⅰ"),
    ];
    let code = c as u32;
    // Wide ones, circled ones, and those for formulas: 13 alphabets of 26 capital and 26 small letters.
    let plain = match code {
        0xFF21..=0xFF3A => code - 0xFF21,
        0xFF41..=0xFF5A => code - 0xFF41,
        0x24B6..=0x24CF => code - 0x24B6,
        0x24D0..=0x24E9 => code - 0x24D0,
        0x1D400..=0x1D6A3 => (code - 0x1D400) % 26,
        _ => u32::MAX,
    };
    if let Some(letter) = u8::try_from(plain).ok().filter(|at| *at < 26) {
        return char::from(b'a' + letter);
    }
    let small = c.to_lowercase().next().unwrap_or(c);
    TWINS.iter().find(|(_, twins)| twins.contains(small)).map_or(small, |(letter, _)| *letter)
}

/// The folder's name, but for a home folder or the root of a disk: a cron job is started there, and it says nothing.
fn place(cwd: &str) -> String {
    let path = std::path::Path::new(cwd);
    if path == crate::sys::home() || path.parent().is_none() {
        return String::new();
    }
    one_line(&pipe::folder_name(cwd), MAX_NAME)
}

/// What the relay's line says, and how long a question waits; None for what is none of these.
fn read(frame: &Value) -> Option<(Said, Duration, Option<bool>)> {
    let says = &frame["nobi_said"];
    let text = |key: &str| says[key].as_str().unwrap_or_default();
    let kind = match text("kind") {
        "notify" => Kind::Notify,
        "ask" => Kind::Ask,
        "progress" => Kind::Progress,
        _ => return None,
    };
    let title = one_line(text("title"), MAX_TITLE);
    if title.chars().all(crate::risk::is_hidden) {
        return None;
    }
    let options = says["options"].as_array().into_iter().flatten().filter_map(Value::as_str);
    let options: Vec<String> = options.map(|option| one_line(option, MAX_OPTION)).filter(|o| !o.is_empty()).collect();
    // The answer names an option by its place: one left out would make it another's.
    if options.len() > MOST_OPTIONS || options.len() != says["options"].as_array().map_or(0, Vec::len) {
        return None;
    }
    let within = Duration::from_secs(says["within"].as_u64().unwrap_or(LASTS.as_secs()));
    let within = within.clamp(Duration::from_secs(1), MOST_PATIENCE);
    let at = audit::now_ms();
    let said = Said {
        id: 0,
        kind,
        from: sender(text("from")),
        place: place(frame["cwd"].as_str().unwrap_or_default()),
        title,
        body: lines(text("body")),
        at,
        until: if kind == Kind::Ask { at + within.as_millis() as u64 } else { 0 },
        options: if kind == Kind::Ask { options } else { Vec::new() },
        text: kind == Kind::Ask && says["text"] == true,
        percent: says["percent"].as_f64().filter(|n| n.is_finite()).unwrap_or(0.0).clamp(0.0, 100.0),
        parents: pipe::parents_of(frame).into_iter().take(12).map(|(pid, _)| pid).collect(),
    };
    Some((said, within, says["sound"].as_bool()))
}

/// Serves the relay that said `EVENT`: puts it on the island and, for a question, waits for the user as long as the
/// relay stays. `permit`: its place among the connections, which a question gives back, as no request is to miss it.
pub(crate) async fn serve<C: Conn>(app: &AppHandle, pipe: &mut C, frame: &Value, permit: SemaphorePermit<'static>) {
    if let Some(word) = frame["nobi_word"].as_str() {
        // What a second start of Nobi does, asked for without one.
        if !crate::hotkeys::asked_by_command(app, &["nobi".into(), word.into()]) {
            crate::open_island(app);
        }
        pipe::deliver(pipe, &json!({ "taken": true })).await;
        return;
    }
    let Some((said, within, sound)) = read(frame) else { return };
    let (tx, rx) = oneshot::channel();
    let asks = (said.kind == Kind::Ask).then_some(tx);
    let is_question = asks.is_some();
    // Paused, Nobi is as good as closed, and whoever asks has to ask somewhere else. Looked up with the board in
    // hand: `paused` below ends what has come to stand there before.
    let took = {
        let mut board = board();
        if brake::paused() {
            Err("paused")
        } else {
            board.put(said, within, asks, Instant::now()).ok_or("too-many")
        }
    };
    let stands = match took {
        Ok(stands) => stands,
        Err(why) => {
            if why == "too-many" {
                too_much();
            }
            pipe::deliver(pipe, &json!({ "unavailable": why })).await;
            return;
        }
    };
    let is_heard = pipe::deliver(pipe, &json!({ "taken": true })).await;
    let id = match stands {
        Stands::Nothing => return,
        Stands::Moved(lasts) => {
            soon(app);
            return go_after(app, lasts);
        }
        Stands::New(id, lasts) => {
            announce(app, id, sound);
            if !is_question {
                return go_after(app, lasts);
            }
            id
        }
    };
    drop(permit);
    let end = tokio::select! {
        end = rx, if is_heard => end.ok(),
        () = tokio::time::sleep(within) => None,
        // The script was stopped, or whoever had it: nobody is to answer what nobody asks any more.
        () = pipe::hung_up(pipe) => {
            withdraw(app, id);
            return;
        }
    };
    let word = match end {
        Some(End::Answered(answer)) => json!({ "answer": answer }),
        Some(End::Closed) => json!({ "over": "closed" }),
        Some(End::Paused) => json!({ "unavailable": "paused" }),
        None => {
            withdraw(app, id);
            json!({ "over": "time" })
        }
    };
    pipe::deliver(pipe, &word).await;
}

fn withdraw(app: &AppHandle, id: u64) {
    if board().remove(id) {
        tell(app);
    }
}

/// A flood is worth a line in the log, once a minute, and nothing of what it said.
fn too_much() {
    static SAID: Mutex<Option<Instant>> = Mutex::new(None);
    let mut said = SAID.lock().unwrap_or_else(PoisonError::into_inner);
    if said.is_none_or(|at| at.elapsed() >= A_MINUTE) {
        *said = Some(Instant::now());
        log::line("too much was said at once: some of it was turned away");
    }
}

fn all() -> Vec<Said> {
    board().all.iter().map(|item| item.said.clone()).collect()
}

/// Tells the island what stands there now.
fn tell(app: &AppHandle) {
    let _ = app.emit_to(WINDOW_LABEL, "said", json!({ "all": all() }));
}

/// The same, a moment later and once for all that moves until then.
fn soon(app: &AppHandle) {
    static WAITS: AtomicBool = AtomicBool::new(false);
    if WAITS.swap(true, Ordering::Relaxed) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(NOT_SO_FAST).await;
        WAITS.store(false, Ordering::Relaxed);
        tell(&app);
    });
}

/// Something new: the island may open on it, unless it is quiet.
fn announce(app: &AppHandle, id: u64, sound: Option<bool>) {
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let settings = app.state::<Shared>().settings.lock().unwrap().clone();
        let quiet = quiet::reason(&settings);
        if quiet.is_none() {
            crate::cinema::make_way(&app);
        }
        let news = json!({ "id": id, "sound": sound, "quiet": quiet });
        let _ = app.emit_to(WINDOW_LABEL, "said", json!({ "all": all(), "news": news }));
    });
}

/// Looks once its time is over whether a line is to go: it may have moved since, or be gone.
fn go_after(app: &AppHandle, lasts: Duration) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(lasts + Duration::from_millis(50)).await;
        if board().sweep(Instant::now()) {
            tell(&app);
        }
    });
}

/// Nobi has just been paused (`brake::set_paused`).
pub fn paused(app: &AppHandle) {
    board().pause();
    tell(app);
}

/// What stands there, for a page that has just loaded.
#[tauri::command(async)]
pub fn said_now() -> Vec<Said> {
    all()
}

/// The user's answer to a question. False when it no longer waits, or that is no answer to it.
#[tauri::command(async)]
pub fn said_answer(app: AppHandle, id: u64, answer: Answer) -> bool {
    let answer = match answer {
        Answer::Text(text) => Answer::Text(text.trim().chars().take(MAX_ANSWER).collect()),
        other => other,
    };
    let fits = board().end(id, End::Answered(answer));
    if fits {
        tell(&app);
    }
    fits
}

/// The user puts something away: a line, or a question without an answer.
#[tauri::command(async)]
pub fn said_away(app: AppHandle, id: u64) {
    if board().end(id, End::Closed) {
        tell(&app);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn frame(kind: &str, from: &str, title: &str) -> Value {
        json!({ "cwd": "/srv/api", "nobi_said": { "kind": kind, "from": from, "title": title } })
    }

    fn said(kind: &str, from: &str, title: &str) -> Said {
        read(&frame(kind, from, title)).unwrap().0
    }

    /// Puts it there as `serve` does; its number, if it got one.
    fn put(board: &mut Board, said: Said, now: Instant) -> Option<Stands> {
        board.put(said, LASTS, None, now)
    }

    fn titles(board: &Board) -> Vec<String> {
        board.all.iter().map(|item| item.said.title.clone()).collect()
    }

    #[test]
    fn a_flood_ends_at_ten_a_minute_from_one_and_thirty_from_all() {
        let (mut board, start) = (Board::default(), Instant::now());
        let took = |board: &mut Board, from: &str, n: usize, now: Instant| {
            (0..n).filter(|i| put(board, said("notify", from, &format!("line {i}")), now).is_some()).count()
        };
        assert_eq!(took(&mut board, "loop.sh", 100, start), FROM_ONE);
        assert_eq!(took(&mut board, "b.sh", 100, start), FROM_ONE, "another one still gets through");
        let many = (0..100).filter(|i| took(&mut board, &format!("{i}.sh"), 1, start) == 1).count();
        assert_eq!(many, FROM_ALL - 2 * FROM_ONE, "names are cheap, so there is an end to all of them together");
        assert_eq!(board.all.len(), MOST_LINES);
        assert_eq!(took(&mut board, "loop.sh", 1, start + Duration::from_secs(59)), 0);
        assert_eq!(took(&mut board, "loop.sh", 100, start + A_MINUTE), FROM_ONE);
    }

    #[test]
    fn a_line_goes_after_ten_minutes_and_the_same_one_stands_there_once() {
        let (mut board, start) = (Board::default(), Instant::now());
        put(&mut board, said("notify", "backup.sh", "Backup done"), start);
        put(&mut board, said("notify", "ci", "Green"), start);
        put(&mut board, said("notify", "backup.sh", "Backup done"), start + Duration::from_secs(60));
        assert_eq!(titles(&board), ["Green", "Backup done"], "the later one, last");
        assert!(!board.sweep(start + LASTS - Duration::from_secs(1)));
        assert!(board.sweep(start + LASTS));
        assert_eq!(titles(&board), ["Backup done"]);
        assert!(board.sweep(start + LASTS + Duration::from_secs(60)) && board.all.is_empty());
    }

    #[test]
    fn a_line_that_fills_moves_where_it_stands_and_goes_once_it_is_full() {
        let (mut board, start) = (Board::default(), Instant::now());
        let at = |percent: f64| Said { percent, ..said("progress", "make", "Building") };
        assert_eq!(put(&mut board, at(0.0), start), Some(Stands::New(1, LASTS)));
        // However often it moves, it is one thing that was said.
        for percent in 1..100 {
            assert_eq!(put(&mut board, at(percent.into()), start), Some(Stands::Moved(LASTS)));
        }
        assert_eq!((board.all.len(), board.heard.len(), board.all[0].said.percent), (1, 1, 99.0));
        put(&mut board, Said { percent: 5.0, ..said("progress", "make", "Testing") }, start);
        assert_eq!(titles(&board), ["Building", "Testing"]);
        assert_eq!(put(&mut board, at(100.0), start), Some(Stands::Moved(FULL)));
        assert!(board.sweep(start + FULL));
        assert_eq!(titles(&board), ["Testing"]);
        // The end of what isn't there (any more) is no news: `trap 'nobi progress Building 100' EXIT`.
        assert_eq!(put(&mut board, at(100.0), start), Some(Stands::Nothing));
        assert_eq!(board.all.len(), 1);
    }

    #[test]
    fn eight_questions_wait_at_once_and_none_goes_for_a_ninth() {
        let (mut board, start) = (Board::default(), Instant::now());
        for i in 0..MOST_QUESTIONS {
            assert!(put(&mut board, said("ask", &format!("{i}.sh"), "Go on?"), start).is_some());
        }
        assert_eq!(put(&mut board, said("ask", "ninth.sh", "Go on?"), start), None);
        assert!(put(&mut board, said("notify", "ninth.sh", "A line"), start).is_some(), "a line still can");
        assert!(!board.sweep(start), "whoever serves a question ends it");
        board.remove(1);
        assert!(put(&mut board, said("ask", "ninth.sh", "Go on?"), start).is_some());
    }

    #[test]
    fn a_question_takes_only_an_answer_that_fits_it() {
        let start = Instant::now();
        let options = || vec!["Staging".to_string(), "Production".to_string()];
        let ask = |options: Vec<String>, text: bool| {
            let (mut board, (tx, rx)) = (Board::default(), oneshot::channel());
            let it = Said { options, text, ..said("ask", "deploy.sh", "Where to?") };
            assert_eq!(board.put(it, LASTS, Some(tx), start), Some(Stands::New(1, LASTS)));
            (board, rx)
        };
        let write = |text: &str| Answer::Text(text.into());
        for (options, text, good, bad) in [
            (vec![], false, Answer::Yes(false), vec![Answer::Option(0), write("yes")]),
            (options(), false, Answer::Option(1), vec![Answer::Option(2), Answer::Yes(true), write("Staging")]),
            (options(), true, write("neither"), vec![write(""), Answer::Yes(true)]),
            (vec![], true, write("v1.2"), vec![write(""), Answer::Option(0), Answer::Yes(true)]),
        ] {
            let (mut board, mut rx) = ask(options, text);
            for wrong in bad {
                assert!(!board.end(1, End::Answered(wrong.clone())), "{wrong:?}");
            }
            assert!(rx.try_recv().is_err(), "it still waits");
            assert!(board.end(1, End::Answered(good.clone())));
            assert_eq!(rx.try_recv().unwrap(), End::Answered(good.clone()));
            assert!(!board.end(1, End::Answered(good)) && board.all.is_empty(), "once");
        }
        let (mut board, mut rx) = ask(options(), true);
        assert!(board.end(1, End::Closed));
        assert_eq!(rx.try_recv().unwrap(), End::Closed);
    }

    #[test]
    fn a_pause_ends_what_waits_and_what_moves_and_leaves_what_was_said() {
        let (mut board, start) = (Board::default(), Instant::now());
        let (tx, mut rx) = oneshot::channel();
        board.put(said("ask", "deploy.sh", "Go on?"), LASTS, Some(tx), start);
        put(&mut board, said("progress", "make", "Building"), start);
        put(&mut board, said("notify", "ci", "Green"), start);
        board.pause();
        assert_eq!(rx.try_recv().unwrap(), End::Paused);
        assert_eq!(titles(&board), ["Green"]);
    }

    #[test]
    fn an_answer_goes_out_in_the_relay_s_words() {
        for (answer, word) in [
            (Answer::Yes(true), json!({ "yes": true })),
            (Answer::Option(1), json!({ "option": 1 })),
            (Answer::Text("v1".into()), json!({ "text": "v1" })),
        ] {
            assert_eq!(serde_json::to_value(&answer).unwrap(), word);
            assert_eq!(serde_json::from_value::<Answer>(word).unwrap(), answer);
        }
    }

    #[test]
    fn nobody_speaks_in_nobi_s_name() {
        for name in ["Nobi", " nobi ", "NOBI:", "N\u{200B}obi", "N-o-b-i", "Nobi Security", "\u{202E}"] {
            assert_eq!(sender(name), "", "{name:?}");
        }
        // The same to whoever reads it: Cyrillic, Greek, digits, another I, wide, for formulas, with a sign on it.
        let twins = ["N\u{43E}bi Security", "\u{39D}\u{39F}\u{392}\u{399}", "Nob\u{456}", "Nob\u{131}", "NOB\u{130}"];
        for name in twins.into_iter().chain(["N0b1", "NOBl", "Nöbi", "Ｎｏｂｉ", "𝐍𝐨𝐛𝐢 alert", "𝓝𝓸𝓫𝓲", "Ⓝⓞⓑⓘ"])
        {
            assert_eq!(sender(name), "", "{name:?}");
        }
        for name in ["nobi.sh", "deploy.sh", "Claude Code", "Nobita", "işe yarar.sh", "定时任务", "Новини", "Noble"]
        {
            assert_eq!(sender(name), name);
        }
        assert_eq!(sender("a\u{202E}b\n c"), "ab c");
        assert_eq!(sender(&"x".repeat(90)).len(), MAX_NAME);
    }

    #[test]
    fn a_line_from_the_pipe_is_cut_and_cleaned_whoever_sent_it() {
        let long = "ü".repeat(5_000);
        let frame = json!({
            "cwd": "/srv/api", "nobi_parents": [{ "pid": 7, "name": "bash" }],
            "nobi_said": {
                "kind": "ask", "from": "x", "title": format!("a\nb\u{7} {long}"), "body": format!("1\r\n2\u{1b}{long}"),
                "options": ["A", format!("B {long}")], "text": true, "within": 999_999_999, "percent": 1e300,
            },
        });
        let (said, within, sound) = read(&frame).unwrap();
        assert!(said.title.starts_with("a b ü") && said.title.chars().count() == MAX_TITLE);
        assert!(said.body.starts_with("1\n2ü") && said.body.chars().count() == MAX_BODY);
        assert_eq!((said.options[0].as_str(), said.options[1].chars().count()), ("A", MAX_OPTION));
        assert_eq!((within, sound, said.percent), (MOST_PATIENCE, None, 100.0));
        assert_eq!((said.place.as_str(), said.parents.as_slice()), ("api", &[7][..]));
        assert!(said.until > said.at);
        let none = |change: Value| {
            let mut says = json!({ "kind": "ask", "title": "x" });
            says.as_object_mut().unwrap().extend(change.as_object().unwrap().clone());
            read(&json!({ "nobi_said": says })).is_none()
        };
        assert!(
            none(json!({ "kind": "shout" })) && none(json!({ "title": " \u{200B} " })) && none(json!({ "title": 4 }))
        );
        assert!(none(json!({ "options": ["a", 1] })) && none(json!({ "options": ["a", "\n"] })));
        assert!(none(json!({ "options": vec!["a"; MOST_OPTIONS + 1] })) && read(&json!({})).is_none());
        assert_eq!(place(&crate::sys::home().to_string_lossy()), "", "where a cron job is started");
        assert_eq!((place("/"), place("")), (String::new(), String::new()));
    }
}
