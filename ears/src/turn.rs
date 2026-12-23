//! When a command has been said: it is loud, and then it is quiet for a moment.
//! Goes by how much louder the voice is than the room, which it learns as it goes.

use crate::RATE;

/// Loudness is measured fifty times a second.
const FRAME: usize = RATE / 50;
/// So much louder than the room (dB), and a voice is speaking; a little less, and it still is.
const ABOVE: f32 = 11.0;
const STILL: f32 = 7.0;
/// Quieter than this (dB under the loudest there is) is never a voice.
const FAINT: f32 = -56.0;
/// So many loud frames make a word, so many quiet ones after it an end.
const WORD: usize = 5;
const END: usize = 32;
/// Nobody has said anything for this many frames.
const NOBODY: usize = 50 * 4;
/// What is kept before the first loud frame and after the last: a soft beginning is easily missed.
const MARGIN: usize = RATE * 3 / 10;

pub struct Turn {
    /// All that was heard.
    sound: Vec<i16>,
    measured: usize,
    /// How loud the room is, dB.
    room: f32,
    loud: usize,
    quiet: usize,
    first: Option<usize>,
    last: usize,
    frames: usize,
    level: f32,
}

impl Default for Turn {
    fn default() -> Self {
        Self {
            sound: Vec::new(),
            measured: 0,
            room: 0.0,
            loud: 0,
            quiet: 0,
            first: None,
            last: 0,
            frames: 0,
            level: 0.0,
        }
    }
}

impl Turn {
    /// More of the sound; true once a command has been said, or nobody says one.
    pub fn hear(&mut self, samples: &[i16]) -> bool {
        self.sound.extend_from_slice(samples);
        while self.sound.len() >= self.measured + FRAME {
            let frame = &self.sound[self.measured..self.measured + FRAME];
            let power = frame.iter().map(|s| (f32::from(*s) / 32_768.0).powi(2)).sum::<f32>() / FRAME as f32;
            let loud = 10.0 * power.max(1e-10).log10();
            // The room is the quietest it has been, forgotten slowly.
            self.room = if self.frames == 0 { loud } else { loud.min(self.room + 0.06) };
            let speaking = self.quiet == 0 && self.loud > 0;
            let bar = (self.room + if speaking { STILL } else { ABOVE }).max(FAINT);
            self.level = ((loud - self.room.max(FAINT - ABOVE)) / 36.0).clamp(0.0, 1.0);
            if loud > bar {
                self.loud += 1;
                self.quiet = 0;
                self.first.get_or_insert(self.measured);
                self.last = self.measured + FRAME;
            } else {
                self.quiet += 1;
                // A click is no word: forgotten when nothing follows it.
                if self.loud < WORD && self.quiet > END {
                    self.loud = 0;
                    self.first = None;
                }
            }
            self.measured += FRAME;
            self.frames += 1;
        }
        self.over()
    }

    fn over(&self) -> bool {
        let spoken = self.loud >= WORD;
        (spoken && self.quiet >= END) || (!spoken && self.frames >= NOBODY) || self.is_full()
    }

    /// More than this is not listened to at all: no command is so long.
    pub fn is_full(&self) -> bool {
        self.first.is_some_and(|first| self.measured - first >= crate::LONGEST * RATE)
    }

    /// How loud it is now, 0 to 1, for something that moves with the voice.
    pub fn level(&self) -> f32 {
        self.level
    }

    /// Not one sample but zeros: the system hands over silence instead of the microphone.
    pub fn is_dead(&self) -> bool {
        self.sound.iter().all(|s| *s == 0)
    }

    /// What was said, −1 to 1, with a little of the room around it. None if nothing was.
    pub fn said(&self) -> Option<Vec<f32>> {
        let first = self.first.filter(|_| self.loud >= WORD)?;
        let from = first.saturating_sub(MARGIN);
        let to = (self.last + MARGIN).min(self.sound.len());
        Some(self.sound[from..to].iter().map(|s| f32::from(*s) / 32_768.0).collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Seconds of a voice (a tone that wavers) at `loud`, over a hiss at `room`.
    fn sound(parts: &[(f32, f32)], room: f32) -> Vec<i16> {
        let mut seed = 7u32;
        let mut out = Vec::new();
        for (seconds, loud) in parts {
            for i in 0..(seconds * RATE as f32) as usize {
                seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                let hiss = ((seed >> 16) as f32 / 32_768.0 - 1.0) * room;
                let at = i as f32 / RATE as f32;
                let voice = (at * 180.0 * std::f32::consts::TAU).sin() * (0.6 + 0.4 * (at * 21.0).sin()) * loud;
                out.push(((hiss + voice) * 32_767.0) as i16);
            }
        }
        out
    }

    /// Feeds it as a microphone does; where it was over, in seconds.
    fn until_over(turn: &mut Turn, sound: &[i16]) -> Option<f32> {
        for (i, some) in sound.chunks(480).enumerate() {
            if turn.hear(some) {
                return Some((i + 1) as f32 * 0.03);
            }
        }
        None
    }

    #[test]
    fn it_is_over_a_moment_after_the_last_word() {
        for room in [0.0004, 0.004, 0.02] {
            let mut turn = Turn::default();
            // Half a second of room, two words with a breath between them, then nothing.
            let over =
                until_over(&mut turn, &sound(&[(0.5, 0.0), (0.4, 0.3), (0.25, 0.0), (0.5, 0.25), (3.0, 0.0)], room));
            let over = over.expect("it ends by itself");
            assert!((2.1..2.6).contains(&over), "room {room}: over at {over}");
            let long = turn.said().expect("something was said").len() as f32 / RATE as f32;
            assert!((1.5..2.0).contains(&long), "room {room}: {long} s kept");
        }
    }

    #[test]
    fn a_voice_that_is_there_from_the_first_moment_is_heard() {
        let mut turn = Turn::default();
        let over = until_over(&mut turn, &sound(&[(0.35, 0.3), (0.1, 0.0), (0.4, 0.3), (2.0, 0.0)], 0.002)).unwrap();
        assert!((1.2..1.9).contains(&over), "{over}");
        assert!(turn.said().is_some());
    }

    #[test]
    fn nobody_says_anything() {
        let mut turn = Turn::default();
        let over = until_over(&mut turn, &sound(&[(9.0, 0.0)], 0.003)).unwrap();
        assert!((3.9..4.2).contains(&over), "{over}");
        assert_eq!(turn.said(), None);
        // One click is not a word either.
        let mut turn = Turn::default();
        until_over(&mut turn, &sound(&[(0.6, 0.0), (0.04, 0.5), (5.0, 0.0)], 0.003));
        assert_eq!(turn.said(), None);
        assert!(!turn.is_dead());
        let mut turn = Turn::default();
        assert!(until_over(&mut turn, &vec![0; RATE * 5]).is_some());
        assert!(turn.is_dead(), "a microphone that is kept from us gives zeros");
    }

    #[test]
    fn no_command_is_longer_than_the_model_listens() {
        let mut turn = Turn::default();
        let over = until_over(&mut turn, &sound(&[(0.3, 0.0), (12.0, 0.3)], 0.002)).unwrap();
        assert!((6.2..6.5).contains(&over), "{over}");
    }
}
