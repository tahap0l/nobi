//! What comes after an agent's turn: the commit, the pull request, its checks, and tidying up. It stands on the session's
//! page as four stations, and each of them is a press of the user's.
//!
//! Nothing of it happens by itself, and what happens is what was shown: the files, the branch, the message, the commits,
//! the place they go to. git and gh are the user's own programs, started with fixed arguments and no shell in between, and
//! a repository gets to run nothing that a session has had its hands on (`finish/orders.rs`). Nothing is ever forced,
//! nobody's hooks are passed over in silence, and no branch is pushed that everybody works on.

mod commit;
mod orders;

use serde::Serialize;

use crate::worktrees::git::Trouble;
use orders::Go;

/// Why a step wasn't done: a word the page has a sentence for (`fin.w.…` in src/i18n/island.ts), and what goes with it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Sorry {
    pub why: &'static str,
    /// What git, gh or a hook said, the end of it.
    pub said: String,
    /// Files, or hooks, that it is about.
    pub names: Vec<String>,
    /// Files those take their orders from, which a session has written.
    pub changed: Vec<String>,
}

impl Sorry {
    fn word(why: &'static str) -> Self {
        Self { why, ..Self::default() }
    }

    fn orders(go: Go) -> Self {
        let Go::No { what, changed } = go else { return Self::word("git") };
        Self { names: what, changed, ..Self::word("orders") }
    }
}

impl From<Trouble> for Sorry {
    fn from(trouble: Trouble) -> Self {
        match trouble {
            Trouble::NoGit => Self::word("nogit"),
            Trouble::Slow => Self::word("late"),
            Trouble::Said(said) => Self { said: crate::redact::redact(&said), ..Self::word("git") },
        }
    }
}

#[cfg(test)]
mod tests;
