//! What Nobi has another machine do: look, put the relay there, take it away again, and the relay's own two words.
//!
//! Each of them is a constant. What differs from call to call (a number, a size, the names of settings files) comes
//! behind it, as words that mean nothing to a shell. The user's login shell there gets one line, whichever shell that
//! is: in it stands `sh` with the script between single quotes, and no script has a quote, a backslash before one, an
//! exclamation mark or a second line in it.
//!
//! What comes back begins with the number of the call, so that nothing a shell has to say of its own is taken for it,
//! and it is believed only as far as it goes: a text for the user to look at, or a word out of a few.

use serde_json::{json, Value};

use super::line::folder;

/// Where the relay lies there, in the words of a shell. The engine knows the folder (`SELF_DIRS` in risk.rs).
macro_rules! relay {
    () => {
        "$HOME/.local/share/nobi/far/bin/nobi-hook"
    };
}

const SERVE: &str = concat!("exec \"", relay!(), "\" serve \"$1\"");
const WRITE: &str = concat!("exec \"", relay!(), "\" there write \"$1\"");

/// Writes nothing. Whose machine it is, whether our relay is there, or a Nobi of its own, and the settings files
/// named, each as it stands.
const LOOK: &str = concat!(
    "n=$1; shift; echo \"nobi-look 1 $n\"; ",
    "echo \"system $(uname -s)\"; echo \"machine $(uname -m)\"; echo \"uid $(id -u)\"; echo \"home $HOME\"; ",
    "r=\"",
    relay!(),
    "\"; if [ -x \"$r\" ]; then echo \"relay $(\"$r\" --version 2>/dev/null)\"; fi; ",
    "if [ -S \"$HOME/.local/state/nobi/nobi.sock\" ]; then echo nobi; fi; ",
    "for f in \"$@\"; do p=\"$HOME/$f\"; ",
    "if [ -f \"$p\" ] && [ -r \"$p\" ]; then s=$(( $(wc -c < \"$p\") )); ",
    "if [ \"$s\" -gt 1048576 ]; then echo \"large $f\"; ",
    "else echo \"file $s $f\"; head -c \"$s\" \"$p\"; echo; fi; ",
    "elif [ -e \"$p\" ]; then echo \"other $f\"; ",
    "elif [ -d \"${p%/*}\" ]; then echo \"none $f\"; ",
    "else echo \"away $f\"; fi; done; echo \"over $n\"",
);

/// Takes the relay from its input and puts it in its place, once it has all of it and has seen it run there.
const PUT: &str = concat!(
    "n=$1; s=$2; r=\"",
    relay!(),
    "\"; d=\"${r%/*}\"; t=\"$r.$$\"; umask 077; ",
    "no() { rm -f \"$t\"; echo \"nobi-put 1 $n no $1\"; exit 1; }; ",
    "mkdir -p \"$d\" && cat > \"$t\" || no write; ",
    "[ $(( $(wc -c < \"$t\") )) = \"$s\" ] || no short; ",
    // A shell runs an empty file, too, and is content with it.
    "chmod 700 \"$t\" && v=$(\"$t\" --version 2>/dev/null) || no run; ",
    "case \"$v\" in \"nobi \"?*) ;; *) no run ;; esac; ",
    "mv -f \"$t\" \"$r\" || no write; echo \"nobi-put 1 $n done $v\"",
);

/// Takes it away, and its folders if nothing else is in them.
const TAKE: &str = concat!(
    "n=$1; r=\"",
    relay!(),
    "\"; rm -f \"$r\"; d=\"$HOME/.local/share/nobi\"; rmdir \"$d/far/bin\" \"$d/far\" \"$d\" 2>/dev/null; ",
    "if [ -e \"$r\" ]; then echo \"nobi-take 1 $n no\"; else echo \"nobi-take 1 $n done\"; fi",
);

/// The largest settings file that is looked at, as the script has it.
const LARGEST: usize = 1 << 20;

/// Something a machine is to do.
#[derive(Debug, PartialEq)]
pub struct Order {
    script: &'static str,
    words: Vec<String>,
}

/// A word that means itself to every shell.
fn is_plain(word: &str) -> bool {
    !word.is_empty()
        && !word.starts_with('-')
        && word.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-/".contains(&b))
}

impl Order {
    fn new(script: &'static str, words: &[&str]) -> Option<Self> {
        let words: Vec<String> = words.iter().map(|word| word.to_string()).collect();
        words.iter().all(|word| is_plain(word)).then_some(Self { script, words })
    }

    /// Opens the door there and passes on what comes through it.
    pub fn serve(number: &str) -> Option<Self> {
        Self::new(SERVE, &[number])
    }

    /// Looks at the settings files `files`, each named from the home folder on.
    pub fn look(number: &str, files: &[&str]) -> Option<Self> {
        let down = files.iter().all(|file| !file.starts_with('/') && file.split('/').all(|part| part != ".."));
        down.then(|| Self::new(LOOK, &[&[number][..], files].concat())).flatten()
    }

    /// Takes a relay of `size` bytes from its input.
    pub fn put(number: &str, size: usize) -> Option<Self> {
        Self::new(PUT, &[number, &size.to_string()])
    }

    pub fn take(number: &str) -> Option<Self> {
        Self::new(TAKE, &[number])
    }

    /// Takes what is to be written from its input (`wish`).
    pub fn write(number: &str) -> Option<Self> {
        Self::new(WRITE, &[number])
    }

    /// For the login shell of an account.
    pub fn line(&self) -> String {
        format!("exec sh -c '{}' sh {}", self.script, self.words.join(" "))
    }

    /// For a program that takes words.
    pub fn words(&self) -> Vec<&str> {
        ["sh", "-c", self.script, "sh"].into_iter().chain(self.words.iter().map(String::as_str)).collect()
    }
}

/// A settings file there.
#[derive(Debug, PartialEq)]
pub enum There {
    Text(Vec<u8>),
    /// Too large to be one, or something that can't be read as a file.
    Strange,
    /// There is none, and the agent's folder is there.
    Missing,
    /// The agent has never been there.
    Nobody,
}

/// What a look has found.
#[derive(Debug, PartialEq)]
pub struct Look {
    /// `uname -s` and `uname -m`.
    pub system: String,
    pub machine: String,
    pub uid: u32,
    pub home: String,
    /// The version of our relay, where there is one that runs.
    pub relay: Option<String>,
    /// A Nobi of its own runs there.
    pub own: bool,
    /// In the order they were asked for.
    pub files: Vec<There>,
}

/// Takes one line after the other, or so many bytes.
struct Rest<'a>(&'a [u8]);

impl<'a> Rest<'a> {
    fn line(&mut self) -> Option<&'a [u8]> {
        let end = self.0.iter().position(|&b| b == b'\n')?;
        let line = &self.0[..end];
        self.0 = &self.0[end + 1..];
        Some(line)
    }

    fn text(&mut self) -> Option<&'a str> {
        std::str::from_utf8(self.line()?).ok()
    }

    /// The line `<word> …`, if it is the next one.
    fn after(&mut self, word: &str) -> Option<&'a str> {
        let before = self.0;
        let rest = self.text().and_then(|line| line.strip_prefix(word)?.strip_prefix(' '));
        if rest.is_none() {
            self.0 = before;
        }
        rest
    }

    fn bytes(&mut self, n: usize) -> Option<&'a [u8]> {
        let (bytes, rest) = self.0.split_at_checked(n)?;
        self.0 = rest;
        Some(bytes)
    }
}

/// What stands behind the line that begins with `word`, a version and the number of the call.
fn answer<'a>(said: &'a [u8], word: &str, number: &str) -> Option<(&'a str, Rest<'a>)> {
    let begins = format!("{word} 1 {number}");
    let mut rest = Rest(said);
    loop {
        let line = rest.line()?;
        if let Some(more) = line.strip_prefix(begins.as_bytes()) {
            let more = std::str::from_utf8(more).ok()?;
            return Some((more.strip_prefix(' ').unwrap_or(more), rest));
        }
    }
}

/// Reads what `Order::look` has brought. None: it isn't whole, or not what was asked for, and nothing follows from it.
pub fn looked(said: &[u8], number: &str, files: &[&str]) -> Option<Look> {
    let (_, mut rest) = answer(said, "nobi-look", number)?;
    let word = |text: &str| (text.len() <= 64 && text.chars().all(|c| !c.is_control())).then(|| text.to_string());
    let system = word(rest.after("system")?)?;
    let machine = word(rest.after("machine")?)?;
    let uid = rest.after("uid")?.parse().ok()?;
    let home = folder(rest.after("home")?)?;
    let relay = rest.after("relay").and_then(version);
    let own = rest.0.starts_with(b"nobi\n");
    if own {
        rest.line();
    }
    let found = files.iter().map(|file| one(&mut rest, file)).collect::<Option<Vec<_>>>()?;
    (rest.after("over")? == number).then_some(Look { system, machine, uid, home, relay, own, files: found })
}

/// What a relay says of itself (`nobi --version`).
fn version(said: &str) -> Option<String> {
    let version = said.strip_prefix("nobi ")?;
    let plain =
        (1..=32).contains(&version.len()) && version.bytes().all(|b| b.is_ascii_alphanumeric() || b".+-".contains(&b));
    plain.then(|| version.to_string())
}

fn one(rest: &mut Rest, file: &str) -> Option<There> {
    let (what, name) = rest.text()?.split_once(' ')?;
    if what == "file" {
        let (size, name) = name.split_once(' ')?;
        let size = size.parse::<usize>().ok().filter(|size| *size <= LARGEST)?;
        let text = rest.bytes(size)?.to_vec();
        return (name == file && rest.line()?.is_empty()).then_some(There::Text(text));
    }
    let there = match what {
        "large" | "other" => There::Strange,
        "none" => There::Missing,
        "away" => There::Nobody,
        _ => return None,
    };
    (name == file).then_some(there)
}

/// Why something wasn't put, written or taken away.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum No {
    /// The file is no longer what the user was shown.
    Changed,
    /// The account may not write there.
    Denied,
    /// There is no room.
    Full,
    /// What was put there doesn't run on that machine.
    CannotRun,
    /// It didn't work, or nobody knows whether it did.
    Failed,
}

/// The version of the relay that is there now.
pub fn put(said: &[u8], number: &str) -> Result<String, No> {
    let (more, _) = answer(said, "nobi-put", number).ok_or(No::Failed)?;
    match more {
        "no run" => Err(No::CannotRun),
        "no write" => Err(No::Denied),
        _ => more.strip_prefix("done ").and_then(version).ok_or(No::Failed),
    }
}

pub fn taken(said: &[u8], number: &str) -> Result<(), No> {
    match answer(said, "nobi-take", number) {
        Some(("done", _)) => Ok(()),
        Some(("no", _)) => Err(No::Denied),
        _ => Err(No::Failed),
    }
}

/// What the relay there is to write, as it reads it (hook/src/far/there.rs). `before`: what the user was shown.
pub fn wish(path: &str, before: Option<&str>, after: Option<&str>, backup: &str) -> String {
    format!("{}\n", json!({ "path": path, "before": before, "after": after, "backup": backup }))
}

/// Where the copy of what stood there lies now; None where nothing did.
pub fn written(said: &[u8], number: &str) -> Result<Option<String>, No> {
    let (more, _) = answer(said, "nobi-there", number).ok_or(No::Failed)?;
    let came: Value = serde_json::from_str(more).map_err(|_| No::Failed)?;
    if came["done"] == true {
        return Ok(came["kept"].as_str().map(str::to_string));
    }
    Err(match came["why"].as_str().unwrap_or_default() {
        "changed" => No::Changed,
        "denied" => No::Denied,
        "full" => No::Full,
        _ => No::Failed,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const NUMBER: &str = "0123456789abcdef";

    #[test]
    fn no_shell_reads_an_order_in_another_way() {
        for script in [SERVE, WRITE, LOOK, PUT, TAKE] {
            // In single quotes only these could end it, or mean something to fish, tcsh or csh.
            for sign in ["'", "\n", "!", "\\"] {
                assert!(!script.contains(sign), "{sign:?} in {script}");
            }
        }
        let order = Order::look(NUMBER, &[".claude/settings.json", ".codex/hooks.json"]).unwrap();
        assert!(order.line().starts_with("exec sh -c 'n=$1; "));
        assert!(order.line().ends_with("' sh 0123456789abcdef .claude/settings.json .codex/hooks.json"));
        assert_eq!(order.words()[3..], ["sh", NUMBER, ".claude/settings.json", ".codex/hooks.json"]);
        for word in ["", "a b", "$(ls)", "a;b", "a'b", "-x", "a\nb", "*", "~", "a\\b", "ä"] {
            assert_eq!(Order::serve(word), None, "{word:?}");
        }
        for file in ["/etc/passwd", "../x", ".claude/../../x", ".claude/a b"] {
            assert_eq!(Order::look(NUMBER, &[file]), None, "{file}");
        }
    }

    const FILES: &[&str] = &[".claude/settings.json", ".codex/hooks.json", ".cursor/hooks.json", ".kiro/x.json"];

    fn found(files: &str) -> Vec<u8> {
        format!(
            "Welcome!\nnobi-look 1 {NUMBER}\nsystem Linux\nmachine x86_64\nuid 1000\nhome /home/ada\n\
             relay nobi 4.9.1\n{files}over {NUMBER}\n"
        )
        .into_bytes()
    }

    #[test]
    fn a_look_is_read_by_its_sizes() {
        // A file may have any line in it, one of ours too.
        let text = format!("{{}}\nover {NUMBER}\nnone .codex/hooks.json");
        let files = format!(
            "file {} {}\n{text}\nnone {}\nlarge {}\naway {}\n",
            text.len(),
            FILES[0],
            FILES[1],
            FILES[2],
            FILES[3]
        );
        let look = looked(&found(&files), NUMBER, FILES).unwrap();
        assert_eq!(look.files, [There::Text(text.into_bytes()), There::Missing, There::Strange, There::Nobody]);
        assert_eq!((look.system.as_str(), look.machine.as_str(), look.uid), ("Linux", "x86_64", 1000));
        assert_eq!((look.home.as_str(), look.relay.as_deref(), look.own), ("/home/ada", Some("4.9.1"), false));
        // With a Nobi of its own, and without our relay.
        let said =
            format!("nobi-look 1 {NUMBER}\nsystem Linux\nmachine aarch64\nuid 0\nhome /root\nnobi\nover {NUMBER}\n");
        let look = looked(said.as_bytes(), NUMBER, &[]).unwrap();
        assert!(look.own && look.relay.is_none());
    }

    #[test]
    fn a_look_that_is_not_whole_is_none() {
        let one = &FILES[..1];
        let good = format!("file 2 {}\n{{}}\n", FILES[0]);
        assert!(looked(&found(&good), NUMBER, one).is_some());
        for bad in [
            String::new(),
            // Another file than the one asked for, and one more.
            format!("none {}\n", FILES[1]),
            format!("{good}{good}"),
            // A size that isn't its own.
            format!("file 1 {}\n{{}}\n", FILES[0]),
            format!("file 900 {}\n{{}}\n", FILES[0]),
            format!("file -1 {}\n\n", FILES[0]),
            format!("file 1048577 {}\n{}\n", FILES[0], "x".repeat(1_048_577)),
            format!("link {}\n", FILES[0]),
        ] {
            assert_eq!(looked(&found(&bad), NUMBER, one), None, "{}", &bad[..bad.len().min(80)]);
        }
        let all = found(&good);
        for end in [0, 20, 60, all.len() - 1] {
            assert_eq!(looked(&all[..end], NUMBER, one), None, "cut at {end}");
        }
        assert_eq!(looked(&all, "ffffffffffffffff", one), None, "another call's");
        let text = String::from_utf8(found(&good)).unwrap();
        for (was, is) in [
            ("home /home/ada", "home ada"),
            ("home /home/ada", "home /"),
            ("home /home/ada", "home /home/../etc"),
            ("uid 1000", "uid ada"),
            ("system Linux", "system \u{1b}[2J"),
            ("machine x86_64\n", ""),
        ] {
            assert_eq!(looked(text.replace(was, is).as_bytes(), NUMBER, one), None, "{is}");
        }
    }

    #[test]
    fn what_became_of_it_is_one_of_a_few_words() {
        let line = |text: &str| format!("Hi\n{text}\n").into_bytes();
        let said = |text: &str| line(&text.replace('#', NUMBER));
        assert_eq!(put(&said("nobi-put 1 # done nobi 4.9.1"), NUMBER).as_deref(), Ok("4.9.1"));
        assert_eq!(put(&said("nobi-put 1 # no run"), NUMBER), Err(No::CannotRun));
        assert_eq!(put(&said("nobi-put 1 # no write"), NUMBER), Err(No::Denied));
        for odd in [
            "nobi-put 1 # no short",
            "nobi-put 1 # done",
            "nobi-put 1 # done rm -rf",
            "nobi-put 1 ffff done nobi 1",
            "",
        ] {
            assert_eq!(put(&said(odd), NUMBER), Err(No::Failed), "{odd}");
        }
        assert_eq!(taken(&said("nobi-take 1 # done"), NUMBER), Ok(()));
        assert_eq!(taken(&said("nobi-take 1 # no"), NUMBER), Err(No::Denied));
        assert_eq!(taken(&said("done"), NUMBER), Err(No::Failed));
        let wrote = |json: &str| written(&said(&format!("nobi-there 1 # {json}")), NUMBER);
        assert_eq!(wrote(r#"{"done":true,"kept":"/home/ada/x.bak"}"#), Ok(Some("/home/ada/x.bak".into())));
        assert_eq!(wrote(r#"{"done":true,"kept":null}"#), Ok(None));
        assert_eq!(wrote(r#"{"done":false,"why":"changed"}"#), Err(No::Changed));
        assert_eq!(wrote(r#"{"done":false,"why":"full"}"#), Err(No::Full));
        assert_eq!((wrote(r#"{"done":"true"}"#), wrote("x")), (Err(No::Failed), Err(No::Failed)));
    }

    #[test]
    fn what_is_to_be_written_is_one_line() {
        let line = wish("/home/ada/.claude/settings.json", None, Some("{\n}\n"), "/home/ada/.claude/settings.json.bak");
        assert!(line.ends_with('\n') && line.trim_end().lines().count() == 1);
        let wish: Value = serde_json::from_str(&line).unwrap();
        assert_eq!((&wish["before"], &wish["after"]), (&Value::Null, &json!("{\n}\n")));
    }
}
