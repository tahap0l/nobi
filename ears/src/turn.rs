//! When a command has been said: it is loud, and then it is quiet for a moment.
//! Goes by how much louder the voice is than the room, which it learns as it goes.

use crate::RATE;

/// Loudness is measured fifty times a second.
const FRAME: usize = RATE / 50;
/// So much louder than the room (dB), and a voice is speaking; a little less, and it still is.
const ABOVE: f32 = 9.0;
const STILL: f32 = 6.0;
/// Quieter than this (dB under the loudest there is) is never a voice.
const FAINT: f32 = -62.0;
/// Nor is what is so much quieter than the loudest that was said (dB): other people in
/// the room, music, somebody's keys. They would keep it listening long after the user.
const BELOW: f32 = 16.0;
/// The loudest: the fourth loudest frame, as a click has fewer.
const LOUDEST: usize = 4;
/// What lies under a voice is not measured: a mains hum, a fan, and the offset
/// some microphones put under everything they hear (hertz).
const UNDER: f32 = 120.0;
/// So many loud frames make a word, so many quiet ones after it an end; after
/// something as short as a cough or a beep, more is waited for.
const WORD: usize = 5;
const END: usize = 32;
const SHORT: usize = 10;
const END_OF_SHORT: usize = 55;
/// Nobody has said anything for this many frames.
const NOBODY: usize = 50 * 4;
/// The room, at any moment, is as loud as the quietest tenth of so many frames before
/// and after it: a fan may start, a microphone may begin with silence and fade in,
/// and who speaks from the first moment is told from the room by the quiet after.
const LATELY: usize = 75;
const TENTH: usize = 10;
/// What is kept before the first loud frame and after the last: a soft beginning is easily missed.
const MARGIN: usize = RATE * 3 / 10;

#[derive(Default)]
pub struct Turn {
    /// All that was heard.
    sound: Vec<i16>,
    /// How loud every frame was, dB. None: nothing but zeros, which no room gives.
    frames: Vec<Option<f32>>,
    /// How loud the room was at every frame, as far as that is known by now.
    rooms: Vec<f32>,
    /// The last sample, as it came and without what lies under a voice.
    before: (f32, f32),
    heard: Heard,
    level: f32,
}

/// What the frames so far amount to.
#[derive(Clone, Copy, Default)]
struct Heard {
    /// Loud frames, and the quiet ones since.
    loud: usize,
    quiet: usize,
    /// The first loud frame, and the one after the last.
    first: Option<usize>,
    last: usize,
}

/// What was said, −1 to 1, and whether it stood out from the room.
#[derive(Debug, PartialEq)]
pub struct Said {
    pub sound: Vec<f32>,
    pub clear: bool,
}

impl Turn {
    /// More of the sound; true once a command has been said, or nobody says one.
    pub fn hear(&mut self, samples: &[i16]) -> bool {
        self.sound.extend_from_slice(samples);
        while self.sound.len() >= (self.frames.len() + 1) * FRAME {
            let loud = self.loudness();
            self.frames.push(loud);
            self.rooms.push(0.0);
            // What was heard now says more of the room there was a moment ago.
            for at in self.frames.len().saturating_sub(LATELY)..self.frames.len() {
                self.rooms[at] = self.room(at);
            }
            self.heard = self.read();
            let room = self.rooms[self.frames.len() - 1].max(FAINT - ABOVE);
            self.level = loud.map_or(0.0, |loud| ((loud - room) / 36.0).clamp(0.0, 1.0));
        }
        self.over()
    }

    /// How loud the next frame is, dB.
    fn loudness(&mut self) -> Option<f32> {
        let at = self.frames.len() * FRAME;
        let frame = &self.sound[at..at + FRAME];
        let keep = (-std::f32::consts::TAU * UNDER / RATE as f32).exp();
        let (mut last, mut out) = self.before;
        if at == 0 {
            // It begins where the sound does, not with a leap from zero to it.
            last = f32::from(frame[0]) / 32_768.0;
        }
        let mut power = 0.0;
        for s in frame {
            let s = f32::from(*s) / 32_768.0;
            out = keep * out + (1.0 + keep) / 2.0 * (s - last);
            last = s;
            power += out * out;
        }
        self.before = (last, out);
        frame.iter().any(|s| *s != 0).then(|| 10.0 * (power / FRAME as f32).max(1e-10).log10())
    }

    /// How loud the room is around a frame, as far as that is known by now.
    fn room(&self, frame: usize) -> f32 {
        let around = frame.saturating_sub(LATELY)..(frame + LATELY).min(self.frames.len());
        let mut loud: Vec<f32> = self.frames[around].iter().flatten().copied().collect();
        if loud.is_empty() {
            return 0.0;
        }
        let tenth = loud.len() / TENTH;
        *loud.select_nth_unstable_by(tenth, f32::total_cmp).1
    }

    /// Goes through the frames again: what comes after a voice says how loud it was.
    fn read(&self) -> Heard {
        let mut heard = Heard::default();
        let mut loudest = [f32::NEG_INFINITY; LOUDEST];
        for loud in self.frames.iter().flatten() {
            let least = loudest.iter_mut().min_by(|a, b| a.total_cmp(b)).expect("there are some");
            *least = least.max(*loud);
        }
        let least = FAINT.max(loudest.iter().copied().fold(0.0, f32::min) - BELOW);
        for (at, loud) in self.frames.iter().enumerate() {
            let speaking = heard.quiet == 0 && heard.loud > 0;
            let bar = (self.rooms[at] + if speaking { STILL } else { ABOVE }).max(least);
            if loud.is_some_and(|loud| loud > bar) {
                heard.loud += 1;
                heard.quiet = 0;
                heard.first.get_or_insert(at);
                heard.last = at + 1;
            } else {
                heard.quiet += 1;
                // A click is no word: forgotten when nothing follows it.
                if heard.loud < WORD && heard.quiet > END {
                    heard.loud = 0;
                    heard.first = None;
                }
            }
        }
        heard
    }

    fn over(&self) -> bool {
        let Heard { loud, quiet, .. } = self.heard;
        let spoken = loud >= WORD;
        let end = if loud < SHORT { END_OF_SHORT } else { END };
        (spoken && quiet >= end) || (!spoken && self.frames.len() >= NOBODY) || self.is_full()
    }

    /// More than this is not listened to at all: no command is so long.
    pub fn is_full(&self) -> bool {
        self.heard.first.is_some_and(|first| (self.frames.len() - first) * FRAME >= crate::LONGEST * RATE)
    }

    /// How loud it is now, 0 to 1, for something that moves with the voice.
    pub fn level(&self) -> f32 {
        self.level
    }

    /// The microphone has given nothing yet: it is still being opened.
    pub fn is_empty(&self) -> bool {
        self.sound.is_empty()
    }

    /// Not one sample but zeros: the system hands over silence instead of the microphone.
    pub fn is_dead(&self) -> bool {
        !self.sound.is_empty() && self.sound.iter().all(|s| *s == 0)
    }

    /// What was said, with a little of the room around it. None if nothing was.
    /// `held`: the user held a key for as long as it was said, so that it is known
    /// when it was, also where a loud room leaves nothing that stands out.
    pub fn said(&self, held: bool) -> Option<Said> {
        let found = self.heard.first.filter(|_| self.heard.loud >= WORD);
        let (from, to) = match found {
            Some(first) => {
                ((first * FRAME).saturating_sub(MARGIN), (self.heard.last * FRAME + MARGIN).min(self.sound.len()))
            }
            None if held && self.sound.len() > RATE / 2 && !self.is_dead() => {
                (self.sound.len().saturating_sub(crate::LONGEST * RATE), self.sound.len())
            }
            None => return None,
        };
        // An offset is as good as a voice to the model: it goes.
        let sound = &self.sound[from..to];
        let middle = sound.iter().map(|s| i64::from(*s)).sum::<i64>() as f32 / sound.len() as f32;
        let sound = sound.iter().map(|s| (f32::from(*s) - middle) / 32_768.0).collect();
        Some(Said { sound, clear: found.is_some() })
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
            let long = turn.said(false).expect("something was said").sound.len() as f32 / RATE as f32;
            assert!((1.5..2.0).contains(&long), "room {room}: {long} s kept");
        }
    }

    #[test]
    fn a_voice_that_is_there_from_the_first_moment_is_heard() {
        let mut turn = Turn::default();
        let over = until_over(&mut turn, &sound(&[(0.35, 0.3), (0.1, 0.0), (0.4, 0.3), (2.0, 0.0)], 0.002)).unwrap();
        assert!((1.2..1.9).contains(&over), "{over}");
        assert!(turn.said(false).is_some());
    }

    #[test]
    fn nobody_says_anything() {
        let mut turn = Turn::default();
        let over = until_over(&mut turn, &sound(&[(9.0, 0.0)], 0.003)).unwrap();
        assert!((3.9..4.2).contains(&over), "{over}");
        assert_eq!(turn.said(false), None);
        // One click is not a word either.
        let mut turn = Turn::default();
        until_over(&mut turn, &sound(&[(0.6, 0.0), (0.04, 0.5), (5.0, 0.0)], 0.003));
        assert_eq!(turn.said(false), None);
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

    /// A clip as `sound` makes one, with something done to every sample.
    fn changed(parts: &[(f32, f32)], room: f32, by: impl Fn(usize, f32) -> f32) -> Vec<i16> {
        let all = sound(parts, room).into_iter().enumerate();
        all.map(|(i, s)| (by(i, f32::from(s) / 32_767.0) * 32_767.0).clamp(-32_768.0, 32_767.0) as i16).collect()
    }

    const ONE_WORD: [(f32, f32); 3] = [(0.7, 0.0), (0.6, 0.3), (6.0, 0.0)];

    #[test]
    fn a_microphone_that_begins_with_silence_ends_in_time() {
        // A room at about -50 dB, behind 0.2 s of zeros, or fading in over 0.4 s.
        let zeros = changed(&ONE_WORD, 0.006, |i, s| if i < RATE / 5 { 0.0 } else { s });
        let fading =
            changed(&ONE_WORD, 0.006, |i, s| s * 10f32.powf((i as f32 / (0.4 * RATE as f32) - 1.0).min(0.0) * 5.0));
        for (what, clip, most) in [("zeros", zeros, 2.2), ("fading in", fading, 3.0)] {
            let over = until_over(&mut Turn::default(), &clip).unwrap();
            assert!((1.7..most).contains(&over), "{what}: over at {over}");
        }
        // Nobody speaks into it: nothing was said, and it isn't dead either.
        let mut turn = Turn::default();
        let over = until_over(&mut turn, &changed(&[(9.0, 0.0)], 0.006, |i, s| if i < RATE / 5 { 0.0 } else { s }));
        assert!((3.9..4.2).contains(&over.unwrap()) && turn.said(false).is_none() && !turn.is_dead());
    }

    #[test]
    fn a_hum_and_an_offset_are_no_voice_and_hide_none() {
        let hum = |i: usize| (i as f32 / RATE as f32 * 50.0 * std::f32::consts::TAU).sin() * 0.03;
        let clip = [(0.7, 0.0), (0.6, 0.08), (6.0, 0.0)];
        let (offset, humming) = (changed(&clip, 0.002, |_, s| s + 0.05), changed(&clip, 0.002, |i, s| s + hum(i)));
        for (what, clip) in [("offset", offset), ("hum", humming)] {
            let mut turn = Turn::default();
            let over = until_over(&mut turn, &clip).unwrap();
            assert!((1.7..2.2).contains(&over), "{what}: over at {over}");
            let said = turn.said(false).expect(what);
            let middle = said.sound.iter().sum::<f32>() / said.sound.len() as f32;
            assert!(said.clear && middle.abs() < 0.003, "{what}: {middle}");
        }
    }

    #[test]
    fn a_beep_does_not_end_it_before_anybody_has_spoken() {
        let mut turn = Turn::default();
        let over =
            until_over(&mut turn, &sound(&[(0.1, 0.0), (0.12, 0.05), (0.9, 0.0), (0.5, 0.3), (4.0, 0.0)], 0.001))
                .unwrap();
        assert!((2.1..2.6).contains(&over), "{over}");
    }

    #[test]
    fn what_a_key_was_held_for_is_listened_to_in_a_loud_room_too() {
        // A voice not louder than the room it is said in.
        let clip = sound(&[(0.4, 0.0), (0.7, 0.05), (0.2, 0.0)], 0.12);
        let mut turn = Turn::default();
        turn.hear(&clip);
        assert_eq!(turn.said(false), None, "nothing stands out");
        let said = turn.said(true).expect("it was held for a reason");
        assert!(!said.clear && said.sound.len() == clip.len());
        assert_eq!(Turn::default().said(true), None, "no sound at all");
        let mut dead = Turn::default();
        dead.hear(&vec![0; RATE]);
        assert_eq!(dead.said(true), None);
    }

    #[test]
    fn other_people_in_the_room_do_not_keep_it_open() {
        // A command, and somebody further away who goes on and on, 20 dB quieter.
        let mut clip = vec![(0.5, 0.0), (0.6, 0.3)];
        clip.extend([(0.22, 0.03), (0.12, 0.0)].repeat(24));
        let mut turn = Turn::default();
        let over = until_over(&mut turn, &sound(&clip, 0.002)).unwrap();
        assert!((1.6..2.3).contains(&over), "{over}");
        assert!(turn.said(false).is_some_and(|said| said.clear && said.sound.len() > RATE * 6 / 10));
    }

    #[test]
    fn one_syllable_from_the_first_moment_is_heard_too() {
        // The key went down as it was being said: no room before it, no pause in it.
        let mut turn = Turn::default();
        let over = until_over(
            &mut turn,
            &changed(&[(0.35, 0.3), (6.0, 0.0)], 0.002, |i, s| {
                if i < RATE / 3 {
                    s * 0.7 + 0.12 * (i as f32 * 0.09).sin()
                } else {
                    s
                }
            }),
        );
        assert!((0.9..1.5).contains(&over.unwrap()), "{over:?}");
        assert!(turn.said(false).is_some());
    }
}
