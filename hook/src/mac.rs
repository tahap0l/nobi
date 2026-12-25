//! The macOS half of the relay: the Unix socket Nobi listens on, and the
//! parent-process chain.
//!
//! The socket is `~/Library/Application Support/Nobi/nobi.sock` (or the
//! per-user temporary folder when the home path is too long for a socket). The
//! app keeps that folder at 0700 and the socket at 0600, so another account
//! cannot reach it in the first place. Before sending anything we still check two
//! things, both cheap: the socket file belongs to us, and the process on the
//! other end runs as us (`getpeereid`). Anything else gets nothing.

use std::ffi::CStr;
use std::os::unix::fs::{FileTypeExt, MetadataExt};
use std::os::unix::io::AsRawFd;
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};

/// The home folder of the account we run as, from the user database rather than
/// `$HOME`: the app and every relay must agree on the socket even when a shell
/// has pointed `HOME` somewhere else.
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

/// `sun_path` holds 104 bytes on macOS, the terminating NUL included.
const MAX_SOCKET_PATH: usize = 103;

/// Must match the app's `pipe::unix_socket::socket_path()` exactly.
fn socket_path() -> Option<PathBuf> {
    let preferred = home()?.join("Library/Application Support/Nobi/nobi.sock");
    if preferred.as_os_str().len() <= MAX_SOCKET_PATH {
        return Some(preferred);
    }
    // A very long home folder (a network home, say): the per-user temporary
    // folder instead, which macOS keeps at 0700 for this account alone.
    Some(user_temp_dir()?.join("nobi.sock"))
}

/// The per-user temporary folder (`/var/folders/…/T/`), from confstr rather than
/// `$TMPDIR` for the same reason as `home()`.
fn user_temp_dir() -> Option<PathBuf> {
    let mut buf = vec![0 as libc::c_char; 1024];
    let n = unsafe { libc::confstr(libc::_CS_DARWIN_USER_TEMP_DIR, buf.as_mut_ptr(), buf.len()) };
    if n == 0 || n > buf.len() {
        return None;
    }
    let dir = unsafe { CStr::from_ptr(buf.as_ptr()) }.to_str().ok()?;
    (!dir.is_empty()).then(|| PathBuf::from(dir))
}

/// Connects to the app. No socket, a stale one, or one that is not ours: `None`,
/// at once — there is nothing to wait for.
pub fn connect() -> Option<UnixStream> {
    let me = unsafe { libc::getuid() };
    connect_at(&socket_path()?, me, me)
}

/// `connect` to `path`: a socket file, not a link to one, owned by `owner`,
/// and served by a process running as `peer` — both us, outside the tests.
fn connect_at(path: &Path, owner: libc::uid_t, peer: libc::uid_t) -> Option<UnixStream> {
    let meta = std::fs::symlink_metadata(path).ok()?;
    if !meta.file_type().is_socket() || meta.uid() != owner {
        return None;
    }
    let stream = UnixStream::connect(path).ok()?;
    // Somebody else's server on our socket gets nothing from us.
    (peer_uid(&stream) == Some(peer)).then_some(stream)
}

/// The effective user id of the process at the other end.
fn peer_uid(stream: &UnixStream) -> Option<libc::uid_t> {
    let mut uid: libc::uid_t = 0;
    let mut gid: libc::gid_t = 0;
    let rc = unsafe { libc::getpeereid(stream.as_raw_fd(), &mut uid, &mut gid) };
    (rc == 0).then_some(uid)
}

/// The chain of parent processes above this one, nearest first, as (pid, name).
///
/// Claude Code → shell → login → Terminal, iTerm2 or VS Code: somewhere up this
/// chain is the app the session lives in, which is what "go to window" needs.
pub fn ancestors(max: usize) -> Vec<(u32, String)> {
    let mut out: Vec<(u32, String)> = Vec::new();
    let mut pid = std::process::id() as i32;
    while out.len() < max {
        let Some((parent, _)) = bsd_info(pid) else { break };
        // launchd (1) and the kernel (0) end the chain; a loop means a reused PID.
        if parent <= 1 || out.iter().any(|(p, _)| *p as i32 == parent) {
            break;
        }
        let Some((_, name)) = bsd_info(parent) else { break };
        out.push((parent as u32, name));
        pid = parent;
    }
    out
}

/// (parent pid, process name) for `pid`.
///
/// The short form on purpose: the full PROC_PIDTBSDINFO is refused for
/// processes of another user, and Terminal, iTerm2 and friends start the shell
/// under a root-owned `/usr/bin/login` — the chain would stop right there, below
/// the app that owns the window.
fn bsd_info(pid: i32) -> Option<(i32, String)> {
    unsafe {
        let mut info: libc::proc_bsdshortinfo = std::mem::zeroed();
        let size = std::mem::size_of::<libc::proc_bsdshortinfo>() as libc::c_int;
        let got =
            libc::proc_pidinfo(pid, libc::PROC_PIDT_SHORTBSDINFO, 0, &mut info as *mut _ as *mut libc::c_void, size);
        if got != size {
            return None;
        }
        Some((info.pbsi_ppid as i32, fixed_str(&info.pbsi_comm)))
    }
}

/// The words the program was started with (`sender.rs`); macOS tells them only of this account's own programs.
pub fn words_of(pid: u32) -> Option<Vec<String>> {
    let mut largest: libc::c_int = 0;
    let mut size = std::mem::size_of::<libc::c_int>();
    let mut limit = [libc::CTL_KERN, libc::KERN_ARGMAX];
    // SAFETY: both answers go into memory of the size that is told along with it, and none is read past what came.
    unsafe {
        let into = std::ptr::addr_of_mut!(largest).cast();
        if libc::sysctl(limit.as_mut_ptr(), 2, into, &mut size, std::ptr::null_mut(), 0) != 0 {
            return None;
        }
        // Asked for with less room than that, the system leaves the words out and hands over the end.
        let mut area = vec![0u8; usize::try_from(largest).ok()?];
        let mut size = area.len();
        let mut about = [libc::CTL_KERN, libc::KERN_PROCARGS2, libc::c_int::try_from(pid).ok()?];
        if libc::sysctl(about.as_mut_ptr(), 3, area.as_mut_ptr().cast(), &mut size, std::ptr::null_mut(), 0) != 0 {
            return None;
        }
        crate::sender::words_in(area.get(..size)?)
    }
}

/// A C string in a fixed-size array, read without ever going past its end.
fn fixed_str(raw: &[libc::c_char]) -> String {
    let bytes: Vec<u8> = raw.iter().take_while(|c| **c != 0).map(|c| *c as u8).collect();
    String::from_utf8_lossy(&bytes).into_owned()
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

    /// A private folder for a test socket, short enough for `sun_path` (104 bytes).
    fn socket_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("nobi-t{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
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
    fn the_words_of_a_program_of_ours_are_told() {
        assert!(words_of(std::process::id()).is_some_and(|words| words[0].contains("nobi_hook")));
        assert_eq!(words_of(u32::MAX), None);
    }

    #[test]
    fn the_peer_is_seen_as_the_account_it_runs_as() {
        let (a, _b) = UnixStream::pair().unwrap();
        assert_eq!(peer_uid(&a), Some(unsafe { libc::getuid() }));
    }
}
