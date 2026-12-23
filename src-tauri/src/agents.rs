//! What each agent can be made to do, and what to call the one that asks instead.
//!
//! An agent is named as its sessions are (`agent_name` in hook/src/main.rs): ""
//! for Claude Code, "Codex", "Cursor", "Qwen", "Copilot", "OpenCode", "Gemini",
//! and whatever a tool calls itself. What stands here about them was tried with
//! the real thing (docs/install.md names the versions).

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

/// How `agent` can be made to ask about a call of `level`. A hold on the island
/// needs a platform that vouches for one: on Linux what is HIGH is decided by the
/// agent's own question, or, where it has none, not at all.
///
/// Codex runs what it doesn't ask about in its sandbox, and asks again to leave it:
/// two questions for one command. So it is held only where it was told not to ask.
///
/// `can_ask`: its plugin says that it can be made to ask itself (OpenCode 2).
pub fn asks(agent: &str, entrypoint: &str, mode: Mode, level: Level, can_ask: bool) -> Asks {
    let here = level <= Level::Medium || inputguard::vouches_for_holds();
    let patient = |provider| agent_hooks::patience(provider, "PreToolUse") >= WORTH_IT;
    match agent {
        "" if entrypoint == DESKTOP => Asks::Here(DECISION_TIMEOUT),
        "" => Asks::Itself,
        "Gemini" => Asks::InItsWindow,
        "Qwen" if here && patient(Provider::Qwen) => Asks::Here(QWEN),
        "Qwen" => Asks::InItsWindow,
        "Codex" if here && mode != Mode::Asks && patient(Provider::Codex) => Asks::Here(DECISION_TIMEOUT),
        "Copilot" | "OpenCode" if here => Asks::Here(DECISION_TIMEOUT),
        "OpenCode" if can_ask => Asks::InItsWindow,
        _ => Asks::No,
    }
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
    matches!(agent, "" | "Qwen")
}

/// Whether the agent makes the call when it is told to ask: Cursor, about a call to an MCP
/// server in its Auto-review mode (only a no counts there, as its makers say themselves).
pub fn passes_over_ask(agent: &str, tool: &str) -> bool {
    agent == "Cursor" && tool.starts_with("mcp__")
}

/// Whether "Deny and stop" can end the agent's turn. Codex and Qwen Code go on
/// with the reason, and Cursor's permission answer has no field for it.
pub fn can_stop(agent: &str) -> bool {
    !matches!(agent, "Codex" | "Cursor" | "Qwen")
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
            assert_eq!(asks("", "cli", Mode::Auto, level, false), Asks::Itself);
            assert_eq!(asks("", DESKTOP, Mode::Auto, level, false), Asks::Here(DECISION_TIMEOUT));
            assert_eq!(asks("Gemini", "", Mode::Asks, level, false), Asks::InItsWindow);
            for none in ["Cursor", "Amp", "Antigravity", "aider"] {
                assert_eq!(asks(none, "", Mode::Asks, level, false), Asks::No, "{none}");
            }
            assert_eq!(asks("Codex", "", Mode::Asks, level, false), Asks::No, "its sandbox and its own questions");
        }
        // What needs a hold is asked on the island only where a hold can be told
        // from a program's click.
        for agent in ["Copilot", "OpenCode"] {
            assert_eq!(asks(agent, "", Mode::Asks, Level::Medium, false), Asks::Here(DECISION_TIMEOUT), "{agent}");
            let held = if inputguard::vouches_for_holds() { Asks::Here(DECISION_TIMEOUT) } else { Asks::No };
            assert_eq!(asks(agent, "", Mode::Asks, Level::High, false), held, "{agent}");
        }
        // OpenCode 2 asks itself where the island can't.
        let itself = if inputguard::vouches_for_holds() { Asks::Here(DECISION_TIMEOUT) } else { Asks::InItsWindow };
        assert_eq!(asks("OpenCode", "", Mode::Asks, Level::Critical, true), itself);
        assert_eq!(asks("Amp", "", Mode::Asks, Level::High, true), Asks::No);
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
