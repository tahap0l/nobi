//! Nobi's hooks in a TOML file, where each is a table of its own in the list `hooks`: Kimi
//! Code's settings and Mistral Vibe's `hooks.toml`.
//!
//! They are told by their command, wherever they stand and whoever wrote them down last: an
//! agent that saves its settings leaves no remark in them. Everything else stays as it is,
//! byte for byte, and what comes out is read again before anybody is shown it.

use std::ops::Range;

use serde_json::Value;

use crate::i18n::say;

/// One of the hooks: its event, its command and the time it gets.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Hook {
    pub event: String,
    pub command: String,
    pub timeout: u64,
}

/// What the agent calls the event in a hook, and whether each wants a name.
pub(super) struct Form {
    pub event: &'static str,
    pub named: bool,
}

/// The hooks in `text` whose command is one of `ours`.
pub(super) fn ours_in(text: &str, form: &Form, ours: &dyn Fn(&str) -> bool) -> Result<Vec<Hook>, String> {
    let file = text.parse::<toml::Table>().map_err(|err| err.message().to_string())?;
    let word = |hook: &toml::Value, key: &str| hook.get(key).and_then(toml::Value::as_str).map(str::to_string);
    let all = file.get("hooks").and_then(toml::Value::as_array).into_iter().flatten();
    Ok(all
        .filter_map(|hook| {
            let timeout = hook.get("timeout").and_then(toml::Value::as_integer).unwrap_or(0);
            Some(Hook {
                event: word(hook, form.event)?,
                command: word(hook, "command")?,
                timeout: u64::try_from(timeout).unwrap_or(0),
            })
        })
        .filter(|hook| ours(&hook.command))
        .collect())
}

/// `text` without the hooks that are `ours`, and with `hooks` at its end.
pub(super) fn with(
    text: &str,
    form: &Form,
    ours: &dyn Fn(&str) -> bool,
    hooks: &[Hook],
    path: &str,
) -> Result<String, String> {
    let mut out = text.to_string();
    let ranges: Vec<Range<usize>> = tables(text).into_iter().filter(|at| is_ours(&text[at.clone()], ours)).collect();
    for at in ranges.into_iter().rev() {
        out.replace_range(at, "");
    }
    let ends = if text.contains("\r\n") { "\r\n" } else { "\n" };
    if !hooks.is_empty() && !out.is_empty() && !out.ends_with('\n') {
        out.push_str(ends);
    }
    for hook in hooks {
        if !out.is_empty() {
            out.push_str(ends);
        }
        out.push_str(&written(hook, form).replace('\n', ends));
    }
    let whole = |text: &str| text.parse::<toml::Table>().ok();
    let rest = |text: &str| {
        let mut file = whole(text)?;
        let others = file.remove("hooks").and_then(|all| all.as_array().cloned()).unwrap_or_default();
        let is_other = |hook: &toml::Value| !hook.get("command").and_then(toml::Value::as_str).is_some_and(ours);
        Some((file, others.into_iter().filter(is_other).collect::<Vec<_>>()))
    };
    // Written in a way no table can be added to, or not where it was looked for.
    if rest(&out).is_none() || rest(&out) != rest(text) || ours_in(&out, form, ours).as_deref() != Ok(hooks) {
        return Err(say!(
            "Nobi can't change the hooks in {path}: write each of them as a [[hooks]] table, then try again.",
            "Nobi {path} içindeki hook'ları değiştiremiyor: her birini bir [[hooks]] tablosu olarak yaz, sonra yeniden dene.",
            path = path
        ));
    }
    Ok(out)
}

fn written(hook: &Hook, form: &Form) -> String {
    // A JSON string is a TOML string.
    let text = |value: &str| Value::String(value.into()).to_string();
    let name = if form.named { format!("name = {}\n", text(&format!("nobi-{}", hook.event))) } else { String::new() };
    let (event, command) = (text(&hook.event), text(&hook.command));
    format!("[[hooks]]\n{name}{} = {event}\ncommand = {command}\ntimeout = {}\n", form.event, hook.timeout)
}

fn is_ours(table: &str, ours: &dyn Fn(&str) -> bool) -> bool {
    let Ok(read) = table.parse::<toml::Table>() else { return false };
    let hook = read.get("hooks").and_then(toml::Value::as_array).and_then(|all| all.first());
    hook.and_then(|hook| hook.get("command")).and_then(toml::Value::as_str).is_some_and(ours)
}

/// Where each `[[hooks]]` table is: from the empty line before its header to the end of its
/// last value. A remark after that may be about what follows.
fn tables(text: &str) -> Vec<Range<usize>> {
    let mut found = Vec::new();
    let mut open: Option<Range<usize>> = None;
    let mut inside = Inside::default();
    let mut at = 0;
    let mut blank = None;
    for line in text.split_inclusive('\n') {
        let start = at;
        at += line.len();
        let bare = line.trim();
        let goes_on = inside.goes_on();
        inside.read(line);
        if !goes_on && bare.starts_with('[') {
            found.extend(open.take());
            if bare.split('#').next().map(|head| head.replace([' ', '\t'], "")).as_deref().map(str::trim_end)
                == Some("[[hooks]]")
            {
                open = Some(blank.unwrap_or(start)..at);
            }
        } else if goes_on || !(bare.is_empty() || bare.starts_with('#')) {
            if let Some(table) = &mut open {
                table.end = at;
            }
        }
        blank = (!goes_on && bare.is_empty()).then_some(start);
    }
    found.extend(open);
    found
}

/// What a line leaves open for the next: a text over several lines, or a list.
#[derive(Default)]
struct Inside {
    text: Option<&'static str>,
    lists: usize,
}

impl Inside {
    fn goes_on(&self) -> bool {
        self.text.is_some() || self.lists > 0
    }

    fn read(&mut self, line: &str) {
        let mut rest = line;
        // A header opens no list.
        let header = !self.goes_on() && line.trim_start().starts_with('[');
        while !rest.is_empty() {
            if let Some(end) = self.text {
                // Only a text between three double quotes knows a backslash.
                let stops = ["\\", end];
                let stop = if end == "\"\"\"" { &stops[..] } else { &stops[1..] };
                let Some((at, what)) = stop.iter().filter_map(|w| Some((rest.find(w)?, *w))).min() else { return };
                let mut after = at + what.len();
                if what == end {
                    self.text = None;
                } else {
                    after += rest[after..].chars().next().map_or(0, char::len_utf8);
                }
                rest = &rest[after..];
                continue;
            }
            if let Some(end) = ["\"\"\"", "'''"].into_iter().find(|mark| rest.starts_with(mark)) {
                self.text = Some(end);
                rest = &rest[3..];
                continue;
            }
            let mut chars = rest.chars();
            match chars.next() {
                Some('#') => return,
                Some('[' | '{') if !header => self.lists += 1,
                Some(']' | '}') if !header => self.lists = self.lists.saturating_sub(1),
                Some(quote @ ('"' | '\'')) => {
                    while let Some(c) = chars.next() {
                        if c == '\\' && quote == '"' {
                            chars.next();
                        } else if c == quote {
                            break;
                        }
                    }
                }
                _ => {}
            }
            rest = chars.as_str();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const KIMI: Form = Form { event: "event", named: false };
    const VIBE: Form = Form { event: "type", named: true };

    fn ours(command: &str) -> bool {
        command.contains("nobi-hook") && !command.contains("mine")
    }

    fn hooks() -> Vec<Hook> {
        let one = |event: &str, timeout| Hook {
            event: event.into(),
            command: format!("'/opt/no\"bi/nobi-hook' kimi {event}"),
            timeout,
        };
        vec![one("PreToolUse", 120), one("Stop", 10)]
    }

    #[test]
    fn hooks_come_and_go_and_leave_every_byte_of_the_rest() {
        let files = [
            "",
            "default_model = \"k2\"\n",
            "# mine\ndefault_model = \"k2\" # [[hooks]]\n\n[models.k2]\nid = \"k2\"\n",
            "[[hooks]]\nevent = \"Stop\"\ncommand = \"notify-send done\"\n\n# about the one below\n[[hooks]]\nevent = \"Stop\"\ncommand = '''\nsh -c \"\n[[hooks]]\n\"'''\n",
            "prompt = \"\"\"\n[[hooks]]\ncommand = \\\"\"\"nobi-hook\n\"\"\"\nlist = [\n  \"a\", # ]\n  \"[[hooks]]\",\n]\n",
            "a = 1\r\n\r\n[b]\r\nc = 2\r\n",
        ];
        for before in files {
            let after = with(before, &KIMI, &ours, &hooks(), "config.toml").expect(before);
            assert!(after.starts_with(before), "{after}");
            assert_eq!(ours_in(&after, &KIMI, &ours).unwrap(), hooks(), "{after}");
            assert_eq!(with(&after, &KIMI, &ours, &hooks(), "").unwrap(), after, "once is enough");
            assert_eq!(with(&after, &KIMI, &ours, &[], "").unwrap(), before);
        }
        // A last line without its end gets one: the only thing that stays.
        let after = with("a = 1", &KIMI, &ours, &hooks(), "").unwrap();
        assert_eq!(with(&after, &KIMI, &ours, &[], "").unwrap(), "a = 1\n");
    }

    #[test]
    fn an_agent_that_saved_its_settings_changes_nothing_about_whose_a_hook_is() {
        // Another order, other quotes, its own hook in between and settings after them.
        let saved = "[[hooks]]\ntimeout = 5\ncommand = '/opt/nobi-hook kimi PreToolUse'\nevent = 'PreToolUse'\n[[hooks]]\nevent = \"Stop\"\ncommand = \"/opt/mine/nobi-hook-log\"\n\n[ui]\ntheme = \"dark\"\n";
        assert_eq!(ours_in(saved, &KIMI, &ours).unwrap()[0].timeout, 5);
        let bare = with(saved, &KIMI, &ours, &[], "").unwrap();
        assert_eq!(
            bare,
            "[[hooks]]\nevent = \"Stop\"\ncommand = \"/opt/mine/nobi-hook-log\"\n\n[ui]\ntheme = \"dark\"\n"
        );
        let again = with(saved, &KIMI, &ours, &hooks(), "").unwrap();
        assert!(again.starts_with(&bare) && ours_in(&again, &KIMI, &ours).unwrap() == hooks());
    }

    #[test]
    fn what_no_table_can_be_added_to_is_left_alone() {
        for file in
            ["hooks = []\n", "hooks = [{ event = \"Stop\", command = \"/opt/nobi-hook kimi Stop\" }]\n", "hooks = 3\n"]
        {
            let refused = with(file, &KIMI, &ours, &hooks(), "/home/me/config.toml").unwrap_err();
            assert!(refused.contains("/home/me/config.toml") && refused.contains("[[hooks]]"), "{refused}");
        }
        assert!(ours_in("a = \n", &KIMI, &ours).is_err());
    }

    #[test]
    fn vibes_hooks_have_names() {
        let hook = [Hook { event: "pre_tool".into(), command: "/opt/nobi-hook vibe pre_tool".into(), timeout: 120 }];
        let after = with("", &VIBE, &ours, &hook, "").unwrap();
        assert_eq!(
            after,
            "[[hooks]]\nname = \"nobi-pre_tool\"\ntype = \"pre_tool\"\ncommand = \"/opt/nobi-hook vibe pre_tool\"\ntimeout = 120\n"
        );
        assert_eq!(ours_in(&after, &VIBE, &ours).unwrap(), hook);
    }
}
