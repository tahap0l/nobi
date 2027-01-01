//! How much one machine may be: whoever owns it can send as fast as the line goes.
//!
//! Scoring a request takes this computer's time, a card the user's, a line in the history its place. So each machine has
//! a share of all of them, and whoever takes more waits. One that wants more for a whole minute is let go of until the
//! user says otherwise: nobody works like that.
//!
//! Times come in from outside, so that none has to pass in a test.

use std::collections::HashMap;
use std::time::{Duration, Instant};

/// Scoring, in seconds of it a second; the first of it all at once.
const SCORING: (f64, f64) = (0.3, 2.0);
/// Lines in the history: twenty a minute, which several agents at once don't reach, and so many at once.
const HISTORY: (f64, f64) = (20.0 / 60.0, 200.0);
/// Notices, a minute.
const NOTICES: (f64, f64) = (6.0 / 60.0, 6.0);
/// Above its share for so long, and it is let go of.
const TOO_LONG: Duration = Duration::from_secs(60);

/// Sessions at once. One that hasn't been heard for so long makes place for another.
const MOST_SESSIONS: usize = 32;
const ASLEEP: Duration = Duration::from_secs(30 * 60);

/// Cards of one machine, and of all of them: those of this computer always have a place.
pub const MOST_CARDS: usize = 3;
pub const MOST_CARDS_OF_ALL: usize = 4;

/// So much of something a second, and so much of it saved up at the most.
struct Share {
    rate: f64,
    most: f64,
    left: f64,
    at: Instant,
}

impl Share {
    fn new((rate, most): (f64, f64), now: Instant) -> Self {
        Self { rate, most, left: most, at: now }
    }

    fn left(&mut self, now: Instant) -> f64 {
        let passed = now.saturating_duration_since(self.at).as_secs_f64();
        self.at = self.at.max(now);
        self.left = (self.left + passed * self.rate).min(self.most);
        self.left
    }

    /// Takes one, if there is one left.
    fn one(&mut self, now: Instant) -> bool {
        let there = self.left(now) >= 1.0;
        if there {
            self.left -= 1.0;
        }
        there
    }
}

/// What came of a session's event.
#[derive(Debug, PartialEq)]
pub enum Place {
    /// It has one.
    Has,
    /// It has one now that was another's: that one is over for the island.
    Instead(String),
    /// There is none. Nobody hears of it, and its agent goes on by itself.
    None,
}

/// One machine's.
pub struct Flood {
    scoring: Share,
    history: Share,
    notices: Share,
    /// Since when it has wanted more than it has.
    over: Option<Instant>,
    sessions: HashMap<String, Instant>,
}

impl Flood {
    pub fn new(now: Instant) -> Self {
        Self {
            scoring: Share::new(SCORING, now),
            history: Share::new(HISTORY, now),
            notices: Share::new(NOTICES, now),
            over: None,
            sessions: HashMap::new(),
        }
    }

    /// An event of its took so long here. How long to wait before the next is read.
    pub fn worked(&mut self, took: Duration, now: Instant) -> Duration {
        let left = self.scoring.left(now) - took.as_secs_f64();
        self.scoring.left = left;
        self.note(now);
        if left < 0.0 {
            Duration::from_secs_f64(-left / self.scoring.rate)
        } else {
            Duration::ZERO
        }
    }

    /// Whether a line of its goes into the history. Without one the request isn't taken, either: nothing is decided here
    /// that nobody could look up.
    pub fn may_be_kept(&mut self, now: Instant) -> bool {
        let may = self.history.one(now);
        self.note(now);
        may
    }

    /// Whether the user is told of something there that they haven't asked to be told of.
    pub fn may_tell(&mut self, now: Instant) -> bool {
        self.notices.one(now)
    }

    /// Whoever has used up a share has too much from then on, until there is a little of it again: one that takes
    /// every bit as it comes back never gets there.
    fn note(&mut self, now: Instant) {
        let (scoring, history) = (self.scoring.left(now), self.history.left(now));
        if scoring < 0.0 || history < 1.0 {
            self.over.get_or_insert(now);
        } else if scoring >= SCORING.1 / 10.0 && history >= HISTORY.1 / 10.0 {
            self.over = None;
        }
    }

    /// It has wanted more than its share for too long.
    pub fn is_too_much(&self, now: Instant) -> bool {
        self.over.is_some_and(|since| now.saturating_duration_since(since) >= TOO_LONG)
    }

    /// The session `id` was heard from.
    pub fn heard(&mut self, id: &str, now: Instant) -> Place {
        if let Some(at) = self.sessions.get_mut(id) {
            *at = now;
            return Place::Has;
        }
        let mut place = Place::Has;
        if self.sessions.len() >= MOST_SESSIONS {
            let Some((oldest, at)) = self.sessions.iter().min_by_key(|(_, at)| **at) else { return Place::None };
            if now.saturating_duration_since(*at) < ASLEEP {
                return Place::None;
            }
            let oldest = oldest.clone();
            self.sessions.remove(&oldest);
            place = Place::Instead(oldest);
        }
        self.sessions.insert(id.to_string(), now);
        place
    }

    /// The session has ended.
    pub fn left(&mut self, id: &str) {
        self.sessions.remove(id);
    }

    /// All there are: with the line they are over for the island.
    pub fn sessions(&self) -> impl Iterator<Item = &str> {
        self.sessions.keys().map(String::as_str)
    }
}

/// Whether a card of a machine's that has `of_it` comes up, while all machines together have `of_all`.
pub fn has_room(of_it: usize, of_all: usize) -> bool {
    of_it < MOST_CARDS && of_all < MOST_CARDS_OF_ALL
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECOND: Duration = Duration::from_secs(1);

    #[test]
    fn work_like_anybody_s_never_waits() {
        let start = Instant::now();
        let mut flood = Flood::new(start);
        // A busy day: five calls a second for an hour, each scored in two milliseconds.
        for n in 0..18_000u32 {
            let now = start + SECOND * n / 5;
            assert_eq!(flood.worked(Duration::from_millis(2), now), Duration::ZERO);
            assert!(!flood.is_too_much(now));
        }
        // One request that takes long doesn't, either.
        assert_eq!(flood.worked(SECOND, start + SECOND * 4_000), Duration::ZERO);
    }

    #[test]
    fn whoever_takes_more_than_its_share_waits_and_then_goes() {
        let start = Instant::now();
        let (mut flood, mut now, mut worked) = (Flood::new(start), start, Duration::ZERO);
        // As fast as it is let: each of its requests takes half a second to score.
        while !flood.is_too_much(now) {
            let took = SECOND / 2;
            (now, worked) = (now + took, worked + took);
            now += flood.worked(took, now);
            assert!(now < start + SECOND * 120, "it was never let go of");
        }
        let share = worked.as_secs_f64() / (now - start).as_secs_f64();
        assert!(share < 0.36, "{share} of this computer's time");
        // A burst that ends is forgotten.
        let mut flood = Flood::new(start);
        assert!(flood.worked(SECOND * 9, start) > SECOND * 20);
        flood.worked(Duration::ZERO, start + SECOND * 50);
        flood.worked(SECOND * 9, start + SECOND * 55);
        assert!(!flood.is_too_much(start + SECOND * 70));
    }

    #[test]
    fn the_history_and_the_notices_have_an_end() {
        let start = Instant::now();
        let mut flood = Flood::new(start);
        // A line a second, all the time: for a while, and then a third of them.
        let kept = (0..3_600).filter(|n| flood.may_be_kept(start + SECOND * *n)).count();
        assert!((1_399..=1_401).contains(&kept), "{kept} lines in an hour");
        assert!(flood.is_too_much(start + SECOND * 3_600));
        // Three agents that are allowed a command every twelve seconds are no flood.
        let mut flood = Flood::new(start);
        assert!((0..900)
            .all(|n| flood.may_be_kept(start + SECOND * (n * 4)) && !flood.is_too_much(start + SECOND * (n * 4))));
        let told = (0..600).filter(|n| flood.may_tell(start + SECOND * *n / 10)).count();
        assert!((6..=12).contains(&told), "{told} notices in a minute");
    }

    #[test]
    fn a_session_makes_place_only_once_it_is_silent() {
        let start = Instant::now();
        let mut flood = Flood::new(start);
        for n in 0..MOST_SESSIONS {
            assert_eq!(flood.heard(&format!("s{n}"), start + SECOND * n as u32), Place::Has);
        }
        assert_eq!(flood.heard("new", start + SECOND * 60), Place::None);
        assert_eq!(flood.heard("s0", start + SECOND * 60), Place::Has, "it is there already");
        // One ends, and there is a place.
        flood.left("s5");
        assert_eq!(flood.heard("new", start + SECOND * 61), Place::Has);
        // The one that was silent for longest goes for another.
        let later = start + SECOND + ASLEEP;
        assert_eq!(flood.heard("newer", later), Place::Instead("s1".into()));
        assert_eq!(flood.heard("newest", later), Place::None);
        assert_eq!(flood.sessions().count(), MOST_SESSIONS);
    }

    #[test]
    fn this_computer_always_has_a_place() {
        assert!(has_room(0, 0) && has_room(2, 3));
        assert!(!has_room(3, 3) && !has_room(0, 4));
    }
}
