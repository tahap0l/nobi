//! Which Codex a talk goes through, where its sign-in lies, and how each is started that Nobi starts for itself.
//!
//! The user's own comes first, with the sign-in it has. Only when that is one with a key, by which it costs in another
//! way, does Nobi's talk get a sign-in of its own, in a folder of Nobi's. Where there is no Codex, or one that can't
//! start, there may be the one that Nobi has fetched (fetch.rs).

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Mutex, PoisonError};
use std::time::SystemTime;

use super::notes::Notes;
use super::{fetch, Why};
use crate::{found, settings, sys};

/// Nobi may have been started from an agent's terminal: what tells its programs so is not for this one. And a
/// key that lies about in there isn't the sign-in the user is asked for: it would cost by itself.
const NOT_FOR_IT: [&str; 6] = [
    "CLAUDECODE",
    "CLAUDE_CODE_ENTRYPOINT",
    "CLAUDE_CODE_CHILD_SESSION",
    "CLAUDE_CODE_SESSION_ID",
    "OPENAI_API_KEY",
    "CODEX_API_KEY",
];

/// A Codex as Nobi starts it.
#[derive(Clone, Debug, PartialEq)]
pub struct Codex {
    pub program: PathBuf,
    /// Where its sign-in lies. None: where Codex itself keeps it, in the user's own folder.
    pub home: Option<PathBuf>,
}

impl Codex {
    /// Ready to do `what` ("app-server", "exec", "login status") for Nobi, in the empty folder `nowhere`. No Codex is
    /// started for Nobi in any other way. What it writes down for itself goes with the second one, which is to be kept
    /// for as long as it runs.
    pub fn command(&self, what: &[&str], nowhere: &Path) -> Result<(Command, Notes), Why> {
        // To say who is signed in it opens none of them.
        let notes = Notes::of(self, self.home.is_none() && what[0] != "login", nowhere)?;
        let mut command = sys::command(&self.program);
        command.current_dir(nowhere);
        command.env("PATH", found::path_for(&self.program)).env("CODEX_SQLITE_HOME", notes.folder());
        if let Some(home) = &self.home {
            settings::private_dir(home).map_err(cant)?;
            command.env("CODEX_HOME", home);
        }
        for name in NOT_FOR_IT {
            command.env_remove(name);
        }
        // It tells its makers how it is used, and looks on GitHub for plugins at each start, unless told not to.
        command.args(what).args(["-c", "analytics.enabled=false", "-c", "features.plugins=false"]);
        // Who has given it a place for its databases in config.toml: that counts more than the environment, and less
        // than this.
        let mut place = OsString::from("sqlite_home=");
        place.push(notes.folder());
        command.arg("-c").arg(place);
        Ok((command, notes))
    }
}

pub fn cant(err: std::io::Error) -> Why {
    Why::new("codex-gone", err)
}

/// A program as it lies there: another once it was mended or renewed.
pub type Stamp = (PathBuf, Option<SystemTime>, u64);

pub fn stamp(program: &Path) -> Option<Stamp> {
    program.metadata().ok().map(|file| (program.into(), file.modified().ok(), file.len()))
}

/// The last one that didn't start.
static CANT_START: Mutex<Option<Stamp>> = Mutex::new(None);

/// It has ended before it could do anything. From now on it is as good as none.
pub fn cannot_start(program: &Path) {
    *CANT_START.lock().unwrap_or_else(PoisonError::into_inner) = stamp(program);
}

/// `program`, unless it is the one that `cant_start`, and still as it was then.
fn one_that_starts(program: Option<PathBuf>, cant_start: Option<&Stamp>) -> Option<PathBuf> {
    program.filter(|program| cant_start.is_none() || stamp(program).as_ref() != cant_start)
}

/// The name of the folder where a sign-in lies that is Nobi's own, beside the program that Nobi fetched.
pub const HOME: &str = "home";

fn home() -> PathBuf {
    settings::local_dir().join("codex").join(HOME)
}

/// Where Codex keeps the user's.
fn theirs() -> PathBuf {
    std::env::var_os("CODEX_HOME")
        .filter(|dir| !dir.is_empty())
        .map_or_else(|| sys::home().join(".codex"), PathBuf::from)
}

/// Those a talk may go through, the first one first. `to_sign_in`: somebody may still have to sign in there.
pub fn all(to_sign_in: bool) -> Vec<Codex> {
    let cant_start = CANT_START.lock().unwrap_or_else(PoisonError::into_inner).clone();
    let own = one_that_starts(found::program("codex"), cant_start.as_ref());
    of(own, fetch::program(), &theirs(), &home(), to_sign_in)
}

/// The same, one after the other, and looked up anew each time: if the user's own can't start, the one that Nobi has
/// fetched comes in its place.
pub fn each(to_sign_in: bool) -> impl Iterator<Item = Codex> {
    let mut had = Vec::new();
    std::iter::from_fn(move || {
        let next = all(to_sign_in).into_iter().find(|codex| !had.contains(codex))?;
        had.push(next.clone());
        Some(next)
    })
}

fn of(own: Option<PathBuf>, fetched: Option<PathBuf>, theirs: &Path, ours: &Path, to_sign_in: bool) -> Vec<Codex> {
    let is_own = own.is_some();
    let Some(program) = own.or(fetched) else { return Vec::new() };
    let mut all = Vec::new();
    // The one that Nobi fetched makes no folder in the user's home, but uses the one that is there: the
    // extension for an editor and OpenAI's app keep their sign-in in it, too.
    if is_own || theirs.is_dir() {
        all.push(Codex { program: program.clone(), home: None });
    }
    if to_sign_in || ours.is_dir() || all.is_empty() {
        all.push(Codex { program, home: Some(ours.into()) });
    }
    all
}

/// The one that answers questions (mind.rs): the first that somebody is signed in to.
pub fn for_answers() -> Option<Codex> {
    // Only whether there is a sign-in: what stands in it is Codex's.
    let signed_in = |codex: &&Codex| codex.home.clone().unwrap_or_else(theirs).join("auth.json").is_file();
    let all = all(false);
    let one = all.iter().find(signed_in).or(all.first()).cloned();
    // One that is too old to be started for a talk may answer still.
    one.or_else(|| found::program("codex").map(|program| Codex { program, home: None }))
}

/// Whether there is a sign-in that is Nobi's own, whoever takes the calls.
pub fn is_signed_in() -> bool {
    home().join("auth.json").is_file()
}

/// Away with the sign-in that is Nobi's own.
pub fn forget() -> std::io::Result<()> {
    fetch::away(&home())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_users_own_comes_first_and_nothing_new_appears_in_their_home() {
        let at = std::env::temp_dir().join(format!("nobi-own-{}", std::process::id()));
        let (theirs, ours) = (at.join(".codex"), at.join("ours"));
        let _ = std::fs::remove_dir_all(&at);
        std::fs::create_dir_all(&at).unwrap();
        let (own, fetched) = (Some(PathBuf::from("/own")), Some(PathBuf::from("/fetched")));
        let all = |own: &Option<PathBuf>, fetched: &Option<PathBuf>, to_sign_in| -> Vec<(String, bool)> {
            let all = of(own.clone(), fetched.clone(), &theirs, &ours, to_sign_in).into_iter();
            all.map(|codex| (codex.program.display().to_string(), codex.home.is_some())).collect()
        };
        let is = |all: &[(&str, bool)]| all.iter().map(|(p, h)| (p.to_string(), *h)).collect::<Vec<_>>();
        assert_eq!(all(&None, &None, true), is(&[]));
        assert_eq!(all(&own, &fetched, false), is(&[("/own", false)]), "with the sign-in it has");
        // One that is signed in with a key keeps it: then there is a place of Nobi's own to sign in.
        assert_eq!(all(&own, &None, true), is(&[("/own", false), ("/own", true)]));
        assert_eq!(all(&None, &fetched, true), is(&[("/fetched", true)]), "it makes no ~/.codex");
        std::fs::create_dir_all(&theirs).unwrap();
        assert_eq!(all(&None, &fetched, false), is(&[("/fetched", false)]), "but uses one");
        std::fs::create_dir_all(&ours).unwrap();
        assert_eq!(all(&own, &None, false), is(&[("/own", false), ("/own", true)]), "somebody has signed in there");
        let _ = std::fs::remove_dir_all(&at);
    }

    #[test]
    fn whatever_codex_is_started_for_it_leaves_nothing_behind_and_asks_nobody_it_need_not() {
        let at = std::env::temp_dir().join(format!("nobi-own-command-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&at);
        let codex = Codex { program: "codex".into(), home: Some(at.join("home")) };
        for what in [&["app-server"][..], &["exec"], &["login", "status"]] {
            let (command, notes) = codex.command(what, &at).unwrap();
            let env = |name: &str| command.get_envs().find(|(one, _)| *one == name).map(|(_, value)| value);
            let folder = notes.folder().to_path_buf();
            assert_eq!(env("CODEX_SQLITE_HOME"), Some(Some(folder.as_os_str())), "{what:?}");
            assert_eq!(env("CODEX_HOME"), Some(Some(at.join("home").as_os_str())), "{what:?}");
            for name in ["OPENAI_API_KEY", "CODEX_API_KEY", "CLAUDECODE"] {
                assert_eq!(env(name), Some(None), "{what:?}: {name} is taken away");
            }
            let args: Vec<_> = command.get_args().map(|arg| arg.to_string_lossy()).collect();
            assert_eq!(args[..what.len()], *what);
            let place = format!("sqlite_home={}", folder.display());
            for set in ["features.plugins=false", "analytics.enabled=false", &place] {
                assert!(args.windows(2).any(|two| two == ["-c", set]), "{what:?}: {set}");
            }
            assert!(folder.is_dir() && folder.read_dir().unwrap().next().is_none());
            drop(notes);
            assert!(!folder.exists(), "{what:?}");
        }
        let _ = std::fs::remove_dir_all(&at);
    }

    /// Whoever starts a Codex beside `command` would leave out one of those.
    #[test]
    fn there_is_no_other_way_to_start_one() {
        let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
        let read = |file: &str| std::fs::read_to_string(src.join(file)).unwrap();
        let code = |file: &str| read(file).split("mod tests {").next().unwrap_or_default().to_string();
        let started = |file: &str| code(file).matches(".command(&[").count();
        assert_eq!((started("live/codex.rs"), started("mind.rs")), (1, 2), "a talk; an answer, and whether it could");
        for file in ["live.rs", "live/codex.rs", "live/signin.rs", "live/notes.rs", "live/fetch.rs", "mind.rs"] {
            for only_here in ["CODEX_HOME", "CODEX_SQLITE_HOME", "sqlite_home", "analytics.enabled"] {
                assert!(!code(file).contains(only_here), "{file}: {only_here}");
            }
        }
    }

    #[test]
    fn one_that_cant_start_is_as_good_as_none_until_it_is_another() {
        let at = std::env::temp_dir().join(format!("nobi-own-broken-{}", std::process::id()));
        std::fs::write(&at, "#!/bin/sh\nexit 1\n").unwrap();
        let broken = stamp(&at);
        let own = |cant_start: Option<&Stamp>| one_that_starts(Some(at.clone()), cant_start);
        assert_eq!((own(None), own(broken.as_ref())), (Some(at.clone()), None));
        std::fs::write(&at, "#!/bin/sh\necho mended\n").unwrap();
        assert_eq!(own(broken.as_ref()), Some(at.clone()));
        // Then it is the one that Nobi has fetched, if there is one, with the user's own sign-in.
        let (theirs, ours) = (std::env::temp_dir(), at.join("none"));
        let all = |fetched: Option<PathBuf>| of(own(stamp(&at).as_ref()), fetched, &theirs, &ours, true);
        let fetched = PathBuf::from("/fetched");
        assert_eq!(all(Some(fetched.clone()))[0], Codex { program: fetched, home: None });
        assert_eq!(all(None), [], "and one can be fetched");
        std::fs::remove_file(&at).unwrap();
    }

    /// Another program would stumble over the same mistake.
    #[cfg(unix)]
    #[test]
    fn what_the_user_has_set_wrong_is_not_the_programs_fault() {
        let at = std::env::temp_dir().join(format!("nobi-own-settings-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&at);
        std::fs::create_dir_all(&at).unwrap();
        let own = at.join("codex");
        std::os::unix::fs::symlink("/bin/sh", &own).unwrap();
        let script = r#"[ "$CODEX_HOME" ] || { echo 'config.toml:3: what is this' >&2; exit 1; }
read -r line; echo '{"id":1,"result":{"userAgent":"nobi/0.180.0 (x)"}}'; while read -r line; do :; done"#;
        std::fs::write(at.join("app-server"), script).unwrap();
        // Where the user has none set the sign-in lies in ~/.codex, and nothing is said of it.
        if std::env::var_os("CODEX_HOME").is_none() {
            let why =
                super::super::codex::Server::start(&Codex { program: own.clone(), home: None }, &at).err().unwrap();
            assert_eq!(why, Why::new("codex-gone", "config.toml:3: what is this"));
            let cant_start = CANT_START.lock().unwrap().clone();
            assert_eq!(one_that_starts(Some(own.clone()), cant_start.as_ref()), Some(own));
        }
        std::fs::remove_dir_all(&at).unwrap();
    }
}
