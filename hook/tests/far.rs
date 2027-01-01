//! Both ends of the way to another machine, held against each other: the relay there, as it is built for it, and Nobi's
//! end of the line (`src-tauri/src/far`), which is taken in here as it stands, its own tests included.
//!
//! `cargo test -p nobi-hook --features far` needs nothing else: a shell with a home of its own stands for the machine.
//! What is about ssh itself needs an sshd, which it starts on loopback with keys made for it, and what is about
//! containers one that runs; both are left out unless they are asked for (`far/over_ssh.rs`, `far/in_a_container.rs`).
#![cfg(target_os = "linux")]

mod far {
    #[path = "../../../src-tauri/src/far/child.rs"]
    pub mod child;
    #[path = "../../../src-tauri/src/far/docker.rs"]
    pub mod docker;
    #[path = "../../../src-tauri/src/far/flood.rs"]
    pub mod flood;
    #[path = "../../../src-tauri/src/far/line.rs"]
    pub mod line;
    #[path = "../../../src-tauri/src/far/machine.rs"]
    pub mod machine;
    #[path = "../../../src-tauri/src/far/names.rs"]
    pub mod names;
    #[path = "../../../src-tauri/src/far/said.rs"]
    pub mod said;
    #[path = "../../../src-tauri/src/far/ssh.rs"]
    pub mod ssh;
    #[path = "../../../src-tauri/src/far/there.rs"]
    pub mod there;
}

#[path = "far/hostile.rs"]
mod hostile;
#[path = "far/in_a_container.rs"]
mod in_a_container;
#[path = "far/over_ssh.rs"]
mod over_ssh;
#[path = "far/world.rs"]
mod world;

/// What the app has for starting programs (src-tauri/src/sys.rs and lib.rs), without what is the app's own.
mod sys {
    pub fn command(program: impl AsRef<std::ffi::OsStr>) -> std::process::Command {
        std::process::Command::new(program)
    }
}

fn quiet_spawn(command: &mut std::process::Command) -> &mut std::process::Command {
    command
}

use std::time::Duration;

use far::child::{self, Why};
use far::line::Up;
use far::ssh;
use far::there::{self, No, Order, There};
use world::{a_day, number, put_the_relay, World, SHORTLY};

#[test]
fn a_day_on_another_machine() {
    let world = World::new("day");
    let run = |order: &Order| world.command(order);
    assert_eq!(put_the_relay(&run), Ok(env!("CARGO_PKG_VERSION").to_string()));
    a_day(&run, &|event| world.agent(event), &world.home.to_string_lossy());
    // The line is gone, and with it the door. Nobody there is held up.
    let (out, took) = world.agent("PermissionRequest").hears();
    assert!(out.is_empty() && took < SHORTLY, "{took:?}: {out}");
}

#[test]
fn a_look_leaves_everything_as_it_is() {
    let world = World::new("look");
    let settings = "{\n  \"model\": \"opus\"\n}\n";
    world.write(".claude/settings.json", settings);
    world.write(".cursor/hooks.json", &"x".repeat(1_100_000));
    std::fs::create_dir_all(world.home.join(".codex")).unwrap();
    std::fs::create_dir_all(world.home.join(".gemini/settings.json")).unwrap();
    let before = world.all();
    let files =
        [".claude/settings.json", ".codex/hooks.json", ".cursor/hooks.json", ".gemini/settings.json", ".kiro/a.json"];
    let number = number();
    let done = child::ask(world.command(&Order::look(&number, &files).unwrap()), Vec::new(), Duration::from_secs(20));
    let look = there::looked(&done.said, &number, &files).unwrap();
    assert_eq!(
        look.files,
        [There::Text(settings.into()), There::Missing, There::Strange, There::Strange, There::Nobody]
    );
    assert_eq!((look.home.as_str(), look.system.as_str()), (&*world.home.to_string_lossy(), "Linux"));
    assert!(look.relay.is_none() && !look.own);
    assert_eq!(world.all(), before);
    // With the relay there, and a Nobi of its own.
    put_the_relay(&|order| world.command(order)).unwrap();
    std::fs::create_dir_all(world.home.join(".local/state/nobi")).unwrap();
    let _own = std::os::unix::net::UnixListener::bind(world.home.join(".local/state/nobi/nobi.sock")).unwrap();
    let done = child::ask(world.command(&Order::look(&number, &[]).unwrap()), Vec::new(), Duration::from_secs(20));
    let look = there::looked(&done.said, &number, &[]).unwrap();
    assert_eq!((look.relay.as_deref(), look.own), (Some(env!("CARGO_PKG_VERSION")), true));
}

#[test]
fn a_relay_gets_its_place_only_whole_and_running() {
    let world = World::new("put");
    let within = Duration::from_secs(30);
    let number = number();
    let put = |bytes: &[u8], size: usize| {
        let done = child::ask(world.command(&Order::put(&number, size).unwrap()), bytes.to_vec(), within);
        there::put(&done.said, &number)
    };
    let relay = std::fs::read(world::relay()).unwrap();
    assert_eq!(put(&relay[..relay.len() / 2], relay.len()), Err(No::Failed), "the line was cut");
    assert_eq!(put(b"not a program", 13), Err(No::CannotRun));
    assert_eq!(
        world.all(),
        [".local", ".local/share", ".local/share/nobi", ".local/share/nobi/far", ".local/share/nobi/far/bin"]
    );
    assert_eq!(put(&relay, relay.len()).as_deref(), Ok(env!("CARGO_PKG_VERSION")));
    // One that came to nothing leaves the one that is there.
    assert_eq!(put(b"", 0), Err(No::CannotRun));
    assert_eq!(std::fs::read(world.there()).unwrap(), relay);
    use std::os::unix::fs::PermissionsExt;
    assert_eq!(std::fs::metadata(world.there()).unwrap().permissions().mode() & 0o777, 0o700);

    // And it goes again, with what was made for it and nothing else.
    world.write(".local/share/other", "theirs");
    let done = child::ask(world.command(&Order::take(&number).unwrap()), Vec::new(), within);
    assert_eq!(there::taken(&done.said, &number), Ok(()));
    assert_eq!(world.all(), [".local", ".local/share", ".local/share/other"]);
    let done = child::ask(world.command(&Order::serve(&number).unwrap()), Vec::new(), within);
    assert_eq!((done.said.len(), ssh::why(&done.ended)), (0, Why::NoRelay));
}

#[test]
fn settings_are_written_there_as_they_were_shown() {
    let world = World::new("write");
    put_the_relay(&|order| world.command(order)).unwrap();
    world.write(".claude/settings.json", "{}\n");
    let path = world.home.join(".claude/settings.json").to_string_lossy().into_owned();
    let backup = format!("{path}.bak-20270101-120000");
    let write = |before: Option<&str>, after: Option<&str>| {
        let number = number();
        let wish = there::wish(&path, before, after, &backup);
        let order = Order::write(&number).unwrap();
        let done = child::ask(world.command(&order), wish.into_bytes(), Duration::from_secs(20));
        there::written(&done.said, &number)
    };
    let after = "{\n  \"hooks\": \"'ö' \\\" $HOME\"\n}\n";
    assert_eq!(write(Some("{}\n"), Some(after)), Ok(Some(backup.clone())));
    assert_eq!(std::fs::read_to_string(&path).unwrap(), after, "letter for letter");
    assert_eq!(write(Some("{}\n"), Some("{}")), Err(No::Changed));
    assert_eq!(std::fs::read_to_string(&backup).unwrap(), "{}\n");
}

#[test]
fn one_late_word_costs_that_call_and_no_other() {
    let world = World::new("late");
    put_the_relay(&|order| world.command(order)).unwrap();
    let (_, line) = world.calls();
    let late = world.agent("PreToolUse");
    let Some(Up::Says(1, _)) = line.next() else { panic!("the call") };
    // Nobi is still thinking. The agent goes on, and nobody takes that for a computer asleep: the line itself answers.
    let (out, took) = late.hears();
    assert!(out.is_empty() && took < Duration::from_secs(5), "{took:?}");
    assert_eq!(line.next(), Some(Up::HungUp(1)));
    let next = world.agent("PreToolUse");
    let Some(Up::Says(2, _)) = line.next() else { panic!("the next call") };
    line.speaker().word(2, r#"{"behavior":"deny","message":"no"}"#);
    line.speaker().nothing_more(2);
    assert!(next.hears().0.contains("deny"));
}

#[test]
fn the_newest_nobi_is_the_one_that_is_asked() {
    let world = World::new("newest");
    put_the_relay(&|order| world.command(order)).unwrap();
    let (_, first) = world.calls();
    let waits = world.agent("PermissionRequest");
    assert!(matches!(first.next(), Some(Up::Says(1, _))));
    let (_, second) = world.calls();
    assert_eq!((first.next(), first.next()), (Some(Up::Over), None));
    assert!(waits.hears().0.is_empty(), "its agent asks by itself");
    let agent = world.agent("PermissionRequest");
    assert!(matches!(second.next(), Some(Up::Says(1, _))));
    drop(second);
    assert!(agent.hears().0.is_empty());
}
