//! How long somebody has been at the computer without a pause, for the mascot that gets tired with them: it says
//! nothing about it, it just looks it, and is fresh again when they come back from one.
//!
//! Only the time since anything was touched is asked for (hands.rs). Nothing of it is written down.

use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use tauri::{AppHandle, Emitter};

use crate::{hands, presence};

/// Away from it for so long is a pause (s), whether nothing was touched or the computer itself slept.
const PAUSE: i64 = 5 * 60;
/// The mascot hears of it in steps of so many minutes.
const STEP: i64 = 5;

#[derive(Default)]
struct Sitting {
    since: Option<i64>,
    looked: i64,
    told: i64,
}

impl Sitting {
    /// A look at `now` (s), when nothing was touched for `idle`: the minutes to tell, where that is news.
    fn look(&mut self, idle: Duration, now: i64) -> Option<i64> {
        let slept = self.looked > 0 && now - self.looked >= PAUSE;
        self.looked = now;
        if slept || idle.as_secs() as i64 >= PAUSE {
            self.since = None;
        } else {
            self.since.get_or_insert(now);
        }
        // A clock that was set back counts from there.
        let minutes = self.since.map_or(0, |since| (now - since).max(0) / 60 / STEP * STEP);
        (minutes != self.told).then(|| {
            self.told = minutes;
            minutes
        })
    }
}

/// Twice a minute (`presence::tick`). Where the system doesn't say who touches what, nobody gets tired.
pub fn tick(app: &AppHandle) {
    static SITTING: Mutex<Sitting> = Mutex::new(Sitting { since: None, looked: 0, told: 0 });
    let Some(idle) = hands::idle() else { return };
    let news = SITTING.lock().unwrap_or_else(PoisonError::into_inner).look(idle, presence::unix());
    if let Some(minutes) = news {
        let _ = app.emit("sits", minutes);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const AT: Duration = Duration::from_secs(2);

    /// A look twice a minute for so many minutes, and what was told.
    fn sits(it: &mut Sitting, now: &mut i64, minutes: i64, idle: Duration) -> Vec<i64> {
        (0..2 * minutes)
            .filter_map(|_| {
                *now += 30;
                it.look(idle, *now)
            })
            .collect()
    }

    #[test]
    fn it_counts_on_until_a_pause_worth_the_name() {
        let (mut it, mut now) = (Sitting::default(), 1_000_000);
        assert_eq!(sits(&mut it, &mut now, 21, AT), [5, 10, 15, 20]);
        // Four minutes with a cup of tea are none.
        assert_eq!(it.look(Duration::from_secs(240), now + 30), None);
        assert_eq!(it.look(Duration::from_secs(300), now + 60), Some(0));
        now += 60;
        assert_eq!(sits(&mut it, &mut now, 6, AT), [5]);
    }

    #[test]
    fn a_computer_that_slept_was_a_pause() {
        let (mut it, mut now) = (Sitting::default(), 1_000_000);
        sits(&mut it, &mut now, 90, AT);
        assert_eq!(it.told, 85);
        // Its lid was opened a moment ago: the first look finds a hand on it.
        assert_eq!(it.look(AT, now + 3600), Some(0));
    }
}
