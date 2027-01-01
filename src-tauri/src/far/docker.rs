//! The containers of this computer's engine, and how Nobi gets into one.
//!
//! By `docker exec -i`, as anybody at this computer could. Nothing is mounted, nothing published, the image stays as it
//! is: the relay goes in through the command's own input, into the container's layer, and is gone when the container is
//! built anew. Which ones are running is asked; going into one takes the user, who picks it. It is known by its number
//! from then on: another one that takes its name is another one.

use std::path::{Path, PathBuf};
use std::process::Command;

use serde_json::Value;

use super::child::{Ended, Why};
use super::machine::is_name;
use super::ssh::NO_RELAY;
use super::there::Order;

/// Containers at most.
const MOST: usize = 200;

pub struct Docker {
    program: PathBuf,
}

/// One that runs.
#[derive(Clone, Debug, PartialEq)]
pub struct Container {
    /// Its whole number, which no other ever has.
    pub id: String,
    pub name: String,
    /// The folder on this computer that a dev container was made for. It is only shown.
    pub folder: Option<String>,
    /// The account tools are to use there, where its maker has said so; else the image's own.
    pub user: Option<String>,
}

/// What `docker ps` is to say of each. A label may hold commas, quotes and lines: as JSON it stays in one.
const ABOUT: &str = concat!(
    r#"{"id":{{json .ID}},"name":{{json .Names}},"#,
    r#""folder":{{json (.Label "devcontainer.local_folder")}},"about":{{json (.Label "devcontainer.metadata")}}}"#
);

impl Docker {
    pub fn new(program: PathBuf) -> Self {
        Self { program }
    }

    fn command(&self, words: &[&str]) -> Command {
        let mut command = crate::sys::command(&self.program);
        command.args(words).env("DOCKER_CLI_HINTS", "false");
        command
    }

    /// Where the engine is that the command speaks with. It asks nobody for that.
    pub fn where_to(&self) -> Command {
        self.command(&["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"])
    }

    pub fn running(&self) -> Command {
        self.command(&["ps", "--no-trunc", "--format", ABOUT])
    }

    /// What folders it has from elsewhere. None: that is no container's number.
    pub fn mounts(&self, id: &str) -> Option<Command> {
        is_id(id).then(|| self.command(&["container", "inspect", "--format", "{{json .Mounts}}", id]))
    }

    /// Has the container do what `order` says. None: that is no container's number, or no account's name.
    pub fn exec(&self, id: &str, user: Option<&str>, order: &Order) -> Option<Command> {
        if !is_id(id) || user.is_some_and(|user| !is_user(user)) {
            return None;
        }
        let mut words = vec!["exec", "-i"];
        if let Some(user) = user {
            words.extend(["-u", user]);
        }
        words.push(id);
        words.extend(order.words());
        Some(self.command(&words))
    }
}

/// Whether the file at `path` lies in a folder that the container has from this computer, by what `Docker::mounts` says.
/// A volume is the engine's own, and no other agent's.
pub fn is_mounted(said: &str, path: &str) -> bool {
    let Ok(Value::Array(mounts)) = serde_json::from_str(said) else { return true };
    mounts.iter().filter(|mount| mount["Type"] == "bind").any(|mount| {
        let at = mount["Destination"].as_str().unwrap_or("/").trim_end_matches('/');
        path.strip_prefix(at).is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
    })
}

/// Whether an engine at this address is one of this computer. Another computer's has other people's containers, and
/// the way there isn't ours to judge.
pub fn is_here(address: &str) -> bool {
    let address = address.trim();
    let pipe = address.strip_prefix("npipe://").map(|path| path.replace('\\', "/"));
    address.strip_prefix("unix://").is_some_and(|path| Path::new(path).has_root())
        || pipe.is_some_and(|path| path.starts_with("//./pipe/"))
}

fn is_id(text: &str) -> bool {
    text.len() == 64 && text.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

/// An account's name or number, with its group's if there is one.
fn is_user(text: &str) -> bool {
    let plain = |part: &str| {
        (1..=32).contains(&part.len())
            && part.starts_with(|first: char| first.is_ascii_alphanumeric() || first == '_')
            && part.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
    };
    text.split(':').count() <= 2 && text.split(':').all(plain)
}

/// The containers in what `running` says, a line each.
pub fn containers(said: &str) -> Vec<Container> {
    said.lines().filter_map(container).take(MOST).collect()
}

fn container(line: &str) -> Option<Container> {
    let about: Value = serde_json::from_str(line).ok()?;
    let text = |key: &str| about[key].as_str().unwrap_or_default();
    // One that others link to has their names for it, too.
    let name = text("name").split(',').find(|name| !name.contains('/')).unwrap_or_default();
    let shown = |text: &str| !text.is_empty() && text.len() <= 4_096 && !text.chars().any(char::is_control);
    (is_id(text("id")) && is_name(name)).then(|| Container {
        id: text("id").into(),
        name: name.into(),
        folder: Some(text("folder")).filter(|folder| shown(folder)).map(str::to_string),
        user: account(text("about")),
    })
}

/// The account a dev container's maker wants tools to use: the last one to say so counts
/// (https://containers.dev/implementors/spec).
fn account(metadata: &str) -> Option<String> {
    let all: Value = serde_json::from_str(metadata).ok()?;
    let parts = all.as_array().map_or_else(|| std::slice::from_ref(&all), Vec::as_slice);
    let last = |key: &str| parts.iter().rev().find_map(|part| part[key].as_str()).filter(|user| is_user(user));
    last("remoteUser").or_else(|| last("containerUser")).map(str::to_string)
}

/// What kept it from coming about, by what the command says.
pub fn why(ended: &Ended) -> Why {
    let says = |some: &[&str]| some.iter().any(|text| ended.said.contains(text));
    if ended.other {
        Why::OldRelay
    } else if says(&["Cannot connect to the Docker daemon", "error during connect", "docker daemon is not running"]) {
        Why::NoEngine
    } else if says(&["permission denied while trying to connect"]) {
        Why::Refused
    } else if says(&["No such container", "is not running", "is paused"]) {
        Why::Stopped
    } else if ended.late {
        Why::Silent
    } else if NO_RELAY.contains(&ended.code.unwrap_or_default()) {
        Why::NoRelay
    } else {
        // It was there, and stopped.
        Why::Stopped
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn id(sign: char) -> String {
        sign.to_string().repeat(64)
    }

    #[test]
    fn a_settings_file_that_two_computers_have_is_found_by_its_folder() {
        let said = r#"[{"Type":"bind","Source":"/home/ada/.claude","Destination":"/home/node/.claude","RW":true},
            {"Type":"volume","Name":"keep","Source":"/var/lib/docker/x","Destination":"/home/node/.codex"}]"#;
        assert!(is_mounted(said, "/home/node/.claude/settings.json"));
        assert!(!is_mounted(said, "/home/node/.claude2/settings.json"));
        assert!(!is_mounted(said, "/home/node/.codex/hooks.json"), "the engine's own");
        assert!(!is_mounted("[]", "/root/.claude/settings.json"));
        assert!(is_mounted(r#"[{"Type":"bind","Destination":"/"}]"#, "/root/x") && is_mounted("", "/root/x"));
    }

    #[test]
    fn only_an_engine_of_this_computer_is_asked() {
        for here in [
            "unix:///var/run/docker.sock\n",
            "unix:///Users/ada/.docker/run/docker.sock",
            "npipe:////./pipe/docker_engine",
            r"npipe://\\.\pipe\dockerDesktopLinuxEngine",
        ] {
            assert!(is_here(here), "{here}");
        }
        for elsewhere in [
            "",
            "ssh://ada@prod",
            "tcp://127.0.0.1:2375",
            "https://docker.example.com",
            "npipe:////server/pipe/docker_engine",
            "unix://",
            "unix://docker.sock",
            "fd://",
        ] {
            assert!(!is_here(elsewhere), "{elsewhere}");
        }
    }

    #[test]
    fn containers_are_read_line_by_line() {
        let metadata = r#"[{"remoteUser":"vscode"},{"id":"x"},{"remoteUser":"dev","mounts":["a,b"]}]"#;
        let line = |id: &str, name: &str, folder: &str, about: &str| {
            serde_json::json!({ "id": id, "name": name, "folder": folder, "about": about }).to_string()
        };
        let said = [
            line(&id('a'), "shop-web", "/home/ada/shop", metadata),
            line(&id('b'), "shop-web/db,shop-db", "", ""),
            line(&id('c'), "odd name", "", ""),
            line("abc", "short", "", ""),
            "WARNING: something".into(),
            line(&id('d'), "app", "/a\nb", r#"{"containerUser":"1000:1000"}"#),
            line(&id('e'), "sly", "", r#"[{"remoteUser":"--privileged"}]"#),
        ]
        .join("\n");
        let all = containers(&said);
        let names: Vec<&str> = all.iter().map(|one| one.name.as_str()).collect();
        assert_eq!(names, ["shop-web", "shop-db", "app", "sly"]);
        assert_eq!((all[0].folder.as_deref(), all[0].user.as_deref()), (Some("/home/ada/shop"), Some("dev")));
        assert_eq!((all[1].folder.as_deref(), all[1].user.as_deref()), (None, None));
        assert_eq!((all[2].folder.as_deref(), all[2].user.as_deref()), (None, Some("1000:1000")));
        assert_eq!(all[3].user, None, "no account is called like an option");
    }

    #[test]
    fn one_goes_in_by_its_number_and_nothing_else() {
        let docker = Docker::new("/usr/bin/docker".into());
        let order = Order::serve("0123456789abcdef").unwrap();
        let words = |command: Command| -> Vec<String> {
            command.get_args().map(|arg| arg.to_string_lossy().into_owned()).collect()
        };
        let all = words(docker.exec(&id('a'), Some("dev"), &order).unwrap());
        assert_eq!(all[..5], ["exec".to_string(), "-i".into(), "-u".into(), "dev".into(), id('a')]);
        assert_eq!(all[5..], order.words());
        assert_eq!(words(docker.exec(&id('a'), None, &order).unwrap())[2], id('a'));
        for (id, user) in [
            ("shop-web".to_string(), None),
            (id('A'), None),
            ("--privileged".into(), None),
            (id('a'), Some("-u0")),
            (id('a'), Some("a:b:c")),
            (id('a'), Some("")),
        ] {
            assert!(docker.exec(&id, user, &order).is_none(), "{id} {user:?}");
        }
    }

    #[test]
    fn what_docker_says_is_looked_up() {
        let ended = |said: &str, code: i32| Ended { said: said.into(), code: Some(code), ..Ended::default() };
        for (said, code, is) in [
            (
                "Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?",
                1,
                Why::NoEngine,
            ),
            ("error during connect: this error may indicate that the docker daemon is not running", 1, Why::NoEngine),
            ("permission denied while trying to connect to the Docker daemon socket", 1, Why::Refused),
            ("Error response from daemon: No such container: aaaa", 1, Why::Stopped),
            ("Error response from daemon: container aaaa is not running", 1, Why::Stopped),
            ("sh: 1: exec: …/nobi-hook: not found", 127, Why::NoRelay),
            ("", 137, Why::Stopped),
        ] {
            assert_eq!(why(&ended(said, code)), is, "{said}");
        }
    }
}
