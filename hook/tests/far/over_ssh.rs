//! The same over a real ssh: an sshd on loopback, with keys and a config made for it, and nothing of the user's.
//!
//! Only on request, as it needs OpenSSH's `sshd`, `ssh`, `ssh-agent` and `ssh-keygen`:
//! `cargo test -p nobi-hook --features far --test far -- --ignored over_ssh`. `NOBI_TEST_SSH` names a folder with `bin`
//! and `sbin` in it where they aren't the system's own. Not as root: an sshd of root's wants an account of its own.

use std::net::{TcpListener, TcpStream};
use std::os::unix::fs::PermissionsExt;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use crate::far::child::{self, Ended, Why};
use crate::far::line::Up;
use crate::far::ssh::{self, Ssh};
use crate::far::there::Order;
use crate::world::{a_day, number, put_the_relay, World, SHORTLY};

fn program(folder: &str, name: &str) -> PathBuf {
    let place = std::env::var_os("NOBI_TEST_SSH").map_or_else(|| "/usr".into(), PathBuf::from);
    place.join(folder).join(name)
}

/// What a program says, on both its outputs.
fn says(command: &mut Command) -> String {
    let out = command.stdin(Stdio::null()).output().unwrap();
    String::from_utf8_lossy(&[out.stdout, out.stderr].concat()).into_owned()
}

/// A machine with an sshd, and a user who can go there.
struct Server {
    world: World,
    /// The server's settings and the user's, beside the home of the account there.
    etc: PathBuf,
    port: u16,
    sshd: Child,
}

impl Server {
    /// `more`: what its sshd is told besides.
    fn start(tag: &str, more: &str) -> Self {
        let world = World::new(tag);
        let etc = world.home.with_extension("etc");
        let _ = std::fs::remove_dir_all(&etc);
        std::fs::create_dir(&etc).unwrap();
        for key in ["host", "other-host", "user", "other-user"] {
            let made = Command::new(program("bin", "ssh-keygen"))
                .args(["-q", "-t", "ed25519", "-N", "", "-C", "nobi-test", "-f"])
                .arg(etc.join(key))
                .status()
                .unwrap();
            assert!(made.success());
        }
        std::fs::copy(etc.join("user.pub"), etc.join("authorized")).unwrap();
        // One that is free, or was a moment ago.
        let port = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
        let env: Vec<String> = world.env().iter().map(|(name, value)| format!("{name}={value}")).collect();
        let at = etc.display();
        let settings = format!(
            "Port {port}\nListenAddress 127.0.0.1\nHostKey {at}/host\nAuthorizedKeysFile {at}/authorized\n\
             PidFile none\nUsePAM no\nStrictModes no\nPasswordAuthentication no\nKbdInteractiveAuthentication no\n\
             LogLevel ERROR\nSetEnv {}\n{more}\n",
            env.join(" ")
        );
        std::fs::write(etc.join("sshd_config"), settings).unwrap();
        let sshd = Command::new(program("sbin", "sshd"))
            .args(["-D", "-e", "-f"])
            .arg(etc.join("sshd_config"))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(std::fs::File::create(etc.join("log")).unwrap())
            .spawn()
            .unwrap();
        let server = Self { world, etc, port, sshd };
        let began = Instant::now();
        while TcpStream::connect(("127.0.0.1", port)).is_err() {
            let log = || std::fs::read_to_string(server.etc.join("log")).unwrap_or_default();
            assert!(began.elapsed() < Duration::from_secs(10), "sshd doesn't come up: {}", log());
            std::thread::sleep(Duration::from_millis(50));
        }
        server.knows("host");
        server.config("");
        server
    }

    /// The user's ssh has seen this key of the machine's before.
    fn knows(&self, key: &str) {
        let key = std::fs::read_to_string(self.etc.join(format!("{key}.pub"))).unwrap();
        std::fs::write(self.etc.join("known"), format!("[127.0.0.1]:{} {key}", self.port)).unwrap();
    }

    /// What leads to this machine, with this key of the user's.
    fn here(&self, key: &str) -> String {
        let (me, etc) = (says(Command::new("id").arg("-un")), self.etc.display());
        format!(
            "  HostName 127.0.0.1\n  Port {}\n  User {}\n  IdentityFile {etc}/{key}\n  IdentitiesOnly yes\n  \
             UserKnownHostsFile {etc}/known\n  GlobalKnownHostsFile /dev/null\n",
            self.port,
            me.trim()
        )
    }

    /// The user's config: `prod`, and `more`.
    fn config(&self, more: &str) {
        std::fs::write(self.etc.join("config"), format!("Host prod\n{}{more}", self.here("user"))).unwrap();
    }

    fn ssh(&self) -> Ssh {
        let program = program("bin", "ssh");
        let said = says(Command::new(&program).arg("-V"));
        Ssh::new(program, &said).unwrap().with_config(self.etc.join("config"))
    }

    fn to(&self, name: &str, order: &Order) -> Command {
        self.ssh().command(name, order).unwrap()
    }

    /// Nobi calls `name`, and comes no further than this.
    fn fails(&self, name: &str) -> (Why, Ended) {
        let number = number();
        let command = self.to(name, &Order::serve(&number).unwrap());
        let ended = child::call(command, &number, Duration::from_secs(30)).map(|_| ()).expect_err("nobody answers");
        (ssh::why(&ended), ended)
    }

    /// The user's own words to ssh.
    fn by_hand(&self, words: &[&str]) -> String {
        says(Command::new(program("bin", "ssh")).arg("-F").arg(self.etc.join("config")).args(words))
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        let _ = self.sshd.kill();
        let _ = self.sshd.wait();
        let _ = std::fs::remove_dir_all(&self.etc);
    }
}

fn signal(pid: i32, signal: i32) {
    assert_eq!(unsafe { libc::kill(pid, signal) }, 0);
}

fn ends_within(seconds: u64, mut is_over: impl FnMut() -> bool) -> bool {
    let began = Instant::now();
    while began.elapsed() < Duration::from_secs(seconds) {
        if is_over() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    false
}

#[test]
#[ignore = "needs an sshd"]
fn a_day_over_ssh() {
    // A server that allows no way back at all, and a shell that has a lot to say.
    let there = Server::start("s-day", "DisableForwarding yes\n");
    there.world.write(".bashrc", "echo Welcome to prod\necho '*** maintenance on Sunday ***'\n");
    let run = |order: &Order| there.to("prod", order);
    assert_eq!(put_the_relay(&run), Ok(env!("CARGO_PKG_VERSION").to_string()));
    a_day(&run, &|event| there.world.agent(event), &there.world.home.to_string_lossy());
    // With the line went the door, and nobody is held up.
    assert!(ends_within(5, || !there.world.door().exists()));
    let (out, took) = there.world.agent("PermissionRequest").hears();
    assert!(out.is_empty() && took < SHORTLY, "{took:?}");
}

#[test]
#[ignore = "needs an sshd"]
fn whatever_the_config_wants_besides_is_not_for_this_line() {
    let there = Server::start("s-wants", "X11Forwarding yes\nAllowAgentForwarding yes\n");
    there.world.write(".bashrc", "env > \"$HOME/env\"\n");
    put_the_relay(&|order| there.to("prod", order)).unwrap();
    let free = || TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
    let (local, back, any) = (free(), free(), free());
    there.config(&format!(
        "Host busy\n{}  ProxyJump prod\n  RemoteCommand tmux\n  RequestTTY force\n  SessionType none\n  StdinNull yes\n  \
         ForkAfterAuthentication yes\n  ForwardAgent yes\n  ForwardX11 yes\n  LocalForward 127.0.0.1:{local} 127.0.0.1:1\n  \
         RemoteForward 127.0.0.1:{back} 127.0.0.1:1\n  DynamicForward 127.0.0.1:{any}\n  ExitOnForwardFailure yes\n  \
         PermitLocalCommand yes\n  LocalCommand touch {}/ran\n",
        there.here("user"),
        there.etc.display()
    ));
    let agent = there.etc.join("agent");
    let mut holds_keys =
        Command::new(program("bin", "ssh-agent")).args(["-D", "-a"]).arg(&agent).stdout(Stdio::null()).spawn().unwrap();
    assert!(ends_within(5, || agent.exists()));
    let number = number();
    let mut command = there.to("busy", &Order::serve(&number).unwrap());
    command.env("SSH_AUTH_SOCK", &agent).env("DISPLAY", ":9");
    let (_, line) = child::call(command, &number, Duration::from_secs(30)).expect("through another machine");
    // The bridge is there, and nothing else came along.
    let env = std::fs::read_to_string(there.world.home.join("env")).unwrap();
    assert!(!env.contains("SSH_AUTH_SOCK=") && !env.contains("DISPLAY=") && !env.contains("SSH_TTY="), "{env}");
    for port in [local, back, any] {
        assert!(TcpStream::connect(("127.0.0.1", port)).is_err(), "somebody listens on {port}");
    }
    let asks = there.world.agent("PermissionRequest");
    assert!(matches!(line.next(), Some(Up::Says(1, _))));
    line.speaker().word(1, r#"{"behavior":"allow"}"#);
    assert!(asks.hears().0.contains("allow"));
    assert!(!there.etc.join("ran").exists(), "a command of the config's ran here");
    let _ = holds_keys.kill();
    let _ = holds_keys.wait();
}

#[test]
#[ignore = "needs an sshd"]
fn what_went_wrong_is_known() {
    let there = Server::start("s-wrong", "");
    let nobody = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
    there.config(&format!(
        "Host closed\n  HostName 127.0.0.1\n  Port {nobody}\nHost stranger\n{}",
        there.here("other-user")
    ));
    assert_eq!(there.fails("prod").0, Why::NoRelay);
    assert_eq!(there.fails("closed").0, Why::Away);
    assert_eq!(there.fails("stranger").0, Why::Refused);
    there.knows("other-host");
    assert_eq!(there.fails("prod").0, Why::Changed);
    std::fs::write(there.etc.join("known"), "").unwrap();
    assert_eq!(there.fails("prod").0, Why::Unknown);
    assert_eq!(std::fs::read_to_string(there.etc.join("known")).unwrap(), "", "nobody said it was the right one");
    there.knows("host");
    // A relay of another time, and a config that ssh doesn't understand.
    let there_is = |script: &str| {
        there.world.write(".local/share/nobi/far/bin/nobi-hook", script);
        std::fs::set_permissions(there.world.there(), std::fs::Permissions::from_mode(0o700)).unwrap();
    };
    there_is("#!/bin/sh\necho \"nobi-far 9 $2 {}\"\nsleep 30\n");
    assert_eq!(there.fails("prod").0, Why::OldRelay);
    there.config("Host odd\n  NoSuchOption yes\n");
    assert_eq!(there.fails("prod").0, Why::Settings);
}

#[test]
#[ignore = "needs an sshd"]
fn nobody_is_asked_anything() {
    let there = Server::start("s-asks", "");
    // The machine on the way is one that ssh has never seen.
    let here = there.here("user");
    there.config(&format!("Host behind\n{here}  ProxyJump gate\nHost gate\n  HostKeyAlias gate.example\n{here}"));
    let window = there.etc.join("window");
    std::fs::write(&window, format!("#!/bin/sh\necho \"$1\" >> {}/asked\necho no\n", there.etc.display())).unwrap();
    std::fs::set_permissions(&window, std::fs::Permissions::from_mode(0o700)).unwrap();
    let asked = || std::fs::read_to_string(there.etc.join("asked")).unwrap_or_default();
    let serve = Order::serve(&number()).unwrap();
    let desktop = |command: &mut Command| {
        command.env("SSH_ASKPASS", &window).env("DISPLAY", ":9");
    };
    let mut new = there.to("behind", &serve);
    desktop(&mut new);
    // One from before 8.4 doesn't know the word for it. There is no desktop for that one (`Ssh::command`).
    let mut old = there.to("behind", &serve);
    old.env_remove("SSH_ASKPASS_REQUIRE").env("SSH_ASKPASS", &window).env_remove("DISPLAY");
    for command in [new, old] {
        let done = child::ask(command, Vec::new(), Duration::from_secs(30));
        assert_eq!((ssh::why(&done.ended), asked().as_str()), (Why::Unknown, ""));
    }
    // Without that somebody would have been asked.
    let mut command = there.to("behind", &serve);
    desktop(&mut command);
    command.env_remove("SSH_ASKPASS_REQUIRE");
    child::ask(command, Vec::new(), Duration::from_secs(30));
    assert!(asked().contains("gate.example"), "the test has lost its meaning");
}

#[test]
#[ignore = "needs an sshd"]
fn a_computer_asleep_costs_one_call() {
    let there = Server::start("s-sleeps", "");
    let run = |order: &Order| there.to("prod", order);
    put_the_relay(&run).unwrap();
    let (_, line) = crate::world::call(&run);
    let asks = there.world.agent("PermissionRequest");
    assert!(matches!(line.next(), Some(Up::Says(1, _))));
    signal(line.pid(), libc::SIGSTOP);
    let (out, took) = there.world.agent("PreToolUse").hears();
    assert!(out.is_empty() && took < Duration::from_secs(4), "{took:?}");
    for event in ["PreToolUse", "PermissionRequest", "PostToolUse", "Stop"] {
        let (out, took) = there.world.agent(event).hears();
        assert!(out.is_empty() && took < SHORTLY, "{event}: {took:?}");
    }
    let began = Instant::now();
    assert!(asks.hears().0.is_empty() && began.elapsed() < Duration::from_secs(8), "its agent asks by itself");
    // It wakes, and hears what has been said to it, and the next call is as ever.
    signal(line.pid(), libc::SIGCONT);
    let heard = |line: &child::Line| loop {
        match line.next() {
            Some(Up::HungUp(_)) => {}
            other => break other,
        }
    };
    assert!(matches!(heard(&line), Some(Up::Says(2, _))));
    std::thread::sleep(Duration::from_millis(500));
    let asks = there.world.agent("PreToolUse");
    let Some(Up::Says(number, _)) = heard(&line) else { panic!("the door is open again") };
    line.speaker().word(number, r#"{"behavior":"deny","message":"no"}"#);
    assert!(asks.hears().0.contains("deny"));
}

#[test]
#[ignore = "needs an sshd"]
fn a_line_that_breaks_leaves_nothing() {
    let there = Server::start("s-breaks", "");
    let run = |order: &Order| there.to("prod", order);
    put_the_relay(&run).unwrap();
    let (_, line) = crate::world::call(&run);
    let asks = there.world.agent("PermissionRequest");
    assert!(matches!(line.next(), Some(Up::Says(1, _))));
    signal(line.pid(), libc::SIGKILL);
    let began = Instant::now();
    assert!(asks.hears().0.is_empty() && began.elapsed() < Duration::from_secs(5));
    assert_eq!(line.next(), None);
    assert_eq!(ssh::why(&line.ends()), Why::Away);
    assert!(ends_within(5, || !there.world.door().exists()));
    // And the next one comes through.
    let (_, line) = crate::world::call(&run);
    drop(line);
}

#[test]
#[ignore = "needs an sshd"]
fn whoever_is_signed_in_already_lends_the_way() {
    let there = Server::start("s-lends", "");
    there.config(&format!(
        "Host mine\n{}  ControlMaster auto\n  ControlPath {}/way\n  ControlPersist 60\n",
        there.here("user"),
        there.etc.display()
    ));
    put_the_relay(&|order| there.to("prod", order)).unwrap();
    there.by_hand(&["mine", "true"]);
    // From now on it lets nobody in, as if it wanted a second factor.
    std::fs::write(there.etc.join("authorized"), "").unwrap();
    assert_eq!(there.fails("prod").0, Why::Refused);
    let (_, line) = crate::world::call(&|order| there.to("mine", order));
    let asks = there.world.agent("PermissionRequest");
    assert!(matches!(line.next(), Some(Up::Says(1, _))));
    line.speaker().word(1, r#"{"behavior":"allow"}"#);
    assert!(asks.hears().0.contains("allow"));
    // The user's own connection outlives ours, and ours doesn't outlive theirs.
    drop(line);
    assert!(there.by_hand(&["-O", "check", "mine"]).contains("Master running"));
    let (_, line) = crate::world::call(&|order| there.to("mine", order));
    there.by_hand(&["-O", "exit", "mine"]);
    assert_eq!(line.next(), None);
    assert_eq!(there.fails("mine").0, Why::Refused);
}
