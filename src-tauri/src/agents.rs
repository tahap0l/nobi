//! What each agent can be made to do, and what to call the one that asks instead.
//!
//! An agent is named as its sessions are (`agent_name` in hook/src/main.rs): ""
//! for Claude Code, "Codex", "Cursor", … (`ROWS`), and whatever a tool calls itself.
//! What stands here about them was tried with the real thing, or read in its maker's
//! documents where a row says so (docs/install.md names the versions). The words for it
//! are the relay's (hook/src/table.rs).

use std::time::Duration;

use crate::agent_hooks::{self, Provider};
use crate::brake::Mode;
use crate::i18n::{pick, say};
use crate::inputguard;
use crate::pipe::DECISION_TIMEOUT;
use crate::risk::Level;

/// `CLAUDE_CODE_ENTRYPOINT` in the Code tab of the Claude desktop app.
pub const DESKTOP: &str = "claude-desktop";

/// Qwen Code gives up on a hook after 60 s, whatever the hook's timeout: a little
/// under what the relay waits there (`QWEN_BUDGET` in hook/src/main.rs).
const QWEN: Duration = Duration::from_secs(55);
/// Oh My Pi and Hermes give up on a plugin after 30 s, and refuse the call then. The island's time, what the relay
/// waits beyond it (`HOLD_SLACK` in pipe.rs) and its start have to fit in there.
const PLUGIN: Duration = Duration::from_secs(20);
/// A hook with less than this isn't one to wait for a person in: a connection made
/// before Nobi asked anything there.
const WORTH_IT: Duration = Duration::from_secs(30);

/// How an agent comes to ask about a call it is about to make.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Asks {
    /// It asks itself, and its request comes to Nobi: Claude Code.
    Itself,
    /// It asks itself, in its own window, and nobody else can answer there.
    InItsWindow,
    /// The island asks, for this long, while the agent's hook waits.
    Here(Duration),
    /// There is no way to.
    No,
}

/// The ways there are to have a call asked about, best first.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Way {
    Itself,
    /// It asks itself where its plugin says that it can, and its request comes here; else the island holds the call.
    ItselfElseHere,
    /// It asks itself but in the mode that asks nobody, where the island holds the call.
    ItselfUnlessNever,
    InItsWindow,
    /// The island holds the call, else the agent asks in its own window.
    HereElseItself,
    /// The island holds the call. Nobody else could ask, but a plugin that says it can.
    Here,
    /// The island, where the agent was told not to ask: else it asks by itself about what
    /// it takes for serious, and that would be two questions for one call.
    HereWhereItDoesnt,
    No,
}

/// Where "stop" ends an agent's turn. Elsewhere it is told to end it itself.
#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Stops {
    /// With the answer to its request.
    answered: bool,
    /// With the word on a call it is about to make.
    pub before: bool,
    /// With the word after a call.
    pub after: bool,
}

const EVERYWHERE: Stops = Stops { answered: true, before: true, after: true };
const NOWHERE: Stops = Stops { answered: false, before: false, after: false };

/// How Nobi hears that an agent asks its user itself.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Tells {
    /// By its request, which names the call.
    Request,
    /// By a notice that says that it asks, and not about what.
    Notice,
    /// By nothing.
    Nothing,
}

/// An agent's part of it, by the name its sessions carry.
struct Row {
    name: &'static str,
    /// What its connection calls it.
    provider: Option<Provider>,
    way: Way,
    /// It asks the user itself about a call that nobody answered on the island.
    asks_when_left: bool,
    stops: Stops,
    tells: Tells,
}

const fn row(name: &'static str, provider: Provider, way: Way, asks_when_left: bool, stops: Stops) -> Row {
    Row { name, provider: Some(provider), way, asks_when_left, stops, tells: Tells::Request }
}

impl Row {
    const fn tells(self, tells: Tells) -> Row {
        Row { tells, ..self }
    }
}

const ROWS: &[Row] = &[
    Row { name: "", provider: None, way: Way::Itself, asks_when_left: true, stops: EVERYWHERE, tells: Tells::Request },
    // Codex runs what it doesn't ask about in its sandbox, and asks again to leave it.
    row("Codex", Provider::Codex, Way::HereWhereItDoesnt, false, NOWHERE),
    row("Cursor", Provider::Cursor, Way::No, false, NOWHERE),
    row("Gemini", Provider::Gemini, Way::InItsWindow, false, EVERYWHERE),
    row("Qwen", Provider::Qwen, Way::HereElseItself, true, Stops { after: true, ..NOWHERE }),
    row("Copilot", Provider::Copilot, Way::Here, false, Stops { after: false, ..EVERYWHERE }).tells(Tells::Notice),
    // By their makers' documents.
    row("Antigravity", Provider::Antigravity, Way::InItsWindow, false, Stops { before: false, ..EVERYWHERE }),
    row("Amp", Provider::Amp, Way::Here, false, EVERYWHERE),
    row("OpenCode", Provider::Opencode, Way::Here, false, EVERYWHERE),
    row("Kilo", Provider::Kilo, Way::Here, false, EVERYWHERE),
    row("MiMo", Provider::Mimo, Way::Here, false, EVERYWHERE),
    // It asks about nothing by itself.
    row("Pi", Provider::Pi, Way::Here, false, EVERYWHERE),
    row("Oh My Pi", Provider::Omp, Way::ItselfElseHere, false, EVERYWHERE),
    row("DeepSeek Harness", Provider::Dsh, Way::ItselfElseHere, false, EVERYWHERE),
    // Its own questions are told, and left to it.
    row("Hermes", Provider::Hermes, Way::HereWhereItDoesnt, false, NOWHERE),
    // It gives its plugin three seconds, and doesn't say whether it asks.
    row("Cline", Provider::Cline, Way::No, false, Stops { answered: false, ..EVERYWHERE }).tells(Tells::Nothing),
    row("Grok", Provider::Grok, Way::InItsWindow, true, EVERYWHERE).tells(Tells::Notice),
    // Its own dialog runs no hook, but it can be had to show it.
    row("CodeBuddy", Provider::Codebuddy, Way::HereElseItself, true, Stops { before: true, ..NOWHERE })
        .tells(Tells::Notice),
    row("ZCode", Provider::Zcode, Way::Itself, true, NOWHERE),
    row("Kimi", Provider::Kimi, Way::HereWhereItDoesnt, false, NOWHERE),
    row("Vibe", Provider::Vibe, Way::HereWhereItDoesnt, false, NOWHERE).tells(Tells::Notice),
    row("Command Code", Provider::Commandcode, Way::HereWhereItDoesnt, false, Stops { after: true, ..NOWHERE })
        .tells(Tells::Nothing),
    row("Goose", Provider::Goose, Way::HereWhereItDoesnt, false, NOWHERE).tells(Tells::Nothing),
    // It gives a hook ten seconds, which is no time for a person.
    row("MiniMax", Provider::Minimax, Way::InItsWindow, false, Stops { answered: false, ..EVERYWHERE }),
    row("Deep Agents", Provider::Deepagents, Way::ItselfUnlessNever, false, NOWHERE),
    // By their makers' documents.
    row("Qoder", Provider::Qoder, Way::HereElseItself, true, NOWHERE),
    row("Kiro", Provider::Kiro, Way::No, true, NOWHERE),
    row("Devin", Provider::Devin, Way::No, true, NOWHERE),
    row("Droid", Provider::Droid, Way::HereWhereItDoesnt, false, NOWHERE).tells(Tells::Nothing),
    row("Auggie", Provider::Auggie, Way::No, false, NOWHERE).tells(Tells::Nothing),
    // Its requests are told and take no answer, but a yes before the call spares it its question.
    row("Crush", Provider::Crush, Way::Here, false, Stops { answered: false, ..EVERYWHERE }),
    row("Junie", Provider::Junie, Way::HereElseItself, true, Stops { before: true, ..NOWHERE }).tells(Tells::Nothing),
    row("Trae", Provider::Trae, Way::HereElseItself, true, Stops { answered: false, ..EVERYWHERE })
        .tells(Tells::Notice),
];

/// Those of whom it is known that no HIGH or CRITICAL call runs on a word from the phone alone (`can_be_held`). Out are, beside
/// those with no way to be asked:
/// - Amp, whose plugin from before 4.9.1 tells of a call once it is over;
/// - Hermes, which set to "smart" has a model answer what it is told to ask its user;
/// - MiniMax Code, whose hook has ten seconds: it is told to ask, and nobody has seen it do so in each of its modes;
/// - Deep Agents Code, of which the same goes for the modes between asking and never asking;
/// - Antigravity, Crush, Droid, Junie, Qoder and Trae, known from their makers' documents alone.
const HELD: [&str; 18] = [
    "",
    "Codex",
    "Gemini",
    "Qwen",
    "Copilot",
    "OpenCode",
    "Kilo",
    "MiMo",
    "Pi",
    "Oh My Pi",
    "DeepSeek Harness",
    "Grok",
    "CodeBuddy",
    "ZCode",
    "Kimi",
    "Vibe",
    "Command Code",
    "Goose",
];

/// The names the agents' sessions carry.
#[cfg(test)]
pub fn names() -> impl Iterator<Item = &'static str> {
    ROWS.iter().map(|row| row.name)
}

fn known(agent: &str) -> Option<&'static Row> {
    ROWS.iter().find(|row| row.name == agent)
}

/// What the connection of the agent is called whose sessions carry this name: what the
/// pages look up when it was heard from last.
pub fn connection_of(agent: &str) -> String {
    match known(agent) {
        Some(Row { provider: Some(provider), .. }) => provider.name().into(),
        Some(_) => "claude".into(),
        None => agent.split(' ').next().unwrap_or_default().to_lowercase(),
    }
}

/// What the sessions of a connection are called ("codex": "Codex"), for whoever has no session yet.
pub fn name_of(connection: &str) -> &'static str {
    let its = |row: &&Row| row.provider.is_some_and(|provider| provider.name() == connection);
    ROWS.iter().find(its).map_or("Claude Code", |row| row.name)
}

/// How it is heard of that `agent` asks by itself.
pub fn tells(agent: &str) -> Tells {
    known(agent).map_or(Tells::Request, |row| row.tells)
}

/// How `agent` can be made to ask about a call of `level`. A hold on the island
/// needs a platform that vouches for one: on Linux what is HIGH is decided by the
/// agent's own question, or, where it has none, not at all.
///
/// `can_ask`: its plugin says that it can be made to ask itself (OpenCode 2, Oh My Pi with a window to ask in). `bound`: the
/// call crosses a bound its user has given the task, of which the agent knows nothing: the island asks, though it may ask
/// about the same call itself.
pub fn asks(agent: &str, entrypoint: &str, mode: Mode, level: Level, can_ask: bool, bound: bool) -> Asks {
    let Some(row) = known(agent) else { return Asks::No };
    if agent.is_empty() && entrypoint == DESKTOP {
        return Asks::Here(DECISION_TIMEOUT);
    }
    let here = level <= Level::Medium || inputguard::vouches_for_holds();
    // A connection of theirs may be older than this.
    let patient = || match row.provider {
        Some(of @ (Provider::Qwen | Provider::Codex)) => agent_hooks::patience(of, "PreToolUse") >= WORTH_IT,
        _ => true,
    };
    let time = match row.provider {
        Some(Provider::Qwen) => QWEN,
        Some(Provider::Omp | Provider::Hermes) => PLUGIN,
        _ => DECISION_TIMEOUT,
    };
    match row.way {
        Way::Itself => Asks::Itself,
        Way::ItselfElseHere if can_ask => Asks::Itself,
        Way::ItselfUnlessNever if mode != Mode::Never => Asks::Itself,
        Way::InItsWindow => Asks::InItsWindow,
        Way::HereElseItself if here && patient() => Asks::Here(time),
        Way::HereElseItself => Asks::InItsWindow,
        Way::HereWhereItDoesnt if here && (bound || mode != Mode::Asks) && patient() => Asks::Here(time),
        Way::HereWhereItDoesnt if can_ask && (bound || mode != Mode::Asks) => Asks::InItsWindow,
        Way::Here | Way::ItselfElseHere | Way::ItselfUnlessNever if here => Asks::Here(time),
        Way::Here if can_ask => Asks::InItsWindow,
        Way::Here | Way::ItselfElseHere | Way::ItselfUnlessNever | Way::HereWhereItDoesnt | Way::No => Asks::No,
    }
}

/// Whether a request of `agent` in `mode` asks nobody anything: Deep Agents Code runs its hooks for one where it was told to
/// allow everything, too, and allows it.
pub fn is_no_question(agent: &str, mode: Mode) -> bool {
    mode == Mode::Never && known(agent).is_some_and(|row| row.way == Way::ItselfUnlessNever)
}

/// Whether every HIGH or CRITICAL call of this agent's is asked about at the computer or refused, whatever its mode: by the
/// name its sessions have, or the one the user knows. Of any other nothing that was set going from the phone could be held
/// (`phone/work.rs`). Who is new is out until somebody has looked (`HELD`).
pub fn can_be_held(agent: &str) -> bool {
    known(if agent == "Claude Code" { "" } else { agent }).is_some_and(|row| HELD.contains(&row.name))
}

/// Whether nobody hears of such a call of `agent` before it is made, so that it can only be told of. Cursor asks about each
/// command and each call to an MCP server; of a file it has written there is word afterwards.
pub fn is_never_asked(agent: &str, tool: &str) -> bool {
    let requests = agent == "Cursor" && (tool == "Bash" || tool.starts_with("mcp__"));
    !requests && known(agent).is_some_and(|row| row.way == Way::No)
}

/// The same of an event that nobody waits for a word on. Amp's plugin from before 4.9.1 stays until its user renews the
/// connection, and tells of a call only once it is over.
pub fn is_told_afterwards(agent: &str, tool: &str) -> bool {
    is_never_asked(agent, tool) || agent == "Amp"
}

/// How long a request of `agent` may wait for a person. None where its hook has no
/// time for one: it then asks itself at once.
pub fn patience(agent: &str) -> Option<Duration> {
    match agent {
        "Qwen" => (agent_hooks::patience(Provider::Qwen, "PermissionRequest") >= WORTH_IT).then_some(QWEN),
        _ => Some(DECISION_TIMEOUT),
    }
}

/// Whether the agent asks the user itself when the island gives no answer to a
/// call it held. Codex, Copilot CLI and OpenCode would just make the call.
pub fn asks_when_left(agent: &str) -> bool {
    known(agent).is_some_and(|row| row.asks_when_left)
}

/// Whether the agent makes the call when it is told to ask: Cursor, about a call to an MCP
/// server in its Auto-review mode (only a no counts there, as its makers say themselves).
pub fn passes_over_ask(agent: &str, tool: &str) -> bool {
    agent == "Cursor" && tool.starts_with("mcp__")
}

/// Whether "Deny and stop" can end the agent's turn. Codex and Qwen Code go on
/// with the reason, and Cursor's permission answer has no field for it.
pub fn can_stop(agent: &str) -> bool {
    known(agent).is_none_or(|row| row.stops.answered)
}

/// Where a word ends the agent's turn (`tell.rs`).
pub fn stops(agent: &str) -> Stops {
    known(agent).map_or(NOWHERE, |row| row.stops)
}

/// The agents that Nobi knew first are said to ask in the terminal, where they live. Of the
/// others some have a window of their own as well.
fn has_a_window(agent: &str) -> bool {
    let newer = ROWS.iter().skip_while(|row| row.name != "OpenCode").skip(1);
    newer.into_iter().any(|row| row.name == agent)
}

/// The history's note when an agent was only denied, not stopped.
pub fn not_stopped(agent: &str) -> String {
    say!(
        "{agent} can't be stopped through its hook, so it was only denied",
        "{agent} hook'u üzerinden durdurulamıyor, yalnızca reddedildi",
        agent = agent
    )
}

/// What takes over a request nobody here decides, for the history: Cursor's
/// own prompt, the Claude desktop app's own dialog, or the terminal.
pub fn host_of(agent: &str, entrypoint: &str) -> &'static str {
    if agent == "Cursor" {
        "cursor"
    } else if entrypoint == DESKTOP {
        "app"
    } else {
        "terminal"
    }
}

/// Who asked instead of Nobi, for a history message.
pub fn who_asks(agent: &str, host: &str) -> String {
    match (agent, host) {
        ("Cursor", _) => pick("Cursor asked the user itself", "Cursor kullanıcıya kendisi sordu").into(),
        (_, "app") => pick("the Claude app asked", "Claude uygulaması sordu").into(),
        ("", _) => pick("Claude Code asked in the terminal", "Claude Code terminalde sordu").into(),
        _ if has_a_window(agent) => {
            say!("{agent} asked in its own window", "{agent} kendi penceresinde sordu", agent = agent)
        }
        _ => say!("{agent} asked in the terminal", "{agent} terminalde sordu", agent = agent),
    }
}

/// The history's word on a request left to an agent Nobi only shows.
pub fn left_to_agent(agent: &str) -> String {
    say!(
        "Left to {agent}: no hook can answer its requests, so Nobi only shows them.",
        "{agent} ajanına bırakıldı: isteklerini hiçbir hook cevaplayamadığı için Nobi yalnızca gösterir.",
        agent = agent
    )
}

/// What the history says about an answer the relay never got. The Claude desktop
/// app runs Claude Code.
pub fn undelivered(agent: &str, allowed: bool) -> String {
    let agent = if agent.is_empty() { "Claude Code" } else { agent };
    if allowed {
        say!(
            "Allowed through Nobi, but the request had already ended: {agent} never got the answer.",
            "Nobi üzerinden izin verildi, ama istek çoktan bitmişti: {agent} cevabı almadı.",
            agent = agent
        )
    } else {
        say!(
            "Denied through Nobi, but the request had already ended: {agent} never got the answer.",
            "Nobi üzerinden reddedildi, ama istek çoktan bitmişti: {agent} cevabı almadı.",
            agent = agent
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn who_can_be_stopped_and_who_asks_when_left_alone() {
        for agent in ["", "Gemini", "Copilot", "OpenCode"] {
            assert!(can_stop(agent), "{agent}");
        }
        for agent in ["Codex", "Cursor", "Qwen"] {
            assert!(!can_stop(agent), "{agent}");
            assert!(not_stopped(agent).contains(agent));
        }
        assert!(asks_when_left("") && asks_when_left("Qwen"));
        assert!(passes_over_ask("Cursor", "mcp__db__drop") && !passes_over_ask("Cursor", "Bash"));
        assert!(!passes_over_ask("", "mcp__db__drop"));
        for agent in ["Codex", "Copilot", "OpenCode"] {
            assert!(!asks_when_left(agent), "{agent}");
        }
    }

    #[test]
    fn each_agent_is_asked_in_the_way_it_has() {
        for level in [Level::Medium, Level::High, Level::Critical] {
            assert_eq!(asks("", "cli", Mode::Auto, level, false, false), Asks::Itself);
            assert_eq!(asks("", DESKTOP, Mode::Auto, level, false, false), Asks::Here(DECISION_TIMEOUT));
            for window in ["Gemini", "Antigravity", "MiniMax"] {
                assert_eq!(asks(window, "", Mode::Asks, level, false, false), Asks::InItsWindow, "{window}");
            }
            for none in ["Cursor", "Kiro", "aider"] {
                assert_eq!(asks(none, "", Mode::Asks, level, false, false), Asks::No, "{none}");
            }
            assert_eq!(
                asks("Codex", "", Mode::Asks, level, false, false),
                Asks::No,
                "its sandbox and its own questions"
            );
        }
        // What needs a hold is asked on the island only where a hold can be told
        // from a program's click.
        for agent in ["Copilot", "OpenCode", "Amp", "Crush"] {
            assert_eq!(
                asks(agent, "", Mode::Asks, Level::Medium, false, false),
                Asks::Here(DECISION_TIMEOUT),
                "{agent}"
            );
            let held = if inputguard::vouches_for_holds() { Asks::Here(DECISION_TIMEOUT) } else { Asks::No };
            assert_eq!(asks(agent, "", Mode::Asks, Level::High, false, false), held, "{agent}");
        }
        // OpenCode 2 asks itself where the island can't.
        let itself = if inputguard::vouches_for_holds() { Asks::Here(DECISION_TIMEOUT) } else { Asks::InItsWindow };
        assert_eq!(asks("OpenCode", "", Mode::Asks, Level::Critical, true, false), itself);
        assert_eq!(asks("Kiro", "", Mode::Asks, Level::High, true, false), Asks::No);
        // A bound of the task's is nothing they know of: the island asks in every mode, where it can.
        for agent in ["Vibe", "Goose", "Kimi", "Droid"] {
            assert_eq!(asks(agent, "", Mode::Asks, Level::Low, false, true), Asks::Here(DECISION_TIMEOUT), "{agent}");
            assert_eq!(asks(agent, "", Mode::Asks, Level::Low, false, false), Asks::No, "{agent}");
            assert!(!is_never_asked(agent, "Edit"), "{agent}");
        }
        for agent in ["Devin", "Cursor", "Kiro"] {
            assert_eq!(asks(agent, "", Mode::Asks, Level::Low, false, true), Asks::No, "{agent}");
            assert!(is_never_asked(agent, "Edit"), "{agent}");
        }
        assert!(!is_never_asked("Cursor", "Bash") && !is_never_asked("Cursor", "mcp__db__query"), "its own requests");
        assert!(is_never_asked("Devin", "Bash") && !is_never_asked("Amp", "Bash"));
        // An older plugin of Amp's tells of it afterwards, and nobody else's.
        assert!(is_told_afterwards("Amp", "Bash") && is_told_afterwards("Kiro", "Bash"));
        assert!(!is_told_afterwards("Oh My Pi", "Bash") && !is_told_afterwards("Cursor", "Bash"));
    }

    /// Whoever can be told something from the phone has a hook that can refuse a call.
    #[test]
    fn who_can_t_be_held_is_only_shown_on_the_phone() {
        for agent in ["", "Claude Code", "Codex", "Gemini", "OpenCode", "Goose", "Grok"] {
            assert!(can_be_held(agent), "{agent}");
        }
        for agent in ["Cursor", "Amp", "Antigravity", "Kiro", "Devin", "Auggie", "aider", "Claude"] {
            assert!(!can_be_held(agent), "{agent}");
        }
    }

    /// A word from the phone goes only to an agent whose every HIGH and CRITICAL call waits for somebody here, or is refused.
    #[test]
    fn only_who_is_held_for_sure_hears_from_the_phone() {
        for agent in ["Oh My Pi", "DeepSeek Harness"] {
            assert!(can_be_held(agent), "{agent}");
        }
        let papers = ["Crush", "Junie", "Trae", "Qoder", "Droid", "Antigravity"];
        for agent in ["Hermes", "Cline", "MiniMax", "Deep Agents", "Amp"].into_iter().chain(papers) {
            assert!(!can_be_held(agent), "{agent}");
        }
        let vouched = inputguard::vouches_for_holds();
        for row in ROWS.iter().filter(|row| HELD.contains(&row.name)) {
            // With a bound crossed, as such a call does, there is somebody to ask in every mode. Where nobody vouches for a
            // hold here it is refused (`refused_for_the_phone` in pipe.rs), or the agent asks in its own window.
            for mode in [Mode::Asks, Mode::Auto, Mode::Never] {
                let asked = asks(row.name, "cli", mode, Level::Critical, false, true);
                let needs_time = matches!(row.provider, Some(Provider::Qwen | Provider::Codex));
                assert!(asked != Asks::No || !vouched || needs_time, "{} {mode:?}", row.name);
            }
            assert!(row.way != Way::No && !is_never_asked(row.name, "Bash"), "{}", row.name);
            assert!(!is_told_afterwards(row.name, "Bash"), "{}", row.name);
        }
        assert!(HELD.iter().all(|name| known(name).is_some()), "by the names their sessions carry");
        // Who is new is out until somebody has looked.
        let (held, all) = (ROWS.iter().filter(|row| can_be_held(row.name)).count(), ROWS.len());
        assert_eq!((held, all), (HELD.len(), 33), "a new agent: can every HIGH call of it be asked about or refused?");
    }

    #[test]
    fn what_an_agent_asks_by_itself_is_not_always_heard_of() {
        for notice in ["Copilot", "Grok", "CodeBuddy", "Vibe", "Trae"] {
            assert!(tells(notice) == Tells::Notice, "{notice}");
        }
        for silent in ["Command Code", "Goose", "Droid", "Auggie", "Junie"] {
            assert!(tells(silent) == Tells::Nothing, "{silent}");
        }
        for request in
            ["", "Codex", "Qwen", "Gemini", "OpenCode", "Kilo", "Pi", "ZCode", "Kimi", "Qoder", "Kiro", "Devin"]
        {
            assert!(tells(request) == Tells::Request, "{request}");
        }
    }

    /// Those that came after OpenCode.
    #[test]
    fn the_newer_agents_are_asked_in_the_way_each_of_them_has() {
        let held = if inputguard::vouches_for_holds() { Asks::Here(DECISION_TIMEOUT) } else { Asks::No };
        let of = |agent: &str, mode| asks(agent, "", mode, Level::High, false, false);
        for mode in [Mode::Asks, Mode::Auto, Mode::Never] {
            assert_eq!(of("ZCode", mode), Asks::Itself);
            assert_eq!(of("Grok", mode), Asks::InItsWindow);
            for agent in ["CodeBuddy", "Qoder"] {
                assert_eq!(of(agent, mode), if held == Asks::No { Asks::InItsWindow } else { held }, "{agent}");
            }
            for agent in ["Kilo", "MiMo", "Pi"] {
                assert_eq!(of(agent, mode), held, "{agent}");
            }
            for agent in ["Kiro", "Devin", "Auggie"] {
                assert_eq!(of(agent, mode), Asks::No, "{agent}");
            }
            // Asked by themselves where they ask: one question for one call.
            for agent in ["Kimi", "Vibe", "Command Code", "Goose", "Droid"] {
                assert_eq!(of(agent, mode), if mode == Mode::Asks { Asks::No } else { held }, "{agent}");
            }
        }
        for (name, connection) in
            [("", "claude"), ("Command Code", "commandcode"), ("MiMo", "mimo"), ("my-tool", "my-tool")]
        {
            assert_eq!(connection_of(name), connection);
        }
        // Whoever has a connection has a name for its sessions.
        for provider in Provider::all() {
            assert!(ROWS.iter().any(|row| row.provider == Some(provider)), "{provider:?}");
        }
        assert!(who_asks("ZCode", "terminal").contains("ZCode") && !who_asks("ZCode", "terminal").contains("terminal"));
    }

    /// Nobi's own plugins for these say of each call whether the agent can be had to ask.
    #[test]
    fn a_plugin_has_its_agent_ask_where_it_can() {
        let vouched = inputguard::vouches_for_holds();
        let of = |agent: &str, mode, can_ask| asks(agent, "", mode, Level::High, can_ask, false);
        for (agent, time) in [("Oh My Pi", PLUGIN), ("DeepSeek Harness", DECISION_TIMEOUT)] {
            // In its window and on the island at once, for as long as somebody takes, on Linux too.
            assert_eq!(of(agent, Mode::Asks, true), Asks::Itself, "{agent}");
            // With nobody to ask there, the island holds it for the time the plugin has.
            assert_eq!(of(agent, Mode::Asks, false), if vouched { Asks::Here(time) } else { Asks::No }, "{agent}");
            assert_eq!(asks(agent, "", Mode::Asks, Level::Medium, false, false), Asks::Here(time), "{agent}");
            assert!(can_stop(agent) && stops(agent).before && stops(agent).after, "{agent}");
        }
        // Hermes asks by itself about some calls: one question for one call.
        assert_eq!(of("Hermes", Mode::Asks, true), Asks::No);
        for mode in [Mode::Auto, Mode::Never] {
            let itself = if vouched { Asks::Here(PLUGIN) } else { Asks::InItsWindow };
            assert_eq!(of("Hermes", mode, true), itself, "{mode:?}");
            assert_eq!(of("Hermes", mode, false), if vouched { Asks::Here(PLUGIN) } else { Asks::No }, "{mode:?}");
        }
        assert!(!can_stop("Hermes") && tells("Hermes") == Tells::Request);
        // The relay waits a little longer than the island, and both end before the plugin's time does.
        assert!(PLUGIN + Duration::from_secs(5 + 2) < Duration::from_secs(30));
    }

    #[test]
    fn the_agents_of_4_9_1_are_asked_in_the_way_each_of_them_has() {
        let vouched = inputguard::vouches_for_holds();
        let held = if vouched { Asks::Here(DECISION_TIMEOUT) } else { Asks::No };
        let of = |agent: &str, mode| asks(agent, "", mode, Level::High, false, false);
        for mode in [Mode::Asks, Mode::Auto, Mode::Never] {
            assert_eq!(of("Crush", mode), held);
            for agent in ["Junie", "Trae"] {
                assert_eq!(of(agent, mode), if vouched { held } else { Asks::InItsWindow }, "{agent}");
            }
            // Told to allow everything it asks nobody, and runs its hooks for a request all the same.
            assert_eq!(of("Deep Agents", mode), if mode == Mode::Never { held } else { Asks::Itself }, "{mode:?}");
            assert_eq!(is_no_question("Deep Agents", mode), mode == Mode::Never);
            assert!(!is_no_question("", mode) && !is_no_question("Qwen", mode));
        }
        assert!(asks_when_left("Junie") && asks_when_left("Trae") && !asks_when_left("Crush"));
        for agent in ["MiniMax", "Deep Agents", "Crush", "Junie", "Trae"] {
            assert!(!can_stop(agent), "{agent}: a request of its is not answered with an end of the turn");
        }
        assert!(stops("MiniMax").before && stops("Crush").after && stops("Junie").before && !stops("Junie").after);
        assert!(stops("Antigravity").after && !stops("Antigravity").before && stops("Amp").before);
        // Cline's plugin has three seconds: nobody can be asked in them, and its turn ends all the same.
        assert!(of("Cline", Mode::Asks) == Asks::No && is_never_asked("Cline", "Bash") && !can_stop("Cline"));
        assert!(stops("Cline").before && stops("Cline").after);
    }

    #[test]
    fn what_takes_over_is_named_in_the_history() {
        assert_eq!(host_of("Cursor", ""), "cursor");
        assert_eq!(host_of("", DESKTOP), "app");
        assert_eq!(host_of("", "cli"), "terminal");
        assert_eq!(host_of("Codex", ""), "terminal");
        let one_of = |said: String, texts: [&str; 2]| assert!(texts.contains(&said.as_str()), "{said}");
        one_of(who_asks("Cursor", "cursor"), ["Cursor asked the user itself", "Cursor kullanıcıya kendisi sordu"]);
        one_of(who_asks("", "app"), ["the Claude app asked", "Claude uygulaması sordu"]);
        one_of(who_asks("Codex", "terminal"), ["Codex asked in the terminal", "Codex terminalde sordu"]);
        one_of(who_asks("", "terminal"), ["Claude Code asked in the terminal", "Claude Code terminalde sordu"]);
        for allowed in [true, false] {
            assert!(undelivered("", allowed).contains("Claude Code"));
            assert!(undelivered("Qwen", allowed).contains("Qwen"));
        }
        assert!(left_to_agent("aider").contains("aider"));
    }
}
