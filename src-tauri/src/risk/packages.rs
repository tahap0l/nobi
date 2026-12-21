// The packages a command line asks a public registry for: `npm install x`,
// `npx x`, `pip install x`, `uvx x`, `cargo add x`.
//
// Names and nothing else. What the registry says about them is another matter
// (`crate::packages`), and one the user switches on. Read from the commands as
// they run (`shell`), so `bash -c "npm i x"` asks for x and a commit message
// about it asks for nothing. A folder, an archive, a git address or a registry
// of one's own is no name to look up.

use std::sync::LazyLock;

use regex::Regex;

use super::shell::{self, Cmd, Pipeline};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Registry {
    Npm,
    PyPi,
    Crates,
}

/// One package a command asks for.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Wanted {
    pub registry: Registry,
    /// As the registry files it.
    pub name: String,
    /// As the command has it, for the card to mark: `Flask_Login`, `vite` for
    /// `create-vite`.
    pub written: String,
    /// The one version or tag asked for; None for the newest, and for a range.
    pub version: Option<String>,
    /// `npx x`: the project's own copy runs when it has one.
    pub own_copy: bool,
}

/// What a command line asks the registries for.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Wants {
    pub packages: Vec<Wanted>,
    /// Something comes from a registry the command names itself, where the
    /// public one knows nothing about it.
    pub elsewhere: bool,
}

/// A name, how it was written, and the version asked for.
struct Spec {
    name: String,
    written: String,
    version: Option<String>,
}

/// More names than any real command has; past them the rest go unread.
const MOST: usize = 32;

impl Wants {
    fn add(&mut self, registry: Registry, spec: Spec, own_copy: bool) {
        let Spec { name, written, version } = spec;
        let known = |p: &Wanted| p.registry == registry && p.name == name && p.version == version;
        if self.packages.len() < MOST && !self.packages.iter().any(known) {
            self.packages.push(Wanted { registry, name, written, version, own_copy });
        }
    }
}

/// The packages a command line asks for, read as `dialect` would.
pub fn wanted(command: &str, dialect: shell::Dialect) -> Wants {
    let mut out = Wants::default();
    for reading in shell::readings(command, dialect) {
        shell::each(&reading.pipes, |_, c| asks(c, &mut out));
    }
    out
}

/// The first command that has a registry's package fetched. Not `npx tsc`,
/// which runs what the project installed: risk.rs has the forms of it that
/// fetch.
pub fn installs(pipes: &[Pipeline]) -> Option<String> {
    shell::first(pipes, |_, c| {
        let mut wants = Wants::default();
        asks(c, &mut wants);
        wants.elsewhere || wants.packages.iter().any(|p| !p.own_copy)
    })
}

fn asks(c: &Cmd, out: &mut Wants) {
    let python = c.name.starts_with("python") || c.name == "py";
    let starts = |words: &[&str]| c.args.len() >= words.len() && c.args.iter().zip(words).all(|(a, w)| a == w);
    match c.name.as_str() {
        "npm" | "pnpm" | "yarn" | "bun" => npm_like(&c.name, c.args, out),
        "npx" | "pnpx" | "bunx" => runner(c.args, NPM_VALUED, true, out),
        "deno" => deno(c.args, out),
        "pipx" => pipx(c.args, out),
        "uvx" => uvx(c.args, out),
        "uv" if starts(&["tool", "run"]) => uvx(&c.args[2..], out),
        "uv" if starts(&["pip", "install"]) => pip(&c.args[2..], UV_VALUED, out),
        "uv" if starts(&["tool", "install"]) => pip(&c.args[2..], UV_VALUED, out),
        "uv" if starts(&["add"]) => pip(&c.args[1..], UV_VALUED, out),
        "poetry" | "pdm" if starts(&["add"]) => pip(&c.args[1..], POETRY_VALUED, out),
        "pipenv" if starts(&["install"]) => pip(&c.args[1..], PIP_VALUED, out),
        "cargo" => cargo(c.args, out),
        n if n == "pip" || n.strip_prefix("pip").is_some_and(|v| v.starts_with('2') || v.starts_with('3')) => {
            let at =
                Args::read(c.args, PIP_VALUED, true).plain.first().filter(|(_, verb)| *verb == "install").map(|p| p.0);
            if let Some(at) = at {
                pip(&c.args[at + 1..], PIP_VALUED, out);
            }
        }
        _ if python && starts(&["-m", "pip", "install"]) => pip(&c.args[3..], PIP_VALUED, out),
        _ => {}
    }
}

// ── Options and words ─────────────────────────────────────────────────────────

/// A command's arguments, told apart.
#[derive(Default)]
struct Args<'a> {
    /// Words that are no option and not what one takes, with their place.
    plain: Vec<(usize, &'a str)>,
    /// Options, each with its value ("" for none).
    options: Vec<(&'a str, &'a str)>,
}

impl<'a> Args<'a> {
    /// `valued` lists the options whose value is the next word. With `first`,
    /// the reading ends at the first plain word: what follows belongs to the
    /// program it names (`npx cowsay -f x`).
    fn read(args: &'a [String], valued: &[&str], first: bool) -> Self {
        let mut out = Self::default();
        let mut options = true;
        let mut i = 0;
        while let Some(a) = args.get(i).map(String::as_str) {
            i += 1;
            if options && a == "--" {
                options = false;
            } else if options && a.len() > 1 && a.starts_with('-') {
                match a.split_once('=') {
                    Some((option, value)) => out.options.push((option, value)),
                    None if valued.contains(&a) => {
                        out.options.push((a, args.get(i).map_or("", String::as_str)));
                        i += 1;
                    }
                    None => out.options.push((a, "")),
                }
            } else {
                out.plain.push((i - 1, a));
                if first {
                    break;
                }
            }
        }
        out
    }

    fn values(&self, names: &'static [&'static str]) -> impl Iterator<Item = &'a str> + '_ {
        self.options.iter().filter(|(o, _)| names.contains(o)).map(|(_, v)| *v)
    }

    /// Whether one of `names` points somewhere else than `home`.
    fn points_away(&self, names: &'static [&'static str], home: &str) -> bool {
        self.values(names).any(|v| !v.to_ascii_lowercase().contains(home))
    }
}

// ── npm and the tools that read its registry ──────────────────────────────────

const NPM_VALUED: &[&str] = &[
    "--registry",
    "--prefix",
    "-C",
    "--dir",
    "--cwd",
    "--workspace",
    "--filter",
    "-F",
    "--tag",
    "--omit",
    "--include",
    "--cache",
    "--userconfig",
    "--globalconfig",
    "--loglevel",
    "--install-strategy",
    "--before",
    "--os",
    "--cpu",
    "--libc",
    "--otp",
    "--scope",
    "--min-release-age",
    "--minimum-release-age",
    "--save-prefix",
    "--package",
    "-p",
    "--call",
    "-c",
    "--config",
    "--modules-folder",
    "--cache-folder",
    "--store-dir",
    "--reporter",
];

const NPM_HOME: &str = "registry.npmjs.org";

fn npm_like(tool: &str, args: &[String], out: &mut Wants) {
    // `-w` names a workspace to npm and means "the root one" to pnpm.
    let valued: Vec<&str> = NPM_VALUED
        .iter()
        .copied()
        .chain((tool == "npm").then_some("-w"))
        .filter(|o| tool == "npm" || *o != "-p")
        .collect();
    let mut read = Args::read(args, &valued, false);
    // `yarn workspace web add x`, `yarn global add x`.
    let skip = match (tool, read.plain.first().map(|p| p.1)) {
        ("yarn", Some("workspace")) => 2,
        ("yarn", Some("global")) => 1,
        _ => 0,
    };
    read.plain.drain(..skip.min(read.plain.len()));
    let Some(&(at, verb)) = read.plain.first() else { return };
    let away = read.points_away(&["--registry"], NPM_HOME);
    let named = read.plain[1..].iter().map(|p| p.1);
    match (tool, verb) {
        (
            "npm",
            "install" | "i" | "in" | "ins" | "inst" | "insta" | "instal" | "isnt" | "isnta" | "isntal" | "isntall"
            | "add",
        )
        | ("pnpm", "add" | "install" | "i")
        | ("yarn", "add")
        | ("bun", "add" | "a" | "install" | "i") => {
            let specs: Vec<_> = named.filter_map(npm_spec).collect();
            if away {
                out.elsewhere |= !specs.is_empty();
                return;
            }
            specs.into_iter().for_each(|s| out.add(Registry::Npm, s, false));
        }
        // `npm exec` and `bun x` run the project's own copy; `dlx` never does.
        ("npm", "exec" | "x") | ("bun", "x") => runner(&args[at + 1..], &valued, true, out),
        ("pnpm" | "yarn", "dlx") => runner(&args[at + 1..], &valued, false, out),
        ("npm", "init" | "create" | "innit") | ("pnpm" | "yarn", "create") | ("bun", "create" | "c") => {
            // Only the first word names the starter; the rest are its own.
            let spec = Args::read(&args[at + 1..], &valued, true).plain.first().and_then(|p| starter(p.1));
            if away {
                out.elsewhere |= spec.is_some();
            } else if let Some(spec) = spec {
                out.add(Registry::Npm, spec, false);
            }
        }
        _ => {}
    }
}

/// `npx [options] x …`, or with `-p a -p b` the packages those name.
fn runner(args: &[String], valued: &[&str], own_copy: bool, out: &mut Wants) {
    let mut valued = valued.to_vec();
    valued.push("-p");
    let read = Args::read(args, &valued, true);
    let given: Vec<&str> = read.values(&["-p", "--package"]).collect();
    let specs: Vec<_> = if given.is_empty() {
        read.plain.first().and_then(|p| npm_spec(p.1)).into_iter().collect()
    } else {
        given.into_iter().filter_map(npm_spec).collect()
    };
    if read.points_away(&["--registry"], NPM_HOME) {
        out.elsewhere |= !specs.is_empty();
        return;
    }
    // A version asked for is fetched, whatever the project has.
    for spec in specs {
        let own_copy = own_copy && spec.version.is_none();
        out.add(Registry::Npm, spec, own_copy);
    }
}

/// `deno add npm:x`, `deno run npm:x`: only npm's packages are npm's.
fn deno(args: &[String], out: &mut Wants) {
    const VALUED: &[&str] = &["-n", "--name", "-c", "--config", "--root", "--import-map", "--lock"];
    let read = Args::read(args, VALUED, false);
    let Some(&(_, verb)) = read.plain.first() else { return };
    let many = matches!(verb, "add" | "install" | "i");
    if many || matches!(verb, "run" | "x") {
        for (_, w) in read.plain[1..].iter().take(if many { MOST } else { 1 }) {
            if let Some(spec) = w.strip_prefix("npm:").and_then(|w| npm_spec(w.trim_start_matches('/'))) {
                out.add(Registry::Npm, spec, false);
            }
        }
    }
}

/// A package's name and version as npm's tools write them; None for a folder,
/// an archive, a git repository, an address, or a word with something to
/// expand in it.
fn npm_spec(written: &str) -> Option<Spec> {
    static NAME: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^(@[A-Za-z0-9~_-][A-Za-z0-9._~-]*/)?[A-Za-z0-9~_-][A-Za-z0-9._~-]*$").unwrap());
    // `alias@npm:real@1.2.3` installs `real`.
    let spec = written.rsplit_once("npm:").map_or(written, |(_, real)| real);
    if spec.contains("://") || [".tgz", ".tar.gz", ".tar"].iter().any(|e| spec.ends_with(e)) {
        return None;
    }
    let (name, version) = match spec.char_indices().skip(1).find(|(_, c)| *c == '@') {
        Some((i, _)) => (&spec[..i], Some(&spec[i + 1..])),
        None => (spec, None),
    };
    // `git@host:…`, `file:…`, `github:o/r` and `o/r` are no names here.
    (name.len() <= 214 && NAME.is_match(name)).then(|| Spec {
        name: name.to_string(),
        written: name.to_string(),
        version: version.and_then(one_version),
    })
}

/// `1.2.3` or a tag; None for the newest (`latest`) and for a range, which the
/// registry resolves to a version this cannot know.
fn one_version(text: &str) -> Option<String> {
    let exact = exact(text);
    let tag = text.starts_with(|c: char| c.is_ascii_alphabetic())
        && !text.eq_ignore_ascii_case("latest")
        && !matches!(text, "x" | "X")
        && text.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c));
    (exact || tag).then(|| text.to_string())
}

/// `1.2.3`, `1.2.3-beta.1`: three numbers, and what may follow them.
fn exact(text: &str) -> bool {
    let numbers = text.split(['-', '+']).next().unwrap_or("");
    let parts: Vec<&str> = numbers.split('.').collect();
    parts.len() == 3
        && parts.iter().all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()))
        && text.chars().all(|c| c.is_ascii_alphanumeric() || ".-+".contains(c))
}

/// The package `npm create x` runs: `vite` is `create-vite`, `@org` is
/// `@org/create`, `@org/app` is `@org/create-app`.
fn starter(written: &str) -> Option<Spec> {
    let (base, version) = match written.char_indices().skip(1).find(|(_, c)| *c == '@') {
        Some((i, _)) => (&written[..i], &written[i..]),
        None => (written, ""),
    };
    let name = match base.strip_prefix('@') {
        Some(scoped) => match scoped.split_once('/') {
            Some((scope, name)) => format!("@{scope}/create-{name}"),
            None => format!("{base}/create"),
        },
        None => format!("create-{base}"),
    };
    npm_spec(&format!("{name}{version}")).map(|spec| Spec { written: base.to_string(), ..spec })
}

// ── PyPI ──────────────────────────────────────────────────────────────────────

const PIP_VALUED: &[&str] = &[
    "-r",
    "--requirement",
    "--group",
    "-c",
    "--constraint",
    "-e",
    "--editable",
    "-t",
    "--target",
    "--platform",
    "--python-version",
    "--implementation",
    "--abi",
    "--root",
    "--prefix",
    "--src",
    "--upgrade-strategy",
    "-C",
    "--config-settings",
    "--no-binary",
    "--only-binary",
    "--progress-bar",
    "--report",
    "-i",
    "--index-url",
    "--extra-index-url",
    "-f",
    "--find-links",
    "--log",
    "--proxy",
    "--retries",
    "--timeout",
    "--exists-action",
    "--trusted-host",
    "--cert",
    "--client-cert",
    "--cache-dir",
    "--python",
];

const UV_VALUED: &[&str] = &[
    "-r",
    "--requirement",
    "--requirements",
    "-c",
    "--constraint",
    "--constraints",
    "-e",
    "--editable",
    "--group",
    "--optional",
    "--extra",
    "--package",
    "--script",
    "--index",
    "--default-index",
    "-i",
    "--index-url",
    "--extra-index-url",
    "-f",
    "--find-links",
    "--branch",
    "--tag",
    "--rev",
    "-p",
    "--python",
    "--with",
    "--with-editable",
    "--with-requirements",
    "--from",
    "--project",
    "--directory",
    "--config-file",
    "--cache-dir",
    "--link-mode",
    "--resolution",
    "--prerelease",
    "--exclude-newer",
    "-P",
    "--upgrade-package",
    "--reinstall-package",
    "--refresh-package",
    "--index-strategy",
    "--env-file",
    "-t",
    "--target",
    "--prefix",
    "-m",
    "--marker",
    "--bounds",
];

const POETRY_VALUED: &[&str] = &[
    "-G",
    "--group",
    "-E",
    "--extras",
    "--optional",
    "--source",
    "--python",
    "--platform",
    "--markers",
    "-C",
    "--directory",
    "-P",
    "-p",
    "--project",
    "-L",
    "--lockfile",
];

/// Options that name another index, or a folder in its place.
const INDEXES: &[&str] = &[
    "-i",
    "--index-url",
    "--extra-index-url",
    "--index",
    "--default-index",
    "-f",
    "--find-links",
    "--source",
    "--no-index",
];

fn pip(args: &[String], valued: &[&str], out: &mut Wants) {
    let read = Args::read(args, valued, false);
    let specs: Vec<_> =
        read.plain.iter().map(|p| p.1).chain(read.values(&["--with"])).filter_map(python_spec).collect();
    python(specs, &read, out);
}

/// `uvx ruff@0.6.0`, `uvx --from httpie http`, `uvx --with rich x`.
fn uvx(args: &[String], out: &mut Wants) {
    let read = Args::read(args, UV_VALUED, true);
    let from: Vec<&str> = read.values(&["--from"]).collect();
    let runs = if from.is_empty() { read.plain.first().map(|p| p.1).into_iter().collect() } else { from };
    let specs = runs.into_iter().chain(read.values(&["--with"])).filter_map(python_spec).collect();
    python(specs, &read, out);
}

fn pipx(args: &[String], out: &mut Wants) {
    const VALUED: &[&str] = &["--spec", "-i", "--index-url", "--pip-args", "--python", "--suffix", "--preinstall"];
    let read = Args::read(args, VALUED, true);
    let Some(&(at, verb)) = read.plain.first() else { return };
    let rest = &args[at + 1..];
    match verb {
        "install" => {
            let read = Args::read(rest, VALUED, false);
            python(read.plain.iter().filter_map(|p| python_spec(p.1)).collect(), &read, out);
        }
        "run" => {
            let read = Args::read(rest, VALUED, true);
            let spec = read.values(&["--spec"]).next().or(read.plain.first().map(|p| p.1)).and_then(python_spec);
            python(spec.into_iter().collect(), &read, out);
        }
        _ => {}
    }
}

fn python(specs: Vec<Spec>, read: &Args, out: &mut Wants) {
    if read.points_away(INDEXES, "pypi.org") {
        out.elsewhere |= !specs.is_empty();
        return;
    }
    specs.into_iter().for_each(|s| out.add(Registry::PyPi, s, false));
}

/// `requests[socks]>=2`, `ruff==0.6.0`, `ruff@latest`; None for a file, an
/// address or a repository. The name as PyPI files it: lower case, `-` for any
/// run of `-`, `_` and `.`.
fn python_spec(written: &str) -> Option<Spec> {
    static SPEC: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)\s*(?:\[[^\]]*\])?\s*(?:(===?|@)\s*([\w.+!-]+)|[<>=!~^@;,\s].*)?$")
            .unwrap()
    });
    static RUNS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[-_.]+").unwrap());
    let spec = written.trim();
    if spec.contains("://")
        || spec.contains(['/', '\\'])
        || [".whl", ".zip", ".tar.gz", ".txt", ".toml"].iter().any(|e| spec.ends_with(e))
    {
        return None;
    }
    let m = SPEC.captures(spec)?;
    let name = RUNS.replace_all(&m[1], "-").to_lowercase();
    let version = m.get(3).map(|v| v.as_str()).filter(|v| v.starts_with(|c: char| c.is_ascii_digit()));
    Some(Spec { name, written: m[1].to_string(), version: version.map(str::to_string) })
}

// ── crates.io ─────────────────────────────────────────────────────────────────

fn cargo(args: &[String], out: &mut Wants) {
    const VALUED: &[&str] = &[
        "-F",
        "--features",
        "--rename",
        "--manifest-path",
        "-p",
        "--package",
        "--registry",
        "--index",
        "--path",
        "--git",
        "--branch",
        "--tag",
        "--rev",
        "--target",
        "--base",
        "--version",
        "--vers",
        "--root",
        "--bin",
        "--example",
        "-j",
        "--jobs",
        "--profile",
        "--target-dir",
        "--color",
        "--config",
        "-Z",
    ];
    // `cargo +nightly install x`.
    let args = if args.first().is_some_and(|a| a.starts_with('+')) { &args[1..] } else { args };
    let read = Args::read(args, VALUED, false);
    let Some(&(_, verb)) = read.plain.first() else { return };
    if !matches!(verb, "add" | "install" | "binstall")
        || read.options.iter().any(|(o, _)| matches!(*o, "--git" | "--path"))
    {
        return;
    }
    let given = read.values(&["--version", "--vers"]).next();
    let specs: Vec<_> = read.plain[1..].iter().filter_map(|p| crate_spec(p.1, given, verb == "add")).collect();
    if read.points_away(&["--registry", "--index"], "crates.io") {
        out.elsewhere |= !specs.is_empty();
        return;
    }
    specs.into_iter().for_each(|s| out.add(Registry::Crates, s, false));
}

/// `serde`, `ripgrep@14.1.0`. What `cargo add` is given is a range, whatever
/// it looks like.
fn crate_spec(written: &str, given: Option<&str>, adds: bool) -> Option<Spec> {
    let (name, version) = written.split_once('@').map_or((written, given), |(n, v)| (n, Some(v)));
    let ok = name.len() <= 64
        && name.starts_with(|c: char| c.is_ascii_alphabetic())
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    let version = version.map(|v| v.trim_start_matches('=')).filter(|v| !adds && exact(v));
    ok.then(|| Spec { name: name.to_string(), written: name.to_string(), version: version.map(str::to_string) })
}

#[cfg(test)]
mod tests {
    use super::*;
    use Registry::{Crates, Npm, PyPi};

    /// The packages of a command, as `name` or `name@version`; `~` in front
    /// marks one the project's own copy may stand in for.
    fn asked(command: &str) -> (Vec<(Registry, String)>, bool) {
        let w = wanted(command, shell::Dialect::Posix);
        let shown = |p: &Wanted| {
            let own = if p.own_copy { "~" } else { "" };
            let version = p.version.as_ref().map(|v| format!("@{v}")).unwrap_or_default();
            (p.registry, format!("{own}{}{version}", p.name))
        };
        (w.packages.iter().map(shown).collect(), w.elsewhere)
    }

    fn asks_for(registry: Registry, cases: &[(&str, &[&str])]) {
        for (command, names) in cases {
            let want: Vec<(Registry, String)> = names.iter().map(|n| (registry, n.to_string())).collect();
            assert_eq!(asked(command), (want, false), "{command}");
        }
    }

    #[test]
    fn npm_and_its_kin() {
        asks_for(
            Npm,
            &[
                ("npm install left-pad", &["left-pad"]),
                ("npm i -D typescript@5.4.0 @types/node", &["typescript@5.4.0", "@types/node"]),
                ("npm install --save-dev --registry https://registry.npmjs.org/ x", &["x"]),
                ("npm --prefix web install react", &["react"]),
                ("npm install react@^18 vue@latest next@canary", &["react", "vue", "next@canary"]),
                ("npm i old@npm:left-pad@1.3.0", &["left-pad@1.3.0"]),
                ("sudo npm install -g pnpm", &["pnpm"]),
                ("cd web && npm i a && npm i b", &["a", "b"]),
                ("bash -c 'npm i hidden-one'", &["hidden-one"]),
                ("pnpm add -w zod", &["zod"]),
                ("pnpm --filter web add zod", &["zod"]),
                ("yarn add lodash", &["lodash"]),
                ("yarn workspace web add lodash", &["lodash"]),
                ("yarn global add serve", &["serve"]),
                ("bun add hono", &["hono"]),
                ("npm create vite@latest app -- --template react", &["create-vite"]),
                ("npm init @org/app", &["@org/create-app"]),
                ("npm init @org", &["@org/create"]),
                ("yarn create next-app web", &["create-next-app"]),
                ("deno add npm:chalk jsr:@std/path", &["chalk"]),
            ],
        );
    }

    #[test]
    fn what_runs_a_package_names_it_first() {
        asks_for(
            Npm,
            &[
                ("npx cowsay hello world", &["~cowsay"]),
                ("npx -y create-thing app", &["~create-thing"]),
                ("npx -y some-mcp@1.2.3 --port 3", &["some-mcp@1.2.3"]),
                ("npx -p typescript -p ts-node tsc -v", &["~typescript", "~ts-node"]),
                ("npm exec -- eslint .", &["~eslint"]),
                ("bunx vitest run", &["~vitest"]),
                ("pnpm dlx degit user/repo", &["degit"]),
            ],
        );
    }

    #[test]
    fn python_and_rust() {
        asks_for(
            PyPi,
            &[
                ("pip install requests", &["requests"]),
                ("pip3 install -U 'Flask_Login[async]>=0.6' numpy==1.26.4", &["flask-login", "numpy@1.26.4"]),
                ("python3 -m pip install --user -r requirements.txt httpx", &["httpx"]),
                ("uv add fastapi --group dev", &["fastapi"]),
                ("uv pip install torch", &["torch"]),
                ("uvx ruff@0.6.0 check .", &["ruff@0.6.0"]),
                ("uvx --from httpie http GET x", &["httpie"]),
                ("uv tool run --with rich poethepoet x", &["poethepoet", "rich"]),
                ("pipx install black", &["black"]),
                ("pipx run --spec cowsay==6 cowsay -t hi", &["cowsay@6"]),
                ("poetry add django@^5.0", &["django"]),
            ],
        );
        asks_for(
            Crates,
            &[
                ("cargo add serde --features derive", &["serde"]),
                ("cargo add tokio@1.40.0", &["tokio"]),
                ("cargo install ripgrep@14.1.0", &["ripgrep@14.1.0"]),
                ("cargo +nightly install --version 0.9.1 bacon", &["bacon@0.9.1"]),
            ],
        );
    }

    #[test]
    fn what_is_no_registry_s_package_is_not_asked_about() {
        for command in [
            "npm install",
            "npm ci",
            "npm install ./local-pkg",
            "npm i ../x file:../y",
            "npm i user/repo github:user/repo git+https://github.com/u/r.git",
            "npm i https://x.example.com/a.tgz ./a.tgz",
            "npm i $PKG",
            "npm run install left-pad",
            "npm uninstall left-pad",
            "yarn",
            "yarn install",
            "pnpm install",
            "npx ./script.js",
            "pip install -r requirements.txt",
            "pip install -e .",
            "pip install . ./sub dist/x-1.0-py3-none-any.whl",
            "pip install git+https://github.com/u/r",
            "pip uninstall requests",
            "pip list",
            "uv sync",
            "uv run pytest",
            "cargo build",
            "cargo install --path .",
            "cargo install --git https://github.com/u/r tool",
            "cargo add --path ../core core",
            "git commit -m 'npm install left-pad'",
            "echo npm install left-pad",
            "grep -rn 'pip install requests' docs",
        ] {
            assert_eq!(asked(command), (vec![], false), "{command}");
        }
    }

    #[test]
    fn a_registry_of_one_s_own_is_not_the_public_one() {
        for command in [
            "npm install --registry https://npm.corp.example.com secret-lib",
            "npx --registry=http://localhost:4873 x",
            "pip install --index-url https://pypi.corp.example.com/simple secret-lib",
            "pip install --extra-index-url https://pypi.corp.example.com/simple secret-lib",
            "uv add --index https://pypi.corp.example.com/simple secret-lib",
            "cargo add --registry corp secret-lib",
        ] {
            assert_eq!(asked(command), (vec![], true), "{command}");
        }
    }

    #[test]
    fn a_name_keeps_the_way_it_was_written() {
        let written = |command: &str| wanted(command, shell::Dialect::Posix).packages.remove(0).written;
        assert_eq!(written("pip install Flask_Login"), "Flask_Login");
        assert_eq!(written("npm create vite@latest app"), "vite");
        assert_eq!(written("npm i @types/node@20"), "@types/node");
    }

    #[test]
    fn a_command_of_nothing_but_names_stops_at_a_few() {
        let many: String = (0..5000).map(|i| format!(" p{i}")).collect();
        assert_eq!(wanted(&format!("npm i{many}"), shell::Dialect::Posix).packages.len(), MOST);
    }
}
