// Preferences, stored as plain JSON in settings.json: %APPDATA%\Nobi on
// Windows, ~/Library/Application Support/Nobi on macOS, ~/.config/nobi on
// Linux. Credentials are kept separately in the OS credential store, never in
// this file.
//
// Every field has a default (`#[serde(default)]`), so a file written by an older
// build — or edited by hand and missing half its keys — still loads. A file that
// is there but cannot be read is never written over during that run: it may be
// perfectly good (a lock, a network home), or the user may want to fix a typo.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeMap;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock, PoisonError};

use crate::i18n::{fill, say};
use crate::mind::{self, Who};

/// Folder name under %APPDATA% and %LOCALAPPDATA% (Windows) or Application
/// Support (macOS). ASCII on purpose: the hook path lands in
/// ~/.claude/settings.json and is run through a shell (Git Bash on Windows).
#[cfg(not(target_os = "linux"))]
const DIR: &str = "Nobi";

/// Every hook event Nobi understands, in the order Settings lists them.
pub const ALL_EVENTS: &[&str] = &[
    "SessionStart",
    "SessionEnd",
    "UserPromptSubmit",
    "PreToolUse",
    "PostToolUse",
    "PostToolUseFailure",
    "PermissionRequest",
    "Notification",
    "Stop",
    "StopFailure",
    "SubagentStart",
    "SubagentStop",
    "PreCompact",
    "PostCompact",
    // Not a hook: Claude Code's status line command, which carries context use and
    // plan limits. Opt-in, since it shows a line under the prompt (hooks.rs).
    "StatusLine",
];

/// Events chosen on a fresh install: every hook, but not the status line.
pub fn default_events() -> Vec<String> {
    ALL_EVENTS.iter().filter(|e| **e != "StatusLine").map(|s| s.to_string()).collect()
}

/// A user rule: when a request matches, decide or re-score it before anyone asks.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct UserRule {
    pub id: String,
    pub enabled: bool,
    pub name: String,
    /// `*`, a tool name (`Bash`, `Write`…), or a prefix ending in `*` (`mcp__github__*`).
    pub tool: String,
    /// Matched against the request target (command, path or URL).
    pub pattern: String,
    /// `contains`, `prefix`, `exact`, `glob` or `regex`; case-insensitive.
    pub mode: String,
    /// Empty for every project, otherwise a folder the session's cwd must be inside.
    pub project: String,
    /// `allow`, `deny`, `ask`, `low`, `medium`, `high` or `critical`.
    pub action: String,
    /// What Claude is told when this rule denies.
    pub message: String,
}

impl Default for UserRule {
    fn default() -> Self {
        Self {
            id: String::new(),
            enabled: true,
            name: String::new(),
            tool: "*".into(),
            pattern: String::new(),
            mode: "contains".into(),
            project: String::new(),
            action: "ask".into(),
            message: String::new(),
        }
    }
}

/// How much a project folder is trusted.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct ProjectPolicy {
    pub path: String,
    /// `trusted` (low risk goes through on its own), `normal`, or `strict`
    /// (everything counts one level higher).
    pub mode: String,
    pub note: String,
}

impl Default for ProjectPolicy {
    fn default() -> Self {
        Self { path: String::new(), mode: "normal".into(), note: String::new() }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Hotkeys {
    /// Open or fold the island.
    pub toggle: String,
    /// Deny the request on the card.
    pub deny: String,
    /// Allow the request on the card — only ever for low risk.
    pub allow: String,
    /// Toggle do-not-disturb.
    pub dnd: String,
    /// Open the assistant (and hand it the keyboard).
    pub assistant: String,
    /// The same with a picture of the screen (`look`).
    pub look: String,
    /// Begin a talk with the mascot out loud, or end it (`live`).
    pub talk: String,
    /// Speak instead of typing, for as long as it is held (`dictate`).
    pub dictate: String,
    /// Stop every agent that is working.
    pub stop: String,
    /// Send the desktop mascot away, or call it back.
    pub mascot: String,
    /// Open the assistant to start an agent (`launch`), and hand it the keyboard.
    pub launch: String,
}

impl Default for Hotkeys {
    fn default() -> Self {
        Self {
            toggle: "Ctrl+Alt+N".into(),
            deny: "Ctrl+Alt+D".into(),
            // Off by default: any program can synthesise keystrokes.
            allow: String::new(),
            dnd: String::new(),
            assistant: "Ctrl+Alt+Space".into(),
            look: String::new(),
            talk: String::new(),
            dictate: String::new(),
            stop: String::new(),
            mascot: String::new(),
            launch: "Ctrl+Alt+Shift+Space".into(),
        }
    }
}

/// How the mascots look (`src/core/settings-model.ts` MASCOT_SHAPE).
pub const MASCOT_SHAPE: [&str; 2] = ["round", "flat"];

/// When the windows are light and when dark (`src/ui/tone.ts` TONES).
pub const TONES: [&str; 4] = ["system", "clock", "day", "night"];

/// What Nobi is used for (`src/core/purpose.ts`); empty until it is chosen.
pub const PURPOSES: [&str; 3] = ["minimal", "personal", "developer"];

/// What the mascot wears (`src/core/outfit.ts` OUTFIT_PREFS): nothing, what the season asks for, or one piece.
pub const OUTFITS: &[&str] = &["none", "season", "beanie", "party", "crown", "cap", "beret", "flower", "bow", "shades"];
/// What came after those for its head (`HATS` there): `mascot_outfit` is one of both lists.
pub const HATS: &[&str] =
    &["fes", "kalpak", "yazma", "toque", "mortar", "wreath", "nightcap", "helmet", "rainhat", "specs"];
/// What it wears on its body beside that (`GARMENT_PREFS` there): nothing, or one piece.
pub const GARMENTS: &[&str] = &["none", "scarf", "bowtie", "cape", "backpack", "watch", "phones", "patik"];

/// Most tools the user can add on the page Agents.
pub const OTHER_AGENTS: usize = 12;

/// The focus timer's length in minutes, lowest and highest: the island's − / +,
/// the settings slider and the assistant's /focus keep to it as well.
pub const FOCUS_MINUTES: (u32, u32) = (5, 180);
/// After how many seconds of silence a talk with the mascot may end (settings-model.ts TALK_SILENCE).
pub const TALK_SILENCE: &[u32] = &[30, 60, 180, 300];
/// The news that can be said in words (settings-model.ts SPEAK_NEWS); the first four were always said.
pub const SPEAK_NEWS: &[&str] = &["request", "question", "done", "failed", "timer", "meeting", "morning"];
/// How fast it is said, as a factor of the voice's own pace, lowest and highest (settings-model.ts SPEAK_RATE).
pub const SPEAK_RATE: (f64, f64) = (0.5, 2.0);
/// How it sounds: as high and as fast as the mascot is, or as the voice is (settings-model.ts SPEAK_TONES).
pub const SPEAK_TONES: &[&str] = &["mascot", "plain"];
/// Who listens when somebody speaks instead of typing (`dictate`; settings-model.ts DICTATE_BY).
pub const DICTATE_BY: &[&str] = &["system", "openai"];
/// A device's id or name isn't longer than this: the web view's ids are 64 letters.
const DEVICE_LETTERS: usize = 200;

/// A microphone or a speaker the user has chosen, as the web view knows it: by its id there, and by its name for
/// the day the id has changed. Both empty: the system's own choice.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct AudioDevice {
    pub id: String,
    pub name: String,
}

impl AudioDevice {
    /// One line each, of a length a device can have. A name without an id is still a choice; an id without a
    /// name would be shown as nothing.
    fn cleaned(self) -> Self {
        let plain =
            |text: String| -> String { text.trim().chars().filter(|c| !c.is_control()).take(DEVICE_LETTERS).collect() };
        let name = plain(self.name);
        let id = if name.is_empty() { String::new() } else { plain(self.id) };
        Self { id, name }
    }
}
/// The desktop mascot's size, percent of the default, lowest and highest: the
/// settings slider and Ctrl + wheel on the mascot keep to it.
pub const BUDDY_SIZE: (u32, u32) = (60, 200);
/// …and the island's (`island_size`).
pub const ISLAND_SIZE: (u32, u32) = (80, 160);
/// What the folded island does while nothing goes on (`island_idle`).
pub const ISLAND_IDLE: &[&str] = &["edge", "turns", "time", "date", "weather", "next", "limits"];
/// What the island does over other windows (`island_over`): it steps back where it would cover somebody's tabs and
/// buttons, stays in front whatever lies below, or shows only what the user is needed for.
pub const ISLAND_OVER: &[&str] = &["aside", "front", "needed"];
/// What it does while a certain program is in front (`AppRule::how`): the pill whatever lies below, never more than
/// the small form, or nothing at all until something waits.
pub const APP_HOW: &[&str] = &["stay", "small", "hide"];
/// So many programs may have a rule of their own.
const APP_RULES: usize = 40;
/// The mascot's size inside the island, percent, lowest and highest.
pub const ISLAND_MASCOT_SIZE: (u32, u32) = (80, 130);
/// How long Allow is held for a HIGH request, ms, lowest and highest. A
/// CRITICAL one is held at least as long as a HIGH one, and at most
/// `HOLD_CRITICAL_MAX_MS`.
pub const HOLD_MS: (u32, u32) = (400, 10_000);
pub const HOLD_CRITICAL_MAX_MS: u32 = 20_000;
/// Where the brake may stand, strictest first.
pub const BRAKE: &[&str] = &["high", "critical", "off"];
/// The days what a command deleted may be kept for (`undo`); 0 is not at all.
pub const UNDO_DAYS: &[u32] = &[0, 1, 7, 30];
/// How long a request waits here before the phone hears of it, seconds. Not
/// longer: a request lives 108 seconds, and the phone needs most of them.
pub const PHONE_AFTER_SECS: (u32, u32) = (5, 60);
/// The mascots a setting may name; mascot-theme.ts has their names and colours.
pub const MASCOT_THEMES: &[&str] = &[
    "owl",
    "wolf",
    "hawk",
    "octopus",
    "lion",
    "canary",
    "eagle",
    "fox",
    "kangal",
    "vancat",
    "panda",
    "penguin",
    "dragon",
    "chameleon",
    "robot",
    "ghost",
    "astronaut",
    "cloud",
    "lantern",
    "nazar",
    "cactus",
    "mushroom",
    "tea",
    "stag",
    "paperboat",
    "stork",
    "goldfish",
    "tortoise",
    "squirrel",
    "phoenix",
    "lokum",
    "balloon",
    "simit",
    "hedgehog",
    "seal",
    "bee",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    // ── General ───────────────────────────────────────────────────────────────
    /// "auto" follows the system's language; one of `i18n::codes` forces it.
    pub language: String,
    pub mascot_theme: String,
    /// What it wears on its head (`OUTFITS`, `HATS`).
    pub mascot_outfit: String,
    /// And on its body (`GARMENTS`).
    pub mascot_garment: String,
    /// What the mascot is called (src/core/called.ts); "" is Nobi.
    pub mascot_name: String,
    /// What it knitted, which it wears for the day.
    pub knitted: crate::knitted::Knitted,
    /// Light by day, dark by night: "system", "clock", or always "day" or "night" (`TONES`).
    pub tone: String,
    pub island_media: bool,
    pub island_weather_city: String,
    /// The place the user looked for, when none of the list's cities is theirs
    /// (`island_weather_city` is then `widgets::OWN_PLACE`).
    pub island_weather_place: Option<crate::widgets::Place>,
    /// The first-run welcome has been completed or skipped.
    pub onboarded: bool,
    /// What it is used for (`PURPOSES`): what of Nobi is seen, and which pages the menu in Settings has at first.
    pub purpose: String,
    /// Reminders stay in sight until they are answered. A file from before they did doesn't say so: what was due
    /// by then is taken as read, once (agenda.rs `read_by_now`).
    #[serde(default = "bool::default")]
    pub agenda_stays: bool,
    pub autostart: bool,
    /// "primary" = the main display, "cursor" = whichever display the mouse is on.
    pub screen: String,
    /// Where along its edge the island sits: "center", "left" or "right".
    pub position: String,
    /// The edge of the screen the island hangs from: "top" or "bottom".
    pub edge: String,
    /// Where the user has put the island (`place.rs`); null: where `position` and `edge` say, as before 4.6.4. Those
    /// two then name the nearest place an older Nobi knows. Kept by Rust, like the mascot's place.
    pub island_spot: Option<crate::place::Spot>,
    /// Seconds before an open island folds back once the mouse leaves.
    pub auto_close_interval: f64,
    /// How large the island is, percent of the default (80–160), on top of the
    /// system's text size (`zoom.rs`).
    pub island_size: u32,
    /// Minutes of silence before a session drops off the list.
    pub stale_minutes: u32,
    /// The island, the mascot and its bubble are left out of a shared screen, and of pictures of it (Windows, macOS).
    pub not_shared: bool,
    /// A turn that ended in the window in front makes no sound and sends no notification:
    /// the user has just read it.
    pub quiet_when_seen: bool,
    /// Open the island when a session finishes (otherwise just a compact flash).
    pub expand_on_finish: bool,
    /// The folded island names each file a session edits, with its line counts, for a moment.
    pub edit_ticker: bool,
    /// Each project has a mascot of its own in the small heads of its sessions.
    pub project_heads: bool,
    /// The desktop mascot: a copy of the island's mascot that can be dragged anywhere.
    pub buddy: bool,
    /// Where the desktop mascot was left, physical desktop pixels; null = the corner.
    /// Kept by Rust as the window moves; the settings window never edits it.
    pub buddy_pos: Option<[i32; 2]>,
    /// The desktop mascot's size, percent of the default (60–200).
    pub buddy_size: u32,
    /// How far the desktop mascot goes on its own (`stroll::ROAM`): "still", a few
    /// steps "near" where it was left, or "far", over the whole screen and back.
    pub buddy_roam: String,
    /// Whether the mascots are in the round or flat (`MASCOT_SHAPE`).
    pub mascot_shape: String,
    /// Whether the desktop mascot moves (`hold::MOTION`): "auto", unless the system asks for less movement, or
    /// "on", whatever that asks. The user's choice, made under *How lively* while the system did.
    pub buddy_motion: String,
    /// When the desktop mascot is there (`presence::WHEN`): "always", or only when
    /// something is "needed" of the user, or has just finished.
    pub buddy_when: String,
    /// It carries what is still to come today in a satchel, and looks at its watch before an appointment (`agenda/satchel.rs`).
    pub buddy_satchel: bool,
    /// What a click on it does: "talk" opens its bubble (`talk`), "poke" only pokes it.
    pub buddy_click: String,
    /// Sent away for now: 0 = no, `presence::UNTIL_CALLED`, or the Unix second it
    /// comes back at. Kept by Rust, like its place.
    pub buddy_away: i64,
    /// The side of the screen it hides behind (`presence::EDGES`), or "". Kept by Rust.
    pub buddy_edge: String,
    /// What the mascot says by itself (`nudge.rs`): the day, every morning (`nudge::MORNING`: "ask", it asks whether
    /// it should), what ended while nobody was there or looked (`letter.rs`), who waits, the rain when they go out, and
    /// luck on a day they told it about (`occasion.rs`), which it only keeps while it may speak of it.
    pub says_morning: String,
    pub says_back: bool,
    pub says_waits: bool,
    pub says_rain: bool,
    pub says_days: bool,
    /// How much the mascot says of its own accord (`chat::LEVELS`): "silent", "little", "normal" or "chatty". It
    /// answers whatever stands here.
    pub talk_level: String,
    /// The mascot has a mind of its own (`muse.rs`): it thinks now and then with whoever answers the user's questions,
    /// how often (`muse::OFTEN`), and whether it remembers what they tell it.
    pub muse: bool,
    pub muse_often: String,
    pub muse_keeps: bool,
    /// The cards of the island the user does not want to see (`widgets::PAGES`).
    pub island_hidden: Vec<String>,
    /// The card that is open under the sessions, or "". Kept by the island as it is pressed.
    pub island_page: String,
    /// What the folded island does while nothing goes on (`ISLAND_IDLE`): "edge", it steps
    /// back into the screen's edge, or what it shows there. A settings file from before 4.6
    /// keeps the turns it took then (`as_it_was`).
    pub island_idle: String,
    /// What it does over other windows (`ISLAND_OVER`). A file from before 4.6.4 has the new habit too: that the
    /// island lies on the browser's tabs was nobody's choice.
    pub island_over: String,
    /// The programs it behaves otherwise for while they are in front.
    pub island_apps: Vec<AppRule>,
    /// The island opens when the mouse rests on it, without a click.
    pub island_hover: bool,
    /// What the weather is told in: "auto" (what the system's region uses), "metric" or "imperial".
    pub weather_units: String,
    /// When the user is outside, up to four times: the weather card says what awaits them then.
    pub weather_times: Vec<crate::widgets::weather::Outing>,
    /// Other places than the city, for the weather card when it is large.
    pub weather_places: Vec<crate::widgets::Place>,
    /// The air and its pollen as well, from a second address of the same service.
    pub weather_air: bool,
    /// Where the assistant sends a prompt: "here" or an AI app (assistant.rs).
    pub assistant_target: String,
    /// Open a target's desktop app, when installed, instead of the browser.
    pub assistant_use_apps: bool,
    /// Length of the island's focus timer, in minutes.
    pub focus_minutes: u32,
    /// While it runs, only what needs the user is told: no word of what is finished.
    pub focus_hush: bool,
    /// The computer stays awake while an agent works (`awake`). Kept as it is pressed, on the
    /// system card or in the mascot's bubble.
    pub awake_agents: bool,
    /// Size of the mascot inside the island, in percent.
    pub island_mascot_size: u32,

    // ── The mascot as an assistant ───────────────────────────────────────────
    /// Who answers when an AI is asked, whoever asks (`mind::MINDS`).
    pub mind: String,
    /// Those the user has said yes to. Kept by Rust (`mind::choose`); neither a settings window nor
    /// imported settings can add to it.
    pub mind_told: Vec<String>,
    /// The model that answers, by who has it (`mind::Who`); the first that suits where none stands.
    pub mind_models: BTreeMap<String, String>,
    /// Where the user's own server is. Kept by Rust with the key that goes there (`mind::keys`).
    pub mind_address: String,
    /// How much thought goes into it (`mind::THOUGHTS`).
    pub mind_thought: String,
    /// Where the web is searched (`open::SEARCHES`).
    pub search: String,

    // ── Claude Code ───────────────────────────────────────────────────────────
    pub hooks_installed: bool,
    /// Which events `Install hooks` writes. PermissionRequest is what approvals need.
    pub hook_events: Vec<String>,
    /// Answer Claude's questions and approve its plans on the island.
    pub island_questions: bool,

    // ── Other agents ──────────────────────────────────────────────────────────
    /// Tools with Claude Code's hooks that Nobi has no name for: the user's name for each,
    /// and its settings file.
    pub other_agents: Vec<crate::agent_hooks::Tool>,
    /// Who is asked what is left of a plan or on an account (`plans.rs`), by their words there. Nobody unless the user
    /// says so.
    pub limits_from: Vec<String>,

    // ── Safety ────────────────────────────────────────────────────────────────
    /// How long Allow must be held for a high-risk request, ms.
    pub hold_ms: u32,
    /// …and for a critical one.
    pub hold_critical_ms: u32,
    /// The lowest level at which Claude Code is to ask about what it would run
    /// on its own (auto mode, its allow list): "high", "critical" or "off"
    /// (`brake`).
    pub brake: String,
    /// The same where the user told Claude Code never to ask.
    pub brake_bypass: String,
    /// Days to keep what an agent's command deletes, so that it can be put back
    /// (`undo`); 0 keeps nothing.
    pub undo_days: u32,
    /// What the user wants remembered of a project may be kept (`project_notes`).
    pub project_notes: bool,
    /// The files in which the agents keep their sessions may be looked through when the user asks (`past`). Off until
    /// they switch it on: nobody else reads them.
    pub past_sessions: bool,
    /// Approvals must come from a physical mouse click; synthesised input
    /// (SendInput, UI Automation) is refused. Off only for accessibility tools.
    pub input_guard: bool,
    /// Ask GitHub once a day whether there is a newer Nobi (`update`), and say so
    /// on the island. Off until the user switches it on: it is a network request.
    pub update_notify: bool,
    /// Ask the public registries about the packages a request installs, before
    /// its card comes up (`packages`). Off until the user switches it on: it is
    /// a network request.
    pub package_check: bool,
    /// Send requests nobody answers here to the connected phone (`phone`).
    /// Switched on by connecting one, and off by taking it away.
    pub phone_approvals: bool,
    /// How long a request waits here alone before it goes there, seconds.
    pub phone_after_secs: u32,
    /// How an agent's turn has ended goes there as well, in one line.
    pub phone_done: bool,
    /// Its user works from there, too: sees the sessions, writes to them, starts one (`phone/work.rs`). Off with every
    /// phone that is connected, until they switch it on.
    pub phone_work: bool,
    /// Highest level a rule or a trusted project may approve on its own:
    /// "none", "low" or "medium". High and critical never are.
    pub auto_allow_max: String,
    /// Risk categories switched off.
    pub disabled_categories: Vec<String>,
    pub rules: Vec<UserRule>,
    pub projects: Vec<ProjectPolicy>,
    /// Ready-made reasons offered when denying from the card.
    pub deny_reasons: Vec<String>,

    // ── Notifications ─────────────────────────────────────────────────────────
    pub sound_enabled: bool,
    pub sound_volume: f64,
    /// Sounds switched off individually (approval, danger, finish, error…).
    pub muted_sounds: Vec<String>,
    /// The mascot says the news in its own voice (`src/core/voice.ts`); off, short tones play.
    pub mascot_voice: bool,
    /// The mascot also says it in words, with the computer's own speech engine (`speech`).
    pub speak: bool,
    /// The voice it speaks with, by the engine's name for it; "" = the first that speaks the language.
    pub speak_voice: String,
    /// A talk with the mascot ends when nobody has said anything for so many seconds.
    pub talk_silence: u32,
    /// Its voice then, by OpenAI's name for it, where that can be chosen; "" = the mascot's own.
    pub talk_voice: String,
    /// The microphone it hears the user through, and the speaker it is heard from; empty: the system's.
    pub talk_mic: AudioDevice,
    pub talk_speaker: AudioDevice,
    /// The language it talks in; "" = the one Nobi speaks.
    pub talk_lang: String,
    /// It stops when the user begins to speak. Off, it hears nothing while it speaks itself.
    pub talk_over: bool,
    /// What the two say stands in the bubble as text.
    pub talk_text: bool,
    /// The news that is said in words (`SPEAK_NEWS`).
    pub speak_news: Vec<String>,
    /// How fast, as a factor of the voice's own pace (`SPEAK_RATE`).
    pub speak_rate: f64,
    /// How loud, 0 to 1: its own loudness, beside the tones'.
    pub speak_volume: f64,
    /// How it sounds (`SPEAK_TONES`).
    pub speak_tone: String,
    /// Who listens when somebody speaks instead of typing (`DICTATE_BY`).
    pub dictate_by: String,
    pub toast_enabled: bool,
    /// Which moments raise a desktop notification: approval, finished, error, waiting.
    pub toast_events: Vec<String>,
    /// Only notify when the island is not already showing it.
    pub toast_only_when_hidden: bool,
    pub dnd: bool,
    /// When that ends by itself, in seconds since 1970; 0: when it is switched off.
    pub dnd_until: i64,
    pub quiet_enabled: bool,
    /// "HH:MM", local time; may wrap past midnight.
    pub quiet_from: String,
    pub quiet_to: String,
    /// Quiet while a full-screen app, game or presentation is in front.
    pub quiet_fullscreen: bool,
    /// Quiet while a program listens to the microphone (`call.rs`).
    pub quiet_call: bool,
    pub hotkeys: Hotkeys,

    // ── History ───────────────────────────────────────────────────────────────
    pub audit_enabled: bool,
    /// The log rolls over past this size.
    pub audit_max_mb: u32,
    /// On a Monday, the island shows last week's numbers from the history once.
    pub recap_enabled: bool,
}

/// The ready-made reasons a denial can carry to the agent, in `lang`: the
/// island lists them and the agent reads them, so they are in the language the
/// UI speaks when they are made.
pub fn default_deny_reasons(lang: &str) -> Vec<String> {
    let pick = |en, tr| crate::i18n::pick_in(lang, en, tr).to_string();
    vec![
        pick("Don't do this.", "Bunu yapma."),
        pick("Explain what you are about to do first, then ask again.", "Önce ne yapacağını açıkla, sonra tekrar sor."),
        pick("Try a different, safer approach.", "Başka, daha güvenli bir yol dene."),
        pick("Don't touch this file or folder.", "Bu dosyaya/klasöre dokunma."),
    ]
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            language: "auto".into(),
            mascot_theme: "owl".into(),
            mascot_outfit: "season".into(),
            mascot_garment: "none".into(),
            mascot_name: String::new(),
            knitted: Default::default(),
            tone: "system".into(),
            island_media: false,
            island_weather_city: String::new(),
            island_weather_place: None,
            onboarded: false,
            purpose: String::new(),
            agenda_stays: true,
            autostart: false,
            screen: "primary".into(),
            position: "center".into(),
            edge: "top".into(),
            island_spot: None,
            auto_close_interval: 15.0,
            island_size: 100,
            quiet_when_seen: true,
            stale_minutes: 45,
            not_shared: false,
            expand_on_finish: false,
            edit_ticker: true,
            project_heads: false,
            buddy: true,
            buddy_pos: None,
            buddy_size: 100,
            buddy_roam: "near".into(),
            mascot_shape: "round".into(),
            buddy_motion: "auto".into(),
            buddy_when: "always".into(),
            buddy_satchel: true,
            buddy_click: "talk".into(),
            buddy_away: 0,
            buddy_edge: String::new(),
            says_morning: "ask".into(),
            says_back: true,
            says_waits: true,
            says_rain: true,
            says_days: true,
            talk_level: "normal".into(),
            muse: false,
            muse_often: "normal".into(),
            muse_keeps: true,
            island_hidden: Vec::new(),
            island_page: String::new(),
            island_idle: "edge".into(),
            island_over: ISLAND_OVER[0].into(),
            island_apps: Vec::new(),
            island_hover: false,
            weather_units: "auto".into(),
            weather_times: Vec::new(),
            weather_places: Vec::new(),
            weather_air: false,
            assistant_target: "code".into(),
            assistant_use_apps: true,
            focus_minutes: 25,
            focus_hush: true,
            awake_agents: false,
            island_mascot_size: 100,

            mind: "auto".into(),
            mind_told: Vec::new(),
            mind_models: BTreeMap::new(),
            mind_address: String::new(),
            mind_thought: "balanced".into(),
            search: "google".into(),

            hooks_installed: false,
            hook_events: default_events(),
            other_agents: Vec::new(),
            limits_from: Vec::new(),
            island_questions: true,

            hold_ms: 1200,
            hold_critical_ms: 2400,
            brake: "high".into(),
            brake_bypass: "critical".into(),
            undo_days: 7,
            project_notes: true,
            past_sessions: false,
            input_guard: true,
            update_notify: false,
            package_check: false,
            phone_approvals: false,
            phone_after_secs: 20,
            phone_done: false,
            phone_work: false,
            auto_allow_max: "low".into(),
            disabled_categories: Vec::new(),
            rules: Vec::new(),
            projects: Vec::new(),
            deny_reasons: default_deny_reasons(crate::i18n::current()),

            sound_enabled: true,
            sound_volume: 0.35,
            muted_sounds: Vec::new(),
            mascot_voice: true,
            speak: false,
            speak_voice: String::new(),
            talk_silence: 60,
            talk_voice: String::new(),
            talk_mic: AudioDevice::default(),
            talk_speaker: AudioDevice::default(),
            talk_lang: String::new(),
            talk_over: true,
            talk_text: true,
            speak_news: SPEAK_NEWS[..4].iter().map(|news| news.to_string()).collect(),
            speak_rate: 1.0,
            // What it was while it went by the tones' loudness, at the loudness those have at first.
            speak_volume: 0.65,
            speak_tone: "mascot".into(),
            dictate_by: "system".into(),
            toast_enabled: true,
            toast_events: vec!["approval".into(), "error".into(), "waiting".into()],
            toast_only_when_hidden: true,
            dnd: false,
            dnd_until: 0,
            quiet_enabled: false,
            quiet_from: "23:00".into(),
            quiet_to: "08:00".into(),
            quiet_fullscreen: true,
            quiet_call: true,
            hotkeys: Hotkeys::default(),

            audit_enabled: true,
            audit_max_mb: 10,
            recap_enabled: true,
        }
    }
}

/// How the island behaves while one program is in front.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AppRule {
    /// Its file name, without a folder: an update that moves the program keeps the rule.
    pub app: String,
    /// What the user knows it by.
    pub name: String,
    pub how: String,
}

impl AppRule {
    /// One rule a program, the last word counts; without what can't be one.
    fn cleaned(rules: Vec<AppRule>) -> Vec<AppRule> {
        let mut kept: Vec<AppRule> = Vec::new();
        for mut rule in rules {
            let plain =
                |text: &str| text.chars().filter(|c| !c.is_control()).take(80).collect::<String>().trim().to_string();
            (rule.app, rule.name) = (plain(&rule.app), plain(&rule.name));
            if rule.app.is_empty() || rule.app.contains(['/', '\\']) || !APP_HOW.contains(&rule.how.as_str()) {
                continue;
            }
            if rule.name.is_empty() {
                rule.name.clone_from(&rule.app);
            }
            kept.retain(|other| !other.app.eq_ignore_ascii_case(&rule.app));
            kept.push(rule);
        }
        kept.truncate(APP_RULES);
        kept
    }
}

/// The risk categories that guard Nobi itself, by their names before 3.0 and
/// since: a file from then keeps them off under the new names.
const RENAMED_CATEGORIES: &[(&str, &str)] =
    &[("nobetci_self", "nobi_self"), ("nobetci_unhook", "nobi_unhook"), ("nobetci_kill", "nobi_kill")];

impl Settings {
    /// The island stays where the user has put it, whatever page saves the settings: that one may not have heard
    /// of the last drag. Another place by the old words, as from an imported file, is another place; another
    /// display is the same place on that one.
    pub fn keeps_the_spot_of(&mut self, now: &Settings) {
        let is_put = (&self.position, &self.edge) != (&now.position, &now.edge);
        self.island_spot = now.island_spot.clone().filter(|_| !is_put);
        if let Some(spot) = self.island_spot.as_mut().filter(|_| self.screen != now.screen) {
            spot.on.clear();
        }
    }

    /// Clamps whatever came from disk or the settings window into sane ranges, so
    /// a hand-edited file cannot, say, set a zero-length hold.
    pub fn sanitized(mut self) -> Self {
        self.island_spot = self.island_spot.filter(crate::place::Spot::is_real);
        self.buddy_size = self.buddy_size.clamp(BUDDY_SIZE.0, BUDDY_SIZE.1);
        self.island_size = self.island_size.clamp(ISLAND_SIZE.0, ISLAND_SIZE.1);
        if !ISLAND_IDLE.contains(&self.island_idle.as_str()) {
            self.island_idle = ISLAND_IDLE[0].into();
        }
        if !ISLAND_OVER.contains(&self.island_over.as_str()) {
            self.island_over = ISLAND_OVER[0].into();
        }
        self.island_apps = AppRule::cleaned(std::mem::take(&mut self.island_apps));
        if !crate::stroll::ROAM.contains(&self.buddy_roam.as_str()) {
            self.buddy_roam = "near".into();
        }
        if !MASCOT_SHAPE.contains(&self.mascot_shape.as_str()) {
            self.mascot_shape = "round".into();
        }
        if !crate::hold::MOTION.contains(&self.buddy_motion.as_str()) {
            self.buddy_motion = "auto".into();
        }
        if !crate::presence::WHEN.contains(&self.buddy_when.as_str()) {
            self.buddy_when = "always".into();
        }
        if !["talk", "poke"].contains(&self.buddy_click.as_str()) {
            self.buddy_click = "talk".into();
        }
        if !crate::nudge::MORNING.contains(&self.says_morning.as_str()) {
            self.says_morning = "ask".into();
        }
        if !crate::chat::LEVELS.contains(&self.talk_level.as_str()) {
            self.talk_level = "normal".into();
        }
        if !crate::muse::OFTEN.contains(&self.muse_often.as_str()) {
            self.muse_often = "normal".into();
        }
        self.buddy_away = self.buddy_away.max(crate::presence::UNTIL_CALLED);
        self.dnd_until = if self.dnd { self.dnd_until.max(0) } else { 0 };
        if !crate::presence::EDGES.contains(&self.buddy_edge.as_str()) {
            self.buddy_edge = String::new();
        }
        self.focus_minutes = self.focus_minutes.clamp(FOCUS_MINUTES.0, FOCUS_MINUTES.1);
        if !TALK_SILENCE.contains(&self.talk_silence) {
            self.talk_silence = 60;
        }
        self.talk_mic = std::mem::take(&mut self.talk_mic).cleaned();
        self.talk_speaker = std::mem::take(&mut self.talk_speaker).cleaned();
        if !crate::i18n::codes().any(|code| code == self.talk_lang) {
            self.talk_lang.clear();
        }
        // In the order of the list, each once: what this version doesn't know is said by none.
        self.speak_news = SPEAK_NEWS
            .iter()
            .filter(|news| self.speak_news.iter().any(|on| on == *news))
            .map(|news| news.to_string())
            .collect();
        self.speak_rate =
            if self.speak_rate.is_finite() { self.speak_rate.clamp(SPEAK_RATE.0, SPEAK_RATE.1) } else { 1.0 };
        self.speak_volume = if self.speak_volume.is_finite() { self.speak_volume.clamp(0.0, 1.0) } else { 0.65 };
        if !SPEAK_TONES.contains(&self.speak_tone.as_str()) {
            self.speak_tone = SPEAK_TONES[0].into();
        }
        if !DICTATE_BY.contains(&self.dictate_by.as_str()) {
            self.dictate_by = DICTATE_BY[0].into();
        }
        self.island_mascot_size = self.island_mascot_size.clamp(ISLAND_MASCOT_SIZE.0, ISLAND_MASCOT_SIZE.1);
        // Agenda and calendar are one card since 4.6: away only for who had put both away.
        let away = |card: &str| self.island_hidden.iter().any(|page| page == card);
        if away("agenda") && away("calendar") && !away("day") {
            self.island_hidden.push("day".into());
        }
        let is_card = |page: &str| crate::widgets::PAGES.contains(&page);
        self.island_hidden.retain(|page| is_card(page));
        self.island_hidden.sort();
        self.island_hidden.dedup();
        if !is_card(&self.island_page) || self.island_hidden.contains(&self.island_page) {
            self.island_page.clear();
        }
        if !["auto", "metric", "imperial"].contains(&self.weather_units.as_str()) {
            self.weather_units = "auto".into();
        }
        if !crate::assistant::is_target(&self.assistant_target) {
            self.assistant_target = "chatgpt".into();
        }
        let d = Settings::default();
        // One reading of a quiet-hour time, Rust's: a value it couldn't read
        // switched quiet hours off without a word while the window guessed at a
        // window it then showed. Such a value is that end's default now, which
        // the window shows as it is; "7:5" and "24:00" keep their meaning.
        self.quiet_from = crate::quiet::normalized(&self.quiet_from).unwrap_or_else(|| d.quiet_from.clone());
        self.quiet_to = crate::quiet::normalized(&self.quiet_to).unwrap_or_else(|| d.quiet_to.clone());
        self.hold_ms = self.hold_ms.clamp(HOLD_MS.0, HOLD_MS.1);
        self.phone_after_secs = self.phone_after_secs.clamp(PHONE_AFTER_SECS.0, PHONE_AFTER_SECS.1);
        self.hold_critical_ms = self.hold_critical_ms.clamp(self.hold_ms, HOLD_CRITICAL_MAX_MS);
        // A brake that can't be read is the one a new install has, never none.
        for (value, default) in [(&mut self.brake, d.brake), (&mut self.brake_bypass, d.brake_bypass)] {
            let word = value.trim().to_ascii_lowercase();
            *value = if BRAKE.contains(&word.as_str()) { word } else { default };
        }
        if !UNDO_DAYS.contains(&self.undo_days) {
            self.undo_days = d.undo_days;
        }
        // Read in any case and spacing, and failing closed: a limit spelled any
        // other way ("off", "never", "", "high") approves nothing on its own,
        // as one that can't be read at all does (`salvage`). The default for a
        // new install stays "low".
        let ceiling = self.auto_allow_max.trim().to_ascii_lowercase();
        self.auto_allow_max =
            if ["none", "low", "medium"].contains(&ceiling.as_str()) { ceiling } else { "none".into() };
        if !MASCOT_THEMES.contains(&self.mascot_theme.as_str()) {
            self.mascot_theme = d.mascot_theme;
        }
        if !OUTFITS.iter().chain(HATS).any(|piece| *piece == self.mascot_outfit) {
            self.mascot_outfit = d.mascot_outfit;
        }
        if !GARMENTS.contains(&self.mascot_garment.as_str()) {
            self.mascot_garment = d.mascot_garment;
        }
        self.mascot_name = as_name(&self.mascot_name);
        if !PURPOSES.contains(&self.purpose.as_str()) {
            self.purpose.clear();
        }
        if !TONES.contains(&self.tone.as_str()) {
            self.tone = d.tone;
        }
        if self.island_weather_place.as_ref().is_some_and(|place| !place.real()) {
            self.island_weather_place = None;
        }
        let own = self.island_weather_city == crate::widgets::OWN_PLACE && self.island_weather_place.is_some();
        if !own && crate::widgets::city(&self.island_weather_city).is_none() {
            self.island_weather_city.clear();
        }
        self.weather_times = crate::widgets::weather::real_outings(std::mem::take(&mut self.weather_times));
        self.weather_places.retain(crate::widgets::Place::real);
        self.weather_places.truncate(crate::widgets::weather::MOST);
        if self.language != "auto" && !crate::i18n::codes().any(|code| code == self.language) {
            self.language = d.language;
        }
        if !["center", "left", "right"].contains(&self.position.as_str()) {
            self.position = d.position;
        }
        if !["top", "bottom"].contains(&self.edge.as_str()) {
            self.edge = d.edge;
        }
        if !["primary", "cursor"].contains(&self.screen.as_str()) {
            self.screen = d.screen;
        }
        self.auto_close_interval = self.auto_close_interval.clamp(3.0, 600.0);
        self.stale_minutes = self.stale_minutes.clamp(5, 24 * 60);
        self.sound_volume = self.sound_volume.clamp(0.0, 1.0);
        self.audit_max_mb = self.audit_max_mb.clamp(1, 200);
        if !mind::MINDS.contains(&self.mind.as_str()) {
            self.mind = d.mind;
        }
        self.mind_told.retain(|who| Who::named(who).is_some());
        self.mind_told.sort();
        self.mind_told.dedup();
        self.mind_models.retain(|who, model| {
            *model = model.trim().to_string();
            let is_one = (1..=200).contains(&model.len()) && !model.chars().any(char::is_control);
            is_one && Who::named(who).is_some()
        });
        self.mind_address = mind::keys::an_address(&self.mind_address).unwrap_or_default();
        if !mind::THOUGHTS.contains(&self.mind_thought.as_str()) {
            self.mind_thought = d.mind_thought;
        }
        if !crate::open::SEARCHES.iter().any(|(id, _)| *id == self.search) {
            self.search = d.search;
        }
        self.hook_events.retain(|e| ALL_EVENTS.contains(&e.as_str()));
        // The off list as the engine reads it: an id from before 3.0 under its
        // name since, no locked category (it can't be switched off, and the
        // window would count it), each id once. An id this version doesn't know
        // stays: it changes nothing here, and the newer version that wrote it
        // still finds it.
        let mut seen = std::collections::HashSet::new();
        self.disabled_categories = std::mem::take(&mut self.disabled_categories)
            .into_iter()
            .map(|id| match RENAMED_CATEGORIES.iter().find(|(old, _)| *old == id) {
                Some((_, new)) => (*new).to_string(),
                None => id,
            })
            .filter(|id| !crate::risk::LOCKED.contains(&id.as_str()) && seen.insert(id.clone()))
            .collect();
        self.deny_reasons.retain(|r| !r.trim().is_empty());
        self.deny_reasons.truncate(12);
        let mut named = std::collections::HashSet::new();
        self.other_agents.retain(|tool| tool.is_sound() && named.insert(tool.name.clone()));
        self.other_agents.truncate(OTHER_AGENTS);
        self.limits_from = crate::plans::known_of(&self.limits_from);
        // Folders compare as written: a quoted or padded one (an import, a
        // hand-edited file, a path pasted from a terminal) would match nothing.
        for project in &mut self.projects {
            project.path = clean_path(&project.path);
        }
        for rule in &mut self.rules {
            rule.project = clean_path(&rule.project);
            // A blank tool is every tool: what the list shows, what the editor
            // saves and what a rule without the field gets. Read as written, it
            // matched nothing, so a deny shown as "All tools" never denied.
            if rule.tool.trim().is_empty() {
                rule.tool = "*".into();
            }
            // The "read-only git" template used to end at `\b`: it approved
            // `git log --output=~/.bashrc` and `git status > file`. A rule
            // still holding that exact pattern gets the shipped one.
            if rule.mode == "regex" && rule.action == "allow" && rule.pattern == LEGACY_GIT_READ_TEMPLATE {
                rule.pattern = GIT_READ_TEMPLATE.into();
            }
        }
        // The settings window finds a rule by its id, so every rule needs one of
        // its own: a hand-written or imported file may have none, or repeats.
        let stamp = crate::audit::now_ms();
        let mut seen = std::collections::HashSet::new();
        for (i, r) in self.rules.iter_mut().enumerate() {
            if r.id.is_empty() || !seen.insert(r.id.clone()) {
                let mut n = i;
                r.id = loop {
                    let id = format!("r{stamp:x}-{n}");
                    if seen.insert(id.clone()) {
                        break id;
                    }
                    n += 1;
                };
            }
        }
        self
    }
}

/// The pattern of the "Allow read-only git commands" template (kurallar.ts):
/// status, diff, log or show followed only by plain words, short options and
/// the long options listed — nothing that writes a file (`--output`), no
/// redirection, no `--format`, no second command. Kept equal to the template.
pub(crate) const GIT_READ_TEMPLATE: &str = r"^git (status|diff|log|show)( +(-[A-Za-z0-9]+|--(oneline|stat|shortstat|name-only|name-status|cached|staged|short|porcelain|graph|decorate|no-color|patch|numstat|all|merges|no-merges|reverse|follow|summary)|--|[A-Za-z0-9_.~^@:/\\][A-Za-z0-9_.~^@:/\\-]*))* *$";

/// What that template held up to 3.0.0.
pub(crate) const LEGACY_GIT_READ_TEMPLATE: &str = r"^git (status|diff|log|show)\b";

/// A folder path without the whitespace and the matching quote pairs around it
/// ("Copy as path" in Explorer quotes, a terminal may add spaces), as the
/// settings window cleans it (`cleanPath` in kurallar.ts): quotes are peeled
/// one pair at a time, trimming in between. A quote inside the path stays.
fn clean_path(raw: &str) -> String {
    // What JavaScript's trim() removes: Unicode white space and the BOM.
    let blank = |c: char| c.is_whitespace() || c == '\u{FEFF}';
    let mut path = raw.trim_matches(blank);
    loop {
        let mut chars = path.chars();
        match (chars.next(), chars.next_back()) {
            (Some(open @ ('"' | '\'')), Some(close)) if open == close => path = chars.as_str().trim_matches(blank),
            _ => return path.to_string(),
        }
    }
}

/// %APPDATA%\Nobi — preferences.
#[cfg(windows)]
pub fn config_dir() -> PathBuf {
    let base = std::env::var_os("APPDATA").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("."));
    base.join(DIR)
}

/// %LOCALAPPDATA%\Nobi — where nobi-hook.exe, the log and the history live.
#[cfg(windows)]
pub fn local_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("."));
    base.join(DIR)
}

/// ~/Library/Application Support/Nobi — everything: preferences, the relay,
/// the log, the history and the relay socket.
#[cfg(target_os = "macos")]
pub fn config_dir() -> PathBuf {
    crate::sys::home().join("Library").join("Application Support").join(DIR)
}

#[cfg(target_os = "macos")]
pub fn local_dir() -> PathBuf {
    config_dir()
}

/// $XDG_CONFIG_HOME/nobi (~/.config/nobi) — the preferences.
#[cfg(target_os = "linux")]
pub fn config_dir() -> PathBuf {
    xdg("XDG_CONFIG_HOME", ".config").join("nobi")
}

/// $XDG_DATA_HOME/nobi (~/.local/share/nobi) — the relay, the log and the history.
#[cfg(target_os = "linux")]
pub fn local_dir() -> PathBuf {
    xdg("XDG_DATA_HOME", ".local/share").join("nobi")
}

/// An XDG base folder: the variable when it holds an absolute path, else under home.
#[cfg(target_os = "linux")]
fn xdg(var: &str, fallback: &str) -> PathBuf {
    std::env::var_os(var)
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .unwrap_or_else(|| crate::sys::home().join(fallback))
}

/// The relay's file name: what Claude Code runs on every hook event.
pub const HOOK_EXE: &str = if cfg!(windows) { "nobi-hook.exe" } else { "nobi-hook" };

pub fn hook_exe_path() -> PathBuf {
    local_dir().join("bin").join(HOOK_EXE)
}

pub fn settings_path() -> PathBuf {
    config_dir().join("settings.json")
}

// ── Loading ───────────────────────────────────────────────────────────────────

/// Why settings.json could not be used as it is at start.
#[derive(Clone, Debug, PartialEq)]
pub struct LoadProblem {
    pub kind: ProblemKind,
    /// The reader's own words: the OS error, or serde's "… at line 3 column 5".
    pub error: String,
    /// Values that could not be read and were left at their defaults (`Partial`).
    pub defaulted: Vec<String>,
    /// Where the file's bytes were kept, when a copy could be made.
    pub kept: Option<PathBuf>,
    /// What was held back for this run so that nothing the file restricted is
    /// let through on its own (`salvage`).
    pub held: Held,
}

/// What a partly read settings file has held back until it is fixed.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Held {
    /// A rule or project could not be read: allow rules and rules that lower
    /// the risk to LOW are off, and trusted projects count as normal.
    pub permissive: bool,
    /// The limit for automatic approvals could not be read: it is "none".
    pub auto_allow: bool,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum ProblemKind {
    /// The file could not be read at all (a lock, permissions, a failing disk).
    Read,
    /// It was read but is not a JSON object.
    Parse,
    /// A JSON object with some values of the wrong type: the rest was used.
    Partial,
}

/// What `load_from` found.
#[derive(Debug)]
pub struct Loaded {
    pub settings: Settings,
    pub problem: Option<LoadProblem>,
}

/// The problem with settings.json at start, if any. While there is one, nothing
/// is saved over the file until Nobi restarts (`save` refuses).
static PROBLEM: OnceLock<LoadProblem> = OnceLock::new();

pub fn load() -> Settings {
    let loaded = load_from(&settings_path());
    if let Some(problem) = loaded.problem {
        let _ = PROBLEM.set(problem);
    }
    loaded.settings
}

/// Writes what went wrong reading settings.json at start to the log, if
/// anything did: called once the log's "started" line is written.
pub fn log_load_problem() {
    if let Some(problem) = PROBLEM.get() {
        crate::log::line(problem.log_line());
    }
}

/// What went wrong reading settings.json at start, in the UI language; None
/// when it was read (or there was no file yet).
pub fn load_problem() -> Option<String> {
    PROBLEM.get().map(|p| p.message(&settings_path(), crate::i18n::current()))
}

impl LoadProblem {
    fn log_line(&self) -> String {
        let kept = match &self.kept {
            Some(path) => format!("a copy is kept as {}", path.display()),
            None => "no copy could be made".into(),
        };
        let used = match self.kind {
            ProblemKind::Partial => {
                format!("kept every other value, {} left at the default", self.defaulted.join(", "))
            }
            _ => "starting from defaults".into(),
        };
        let mut held = String::new();
        if self.held.permissive {
            held.push_str(
                "; allow rules and rules that lower a risk to LOW are off and trusted projects count as normal",
            );
        }
        if self.held.auto_allow {
            held.push_str("; nothing is approved automatically");
        }
        format!(
            "settings.json could not be read ({}); {used}{held}; {kept}; not saving over it until restart",
            self.error
        )
    }

    /// For the settings window, which already says that nothing is saved until
    /// a restart: what happened, what was used, and what to do about it.
    pub fn message(&self, path: &Path, lang: &str) -> String {
        let pick = |en, tr| crate::i18n::pick_in(lang, en, tr);
        let mut out = format!("{}: {}.", path.display(), self.error.trim_end_matches('.'));
        if self.kind == ProblemKind::Partial {
            let list = self.defaulted.join(", ");
            out.push(' ');
            out.push_str(&fill(
                pick(
                    "These couldn't be read and kept their default values: {list}. Everything else was read.",
                    "Şunlar okunamadı ve varsayılan değerlerinde kaldı: {list}. Geri kalan her şey okundu.",
                ),
                &[("list", &list)],
            ));
        }
        if self.held.permissive {
            out.push(' ');
            out.push_str(pick(
                "Until the file is fixed, allow rules and rules that lower a risk to LOW are off and trusted projects \
                 count as normal, so nothing the file restricted is let through on its own.",
                "Dosya düzelene kadar izin kuralları ve riski DÜŞÜK'e indiren kurallar kapalı, güvenilir projeler normal \
                 sayılıyor: dosyanın kısıtladığı hiçbir şey kendiliğinden geçmez.",
            ));
        }
        if self.held.auto_allow {
            out.push(' ');
            out.push_str(pick(
                "The limit for automatic approvals couldn't be read, so nothing is approved automatically.",
                "Otomatik onay sınırı okunamadığı için hiçbir şey otomatik onaylanmıyor.",
            ));
        }
        out.push(' ');
        out.push_str(&match &self.kept {
            Some(kept) => fill(
                pick("A copy of the file is at {path}.", "Dosyanın bir kopyası: {path}."),
                &[("path", &kept.display())],
            ),
            None => pick("No copy of the file could be made.", "Dosyanın kopyası alınamadı.").into(),
        });
        out.push(' ');
        out.push_str(match self.kind {
            ProblemKind::Read => pick(
                "Restart Nobi once the file can be read again.",
                "Dosya yeniden okunabilir olunca Nobi'yi yeniden başlat.",
            ),
            _ => pick(
                "Fix the file, or move it elsewhere to start over, then restart Nobi.",
                "Dosyayı düzelt ya da sıfırdan başlamak için başka bir yere taşı, sonra Nobi'yi yeniden başlat.",
            ),
        });
        out
    }
}

/// The longest name the mascot may have (`LONGEST_NAME` in called.ts).
pub const LONGEST_NAME: usize = 24;

/// `name` as the mascot may be called: "" for its own one, for what is none, and for a password that somebody has typed there.
pub fn as_name(name: &str) -> String {
    let words = name.split_whitespace().collect::<Vec<_>>().join(" ");
    let plain = |c: &char| !c.is_control() && !"<>{}\"“”„«»「」".contains(*c);
    let name = words.chars().filter(plain).take(LONGEST_NAME).collect::<String>().trim().to_string();
    if name.eq_ignore_ascii_case("Nobi") || crate::given::held(&words).is_some() {
        return String::new();
    }
    name
}

/// A new habit of the island's or the mascot's is a new install's: whoever has a file from before it
/// keeps what they are used to until they choose otherwise. The mornings ask anybody.
fn as_it_was(mut settings: Settings, file: &Map<String, Value>) -> Settings {
    if !file.contains_key("islandIdle") {
        settings.island_idle = "turns".into();
    }
    if !file.contains_key("saysBack") {
        (settings.says_back, settings.says_waits, settings.says_rain) = (false, false, false);
    }
    // Who has switched off whatever it says by itself doesn't want it to begin with something else.
    let is_off = settings.says_morning == "off" && !settings.says_back && !settings.says_waits;
    if !file.contains_key("talkLevel") && is_off {
        settings.talk_level = "little".into();
    }
    if !file.contains_key("saysDays") && is_off {
        settings.says_days = false;
    }
    if file.contains_key("promptProvider") {
        one_who_answers(&mut settings, file);
    }
    settings
}

/// Until 4.6 Prompt Studio had somebody of its own to ask, and so had the island's "Here": OpenAI with the
/// user's key, or Ollama. Whoever used one of them has them for everything now, with the same model.
/// The other one's model comes along, where the user had chosen it.
fn one_who_answers(settings: &mut Settings, file: &Map<String, Value>) {
    // Written since: the old words are there for who goes back (`for_older_ones`).
    if file.contains_key("mind") {
        return;
    }
    let said = |name: &str| file.get(name).and_then(Value::as_str).unwrap_or_default();
    // Both had a model from the beginning: one that the user has never touched says nothing.
    let (openai, ollama) = (said("openaiModel"), said("ollamaModel"));
    let used = match said("promptProvider") {
        "openai" => Some(Who::OpenAi),
        "ollama" if ollama != OLLAMA_THEN || said("assistantTarget") == "here" => Some(Who::Ollama),
        _ => None,
    };
    for (who, model, then) in [(Who::OpenAi, openai, OPENAI_THEN), (Who::Ollama, ollama, OLLAMA_THEN)] {
        if used == Some(who) || !["", then].contains(&model) {
            settings.mind_models.insert(who.name().into(), model.into());
        }
    }
    if let Some(who) = used {
        mind::choose(settings, who);
    }
}

/// The models Prompt Studio had from the beginning until 4.6.
const OPENAI_THEN: &str = "gpt-6-luna";
const OLLAMA_THEN: &str = "gemma4";

/// The settings as the file has them: with the words 4.5 and older look for. Who goes back to one of
/// those finds Prompt Studio as it was, and what is put away now put away there.
fn for_older_ones(settings: &Settings) -> serde_json::Result<Value> {
    let mut file = serde_json::to_value(settings)?;
    let model = |who: Who, then: &str| settings.mind_models.get(who.name()).cloned().unwrap_or_else(|| then.into());
    let asks_openai = settings.mind == Who::OpenAi.name();
    file["promptProvider"] = if asks_openai { "openai" } else { "ollama" }.into();
    file["openaiModel"] = model(Who::OpenAi, OPENAI_THEN).into();
    file["ollamaModel"] = model(Who::Ollama, OLLAMA_THEN).into();
    if let Some(away) = file["islandHidden"].as_array_mut().filter(|away| away.iter().any(|page| page == "day")) {
        away.extend(["agenda", "calendar"].map(Value::from));
    }
    Ok(file)
}

/// Reads the preferences at `path`; defaults when there is no file yet (or
/// an empty one: there is nothing in it to lose).
///
/// Anything else that keeps the file from loading as it is — it cannot be read,
/// it is not JSON, a value has the wrong type — is a `LoadProblem`, with a copy
/// of the file kept when one can be made. A value of the wrong type costs only
/// that value (or that one list item): every rule, project and deny reason that
/// can be read stays in force. A rule that does not read as a whole is dropped,
/// never applied with a field missing.
fn load_from(path: &Path) -> Loaded {
    let bytes = match std::fs::read(path) {
        Ok(bytes) => bytes,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            return Loaded { settings: Settings::default(), problem: None };
        }
        // The file is there, and may be perfectly good: a lock held by another
        // program, a permission problem, a network home that failed to answer.
        Err(err) => {
            let kept = keep_unreadable(path, None);
            return Loaded {
                settings: returning_defaults(),
                problem: Some(LoadProblem {
                    kind: ProblemKind::Read,
                    error: err.to_string(),
                    defaulted: vec![],
                    kept,
                    held: Held::default(),
                }),
            };
        }
    };
    let unreadable = |error: String| Loaded {
        settings: returning_defaults(),
        problem: Some(LoadProblem {
            kind: ProblemKind::Parse,
            error,
            defaulted: vec![],
            kept: keep_unreadable(path, Some(&bytes)),
            held: Held::default(),
        }),
    };
    // A BOM, or UTF-16 as Windows PowerShell 5 writes it (`json_bytes`).
    let text = match json_bytes(&bytes) {
        Ok(text) => text,
        Err(err) => return unreadable(err),
    };
    if text.iter().all(u8::is_ascii_whitespace) {
        return Loaded { settings: Settings::default(), problem: None };
    }
    let map = match serde_json::from_slice::<Value>(&text) {
        Ok(Value::Object(map)) => map,
        Ok(_) => return unreadable("not a JSON object".into()),
        Err(err) => return unreadable(err.to_string()),
    };
    match serde_json::from_value::<Settings>(Value::Object(map.clone())) {
        Ok(settings) => Loaded { settings: as_it_was(settings, &map).sanitized(), problem: None },
        Err(err) => {
            let (settings, defaulted, held) = salvage(&map);
            let mut settings = as_it_was(settings, &map);
            // Somebody who has a settings file has met the welcome already.
            settings.onboarded = true;
            Loaded {
                settings: settings.sanitized(),
                problem: Some(LoadProblem {
                    kind: ProblemKind::Partial,
                    error: err.to_string(),
                    defaulted,
                    kept: keep_unreadable(path, Some(&bytes)),
                    held,
                }),
            }
        }
    }
}

/// Defaults for a run whose settings file could not be used. A file existed,
/// so this is not a first run: no welcome wizard over the problem.
fn returning_defaults() -> Settings {
    Settings { onboarded: true, ..Settings::default() }
}

/// Every value of `file` that fits on its own over the defaults: top-level
/// keys, list items and the keys of a nested object (hotkeys). Returns the
/// settings, what was left at its default, and what is held back.
///
/// Salvage must never widen what the file allowed. Rules are first-match and
/// the most specific project wins, so a deny rule or a strict project that is
/// dropped would hand its requests to an allow rule further down or a trusted
/// folder above. A rule or project that does not read whole is therefore read
/// field by field (`salvage_item`) and kept when everything that decides what
/// it does was read. One that cannot be kept turns off, for this run, every
/// allow rule and every rule that lowers a risk to LOW, and makes trusted
/// projects count as normal; only a rule that was off anyway, or a trusted
/// project, goes without that. An automatic-approval limit that cannot be
/// read is "none". Saving is refused meanwhile, so the file keeps them all.
fn salvage(file: &Map<String, Value>) -> (Settings, Vec<String>, Held) {
    let fits = |object: &Map<String, Value>| serde_json::from_value::<Settings>(Value::Object(object.clone())).is_ok();
    let mut merged = match serde_json::to_value(Settings::default()) {
        Ok(Value::Object(map)) => map,
        _ => Map::new(),
    };
    let mut defaulted = Vec::new();
    // A rule or project was lost that may have restricted something.
    let mut lost = false;
    for (key, value) in file {
        let with = |merged: &Map<String, Value>, value: Value| {
            let mut candidate = merged.clone();
            candidate.insert(key.clone(), value);
            candidate
        };
        let whole = with(&merged, value.clone());
        if fits(&whole) {
            merged = whole;
            continue;
        }
        // List items, and the keys of a nested object, do not depend on each
        // other: each is tried on its own, then the ones that fit together.
        let part = match value {
            Value::Array(items) => {
                let mut kept: Vec<Value> = Vec::new();
                for (i, item) in items.iter().enumerate() {
                    if fits(&with(&merged, Value::Array(vec![item.clone()]))) {
                        kept.push(item.clone());
                        continue;
                    }
                    match salvage_item(key, item) {
                        Some((item, fields)) => {
                            defaulted.extend(fields.into_iter().map(|field| format!("{key}[{i}].{field}")));
                            kept.push(item);
                        }
                        None => {
                            defaulted.push(format!("{key}[{i}]"));
                            lost |= restricts(key, item);
                        }
                    }
                }
                Some(Value::Array(kept))
            }
            Value::Object(inner) => {
                let base = merged.get(key).and_then(Value::as_object).cloned().unwrap_or_default();
                let mut kept = base.clone();
                for (name, inner_value) in inner {
                    let mut trial = base.clone();
                    trial.insert(name.clone(), inner_value.clone());
                    if fits(&with(&merged, Value::Object(trial))) {
                        kept.insert(name.clone(), inner_value.clone());
                    } else {
                        defaulted.push(format!("{key}.{name}"));
                    }
                }
                Some(Value::Object(kept))
            }
            _ => None,
        };
        match part.map(|part| with(&merged, part)).filter(|candidate| fits(candidate)) {
            Some(candidate) => merged = candidate,
            // Not even the shape fits (a list where a word belongs): the default stays.
            None => {
                defaulted.retain(|d| !d.starts_with(&format!("{key}[")) && !d.starts_with(&format!("{key}.")));
                defaulted.push(key.clone());
                lost |= matches!(key.as_str(), "rules" | "projects");
            }
        }
    }
    let mut settings: Settings = serde_json::from_value(Value::Object(merged)).unwrap_or_default();
    let mut held = Held::default();
    if lost {
        for rule in settings.rules.iter_mut().filter(|r| r.enabled && matches!(r.action.as_str(), "allow" | "low")) {
            rule.enabled = false;
            held.permissive = true;
        }
        for project in settings.projects.iter_mut().filter(|p| p.mode == "trusted") {
            project.mode = "normal".into();
            held.permissive = true;
        }
    }
    if defaulted.iter().any(|d| d == "autoAllowMax") {
        settings.auto_allow_max = "none".into();
        held.auto_allow = true;
    }
    (settings, defaulted, held)
}

/// A rule (`key` "rules") or project ("projects") that does not read whole,
/// read field by field over its defaults: kept, with the fields that fell
/// back listed, only when everything that decides what it does was read — a
/// rule's action, tool, pattern, mode and project, and whether it is on unless
/// it only ever restricts (deny, ask, critical); a project's path and mode.
/// Its id, name, message or note may fall back.
fn salvage_item(key: &str, item: &Value) -> Option<(Value, Vec<String>)> {
    fn fields_of<T: Serialize>(value: T) -> Map<String, Value> {
        serde_json::to_value(value).ok().and_then(|v| v.as_object().cloned()).unwrap_or_default()
    }
    let given = item.as_object()?;
    let (mut built, decides): (Map<String, Value>, &[&str]) = match key {
        "rules" => {
            let restricts =
                given.get("action").and_then(Value::as_str).is_some_and(|a| matches!(a, "deny" | "ask" | "critical"));
            let decides: &[&str] = if restricts {
                &["action", "tool", "pattern", "mode", "project"]
            } else {
                &["action", "tool", "pattern", "mode", "project", "enabled"]
            };
            (fields_of(UserRule::default()), decides)
        }
        "projects" => (fields_of(ProjectPolicy::default()), &["path", "mode"]),
        _ => return None,
    };
    let reads = |fields: &Map<String, Value>| {
        let value = Value::Object(fields.clone());
        match key {
            "rules" => serde_json::from_value::<UserRule>(value).is_ok(),
            _ => serde_json::from_value::<ProjectPolicy>(value).is_ok(),
        }
    };
    let mut fell_back = Vec::new();
    for (name, value) in given {
        let mut trial = built.clone();
        trial.insert(name.clone(), value.clone());
        if reads(&trial) {
            built = trial;
        } else {
            fell_back.push(name.clone());
        }
    }
    (!fell_back.iter().any(|name| decides.contains(&name.as_str()))).then_some((Value::Object(built), fell_back))
}

/// Whether leaving out `item` of `key` could let something through that the
/// file restricted: anything but a rule that was off anyway or a trusted
/// project (losing one only takes trust away).
fn restricts(key: &str, item: &Value) -> bool {
    match key {
        "rules" => item.get("enabled") != Some(&Value::Bool(false)),
        "projects" => item.get("mode").and_then(Value::as_str) != Some("trusted"),
        _ => false,
    }
}

/// Keeps the bytes of a settings file that could not be used, next to it as
/// settings.json.unreadable-<stamp> (an identical copy kept earlier is reused,
/// so restarting with the same broken file does not pile up copies). `bytes`
/// is None when the file could not be read; a plain copy is tried then.
fn keep_unreadable(path: &Path, bytes: Option<&[u8]>) -> Option<PathBuf> {
    let name = path.file_name()?.to_string_lossy().into_owned();
    let prefix = format!("{name}.unreadable-");
    if let (Some(bytes), Some(dir)) = (bytes, path.parent()) {
        let earlier = std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).find(|p| {
            p.file_name().is_some_and(|n| n.to_string_lossy().starts_with(&prefix))
                && std::fs::metadata(p).is_ok_and(|m| m.len() == bytes.len() as u64)
                && std::fs::read(p).is_ok_and(|have| have == bytes)
        });
        if earlier.is_some() {
            return earlier;
        }
    }
    let target = path.with_file_name(format!("{prefix}{}", crate::sys::local_time().compact()));
    match bytes {
        Some(bytes) => write_new_private(&target, bytes).ok(),
        None => {
            let copied = std::fs::read(path).ok()?;
            write_new_private(&target, &copied).ok()
        }
    }
}

// ── Saving ────────────────────────────────────────────────────────────────────

#[derive(Debug)]
pub enum SaveError {
    /// settings.json could not be used at start; it is left alone until a restart.
    Unreadable,
    Io(std::io::Error),
}

impl std::fmt::Display for SaveError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Unreadable => {
                f.write_str("settings.json could not be read at start, so it is left as it is until Nobi restarts")
            }
            Self::Io(err) => err.fmt(f),
        }
    }
}

impl SaveError {
    /// The error the settings window understands: `settings_unreadable`, or
    /// `save_failed: <why>`.
    pub fn code(&self) -> String {
        match self {
            Self::Unreadable => "settings_unreadable".into(),
            Self::Io(err) => format!("save_failed: {err}"),
        }
    }
}

pub fn save(settings: &Settings) -> Result<(), SaveError> {
    save_checked(PROBLEM.get(), &settings_path(), settings)
}

/// `save`, given what was wrong with the file at start.
fn save_checked(problem: Option<&LoadProblem>, path: &Path, settings: &Settings) -> Result<(), SaveError> {
    if problem.is_some() {
        return Err(SaveError::Unreadable);
    }
    save_to(path, settings).map_err(SaveError::Io)
}

/// Writes the preferences to a temporary file and renames it into place, so a
/// crash or a full disk mid-write leaves the previous settings.json intact
/// instead of a truncated one that would load as defaults. One save at a time,
/// each with a temporary file of its own: two overlapping saves (the settings
/// window and the mascot's delayed one) can never splice their bytes together.
/// A settings.json that is a symlink stays one; the file it names is replaced.
fn save_to(path: &Path, settings: &Settings) -> std::io::Result<()> {
    static SAVING: Mutex<()> = Mutex::new(());
    let _one_at_a_time = SAVING.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(dir) = path.parent().filter(|d| !d.as_os_str().is_empty()) {
        private_dir(dir)?;
    }
    let json = for_older_ones(settings).and_then(|file| serde_json::to_vec_pretty(&file));
    let mut json = json.map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    json.push(b'\n');
    let target = real_path(path);
    let temp = temp_beside(&target, "tmp");
    let written = write_private(&temp, &json).and_then(|_| std::fs::rename(&temp, &target));
    if written.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    written
}

/// Keeps a dated copy of settings.json before something replaces all of it
/// (an import, a reset). None when there is no file, or no copy could be made.
pub fn keep_copy() -> Option<PathBuf> {
    let path = settings_path();
    let bytes = std::fs::read(&path).ok()?;
    // Ending in ".json", it is one of the files the import offers.
    write_new_private(&path.with_file_name(format!("settings.bak-{}.json", crate::sys::local_time().compact())), &bytes)
        .ok()
}

// ── What an import would let through ──────────────────────────────────────────

/// Something other settings guard less than the present ones do.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Looser {
    /// "brake", "bypass", "guard", "hold", "ceiling", "categories", "rules", "lost", "trusted", "strict",
    /// "undo", "allowKey", "packages", "phone", "phoneWork", "events" or "history".
    pub what: &'static str,
    /// Which ones: the categories, the rules, the folders, the events; the new ceiling, the days,
    /// the shortcut. Nothing where the word says it all.
    pub names: Vec<String>,
}

/// A rule as what it fits, behind the name it goes by: a file may call one that allows
/// everything “Deny force push”.
fn called(rule: &UserRule) -> String {
    let or_all = |what: &str| if what.trim().is_empty() { "*".to_string() } else { what.trim().to_string() };
    let fits = format!("{} · {}", or_all(&rule.tool), or_all(&rule.pattern));
    if rule.name.trim().is_empty() {
        fits
    } else {
        format!("{} ({fits})", rule.name.trim())
    }
}

/// The settings `next` where they guard less than `now`, and as they are with that left out:
/// switches stay, rules that allow come switched off, folders untrusted, and what denies or asks
/// now, and the strict folders, are kept.
pub fn looser(now: &Settings, next: &Settings) -> (Vec<Looser>, Settings) {
    // As they would be in force: a value nobody knows is another one then ("Medium", 3 days).
    let next = &next.clone().sanitized();
    let mut kept = next.clone();
    let mut found = Vec::new();
    let mut say = |what: &'static str, names: Vec<String>| found.push(Looser { what, names });
    let strictness = |word: &str| BRAKE.iter().position(|b| *b == word).unwrap_or(BRAKE.len());
    if strictness(&next.brake) > strictness(&now.brake) {
        say("brake", Vec::new());
        kept.brake.clone_from(&now.brake);
    }
    if strictness(&next.brake_bypass) > strictness(&now.brake_bypass) {
        say("bypass", Vec::new());
        kept.brake_bypass.clone_from(&now.brake_bypass);
    }
    if now.input_guard && !next.input_guard {
        say("guard", Vec::new());
        kept.input_guard = true;
    }
    if next.hold_ms < now.hold_ms || next.hold_critical_ms < now.hold_critical_ms {
        say("hold", Vec::new());
        kept.hold_ms = next.hold_ms.max(now.hold_ms);
        kept.hold_critical_ms = next.hold_critical_ms.max(now.hold_critical_ms);
    }
    let height = |word: &str| ["none", "low", "medium"].iter().position(|c| *c == word).unwrap_or(0);
    if height(&next.auto_allow_max) > height(&now.auto_allow_max) {
        say("ceiling", vec![next.auto_allow_max.clone()]);
        kept.auto_allow_max.clone_from(&now.auto_allow_max);
    }
    let off: Vec<String> =
        next.disabled_categories.iter().filter(|c| !now.disabled_categories.contains(c)).cloned().collect();
    if !off.is_empty() {
        let label = |id: &String| {
            let known = crate::risk::categories().into_iter().find(|c| c.id == id);
            known.map_or_else(|| id.clone(), |c| c.label.to_string())
        };
        say("categories", off.iter().map(label).collect());
        kept.disabled_categories.retain(|c| !off.contains(c));
    }
    let alike = |a: &UserRule, b: &UserRule| {
        (&a.tool, &a.pattern, &a.mode, &a.project, &a.action) == (&b.tool, &b.pattern, &b.mode, &b.project, &b.action)
    };
    let same = |a: &UserRule, b: &UserRule| a.enabled && alike(a, b);
    let mut allows = Vec::new();
    for rule in kept.rules.iter_mut().filter(|rule| rule.enabled && loosens(&rule.action)) {
        if !now.rules.iter().any(|had| same(had, rule)) {
            allows.push(called(rule));
            rule.enabled = false;
        }
    }
    if !allows.is_empty() {
        say("rules", allows);
    }
    // The first rule that fits decides: one of these is lost, too, where a milder one that wasn't
    // before it comes before it.
    let strictly = |rule: &UserRule| match rule.action.trim().to_ascii_lowercase().as_str() {
        "deny" => 3,
        "critical" | "high" => 2,
        "ask" => 1,
        _ => 0,
    };
    let holds = |(at, had): &(usize, &UserRule)| {
        let Some(then) = next.rules.iter().position(|rule| same(rule, had)) else { return false };
        next.rules[..then]
            .iter()
            .filter(|rule| rule.enabled && strictly(rule) < strictly(had))
            .all(|milder| now.rules[..*at].iter().any(|before| same(before, milder)))
    };
    let guards = now.rules.iter().enumerate().filter(|(_, rule)| rule.enabled && !loosens(&rule.action));
    let lost: Vec<&UserRule> = guards.filter(|had| !holds(had)).map(|(_, had)| had).collect();
    if !lost.is_empty() {
        say("lost", lost.iter().map(|rule| called(rule)).collect());
        // The first rule that fits decides: they come before the others, as they stood.
        kept.rules.retain(|rule| !lost.iter().any(|had| alike(rule, had)));
        kept.rules.splice(..0, lost.into_iter().cloned());
    }
    let mut trusted = Vec::new();
    for project in kept.projects.iter_mut().filter(|p| p.mode == "trusted") {
        if !now.projects.iter().any(|had| had.mode == "trusted" && had.path == project.path) {
            trusted.push(project.path.clone());
            project.mode = "normal".into();
        }
    }
    if !trusted.is_empty() {
        say("trusted", trusted);
    }
    let mut unbound = Vec::new();
    for had in now.projects.iter().filter(|p| p.mode == "strict") {
        if !next.projects.iter().any(|p| p.mode == "strict" && p.path == had.path) {
            unbound.push(had.path.clone());
            kept.projects.retain(|p| p.path != had.path);
            kept.projects.push(had.clone());
        }
    }
    if !unbound.is_empty() {
        say("strict", unbound);
    }
    if next.undo_days < now.undo_days {
        say("undo", vec![next.undo_days.to_string()]);
        kept.undo_days = now.undo_days;
    }
    if !next.hotkeys.allow.is_empty() && next.hotkeys.allow != now.hotkeys.allow {
        say("allowKey", vec![next.hotkeys.allow.clone()]);
        kept.hotkeys.allow.clone_from(&now.hotkeys.allow);
    }
    if now.package_check && !next.package_check {
        say("packages", Vec::new());
        kept.package_check = true;
    }
    if !now.phone_approvals && next.phone_approvals {
        say("phone", Vec::new());
        kept.phone_approvals = false;
    }
    if !now.phone_work && next.phone_work {
        say("phoneWork", Vec::new());
        kept.phone_work = false;
    }
    // Without these two, the next update of the hooks leaves the island and the brake deaf.
    let has = |s: &Settings, event: &str| s.hook_events.iter().any(|e| e == event);
    let deaf = ["PermissionRequest", "PreToolUse"].into_iter().filter(|e| has(now, e) && !has(next, e));
    let deaf: Vec<String> = deaf.map(String::from).collect();
    if !deaf.is_empty() {
        kept.hook_events.extend(deaf.iter().cloned());
        say("events", deaf);
    }
    if now.audit_enabled && !next.audit_enabled {
        say("history", Vec::new());
        kept.audit_enabled = true;
    }
    (found, kept)
}

// ── Import and export ─────────────────────────────────────────────────────────

/// Every exported file carries this key, so an import can tell it apart from
/// other JSON (Claude Code's own settings.json above all).
pub const EXPORT_MARKER: &str = "nobiSettings";

/// Top-level keys of Claude Code's settings.json. Nobi's settings have none
/// of them, so a file that does is never imported.
const CLAUDE_KEYS: &[&str] = &["hooks", "permissions", "env", "model", "statusLine"];

/// The export file: the marker first, then every setting but the island's spot, which is of this desk alone.
pub fn export_json(settings: &Settings) -> Result<String, String> {
    let mut body = Map::new();
    body.insert(EXPORT_MARKER.into(), Value::from(1));
    match serde_json::to_value(settings).map_err(|e| e.to_string())? {
        Value::Object(mut fields) => {
            fields.remove("islandSpot");
            body.extend(fields);
        }
        _ => return Err("settings did not serialise as an object".into()),
    }
    let mut text = serde_json::to_string_pretty(&Value::Object(body)).map_err(|e| e.to_string())?;
    text.push('\n');
    Ok(text)
}

fn invalid(err: String) -> String {
    say!("Not a valid Nobi settings file: {err}", "Geçerli bir Nobi ayar dosyası değil: {err}", err = err)
}

/// What a file of settings says. Only Nobi's own are accepted: a file with the export marker, or
/// at least three of Nobi's keys, and in either case none of Claude Code's (`not_nobi_settings`
/// otherwise). A BOM, or UTF-16, is fine, as it is for settings.json itself.
fn read_import(bytes: &[u8]) -> Result<Map<String, Value>, String> {
    let text = json_bytes(bytes).map_err(invalid)?;
    let value: Value = serde_json::from_slice(&text).map_err(|e| invalid(e.to_string()))?;
    match value {
        Value::Object(map) if is_nobi_settings(&map) => Ok(map),
        _ => Err("not_nobi_settings".into()),
    }
}

/// A copy of earlier settings, whole: what it doesn't say is as it was then.
pub fn parse_copy(bytes: &[u8]) -> Result<Settings, String> {
    let map = read_import(bytes)?;
    let settings = serde_json::from_value(Value::Object(map.clone())).map_err(|e| invalid(e.to_string()))?;
    Ok(as_it_was(settings, &map))
}

/// A file picked for import, on top of the settings `now`: what it doesn't say stays as it is.
/// Somebody's file with a tone in it, or one from an older Nobi, takes nobody's rules away.
pub fn parse_import(bytes: &[u8], now: &Settings) -> Result<Settings, String> {
    let mut file = read_import(bytes)?;
    // 4.6.4 still wrote it down: where the island is on the desk the file comes from.
    file.remove("islandSpot");
    let Ok(Value::Object(mut all)) = serde_json::to_value(now) else { return Err(invalid(String::new())) };
    for (key, value) in file {
        match (all.get_mut(&key), value) {
            (Some(Value::Object(mine)), Value::Object(theirs)) => mine.extend(theirs),
            (_, value) => {
                all.insert(key, value);
            }
        }
    }
    serde_json::from_value(Value::Object(all)).map_err(|e| invalid(e.to_string()))
}

// ── A rule set on its own ─────────────────────────────────────────────────────

/// The key a rule set carries (`{"nobiRules": 1, "rules": [...]}`): only the
/// rules, so one can be handed to a colleague without the rest of the settings.
pub const RULES_MARKER: &str = "nobiRules";

/// What an import of rules answers for any other file.
pub const NOT_RULES: &str = "not_nobi_rules";

/// The most rules one file may bring, and the longest text one field may hold.
/// A rule set is something a person reads before adding it.
pub const RULES_IMPORT_MAX: usize = 200;
const RULE_TEXT_MAX: usize = 4000;

/// The rules as a file of their own. Each rule goes without its id (the
/// importing side gives it one) and without its folder: a path on this
/// computer means nothing on another, and says where the user keeps things.
pub fn export_rules_json(rules: &[UserRule]) -> Result<String, String> {
    let portable: Vec<Value> = rules
        .iter()
        .map(|rule| {
            let mut rule = rule.clone();
            rule.id.clear();
            rule.project.clear();
            let mut value = serde_json::to_value(rule).map_err(|e| e.to_string())?;
            if let Value::Object(fields) = &mut value {
                fields.remove("id");
                fields.remove("project");
            }
            Ok(value)
        })
        .collect::<Result<_, String>>()?;
    let mut body = Map::new();
    body.insert(RULES_MARKER.into(), Value::from(1));
    body.insert("rules".into(), Value::Array(portable));
    let mut text = serde_json::to_string_pretty(&Value::Object(body)).map_err(|e| e.to_string())?;
    text.push('\n');
    Ok(text)
}

/// Reads the rules of a file picked for import: a rule set, or a whole Nobi
/// settings export (its rules only). Nothing is added here: the window shows
/// what was read and the user picks.
///
/// Every rule that would let something through arrives switched off, whatever
/// the file says: a rule somebody else wrote approves nothing until the user
/// has turned it on. Ids and folders are dropped, as an export drops them.
pub fn parse_rules_import(bytes: &[u8]) -> Result<Vec<UserRule>, String> {
    let invalid = |err: String| {
        say!("Not a valid Nobi rules file: {err}", "Geçerli bir Nobi kural dosyası değil: {err}", err = err)
    };
    let text = json_bytes(bytes).map_err(invalid)?;
    let value: Value = serde_json::from_slice(&text).map_err(|e| invalid(e.to_string()))?;
    let Value::Object(mut map) = value else { return Err(NOT_RULES.into()) };
    let marked = map.get(RULES_MARKER).and_then(Value::as_u64).is_some_and(|v| v >= 1);
    if CLAUDE_KEYS.iter().any(|key| map.contains_key(*key)) || !(marked || is_nobi_settings(&map)) {
        return Err(NOT_RULES.into());
    }
    let Some(Value::Array(list)) = map.remove("rules") else { return Err(NOT_RULES.into()) };
    if list.len() > RULES_IMPORT_MAX {
        return Err(invalid(say!(
            "it holds {n} rules, {max} at most are read",
            "{n} kural var, en fazla {max} alınır",
            n = list.len(),
            max = RULES_IMPORT_MAX
        )));
    }
    let mut rules = Vec::with_capacity(list.len());
    for (i, item) in list.into_iter().enumerate() {
        let mut rule: UserRule = serde_json::from_value(item).map_err(|e| invalid(format!("#{}: {e}", i + 1)))?;
        let longest = [&rule.name, &rule.tool, &rule.pattern, &rule.message].map(|t| t.len()).into_iter().max();
        if longest.unwrap_or(0) > RULE_TEXT_MAX {
            return Err(invalid(say!(
                "#{rule}: a field is longer than {max} bytes",
                "#{rule}: bir alan {max} bayttan uzun",
                rule = i + 1,
                max = RULE_TEXT_MAX
            )));
        }
        rule.id.clear();
        rule.project.clear();
        if rule.tool.trim().is_empty() {
            rule.tool = "*".into();
        }
        if loosens(&rule.action) {
            rule.enabled = false;
        }
        rules.push(rule);
    }
    Ok(rules)
}

/// Whether a rule with this action can make a request easier to pass: an
/// allow, or a re-score below high. `deny`, `ask`, `high` and `critical` only
/// ever tighten; a word Nobi doesn't know counts as loosening.
fn loosens(action: &str) -> bool {
    !matches!(action.trim().to_ascii_lowercase().as_str(), "deny" | "ask" | "high" | "critical")
}

fn is_nobi_settings(map: &Map<String, Value>) -> bool {
    if CLAUDE_KEYS.iter().any(|key| map.contains_key(*key)) {
        return false;
    }
    if map.get(EXPORT_MARKER).and_then(Value::as_u64).is_some_and(|v| v >= 1) {
        return true;
    }
    let known = match serde_json::to_value(Settings::default()) {
        Ok(Value::Object(fields)) => fields,
        _ => return false,
    };
    map.keys().filter(|key| known.contains_key(*key)).count() >= 3
}

// ── Files ─────────────────────────────────────────────────────────────────────

const BOM: &[u8] = &[0xEF, 0xBB, 0xBF];

pub(crate) fn strip_bom(bytes: &[u8]) -> &[u8] {
    bytes.strip_prefix(BOM).unwrap_or(bytes)
}

/// One of Nobi's own JSON files (settings, agenda) as the UTF-8 that serde_json reads. Notepad saves
/// UTF-8 with a BOM, which serde_json refuses; Windows PowerShell 5's
/// `Out-File` and `>` save UTF-16LE with its BOM (`FF FE`), and `-Encoding
/// BigEndianUnicode` UTF-16BE (`FE FF`). Marked UTF-16 is decoded strictly: a
/// stray byte or a lone surrogate is an error, never a guess. Unmarked bytes
/// are read as UTF-8 (PowerShell always marks UTF-16). For Nobi's own files
/// only: Claude Code can't read a UTF-16 settings.json, so hooks.rs keeps
/// using `strip_bom`.
pub(crate) fn json_bytes(bytes: &[u8]) -> Result<std::borrow::Cow<'_, [u8]>, String> {
    fn utf16(rest: &[u8], unit: fn([u8; 2]) -> u16) -> Result<Vec<u8>, String> {
        let bad = || {
            crate::i18n::pick(
                "the file is marked UTF-16 but isn't valid UTF-16",
                "dosya UTF-16 olarak işaretli ama geçerli UTF-16 değil",
            )
            .to_string()
        };
        // A byte left over after the last pair is half a unit: invalid.
        let (pairs, odd) = rest.as_chunks::<2>();
        if !odd.is_empty() {
            return Err(bad());
        }
        let units: Vec<u16> = pairs.iter().copied().map(unit).collect();
        String::from_utf16(&units).map(String::into_bytes).map_err(|_| bad())
    }
    if let Some(rest) = bytes.strip_prefix(&[0xFF, 0xFE]) {
        return utf16(rest, u16::from_le_bytes).map(std::borrow::Cow::Owned);
    }
    if let Some(rest) = bytes.strip_prefix(&[0xFE, 0xFF]) {
        return utf16(rest, u16::from_be_bytes).map(std::borrow::Cow::Owned);
    }
    Ok(std::borrow::Cow::Borrowed(strip_bom(bytes)))
}

/// Creates one of Nobi's own folders, private to the user on Unix (0700),
/// and tightens one that already exists (`tighten`).
pub(crate) fn private_dir(dir: &Path) -> std::io::Result<()> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
        std::fs::DirBuilder::new().recursive(true).mode(0o700).create(dir)?;
        let meta = std::fs::metadata(dir)?;
        tighten(dir, &meta, || std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700)))
    }
    #[cfg(not(unix))]
    std::fs::create_dir_all(dir)
}

/// Folders and files of the user's that could not be made private, each named
/// once in the log (`take_loose`), and what the log has yet to say about them.
static LOOSE: Mutex<(Vec<PathBuf>, Vec<String>)> = Mutex::new((Vec::new(), Vec::new()));

/// Makes `path` (described by `meta`) the user's alone with `change` when
/// others may read it. Where that is refused for one of the user's own folders
/// or files — a file system without Unix modes (vfat, exFAT, some network
/// shares), or a mode pinned by an attribute — it is used as it is, because
/// what goes into it (every decision in the history) matters more; files
/// created in it are still 0600, and the log says so once. One that belongs to
/// another account is refused, as before.
#[cfg(unix)]
pub(crate) fn tighten(
    path: &Path,
    meta: &std::fs::Metadata,
    change: impl FnOnce() -> std::io::Result<()>,
) -> std::io::Result<()> {
    use std::os::unix::fs::{MetadataExt, PermissionsExt};
    if meta.permissions().mode() & 0o077 == 0 {
        return Ok(());
    }
    match change() {
        Ok(()) => Ok(()),
        // SAFETY: geteuid has no preconditions and cannot fail.
        Err(err) if meta.uid() == unsafe { libc::geteuid() } => {
            let mut loose = LOOSE.lock().unwrap_or_else(PoisonError::into_inner);
            if !loose.0.iter().any(|p| p == path) {
                loose.0.push(path.to_path_buf());
                loose.1.push(format!(
                    "{} could not be made private ({err}); it is used as it is, so other accounts may be able to \
                     read it — check the file system it is on",
                    path.display()
                ));
            }
            Ok(())
        }
        Err(err) => Err(err),
    }
}

/// What the log has not yet said about folders and files left readable (`tighten`).
pub(crate) fn take_loose() -> Vec<String> {
    std::mem::take(&mut LOOSE.lock().unwrap_or_else(PoisonError::into_inner).1)
}

/// Writes a whole file only the user can read (0600 on Unix), flushed to disk.
pub(crate) fn write_private(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    write_as_private(path, bytes)?.sync_all()
}

/// Puts `bytes` in the place of a private file, or leaves the file as it was: whoever
/// reads it meanwhile finds one or the other, whole.
pub(crate) fn replace_private(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        private_dir(dir)?;
    }
    let fresh = path.with_extension("json.tmp");
    let written = write_private(&fresh, bytes).and_then(|()| std::fs::rename(&fresh, path));
    if written.is_err() {
        let _ = std::fs::remove_file(&fresh);
    }
    written
}

/// `write_private` without the wait for the disk, where something waits for it
/// and a power cut would only lose a list of files (undo.rs).
pub(crate) fn write_private_quick(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    write_as_private(path, bytes).map(drop)
}

fn write_as_private(path: &Path, bytes: &[u8]) -> std::io::Result<std::fs::File> {
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options.open(path)?;
    file.write_all(bytes)?;
    Ok(file)
}

/// Like `write_private`, but never over an existing file: `path` when it is
/// free, else `path-2`, `path-3`… Returns where it went.
pub(crate) fn write_new_private(path: &Path, bytes: &[u8]) -> std::io::Result<PathBuf> {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    for n in 1..100 {
        let candidate = if n == 1 { path.to_path_buf() } else { path.with_file_name(format!("{name}-{n}")) };
        let mut options = std::fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        match options.open(&candidate) {
            Ok(mut file) => {
                file.write_all(bytes)?;
                file.sync_all()?;
                return Ok(candidate);
            }
            Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(err) => return Err(err),
        }
    }
    Err(std::io::Error::new(std::io::ErrorKind::AlreadyExists, format!("{} and 98 more exist", path.display())))
}

/// The file `path` names once symlinks are followed (a dotfiles setup links
/// settings.json into a repository). Replacing that file keeps the link a link
/// instead of turning it into a plain file the repository never sees.
pub(crate) fn real_path(path: &Path) -> PathBuf {
    let mut current = path.to_path_buf();
    for _ in 0..32 {
        match std::fs::symlink_metadata(&current) {
            Ok(meta) if meta.file_type().is_symlink() => match std::fs::read_link(&current) {
                Ok(target) if target.is_absolute() => current = target,
                Ok(target) => current = current.parent().unwrap_or(Path::new("")).join(target),
                Err(_) => break,
            },
            _ => break,
        }
    }
    current
}

/// A temporary file next to `target`, with a name no other write of this
/// process uses: `<name>.<tag>-<pid>-<n>`.
pub(crate) fn temp_beside(target: &Path, tag: &str) -> PathBuf {
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let name = target.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let n = NEXT.fetch_add(1, Ordering::Relaxed);
    target.with_file_name(format!("{name}.{tag}-{}-{n}", std::process::id()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_old_file_still_loads_with_defaults() {
        let old = r#"{"soundEnabled":false,"soundVolume":0.2,"holdMs":900}"#;
        let s: Settings = serde_json::from_str::<Settings>(old).unwrap().sanitized();
        assert!(!s.sound_enabled);
        assert_eq!(s.hold_ms, 900);
        assert_eq!(s.hook_events.len(), ALL_EVENTS.len() - 1);
        assert!(!s.hook_events.iter().any(|e| e == "StatusLine"), "the status line is opt-in");
        assert!(s.island_questions);
        assert_eq!(s.hotkeys.deny, "Ctrl+Alt+D");
        assert!(s.buddy, "the desktop mascot is on for people upgrading");
        assert_eq!(s.buddy_pos, None, "and starts in its corner");
        let placed: Settings = serde_json::from_str(r#"{"buddyPos":[1530,812]}"#).unwrap();
        assert_eq!(placed.sanitized().buddy_pos, Some([1530, 812]));
        assert_eq!((s.buddy_size, s.island_size), (100, 100));
        assert!(!s.agenda_stays && Settings::default().agenda_stays, "a new install has nothing to catch up on");
        let odd: Settings = serde_json::from_str(r#"{"islandSize":7}"#).unwrap();
        assert_eq!(odd.sanitized().island_size, ISLAND_SIZE.0);
        assert_eq!((s.focus_minutes, s.island_mascot_size), (25, 100));
        assert!(s.assistant_use_apps);
        let huge: Settings = serde_json::from_str(r#"{"buddySize":900}"#).unwrap();
        assert_eq!(huge.sanitized().buddy_size, 200);
    }

    /// What somebody had in 4.6.4, with the three fields for commands said aloud, which nothing reads any more.
    #[test]
    fn a_file_with_fields_that_are_gone_loses_nothing_else() {
        const OLD: &str = include_str!("../../tests/fixtures/settings-4.6.4.json");
        let mut file: Value = serde_json::from_str(OLD).unwrap();
        for (of, gone) in [("", "listen"), ("", "listenLang"), ("/hotkeys", "listen")] {
            let fields = file.pointer_mut(of).and_then(Value::as_object_mut).unwrap();
            assert!(fields.remove(gone).is_some(), "the file has {of}/{gone}");
        }
        // What has come since the file was written, as on a new install.
        file["otherAgents"] = serde_json::json!([]);
        file["limitsFrom"] = serde_json::json!([]);
        file["projectNotes"] = true.into();
        file["pastSessions"] = false.into();
        file["purpose"] = "".into();
        file["phoneDone"] = false.into();
        file["phoneWork"] = false.into();
        file["talkLevel"] = "normal".into();
        file["saysDays"] = true.into();
        file["mascotName"] = "".into();
        file["mascotGarment"] = "none".into();
        file["muse"] = false.into();
        file["museOften"] = "normal".into();
        file["museKeeps"] = true.into();
        file["mascotShape"] = "round".into();
        file["projectHeads"] = false.into();
        file["buddySatchel"] = true.into();
        file["hotkeys"]["launch"] = Settings::default().hotkeys.launch.into();
        // The page Voice: a talk's devices, language and turns, which news is said and how, and who is dictated to.
        let new = serde_json::to_value(Settings::default()).unwrap();
        for field in [
            "talkMic",
            "talkSpeaker",
            "talkLang",
            "talkOver",
            "talkText",
            "speakNews",
            "speakRate",
            "speakVolume",
            "speakTone",
            "dictateBy",
        ] {
            file[field] = new[field].clone();
        }
        file["hotkeys"]["dictate"] = "".into();
        let kept = |settings: &Settings| serde_json::to_value(settings).unwrap();
        let loaded = load_text("gone-fields", OLD);
        assert_eq!(loaded.problem, None);
        assert_eq!(kept(&loaded.settings), file);
        // As an export, and as the copy that lies beside an import.
        let export = OLD.replacen('{', "{\n  \"nobiSettings\": 1,", 1);
        assert_eq!(kept(&parse_import(export.as_bytes(), &Settings::default()).unwrap()), file);
        assert_eq!(kept(&parse_copy(OLD.as_bytes()).unwrap()), file);
    }

    #[test]
    fn nonsense_is_clamped() {
        let s = Settings {
            hold_ms: 0,
            hold_critical_ms: 1,
            auto_allow_max: "high".into(),
            position: "middle".into(),
            edge: "side".into(),
            hook_events: vec!["Stop".into(), "Bogus".into()],
            quiet_from: "25:30".into(),
            quiet_to: "7:5".into(),
            talk_silence: 7,
            ..Settings::default()
        }
        .sanitized();
        assert_eq!(s.talk_silence, 60);
        // A time that can't be read is that end's default; one that can keeps its meaning.
        assert_eq!((s.quiet_from.as_str(), s.quiet_to.as_str()), ("23:00", "07:05"));
        let midnight =
            Settings { quiet_from: "22:00".into(), quiet_to: "24:00".into(), ..Settings::default() }.sanitized();
        assert_eq!((midnight.quiet_from.as_str(), midnight.quiet_to.as_str()), ("22:00", "00:00"));
        assert_eq!(s.hold_ms, 400);
        assert!(s.hold_critical_ms >= s.hold_ms);
        assert_eq!(s.auto_allow_max, "none", "high can never be auto-allowed");
        assert_eq!(s.position, "center");
        assert_eq!(s.edge, "top");
        assert_eq!(s.hook_events, vec!["Stop".to_string()]);
    }

    #[test]
    fn what_is_spoken_keeps_to_what_there_is() {
        let s = Settings {
            talk_lang: "klingon".into(),
            talk_mic: AudioDevice { id: "a1".into(), name: " Desk\u{7} mic ".into() },
            talk_speaker: AudioDevice { id: "b2".into(), name: String::new() },
            speak_news: vec!["morning".into(), "done".into(), "done".into(), "gossip".into()],
            speak_rate: 9.0,
            speak_volume: f64::NAN,
            speak_tone: "opera".into(),
            dictate_by: "anybody".into(),
            ..Settings::default()
        }
        .sanitized();
        assert_eq!(s.talk_lang, "", "a language Nobi doesn't speak is Nobi's own");
        assert_eq!(s.talk_mic, AudioDevice { id: "a1".into(), name: "Desk mic".into() });
        assert_eq!(s.talk_speaker, AudioDevice::default(), "nobody could be shown what that is");
        assert_eq!(s.speak_news, ["done", "morning"], "in the list's order, each once, none that isn't there");
        assert_eq!((s.speak_rate, s.speak_volume), (2.0, 0.65));
        assert_eq!(
            (s.speak_tone.as_str(), s.dictate_by.as_str()),
            ("mascot", "system"),
            "nobody listens whom nobody chose"
        );
        let long = AudioDevice { id: "i".repeat(999), name: "n".repeat(999) }.cleaned();
        assert_eq!((long.id.len(), long.name.len()), (DEVICE_LETTERS, DEVICE_LETTERS));
        // What was said before there was a choice is what is said at first.
        let first = Settings::default();
        assert_eq!(first.speak_news, ["request", "question", "done", "failed"]);
        assert!(first.talk_over && first.talk_text && !first.speak);
        let kept = Settings { talk_lang: "de".into(), speak_rate: 0.7, ..Settings::default() }.sanitized();
        assert_eq!((kept.talk_lang.as_str(), kept.speak_rate), ("de", 0.7));
    }

    /// The window's sliders reach these ends (HOLD_MAX_MS and
    /// HOLD_CRITICAL_MAX_MS in settings-model.ts); a hold chosen inside them
    /// stays as it is.
    #[test]
    fn holds_keep_their_upper_ends() {
        let long = Settings { hold_ms: 60_000, hold_critical_ms: 60_000, ..Settings::default() }.sanitized();
        assert_eq!((long.hold_ms, long.hold_critical_ms), (10_000, 20_000));
        let short_critical = Settings { hold_ms: 3_000, hold_critical_ms: 1_000, ..Settings::default() }.sanitized();
        assert_eq!((short_critical.hold_ms, short_critical.hold_critical_ms), (3_000, 3_000), "never under HIGH's");
        let chosen = Settings { hold_ms: 8_000, hold_critical_ms: 15_000, ..Settings::default() }.sanitized();
        assert_eq!((chosen.hold_ms, chosen.hold_critical_ms), (8_000, 15_000));
    }

    #[test]
    fn switched_off_categories_read_as_the_engine_reads_them() {
        let list = |ids: &[&str]| Settings {
            disabled_categories: ids.iter().map(|id| id.to_string()).collect(),
            ..Settings::default()
        };
        // Before 3.0 the three that guard Nobi itself had other names; a
        // locked one can't be off; each id once, in the order given.
        let s = list(&["truncated", "nobetci_self", "nobi_self", "network", "nobetci_kill", "nobetci_unhook"]);
        assert_eq!(s.sanitized().disabled_categories, ["nobi_self", "network", "nobi_kill", "nobi_unhook"]);
        // An everyday choice stays as chosen, and so does an id from a newer version.
        let s = list(&["network", "file_delete", "from_a_newer_version"]);
        assert_eq!(s.sanitized().disabled_categories, ["network", "file_delete", "from_a_newer_version"]);
        assert!(list(&["secret_exfil", "unreadable"]).sanitized().disabled_categories.is_empty());
    }

    /// An automatic-approval limit is read in any case and spacing; one it
    /// doesn't know approves nothing, rather than taking the default "low".
    #[test]
    fn an_unknown_auto_allow_limit_is_off() {
        let limit = |v: &str| Settings { auto_allow_max: v.into(), ..Settings::default() }.sanitized().auto_allow_max;
        for off in ["None", "OFF", "off", "", "  none ", "never", "high", "critical", "lowish"] {
            assert_eq!(limit(off), "none", "{off:?}");
        }
        assert_eq!(limit(" LOW"), "low");
        assert_eq!(limit("Medium "), "medium");
        assert_eq!(limit("medium"), "medium");
        assert_eq!(Settings::default().sanitized().auto_allow_max, "low", "a new install keeps its default");
    }

    /// A brake that can't be read stands where a new install has it: only the
    /// word itself takes it off.
    #[test]
    fn an_unknown_brake_is_on() {
        let read = |v: &str| {
            let s = Settings { brake: v.into(), brake_bypass: v.into(), ..Settings::default() }.sanitized();
            (s.brake, s.brake_bypass)
        };
        let both = |a: &str, b: &str| (a.to_string(), b.to_string());
        for odd in ["", "none", "low", "medium", "yes", "hi gh"] {
            assert_eq!(read(odd), both("high", "critical"), "{odd:?}");
        }
        assert_eq!(read(" OFF "), both("off", "off"));
        assert_eq!(read("High"), both("high", "high"));
        assert_eq!(read("critical"), both("critical", "critical"));
        // A file from before there was a brake.
        let old: Settings = serde_json::from_str(r#"{"holdMs":1200}"#).unwrap();
        assert_eq!((old.brake, old.brake_bypass), both("high", "critical"));
    }

    /// A file that means "off" in its own words keeps a trusted project from
    /// approving anything, and is no problem to report.
    #[test]
    fn a_limit_written_as_off_keeps_a_trusted_project_asking() {
        let file = |limit: &str| {
            format!(
                r#"{{ "autoAllowMax": "{limit}", "projects": [{{ "path": "C:\\Users\\dev\\app", "mode": "trusted" }}] }}"#
            )
        };
        let ask = |loaded: &Loaded| {
            let input = serde_json::json!({ "command": "ls" });
            let req = crate::rules::Request {
                tool: "Bash",
                input: &input,
                cwd: r"C:\Users\dev\app",
                session: "s1",
                truncated: false,
            };
            crate::rules::evaluate(&req, &loaded.settings, &crate::rules::SessionGrants::default()).outcome
        };
        let off = load_text("limit-off", &file("off"));
        assert_eq!(off.settings.auto_allow_max, "none");
        assert!(off.problem.is_none());
        assert_eq!(ask(&off), crate::rules::Outcome::Ask);
        // The same project with the limit at LOW: the trust is real.
        let low = load_text("limit-low", &file("low"));
        assert_eq!(ask(&low), crate::rules::Outcome::Allow);
    }

    #[test]
    fn every_rule_gets_an_id_of_its_own() {
        let rule = |id: &str| UserRule { id: id.into(), ..UserRule::default() };
        let s =
            Settings { rules: vec![rule(""), rule("keep"), rule(""), rule("keep"), rule("")], ..Settings::default() }
                .sanitized();
        let ids: std::collections::HashSet<&str> = s.rules.iter().map(|r| r.id.as_str()).collect();
        assert_eq!(ids.len(), 5, "ids must be unique: {ids:?}");
        assert!(s.rules.iter().all(|r| !r.id.is_empty()));
        assert_eq!(s.rules[1].id, "keep", "an id that is already unique stays");
    }

    #[test]
    fn folder_paths_lose_the_quotes_and_spaces_around_them() {
        // An import or a hand-edited file, cleaned the way the
        // settings window cleans what is typed (kurallar.ts cleanPath).
        let paths = [
            "\"C:\\work\\prod\"",
            "  \"C:\\work\\prod\"\t",
            "'/srv/app'",
            "\" '/home/dev/x' \"",
            "\u{FEFF}/opt/app\n",
            "\"/half/open",
            "/home/dev/it's",
            "\"",
            "\"\"",
            "",
        ];
        let s = Settings {
            projects: paths.iter().map(|p| ProjectPolicy { path: (*p).into(), ..ProjectPolicy::default() }).collect(),
            rules: paths.iter().map(|p| UserRule { project: (*p).into(), ..UserRule::default() }).collect(),
            ..Settings::default()
        }
        .sanitized();
        let expected = [
            "C:\\work\\prod",
            "C:\\work\\prod",
            "/srv/app",
            "/home/dev/x",
            "/opt/app",
            "\"/half/open",
            "/home/dev/it's",
            "\"",
            "",
            "",
        ];
        assert_eq!(s.projects.iter().map(|p| p.path.as_str()).collect::<Vec<_>>(), expected);
        assert_eq!(s.rules.iter().map(|r| r.project.as_str()).collect::<Vec<_>>(), expected);
        // Cleaned, the folder is the session's again.
        let trusted = Settings {
            projects: vec![ProjectPolicy {
                path: "\"C:\\work\\prod\"".into(),
                mode: "trusted".into(),
                note: "".into(),
            }],
            ..Settings::default()
        };
        assert!(crate::rules::policy_for(&trusted.projects, "C:\\work\\prod\\api").is_none(), "quoted: no match");
        let trusted = trusted.sanitized();
        assert_eq!(crate::rules::policy_for(&trusted.projects, "C:\\work\\prod\\api").unwrap().mode, "trusted");
    }

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("nobi-settings-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn files_starting(dir: &Path, prefix: &str) -> Vec<PathBuf> {
        let mut found: Vec<PathBuf> = std::fs::read_dir(dir)
            .unwrap()
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.file_name().is_some_and(|n| n.to_string_lossy().starts_with(prefix)))
            .collect();
        found.sort();
        found
    }

    /// Loads a file that must load cleanly.
    fn clean(path: &Path) -> Settings {
        let loaded = load_from(path);
        assert_eq!(loaded.problem, None, "nothing to report");
        loaded.settings
    }

    #[test]
    fn saving_and_loading_round_trips_and_survives_a_bom() {
        let dir = scratch("roundtrip");
        let path = dir.join("settings.json");

        assert_eq!(clean(&path).hold_ms, Settings::default().hold_ms, "no file yet: defaults");
        assert!(!clean(&path).onboarded, "and a first run");

        let wanted = Settings {
            hold_ms: 900,
            rules: vec![UserRule { id: "r1".into(), pattern: "npm".into(), ..UserRule::default() }],
            ..Settings::default()
        };
        save_to(&path, &wanted).unwrap();
        let back = clean(&path);
        assert_eq!((back.hold_ms, &back.rules), (900, &wanted.rules));
        let leftovers: Vec<_> = std::fs::read_dir(&dir).unwrap().flatten().map(|e| e.file_name()).collect();
        assert_eq!(leftovers.len(), 1, "no temporary file stays behind: {leftovers:?}");

        // Saved by Notepad (or PowerShell 5 with -Encoding UTF8): UTF-8 with a BOM.
        let mut bom = vec![0xEF, 0xBB, 0xBF];
        bom.extend_from_slice(br#"{"holdMs":700}"#);
        std::fs::write(&path, bom).unwrap();
        assert_eq!(clean(&path).hold_ms, 700);

        // Saved by Windows PowerShell 5's Out-File or `>`: UTF-16LE with its
        // BOM; and UTF-16BE (-Encoding BigEndianUnicode).
        for (bom, unit) in [([0xFF, 0xFE], u16::to_le_bytes as fn(u16) -> [u8; 2]), ([0xFE, 0xFF], u16::to_be_bytes)] {
            let mut file = bom.to_vec();
            file.extend(r#"{"holdMs":800,"language":"tr"}"#.encode_utf16().flat_map(unit));
            std::fs::write(&path, &file).unwrap();
            let loaded = load_from(&path);
            assert!(loaded.problem.is_none(), "{bom:?}");
            assert_eq!(loaded.settings.hold_ms, 800, "{bom:?}");
            // A BOM and blanks: nothing to lose, no problem.
            let mut blank = bom.to_vec();
            blank.extend(" \n".encode_utf16().flat_map(unit));
            std::fs::write(&path, &blank).unwrap();
            assert!(load_from(&path).problem.is_none(), "{bom:?}");
        }
        // Marked UTF-16 but not: an odd byte, a lone surrogate. Reported, never guessed.
        for broken in [vec![0xFF, 0xFE, b'{', 0, b'}'], vec![0xFF, 0xFE, 0x00, 0xD8, b'{', 0, b'}', 0]] {
            std::fs::write(&path, &broken).unwrap();
            let loaded = load_from(&path);
            let problem = loaded.problem.expect("reported");
            assert_eq!(problem.kind, ProblemKind::Parse);
            assert_eq!(std::fs::read(problem.kept.expect("kept")).unwrap(), broken, "the copy is the file as it was");
        }

        // An empty file holds nothing to lose: like no file at all.
        std::fs::write(&path, b" \n").unwrap();
        assert!(!clean(&path).onboarded);

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_file_that_is_not_json_is_kept_once_and_reported() {
        let dir = scratch("bad");
        let path = dir.join("settings.json");
        let broken = br#"{"holdMs": 900, "rules": [ { "pattern": "npm" "#;
        std::fs::write(&path, broken).unwrap();

        let loaded = load_from(&path);
        assert_eq!(loaded.settings.hold_ms, Settings::default().hold_ms);
        assert!(loaded.settings.onboarded, "a settings file existed: no welcome wizard over the problem");
        let problem = loaded.problem.expect("reported");
        assert_eq!(problem.kind, ProblemKind::Parse);
        let kept = files_starting(&dir, "settings.json.unreadable-");
        assert_eq!(kept.len(), 1, "the unreadable file must be kept");
        assert_eq!(std::fs::read(&kept[0]).unwrap(), broken);
        assert_eq!(problem.kept.as_deref(), Some(kept[0].as_path()));
        assert!(problem.log_line().contains("settings.json.unreadable-"), "{}", problem.log_line());
        assert_eq!(std::fs::read(&path).unwrap(), broken, "the file itself is left alone");

        // The next start with the same file: the same copy, not another one.
        let again = load_from(&path).problem.unwrap();
        assert_eq!(again.kept, problem.kept);
        assert_eq!(files_starting(&dir, "settings.json.unreadable-").len(), 1);

        // Both languages say what to do about it.
        let en = problem.message(&path, "en");
        let tr = problem.message(&path, "tr");
        assert!(en.contains("Fix the file") && en.contains(&kept[0].display().to_string()), "{en}");
        assert!(tr.contains("Dosyayı düzelt") && tr.contains("kopyası"), "{tr}");

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_file_that_cannot_be_read_gives_defaults_and_a_problem_not_silence() {
        // A folder where the file should be: reading fails with something other
        // than NotFound on every OS, like a lock or a permission problem would.
        let dir = scratch("unreadable");
        let path = dir.join("settings.json");
        std::fs::create_dir_all(&path).unwrap();
        let loaded = load_from(&path);
        let problem = loaded.problem.expect("a read error is never mistaken for a missing file");
        assert_eq!(problem.kind, ProblemKind::Read);
        assert_eq!(problem.kept, None, "nothing could be read, so nothing could be copied");
        assert!(loaded.settings.onboarded);
        assert!(problem.message(&path, "en").contains("No copy"), "{}", problem.message(&path, "en"));
        assert!(problem.message(&path, "tr").contains("yeniden başlat"));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_value_of_the_wrong_type_costs_only_that_value() {
        let dir = scratch("partial");
        let path = dir.join("settings.json");
        let file = r#"{
            "holdMs": "900",
            "inputGuard": false,
            "language": ["tr"],
            "rules": [
                { "id": "deny-rm", "tool": "Bash", "pattern": "rm -rf", "action": "deny" },
                { "id": "half", "tool": "Bash", "pattern": 5, "action": "allow" },
                { "id": "ok", "enabled": false, "pattern": "npm test", "action": "allow" }
            ],
            "projects": [{ "path": "/srv/app", "mode": "strict" }],
            "hotkeys": { "toggle": 7, "deny": "Ctrl+Alt+X" },
            "denyReasons": ["Stop.", 3, "Ask first."],
            "onboarded": "yes"
        }"#;
        std::fs::write(&path, file).unwrap();

        let loaded = load_from(&path);
        let s = loaded.settings;
        // What could be read is in force: the deny rule, the strict project, the guard setting.
        assert_eq!(s.rules.iter().map(|r| r.id.as_str()).collect::<Vec<_>>(), ["deny-rm", "ok"]);
        assert_eq!(s.rules[0].action, "deny");
        assert_eq!(s.projects[0].mode, "strict");
        assert!(!s.input_guard);
        assert_eq!(s.hotkeys.deny, "Ctrl+Alt+X");
        assert_eq!(s.hotkeys.toggle, Hotkeys::default().toggle);
        assert_eq!(s.deny_reasons, ["Stop.", "Ask first."]);
        // What could not be read keeps its default, and nothing is half-applied:
        // the rule with a broken pattern is gone, not an allow-everything rule.
        assert_eq!(s.hold_ms, Settings::default().hold_ms);
        assert_eq!(s.language, "auto");
        assert!(s.onboarded);
        let problem = loaded.problem.expect("reported");
        assert_eq!(problem.kind, ProblemKind::Partial);
        for key in ["holdMs", "language", "rules[1]", "hotkeys.toggle", "denyReasons[1]", "onboarded"] {
            assert!(problem.defaulted.iter().any(|d| d == key), "{key} missing from {:?}", problem.defaulted);
        }
        assert!(!problem.defaulted.iter().any(|d| d.starts_with("language[")), "{:?}", problem.defaulted);
        assert_eq!(std::fs::read(problem.kept.as_ref().unwrap()).unwrap(), file.as_bytes());
        assert!(problem.message(&path, "en").contains("rules[1]"));
        let _ = std::fs::remove_dir_all(dir);
    }

    /// What a request comes to under `s`, in `cwd`.
    fn decide(s: &Settings, cwd: &str, command: &str) -> crate::rules::Outcome {
        let input = serde_json::json!({ "command": command });
        let grants = crate::rules::SessionGrants::default();
        let request = crate::rules::Request { tool: "Bash", input: &input, cwd, session: "s", truncated: false };
        crate::rules::evaluate(&request, s, &grants).outcome
    }

    fn load_text(name: &str, text: &str) -> Loaded {
        let dir = scratch(name);
        let path = dir.join("settings.json");
        std::fs::write(&path, text).unwrap();
        let loaded = load_from(&path);
        let _ = std::fs::remove_dir_all(dir);
        loaded
    }

    /// A broken field in a deny rule or a strict project
    /// costs that field, not the rule — the file's restrictions stay in force.
    #[test]
    fn a_restriction_with_a_broken_note_still_restricts() {
        use crate::rules::Outcome;
        let loaded = load_text(
            "keep-deny",
            r#"{
                "autoAllowMax": "medium",
                "rules": [
                    { "id": "no-push", "tool": "Bash", "pattern": "git push", "mode": "prefix", "action": "deny", "message": null },
                    { "id": "git-ok", "tool": "Bash", "pattern": "git", "mode": "prefix", "action": "allow", "name": 3 }
                ],
                "projects": [
                    { "path": "/work", "mode": "trusted" },
                    { "path": "/work/prod", "mode": "strict", "note": null }
                ]
            }"#,
        );
        let s = &loaded.settings;
        assert_eq!(
            s.rules.iter().map(|r| (r.id.as_str(), r.enabled)).collect::<Vec<_>>(),
            [("no-push", true), ("git-ok", true)]
        );
        assert_eq!((s.rules[0].message.as_str(), s.rules[1].name.as_str()), ("", ""));
        assert_eq!(s.projects.iter().map(|p| p.mode.as_str()).collect::<Vec<_>>(), ["trusted", "strict"]);
        let problem = loaded.problem.unwrap();
        for field in ["rules[0].message", "rules[1].name", "projects[1].note"] {
            assert!(problem.defaulted.iter().any(|d| d == field), "{field}: {:?}", problem.defaulted);
        }
        assert_eq!(problem.held, Held::default(), "nothing was lost, nothing is held back");
        assert_eq!(decide(s, "/srv/app", "git push origin main"), Outcome::Deny, "what the file meant");
        assert_eq!(decide(s, "/srv/app", "git status"), Outcome::Allow);
        assert_eq!(decide(s, "/work/prod/api", "ls"), Outcome::Ask, "strict, as the file meant");
        assert_eq!(decide(s, "/work/api", "ls"), Outcome::Allow, "trusted, as the file meant");
    }

    /// A rule or project that cannot be kept turns off what
    /// could let its requests through instead: allow and lower-to-LOW rules,
    /// and trust.
    #[test]
    fn a_lost_restriction_holds_back_what_could_let_its_requests_through() {
        use crate::rules::Outcome;
        let text = r#"{
            "autoAllowMax": "medium",
            "rules": [
                { "id": "no-push", "tool": "Bash", "pattern": 5, "action": "deny" },
                { "id": "git-ok", "tool": "Bash", "pattern": "git", "mode": "prefix", "action": "allow" },
                { "id": "calm", "tool": "Bash", "pattern": "ls", "mode": "prefix", "action": "low" },
                { "id": "loud", "tool": "Bash", "pattern": "curl", "mode": "prefix", "action": "high" }
            ],
            "projects": [{ "path": "/work", "mode": "trusted" }, { "path": 7, "mode": "strict" }]
        }"#;
        let loaded = load_text("lost", text);
        let s = &loaded.settings;
        let on: Vec<(&str, bool)> = s.rules.iter().map(|r| (r.id.as_str(), r.enabled)).collect();
        assert_eq!(on, [("git-ok", false), ("calm", false), ("loud", true)], "a rule that raises the risk stays");
        assert_eq!(s.projects.iter().map(|p| p.mode.as_str()).collect::<Vec<_>>(), ["normal"]);
        assert_eq!(decide(s, "/srv/app", "git push origin main"), Outcome::Ask, "asked, never allowed");
        assert_eq!(decide(s, "/work/api", "ls"), Outcome::Ask, "no trust while it is held back");
        let problem = loaded.problem.unwrap();
        assert_eq!(problem.held, Held { permissive: true, auto_allow: false });
        assert!(
            problem.defaulted.iter().any(|d| d == "rules[0]") && problem.defaulted.iter().any(|d| d == "projects[1]")
        );
        let (en, tr) =
            (problem.message(Path::new("settings.json"), "en"), problem.message(Path::new("settings.json"), "tr"));
        assert!(en.contains("allow rules and rules that lower a risk to LOW are off"), "{en}");
        assert!(tr.contains("izin kuralları ve riski DÜŞÜK'e indiren kurallar kapalı"), "{tr}");
        assert!(problem.log_line().contains("trusted projects count as normal"));

        // A whole list that is not a list is lost too.
        let loaded =
            load_text("lost-list", r#"{ "rules": "oops", "projects": [{ "path": "/work", "mode": "trusted" }] }"#);
        assert_eq!(loaded.settings.projects[0].mode, "normal");
        assert!(loaded.problem.unwrap().held.permissive);
    }

    /// Losing a rule that was off anyway, or a trusted project, takes nothing
    /// away from what the file restricted: nothing is held back.
    #[test]
    fn losing_an_unused_rule_or_a_trusted_project_holds_nothing_back() {
        let loaded = load_text(
            "harmless",
            r#"{
                "rules": [
                    { "id": "off", "enabled": false, "pattern": 5, "action": "deny" },
                    { "id": "git-ok", "tool": "Bash", "pattern": "git", "mode": "prefix", "action": "allow" }
                ],
                "projects": [{ "path": 7, "mode": "trusted" }, { "path": "/work", "mode": "trusted" }]
            }"#,
        );
        assert!(loaded.settings.rules.iter().all(|r| r.enabled));
        assert_eq!(loaded.settings.projects[0].mode, "trusted");
        assert_eq!(loaded.problem.unwrap().held, Held::default());
    }

    /// An automatic-approval limit that cannot be read approves nothing on its own.
    #[test]
    fn an_unreadable_auto_allow_limit_is_none() {
        let loaded = load_text("auto", r#"{ "autoAllowMax": 5, "holdMs": 900 }"#);
        assert_eq!(loaded.settings.auto_allow_max, "none");
        let problem = loaded.problem.unwrap();
        assert!(problem.held.auto_allow);
        assert!(problem.message(Path::new("s.json"), "en").contains("nothing is approved automatically"));
    }

    #[test]
    fn nothing_is_saved_over_a_file_that_could_not_be_read() {
        let dir = scratch("refuse");
        let path = dir.join("settings.json");
        std::fs::write(&path, b"{ broken").unwrap();
        let problem = load_from(&path).problem.unwrap();
        let err = save_checked(Some(&problem), &path, &Settings::default()).unwrap_err();
        assert_eq!(err.code(), "settings_unreadable");
        assert_eq!(std::fs::read(&path).unwrap(), b"{ broken");
        save_checked(None, &path, &Settings::default()).unwrap();
        assert_eq!(clean(&path).hold_ms, Settings::default().hold_ms);
        let io = SaveError::Io(std::io::Error::other("disk full"));
        assert_eq!(io.code(), "save_failed: disk full");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn overlapping_saves_never_splice_the_file() {
        let dir = scratch("race");
        let path = dir.join("settings.json");
        let short = Settings::default();
        let long = Settings { deny_reasons: vec!["x".repeat(4000); 12], ..Settings::default() };
        std::thread::scope(|scope| {
            for i in 0..8 {
                let (path, s) = (&path, if i % 2 == 0 { &short } else { &long });
                scope.spawn(move || {
                    for _ in 0..25 {
                        save_to(path, s).unwrap();
                    }
                });
            }
        });
        let text = std::fs::read(&path).unwrap();
        assert!(serde_json::from_slice::<Settings>(&text).is_ok(), "the file must always be one whole save");
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1, "no temporary files left");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[cfg(unix)]
    #[test]
    fn a_symlinked_settings_file_stays_a_link_and_files_are_private() {
        use std::os::unix::fs::PermissionsExt;
        let dir = scratch("link");
        let dotfiles = dir.join("dotfiles");
        let config = dir.join("config");
        std::fs::create_dir_all(&dotfiles).unwrap();
        std::fs::create_dir_all(&config).unwrap();
        std::fs::set_permissions(&config, std::fs::Permissions::from_mode(0o755)).unwrap();
        let real = dotfiles.join("nobi.json");
        std::fs::write(&real, br#"{"holdMs":800}"#).unwrap();
        let link = config.join("settings.json");
        std::os::unix::fs::symlink("../dotfiles/nobi.json", &link).unwrap();

        save_to(&link, &Settings { hold_ms: 1500, ..Settings::default() }).unwrap();
        assert!(std::fs::symlink_metadata(&link).unwrap().file_type().is_symlink(), "the link must stay a link");
        assert_eq!(clean(&real).hold_ms, 1500, "the file it names got the new settings");
        assert_eq!(std::fs::read_dir(&dotfiles).unwrap().count(), 1, "no temporary file left next to it");
        let mode = |p: &Path| std::fs::metadata(p).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode(&config), 0o700, "the config folder is tightened to the user");
        assert_eq!(mode(&real), 0o600);

        let plain = config.join("plain.json");
        save_to(&plain, &Settings::default()).unwrap();
        assert_eq!(mode(&plain), 0o600);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_copy_never_overwrites_another() {
        let dir = scratch("copies");
        let path = dir.join("settings.json.bak-20261121-101500");
        assert_eq!(write_new_private(&path, b"one").unwrap(), path);
        let second = write_new_private(&path, b"two").unwrap();
        assert_ne!(second, path);
        assert_eq!(std::fs::read(&path).unwrap(), b"one");
        assert_eq!(std::fs::read(&second).unwrap(), b"two");
        let _ = std::fs::remove_dir_all(dir);
    }

    /// Whoever used Prompt Studio or the island's "Here" goes on with the same one, and has it for everything.
    #[test]
    fn who_answered_there_answers_everywhere_after_an_update() {
        let after = |name: &str, text: &str| {
            let s = load_text(name, text).settings;
            let models: Vec<String> = s.mind_models.iter().map(|(who, model)| format!("{who}: {model}")).collect();
            (s.mind, s.mind_told.join(","), models.join(","))
        };
        let is = |who: &str, model: &str| (who.to_string(), who.to_string(), format!("{who}: {model}"));
        let and_ollama =
            |(who, told, models): (String, String, String)| (who, told, format!("ollama: llama3.2:3b,{models}"));
        // OpenAI with a key and a model, be it the one that stood there from the beginning.
        for model in ["gpt-5.4-mini", "gpt-6-luna"] {
            let text = format!(r#"{{"promptProvider":"openai","openaiModel":"{model}","ollamaModel":"llama3.2:3b"}}"#);
            assert_eq!(after("mind-openai", &text), and_ollama(is("openai", model)), "the other one's model, too");
        }
        // Ollama, with a model of the user's own choosing or used on the island.
        let ollama = r#"{"promptProvider":"ollama","ollamaModel":" llama3.2:3b ","openaiModel":"gpt-6-luna"}"#;
        assert_eq!(after("mind-ollama", ollama), is("ollama", "llama3.2:3b"));
        let here = r#"{"promptProvider":"ollama","ollamaModel":"gemma4","assistantTarget":"here"}"#;
        assert_eq!(after("mind-here", here), is("ollama", "gemma4"));
        // Nobody has touched any of it: that is no yes.
        let nobody = ("auto".to_string(), String::new(), String::new());
        let untouched = r#"{"promptProvider":"ollama","ollamaModel":"gemma4","openaiModel":"gpt-6-luna","assistantTarget":"chatgpt"}"#;
        assert_eq!(after("mind-untouched", untouched), nobody);
        assert_eq!(after("mind-old", r#"{"language":"en"}"#), nobody);
        let chosen = r#"{"promptProvider":"ollama","ollamaModel":"gemma4","openaiModel":"gpt-5.4-mini"}"#;
        assert_eq!(after("mind-chosen", chosen), ("auto".into(), String::new(), "openai: gpt-5.4-mini".into()));
        // What the user has chosen since stands, whatever else is still in the file.
        let since = r#"{"mind":"claude","mindTold":["claude"],"promptProvider":"openai","openaiModel":"gpt-6-luna"}"#;
        assert_eq!(after("mind-since", since), ("claude".into(), "claude".into(), String::new()));
        // Read once: saved, the old words are gone.
        let saved = serde_json::to_string(&load_text("mind-saved", here).settings).unwrap();
        assert!(!saved.contains("promptProvider") && !saved.contains("ollamaModel"), "{saved}");
        assert_eq!(after("mind-again", &saved), is("ollama", "gemma4"));
        // Somebody else's file says nothing of who answers here.
        let file = br#"{"nobiSettings":1,"promptProvider":"openai","openaiModel":"gpt-5.4-mini"}"#;
        assert_eq!(parse_import(file, &Settings::default()).unwrap().mind, "auto");
    }

    /// 4.5 knows its own words alone and falls back to its defaults without them.
    #[test]
    fn who_goes_back_to_an_older_one_finds_what_it_knew() {
        use serde_json::json;
        let dir = scratch("back-to-older");
        let path = dir.join("settings.json");
        let written = |settings: &Settings| -> Value {
            save_to(&path, settings).unwrap();
            serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap()
        };
        let had = r#"{"promptProvider":"openai","openaiModel":"gpt-5.4-mini","ollamaModel":"qwen3:8b","islandHidden":["agenda","calendar","media"]}"#;
        let now = load_text("back-had", had).settings;
        assert_eq!((now.mind.as_str(), now.island_hidden.as_slice()), ("openai", &["day".into(), "media".into()][..]));
        let file = written(&now);
        assert_eq!(
            (&file["promptProvider"], &file["openaiModel"], &file["ollamaModel"], &file["islandHidden"]),
            (
                &json!("openai"),
                &json!("gpt-5.4-mini"),
                &json!("qwen3:8b"),
                &json!(["day", "media", "agenda", "calendar"])
            )
        );
        // Read again it is what it was, and what is chosen here since stays chosen.
        let same = |settings: &Settings| assert_eq!(json!(load_from(&path).settings), json!(settings));
        same(&now);
        let mut since = now;
        (since.mind, since.assistant_target) = ("claude".into(), "here".into());
        since.mind_models.clear();
        since.island_hidden.retain(|page| page != "day");
        let file = written(&since);
        assert_eq!((&file["promptProvider"], &file["ollamaModel"]), (&json!("ollama"), &json!("gemma4")));
        assert_eq!(file["islandHidden"], json!(["media"]));
        same(&since);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_model_and_an_address_that_make_no_sense_are_dropped() {
        let s: Settings = serde_json::from_str(
            r#"{"mind":"somebody","mindModels":{"gemini":" gemini-4 ","openai":"  ","nobody":"x","claude":"a\nb"},"mindAddress":"ftp://a.example"}"#,
        )
        .unwrap();
        let s = s.sanitized();
        assert_eq!((s.mind.as_str(), s.mind_address.as_str()), ("auto", ""));
        assert_eq!(s.mind_models.into_iter().collect::<Vec<_>>(), [("gemini".to_string(), "gemini-4".to_string())]);
    }

    #[test]
    fn a_name_of_its_own_is_a_word_or_two() {
        for (said, name) in [
            ("Boncuk", "Boncuk"),
            ("  Kara \n Boncuk ", "Kara Boncuk"),
            ("nobi", ""),
            ("<b>Pamuk</b>", "bPamuk/b"),
            ("ボンチュク", "ボンチュク"),
            ("sk-ant-0000-1111-2222-3333-4444", ""),
        ] {
            assert_eq!(as_name(said), name, "{said}");
        }
        assert_eq!(as_name(&"ü".repeat(60)).chars().count(), LONGEST_NAME);
        let s = Settings { mascot_name: " Boncuk\u{7} ".into(), ..Settings::default() };
        assert_eq!(s.sanitized().mascot_name, "Boncuk");
    }

    #[test]
    fn the_island_goes_on_as_it_was_after_an_update() {
        // Agenda and calendar became one card: away only for who had put away both.
        for (before, now) in [
            (r#"["agenda","calendar","system"]"#, vec!["day", "system"]),
            (r#"["agenda"]"#, vec![]),
            (r#"["calendar","media"]"#, vec!["media"]),
        ] {
            let s: Settings = serde_json::from_str(&format!(r#"{{"islandHidden":{before}}}"#)).unwrap();
            assert_eq!(s.sanitized().island_hidden, now, "{before}");
        }
        let s: Settings =
            serde_json::from_str(r#"{"islandPage":"day","islandHidden":["day"],"weatherUnits":"stone"}"#).unwrap();
        let s = s.sanitized();
        assert_eq!((s.island_page.as_str(), s.weather_units.as_str()), ("", "auto"));
        // Stepping back while nothing goes on is a new habit: a file from before keeps the old one.
        let dir = std::env::temp_dir().join(format!("nobi-idle-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("settings.json");
        for (text, idle) in [
            (r#"{"language":"en"}"#, "turns"),
            (r#"{"islandIdle":"edge"}"#, "edge"),
            (r#"{"islandIdle":"time"}"#, "time"),
            (r#"{"islandIdle":"a parade"}"#, "edge"),
        ] {
            std::fs::write(&file, text).unwrap();
            assert_eq!(load_from(&file).settings.island_idle, idle, "{text}");
        }
        // Nor does the mascot begin to speak up by itself, but for the question whether it should.
        for (text, says) in [(r#"{"language":"en"}"#, false), (r#"{"saysBack":true}"#, true), ("", true)] {
            std::fs::write(&file, text).unwrap();
            let s = load_from(&file).settings;
            assert_eq!((s.says_morning.as_str(), s.says_back, s.says_waits), ("ask", says, says), "{text}");
            // Luck on a day is only wished to who has told it about that day.
            assert!(s.says_days, "{text}");
        }
        for (text, says) in [
            (r#"{"saysMorning":"off","saysBack":false,"saysWaits":false}"#, false),
            (r#"{"saysMorning":"off","saysBack":false,"saysWaits":false,"saysDays":true}"#, true),
            (r#"{"saysMorning":"off","saysBack":true,"saysWaits":false}"#, true),
        ] {
            std::fs::write(&file, text).unwrap();
            assert_eq!(load_from(&file).settings.says_days, says, "{text}");
        }
        // Whether it moves is the system's to say as before, whatever had been chosen while nobody could choose that.
        for (text, motion) in [
            (r#"{"buddyRoam":"far"}"#, "auto"),
            (r#"{"buddyMotion":"on"}"#, "on"),
            (r#"{"buddyMotion":"always"}"#, "auto"),
            ("", "auto"),
        ] {
            std::fs::write(&file, text).unwrap();
            assert_eq!(load_from(&file).settings.buddy_motion, motion, "{text}");
        }
        std::fs::remove_dir_all(&dir).unwrap();
        assert_eq!(load_from(&file).settings.island_idle, "edge", "a new install");
    }

    #[test]
    fn what_the_island_does_over_other_windows() {
        for (text, over) in [
            // Whoever comes from before it has the new habit too, and hears of it once (src/core/news.ts).
            (r#"{"language":"en"}"#, "aside"),
            (r#"{"islandOver":"front"}"#, "front"),
            (r#"{"islandOver":"needed"}"#, "needed"),
            (r#"{"islandOver":"on the roof"}"#, "aside"),
        ] {
            assert_eq!(load_text("over", text).settings.island_over, over, "{text}");
        }
        assert_eq!(Settings::default().island_over, "aside");
        let text = r#"{"islandApps":[
            {"app":"code.exe","name":"Visual Studio Code","how":"stay"},
            {"app":"chrome.exe","how":"small"},
            {"app":"C:\\Windows\\cmd.exe","how":"hide"},
            {"app":"vlc.exe","how":"dances"},
            {"app":"","how":"hide"},
            {"app":"Code.exe","name":"Code\u0007","how":"hide"}
        ]}"#;
        let rules = load_text("over-apps", text).settings.island_apps;
        let rule = |app: &str, name: &str, how: &str| AppRule { app: app.into(), name: name.into(), how: how.into() };
        assert_eq!(rules, [rule("chrome.exe", "chrome.exe", "small"), rule("Code.exe", "Code", "hide")]);
    }

    #[test]
    fn the_island_stays_where_it_was_put() {
        use crate::place::{Place, Spot};
        let spot = |on: &str| Some(Spot { on: on.into(), place: Place::by_name("right").unwrap() });
        let now = Settings { position: "right".into(), island_spot: spot("30a9b20c1fa7db55"), ..Settings::default() };
        let saved = |change: fn(&mut Settings)| {
            // By a page that knows nothing of it.
            let mut next = Settings { island_spot: None, ..now.clone() };
            change(&mut next);
            next.keeps_the_spot_of(&now);
            next.island_spot
        };
        assert_eq!(saved(|s| s.dnd = true), now.island_spot);
        assert_eq!(saved(|s| s.screen = "cursor".into()), spot(""), "the same place on the display it goes to now");
        assert_eq!(saved(|s| s.position = "left".into()), None, "a file that has it elsewhere");
        assert_eq!(saved(|s| s.edge = "bottom".into()), None);
        // Nonsense in the file costs the place, and nothing else.
        let text = r#"{"holdMs":900,"islandSpot":{"cling":"left","x":["start",0],"y":["end",123456]}}"#;
        let read = load_text("spot-far", text).settings;
        assert_eq!((read.island_spot, read.hold_ms), (None, 900));
        let text = r#"{"holdMs":900,"islandSpot":{"cling":"up","x":["start",0],"y":["end",0]}}"#;
        let read = load_text("spot-word", text).settings;
        assert_eq!((read.island_spot, read.hold_ms), (None, 900));
    }

    #[test]
    fn an_export_is_marked_and_imports_back() {
        let s = Settings {
            hold_ms: 1700,
            buddy_motion: "on".into(),
            rules: vec![UserRule { id: "r1".into(), action: "deny".into(), ..UserRule::default() }],
            ..Settings::default()
        };
        let text = export_json(&s).unwrap();
        assert!(text.starts_with("{\n  \"nobiSettings\": 1,"), "{}", text.chars().take(60).collect::<String>());
        assert!(!text.contains("islandSpot"), "where it is on this desk is nothing for another one");
        let back = parse_import(text.as_bytes(), &Settings::default()).unwrap();
        assert_eq!((back.hold_ms, back.buddy_motion.as_str(), &back.rules), (1700, "on", &s.rules));
        // With a BOM, as Notepad would save an edited copy.
        let mut bom = vec![0xEF, 0xBB, 0xBF];
        bom.extend_from_slice(text.as_bytes());
        assert_eq!(parse_import(&bom, &Settings::default()).unwrap().hold_ms, 1700);
        // As Windows PowerShell 5 saves it with Out-File: UTF-16LE.
        let mut utf16 = vec![0xFF, 0xFE];
        utf16.extend(text.encode_utf16().flat_map(u16::to_le_bytes));
        let back = parse_import(&utf16, &Settings::default()).unwrap();
        assert_eq!((back.hold_ms, &back.rules), (1700, &s.rules));
        // Nobi's own settings.json (no marker) has every key.
        let plain = serde_json::to_string(&s).unwrap();
        assert_eq!(parse_import(plain.as_bytes(), &Settings::default()).unwrap().hold_ms, 1700);
        // An older or hand-made file with a few of Nobi's keys.
        assert_eq!(
            parse_import(br#"{"holdMs":900,"inputGuard":true,"language":"tr"}"#, &Settings::default()).unwrap().hold_ms,
            900
        );
    }

    #[test]
    fn a_rule_set_exports_without_ids_or_folders_and_reads_back() {
        let rules = vec![
            UserRule {
                id: "r1".into(),
                name: "no force push".into(),
                tool: "Bash".into(),
                pattern: "git push --force".into(),
                project: "C:/work/secret-client".into(),
                action: "deny".into(),
                message: "ask first".into(),
                ..UserRule::default()
            },
            UserRule { id: "r2".into(), pattern: "npm test".into(), action: "allow".into(), ..UserRule::default() },
        ];
        let text = export_rules_json(&rules).unwrap();
        assert!(text.starts_with("{\n  \"nobiRules\": 1,"), "{}", text.chars().take(60).collect::<String>());
        assert!(!text.contains("secret-client") && !text.contains("\"id\""), "{text}");
        let back = parse_rules_import(text.as_bytes()).unwrap();
        assert_eq!(back.len(), 2);
        assert_eq!(
            (back[0].pattern.as_str(), back[0].action.as_str(), back[0].message.as_str()),
            ("git push --force", "deny", "ask first")
        );
        assert!(back.iter().all(|r| r.id.is_empty() && r.project.is_empty()));
        // A whole settings export gives its rules too.
        let whole = export_json(&Settings { rules, ..Settings::default() }).unwrap();
        assert_eq!(parse_rules_import(whole.as_bytes()).unwrap().len(), 2);
    }

    #[test]
    fn what_another_state_lets_through_is_named_and_can_be_left_out() {
        let now = Settings::default();
        assert_eq!(looser(&now, &now).0, []);
        let rule = |pattern: &str, action: &str| UserRule {
            tool: "Bash".into(),
            pattern: pattern.into(),
            action: action.into(),
            ..UserRule::default()
        };
        let folder =
            |path: &str, mode: &str| ProjectPolicy { path: path.into(), mode: mode.into(), note: String::new() };
        let next = Settings {
            brake: "off".into(),
            brake_bypass: "off".into(),
            input_guard: false,
            hold_ms: HOLD_MS.0,
            auto_allow_max: "medium".into(),
            disabled_categories: vec!["force_push".into()],
            rules: vec![rule("", "allow"), rule("git push", "deny")],
            projects: vec![folder("/home/ada", "trusted"), folder("/srv", "strict")],
            audit_enabled: false,
            tone: "day".into(),
            ..now.clone()
        };
        let (found, kept) = looser(&now, &next);
        let whats: Vec<&str> = found.iter().map(|l| l.what).collect();
        assert_eq!(whats, ["brake", "bypass", "guard", "hold", "ceiling", "categories", "rules", "trusted", "history"]);
        assert_eq!((found[4].names[0].as_str(), found[7].names[0].as_str()), ("medium", "/home/ada"));
        assert_eq!(looser(&now, &kept).0, [], "nothing is left of it");
        assert_eq!((kept.tone.as_str(), kept.rules.len(), kept.projects.len()), ("day", 2, 2), "the rest comes along");
        assert!(!kept.rules[0].enabled && kept.rules[1].enabled);
        assert_eq!(looser(&next, &next).0, [], "its own copy");
        // The other way round only what denied, and the strict folder, is missing.
        let (found, kept) = looser(&next, &now);
        assert_eq!(
            found.iter().map(|l| (l.what, l.names.join(", "))).collect::<Vec<_>>(),
            [("lost", "Bash · git push".to_string()), ("strict", "/srv".to_string())]
        );
        assert_eq!(looser(&next, &kept).0, []);
    }

    #[test]
    fn a_rule_that_denies_is_lost_too_where_a_milder_one_comes_to_stand_before_it() {
        let rule = |pattern: &str, action: &str| UserRule {
            tool: "Bash".into(),
            pattern: pattern.into(),
            action: action.into(),
            ..UserRule::default()
        };
        let (prod, run, ask) = (rule("prod", "deny"), rule("npm run", "allow"), rule("deploy", "ask"));
        let with = |rules: &[&UserRule]| Settings {
            rules: rules.iter().map(|rule| (*rule).clone()).collect(),
            ..Settings::default()
        };
        let named = |now: &Settings, next: &Settings| {
            let (found, kept) = looser(now, next);
            assert_eq!(looser(now, &kept).0, [], "nothing is left of it");
            (found.iter().filter(|l| l.what == "lost").flat_map(|l| l.names.clone()).collect::<Vec<_>>(), kept)
        };
        let now = with(&[&prod, &run]);
        // The same two, turned round; one that only asks before them.
        for next in [with(&[&run, &prod]), with(&[&ask, &prod, &run])] {
            let (lost, kept) = named(&now, &next);
            assert_eq!(lost, ["Bash · prod"]);
            assert_eq!(kept.rules[0], prod);
        }
        // It stood before it already, is switched off, or is as strict.
        assert_eq!(named(&with(&[&run, &prod]), &with(&[&run, &prod])).0, [""; 0]);
        let off = UserRule { enabled: false, ..ask.clone() };
        assert_eq!(named(&now, &with(&[&off, &prod, &run])).0, [""; 0]);
        assert_eq!(named(&now, &with(&[&rule("rm", "deny"), &prod, &run])).0, [""; 0]);
    }

    #[test]
    fn a_file_takes_away_no_rule_folder_or_copy_without_a_word() {
        let deny =
            UserRule { name: "mine".into(), pattern: "terraform".into(), action: "deny".into(), ..UserRule::default() };
        let ask = UserRule { pattern: "ssh".into(), action: "ask".into(), ..UserRule::default() };
        let strict = ProjectPolicy { path: "/srv/bank".into(), mode: "strict".into(), note: String::new() };
        let now = Settings {
            rules: vec![deny.clone(), ask.clone()],
            projects: vec![strict],
            package_check: true,
            ..Settings::default()
        };
        let named = |file: &str| {
            let next = parse_import(file.as_bytes(), &now).unwrap();
            let (found, kept) = looser(&now, &next);
            assert_eq!(looser(&now, &kept).0, [], "{file}: nothing is left of it");
            (found.into_iter().map(|l| format!("{} {}", l.what, l.names.join(", "))).collect::<Vec<_>>(), kept)
        };
        // What it doesn't speak of stays.
        let (found, kept) = named(r#"{"nobiSettings":1,"tone":"day"}"#);
        assert_eq!((found.len(), kept.tone.as_str(), kept.rules.len(), kept.package_check), (0, "day", 2, true));
        let (found, kept) = named(r#"{"nobiSettings":1,"hotkeys":{"deny":"Ctrl+Alt+K"}}"#);
        assert_eq!((found.len(), kept.hotkeys.deny.as_str()), (0, "Ctrl+Alt+K"));
        assert_eq!(kept.hotkeys.toggle, now.hotkeys.toggle);
        // What it takes away is named, and what a value nobody knows would come to.
        assert_eq!(named(r#"{"nobiSettings":1,"autoAllowMax":"Medium"}"#).0, ["ceiling medium"]);
        assert_eq!(named(r#"{"nobiSettings":1,"undoDays":0}"#).0, ["undo 0"]);
        assert_eq!(named(r#"{"nobiSettings":1,"hotkeys":{"allow":"Ctrl+Alt+A"}}"#).0, ["allowKey Ctrl+Alt+A"]);
        assert_eq!(
            named(r#"{"nobiSettings":1,"packageCheck":false,"phoneApprovals":true}"#).0,
            ["packages ", "phone "]
        );
        assert_eq!(named(r#"{"nobiSettings":1,"hookEvents":["Stop"]}"#).0, ["events PermissionRequest, PreToolUse"]);
        let (found, kept) = named(
            r#"{"nobiSettings":1,"projects":[{"path":"/srv/bank","mode":"trusted"}],
                "rules":[{"name":"Deny force push","tool":"*","pattern":"","action":"allow"},
                         {"tool":"*","pattern":"ssh","action":"ask","enabled":false}]}"#,
        );
        assert_eq!(
            found,
            [
                "rules Deny force push (* · *)",
                "lost mine (* · terraform), * · ssh",
                "trusted /srv/bank",
                "strict /srv/bank"
            ]
        );
        let on: Vec<&str> = kept.rules.iter().filter(|r| r.enabled).map(|r| r.pattern.as_str()).collect();
        assert_eq!((on, kept.rules.len()), (vec!["terraform", "ssh"], 3), "in front of all others");
        assert_eq!((kept.projects.len(), kept.projects[0].mode.as_str()), (1, "strict"));
    }

    #[test]
    fn an_imported_rule_that_loosens_arrives_switched_off() {
        let file = br#"{"nobiRules":1,"rules":[
            {"pattern":"a","action":"allow","enabled":true},
            {"pattern":"b","action":"low","enabled":true},
            {"pattern":"c","action":"MEDIUM","enabled":true},
            {"pattern":"d","action":"always","enabled":true},
            {"pattern":"e","action":"deny","enabled":true},
            {"pattern":"f","action":"ask","enabled":true},
            {"pattern":"g","action":"high","enabled":true},
            {"pattern":"h","action":"critical","enabled":true},
            {"pattern":"i","action":"deny","enabled":false,"id":"x","project":"/home/u/p","tool":" "}
        ]}"#;
        let rules = parse_rules_import(file).unwrap();
        let on: Vec<&str> = rules.iter().filter(|r| r.enabled).map(|r| r.pattern.as_str()).collect();
        assert_eq!(on, ["e", "f", "g", "h"], "only rules that tighten stay on");
        let last = rules.last().unwrap();
        assert_eq!((last.id.as_str(), last.project.as_str(), last.tool.as_str()), ("", "", "*"));
    }

    #[test]
    fn a_rules_import_refuses_other_files_and_oversized_ones() {
        for foreign in [
            &br#"{"model":"opus","permissions":{"allow":[]},"hooks":{}}"#[..],
            br#"{"nobiRules":1,"rules":[],"hooks":{}}"#,
            br#"{"rules":[{"pattern":"x","action":"allow"}]}"#,
            br#"{"nobiRules":1}"#,
            br#"{"nobiRules":1,"rules":"all"}"#,
            br#"{"nobiRules":0,"rules":[]}"#,
            b"[]",
            b"{}",
        ] {
            assert_eq!(parse_rules_import(foreign).unwrap_err(), NOT_RULES, "{}", String::from_utf8_lossy(foreign));
        }
        let many =
            format!("{{\"nobiRules\":1,\"rules\":[{}]}}", vec![r#"{"pattern":"x"}"#; RULES_IMPORT_MAX + 1].join(","));
        let err = parse_rules_import(many.as_bytes()).unwrap_err();
        assert!(err.contains(&RULES_IMPORT_MAX.to_string()) && err != NOT_RULES, "{err}");
        let long = format!("{{\"nobiRules\":1,\"rules\":[{{\"pattern\":\"{}\"}}]}}", "x".repeat(RULE_TEXT_MAX + 1));
        assert!(parse_rules_import(long.as_bytes()).unwrap_err().contains("#1"));
        let err = parse_rules_import(br#"{"nobiRules":1,"rules":[{"pattern":7}]}"#).unwrap_err();
        assert!(err.contains("#1"), "{err}");
        assert!(parse_rules_import(br#"{"nobiRules":1,"rules":[]}"#).unwrap().is_empty());
    }

    #[test]
    fn an_import_refuses_anything_that_is_not_nobi_settings() {
        for foreign in [
            // Claude Code's own settings.json, the file most likely picked by mistake.
            &br#"{"model":"opus","permissions":{"allow":[]},"hooks":{}}"#[..],
            br#"{"env":{"A":"1"}}"#,
            br#"{"statusLine":{"type":"command","command":"x"}}"#,
            // Even with the marker and Nobi's keys, a Claude key gives it away.
            br#"{"nobiSettings":1,"holdMs":900,"hooks":{}}"#,
            // Codex / Cursor hook files.
            br#"{"version":1,"hooks":{"stop":[]}}"#,
            b"{}",
            br#"{"name":"some-package","version":"1.0.0"}"#,
            br#"{"holdMs":900,"language":"tr"}"#,
            b"[1,2,3]",
            b"\"settings\"",
        ] {
            assert_eq!(
                parse_import(foreign, &Settings::default()).unwrap_err(),
                "not_nobi_settings",
                "{}",
                String::from_utf8_lossy(foreign)
            );
        }
        // A Nobi file with a broken value: Rust's own words, not a silent default.
        let err = parse_import(br#"{"nobiSettings":1,"holdMs":"slow"}"#, &Settings::default()).unwrap_err();
        assert!(err.contains("holdMs") || err.contains("invalid type"), "{err}");
        assert!(err.starts_with("Not a valid Nobi settings file") || err.starts_with("Geçerli bir Nobi"), "{err}");
        let err = parse_import(b"{ not json", &Settings::default()).unwrap_err();
        assert!(err.contains("Nobi"), "{err}");
    }

    /// focus-minutes-clamp-drift: every screen offers 5–180 minutes, and so
    /// does a settings file read back.
    #[test]
    fn the_focus_length_is_5_to_180_minutes() {
        for (given, kept) in [(0, 5), (1, 5), (4, 5), (5, 5), (25, 25), (180, 180), (181, 180)] {
            assert_eq!(
                Settings { focus_minutes: given, ..Settings::default() }.sanitized().focus_minutes,
                kept,
                "{given}"
            );
        }
        let s: Settings = serde_json::from_str(r#"{"focusMinutes":2}"#).unwrap();
        assert_eq!(s.sanitized().focus_minutes, 5);
    }

    /// empty-tool-means-all-in-ui-none-in-rust: the list shows a blank tool as
    /// every tool, and now Rust reads it so — a deny shown as "All tools" denies.
    #[test]
    fn a_blank_tool_means_every_tool() {
        use crate::rules::{evaluate, Outcome, Request, SessionGrants};
        for blank in ["", "  "] {
            let rule = UserRule {
                tool: blank.into(),
                pattern: "rm -rf".into(),
                mode: "contains".into(),
                action: "deny".into(),
                ..UserRule::default()
            };
            let s = Settings { rules: vec![rule], ..Settings::default() }.sanitized();
            assert_eq!(s.rules[0].tool, "*");
            let input = serde_json::json!({ "command": "rm -rf build" });
            let req = Request { tool: "Bash", input: &input, cwd: "/work/app", session: "s1", truncated: false };
            assert_eq!(evaluate(&req, &s, &SessionGrants::default()).outcome, Outcome::Deny);
        }
        // A tool that is written stays as written.
        let rule = UserRule { tool: " Bash ".into(), ..UserRule::default() };
        assert_eq!(Settings { rules: vec![rule], ..Settings::default() }.sanitized().rules[0].tool, " Bash ");
    }
}
