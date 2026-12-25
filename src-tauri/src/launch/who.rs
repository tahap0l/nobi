//! The agents that can be started from the island: what their program is called, and how it takes the first message and
//! the files that go with it. Another one is another line here, if its program goes on in the terminal once it has
//! answered: `the_table_holds_nothing_a_shell_would_read` says what may stand in it.

/// How a program is told the first message.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Takes {
    /// As its last argument.
    Last,
    /// After this option. As an argument it would be answered, and that would be all.
    After(&'static str),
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

pub struct Agent {
    /// As in Settings (`agent_hooks::Provider`).
    pub id: &'static str,
    /// As its sessions are called on the island.
    pub name: &'static str,
    pub program: &'static str,
    pub takes: Takes,
    pub files: Hands,
    pub pictures: Hands,
    /// It leaves a message in its box whose last word looks as if there was more to come (`@src/cart`, `/init`).
    pub waits_for_more: bool,
}

impl Agent {
    /// A program in a console window of its own gets no pipe with it (Windows).
    pub fn starts_here(&self) -> bool {
        !cfg!(windows) || self.takes != Takes::Piped
    }
}

const fn agent(id: &'static str, name: &'static str, program: &'static str, takes: Takes) -> Agent {
    let (files, pictures) = (Hands::NamesInside, Hands::NamesInside);
    Agent { id, name, program, takes, files, pictures, waits_for_more: false }
}

/// In the order they are shown in. Each was tried with its program, but for Cursor's and Amp, which start for nobody who
/// isn't signed in: those are by their documents.
pub const AGENTS: [Agent; 8] = [
    Agent {
        files: Hands::Mentions,
        pictures: Hands::Mentions,
        ..agent("claude", "Claude Code", "claude", Takes::Last)
    },
    Agent { files: Hands::Names, pictures: Hands::Option("-i"), ..agent("codex", "Codex", "codex", Takes::Last) },
    // It passes over a picture it is told of with `@`, and opens the same one by its path.
    Agent { files: Hands::MentionsInside, ..agent("gemini", "Gemini", "gemini", Takes::After("-i")) },
    agent("cursor", "Cursor", "cursor-agent", Takes::Last),
    Agent { waits_for_more: true, ..agent("opencode", "OpenCode", "opencode", Takes::After("--prompt")) },
    Agent {
        files: Hands::MentionsInside,
        pictures: Hands::MentionsInside,
        ..agent("copilot", "Copilot", "copilot", Takes::After("-i"))
    },
    Agent {
        files: Hands::MentionsInside,
        pictures: Hands::MentionsInside,
        ..agent("qwen", "Qwen", "qwen", Takes::After("-i"))
    },
    agent("amp", "Amp", "amp", Takes::Piped),
];

pub fn by_id(id: &str) -> Option<&'static Agent> {
    AGENTS.iter().find(|agent| agent.id == id)
}

/// By the name its process has.
pub fn by_program(program: &str) -> Option<&'static Agent> {
    AGENTS.iter().find(|agent| agent.program == program)
}

/// Those on this computer. Claude Code counts by its own folder, too: it may be where only the user's shell finds it.
pub fn here() -> Vec<&'static Agent> {
    let here = |agent: &&Agent| {
        crate::found::program(agent.program).is_some()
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
            let mut options = Vec::new();
            if let Takes::After(option) = agent.takes {
                options.push(option);
            }
            for hands in [agent.files, agent.pictures] {
                if let Hands::Option(option) = hands {
                    options.push(option);
                }
            }
            assert!(options.iter().all(|option| plain(option) && option.starts_with('-')), "{}", agent.id);
            // The name goes into a file's name on macOS.
            assert!(agent.name.chars().all(|c| c.is_ascii_alphanumeric() || c == ' '), "{}", agent.id);
        }
    }

    #[test]
    fn every_agent_is_found_by_its_id_and_its_program() {
        for agent in &AGENTS {
            assert_eq!(by_id(agent.id).map(|a| a.program), Some(agent.program));
            assert_eq!(by_program(agent.program).map(|a| a.id), Some(agent.id));
        }
        assert!(by_id("nobody").is_none() && by_program("bash").is_none());
    }
}
