//! A machine that isn't this computer, and what its things are called here.
//!
//! A folder there is no folder of ours, and a session there may well have the number of one of ours. So neither goes by
//! its own name here: `/srv/shop` on `prod` is `ssh://prod/srv/shop`, and the session `s-1` there is `ssh://prod#s-1`.
//! Whatever is handed such a name by mistake finds nothing under it on this computer, and whoever gives the names is
//! Nobi: nothing that comes in by this computer's own way may bring one (`is_far`).

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    /// One the user's own `ssh` leads to.
    Ssh,
    /// A container of this computer's engine.
    Docker,
}

impl Kind {
    const ALL: [Kind; 2] = [Kind::Ssh, Kind::Docker];

    pub fn word(self) -> &'static str {
        match self {
            Kind::Ssh => "ssh",
            Kind::Docker => "docker",
        }
    }
}

/// `name`: the one the user has given it in `~/.ssh/config`, or a container's.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct Machine {
    pub kind: Kind,
    pub name: String,
}

/// Longest name of a machine, in bytes: containers of a project are called after all of it.
const MOST_NAME: usize = 128;

/// Whether this can be the name of a machine. Nothing in one means anything to a shell, and none can pass for an option.
pub fn is_name(text: &str) -> bool {
    let plain = |b: u8| b.is_ascii_alphanumeric() || b"._-".contains(&b);
    text.len() <= MOST_NAME && text.starts_with(|first: char| first.is_ascii_alphanumeric()) && text.bytes().all(plain)
}

impl Machine {
    /// None for a name that isn't one.
    pub fn new(kind: Kind, name: &str) -> Option<Self> {
        is_name(name).then(|| Self { kind, name: name.to_string() })
    }

    /// `ssh://prod`.
    fn mark(&self) -> String {
        format!("{}://{}", self.kind.word(), self.name)
    }

    /// What the folder or file `path` there is called here; it begins with a slash.
    pub fn place(&self, path: &str) -> String {
        format!("{}{path}", self.mark())
    }

    /// What the session `id` there is called here.
    pub fn session(&self, id: &str) -> String {
        format!("{}#{id}", self.mark())
    }

    /// Whose folder or session goes by this name; None for one of this computer's.
    pub fn of(text: &str) -> Option<Self> {
        let (kind, rest) =
            Kind::ALL.iter().find_map(|kind| Some((*kind, text.strip_prefix(kind.word())?.strip_prefix("://")?)))?;
        let end = rest.find(['/', '#']).unwrap_or(rest.len());
        Self::new(kind, &rest[..end])
    }
}

/// Whether a session or a folder goes by a name that only Nobi gives, whoever's it may be. What comes in by this
/// computer's own way is refused with one, however it is written: a program here is no machine.
pub fn is_far(text: &str) -> bool {
    let begins = |word: &str| {
        let bytes = text.trim_start().as_bytes();
        bytes.get(..word.len()).is_some_and(|start| start.eq_ignore_ascii_case(word.as_bytes()))
            && bytes[word.len()..].starts_with(b":")
    };
    Kind::ALL.iter().any(|kind| begins(kind.word()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_is_there_has_a_name_of_its_own_here() {
        let prod = Machine::new(Kind::Ssh, "prod").unwrap();
        assert_eq!(prod.place("/srv/shop"), "ssh://prod/srv/shop");
        assert_eq!(prod.session("s-1"), "ssh://prod#s-1");
        let web = Machine::new(Kind::Docker, "shop-web_1").unwrap();
        assert_eq!(web.place("/w"), "docker://shop-web_1/w");
        // And back again.
        for (text, machine) in [
            ("ssh://prod/srv/shop", Some(&prod)),
            ("ssh://prod#s-1", Some(&prod)),
            ("ssh://prod#a/b#c", Some(&prod)),
            ("docker://shop-web_1#x", Some(&web)),
            ("/srv/shop", None),
            ("ssh://", None),
            ("ssh://-oProxyCommand=x/", None),
            ("s-1", None),
        ] {
            assert_eq!(Machine::of(text).as_ref(), machine, "{text}");
        }
    }

    #[test]
    fn a_name_means_nothing_to_a_shell_and_is_no_option() {
        for name in ["prod", "10.0.0.7", "shop_web-1", "a", "9"] {
            assert!(is_name(name), "{name}");
        }
        let long = "a".repeat(129);
        for name in [
            "",
            "-oProxyCommand=touch x",
            ".prod",
            "prod web",
            "prod;ls",
            "$(ls)",
            "user@prod",
            "*.example.com",
            "prod\n",
            "prod/x",
            "prod#x",
            "pröd",
            long.as_str(),
        ] {
            assert!(!is_name(name) && Machine::new(Kind::Ssh, name).is_none(), "{name:?}");
        }
    }

    #[test]
    fn nothing_of_this_computer_goes_by_such_a_name() {
        for text in ["ssh://prod#s-1", "docker://web/w", "SSH://prod/x", " ssh://prod", "ssh:prod", "Docker://"] {
            assert!(is_far(text), "{text:?}");
        }
        for text in ["", "/home/ada/ssh://x", "C:\\shop", "s-1", "sshd", "ssh", "dockerfile", "aider:/w/ssh:"] {
            assert!(!is_far(text), "{text:?}");
        }
    }
}
