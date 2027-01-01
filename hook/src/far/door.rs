//! The door on another machine: where it is, who can come in, and which of two Nobis has it.
//!
//! It is a socket in a folder that only this account can enter, in memory where the system has such a place and never in
//! the home folder: that may lie on a drive that several machines share, and a socket there leads nowhere. Who comes in
//! is this account again, by the kernel's word. The relay looks at the door the same way (`linux.rs`).
//!
//! An account has one door. Whoever holds the lock beside it has it, and the newest Nobi gets it: the one before is
//! told, says so to its own end, and goes.

use std::fs::{DirBuilder, File, OpenOptions, Permissions};
use std::io::{Error, ErrorKind, Result, Write};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt, PermissionsExt};
use std::os::unix::io::AsRawFd;
use std::os::unix::net::UnixListener;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

/// How long the one before gets to go.
const GOES_WITHIN: Duration = Duration::from_secs(2);
/// What it is told, in the form of any line a relay says.
pub const OVER: &str = r#"{"hook_event_name":"NobiOver"}"#;

/// A place for the door.
pub struct Way {
    pub path: PathBuf,
    /// Its folder is the system's to make, or ours.
    makes: bool,
}

/// Where the door may be, in the order both sides look. By the account's number and not by its name or home: a static
/// program can't ask about accounts that come from a directory service.
pub fn ways() -> Vec<Way> {
    // The tests' own, in a debug build. What is released doesn't know the variable.
    #[cfg(debug_assertions)]
    if let Some(path) = std::env::var_os("NOBI_FAR_DOOR") {
        return vec![Way { path: path.into(), makes: true }];
    }
    let me = me();
    vec![
        Way { path: format!("/run/user/{me}/nobi.sock").into(), makes: false },
        Way { path: format!("/tmp/nobi-{me}/far.sock").into(), makes: true },
    ]
}

pub fn me() -> libc::uid_t {
    unsafe { libc::getuid() }
}

/// An open door. Dropped, it is gone.
pub struct Door {
    pub listener: UnixListener,
    path: PathBuf,
    /// The very socket we made: its device and number.
    made: (u64, u64),
    /// Held for as long as this is there.
    _lock: File,
}

impl Door {
    /// Opens the door in the first place that will do.
    pub fn open() -> std::result::Result<Door, i32> {
        for way in ways() {
            match Door::open_at(&way.path, way.makes, GOES_WITHIN) {
                Ok(door) => return Ok(door),
                Err(err) if err.kind() == ErrorKind::WouldBlock => return Err(super::TAKEN),
                Err(_) => {}
            }
        }
        Err(super::NO_DOOR)
    }

    pub fn open_at(path: &Path, makes: bool, within: Duration) -> Result<Door> {
        own_folder(path.parent().unwrap_or(Path::new("/")), makes)?;
        let lock = lock(path, within)?;
        // Made beside it and put in its place: a relay finds the old door or the new one, whole.
        let fresh = with_end(path, &std::process::id().to_string());
        let _ = std::fs::remove_file(&fresh);
        let listener = UnixListener::bind(&fresh)?;
        let put = (|| {
            std::fs::set_permissions(&fresh, Permissions::from_mode(0o600))?;
            listener.set_nonblocking(true)?;
            let meta = std::fs::symlink_metadata(&fresh)?;
            std::fs::rename(&fresh, path)?;
            Ok((meta.dev(), meta.ino()))
        })();
        match put {
            Ok(made) => Ok(Door { listener, path: path.to_path_buf(), made, _lock: lock }),
            Err(err) => {
                let _ = std::fs::remove_file(&fresh);
                Err(err)
            }
        }
    }

    /// Whether what stands there is still what we made.
    pub fn is_ours(&self) -> bool {
        std::fs::symlink_metadata(&self.path).is_ok_and(|meta| (meta.dev(), meta.ino()) == self.made)
    }
}

impl Drop for Door {
    fn drop(&mut self) {
        if self.is_ours() {
            let _ = std::fs::remove_file(&self.path);
        }
    }
}

fn with_end(path: &Path, end: &str) -> PathBuf {
    let mut name = path.as_os_str().to_os_string();
    name.push(".");
    name.push(end);
    name.into()
}

/// The folder belongs to this account, and nobody else can enter it. Anybody may have made one of that name in `/tmp`.
fn own_folder(folder: &Path, makes: bool) -> Result<()> {
    if makes {
        match DirBuilder::new().mode(0o700).create(folder) {
            Err(err) if err.kind() != ErrorKind::AlreadyExists => return Err(err),
            _ => {}
        }
    }
    let meta = std::fs::symlink_metadata(folder)?;
    if !meta.is_dir() || meta.uid() != me() {
        return Err(Error::new(ErrorKind::PermissionDenied, "the folder of the door isn't ours"));
    }
    if meta.mode() & 0o077 != 0 {
        std::fs::set_permissions(folder, Permissions::from_mode(0o700))?;
    }
    Ok(())
}

/// The lock beside the door. It is let go of by ending, and so after the one before has tidied up. `WouldBlock` if it
/// hasn't gone in time.
fn lock(path: &Path, within: Duration) -> Result<File> {
    let file = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .mode(0o600)
        .custom_flags(libc::O_NOFOLLOW)
        .open(with_end(path, "lock"))?;
    let began = Instant::now();
    let mut told = false;
    while unsafe { libc::flock(file.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) } != 0 {
        let err = Error::last_os_error();
        if !matches!(err.kind(), ErrorKind::WouldBlock | ErrorKind::Interrupted) || began.elapsed() >= within {
            return Err(err);
        }
        // Somebody who has only just got the lock has no door yet.
        told = told || tell(path);
        std::thread::sleep(Duration::from_millis(20));
    }
    Ok(file)
}

fn tell(path: &Path) -> bool {
    let Some(mut there) = crate::linux::connect_at(path, me(), me()) else { return false };
    there.write_all(format!("{OVER}\n").as_bytes()).is_ok()
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::io::Read;

    /// A folder for a door of the test's own, short enough for a socket, and gone with it.
    pub struct Somewhere(pub PathBuf);

    impl Somewhere {
        pub fn new(tag: &str) -> Self {
            let folder = std::env::temp_dir().join(format!("nobi-d{}-{tag}", std::process::id()));
            let _ = std::fs::remove_dir_all(&folder);
            Self(folder)
        }

        pub fn door(&self) -> PathBuf {
            self.0.join("far.sock")
        }
    }

    impl Drop for Somewhere {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn mode(path: &Path) -> u32 {
        std::fs::symlink_metadata(path).unwrap().mode() & 0o777
    }

    #[test]
    fn the_door_is_private_and_goes_with_whoever_opened_it() {
        let place = Somewhere::new("own");
        let door = Door::open_at(&place.door(), true, Duration::ZERO).unwrap();
        assert_eq!((mode(&place.0), mode(&place.door())), (0o700, 0o600));
        assert!(door.is_ours() && crate::linux::connect_at(&place.door(), me(), me()).is_some());
        let left: Vec<_> = std::fs::read_dir(&place.0).unwrap().flatten().map(|it| it.file_name()).collect();
        assert_eq!(left.len(), 2, "the door and its lock: {left:?}");
        drop(door);
        assert!(std::fs::symlink_metadata(place.door()).is_err());
        // One that outlived its process is no hindrance, and a door that isn't ours is left alone.
        drop(UnixListener::bind(place.door()).unwrap());
        let door = Door::open_at(&place.door(), true, Duration::ZERO).unwrap();
        std::fs::remove_file(place.door()).unwrap();
        std::fs::write(place.door(), "somebody else's").unwrap();
        assert!(!door.is_ours());
        drop(door);
        assert!(place.door().is_file());
    }

    #[test]
    fn a_folder_others_can_enter_is_closed_and_one_that_is_no_folder_of_ours_refused() {
        let place = Somewhere::new("dir");
        std::fs::create_dir(&place.0).unwrap();
        std::fs::set_permissions(&place.0, Permissions::from_mode(0o777)).unwrap();
        drop(Door::open_at(&place.door(), true, Duration::ZERO).unwrap());
        assert_eq!(mode(&place.0), 0o700);
        // A link somebody left in /tmp, to a folder that is ours.
        let link = Somewhere::new("link");
        std::os::unix::fs::symlink(&place.0, &link.0).unwrap();
        assert_eq!(
            Door::open_at(&link.door(), true, Duration::ZERO).err().unwrap().kind(),
            ErrorKind::PermissionDenied
        );
        std::fs::remove_file(&link.0).unwrap();
        // The system's own folder isn't made where there is none.
        assert_eq!(Door::open_at(&link.door(), false, Duration::ZERO).err().unwrap().kind(), ErrorKind::NotFound);
    }

    #[test]
    fn the_newest_gets_the_door_and_the_one_before_is_told() {
        let place = Somewhere::new("two");
        let first = Door::open_at(&place.door(), true, Duration::ZERO).unwrap();
        // One that doesn't hear keeps it, and the newcomer doesn't wait for ever.
        assert_eq!(
            Door::open_at(&place.door(), true, Duration::from_millis(60)).err().unwrap().kind(),
            ErrorKind::WouldBlock
        );
        let path = place.door();
        let second = std::thread::spawn(move || Door::open_at(&path, true, Duration::from_secs(5)).unwrap());
        // What the first hears: the line of the one that gave up, and of the one that is there now.
        let mut heard = Vec::new();
        while heard.len() < 2 {
            match first.listener.accept() {
                Ok((mut relay, _)) => {
                    let mut line = String::new();
                    relay.read_to_string(&mut line).unwrap();
                    heard.push(line);
                }
                Err(_) => std::thread::sleep(Duration::from_millis(5)),
            }
        }
        assert!(heard.iter().all(|line| line.trim_end() == OVER), "{heard:?}");
        drop(first);
        let second = second.join().unwrap();
        assert!(second.is_ours() && crate::linux::connect_at(&place.door(), me(), me()).is_some());
    }

    #[test]
    fn both_sides_look_in_the_same_places() {
        let ways = ways();
        assert!(ways.len() == 2 && ways.iter().all(|way| way.path.as_os_str().len() < 60));
        let me = me().to_string();
        assert!(ways.iter().all(|way| way.path.to_string_lossy().contains(&me)), "an account's own");
        assert!(!ways[0].makes && ways[1].makes);
    }
}
