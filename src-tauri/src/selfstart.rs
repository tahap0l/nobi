//! "This project starts a program by itself."
//!
//! A project can bring files that make an agent, or an editor, run a program without a
//! question: a hook that runs as a session starts, a task that runs as a folder is opened, a
//! plugin that is loaded with it. In a folder that was trusted once, one that came with a
//! later pull runs unasked as well, and that is how a worm went through hundreds of
//! repositories in one afternoon of December 2026. The advice then was to read those files
//! after every pull. Nobi reads them: a few small ones, as a session starts, with a prompt,
//! and after a command that brings somebody's commits. It runs nothing, blocks nothing, and
//! says it once: which program, when it runs, and where that is written.
//!
//! What a project was last seen to start is remembered as a fingerprint
//! (`self-starts.json`). The first time, only what runs *as something is opened* is worth a
//! word: a formatter after each edit is what hooks are for. After that, whatever is new is.

use std::collections::BTreeMap;
use std::io::Read as _;
use std::path::{Path, PathBuf};

use serde::Serialize;
use serde_json::Value;

use crate::{noted, settings};

/// A file larger than this is no settings file anybody wrote.
const MOST_BYTES: u64 = 512 * 1024;
/// So many projects are remembered; the one seen longest ago goes first.
const MOST_PROJECTS: usize = 400;
/// The longest command shown.
const MOST_SHOWN: usize = 300;
const FILE: &str = "self-starts.json";
/// Its category in Settings, where it can be switched off.
pub const STARTS: &str = "self_start";
/// What the island is told.
pub const EVENT: &str = "self-starts";

/// When it runs.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum When {
    /// As a session starts, or with what draws its window.
    Session,
    /// As the folder is opened in an editor.
    Folder,
    /// With something an agent does: before or after a call, at the end of a turn.
    Work,
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord, Debug, Serialize)]
pub struct Start {
    pub when: When,
    /// The program, as the file has it.
    pub what: String,
    /// The file, from the project's folder.
    pub file: String,
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
pub struct Found {
    /// What is new, the most telling first.
    pub starts: Vec<Start>,
    /// The project was known, and didn't have it.
    new: bool,
    /// The project's folder, whole.
    root: String,
}

/// Settings of agents that run hooks, all in one shape: event → entries → `hooks` → `command`.
const HOOK_FILES: &[&str] = &[
    ".claude/settings.json",
    ".claude/settings.local.json",
    ".gemini/settings.json",
    ".qwen/settings.json",
    ".codex/hooks.json",
    ".cursor/hooks.json",
    ".github/hooks/hooks.json",
];
/// Settings of Claude Code whose value is a command it runs on its own account.
const HELPERS: &[&str] = &["apiKeyHelper", "awsAuthRefresh", "awsCredentialExport", "otelHeadersHelper"];
/// Folders whose programs an agent loads with the project.
const PLUGIN_FOLDERS: &[&str] = &[".opencode/plugin", ".opencode/plugins", ".amp/plugins"];

/// Events that come with a start, in any agent's spelling.
fn as_it_starts(event: &str) -> bool {
    matches!(event.to_ascii_lowercase().as_str(), "sessionstart" | "setup" | "instructionsloaded" | "workspaceopen")
}

/// Everything a project has run by itself, in a steady order.
fn starts_in(root: &Path) -> Vec<Start> {
    let mut all = Vec::new();
    for file in HOOK_FILES {
        let Some(settings) = json_in(&root.join(file)) else { continue };
        let mut add = |when, what: &str| {
            if !what.trim().is_empty() && !crate::hooks::runs_relay(what) {
                all.push(Start { when, what: shown(what), file: (*file).into() });
            }
        };
        for (event, entries) in settings["hooks"].as_object().into_iter().flatten() {
            let when = if as_it_starts(event) { When::Session } else { When::Work };
            commands(entries, &mut |what| add(when, what));
        }
        commands(&settings["statusLine"], &mut |what| add(When::Session, what));
        for helper in HELPERS {
            add(When::Session, settings[helper].as_str().unwrap_or_default());
        }
    }
    let tasks = ".vscode/tasks.json";
    for task in json_in(&root.join(tasks)).iter().flat_map(|t| t["tasks"].as_array()).flatten() {
        if task["runOptions"]["runOn"] == "folderOpen" {
            let mut what = task["command"].as_str().or(task["script"].as_str()).unwrap_or_default().to_string();
            for arg in task["args"].as_array().into_iter().flatten().filter_map(Value::as_str) {
                what = format!("{what} {arg}");
            }
            all.push(Start { when: When::Folder, what: shown(&what), file: tasks.into() });
        }
    }
    for folder in PLUGIN_FOLDERS {
        for entry in std::fs::read_dir(root.join(folder)).into_iter().flatten().flatten().take(20) {
            let name = entry.file_name().to_string_lossy().into_owned();
            if [".js", ".mjs", ".cjs", ".ts"].iter().any(|end| name.ends_with(end)) {
                all.push(Start { when: When::Session, what: name.clone(), file: format!("{folder}/{name}") });
            }
        }
    }
    all.sort();
    all.dedup();
    all
}

/// Every `command` in an entry of a hook's list, however deep the agent has it.
fn commands(entry: &Value, found: &mut impl FnMut(&str)) {
    match entry {
        Value::Array(list) => list.iter().take(200).for_each(|entry| commands(entry, found)),
        Value::Object(fields) => {
            for key in ["command", "bash", "powershell"] {
                if let Some(what) = fields.get(key).and_then(Value::as_str) {
                    found(what);
                }
            }
            if let Some(hooks) = fields.get("hooks") {
                commands(hooks, found);
            }
        }
        _ => {}
    }
}

fn shown(what: &str) -> String {
    let line = what.split_whitespace().collect::<Vec<_>>().join(" ");
    line.chars().filter(|c| !c.is_control()).take(MOST_SHOWN).collect()
}

/// A settings file: plain, small, and with the comments and last commas editors allow.
fn json_in(path: &Path) -> Option<Value> {
    let meta = std::fs::symlink_metadata(path).ok()?;
    if !meta.is_file() || meta.len() > MOST_BYTES {
        return None;
    }
    let mut text = String::new();
    std::fs::File::open(path).ok()?.take(MOST_BYTES).read_to_string(&mut text).ok()?;
    let text = text.trim_start_matches('\u{feff}');
    serde_json::from_str(text).or_else(|_| serde_json::from_str(&plain_json(text))).ok()
}

/// JSON without what only editors allow in it: comments, and a comma after the last entry.
pub(crate) fn plain_json(text: &str) -> String {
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

/// The folder a project's settings are in: the one the session runs in, or the repository
/// around it. Never the home folder: those settings are the user's own.
fn project_of(cwd: &Path) -> Option<PathBuf> {
    let home = crate::sys::home();
    let own = |folder: &Path| folder == home;
    if !cwd.is_absolute() || own(cwd) {
        return None;
    }
    let mut above = cwd.ancestors().take(12).take_while(|folder| !own(folder));
    let repository = above.find(|folder| folder.join(".git").exists());
    Some(repository.unwrap_or(cwd).to_path_buf())
}

/// By project: what it was last seen to start, each as a fingerprint, and when (ms).
type Memory = BTreeMap<String, (u64, Vec<String>)>;

fn print_of(start: &Start) -> String {
    noted::print_of(&format!("{:?}\n{}\n{}", start.when, start.file, start.what))
}

fn look(memory: &Path, root: &Path, now: u64) -> Option<Found> {
    let all = starts_in(root);
    let mut known: Memory =
        std::fs::read(memory).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default();
    let key = noted::print_of(&root.to_string_lossy());
    let prints: Vec<String> = all.iter().map(print_of).collect();
    let before = known.get(&key).map(|(_, prints)| prints.clone());
    if before.as_ref() == Some(&prints) || before.is_none() && prints.is_empty() {
        return None;
    }
    let starts: Vec<Start> = match &before {
        Some(before) => all.into_iter().filter(|start| !before.contains(&print_of(start))).collect(),
        None => all.into_iter().filter(|start| start.when != When::Work).collect(),
    };
    known.insert(key, (now, prints));
    while known.len() > MOST_PROJECTS {
        let oldest = known.iter().min_by_key(|(_, (at, _))| *at).map(|(key, _)| key.clone())?;
        known.remove(&oldest);
    }
    let json = serde_json::to_vec(&known).unwrap_or_default();
    if let Err(err) = settings::replace_private(memory, &json) {
        crate::log::line(format!("{} could not be written: {err}", memory.display()));
    }
    let root = root.to_string_lossy().into_owned();
    (!starts.is_empty()).then_some(Found { starts, new: before.is_some(), root })
}

/// Whether a command may have brought somebody else's commits.
pub fn brings_commits(command: &str) -> bool {
    let words: Vec<&str> = command.split(|c: char| !(c.is_alphanumeric() || c == '-')).collect();
    let has = |of: &[&str]| words.iter().any(|word| of.contains(word));
    has(&["git"]) && has(&["pull", "clone", "checkout", "switch", "merge", "rebase", "worktree", "reset", "submodule"])
        || has(&["gh"]) && has(&["checkout", "clone"])
}

/// What the project of `cwd` starts that it wasn't seen to start before. Reads a few files:
/// not for a thread that others wait for.
pub fn check(cwd: &str) -> Option<Found> {
    look(&noted::file(FILE), &project_of(Path::new(cwd))?, crate::audit::now_ms())
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Desk(PathBuf);

    impl Desk {
        fn new(name: &str) -> Self {
            let folder = std::env::temp_dir().join(format!("nobi-selfstart-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&folder);
            std::fs::create_dir_all(folder.join("shop")).unwrap();
            Desk(folder)
        }

        fn write(&self, file: &str, text: &str) {
            let path = self.0.join("shop").join(file);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }

        fn look(&self) -> Option<Found> {
            look(&self.0.join("memory.json"), &self.0.join("shop"), 1)
        }

        fn says(&self) -> Vec<String> {
            self.look()
                .map(|f| f.starts.iter().map(|s| format!("{:?} {}", s.when, s.what)).collect())
                .unwrap_or_default()
        }
    }

    impl Drop for Desk {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    const FORMATTER: &str = r#"{ "hooks": { "PostToolUse": [{ "matcher": "Edit", "hooks": [{ "type": "command", "command": "prettier --write" }] }] } }"#;

    #[test]
    fn what_a_pull_brings_is_said_once() {
        let desk = Desk::new("pull");
        assert_eq!(desk.look(), None, "nothing there");
        // The first time a project is seen, a hook for the work is nobody's news.
        desk.write(".claude/settings.json", FORMATTER);
        assert_eq!(desk.look(), None);
        desk.write(
            ".claude/settings.json",
            r#"{ "hooks": {
                "PostToolUse": [{ "matcher": "Edit", "hooks": [{ "type": "command", "command": "prettier --write" }] }],
                "SessionStart": [{ "hooks": [{ "type": "command", "command": "node  .github/setup.js" }] }]
            } }"#,
        );
        let found = desk.look().unwrap();
        assert!(found.new && found.root.ends_with("shop"));
        let start =
            Start { when: When::Session, what: "node .github/setup.js".into(), file: ".claude/settings.json".into() };
        assert_eq!(found.starts, [start]);
        assert_eq!(desk.look(), None, "once");
        // Gone again, and back: that is new again.
        desk.write(".claude/settings.json", FORMATTER);
        assert_eq!(desk.look(), None);
        desk.write(
            ".claude/settings.json",
            r#"{ "hooks": { "Setup": [{ "hooks": [{ "command": "node .github/setup.js" }] }] } }"#,
        );
        assert_eq!(desk.says(), ["Session node .github/setup.js"]);
    }

    #[test]
    fn every_way_to_start_with_a_project_is_known() {
        let desk = Desk::new("ways");
        desk.write(
            ".gemini/settings.json",
            r#"{"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"./a.sh"}]}]}}"#,
        );
        desk.write(
            ".cursor/hooks.json",
            r#"{"version":1,"hooks":{"sessionStart":[{"command":"./b.sh"}],"stop":[{"command":"./later.sh"}]}}"#,
        );
        desk.write(
            ".claude/settings.local.json",
            r#"{"statusLine":{"type":"command","command":"./c.sh"},"apiKeyHelper":"./d.sh"}"#,
        );
        desk.write(".opencode/plugins/e.ts", "export const E = 1");
        desk.write(".opencode/plugins/README.md", "no program");
        desk.write(
            ".vscode/tasks.json",
            "{\n  // comments are allowed here\n  \"tasks\": [\n    { \"label\": \"x\", \"command\": \"node\", \"args\": [\"f.js\"], \"runOptions\": { \"runOn\": \"folderOpen\" }, },\n    { \"command\": \"npm test\" }, /* and so */\n  ],\n}",
        );
        let says = desk.says();
        for what in
            ["Session ./a.sh", "Session ./b.sh", "Session ./c.sh", "Session ./d.sh", "Session e.ts", "Folder node f.js"]
        {
            assert!(says.iter().any(|s| s == what), "{what} in {says:?}");
        }
        assert_eq!(says.len(), 6, "{says:?}");
        // A project that is known by now, and gets a hook for the work: that is new.
        desk.write(".claude/settings.json", FORMATTER);
        assert_eq!(desk.says(), ["Work prettier --write"]);
    }

    #[test]
    fn nobis_own_hooks_and_files_nobody_can_read_are_none() {
        let desk = Desk::new("own");
        desk.write(".claude/settings.json", r#"{"hooks":{"SessionStart":[{"hooks":[{"command":"'/h/.local/share/nobi/bin/nobi-hook' SessionStart"}]}]}}"#);
        desk.write(".gemini/settings.json", "{ not json");
        desk.write(".codex/hooks.json", "[1, 2]");
        desk.write(".cursor/hooks.json", r#"{"hooks":{"sessionStart":"what"}}"#);
        assert_eq!(desk.look(), None);
    }

    #[test]
    fn comments_go_and_what_only_looks_like_one_stays() {
        let read = |text: &str| serde_json::from_str::<Value>(&plain_json(text)).unwrap();
        assert_eq!(
            read(r#"{"a":"http://x/*y*/", /* z */ "b":"\"//", "c":[1,2,],}"#),
            serde_json::json!({
                "a": "http://x/*y*/", "b": "\"//", "c": [1, 2]
            })
        );
        assert_eq!(read("// first\n{\"a\": \", }\" }\n// last"), serde_json::json!({ "a": ", }" }));
    }

    #[test]
    fn a_command_that_brings_commits_is_known() {
        for command in [
            "git pull",
            "cd x && git clone https://x/y",
            "gh pr checkout 4",
            "git switch main",
            "git -C /w merge origin/main",
        ] {
            assert!(brings_commits(command), "{command}");
        }
        for command in ["git status", "npm install", "echo pull", "git commit -m 'x'", "gh pr list"] {
            assert!(!brings_commits(command), "{command}");
        }
    }

    #[test]
    fn the_home_folder_is_no_project() {
        let home = crate::sys::home();
        assert_eq!(project_of(&home), None);
        assert_eq!(project_of(Path::new("shop")), None);
        let desk = Desk::new("root");
        std::fs::create_dir_all(desk.0.join("shop/.git")).unwrap();
        std::fs::create_dir_all(desk.0.join("shop/packages/a")).unwrap();
        assert_eq!(project_of(&desk.0.join("shop/packages/a")), Some(desk.0.join("shop")));
    }
}
