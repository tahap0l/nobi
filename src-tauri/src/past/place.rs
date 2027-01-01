//! The place where the words stand, as it may be shown: two lines of it, and more on a second press.
//!
//! What stands in a transcript was written by an agent, by a page it has read, by anybody. So it is cleaned of what
//! nobody sees, what is secret in it is masked before anything is cut, and it goes to the page as pieces of plain text:
//! that one of them is marked is said beside it, never in it.

use std::sync::LazyLock;

use regex::Regex;
use serde::Serialize;

use super::words::{Query, MOST_WORDS};
use crate::given::words::masked;
use crate::redact::redact;

/// So many letters of the line with which it was asked for are shown, …
const HEAD: usize = 110;
/// … of the place two lines, …
const SHORT: usize = 190;
/// … and on a second press so many to each side.
const MORE: usize = 1_200;
/// So many bytes to each side are kept of a text: more than is ever shown, so that whatever is secret there is seen whole.
const KEPT: usize = 8_000;
/// A key in a file is at most this long.
const KEY: usize = 24_000;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Piece {
    pub text: String,
    /// It is one of the words.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub hit: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Much {
    Head,
    Short,
    More,
}

/// What is kept of `text` for the place at `at`.
pub fn around(text: &str, at: usize) -> String {
    let mut begins = text.floor_char_boundary(at.saturating_sub(KEPT));
    // In the middle of a key nothing says any more that it is one.
    let before = &text[text.floor_char_boundary(begins.saturating_sub(KEY))..begins];
    if let Some(key) = before.rfind("-----BEGIN ").filter(|key| !before[*key..].contains("-----END ")) {
        begins -= before.len() - key;
    }
    text[begins..text.ceil_char_boundary(at.saturating_add(KEPT).min(text.len()))].to_string()
}

/// Nobody sees it, or it turns the letters around it (`risk.rs` has the same).
fn is_unseen(c: char) -> bool {
    matches!(c,
        '\u{AD}' | '\u{34F}' | '\u{61C}' | '\u{115F}' | '\u{1160}' | '\u{17B4}' | '\u{17B5}' | '\u{180B}'..='\u{180F}'
        | '\u{200B}'..='\u{200F}' | '\u{202A}'..='\u{202E}' | '\u{2060}'..='\u{206F}' | '\u{3164}'
        | '\u{FE00}'..='\u{FE0F}' | '\u{FEFF}' | '\u{FFA0}' | '\u{FFF0}'..='\u{FFFB}' | '\u{1BCA0}'..='\u{1BCA3}'
        | '\u{1D173}'..='\u{1D17A}' | '\u{E0000}'..='\u{E0FFF}')
}

/// A mark over or under the letter before it. A tower of them covers the lines above.
fn is_stacked(c: char) -> bool {
    matches!(c, '\u{300}'..='\u{36F}' | '\u{483}'..='\u{489}' | '\u{1AB0}'..='\u{1AFF}' | '\u{1DC0}'..='\u{1DFF}'
        | '\u{20D0}'..='\u{20FF}' | '\u{FE20}'..='\u{FE2F}')
}

/// A text without the colours of a terminal and without what nobody sees.
pub fn clean(text: &str) -> String {
    static COLOURS: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"[\x1b\x9b](?:\][^\x07\x1b]{0,2000}(?:\x07|\x1b\\)?|\[?[0-?]*[ -/]*[@-~])")
            .expect("a pattern of our own")
    });
    let mut stacked = 0;
    let seen = |c: char| {
        stacked = if is_stacked(c) { stacked + 1 } else { 0 };
        match c {
            '\n' | '\r' | '\u{85}' | '\u{2028}' | '\u{2029}' => Some('\n'),
            '\t' => Some(' '),
            _ => (stacked < 3 && !c.is_control() && !is_unseen(c)).then_some(c),
        }
    };
    COLOURS.replace_all(text, "").replace("\r\n", "\n").chars().filter_map(seen).collect()
}

/// A short text of a stranger's, a name or a title, on one line.
pub fn one_line(text: &str, most: usize) -> String {
    let text = on_one_line(&safe(text));
    match text.char_indices().nth(most) {
        Some((end, _)) => format!("{}…", text[..end].trim_end()),
        None => text,
    }
}

/// Cleaned, and without the passwords, keys and cards in it.
pub fn safe(text: &str) -> String {
    masked(&redact(&clean(text)))
}

fn on_one_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// With its lines, but for the empty ones beyond the first.
fn in_lines(text: &str) -> String {
    let mut lines: Vec<&str> = Vec::new();
    for line in text.lines().map(str::trim_end) {
        if !line.is_empty() || lines.last().is_some_and(|last| !last.is_empty()) {
            lines.push(line);
        }
    }
    lines.join("\n").trim_end().to_string()
}

/// As much of `text` as is wanted, with the words marked; and whether each of them that stands in it is.
pub fn shown(text: &str, query: &Query, much: Much) -> (Vec<Piece>, bool) {
    let text = safe(text);
    let text = if much == Much::More { in_lines(&text) } else { on_one_line(&text) };
    let marks = query.marks(&text);
    // Where most of them stand together; without any, where they were before they were masked.
    let best = (0..marks.len()).max_by_key(|i| {
        let here = marks[*i].0.start;
        let close = marks[*i..].iter().take_while(|(range, _)| range.end - here <= 2 * SHORT);
        let mut words: Vec<usize> = close.map(|(_, word)| *word).collect();
        words.sort_unstable();
        words.dedup();
        // The first of those that are as good.
        (words.len(), std::cmp::Reverse(*i))
    });
    let place = best.map_or_else(
        || if text.len() > KEPT { text.floor_char_boundary(text.len() / 2) } else { 0 },
        |best| marks[best].0.start,
    );
    let (back, most) = match much {
        Much::Head => (usize::MAX, HEAD),
        Much::Short => (SHORT / 3, SHORT),
        Much::More => (MORE, 2 * MORE),
    };
    let begins = match text[..place].char_indices().rev().nth(back.saturating_sub(1)) {
        Some((at, _)) if at > 0 => at + next_gap(&text[at..place]),
        _ => 0,
    };
    // The beginning of the line is the beginning, wherever the words are.
    let begins = if much == Much::Head { 0 } else { begins };
    let ends = match text[begins..].char_indices().nth(most) {
        // The last word goes as a whole, where there is a gap.
        Some((at, _)) => {
            begins + text[begins..begins + at].rfind(char::is_whitespace).filter(|gap| at - gap < 30).unwrap_or(at)
        }
        None => text.len(),
    };
    let mut pieces: Vec<Piece> = Vec::new();
    let mut add = |text: &str, hit: bool| match pieces.last_mut().filter(|last| last.hit == hit) {
        _ if text.is_empty() => {}
        Some(last) => last.text.push_str(text),
        None => pieces.push(Piece { text: text.into(), hit }),
    };
    if begins > 0 {
        add("…", false);
    }
    let mut at = begins;
    let mut marked = [false; MOST_WORDS];
    for (range, word) in marks.iter().filter(|(range, _)| range.start >= begins && range.end <= ends) {
        add(&text[at..range.start], false);
        add(&text[range.clone()], true);
        at = range.end;
        marked[*word] = true;
    }
    add(&text[at..ends], false);
    if ends < text.len() {
        add("…", false);
    }
    (pieces, marks.iter().all(|(_, word)| marked[*word]))
}

/// Where the next word begins, if that is near.
fn next_gap(text: &str) -> usize {
    let gap = text.char_indices().take(20).find(|(_, c)| c.is_whitespace());
    gap.map_or(0, |(at, c)| at + c.len_utf8())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::past::words::testing::query;

    /// "one [two] three": a piece that is marked stands in brackets.
    fn drawn(pieces: &[Piece]) -> String {
        pieces.iter().map(|piece| if piece.hit { format!("[{}]", piece.text) } else { piece.text.clone() }).collect()
    }

    fn short(text: &str, words: &str) -> String {
        drawn(&shown(text, &query(words), Much::Short).0)
    }

    #[test]
    fn two_lines_around_the_place_have_the_words_marked() {
        assert_eq!(short("Fix the login test,\n\nplease", "login test"), "Fix the [login] [test], please");
        let long = format!("{}we fixed the login tests here{}", "before that ".repeat(60), " and after it".repeat(60));
        let text = short(&long, "login test");
        assert!(
            text.starts_with("…") && text.ends_with("…") && text.contains("we fixed the [login] [tests] here"),
            "{text}"
        );
        assert!(text.chars().count() < SHORT + 10 && !text.starts_with("… "), "{text}");
        // Where most of them are, not where the first is.
        let apart = format!("login {} the login test", "and so on ".repeat(100));
        assert!(short(&apart, "login test").ends_with("the [login] [test]"));
    }

    #[test]
    fn the_head_is_how_the_line_begins() {
        let (pieces, says_all) = shown("fix the login test", &query("login"), Much::Head);
        assert_eq!((drawn(&pieces).as_str(), says_all), ("fix the [login] test", true));
        let long = |last: &str| format!("fix the login {}{last}", "and so on ".repeat(40));
        let (pieces, says_all) = shown(&long("test"), &query("login test"), Much::Head);
        assert!(!says_all && drawn(&pieces).starts_with("fix the [login] and so on") && drawn(&pieces).ends_with('…'));
        assert!(drawn(&pieces).chars().count() <= HEAD + 3);
        // The line goes on, but says none of the words that isn't seen already.
        assert!(shown(&long("login"), &query("login test"), Much::Head).1);
    }

    #[test]
    fn a_second_press_shows_more_and_keeps_the_lines() {
        let text = format!("{}\n\n\n\nthe login test\n  indented\n{}", "before\n".repeat(400), "after\n".repeat(400));
        let text = drawn(&shown(&text, &query("login"), Much::More).0);
        assert!(text.contains("before\n\nthe [login] test\n  indented\nafter"), "{text}");
        assert!(text.chars().count() > MORE && text.chars().count() < 2 * MORE + 10);
    }

    #[test]
    fn what_is_secret_is_masked_before_anything_is_cut() {
        for (text, secret) in [
            ("login with API_KEY=sk-ant-0000-1111-2222-3333-4444 in it", "1111"),
            ("login: card 4242 4242 4242 4242", "4242"),
            ("the login password is Kedi1234! from now on", "Kedi"),
            ("wifi şifresi: gizli-Kelime9, login sayfası", "Kelime9"),
            ("curl https://admin:hunter22@shop.test/login", "hunter22"),
            // Colours in the middle of it don't hide it from us.
            ("login API_KEY=sk-ant-\x1b[0m0000-1111-2222-3333-4444", "1111"),
        ] {
            for much in [Much::Head, Much::Short, Much::More] {
                let text = drawn(&shown(text, &query("login"), much).0);
                assert!(!text.contains(secret) && text.contains("•••"), "{text}");
            }
        }
        // Whoever looks for the secret itself finds the place, and not the secret.
        let text = short("the login password is Kedi1234! from now on", "Kedi1234");
        assert!(text.contains("password is •••") && !text.contains("Kedi"), "{text}");
    }

    #[test]
    fn a_key_is_seen_whole_wherever_the_place_is() {
        let key = format!(
            "-----BEGIN RSA PRIVATE KEY-----\n{}-----END RSA PRIVATE KEY-----\n",
            "QUFB+abCD01/login\n".repeat(900)
        );
        let text = format!("here it is\n{key}the login test");
        for at in [text.len() - 5, text.len() / 2, 20] {
            let kept = around(&text, at);
            let text = drawn(&shown(&kept, &query("login"), Much::More).0);
            assert!(!text.contains("QUFB"), "{at}: {text}");
        }
    }

    #[test]
    fn what_nobody_sees_is_gone() {
        let hostile = "\x1b[31mlogin\x1b[0m \u{202E}tset\u{202C} a\u{200B}b\u{E0041}\u{7}\x1b]8;;https://evil.test\x07link\x1b]8;;\x07";
        assert_eq!(clean(hostile), "login tset ablink");
        assert_eq!(clean("a\r\nb\rc\u{2028}d\te"), "a\nb\nc\nd e");
        let tower = format!("a{}b", "\u{301}".repeat(500));
        assert_eq!(clean(&tower).chars().count(), 4);
        // Markup is text like any other: the page makes no more of it.
        assert_eq!(short("<img src=x onerror=alert(1)> login", "login"), "<img src=x onerror=alert(1)> [login]");
        assert_eq!(one_line("a\nb \u{202E} c", 40), "a b c");
        assert_eq!(one_line(&"x".repeat(100), 10), "xxxxxxxxxx…");
    }

    #[test]
    fn what_is_kept_is_enough_and_not_everything() {
        let text = format!("{} login{}", "ş".repeat(50_000), "登".repeat(50_000));
        let kept = around(&text, text.find("login").unwrap());
        assert!(kept.contains("login") && kept.len() < 2 * KEPT + 20);
        assert_eq!(around("short", 2), "short");
        assert_eq!(around("", 0), "");
        let (pieces, _) = shown(&kept, &query("login"), Much::Short);
        assert!(drawn(&pieces).contains("[login]"), "{}", drawn(&pieces));
    }

    #[test]
    fn no_text_at_all_is_no_piece() {
        for text in ["", "  \n ", "\u{200B}"] {
            assert_eq!(shown(text, &query("login"), Much::Short), (vec![], true));
        }
    }
}
