//! The words in a document that an office program made: Word, PowerPoint and Excel since 2007, and
//! LibreOffice's own. Each is a ZIP file with XML in it, of which only the text is taken, one line to a
//! paragraph or a row. What was crossed out, commented or is a formula stays out.

use std::io::Read;

use flate2::read::DeflateDecoder;

use super::plain::unescape;

/// No part of a document is unpacked further than this: a small file can hold a mountain of blanks.
const MOST: u64 = 24 * 1024 * 1024;
/// More text than this nobody asks for (`given::MOST_TEXT` goes along). Read on, a table of a few kilobytes
/// whose every cell names the same long text would fill the memory.
const ENOUGH: usize = 400_000;

/// The endings of the documents that are read here.
pub const ENDINGS: [&str; 9] = ["docx", "docm", "dotx", "pptx", "xlsx", "xlsm", "odt", "odp", "ods"];

/// The text of a document. None: it isn't one, or it is locked with a password.
pub fn text(file: &[u8], ending: &str) -> Option<String> {
    let zip = Zip::open(file)?;
    let mut out = Sheet::default();
    match ending {
        "docx" | "docm" | "dotx" => {
            // Who a letter is from often stands in its head only.
            for name in zip.all("word/header", ".xml") {
                word(&zip.part(&name)?, &mut out);
            }
            word(&zip.part("word/document.xml")?, &mut out);
            for name in zip.all("word/footer", ".xml").into_iter().chain(zip.all("word/footnotes", ".xml")) {
                word(&zip.part(&name)?, &mut out);
            }
        }
        "pptx" => {
            for name in zip.all("ppt/slides/slide", ".xml") {
                word(&zip.part(&name)?, &mut out);
                out.end();
            }
        }
        "xlsx" | "xlsm" => table(&zip, &mut out)?,
        _ => {
            for (name, within) in
                [("styles.xml", "style:header"), ("content.xml", "office:body"), ("styles.xml", "style:footer")]
            {
                open_document(&zip.part(name).unwrap_or_default(), within, &mut out);
            }
        }
    }
    Some(out.done())
}

// ── The page it is written on ────────────────────────────────────────────────

/// Lines as they come: a paragraph ends one, a cell's end is a tab, and nothing is ever empty twice.
#[derive(Default)]
struct Sheet(String);

impl Sheet {
    fn is_full(&self) -> bool {
        self.0.len() > ENOUGH
    }

    fn end(&mut self) {
        let blank = self.0.is_empty() || self.0.ends_with("\n\n");
        if !blank {
            self.0.push('\n');
        }
    }

    /// A cell's paragraphs stand on one line, with a tab behind them.
    fn cell(&mut self) {
        while self.0.ends_with('\n') {
            self.0.pop();
        }
        self.0.push('\t');
    }

    fn row(&mut self) {
        while self.0.ends_with(['\t', ' ']) {
            self.0.pop();
        }
        self.0.push('\n');
    }

    fn done(self) -> String {
        self.0.trim().to_string()
    }
}

/// Word's and PowerPoint's: text stands in `t` alone.
fn word(xml: &str, out: &mut Sheet) {
    let (mut here, mut twice) = (false, 0);
    for bit in bits(xml) {
        if out.is_full() {
            return;
        }
        match bit {
            // What an older Word shows in place of a text box is the same text once more.
            Bit::Open("mc:Fallback", _, false) => twice += 1,
            Bit::Close("mc:Fallback") => twice -= 1,
            _ if twice > 0 => {}
            Bit::Open("w:t" | "a:t", _, false) => here = true,
            Bit::Close("w:t" | "a:t") => here = false,
            Bit::Text(text) if here => out.0.push_str(&unescape(text)),
            Bit::Open("w:tab", _, _) => out.0.push('\t'),
            Bit::Open("w:br" | "w:cr" | "a:br", _, _) => out.0.push('\n'),
            Bit::Close("w:p" | "a:p") => out.end(),
            Bit::Close("w:tc" | "a:tc") => out.cell(),
            Bit::Close("w:tr" | "a:tr") => out.row(),
            _ => {}
        }
    }
}

/// LibreOffice's: text stands between the tags of its paragraphs. Only what is `within` counts.
fn open_document(xml: &str, within: &str, out: &mut Sheet) {
    let (mut inside, mut paragraphs, mut left_out) = (0, 0, 0);
    for bit in bits(xml) {
        if out.is_full() {
            return;
        }
        match bit {
            Bit::Open(name, _, false) if name == within => inside += 1,
            Bit::Close(name) if name == within => inside -= 1,
            Bit::Open("text:tracked-changes" | "office:annotation", _, false) => left_out += 1,
            Bit::Close("text:tracked-changes" | "office:annotation") => left_out -= 1,
            _ if inside == 0 || left_out > 0 => {}
            Bit::Open("text:p" | "text:h", _, false) => paragraphs += 1,
            Bit::Close("text:p" | "text:h") => {
                paragraphs -= 1;
                out.end();
            }
            Bit::Text(text) if paragraphs > 0 => out.0.push_str(&unescape(text)),
            Bit::Open("text:tab", _, _) => out.0.push('\t'),
            Bit::Open("text:line-break", _, _) => out.0.push('\n'),
            Bit::Open("text:s", attributes, _) => {
                let many = attribute(attributes, "text:c").and_then(|n| n.parse().ok()).unwrap_or(1);
                out.0.extend(std::iter::repeat_n(' ', 200.min(many)));
            }
            Bit::Close("table:table-cell") => out.cell(),
            Bit::Close("table:table-row") => out.row(),
            _ => {}
        }
    }
}

/// Excel's: a cell names its text by a number, and a day is a number with a format.
fn table(zip: &Zip, out: &mut Sheet) -> Option<()> {
    let mut texts: Vec<String> = Vec::new();
    for bit in bits(&zip.part("xl/sharedStrings.xml").unwrap_or_default()) {
        match bit {
            Bit::Open("si", ..) => texts.push(String::new()),
            Bit::Text(text) => {
                if let Some(last) = texts.last_mut() {
                    last.push_str(&unescape(text));
                }
            }
            _ => {}
        }
    }
    let days = day_formats(&zip.part("xl/styles.xml").unwrap_or_default());
    for name in zip.all("xl/worksheets/sheet", ".xml") {
        let (mut kind, mut style, mut here, mut value) = ("", 0, false, String::new());
        for bit in bits(&zip.part(&name)?) {
            if out.is_full() {
                return Some(());
            }
            match bit {
                Bit::Open("c", attributes, _) => {
                    kind = match attribute(attributes, "t") {
                        Some("s") => "s",
                        Some("str" | "inlineStr" | "e") => "text",
                        _ => "number",
                    };
                    style = attribute(attributes, "s").and_then(|s| s.parse().ok()).unwrap_or(0);
                }
                Bit::Open("v" | "t", _, false) => here = true,
                Bit::Close("v" | "t") => here = false,
                Bit::Text(text) if here => value.push_str(&unescape(text)),
                Bit::Close("c") => {
                    let day = days.get(style).copied().unwrap_or(false);
                    match kind {
                        "s" => out.0.push_str(value.parse().ok().and_then(|n: usize| texts.get(n)).map_or("", |t| t)),
                        "number" if day => out.0.push_str(&day_of(&value).unwrap_or_else(|| value.clone())),
                        _ => out.0.push_str(&value),
                    }
                    value.clear();
                    out.cell();
                }
                Bit::Close("row") => out.row(),
                _ => {}
            }
        }
        out.end();
    }
    Some(())
}

/// For each style of a workbook's cells whether it shows a day or a time.
fn day_formats(styles: &str) -> Vec<bool> {
    let mut own = Vec::new();
    let mut all = Vec::new();
    let mut cells = false;
    for bit in bits(styles) {
        match bit {
            Bit::Open("numFmt", a, _) => {
                let letters = bare(&attribute(a, "formatCode").map(unescape).unwrap_or_default());
                if letters.contains(['d', 'y']) || letters.contains("h:") || letters.contains("mm:") {
                    own.push(attribute(a, "numFmtId").unwrap_or_default().to_string());
                }
            }
            Bit::Open("cellXfs", ..) => cells = true,
            Bit::Close("cellXfs") => cells = false,
            Bit::Open("xf", a, _) if cells => {
                let id = attribute(a, "numFmtId").unwrap_or_default();
                all.push(matches!(id.parse(), Ok(14..=22 | 45..=47)) || own.iter().any(|o| o == id));
            }
            _ => {}
        }
    }
    all
}

/// A format without its quoted words, its colours and currencies in brackets, and what is escaped.
fn bare(format: &str) -> String {
    let mut out = String::new();
    let mut chars = format.chars();
    while let Some(c) = chars.next() {
        match c {
            '"' => drop(chars.by_ref().find(|c| *c == '"')),
            '[' => drop(chars.by_ref().find(|c| *c == ']')),
            '\\' => drop(chars.next()),
            c => out.push(c.to_ascii_lowercase()),
        }
    }
    out
}

/// Excel counts the days from the end of 1899: "46010.5" is noon of 19 December 2025.
fn day_of(serial: &str) -> Option<String> {
    let n: f64 = serial.parse().ok()?;
    if !(0.0..2_958_466.0).contains(&n) {
        return None;
    }
    let minutes = (n.fract() * 1440.0).round() as u32;
    let (day, minutes) = if minutes == 1440 { (n.trunc() as i64 + 1, 0) } else { (n.trunc() as i64, minutes) };
    let clock = format!("{:02}:{:02}", minutes / 60, minutes % 60);
    if day == 0 {
        return Some(clock);
    }
    // Days from 1 March of the year 0, by which leap days come last (Howard Hinnant's way).
    let z = day - 25_569 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let (d, m) = (doy - (153 * mp + 2) / 5 + 1, if mp < 10 { mp + 3 } else { mp - 9 });
    let date = format!("{:04}-{m:02}-{d:02}", yoe + era * 400 + i64::from(m <= 2));
    Some(if minutes == 0 { date } else { format!("{date} {clock}") })
}

// ── XML ──────────────────────────────────────────────────────────────────────

/// A piece of markup: a tag with its attributes (`true`: it closes itself), the end of one, or what stands between.
#[derive(Debug, PartialEq)]
pub enum Bit<'a> {
    Open(&'a str, &'a str, bool),
    Close(&'a str),
    Text(&'a str),
}

/// The pieces of `xml`, in their order. What it can't make sense of ends it.
pub fn bits(xml: &str) -> impl Iterator<Item = Bit<'_>> {
    let mut rest = xml;
    std::iter::from_fn(move || loop {
        if rest.is_empty() {
            return None;
        }
        let Some(tag) = rest.strip_prefix('<') else {
            let end = rest.find('<').unwrap_or(rest.len());
            let (text, more) = rest.split_at(end);
            rest = more;
            return Some(Bit::Text(text));
        };
        // "5 < 6" is no tag.
        if !tag.starts_with(|c: char| c.is_alphabetic() || matches!(c, '/' | '!' | '?')) {
            rest = tag;
            return Some(Bit::Text("<"));
        }
        // Comments, declarations, and text that is nothing but text.
        for (from, to) in [("!--", "-->"), ("![CDATA[", "]]>"), ("?", "?>"), ("!", ">")] {
            if let Some(inside) = tag.strip_prefix(from) {
                let end = inside.find(to).unwrap_or(inside.len());
                rest = inside.get(end + to.len()..).unwrap_or("");
                if from == "![CDATA[" {
                    return Some(Bit::Text(&inside[..end]));
                }
                break;
            }
        }
        if tag.starts_with(['!', '?']) {
            continue;
        }
        // A ">" in quotes ends no tag.
        let mut quote = None;
        let end = tag.find(|c| match (quote, c) {
            (Some(q), c) if c == q => {
                quote = None;
                false
            }
            (None, '"' | '\'') => {
                quote = Some(c);
                false
            }
            (None, '>') => true,
            _ => false,
        });
        let end = end.or_else(|| tag.find('>'))?;
        rest = &tag[end + 1..];
        let inside = &tag[..end];
        if let Some(name) = inside.strip_prefix('/') {
            return Some(Bit::Close(name.trim()));
        }
        let (inside, whole) = inside.strip_suffix('/').map_or((inside, false), |inside| (inside, true));
        let (name, attributes) = inside.split_once(|c: char| c.is_whitespace()).unwrap_or((inside, ""));
        return Some(Bit::Open(name, attributes, whole));
    })
}

/// The value of an attribute, as it is written.
fn attribute<'a>(attributes: &'a str, name: &str) -> Option<&'a str> {
    let mut rest = attributes;
    while let Some((key, more)) = rest.split_once('=') {
        let more = more.trim_start();
        let quote = more.chars().next().filter(|c| matches!(c, '"' | '\''))?;
        let (value, after) = more[1..].split_once(quote)?;
        if key.trim() == name {
            return Some(value);
        }
        rest = after;
    }
    None
}

// ── ZIP ──────────────────────────────────────────────────────────────────────

struct Zip<'a> {
    file: &'a [u8],
    /// Name, how it is packed (0: not at all, 8: deflated), where its header is and how long it is packed.
    parts: Vec<(String, u16, usize, usize)>,
}

fn u16_at(file: &[u8], at: usize) -> Option<usize> {
    Some(u16::from_le_bytes(file.get(at..at + 2)?.try_into().ok()?) as usize)
}

fn u32_at(file: &[u8], at: usize) -> Option<usize> {
    Some(u32::from_le_bytes(file.get(at..at + 4)?.try_into().ok()?) as usize)
}

impl<'a> Zip<'a> {
    /// Reads the list at the end of the file.
    fn open(file: &'a [u8]) -> Option<Zip<'a>> {
        let last = file.len().checked_sub(22)?;
        let end = (last.saturating_sub(0xffff)..=last).rev().find(|&at| file[at..].starts_with(b"PK\x05\x06"))?;
        let (many, mut at) = (u16_at(file, end + 10)?, u32_at(file, end + 16)?);
        let mut parts = Vec::new();
        for _ in 0..many {
            if !file.get(at..)?.starts_with(b"PK\x01\x02") {
                return None;
            }
            let (name, extra, note) = (u16_at(file, at + 28)?, u16_at(file, at + 30)?, u16_at(file, at + 32)?);
            let called = String::from_utf8_lossy(file.get(at + 46..at + 46 + name)?).into_owned();
            // One that is locked can't be read.
            if u16_at(file, at + 8)? & 1 == 0 {
                parts.push((called, u16_at(file, at + 10)? as u16, u32_at(file, at + 42)?, u32_at(file, at + 20)?));
            }
            at += 46 + name + extra + note;
        }
        Some(Zip { file, parts })
    }

    /// One of its files, as text.
    fn part(&self, name: &str) -> Option<String> {
        let (_, how, at, long) = self.parts.iter().find(|(called, ..)| called == name)?;
        self.file.get(*at..)?.starts_with(b"PK\x03\x04").then_some(())?;
        let from = at + 30 + u16_at(self.file, at + 26)? + u16_at(self.file, at + 28)?;
        let packed = self.file.get(from..from.checked_add(*long)?)?;
        let mut bytes = Vec::new();
        match how {
            0 => bytes.extend_from_slice(packed),
            8 => drop(DeflateDecoder::new(packed).take(MOST).read_to_end(&mut bytes).ok()?),
            _ => return None,
        }
        Some(super::plain::decode(&bytes, "en"))
    }

    /// Those that are called `from`, a number and `to`: by that number.
    fn all(&self, from: &str, to: &str) -> Vec<String> {
        let number = |name: &str| -> Option<u32> {
            let middle = name.strip_prefix(from)?.strip_suffix(to)?;
            if middle.is_empty() {
                Some(0)
            } else {
                middle.parse().ok()
            }
        };
        let mut all: Vec<(u32, &String)> =
            self.parts.iter().filter_map(|(name, ..)| Some((number(name)?, name))).collect();
        all.sort_unstable();
        all.into_iter().map(|(_, name)| name.clone()).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    /// A ZIP file as an office program writes it: the first part unpacked, the others deflated.
    fn zip(parts: &[(&str, &str)]) -> Vec<u8> {
        let (mut file, mut list) = (Vec::new(), Vec::new());
        for (i, (name, text)) in parts.iter().enumerate() {
            let packed = if i == 0 {
                text.as_bytes().to_vec()
            } else {
                let mut to = flate2::write::DeflateEncoder::new(Vec::new(), flate2::Compression::default());
                to.write_all(text.as_bytes()).unwrap();
                to.finish().unwrap()
            };
            let at = file.len() as u32;
            let how = if i == 0 { 0u16 } else { 8 };
            let sizes = [packed.len() as u32, text.len() as u32];
            let mut same = Vec::new();
            for n in [20u16, 0, how, 0, 0] {
                same.extend(n.to_le_bytes());
            }
            same.extend(0u32.to_le_bytes());
            same.extend(sizes.iter().flat_map(|n| n.to_le_bytes()));
            same.extend((name.len() as u16).to_le_bytes());
            file.extend(b"PK\x03\x04");
            file.extend(&same);
            file.extend(3u16.to_le_bytes());
            file.extend(name.as_bytes());
            file.extend(b"xyz");
            file.extend(packed);
            list.extend(b"PK\x01\x02\x14\x00");
            list.extend(&same);
            list.extend([0u8; 12]);
            list.extend(at.to_le_bytes());
            list.extend(name.as_bytes());
        }
        let at = file.len() as u32;
        file.extend(&list);
        file.extend(b"PK\x05\x06\0\0\0\0");
        file.extend([parts.len() as u16; 2].iter().flat_map(|n| n.to_le_bytes()));
        file.extend((list.len() as u32).to_le_bytes());
        file.extend(at.to_le_bytes());
        file.extend(4u16.to_le_bytes());
        file.extend(b"note");
        file
    }

    #[test]
    fn a_letter_from_word_reads_as_it_was_written() {
        let body = r#"<?xml version="1.0"?><w:document><w:body>
            <w:p><w:r><w:t xml:space="preserve">Dear Mr </w:t></w:r><w:r><w:t>Polat,</w:t></w:r></w:p>
            <w:p/><w:p><w:r><w:t>you owe us 84,20 &#8364; &amp; more</w:t><w:tab/><w:t>by</w:t><w:br/><w:t>15 January.</w:t></w:r></w:p>
            <w:p><w:r><w:delText>crossed out</w:delText><w:instrText>PAGE \* MERGEFORMAT</w:instrText></w:r></w:p>
            <mc:AlternateContent><mc:Choice><w:p><w:t>In a box</w:t></w:p></mc:Choice><mc:Fallback><w:p><w:t>In a box</w:t></w:p></mc:Fallback></mc:AlternateContent>
            <w:tbl><w:tr><w:tc><w:p><w:t>Item</w:t></w:p></w:tc><w:tc><w:p><w:t>Price</w:t></w:p></w:tc></w:tr>
            <w:tr><w:tc><w:p><w:t>Power</w:t></w:p></w:tc><w:tc><w:p><w:t>84,20</w:t></w:p></w:tc></w:tr></w:tbl></w:body></w:document>"#;
        let head = "<w:hdr><w:p><w:t>Stadtwerke Musterstadt</w:t></w:p></w:hdr>";
        let file = zip(&[("[Content_Types].xml", "<x/>"), ("word/document.xml", body), ("word/header1.xml", head)]);
        assert_eq!(
            text(&file, "docx").unwrap(),
            "Stadtwerke Musterstadt\nDear Mr Polat,\nyou owe us 84,20 € & more\tby\n15 January.\n\nIn a box\nItem\tPrice\nPower\t84,20"
        );
    }

    #[test]
    fn libreoffice_and_slides_are_read_too() {
        let content = r#"<office:document-content><office:automatic-styles><text:p>no text</text:p></office:automatic-styles><office:body>
            <text:tracked-changes><text:deletion><text:p>gone</text:p></text:deletion></text:tracked-changes>
            <text:h>Lease</text:h><text:p>Rent:<text:s text:c="2"/><text:span>850&#x20AC;</text:span><office:annotation><text:p>check this</text:p></office:annotation></text:p>
            <table:table-row><table:table-cell><text:p>a</text:p></table:table-cell><table:table-cell><text:p>b</text:p></table:table-cell></table:table-row></office:body></office:document-content>"#;
        let styles = "<office:master-styles><style:header><text:p>From the landlord</text:p></style:header></office:master-styles>";
        let file = zip(&[("mimetype", "x"), ("content.xml", content), ("styles.xml", styles)]);
        assert_eq!(text(&file, "odt").unwrap(), "From the landlord\nLease\nRent:  850€\na\tb");
        let slide = |t: &str| format!("<p:sld><a:p><a:r><a:t>{t}</a:t></a:r></a:p></p:sld>");
        let (one, two, ten) = (slide("one"), slide("two"), slide("ten"));
        let file = zip(&[
            ("x", ""),
            ("ppt/slides/slide10.xml", &ten),
            ("ppt/slides/slide2.xml", &two),
            ("ppt/slides/slide1.xml", &one),
        ]);
        assert_eq!(text(&file, "pptx").unwrap(), "one\n\ntwo\n\nten", "in the order they are shown");
    }

    #[test]
    fn a_table_has_its_words_and_its_days() {
        let sheet = r#"<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
            <row r="2"><c r="A2" s="1"><v>46010</v></c><c r="B2" s="0"><f>SUM(B3:B9)</f><v>84.2</v></c><c r="C2" t="inlineStr"><is><t>paid</t></is></c></row>
            <row r="3"><c r="A3" s="2"><v>46010.75</v></c><c r="B3" s="3"><v>12</v></c></row></sheetData></worksheet>"#;
        let texts = "<sst><si><t>Day</t></si><si><r><t>Amount </t></r><r><t>in €</t></r></si></sst>";
        let styles = r##"<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd\.mm\.yyyy\ hh:mm"/><numFmt numFmtId="165" formatCode="#,##0.00\ &quot;days&quot;[Red]"/></numFmts>
            <cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>"##;
        let file = zip(&[
            ("x", ""),
            ("xl/sharedStrings.xml", texts),
            ("xl/styles.xml", styles),
            ("xl/worksheets/sheet1.xml", sheet),
        ]);
        assert_eq!(text(&file, "xlsx").unwrap(), "Day\tAmount in €\n2025-12-19\t84.2\tpaid\n2025-12-19 18:00\t12");
        assert_eq!(day_of("1").as_deref(), Some("1899-12-31"));
        assert_eq!((day_of("60.99999").as_deref(), day_of("0.5").as_deref()), (Some("1900-03-01"), Some("12:00")));
        assert_eq!((day_of("-3"), day_of("many")), (None, None));
    }

    #[test]
    fn whatever_isnt_one_is_nothing() {
        let good = zip(&[("x", ""), ("word/document.xml", "<w:p><w:t>hello</w:t></w:p>")]);
        assert_eq!(text(&good, "docx").as_deref(), Some("hello"));
        for end in 0..good.len() {
            // Cut anywhere it is refused, or read as far as it goes; it never ends the program.
            let _ = text(&good[..end], "docx");
        }
        for (i, n) in (0..good.len()).flat_map(|i| [(i, 0xff), (i, 0)]) {
            let mut broken = good.clone();
            broken[i] = n;
            let _ = text(&broken, "docx");
        }
        assert!(text(b"", "docx").is_none() && text(b"\xd0\xcf\x11\xe0 an old .doc", "docx").is_none());
        assert_eq!(
            bits("<a b='1>2'/>x<!-- <c> --><d").collect::<Vec<_>>(),
            [Bit::Open("a", "b='1>2'", true), Bit::Text("x")]
        );
    }

    /// Two gigabytes of text in a few kilobytes: every cell names the same long one.
    #[test]
    fn a_mountain_of_text_is_left_after_its_foot() {
        let texts = format!("<sst><si><t>{}</t></si></sst>", "a".repeat(100_000));
        let sheet = format!("<sheetData><row>{}</row></sheetData>", r#"<c t="s"><v>0</v></c>"#.repeat(20_000));
        let file = zip(&[("x", ""), ("xl/sharedStrings.xml", &texts), ("xl/worksheets/sheet1.xml", &sheet)]);
        assert!(file.len() < 20_000);
        let read = text(&file, "xlsx").unwrap();
        assert!((ENOUGH..ENOUGH + 200_000).contains(&read.len()), "{}", read.len());
    }

    /// Real files: `NOBI_PAPERS=/a/folder cargo test -- --ignored real_papers --nocapture`.
    #[test]
    #[ignore = "reads a folder of documents"]
    fn real_papers() {
        for entry in std::fs::read_dir(std::env::var("NOBI_PAPERS").unwrap()).unwrap().flatten() {
            let path = entry.path();
            if path.is_dir() {
                continue;
            }
            let ending = path.extension().unwrap_or_default().to_string_lossy().to_lowercase();
            let read = text(&std::fs::read(&path).unwrap(), &ending);
            println!(
                "== {}: {}\n{}",
                path.display(),
                read.as_ref().map_or(0, |t| t.len()),
                read.unwrap_or_default().chars().take(700).collect::<String>()
            );
        }
    }
}
