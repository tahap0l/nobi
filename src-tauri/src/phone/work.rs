//! Work from the phone: what the connected person does there with *Work from your phone* switched on
//! (`Settings::phone_work`; off at first). Approvals are `phone.rs`'s and stay what they are.
//!
//! - Whose words count is `gate.rs`'s: theirs, written there, just now. Ten wrong things in a minute shut the door, and
//!   it is opened again at the computer.
//! - What is written goes into the session it answers, or the one that was picked, in the ways the island has
//!   (`Bench::tell`). Nothing of it is ever a command, a path or a file (`words::for_an_agent`).
//! - Nothing HIGH or CRITICAL can be had from here, in no words either. While such a request of a session waits, what is
//!   for that session is held back until it is answered; and once the phone has said anything to a session, its calls of
//!   that risk are asked about at the computer for as long as it lives (`bounds::from_phone`).
//! - An agent starts only after *Start?*: a button that works once, for two minutes, for what stands above it.
//! - What an agent has said goes there as a quotation, cleaned and masked; what comes back is read from the connected
//!   person alone. A diff or a picture goes only on a press on its name.
//!
//! All of it is in memory. What only the island's page knows is asked of it at that moment (`Known`).

use std::collections::VecDeque;
use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::Deserialize;
use serde_json::{json, Map, Value};
use tokio::sync::oneshot;

use super::form::{in_rows, leaves_as_written, Asking, Key, Keys, New, Place, Pressed, Starts, Step};
use super::gate::{self, No};
use super::parcel;
use super::words::{self, a_line, ends, leaves, Command, Not};
use super::{fresh_word, End, Inner, Paired, Press, Said, Stands, Text, Trouble};
use crate::audit::now_ms;
use crate::i18n::{count, pick, say};
use crate::log;
use crate::risk::Level;

/// Something to be had in a moment.
pub type Later<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// How long *Start?* may be pressed.
const START: u64 = 2 * 60_000;
/// How long what is written goes to the session that was picked, or written to, last.
const PICKED: u64 = 60 * 60_000;
/// Messages that are known to be about a session, and those with buttons.
const ABOUT: usize = 200;
const FORMS: usize = 60;
/// Messages held back for one session at once, as many as its hook takes.
const HELD: usize = 2;
/// One that was started is heard from within this, as a rule.
const SILENT: Duration = Duration::from_millis(if cfg!(test) { 300 } else { crate::bounds::SOON });
/// The longest voice message that is written down, in seconds.
const SPOKEN: u64 = 5 * 60;
/// So many sessions, files and pictures stand in one message.
const ROWS: usize = 12;
/// So much of what an agent has said, in UTF-16 units: the rest is at the computer.
const SAID: usize = 1_200;
/// A question at the end of a turn.
const ASKS: usize = 1_500;
/// What was spoken, as it was written down.
const WRITTEN: usize = 3_500;
/// The most of a plan that is read on a phone.
const PLAN: usize = 3_000;
/// The longest diff that goes, in bytes: a file that says more is read at the computer.
const DIFF: usize = 100_000;
/// So many messages come by themselves within `WITHIN`, and no more: an agent may end a turn every minute.
const UNASKED: usize = 12;
const WITHIN: Duration = Duration::from_secs(10 * 60);
const NAME: usize = 60;

// ── What is there ─────────────────────────────────────────────────────────────

/// What the island's page knows, as it is asked (`src/core/phone.ts`).
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Known {
    pub paused: bool,
    pub sessions: Vec<Session>,
    /// What is left of the plans, a line each.
    pub limits: Vec<String>,
    /// What starts later, a line each.
    pub planned: Vec<String>,
    pub places: Vec<Place>,
    pub agents: Vec<Starts>,
    /// The agent that was started last.
    pub last: String,
    /// What was chosen for the projects, by their own folders.
    pub habits: Vec<(String, Habit)>,
}

/// As the launcher keeps it (`Habit` in src/core/launcher.ts).
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Habit {
    /// Agents work in the checkout itself there.
    pub here: bool,
    /// Files with settings that may come along into a new worktree, by their names.
    pub along: Vec<String>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Session {
    pub id: String,
    /// Its project's, with a number where there are several. Never a title, nor a worktree: those are called after what
    /// somebody has written.
    pub name: String,
    /// What its agent is called.
    pub agent: String,
    /// "works", "waits", "asks", "elsewhere", "done", "failed" or "idle".
    pub is: String,
    /// The same in words, and what came of its turn.
    pub stands: String,
    /// What its agent said last, or asks.
    pub says: String,
    /// A turn runs that can be stopped from here.
    pub stops: bool,
    pub pictures: Vec<Picture>,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
pub struct Picture {
    pub id: String,
    pub file: String,
}

/// A file a session has changed.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct Changed {
    pub file: String,
    pub added: u32,
    pub removed: u32,
    /// There are lines to show of it.
    pub diff: bool,
}

/// What goes to a session.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Letter {
    pub text: String,
    pub picture: Option<Vec<u8>>,
}

/// What came of it.
#[derive(Clone, Debug, PartialEq)]
pub enum Went {
    /// Its agent has it.
    Has,
    /// It reads it at its next step, as message `id`.
    Waits(u64),
    /// It stands in the session's own box, and somebody has to press Enter there.
    Stands,
    TooMany,
    /// There is no way to it just now.
    Nowhere,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Wish {
    pub agent: String,
    pub folder: String,
    pub task: String,
    pub tree: bool,
}

/// What an agent's question, or its plan, gets.
#[derive(Clone, Debug, PartialEq)]
pub enum Reply {
    Answers(Map<String, Value>),
    Approve,
    /// Not like this: what should be another way, or "" for a plain no.
    Back(String),
}

/// What was done from there: it stands on the island for a moment, and in the history.
#[derive(Clone, Debug, PartialEq)]
pub enum Did {
    /// `id`: it waits for its agent's next step.
    Told {
        session: String,
        text: String,
        picture: bool,
        id: Option<u64>,
    },
    Stopped {
        session: String,
    },
    Started {
        wish: Wish,
        name: String,
    },
    /// An agent's question got this answer, or its plan: "" for a plain yes or no.
    Answered {
        session: String,
        text: String,
    },
}

/// Who switched it off, if not its user here.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Shut {
    /// Its user, there.
    Asked,
    /// Too many wrong things at once.
    Flood,
}

/// What is done here for whoever writes there. Tests stand in for it.
pub trait Bench: Send + Sync + 'static {
    /// *Work from your phone* is on.
    fn is_on(&self) -> bool;
    /// It is switched off from there.
    fn shut(&self, why: Shut);
    /// None: the island's page doesn't answer.
    fn known(&self) -> Later<'_, Option<Known>>;
    fn changes(&self, session: String) -> Later<'_, Option<Vec<Changed>>>;
    fn diff(&self, session: String, file: String) -> Later<'_, Option<String>>;
    fn picture(&self, session: String, id: String) -> Later<'_, Option<Vec<u8>>>;
    /// Whether somebody can be asked before this agent makes a call that needs it.
    fn can_be_held(&self, agent: &str) -> bool;
    /// A HIGH or CRITICAL request of the session waits at the computer.
    fn waits_for_a_hold(&self, session: &str) -> bool;
    /// Whether something written to it would get to its agent just now, as far as anybody can tell beforehand.
    fn reaches(&self, session: String) -> Later<'_, bool>;
    fn tell(&self, session: String, letter: Letter) -> Later<'_, Went>;
    /// Takes one back that its agent hasn't read yet; false when it has.
    fn untell(&self, session: &str, id: u64) -> bool;
    fn stop(&self, session: String) -> Later<'_, bool>;
    /// Whether a worktree can be had in this project, and whether its user wants one there: what was chosen last.
    fn tree(&self, folder: String, habits: Vec<(String, Habit)>) -> Later<'_, Option<bool>>;
    /// When it began (`bounds::session_of`), or a sentence that says why it didn't.
    fn start(&self, wish: Wish, habits: Vec<(String, Habit)>) -> Later<'_, Result<u64, String>>;
    fn session_of(&self, began: u64) -> Option<String>;
    fn respond(&self, request: &str, reply: Reply) -> Result<(), &'static str>;
    fn did(&self, did: Did);
    /// Somebody writes down what is spoken there: whoever their user has chosen for that.
    fn hears(&self) -> bool;
    /// What was spoken, in words; "" where nothing could be made out of it, None where nobody would.
    fn heard(&self, sound: Vec<u8>, kind: String) -> Later<'_, Option<String>>;
}

// ── What is kept ──────────────────────────────────────────────────────────────

/// A moment by both clocks: the one stands still while a computer sleeps, the other may be put back.
#[derive(Clone, Copy)]
struct Moment {
    at: Instant,
    wall: u64,
}

impl Moment {
    fn now() -> Self {
        Self { at: Instant::now(), wall: now_ms() }
    }

    fn is_over(self, after: u64) -> bool {
        self.at.elapsed() >= Duration::from_millis(after) || now_ms().abs_diff(self.wall) >= after
    }
}

/// Whom a message there is about.
#[derive(Clone, Debug, PartialEq)]
enum Whose {
    Session(String),
    /// One that was started from there, by that moment.
    Began(u64),
    /// Nobody yet: a reply to it is what a new session is to do.
    Task,
}

/// What a press on a session's name is for.
#[derive(Clone, Debug)]
enum Then {
    Show,
    Changes,
    Stop,
    Tell(Letter),
}

/// What a message's buttons mean.
#[derive(Clone)]
enum Is {
    Pick(Vec<(String, String)>, Then),
    Page(String),
    Files(String, Vec<String>),
    Pictures(String, Vec<Picture>),
    New(New, Vec<(String, Habit)>),
    Asks {
        request: String,
        session: String,
        form: Asking,
    },
    Plan {
        request: String,
        session: String,
        may: bool,
    },
    /// What was spoken, as somebody has written it down, and which message it answers: its user reads it before it goes.
    Spoken {
        text: String,
        replied: Option<i64>,
    },
}

impl Is {
    /// A press on it is the only one.
    fn is_once(&self) -> bool {
        matches!(self, Self::Pick(_, Then::Tell(_)) | Self::Spoken { .. })
    }
}

struct Form {
    word: String,
    message: i64,
    at: Moment,
    is: Is,
}

struct Held {
    session: String,
    name: String,
    letter: Letter,
}

enum Job {
    Said(Box<Said>),
    Press { id: String, data: String },
}

#[derive(Default)]
struct Kept {
    count: gate::Count,
    /// It was switched on, or off, and the bot's menu says so.
    menu: Option<&'static str>,
    picked: Option<(Whose, Moment)>,
    about: VecDeque<(i64, Whose)>,
    forms: VecDeque<Form>,
    held: Vec<Held>,
    /// What its agent hasn't read yet: session, number, and what it was.
    sent: VecDeque<(String, u64, String, Letter)>,
    unasked: VecDeque<Instant>,
    /// Somebody was told that what came while the computer was away counts for nothing.
    old: bool,
    jobs: VecDeque<(Arc<Paired>, Job)>,
    busy: bool,
}

impl Kept {
    fn is_about(&mut self, message: i64, whose: Whose) {
        self.about.push_back((message, whose));
        let extra = self.about.len().saturating_sub(ABOUT);
        self.about.drain(..extra);
    }

    fn whose(&self, message: i64) -> Option<Whose> {
        self.about.iter().rev().find(|(id, _)| *id == message).map(|(_, whose)| whose.clone())
    }

    fn keep(&mut self, word: String, message: i64, is: Is) {
        self.forms.push_back(Form { word, message, at: Moment::now(), is });
        let extra = self.forms.len().saturating_sub(FORMS);
        self.forms.drain(..extra);
    }

    fn take(&mut self, word: &str) -> Option<Form> {
        let at = self.forms.iter().position(|form| form.word == word)?;
        self.forms.remove(at)
    }
}

pub struct Work {
    pub bench: Box<dyn Bench>,
    kept: Mutex<Kept>,
}

impl Work {
    pub fn new(bench: Box<dyn Bench>) -> Self {
        Self { bench, kept: Mutex::default() }
    }

    fn kept(&self) -> MutexGuard<'_, Kept> {
        self.kept.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// The session a message is for: the one it answers, else the one that was picked last.
    fn meant(&self, replied: Option<i64>) -> Option<String> {
        let whose = {
            let kept = self.kept();
            let picked = || kept.picked.as_ref().filter(|(_, at)| !at.is_over(PICKED)).map(|(whose, _)| whose.clone());
            match replied.map(|message| kept.whose(message)) {
                // A reply to something else is for nobody: it isn't guessed.
                Some(whose) => whose,
                None => picked(),
            }
        };
        match whose? {
            Whose::Session(session) => Some(session),
            Whose::Began(at) => self.bench.session_of(at),
            Whose::Task => None,
        }
    }

    fn pick(&self, whose: Whose) {
        self.kept().picked = Some((whose, Moment::now()));
    }

    /// Whether one more may go there that nobody has asked for.
    fn may_come(&self) -> bool {
        let mut kept = self.kept();
        kept.unasked.retain(|at| at.elapsed() < WITHIN);
        let may = kept.unasked.len() < UNASKED;
        if may {
            kept.unasked.push_back(Instant::now());
        }
        may
    }

    /// All that was open there is over.
    fn clear(&self) {
        let mut kept = self.kept();
        *kept = Kept { busy: kept.busy, ..Kept::default() };
    }
}

// ── What comes from there ─────────────────────────────────────────────────────

/// What a press on a button of this module sends begins with it.
const MARK: &str = "w";

/// Whether these are the buttons of this module.
pub fn is_ours(data: &str) -> bool {
    data.split_once(':').is_some_and(|(mark, _)| mark == MARK)
}

impl Inner {
    /// Something wrong has come, and it is counted. Ten in a minute, and that was it.
    pub(super) fn work_wrong(self: &Arc<Self>) {
        if self.work.bench.is_on() && self.work.kept().count.wrong(Instant::now()) {
            log::line("phone: too many wrong things within a minute, so nobody works from there any more");
            self.kept().flood = true;
            self.shut(Shut::Flood);
            self.desk.changed();
        }
    }

    /// A message, with the switch on and no phone being connected. `now`: by the server's clock.
    pub(super) fn work_said(self: &Arc<Self>, to: &Arc<Paired>, said: Said, now: i64) {
        match gate::look(&said, to, now) {
            Ok(()) => self.works(to, Job::Said(Box::new(said))),
            // Nobody hears that there is somebody here.
            Err(No::Stranger) => self.work_wrong(),
            Err(No::NotWritten) => {
                self.work_wrong();
                let text = pick(
                    "Forwarded and edited messages don't count here.",
                    "İletilen ya da düzenlenen mesajlar burada geçmez.",
                );
                self.says_soon(to, text);
            }
            // A whole night may have gathered: that is said once, and is nobody's fault.
            Err(No::Old) => {
                if !std::mem::replace(&mut self.work.kept().old, true) {
                    let text = pick(
                        "That came while the computer was away. Send it again.",
                        "Bu, bilgisayar yokken gelmiş. Yeniden gönder.",
                    );
                    self.says_soon(to, text);
                }
            }
        }
    }

    /// A press on one of this module's buttons, by the connected person, in their chat.
    pub(super) fn work_pressed(self: &Arc<Self>, to: &Arc<Paired>, press: Press) {
        self.works(to, Job::Press { id: press.id, data: press.data.unwrap_or_default() });
    }

    fn says_soon(self: &Arc<Self>, to: &Arc<Paired>, text: &'static str) {
        if !self.work.bench.is_on() {
            return;
        }
        let (me, to) = (self.clone(), to.clone());
        tauri::async_runtime::spawn(async move { me.says(&to, text).await });
    }

    /// One thing after the other, in the order it came, and beside whoever reads the bot: a request's buttons wait for none
    /// of it.
    fn works(self: &Arc<Self>, to: &Arc<Paired>, job: Job) {
        let is_first = {
            let mut kept = self.work.kept();
            if !kept.count.right(Instant::now()) {
                drop(kept);
                return self.work_wrong();
            }
            kept.old = false;
            kept.jobs.push_back((to.clone(), job));
            !std::mem::replace(&mut kept.busy, true)
        };
        if !is_first {
            return;
        }
        let me = self.clone();
        tauri::async_runtime::spawn(async move {
            loop {
                let next = {
                    let mut kept = me.work.kept();
                    let next = kept.jobs.pop_front();
                    kept.busy = next.is_some();
                    next
                };
                let Some((to, job)) = next else { return };
                // It may have been switched off since.
                if !me.work.bench.is_on() {
                    continue;
                }
                match job {
                    Job::Said(said) => me.read(&to, *said).await,
                    Job::Press { id, data } => me.press(&to, &id, &data).await,
                }
            }
        });
    }

    /// It is over, from there or for what came from there.
    fn shut(self: &Arc<Self>, why: Shut) {
        self.work.bench.shut(why);
        let Some(to) = self.kept().paired.clone() else { return };
        let me = self.clone();
        tauri::async_runtime::spawn(async move {
            let text = match why {
                Shut::Asked => {
                    pick("Off. It is switched on again at the computer.", "Kapandı. Yeniden bilgisayardan açılır.")
                }
                Shut::Flood => pick(
                    "Too many wrong messages within a minute, so this is off. It is switched on again at the computer.",
                    "Bir dakikada çok fazla yanlış mesaj geldi, o yüzden kapandı. Yeniden bilgisayardan açılır.",
                ),
            };
            me.says(&to, text).await;
        });
    }

    /// The switch, the language or the phone is another: who listens, and what the bot's menu has.
    pub(super) async fn work_settles(self: &Arc<Self>) {
        let on = self.work.bench.is_on();
        // Nobody asks the credential store for what was never switched on.
        if !on && self.work.kept().menu.is_none() {
            self.news.notify_waiters();
            return self.work.clear();
        }
        let Some(to) = self.paired().await else { return self.work.clear() };
        let wanted = on.then(crate::i18n::current);
        let scope = json!({ "type": "chat", "chat_id": to.chat });
        let had = std::mem::replace(&mut self.work.kept().menu, wanted);
        if on {
            // Somebody has switched it on again, here.
            if std::mem::take(&mut self.kept().flood) {
                self.desk.changed();
            }
            self.clone().listen();
        } else {
            self.work.clear();
            self.news.notify_waiters();
        }
        let asked = match wanted {
            Some(lang) if had != Some(lang) => {
                let body = json!({ "commands": words::menu(), "scope": scope });
                self.line.ask::<Value>(&to.token, "setMyCommands", &body).await
            }
            None if had.is_some() => {
                self.line.ask::<Value>(&to.token, "deleteMyCommands", &json!({ "scope": scope })).await
            }
            _ => return,
        };
        if asked.is_err() {
            // The next time somebody settles something, or Nobi starts.
            self.work.kept().menu = None;
        }
    }

    /// The phone is taken off: the bot's menu goes, as long as there is somebody to ask for that.
    pub(super) async fn work_leaves(&self) {
        let had = self.work.kept().menu.take();
        let Some(to) = self.kept().paired.clone().filter(|_| had.is_some()) else { return };
        let scope = json!({ "scope": { "type": "chat", "chat_id": to.chat } });
        let asked = self.line.ask::<Value>(&to.token, "deleteMyCommands", &scope);
        let _ = tokio::time::timeout(Duration::from_secs(3), asked).await;
    }

    // ── A message ────────────────────────────────────────────────────────────

    async fn read(self: &Arc<Self>, to: &Arc<Paired>, said: Said) {
        let replied = said.reply_to_message.as_ref().map(|message| message.message_id);
        if let Some(voice) = &said.voice {
            return self.spoken(to, voice, replied).await;
        }
        let picture = parcel::picture_of(&said.photo, said.document.as_ref());
        let written = if said.text.is_empty() { said.caption.as_str() } else { said.text.as_str() };
        if picture.is_none() && written.trim().is_empty() || said.document.is_some() && picture.is_none() {
            return self.says(to, pick("Only text and pictures go along.", "Yalnızca yazı ve resim gidebilir.")).await;
        }
        if picture.is_none() {
            if let Some((command, rest)) = words::read(written.trim()) {
                return match command {
                    Ok(command) => self.command(to, command, rest, replied).await,
                    Err(()) => {
                        self.work_wrong();
                        self.says(to, &words::list()).await;
                    }
                };
            }
        }
        self.written(to, written, picture, replied).await;
    }

    /// Words for an agent: as an answer to what was asked there, else to the session they are meant for.
    async fn written(
        self: &Arc<Self>,
        to: &Arc<Paired>,
        written: &str,
        picture: Option<(String, u64)>,
        replied: Option<i64>,
    ) {
        if let Some(message) = replied.filter(|_| picture.is_none()) {
            if self.answers(to, message, written).await {
                return;
            }
        }
        let text = match words::for_an_agent(written) {
            Ok(text) => text,
            Err(Not::Empty) if picture.is_some() => String::new(),
            Err(why) => return self.says(to, not(why)).await,
        };
        let picture = match picture {
            None => None,
            Some((_, size)) if size > parcel::MOST_IN as u64 => return self.says(to, too_large()).await,
            Some((file, _)) => match self.line.fetch(&to.token, &file, parcel::MOST_IN).await {
                Ok(bytes) if crate::picture_head::passes(&bytes).is_ok() => Some(bytes),
                Ok(_) => return self.says(to, too_large()).await,
                Err(_) => return self.says(to, pick("The picture didn't come through.", "Resim gelmedi.")).await,
            },
        };
        let letter = Letter { text, picture };
        match self.work.meant(replied) {
            Some(session) => self.tell(to, &session, letter).await,
            None => self.pick(to, Then::Tell(letter)).await,
        }
    }

    /// A voice message: whoever writes it down may have heard something else, so it stands there to be read first.
    async fn spoken(self: &Arc<Self>, to: &Arc<Paired>, voice: &Value, replied: Option<i64>) {
        if !self.work.bench.hears() {
            let text = pick(
                "I can't write down voice messages. Type it instead.",
                "Sesli mesajı yazıya dökemiyorum. Yazarak gönder.",
            );
            return self.says(to, text).await;
        }
        let most = crate::dictate::MOST_SOUND;
        let (lasts, large) = (voice["duration"].as_u64(), voice["file_size"].as_u64());
        if lasts.is_none_or(|seconds| seconds > SPOKEN) || large.is_some_and(|bytes| bytes > most as u64) {
            return self.says(to, pick("That voice message is too long.", "Bu sesli mesaj çok uzun.")).await;
        }
        let sound = self.line.fetch(&to.token, voice["file_id"].as_str().unwrap_or_default(), most).await;
        let heard = match sound {
            Ok(sound) => self.work.bench.heard(sound, "audio/ogg".into()).await,
            Err(_) => None,
        };
        let text = match heard {
            None => {
                let text =
                    pick("OpenAI didn't write it down. Type it instead.", "OpenAI yazıya dökemedi. Yazarak gönder.");
                return self.says(to, text).await;
            }
            Some(text) if text.trim().is_empty() => {
                let text = pick(
                    "Nothing was understood. Try again, or type it.",
                    "Bir şey anlaşılmadı. Yeniden dene ya da yazarak gönder.",
                );
                return self.says(to, text).await;
            }
            Some(text) => text,
        };
        let mut shown = Text::default();
        shown.mark("blockquote", &leaves_as_written(&text, WRITTEN));
        let keys = vec![vec![(pick("Send", "Gönder").into(), "go".into())]];
        self.asks(to, shown, keys, Is::Spoken { text, replied }).await;
    }

    /// A reply to something that was asked for there: what a new session is to do, a question's answer, what should be
    /// another way in a plan. False: it is none of these.
    async fn answers(self: &Arc<Self>, to: &Arc<Paired>, message: i64, written: &str) -> bool {
        if self.work.kept().whose(message) == Some(Whose::Task) {
            self.begin(to, written).await;
            return true;
        }
        let form = {
            let mut kept = self.work.kept();
            let is_one = |form: &Form| form.message == message && matches!(form.is, Is::Asks { .. } | Is::Plan { .. });
            let at = kept.forms.iter().position(is_one);
            at.and_then(|at| kept.forms.remove(at))
        };
        let Some(Form { word, message, is, .. }) = form else { return false };
        let words = match words::for_an_agent(written) {
            Ok(words) => words,
            Err(why) => {
                self.work.kept().keep(word, message, is);
                self.says(to, not(why)).await;
                return true;
            }
        };
        match is {
            Is::Asks { request, session, mut form } => {
                let step = form.write(&words);
                self.stepped(to, (word, message), (request, session, form), step).await;
            }
            Is::Plan { request, session, may } => {
                let reply = Reply::Back(words);
                if !self.responds(to, &request, &session, reply).await {
                    self.work.kept().keep(word, message, Is::Plan { request, session, may });
                }
            }
            _ => {}
        }
        true
    }

    async fn command(self: &Arc<Self>, to: &Arc<Paired>, command: Command, rest: &str, replied: Option<i64>) {
        match command {
            Command::Start => self.says(to, &words::list()).await,
            Command::Close => self.shut(Shut::Asked),
            Command::New if rest.is_empty() => {
                let text = pick("What is it to do?", "Ne yapsın?");
                let body = json!({ "force_reply": true });
                if let Some(message) = self.posts(to, &Text::plain(text), Some(body)).await {
                    self.work.kept().is_about(message, Whose::Task);
                }
            }
            Command::New => self.begin(to, rest).await,
            Command::Sessions => self.pick(to, Then::Show).await,
            Command::Changes => match self.work.meant(replied) {
                Some(session) => self.changes(to, &session).await,
                None => self.pick(to, Then::Changes).await,
            },
            Command::Stop => match self.work.meant(replied) {
                Some(session) => self.stops(to, &session).await,
                None => self.pick(to, Then::Stop).await,
            },
            Command::Limits | Command::Later => {
                let Some(known) = self.known(to).await else { return };
                let (lines, none) = if command == Command::Limits {
                    (known.limits, pick("Nothing is known of a limit yet.", "Limit bilgisi henüz yok."))
                } else {
                    (known.planned, pick("Nothing is planned.", "Planlanan bir şey yok."))
                };
                let lines: Vec<String> = lines.iter().take(2 * ROWS).map(|line| a_line(line, 200)).collect();
                let said = if lines.is_empty() { none.to_string() } else { lines.join("\n") };
                self.says(to, &said).await;
            }
        }
    }

    // ── Sessions ─────────────────────────────────────────────────────────────

    /// What the page knows; where there is no page to ask, or Nobi is paused, that is said there.
    async fn known(self: &Arc<Self>, to: &Arc<Paired>) -> Option<Known> {
        let known = self.work.bench.known().await;
        let why = match &known {
            None => pick("Nobi's island doesn't answer.", "Nobi'nin adası cevap vermiyor."),
            Some(known) if known.paused => pick("Nobi is paused.", "Nobi duraklatılmış."),
            Some(_) => return known,
        };
        self.says(to, why).await;
        None
    }

    /// Which session? One press on its name does what it is asked for.
    async fn pick(self: &Arc<Self>, to: &Arc<Paired>, then: Then) {
        let Some(mut known) = self.known(to).await else { return };
        let can = |one: &Session| match then {
            Then::Show => true,
            // What was changed on another machine isn't read from here.
            Then::Changes => !crate::far::is_far(&one.id),
            Then::Stop => one.stops,
            Then::Tell(_) => self.work.bench.can_be_held(&one.agent),
        };
        known.sessions.retain(can);
        let more = known.sessions.len().saturating_sub(ROWS);
        known.sessions.truncate(ROWS);
        let sessions = known.sessions;
        if sessions.is_empty() {
            let none = match then {
                Then::Stop => pick("Nobody is working.", "Çalışan yok."),
                _ => pick("No session is open.", "Açık oturum yok."),
            };
            return self.says(to, none).await;
        }
        let mut text = Text::default();
        match &then {
            Then::Show => {
                let lines = sessions
                    .iter()
                    .map(|one| format!("{} {} · {}", sign(&one.is), name_of(one), a_line(&one.stands, 120)));
                text.put(&lines.collect::<Vec<_>>().join("\n"));
                if more > 0 {
                    text.put(&format!("\n… +{more}"));
                }
            }
            Then::Tell(_) => {
                text.put(pick("Who is it for?", "Kime?"));
            }
            Then::Stop | Then::Changes => {
                text.put(pick("Which one?", "Hangisi?"));
            }
        }
        let names: Vec<(String, String)> = sessions.iter().map(|one| (one.id.clone(), name_of(one))).collect();
        let mut keys = in_rows(names.iter().enumerate().map(|(n, (_, name))| (name.clone(), n.to_string())).collect());
        if matches!(then, Then::Stop) && names.len() > 1 {
            keys.push(vec![(pick("All of them", "Hepsi").into(), "all".into())]);
        }
        self.asks(to, text, keys, Is::Pick(names, then)).await;
    }

    async fn shows(self: &Arc<Self>, to: &Arc<Paired>, session: &str) {
        let Some(known) = self.known(to).await else { return };
        let Some(one) = known.sessions.iter().find(|one| one.id == session) else {
            return self.says(to, over()).await;
        };
        let mut text = Text::default();
        text.mark("bold", &format!("{} · {}", name_of(one), a_line(&one.agent, NAME)));
        text.put(&format!("\n{}", a_line(&one.stands, 300)));
        let says = if one.is == "asks" { ends(&one.says, SAID) } else { leaves(&one.says, SAID) };
        if !says.is_empty() {
            text.put("\n\n").mark("blockquote", &says);
        }
        // One that asks in its own window is written to by nobody.
        if self.work.bench.can_be_held(&one.agent) && one.is != "elsewhere" {
            let reaches = self.work.bench.reaches(session.into()).await;
            let here = pick("What you write now goes here.", "Şimdi yazdıkların buraya gider.");
            text.put("\n\n").put(&if reaches { here.to_string() } else { not_now(&name_of(one)) });
        }
        let mut keys: Vec<Key> = Vec::new();
        if !crate::far::is_far(session) {
            keys.push((pick("What has changed", "Neler değişti").into(), "c".into()));
        }
        if !one.pictures.is_empty() {
            keys.push((format!("{} ({})", pick("Pictures", "Resimler"), one.pictures.len()), "i".into()));
        }
        if one.stops {
            keys.push((pick("Stop", "Durdur").into(), "s".into()));
        }
        self.work.pick(Whose::Session(session.into()));
        let message = self.asks(to, text, in_rows(keys), Is::Page(session.into())).await;
        if let Some(message) = message {
            self.work.kept().is_about(message, Whose::Session(session.into()));
        }
    }

    /// Hands it over, holds it back, or says why neither can be.
    async fn tell(self: &Arc<Self>, to: &Arc<Paired>, session: &str, letter: Letter) {
        let Some(known) = self.known(to).await else { return };
        let Some(one) = known.sessions.iter().find(|one| one.id == session) else {
            self.work.kept().picked = None;
            return self.says(to, over()).await;
        };
        let name = name_of(one);
        if !self.work.bench.can_be_held(&one.agent) {
            return self.says(to, &nowhere(&name)).await;
        }
        self.work.pick(Whose::Session(session.into()));
        // Nobody here can tell what it asks there, nor when that is over.
        if one.is == "elsewhere" {
            let text = say!(
                "✕ {name}: it asks something at the computer, so this didn't go.",
                "✕ {name}: bilgisayarda bir şey soruyor, bu gitmedi.",
                name = name
            );
            return self.says_of(to, session, &text).await;
        }
        if self.work.bench.waits_for_a_hold(session) {
            return self.holds(to, Held { session: session.into(), name, letter }).await;
        }
        self.goes(to, session, &name, letter).await;
    }

    async fn holds(self: &Arc<Self>, to: &Arc<Paired>, held: Held) {
        let (session, name) = (held.session.clone(), held.name.clone());
        let is_full = {
            let mut kept = self.work.kept();
            let is_full = kept.held.iter().filter(|one| one.session == session).count() >= HELD;
            if !is_full {
                kept.held.push(held);
            }
            is_full
        };
        self.says_of(to, &session, &if is_full { too_many(&name) } else { first(&name) }).await;
        self.looks_again(&session);
    }

    /// What was held back in the very moment its request was over goes on, too.
    fn looks_again(self: &Arc<Self>, session: &str) {
        if self.work.bench.waits_for_a_hold(session) {
            return;
        }
        let (me, session) = (self.clone(), session.to_string());
        let way: Later<'static, ()> = Box::pin(async move { me.work_goes_on(&session, true).await });
        tauri::async_runtime::spawn(way);
    }

    async fn goes(self: &Arc<Self>, to: &Arc<Paired>, session: &str, name: &str, letter: Letter) {
        let went = self.work.bench.tell(session.into(), letter.clone()).await;
        let (text, picture) = (letter.text.clone(), letter.picture.is_some());
        let did = |id| Did::Told { session: session.into(), text, picture, id };
        let says = match went {
            Went::Has => {
                self.work.bench.did(did(None));
                say!("✓ {name} has it", "✓ {name} aldı", name = name)
            }
            Went::Waits(id) => {
                self.work.bench.did(did(Some(id)));
                {
                    let mut kept = self.work.kept();
                    kept.sent.push_back((session.into(), id, name.into(), letter));
                    let extra = kept.sent.len().saturating_sub(4 * HELD);
                    kept.sent.drain(..extra);
                }
                // A request that takes a hold may have come in this very moment, and found nothing to take back.
                if self.work.bench.waits_for_a_hold(session) && self.work_waits(session) {
                    self.says_of(to, session, &first(name)).await;
                    return self.looks_again(session);
                }
                say!("✓ {name} reads it at its next step", "✓ {name} bunu sonraki adımında okuyacak", name = name)
            }
            Went::Stands => say!(
                "⚠ {name}: it is in its box, and Enter has to be pressed at the computer",
                "⚠ {name}: kutusuna yazıldı, Enter'a bilgisayarda basılmalı",
                name = name
            ),
            Went::TooMany => too_many(name),
            Went::Nowhere => not_now(name),
        };
        self.says_of(to, session, &says).await;
    }

    /// A HIGH or CRITICAL request of the session has come to the computer: what the phone has said to it and its agent
    /// hasn't read yet waits, too, until that is answered. False: there is nothing like that.
    pub(super) fn work_waits(&self, session: &str) -> bool {
        let sent: Vec<_> = {
            let mut kept = self.work.kept();
            let (its, others): (Vec<_>, Vec<_>) = kept.sent.drain(..).partition(|(whose, ..)| whose == session);
            kept.sent = others.into();
            its
        };
        let mut waits = false;
        for (session, id, name, letter) in sent {
            if self.work.bench.untell(&session, id) {
                self.work.kept().held.push(Held { session, name, letter });
                waits = true;
            }
        }
        waits
    }

    /// A request of the session's is over. `here`: it was answered here, or denied; else it is asked somewhere else now,
    /// where nobody sees when that is over, and nothing that was written there may come between.
    pub(super) async fn work_goes_on(self: &Arc<Self>, session: &str, here: bool) {
        if self.work.bench.waits_for_a_hold(session) {
            return;
        }
        let held: Vec<Held> = {
            let mut kept = self.work.kept();
            let (its, others) = kept.held.drain(..).partition(|one| one.session == session);
            kept.held = others;
            its
        };
        if held.is_empty() || !self.work.bench.is_on() {
            return;
        }
        let Some(to) = self.paired().await else { return };
        for Held { session, name, letter } in held {
            if here {
                self.tell(&to, &session, letter).await;
            } else {
                let text = say!(
                    "✕ {name}: its request is asked in its own window now, so this didn't go.",
                    "✕ {name}: isteği artık kendi penceresinde soruluyor, bu gitmedi.",
                    name = name
                );
                self.says_of(&to, &session, &text).await;
            }
        }
    }

    /// The session is being stopped, here or from there: what waits for it isn't told to it any more, or it would go on.
    /// `unread`: the numbers of what it was told and hasn't read.
    pub(super) fn work_stops(self: &Arc<Self>, session: &str, unread: &[u64]) {
        let name = {
            let mut kept = self.work.kept();
            let (its, others): (Vec<_>, Vec<_>) = kept.held.drain(..).partition(|one| one.session == session);
            kept.held = others;
            let (sent, others): (Vec<_>, Vec<_>) = kept.sent.drain(..).partition(|(whose, ..)| whose == session);
            kept.sent = others.into();
            let sent = sent.into_iter().filter(|(_, id, ..)| unread.contains(id)).map(|(_, _, name, _)| name);
            its.into_iter().map(|one| one.name).chain(sent).next()
        };
        let Some(name) = name else { return };
        let text =
            say!("✕ {name}: it was stopped, so this didn't go.", "✕ {name}: durduruldu, bu gitmedi.", name = name);
        let (me, session) = (self.clone(), session.to_string());
        tauri::async_runtime::spawn(async move {
            if let Some(to) = me.paired().await.filter(|_| me.work.bench.is_on()) {
                me.says_of(&to, &session, &text).await;
            }
        });
    }

    async fn stops(self: &Arc<Self>, to: &Arc<Paired>, session: &str) {
        let Some(known) = self.known(to).await else { return };
        let Some(one) = known.sessions.iter().find(|one| one.id == session) else {
            return self.says(to, over()).await;
        };
        let name = name_of(one);
        let text = if self.work.bench.stop(session.into()).await {
            self.work.bench.did(Did::Stopped { session: session.into() });
            say!("✓ {name} is stopping", "✓ {name} duruyor", name = name)
        } else {
            say!("✕ {name}: there is nothing to stop", "✕ {name}: durduracak bir şey yok", name = name)
        };
        self.says_of(to, session, &text).await;
    }

    async fn changes(self: &Arc<Self>, to: &Arc<Paired>, session: &str) {
        let Some(known) = self.known(to).await else { return };
        let Some(one) = known.sessions.iter().find(|one| one.id == session) else {
            return self.says(to, over()).await;
        };
        let changed = self.work.bench.changes(session.into()).await.unwrap_or_default();
        if changed.is_empty() {
            return self.says_of(to, session, pick("Nothing has changed.", "Değişen bir şey yok.")).await;
        }
        let counted = |one: &Changed| format!("{} +{} −{}", a_line(&one.file, 200), one.added, one.removed);
        let can = |one: &&Changed| one.diff && !holds_secrets(&one.file);
        let shown: Vec<&Changed> = changed.iter().filter(can).take(ROWS).collect();
        let mut text = Text::default();
        text.mark("bold", &name_of(one)).put("\n");
        text.put(&count(changed.len() as u64, "{n} file", "{n} files", "{n} dosya"));
        let (added, removed) = changed.iter().fold((0, 0), |(a, r), one| (a + one.added, r + one.removed));
        text.put(&format!(" · +{added} −{removed}"));
        // What has no button stands there by its name alone.
        let others: Vec<String> =
            changed.iter().filter(|one| !shown.iter().any(|it| it.file == one.file)).map(counted).collect();
        for line in others.iter().take(ROWS) {
            text.put(&format!("\n{line}"));
        }
        if others.len() > ROWS {
            text.put(&format!("\n… +{}", others.len() - ROWS));
        }
        let keys = shown.iter().enumerate().map(|(n, one)| {
            let count = format!(" +{} −{}", one.added, one.removed);
            (format!("{}{count}", its_end(&one.file, 40)), n.to_string())
        });
        let keys: Keys = keys.map(|key| vec![key]).collect();
        let files = shown.iter().map(|one| one.file.clone()).collect();
        let message = self.asks(to, text, keys, Is::Files(session.into(), files)).await;
        if let Some(message) = message {
            self.work.kept().is_about(message, Whose::Session(session.into()));
        }
    }

    async fn pictures(self: &Arc<Self>, to: &Arc<Paired>, session: &str) {
        let Some(known) = self.known(to).await else { return };
        let its = known.sessions.into_iter().find(|one| one.id == session).map(|one| one.pictures).unwrap_or_default();
        if its.is_empty() {
            return self.says(to, gone()).await;
        }
        let its: Vec<Picture> = its.into_iter().take(ROWS).collect();
        let keys = its.iter().enumerate().map(|(n, one)| vec![(its_end(&one.file, 50), n.to_string())]).collect();
        let text = Text::plain(pick("Which one?", "Hangisi?"));
        self.asks(to, text, keys, Is::Pictures(session.into(), its)).await;
    }

    // ── A new session ────────────────────────────────────────────────────────

    async fn begin(self: &Arc<Self>, to: &Arc<Paired>, written: &str) {
        let task = match words::for_an_agent(written) {
            Ok(task) => task,
            Err(why) => return self.says(to, not(why)).await,
        };
        let Some(known) = self.known(to).await else { return };
        let agents = known.agents.into_iter().filter(|one| self.work.bench.can_be_held(&one.name)).collect();
        let Some(mut new) = New::of(task, known.places, agents, &known.last) else {
            let text = pick(
                "No agent, or no project, was found at the computer.",
                "Bilgisayarda ajan ya da proje bulunamadı.",
            );
            return self.says(to, text).await;
        };
        new.tree = self.work.bench.tree(new.place().folder.clone(), known.habits.clone()).await;
        let (text, keys) = new.shows();
        self.asks(to, text, keys, Is::New(new, known.habits)).await;
    }

    /// The press on *Start*: nothing else here starts an agent.
    fn starts(self: &Arc<Self>, to: &Arc<Paired>, message: i64, new: New, habits: Vec<(String, Habit)>) {
        let (me, to) = (self.clone(), to.clone());
        // It may wait for a pause at the computer, and what comes meanwhile doesn't wait for it.
        tauri::async_runtime::spawn(async move {
            let mut text = new.says();
            text.put("\n\n").put(pick("Starting…", "Başlıyor…"));
            me.changes_to(&to, message, &text, Vec::new(), "").await;
            let wish = Wish {
                agent: new.agent().id.clone(),
                folder: new.place().folder.clone(),
                task: new.task.clone(),
                tree: new.tree == Some(true),
            };
            let place = a_line(&new.place().name, NAME);
            let came = me.work.bench.start(wish.clone(), habits).await;
            let began = came.as_ref().ok().copied();
            let mut text = new.says();
            text.put("\n\n");
            match came {
                Ok(began) => {
                    text.put(pick(
                        "✓ It has started. What you write now goes to it.",
                        "✓ Başladı. Şimdi yazdıkların ona gider.",
                    ));
                    me.work.kept().is_about(message, Whose::Began(began));
                    me.work.pick(Whose::Began(began));
                    me.work.bench.did(Did::Started { wish, name: new.agent().name.clone() });
                }
                Err(why) => {
                    text.put(&format!("✕ {}", leaves(&why, 400)));
                }
            }
            me.changes_to(&to, message, &text, Vec::new(), "").await;
            // It may ask whether it is to trust the folder, in a terminal that nobody there sees.
            tokio::time::sleep(SILENT).await;
            if began.is_some_and(|began| me.work.bench.session_of(began).is_none()) {
                let text = say!(
                    "⚠ {name}: nothing has been heard from it yet. It may be asking something in its terminal.",
                    "⚠ {name}: ondan henüz ses çıkmadı. Terminalinde bir şey soruyor olabilir.",
                    name = place
                );
                me.says(&to, &text).await;
            }
        });
    }

    // ── A press ──────────────────────────────────────────────────────────────

    async fn press(self: &Arc<Self>, to: &Arc<Paired>, id: &str, data: &str) {
        let mut parts = data.splitn(3, ':').skip(1);
        let (word, key) = (parts.next().unwrap_or_default(), parts.next().unwrap_or_default());
        let form = self.work.kept().take(word);
        let Some(Form { word, message, at, is }) = form else {
            self.work_wrong();
            return self.heard(to, id, used_up()).await;
        };
        if !is.is_once() && !matches!(is, Is::New(..) | Is::Asks { .. } | Is::Plan { .. }) {
            self.work.kept().keep(word.clone(), message, is.clone());
        }
        let one = || key.parse::<usize>().ok();
        match is {
            Is::Pick(names, then) => {
                self.heard(to, id, "").await;
                let chosen: Vec<String> = match (key, one()) {
                    ("all", _) if matches!(then, Then::Stop) => names.into_iter().map(|(id, _)| id).collect(),
                    (_, Some(n)) => names.get(n).map(|(id, _)| id.clone()).into_iter().collect(),
                    _ => Vec::new(),
                };
                for session in chosen {
                    match &then {
                        Then::Show => self.shows(to, &session).await,
                        Then::Changes => self.changes(to, &session).await,
                        Then::Stop => self.stops(to, &session).await,
                        Then::Tell(letter) => self.tell(to, &session, letter.clone()).await,
                    }
                }
            }
            Is::Page(session) => {
                self.heard(to, id, "").await;
                match key {
                    "c" => self.changes(to, &session).await,
                    "i" => self.pictures(to, &session).await,
                    "s" => self.stops(to, &session).await,
                    _ => {}
                }
            }
            Is::Files(session, files) => {
                self.heard(to, id, "").await;
                if let Some(file) = one().and_then(|n| files.get(n)) {
                    self.hands_diff(to, &session, file).await;
                }
            }
            Is::Pictures(session, pictures) => {
                self.heard(to, id, "").await;
                if let Some(picture) = one().and_then(|n| pictures.get(n)) {
                    self.hands_picture(to, &session, picture).await;
                }
            }
            Is::Spoken { text, replied } => {
                self.heard(to, id, "").await;
                if key == "go" {
                    let mut stays = Text::default();
                    stays.mark("blockquote", &leaves_as_written(&text, WRITTEN));
                    self.changes_to(to, message, &stays, Vec::new(), "").await;
                    self.written(to, &text, None, replied).await;
                }
            }
            Is::New(mut new, habits) => {
                let pressed = new.press(key);
                // Two minutes from when it last looked as it does.
                if pressed == Pressed::Starts && at.is_over(START) {
                    self.changes_to(to, message, &new.says(), Vec::new(), "").await;
                    return self.heard(to, id, used_up()).await;
                }
                self.heard(to, id, "").await;
                match pressed {
                    Pressed::Starts => self.starts(to, message, new, habits),
                    Pressed::Stays => {
                        let mut text = new.says();
                        text.put("\n\n").put(pick("✕ Not started", "✕ Başlatılmadı"));
                        self.changes_to(to, message, &text, Vec::new(), "").await;
                    }
                    Pressed::Shows | Pressed::Elsewhere => {
                        if pressed == Pressed::Elsewhere {
                            new.tree = self.work.bench.tree(new.place().folder.clone(), habits.clone()).await;
                        }
                        // Its buttons have another word with every look it has: one starts only what stands above it.
                        let (text, keys) = new.shows();
                        let Some(word) = fresh_word() else { return };
                        self.work.kept().keep(word.clone(), message, Is::New(new, habits));
                        self.changes_to(to, message, &text, keys, &word).await;
                    }
                    // As old as it was.
                    Pressed::Nothing => {
                        self.work.kept().forms.push_back(Form { word, message, at, is: Is::New(new, habits) });
                    }
                }
            }
            Is::Asks { request, session, mut form } => {
                self.heard(to, id, "").await;
                let step = form.press(key);
                self.stepped(to, (word, message), (request, session, form), step).await;
            }
            Is::Plan { request, session, may } => {
                let reply = match key {
                    "y" if may => Some(Reply::Approve),
                    "n" => Some(Reply::Back(String::new())),
                    _ => None,
                };
                self.heard(to, id, "").await;
                let done = match reply {
                    Some(reply) => self.responds(to, &request, &session, reply).await,
                    None => false,
                };
                if !done {
                    self.work.kept().keep(word, message, Is::Plan { request, session, may });
                }
            }
        }
    }

    async fn stepped(
        self: &Arc<Self>,
        to: &Arc<Paired>,
        (word, message): (String, i64),
        (request, session, mut form): (String, String, Asking),
        step: Step,
    ) {
        let asks = |form| Is::Asks { request: request.clone(), session: session.clone(), form };
        match step {
            Step::Nothing => self.work.kept().keep(word, message, asks(form)),
            Step::Shows => {
                let (text, keys) = form.shows();
                self.work.kept().keep(word.clone(), message, asks(form));
                self.changes_to(to, message, &text, keys, &word).await;
            }
            Step::Done(answers) => {
                if !self.responds(to, &request, &session, Reply::Answers(answers)).await {
                    form.back();
                    self.work.kept().keep(word, message, asks(form));
                }
            }
        }
    }

    /// An agent's question or plan gets its answer. False: it still waits for one.
    async fn responds(self: &Arc<Self>, to: &Arc<Paired>, request: &str, session: &str, reply: Reply) -> bool {
        // An answer is a word to that session like any other.
        if self.work.bench.waits_for_a_hold(session) {
            let text = pick(
                "⏸ First its request has to be answered at the computer.",
                "⏸ Önce isteğine bilgisayarda cevap verilmeli.",
            );
            self.says_of(to, session, text).await;
            return false;
        }
        let text = match &reply {
            Reply::Answers(answers) => answers.values().filter_map(Value::as_str).collect::<Vec<_>>().join(" · "),
            Reply::Approve => String::new(),
            Reply::Back(text) => text.clone(),
        };
        match self.work.bench.respond(request, reply) {
            Ok(()) => {
                self.work.bench.did(Did::Answered { session: session.into(), text });
                true
            }
            Err("not_pending") => {
                self.says(to, pick("It is no longer waiting.", "Bu istek artık beklemiyor.")).await;
                true
            }
            Err(_) => {
                let text =
                    pick("This one is answered only at the computer.", "Buna yalnızca bilgisayarda cevap verilir.");
                self.says(to, text).await;
                false
            }
        }
    }

    // ── Files ────────────────────────────────────────────────────────────────

    async fn hands_diff(self: &Arc<Self>, to: &Arc<Paired>, session: &str, file: &str) {
        let diff = if holds_secrets(file) { None } else { self.work.bench.diff(session.into(), file.into()).await };
        let Some(diff) = diff.filter(|diff| !diff.trim().is_empty()) else { return self.says(to, gone()).await };
        let text = format!("--- {file}\n+++ {file}\n{diff}\n");
        let Ok(safe) = tauri::async_runtime::spawn_blocking(move || as_it_may_go(&text)).await else { return };
        let name = a_line(&its_end(file, 80).replace('…', ""), 80);
        let sent = self.line.hand_text(to, &format!("{name}.diff.txt"), &safe).await;
        self.handed(to, session, sent).await;
    }

    async fn hands_picture(self: &Arc<Self>, to: &Arc<Paired>, session: &str, picture: &Picture) {
        let bytes = self.work.bench.picture(session.into(), picture.id.clone()).await;
        let Some(bytes) = bytes.filter(|bytes| bytes.len() <= parcel::MOST_OUT) else {
            return self.says(to, gone()).await;
        };
        let sent = self.line.hand_picture(to, &picture.file, &bytes).await;
        self.handed(to, session, sent).await;
    }

    async fn handed(self: &Arc<Self>, to: &Arc<Paired>, session: &str, sent: Result<i64, Trouble>) {
        match sent {
            Ok(message) => self.work.kept().is_about(message, Whose::Session(session.into())),
            Err(why) => {
                log::line(format!("phone: a file didn't go: {}", why.code()));
                self.says(to, pick("The file didn't go through.", "Dosya gönderilemedi.")).await;
            }
        }
    }

    // ── What goes there ──────────────────────────────────────────────────────

    /// Sends a message, and says its number there.
    async fn posts(&self, to: &Paired, text: &Text, markup: Option<Value>) -> Option<i64> {
        let sent = self.line.post(to, text, markup).await;
        self.trouble(sent.as_ref().err().copied());
        sent.ok()
    }

    async fn says(&self, to: &Paired, text: &str) {
        let _ = self.posts(to, &Text::plain(text), None).await;
    }

    /// The same of a session: a reply to it goes there.
    async fn says_of(&self, to: &Paired, session: &str, text: &str) {
        if let Some(message) = self.posts(to, &Text::plain(text), None).await {
            self.work.kept().is_about(message, Whose::Session(session.into()));
        }
    }

    /// A message with buttons.
    async fn asks(&self, to: &Paired, text: Text, keys: Keys, is: Is) -> Option<i64> {
        let word = fresh_word()?;
        let message = self.posts(to, &text, markup(keys, &word)).await?;
        self.work.kept().keep(word, message, is);
        Some(message)
    }

    async fn changes_to(&self, to: &Paired, message: i64, text: &Text, keys: Keys, word: &str) {
        let mut body = json!({
            "chat_id": to.chat, "message_id": message, "text": text.text, "entities": text.marks,
            "link_preview_options": { "is_disabled": true },
        });
        if let Some(markup) = markup(keys, word) {
            body["reply_markup"] = markup;
        }
        let _ = self.line.ask::<Value>(&to.token, "editMessageText", &body).await;
    }

    /// The press was heard: the phone shows that until somebody says so.
    async fn heard(&self, to: &Paired, id: &str, text: &str) {
        let body = json!({ "callback_query_id": id, "text": text });
        let _ = self.line.ask::<Value>(&to.token, "answerCallbackQuery", &body).await;
    }

    // ── What an agent asks ───────────────────────────────────────────────────

    /// The message with a request in it is about its session: a reply goes there.
    pub(super) fn work_about(&self, message: i64, session: &str) {
        if !session.is_empty() {
            self.work.kept().is_about(message, Whose::Session(session.into()));
        }
    }

    /// An agent's question or plan goes there when nobody has answered it here for `after`, and its message shrinks when
    /// it is over.
    pub(super) async fn carry_form(self: Arc<Self>, waits: Waits, after: Duration, mut over: oneshot::Receiver<End>) {
        if tokio::time::timeout(after, &mut over).await.is_ok() {
            return;
        }
        let (Some(to), Some(word)) = (self.paired().await, fresh_word()) else { return };
        let Waits { request, session, project, text, keys, is } = waits;
        let sent = self.posts(&to, &text, markup(keys, &word)).await;
        let Some(id) = sent else { return };
        log::line(format!("id={request} sent to the phone"));
        {
            let mut kept = self.work.kept();
            kept.is_about(id, Whose::Session(session));
            kept.keep(word.clone(), id, is);
        }
        let stands = Stands { to, id, asked: false, about: project };
        self.kept().stands.insert(word.clone(), stands.clone());
        self.clone().listen();
        let end = over.await.unwrap_or(End { decision: "none".into(), by: String::new() });
        self.work.kept().forms.retain(|form| form.message != id);
        self.shrinks(&word, &stands, &end).await;
    }

    /// An agent has ended its turn with a question: that goes there, and a reply is its answer.
    pub(super) async fn work_asks(self: &Arc<Self>, session: &str, project: &str, agent: &str, asks: &str) -> bool {
        if !self.work.bench.is_on() || !self.work.may_come() {
            return false;
        }
        let Some(to) = self.paired().await else { return false };
        let mut text = Text::default();
        text.mark("bold", &a_line(project, NAME)).put("\n").put(&say!(
            "{agent} has a question for you.",
            "{agent} sana bir soru soruyor.",
            agent = a_line(agent, NAME)
        ));
        text.put("\n\n").mark("blockquote", &ends(asks, ASKS));
        let can = self.work.bench.can_be_held(agent) && self.work.bench.reaches(session.into()).await;
        text.put("\n\n").put(if can {
            pick("Reply to this message to answer it.", "Cevap vermek için bu mesajı yanıtla.")
        } else {
            pick("It is waiting at the computer.", "Cevabını bilgisayarda bekliyor.")
        });
        let Some(message) = self.posts(&to, &text, None).await else { return false };
        self.work.kept().is_about(message, Whose::Session(session.into()));
        true
    }
}

/// What an agent asks, as far as it takes to ask it there.
pub(super) struct Asks {
    pub request: String,
    /// "question" or "plan".
    pub kind: &'static str,
    /// The agent's name; empty for Claude Code.
    pub agent: String,
    pub project: String,
    pub input: Value,
    pub session: String,
    pub cwd: String,
}

/// An agent's question or plan, as it goes there.
pub(super) struct Waits {
    request: String,
    session: String,
    /// What is left of it once it is over.
    project: String,
    text: Text,
    keys: Keys,
    is: Is,
}

impl Waits {
    /// None: it can't be answered there, and is announced as it is without the switch. Reading a plan takes a moment.
    pub(super) fn of(Asks { request, kind, agent, project, input, session, cwd }: Asks) -> Option<Self> {
        let who = if agent.is_empty() { "Claude Code" } else { &agent };
        let project = a_line(&project, NAME);
        if kind == "question" {
            let form = Asking::of(&input, who, &project)?;
            let (text, keys) = form.shows();
            let is = Is::Asks { request: request.clone(), session: session.clone(), form };
            return Some(Self { request, session, project, text, keys, is });
        }
        let plan = input["plan"].as_str().filter(|plan| !plan.trim().is_empty())?;
        let shown = leaves(plan, PLAN);
        // All of it stands there, and nothing was taken out of it, nor anything that nobody sees.
        let is_whole = shown == plan.replace("\r\n", "\n").replace('\t', " ").trim();
        let may = is_whole && super::may_approve(&input, &cwd);
        let mut text = Text::default();
        text.mark("bold", &project).put("\n");
        text.put(&say!("{agent} has a plan for you.", "{agent} bir plan hazırladı.", agent = who));
        text.put("\n\n").mark("blockquote", &shown).put("\n\n");
        if !may {
            text.put(pick("This plan is approved only at the computer.", "Bu plan yalnızca bilgisayarda onaylanır."))
                .put("\n");
        }
        text.put(pick("Reply to say what should be different.", "Neyin farklı olmasını istediğini yanıt olarak yaz."));
        let mut row: Vec<Key> = vec![(pick("✕ Deny", "✕ Reddet").into(), "n".into())];
        if may {
            row.push((pick("✓ Approve", "✓ Onayla").into(), "y".into()));
        }
        let is = Is::Plan { request: request.clone(), session: session.clone(), may };
        Some(Self { request, session, project, text, keys: vec![row], is })
    }
}

// ── In words ──────────────────────────────────────────────────────────────────

fn markup(keys: Keys, word: &str) -> Option<Value> {
    let key = |(text, key): &Key| json!({ "text": text, "callback_data": format!("{MARK}:{word}:{key}") });
    let rows: Vec<Vec<Value>> = keys.iter().map(|row| row.iter().map(key).collect()).collect();
    (!rows.is_empty()).then(|| json!({ "inline_keyboard": rows }))
}

fn name_of(one: &Session) -> String {
    let name = a_line(&one.name, NAME);
    if name.is_empty() {
        "Nobi".into()
    } else {
        name
    }
}

fn sign(is: &str) -> &'static str {
    match is {
        "works" => "●",
        "waits" | "asks" | "elsewhere" => "◐",
        "done" => "✓",
        "failed" => "✗",
        _ => "○",
    }
}

/// A path's end: that is what tells it from the others.
fn its_end(file: &str, most: usize) -> String {
    let line = a_line(file, 400);
    let count = line.chars().count();
    if count <= most {
        return line;
    }
    format!("…{}", line.chars().skip(count - most + 1).collect::<String>())
}

/// Whether the engine knows a file as one that holds secrets, by its name.
fn holds_secrets(file: &str) -> bool {
    let reads = super::plan::judged("Read", &json!({ "file_path": file }), "");
    reads.level >= Level::High || reads.findings.iter().any(|found| found.category == "secrets")
}

/// A diff without what nobody sees and with its secrets masked, as much of it as goes. Its blanks stay as they are.
fn as_it_may_go(text: &str) -> String {
    let seen = |c: &char| matches!(c, '\n' | '\t') || !crate::risk::is_hidden(*c);
    // Of a very long one twice as much is looked at, and where that ends a secret may be cut in two.
    let head = &text[..text.floor_char_boundary(2 * DIFF)];
    let mut safe = crate::given::words::masked(&crate::redact::redact(&head.chars().filter(seen).collect::<String>()));
    let sure = if head.len() < text.len() { safe.len().saturating_sub(4_096) } else { safe.len() };
    if sure.min(DIFF) < safe.len() {
        safe.truncate(safe.floor_char_boundary(sure.min(DIFF)));
        safe.push_str("\n…\n");
    }
    safe
}

fn not(why: Not) -> &'static str {
    match why {
        Not::Empty => pick("It is empty.", "Mesaj boş."),
        Not::TooLong => pick("It is too long.", "Mesaj çok uzun."),
        Not::Command => pick("Commands don't go to an agent from here.", "Buradan bir ajana komut gitmez."),
    }
}

fn over() -> &'static str {
    pick("That session is over.", "Bu oturum kapandı.")
}

fn gone() -> &'static str {
    pick("It isn't there any more.", "Artık yerinde değil.")
}

fn used_up() -> &'static str {
    pick("That button no longer works.", "Bu düğme artık geçmiyor.")
}

fn too_large() -> &'static str {
    pick("That can't go along: it is too large, or isn't a picture.", "Bu gidemez: çok büyük ya da resim değil.")
}

fn nowhere(name: &str) -> String {
    say!("✕ {name}: nothing can be sent to it from here", "✕ {name}: buradan yazılamıyor", name = name)
}

fn not_now(name: &str) -> String {
    say!("✕ {name}: nothing can be sent to it just now", "✕ {name}: şu an yazılamıyor", name = name)
}

fn first(name: &str) -> String {
    say!(
        "⏸ {name}: first its request has to be answered at the computer.",
        "⏸ {name}: önce isteğine bilgisayarda cevap verilmeli.",
        name = name
    )
}

fn too_many(name: &str) -> String {
    say!("✕ {name}: two messages are waiting already", "✕ {name}: zaten iki mesaj bekliyor", name = name)
}

/// What is left to say where a form was filled in from there.
pub(super) fn closes(decision: &str) -> &'static str {
    if decision == "allow" {
        pick("✓ Answered", "✓ Cevaplandı")
    } else {
        pick("✕ Sent back", "✕ Geri gönderildi")
    }
}

#[cfg(test)]
mod tests;
