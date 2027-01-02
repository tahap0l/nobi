//! The same in a container of this computer's engine.
//!
//! Only on request, with one that runs already and has `sh` in it: `NOBI_TEST_CONTAINER=name cargo test -p nobi-hook
//! --features far --test far -- --ignored in_a_container`. The relay has to run in there, so it is a static one
//! (`NOBI_TEST_RELAY`), or the container has this computer's libraries.

use std::process::{Command, Stdio};
use std::time::Duration;

use crate::far::child;
use crate::far::docker::{containers, is_here, Docker};
use crate::far::there::{looked, taken, Order};
use crate::world::{a_day, number, put_the_relay, Agent};

fn says(mut command: Command) -> String {
    let out = command.stdin(Stdio::null()).output().unwrap();
    assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stderr));
    String::from_utf8(out.stdout).unwrap()
}

#[test]
#[ignore = "needs a container that runs"]
fn a_day_in_a_container() {
    let name = std::env::var("NOBI_TEST_CONTAINER").expect("the name of a container");
    let docker = Docker::new("docker".into());
    assert!(is_here(&says(docker.where_to())), "an engine of this computer");
    let all = containers(&says(docker.running()));
    let one = all.iter().find(|one| one.name == name).expect("it runs");
    println!("{one:?}");
    let run = |order: &Order| docker.exec(&one.id, one.user.as_deref(), order).unwrap();

    let within = Duration::from_secs(30);
    let id = number();
    let look = child::ask(run(&Order::look(&id, &[".claude/settings.json"]).unwrap()), Vec::new(), within);
    let look = looked(&look.said, &id, &[".claude/settings.json"]).expect("a look");
    assert_eq!(put_the_relay(&run), Ok(env!("CARGO_PKG_VERSION").to_string()));
    let inside = |script: &str| {
        let mut command = Command::new("docker");
        command.args(["exec", "-i"]);
        if let Some(user) = &one.user {
            command.args(["-u", user]);
        }
        command.args([one.id.as_str(), "sh", "-c", script]);
        command
    };
    let agent = |event: &str| {
        let hook = format!("echo $$ > /tmp/hook; exec \"$HOME/.local/share/nobi/far/bin/nobi-hook\" {event}");
        Agent::new(inside(&hook), event).ended_by(inside("kill -9 $(cat /tmp/hook)"))
    };
    a_day(&run, &agent, &look.home);
    let done = child::ask(run(&Order::take(&id).unwrap()), Vec::new(), within);
    assert_eq!(taken(&done.said, &id), Ok(()));
}
