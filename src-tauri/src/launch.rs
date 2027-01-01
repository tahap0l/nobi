// A new session from the island: the user's terminal opens in a project folder and runs the agent they chose
// (`launch/who.rs`), with the first message when one was typed, in a work tree of its own when they want that
// (`worktrees`). The session then shows on the island like any other, through the hooks.
//
// The first message is the user's own text, and nothing reads it as a command:
// - Windows: Nobi starts the agent's program itself, in a console window of its own, with the message as one argument. An
//   .exe gets it as it is; what npm installed is a .cmd that runs through cmd.exe, and Rust's standard library quotes a
//   batch file's arguments so that cmd.exe reads them as text, or refuses to start it (CVE-2024-24576). No PowerShell in
//   between: Windows PowerShell hands an argument with a double quote in it over as several.
// - macOS and Linux: it travels in an environment variable (NOBI_PROMPT), and the user's own shell runs
//   `claude "$nobi_prompt"`: a variable's value is never read again as shell syntax. So does whatever else is made of the
//   user's own things (a picture's path, the work tree's name): the scripts themselves are made of constants.
// Agents read a message, too: one that starts with "-" would be an option (`--dangerously-skip-permissions`), one that
// starts with "!" is a command to Codex and Copilot CLI, which run it at once, with "&" Claude Code would send it to a
// session on the web, and a single word may be a command of the program's own (`codex logout`). Each gets a space in front.

mod claude;
pub mod files;
pub mod who;

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::i18n::{pick, say};
use crate::worktree::Tree;
use crate::worktrees::{self, Along, Cannot, Made};
use who::{Agent, Takes};

pub use who::by_program as agent_by_program;

/// Longest first message, in characters. macOS and Linux take 128 KB in one variable and one argument.
const MAX_PROMPT: usize = 20_000;
/// The same through a .cmd: cmd.exe takes at most 8,191 characters on its command line, and quoting makes them longer.
#[cfg_attr(not(windows), allow(dead_code))]
const MAX_FOR_CMD: usize = 4_000;

/// What the user's words are called on their way through the environment (macOS and Linux).
const DIR: &str = "NOBI_DIR";
const PROMPT: &str = "NOBI_PROMPT";
const TREE: &str = "NOBI_TREE";
/// The number of a session of before. It comes out of the agent's own files.
const SESSION: &str = "NOBI_SESSION";
/// The name of a machine of the user's.
const MACHINE: &str = "NOBI_MACHINE";
const PICTURES: [&str; files::MOST] = [
    "NOBI_PICTURE_1",
    "NOBI_PICTURE_2",
    "NOBI_PICTURE_3",
    "NOBI_PICTURE_4",
    "NOBI_PICTURE_5",
    "NOBI_PICTURE_6",
    "NOBI_PICTURE_7",
    "NOBI_PICTURE_8",
];

/// What Claude Code tells the programs it starts. When Nobi is one of them (somebody had it install Nobi), a session from
/// the island would take itself for a part of that one.
#[cfg_attr(target_os = "macos", allow(dead_code))]
const NOT_ITS_CHILD: [&str; 4] =
    ["CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_CHILD_SESSION", "CLAUDE_CODE_SESSION_ID"];

/// Why no session started.
#[derive(Debug, PartialEq)]
enum Failure {
    Folder,
    TooLong,
    /// No agent Nobi knows how to start.
    NoAgent,
    NoProgram(&'static str),
    /// One of the files that were to go along.
    NoFile(String),
    Tree(Cannot),
    #[cfg_attr(not(target_os = "linux"), allow(dead_code))]
    NoTerminal,
    Start(String),
}

impl Failure {
    fn message(&self) -> String {
        match self {
            Self::Folder => pick(
                "That folder can't be used: it has to be a folder on this computer.",
                "Bu klasör kullanılamaz: bu bilgisayardaki bir klasör olmalı.",
            )
            .into(),
            Self::TooLong => {
                pick("The first message is too long for a new session.", "İlk mesaj yeni bir oturum için çok uzun.")
                    .into()
            }
            Self::NoAgent => pick("Nobi can't start that agent.", "Nobi bu ajanı başlatamıyor.").into(),
            Self::NoProgram(name) => {
                say!("{agent} wasn't found on this computer.", "{agent} bu bilgisayarda bulunamadı.", agent = name)
            }
            Self::NoFile(name) => {
                say!("“{name}” isn't there any more.", "“{name}” artık yerinde değil.", name = name)
            }
            Self::Tree(why) => why.message(),
            Self::NoTerminal => pick(
                "No terminal was found to start it in. Put yours in the TERMINAL environment variable.",
                "Başlatılacak bir terminal bulunamadı. Kendi terminalini TERMINAL ortam değişkenine yaz.",
            )
            .into(),
            Self::Start(_) => pick("The terminal didn't start.", "Terminal başlatılamadı.").into(),
        }
    }

    /// What the log says: why, never the message itself, nor what is called after it.
    fn log_text(&self) -> String {
        match self {
            Self::Start(why) => format!("the terminal didn't start: {why}"),
            Self::NoFile(_) => "a file is gone".into(),
            Self::Tree(Cannot::Said(_)) => "git made no worktree".into(),
            other => format!("{other:?}"),
        }
    }
}

/// The first message as it is handed over: without control characters but for new lines and tabs, trimmed, and nothing an
/// agent would take for an option or a command.
fn clean_prompt(prompt: &str) -> String {
    let text = prompt.replace("\r\n", "\n").replace('\r', "\n");
    let text = text.replace(|c: char| c.is_control() && c != '\n' && c != '\t', " ");
    let text = text.trim();
    let one_word = !text.starts_with(['/', '@']) && !text.contains(char::is_whitespace);
    if text.starts_with(['-', '!', '&']) || one_word && !text.is_empty() {
        format!(" {text}")
    } else {
        text.to_string()
    }
}

/// The same on one line.
fn on_one_line(text: &str) -> String {
    let start = if text.starts_with(' ') { " " } else { "" };
    format!("{start}{}", text.split_whitespace().collect::<Vec<_>>().join(" "))
}

// ── What is run ──────────────────────────────────────────────────────────────

/// A word of the command line.
#[derive(Clone, Debug, PartialEq, Eq)]
enum Word {
    /// Nobi's own.
    Own(&'static str),
    /// The user's, or made of theirs, by the name it has in the environment.
    Given(&'static str, String),
}

/// An agent and all it is told, and the folder it starts in.
struct Line {
    agent: &'static Agent,
    folder: String,
    /// The terminal itself starts here, in the user's own folder: it isn't to stand in a work tree that may go. Elsewhere
    /// it starts in a folder of its own, or is the agent's alone.
    #[cfg_attr(not(target_os = "linux"), allow(dead_code))]
    window: String,
    message: String,
    /// Before the message.
    first: Vec<Word>,
    /// Behind it.
    last: Vec<Word>,
}

impl Line {
    /// What follows the program's name.
    fn words(&self) -> Vec<Word> {
        let mut words = self.first.clone();
        let own = |words: &'static [&'static str]| words.iter().map(|word| Word::Own(word));
        if self.message.is_empty() {
            words.extend(own(self.agent.bare));
        } else {
            let message = Word::Given(PROMPT, self.message.clone());
            match self.agent.takes {
                Takes::Last => words.push(message),
                Takes::After(before) => words.extend(own(before).chain([message])),
                Takes::Piped => {}
            }
        }
        words.extend(self.last.iter().cloned());
        words
    }

    /// What goes to its standard input.
    fn piped(&self) -> Option<&str> {
        Some(self.message.as_str()).filter(|text| self.agent.takes == Takes::Piped && !text.is_empty())
    }

    /// What travels in the environment, by its names: the message and all else that is the user's.
    #[cfg_attr(windows, allow(dead_code))]
    fn given(&self) -> Vec<(&'static str, String)> {
        let given = |word: Word| if let Word::Given(name, text) = word { Some((name, text)) } else { None };
        let piped = self.piped().map(|text| (PROMPT, text.to_string()));
        self.words().into_iter().filter_map(given).chain(piped).collect()
    }
}

/// A folder a session may start in: an existing folder, given by its whole
/// path, on a disk of this computer (`on_local_disk`), with no control
/// character in its name.
pub fn valid_folder(folder: &str) -> bool {
    let path = Path::new(folder);
    !folder.chars().any(char::is_control) && path.is_absolute() && crate::on_local_disk(path) && path.is_dir()
}

// ── macOS and Linux: the shell side ───────────────────────────────────────────

#[cfg_attr(windows, allow(dead_code))]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Shell {
    /// bash and zsh. `builtin cd`: an alias or a function named cd (zoxide's, say) is not asked.
    Bash,
    Fish,
    /// A POSIX login shell for whoever has another one, which takes over once the agent has ended.
    Sh,
}

/// What a shell runs: back to the folder after the user's own start-up files ran (one may `cd` elsewhere), all that was
/// given out of the environment, then the agent, then the user's shell once that quits. Nothing in it is the user's.
#[cfg_attr(windows, allow(dead_code))]
fn script(line: &Line, shell: Shell) -> String {
    let names: Vec<&str> = line.given().iter().map(|(name, _)| *name).collect();
    let words = line.words().into_iter().map(|word| match word {
        Word::Own(word) => format!(" {word}"),
        Word::Given(name, _) => format!(" \"${}\"", name.to_lowercase()),
    });
    let run = format!("{}{}", line.agent.program, words.collect::<String>());
    let run = match line.piped() {
        Some(_) => format!("printf \"%s\\n\" \"${}\" | {run}", PROMPT.to_lowercase()),
        None => run,
    };
    let take = |set: fn(&str) -> String| names.iter().map(|name| set(name)).collect::<String>();
    let plainly = |name: &str| format!("{}=${name}; ", name.to_lowercase());
    let left = std::iter::once(DIR).chain(names.iter().copied()).collect::<Vec<_>>().join(" ");
    match shell {
        Shell::Bash => {
            format!("builtin cd -- \"${DIR}\" || exit 1; {}unset {left}; {run}; exec \"$SHELL\" -l", take(plainly))
        }
        Shell::Sh => {
            format!("cd -- \"${DIR}\" || exit 1; {}unset {left}; {run}; exec \"${{SHELL:-/bin/sh}}\" -l", take(plainly))
        }
        Shell::Fish => format!(
            "builtin cd \"${DIR}\"; or exit 1; {}set -e {left}; {run}; exec \"$SHELL\" -l",
            take(|name| format!("set -l {} \"${name}\"; ", name.to_lowercase()))
        ),
    }
}

/// The shell's single quotes: 'it'\''s' for it's.
#[cfg_attr(windows, allow(dead_code))]
fn sh_quote(text: &str) -> String {
    format!("'{}'", text.replace('\'', r"'\''"))
}

/// What /bin/sh runs in the new terminal: the user's login shell (so an agent is found as in any terminal they open, aliases
/// included), told the folder and the message by the environment.
#[cfg_attr(windows, allow(dead_code))]
fn dispatch_script(line: &Line) -> String {
    let quoted = |shell| sh_quote(&script(line, shell));
    format!(
        "case \"${{SHELL##*/}}\" in bash|zsh) exec \"$SHELL\" -l -i -c {};; fish) exec \"$SHELL\" -l -i -c {};; \
         *) exec /bin/sh -l -c {};; esac",
        quoted(Shell::Bash),
        quoted(Shell::Fish),
        quoted(Shell::Sh),
    )
}

/// macOS: the .command file Terminal runs. It removes itself, and hands the folder and the message on in single quotes, which
/// nothing in them can end.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn command_file(line: &Line) -> String {
    let mut text = String::from("#!/bin/sh\nrm -f -- \"$0\"\n");
    for (name, value) in std::iter::once((DIR, line.folder.clone())).chain(line.given()) {
        text.push_str(&format!("{name}={}\nexport {name}\n", sh_quote(&value)));
    }
    text.push_str(&dispatch_script(line));
    text.push('\n');
    text
}

// ── Linux: the terminal ───────────────────────────────────────────────────────

/// The terminals tried after $TERMINAL, best first: the desktop's own default
/// (x-terminal-emulator on Debian and Ubuntu), then the usual ones.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
const LINUX_TERMINALS: &[&str] = &[
    "x-terminal-emulator",
    "gnome-terminal",
    "ptyxis",
    "konsole",
    "xfce4-terminal",
    "kitty",
    "alacritty",
    "wezterm",
    "foot",
    "xterm",
];

/// The terminals to try, in order: the program $TERMINAL names first.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn terminal_candidates(env_terminal: Option<&str>) -> Vec<String> {
    let mut out: Vec<String> =
        env_terminal.and_then(|t| t.split_whitespace().next()).map(str::to_string).into_iter().collect();
    for name in LINUX_TERMINALS {
        if !out.iter().any(|t| t == name) {
            out.push(name.to_string());
        }
    }
    out
}

/// The arguments that make `terminal` open a window in `dir` running
/// `command`. A terminal not in the list gets xterm's `-e`, which
/// x-terminal-emulator has to take too. konsole, xfce4-terminal and wezterm
/// are asked for a process of their own, so the window gets this environment
/// (`Line::given`) and not that of a copy already running.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn terminal_args(terminal: &str, dir: &str, command: &[String]) -> Vec<String> {
    let name = Path::new(terminal).file_name().and_then(|n| n.to_str()).unwrap_or(terminal);
    let mut args: Vec<String> = match name {
        "gnome-terminal" => vec![format!("--working-directory={dir}"), "--".into()],
        "ptyxis" => vec!["--new-window".into(), "-d".into(), dir.into(), "--".into()],
        "konsole" => vec!["--separate".into(), "--workdir".into(), dir.into(), "-e".into()],
        "xfce4-terminal" => vec!["--disable-server".into(), format!("--working-directory={dir}"), "-x".into()],
        "kitty" => vec!["--directory".into(), dir.into()],
        "alacritty" => vec!["--working-directory".into(), dir.into(), "-e".into()],
        "wezterm" => vec!["start".into(), "--always-new-process".into(), "--cwd".into(), dir.into(), "--".into()],
        "foot" => vec![format!("--working-directory={dir}")],
        _ => vec!["-e".into()],
    };
    args.extend(command.iter().cloned());
    args
}

/// A program on $PATH that can be run, or the one an absolute path names.
/// Folders on $PATH given relatively are skipped: they would be looked for
/// wherever Nobi happens to run.
#[cfg(target_os = "linux")]
fn executable(name: &str) -> Option<std::path::PathBuf> {
    use std::os::unix::fs::PermissionsExt;
    let runnable = |p: &Path| std::fs::metadata(p).is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0);
    if Path::new(name).is_absolute() {
        return Some(std::path::PathBuf::from(name)).filter(|p| runnable(p));
    }
    if name.contains('/') {
        return None;
    }
    let dirs = std::env::var_os("PATH")?;
    std::env::split_paths(&dirs).filter(|d| d.is_absolute()).map(|d| d.join(name)).find(|p| runnable(p))
}

#[cfg(target_os = "linux")]
fn start(line: &Line) -> Result<String, Failure> {
    let command = vec!["/bin/sh".to_string(), "-c".to_string(), dispatch_script(line)];
    let env_terminal = std::env::var("TERMINAL").ok();
    let mut tried = false;
    for candidate in terminal_candidates(env_terminal.as_deref()) {
        let Some(path) = executable(&candidate) else { continue };
        tried = true;
        let mut window = crate::sys::command(&path);
        NOT_ITS_CHILD.iter().for_each(|name| {
            window.env_remove(name);
        });
        window
            .args(terminal_args(&candidate, &line.window, &command))
            .env(DIR, &line.folder)
            .envs(line.given())
            .current_dir(&line.window)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null());
        match crate::sys::spawn_detached(&mut window) {
            Ok(_) => return Ok(candidate),
            Err(err) => crate::log::line(format!("launch: {candidate} didn't start: {err}")),
        }
    }
    Err(if tried { Failure::Start("no terminal started".into()) } else { Failure::NoTerminal })
}

// ── macOS ─────────────────────────────────────────────────────────────────────

/// Writes the .command file into a folder of Nobi's own in the user's private
/// temporary folder: a new file each time (never one that is already there,
/// nor a link), readable and runnable by the user only. Terminal shows its name.
#[cfg(unix)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn write_command_file(dir: &Path, title: &str, script: &str) -> std::io::Result<std::path::PathBuf> {
    use std::io::Write;
    use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
    std::fs::DirBuilder::new().recursive(true).mode(0o700).create(dir)?;
    let meta = std::fs::symlink_metadata(dir)?;
    if !meta.is_dir() || meta.permissions().mode() & 0o077 != 0 {
        return Err(std::io::Error::other("the launch folder isn't private"));
    }
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    for attempt in 0..16u32 {
        let id = (stamp as u64) ^ (u64::from(std::process::id()) << 32) ^ u64::from(attempt).wrapping_mul(0x9E37_79B9);
        let path = dir.join(format!("{title} {:08x}.command", id & 0xFFFF_FFFF));
        match std::fs::OpenOptions::new().write(true).create_new(true).mode(0o700).open(&path) {
            Ok(mut file) => {
                file.write_all(script.as_bytes())?;
                return Ok(path);
            }
            Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(err) => return Err(err),
        }
    }
    Err(std::io::Error::other("no free name for the launch script"))
}

#[cfg(target_os = "macos")]
fn start(line: &Line) -> Result<String, Failure> {
    let dir = std::env::temp_dir().join("nobi-launch");
    let script = write_command_file(&dir, line.agent.name(), &command_file(line));
    let script = script.map_err(|e| Failure::Start(e.to_string()))?;
    let opened = crate::sys::spawn_detached(
        std::process::Command::new("/usr/bin/open")
            .args(["-a", "Terminal"])
            .arg(&script)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null()),
    );
    // The script removes itself when it runs; this catches a Terminal that
    // never ran it, so the message does not stay on the disk.
    let stale = script.clone();
    let _ = std::thread::Builder::new().name("launch-cleanup".into()).spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(120));
        let _ = std::fs::remove_file(stale);
    });
    match opened {
        Ok(_) => Ok("Terminal".into()),
        Err(err) => {
            let _ = std::fs::remove_file(&script);
            Err(Failure::Start(err.to_string()))
        }
    }
}

// ── Windows ───────────────────────────────────────────────────────────────────

/// What the program gets: the words one by one, and through npm's .cmd on one line, as cmd.exe ends at a new one.
#[cfg_attr(not(windows), allow(dead_code))]
fn arguments(line: &Line, through_cmd: bool) -> Result<Vec<String>, Failure> {
    let word = |word| match word {
        Word::Own(word) => word.to_string(),
        Word::Given(_, text) if through_cmd => on_one_line(&text),
        Word::Given(_, text) => text,
    };
    let words: Vec<String> = line.words().into_iter().map(word).collect();
    let long = through_cmd && words.iter().map(|word| word.chars().count()).sum::<usize>() > MAX_FOR_CMD;
    if long {
        Err(Failure::TooLong)
    } else {
        Ok(words)
    }
}

#[cfg(windows)]
fn start(line: &Line) -> Result<String, Failure> {
    use std::os::windows::process::CommandExt;
    const CREATE_NEW_CONSOLE: u32 = 0x0000_0010;
    let program = crate::found::program(line.agent.program).ok_or(Failure::NoProgram(line.agent.name()))?;
    let through_cmd = program.extension().is_some_and(|end| end.eq_ignore_ascii_case("cmd"));
    let mut cmd = std::process::Command::new(&program);
    NOT_ITS_CHILD.iter().for_each(|name| {
        cmd.env_remove(name);
    });
    cmd.args(arguments(line, through_cmd)?).env("PATH", crate::found::path_for(&program));
    cmd.current_dir(&line.folder).creation_flags(CREATE_NEW_CONSOLE);
    cmd.spawn().map(|_| "a console window".into()).map_err(|e| Failure::Start(e.to_string()))
}

// ── Commands ──────────────────────────────────────────────────────────────────

/// What the launcher asks for. What is planned for later is kept so (`planned.rs`).
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Wish {
    pub folder: String,
    pub prompt: String,
    /// The agent's id.
    pub agent: String,
    /// In a work tree of its own.
    #[serde(default)]
    pub tree: bool,
    #[serde(default)]
    pub along: Along,
    /// What the task is to keep to.
    #[serde(default)]
    pub bounds: crate::bounds::Bounds,
    /// It is set going from the phone (`phone/work.rs`): no page and no plan can say so.
    #[serde(skip)]
    pub phone: bool,
}

/// A line that is ready to run, the name of the agent's own work tree, and that itself where Nobi has made it.
struct Ready {
    line: Line,
    tree: Option<String>,
    made: Option<Made>,
}

fn prepare(wish: &Wish, files: &[files::Given]) -> Result<Ready, Failure> {
    let agent = who::by_id(&wish.agent).filter(|agent| agent.starts_here()).ok_or(Failure::NoAgent)?;
    if !valid_folder(&wish.folder) {
        return Err(Failure::Folder);
    }
    let asked = clean_prompt(&wish.prompt);
    if asked.chars().count() > MAX_PROMPT {
        return Err(Failure::TooLong);
    }
    let folder = PathBuf::from(&wish.folder);
    let mut line = Line {
        agent,
        folder: wish.folder.clone(),
        window: wish.folder.clone(),
        message: String::new(),
        first: Vec::new(),
        last: Vec::new(),
    };
    let mut place = files::Place { folder: folder.clone(), ..files::Place::default() };
    let (mut tree, mut made) = (None, None);
    if wish.tree {
        let task =
            if asked.is_empty() { files.first().map(files::Given::name).unwrap_or_default() } else { asked.clone() };
        let claudes = agent.id == "claude";
        let kind = if claudes { worktrees::CLAUDE } else { worktrees::NOBI };
        let wanted = worktrees::Wanted { folder: &folder, task: &task, agent: agent.id, kind, along: wish.along };
        // Claude Code makes one itself where the user has told it how: from the project's own folder, and where it is
        // trusted.
        let whole = Tree::around(&folder).filter(|tree| claudes && tree.root == folder);
        let project = whole.and_then(|tree| tree.main()).filter(|project| claude::trusts(project));
        let project = project.filter(|project| wish.along == Along::default() && claude::has_a_way(project));
        let name = if let Some(project) = project {
            // Nobody knows yet where that will be: files are told of by their whole paths.
            place.folder = PathBuf::new();
            let name = worktrees::name_for(&wanted).map_err(Failure::Tree)?;
            line.folder = project.to_string_lossy().into_owned();
            line.first = vec![Word::Own("--worktree"), Word::Given(TREE, name.clone())];
            name
        } else {
            let own = worktrees::make(&wanted).map_err(Failure::Tree)?;
            line.folder = own.folder.to_string_lossy().into_owned();
            place.folder.clone_from(&own.folder);
            place.moved = Some((own.from.clone(), own.path.clone()));
            made.insert(own).name.clone()
        };
        tree = Some(name);
    }
    if files.iter().any(|file| file.is_copied_for(agent)) {
        place.copies = worktrees::place_for_files(&place.folder, made.is_some());
    }
    let named = files::named(agent, files, &place);
    if let Some(copies) = &place.copies {
        worktrees::brought(copies);
    }
    let pictures = named.options.into_iter().zip(PICTURES);
    line.last = pictures.flat_map(|((option, path), name)| [Word::Own(option), Word::Given(name, path)]).collect();
    line.message = agent.told(match (asked.is_empty(), named.words.is_empty()) {
        (_, true) => asked,
        // A path at the very beginning would be a command (`/home/…`).
        (true, false) => format!(" {}", named.words.join(" ")),
        (false, false) => format!("{asked} {}", named.words.join(" ")),
    });
    Ok(Ready { line, tree, made })
}

/// An agent is on its way.
#[derive(Debug)]
struct Started {
    /// The terminal it runs in, for the log.
    terminal: String,
    /// The folder it starts in, and the name of its own work tree.
    folder: String,
    tree: Option<String>,
    /// When: what it is known by until its session is heard from (`bounds::session_of`).
    at: u64,
}

fn launch(wish: &Wish, files: &[files::Given]) -> Result<Started, Failure> {
    let Ready { line, tree, made } = prepare(wish, files)?;
    // Before it runs: its first word may come at once.
    let at = crate::bounds::begins(&line.folder, wish.bounds.clone(), wish.phone);
    match start(&line) {
        Ok(terminal) => Ok(Started { terminal, folder: line.folder, tree, at }),
        Err(failure) => {
            crate::bounds::never_began(&line.folder);
            // Nobody will work in it.
            if let Some(made) = &made {
                worktrees::unmake(made);
            }
            Err(failure)
        }
    }
}

/// An agent the launcher offers.
#[derive(Debug, Serialize)]
pub struct Offered {
    id: &'static str,
    name: &'static str,
}

/// The agents on this computer that can be started from the island. None where none is found: Nobi doesn't offer what
/// may not be there.
#[tauri::command(async)]
pub fn launch_agents() -> Vec<Offered> {
    who::here().into_iter().map(|agent| Offered { id: agent.id, name: agent.name() }).collect()
}

/// "Look again": the same, once the user's own shell was asked as well. One may be where nobody else looks.
#[tauri::command(async)]
pub fn launch_look() -> Vec<Offered> {
    let names: Vec<_> = who::AGENTS.iter().map(|agent| agent.program).collect();
    crate::found::ask_the_shell(&names);
    let here = launch_agents();
    crate::log::line(format!("launch: looked again, {} found", here.len()));
    here
}

/// Opens the page on which an agent's maker says how it is installed.
#[tauri::command(async)]
pub fn launch_get(agent: String) -> bool {
    who::page(&agent).is_some_and(crate::sys::open_url)
}

/// Opens the user's terminal with their ssh in it, on the way to the machine they call `name` (`far`). It asks them there
/// what Nobi lets it ask nobody: whether that is the right machine, and for what it needs to get in.
pub fn to_machine(name: &str) -> bool {
    let started = start(&to(name));
    if let Err(why) = &started {
        crate::log::line(format!("launch: no ssh: {}", why.log_text()));
    }
    started.is_ok()
}

fn to(name: &str) -> Line {
    let home = crate::sys::home().to_string_lossy().into_owned();
    Line {
        agent: &who::SSH,
        folder: home.clone(),
        window: home,
        message: String::new(),
        first: vec![Word::Own("--"), Word::Given(MACHINE, name.to_string())],
        last: Vec::new(),
    }
}

/// What came of it.
#[derive(Debug, Serialize)]
pub struct Began {
    /// The name of the work tree it has of its own.
    tree: Option<String>,
}

/// Opens the user's terminal in a folder with an agent, and with the first message when there is one. Rejects with a
/// sentence to show.
#[tauri::command]
pub async fn launch_session(app: AppHandle, wish: Wish) -> Result<Began, String> {
    begin(&app, wish, true).await.map(|(began, _)| began)
}

/// What the island is told of an agent the mascot was sent off for, or that a plan has started.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Sent {
    /// The agent, as in Settings and as its sessions are called.
    pub agent: String,
    pub name: &'static str,
    /// The project it was sent to, and the folder it starts in.
    pub home: String,
    pub folder: String,
    pub tree: Option<String>,
    #[serde(skip)]
    pub at: u64,
}

/// The same for a line typed to the mascot (`src/talk/send-off.ts`), once its user has pressed for it. What lies in the
/// island's launcher stays there. The island knows from here whose end is a letter (`src/island/letters.ts`), and the
/// mascot takes the note and runs off with it.
#[tauri::command]
pub async fn launch_note(app: AppHandle, wish: Wish) -> Result<Began, String> {
    let (began, sent) = begin(&app, wish, false).await?;
    let _ = app.emit_to(crate::island::WINDOW_LABEL, "sent-off", sent);
    crate::talk::close(&app);
    let _ = app.emit_to(crate::buddy::LABEL, "buddy-do", "errand");
    Ok(began)
}

/// The same from the phone (`phone/work.rs`), once its user has pressed *Start* there. Its session is known from the
/// beginning as one the phone has spoken to (`bounds::begins`): what it does that is HIGH or CRITICAL is asked about
/// here. Says what it is known by until then, or why it didn't start.
pub async fn from_phone(app: &AppHandle, wish: Wish) -> Result<u64, String> {
    let wish = Wish { phone: true, ..wish };
    can(&wish)?;
    // Whoever presses here sees in the terminal that a program is gone. There nobody does.
    let id = wish.agent.clone();
    let is_here = tauri::async_runtime::spawn_blocking(move || who::here().iter().any(|agent| agent.id == id));
    if !is_here.await.unwrap_or(false) {
        let name = who::by_id(&wish.agent).map_or("?", |agent| agent.name());
        return Err(Failure::NoProgram(name).message());
    }
    let (_, sent) = begin(app, wish, false).await?;
    let _ = app.emit_to(crate::island::WINDOW_LABEL, "sent-off", &sent);
    Ok(sent.at)
}

async fn begin(app: &AppHandle, wish: Wish, with_files: bool) -> Result<(Began, Sent), String> {
    // Making a work tree writes all of the project's files once more.
    let work = tauri::async_runtime::spawn_blocking(move || {
        let files = if with_files { files::all().map_err(Failure::NoFile) } else { Ok(Vec::new()) };
        on_its_way(&wish, files)
    });
    let sent = work.await.map_err(|err| err.to_string())??;
    if with_files {
        files::gone(app);
    }
    Ok((Began { tree: sent.tree.clone() }, sent))
}

/// Starts it, and says how that went: to the log, and with a sentence where it didn't.
fn on_its_way(wish: &Wish, files: Result<Vec<files::Given>, Failure>) -> Result<Sent, String> {
    // The log gets the folder's name: never its whole path, never the message.
    let name = crate::pipe::folder_name(&wish.folder);
    let agent = who::by_id(&wish.agent).map_or("?", |agent| agent.name());
    match files.and_then(|files| launch(wish, &files)) {
        Ok(Started { terminal, folder, tree, at }) => {
            let of_its_own = if tree.is_some() { ", in a worktree" } else { "" };
            let from = if wish.phone { ", from the phone" } else { "" };
            crate::log::line(format!("launch: {agent} in {name} with {terminal}{of_its_own}{from}"));
            // Those of before that nothing came of: once this one is on its way.
            std::thread::spawn(worktrees::clear_away);
            Ok(Sent { agent: wish.agent.clone(), name: agent, home: wish.folder.clone(), folder, tree, at })
        }
        Err(failure) => {
            crate::log::line(format!("launch: no {agent} in {name}: {}", failure.log_text()));
            Err(failure.message())
        }
    }
}

/// The same at the time it was planned for (`planned.rs`). Whoever presses sees in the terminal that a program is gone;
/// at night nobody does, so that is looked for first.
pub fn as_planned(wish: &Wish, files: &[files::Later]) -> Result<Sent, String> {
    let gone = who::by_id(&wish.agent).filter(|agent| !who::here().iter().any(|here| here.id == agent.id));
    let files = match gone {
        Some(agent) => Err(Failure::NoProgram(agent.name())),
        None => files::back(files).map_err(Failure::NoFile),
    };
    on_its_way(wish, files)
}

/// The files that lie in the launcher, for then. Rejects with a sentence about one that is gone.
pub fn files_for_later() -> Result<Vec<files::Later>, String> {
    files::for_later().map_err(|name| Failure::NoFile(name).message())
}

/// Whether that is something an agent can be started on: who, where, and not too long.
pub fn can(wish: &Wish) -> Result<(), String> {
    let why = match who::by_id(&wish.agent).filter(|agent| agent.starts_here()) {
        None => Failure::NoAgent,
        Some(_) if !valid_folder(&wish.folder) => Failure::Folder,
        Some(_) if wish.prompt.chars().count() > MAX_PROMPT => Failure::TooLong,
        Some(_) => return Ok(()),
    };
    Err(why.message())
}

/// Whether a session of before of this agent's can be taken up again from here.
pub fn takes_up(agent: &str) -> bool {
    who::by_id(agent).is_some_and(|agent| agent.again.is_some() && agent.starts_here())
}

/// What takes it up, in the folder it was at work in: the agent finds it there, and asks nothing.
fn again(agent: &str, folder: &str, number: &str) -> Result<Line, Failure> {
    let agent = who::by_id(agent).filter(|agent| agent.starts_here()).ok_or(Failure::NoAgent)?;
    let word = agent.again.filter(|_| crate::past::is_a_number(number)).ok_or(Failure::NoAgent)?;
    if !valid_folder(folder) {
        return Err(Failure::Folder);
    }
    let home = Some(worktrees::at_home(folder)).filter(|home| valid_folder(home));
    Ok(Line {
        agent,
        folder: folder.into(),
        window: home.unwrap_or_else(|| folder.into()),
        message: String::new(),
        first: vec![Word::Own(word), Word::Given(SESSION, number.into())],
        last: Vec::new(),
    })
}

/// Opens the user's terminal with a session of before, on their press (`past.rs`). Rejects with a sentence to show.
pub fn take_up(agent: &str, folder: &str, number: &str) -> Result<(), String> {
    let name = crate::pipe::folder_name(folder);
    match again(agent, folder, number).and_then(|line| start(&line)) {
        Ok(terminal) => {
            crate::log::line(format!("launch: a session of {agent} in {name} taken up with {terminal}"));
            Ok(())
        }
        Err(failure) => {
            crate::log::line(format!("launch: no session of {agent} in {name}: {}", failure.log_text()));
            Err(failure.message())
        }
    }
}

/// "Other folder…" on the island: the system's folder picker, opened where
/// `start` is. Only a folder a session may start in comes back.
#[tauri::command]
pub async fn launch_pick_folder(app: AppHandle, start: Option<String>) -> Option<String> {
    use crate::picker::{choose, What};
    // GTK would begin with what was opened last, and takes no folder there. The others remember where one was chosen.
    let home = || cfg!(target_os = "linux").then(crate::sys::home);
    let start = start.filter(|d| valid_folder(d)).map(PathBuf::from).or_else(home);
    let title = pick("Choose the project folder", "Proje klasörünü seç");
    let picked = its_project(choose(&app, title, What::Folder, start).await.pop()?).to_string_lossy().into_owned();
    valid_folder(&picked).then_some(picked)
}

/// GTK's picker puts `.git` behind a path that is typed: git's own folder stands for the project it is in.
fn its_project(folder: PathBuf) -> PathBuf {
    let of = folder.parent().filter(|_| folder.file_name().is_some_and(|name| name == ".git"));
    of.map(Path::to_path_buf).unwrap_or(folder)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn strings(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    fn temp_dir(tag: &str) -> std::path::PathBuf {
        let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
        let dir = std::env::temp_dir().join(format!("nobi-launch-test-{tag}-{}-{stamp}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// What `agent` is told of `message` in `folder`.
    fn line(agent: &str, folder: &Path, message: &str) -> Line {
        let wish = Wish {
            folder: folder.to_string_lossy().into_owned(),
            prompt: message.into(),
            agent: agent.into(),
            ..Wish::default()
        };
        prepare(&wish, &[]).unwrap_or_else(|why| panic!("{agent}: {why:?}")).line
    }

    #[test]
    fn the_first_message_is_never_an_option_or_a_command() {
        assert_eq!(clean_prompt("  fix the login bug \n"), "fix the login bug");
        assert_eq!(clean_prompt("first line\r\n\r\n\tsecond line\r"), "first line\n\n\tsecond line");
        assert_eq!(clean_prompt("a \u{0}b\u{1b}[31mc\u{85}d"), "a  b [31mc d");
        assert_eq!(clean_prompt(" \n\t "), "");
        // An agent would read these as its own options.
        assert_eq!(clean_prompt("--dangerously-skip-permissions"), " --dangerously-skip-permissions");
        assert_eq!(clean_prompt("\n-p hi"), " -p hi");
        // Codex and Copilot CLI would run this at once, and Claude Code send that elsewhere.
        assert_eq!(clean_prompt("!rm -rf build"), " !rm -rf build");
        assert_eq!(clean_prompt("& fix it"), " & fix it");
        // A word by itself may be a command of the program's own.
        assert_eq!(clean_prompt("logout"), " logout");
        // Anything else stays as written, quotes and shell syntax included.
        let text = r#"say "hi" & echo $(whoami) `id` 'x' %PATH% ^ ; |"#;
        assert_eq!(clean_prompt(text), text);
        assert_eq!(clean_prompt("/init"), "/init");
        assert_eq!(on_one_line(" -p\n\n\thi  there "), " -p hi there");
    }

    #[test]
    fn each_agent_gets_the_message_in_its_own_way() {
        let dir = temp_dir("ways");
        for (agent, words) in [
            ("claude", vec!["fix it"]),
            ("codex", vec!["fix it"]),
            ("cursor", vec!["fix it"]),
            ("gemini", vec!["-i", "fix it"]),
            ("qwen", vec!["-i", "fix it"]),
            ("copilot", vec!["-i", "fix it"]),
            ("opencode", vec!["--prompt", "fix it "]),
            ("grok", vec!["fix it"]),
            ("goose", vec!["run", "--interactive", "--text", "fix it"]),
            ("kilo", vec!["--prompt", "fix it "]),
            ("pi", vec!["fix it"]),
            ("vibe", vec!["fix it"]),
            ("codebuddy", vec!["fix it"]),
            ("commandcode", vec!["fix it"]),
        ] {
            assert_eq!(arguments(&line(agent, &dir, "fix it"), false).unwrap(), strings(&words), "{agent}");
            let bare: &[&str] = if agent == "goose" { &["session"] } else { &[] };
            assert_eq!(arguments(&line(agent, &dir, " \n"), false).unwrap(), strings(bare), "{agent}, and no message");
        }
        // What only one of them reads as something else than words.
        let told = |agent, message: &str| line(agent, &dir, message).message;
        assert_eq!(told("pi", "@src/cart.ts explain it"), " @src/cart.ts explain it");
        assert_eq!(told("goose", "!rm -rf build"), "> !rm -rf build");
        assert_eq!((told("goose", "fix it!"), told("codex", "!ls")), ("fix it!".into(), " !ls".into()));
        #[cfg(not(windows))]
        assert_eq!(
            (line("amp", &dir, "fix it").piped(), line("amp", &dir, "fix it").words()),
            (Some("fix it"), vec![])
        );
        std::fs::remove_dir_all(dir).unwrap();
    }

    /// Windows: what stands in the command line. cmd.exe, which npm's programs run through, ends it at a new line.
    #[test]
    fn on_windows_the_message_is_one_argument_as_it_is() {
        let dir = temp_dir("windows");
        let text = "say \"hi\" %PATH% $(whoami) & del *\r\n  ^ 'x' !cd!";
        let line = line("codex", &dir, text);
        assert_eq!(arguments(&line, false).unwrap(), ["say \"hi\" %PATH% $(whoami) & del *\n  ^ 'x' !cd!"]);
        assert_eq!(arguments(&line, true).unwrap(), ["say \"hi\" %PATH% $(whoami) & del * ^ 'x' !cd!"]);
        let long = super::tests::line("codex", &dir, &"x ".repeat(MAX_FOR_CMD));
        assert_eq!(arguments(&long, true), Err(Failure::TooLong));
        assert!(arguments(&long, false).is_ok());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn only_an_existing_folder_given_whole_is_a_place_to_start() {
        let dir = temp_dir("folder");
        let file = dir.join("notes.txt");
        std::fs::write(&file, "x").unwrap();
        assert!(valid_folder(&dir.to_string_lossy()));
        assert!(!valid_folder(&file.to_string_lossy()), "a file");
        assert!(!valid_folder(&dir.join("missing").to_string_lossy()), "a folder that isn't there");
        assert!(!valid_folder("relative/folder"));
        assert!(!valid_folder(""));
        assert!(!valid_folder(&format!("{}\n", dir.to_string_lossy())), "a control character");
        #[cfg(windows)]
        assert!(!valid_folder(r"\\server\share\project"), "a network path is never touched");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn git_s_own_folder_stands_for_its_project() {
        for (picked, project) in
            [("/src/shop/.git", "/src/shop"), ("/src/shop", "/src/shop"), ("/srv/shop.git", "/srv/shop.git")]
        {
            assert_eq!(its_project(picked.into()), Path::new(project));
        }
    }

    #[test]
    fn launching_refuses_a_bad_folder_or_a_long_message_before_starting_anything() {
        let dir = temp_dir("refuse");
        // Wherever that lies, this is no repository.
        std::fs::create_dir_all(dir.join(".git")).unwrap();
        let tried = |agent: &str, folder: &str, prompt: &str| {
            let (agent, folder, prompt) = (agent.into(), folder.into(), prompt.into());
            launch(&Wish { folder, prompt, agent, ..Wish::default() }, &[]).unwrap_err()
        };
        let folder = dir.to_string_lossy().into_owned();
        assert_eq!(tried("claude", "relative", "hi"), Failure::Folder);
        assert_eq!(tried("claude", &folder, &"x ".repeat(MAX_PROMPT)), Failure::TooLong);
        assert_eq!(tried("bash", &folder, "hi"), Failure::NoAgent);
        let wish = Wish { folder, agent: "codex".into(), tree: true, ..Wish::default() };
        assert_eq!(launch(&wish, &[]).unwrap_err(), Failure::Tree(Cannot::NoRepository));
        std::fs::remove_dir_all(dir).unwrap();
        // Each failure says something in the user's words, and the log hears nothing of theirs.
        let git = Failure::Tree(Cannot::Said("fatal: '.nobi/worktrees/my-secret' exists".into()));
        for f in [
            Failure::Folder,
            Failure::TooLong,
            Failure::NoAgent,
            Failure::NoProgram("Codex"),
            Failure::NoFile("my-secret.pdf".into()),
            git,
            Failure::NoTerminal,
            Failure::Start("x".into()),
        ] {
            assert!(!f.message().is_empty());
            assert!(!f.log_text().contains("secret"), "{}", f.log_text());
        }
    }

    const NUMBER: &str = "4f1c1f0e-8d3b-4c52-9f0a-2b7f6a1d9e10";

    #[test]
    fn a_session_of_before_is_taken_up_by_its_number_and_by_nothing_else() {
        let dir = temp_dir("again");
        let folder = dir.to_string_lossy().into_owned();
        let words = |agent| again(agent, &folder, NUMBER).map(|line| arguments(&line, true).unwrap());
        assert_eq!(words("claude"), Ok(strings(&["--resume", NUMBER])));
        assert_eq!(words("codex"), Ok(strings(&["resume", NUMBER])));
        // With these nobody has tried it: what takes one up is only copied.
        for agent in ["gemini", "qwen", "opencode", "nobody"] {
            assert!(!takes_up(agent) && words(agent) == Err(Failure::NoAgent), "{agent}");
        }
        for no_number in [
            "",
            "last",
            "--dangerously-skip-permissions",
            "-4f1c1f0e-8d3b",
            "$(touch pwned)",
            "4f1c1f0e 8d3b",
            "4f1c1f0e\n8d3b",
        ] {
            assert_eq!(again("claude", &folder, no_number).err(), Some(Failure::NoAgent), "{no_number}");
        }
        assert_eq!(again("claude", "relative", NUMBER).err(), Some(Failure::Folder));
        // The terminal itself doesn't stand in a work tree that may go.
        let tree = dir.join(".nobi/worktrees/fix-cart");
        std::fs::create_dir_all(&tree).unwrap();
        let line = again("codex", &tree.to_string_lossy(), NUMBER).unwrap();
        assert_eq!((line.folder.as_str(), line.window.as_str()), (&*tree.to_string_lossy(), folder.as_str()));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn single_quotes_hold_anything() {
        assert_eq!(sh_quote("plain"), "'plain'");
        assert_eq!(sh_quote("it's"), r"'it'\''s'");
        assert_eq!(sh_quote(""), "''");
    }

    /// The scripts go inside single quotes: none may hold one. And whatever is asked for, they are the same.
    #[test]
    fn nothing_of_the_users_is_in_a_script() {
        let dir = temp_dir("scripts");
        for agent in who::AGENTS.iter().filter(|agent| agent.starts_here()) {
            let mut plain = line(agent.id, &dir, "hi there");
            let mut nasty = line(agent.id, &dir, "'; touch pwned; '\n\"$(id)\" `id` \\");
            for (line, name) in [(&mut plain, "fix"), (&mut nasty, "$(touch pwned)'\"")] {
                line.first = vec![Word::Own("--worktree"), Word::Given(TREE, name.into())];
                line.last = vec![Word::Own("-i"), Word::Given(PICTURES[0], format!("/tmp/{name}.png"))];
            }
            for shell in [Shell::Bash, Shell::Fish, Shell::Sh] {
                let script = script(&nasty, shell);
                assert_eq!(script, super::script(&plain, shell), "{}", agent.id);
                assert!(!script.contains('\''), "{script}");
                for name in [DIR, PROMPT, TREE, PICTURES[0]] {
                    assert!(script.contains(&format!("${name}")), "{name} is read: {script}");
                }
            }
            let dispatch = dispatch_script(&nasty);
            assert!(dispatch.starts_with("case \"${SHELL##*/}\" in "), "{dispatch}");
            assert!(dispatch.ends_with("esac"), "{dispatch}");
        }
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn terminals_are_tried_from_terminal_then_the_usual_ones() {
        let list = terminal_candidates(None);
        assert_eq!(list[0], "x-terminal-emulator");
        assert_eq!(list.len(), LINUX_TERMINALS.len());
        let list = terminal_candidates(Some("kitty --single-instance"));
        assert_eq!(list[0], "kitty");
        assert_eq!(list.iter().filter(|t| *t == "kitty").count(), 1, "{list:?}");
        assert_eq!(terminal_candidates(Some("  ")), terminal_candidates(None));
    }

    #[test]
    fn each_terminal_is_told_the_folder_and_the_command_its_own_way() {
        let cmd = strings(&["/bin/sh", "-c", "script"]);
        let dir = "/home/dev/my project";
        let args = |t: &str| terminal_args(t, dir, &cmd);
        assert_eq!(
            args("gnome-terminal"),
            strings(&["--working-directory=/home/dev/my project", "--", "/bin/sh", "-c", "script"])
        );
        assert_eq!(
            args("/usr/bin/konsole"),
            strings(&["--separate", "--workdir", dir, "-e", "/bin/sh", "-c", "script"])
        );
        assert_eq!(args("kitty"), strings(&["--directory", dir, "/bin/sh", "-c", "script"]));
        assert_eq!(args("alacritty"), strings(&["--working-directory", dir, "-e", "/bin/sh", "-c", "script"]));
        assert_eq!(
            args("wezterm"),
            strings(&["start", "--always-new-process", "--cwd", dir, "--", "/bin/sh", "-c", "script"])
        );
        assert_eq!(
            args("xfce4-terminal"),
            strings(&["--disable-server", "--working-directory=/home/dev/my project", "-x", "/bin/sh", "-c", "script"])
        );
        assert_eq!(args("ptyxis"), strings(&["--new-window", "-d", dir, "--", "/bin/sh", "-c", "script"]));
        assert_eq!(args("foot"), strings(&["--working-directory=/home/dev/my project", "/bin/sh", "-c", "script"]));
        // xterm, x-terminal-emulator and any terminal we don't know: -e.
        for t in ["xterm", "x-terminal-emulator", "/opt/odd/term"] {
            assert_eq!(args(t), strings(&["-e", "/bin/sh", "-c", "script"]), "{t}");
        }
    }

    #[test]
    fn claude_starts_in_the_work_tree_like_the_others_unless_the_user_has_told_it_how_to_make_one() {
        use crate::hooks::TempHome;
        use crate::worktree::testing::Repo;
        let home = TempHome::new("launch-tree");
        let Some(repo) = Repo::new("launch-tree") else { return };
        repo.write("api/main.ts", "api\n", 60);
        repo.commit();
        let wish = |agent: &str, folder: &Path, task: &str| Wish {
            folder: folder.to_string_lossy().into_owned(),
            prompt: task.into(),
            agent: agent.into(),
            tree: true,
            along: Along::default(),
            bounds: crate::bounds::Bounds::default(),
            phone: false,
        };
        let own = |path: &str| repo.at(path).to_string_lossy().into_owned();
        let words = |line: &Line| arguments(line, false).unwrap();

        let codex = prepare(&wish("codex", &repo.0, "fix the cart"), &[]).unwrap();
        assert_eq!(codex.line.folder, own(".nobi/worktrees/fix-cart"));
        assert_eq!((words(&codex.line), codex.tree.as_deref()), (strings(&["fix the cart"]), Some("fix-cart")));

        // By `--worktree` it would open this one as well, and take it away as it ends, with every file git ignores.
        let claude = prepare(&wish("claude", &repo.0, "fix the menu"), &[]).unwrap();
        assert_eq!(claude.line.folder, own(".claude/worktrees/fix-menu"));
        assert_eq!(words(&claude.line), ["fix the menu"]);

        let trusted = serde_json::json!({"projects": {repo.0.to_string_lossy(): {"hasTrustDialogAccepted": true}}});
        std::fs::write(home.dir.join(".claude.json"), trusted.to_string()).unwrap();
        let claude = prepare(&wish("claude", &repo.0, "fix the list"), &[]).unwrap();
        assert_eq!(claude.line.folder, own(".claude/worktrees/fix-list"));
        assert_eq!(words(&claude.line), ["fix the list"]);
        assert!(repo.at(".claude/worktrees/fix-list/api/main.ts").exists());
        let inside = prepare(&wish("claude", &repo.at("api"), "fix the api"), &[]).unwrap();
        assert_eq!(inside.line.folder, own(".claude/worktrees/fix-api/api"));
        assert_eq!(words(&inside.line), ["fix the api"]);

        // With a way of the user's own, Claude Code makes it, and Nobi only names it.
        repo.write(".claude/settings.json", r#"{"worktree":{"symlinkDirectories":["node_modules"]}}"#, 5);
        let claude = prepare(&wish("claude", &repo.0, "fix the list"), &[]).unwrap();
        assert_eq!(claude.line.folder, repo.0.to_string_lossy());
        assert_eq!(words(&claude.line), ["--worktree", "fix-list-2", "fix the list"]);
        assert!(claude.made.is_none() && !repo.at(".claude/worktrees/fix-list-2").exists());
    }

    /// Runs the launch the way the terminal would, with a stand-in for each agent that writes down where it ran, what it
    /// was given, and what of ours it still saw in its environment.
    #[cfg(unix)]
    mod shell {
        use super::*;
        use std::os::unix::fs::PermissionsExt;
        use std::process::{Command, Stdio};

        const NASTY: [&str; 9] = [
            r#"fix "it" now; rm -rf ~ & $(touch pwned) `touch pwned` 'quoted' $HOME %PATH% \ end"#,
            "two lines\n$(touch pwned)\n\tand a tab \\",
            "--dangerously-skip-permissions",
            "-- ; touch pwned",
            "!touch pwned",
            "'; touch pwned; '",
            "\" ; touch pwned ; \"",
            "'\"'\"'$(touch pwned)'\"'\"' ${IFS} *? ~ {a,b} <(id) >pwned #x",
            "logout",
        ];

        struct Bench {
            root: PathBuf,
            project: PathBuf,
            out: PathBuf,
            /// A shell by a name the launch doesn't know (sh underneath).
            other_shell: PathBuf,
        }

        /// What an agent's stand-in saw.
        #[derive(Debug, PartialEq)]
        struct Seen {
            program: String,
            folder: String,
            args: Vec<String>,
            input: String,
            /// Of Nobi's own names in its environment.
            left: String,
        }

        impl Bench {
            fn new(tag: &str) -> Self {
                let root = temp_dir(tag);
                let home = root.join("home");
                let bin = home.join("bin");
                // A folder name a shell would trip over if it were ever spliced in.
                let project = root.join("my project's $(dir) `x`");
                for d in [&bin, &home.join(".config").join("fish"), &project] {
                    std::fs::create_dir_all(d).unwrap();
                }
                // A login shell sets $PATH afresh (/etc/profile, path_helper): the stand-ins are found the way the
                // user's own are, through their start-up files. Nothing in them asks anything.
                std::fs::write(home.join(".profile"), "PATH=\"$HOME/bin:$PATH\"; export PATH\n").unwrap();
                std::fs::write(home.join(".zshrc"), "PATH=\"$HOME/bin:$PATH\"\n").unwrap();
                std::fs::write(home.join(".config/fish/config.fish"), "set -gx PATH $HOME/bin $PATH\n").unwrap();
                let other_shell = root.join("othershell");
                std::os::unix::fs::symlink("/bin/sh", &other_shell).unwrap();
                let stand_in = bin.join("claude");
                std::fs::write(
                    &stand_in,
                    "#!/bin/sh\nprintf '%s\\0' \"${0##*/}\" \"$PWD\" \"$@\" > \"$LAUNCH_TEST_OUT\"\n\
                     env | grep '^NOBI_' > \"$LAUNCH_TEST_OUT.env\"\n\
                     cat > \"$LAUNCH_TEST_OUT.in\"\n",
                )
                .unwrap();
                std::fs::set_permissions(&stand_in, std::fs::Permissions::from_mode(0o755)).unwrap();
                crate::sys::wait_until_it_can_run(&stand_in);
                for agent in who::AGENTS.iter().filter(|agent| agent.id != "claude") {
                    std::os::unix::fs::symlink(&stand_in, bin.join(agent.program)).unwrap();
                }
                let out = root.join("out");
                Bench { root, project, out, other_shell }
            }

            fn command(&self, shell: &str) -> Command {
                let mut cmd = Command::new("/bin/sh");
                cmd.env_clear()
                    .env("PATH", "/usr/bin:/bin")
                    .env("HOME", self.root.join("home"))
                    .env("ZDOTDIR", self.root.join("home"))
                    .env("SHELL", shell)
                    .env("LAUNCH_TEST_OUT", &self.out)
                    .current_dir("/")
                    .stdin(Stdio::null())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null());
                cmd
            }

            fn run(&self, shell: &str, line: &Line) -> Seen {
                let mut cmd = self.command(shell);
                cmd.arg("-c").arg(dispatch_script(line)).env(DIR, &line.folder).envs(line.given());
                let status = cmd.status().unwrap();
                assert!(status.success(), "{shell}: {status}");
                self.seen().unwrap_or_else(|| panic!("{shell}: {} didn't run", line.agent.id))
            }

            fn seen(&self) -> Option<Seen> {
                let read = |end: &str| {
                    let file = PathBuf::from(format!("{}{end}", self.out.display()));
                    let text = std::fs::read_to_string(&file).ok();
                    let _ = std::fs::remove_file(&file);
                    text
                };
                let (all, left, input) = (read("")?, read(".env")?, read(".in")?);
                let mut words = all.split_terminator('\0').map(str::to_string);
                Some(Seen { program: words.next()?, folder: words.next()?, args: words.collect(), input, left })
            }

            /// What the line says, and nothing else, reached the agent, and nothing of it ran.
            fn expect(&self, seen: Seen, line: &Line) {
                let input = line.piped().map(|text| format!("{text}\n")).unwrap_or_default();
                let want = Seen {
                    program: line.agent.program.into(),
                    folder: self.project.to_string_lossy().into_owned(),
                    args: arguments(line, false).unwrap(),
                    input,
                    left: String::new(),
                };
                assert_eq!(seen, want);
                assert!(!self.project.join("pwned").exists() && !Path::new("/pwned").exists());
                assert!(self.root.join("home/bin/claude").exists());
            }
        }

        impl Drop for Bench {
            fn drop(&mut self) {
                let _ = std::fs::remove_dir_all(&self.root);
            }
        }

        fn shells() -> Vec<&'static str> {
            [
                "/bin/sh",
                "/bin/bash",
                "/usr/bin/bash",
                "/bin/zsh",
                "/usr/bin/zsh",
                "/usr/bin/fish",
                "/usr/local/bin/fish",
            ]
            .into_iter()
            .filter(|s| Path::new(s).exists())
            .collect()
        }

        #[test]
        fn a_message_reaches_every_agent_as_it_is_in_every_shell() {
            let bench = Bench::new("shells");
            let mut shells: Vec<String> = shells().into_iter().map(str::to_string).collect();
            assert!(shells.contains(&"/bin/sh".to_string()));
            // One we don't know runs it through sh.
            shells.push(bench.other_shell.to_string_lossy().into_owned());
            for shell in &shells {
                for agent in &who::AGENTS {
                    // All of them for one of each way, and the worst one for the others.
                    let all = matches!(agent.id, "claude" | "gemini" | "amp");
                    for message in NASTY.iter().take(if all { NASTY.len() } else { 1 }) {
                        let line = line(agent.id, &bench.project, message);
                        bench.expect(bench.run(shell, &line), &line);
                    }
                    // Without a message, the agent starts on its own.
                    let line = line(agent.id, &bench.project, "");
                    bench.expect(bench.run(shell, &line), &line);
                }
            }
        }

        #[test]
        fn a_picture_and_a_work_tree_reach_it_as_they_are_too() {
            let bench = Bench::new("more");
            for shell in shells() {
                let mut line = line("codex", &bench.project, NASTY[0]);
                line.first = vec![Word::Own("--worktree"), Word::Given(TREE, "$(touch pwned)".into())];
                let pictures = PICTURES.iter().map(|name| Word::Given(name, format!("/tmp/{name} `touch pwned`.png")));
                line.last = pictures.flat_map(|picture| [Word::Own("-i"), picture]).collect();
                bench.expect(bench.run(shell, &line), &line);
            }
        }

        #[test]
        fn a_session_of_before_is_taken_up_in_its_folder_in_every_shell() {
            let bench = Bench::new("again");
            for shell in shells() {
                for agent in who::AGENTS.iter().filter(|agent| agent.again.is_some()) {
                    let line = again(agent.id, &bench.project.to_string_lossy(), NUMBER).unwrap();
                    bench.expect(bench.run(shell, &line), &line);
                }
            }
        }

        #[test]
        fn a_folder_that_went_away_starts_nothing() {
            let bench = Bench::new("gone");
            let mut line = line("claude", &bench.project, "hi there");
            line.folder = bench.root.join("not here").to_string_lossy().into_owned();
            let mut cmd = bench.command("/bin/sh");
            cmd.arg("-c").arg(dispatch_script(&line)).env(DIR, &line.folder).envs(line.given());
            assert!(!cmd.status().unwrap().success());
            assert_eq!(bench.seen(), None, "claude didn't run");
        }

        /// macOS: the .command file, as Terminal runs it.
        #[test]
        fn the_command_file_runs_the_agent_in_the_folder_and_removes_itself() {
            let bench = Bench::new("command");
            let launch = bench.root.join("launch");
            for agent in &who::AGENTS {
                for message in NASTY {
                    let line = line(agent.id, &bench.project, message);
                    let script = write_command_file(&launch, agent.name(), &command_file(&line)).unwrap();
                    let mode = std::fs::metadata(&script).unwrap().permissions().mode();
                    assert_eq!(mode & 0o777, 0o700);
                    assert!(script.file_name().unwrap().to_string_lossy().starts_with(agent.name()));
                    let status = bench.command("/bin/sh").arg(&script).status().unwrap();
                    assert!(status.success());
                    assert!(!script.exists(), "the script removed itself");
                    bench.expect(bench.seen().unwrap(), &line);
                }
            }
            let dir_mode = std::fs::metadata(&launch).unwrap().permissions().mode();
            assert_eq!(dir_mode & 0o777, 0o700);
            // A second script gets a name of its own.
            let a = write_command_file(&launch, "Codex", "#!/bin/sh\n").unwrap();
            let b = write_command_file(&launch, "Codex", "#!/bin/sh\n").unwrap();
            assert_ne!(a, b);
        }

        #[test]
        fn the_launch_folder_must_be_private() {
            let bench = Bench::new("private");
            let open = bench.root.join("open");
            std::fs::create_dir_all(&open).unwrap();
            std::fs::set_permissions(&open, std::fs::Permissions::from_mode(0o777)).unwrap();
            assert!(write_command_file(&open, "Codex", "#!/bin/sh\n").is_err());
            let link = bench.root.join("link");
            std::os::unix::fs::symlink(bench.root.join("home"), &link).unwrap();
            assert!(write_command_file(&link, "Codex", "#!/bin/sh\n").is_err());
        }
    }
}
