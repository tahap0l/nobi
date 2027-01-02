//! Typing into the terminal a Claude Code session runs in.
//!
//! A session that waits for its user runs no hooks: whatever is to reach it then
//! has to be typed where the user types. Two terminals let another program do that
//! and say enough about what they show: tmux, and kitty where the user lets it be
//! controlled. Anywhere else Claude Code's mod takes the message in (`post.rs`), or it
//! goes on the clipboard (`island.ts`).
//!
//! What is typed into the wrong place does harm: a shell would run it. So nothing
//! is typed unless the screen shows Claude Code's own input box — a line that starts
//! with its prompt, between two rules — with the cursor in it and nothing written
//! there. The text is then pasted, and Enter only follows once the box holds it. A
//! box with a draft in it is the user's, and is left alone; a suggestion of Claude
//! Code's own (faint) is not a draft.
//!
//! The text goes to the terminal's program on its standard input, never as an
//! argument, which any user of the computer could read.

use std::time::{Duration, Instant};

use crate::far::Here;
use crate::jump::{self, Place, PATIENCE};
use crate::log;

/// How long the box gets to show what was pasted, and to empty itself after Enter.
const REDRAW: Duration = Duration::from_millis(1_500);
/// Between two looks at the screen.
const LOOK: Duration = Duration::from_millis(60);

/// A pane whose terminal takes orders.
enum Terminal {
    Tmux { socket: String, pane: String },
    Kitty { address: String, window: String },
}

#[derive(Clone, Copy)]
enum Key {
    Enter,
    Escape,
}

/// What a pane shows.
struct Screen {
    /// Its lines, with their colours.
    text: String,
    /// The line the cursor is on, from 0.
    cursor: usize,
}

impl Terminal {
    fn of(place: Place) -> Option<Self> {
        // tmux runs in a terminal of its own, which may be the other one.
        match (place.tmux, place.kitty) {
            (Some((socket, pane)), _) => Some(Self::Tmux { socket, pane }),
            (None, Some((address, window))) => Some(Self::Kitty { address, window }),
            (None, None) => None,
        }
    }

    /// None when it can't be told, or when keys would go somewhere else: tmux
    /// scrolled back, or several panes typed into at once.
    fn screen(&self) -> Option<Screen> {
        match self {
            Self::Tmux { socket, pane } => {
                let state = "#{pane_in_mode}#{pane_synchronized}#{pane_dead} #{cursor_y}";
                let state = jump::ask_tmux(socket, &["display-message", "-p", "-t", pane, state])?;
                let cursor = state.trim().strip_prefix("000 ")?.parse().ok()?;
                let text = jump::ask_tmux(socket, &["capture-pane", "-p", "-e", "-t", pane])?;
                Some(Screen { text, cursor })
            }
            Self::Kitty { address, window } => {
                let mut cmd = jump::kitten(address)?;
                cmd.args(["get-text", "--ansi", "--add-cursor", "--extent", "screen", "--match"]);
                cmd.arg(format!("id:{window}"));
                let text = jump::run(cmd, PATIENCE)?;
                let cursor = last_cursor(&text)?;
                Some(Screen { text, cursor })
            }
        }
    }

    fn input(&self) -> Option<InputBox> {
        let screen = self.screen()?;
        input_box(&screen.text, screen.cursor)
    }

    /// Pastes `text`: its line breaks are part of it, and don't send it.
    fn paste(&self, text: &str) -> bool {
        let told = |cmd| {
            crate::widgets::output_of(cmd, Some(text.as_bytes()), PATIENCE).is_some_and(|out| out.status.success())
        };
        match self {
            Self::Tmux { socket, pane } => {
                let buffer = format!("nobi-{}", std::process::id());
                // Gone again as it is pasted.
                jump::tmux_command(socket, &["load-buffer", "-b", &buffer, "-"]).is_some_and(told)
                    && jump::ask_tmux(socket, &["paste-buffer", "-p", "-r", "-d", "-b", &buffer, "-t", pane]).is_some()
            }
            Self::Kitty { address, window } => jump::kitten(address).is_some_and(|mut cmd| {
                cmd.args(["send-text", "--stdin", "--bracketed-paste", "auto", "--match", &format!("id:{window}")]);
                told(cmd)
            }),
        }
    }

    fn press(&self, key: Key) -> bool {
        match self {
            Self::Tmux { socket, pane } => {
                let key = match key {
                    Key::Enter => "Enter",
                    Key::Escape => "Escape",
                };
                jump::ask_tmux(socket, &["send-keys", "-t", pane, key]).is_some()
            }
            Self::Kitty { address, window } => jump::kitten(address).is_some_and(|mut cmd| {
                let key = match key {
                    Key::Enter => "enter",
                    Key::Escape => "escape",
                };
                cmd.args(["send-key", "--match", &format!("id:{window}"), key]);
                jump::run(cmd, PATIENCE).is_some()
            }),
        }
    }

    /// Looks at the box until it is as `fits` wants it; false when it isn't in time.
    fn until(&self, fits: impl Fn(&InputBox) -> bool) -> bool {
        let end = Instant::now() + REDRAW;
        loop {
            if self.input().is_some_and(|input| fits(&input)) {
                return true;
            }
            if Instant::now() >= end {
                return false;
            }
            std::thread::sleep(LOOK);
        }
    }
}

/// Whether the session's terminal takes orders.
pub fn can(session: &str) -> bool {
    Terminal::of(jump::place_of(session)).is_some()
}

/// What came of typing a message.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Typed {
    Sent,
    /// Nothing was: the terminal takes no orders, the box isn't on the screen, or has something in it.
    Nothing,
    /// It stands in the box, or was sent and the screen doesn't show it yet. Nobody else may say it
    /// now, or it would come twice.
    Unsure,
}

/// Types `text` into the session's input box and sends it.
pub fn send(session: &Here, text: &str) -> Typed {
    let Some(terminal) = Terminal::of(jump::place_of(session)) else { return Typed::Nothing };
    if !terminal.input().is_some_and(|input| input.text.is_empty()) {
        return Typed::Nothing;
    }
    if !terminal.paste(text) || !terminal.until(|input| input.holds(text)) {
        log::line("typing: the input box doesn't show the message — left there, not sent");
        return Typed::Unsure;
    }
    // An Enter right behind a paste can be taken for a part of it.
    let sent = (0..2).any(|_| {
        std::thread::sleep(LOOK);
        terminal.press(Key::Enter) && terminal.until(|input| !input.holds(text))
    });
    if sent {
        Typed::Sent
    } else {
        Typed::Unsure
    }
}

/// Presses Escape in the session's terminal while Claude Code works there, which
/// ends its turn at once. False when it doesn't, or can't be reached.
pub fn interrupt(session: &Here) -> bool {
    let Some(terminal) = Terminal::of(jump::place_of(session)) else { return false };
    terminal.input().is_some_and(|input| input.works)
        && terminal.press(Key::Escape)
        && terminal.until(|input| !input.works)
}

// ── The screen ────────────────────────────────────────────────────────────────

/// Claude Code's input box, as the screen shows it.
#[derive(Debug, PartialEq)]
struct InputBox {
    /// What stands in it, without the blanks: the box breaks lines where it likes.
    text: String,
    /// The line below says how to interrupt what runs.
    works: bool,
}

impl InputBox {
    /// Whether it holds `text`: its beginning, or the box's word for a long one.
    fn holds(&self, text: &str) -> bool {
        let wanted: String = text.chars().filter(|c| !c.is_whitespace()).take(24).collect();
        !self.text.is_empty() && (self.text.starts_with(&wanted) || self.text.starts_with("[Pastedtext"))
    }
}

/// The shortest rule above and below the box: a terminal this narrow shows no box.
const RULE: usize = 10;

/// The input box of `screen`: a line that starts with the prompt, a rule right above
/// it and one below its text, and the cursor in between. A question of Claude Code's
/// own has the prompt before an answer, and no rules. A shell that came back below
/// what a session left on the screen has the cursor.
fn input_box(screen: &str, cursor: usize) -> Option<InputBox> {
    let lines: Vec<Vec<Cell>> = cells(screen);
    let is_rule = |line: &[Cell]| {
        let drawn = line.iter().filter(|c| c.shown == '─').count();
        drawn >= RULE && line.first().is_some_and(|c| c.shown == '─')
    };
    let top = (1..lines.len()).rev().find(|at| {
        lines[*at].first().is_some_and(|c| c.shown == '❯')
            && lines[*at].get(1).is_none_or(|c| c.shown.is_whitespace())
            && is_rule(&lines[*at - 1])
    })?;
    let below = (top + 1..lines.len()).find(|at| is_rule(&lines[*at]))?;
    if !(top..below).contains(&cursor) {
        return None;
    }
    let text = lines[top..below]
        .iter()
        .enumerate()
        .flat_map(|(n, line)| line.iter().skip(usize::from(n == 0)))
        .filter(|c| !c.dim && !c.shown.is_whitespace())
        .map(|c| c.shown)
        .collect();
    let under: String = lines[below + 1..].iter().flatten().map(|c| c.shown).collect();
    Some(InputBox { text, works: under.contains("esc to interrupt") })
}

/// The line kitty says the cursor is on, behind the text (`--add-cursor`): the last
/// `ESC [ line ; column H`, counted from 1.
fn last_cursor(text: &str) -> Option<usize> {
    text.rsplit("\u{1b}[").find_map(|sequence| {
        let end = sequence.find(|c: char| !(c.is_ascii_digit() || c == ';'))?;
        let (at, rest) = sequence.split_at(end);
        let line = at.split(';').next().filter(|_| rest.starts_with('H'))?;
        line.parse::<usize>().ok()?.checked_sub(1)
    })
}

/// One place on the screen.
#[derive(Clone, Copy)]
struct Cell {
    shown: char,
    /// Faint, as Claude Code draws what it only suggests.
    dim: bool,
}

/// The lines of a screen with its escape sequences read: only faint and its end
/// matter here.
fn cells(screen: &str) -> Vec<Vec<Cell>> {
    let mut lines = vec![Vec::new()];
    let mut dim = false;
    let mut rest = screen.chars().peekable();
    while let Some(c) = rest.next() {
        match c {
            '\n' => lines.push(Vec::new()),
            '\u{1b}' => match rest.next() {
                Some('[') => {
                    let mut sequence = String::new();
                    let end = loop {
                        match rest.next() {
                            Some(c @ '@'..='~') => break c,
                            Some(c) => sequence.push(c),
                            None => break ' ',
                        }
                    };
                    if end == 'm' {
                        dim = faint(&sequence, dim);
                    }
                }
                // A link or a title: up to its end, BEL or ESC \.
                Some(']') => {
                    while let Some(c) = rest.next() {
                        if c == '\u{7}' || (c == '\u{1b}' && rest.next_if_eq(&'\\').is_some()) {
                            break;
                        }
                    }
                }
                // A character set: one more character.
                Some('(' | ')') => {
                    rest.next();
                }
                _ => {}
            },
            c if c.is_control() => {}
            c => lines.last_mut().expect("there is one").push(Cell { shown: c, dim }),
        }
    }
    lines
}

/// Whether what follows an SGR sequence is faint.
fn faint(sequence: &str, before: bool) -> bool {
    let mut dim = before;
    let mut codes = sequence.split(';');
    while let Some(code) = codes.next() {
        match code {
            "" | "0" | "22" => dim = false,
            "2" => dim = true,
            // A colour's own numbers follow, and 2 is one of them.
            "38" | "48" | "58" => match codes.next() {
                Some("2") => drop((codes.next(), codes.next(), codes.next())),
                Some("5") => drop(codes.next()),
                _ => {}
            },
            _ => {}
        }
    }
    dim
}

#[cfg(test)]
mod tests {
    use super::*;

    const LINE: &str = "\u{1b}[38;5;244m────────────────────────────────\u{1b}[0m";

    /// A screen as Claude Code 2.1.355 draws it, with `text` in its box.
    fn screen(text: &str, under: &str) -> String {
        format!("\u{1b}[39m● Done.\n\n{LINE}\n\u{1b}[39m❯\u{a0}{text}\n{LINE}\n  \u{1b}[38;5;220m⏵⏵ auto mode on{under}\u{1b}[39m\n")
    }

    /// The box of a screen whose cursor is on the prompt's line.
    fn read(screen: &str) -> Option<InputBox> {
        let line = screen.lines().position(|line| line.contains('❯')).unwrap_or(0);
        input_box(screen, line)
    }

    #[test]
    fn an_empty_box_is_told_from_a_draft_and_from_a_suggestion() {
        let text = |shown: &str| read(&screen(shown, "")).unwrap().text;
        assert_eq!(text("\u{1b}[7m \u{1b}[0m"), "", "only the cursor");
        assert_eq!(text(""), "");
        assert_eq!(text("\u{1b}[2mrun the tests\u{1b}[0m"), "", "Claude Code's own suggestion");
        assert_eq!(text("\u{1b}[7mT\u{1b}[0m\u{1b}[2mry this\u{1b}[0m"), "T", "never sure enough to type over");
        assert_eq!(text("my draft"), "mydraft");
        assert_eq!(text("\u{1b}[38;2;2;2;2mcoloured\u{1b}[39m"), "coloured", "a colour is not faint");
        assert_eq!(text("two\n  lines"), "twolines");
    }

    #[test]
    fn a_box_is_only_what_stands_between_two_rules_with_the_cursor() {
        // Claude Code asking something: the prompt marks an answer.
        assert_eq!(read("Do you want to proceed?\n❯ 1. Yes\n  2. No\n"), None);
        assert_eq!(read(&format!("{LINE}\n Bash command\n ❯ 1. Yes\n")), None);
        // A shell whose prompt looks the same, and a box that has scrolled away.
        assert_eq!(read("~/project on main\n❯ \n"), None);
        assert_eq!(read(&format!("{LINE}\n❯ \n")), None, "no rule below");
        assert_eq!(read(""), None);
        // A shell that came back below what the session left on the screen.
        let ended = format!("{}❯ \n", screen("", ""));
        let shell = ended.lines().count() - 1;
        assert_eq!(input_box(&ended, shell), None);
        assert_eq!(input_box(&screen("", ""), 0), None, "the cursor is somewhere else");
    }

    #[test]
    fn a_running_turn_says_how_to_interrupt_it() {
        assert!(read(&screen("", " · esc to interrupt")).unwrap().works);
        assert!(!read(&screen("", " (shift+tab to cycle)")).unwrap().works);
        // The same words in the conversation above say nothing.
        assert!(!read(&format!("esc to interrupt\n{}", screen("", ""))).unwrap().works);
    }

    #[test]
    fn a_pasted_text_is_known_by_its_beginning() {
        let holds = |shown: &str, text: &str| read(&screen(shown, "")).unwrap().holds(text);
        assert!(holds("Use pnpm, not npm.", "Use pnpm, not npm."));
        // Broken where the box ends, wherever that is.
        assert!(holds("Use pnpm and then run every\n  test there is", "Use pnpm and then run every test there is"));
        assert!(holds("[Pasted text #1 +12 lines]", "a long one"));
        assert!(!holds("", "Use pnpm") && !holds("Use yarn", "Use pnpm"));
    }

    #[test]
    fn kitty_says_where_the_cursor_is_behind_the_text() {
        assert_eq!(last_cursor("\u{1b}[1;5Hx\u{1b}[38;5;2mtext\u{1b}[m\u{1b}[38;3H\u{1b}[?25h\u{1b}[1 q"), Some(37));
        assert_eq!(last_cursor("\u{1b}[31mtext\u{1b}[m"), None);
        assert_eq!(last_cursor(""), None);
    }
}
