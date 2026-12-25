//! macOS: whoever plays, as the system knows it (MediaRemote, which Control Centre shows).
//!
//! Since macOS 15.4 only Apple's own programs are told. `/usr/bin/perl` is one: it loads a small framework that
//! comes with Nobi (src-tauri/macos/mediaremote, built by scripts/mediaremote.mjs), which asks, prints one
//! answer and is gone. Nothing of it stays, and nothing listens. It needs no permission.
//!
//! What came with a download bears its mark, and macOS may ask the user about it when another program loads it. So Perl
//! gets both from a folder of Nobi's own, where the app, which the user has let in, has written them itself: as with
//! the relay (`hooks::ensure_hook_exe`).
//!
//! macOS has one player that counts, and whatever is said goes to that one. So only what it has just told of is
//! told anything here; Spotify and Music beside it keep their scripts (mac.rs).
//!
//! Whether it works on this macOS is seen from its answers, which disturbs nobody: one with a song in it says yes;
//! none, while a script hears somebody play, says no (`Trust`). That is written down for this macOS and this
//! Nobi. Without the framework (`cargo build`), without Perl, or with an answer that can't be read there are the
//! scripts, as if this file weren't there.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, OnceLock, PoisonError};
use std::time::{Duration, Instant};

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::super::{data_url, name_in, Act, Media, Repeat, COVER_MOST};

const PERL: &str = "/usr/bin/perl";
/// By itself it gives up after two seconds.
const LIMIT: Duration = Duration::from_millis(2_500);
/// The first time macOS looks at what is loaded there, and takes its time.
const FIRST_LIMIT: Duration = Duration::from_secs(8);

/// Nobi's own window to watch in tells of itself (`cinema`).
pub const OWN: &str = "io.github.tahap0l.nobi";
/// The two that have a script, by the name they go by there: one player, whoever tells of it.
const SCRIPTED: [(&str, &str); 2] = [("com.spotify.client", "Spotify"), ("com.apple.Music", "Music")];

/// What can be said to a player, by the system's numbers.
const PLAY: u64 = 0;
const PAUSE: u64 = 1;
const PLAY_OR_PAUSE: u64 = 2;
const NEXT: u64 = 4;
const PREVIOUS: u64 = 5;
const PLACE: u64 = 24;
const REPEAT: u64 = 25;
const SHUFFLE: u64 = 26;

/// What came of asking.
#[derive(Debug, PartialEq)]
pub enum Heard {
    /// This one counts.
    One(Box<Media>),
    Nobody,
    /// No answer, or none that can be read.
    Nothing,
}

// ── Asking ───────────────────────────────────────────────────────────────────

const FRAMEWORK: &str = "MediaRemoteAdapter.framework";
/// The library in it goes by its name.
const LIBRARY: &str = "MediaRemoteAdapter";
const SCRIPT: &str = "mediaremote-adapter.pl";

/// The library and the script.
type Parts = [PathBuf; 2];

/// Both beside the program in its app; None where it was built without them.
fn parts_of(program: &Path) -> Option<Parts> {
    let contents = program.parent()?.parent()?;
    let parts = [contents.join("Frameworks").join(FRAMEWORK).join(LIBRARY), contents.join("Resources").join(SCRIPT)];
    parts.iter().all(|part| part.is_file()).then_some(parts)
}

fn parts() -> Option<&'static Parts> {
    static PARTS: OnceLock<Option<Parts>> = OnceLock::new();
    PARTS.get_or_init(|| parts_of(&program()?)).as_ref()
}

/// Writes both into `home` where they aren't what the app carries, to the last byte, and gives them from there. Read and
/// written: a copy of the file would take the mark along.
fn written(parts: &Parts, home: &Path) -> std::io::Result<Parts> {
    let own = [home.join(FRAMEWORK).join(LIBRARY), home.join(SCRIPT)];
    for (carried, own) in parts.iter().zip(&own) {
        let bytes = std::fs::read(carried)?;
        if !std::fs::read(own).is_ok_and(|have| have == bytes) {
            crate::settings::replace_private(own, &bytes)?;
        }
    }
    Ok(own)
}

#[cfg(not(test))]
fn program() -> Option<PathBuf> {
    std::env::current_exe().and_then(std::fs::canonicalize).ok()
}
#[cfg(not(test))]
fn home() -> Option<PathBuf> {
    Some(crate::settings::local_dir().join("mediaremote"))
}
/// The tests are no app; one is shown to them where there is one, and a folder (scripts/mediaremote-test.mjs).
#[cfg(test)]
fn program() -> Option<PathBuf> {
    Some(PathBuf::from(std::env::var_os("NOBI_MEDIA_APP")?).join("Contents/MacOS/nobi"))
}
#[cfg(test)]
fn home() -> Option<PathBuf> {
    std::env::var_os("NOBI_MEDIA_HOME").map(PathBuf::from)
}

/// One question or one command, and what was printed; None when it failed or took too long.
fn run(words: &[&str]) -> Option<String> {
    run_within(LIMIT, words)
}

fn run_within(limit: Duration, words: &[&str]) -> Option<String> {
    // Compared before each question: it is quickly done, and what is loaded there runs in Nobi's name. One at a time,
    // for two would write into the same new file.
    static ONE: Mutex<()> = Mutex::new(());
    let [library, script] = {
        let _one = ONE.lock().unwrap_or_else(PoisonError::into_inner);
        written(parts()?, &home()?).ok()?
    };
    let mut command = crate::sys::command(PERL);
    // It takes its options out of the environment, and Perl a good deal more: neither gets anything of ours.
    command.env_clear().arg(script).arg(library.parent()?).args(words);
    let out = crate::widgets::output_within(command, limit)?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).trim().to_string())
}

/// Who counts for macOS now. None: it isn't asked, because it isn't there or doesn't work here.
pub fn who() -> Option<Heard> {
    parts()?;
    let limit = {
        let trust = trust();
        if !trust.asks(Instant::now()) {
            return None;
        }
        trust.works.map_or(FIRST_LIMIT, |_| LIMIT)
    };
    let said = run_within(limit, &["get", "--micros", "--now", "--no-artwork"]);
    Some(said.map_or(Heard::Nothing, |said| read(&said)))
}

/// Whether it was the system that told of `media`, and not a script.
pub fn told_of(media: &Media) -> bool {
    !media.cover_at.is_empty()
}

// ── What it says ─────────────────────────────────────────────────────────────

fn text<'a>(said: &'a Value, key: &str) -> Option<&'a str> {
    said[key].as_str().map(str::trim).filter(|text| !text.is_empty())
}

/// Whose it is. Safari's pages, and those of every other web view, play in a helper: the program they are shown in
/// stands beside it. One that is no app has only its number.
fn owner(said: &Value) -> Option<String> {
    let app = text(said, "parentApplicationBundleIdentifier").or_else(|| text(said, "bundleIdentifier"));
    app.map(String::from).or_else(|| Some(format!("pid:{}", said["processIdentifier"].as_u64()?)))
}

/// Which song it is, as far as its cover goes.
fn song(said: &Value) -> String {
    let words = ["title", "artist", "album"].map(|key| text(said, key).unwrap_or_default());
    format!("{}\n{}", owner(said).unwrap_or_default(), words.join("\n"))
}

/// Every key may be missing, or be something else than one thinks: what doesn't fit is as if it weren't there.
fn read(said: &str) -> Heard {
    let Ok(said) = serde_json::from_str::<Value>(said) else { return Heard::Nothing };
    if said.is_null() {
        return Heard::Nobody;
    }
    let (Some(owner), Some(title)) = (owner(&said), text(&said, "title")) else { return Heard::Nothing };
    let word = |key: &str| text(&said, key).unwrap_or_default().to_string();
    let ms = |key: &str| said[key].as_f64().filter(|us| (0.0..1e16).contains(us)).map(|us| (us / 1000.0) as u64);
    let mode = |key: &str| said[key].as_f64().map(|mode| mode as i64);
    // A system that can't say what its player takes leaves the list out: then everything is worth a try.
    let takes = |id: u64| {
        let all = said["supportedCommands"].as_array();
        all.is_none_or(|all| all.iter().any(|it| it["id"].as_u64() == Some(id) && it["enabled"] != false))
    };
    let playing = said["playing"] == true;
    let duration_ms = ms("durationMicros").filter(|ms| *ms > 0);
    // Some that pause go on telling a speed, by which the adapter reckons on.
    let at = playing.then(|| ms("elapsedTimeNowMicros")).flatten().or_else(|| ms("elapsedTimeMicros"));
    let scripted = SCRIPTED.iter().find(|(bundle, _)| *bundle == owner);
    Heard::One(Box::new(Media {
        source: scripted.map_or_else(|| owner.clone(), |(_, name)| (*name).into()),
        player: scripted.map_or_else(|| name_in(&owner), |(_, name)| (*name).into()),
        title: title.into(),
        artist: word("artist"),
        album: word("album"),
        playing,
        can_previous: takes(PREVIOUS),
        can_toggle: takes(PLAY_OR_PAUSE) || takes(if playing { PAUSE } else { PLAY }),
        can_next: takes(NEXT),
        can_seek: duration_ms.is_some() && takes(PLACE),
        position_ms: at.zip(duration_ms).map(|(at, long)| at.min(long)),
        duration_ms,
        shuffle: mode("shuffleMode").filter(|mode| takes(SHUFFLE) && (1..=3).contains(mode)).map(|mode| mode > 1),
        repeat: mode("repeatMode").filter(|_| takes(REPEAT)).and_then(|mode| match mode {
            1 => Some(Repeat::Off),
            2 => Some(Repeat::One),
            3 => Some(Repeat::All),
            _ => None,
        }),
        // Another speed can only be asked for in whole numbers, so it isn't.
        rate: said["playbackRate"].as_f64().filter(|rate| playing && super::super::RATES.contains(rate)),
        video: text(&said, "mediaType").is_some_and(|kind| kind.contains("Video")),
        cover_at: song(&said),
        pid: said["processIdentifier"].as_u64().and_then(|pid| u32::try_from(pid).ok()).unwrap_or_default(),
        ..Media::default()
    }))
}

// ── Whether it works here ────────────────────────────────────────────────────

/// So often in a row is no accident.
const DOUBTS: u8 = 3;
/// Where it has worked and doesn't now it is left alone for so long.
const REST: Duration = Duration::from_secs(300);

#[derive(Default, Debug)]
struct Trust {
    works: Option<bool>,
    doubts: u8,
    rests: Option<Instant>,
}

impl Trust {
    fn asks(&self, now: Instant) -> bool {
        self.works != Some(false) && self.rests.is_none_or(|since| now.duration_since(since) >= REST)
    }

    /// What an answer says of it, while a script hears somebody play or doesn't. True: more is known than before.
    fn weigh(&mut self, heard: &Heard, plays: bool, now: Instant) -> bool {
        let before = self.works;
        match heard {
            Heard::One(_) => *self = Trust { works: Some(true), ..Trust::default() },
            // Before its first song, and between two, a player doesn't count yet.
            Heard::Nobody if !plays || self.works == Some(true) => self.doubts = 0,
            Heard::Nobody => self.doubts += 1,
            // Where it has never worked something is against it. Whatever macOS shows for that, it does so twice at most.
            Heard::Nothing => self.doubts += if self.works.is_none() { 2 } else { 1 },
        }
        if self.doubts >= DOUBTS {
            self.doubts = 0;
            if self.works == Some(true) {
                self.rests = Some(now);
            } else {
                self.works = Some(false);
            }
        }
        self.works != before
    }
}

/// What is kept of it from one run to the next.
#[derive(Serialize, Deserialize)]
struct Note {
    on: String,
    works: bool,
}

fn note() -> PathBuf {
    crate::settings::local_dir().join("mediaremote.json")
}

/// With another macOS, or another Nobi, it is found out anew.
fn here() -> String {
    format!("macOS {}, Nobi {}", sysinfo::System::os_version().unwrap_or_default(), env!("CARGO_PKG_VERSION"))
}

fn trust() -> std::sync::MutexGuard<'static, Trust> {
    static TRUST: LazyLock<Mutex<Trust>> = LazyLock::new(|| {
        let kept = crate::sys::read_at_most(&note(), 4 * 1024);
        let kept = kept.and_then(|bytes| serde_json::from_slice::<Note>(&bytes).ok()).filter(|note| note.on == here());
        Mutex::new(Trust { works: kept.map(|note| note.works), ..Trust::default() })
    });
    TRUST.lock().unwrap_or_else(PoisonError::into_inner)
}

/// `plays`: a script hears somebody play.
pub fn weigh(heard: &Heard, plays: bool) {
    let mut trust = trust();
    if !trust.weigh(heard, plays, Instant::now()) {
        return;
    }
    let works = trust.works == Some(true);
    drop(trust);
    crate::log::line(format!("what plays, asked of macOS: {}", if works { "works" } else { "doesn't work here" }));
    if let Ok(bytes) = serde_json::to_vec(&Note { on: here(), works }) {
        let _ = crate::settings::replace_private(&note(), &bytes);
    }
}

// ── Its cover, its name and its picture ──────────────────────────────────────

/// A player hands its cover over a while after the title, or never.
const COVER_ASKS: u8 = 3;

#[derive(Default)]
struct Cover {
    of: String,
    picture: Option<String>,
    asked: u8,
}

/// The cover, which makes the answer a hundred times as long: asked for once it is wanted, and kept for that song.
pub fn cover(media: &Media) -> Option<String> {
    static COVER: LazyLock<Mutex<Cover>> = LazyLock::new(Mutex::default);
    if !told_of(media) {
        return None;
    }
    let mut cover = COVER.lock().unwrap_or_else(PoisonError::into_inner);
    if cover.of != media.cover_at {
        *cover = Cover { of: media.cover_at.clone(), ..Cover::default() };
    }
    if cover.picture.is_none() && cover.asked < COVER_ASKS {
        cover.asked += 1;
        cover.picture = run(&["get"]).and_then(|said| cover_in(&said, &media.cover_at));
    }
    cover.picture.clone()
}

/// The cover in an answer, when that is still about the same song.
fn cover_in(said: &str, of: &str) -> Option<String> {
    let said: Value = serde_json::from_str(said).ok()?;
    let coded = text(&said, "artworkData").filter(|coded| coded.len() as u64 <= COVER_MOST / 3 * 4 + 4)?;
    (song(&said) == of).then(|| data_url(&STANDARD.decode(coded).ok()?)).flatten()
}

/// Gives it the name people know, and its picture, whoever told of it: both are the system's, asked for once.
pub fn dress(media: &mut Media) {
    type Face = Option<(String, Option<String>)>;
    static FACES: LazyLock<Mutex<HashMap<String, Face>>> = LazyLock::new(Mutex::default);
    let Some(bundle) = bundle(&media.source) else {
        // One without an app, started in a terminal: its file has its name.
        if let Some(file) = crate::focus::program_of(media.pid).as_ref().and_then(|path| path.file_name()) {
            media.player = name_in(&file.to_string_lossy());
        }
        return;
    };
    let mut faces = FACES.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some((name, icon)) = faces.entry(bundle.into()).or_insert_with(|| face(bundle)) {
        media.player.clone_from(name);
        media.icon.clone_from(icon);
    }
}

/// The program a source stands for, by the system's name; None for one that is no app.
fn bundle(source: &str) -> Option<&str> {
    let scripted = SCRIPTED.iter().find(|(_, name)| *name == source).map(|(bundle, _)| *bundle);
    scripted.or_else(|| (!source.starts_with("pid:")).then_some(source))
}

#[cfg(target_os = "macos")]
fn face(bundle: &str) -> Option<(String, Option<String>)> {
    use crate::app_icon::{of_program, MayHang};
    use objc2_app_kit::NSWorkspace;
    use objc2_foundation::{NSFileManager, NSString};

    static NAMES: MayHang = MayHang::new();
    let bundle = bundle.to_string();
    let known = NAMES.asks(MayHang::PATIENCE, move || {
        objc2::rc::autoreleasepool(|_| {
            let workspace = NSWorkspace::sharedWorkspace();
            let path = workspace.URLForApplicationWithBundleIdentifier(&NSString::from_str(&bundle))?.path()?;
            let name = NSFileManager::defaultManager().displayNameAtPath(&path).to_string();
            Some((name, path.to_string()))
        })
    });
    let (name, path) = known.flatten()?;
    // Whoever has the Finder show every ending sees "Safari.app".
    Some((name.trim_end_matches(".app").into(), of_program(&path)))
}
#[cfg(not(target_os = "macos"))]
fn face(_: &str) -> Option<(String, Option<String>)> {
    None
}

// ── Telling it ───────────────────────────────────────────────────────────────

/// Tells the one that counts, which is `media`: that was asked a moment ago (`media::tell`).
pub fn tell(media: &Media, act: Act) -> bool {
    let done = |words: &[&str]| run(words).is_some();
    let send = |id: u64| done(&["send", &id.to_string()]);
    match act {
        Act::Previous => send(PREVIOUS),
        Act::Next => send(NEXT),
        // Some players know one button for both. It is pressed only while the player still is what it was.
        Act::Play => send(PLAY) || !media.playing && send(PLAY_OR_PAUSE),
        Act::Pause => send(PAUSE) || media.playing && send(PLAY_OR_PAUSE),
        Act::Seek(ms) => done(&["seek", &ms.saturating_mul(1_000).to_string()]),
        Act::Shuffle(on) => done(&["shuffle", if on { "3" } else { "1" }]),
        Act::Repeat(which) => {
            let mode = match which {
                Repeat::Off => "1",
                Repeat::One => "2",
                Repeat::All => "3",
            };
            done(&["repeat", mode])
        }
        Act::Show => bundle(&media.source).is_some_and(|bundle| {
            let mut open = crate::sys::command("/usr/bin/open");
            open.args(["-b", bundle]);
            crate::widgets::output_within(open, LIMIT).is_some_and(|out| out.status.success())
        }),
        Act::Rate(_) | Act::Pick | Act::Out | Act::Louder(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Answers as the adapter prints them (its README names the keys; the numbers of the commands are MediaRemote's).
    /// A page in Safari, half a minute in; half of the keys are nobody's business here.
    const SAFARI: &str = r#"{"title":"How owls fly without a sound","artist":"Night Birds","album":"","playing":true,
        "processIdentifier":4711,"bundleIdentifier":"com.apple.WebKit.GPU","parentApplicationBundleIdentifier":"com.apple.Safari",
        "durationMicros":431000000,"elapsedTimeMicros":30000000,"elapsedTimeNowMicros":31499999,"timestampEpochMicros":1766500000000000,
        "playbackRate":1.5,"mediaType":"MRMediaRemoteMediaTypeVideo","contentItemIdentifier":"4A7C",
        "supportedCommands":[{"id":0,"name":"Play","enabled":true},{"id":1,"name":"Pause","enabled":true},{"id":2,"enabled":true},
        {"id":17,"enabled":true,"options":{"kMRMediaRemoteCommandInfoPreferredIntervalsKey":[10]}},{"id":24,"name":"SeekToPlaybackPosition","enabled":true}]}"#;
    const SPOTIFY: &str = r#"{"title":"Night Watch","artist":"Nobi","album":"Lanterns","playing":false,"processIdentifier":815,
        "bundleIdentifier":"com.spotify.client","durationMicros":214000000,"elapsedTimeMicros":83000000,"elapsedTimeNowMicros":99000000,
        "playbackRate":1,"shuffleMode":3,"repeatMode":2,"supportedCommands":[{"id":0,"enabled":true},{"id":4,"enabled":true},
        {"id":5,"enabled":false},{"id":24,"enabled":true},{"id":25,"enabled":true},{"id":26,"enabled":true}]}"#;

    fn one(said: &str) -> Media {
        match read(said) {
            Heard::One(media) => *media,
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn a_page_in_a_browser_becomes_a_player() {
        let m = one(SAFARI);
        assert_eq!(
            (m.source.as_str(), m.player.as_str()),
            ("com.apple.Safari", "Safari"),
            "not the helper that plays it"
        );
        assert_eq!((m.title.as_str(), m.artist.as_str(), m.pid), ("How owls fly without a sound", "Night Birds", 4711));
        assert_eq!((m.position_ms, m.duration_ms, m.rate), (Some(31_499), Some(431_000), Some(1.5)));
        assert!(m.playing && m.can_toggle && m.can_seek && m.video && !m.can_rate);
        assert!(
            !m.can_next && !m.can_previous && m.shuffle.is_none() && m.repeat.is_none(),
            "what it doesn't take isn't offered"
        );
        assert!(told_of(&m));
    }

    #[test]
    fn the_two_with_a_script_keep_their_names() {
        let m = one(SPOTIFY);
        assert_eq!((m.source.as_str(), m.player.as_str(), m.playing), ("Spotify", "Spotify", false));
        assert_eq!(m.position_ms, Some(83_000), "a pause doesn't go on, whatever speed it tells");
        assert_eq!((m.shuffle, m.repeat, m.rate), (Some(true), Some(Repeat::One), None));
        assert!(m.can_next && !m.can_previous, "a button that is switched off is none");
        assert_eq!(
            (bundle(&m.source), bundle("com.apple.Safari"), bundle("pid:9")),
            (Some("com.spotify.client"), Some("com.apple.Safari"), None)
        );
    }

    #[test]
    fn what_is_missing_or_odd_is_left_out() {
        let bare = one(r#"{"title":" A ","playing":true,"processIdentifier":77}"#);
        assert_eq!(
            (bare.source.as_str(), bare.title.as_str()),
            ("pid:77", "A"),
            "a program without an app has its number"
        );
        assert_eq!((bare.position_ms, bare.duration_ms, bare.can_seek), (None, None, false));
        assert!(bare.can_toggle && bare.can_next, "nobody says what it takes: then it is worth a try");
        let odd = one(
            r#"{"title":"A","bundleIdentifier":"org.x","playing":"yes","artist":7,"durationMicros":-1,"elapsedTimeMicros":"3",
            "playbackRate":900,"shuffleMode":9,"repeatMode":{},"mediaType":[],"supportedCommands":[{"id":"2"},5]}"#,
        );
        assert_eq!((odd.artist.as_str(), odd.playing, odd.duration_ms, odd.can_toggle), ("", false, None, false));
        assert_eq!((odd.shuffle, odd.repeat, odd.rate, odd.video), (None, None, None, false));
        let live = one(r#"{"title":"A","bundleIdentifier":"org.x","playing":true,"elapsedTimeNowMicros":5000000}"#);
        assert_eq!((live.position_ms, live.can_seek), (None, false), "without an end there is no place in it");
        assert_eq!(read("null"), Heard::Nobody);
        for said in ["", "nothing", "{}", "[1]", "7", r#"{"title":""}"#, r#"{"title":"A"}"#] {
            assert_eq!(read(said), Heard::Nothing, "{said}");
        }
    }

    #[test]
    fn whether_it_works_is_seen_from_its_answers() {
        let start = Instant::now();
        let after = |s: u64| start + Duration::from_secs(s);
        let mut here = Trust::default();
        for _ in 0..9 {
            assert!(!here.weigh(&Heard::Nobody, false, start), "nobody plays: that says nothing");
        }
        assert!(here.asks(start));
        // A script hears somebody play, and the system knows of nobody. Once may be the moment before it does.
        assert!(!here.weigh(&Heard::Nobody, true, start) && !here.weigh(&Heard::Nobody, true, start));
        assert!(!here.weigh(&Heard::Nobody, false, start), "that wasn't in a row");
        assert!(!here.weigh(&Heard::Nobody, true, start) && !here.weigh(&Heard::Nobody, true, start));
        assert!(here.weigh(&Heard::Nobody, true, start), "that is news, and is written down");
        assert!(!here.asks(after(9_999)), "not on this macOS");

        let mut here = Trust::default();
        assert!(!here.weigh(&Heard::Nothing, false, start) && here.asks(start), "the first time may take too long");
        assert!(here.weigh(&Heard::Nothing, false, start) && !here.asks(after(9_999)), "and twice is enough");

        let mut here = Trust::default();
        assert!(here.weigh(&read(SAFARI), false, start) && here.asks(start));
        assert!(!here.weigh(&read(SAFARI), false, start), "known already");
        for _ in 0..9 {
            here.weigh(&Heard::Nobody, true, start);
        }
        assert!(here.asks(start), "it works, and a song may begin a little later there");
        for _ in 0..DOUBTS {
            assert!(!here.weigh(&Heard::Nothing, false, start), "nothing new to write down");
        }
        assert!(!here.asks(after(299)) && here.asks(after(301)), "it is left alone for a while");
        here.weigh(&read(SPOTIFY), false, after(301));
        assert!(here.asks(after(301)));
    }

    #[test]
    fn a_cover_is_only_that_of_its_song() {
        let png = STANDARD.encode(b"\x89PNG\r\n\x1a\n and so on");
        let said = SAFARI.replacen('{', &format!(r#"{{"artworkMimeType":"image/png","artworkData":"{png}","#), 1);
        let of = one(SAFARI).cover_at;
        assert_eq!(cover_in(&said, &of), Some(format!("data:image/png;base64,{png}")));
        assert_eq!(cover_in(&said, &one(SPOTIFY).cover_at), None, "the next song has begun meanwhile");
        assert_eq!(cover_in(SAFARI, &of), None);
        assert_eq!(cover_in(&said.replace(&png, "no picture!"), &of), None);
        let large = STANDARD.encode(vec![0x89; COVER_MOST as usize + 9]);
        assert_eq!(cover_in(&said.replace(&png, &large), &of), None);
        assert_eq!(cover(&Media { source: "Spotify".into(), ..Media::default() }), None, "a script knows of none");
    }

    #[test]
    fn perl_gets_what_nobi_has_written_itself() {
        use std::os::unix::fs::{MetadataExt, PermissionsExt};
        let dir = std::env::temp_dir().join(format!("nobi-mediaremote-{}", std::process::id()));
        let contents = dir.join("Nobi.app/Contents");
        let program = contents.join("MacOS/nobi");
        assert!(parts_of(&program).is_none(), "`cargo build` makes none");
        std::fs::create_dir_all(contents.join("Resources")).unwrap();
        std::fs::write(contents.join("Resources/mediaremote-adapter.pl"), "script").unwrap();
        assert!(parts_of(&program).is_none(), "one alone is none");
        // A framework's library stands in a folder of its version, and links lead there.
        let framework = contents.join("Frameworks/MediaRemoteAdapter.framework");
        std::fs::create_dir_all(framework.join("Versions/A")).unwrap();
        std::fs::write(framework.join("Versions/A/MediaRemoteAdapter"), "library").unwrap();
        std::os::unix::fs::symlink("A", framework.join("Versions/Current")).unwrap();
        std::os::unix::fs::symlink("Versions/Current/MediaRemoteAdapter", framework.join("MediaRemoteAdapter"))
            .unwrap();
        let carried = parts_of(&program).unwrap();

        let home = dir.join("Nobi/mediaremote");
        let own = written(&carried, &home).unwrap();
        assert_eq!(own[0], home.join("MediaRemoteAdapter.framework/MediaRemoteAdapter"));
        assert_eq!(own.each_ref().map(|own| std::fs::read_to_string(own).unwrap()), ["library", "script"]);
        assert!(!own[0].is_symlink(), "the file itself, and no way back into the app");
        assert_eq!(std::fs::metadata(&home).unwrap().permissions().mode() & 0o777, 0o700);
        let which = |own: &Parts| own.each_ref().map(|own| std::fs::metadata(own).unwrap().ino());
        let before = which(&own);
        assert_eq!(which(&written(&carried, &home).unwrap()), before, "what is the same stays");
        std::fs::write(&own[0], "librarian").unwrap();
        assert_eq!(std::fs::read_to_string(&written(&carried, &home).unwrap()[0]).unwrap(), "library", "nobody else's");
        std::fs::write(framework.join("Versions/A/MediaRemoteAdapter"), "a newer library").unwrap();
        assert_eq!(std::fs::read_to_string(&written(&carried, &home).unwrap()[0]).unwrap(), "a newer library");
        assert_eq!(std::fs::read_dir(&home).unwrap().count(), 2, "nothing is left lying about");

        let _ = std::fs::remove_dir_all(&dir);
        assert!(written(&carried, &home).is_err() && parts_of(Path::new("nobi")).is_none());
    }

    /// Only on a Mac, with the app as it is shipped, and with somebody who says that he plays
    /// (scripts/mediaremote-test.mjs, tests/mac-player.m): what is said to him has to arrive.
    #[test]
    #[ignore = "needs Nobi.app and a player: scripts/mediaremote-test.mjs"]
    fn on_a_mac_it_knows_who_plays_and_is_heard() {
        const PLAYER: &str = "io.github.tahap0l.nobi.test-player";
        let look = || {
            let began = Instant::now();
            let said = run(&["get", "--micros", "--now", "--no-artwork"]);
            println!("{:>5} ms  {}", began.elapsed().as_millis(), said.as_deref().unwrap_or("no answer"));
            said.map_or(Heard::Nothing, |said| read(&said))
        };
        let until = |what: &str, is: &dyn Fn(&Media) -> bool| {
            for _ in 0..20 {
                match look() {
                    Heard::One(m) if m.source == PLAYER && is(&m) => return *m,
                    _ => std::thread::sleep(Duration::from_millis(500)),
                }
            }
            panic!("macOS doesn't tell: {what}")
        };
        assert!(parts().is_some(), "NOBI_MEDIA_APP names no Nobi.app with the framework in it");
        assert!(home().is_some(), "NOBI_MEDIA_HOME is where Nobi writes it");
        let first = until("who plays", &|m| m.playing);
        assert_eq!(
            (first.title.as_str(), first.artist.as_str(), first.album.as_str()),
            ("Night Watch", "Nobi", "Lanterns")
        );
        assert_eq!(first.duration_ms, Some(240_000));
        assert!(first.can_next && first.can_previous && first.can_toggle && first.can_seek, "{first:?}");
        let mut dressed = first.clone();
        dress(&mut dressed);
        println!(
            "its name is {:?}, its picture has {} bytes",
            dressed.player,
            dressed.icon.map_or(0, |icon| icon.len())
        );
        println!("its cover has {} bytes", cover(&first).map_or(0, |cover| cover.len()));

        assert!(tell(&first, Act::Pause));
        let paused = until("that it pauses", &|m| !m.playing);
        assert!(tell(&paused, Act::Play));
        let playing = until("that it goes on", &|m| m.playing);
        assert!(tell(&playing, Act::Seek(120_000)));
        let there = until("its new place", &|m| m.position_ms.is_some_and(|at| (118_000..150_000).contains(&at)));
        assert!(tell(&there, Act::Next));
        let next = until("the next song", &|m| m.title == "Paper Boats");
        println!(
            "shuffle {:?}, repeat {:?}: {} {}",
            next.shuffle,
            next.repeat,
            tell(&next, Act::Shuffle(true)),
            tell(&next, Act::Repeat(Repeat::All))
        );
        look();
    }
}
