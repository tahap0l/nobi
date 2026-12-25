//! What Claude Code loads of Nobi's: a mod, for the sessions that wait.
//!
//! A session that waits for its user runs no hooks, so nothing the user writes on the island could reach it.
//! From 2.1.287 on Claude Code loads small programs of its plugins, which it calls mods
//! (https://code.claude.com/docs/en/plugins/mods/api.md). Ours, `claude_mod/register.js`, has the relay listen
//! and submits what the user wrote as their own message (`post.rs`). It does what the user presses for on the session's
//! page and only Claude Code can do well: compact the conversation, end a command that was left running. And it says
//! what a status line is told, above all how full the context is, which no hook tells; it does nothing else.
//!
//! It is a plugin in a folder of Nobi's own, and two entries in Claude Code's settings.json lead there: a
//! marketplace that is this folder, and the plugin of it switched on. They come and go with the hooks, in the same
//! reviewed diff (`hooks.rs`). Nothing is fetched for it. An older Claude Code passes them over.
//!
//! Whoever switches the plugin off in Claude Code has `false` there, and that stays as it is.

use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde_json::{json, Map, Value};

use crate::i18n::say;
use crate::{found, hooks, programs, pulse, settings, sys};

/// Our plugin, and the marketplace that has nothing but it. The terminal names it above what it submits.
const NAME: &str = "nobi";
const PLUGIN: &str = "nobi@nobi";
const MARKETS: &str = "extraKnownMarketplaces";
const PLUGINS: &str = "enabledPlugins";
/// The folder's name: an entry that leads to one of this name is ours, wherever Nobi's data were then.
const FOLDER: &str = "claude-mod";
/// Written once per connection: its age is that of the entries.
const MARKET: &str = ".claude-plugin/marketplace.json";
const REGISTER: &str = include_str!("claude_mod/register.js");
/// The first Claude Code that loads mods.
const SINCE: [u32; 3] = [2, 1, 287];

fn folder() -> PathBuf {
    settings::local_dir().join(FOLDER)
}

/// The plugin's files, for a relay at `relay`.
fn files(relay: &str) -> [(&'static str, String); 4] {
    let what = "Hands on what you write and press on Nobi's island to a session that waits for you, and says how full its context is";
    let text = |value: Value| serde_json::to_string_pretty(&value).unwrap_or_default() + "\n";
    let plugin = json!({ "name": NAME, "source": "./nobi", "description": what });
    [
        (MARKET, text(json!({ "name": NAME, "owner": { "name": "Nobi" }, "description": what, "plugins": [plugin] }))),
        (
            "nobi/.claude-plugin/plugin.json",
            text(json!({
                "name": NAME, "version": env!("CARGO_PKG_VERSION"), "description": what, "author": { "name": "Nobi" }
            })),
        ),
        // One from before there were mods misses the hooks, were there not this empty place for them, and says so in /plugin.
        ("nobi/hooks/hooks.json", text(json!({ "description": what, "hooks": {}, "modules": ["./register.js"] }))),
        // A JSON string is one of JavaScript's, whatever is in the path.
        ("nobi/hooks/register.js", REGISTER.replace("\"NOBI_RELAY\"", &json!(relay).to_string())),
    ]
}

/// What Claude Code's settings say of the plugin.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Stands {
    /// On, and from this folder.
    In,
    /// Not there, or only in part, or from where Nobi's data were before.
    Out,
    /// The user switched it off in Claude Code.
    Off,
    /// Its place is somebody else's, or not in a shape that Nobi would write into.
    Taken,
}

/// The folder a marketplace of ours leads to; None: it is somebody else's.
fn leads_to(market: &Value) -> Option<&Path> {
    let path = market["source"]["path"].as_str().filter(|_| market["source"]["source"] == "directory")?;
    // Written on another system, or by hand with the other slashes, it is ours all the same.
    (path.rsplit(['/', '\\']).find(|part| !part.is_empty()) == Some(FOLDER)).then_some(Path::new(path))
}

pub fn stands(settings: &Value) -> Stands {
    let odd = |key: &str| settings.get(key).is_some_and(|value| !value.is_object() && !value.is_null());
    let market = settings[MARKETS].get(NAME);
    if odd(MARKETS) || odd(PLUGINS) || market.is_some_and(|market| leads_to(market).is_none()) {
        return Stands::Taken;
    }
    match settings[PLUGINS].get(PLUGIN) {
        Some(Value::Bool(false)) => Stands::Off,
        Some(_) if market.and_then(leads_to) == Some(&folder()) => Stands::In,
        _ => Stands::Out,
    }
}

/// Puts the two entries into `settings`, or takes them out; nothing else changes. What the user switched off
/// stays off, and what is somebody else's stays theirs.
pub fn set(settings: &mut Value, wanted: bool) {
    let before = stands(settings);
    let Some(root) = settings.as_object_mut().filter(|_| before != Stands::Taken) else { return };
    if !wanted {
        for (key, name) in [(MARKETS, NAME), (PLUGINS, PLUGIN)] {
            let Some(all) = root.get_mut(key).and_then(Value::as_object_mut) else { continue };
            if all.shift_remove(name).is_some() && all.is_empty() {
                root.shift_remove(key);
            }
        }
        return;
    }
    let folder = folder();
    if root.get(MARKETS).and_then(|all| all.get(NAME)).and_then(leads_to) != Some(&folder) {
        let source = json!({ "source": "directory", "path": folder.to_string_lossy() });
        put(root, MARKETS, NAME, json!({ "source": source }));
    }
    if before == Stands::Out {
        put(root, PLUGINS, PLUGIN, json!(true));
    }
}

fn put(root: &mut Map<String, Value>, key: &str, name: &str, value: Value) {
    let all = root.entry(key).or_insert(Value::Null);
    if !all.is_object() {
        *all = json!({});
    }
    all[name] = value;
}

/// Puts the plugin's files in their place, private like everything of Nobi's, each whole and only where it
/// differs: Claude Code reads them right there. `anew`: the entries come now, and the files are as old as they.
pub fn write(anew: bool) -> Result<(), String> {
    write_to(&folder(), &settings::hook_exe_path().to_string_lossy(), anew)
}

fn write_to(folder: &Path, relay: &str, anew: bool) -> Result<(), String> {
    for (name, text) in files(relay) {
        let path = folder.join(name);
        if !(anew && name == MARKET) && std::fs::read(&path).is_ok_and(|have| have == text.as_bytes()) {
            continue;
        }
        let temp = settings::temp_beside(&path, "nobi");
        let written = settings::private_dir(path.parent().unwrap_or(folder))
            .and_then(|()| settings::write_private(&temp, text.as_bytes()))
            .and_then(|()| std::fs::rename(&temp, &path));
        if let Err(err) = written {
            let _ = std::fs::remove_file(&temp);
            return Err(say!(
                "Couldn't write {path}: {err}",
                "{path} yazılamadı: {err}",
                path = path.display(),
                err = err
            ));
        }
    }
    Ok(())
}

/// Takes the files away, and nothing that isn't one of them. A relay that listens ends when they are gone
/// (hook/src/post.rs).
fn clear(folder: &Path) {
    for (name, _) in files("") {
        let _ = std::fs::remove_file(folder.join(name));
    }
    for dir in ["nobi/hooks", "nobi/.claude-plugin", "nobi", ".claude-plugin", ""] {
        // Only an empty one goes.
        let _ = std::fs::remove_dir(folder.join(dir));
    }
}

/// The files go with the entries: brought up to date where those are, away where they aren't. At every start,
/// and after every change of the connection.
pub fn settle(settings: &Value) {
    if matches!(stands(settings), Stands::In | Stands::Off) {
        if let Err(err) = write(false) {
            crate::log::line(format!("Claude Code's plugin: {err}"));
        }
    } else {
        clear(&folder());
    }
}

/// Whether a Claude Code of this version loads mods.
fn loads_mods(version: &str) -> bool {
    let mut parts = version.split(['.', '-', '+']).map_while(|part| part.parse::<u32>().ok());
    let mut next = || parts.next().unwrap_or(0);
    [next(), next(), next()] >= SINCE
}

/// Whether there is a Claude Code here that loads mods, as far as a look can tell; nothing is started for it.
pub fn is_loaded_here() -> bool {
    is_loaded(|| found::program("claude"))
}

/// Its sessions say which version they are, its installer keeps one file per version, Homebrew one folder, npm a
/// package.json.
fn is_loaded(program: impl FnOnce() -> Option<PathBuf>) -> bool {
    let names = |folder: PathBuf| std::fs::read_dir(folder).into_iter().flatten().flatten().take(400);
    let is_new = |says: &Value| says["version"].as_str().is_some_and(loads_mods);
    let named = |path: &Path| path.file_name().and_then(|name| name.to_str()).is_some_and(loads_mods);
    let session = |path: PathBuf| pulse::pid_of(&path).and_then(|_| pulse::file(&path));
    if names(sessions()).filter_map(|entry| session(entry.path())).any(|says| is_new(&says))
        || names(sys::home().join(".local/share/claude/versions")).any(|entry| named(&entry.path()))
    {
        return true;
    }
    let Some(program) = program().and_then(|path| std::fs::canonicalize(path).ok()) else { return false };
    let package =
        |dir: &Path| pulse::file(&dir.join("package.json")).filter(|p| p["name"] == "@anthropic-ai/claude-code");
    // Not further up: Node's own version is in the path of what npm installed.
    program.ancestors().take(2).any(named)
        || program.ancestors().skip(1).take(4).find_map(package).is_some_and(|package| is_new(&package))
}

/// Where Claude Code keeps a file for each session that runs (`pulse.rs`).
fn sessions() -> PathBuf {
    hooks::settings_path().with_file_name("sessions")
}

/// Why a message for a session that waits had to stay outside, where the user can change that: "renew" the
/// connection, or, as the session was there before it, "reload" its plugins (`/reload-plugins`, in a terminal) or
/// "restart" it.
pub fn why_not(session: &str) -> Option<&'static str> {
    let says = pulse::file(&sessions().join(format!("{}.json", programs::agent_of(session)?)))?;
    if says["sessionId"] != session || !says["version"].as_str().is_some_and(loads_mods) {
        return None;
    }
    match stands(&hooks::read_settings().ok()?) {
        Stands::Out => Some("renew"),
        Stands::In => {
            let since = std::fs::metadata(folder().join(MARKET)).and_then(|meta| meta.modified()).ok()?;
            let since = since.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64;
            let what = match says["entrypoint"].as_str()? {
                "cli" => "reload",
                // There is no prompt for a command. Under any other program the mod doesn't listen.
                "claude-vscode" | "claude-desktop" => "restart",
                _ => return None,
            };
            // An organisation can forbid mods: a session that began since then would have ours.
            (says["startedAt"].as_u64()? < since).then_some(what)
        }
        Stands::Off | Stands::Taken => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settings(text: &str) -> Value {
        serde_json::from_str(&text.replace("FOLDER", json!(folder()).to_string().trim_matches('"'))).unwrap()
    }

    const IN: &str = r#"{
        "extraKnownMarketplaces": { "nobi": { "source": { "source": "directory", "path": "FOLDER" } } },
        "enabledPlugins": { "nobi@nobi": true }
    }"#;

    #[test]
    fn both_entries_come_and_go_and_nothing_else_does() {
        let _home = hooks::home_lock();
        let mut empty = json!({});
        set(&mut empty, true);
        assert_eq!(empty, settings(IN));
        assert_eq!(stands(&empty), Stands::In);
        empty["extraKnownMarketplaces"]["nobi"]["autoUpdate"] = json!(false);
        let as_it_is = empty.clone();
        set(&mut empty, true);
        assert_eq!(empty, as_it_is, "a second time changes nothing, nor what was added to it");
        set(&mut empty, false);
        assert_eq!(empty, json!({}));

        let own = json!({
            "model": "opus",
            "enabledPlugins": { "a@b": true, "c@d": false },
            "extraKnownMarketplaces": { "b": { "source": { "source": "github", "repo": "x/y" } } },
            "z": 1
        });
        let mut with = own.clone();
        set(&mut with, true);
        assert_eq!((&with["enabledPlugins"]["a@b"], stands(&with)), (&json!(true), Stands::In));
        set(&mut with, false);
        assert_eq!(with.to_string(), own.to_string(), "to the letter, in the same order");
    }

    #[test]
    fn what_the_user_switched_off_stays_off() {
        let _home = hooks::home_lock();
        let mut off = settings(&IN.replace("true", "false"));
        assert_eq!(stands(&off), Stands::Off);
        set(&mut off, true);
        assert_eq!(off["enabledPlugins"]["nobi@nobi"], json!(false));
        set(&mut off, false);
        assert_eq!(off, json!({}), "disconnecting takes that out too");
        // Its marketplace is gone: he said no all the same.
        assert_eq!(stands(&json!({ "enabledPlugins": { "nobi@nobi": false } })), Stands::Off);
    }

    #[test]
    fn a_name_that_somebody_else_has_is_left_to_them() {
        let _home = hooks::home_lock();
        for theirs in [
            json!({ "extraKnownMarketplaces": { "nobi": { "source": { "source": "github", "repo": "x/nobi" } } }, "enabledPlugins": { "nobi@nobi": true } }),
            json!({ "extraKnownMarketplaces": { "nobi": { "source": { "source": "directory", "path": "/w/my-nobi" } } } }),
            json!({ "extraKnownMarketplaces": [] }),
            json!({ "enabledPlugins": "all" }),
        ] {
            assert_eq!(stands(&theirs), Stands::Taken, "{theirs}");
            for wanted in [true, false] {
                let mut after = theirs.clone();
                set(&mut after, wanted);
                assert_eq!(after, theirs);
            }
        }
        // Where Nobi's data were before is no longer the place.
        let mut old = settings(&IN.replace("FOLDER", r"C:\\Users\\x\\AppData\\Local\\Nobi\\claude-mod\\"));
        assert_eq!(stands(&old), Stands::Out);
        set(&mut old, true);
        assert_eq!(old, settings(IN));
        // Half of it isn't it.
        assert_eq!(stands(&settings(&IN.replace("nobi@nobi", "x@nobi"))), Stands::Out);
        assert_eq!(stands(&json!({ "enabledPlugins": { "nobi@nobi": true } })), Stands::Out);
        assert_eq!(stands(&json!({ "extraKnownMarketplaces": null, "enabledPlugins": null })), Stands::Out);
    }

    #[test]
    fn the_files_say_what_claude_code_needs_and_where_the_relay_is() {
        let relay = r#"C:\Users\Ayşe "x"\Nobi\bin\nobi-hook.exe"#;
        let files = files(relay);
        assert_eq!(REGISTER.matches("NOBI_RELAY").count(), 1, "one place for the relay's path");
        let register = &files.iter().find(|(name, _)| name.ends_with("register.js")).unwrap().1;
        assert!(register.contains(&json!(relay).to_string()) && !register.contains("NOBI_RELAY"));
        assert!(register.contains("export function register("));
        let read = |end: &str| -> Value {
            serde_json::from_str(&files.iter().find(|(name, _)| name.ends_with(end)).unwrap().1).unwrap()
        };
        assert_eq!(read("marketplace.json")["plugins"][0]["source"], "./nobi");
        assert_eq!(read("plugin.json")["name"], NAME, "the terminal shows it above the message");
        assert_eq!(read("hooks.json")["modules"], json!(["./register.js"]));
        assert_eq!(read("hooks.json")["hooks"], json!({}), "an older Claude Code complains without it");
        assert_eq!(
            format!(
                "{}@{}",
                read("plugin.json")["name"].as_str().unwrap(),
                read("marketplace.json")["name"].as_str().unwrap()
            ),
            PLUGIN
        );
    }

    #[test]
    fn the_files_are_private_written_only_where_they_differ_and_taken_away_alone() {
        let root = std::env::temp_dir().join(format!("nobi-mod-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let folder = root.join(FOLDER);
        write_to(&folder, "/a/nobi-hook", true).unwrap();
        let register = folder.join("nobi/hooks/register.js");
        let when = |path: &Path| std::fs::metadata(path).unwrap().modified().unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = |path: &Path| std::fs::metadata(path).unwrap().permissions().mode() & 0o777;
            assert_eq!((mode(&register), mode(&folder), mode(register.parent().unwrap())), (0o600, 0o700, 0o700));
        }
        let (market, first) = (folder.join(MARKET), when(&folder.join(MARKET)));
        std::thread::sleep(std::time::Duration::from_millis(20));
        let untouched = when(&register);
        write_to(&folder, "/a/nobi-hook", false).unwrap();
        assert_eq!((when(&market), when(&register)), (first, untouched));
        // The connection is made anew: whoever was there before it is older than it.
        write_to(&folder, "/a/nobi-hook", true).unwrap();
        assert!(when(&market) > first && when(&register) == untouched);
        // Another place for the relay, and a file somebody changed.
        std::fs::write(folder.join("nobi/hooks/hooks.json"), "{}").unwrap();
        write_to(&folder, "/b/nobi-hook", false).unwrap();
        assert!(std::fs::read_to_string(&register).unwrap().contains("\"/b/nobi-hook\""));
        assert!(std::fs::read_to_string(folder.join("nobi/hooks/hooks.json")).unwrap().contains("register.js"));
        let names = std::fs::read_dir(register.parent().unwrap()).unwrap().count();
        assert_eq!(names, 2, "nothing half written is left");

        std::fs::write(folder.join("mine.txt"), "x").unwrap();
        clear(&folder);
        assert!(!register.exists() && !folder.join("nobi").exists() && folder.join("mine.txt").exists());
        std::fs::remove_file(folder.join("mine.txt")).unwrap();
        clear(&folder);
        assert!(!folder.exists());
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_claude_code_that_loads_mods_is_found_without_starting_it() {
        let home = hooks::TempHome::new("mod-version");
        let put = |path: &str, text: &str| {
            let path = home.dir.join(path);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(&path, text).unwrap();
            path
        };
        assert!(!is_loaded(|| None));
        let session = put(".claude/sessions/77.json", r#"{ "version": "2.1.250" }"#);
        put(".claude/sessions/notes.json", r#"{ "version": "9.9.9" }"#);
        put(".local/share/claude/versions/2.1.250", "");
        assert!(!is_loaded(|| None), "an older one");
        std::fs::write(&session, r#"{ "version": "2.1.357" }"#).unwrap();
        assert!(is_loaded(|| None), "a session of it runs, or did");
        std::fs::remove_file(&session).unwrap();
        // npm's: the program is a link, or a script, into a package that says what it is.
        let program = put("lib/node_modules/@anthropic-ai/claude-code/bin/claude", "");
        let package =
            put("lib/node_modules/@anthropic-ai/claude-code/package.json", r#"{ "name": "x", "version": "2.1.357" }"#);
        assert!(!is_loaded(|| Some(program.clone())), "somebody else's package");
        std::fs::write(&package, r#"{ "name": "@anthropic-ai/claude-code", "version": "2.1.357" }"#).unwrap();
        assert!(is_loaded(|| Some(program)));
        assert!(!is_loaded(|| Some(put("node/24.1.0/lib/bin/claude", ""))), "Node's version isn't Claude Code's");
        assert!(is_loaded(|| Some(put("Caskroom/claude-code/2.1.357/claude", ""))), "Homebrew's");
        put(".local/share/claude/versions/2.1.300", "");
        assert!(is_loaded(|| None), "the installer's own");
    }

    #[test]
    fn what_kept_a_message_outside_is_said_where_it_can_be_changed() {
        let home = hooks::TempHome::new("mod-why");
        let _alone = programs::ONE_BY_ONE.blocking_lock();
        let claude = home.dir.join(".claude");
        std::fs::create_dir_all(claude.join("sessions")).unwrap();
        let s = "mod-why-1";
        let session = |version: &str, at: u64| {
            let says = json!({ "sessionId": s, "version": version, "startedAt": at, "entrypoint": "cli" });
            std::fs::write(claude.join("sessions/4100000077.json"), says.to_string()).unwrap();
        };
        let connect = |settings: &Value| std::fs::write(claude.join("settings.json"), settings.to_string()).unwrap();
        session("2.1.357", 1_000);
        assert_eq!(why_not(s), None, "whose process nobody knows");
        programs::runs_as(s, 4_100_000_077);
        assert_eq!(why_not(s), Some("renew"));
        session("2.1.286", 1_000);
        assert_eq!(why_not(s), None, "it loads no mods");
        // Connected: whoever was there before has to be started again.
        let now = crate::audit::now_ms();
        write(true).unwrap();
        connect(&settings(IN));
        session("2.1.357", now - 60_000);
        assert_eq!(why_not(s), Some("reload"));
        for (entrypoint, way) in
            [("claude-vscode", Some("restart")), ("claude-desktop", Some("restart")), ("sdk-ts", None)]
        {
            let says = json!({ "sessionId": s, "version": "2.1.357", "startedAt": 1, "entrypoint": entrypoint });
            std::fs::write(claude.join("sessions/4100000077.json"), says.to_string()).unwrap();
            assert_eq!(why_not(s), way, "{entrypoint}");
        }
        session("2.1.357", now + 60_000);
        assert_eq!(why_not(s), None, "it was started since: something else keeps the mod out");
        connect(&settings(&IN.replace("true", "false")));
        session("2.1.357", now - 60_000);
        assert_eq!(why_not(s), None, "the user's own no");
        programs::left(s);
    }

    #[test]
    fn mods_are_loaded_from_a_version_on() {
        for new in ["2.1.287", "2.1.357", "2.2.0", "3.0", "2.1.300-beta.1", "10.0.0"] {
            assert!(loads_mods(new), "{new}");
        }
        for old in ["2.1.286", "2.1.99", "2.0.400", "1.0.128", "", "latest", "2"] {
            assert!(!loads_mods(old), "{old}");
        }
    }
}
