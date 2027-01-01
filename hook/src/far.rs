//! The relay on another machine: a server the user works on over SSH, or a container.
//!
//! Nobi isn't there. It has called that machine with the user's own `ssh`, or with `docker exec -i`, started this very
//! program in it, and holds both its ends (`src-tauri/src/far`). `serve` opens a door for the relays of that account, a
//! socket nobody else can reach, and passes whole lines between them and the Nobi that called. `there write` puts an
//! agent's settings file in the place of the one the user was shown. Nothing listens on a network, nothing starts by
//! itself, and nothing stays but what the user has put there: the door goes with the connection.
//!
//! The rule is the relay's own: **the agent is never held up.** A computer that has fallen asleep costs it one call,
//! for less than three seconds. Then the door is shut, and whoever knocks is told at once that nobody is there.
//!
//! Only the static relays for Linux are built with this (`--features far`). What runs on the user's own computer has
//! neither word.

pub mod door;
mod serve;
mod there;

/// How it ends when it wasn't started the way Nobi does (sysexits' EX_USAGE, as in `say.rs`).
const WRONG_USE: i32 = 64;
/// There is no place for a door that only this account can reach.
const NO_DOOR: i32 = 73;
/// Another one has the door, and doesn't go.
const TAKEN: i32 = 75;

/// `serve <number>` and `there write <number>`. None for every other word: an agent's event, as ever.
pub fn run(words: &[String]) -> Option<i32> {
    let words: Vec<&str> = words.iter().map(String::as_str).collect();
    Some(match words[..] {
        ["serve", number] if is_number(number) => serve::run(number),
        ["there", "write", number] if is_number(number) => there::run(number),
        ["serve" | "there", ..] => WRONG_USE,
        _ => return None,
    })
}

/// What Nobi made up for this one call. It stands in the first line of the answer, so that whatever a shell there has
/// to say before it (a greeting, the news of the day) is not taken for one.
fn is_number(text: &str) -> bool {
    (16..=64).contains(&text.len()) && text.bytes().all(|b| b.is_ascii_hexdigit())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_call_of_nobis_is_taken() {
        let code = |words: &[&str]| run(&words.iter().map(|word| word.to_string()).collect::<Vec<_>>());
        // An agent's events go their way.
        for event in [&["PreToolUse"][..], &["codex", "PermissionRequest"], &[], &["--agent", "aider", "Stop"]] {
            assert_eq!(code(event), None, "{event:?}");
        }
        // By hand, or with something that could be read as more than a number.
        for wrong in [
            &["serve"][..],
            &["serve", "12"],
            &["serve", "--help"],
            &["serve", "0123456789abcdefg"],
            &["serve", "0123456789abcdef", "more"],
            &["there"],
            &["there", "write"],
            &["there", "read", "0123456789abcdef"],
        ] {
            assert_eq!(code(wrong), Some(WRONG_USE), "{wrong:?}");
        }
        assert!(is_number("0123456789abcdef") && !is_number(&"a".repeat(65)) && !is_number("0123456789abcde\n"));
    }
}
