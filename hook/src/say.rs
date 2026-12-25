//! What a script, a job or an agent says on the island: `nobi notify`, `nobi ask` and `nobi progress`.
//!
//! People write these words into scripts that outlive any version of Nobi. What they are called, what they print
//! and how they end (`YES` to `WRONG_USE`) therefore stays as it is, and only new ones may be added. For the same
//! reason nothing that isn't understood ends with 0: `if nobi ask …` would take that for a yes.
//!
//! The app shows it under the sender's name (`sender.rs`) and keeps the limits (`src-tauri/src/said.rs`). A question
//! holds its connection until it is answered, so a script that is stopped takes its question with it.
//!
//! Under the name `nobi` this program also passes on what the app itself does on `nobi toggle` (`BY_COMMAND` in
//! src-tauri/src/hotkeys.rs).

use std::io::{Read, Write};
use std::path::Path;
use std::sync::{mpsc, OnceLock};
use std::time::Duration;

use serde_json::{json, Value};

use crate::{clean_name, os, sender};

/// The answer was yes, an answer was picked or written, or what was said is on the island.
pub const YES: i32 = 0;
/// The answer was no, or the user put the question away.
pub const NO: i32 = 1;
/// Nobody saw it: Nobi is closed or paused, or there was too much at once.
pub const NOT_THERE: i32 = 2;
/// Nobody answered in time.
pub const TIME_OVER: i32 = 3;
/// Not understood; as in sysexits.h.
pub const WRONG_USE: i32 = 64;

/// What the relay says this is, in the place of a hook's event.
const EVENT: &str = "NobiSaid";
/// How long the app may take to say that it has it. It is on this computer, and may be busy.
const FIRST_WORD: Duration = Duration::from_secs(3);
/// How long after a question's time the app may still say that it is over, before that is taken for granted.
const GRACE: Duration = Duration::from_secs(5);
/// How long a question stands where nobody says, as long as a notice does (`LASTS` in src-tauri/src/said.rs).
pub const PATIENCE: Duration = Duration::from_secs(10 * 60);
pub const MOST_PATIENCE: Duration = Duration::from_secs(24 * 60 * 60);

/// The app has the same limits: these are here so that whoever writes the script hears of them.
pub const MOST_OPTIONS: usize = 9;
pub const MAX_OPTION: usize = 80;
pub const MAX_TITLE: usize = 200;
pub const MAX_BODY: usize = 1_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Notify,
    Ask,
    Progress,
}

/// One thing to say.
#[derive(Debug, Clone, PartialEq)]
pub struct Says {
    pub kind: Kind,
    /// The sender's name as given; empty: whoever `sender.rs` finds.
    pub from: String,
    pub title: String,
    pub body: String,
    /// The answers to pick from. With none, and no `text`, it is a yes or no question.
    pub options: Vec<String>,
    /// The answer may be written.
    pub text: bool,
    /// With a sound or without; not said: as Nobi does it.
    pub sound: Option<bool>,
    pub within: Duration,
    /// 0 to 100.
    pub percent: f64,
}

impl Says {
    pub fn new(kind: Kind, title: &str, body: &str) -> Says {
        let (title, body) = fit(title, body);
        let (from, options) = (String::new(), Vec::new());
        Says { kind, from, title, body, options, text: false, sound: None, within: PATIENCE, percent: 0.0 }
    }

    /// Whether there is nothing to see in its title.
    pub fn is_empty(&self) -> bool {
        clean_name(&self.title, 1).is_empty()
    }

    /// The line the app is sent.
    pub fn frame(&self) -> String {
        let above = os::ancestors(12).into_iter().map(|(pid, name)| json!({ "pid": pid, "name": name }));
        let cwd = std::env::current_dir().map(|dir| dir.to_string_lossy().into_owned()).unwrap_or_default();
        let above = above.collect::<Vec<_>>();
        let says = json!({ "hook_event_name": EVENT, "cwd": cwd, "nobi_parents": above, "nobi_said": self.told() });
        format!("{says}\n")
    }

    /// What is said, and by whom.
    pub fn told(&self) -> Value {
        let kind = match self.kind {
            Kind::Notify => "notify",
            Kind::Ask => "ask",
            Kind::Progress => "progress",
        };
        let from = if self.from.is_empty() { sender::name() } else { self.from.clone() };
        let options: Vec<String> = self.options.iter().map(|option| one_line(option)).collect();
        json!({
            "kind": kind, "from": from, "title": self.title, "body": self.body, "options": options,
            "text": self.text, "sound": self.sound, "within": self.within.as_secs(), "percent": self.percent,
        })
    }

    /// A question that was `told`, held to the same measures as one from the command line. Whatever else stands there
    /// is left: anybody can start `nobi hold` and hand it something.
    pub fn question(told: &Value) -> Option<Says> {
        let text = |key: &str| told[key].as_str().unwrap_or_default();
        let mut says = Says::new(Kind::Ask, text("title"), text("body"));
        says.from = clean_name(text("from"), sender::MAX_NAME);
        says.options =
            told["options"].as_array()?.iter().map(|one| one.as_str().map(String::from)).collect::<Option<_>>()?;
        says.text = told["text"] == true;
        says.sound = told["sound"].as_bool();
        says.within = Duration::from_secs(told["within"].as_u64()?).clamp(Duration::from_secs(1), MOST_PATIENCE);
        (text("kind") == "ask" && !says.is_empty() && options(&says.options).is_ok()).then_some(says)
    }
}

/// What came of it.
#[derive(Debug, Clone, PartialEq)]
pub enum Came {
    /// It is on the island.
    Sent,
    Yes,
    No,
    /// One of the options, as the script wrote it.
    Picked(String),
    Wrote(String),
    /// The user put the question away.
    Closed,
    TimeOver,
    NotThere(Why),
}

/// Why nobody saw it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Why {
    NotRunning,
    Paused,
    TooMany,
}

impl Came {
    pub fn code(&self) -> i32 {
        match self {
            Came::Sent | Came::Yes | Came::Picked(_) | Came::Wrote(_) => YES,
            Came::No | Came::Closed => NO,
            Came::NotThere(_) => NOT_THERE,
            Came::TimeOver => TIME_OVER,
        }
    }

    /// For `--json`. These words are part of the interface too, whatever language Nobi speaks.
    fn json(&self) -> Value {
        match self {
            Came::Sent => json!({ "status": "sent" }),
            Came::Yes => json!({ "status": "answered", "answer": "yes" }),
            Came::No => json!({ "status": "answered", "answer": "no" }),
            Came::Picked(text) | Came::Wrote(text) => json!({ "status": "answered", "answer": text }),
            Came::Closed => json!({ "status": "closed" }),
            Came::TimeOver => json!({ "status": "timeout" }),
            Came::NotThere(why) => {
                let reason = match why {
                    Why::NotRunning => "not-running",
                    Why::Paused => "paused",
                    Why::TooMany => "too-many",
                };
                json!({ "status": "unavailable", "reason": reason })
            }
        }
    }
}

/// The lines of the app about `frame`, on a connection that is theirs: it ends with this program.
fn lines(frame: String) -> mpsc::Receiver<String> {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        if let Some(pipe) = os::connect() {
            crate::converse(pipe, &frame, |line| tx.send(line).is_ok());
        }
    });
    rx
}

/// Says it, and waits for the answer to a question.
pub fn say(says: &Says) -> Came {
    hear(&lines(says.frame()), says, |_| {})
}

/// What the app's lines come to. `waits` is called now and then while a question is out.
pub fn hear(lines: &mpsc::Receiver<String>, says: &Says, mut waits: impl FnMut(Duration)) -> Came {
    let read = |line: String| serde_json::from_str::<Value>(&line).unwrap_or_default();
    // An app that hangs up without a word is an older one, or one that is just closing.
    let Ok(first) = lines.recv_timeout(FIRST_WORD).map(read) else { return Came::NotThere(Why::NotRunning) };
    if let Some(came) = not_there(&first) {
        return came;
    }
    if first["taken"] != true {
        return Came::NotThere(Why::NotRunning);
    }
    if says.kind != Kind::Ask {
        return Came::Sent;
    }
    let started = std::time::Instant::now();
    loop {
        let left = (says.within + GRACE).saturating_sub(started.elapsed());
        if left.is_zero() {
            return Came::TimeOver;
        }
        match lines.recv_timeout(left.min(NOW_AND_THEN)).map(read) {
            Ok(line) => {
                if let Some(came) = answer(&line, says) {
                    return came;
                }
            }
            Err(mpsc::RecvTimeoutError::Timeout) => waits(started.elapsed()),
            // Nobi was closed over it.
            Err(mpsc::RecvTimeoutError::Disconnected) => return Came::NotThere(Why::NotRunning),
        }
    }
}

const NOW_AND_THEN: Duration = Duration::from_secs(20);

/// Nobody is to see it, if this line of the app's says so.
fn not_there(line: &Value) -> Option<Came> {
    Some(Came::NotThere(if line["unavailable"].as_str()? == "paused" { Why::Paused } else { Why::TooMany }))
}

/// The end of a question in a line of the app's, if there is one that fits it.
fn answer(line: &Value, says: &Says) -> Option<Came> {
    // The user has paused Nobi over it.
    if let Some(came) = not_there(line) {
        return Some(came);
    }
    match line["over"].as_str() {
        Some("time") => return Some(Came::TimeOver),
        Some(_) => return Some(Came::Closed),
        None => {}
    }
    let answer = &line["answer"];
    if let Some(yes) = answer["yes"].as_bool() {
        return Some(if yes { Came::Yes } else { Came::No });
    }
    // By its number: what is printed is the very word the script knows, whatever the island made of it.
    if let Some(at) = answer["option"].as_u64() {
        return says.options.get(usize::try_from(at).ok()?).cloned().map(Came::Picked);
    }
    answer["text"].as_str().map(|text| Came::Wrote(text.to_string()))
}

/// A line of text for the title and the rest for the body. A title that is too long isn't lost: it goes to the
/// front of the body whole.
fn fit(title: &str, body: &str) -> (String, String) {
    let (whole, body) = (one_line(title), lines_of(body));
    if whole.chars().count() <= MAX_TITLE {
        return (whole, cut(&body, MAX_BODY));
    }
    let all = if body.is_empty() { whole.clone() } else { format!("{whole}\n\n{body}") };
    (cut(&whole, MAX_TITLE), cut(&all, MAX_BODY))
}

/// The start of a text, with a sign that there was more.
fn cut(text: &str, most: usize) -> String {
    if text.chars().count() <= most {
        return text.to_string();
    }
    let kept: String = text.chars().take(most - 1).collect();
    format!("{}…", kept.trim_end())
}

/// All of a text on one line. What hides something or turns the text around stays in it: the island shows that it is
/// there (src/ui/reveal.ts), and a script that was given somebody else's words may not know of it.
fn one_line(text: &str) -> String {
    let text = without_colours(text);
    let words = text.split(|c: char| c.is_whitespace() || c.is_control()).filter(|word| !word.is_empty());
    words.collect::<Vec<_>>().join(" ")
}

/// The same with its lines, never two empty ones in a row.
fn lines_of(text: &str) -> String {
    let mut out = String::new();
    let mut empty = false;
    for line in without_colours(text).lines() {
        let line = line.replace('\t', " ").replace(char::is_control, "");
        let line = line.trim_end();
        if line.is_empty() {
            empty = !out.is_empty();
            continue;
        }
        if !out.is_empty() {
            out.push_str(if empty { "\n\n" } else { "\n" });
        }
        empty = false;
        out.push_str(line);
    }
    out
}

/// Without what a terminal takes for colours and the like, as a program's output is full of it.
fn without_colours(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = rest.find('\u{1b}') {
        out.push_str(&rest[..at]);
        let code = &rest[at + 1..];
        let end = match code.chars().next() {
            // `ESC [ 31 m`: up to its letter.
            Some('[') => code[1..].find(|c: char| ('@'..='~').contains(&c)).map(|end| end + 2),
            // `ESC ] 8 ; ; address BEL`, or with `ESC \` at the end.
            Some(']') => code.find('\u{7}').map(|end| end + 1).or_else(|| code.find("\u{1b}\\").map(|end| end + 2)),
            // `ESC ( B`, which `tput sgr0` ends with: whatever stands between is part of it.
            Some(' '..='/') => code.find(|c: char| !(' '..='/').contains(&c)).map(|end| end + 1),
            Some(other) => Some(other.len_utf8()),
            None => None,
        };
        rest = end.and_then(|end| code.get(end..)).unwrap_or_default();
    }
    out + rest
}

/// What the words on the command line ask for.
#[derive(Debug, PartialEq)]
enum Asks {
    Say {
        says: Says,
        json: bool,
        /// The body is on the standard input.
        reads: bool,
    },
    Mcp {
        from: String,
    },
    /// What the server above starts for each question.
    Hold,
    /// Something the app itself does, "" to open the island.
    Island(String),
    Help,
    Version,
    Wrong(String),
}

/// What a second start of the app does, by the same words (`BY_COMMAND` in src-tauri/src/hotkeys.rs). "" opens the
/// island.
const ISLAND: [&str; 8] = ["", "toggle", "launch", "deny", "stop", "assistant", "look", "mascot"];

/// The words of the command line. `strict`: called by the name `nobi`, where every word is somebody's; as
/// `nobi-hook` it is started by the agents, whose words are known in `main`.
fn asks(words: &[String], strict: bool) -> Option<Asks> {
    let first = words.first().map_or("", String::as_str);
    let rest = words.get(1..).unwrap_or_default();
    let kind = match first {
        "notify" => Kind::Notify,
        "ask" => Kind::Ask,
        "progress" => Kind::Progress,
        "mcp" => {
            return Some(match rest {
                [] => Asks::Mcp { from: String::new() },
                [option, name] if option == "--from" => Asks::Mcp { from: name.clone() },
                _ if rest.iter().any(|word| is_help(word)) => Asks::Help,
                _ => Asks::Wrong(pick("nobi mcp: takes nothing but --from", "nobi mcp: yalnız --from alır").into()),
            })
        }
        crate::mcp::HOLD if rest.is_empty() => return Some(Asks::Hold),
        "help" | "--help" | "-h" => return Some(Asks::Help),
        "--version" | "-V" => return Some(Asks::Version),
        _ if !strict => return None,
        word if ISLAND.contains(&word) && rest.is_empty() => return Some(Asks::Island(word.into())),
        word => return Some(Asks::Wrong(fill("nobi: there is no {}", "nobi: {} diye bir şey yok", word))),
    };
    Some(said(kind, rest).unwrap_or_else(|wrong| match wrong {
        Some(why) => Asks::Wrong(format!("nobi {first}: {why}")),
        None => Asks::Help,
    }))
}

fn is_help(word: &str) -> bool {
    word == "--help" || word == "-h"
}

/// Whether a word is meant as an option. Text may begin with a dash, too: `- done`, `-5 °C`.
fn is_option(word: &str) -> bool {
    let name = word.strip_prefix("--").or_else(|| word.strip_prefix('-')).unwrap_or_default();
    name.starts_with(|c: char| c.is_ascii_alphabetic())
}

/// Reads what is to be said. What is wrong with it is told in the user's language; None: they want the help.
fn said(kind: Kind, words: &[String]) -> Result<Asks, Option<String>> {
    let wrong = |en: &'static str, tr: &'static str| Err(Some(pick(en, tr).to_string()));
    let mut says = Says::new(kind, "", "");
    let (mut json, mut text) = (false, Vec::new());
    let mut words = words.iter().map(String::as_str);
    while let Some(word) = words.next() {
        if word == "--" {
            text.extend(words.by_ref());
            break;
        }
        if !is_option(word) {
            text.push(word);
            continue;
        }
        let (name, joined) = word.split_once('=').map_or((word, None), |(name, value)| (name, Some(value)));
        let mut value = || {
            let value = joined.or_else(|| words.next());
            value.ok_or_else(|| Some(fill("{} needs a value", "{} bir değer ister", name)))
        };
        match (name, kind) {
            ("--help" | "-h", _) => return Err(None),
            ("--from", _) => says.from = clean_name(value()?, sender::MAX_NAME),
            ("--option", Kind::Ask) => says.options.push(value()?.to_string()),
            ("--timeout", Kind::Ask) => match time(value()?) {
                Some(within) => says.within = within,
                None => {
                    return wrong(
                        "--timeout takes a time like 90s, 5m or 2h",
                        "--timeout 90s, 5m, 2h gibi bir süre alır",
                    )
                }
            },
            _ if joined.is_some() => return Err(Some(fill("{} takes no value", "{} değer almaz", name))),
            ("--text", Kind::Ask) => says.text = true,
            ("--sound", Kind::Ask | Kind::Notify) => says.sound = Some(true),
            ("--quiet", Kind::Ask | Kind::Notify) => says.sound = Some(false),
            ("--json", _) => json = true,
            ("--option" | "--timeout" | "--text", _) => {
                return Err(Some(fill("{} goes with ask", "{} yalnız ask ile kullanılır", name)));
            }
            _ => return Err(Some(fill("there is no {}", "{} diye bir seçenek yok", name))),
        }
    }
    let (title, second) = match text[..] {
        [title] => (title, ""),
        [title, second] => (title, second),
        [] => return wrong("there is no text", "metin yok"),
        _ => return wrong("too many words: put the text in quotes", "fazla sözcük var: metni tırnak içine al"),
    };
    let reads = second == "-" && kind != Kind::Progress;
    if kind == Kind::Progress {
        says.percent = match percent(second) {
            Some(percent) => percent,
            None => return wrong("needs a number from 0 to 100", "0 ile 100 arasında bir sayı ister"),
        };
    }
    let body = if reads || kind == Kind::Progress { "" } else { second };
    (says.title, says.body) = fit(title, body);
    if says.is_empty() || title == "-" {
        return wrong("there is no text", "metin yok");
    }
    options(&says.options).map_err(Some)?;
    Ok(Asks::Say { says, json, reads })
}

/// Whether these can stand on the island as they are, each to be told from the others.
pub fn options(all: &[String]) -> Result<(), String> {
    if all.len() > MOST_OPTIONS {
        return Err(pick("at most 9 options", "en çok 9 seçenek olabilir").into());
    }
    let shown: Vec<String> = all.iter().map(|option| clean_name(option, usize::MAX)).collect();
    if shown.iter().any(String::is_empty) {
        return Err(pick("an option is empty", "seçeneklerden biri boş").into());
    }
    if all.iter().any(|option| one_line(option).chars().count() > MAX_OPTION) {
        return Err(pick("an option has at most 80 characters", "bir seçenek en çok 80 karakter olabilir").into());
    }
    match shown.iter().enumerate().find(|(at, option)| shown[..*at].contains(option)) {
        Some((_, option)) => Err(fill("{} is there twice", "{} iki kez yazılmış", option)),
        None => Ok(()),
    }
}

/// `90`, `90s`, `5m`, `2h`: between a second and a day.
fn time(text: &str) -> Option<Duration> {
    let (number, unit) = text.split_at(text.find(|c: char| !c.is_ascii_digit()).unwrap_or(text.len()));
    let unit = match unit {
        "" | "s" => 1,
        "m" => 60,
        "h" => 60 * 60,
        _ => return None,
    };
    let time = Duration::from_secs(number.parse::<u64>().ok()?.checked_mul(unit)?);
    (time >= Duration::from_secs(1) && time <= MOST_PATIENCE).then_some(time)
}

/// `40`, `40%`, `%40` as one writes it in Turkish, `33.3`.
fn percent(text: &str) -> Option<f64> {
    let text = text.strip_suffix('%').or_else(|| text.strip_prefix('%')).unwrap_or(text);
    let number = text.parse::<f64>().ok()?;
    (0.0..=100.0).contains(&number).then_some(number)
}

/// Whether the app speaks Turkish. The other languages read English here, as command lines mostly do.
fn turkish() -> bool {
    static TURKISH: OnceLock<bool> = OnceLock::new();
    *TURKISH.get_or_init(|| !cfg!(test) && crate::app_lang().as_deref() == Some(b"tr"))
}

pub fn pick(en: &'static str, tr: &'static str) -> &'static str {
    if turkish() {
        tr
    } else {
        en
    }
}

fn fill(en: &'static str, tr: &'static str, what: &str) -> String {
    pick(en, tr).replace("{}", &clean_name(what, MAX_OPTION))
}

const HELP: &str = "\
Nobi from the command line

  nobi notify TITLE [BODY]      puts a line on the island
  nobi ask QUESTION [BODY]      asks, and waits for the answer
  nobi progress TITLE PERCENT   a line that fills up, and goes at 100
  nobi mcp                      notify and ask for agents, as an MCP server

ask, without these a yes or no question
  --option TEXT   an answer to pick, up to nine; the one picked is printed
  --text          an answer to write, which is printed
  --timeout TIME  how long to wait: 90s, 5m, 2h; otherwise 10m

all of them
  --from NAME     who says it; otherwise the script's name
  --sound         with a sound, --quiet without
  --json          prints what came of it as JSON
  BODY as -       reads it from the standard input

exit code: 0 yes, 1 no, 2 Nobi isn't there, 3 time ran out, 64 wrong use

  nobi toggle, launch, deny, stop, assistant, look, mascot   the island's shortcuts
";

const YARDIM: &str = "\
Komut satırından Nobi

  nobi notify BAŞLIK [METİN]    adaya bir satır yazar
  nobi ask SORU [METİN]         sorar ve yanıtı bekler
  nobi progress BAŞLIK YÜZDE    dolan bir satır, 100'de gider
  nobi mcp                      ajanlar için notify ve ask, MCP sunucusu olarak

ask, bunlar yoksa evet-hayır sorusudur
  --option METİN  seçilecek bir yanıt, en çok dokuz; seçilen yazdırılır
  --text          yazılacak bir yanıt; yazılan yazdırılır
  --timeout SÜRE  ne kadar bekleneceği: 90s, 5m, 2h; yoksa 10m

hepsi
  --from AD       kimin söylediği; yoksa betiğin adı
  --sound         sesli, --quiet sessiz
  --json          sonucu JSON olarak yazdırır
  METİN yerine -  standart girdiden okur

çıkış kodu: 0 evet, 1 hayır, 2 Nobi yok, 3 süre doldu, 64 yanlış kullanım

  nobi toggle, launch, deny, stop, assistant, look, mascot   adanın kısayolları
";

/// Whether this program was called by its short name.
fn by_short_name(called: Option<&std::ffi::OsStr>) -> bool {
    let name = called.map(Path::new).and_then(Path::file_stem).and_then(|name| name.to_str());
    name.is_some_and(|name| name.eq_ignore_ascii_case("nobi"))
}

/// Does what the command line asks for, if it is one of these words, and returns how it ends.
pub fn run(called: Option<&std::ffi::OsStr>, words: &[String]) -> Option<i32> {
    let code = match asks(words, by_short_name(called))? {
        Asks::Say { mut says, json, reads } => {
            if reads {
                says.body = cut(&lines_of(&input(&mut std::io::stdin().lock())), MAX_BODY);
            }
            let came = say(&says);
            report(&came, &says, json);
            came.code()
        }
        Asks::Mcp { from } => {
            crate::mcp::serve(&from);
            YES
        }
        Asks::Hold => {
            crate::mcp::hold_one();
            YES
        }
        Asks::Island(word) => {
            let line = format!("{}\n", json!({ "hook_event_name": EVENT, "nobi_word": word }));
            match hear(&lines(line), &Says::new(Kind::Notify, "", ""), |_| {}) {
                Came::Sent => YES,
                _ => {
                    eprintln!("nobi: {}", why(Why::NotRunning));
                    NOT_THERE
                }
            }
        }
        Asks::Help => {
            print(pick(HELP, YARDIM));
            YES
        }
        Asks::Version => {
            print(concat!("nobi ", env!("CARGO_PKG_VERSION"), "\n"));
            YES
        }
        Asks::Wrong(what) => {
            eprintln!("{what}\n{}", pick("see nobi --help", "bak: nobi --help"));
            WRONG_USE
        }
    };
    Some(code)
}

/// The body from the standard input, to its end: whoever writes it isn't to be cut off, only what is kept is.
fn input(from: &mut impl Read) -> String {
    let mut kept = Vec::new();
    // Four bytes at most for a character, and room for what doesn't show.
    let _ = from.take(16 * MAX_BODY as u64).read_to_end(&mut kept);
    let _ = std::io::copy(from, &mut std::io::sink());
    String::from_utf8_lossy(&kept).into_owned()
}

/// Tells the script what came of it. A yes and a no are in the exit code; printing them as well would only leave
/// a word in the mail of a cron job.
fn report(came: &Came, says: &Says, json: bool) {
    if json {
        return print(&format!("{}\n", came.json()));
    }
    match came {
        Came::Picked(text) | Came::Wrote(text) => print(&format!("{text}\n")),
        Came::TimeOver => {
            eprintln!("nobi: {}", fill("no answer within {}", "{} içinde yanıt gelmedi", &span(says.within)))
        }
        Came::NotThere(reason) => eprintln!("nobi: {}", why(*reason)),
        Came::Sent | Came::Yes | Came::No | Came::Closed => {}
    }
}

fn why(why: Why) -> &'static str {
    match why {
        Why::NotRunning => pick("Nobi isn't running", "Nobi çalışmıyor"),
        Why::Paused => pick("Nobi is paused", "Nobi duraklatılmış"),
        Why::TooMany => {
            pick("too much at once, try again in a minute", "bir anda çok fazla, bir dakika sonra yeniden dene")
        }
    }
}

/// A time the way `--timeout` takes it.
pub fn span(time: Duration) -> String {
    let seconds = time.as_secs();
    match seconds {
        _ if seconds.is_multiple_of(3600) => format!("{}h", seconds / 3600),
        _ if seconds.is_multiple_of(60) => format!("{}m", seconds / 60),
        _ => format!("{seconds}s"),
    }
}

/// Nobody may be reading any more (`nobi ask … | head -0`): no reason to end in any other way.
fn print(text: &str) {
    let mut out = std::io::stdout().lock();
    let _ = out.write_all(text.as_bytes()).and_then(|()| out.flush());
}

#[cfg(test)]
mod tests {
    use super::*;

    fn words(line: &[&str]) -> Vec<String> {
        line.iter().map(|word| word.to_string()).collect()
    }

    fn says(line: &[&str]) -> Says {
        match asks(&words(line), true) {
            Some(Asks::Say { says, .. }) => says,
            other => panic!("{line:?}: {other:?}"),
        }
    }

    fn wrong(line: &[&str]) -> String {
        match asks(&words(line), true) {
            Some(Asks::Wrong(why)) => why,
            other => panic!("{line:?}: {other:?}"),
        }
    }

    #[test]
    fn a_line_and_a_question_are_said_in_two_words() {
        let line = says(&["notify", "Deploy done"]);
        assert_eq!((line.kind, line.title.as_str(), line.body.as_str()), (Kind::Notify, "Deploy done", ""));
        assert_eq!((line.sound, line.within), (None, Duration::from_secs(600)));
        let question = says(&["ask", "Migrate production?", "12 tables, about a minute"]);
        assert_eq!((question.kind, question.body.as_str()), (Kind::Ask, "12 tables, about a minute"));
        assert!(question.options.is_empty() && !question.text, "a yes or no question");
    }

    #[test]
    fn options_stand_before_or_behind_the_text_and_take_their_value_either_way() {
        let before = says(&["ask", "--option", "Staging", "--option=Production", "--from", "CI", "Where to?"]);
        let behind = says(&["ask", "Where to?", "--from=CI", "--option", "Staging", "--option", "Production"]);
        assert_eq!(before, behind);
        assert_eq!((before.options.as_slice(), before.from.as_str()), (&words(&["Staging", "Production"])[..], "CI"));
        let odd = says(&["ask", "Which flag?", "--option", "--force", "--option", "--dry-run", "--text"]);
        assert_eq!(
            (odd.options, odd.text),
            (words(&["--force", "--dry-run"]), true),
            "a value may look like an option"
        );
        // The last word counts, so that a script can overrule what an alias says.
        assert_eq!(says(&["notify", "x", "--sound", "--quiet"]).sound, Some(false));
        let Some(Asks::Say { json, reads, .. }) = asks(&words(&["notify", "x", "-", "--json"]), true) else { panic!() };
        assert!(json && reads);
    }

    #[test]
    fn text_may_begin_with_a_dash() {
        assert_eq!(says(&["notify", "- done"]).title, "- done");
        assert_eq!(says(&["notify", "-5 °C tonight"]).title, "-5 °C tonight");
        assert_eq!(says(&["notify", "--", "--force was used", "-x"]).title, "--force was used");
        assert_eq!(says(&["notify", "--from", "x", "--", "--from"]).title, "--from");
    }

    #[test]
    fn whatever_is_not_understood_is_said_and_never_taken_for_a_yes() {
        for (line, why) in [
            (&["ask"][..], "nobi ask: there is no text"),
            (&["ask", "  \u{200B} "], "nobi ask: there is no text"),
            (&["notify", "-"], "nobi notify: there is no text"),
            (&["ask", "Migrate", "production", "now?"], "nobi ask: too many words: put the text in quotes"),
            (&["ask", "x", "--opton", "A"], "nobi ask: there is no --opton"),
            (&["ask", "x", "-q"], "nobi ask: there is no -q"),
            (&["ask", "x", "--option"], "nobi ask: --option needs a value"),
            (&["ask", "x", "--text=yes"], "nobi ask: --text takes no value"),
            (&["ask", "x", "--option", " "], "nobi ask: an option is empty"),
            (&["ask", "x", "--option", "A", "--option", "A "], "nobi ask: A is there twice"),
            (&["ask", "x", "--option", "A", "--option", "A\u{200B}"], "nobi ask: A is there twice"),
            (&["ask", "x", "--timeout", "soon"], "nobi ask: --timeout takes a time like 90s, 5m or 2h"),
            (&["notify", "x", "--option", "A"], "nobi notify: --option goes with ask"),
            (&["progress", "Building"], "nobi progress: needs a number from 0 to 100"),
            (&["progress", "Building", "101"], "nobi progress: needs a number from 0 to 100"),
            (&["progress", "Building", "NaN"], "nobi progress: needs a number from 0 to 100"),
            (&["progress", "Building", "4", "--sound"], "nobi progress: there is no --sound"),
            (&["mcp", "x"], "nobi mcp: takes nothing but --from"),
            (&["aks", "Migrate?"], "nobi: there is no aks"),
            (&["toggle", "now"], "nobi: there is no toggle"),
            (&["Stop"], "nobi: there is no Stop"),
        ] {
            assert_eq!(wrong(line), why, "{line:?}");
        }
        let ten: Vec<String> = (0..10).flat_map(|n| ["--option".to_string(), n.to_string()]).collect();
        let ten = [words(&["ask", "x"]), ten].concat();
        assert_eq!(asks(&ten, true), Some(Asks::Wrong("nobi ask: at most 9 options".into())));
        let long = "a".repeat(MAX_OPTION + 1);
        assert_eq!(wrong(&["ask", "x", "--option", &long]), "nobi ask: an option has at most 80 characters");
    }

    #[test]
    fn as_the_agents_relay_it_leaves_their_words_alone() {
        for event in ["PreToolUse", "Stop", "codex", "statusline", "--agent", "stop", "toggle", "aks", ""] {
            assert_eq!(asks(&words(&[event, "x"]), false), None, "{event}");
        }
        assert!(matches!(asks(&words(&["notify", "x"]), false), Some(Asks::Say { .. })));
        assert_eq!(asks(&[], true), Some(Asks::Island(String::new())), "called `nobi`, it opens the island");
        assert_eq!(asks(&words(&["toggle"]), true), Some(Asks::Island("toggle".into())));
        for name in ["nobi", "/home/me/.local/bin/nobi", "Nobi.exe"] {
            assert!(by_short_name(Some(name.as_ref())), "{name}");
        }
        for name in ["nobi-hook", "/x/nobi-hook.exe", "another-hook", ""] {
            assert!(!by_short_name(Some(name.as_ref())), "{name}");
        }
    }

    #[test]
    fn help_is_there_wherever_it_is_asked_for_and_fits_on_a_screen() {
        for line in [&["--help"][..], &["-h"], &["help"], &["ask", "--help"], &["progress", "-h"], &["mcp", "--help"]] {
            assert_eq!(asks(&words(line), true), Some(Asks::Help), "{line:?}");
        }
        assert_eq!(asks(&words(&["--version"]), true), Some(Asks::Version));
        for help in [HELP, YARDIM] {
            assert!(help.lines().count() <= 24, "{}", help.lines().count());
            assert!(help.lines().all(|line| line.chars().count() < 80));
            let named = ["notify", "ask", "progress", "mcp", "--option", "--text", "--timeout", "--from", "--sound"];
            assert!(named.iter().chain(&["--quiet", "--json", "64"]).chain(&ISLAND).all(|word| help.contains(word)));
        }
    }

    #[test]
    fn times_and_numbers_are_read_as_people_write_them() {
        let seconds = |text| time(text).map(|time| time.as_secs());
        assert_eq!(
            (seconds("90"), seconds("90s"), seconds("5m"), seconds("2h")),
            (Some(90), Some(90), Some(300), Some(7200))
        );
        for none in ["", "0", "0m", "m", "5 m", "1.5h", "-3", "25h", "1d", "99999999999999999999h"] {
            assert_eq!(seconds(none), None, "{none:?}");
        }
        assert_eq!(
            (percent("40"), percent("40%"), percent("%40"), percent("33.3")),
            (Some(40.0), Some(40.0), Some(40.0), Some(33.3))
        );
        for none in ["", "-1", "100.1", "inf", "NaN", "half", "4 0"] {
            assert_eq!(percent(none), None, "{none:?}");
        }
        assert_eq!(
            [90, 60, 600, 7200, 86_400].map(|s| span(Duration::from_secs(s))),
            ["90s", "1m", "10m", "2h", "24h"]
        );
    }

    #[test]
    fn a_title_is_one_line_and_what_is_too_long_for_it_goes_into_the_body() {
        assert_eq!(fit("Deploy\n done\u{7}", "\na\t1\r\n\n\n\nb \n"), ("Deploy done".into(), "a 1\n\nb".into()));
        assert_eq!(
            fit("rm \u{202E}x", "a\u{200B}b"),
            ("rm \u{202E}x".into(), "a\u{200B}b".into()),
            "the island marks these"
        );
        let long = "word ".repeat(60);
        let (title, body) = fit(&long, "and why");
        assert_eq!(title.chars().count(), MAX_TITLE);
        assert!(title.ends_with("word…") || title.ends_with('…'));
        assert!(body.starts_with(long.trim_end()) && body.ends_with("\n\nand why"));
        let red = "\u{1b}[1;31mFAIL\u{1b}[0m \u{1b}]8;;http://x\u{7}log\u{1b}]8;;\u{1b}\\ \u{1b}(B\u{1b}[mend\u{1b}";
        assert_eq!(fit(red, red), ("FAIL log end".into(), "FAIL log end".into()));
        assert_eq!(fit("a\u{1b}[31", "b\u{1b}]0;never ends"), ("a".into(), "b".into()));
        assert_eq!(fit("ü\u{1b}(ü", "\u{1b}"), ("ü".into(), String::new()), "never within a letter");
        let (_, body) = fit("x", &"y".repeat(5_000));
        assert_eq!(body.chars().count(), MAX_BODY);
        assert!(body.ends_with('…'));
    }

    #[test]
    fn the_input_is_read_to_its_end_and_only_its_start_kept() {
        let mut long: &[u8] = &b"line\n".repeat(200_000);
        let kept = input(&mut long);
        assert!(long.is_empty() && kept.len() == 16 * MAX_BODY);
        assert_eq!(input(&mut &b"two\nlines \xff"[..]), "two\nlines \u{FFFD}");
    }

    /// What the app says, line by line, and then it hangs up.
    fn came(of: &Says, lines: &[&str]) -> Came {
        let (tx, rx) = mpsc::channel();
        lines.iter().for_each(|line| tx.send(line.to_string()).unwrap());
        drop(tx);
        hear(&rx, of, |_| {})
    }

    #[test]
    fn an_answer_ends_as_a_script_can_use_it() {
        let yes_or_no = says(&["ask", "Migrate?"]);
        let taken = r#"{"taken":true}"#;
        for (line, came_of_it, code, json) in [
            (r#"{"answer":{"yes":true}}"#, Came::Yes, 0, json!({ "status": "answered", "answer": "yes" })),
            (r#"{"answer":{"yes":false}}"#, Came::No, 1, json!({ "status": "answered", "answer": "no" })),
            (r#"{"over":"closed"}"#, Came::Closed, 1, json!({ "status": "closed" })),
            (r#"{"over":"time"}"#, Came::TimeOver, 3, json!({ "status": "timeout" })),
        ] {
            let got = came(&yes_or_no, &[taken, line]);
            assert_eq!((got.code(), got.json(), got), (code, json, came_of_it));
        }
        let pick = says(&["ask", "Where to?", "--option", "Staging", "--option", "  Production  "]);
        let got = came(&pick, &[taken, r#"{"answer":{"option":1}}"#]);
        assert_eq!((got.code(), got), (0, Came::Picked("  Production  ".into())), "the very word of the script");
        let wrote = came(&says(&["ask", "Tag?", "--text"]), &[taken, r#"{"answer":{"text":"v1.2\nand more"}}"#]);
        assert_eq!(wrote.json(), json!({ "status": "answered", "answer": "v1.2\nand more" }));
        assert_eq!(wrote.json().to_string().lines().count(), 1, "one line, whatever was written");
        // Nothing is made of what doesn't fit, or of a line this version doesn't know.
        assert_eq!(came(&pick, &[taken, r#"{"answer":{"option":7}}"#]), Came::NotThere(Why::NotRunning));
        assert_eq!(came(&yes_or_no, &[taken, r#"{"seen":true}"#, r#"{"answer":{"yes":true}}"#]), Came::Yes);
    }

    #[test]
    fn whoever_is_not_heard_ends_with_two_and_never_with_a_yes() {
        let question = says(&["ask", "Migrate?"]);
        let line = says(&["notify", "Done"]);
        for (lines, why, reason) in [
            (&[][..], Why::NotRunning, "not-running"),
            (&[r#"{"unavailable":"paused"}"#], Why::Paused, "paused"),
            (&[r#"{"unavailable":"too-many"}"#], Why::TooMany, "too-many"),
            // An app of another age, and one that is closed over the question.
            (&[r#"{"answer":{"yes":true}}"#], Why::NotRunning, "not-running"),
            (&["hello"], Why::NotRunning, "not-running"),
        ] {
            let got = came(&question, lines);
            assert_eq!((got.code(), &got), (2, &Came::NotThere(why)), "{lines:?}");
            assert_eq!(got.json(), json!({ "status": "unavailable", "reason": reason }));
            assert_eq!(came(&line, lines), Came::NotThere(why));
        }
        assert_eq!(came(&question, &[r#"{"taken":true}"#]), Came::NotThere(Why::NotRunning));
        let over = came(&question, &[r#"{"taken":true}"#, r#"{"unavailable":"paused"}"#]);
        assert_eq!(over, Came::NotThere(Why::Paused), "paused over the question");
        let sent = came(&line, &[r#"{"taken":true}"#]);
        assert_eq!((sent.code(), sent.json().to_string().as_str()), (0, r#"{"status":"sent"}"#));
    }

    #[test]
    fn the_frame_is_one_line_with_all_the_app_needs() {
        let mut question = says(&["ask", "Where\nto?", "a\nb", "--option", " A\tB ", "--timeout", "2m", "--quiet"]);
        question.from = "CI".into();
        let line = question.frame();
        assert!(line.ends_with("}\n") && line.lines().count() == 1);
        let frame: Value = serde_json::from_str(&line).unwrap();
        assert_eq!(frame["hook_event_name"], EVENT);
        assert!(frame["nobi_parents"].is_array() && frame["cwd"].is_string());
        let said = json!({
            "kind": "ask", "from": "CI", "title": "Where to?", "body": "a\nb", "options": ["A B"], "text": false,
            "sound": false, "within": 120, "percent": 0.0,
        });
        assert_eq!(frame["nobi_said"], said);
        let line: Value = serde_json::from_str(&says(&["progress", "Building", "40%"]).frame()).unwrap();
        assert_eq!((&line["nobi_said"]["kind"], &line["nobi_said"]["percent"]), (&json!("progress"), &json!(40.0)));
        assert_ne!(line["nobi_said"]["from"], "", "somebody runs the tests");
    }

    /// `nobi hold` takes a line from whoever starts it, and an event of somebody's session isn't to go through it.
    #[test]
    fn what_is_held_is_a_question_and_nothing_else() {
        let mut question = says(&["ask", "Where to?", "a\nb", "--option", "A", "--option", "B", "--timeout", "2m"]);
        question.from = "Codex".into();
        assert_eq!(Says::question(&question.told()), Some(question.clone()));

        let mut more = question.told();
        more["hook_event_name"] = json!("SessionEnd");
        more["session_id"] = json!("s1");
        more["nobi_parents"] = json!([{ "pid": 1, "name": "claude" }]);
        let frame: Value = serde_json::from_str(&Says::question(&more).unwrap().frame()).unwrap();
        assert_eq!((&frame["hook_event_name"], frame.get("session_id")), (&json!(EVENT), None));
        assert_ne!(frame["nobi_parents"], more["nobi_parents"]);
        assert_eq!(frame["nobi_said"], question.told());

        let event = json!({ "hook_event_name": "PermissionRequest", "session_id": "s1", "tool_name": "Bash" });
        let mut notice = question.told();
        notice["kind"] = json!("notify");
        let mut many = question.told();
        many["options"] = json!(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
        for other in [event, notice, many, json!({}), json!("ask"), json!(null)] {
            assert_eq!(Says::question(&other), None, "{other}");
        }
        let mut forever = question.told();
        (forever["within"], forever["title"]) = (json!(u64::MAX), json!("x".repeat(5_000)));
        let held = Says::question(&forever).unwrap();
        assert_eq!((held.within, held.title.chars().count()), (MOST_PATIENCE, MAX_TITLE));
    }
}
