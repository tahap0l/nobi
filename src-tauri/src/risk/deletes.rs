// What a command is about to delete, as it lies on the disk now: for a second
// name to be given to it before it is gone (undo.rs). And where git is about to
// throw work away without naming it, which worktree.rs works out.
//
// This only has to be right about what it names. A variable, a command's output
// or a pattern that can't be followed is left out, and the delete goes on
// without a way back, as it always did. What is made again (remade.rs) is left
// out too: nobody wants `node_modules` back.

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use super::remade::made_again;
use super::shell::{self, Dialect, Thrown};
use super::{expand_braces, glob_matches, is_absolute, leads_to};

/// Things one command may name, patterns worked out. More is no delete by hand.
const MOST: usize = 5_000;
/// Folders gone through for a `find … -delete`.
const MOST_FOLDERS: usize = 2_000;

/// Whether the command does more to its files than delete them: then a second
/// name of the same file would lose its content with it.
const SPOILS: &[&str] = &["truncate", "dd", "tee", ">", "cp", "sed", "set-content", "out-file", "clear-content"];

#[derive(Debug, Clone, Default)]
pub struct Deletes {
    pub paths: Vec<PathBuf>,
    /// The files' content may be written over first (`SPOILS`).
    pub spoils: bool,
    /// The folders git throws work away in.
    pub discards: Vec<(PathBuf, Thrown)>,
}

/// The files, folders and links the command deletes that are there now.
pub(crate) fn deletes(cmd: &str, dialect: Dialect, cwd: &str, home: &str) -> Deletes {
    let mut paths: Vec<PathBuf> = Vec::new();
    let mut seen: HashSet<PathBuf> = HashSet::new();
    let mut add = |path: PathBuf| {
        if paths.len() < MOST
            && exists(&path)
            && !made_again(&path.to_string_lossy(), cwd, home)
            && !seen.contains(&path)
        {
            seen.insert(path.clone());
            paths.push(path);
        }
    };
    let mut destroyed: Vec<PathBuf> = Vec::new();
    let mut discards: Vec<(PathBuf, Thrown)> = Vec::new();
    for reading in shell::readings(cmd, dialect) {
        for discard in shell::discards(&reading.pipes, cwd) {
            let there = |name: &String| exists(Path::new(&leads_to(name, home)));
            let here = (PathBuf::from(leads_to(&discard.dir, home)), discard.what);
            if (discard.names.is_empty() || discard.names.iter().any(there)) && !discards.contains(&here) {
                discards.push(here);
            }
        }
        for (target, destroys) in shell::deletes(&reading.pipes, cwd) {
            let target = leads_to(&target, home);
            // `find`'s own `{}` is what it found, which is read below.
            if target.contains("{}") {
                continue;
            }
            for path in expand_braces(&target).iter().flat_map(|t| expand(t)) {
                if destroys {
                    destroyed.push(path);
                } else {
                    add(path);
                }
            }
        }
        for sweep in shell::sweeps(&reading.pipes, cwd) {
            // By name only; a path pattern or none at all is `find`'s own business.
            if !sweep.writes && !sweep.names.is_empty() && sweep.paths.is_empty() {
                for (_, start) in &sweep.starts {
                    found(Path::new(&leads_to(start, home)), &sweep.names).into_iter().for_each(&mut add);
                }
            }
        }
    }
    // Whoever shreds a file wants nothing of it left, least of all a copy.
    paths.retain(|p| !destroyed.iter().any(|gone| p.starts_with(gone) || gone.starts_with(p)));
    // A folder and something in it are one delete.
    paths.retain(|p| !p.ancestors().skip(1).any(|folder| seen.contains(folder)));
    let words = cmd.to_ascii_lowercase();
    let spoils = SPOILS.iter().any(|w| match *w {
        ">" => words.replace("2>", "").replace(">&", "").replace("> /dev/null", "").contains('>'),
        word => words.split(|c: char| !c.is_alphanumeric() && c != '-').any(|part| part == word),
    });
    Deletes { paths, spoils, discards }
}

/// A path with its patterns worked out against the disk, part by part. One that
/// still has something for a shell to fill in names nothing.
fn expand(path: &str) -> Vec<PathBuf> {
    if !is_absolute(path) || path.contains(['$', '`', '%', '\0']) {
        return Vec::new();
    }
    let path = Path::new(path);
    let mut at = vec![PathBuf::new()];
    for part in path.components() {
        let name = part.as_os_str().to_string_lossy();
        let is_name = matches!(part, std::path::Component::Normal(_));
        if part == std::path::Component::ParentDir {
            return Vec::new();
        }
        if !is_name || !name.contains(['*', '?', '[']) || at.iter().any(|dir| exists(&dir.join(part.as_os_str()))) {
            at.iter_mut().for_each(|dir| dir.push(part.as_os_str()));
            continue;
        }
        let mut next = Vec::new();
        for dir in &at {
            for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
                let file = entry.file_name();
                let file = file.to_string_lossy();
                // Like a shell's: a hidden name only where the pattern says so.
                if (!file.starts_with('.') || name.starts_with('.')) && glob_matches(&name, &file) {
                    next.push(entry.path());
                }
                if next.len() >= MOST {
                    break;
                }
            }
        }
        at = next;
    }
    at
}

fn exists(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok()
}

/// The files below `start` whose name matches every pattern. Links are not
/// followed, as `find` doesn't.
fn found(start: &Path, names: &[String]) -> Vec<PathBuf> {
    let mut files = Vec::new();
    if !is_absolute(&start.to_string_lossy()) {
        return files;
    }
    let mut todo = vec![start.to_path_buf()];
    let mut seen = 0;
    while let Some(dir) = todo.pop() {
        seen += 1;
        if seen > MOST_FOLDERS || files.len() >= MOST {
            break;
        }
        for entry in std::fs::read_dir(&dir).into_iter().flatten().flatten() {
            let name = entry.file_name();
            let name = name.to_string_lossy();
            let folder = entry.file_type().is_ok_and(|t| t.is_dir());
            if names.iter().all(|n| glob_matches(n, &name)) {
                files.push(entry.path());
            } else if folder && !matches!(&*name, "node_modules" | ".git") {
                todo.push(entry.path());
            }
        }
    }
    files
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Folder(PathBuf);

    impl Folder {
        fn new(name: &str) -> Self {
            // Below the build's folder: all is made again in the temporary one.
            let root = Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("target")
                .join(format!("deletes-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&root);
            for dir in ["src/old", "node_modules/x", "logs", "docs"] {
                std::fs::create_dir_all(root.join(dir)).unwrap();
            }
            for file in
                ["src/old/a.ts", "src/b.ts", "logs/1.log", "logs/2.log", "logs/keep.txt", "docs/x.md", ".env", "n.txt"]
            {
                std::fs::write(root.join(file), file).unwrap();
            }
            let root = std::fs::canonicalize(root).unwrap();
            Self(PathBuf::from(root.to_string_lossy().trim_start_matches(r"\\?\")))
        }

        /// What `cmd` deletes, from this folder, sorted.
        fn gone(&self, cmd: &str) -> Vec<String> {
            let cwd = self.0.to_string_lossy();
            let mut names: Vec<String> = deletes(cmd, Dialect::Posix, &cwd, "/home/dev")
                .paths
                .iter()
                .map(|p| p.strip_prefix(&self.0).unwrap().to_string_lossy().replace('\\', "/"))
                .collect();
            names.sort();
            names
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn what_a_command_deletes_is_named_as_it_lies_on_the_disk() {
        let f = Folder::new("named");
        for (cmd, gone) in [
            ("rm -rf src/old", &["src/old"][..]),
            ("rm n.txt docs/x.md", &["docs/x.md", "n.txt"]),
            ("cd src && rm -rf old b.ts", &["src/b.ts", "src/old"]),
            ("rm logs/*.log", &["logs/1.log", "logs/2.log"]),
            ("rm -f logs/?.log missing.txt", &["logs/1.log", "logs/2.log"]),
            ("rm {n.txt,docs/x.md}", &["docs/x.md", "n.txt"]),
            ("rm -rf src src/old", &["src"]),
            ("find . -name '*.log' -delete", &["logs/1.log", "logs/2.log"]),
            ("find logs -name '*.log' -exec rm {} +", &["logs/1.log", "logs/2.log"]),
            ("npm test && rm .env", &[".env"]),
            // A shell leaves hidden files out of a star.
            ("rm -rf *", &["docs", "logs", "n.txt", "src"]),
            // Made again, or nothing that is there.
            ("rm -rf node_modules", &[]),
            ("rm -rf nowhere", &[]),
            // Nothing to be sure of.
            ("rm -rf \"$DIR\"", &[]),
            ("rm -rf $(cat list)", &[]),
            ("ls -la", &[]),
            ("echo rm n.txt", &[]),
            ("git rm n.txt", &[]),
            // Meant to leave nothing.
            ("shred -u n.txt", &[]),
            ("shred n.txt && rm n.txt docs/x.md", &["docs/x.md"]),
        ] {
            assert_eq!(f.gone(cmd), gone, "{cmd}");
        }
    }

    #[test]
    fn git_commands_that_throw_work_away_are_known_with_their_folder() {
        let f = Folder::new("discards");
        let found = |cmd: &str| -> Vec<(String, Thrown)> {
            deletes(cmd, Dialect::Posix, &f.0.to_string_lossy(), "/home/dev")
                .discards
                .iter()
                .map(|(dir, what)| (dir.strip_prefix(&f.0).unwrap().to_string_lossy().into_owned(), *what))
                .collect()
        };
        let changes = |dir: &str| vec![(dir.to_string(), Thrown::Changes)];
        let unknown = |ignored| vec![(String::new(), Thrown::Unknown { ignored })];
        for cmd in [
            "git reset --hard",
            "git reset --hard origin/main",
            "git fetch && git reset --hard HEAD~2",
            "git checkout -- .",
            "git checkout .",
            "git checkout HEAD -- src/b.ts",
            "git checkout n.txt",
            "git checkout -f main",
            "git switch --discard-changes main",
            "git restore .",
            "git restore src/b.ts",
            "git restore --staged --worktree .",
            "git rm -rf src",
            "git rebase --abort",
        ] {
            assert_eq!(found(cmd), changes(""), "{cmd}");
        }
        assert_eq!(found("git -C src reset --hard"), changes("src"));
        assert_eq!(found("cd src && git checkout -- old"), changes("src"));
        assert_eq!(found("git clean -fd"), unknown(false));
        assert_eq!(found("git clean -fdx"), unknown(true));
        assert_eq!(found("git reset --hard && git clean -fd").len(), 2);
        for cmd in [
            "git status",
            "git reset HEAD~1",
            "git reset --soft HEAD~1",
            "git checkout main",
            "git checkout -b new",
            "git switch main",
            "git restore --staged .",
            "git clean -n",
            "git clean -fdn",
            "git rm n.txt",
            "git rm -r --cached src",
            "git stash",
            "git commit -m 'git reset --hard'",
            "git --git-dir=/srv/other.git reset --hard",
        ] {
            assert_eq!(found(cmd), [], "{cmd}");
        }
    }

    #[test]
    fn a_command_that_spoils_its_files_first_is_known() {
        let f = Folder::new("spoils");
        let spoils = |cmd: &str| deletes(cmd, Dialect::Posix, &f.0.to_string_lossy(), "/home/dev").spoils;
        for cmd in ["truncate -s 0 n.txt && rm n.txt", "echo > n.txt; rm n.txt", "cp /dev/null n.txt; rm n.txt"] {
            assert!(spoils(cmd), "{cmd}");
        }
        for cmd in ["rm n.txt", "rm -rf src/old 2>/dev/null", "rm n.txt > /dev/null 2>&1", "rm n.txt && npm test"] {
            assert!(!spoils(cmd), "{cmd}");
        }
    }

    #[test]
    fn powershell_s_ways_are_read_too() {
        let f = Folder::new("posh");
        let cwd = f.0.to_string_lossy();
        let gone = |cmd: &str| deletes(cmd, Dialect::PowerShell, &cwd, "/home/dev").paths.len();
        assert_eq!(gone("Remove-Item -Recurse -Force src"), 1);
        assert_eq!(gone("Remove-Item n.txt -ErrorAction SilentlyContinue"), 1);
        assert_eq!(gone("Remove-Item logs/*.log"), 2);
        assert_eq!(gone("Remove-Item -Recurse $env:TEMP"), 0);
    }
}
