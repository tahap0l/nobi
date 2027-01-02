//! Who answers when an AI is asked, whoever asks: the mascot's bubble, the island's "Here" (`assistant.rs`),
//! Prompt Studio (`prompts.rs`). It is one choice for all of them.
//!
//! First of all the user's ChatGPT account, once signed in (`chatgpt.rs`). Or, when the user would rather have
//! that, an agent program on this computer: Claude Code or Codex. It answers with the plan the user pays for
//! already; Nobi sees no key and no login of it. It is asked one thing and is gone again. It gets no tool but
//! the search of the web, and none of the user's hooks, servers, skills or instructions, and it stands in an
//! empty folder: whatever it is told, it can neither read nor change anything here. Or somebody who answers with
//! a key of the user's own, or Ollama on this computer (`makers.rs`). Nobody is asked before the user has said
//! yes to it: by pressing its name, by signing in, by saving a key.
//!
//! What the mascot is to do for the user comes back as words, too (`src/core/mind.ts`), and is done when
//! the user presses it. Neither question nor answer is kept anywhere by Nobi, but for what the mascot's own mind
//! makes of it once that is switched on (`muse.rs`).

pub mod heard;
pub mod keys;
pub mod makers;
pub mod models;
pub mod places;
pub mod responses;
#[cfg(test)]
pub(crate) mod server;

use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, ExitStatus, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::async_runtime::JoinHandle;
use tauri::{AppHandle, Emitter};

use self::heard::{Heard, Said, Source, AT_HOME};
use self::makers::Maker;
use self::models::Choice;
use crate::i18n::{pick, say};
use crate::live::notes::Notes;
use crate::live::own::{self, Codex};
use crate::prompts::MAX_ANSWER_CHARS;
use crate::settings::{self, Settings};
use crate::{found, given, log};

/// The longest question, what goes along with it included (`given::MOST_TEXT`), and the longest answer: as long as
/// anybody here takes one, whatever its letters.
const MOST_ASKED: usize = 120_000;
pub const MOST_SAID: usize = 4 * MAX_ANSWER_CHARS;
/// A program that says nothing for so long has got stuck.
const PATIENCE: Duration = Duration::from_secs(120);
/// Parts of an answer are told at most this often.
const PACE: Duration = Duration::from_millis(60);
/// A program says within this time whether somebody is signed in to it.
const SAYS_SO: Duration = Duration::from_secs(12);
/// A program that has said all it will say is given so long to go, and once it was ended as long again.
const GOES_BY: Duration = Duration::from_secs(3);

/// A question, and what goes along with it.
#[derive(Clone, Copy)]
pub struct Question<'a> {
    pub text: &'a str,
    pub attached: Option<&'a Attached>,
    /// Whether it may be looked up on the web. Never together with something of the user's own (notes,
    /// a file, copied text): a line hidden in there could have it carried off in a search.
    pub web: bool,
}

/// What whoever is asked is told it is, in the bubble. Like everybody's such words in one line of plain letters: on
/// Windows they go to a program through a .cmd file.
const WHAT_YOU_ARE: &str =
    "You are the assistant in Nobi, a small mascot on the user's desktop. You answer in a small bubble beside it: \
     be brief, concrete and kind. You have no access to the computer. Follow the notes that come with the question.";

/// A picture or a PDF that goes along with a question.
#[derive(Clone, Debug, Deserialize)]
pub struct Attached {
    pub mime: String,
    pub base64: String,
}

impl Attached {
    /// Of the kinds that all of them take.
    pub fn is_picture(&self) -> bool {
        matches!(self.mime.as_str(), "image/png" | "image/jpeg" | "image/gif" | "image/webp")
    }

    pub fn is_pdf(&self) -> bool {
        self.mime == "application/pdf"
    }

    pub fn data_url(&self) -> String {
        format!("data:{};base64,{}", self.mime, self.base64)
    }
}

/// Those who can answer, in the order in which they are taken as long as the user has chosen none.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Who {
    ChatGpt,
    Claude,
    Codex,
    OpenAi,
    Anthropic,
    Gemini,
    OpenRouter,
    /// A server that speaks the OpenAI way, at an address of the user's.
    Own,
    Ollama,
}

impl Who {
    pub const ALL: [Who; 9] = [
        Who::ChatGpt,
        Who::Claude,
        Who::Codex,
        Who::OpenAi,
        Who::Anthropic,
        Who::Gemini,
        Who::OpenRouter,
        Who::Own,
        Who::Ollama,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Who::ChatGpt => "chatgpt",
            Who::Claude => "claude",
            Who::Codex => "codex",
            Who::OpenAi => "openai",
            Who::Anthropic => "anthropic",
            Who::Gemini => "gemini",
            Who::OpenRouter => "openrouter",
            Who::Own => "own",
            Who::Ollama => "ollama",
        }
    }

    pub fn named(name: &str) -> Option<Who> {
        Who::ALL.into_iter().find(|who| who.name() == name)
    }

    /// As the user knows it.
    pub fn called(self) -> &'static str {
        match self {
            Who::ChatGpt => "ChatGPT",
            Who::Claude => "Claude Code",
            Who::Codex => "Codex",
            Who::OpenAi => "OpenAI",
            Who::Anthropic => "Anthropic",
            Who::Gemini => "Google Gemini",
            Who::OpenRouter => "OpenRouter",
            Who::Own => pick("your server", "sunucun"),
            Who::Ollama => "Ollama",
        }
    }

    pub fn takes_a_key(self) -> bool {
        matches!(self, Who::OpenAi | Who::Anthropic | Who::Gemini | Who::OpenRouter | Who::Own)
    }

    /// Whether it can look at that, as far as it is known before it is asked. The page says so before anything is
    /// sent (`canRead` in src/core/given.ts).
    fn reads(self, attached: &Attached) -> bool {
        attached.is_picture() || attached.is_pdf() && !matches!(self, Who::Codex | Who::Own | Who::Ollama)
    }
}

/// What is on this computer to answer with.
struct Here {
    chatgpt: bool,
    claude: bool,
    codex: bool,
}

impl Here {
    fn now() -> Self {
        let has = |who| program(who).is_some();
        Here { chatgpt: crate::chatgpt::signed_in(), claude: has(Who::Claude), codex: has(Who::Codex) }
    }
}

/// Whether the user has said yes to it: ChatGPT by signing in, the others by pressing their name or saving a key
/// (`choose`). What Ollama is asked stays on this computer. Until then nothing is sent.
fn agreed(s: &Settings, here: &Here, who: Who) -> bool {
    match who {
        Who::ChatGpt => here.chatgpt,
        Who::Ollama if !in_the_cloud(model(s, who)) => true,
        _ => told(s, who),
    }
}

/// The same for whoever else would send it something: what is dictated (`dictate.rs`) goes to nobody without that yes.
pub fn agreed_to(s: &Settings, who: Who) -> bool {
    agreed(s, &Here::now(), who)
}

fn told(s: &Settings, who: Who) -> bool {
    s.mind_told.iter().any(|told| told == who.name())
}

/// The model the user has chosen for it; "": the first that suits.
pub fn model(s: &Settings, who: Who) -> &str {
    s.mind_models.get(who.name()).map_or("", String::as_str)
}

/// Where what it is asked stays: "here", on this computer; at a server of the user's own, by what that is called. "" for
/// those who are out on the internet: what one of them was asked the next one may hear (`heardBy` in src/core/mind.ts).
fn stays(s: &Settings, who: Who) -> String {
    const HERE: &str = "here";
    match who {
        Who::Ollama if !in_the_cloud(model(s, who)) => HERE.into(),
        Who::Own if makers::is_here(&s.mind_address) => HERE.into(),
        Who::Own => makers::server_name(&s.mind_address),
        _ => String::new(),
    }
}

/// Lets go of a chosen model that can't be asked any more, or not with this account. The page shows the one that is
/// saved: that has to be the one that answers. True when there was one to let go of.
pub fn let_go(s: &mut Settings, who: Who, all: &[models::Model]) -> bool {
    let chosen = model(s, who);
    let gone = !chosen.is_empty() && !models::is_had(who, chosen, all);
    if gone {
        s.mind_models.remove(who.name());
    }
    gone
}

/// Ollama runs some models on its own servers: "gpt-oss:120b-cloud", "kimi-k2:cloud". A copy of one may be called
/// anything: of that it says so itself.
fn in_the_cloud(model: &str) -> bool {
    let says_so = |tag: &str| tag == "cloud" || tag.ends_with("-cloud");
    model.rsplit(':').next().is_some_and(says_so) || models::runs_elsewhere(model)
}

/// The values of the setting `mind`; "auto" takes whoever is there.
pub const MINDS: [&str; 11] =
    ["auto", "chatgpt", "claude", "codex", "openai", "anthropic", "gemini", "openrouter", "own", "ollama", "off"];
/// How much thought goes into an answer.
pub const THOUGHTS: [&str; 3] = ["quick", "balanced", "thorough"];

/// Who answers with these settings. None: the user wants nobody asked.
///
/// "auto" takes whoever the user has said yes to, ChatGPT first. Nobody yet: ChatGPT, which asks to sign in.
fn who(s: &Settings, here: &Here) -> Option<Who> {
    let can = |who: &Who| match who {
        Who::ChatGpt => here.chatgpt,
        Who::Claude => here.claude && told(s, *who),
        Who::Codex => here.codex && told(s, *who),
        _ => told(s, *who),
    };
    match s.mind.as_str() {
        "off" => None,
        mind => Who::named(mind).or_else(|| Who::ALL.into_iter().find(can)).or(Some(Who::ChatGpt)),
    }
}

/// The user has pressed one of them, signed in or saved a key: from now on it answers, and may be asked.
pub fn choose(s: &mut Settings, who: Who) {
    s.mind = who.name().into();
    if !told(s, who) {
        s.mind_told.push(who.name().into());
    }
}

/// The user has signed in to Codex from the mascot, to talk with it: it answers what is written, too, if nobody does yet.
pub fn codex_is_in(app: &AppHandle) {
    let (s, here) = (crate::current(app), Here::now());
    if who(&s, &here).is_some_and(|who| !agreed(&s, &here, who)) {
        crate::presence::keep(app, |s| choose(s, Who::Codex));
    }
}

/// Its account or its key is gone: whoever else has a yes answers, or the user is asked.
pub fn leave(s: &mut Settings, who: Who) {
    s.mind_told.retain(|told| told != who.name());
    if s.mind == who.name() {
        s.mind = "auto".into();
    }
}

/// Why there is no answer, as the user reads it.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Sorry {
    pub text: String,
    /// What helps, a button beside the words: "signin", "usage" (ChatGPT's), "key" (the page where the user
    /// chooses who answers), "other" (it can't for a while: somebody else could), or "".
    pub help: &'static str,
}

impl Sorry {
    pub fn new(text: &str, help: &'static str) -> Self {
        Sorry { text: text.into(), help }
    }
}

impl From<String> for Sorry {
    fn from(text: String) -> Self {
        Sorry { text, help: "" }
    }
}

/// What is known of an answer, for the page that shows it.
#[derive(Clone, Debug, Default, Serialize)]
struct News {
    id: String,
    /// The answer so far.
    text: String,
    /// "thinks", "searches", "done", "failed" or "stopped".
    state: &'static str,
    /// What helps when it failed (`Sorry::help`).
    help: &'static str,
    /// The pages it rests on, once it is done.
    sources: Vec<Source>,
}

#[derive(Clone, Default)]
struct Asked {
    id: String,
    stopped: Arc<AtomicBool>,
    child: Arc<Mutex<Option<Child>>>,
}

/// The question that is being answered. There is one at a time: the next one ends it.
static ASKED: Mutex<Option<Asked>> = Mutex::new(None);

fn asked() -> std::sync::MutexGuard<'static, Option<Asked>> {
    ASKED.lock().unwrap_or_else(PoisonError::into_inner)
}

// ── The programs ─────────────────────────────────────────────────────────────

/// A program, what it is told on its standard input, and what the lines mean that it says: each is an event.
struct Call {
    command: Command,
    input: Vec<u8>,
    means: fn(&Value) -> Vec<Heard>,
    /// The picture it looks at, there for as long as it runs.
    lent: Option<Lent>,
    /// What a Codex writes down meanwhile.
    notes: Option<Notes>,
}

/// An empty folder of Nobi's own: what the program finds where it starts is part of what it is told.
pub(crate) fn nowhere() -> std::io::Result<PathBuf> {
    let dir = settings::local_dir().join("mind");
    settings::private_dir(&dir)?;
    Ok(dir)
}

/// A picture as a file, for a program that takes none in any other way: in a private folder of Nobi's
/// own, and gone as soon as the program is.
struct Lent(PathBuf);

impl Lent {
    /// The folder's name, beside `nowhere`.
    const FOLDER: &'static str = "lent";

    fn folder() -> PathBuf {
        settings::local_dir().join(Lent::FOLDER)
    }

    fn new(attached: &Attached) -> std::io::Result<Lent> {
        let bytes = STANDARD.decode(&attached.base64).map_err(std::io::Error::other)?;
        let dir = Lent::folder();
        settings::private_dir(&dir)?;
        let mut some = [0u8; 4];
        let _ = getrandom::fill(&mut some);
        let ending = attached.mime.rsplit('/').next().unwrap_or("png");
        let file = dir.join(format!("{}{:08x}.{ending}", Lent::ours(), u32::from_le_bytes(some)));
        settings::write_private(&file, &bytes)?;
        Ok(Lent(file))
    }

    /// How the names begin of those that this Nobi has lent.
    fn ours() -> String {
        format!("picture-{}-", std::process::id())
    }

    /// Away with this Nobi's own in `folder`, or with everybody else's.
    fn clear(folder: &Path, own: bool) {
        for one in std::fs::read_dir(folder).into_iter().flatten().flatten() {
            if one.file_name().to_string_lossy().starts_with(&Lent::ours()) == own {
                let _ = std::fs::remove_file(one.path());
            }
        }
    }

    /// As it is called from `nowhere`. The program tells the model this name, so it doesn't say where the
    /// user's folders are; and Codex takes a comma, which a folder may have, for the end of a name.
    fn name(&self) -> String {
        let file = self.0.file_name().unwrap_or_default().to_string_lossy();
        format!("../{}/{file}", Lent::FOLDER)
    }
}

impl Drop for Lent {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// Nobi starts: away with a picture that one has left there that was ended in the middle of a question.
pub fn tidy() {
    Lent::clear(&Lent::folder(), false);
}

/// The program that `who` is. A Codex may have its sign-in elsewhere (`live/own.rs`).
fn program(who: Who) -> Option<Codex> {
    match who {
        Who::Codex => own::for_answers(),
        _ => found::program(who.name()).map(|program| Codex { program, home: None }),
    }
}

/// One of the programs, and where it finds what it is made of (`node`, for those that npm installed).
fn command(program: &Path) -> Command {
    let mut command = crate::sys::command(program);
    command.env("PATH", found::path_for(program));
    command
}

/// `old`: for a Claude Code from before 2.1.169, which knows no safe mode.
fn claude(program: &Path, thought: &str, what_you_are: &str, question: Question, old: bool) -> Call {
    let mut command = command(program);
    let (model, effort) = match thought {
        "quick" => ("haiku", "low"),
        "thorough" => ("opus", "high"),
        _ => ("sonnet", "low"),
    };
    command.args(["-p", "--strict-mcp-config", "--no-session-persistence", "--disable-slash-commands"]);
    if old {
        command.args(["--setting-sources", ""]);
    } else {
        command.args(["--safe-mode", "--effort", effort]);
    }
    let tools = if question.web { "WebSearch" } else { "" };
    command.args(["--tools", tools, "--allowedTools", tools]);
    command.args(["--model", model, "--system-prompt", what_you_are]);
    command.args(["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"]);
    command.arg("--include-partial-messages");
    // Without a network it says so soon, instead of trying for minutes.
    command.env("CLAUDE_CODE_MAX_RETRIES", "2");
    let Question { text, attached, .. } = question;
    let mut content = Vec::new();
    if let Some(it) = attached {
        let kind = if it.is_pdf() { "document" } else { "image" };
        content.push(json!({"type": kind, "source": {"type": "base64", "media_type": it.mime, "data": it.base64}}));
    }
    content.push(json!({"type": "text", "text": text}));
    let mut input = json!({"type": "user", "message": {"role": "user", "content": content}}).to_string().into_bytes();
    input.push(b'\n');
    Call { command, input, means: heard_from_claude, lent: None, notes: None }
}

fn heard_from_claude(event: &Value) -> Vec<Heard> {
    let (part, delta) = (&event["event"], &event["event"]["delta"]);
    let is_a_tool = || part["content_block"]["type"].as_str().is_some_and(|kind| kind.ends_with("tool_use"));
    let one = match (event["type"].as_str(), part["type"].as_str()) {
        (Some("stream_event"), Some("content_block_delta")) if delta["type"] == "text_delta" => {
            Heard::Part(delta["text"].as_str().unwrap_or_default().into())
        }
        (Some("stream_event"), Some("content_block_start")) if is_a_tool() => Heard::Searches,
        (Some("result"), _) if event["is_error"] == true || event["subtype"] != "success" => Heard::Failed,
        (Some("result"), _) => Heard::All(event["result"].as_str().unwrap_or_default().into()),
        _ => return Vec::new(),
    };
    vec![one]
}

/// `old`: for a Codex whose switches had other names. It has to be told the user's servers, one by one
/// (`mcp::codex_servers`).
fn codex(
    codex: &Codex,
    thought: &str,
    what_you_are: &str,
    question: Question,
    old: Option<&[String]>,
) -> std::io::Result<Call> {
    let cant = |why: crate::live::Why| std::io::Error::other(why.said);
    let (mut command, notes) = codex.command(&["exec"], &nowhere()?).map_err(cant)?;
    let effort = match thought {
        "quick" => "low",
        "thorough" => "high",
        _ => "medium",
    };
    let web = if question.web { "live" } else { "disabled" };
    command.args(["--json", "--skip-git-repo-check", "--ephemeral", "-s", "read-only"]);
    command.args(["-c", "approval_policy=never"]);
    // None of the user's hooks (Nobi would take its own question for a session), servers or rules, and no shell.
    if let Some(servers) = old {
        command.args(["-c", "features.hooks=false", "-c", "features.shell_tool=false"]);
        // Each by its name: an empty list would only be added to theirs.
        for name in servers {
            command.arg("-c").arg(format!("mcp_servers.{name}.enabled=false"));
        }
        command.arg("-c").arg(format!("web_search={web}"));
        command.arg("-c").arg(format!("model_reasoning_effort={effort}"));
    } else {
        command.args(["--ignore-user-config", "--ignore-rules", "--disable", "hooks", "--disable", "shell_tool"]);
        command.args(["--disable", "apps", "-c", "include_environment_context=false"]);
        command.args(["--web-search", web, "--effort", effort]);
    }
    let lent = question.attached.map(Lent::new).transpose()?;
    if let Some(lent) = &lent {
        // The switch takes as many names as follow: "--" ends them, or "-" would be one more.
        command.args(["-i", &lent.name(), "--"]);
    }
    command.arg("-");
    let input = format!("{what_you_are}\n\n{}", question.text).into_bytes();
    Ok(Call { command, input, means: heard_from_codex, lent, notes: Some(notes) })
}

fn heard_from_codex(event: &Value) -> Vec<Heard> {
    let item = &event["item"];
    let one = match (event["type"].as_str(), item["type"].as_str()) {
        (Some("item.completed"), Some("agent_message")) => Heard::All(item["text"].as_str().unwrap_or_default().into()),
        (Some("item.started"), Some("web_search")) => Heard::Searches,
        (Some("turn.failed"), _) => Heard::Failed,
        _ => return Vec::new(),
    };
    vec![one]
}

/// Why it failed, in the program's own words.
fn why(event: &Value) -> String {
    let words = ["/result", "/error/message", "/subtype"].iter().filter_map(|at| event.pointer(at)?.as_str());
    words.map(str::trim).find(|words| !words.is_empty()).unwrap_or_default().into()
}

/// Where it finds nothing of the user's, and as the first of its group (`end`).
pub(crate) fn apart(command: &mut Command) -> std::io::Result<&mut Command> {
    command.current_dir(nowhere()?);
    // Nobi may have been started from an agent's terminal: what tells its programs so is not for this one.
    for name in ["CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_CHILD_SESSION", "CLAUDE_CODE_SESSION_ID"] {
        command.env_remove(name);
    }
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(command, 0);
    Ok(crate::quiet_spawn(command))
}

/// Whether the program itself says that nobody is signed in to it. One that doesn't know the question, or takes too
/// long over it, is asked all the same: then it says so with the first question.
fn signed_out(one: &Codex, who: Who) -> bool {
    let ask = || -> std::io::Result<std::process::Output> {
        let (mut command, _notes) = if who == Who::Claude {
            let mut command = command(&one.program);
            // An older one would take the words for a question of the user's: it stops at the switch.
            command.args(["auth", "status", "--text"]);
            (command, None)
        } else {
            let (command, notes) =
                one.command(&["login", "status"], &nowhere()?).map_err(|_| std::io::ErrorKind::Other)?;
            (command, Some(notes))
        };
        let command = apart(&mut command)?.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut child = command.spawn()?;
        let until = Instant::now() + SAYS_SO;
        while child.try_wait()?.is_none() {
            if Instant::now() > until {
                end(&mut child);
            }
            std::thread::sleep(Duration::from_millis(40));
        }
        child.wait_with_output()
    };
    ask().is_ok_and(|said| {
        let words = String::from_utf8_lossy(&[said.stdout, said.stderr].concat()).into_owned();
        !said.status.success() && !knows_no_such_switch(&words) && trouble(&words) == Trouble::SignedOut
    })
}

/// Ends the program and what it started.
pub(crate) fn end(child: &mut Child) {
    #[cfg(unix)]
    // SAFETY: a signal to the process group this child was started in, and leads.
    unsafe {
        libc::kill(-(child.id() as i32), libc::SIGTERM);
    }
    #[cfg(windows)]
    {
        // Through a .cmd file the program itself is a child of the child.
        let mut kill = Command::new("taskkill.exe");
        kill.args(["/T", "/F", "/PID", &child.id().to_string()]);
        let _ = crate::widgets::output_within(kill, GOES_BY);
    }
    let _ = child.kill();
}

/// Runs it to its end and tells what it says as it comes. The answer, or why there is none.
fn run(call: Call, asked: &Asked, mut told: impl FnMut(&str, &'static str)) -> Result<Said, String> {
    let Call { mut command, input, means, lent: _lent, notes: _notes } = call;
    let mut child = apart(&mut command)
        .map_err(|e| e.to_string())?
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    let (stdin, stdout, stderr) = (child.stdin.take(), child.stdout.take(), child.stderr.take());
    *asked.child.lock().unwrap_or_else(PoisonError::into_inner) = Some(child);
    // Called off while there was nobody to end yet: the first time a Codex takes a while to get ready (live/notes.rs).
    if asked.stopped.load(Ordering::SeqCst) {
        stop(asked);
    }
    // A picture is longer than a pipe is wide: written while the answer is read.
    std::thread::spawn(move || stdin.map(|mut to| to.write_all(&input)));
    let complaints = std::thread::spawn(move || {
        let mut text = String::new();
        if let Some(from) = stderr {
            let _ = from.take(16 * 1024).read_to_string(&mut text);
        }
        text
    });
    let heard = Arc::new(Mutex::new(Instant::now()));
    watch(asked, &heard);

    let (mut answer, mut all, mut failed, mut by) = (String::new(), None, None, String::new());
    for line in stdout.map(BufReader::new).into_iter().flat_map(|out| out.lines()).map_while(Result::ok) {
        *heard.lock().unwrap_or_else(PoisonError::into_inner) = Instant::now();
        let event = serde_json::from_str(&line).unwrap_or(Value::Null);
        // Claude Code says first of all which of its models it has taken.
        if event["subtype"] == "init" {
            by = event["model"].as_str().unwrap_or_default().into();
        }
        for heard in means(&event) {
            match heard {
                Heard::Part(part) if answer.len() < MOST_SAID => {
                    answer.push_str(&part);
                    told(&answer, "thinks");
                }
                Heard::Searches => {
                    answer.clear();
                    told("", "searches");
                }
                Heard::All(text) => all = Some(text.trim().to_string()),
                Heard::Failed => failed = Some(why(&event)),
                _ => {}
            }
        }
    }
    let status = gone(asked);
    if asked.stopped.load(Ordering::SeqCst) {
        return Err(String::new());
    }
    let complaints = complaints.join().unwrap_or_default();
    match all.or((!answer.trim().is_empty()).then_some(answer)).filter(|_| failed.is_none()) {
        Some(text) if !text.is_empty() => {
            Ok(Said { text: text.chars().take(MOST_SAID).collect(), by, ..Said::default() })
        }
        _ => Err(failed.filter(|why| !why.is_empty()).unwrap_or_else(|| {
            let said = complaints.trim();
            if said.is_empty() {
                format!("{status:?}")
            } else {
                said.chars().take(400).collect()
            }
        })),
    }
}

/// How it ended, once it has closed its output. One that stays all the same is ended. Nobody else has to wait
/// meanwhile, neither whoever stops it nor the next question: between two looks it is theirs to end.
fn gone(asked: &Asked) -> Option<ExitStatus> {
    let since = Instant::now();
    let mut ended = false;
    loop {
        {
            let mut held = asked.child.lock().unwrap_or_else(PoisonError::into_inner);
            let status = held.as_mut()?.try_wait();
            if !matches!(status, Ok(None)) || since.elapsed() > GOES_BY * 2 {
                held.take();
                return status.ok().flatten();
            }
            if let Some(child) = held.as_mut().filter(|_| !ended && since.elapsed() > GOES_BY) {
                ended = true;
                end(child);
            }
        }
        std::thread::sleep(Duration::from_millis(10));
    }
}

/// Ends a program that has said nothing for too long.
fn watch(asked: &Asked, heard: &Arc<Mutex<Instant>>) {
    let (child, heard) = (Arc::downgrade(&asked.child), Arc::downgrade(heard));
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(2));
        let (Some(child), Some(heard)) = (child.upgrade(), heard.upgrade()) else { return };
        if heard.lock().unwrap_or_else(PoisonError::into_inner).elapsed() < PATIENCE {
            continue;
        }
        if let Some(child) = child.lock().unwrap_or_else(PoisonError::into_inner).as_mut() {
            end(child);
        }
        return;
    });
}

#[derive(Debug, PartialEq)]
enum Trouble {
    SignedOut,
    Limit,
    Other,
}

fn trouble(why: &str) -> Trouble {
    let low = why.to_lowercase();
    let any = |words: &[&str]| words.iter().any(|w| low.contains(w));
    if any(&["log in", "login", "logged in", "sign in", "api key", "unauthorized", "authenticat"]) {
        Trouble::SignedOut
    } else if any(&["limit", "quota", "credit"]) {
        Trouble::Limit
    } else {
        Trouble::Other
    }
}

/// A program's own words for the log, on one line: without what looks like a secret or says whose account it is. Where
/// they repeat something of the question, there is only what kind of trouble it was.
fn for_the_log(why: &str, asked: &str) -> String {
    /// So many letters in a row are no chance.
    const ALIKE: usize = 16;
    let line = |text: &str| text.split_whitespace().collect::<Vec<_>>().join(" ");
    let (said, asked) = (line(why), line(asked));
    let letters: Vec<char> = said.chars().take(400).collect();
    if letters.windows(ALIKE).any(|some| asked.contains(&some.iter().collect::<String>())) {
        return format!("{:?}, in words of the question", trouble(why));
    }
    let short: String = letters.into_iter().take(200).collect();
    let words = crate::redact::redact(&short);
    words.split(' ').map(|word| if word.contains('@') { "…" } else { word }).collect::<Vec<_>>().join(" ")
}

/// Whether the program stumbled over a switch that it doesn't have.
fn knows_no_such_switch(why: &str) -> bool {
    let low = why.to_lowercase();
    ["unknown option", "unexpected argument", "unrecognized option", "invalid value"].iter().any(|w| low.contains(w))
}

fn not_signed_in(who: Who) -> String {
    say!(
        "{name} isn't signed in on this computer. Open it once in a terminal and sign in.",
        "{name} bu bilgisayarda oturum açmamış. Bir terminalde aç ve oturum aç.",
        name = who.called()
    )
}

/// Why there is no answer, as the user reads it.
fn sorry(who: Who, why: &str) -> String {
    let name = who.called();
    match trouble(why) {
        Trouble::SignedOut => not_signed_in(who),
        Trouble::Limit => say!(
            "{name} has reached your plan's limit: {why}",
            "{name}, planının sınırına ulaştı: {why}",
            name = name,
            why = why
        ),
        Trouble::Other => {
            say!("{name} couldn't answer: {why}", "{name} yanıt veremedi: {why}", name = name, why = why)
        }
    }
}

// ── Asking ───────────────────────────────────────────────────────────────────

/// Asks whoever the user has chosen, or `this_one`, and waits for the answer, on a thread that may: never on one of
/// the runtime's own, where that is a panic. `told` hears it as it comes.
fn answer(
    app: &AppHandle,
    what_you_are: &str,
    question: Question,
    thought: Option<&str>,
    this_one: Option<Who>,
    mine: &Asked,
    mut told: impl FnMut(&str, &'static str),
) -> Result<Said, Sorry> {
    let (s, here) = (crate::current(app), Here::now());
    if question.text.len() > MOST_ASKED {
        return Err(Sorry::new(pick("That is too much text at once.", "Bu, tek seferde fazla uzun."), ""));
    }
    let Some(who) = this_one.or_else(|| who(&s, &here)) else {
        return Err(Sorry::new(pick("Answers are switched off.", "Yanıtlar kapalı."), "key"));
    };
    // The user has pressed a button with its name on it: that is the yes to this one question.
    if this_one.is_none() && !agreed(&s, &here, who) {
        let nobody = pick("There is nobody to answer yet.", "Henüz yanıt verecek kimse yok.");
        return Err(Sorry::new(nobody, "key"));
    }
    if question.attached.is_some_and(|attached| !who.reads(attached)) {
        let name = makers::name(&s, who);
        return Err(Sorry::new(&say!("{name} can't look at that.", "{name} buna bakamıyor.", name = name), "key"));
    }
    let thought = thought.filter(|thought| THOUGHTS.contains(thought)).unwrap_or(&s.mind_thought);
    let said: Result<Said, Sorry> = match who {
        Who::ChatGpt => {
            let asked = crate::chatgpt::answer(app, what_you_are, question, thought, &mine.stopped, told);
            tauri::async_runtime::block_on(asked).map_err(|trouble| Sorry::new(&trouble.words(), trouble.help()))
        }
        Who::Claude | Who::Codex => {
            let Some(one) = program(who) else {
                let name = who.called();
                let gone = say!("{name} isn't on this computer.", "{name} bu bilgisayarda yok.", name = name);
                return Err(Sorry::new(&gone, "key"));
            };
            let text = places::asked(question.text, who, "");
            let question = Question { text: &text, ..question };
            let mut run = |old| {
                let call = match who {
                    Who::Claude => claude(&one.program, thought, what_you_are, question, old),
                    _ => {
                        let servers = old.then(crate::mcp::codex_servers);
                        codex(&one, thought, what_you_are, question, servers.as_deref()).map_err(|e| e.to_string())?
                    }
                };
                run(call, mine, &mut told)
            };
            let said = run(false).or_else(|why| if knows_no_such_switch(&why) { run(true) } else { Err(why) });
            said.map_err(|why| {
                log::line(format!("mind: no answer: {}", for_the_log(&why, question.text)));
                let help = if trouble(&why) == Trouble::Limit { "other" } else { "" };
                Sorry::new(&if why.is_empty() { why } else { sorry(who, &why) }, help)
            })
        }
        _ => {
            let asked = async {
                let maker = Maker::of(&s, who).await?;
                maker.answer(model(&s, who), thought, what_you_are, question, &mine.stopped, told).await
            };
            tauri::async_runtime::block_on(asked).map_err(|trouble| trouble.sorry(&s, who))
        }
    };
    said.map(|said| Said { text: places::read(&said.text, question.text, who, &said.by), ..said })
}

/// Said to whoever answers where something stayed on this computer (`KEPT_BACK` in src/core/mind.ts).
const KEPT_BACK: &str = "What looks like {{key-1}} stands for something that is kept back: leave it as it is.";

/// What whoever answers is told, and asked, without what looks like a password; and what was kept back of it.
fn without_passwords(what_you_are: &str, text: &str) -> (String, String, Option<given::Held>) {
    match given::held(text) {
        Some(held) => (format!("{what_you_are} {KEPT_BACK}"), held.text().into(), Some(held)),
        None => (what_you_are.into(), text.into(), None),
    }
}

/// Asks whoever the user has chosen, for a whole answer: Prompt Studio and the island's "Here", which have no
/// bubble to show it in as it comes, and no button to stop it with. Passwords stay here, as in the bubble
/// (src/talk/vault.ts), and are back in the answer.
pub async fn whole(app: &AppHandle, what_you_are: &str, question: Question<'_>) -> Result<Said, Sorry> {
    let (what_you_are, text, held) = without_passwords(what_you_are, question.text);
    let (app, attached, web) = (app.clone(), question.attached.cloned(), question.web);
    let this = Asked::default();
    let mine = this.clone();
    let asked = tauri::async_runtime::spawn_blocking(move || {
        let question = Question { text: &text, attached: attached.as_ref(), web };
        answer(&app, &what_you_are, question, None, None, &mine, |_, _| {})
    });
    let said = in_time(AT_HOME, asked, &this).await?;
    Ok(match held {
        Some(held) => Said { text: held.restore(&said.text), ..said },
        None => said,
    })
}

/// Why the mascot's own thought (`muse.rs`) came to nothing.
#[derive(Debug, PartialEq)]
pub enum NoThought {
    /// The user has asked something meanwhile: that comes first.
    GaveWay,
    /// `limit`: a plan is used up, or a key has nothing left.
    Failed { limit: bool },
}

/// The mascot's own thought that is on. A question of the user's ends it (`mind_ask`).
static MUSES: Mutex<Option<Asked>> = Mutex::new(None);
/// So long it may take: nobody waits for it.
const MUSES_FOR: Duration = Duration::from_secs(180);

fn stop_musing() {
    let one = MUSES.lock().unwrap_or_else(PoisonError::into_inner).take();
    if let Some(one) = one {
        stop(&one);
    }
}

/// Asks whoever answers the user's questions something for the mascot itself: with as little thought as there is, never
/// with the web, and only somebody the user has said yes to. Nobody sees it on the mascot that it does.
pub async fn quick(app: &AppHandle, what_you_are: &str, text: &str) -> Result<String, NoThought> {
    if asked().is_some() {
        return Err(NoThought::GaveWay);
    }
    let (what_you_are, text, _) = without_passwords(what_you_are, text);
    let this = Asked::default();
    let mine = this.clone();
    stop_musing();
    *MUSES.lock().unwrap_or_else(PoisonError::into_inner) = Some(this.clone());
    let app = app.clone();
    let asked = tauri::async_runtime::spawn_blocking(move || {
        let question = Question { text: &text, attached: None, web: false };
        answer(&app, &what_you_are, question, Some(THOUGHTS[0]), None, &mine, |_, _| {})
    });
    let said = in_time(MUSES_FOR, asked, &this).await;
    let gave_way = this.stopped.load(Ordering::SeqCst);
    MUSES.lock().unwrap_or_else(PoisonError::into_inner).take_if(|one| Arc::ptr_eq(&one.stopped, &this.stopped));
    match said {
        Ok(said) if !gave_way => Ok(said.text),
        Err(sorry) if !gave_way => Err(NoThought::Failed { limit: matches!(sorry.help, "usage" | "other") }),
        _ => Err(NoThought::GaveWay),
    }
}

/// What comes of `asked`. After so long whoever was asked is stopped, however much it still has to say.
async fn in_time(most: Duration, asked: JoinHandle<Result<Said, Sorry>>, this: &Asked) -> Result<Said, Sorry> {
    match tokio::time::timeout(most, asked).await {
        Ok(answer) => answer.unwrap_or_else(|_| Err(Sorry::default())),
        Err(_) => {
            stop(this);
            Err(Sorry::new(heard::too_slow(most), "key"))
        }
    }
}

// ── What the pages ask for ───────────────────────────────────────────────────

/// Who answers now, and whether the user has said yes to that.
#[derive(Clone, Serialize)]
pub struct Answers {
    who: Who,
    /// What the user calls it: a server of the user's own by where it is.
    name: String,
    agreed: bool,
    stays: String,
}

impl Answers {
    pub fn agreed(&self) -> bool {
        self.agreed
    }

    /// What it is asked doesn't leave this computer.
    pub fn is_here(&self) -> bool {
        self.stays == "here"
    }
}

/// Nothing when nobody is to be asked.
#[tauri::command(async)]
pub fn mind_who(app: AppHandle) -> Option<Answers> {
    let (s, here) = (crate::current(&app), Here::now());
    let who = who(&s, &here)?;
    Some(Answers { who, name: makers::name(&s, who), agreed: agreed(&s, &here, who), stays: stays(&s, who) })
}

/// Somebody who could answer, and what the user calls it.
#[derive(Serialize)]
pub struct Ready {
    who: Who,
    name: String,
    stays: String,
}

/// Those who could answer at once, for the pages where one of them is chosen: signed in, on this computer, with a key.
/// First those the user has said yes to before.
#[tauri::command(async)]
pub fn mind_ready(app: AppHandle) -> Vec<Ready> {
    let s = crate::current(&app);
    let ollama = || found::program("ollama").is_some() || makers::listens(&makers::address(&s, Who::Ollama));
    let all = ready(&s, &Here::now(), ollama).into_iter();
    all.map(|who| Ready { who, name: makers::name(&s, who), stays: stays(&s, who) }).collect()
}

fn ready(s: &Settings, here: &Here, ollama: impl Fn() -> bool) -> Vec<Who> {
    let is = |who: &Who| match who {
        Who::ChatGpt => here.chatgpt,
        Who::Claude => here.claude,
        Who::Codex => here.codex,
        Who::Ollama => ollama(),
        _ => told(s, *who),
    };
    let mut all: Vec<Who> = Who::ALL.into_iter().filter(is).collect();
    all.sort_by_key(|who| !(*who == Who::ChatGpt || told(s, *who)));
    all
}

/// The user has pressed one of those who can answer.
#[tauri::command(async)]
pub fn mind_choose(app: AppHandle, who: String) {
    if let Some(who) = Who::named(&who) {
        crate::presence::keep(&app, |s| choose(s, who));
    }
}

/// The models one of them has for the user, or why it can't answer. Claude Code and Codex take theirs by how much
/// thought is wanted.
#[tauri::command]
pub async fn mind_models(app: AppHandle, who: String) -> Result<Choice, Sorry> {
    let who = Who::named(&who).ok_or_else(Sorry::default)?;
    let all = match who {
        Who::ChatGpt => crate::chatgpt::models(&app).await.map_err(|t| Sorry::new(&t.words(), t.help()))?,
        Who::Claude | Who::Codex => {
            let look = move || program(who).is_some_and(|one| signed_out(&one, who));
            if tauri::async_runtime::spawn_blocking(look).await.unwrap_or_default() {
                return Err(Sorry::new(&not_signed_in(who), "key"));
            }
            Vec::new()
        }
        _ => {
            let s = crate::current(&app);
            // The page looks every few seconds while it waits for it to start: that is no line in the log each time.
            if who == Who::Ollama && !makers::listens(&makers::address(&s, who)) {
                return Err(makers::Trouble::Away.sorry(&s, who));
            }
            let list = async { models::list(&Maker::of(&s, who).await?).await };
            list.await.map_err(|trouble| trouble.sorry(&s, who))?
        }
    };
    Ok(Choice::new(who, all))
}

/// Starts Ollama, as people do: its app, or where it has none, its server.
#[tauri::command(async)]
pub fn ollama_start() -> bool {
    const APP: &str = "Ollama";
    if crate::open::app_there(APP.into()).as_deref() == Some(APP) {
        return crate::open::open_app(APP.into()).is_some();
    }
    let Some(program) = found::program("ollama") else { return false };
    let mut command = command(&program);
    command.arg("serve").current_dir(crate::sys::home());
    command.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    // It runs on when Nobi goes.
    #[cfg(unix)]
    let started = crate::sys::spawn_detached(std::os::unix::process::CommandExt::process_group(&mut command, 0));
    #[cfg(windows)]
    let started = crate::quiet_spawn(&mut command).spawn();
    started.is_ok()
}

/// What else there is to say about a question.
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct How {
    /// It may be looked up on the web (`Question::web`).
    web: bool,
    /// A picture, made small by the page …
    attached: Option<Attached>,
    /// … or a file the user gave the mascot, by its number (`given`), which is read now.
    given: Option<String>,
    /// How much thought goes into it, where that isn't the user's to choose: correcting a text takes little.
    thought: Option<String>,
    /// Asked of this one, this once: the user has pressed its name.
    who: Option<String>,
    /// It is only talked with, and answers for itself: it looks at the user meanwhile, and not as if an agent worked.
    small: bool,
}

/// Asks. What is said comes as `mind` events with this `id`; the last one says how it ended.
///
/// It takes a while and waits for others: on a thread of its own, where it may. Whatever happens there, the
/// page hears of an end.
#[tauri::command(async)]
pub fn mind_ask(app: AppHandle, id: String, text: String, how: How) {
    std::thread::spawn(move || {
        let asking = || {
            let How { web, attached, given, thought, who, small } = how;
            let attached = match given.map(|number| given::attached(&number)) {
                Some(Err(text)) => return tell(&app, &id, News { text, state: "failed", ..News::default() }),
                Some(Ok(read)) => Some(read),
                None => attached,
            };
            // Whatever the page says: with something of the user's along, nothing is looked up.
            let web = web && attached.is_none();
            if places::are_wanted(&text) {
                crate::point::soon(&app);
            }
            let question = Question { text: &text, attached: attached.as_ref(), web };
            ask(&app, &id, question, thought.as_deref(), who.as_deref().and_then(Who::named), small);
        };
        if std::panic::catch_unwind(std::panic::AssertUnwindSafe(asking)).is_err() {
            is_over(&app, &id);
            tell(&app, &id, News { state: "failed", ..News::default() });
        }
    });
}

fn tell(app: &AppHandle, id: &str, news: News) {
    let _ = app.emit_to(crate::talk::LABEL, "mind", News { id: id.into(), ..news });
}

/// `thought` and `this_one`: instead of the user's own choice in Settings.
fn ask(app: &AppHandle, id: &str, question: Question, thought: Option<&str>, this_one: Option<Who>, small: bool) {
    let mine = Asked { id: id.into(), ..Asked::default() };
    let before = asked().replace(mine.clone());
    stop_musing();
    if let Some(before) = before {
        stop(&before);
    }
    let tell = |news: News| tell(app, id, news);
    if !small {
        crate::talk::mascot(app, "thinks");
    }
    let mut last: Option<Instant> = None;
    let answer = answer(app, WHAT_YOU_ARE, question, thought, this_one, &mine, |text, state| {
        // It comes in many small parts, and a model may go on and on: no more than anybody can follow.
        let is_new = last.is_none_or(|last| last.elapsed() >= PACE) && text.len() <= MAX_ANSWER_CHARS;
        if state != "thinks" || is_new {
            last = Some(Instant::now());
            tell(News { text: text.into(), state, ..News::default() });
        }
    });
    is_over(app, id);
    if mine.stopped.load(Ordering::SeqCst) {
        return tell(News { state: "stopped", ..News::default() });
    }
    tell(match answer {
        Ok(said) => {
            let sources = said.sources.clone();
            News { text: crate::prompts::cut_answer(said), state: "done", sources, ..News::default() }
        }
        Err(Sorry { text, help }) => News { text, state: "failed", help, ..News::default() },
    });
}

fn stop(asked: &Asked) {
    asked.stopped.store(true, Ordering::SeqCst);
    if let Some(child) = asked.child.lock().unwrap_or_else(PoisonError::into_inner).as_mut() {
        end(child);
    }
}

/// Nobi ends: whoever is still answering would do it for nobody, and the thread that waits for it may not get to
/// clearing away the picture any more.
pub fn finish() {
    let asked = asked().take();
    if let Some(asked) = asked {
        stop(&asked);
    }
    stop_musing();
    Lent::clear(&Lent::folder(), true);
}

/// The mascot thinks no more about this one, unless it does about the next one already. Gives it, if it was still on.
fn is_over(app: &AppHandle, id: &str) -> Option<Asked> {
    let mut asked = asked();
    let this = asked.take_if(|asked| asked.id == id)?;
    // The next one has to wait until this is said, or the mascot would stop thinking about that.
    crate::talk::mascot(app, if crate::talk::is_open() { "open" } else { "" });
    Some(this)
}

/// The user has read enough. The page hears it at once, and not when whoever is still getting ready has noticed.
#[tauri::command(async)]
pub fn mind_stop(app: AppHandle, id: String) {
    if let Some(asked) = is_over(&app, &id) {
        stop(&asked);
        tell(&app, &id, News { state: "stopped", ..News::default() });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn told(mind: &str, told: &[&str]) -> Settings {
        Settings {
            mind: mind.into(),
            mind_told: told.iter().map(|who| who.to_string()).collect(),
            ..Settings::default()
        }
    }

    #[test]
    fn whoever_is_there_answers_unless_the_user_chose() {
        let pick = |mind: &str, there: &[&str], yes: &[&str]| who(&told(mind, yes), &here(there));
        assert_eq!(pick("auto", &["chatgpt", "claude", "codex"], &["claude"]), Some(Who::ChatGpt), "signed in");
        assert_eq!(pick("auto", &["claude", "codex"], &["claude", "codex"]), Some(Who::Claude));
        assert_eq!(pick("auto", &["claude", "codex"], &["codex"]), Some(Who::Codex), "the one with a yes");
        assert_eq!(pick("auto", &["claude"], &["gemini", "ollama"]), Some(Who::Gemini), "a key that was saved");
        assert_eq!(pick("auto", &[], &["ollama"]), Some(Who::Ollama));
        // Nobody has a yes yet, or the one with it is gone.
        assert_eq!(pick("auto", &["claude", "codex"], &[]), Some(Who::ChatGpt));
        assert_eq!(pick("auto", &[], &["claude"]), Some(Who::ChatGpt));
        assert_eq!(pick("codex", &["chatgpt", "claude"], &[]), Some(Who::Codex));
        assert_eq!(pick("off", &["chatgpt", "claude"], &["claude"]), None);
        for who in Who::ALL {
            assert_eq!(pick(who.name(), &["chatgpt"], &[]), Some(who), "chosen, whatever else is there");
        }
        assert_eq!(MINDS[1..MINDS.len() - 1], Who::ALL.map(Who::name), "the setting has a word for each");
    }

    #[test]
    fn nobody_out_there_is_asked_before_the_user_has_said_yes() {
        let out = here(&["claude", "codex"]);
        for who in Who::ALL {
            assert_eq!(agreed(&told("auto", &[]), &out, who), who == Who::Ollama, "{who:?}");
            // A yes to one is none to another.
            for other in Who::ALL.into_iter().filter(|other| ![Who::ChatGpt, Who::Ollama].contains(other)) {
                assert_eq!(agreed(&told("auto", &[who.name()]), &out, other), who == other, "{who:?} {other:?}");
            }
        }
        // ChatGPT's is given by signing in, and by nothing else.
        assert!(!agreed(&told("chatgpt", &["chatgpt"]), &out, Who::ChatGpt));
        assert!(agreed(&told("auto", &[]), &here(&["chatgpt"]), Who::ChatGpt));
        // What Ollama is asked stays here, but for a model that runs on its makers' servers.
        for (model, stays) in
            [("llama3.2:3b", true), ("", true), ("gpt-oss:120b-cloud", false), ("kimi-k2:cloud", false)]
        {
            let mut s = told("ollama", &[]);
            s.mind_models.insert("ollama".into(), model.into());
            assert_eq!(agreed(&s, &out, Who::Ollama), stays, "{model}");
            choose(&mut s, Who::Ollama);
            assert!(agreed(&s, &out, Who::Ollama), "{model}");
        }
    }

    /// The page shows the model that is saved: whoever answers can't be another one.
    #[test]
    fn a_chosen_model_that_chatgpt_no_longer_has_is_let_go_of_and_the_others_are_asked_for_theirs() {
        let list = |all: &[&str]| all.iter().map(|id| models::Model::new(id, id)).collect::<Vec<_>>();
        let chosen = |who: Who, id: &str| Settings {
            mind_models: [(who.name().into(), id.into()), ("else".into(), "stays".into())].into(),
            ..Settings::default()
        };
        for who in Who::ALL {
            let mut s = chosen(who, "a");
            assert!(!let_go(&mut s, who, &list(&["b", "a"])), "{who:?}");
            assert_eq!(model(&s, who), "a", "{who:?}: it is there");
            let is_gone = who == Who::ChatGpt;
            assert_eq!(let_go(&mut s, who, &list(&["b", "c"])), is_gone, "{who:?}");
            assert_eq!(model(&s, who), if is_gone { "" } else { "a" }, "{who:?}: its maker says so if it isn't there");
            assert_eq!(s.mind_models["else"], "stays");
            assert!(!let_go(&mut s, who, &list(&["b", "c"])), "{who:?}: once is enough");
        }
    }

    #[test]
    fn whoever_is_pressed_answers_from_then_on_and_nobody_once_it_is_gone() {
        let mut s = told("auto", &["claude"]);
        for _ in 0..2 {
            choose(&mut s, Who::Gemini);
        }
        assert_eq!((s.mind.as_str(), s.mind_told.join(",")), ("gemini", "claude,gemini".into()));
        leave(&mut s, Who::Claude);
        assert_eq!((s.mind.as_str(), s.mind_told.join(",")), ("gemini", "gemini".into()), "the choice stays");
        leave(&mut s, Who::Gemini);
        assert_eq!((s.mind.as_str(), s.mind_told.len()), ("auto", 0));
    }

    #[test]
    fn those_who_could_answer_at_once_stand_there_first_whoever_has_a_yes() {
        let all = |yes: &[&str], there: &[&str], ollama: bool| {
            ready(&told("auto", yes), &here(there), || ollama).into_iter().map(Who::name).collect::<Vec<_>>().join(" ")
        };
        assert_eq!(all(&[], &[], false), "");
        assert_eq!(all(&[], &["chatgpt", "claude", "codex"], true), "chatgpt claude codex ollama");
        assert_eq!(
            all(&["codex", "gemini"], &["chatgpt", "claude", "codex"], true),
            "chatgpt codex gemini claude ollama"
        );
        // A yes to a program that is gone since makes nobody able to answer.
        assert_eq!(all(&["claude", "own", "chatgpt"], &["codex"], false), "own codex");
    }

    #[test]
    fn where_to_get_what_one_needs_is_a_page_of_its_maker() {
        for who in Who::ALL {
            let page = makers::page(who).map(|page| reqwest::Url::parse(page).unwrap());
            assert_eq!(page.is_none(), matches!(who, Who::ChatGpt | Who::Own), "{who:?}");
            assert!(page.is_none_or(|page| page.scheme() == "https" && page.query().is_none()), "{who:?}");
        }
    }

    #[test]
    fn a_program_on_this_computer_listens_or_it_does_not() {
        let there = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let at = format!("http://{}/api", there.local_addr().unwrap());
        assert!(makers::listens(&at));
        drop(there);
        // On a Mac a program that another test started at that very moment holds the port open until it ends.
        let begun = std::time::Instant::now();
        while makers::listens(&at) {
            assert!(begun.elapsed() < std::time::Duration::from_secs(30), "nobody is there any more");
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
        for other in ["", "nonsense", "http://192.0.2.1:11434/api"] {
            assert!(!makers::listens(other), "{other}: only this computer is looked at");
        }
    }

    /// What the programs answer to `claude auth status --text` and `codex login status`.
    #[cfg(unix)]
    #[test]
    fn a_program_that_nobody_is_signed_in_to_says_so_itself() {
        use std::os::unix::fs::PermissionsExt;
        let program = std::env::temp_dir().join(format!("nobi-signed-{}", std::process::id()));
        let here = Codex { program: program.clone(), home: None };
        let says = |script: &str, who| {
            std::fs::write(&program, format!("#!/bin/sh\n{script}\n")).unwrap();
            std::fs::set_permissions(&program, std::fs::Permissions::from_mode(0o700)).unwrap();
            crate::sys::wait_until_it_can_run(&program);
            signed_out(&here, who)
        };
        let asked = r#"[ "$*" = "auth status --text" ] || exit 9;"#;
        assert!(says(&format!("{asked} echo 'Not logged in. Run claude auth login.'; exit 1"), Who::Claude));
        assert!(!says(&format!("{asked} echo 'Login method: Claude Pro account'"), Who::Claude));
        assert!(says("[ \"$1 $2\" = 'login status' ] && echo 'Not logged in' >&2; exit 1", Who::Codex));
        // It is asked where its sign-in lies, and leaves nothing behind.
        let looks = "[ -d \"$CODEX_SQLITE_HOME\" ] && [ -z \"$CODEX_API_KEY\" ] && [ \"$CODEX_HOME\" = ";
        let home = std::env::temp_dir().join(format!("nobi-signed-home-{}", std::process::id()));
        std::fs::write(&program, format!("#!/bin/sh\n{looks}'{}' ] && echo 'Not logged in'; exit 1\n", home.display()))
            .unwrap();
        crate::sys::wait_until_it_can_run(&program);
        assert!(signed_out(&Codex { program: program.clone(), home: Some(home.clone()) }, Who::Codex));
        std::fs::remove_dir_all(&home).unwrap();
        assert!(!says("echo 'Logged in using ChatGPT' >&2", Who::Codex));
        // Older ones, and one with a trouble of its own: they are asked, and say what is wrong then.
        assert!(!says("echo \"error: unknown option '--text'\" >&2; exit 1", Who::Claude));
        assert!(!says("echo \"error: unexpected argument 'status' found\" >&2; exit 2", Who::Codex));
        assert!(!says("echo 'Error loading configuration' >&2; exit 1", Who::Codex));
        std::fs::remove_file(&program).unwrap();
        assert!(!signed_out(&here, Who::Claude), "it isn't there");
    }

    /// `block_on` in the wrong place is a panic, and a panic ends the app: whoever wants a whole answer waits here.
    #[test]
    fn a_thread_that_may_wait_can_ask_from_within_the_runtime() {
        let asked = async {
            let waits = tauri::async_runtime::spawn_blocking(|| tauri::async_runtime::block_on(async { 42 }));
            waits.await.unwrap()
        };
        assert_eq!(tauri::async_runtime::block_on(asked), 42);
    }

    #[test]
    fn a_whole_answer_that_comes_to_no_end_is_given_up_and_stopped() {
        let waits = |most: Duration, ends: bool| {
            let this = Asked::default();
            let mine = this.clone();
            let answer = tauri::async_runtime::block_on(async {
                let asked = tauri::async_runtime::spawn_blocking(move || {
                    while !ends && !mine.stopped.load(Ordering::SeqCst) {
                        std::thread::sleep(Duration::from_millis(5));
                    }
                    Ok(Said::from("Hello.".to_string()))
                });
                in_time(most, asked, &this).await
            });
            (answer.map(|said| said.text).map_err(|sorry| sorry.help), this.stopped.load(Ordering::SeqCst))
        };
        assert_eq!(waits(Duration::from_secs(60), true), (Ok("Hello.".into()), false));
        assert_eq!(waits(Duration::from_millis(50), false), (Err("key"), true));
    }

    /// On Windows it goes through a .cmd file, which would take a quote, a percent sign or a new line for its own.
    #[test]
    fn whoever_asks_says_what_the_program_is_in_one_line_of_plain_letters() {
        let editor = crate::prompts::instructions("Claude Code");
        let muse = [crate::muse::INNER_VOICE, crate::muse::DIARIST];
        for text in [WHAT_YOU_ARE, crate::assistant::assistant_instructions(), &editor, muse[0], muse[1]] {
            assert!(!text.contains(['\n', '\r', '%', '"', '^', '&', '|', '<', '>']) && text.len() < 2_000, "{text}");
        }
    }

    fn here(there: &[&str]) -> Here {
        let has = |name| there.contains(&name);
        Here { chatgpt: has("chatgpt"), claude: has("claude"), codex: has("codex") }
    }

    #[test]
    fn claude_is_heard_as_it_speaks() {
        let part = r#"{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hel"}},"session_id":"x"}"#;
        let of = |line: &str| heard_from_claude(&serde_json::from_str(line).unwrap());
        assert_eq!(of(part), [Heard::Part("Hel".into())]);
        let thinks = r#"{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"…"}}}"#;
        assert_eq!(of(thinks), []);
        for kind in ["tool_use", "server_tool_use"] {
            let search = format!(
                r#"{{"type":"stream_event","event":{{"type":"content_block_start","index":1,"content_block":{{"type":"{kind}","name":"WebSearch"}}}}}}"#
            );
            assert_eq!(of(&search), [Heard::Searches]);
        }
        let all = r#"{"type":"result","subtype":"success","is_error":false,"result":"Hello."}"#;
        assert_eq!(of(all), [Heard::All("Hello.".into())]);
        for (line, because) in [
            (r#"{"type":"result","subtype":"success","is_error":true,"result":"Not logged in"}"#, "Not logged in"),
            (r#"{"type":"result","subtype":"error_max_turns","is_error":false}"#, "error_max_turns"),
        ] {
            assert_eq!((of(line), why(&serde_json::from_str(line).unwrap())), (vec![Heard::Failed], because.into()));
        }
        assert_eq!(heard_from_claude(&Value::Null), [], "a line that is no event");
    }

    #[test]
    fn codex_is_heard_once_it_has_finished_a_message() {
        let said = r#"{"type":"item.completed","item":{"id":"item_2","type":"agent_message","text":"Hi"}}"#;
        let of = |line: &str| heard_from_codex(&serde_json::from_str(line).unwrap());
        assert_eq!(of(said), [Heard::All("Hi".into())]);
        let warns = r#"{"type":"item.completed","item":{"id":"item_0","type":"error","message":"careful"}}"#;
        assert_eq!(of(warns), []);
        let failed = r#"{"type":"turn.failed","error":{"message":"no"}}"#;
        assert_eq!((of(failed), why(&serde_json::from_str(failed).unwrap())), (vec![Heard::Failed], "no".into()));
    }

    /// Nothing the user writes stands in the list of processes, and nothing a .cmd file would trip over.
    #[test]
    fn the_question_goes_in_by_the_standard_input() {
        let nasty = Question { text: "50% \"off\" & more\nnext line", attached: None, web: true };
        let (one, other) = (Path::new("claude"), &made_up());
        for call in [
            claude(one, "quick", WHAT_YOU_ARE, nasty, false),
            claude(one, "quick", WHAT_YOU_ARE, nasty, true),
            codex(other, "balanced", WHAT_YOU_ARE, nasty, None).unwrap(),
            codex(other, "balanced", WHAT_YOU_ARE, nasty, Some(&["mine".into()])).unwrap(),
        ] {
            let args: Vec<String> = call.command.get_args().map(|a| a.to_string_lossy().into_owned()).collect();
            assert!(args.iter().all(|a| !a.contains("off") && !a.contains(['\n', '%', '"'])), "{args:?}");
            assert!(String::from_utf8(call.input).unwrap().contains("off"));
            assert!(call.command.get_envs().any(|(name, value)| name == "PATH" && value.is_some()));
        }
        let args = |web| -> Vec<String> {
            let call = claude(one, "", WHAT_YOU_ARE, Question { text: "", attached: None, web }, false);
            call.command.get_args().map(|a| a.to_string_lossy().into_owned()).collect()
        };
        for must in ["--safe-mode", "--strict-mcp-config", "--no-session-persistence"] {
            assert!(args(true).iter().any(|a| a == must), "{must}");
        }
        // The search of the web is all it ever gets, and nothing at all beside the user's own text.
        for (web, tools) in [(true, "WebSearch"), (false, "")] {
            let args = args(web);
            for list in ["--tools", "--allowedTools"] {
                assert_eq!(args[args.iter().position(|a| a == list).unwrap() + 1], tools);
            }
        }
        let nothing = Question { text: "", attached: None, web: false };
        let new = codex(other, "", WHAT_YOU_ARE, nothing, None).unwrap();
        assert!(new.command.get_args().any(|a| a == "disabled"));
        // None of the user's servers, each by its name where there is no switch for all of them.
        let servers = ["mine".to_string(), "work-2".to_string()];
        let old = codex(other, "", WHAT_YOU_ARE, nothing, Some(&servers)).unwrap();
        for off in ["mcp_servers.mine.enabled=false", "mcp_servers.work-2.enabled=false", "web_search=disabled"] {
            assert!(old.command.get_args().any(|a| a == off), "{off}");
        }
    }

    /// A Codex that needn't be there: with a home of Nobi's own nothing is asked of it beforehand (live/notes.rs).
    fn made_up() -> Codex {
        Codex { program: "codex".into(), home: Some(nowhere().unwrap()) }
    }

    fn attached(mime: &str) -> Attached {
        Attached { mime: mime.into(), base64: "aGVsbG8=".into() }
    }

    #[test]
    fn a_picture_and_a_pdf_go_along_beside_the_question() {
        for (mime, kind) in [("image/jpeg", "image"), ("application/pdf", "document")] {
            let attached = attached(mime);
            let question = Question { text: "What is it?", attached: Some(&attached), web: false };
            let call = claude(Path::new("claude"), "", WHAT_YOU_ARE, question, false);
            let input: Value = serde_json::from_slice(&call.input).unwrap();
            let content = &input["message"]["content"];
            assert_eq!((&content[0]["type"], &content[1]["text"]), (&json!(kind), &json!("What is it?")));
            assert_eq!(content[0]["source"], json!({"type": "base64", "media_type": mime, "data": "aGVsbG8="}));
        }
    }

    /// Tried with Codex 0.179: it takes "-" after a picture for one more, reads a comma as the end of a
    /// name, and tells the model where the picture lies.
    #[test]
    fn codex_gets_a_picture_as_a_file_that_goes_with_it() {
        let picture = attached("image/png");
        let question = Question { text: "?", attached: Some(&picture), web: false };
        let call = codex(&made_up(), "", WHAT_YOU_ARE, question, None).unwrap();
        let args: Vec<String> = call.command.get_args().map(|a| a.to_string_lossy().into_owned()).collect();
        let [.., switch, name, end, input] = args.as_slice() else { panic!("{args:?}") };
        assert_eq!((switch.as_str(), end.as_str(), input.as_str()), ("-i", "--", "-"));
        assert!(name.starts_with("../lent/picture-") && name.ends_with(".png") && !name.contains(','), "{name}");
        let file = call.lent.as_ref().unwrap().0.clone();
        assert_eq!(nowhere().unwrap().join(name).canonicalize().unwrap(), file.canonicalize().unwrap());
        // Another question at the same time leaves it alone.
        drop(Lent::new(&picture).unwrap());
        assert_eq!(std::fs::read(&file).unwrap(), b"hello");
        // What it writes down while it answers lies in a folder that goes with it, in an older one as well.
        let old =
            codex(&made_up(), "", WHAT_YOU_ARE, Question { text: "?", attached: None, web: false }, Some(&[])).unwrap();
        for call in [&call, &old] {
            let notes = call.notes.as_ref().unwrap().folder();
            assert!(call
                .command
                .get_envs()
                .any(|(name, at)| name == "CODEX_SQLITE_HOME" && at == Some(notes.as_os_str())));
            assert!(notes.is_dir());
        }
        let notes = [&call, &old].map(|call| call.notes.as_ref().unwrap().folder().to_path_buf());
        drop((call, old));
        assert!(!file.exists() && !notes.iter().any(|at| at.exists()), "nothing of it stays");
        assert!(Lent::new(&Attached { mime: "image/png".into(), base64: "?".into() }).is_err());
    }

    /// The screen may be in it: neither a crash nor an end in the middle of an answer leaves it there.
    #[test]
    fn a_lent_picture_is_gone_with_nobi_and_at_the_latest_when_it_starts_again() {
        let at = std::env::temp_dir().join(format!("nobi-lent-{}", std::process::id()));
        std::fs::create_dir_all(&at).unwrap();
        let (ours, left) = (at.join(format!("{}0a0b0c0d.png", Lent::ours())), at.join("picture-0-0a0b0c0d.png"));
        for one in [&ours, &left] {
            std::fs::write(one, b"the screen").unwrap();
        }
        Lent::clear(&at, false);
        assert_eq!((ours.exists(), left.exists()), (true, false), "as it starts");
        std::fs::write(&left, b"another Nobi's").unwrap();
        Lent::clear(&at, true);
        assert_eq!((ours.exists(), left.exists()), (false, true), "as it ends");
        std::fs::remove_dir_all(&at).unwrap();
        Lent::clear(&at, true);
        let app = include_str!("lib.rs");
        assert!(app.contains("mind::tidy();") && app.contains("mind::finish();"));
    }

    #[test]
    fn the_log_says_why_there_is_no_answer_and_nothing_of_the_question_or_the_account() {
        let asked = "The question:\nIs my rent of 925 euros too much for\ntwo rooms?";
        assert_eq!(for_the_log("Not logged in\n· Please run /login", asked), "Not logged in · Please run /login");
        let repeats = "API Error: 400 unreadable: “rent of 925 euros too  much for two”";
        assert_eq!(for_the_log(repeats, asked), "Other, in words of the question");
        let whose = for_the_log(
            "The account ada@example.com has reached its limit (sk-ant-api03-abcdefghijklmnopqrstuvwx)",
            "",
        );
        assert!(!whose.contains("ada") && !whose.contains("abcdefghij") && whose.contains("its limit"), "{whose}");
        assert_eq!(for_the_log(&"a b ".repeat(200), "").chars().count(), 200);
    }

    /// Tried with a server that writes down all it is asked: "Ask here" sent it as it was typed until 4.6.1.
    #[test]
    fn a_password_stays_here_whichever_window_asks_and_is_back_in_the_answer() {
        let draft =
            "Tell the agent: the db password: kedi1234, and use OPENAI_API_KEY=sk-proj-abcdefghijklmnopqrstuvwx1234";
        let (what_you_are, text, held) = without_passwords("You edit messages.", draft);
        assert!(!text.contains("kedi1234") && !text.contains("sk-proj") && text.contains("{{key-1}}"), "{text}");
        assert_eq!(what_you_are, format!("You edit messages. {KEPT_BACK}"));
        assert!(!what_you_are.contains(['\n', '%', '"', '^', '&', '|', '<', '>']), "a .cmd file takes it as it is");
        assert_eq!(held.unwrap().restore(&text), draft);
        let (what_you_are, text, held) = without_passwords("You edit messages.", "Fix the tests");
        assert_eq!(
            (what_you_are.as_str(), text.as_str(), held.is_none()),
            ("You edit messages.", "Fix the tests", true)
        );
        assert!(include_str!("../../src/core/mind.ts").contains(KEPT_BACK), "the bubble says it in the same words");
    }

    #[test]
    fn what_is_asked_here_or_at_a_server_of_the_users_stays_there() {
        let at = |who: Who, model: &str, address: &str| {
            let mut s = Settings { mind_address: address.into(), ..Settings::default() };
            s.mind_models.insert(who.name().into(), model.into());
            stays(&s, who)
        };
        for (model, there) in [("", "here"), ("gemma4", "here"), ("gpt-oss:120b-cloud", ""), ("kimi-k2:cloud", "")] {
            assert_eq!(at(Who::Ollama, model, ""), there, "{model}");
        }
        for (address, there) in [
            ("http://localhost:1234/v1", "here"),
            ("http://127.0.0.1:8080/v1", "here"),
            ("https://llm.firm.example/v1", "llm.firm.example"),
            ("http://192.168.1.7:1234/v1", "192.168.1.7:1234"),
            ("https://api.groq.com/openai/v1", "Groq"),
        ] {
            assert_eq!(at(Who::Own, "", address), there, "{address}");
        }
        for who in Who::ALL.into_iter().filter(|who| !matches!(who, Who::Own | Who::Ollama)) {
            assert_eq!(at(who, "", "http://localhost:1234/v1"), "", "{who:?}");
        }
    }

    #[test]
    fn who_can_read_what() {
        let (picture, pdf, other) = (attached("image/webp"), attached("application/pdf"), attached("image/heic"));
        for who in Who::ALL {
            assert!(who.reads(&picture) && !who.reads(&other), "{who:?}");
            assert_eq!(who.reads(&pdf), !matches!(who, Who::Codex | Who::Own | Who::Ollama), "{who:?}");
        }
    }

    #[test]
    fn an_older_program_is_asked_in_its_own_words() {
        for why in ["error: unknown option '--safe-mode'", "error: unexpected argument '--effort' found"] {
            assert!(knows_no_such_switch(why), "{why}");
        }
        assert!(!knows_no_such_switch("Not logged in"));
    }

    #[cfg(unix)]
    #[test]
    fn a_program_is_heard_to_its_end_or_stopped() {
        let program = |script: &str| {
            let mut command = Command::new("/bin/sh");
            command.args(["-c", script]);
            Call { command, input: b"question\n".to_vec(), means: heard_from_claude, lent: None, notes: None }
        };
        let mine = Asked::default;
        let mut told = Vec::new();
        let line = r#"read q; printf '%s\n' '{"type":"system","subtype":"init","model":"claude-sonnet-5-6"}' '{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"Hel"}}}' '{"type":"result","subtype":"success","is_error":false,"result":"Hello"}'"#;
        let heard = run(program(line), &mine(), |t, s| told.push((t.to_string(), s)));
        assert_eq!(heard, Ok(Said { by: "claude-sonnet-5-6".into(), ..Said::from("Hello".to_string()) }));
        assert_eq!(told, [("Hel".to_string(), "thinks")]);
        assert_eq!(run(program("echo 'no such flag' >&2; exit 3"), &mine(), |_, _| ()), Err("no such flag".into()));

        let long = mine();
        let same = long.clone();
        let stopper = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(300));
            stop(&same);
        });
        let begun = Instant::now();
        assert_eq!(run(program("sleep 30 & sleep 30"), &long, |_, _| ()), Err(String::new()));
        assert!(begun.elapsed() < Duration::from_secs(5), "it and what it started are gone");
        stopper.join().unwrap();

        // It has said all it has to say and doesn't go: whoever ends it, or Nobi, doesn't wait for that.
        let stays = mine();
        let same = stays.clone();
        let stopper = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(500));
            let begun = Instant::now();
            stop(&same);
            begun.elapsed()
        });
        let closed = |script: &str| program(&format!("{script}; exec 1>&- 2>&-; sleep 30"));
        assert_eq!(run(closed("true"), &stays, |_, _| ()), Err(String::new()));
        assert!(stopper.join().unwrap() < Duration::from_secs(5), "it was stopped only once it had gone by itself");
        // And its answer is there without it.
        let begun = Instant::now();
        assert!(run(closed(line), &mine(), |_, _| ()).is_ok_and(|said| said.text == "Hello"));
        assert!(begun.elapsed() < GOES_BY * 3, "nobody waits for good");

        // Called off before there was anybody to end.
        let early = mine();
        stop(&early);
        let begun = Instant::now();
        assert_eq!(run(program("sleep 30"), &early, |_, _| ()), Err(String::new()));
        assert!(begun.elapsed() < Duration::from_secs(5), "nobody is asked any more");
    }

    #[test]
    fn it_says_in_plain_words_why_there_is_no_answer() {
        assert_eq!(trouble("Not logged in · Please run /login"), Trouble::SignedOut);
        assert_eq!(trouble("You've hit your usage limit"), Trouble::Limit);
        assert_eq!(trouble("boom"), Trouble::Other);
        assert!(sorry(Who::Claude, "boom").contains("Claude Code") && sorry(Who::Claude, "boom").ends_with("boom"));
        assert!(sorry(Who::Codex, "please log in").contains("Codex"));
    }
}
