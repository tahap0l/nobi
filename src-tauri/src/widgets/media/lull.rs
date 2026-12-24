//! The music stops by itself: in a while, or after this song. For whoever falls asleep to it.
//!
//! It is asked for on the music card and forgotten when Nobi quits. One thread waits, and only while
//! there is something to wait for. It goes by the clock on the wall, and looks at it at least twice a
//! minute: a computer that slept must not play an hour longer.

use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use super::{anybody, everybody, look, order, shown, Act, Media, Playing, MOMENT, TURN};

/// What the user has asked for, for the card.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Stops {
    /// 0: when this song is over.
    minutes: u32,
    /// When that is, in ms since 1970.
    #[serde(skip_serializing_if = "Option::is_none")]
    at: Option<u64>,
}

#[derive(Clone, Debug, PartialEq)]
enum Until {
    /// So many minutes from then on, which is at this time.
    Time(u32, u64),
    Song(Song),
}

/// The song after which it is to be quiet, as it was seen last.
#[derive(Clone, Debug, PartialEq)]
struct Song {
    source: String,
    name: (String, String),
    playing: bool,
    /// So much of it was left at `seen` (both in ms), where the player gives a length.
    left: Option<u64>,
    seen: u64,
}

#[derive(Debug, PartialEq)]
enum Step {
    /// Look at it again after so long.
    Wait(Until, Duration),
    Stop,
    /// The player is gone, and so is what was wished for.
    Over,
}

/// Stopped so long before its end: a moment later the next one would be heard.
const EARLY: u64 = 1_000;
/// Another song this close to the end of the last one came by itself.
const BY_ITSELF: u64 = 6_000;
/// The clock is looked at this often…
const LOOK: Duration = Duration::from_secs(25);
/// …and a song that plays this often: nobody tells when its bar was dragged.
const LOOK_AT_IT: Duration = Duration::from_secs(5);
/// Between two songs a player may be gone, or silent, for a moment: it is looked for this often…
const SOON: Duration = Duration::from_secs(1);
/// …for so long (in ms, and in looks).
const AWAY: u64 = 15_000;
const LOOKS: usize = 6;
/// The longest wait that can be asked for, in minutes.
const LONGEST: u32 = 12 * 60;

impl Song {
    fn of(p: &Media, now: u64) -> Song {
        let speed = p.rate.unwrap_or(1.0).max(0.1);
        let left = |(at, whole): (u64, u64)| (whole.saturating_sub(at) as f64 / speed) as u64;
        Song {
            source: p.source.clone(),
            name: (p.title.clone(), p.artist.clone()),
            playing: p.playing,
            left: p.position_ms.zip(p.duration_ms).map(left),
            seen: now,
        }
    }

    /// Whether it should be over by now, or nearly. Where a player gives no length, nobody can say.
    fn is_over(&self, now: u64) -> bool {
        self.playing && self.left.is_none_or(|left| left <= now.saturating_sub(self.seen) + BY_ITSELF)
    }
}

/// What is to be done about `song`, going by who is there `now`.
fn step(song: &Song, players: &[Media], now: u64) -> Step {
    let Some(player) = players.iter().find(|p| p.source == song.source) else {
        let waits = song.playing && now.saturating_sub(song.seen) < AWAY;
        return if waits { Step::Wait(Until::Song(song.clone()), SOON) } else { Step::Over };
    };
    let present = Song::of(player, now);
    if present.name != song.name && song.is_over(now) {
        return Step::Stop;
    }
    // The same one still, or another the user went on to: that one is meant now.
    let wait = match present.left {
        _ if !present.playing => LOOK,
        Some(left) if left <= EARLY + EARLY / 4 => return Step::Stop,
        Some(left) => Duration::from_millis(left - EARLY).min(LOOK_AT_IT),
        None => LOOK_AT_IT,
    };
    Step::Wait(Until::Song(present), wait)
}

// ── Waiting ──────────────────────────────────────────────────────────────────

struct Wish {
    until: Option<Until>,
    /// Another number after every change, so that one which comes while the thread looks is noticed.
    turn: u64,
    waited_for: bool,
}

static WISH: Mutex<Wish> = Mutex::new(Wish { until: None, turn: 0, waited_for: false });
static CHANGED: Condvar = Condvar::new();

fn wish() -> MutexGuard<'static, Wish> {
    WISH.lock().unwrap_or_else(PoisonError::into_inner)
}

fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// What is wished for, for the card.
pub fn stops() -> Option<Stops> {
    wish().until.as_ref().map(|until| match until {
        Until::Time(minutes, at) => Stops { minutes: *minutes, at: Some(*at) },
        Until::Song(_) => Stops { minutes: 0, at: None },
    })
}

/// Something about the players is another than it was.
pub fn nudge() {
    let mut wish = wish();
    if matches!(wish.until, Some(Until::Song(_))) {
        wish.turn += 1;
        CHANGED.notify_all();
    }
}

/// The music stops in so many `minutes`, after this song (0), or not at all. Answers how things stand then.
#[tauri::command]
pub async fn island_media_stop(app: AppHandle, minutes: Option<u32>) -> Option<Playing> {
    let others = crate::current(&app).island_media;
    if !anybody(others) {
        return None;
    }
    tauri::async_runtime::spawn_blocking(move || {
        let all = look(MOMENT, || everybody(others));
        let until = match minutes {
            None => None,
            Some(0) => {
                let room = super::room();
                room.meant(&all).map(|at| Until::Song(Song::of(&all[at], now())))
            }
            Some(minutes) => {
                let minutes = minutes.min(LONGEST);
                Some(Until::Time(minutes, now() + u64::from(minutes) * 60_000))
            }
        };
        {
            let mut wish = wish();
            wish.until = until;
            wish.turn += 1;
            CHANGED.notify_all();
            if wish.until.is_some() && !wish.waited_for {
                let app = app.clone();
                let waits = std::thread::Builder::new().name("nobi-lull".into()).spawn(move || wait(&app));
                wish.waited_for = waits.is_ok();
            }
        }
        shown(&all, None, false, others)
    })
    .await
    .ok()
    .flatten()
}

fn wait(app: &AppHandle) {
    loop {
        let (until, turn) = {
            let mut wish = wish();
            let Some(until) = wish.until.clone() else {
                wish.waited_for = false;
                return;
            };
            (until, wish.turn)
        };
        // Neither the players nor the clock are asked under the lock: the card waits for it.
        let others = crate::current(app).island_media;
        let step = match &until {
            _ if !anybody(others) => Step::Over,
            Until::Time(_, at) => match at.saturating_sub(now()) {
                0 => Step::Stop,
                left => Step::Wait(until.clone(), Duration::from_millis(left).min(LOOK)),
            },
            Until::Song(song) => step(song, &look(TURN, || everybody(others)), now()),
        };
        let mut wish = wish();
        if wish.turn != turn {
            continue;
        }
        match step {
            Step::Wait(until, so_long) => {
                wish.until = Some(until);
                drop(CHANGED.wait_timeout_while(wish, so_long, |wish| wish.turn == turn));
            }
            Step::Stop | Step::Over => {
                wish.until = None;
                drop(wish);
                if step == Step::Stop {
                    // What Nobi makes itself, to concentrate by, is on the island's page.
                    if matches!(until, Until::Time(..)) {
                        let _ = app.emit_to(crate::island::WINDOW_LABEL, "media-lulled", ());
                    }
                    silence(&until, others);
                }
                super::changed(app);
            }
        }
    }
}

/// After a while everybody is quiet, after a song the one that played it. The next song can have its
/// name already and take a moment to begin: nobody plays then, and it is looked at again.
fn silence(until: &Until, others: bool) {
    let meant = |p: &Media| p.playing && !matches!(until, Until::Song(song) if song.source != p.source);
    for _ in 0..LOOKS {
        let mut playing = look(TURN, || everybody(others));
        playing.retain(meant);
        for player in &playing {
            order(player, Act::Pause);
        }
        if !playing.is_empty() {
            return;
        }
        std::thread::sleep(SOON);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn plays(title: &str, at: u64, whole: u64) -> Media {
        Media {
            source: "a".into(),
            title: title.into(),
            playing: true,
            position_ms: Some(at),
            duration_ms: Some(whole),
            ..Media::default()
        }
    }

    /// How long it waits, and for which song.
    fn waits(step: Step) -> (String, u64) {
        match step {
            Step::Wait(Until::Song(song), so_long) => (song.name.0, so_long.as_millis() as u64),
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn it_stops_a_moment_before_the_song_is_over() {
        let song = Song::of(&plays("One", 10_000, 200_000), 0);
        let at = |place: u64, now: u64| step(&song, &[plays("One", place, 200_000)], now);
        assert_eq!(waits(at(20_000, 10_000)), ("One".into(), 5_000));
        assert_eq!(waits(at(196_000, 186_000)), ("One".into(), 3_000), "then only a second is left");
        assert_eq!(at(198_990, 188_990), Step::Stop, "nobody hears the next one begin");
        // The bar was dragged back meanwhile: the song goes on, and so does the waiting.
        assert_eq!(waits(at(50_000, 188_990)), ("One".into(), 5_000));
    }

    #[test]
    fn at_twice_the_speed_it_is_over_in_half_the_time() {
        let fast = Media { rate: Some(2.0), ..plays("One", 0, 60_000) };
        assert_eq!(Song::of(&fast, 0).left, Some(30_000));
    }

    #[test]
    fn a_song_that_was_skipped_hands_the_wish_on() {
        let song = Song::of(&plays("One", 10_000, 200_000), 0);
        let two = [plays("Two", 0, 180_000)];
        assert_eq!(waits(step(&song, &two, 60_000)), ("Two".into(), 5_000));
        // One that came by itself, seen a little late, or a little early where songs fade into each other.
        assert_eq!(step(&song, &two, 191_000), Step::Stop);
        assert_eq!(step(&song, &two, 185_000), Step::Stop);
    }

    #[test]
    fn a_pause_is_waited_out() {
        let still = Media { playing: false, ..plays("One", 199_500, 200_000) };
        let song = Song::of(&still, 0);
        assert_eq!(waits(step(&song, &[still], 500_000)), ("One".into(), 25_000));
        // Another one picked in the pause is no song that came by itself.
        assert_eq!(waits(step(&song, &[plays("Two", 0, 180_000)], 500_000)), ("Two".into(), 5_000));
    }

    #[test]
    fn a_station_that_gives_no_length_stops_when_it_says_another_title() {
        let on_air = |title: &str| Media { position_ms: None, duration_ms: None, ..plays(title, 0, 0) };
        let song = Song::of(&on_air("One"), 0);
        assert_eq!(waits(step(&song, &[on_air("One")], 9_000_000)), ("One".into(), 5_000));
        assert_eq!(step(&song, &[on_air("Two")], 9_000_000), Step::Stop);
    }

    #[test]
    fn a_player_that_quits_takes_the_wish_with_it() {
        let song = Song::of(&plays("One", 0, 200_000), 0);
        let other = Media { source: "b".into(), ..plays("One", 0, 200_000) };
        assert_eq!(waits(step(&song, &[], 3_000)), ("One".into(), 1_000), "it may be between two songs");
        assert_eq!(step(&song, &[other], 20_000), Step::Over);
        let still = Song::of(&Media { playing: false, ..plays("One", 0, 200_000) }, 0);
        assert_eq!(step(&still, &[], 3_000), Step::Over);
        // Back again with the next one, and the last was as good as over: that is what was wished for.
        let last = Song::of(&plays("One", 196_000, 200_000), 0);
        assert_eq!(step(&last, &[plays("Two", 0, 180_000)], 6_000), Step::Stop);
    }
}
