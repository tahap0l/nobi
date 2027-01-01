//! Agents on other machines: where the user's own `ssh` leads, and in the containers of this computer.
//!
//! The same relay as here stands there, and passes on what it hears through the pipes of a program that Nobi starts:
//! `ssh`, or `docker exec`. Nothing listens anywhere for that, and no password comes near Nobi (`ssh.rs`, `docker.rs`).
//!
//! Nothing that comes back is believed. A machine may be anybody's: what it says is made anew from a closed list
//! (`said.rs`), goes by names that mean nothing on this computer (`machine.rs`), is scored as what it would do there
//! (`whose.rs`), and can't take more than its share (`flood.rs`). Whatever touches this computer for a session asks for
//! a `Here`, and there is none for one of those.
//!
//! The user picks each machine, sees what would be written there, and says yes to it (`setup.rs`). From then on a line
//! is kept to it while Nobi runs (`keeper.rs`).

mod book;
mod child;
mod docker;
mod flood;
mod guest;
mod here;
mod keeper;
mod line;
mod machine;
mod names;
mod relays;
mod said;
mod setup;
mod ssh;
mod there;
mod ways;

use serde::Serialize;
use serde_json::{json, Value};
use tauri::AppHandle;

pub use flood::has_room;
pub use guest::Guest;
pub use here::Here;
pub use machine::{is_far, Machine};

use book::book;
#[cfg(test)]
pub use keeper::ways_to_stand;
use machine::Kind;
#[cfg(test)]
pub use setup::sorry::ALL as SORRY;
use setup::{Looked, Preview};

/// Calls the user's machines. Once, as Nobi starts.
pub fn start(app: &AppHandle) {
    if book().all().is_empty() {
        return;
    }
    let app = app.clone();
    // It may have to find the programs first.
    std::thread::spawn(move || keeper::settle(&app));
}

/// Whether two sessions are of one machine, or both of this computer: one that has too many makes room among its own.
pub fn are_alike(one: &str, other: &str) -> bool {
    Machine::of(one) == Machine::of(other)
}

/// The machine a session is on, for where a folder of this computer would stand: `ssh://prod`.
pub fn place_of(session: &str) -> Option<String> {
    Machine::of(session).map(|machine| machine.place(""))
}

/// What a folder on another machine is called in a few words, the machine first: "prod · shop".
pub fn called(folder: &str) -> Option<String> {
    let machine = Machine::of(folder)?;
    let last = folder.trim_end_matches('/').rsplit('/').next().filter(|last| *last != machine.name);
    Some(last.map_or_else(|| machine.name.clone(), |last| format!("{} \u{b7} {last}", machine.name)))
}

/// A number for one call, which nobody there could have written down before.
fn number() -> String {
    let mut bytes = [0u8; 8];
    // Without one nothing is asked: an empty number is none (`Order`).
    if getrandom::fill(&mut bytes).is_err() {
        return String::new();
    }
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// What the island hears when a session is over because nobody listens to its machine any more.
fn ended(session: &str) -> Value {
    json!({ "hook_event_name": "SessionEnd", "session_id": session })
}

// ── For the settings ──────────────────────────────────────────────────────────

/// A machine of the user's, for its line on the page.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    kind: &'static str,
    name: String,
    on: bool,
    stands: keeper::Stands,
    /// The relay there is older than the ones that come with this Nobi.
    old: bool,
    /// Its agents that are connected.
    agents: Vec<String>,
    /// Something of Nobi's is there.
    there: bool,
}

/// One that could be picked.
#[derive(Serialize)]
pub struct Offer {
    kind: &'static str,
    name: String,
    /// The folder a dev container was made for.
    folder: Option<String>,
}

fn machine_of(kind: &str, name: &str) -> Result<Machine, String> {
    let kind = if kind == Kind::Docker.word() { Kind::Docker } else { Kind::Ssh };
    Machine::new(kind, name).ok_or_else(|| sorry_it_is_none().into())
}

fn sorry_it_is_none() -> &'static str {
    setup::sorry::FAILED
}

/// Away from the threads that events wait for.
async fn aside<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|err| err.to_string())
}

#[tauri::command(async)]
pub fn far_list(looks: bool) -> Vec<Row> {
    if looks {
        keeper::looked_at();
    }
    let row = |entry: &book::Entry| {
        let machine = entry.machine()?;
        Some(Row {
            kind: machine.kind.word(),
            on: entry.on,
            stands: keeper::stands(&machine),
            old: entry.relay.as_deref().is_some_and(setup::is_older),
            agents: entry.agents.clone(),
            there: entry.relay.is_some() || !entry.agents.is_empty(),
            name: machine.name,
        })
    };
    let all: Vec<book::Entry> = book().all().to_vec();
    all.iter().filter_map(row).collect()
}

/// The names in the user's `~/.ssh/config`, and the containers that run, but for those that are picked already.
#[tauri::command]
pub async fn far_offered() -> Result<Vec<Offer>, String> {
    aside(|| {
        let names = names::names(&crate::sys::home()).into_iter().map(|name| (Kind::Ssh, name, None, None));
        let containers = ways::containers().into_iter().map(|it| (Kind::Docker, it.name, Some(it.id), it.folder));
        let all: Vec<_> = names.chain(containers).collect();
        let book = book();
        let is_new = |kind: Kind, name: &str, id: &Option<String>| {
            Machine::new(kind, name).is_some_and(|machine| book.of(&machine).is_none_or(|entry| entry.id != *id))
        };
        let offer = |(kind, name, _, folder): (Kind, String, _, _)| Offer { kind: kind.word(), name, folder };
        all.into_iter().filter(|(kind, name, id, _)| is_new(*kind, name, id)).map(offer).collect()
    })
    .await
}

/// Looks at a machine, which is one of the user's from then on.
#[tauri::command]
pub async fn far_look(app: AppHandle, kind: String, name: String) -> Result<Looked, String> {
    let machine = machine_of(&kind, &name)?;
    aside(move || {
        let container = (machine.kind == Kind::Docker)
            .then(ways::containers)
            .and_then(|all| all.into_iter().find(|it| it.name == machine.name).map(|it| (it.id, it.user)));
        if !setup::picks(&machine, container.as_ref()) {
            return Err(setup::sorry::MANY.to_string());
        }
        let looked = setup::look(&machine, container);
        setup::notes(&machine, &looked);
        keeper::settle(&app);
        if looked.got_in() {
            keeper::gets_in(&machine);
        }
        Ok(looked)
    })
    .await?
}

/// What connecting `agent` there changes, or taking it out; without one, all that is Nobi's goes.
#[tauri::command]
pub async fn far_preview(
    app: AppHandle,
    kind: String,
    name: String,
    agent: Option<String>,
    install: bool,
) -> Result<Preview, String> {
    let machine = machine_of(&kind, &name)?;
    let mut events = crate::current(&app).hook_events;
    // Its plan is the user's, and this computer knows how full it is.
    events.retain(|event| event != crate::hooks::STATUS_LINE);
    aside(move || setup::preview(&app, &machine, agent.as_deref(), install, &events)).await?
}

#[tauri::command]
pub async fn far_apply(
    app: AppHandle,
    kind: String,
    name: String,
    fingerprint: String,
) -> Result<Option<String>, String> {
    let machine = machine_of(&kind, &name)?;
    aside(move || setup::apply(&app, &machine, &fingerprint)).await?
}

/// Puts a newer relay there.
#[tauri::command]
pub async fn far_update(app: AppHandle, kind: String, name: String) -> Result<(), String> {
    let machine = machine_of(&kind, &name)?;
    aside(move || setup::update(&app, &machine)).await?
}

/// Switches a machine on or off; on again, it is called, whatever it said before.
#[tauri::command(async)]
pub fn far_switch(app: AppHandle, kind: String, name: String, on: bool) -> Result<(), String> {
    let machine = machine_of(&kind, &name)?;
    book().change(&machine, |entry| entry.on = on);
    keeper::settle(&app);
    if on {
        keeper::call(&machine);
    }
    Ok(())
}

/// Takes a machine off the list. What is there stays.
#[tauri::command(async)]
pub fn far_forget(app: AppHandle, kind: String, name: String) -> Result<(), String> {
    setup::forget(&app, &machine_of(&kind, &name)?);
    Ok(())
}

/// Opens a terminal with the user's ssh in it, which asks there what it wouldn't be asked here.
#[tauri::command(async)]
pub fn far_terminal(name: String) -> bool {
    Machine::new(Kind::Ssh, &name).is_some_and(|machine| crate::launch::to_machine(&machine.name))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_machine_comes_first_where_few_words_do() {
        for (folder, called_so) in [
            ("ssh://prod/srv/shop", Some("prod \u{b7} shop")),
            ("docker://shop-web/w/", Some("shop-web \u{b7} w")),
            ("ssh://prod", Some("prod")),
            ("ssh://prod/", Some("prod")),
            ("/srv/shop", None),
        ] {
            assert_eq!(called(folder).as_deref(), called_so, "{folder}");
        }
        assert_eq!(place_of("ssh://prod#s-1").as_deref(), Some("ssh://prod"));
        assert_eq!(place_of("s-1"), None);
    }

    #[test]
    fn two_sessions_are_alike_by_their_machine() {
        assert!(are_alike("s-1", "s-2") && are_alike("ssh://prod#a", "ssh://prod#b"));
        for other in ["s-1", "ssh://test#a", "docker://prod#a"] {
            assert!(!are_alike("ssh://prod#a", other), "{other}");
        }
    }

    #[test]
    fn a_number_is_made_for_one_call() {
        let (one, other) = (number(), number());
        assert!(one != other && one.len() == 16 && one.bytes().all(|b| b.is_ascii_hexdigit()));
    }
}
