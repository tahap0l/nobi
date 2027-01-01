//! The agents that can be started from the island: what their program is called, and how it takes the first message and
//! the files that go with it. Another one is another line here, if its program goes on in the terminal once it has
//! answered: `the_table_holds_nothing_a_shell_would_read` says what may stand in it.

/// How a program is told the first message.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Takes {
    /// As its last argument.
    Last,
    /// After these words. As an argument alone it would be answered, and that would be all.
    After(&'static [&'static str]),
    /// From its standard input, and what follows from the keyboard.
    Piped,
}

/// How it is told of a file.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Hands {
    /// `@` and the path, wherever that leads: what is in the file goes along with the message.
    Mentions,
    /// The same, of a file in the folder it works in and of no other.
    MentionsInside,
    /// The path alone, and it opens the file itself.
    Names,
    /// The same, and it wouldn't open one that is elsewhere without being allowed to.
    NamesInside,
    /// After this option.
    Option(&'static str),
}

impl Hands {
    /// Whether the file has to be in the folder the agent works in.
    pub fn inside(self) -> bool {
        matches!(self, Self::MentionsInside | Self::NamesInside)
    }
}

/// What an agent makes of a message, beyond what `clean_prompt` keeps from all of them.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reads {
    AsItIs,
    /// It leaves one in its box whose last word looks as if there was more to come (`@src/cart`, `/init`).
    WaitsForMore,
    /// One that begins with `@` is the path of a file to it.
    PathsFirst,
    /// It takes the space in front away, and runs what begins with `!` then.
    Trims,
}

pub struct Agent {
    /// As in Settings (`agent_hooks::Provider`).
    pub id: &'static str,
    pub program: &'static str,
    pub takes: Takes,
    /// What it is started with where there is no message for it.
    pub bare: &'static [&'static str],
    pub files: Hands,
    pub pictures: Hands,
    pub reads: Reads,
    /// The word that takes up a session of before, with its number behind it. None where nobody has tried that.
    pub again: Option<&'static str>,
}

impl Agent {
    /// As its sessions are called on the island.
    pub fn name(&self) -> &'static str {
        crate::agents::name_of(self.id)
    }

    /// A program in a console window of its own gets no pipe with it (Windows).
    pub fn starts_here(&self) -> bool {
        !cfg!(windows) || self.takes != Takes::Piped
    }

    /// The message in the way that this agent reads all of it, and nothing in it as a command.
    pub fn told(&self, mut message: String) -> String {
        match self.reads {
            Reads::WaitsForMore if !message.is_empty() => message.push(' '),
            Reads::PathsFirst if message.starts_with('@') => message.insert(0, ' '),
            Reads::Trims if message.trim_start().starts_with('!') => message.insert(0, '>'),
            _ => {}
        }
        message
    }
}

/// The user's ssh, which takes them to a machine of theirs (`launch::to_machine`). No agent, and none that is offered.
pub static SSH: Agent = Agent {
    id: "ssh",
    program: "ssh",
    takes: Takes::Last,
    bare: &[],
    files: Hands::NamesInside,
    pictures: Hands::NamesInside,
    reads: Reads::AsItIs,
    again: None,
};

const fn agent(id: &'static str, program: &'static str, takes: Takes) -> Agent {
    let (files, pictures) = (Hands::NamesInside, Hands::NamesInside);
    Agent { id, program, takes, bare: &[], files, pictures, reads: Reads::AsItIs, again: None }
}

/// In the order they are shown in. Each was tried with its program, but for Cursor's and Amp, which start for nobody who
/// isn't signed in: those are by their documents. Of the others that Nobi connects Kimi Code takes a message only to
/// answer it and end, ZCode's window is an app of its own, and the rest nobody has tried here.
pub const AGENTS: [Agent; 15] = [
    Agent {
        files: Hands::Mentions,
        pictures: Hands::Mentions,
        again: Some("--resume"),
        ..agent("claude", "claude", Takes::Last)
    },
    Agent {
        files: Hands::Names,
        pictures: Hands::Option("-i"),
        again: Some("resume"),
        ..agent("codex", "codex", Takes::Last)
    },
    // It passes over a picture it is told of with `@`, and opens the same one by its path.
    Agent { files: Hands::MentionsInside, ..agent("gemini", "gemini", Takes::After(&["-i"])) },
    agent("cursor", "cursor-agent", Takes::Last),
    Agent { reads: Reads::WaitsForMore, ..agent("opencode", "opencode", Takes::After(&["--prompt"])) },
    Agent {
        files: Hands::MentionsInside,
        pictures: Hands::MentionsInside,
        ..agent("copilot", "copilot", Takes::After(&["-i"]))
    },
    Agent {
        files: Hands::MentionsInside,
        pictures: Hands::MentionsInside,
        ..agent("qwen", "qwen", Takes::After(&["-i"]))
    },
    agent("amp", "amp", Takes::Piped),
    agent("grok", "grok", Takes::Last),
    Agent {
        bare: &["session"],
        reads: Reads::Trims,
        ..agent("goose", "goose", Takes::After(&["run", "--interactive", "--text"]))
    },
    Agent { reads: Reads::WaitsForMore, ..agent("kilo", "kilo", Takes::After(&["--prompt"])) },
    Agent { reads: Reads::PathsFirst, ..agent("pi", "pi", Takes::Last) },
    agent("vibe", "vibe", Takes::Last),
    agent("codebuddy", "codebuddy", Takes::Last),
    agent("commandcode", "command-code", Takes::Last),
];

pub fn by_id(id: &str) -> Option<&'static Agent> {
    AGENTS.iter().find(|agent| agent.id == id)
}

/// By the name its process has.
pub fn by_program(program: &str) -> Option<&'static Agent> {
    AGENTS.iter().find(|agent| agent.program == program)
}

/// Where its maker says how it is installed, for those most people begin with.
pub fn page(id: &str) -> Option<&'static str> {
    use crate::mind::{makers, Who};
    match id {
        "claude" => makers::page(Who::Claude),
        "codex" => makers::page(Who::Codex),
        "gemini" => Some("https://geminicli.com/docs/get-started/installation/"),
        _ => None,
    }
}

/// Those on this computer. Claude Code counts by its own folder, too: it may be where only the user's shell finds it.
pub fn here() -> Vec<&'static Agent> {
    let here = |agent: &&Agent| {
        crate::found::program_of(agent.id, agent.program).is_some()
            || agent.id == "claude" && crate::found::agent(agent.id, &crate::hooks::settings_path())
    };
    AGENTS.iter().filter(|agent| agent.starts_here()).filter(here).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The program and the options go into a shell's script as they stand here.
    #[test]
    fn the_table_holds_nothing_a_shell_would_read() {
        let plain = |word: &str| {
            !word.is_empty() && word.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
        };
        for agent in &AGENTS {
            assert!(plain(agent.program) && !agent.program.starts_with('-'), "{}", agent.id);
            assert!(agent.bare.iter().chain(&agent.again).all(|word| plain(word)), "{}", agent.id);
            let mut options = Vec::new();
            if let Takes::After(words) = agent.takes {
                assert!(words.iter().all(|word| plain(word)), "{}", agent.id);
                options.push(*words.last().unwrap());
            }
            for hands in [agent.files, agent.pictures] {
                if let Hands::Option(option) = hands {
                    options.push(option);
                }
            }
            assert!(options.iter().all(|option| plain(option) && option.starts_with('-')), "{}", agent.id);
            // The name goes into a file's name on macOS.
            assert!(agent.name().chars().all(|c| c.is_ascii_alphanumeric() || c == ' '), "{}", agent.id);
        }
    }

    #[test]
    fn every_agent_is_found_by_its_id_and_its_program() {
        for agent in &AGENTS {
            // A connection of Nobi's, by the name its sessions have.
            let connected = crate::agent_hooks::Provider::all().any(|provider| provider.name() == agent.id);
            assert!(agent.id == "claude" || connected, "{}", agent.id);
            assert_eq!(crate::agents::connection_of(if agent.id == "claude" { "" } else { agent.name() }), agent.id);
            assert_eq!(by_id(agent.id).map(|a| a.program), Some(agent.program));
            assert_eq!(by_program(agent.program).map(|a| a.id), Some(agent.id));
        }
        assert!(by_id("nobody").is_none() && by_program("bash").is_none());
    }
}
