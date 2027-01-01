//! Whose machine a piece of work is about.
//!
//! The engine, the rules and what writes an agent's hooks were made for this computer: they ask it for the home
//! folder, for its system, for what lies at a path. For a session on another machine (`far`) the same questions have
//! that machine's answers, and none about a disk: what would need a look finds nothing, so nothing is made light of.
//! Files are there as they were looked at, for a settings file to be written; one that wasn't is no file here.
//!
//! It holds for one call, on the thread that makes it (`on`). Nothing it is about may wait or go to another thread.

use std::cell::RefCell;
use std::path::{Path, PathBuf};
use std::rc::Rc;

use crate::i18n::say;

/// Another machine. They are all Linux.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Machine {
    /// The home folder of the account there; "" where nobody said.
    pub home: String,
    /// Where $CLAUDE_CONFIG_DIR moves Claude Code's own to.
    pub claude: Option<String>,
    /// Where Nobi's relay lies there.
    pub relay: String,
    /// The settings files that were looked at, each with what stood in it; None: there is none.
    pub files: Vec<(String, Option<Vec<u8>>)>,
}

thread_local! {
    static FAR: RefCell<Option<Rc<Machine>>> = const { RefCell::new(None) };
}

/// Does `work`, all of which is about `machine`.
pub fn on<T>(machine: Machine, work: impl FnOnce() -> T) -> T {
    struct Back(Option<Rc<Machine>>);
    impl Drop for Back {
        fn drop(&mut self) {
            FAR.set(self.0.take());
        }
    }
    let _back = Back(FAR.replace(Some(Rc::new(machine))));
    work()
}

/// The other machine this is about, if it is.
pub fn far() -> Option<Rc<Machine>> {
    FAR.with_borrow(Clone::clone)
}

pub fn is_far() -> bool {
    FAR.with_borrow(Option::is_some)
}

/// Whether paths and shells are those of Windows there.
pub fn is_windows() -> bool {
    cfg!(windows) && !is_far()
}

/// Whether names of folders ignore letter case there, as those of Windows and macOS do unless told otherwise.
pub fn folds_case() -> bool {
    !cfg!(target_os = "linux") && !is_far()
}

pub fn home() -> PathBuf {
    far().map_or_else(crate::sys::home, |it| PathBuf::from(&it.home))
}

/// Where the relay lies.
pub fn relay() -> PathBuf {
    far().map_or_else(crate::settings::hook_exe_path, |it| PathBuf::from(&it.relay))
}

/// The folder an environment variable moves something to. What those of another machine say, nobody knows.
pub fn moved(variable: &str) -> Option<PathBuf> {
    let said = std::env::var_os(variable).filter(|_| !is_far());
    said.map(PathBuf::from).filter(|folder| folder.is_absolute())
}

/// A path put together here, as that machine writes it: a Nobi on Windows joins with backslashes.
pub fn spelled(path: PathBuf) -> PathBuf {
    if cfg!(windows) && is_far() {
        return PathBuf::from(path.to_string_lossy().replace('\\', "/"));
    }
    path
}

/// What stands in the file at `path` there, if that was looked at; None: this computer is the one to read it.
pub fn looked_at(path: &Path) -> Option<Result<Option<Vec<u8>>, String>> {
    let machine = far()?;
    let text = path.to_string_lossy();
    let seen = machine.files.iter().find(|(name, _)| *name == text);
    Some(seen.map(|(_, bytes)| bytes.clone()).ok_or_else(|| {
        let err = std::io::Error::from(std::io::ErrorKind::InvalidData);
        say!("Can't read {path}: {err}", "{path} okunamadı: {err}", path = text, err = err)
    }))
}

#[cfg(test)]
mod tests {
    use serde_json::{json, Value};

    use super::*;
    use crate::agent_hooks::Provider;
    use crate::risk::Level;
    use crate::rules::{self, Evaluation, Outcome, Request, SessionGrants};
    use crate::settings::{ProjectPolicy, Settings, UserRule};

    fn there() -> Machine {
        Machine { home: "/home/uzak".into(), relay: "/home/uzak/bin/nobi-hook".into(), ..Machine::default() }
    }

    #[test]
    fn it_holds_for_one_call_and_for_this_thread() {
        assert!(far().is_none());
        on(there(), || {
            assert_eq!(home(), PathBuf::from("/home/uzak"));
            assert!(!is_windows() && !folds_case());
            on(Machine { home: "/root".into(), ..there() }, || assert_eq!(home(), PathBuf::from("/root")));
            assert_eq!(home(), PathBuf::from("/home/uzak"));
            assert!(std::thread::spawn(|| far().is_none()).join().unwrap());
        });
        assert!(far().is_none());
        assert_eq!(home(), crate::sys::home());
    }

    #[test]
    fn a_call_that_fails_leaves_nothing_behind() {
        let fell = std::panic::catch_unwind(|| on(there(), || panic!("a pretend fault")));
        assert!(fell.is_err() && far().is_none());
    }

    /// What the engine and the rules say there of a command in `cwd`.
    fn judged(settings: &Settings, tool: &str, input: Value, cwd: &str) -> Evaluation {
        let req = Request { tool, input: &input, cwd, session: "ssh://prod#a", truncated: false };
        on(there(), || rules::evaluate(&req, settings, &SessionGrants::default()))
    }

    fn level(command: &str, cwd: &str) -> Level {
        judged(&Settings::default(), "Bash", json!({ "command": command }), cwd).assessment.level
    }

    #[test]
    fn paths_are_read_as_linux_reads_them_whatever_nobi_runs_on() {
        // A share on Windows, and /etc everywhere else.
        assert!(level("echo x > //etc/cron.d/x", "/srv/shop") >= Level::High);
        // The home folder is the one there, and its keys are keys.
        assert!(level("cat /home/uzak/.ssh/id_ed25519", "/srv/shop") >= Level::High);
        let gone = json!({ "command": "rm -rf /data/uzak" });
        let of = |home: &str| {
            let req = Request { tool: "Bash", input: &gone, cwd: "/srv/shop", session: "s", truncated: false };
            let judge = || rules::evaluate(&req, &Settings::default(), &SessionGrants::default());
            on(Machine { home: home.into(), ..there() }, judge).assessment.level
        };
        assert_eq!((of("/data/uzak"), of("/home/uzak")), (Level::Critical, Level::High));
    }

    #[test]
    fn claude_code_s_folder_is_where_that_machine_has_it() {
        let input = json!({ "file_path": "/opt/claude/settings.json", "content": "{}" });
        let of = |claude: Option<&str>| {
            let machine = Machine { claude: claude.map(String::from), ..there() };
            let req = Request { tool: "Write", input: &input, cwd: "/srv/shop", session: "s", truncated: false };
            on(machine, || rules::evaluate(&req, &Settings::default(), &SessionGrants::default())).assessment.level
        };
        assert!(of(Some("/opt/claude")) > of(None));
    }

    #[test]
    fn nothing_is_made_light_of_by_a_look_at_this_computer() {
        let project =
            Path::new(env!("CARGO_MANIFEST_DIR")).join("target").join(format!("whose-{}", std::process::id()));
        std::fs::create_dir_all(project.join("node_modules/x")).unwrap();
        let cwd = std::fs::canonicalize(&project).unwrap().to_string_lossy().into_owned();
        let command = json!({ "command": "rm -rf node_modules" });
        let req = Request { tool: "Bash", input: &command, cwd: &cwd, session: "s", truncated: false };
        let at_home = rules::evaluate(&req, &Settings::default(), &SessionGrants::default());
        if cfg!(unix) {
            assert_eq!(at_home.assessment.level, Level::Medium, "a folder the next install makes again");
        }
        // The same folder by name, on a machine nobody can look at.
        assert_eq!(level("rm -rf node_modules", &cwd), Level::High);
        assert_eq!(level("rm -rf /tmp/nobi-test-1", &cwd), Level::High);
        assert!(!on(there(), || crate::sys::may_look(&cwd, &cwd)));
        std::fs::remove_dir_all(&project).unwrap();
    }

    fn rule(action: &str, pattern: &str, project: &str) -> UserRule {
        let (action, pattern) = (action.to_string(), pattern.to_string());
        UserRule { action, pattern, project: project.into(), mode: "prefix".into(), ..UserRule::default() }
    }

    #[test]
    fn what_tightens_everywhere_holds_there_and_nothing_else_does() {
        let of = |rules: Vec<UserRule>, mode: &str, folder: &str| {
            let projects = vec![ProjectPolicy { path: folder.into(), mode: mode.into(), ..ProjectPolicy::default() }];
            let settings = Settings { rules, projects, auto_allow_max: "medium".into(), ..Settings::default() };
            judged(&settings, "Bash", json!({ "command": "npm test" }), "/srv/shop")
        };
        let none = || of(Vec::new(), "normal", "/elsewhere");
        assert_eq!(none().outcome, Outcome::Ask);
        // Lets through, calms, trusts: said of this computer.
        assert_eq!(of(vec![rule("allow", "npm test", "")], "normal", "/x").outcome, Outcome::Ask);
        assert_eq!(of(vec![rule("allow", "npm test", "/srv/shop")], "normal", "/x").outcome, Outcome::Ask);
        assert_eq!(of(vec![rule("low", "npm test", "")], "normal", "/x").rule, None);
        assert_eq!(of(Vec::new(), "trusted", "/srv/shop").policy, "normal");
        // Refuses, asks, raises: everywhere. One for a folder is for a folder here.
        assert_eq!(of(vec![rule("deny", "npm", "")], "normal", "/x").outcome, Outcome::Deny);
        assert_eq!(of(vec![rule("deny", "npm", "/")], "normal", "/x").outcome, Outcome::Deny);
        assert_eq!(of(vec![rule("deny", "npm", "/srv/shop")], "normal", "/x").outcome, Outcome::Ask);
        assert!(of(vec![rule("ask", "npm", "")], "normal", "/x").always_ask);
        assert_eq!(of(vec![rule("high", "npm", "")], "normal", "/x").assessment.level, Level::High);
        assert_eq!(
            of(Vec::new(), "strict", "/").assessment.level,
            Level::High.min(none().assessment.level.max(Level::Medium))
        );
        assert_eq!(of(Vec::new(), "strict", "/srv/shop").policy, "normal");
        // One that lets through hides none that refuses.
        let both = vec![rule("allow", "npm test", ""), rule("deny", "npm", "")];
        assert_eq!(of(both, "normal", "/x").outcome, Outcome::Deny);
    }

    #[test]
    fn for_this_session_holds_there_and_edits_along_a_plan_do_not() {
        let settings = Settings { auto_allow_max: "medium".into(), ..Settings::default() };
        let input = json!({ "command": "npm test" });
        let req = Request { tool: "Bash", input: &input, cwd: "/srv/shop", session: "ssh://prod#a", truncated: false };
        let grants = SessionGrants::default();
        on(there(), || {
            let asked = rules::evaluate(&req, &settings, &grants);
            assert!(asked.outcome == Outcome::Ask && asked.grantable);
            grants.grant_at(
                req.session,
                req.tool,
                &asked.assessment.target,
                &asked.grant_place,
                false,
                asked.assessment.level,
            );
            assert_eq!(rules::evaluate(&req, &settings, &grants).outcome, Outcome::Allow);
            let elsewhere = Request { cwd: "/srv/other", ..req };
            assert_eq!(rules::evaluate(&elsewhere, &settings, &grants).outcome, Outcome::Ask);
            let other = Request { session: "ssh://test#a", ..elsewhere };
            assert_eq!(rules::evaluate(&other, &settings, &grants).outcome, Outcome::Ask);
            assert_eq!(rules::may_edit(&settings, "ssh://prod#a", "/srv/shop"), None);
        });
        assert!(rules::may_edit(&settings, "here", "/srv/shop").is_some());
    }

    /// That machine with these settings files: what is written there, and nothing of this computer's.
    fn with_files(files: &[(&str, Option<&str>)]) -> Machine {
        let of = |(name, text): &(&str, Option<&str>)| (name.to_string(), text.map(|text| text.as_bytes().to_vec()));
        Machine { files: files.iter().map(of).collect(), ..there() }
    }

    #[test]
    fn claude_code_s_settings_there_get_the_relay_there() {
        let home = crate::hooks::TempHome::new("whose-claude");
        let mine = home.dir.join(".claude");
        std::fs::create_dir_all(&mine).unwrap();
        std::fs::write(mine.join("settings.json"), r#"{"model":"of this computer"}"#).unwrap();
        let file = "/home/uzak/.claude/settings.json";
        let events: Vec<String> = crate::hooks::HOOK_EVENTS.iter().map(|(event, _)| event.to_string()).collect();
        let text = "{\n  \"model\": \"opus\"\n}\n";
        on(with_files(&[(file, Some(text))]), || {
            let change = crate::hooks::prepare(true, &events).unwrap();
            assert_eq!(change.path_text(), file);
            assert!(change.backup_text().unwrap().starts_with(&format!("{file}.bak-")));
            assert_eq!(change.before.as_deref(), Some(text.as_bytes()));
            let after: Value = serde_json::from_slice(&change.after).unwrap();
            assert_eq!(after["model"], "opus");
            assert_eq!(after["hooks"]["Stop"][0]["hooks"][0]["command"], "'/home/uzak/bin/nobi-hook' Stop");
            assert!(after.get("extraKnownMarketplaces").is_none() && after.get("enabledPlugins").is_none());
            assert!(change.sum.hooks == events.len() && change.sum.kept && !change.sum.plugin);
        });
        // No file yet, and one that nobody looked at.
        on(with_files(&[(file, None)]), || {
            let change = crate::hooks::prepare(true, &events).unwrap();
            assert!(change.before.is_none() && change.backup.is_none());
        });
        on(with_files(&[]), || assert!(crate::hooks::prepare(true, &events).is_err()));
        // Taken out again, the file is what it was.
        let after = on(with_files(&[(file, Some(text))]), || crate::hooks::prepare(true, &events).unwrap().after);
        let after = String::from_utf8(after).unwrap();
        on(with_files(&[(file, Some(&after))]), || {
            assert_eq!(crate::hooks::prepare(false, &[]).unwrap().after, text.as_bytes());
        });
    }

    #[test]
    fn every_agent_s_connection_there_runs_the_relay_there() {
        let _home = crate::hooks::TempHome::new("whose-agents");
        std::env::set_var("CODEX_HOME", if cfg!(windows) { r"C:\elsewhere" } else { "/elsewhere" });
        let mut seen = Vec::new();
        // What more than one file is needed for isn't connected there.
        let (one_file, more): (Vec<_>, Vec<_>) = Provider::all().partition(|provider| provider.is_one_file());
        assert_eq!(more, [Provider::Dsh, Provider::Hermes]);
        for provider in one_file {
            let file = on(there(), || provider.file_text());
            assert!(file.starts_with("/home/uzak/.") && !file.contains('\\'), "{file}");
            let change = on(with_files(&[(&file, None)]), || crate::agent_hooks::prepare(provider, true)).unwrap();
            let after = String::from_utf8(change.after).unwrap();
            assert!(after.contains("/home/uzak/bin/nobi-hook"), "{file}: {after}");
            assert!(!after.contains("powershell") && !after.contains("try {{"), "{file}");
            // Looked at once more, it is whole and up to date; taken out, nothing is left.
            on(with_files(&[(&file, Some(&after))]), || {
                let (events, is_old, err) = crate::agent_hooks::state(provider);
                assert!(!events.is_empty() && !is_old && err.is_none(), "{file}: {err:?}");
                let gone = crate::agent_hooks::prepare(provider, false).unwrap();
                assert!(gone.delete || !String::from_utf8(gone.after).unwrap().contains("nobi-hook"), "{file}");
            });
            seen.push(file);
        }
        std::env::remove_var("CODEX_HOME");
        assert!(seen.len() > 20 && seen.contains(&"/home/uzak/.codex/hooks.json".to_string()), "{seen:?}");
    }

    #[test]
    fn a_file_nobody_looked_at_isn_t_read_here() {
        let here = std::env::temp_dir().join(format!("nobi-whose-{}", std::process::id()));
        std::fs::write(&here, "of this computer").unwrap();
        let name = here.to_string_lossy().into_owned();
        assert!(looked_at(&here).is_none());
        on(there(), || assert!(looked_at(&here).unwrap().is_err()));
        on(Machine { files: vec![(name.clone(), None)], ..there() }, || assert_eq!(looked_at(&here), Some(Ok(None))));
        let files = vec![(name, Some(b"of that one".to_vec()))];
        on(Machine { files, ..there() }, || assert_eq!(looked_at(&here), Some(Ok(Some(b"of that one".to_vec())))));
        std::fs::remove_file(&here).unwrap();
    }
}
