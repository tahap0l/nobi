//! Words, and whether they stand in a text: whatever their case and their accents, from where a word begins ("test"
//! stands in "tests" and not in "latest"), and without what a language hangs on to them ("testini" finds "test").
//! Which words of a line count, and where each ends, the page has decided (`src/core/past-words.ts`): it knows the
//! language.

use std::ops::Range;
use std::sync::LazyLock;

use regex::bytes::Regex;
use serde::Deserialize;

/// Nobody means more of them; the first count.
pub const MOST_WORDS: usize = 8;
/// Words that stand this close to each other, in bytes, stand in one place.
const NEAR: usize = 240;
/// In one text so many of each are looked at: what an agent prints may be nothing but that word.
const OFTEN: usize = 20_000;
/// Letters an ending has, and what a word counts that has one, or more than that behind it ("author" for "auth").
const ENDING: usize = 3;
const ENDED: f32 = 0.9;
const LONGER: f32 = 0.7;
/// A marked word ends here at the latest.
const LONGEST: usize = 40;

/// A word may be written in so many ways.
const MOST_STEMS: usize = 4;

/// A word as the page sends it (`PastWord` in src/core/past.ts).
#[derive(Clone, Debug, Default, Deserialize)]
pub struct Word {
    /// As it was typed.
    text: String,
    /// What it may begin with in a text: itself without an ending.
    stems: Vec<String>,
    /// It has to be all of a word there.
    #[serde(default)]
    alone: bool,
    /// It helps, and need not be there.
    #[serde(default)]
    weak: bool,
}

// ── Letters ──────────────────────────────────────────────────────────────────

/// Letters with an accent end before this one.
const ACCENTS: u32 = 0x1F00;
/// What each of them is in `audit::fold`; None: a mark that belongs to the letter before it.
static PLAIN: LazyLock<Vec<Option<char>>> = LazyLock::new(|| {
    let plain = |c: char| crate::audit::fold(c.encode_utf8(&mut [0; 4])).chars().next();
    (0..ACCENTS).map(|code| char::from_u32(code).and_then(plain)).collect()
});

fn plain(c: char) -> Option<char> {
    PLAIN.get(c as usize).copied().unwrap_or(Some(c))
}

/// A text in pieces: letters that differ at most in their case, or one that is another once it is folded.
struct Pieces<'a>(&'a [u8]);

enum Piece<'a> {
    Ascii(&'a [u8]),
    /// What it becomes, and how many bytes it has.
    Letter(Option<char>, usize),
}

impl<'a> Iterator for Pieces<'a> {
    type Item = Piece<'a>;

    /// It is asked of a gigabyte, most of it plain: sixty-four letters are looked at together.
    fn next(&mut self) -> Option<Piece<'a>> {
        let rest = self.0;
        let block = &rest[..rest.len().min(64)];
        let same = if block.is_ascii() { block.len() } else { block.iter().take_while(|b| b.is_ascii()).count() };
        if same > 0 {
            self.0 = &rest[same..];
            return Some(Piece::Ascii(&rest[..same]));
        }
        let first = rest.get(..rest.len().min(4))?.utf8_chunks().next()?;
        let letter = first.valid().chars().next();
        // What is no letter at all is a gap.
        let (becomes, long) = letter.map_or((Some(' '), 1), |c| (plain(c), c.len_utf8()));
        self.0 = &rest[long..];
        Some(Piece::Letter(becomes, long))
    }
}

/// `raw` as it is compared, into `out`.
pub fn fold(raw: &[u8], out: &mut Vec<u8>) {
    out.clear();
    out.reserve(raw.len());
    for piece in Pieces(raw) {
        match piece {
            Piece::Ascii(letters) => {
                let at = out.len();
                out.extend_from_slice(letters);
                out[at..].make_ascii_lowercase();
            }
            Piece::Letter(Some(c), _) => out.extend_from_slice(c.encode_utf8(&mut [0; 4]).as_bytes()),
            Piece::Letter(None, _) => {}
        }
    }
}

/// Where in `text` it stands what stands at `at` once it is folded, or up to sixty-four letters before that.
pub fn unfolded(text: &str, at: usize) -> usize {
    let (mut here, mut folded) = (0, 0);
    for piece in Pieces(text.as_bytes()) {
        let (long, becomes) = match piece {
            Piece::Ascii(letters) => (letters.len(), letters.len()),
            Piece::Letter(c, long) => (long, c.map_or(0, char::len_utf8)),
        };
        if folded + becomes > at {
            break;
        }
        here += long;
        folded += becomes;
    }
    here
}

/// Scripts that leave no gap between two words.
fn is_dense(c: char) -> bool {
    matches!(c,
        '\u{0E00}'..='\u{0EFF}' | '\u{1000}'..='\u{109F}' | '\u{1780}'..='\u{17FF}' | '\u{3040}'..='\u{30FF}'
        | '\u{3400}'..='\u{9FFF}' | '\u{20000}'..='\u{3FFFF}')
}

fn is_letter(c: char) -> bool {
    c.is_alphanumeric() && !is_dense(c)
}

/// So few letters are a word only by themselves ("ci", "db"), or they would be in half of all. Two Korean ones are a
/// word like any other.
fn is_short(word: &str) -> bool {
    let fewest = if word.chars().any(|c| ('\u{AC00}'..='\u{D7A3}').contains(&c)) { 2 } else { 3 };
    word.chars().count() < fewest
}

/// The letter that ends at `at`.
fn before(text: &[u8], at: usize) -> Option<char> {
    let begins = text[..at].iter().rposition(|b| b & 0xC0 != 0x80)?;
    std::str::from_utf8(&text[begins..at]).ok()?.chars().next()
}

/// The letter that begins at `at`.
fn after(text: &[u8], at: usize) -> Option<char> {
    let rest = &text[at..text.len().min(at + 4)];
    rest.utf8_chunks().next()?.valid().chars().next()
}

/// How many letters there are from `at` to the end of the word, at most `most`.
fn letters_from(text: &[u8], mut at: usize, most: usize) -> usize {
    let mut count = 0;
    while let Some(c) = after(text, at).filter(|c| count < most && is_letter(*c)) {
        at += c.len_utf8();
        count += 1;
    }
    count
}

// ── What is looked for ───────────────────────────────────────────────────────

struct Sought {
    whole: Vec<u8>,
    stems: Vec<Vec<u8>>,
    find: Regex,
    /// No gap says where a word begins.
    anywhere: bool,
    alone: bool,
    weak: bool,
}

pub struct Query {
    words: Vec<Sought>,
    any: Regex,
}

/// How well each of the words stands in a text, from 0.0, not at all, to 1.0.
pub type Heard = [f32; MOST_WORDS];

/// How a text answers.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Fit {
    pub heard: Heard,
    /// How much of all the words stands in one place.
    pub close: f32,
    /// Where that is, in the folded text.
    pub at: usize,
}

fn literal<'a>(words: impl Iterator<Item = &'a Vec<u8>>) -> Option<Regex> {
    let mut each: Vec<String> = words.map(|word| regex::escape(&String::from_utf8_lossy(word))).collect();
    // The longer one first, where one begins like another.
    each.sort_by_key(|word| std::cmp::Reverse(word.len()));
    Regex::new(&each.join("|")).ok()
}

impl Query {
    /// None: there is nothing in it that could be looked for.
    pub fn new(words: &[Word]) -> Option<Self> {
        let folded = |text: &str| {
            let mut out = Vec::new();
            fold(text.trim().as_bytes(), &mut out);
            out
        };
        let mut all: Vec<Sought> = Vec::new();
        for Word { text, stems, alone, weak } in words {
            let begins = |stem: &Vec<u8>| after(stem, 0).is_some_and(char::is_alphanumeric) && stem.len() <= 200;
            let stems: Vec<_> = stems.iter().take(MOST_STEMS).map(|stem| folded(stem)).filter(begins).collect();
            let Some(first) = stems.first() else { continue };
            if all.iter().any(|one| one.stems.contains(first)) {
                continue;
            }
            let anywhere = after(first, 0).is_some_and(is_dense);
            let alone = !anywhere && (*alone || is_short(&String::from_utf8_lossy(first)));
            all.push(Sought { whole: folded(text), find: literal(stems.iter())?, stems, anywhere, alone, weak: *weak });
            if all.len() == MOST_WORDS {
                break;
            }
        }
        let any = literal(all.iter().flat_map(|word| &word.stems)).filter(|_| !all.is_empty())?;
        Some(Self { words: all, any })
    }

    pub fn len(&self) -> usize {
        self.words.len()
    }

    /// Whether enough of them are `heard`: two of three, of those that say something.
    pub fn has_enough(&self, heard: &Heard) -> bool {
        let strong = || self.words.iter().zip(heard).filter(|(word, _)| !word.weak);
        let (all, there) = (strong().count(), strong().filter(|(_, how)| **how > 0.0).count());
        there >= (2 * all).div_ceil(3) && heard.iter().any(|how| *how > 0.0)
    }

    /// Whether any of them may stand in `folded`, a whole line with all that is round its texts. A quick look.
    pub fn may_be_in(&self, folded: &[u8]) -> bool {
        self.any.is_match(folded)
    }

    /// Which of them may: more than do.
    pub fn may_hold(&self, folded: &[u8]) -> [bool; MOST_WORDS] {
        let mut may = [false; MOST_WORDS];
        for (word, may) in self.words.iter().zip(&mut may) {
            *may = word.find.is_match(folded);
        }
        may
    }

    /// Which of them stand in `folded`, and where most of them do together.
    pub fn fit(&self, folded: &[u8]) -> Fit {
        let mut all: Vec<(usize, usize, f32)> = Vec::new();
        for (nth, word) in self.words.iter().enumerate() {
            all.extend(word.found(folded).take(OFTEN).map(|(at, _, how)| (at, nth, how)));
        }
        all.sort_unstable_by_key(|(at, ..)| *at);
        let mut fit = Fit::default();
        for (i, &(at, nth, how)) in all.iter().enumerate() {
            fit.heard[nth] = fit.heard[nth].max(how);
            if fit.close >= 1.0 {
                continue;
            }
            let mut here: Heard = [0.0; MOST_WORDS];
            for &(_, nth, how) in all[i..].iter().take_while(|(next, ..)| next - at <= NEAR) {
                here[nth] = here[nth].max(how);
            }
            let close = here.iter().sum::<f32>() / self.len() as f32;
            if close > fit.close {
                (fit.close, fit.at) = (close, at);
            }
        }
        fit
    }

    /// Where they stand in `text`, each to the end of its word, in order; and which of them each is.
    pub fn marks(&self, text: &str) -> Vec<(Range<usize>, usize)> {
        // Folded, a text may be shorter: where each of its bytes was.
        let (mut folded, mut from) = (Vec::with_capacity(text.len()), Vec::with_capacity(text.len() + 1));
        let mut here = 0;
        for piece in Pieces(text.as_bytes()) {
            match piece {
                Piece::Ascii(letters) => {
                    folded.extend(letters.iter().map(u8::to_ascii_lowercase));
                    from.extend(here..here + letters.len());
                    here += letters.len();
                }
                Piece::Letter(becomes, long) => {
                    if let Some(c) = becomes {
                        folded.extend_from_slice(c.encode_utf8(&mut [0; 4]).as_bytes());
                        from.resize(folded.len(), here);
                    }
                    here += long;
                }
            }
        }
        from.push(text.len());
        let mut all: Vec<(Range<usize>, usize)> = Vec::new();
        for (nth, word) in self.words.iter().enumerate() {
            for (at, end, _) in word.found(&folded).take(OFTEN) {
                let end = from[end];
                let rest = if word.anywhere { 0 } else { word_end(&text[end..]) };
                all.push((from[at]..end + rest, nth));
            }
        }
        all.sort_by_key(|(range, _)| (range.start, usize::MAX - range.end));
        let mut kept: Vec<(Range<usize>, usize)> = Vec::new();
        for (range, nth) in all {
            if kept.last().is_none_or(|(last, _)| last.end <= range.start) {
                kept.push((range, nth));
            }
        }
        kept
    }
}

fn word_end(text: &str) -> usize {
    let goes_on = |c: char| is_letter(c) || ('\u{0300}'..='\u{036F}').contains(&c);
    text.char_indices()
        .enumerate()
        .find(|(n, (_, c))| *n == LONGEST || !goes_on(*c))
        .map_or(text.len(), |(_, (at, _))| at)
}

impl Sought {
    /// Where it stands, and how well.
    fn found<'a>(&'a self, text: &'a [u8]) -> impl Iterator<Item = (usize, usize, f32)> + 'a {
        self.find.find_iter(text).filter_map(move |found| {
            let (at, end) = (found.start(), found.end());
            if self.anywhere {
                return Some((at, end, 1.0));
            }
            if before(text, at).is_some_and(is_letter) {
                return None;
            }
            let as_typed = || text[at..].starts_with(&self.whole) && letters_from(text, at + self.whole.len(), 1) == 0;
            let how = match letters_from(text, end, ENDING + 1) {
                0 => 1.0,
                _ if self.alone => return None,
                _ if as_typed() => 1.0,
                rest => {
                    if rest > ENDING {
                        LONGER
                    } else {
                        ENDED
                    }
                }
            };
            Some((at, end, how))
        })
    }
}

#[cfg(test)]
pub mod testing {
    use super::{Query, Word};

    /// "tests/test sizes/size+siz errors/error~ up!": words, what they are without their endings, one that need not be
    /// there, and one that stands alone.
    pub fn word(word: &str) -> Word {
        let (rest, alone) = word.strip_suffix('!').map_or((word, false), |rest| (rest, true));
        let (rest, weak) = rest.strip_suffix('~').map_or((rest, false), |rest| (rest, true));
        let (text, stems) = rest.split_once('/').unwrap_or((rest, rest));
        Word { text: text.into(), stems: stems.split('+').map(String::from).collect(), alone, weak }
    }

    pub fn query(words: &str) -> Query {
        Query::new(&words.split(' ').map(word).collect::<Vec<_>>()).expect("something to look for")
    }
}

#[cfg(test)]
mod tests {
    use super::testing::{query, word};
    use super::*;

    fn folded(text: &str) -> String {
        let mut out = Vec::new();
        fold(text.as_bytes(), &mut out);
        String::from_utf8(out).unwrap()
    }

    fn heard(words: &str, text: &str) -> Vec<f32> {
        let query = query(words);
        query.fit(folded(text).as_bytes()).heard[..query.len()].to_vec()
    }

    #[test]
    fn letters_are_compared_as_the_history_compares_them() {
        let all = "ÇALIŞTIR İstanbul ıIiİ Résumé ŁÓDŹ Straße Größe Пароль đăng nhập 登录 로그인 a\u{301} \u{1F989} ";
        // Wherever a letter falls in the sixty-four.
        for shift in 0..70 {
            let text = format!("{}{}", "x".repeat(shift), all.repeat(3));
            assert_eq!(folded(&text), crate::audit::fold(&text), "{shift}");
        }
        assert_eq!(folded("İNFRA ığdır"), "infra igdir");
    }

    #[test]
    fn what_is_no_text_is_a_gap_and_stops_nothing() {
        let mut out = Vec::new();
        fold(b"ab\xff\xfelogin\xc3", &mut out);
        assert_eq!(out, b"ab  login ");
        assert_eq!(query("login").fit(&out).heard[0], 1.0);
        fold(b"", &mut out);
        assert!(out.is_empty());
    }

    #[test]
    fn a_word_counts_from_where_it_begins() {
        assert_eq!(heard("test", "the tests"), [ENDED]);
        assert_eq!(heard("test", "the testament"), [LONGER]);
        assert_eq!(heard("test", "the latest contest"), [0.0]);
        assert_eq!(heard("test", "login_test.ts"), [1.0], "a name is made of words, too");
        assert_eq!(heard("login", "src/login.test.ts"), [1.0]);
        assert_eq!(heard("login", "登录login失败"), [1.0]);
        // What was typed counts as much as what is left of it.
        assert_eq!(heard("testini/test", "testini düzelt"), [1.0]);
        assert_eq!(heard("testini/test", "fix the test"), [1.0]);
        assert_eq!(heard("testini/test", "testleri düzelt"), [LONGER]);
        assert_eq!(heard("rengini/reng+renk", "renk, rengi"), [1.0], "one that is written in two ways");
        assert_eq!(heard("rengini/reng+renk", "renkler"), [ENDED]);
    }

    #[test]
    fn two_letters_are_a_word_only_by_themselves() {
        assert_eq!(heard("ci", "red on CI since"), [1.0]);
        assert_eq!(heard("ci", "a circle in the city"), [0.0]);
        assert_eq!(heard("결제", "결제를 고쳐"), [ENDED], "two Korean ones are a word like any other");
        // In Vietnamese each syllable is a word.
        assert_eq!(heard("đăng! nhập!", "đăng nhập dangerous nhapkho"), [1.0, 1.0]);
        assert_eq!(heard("đăng!", "dangerous"), [0.0]);
    }

    #[test]
    fn where_no_gaps_are_a_word_stands_anywhere() {
        assert_eq!(heard("登录", "修复登录测试"), [1.0]);
        assert_eq!(heard("ログイン", "最初のログインテスト"), [1.0]);
        // Korean has gaps, and what is hung on to a word follows it.
        assert_eq!(heard("로그인", "로그인을 고쳐"), [ENDED]);
        assert_eq!(heard("그인", "로그인을 고쳐"), [0.0]);
    }

    #[test]
    fn two_of_three_are_enough() {
        let enough = |words: &str, text: &str| {
            let query = query(words);
            query.has_enough(&query.fit(text.as_bytes()).heard)
        };
        assert!(enough("login", "login") && enough("login test", "login test") && !enough("login test", "login"));
        assert!(enough("login test button", "login test") && !enough("login test button", "test"));
        assert!(enough("a1x b1x c1x d1x", "a1x c1x d1x") && !enough("a1x b1x c1x d1x", "a1x c1x"));
        // One that says little helps, and alone is nothing.
        assert!(enough("cors error~", "the cors thing") && !enough("cors error~", "an error"));
        assert!(enough("error~", "an error") && !enough("error~", "nothing"));
        assert_eq!(query("login Login LOGİN").len(), 1, "the same one twice says nothing");
        let many: Vec<String> = (0..30).map(|n| format!("word{n}")).collect();
        assert_eq!(query(&many.join(" ")).len(), MOST_WORDS);
    }

    #[test]
    fn nothing_to_look_for_is_no_query() {
        let none = |text: &str| Query::new(&[word(text)]).is_none();
        assert!(none("") && none("  ") && none("?") && none("*") && Query::new(&[]).is_none());
        assert!(Query::new(&[Word { text: "login".into(), ..Word::default() }]).is_none());
        // A pattern is a word like any other.
        assert_eq!(heard("a.*b", "a.*b and aXXb"), [1.0]);
    }

    #[test]
    fn words_that_stand_together_say_more() {
        let far = format!("login {} test", "and so on ".repeat(80));
        let query = query("login test");
        let close = |text: &str| query.fit(folded(text).as_bytes()).close;
        assert_eq!((close("the login test"), close(&far)), (1.0, 0.5));
        let late = format!("{far}{} the test of the login", " more".repeat(100));
        let fit = query.fit(folded(&late).as_bytes());
        assert_eq!((fit.close, &late[fit.at..]), (1.0, "test of the login"), "where they stand together is the place");
    }

    #[test]
    fn a_place_is_found_again_in_the_text_it_was_folded_from() {
        for text in ["plain and only plain, login", "İIğş\u{301}ü 登录 and ÇÖĞÜŞ and then login", "login"] {
            let at = folded(text).find("login").unwrap();
            let here = unfolded(text, at);
            assert!(text[here..].contains("login") && text.find("login").unwrap() - here < 64, "{text}: {here}");
        }
        assert_eq!(unfolded("short", 400), 5);
    }

    #[test]
    fn marks_cover_the_word_as_it_stands_there() {
        let marked = |words: &str, text: &str| -> Vec<String> {
            query(words).marks(text).into_iter().map(|(range, _)| text[range].to_string()).collect()
        };
        assert_eq!(
            marked("testini/test odeme", "ÖDEME sayfasının testleri, İlk ödeme"),
            ["ÖDEME", "testleri", "ödeme"]
        );
        assert_eq!(marked("login", "the latest login, loginPage"), ["login", "loginPage"]);
        assert_eq!(marked("登录", "修复登录测试"), ["登录"]);
        assert_eq!(marked("resume", "the re\u{301}sume\u{301} of a run"), ["re\u{301}sume\u{301}"]);
        // One that lies in another is marked once.
        assert_eq!(marked("log login", "login"), ["login"]);
        let long = format!("login{}", "a".repeat(500));
        assert!(marked("login", &long)[0].len() < 60);
    }

    #[test]
    fn a_text_of_nothing_but_the_word_takes_no_time() {
        let text = "login test ".repeat(200_000);
        let began = std::time::Instant::now();
        assert_eq!(query("login test").fit(text.as_bytes()).close, 1.0);
        let text = "login ".repeat(300_000);
        assert_eq!(query("login test").fit(text.as_bytes()).close, 0.5);
        assert!(began.elapsed().as_secs() < 5, "{:?}", began.elapsed());
    }
}
