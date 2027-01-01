//! What the user gives the mascot: a file dropped on it or on its bubble, picked in a dialog or pasted, or one
//! from the shelf. The bubble opens and says what came (`src/talk/given.ts`). What is dropped on the island goes
//! on the shelf (`shelf`), or along with the message that is being written there (`launch/files.rs`, `enclosed`).
//!
//! It goes to whoever answers (`mind`) when something is asked about it, and to nobody else, and is neither
//! copied nor kept: Nobi remembers where the last one lies, until the next one comes or the bubble has been
//! closed for a while. The page gets a number for it, its name, its size and its kind, and never learns
//! where it lies.

#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
mod copied;
mod papers;
mod plain;
pub mod words;

use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::{Mutex, PoisonError};

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Serialize;
use serde_json::Value;
use tauri::ipc::Response;
use tauri::{AppHandle, DragDropEvent, Emitter, Manager, WebviewWindow, WindowEvent};

use crate::i18n::pick;
use crate::mind::Attached;
use crate::redact::{redact, MASK};
use crate::{buddy, enclosed, island, launch, shelf, talk};
pub(crate) use copied::Copied;

/// The most of a text that goes along with a question, in bytes (`MOST_TEXT` in src/core/given.ts).
pub const MOST_TEXT: usize = 90_000;
/// A PDF grows by a third on its way, and Claude Code takes 10 MB (`MOST_PDF` there).
const MOST_PDF: u64 = 7_000_000;
/// Pictures are made small by the page, and of a document only the words count.
const MOST_FILE: u64 = 50_000_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Picture,
    Pdf,
    /// Whatever has words in it: a letter from Word, a table, notes, a saved web page.
    Text,
    Folder,
    /// Nothing the mascot can read.
    Other,
}

/// Pictures by their ending, and what a page has to be told they are. Whether it can show them is up to the
/// system: HEIC only on a Mac.
const PICTURES: [(&str, &str); 14] = [
    ("png", "image/png"),
    ("jpg", "image/jpeg"),
    ("jpeg", "image/jpeg"),
    ("jfif", "image/jpeg"),
    ("gif", "image/gif"),
    ("webp", "image/webp"),
    ("bmp", "image/bmp"),
    ("svg", "image/svg+xml"),
    ("avif", "image/avif"),
    ("heic", "image/heic"),
    ("heif", "image/heif"),
    ("tif", "image/tiff"),
    ("tiff", "image/tiff"),
    ("ico", "image/x-icon"),
];
const PAGES: [&str; 3] = ["html", "htm", "xhtml"];
/// Known by their ending, without a look at what is in them: a file that lies in a cloud isn't fetched for that.
const TEXTS: [&str; 8] = ["txt", "md", "markdown", "csv", "tsv", "log", "json", "xml"];
const UNREADABLE: [&str; 20] = [
    "doc", "xls", "ppt", "msg", "zip", "rar", "7z", "gz", "tar", "exe", "msi", "dmg", "iso", "mp3", "m4a", "wav",
    "mp4", "mov", "mkv", "psd",
];

struct Given {
    number: String,
    path: PathBuf,
    kind: Kind,
}

static GIVEN: Mutex<Option<Given>> = Mutex::new(None);

/// What the page hears of it.
#[derive(Serialize)]
struct Told<'a> {
    id: &'a str,
    name: String,
    kind: Kind,
    size: u64,
    /// So many more came with it.
    more: usize,
}

fn ending(path: &Path) -> String {
    path.extension().unwrap_or_default().to_string_lossy().to_lowercase()
}

/// What a file is by its ending. Unknown: whatever reads like text is some, as notes without an ending, a
/// program's source or a list of appointments do. `start`: how it begins; nothing when that can't be read.
fn kind(ending: &str, start: impl FnOnce() -> Vec<u8>) -> Kind {
    let is = |list: &[&str]| list.contains(&ending);
    if PICTURES.iter().any(|(known, _)| *known == ending) {
        Kind::Picture
    } else if ending == "pdf" {
        Kind::Pdf
    } else if is(&papers::ENDINGS) || is(&PAGES) || is(&TEXTS) || (!is(&UNREADABLE) && plain::is_text(&start())) {
        Kind::Text
    } else {
        Kind::Other
    }
}

fn kind_of(path: &Path) -> Kind {
    if path.is_dir() {
        return Kind::Folder;
    }
    kind(&ending(path), || {
        let mut start = Vec::new();
        let _ = std::fs::File::open(path).map(|file| file.take(4096).read_to_end(&mut start));
        start
    })
}

// ── It comes ─────────────────────────────────────────────────────────────────

/// Where a file can be dropped.
const WINDOWS: [&str; 3] = [buddy::LABEL, island::WINDOW_LABEL, talk::LABEL];
/// Over which of them one is being held, a bit for each: on the way from one to the next, the first may say
/// that it is gone after the second has said that it is there.
static OVER: AtomicU8 = AtomicU8::new(0);

/// Hears of files over a window and dropped on it.
pub fn watch(win: &WebviewWindow) {
    let (app, label) = (win.app_handle().clone(), win.label().to_string());
    win.on_window_event(move |event| {
        let WindowEvent::DragDrop(event) = event else { return };
        match event {
            // A link or a word out of a browser is no file.
            DragDropEvent::Enter { paths, .. } => near(&app, &label, paths.iter().any(|p| p.is_absolute())),
            DragDropEvent::Leave => near(&app, &label, false),
            DragDropEvent::Drop { paths, .. } => {
                near(&app, &label, false);
                shelf::stays();
                match label.as_str() {
                    // The launcher is open on it: they go along with the message.
                    island::WINDOW_LABEL if launch::files::wanted() => launch::files::take(&app, paths.clone()),
                    // The page of a session: they lie in its box.
                    island::WINDOW_LABEL => match enclosed::wanted() {
                        Some(session) => enclosed::take(&app, session, paths.clone()),
                        None => shelf::put(&app, paths.clone()),
                    },
                    // On the bubble itself it stays where it is.
                    talk::LABEL => take(&app, paths.clone(), None),
                    _ => take(&app, paths.clone(), Some(false)),
                }
            }
            _ => {}
        }
    });
}

/// The mascot opens its mouth and the bubble lights up, wherever over Nobi it is; the island says "here" for what
/// is over the island. Or no longer.
fn near(app: &AppHandle, window: &str, now: bool) {
    let bit = |window: &str| WINDOWS.iter().position(|label| *label == window).map_or(0, |i| 1u8 << i);
    let this = bit(window);
    let was = if now { OVER.fetch_or(this, Ordering::SeqCst) } else { OVER.fetch_and(!this, Ordering::SeqCst) };
    let is = if now { was | this } else { was & !this };
    for window in WINDOWS {
        let meant = if window == island::WINDOW_LABEL { bit(window) } else { u8::MAX };
        if (was & meant == 0) != (is & meant == 0) {
            let _ = app.emit_to(window, "file-near", now);
        }
    }
}

/// A name for something that comes from outside, by which a page can ask for it.
pub fn number() -> String {
    let mut bytes = [0u8; 8];
    let _ = getrandom::fill(&mut bytes);
    format!("{:016x}", u64::from_le_bytes(bytes))
}

/// Takes the first of these files, and opens the bubble for it (`by_island`: `talk::Wish`).
pub fn take(app: &AppHandle, paths: Vec<PathBuf>, by_island: Option<bool>) {
    let app = app.clone();
    // Beside the main thread: a file may lie on a slow drive.
    std::thread::spawn(move || {
        let mut files = paths.into_iter().filter(|path| path.is_absolute());
        let Some(path) = files.next() else { return };
        let number = number();
        let kind = kind_of(&path);
        let told = Told {
            id: &number,
            name: path.file_name().unwrap_or_default().to_string_lossy().into_owned(),
            kind,
            size: std::fs::metadata(&path).map_or(0, |meta| meta.len()),
            more: files.count(),
        };
        let text = serde_json::to_string(&told).unwrap_or_default();
        *given() = Some(Given { number, path, kind });
        for window in [buddy::LABEL, island::WINDOW_LABEL] {
            let _ = app.emit_to(window, "file-taken", ());
        }
        talk::open(&app, talk::Wish { how: "file".into(), text, by_island, anew: false });
    });
}

fn given() -> std::sync::MutexGuard<'static, Option<Given>> {
    GIVEN.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Where the file with this number lies, and what it is.
fn find(number: &str) -> Result<(PathBuf, Kind), &'static str> {
    given().as_ref().filter(|g| g.number == number).map(|g| (g.path.clone(), g.kind)).ok_or("gone")
}

/// A file of at most `most` bytes. Why not, as a word for the page: "gone", "too_big" or "unreadable".
fn read(path: &Path, most: u64) -> Result<Vec<u8>, &'static str> {
    let meta = std::fs::metadata(path).map_err(|_| "gone")?;
    if meta.len() > most {
        return Err("too_big");
    }
    crate::sys::read_at_most(path, most).ok_or("unreadable")
}

// ── What the bubble asks for ─────────────────────────────────────────────────

/// A dialog to choose a file, for whoever would rather not drag one.
#[tauri::command]
pub async fn given_pick(app: AppHandle) {
    let title = pick("Give the mascot a file", "Maskota dosya ver");
    let chosen = crate::picker::choose(&app, title, crate::picker::What::File, None).await;
    if !chosen.is_empty() {
        take(&app, chosen, None);
    }
}

/// What the user has copied somewhere else. Only on Linux, where a page isn't told (`copied`).
#[cfg(target_os = "linux")]
pub(crate) fn copied_now(app: &AppHandle) -> Option<Copied> {
    let (tell, told) = std::sync::mpsc::channel();
    crate::busy::on_main(app, "given::copied_now", move || {
        copied::ask(move |copied| {
            let _ = tell.send(copied);
        })
    })
    .ok()?;
    told.recv_timeout(std::time::Duration::from_secs(10)).ok()?
}

#[cfg(not(target_os = "linux"))]
pub(crate) fn copied_now(_: &AppHandle) -> Option<Copied> {
    None
}

/// The user pastes, and the page isn't told what (`copied_now`). Words come back as `text`, a picture
/// as `png` in base64, and a file comes as one that was dropped.
#[tauri::command(async)]
pub fn given_paste(app: AppHandle) -> Option<Value> {
    match copied_now(&app)? {
        Copied::Words(text) => Some(serde_json::json!({"text": text})),
        Copied::Picture(png) => Some(serde_json::json!({"png": STANDARD.encode(png)})),
        Copied::Files(paths) => {
            take(&app, paths, None);
            None
        }
    }
}

/// The words in a file.
#[derive(Debug, Serialize)]
pub struct Words {
    text: String,
    /// It goes on: only its beginning is here.
    cut: bool,
}

fn words(bytes: &[u8], ending: &str, lang: &str) -> Result<Words, &'static str> {
    let text = if papers::ENDINGS.contains(&ending) {
        papers::text(bytes, ending).ok_or("unreadable")?
    } else {
        let text = plain::decode(bytes, lang);
        if PAGES.contains(&ending) {
            plain::page(&text)
        } else {
            text
        }
    };
    let text = text.trim();
    if text.is_empty() {
        return Err("empty");
    }
    let (text, cut) = plain::cut(text.into(), MOST_TEXT);
    Ok(Words { text, cut })
}

/// What stands in the file with this number. Rejects with why not (`read`), or "empty".
#[tauri::command(async)]
pub fn given_text(id: String) -> Result<Words, String> {
    let (path, _) = find(&id)?;
    Ok(words(&read(&path, MOST_FILE)?, &ending(&path), crate::i18n::current())?)
}

/// The same for a file that was pasted, after it was copied in its folder: it comes with its name alone.
#[tauri::command(async)]
pub fn given_words(name: String, base64: String) -> Result<Words, String> {
    let bytes = STANDARD.decode(base64).map_err(|_| "unreadable")?;
    let ending = ending(Path::new(&name));
    if kind(&ending, || bytes[..bytes.len().min(4096)].to_vec()) != Kind::Text {
        return Err("other".into());
    }
    Ok(words(&bytes, &ending, crate::i18n::current())?)
}

/// The picture with this number, for the page to show and to make small.
#[tauri::command(async)]
pub fn given_picture(id: String) -> Result<Response, String> {
    let (path, kind) = find(&id)?;
    if kind != Kind::Picture {
        return Err("unreadable".into());
    }
    Ok(Response::new(read(&path, MOST_FILE)?))
}

/// The PDF with this number, to go along with a question; or why it can't, in words for the user.
pub fn attached(id: &str) -> Result<Attached, String> {
    let file = find(id).and_then(|(path, _)| read(&path, MOST_PDF));
    match file {
        // Some programs write a few bytes in front of it.
        Ok(bytes) if bytes[..bytes.len().min(1024)].windows(5).any(|five| five == b"%PDF-") => {
            Ok(Attached { mime: "application/pdf".into(), base64: STANDARD.encode(bytes) })
        }
        Err("gone") => Err(pick("The file isn't there any more.", "Dosya artık yerinde değil.").into()),
        Err("too_big") => Err(pick("This file is too big for me.", "Bu dosya benim için fazla büyük.").into()),
        _ => Err(pick("I couldn't open this file.", "Bu dosyayı açamadım.").into()),
    }
}

/// A text without the passwords and keys in it. Where one was stands "{{key-1}}", and so on; the page puts them
/// back into what comes of the text (`restore` in src/core/given.ts).
#[derive(Debug, PartialEq, Serialize)]
pub struct Held {
    text: String,
    kept: Vec<String>,
}

impl Held {
    pub fn text(&self) -> &str {
        &self.text
    }

    /// What came of the text, with them back in their places.
    pub fn restore(&self, text: &str) -> String {
        let back = |text: String, (i, secret): (usize, &String)| text.replace(&place(i + 1), secret);
        self.kept.iter().enumerate().fold(text.into(), back)
    }
}

/// Keeps the passwords and keys in `text` back. None: there are none.
pub fn held(text: &str) -> Option<Held> {
    let masked = words::masked(&redact(text));
    (masked != text).then(|| hold_back(text, &masked).unwrap_or(Held { text: masked, kept: Vec::new() }))
}

/// `text` for an address, which a browser writes down and hands on: without them.
pub fn without_secrets(text: &str) -> String {
    match held(text) {
        Some(_) => words::masked(&redact(text)).replace(MASK, " ").split_whitespace().collect::<Vec<_>>().join(" "),
        None => text.into(),
    }
}

#[tauri::command(async)]
pub fn given_masked(text: String) -> Option<Held> {
    held(&text)
}

/// What stands where the `n`th of them was.
fn place(n: usize) -> String {
    format!("{{{{key-{n}}}}}")
}

/// What stands between the masks stands in the text as well, in the same order: what is left was masked.
fn hold_back(text: &str, masked: &str) -> Option<Held> {
    let parts: Vec<&str> = masked.split(MASK).collect();
    let (first, others) = parts.split_first()?;
    let mut left = text.strip_prefix(first)?;
    let mut held = Held { text: (*first).into(), kept: Vec::new() };
    for (i, part) in others.iter().enumerate() {
        let at = if i + 1 == others.len() {
            left.strip_suffix(part)?.len()
        } else {
            let second = left.char_indices().nth(1)?.0;
            second + left[second..].find(part)?
        };
        held.kept.push(left[..at].into());
        held.text.push_str(&place(held.kept.len()));
        held.text.push_str(part);
        left = &left[at + part.len()..];
    }
    // The same one may stand there again, in a sentence that doesn't look like it.
    for (i, secret) in held.kept.iter().enumerate().filter(|(_, secret)| secret.len() >= 6) {
        held.text = held.text.replace(secret, &place(i + 1));
    }
    Some(held)
}

/// The bubble has put it away.
#[tauri::command(async)]
pub fn given_forget() {
    given().take();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_is_known_by_its_ending_or_by_how_it_begins() {
        let dir = std::env::temp_dir().join(format!("nobi-given-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("folder.pdf")).unwrap();
        let file = |name: &str, bytes: &[u8]| {
            std::fs::write(dir.join(name), bytes).unwrap();
            kind_of(&dir.join(name))
        };
        assert_eq!(kind_of(&dir.join("folder.pdf")), Kind::Folder);
        assert_eq!(
            (file("Rechnung.PDF", b"%PDF-1.7"), file("a.JPeG", b""), file("b.svg", b"")),
            (Kind::Pdf, Kind::Picture, Kind::Picture)
        );
        assert_eq!(
            (file("letter.docx", b"PK"), file("t.csv", b""), file("page.htm", b"")),
            (Kind::Text, Kind::Text, Kind::Text)
        );
        assert_eq!((file("NOTES", b"buy milk"), file("cal.ics", b"BEGIN:VCALENDAR")), (Kind::Text, Kind::Text));
        assert_eq!(
            (file("old.doc", b"text"), file("x.bin", b"\x7fELF\0"), file("nothing", b"")),
            (Kind::Other, Kind::Other, Kind::Other)
        );
        assert_eq!(kind_of(&dir.join("isn't there")), Kind::Other);

        assert_eq!(read(&dir.join("isn't there"), 10), Err("gone"));
        assert_eq!((read(&dir.join("cal.ics"), 10), read(&dir.join("nothing"), 10)), (Err("too_big"), Ok(Vec::new())));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn the_words_in_a_file_are_read_by_its_kind() {
        let said = |ending: &str, bytes: &[u8]| words(bytes, ending, "tr").map(|w| (w.text, w.cut));
        assert_eq!(said("txt", b" \xddyi g\xfcnler \n"), Ok(("İyi günler".into(), false)));
        assert_eq!(said("html", b"<p>Merhaba</p>"), Ok(("Merhaba".into(), false)));
        assert_eq!((said("txt", b" \n"), said("docx", b"no zip")), (Err("empty"), Err("unreadable")));
        let (text, cut) = said("txt", "satır\n".repeat(40_000).as_bytes()).unwrap();
        assert!(cut && text.len() <= MOST_TEXT && text.ends_with("satır"));
        // One that was pasted comes with its name alone.
        let pasted = |name: &str, bytes: &[u8]| given_words(name.into(), STANDARD.encode(bytes)).map(|w| w.text);
        assert_eq!(pasted("Notlar.TXT", b"buy milk"), Ok("buy milk".into()));
        assert_eq!(pasted("notes", b"buy milk"), Ok("buy milk".into()), "known by how it begins");
        for (name, bytes) in [("a.zip", &b"PK"[..]), ("b.png", b"\x89PNG"), ("c.bin", b"\x7fELF\0")] {
            assert_eq!(pasted(name, bytes), Err("other".into()), "{name}");
        }
    }

    /// One after the other, as there is only one file at a time.
    #[test]
    fn it_is_found_by_its_number_only_and_forgotten() {
        let file = std::env::temp_dir().join(format!("nobi-given-{}.pdf", std::process::id()));
        std::fs::write(&file, b"\n%PDF-1.4 ...").unwrap();
        *given() = Some(Given { number: "7".into(), path: file.clone(), kind: Kind::Pdf });
        assert_eq!(
            attached("7").map(|a| (a.mime, a.base64)),
            Ok(("application/pdf".into(), STANDARD.encode(b"\n%PDF-1.4 ...")))
        );
        assert!(attached("8").is_err() && given_text("8".into()).is_err());
        assert!(given_picture("7".into()).is_err(), "a PDF is no picture");
        std::fs::write(&file, b"no pdf").unwrap();
        assert!(attached("7").is_err());
        std::fs::remove_file(&file).unwrap();
        assert!(attached("7").is_err(), "gone from the disk");
        given_forget();
        assert_eq!(find("7"), Err("gone"));
    }

    #[test]
    fn a_password_stays_here_and_can_be_put_back() {
        assert_eq!(given_masked("Dear Mr Polat, see you on 15 January.".into()), None);
        let text = "host: db\npassword: hunter2hunter2\nAPI_KEY=sk-ant-api03-abcDEF123456789012345 ••• and more\ntoken=ghp_abcdefghijklmnopqrstuvwxyz0123456789";
        let Held { text: sent, kept } = given_masked(text.into()).unwrap();
        assert!(!sent.contains("hunter2") && !sent.contains("sk-ant") && !sent.contains("ghp_"), "{sent}");
        assert!(sent.starts_with("host: db\npassword: {{key-1}}\n") && sent.contains(" and more"), "{sent}");
        let back = |sent: String, kept: &[String]| {
            kept.iter().enumerate().fold(sent, |text, (i, secret)| text.replace(&place(i + 1), secret))
        };
        assert_eq!(back(sent, &kept), text, "nothing is lost on the way");

        let letter = "Kapı şifresi: hunter2hunter2\nToken: ghp_abcdefghijklmnopqrstuvwxyz0123456789\nSevgiler";
        let Held { text: sent, kept } = given_masked(letter.into()).unwrap();
        assert_eq!(sent, "Kapı şifresi: {{key-1}}\nToken: {{key-2}}\nSevgiler", "in people's words, too");
        assert_eq!(back(sent, &kept), letter);

        let twice = "password: hunter2hunter2\nAs I said, hunter2hunter2 it is.";
        let Held { text: sent, kept } = given_masked(twice.into()).unwrap();
        assert_eq!(sent, "password: {{key-1}}\nAs I said, {{key-1}} it is.");
        assert_eq!(back(sent, &kept), twice);
    }
}
