//! Which Codex a talk goes through, and where its sign-in lies.
//!
//! The user's own comes first, with the sign-in it has: nothing of it is changed. Only when that one is signed in
//! with a key, by which it costs in another way, does Nobi's talk get a sign-in of its own, in a folder of Nobi's.

use std::path::{Path, PathBuf};

use crate::{found, settings, sys};

/// A Codex as Nobi starts it.
#[derive(Clone, Debug, PartialEq)]
pub struct Codex {
    pub program: PathBuf,
    /// Where its sign-in lies. None: where Codex itself keeps it, in the user's own folder.
    pub home: Option<PathBuf>,
}

fn folder() -> PathBuf {
    settings::local_dir().join("codex")
}

/// Where a sign-in lies that is Nobi's own.
fn home() -> PathBuf {
    folder().join("home")
}

/// Where Codex keeps the user's.
fn theirs() -> PathBuf {
    std::env::var_os("CODEX_HOME")
        .filter(|dir| !dir.is_empty())
        .map_or_else(|| sys::home().join(".codex"), PathBuf::from)
}

/// Those a talk may go through, the first one first. `to_sign_in`: somebody may still have to sign in there.
pub fn all(to_sign_in: bool) -> Vec<Codex> {
    of(found::program("codex"), &home(), to_sign_in)
}

fn of(program: Option<PathBuf>, home: &Path, to_sign_in: bool) -> Vec<Codex> {
    let Some(program) = program else { return Vec::new() };
    let mut all = vec![Codex { program: program.clone(), home: None }];
    if to_sign_in || home.is_dir() {
        all.push(Codex { program, home: Some(home.into()) });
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
