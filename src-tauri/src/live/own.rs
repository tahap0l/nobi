//! Which Codex a talk goes through, and where its sign-in lies.
//!
//! The user's own comes first, with the sign-in it has. Only when that is one with a key, by which it costs in another
//! way, does Nobi's talk get a sign-in of its own, in a folder of Nobi's. Where there is no Codex, there may be the one
//! that Nobi has fetched (fetch.rs).

use std::path::{Path, PathBuf};

use super::fetch;
use crate::{found, settings, sys};

/// A Codex as Nobi starts it.
#[derive(Clone, Debug, PartialEq)]
pub struct Codex {
    pub program: PathBuf,
    /// Where its sign-in lies. None: where Codex itself keeps it, in the user's own folder.
    pub home: Option<PathBuf>,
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
    of(found::program("codex"), fetch::program(), &theirs(), &home(), to_sign_in)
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
    all.iter().find(signed_in).or(all.first()).cloned()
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
}
