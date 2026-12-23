//! What plays on this computer, and the players' own buttons.
//!
//! Every system has its own source: the media controls on Windows, every MPRIS player on Linux,
//! Spotify and Music on macOS. It is read only while the music card is on, or when the user asks
//! for it in words (`explicit`). A player that isn't running is never started.
//!
//! Which of them is meant is decided here, once for the island and for the mascot's bubble: the one
//! the user picked, for as long as it runs; else the one that began to play last.
//!
//! A player that says yes isn't believed. It is looked at again after a command, and a switch that
//! didn't move (Spotify's shuffle on Windows, Chrome's speed on Linux) isn't offered again until that
//! player has been closed.

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError, TryLockError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::cinema;

pub mod hush;
pub mod lull;
mod volume;

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "linux")]
use linux as system;
// Also built for the tests on Linux: its scripts and their answers are checked there.
#[cfg(any(target_os = "macos", all(test, unix)))]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
mod mac;
#[cfg(target_os = "macos")]
use mac as system;
#[cfg(windows)]
mod windows;
#[cfg(windows)]
use self::windows as system;

/// What the pages listen for: something about the players is another than it was.
const CHANGED: &str = "media-changed";

/// One player and what it plays.
#[derive(Serialize, Default, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Media {
    /// Which player, to send it commands: an app id, a bus name or an app's name.
    pub source: String,
    /// What people call it, and its picture as a data URL.
    pub player: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    pub title: String,
    pub artist: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub album: String,
    pub playing: bool,
    pub artwork: Option<String>,
    pub can_previous: bool,
    pub can_toggle: bool,
    pub can_next: bool,
    pub can_seek: bool,
    /// Where the track is, and how long it is, when the player says.
    pub position_ms: Option<u64>,
    pub duration_ms: Option<u64>,
    /// These two only where they can be changed.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub shuffle: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub repeat: Option<Repeat>,
    /// How fast it plays, as far as the player says, and whether that can be changed.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rate: Option<f64>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub can_rate: bool,
    /// It has a picture that moves, as far as the player says.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub video: bool,
    /// macOS: the user refused Nobi the Automation permission for this player, so what it plays
    /// can't be seen. No track; the card says where to allow it.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub denied: bool,
    /// Where its cover is, for the one that is shown (`system::cover`), and its process, where the
    /// system says.
    #[serde(skip)]
    pub cover_at: String,
    #[serde(skip)]
    pub pid: u32,
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Repeat {
    Off,
    One,
    All,
}

/// What a page gets: the player that is meant, and who else is there.
#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Playing {
    #[serde(flatten)]
    media: Media,
    /// All of them, in an order that stays. Only when there is more than one.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    players: Vec<Face>,
    /// Changes are told (`CHANGED`): nobody has to ask again and again.
    watched: bool,
    /// When the music is to stop by itself.
    #[serde(skip_serializing_if = "Option::is_none")]
    stops: Option<lull::Stops>,
}

/// A player to choose from.
#[derive(Serialize, Debug, Clone, PartialEq)]
struct Face {
    source: String,
    player: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    icon: Option<String>,
    playing: bool,
}

/// What came of a command, and how things stand after it.
#[derive(Serialize, Debug, Clone, Default)]
pub struct Told {
    ok: bool,
    now: Option<Playing>,
    /// How loud its program is now, in percent, when that was asked for.
    #[serde(skip_serializing_if = "Option::is_none")]
    level: Option<u32>,
}

// ── What a player can be told ────────────────────────────────────────────────

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Act {
    Previous,
    Next,
    Play,
    Pause,
    /// To this place, in ms.
    Seek(u64),
    Shuffle(bool),
    Repeat(Repeat),
    Rate(f64),
    /// By so many percent of all its program can be, or quieter: in the system's mixer (`volume`).
    Louder(f64),
    /// Its window comes to the front.
    Show,
    /// Nobi's own window gives way to the browser, where the same page opens.
    Out,
    /// The card is this one's from now on. Nothing is said to the player.
    Pick,
}

/// A switch of a player's, which it may offer and not obey.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
enum Switch {
    Shuffle,
    Repeat,
    Rate,
}

/// How fast a player may be asked to play.
const RATES: std::ops::RangeInclusive<f64> = 0.25..=4.0;

/// An action by the name a page has for it, with its number where it has one. None for anything else:
/// a place that is no number, is negative or lies past any track is refused, never sent to a player.
fn act(name: &str, value: Option<f64>) -> Option<Act> {
    Some(match name {
        "previous" => Act::Previous,
        "next" => Act::Next,
        "play" => Act::Play,
        "pause" => Act::Pause,
        // A share of the bar times the length: rarely a whole number.
        "seek" => Act::Seek(value.filter(|ms| (0.0..1e15).contains(ms))?.round() as u64),
        "shuffle-on" => Act::Shuffle(true),
        "shuffle-off" => Act::Shuffle(false),
        "repeat-off" => Act::Repeat(Repeat::Off),
        "repeat-one" => Act::Repeat(Repeat::One),
        "repeat-all" => Act::Repeat(Repeat::All),
        "rate" => Act::Rate(value.filter(|rate| RATES.contains(rate))?),
        "louder" => Act::Louder(value.filter(|by| (-100.0..=100.0).contains(by))?),
        "show" => Act::Show,
        "out" => Act::Out,
        "pick" => Act::Pick,
        _ => return None,
    })
}

impl Act {
    fn switch(self) -> Option<Switch> {
        match self {
            Act::Shuffle(_) => Some(Switch::Shuffle),
            Act::Repeat(_) => Some(Switch::Repeat),
            Act::Rate(_) => Some(Switch::Rate),
            _ => None,
        }
    }
}

/// Whether a switch stands where it was told to, going by what the player says now.
fn took(act: Act, now: &Media) -> bool {
    match act {
        Act::Shuffle(on) => now.shuffle == Some(on),
        Act::Repeat(which) => now.repeat == Some(which),
        Act::Rate(rate) => now.rate.is_some_and(|r| (r - rate).abs() < 0.01),
        _ => true,
    }
}

// ── Who is meant ─────────────────────────────────────────────────────────────

/// Between two songs many players stop for a moment, or are gone altogether: one that goes on this soon
/// didn't begin anew.
const BETWEEN_SONGS: Duration = Duration::from_secs(4);
/// So many can be chosen from: the card has no room for more.
const FACES: usize = 4;

/// What is remembered of the players from one look to the next.
#[derive(Default)]
struct Room {
    past: HashMap<String, Past>,
    /// Counts up; what happened later has the higher number.
    clock: u64,
    picked: Option<String>,
    /// Switches that were told and didn't move.
    deaf: HashSet<(String, Switch)>,
}

#[derive(Default)]
struct Past {
    came: u64,
    playing: bool,
    began: u64,
    ended: u64,
    stopped: Option<Instant>,
    gone: Option<Instant>,
}

impl Room {
    /// Takes in who is there. The first of `players` is the one the system itself would name.
    fn see(&mut self, players: &[Media], now: Instant) {
        self.past.retain(|_, past| past.gone.is_none_or(|at| now.duration_since(at) <= BETWEEN_SONGS));
        for (source, past) in &mut self.past {
            if players.iter().any(|p| p.source == *source) {
                past.gone = None;
                continue;
            }
            past.gone.get_or_insert(now);
            if std::mem::take(&mut past.playing) {
                self.clock += 1;
                (past.ended, past.stopped) = (self.clock, Some(now));
            }
        }
        self.picked.take_if(|source| !self.past.contains_key(source));
        self.deaf.retain(|(source, _)| self.past.contains_key(source));
        for p in players {
            if !self.past.contains_key(&p.source) {
                self.clock += 1;
                self.past.insert(p.source.clone(), Past { came: self.clock, ..Past::default() });
            }
        }
        // Several that are seen playing for the first time: the system's first counts as the last to begin.
        for p in players.iter().rev() {
            let Some(past) = self.past.get_mut(&p.source) else { continue };
            if past.playing == p.playing {
                continue;
            }
            past.playing = p.playing;
            self.clock += 1;
            if !p.playing {
                past.ended = self.clock;
                past.stopped = Some(now);
            } else if past.stopped.is_none_or(|at| now.duration_since(at) > BETWEEN_SONGS) {
                past.began = self.clock;
            }
        }
    }

    /// The card is this one's from now on, for as long as it runs. It may be that nobody has seen it yet.
    fn pick(&mut self, source: &str) {
        if !self.past.contains_key(source) {
            self.clock += 1;
            self.past.insert(source.into(), Past { came: self.clock, ..Past::default() });
        }
        self.picked = Some(source.into());
    }

    /// The player that is meant when nobody names one: its place in `players`.
    fn meant(&self, players: &[Media]) -> Option<usize> {
        // Backwards, because of several that are alike `max_by_key` takes the last.
        let all = players.iter().enumerate().rev();
        all.max_by_key(|(_, p)| {
            let when = self.past.get(&p.source).map_or(0, |past| if p.playing { past.began } else { past.ended });
            (self.picked.as_ref() == Some(&p.source), !p.denied, p.playing, when)
        })
        .map(|(at, _)| at)
    }

    /// Who a word is for that names nobody. "Pause" is for the one that can be heard, even where
    /// another is looked at; everything else for the one that is meant.
    fn meant_for(&self, act: Act, players: &[Media]) -> Option<usize> {
        let meant = self.meant(players)?;
        if act != Act::Pause || players[meant].playing {
            return Some(meant);
        }
        let began = |p: &Media| self.past.get(&p.source).map_or(0, |past| past.began);
        let heard = players.iter().enumerate().filter(|(_, p)| p.playing).max_by_key(|(_, p)| began(p));
        Some(heard.map_or(meant, |(at, _)| at))
    }

    /// All of them by when they came, so that their pictures keep their places; the one at `shown` is among them.
    fn faces(&self, players: &[Media], shown: usize) -> Vec<Face> {
        if players.len() < 2 {
            return Vec::new();
        }
        let mut all: Vec<(usize, &Media)> = players.iter().enumerate().collect();
        // When there are too many: the shown one and those that play stay.
        all.sort_by_key(|(at, p)| (*at != shown, !p.playing, self.came(p)));
        all.truncate(FACES);
        all.sort_by_key(|(_, p)| self.came(p));
        all.into_iter()
            .map(|(_, p)| Face {
                source: p.source.clone(),
                player: p.player.clone(),
                icon: p.icon.clone(),
                playing: p.playing,
            })
            .collect()
    }

    fn came(&self, p: &Media) -> u64 {
        self.past.get(&p.source).map_or(0, |past| past.came)
    }

    /// `media` without the switches that don't do what they are told.
    fn without_the_deaf(&self, mut media: Media) -> Media {
        let deaf = |switch| self.deaf.contains(&(media.source.clone(), switch));
        let (shuffle, repeat, rate) = (deaf(Switch::Shuffle), deaf(Switch::Repeat), deaf(Switch::Rate));
        media.shuffle.take_if(|_| shuffle);
        media.repeat.take_if(|_| repeat);
        media.can_rate &= !rate;
        media
    }
}

static ROOM: LazyLock<Mutex<Room>> = LazyLock::new(Mutex::default);

fn room() -> MutexGuard<'static, Room> {
    ROOM.lock().unwrap_or_else(PoisonError::into_inner)
}

// ── Looking ──────────────────────────────────────────────────────────────────

/// How long what was seen last stands in for a look that is still under way.
const STALE: Duration = Duration::from_secs(30);

static LOOKING: Mutex<()> = Mutex::new(());
static LAST: Mutex<Option<(Instant, Vec<Media>)>> = Mutex::new(None);

/// How long one waits for somebody else's look to be over after a command, when only what is true now is of
/// use: two players that hang take this long.
const TURN: Duration = Duration::from_secs(6);
/// How long a page waits. The island and the bubble hear of a change in the same moment: whoever comes second
/// would be told how things stood before it, and nobody would tell it again.
const MOMENT: Duration = Duration::from_millis(1_500);

/// Who is there now, asked one question at a time: a player that hangs (AppleScript waits for it) must
/// not pile up threads and programs. For somebody else's look one waits for so long (`patience`); then what
/// was seen last has to do.
fn look(patience: Duration, ask: impl FnOnce() -> Vec<Media>) -> Vec<Media> {
    let asked = Instant::now();
    let turn = loop {
        match LOOKING.try_lock() {
            Ok(turn) => break turn,
            Err(TryLockError::Poisoned(turn)) => break turn.into_inner(),
            Err(TryLockError::WouldBlock) if asked.elapsed() < patience => {
                std::thread::sleep(Duration::from_millis(10));
            }
            Err(TryLockError::WouldBlock) => {
                return match &*LAST.lock().unwrap_or_else(PoisonError::into_inner) {
                    Some((at, all)) if at.elapsed() < STALE => all.clone(),
                    _ => Vec::new(),
                };
            }
        }
    };
    let all = ask();
    room().see(&all, Instant::now());
    *LAST.lock().unwrap_or_else(PoisonError::into_inner) = Some((Instant::now(), all.clone()));
    drop(turn);
    all
}

/// What the pages show of `all`: the player called `who`, or the one that is meant. None when there is none.
/// `others`: the system's players were asked as well (`everybody`).
fn shown(all: &[Media], who: Option<&str>, with_cover: bool, others: bool) -> Option<Playing> {
    let room = room();
    let named = who.and_then(|who| all.iter().position(|p| p.source == who));
    let at = named.or_else(|| room.meant(all))?;
    let players = room.faces(all, at);
    let mut media = room.without_the_deaf(all[at].clone());
    drop(room);
    if with_cover && !media.denied && media.source != cinema::SOURCE {
        media.artwork = system::cover(&media);
    }
    // Of what goes on in its own window Nobi tells by itself.
    let watched = WATCHED.load(Ordering::Acquire) || !others;
    Some(Playing { media, players, watched, stops: lull::stops() })
}

/// Whether the players may be asked anything: when the music card is on, or when the user asks in
/// words (`explicit`).
fn allowed(card_on: bool, explicit: Option<bool>) -> bool {
    card_on || explicit == Some(true)
}

/// Who there is to look at: the system's players where they may be asked (`allowed`), and Nobi's own window
/// to watch in, which needs nobody's leave.
fn everybody(others: bool) -> Vec<Media> {
    let mut all = if others { system::players() } else { Vec::new() };
    all.extend(cinema::player());
    all
}

/// Whether anybody may be looked at. Where the card is off that is whoever plays in Nobi's own window.
fn anybody(others: bool) -> bool {
    others || cinema::is_open()
}

fn order(player: &Media, act: Act) -> bool {
    if player.source == cinema::SOURCE {
        cinema::tell(act)
    } else {
        system::tell(player, act)
    }
}

/// The player that is meant, with its cover for the open card.
#[tauri::command]
pub async fn island_media(app: AppHandle, include_artwork: Option<bool>, explicit: Option<bool>) -> Option<Playing> {
    let card_on = crate::current(&app).island_media;
    let others = allowed(card_on, explicit);
    if !anybody(others) {
        return None;
    }
    let with_cover = include_artwork.unwrap_or(false);
    let work = move || {
        if card_on {
            watch(&app);
        }
        shown(&look(MOMENT, || everybody(others)), None, with_cover, others)
    };
    tauri::async_runtime::spawn_blocking(work).await.ok().flatten()
}

// ── Telling ──────────────────────────────────────────────────────────────────

/// It takes a player a moment to do what it was told…
const SETTLES: Duration = Duration::from_millis(250);
/// …and some a while, before one can say that it didn't.
const PATIENCE: Duration = Duration::from_millis(1_250);

/// The user has just asked for this one by name, and it is about to begin.
pub fn pick(source: &str) {
    room().pick(source);
}

/// Tells a player something: the one named by `source`, or whoever is meant. Answers how things stand
/// then. "Pause" never starts anything, and says no when nothing plays.
#[tauri::command]
pub async fn island_media_control(
    app: AppHandle,
    source: Option<String>,
    action: String,
    value: Option<f64>,
    explicit: Option<bool>,
) -> Option<Told> {
    let others = allowed(crate::current(&app).island_media, explicit);
    if !anybody(others) {
        return None;
    }
    let act = act(&action, value)?;
    tauri::async_runtime::spawn_blocking(move || tell(source.as_deref(), act, others)).await.ok()
}

fn tell(source: Option<&str>, act: Act, others: bool) -> Told {
    let look = || look(TURN, || everybody(others));
    let shown = |all: &[Media], who: Option<&str>, with_cover: bool| shown(all, who, with_cover, others);
    let all = look();
    let at = match source {
        Some(source) => all.iter().position(|p| p.source == source),
        None => room().meant_for(act, &all),
    };
    let Some(player) = at.map(|at| &all[at]) else {
        return Told { now: shown(&all, None, false), ..Told::default() };
    };
    // A word that named nobody is answered by the player it went to; the card goes on with its own.
    let who = source.is_none().then_some(player.source.as_str());
    match act {
        Act::Pick => {
            room().pick(&player.source);
            return Told { ok: true, now: shown(&all, None, true), level: None };
        }
        // On a Mac there is no mixer for it, and Nobi's own window has the site's.
        Act::Louder(by) => {
            let mixed = !cfg!(target_os = "macos") && player.source != cinema::SOURCE;
            let level = mixed.then(|| volume::louder(player, by)).flatten();
            return Told { ok: level.is_some(), now: shown(&all, who, false), level };
        }
        // It does that already. (A page may think otherwise: what it shows can be old.)
        Act::Play if player.playing => return Told { ok: true, now: shown(&all, who, false), level: None },
        Act::Pause if !player.playing => {
            return Told { ok: source.is_some(), now: shown(&all, who, false), level: None };
        }
        _ => {}
    }
    let mut ok = order(player, act);
    if !ok || act == Act::Show {
        return Told { ok, now: shown(&all, who, false), level: None };
    }
    std::thread::sleep(SETTLES);
    let mut now = look();
    if let Some(switch) = act.switch() {
        let obeyed = |all: &[Media]| all.iter().any(|p| p.source == player.source && took(act, p));
        if !obeyed(&now) {
            std::thread::sleep(PATIENCE);
            now = look();
        }
        ok = obeyed(&now);
        // One song over and over is more than some can do: the switch itself may be fine.
        if !ok && act != Act::Repeat(Repeat::One) && now.iter().any(|p| p.source == player.source) {
            room().deaf.insert((player.source.clone(), switch));
        }
    }
    Told { ok, now: shown(&now, who, matches!(act, Act::Next | Act::Previous)), level: None }
}

// ── Being told ───────────────────────────────────────────────────────────────

static WATCHED: AtomicBool = AtomicBool::new(false);
/// Where the system tells nothing (no session bus), it is tried again after this long.
const TRY_AGAIN: Duration = Duration::from_secs(300);
static GAVE_UP: Mutex<Option<Instant>> = Mutex::new(None);

/// From now on the pages hear of changes, for as long as the card is on.
fn watch(app: &AppHandle) {
    let mut gave_up = GAVE_UP.lock().unwrap_or_else(PoisonError::into_inner);
    if !system::WATCHES || gave_up.is_some_and(|at| at.elapsed() < TRY_AGAIN) || WATCHED.swap(true, Ordering::AcqRel) {
        return;
    }
    *gave_up = None;
    let app = app.clone();
    let started = std::thread::Builder::new().name("nobi-media".into()).spawn(move || {
        let on = || crate::current(&app).island_media;
        system::watch(&on, &|| changed(&app));
        WATCHED.store(false, Ordering::Release);
        if on() {
            *GAVE_UP.lock().unwrap_or_else(PoisonError::into_inner) = Some(Instant::now());
            // Whoever waits to be told has to look for himself from now on.
            changed(&app);
        }
    });
    if started.is_err() {
        WATCHED.store(false, Ordering::Release);
    }
}

/// A song, a pause, a player that came or went: whoever shows them asks again. Whether something is watched
/// goes along, because that is shown also where the card is off.
pub fn changed(app: &AppHandle) {
    lull::nudge();
    hush::mend();
    for page in [crate::island::WINDOW_LABEL, crate::talk::LABEL] {
        let _ = app.emit_to(page, CHANGED, cinema::is_open());
    }
    // Whoever watches something with the mascot has it awake.
    let _ = app.emit_to(crate::buddy::LABEL, "buddy-watches", cinema::plays());
}

// ── What a player says of itself ─────────────────────────────────────────────

/// The name of a program in the id it plays under: "Spotify.exe", "org.mpris.MediaPlayer2.vlc",
/// "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify", "{6D809377-…}\VideoLAN\VLC\vlc.exe".
fn name_in(id: &str) -> String {
    let last = id.rsplit(['!', '\\', '/']).next().unwrap_or(id);
    // "Microsoft.ZuneMusic_8wekyb3d8bbwe!App" says it before the underscore; "Chrome._crx_…" is a page
    // of that browser's, kept as an app.
    let name = if last == "App" { id.split('_').next() } else { last.split("._crx_").next() }.unwrap_or(last);
    let name =
        name.rsplit_once('.').map_or(name, |(stem, end)| if end.eq_ignore_ascii_case("exe") { stem } else { end });
    let mut letters = name.chars();
    letters.next().map_or_else(String::new, |first| first.to_uppercase().chain(letters).collect())
}

/// Apple Music tells the artist and the album in one, "Artist — Album", and no album. Everybody else's
/// dash stays where it is: it may be part of a name.
#[cfg(any(windows, test))]
fn artist_and_album(id: &str, artist: &str, album: &str) -> (String, String) {
    match artist.split_once(" — ") {
        Some((artist, album_too)) if album.is_empty() && id.starts_with("AppleInc.AppleMusic") => {
            (artist.trim().into(), album_too.trim().into())
        }
        _ => (artist.into(), album.into()),
    }
}

/// Whether a player Windows tells of is Nobi's own window to watch in, which says it better itself
/// (`cinema`): it goes by Nobi's name, or by that of the web view, which other programs have as well.
#[cfg(any(windows, test))]
fn is_own(id: &str, title: &str, watched: Option<&str>) -> bool {
    let id = id.to_lowercase();
    let file = id.rsplit('\\').next().unwrap_or(&id);
    file == "nobi.exe" || id == "io.github.tahap0l.nobi" || id.contains("msedgewebview2") && watched == Some(title)
}

// ── Pictures ─────────────────────────────────────────────────────────────────

/// A cover larger than this isn't shown: the card is as wide as a hand.
#[cfg(any(target_os = "linux", windows, test))]
const COVER_MOST: u64 = 2 * 1024 * 1024;

/// A picture as a data URL; None for what isn't one, or is too large.
#[cfg(any(target_os = "linux", windows, test))]
fn data_url(bytes: &[u8]) -> Option<String> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    if bytes.is_empty() || bytes.len() as u64 > COVER_MOST {
        return None;
    }
    let mime = if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        "image/jpeg"
    } else if bytes.starts_with(b"\x89PNG") {
        "image/png"
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        "image/webp"
    } else if bytes.starts_with(b"BM") {
        "image/bmp"
    } else {
        return None;
    };
    Some(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

/// Pixels as Windows' shell hands out a program's picture (blue, green, red, how solid; the bottom line
/// first) as a file a page can show, without an encoder. The shell has multiplied the colours by how
/// solid they are; in a file they stand as they are.
#[cfg(any(windows, test))]
fn bmp_file(wide: i32, high: i32, mut pixels: Vec<u8>) -> Vec<u8> {
    // An old picture says of no pixel how solid it is: all of them are.
    let old = pixels.as_chunks::<4>().0.iter().all(|p| p[3] == 0);
    for p in pixels.as_chunks_mut::<4>().0 {
        match u32::from(p[3]) {
            0 if old => p[3] = 255,
            0 => {}
            solid => p[..3].iter_mut().for_each(|c| *c = (u32::from(*c) * 255 / solid).min(255) as u8),
        }
    }
    // BITMAPV4HEADER: the first that can say which bits are how solid it is.
    const FILE: u32 = 14;
    const ABOUT: u32 = 108;
    let size = pixels.len() as u32;
    let mut file = b"BM".to_vec();
    let mut put = |numbers: &[u32]| file.extend(numbers.iter().flat_map(|n| n.to_le_bytes()));
    put(&[FILE + ABOUT + size, 0, FILE + ABOUT]);
    put(&[ABOUT, wide as u32, high as u32, 1 | 32 << 16, 3, size, 0, 0, 0, 0]);
    put(&[0x00FF_0000, 0x0000_FF00, 0x0000_00FF, 0xFF00_0000]);
    put(&[u32::from_be_bytes(*b"sRGB")]);
    put(&[0; 12]);
    file.extend(pixels);
    file
}

#[cfg(test)]
mod tests {
    use super::*;

    fn player(source: &str, playing: bool) -> Media {
        Media {
            source: source.into(),
            player: source.to_uppercase(),
            title: "A song".into(),
            playing,
            ..Media::default()
        }
    }

    /// A room, and what happens in it one second after the other.
    struct Days {
        room: Room,
        now: Instant,
    }
    impl Days {
        fn new() -> Days {
            Days { room: Room::default(), now: Instant::now() }
        }
        /// Who is meant, once these are there: "+a" plays, "-a" pauses.
        fn see(&mut self, players: &[&str]) -> String {
            self.now += Duration::from_secs(1);
            let all = these(players);
            self.room.see(&all, self.now);
            self.room.meant(&all).map_or_else(String::new, |at| all[at].source.clone())
        }
    }
    fn these(players: &[&str]) -> Vec<Media> {
        players.iter().map(|p| player(&p[1..], p.starts_with('+'))).collect()
    }

    #[test]
    fn the_one_that_began_last_is_meant() {
        let mut d = Days::new();
        assert_eq!(d.see(&["-spotify"]), "spotify");
        assert_eq!(d.see(&["-spotify", "+chrome"]), "chrome", "a lecture begins");
        assert_eq!(d.see(&["+spotify", "+chrome"]), "spotify");
        assert_eq!(d.see(&["+chrome", "+spotify"]), "spotify", "whatever the order they are told in");
        assert_eq!(d.see(&["-spotify", "+chrome"]), "chrome");
        assert_eq!(d.see(&["-spotify", "-chrome"]), "chrome", "nobody plays: the one that did last");
        assert_eq!(d.see(&["-spotify"]), "spotify");
        assert_eq!(d.see(&[]), "");
    }

    #[test]
    fn a_player_goes_on_after_a_moment_and_has_not_begun_anew() {
        let mut d = Days::new();
        d.see(&["+spotify", "-chrome"]);
        assert_eq!(d.see(&["+spotify", "+chrome"]), "chrome");
        d.see(&["-spotify", "+chrome"]);
        assert_eq!(d.see(&["+spotify", "+chrome"]), "chrome", "Spotify was only between two songs");
        d.see(&["-spotify", "+chrome"]);
        d.now += Duration::from_secs(60);
        assert_eq!(d.see(&["+spotify", "+chrome"]), "spotify");
    }

    #[test]
    fn of_several_at_once_the_system_knows_best() {
        assert_eq!(Days::new().see(&["+a", "+b", "+c"]), "a");
        assert_eq!(Days::new().see(&["-a", "+b", "+c"]), "b");
        assert_eq!(Days::new().see(&["-a", "-b"]), "a");
    }

    #[test]
    fn the_one_the_user_picked_stays_until_it_quits() {
        let mut d = Days::new();
        d.see(&["+spotify", "+chrome", "-vlc"]);
        d.room.picked = Some("vlc".into());
        assert_eq!(d.see(&["+spotify", "+chrome", "-vlc"]), "vlc");
        assert_eq!(d.see(&["-spotify", "-chrome", "-vlc"]), "vlc");
        assert_eq!(d.see(&["+spotify", "-chrome", "-vlc"]), "vlc");
        assert_eq!(d.see(&["+spotify", "-chrome"]), "spotify");
        assert_eq!(d.see(&["+spotify", "-chrome", "+vlc"]), "vlc", "it was only between two films");
        d.see(&["+spotify", "-chrome"]);
        d.now += Duration::from_secs(60);
        assert_eq!(d.see(&["+spotify", "-chrome", "-vlc"]), "spotify", "back again it is one of many");
    }

    #[test]
    fn one_that_was_asked_for_has_the_card_before_it_begins() {
        let mut d = Days::new();
        d.see(&["+spotify", "+chrome"]);
        d.room.pick("cinema");
        assert_eq!(d.see(&["+spotify", "+chrome", "-cinema"]), "cinema");
        assert_eq!(d.see(&["+spotify", "+chrome", "+cinema"]), "cinema");
        d.see(&["+spotify", "+chrome"]);
        d.now += Duration::from_secs(60);
        assert_ne!(d.see(&["+spotify", "+chrome"]), "cinema");
        assert!(d.room.picked.is_none(), "its window was closed");
    }

    #[test]
    fn a_player_that_is_gone_between_two_songs_does_not_take_the_card() {
        let mut d = Days::new();
        d.see(&["+radio"]);
        assert_eq!(d.see(&["+radio", "+chrome"]), "chrome");
        d.see(&["+chrome"]);
        assert_eq!(d.see(&["+radio", "+chrome"]), "chrome");
    }

    #[test]
    fn a_player_that_cannot_be_seen_stands_behind_the_others() {
        let refused = Media { denied: true, title: String::new(), ..player("Spotify", false) };
        let mut room = Room::default();
        let both = [refused.clone(), player("Music", false)];
        room.see(&both, Instant::now());
        assert_eq!(room.meant(&both), Some(1));
        assert_eq!(room.meant(&[refused]), Some(0), "alone it says what is wrong");
    }

    #[test]
    fn pause_is_for_the_one_that_can_be_heard() {
        let mut d = Days::new();
        d.see(&["-spotify", "+chrome", "-vlc"]);
        d.room.picked = Some("spotify".into());
        let all = these(&["-spotify", "+chrome", "-vlc"]);
        assert_eq!(d.room.meant_for(Act::Pause, &all), Some(1));
        for act in [Act::Play, Act::Next, Act::Shuffle(true)] {
            assert_eq!(d.room.meant_for(act, &all), Some(0), "{act:?} is for the one on the card");
        }
        let still = these(&["-spotify", "-chrome", "-vlc"]);
        assert_eq!(d.room.meant_for(Act::Pause, &still), Some(0));
        assert_eq!(d.room.meant_for(Act::Pause, &[]), None);
    }

    #[test]
    fn the_players_keep_their_places() {
        let mut d = Days::new();
        d.see(&["+b"]);
        d.see(&["+b", "-a"]);
        let faces = |d: &Days, players: &[&str], shown: usize| -> String {
            d.room.faces(&these(players), shown).iter().map(|f| f.source.clone()).collect()
        };
        assert_eq!(faces(&d, &["+b"], 0), "", "one alone is no choice");
        assert_eq!(faces(&d, &["+b", "-a"], 0), "ba");
        assert_eq!(faces(&d, &["-a", "+b"], 0), "ba", "in the order they came");
        // Six of them: the shown one and those that play, then the ones that came first.
        let six = ["-b", "-a", "-c", "-d", "+e", "-f"];
        d.see(&six);
        assert_eq!(faces(&d, &six, 5), "baef");
    }

    #[test]
    fn a_switch_that_does_not_move_is_not_offered_until_the_player_quits() {
        let mut d = Days::new();
        d.see(&["+spotify", "+vlc"]);
        d.room.deaf.insert(("spotify".into(), Switch::Shuffle));
        let all = |source: &str| {
            let all = Media {
                shuffle: Some(false),
                repeat: Some(Repeat::Off),
                rate: Some(1.0),
                can_rate: true,
                ..player(source, true)
            };
            let seen = d.room.without_the_deaf(all);
            (seen.shuffle.is_some(), seen.repeat.is_some(), seen.can_rate)
        };
        assert_eq!(all("spotify"), (false, true, true));
        assert_eq!(all("vlc"), (true, true, true));
        d.see(&["+vlc"]);
        d.now += Duration::from_secs(60);
        d.see(&["+vlc", "+spotify"]);
        assert!(d.room.deaf.is_empty(), "another version of it may obey");
    }

    #[test]
    fn what_plays_in_nobis_own_window_is_no_other_player() {
        let own = |id: &str, title: &str| is_own(id, title, Some("A video"));
        assert!(own("io.github.tahap0l.nobi", "anything") && own(r"C:\Users\me\AppData\Local\Nobi\nobi.exe", ""));
        assert!(own("msedgewebview2.exe", "A video"));
        // Another program that shows its pages the same way, and the same video in a browser.
        assert!(!own("msedgewebview2.exe", "A song") && !own("Chrome", "A video") && !own("Nobicorder.exe", "A video"));
        assert!(!is_own("msedgewebview2.exe", "A video", None));
    }

    #[test]
    fn a_switch_is_believed_by_what_the_player_says_afterwards() {
        let now = Media { shuffle: Some(false), repeat: Some(Repeat::All), rate: Some(1.25), ..Media::default() };
        assert!(took(Act::Shuffle(false), &now) && !took(Act::Shuffle(true), &now));
        assert!(took(Act::Repeat(Repeat::All), &now) && !took(Act::Repeat(Repeat::One), &now));
        assert!(took(Act::Rate(1.25), &now) && !took(Act::Rate(1.5), &now));
        assert!(!took(Act::Shuffle(false), &Media::default()), "a player that says nothing hasn't done it");
        assert!(took(Act::Next, &now));
    }

    #[test]
    fn only_what_a_player_can_be_told_gets_through() {
        assert_eq!(act("pause", None), Some(Act::Pause));
        assert_eq!(act("repeat-one", None), Some(Act::Repeat(Repeat::One)));
        assert_eq!(act("rate", Some(1.5)), Some(Act::Rate(1.5)));
        for (name, value) in [
            ("toggle", None),
            ("stop", None),
            ("", None),
            ("rate", None),
            ("rate", Some(0.0)),
            ("rate", Some(f64::NAN)),
        ] {
            assert_eq!(act(name, value), None, "{name} {value:?}");
        }
    }

    /// A press on the time bar sends a share of the length (62 % of 215 s are 133886.36… ms).
    #[test]
    fn a_place_need_not_be_a_whole_number() {
        let sent: Option<f64> = serde_json::from_value(serde_json::json!(133886.36363636362)).unwrap();
        assert_eq!(act("seek", sent), Some(Act::Seek(133886)));
        let whole: Option<f64> = serde_json::from_value(serde_json::json!(133886)).unwrap();
        assert_eq!(act("seek", whole), Some(Act::Seek(133886)), "a whole number still reads");
        assert_eq!(act("seek", Some(0.4)), Some(Act::Seek(0)));
        for bad in [None, Some(-1.0), Some(f64::NAN), Some(f64::INFINITY), Some(1e300)] {
            assert_eq!(act("seek", bad), None, "{bad:?}");
        }
    }

    #[test]
    fn the_player_is_asked_only_with_the_card_on_or_when_the_user_asks() {
        assert!(allowed(true, None));
        assert!(allowed(true, Some(false)));
        assert!(!allowed(false, None), "the card is off and nobody asked");
        assert!(!allowed(false, Some(false)));
        assert!(allowed(false, Some(true)), "/play typed in the assistant");
    }

    #[test]
    fn a_player_that_hangs_is_asked_once_at_a_time() {
        // The only test that looks through `look`: what it remembers is shared.
        let titles = |all: Vec<Media>| all.into_iter().map(|m| m.title).collect::<Vec<_>>();
        let one = |title: &str| vec![Media { title: title.into(), ..Media::default() }];
        const AT_ONCE: Duration = Duration::ZERO;
        assert_eq!(titles(look(AT_ONCE, || one("First"))), ["First"]);
        let (started, wait_started) = std::sync::mpsc::channel();
        let (release, wait_release) = std::sync::mpsc::channel::<()>();
        let slow = std::thread::spawn(move || {
            look(AT_ONCE, move || {
                started.send(()).unwrap();
                wait_release.recv().unwrap();
                vec![Media { title: "Second".into(), ..Media::default() }]
            })
        });
        wait_started.recv().unwrap();
        // Whoever can't wait hears what was known last, and the player isn't asked again.
        for _ in 0..20 {
            assert_eq!(titles(look(AT_ONCE, || panic!("asked while busy"))), ["First"]);
        }
        // Whoever has just heard of a change waits for its turn, and sees what is true then.
        let patient = std::thread::spawn(|| look(TURN, Vec::new));
        release.send(()).unwrap();
        assert_eq!(titles(slow.join().unwrap()), ["Second"]);
        assert!(patient.join().unwrap().is_empty());
        assert_eq!(titles(look(AT_ONCE, || one("Third"))), ["Third"]);
    }

    #[test]
    fn a_program_without_a_name_gets_the_one_in_its_id() {
        for (id, name) in [
            ("Spotify.exe", "Spotify"),
            ("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify", "Spotify"),
            ("{6D809377-6AF0-444B-8957-A3773F02200E}\\VideoLAN\\VLC\\vlc.exe", "Vlc"),
            ("Microsoft.ZuneMusic_8wekyb3d8bbwe!App", "ZuneMusic"),
            ("AppleInc.AppleMusicWin_nzyj5cx40ttqa!App", "AppleMusicWin"),
            ("com.squirrel.TIDAL.TIDAL", "TIDAL"),
            ("Chrome", "Chrome"),
            ("Chrome._crx_cinhimbnkkaeohfgghhklpknlkffjgod", "Chrome"),
            ("org.mpris.MediaPlayer2.vlc", "Vlc"),
            ("", ""),
        ] {
            assert_eq!(name_in(id), name, "{id}");
        }
    }

    #[test]
    fn apple_music_says_the_album_with_the_artist() {
        let apple = "AppleInc.AppleMusicWin_nzyj5cx40ttqa!App";
        let split = |id: &str, artist: &str, album: &str| {
            let (artist, album) = artist_and_album(id, artist, album);
            format!("{artist}/{album}")
        };
        assert_eq!(split(apple, "Barış Manço — 2023", ""), "Barış Manço/2023");
        assert_eq!(split(apple, "A — B — C", ""), "A/B — C", "an album may have a dash of its own");
        assert_eq!(split(apple, "A — B", "C"), "A — B/C", "it says the album by now");
        assert_eq!(split(apple, "Barış Manço", ""), "Barış Manço/");
        assert_eq!(split("Spotify.exe", "Simon — Garfunkel", ""), "Simon — Garfunkel/", "part of a name");
    }

    /// Two by two: a red half see-through, nothing, blue, white. Chrome 158 showed it as that.
    #[test]
    fn a_picture_of_windows_becomes_a_file() {
        let pixels = [[0, 0, 128, 128], [0, 0, 0, 0], [255, 0, 0, 255], [255, 255, 255, 255]].concat();
        let file = bmp_file(2, 2, pixels);
        assert_eq!((file.len(), &file[..2], file[2]), (14 + 108 + 16, b"BM".as_slice(), 138));
        assert_eq!((file[10], file[14], file[18], file[22], file[26], file[28]), (122, 108, 2, 2, 1, 32));
        assert_eq!(file[122..130], [0, 0, 255, 128, 0, 0, 0, 0], "the red is itself again");
        assert!(data_url(&file).unwrap().starts_with("data:image/bmp;base64,Qk"));
        let old = bmp_file(1, 1, vec![1, 2, 3, 0]);
        assert_eq!(old[122..], [1, 2, 3, 255], "nothing in it is said to be solid: all is");
    }

    /// The page reads these names (`IslandMedia` in src/core/bridge.ts).
    #[test]
    fn what_a_player_does_not_have_is_not_sent() {
        let plain = Playing { media: player("a", true), players: Vec::new(), watched: true, stops: None };
        let sent = serde_json::to_value(&plain).unwrap();
        for absent in [
            "icon", "album", "shuffle", "repeat", "rate", "canRate", "video", "denied", "players", "stops", "pid",
            "coverAt",
        ] {
            assert!(sent.get(absent).is_none(), "{absent}");
        }
        assert_eq!(
            (&sent["title"], &sent["canNext"], &sent["watched"]),
            (&"A song".into(), &false.into(), &true.into())
        );
        let all = Media {
            shuffle: Some(true),
            repeat: Some(Repeat::One),
            rate: Some(1.5),
            can_rate: true,
            video: true,
            ..plain.media
        };
        let sent = serde_json::to_value(&all).unwrap();
        assert_eq!((&sent["repeat"], &sent["shuffle"], &sent["canRate"]), (&"one".into(), &true.into(), &true.into()));
    }
}

/// With real players on a session bus of their own: `cargo test … -- --ignored mpris_`.
#[cfg(all(test, target_os = "linux"))]
mod live {
    use super::*;

    fn now(source: &str) -> Media {
        look(TURN, system::players).into_iter().find(|p| p.source == source).expect(source)
    }

    /// Each command, and how the player stood a moment later. What it says yes to and doesn't do is not
    /// offered any more; everything else has to have happened.
    #[test]
    #[ignore = "needs a session bus with players"]
    fn mpris_every_player_does_what_it_is_told() {
        let all = look(TURN, system::players);
        assert!(!all.is_empty(), "no player");
        for p in &all {
            let source = p.source.as_str();
            println!("{} ({source}): {:?}", p.player, p.title);
            let told = |act: Act| {
                let ok = tell(Some(source), act, true).ok;
                let now = now(source);
                println!(
                    "  {act:?}: {ok}, plays {}, at {:?}, {:?} {:?} {:?}",
                    now.playing, now.position_ms, now.shuffle, now.repeat, now.rate
                );
                (ok, now)
            };
            assert!(!told(Act::Pause).1.playing && !told(Act::Pause).1.playing, "twice is once");
            assert!(told(Act::Play).1.playing);
            if p.can_seek {
                let at = told(Act::Seek(30_000)).1.position_ms.unwrap();
                assert!((29_900..32_000).contains(&at), "{at}");
            }
            for act in [Act::Shuffle(true), Act::Shuffle(false), Act::Repeat(Repeat::One), Act::Repeat(Repeat::Off)] {
                let offered = if matches!(act, Act::Shuffle(_)) { p.shuffle.is_some() } else { p.repeat.is_some() };
                if offered {
                    let (ok, now) = told(act);
                    assert_eq!(ok, took(act, &now));
                }
            }
            if p.can_rate {
                assert!(told(Act::Rate(1.5)).0 && told(Act::Rate(1.0)).0);
            }
            if p.can_next {
                assert!(told(Act::Next).0);
            }
        }
        // "Pause" without a name: one after the other falls silent, and then it says no.
        for _ in &all {
            assert!(tell(None, Act::Pause, true).ok);
        }
        assert!(look(TURN, system::players).iter().all(|p| !p.playing));
        assert!(!tell(None, Act::Pause, true).ok, "nothing plays, and nothing begins to");
        assert!(look(TURN, system::players).iter().all(|p| !p.playing));
    }
}
