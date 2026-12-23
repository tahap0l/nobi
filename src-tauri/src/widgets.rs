use std::time::{Duration, Instant};

/// The island's cards, in the order of the row they are opened from
/// (`src/ui/dock.ts`): any of them can be hidden.
pub const PAGES: [&str; 5] = ["media", "day", "weather", "focus", "system"];

pub mod media;
pub mod stats;
pub mod weather;
pub(crate) use weather::{city, Place, OWN_PLACE};

/// Runs one of the small programs the cards ask (osascript, ioreg, nvidia-smi),
/// or a terminal's own (`jump`), and returns what it printed, or None when it
/// fails or is still running after `limit`; then it is stopped. A program that
/// hangs must not hold a thread, or pile up, while the card keeps asking.
pub(crate) fn output_within(command: std::process::Command, limit: Duration) -> Option<std::process::Output> {
    output_of(command, None, limit)
}

/// `output_within`, with `input` on its standard input: what is no other user's to
/// read in the list of processes, as an argument would be.
pub(crate) fn output_of(
    mut command: std::process::Command,
    input: Option<&[u8]>,
    limit: Duration,
) -> Option<std::process::Output> {
    use std::io::{Read, Write};
    use std::process::Stdio;
    let mut child = crate::quiet_spawn(&mut command)
        .stdin(if input.is_some() { Stdio::piped() } else { Stdio::null() })
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    // A few kilobytes at most: a pipe takes them before anyone reads.
    if let (Some(input), Some(mut stdin)) = (input, child.stdin.take()) {
        let _ = stdin.write_all(input);
    }
    // Read while it runs: a full pipe must not stall it.
    let mut stdout = child.stdout.take();
    let reader = std::thread::spawn(move || {
        let mut out = Vec::new();
        if let Some(pipe) = stdout.as_mut() {
            let _ = pipe.read_to_end(&mut out);
        }
        out
    });
    let deadline = Instant::now() + limit;
    // Most are done in a few milliseconds, and some are asked several in a row.
    let mut nap = Duration::from_millis(2);
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) if Instant::now() < deadline => {
                std::thread::sleep(nap);
                nap = (nap * 2).min(Duration::from_millis(20));
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                break None;
            }
        }
    };
    let stdout = reader.join().unwrap_or_default();
    status.map(|status| std::process::Output { status, stdout, stderr: Vec::new() })
}

#[cfg(all(test, unix))]
mod helper_tests {
    use super::*;

    fn sh(script: &str) -> std::process::Command {
        let mut command = std::process::Command::new("sh");
        command.args(["-c", script]);
        command
    }

    #[test]
    fn a_helper_program_answers_in_full() {
        let out = output_within(sh("printf 'a\\nb'"), Duration::from_secs(10)).unwrap();
        assert!(out.status.success());
        assert_eq!(out.stdout, b"a\nb");
        let failed = output_within(sh("exit 3"), Duration::from_secs(10)).unwrap();
        assert_eq!(failed.status.code(), Some(3));
        // More than a pipe holds: read while it runs, so it never stalls.
        let big = output_within(sh("head -c 300000 /dev/zero"), Duration::from_secs(10)).unwrap();
        assert_eq!(big.stdout.len(), 300_000);
    }

    #[test]
    fn a_helper_program_that_hangs_is_stopped_and_reaped() {
        let pid_file = std::env::temp_dir().join(format!("nobi-hang-{}", std::process::id()));
        let _ = std::fs::remove_file(&pid_file);
        let started = Instant::now();
        let script = format!("echo $$ > '{}'; exec sleep 30", pid_file.display());
        assert!(output_within(sh(&script), Duration::from_millis(400)).is_none());
        assert!(started.elapsed() < Duration::from_secs(5), "{:?}", started.elapsed());
        let pid: i32 = std::fs::read_to_string(&pid_file).unwrap().trim().parse().unwrap();
        let _ = std::fs::remove_file(&pid_file);
        // Gone, not even a zombie: signal 0 finds no such process.
        let alive = unsafe { libc::kill(pid, 0) } == 0;
        assert!(!alive, "process {pid} is still there");
    }
}
