//! Both ends of the way to another machine, held against each other: the relay there, as it is built for it, and Nobi's
//! end of the line (`src-tauri/src/far`), which is taken in here as it stands, its own tests included.
//!
//! `cargo test -p nobi-hook --features far` needs nothing else: a shell with a home of its own stands for the machine.
//! What is about ssh itself needs an sshd, which it starts on loopback with keys made for it, and what is about
//! containers one that runs; both are left out unless they are asked for (`far/over_ssh.rs`, `far/in_a_container.rs`).
//!
//! The relay for another machine is one for Linux. On Windows and macOS only Nobi's end is tested, by itself.
#![cfg_attr(not(target_os = "linux"), allow(dead_code))]

// What of it only the app itself has a use for, the app's own build looks after.
#[allow(dead_code)]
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

#[cfg(target_os = "linux")]
#[path = "far/day.rs"]
mod day;
#[cfg(target_os = "linux")]
#[path = "far/hostile.rs"]
mod hostile;
#[cfg(target_os = "linux")]
#[path = "far/in_a_container.rs"]
mod in_a_container;
#[cfg(target_os = "linux")]
#[path = "far/over_ssh.rs"]
mod over_ssh;
#[cfg(target_os = "linux")]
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
