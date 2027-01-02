//! Whose word it is that `nobi notify` or `nobi ask` brings to the island, when nobody says so with `--from`.
//!
//! It goes up from this program to what somebody would call the sender: a script by the name of its file, an
//! agent by its own, any other program by its own. A shell that only runs one line for somebody (`sh -c …`, as
//! cron and the agents do it) isn't it, nor is `sudo` or `timeout`: whoever started those is.
//!
//! Only names are read, nothing is started, and it is no proof of anything: a program can call itself what it
//! likes. What keeps a question from passing for one of Nobi's own is how the island shows it.

use crate::{clean_name, os, table};

/// As much of a name as the island has room for.
pub const MAX_NAME: usize = 40;

/// A program above this one: its name, and the words it was started with where the system tells.
struct Program {
    name: String,
    words: Vec<String>,
}

const SHELLS: [&str; 12] =
    ["sh", "bash", "zsh", "dash", "ksh", "ash", "fish", "nu", "pwsh", "powershell", "cmd", "busybox"];
/// What runs a script that somebody else has written the name of into its first line, or after it.
const READERS: [&str; 11] =
    ["python", "node", "nodejs", "deno", "bun", "ruby", "perl", "php", "lua", "Rscript", "osascript"];
/// What stays above a command only to run it; Nobi's own MCP server above its question, too.
const PASS_ON: [&str; 12] =
    ["sudo", "doas", "timeout", "gtimeout", "time", "xargs", "parallel", "flock", "env", "script", "nobi", "nobi-hook"];

/// The agents whose program is called otherwise than Nobi calls them (`table::Row::tag`).
const PROGRAMS: [(&str, &str); 10] = [
    ("cursor-agent", "cursor"),
    ("agy", "antigravity"),
    ("kilocode", "kilo"),
    ("cbc", "codebuddy"),
    ("command-code", "commandcode"),
    ("qodercli", "qoder"),
    ("kiro-cli", "kiro"),
    ("mcode", "minimax"),
    ("dcode", "deepagents"),
    ("deepagents-code", "deepagents"),
];
/// These are editors, too: a terminal in one of them is its user's.
const EDITORS: [&str; 5] = ["cursor", "qoder", "kiro", "zcode", "trae"];

/// The sender's name, or nothing where none can be told.
pub fn name() -> String {
    let above = os::ancestors(8).into_iter();
    let above: Vec<Program> =
        above.map(|(pid, name)| Program { name, words: os::words_of(pid).unwrap_or_default() }).collect();
    clean_name(&name_from(&above), MAX_NAME)
}

fn name_from(above: &[Program]) -> String {
    let mut passed = None;
    for (at, program) in above.iter().enumerate() {
        let name = program.plain();
        if let Some(script) = program.script() {
            return known(&script);
        }
        // Where the system doesn't tell a shell's words, an agent right above it says that it runs a line for it.
        let for_an_agent = || {
            let next = above[at + 1..].iter().map(Program::plain).find(|next| !is_shell(next));
            next.is_some_and(|next| agent(&next).is_some())
        };
        let runs_a_line = is_shell(&name) && (program.has_line() || for_an_agent());
        if !runs_a_line && !PASS_ON.contains(&name.as_str()) {
            return known(&name);
        }
        passed.get_or_insert(name);
    }
    passed.unwrap_or_default()
}

/// A program's name for its users.
fn known(name: &str) -> String {
    agent(name).map_or_else(|| name.to_string(), str::to_string)
}

/// The agent whose program this is, by the name its sessions have.
fn agent(program: &str) -> Option<&'static str> {
    let tag = PROGRAMS.iter().find(|(its, _)| *its == program).map(|(_, tag)| *tag);
    table::called(tag.or_else(|| Some(program).filter(|program| !EDITORS.contains(program)))?)
}

fn is_shell(name: &str) -> bool {
    SHELLS.contains(&name)
}

/// The last part of a path, of either system's.
fn file_name(path: &str) -> &str {
    path.trim_end_matches(['/', '\\']).rsplit(['/', '\\']).next().unwrap_or_default()
}

impl Program {
    /// The name without what a system puts around it: the path, `-zsh` for a login shell, `.exe`, and the
    /// version in `python3.12`. Linux cuts a name after fifteen letters, and then the first word has it whole.
    fn plain(&self) -> String {
        let first = self.words.first().map(|word| file_name(word)).filter(|word| word.starts_with(&self.name));
        let name = first.filter(|_| !self.name.is_empty()).unwrap_or(&self.name).trim_start_matches('-');
        let name = name.strip_suffix(".exe").or_else(|| name.strip_suffix(".EXE")).unwrap_or(name);
        let bare = name.trim_end_matches(|c: char| c.is_ascii_digit() || c == '.');
        if READERS.contains(&bare) { bare } else { name }.to_string()
    }

    /// Whether this is a shell that was given its one line (`-c`, `-lc`, `/c`, `-Command`).
    fn has_line(&self) -> bool {
        self.words.iter().skip(1).take_while(|word| word.starts_with(['-', '+', '/'])).any(|word| {
            let letters = word.strip_prefix('-').filter(|rest| !rest.starts_with('-'));
            let short = letters.is_some_and(|rest| rest.len() <= 6 && rest.ends_with('c'));
            short || ["/c", "/C", "-Command", "-command"].contains(&word.as_str())
        })
    }

    /// The file of the script that runs in it, if one does.
    fn script(&self) -> Option<String> {
        // What was started by the first line of a script goes by its interpreter's words, whatever its name says.
        let runner = file_name(self.words.first()?).trim_start_matches('-');
        let runner = runner.trim_end_matches(|c: char| c.is_ascii_digit() || c == '.');
        let shell = is_shell(runner);
        if !shell && !READERS.contains(&runner) || shell && self.has_line() {
            return None;
        }
        let mut words = self.words[1..].iter();
        while let Some(word) = words.next() {
            match word.as_str() {
                // A line of code, or a module that stands in for a file.
                "-c" | "-e" | "--eval" | "-p" | "-r" if !shell => return None,
                "-m" => return words.next().map(|module| module.split('.').next().unwrap_or(module).to_string()),
                "-o" | "+o" | "-O" | "+O" | "--rcfile" | "--init-file" if shell => {
                    words.next();
                }
                word if word.starts_with(['-', '+']) => {}
                // The value of an option that isn't known here looks like no file.
                word if shell || word.contains(['/', '\\', '.']) => return Some(file_name(word).to_string()),
                _ => {}
            }
        }
        None
    }
}

/// The words of a program as macOS hands them out (`KERN_PROCARGS2`): how many, the program's path, padding, and
/// then one after the other, each with a zero behind it. The environment follows, which is nobody's business here.
#[cfg(any(target_os = "macos", test))]
pub fn words_in(area: &[u8]) -> Option<Vec<String>> {
    let (count, rest) = area.split_first_chunk::<4>()?;
    let count = usize::try_from(i32::from_ne_bytes(*count)).ok()?;
    let path = rest.iter().position(|&b| b == 0)?;
    let first = path + rest[path..].iter().position(|&b| b != 0)?;
    let words = rest[first..].split(|&b| b == 0).take(count.min(MOST_WORDS));
    Some(words.map(|word| String::from_utf8_lossy(word).into_owned()).collect())
}

/// Nobody's name stands further behind.
#[cfg(any(not(windows), test))]
pub const MOST_WORDS: usize = 32;

#[cfg(test)]
mod tests {
    use super::*;

    /// Programs one above the other, nearest first: each by its name and its words.
    fn above(all: &[(&str, &[&str])]) -> String {
        let program = |(name, words): &(&str, &[&str])| Program {
            name: name.to_string(),
            words: words.iter().map(|word| word.to_string()).collect(),
        };
        name_from(&all.iter().map(program).collect::<Vec<_>>())
    }

    #[test]
    fn a_script_is_called_by_its_file() {
        assert_eq!(above(&[("deploy.sh", &["/bin/bash", "./deploy.sh", "prod"]), ("zsh", &["-zsh"])]), "deploy.sh");
        assert_eq!(above(&[("bash", &["bash", "-eu", "/srv/jobs/nightly"]), ("cron", &["cron"])]), "nightly");
        assert_eq!(above(&[("bash", &["bash", "-o", "pipefail", "x.sh"])]), "x.sh");
        assert_eq!(above(&[("python3.12", &["python3.12", "-u", "train.py"])]), "train.py");
        assert_eq!(above(&[("node", &["node", "-r", "dotenv/config", "app.mjs"])]), "node", "-r may be code elsewhere");
        assert_eq!(above(&[("python3", &["/usr/bin/python3", "/usr/local/bin/backup"])]), "backup");
        assert_eq!(above(&[("python3", &["python3", "-W", "ignore", "x.py"])]), "x.py");
        assert_eq!(above(&[("python3", &["python3", "-m", "pytest.main"])]), "pytest");
        assert_eq!(above(&[("post-commit", &["/bin/sh", ".git/hooks/post-commit"]), ("git", &["git"])]), "post-commit");
    }

    #[test]
    fn who_runs_a_line_through_a_shell_is_the_sender() {
        let line = ["/bin/sh", "-c", "nobi notify done"];
        assert_eq!(above(&[("sh", &line), ("cron", &["/usr/sbin/cron", "-f"])]), "cron");
        assert_eq!(above(&[("sh", &line), ("make", &["make", "all"]), ("zsh", &["-zsh"])]), "make");
        assert_eq!(above(&[("zsh", &["zsh", "-c", "-l", "eval …"]), ("claude", &["claude"])]), "Claude Code");
        assert_eq!(above(&[("bash", &["bash", "-lc", "x"]), ("codex", &["/opt/codex/codex"])]), "Codex");
        assert_eq!(above(&[("sudo", &["sudo", "-u", "me", "nobi"]), ("x.sh", &["bash", "x.sh"])]), "x.sh");
        // An agent that is a script is still that agent.
        assert_eq!(above(&[("sh", &line), ("node", &["node", "/usr/local/bin/gemini"])]), "Gemini");
        // Each by the name its sessions have, whatever its program is called.
        for (program, name) in [("cursor-agent", "Cursor"), ("kilo", "Kilo"), ("command-code", "Command Code")] {
            assert_eq!(above(&[("sh", &line), (program, &[program])]), name);
        }
        assert_eq!(above(&[("sh", &line), ("cursor", &["cursor", "."])]), "cursor", "an editor's own terminal");
    }

    #[test]
    fn a_shell_somebody_types_into_is_itself_the_sender() {
        assert_eq!(above(&[("zsh", &["-zsh"]), ("login", &["login"]), ("Terminal", &[])]), "zsh");
        assert_eq!(above(&[("bash", &["bash", "--login"]), ("tmux: server", &["tmux"])]), "bash");
        assert_eq!(above(&[("fish", &["/usr/bin/fish"]), ("kitty", &["kitty"])]), "fish");
    }

    #[test]
    fn where_the_words_are_not_told_the_names_have_to_do() {
        // Windows: a shell under an agent runs a line for it, one in a window somebody types into.
        assert_eq!(above(&[("bash.exe", &[]), ("bash.exe", &[]), ("claude.exe", &[])]), "Claude Code");
        assert_eq!(above(&[("powershell.exe", &[]), ("WindowsTerminal.exe", &[])]), "powershell");
        assert_eq!(above(&[("python.exe", &[]), ("cmd.exe", &[])]), "python");
        assert_eq!(above(&[]), "");
        assert_eq!(above(&[("sh", &["sh", "-c", "x"])]), "sh", "nobody above it is known");
    }

    #[test]
    fn a_name_the_system_cut_is_read_from_the_first_word() {
        assert_eq!(above(&[("a-rather-long-n", &["/opt/x/a-rather-long-name"])]), "a-rather-long-name");
        assert_eq!(above(&[("npm run deploy", &["npm run deploy"])]), "npm run deploy");
        // Another first word is only what somebody wanted to be called.
        assert_eq!(above(&[("evil", &["/usr/bin/apt"])]), "evil");
    }

    #[test]
    fn macos_words_are_read_without_what_stands_behind_them() {
        let mut area = 3i32.to_ne_bytes().to_vec();
        area.extend(b"/bin/bash\0\0\0\0\0\0bash\0./deploy.sh\0prod\0SECRET=1\0PATH=/bin\0");
        assert_eq!(words_in(&area).unwrap(), ["bash", "./deploy.sh", "prod"]);
        for broken in [&b""[..], b"\x01\0", b"\x01\0\0\0/bin/sh", b"\xff\xff\xff\xff/bin/sh\0a\0"] {
            assert_eq!(words_in(broken), None, "{broken:?}");
        }
    }

    #[test]
    fn our_own_sender_has_a_name() {
        let name = name();
        assert!(!name.is_empty() && name.chars().count() <= MAX_NAME, "{name:?}");
    }
}
