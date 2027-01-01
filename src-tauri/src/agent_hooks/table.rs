//! The agents Nobi connects, a row each: what they are called, where their hooks lie and
//! in which form, and on which events the relay runs, with the time it gets there.
//!
//! The next agent is a row here and one in hook/src/table.rs, which knows its language.

use std::path::PathBuf;

use super::{codex_home, Provider, Shape};
use crate::whose::{self, home, moved};

pub(super) struct Row {
    pub provider: Provider,
    /// What its hook's command, the pages and the relay call it.
    pub name: &'static str,
    /// What people call it.
    pub title: &'static str,
    pub shape: Shape,
    /// The file each one reads.
    pub file: fn() -> PathBuf,
    /// Its names for the events, and what each may take: in seconds, or in the unit that
    /// the agent reads there. The island asks in the ones that get two minutes.
    pub events: &'static [(&'static str, u64)],
}

/// The agent's own folder: where the variable says, or below the user's. A relative one is
/// ignored: it would be read from wherever the agent starts.
fn folder(variable: &str, below_home: &str) -> PathBuf {
    moved(variable).unwrap_or_else(|| home().join(below_home))
}

/// The folder for a program's settings: `~/.config`, or what the variable says.
fn config() -> PathBuf {
    folder("XDG_CONFIG_HOME", ".config")
}

/// Hermes' folder.
pub(super) fn hermes_home() -> PathBuf {
    folder("HERMES_HOME", ".hermes")
}

/// Trae's folder: the Chinese edition has one of its own, and the other goes by the same pattern.
fn trae_home() -> PathBuf {
    let chinese = home().join(".trae-cn");
    // Of another machine's folders nobody knows here but those that were asked for.
    if !whose::is_far() && chinese.is_dir() {
        chinese
    } else {
        home().join(".trae")
    }
}

pub(super) const ROWS: &[Row] = &[
    Row {
        provider: Provider::Codex,
        name: "codex",
        title: "Codex",
        shape: Shape::Merged,
        file: || codex_home().join("hooks.json"),
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("UserPromptSubmit", 10),
            // The island asks from there about what Codex wouldn't.
            ("PreToolUse", 120),
            ("PostToolUse", 10),
            ("PreCompact", 10),
            ("PostCompact", 10),
            ("PermissionRequest", 120),
            ("Stop", 10),
            ("SubagentStart", 10),
            ("SubagentStop", 10),
            // Escape (since 0.150), and a model that refuses (since 0.180): nothing else
            // tells of them. A Codex that doesn't know a name passes over that entry.
            ("Interrupt", 3),
            ("PreModelRequest", 3),
            ("PostModelRequest", 3),
        ],
    },
    Row {
        provider: Provider::Cursor,
        name: "cursor",
        title: "Cursor",
        shape: Shape::Merged,
        file: || home().join(".cursor").join("hooks.json"),
        events: &[
            ("sessionStart", 10),
            ("sessionEnd", 10),
            ("beforeSubmitPrompt", 10),
            ("beforeShellExecution", 120),
            ("beforeMCPExecution", 120),
            ("afterShellExecution", 10),
            ("afterMCPExecution", 10),
            ("afterAgentResponse", 10),
        ],
    },
    // Milliseconds, as Gemini CLI reads them. The relay waits for a word of
    // the app's here and never for a person, so none of them holds Gemini up.
    Row {
        provider: Provider::Gemini,
        name: "gemini",
        title: "Gemini CLI",
        shape: Shape::Merged,
        // The variable moves the folder `.gemini` lies in.
        file: || moved("GEMINI_CLI_HOME").unwrap_or_else(home).join(".gemini").join("settings.json"),
        events: &[
            ("SessionStart", 10_000),
            ("SessionEnd", 3_000),
            ("BeforeAgent", 10_000),
            ("AfterAgent", 10_000),
            ("BeforeTool", 10_000),
            ("AfterTool", 10_000),
            ("PreCompress", 10_000),
            ("Notification", 10_000),
        ],
    },
    // Seconds, as Qwen Code reads a command hook's timeout. It gives up on
    // one after a minute, whatever stands here.
    Row {
        provider: Provider::Qwen,
        name: "qwen",
        title: "Qwen Code",
        shape: Shape::Merged,
        file: || folder("QWEN_HOME", ".qwen").join("settings.json"),
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("UserPromptSubmit", 10),
            ("PreToolUse", 60),
            ("PostToolUse", 10),
            ("PostToolUseFailure", 10),
            ("PermissionRequest", 60),
            ("Notification", 10),
            ("Stop", 10),
            ("StopFailure", 10),
            ("SubagentStart", 10),
            ("SubagentStop", 10),
            ("PreCompact", 10),
            ("PostCompact", 10),
        ],
    },
    // Seconds (`timeoutSec`). `PermissionRequest` runs before every call that
    // could need one; `PreToolUse` would add nothing to it.
    Row {
        provider: Provider::Copilot,
        name: "copilot",
        title: "Copilot CLI",
        shape: Shape::Owned,
        // Every `*.json` in the folder is loaded; this one is Nobi's.
        file: || folder("COPILOT_HOME", ".copilot").join("hooks").join("nobi.json"),
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 10),
            ("UserPromptSubmit", 10),
            ("PermissionRequest", 120),
            ("PostToolUse", 10),
            ("PostToolUseFailure", 10),
            ("Notification", 10),
            ("Stop", 10),
            ("SubagentStop", 10),
            ("PreCompact", 10),
        ],
    },
    // Seconds. Antigravity's own names; the relay renames them.
    Row {
        provider: Provider::Antigravity,
        name: "antigravity",
        title: "Antigravity",
        shape: Shape::Named,
        file: || home().join(".gemini").join("config").join("hooks.json"),
        events: &[("SessionStart", 10), ("PreInvocation", 10), ("PreToolUse", 10), ("PostToolUse", 10), ("Stop", 10)],
    },
    // What the plugins report, under the names the island knows; the number
    // is unused (neither Amp nor OpenCode puts a limit to its own).
    Row {
        provider: Provider::Amp,
        name: "amp",
        title: "Amp",
        shape: Shape::Owned,
        file: || config().join("amp").join("plugins").join("nobi.ts"),
        events: &[
            ("SessionStart", 0),
            ("UserPromptSubmit", 0),
            ("PreToolUse", 0),
            ("PostToolUse", 0),
            ("PostToolUseFailure", 0),
            ("Stop", 0),
        ],
    },
    Row {
        provider: Provider::Opencode,
        name: "opencode",
        title: "OpenCode",
        shape: Shape::Owned,
        file: || config().join("opencode").join("plugins").join("nobi.js"),
        events: OPENCODES,
    },
    // Made from OpenCode, and loading its plugins from a folder of their own.
    Row {
        provider: Provider::Kilo,
        name: "kilo",
        title: "Kilo Code",
        shape: Shape::Owned,
        file: || config().join("kilo").join("plugins").join("nobi.js"),
        events: OPENCODES,
    },
    Row {
        provider: Provider::Mimo,
        name: "mimo",
        title: "MiMo Code",
        shape: Shape::Owned,
        file: || {
            let own = moved("MIMOCODE_HOME").map(|own| own.join("config"));
            own.unwrap_or_else(|| config().join("mimocode")).join("plugins").join("nobi.js")
        },
        events: OPENCODES,
    },
    Row {
        provider: Provider::Pi,
        name: "pi",
        title: "Pi",
        shape: Shape::Owned,
        file: || folder("PI_CODING_AGENT_DIR", ".pi/agent").join("extensions").join("nobi.js"),
        events: &[
            ("SessionStart", 0),
            ("SessionEnd", 0),
            ("UserPromptSubmit", 0),
            ("PreToolUse", 0),
            ("PostToolUse", 0),
            ("Stop", 0),
        ],
    },
    // It keeps to Pi's variable, too.
    Row {
        provider: Provider::Omp,
        name: "omp",
        title: "Oh My Pi",
        shape: Shape::Owned,
        file: || folder("PI_CODING_AGENT_DIR", ".omp/agent").join("extensions").join("nobi.js"),
        events: PLUGINS,
    },
    // One file for all its profiles.
    Row {
        provider: Provider::Dsh,
        name: "dsh",
        title: "DeepSeek Harness",
        shape: Shape::Led,
        file: || folder("DSH_HOME", ".dsh").join("cordis.patch.yml"),
        events: PLUGINS,
    },
    Row {
        provider: Provider::Hermes,
        name: "hermes",
        title: "Hermes",
        shape: Shape::Led,
        file: || hermes_home().join("config.yaml"),
        events: PLUGINS,
    },
    Row {
        provider: Provider::Cline,
        name: "cline",
        title: "Cline",
        shape: Shape::Owned,
        file: || folder("CLINE_DIR", ".cline").join("plugins").join("nobi.js"),
        events: PLUGINS,
    },
    Row {
        provider: Provider::Grok,
        name: "grok",
        title: "Grok Build CLI",
        shape: Shape::Owned,
        // Every `*.json` in the folder is loaded; this one is Nobi's.
        file: || folder("GROK_HOME", ".grok").join("hooks").join("nobi.json"),
        // It asks in its own window, so nobody is waited for here.
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("UserPromptSubmit", 10),
            ("PreToolUse", 15),
            ("PostToolUse", 10),
            ("PostToolUseFailure", 10),
            ("Notification", 10),
            ("Stop", 10),
            ("StopFailure", 10),
            ("StopCancelled", 3),
            ("SubagentStart", 10),
            ("SubagentStop", 10),
            ("PreCompact", 10),
            ("PostCompact", 10),
        ],
    },
    Row {
        provider: Provider::Codebuddy,
        name: "codebuddy",
        title: "CodeBuddy Code",
        shape: Shape::Merged,
        file: || folder("CODEBUDDY_CONFIG_DIR", ".codebuddy").join("settings.json"),
        events: CLAUDES,
    },
    // Milliseconds. It knows these events and no more.
    Row {
        provider: Provider::Zcode,
        name: "zcode",
        title: "ZCode",
        shape: Shape::Merged,
        file: || home().join(".zcode").join("cli").join("config.json"),
        events: &[
            ("SessionStart", 10_000),
            ("UserPromptSubmit", 10_000),
            ("PreToolUse", 120_000),
            ("PermissionRequest", 120_000),
            ("PostToolUse", 10_000),
            ("PostToolUseFailure", 10_000),
            ("Stop", 10_000),
        ],
    },
    Row {
        provider: Provider::Kimi,
        name: "kimi",
        title: "Kimi Code",
        shape: Shape::Lines,
        file: || folder("KIMI_CODE_HOME", ".kimi-code").join("config.toml"),
        // Its requests are only told, so nobody is waited for there.
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("UserPromptSubmit", 10),
            ("PreToolUse", 120),
            ("PostToolUse", 10),
            ("PostToolUseFailure", 10),
            ("PermissionRequest", 10),
            ("Notification", 10),
            ("Stop", 10),
            ("StopFailure", 10),
            ("Interrupt", 3),
            ("SubagentStart", 10),
            ("SubagentStop", 10),
            ("PreCompact", 10),
            ("PostCompact", 10),
        ],
    },
    Row {
        provider: Provider::Vibe,
        name: "vibe",
        title: "Mistral Vibe",
        shape: Shape::Lines,
        file: || folder("VIBE_HOME", ".vibe").join("hooks.toml"),
        events: &[
            ("session_start", 10),
            ("session_end", 3),
            ("pre_agent", 10),
            ("pre_tool", 120),
            ("post_tool", 10),
            ("notification", 10),
            ("post_agent", 10),
        ],
    },
    // It knows these four.
    Row {
        provider: Provider::Commandcode,
        name: "commandcode",
        title: "Command Code",
        shape: Shape::Merged,
        file: || home().join(".commandcode").join("settings.json"),
        events: &[("SessionStart", 10), ("PreToolUse", 120), ("PostToolUse", 10), ("Stop", 10)],
    },
    Row {
        provider: Provider::Goose,
        name: "goose",
        title: "Goose",
        shape: Shape::Owned,
        // Every folder in there is a plugin; this one is Nobi's.
        file: || home().join(".agents").join("plugins").join("nobi").join("hooks").join("hooks.json"),
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("UserPromptSubmit", 10),
            ("PreToolUse", 120),
            ("PostToolUse", 10),
            ("PostToolUseFailure", 10),
            ("Stop", 10),
        ],
    },
    // Ten seconds are the most it gives a hook.
    Row {
        provider: Provider::Minimax,
        name: "minimax",
        title: "MiniMax Code",
        shape: Shape::Merged,
        file: || folder("MINIMAX_DATA_DIR", ".minimax").join("hooks.json"),
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("UserPromptSubmit", 10),
            ("PreToolUse", 10),
            ("PermissionRequest", 10),
            ("PostToolUse", 10),
            ("Stop", 10),
            ("SubagentStart", 10),
            ("SubagentStop", 10),
            ("PreCompact", 10),
            ("PostCompact", 10),
        ],
    },
    // At each start it complains of a name it doesn't know: these are all it has.
    Row {
        provider: Provider::Deepagents,
        name: "deepagents",
        title: "Deep Agents Code",
        shape: Shape::Merged,
        file: || home().join(".deepagents").join("hooks.json"),
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("UserPromptSubmit", 10),
            ("PreToolUse", 120),
            ("PostToolUse", 10),
            ("PostToolUseFailure", 10),
            ("PermissionRequest", 120),
            ("Notification", 10),
            ("Stop", 10),
            ("SubagentStart", 10),
            ("SubagentStop", 10),
            ("PreCompact", 10),
        ],
    },
    // The rest by their makers' documents.
    Row {
        provider: Provider::Qoder,
        name: "qoder",
        title: "Qoder",
        shape: Shape::Merged,
        file: || home().join(".qoder").join("settings.json"),
        events: CLAUDES,
    },
    Row {
        provider: Provider::Kiro,
        name: "kiro",
        title: "Kiro",
        shape: Shape::Owned,
        // Every `*.json` in the folder is loaded; this one is Nobi's.
        file: || home().join(".kiro").join("hooks").join("nobi.json"),
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("UserPromptSubmit", 10),
            ("PreToolUse", 10),
            ("PermissionRequest", 120),
            ("PostToolUse", 10),
            ("Stop", 10),
        ],
    },
    Row {
        provider: Provider::Devin,
        name: "devin",
        title: "Devin CLI",
        shape: Shape::Merged,
        file: || {
            let own = if whose::is_windows() { folder("APPDATA", "AppData/Roaming") } else { config() };
            own.join("devin").join("config.json")
        },
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("UserPromptSubmit", 10),
            ("PreToolUse", 10),
            ("PermissionRequest", 120),
            ("PostToolUse", 10),
            ("Stop", 10),
            ("PreCompact", 10),
            ("PostCompaction", 10),
        ],
    },
    Row {
        provider: Provider::Droid,
        name: "droid",
        title: "Factory Droid",
        shape: Shape::Merged,
        file: || home().join(".factory").join("settings.json"),
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("UserPromptSubmit", 10),
            ("PreToolUse", 120),
            ("PostToolUse", 10),
            ("Notification", 10),
            ("Stop", 10),
            ("SubagentStop", 10),
            ("PreCompact", 10),
        ],
    },
    // Milliseconds.
    Row {
        provider: Provider::Auggie,
        name: "auggie",
        title: "Auggie",
        shape: Shape::Merged,
        file: || home().join(".augment").join("settings.json"),
        events: &[
            ("SessionStart", 10_000),
            ("SessionEnd", 3_000),
            ("PromptSubmit", 10_000),
            ("PreToolUse", 15_000),
            ("PostToolUse", 10_000),
            ("Notification", 10_000),
            ("Stop", 10_000),
        ],
    },
    // Its own names for the start and the end of a turn. Its requests are only told, so nobody is waited for there.
    Row {
        provider: Provider::Crush,
        name: "crush",
        title: "Crush",
        shape: Shape::Merged,
        file: || config().join("crush").join("crush.json"),
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("TurnStart", 10),
            ("PreToolUse", 120),
            ("PostToolUse", 10),
            ("PostToolUseFailure", 10),
            ("PermissionRequest", 10),
            ("TurnEnd", 10),
            ("StopFailure", 10),
            ("Interrupt", 3),
            ("PreCompact", 10),
            ("PostCompact", 10),
        ],
    },
    // Not its `PermissionRequest`: a hook that says nothing there has allowed the call.
    Row {
        provider: Provider::Junie,
        name: "junie",
        title: "Junie",
        shape: Shape::Merged,
        file: || home().join(".junie").join("config.json"),
        events: &[
            ("SessionStart", 10),
            ("SessionEnd", 3),
            ("UserPromptSubmit", 10),
            ("PreToolUse", 120),
            ("PostToolUse", 10),
            ("Stop", 10),
            ("StopFailure", 10),
        ],
    },
    Row {
        provider: Provider::Trae,
        name: "trae",
        title: "Trae",
        shape: Shape::Merged,
        file: || trae_home().join("hooks.json"),
        events: &[
            ("SessionStart", 10),
            ("UserPromptSubmit", 10),
            ("PreToolUse", 120),
            ("PostToolUse", 10),
            ("Notification", 10),
            ("Stop", 10),
        ],
    },
];

/// For any other tool with Claude Code's hooks, those that all of them have. Nobody waits
/// for a person in one.
pub(super) const OF_OTHERS: &[(&str, u64)] = &[
    ("SessionStart", 10),
    ("SessionEnd", 3),
    ("UserPromptSubmit", 10),
    ("PreToolUse", 10),
    ("PostToolUse", 10),
    ("PermissionRequest", 10),
    ("Notification", 10),
    ("Stop", 10),
];

/// What OpenCode's plugin reports.
const OPENCODES: &[(&str, u64)] = &[
    ("SessionStart", 0),
    ("SessionEnd", 0),
    ("UserPromptSubmit", 0),
    ("PreToolUse", 0),
    ("PermissionRequest", 0),
    ("PostToolUse", 0),
    ("PostToolUseFailure", 0),
    ("PostCompact", 0),
    ("Stop", 0),
];

/// What Nobi's own plugins for the agents that came later report.
const PLUGINS: &[(&str, u64)] = &[
    ("SessionStart", 0),
    ("SessionEnd", 0),
    ("UserPromptSubmit", 0),
    ("PreToolUse", 0),
    ("PermissionRequest", 0),
    ("PostToolUse", 0),
    ("PostToolUseFailure", 0),
    ("SubagentStart", 0),
    ("SubagentStop", 0),
    ("Stop", 0),
];

/// Seconds, for an agent with all of Claude Code's hooks.
const CLAUDES: &[(&str, u64)] = &[
    ("SessionStart", 10),
    ("SessionEnd", 3),
    ("UserPromptSubmit", 10),
    ("PreToolUse", 120),
    ("PostToolUse", 10),
    ("PostToolUseFailure", 10),
    ("PermissionRequest", 120),
    ("Notification", 10),
    ("Stop", 10),
    ("StopFailure", 10),
    ("SubagentStart", 10),
    ("SubagentStop", 10),
    ("PreCompact", 10),
    ("PostCompact", 10),
];
