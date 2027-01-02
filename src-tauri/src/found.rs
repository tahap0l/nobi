//! Whether an agent is on this computer, as far as a look can tell: is its program where
//! programs are, or has it left anything in its own folder? Nothing is started for it, and
//! nothing depends on it: Settings says "not found here" and connects it all the same.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};
#[cfg(unix)]
use std::time::Duration;

use crate::sys;

/// Folders the user's own shell found an agent in (`ask_the_shell`), for as long as Nobi runs.
static LEARNED: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());

/// A command's folders: the PATH, and where installers and package managers put programs.
/// An app started from the desktop often gets a PATH without them.
fn folders() -> Vec<PathBuf> {
    let home = sys::home();
    let path = std::env::var_os("PATH").unwrap_or_default();
    let mut all: Vec<PathBuf> = std::env::split_paths(&path).filter(|dir| dir.is_absolute()).collect();
    let own = [
        ".local/bin",
        "bin",
        ".npm-global/bin",
        ".npm/bin",
        ".bun/bin",
        ".volta/bin",
        ".cargo/bin",
        ".local/share/pnpm",
        "Library/pnpm",
        ".asdf/shims",
        ".local/share/mise/shims",
        ".opencode/bin",
        ".amp/bin",
        ".antigravity/bin",
        ".claude/local",
        "AppData/Roaming/npm",
        "AppData/Local/Microsoft/WinGet/Links",
        "AppData/Local/pnpm",
        "AppData/Local/Programs/Ollama",
        "scoop/shims",
    ];
    all.extend(own.iter().map(|dir| home.join(dir)));
    all.extend(["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/snap/bin"].map(PathBuf::from));
    all.extend(node_versions(&home));
    all.extend(LEARNED.lock().unwrap_or_else(PoisonError::into_inner).iter().cloned());
    all
}

/// Asks the shell the user works in where these programs are: some are only on the PATH that its own files put
/// together. Those files are run for it, so this is for a press ("Look again") and nothing else. The names are Nobi's
/// own (`launch/who.rs`), and what comes back is believed only as the place of a program called so.
#[cfg(unix)]
pub fn ask_the_shell(names: &[&str]) {
    use std::io::Read;
    use std::os::unix::process::CommandExt;
    use std::process::Stdio;

    /// A shell that asks something, or waits for a network, is left there.
    const LONGEST: Duration = Duration::from_secs(5);
    let shell = std::env::var_os("SHELL").map(PathBuf::from).filter(|shell| shell.is_absolute() && shell.is_file());
    let ask: Vec<String> = names.iter().map(|name| format!("command -v {name}")).collect();
    let mut command = sys::command(shell.unwrap_or_else(|| "/bin/sh".into()));
    command.args(["-l", "-i", "-c", &ask.join("; ")]).current_dir(sys::home());
    // A session of its own: where Nobi was started from a terminal, an interactive shell would take that for its own.
    // SAFETY: setsid may be called between fork and exec, and touches no memory.
    unsafe {
        command.pre_exec(|| {
            libc::setsid();
            Ok(())
        });
    }
    let Ok(mut child) = command.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn() else {
        return;
    };
    let Some(mut out) = child.stdout.take() else { return };
    let (tell, told) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let mut said = Vec::new();
        let _ = out.by_ref().take(64 * 1024).read_to_end(&mut said);
        let _ = tell.send(String::from_utf8_lossy(&said).into_owned());
    });
    let said = told.recv_timeout(LONGEST);
    // With whatever its files have started, which would hold on to the pipe.
    // SAFETY: a signal to the group this child leads, which nobody has waited for yet: the number is still its own.
    unsafe { libc::killpg(child.id().cast_signed(), libc::SIGKILL) };
    let _ = child.wait();
    let found = said.map(|said| places_in(&said, names)).unwrap_or_default();
    let mut learned = LEARNED.lock().unwrap_or_else(PoisonError::into_inner);
    for folder in found {
        if !learned.contains(&folder) {
            learned.push(folder);
        }
    }
}

/// Windows has one PATH for all, and the folders above are on it.
#[cfg(not(unix))]
pub fn ask_the_shell(_: &[&str]) {}

/// The folders of the programs in what a shell said: a line each, among whatever else its files print.
#[cfg_attr(not(unix), allow(dead_code))]
fn places_in(said: &str, names: &[&str]) -> Vec<PathBuf> {
    let paths = said.lines().map(|line| Path::new(line.trim())).filter(|path| path.is_absolute());
    let ours = paths.filter(|path| path.file_name().is_some_and(|own| names.iter().any(|name| own == *name)));
    ours.filter(|path| path.is_file()).filter_map(|path| path.parent().map(Path::to_path_buf)).collect()
}

/// nvm and fnm keep a folder of programs for every version of Node.
fn node_versions(home: &Path) -> Vec<PathBuf> {
    let versions = [(".nvm/versions/node", "bin"), (".local/share/fnm/node-versions", "installation/bin")];
    let of = |(folder, bin): (&str, &'static str)| {
        let all = std::fs::read_dir(home.join(folder)).into_iter().flatten().flatten();
        all.take(24).map(move |version| version.path().join(bin)).collect::<Vec<_>>()
    };
    versions.into_iter().flat_map(of).collect()
}

/// Where a program that can be started without a shell is: on Windows an .exe or a .cmd, never the .ps1
/// that npm puts beside it, which Windows doesn't run as it comes.
pub fn program(name: &str) -> Option<PathBuf> {
    program_in(&folders(), name)
}

/// The same for an agent's program, and not for another that is called like it.
pub fn program_of(agent: &str, name: &str) -> Option<PathBuf> {
    program(name).filter(|_| !HAS_A_NAMESAKE.contains(&agent) || has_lived(agent, Path::new("")))
}

fn program_in(folders: &[PathBuf], name: &str) -> Option<PathBuf> {
    let ends: &[&str] = if cfg!(windows) { &[".exe", ".cmd"] } else { &[""] };
    folders.iter().find_map(|dir| ends.iter().map(|end| dir.join(format!("{name}{end}"))).find(|path| path.is_file()))
}

/// The PATH for a program that was found here, its own folder first. One that npm installed is a script which
/// looks for its `node` there, and an app started from the desktop often gets a PATH without it.
pub fn path_for(program: &Path) -> std::ffi::OsString {
    let own = program.parent().map(Path::to_path_buf);
    let all = own.into_iter().chain(folders());
    std::env::join_paths(all).unwrap_or_else(|_| std::env::var_os("PATH").unwrap_or_default())
}

fn has_program(folders: &[PathBuf], name: &str) -> bool {
    let ends: &[&str] = if cfg!(windows) { &[".exe", ".cmd", ".bat", ".ps1"] } else { &[""] };
    folders.iter().any(|dir| ends.iter().any(|end| dir.join(format!("{name}{end}")).is_file()))
}

/// Whether `folder` holds anything but Nobi's own: `ours`, which connecting writes, and the
/// copies kept beside it. `others`: what another agent keeps in there.
fn lived_in(folder: &Path, ours: &Path, others: &[&str]) -> bool {
    let name = |p: &Path| p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let known = |path: &Path| {
        let this = name(path);
        path == ours || this.starts_with(&format!("{}.bak-", name(ours))) || others.contains(&this.as_str())
    };
    let Ok(entries) = std::fs::read_dir(folder) else { return false };
    entries.flatten().take(64).any(|entry| {
        let path = entry.path();
        // The folder that was made for Nobi's file is as good as empty.
        if ours.starts_with(&path) && path != ours {
            return lived_in(&path, ours, others);
        }
        !known(&path)
    })
}

/// Developers have another `goose`, for their databases, and another `hermes`, for their phones; Debian has another
/// `dsh`. These agents are here where they have left something.
const HAS_A_NAMESAKE: [&str; 3] = ["goose", "hermes", "dsh"];

/// Gemini CLI's folder has Antigravity's things in it, too.
const ANTIGRAVITYS: [&str; 4] = ["config", "antigravity", "antigravity-cli", "antigravity-ide"];

/// The programs an agent is started by, its folder below the home folder, and its app on macOS.
fn known(agent: &str) -> (&'static [&'static str], &'static str, &'static [&'static str]) {
    match agent {
        "claude" => (&["claude"], ".claude", &[]),
        "codex" => (&["codex"], ".codex", &["Codex.app", "ChatGPT.app"]),
        "cursor" => (&["cursor", "cursor-agent", "grok-build"], ".cursor", &["Cursor.app", "Grok Build.app"]),
        "gemini" => (&["gemini"], ".gemini", &[]),
        "qwen" => (&["qwen"], ".qwen", &[]),
        "copilot" => (&["copilot"], ".copilot", &[]),
        "antigravity" => (&["agy", "antigravity"], ".gemini/config", &["Antigravity.app"]),
        "amp" => (&["amp"], ".config/amp", &[]),
        "opencode" => (&["opencode", "opencode2"], ".config/opencode", &[]),
        "kilo" => (&["kilo", "kilocode"], ".config/kilo", &[]),
        "mimo" => (&["mimo"], ".config/mimocode", &[]),
        "pi" => (&["pi"], ".pi", &[]),
        "omp" => (&["omp"], ".omp", &[]),
        // Debian's keeps its groups in the folder above.
        "dsh" => (&["dsh"], ".dsh/profiles", &[]),
        "hermes" => (&["hermes"], ".hermes", &[]),
        "cline" => (&["cline"], ".cline", &[]),
        "grok" => (&["grok"], ".grok", &[]),
        "codebuddy" => (&["codebuddy"], ".codebuddy", &[]),
        "zcode" => (&["zcode"], ".zcode", &["ZCode.app"]),
        "kimi" => (&["kimi"], ".kimi-code", &[]),
        "vibe" => (&["vibe"], ".vibe", &[]),
        "commandcode" => (&["commandcode", "command-code"], ".commandcode", &[]),
        "goose" if cfg!(windows) => (&["goose"], "AppData/Roaming/Block/goose", &["Goose.app"]),
        "goose" => (&["goose"], ".config/goose", &["Goose.app"]),
        "qoder" => (&["qodercli", "qoder"], ".qoder", &["Qoder.app"]),
        "kiro" => (&["kiro-cli", "kiro"], ".kiro", &["Kiro.app"]),
        "devin" => (&["devin"], ".config/devin", &["Devin.app"]),
        "droid" => (&["droid"], ".factory", &["Factory.app"]),
        "auggie" => (&["auggie"], ".augment", &[]),
        "minimax" => (&["mcode"], ".minimax", &["MiniMax Code.app"]),
        "deepagents" => (&["dcode", "deepagents-code"], ".deepagents", &[]),
        "crush" => (&["crush"], ".config/crush", &[]),
        "junie" => (&["junie"], ".junie", &[]),
        "trae" => (&["trae", "trae-cn"], ".trae", &["Trae.app", "Trae CN.app"]),
        _ => (&[], "", &[]),
    }
}

/// An agent's folder below the home folder on Linux, whatever Nobi runs on: for another machine (far/setup.rs).
pub fn folder_on_linux(agent: &str) -> &'static str {
    if agent == "goose" {
        ".config/goose"
    } else {
        known(agent).1
    }
}

/// Whether an agent runs by this name. Cursor is an editor as well, which has agents only now and then,
/// and so are Qoder, Kiro and Trae.
pub fn is_agent(program: &str) -> bool {
    let editor = matches!(program, "cursor" | "qoder" | "kiro" | "trae" | "trae-cn");
    let mut agents = std::iter::once("claude").chain(crate::agent_hooks::Provider::all().map(|agent| agent.name()));
    !editor && agents.any(|agent| known(agent).0.contains(&program))
}

/// Whether an agent has left anything in its own folder. `ours`: the file Nobi connects it with.
fn has_lived(agent: &str, ours: &Path) -> bool {
    let folder = known(agent).1;
    let others: &[&str] = if agent == "gemini" { &ANTIGRAVITYS } else { &[] };
    !folder.is_empty() && lived_in(&sys::home().join(folder), ours, others)
}

/// Whether `agent` seems to be here. `ours`: the file Nobi connects it with.
pub fn agent(agent: &str, ours: &Path) -> bool {
    if has_lived(agent, ours) {
        return true;
    }
    let (programs, _, apps) = known(agent);
    let home = sys::home();
    if cfg!(target_os = "macos") {
        let places = [PathBuf::from("/Applications"), home.join("Applications")];
        if apps.iter().any(|app| places.iter().any(|place| place.join(app).is_dir())) {
            return true;
        }
    }
    if cfg!(windows) && !apps.is_empty() {
        let programs = home.join("AppData/Local/Programs");
        if apps.iter().any(|app| programs.join(app.trim_end_matches(".app")).is_dir()) {
            return true;
        }
    }
    let folders = folders();
    !HAS_A_NAMESAKE.contains(&agent) && programs.iter().any(|name| has_program(&folders, name))
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Folder(PathBuf);

    impl Folder {
        fn new(name: &str) -> Self {
            let at = std::env::temp_dir().join(format!("nobi-found-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&at);
            std::fs::create_dir_all(&at).unwrap();
            Self(at)
        }
        fn write(&self, path: &str) {
            let at = self.0.join(path);
            std::fs::create_dir_all(at.parent().unwrap()).unwrap();
            std::fs::write(at, "{}").unwrap();
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    /// What a login shell prints before it answers is no place of a program, nor is one that isn't there.
    #[test]
    fn a_shell_is_believed_only_about_programs_that_are_there() {
        let dir = std::env::temp_dir().join(format!("nobi-found-{}-{}", std::process::id(), line!()));
        std::fs::create_dir_all(&dir).unwrap();
        let there = dir.join("claude");
        std::fs::write(&there, "").unwrap();
        let said = format!(
            "Welcome!\n/etc/passwd\n{0}\n{0}-other\nalias codex='codex --yolo'\n{1}\nclaude\n",
            there.display(),
            dir.join("codex").display(),
        );
        assert_eq!(places_in(&said, &["claude", "codex"]), std::slice::from_ref(&dir));
        assert!(places_in(&said, &["gemini"]).is_empty());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_folder_nobi_made_is_no_sign_of_an_agent() {
        let f = Folder::new("lived");
        let ours = f.0.join(".copilot/hooks/nobi.json");
        let lived_in = |folder: &str, ours: &Path| lived_in(&f.0.join(folder), ours, &[]);
        assert!(!lived_in(".copilot", &ours), "nothing there at all");
        f.write(".copilot/hooks/nobi.json");
        f.write(".copilot/hooks/nobi.json.bak-20261223-141500");
        assert!(!lived_in(".copilot", &ours), "only what connecting wrote");
        f.write(".copilot/hooks/mine.json");
        assert!(lived_in(".copilot", &ours), "somebody else's hook beside it");
        let ours = f.0.join(".cursor/hooks.json");
        f.write(".cursor/hooks.json");
        assert!(!lived_in(".cursor", &ours));
        f.write(".cursor/extensions/one/package.json");
        assert!(lived_in(".cursor", &ours));
        // Antigravity lives in Gemini CLI's folder.
        f.write(".gemini/config/hooks.json");
        let ours = f.0.join(".gemini/settings.json");
        assert!(!super::lived_in(&f.0.join(".gemini"), &ours, &ANTIGRAVITYS));
        f.write(".gemini/oauth_creds.json");
        assert!(super::lived_in(&f.0.join(".gemini"), &ours, &ANTIGRAVITYS));
    }

    #[test]
    fn a_program_is_found_where_programs_are() {
        let f = Folder::new("program");
        let name = if cfg!(windows) { "bin/gemini.cmd" } else { "bin/gemini" };
        f.write(name);
        assert!(has_program(&[f.0.join("none"), f.0.join("bin")], "gemini"));
        assert!(!has_program(&[f.0.join("bin")], "gem"));
        f.write(".nvm/versions/node/v24.1.0/bin/codex");
        assert_eq!(node_versions(&f.0), [f.0.join(".nvm/versions/node/v24.1.0/bin")]);
    }

    #[test]
    fn a_program_finds_what_is_installed_beside_it() {
        let own = if cfg!(windows) { r"C:\tools\node24" } else { "/opt/node24/bin" };
        let path = path_for(&Path::new(own).join("codex"));
        let folders: Vec<PathBuf> = std::env::split_paths(&path).collect();
        assert_eq!(folders[0], Path::new(own));
        assert!(folders.contains(&PathBuf::from("/usr/local/bin")), "{folders:?}");
    }

    #[test]
    fn every_agent_nobi_connects_is_looked_for() {
        for provider in crate::agent_hooks::Provider::all() {
            let (programs, folder, _) = known(provider.name());
            assert!(!programs.is_empty() && !folder.is_empty(), "{provider:?}");
        }
        assert!(!known("claude").0.is_empty());
    }
}
