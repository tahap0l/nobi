//! Where the agents' sessions lie, and how a file is read that may be growing, cut short or half a gigabyte long.
//! Nothing here writes, locks or follows a link.

use std::fs::File;
use std::io::{BufRead, BufReader, ErrorKind, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use super::{Patterns, Reader, PATTERNS, READERS};

/// A longer line is passed over. Pictures stand in them as letters, and Gemini CLI wrote a whole talk in one.
const LONGEST: usize = 24 << 20;
/// What a line has taken beyond that is given back after it.
const KEPT: usize = 1 << 20;
/// So much is read at a time.
const PIECE: usize = 256 << 10;

/// Asked before each piece of work: whether it is still wanted. It tells at the same time that the disk answers.
pub type GoesOn<'a> = &'a dyn Fn() -> bool;

/// A session's file.
#[derive(Clone)]
pub struct Session {
    pub reader: &'static Reader,
    pub patterns: &'static Patterns,
    pub path: PathBuf,
    /// Its number, where the file's name says it.
    pub number: String,
    /// When something was last written to it, in milliseconds.
    pub changed: u64,
}

/// Where each of the agents keeps its sessions, in the order of `READERS`.
pub fn roots() -> Vec<PathBuf> {
    READERS.iter().map(|reader| (reader.root)()).collect()
}

/// All there are below `roots`, the one that was worked in last first.
pub fn sessions(roots: &[PathBuf], goes_on: GoesOn) -> Vec<Session> {
    let mut all = Vec::new();
    for ((reader, patterns), root) in READERS.iter().zip(PATTERNS.iter()).zip(roots) {
        // The agent's own folder may be a link, as people keep such things elsewhere.
        below(root, reader.folders, goes_on, &mut |path| {
            let named = path.file_name().and_then(|name| name.to_str()).and_then(reader.named);
            let Some(number) = named.map(String::from) else { return };
            // What a link leads to is not asked: what lies elsewhere is not what the agent has put there.
            let Ok(meta) = std::fs::symlink_metadata(&path) else { return };
            let changed = meta.modified().ok().and_then(|at| at.duration_since(UNIX_EPOCH).ok());
            if meta.is_file() && meta.len() > 0 {
                let changed = changed.map_or(0, |since| since.as_millis() as u64);
                all.push(Session { reader, patterns, path, number, changed });
            }
        });
    }
    all.sort_by_key(|session| std::cmp::Reverse(session.changed));
    all
}

/// Whether there is anything of this agent's at all.
pub fn has_any(reader: &Reader) -> bool {
    let mut any = false;
    below(&(reader.root)(), reader.folders, &|| true, &mut |path| {
        any |= path.file_name().and_then(|name| name.to_str()).and_then(reader.named).is_some();
    });
    any
}

/// The files as many folders below `dir` as the agent puts them; "*" is a folder of any name.
fn below(dir: &Path, folders: &[&str], goes_on: GoesOn, found: &mut dyn FnMut(PathBuf)) {
    for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        if !goes_on() {
            return;
        }
        // Of the entry itself: a link is neither a folder nor a file.
        let Ok(kind) = entry.file_type() else { continue };
        match folders.split_first() {
            Some((name, rest)) if kind.is_dir() && (*name == "*" || entry.file_name() == *name) => {
                below(&entry.path(), rest, goes_on, found);
            }
            None if kind.is_file() => found(entry.path()),
            _ => {}
        }
    }
}

/// A file, a line at a time.
pub struct Lines {
    from: BufReader<File>,
    line: Vec<u8>,
    at: u64,
    /// It is one document, whatever lines it has.
    whole: bool,
}

impl Lines {
    pub fn open(path: &Path, whole: bool) -> Option<Self> {
        let from = BufReader::with_capacity(PIECE, File::open(path).ok()?);
        Some(Self { from, line: Vec::new(), at: 0, whole })
    }

    pub fn line(&self) -> &[u8] {
        &self.line
    }

    /// The next line is the one that begins there.
    pub fn go_to(&mut self, begins: u64) -> Option<()> {
        self.at = self.from.seek(SeekFrom::Start(begins)).ok()?;
        Some(())
    }

    /// Goes to the next line and says where it begins. The last one may be half a line, which its agent is writing:
    /// whoever reads it finds out.
    pub fn next(&mut self, goes_on: GoesOn) -> Option<u64> {
        loop {
            let begins = self.at;
            self.line.clear();
            self.line.shrink_to(KEPT);
            let (mut fits, mut ended) = (true, false);
            while !ended {
                if !goes_on() {
                    return None;
                }
                let mut piece = match self.from.fill_buf() {
                    Ok(piece) => piece,
                    Err(why) if why.kind() == ErrorKind::Interrupted => continue,
                    Err(_) => return None,
                };
                if piece.is_empty() {
                    break;
                }
                let read = if self.whole {
                    self.line.extend_from_slice(piece);
                    piece.len()
                } else {
                    piece.read_until(b'\n', &mut self.line).ok()?
                };
                self.from.consume(read);
                self.at += read as u64;
                ended = !self.whole && self.line.last() == Some(&b'\n');
                if self.line.len() > LONGEST {
                    fits = false;
                    self.line.clear();
                }
            }
            if fits && !self.line.is_empty() {
                return Some(begins);
            }
            if !ended {
                return None;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn temp(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("nobi-past-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn lines(path: &Path, whole: bool) -> Vec<(u64, String)> {
        let mut lines = Lines::open(path, whole).unwrap();
        let mut all = Vec::new();
        while let Some(at) = lines.next(&|| true) {
            all.push((at, String::from_utf8_lossy(lines.line()).into_owned()));
        }
        all
    }

    #[test]
    fn a_file_is_read_as_far_as_it_has_come() {
        let dir = temp("lines");
        let file = dir.join("a.jsonl");
        std::fs::write(&file, "one\n\ntwo\nhalf").unwrap();
        let text = |all: &[(u64, String)]| all.iter().map(|(_, line)| line.clone()).collect::<Vec<_>>();
        assert_eq!(text(&lines(&file, false)), ["one\n", "\n", "two\n", "half"]);
        // Where a line begins it can be found again.
        let whole = std::fs::read(&file).unwrap();
        for (at, line) in lines(&file, false) {
            assert!(whole[at as usize..].starts_with(line.as_bytes()));
        }
        assert_eq!(text(&lines(&file, true)), ["one\n\ntwo\nhalf"]);
        // It grows while it is read.
        let mut reading = Lines::open(&file, false).unwrap();
        let first = reading.next(&|| true);
        std::fs::OpenOptions::new().append(true).open(&file).unwrap().write_all(b" a line\nmore\n").unwrap();
        let mut count = 1;
        while reading.next(&|| true).is_some() {
            count += 1;
        }
        assert_eq!((first, count), (Some(0), 5));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_line_without_an_end_is_passed_over_and_its_room_given_back() {
        let dir = temp("long");
        let file = dir.join("a.jsonl");
        let mut out = std::io::BufWriter::new(File::create(&file).unwrap());
        out.write_all(b"before\n").unwrap();
        for _ in 0..(LONGEST >> 20) + 2 {
            out.write_all(&[b'x'; 1 << 20]).unwrap();
        }
        out.write_all(b"\nafter\n").unwrap();
        out.flush().unwrap();
        let mut reading = Lines::open(&file, false).unwrap();
        let mut all = Vec::new();
        while reading.next(&|| true).is_some() {
            assert!(reading.line.capacity() <= 2 * KEPT, "{}", reading.line.capacity());
            all.push(reading.line().to_vec());
        }
        assert_eq!(all, [b"before\n".to_vec(), b"after\n".to_vec()]);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn it_ends_as_soon_as_nobody_wants_it_any_more() {
        let dir = temp("stop");
        let file = dir.join("a.jsonl");
        std::fs::write(&file, "one\ntwo\nthree\n").unwrap();
        let left = std::cell::Cell::new(2);
        let goes_on = || left.replace(left.get() - 1) > 0;
        let mut reading = Lines::open(&file, false).unwrap();
        assert!(reading.next(&goes_on).is_some() && reading.next(&goes_on).is_some());
        assert_eq!(reading.next(&goes_on), None);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn only_what_lies_where_the_agent_puts_it_is_found_and_no_link_is_followed() {
        let dir = temp("below");
        for path in [
            "root/a/chats/1.jsonl",
            "root/a/2.jsonl",
            "root/a/chats/deep/3.jsonl",
            "root/b/other/4.jsonl",
            "elsewhere/chats/5.jsonl",
        ] {
            let path = dir.join(path);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, "x").unwrap();
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::symlink;
            symlink(dir.join("elsewhere"), dir.join("root/c")).unwrap();
            symlink(dir.join("elsewhere/chats"), dir.join("root/b/chats")).unwrap();
            symlink(dir.join("elsewhere/chats/5.jsonl"), dir.join("root/a/chats/6.jsonl")).unwrap();
            // The way round: a walk that followed it would never end.
            symlink(dir.join("root"), dir.join("root/a/chats/again")).unwrap();
        }
        let found = |root: &Path, folders: &[&str]| {
            let mut all = Vec::new();
            below(root, folders, &|| true, &mut |path| {
                all.push(path.file_name().unwrap().to_string_lossy().into_owned())
            });
            all
        };
        assert_eq!(found(&dir.join("root"), &["*", "chats"]), ["1.jsonl"]);
        assert_eq!(found(&dir.join("root"), &["*"]), ["2.jsonl"]);
        assert!(found(&dir.join("nowhere"), &["*"]).is_empty());
        // The folder itself may be a link: the user has put it there.
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(dir.join("root"), dir.join("linked")).unwrap();
            assert_eq!(found(&dir.join("linked"), &["*", "chats"]), ["1.jsonl"]);
        }
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
