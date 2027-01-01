//! Nobi's entry in an agent's YAML file: an item of DeepSeek Harness' list of plugins, a name in
//! Hermes' list of those that are switched on.
//!
//! Nothing here knows all of YAML. What is read is what people and these agents write: a list or
//! names with values, line by line, each a step further in than what it belongs to. A file in any
//! other form is refused and never guessed at, and every line that isn't Nobi's stays as it is,
//! byte for byte.

use std::ops::Range;

/// The file is in a form this doesn't read, or its place for Nobi is somebody else's.
#[derive(Debug, PartialEq, Eq)]
pub(super) struct Odd;

/// What both files call Nobi.
const NAME: &str = "nobi";

/// A line, with its end.
struct Line<'a> {
    text: &'a str,
    /// Where it starts in the file.
    at: usize,
    /// How far in it stands. None: it says nothing, blank or a remark.
    indent: Option<usize>,
}

impl<'a> Line<'a> {
    /// What it says, without the space before it.
    fn says(&self) -> &'a str {
        self.text.trim_end_matches(['\r', '\n']).trim_start_matches(' ')
    }

    fn end(&self) -> usize {
        self.at + self.text.len()
    }

    fn is_item(&self) -> bool {
        self.says() == "-" || self.says().starts_with("- ")
    }
}

/// The lines, where they are of one file with nothing but spaces before what they say.
fn lines(text: &str) -> Result<Vec<Line<'_>>, Odd> {
    let mut all: Vec<Line> = Vec::new();
    let mut at = 0;
    for line in text.split_inclusive('\n') {
        let bare = line.trim_end_matches(['\r', '\n']);
        let said = bare.trim_start_matches(' ');
        let quiet = said.trim().is_empty() || said.starts_with('#') || (at == 0 && bare.trim_end() == "---");
        // A second file in the same one, or a step further in by a tab.
        if !quiet && (said.starts_with('\t') || ["---", "..."].contains(&bare.trim_end()) || bare.starts_with('%')) {
            return Err(Odd);
        }
        all.push(Line { text: line, at, indent: (!quiet).then(|| bare.len() - said.len()) });
        at += line.len();
    }
    Ok(all)
}

/// A value as it is meant: without its quotes, and without the remark after it.
fn plain(value: &str) -> String {
    let value = value.trim();
    if let Some(rest) = value.strip_prefix('\'') {
        // A quote inside is written twice.
        let mut out = String::new();
        let mut chars = rest.chars().peekable();
        while let Some(c) = chars.next() {
            if c == '\'' && chars.next_if_eq(&'\'').is_none() {
                break;
            }
            out.push(c);
        }
        return out;
    }
    if value.starts_with('"') {
        // What JSON can say in one it says the same way.
        let end = value.char_indices().skip(1).find(|(at, c)| *c == '"' && !value[..*at].ends_with('\\'));
        let text = end.map_or(value, |(at, _)| &value[..=at]);
        return serde_json::from_str(text).unwrap_or_default();
    }
    value.split(" #").next().unwrap_or_default().trim_end().to_string()
}

/// A name and its value, as they stand in one line. None: it is no such line.
fn pair(says: &str) -> Option<(String, &str)> {
    let at = if let Some(quote) = says.chars().next().filter(|c| matches!(c, '\'' | '"')) {
        says[1..].find(quote)? + 2
    } else {
        says.find(": ").or_else(|| says.ends_with(':').then(|| says.len() - 1))?
    };
    let value = says[at..].trim_start().strip_prefix(':')?;
    let name = plain(&says[..at]);
    (!name.is_empty() && !name.starts_with(['[', '{', '|', '>', '&', '*', '!'])).then_some((name, value.trim()))
}

fn end_of_line(text: &str) -> &'static str {
    if text.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    }
}

/// `text` with `added` as its last lines.
fn ended_with(mut text: String, added: &[String], ends: &str) -> String {
    if !text.is_empty() && !text.ends_with('\n') {
        text.push_str(ends);
    }
    added.iter().for_each(|line| text.extend([line.as_str(), ends]));
    text
}

// ── An item of a list: DeepSeek Harness' cordis.patch.yml ─────────────────────

/// The items of a file that is one list, each from its dash to the end of the last line that says something.
fn items(text: &str) -> Result<Vec<Range<usize>>, Odd> {
    let mut found: Vec<Range<usize>> = Vec::new();
    for line in lines(text)? {
        match (line.indent, found.last_mut()) {
            (None, _) => {}
            (Some(0), _) if line.is_item() => found.push(line.at..line.end()),
            // An empty list, and nothing else.
            (Some(0), None) if plain(line.says()) == "[]" => {}
            (Some(1..), Some(item)) => item.end = line.end(),
            _ => return Err(Odd),
        }
    }
    Ok(found)
}

/// The file that an item of Nobi's leads to. None: it isn't Nobi's. However it is indented and quoted, it
/// puts in one plugin under Nobi's name and says nothing else.
fn leads_to(item: &str) -> Option<String> {
    let all = lines(item).ok()?;
    let mut said = all.iter().filter(|line| line.indent.is_some()).map(Line::says);
    if said.next()?.strip_prefix('-')?.trim() != "insert:" {
        return None;
    }
    let (first, second) = (said.next()?.strip_prefix("- ")?, said.next()?);
    let (one, two) = (pair(first.trim())?, pair(second)?);
    let of = |key: &str| [&one, &two].into_iter().find(|(name, _)| name == key).map(|(_, value)| plain(value));
    (said.next().is_none() && of("id").as_deref() == Some(NAME)).then(|| of("name")).flatten()
}

/// The file that Nobi's item leads to, if there is one.
pub(super) fn item(text: &str) -> Result<Option<String>, Odd> {
    Ok(items(text)?.into_iter().find_map(|at| leads_to(&text[at])))
}

/// `text` with Nobi's item leading to `file`, or without any.
pub(super) fn with_item(text: &str, file: Option<&str>) -> Result<String, Odd> {
    let mut out = text.to_string();
    for at in items(text)?.into_iter().rev() {
        let item = &text[at.clone()];
        if leads_to(item).is_some() {
            out.replace_range(at, "");
        } else if item.lines().any(|line| {
            let says = line.trim_start_matches([' ', '-', '{', '[']);
            says.strip_prefix("id:").is_some_and(|id| plain(id.trim_end_matches(['}', ']'])) == NAME)
        }) {
            // A plugin of that name that somebody else has put there.
            return Err(Odd);
        }
    }
    let ends = end_of_line(text);
    let Some(file) = file else {
        // A file with remarks alone keeps the harness from starting: what is left says that the list is empty.
        let bare = out != text && !out.trim().is_empty() && lines(&out)?.iter().all(|line| line.indent.is_none());
        return Ok(if bare { ended_with(out, &["[]".to_string()], ends) } else { out });
    };
    // An empty list has no place for an item.
    if let Some(line) = lines(&out)?.iter().find(|line| line.indent.is_some() && plain(line.says()) == "[]") {
        let at = line.at..line.end();
        out.replace_range(at, "");
    }
    let name = file.replace('\'', "''");
    let added = ["- insert:".to_string(), format!("    - id: {NAME}"), format!("      name: '{name}'")];
    Ok(ended_with(out, &added, ends))
}

// ── A name in a list: `plugins: enabled:` in Hermes' config.yaml ──────────────

/// The lines from `range` that belong to `key`, one of the names that stand `indent` in. Ends with the last line
/// that says something. `None`: there is no such name.
fn under(all: &[Line], range: Range<usize>, indent: usize, key: &str) -> Result<Option<Range<usize>>, Odd> {
    let mut found: Option<Range<usize>> = None;
    let mut open = None;
    for at in range {
        let line = &all[at];
        let Some(stands) = line.indent else { continue };
        // A list may stand right below its name, no step further in.
        if stands == indent && !line.is_item() {
            let (name, _) = pair(line.says()).ok_or(Odd)?;
            open = Some(name == key);
            if name == key {
                if found.is_some() {
                    return Err(Odd);
                }
                found = Some(at..at + 1);
                continue;
            }
        }
        match (open, &mut found) {
            (None, _) => return Err(Odd),
            _ if stands < indent => return Err(Odd),
            (Some(true), Some(found)) => found.end = at + 1,
            _ => {}
        }
    }
    Ok(found)
}

/// What stands behind the name in its line, without a remark.
fn value_of<'a>(line: &Line<'a>) -> Result<&'a str, Odd> {
    let (_, value) = pair(line.says()).ok_or(Odd)?;
    Ok(if value.starts_with('#') { "" } else { value.split(" #").next().unwrap_or_default().trim() })
}

/// The brackets of a list in the line of its name, and what stands between them (`list` has looked that it is words).
fn brackets(line: &str) -> Option<(&str, &str, &str)> {
    let (before, rest) = line.split_once('[')?;
    let (within, after) = rest.split_once(']')?;
    Some((before, within, after))
}

/// Such a line with Nobi's name as the last, and every other sign in it as it was. None: it has no brackets.
fn short_with(line: &str, empty: bool) -> Option<String> {
    let (before, within, after) = brackets(line)?;
    let words = within.trim_end();
    let (comma, space) = (if empty { "" } else { ", " }, &within[words.len()..]);
    Some(format!("{before}[{words}{comma}{NAME}{space}]{after}"))
}

/// Such a line without Nobi's name, and the comma that was for it.
fn short_without(line: &str) -> String {
    let Some((before, within, after)) = brackets(line) else { return line.to_string() };
    let mut words: Vec<&str> = within.split(',').collect();
    while let Some(at) = words.iter().position(|word| word.trim() == NAME) {
        let space = &words[at][words[at].trim_end().len()..];
        words.remove(at);
        // The first one's place is taken by the next, without the space that parted them.
        if let Some(next) = words.first_mut().filter(|_| at == 0) {
            *next = next.trim_start();
        } else if at == words.len() && !space.is_empty() {
            let rest = words.join(",");
            return format!("{before}[{rest}{space}]{after}");
        }
    }
    format!("{before}[{}]{after}", words.join(","))
}

/// How a list is written down.
enum List {
    /// An item a line; the lines of each, and how far in the dashes stand.
    Lines(Vec<Range<usize>>, usize),
    /// `[a, b]` in the line of its name; empty too where nothing stands there at all.
    Short(Vec<String>),
}

fn list(all: &[Line], at: &Range<usize>) -> Result<List, Odd> {
    let value = value_of(&all[at.start])?;
    if let Some(within) = value.strip_prefix('[').and_then(|rest| rest.strip_suffix(']')) {
        let odd = within.contains(['[', ']', '{', '}', '"', '\'', '#']) || at.len() > 1;
        let words = within.split(',').map(str::trim).filter(|word| !word.is_empty()).map(str::to_string);
        return if odd { Err(Odd) } else { Ok(List::Short(words.collect())) };
    }
    if !matches!(value, "" | "null" | "~") || (at.len() > 1 && !value.is_empty()) {
        return Err(Odd);
    }
    let mut found: Vec<Range<usize>> = Vec::new();
    let mut dashes = 0;
    for (line, says) in all.iter().enumerate().take(at.end).skip(at.start + 1) {
        let Some(stands) = says.indent else { continue };
        match found.last_mut() {
            None if says.is_item() => {
                dashes = stands;
                found.push(line..line + 1);
            }
            Some(_) if says.is_item() && stands == dashes => found.push(line..line + 1),
            Some(item) if stands > dashes => item.end = line + 1,
            _ => return Err(Odd),
        }
    }
    Ok(if found.is_empty() { List::Short(Vec::new()) } else { List::Lines(found, dashes) })
}

fn is_ours(all: &[Line], item: &Range<usize>) -> bool {
    item.len() == 1 && all[item.start].says().strip_prefix('-').is_some_and(|word| plain(word) == NAME)
}

fn has_us(all: &[Line], list: &List) -> bool {
    match list {
        List::Lines(items, _) => items.iter().any(|item| is_ours(all, item)),
        List::Short(words) => words.iter().any(|word| word == NAME),
    }
}

/// Where the plugins are, how far in their lists stand, and the lists that are there.
struct Plugins {
    all: Range<usize>,
    indent: usize,
    on: Option<Range<usize>>,
    off: Option<Range<usize>>,
}

fn plugins(all: &[Line]) -> Result<Option<Plugins>, Odd> {
    // What comes from elsewhere in the file (`<<: *base`) isn't seen here, and a list of our own would hide it.
    let borrows = |range: Range<usize>, indent| under(all, range, indent, "<<").map(|found| found.is_some());
    if borrows(0..all.len(), 0)? {
        return Err(Odd);
    }
    let Some(at) = under(all, 0..all.len(), 0, "plugins")? else { return Ok(None) };
    let value = value_of(&all[at.start])?;
    let within = at.start + 1..at.end;
    let indent = within.clone().find_map(|line| all[line].indent);
    if !matches!(value, "" | "{}" | "null" | "~") || (indent.is_some() && !value.is_empty()) || indent == Some(0) {
        return Err(Odd);
    }
    let indent = indent.unwrap_or(2);
    if borrows(within.clone(), indent)? {
        return Err(Odd);
    }
    let of = |key: &str| under(all, within.clone(), indent, key);
    Ok(Some(Plugins { indent, on: of("enabled")?, off: of("disabled")?, all: at }))
}

/// Whether Nobi's plugin is switched on.
pub(super) fn switched_on(text: &str) -> Result<bool, Odd> {
    let all = lines(text)?;
    let Some(plugins) = plugins(&all)? else { return Ok(false) };
    let has = |at: &Option<Range<usize>>| match at {
        Some(at) => list(&all, at).map(|list| has_us(&all, &list)),
        None => Ok(false),
    };
    Ok(has(&plugins.on)? && !has(&plugins.off)?)
}

/// `text` with Nobi's plugin switched on, or without a word of it.
pub(super) fn with_switch(text: &str, on: bool) -> Result<String, Odd> {
    let all = lines(text)?;
    let ends = end_of_line(text);
    let step = |by: usize, says: &str| format!("{}{says}", " ".repeat(by));
    let Some(plugins) = plugins(&all)? else {
        let added = ["plugins:".to_string(), step(2, "enabled:"), step(4, &format!("- {NAME}"))];
        return Ok(if on { ended_with(text.to_string(), &added, ends) } else { text.to_string() });
    };
    // The lines as they will be; None: gone. What is added stands with the line before it.
    let mut out: Vec<Option<String>> = all.iter().map(|line| Some(line.text.to_string())).collect();
    let add = |out: &mut Vec<Option<String>>, after: usize, line: String| {
        let before = out[after].get_or_insert_default();
        if !before.is_empty() && !before.ends_with('\n') {
            before.push_str(ends);
        }
        before.extend([line.as_str(), ends]);
    };
    let take = |out: &mut Vec<Option<String>>, at: &Range<usize>, key: &str| -> Result<bool, Odd> {
        let found = list(&all, at)?;
        if !has_us(&all, &found) {
            return Ok(false);
        }
        match found {
            List::Lines(items, _) => {
                let (ours, others): (Vec<_>, Vec<_>) = items.into_iter().partition(|item| is_ours(&all, item));
                ours.into_iter().flatten().for_each(|line| out[line] = None);
                if others.is_empty() {
                    out[at.start] = Some(step(plugins.indent, &format!("{key}: []{ends}")));
                    return Ok(true);
                }
            }
            List::Short(words) => {
                out[at.start] = Some(short_without(all[at.start].text));
                return Ok(words.iter().all(|word| word == NAME));
            }
        }
        Ok(false)
    };
    if let Some(off) = plugins.off.as_ref().filter(|_| on) {
        take(&mut out, off, "disabled")?;
    }
    match (&plugins.on, on) {
        (None, false) => {}
        (None, true) => {
            if !value_of(&all[plugins.all.start])?.is_empty() {
                out[plugins.all.start] = Some(format!("plugins:{ends}"));
            }
            add(&mut out, plugins.all.start, step(plugins.indent, "enabled:"));
            add(&mut out, plugins.all.start, step(plugins.indent + 2, &format!("- {NAME}")));
        }
        (Some(at), true) => match list(&all, at)? {
            list if has_us(&all, &list) => {}
            List::Lines(items, dashes) => {
                let last = items.last().map_or(at.start, |item| item.end - 1);
                add(&mut out, last, step(dashes, &format!("- {NAME}")));
            }
            List::Short(words) => match short_with(all[at.start].text, words.is_empty()) {
                Some(line) => out[at.start] = Some(line),
                // Nothing stands there at all.
                None => {
                    out[at.start] = Some(step(plugins.indent, &format!("enabled:{ends}")));
                    add(&mut out, at.start, step(plugins.indent + 2, &format!("- {NAME}")));
                }
            },
        },
        (Some(at), false) => {
            let alone = take(&mut out, at, "enabled")?;
            // What held nothing but Nobi's name was made for it.
            let inside = plugins.all.start + 1..plugins.all.end;
            let whole =
                inside.clone().all(|line| at.contains(&line)) && inside.clone().all(|i| all[i].indent.is_some());
            if alone && whole {
                plugins.all.clone().for_each(|line| out[line] = None);
            }
        }
    }
    Ok(out.into_iter().flatten().collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    const HERE: &str = "/home/o'neil/.local/share/nobi/agents/dsh.mjs";
    const OURS: &str = "- insert:\n    - id: nobi\n      name: '/home/o''neil/.local/share/nobi/agents/dsh.mjs'\n";

    /// Put in, found, put in once more without a change, and taken out without a trace.
    fn item_comes_and_goes(text: &str) -> String {
        let there = with_item(text, Some(HERE)).unwrap();
        assert_eq!(item(&there).unwrap().as_deref(), Some(HERE), "{there}");
        assert_eq!(with_item(&there, Some(HERE)).unwrap(), there);
        there
    }

    #[test]
    fn an_item_is_put_at_the_end_of_the_list_and_taken_out_again() {
        assert_eq!(item_comes_and_goes(""), OURS);
        let theirs = "# my plugins\n- insert:\n    - id: mine\n      name: '@me/mine'\n      config:\n        text: |\n          - insert:\n          # no remark\n\n- id: agent-default-model\n  config:\n    model: x\n# the end\n";
        let there = item_comes_and_goes(theirs);
        assert_eq!(there, format!("{theirs}{OURS}"));
        assert_eq!(with_item(&there, None).unwrap(), theirs);
        // Without an end to its last line, and with Windows' ends.
        assert_eq!(item_comes_and_goes("- id: a"), format!("- id: a\n{OURS}"));
        assert_eq!(item_comes_and_goes("- id: a\r\n"), format!("- id: a\r\n{}", OURS.replace('\n', "\r\n")));
        assert_eq!(item_comes_and_goes("# none yet\n[]\n"), format!("# none yet\n{OURS}"));
        assert_eq!(item_comes_and_goes("---\n- id: a\n"), format!("---\n- id: a\n{OURS}"));
    }

    /// Tried with 0.4.0-rc.2: it starts without the file and with an empty list, and not with a file that says nothing.
    #[test]
    fn a_list_that_is_empty_again_is_still_a_list() {
        let with = with_item("# mine\n[]\n", Some("/n/nobi.mjs")).unwrap();
        assert!(item(&with).unwrap().is_some() && !with.contains("[]"));
        assert_eq!(with_item(&with, None).unwrap(), "# mine\n[]\n");
        // Nothing but Nobi's item: the file goes with it.
        let alone = with_item("", Some("/n/nobi.mjs")).unwrap();
        assert_eq!(with_item(&alone, None).unwrap(), "");
        assert_eq!(with_item("# mine\n", None).unwrap(), "# mine\n", "not Nobi's doing");
    }

    #[test]
    fn an_item_that_was_written_anew_is_still_ours() {
        let other_way = "- insert:\n  - name: \"/old/nobi/agents/dsh.mjs\" # ours\n    id: 'nobi'\n- id: a\n";
        assert_eq!(item(other_way).unwrap().as_deref(), Some("/old/nobi/agents/dsh.mjs"));
        assert_eq!(with_item(other_way, Some(HERE)).unwrap(), format!("- id: a\n{OURS}"));
        assert_eq!(with_item(other_way, None).unwrap(), "- id: a\n");
        let plainly = "- insert:\n    - id: nobi\n      name: /home/u/nobi/agents/dsh.mjs\n";
        assert_eq!(item(plainly).unwrap().as_deref(), Some("/home/u/nobi/agents/dsh.mjs"));
    }

    #[test]
    fn what_isnt_understood_is_left_alone() {
        // Another plugin of that name, or ours with somebody's own words in it.
        for taken in [
            "- insert:\n    - id: nobi\n      name: '@me/nobi'\n      config:\n        a: 1\n",
            "- id: nobi\n  disabled: true\n",
            "- insert: [{id: nobi, name: x}]\n",
        ] {
            assert_eq!(item(taken), Ok(None), "{taken}");
            if !taken.contains("[{") {
                assert_eq!(with_item(taken, Some(HERE)), Err(Odd), "{taken}");
            }
        }
        for odd in ["plugins:\n  - a\n", "[{id: a}]\n", "- a\n---\n- b\n", "-\ta\n\t- b\n", "text\n"] {
            assert_eq!(with_item(odd, Some(HERE)), Err(Odd), "{odd}");
        }
        assert_eq!(items("- a\n...\n"), Err(Odd));
    }

    fn switch_comes_and_goes(text: &str) -> String {
        let there = with_switch(text, true).unwrap();
        assert_eq!(switched_on(&there), Ok(true), "{there}");
        assert_eq!(with_switch(&there, true).unwrap(), there);
        let gone = with_switch(&there, false).unwrap();
        assert!(!switched_on(&gone).unwrap() && !gone.contains("nobi"), "{gone}");
        there
    }

    #[test]
    fn the_name_is_put_into_the_list_that_is_there() {
        assert_eq!(switch_comes_and_goes(""), "plugins:\n  enabled:\n    - nobi\n");
        let theirs =
            "# Hermes\nmodel:\n  default: x # which\n  text: |\n    plugins:\n      enabled: no\ntoolsets:\n- cli\n";
        let there = switch_comes_and_goes(theirs);
        assert_eq!(there, format!("{theirs}plugins:\n  enabled:\n    - nobi\n"));
        assert_eq!(with_switch(&there, false).unwrap(), theirs, "what was made for it goes with it");

        // As people write it, and as Hermes does when it saves its settings.
        let people =
            "plugins:\n  enabled:\n    - disk-cleanup # mine\n\n  # what I don't want\n  disabled: [x]\nmodel: y\n";
        let there = switch_comes_and_goes(people);
        assert!(there.contains("    - disk-cleanup # mine\n    - nobi\n\n  # what"), "{there}");
        assert_eq!(with_switch(&there, false).unwrap(), people);
        let saved = "plugins:\n  disabled: []\n  enabled:\n  - a\n  - image_gen/b\nzone: z\n";
        let there = switch_comes_and_goes(saved);
        assert!(there.contains("  - image_gen/b\n  - nobi\nzone: z\n"), "{there}");
        assert_eq!(with_switch(&there, false).unwrap(), saved);
    }

    #[test]
    fn an_empty_or_a_short_list_will_do() {
        for none in ["plugins:\n", "plugins: {}\n", "plugins: null\n"] {
            assert_eq!(switch_comes_and_goes(none), "plugins:\n  enabled:\n    - nobi\n", "{none}");
        }
        assert_eq!(switch_comes_and_goes("plugins:\n  enabled: []\n"), "plugins:\n  enabled: [nobi]\n");
        assert_eq!(switch_comes_and_goes("plugins:\n    enabled: [a, b]\n"), "plugins:\n    enabled: [a, b, nobi]\n");
        let other = "plugins:\r\n  entries:\r\n    a:\r\n      b: 1\r\nx: 1";
        let there = switch_comes_and_goes(other);
        assert!(there.starts_with("plugins:\r\n  enabled:\r\n    - nobi\r\n  entries:\r\n"), "{there}");
        // Another list of its own stays where it is.
        let gone = with_switch("plugins:\n  enabled:\n  - nobi\n  entries:\n    a: 1\n", false).unwrap();
        assert_eq!(gone, "plugins:\n  enabled: []\n  entries:\n    a: 1\n");
    }

    #[test]
    fn who_switched_it_off_in_hermes_can_switch_it_on_here() {
        let off = "plugins:\n  enabled:\n  - a\n  disabled:\n  - nobi\n";
        assert_eq!(switched_on(off), Ok(false));
        assert_eq!(switched_on("plugins:\n  enabled: [nobi]\n  disabled: [nobi]\n"), Ok(false));
        assert_eq!(with_switch(off, true).unwrap(), "plugins:\n  enabled:\n  - a\n  - nobi\n  disabled: []\n");
        // Nobody asked for more than taking Nobi out.
        assert_eq!(with_switch(off, false).unwrap(), off);
    }

    #[test]
    fn settings_in_another_form_are_refused() {
        for odd in [
            "{plugins: {enabled: [a]}}\n",
            "plugins: {enabled: [a]}\n",
            "plugins:\n  enabled: a\n",
            "plugins:\n  enabled: [a,\n    b]\n",
            "plugins:\n  enabled: ['a', \"b\"]\n",
            "plugins:\n  - a\n",
            "plugins:\n  enabled:\n    a: 1\n",
            "plugins:\n\tenabled: []\n",
            "plugins:\n  enabled: []\nplugins:\n  enabled: []\n",
            "a: 1\n---\nplugins: {}\n",
            "just a text\n",
        ] {
            assert_eq!(with_switch(odd, true), Err(Odd), "{odd}");
        }
        // An item with a name of its own is no name.
        assert_eq!(switched_on("plugins:\n  enabled:\n    - nobi: 1\n"), Ok(false));
    }

    /// Files as people keep them: on and off again gives back every byte, or the file is refused as it stands.
    #[test]
    fn on_and_off_again_leaves_a_file_as_it_was_or_it_is_refused() {
        let lists = [
            // Remarks between the items, blank lines, a list in an item, quotes of both kinds.
            "# what I add\n\n- insert:\n    - id: llm # the one at home\n      name: '@deepseek-ai/dsh-llm'\n      config:\n        models:\n          - id: mock\n\n# and what I change\n- id: agent-default-model\n  config:\n    provider: \"mock\"\n\n# the end\n",
            // Windows' ends, no end to the last line, and both.
            "- id: a\r\n  config:\r\n    b: 1\r\n",
            "- id: a\n  config:\n    b: 1",
            "- id: a\r\n  config:\r\n    b: 1",
            // An anchor and what stands for it, a text over several lines, a list no step further in.
            "- id: a\n  config: &all\n    b: 1\n- id: b\n  config: *all\n",
            "- id: a\n  config:\n    say: |\n      - insert:\n      two\n- id: b\n  remove:\n  - x\n  - y\n",
            "---\n- id: a\n",
            "- id: a\t# after a tab\n",
        ];
        let refused = ["- id: a\n\tconfig: 1\n", "&top\n- id: a\n", "insert:\n  - id: a\n", "- id: a\n---\n- id: b\n"];
        for text in lists {
            let on = with_item(text, Some("/home/dev/it's here/nobi.mjs")).unwrap();
            assert_eq!(item(&on).unwrap().as_deref(), Some("/home/dev/it's here/nobi.mjs"), "{text}");
            let off = with_item(&on, None).unwrap();
            // A line nobody had ended is ended: YAML reads the same in both.
            assert_eq!(off.trim_end_matches(['\r', '\n']), text.trim_end_matches(['\r', '\n']), "{text}");
            assert!(off == text || !text.ends_with('\n'), "{text}");
        }
        for text in refused {
            assert_eq!((with_item(text, Some("/n")), with_item(text, None)), (Err(Odd), Err(Odd)), "{text}");
        }

        let settings = [
            "# Hermes\nmodel: # mine\n  default: x\n\nplugins:\n  # the good ones\n  enabled:\n    - a\n    # not sure\n    - b\n\n  entries:\n    a: {x: 1}\ntools: [a, b]\n",
            "model: x\r\nplugins:\r\n  enabled:\r\n    - a\r\nzone: z\r\n",
            "plugins:\n  enabled:\n    - a",
            "plugins:\r\n  enabled:\r\n  - a\r\n  disabled: []\r\nx: 1",
            // A list right below its name, and one in a single line.
            "plugins:\n  enabled:\n  - a\n  - b\nx: 1\n",
            "plugins:\n  enabled: [a, b] # both\nx: 1\n",
            "plugins:\n  enabled: [ a,b ]\nx: 1\n",
            "plugins:\n  enabled: [] # none yet\n  disabled: [c]\nx: 1\n",
            "base: &b\n  k: 1\nother: *b\nplugins:\n  enabled:\n    - a\n",
            "text: >\n  plugins:\n    enabled:\n      - nobi\nplugins:\n  enabled:\n    - a\n",
            "a: 1\n",
        ];
        let refused = [
            "plugins: &p\n  enabled:\n    - a\n",
            "plugins:\n  enabled: *mine\n",
            "plugins:\n  <<: *base\n  enabled:\n    - a\n",
            "base: &base\n  plugins: {enabled: [a]}\n<<: *base\n",
            "plugins:\n\tenabled:\n\t- a\n",
            "plugins:\n  enabled:\n    - a\n\t- b\n",
        ];
        for text in settings {
            let on = with_switch(text, true).unwrap();
            assert_eq!(switched_on(&on), Ok(true), "{text}");
            let off = with_switch(&on, false).unwrap();
            assert_eq!(off.trim_end_matches(['\r', '\n']), text.trim_end_matches(['\r', '\n']), "{text}");
            assert!(off == text || !text.ends_with('\n'), "{text}");
        }
        for text in refused {
            assert_eq!(with_switch(text, true), Err(Odd), "{text}");
        }
    }
}
