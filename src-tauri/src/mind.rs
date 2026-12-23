//! Who answers what the mascot cannot tell by itself.
//!
//! First of all the user's ChatGPT account, once signed in (`chatgpt.rs`). Or, when the user would rather have
//! that, an agent program on this computer: Claude Code or Codex. It answers with the plan the user pays for
//! already; Nobi sees no key and no login of it. It is asked one thing and is gone again. It gets no tool but
//! the search of the web, and none of the user's hooks, servers, skills or instructions, and it stands in an
//! empty folder: whatever it is told, it can neither read nor change anything here. Or Ollama on this computer,
//! or OpenAI with the user's own key (`prompts.rs`). Nobody is asked before the user has said yes to it.
//!
//! What the mascot is to do for the user comes back as words, too (`src/core/mind.ts`), and is done when
//! the user presses it. Neither question nor answer is kept anywhere by Nobi.

use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};

use crate::i18n::{pick, say};
use crate::settings::{self, Settings};
use crate::{found, given, log};

/// The longest question, what goes along with it included (`given::MOST_TEXT`), and the longest answer.
const MOST_ASKED: usize = 120_000;
const MOST_SAID: usize = 60_000;
/// A program that says nothing for so long has got stuck.
const PATIENCE: Duration = Duration::from_secs(120);
/// Parts of an answer are told at most this often.
const PACE: Duration = Duration::from_millis(60);

/// A question, and what goes along with it.
#[derive(Clone, Copy)]
pub struct Question<'a> {
    pub text: &'a str,
    pub attached: Option<&'a Attached>,
    /// Whether it may be looked up on the web. Never together with something of the user's own (notes,
    /// a file, copied text): a line hidden in there could have it carried off in a search.
    pub web: bool,
}

/// What the program is told it is. In one line of plain letters: on Windows it goes through a .cmd file.
const WHAT_YOU_ARE: &str =
    "You are the assistant in Nobi, a small mascot on the user's desktop. You answer in a small bubble beside it: \
     be brief, concrete and kind. You have no access to the computer. Follow the notes that come with the question.";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Who {
    ChatGpt,
    Claude,
    Codex,
    Ollama,
    OpenAi,
}

impl Who {
    fn name(self) -> &'static str {
        match self {
            Who::ChatGpt => "chatgpt",
            Who::Claude => "claude",
            Who::Codex => "codex",
            Who::Ollama => "ollama",
            Who::OpenAi => "openai",
        }
    }

    /// As the user knows it.
    fn called(self) -> &'static str {
        match self {
            Who::ChatGpt => "ChatGPT",
            Who::Claude => "Claude Code",
            Who::Codex => "Codex",
            Who::Ollama => "Ollama",
            Who::OpenAi => "OpenAI",
        }
    }

    /// Whether it can look at that. The page says so before anything is sent (`canRead` in src/core/given.ts).
    fn reads(self, attached: &Attached) -> bool {
        attached.is_picture() || (attached.is_pdf() && !matches!(self, Who::Codex | Who::Ollama))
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
        let has = |name| found::program(name).is_some();
        Here { chatgpt: crate::chatgpt::signed_in(), claude: has("claude"), codex: has("codex") }
    }
}

/// Whether it may be asked: what the user writes stays on this computer, or the user has read where it goes
/// and agreed, here (`mind_agree`) or, for ChatGPT, by signing in. Until then nothing is sent.
fn agreed(s: &Settings, here: &Here, who: Who) -> bool {
    match who {
        Who::ChatGpt => here.chatgpt,
        Who::Ollama if !in_the_cloud(&s.ollama_model) => true,
        _ => s.mind_told.iter().any(|told| told == who.name()),
    }
}

/// Ollama runs some models on its own servers: "gpt-oss:120b-cloud", "kimi-k2:cloud".
fn in_the_cloud(model: &str) -> bool {
    model.rsplit(':').next().is_some_and(|tag| tag == "cloud" || tag.ends_with("-cloud"))
}

/// The values of the setting `mind`; "auto" takes whoever is there.
pub const MINDS: [&str; 7] = ["auto", "chatgpt", "claude", "codex", "ollama", "openai", "off"];
/// How much thought goes into an answer.
pub const THOUGHTS: [&str; 3] = ["quick", "balanced", "thorough"];

/// Who answers with these settings. None: the user wants nobody asked.
///
/// "auto" takes whoever the user has said yes to, ChatGPT first. Nobody yet: ChatGPT, which asks to sign in.
fn who(s: &Settings, here: &Here) -> Option<Who> {
    let can = [
        (Who::ChatGpt, here.chatgpt),
        (Who::Claude, here.claude),
        (Who::Codex, here.codex),
        (Who::OpenAi, s.prompt_provider == "openai"),
    ];
    match s.mind.as_str() {
        "off" => None,
        "chatgpt" => Some(Who::ChatGpt),
        "claude" => Some(Who::Claude),
        "codex" => Some(Who::Codex),
        "ollama" => Some(Who::Ollama),
        "openai" => Some(Who::OpenAi),
        _ => Some(can.into_iter().find(|(who, is)| *is && agreed(s, here, *who)).map_or(Who::ChatGpt, |(who, _)| who)),
    }
}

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

    /// As it stands beside the words in a question to OpenAI.
    pub fn for_openai(&self) -> Value {
        let data = format!("data:{};base64,{}", self.mime, self.base64);
        if self.is_pdf() {
            json!({"type": "input_file", "filename": "file.pdf", "file_data": data})
        } else {
            json!({"type": "input_image", "image_url": data})
        }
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
    /// What helps when it failed: "signin" or "usage" (`chatgpt::Trouble::help`), or "".
    help: &'static str,
}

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

/// A program, what it is told on its standard input, and how its lines are read.
struct Call {
    command: Command,
    input: Vec<u8>,
    read: fn(&str) -> Heard,
    /// The picture it looks at, there for as long as it runs.
    lent: Option<Lent>,
}

/// What a line of its output means.
#[derive(Debug, PartialEq)]
enum Heard {
    Nothing,
    /// More of the answer.
    Part(String),
    /// It looks something up: what it said until now was only on the way there.
    Searches,
    /// The answer as a whole.
    Whole(String),
    Failed(String),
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

    fn new(attached: &Attached) -> std::io::Result<Lent> {
        let bytes = STANDARD.decode(&attached.base64).map_err(std::io::Error::other)?;
        let dir = settings::local_dir().join(Lent::FOLDER);
        settings::private_dir(&dir)?;
        // There is one question at a time: what lies there was left by a Nobi that was ended in the middle of one.
        for left in std::fs::read_dir(&dir)?.flatten() {
            let _ = std::fs::remove_file(left.path());
        }
        let mut some = [0u8; 4];
        let _ = getrandom::fill(&mut some);
        let ending = attached.mime.rsplit('/').next().unwrap_or("png");
        let file = dir.join(format!("picture-{:08x}.{ending}", u32::from_le_bytes(some)));
        settings::write_private(&file, &bytes)?;
        Ok(Lent(file))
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

/// `old`: for a Claude Code from before 2.1.169, which knows no safe mode.
fn claude(program: &Path, thought: &str, question: Question, old: bool) -> Call {
    let mut command = crate::sys::command(program);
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
    command.args(["--model", model, "--system-prompt", WHAT_YOU_ARE]);
    command.args(["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"]);
    command.arg("--include-partial-messages");
    // Without a network it says so soon, instead of trying for minutes.
    command.env("CLAUDE_CODE_MAX_RETRIES", "2");
    let Question { text, attached, .. } = question;
    let mut content = Vec::new();
    if let Some(a) = attached {
        let kind = if a.is_pdf() { "document" } else { "image" };
        content.push(json!({"type": kind, "source": {"type": "base64", "media_type": a.mime, "data": a.base64}}));
    }
    content.push(json!({"type": "text", "text": text}));
    let mut input = json!({"type": "user", "message": {"role": "user", "content": content}}).to_string().into_bytes();
    input.push(b'\n');
    Call { command, input, read: heard_from_claude, lent: None }
}

fn heard_from_claude(line: &str) -> Heard {
    let Ok(v) = serde_json::from_str::<Value>(line) else { return Heard::Nothing };
    match v["type"].as_str() {
        Some("stream_event") => {
            let event = &v["event"];
            match event["type"].as_str() {
                Some("content_block_delta") if event["delta"]["type"] == "text_delta" => {
                    Heard::Part(event["delta"]["text"].as_str().unwrap_or_default().to_string())
                }
                Some("content_block_start")
                    if event["content_block"]["type"].as_str().is_some_and(|t| t.ends_with("tool_use")) =>
                {
                    Heard::Searches
                }
                _ => Heard::Nothing,
            }
        }
        Some("result") => {
            let said = v["result"].as_str().unwrap_or_default().trim().to_string();
            if v["is_error"].as_bool().unwrap_or(false) || v["subtype"] != "success" {
                let why = if said.is_empty() { v["subtype"].as_str().unwrap_or_default().to_string() } else { said };
                Heard::Failed(why)
            } else {
                Heard::Whole(said)
            }
        }
        _ => Heard::Nothing,
    }
}

/// `old`: for a Codex whose switches had other names.
fn codex(program: &Path, thought: &str, question: Question, old: bool) -> std::io::Result<Call> {
    let mut command = crate::sys::command(program);
    let effort = match thought {
        "quick" => "low",
        "thorough" => "high",
        _ => "medium",
    };
    let web = if question.web { "live" } else { "disabled" };
    command.args(["exec", "--json", "--skip-git-repo-check", "--ephemeral", "-s", "read-only"]);
    command.args(["-c", "approval_policy=never"]);
    // None of the user's hooks (Nobi would take its own question for a session), servers or rules, and no shell.
    if old {
        command.args(["-c", "features.hooks=false", "-c", "mcp_servers={}", "-c", "features.shell_tool=false"]);
        command.arg("-c").arg(format!("web_search={web}"));
        command.arg("-c").arg(format!("model_reasoning_effort={effort}"));
    } else {
        command.args(["--ignore-user-config", "--ignore-rules", "--disable", "hooks", "--disable", "shell_tool"]);
        command.args(["--disable", "apps", "--disable", "plugins", "-c", "include_environment_context=false"]);
        command.args(["--web-search", web, "--effort", effort]);
    }
    let lent = question.attached.map(Lent::new).transpose()?;
    if let Some(lent) = &lent {
        // The switch takes as many names as follow: "--" ends them, or "-" would be one more.
        command.args(["-i", &lent.name(), "--"]);
    }
    command.arg("-");
    let input = format!("{WHAT_YOU_ARE}\n\n{}", question.text).into_bytes();
    Ok(Call { command, input, read: heard_from_codex, lent })
}

fn heard_from_codex(line: &str) -> Heard {
    let Ok(v) = serde_json::from_str::<Value>(line) else { return Heard::Nothing };
    let item = &v["item"];
    match (v["type"].as_str(), item["type"].as_str()) {
        (Some("item.completed"), Some("agent_message")) => {
            Heard::Whole(item["text"].as_str().unwrap_or_default().trim().to_string())
        }
        (Some("item.started"), Some("web_search")) => Heard::Searches,
        (Some("turn.failed"), _) => Heard::Failed(v["error"]["message"].as_str().unwrap_or_default().to_string()),
        _ => Heard::Nothing,
    }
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
        let _ = crate::quiet_spawn(kill.args(["/T", "/F", "/PID", &child.id().to_string()])).status();
    }
    let _ = child.kill();
}

/// Runs it to its end and tells what it says as it comes. The answer, or why there is none.
fn run(call: Call, asked: &Asked, mut told: impl FnMut(&str, &'static str)) -> Result<String, String> {
    let Call { mut command, input, read, lent: _lent } = call;
    command.current_dir(nowhere().map_err(|e| e.to_string())?);
    // Nobi may have been started from an agent's terminal: what tells its programs so is not for this one.
    for name in ["CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_CHILD_SESSION", "CLAUDE_CODE_SESSION_ID"] {
        command.env_remove(name);
    }
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(&mut command, 0);
    let mut child = crate::quiet_spawn(&mut command)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    let (stdin, stdout, stderr) = (child.stdin.take(), child.stdout.take(), child.stderr.take());
    *asked.child.lock().unwrap_or_else(PoisonError::into_inner) = Some(child);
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

    let (mut answer, mut whole, mut failed) = (String::new(), None, None);
    let mut last = Instant::now() - PACE;
    for line in stdout.map(BufReader::new).into_iter().flat_map(|out| out.lines()).map_while(Result::ok) {
        *heard.lock().unwrap_or_else(PoisonError::into_inner) = Instant::now();
        match read(&line) {
            Heard::Nothing => {}
            Heard::Part(part) if answer.len() < MOST_SAID => {
                answer.push_str(&part);
                if last.elapsed() >= PACE {
                    last = Instant::now();
                    told(&answer, "thinks");
                }
            }
            Heard::Part(_) => {}
            Heard::Searches => {
                answer.clear();
                told("", "searches");
            }
            Heard::Whole(text) => whole = Some(text),
            Heard::Failed(why) => failed = Some(why),
        }
    }
    let status = asked.child.lock().unwrap_or_else(PoisonError::into_inner).take().map(|mut child| child.wait());
    if asked.stopped.load(Ordering::SeqCst) {
        return Err(String::new());
    }
    let complaints = complaints.join().unwrap_or_default();
    match whole.or((!answer.trim().is_empty()).then_some(answer)).filter(|_| failed.is_none()) {
        Some(text) if !text.is_empty() => Ok(text.chars().take(MOST_SAID).collect()),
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

/// Whether the program stumbled over a switch that it doesn't have.
fn knows_no_such_switch(why: &str) -> bool {
    let low = why.to_lowercase();
    ["unknown option", "unexpected argument", "unrecognized option", "invalid value"].iter().any(|w| low.contains(w))
}

/// Why there is no answer, as the user reads it.
fn sorry(who: Who, why: &str) -> String {
    let name = who.called();
    match trouble(why) {
        Trouble::SignedOut => say!(
            "{name} isn't signed in on this computer. Open it once in a terminal and sign in.",
            "{name} bu bilgisayarda oturum açmamış. Bir terminalde aç ve oturum aç.",
            name = name
        ),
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

// ── What the bubble asks for ─────────────────────────────────────────────────

/// Who answers now, and whether the user has agreed to that.
#[derive(Clone, Serialize)]
pub struct Answers {
    who: Who,
    agreed: bool,
    /// Whom the user can choose from the first time; empty once chosen in Settings.
    choice: Vec<Who>,
}

/// Nothing when nobody is to be asked.
#[tauri::command(async)]
pub fn mind_who(app: AppHandle) -> Option<Answers> {
    let (s, here) = (crate::current(&app), Here::now());
    let who = who(&s, &here)?;
    let there = [(Who::ChatGpt, true), (Who::Claude, here.claude), (Who::Codex, here.codex)];
    let choice = there.into_iter().filter(|(_, is)| *is && s.mind == "auto").map(|(who, _)| who).collect();
    Some(Answers { who, agreed: agreed(&s, &here, who), choice })
}

/// The user has read where a question goes, and wants it asked.
#[tauri::command(async)]
pub fn mind_agree(app: AppHandle, who: String) {
    if ["claude", "codex", "ollama", "openai"].contains(&who.as_str()) {
        crate::presence::keep(&app, |s| {
            if !s.mind_told.contains(&who) {
                s.mind_told.push(who);
            }
        });
    }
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
}

/// Asks. What is said comes as `mind` events with this `id`; the last one says how it ended.
///
/// It takes a while and waits for others: on a thread of its own, where it may. Whatever happens there, the
/// page hears of an end.
#[tauri::command(async)]
pub fn mind_ask(app: AppHandle, id: String, text: String, how: How) {
    std::thread::spawn(move || {
        let asking = || {
            let How { web, attached, given, thought } = how;
            let attached = match given.map(|number| given::attached(&number)) {
                Some(Err(why)) => return tell(&app, &id, &why, "failed", ""),
                Some(Ok(read)) => Some(read),
                None => attached,
            };
            // Whatever the page says: with something of the user's along, nothing is looked up.
            let web = web && attached.is_none();
            ask(&app, id.clone(), Question { text: &text, attached: attached.as_ref(), web }, thought.as_deref());
        };
        if std::panic::catch_unwind(std::panic::AssertUnwindSafe(asking)).is_err() {
            asked().take();
            crate::talk::mascot(&app, if crate::talk::is_open() { "open" } else { "" });
            tell(&app, &id, "", "failed", "");
        }
    });
}

fn tell(app: &AppHandle, id: &str, text: &str, state: &'static str, help: &'static str) {
    let _ = app.emit_to(crate::talk::LABEL, "mind", News { id: id.into(), text: text.into(), state, help });
}

/// `thought`: instead of the user's own choice in Settings.
pub fn ask(app: &AppHandle, id: String, question: Question, thought: Option<&str>) {
    let this = Asked { id: id.clone(), stopped: Arc::default(), child: Arc::default() };
    let mine = Asked { id: id.clone(), stopped: this.stopped.clone(), child: this.child.clone() };
    if let Some(before) = asked().replace(this) {
        stop(&before);
    }
    let tell = |text: &str, state: &'static str| tell(app, &id, text, state, "");
    let mut help = "";
    crate::talk::mascot(app, "thinks");
    let (s, here) = (crate::current(app), Here::now());
    let thought = thought.filter(|t| THOUGHTS.contains(t)).unwrap_or(&s.mind_thought);
    let answer = match who(&s, &here) {
        _ if question.text.len() > MOST_ASKED => {
            Err(pick("That is too much text at once.", "Bu, tek seferde fazla uzun.").into())
        }
        None => {
            Err(pick("Answers are switched off in Settings → Assistant.", "Yanıtlar Ayarlar → Asistan'da kapalı.")
                .into())
        }
        Some(who) if !agreed(&s, &here, who) => {
            Err(pick("You haven't agreed to ask anybody yet.", "Kimseye sorulmasına henüz izin vermedin.").into())
        }
        Some(who) if question.attached.is_some_and(|attached| !who.reads(attached)) => Err(say!(
            "{name} can't read that. ChatGPT and Claude Code can.",
            "{name} bunu okuyamaz. ChatGPT ve Claude Code okuyabilir.",
            name = who.called()
        )),
        Some(Who::ChatGpt) => {
            let mut last = Instant::now() - PACE;
            let told = |text: &str, state| {
                if state != "thinks" || last.elapsed() >= PACE {
                    last = Instant::now();
                    tell(text, state);
                }
            };
            let answer = crate::chatgpt::answer(app, WHAT_YOU_ARE, question, thought, &mine.stopped, MOST_SAID, told);
            tauri::async_runtime::block_on(answer).map_err(|trouble| {
                help = trouble.help();
                trouble.words()
            })
        }
        Some(who @ (Who::Claude | Who::Codex)) => {
            match found::program(who.name()) {
                None => Err(say!("{name} isn't on this computer.", "{name} bu bilgisayarda yok.", name = who.called())),
                Some(program) => {
                    let run = |old| {
                        let call = match who {
                            Who::Claude => claude(&program, thought, question, old),
                            _ => codex(&program, thought, question, old).map_err(|e| e.to_string())?,
                        };
                        run(call, &mine, tell)
                    };
                    run(false)
                        .or_else(|why| if knows_no_such_switch(&why) { run(true) } else { Err(why) })
                        .map_err(|why| if why.is_empty() { why } else { sorry(who, &why) })
                }
            }
        }
        Some(who) => {
            let (provider, model) =
                if who == Who::OpenAi { ("openai", &s.openai_model) } else { ("ollama", &s.ollama_model) };
            let asked = crate::prompts::complete(WHAT_YOU_ARE, question.text, question.attached, provider, model);
            tauri::async_runtime::block_on(asked)
        }
    };
    let over = asked().as_ref().is_some_and(|a| a.id == id);
    if over {
        asked().take();
        crate::talk::mascot(app, if crate::talk::is_open() { "open" } else { "" });
    }
    if mine.stopped.load(Ordering::SeqCst) {
        return tell("", "stopped");
    }
    match answer {
        Ok(text) => tell(&text, "done"),
        Err(why) => {
            log::line(format!("mind: no answer: {why}"));
            self::tell(app, &id, &why, "failed", help);
        }
    }
}

fn stop(asked: &Asked) {
    asked.stopped.store(true, Ordering::SeqCst);
    if let Some(child) = asked.child.lock().unwrap_or_else(PoisonError::into_inner).as_mut() {
        end(child);
    }
}

/// The user has read enough.
#[tauri::command(async)]
pub fn mind_stop(id: String) {
    if let Some(asked) = asked().as_ref().filter(|a| a.id == id) {
        stop(asked);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn whoever_is_there_answers_unless_the_user_chose() {
        let pick = |mind: &str, there: &[&str], told: &[&str]| {
            let s = Settings {
                mind: mind.into(),
                prompt_provider: if there.contains(&"openai") { "openai".into() } else { "ollama".into() },
                mind_told: told.iter().map(|who| who.to_string()).collect(),
                ..Settings::default()
            };
            who(&s, &here(there))
        };
        assert_eq!(pick("auto", &["chatgpt", "claude", "codex"], &["claude"]), Some(Who::ChatGpt), "signed in");
        assert_eq!(pick("auto", &["claude", "codex"], &["claude", "codex"]), Some(Who::Claude));
        assert_eq!(pick("auto", &["claude", "codex"], &["codex"]), Some(Who::Codex), "the one with a yes");
        assert_eq!(pick("auto", &["openai"], &["openai"]), Some(Who::OpenAi));
        // Nobody has a yes yet, or the one with it is gone.
        assert_eq!(pick("auto", &["claude", "codex"], &[]), Some(Who::ChatGpt));
        assert_eq!(pick("auto", &[], &["claude"]), Some(Who::ChatGpt));
        assert_eq!(pick("codex", &["chatgpt", "claude"], &[]), Some(Who::Codex));
        assert_eq!(pick("off", &["chatgpt", "claude"], &["claude"]), None);
    }

    #[test]
    fn nobody_out_there_is_asked_before_the_user_has_agreed() {
        let with = |model: &str, told: &[&str]| Settings {
            ollama_model: model.into(),
            mind_told: told.iter().map(|who| who.to_string()).collect(),
            ..Settings::default()
        };
        let (own, out) = ("llama3.2:3b", here(&["claude", "codex"]));
        for who in [Who::Claude, Who::Codex, Who::OpenAi] {
            assert!(!agreed(&with(own, &[]), &out, who), "{who:?}");
            assert!(agreed(&with(own, &[who.name()]), &out, who), "{who:?}");
        }
        // A yes to one is none to another, and ChatGPT's is given by signing in.
        assert!(!agreed(&with(own, &["claude"]), &out, Who::OpenAi));
        assert!(!agreed(&with(own, &["chatgpt"]), &out, Who::ChatGpt));
        assert!(agreed(&with(own, &[]), &here(&["chatgpt"]), Who::ChatGpt));
        // Ollama on this computer needs none, but for a model that runs on its makers' servers.
        assert!(agreed(&with(own, &[]), &out, Who::Ollama));
        assert!(agreed(&with("", &[]), &out, Who::Ollama));
        for model in ["gpt-oss:120b-cloud", "kimi-k2:cloud"] {
            assert!(!agreed(&with(model, &[]), &out, Who::Ollama), "{model}");
        }
    }

    fn here(there: &[&str]) -> Here {
        let has = |name| there.contains(&name);
        Here { chatgpt: has("chatgpt"), claude: has("claude"), codex: has("codex") }
    }

    #[test]
    fn claude_is_heard_as_it_speaks() {
        let part = r#"{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hel"}},"session_id":"x"}"#;
        assert_eq!(heard_from_claude(part), Heard::Part("Hel".into()));
        let thinks = r#"{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"…"}}}"#;
        assert_eq!(heard_from_claude(thinks), Heard::Nothing);
        for kind in ["tool_use", "server_tool_use"] {
            let search = format!(
                r#"{{"type":"stream_event","event":{{"type":"content_block_start","index":1,"content_block":{{"type":"{kind}","name":"WebSearch"}}}}}}"#
            );
            assert_eq!(heard_from_claude(&search), Heard::Searches);
        }
        assert_eq!(
            heard_from_claude(r#"{"type":"result","subtype":"success","is_error":false,"result":" Hello. "}"#),
            Heard::Whole("Hello.".into())
        );
        assert_eq!(
            heard_from_claude(r#"{"type":"result","subtype":"success","is_error":true,"result":"Not logged in"}"#),
            Heard::Failed("Not logged in".into())
        );
        assert_eq!(
            heard_from_claude(r#"{"type":"result","subtype":"error_max_turns","is_error":false}"#),
            Heard::Failed("error_max_turns".into())
        );
        assert_eq!(heard_from_claude("not json"), Heard::Nothing);
    }

    #[test]
    fn codex_is_heard_once_it_has_finished_a_message() {
        let said = r#"{"type":"item.completed","item":{"id":"item_2","type":"agent_message","text":"Hi"}}"#;
        assert_eq!(heard_from_codex(said), Heard::Whole("Hi".into()));
        let warns = r#"{"type":"item.completed","item":{"id":"item_0","type":"error","message":"careful"}}"#;
        assert_eq!(heard_from_codex(warns), Heard::Nothing);
        assert_eq!(heard_from_codex(r#"{"type":"turn.failed","error":{"message":"no"}}"#), Heard::Failed("no".into()));
    }

    /// Nothing the user writes stands in the list of processes, and nothing a .cmd file would trip over.
    #[test]
    fn the_question_goes_in_by_the_standard_input() {
        let nasty = Question { text: "50% \"off\" & more\nnext line", attached: None, web: true };
        let (one, other) = (Path::new("claude"), Path::new("codex"));
        for call in [
            claude(one, "quick", nasty, false),
            claude(one, "quick", nasty, true),
            codex(other, "balanced", nasty, false).unwrap(),
            codex(other, "balanced", nasty, true).unwrap(),
        ] {
            let args: Vec<String> = call.command.get_args().map(|a| a.to_string_lossy().into_owned()).collect();
            assert!(args.iter().all(|a| !a.contains("off") && !a.contains(['\n', '%', '"'])), "{args:?}");
            assert!(String::from_utf8(call.input).unwrap().contains("off"));
        }
        let args = |web| -> Vec<String> {
            let call = claude(one, "", Question { text: "", attached: None, web }, false);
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
        let codex = codex(other, "", Question { text: "", attached: None, web: false }, false).unwrap();
        assert!(codex.command.get_args().any(|a| a == "disabled"));
    }

    fn attached(mime: &str) -> Attached {
        Attached { mime: mime.into(), base64: "aGVsbG8=".into() }
    }

    #[test]
    fn a_picture_and_a_pdf_go_along_beside_the_question() {
        for (mime, kind) in [("image/jpeg", "image"), ("application/pdf", "document")] {
            let attached = attached(mime);
            let question = Question { text: "What is it?", attached: Some(&attached), web: false };
            let input: Value = serde_json::from_slice(&claude(Path::new("claude"), "", question, false).input).unwrap();
            let content = &input["message"]["content"];
            assert_eq!((&content[0]["type"], &content[1]["text"]), (&json!(kind), &json!("What is it?")));
            assert_eq!(content[0]["source"], json!({"type": "base64", "media_type": mime, "data": "aGVsbG8="}));
        }
        let (picture, pdf) = (attached("image/png").for_openai(), attached("application/pdf").for_openai());
        assert_eq!(picture, json!({"type": "input_image", "image_url": "data:image/png;base64,aGVsbG8="}));
        assert_eq!(pdf["file_data"], "data:application/pdf;base64,aGVsbG8=");
    }

    /// Tried with Codex 0.179: it takes "-" after a picture for one more, reads a comma as the end of a
    /// name, and tells the model where the picture lies.
    #[test]
    fn codex_gets_a_picture_as_a_file_that_goes_with_it() {
        let picture = attached("image/png");
        let question = Question { text: "?", attached: Some(&picture), web: false };
        let call = codex(Path::new("codex"), "", question, false).unwrap();
        let args: Vec<String> = call.command.get_args().map(|a| a.to_string_lossy().into_owned()).collect();
        let [.., switch, name, end, input] = args.as_slice() else { panic!("{args:?}") };
        assert_eq!((switch.as_str(), end.as_str(), input.as_str()), ("-i", "--", "-"));
        assert!(name.starts_with("../lent/picture-") && name.ends_with(".png") && !name.contains(','), "{name}");
        let file = call.lent.as_ref().unwrap().0.clone();
        assert_eq!(nowhere().unwrap().join(name).canonicalize().unwrap(), file.canonicalize().unwrap());
        assert_eq!(std::fs::read(&file).unwrap(), b"hello");
        drop(call);
        assert!(!file.exists(), "nothing of it stays");
        assert!(Lent::new(&Attached { mime: "image/png".into(), base64: "?".into() }).is_err());
    }

    #[test]
    fn who_can_read_what() {
        let (picture, pdf, other) = (attached("image/webp"), attached("application/pdf"), attached("image/heic"));
        for who in [Who::ChatGpt, Who::Claude, Who::Codex, Who::Ollama, Who::OpenAi] {
            assert!(who.reads(&picture) && !who.reads(&other), "{who:?}");
            assert_eq!(who.reads(&pdf), !matches!(who, Who::Codex | Who::Ollama), "{who:?}");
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
            Call { command, input: b"question\n".to_vec(), read: heard_from_claude, lent: None }
        };
        let mine = || Asked { id: "1".into(), stopped: Arc::default(), child: Arc::default() };
        let mut told = Vec::new();
        let line = r#"read q; printf '%s\n' '{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"Hel"}}}' '{"type":"result","subtype":"success","is_error":false,"result":"Hello"}'"#;
        assert_eq!(run(program(line), &mine(), |t, s| told.push((t.to_string(), s))), Ok("Hello".into()));
        assert_eq!(told, [("Hel".to_string(), "thinks")]);
        assert_eq!(run(program("echo 'no such flag' >&2; exit 3"), &mine(), |_, _| ()), Err("no such flag".into()));

        let long = mine();
        let same = Asked { id: "1".into(), stopped: long.stopped.clone(), child: long.child.clone() };
        let stopper = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(300));
            stop(&same);
        });
        let begun = Instant::now();
        assert_eq!(run(program("sleep 30 & sleep 30"), &long, |_, _| ()), Err(String::new()));
        assert!(begun.elapsed() < Duration::from_secs(5), "it and what it started are gone");
        stopper.join().unwrap();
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
