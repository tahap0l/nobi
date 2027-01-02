//! What a picture says of itself before anybody unpacks it: what kind it is, and how large. A page would unpack
//! whatever it is given, and a file of a few kilobytes can hold thirty thousand pixels a side. So none gets to a page
//! that this hasn't read, and passed (`shown`). What an ending says counts for nothing.

use std::path::Path;

/// The pixels of a picture that a page may unpack: four bytes each. A whole page of a browser on a sharp screen has as
/// many, and so has what a camera makes.
const MOST_PIXELS: u64 = 50_000_000;
/// No side is longer: beyond this no page draws it.
const LONGEST: u32 = 32_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Head {
    pub mime: &'static str,
    pub wide: u32,
    pub tall: u32,
}

impl Head {
    /// Whether a page can unpack it without harm.
    pub fn fits(&self) -> bool {
        let pixels = u64::from(self.wide) * u64::from(self.tall);
        pixels > 0 && pixels <= MOST_PIXELS && self.wide.max(self.tall) <= LONGEST
    }
}

/// Why a page doesn't get one.
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum No {
    /// It isn't there, or nobody can read it.
    Gone,
    /// It has more bytes or pixels than a page is given.
    Large,
    /// It is no picture, whatever it is called.
    Broken,
}

/// The file's bytes, at most so many, if they are a picture that a page can show.
pub fn shown(path: &Path, most: u64) -> Result<(Head, Vec<u8>), No> {
    let meta = std::fs::metadata(path).map_err(|_| No::Gone)?;
    if !meta.is_file() {
        return Err(No::Gone);
    }
    if meta.len() > most {
        return Err(No::Large);
    }
    let bytes = crate::sys::read_at_most(path, most).ok_or(No::Gone)?;
    Ok((passes(&bytes)?, bytes))
}

pub fn passes(bytes: &[u8]) -> Result<Head, No> {
    let head = head(bytes).ok_or(No::Broken)?;
    if head.fits() {
        Ok(head)
    } else {
        Err(No::Large)
    }
}

/// None: it is none of the four kinds, or ends before it says how large it is.
pub fn head(bytes: &[u8]) -> Option<Head> {
    let of = |mime, size: Option<(u32, u32)>| size.map(|(wide, tall)| Head { mime, wide, tall });
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return of("image/png", png(bytes));
    }
    if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        return of("image/jpeg", jpeg(bytes));
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return of("image/gif", gif(bytes));
    }
    if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        return of("image/webp", webp(bytes));
    }
    None
}

/// `N` bytes at a place, as a number: the highest or the lowest first.
fn high(bytes: &[u8], at: usize, n: usize) -> Option<u32> {
    Some(bytes.get(at..at + n)?.iter().fold(0, |all, byte| all << 8 | u32::from(*byte)))
}
fn low(bytes: &[u8], at: usize, n: usize) -> Option<u32> {
    Some(bytes.get(at..at + n)?.iter().rev().fold(0, |all, byte| all << 8 | u32::from(*byte)))
}

fn png(bytes: &[u8]) -> Option<(u32, u32)> {
    (bytes.get(12..16) == Some(b"IHDR")).then_some(())?;
    Some((high(bytes, 16, 4)?, high(bytes, 20, 4)?))
}

/// Its size stands in the frame, behind whatever a camera has written about the picture.
fn jpeg(bytes: &[u8]) -> Option<(u32, u32)> {
    let mut at = 2;
    loop {
        // Any number of these may stand before a mark.
        while bytes.get(at)? == &0xff && bytes.get(at + 1)? == &0xff {
            at += 1;
        }
        let (0xff, mark) = (*bytes.get(at)?, *bytes.get(at + 1)?) else { return None };
        match mark {
            0xc4 | 0xc8 | 0xcc => {}
            0xc0..=0xcf => return Some((high(bytes, at + 7, 2)?, high(bytes, at + 5, 2)?)),
            // The picture itself, or its end: nobody has said how large it is.
            0xd9 | 0xda => return None,
            // Marks with nothing behind them.
            0x01 | 0xd0..=0xd7 => {
                at += 2;
                continue;
            }
            _ => {}
        }
        at += 2 + (high(bytes, at + 2, 2)? as usize).max(2);
    }
}

/// The screen it is drawn on, or its first frame, where that is larger than it says the screen is.
fn gif(bytes: &[u8]) -> Option<(u32, u32)> {
    let screen = (low(bytes, 6, 2)?, low(bytes, 8, 2)?);
    let table = |flags: u8| if flags & 0x80 != 0 { 3usize << ((flags & 7) + 1) } else { 0 };
    let mut at = 13 + table(*bytes.get(10)?);
    loop {
        match *bytes.get(at)? {
            0x2c => {
                let side = |from: usize, size: usize| Some(low(bytes, at + from, 2)? + low(bytes, at + size, 2)?);
                return Some((screen.0.max(side(1, 5)?), screen.1.max(side(3, 7)?)));
            }
            // What is said about it, in pieces with their lengths before them, and a nought at the end.
            0x21 => {
                at += 2;
                while *bytes.get(at)? != 0 {
                    at += 1 + usize::from(bytes[at]);
                }
                at += 1;
            }
            _ => return None,
        }
    }
}

fn webp(bytes: &[u8]) -> Option<(u32, u32)> {
    match bytes.get(12..16)? {
        b"VP8X" => Some((low(bytes, 24, 3)? + 1, low(bytes, 27, 3)? + 1)),
        b"VP8L" => {
            (bytes.get(20) == Some(&0x2f)).then_some(())?;
            let bits = low(bytes, 21, 4)?;
            Some(((bits & 0x3fff) + 1, (bits >> 14 & 0x3fff) + 1))
        }
        b"VP8 " => {
            (bytes.get(23..26) == Some(&[0x9d, 0x01, 0x2a])).then_some(())?;
            Some((low(bytes, 26, 2)? & 0x3fff, low(bytes, 28, 2)? & 0x3fff))
        }
        _ => None,
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    /// The beginning of a PNG that says it is so large.
    pub fn png_of(wide: u32, tall: u32) -> Vec<u8> {
        let mut bytes = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec();
        bytes.extend(wide.to_be_bytes());
        bytes.extend(tall.to_be_bytes());
        bytes.extend([8, 6, 0, 0, 0]);
        bytes
    }

    fn says(bytes: &[u8]) -> Option<(&'static str, u32, u32)> {
        head(bytes).map(|head| (head.mime, head.wide, head.tall))
    }

    #[test]
    fn each_kind_says_how_large_it_is() {
        assert_eq!(says(&png_of(1280, 800)), Some(("image/png", 1280, 800)));
        // What a camera writes comes first, with a mark in it that looks like a frame's.
        let mut jpeg = vec![0xff, 0xd8, 0xff, 0xe1, 0, 8, 0xff, 0xc0, 1, 2, 3, 4, 0xff, 0xff, 0xc4, 0, 3, 9];
        jpeg.extend([0xff, 0xc2, 0, 17, 8, 2, 88, 3, 32, 3]);
        assert_eq!(says(&jpeg), Some(("image/jpeg", 800, 600)));
        let screen = [b"GIF89a".as_slice(), &[64, 1, 200, 0, 0x80, 0, 0], &[0; 6]].concat();
        let about = [0x21, 0xff, 2, b'h', b'i', 1, 0, 0];
        let frame = |wide: u16| {
            let mut all = [screen.clone(), about.to_vec(), vec![0x2c, 10, 0, 0, 0]].concat();
            all.extend(wide.to_le_bytes());
            all.extend([200, 0, 0]);
            all
        };
        assert_eq!(says(&frame(300)), Some(("image/gif", 320, 200)));
        assert_eq!(says(&frame(60_000)), Some(("image/gif", 60_010, 200)), "a frame larger than its screen");
        let riff = |kind: &[u8; 4], rest: &[u8]| [b"RIFF\0\0\0\0WEBP", kind.as_slice(), &[0; 4], rest].concat();
        assert_eq!(says(&riff(b"VP8X", &[0, 0, 0, 0, 0xff, 4, 0, 0x1f, 3, 0])), Some(("image/webp", 1280, 800)));
        let bits: u32 = 1279 | 799 << 14;
        let lossless = [&[0x2f][..], &bits.to_le_bytes()].concat();
        assert_eq!(says(&riff(b"VP8L", &lossless)), Some(("image/webp", 1280, 800)));
        assert_eq!(says(&riff(b"VP8 ", &[0, 0, 0, 0x9d, 1, 0x2a, 0, 5, 0x20, 3])), Some(("image/webp", 1280, 800)));
    }

    #[test]
    fn what_is_cut_off_or_something_else_is_no_picture() {
        let whole = png_of(10, 10);
        for end in 0..24 {
            assert_eq!(says(&whole[..end]), None, "{end} bytes");
        }
        for other in [
            b"<svg xmlns=\"http://www.w3.org/2000/svg\"/>".as_slice(),
            b"BM\0\0",
            b"RIFF\0\0\0\0WAVEfmt ",
            b"GIF89a\x01\0\x01\0\0\0\0;",
            b"\xff\xd8\xff\xd9",
            b"\xff\xd8\xff\xe0\0\0\0",
            b"",
        ] {
            assert_eq!(says(other), None, "{other:?}");
        }
    }

    #[test]
    fn a_page_gets_nothing_it_would_choke_on() {
        let fits = |wide, tall| Head { mime: "image/png", wide, tall }.fits();
        assert!(fits(7680, 4320) && fits(2560, 19_000) && fits(1, 1));
        assert!(!fits(30_000, 30_000) && !fits(1, 40_000) && !fits(0, 10) && !fits(u32::MAX, u32::MAX));
        assert_eq!(passes(&png_of(30_000, 30_000)), Err(No::Large));
        let at = std::env::temp_dir().join(format!("nobi-picture-head-{}.png", std::process::id()));
        std::fs::write(&at, png_of(20, 10)).unwrap();
        assert_eq!(shown(&at, 1000).map(|(head, bytes)| (head.wide, bytes.len())), Ok((20, 29)));
        assert_eq!(shown(&at, 20).err(), Some(No::Large));
        std::fs::write(&at, "no picture").unwrap();
        assert_eq!(shown(&at, 1000).err(), Some(No::Broken));
        std::fs::remove_file(&at).unwrap();
        assert_eq!(shown(&at, 1000).err(), Some(No::Gone));
        assert_eq!(shown(&std::env::temp_dir(), 1000).err(), Some(No::Gone));
    }
}
