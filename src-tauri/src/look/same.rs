//! Whether the screen still is the one in the picture.
//!
//! A place in a picture is worth nothing once something else stands there: the window was moved, the page was scrolled,
//! the message has gone. So of each picture it is remembered where something stands out in it, the edges of letters
//! and of buttons, two bits a pixel; and before anything is shown there, whether they still are where they were.
//! The colours themselves say little: a button takes another one as soon as the mouse is on it.

use super::Pixels;

/// So much two neighbours differ, in blue, green and red together, that there is an edge between them.
const EDGE: u16 = 60;
/// Fewer edges than that are nothing to know a place by.
const FEW: u32 = 24;
/// So many in a hundred have to be where they were. A caret, a mark round what has the keyboard, a clock beside it
/// are no other screen.
const STAY: u32 = 70;

/// Across and down, wide and tall, in pixels.
pub type Part = (usize, usize, usize, usize);

/// Where something stands out in a picture.
pub struct Marks {
    wide: usize,
    tall: usize,
    /// Two bits a pixel, four pixels a byte: an edge to its right, an edge below it.
    bits: Vec<u8>,
}

fn differ(a: &[u8; 4], b: &[u8; 4]) -> bool {
    (0..3).map(|c| u16::from(a[c].abs_diff(b[c]))).sum::<u16>() >= EDGE
}

/// The two bits of each pixel of `row`, which has `below` under it.
fn edges<'a>(row: &'a [[u8; 4]], below: Option<&'a [[u8; 4]]>) -> impl Iterator<Item = u8> + 'a {
    row.iter().enumerate().map(move |(x, pixel)| {
        let right = row.get(x + 1).is_some_and(|next| differ(pixel, next));
        let low = below.is_some_and(|below| differ(pixel, &below[x]));
        u8::from(right) | u8::from(low) << 1
    })
}

fn rows(picture: &Pixels) -> Vec<&[[u8; 4]]> {
    picture.bytes.as_chunks::<4>().0.chunks_exact(picture.wide).collect()
}

impl Marks {
    pub fn of(picture: &Pixels) -> Marks {
        let mut bits = vec![0; (picture.wide * picture.tall).div_ceil(4)];
        let rows = rows(picture);
        for (y, row) in rows.iter().enumerate() {
            let begin = y * picture.wide;
            for (x, edge) in edges(row, rows.get(y + 1).copied()).enumerate() {
                bits[(begin + x) / 4] |= edge << (2 * ((begin + x) % 4));
            }
        }
        Marks { wide: picture.wide, tall: picture.tall, bits }
    }

    /// How many pixels it is wide.
    pub fn wide(&self) -> usize {
        self.wide
    }

    fn at(&self, x: usize, y: usize) -> u8 {
        if x >= self.wide || y >= self.tall {
            return 0;
        }
        let n = y * self.wide + x;
        self.bits[n / 4] >> (2 * (n % 4)) & 3
    }

    /// Whether `now`, taken from `left` and `top` on, shows what the picture showed there, but for the parts of it that
    /// are `covered`. None: nothing stands out there that it could be told by.
    pub fn stay(&self, (left, top): (usize, usize), now: &Pixels, covered: &[Part]) -> Option<bool> {
        let (mut were, mut are, mut stayed) = (0, 0, 0);
        let rows = rows(now);
        // The last row and column have no neighbour in it, and what is next to something that covers it neither.
        let hidden = |x: usize, y: usize| {
            covered.iter().any(|&(cx, cy, w, h)| x + 1 >= cx && x < cx + w && y + 1 >= cy && y < cy + h)
        };
        for (y, two) in rows.windows(2).enumerate() {
            for (x, is) in edges(two[0], Some(two[1])).enumerate().take(now.wide - 1) {
                if hidden(x, y) {
                    continue;
                }
                let was = self.at(left + x, top + y);
                were += was.count_ones();
                are += is.count_ones();
                stayed += (was & is).count_ones();
            }
        }
        if were < FEW {
            // Where there was next to nothing, much is something else.
            return (are >= 4 * FEW).then_some(false);
        }
        Some(100 * stayed >= STAY * were)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const WIDE: usize = 200;
    const TALL: usize = 120;

    /// A window at `at` with a title, a line of words and a button that is `lit` or not, on a plain desktop.
    fn screen(at: (usize, usize), words: u8, lit: bool) -> Pixels {
        let mut bytes = [90u8, 70, 60, 0].repeat(WIDE * TALL);
        let mut fill = |x: usize, y: usize, w: usize, h: usize, colour: [u8; 3]| {
            for y in (at.1 + y..at.1 + y + h).filter(|y| *y < TALL) {
                for x in (at.0 + x..at.0 + x + w).filter(|x| *x < WIDE) {
                    bytes[(y * WIDE + x) * 4..][..3].copy_from_slice(&colour);
                }
            }
        };
        fill(0, 0, 120, 80, [250, 250, 250]);
        // Letters: strokes that stand where the words have them.
        for n in 0..14 {
            fill(8 + 7 * n + usize::from(words >> (n % 8) & 1) * 3, 14, 2, 9, [30, 30, 30]);
        }
        fill(60, 50, 48, 20, if lit { [250, 170, 90] } else { [210, 110, 40] });
        for n in 0..5 {
            fill(68 + 7 * n, 55, 2, 9, [255, 255, 255]);
        }
        Pixels::new(WIDE, TALL, bytes).unwrap()
    }

    fn cut(from: &Pixels, (x, y, w, h): Part) -> Pixels {
        let rows = rows(from);
        let bytes = rows[y..y + h].iter().flat_map(|row| row[x..x + w].iter().flatten().copied()).collect();
        Pixels::new(w, h, bytes).unwrap()
    }

    const AT: (usize, usize) = (20, 20);
    /// The button, with a little round it.
    const BUTTON: Part = (76, 66, 56, 28);

    fn stays(now: &Pixels, part: Part) -> Option<bool> {
        Marks::of(&screen(AT, 0b1011_0010, false)).stay((part.0, part.1), &cut(now, part), &[])
    }

    #[test]
    fn a_screen_that_nobody_has_touched_is_the_same() {
        let same = screen(AT, 0b1011_0010, false);
        assert_eq!(stays(&same, BUTTON), Some(true));
        assert_eq!(stays(&same, (0, 0, WIDE, TALL)), Some(true));
    }

    #[test]
    fn a_button_that_lights_up_under_the_mouse_is_still_that_button() {
        assert_eq!(stays(&screen(AT, 0b1011_0010, true), BUTTON), Some(true));
    }

    #[test]
    fn a_window_that_was_moved_is_not_where_it_was_however_little_it_moved() {
        for (x, y) in [(21, 20), (20, 21), (18, 23), (60, 40)] {
            assert_eq!(stays(&screen((x, y), 0b1011_0010, false), BUTTON), Some(false), "{x} {y}");
        }
        let empty = Pixels::new(WIDE, TALL, [90u8, 70, 60, 0].repeat(WIDE * TALL)).unwrap();
        assert_eq!(stays(&empty, BUTTON), Some(false), "closed");
    }

    #[test]
    fn other_words_beside_the_same_button_are_another_screen() {
        let scrolled = screen(AT, 0b0100_1101, false);
        assert_eq!(stays(&scrolled, BUTTON), Some(true), "the button alone doesn't say it");
        assert_eq!(stays(&scrolled, (24, 30, 112, 20)), Some(false), "the words do");
    }

    #[test]
    fn what_is_covered_is_not_looked_at() {
        let mut now = screen(AT, 0b1011_0010, false);
        // Something of ours over the right half of the button.
        for y in 60..100 {
            for x in 104..150 {
                now.bytes[(y * WIDE + x) * 4..][..3].copy_from_slice(&[(x * 9) as u8, (y * 7) as u8, 200]);
            }
        }
        let marks = Marks::of(&screen(AT, 0b1011_0010, false));
        let seen = cut(&now, BUTTON);
        assert_eq!(marks.stay((BUTTON.0, BUTTON.1), &seen, &[]), Some(false));
        assert_eq!(marks.stay((BUTTON.0, BUTTON.1), &seen, &[(104 - BUTTON.0, 0, 60, 60)]), Some(true));
        assert_eq!(marks.stay((BUTTON.0, BUTTON.1), &seen, &[(0, 0, 90, 90)]), None, "nothing left to tell it by");
    }

    #[test]
    fn a_plain_place_says_nothing_until_something_stands_on_it() {
        let plain = (150, 40, 40, 40);
        assert_eq!(stays(&screen(AT, 0b1011_0010, false), plain), None);
        assert_eq!(stays(&screen((100, 30), 0, false), plain), Some(false));
    }
}
