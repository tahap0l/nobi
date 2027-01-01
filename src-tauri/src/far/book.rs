//! The machines the user has picked (`far.json`), as far as this computer has to know them: what each is called, which
//! container it is, whether it is switched on, and which of its agents are connected. No address, no account, no key:
//! those are the business of the user's ssh.
//!
//! It is no setting, and isn't exported: on another computer the same name may be another machine.

use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};

use super::child::Why;
use super::machine::{Kind, Machine};
use crate::{log, settings};

const FILE: &str = "far.json";
/// Machines at once: each that is switched on has a program of its own running.
pub const MOST: usize = 16;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    kind: Kind,
    name: String,
    /// A container's number, and the account to use there.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub user: Option<String>,
    pub on: bool,
    /// The version of the relay there, as far as anybody has looked. Without one nobody is called.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub relay: Option<String>,
    /// Its agents that are connected, by their names in Settings.
    #[serde(default)]
    pub agents: Vec<String>,
    /// It refused on this day, for this reason: it isn't called again on that day unless the user says so.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    refused: Option<(String, Why)>,
}

impl Entry {
    pub fn new(machine: &Machine) -> Self {
        Self {
            kind: machine.kind,
            name: machine.name.clone(),
            id: None,
            user: None,
            on: true,
            relay: None,
            agents: Vec::new(),
            refused: None,
        }
    }

    /// None: somebody has written something else in there.
    pub fn machine(&self) -> Option<Machine> {
        Machine::new(self.kind, &self.name)
    }

    /// Whether it is to be called.
    pub fn is_wanted(&self) -> bool {
        self.on && self.relay.is_some() && !self.agents.is_empty()
    }

    pub fn refused_on(&self, day: &str) -> Option<Why> {
        self.refused.as_ref().filter(|(on, _)| on == day).map(|(_, why)| *why)
    }
}

pub struct Book {
    file: Option<PathBuf>,
    all: Vec<Entry>,
}

static BOOK: LazyLock<Mutex<Book>> = LazyLock::new(|| {
    // Tests have no folder of their own here.
    let file = (!cfg!(test)).then(|| settings::local_dir().join(FILE));
    let all = file.as_deref().map(read).unwrap_or_default();
    Mutex::new(Book { file, all })
});

pub fn book() -> MutexGuard<'static, Book> {
    BOOK.lock().unwrap_or_else(PoisonError::into_inner)
}

fn read(file: &Path) -> Vec<Entry> {
    let bytes = crate::sys::read_at_most(file, 1 << 20).unwrap_or_default();
    let all: Vec<Entry> = serde_json::from_slice(&bytes).unwrap_or_default();
    let mut known = Vec::new();
    for entry in all.into_iter().filter(|entry| entry.machine().is_some()) {
        if known.len() < MOST && !known.iter().any(|one: &Entry| one.machine() == entry.machine()) {
            known.push(entry);
        }
    }
    known
}

/// This day, as the user's clock has it.
pub fn today() -> String {
    let now = crate::sys::local_time();
    format!("{:04}-{:02}-{:02}", now.year, now.month, now.day)
}

impl Book {
    pub fn all(&self) -> &[Entry] {
        &self.all
    }

    pub fn of(&self, machine: &Machine) -> Option<&Entry> {
        self.all.iter().find(|entry| entry.machine().as_ref() == Some(machine))
    }

    /// Changes what is written of a machine. False: it isn't one of the user's.
    pub fn change(&mut self, machine: &Machine, change: impl FnOnce(&mut Entry)) -> bool {
        let Some(entry) = self.all.iter_mut().find(|entry| entry.machine().as_ref() == Some(machine)) else {
            return false;
        };
        let was = entry.clone();
        change(entry);
        if *entry != was {
            self.save();
        }
        true
    }

    /// The user picks it. False: there is no place for another.
    pub fn add(&mut self, entry: Entry) -> bool {
        if self.all.len() >= MOST {
            return false;
        }
        self.all.push(entry);
        self.save();
        true
    }

    pub fn forget(&mut self, machine: &Machine) {
        self.all.retain(|entry| entry.machine().as_ref() != Some(machine));
        self.save();
    }

    /// It has refused, today; or, with None, the user wants it tried again.
    pub fn refuses(&mut self, machine: &Machine, why: Option<Why>) {
        self.change(machine, |entry| entry.refused = why.map(|why| (today(), why)));
    }

    fn save(&self) {
        let Some(file) = &self.file else { return };
        let bytes = serde_json::to_vec(&self.all).unwrap_or_default();
        if let Err(err) = settings::replace_private(file, &bytes) {
            log::line(format!("{FILE} could not be written: {err}"));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn machine(name: &str) -> Machine {
        Machine::new(Kind::Ssh, name).unwrap()
    }

    fn folder(tag: &str) -> PathBuf {
        std::env::temp_dir().join(format!("nobi-far-{tag}-{}", std::process::id()))
    }

    #[test]
    fn what_is_written_is_read_again_and_is_the_user_s_alone() {
        let folder = folder("book");
        let file = folder.join(FILE);
        let mut book = Book { file: Some(file.clone()), all: Vec::new() };
        assert!(book.add(Entry::new(&machine("prod"))));
        book.change(&machine("prod"), |entry| {
            (entry.relay, entry.agents) = (Some("4.9.1".into()), vec!["claude".into()]);
        });
        book.refuses(&machine("prod"), Some(Why::Refused));
        let again = read(&file);
        assert_eq!(again, book.all);
        assert!(again[0].is_wanted());
        assert_eq!(again[0].refused_on(&today()), Some(Why::Refused));
        assert_eq!(again[0].refused_on("2026-01-01"), None, "another day is another try");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(&file).unwrap().permissions().mode() & 0o777, 0o600);
        }
        assert!(!book.change(&machine("other"), |_| unreachable!()));
        book.refuses(&machine("prod"), None);
        assert_eq!(read(&file)[0].refused_on(&today()), None);
        book.forget(&machine("prod"));
        assert!(read(&file).is_empty());
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn a_name_that_is_none_isn_t_called_whoever_wrote_it_there() {
        let folder = folder("names");
        std::fs::create_dir_all(&folder).unwrap();
        let file = folder.join(FILE);
        let one = |name: &str| format!(r#"{{"kind":"ssh","name":"{name}","on":true,"relay":"1","agents":["claude"]}}"#);
        let many: Vec<String> = (0..40).map(|n| one(&format!("m{n}"))).collect();
        for (text, names) in [
            (format!("[{},{},{}]", one("prod"), one("-oProxyCommand=x"), one("prod")), 1),
            (format!("[{}]", many.join(",")), MOST),
            ("{".into(), 0),
            (r#"[{"kind":"telnet","name":"x","on":true}]"#.into(), 0),
        ] {
            std::fs::write(&file, &text).unwrap();
            assert_eq!(read(&file).len(), names, "{text:.60}");
        }
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn nobody_is_called_before_there_is_somebody_to_hear() {
        let mut entry = Entry::new(&machine("prod"));
        assert!(!entry.is_wanted(), "only picked");
        entry.relay = Some("4.9.1".into());
        assert!(!entry.is_wanted(), "no agent is connected");
        entry.agents.push("codex".into());
        assert!(entry.is_wanted());
        entry.on = false;
        assert!(!entry.is_wanted());
    }
}
