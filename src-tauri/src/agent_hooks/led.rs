//! Agents that load a program of Nobi's because a line in their settings leads to it: DeepSeek
//! Harness and Hermes.
//!
//! The line is what the user reviews. The program comes and goes with it, in the same press, as
//! Claude Code's mod does (`claude_mod.rs`): written before the line is, so that it never leads to
//! nothing, brought up to date by each new Nobi as it starts, and away once the line is gone.

use std::path::{Path, PathBuf};

use serde_json::Value;

use super::{table, yaml, Provider};
use crate::i18n::say;
use crate::{hooks, settings};

const DSH: &str = include_str!("../../plugins/dsh.mjs");
const HERMES: &str = include_str!("../../plugins/hermes/__init__.py");
const HERMES_SAYS: &str = include_str!("../../plugins/hermes/plugin.yaml");

/// The folder of the agent's program: Nobi's own, and nothing else is in it.
fn folder(provider: Provider) -> PathBuf {
    match provider {
        // It looks for its plugins there and nowhere else.
        Provider::Hermes => table::hermes_home().join("plugins").join("nobi"),
        _ => settings::local_dir().join("agents").join(provider.name()),
    }
}

/// The program's files, for the relay where it is now.
fn files(provider: Provider) -> Vec<(&'static str, String)> {
    // A JSON string is one in JavaScript and in Python, too: the path can't end it.
    let relay = Value::String(settings::hook_exe_path().to_string_lossy().into_owned()).to_string();
    match provider {
        Provider::Hermes => {
            vec![("plugin.yaml", HERMES_SAYS.into()), ("__init__.py", HERMES.replace("__RELAY__", &relay))]
        }
        _ => vec![("nobi.mjs", DSH.replace("__RELAY__", &relay))],
    }
}

/// The file that the line leads to, where it names one.
fn program(provider: Provider) -> String {
    folder(provider).join("nobi.mjs").to_string_lossy().into_owned()
}

fn not_read(path: &Path) -> String {
    say!(
        "Nobi can't read the form {path} is written in, and won't change it.",
        "Nobi {path} dosyasının yazılış biçimini okuyamıyor; değiştirmeyecek.",
        path = path.display()
    )
}

/// What the agent's settings say of Nobi's program.
pub(super) enum Stands {
    In,
    /// It leads to where Nobi's data were before.
    Elsewhere,
    Out,
}

pub(super) fn stands(provider: Provider, text: &str) -> Result<Stands, String> {
    let odd = |_| not_read(&provider.settings_path());
    if provider == Provider::Hermes {
        return Ok(if yaml::switched_on(text).map_err(odd)? { Stands::In } else { Stands::Out });
    }
    Ok(match yaml::item(text).map_err(odd)? {
        Some(file) if file == program(provider) => Stands::In,
        Some(_) => Stands::Elsewhere,
        None => Stands::Out,
    })
}

/// The settings with the line, or without it.
pub(super) fn with(provider: Provider, text: &str, install: bool) -> Result<String, String> {
    let program = program(provider);
    let after = match provider {
        Provider::Hermes => yaml::with_switch(text, install),
        _ => yaml::with_item(text, install.then_some(program.as_str())),
    };
    after.map_err(|_| not_read(&provider.settings_path()))
}

/// Puts the program in its place, each file whole and only where it differs.
pub(super) fn write(provider: Provider) -> Result<(), String> {
    let folder = folder(provider);
    for (name, text) in files(provider) {
        let path = folder.join(name);
        if std::fs::read(&path).is_ok_and(|have| have == text.as_bytes()) {
            continue;
        }
        let temp = settings::temp_beside(&path, "nobi");
        let written = settings::private_dir(&folder)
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

/// Takes the files away, and nothing that isn't one of them or made from one.
fn clear(provider: Provider) {
    let folder = folder(provider);
    for (name, _) in files(provider) {
        let _ = std::fs::remove_file(folder.join(name));
    }
    // Python keeps what it made of the program beside it.
    let made = folder.join("__pycache__");
    for entry in std::fs::read_dir(&made).into_iter().flatten().flatten() {
        if entry.file_name().to_str().is_some_and(|name| name.starts_with("__init__.") && name.ends_with(".pyc")) {
            let _ = std::fs::remove_file(entry.path());
        }
    }
    // Only an empty one goes.
    for dir in [made, folder] {
        let _ = std::fs::remove_dir(dir);
    }
}

/// The program goes with its line. A file nobody can read says nothing about it: then it stays as it is.
pub(super) fn settle(provider: Provider) {
    let Ok(bytes) = hooks::settings_bytes(&provider.settings_path()) else { return };
    let text = String::from_utf8_lossy(bytes.as_deref().unwrap_or_default()).into_owned();
    match stands(provider, &text) {
        Ok(Stands::In) => {
            if let Err(err) = write(provider) {
                crate::log::line(format!("{}'s plugin: {err}", provider.title()));
            }
        }
        Ok(_) => clear(provider),
        Err(_) => {}
    }
}
