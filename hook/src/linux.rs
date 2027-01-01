//! The Linux half of the relay: the Unix socket Nobi listens on, and the
//! parent-process chain.
//!
//! The socket is `~/.local/state/nobi/nobi.sock`, or `/tmp/nobi-<uid>/`
//! when the home path is too long for a socket. The app keeps the folder at 0700
//! and the socket at 0600, so another account cannot reach it in the first place.
//! Before sending anything we still check two things, both cheap: the socket file
//! belongs to us, and the process on the other end runs as us (`SO_PEERCRED`).
//! Anything else gets nothing.
//!
//! On another machine (`--features far`) there is no app, but a door (`far/door.rs`): the same two checks.

use std::ffi::CStr;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{FileTypeExt, MetadataExt};
use std::os::unix::io::{AsRawFd, FromRawFd};
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// How long a connect may wait for room in the app's listen queue. A Nobi that
/// is suspended or stuck accepts nothing, and Linux makes a connect to a full
/// queue wait for as long as the socket's send timeout lets it — without one,
/// for the event's whole budget (113 s for a permission request). The same
/// 300 ms Windows gives a busy pipe.
const CONNECT_WAIT: Duration = Duration::from_millis(300);

/// The home folder of the account we run as, from the user database rather than
/// `$HOME`: the app and every relay must agree on the socket even when a shell
/// has pointed `HOME` somewhere else.
#[cfg_attr(feature = "far", allow(dead_code))]
fn home() -> Option<PathBuf> {
    unsafe {
        let mut pwd: libc::passwd = std::mem::zeroed();
        let mut buf = vec![0 as libc::c_char; 4096];
        let mut found: *mut libc::passwd = std::ptr::null_mut();
        let rc = libc::getpwuid_r(libc::getuid(), &mut pwd, buf.as_mut_ptr(), buf.len(), &mut found);
        if rc != 0 || found.is_null() || pwd.pw_dir.is_null() {
            return None;
        }
        let dir = CStr::from_ptr(pwd.pw_dir).to_str().ok()?;
        (!dir.is_empty()).then(|| PathBuf::from(dir))
    }
}

/// `sun_path` holds 108 bytes on Linux, the terminating NUL included.
#[cfg_attr(feature = "far", allow(dead_code))]
const MAX_SOCKET_PATH: usize = 107;

/// Must match the app's `pipe::unix_socket::socket_path()` exactly.
#[cfg_attr(feature = "far", allow(dead_code))]
fn socket_path() -> Option<PathBuf> {
    let preferred = home()?.join(".local/state/nobi/nobi.sock");
    if preferred.as_os_str().len() <= MAX_SOCKET_PATH {
        return Some(preferred);
    }
    let uid = unsafe { libc::getuid() };
    Some(PathBuf::from(format!("/tmp/nobi-{uid}/nobi.sock")))
}

/// Connects to the app. No socket, a stale one, or one that is not ours: `None`,
/// at once — there is nothing to wait for.
#[cfg(not(feature = "far"))]
pub fn connect() -> Option<UnixStream> {
    let me = unsafe { libc::getuid() };
    connect_at(&socket_path()?, me, me)
}

/// Knocks at the door of another machine, wherever it may be. No door, or nobody behind it: `None`, at once.
#[cfg(feature = "far")]
pub fn connect() -> Option<UnixStream> {
    let me = unsafe { libc::getuid() };
    crate::far::door::ways().iter().find_map(|way| connect_at(&way.path, me, me))
}

/// `connect` to `path`: a socket file, not a link to one, owned by `owner`,
/// and served by a process running as `peer` — both us, outside the tests.
pub(crate) fn connect_at(path: &Path, owner: libc::uid_t, peer: libc::uid_t) -> Option<UnixStream> {
    let meta = std::fs::symlink_metadata(path).ok()?;
    if !meta.file_type().is_socket() || meta.uid() != owner {
        return None;
    }
    let stream = connect_within(path, CONNECT_WAIT)?;
    // Somebody else's server on our socket gets nothing from us.
    (peer_uid(&stream) == Some(peer)).then_some(stream)
}

/// `UnixStream::connect` that gives up once the listen queue has stayed full
/// for `wait` (`EAGAIN`). The send timeout bounds only the connect: it is taken
/// off again, so writing the event keeps waiting on the app as before.
fn connect_within(path: &Path, wait: Duration) -> Option<UnixStream> {
    let mut addr: libc::sockaddr_un = unsafe { std::mem::zeroed() };
    addr.sun_family = libc::AF_UNIX as libc::sa_family_t;
    let bytes = path.as_os_str().as_bytes();
    if bytes.len() >= addr.sun_path.len() || bytes.contains(&0) {
        return None;
    }
    for (slot, byte) in addr.sun_path.iter_mut().zip(bytes) {
        *slot = *byte as libc::c_char;
    }
    let fd = unsafe { libc::socket(libc::AF_UNIX, libc::SOCK_STREAM | libc::SOCK_CLOEXEC, 0) };
    if fd < 0 {
        return None;
    }
    // Owns the descriptor from here on: every early return closes it.
    let stream = unsafe { UnixStream::from_raw_fd(fd) };
    stream.set_write_timeout(Some(wait)).ok()?;
    let len = (std::mem::size_of::<libc::sa_family_t>() + bytes.len() + 1) as libc::socklen_t;
    let rc = unsafe { libc::connect(fd, std::ptr::addr_of!(addr).cast::<libc::sockaddr>(), len) };
    if rc != 0 {
        return None;
    }
    stream.set_write_timeout(None).ok()?;
    Some(stream)
}

/// The user id of the process at the other end, as the kernel saw it at connect.
pub(crate) fn peer_uid(stream: &UnixStream) -> Option<libc::uid_t> {
    let mut cred: libc::ucred = unsafe { std::mem::zeroed() };
    let mut len = std::mem::size_of::<libc::ucred>() as libc::socklen_t;
    let rc = unsafe {
        libc::getsockopt(
            stream.as_raw_fd(),
            libc::SOL_SOCKET,
            libc::SO_PEERCRED,
            &mut cred as *mut _ as *mut libc::c_void,
            &mut len,
        )
    };
    (rc == 0).then_some(cred.uid)
}

/// The chain of parent processes above this one, nearest first, as (pid, name).
///
/// Claude Code → shell → GNOME Terminal, Konsole, kitty or VS Code: somewhere up
/// this chain is the app the session lives in, which is what "go to window" needs.
pub fn ancestors(max: usize) -> Vec<(u32, String)> {
    let mut out: Vec<(u32, String)> = Vec::new();
    let mut pid = std::process::id();
    while out.len() < max {
        let Some(parent) = parent_of(pid) else { break };
        // init (1) and the kernel (0) end the chain; a loop means a reused PID.
        if parent <= 1 || out.iter().any(|(p, _)| *p == parent) {
            break;
        }
        let Some(name) = name_of(parent) else { break };
        out.push((parent, name));
        pid = parent;
    }
    out
}

/// The parent pid from `/proc/<pid>/stat`. The name in that line is in
/// parentheses and may itself hold spaces or parentheses, so the fields are read
/// from after the last `)`.
fn parent_of(pid: u32) -> Option<u32> {
    let stat = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
    parse_ppid(&stat)
}

fn parse_ppid(stat: &str) -> Option<u32> {
    let rest = &stat[stat.rfind(')')? + 1..];
    // " S 1234 …": state, then the parent pid.
    rest.split_whitespace().nth(1)?.parse().ok()
}

fn name_of(pid: u32) -> Option<String> {
    let comm = std::fs::read_to_string(format!("/proc/{pid}/comm")).ok()?;
    let name = comm.trim_end_matches('\n');
    (!name.is_empty()).then(|| name.to_string())
}

/// The words the program was started with, as many as a name could stand among (`sender.rs`).
pub fn words_of(pid: u32) -> Option<Vec<String>> {
    use std::io::Read;
    let mut raw = Vec::new();
    std::fs::File::open(format!("/proc/{pid}/cmdline")).ok()?.take(16 * 1024).read_to_end(&mut raw).ok()?;
    let raw = raw.strip_suffix(b"\0").unwrap_or(&raw);
    let words = raw.split(|&b| b == 0).take(crate::sender::MOST_WORDS);
    (!raw.is_empty()).then(|| words.map(|word| String::from_utf8_lossy(word).into_owned()).collect())
}

/// Opens a file for reading as it is: a symbolic link is not followed, and a
/// FIFO does not hold the open up (`O_NONBLOCK`, which reading a plain file
/// ignores). The caller still checks that it got a plain file.
pub fn open_plain_file(path: &Path) -> Option<std::fs::File> {
    use std::os::unix::fs::OpenOptionsExt;
    std::fs::OpenOptions::new().read(true).custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK).open(path).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_parent_pid_past_an_awkward_name() {
        assert_eq!(parse_ppid("4242 (bash) S 4100 4242 4242 0 -1"), Some(4100));
        assert_eq!(parse_ppid("77 (my (odd) prog) R 12 77 77"), Some(12));
        assert_eq!(parse_ppid("garbage"), None);
    }

    #[test]
    fn our_own_chain_is_readable() {
        let chain = ancestors(12);
        assert!(!chain.is_empty(), "the test runner has a parent");
        assert!(chain.iter().all(|(pid, name)| *pid > 1 && !name.is_empty()));
        assert!(words_of(std::process::id()).is_some_and(|words| words[0].contains("nobi_hook")));
        assert_eq!(words_of(u32::MAX), None);
    }

    /// A private folder for a test socket, short enough for `sun_path`.
    fn socket_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("nobi-t{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// A listening socket whose queue holds `backlog` connections, as a Nobi
    /// that accepts nothing (suspended, stuck) leaves it.
    fn listen_with(path: &Path, backlog: i32) -> std::os::fd::OwnedFd {
        use std::os::fd::OwnedFd;
        let listener = std::os::unix::net::UnixListener::bind(path).unwrap();
        let fd: OwnedFd = listener.into();
        assert_eq!(unsafe { libc::listen(fd.as_raw_fd(), backlog) }, 0);
        fd
    }

    #[test]
    fn a_frozen_app_costs_a_connect_300_ms_not_the_budget() {
        let dir = socket_dir("full");
        let path = dir.join("s.sock");
        let _app = listen_with(&path, 0);
        // The app is there but accepts nothing: the queue fills.
        let mut held = Vec::new();
        let started = std::time::Instant::now();
        while held.len() < 8 {
            match connect_within(&path, CONNECT_WAIT) {
                Some(s) => held.push(s),
                None => break,
            }
        }
        assert!(held.len() < 8, "a backlog of 0 holds only a connection or two");
        assert!(started.elapsed() < Duration::from_secs(3), "{:?}", started.elapsed());
        // With the queue full, each further try gives up after about CONNECT_WAIT.
        let started = std::time::Instant::now();
        assert!(connect_within(&path, CONNECT_WAIT).is_none());
        let took = started.elapsed();
        assert!(took >= Duration::from_millis(250) && took < Duration::from_secs(2), "{took:?}");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_listening_app_is_reached_and_writes_are_not_cut_short() {
        use std::io::{Read, Write};
        let dir = socket_dir("ok");
        let path = dir.join("s.sock");
        let listener = std::os::unix::net::UnixListener::bind(&path).unwrap();
        let mut stream = connect_within(&path, CONNECT_WAIT).expect("connects");
        assert_eq!(stream.write_timeout().unwrap(), None, "the connect's limit is taken off");
        let (mut server, _) = listener.accept().unwrap();
        stream.write_all(b"hello\n").unwrap();
        let mut buf = [0u8; 6];
        server.read_exact(&mut buf).unwrap();
        assert_eq!(&buf, b"hello\n");
        // Nobody listening: refused at once.
        drop(listener);
        let _ = std::fs::remove_file(&path);
        let started = std::time::Instant::now();
        assert!(connect_within(&path, CONNECT_WAIT).is_none());
        assert!(started.elapsed() < Duration::from_millis(200));
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// What `connect` checks, on a socket of the test's own: the file must be a
    /// socket (not a link to one) owned by us, and the process serving it must
    /// run as us. Another account's file or server can't be made without root,
    /// so the test asks for another owner or peer instead: the answer must be
    /// the same refusal.
    #[test]
    fn only_our_own_socket_and_server_get_the_event() {
        let dir = socket_dir("own");
        let path = dir.join("s.sock");
        let _app = std::os::unix::net::UnixListener::bind(&path).unwrap();
        let me = unsafe { libc::getuid() };
        let other = me.wrapping_add(1);
        assert!(connect_at(&path, me, me).is_some(), "ours, served by us");
        assert!(connect_at(&path, other, me).is_none(), "a socket file owned by someone else");
        assert!(connect_at(&path, me, other).is_none(), "a server running as someone else");
        let link = dir.join("l.sock");
        std::os::unix::fs::symlink(&path, &link).unwrap();
        assert!(connect_at(&link, me, me).is_none(), "a link is never followed");
        let plain = dir.join("f.sock");
        std::fs::write(&plain, b"").unwrap();
        assert!(connect_at(&plain, me, me).is_none(), "a plain file");
        assert!(connect_at(&dir.join("none.sock"), me, me).is_none(), "nothing there");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_peer_is_seen_as_the_account_it_runs_as() {
        let (a, _b) = UnixStream::pair().unwrap();
        assert_eq!(peer_uid(&a), Some(unsafe { libc::getuid() }));
    }

    #[test]
    fn the_socket_lives_under_home_or_a_private_tmp_folder() {
        let path = socket_path().unwrap();
        assert!(path.ends_with("nobi.sock"));
        assert!(path.as_os_str().len() <= MAX_SOCKET_PATH);
    }
}
