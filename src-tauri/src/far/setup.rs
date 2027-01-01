//! Connecting an agent on another machine: a look, a review, a press.
//!
//! The same as on this computer, and by the same hands (`hooks.rs`, `agent_hooks.rs`): they are told whose machine it is
//! and what stands in its files (`whose.rs`), and say what they would change. The user sees that, and where the relay
//! goes; what they say yes to is written there by the relay itself, which looks once more whether the file is still the
//! one they were shown (hook/src/far/there.rs). Nothing is put on a machine, changed or taken away in any other way.

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::Serialize;
use tauri::AppHandle;

use super::book::{book, Entry};
use super::child::Why;
use super::machine::{Kind, Machine};
use super::there::{self, Look, No, Order, There};
use super::ways::{self, Way};
use super::{keeper, relays};
use crate::agent_hooks::{self, Provider};
use crate::hooks::{self, Change, HookPreview, Sum};
use crate::whose;

/// A look goes there and back once; a relay of a megabyte may take a slow line a while.
const LOOKS_WITHIN: Duration = Duration::from_secs(30);
const WRITES_WITHIN: Duration = Duration::from_secs(30);
const PUTS_WITHIN: Duration = Duration::from_secs(180);

/// Where the relay lies there, from the home folder on (`relay!` in there.rs).
const RELAY: &str = ".local/share/nobi/far/bin/nobi-hook";

/// Reviews that are kept, as on this computer.
const REVIEWS: usize = 16;

/// Why something wasn't done there, in the words the page has sentences for (`CODES` in src/settings/api.ts).
pub mod sorry {
    /// Nobody answers.
    pub const AWAY: &str = "far_away";
    pub const DENIED: &str = "far_denied";
    pub const FULL: &str = "far_full";
    /// The relay doesn't run there: a home folder that no program may be started from, or another kind of system.
    pub const CANNOT_RUN: &str = "far_cannot_run";
    pub const FAILED: &str = "far_failed";
    /// A Nobi runs there.
    pub const OWN: &str = "far_own";
    /// The file there is one of this computer's.
    pub const SHARED: &str = "far_shared";
    /// The list here has no place for another (`MOST` in book.rs).
    pub const MANY: &str = "far_many";

    #[cfg(test)]
    pub const ALL: [&str; 8] = [AWAY, DENIED, FULL, CANNOT_RUN, FAILED, OWN, SHARED, MANY];
}

/// An agent, by its name in Settings.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Agent {
    Claude,
    Other(Provider),
}

impl Agent {
    /// Those a user has added themselves aside: where they keep their file is only known here. And those that one file
    /// isn't enough for.
    fn all() -> impl Iterator<Item = Agent> {
        let others = Provider::all().filter(|provider| provider.is_one_file());
        std::iter::once(Agent::Claude).chain(others.map(Agent::Other))
    }

    fn id(self) -> &'static str {
        match self {
            Agent::Claude => "claude",
            Agent::Other(provider) => provider.name(),
        }
    }

    /// Its file, whosever machine this is about.
    fn file(self) -> String {
        match self {
            Agent::Claude => hooks::settings_path().to_string_lossy().into_owned(),
            Agent::Other(provider) => provider.file_text(),
        }
    }

    fn change(self, install: bool, events: &[String]) -> Result<Change, String> {
        match self {
            Agent::Claude => hooks::prepare(install, events),
            Agent::Other(provider) => agent_hooks::prepare(provider, install),
        }
    }

    /// What of Nobi's its file has: the events, whether they are of another Nobi, and why it can't be read.
    fn state(self) -> (Vec<String>, bool, Option<String>) {
        match self {
            Agent::Claude => hooks::state(),
            Agent::Other(provider) => agent_hooks::state(provider),
        }
    }
}

/// The agents' files, from the home folder on.
fn files() -> Vec<(Agent, String)> {
    let home = whose::Machine { home: "/h".into(), ..Default::default() };
    whose::on(home, || {
        let below = |agent: Agent| Some((agent, agent.file().strip_prefix("/h/")?.to_string()));
        Agent::all().filter_map(below).collect()
    })
}

/// The agents' own folders, to be asked for like a file: the one that Nobi writes may lie in one of its own, which isn't
/// there before (`plugins`, `hooks`). `Look` has a folder for something that is no file.
fn folders(agents: &[Agent]) -> Vec<String> {
    agents.iter().map(|agent| format!("{}/.", crate::found::folder_on_linux(agent.id()))).collect()
}

/// What was seen there last.
struct Seen {
    look: Look,
    /// Each agent's file, as `look` has them.
    agents: Vec<Agent>,
    /// Whether the agent has a folder there.
    lives: Vec<bool>,
}

impl Seen {
    fn relay(&self) -> String {
        format!("{}/{RELAY}", self.look.home)
    }

    /// That machine, for the hands that write settings.
    fn machine(&self) -> whose::Machine {
        let mut machine =
            whose::Machine { home: self.look.home.clone(), relay: self.relay(), ..whose::Machine::default() };
        let names: Vec<String> = whose::on(machine.clone(), || self.agents.iter().map(|agent| agent.file()).collect());
        let texts = self.look.files.iter().map(|file| match file {
            There::Text(bytes) => Some(Some(bytes.clone())),
            There::Missing | There::Nobody => Some(None),
            There::Strange => None,
        });
        machine.files = names.into_iter().zip(texts).filter_map(|(name, text)| Some((name, text?))).collect();
        machine
    }

    fn is_there(&self, agent: Agent) -> bool {
        let at = self.agents.iter().position(|one| *one == agent);
        at.is_some_and(|at| self.lives[at] || matches!(self.look.files[at], There::Text(_) | There::Strange))
    }

    /// What is written there now.
    fn writes(&mut self, agent: Agent, change: &Change) {
        if let Some(at) = self.agents.iter().position(|one| *one == agent) {
            self.look.files[at] = if change.delete { There::Missing } else { There::Text(change.after.clone()) };
        }
    }
}

static SEEN: LazyLock<Mutex<HashMap<Machine, Seen>>> = LazyLock::new(Mutex::default);

fn seen() -> MutexGuard<'static, HashMap<Machine, Seen>> {
    SEEN.lock().unwrap_or_else(PoisonError::into_inner)
}

/// What the user was shown, and what comes of their press.
#[derive(Clone)]
struct Review {
    key: String,
    machine: Machine,
    install: bool,
    /// All of it goes: the relay, and its name from the list.
    whole: bool,
    changes: Vec<(Agent, Change)>,
}

static REVIEWED: Mutex<Vec<Review>> = Mutex::new(Vec::new());

/// An agent there, for the page: the fields of `hooks::HookStatus` that say something of another machine.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Found {
    id: &'static str,
    found: bool,
    installed: bool,
    stale: bool,
    settings_path: String,
    events: Vec<String>,
    read_error: Option<String>,
}

/// What a look comes to.
#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Looked {
    /// Why nobody could look.
    why: Option<Why>,
    /// A Nobi runs there, whose business its agents are.
    own: bool,
    /// The relay there is an older one than this Nobi's.
    old: bool,
    /// Something can be connected: a relay is there, or there is one to put there.
    can: bool,
    agents: Vec<Found>,
}

impl Looked {
    /// Somebody of Nobi's can be called there.
    pub fn got_in(&self) -> bool {
        self.why.is_none() && !self.own
    }
}

fn way_to(machine: &Machine, container: Option<&(String, Option<String>)>) -> Result<Way, Why> {
    match container {
        Some((id, user)) => ways::into(id.clone(), user.clone()),
        None => ways::to(machine),
    }
}

/// Looks at a machine the user has picked. `container`: its number and the account to use, if it is one.
pub fn look(machine: &Machine, container: Option<(String, Option<String>)>) -> Looked {
    match looks(machine, container.as_ref()) {
        Ok(new) => {
            let looked = told(&new);
            seen().insert(machine.clone(), new);
            looked
        }
        Err(why) => Looked { why: Some(why), ..Looked::default() },
    }
}

fn looks(machine: &Machine, container: Option<&(String, Option<String>)>) -> Result<Seen, Why> {
    let (agents, files): (Vec<Agent>, Vec<String>) = files().into_iter().unzip();
    let folders = folders(&agents);
    let files: Vec<&str> = files.iter().chain(&folders).map(String::as_str).collect();
    let number = super::number();
    let order = Order::look(&number, &files).ok_or(Why::Settings)?;
    let way = way_to(machine, container)?;
    let done = way.asks(&order, Vec::new(), LOOKS_WITHIN)?;
    let mut look = there::looked(&done.said, &number, &files).ok_or_else(|| way.why(&done.ended))?;
    if look.system != "Linux" {
        return Err(Why::NotLinux);
    }
    let lives = look.files.split_off(agents.len()).iter().map(|folder| *folder == There::Strange).collect();
    Ok(Seen { look, agents, lives })
}

fn told(seen: &Seen) -> Looked {
    let of = |agent: &Agent| {
        let (events, stale, read_error) = agent.state();
        Found {
            id: agent.id(),
            found: seen.is_there(*agent),
            installed: !events.is_empty(),
            stale,
            settings_path: agent.file(),
            events,
            read_error,
        }
    };
    let agents = whose::on(seen.machine(), || seen.agents.iter().map(of).collect());
    let relay = seen.look.relay.as_deref();
    let gives = relays::is_there(&seen.look.machine);
    Looked {
        why: None,
        own: seen.look.own,
        old: gives && relay.is_some_and(is_older),
        can: !seen.look.own && (relay.is_some() || gives),
        agents,
    }
}

/// Whether a relay of `version` is older than those that come with this Nobi.
pub fn is_older(version: &str) -> bool {
    let of = |text: &str| {
        let mut parts = text.split(['.', '-', '+']).map(|part| part.parse::<u64>().unwrap_or(0));
        [parts.next(), parts.next(), parts.next()].map(Option::unwrap_or_default)
    };
    of(version) < of(relays::VERSION)
}

/// The relay that goes along, for the review.
#[derive(Debug, Serialize)]
pub struct Along {
    path: String,
    bytes: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Preview {
    #[serde(flatten)]
    change: HookPreview,
    relay: Option<Along>,
}

/// Whether the relay there is none, or an older one than could go there.
fn needs_ours(look: &Look) -> bool {
    look.relay.as_deref().is_none_or(is_older)
}

/// What connecting an agent changes there, or taking it out; without `agent` all of it that is Nobi's goes.
pub fn preview(
    app: &AppHandle,
    machine: &Machine,
    agent: Option<&str>,
    install: bool,
    events: &[String],
) -> Result<Preview, String> {
    let all = seen();
    let it = all.get(machine).ok_or(hooks::STALE)?;
    if it.look.own {
        return Err(sorry::OWN.into());
    }
    let there = it.machine();
    let connected = |one: &Agent| whose::on(there.clone(), || !one.state().0.is_empty());
    let agents: Vec<Agent> = match agent {
        Some(id) => vec![Agent::all().find(|one| one.id() == id).ok_or(hooks::STALE)?],
        None => it.agents.iter().copied().filter(connected).collect(),
    };
    let (processor, relay) = (it.look.machine.clone(), it.relay());
    let relay_goes = install && needs_ours(&it.look);
    let has_one = it.look.relay.is_some();
    drop(all);
    if install && machine.kind == Kind::Docker {
        let id = book().of(machine).and_then(|entry| entry.id.clone()).unwrap_or_default();
        let file = |agent: &Agent| whose::on(there.clone(), || agent.file());
        if agents.iter().any(|agent| ways::is_shared(&id, &file(agent))) {
            return Err(sorry::SHARED.into());
        }
    }
    let along = if relay_goes { relays::of(app, &processor).map(|bytes| bytes.len()) } else { None };
    if install && !has_one && along.is_none() {
        return Err(hooks::RELAY_MISSING.into());
    }
    let changes: Result<Vec<(Agent, Change)>, String> =
        whose::on(there, || agents.into_iter().map(|one| Ok((one, one.change(install, events)?))).collect());
    let changes = changes?;
    let whole = agent.is_none();
    let change = shown(machine, &changes, (whole && has_one).then_some(relay.as_str()));
    let key = change.fingerprint.clone();
    let review = Review { key: key.clone(), machine: machine.clone(), install, whole, changes };
    let mut kept = REVIEWED.lock().unwrap_or_else(PoisonError::into_inner);
    kept.retain(|one| one.key != key);
    kept.push(review);
    let extra = kept.len().saturating_sub(REVIEWS);
    kept.drain(..extra);
    Ok(Preview { change, relay: along.map(|bytes| Along { path: relay, bytes }) })
}

/// The changes as one text, each under the name of its file where there are several. `relay`: it goes, too.
fn shown(machine: &Machine, changes: &[(Agent, Change)], relay: Option<&str>) -> HookPreview {
    let mut key = machine.place("/").into_bytes();
    changes.iter().for_each(|(_, change)| key.extend(change.key().into_bytes()));
    key.extend(relay.unwrap_or_default().bytes());
    let fingerprint = hooks::fingerprint(&key);
    let mut names: Vec<String> = changes.iter().map(|(_, change)| change.path_text()).collect();
    if let ([(_, change)], None) = (changes, relay) {
        return HookPreview {
            diff: change.diff.clone(),
            backup: change.backup_text(),
            settings_path: change.path_text(),
            fingerprint,
            sum: change.sum,
        };
    }
    let mut diff: String = changes
        .iter()
        .zip(&names)
        .map(|((_, change), name)| format!("@@ {name} @@\n{}\n", change.diff.trim_end()))
        .collect();
    let backups: Vec<String> = changes.iter().filter_map(|(_, change)| change.backup_text()).collect();
    if let Some(relay) = relay {
        diff.push_str(&format!("@@ {relay} @@\n- nobi-hook\n"));
        names.push(relay.to_string());
    }
    HookPreview {
        diff,
        backup: (!backups.is_empty()).then(|| backups.join(", ")),
        settings_path: names.join(", "),
        fingerprint,
        sum: Sum::default(),
    }
}

fn because(no: No) -> &'static str {
    match no {
        No::Changed => hooks::STALE,
        No::Denied => sorry::DENIED,
        No::Full => sorry::FULL,
        No::CannotRun => sorry::CANNOT_RUN,
        No::Failed => sorry::FAILED,
    }
}

/// The user has said yes to what they were shown. Returns where the copy of the (first) file lies there.
pub fn apply(app: &AppHandle, machine: &Machine, key: &str) -> Result<Option<String>, String> {
    let review = {
        let kept = REVIEWED.lock().unwrap_or_else(PoisonError::into_inner);
        kept.iter().find(|one| one.key == key && one.machine == *machine).cloned().ok_or(hooks::STALE)?
    };
    let way = ways::to(machine).map_err(|_| sorry::AWAY)?;
    if review.install {
        let look = seen().get(machine).map(|it| (needs_ours(&it.look), it.look.machine.clone()));
        let (needs, processor) = look.ok_or(hooks::STALE)?;
        if needs && relays::is_there(&processor) {
            put(app, machine, &way, &processor)?;
        }
    }
    let mut first = None;
    for (agent, change) in &review.changes {
        // Where nothing has to be written it stood there already, and is connected all the same.
        if change.changes() {
            let kept = write(&way, change)?;
            first = first.or(kept);
            if let Some(it) = seen().get_mut(machine) {
                it.writes(*agent, change);
            }
        }
        book().change(machine, |entry| {
            entry.agents.retain(|id| id != agent.id());
            if review.install {
                entry.agents.push(agent.id().into());
            }
        });
    }
    REVIEWED.lock().unwrap_or_else(PoisonError::into_inner).retain(|one| one.key != key);
    if review.whole && !review.install {
        takes(&way);
        forget(app, machine);
    } else {
        keeper::settle(app);
    }
    Ok(first)
}

fn write(way: &Way, change: &Change) -> Result<Option<String>, String> {
    let text = |bytes: &[u8]| String::from_utf8(bytes.to_vec()).map_err(|_| because(No::Failed));
    let before = change.before.as_deref().map(text).transpose()?;
    let after = if change.delete { None } else { Some(text(&change.after)?) };
    let backup = change.backup_text().unwrap_or_default();
    let number = super::number();
    let order = Order::write(&number).ok_or(sorry::FAILED)?;
    let wish = there::wish(&change.path_text(), before.as_deref(), after.as_deref(), &backup);
    let done = way.asks(&order, wish.into_bytes(), WRITES_WITHIN).map_err(|_| sorry::AWAY)?;
    there::written(&done.said, &number).map_err(|no| because(no).into())
}

fn put(app: &AppHandle, machine: &Machine, way: &Way, processor: &str) -> Result<(), String> {
    let relay = relays::of(app, processor).ok_or(hooks::RELAY_MISSING)?;
    let number = super::number();
    let order = Order::put(&number, relay.len()).ok_or(sorry::FAILED)?;
    let done = way.asks(&order, relay, PUTS_WITHIN).map_err(|_| sorry::AWAY)?;
    let version = there::put(&done.said, &number).map_err(because)?;
    if let Some(it) = seen().get_mut(machine) {
        it.look.relay = Some(version.clone());
    }
    book().change(machine, |entry| entry.relay = Some(version));
    Ok(())
}

/// A newer relay in the place of the one there.
pub fn update(app: &AppHandle, machine: &Machine) -> Result<(), String> {
    let known = seen().get(machine).map(|it| it.look.machine.clone());
    let processor = match known {
        Some(processor) => processor,
        None => {
            let new = looks(machine, None).map_err(|_| sorry::AWAY)?;
            let processor = new.look.machine.clone();
            seen().insert(machine.clone(), new);
            processor
        }
    };
    let way = ways::to(machine).map_err(|_| sorry::AWAY)?;
    put(app, machine, &way, &processor)?;
    keeper::call(machine);
    Ok(())
}

/// Takes the relay away there. Whether that worked nobody has to know: without the hooks nothing starts it.
fn takes(way: &Way) {
    let number = super::number();
    let Some(order) = Order::take(&number) else { return };
    let taken = way.asks(&order, Vec::new(), WRITES_WITHIN).map(|done| there::taken(&done.said, &number));
    if !matches!(taken, Ok(Ok(()))) {
        crate::log::line("the relay on another machine couldn't be taken away");
    }
}

/// Lets go of a machine here. What is there stays as it is.
pub fn forget(app: &AppHandle, machine: &Machine) {
    book().forget(machine);
    seen().remove(machine);
    keeper::settle(app);
}

/// The user picks a machine. False: there is no place for another.
pub fn picks(machine: &Machine, container: Option<&(String, Option<String>)>) -> bool {
    let mut book = book();
    if book.of(machine).is_none() && !book.add(Entry::new(machine)) {
        return false;
    }
    if let Some((id, user)) = container {
        book.change(machine, |entry| {
            if entry.id.as_ref() != Some(id) {
                // Another container that is called the same: nothing of ours is in it.
                (entry.relay, entry.agents) = (None, Vec::new());
            }
            (entry.id, entry.user) = (Some(id.clone()), user.clone());
        });
    }
    true
}

/// What a look has found goes for the list, too: somebody else may have changed something there.
pub fn notes(machine: &Machine, looked: &Looked) {
    if looked.why.is_some() {
        return;
    }
    let relay = seen().get(machine).and_then(|it| it.look.relay.clone());
    let agents: Vec<String> =
        looked.agents.iter().filter(|agent| agent.installed && !looked.own).map(|agent| agent.id.to_string()).collect();
    book().change(machine, |entry| (entry.relay, entry.agents) = (relay, agents));
}

#[cfg(test)]
mod tests {
    use super::*;

    /// What is offered there is what one file is enough for, and each agent's file is asked for once.
    #[test]
    fn an_agent_that_one_file_isn_t_enough_for_is_not_offered_there() {
        let files = files();
        let named: Vec<&str> = files.iter().map(|(agent, _)| agent.id()).collect();
        for there in ["claude", "codex", "opencode", "pi", "omp", "cline", "amp", "crush", "trae"] {
            assert!(named.contains(&there), "{there}: {named:?}");
        }
        assert!(!named.contains(&"dsh") && !named.contains(&"hermes"), "{named:?}");
        assert!(files.iter().all(|(_, file)| file.starts_with('.') && !file.contains("..")), "{files:?}");
        let each: std::collections::BTreeSet<&String> = files.iter().map(|(_, file)| file).collect();
        assert_eq!(each.len(), files.len());
        assert!(files.iter().any(|(_, file)| file == ".trae/hooks.json"), "nobody looks here for Trae's other folder");
    }

    fn prod(files: &[(&str, &str)]) -> Seen {
        let agents: Vec<Agent> = Agent::all().collect();
        let text = |agent: &Agent| {
            let its = files.iter().find(|(id, _)| *id == agent.id());
            its.map_or(There::Nobody, |(_, text)| There::Text(text.as_bytes().to_vec()))
        };
        let look = Look {
            system: "Linux".into(),
            machine: "x86_64".into(),
            uid: 1000,
            home: "/home/uzak".into(),
            relay: Some("4.9.1".into()),
            own: false,
            files: agents.iter().map(text).collect(),
        };
        let lives = agents.iter().map(|agent| files.iter().any(|(id, _)| *id == agent.id())).collect();
        Seen { look, agents, lives }
    }

    /// What goes is said, all of it: the lines in each agent's file, and the relay.
    #[test]
    fn taking_a_machine_out_shows_the_relay_that_goes_too() {
        let seen = prod(&[("claude", "{}"), ("codex", "{}")]);
        let machine = Machine::new(Kind::Ssh, "prod").unwrap();
        let events = crate::settings::default_events();
        let with = |one: Agent| whose::on(seen.machine(), || one.change(true, &events).unwrap());
        let connected = prod(&[
            ("claude", std::str::from_utf8(&with(Agent::Claude).after).unwrap()),
            ("codex", std::str::from_utf8(&with(Agent::Other(Provider::Codex)).after).unwrap()),
        ]);
        let out: Vec<(Agent, Change)> = whose::on(connected.machine(), || {
            let all = [Agent::Claude, Agent::Other(Provider::Codex)];
            all.into_iter().map(|one| (one, one.change(false, &events).unwrap())).collect()
        });
        let relay = connected.relay();
        let all = shown(&machine, &out, Some(&relay));
        let [claude, codex] = ["/home/uzak/.claude/settings.json", "/home/uzak/.codex/hooks.json"];
        for file in [claude, codex, &relay] {
            assert!(all.diff.contains(&format!("@@ {file} @@")), "{}", all.diff);
        }
        assert!(all.diff.ends_with("- nobi-hook\n"));
        assert_eq!(all.settings_path, [claude, codex, &relay].join(", "));
        let kept = all.backup.unwrap();
        assert!(kept.split(", ").zip([claude, codex]).all(|(copy, file)| copy.starts_with(file)), "{kept}");
        // With nobody connected there is the relay still, and a yes to one is none to the other.
        let alone = shown(&machine, &[], Some(&relay));
        assert!(alone.diff == format!("@@ {relay} @@\n- nobi-hook\n") && alone.fingerprint != all.fingerprint);
        let other = Machine::new(Kind::Ssh, "test").unwrap();
        assert_ne!(shown(&other, &[], Some(&relay)).fingerprint, alone.fingerprint);
    }

    #[test]
    fn what_is_found_there_is_told_by_that_machine_s_files() {
        let looked = told(&prod(&[("claude", "{}"), ("codex", "not json")]));
        let of = |id: &str| looked.agents.iter().find(|agent| agent.id == id).unwrap();
        assert!(of("claude").found && !of("claude").installed && of("claude").read_error.is_none());
        assert!(of("codex").found && of("codex").read_error.is_some());
        // Without a file of its own yet, and without a place for one.
        let mut bare = prod(&[]);
        bare.lives[bare.agents.iter().position(|agent| agent.id() == "opencode").unwrap()] = true;
        assert_eq!(
            told(&bare).agents.iter().filter(|agent| agent.found).map(|agent| agent.id).collect::<Vec<_>>(),
            ["opencode"]
        );
        let folders = folders(&bare.agents);
        assert!(
            folders.contains(&".config/opencode/.".into()) && folders.contains(&".config/goose/.".into()),
            "{folders:?}"
        );
        assert!(folders.iter().all(|folder| folder.len() > 3), "every agent has one: {folders:?}");
        assert!(!of("gemini").found && of("gemini").settings_path == "/home/uzak/.gemini/settings.json");
        assert!(looked.can && !looked.own && looked.why.is_none());
    }

    #[test]
    fn versions_are_compared_as_numbers() {
        for (one, older) in [("0.0.1", true), ("4.8.99", true), (relays::VERSION, false), ("10.0.0", false)] {
            assert_eq!(is_older(one), older, "{one}");
        }
    }
}
