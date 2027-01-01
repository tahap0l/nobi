//! What the public registries say about a package an agent wants to install:
//! whether there is one by that name, how old it is, whether this release came
//! out of nowhere, whether it runs a script while installing, and whether it
//! is on the open list of known-malicious packages.
//!
//! Asked only when the user switched the package check on (Settings → Safety),
//! and only for a request that installs something. The registry the command
//! itself would ask gets the package's name (registry.npmjs.org, pypi.org or
//! crates.io), and api.osv.dev gets the names those registries know, with
//! their versions. Nothing about the command, the project or this computer
//! goes along. A command that names a registry of its own is left alone, and so
//! is a project whose settings do (`private`): its packages' names are nobody
//! else's business.
//!
//! What is found is added to the engine's findings and can only raise the
//! level. When nobody answers in time the card says so and the request is
//! scored as it always was: the check never holds a request up for longer
//! than `TOTAL`.

use std::collections::HashMap;
use std::path::Path;
use std::sync::{LazyLock, Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::de::DeserializeOwned;
use serde::Deserialize;
use serde_json::{json, Value};

use crate::far::Here;
use crate::i18n::{both, count, is_tr, pick, say, told, Both};
use crate::risk::packages::{Registry, Wanted};
use crate::risk::{self, Finding, Level};

/// All the time the check gets, before the card comes up.
const TOTAL: Duration = Duration::from_millis(3000);
/// Packages looked up for one request; the card says when there were more.
const MOST: usize = 8;
/// The longest answer read, unpacked. Only packages with thousands of releases
/// have more to say, and those are neither new nor obscure.
const LONGEST: usize = 6 << 20;
/// An answer is used again for this long: an agent that retries, or installs
/// the same package next door, does not ask twice.
const FRESH: Duration = Duration::from_secs(600);

const HOUR: i64 = 3_600_000;
const DAY: i64 = 24 * HOUR;
/// A name younger than this is brand new. Malicious packages are mostly found
/// and taken down within days.
const NEW_NAME: i64 = 30 * DAY;
/// A name that looks like a well-known one is suspicious up to this age.
const YOUNG_NAME: i64 = 365 * DAY;
/// A release after a silence this long, and still this fresh, is what a
/// hijacked account looks like. A project that releases every day is not.
const SILENCE: i64 = 180 * DAY;
const SUDDEN: i64 = 3 * DAY;
/// How long a release counts as fresh enough to mention.
const FRESH_RELEASE: i64 = DAY;

/// Where the questions go; tests answer them on this computer.
struct Hosts {
    npm: String,
    pypi: String,
    crates: String,
    osv: String,
}

impl Hosts {
    fn public() -> Self {
        Self {
            npm: "https://registry.npmjs.org".into(),
            pypi: "https://pypi.org".into(),
            crates: "https://crates.io".into(),
            osv: "https://api.osv.dev".into(),
        }
    }
}

/// What a registry knows about one package. Times are in ms since 1970.
#[derive(Debug, Clone, Default, PartialEq)]
struct Facts {
    /// There is such a package, in the version asked for.
    found: bool,
    /// There is such a package, but not in the version asked for.
    other_versions: bool,
    /// What would be installed.
    version: Option<String>,
    /// The name's first release; None when its history is too long to read.
    born: Option<i64>,
    /// When that version came out, and the one before it.
    released: Option<i64>,
    before: Option<i64>,
    /// What runs while it installs: `postinstall`, `setup.py`.
    script: Option<String>,
    deprecated: bool,
    /// The registry took the package down and left a note in its place.
    held: bool,
    /// Its entries on the list of known-malicious packages.
    malware: Vec<String>,
}

/// The findings for the packages a request installs; empty for any other.
pub async fn look(tool: &str, input: &Value, cwd: &Here) -> Vec<Finding> {
    let Some(wants) = risk::packages_of(tool, input) else { return Vec::new() };
    if wants.packages.is_empty() && !wants.elsewhere {
        return Vec::new();
    }
    let home = crate::sys::home();
    let mut elsewhere = wants.elsewhere;
    let mut packages: Vec<Wanted> = Vec::new();
    for w in wants.packages {
        if private(&w, Path::new(cwd), &home) {
            elsewhere = true;
        } else if !(w.own_copy && installed(&w.name, Path::new(cwd))) {
            packages.push(w);
        }
    }
    let left_out = packages.len().saturating_sub(MOST);
    packages.truncate(MOST);
    let known = ask(&Hosts::public(), &packages, TOTAL).await;
    say(&packages, &known, left_out, elsewhere, crate::audit::now_ms() as i64)
}

// ── What this computer says ───────────────────────────────────────────────────

/// Whether the project, or a folder above it, has the program `npx` would run.
fn installed(name: &str, cwd: &Path) -> bool {
    let bin = name.rsplit('/').next().unwrap_or(name);
    cwd.ancestors().take(16).any(|dir| {
        let modules = dir.join("node_modules");
        ["", ".cmd", ".exe"].iter().any(|ext| modules.join(".bin").join(format!("{bin}{ext}")).exists())
            || modules.join(name).join("package.json").exists()
    })
}

/// Whether the package comes from a registry of the user's own, as the
/// settings of whoever installs it say: npm's and pnpm's .npmrc, Yarn's, Bun's,
/// pip's, uv's, Poetry's, Pipenv's and Cargo's. Then nobody else is told its name.
fn private(w: &Wanted, cwd: &Path, home: &Path) -> bool {
    let read = |path: std::path::PathBuf| {
        let small = std::fs::metadata(&path).is_ok_and(|m| m.is_file() && m.len() <= 64 * 1024);
        small.then(|| std::fs::read_to_string(&path).ok()).flatten().unwrap_or_default()
    };
    // From the project upwards, and the user's own.
    let says = |name: &str, away: &dyn Fn(&str) -> bool| {
        cwd.ancestors().take(16).chain([home]).any(|folder| away(&read(folder.join(name))))
    };
    match w.registry {
        Registry::Npm => {
            says(".npmrc", &|text| npmrc_points_away(text, &w.name))
                || [".yarnrc.yml", ".yarnrc", "bunfig.toml"]
                    .iter()
                    .any(|name| says(name, &|text| npm_away(text, &w.name)))
        }
        Registry::PyPi
            if ["uv.toml", ".config/uv/uv.toml", "pyproject.toml", "Pipfile"]
                .iter()
                .any(|name| says(name, &pypi_away)) =>
        {
            true
        }
        Registry::PyPi => {
            let mut files = vec![
                home.join(".pip/pip.conf"),
                home.join(".config/pip/pip.conf"),
                home.join("Library/Application Support/pip/pip.conf"),
                home.join("pip/pip.ini"),
            ];
            files.extend(std::env::var_os("APPDATA").map(|d| Path::new(&d).join("pip").join("pip.ini")));
            files.into_iter().map(read).any(|text| setting(&text, "index-url").is_some_and(|v| !v.contains("pypi.org")))
        }
        Registry::Crates => [".cargo/config.toml", ".cargo/config"].iter().any(|name| says(name, &crates_away)),
    }
}

/// A line of a settings file: the section it stands in, whether it stands
/// at the margin, what it sets and to what.
struct Set<'a> {
    section: &'a str,
    outmost: bool,
    key: &'a str,
    value: &'a str,
}

/// The lines of a TOML file, of Yarn's YAML and of its older file (`key "value"`).
fn sets(text: &str) -> impl Iterator<Item = Set<'_>> {
    let mut section = "";
    text.lines().filter_map(move |line| {
        let bare = line.trim();
        if bare.starts_with('[') {
            section = bare.trim_matches(['[', ']', ' ']);
            return None;
        }
        // "@scope:registry" has a colon of its own.
        let (key, value) = match bare.strip_prefix('"').and_then(|rest| rest.split_once('"')) {
            Some((key, rest)) => (key, rest),
            None => bare.split_at(bare.find([' ', '=', ':'])?),
        };
        let value = value.trim_start_matches([' ', '=', ':']);
        (!bare.starts_with('#')).then_some(Set { section, outmost: !line.starts_with([' ', '\t']), key, value })
    })
}

/// Whether it is an address, and none of `public`.
fn elsewhere(value: &str, public: &[&str]) -> bool {
    value.contains("://") && !public.iter().any(|host| value.contains(host))
}

/// Yarn's and Bun's: a registry for every package, or for this one's scope.
fn npm_away(text: &str, name: &str) -> bool {
    let scope = name.strip_prefix('@').and_then(|rest| rest.split_once('/')).map(|(scope, _)| scope);
    let own = |set: &Set| {
        let key = set.key.trim_start_matches('@');
        match scope {
            // Yarn's stands below the scope's name: whose it is needn't be told apart.
            Some(scope) if !set.outmost => key == "npmRegistryServer" || key == scope,
            Some(scope) => key == scope || key.strip_suffix(":registry") == Some(scope),
            None => false,
        }
    };
    let all = |set: &Set| set.outmost && matches!(set.key, "registry" | "npmRegistryServer");
    sets(text)
        .any(|set| (all(&set) || own(&set)) && elsewhere(set.value, &["registry.npmjs.org", "registry.yarnpkg.com"]))
}

/// uv's, Poetry's, PDM's and Pipenv's: any index beside PyPI may be the one that has it.
fn pypi_away(text: &str) -> bool {
    let places = |section: &str| ["index", "source"].contains(&section.rsplit('.').next().unwrap_or_default().trim());
    let mut sets = sets(text);
    sets.any(|set| {
        let says = matches!(set.key, "index-url" | "extra-index-url" | "default-index")
            || set.key == "url" && places(set.section);
        says && elsewhere(set.value, &["pypi.org", "files.pythonhosted.org"])
    })
}

/// Cargo's: another registry in the place of crates.io, or before it.
fn crates_away(text: &str) -> bool {
    sets(text).any(|set| match (set.section, set.key) {
        ("source.crates-io", "replace-with") => true,
        ("registry", "default") => !set.value.contains("crates-io"),
        _ => false,
    })
}

/// `registry=` for every package, or `@scope:registry=` for this one's scope,
/// set to anything but npm's own.
fn npmrc_points_away(text: &str, name: &str) -> bool {
    let scoped = name.split_once('/').map(|(scope, _)| format!("{scope}:registry"));
    let value = scoped.and_then(|key| setting(text, &key)).or_else(|| setting(text, "registry"));
    value.is_some_and(|v| !v.contains("registry.npmjs.org"))
}

/// The value of `key = value` in an ini file.
fn setting<'a>(text: &'a str, key: &str) -> Option<&'a str> {
    text.lines()
        .filter_map(|line| line.split_once('='))
        .find(|(k, _)| k.trim().eq_ignore_ascii_case(key))
        .map(|(_, v)| v.trim().trim_matches(['"', '\'']))
}

// ── What the registries say ───────────────────────────────────────────────────

type Key = (Registry, String, Option<String>);

/// Answers given a moment ago, so the next request about them is not asked again.
static ANSWERS: LazyLock<Mutex<HashMap<Key, (Instant, Facts)>>> = LazyLock::new(Mutex::default);

fn key(w: &Wanted) -> Key {
    (w.registry, w.name.clone(), w.version.clone())
}

fn answered(w: &Wanted) -> Option<Facts> {
    let answers = ANSWERS.lock().unwrap_or_else(PoisonError::into_inner);
    answers.get(&key(w)).filter(|(at, _)| at.elapsed() < FRESH).map(|(_, facts)| facts.clone())
}

fn keep(w: &Wanted, facts: &Facts) {
    let mut answers = ANSWERS.lock().unwrap_or_else(PoisonError::into_inner);
    if answers.len() >= 256 {
        answers.clear();
    }
    answers.insert(key(w), (Instant::now(), facts.clone()));
}

fn client() -> Option<reqwest::Client> {
    static CLIENT: LazyLock<Option<reqwest::Client>> = LazyLock::new(|| {
        reqwest::Client::builder()
            .timeout(TOTAL)
            .redirect(reqwest::redirect::Policy::none())
            // crates.io asks for a way to reach whoever sends the requests.
            .user_agent("Nobi (https://github.com/tahap0l/nobi)")
            .build()
            .ok()
    });
    CLIENT.clone()
}

/// What was found out about a request's packages.
struct Known {
    /// One per package, in their order; None for one nobody answered about.
    facts: Vec<Option<Facts>>,
    /// The list of malicious packages answered, or had nothing to be asked.
    listed: bool,
}

/// What is known about each of `packages`, within `limit`.
async fn ask(hosts: &Hosts, packages: &[Wanted], limit: Duration) -> Known {
    let mut known: Vec<Option<Facts>> = packages.iter().map(answered).collect();
    let Some(client) = client() else { return Known { facts: known, listed: false } };
    let started = Instant::now();
    let mut asking = tokio::task::JoinSet::new();
    for (i, w) in packages.iter().enumerate().filter(|(i, _)| known[*i].is_none()) {
        let (client, w) = (client.clone(), w.clone());
        let base = match w.registry {
            Registry::Npm => hosts.npm.clone(),
            Registry::PyPi => hosts.pypi.clone(),
            Registry::Crates => hosts.crates.clone(),
        };
        asking.spawn(async move {
            let facts = match w.registry {
                Registry::Npm => npm(&client, &base, &w).await,
                Registry::PyPi => pypi(&client, &base, &w).await,
                Registry::Crates => crates(&client, &base, &w).await,
            };
            (i, facts)
        });
    }
    let mut fresh = Vec::new();
    while let Ok(Some(done)) = tokio::time::timeout(limit.saturating_sub(started.elapsed()), asking.join_next()).await {
        if let Ok((i, Some(facts))) = done {
            known[i] = Some(facts);
            fresh.push(i);
        }
    }
    asking.abort_all();

    // The list of malicious packages hears only of names the public registry
    // has: one it doesn't may be a name from inside a company.
    let about: Vec<usize> = fresh.iter().copied().filter(|i| known[*i].as_ref().is_some_and(|f| f.found)).collect();
    let listed = async {
        if about.is_empty() {
            return Some(Vec::new());
        }
        let wanted: Vec<(&Wanted, &Facts)> =
            about.iter().filter_map(|i| Some((&packages[*i], known[*i].as_ref()?))).collect();
        malware(&client, &hosts.osv, &wanted).await
    };
    let listed = tokio::time::timeout(limit.saturating_sub(started.elapsed()), listed).await.ok().flatten();
    for (i, ids) in about.iter().zip(listed.iter().flatten()) {
        if let Some(facts) = known[*i].as_mut() {
            facts.malware = ids.clone();
        }
    }
    // Only a whole answer is kept: without the list, the next request asks again.
    for i in fresh {
        if let Some(facts) = known[i].as_ref().filter(|f| listed.is_some() || !f.found) {
            keep(&packages[i], facts);
        }
    }
    Known { facts: known, listed: listed.is_some() }
}

/// One answer from a registry.
enum Got<T> {
    Answer(T),
    /// 404: it has no such thing.
    Nothing,
    /// Longer than `LONGEST`.
    TooLong,
    /// No answer, or none that makes sense.
    Trouble,
}

async fn get<T: DeserializeOwned>(client: &reqwest::Client, url: String) -> Got<T> {
    let Ok(mut response) = client.get(url).header("Accept", "application/json").send().await else {
        return Got::Trouble;
    };
    if response.status() == reqwest::StatusCode::NOT_FOUND {
        return Got::Nothing;
    }
    if !response.status().is_success() {
        return Got::Trouble;
    }
    let mut body = Vec::new();
    loop {
        match response.chunk().await {
            Ok(Some(chunk)) if body.len() + chunk.len() <= LONGEST => body.extend_from_slice(&chunk),
            Ok(Some(_)) => return Got::TooLong,
            Ok(None) => break,
            Err(_) => return Got::Trouble,
        }
    }
    serde_json::from_slice(&body).map_or(Got::Trouble, Got::Answer)
}

#[derive(Deserialize)]
struct NpmManifest {
    version: String,
    #[serde(default)]
    scripts: HashMap<String, Value>,
    #[serde(default)]
    gypfile: bool,
    #[serde(default)]
    deprecated: Value,
    #[serde(default)]
    dist: NpmDist,
}

#[derive(Deserialize, Default)]
struct NpmDist {
    #[serde(default)]
    tarball: String,
}

/// Every release's date, by version, with `created` and `modified` among them
/// (and an object under `unpublished` once the package is gone).
#[derive(Deserialize)]
struct NpmHistory {
    #[serde(default)]
    time: HashMap<String, Value>,
}

async fn npm(client: &reqwest::Client, base: &str, w: &Wanted) -> Option<Facts> {
    let path = w.name.replacen('/', "%2F", 1);
    let wanted = w.version.as_deref().unwrap_or("latest");
    let (manifest, history) = tokio::join!(
        get::<NpmManifest>(client, format!("{base}/{path}/{wanted}")),
        get::<NpmHistory>(client, format!("{base}/{path}")),
    );
    let manifest = match manifest {
        Got::Answer(m) => m,
        Got::Nothing => {
            let left = matches!(&history, Got::TooLong)
                || matches!(&history, Got::Answer(h) if !h.time.contains_key("unpublished"));
            return Some(Facts { other_versions: left, ..Facts::default() });
        }
        _ => return None,
    };
    let mut facts = Facts {
        found: true,
        deprecated: manifest.deprecated.as_str().is_some_and(|m| !m.is_empty()),
        held: manifest.version.ends_with("-security"),
        script: ["preinstall", "install", "postinstall"]
            .into_iter()
            .find(|s| manifest.scripts.contains_key(*s))
            .or(manifest.gypfile.then_some("install"))
            .map(str::to_string),
        ..Facts::default()
    };
    match history {
        Got::Answer(h) => {
            let at = |v: &Value| v.as_str().and_then(iso_ms);
            facts.born = h.time.get("created").and_then(at);
            facts.released = h.time.get(&manifest.version).and_then(at);
            let others = h.time.iter().filter(|(v, _)| {
                !matches!(v.as_str(), "created" | "modified" | "unpublished") && **v != manifest.version
            });
            facts.before = facts.released.and_then(|r| others.filter_map(|(_, t)| at(t)).filter(|t| *t <= r).max());
        }
        // A history too long to read: the release's own archive says when.
        _ if manifest.dist.tarball.starts_with(&format!("{base}/")) => {
            let head = client.head(&manifest.dist.tarball).send().await.ok();
            let header = head.as_ref().and_then(|r| r.headers().get("last-modified")).and_then(|v| v.to_str().ok());
            facts.released = header.and_then(http_ms);
        }
        _ => {}
    }
    facts.version = Some(manifest.version);
    Some(facts)
}

#[derive(Deserialize)]
struct PyProject {
    info: PyInfo,
    #[serde(default)]
    releases: HashMap<String, Vec<PyFile>>,
}

#[derive(Deserialize)]
struct PyInfo {
    #[serde(default)]
    version: String,
}

#[derive(Deserialize)]
struct PyFile {
    #[serde(default)]
    upload_time_iso_8601: String,
    #[serde(default)]
    packagetype: String,
}

async fn pypi(client: &reqwest::Client, base: &str, w: &Wanted) -> Option<Facts> {
    let project = match get::<PyProject>(client, format!("{base}/pypi/{}/json", w.name)).await {
        Got::Answer(p) => p,
        Got::Nothing => return Some(Facts::default()),
        Got::TooLong => return Some(Facts { found: true, ..Facts::default() }),
        Got::Trouble => return None,
    };
    let version = w.version.clone().unwrap_or(project.info.version);
    let first = |files: &Vec<PyFile>| files.iter().filter_map(|f| iso_ms(&f.upload_time_iso_8601)).min();
    let files = match project.releases.get(&version) {
        Some(files) if !files.is_empty() => files,
        // A project with no file to install has nothing to say either.
        _ => return Some(Facts { other_versions: !project.releases.is_empty(), ..Facts::default() }),
    };
    let released = first(files);
    let others = project.releases.iter().filter(|(v, _)| **v != version).filter_map(|(_, f)| first(f));
    Some(Facts {
        found: true,
        born: project.releases.values().filter_map(first).min(),
        released,
        before: released.and_then(|r| others.filter(|t| *t <= r).max()),
        // Only source: pip runs its setup.py, or its build, to install it.
        script: files.iter().all(|f| f.packagetype != "bdist_wheel").then(|| "setup.py".to_string()),
        version: Some(version),
        ..Facts::default()
    })
}

#[derive(Deserialize)]
struct CrateAnswer {
    #[serde(rename = "crate")]
    about: CrateAbout,
}

#[derive(Deserialize)]
struct CrateAbout {
    created_at: String,
}

#[derive(Deserialize)]
struct CrateVersions {
    versions: Vec<CrateVersion>,
}

#[derive(Deserialize)]
struct CrateOne {
    version: CrateVersion,
}

#[derive(Deserialize)]
struct CrateVersion {
    num: String,
    created_at: String,
}

async fn crates(client: &reqwest::Client, base: &str, w: &Wanted) -> Option<Facts> {
    let url = format!("{base}/api/v1/crates/{}", w.name);
    let about = match get::<CrateAnswer>(client, format!("{url}?include=")).await {
        Got::Answer(a) => a.about,
        Got::Nothing => return Some(Facts::default()),
        _ => return None,
    };
    let (this, before) = if let Some(version) = &w.version {
        match get::<CrateOne>(client, format!("{url}/{version}")).await {
            Got::Answer(v) => (Some(v.version), None),
            Got::Nothing => return Some(Facts { other_versions: true, ..Facts::default() }),
            _ => (None, None),
        }
    } else {
        match get::<CrateVersions>(client, format!("{url}/versions?per_page=2&sort=date")).await {
            Got::Answer(v) => {
                let mut newest = v.versions.into_iter();
                (newest.next(), newest.next())
            }
            _ => (None, None),
        }
    };
    Some(Facts {
        found: true,
        born: iso_ms(&about.created_at),
        released: this.as_ref().and_then(|v| iso_ms(&v.created_at)),
        before: before.and_then(|v| iso_ms(&v.created_at)),
        version: this.map(|v| v.num),
        ..Facts::default()
    })
}

/// The ids under which OSV, the open vulnerability database, lists each of
/// `wanted` as malicious (`MAL-…`): one list per package, in order.
async fn malware(client: &reqwest::Client, base: &str, wanted: &[(&Wanted, &Facts)]) -> Option<Vec<Vec<String>>> {
    #[derive(Deserialize)]
    struct Batch {
        results: Vec<Entry>,
    }
    #[derive(Deserialize)]
    struct Entry {
        #[serde(default)]
        vulns: Vec<Id>,
    }
    #[derive(Deserialize)]
    struct Id {
        id: String,
    }
    let queries: Vec<Value> = wanted
        .iter()
        .map(|(w, facts)| {
            let ecosystem = match w.registry {
                Registry::Npm => "npm",
                Registry::PyPi => "PyPI",
                Registry::Crates => "crates.io",
            };
            let mut query = json!({ "package": { "name": w.name, "ecosystem": ecosystem } });
            if let Some(version) = &facts.version {
                query["version"] = json!(version);
            }
            query
        })
        .collect();
    let response = client.post(format!("{base}/v1/querybatch")).json(&json!({ "queries": queries })).send().await;
    let batch: Batch = response.ok()?.error_for_status().ok()?.json().await.ok()?;
    let ids = |e: Entry| e.vulns.into_iter().map(|v| v.id).filter(|id| id.starts_with("MAL-")).collect();
    (batch.results.len() == wanted.len()).then(|| batch.results.into_iter().map(ids).collect())
}

// ── Dates ─────────────────────────────────────────────────────────────────────

/// ms since 1970 of a day and a time of day, UTC (Howard Hinnant's
/// days-from-civil).
fn utc_ms(year: i64, month: i64, day: i64, seconds: i64) -> Option<i64> {
    if !(1970..=9999).contains(&year) || !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    let y = if month <= 2 { year - 1 } else { year };
    let era = y.div_euclid(400);
    let of_era = y - era * 400;
    let of_year = (153 * ((month + 9) % 12) + 2) / 5 + day - 1;
    let days = era * 146_097 + of_era * 365 + of_era / 4 - of_era / 100 + of_year - 719_468;
    Some((days * 86_400 + seconds) * 1000)
}

/// `14:14:02` as seconds.
fn clock(text: &str) -> Option<i64> {
    let mut parts = text.split(':').map(|p| p.parse::<i64>().ok());
    let (h, m, s) = (parts.next()??, parts.next()??, parts.next()??);
    ((0..24).contains(&h) && (0..60).contains(&m) && (0..=60).contains(&s)).then_some(h * 3600 + m * 60 + s)
}

/// `2026-06-17T14:14:02.123Z`, the way every registry writes it.
fn iso_ms(text: &str) -> Option<i64> {
    let (date, time) = text.split_once('T')?;
    let mut parts = date.split('-').map(|p| p.parse::<i64>().ok());
    let (y, m, d) = (parts.next()??, parts.next()??, parts.next()??);
    utc_ms(y, m, d, clock(time.get(..8)?)?)
}

/// `Wed, 17 Jun 2026 14:14:02 GMT`, an HTTP header's date.
fn http_ms(text: &str) -> Option<i64> {
    const MONTHS: [&str; 12] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let mut parts = text.split_whitespace().skip(1);
    let day = parts.next()?.parse().ok()?;
    let month = parts.next().and_then(|m| MONTHS.iter().position(|n| *n == m))? as i64 + 1;
    let year = parts.next()?.parse().ok()?;
    utc_ms(year, month, day, clock(parts.next()?)?)
}

/// A length of time in words: "5 hours" / "5 saat". It goes into "… ago",
/// "for …" and "after …": a language that bends it there has that form.
fn span(ms: i64) -> String {
    let of = |unit: i64| (ms / unit).max(1) as u64;
    match ms.max(0) {
        t if t < 2 * DAY => count(of(HOUR), "{n} hour", "{n} hours", "{n} saat"),
        t if t < 60 * DAY => count(of(DAY), "{n} day", "{n} days", "{n} gün"),
        t if t < 730 * DAY => count(of(30 * DAY), "{n} month", "{n} months", "{n} ay"),
        _ => count(of(365 * DAY), "{n} year", "{n} years", "{n} yıl"),
    }
}

// ── A name that looks like another ────────────────────────────────────────────

/// Names people mean when they mistype one: widely used, long enough that one
/// letter is a slip, and favourites of those who register the slips.
fn well_known(registry: Registry) -> &'static [&'static str] {
    match registry {
        Registry::Npm => &[
            "express",
            "react",
            "react-dom",
            "react-native",
            "react-router",
            "react-router-dom",
            "react-query",
            "react-hook-form",
            "redux",
            "lodash",
            "axios",
            "chalk",
            "commander",
            "typescript",
            "eslint",
            "prettier",
            "webpack",
            "rollup",
            "esbuild",
            "vitest",
            "jest",
            "mocha",
            "moment",
            "dayjs",
            "date-fns",
            "dotenv",
            "cross-env",
            "nodemon",
            "mongoose",
            "mongodb",
            "mysql",
            "mysql2",
            "sequelize",
            "prisma",
            "typeorm",
            "knex",
            "socket.io",
            "jsonwebtoken",
            "bcrypt",
            "bcryptjs",
            "body-parser",
            "cookie-parser",
            "passport",
            "nodemailer",
            "puppeteer",
            "playwright",
            "cheerio",
            "electron",
            "discord.js",
            "tailwindcss",
            "postcss",
            "autoprefixer",
            "styled-components",
            "framer-motion",
            "graphql",
            "apollo-server",
            "firebase",
            "firebase-admin",
            "stripe",
            "openai",
            "langchain",
            "underscore",
            "bluebird",
            "request",
            "node-fetch",
            "cross-fetch",
            "uuid",
            "nanoid",
            "inquirer",
            "yargs",
            "minimist",
            "rimraf",
            "colors",
            "winston",
            "fastify",
            "hono",
            "next-auth",
            "nuxt",
            "svelte",
            "angular",
            "jquery",
            "bootstrap",
            "three",
            "web3",
            "ethers",
            "create-react-app",
            "create-next-app",
            "create-vite",
            "serve",
            "http-server",
            "pnpm",
            "turbo",
        ],
        Registry::PyPi => &[
            "requests",
            "urllib3",
            "numpy",
            "pandas",
            "scipy",
            "matplotlib",
            "seaborn",
            "scikit-learn",
            "tensorflow",
            "torch",
            "torchvision",
            "transformers",
            "django",
            "djangorestframework",
            "flask",
            "fastapi",
            "uvicorn",
            "gunicorn",
            "pydantic",
            "sqlalchemy",
            "psycopg2",
            "psycopg2-binary",
            "pymongo",
            "redis",
            "celery",
            "boto3",
            "botocore",
            "awscli",
            "cryptography",
            "pycryptodome",
            "paramiko",
            "pillow",
            "opencv-python",
            "beautifulsoup4",
            "selenium",
            "playwright",
            "scrapy",
            "pytest",
            "setuptools",
            "virtualenv",
            "poetry",
            "black",
            "mypy",
            "pylint",
            "httpx",
            "aiohttp",
            "websockets",
            "colorama",
            "click",
            "typer",
            "tqdm",
            "pyyaml",
            "python-dateutil",
            "python-dotenv",
            "openai",
            "anthropic",
            "langchain",
            "streamlit",
            "gradio",
            "jupyter",
            "notebook",
            "ipython",
            "discord.py",
            "telethon",
            "web3",
            "pyinstaller",
        ],
        Registry::Crates => &[
            "serde",
            "serde_json",
            "tokio",
            "reqwest",
            "clap",
            "anyhow",
            "thiserror",
            "tracing",
            "tracing-subscriber",
            "hyper",
            "axum",
            "actix-web",
            "rocket",
            "diesel",
            "sqlx",
            "futures",
            "async-trait",
            "regex",
            "chrono",
            "rayon",
            "crossbeam",
            "parking_lot",
            "itertools",
            "lazy_static",
            "once_cell",
            "bytes",
            "tempfile",
            "walkdir",
            "indexmap",
            "hashbrown",
            "syn",
            "quote",
            "proc-macro2",
            "libc",
            "rustls",
            "openssl",
            "ripgrep",
            "cargo-edit",
            "cargo-watch",
            "wasm-bindgen",
            "tauri",
        ],
    }
}

/// The well-known package a name could be taken for: one letter off, two
/// swapped, or the same letters with other separators.
fn looks_like(registry: Registry, name: &str) -> Option<&'static str> {
    let known = well_known(registry);
    let bare = |s: &str| s.to_ascii_lowercase().replace(['-', '_', '.'], "");
    let (lower, plain) = (name.to_ascii_lowercase(), bare(name));
    if known.iter().any(|k| *k == lower) {
        return None;
    }
    known.iter().copied().find(|k| bare(k) == plain || k.len() >= 5 && one_slip(&lower, k))
}

/// One letter changed, added or left out, or two neighbours swapped.
fn one_slip(a: &str, b: &str) -> bool {
    let (a, b): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    let same = a.iter().zip(&b).take_while(|(x, y)| x == y).count();
    let (x, y) = (&a[same..], &b[same..]);
    match a.len() as i64 - b.len() as i64 {
        0 => !x.is_empty() && (x[1..] == y[1..] || x.len() > 1 && x[0] == y[1] && x[1] == y[0] && x[2..] == y[2..]),
        1 => x[1..] == *y,
        -1 => *x == y[1..],
        _ => false,
    }
}

// ── What the card says ────────────────────────────────────────────────────────

const CATEGORY: &str = "package_check";

fn finding(level: Level, label: Both, detail: String, mark: &str) -> Finding {
    Finding { category: CATEGORY, level, label: told(label), detail, excerpt: mark.to_string() }
}

/// What the card says about the packages, worst first within a package.
fn say(packages: &[Wanted], known: &Known, left_out: usize, elsewhere: bool, now: i64) -> Vec<Finding> {
    let mut out = Vec::new();
    let mut fine = Vec::new();
    let mut unanswered = Vec::new();
    for (w, facts) in packages.iter().zip(&known.facts) {
        match facts {
            None => unanswered.push(w.name.as_str()),
            Some(facts) => match worry(w, facts, now) {
                Some(found) => out.push(found),
                None => fine.push((w, facts)),
            },
        }
    }
    const CHECKED: Both = both("Package check", "Paket denetimi");
    // A few are worth a line each. Of many, only those with something to say.
    let brief = fine.len() > 3;
    let mut quiet = 0u64;
    for (w, facts) in &fine {
        let (line, remarkable) = passport(w, facts, now);
        if brief && !remarkable {
            quiet += 1;
        } else {
            out.push(finding(Level::Low, CHECKED, line, ""));
        }
    }
    if quiet > 0 {
        let line = count(
            quiet,
            "{n} more checked, nothing stands out",
            "{n} more checked, nothing stands out",
            "{n} paket daha denetlendi, dikkat çeken bir şey yok",
        );
        out.push(finding(Level::Low, CHECKED, line, ""));
    }
    let mut unchecked = Vec::new();
    if !unanswered.is_empty() {
        unchecked.push(say!("{what} (no answer)", "{what} (yanıt yok)", what = unanswered.join(", ")));
    }
    if !known.listed {
        let list = pick("the list of known malicious packages", "bilinen zararlı paketler listesi");
        unchecked.push(say!("{what} (no answer)", "{what} (yanıt yok)", what = list));
    }
    if left_out > 0 {
        unchecked.push(count(left_out as u64, "{n} more package", "{n} more packages", "{n} paket daha"));
    }
    if elsewhere {
        unchecked.push(pick("comes from a registry of your own", "kendi kayıt sunucundan geliyor").to_string());
    }
    if !unchecked.is_empty() {
        out.push(finding(Level::Low, both("Not checked", "Denetlenmedi"), unchecked.join("; "), ""));
    }
    out
}

fn registry_name(registry: Registry) -> &'static str {
    match registry {
        Registry::Npm => "npm",
        Registry::PyPi => "PyPI",
        Registry::Crates => "crates.io",
    }
}

/// `name`, or `name 1.2.3`.
fn named(w: &Wanted, facts: &Facts) -> String {
    match &facts.version {
        Some(v) => format!("{} {v}", w.name),
        None => w.name.clone(),
    }
}

/// The worst thing there is to say about a package, if there is one.
fn worry(w: &Wanted, f: &Facts, now: i64) -> Option<Finding> {
    let name = named(w, f);
    let since = |t: i64| span(now - t);
    if !f.malware.is_empty() {
        let label = both("Known malicious package", "Bilinen kötü amaçlı paket");
        return Some(finding(Level::Critical, label, format!("{name} ({})", f.malware.join(", ")), &w.written));
    }
    if f.held {
        let label =
            both("Taken down by the registry for security", "Kayıt sunucusu bu paketi güvenlik nedeniyle kaldırmış");
        return Some(finding(Level::High, label, w.name.clone(), &w.written));
    }
    if !f.found {
        let registry = registry_name(w.registry);
        if f.other_versions {
            let label = both("No such version of this package", "Paketin böyle bir sürümü yok");
            let version = w.version.as_deref().unwrap_or("latest");
            return Some(finding(Level::Medium, label, format!("{} {version} ({registry})", w.name), &w.written));
        }
        let label = both("No such package in the public registry", "Herkese açık kayıtta böyle bir paket yok");
        let detail = say!(
            "{name} ({registry}) · the agent may have made it up, or it is private",
            "{name} ({registry}) · ajan adı uydurmuş olabilir ya da paket özeldir",
            name = w.name,
            registry = registry
        );
        return Some(finding(Level::Medium, label, detail, &w.written));
    }
    if let Some(born) = f.born {
        let age = now - born;
        if let Some(known) = looks_like(w.registry, &w.name).filter(|_| age < YOUNG_NAME) {
            let label = both("Its name looks like a well-known package's", "Adı çok bilinen bir pakete benziyor");
            let detail = say!(
                "{name}, not {known} · first published {age} ago",
                "{name}, {known} değil · ilk sürümü {age} önce çıktı",
                name = name,
                known = known,
                age = since(born)
            );
            return Some(finding(Level::High, label, detail, &w.written));
        }
        if age < NEW_NAME {
            let label = both("Brand-new package", "Çok yeni paket");
            let detail = say!(
                "{name} · first published {age} ago",
                "{name} · ilk sürümü {age} önce çıktı",
                name = name,
                age = since(born)
            );
            return Some(finding(Level::High, label, detail, &w.written));
        }
    }
    if let (Some(released), Some(before)) = (f.released, f.before) {
        if now - released < SUDDEN && released - before >= SILENCE {
            let label = both("New release after a long silence", "Uzun sessizlikten sonra yeni sürüm");
            let detail = say!(
                "{name} · out {fresh} ago, after {quiet} of none; a hijacked account looks like this too",
                "{name} · {quiet} aradan sonra {fresh} önce çıktı; ele geçirilmiş bir hesap da böyle görünür",
                name = name,
                fresh = since(released),
                quiet = span(released - before)
            );
            return Some(finding(Level::High, label, detail, &w.written));
        }
    }
    None
}

/// One line about a package with nothing wrong, and whether it says something
/// worth reading: `express 5.1.0 · on npm for 15 years · no install script`.
fn passport(w: &Wanted, f: &Facts, now: i64) -> (String, bool) {
    let mut parts = vec![named(w, f)];
    let mut remarkable = false;
    let registry = registry_name(w.registry);
    parts.push(match f.born {
        Some(born) => {
            let age = span(now - born);
            let age = if is_tr() { for_so_long(&age) } else { age };
            say!("on {registry} for {age}", "{age} {registry} kaydında", registry = registry, age = age)
        }
        None => say!("a long history on {registry}", "{registry} kaydında uzun geçmişi var", registry = registry),
    });
    if let Some(released) = f.released.filter(|r| now - r < FRESH_RELEASE) {
        remarkable = true;
        parts.push(say!(
            "this release came out {fresh} ago",
            "bu sürüm {fresh} önce çıktı",
            fresh = span(now - released)
        ));
    }
    if let Some(script) = &f.script {
        remarkable = true;
        parts.push(say!(
            "runs a script while installing ({script})",
            "kurulurken betik çalıştırıyor ({script})",
            script = script
        ));
    } else if w.registry != Registry::Crates {
        parts.push(pick("no install script", "kurulum betiği yok").to_string());
    }
    if f.deprecated {
        remarkable = true;
        parts.push(pick("deprecated", "artık desteklenmiyor").to_string());
    }
    (parts.join(" · "), remarkable)
}

/// "15 yıl" → "15 yıldır": for how long, with the unit's own vowel.
fn for_so_long(age: &str) -> String {
    let suffix = match age.rsplit(' ').next() {
        Some("saat") => "tir",
        Some("gün") => "dür",
        _ => "dır",
    };
    format!("{age}{suffix}")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::future::Future;
    use std::sync::Arc;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    const NOW: i64 = 1_790_000_000_000;

    fn wants(registry: Registry, name: &str) -> Wanted {
        Wanted { registry, name: name.into(), written: name.into(), version: None, own_copy: false }
    }

    fn known(facts: Vec<Option<Facts>>) -> Known {
        Known { facts, listed: true }
    }

    fn facts(born: i64) -> Facts {
        Facts { found: true, version: Some("1.0.0".into()), born: Some(NOW - born), ..Facts::default() }
    }

    /// What the card would say about one npm package.
    fn said(name: &str, f: Facts) -> (Level, String) {
        let found = say(&[wants(Registry::Npm, name)], &known(vec![Some(f)]), 0, false, NOW);
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(!found[0].detail.is_empty());
        (found[0].level, found[0].label.to_string())
    }

    #[test]
    fn dates_are_read_the_way_registries_write_them() {
        assert_eq!(iso_ms("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(iso_ms("2026-06-17T14:14:02.123Z"), http_ms("Wed, 17 Jun 2026 14:14:02 GMT"));
        assert_eq!(iso_ms("2024-02-29T00:00:00Z").unwrap() + DAY, iso_ms("2024-03-01T00:00:00Z").unwrap());
        for odd in ["", "yesterday", "2026-06-17", "2026-13-01T00:00:00Z", "2026-06-17T25:00:00Z", "2026-06-17Tçöğüış"]
        {
            assert_eq!(iso_ms(odd), None, "{odd}");
        }
    }

    #[test]
    fn a_length_of_time_is_said_in_one_unit() {
        for (ms, said) in [
            (0, "1 hour"),
            (5 * HOUR, "5 hours"),
            (3 * DAY, "3 days"),
            (100 * DAY, "3 months"),
            (15 * 365 * DAY, "15 years"),
        ] {
            assert_eq!(span(ms), said);
        }
        // Turkish: for how long, with the unit's own vowel.
        for (age, long) in
            [("1 saat", "1 saattir"), ("3 gün", "3 gündür"), ("3 ay", "3 aydır"), ("15 yıl", "15 yıldır")]
        {
            assert_eq!(for_so_long(age), long);
        }
    }

    #[test]
    fn the_worst_thing_about_a_package_decides() {
        let old = facts(9 * 365 * DAY);
        assert_eq!(said("fine", old.clone()).0, Level::Low);
        // A script while installing is worth a line, not a level: esbuild has one.
        assert_eq!(said("fine", Facts { script: Some("postinstall".into()), ..old.clone() }).0, Level::Low);
        assert_eq!(said("fine", Facts { deprecated: true, ..old.clone() }).0, Level::Low);
        assert_eq!(said("gone", Facts::default()).0, Level::Medium);
        assert_eq!(said("fine", Facts { other_versions: true, ..Facts::default() }).0, Level::Medium);
        assert_eq!(said("fresh", facts(3 * DAY)).0, Level::High);
        assert_eq!(said("held", Facts { held: true, ..old.clone() }).0, Level::High);
        assert_eq!(said("bad", Facts { malware: vec!["MAL-2025-1".into()], ..old }).0, Level::Critical);
    }

    #[test]
    fn a_release_out_of_nowhere_is_high_and_a_daily_one_is_not() {
        let out = |ago: i64, quiet: i64| Facts {
            released: Some(NOW - ago),
            before: Some(NOW - ago - quiet),
            ..facts(9 * 365 * DAY)
        };
        // How the hijacked releases of chalk and debug looked, September 2025.
        assert_eq!(said("chalk", out(5 * HOUR, 400 * DAY)).0, Level::High);
        // boto3 comes out every weekday.
        assert_eq!(said("boto3", out(5 * HOUR, DAY)).0, Level::Low);
        // Out for a while: whatever was in it has been looked at.
        assert_eq!(said("chalk", out(10 * DAY, 400 * DAY)).0, Level::Low);
    }

    #[test]
    fn a_young_name_one_slip_from_a_known_one_is_high() {
        for (name, known) in [
            ("expres", "express"),
            ("exprress", "express"),
            ("loadsh", "lodash"),
            ("axois", "axios"),
            ("crossenv", "cross-env"),
            ("react_dom", "react-dom"),
        ] {
            assert_eq!(looks_like(Registry::Npm, name), Some(known), "{name}");
            assert_eq!(said(name, facts(200 * DAY)).0, Level::High, "{name}");
            // Around for years: a name of its own by now.
            assert_eq!(said(name, facts(3 * 365 * DAY)).0, Level::Low, "{name}");
        }
        for name in ["express", "react", "mysql2", "left-pad", "ws", "zod", "vue"] {
            assert_eq!(looks_like(Registry::Npm, name), None, "{name}");
        }
        // A letter from react-router and a project of its own: its age says so.
        assert_eq!(said("preact-router", facts(10 * 365 * DAY)).0, Level::Low);
        assert_eq!(looks_like(Registry::PyPi, "reqeusts"), Some("requests"));
        assert_eq!(looks_like(Registry::Crates, "serde-json"), Some("serde_json"));
    }

    #[test]
    fn many_packages_get_a_line_only_when_there_is_something_to_say() {
        let names = ["a", "b", "c", "d", "e"];
        let packages: Vec<Wanted> = names.iter().map(|n| wants(Registry::Npm, n)).collect();
        let mut answers: Vec<Option<Facts>> = names.iter().map(|_| Some(facts(900 * DAY))).collect();
        answers[1] = Some(Facts { script: Some("install".into()), ..facts(900 * DAY) });
        answers[4] = None;
        let found = say(&packages, &known(answers), 2, true, NOW);
        let details: Vec<&str> = found.iter().map(|f| f.detail.as_str()).collect();
        assert_eq!(found.len(), 3, "{details:?}");
        assert!(details[0].contains("(install)"), "{details:?}");
        assert!(details[1].starts_with('3'), "{details:?}");
        assert!(details[2].contains('e') && details[2].contains('2'), "{details:?}");
        assert!(found.iter().all(|f| f.level == Level::Low));
    }

    /// Whoever installs with something else than npm and pip writes it elsewhere.
    #[test]
    fn a_registry_of_one_s_own_is_known_from_everybody_s_settings() {
        let at = std::env::temp_dir().join(format!("nobi-registries-{}", std::process::id()));
        let (cwd, home) = (at.join("work/project/packages/ui"), at.join("home"));
        let asks = |registry: Registry, name: &str, file: &str, text: &str| {
            let _ = std::fs::remove_dir_all(&at);
            std::fs::create_dir_all(&cwd).unwrap();
            // Above the folder the agent works in, or in the home folder.
            let file = match file.strip_prefix("~/") {
                Some(rest) => home.join(rest),
                None => at.join("work/project").join(file),
            };
            std::fs::create_dir_all(file.parent().unwrap()).unwrap();
            std::fs::write(file, text).unwrap();
            !private(&wants(registry, name), &cwd, &home)
        };
        use Registry::{Crates, Npm, PyPi};
        for (registry, name, file, text) in [
            (Npm, "billing", ".npmrc", "registry=https://npm.firm.example/\n"),
            (Npm, "billing", ".yarnrc.yml", "nodeLinker: node-modules\nnpmRegistryServer: \"https://npm.firm.example\"\n"),
            (Npm, "@firm/ui", ".yarnrc.yml", "npmScopes:\n  firm:\n    npmRegistryServer: \"https://npm.firm.example\"\n"),
            (Npm, "billing", ".yarnrc", "# old\nregistry \"https://npm.firm.example\"\n"),
            (Npm, "@firm/ui", ".yarnrc", "\"@firm:registry\" \"https://npm.firm.example\"\n"),
            (Npm, "billing", "bunfig.toml", "[install]\nregistry = { url = \"https://npm.firm.example\", token = \"$T\" }\n"),
            (Npm, "@firm/ui", "bunfig.toml", "[install.scopes]\n\"@firm\" = \"https://npm.firm.example\"\n"),
            (PyPi, "billing", "uv.toml", "index-url = \"https://pypi.firm.example/simple\"\n"),
            (PyPi, "billing", "~/.config/uv/uv.toml", "[[index]]\nurl = \"https://pypi.firm.example/simple\"\n"),
            (PyPi, "billing", "pyproject.toml", "[[tool.uv.index]]\nname = \"firm\"\nurl = \"https://pypi.firm.example/simple\"\n"),
            (PyPi, "billing", "pyproject.toml", "[[tool.poetry.source]]\nname = \"firm\"\nurl = \"https://pypi.firm.example/simple\"\n"),
            (PyPi, "billing", "Pipfile", "[[source]]\nurl = \"https://pypi.org/simple\"\n\n[[source]]\nurl = \"https://pypi.firm.example/simple\"\n"),
            (Crates, "billing", ".cargo/config.toml", "[registry]\ndefault = \"firm\"\n"),
            (Crates, "billing", "~/.cargo/config.toml", "[source.crates-io]\nreplace-with = \"firm\"\n"),
        ] {
            assert!(!asks(registry, name, file, text), "{file}: {text}");
        }
        for (registry, name, file, text) in [
            (Npm, "react", ".yarnrc.yml", "npmRegistryServer: \"https://registry.yarnpkg.com\"\nyarnPath: .yarn/releases/yarn.cjs\n"),
            (Npm, "react", ".yarnrc.yml", "npmScopes:\n  firm:\n    npmRegistryServer: \"https://npm.firm.example\"\n"),
            (Npm, "@other/ui", "bunfig.toml", "[install.scopes]\nfirm = \"https://npm.firm.example\"\n"),
            (PyPi, "flask", "Pipfile", "[[source]]\nurl = \"https://pypi.org/simple\"\n"),
            (PyPi, "flask", "pyproject.toml", "[project.urls]\nurl = \"https://firm.example\"\n[tool.uv.sources]\nx = { git = \"https://github.com/x/y\" }\n"),
            (Crates, "serde", ".cargo/config.toml", "[build]\ntarget-dir = \"x\"\n[registries.firm]\nindex = \"https://firm.example\"\n"),
        ] {
            assert!(asks(registry, name, file, text), "{file}: {text}");
        }
        std::fs::remove_dir_all(&at).unwrap();
    }

    #[test]
    fn a_registry_of_one_s_own_keeps_its_names_to_itself() {
        let own = "registry=https://npm.corp.example.com/\n";
        assert!(npmrc_points_away(own, "left-pad"));
        let scope = "@corp:registry = https://npm.corp.example.com\n//npm.corp.example.com/:_authToken=x\n";
        assert!(npmrc_points_away(scope, "@corp/ui"));
        assert!(!npmrc_points_away(scope, "left-pad"));
        assert!(!npmrc_points_away("registry=https://registry.npmjs.org/\n", "left-pad"));
        assert!(!npmrc_points_away("", "@corp/ui"));
        assert_eq!(setting("[global]\nindex-url = https://x.example.com/simple\n", "index-url").unwrap().len(), 28);
    }

    #[test]
    fn the_project_s_own_copy_is_no_download() {
        let dir = std::env::temp_dir().join(format!("nobi-packages-{}", std::process::id()));
        let web = dir.join("apps").join("web");
        std::fs::create_dir_all(dir.join("node_modules/.bin")).unwrap();
        std::fs::create_dir_all(&web).unwrap();
        std::fs::write(dir.join("node_modules/.bin/tsc"), "").unwrap();
        assert!(installed("tsc", &web));
        assert!(!installed("cowsay", &web));
        std::fs::remove_dir_all(dir).unwrap();
    }

    /// A registry on this computer: answers by path, and keeps what it was asked.
    struct Fake {
        hosts: Hosts,
        asked: Arc<Mutex<Vec<String>>>,
    }

    async fn fake(answers: Vec<(&'static str, u16, String)>) -> Fake {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let asked: Arc<Mutex<Vec<String>>> = Arc::default();
        let log = asked.clone();
        let here = base.clone();
        tokio::spawn(async move {
            while let Ok((mut stream, _)) = listener.accept().await {
                let (answers, log, here) = (answers.clone(), log.clone(), here.clone());
                tokio::spawn(async move {
                    let mut request = Vec::new();
                    let mut buffer = [0u8; 4096];
                    // The head, then as much of a body as it announces.
                    loop {
                        let n = stream.read(&mut buffer).await.unwrap_or(0);
                        request.extend_from_slice(&buffer[..n]);
                        let text = String::from_utf8_lossy(&request).to_string();
                        let length = |t: &str| {
                            let line = t.lines().find(|l| l.to_ascii_lowercase().starts_with("content-length:"))?;
                            line.split(':').nth(1)?.trim().parse::<usize>().ok()
                        };
                        let whole = text.split_once("\r\n\r\n").is_some_and(|(h, b)| b.len() >= length(h).unwrap_or(0));
                        if n == 0 || whole {
                            break;
                        }
                    }
                    let text = String::from_utf8_lossy(&request).to_string();
                    let (head, body) = text.split_once("\r\n\r\n").unwrap_or((&text, ""));
                    let mut first = head.lines().next().unwrap_or("").split(' ');
                    let (method, path) = (first.next().unwrap_or(""), first.next().unwrap_or(""));
                    log.lock().unwrap().push(format!("{method} {path} {body}").trim().to_string());
                    let found = answers.iter().find(|(p, ..)| *p == path);
                    let (status, answer) =
                        found.map_or((404, "{}".into()), |(_, s, a)| (*s, a.replace("$HOST", &here)));
                    let date = "last-modified: Wed, 17 Jun 2026 14:14:02 GMT\r\n";
                    let answer = format!(
                        "HTTP/1.1 {status} X\r\ncontent-length: {}\r\n{date}connection: close\r\n\r\n{}",
                        answer.len(),
                        if method == "HEAD" { "" } else { &answer }
                    );
                    let _ = stream.write_all(answer.as_bytes()).await;
                });
            }
        });
        Fake { hosts: Hosts { npm: base.clone(), pypi: base.clone(), crates: base.clone(), osv: base }, asked }
    }

    fn run<T>(test: impl Future<Output = T>) -> T {
        tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap().block_on(test)
    }

    const SOON: Duration = Duration::from_secs(5);

    #[test]
    fn npm_answers_are_read_and_only_names_go_out() {
        run(async {
            let manifest = json!({
                "version": "2.0.1", "scripts": { "postinstall": "node x.js", "test": "x" },
                "dist": { "tarball": "$HOST/@acme/kit/-/kit-2.0.1.tgz" }
            });
            let history = json!({ "time": {
                "created": "2020-01-01T00:00:00.000Z", "modified": "2026-09-01T00:00:00.000Z",
                "1.0.0": "2020-01-01T00:00:00.000Z", "2.0.0": "2025-01-01T00:00:00.000Z",
                "2.0.1": "2026-09-01T00:00:00.000Z", "3.0.0-beta": "2026-09-02T00:00:00.000Z"
            }});
            let malicious = json!({ "results": [{ "vulns": [{ "id": "GHSA-1" }, { "id": "MAL-2026-7" }] }] });
            let f = fake(vec![
                ("/@acme%2Fkit/latest", 200, manifest.to_string()),
                ("/@acme%2Fkit", 200, history.to_string()),
                ("/v1/querybatch", 200, malicious.to_string()),
            ])
            .await;
            let two = [wants(Registry::Npm, "@acme/kit"), wants(Registry::Npm, "made-up-1")];
            let Known { facts: known, listed } = ask(&f.hosts, &two, SOON).await;
            assert!(listed);
            let kit = known[0].clone().unwrap();
            assert_eq!(kit.version.as_deref(), Some("2.0.1"));
            assert_eq!(kit.script.as_deref(), Some("postinstall"));
            assert_eq!((kit.born, kit.before), (iso_ms("2020-01-01T00:00:00Z"), iso_ms("2025-01-01T00:00:00Z")));
            assert_eq!(kit.released, iso_ms("2026-09-01T00:00:00Z"));
            assert_eq!(kit.malware, ["MAL-2026-7"]);
            assert_eq!(known[1], Some(Facts::default()));
            // The list of malicious packages never hears of a name npm doesn't know.
            let asked = f.asked.lock().unwrap().clone();
            let listed: Vec<&String> = asked.iter().filter(|a| a.starts_with("POST")).collect();
            assert_eq!(listed.len(), 1, "{asked:?}");
            assert!(listed[0].contains("@acme/kit") && !listed[0].contains("made-up-1"), "{listed:?}");
            // Asked again a moment later, nobody is asked anything.
            let again = ask(&f.hosts, &two[..1], SOON).await.facts;
            assert_eq!(again[0], known[0]);
            assert_eq!(f.asked.lock().unwrap().len(), asked.len());
        });
    }

    #[test]
    fn a_history_too_long_to_read_still_gives_the_release_its_date() {
        run(async {
            let long = format!("{{\"time\":{{\"created\":\"{}\"}}}}", "x".repeat(LONGEST));
            let manifest = json!({ "version": "15.0.0", "dist": { "tarball": "$HOST/big-one/-/big-one-15.0.0.tgz" } });
            let f = fake(vec![
                ("/big-one/latest", 200, manifest.to_string()),
                ("/big-one", 200, long),
                ("/big-one/-/big-one-15.0.0.tgz", 200, String::new()),
                ("/v1/querybatch", 200, json!({ "results": [{}] }).to_string()),
            ])
            .await;
            let known = ask(&f.hosts, &[wants(Registry::Npm, "big-one")], SOON).await.facts;
            let big = known[0].clone().unwrap();
            assert_eq!((big.found, big.born), (true, None));
            assert_eq!(big.released, iso_ms("2026-06-17T14:14:02Z"));
        });
    }

    #[test]
    fn pypi_and_crates_answers_are_read() {
        run(async {
            let file = |t: &str, kind: &str| json!([{ "upload_time_iso_8601": t, "packagetype": kind }]);
            let project = json!({ "info": { "version": "2.0" }, "releases": {
                "1.0": file("2019-01-01T00:00:00Z", "bdist_wheel"), "1.1": [], "2.0": file("2026-01-01T00:00:00Z", "sdist")
            }});
            let version = |n: &str, t: &str| json!({ "num": n, "created_at": t });
            let f = fake(vec![
                ("/pypi/some-py/json", 200, project.to_string()),
                (
                    "/api/v1/crates/some-crate?include=",
                    200,
                    json!({ "crate": { "created_at": "2018-01-01T00:00:00Z" } }).to_string(),
                ),
                (
                    "/api/v1/crates/some-crate/versions?per_page=2&sort=date",
                    200,
                    json!({ "versions": [version("0.2.0", "2026-01-01T00:00:00Z"), version("0.1.0", "2018-01-01T00:00:00Z")] })
                        .to_string(),
                ),
                ("/v1/querybatch", 200, json!({ "results": [{}, {}] }).to_string()),
            ])
            .await;
            let missing = Wanted { version: Some("9.9".into()), ..wants(Registry::PyPi, "some-py") };
            let asked = [wants(Registry::PyPi, "some-py"), wants(Registry::Crates, "some-crate"), missing];
            let known = ask(&f.hosts, &asked, SOON).await.facts;
            let py = known[0].clone().unwrap();
            assert_eq!((py.version.as_deref(), py.script.as_deref()), (Some("2.0"), Some("setup.py")));
            assert_eq!((py.born, py.before), (iso_ms("2019-01-01T00:00:00Z"), iso_ms("2019-01-01T00:00:00Z")));
            let krate = known[1].clone().unwrap();
            assert_eq!((krate.version.as_deref(), krate.before), (Some("0.2.0"), iso_ms("2018-01-01T00:00:00Z")));
            assert_eq!(known[2], Some(Facts { other_versions: true, ..Facts::default() }));
        });
    }

    #[test]
    fn a_registry_that_fails_or_says_nothing_holds_nothing_up() {
        run(async {
            let f = fake(vec![("/broken/latest", 500, String::new()), ("/odd/latest", 200, "<html>".into())]).await;
            let two = [wants(Registry::Npm, "broken"), wants(Registry::Npm, "odd")];
            assert_eq!(ask(&f.hosts, &two, SOON).await.facts, [None, None]);

            // Takes the connection and never answers.
            let silent = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
            let base = format!("http://{}", silent.local_addr().unwrap());
            let hosts = Hosts { npm: base.clone(), pypi: base.clone(), crates: base.clone(), osv: base };
            let started = Instant::now();
            let known = ask(&hosts, &[wants(Registry::Npm, "silent")], Duration::from_millis(200)).await;
            assert_eq!(known.facts, [None]);
            assert!(started.elapsed() < Duration::from_secs(2), "{:?}", started.elapsed());
            let found = say(&[wants(Registry::Npm, "silent")], &known, 0, false, NOW);
            assert_eq!((found.len(), found[0].level), (1, Level::Low));
        });
    }

    #[test]
    fn the_card_says_when_the_list_of_malicious_packages_gave_no_answer() {
        run(async {
            let manifest = json!({ "version": "1.0.0" }).to_string();
            let history = json!({ "time": { "created": "2015-01-01T00:00:00Z" } }).to_string();
            let f = fake(vec![("/lonely/latest", 200, manifest), ("/lonely", 200, history)]).await;
            let one = [wants(Registry::Npm, "lonely")];
            let known = ask(&f.hosts, &one, SOON).await;
            assert!(!known.listed && known.facts[0].is_some());
            let found = say(&one, &known, 0, false, NOW);
            assert_eq!(found.len(), 2, "{found:?}");
            assert!(found[1].detail.contains("malicious") || found[1].detail.contains("zararlı"), "{found:?}");
            // Nothing half-known is kept: the next request asks for all of it again.
            let before = f.asked.lock().unwrap().len();
            ask(&f.hosts, &one, SOON).await;
            assert!(f.asked.lock().unwrap().len() > before);
        });
    }

    #[test]
    fn a_request_that_installs_nothing_asks_nobody() {
        run(async {
            for command in ["npm test", "git push", "ls", "npm ci"] {
                assert!(look("Bash", &json!({ "command": command }), &"/".into()).await.is_empty(), "{command}");
            }
            assert!(look("Write", &json!({ "file_path": "a", "content": "npm i x" }), &"/".into()).await.is_empty());
        });
    }

    /// The real registries, by hand: `cargo test -p nobi -- --ignored live_registries --nocapture`.
    #[test]
    #[ignore = "asks the real registries"]
    fn live_registries() {
        run(async {
            for command in [
                "npm install express",
                "npm install next typescript esbuild @types/node",
                "npm install flatmap-stream",
                "npm install crossenv",
                "npm install left-pad@9.9.9",
                "npx bu-paket-kesin-yoktur-xyz",
                "pip install requests boto3 numpy==1.26.4",
                "cargo add serde tokio",
            ] {
                let started = Instant::now();
                let found = look("Bash", &json!({ "command": command }), &"/".into()).await;
                println!("\n$ {command}   ({:?})", started.elapsed());
                for f in found {
                    println!("  {:?} · {}: {}", f.level, f.label, f.detail);
                }
            }
        });
    }
}
