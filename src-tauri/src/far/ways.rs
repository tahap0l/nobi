//! The way to a machine: whichever program of the user's leads there, and what it has to be told.

use std::path::PathBuf;
use std::process::Command;
use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use super::book::book;
use super::child::{ask, Done, Ended, Why};
use super::docker::{self, Container, Docker};
use super::machine::{Kind, Machine};
use super::ssh::{self, Ssh};
use super::there::Order;

/// How long a program of this computer gets to say something about itself.
const AT_HOME: Duration = Duration::from_secs(10);

pub enum Way {
    Ssh(Ssh, String),
    /// A container's number, and the account to use there.
    Docker(Docker, String, Option<String>),
}

impl Way {
    pub fn command(&self, order: &Order) -> Result<Command, Why> {
        match self {
            Way::Ssh(ssh, name) => ssh.command(name, order).ok_or(Why::Settings),
            Way::Docker(docker, id, user) => docker.exec(id, user.as_deref(), order).ok_or(Why::Stopped),
        }
    }

    pub fn why(&self, ended: &Ended) -> Why {
        match self {
            Way::Ssh(..) => ssh::why(ended),
            Way::Docker(..) => docker::why(ended),
        }
    }

    /// Has the machine do one thing. What it says is for whoever asked to read; why it came to nothing is known from
    /// how the program ended.
    pub fn asks(&self, order: &Order, what: Vec<u8>, within: Duration) -> Result<Done, Why> {
        Ok(ask(self.command(order)?, what, within))
    }
}

/// What a program of this computer says. None: it isn't there, or has nothing to say.
fn said(command: Command) -> Option<String> {
    let done = ask(command, Vec::new(), AT_HOME);
    (done.ended.code == Some(0)).then(|| String::from_utf8_lossy(&done.said).into_owned())
}

/// The way to a machine of the user's.
pub fn to(machine: &Machine) -> Result<Way, Why> {
    match machine.kind {
        Kind::Ssh => Ok(Way::Ssh(ssh().ok_or(Why::NoSsh)?, machine.name.clone())),
        Kind::Docker => {
            let (id, user) = {
                let book = book();
                let entry = book.of(machine).ok_or(Why::Stopped)?;
                (entry.id.clone().ok_or(Why::Stopped)?, entry.user.clone())
            };
            into(id, user)
        }
    }
}

/// The way into a container.
pub fn into(id: String, user: Option<String>) -> Result<Way, Why> {
    Ok(Way::Docker(engine().ok_or(Why::NoEngine)?, id, user))
}

/// The user's ssh. What it says of its version is asked once for each program.
pub fn ssh() -> Option<Ssh> {
    static KNOWN: Mutex<Option<(PathBuf, String)>> = Mutex::new(None);
    let program = crate::found::program("ssh")?;
    let mut known = KNOWN.lock().unwrap_or_else(PoisonError::into_inner);
    if known.as_ref().is_none_or(|(path, _)| *path != program) {
        let mut asks = crate::sys::command(&program);
        asks.arg("-V");
        // It answers where others complain.
        *known = Some((program.clone(), ask(asks, Vec::new(), AT_HOME).ended.said));
    }
    known.as_ref().and_then(|(path, said)| Ssh::new(path.clone(), said))
}

/// The engine for containers, if it is one of this computer. The user may point its command elsewhere at any time, so it
/// is asked each time.
fn engine() -> Option<Docker> {
    let docker = Docker::new(crate::found::program("docker")?);
    said(docker.where_to()).is_some_and(|address| docker::is_here(&address)).then_some(docker)
}

/// The containers that run now.
pub fn containers() -> Vec<Container> {
    engine().and_then(|docker| said(docker.running())).map(|text| docker::containers(&text)).unwrap_or_default()
}

/// Whether the file at `path` in this container is one of this computer's, which a folder of both has in it: a settings
/// file that two agents share would have one of them start a relay it doesn't have.
pub fn is_shared(id: &str, path: &str) -> bool {
    let mounts = engine().and_then(|docker| docker.mounts(id)).and_then(said);
    // Nobody could say: better none connected than one for two.
    mounts.is_none_or(|text| docker::is_mounted(&text, path))
}
