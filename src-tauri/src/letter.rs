//! A long run has ended while its user was at something else: at the next pause the mascot comes over with a letter.
//! Its seal says how sure the result is; a press on it opens the bubble with what the agent said and the way there.
//! Several runs that end one after the other come as one letter, and what somebody has looked at meanwhile, or has
//! heard of in some other way, isn't in it any more.
//!
//! What stands in it is the island's to know (`src/island/letters.ts`), when it comes is decided here, and the page
//! draws it in the mascot's hand (`src/buddy/main.ts`, `src/baykus/envelope.ts`). In memory only.

use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};

use serde::Deserialize;
use tauri::{AppHandle, Emitter};

use crate::buddy::LABEL;
use crate::moment::{self, Lookout};
use crate::nudge::{self, Reason};
use crate::{audit, hands, island, its_window, knock, log, presence, quiet, talk};

/// What a seal can say, as `src/core/letter.ts` has it, the most pressing first.
pub const SEALS: [&str; 6] = ["failed", "asks", "untested", "partly", "verified", "said"];

/// What the island has for its user.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
pub struct Letter {
    seal: String,
    /// The sessions it is about.
    sessions: Vec<String>,
    /// When the last of them ended (ms since 1970).
    since: i64,
    /// What stands in it, for the bubble (`src/talk/letter.ts`).
    about: String,
}

#[derive(Default)]
struct Book {
    letter: Option<Letter>,
    /// It has it in its hand.
    brought: bool,
    /// When it has come with one last.
    last: Option<i64>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Step {
    /// There is none, it is in its hand already, or its user doesn't want any.
    Nothing,
    /// Not now: look again in a moment.
    Later,
    Brings,
}

/// So long after a run has ended nobody comes with it: the notice says it first, what came of it is still being looked
/// at, and where it asks something the mascot may go to its window instead (`knock.rs`). And so long between two
/// letters: whatever ends in between comes with the next (ms).
const GRACE: i64 = 20_000;
const BETWEEN: i64 = 10 * 60_000;

impl Book {
    /// `stays`: its user wants none. `is_moment` takes a while to find out, and is asked last.
    fn next(&self, at: i64, stays: bool, is_moment: impl FnOnce(&Letter) -> bool) -> Step {
        let Some(letter) = self.letter.as_ref().filter(|_| !self.brought && !stays) else { return Step::Nothing };
        // A clock that was put back doesn't keep it waiting for that day.
        let is_early = (0..GRACE).contains(&(at - letter.since))
            || self.last.is_some_and(|last| (0..BETWEEN).contains(&(at - last)));
        if is_early || !is_moment(letter) {
            Step::Later
        } else {
            Step::Brings
        }
    }

    /// The island has another one, or none any more. Answers with the seal that is in its hand from now on, if that
    /// is another.
    fn hears(&mut self, letter: Option<Letter>) -> Option<Option<String>> {
        let seal = |letter: &Option<Letter>| letter.as_ref().map(|letter| letter.seal.clone());
        let was = seal(&self.letter);
        self.letter = letter;
        let is = seal(&self.letter);
        if !self.brought || was == is {
            return None;
        }
        self.brought = is.is_some();
        Some(is)
    }
}

static BOOK: LazyLock<Mutex<Book>> = LazyLock::new(Mutex::default);

fn book() -> MutexGuard<'static, Book> {
    BOOK.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The island: what there is to bring now, or nothing any more.
#[tauri::command(async)]
pub fn letter_has(app: AppHandle, letter: Option<Letter>) {
    let is_one = |it: &Letter| SEALS.contains(&it.seal.as_str()) && it.about.len() <= 16_000 && it.sessions.len() <= 64;
    let hears = book().hears(letter.filter(is_one));
    if let Some(seal) = hears {
        let _ = app.emit_to(LABEL, "buddy-letter", seal);
    }
    look_soon(&app);
}

/// The mascot's page has come up anew: it has in its hand what it had.
pub fn again(app: &AppHandle) {
    let seal = book().letter.as_ref().map(|letter| letter.seal.clone());
    if let (Some(seal), true) = (seal, book().brought) {
        let _ = app.emit_to(LABEL, "buddy-letter", seal);
    }
}

/// Twice a minute (`presence::tick`): there may have been no moment for it yet.
pub fn tick(app: &AppHandle) {
    let waits = {
        let book = book();
        book.letter.is_some() && !book.brought
    };
    if waits {
        LOOKOUT.once(app, "mascot-letter", look);
    }
}

static LOOKOUT: Lookout = Lookout::new();

fn look_soon(app: &AppHandle) {
    LOOKOUT.soon(app, "mascot-letter", look);
}

/// Nobody is there to be brought anything, or somebody types. A system that doesn't say is taken at its word.
fn is_no_time() -> bool {
    moment::hands().unwrap_or(false) || hands::idle().is_some_and(|idle| idle > nudge::GONE)
}

/// Whether there is something to look for yet.
fn look(app: &AppHandle) -> bool {
    let s = crate::current(app);
    let stays = !nudge::is_wanted(&s, Reason::Back, 0);
    // All of it is before its user's eyes.
    let is_seen = |letter: &Letter| {
        letter.sessions.iter().all(|session| its_window::of(session).is_some_and(|window| window.is_front))
    };
    // The book is closed while that is being found out.
    let (letter, brought, last) = {
        let book = book();
        (book.letter.clone(), book.brought, book.last)
    };
    let now = audit::now_ms() as i64;
    let step = Book { letter: letter.clone(), brought, last }.next(now, stays, |letter| {
        !(moment::is_busy() || knock::is_out() || presence::is_asked() || is_no_time())
            && quiet::reason(&s).is_none()
            && !is_seen(letter)
    });
    match step {
        Step::Nothing => return false,
        Step::Later => return true,
        Step::Brings => {}
    }
    let Some(letter) = letter else { return false };
    {
        let mut book = book();
        // The island may have another one by now: then that one is looked at.
        if book.letter.as_ref() != Some(&letter) {
            return true;
        }
        (book.brought, book.last) = (true, Some(now));
    }
    // Whoever asks something in it has been spoken of: it doesn't go to their window as well.
    knock::spares(&letter.sessions);
    log::line(format!("the mascot brings a letter: {}", letter.seal));
    let _ = app.emit_to(LABEL, "buddy-letter", letter.seal);
    false
}

/// The mascot has gone to a window for this session: that says it.
pub fn is_told(app: &AppHandle, session: &str) {
    let _ = app.emit_to(island::WINDOW_LABEL, "letter-read", [session]);
}

/// A press on the mascot with a letter in its hand: it opens. False when it has none.
#[tauri::command(async)]
pub fn buddy_letter(app: AppHandle) -> bool {
    let letter = {
        let mut book = book();
        if !std::mem::take(&mut book.brought) {
            return false;
        }
        book.letter.take()
    };
    let Some(letter) = letter else { return false };
    let _ = app.emit_to(LABEL, "buddy-letter", None::<String>);
    let _ = app.emit_to(island::WINDOW_LABEL, "letter-read", letter.sessions);
    let wish = talk::Wish { how: "letter".into(), text: letter.about, by_island: Some(false), ..talk::Wish::default() };
    talk::open(&app, wish);
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_800_000_000_000;

    fn letter(seal: &str, ago: i64) -> Letter {
        Letter { seal: seal.into(), sessions: vec!["shop".into()], since: NOW - ago, about: "{}".into() }
    }

    fn has(letter: Letter) -> Book {
        Book { letter: Some(letter), ..Book::default() }
    }

    #[test]
    fn it_comes_in_a_moment_for_it_and_not_before_the_notice_has_been_heard() {
        let book = has(letter("verified", 30_000));
        assert_eq!(book.next(NOW, false, |_| true), Step::Brings);
        assert_eq!(book.next(NOW, false, |_| false), Step::Later, "somebody types, or is in a call");
        assert_eq!(
            has(letter("verified", 5_000)).next(NOW, false, |_| true),
            Step::Later,
            "the notice stands there yet"
        );
        assert_eq!(Book::default().next(NOW, false, |_| true), Step::Nothing);
    }

    #[test]
    fn who_wants_none_gets_none_and_nobody_is_even_asked() {
        let never = |_: &Letter| -> bool { panic!("somebody is asked about a call for nothing") };
        assert_eq!(has(letter("failed", 30_000)).next(NOW, true, never), Step::Nothing);
        assert_eq!(has(letter("failed", 1_000)).next(NOW, false, never), Step::Later);
    }

    #[test]
    fn it_has_one_letter_at_a_time_and_rests_between_two() {
        let mut book = has(letter("verified", 30_000));
        (book.brought, book.last) = (true, Some(NOW));
        assert_eq!(book.next(NOW + 60_000, false, |_| true), Step::Nothing, "it is in its hand");
        // Another run ends, and comes into the letter that is in its hand.
        assert_eq!(book.hears(Some(letter("failed", 0))), Some(Some("failed".into())), "its seal is another one");
        assert_eq!(book.hears(Some(letter("failed", 0))), None, "the same seal needs no word");
        assert!(book.brought);
        // Somebody has looked at all of it on the island.
        assert_eq!(book.hears(None), Some(None));
        assert!(!book.brought, "its hand is empty");
        assert_eq!(book.hears(Some(letter("partly", 30_000))), None, "the next one has to be brought first");
        assert_eq!(book.next(NOW + 60_000, false, |_| true), Step::Later, "a minute after the last one");
        assert_eq!(book.next(NOW + BETWEEN, false, |_| true), Step::Brings);
        assert_eq!(book.next(NOW - 3_600_000, false, |_| true), Step::Brings, "a clock that was put back");
    }
}
