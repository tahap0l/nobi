// What is deleted and made again: installed packages, build output, caches,
// temporary files.
//
// `rm -rf node_modules` is as recursive as `rm -rf src`, and the card rates both
// HIGH: there a person is looking anyway. The brake (brake.rs) goes by what
// nobody was asked about, many times an hour, and stops what can't be taken
// back. A folder the next install or build writes anew can.
//
// Strict on purpose. A delete counts only when its words are plain (no variable,
// no pattern, nothing nested), all it names is such a thing where it really
// lies, and the rest of the command line needs no hold without it.

use std::path::{Path, PathBuf};

use regex::Regex;
use serde_json::json;

use super::shell::{self, Dialect};
use super::{assess_at, in_project, leads_to, plain, Disabled, Level};

/// Folders and files no one writes by hand, whatever the project.
const ALWAYS: &[&str] = &[
    "node_modules",
    "bower_components",
    ".next",
    ".nuxt",
    ".output",
    ".svelte-kit",
    ".astro",
    ".angular",
    ".docusaurus",
    ".expo",
    ".vite",
    ".turbo",
    ".parcel-cache",
    ".cache",
    ".eslintcache",
    ".gradle",
    ".dart_tool",
    ".nyc_output",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".ipynb_checkpoints",
    ".tox",
    ".nox",
    "htmlcov",
];

/// Names a build writes to in most projects, and somebody keeps sources under in
/// some: they count when the project says so (`ignored`, `tagged`).
const OFTEN: &[&str] = &["dist", "build", "out", "target", "coverage", "bin", "obj", "tmp", "temp"];

/// Programs that delete what they are handed, as the first word of a command.
/// Behind `sudo` or another wrapper the command is the wrapper's.
const REMOVERS: &[&str] = &["rm", "rmdir", "rd", "del", "erase", "remove-item", "ri", "rimraf", "npx", "bunx", "pnpx"];

/// Something else put in the place of what is deleted: the sources moved into
/// `dist`, a link to the home folder. Then the name says nothing.
const SWAPS: &str =
    r"(?i)(^|[^\w.-])(mv|move|move-item|mi|ren|rename|rename-item|ln|mklink|mount|robocopy|rsync|new-item)([^\w-]|$)";

/// Whether deleting is all that makes this command need a hold, and all it
/// deletes is made again.
pub(crate) fn only_remade(
    cmd: &str,
    dialect: Dialect,
    cwd: &str,
    off: &Disabled,
    folders: (&str, Option<&str>),
) -> bool {
    let readings = shell::readings(cmd, dialect);
    // A group's or a subshell's commands are not where the reading puts them.
    if readings.iter().any(|r| r.partial || r.grouped) || Regex::new(SWAPS).is_ok_and(|swaps| swaps.is_match(cmd)) {
        return false;
    }
    let removals: Vec<_> = readings.iter().flat_map(|r| shell::removals(&r.pipes, cwd)).collect();
    if removals.is_empty() {
        return false;
    }
    let mut rest = cmd.to_string();
    for (words, targets) in &removals {
        let remover = words.first().is_some_and(|w| REMOVERS.contains(&w.to_ascii_lowercase().as_str()));
        let harmless = |t: &String| made_again(t, cwd, folders.0) || one_file(t, cwd, folders.0);
        if !remover || !targets.iter().all(harmless) {
            return false;
        }
        match without(&rest, words) {
            Some(left) => rest = left,
            // Already gone with an earlier one of the same words, or not in the
            // text as it was read.
            None if !cmd_has(cmd, words) => return false,
            None => {}
        }
    }
    let tool = if dialect == Dialect::PowerShell { "PowerShell" } else { "Bash" };
    assess_at(tool, &json!({ "command": rest }), cwd, false, off, folders).level < Level::High
}

/// A word that means nothing but itself to any shell.
fn is_plain(word: &str) -> bool {
    !word.is_empty() && word.chars().all(|c| c.is_alphanumeric() || "-_./\\:@+=,".contains(c))
}

/// The command of these words as it may be written: quotes around a word, any
/// room between two.
fn written(words: &[String]) -> Option<Regex> {
    if !words.iter().all(|w| is_plain(w)) {
        return None;
    }
    let words: Vec<String> = words.iter().map(|w| format!(r#"["']?{}["']?"#, regex::escape(w))).collect();
    Regex::new(&words.join(r"[ \t]+")).ok()
}

/// Where a command of these words stands on its own in `text`, one after the
/// other: not as the start of a longer path, nor the end of another word.
fn places(text: &str, words: &[String]) -> Vec<std::ops::Range<usize>> {
    let Some(command) = written(words) else { return Vec::new() };
    let ends = |c: Option<char>| c.is_none_or(|c| c.is_whitespace() || ";&|".contains(c));
    command
        .find_iter(text)
        .filter(|m| ends(text[..m.start()].chars().next_back()) && ends(text[m.end()..].chars().next()))
        .map(|m| m.range())
        .collect()
}

fn cmd_has(cmd: &str, words: &[String]) -> bool {
    !places(cmd, words).is_empty()
}

/// `text` with every command of these words deleting only files, and nothing
/// below a folder: what it does to a file it names (`rm -rf .env`) is still
/// there to be read. None when there is no such command.
fn without(text: &str, words: &[String]) -> Option<String> {
    let switch = |w: &str| w.starts_with('-') || w.len() == 2 && w.starts_with('/');
    let named = words.iter().skip(1).filter(|w| !switch(w) && w.split('@').next() != Some("rimraf"));
    let files = format!("rm {}", named.cloned().collect::<Vec<_>>().join(" "));
    let found = places(text, words);
    let mut left = text.to_string();
    for at in found.iter().rev() {
        left.replace_range(at.clone(), &files);
    }
    (!found.is_empty()).then_some(left)
}

/// Whether what lies at this resolved path is made again.
///
/// A single file is not: `rm -rf` of one is `rm` of it, which `only_remade`
/// takes into account.
pub(super) fn made_again(resolved: &str, cwd: &str, home: &str) -> bool {
    let path = plain(&leads_to(resolved, home));
    if !path.split('/').all(|part| part.is_empty() || is_plain(part)) || path.split('/').any(|part| part == "..") {
        return false;
    }
    if in_temp(&path) {
        return true;
    }
    if !in_project(&path, cwd, home) || !stays_in(&path, Path::new(cwd)) {
        return false;
    }
    let name = path.rsplit('/').next().unwrap_or_default();
    ALWAYS.contains(&name)
        || OFTEN.contains(&name) && (ignored(&path, cwd) || tagged(Path::new(&path)))
        // A virtual environment says so itself; nothing else has this file.
        || matches!(name, "venv" | ".venv" | "env" | ".env") && Path::new(&path).join("pyvenv.cfg").is_file()
}

/// A file or a link of the project's own, not a folder.
fn one_file(resolved: &str, cwd: &str, home: &str) -> bool {
    let path = plain(&leads_to(resolved, home));
    in_project(&path, cwd, home)
        && stays_in(&path, Path::new(cwd))
        && std::fs::symlink_metadata(&path).is_ok_and(|m| m.is_file() || m.file_type().is_symlink())
}

/// Whether the folder that holds `path` really lies in `within`, with every link
/// on the way followed. One that isn't there yet can't lead anywhere else.
fn stays_in(path: &str, within: &Path) -> bool {
    let Some(parent) = Path::new(path).parent() else { return false };
    match (std::fs::canonicalize(parent), std::fs::canonicalize(within)) {
        (Ok(real), Ok(within)) => real.starts_with(within),
        (Err(_), _) => true,
        (Ok(_), Err(_)) => false,
    }
}

/// Whether `path` is something in a folder for temporary files.
fn in_temp(path: &str) -> bool {
    let own = std::env::temp_dir();
    let folders = ["/tmp", "/private/tmp", "/var/tmp"].iter().map(PathBuf::from).chain([own]);
    folders.into_iter().any(|folder| {
        let folder_name = plain(&folder.to_string_lossy()).to_lowercase();
        let below = path
            .to_lowercase()
            .strip_prefix(&folder_name)
            .is_some_and(|rest| rest.starts_with('/') && rest.split('/').any(|part| !part.is_empty()));
        below && folder_name.len() > 3 && stays_in(path, &folder)
    })
}

/// Whether a build tool tagged the folder as a cache of its own
/// (<https://bford.info/cachedir/>; Cargo does).
fn tagged(folder: &Path) -> bool {
    std::fs::read(folder.join("CACHEDIR.TAG"))
        .is_ok_and(|tag| tag.starts_with(b"Signature: 8a477f597d28d172789f06886806bc55"))
}

/// Whether a `.gitignore` between `path` and the top of its repository names it:
/// what git leaves out under one of these names is what a build wrote.
fn ignored(path: &str, cwd: &str) -> bool {
    let path = Path::new(path);
    let Some(name) = path.file_name().map(|n| n.to_string_lossy().into_owned()) else { return false };
    let mut said = false;
    for folder in path.ancestors().skip(1).take(16) {
        if let Some(text) = small(&folder.join(".gitignore")) {
            let below = path.strip_prefix(folder).map(|p| plain(&p.to_string_lossy())).unwrap_or_default();
            for line in text.lines().map(str::trim) {
                let (keeps, line) = line.strip_prefix('!').map_or((false, line), |l| (true, l));
                let line = line.trim_end_matches("/**").trim_end_matches("/*").trim_end_matches('/');
                let anywhere = line.strip_prefix("**/").unwrap_or(line);
                let here = line.trim_start_matches('/');
                if !here.is_empty() && (anywhere == name || here == below) {
                    // A name kept after all is nobody's to delete unasked.
                    if keeps {
                        return false;
                    }
                    said = true;
                }
            }
        }
        // The repository's top, or the session's folder where there is none.
        if folder.join(".git").exists() || !folder.starts_with(cwd) {
            break;
        }
    }
    said
}

fn small(path: &Path) -> Option<String> {
    let few = std::fs::metadata(path).is_ok_and(|m| m.is_file() && m.len() <= 256 * 1024);
    few.then(|| std::fs::read_to_string(path).ok()).flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A project on disk with sources, a build's output and a git folder.
    struct Project(PathBuf);

    impl Project {
        fn new(name: &str, ignore: &str) -> Self {
            // Not below the folder for temporary files, where all is made again.
            let root = Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("target")
                .join(format!("remade-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&root);
            for folder in ["src/old", "dist", "node_modules/x", "packages/app/dist", ".git", "build"] {
                std::fs::create_dir_all(root.join(folder)).unwrap();
            }
            std::fs::write(root.join(".gitignore"), ignore).unwrap();
            std::fs::write(root.join("package-lock.json"), "{}").unwrap();
            std::fs::write(root.join(".env"), "KEY=1").unwrap();
            Self(std::fs::canonicalize(root).unwrap())
        }

        fn passes(&self, cmd: &str) -> bool {
            let cwd = self.0.to_string_lossy();
            only_remade(cmd, Dialect::Posix, cwd.trim_start_matches(r"\\?\"), &Disabled::new(), ("/home/dev", None))
        }
    }

    impl Drop for Project {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn packages_and_build_output_are_made_again() {
        let p = Project::new("made", "node_modules\n/dist/\n**/dist\n");
        for cmd in [
            "rm -rf node_modules",
            "rm -rf ./node_modules/",
            "rm -rf \"node_modules\"",
            "rm -rf node_modules && npm install",
            "rm -rf node_modules package-lock.json && npm install",
            "rm -rf dist && npm run build",
            "rm -rf packages/app/dist",
            "cd packages/app && rm -rf dist node_modules && npm ci",
            "rm -rf dist 2>/dev/null; npm run build",
            "rm -rf dist; rm -rf dist; ls",
            "rm -r .next .turbo",
            "npx rimraf dist node_modules",
            "find . -name '*.ts' | wc -l; rm -rf node_modules",
        ] {
            assert!(p.passes(cmd), "{cmd}");
        }
    }

    #[test]
    fn sources_and_anything_unclear_are_not() {
        let p = Project::new("kept", "node_modules\ndist\n!build\nbuild\n");
        for cmd in [
            "rm -rf src",
            "rm -rf src/old",
            "rm -rf .",
            "rm -rf *",
            "rm -rf dist/*",
            "rm -rf node_modules src",
            "rm -rf node_modules/../src",
            "rm -rf ../node_modules",
            "rm -rf .git",
            // One file, but one that matters.
            "rm -rf .env",
            // Kept in git after all, so somebody's.
            "rm -rf build",
            // Not a name a build writes to.
            "rm -rf docs",
            "rm -rf \"$OUT\"",
            "rm -rf $(cat list)",
            "rm -rf {dist,src}",
            "sudo rm -rf node_modules",
            // The rest needs a hold of its own.
            "rm -rf node_modules && git push --force",
            "rm -rf node_modules; ls src | xargs rm",
            "rm -rf node_modules && rm -rf src",
            "bash -c 'rm -rf dist/../src' && rm -rf dist",
            "rm -rf dist && find src -delete",
            // Something else in its place.
            "mv src dist/ && rm -rf dist",
            "ln -s ~ dist/home && rm -rf dist/home/docs",
            "npm test",
        ] {
            assert!(!p.passes(cmd), "{cmd}");
        }
    }

    #[test]
    fn a_name_that_could_be_anybodys_needs_the_project_s_word() {
        let p = Project::new("word", "*.log\n");
        assert!(!p.passes("rm -rf dist"), "nothing says that a build wrote it");
        std::fs::write(p.0.join("dist/CACHEDIR.TAG"), "Signature: 8a477f597d28d172789f06886806bc55\n").unwrap();
        assert!(p.passes("rm -rf dist"), "its own tag does");
        assert!(!p.passes("rm -rf .venv"));
        std::fs::create_dir_all(p.0.join(".venv")).unwrap();
        std::fs::write(p.0.join(".venv/pyvenv.cfg"), "home = /usr\n").unwrap();
        assert!(p.passes("rm -rf .venv && python3 -m venv .venv"));
        // Anchored, or a path of its own: this folder and no other.
        std::fs::write(p.0.join(".gitignore"), "/build\npackages/app/dist/\n").unwrap();
        assert!(p.passes("rm -rf build packages/app/dist"));
        assert!(!p.passes("rm -rf packages/app/build"));
    }

    #[test]
    fn temporary_files_are_for_deleting() {
        let p = Project::new("temp", "");
        let below = std::env::temp_dir().join("nobi-remade");
        let below = plain(&below.to_string_lossy());
        assert!(p.passes(&format!("rm -rf {below}")) || !is_plain(&below), "{below}");
        assert!(
            !p.passes(&format!("rm -rf {}", plain(&std::env::temp_dir().to_string_lossy()))),
            "not the folder itself"
        );
        if cfg!(unix) {
            assert!(p.passes("rm -rf /tmp/nobi-remade/x"));
            assert!(!p.passes("rm -rf /tmp"));
            assert!(!p.passes("rm -rf /tmp/../etc/nobi"));
            assert!(!p.passes("rm -rf /tmpfiles/x"));
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_link_that_leads_elsewhere_is_followed() {
        let p = Project::new("link", "dist\n");
        let elsewhere = Project::new("elsewhere", "dist\n");
        std::os::unix::fs::symlink(&elsewhere.0, p.0.join("packages/linked")).unwrap();
        assert!(!p.passes("rm -rf packages/linked/dist"), "another project's");
        // The link itself is one file of this project.
        assert!(p.passes("rm -rf packages/linked"));
        let away = std::env::temp_dir().join(format!("nobi-remade-link-{}", std::process::id()));
        let _ = std::fs::remove_file(&away);
        std::os::unix::fs::symlink(&elsewhere.0, &away).unwrap();
        assert!(!p.passes(&format!("rm -rf {}/src", away.display())), "through the temporary folder to a project");
        let _ = std::fs::remove_file(&away);
    }

    #[test]
    fn powershell_deletes_are_read_too() {
        let p = Project::new("posh", "dist\n");
        let cwd = p.0.to_string_lossy();
        let passes = |cmd: &str| {
            let cwd = cwd.trim_start_matches(r"\\?\");
            only_remade(cmd, Dialect::PowerShell, cwd, &Disabled::new(), ("/home/dev", None))
        };
        assert!(passes("Remove-Item -Recurse -Force node_modules"));
        assert!(passes("Remove-Item -Recurse -Force dist; npm run build"));
        assert!(!passes("Remove-Item -Recurse -Force src"));
        assert!(!passes("Remove-Item -Recurse -Force $env:USERPROFILE"));
        assert!(!passes("Get-ChildItem src | Remove-Item -Recurse"));
    }
}
