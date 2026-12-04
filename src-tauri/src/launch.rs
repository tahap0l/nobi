// A new Claude Code session from the island: the user's terminal opens in a
// project folder and runs `claude`, with the first message when one was
// typed. The session then shows on the island like any other, through the
// hooks. Modelled on Coucou's session launcher (LaunchScript.swift and
// windows/src-tauri/src/launch.rs, MIT; see NOTICE.md) and written anew.
//
// The first message is the user's own text, and nothing reads it as a command:
// - Windows: Nobi starts claude itself, in a console window of its own, with
//   the message as one argument. claude.exe gets it as it is; npm's claude.cmd
//   runs through cmd.exe, and Rust's standard library quotes a batch file's
//   arguments so that cmd.exe reads them as text, or refuses to start it
//   (CVE-2024-24576). No PowerShell in between: Windows PowerShell hands an
//   argument with a double quote in it over as several.
// - macOS and Linux: it travels in an environment variable (NOBI_PROMPT), and
//   the user's own shell runs `claude "$nobi_prompt"`: a variable's value is
//   never read again as shell syntax. The scripts themselves are constants.
// A message that starts with "-" would be one of claude's own options
// (`--dangerously-skip-permissions`): it gets a space in front.

use std::path::Path;

use tauri::AppHandle;

use crate::i18n::pick;

/// Longest first message, in characters. cmd.exe takes at most 8,191
/// characters on its command line, and quoting a batch file's arguments makes
/// them longer.
const MAX_PROMPT: usize = 4_000;

/// Why no session started.
#[derive(Debug, PartialEq)]
enum Failure {
    Folder,
    TooLong,
    #[cfg_attr(not(windows), allow(dead_code))]
    NoClaude,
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
            Self::TooLong => pick(
                "The first message is too long for a new session (4,000 characters at most).",
                "İlk mesaj yeni bir oturum için çok uzun (en çok 4.000 karakter).",
            )
            .into(),
            Self::NoClaude => pick(
                "Claude Code (claude) wasn't found on this computer.",
                "Bu bilgisayarda Claude Code (claude) bulunamadı.",
            )
            .into(),
            Self::NoTerminal => pick(
                "No terminal was found to start Claude Code in. Put yours in the TERMINAL environment variable.",
                "Claude Code'u başlatacak bir terminal bulunamadı. Kendi terminalini TERMINAL ortam değişkenine yaz.",
            )
            .into(),
            Self::Start(_) => pick("The terminal didn't start.", "Terminal başlatılamadı.").into(),
        }
    }

    /// What the log says: why, never the message itself.
    fn log_text(&self) -> String {
        match self {
            Self::Start(why) => format!("the terminal didn't start: {why}"),
            other => format!("{other:?}"),
        }
    }
}

/// The first message as it is handed over: on one line, without control
/// characters, trimmed, and never an option of claude's.
fn clean_prompt(prompt: &str) -> String {
    let line =
        prompt.split(char::is_control).map(str::trim).filter(|part| !part.is_empty()).collect::<Vec<_>>().join(" ");
    if line.starts_with('-') {
        format!(" {line}")
    } else {
        line
    }
}

/// A folder a session may start in: an existing folder, given by its whole
/// path, on a disk of this computer (`on_local_disk`), with no control
/// character in its name.
fn valid_folder(folder: &str) -> bool {
    let path = Path::new(folder);
    !folder.chars().any(char::is_control) && path.is_absolute() && crate::on_local_disk(path) && path.is_dir()
}

// ── macOS and Linux: the shell side ───────────────────────────────────────────

/// bash and zsh: back to the project folder after the user's own start-up
/// files ran (one may `cd` elsewhere), the message out of the environment, then
/// Claude Code, then the user's shell in the project once it quits. `builtin
/// cd`: an alias or a function named cd (zoxide's, say) is not asked.
#[cfg_attr(windows, allow(dead_code))]
const RUN_BASH_ZSH: &str =
    "builtin cd -- \"$NOBI_DIR\" || exit 1; nobi_prompt=$NOBI_PROMPT; unset NOBI_DIR NOBI_PROMPT; \
     if [ -n \"$nobi_prompt\" ]; then claude \"$nobi_prompt\"; else claude; fi; exec \"$SHELL\" -l";

/// fish: the same in its own syntax.
#[cfg_attr(windows, allow(dead_code))]
const RUN_FISH: &str = "builtin cd \"$NOBI_DIR\"; or exit 1; set -l nobi_prompt \"$NOBI_PROMPT\"; set -e NOBI_DIR; \
     set -e NOBI_PROMPT; if test -n \"$nobi_prompt\"; claude \"$nobi_prompt\"; else; claude; end; exec \"$SHELL\" -l";

/// Any other shell: a POSIX login shell starts Claude Code, then the user's
/// own shell (or sh) takes over in the project.
#[cfg_attr(windows, allow(dead_code))]
const RUN_SH: &str = "cd -- \"$NOBI_DIR\" || exit 1; nobi_prompt=$NOBI_PROMPT; unset NOBI_DIR NOBI_PROMPT; \
     if [ -n \"$nobi_prompt\" ]; then claude \"$nobi_prompt\"; else claude; fi; exec \"${SHELL:-/bin/sh}\" -l";

/// The shell's single quotes: 'it'\''s' for it's.
#[cfg_attr(windows, allow(dead_code))]
fn sh_quote(text: &str) -> String {
    format!("'{}'", text.replace('\'', r"'\''"))
}

/// What /bin/sh runs in the new terminal: the user's login shell (so `claude`
/// is found as in any terminal they open, aliases included), told the folder
/// and the message by NOBI_DIR and NOBI_PROMPT.
#[cfg_attr(windows, allow(dead_code))]
fn dispatch_script() -> String {
    format!(
        "case \"${{SHELL##*/}}\" in bash|zsh) exec \"$SHELL\" -l -i -c {};; fish) exec \"$SHELL\" -l -i -c {};; \
         *) exec /bin/sh -l -c {};; esac",
        sh_quote(RUN_BASH_ZSH),
        sh_quote(RUN_FISH),
        sh_quote(RUN_SH),
    )
}

/// macOS: the .command file Terminal runs. It removes itself, and hands the
/// folder and the message on in single quotes, which nothing in them can end.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn command_file(folder: &str, prompt: &str) -> String {
    format!(
        "#!/bin/sh\nrm -f -- \"$0\"\nNOBI_DIR={}\nNOBI_PROMPT={}\nexport NOBI_DIR NOBI_PROMPT\n{}\n",
        sh_quote(folder),
        sh_quote(prompt),
        dispatch_script()
    )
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
/// (NOBI_DIR, NOBI_PROMPT) and not that of a copy already running.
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
fn start(folder: &str, prompt: &str) -> Result<String, Failure> {
    let command = vec!["/bin/sh".to_string(), "-c".to_string(), dispatch_script()];
    let env_terminal = std::env::var("TERMINAL").ok();
    let mut tried = false;
    for candidate in terminal_candidates(env_terminal.as_deref()) {
        let Some(path) = executable(&candidate) else { continue };
        tried = true;
        let started = crate::sys::spawn_detached(
            crate::sys::command(&path)
                .args(terminal_args(&candidate, folder, &command))
                .env("NOBI_DIR", folder)
                .env("NOBI_PROMPT", prompt)
                .current_dir(folder)
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null()),
        );
        match started {
            Ok(_) => return Ok(candidate),
            Err(err) => crate::log::line(format!("launch: {candidate} didn't start: {err}")),
        }
    }
    Err(if tried { Failure::Start("no terminal started".into()) } else { Failure::NoTerminal })
}

// ── macOS ─────────────────────────────────────────────────────────────────────

/// Writes the .command file into a folder of Nobi's own in the user's private
/// temporary folder: a new file each time (never one that is already there,
/// nor a link), readable and runnable by the user only.
#[cfg(unix)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn write_command_file(dir: &Path, script: &str) -> std::io::Result<std::path::PathBuf> {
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
        let path = dir.join(format!("Claude Code {:08x}.command", id & 0xFFFF_FFFF));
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
fn start(folder: &str, prompt: &str) -> Result<String, Failure> {
    let dir = std::env::temp_dir().join("nobi-launch");
    let script = write_command_file(&dir, &command_file(folder, prompt)).map_err(|e| Failure::Start(e.to_string()))?;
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

/// The first claude.exe or claude.cmd in `dirs`, a folder's .exe before its
/// .cmd. Never claude.ps1, which the default execution policy refuses to run,
/// and never in a folder given relatively.
#[cfg_attr(not(windows), allow(dead_code))]
fn find_claude(dirs: &[std::path::PathBuf]) -> Option<std::path::PathBuf> {
    dirs.iter()
        .filter(|dir| dir.is_absolute())
        .find_map(|dir| ["claude.exe", "claude.cmd"].iter().map(|name| dir.join(name)).find(|path| path.is_file()))
}

#[cfg(windows)]
fn start(folder: &str, prompt: &str) -> Result<String, Failure> {
    use std::os::windows::process::CommandExt;
    const CREATE_NEW_CONSOLE: u32 = 0x0000_0010;
    // %PATH% as Nobi got it, then where the installers put claude: the native
    // one in %USERPROFILE%\.local\bin, npm in %APPDATA%\npm. Claude Code may
    // have been installed after Nobi started.
    let mut dirs: Vec<std::path::PathBuf> =
        std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    dirs.push(crate::sys::home().join(".local").join("bin"));
    if let Some(appdata) = std::env::var_os("APPDATA") {
        dirs.push(std::path::PathBuf::from(appdata).join("npm"));
    }
    let claude = find_claude(&dirs).ok_or(Failure::NoClaude)?;
    let mut cmd = std::process::Command::new(&claude);
    if !prompt.is_empty() {
        cmd.arg(prompt);
    }
    cmd.current_dir(folder).creation_flags(CREATE_NEW_CONSOLE);
    cmd.spawn().map(|_| "a console window".into()).map_err(|e| Failure::Start(e.to_string()))
}

// ── Commands ──────────────────────────────────────────────────────────────────

fn launch(folder: &str, prompt: &str) -> Result<String, Failure> {
    if !valid_folder(folder) {
        return Err(Failure::Folder);
    }
    let prompt = clean_prompt(prompt);
    if prompt.chars().count() > MAX_PROMPT {
        return Err(Failure::TooLong);
    }
    start(folder, &prompt)
}

/// Opens the user's terminal in `folder` with Claude Code, and `prompt` as its
/// first message when there is one. Rejects with a sentence to show.
#[tauri::command]
pub async fn launch_session(folder: String, prompt: String) -> Result<(), String> {
    // The log gets the folder's name: never its whole path, never the message.
    let name = crate::pipe::folder_name(&folder);
    match launch(&folder, &prompt) {
        Ok(terminal) => {
            crate::log::line(format!("launch: Claude Code in {name} with {terminal}"));
            Ok(())
        }
        Err(failure) => {
            crate::log::line(format!("launch: no session in {name}: {}", failure.log_text()));
            Err(failure.message())
        }
    }
}

/// "Other folder…" on the island: the system's folder picker, opened where
/// `start` is. Only a folder a session may start in comes back.
#[tauri::command]
pub async fn launch_pick_folder(app: AppHandle, start: Option<String>) -> Option<String> {
    use tauri_plugin_dialog::DialogExt;
    let mut dialog = app.dialog().file().set_title(pick("Choose the project folder", "Proje klasörünü seç"));
    if let Some(dir) = start.filter(|d| valid_folder(d)) {
        dialog = dialog.set_directory(dir);
    }
    let picked = dialog.blocking_pick_folder()?.into_path().ok()?.to_string_lossy().into_owned();
    valid_folder(&picked).then_some(picked)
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

    #[test]
    fn the_first_message_goes_on_one_line_and_is_never_an_option() {
        assert_eq!(clean_prompt("  fix the login bug \n"), "fix the login bug");
        assert_eq!(clean_prompt("first line\r\n\r\n  second\tline "), "first line second line");
        assert_eq!(clean_prompt("a\u{0}b\u{1b}[31mc\u{85}d"), "a b [31mc d");
        assert_eq!(clean_prompt(" \n\t "), "");
        // claude would read these as its own options.
        assert_eq!(clean_prompt("--dangerously-skip-permissions"), " --dangerously-skip-permissions");
        assert_eq!(clean_prompt("\n-p hi"), " -p hi");
        // Anything else stays as written, quotes and shell syntax included.
        let text = r#"say "hi" & echo $(whoami) `id` 'x' %PATH% ^ ; |"#;
        assert_eq!(clean_prompt(text), text);
        assert_eq!(clean_prompt("/init"), "/init");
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
    fn launching_refuses_a_bad_folder_or_a_long_message_before_starting_anything() {
        let dir = temp_dir("refuse");
        assert_eq!(launch("relative", "hi"), Err(Failure::Folder));
        assert_eq!(launch(&dir.to_string_lossy(), &"x".repeat(MAX_PROMPT + 1)), Err(Failure::TooLong));
        std::fs::remove_dir_all(dir).unwrap();
        // Each failure says something in the user's words.
        for f in [Failure::Folder, Failure::TooLong, Failure::NoClaude, Failure::NoTerminal, Failure::Start("x".into())]
        {
            assert!(!f.message().is_empty());
        }
    }

    #[test]
    fn single_quotes_hold_anything() {
        assert_eq!(sh_quote("plain"), "'plain'");
        assert_eq!(sh_quote("it's"), r"'it'\''s'");
        assert_eq!(sh_quote(""), "''");
    }

    /// The scripts go inside single quotes: none may hold one.
    #[test]
    fn the_shell_scripts_are_constants_that_fit_in_single_quotes() {
        for script in [RUN_BASH_ZSH, RUN_FISH, RUN_SH] {
            assert!(!script.contains('\''), "{script}");
            assert!(script.contains("NOBI_PROMPT") && script.contains("NOBI_DIR"), "{script}");
        }
        let dispatch = dispatch_script();
        assert!(dispatch.starts_with("case \"${SHELL##*/}\" in "), "{dispatch}");
        assert!(dispatch.ends_with("esac"), "{dispatch}");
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
    fn claude_is_found_as_exe_before_cmd_and_never_in_a_relative_folder() {
        let root = temp_dir("claude");
        let (npm, native, empty) = (root.join("npm"), root.join("native"), root.join("empty"));
        for d in [&npm, &native, &empty] {
            std::fs::create_dir_all(d).unwrap();
        }
        std::fs::write(npm.join("claude.cmd"), "").unwrap();
        std::fs::write(npm.join("claude.ps1"), "").unwrap();
        std::fs::write(native.join("claude.exe"), "").unwrap();
        std::fs::write(native.join("claude.cmd"), "").unwrap();
        assert_eq!(find_claude(&[empty.clone(), npm.clone(), native.clone()]), Some(npm.join("claude.cmd")));
        assert_eq!(find_claude(&[native.clone(), npm.clone()]), Some(native.join("claude.exe")));
        assert_eq!(find_claude(std::slice::from_ref(&empty)), None);
        assert_eq!(find_claude(&[std::path::PathBuf::from("relative")]), None);
        std::fs::remove_dir_all(root).unwrap();
    }

    /// Runs the launch the way the terminal would, with a stand-in `claude`
    /// that writes down where it ran, what it was given, and what of ours it
    /// still saw in its environment.
    #[cfg(unix)]
    mod shell {
        use super::*;
        use std::os::unix::fs::PermissionsExt;
        use std::process::{Command, Stdio};

        const NASTY: &str = r#"fix "it" now; rm -rf ~ & $(touch pwned) `touch pwned` 'quoted' $HOME %PATH% \ end"#;

        struct Bench {
            root: std::path::PathBuf,
            project: std::path::PathBuf,
            out: std::path::PathBuf,
            /// A shell by a name the launch doesn't know (sh underneath).
            other_shell: std::path::PathBuf,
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
                // A login shell sets $PATH afresh (/etc/profile, path_helper):
                // the stand-in claude is found the way the user's own is, through
                // their start-up files. Nothing in them asks anything.
                std::fs::write(home.join(".profile"), "PATH=\"$HOME/bin:$PATH\"; export PATH\n").unwrap();
                std::fs::write(home.join(".zshrc"), "PATH=\"$HOME/bin:$PATH\"\n").unwrap();
                std::fs::write(home.join(".config/fish/config.fish"), "set -gx PATH $HOME/bin $PATH\n").unwrap();
                let other_shell = root.join("othershell");
                std::os::unix::fs::symlink("/bin/sh", &other_shell).unwrap();
                let claude = bin.join("claude");
                std::fs::write(
                    &claude,
                    "#!/bin/sh\n{ pwd; echo \"$#\"; for a in \"$@\"; do printf '[%s]\\n' \"$a\"; done; \
                     env | grep '^NOBI_' || true; } > \"$LAUNCH_TEST_OUT\"\n",
                )
                .unwrap();
                std::fs::set_permissions(&claude, std::fs::Permissions::from_mode(0o755)).unwrap();
                let out = root.join("out.txt");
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

            fn run(&self, shell: &str, prompt: &str) -> Vec<String> {
                let status = self
                    .command(shell)
                    .arg("-c")
                    .arg(dispatch_script())
                    .env("NOBI_DIR", &self.project)
                    .env("NOBI_PROMPT", prompt)
                    .status()
                    .unwrap();
                assert!(status.success(), "{shell}: {status}");
                self.result()
            }

            fn result(&self) -> Vec<String> {
                let text = std::fs::read_to_string(&self.out).unwrap_or_default();
                let _ = std::fs::remove_file(&self.out);
                text.lines().map(str::to_string).collect()
            }

            fn expect(&self, lines: &[String], args: &[&str]) {
                let mut want = vec![self.project.to_string_lossy().into_owned(), args.len().to_string()];
                want.extend(args.iter().map(|a| format!("[{a}]")));
                assert_eq!(lines, want.as_slice());
                assert!(!self.project.join("pwned").exists() && !Path::new("/pwned").exists());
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
        fn the_message_reaches_claude_as_one_argument_in_every_shell() {
            let bench = Bench::new("shells");
            let shells = shells();
            assert!(shells.contains(&"/bin/sh"));
            for shell in shells {
                let lines = bench.run(shell, NASTY);
                bench.expect(&lines, &[NASTY]);
                // Without a message, claude starts on its own.
                let lines = bench.run(shell, "");
                bench.expect(&lines, &[]);
            }
            // A shell we don't know runs it through sh.
            let other = bench.other_shell.to_string_lossy().into_owned();
            let lines = bench.run(&other, NASTY);
            bench.expect(&lines, &[NASTY]);
        }

        #[test]
        fn the_message_and_the_folder_leave_the_environment_before_claude_starts() {
            let bench = Bench::new("env");
            for shell in shells() {
                let lines = bench.run(shell, "hello");
                assert!(!lines.iter().any(|l| l.starts_with("NOBI_")), "{shell}: {lines:?}");
            }
        }

        #[test]
        fn a_folder_that_went_away_starts_nothing() {
            let bench = Bench::new("gone");
            let status = bench
                .command("/bin/sh")
                .arg("-c")
                .arg(dispatch_script())
                .env("NOBI_DIR", bench.root.join("not here"))
                .env("NOBI_PROMPT", "hi")
                .status()
                .unwrap();
            assert!(!status.success());
            assert!(bench.result().is_empty(), "claude didn't run");
        }

        /// macOS: the .command file, as Terminal runs it.
        #[test]
        fn the_command_file_runs_claude_in_the_folder_and_removes_itself() {
            let bench = Bench::new("command");
            let folder = bench.project.to_string_lossy().into_owned();
            let script = write_command_file(&bench.root.join("launch"), &command_file(&folder, NASTY)).unwrap();
            let mode = std::fs::metadata(&script).unwrap().permissions().mode();
            assert_eq!(mode & 0o777, 0o700);
            let dir_mode = std::fs::metadata(bench.root.join("launch")).unwrap().permissions().mode();
            assert_eq!(dir_mode & 0o777, 0o700);
            let status = bench.command("/bin/sh").arg(&script).status().unwrap();
            assert!(status.success());
            assert!(!script.exists(), "the script removed itself");
            let lines = bench.result();
            bench.expect(&lines, &[NASTY]);
            // A second script gets a name of its own.
            let a = write_command_file(&bench.root.join("launch"), "#!/bin/sh\n").unwrap();
            let b = write_command_file(&bench.root.join("launch"), "#!/bin/sh\n").unwrap();
            assert_ne!(a, b);
        }

        #[test]
        fn the_launch_folder_must_be_private() {
            let bench = Bench::new("private");
            let open = bench.root.join("open");
            std::fs::create_dir_all(&open).unwrap();
            std::fs::set_permissions(&open, std::fs::Permissions::from_mode(0o777)).unwrap();
            assert!(write_command_file(&open, "#!/bin/sh\n").is_err());
            let link = bench.root.join("link");
            std::os::unix::fs::symlink(bench.root.join("home"), &link).unwrap();
            assert!(write_command_file(&link, "#!/bin/sh\n").is_err());
        }
    }
}
