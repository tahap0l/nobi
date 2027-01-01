//! The machines of the user's: the names in their `~/.ssh/config`.
//!
//! Only names are read, `Host` lines and the files they `Include`. What stands below a name is ssh's business; asking it
//! (`ssh -G`) would run whatever a `Match exec` says. A name is offered and nothing more: none is called before the user
//! has picked it. Whoever only keeps repositories there (`User git`) has no agents.

use std::path::{Path, PathBuf};

use super::machine::is_name;

/// Names at most, and files: a config of thousands of machines is looked through by typing.
const MOST_NAMES: usize = 500;
const MOST_FILES: usize = 64;
/// How deep a file may lead to another, as ssh has it.
const DEEPEST: usize = 16;
/// Longest file.
const LARGEST: u64 = 1 << 20;

/// The names, in the user's order, each once.
pub fn names(home: &Path) -> Vec<String> {
    let mut reading = Reading { home, names: Vec::new(), files: 0, block: Vec::new(), is_git: false };
    reading.file(&home.join(".ssh").join("config"), 0);
    reading.names.truncate(MOST_NAMES);
    reading.names
}

struct Reading<'a> {
    home: &'a Path,
    names: Vec<String>,
    files: usize,
    /// The names of the block that is being read, and whether it is one of a place for repositories.
    block: Vec<String>,
    is_git: bool,
}

impl Reading<'_> {
    fn file(&mut self, path: &Path, depth: usize) {
        let small = std::fs::metadata(path).is_ok_and(|meta| meta.is_file() && meta.len() <= LARGEST);
        if !small || depth > DEEPEST || self.files >= MOST_FILES {
            return;
        }
        self.files += 1;
        let Ok(text) = std::fs::read(path) else { return };
        for line in String::from_utf8_lossy(&text).lines() {
            self.line(line, depth);
        }
        // What a file begins ends with it.
        self.over();
    }

    fn line(&mut self, line: &str, depth: usize) {
        let words = words(line);
        let Some((key, words)) = words.split_first() else { return };
        match key.to_ascii_lowercase().as_str() {
            "host" => {
                self.over();
                // `*.example.com` and `!old` are no machines.
                self.block = words.iter().filter(|word| is_name(word)).cloned().collect();
            }
            "match" => self.over(),
            "user" if words.first().is_some_and(|user| user == "git") => self.is_git = true,
            // One inside a machine's own block holds for that machine, and names no other.
            "include" if self.block.is_empty() => {
                let files: Vec<PathBuf> = words.iter().flat_map(|word| self.files_of(word)).collect();
                files.iter().for_each(|file| self.file(file, depth + 1));
            }
            _ => {}
        }
    }

    /// The block is read.
    fn over(&mut self) {
        let block = std::mem::take(&mut self.block);
        if !std::mem::take(&mut self.is_git) {
            for name in block {
                if !self.names.contains(&name) {
                    self.names.push(name);
                }
            }
        }
    }

    /// The files an `Include` means: from the home folder, from `~/.ssh`, or whole, with `*` and `?` in any part.
    fn files_of(&self, word: &str) -> Vec<PathBuf> {
        // Looking at a folder of another computer's would sign in there, and nobody has asked for anything yet.
        let elsewhere = cfg!(windows) && (word.starts_with("\\\\") || word.starts_with("//"));
        if elsewhere || word.contains('$') || word.contains('%') {
            return Vec::new();
        }
        let path = match word.strip_prefix("~/") {
            Some(rest) => self.home.join(rest),
            None => self.home.join(".ssh").join(word),
        };
        let mut found = vec![PathBuf::new()];
        for part in &path {
            let name = part.to_string_lossy();
            if !name.contains(['*', '?']) {
                found.iter_mut().for_each(|path| path.push(part));
                continue;
            }
            found = found.iter().flat_map(|folder| matches(folder, &name)).take(MOST_FILES).collect();
        }
        found
    }
}

/// What in `folder` is called like `pattern`, in the order of the names, as ssh takes them.
fn matches(folder: &Path, pattern: &str) -> Vec<PathBuf> {
    let Ok(all) = std::fs::read_dir(folder) else { return Vec::new() };
    let names = all.flatten().take(4_096).map(|entry| entry.file_name().to_string_lossy().into_owned());
    // A hidden one has to be meant.
    let mut names: Vec<String> =
        names.filter(|name| (pattern.starts_with('.') || !name.starts_with('.')) && is_like(name, pattern)).collect();
    names.sort();
    names.into_iter().map(|name| folder.join(name)).collect()
}

/// `*` stands for anything, `?` for one sign.
fn is_like(name: &str, pattern: &str) -> bool {
    let (name, pattern): (Vec<char>, Vec<char>) = (name.chars().collect(), pattern.chars().collect());
    let (mut n, mut p) = (0, 0);
    // Where the last `*` stood, and how much of the name it has taken.
    let mut star: Option<(usize, usize)> = None;
    while n < name.len() {
        if pattern.get(p) == Some(&'*') {
            star = Some((p, n));
            p += 1;
        } else if pattern.get(p).is_some_and(|sign| *sign == '?' || *sign == name[n]) {
            (n, p) = (n + 1, p + 1);
        } else if let Some((at, taken)) = star {
            star = Some((at, taken + 1));
            (n, p) = (taken + 1, at + 1);
        } else {
            return false;
        }
    }
    pattern[p..].iter().all(|sign| *sign == '*')
}

/// A line's words as ssh reads them: `Host a b`, `Host=a`, `Host "a"`. What stands behind a `#` is for people.
fn words(line: &str) -> Vec<String> {
    let mut words = Vec::new();
    let mut rest = line.trim_start();
    while let Some(first) = rest.chars().next() {
        if first == '#' {
            break;
        }
        let (word, after) = match rest.strip_prefix('"') {
            Some(quoted) => quoted.split_once('"').unwrap_or((quoted, "")),
            None => {
                let ends = |c: char| c.is_whitespace() || (c == '=' && words.is_empty());
                rest.split_at(rest.find(ends).unwrap_or(rest.len()))
            }
        };
        words.push(word.to_string());
        rest = after.trim_start();
        // One sign between the key and its words.
        if words.len() == 1 {
            rest = rest.strip_prefix('=').unwrap_or(rest).trim_start();
        }
    }
    words
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Home(PathBuf);

    impl Home {
        fn new(tag: &str, files: &[(&str, &str)]) -> Self {
            let home = std::env::temp_dir().join(format!("nobi-names-{tag}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&home);
            for (name, text) in files {
                let path = home.join(name);
                std::fs::create_dir_all(path.parent().unwrap()).unwrap();
                std::fs::write(path, text).unwrap();
            }
            Self(home)
        }
    }

    impl Drop for Home {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn names_are_read_as_ssh_reads_them() {
        let config = r#"
# Host commented
Host prod web-1
  HostName 10.0.0.7
  User deploy
HOST = staging # the old one
  ProxyJump prod
Host "db.example.com"
  Port 2222
Host *.example.com !old ?x 10.0.0.*
  ForwardAgent yes
Host prod
  Port 22
Host github.com
  User git
  IdentityFile ~/.ssh/git
Match exec "touch /tmp/never"
  User git
Host last
Host *
  ServerAliveInterval 30
"#;
        let home = Home::new("read", &[(".ssh/config", config)]);
        assert_eq!(names(&home.0), ["prod", "web-1", "staging", "db.example.com", "last"]);
        assert!(names(&home.0.join("nowhere")).is_empty());
    }

    #[test]
    fn what_could_be_more_than_a_name_is_none() {
        let config = "Host -oProxyCommand=touch good\nHost $(ls) a;b `id` ok\nHost user@prod\nHost ..\\x\n";
        let home = Home::new("odd", &[(".ssh/config", config)]);
        assert_eq!(names(&home.0), ["good", "ok"]);
    }

    #[test]
    fn files_that_are_included_are_read_in_their_place() {
        let home = Home::new(
            "include",
            &[
                (".ssh/config", "Include conf.d/*.conf ~/work/ssh\nHost mine\n  Include never\nHost z\n"),
                (".ssh/conf.d/20.conf", "Host b\n"),
                (".ssh/conf.d/10.conf", "Host a\n"),
                (".ssh/conf.d/.hidden.conf", "Host hidden\n"),
                (".ssh/conf.d/notes.txt", "Host notes\n"),
                (".ssh/never", "Host never\n"),
                ("work/ssh", "Host work\n"),
            ],
        );
        assert_eq!(names(&home.0), ["a", "b", "work", "mine", "z"]);
        // A circle ends, and each name is there once.
        std::fs::write(home.0.join(".ssh/conf.d/10.conf"), "Include config\nHost a\n").unwrap();
        let mut all = names(&home.0);
        all.sort();
        assert_eq!(all, ["a", "b", "mine", "work", "z"]);
        let absolute = home.0.join("work/ssh").display().to_string().replace('\\', "/");
        std::fs::write(home.0.join(".ssh/config"), format!("Include \"{absolute}\" ${{HOME}}/x\n")).unwrap();
        assert_eq!(names(&home.0), ["work"]);
    }

    #[test]
    fn a_huge_config_has_an_end() {
        let many: String = (0..2_000).map(|n| format!("Host h{n}\n")).collect();
        let home = Home::new("many", &[(".ssh/config", &many), (".ssh/large", &"#\n".repeat(600_000))]);
        assert_eq!(names(&home.0).len(), MOST_NAMES);
        std::fs::write(home.0.join(".ssh/config"), "Include large\nHost a\n").unwrap();
        assert_eq!(names(&home.0), ["a"]);
    }

    #[test]
    fn a_pattern_is_what_it_looks_like() {
        for (name, pattern) in
            [("a.conf", "*.conf"), ("10-a.conf", "??-*.conf"), ("abc", "a*c"), ("a", "*"), ("aXbXc", "a*b*c")]
        {
            assert!(is_like(name, pattern), "{name} {pattern}");
        }
        for (name, pattern) in [("a.txt", "*.conf"), ("ab", "?"), ("abcd", "a*c"), ("", "?")] {
            assert!(!is_like(name, pattern), "{name} {pattern}");
        }
    }
}
