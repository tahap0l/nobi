//! The lines between Nobi and its relay on another machine. `hook/src/far/serve.rs` is the other end, and has the table.
//!
//! Whoever owns that machine can put anything into this. So a line is one of these few or the connection ends, a number
//! is good for one relay and never used again, and what an event says is made anew before anybody here sees it
//! (`said.rs`).

use serde_json::Value;

/// The longest line of a relay, as on this computer (`MAX_PAYLOAD` in pipe.rs).
pub const MOST: usize = 1 << 20;
/// What a shell there may have to say before the relay is heard.
pub const MOST_NOISE: usize = 64 * 1024;

/// Something said there.
#[derive(Debug, PartialEq)]
pub enum Up {
    /// A relay says this.
    Says(u64, Vec<u8>),
    /// It has hung up.
    HungUp(u64),
    /// A word of ours has reached it. What was written into a line whose other end is gone hasn't.
    Reached(u64),
    /// The answer to a sign of life.
    Here,
    /// Whether anybody is here.
    Asks,
    /// Another Nobi has the door there now.
    Over,
}

/// Reads line after line, and knows which numbers there have been.
#[derive(Default)]
pub struct Lines {
    last: u64,
}

impl Lines {
    /// None: no relay of ours says this, and whoever does is not listened to any longer.
    pub fn read(&mut self, line: &[u8]) -> Option<Up> {
        let (kind, rest) = line.split_first()?;
        let number = |digits: &[u8]| {
            let plain = (1..=19).contains(&digits.len()) && digits.iter().all(u8::is_ascii_digit);
            plain.then(|| std::str::from_utf8(digits).ok()?.parse::<u64>().ok()).flatten()
        };
        match kind {
            b'+' => {
                let at = rest.iter().position(|&b| b == b' ')?;
                let number = number(&rest[..at]).filter(|number| *number > self.last)?;
                self.last = number;
                Some(Up::Says(number, rest[at + 1..].to_vec()))
            }
            b'-' => number(rest).filter(|number| *number <= self.last).map(Up::HungUp),
            b'*' => number(rest).filter(|number| *number <= self.last).map(Up::Reached),
            b'=' if rest.is_empty() => Some(Up::Here),
            b'?' if rest.is_empty() => Some(Up::Asks),
            b'!' if rest == b"over" => Some(Up::Over),
            _ => None,
        }
    }
}

/// A word for the relay `number`. None for one that isn't a single line: the rest of it would be read as another.
pub fn word(number: u64, word: &str) -> Option<String> {
    (!word.contains('\n')).then(|| format!("+{number} {word}\n"))
}

/// There is nothing more to say to the relay `number`.
pub fn nothing_more(number: u64) -> String {
    format!("-{number}\n")
}

/// Nobi is here, and says so again within so many seconds.
pub fn here(seconds: u64) -> String {
    format!("={seconds}\n")
}

/// Who answers there.
#[derive(Clone, Debug, PartialEq)]
pub struct Hello {
    pub version: String,
    pub arch: String,
    pub uid: u32,
    /// The home folder, and the one Claude Code was told to keep its files in, if it was. They are for the engine: what
    /// a request there does is judged by that machine's own places.
    pub home: String,
    pub claude: Option<String>,
}

/// The first thing of ours in what a machine says.
#[derive(Debug, PartialEq)]
pub enum Greeting {
    Hello(Hello),
    /// A relay, and not one this Nobi can talk with.
    Other,
}

/// Reads the relay's first line. None for any other: whatever a shell there has to say. `number` was made up for this
/// call, so nothing that stood there before can pass for it.
pub fn greeting(line: &[u8], number: &str) -> Option<Greeting> {
    let line = std::str::from_utf8(line).ok()?.trim_end_matches('\r');
    let (version, rest) = line.strip_prefix("nobi-far ")?.split_once(' ')?;
    let about = rest.strip_prefix(number)?.strip_prefix(' ')?;
    let hello = (version == "1").then(|| hello(about)).flatten();
    Some(hello.map_or(Greeting::Other, Greeting::Hello))
}

fn hello(about: &str) -> Option<Hello> {
    let about: Value = serde_json::from_str(about).ok()?;
    let word = |key: &str, most: usize| {
        let text = about[key].as_str()?;
        let plain = |b: u8| b.is_ascii_alphanumeric() || b"._+-".contains(&b);
        ((1..=most).contains(&text.len()) && text.bytes().all(plain)).then(|| text.to_string())
    };
    Some(Hello {
        version: word("version", 32)?,
        arch: word("arch", 16)?,
        uid: about["uid"].as_u64()?.try_into().ok()?,
        home: folder(about["home"].as_str()?)?,
        claude: match &about["claude"] {
            Value::Null => None,
            said => Some(folder(said.as_str()?)?),
        },
    })
}

/// A folder of that machine's as the engine can go by it: whole, plain, without a way up in it, and not all there is.
pub fn folder(said: &str) -> Option<String> {
    let path = said.trim_end_matches('/');
    let plain = path.len() <= 1_024 && !path.chars().any(char::is_control);
    let mut parts = path.strip_prefix('/')?.split('/');
    (plain && parts.all(|part| !matches!(part, "" | "." | ".."))).then(|| path.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_line_is_one_of_a_few() {
        let mut lines = Lines::default();
        assert_eq!(lines.read(b"+1 {\"a\": 1}"), Some(Up::Says(1, b"{\"a\": 1}".to_vec())));
        assert_eq!(lines.read(b"+2 "), Some(Up::Says(2, Vec::new())), "what it says is for somebody else to judge");
        assert_eq!((lines.read(b"*1"), lines.read(b"-1")), (Some(Up::Reached(1)), Some(Up::HungUp(1))));
        assert_eq!((lines.read(b"="), lines.read(b"?")), (Some(Up::Here), Some(Up::Asks)));
        assert_eq!(lines.read(b"!over"), Some(Up::Over));
        for line in [
            &b""[..],
            b"{\"behavior\":\"allow\"}",
            b"+ {}",
            b"+3",
            b"+3{}",
            b"+-3 {}",
            b"+0x3 {}",
            b"+99999999999999999999 {}",
            b"- 1",
            b"-",
            b"=15",
            b"?1",
            b"!",
            b"!over now",
            b" +3 {}",
            b"\xff\xfe",
        ] {
            assert_eq!(Lines { last: 2 }.read(line), None, "{:?}", String::from_utf8_lossy(line));
        }
    }

    #[test]
    fn a_number_is_good_for_once() {
        let mut lines = Lines::default();
        assert!(lines.read(b"+1 {}").is_some() && lines.read(b"+7 {}").is_some());
        // The same once more, one that was passed over, and words about relays nobody has heard of.
        for line in [&b"+7 {}"[..], b"+1 {}", b"+6 {}", b"+0 {}", b"-8", b"*8", b"*18446744073709551615"] {
            assert_eq!(lines.read(line), None, "{:?}", String::from_utf8_lossy(line));
        }
        assert!(lines.read(b"+8 {}").is_some());
    }

    #[test]
    fn a_word_is_one_line() {
        assert_eq!(word(7, r#"{"behavior":"allow"}"#).as_deref(), Some("+7 {\"behavior\":\"allow\"}\n"));
        assert_eq!(word(7, "{}\n+8 {\"behavior\":\"allow\"}"), None);
        assert_eq!((nothing_more(7).as_str(), here(15).as_str()), ("-7\n", "=15\n"));
    }

    const NUMBER: &str = "0123456789abcdef";

    fn greets(about: &str) -> Option<Greeting> {
        greeting(format!("nobi-far 1 {NUMBER} {about}").as_bytes(), NUMBER)
    }

    #[test]
    fn the_relay_is_told_from_whatever_a_shell_says() {
        let about = r#"{"arch":"x86_64","claude":null,"home":"/home/ada","uid":1000,"version":"4.9.1"}"#;
        let Some(Greeting::Hello(hello)) = greets(about) else { panic!("a greeting") };
        assert_eq!((hello.home.as_str(), hello.claude.as_deref(), hello.uid), ("/home/ada", None, 1000));
        for noise in [
            "",
            "Welcome to prod!",
            "nobi-far",
            "nobi-far 1",
            // Another call's, as it might stand in a file.
            "nobi-far 1 ffffffffffffffff {}",
            "nobi-far 1 0123456789abcdef0 {}",
            " nobi-far 1 0123456789abcdef {}",
        ] {
            assert_eq!(greeting(noise.as_bytes(), NUMBER), None, "{noise:?}");
        }
        // One of another time, and one that says what makes no sense.
        let later = format!("nobi-far 2 {NUMBER} {about}");
        assert_eq!(greeting(later.as_bytes(), NUMBER), Some(Greeting::Other));
        assert_eq!(greets("{}"), Some(Greeting::Other));
    }

    #[test]
    fn its_home_is_a_folder_the_engine_can_go_by() {
        let with = |key: &str, value: Value| {
            let mut about = serde_json::json!({
                "arch": "aarch64", "claude": null, "home": "/home/ada", "uid": 0, "version": "4.9.1"
            });
            about[key] = value;
            greets(&about.to_string())
        };
        let Some(Greeting::Hello(hello)) = with("claude", "/data/claude/".into()) else { panic!("a greeting") };
        assert_eq!(hello.claude.as_deref(), Some("/data/claude"));
        for home in ["", "/", "//", "home", "~", "C:\\Users\\ada", "/home/../etc", "/home//ada", "/a/./b", "/a\nb"] {
            assert_eq!(with("home", home.into()), Some(Greeting::Other), "{home:?}");
        }
        assert_eq!(with("home", "/x".repeat(600).into()), Some(Greeting::Other));
        assert_eq!(with("claude", 7.into()), Some(Greeting::Other));
        assert_eq!(with("version", "4.9.1\u{7}".into()), Some(Greeting::Other));
        assert_eq!(with("uid", (-1).into()), Some(Greeting::Other));
    }
}
