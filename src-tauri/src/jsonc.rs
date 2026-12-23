//! JSON as people keep it: with comments, and a comma after the last entry.
//!
//! Gemini CLI, Qwen Code and the editors read that, so their settings files may well look
//! like it. Nobi reads them too, and changes one member of the outermost object without
//! touching another letter of the file: its comments are somebody's, and stay.

use serde_json::Value;

/// `text` without its comments and last commas.
pub fn plain(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    let mut in_text = false;
    while let Some(c) = chars.next() {
        if in_text {
            out.push(c);
            match c {
                '\\' => out.extend(chars.next()),
                '"' => in_text = false,
                _ => {}
            }
            continue;
        }
        match (c, chars.peek()) {
            ('/', Some('/')) => while chars.next_if(|c| *c != '\n').is_some() {},
            ('/', Some('*')) => {
                chars.next();
                let mut last = ' ';
                for c in chars.by_ref() {
                    if last == '*' && c == '/' {
                        break;
                    }
                    last = c;
                }
                out.push(' ');
            }
            ('}' | ']', _) => {
                let kept = out.trim_end().len();
                if out[..kept].ends_with(',') {
                    out.truncate(kept - 1);
                }
                out.push(c);
            }
            _ => {
                in_text = c == '"';
                out.push(c);
            }
        }
    }
    out
}

/// What `text` says, with or without comments.
pub fn parse(text: &str) -> Option<Value> {
    serde_json::from_str(text).or_else(|_| serde_json::from_str(&plain(text))).ok()
}

/// Whether it only says something once comments and last commas are left out.
pub fn has_comments(text: &str) -> bool {
    serde_json::from_str::<Value>(text).is_err() && serde_json::from_str::<Value>(&plain(text)).is_ok()
}

/// One entry of the outermost object, by where it stands in the text.
#[derive(Debug, PartialEq)]
struct Member {
    key: String,
    /// From the key's first quote to the value's last letter.
    from: usize,
    value: usize,
    to: usize,
    /// Where the comma after it is.
    comma: Option<usize>,
    /// There is a comment in the value.
    noted: bool,
}

/// The object's entries, and where it begins and ends (behind and before its brackets).
/// None when the text is no object, or not whole.
fn members(text: &str) -> Option<(usize, Vec<Member>, usize)> {
    let bytes = text.as_bytes();
    let mut found: Vec<Member> = Vec::new();
    let (mut at, mut depth, mut open) = (0, 0usize, None);
    // The key that was read and waits for its value; the value that is being read.
    let mut key: Option<(String, usize)> = None;
    let mut reading: Option<Member> = None;
    while at < bytes.len() {
        let begins = at;
        match bytes[at] {
            b'"' => {
                at += 1;
                while *bytes.get(at)? != b'"' {
                    at += if bytes[at] == b'\\' { 2 } else { 1 };
                }
                at += 1;
                if depth == 1 && reading.is_none() && key.is_none() {
                    key = Some((serde_json::from_str(text.get(begins..at)?).ok()?, begins));
                    continue;
                }
            }
            b'/' if matches!(bytes.get(at + 1), Some(b'/' | b'*')) => {
                let line = bytes[at + 1] == b'/';
                let rest = &text[at + 2..];
                at += 2 + if line { rest.find('\n').unwrap_or(rest.len()) } else { rest.find("*/")? + 2 };
                if let Some(member) = &mut reading {
                    // Behind the value it is the file's, inside it the value's.
                    member.noted |= depth > 1;
                }
                continue;
            }
            b':' if depth == 1 && key.is_some() => {
                let (key, from) = key.take()?;
                reading = Some(Member { key, from, value: 0, to: 0, comma: None, noted: false });
                at += 1;
                continue;
            }
            b',' if depth == 1 => {
                let mut member = reading.take()?;
                member.comma = Some(at);
                found.push(member);
                at += 1;
                continue;
            }
            b'{' | b'[' => {
                depth += 1;
                at += 1;
                if depth == 1 {
                    open = (bytes[begins] == b'{').then_some(at);
                    open?;
                    continue;
                }
            }
            b'}' | b']' => {
                depth = depth.checked_sub(1)?;
                if depth == 0 {
                    found.extend(reading.take());
                    return Some((open?, found, at));
                }
                at += 1;
            }
            c if c.is_ascii_whitespace() => {
                at += 1;
                continue;
            }
            _ => at += 1,
        }
        if let Some(member) = &mut reading {
            if member.to == 0 {
                member.value = begins;
            }
            member.to = at;
        }
    }
    None
}

/// `text` with the entry `key` of its outermost object set to `value` (JSON, its lines
/// after the first indented as they should stand), or without it. Everything else stays to
/// the letter. None when it can't be done so: the text is no object, or the value that
/// would go has comments in it.
pub fn with_member(text: &str, key: &str, value: Option<&str>, indent: &str) -> Option<String> {
    let (open, members, close) = members(text)?;
    let newline = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let at = members.iter().position(|m| m.key == key);
    if at.is_some_and(|at| members[at].noted) {
        return None;
    }
    let (from, to, instead) = match (at.map(|at| (&members[at], at)), value) {
        (Some((member, _)), Some(value)) => (member.value, member.to, value.to_string()),
        (Some((member, at)), None) => {
            // With its own line, and the comma that held it there.
            let line = text[..member.from].trim_end_matches([' ', '\t']);
            let from = line.strip_suffix(newline).map_or(member.from, str::len);
            match (member.comma, at.checked_sub(1).and_then(|before| members[before].comma)) {
                (Some(comma), _) => (from, comma + 1, String::new()),
                (None, Some(comma)) => (comma, member.to, text[comma + 1..from.max(comma + 1)].to_string()),
                (None, None) => (from, member.to, String::new()),
            }
        }
        (None, Some(value)) => {
            // First of all, behind what the opening line says besides.
            let line = text[open..close].find('\n').map(|end| &text[open..open + end]).map(str::trim_end);
            let beside = line.filter(|line| line.trim_start().is_empty() || line.trim_start().starts_with("//"));
            let at = open + beside.map_or(0, str::len);
            let name = serde_json::to_string(key).ok()?;
            let end = if members.is_empty() { "" } else { "," };
            let after = if text[at..].starts_with(['\r', '\n']) { "" } else { newline };
            (at, at, format!("{newline}{indent}{name}: {value}{end}{after}"))
        }
        (None, None) => return Some(text.to_string()),
    };
    Some(format!("{}{instead}{}", &text[..from], &text[to..]))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn comments_go_and_what_only_looks_like_one_stays() {
        let read = |text: &str| parse(text).unwrap();
        assert_eq!(
            read(r#"{"a":"http://x/*y*/", /* z */ "b":"\"//", "c":[1,2,],}"#),
            json!({ "a": "http://x/*y*/", "b": "\"//", "c": [1, 2] })
        );
        assert_eq!(read("// first\n{\"a\": \", }\" }\n// last"), json!({ "a": ", }" }));
        assert!(has_comments("{} // x") && !has_comments("{}") && !has_comments("{ x"));
        assert_eq!(parse("{ not json"), None);
    }

    const FILE: &str =
        "{\n  // my theme\n  \"theme\": \"Dracula\", // dark\n  \"vim\": { \"on\": true }, /* and\n     so on */\n}\n";

    #[test]
    fn one_entry_comes_and_goes_and_the_rest_stays_to_the_letter() {
        let value = "{\n    \"Stop\": []\n  }";
        let with = with_member(FILE, "hooks", Some(value), "  ").unwrap();
        assert_eq!(parse(&with).unwrap()["hooks"], json!({ "Stop": [] }));
        assert!(with.contains("// my theme") && with.contains("// dark") && with.contains("so on */"));
        assert_eq!(with_member(&with, "hooks", None, "  ").unwrap(), FILE, "gone again, as it was");
        // Another value in its place.
        let other = with_member(&with, "hooks", Some("[1]"), "  ").unwrap();
        assert_eq!(parse(&other).unwrap()["hooks"], json!([1]));
        assert_eq!(other.replacen("[1]", value, 1), with);
        assert_eq!(with_member(FILE, "none", None, "  ").unwrap(), FILE);
    }

    #[test]
    fn wherever_an_entry_stands_what_is_left_is_whole() {
        let files = [
            "{\"a\":1,\"b\":2,\"c\":3}",
            "{ \"a\": 1, // one\n  \"b\": 2, // two\n  \"c\": 3 // three\n}",
            "{\r\n\t\"a\": 1,\r\n\t\"b\": \"x, }\",\r\n\t\"c\": [ { \"d\": 1 } ]\r\n}",
            "/* head */ { // settings\n  \"a\": 1,\n\n  \"b\": 2,\n  \"c\": 3,\n}",
        ];
        for file in files {
            for key in ["a", "b", "c"] {
                let mut left = parse(file).unwrap();
                left.as_object_mut().unwrap().remove(key);
                let text = with_member(file, key, None, "  ").unwrap();
                assert_eq!(parse(&text), Some(left.clone()), "{file:?} without {key}: {text:?}");
                // Strict readers take no comma before the end: none is made that wasn't there.
                assert!(!plain(&text).contains(",}") || plain(file).contains(",}"), "{text:?}");
                left[key] = json!({ "new": true });
                let text = with_member(&text, key, Some("{ \"new\": true }"), "  ").unwrap();
                assert_eq!(parse(&text), Some(left), "{file:?} with {key}: {text:?}");
            }
            let text = with_member(file, "hooks", Some("{}"), "  ").unwrap();
            let gone = with_member(&text, "hooks", None, "  ").unwrap();
            // What began on the first line has a line of its own then; the rest is what it was.
            let letters = |text: &str| text.replacen("{\n", "{", 1);
            assert_eq!(letters(&gone), letters(file), "{text:?}");
        }
        for empty in ["{}", "{ }", "{\n}", "{\n  // nothing yet\n}", "{ // nothing yet\n}"] {
            let text = with_member(empty, "hooks", Some("{}"), "  ").unwrap();
            assert_eq!(parse(&text), Some(json!({ "hooks": {} })), "{empty:?}: {text:?}");
            assert_eq!(parse(&with_member(&text, "hooks", None, "  ").unwrap()), Some(json!({})));
        }
    }

    #[test]
    fn a_comment_inside_what_would_go_is_nobis_to_leave() {
        let file = "{ \"hooks\": { /* mine */ \"Stop\": [] }, \"b\": 1 }";
        assert_eq!(with_member(file, "hooks", None, "  "), None);
        assert_eq!(with_member(file, "hooks", Some("{}"), "  "), None);
        assert!(with_member(file, "b", None, "  ").is_some());
        for broken in ["", "[1]", "{ \"a\": 1", "{ \"a\": \"x", "\"text\"", "{ /* }"] {
            assert_eq!(with_member(broken, "hooks", Some("{}"), "  "), None, "{broken:?}");
        }
    }
}
