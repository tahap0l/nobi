//! What the user tells an agent from the island: a message, or to stop.
//!
//! An agent's conversation takes no visitors. What all of them do have is the word
//! their hooks may say after a call and as a turn ends (`hook/src/words.rs`), and
//! that is where a message goes: written while the agent works, it is read with the
//! next result, or as the turn would have ended, and the agent goes on with it; one
//! that is for when the turn is over (`tell_after`) is read then and no sooner. A
//! session that is not working runs no hooks. There a message is typed into its
//! terminal (`typing.rs`), or submitted by the mod that Claude Code has loaded
//! (`post.rs`), or waits on the clipboard.
//!
//! A stop goes the same way: the call that runs is finished, and the turn ends with
//! it. Where a hook can't end a turn the agent is told to, with that call's result,
//! and every further one is refused until it does.
//!
//! What is written here is kept in memory until it is delivered, and nowhere else.

use std::collections::{HashMap, VecDeque};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::Instant;

use serde::Serialize;

use crate::far::Here;
use crate::i18n::{both, say, told, Both};

/// Longest message, in characters: more is a file's job. Below what every agent
/// takes from a hook (`MAX_TOLD` in hook/src/words.rs), with room for a few at once.
pub const MAX_TEXT: usize = 4_000;
/// Messages waiting for one session.
const MAX_NOTES: usize = 2;
/// So much of them in all, with the words for what goes along: a hook may say no more at once (`MAX_TOLD` there).
const MAX_WAITING: usize = 9_000;
/// Sessions remembered at once; the one longest unheard of goes first.
const MOST: usize = 256;

/// A message on its way.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Note {
    pub id: u64,
    pub text: String,
    /// The words that name what goes along (`enclosed`), behind the text: its agent's, and not for the page.
    #[serde(skip)]
    pub along: String,
}

/// The text with the words for what goes along behind it.
pub fn with(text: &str, along: &str) -> String {
    [text, along].into_iter().filter(|part| !part.is_empty()).collect::<Vec<_>>().join(" ")
}

/// What is known of a session, from its events.
struct Ear {
    /// Its agent's name, "" for Claude Code.
    agent: String,
    /// Where it works, as its last event said.
    folder: PathBuf,
    /// A turn is running.
    busy: bool,
    /// Its hooks wait for a word.
    hears: bool,
    notes: VecDeque<Note>,
    /// Those that wait until its turn is over.
    after: VecDeque<Note>,
    stop: Halt,
    heard: Instant,
}

/// How far a stop has got.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Halt {
    No,
    /// The user wants it to stop.
    Wanted,
    /// It was told to, and has to end its turn itself.
    Said,
    /// It did.
    Done,
    /// Its turn was ended for it.
    Ended,
}

static EARS: LazyLock<Mutex<HashMap<String, Ear>>> = LazyLock::new(Mutex::default);
static NEXT: AtomicU64 = AtomicU64::new(1);

fn ears() -> MutexGuard<'static, HashMap<String, Ear>> {
    EARS.lock().unwrap_or_else(PoisonError::into_inner)
}

/// An event of `agent`'s came in. `hears`: its sender waits for a word. Returns the
/// messages that will not be read any more, for a session that is over.
pub fn heard(session: &str, agent: &str, event: &str, hears: bool) -> Vec<Note> {
    if session.is_empty() {
        return Vec::new();
    }
    let mut ears = ears();
    if event == "SessionEnd" {
        return ears.remove(session).map(|ear| ear.notes.into_iter().chain(ear.after).collect()).unwrap_or_default();
    }
    makes_room(&mut ears, session);
    let new = || Ear {
        agent: agent.to_string(),
        folder: PathBuf::new(),
        busy: false,
        hears: false,
        notes: VecDeque::new(),
        after: VecDeque::new(),
        stop: Halt::No,
        heard: Instant::now(),
    };
    let ear = ears.entry(session.to_string()).or_insert_with(new);
    ear.heard = Instant::now();
    ear.hears |= hears;
    match event {
        // Something new was asked for: what was to stop is over.
        "UserPromptSubmit" => (ear.busy, ear.stop) = (true, Halt::No),
        // OpenCode says what came of the call a stop cut short after the turn is over.
        "PostToolUse" | "PostToolUseFailure" if matches!(ear.stop, Halt::Done | Halt::Ended) => {}
        "PreToolUse" | "PostToolUse" | "PostToolUseFailure" | "PermissionRequest" | "PreModelRequest"
        | "PreCompact" => {
            ear.busy = true;
        }
        "Stop" | "StopFailure" => {
            ear.busy = false;
            ear.stop = if ear.stop == Halt::Said { Halt::Done } else { Halt::No };
        }
        _ => {}
    }
    Vec::new()
}

/// For a session that is new, the one longest unheard of goes: one of the same machine.
fn makes_room(ears: &mut HashMap<String, Ear>, session: &str) {
    let alike = || ears.iter().filter(|(other, _)| crate::far::are_alike(other, session));
    if !ears.contains_key(session) && alike().count() >= MOST {
        let oldest = alike().min_by_key(|(_, ear)| ear.heard).map(|(session, _)| session.clone());
        oldest.and_then(|session| ears.remove(&session));
    }
}

/// The session says itself that its turn is over, and no event has: the user ended it with Escape.
pub fn rests(session: &str) {
    if let Some(ear) = ears().get_mut(session) {
        ear.busy = false;
    }
}

/// The session says itself that it is at work, and no event has: Nobi was started meanwhile.
pub fn at_work(session: &str) {
    let known = ears().contains_key(session);
    heard(session, "", "PreToolUse", !known);
}

/// The agent of a session Nobi has heard of.
pub fn agent_of(session: &str) -> Option<String> {
    ears().get(session).map(|ear| ear.agent.clone())
}

/// The session works in `folder` now.
pub fn works_in(session: &Here, folder: &Here) {
    if let Some(ear) = ears().get_mut(&**session).filter(|_| !folder.is_empty()) {
        ear.folder = PathBuf::from(&**folder);
    }
}

/// Where it works, as far as anybody has said.
pub fn folder_of(session: &str) -> Option<PathBuf> {
    ears().get(session).map(|ear| ear.folder.clone()).filter(|folder| folder.is_absolute())
}

/// A number for a message.
pub fn number() -> u64 {
    NEXT.fetch_add(1, Ordering::Relaxed)
}

/// Text as the agent gets it: no control characters but the line's end, at most
/// `MAX_TEXT` characters.
pub fn clean(text: &str) -> String {
    let text = text.replace("\r\n", "\n").replace(['\r', '\t'], " ");
    text.chars().filter(|c| !c.is_control() || *c == '\n').take(MAX_TEXT).collect::<String>().trim().to_string()
}

/// Whether a turn runs there whose hooks take a word.
pub fn listens(session: &str) -> bool {
    ears().get(session).is_some_and(|ear| ear.busy && ear.hears)
}

/// Leaves a message for the session, with the words for what goes `along`. Errors are codes the island turns into words.
pub fn tell(session: &str, text: &str, along: &str) -> Result<Note, &'static str> {
    leave(session, text, along, |ear| &mut ear.notes)
}

/// The same for when its turn is over: until then it does what it was asked, and hears nothing of this.
pub fn tell_after(session: &str, text: &str, along: &str) -> Result<Note, &'static str> {
    leave(session, text, along, |ear| &mut ear.after)
}

fn leave(
    session: &str,
    text: &str,
    along: &str,
    line: fn(&mut Ear) -> &mut VecDeque<Note>,
) -> Result<Note, &'static str> {
    let text = clean(text);
    if text.is_empty() && along.is_empty() {
        return Err("empty");
    }
    let mut ears = ears();
    let ear = ears.get_mut(session).filter(|ear| ear.busy && ear.hears).ok_or("not_listening")?;
    let note = Note { id: number(), text, along: along.into() };
    let long = |note: &Note| note.text.chars().count() + note.along.chars().count();
    let waits = ear.notes.iter().chain(&ear.after);
    if ear.notes.len() + ear.after.len() >= MAX_NOTES || waits.map(long).sum::<usize>() + long(&note) > MAX_WAITING {
        return Err("too_many");
    }
    line(ear).push_back(note.clone());
    Ok(note)
}

/// Takes a message back; false when it is on its way already.
pub fn untell(session: &str, id: u64) -> bool {
    let mut ears = ears();
    let Some(ear) = ears.get_mut(session) else { return false };
    let before = ear.notes.len() + ear.after.len();
    ear.notes.retain(|note| note.id != id);
    ear.after.retain(|note| note.id != id);
    ear.notes.len() + ear.after.len() < before
}

/// Has the session stop at its next event, and returns the messages it won't get to
/// any more. None when no turn is running, or its hooks take no word.
pub fn stop(session: &str) -> Option<Vec<Note>> {
    let mut ears = ears();
    let ear = ears.get_mut(session).filter(|ear| ear.busy && ear.hears)?;
    ear.stop = Halt::Wanted;
    Some(ear.notes.drain(..).chain(ear.after.drain(..)).collect())
}

/// The sessions a turn is running in, as far as their events say.
pub fn busy() -> Vec<String> {
    ears().iter().filter(|(_, ear)| ear.busy).map(|(session, _)| session.clone()).collect()
}

/// What to say on an event whose sender waits.
#[derive(Debug, PartialEq, Eq)]
pub enum Word {
    Nothing,
    /// End the turn.
    Stop,
    /// Pass these on.
    Notes(Vec<Note>),
}

/// The word for an event of `session`. `inner`: it comes from a subagent, which is
/// stopped but never handed a message meant for the session.
pub fn word(session: &str, event: &str, inner: bool) -> Word {
    let mut ears = ears();
    let Some(ear) = ears.get_mut(session) else { return Word::Nothing };
    if matches!(ear.stop, Halt::Wanted | Halt::Said) {
        return if event == "Stop" { Word::Nothing } else { Word::Stop };
    }
    if event == "PreToolUse" || inner {
        return Word::Nothing;
    }
    let mut notes: Vec<Note> = ear.notes.drain(..).collect();
    if event == "Stop" {
        notes.extend(ear.after.drain(..));
    }
    if notes.is_empty() {
        Word::Nothing
    } else {
        Word::Notes(notes)
    }
}

/// The agent's turn is over, by the word it was just given.
pub fn stopped(session: &str) {
    if let Some(ear) = ears().get_mut(session) {
        (ear.busy, ear.stop) = (false, Halt::Ended);
    }
}

/// The agent was told to end its turn itself.
pub fn told_to_stop(session: &str) {
    if let Some(ear) = ears().get_mut(session) {
        ear.stop = Halt::Said;
    }
}

/// Whether the turn that just ended did so because its agent was told to.
pub fn gave_in(session: &str) -> bool {
    ears().get(session).is_some_and(|ear| ear.stop == Halt::Done)
}

/// The turn goes on after all, with what it was told as it ended.
pub fn goes_on(session: &str) {
    if let Some(ear) = ears().get_mut(session) {
        ear.busy = true;
    }
}

/// The messages never got there: they are first in line again.
pub fn put_back(session: &str, notes: Vec<Note>) {
    if let Some(ear) = ears().get_mut(session) {
        for note in notes.into_iter().rev() {
            ear.notes.push_front(note);
        }
    }
}

// ── In each agent's way ───────────────────────────────────────────────────────

/// Whether the word on `event` ends the agent's turn; `agent` is "" for Claude Code.
/// Codex and Qwen Code read why a call was refused and go on, and so do Codex and
/// Copilot after one. Nobody's turn ends with a call that failed.
pub fn ends(agent: &str, event: &str) -> bool {
    let stops = crate::agents::stops(agent);
    match event {
        // Antigravity is told before the next question to its model, not after a call.
        "PostToolUse" | "PreModelRequest" => stops.after,
        "PostToolUseFailure" => false,
        _ => stops.before,
    }
}

/// Why the turn ends, for the user to read where the agent shows it, and for the
/// history. An agent that has to end its turn itself is told to.
const STOPPED: Both = both("Stopped from the island.", "Adadan durduruldu.");
const STOP_NOW: Both = both(
    "The user stopped you from Nobi. End your turn now, without calling another tool, and wait for them.",
    "Kullanıcı seni Nobi'den durdurdu. Başka araç çağırmadan turunu şimdi bitir ve onu bekle.",
);

/// What `agent` is told when it is stopped on `event`.
pub fn stop_reason(agent: &str, event: &str) -> &'static str {
    told(if ends(agent, event) { STOPPED } else { STOP_NOW })
}

/// Nobi's plugins for these, and Antigravity's hook, hand a message over as what the user typed.
const TYPED: [&str; 8] = ["OpenCode", "Kilo", "MiMo", "Pi", "Oh My Pi", "DeepSeek Harness", "Amp", "Antigravity"];

/// The messages as the agent reads them. At the end of a turn most agents take
/// them for what the user typed, and need no more than the text; Claude Code and
/// anything read beside a call's result have to be told whose words these are.
pub fn phrase(notes: &[Note], event: &str, agent: &str) -> String {
    let text = notes.iter().map(|note| with(&note.text, &note.along)).collect::<Vec<_>>().join("\n\n");
    if TYPED.contains(&agent) || (event == "Stop" && !agent.is_empty()) {
        return text;
    }
    say!(
        "The user sent you this message through Nobi, the app they watch this session with. It is theirs, the same as if they had typed it here:\n\n{text}",
        "Kullanıcı sana bu mesajı, oturumu izlediği uygulama olan Nobi üzerinden gönderdi. Buraya kendisi yazmış gibi, onun sözüdür:\n\n{text}",
        text = text
    )
}

/// The line the history keeps for a call that was refused because of a stop.
pub fn stop_note() -> &'static str {
    told(STOPPED)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn heard(session: &str, event: &str, hears: bool) -> Vec<Note> {
        super::heard(session, "Qwen", event, hears)
    }

    fn tell(session: &str, text: &str) -> Result<Note, &'static str> {
        super::tell(session, text, "")
    }

    fn tell_after(session: &str, text: &str) -> Result<Note, &'static str> {
        super::tell_after(session, text, "")
    }

    fn note(id: u64, text: &str) -> Note {
        Note { id, text: text.into(), along: String::new() }
    }

    fn texts(word: Word) -> Vec<String> {
        match word {
            Word::Notes(notes) => notes.into_iter().map(|note| note.text).collect(),
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn a_message_waits_for_the_next_result_or_the_end_of_the_turn() {
        let s = "tell-1";
        assert_eq!(tell(s, "hi"), Err("not_listening"), "a session nobody heard of");
        heard(s, "SessionStart", false);
        assert_eq!(tell(s, "hi"), Err("not_listening"), "nothing runs");
        heard(s, "UserPromptSubmit", false);
        assert_eq!(tell(s, "hi"), Err("not_listening"), "its hooks take no word");
        heard(s, "PreToolUse", true);
        assert!(listens(s) && agent_of(s).as_deref() == Some("Qwen"));
        assert_eq!(word(s, "PostToolUse", false), Word::Nothing);

        let first = tell(s, "  Use pnpm.\r\nNot npm.\u{7}  ").unwrap();
        assert_eq!(first.text, "Use pnpm.\nNot npm.");
        // Before a call it would arrive no sooner than after it; a subagent isn't
        // the one it was written to.
        assert_eq!(word(s, "PreToolUse", false), Word::Nothing);
        assert_eq!(word(s, "PostToolUse", true), Word::Nothing);
        assert_eq!(texts(word(s, "PostToolUse", false)), ["Use pnpm.\nNot npm."]);
        assert_eq!(word(s, "PostToolUse", false), Word::Nothing, "once");

        let a = tell(s, "a").unwrap();
        tell(s, "b").unwrap();
        assert_eq!(tell(s, "c"), Err("too_many"));
        assert_eq!(tell(s, " \n "), Err("empty"));
        assert!(untell(s, a.id) && !untell(s, a.id));
        let Word::Notes(notes) = word(s, "Stop", false) else { panic!() };
        // The relay was gone: it is the next one's again, and first in line.
        put_back(s, notes);
        tell(s, "c").unwrap();
        assert_eq!(texts(word(s, "PostToolUseFailure", false)), ["b", "c"]);

        // The turn ends: what is written now has nobody to read it.
        heard(s, "Stop", true);
        assert_eq!(tell(s, "late"), Err("not_listening"));
        goes_on(s);
        assert!(listens(s));
        tell(s, "unread").unwrap();
        assert_eq!(heard(s, "SessionEnd", false).len(), 1, "said to be unread");
        assert!(!listens(s));
        assert!(tell("", "x").is_err() && heard("", "UserPromptSubmit", true).is_empty());
    }

    #[test]
    fn a_message_for_the_end_of_the_turn_is_read_then_and_no_sooner() {
        let s = "tell-after-1";
        assert_eq!(tell_after(s, "hi"), Err("not_listening"));
        heard(s, "PreToolUse", true);
        let last = tell_after(s, " Then run the tests.\u{7} ").unwrap();
        assert_eq!(last.text, "Then run the tests.");
        for event in ["PostToolUse", "PostToolUseFailure", "PreToolUse"] {
            assert_eq!(word(s, event, false), Word::Nothing, "{event}: its turn goes on");
        }
        // What is for the next step doesn't wait for it, and both together are two.
        tell(s, "Use pnpm.").unwrap();
        assert_eq!((tell(s, "c"), tell_after(s, "c")), (Err("too_many"), Err("too_many")));
        assert_eq!(texts(word(s, "PostToolUse", false)), ["Use pnpm."]);
        tell(s, "And this.").unwrap();
        assert_eq!(word(s, "Stop", true), Word::Nothing, "a helper's turn is not the session's");
        let Word::Notes(notes) = word(s, "Stop", false) else { panic!() };
        assert_eq!(
            notes.iter().map(|note| note.text.as_str()).collect::<Vec<_>>(),
            ["And this.", "Then run the tests."]
        );
        assert_eq!(word(s, "Stop", false), Word::Nothing, "once");
        // Nobody was there to take it: that turn is over, and it is as good as any other now.
        put_back(s, notes);
        assert_eq!(texts(word(s, "PostToolUse", false)), ["And this.", "Then run the tests."]);

        // Taken back; given up with a stop; unread as the session ends.
        let note = tell_after(s, "a").unwrap();
        assert!(untell(s, note.id) && !untell(s, note.id) && word(s, "Stop", false) == Word::Nothing);
        let both = vec![tell_after(s, "b").unwrap(), tell(s, "c").unwrap()];
        assert_eq!(stop(s), Some(both.into_iter().rev().collect()));
        heard(s, "UserPromptSubmit", true);
        tell_after(s, "d").unwrap();
        assert_eq!(heard(s, "SessionEnd", false).len(), 1, "said to be unread");
    }

    #[test]
    fn what_goes_along_is_named_to_the_agent_and_not_on_the_page() {
        let s = "tell-along";
        heard(s, "PreToolUse", true);
        assert_eq!(folder_of(s), None);
        works_in(&s.into(), &(if cfg!(windows) { "C:\\shop" } else { "/home/u/shop" }).into());
        works_in(&s.into(), &"".into());
        assert!(folder_of(s).is_some_and(|folder| folder.ends_with("shop")), "its last word on that holds");
        let first = super::tell(s, "Like this", "\"/p/shot.png\"").unwrap();
        assert!(super::tell(s, " ", "\"/p/b.png\"").is_ok(), "a picture needs no word");
        assert_eq!(super::tell(s, "", ""), Err("empty"));
        assert_eq!(
            serde_json::to_value(&first).unwrap(),
            serde_json::json!({ "id": first.id, "text": "Like this" }),
            "the page hears no path"
        );
        let Word::Notes(notes) = word(s, "Stop", false) else { panic!() };
        assert_eq!(phrase(&notes, "Stop", "Codex"), "Like this \"/p/shot.png\"\n\n\"/p/b.png\"");
        // With their words they stay below what a hook may say.
        let (long, path) = ("x".repeat(MAX_TEXT), "p".repeat(400));
        assert!(super::tell(s, &long, &path).is_ok() && super::tell(s, &long, &path).is_ok());
        let Word::Notes(two) = word(s, "Stop", false) else { panic!() };
        assert!(phrase(&two, "Stop", "").chars().count() < 9_500);
        assert!(super::tell(s, &long, &"p".repeat(4_000)).is_ok());
        assert_eq!(super::tell(s, &long, &path), Err("too_many"));
        heard(s, "SessionEnd", false);
    }

    #[test]
    fn a_session_s_own_word_that_it_works_is_as_good_as_an_event() {
        let (new, deaf) = ("tell-works-1", "tell-works-2");
        at_work(new);
        assert!(tell(new, "hi").is_ok(), "Nobi was started in the middle of its turn");
        rests(new);
        assert_eq!(tell(new, "hi"), Err("not_listening"), "Escape: nothing runs that would read it");
        // One whose hooks were heard, and take no word, doesn't begin to for that.
        heard(deaf, "Stop", false);
        at_work(deaf);
        assert_eq!(tell(deaf, "hi"), Err("not_listening"));
    }

    #[test]
    fn a_stop_holds_until_the_turn_is_over() {
        let s = "tell-2";
        heard(s, "UserPromptSubmit", false);
        assert_eq!(stop(s), None, "nothing would come of it");
        heard(s, "PreToolUse", true);
        let note = tell(s, "and then?").unwrap();
        assert_eq!(stop(s), Some(vec![note]), "it won't get to that any more");
        assert!(busy().contains(&s.to_string()));
        for event in ["PostToolUse", "PostToolUseFailure", "PreToolUse"] {
            assert_eq!(word(s, event, false), Word::Stop, "{event}");
        }
        assert_eq!(word(s, "PreToolUse", true), Word::Stop, "a subagent too");
        assert_eq!(word(s, "Stop", false), Word::Nothing, "it ends anyway: nothing keeps it going");
        stopped(s);
        assert!(!listens(s) && !busy().contains(&s.to_string()));
        for event in ["PostToolUseFailure", "PostToolUse"] {
            heard(s, event, true);
            assert!(!listens(s), "{event}: what came of the call that was cut short");
        }
        heard(s, "PreToolUse", true);
        assert!(listens(s) && word(s, "PostToolUse", false) == Word::Nothing, "another turn");

        // It ended by itself, or something new was asked: the stop is over.
        for event in ["Stop", "StopFailure", "UserPromptSubmit"] {
            heard(s, "PreToolUse", true);
            assert!(stop(s).is_some());
            heard(s, event, false);
            heard(s, "PreToolUse", true);
            assert_eq!(word(s, "PreToolUse", false), Word::Nothing, "{event}");
        }
        heard(s, "SessionEnd", false);
    }

    #[test]
    fn who_can_t_be_ended_is_told_to_end_it() {
        let ends_on = |event: &str| -> Vec<&str> {
            ["", "Codex", "Qwen", "Gemini", "Copilot", "OpenCode"]
                .into_iter()
                .filter(|agent| ends(agent, event))
                .collect()
        };
        assert_eq!(ends_on("PostToolUse"), ["", "Qwen", "Gemini", "OpenCode"]);
        assert_eq!(ends_on("PreToolUse"), ["", "Gemini", "Copilot", "OpenCode"]);
        assert!(ends_on("PostToolUseFailure").is_empty());
        for (agent, event) in
            [("Codex", "PostToolUse"), ("Copilot", "PostToolUse"), ("Qwen", "PreToolUse"), ("", "PostToolUseFailure")]
        {
            assert_ne!(stop_reason(agent, event), stop_note(), "{agent} {event}");
        }
        assert_eq!(stop_reason("Qwen", "PostToolUse"), stop_note(), "that ends it, and the user reads why");

        let s = "tell-3";
        heard(s, "PreToolUse", true);
        stop(s);
        heard(s, "Stop", true);
        assert!(!gave_in(s), "it was done before it was told");
        heard(s, "PreToolUse", true);
        stop(s);
        told_to_stop(s);
        assert_eq!(word(s, "PreToolUse", false), Word::Stop, "until it does");
        heard(s, "Stop", true);
        assert!(gave_in(s) && word(s, "Stop", false) == Word::Nothing);
        heard(s, "UserPromptSubmit", false);
        assert!(!gave_in(s));
        heard(s, "SessionEnd", false);
    }

    #[test]
    fn an_agent_is_told_whose_words_they_are() {
        let notes = [note(1, "Use pnpm."), note(2, "And test it.")];
        // At the end of a turn the others take it for the user's next prompt.
        for agent in ["Codex", "Qwen", "Gemini", "Copilot", "OpenCode"] {
            assert_eq!(phrase(&notes, "Stop", agent), "Use pnpm.\n\nAnd test it.", "{agent}");
        }
        assert_eq!(phrase(&notes, "PostToolUse", "OpenCode"), "Use pnpm.\n\nAnd test it.");
        for (event, agent) in [("Stop", ""), ("PostToolUse", ""), ("PostToolUse", "Codex")] {
            let said = phrase(&notes, event, agent);
            assert!(said.contains("Nobi") && said.ends_with("Use pnpm.\n\nAnd test it."), "{said}");
        }
        // Whatever the language, it stays below what a hook may say.
        let long = [note(3, &"x".repeat(MAX_TEXT)), note(4, &"x".repeat(MAX_TEXT))];
        assert!(phrase(&long, "Stop", "").chars().count() < 9_500);
        assert_eq!(clean(&"é".repeat(MAX_TEXT + 5)).chars().count(), MAX_TEXT);
    }

    #[test]
    fn another_machine_s_sessions_push_out_none_from_here() {
        let ear = || Ear {
            agent: String::new(),
            folder: PathBuf::new(),
            busy: true,
            hears: true,
            notes: VecDeque::new(),
            after: VecDeque::new(),
            stop: Halt::Wanted,
            heard: Instant::now(),
        };
        let mut ears = HashMap::from([("s-1".to_string(), ear())]);
        for n in 0..2 * MOST {
            let session = format!("ssh://prod#{n}");
            makes_room(&mut ears, &session);
            ears.insert(session, ear());
        }
        assert!(ears.contains_key("s-1") && ears.len() == 1 + MOST, "{}", ears.len());
    }
}
