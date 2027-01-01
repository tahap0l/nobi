//! The user's own `ssh`, and how Nobi starts it.
//!
//! Theirs stays theirs: their config, keys, agent, hosts on the way and known hosts. Nobi adds only what keeps the
//! connection to what it is for. Whatever a config may want besides (a command, a terminal, forwarded ports, the agent,
//! a local command) is not for this one, and nobody is asked anything: not for a password, which Nobi never sees, and not
//! whether a machine is the right one, which the user says to ssh itself, in a terminal.

use std::path::PathBuf;
use std::process::Command;

use super::child::{Ended, Why};
use super::machine::is_name;
use super::there::Order;

/// What a config may say otherwise. `ControlMaster=no`: where the user is signed in already, the line goes through that
/// connection, which is how a machine that wants a second factor can be reached; but it never becomes one that others
/// go through.
const OPTIONS: &[&str] = &[
    "BatchMode=yes",
    "ClearAllForwardings=yes",
    "Tunnel=no",
    "RemoteCommand=none",
    "RequestTTY=no",
    "ControlMaster=no",
    "PermitLocalCommand=no",
    "LogLevel=ERROR",
    "ConnectTimeout=15",
];
/// Options that only came with 8.7, and with which a config could keep the relay from being started or heard. An older
/// ssh would stop at them. Telling it to pass over what it doesn't know (`IgnoreUnknown`) would push aside what the
/// user's own config says there, and it would stop at that.
const SINCE_8_7: &[&str] = &["SessionType=default", "StdinNull=no", "ForkAfterAuthentication=no"];

pub struct Ssh {
    program: PathBuf,
    version: (u32, u32),
    /// Another config than the user's own: the tests'.
    config: Option<PathBuf>,
}

/// The version in what `ssh -V` says: `OpenSSH_9.6p1 Ubuntu-3, OpenSSL …`, `OpenSSH_for_Windows_9.5p1, LibreSSL …`.
fn version(said: &str) -> Option<(u32, u32)> {
    let said = said.trim_start().strip_prefix("OpenSSH_")?;
    let said = said.strip_prefix("for_Windows_").unwrap_or(said);
    let (major, rest) = said.split_once('.')?;
    let minor = &rest[..rest.find(|c: char| !c.is_ascii_digit()).unwrap_or(rest.len())];
    Some((major.parse().ok()?, minor.parse().ok()?))
}

impl Ssh {
    /// `said`: what this program says of itself with `-V`. None: it is another ssh, whose words nobody here knows.
    pub fn new(program: PathBuf, said: &str) -> Option<Self> {
        Some(Self { program, version: version(said)?, config: None })
    }

    /// For a test in a home of its own (hook/tests/far).
    #[cfg(test)]
    #[allow(dead_code)]
    pub fn with_config(mut self, config: PathBuf) -> Self {
        self.config = Some(config);
        self
    }

    /// Has the machine the user calls `name` do what `order` says. None: that is no name.
    pub fn command(&self, name: &str, order: &Order) -> Option<Command> {
        if !is_name(name) {
            return None;
        }
        let mut command = crate::sys::command(&self.program);
        if let Some(config) = &self.config {
            command.arg("-F").arg(config);
        }
        // No terminal there, no agent and no screen of ours.
        command.args(["-T", "-a", "-x"]);
        let newer = if self.version >= (8, 7) { SINCE_8_7 } else { &[] };
        for option in OPTIONS.iter().chain(newer) {
            command.args(["-o", option]);
        }
        // These don't reach the ssh that it starts itself for a host on the way, which would ask, in the window the
        // desktop has for passwords. (For a terminal it would need ours: see `alone` in child.rs.)
        command.env("SSH_ASKPASS_REQUIRE", "never");
        if self.version < (8, 4) {
            // It doesn't know that word, and asks only where there is a desktop.
            command.env_remove("SSH_ASKPASS").env_remove("DISPLAY");
        }
        command.arg("--").arg(name).arg(order.line());
        Some(command)
    }
}

/// How it ends where no relay can work: the shell has found none (127) or may not run it (126), it isn't one for another
/// machine (64), or there is no place for a door that is the account's alone (73; hook/src/far.rs). Trying again changes
/// none of that.
pub const NO_RELAY: [i32; 4] = [64, 73, 126, 127];

/// What kept it from coming about, by what ssh says. Its own words are the same in every language.
pub fn why(ended: &Ended) -> Why {
    let says = |some: &[&str]| some.iter().any(|text| ended.said.contains(text));
    if ended.other {
        Why::OldRelay
    } else if says(&["REMOTE HOST IDENTIFICATION HAS CHANGED"]) {
        Why::Changed
    } else if says(&["Host key verification failed"]) {
        Why::Unknown
    } else if says(&["Permission denied (", "Too many authentication failures"]) {
        Why::Refused
    } else if says(&["Bad configuration option", "bad configuration options", "contains invalid characters"]) {
        Why::Settings
    } else if ended.late {
        Why::Silent
    } else if NO_RELAY.contains(&ended.code.unwrap_or_default()) {
        Why::NoRelay
    } else {
        Why::Away
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ssh(said: &str) -> Ssh {
        Ssh::new("/usr/bin/ssh".into(), said).unwrap()
    }

    fn words(command: &Command) -> Vec<String> {
        command.get_args().map(|arg| arg.to_string_lossy().into_owned()).collect()
    }

    #[test]
    fn its_version_is_read_wherever_it_comes_from() {
        for (said, is) in [
            ("OpenSSH_9.6p1 Ubuntu-3ubuntu13.20, OpenSSL 3.0.13 30 Jan 2024\n", Some((9, 6))),
            ("OpenSSH_10.0p2, LibreSSL 3.3.6", Some((10, 0))),
            ("OpenSSH_for_Windows_8.1p1, LibreSSL 3.0.2", Some((8, 1))),
            ("OpenSSH_8.10p1", Some((8, 10))),
            ("plink: Release 0.81", None),
            ("", None),
        ] {
            assert_eq!(version(said), is, "{said}");
        }
    }

    #[test]
    fn a_name_stands_after_everything_that_could_be_an_option() {
        let order = Order::serve("0123456789abcdef").unwrap();
        let command = ssh("OpenSSH_9.6p1").command("prod", &order).unwrap();
        let words = words(&command);
        assert_eq!(words[words.len() - 3..], ["--".to_string(), "prod".into(), order.line()]);
        assert!(["-T", "-a", "-x", "BatchMode=yes", "ClearAllForwardings=yes", "SessionType=default"]
            .iter()
            .all(|word| words.contains(&word.to_string())));
        for name in ["-oProxyCommand=touch /tmp/x", "", "a b", "user@prod"] {
            assert!(ssh("OpenSSH_9.6p1").command(name, &order).is_none(), "{name}");
        }
    }

    #[test]
    fn an_older_one_gets_only_what_it_knows_and_asks_nobody_either() {
        let order = Order::serve("0123456789abcdef").unwrap();
        let env = |command: &Command, name: &str| {
            command.get_envs().find(|(key, _)| *key == name).map(|(_, value)| value.map(|v| v.to_os_string()))
        };
        let old = ssh("OpenSSH_for_Windows_8.1p1").command("prod", &order).unwrap();
        assert!(!words(&old).iter().any(|word| word.starts_with("SessionType")));
        assert_eq!((env(&old, "DISPLAY"), env(&old, "SSH_ASKPASS")), (Some(None), Some(None)), "taken out");
        let new = ssh("OpenSSH_9.6p1").command("prod", &order).unwrap();
        assert_eq!(env(&new, "DISPLAY"), None, "left as it is");
        for command in [old, new] {
            assert_eq!(env(&command, "SSH_ASKPASS_REQUIRE"), Some(Some("never".into())));
        }
    }

    #[test]
    fn what_ssh_says_is_looked_up() {
        let ended = |said: &str, code: i32| Ended { said: said.into(), code: Some(code), ..Ended::default() };
        for (said, code, is) in [
            ("ssh: connect to host 10.0.0.7 port 22: Connection refused\r\n", 255, Why::Away),
            ("ssh: Could not resolve hostname prod: Name or service not known", 255, Why::Away),
            ("ssh: connect to host prod port 22: Connection timed out", 255, Why::Away),
            ("No ED25519 host key is known for prod.\r\nHost key verification failed.\r\n", 255, Why::Unknown),
            (
                "@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @\r\nHost key verification failed.\r\n",
                255,
                Why::Changed,
            ),
            ("ada@prod: Permission denied (publickey,keyboard-interactive).", 255, Why::Refused),
            ("/home/ada/.ssh/config: line 3: Bad configuration option: foo", 255, Why::Settings),
            ("hostname contains invalid characters", 255, Why::Settings),
            ("sh: 1: exec: /home/ada/.local/share/nobi/far/bin/nobi-hook: not found", 127, Why::NoRelay),
            ("sh: 1: exec: /home/ada/…/nobi-hook: Permission denied", 126, Why::NoRelay),
            ("", 73, Why::NoRelay),
            // Another Nobi has the door and doesn't go.
            ("", 75, Why::Away),
            ("", 0, Why::Away),
        ] {
            assert_eq!(why(&ended(said, code)), is, "{said}");
        }
        assert_eq!(why(&Ended { late: true, ..Ended::default() }), Why::Silent);
        assert_eq!(why(&Ended { other: true, ..Ended::default() }), Why::OldRelay);
    }
}
