//! The tab or the pane a session runs in.
//!
//! "Go to window" raises the terminal's window (`focus.rs`). One window often
//! holds a dozen tabs, and inside tmux the terminal isn't even among the
//! session's parents: its server has none. So before the window is raised, the
//! terminal is asked to show the one place the session is in, each by the way it
//! offers for that:
//!
//! * tmux: its own commands, on the server the session runs under. The window to
//!   raise is then the one the tmux client runs in;
//! * WezTerm: `wezterm cli activate-pane`;
//! * kitty: `kitten @ focus-window`, where the user lets kitty be controlled
//!   (`allow_remote_control` and `listen_on` in kitty.conf);
//! * Terminal.app and iTerm2: AppleScript, by the tab's device (macOS asks the
//!   user once whether Nobi may).
//!
//! The relay reads where a session is from the variables the terminal set
//! (`PLACE` in hook/src/main.rs), and it stays on this side: the page only names
//! the session. Each value is checked for its shape, and goes to the program as
//! one argument, never through a shell. Any other terminal, and one that doesn't
//! answer, just has its window raised, as ever.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{LazyLock, Mutex, PoisonError};
use std::time::Duration;

use crate::far::Here;
use serde_json::Value;

/// A socket's address and the id of a pane or window behind it.
pub(crate) type At = (String, String);

/// Where a session runs, as far as its terminal says.
#[derive(Debug, Clone, Default, PartialEq)]
pub(crate) struct Place {
    pub tmux: Option<At>,
    pub wezterm: Option<At>,
    pub kitty: Option<At>,
    /// iTerm2's own id for the session.
    pub iterm: Option<String>,
}

/// Sessions remembered at once; one that never ended is pushed out by chance,
/// and only loses its tab.
const MOST: usize = 256;

static PLACES: LazyLock<Mutex<HashMap<String, Place>>> = LazyLock::new(Mutex::default);

fn places() -> std::sync::MutexGuard<'static, HashMap<String, Place>> {
    PLACES.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Remembers where the session of an event runs. An event that says nothing
/// about it changes nothing.
pub fn note(session: &Here, place: Option<&Value>) {
    let Some(place) = place.filter(|p| p.is_object()).map(read).filter(|_| !session.is_empty()) else { return };
    let mut places = places();
    if places.len() >= MOST && !places.contains_key(&**session) {
        let any = places.keys().next().cloned();
        any.and_then(|key| places.remove(&key));
    }
    places.insert(session.to_string(), place);
}

pub fn forget(session: &str) {
    places().remove(session);
}

/// Where the session runs; nowhere, as far as Nobi knows, is an empty place.
pub(crate) fn place_of(session: &str) -> Place {
    places().get(session).cloned().unwrap_or_default()
}

/// The relay's variables as a place; a value of the wrong shape is none.
fn read(place: &Value) -> Place {
    let of = |name: &str| place.get(name).and_then(Value::as_str).unwrap_or_default();
    let number = |id: &str| (1..=10).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_digit());
    let socket = |path: &str| Path::new(path).is_absolute() && !path.chars().any(char::is_control);
    // TMUX is "<socket>,<server's pid>,<session>".
    let tmux = of("TMUX").rsplitn(3, ',').nth(2).unwrap_or_default();
    let pane = of("TMUX_PANE");
    let wezterm = of("WEZTERM_UNIX_SOCKET");
    let kitty = of("KITTY_LISTEN_ON");
    let iterm = of("ITERM_SESSION_ID").rsplit(':').next().unwrap_or_default();
    Place {
        tmux: (socket(tmux) && pane.strip_prefix('%').is_some_and(number)).then(|| (tmux.into(), pane.into())),
        wezterm: (number(of("WEZTERM_PANE")) && (wezterm.is_empty() || socket(wezterm)))
            .then(|| (wezterm.into(), of("WEZTERM_PANE").into())),
        kitty: (number(of("KITTY_WINDOW_ID"))
            && kitty.strip_prefix("unix:").is_some_and(|at| at.starts_with('@') || socket(at))
            && !kitty.chars().any(char::is_control))
        .then(|| (kitty.into(), of("KITTY_WINDOW_ID").into())),
        iterm: (iterm.len() == 36 && iterm.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')).then(|| iterm.into()),
    }
}

/// Shows the session's tab or pane and raises its window; `pids` is the
/// session's chain of parents, nearest first. False when no window was found.
pub fn go(session: &str, pids: &[u32]) -> bool {
    go_to(session, pids, None)
}

/// The same for whoever knows which of its terminal's windows it is in (`its_window.rs`).
pub fn go_to(session: &str, pids: &[u32], on: Option<u64>) -> bool {
    let place = place_of(session);
    let mut chain = pids.to_vec();
    let mut tty = None;
    if let Some((socket, pane)) = &place.tmux {
        // tmux runs in a terminal of its own, which may be any of the others.
        if let Some(client) = tmux(socket, pane) {
            chain = parents(client.pid);
            tty = Some(client.tty);
        }
    } else if let Some((socket, pane)) = &place.wezterm {
        wezterm(socket, pane, pids);
    } else if let Some((address, window)) = &place.kitty {
        kitty(address, window);
    }
    let raised = on.is_some_and(crate::focus::raise) || crate::focus::focus_chain(&chain);
    if raised {
        select_tab(&chain, tty.or_else(|| tty_of(pids)), place.iterm);
    }
    raised
}

/// The processes up to the terminal the session is seen in: `pids`, but for one in tmux, which runs in a terminal of
/// its own. Only asks, and has nothing shown.
pub fn seen_in(session: &str, pids: Vec<u32>) -> Vec<u32> {
    let Some((socket, pane)) = place_of(session).tmux else { return pids };
    let client = clients(&socket, &pane).and_then(|(session, said)| client_for(&said, &session));
    client.map_or(pids, |client| parents(client.pid))
}

// ── Programs ──────────────────────────────────────────────────────────────────

/// How long a terminal gets to do as it is told.
pub(crate) const PATIENCE: Duration = Duration::from_millis(1500);

/// A program by name, on the PATH and where package managers put it: an app
/// started from the desktop gets a short PATH.
fn program(name: &str, more: &[PathBuf]) -> Option<PathBuf> {
    let file = if cfg!(windows) { format!("{name}.exe") } else { name.to_string() };
    let path = std::env::var_os("PATH").unwrap_or_default();
    let usual = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/home/linuxbrew/.linuxbrew/bin", "/opt/local/bin"];
    more.iter()
        .cloned()
        .chain(std::env::split_paths(&path).filter(|dir| dir.is_absolute()))
        .chain(usual.iter().map(PathBuf::from))
        .map(|dir| dir.join(&file))
        .find(|p| p.is_file())
}

/// What a program said; None when it failed, or took longer than `patience`.
pub(crate) fn run(cmd: Command, patience: Duration) -> Option<String> {
    let out = crate::widgets::output_within(cmd, patience)?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
}

// ── tmux ──────────────────────────────────────────────────────────────────────

/// A terminal tmux is shown in.
#[derive(Debug, PartialEq)]
struct Client {
    pid: u32,
    tty: String,
    session: String,
    active: u64,
}

/// The tmux session `pane` is in, and what tmux says of its clients.
fn clients(socket: &str, pane: &str) -> Option<(String, String)> {
    let session = ask_tmux(socket, &["display-message", "-p", "-t", pane, "#{session_id}"])?;
    let said =
        ask_tmux(socket, &["list-clients", "-F", "#{client_activity} #{client_pid} #{session_id} #{client_tty}"])?;
    Some((session.trim().to_string(), said))
}

/// Shows `pane` in the client that shows its session, or in the one used last,
/// and returns that client.
fn tmux(socket: &str, pane: &str) -> Option<Client> {
    let ask = |args: &[&str]| ask_tmux(socket, args);
    let (session, said) = clients(socket, pane)?;
    ask(&["select-window", "-t", pane]);
    ask(&["select-pane", "-t", pane]);
    let client = client_for(&said, &session)?;
    if client.session != session {
        ask(&["switch-client", "-c", &client.tty, "-t", pane]);
    }
    Some(client)
}

/// A tmux command, for the server behind `socket`.
pub(crate) fn tmux_command(socket: &str, args: &[&str]) -> Option<Command> {
    let mut cmd = Command::new(program("tmux", &[])?);
    cmd.arg("-S").arg(socket).args(args);
    Some(cmd)
}

/// What tmux says to it.
pub(crate) fn ask_tmux(socket: &str, args: &[&str]) -> Option<String> {
    run(tmux_command(socket, args)?, PATIENCE)
}

/// The client that shows `session`, the one used last first; else the one used
/// last of all.
fn client_for(said: &str, session: &str) -> Option<Client> {
    let mut clients: Vec<Client> = said
        .lines()
        .filter_map(|line| {
            let mut parts = line.splitn(4, ' ');
            let active = parts.next()?.parse().unwrap_or(0);
            let pid = parts.next()?.parse().ok()?;
            let session = parts.next()?.to_string();
            let tty = parts.next().filter(|tty| tty.starts_with("/dev/"))?.to_string();
            Some(Client { pid, tty, session, active })
        })
        .collect();
    clients.sort_by_key(|c| (c.session != session, std::cmp::Reverse(c.active)));
    clients.into_iter().next()
}

// ── WezTerm and kitty ─────────────────────────────────────────────────────────

fn wezterm(socket: &str, pane: &str, chain: &[u32]) {
    let app = [PathBuf::from("/Applications/WezTerm.app/Contents/MacOS")];
    let mut near: Vec<PathBuf> = if cfg!(target_os = "macos") { app.to_vec() } else { Vec::new() };
    // Beside the window's own program: WezTerm on Windows is not on the PATH.
    near.extend(chain.iter().filter_map(|pid| crate::focus::program_of(*pid)?.parent().map(PathBuf::from)));
    near.retain(|dir| dir.join(if cfg!(windows) { "wezterm.exe" } else { "wezterm" }).is_file());
    let Some(wezterm) = program("wezterm", &near) else { return };
    let mut cmd = Command::new(wezterm);
    // Never starts a server of its own to ask.
    cmd.args(["cli", "--no-auto-start", "activate-pane", "--pane-id", pane]);
    if !socket.is_empty() {
        cmd.env("WEZTERM_UNIX_SOCKET", socket);
    }
    run(cmd, PATIENCE);
}

/// `kitten @`, to the kitty at `address`.
pub(crate) fn kitten(address: &str) -> Option<Command> {
    let app = [PathBuf::from("/Applications/kitty.app/Contents/MacOS")];
    let near: &[PathBuf] = if cfg!(target_os = "macos") { &app } else { &[] };
    let mut cmd = Command::new(program("kitten", near)?);
    cmd.args(["@", "--to", address]);
    Some(cmd)
}

fn kitty(address: &str, window: &str) {
    if let Some(mut cmd) = kitten(address) {
        cmd.args(["focus-window", "--match", &format!("id:{window}")]);
        run(cmd, PATIENCE);
    }
}

// ── Processes ─────────────────────────────────────────────────────────────────

/// `pid` and its parents, nearest first.
#[cfg(target_os = "linux")]
pub(crate) fn parents(pid: u32) -> Vec<u32> {
    let parent = |pid: u32| {
        let stat = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
        // "pid (name) state ppid …": the name may hold anything, a ")" too.
        stat.rsplit_once(')')?.1.split_whitespace().nth(1)?.parse::<u32>().ok()
    };
    chain_from(pid, parent)
}

#[cfg(target_os = "macos")]
pub(crate) fn parents(pid: u32) -> Vec<u32> {
    let mut ps = Command::new("/bin/ps");
    ps.args(["-axo", "pid=,ppid="]);
    let said = run(ps, PATIENCE).unwrap_or_default();
    let of: HashMap<u32, u32> = said
        .lines()
        .filter_map(|line| {
            let mut ids = line.split_whitespace().map(str::parse);
            Some((ids.next()?.ok()?, ids.next()?.ok()?))
        })
        .collect();
    chain_from(pid, |pid| of.get(&pid).copied())
}

/// tmux runs on neither in a way whose windows could be found.
#[cfg(windows)]
pub(crate) fn parents(pid: u32) -> Vec<u32> {
    vec![pid]
}

#[cfg_attr(windows, allow(dead_code))]
fn chain_from(pid: u32, parent: impl Fn(u32) -> Option<u32>) -> Vec<u32> {
    let mut chain = vec![pid];
    while chain.len() < 12 {
        match parent(chain[chain.len() - 1]) {
            Some(next) if next > 1 && !chain.contains(&next) => chain.push(next),
            _ => break,
        }
    }
    chain
}

// ── Terminal.app and iTerm2 ───────────────────────────────────────────────────

/// The terminal device of the nearest process that has one ("/dev/ttys003").
#[cfg(target_os = "macos")]
fn tty_of(pids: &[u32]) -> Option<String> {
    pids.iter().take(4).find_map(|pid| {
        let mut ps = Command::new("/bin/ps");
        ps.args(["-o", "tty=", "-p", &pid.to_string()]);
        let tty = run(ps, PATIENCE)?;
        let tty = tty.trim();
        tty.strip_prefix("ttys").filter(|n| n.bytes().all(|b| b.is_ascii_digit())).map(|_| format!("/dev/{tty}"))
    })
}

#[cfg(not(target_os = "macos"))]
fn tty_of(_: &[u32]) -> Option<String> {
    None
}

/// Selects the tab in Terminal.app or iTerm2, whichever the chain runs in. Beside
/// the click: macOS may ask the user first whether Nobi may control the terminal.
#[cfg(target_os = "macos")]
fn select_tab(chain: &[u32], tty: Option<String>, iterm: Option<String>) {
    let app = chain.iter().find_map(|pid| {
        let path = crate::focus::program_of(*pid)?.to_string_lossy().into_owned();
        [("/Terminal.app/", TERMINAL), ("/iTerm.app/", ITERM)].into_iter().find(|(app, _)| path.contains(app))
    });
    let Some((_, script)) = app else { return };
    let (tty, iterm) = (tty.unwrap_or_default(), iterm.unwrap_or_default());
    if tty.is_empty() && iterm.is_empty() {
        return;
    }
    let _ = std::thread::Builder::new().name("select-tab".into()).spawn(move || {
        let mut cmd = Command::new("/usr/bin/osascript");
        // The scripts are constants; what they look for comes in as arguments.
        cmd.args(["-e", script, &tty, &iterm]);
        if run(cmd, Duration::from_secs(30)).is_none() {
            crate::log::line("the session's tab couldn't be selected (is Nobi allowed to control the terminal?)");
        }
    });
}

#[cfg(not(target_os = "macos"))]
fn select_tab(_: &[u32], _: Option<String>, _: Option<String>) {}

#[cfg(target_os = "macos")]
const TERMINAL: &str = r#"on run argv
  set wanted to item 1 of argv
  tell application "Terminal"
    repeat with w in windows
      repeat with t in tabs of w
        if tty of t is wanted then
          set selected of t to true
          set index of w to 1
          return
        end if
      end repeat
    end repeat
  end tell
end run"#;

#[cfg(target_os = "macos")]
const ITERM: &str = r#"on run argv
  set {device, wanted} to {item 1 of argv, item 2 of argv}
  tell application "iTerm2"
    repeat with w in windows
      repeat with t in tabs of w
        repeat with s in sessions of t
          if (device is not "" and tty of s is device) or (device is "" and unique id of s is wanted) then
            tell w to select
            tell t to select
            tell s to select
            return
          end if
        end repeat
      end repeat
    end repeat
  end tell
end run"#;

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_place_is_read_only_in_its_own_shape() {
        let abs = if cfg!(windows) { r"C:\Users\x\wez.sock" } else { "/run/user/1000/wez.sock" };
        let place = read(&json!({
            "TMUX": "/tmp/tmux-1000/default,4242,0", "TMUX_PANE": "%5",
            "WEZTERM_PANE": "12", "WEZTERM_UNIX_SOCKET": abs,
            "KITTY_WINDOW_ID": "3", "KITTY_LISTEN_ON": "unix:@mykitty-77",
            "ITERM_SESSION_ID": "w0t1p0:0A6F1C9E-8C3B-4E1E-9F6E-2D6A3C1B5F70",
        }));
        if !cfg!(windows) {
            assert_eq!(place.tmux, Some(("/tmp/tmux-1000/default".into(), "%5".into())));
        }
        assert_eq!(place.wezterm, Some((abs.into(), "12".into())));
        assert_eq!(place.kitty, Some(("unix:@mykitty-77".into(), "3".into())));
        assert_eq!(place.iterm.as_deref(), Some("0A6F1C9E-8C3B-4E1E-9F6E-2D6A3C1B5F70"));
        // Nothing that could be read as an option, a command or another address.
        for odd in [
            json!({ "TMUX": "/tmp/s,1,0", "TMUX_PANE": "%5;kill-server" }),
            json!({ "TMUX": "-f,1,0", "TMUX_PANE": "%5" }),
            json!({ "TMUX": "/tmp/s", "TMUX_PANE": "%5" }),
            json!({ "WEZTERM_PANE": "--help" }),
            json!({ "WEZTERM_PANE": "1", "WEZTERM_UNIX_SOCKET": "relative" }),
            json!({ "KITTY_WINDOW_ID": "1", "KITTY_LISTEN_ON": "tcp:example.com:99" }),
            json!({ "KITTY_WINDOW_ID": "1 or state:all", "KITTY_LISTEN_ON": "unix:/tmp/k" }),
            json!({ "KITTY_WINDOW_ID": "1" }),
            json!({ "ITERM_SESSION_ID": "\" & (do shell script \"id\") & \"" }),
            json!({ "TMUX": 3, "TMUX_PANE": null }),
        ] {
            assert_eq!(read(&odd), Place::default(), "{odd}");
        }
    }

    #[test]
    fn a_session_s_place_follows_it_and_goes_with_it() {
        note(&"jump-1".into(), Some(&json!({ "WEZTERM_PANE": "7" })));
        note(&"jump-1".into(), None);
        assert_eq!(places().get("jump-1").unwrap().wezterm, Some((String::new(), "7".into())));
        // It went on in another terminal.
        note(&"jump-1".into(), Some(&json!({ "WEZTERM_PANE": "9" })));
        assert_eq!(places().get("jump-1").unwrap().wezterm.as_ref().unwrap().1, "9");
        forget("jump-1");
        assert!(places().get("jump-1").is_none());
        note(&"".into(), Some(&json!({ "WEZTERM_PANE": "7" })));
        assert!(places().get("").is_none());
    }

    #[test]
    fn the_client_that_shows_the_session_comes_first() {
        let said = "100 11 $1 /dev/ttys001\n300 12 $2 /dev/ttys002\n200 13 $1 /dev/ttys003\ngarbage\n9 9 $1 odd\n";
        assert_eq!(client_for(said, "$1").unwrap().pid, 13, "used last of the two");
        assert_eq!(client_for(said, "$2").unwrap().tty, "/dev/ttys002");
        assert_eq!(client_for(said, "$9").unwrap().pid, 12, "none shows it: the one used last");
        assert_eq!(client_for("", "$1"), None);
    }

    #[test]
    fn a_chain_ends_and_never_goes_round() {
        assert_eq!(chain_from(5, |pid| (pid > 2).then(|| pid - 1)), [5, 4, 3, 2]);
        assert_eq!(chain_from(5, |pid| Some(if pid == 5 { 6 } else { 5 })), [5, 6]);
        assert_eq!(chain_from(100, |pid| Some(pid + 1)).len(), 12);
        #[cfg(unix)]
        {
            let me = std::process::id();
            let chain = parents(me);
            assert!(chain[0] == me && chain.len() > 1, "{chain:?}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_program_that_hangs_is_stopped() {
        let mut sleep = Command::new("sleep");
        sleep.arg("30");
        let started = std::time::Instant::now();
        assert_eq!(run(sleep, Duration::from_millis(100)), None);
        assert!(started.elapsed() < Duration::from_secs(5));
        let mut echo = Command::new("echo");
        echo.arg("hi");
        assert_eq!(run(echo, Duration::from_secs(10)).as_deref(), Some("hi\n"));
        assert_eq!(run(Command::new("false"), Duration::from_secs(10)), None);
        assert_eq!(run(Command::new("/no/such/program"), Duration::from_secs(1)), None);
    }

    /// The real thing, where tmux is installed: a pane in the background comes
    /// to the front of its session, on a server of the test's own.
    #[cfg(unix)]
    #[test]
    fn tmux_shows_the_pane() {
        let Some(tmux_at) = program("tmux", &[]) else { return };
        let socket = std::env::temp_dir().join(format!("nobi-tmux-{}", std::process::id()));
        let socket = socket.to_string_lossy().into_owned();
        let ask = |args: &[&str]| {
            let mut cmd = Command::new(&tmux_at);
            cmd.arg("-S").arg(&socket).args(args).env_remove("TMUX");
            run(cmd, Duration::from_secs(10)).map(|said| said.trim().to_string())
        };
        ask(&["-f", "/dev/null", "new-session", "-d", "-s", "one", "sleep 60"]).expect("a server of our own");
        let first = ask(&["display-message", "-p", "-t", "one", "#{pane_id}"]).unwrap();
        ask(&["new-window", "-t", "one", "sleep 60"]).unwrap();
        let shown = || ask(&["display-message", "-p", "-t", "one", "#{pane_id}"]).unwrap();
        assert_ne!(shown(), first);
        // Nobody is attached: there is no window to raise, but the pane is up.
        assert_eq!(tmux(&socket, &first), None);
        assert_eq!(shown(), first);
        ask(&["kill-server"]);
        let _ = std::fs::remove_file(&socket);
    }
}
