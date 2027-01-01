// What is deleted and made again: installed packages, build output, caches,
// temporary files.
//
// `rm -rf node_modules` is as recursive as `rm -rf src`, and reads the same. But
// a hold many times an hour for what the next install writes anew teaches the
// hand to hold without reading, and an agent on its own would stop at each.
//
// Strict on purpose. A delete counts only when its words are plain (no variable,
// nothing nested, a `*` only as the last part), all it names is such a thing where
// it really lies, and the rest of the command line needs no hold without it.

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
    ".nx",
    ".sass-cache",
    ".zig-cache",
    "zig-cache",
    "zig-out",
    "cmake-build-debug",
    "cmake-build-release",
    "DerivedData",
];

/// Files likewise, as a `find` looks for them.
const FILES: &[&str] = &["*.pyc", "*.pyo", "*.o", "*.class", "*.tsbuildinfo", ".DS_Store", "Thumbs.db"];

/// Names a build writes to in most projects, and somebody keeps sources under in
/// some: they count when the project says so (`ignored`, `tagged`).
const OFTEN: &[&str] = &[
    "dist",
    "build",
    "_build",
    "out",
    "target",
    "coverage",
    "bin",
    "obj",
    "tmp",
    "temp",
    "vendor",
    "Pods",
    "storybook-static",
    "playwright-report",
    "test-results",
];

/// Of these, where somebody's scratch and results lie as often as what a build wrote: a command may take them away
/// without a hold, but what nobody has asked to delete doesn't go with them unsaid.
const SCRATCH: &[&str] = &["out", "bin", "tmp", "temp"];

/// Files that keep an empty folder in a repository.
const KEEPERS: &[&str] = &[".gitkeep", ".keep", ".gitignore"];

/// Caches of package managers and build tools below the home folder, which fill again
/// by themselves. By name: `~/.cache` as a whole also holds what took a night to fetch.
const HOME_CACHES: &[&str] = &[
    ".npm/_cacache",
    ".npm/_npx",
    ".yarn/berry/cache",
    ".gradle/caches",
    ".cache/pip",
    ".cache/uv",
    ".cache/yarn",
    ".cache/pnpm",
    ".cache/go-build",
    ".cache/node-gyp",
    ".cache/typescript",
    ".cache/deno",
    ".cache/turbo",
    ".cache/pre-commit",
    "library/caches/pip",
    "library/caches/uv",
    "library/caches/yarn",
    "library/caches/pnpm",
    "library/caches/go-build",
    "library/caches/node-gyp",
    "library/caches/typescript",
    "library/caches/deno",
    "library/caches/homebrew",
    "library/caches/cocoapods",
    "library/caches/org.swift.swiftpm",
    "library/developer/xcode/deriveddata",
    "appdata/local/npm-cache",
    "appdata/local/pip/cache",
    "appdata/local/uv/cache",
    "appdata/local/yarn/cache",
    "appdata/local/pnpm-cache",
    "appdata/local/go-build",
];

/// Programs that delete what they are handed, as the first word of a command.
/// Behind `sudo` or another wrapper the command is the wrapper's.
const REMOVERS: &[&str] = &["rm", "rmdir", "rd", "del", "erase", "remove-item", "ri", "rimraf", "npx", "bunx", "pnpx"];

/// Something else put in the place of what is deleted: the sources moved into
/// `dist`, a link to the home folder. Then the name says nothing.
const SWAPS: &str =
    r"(?i)(^|[^\w.-])(mv|move|move-item|mi|ren|rename|rename-item|ln|mklink|mount|robocopy|rsync|new-item)([^\w-]|$)";

/// What a delete takes that needs no hold.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Light {
    /// Nothing but what the next install or build makes again.
    Remade,
    /// Files it names, too, as `rm` takes them without `-r`.
    Named,
}

/// Whether deleting is all that makes this command need a hold, and all it
/// deletes is made again, or a file it names.
pub(crate) fn only_remade(
    cmd: &str,
    dialect: Dialect,
    cwd: &str,
    off: &Disabled,
    folders: (&str, Option<&str>),
) -> Option<Light> {
    let readings = shell::readings(cmd, dialect);
    // A group's or a subshell's commands are not where the reading puts them.
    if readings.iter().any(|r| r.partial || r.grouped) || Regex::new(SWAPS).is_ok_and(|swaps| swaps.is_match(cmd)) {
        return None;
    }
    let home = folders.0;
    let mut light = Light::Remade;
    // Each with all its words, and whether what it takes is made again.
    let mut deletes: Vec<(Vec<String>, bool)> = Vec::new();
    for reading in &readings {
        // What git leaves out here says nothing of another computer's folder of that name.
        let there: Vec<_> = reading.pipes.iter().filter(|p| p.elsewhere).cloned().collect();
        if !shell::removals(&there, cwd).is_empty() || !shell::sweeps(&there, cwd).is_empty() {
            return None;
        }
        for (words, targets) in shell::removals(&reading.pipes, cwd) {
            // `find … -exec rm -rf {} +`: `{}` is what it found, which is read below.
            if words.iter().skip(1).filter(|w| !w.starts_with('-')).eq(["{}"]) {
                continue;
            }
            let remover = words.first().is_some_and(|w| REMOVERS.contains(&w.to_ascii_lowercase().as_str()));
            // On a Mac `rm -rf dist/` goes through a link, where `rm -rf dist` takes the link itself.
            let slashed = words.iter().skip(1).any(|w| w.ends_with(['/', '\\']));
            let through = slashed && targets.iter().any(|t| t.contains('*') || is_link(plain(t).trim_end_matches('/')));
            let mut harmless = |t: &String| {
                made_again(t, cwd, home) || in_made_again(t, cwd, home) || {
                    light = Light::Named;
                    one_file(t, cwd, home)
                }
            };
            deletes.push((words, remover && !through && targets.iter().all(&mut harmless)));
        }
        for sweep in shell::sweeps(&reading.pipes, cwd) {
            let made = by_name(&sweep.words) && sweep.starts.iter().all(|(_, start)| starts_here(start, cwd, home));
            deletes.push((sweep.words, made));
        }
    }
    if deletes.is_empty() || deletes.iter().any(|(_, made)| !made) {
        return None;
    }
    let mut rest = cmd.to_string();
    for (words, _) in &deletes {
        match without(&rest, words) {
            Some(left) => rest = left,
            // Already gone with an earlier one of the same words, or not in the
            // text as it was read.
            None if !cmd_has(cmd, words) => return None,
            None => {}
        }
    }
    let tool = if dialect == Dialect::PowerShell { "PowerShell" } else { "Bash" };
    (assess_at(tool, &json!({ "command": rest }), cwd, false, off, folders).level < Level::High).then_some(light)
}

/// Whether a `find` takes nothing but what it found under a name of `ALWAYS` or `FILES`.
fn by_name(words: &[String]) -> bool {
    taken_by_name(words, |name| ALWAYS.contains(&name) || FILES.contains(&name)).is_some()
}

/// Whether a `find` takes nothing but what it found under names that are `known`: None when it
/// may take more, false when it may take less, as it asks for something else besides.
///
/// It goes through its words from left to right: `find . -delete -name '*.pyc'` has deleted everything
/// before it asks for a name. So every word has to be one that is known here, and in its place.
pub(super) fn taken_by_name(words: &[String], known: impl Fn(&str) -> bool) -> Option<bool> {
    let mut words = words.iter().skip(1).map(String::as_str).skip_while(|w| !w.starts_with(['-', '(', '!'])).peekable();
    let (mut named, mut all) = (false, true);
    while let Some(word) = words.next() {
        match word {
            "-name" | "-iname" if words.next().is_some_and(&known) => named = true,
            "-type" if words.next().is_some() => {}
            "-maxdepth" | "-mindepth" | "-mtime" | "-mmin" if words.next().is_some() => all = false,
            "-prune" | "-xdev" | "-mount" | "-empty" => all = false,
            "-depth" | "-print" => {}
            "-delete" if named => {}
            // `rm`, its switches, and what was found: nothing else.
            "-exec" | "-execdir" if named && words.next() == Some("rm") => {
                while words.next_if(|w| w.starts_with('-')).is_some() {}
                if words.next() != Some("{}") || !matches!(words.next(), Some(";" | "+")) {
                    return None;
                }
            }
            _ => return None,
        }
    }
    named.then_some(all)
}

/// A word that means nothing but itself to any shell.
fn is_plain(word: &str) -> bool {
    !word.is_empty() && word.chars().all(|c| c.is_alphanumeric() || "-_./\\:@+=,".contains(c))
}

/// …or a pattern of names.
fn is_pattern(word: &str) -> bool {
    word.contains(['*', '?']) && is_plain(&word.replace(['*', '?'], "x"))
}

/// The command of these words as it may be written: quotes around a word, any
/// room between two.
fn written(words: &[String]) -> Option<Regex> {
    let mut parts = Vec::new();
    for word in words {
        parts.push(match word.as_str() {
            // `find`'s own signs, which a shell must not take for its.
            sign @ (";" | "(" | ")") => format!(r#"(?:\\{sign}|"{sign}"|'{sign}')"#, sign = regex::escape(sign)),
            w if w == "{}" || is_plain(w.trim_start_matches("~/")) || is_pattern(w.trim_start_matches("~/")) => {
                format!(r#"["']?{}["']?"#, regex::escape(w))
            }
            _ => return None,
        });
    }
    Regex::new(&parts.join(r"[ \t]+")).ok()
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
    let files = if words.first().is_some_and(|w| w == "find") {
        // All it takes goes by a name of `ALWAYS` or `FILES`.
        "rm made-again".to_string()
    } else {
        format!("rm {}", named.cloned().collect::<Vec<_>>().join(" "))
    };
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
    if in_temp(&path) || home_cache(&path, home) {
        return true;
    }
    if !in_project(&path, cwd, home) || !stays_in(&path, Path::new(cwd)) {
        return false;
    }
    by_an_install_or_a_build(&path, cwd)
}

fn by_an_install_or_a_build(path: &str, cwd: &str) -> bool {
    for_sure(path) || OFTEN.contains(&last(path)) && ignored(path, cwd)
}

/// Whether the folder itself says so, by its name or by what is in it.
fn for_sure(path: &str) -> bool {
    let name = last(path);
    ALWAYS.contains(&name)
        || name.ends_with(".egg-info")
        || OFTEN.contains(&name) && tagged(Path::new(path))
        // A virtual environment says so itself; nothing else has this file.
        || matches!(name, "venv" | ".venv" | "env" | ".env") && Path::new(path).join("pyvenv.cfg").is_file()
}

fn last(path: &str) -> &str {
    path.rsplit('/').next().unwrap_or_default()
}

/// Whether nothing is lost with what lies at `path` in the project `top`, as the next install or build makes it again.
/// `made_again` answers for a command: it takes all that is in a temporary folder for passing, a project there too, and
/// can't read a path with a space in it. `is_ignored`: git passes over all of it. Where git finds something in a folder
/// that it doesn't, the project's word for the folder says nothing.
pub(super) fn nobody_misses(path: &Path, top: &Path, is_ignored: bool) -> bool {
    let Ok(meta) = std::fs::symlink_metadata(path) else { return false };
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    if meta.is_dir() {
        let plain = |path: &Path| plain(&path.to_string_lossy());
        // What .NET builds lies in two, side by side.
        let is_scratch = SCRATCH.contains(&&*name) && !(name == "bin" && path.with_file_name("obj").is_dir());
        let often = || is_ignored && !is_scratch && by_an_install_or_a_build(&plain(path), &plain(top));
        return path.starts_with(top) && path != top && (for_sure(&plain(path)) || often());
    }
    let litter = |pattern: &&str| pattern.strip_prefix('*').map_or(*pattern == name, |end| name.ends_with(end));
    ALWAYS.contains(&&*name) || FILES.iter().any(litter) || name == "desktop.ini"
}

/// Something in a folder that is made again, or all of it: `target/debug`, `dist/*`. The
/// folder has to lie there itself, not behind a link: `rm -rf dist` takes the link away,
/// `rm -rf dist/*` what it leads to.
///
/// Apart from `made_again`, which also says what needs no copy to be brought back from.
fn in_made_again(resolved: &str, cwd: &str, home: &str) -> bool {
    let path = plain(&leads_to(resolved, home));
    let Some((folder, last)) = path.rsplit_once('/') else { return false };
    if last == ".." || !(is_plain(last) || is_pattern(last)) {
        return false;
    }
    // `node_modules/*/src`: one of those the `*` stands for may be a link to a package of this very project.
    if !folder.split('/').all(|part| part.is_empty() || is_plain(part)) {
        return false;
    }
    if is_pattern(last) {
        // What is left of a test run or a build under names of its own (`/tmp/nobi-test-*`).
        let own = last.chars().filter(|c| c.is_alphanumeric()).count() >= 3;
        if own && in_temp(&path) || last == "*.egg-info" && in_project(&path, cwd, home) {
            return true;
        }
    }
    let mut at = folder;
    loop {
        if made_again(at, cwd, home) {
            return !is_link(at) && stays_in(&path, Path::new(at));
        }
        match at.rsplit_once('/') {
            Some((up, _)) if !up.is_empty() => at = up,
            _ => return false,
        }
    }
}

fn is_link(path: &str) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|m| m.file_type().is_symlink())
}

/// Whether a `find` from here stays in the project, or in a folder for temporary files.
fn starts_here(start: &str, cwd: &str, home: &str) -> bool {
    let path = plain(&leads_to(start, home));
    let here = plain(cwd);
    in_temp(&path)
        || path.trim_end_matches(['/', '.']) == here.trim_end_matches('/')
        || in_project(&path, cwd, home) && stays_in(&format!("{path}/x"), Path::new(cwd))
}

/// Whether the path is one of `HOME_CACHES`, or in one.
fn home_cache(path: &str, home: &str) -> bool {
    let home = plain(home).to_lowercase();
    let lower = path.to_lowercase();
    let Some(below) = lower.strip_prefix(home.trim_end_matches('/')).and_then(|rest| rest.strip_prefix('/')) else {
        return false;
    };
    let named = HOME_CACHES
        .iter()
        .any(|cache| below.strip_prefix(cache).is_some_and(|rest| rest.is_empty() || rest.starts_with('/')));
    !home.is_empty() && named && stays_in(path, Path::new(&home_as_is(path, &home)))
}

/// The home folder as `path` spells it: a disk may tell `Library` from `library`.
fn home_as_is(path: &str, home: &str) -> String {
    path.get(..home.trim_end_matches('/').len()).unwrap_or(home).to_string()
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
pub(super) fn in_temp(path: &str) -> bool {
    // A link may lie there, and nobody can look.
    if crate::whose::is_far() {
        return false;
    }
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
    small(&folder.join("CACHEDIR.TAG"))
        .is_some_and(|tag| tag.starts_with("Signature: 8a477f597d28d172789f06886806bc55"))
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
                // `out/*` and `!out/results/`: something in it is the project's own.
                let inside = [(anywhere, name.as_str()), (here, below.as_str())].map(|(kept, all)| {
                    kept.strip_prefix(all).and_then(|rest| rest.strip_prefix('/')).unwrap_or_default()
                });
                if keeps && inside.iter().any(|rest| !rest.is_empty() && !KEEPERS.contains(&last(rest))) {
                    return false;
                }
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
    String::from_utf8(crate::sys::read_at_most(path, 256 * 1024)?).ok()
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
            self.takes(cmd).is_some()
        }

        fn takes(&self, cmd: &str) -> Option<Light> {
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
    fn what_nobody_misses_is_told_wherever_the_project_lies() {
        // Below the folder for temporary files, and with a space in its name.
        let top = std::env::temp_dir().join(format!("nobi remade {}", std::process::id()));
        let _ = std::fs::remove_dir_all(&top);
        for folder in [
            "node_modules/x",
            "app/node_modules",
            "dist",
            "out",
            "data/out",
            "src",
            ".venv",
            "venv",
            "target",
            "bin",
            "net/bin",
            "net/obj",
        ] {
            std::fs::create_dir_all(top.join(folder)).unwrap();
        }
        for (file, text) in [
            (".gitignore", "dist/\ndata/\nout/\nbin/\nobj/\n"),
            (".venv/pyvenv.cfg", "home = /usr/bin\n"),
            ("target/CACHEDIR.TAG", "Signature: 8a477f597d28d172789f06886806bc55\n"),
            (".env.local", "KEY=1\n"),
            (".DS_Store", ""),
            ("a.pyc", ""),
            (".eslintcache", ""),
            ("dev.sqlite3", ""),
        ] {
            std::fs::write(top.join(file), text).unwrap();
        }
        for again in [
            "node_modules",
            "app/node_modules",
            "dist",
            ".venv",
            "target",
            "net/bin",
            ".DS_Store",
            "a.pyc",
            ".eslintcache",
        ] {
            assert!(nobody_misses(&top.join(again), &top, true), "{again}");
            // Where git finds something in a folder, what the project says of the folder is no word on that.
            assert_eq!(nobody_misses(&top.join(again), &top, false), !matches!(again, "dist" | "net/bin"), "{again}");
        }
        for missed in ["src", "out", "data", "data/out", "bin", "venv", ".env.local", "dev.sqlite3", "", "gone", "../x"]
        {
            assert!(!nobody_misses(&top.join(missed), &top, true), "{missed}");
        }
        std::fs::remove_dir_all(&top).unwrap();
    }

    #[test]
    fn a_folder_the_project_takes_something_out_of_again_is_not_made_again() {
        let p = Project::new("taken-back", "out/*\n!out/results/\n/build/*\n!/build/icons\ndist/*\n!dist/.gitkeep\n");
        for folder in ["out", "build", "dist"] {
            std::fs::create_dir_all(p.0.join(folder)).unwrap();
        }
        assert!(p.passes("rm -rf dist"), "that keeps nothing but the folder");
        assert!(!p.passes("rm -rf out") && !p.passes("rm -rf build"));
    }

    #[test]
    fn what_goes_on_another_computer_is_not_known_to_be_made_again() {
        let p = Project::new("elsewhere", "dist\n");
        assert!(p.passes("rm -rf dist"));
        for cmd in [
            "ssh me@example.com 'rm -rf dist'",
            "ssh me@example.com 'rm -rf dist/*'",
            "rm -rf dist && ssh me@example.com 'rm -rf dist'",
            "ssh me@example.com \"find . -name '*.pyc' -delete\"",
        ] {
            assert!(!p.passes(cmd), "{cmd}");
        }
        // What it does besides is not in the way.
        assert!(p.passes("rm -rf dist && npm run build && ssh me@example.com 'ls dist'"));
    }

    #[test]
    fn a_file_it_names_is_not_called_made_again() {
        let p = Project::new("named", "dist\n");
        assert_eq!(p.takes("rm -rf dist"), Some(Light::Remade));
        assert_eq!(p.takes("rm -rf node_modules/.cache"), Some(Light::Remade));
        assert_eq!(p.takes("rm -rf package-lock.json"), Some(Light::Named));
        assert_eq!(p.takes("rm -rf dist package-lock.json"), Some(Light::Named));
        assert_eq!(p.takes("rm -rf src"), None);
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
            // In such a folder, or all of it.
            "rm -rf dist/*",
            "rm -rf dist/assets packages/app/dist/*.js",
            "rm -rf node_modules/react && npm ci",
            "rm -rf dist *.egg-info",
            "rm -rf /tmp/nobi-trial-*",
            // Found by name.
            "find . -name node_modules -type d -prune -exec rm -rf '{}' +",
            "find . -type d -name __pycache__ -exec rm -rf {} \\;",
            "find . -name \"*.pyc\" -delete && python -m pytest",
            "find packages -name .turbo -prune -exec rm -rf {} + 2>/dev/null",
        ] {
            assert!(p.passes(cmd), "{cmd}");
        }
    }

    #[test]
    fn caches_in_the_home_folder_fill_again() {
        let p = Project::new("caches", "");
        for cmd in [
            "rm -rf ~/Library/Developer/Xcode/DerivedData",
            "rm -rf ~/Library/Developer/Xcode/DerivedData/*",
            "rm -rf ~/.gradle/caches ~/.npm/_cacache",
            "rm -rf /home/dev/.cache/pip",
        ] {
            assert!(p.passes(cmd), "{cmd}");
        }
        for cmd in [
            "rm -rf ~/.cache",
            "rm -rf ~/.cache/*",
            "rm -rf ~/.cache/huggingface",
            "rm -rf ~/.gradle",
            "rm -rf ~/Library/Caches",
            "rm -rf ~/.cache/pip/../../Documents",
            "rm -rf ~/node_modules",
        ] {
            assert!(!p.passes(cmd), "{cmd}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_link_leads_out_of_the_folder() {
        let p = Project::new("link-out", "dist\nout\n");
        std::os::unix::fs::symlink(p.0.join("src"), p.0.join("out")).unwrap();
        // The link itself goes, or all it leads to.
        assert!(p.passes("rm -rf out"));
        assert!(!p.passes("rm -rf out/*"));
        assert!(!p.passes("rm -rf out/old"));
        std::os::unix::fs::symlink(p.0.join("src"), p.0.join("dist/sources")).unwrap();
        assert!(p.passes("rm -rf dist/*"));
        assert!(!p.passes("rm -rf dist/*/"));
        assert!(!p.passes("rm -rf dist/sources/old"));
        // With a slash a Mac goes through the link.
        assert!(p.passes("rm -rf dist/sources"));
        assert!(!p.passes("rm -rf dist/sources/"));
        assert!(p.passes("rm -rf dist/ packages/app/dist/"), "folders, not links");
        // In a workspace the packages lie in `node_modules` as links.
        std::os::unix::fs::symlink(p.0.join("packages/app"), p.0.join("node_modules/app")).unwrap();
        assert!(!p.passes("rm -rf node_modules/*/src"));
        assert!(!p.passes("rm -rf node_modules/app/src"));
        assert!(p.passes("rm -rf node_modules/*"));
    }

    #[test]
    fn a_powershell_list_names_several() {
        let p = Project::new("ps", "dist\n");
        let passes = |cmd: &str| {
            let cwd = p.0.to_string_lossy();
            only_remade(
                cmd,
                Dialect::PowerShell,
                cwd.trim_start_matches(r"\\?\"),
                &Disabled::new(),
                ("/home/dev", None),
            )
            .is_some()
        };
        assert!(passes("Remove-Item -Recurse -Force node_modules, dist"));
        assert!(passes("Remove-Item -Recurse -Force node_modules,dist; npm install"));
        assert!(!passes("Remove-Item -Recurse -Force node_modules, src"));
        assert!(!passes("Remove-Item -Recurse -Force node_modules,src"));
    }

    #[test]
    fn sources_and_anything_unclear_are_not() {
        let p = Project::new("kept", "node_modules\ndist\n!build\nbuild\n");
        for cmd in [
            "rm -rf src",
            "rm -rf src/old",
            "rm -rf .",
            "rm -rf *",
            "rm -rf d*",
            "rm -rf dist/../*",
            "rm -rf packages/*/dist",
            "find . -name src -exec rm -rf {} +",
            "find . -name '*' -delete",
            "find .. -name node_modules -prune -exec rm -rf {} +",
            "find ~ -name node_modules -prune -exec rm -rf {} +",
            "find . -name node_modules -o -name src -exec rm -rf {} +",
            "find . -name node_modules -exec sh -c 'rm -rf src' \\;",
            // Everything goes before it asks for the name.
            "find . -delete -name '*.pyc'",
            "find . -type f -delete -name '*.o'",
            // Something else goes along with what was found.
            "find . -name node_modules -prune -exec rm -rf /home/dev/Documents {} +",
            "find . -name '*.pyc' -exec rm -rf src packages {} \\;",
            "find . -name '*.pyc' -exec rm -rf {} src \\;",
            // Through every link.
            "find -L . -name node_modules -exec rm -rf {} +",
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
            only_remade(cmd, Dialect::PowerShell, cwd, &Disabled::new(), ("/home/dev", None)).is_some()
        };
        assert!(passes("Remove-Item -Recurse -Force node_modules"));
        assert!(passes("Remove-Item -Recurse -Force dist; npm run build"));
        assert!(!passes("Remove-Item -Recurse -Force src"));
        assert!(!passes("Remove-Item -Recurse -Force $env:USERPROFILE"));
        assert!(!passes("Get-ChildItem src | Remove-Item -Recurse"));
    }
}
