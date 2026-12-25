//! JSON as people keep it: with comments, a comma after the last entry, and a layout of their own.
//!
//! Gemini CLI, Qwen Code and the editors read comments, so the settings files of some agents may well have them. Nobi
//! reads such a file too, and what it changes in one, or in any other, it writes into the text where it belongs
//! (`rewritten`). Not another letter moves, be it a comment, a list that is kept on one line or the order of the
//! keys: what the user reviews is what is Nobi's, and nothing of their own.

use std::ops::Range;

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

// ── Where everything stands ───────────────────────────────────────────────────

/// A value, by where it stands in the text.
struct Node {
    at: Range<usize>,
    holds: Holds,
}

enum Holds {
    /// What is in an object, or in a list.
    Object(Vec<Entry>),
    List(Vec<Entry>),
    Plain(Value),
}

struct Entry {
    /// "" in a list.
    key: String,
    /// Where it begins: its key's first quote, or its value.
    from: usize,
    value: Node,
    /// Where the comma behind it is.
    comma: Option<usize>,
}

impl Node {
    /// How many steps (`Page::step`) lead from it to `value`. None: there is no way but to write all of it anew.
    fn steps_to(&self, value: &Value) -> Option<usize> {
        match (&self.holds, value) {
            (Holds::Object(entries), Value::Object(map)) => {
                let gone = entries.iter().filter(|entry| !map.contains_key(&entry.key)).count();
                map.iter().try_fold(gone, |steps, (key, value)| {
                    Some(steps + last(entries, key).map_or(Some(1), |entry| entry.value.steps_to(value))?)
                })
            }
            (Holds::List(entries), Value::Array(list)) => {
                let (mut entries, mut list, mut steps) = (&entries[..], &list[..], 0);
                while let ([entry, others @ ..], [value, more @ ..]) = (entries, list) {
                    if entry.value.says(value) {
                        (entries, list) = (others, more);
                    } else if others.iter().any(|later| later.value.says(value)) {
                        (entries, steps) = (others, steps + 1);
                    } else if more.iter().any(|later| entry.value.says(later)) {
                        return None;
                    } else {
                        (entries, list, steps) = (others, more, steps + entry.value.steps_to(value)?);
                    }
                }
                Some(steps + entries.len() + list.len())
            }
            _ => Some(usize::from(!self.says(value))),
        }
    }

    /// Whether it says `value`. Of a key that is there twice the last one counts, as for everybody who reads JSON.
    fn says(&self, value: &Value) -> bool {
        match (&self.holds, value) {
            (Holds::Object(entries), Value::Object(map)) => {
                entries.iter().all(|entry| map.contains_key(&entry.key))
                    && map.iter().all(|(key, value)| last(entries, key).is_some_and(|entry| entry.value.says(value)))
            }
            (Holds::List(entries), Value::Array(list)) => {
                entries.len() == list.len() && entries.iter().zip(list).all(|(entry, value)| entry.value.says(value))
            }
            (Holds::Plain(own), value) => own == value,
            _ => false,
        }
    }
}

fn last<'a>(entries: &'a [Entry], key: &str) -> Option<&'a Entry> {
    entries.iter().rfind(|entry| entry.key == key)
}

/// So deep and no deeper: whoever reads the file for Nobi (serde_json) stops there, too.
const DEEPEST: usize = 128;

struct Reader<'a> {
    text: &'a str,
    at: usize,
    comments: Vec<Range<usize>>,
}

impl Reader<'_> {
    fn next(&self) -> Option<u8> {
        self.text.as_bytes().get(self.at).copied()
    }

    /// Past blanks and comments.
    fn skip(&mut self) -> Option<()> {
        loop {
            let rest = self.text[self.at..].trim_start_matches(BLANK);
            let from = self.text.len() - rest.len();
            let comment = match rest.as_bytes() {
                [b'/', b'/', ..] => rest.find('\n').unwrap_or(rest.len()),
                [b'/', b'*', ..] => 4 + rest[2..].find("*/")?,
                _ => 0,
            };
            self.at = from + comment;
            if comment == 0 {
                return Some(());
            }
            self.comments.push(from..self.at);
        }
    }

    fn take(&mut self, byte: u8) -> Option<usize> {
        (self.next()? == byte).then(|| {
            self.at += 1;
            self.at - 1
        })
    }

    fn string(&mut self) -> Option<String> {
        let from = self.take(b'"')?;
        while self.next()? != b'"' {
            self.at += if self.next()? == b'\\' { 2 } else { 1 };
        }
        self.at += 1;
        serde_json::from_str(self.text.get(from..self.at)?).ok()
    }

    fn value(&mut self, deep: usize) -> Option<Node> {
        let from = self.at;
        let holds = match self.next()? {
            b'{' => Holds::Object(self.entries(b'}', deep)?),
            b'[' => Holds::List(self.entries(b']', deep)?),
            b'"' => Holds::Plain(Value::String(self.string()?)),
            _ => {
                let rest = &self.text[from..];
                self.at += rest.find(|c| BLANK.contains(&c) || ",]}/".contains(c)).unwrap_or(rest.len());
                Holds::Plain(serde_json::from_str(&self.text[from..self.at]).ok()?)
            }
        };
        Some(Node { at: from..self.at, holds })
    }

    /// What stands between the bracket it is at and the one that ends it.
    fn entries(&mut self, end: u8, deep: usize) -> Option<Vec<Entry>> {
        self.at += 1;
        let mut found: Vec<Entry> = Vec::new();
        loop {
            self.skip()?;
            if self.take(end).is_some() {
                return Some(found);
            }
            if deep == DEEPEST || found.last().is_some_and(|entry| entry.comma.is_none()) {
                return None;
            }
            let from = self.at;
            let mut key = String::new();
            if end == b'}' {
                key = self.string()?;
                self.skip()?;
                self.take(b':')?;
                self.skip()?;
            }
            let value = self.value(deep + 1)?;
            self.skip()?;
            found.push(Entry { key, from, value, comma: self.take(b',') });
        }
    }
}

const BLANK: [char; 4] = [' ', '\t', '\r', '\n'];
const ON_A_LINE: [char; 2] = [' ', '\t'];

// ── Writing into it ───────────────────────────────────────────────────────────

/// `text` with whatever makes it say `next`: entries that are gone taken out, new ones added behind the others, and
/// another value where one differs. Everything else stays to the letter. What is new gets a line of its own for each
/// entry, in the file's own `indent` and line ending. None when it can't be done so: the text isn't whole, a comment
/// stands inside what would go, or something new belongs in the middle of a list.
pub fn rewritten(text: &str, next: &Value, indent: &str) -> Option<String> {
    let newline = if text.find('\n').is_some_and(|at| text[..at].ends_with('\r')) { "\r\n" } else { "\n" };
    let mut text = text.to_string();
    let mut left = usize::MAX;
    // A step at a time, and the text read anew after each: Nobi takes about twenty, in a file of a few thousand
    // letters, and nothing has to be reckoned from where it stood before.
    loop {
        let mut reader = Reader { text: &text, at: 0, comments: Vec::new() };
        reader.skip()?;
        let root = reader.value(0)?;
        reader.skip()?;
        // Each step leads nearer. One that doesn't has done harm to something else on its way.
        let steps = root.steps_to(next).filter(|steps| *steps < left && reader.next().is_none())?;
        if steps == 0 {
            return Some(text);
        }
        left = steps;
        let page = Page { text: &text, comments: reader.comments, newline, indent };
        text = page.with(page.step(&root, next, 0)?);
    }
}

/// A text to be changed: `edits` say what comes in the place of what, in the order in which it stands.
struct Page<'a> {
    text: &'a str,
    comments: Vec<Range<usize>>,
    newline: &'static str,
    indent: &'a str,
}

type Edits = Vec<(Range<usize>, String)>;

impl Page<'_> {
    fn with(&self, edits: Edits) -> String {
        let mut out = String::with_capacity(self.text.len() + 64);
        let mut from = 0;
        for (place, instead) in edits {
            out.push_str(&self.text[from..place.start]);
            out.push_str(&instead);
            from = place.end;
        }
        out + &self.text[from..]
    }

    /// The first thing to be done to `node` on its way to `next`.
    fn step(&self, node: &Node, next: &Value, deep: usize) -> Option<Edits> {
        match (&node.holds, next) {
            (Holds::Object(entries), Value::Object(map)) => {
                if let Some(gone) = entries.iter().rposition(|entry| !map.contains_key(&entry.key)) {
                    return self.taken(node, entries, gone);
                }
                let (key, value) =
                    map.iter().find(|(key, value)| !last(entries, key).is_some_and(|entry| entry.value.says(value)))?;
                match last(entries, key) {
                    Some(entry) => self.step(&entry.value, value, deep + 1),
                    None => self.added(node, entries, Some(key), value, deep),
                }
            }
            (Holds::List(entries), Value::Array(list)) => {
                let at = entries.iter().zip(list).take_while(|(entry, value)| entry.value.says(value)).count();
                let (Some(entry), Some(value)) = (entries.get(at), list.get(at)) else {
                    return match list.get(at) {
                        Some(value) => self.added(node, entries, None, value, deep),
                        None => self.taken(node, entries, at),
                    };
                };
                if entries[at..].iter().any(|later| later.value.says(value)) {
                    return self.taken(node, entries, at);
                }
                if list[at..].iter().any(|later| entry.value.says(later)) {
                    return None;
                }
                self.step(&entry.value, value, deep + 1)
            }
            _ => {
                let lead = self.lead(node.at.start);
                (!self.is_noted(&node.at)).then(|| vec![(node.at.clone(), self.shown(next, lead, deep == 1))])
            }
        }
    }

    /// A new entry behind the others, on a line of its own.
    fn added(&self, node: &Node, entries: &[Entry], key: Option<&str>, value: &Value, deep: usize) -> Option<Edits> {
        let close = node.at.end - 1;
        let around = self.lead(node.at.start);
        let last = entries.last();
        let lead = match last.filter(|entry| self.begins_line(entry.from)) {
            Some(entry) => self.lead(entry.from).to_string(),
            None => format!("{around}{}", self.indent),
        };
        let name = key.map(|key| format!("{}: ", Value::from(key))).unwrap_or_default();
        let shown = self.shown(value, &lead, deep == 0);
        // Behind the last word there is, a comment's too.
        let end = self.text[..close].trim_end_matches(BLANK).len();
        let mut edits = Vec::new();
        // Whoever writes a comma after the last entry finds one there again.
        let comma = match last {
            Some(Entry { comma: None, value, .. }) => {
                edits.push((value.at.end..value.at.end, ",".to_string()));
                ""
            }
            Some(_) => ",",
            None => "",
        };
        edits.push((end..end, format!("{}{lead}{name}{shown}{comma}", self.newline)));
        if !self.text[end..close].contains('\n') {
            edits.push((end..close, format!("{}{around}", self.newline)));
        }
        Some(edits)
    }

    /// The entry `at` goes, with its line and the comma that held it there.
    fn taken(&self, node: &Node, entries: &[Entry], at: usize) -> Option<Edits> {
        let entry = &entries[at];
        let (open, close) = (node.at.start + 1, node.at.end - 1);
        let end = entry.value.at.end;
        if self.is_noted(&(entry.from..end)) {
            return None;
        }
        if entries.len() == 1 && !self.is_noted(&(open..close)) {
            return Some(vec![(open..close, String::new())]);
        }
        let mut edits = Vec::new();
        let before = at.checked_sub(1).and_then(|before| entries[before].comma);
        if let (None, Some(comma)) = (entry.comma, before) {
            edits.push((comma..comma + 1, String::new()));
        }
        let to = entry.comma.map_or(end, |comma| comma + 1);
        if self.is_noted(&(end..to)) {
            // Said behind it, before its comma: that stays.
            edits.extend([(entry.from..end, String::new()), (to - 1..to, String::new())]);
            return Some(edits);
        }
        let rest = self.text[to..].trim_start_matches(ON_A_LINE);
        let ends_line = rest.is_empty() || rest.starts_with(['\r', '\n']);
        let front = self.text[..entry.from].trim_end_matches(ON_A_LINE);
        if ends_line && self.begins_line(entry.from) {
            let front = front.strip_suffix('\n').map_or(front, |line| line.strip_suffix('\r').unwrap_or(line));
            edits.push((front.len()..to, String::new()));
            // It stood below others that are kept on one line: the bracket goes back to them.
            let is_up_there = |other: &Entry| other.from == entry.from || !self.begins_line(other.from);
            if at > 0 && at + 1 == entries.len() && entries.iter().all(is_up_there) && !self.is_noted(&(to..close)) {
                let gap = if self.text[open..].starts_with(ON_A_LINE) { " " } else { "" };
                edits.push((to..close, gap.to_string()));
            }
        } else if !ends_line && (entry.comma.is_some() || self.begins_line(entry.from)) {
            // What follows on its line stays there, be it another entry or a comment.
            edits.push((entry.from..self.text.len() - rest.len(), String::new()));
        } else {
            edits.push((front.len()..to, String::new()));
        }
        Some(edits)
    }

    fn is_noted(&self, place: &Range<usize>) -> bool {
        self.comments.iter().any(|comment| comment.start < place.end && comment.end > place.start)
    }

    /// Where the line begins that `at` is on.
    fn line(&self, at: usize) -> usize {
        self.text[..at].rfind('\n').map_or(0, |end| end + 1)
    }

    /// The blanks that this line begins with.
    fn lead(&self, at: usize) -> &str {
        let line = &self.text[self.line(at)..];
        &line[..line.len() - line.trim_start_matches(ON_A_LINE).len()]
    }

    fn begins_line(&self, at: usize) -> bool {
        let line = self.line(at);
        line > 0 && self.text[line..at].trim_matches(ON_A_LINE).is_empty()
    }

    /// `value` as Nobi writes it: on one line, however much there is in it, so that a hook is a line of the diff and
    /// can be read and counted. `opens`: an object straight in the outermost one has a line for each of its entries.
    fn shown(&self, value: &Value, lead: &str, opens: bool) -> String {
        match value.as_object().filter(|map| opens && !map.is_empty()) {
            Some(map) => {
                let line = |(key, value): (&String, &Value)| {
                    format!("{}{lead}{}{}: {}", self.newline, self.indent, Value::from(key.as_str()), on_a_line(value))
                };
                format!("{{{}{}{lead}}}", map.iter().map(line).collect::<Vec<_>>().join(","), self.newline)
            }
            None => on_a_line(value),
        }
    }
}

fn on_a_line(value: &Value) -> String {
    match value {
        Value::Object(map) if !map.is_empty() => {
            let entry =
                |(key, value): (&String, &Value)| format!("{}: {}", Value::from(key.as_str()), on_a_line(value));
            format!("{{ {} }}", map.iter().map(entry).collect::<Vec<_>>().join(", "))
        }
        Value::Array(list) => format!("[{}]", list.iter().map(on_a_line).collect::<Vec<_>>().join(", ")),
        other => other.to_string(),
    }
}

#[cfg(test)]
pub(crate) mod tests {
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

    /// `text` after `change`, which is made to what it says.
    fn changed(text: &str, change: impl FnOnce(&mut Value)) -> Option<String> {
        let mut next = parse(text).unwrap();
        change(&mut next);
        let written = rewritten(text, &next, "  ")?;
        assert_eq!(parse(&written), Some(next), "{text:?} became {written:?}");
        Some(written)
    }

    fn gone(value: &mut Value, key: &str) {
        value.as_object_mut().unwrap().shift_remove(key).unwrap();
    }

    #[test]
    fn what_is_new_is_all_that_is_new() {
        let own = "{\n  \"permissions\": {\n    \"allow\": [\"Bash(npm test)\", \"Bash(git status)\"]\n  },\n  \"model\": \"opus\"\n}\n";
        let hook = json!([{ "hooks": [{ "type": "command", "command": "relay Stop", "timeout": 10 }] }]);
        let with = changed(own, |v| v["hooks"] = json!({ "Stop": hook, "SessionEnd": hook })).unwrap();
        assert_eq!(
            with,
            own.replace(
                "\"opus\"\n",
                "\"opus\",\n  \"hooks\": {\n    \"Stop\": [{ \"hooks\": [{ \"type\": \"command\", \"command\": \"relay Stop\", \"timeout\": 10 }] }],\n    \"SessionEnd\": [{ \"hooks\": [{ \"type\": \"command\", \"command\": \"relay Stop\", \"timeout\": 10 }] }]\n  }\n"
            )
        );
        assert_eq!(changed(&with, |v| gone(v, "hooks")).unwrap(), own, "gone again, as it was");
        // One more of them, and another value in one: a line each.
        let more = changed(&with, |v| v["hooks"]["Start"] = json!([1])).unwrap();
        assert_eq!(more, with.replace("}] }]\n  }", "}] }],\n    \"Start\": [1]\n  }"));
        let other = changed(&with, |v| v["hooks"]["Stop"][0]["hooks"][0]["timeout"] = json!(120)).unwrap();
        assert_eq!(other, with.replacen("10 }", "120 }", 1));
    }

    #[test]
    fn beside_an_entry_on_one_line_comes_one_on_the_next_and_goes_without_a_trace() {
        for (own, with) in [
            ("{\"a\":[1,2],\"b\":{}}", "{\"a\":[1,2],\"b\":{},\n  \"new\": [{ \"x\": 1 }]\n}"),
            ("{ \"a\": [ 1 ] }\n", "{ \"a\": [ 1 ],\n  \"new\": [{ \"x\": 1 }]\n}\n"),
            ("{\r\n\t\"a\": 1\r\n}", "{\r\n\t\"a\": 1,\r\n\t\"new\": [{ \"x\": 1 }]\r\n}"),
            (
                "{\n    \"a\": 1, // one\n    // all\n}",
                "{\n    \"a\": 1, // one\n    // all\n    \"new\": [{ \"x\": 1 }],\n}",
            ),
            ("{\n  \"a\": 1 // one\n}", "{\n  \"a\": 1, // one\n  \"new\": [{ \"x\": 1 }]\n}"),
            ("{}", "{\n  \"new\": [{ \"x\": 1 }]\n}"),
            ("{ // nothing yet\n}", "{ // nothing yet\n  \"new\": [{ \"x\": 1 }]\n}"),
        ] {
            assert_eq!(changed(own, |v| v["new"] = json!([{ "x": 1 }])).as_deref(), Some(with));
            assert_eq!(changed(with, |v| gone(v, "new")).as_deref(), Some(own));
        }
        // In a list that is kept on one line, too, and below others in it.
        let own = "{\n  \"hooks\": {\n    \"Stop\": [ { \"command\": \"other\" } ]\n  }\n}\n";
        let with = changed(own, |v| v["hooks"]["Stop"].as_array_mut().unwrap().push(json!({ "x": 1 }))).unwrap();
        assert_eq!(with, own.replace("\"other\" } ]", "\"other\" },\n      { \"x\": 1 }\n    ]"));
        assert_eq!(changed(&with, |v| v["hooks"]["Stop"].as_array_mut().unwrap().truncate(1)).unwrap(), own);
    }

    #[test]
    fn wherever_an_entry_stands_what_is_left_is_whole() {
        for file in [
            "{\"a\":1,\"b\":2,\"c\":3}",
            "{ \"a\": 1, // one\n  \"b\": 2, // two\n  \"c\": 3 // three\n}",
            "{\r\n\t\"a\": 1,\r\n\t\"b\": \"x, }\",\r\n\t\"c\": [ { \"d\": 1 } ]\r\n}",
            "/* head */ { // settings\n  \"a\": 1,\n\n  \"b\": 2,\n  \"c\": 3,\n}",
            "{ // settings\n  \"a\": 1, \"b\": 2, /* so\n  on */ \"c\": 3 }",
        ] {
            for key in ["a", "b", "c"] {
                let text = changed(file, |v| gone(v, key)).unwrap();
                // Strict readers take no comma before the end: none is made that wasn't there.
                assert!(!has_comments(&text) || has_comments(file), "{text:?}");
                for comment in ["// one", "// two", "// three", "/* head */", "// settings", "/* so\n  on */"] {
                    assert_eq!(text.contains(comment), file.contains(comment), "{file:?} without {key}: {text:?}");
                }
            }
        }
    }

    #[test]
    fn of_a_key_that_is_there_twice_the_last_one_counts_and_both_stay() {
        let own = "{\n  \"model\": \"sonnet\",\n  \"hooks\": 1,\n  \"model\": \"opus\",\n  \"hooks\": {}\n}\n";
        let with = changed(own, |v| v["hooks"] = json!({ "Stop": [] })).unwrap();
        assert_eq!(with, own.replace("{}", "{\n    \"Stop\": []\n  }"));
        let without = changed(own, |v| gone(v, "hooks")).unwrap();
        assert_eq!(without, "{\n  \"model\": \"sonnet\",\n  \"model\": \"opus\"\n}\n");
    }

    #[test]
    fn a_comment_inside_what_would_go_is_nobis_to_leave() {
        let file = "{ \"hooks\": { /* mine */ \"Stop\": [1] }, \"b\": 1 }";
        assert_eq!(changed(file, |v| gone(v, "hooks")), None);
        assert_eq!(changed(file, |v| v["hooks"] = json!(1)), None);
        // Beside it there is room.
        for change in [|v: &mut Value| gone(v, "b"), |v: &mut Value| v["hooks"]["Stop"] = json!([2])] {
            assert!(changed(file, change).unwrap().contains("/* mine */ \"Stop\""));
        }
        for broken in
            ["", "[1", "{ \"a\": 1", "{ \"a\": \"x", "{ /* }", "{} {}", "{ \"a\" 1 }", "{ \"\\é\": 1 }", "{,}"]
        {
            assert_eq!(rewritten(broken, &json!({ "b": 1 }), "  "), None, "{broken:?}");
        }
        let deep = |n: usize| format!("{}1{}", "{\"a\":".repeat(n), "}".repeat(n));
        assert_eq!(rewritten(&deep(100_000), &json!({}), "  "), None, "no file is deep enough to break it");
        // Nobi never has something new for the middle of a list: whoever does writes all of it.
        assert_eq!(changed("{\"a\":[1,3]}", |v| v["a"] = json!([1, 2, 3])), None);
    }

    /// The same numbers for the same seed.
    pub(crate) struct Dice(pub u64);

    impl Dice {
        fn next(&mut self) -> u64 {
            self.0 ^= self.0 << 13;
            self.0 ^= self.0 >> 7;
            self.0 ^= self.0 << 17;
            self.0 >> 11
        }

        pub(crate) fn below(&mut self, n: usize) -> usize {
            (self.next() % n as u64) as usize
        }

        fn is_one_in(&mut self, n: usize) -> bool {
            self.below(n) == 0
        }
    }

    /// A file as somebody might keep it.
    pub(crate) struct Kept {
        pub text: String,
        pub value: Value,
        /// How its comments begin and end.
        pub comments: usize,
    }

    pub(crate) struct Style {
        pub newline: &'static str,
        pub indent: &'static str,
        pub has_comments: bool,
        pub last_commas: bool,
    }

    impl Style {
        pub(crate) fn any(dice: &mut Dice) -> Style {
            let has_comments = dice.is_one_in(2);
            Style {
                newline: ["\n", "\r\n"][dice.below(2)],
                indent: ["  ", "    ", "\t"][dice.below(3)],
                has_comments,
                last_commas: has_comments && dice.is_one_in(2),
            }
        }

        /// `value` laid out in this style, on one line or on many, wherever that is decided.
        pub(crate) fn write(&self, value: &Value, dice: &mut Dice) -> Kept {
            let mut file = Kept { text: String::new(), value: value.clone(), comments: 0 };
            self.put(value, "", false, dice, &mut file);
            file.text += ["", self.newline][dice.below(2)];
            file
        }

        fn put(&self, value: &Value, lead: &str, on_one: bool, dice: &mut Dice, file: &mut Kept) {
            let entries: Vec<(String, &Value)> = match value {
                Value::Object(map) => map.iter().map(|(k, v)| (format!("{}: ", json!(k)), v)).collect(),
                Value::Array(list) => list.iter().map(|v| (String::new(), v)).collect(),
                other => return file.text.push_str(&other.to_string()),
            };
            let (open, close) = if value.is_object() { ('{', '}') } else { ('[', ']') };
            file.text.push(open);
            let on_one = on_one || dice.is_one_in(3) || entries.is_empty();
            let gap = if entries.is_empty() { "" } else { ["", " "][dice.below(2)] };
            let inner = format!("{lead}{}", self.indent);
            let note = |file: &mut Kept, dice: &mut Dice, whole: bool| {
                if self.has_comments && dice.is_one_in(5) {
                    file.comments += 1;
                    let n = file.comments;
                    let (from, to) = if whole { ("// c", "") } else { ("/* c", " */") };
                    file.text += &format!(" {from}{n} , }} \"{to}");
                }
            };
            let count = entries.len();
            for (at, (key, value)) in entries.into_iter().enumerate() {
                if on_one {
                    file.text += if at == 0 { gap } else { [" ", ""][dice.below(2)] };
                } else {
                    note(file, dice, true);
                    file.text += self.newline;
                    if dice.is_one_in(6) {
                        file.text += self.newline;
                    }
                    file.text += &inner;
                }
                file.text += &key;
                self.put(value, if on_one { lead } else { &inner }, on_one, dice, file);
                note(file, dice, false);
                if at + 1 < count || self.last_commas && !on_one {
                    file.text.push(',');
                }
            }
            if on_one {
                file.text += gap;
            } else {
                note(file, dice, true);
                file.text += self.newline;
                file.text += lead;
            }
            file.text.push(close);
        }
    }

    pub(crate) fn any_value(dice: &mut Dice, deep: usize) -> Value {
        match dice.below(if deep == 0 { 4 } else { 8 }) {
            0 => json!(dice.below(1000)),
            1 => json!(["", "x // y", "{\"a\": 1, }", "/* \\ \" */", "é\n"][dice.below(5)]),
            2 => json!(dice.is_one_in(2)),
            3 => Value::Null,
            4 | 5 => (0..dice.below(4)).map(|_| any_value(dice, deep - 1)).collect::<Vec<_>>().into(),
            _ => any_object(dice, deep - 1),
        }
    }

    pub(crate) fn any_object(dice: &mut Dice, deep: usize) -> Value {
        let entry =
            |dice: &mut Dice| (["a", "b", "c d", "é", "\"q\""][dice.below(5)].to_string(), any_value(dice, deep));
        Value::Object((0..dice.below(5)).map(|_| entry(dice)).collect())
    }

    /// Whatever the file looks like: what is added comes with nothing of it changed, and goes without a trace.
    #[test]
    fn in_any_file_what_comes_and_goes_leaves_the_rest_to_the_letter() {
        for seed in 1..=1500 {
            let dice = &mut Dice(seed * 0x9E37_79B9);
            let style = Style::any(dice);
            let file = style.write(&any_object(dice, 3), dice);
            assert_eq!(parse(&file.text).as_ref(), Some(&file.value), "the file is what it should be: {:?}", file.text);
            // Into the outermost object, or into any object or list further in.
            let mut next = file.value.clone();
            let mut spot = &mut next;
            while dice.is_one_in(2) {
                let inner = match spot {
                    Value::Object(map) => map.values_mut().filter(|v| v.is_object() || v.is_array()).last(),
                    Value::Array(list) => list.iter_mut().rfind(|v| v.is_object() || v.is_array()),
                    _ => None,
                };
                // Borrowed again below: the first look only says whether there is one.
                if inner.is_none() {
                    break;
                }
                spot = match spot {
                    Value::Object(map) => map.values_mut().filter(|v| v.is_object() || v.is_array()).last().unwrap(),
                    Value::Array(list) => list.iter_mut().rfind(|v| v.is_object() || v.is_array()).unwrap(),
                    _ => unreachable!(),
                };
            }
            for n in 0..=dice.below(3) {
                let new = json!([{ "hooks": [{ "command": format!("'/x y/nobi-hook' {n}"), "timeout": n }] }]);
                match spot {
                    Value::Object(map) => drop(map.insert(format!("new {n}"), new)),
                    Value::Array(list) => list.push(new),
                    _ => unreachable!(),
                }
            }
            let with = rewritten(&file.text, &next, style.indent).unwrap_or_else(|| panic!("{seed}: {:?}", file.text));
            assert_eq!(parse(&with).as_ref(), Some(&next), "{seed}: {with}");
            assert_eq!(has_comments(&with), has_comments(&file.text), "{seed}: {with}");
            // Taken letter by letter, the file is all there in what became of it.
            let mut left = with.chars();
            assert!(file.text.chars().all(|c| left.any(|other| other == c)), "{seed}: {:?}\n{with:?}", file.text);
            for n in 1..=file.comments {
                assert!(with.contains(&format!("c{n} , }} \"")), "{seed}: comment {n} of {:?}\n{with:?}", file.text);
            }
            let back = rewritten(&with, &file.value, style.indent).unwrap_or_else(|| panic!("{seed}, back: {with}"));
            assert_eq!(back, file.text, "{seed}: {with}");
        }
    }

    /// Any entry may go or say something else: what is left is whole, and no comment outside it is touched.
    #[test]
    fn in_any_file_an_entry_can_go_or_change() {
        for seed in 1..=1500 {
            let dice = &mut Dice(seed * 0x51_7CC1_B727);
            let style = Style::any(dice);
            let file = style.write(&any_object(dice, 2), dice);
            let mut next = file.value.clone();
            let map = next.as_object_mut().unwrap();
            let Some(key) = map.keys().nth(dice.below(4)).cloned() else { continue };
            if dice.is_one_in(2) {
                map.shift_remove(&key);
            } else {
                map[&key] = json!({ "other": [seed] });
            }
            match rewritten(&file.text, &next, style.indent) {
                Some(text) => {
                    assert_eq!(parse(&text).as_ref(), Some(&next), "{seed}: {:?}\n{text:?}", file.text);
                    for n in 1..=file.comments {
                        assert!(text.contains(&format!("c{n} , }} \"")), "{seed}: {n} of {:?}\n{text:?}", file.text);
                    }
                }
                None => assert!(file.comments > 0, "{seed}: only a comment is a reason: {:?}", file.text),
            }
        }
    }
}
