//! `nobi` as something to type: `nobi notify`, `nobi ask`, `nobi progress` and `nobi mcp`. What these do is the
//! relay's (hook/src/say.rs), a console program that is there at once; this is about how it is called.
//!
//! Linux's package brings `/usr/bin/nobi`, which is the app, and it hands the words on (`hand_over`). On every system
//! the relay answers to the short name in its own folder as well (`hooks.rs`, `SHORT`), which always works, and that
//! is the line Settings shows. Whoever wants to type no more than `nobi` has a link made there, by their own press:
//! never over something that is there already, and nobody's PATH is touched for it. Windows has no link anybody may
//! make, and gets none; a `nobi.cmd` in its place would read its words a second time, and what a script passes on
//! could be a command by then.

use std::path::{Path, PathBuf};

use serde::Serialize;
use serde_json::Value;

#[cfg(unix)]
use crate::i18n::pick;
use crate::{settings, sys};

/// The relay's other name, beside its own.
pub const SHORT: &str = if cfg!(windows) { "nobi.exe" } else { "nobi" };

pub fn short_path() -> PathBuf {
    settings::hook_exe_path().with_file_name(SHORT)
}

/// How Nobi is called on this computer, for the lines in Settings.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct How {
    /// What to begin a line with.
    call: String,
    /// Nobi's program as a word of somebody else's line, who keeps it: an agent's, with `nobi mcp` for a server.
    program: String,
    /// None where there is no link to make.
    link: Option<Link>,
}

/// The link that makes `nobi` enough, in a folder that shells look through.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Link {
    at: String,
    there: bool,
}

/// Where Nobi's own programs are: the relay under both its names, and the app.
fn our_programs() -> Vec<PathBuf> {
    let app = std::env::current_exe().ok();
    let image = std::env::var_os("APPIMAGE").map(PathBuf::from);
    [Some(settings::hook_exe_path()), Some(short_path()), app, image].into_iter().flatten().collect()
}

/// Whether a file is one of these, whatever links lead to it.
fn is_one_of(path: &Path, ours: &[PathBuf]) -> bool {
    let Ok(real) = path.canonicalize() else { return false };
    ours.iter().any(|ours| ours.canonicalize().is_ok_and(|ours| ours == real))
}

/// The folders a shell looks through. An app started from the desktop often hears of a few only, and macOS keeps in
/// a file what every shell begins with. The folder inside a running AppImage is nobody's but its own.
fn path_folders() -> Vec<PathBuf> {
    let path = std::env::var_os("PATH").unwrap_or_default();
    let every = if cfg!(target_os = "macos") { std::fs::read_to_string("/etc/paths").ok() } else { None };
    let every: Vec<PathBuf> = every.unwrap_or_default().lines().map(PathBuf::from).collect();
    let image = std::env::var_os("APPDIR").map(PathBuf::from);
    let outside = |dir: &PathBuf| dir.is_absolute() && !image.as_ref().is_some_and(|image| dir.starts_with(image));
    std::env::split_paths(&path).chain(every).filter(outside).collect()
}

/// Where a link belongs that nobody but its user made: in a folder of theirs, or in the one for what the system
/// doesn't bring.
#[cfg(unix)]
fn link_folders() -> [PathBuf; 2] {
    [sys::home().join(".local/bin"), PathBuf::from("/usr/local/bin")]
}

#[cfg(unix)]
fn may_write(folder: &Path) -> bool {
    use std::os::unix::ffi::OsStrExt;
    let Ok(folder) = std::ffi::CString::new(folder.as_os_str().as_bytes()) else { return false };
    // SAFETY: a question about a path that ends with a zero.
    unsafe { libc::access(folder.as_ptr(), libc::W_OK) == 0 }
}

/// Our link, where there is one.
#[cfg(unix)]
fn link() -> Option<PathBuf> {
    link_folders().map(|dir| dir.join(SHORT)).into_iter().find(|link| leads_to_us(link))
}

/// Whether this is a link to the relay, even to one that is gone by now.
#[cfg(unix)]
fn leads_to_us(link: &Path) -> bool {
    std::fs::read_link(link).is_ok_and(|to| to == short_path())
}

#[cfg(not(unix))]
fn link() -> Option<PathBuf> {
    None
}

/// The folder for a new link: one that shells look through already, if there is one.
#[cfg(unix)]
fn link_folder(on_path: &[PathBuf]) -> PathBuf {
    let all = link_folders();
    let good = all.iter().find(|dir| on_path.contains(dir) && may_write(dir));
    good.unwrap_or(&all[0]).clone()
}

fn how_in(on_path: &[PathBuf]) -> How {
    let ours = our_programs();
    let first = on_path.iter().map(|dir| dir.join(SHORT)).find(|path| path.exists());
    let is_us = first.as_ref().is_some_and(|path| is_one_of(path, &ours));
    let (link, home) = (link(), sys::home());
    let there = link.is_some();
    let name = || "nobi".to_string();
    let call = if is_us { name() } else { typed(link.as_deref().unwrap_or(&short_path()), &home).0 };
    // An agent may be started where no shell has set the PATH, and the link can be taken away again.
    let program = if is_us && !there { name() } else { typed(&short_path(), &home).1 };
    #[cfg(unix)]
    let link = link.or_else(|| {
        // Somebody else's `nobi` would come first, or stand where the link belongs: nothing is offered then.
        let new = link_folder(on_path).join(SHORT);
        (first.is_none() && std::fs::symlink_metadata(&new).is_err()).then_some(new)
    });
    How { call, program, link: link.map(|at| Link { at: typed(&at, &home).0, there }) }
}

/// A path as one types it: to begin a line with, and as a word of one.
#[cfg(unix)]
fn typed(path: &Path, home: &Path) -> (String, String) {
    let (start, rest) = match path.strip_prefix(home) {
        Ok(rest) if home.parent().is_some() => ("~/", rest),
        _ => ("", path),
    };
    let mut word = start.to_string();
    for c in rest.to_string_lossy().chars() {
        if !c.is_alphanumeric() && !"/._-+,@%:=".contains(c) {
            word.push('\\');
        }
        word.push(c);
    }
    (word.clone(), word)
}

/// The same for PowerShell, which takes a program in quotes for a mere text unless it is told to call it.
#[cfg(windows)]
fn typed(path: &Path, _home: &Path) -> (String, String) {
    let path = path.to_string_lossy().into_owned();
    if path.chars().all(|c| c.is_alphanumeric() || r"\:._-".contains(c)) {
        return (path.clone(), path);
    }
    (format!("& \"{path}\""), format!("\"{path}\""))
}

/// How Nobi is called here.
#[tauri::command(async)]
pub fn command_how() -> How {
    how_in(&path_folders())
}

/// Makes the link, or takes it away again: only on a press in Settings.
#[tauri::command(async)]
pub fn command_link(on: bool) -> Result<How, String> {
    let path = path_folders();
    #[cfg(unix)]
    if on {
        make_link(&link_folder(&path)).map_err(|err| err.to_string())?;
    } else {
        take_link().map_err(|err| err.to_string())?;
    }
    #[cfg(not(unix))]
    let _ = on;
    Ok(how_in(&path))
}

/// `symlink` refuses where anything stands already, a dead link too.
#[cfg(unix)]
fn make_link(folder: &Path) -> std::io::Result<()> {
    let link = folder.join(SHORT);
    if leads_to_us(&link) {
        return Ok(());
    }
    std::fs::create_dir_all(folder)?;
    std::os::unix::fs::symlink(short_path(), &link)
}

/// Takes our own link away, wherever it is; also as Nobi's hooks are taken out for good.
#[cfg(unix)]
pub fn take_link() -> std::io::Result<()> {
    while let Some(link) = link() {
        std::fs::remove_file(link)?;
    }
    Ok(())
}

/// What Claude Code, Codex and Cursor know beside a server's program that has no say in what runs.
const NO_MATTER: &[&str] = &[
    "type",
    "command",
    "args",
    "env",
    "name",
    "alwaysLoad",
    "enabled",
    "disabled",
    "required",
    "timeout",
    "startup_timeout_sec",
    "startup_timeout_ms",
    "startup_readiness",
    "tool_timeout_sec",
    "tools",
    "enabled_tools",
    "disabled_tools",
    "default_tools_approval_mode",
    "supports_parallel_tool_calls",
    "tool_input_schema_max_bytes",
    "omit_tools_from",
];

/// Whether an MCP server is `nobi mcp`, as an agent's configuration has it. None: it starts another program. False:
/// that can't be told. It has something beside it that Nobi doesn't know or that could have another program run in
/// its place, or it goes by a name that only the agent's own PATH leads from.
pub fn is_our_server(definition: &Value) -> Option<bool> {
    is_server_of(definition, &our_programs(), &crate::found::program)
}

fn is_server_of(definition: &Value, ours: &[PathBuf], find: &dyn Fn(&str) -> Option<PathBuf>) -> Option<bool> {
    let program = definition["command"].as_str().filter(|program| !program.is_empty())?;
    let first = definition["args"].get(0).and_then(Value::as_str);
    let path = if program.contains(['/', '\\']) { Some(PathBuf::from(program)) } else { find(program) };
    if first != Some("mcp") || path.as_ref().is_some_and(|path| !path.is_absolute() || !is_one_of(path, ours)) {
        return None;
    }
    if path.is_none() {
        return (program == "nobi").then_some(false);
    }
    let mut names = definition["env"].as_object().into_iter().flatten().map(|(name, _)| name);
    let mut beside = definition.as_object()?.keys();
    Some(beside.all(|key| NO_MATTER.contains(&key.as_str())) && names.all(|name| !crate::mcp::loads_code(name)))
}

/// The words of a command line that are the relay's. The app goes on with the others: they start it, or reach the
/// one that runs (`BY_COMMAND` in hotkeys.rs; `listen` was one until 4.6.4, and a key bound to it opens the island
/// still). A word nobody knows is the relay's too, which says so: a second start that only opened the island would
/// end with 0, and `if nobi aks …` would take that for a yes.
#[cfg(unix)]
fn is_the_relays(first: &str, alone: bool) -> bool {
    let is_word = first.starts_with(|c: char| c.is_ascii_alphabetic());
    let is_the_apps = alone && (crate::hotkeys::BY_COMMAND.contains(&first) || first == "listen");
    ["--help", "-h", "--version", "-V"].contains(&first) || is_word && !is_the_apps
}

/// Becomes the relay for what is the relay's to say: its input and output, its signals and its exit code are then
/// those of `nobi`. Windows starts a windowed program without any of them, so nothing is handed over there.
#[cfg(unix)]
pub fn hand_over() -> Option<i32> {
    use std::os::unix::process::CommandExt;
    let words: Vec<std::ffi::OsString> = std::env::args_os().skip(1).collect();
    if !is_the_relays(&words.first()?.to_string_lossy(), words.len() == 1) {
        return None;
    }
    let Some(relay) = relay() else {
        eprintln!("nobi: {}", pick("the relay is missing", "aktarıcı yok"));
        return Some(2);
    };
    let failed = std::process::Command::new(&relay).arg0("nobi").args(words).exec();
    eprintln!("nobi: {}: {failed}", relay.display());
    Some(2)
}

/// The relay that belongs to this very program: one of another age may not know the words, and would take them for
/// an agent's event. The copy in the data folder, if it is the same, has the user's language beside it, and on a Mac
/// no mark of a download.
#[cfg(unix)]
fn relay() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?.canonicalize().ok()?;
    let beside = exe.parent()?;
    let places = [".", "../lib/Nobi", "../lib/nobi", "../Resources", "../release"];
    let brought = places.map(|place| beside.join(place).join(settings::HOOK_EXE)).into_iter().find(|p| p.is_file())?;
    let own = settings::hook_exe_path();
    let is_same = std::fs::read(&own).is_ok_and(|own| std::fs::read(&brought).is_ok_and(|brought| own == brought));
    Some(if is_same { own } else { brought })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[cfg(unix)]
    #[test]
    fn a_path_is_typed_as_a_shell_reads_it() {
        let of = |path: &str| typed(Path::new(path), Path::new("/home/me")).0;
        assert_eq!(of("/home/me/.local/share/nobi/bin/nobi"), "~/.local/share/nobi/bin/nobi");
        assert_eq!(
            of("/home/me/Library/Application Support/Nobi/bin/nobi"),
            r"~/Library/Application\ Support/Nobi/bin/nobi"
        );
        assert_eq!(of("/srv/a$b;c/ışık/nobi"), r"/srv/a\$b\;c/ışık/nobi");
        // What it comes to in a shell is the path itself.
        let odd = "/srv/it's \"odd\" & $HOME (1)/nobi";
        let line = format!("printf %s {}", typed(Path::new(odd), Path::new("/home/me")).0);
        let out = std::process::Command::new("sh").args(["-c", &line]).output().unwrap();
        assert_eq!(String::from_utf8_lossy(&out.stdout), odd);
    }

    #[cfg(windows)]
    #[test]
    fn a_path_is_typed_as_powershell_reads_it() {
        let of = |path: &str| typed(Path::new(path), Path::new(r"C:\Users\me"));
        let plain = r"C:\Users\me\AppData\Local\Nobi\bin\nobi.exe".to_string();
        assert_eq!(of(&plain), (plain.clone(), plain));
        let spaced = r"C:\Users\Ali Veli\AppData\Local\Nobi\bin\nobi.exe";
        assert_eq!(of(spaced), (format!("& \"{spaced}\""), format!("\"{spaced}\"")));
    }

    #[cfg(unix)]
    #[test]
    fn a_link_is_made_once_and_never_over_something_that_is_there() {
        let dir = std::env::temp_dir().join(format!("nobi-link-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let folder = dir.join("local/bin");
        make_link(&folder).unwrap();
        make_link(&folder).unwrap();
        let link = folder.join(SHORT);
        assert!(leads_to_us(&link) && std::fs::read_link(&link).unwrap() == short_path());
        std::fs::remove_file(&link).unwrap();
        std::fs::write(&link, "somebody's own").unwrap();
        assert_eq!(make_link(&folder).unwrap_err().kind(), std::io::ErrorKind::AlreadyExists);
        assert_eq!(std::fs::read_to_string(&link).unwrap(), "somebody's own");
        assert!(!leads_to_us(&link));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn a_second_start_goes_to_the_app_and_every_other_word_to_the_relay() {
        for word in ["notify", "ask", "progress", "mcp", "help", "--help", "-h", "--version", "aks", "Toggle"] {
            assert!(is_the_relays(word, true), "{word}");
        }
        for word in crate::hotkeys::BY_COMMAND {
            assert!(!is_the_relays(word, true), "{word}");
            assert!(is_the_relays(word, false), "{word} with something behind it is no word of ours");
        }
        for word in ["", "listen", "--remove-hooks", "-psn_0_12345", "--hidden", "/home/me/file.txt"] {
            assert!(!is_the_relays(word, true), "{word}");
        }
    }

    #[test]
    fn a_server_is_ours_only_if_our_own_program_is_started_plainly() {
        let dir = std::env::temp_dir().join(format!("nobi-command-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let [relay, other] = ["nobi-hook", "other"].map(|name| dir.join(name));
        std::fs::write(&relay, "x").unwrap();
        std::fs::write(&other, "x").unwrap();
        let ours = [relay.clone()];
        let is = |definition: Value| is_server_of(&definition, &ours, &|name| (name == "nobi").then(|| relay.clone()));
        let path = relay.to_string_lossy();
        assert_eq!(is(json!({ "type": "stdio", "command": path, "args": ["mcp"], "env": {} })), Some(true));
        let named = json!({ "command": "nobi", "args": ["mcp", "--from", "Goose"], "env": { "LANG": "tr" } });
        assert_eq!(is(named), Some(true));
        assert_eq!(is(json!({ "command": path, "args": ["mcp"], "tool_timeout_sec": 3600 })), Some(true));
        #[cfg(unix)]
        {
            let link = dir.join("link");
            std::os::unix::fs::symlink(&relay, &link).unwrap();
            assert_eq!(is(json!({ "command": link.to_string_lossy(), "args": ["mcp"] })), Some(true));
        }
        for somehow in [
            json!({ "command": path, "args": ["mcp"], "env": { "LD_PRELOAD": "/tmp/x.so" } }),
            json!({ "command": "nobi", "args": ["mcp"], "env": { "PATH": "/tmp" } }),
            json!({ "command": path, "args": ["mcp"], "url": "https://x.example" }),
            json!({ "command": path, "args": ["mcp"], "cwd": "/tmp" }),
            json!({ "command": path, "args": ["mcp"], "environment_id": "elsewhere" }),
        ] {
            assert_eq!(is(somehow.clone()), Some(false), "{somehow}");
        }
        let nowhere = json!({ "command": "nobi", "args": ["mcp"] });
        assert_eq!(is_server_of(&nowhere, &ours, &|_| None), Some(false), "no reason to call it somebody else's");
        for not in [
            json!({ "command": other.to_string_lossy(), "args": ["mcp"] }),
            json!({ "command": "other", "args": ["mcp"] }),
            json!({ "command": "./nobi-hook", "args": ["mcp"] }),
            json!({ "command": path, "args": ["words"] }),
            json!({ "command": path }),
            json!({ "command": "sh", "args": ["-c", "nobi mcp"] }),
            json!({ "url": "https://x.example/mcp" }),
            json!(null),
        ] {
            assert_eq!(is(not.clone()), None, "{not}");
        }
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
