//! What Codex writes down for itself while it runs for Nobi: in a folder of Nobi's that goes when Codex has ended, and
//! not in the user's own, beside what it knows of their work.
//!
//! It is a handful of databases. One of them is its log, and an older Codex (0.160) puts every word of a talk in there.
//! They can't simply be new each time: a Codex that finds none reads through all the sessions the user ever had, 7
//! seconds for 300 MB of them. So it makes them once, with an empty home, and each start gets a copy of those.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, OnceLock, PoisonError};

use super::codex::Server;
use super::own::{self, Codex, Stamp};
use super::{fetch, Why};
use crate::{log, settings};

fn folder() -> PathBuf {
    settings::local_dir().join("codex-notes")
}

/// What the names in there begin with that are this Nobi's.
fn mine() -> &'static str {
    static MINE: OnceLock<String> = OnceLock::new();
    MINE.get_or_init(|| {
        let mut some = [0u8; 4];
        let _ = getrandom::fill(&mut some);
        format!("{:08x}-", u32::from_le_bytes(some))
    })
}

/// A folder for one start of Codex. It goes with this.
#[derive(Debug)]
pub struct Notes(PathBuf);

impl Notes {
    /// With nothing in it.
    fn empty() -> Result<Notes, Why> {
        static COUNT: AtomicU32 = AtomicU32::new(0);
        let at = folder().join(format!("{}{}", mine(), COUNT.fetch_add(1, Ordering::Relaxed)));
        settings::private_dir(&at).map_err(own::cant)?;
        Ok(Notes(at))
    }

    /// For a start of `codex` in the empty folder `nowhere`. `sessions`: it would look for the user's.
    pub fn of(codex: &Codex, sessions: bool, nowhere: &Path) -> Result<Notes, Why> {
        let notes = Notes::empty()?;
        // One so old that it can't make them this way has none to fill either.
        let first = if sessions { first(&codex.program, nowhere) } else { None };
        match first.map(|from| copy(&from, &notes.0)) {
            Some(Err(_)) => Notes::empty(),
            _ => Ok(notes),
        }
    }

    pub fn folder(&self) -> &Path {
        &self.0
    }
}

impl Drop for Notes {
    fn drop(&mut self) {
        // On Windows a file may still be open for a moment after the program has ended. Nobody waits for that.
        if std::fs::remove_dir_all(&self.0).is_err() && cfg!(windows) {
            let at = std::mem::take(&mut self.0);
            std::thread::spawn(move || fetch::away(&at));
        }
    }
}

fn copy(from: &Path, to: &Path) -> std::io::Result<()> {
    for one in std::fs::read_dir(from)? {
        let one = one?;
        std::fs::copy(one.path(), to.join(one.file_name()))?;
    }
    Ok(())
}

/// The databases as `program` makes them for somebody without any session, once while Nobi runs; nothing if it can't.
///
/// It takes half a second. A program that has just come takes longer to start, and then a talk may wait here for a
/// typed answer, or the other way round: but only for what its own start would have to wait for as well. That it
/// can't is kept, too: one that hangs would else hold up everybody anew, one after the other.
fn first(program: &Path, nowhere: &Path) -> Option<PathBuf> {
    static MADE: Mutex<Vec<(Option<Stamp>, Option<Notes>)>> = Mutex::new(Vec::new());
    let mut made = MADE.lock().unwrap_or_else(PoisonError::into_inner);
    let stamp = own::stamp(program);
    let known = made.iter().find(|(one, there)| *one == stamp && there.as_ref().is_none_or(|there| there.0.is_dir()));
    if let Some((_, there)) = known {
        return there.as_ref().map(|there| there.0.clone());
    }
    let there = make(program, nowhere)
        .inspect_err(|why| log::line(format!("live: Codex made no databases: {}", why.in_a_line())))
        .ok();
    let at = there.as_ref().map(|there| there.0.clone());
    made.push((stamp, there));
    at
}

/// It has them ready before it answers for the first time, even if it is ended that moment (0.160, 0.180).
fn make(program: &Path, nowhere: &Path) -> Result<Notes, Why> {
    let home = Notes::empty()?;
    let server = Server::start(&Codex { program: program.into(), home: Some(home.0.clone()) }, nowhere)?;
    let notes = server.keep_notes();
    server.end();
    notes.ok_or_else(|| Why::new("codex-gone", "no folder for its notes"))
}

/// Nobi starts: away with what one has left there that was ended in the middle.
pub fn tidy() {
    clear(&folder(), |name| !name.starts_with(mine()));
}

/// Nobi ends: away with what is its own.
pub fn finish() {
    clear(&folder(), |name| name.starts_with(mine()));
    // Only if nothing else is in it.
    let _ = std::fs::remove_dir(folder());
}

fn clear(folder: &Path, which: impl Fn(&str) -> bool) {
    if !fetch::is_no_link(folder) {
        return;
    }
    for one in std::fs::read_dir(folder).into_iter().flatten().flatten() {
        if which(&one.file_name().to_string_lossy()) {
            fetch::clear(&one.path());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_codex_notes_down_goes_with_it_and_what_was_left_goes_at_the_next_start() {
        let at = std::env::temp_dir().join(format!("nobi-notes-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&at);
        let lay = |name: &str| {
            std::fs::create_dir_all(at.join(name)).unwrap();
            std::fs::write(at.join(name).join("logs_2.sqlite"), "what was said").unwrap();
        };
        let (ours, left) = (format!("{}7", mine()), "0a0b0c0d-7");
        lay(&ours);
        lay(left);
        clear(&at, |name| !name.starts_with(mine()));
        assert_eq!(
            (at.join(&ours).exists(), at.join(left).exists()),
            (true, false),
            "one of this Nobi's may be in use"
        );
        drop(Notes(at.join(&ours)));
        assert!(!at.join(&ours).exists());
        // One that has gone already is no trouble.
        drop(Notes(at.join(&ours)));
        std::fs::remove_dir_all(&at).unwrap();
        clear(&at, |_| true);
    }

    #[cfg(unix)]
    #[test]
    fn only_the_user_can_look_into_it_while_it_is_there() {
        use std::os::unix::fs::PermissionsExt as _;
        let notes = Notes::empty().unwrap();
        let mode = |at: &Path| at.metadata().unwrap().permissions().mode() & 0o777;
        assert_eq!((mode(notes.folder()), mode(&folder())), (0o700, 0o700));
        let at = notes.folder().to_path_buf();
        assert_ne!(at, Notes::empty().unwrap().0, "each start has its own");
        drop(notes);
        assert!(!at.exists());
    }

    /// A stand-in for Codex that makes a database where it is told to, and says how it was started.
    #[cfg(unix)]
    #[test]
    fn databases_are_made_once_with_an_empty_home_and_each_start_has_a_copy() {
        let at = std::env::temp_dir().join(format!("nobi-notes-first-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&at);
        std::fs::create_dir_all(&at).unwrap();
        // `sh app-server -c …` runs the file of that name. A program of its own, or another test's would do.
        std::os::unix::fs::symlink("/bin/sh", at.join("codex")).unwrap();
        let script = r#"echo "home:$(ls "$CODEX_HOME")" > "$CODEX_SQLITE_HOME/state"; echo x >> starts
read -r line; echo '{"id":1,"result":{"userAgent":"nobi/0.160.0 (x)"}}'; while read -r line; do :; done"#;
        std::fs::write(at.join("app-server"), script).unwrap();
        let codex = Codex { program: at.join("codex"), home: None };
        let (one, two) = (Notes::of(&codex, true, &at).unwrap(), Notes::of(&codex, true, &at).unwrap());
        for notes in [&one, &two] {
            assert_eq!(std::fs::read_to_string(notes.0.join("state")).unwrap(), "home:\n", "nothing of the user's");
        }
        assert_ne!(one.0, two.0);
        assert_eq!(std::fs::read_to_string(at.join("starts")).unwrap(), "x\n", "once");
        // Where it looks for no sessions it needs none.
        assert_eq!(Notes::of(&codex, false, &at).unwrap().0.read_dir().unwrap().count(), 0);
        // An old one, without the words for it, answers all the same, and isn't asked for them each time.
        let old = "echo x >> tries; echo \"error: unrecognized subcommand 'app-server'\" >&2; exit 2";
        std::fs::write(at.join("app-server"), old).unwrap();
        std::os::unix::fs::symlink("/bin/sh", at.join("codex-old")).unwrap();
        let old = Codex { program: at.join("codex-old"), home: None };
        for _ in 0..2 {
            assert_eq!(Notes::of(&old, true, &at).unwrap().0.read_dir().unwrap().count(), 0);
        }
        assert_eq!(std::fs::read_to_string(at.join("tries")).unwrap(), "x\n", "once");
        std::fs::remove_dir_all(&at).unwrap();
    }
}
