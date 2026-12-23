//! Plain text as it lies on a disk: in one of several alphabets, too long, or with a web page's markup in it.

use super::papers::{bits, Bit};

/// What the bytes from 0x80 on mean in a file from before UTF-8. Up to 0x9f this; after that the first letters
/// of Unicode, but for those that the systems of Turkey and Poland had in some of their places.
const FIRST: &str = "€\u{fffd}‚ƒ„…†‡ˆ‰Š‹Œ\u{fffd}Ž\u{fffd}\u{fffd}‘’“”•–—˜™š›œ\u{fffd}žŸ";
const TURKISH: [(u8, char); 6] = [(0xd0, 'Ğ'), (0xdd, 'İ'), (0xde, 'Ş'), (0xf0, 'ğ'), (0xfd, 'ı'), (0xfe, 'ş')];
#[rustfmt::skip]
const POLISH: [(u8, char); 16] = [
    (0x8c, 'Ś'), (0x8f, 'Ź'), (0x9c, 'ś'), (0x9f, 'ź'), (0xa3, 'Ł'), (0xa5, 'Ą'), (0xaf, 'Ż'), (0xb3, 'ł'),
    (0xb9, 'ą'), (0xbf, 'ż'), (0xc6, 'Ć'), (0xca, 'Ę'), (0xd1, 'Ń'), (0xe6, 'ć'), (0xea, 'ę'), (0xf1, 'ń'),
];
/// Those of Russia and Ukraine had others in all of them.
const CYRILLIC: &str = "ЂЃ‚ѓ„…†‡€‰Љ‹ЊЌЋЏђ‘’“”•–—\u{fffd}™љ›њќћџ\u{a0}ЎўЈ¤Ґ¦§Ё©Є«¬\u{ad}®Ї°±Ііґµ¶·ё№є»јЅѕїАБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюя";

/// The text of a file, whatever it is written in. A file from before UTF-8 doesn't say in what: most likely
/// it was made where the user is, whose language `lang` is.
pub fn decode(bytes: &[u8], lang: &str) -> String {
    let wide = |bytes: &[u8], of: fn([u8; 2]) -> u16| {
        String::from_utf16_lossy(&bytes.chunks_exact(2).map(|two| of([two[0], two[1]])).collect::<Vec<_>>())
    };
    match bytes {
        [0xef, 0xbb, 0xbf, text @ ..] => String::from_utf8_lossy(text).into_owned(),
        [0xff, 0xfe, text @ ..] => wide(text, u16::from_le_bytes),
        [0xfe, 0xff, text @ ..] => wide(text, u16::from_be_bytes),
        text => match std::str::from_utf8(text) {
            Ok(text) => text.into(),
            // Only its last letter is broken off: it was read up to there.
            Err(e) if e.error_len().is_none() => String::from_utf8_lossy(&text[..e.valid_up_to()]).into_owned(),
            Err(_) => {
                let mut upper: Vec<char> = if matches!(lang, "ru" | "uk") {
                    CYRILLIC.chars().collect()
                } else {
                    FIRST.chars().chain((0xa0..=0xff_u8).map(char::from)).collect()
                };
                let own: &[(u8, char)] = match lang {
                    "tr" => &TURKISH,
                    "pl" => &POLISH,
                    _ => &[],
                };
                for (byte, letter) in own {
                    upper[*byte as usize - 0x80] = *letter;
                }
                text.iter().map(|&b| if b < 0x80 { b as char } else { upper[b as usize - 0x80] }).collect()
            }
        },
    }
}

/// Whether a file that begins like this holds text: no zero in it, and hardly any other control character.
pub fn is_text(start: &[u8]) -> bool {
    if matches!(start, [0xff, 0xfe, ..] | [0xfe, 0xff, ..]) {
        return true;
    }
    let odd = start.iter().filter(|b| **b < 0x20 && !matches!(b, b'\t' | b'\n' | b'\r' | 0x0c | 0x1b)).count();
    !start.is_empty() && !start.contains(&0) && odd * 100 <= start.len()
}

/// At most so many bytes of `text`, up to the end of a line where there is one near. The rest is gone, and `true` says so.
pub fn cut(mut text: String, most: usize) -> (String, bool) {
    if text.len() <= most {
        return (text, false);
    }
    let mut end = most;
    while !text.is_char_boundary(end) {
        end -= 1;
    }
    let line = text[..end].rfind('\n').filter(|at| *at > end - end / 8);
    text.truncate(line.unwrap_or(end));
    (text, true)
}

/// `&amp;` and its like as the characters they stand for. One that isn't known stays as it is.
pub fn unescape(text: &str) -> String {
    const NAMED: [(&str, &str); 22] = [
        ("amp", "&"),
        ("lt", "<"),
        ("gt", ">"),
        ("quot", "\""),
        ("apos", "'"),
        ("nbsp", " "),
        ("shy", ""),
        ("euro", "€"),
        ("pound", "£"),
        ("copy", "©"),
        ("reg", "®"),
        ("hellip", "…"),
        ("mdash", "—"),
        ("ndash", "–"),
        ("lsquo", "‘"),
        ("rsquo", "’"),
        ("ldquo", "“"),
        ("rdquo", "”"),
        ("bull", "•"),
        ("middot", "·"),
        ("deg", "°"),
        ("times", "×"),
    ];
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = rest.find('&') {
        out.push_str(&rest[..at]);
        rest = &rest[at..];
        let end = rest.char_indices().take(12).find(|(_, c)| *c == ';').map(|(end, _)| end);
        let known = end.and_then(|end| {
            let name = &rest[1..end];
            let number = name.strip_prefix('#').map(|n| match n.strip_prefix(['x', 'X']) {
                Some(hex) => u32::from_str_radix(hex, 16),
                None => n.parse(),
            });
            match number {
                Some(n) => n.ok().and_then(char::from_u32).map(String::from),
                None => NAMED.iter().find(|(known, _)| *known == name).map(|(_, c)| c.to_string()),
            }
        });
        match (known, end) {
            (Some(known), Some(end)) => {
                out.push_str(&known);
                rest = &rest[end + 1..];
            }
            _ => {
                out.push('&');
                rest = &rest[1..];
            }
        }
    }
    out.push_str(rest);
    out
}

/// Elements that hold nothing for a reader, and no markup either: what stands in them would only confuse.
const SILENT: [&str; 6] = ["head", "script", "style", "template", "noscript", "svg"];
/// Those that begin a line of their own.
const LINES: [&str; 26] = [
    "address",
    "article",
    "blockquote",
    "br",
    "dd",
    "div",
    "dl",
    "dt",
    "footer",
    "form",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "header",
    "hr",
    "li",
    "ol",
    "p",
    "pre",
    "section",
    "table",
    "tr",
    "ul",
];

/// What a web page says, without its markup: a line to a paragraph, a row, a heading or an item.
pub fn page(html: &str) -> String {
    let html = without_silent(html);
    let mut said = String::new();
    for bit in bits(&html) {
        match bit {
            Bit::Text(text) => {
                // Lines and blanks in the source are one blank on the page.
                let edge = |c: Option<char>| c.is_some_and(char::is_whitespace);
                let words = text.split_whitespace().collect::<Vec<_>>().join(" ");
                if edge(text.chars().next()) {
                    said.push(' ');
                }
                said.push_str(&unescape(&words));
                if !words.is_empty() && edge(text.chars().next_back()) {
                    said.push(' ');
                }
            }
            Bit::Close(name) if ["td", "th"].iter().any(|cell| name.eq_ignore_ascii_case(cell)) => said.push('\t'),
            Bit::Open(name, ..) | Bit::Close(name) if LINES.iter().any(|line| name.eq_ignore_ascii_case(line)) => {
                said.push('\n');
            }
            _ => {}
        }
    }
    let mut out = String::new();
    for line in said.lines().map(str::trim) {
        if !line.is_empty() {
            out.push_str(line);
            out.push('\n');
        }
    }
    out.trim_end().to_string()
}

fn without_silent(html: &str) -> String {
    let low = html.to_ascii_lowercase();
    let (mut out, mut at) = (String::new(), 0);
    while let Some(tag) = low[at..].find('<').map(|n| at + n) {
        let begins = |name: &&&str| {
            let rest = low[tag + 1..].strip_prefix(**name);
            rest.is_some_and(|rest| !rest.starts_with(|c: char| c.is_ascii_alphanumeric()))
        };
        let Some(name) = SILENT.iter().find(begins) else {
            out.push_str(&html[at..=tag]);
            at = tag + 1;
            continue;
        };
        out.push_str(&html[at..tag]);
        let end =
            low[tag..].find(&format!("</{name}")).and_then(|end| Some(tag + end + low[tag + end..].find('>')? + 1));
        at = end.unwrap_or(html.len());
    }
    out.push_str(&html[at..]);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_text_is_read_in_whatever_it_was_written() {
        assert_eq!(decode("Ödeme günü: 15 Ocak €".as_bytes(), "tr"), "Ödeme günü: 15 Ocak €");
        assert_eq!(decode(b"\xef\xbb\xbfAd;Tutar", "tr"), "Ad;Tutar");
        assert_eq!(decode(b"\xff\xfeA\0\x1f\x01", "tr"), "Ağ");
        assert_eq!(decode(b"\xfe\xff\0A\x01\x1f", "tr"), "Ağ");
        // A table that Excel saved as CSV on a Turkish, a Polish, a Russian and a German computer.
        assert_eq!(
            decode(b"\xdeubat;\xd6deme;\xddstanbul;\xe7ift\xe7i;\xf0;\xfd;84,20 \x80", "tr"),
            "Şubat;Ödeme;İstanbul;çiftçi;ğ;ı;84,20 €"
        );
        assert_eq!(decode(b"Za\xbf\xf3\xb3\xe6 g\xea\x9cl\xb9 ja\x9f\xf1", "pl"), "Zażółć gęślą jaźń");
        assert_eq!(decode(b"\xd1\xf7\xb8\xf2 \xe7\xe0 \xb3 \xbf", "uk"), "Счёт за і ї");
        assert_eq!(decode(b"Stra\xdfe; \x84Gr\xfc\xdfe\x93", "de"), "Straße; „Grüße“");
        assert_eq!(
            decode("kesik ş".as_bytes().split_last().unwrap().1, "tr"),
            "kesik ",
            "read up to the middle of a letter"
        );
        assert_eq!((FIRST.chars().count(), CYRILLIC.chars().count()), (32, 128));
    }

    #[test]
    fn a_picture_is_no_text() {
        assert!(is_text("Notlar\r\n\t- süt".as_bytes()) && is_text(b"\xff\xfeA\0"));
        assert!(!is_text(b"") && !is_text(b"MZ\x90\0\x03\0\0\0") && !is_text(b"\x01\x02\x03\x04 binary"));
    }

    #[test]
    fn a_long_text_ends_at_the_end_of_a_line() {
        assert_eq!(cut("short".into(), 5), ("short".into(), false));
        let long = "ğüş ".repeat(10) + "\n" + &"x".repeat(100);
        assert_eq!(cut(long.clone(), 75), ("ğüş ".repeat(10), true));
        assert_eq!(cut(long, 9).0, "ğüş ğ", "never in the middle of a letter");
    }

    #[test]
    fn a_page_is_what_a_reader_sees_of_it() {
        let html = "<!doctype html><html><head><title>x</title><style>p{color:red}</style></head><body><header>Bank</header>
            <script>if (a < b) document.write('<p>no</p>')</script><h1>Your   bill</h1>\n<p>You owe <b>84,20&nbsp;&euro;</b>
            &amp; more.<br>Pay by 15&#46; January</p><table><tr><td>Power</td><td>84,20</td></tr></table><p title='a > b'>5 < 6 &unknown; <a href=x>here</a></body>";
        assert_eq!(
            page(html),
            "Bank\nYour bill\nYou owe 84,20 € & more.\nPay by 15. January\nPower\t84,20\n5 < 6 &unknown; here"
        );
        assert_eq!(page("<script>never ends"), "");
        assert_eq!(page("no markup at all"), "no markup at all");
    }

    #[test]
    fn signs_are_said_by_name_or_number() {
        assert_eq!(
            unescape("a &lt;b&gt; &amp;amp; &#x20AC; &#8364; &quot;&apos; &no such; &"),
            "a <b> &amp; € € \"' &no such; &"
        );
        assert_eq!(unescape("&#xD800; &#99999999999;"), "&#xD800; &#99999999999;");
    }
}
