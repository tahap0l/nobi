//! Every agent the relay knows, a row each: how it is answered, and in which words it is
//! asked to ask, refused a call, told something and sent on.
//!
//! What stands here was tried with the real thing, or, where a row says so, read in its
//! maker's own documents (docs/install.md names the versions). How an agent spells its
//! events is in `agents.rs` and `spelling.rs`; what the app makes of all this is in its own
//! table (src-tauri/src/agents.rs), and what is written into the agent's files in a third
//! place (src-tauri/src/agent_hooks.rs).

use std::time::Duration;

use crate::agents::{self, Names, Read};
use crate::mode::{self, Look};
use crate::spelling::{self, Spells};
use crate::{AGENT_PREFIX, DECISION_BUDGET, QWEN_BUDGET};

/// How a request of the agent's own is answered.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Answer {
    /// Not at all: no hook can. It is shown, and the agent asks.
    Shown,
    /// It has none that comes here. The word before a call is all there is.
    Word,
    /// As Claude Code reads it, with the end of the turn and a changed input.
    Claude,
    /// The same without what ends the turn, which these don't take.
    Plain,
    /// Cursor's `permission`.
    Cursor,
    /// `decision: approve` or `block`, with the message as the reason.
    Devin,
    /// Nobi's own plugin reads the answer as it is.
    Plugin,
}

/// How the agent is told to ask the user itself about a call it is about to make.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Ask {
    /// There is no way to.
    No,
    /// `permissionDecision: ask`.
    Claude,
    /// `decision: ask`, with the words its window shows.
    Gemini,
    Plugin,
}

/// How a call is refused before it is made.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Deny {
    No,
    /// `permissionDecision: deny`, and `continue: false` where the turn is to end.
    Claude,
    /// `permissionDecision: deny` alone: more beside it is ignored, or spoils it.
    Plain,
    Gemini,
    Copilot,
    /// `decision: deny` or `block`, whichever word it has for that.
    Decision(&'static str),
    /// Cline's `cancel`, which ends the turn as well; the agent isn't told why.
    Cancel,
    Plugin,
}

/// How a word lets a call through that the agent would ask about.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Allow {
    /// It does not: whatever the agent would ask, it still does.
    No,
    Copilot,
    /// `permissionDecision: allow`.
    Claude,
}

/// How the agent is told something beside a call's result.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Tell {
    No,
    /// `additionalContext`, under the name of the event, or of this one.
    Hook(Option<&'static str>),
    /// `additionalContext` with nothing around it.
    Bare,
    /// The same as Claude Code's in Mistral Vibe's spelling.
    Vibe,
    /// Cline's `contextModification`.
    Cline,
    Plugin,
}

/// How a word after a call ends the turn.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Halt {
    No,
    /// `continue: false`.
    Claude,
    /// Cline's `cancel`.
    Cancel,
}

/// How the agent is made to go on as its turn ends.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum End {
    No,
    /// `additionalContext` for `Stop`.
    Claude,
    /// `decision: block` or `deny`, whichever word it has for that, with the message as
    /// the reason.
    Decision(&'static str),
    /// `permissionDecision: deny`, though there is no permission in it.
    Kimi,
    Plugin,
}

/// Where a call's result says that a command failed, for an agent with no event for it.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Failed {
    /// It has one, or says nothing of it.
    No,
    /// Its exit code comes after these words in the result.
    After(&'static str),
}

pub struct Row {
    /// What its hook's command calls it: `nobi-hook codex Stop`.
    pub tag: &'static str,
    /// The name its sessions carry (`agent_name`); Claude Code's carry none.
    pub name: &'static str,
    /// Its names for the events, with Claude Code's.
    pub events: Names,
    /// What a list can say of its other words.
    pub spells: Spells,
    /// Puts what else it spells another way into Claude Code's words.
    pub read: Read,
    /// Where the mode is found it works in, when its events don't say.
    pub mode: Option<Look>,
    /// The variable with the project's folder, when its events don't say.
    pub folder: Option<&'static str>,
    pub answer: Answer,
    /// How long a request may wait for an answer.
    pub patience: Duration,
    pub ask: Ask,
    pub deny: Deny,
    pub allow: Allow,
    pub tell: Tell,
    pub halt: Halt,
    pub end: End,
    /// It reads its hook's output as JSON: nothing to say is an empty object.
    pub braces: bool,
    pub failed: Failed,
}

/// An agent that is only shown.
const SHOWN: Row = Row {
    tag: "",
    name: "",
    events: &[],
    spells: spelling::AS_CLAUDE,
    read: agents::renamed,
    mode: None,
    folder: None,
    answer: Answer::Shown,
    patience: DECISION_BUDGET,
    ask: Ask::No,
    deny: Deny::No,
    allow: Allow::No,
    tell: Tell::No,
    halt: Halt::No,
    end: End::No,
    braces: false,
    failed: Failed::No,
};

pub const ROWS: &[Row] = &[
    Row {
        tag: "claude",
        read: agents::claude_event,
        answer: Answer::Claude,
        ask: Ask::Claude,
        deny: Deny::Claude,
        tell: Tell::Hook(None),
        halt: Halt::Claude,
        end: End::Claude,
        ..SHOWN
    },
    Row {
        tag: "codex",
        name: "Codex",
        // It fails an answer that asks to interrupt, and runs the call when `continue`
        // stands beside a deny.
        answer: Answer::Plain,
        deny: Deny::Plain,
        tell: Tell::Hook(None),
        end: End::Decision("block"),
        ..SHOWN
    },
    Row {
        tag: "cursor",
        name: "Cursor",
        events: agents::CURSOR_EVENTS,
        read: agents::cursor_event,
        answer: Answer::Cursor,
        ..SHOWN
    },
    Row {
        tag: "gemini",
        name: "Gemini",
        events: agents::GEMINI_EVENTS,
        read: agents::gemini_event,
        ask: Ask::Gemini,
        deny: Deny::Gemini,
        tell: Tell::Hook(Some("AfterTool")),
        halt: Halt::Claude,
        end: End::Decision("deny"),
        braces: true,
        failed: Failed::After("\nExit Code: "),
        ..SHOWN
    },
    Row {
        tag: "qwen",
        name: "Qwen",
        read: agents::qwen_event,
        // Asked to end its turn as well, it goes on all the same.
        answer: Answer::Plain,
        patience: QWEN_BUDGET,
        ask: Ask::Claude,
        deny: Deny::Plain,
        tell: Tell::Hook(None),
        halt: Halt::Claude,
        end: End::Decision("block"),
        ..SHOWN
    },
    Row {
        tag: "copilot",
        name: "Copilot",
        read: agents::copilot_event,
        // Its one hook runs before every call, asked about or not.
        answer: Answer::Word,
        deny: Deny::Copilot,
        allow: Allow::Copilot,
        tell: Tell::Bare,
        end: End::Decision("block"),
        failed: Failed::After(" completed with exit code "),
        ..SHOWN
    },
    Row { tag: "antigravity", name: "Antigravity", read: agents::antigravity_event, braces: true, ..SHOWN },
    Row { tag: "amp", name: "Amp", ..SHOWN },
    Row { tag: "opencode", name: "OpenCode", ..PLUGIN },
    // OpenCode's plugin under another name: both programs were made from it.
    Row { tag: "kilo", name: "Kilo", ..PLUGIN },
    Row { tag: "mimo", name: "MiMo", ..PLUGIN },
    // Its extension speaks as OpenCode's plugin does. Pi asks about nothing by itself.
    Row {
        tag: "pi",
        name: "Pi",
        spells: spelling::PI,
        read: spelling::pi,
        answer: Answer::Word,
        ask: Ask::No,
        ..PLUGIN
    },
    Row {
        tag: "codebuddy",
        name: "CodeBuddy",
        spells: spelling::CODEBUDDY,
        read: spelling::codebuddy,
        answer: Answer::Plain,
        // Asked in its own window then, with no request that comes here.
        ask: Ask::Claude,
        deny: Deny::Claude,
        tell: Tell::Hook(None),
        end: End::Decision("block"),
        ..SHOWN
    },
    Row {
        tag: "zcode",
        name: "ZCode",
        spells: spelling::ZCODE,
        read: spelling::spelled,
        answer: Answer::Plain,
        // It becomes a request, in `yolo` too.
        ask: Ask::Claude,
        deny: Deny::Plain,
        tell: Tell::Hook(None),
        end: End::Decision("block"),
        ..SHOWN
    },
    Row {
        tag: "grok",
        name: "Grok",
        spells: spelling::GROK,
        read: spelling::grok,
        // It says that it asks and not about what, and takes no answer.
        answer: Answer::Word,
        ask: Ask::Claude,
        deny: Deny::Claude,
        tell: Tell::Hook(None),
        halt: Halt::Claude,
        end: End::Decision("block"),
        ..SHOWN
    },
    Row {
        tag: "kimi",
        name: "Kimi",
        spells: spelling::KIMI,
        read: spelling::kimi,
        mode: Some(mode::kimi),
        // Its requests are told, with all that is in them, and take no answer.
        deny: Deny::Plain,
        end: End::Kimi,
        ..SHOWN
    },
    Row {
        tag: "vibe",
        name: "Vibe",
        events: spelling::VIBE_EVENTS,
        spells: spelling::VIBE,
        read: spelling::vibe,
        mode: Some(mode::vibe),
        answer: Answer::Word,
        deny: Deny::Decision("deny"),
        tell: Tell::Vibe,
        end: End::Decision("deny"),
        ..SHOWN
    },
    Row {
        tag: "commandcode",
        name: "Command Code",
        spells: spelling::COMMAND_CODE,
        read: spelling::spelled,
        // Its own question comes before its hook.
        answer: Answer::Word,
        deny: Deny::Plain,
        tell: Tell::Hook(None),
        halt: Halt::Claude,
        end: End::Decision("block"),
        ..SHOWN
    },
    Row {
        tag: "goose",
        name: "Goose",
        spells: spelling::GOOSE,
        read: spelling::goose,
        mode: Some(mode::goose),
        answer: Answer::Word,
        deny: Deny::Decision("block"),
        end: End::Decision("block"),
        ..SHOWN
    },
    Row {
        tag: "cline",
        name: "Cline",
        events: spelling::CLINE_EVENTS,
        spells: spelling::CLINE,
        read: spelling::cline,
        answer: Answer::Word,
        deny: Deny::Cancel,
        tell: Tell::Cline,
        halt: Halt::Cancel,
        ..SHOWN
    },
    // The rest by their makers' documents: they need an account to be tried.
    Row {
        tag: "qoder",
        name: "Qoder",
        read: spelling::spelled,
        answer: Answer::Plain,
        ask: Ask::Claude,
        deny: Deny::Plain,
        tell: Tell::Hook(None),
        end: End::Decision("block"),
        ..SHOWN
    },
    Row {
        tag: "kiro",
        name: "Kiro",
        spells: spelling::KIRO,
        read: spelling::spelled,
        // How its hook before a call says no isn't written down. Its requests are answered.
        answer: Answer::Plain,
        tell: Tell::Hook(None),
        ..SHOWN
    },
    Row {
        tag: "devin",
        name: "Devin",
        events: spelling::DEVIN_EVENTS,
        spells: spelling::DEVIN,
        read: spelling::spelled,
        folder: Some("DEVIN_PROJECT_DIR"),
        answer: Answer::Devin,
        deny: Deny::Decision("block"),
        tell: Tell::Hook(None),
        end: End::Decision("block"),
        ..SHOWN
    },
    Row {
        tag: "droid",
        name: "Droid",
        spells: spelling::DROID,
        read: spelling::spelled,
        // No request of its own comes here, but a yes before the call spares its question.
        answer: Answer::Word,
        deny: Deny::Plain,
        allow: Allow::Claude,
        tell: Tell::Hook(None),
        end: End::Decision("block"),
        ..SHOWN
    },
    Row {
        tag: "auggie",
        name: "Auggie",
        events: spelling::AUGGIE_EVENTS,
        spells: spelling::AUGGIE,
        read: spelling::spelled,
        answer: Answer::Word,
        deny: Deny::Plain,
        tell: Tell::Hook(None),
        ..SHOWN
    },
];

/// Cursor's app running the hooks in Claude Code's file, by its documents: it reads their
/// answers in Claude Code's words, but passes over the one that asks.
pub const CURSOR_AS_CLAUDE: &Row = &Row {
    tag: "cursor-app",
    name: "Cursor",
    events: spelling::CURSOR_APP_EVENTS,
    spells: spelling::CURSOR_APP,
    read: spelling::cursor_app,
    answer: Answer::Word,
    deny: Deny::Plain,
    tell: Tell::Hook(None),
    ..SHOWN
};

/// An agent that Nobi's own plugin speaks for: it does what the word says, all of it.
const PLUGIN: Row = Row {
    read: agents::opencode_event,
    answer: Answer::Plugin,
    ask: Ask::Plugin,
    deny: Deny::Plugin,
    tell: Tell::Plugin,
    halt: Halt::Claude,
    end: End::Plugin,
    ..SHOWN
};

/// Any other tool, under the name it gave itself (`nobi-hook --agent <name>`).
const OTHER: &Row = &SHOWN;

/// The row for a word on the relay's command line. None where the first word is no agent's.
pub fn tagged(word: &str) -> Option<&'static Row> {
    ROWS.iter().find(|row| row.tag == word)
}

/// The row of a provider: a tag, or `agent:<name>`.
pub fn row(provider: &str) -> &'static Row {
    if provider == CURSOR_AS_CLAUDE.tag {
        return CURSOR_AS_CLAUDE;
    }
    if provider.starts_with(AGENT_PREFIX) {
        return OTHER;
    }
    tagged(provider).unwrap_or(OTHER)
}

impl Row {
    /// Claude Code's name for an event of its.
    pub fn event<'a>(&self, own: &'a str) -> &'a str {
        self.events.iter().find(|(theirs, _)| *theirs == own).map_or(own, |(_, ours)| ours)
    }

    /// Whether an answer of Nobi's reaches a request of its.
    pub fn takes_decisions(&self) -> bool {
        !matches!(self.answer, Answer::Shown | Answer::Word)
    }

    /// Whether it is given a word on `event`.
    pub fn hears(&self, event: &str) -> bool {
        match event {
            "PreToolUse" => self.deny != Deny::No,
            "PostToolUse" | "PostToolUseFailure" => self.tell != Tell::No || self.halt != Halt::No,
            "Stop" => self.end != End::No,
            _ => false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_agent_has_a_row_of_its_own() {
        for (at, row) in ROWS.iter().enumerate() {
            assert!(!row.tag.is_empty() && (row.tag == "claude") == row.name.is_empty(), "{}", row.tag);
            assert!(!ROWS[at + 1..].iter().any(|other| other.tag == row.tag || other.name == row.name), "{}", row.tag);
            // The app knows a call that is asked about only by its request.
            assert!(row.ask == Ask::No || row.deny != Deny::No, "{}: who can ask can refuse", row.tag);
        }
        // What is told about by a plugin of Nobi's is answered the same way.
        for row in ROWS.iter().filter(|row| row.deny == Deny::Plugin) {
            assert!(row.tell == Tell::Plugin && row.end == End::Plugin, "{}", row.tag);
        }
        assert!(row("agent:aider").name.is_empty() && !row("agent:aider").takes_decisions());
        assert!(tagged("Stop").is_none() && tagged("agent:aider").is_none() && tagged("").is_none());
    }
}
