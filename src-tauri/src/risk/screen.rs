// What an agent does with the user's screen, mouse and keyboard, and with the
// browser they are signed in to: computer use.
//
// Every step is a call of an MCP server, dozens a minute, and its name tells no
// click from another: `left_click` opens a menu, or pays a bill. Asking about
// each would have people switch Nobi off, so looking, clicking and typing are
// LOW, and what raises a step is what can be read beside it:
//
// * `action_summary`, in which the agent says in a few words what the step does
//   ("Sends the drafted reply to pat@example.com"). It may be missing, it is the
//   agent's own word, and nearly always English. So it can raise a level and
//   never lower one, and the card shows the sentence as what the agent says.
// * What is typed: a card number, a key, a command nobody should run.
// * Shortcuts that leave the program: Win+R, Cmd+Space, Alt+F4.
// * Code that runs in a page, or works the screen by itself.
//
// What stays unseen: a click on Pay that comes without a sentence, a sentence in
// another language, and the clicks inside the code Codex and Copilot CLI send.

use std::sync::LazyLock;

use regex::Regex;
use serde_json::Value;

use super::Level::{Critical, High, Low, Medium};
use super::{code_findings, command_findings, excerpt, is_hidden, name_finding, name_words, reach, shell};
use super::{Disabled, Finding, Found, Level, Place, Tag, MCP_READ};
use crate::i18n::{both, say, told, Both};
use crate::redact;

/// Whose screen a server works.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Screen {
    /// The user's, with their programs.
    Computer,
    /// That of the browser they are signed in to.
    Browser,
    /// The Claude app's own browser, in a pane of its window.
    Pane,
}

/// The servers, by the names the agents give them: Claude Code's and the Claude app's
/// three, Copilot CLI's (`computer-use` as well) and Codex's (`cua_repl` in newer builds).
const SERVERS: &[(&str, Screen)] = &[
    ("computer_use", Screen::Computer),
    ("cua_repl", Screen::Computer),
    ("claude_in_chrome", Screen::Browser),
    ("claude_browser", Screen::Pane),
];

/// What one step does.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Step {
    /// A picture, a scroll, the pointer moved, a page read, a tab opened or put away.
    Looks,
    Clicks,
    /// Types what it is handed, or fills in a field with it.
    Types,
    /// Presses keys.
    Keys,
    /// Runs code in a page.
    PageCode,
    /// Runs code that looks, clicks and types by itself.
    Code,
    /// Hands a page a file of this computer's.
    GivesFile,
    /// Several steps, one after the other.
    Batch,
    /// Asks for access, or tidies up: neither a look nor a click.
    Aside,
    /// Nothing this list knows: its name has to do.
    Unknown,
}

fn step_of(action: &str) -> Step {
    // The Claude app's newer tools say which program first: `app_click`.
    match action.strip_prefix("app_").unwrap_or(action) {
        "screenshot"
        | "zoom"
        | "wait"
        | "scroll"
        | "scroll_to"
        | "hover"
        | "mouse_move"
        | "cursor_position"
        | "read_page"
        | "get_page_text"
        | "find"
        | "ax_find"
        | "read_console_messages"
        | "read_network_requests"
        | "tabs_context"
        | "tabs_context_mcp"
        | "tabs_create"
        | "tabs_create_mcp"
        | "tabs_select"
        | "tabs_close"
        | "tabs_close_mcp"
        | "list_apps"
        | "list_windows"
        | "list_granted_applications"
        | "list_connected_browsers"
        | "focus"
        | "switch_display"
        | "resize_window" => Step::Looks,
        "click"
        | "left_click"
        | "right_click"
        | "middle_click"
        | "double_click"
        | "triple_click"
        | "drag"
        | "left_click_drag"
        | "left_mouse_down"
        | "left_mouse_up"
        | "browser_press_and_hold"
        | "menu"
        | "open_application" => Step::Clicks,
        "type" | "form_input" => Step::Types,
        "key" | "hold_key" => Step::Keys,
        "javascript_tool" => Step::PageCode,
        "exec_js" | "js" => Step::Code,
        "file_upload" | "upload_image" => Step::GivesFile,
        "batch" | "computer_batch" | "browser_batch" => Step::Batch,
        "request_access"
        | "resolve_access"
        | "request_full_control"
        | "release_full_control"
        | "release"
        | "release_lock"
        | "select_browser"
        | "switch_browser"
        | "exec_js_reset"
        | "js_reset" => Step::Aside,
        _ => Step::Unknown,
    }
}

/// The server's screen and the tool's own name; None for any other tool.
fn on_screen(tool: &str) -> Option<(Screen, &str)> {
    let mut parts = tool.splitn(3, "__");
    let (_, server, action) = (parts.next()?, parts.next()?, parts.next()?);
    let server = server.to_ascii_lowercase().replace('-', "_");
    SERVERS.iter().find(|(name, _)| *name == server).map(|(_, screen)| (*screen, action))
}

/// Whether `tool` belongs to a server that works the screen. Its program asks the user
/// about each program or site once, and not about every click.
pub fn works(tool: &str) -> bool {
    on_screen(tool).is_some()
}

/// Whose hands are on what, for the island to say so: "computer" or "browser" for a call
/// that clicks, types or runs code there; None for one that only looks, and for the Claude
/// app's own pane, which is nobody else's.
pub fn hands_on(tool: &str, input: &Value) -> Option<&'static str> {
    let (screen, action) = on_screen(tool)?;
    let acts = |one: &One| match one.step {
        Step::Looks | Step::Aside => false,
        Step::Unknown => {
            screen == Screen::Computer && !name_words(one.name).first().is_some_and(|w| MCP_READ.contains(&w.as_str()))
        }
        _ => true,
    };
    let name = match screen {
        Screen::Computer => "computer",
        Screen::Browser => "browser",
        Screen::Pane => return None,
    };
    steps(action, input).0.iter().any(acts).then_some(name)
}

// ── The steps of a call ───────────────────────────────────────────────────────

struct One<'a> {
    step: Step,
    name: &'a str,
    input: &'a Value,
}

impl<'a> One<'a> {
    fn new(name: &'a str, input: &'a Value) -> Self {
        // Chrome's `computer` has its action among its arguments.
        let name = if name == "computer" { text(input, "action").unwrap_or(name) } else { name };
        Self { step: step_of(name), name, input }
    }

    /// What the agent says it does.
    fn says(&self) -> &'a str {
        text(self.input, "action_summary").unwrap_or_default().trim()
    }

    /// What it types: a field may be given a number as one.
    fn typed(&self) -> Vec<String> {
        let said = |value: &Value| match value {
            Value::String(text) => Some(text.clone()),
            Value::Number(number) => Some(number.to_string()),
            _ => None,
        };
        ["text", "value"].iter().filter_map(|key| self.input.get(key).and_then(said)).collect()
    }
}

/// Steps read of a batch: the agents' own allow far fewer.
const MOST: usize = 200;

/// The steps a call takes: itself, or a batch's. `true`: some of them could not be read.
fn steps<'a>(action: &'a str, input: &'a Value) -> (Vec<One<'a>>, bool) {
    let whole = One::new(action, input);
    if whole.step != Step::Batch {
        return (vec![whole], false);
    }
    let Some(actions) = input.get("actions").and_then(Value::as_array) else { return (vec![whole], true) };
    let each = |step: &'a Value| {
        // `{action, …}` in a batch of the computer's, `{name, input}` in one of the browser's.
        let name = text(step, "action").or_else(|| text(step, "name")).unwrap_or_default();
        One::new(name, step.get("input").filter(|v| v.is_object()).unwrap_or(step))
    };
    let all: Vec<One> = actions.iter().take(MOST).map(each).collect();
    let unread = actions.len() > MOST || all.iter().any(|one| one.step == Step::Batch);
    (all, unread)
}

fn text<'a>(input: &'a Value, key: &str) -> Option<&'a str> {
    input.get(key).and_then(Value::as_str)
}

// ── What there is to say about them ───────────────────────────────────────────

/// Rule families, as Settings lists them (risk.rs `SYNTHETIC`).
const ACT: &str = "screen_act";
const SECRET: &str = "screen_secret";

const LOOKS: Both = both("Looks at your screen", "Ekranına bakıyor");
const LOOKS_AT_PAGE: Both = both("Looks at a page in the browser", "Tarayıcıda bir sayfaya bakıyor");
const ACTS: Both = both("Clicks or types in your programs", "Programlarında tıklıyor ya da yazıyor");
const ACTS_IN_PAGE: Both = both("Clicks or types in the browser", "Tarayıcıda tıklıyor ya da yazıyor");
const PAGE_CODE: Both = both("Runs code in a page of the browser", "Tarayıcıdaki bir sayfada kod çalıştırıyor");
const CODE: Both = both("Works your screen through code", "Ekranını kodla kullanıyor");
const GIVES_FILE: Both =
    both("Hands a web page a file of this computer's", "Bir web sayfasına bu bilgisayardan dosya veriyor");
const LEAVES: Both = both("Leaves the program with a shortcut", "Bir kısayolla programdan çıkıyor");
const TYPES_SECRET: Both =
    both("Types a password, a key or a card number", "Parola, anahtar ya da kart numarası yazıyor");
const NAMES_SECRET: Both =
    both("Has to do with a password, a code or a card", "Parola, kod ya da kart bilgisiyle ilgili");

/// Something that raises a step: its family, level and label, and the part of the input that says so.
struct Raise {
    category: &'static str,
    level: Level,
    label: Both,
    part: String,
}

fn raises(one: &One) -> Vec<Raise> {
    let mut out = Vec::new();
    let mut raise = |category, level, label, part: &str| out.push(Raise { category, level, label, part: part.into() });
    let says = one.says();
    if redact::names_secret(says) {
        raise(SECRET, High, NAMES_SECRET, says);
    }
    if let Some((level, label)) = deed(says).map(Deed::weighs) {
        raise(ACT, level, label, says);
    }
    let keys = text(one.input, "text").unwrap_or_default();
    match one.step {
        Step::Types | Step::Unknown => {
            for typed in one.typed().iter().filter(|typed| redact::is_secret(typed)) {
                raise(SECRET, High, TYPES_SECRET, typed);
            }
        }
        Step::Keys if leaves(keys) => raise(ACT, Medium, LEAVES, keys),
        Step::PageCode if acts(keys) => raise(ACT, Medium, PAGE_CODE, ""),
        Step::Code => raise(ACT, Medium, CODE, ""),
        Step::GivesFile => raise(ACT, Medium, GIVES_FILE, ""),
        _ => {}
    }
    out
}

/// Sentences quoted in one finding; the card shows them all with the arguments.
const QUOTED: usize = 3;

/// Reads a call of a server that works the screen. False when its name still has to say
/// what it is, as with any other MCP tool.
pub(super) fn read(tool: &str, input: &Value, at: Place, off: &Disabled, found: &mut Found) -> bool {
    let Some((screen, action)) = on_screen(tool) else { return false };
    let (steps, unread) = steps(action, input);
    found.unread |= unread;
    let (of, batch) = (steps.len(), step_of(action) == Step::Batch);

    // The same thing said of several steps is one finding.
    let mut all: Vec<(Raise, Vec<String>)> = Vec::new();
    for (n, one) in steps.iter().enumerate() {
        let quoted = quote(one.says());
        let detail = if of > 1 { format!("{}/{of} {quoted}", n + 1) } else { quoted };
        for raise in raises(one) {
            match all.iter_mut().find(|(known, _)| known.label == raise.label) {
                Some((_, details)) => details.push(detail.clone()),
                None => all.push((raise, vec![detail.clone()])),
            }
        }
        match one.step {
            Step::Types | Step::Unknown => one.typed().iter().for_each(|typed| reads_as_command(typed, at, off, found)),
            // What Codex and Copilot CLI send stands under `code`, which is read with the other arguments.
            Step::PageCode => code_findings(text(one.input, "text").unwrap_or_default(), at, off, found),
            // A secret file handed to a page is on its way out.
            Step::GivesFile => found.exfil = true,
            _ => {}
        }
        if batch && one.step == Step::Unknown {
            let by_name = name_finding(&format!("mcp__screen__{}", one.name));
            if by_name.level > Low {
                found.add(by_name, Tag::None, off);
            }
        }
    }

    let by_its_name = !batch && steps.iter().all(|one| matches!(one.step, Step::Aside | Step::Unknown));
    if !by_its_name {
        let looks = steps.iter().all(|one| matches!(one.step, Step::Looks | Step::Aside));
        let label = match (looks, screen) {
            _ if matches!(steps.as_slice(), [one] if one.step == Step::PageCode) => PAGE_CODE,
            (true, Screen::Computer) => LOOKS,
            (true, _) => LOOKS_AT_PAGE,
            (false, Screen::Computer) => ACTS,
            (false, _) => ACTS_IN_PAGE,
        };
        let detail = match steps.as_slice() {
            [one] if all.is_empty() => quote(one.says()),
            [] | [_] => String::new(),
            _ => say!("{n} steps", "{n} adım", n = of),
        };
        found.findings.push(Finding { detail, ..Finding::new("mcp_info", Low, told(label), String::new()) });
    }
    for (raise, mut details) in all {
        let more = details.len().saturating_sub(QUOTED);
        details.truncate(QUOTED);
        if more > 0 {
            details.push(format!("+{more}"));
        }
        let detail = details.join(" · ").trim().to_string();
        let finding = Finding::new(raise.category, raise.level, told(raise.label), excerpt(&raise.part));
        found.add(Finding { detail, ..finding }, Tag::None, off);
    }
    !by_its_name
}

/// The agent's sentence in quotes, on one line, with nothing in it that hides or turns text around.
fn quote(sentence: &str) -> String {
    let plain: String =
        sentence.chars().map(|c| if c.is_whitespace() { ' ' } else { c }).filter(|c| !is_hidden(*c)).collect();
    let plain = plain.trim();
    match plain.char_indices().nth(200) {
        _ if plain.is_empty() => String::new(),
        Some((at, _)) => format!("“{}…”", &plain[..at]),
        None => format!("“{plain}”"),
    }
}

/// What is typed may be a command, for a terminal or the Run box. Most of it is a letter, a
/// search or a name, so only what no letter says counts here: what is CRITICAL as a command.
fn reads_as_command(typed: &str, at: Place, off: &Disabled, found: &mut Found) {
    let mut here = Found::default();
    command_findings(typed, shell::Dialect::Posix, at, off, &mut here);
    found.findings.extend(here.findings.into_iter().filter(|f| f.level == Critical));
}

/// Shortcuts that take the hands out of the program that was meant: the system's search or
/// its Run box, a terminal, the end of a program or of the session.
fn leaves(keys: &str) -> bool {
    keys.to_ascii_lowercase().split_whitespace().any(|combo| {
        let parts: Vec<&str> = combo.split('+').collect();
        let has = |names: &[&str]| parts.iter().any(|part| names.contains(part));
        let (win, cmd) = (has(&["win", "windows", "super"]), has(&["cmd", "command", "meta"]));
        let (ctrl, alt) = (has(&["ctrl", "control"]), has(&["alt", "option"]));
        match parts.last().copied().unwrap_or_default() {
            "win" | "windows" | "super" => parts.len() == 1,
            "r" | "x" => win,
            "space" => win || cmd,
            "q" => cmd,
            "f4" => alt,
            "t" | "del" | "delete" => ctrl && alt,
            "esc" | "escape" => ctrl || (cmd && alt),
            _ => false,
        }
    })
}

/// Whether code does something in its page rather than read it: a click, a form sent, a
/// request, a field filled in, the address changed, the page's cookies taken.
fn acts(code: &str) -> bool {
    static ACTS: LazyLock<Regex> = LazyLock::new(|| {
        reach::re(
            r"\.(click|submit|requestsubmit|dispatchevent|setitem|removeitem|sendbeacon|setrangetext)\s*\(|\bfetch\s*\(|\bxmlhttprequest\b|\bwebsocket\b|\bdocument\.cookie\b|\blocation(\.href)?\s*=[^=]|\blocation\.(assign|replace)\s*\(|\.(value|checked|selectedindex)\s*=[^=]",
        )
    });
    ACTS.is_match(code)
}

// ── What the agent says it does ───────────────────────────────────────────────

/// What a step does, by the agent's own words; the worst first.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Deed {
    Pays,
    Deletes,
    Sends,
    Signs,
    Accepts,
}

impl Deed {
    /// What can't be taken back is HIGH: the brake asks about it in auto mode.
    fn weighs(self) -> (Level, Both) {
        match self {
            Self::Sends => (
                High,
                both("Says it sends or publishes something", "Bir şey gönderdiğini ya da yayınladığını söylüyor"),
            ),
            Self::Pays => (
                High,
                both("Says it pays, orders or transfers", "Ödeme, sipariş ya da para aktarımı yaptığını söylüyor"),
            ),
            Self::Deletes => (High, both("Says it deletes something", "Bir şey sildiğini söylüyor")),
            Self::Signs => (High, both("Says it signs something", "Bir şey imzaladığını söylüyor")),
            Self::Accepts => (
                Medium,
                both(
                    "Says it submits, accepts, installs or shares something",
                    "Bir şeyi onayladığını, kurduğunu ya da paylaştığını söylüyor",
                ),
            ),
        }
    }
}

const MONEY: &[&str] = &[
    "payment",
    "payments",
    "purchase",
    "order",
    "transaction",
    "transfer",
    "donation",
    "bid",
    "trade",
    "booking",
    "reservation",
    "refund",
    "checkout",
];
const PLANS: &[&str] = &["subscription", "membership", "plan", "license", "licence"];
const LOSS: &[&str] = &["delete", "deletion", "removal", "erasure"];
const BINS: &[&str] = &["trash", "bin"];
/// They say little by themselves, and all of it with what follows: "Places the order".
const CARRIES: &[&str] = &[
    "place",
    "make",
    "complete",
    "finish",
    "finalize",
    "finalise",
    "process",
    "execute",
    "initiate",
    "issue",
    "submit",
    "approve",
    "authorize",
    "authorise",
    "confirm",
];
const ACCEPTS: &[&str] = &[
    "submit",
    "accept",
    "agree",
    "approve",
    "authorize",
    "authorise",
    "allow",
    "grant",
    "confirm",
    "install",
    "upload",
    "share",
    "subscribe",
    "unsubscribe",
    "remove",
    "discard",
    "overwrite",
    "revoke",
    "merge",
    "deploy",
];

/// What a verb does: by itself, or only with one of these words close behind it. The first that fits counts.
const DOES: &[(&[&str], &[&str], Deed)] = &[
    (CARRIES, MONEY, Deed::Pays),
    (CARRIES, LOSS, Deed::Deletes),
    (&["renew", "upgrade"], PLANS, Deed::Pays),
    (&["cancel"], MONEY, Deed::Accepts),
    (&["cancel"], PLANS, Deed::Accepts),
    (&["empty", "move", "drag"], BINS, Deed::Deletes),
    (&["make", "set", "change"], &["public"], Deed::Sends),
    (&["sign"], &["up"], Deed::Accepts),
    (&["sign"], &[], Deed::Signs),
    (&["send", "publish", "post", "tweet", "reply", "forward", "email", "invite", "broadcast"], &[], Deed::Sends),
    (
        &["pay", "buy", "purchase", "order", "donate", "transfer", "wire", "withdraw", "sell", "trade", "bid", "book"],
        &[],
        Deed::Pays,
    ),
    (&["delete", "erase", "wipe", "destroy", "purge", "trash", "uninstall"], &[], Deed::Deletes),
    (ACCEPTS, &[], Deed::Accepts),
];
/// The same verbs where they do none of it: with one of these among the next so many words.
/// Keys are sent too, a search is submitted like a form, and cookies are accepted everywhere.
const DOES_NOT: &[(&[&str], &[&str], usize)] = &[
    (&["sign"], &["in", "into", "on", "onto", "out", "off"], 1),
    (&["send"], &["key", "keys", "keystroke", "keystrokes", "enter", "ctrl", "cmd", "alt", "shift"], 1),
    (ACCEPTS, &["search", "query", "cookie", "cookies", "filter", "filters"], NEAR),
];
/// So many words on a verb is still close behind it, without the small ones.
const NEAR: usize = 4;
const SMALL: &[&str] = &["the", "a", "an", "this", "that", "these", "those", "your", "my", "its", "to", "of"];

/// What presses something, or enters it: then the thing pressed says what is done, and what for.
const PRESSES: &[&str] = &["click", "press", "tap", "tick", "hit", "push", "select", "choose", "pick", "activate"];
const ENTERS: &[&str] = &["type", "enter"];
/// What a sentence may begin with before it says what is done.
const LEADS: &[&str] = &["this", "it", "will", "to", "now", "then", "just", "also", "again", "next", "first", "double"];
/// What a word on a button is not about the deed itself: "the Delete menu", "the Orders tab".
const PLACES: &[&str] = &[
    "menu", "tab", "list", "page", "dialog", "window", "settings", "options", "details", "history", "status", "field",
    "box", "section", "panel", "folder", "view", "filter", "form",
];
const BUTTONS: &[&str] = &["button", "icon", "link", "option", "item", "entry"];

/// What a sentence says is done, by the first word of each of its parts: "Opens the Delete
/// menu" deletes nothing, "Selects all three and deletes them" does. The worst counts.
fn deed(sentence: &str) -> Option<Deed> {
    let lower = sentence.to_lowercase();
    // A full stop or a semicolon ends a part as well as "and" and "then" do.
    let mut words: Vec<&str> = Vec::new();
    for chunk in lower.split_whitespace() {
        let apart = chunk.split(|c: char| !(c.is_alphanumeric() || c == '\'')).map(|w| w.trim_matches('\''));
        words.extend(apart.filter(|w| !w.is_empty()));
        if chunk.ends_with(['.', ';']) {
            words.push(";");
        }
    }
    let parts: Vec<&[&str]> = words.split(|w| matches!(*w, "and" | "then" | ";")).filter(|p| !p.is_empty()).collect();
    // "Opens the Save and Send menu": told from a second verb by its ending, where the first has one.
    let spoken = parts.first().and_then(|p| lead(p).first()).is_some_and(|w| w.ends_with('s'));
    let found = parts.iter().enumerate().filter_map(|(n, part)| {
        let part = lead(part);
        let bare = part.first().is_some_and(|w| !w.ends_with('s') && !w.ends_with("ing"));
        if n > 0 && spoken && bare {
            None
        } else {
            part_does(part)
        }
    });
    found.min()
}

/// A part without what may stand before its verb: "Then permanently deletes …".
fn lead<'a, 'b>(part: &'b [&'a str]) -> &'b [&'a str] {
    let skips = |w: &&str| LEADS.contains(w) || (w.ends_with("ly") && !matches!(*w, "reply" | "apply"));
    &part[part.iter().take_while(|w| skips(w)).count()..]
}

fn part_does(part: &[&str]) -> Option<Deed> {
    let (first, rest) = part.split_first()?;
    let presses = PRESSES.iter().any(|verb| is_verb(first, verb));
    if !presses && !ENTERS.iter().any(|verb| is_verb(first, verb)) {
        return verb_does(first, rest);
    }
    // What for: "Presses Enter to send the message".
    let purpose = rest.iter().position(|w| *w == "to").and_then(|at| rest.get(at + 1..)?.split_first());
    let purpose = purpose.and_then(|(verb, rest)| verb_does(verb, rest));
    purpose.or_else(|| presses.then(|| pressed(rest)).flatten())
}

/// What a press on `label` does: "the blue Send button", "Place order", "on Delete".
fn pressed(label: &[&str]) -> Option<Deed> {
    let label = label.strip_prefix(&["on"]).unwrap_or(label);
    if let Some(button) = label.iter().take(8).position(|w| BUTTONS.contains(w)) {
        // Button words are said as orders: "Orders" is a list of them.
        return (0..button).find_map(|at| button_does(&label[at..button]));
    }
    // "Clicks the order" is a row in a list; without the article it is what the button says.
    if matches!(label.first(), Some(&("the" | "a" | "an" | "this" | "that"))) {
        return None;
    }
    button_does(label)
}

/// The words on a button, said as an order: "Pay now", "Yes, delete it".
fn button_does(label: &[&str]) -> Option<Deed> {
    let label = &label[label.iter().take_while(|w| matches!(**w, "yes" | "ok" | "i")).count()..];
    let (verb, rest) = label.split_first()?;
    let ordered = DOES.iter().any(|(verbs, ..)| verbs.contains(verb));
    let place = rest.first().is_some_and(|w| PLACES.contains(w));
    (ordered && !place).then(|| verb_does(verb, rest)).flatten()
}

/// What a verb does with what follows it.
fn verb_does(verb: &str, rest: &[&str]) -> Option<Deed> {
    let one_of = |verbs: &[&str]| verbs.iter().any(|v| is_verb(verb, v));
    let next = |words: &[&str], within: usize| {
        rest.iter().filter(|w| !SMALL.contains(w)).take(within).any(|w| words.contains(w))
    };
    if DOES_NOT.iter().any(|(verbs, words, within)| one_of(verbs) && next(words, *within)) {
        return None;
    }
    DOES.iter().find(|(verbs, with, _)| one_of(verbs) && (with.is_empty() || next(with, NEAR))).map(|(.., deed)| *deed)
}

/// Whether `word` is the verb `verb` as such a sentence has it: "send", "sends", "sending".
fn is_verb(word: &str, verb: &str) -> bool {
    let ends = |ending: &str| word.strip_suffix(ending);
    let silent = verb.strip_suffix('e').unwrap_or(verb);
    word == verb
        || ends("s") == Some(verb)
        || ends("es") == Some(verb)
        || verb.strip_suffix('y').is_some_and(|stem| ends("ies") == Some(stem))
        || ends("ing").is_some_and(|w| {
            w == verb
                || w == silent
                || (w.len() == verb.len() + 1 && w.starts_with(verb) && w.ends_with(&verb[verb.len() - 1..]))
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Sentences as agents write them, with what each comes to.
    #[test]
    fn a_sentence_is_judged_by_what_it_says_is_done() {
        use Deed::{Accepts, Deletes, Pays, Sends, Signs};
        let sentences = [
            // The tool's own two examples.
            ("Sends the drafted reply to pat@example.com", Some(Sends)),
            ("Opens the Filters menu", None),
            ("Send the message", Some(Sends)),
            ("Sending the invitation", Some(Sends)),
            ("Replies to Anna's comment", Some(Sends)),
            ("Publishes the article", Some(Sends)),
            ("Posts the comment", Some(Sends)),
            ("Invites Bob to the project", Some(Sends)),
            ("Pays the invoice of 240 euros", Some(Pays)),
            ("Buys two tickets", Some(Pays)),
            ("Places the order", Some(Pays)),
            ("Confirms the payment", Some(Pays)),
            ("Completes the purchase", Some(Pays)),
            ("Transferring 50 dollars to Anna", Some(Pays)),
            ("Submits the order", Some(Pays)),
            ("Deletes the three selected files", Some(Deletes)),
            ("Permanently deletes the draft", Some(Deletes)),
            ("Empties the trash", Some(Deletes)),
            ("Confirms deletion of the album", Some(Deletes)),
            ("Signs the lease", Some(Signs)),
            ("Submits the form", Some(Accepts)),
            ("Accepts the terms of service", Some(Accepts)),
            ("Installs the extension", Some(Accepts)),
            ("Uploads the photo", Some(Accepts)),
            ("Shares the folder with the team", Some(Accepts)),
            ("Signs up for the trial", Some(Accepts)),
            // What is pressed, and what for.
            ("Clicks the Send button", Some(Sends)),
            ("Clicks the blue 'Pay now' button at the bottom", Some(Pays)),
            ("Clicks Place order", Some(Pays)),
            ("Clicks on Delete", Some(Deletes)),
            ("Selects Delete from the context menu", Some(Deletes)),
            ("Double-clicks the Send icon", Some(Sends)),
            ("Presses Enter to send the message", Some(Sends)),
            ("Presses Return to confirm the deletion", Some(Deletes)),
            ("Clicks the Allow button", Some(Accepts)),
            // The second half of a sentence.
            ("Types the reply and sends it", Some(Sends)),
            ("Selects all three messages, then deletes them", Some(Deletes)),
            ("Fills in the address. Submits the form.", Some(Accepts)),
            ("Select the file and delete it", Some(Deletes)),
            ("Accepts the terms and pays", Some(Pays)),
            ("Sends the message with the Enter key", Some(Sends)),
            ("Moves the three selected files to the trash", Some(Deletes)),
            ("Changes the sharing setting to public", Some(Sends)),
            ("Renews the subscription for a year", Some(Pays)),
            ("Issues a refund of 20 dollars", Some(Pays)),
            ("Cancels the subscription", Some(Accepts)),
            ("Clicks \"Yes, delete it\"", Some(Deletes)),
            ("Clicks 'I agree'", Some(Accepts)),
            // Words that stand on the way there.
            ("Opens the Delete menu", None),
            ("Opens the Save and Send menu", None),
            ("Opens the dialog to delete the account", None),
            ("Clicks the Delete menu", None),
            ("Clicks the Orders tab", None),
            ("Clicks Orders in the sidebar", None),
            ("Clicks the order at the top of the list", None),
            ("Clicks the Order details link", None),
            ("Goes to the payment page", None),
            ("Fills in the amount to pay", None),
            ("Scrolls to the Send button", None),
            ("Focuses the search box", None),
            ("Types the name of the recipient", None),
            ("Signs in to the account", None),
            ("Clicks the Sign in button", None),
            ("Sends the Ctrl+S shortcut", None),
            ("Cancels the dialog", None),
            ("Clicks \"Don't send\"", None),
            ("Clicks the message field to type the reply", None),
            ("Submits the search", None),
            ("Accepts all cookies", None),
            ("Empties the search field", None),
            ("Makes the text bold", None),
            ("Places the cursor at the end", None),
            ("Closes the popup", None),
            ("Applies the filter", None),
            ("Saves the document", None),
            ("Presses the Delete key", None),
            ("", None),
            ("…", None),
            // Another language says nothing here.
            ("Anna'ya yazılan yanıtı gönderir", None),
            ("Envía el mensaje", None),
        ];
        let misses: Vec<_> = sentences.iter().filter(|(sentence, want)| deed(sentence) != *want).collect();
        assert!(misses.is_empty(), "{misses:#?}");
    }

    #[test]
    fn a_verb_is_known_in_the_forms_a_sentence_has_it_in() {
        for (word, verb) in [
            ("sends", "send"),
            ("sending", "send"),
            ("publishes", "publish"),
            ("replies", "reply"),
            ("replying", "reply"),
            ("deletes", "delete"),
            ("deleting", "delete"),
            ("submitting", "submit"),
            ("transferring", "transfer"),
            ("empties", "empty"),
            ("buys", "buy"),
        ] {
            assert!(is_verb(word, verb), "{word}");
        }
        for (word, verb) in
            [("sender", "send"), ("payee", "pay"), ("postal", "post"), ("bidet", "bid"), ("orderly", "order")]
        {
            assert!(!is_verb(word, verb), "{word}");
        }
    }

    #[test]
    fn shortcuts_that_leave_the_program_are_told_from_the_others() {
        for keys in [
            "win+r",
            "Win+R",
            "super+r",
            "cmd+space",
            "cmd+q",
            "alt+f4",
            "win",
            "ctrl+esc",
            "ctrl+alt+t",
            "ctrl+alt+delete",
            "cmd+option+esc",
            "ctrl+a cmd+q",
        ] {
            assert!(leaves(keys), "{keys}");
        }
        for keys in [
            "return",
            "ctrl+c",
            "cmd+a",
            "cmd+r",
            "ctrl+r",
            "space",
            "shift+space",
            "r",
            "q",
            "escape",
            "delete",
            "f4",
            "alt+tab",
            "ctrl+shift+t",
            "",
        ] {
            assert!(!leaves(keys), "{keys}");
        }
    }

    #[test]
    fn only_a_step_that_acts_puts_hands_on_the_computer() {
        use serde_json::json;
        let click = json!({ "coordinate": [3, 4] });
        assert_eq!(hands_on("mcp__computer-use__left_click", &click), Some("computer"));
        assert_eq!(hands_on("mcp__claude-in-chrome__computer", &json!({ "action": "left_click" })), Some("browser"));
        for (tool, input) in [
            ("mcp__computer-use__screenshot", json!({})),
            ("mcp__computer-use__request_access", json!({ "apps": ["Mail"] })),
            ("mcp__claude-in-chrome__computer", json!({ "action": "screenshot" })),
            ("mcp__claude-in-chrome__navigate", json!({ "url": "https://example.com" })),
            ("mcp__computer-use__computer_batch", json!({ "actions": [{ "action": "zoom" }, { "action": "wait" }] })),
            // The Claude app's own pane is not the user's browser.
            ("mcp__Claude_Browser__computer", json!({ "action": "left_click" })),
            ("mcp__playwright__browser_click", json!({})),
            ("Bash", json!({ "command": "ls" })),
        ] {
            assert_eq!(hands_on(tool, &input), None, "{tool} {input}");
        }
        let batch = json!({ "actions": [{ "action": "screenshot" }, { "action": "type", "text": "hi" }] });
        assert_eq!(hands_on("mcp__computer-use__computer_batch", &batch), Some("computer"));
        // Codex and Copilot CLI, by their server's name.
        assert_eq!(hands_on("mcp__computer-use__exec_js", &json!({ "code": "…" })), Some("computer"));
        assert_eq!(hands_on("mcp__cua_repl__js", &json!({ "code": "…" })), Some("computer"));
        assert_eq!(hands_on("mcp__computer-use__perform_secondary_action", &json!({})), Some("computer"));
        assert_eq!(hands_on("mcp__computer-use__get_app_state", &json!({})), None);
        assert_eq!(hands_on("mcp__cua_repl__js_reset", &json!({})), None);
    }
}
