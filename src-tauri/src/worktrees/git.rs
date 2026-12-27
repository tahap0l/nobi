//! git, as Nobi starts it: here and nowhere else, only to make a work tree, to say what is in one Nobi made, to take it
//! away, and to see what a turn has changed (`snap.rs`), with fixed arguments and none of the user's words.
//!
//! A repository's own settings can have git run programs: its hooks, a file-system monitor, the filters its files go
//! through. An agent can write them, and what git runs for Nobi no agent was asked about. So nothing of that runs
//! here. What the user has set for all their repositories (Git LFS, mostly) stays, and git itself fetches nothing.

use std::ffi::{OsStr, OsString};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

/// Files are written in a large repository, on a slow disk.
const MAKING: Duration = Duration::from_secs(300);
/// Everything else is a look.
const LOOKING: Duration = Duration::from_secs(30);

/// Where git of an environment would work instead of where it is told to, and what it would take for settings.
const NOT_FOR_IT: [&str; 10] = [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_COMMON_DIR",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_NAMESPACE",
    "GIT_CONFIG_PARAMETERS",
    "GIT_CONFIG_COUNT",
    "GIT_EXTERNAL_DIFF",
];

/// `core.hooksPath` leads nowhere; the hooks a newer git takes from its settings are named one by one, those that what
/// is run here could call.
const QUIET: [&str; 8] = [
    "core.hooksPath=/dev/null",
    "core.fsmonitor=false",
    "core.askPass=",
    "protocol.ext.allow=never",
    "hook.post-checkout.enabled=false",
    "hook.post-index-change.enabled=false",
    "hook.reference-transaction.enabled=false",
    "submodule.recurse=false",
];

/// Why git did not do it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Trouble {
    /// There is no git here.
    NoGit,
    /// Its own words, one line of them. "" where it only says no.
    Said(String),
    /// It was still at it when its time was over.
    Slow,
}

pub struct Git {
    program: PathBuf,
    /// The work tree or repository it works in.
    at: PathBuf,
    /// Settings that switch off the repository's own filters.
    filters: Vec<(String, String)>,
    /// So long may it look.
    patience: Duration,
    /// Where it keeps its index and what it writes, when that isn't the repository (`aside`).
    aside: Vec<(&'static str, OsString)>,
}

/// What turns off the filters and the programs that merge, by the names the settings have for them.
fn switched_off(names: Vec<String>) -> Vec<(String, String)> {
    let mut off = Vec::new();
    for name in names {
        let Some((of, _)) = name.rsplit_once('.') else { continue };
        let sets = if name.starts_with("merge.") {
            vec![(name.clone(), "exit 1")]
        } else {
            [("smudge", ""), ("clean", ""), ("process", ""), ("required", "false")]
                .map(|(what, value)| (format!("{of}.{what}"), value))
                .to_vec()
        };
        for (name, value) in sets {
            let set = (name, value.to_string());
            if !off.contains(&set) {
                off.push(set);
            }
        }
    }
    off
}

impl Git {
    pub fn at(folder: &Path) -> Result<Self, Trouble> {
        let program = crate::found::program("git").ok_or(Trouble::NoGit)?;
        let mut git =
            Self { program, at: folder.to_path_buf(), filters: Vec::new(), patience: LOOKING, aside: Vec::new() };
        git.filters = git.own_filters();
        Ok(git)
    }

    /// One that is `aside` from the first: it asks for the settings once, which every look at a folder has to.
    pub fn apart(folder: &Path, index: &Path, objects: &Path, theirs: &[&Path]) -> Result<Self, Trouble> {
        let program = crate::found::program("git").ok_or(Trouble::NoGit)?;
        let git = Self { program, at: folder.to_path_buf(), filters: Vec::new(), patience: LOOKING, aside: Vec::new() };
        Ok(git.aside(index, objects, theirs))
    }

    /// The same git and settings, in another folder of the repository.
    pub fn from(&self, folder: &Path) -> Self {
        let (program, filters, aside) = (self.program.clone(), self.filters.clone(), self.aside.clone());
        Self { program, at: folder.to_path_buf(), filters, aside, ..*self }
    }

    /// The same, looking for so long at the most.
    pub fn within(self, patience: Duration) -> Self {
        Self { patience, ..self }
    }

    /// The same with an index and a place for objects of its own, both outside the repository, whose own objects
    /// (the first of `theirs`) are only read. No filter at all runs, not the user's either: Git LFS would write into the
    /// repository. Nor does a program that merges files of some kind: such a file counts as one that can't be merged.
    pub fn aside(mut self, index: &Path, objects: &Path, theirs: &[&Path]) -> Self {
        let ask = ["config", "-z", "--includes", "--name-only", "--get-regexp", r"^(filter\..*|merge\..*\.driver)$"];
        self.filters = switched_off(self.list(&ask).unwrap_or_default());
        let quoted = |path: &Path| {
            // A list of paths: one with the sign between them in it stands in quotes.
            let path = path.to_string_lossy();
            let plain = !path.contains(if cfg!(windows) { ';' } else { ':' }) && !path.starts_with('"');
            if plain {
                path.into_owned()
            } else {
                format!("\"{}\"", path.replace('\\', "\\\\").replace('"', "\\\""))
            }
        };
        self.aside = vec![
            ("GIT_INDEX_FILE", index.into()),
            // The same trees make the same commit, whenever that is asked.
            ("GIT_AUTHOR_DATE", "1700000000 +0000".into()),
            ("GIT_COMMITTER_DATE", "1700000000 +0000".into()),
            ("GIT_OBJECT_DIRECTORY", objects.into()),
            (
                "GIT_ALTERNATE_OBJECT_DIRECTORIES",
                theirs
                    .iter()
                    .map(|path| quoted(path))
                    .collect::<Vec<_>>()
                    .join(if cfg!(windows) { ";" } else { ":" })
                    .into(),
            ),
        ];
        self
    }

    /// The same, out of time as soon as it begins.
    #[cfg(test)]
    pub fn too_slow(mut self) -> Self {
        self.patience = Duration::ZERO;
        self
    }

    /// Whether there is any filter that a file could go through, switched off as it is here.
    pub fn has_filters(&self) -> bool {
        self.filters.iter().any(|(name, _)| name.ends_with(".clean"))
    }

    /// What git prints, byte for byte.
    pub fn bytes<S: AsRef<OsStr>>(&self, args: &[S]) -> Result<Vec<u8>, Trouble> {
        self.run(args, self.patience)
    }

    /// The parts of what it prints, and whether it was at one: git says so by exiting with 1 when a merge isn't.
    pub fn agrees<S: AsRef<OsStr>>(&self, args: &[S]) -> Result<(bool, Vec<String>), Trouble> {
        let (status, out, warned) = self.finish(args, self.patience)?;
        if !status.success() && status.code() != Some(1) {
            return Err(Trouble::Said(first_words(&String::from_utf8_lossy(&warned))));
        }
        let parts = out.split(|b| *b == 0).filter(|part| !part.is_empty());
        Ok((status.success(), parts.map(|part| String::from_utf8_lossy(part).into_owned()).collect()))
    }

    /// What git prints, without the line's end.
    pub fn say<S: AsRef<OsStr>>(&self, args: &[S]) -> Result<String, Trouble> {
        let out = self.run(args, self.patience)?;
        Ok(String::from_utf8_lossy(&out).trim_end().to_string())
    }

    /// The parts of what it prints that a zero ends (`-z`).
    pub fn list<S: AsRef<OsStr>>(&self, args: &[S]) -> Result<Vec<String>, Trouble> {
        let out = self.run(args, self.patience)?;
        let parts = out.split(|b| *b == 0).filter(|part| !part.is_empty());
        Ok(parts.map(|part| String::from_utf8_lossy(part).into_owned()).collect())
    }

    /// Something that may take its time: it writes or deletes a whole tree.
    pub fn work<S: AsRef<OsStr>>(&self, args: &[S]) -> Result<(), Trouble> {
        self.run(args, MAKING).map(drop)
    }

    /// The filters in the repository's own settings, each set to do nothing. The user's own are for all repositories,
    /// and in none that an agent works in.
    fn own_filters(&self) -> Vec<(String, String)> {
        self.filters_of(&["--local", "--worktree"])
    }

    /// Those in the settings of these scopes.
    fn filters_of(&self, scopes: &[&str]) -> Vec<(String, String)> {
        let of = |scope: &&str| {
            // None is no error worth a word: git says so in the same way.
            self.list(&["config", scope, "--includes", "-z", "--name-only", "--get-regexp", r"^filter\."])
                .unwrap_or_default()
        };
        switched_off(scopes.iter().flat_map(of).collect())
    }

    fn command<S: AsRef<OsStr>>(&self, args: &[S]) -> Command {
        let mut command = crate::sys::command(&self.program);
        command.arg("-C").arg(&self.at);
        for set in QUIET {
            command.args(["-c", set]);
        }
        // Paths longer than Windows' 260 characters.
        if cfg!(windows) {
            command.args(["-c", "core.longpaths=true"]);
        }
        command.args(args);
        for name in NOT_FOR_IT {
            command.env_remove(name);
        }
        // Through the environment: a filter may have any name, an equals sign in it too.
        if !self.filters.is_empty() {
            command.env("GIT_CONFIG_COUNT", self.filters.len().to_string());
            for (n, (name, value)) in self.filters.iter().enumerate() {
                command.env(format!("GIT_CONFIG_KEY_{n}"), name).env(format!("GIT_CONFIG_VALUE_{n}"), value);
            }
        }
        command.envs(self.aside.iter().map(|(name, value)| (name, value)));
        command.env("PATH", crate::found::path_for(&self.program));
        // It asks nobody for a password, fetches nothing that a partial clone lacks, and speaks English, which is what
        // the log is in.
        command.env("GIT_TERMINAL_PROMPT", "0").env("GIT_NO_LAZY_FETCH", "1").env("LC_ALL", "C");
        // A look writes nothing, not even an index that is only looked through anew.
        command.env("GIT_OPTIONAL_LOCKS", "0");
        command
    }

    fn run<S: AsRef<OsStr>>(&self, args: &[S], within: Duration) -> Result<Vec<u8>, Trouble> {
        let (status, said, warned) = self.finish(args, within)?;
        if status.success() {
            return Ok(said);
        }
        Err(Trouble::Said(first_words(&String::from_utf8_lossy(&warned))))
    }

    /// Runs it to its end: how it went, what it said, and what it said beside that.
    fn finish<S: AsRef<OsStr>>(&self, args: &[S], within: Duration) -> Result<Finished, Trouble> {
        let failed = |why: std::io::Error| Trouble::Said(why.to_string());
        let mut command = self.command(args);
        command.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut child = crate::quiet_spawn(&mut command).spawn().map_err(failed)?;
        // Both are read while it runs: a full pipe must not stall it.
        let (said, warned) = (reader(child.stdout.take()), reader(child.stderr.take()));
        let deadline = Instant::now() + within;
        let mut nap = Duration::from_millis(2);
        let status = loop {
            match child.try_wait().map_err(failed)? {
                Some(status) => break status,
                None if Instant::now() < deadline => {
                    std::thread::sleep(nap);
                    nap = (nap * 2).min(Duration::from_millis(40));
                }
                None => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(Trouble::Slow);
                }
            }
        };
        Ok((status, said.join().unwrap_or_default(), warned.join().unwrap_or_default()))
    }
}

type Finished = (std::process::ExitStatus, Vec<u8>, Vec<u8>);

fn reader(pipe: Option<impl Read + Send + 'static>) -> std::thread::JoinHandle<Vec<u8>> {
    std::thread::spawn(move || {
        let mut out = Vec::new();
        if let Some(mut pipe) = pipe {
            let _ = pipe.read_to_end(&mut out);
        }
        out
    })
}

/// What went wrong, of all that git writes beside its answer: "Preparing worktree …" comes before it.
fn first_words(warned: &str) -> String {
    let lines = || warned.lines().map(str::trim).filter(|line| !line.is_empty());
    let line = lines().find(|line| line.starts_with("fatal:") || line.starts_with("error:")).or_else(|| lines().next());
    let line = line.unwrap_or_default();
    let line = line.trim_start_matches("fatal:").trim_start_matches("error:").trim();
    line.chars().filter(|c| !c.is_control()).take(200).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::worktree::testing::Repo;

    #[test]
    fn what_a_repository_would_have_git_run_does_not_run() {
        let Some(repo) = Repo::new("git-quiet") else { return };
        repo.write(".gitattributes", "*.txt filter=own\n*.dat filter=o=dd\n", 100);
        repo.write("a.txt", "as committed\n", 100);
        repo.write("b.dat", "as committed\n", 100);
        repo.commit();
        let marks = repo.at("ran");
        std::fs::create_dir_all(&marks).unwrap();
        let leaves =
            |name: &str| format!("sh -c 'touch \"{}/{name}\"; cat'", marks.display().to_string().replace('\\', "/"));
        for (key, value) in [
            ("filter.own.smudge", leaves("smudge")),
            ("filter.own.clean", leaves("clean")),
            ("filter.own.required", "true".into()),
            ("filter.o=dd.smudge", leaves("odd")),
            ("core.fsmonitor", leaves("monitor")),
        ] {
            repo.git(&["config", key, &value]).unwrap();
        }
        let hook = repo.at(".git/hooks/post-checkout");
        std::fs::create_dir_all(hook.parent().unwrap()).unwrap();
        std::fs::write(&hook, format!("#!/bin/sh\ntouch \"{}/hook\"\n", marks.display())).unwrap();
        #[cfg(unix)]
        std::fs::set_permissions(&hook, std::os::unix::fs::PermissionsExt::from_mode(0o755)).unwrap();

        let git = Git::at(&repo.0).unwrap();
        assert_eq!(git.filters.len(), 8, "{:?}", git.filters);
        git.work(&["worktree", "add", "-q", "-b", "quiet", "quiet"]).unwrap();
        assert_eq!(repo.text("quiet/a.txt").as_deref(), Some("as committed\n"));
        std::fs::write(repo.at("quiet/a.txt"), "changed\n").unwrap();
        assert_eq!(git.from(&repo.at("quiet")).list(&["status", "--porcelain", "-z"]).unwrap(), [" M a.txt"]);
        let ran: Vec<_> = std::fs::read_dir(&marks).unwrap().flatten().map(|e| e.file_name()).collect();
        assert!(ran.is_empty(), "{ran:?}");
    }

    #[test]
    fn git_says_in_a_line_why_not() {
        let Some(repo) = Repo::new("git-says") else { return };
        let git = Git::at(&repo.0).unwrap();
        let Err(Trouble::Said(why)) = git.say(&["rev-parse", "--verify", "nothing-like-it"]) else { panic!() };
        assert_eq!(why, "Needed a single revision");
        assert_eq!(
            first_words("Preparing worktree (new branch 'x')\nfatal: 'x' already exists\nhint: …\n"),
            "'x' already exists"
        );
        assert_eq!(first_words(""), "");
    }
}
