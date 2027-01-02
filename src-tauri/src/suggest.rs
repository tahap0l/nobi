//! Rules the history suggests: what the user has answered the same way every time.
//!
//! Clicking Allow on the same harmless command every day teaches a hand to click Allow.
//! So the settings window offers a rule for it, and for what is denied every time. It is
//! the user who adds it. Only what a rule can do anyway is suggested: nothing that needs
//! a hold is ever let through by one, and an answer given only now and then, or once the
//! other way, is no habit.
//!
//! Each suggestion is tried before it is shown: with the rule in place, every request it
//! was made from has to come out the way the user answered it.

use std::collections::{BTreeMap, BTreeSet};

use serde::Serialize;
use serde_json::{json, Value};

use crate::audit::Entry;
use crate::noted;
use crate::risk::Level;
use crate::rules::{self, Outcome, Request, SessionGrants};
use crate::settings::{Settings, UserRule};

/// How far back the history is looked at.
const WINDOW_MS: u64 = 30 * DAY_MS;
const DAY_MS: u64 = 24 * 60 * 60 * 1000;
/// How often the same answer makes a habit: to allow, on two days at least.
const ALLOWED: usize = 5;
const DENIED: usize = 3;
/// Different commands that begin alike before one rule is suggested for all of them.
const ALIKE: usize = 3;
/// Suggestions shown at once.
const MOST: usize = 5;
/// Requests of each a rule is tried on, and examples shown.
const TRIED: usize = 20;
const EXAMPLES: usize = 3;
/// Longest command suggested as it is, in characters.
const LONGEST: usize = 200;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Suggestion {
    /// Stands for the rule, to say that it isn't wanted.
    pub id: String,
    pub rule: UserRule,
    /// How often the user answered this way.
    pub times: usize,
    /// Some of the requests it was made from, when they weren't all the same.
    pub examples: Vec<String>,
}

/// What a rule would cover: a tool, and how its target is matched.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
struct Shape {
    tool: String,
    mode: &'static str,
    pattern: String,
}

/// The answers `log` keeps from the days that are looked at.
pub fn answers(log: &crate::audit::Log, now: u64) -> Vec<Entry> {
    log.since(now.saturating_sub(WINDOW_MS))
}

/// The rules `entries` suggest at `now`, most used first, without the ones in
/// `unwanted`.
pub fn from_history(entries: &[Entry], settings: &Settings, now: u64, unwanted: &[String]) -> Vec<Suggestion> {
    let mut found = all(entries, settings, now, unwanted);
    found.truncate(MOST);
    found
}

/// The rule that the last of `entries` made a habit of, if it did.
pub fn just_now(entries: &[Entry], settings: &Settings, now: u64, unwanted: &[String]) -> Option<Suggestion> {
    let (_, before) = entries.split_last()?;
    let known: Vec<String> = all(before, settings, now, unwanted).into_iter().map(|s| s.id).collect();
    all(entries, settings, now, unwanted).into_iter().find(|s| !known.contains(&s.id))
}

fn all(entries: &[Entry], settings: &Settings, now: u64, unwanted: &[String]) -> Vec<Suggestion> {
    let since = now.saturating_sub(WINDOW_MS);
    let by_hand = |e: &&Entry| {
        e.ts >= since
            && matches!(e.by.as_str(), "user" | "hotkey" | "batch" | "phone")
            && matches!(e.decision.as_str(), "allow" | "deny")
            // What holds here, a rule says. Whoever owns another machine could ask until there is one.
            && !crate::far::is_far(&e.session)
    };
    let mut groups: BTreeMap<Shape, Vec<&Entry>> = BTreeMap::new();
    for entry in entries.iter().filter(by_hand) {
        for shape in shapes(entry) {
            groups.entry(shape).or_default().push(entry);
        }
    }
    let mut found: Vec<(Suggestion, Vec<&Entry>)> = groups
        .into_iter()
        .filter_map(|(shape, entries)| Some((suggestion(&shape, &entries, settings)?, entries)))
        .filter(|(s, _)| !unwanted.contains(&s.id))
        .collect();
    // The wider one first: what it covers needs no rule of its own.
    found.sort_by_key(|(s, _)| (s.rule.mode == "exact", std::cmp::Reverse(s.times)));
    let mut covered: BTreeSet<&str> = BTreeSet::new();
    let mut chosen: Vec<Suggestion> = Vec::new();
    for (suggestion, entries) in found {
        if entries.iter().all(|e| covered.contains(e.id.as_str())) {
            continue;
        }
        covered.extend(entries.iter().map(|e| e.id.as_str()));
        chosen.push(suggestion);
    }
    chosen.sort_by_key(|s| std::cmp::Reverse(s.times));
    chosen
}

/// The rule for requests of one shape, if the user answers them all the same way and
/// the rule would do so too.
fn suggestion(shape: &Shape, entries: &[&Entry], settings: &Settings) -> Option<Suggestion> {
    let denied = entries.iter().filter(|e| e.decision == "deny").count();
    let allow = denied == 0;
    if !allow && denied < entries.len() {
        return None;
    }
    let days: BTreeSet<u64> = entries.iter().map(|e| e.ts / DAY_MS).collect();
    let targets: BTreeSet<&str> = entries.iter().map(|e| e.target.trim()).collect();
    let habit = if allow { entries.len() >= ALLOWED && days.len() > 1 } else { entries.len() >= DENIED };
    let wide = shape.mode == "prefix" && is_shell(&shape.tool);
    if !habit || (wide && targets.len() < ALIKE) {
        return None;
    }
    // Held is held: a rule can't take that over, and it would only make the next one a click.
    if allow && entries.iter().any(|e| matches!(e.level.as_str(), "high" | "critical") || e.engine_level.is_some()) {
        return None;
    }
    let first = entries.first()?;
    let one_place = entries.iter().all(|e| e.cwd == first.cwd);
    // A file rule names its folder; the rest hold where they were given.
    let project = if one_place { first.cwd.clone() } else { String::new() };
    let action = if allow { "allow" } else { "deny" };
    // What the user told the agent each time, if it was always the same.
    let message = if entries.iter().all(|e| e.message == first.message) && !allow { &first.message } else { "" };
    let rule = UserRule {
        id: String::new(),
        // Without a pattern to be known by, it goes by its tool.
        name: if shape.pattern.is_empty() { shape.tool.clone() } else { String::new() },
        tool: shape.tool.clone(),
        mode: shape.mode.into(),
        pattern: shape.pattern.clone(),
        project,
        action: action.into(),
        message: message.to_string(),
        ..UserRule::default()
    };
    if !works(&rule, entries, settings) {
        return None;
    }
    let id = noted::print_of(&[action, &rule.tool, &rule.mode, &rule.pattern, &rule.project].join("\u{0}"));
    let mut examples: Vec<String> = Vec::new();
    for e in entries.iter().rev() {
        let target = e.target.trim().to_string();
        if targets.len() > 1 && examples.len() < EXAMPLES && !examples.contains(&target) {
            examples.push(target);
        }
    }
    Some(Suggestion { id, rule, times: entries.len(), examples })
}

/// Whether the rule answers these requests as the user did, and nothing did so before.
fn works(rule: &UserRule, entries: &[&Entry], settings: &Settings) -> bool {
    let mut with = settings.clone();
    with.rules.push(UserRule { id: "suggested".into(), ..rule.clone() });
    let none = SessionGrants::default();
    let wanted = if rule.action == "allow" { Outcome::Allow } else { Outcome::Deny };
    entries.iter().rev().take(TRIED).all(|e| {
        let input = input_of(&e.tool, &e.target);
        let request = Request { tool: &e.tool, input: &input, cwd: &e.cwd, session: "", truncated: false };
        let after = rules::evaluate(&request, &with, &none);
        rules::evaluate(&request, settings, &none).outcome == Outcome::Ask
            && after.outcome == wanted
            && (wanted == Outcome::Deny || after.engine_level < Level::High)
    })
}

/// The arguments a request had, as far as its target tells them.
fn input_of(tool: &str, target: &str) -> Value {
    match tool {
        _ if is_shell(tool) => json!({ "command": target }),
        "WebFetch" => json!({ "url": target }),
        _ if tool.starts_with("mcp__") => serde_json::from_str(target).unwrap_or(Value::Null),
        _ => json!({ "file_path": target }),
    }
}

fn is_shell(tool: &str) -> bool {
    matches!(tool, "Bash" | "PowerShell")
}

// ── What a request has in common with others ──────────────────────────────────

/// The shapes of rule that would cover the request: a command as it is and by how it
/// begins, the files of a project, a site, an MCP server's tool.
fn shapes(entry: &Entry) -> Vec<Shape> {
    let tool = entry.tool.clone();
    let target = entry.target.trim();
    // The history hides secrets and cuts what is long: no rule can match that.
    if target.contains("•••") || target.ends_with('…') {
        return Vec::new();
    }
    let one = |mode, pattern: String| vec![Shape { tool: tool.clone(), mode, pattern }];
    if is_shell(&tool) {
        if target.is_empty() || target.contains('\n') || target.chars().count() > LONGEST {
            return Vec::new();
        }
        let mut found = one("exact", target.to_string());
        if let Some(start) = beginning(target) {
            found.extend(one("prefix", start));
        }
        return found;
    }
    if tool.starts_with("mcp__") {
        return one("contains", String::new());
    }
    match tool.as_str() {
        "Write" | "Edit" | "MultiEdit" | "NotebookEdit" => {
            let slash = if entry.cwd.contains('\\') { '\\' } else { '/' };
            let folder = format!("{}{slash}", entry.cwd.trim_end_matches(['/', '\\']));
            // Not from the home folder's root, or a drive's: that is no project.
            if entry.cwd.matches(['/', '\\']).count() < 2 || !target.starts_with(&folder) {
                return Vec::new();
            }
            one("prefix", folder)
        }
        "WebFetch" => target
            .strip_prefix("https://")
            .and_then(|rest| rest.split(['/', '?', '#']).next())
            .filter(|host| host.contains('.') && !host.contains(['@', ':']))
            .map(|host| one("prefix", format!("https://{host}/")))
            .unwrap_or_default(),
        _ => Vec::new(),
    }
}

/// Programs whose first word says nothing without the next, and which of those run
/// whatever comes after them: no rule is suggested for all of that.
const WITH_A_VERB: &[&str] = &[
    "git",
    "npm",
    "pnpm",
    "yarn",
    "bun",
    "cargo",
    "go",
    "docker",
    "kubectl",
    "gh",
    "make",
    "dotnet",
    "mvn",
    "gradle",
    "pip",
    "uv",
    "poetry",
    "composer",
    "bundle",
    "deno",
    "just",
    "nx",
    "turbo",
    "terraform",
    "flutter",
    "swift",
];
const RUNS_ANYTHING: &[&str] =
    &["exec", "dlx", "x", "api", "config", "alias", "eval", "ssh", "run", "run-script", "create", "init", "bash", "sh"];
/// Programs that check or format, and take files.
const CHECKS: &[&str] = &[
    "pytest",
    "eslint",
    "prettier",
    "tsc",
    "ruff",
    "mypy",
    "jest",
    "vitest",
    "rustfmt",
    "black",
    "flake8",
    "phpunit",
    "rspec",
    "ctest",
    "gofmt",
    "clang-format",
    "shellcheck",
    "biome",
    "oxlint",
];

/// How a command begins, when that says what it does: "git commit", "npm run build",
/// "eslint". None for one that runs another, or several.
fn beginning(command: &str) -> Option<String> {
    let plain = |word: &&str| {
        !word.starts_with('-') && word.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | ':' | '.'))
    };
    if command.contains(['|', '&', ';', '`', '$', '(', '{', '<', '>']) {
        return None;
    }
    let mut words = command.split(' ').filter(|w| !w.is_empty());
    let program = words.next().filter(plain)?;
    if CHECKS.contains(&program) {
        return Some(program.to_string());
    }
    if !WITH_A_VERB.contains(&program) {
        return None;
    }
    let verb = words.next().filter(plain)?;
    // A package's own script is what its name says.
    if matches!((program, verb), ("npm" | "pnpm" | "yarn" | "bun", "run")) {
        return Some(format!("{program} {verb} {}", words.next().filter(plain)?));
    }
    (!RUNS_ANYTHING.contains(&verb)).then(|| format!("{program} {verb}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: u64 = 1_800_000_000_000;

    /// `n` answers of the user's, one a day, newest last.
    fn given(n: usize, decision: &str, tool: &str, target: &str, cwd: &str) -> Vec<Entry> {
        (0..n)
            .map(|i| Entry {
                ts: NOW - (n - i) as u64 * DAY_MS,
                id: format!("{target}-{decision}-{i}"),
                tool: tool.into(),
                target: target.into(),
                cwd: cwd.into(),
                level: "low".into(),
                decision: decision.into(),
                by: "user".into(),
                ..Entry::default()
            })
            .collect()
    }

    fn suggest(entries: &[Entry]) -> Vec<Suggestion> {
        from_history(entries, &Settings { auto_allow_max: "medium".into(), ..Settings::default() }, NOW, &[])
    }

    fn rules_of(found: &[Suggestion]) -> Vec<String> {
        found
            .iter()
            .map(|s| {
                format!("{} {} {}:{} @{}", s.rule.action, s.rule.tool, s.rule.mode, s.rule.pattern, s.rule.project)
            })
            .collect()
    }

    #[test]
    fn a_command_allowed_every_time_makes_a_rule() {
        let five = given(5, "allow", "Bash", "npm test", "/w/app");
        let found = suggest(&five);
        assert_eq!(rules_of(&found), ["allow Bash exact:npm test @/w/app"]);
        assert_eq!((found[0].times, found[0].examples.len()), (5, 0));
        assert!(suggest(&five[1..]).is_empty(), "four times is no habit");
        // The fifth is the one that is news.
        let settings = Settings { auto_allow_max: "medium".into(), ..Settings::default() };
        assert_eq!(just_now(&five, &settings, NOW, &[]).as_ref(), found.first());
        let six = given(6, "allow", "Bash", "npm test", "/w/app");
        assert_eq!(just_now(&six, &settings, NOW, &[]), None);
        assert_eq!(just_now(&[], &settings, NOW, &[]), None);
        // All on one morning is one piece of work.
        let mut today = five.clone();
        today.iter_mut().for_each(|e| e.ts = NOW - 1_000);
        assert!(suggest(&today).is_empty());
        // Denied once, or answered by a rule: the user doesn't always say yes.
        let mixed: Vec<Entry> = five.iter().cloned().chain(given(1, "deny", "Bash", "npm test", "/w/app")).collect();
        assert!(suggest(&mixed).is_empty());
        let mut ruled = five.clone();
        ruled.iter_mut().for_each(|e| e.by = "rule".into());
        assert!(suggest(&ruled).is_empty());
        let mut old = five;
        old.iter_mut().for_each(|e| e.ts -= WINDOW_MS);
        assert!(suggest(&old).is_empty());
    }

    #[test]
    fn it_holds_everywhere_only_if_it_was_allowed_in_more_than_one_place() {
        let two =
            [given(3, "allow", "Bash", "cargo test", "/w/a"), given(3, "allow", "Bash", "cargo test", "/w/b")].concat();
        assert_eq!(rules_of(&suggest(&two)), ["allow Bash exact:cargo test @"]);
    }

    #[test]
    fn commands_that_begin_alike_make_one_rule() {
        let many = ["npm run build", "npm run build -- --watch", "npm run build -- --mode dev"]
            .map(|c| given(2, "allow", "Bash", c, "/w/app"))
            .concat();
        let found = suggest(&many);
        assert_eq!(rules_of(&found), ["allow Bash prefix:npm run build @/w/app"]);
        assert_eq!((found[0].times, found[0].examples.len()), (6, 3));
        // The one used most is in it already.
        let more = [many.clone(), given(9, "allow", "Bash", "npm run build", "/w/app")].concat();
        assert_eq!(rules_of(&suggest(&more)), ["allow Bash prefix:npm run build @/w/app"]);
        // One of them denied: only what was never denied is left.
        let one_no = [more, given(1, "deny", "Bash", "npm run build -- --publish", "/w/app")].concat();
        assert_eq!(rules_of(&suggest(&one_no)), ["allow Bash exact:npm run build @/w/app"]);
    }

    #[test]
    fn how_a_command_begins_is_a_rule_only_where_it_says_what_it_does() {
        for (command, start) in [
            ("git commit -m 'x'", Some("git commit")),
            ("eslint src", Some("eslint")),
            ("pnpm run lint --fix", Some("pnpm run lint")),
            ("npx some-package", None),
            ("docker run -it x", None),
            ("npm exec x", None),
            ("python script.py", None),
            ("git -C /x status", None),
            ("npm test && rm -rf x", None),
            ("echo $(whoami)", None),
            ("make", None),
        ] {
            assert_eq!(beginning(command).as_deref(), start, "{command}");
        }
    }

    #[test]
    fn what_needs_a_hold_is_never_suggested_to_go_through() {
        let mut held = given(8, "allow", "Bash", "git push --force", "/w/app");
        held.iter_mut().for_each(|e| e.level = "high".into());
        assert!(suggest(&held).is_empty());
        // Nor when a rule or an older engine called it less than it is.
        held.iter_mut().for_each(|e| e.level = "low".into());
        assert!(suggest(&held).is_empty());
        // What automatic approvals don't reach would do nothing.
        let medium = given(6, "allow", "Bash", "npm install left-pad", "/w/app");
        assert_eq!(suggest(&medium).len(), 1);
        let low_only = Settings { auto_allow_max: "low".into(), ..Settings::default() };
        assert!(from_history(&medium, &low_only, NOW, &[]).is_empty());
        let off = Settings { auto_allow_max: "none".into(), ..Settings::default() };
        assert!(from_history(&given(6, "allow", "Bash", "npm test", "/w/app"), &off, NOW, &[]).is_empty());
    }

    #[test]
    fn what_is_denied_every_time_makes_a_rule_that_says_why() {
        let mut no = given(3, "deny", "Bash", "git push", "/w/app");
        no.iter_mut().for_each(|e| e.message = "I push myself.".into());
        let found = suggest(&no);
        assert_eq!(rules_of(&found), ["deny Bash exact:git push @/w/app"]);
        assert_eq!(found[0].rule.message, "I push myself.");
        no[0].message = "Not now.".into();
        assert_eq!(suggest(&no)[0].rule.message, "", "Nobi's own words");
        // Also what is dangerous: a deny can always be a rule.
        let danger = given(3, "deny", "Bash", "rm -rf /", "/w/app");
        assert_eq!(rules_of(&suggest(&danger)), ["deny Bash exact:rm -rf / @/w/app"]);
    }

    #[test]
    fn files_sites_and_mcp_tools_are_known_by_where_they_are() {
        let edits = ["/w/app/src/a.ts", "/w/app/b.ts"].map(|f| given(3, "allow", "Edit", f, "/w/app")).concat();
        assert_eq!(rules_of(&suggest(&edits)), ["allow Edit prefix:/w/app/ @/w/app"]);
        let outside = given(6, "allow", "Edit", "/etc/hosts", "/w/app");
        assert!(suggest(&outside).is_empty());
        let docs =
            ["https://docs.rs/a", "https://docs.rs/b?x"].map(|u| given(3, "allow", "WebFetch", u, "/w/app")).concat();
        assert_eq!(rules_of(&suggest(&docs)), ["allow WebFetch prefix:https://docs.rs/ @/w/app"]);
        let issues = given(5, "allow", "mcp__github__get_issue", "{\"number\":3}", "/w/app");
        assert_eq!(rules_of(&suggest(&issues)), ["allow mcp__github__get_issue contains: @/w/app"]);
        // Questions and plans are the user's to answer.
        assert!(suggest(&given(9, "allow", "ExitPlanMode", "", "/w/app")).is_empty());
    }

    #[test]
    fn a_rule_that_is_there_or_unwanted_or_can_t_match_is_not_suggested() {
        let five = given(5, "allow", "Bash", "npm test", "/w/app");
        let settings = Settings { auto_allow_max: "medium".into(), ..Settings::default() };
        let found = from_history(&five, &settings, NOW, &[]);
        assert!(from_history(&five, &settings, NOW, &[found[0].id.clone()]).is_empty());
        let with = Settings { rules: vec![found[0].rule.clone()], ..settings.clone() };
        assert!(from_history(&five, &with, NOW, &[]).is_empty(), "it is there");
        let asks =
            UserRule { action: "ask".into(), pattern: "npm".into(), mode: "contains".into(), ..UserRule::default() };
        assert!(
            from_history(&five, &Settings { rules: vec![asks], ..settings }, NOW, &[]).is_empty(),
            "asked on purpose"
        );
        assert!(suggest(&given(6, "allow", "Bash", "curl -u admin:••• x", "/w/app")).is_empty(), "a secret is hidden");
        assert!(suggest(&given(6, "allow", "Bash", "a\nb", "/w/app")).is_empty());
    }

    #[test]
    fn the_most_used_come_first_and_few_are_shown() {
        let commands = ["ls a", "ls b", "ls c", "ls d", "ls e", "ls f", "ls g"];
        let all: Vec<Entry> =
            commands.iter().enumerate().flat_map(|(i, c)| given(5 + i, "allow", "Bash", c, "/w/app")).collect();
        let found = suggest(&all);
        assert_eq!(found.iter().map(|s| s.times).collect::<Vec<_>>(), [11, 10, 9, 8, 7]);
    }
}
