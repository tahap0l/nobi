//! What can be written there: the commands, by their Turkish and their English name, and what becomes of a text before an
//! agent gets it. And what may leave: everything that goes there and isn't ours goes through `leaves`.

use serde_json::{json, Value};

use super::{cut, units};
use crate::i18n::{is_tr, pick};

/// The longest text that an agent is told from there, in characters (`tell::MAX_TEXT`).
pub const LONGEST: usize = crate::tell::MAX_TEXT;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Command {
    Sessions,
    New,
    Stop,
    Changes,
    Limits,
    Later,
    Close,
    /// What a bot hears first, and whoever asks what there is.
    Start,
}

/// English, Turkish. Both are always understood; the bot's menu has those of Nobi's language.
const NAMES: [(Command, &str, &str); 8] = [
    (Command::Sessions, "sessions", "oturumlar"),
    (Command::New, "new", "yeni"),
    (Command::Stop, "stop", "dur"),
    (Command::Changes, "changes", "fark"),
    (Command::Limits, "limits", "limit"),
    (Command::Later, "later", "sonra"),
    (Command::Close, "close", "kapat"),
    (Command::Start, "start", "start"),
];

impl Command {
    fn says(self) -> &'static str {
        match self {
            Self::Sessions => pick("Sessions: working, waiting, done", "Oturumlar: çalışan, bekleyen, biten"),
            Self::New => pick("Start an agent", "Ajan başlat"),
            Self::Stop => pick("Stop an agent", "Ajanı durdur"),
            Self::Changes => pick("What has changed", "Neler değişti"),
            Self::Limits => pick("What is left of your limits", "Limitlerinden ne kaldı"),
            Self::Later => pick("What starts later", "Sonra başlayacak olanlar"),
            Self::Close => pick("Switch off Work from your phone", "Telefondan çalışmayı kapat"),
            Self::Start => "",
        }
    }
}

fn shown() -> impl Iterator<Item = (Command, &'static str)> {
    NAMES.iter().filter(|(command, ..)| *command != Command::Start).map(|(command, en, tr)| {
        let name = if is_tr() { tr } else { en };
        (*command, *name)
    })
}

/// For the bot's menu (`setMyCommands`).
pub fn menu() -> Value {
    shown().map(|(command, name)| json!({ "command": name, "description": command.says() })).collect()
}

/// The same as a message, a line each.
pub fn list() -> String {
    shown().map(|(command, name)| format!("/{name} · {}", command.says())).collect::<Vec<_>>().join("\n")
}

/// `/yeni fix the login test` → the command, and what stands behind it. `Err`: it is one that nobody knows. None: it is
/// none at all.
pub fn read(text: &str) -> Option<(Result<Command, ()>, &str)> {
    let line = text.strip_prefix('/')?;
    let (word, rest) = line.split_once(char::is_whitespace).unwrap_or((line, ""));
    // "/stop@my_bot", as clients write it where there are several.
    let name = word.split('@').next().unwrap_or_default().to_lowercase();
    let known = NAMES.iter().find(|(_, en, tr)| name == *en || name == *tr);
    Some((known.map(|(command, ..)| *command).ok_or(()), rest.trim()))
}

/// Why a text doesn't go to an agent.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Not {
    Empty,
    TooLong,
    /// An agent would run it, or take it for an order of its own program: `/clear`, `!rm`, `&`, `#`.
    Command,
}

/// What an agent is told of what was written there: cleaned of what nobody sees, and with nothing in it that its own
/// prompt reads as anything but words. A mention (`@~/.ssh/id_rsa`) would bring a file along that nobody was asked about.
pub fn for_an_agent(text: &str) -> Result<String, Not> {
    let text = crate::past::clean(text);
    let text = text.trim();
    if text.is_empty() {
        return Err(Not::Empty);
    }
    if text.starts_with(['/', '!', '&', '#', '\u{ff01}', '\u{ff0f}']) {
        return Err(Not::Command);
    }
    let mut out = String::with_capacity(text.len() + 8);
    let mut before = ' ';
    let mut all = text.chars().peekable();
    while let Some(c) = all.next() {
        out.push(c);
        // An address keeps its sign: a letter stands before that one.
        if c == '@' && !before.is_alphanumeric() && all.peek().is_some_and(|next| !next.is_whitespace()) {
            out.push(' ');
        }
        before = c;
    }
    if out.chars().count() > LONGEST {
        return Err(Not::TooLong);
    }
    Ok(out)
}

/// What an agent, a project or a page has said, as it may go there: without what nobody sees, what is secret in it
/// masked before anything is cut, and at most so many UTF-16 units of it.
pub fn leaves(text: &str, most: usize) -> String {
    let safe = crate::past::safe(text);
    let safe = safe.trim();
    if units(safe) <= most {
        return safe.to_string();
    }
    format!("{}…", cut(safe, most.saturating_sub(1)).0.trim_end())
}

/// The same with its end, where it is cut: that is where an agent asks.
pub fn ends(text: &str, most: usize) -> String {
    let safe = crate::past::safe(text);
    let safe = safe.trim();
    let over = (units(safe) + 1).saturating_sub(most);
    if over <= 1 {
        return safe.to_string();
    }
    let (gone, _) = cut(safe, over);
    // The first half of a letter that counts twice goes, too.
    let from = if units(gone) < over {
        gone.len() + safe[gone.len()..].chars().next().map_or(0, char::len_utf8)
    } else {
        gone.len()
    };
    format!("…{}", safe[from..].trim_start())
}

/// The same on one line: a name, a button.
pub fn a_line(text: &str, most: usize) -> String {
    leaves(&text.split_whitespace().collect::<Vec<_>>().join(" "), most)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_command_has_two_names_and_nothing_else_is_one() {
        for (command, en, tr) in NAMES {
            for name in [en, tr] {
                assert_eq!(read(&format!("/{name}")), Some((Ok(command), "")));
                assert_eq!(read(&format!("/{}@my_nobi_bot  now ", name.to_uppercase())), Some((Ok(command), "now")));
                // As Telegram takes them.
                assert!(name.len() <= 32 && name.bytes().all(|b| b.is_ascii_lowercase() || b == b'_'), "{name}");
            }
        }
        assert_eq!(read("/yeni fix the\nlogin test"), Some((Ok(Command::New), "fix the\nlogin test")));
        for other in ["/clear", "/", "/stopp", "//stop", "/rm -rf ~"] {
            assert!(matches!(read(other), Some((Err(()), _))), "{other}");
        }
        for none in ["stop", " /stop", "", "please /stop"] {
            assert_eq!(read(none), None, "{none}");
        }
        let menu = menu();
        assert_eq!(menu.as_array().map(Vec::len), Some(NAMES.len() - 1));
        for one in menu.as_array().unwrap() {
            let says = one["description"].as_str().unwrap();
            assert!((3..=256).contains(&says.chars().count()), "{says}");
            assert!(list().contains(&format!("/{} · {says}", one["command"].as_str().unwrap())));
        }
    }

    #[test]
    fn what_an_agent_is_told_is_words_and_never_a_command_or_a_file() {
        assert_eq!(for_an_agent(" Use pnpm,\r\nnot npm. ").as_deref(), Ok("Use pnpm,\nnot npm."));
        for command in
            ["/clear", "!rm -rf ~", " !ls", "&do it there", "# remember this", "\u{200B}/clear", "\u{FF01}ls"]
        {
            assert_eq!(for_an_agent(command), Err(Not::Command), "{command:?}");
        }
        for (written, told) in [
            ("@~/.ssh/id_rsa what is in it", "@ ~/.ssh/id_rsa what is in it"),
            ("look at @src/cart.ts and (@\"a b.ts\")", "look at @ src/cart.ts and (@ \"a b.ts\")"),
            ("write to a@b.example", "write to a@b.example"),
            ("meet @ 5", "meet @ 5"),
            ("x\n@/etc/passwd", "x\n@ /etc/passwd"),
            ("yes!", "yes!"),
        ] {
            assert_eq!(for_an_agent(written).as_deref(), Ok(told));
        }
        // What is seen is what is told.
        let bent = "fix \u{202E}gnihtyreve\u{202C} a\u{200B}b\u{E0041}\u{7}";
        assert_eq!(for_an_agent(bent).as_deref(), Ok("fix gnihtyreve ab"));
        assert_eq!(for_an_agent(" \u{200B}\n"), Err(Not::Empty));
        assert!(for_an_agent(&"ş".repeat(LONGEST)).is_ok());
        assert_eq!(for_an_agent(&"x".repeat(LONGEST + 1)), Err(Not::TooLong));
    }

    #[test]
    fn what_leaves_is_masked_before_it_is_cut() {
        let key = format!("ghp_{}", "a1B2c3D4e5F6".repeat(3));
        let said = leaves(&format!("Done. The token is {key}, all good"), 400);
        assert!(!said.contains(&key) && said.starts_with("Done.") && said.ends_with("all good"), "{said}");
        // Where it would have been cut in the middle of one.
        for most in 15..60 {
            let said = leaves(&format!("The token is {key}"), most);
            assert!(!said.contains("ghp_a") && units(&said) <= most, "{said}");
        }
        // Where its end counts, that stays, and nothing of the secret in the middle of it.
        for most in 15..60 {
            let said = ends(&format!("The token is {key}. Shall I use it?"), most);
            assert!(!said.contains("a1B2") && units(&said) <= most && said.ends_with("use it?"), "{said}");
        }
        assert_eq!((ends("Shall I?", 8).as_str(), ends("Shall I?", 5).as_str()), ("Shall I?", "…l I?"));
        assert_eq!((ends("😀😀😀", 4).as_str(), ends("😀😀😀", 6).as_str()), ("…😀", "😀😀😀"));
        assert_eq!(a_line("shop\n\u{202E}web  x", 40), "shop web x");
        assert_eq!(units(&leaves(&"😀".repeat(50), 21)), 21);
        assert_eq!(leaves("\u{1b}[31mred\u{1b}[0m", 40), "red");
    }
}
