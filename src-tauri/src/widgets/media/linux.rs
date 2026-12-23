//! Linux: any player that speaks MPRIS on the session bus (Spotify, VLC, Firefox, Chromium, mpv with
//! its plugin…). Covers are shown only when the player points at a local file; nothing is downloaded.
//!
//! Only players that are running are asked: every call goes out with D-Bus's "no auto start" flag, so
//! a player that has just quit (or one the bus could start on demand) is never started by asking it
//! something.
//!
//! What the players make of MPRIS was tried with the real ones, and `tell` goes by that.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use dbus::arg::{PropMap, RefArg, Variant};
use dbus::blocking::stdintf::org_freedesktop_dbus::Properties;
use dbus::blocking::{BlockingSender, Connection, Proxy};
use dbus::strings::BusName;
use dbus::Message;

use super::{data_url, Act, Media, Repeat, COVER_MOST};
use crate::sys;

const PREFIX: &str = "org.mpris.MediaPlayer2.";
const PATH: &str = "/org/mpris/MediaPlayer2";
const ROOT: &str = "org.mpris.MediaPlayer2";
const PLAYER: &str = "org.mpris.MediaPlayer2.Player";
const BUS: &str = "org.freedesktop.DBus";
const TIMEOUT: Duration = Duration::from_millis(400);

/// Mirrors whichever player was used last: it would stand there twice.
const MIRROR: &str = "org.mpris.MediaPlayer2.playerctld";
/// What WebKitGTK's pages (GNOME Web) call every track.
const WEBKIT_TRACK: &str = "/org/mpris/MediaPlayer2/webkit";

/// The session bus, sending every call with NO_AUTO_START.
struct Running<'a>(&'a Connection);

impl BlockingSender for Running<'_> {
    fn send_with_reply_and_block(&self, mut msg: Message, timeout: Duration) -> Result<Message, dbus::Error> {
        msg.set_auto_start(false);
        self.0.send_with_reply_and_block(msg, timeout)
    }
}

/// `name` when it is an MPRIS player's bus name, checked the way D-Bus checks it. The page hands the
/// name back for the buttons, so it is not trusted: dbus-rs panics on an invalid name, which would end
/// the app.
fn player_name(name: &str) -> Option<BusName<'static>> {
    // libdbus reads a name up to a NUL: one inside would name another player.
    if !name.starts_with(PREFIX) || name.len() > 255 || name.contains('\0') {
        return None;
    }
    BusName::new(name).ok()
}

fn at<'a, 'c>(conn: &'c Running<'c>, bus: BusName<'a>) -> Proxy<'a, &'c Running<'c>> {
    Proxy::new(bus, PATH, TIMEOUT, conn)
}

/// Every player's name with the connection behind it. Two names of one connection are one player.
fn on_the_bus(conn: &Connection) -> Vec<(BusName<'static>, String)> {
    let bus = conn.with_proxy(BUS, "/org/freedesktop/DBus", TIMEOUT);
    let names: Result<(Vec<String>,), _> = bus.method_call(BUS, "ListNames", ());
    let mut names = names.map(|(names,)| names).unwrap_or_default();
    // The shorter of two names is the one that stays the same.
    names.sort_by_key(|name| (name.len(), name.clone()));
    let mut all: Vec<(BusName<'static>, String)> = Vec::new();
    for name in names.iter().filter(|name| *name != MIRROR).filter_map(|name| player_name(name)) {
        let owner: Result<(String,), _> = bus.method_call(BUS, "GetNameOwner", (&*name,));
        let Ok((owner,)) = owner else { continue };
        if all.iter().all(|(_, other)| *other != owner) {
            all.push((name, owner));
        }
    }
    all
}

// ── What a player says ───────────────────────────────────────────────────────

fn text(map: &PropMap, key: &str) -> Option<String> {
    map.get(key)?.0.as_str().map(str::to_string)
}
fn int(map: &PropMap, key: &str) -> Option<i64> {
    let v = &map.get(key)?.0;
    v.as_i64().or_else(|| v.as_u64().and_then(|u| i64::try_from(u).ok()))
}
fn yes(map: &PropMap, key: &str) -> Option<bool> {
    int(map, key).map(|v| v != 0)
}
fn float(map: &PropMap, key: &str) -> Option<f64> {
    map.get(key)?.0.as_f64().filter(|v| v.is_finite())
}
/// Names, one by one or, from a careless player, as one text.
fn names(map: &PropMap, key: &str) -> String {
    let Some(v) = map.get(key) else { return String::new() };
    let one = |v: &dyn RefArg| v.as_str().map(str::to_string);
    one(&v.0).unwrap_or_else(|| v.0.as_iter().into_iter().flatten().filter_map(one).collect::<Vec<_>>().join(", "))
}
/// The track, which stands inside the other properties: what plays and whether it plays are of one moment.
fn track(props: &PropMap) -> PropMap {
    let Some(entries) = props.get("Metadata").and_then(|v| v.0.as_iter()) else { return PropMap::new() };
    let mut entries = entries;
    let mut out = HashMap::new();
    while let (Some(key), Some(value)) = (entries.next(), entries.next()) {
        if let Some(key) = key.as_str() {
            // The value stands in a variant of its own.
            let value = value.as_iter().and_then(|mut v| v.next().map(RefArg::box_clone));
            out.extend(value.map(|value| (key.to_string(), Variant(value))));
        }
    }
    out
}

/// What the picture of a film ends in, among the files a player has open.
const FILMS: [&str; 9] = [".mp4", ".mkv", ".webm", ".avi", ".mov", ".m4v", ".ts", ".mpg", ".wmv"];

/// A player's answer as the card shows it; None when it is stopped or says nothing useful.
fn read(source: String, face: &Face, props: &PropMap) -> Option<Media> {
    let playing = match text(props, "PlaybackStatus").as_deref() {
        Some("Playing") => true,
        Some("Paused") => false,
        _ => return None,
    };
    let track = track(props);
    let title = text(&track, "xesam:title").filter(|title| !title.trim().is_empty())?;
    let can = |key| yes(props, key).unwrap_or(false);
    let duration_ms = int(&track, "mpris:length").filter(|us| *us > 0).map(|us| us as u64 / 1000);
    let position_ms = duration_ms.and(int(props, "Position")).map(|us| us.max(0) as u64 / 1000);
    // A browser says how fast it plays, and that it plays at this speed only.
    let changes_speed = float(props, "MaximumRate") > float(props, "MinimumRate").or(Some(1.0));
    let url = text(&track, "xesam:url").unwrap_or_default().to_lowercase();
    Some(Media {
        source,
        player: face.name.clone(),
        icon: face.icon.clone(),
        title,
        artist: names(&track, "xesam:artist"),
        album: text(&track, "xesam:album").unwrap_or_default(),
        playing,
        artwork: None,
        can_previous: can("CanGoPrevious"),
        can_toggle: can("CanPause") || can("CanPlay"),
        can_next: can("CanGoNext"),
        can_seek: duration_ms.is_some() && can("CanSeek"),
        position_ms: position_ms.zip(duration_ms).map(|(at, whole)| at.min(whole)),
        duration_ms,
        shuffle: yes(props, "Shuffle"),
        repeat: match text(props, "LoopStatus").as_deref() {
            Some("None") => Some(Repeat::Off),
            Some("Track") => Some(Repeat::One),
            Some("Playlist") => Some(Repeat::All),
            _ => None,
        },
        rate: float(props, "Rate"),
        can_rate: changes_speed,
        video: FILMS.iter().any(|end| url.ends_with(end)),
        denied: false,
        cover_at: text(&track, "mpris:artUrl").unwrap_or_default(),
        pid: face.pid,
    })
}

pub fn players() -> Vec<Media> {
    let Ok(conn) = Connection::new_session() else { return Vec::new() };
    let running = Running(&conn);
    let there = on_the_bus(&conn);
    let mut faces = FACES.lock().unwrap_or_else(PoisonError::into_inner);
    let faces = faces.get_or_insert_default();
    faces.retain(|owner, _| there.iter().any(|(_, other)| other == owner));
    let mut browsers = Vec::new();
    let mut all: Vec<Media> = Vec::new();
    for (bus, owner) in there {
        let player = at(&running, bus.clone());
        let Ok(props) = player.get_all(PLAYER) else { continue };
        let face = match faces.get(&owner) {
            Some(face) => face.clone(),
            // One that has no time for this question yet is asked again.
            None => match player.get_all(ROOT) {
                Ok(props) => faces.entry(owner).or_insert(face(&conn, &props, &bus)).clone(),
                Err(_) => face(&conn, &PropMap::new(), &bus),
            },
        };
        // What plays in Nobi's own window to watch in tells it better itself (`cinema`).
        if face.own {
            continue;
        }
        // Plasma's browser extension speaks for the browser, and says which one it is.
        browsers.extend(int(&track(&props), "kde:pid"));
        all.extend(read(bus.to_string(), &face, &props));
    }
    all.retain(|p| !browsers.contains(&i64::from(p.pid)));
    once(&mut all);
    // The bus has no idea of who comes first.
    all.sort_by_key(|p| !p.playing);
    all
}

/// VLC can stand there twice, by two connections. One process may speak for several players as well
/// (KDE Connect does, for those of a phone): they play different things.
fn once(all: &mut Vec<Media>) {
    let mut seen = Vec::new();
    all.retain(|p| {
        let what = (p.pid, p.title.clone(), p.artist.clone());
        let new = p.pid == 0 || !seen.contains(&what);
        seen.push(what);
        new
    });
}

/// The cover, read from the disk: a `file://` address, and small enough.
pub fn cover(media: &Media) -> Option<String> {
    let path = percent_decode(media.cover_at.strip_prefix("file://")?)?;
    data_url(&sys::read_at_most(Path::new(&path), COVER_MOST)?)
}

fn percent_decode(s: &str) -> Option<String> {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = std::str::from_utf8(bytes.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

// ── Who it is ────────────────────────────────────────────────────────────────

/// What a player is, besides what it plays. Asked once, for as long as it runs.
#[derive(Clone)]
struct Face {
    name: String,
    icon: Option<String>,
    pid: u32,
    /// A page of Nobi's plays there: WebKitGTK puts some of what it plays on the bus.
    own: bool,
}

/// By the connection behind the name.
static FACES: Mutex<Option<HashMap<String, Face>>> = Mutex::new(None);

/// `props`: what the player says of itself.
fn face(conn: &Connection, props: &PropMap, bus: &BusName) -> Face {
    let own = bus.trim_start_matches(PREFIX).split('.').next().unwrap_or_default().to_string();
    let name = text(props, "Identity").filter(|name| !name.trim().is_empty()).unwrap_or(own);
    let entry = text(props, "DesktopEntry").filter(|entry| !entry.is_empty());
    // A browser gives no entry: it has the browser's name, with a dash.
    let entry = entry.unwrap_or_else(|| name.to_lowercase().replace(' ', "-"));
    let bus_itself = conn.with_proxy(BUS, "/org/freedesktop/DBus", TIMEOUT);
    let pid: Result<(u32,), _> = bus_itself.method_call(BUS, "GetConnectionUnixProcessID", (&**bus,));
    let pid = pid.map_or(0, |(pid,)| pid);
    let own = pid != 0 && crate::jump::parents(pid).contains(&std::process::id());
    Face { icon: icon_of(&entry, &data_folders()), name, pid, own }
}

/// Where the system keeps programs' entries and pictures, the user's own first.
fn data_folders() -> Vec<PathBuf> {
    let own = std::env::var_os("XDG_DATA_HOME").map(PathBuf::from).filter(|p| p.is_absolute());
    let own = own.unwrap_or_else(|| sys::home().join(".local/share"));
    let shared = std::env::var("XDG_DATA_DIRS").ok().filter(|dirs| !dirs.is_empty());
    let shared = shared.unwrap_or_else(|| "/usr/local/share:/usr/share".into());
    let mut all = vec![own.join("flatpak/exports/share"), own];
    all.extend(shared.split(':').map(PathBuf::from).filter(|p| p.is_absolute()));
    all.extend(["/var/lib/flatpak/exports/share", "/var/lib/snapd/desktop", "/usr/share"].map(PathBuf::from));
    all
}

const ICON_SIZES: [&str; 5] = ["64x64", "48x48", "128x128", "256x256", "32x32"];
const ICON_MOST: u64 = 256 * 1024;

/// The picture of the program whose `.desktop` entry is called `entry`, as a data URL.
fn icon_of(entry: &str, folders: &[PathBuf]) -> Option<String> {
    // It comes from another program and becomes part of a path.
    let plain = |name: &str| !name.starts_with('.') && name.chars().all(|c| c.is_alphanumeric() || "._-+".contains(c));
    let entry = entry.strip_suffix(".desktop").unwrap_or(entry);
    if entry.is_empty() || !plain(entry) {
        return None;
    }
    let named = |folder: &PathBuf| {
        let programs = folder.join("applications");
        let file = programs.join(format!("{entry}.desktop"));
        // "Brave" is brave-browser, "Vivaldi" vivaldi-stable.
        let longer = || {
            let mut all: Vec<PathBuf> = std::fs::read_dir(&programs).ok()?.flatten().map(|file| file.path()).collect();
            all.sort();
            all.into_iter().find(|path| {
                let name = path.file_name().and_then(|name| name.to_str()).unwrap_or_default();
                name.strip_prefix(entry).is_some_and(|rest| rest.starts_with('-') && rest.ends_with(".desktop"))
            })
        };
        let path = if file.is_file() { Some(file) } else { longer() };
        let said = String::from_utf8(sys::read_at_most(&path?, ICON_MOST)?).ok()?;
        let icon = sys::entry_lines(&said).find(|(key, _)| *key == "Icon")?.1;
        Some(icon.to_string())
    };
    let icon = folders.iter().find_map(named).unwrap_or_else(|| entry.to_string());
    if icon.starts_with('/') {
        return picture(Path::new(&icon));
    }
    if !plain(&icon) {
        return None;
    }
    let sized = ICON_SIZES.map(|size| format!("icons/hicolor/{size}/apps/{icon}.png"));
    let more = [
        format!("icons/hicolor/scalable/apps/{icon}.svg"),
        format!("pixmaps/{icon}.png"),
        format!("pixmaps/{icon}.svg"),
    ];
    sized.iter().chain(&more).find_map(|file| folders.iter().find_map(|folder| picture(&folder.join(file))))
}

fn picture(path: &Path) -> Option<String> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let bytes = sys::read_at_most(path, ICON_MOST)?;
    if path.extension().is_some_and(|end| end == "svg") {
        // In an <img> it is a picture and nothing else: no script of its own, nothing fetched.
        return Some(format!("data:image/svg+xml;base64,{}", STANDARD.encode(bytes)));
    }
    data_url(&bytes)
}

// ── Telling it ───────────────────────────────────────────────────────────────

pub fn tell(media: &Media, act: Act) -> bool {
    // Only ever talk to an MPRIS player, never to an arbitrary bus name.
    let Some(bus) = player_name(&media.source) else { return false };
    let Ok(conn) = Connection::new_session() else { return false };
    let running = Running(&conn);
    let player = at(&running, bus);
    let call = |name: &str| player.method_call::<(), _, _, _>(PLAYER, name, ());
    let done = match act {
        Act::Previous => call("Previous"),
        Act::Next => call("Next"),
        Act::Play => call("Play"),
        // What can't pause, a live stream, can stop.
        Act::Pause => match player.get::<bool>(PLAYER, "CanPause") {
            Ok(false) => call("Stop"),
            _ => call("Pause"),
        },
        Act::Seek(ms) => return seek(&player, ms),
        Act::Shuffle(on) => player.set(PLAYER, "Shuffle", on),
        Act::Repeat(which) => {
            let word = match which {
                Repeat::Off => "None",
                Repeat::One => "Track",
                Repeat::All => "Playlist",
            };
            player.set(PLAYER, "LoopStatus", word.to_string())
        }
        Act::Rate(rate) => player.set(PLAYER, "Rate", rate),
        Act::Show => return show(&player, media.pid),
        Act::Pick => return true,
        Act::Out | Act::Louder(_) => return false,
    };
    done.is_ok()
}

/// To a place, by the way this player understands. A distance is the last resort: Chrome hands it to
/// the page without the number, and the page jumps by a step of its own.
fn seek(player: &Proxy<&Running>, ms: u64) -> bool {
    let Ok(props) = player.get_all(PLAYER) else { return false };
    let to = i64::try_from(ms.saturating_mul(1000)).unwrap_or(i64::MAX);
    let track = text(&track(&props), "mpris:trackid").unwrap_or_default();
    let jump = |by: i64| player.method_call::<(), _, _, _>(PLAYER, "Seek", (by,)).is_ok();
    // WebKitGTK refuses `SetPosition`, and takes `Seek` for a place.
    if track == WEBKIT_TRACK {
        return jump(to);
    }
    match dbus::Path::new(track) {
        Ok(track) => player.method_call::<(), _, _, _>(PLAYER, "SetPosition", (track, to)).is_ok(),
        Err(_) => jump(to - int(&props, "Position").unwrap_or(0)),
    }
}

/// Its window comes to the front: it does that itself, or its window is looked for.
fn show(player: &Proxy<&Running>, pid: u32) -> bool {
    if matches!(player.get::<bool>(ROOT, "CanRaise"), Ok(true)) {
        return player.method_call::<(), _, _, _>(ROOT, "Raise", ()).is_ok();
    }
    pid != 0 && crate::focus::focus_chain(&crate::jump::parents(pid))
}

// ── Being told ───────────────────────────────────────────────────────────────

pub const WATCHES: bool = true;

/// How often it looks whether anybody still wants to hear of it, while nothing happens.
const IDLE: Duration = Duration::from_secs(60);
/// A new song comes in several pieces…
const PIECES: Duration = Duration::from_millis(60);
/// …and from a player that talks all the time not more than this often.
const BREATH: Duration = Duration::from_millis(500);

/// Tells `changed` when a player says something new, comes or goes. Ends when nobody wants to hear of
/// it (`on`) or the bus is gone.
pub fn watch(on: &dyn Fn() -> bool, changed: &dyn Fn()) {
    let Ok(conn) = Connection::new_session() else { return };
    // Not `Seeked`: Chrome sends one whenever a page says where it is, four times a second.
    let rules = [
        format!("type='signal',interface='org.freedesktop.DBus.Properties',member='PropertiesChanged',path='{PATH}'"),
        format!("type='signal',sender='{BUS}',interface='{BUS}',member='NameOwnerChanged',arg0namespace='{ROOT}'"),
    ];
    if rules.iter().any(|rule| conn.add_match_no_cb(rule).is_err()) {
        return;
    }
    let next = |patience| conn.channel().blocking_pop_message(patience);
    let mut told: Option<Instant> = None;
    while on() {
        match next(IDLE) {
            Ok(Some(msg)) if matters(&msg) => {
                if let Some(rest) = told.and_then(|at| BREATH.checked_sub(at.elapsed())) {
                    std::thread::sleep(rest);
                }
                let until = Instant::now() + 4 * PIECES;
                while Instant::now() < until && matches!(next(PIECES), Ok(Some(_))) {}
                told = Some(Instant::now());
                changed();
            }
            Ok(_) => {}
            Err(_) => return,
        }
    }
}

/// Whether the message is of something the card shows. (Some players tell their place every second.)
fn matters(msg: &Message) -> bool {
    match msg.member().as_deref() {
        Some("NameOwnerChanged") => true,
        Some("PropertiesChanged") => {
            let (interface, new, gone): (Option<String>, Option<PropMap>, Option<Vec<String>>) = msg.get3();
            let (new, gone) = (new.unwrap_or_default(), gone.unwrap_or_default());
            let shown = |name: &String| !matches!(name.as_str(), "Position" | "Volume" | "MinimumRate" | "MaximumRate");
            interface.as_deref() == Some(PLAYER) && (new.keys().any(shown) || gone.iter().any(shown))
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    type Entries = Vec<(&'static str, Box<dyn RefArg>)>;

    fn props(entries: Entries) -> PropMap {
        entries.into_iter().map(|(key, value)| (key.to_string(), Variant(value))).collect()
    }
    fn with_track(mut all: PropMap, entries: Entries) -> PropMap {
        all.insert("Metadata".into(), Variant(Box::new(props(entries))));
        all
    }
    fn vlc() -> Face {
        Face { name: "VLC media player".into(), icon: None, pid: 7, own: false }
    }

    /// As VLC 3.0.20 said it.
    #[test]
    fn a_player_with_every_switch() {
        let said = with_track(
            props(vec![
                ("PlaybackStatus", Box::new("Playing".to_string())),
                ("LoopStatus", Box::new("None".to_string())),
                ("Shuffle", Box::new(false)),
                ("Rate", Box::new(1.0)),
                ("MinimumRate", Box::new(0.032)),
                ("MaximumRate", Box::new(32.0)),
                ("Position", Box::new(8_202_293_i64)),
                ("CanGoNext", Box::new(true)),
                ("CanGoPrevious", Box::new(true)),
                ("CanPause", Box::new(true)),
                ("CanSeek", Box::new(true)),
            ]),
            vec![
                ("mpris:trackid", Box::new(dbus::Path::new("/org/videolan/vlc/playlist/4").unwrap())),
                ("xesam:title", Box::new("İkinci Parça".to_string())),
                ("xesam:artist", Box::new(vec!["Başka Biri".to_string(), "Bir Dost".to_string()])),
                ("xesam:url", Box::new("file:///home/a/ikinci.mp3".to_string())),
                ("mpris:length", Box::new(200_077_877_i64)),
            ],
        );
        let m = read("org.mpris.MediaPlayer2.vlc".into(), &vlc(), &said).unwrap();
        assert_eq!((m.title.as_str(), m.artist.as_str()), ("İkinci Parça", "Başka Biri, Bir Dost"));
        assert_eq!((m.position_ms, m.duration_ms, m.can_seek), (Some(8_202), Some(200_077), true));
        assert_eq!((m.shuffle, m.repeat, m.rate), (Some(false), Some(Repeat::Off), Some(1.0)));
        assert!(m.can_rate && !m.video);
        assert_eq!((m.player.as_str(), m.pid), ("VLC media player", 7));
    }

    /// As Chrome 158 said it: one speed, no shuffle, no repeat.
    #[test]
    fn a_browser_offers_no_switch_it_doesnt_have() {
        let said = with_track(
            props(vec![
                ("PlaybackStatus", Box::new("Paused".to_string())),
                ("Rate", Box::new(1.0)),
                ("MinimumRate", Box::new(1.0)),
                ("MaximumRate", Box::new(1.0)),
                ("Volume", Box::new(1.0)),
                ("CanSeek", Box::new(true)),
                ("Position", Box::new(130_000_000_i64)),
            ]),
            vec![
                ("xesam:title", Box::new("Sekmedeki video".to_string())),
                ("xesam:artist", Box::new("Bir kanal".to_string())),
                ("mpris:length", Box::new(120_008_000_u64)),
                ("mpris:artUrl", Box::new("file:///tmp/.org.chromium.Chromium.5XBI2s".to_string())),
            ],
        );
        let m = read("org.mpris.MediaPlayer2.chromium.instance1".into(), &vlc(), &said).unwrap();
        assert_eq!((m.shuffle, m.repeat), (None, None));
        assert!(!m.playing && !m.can_next && !m.can_toggle && !m.can_rate);
        assert_eq!(m.artist, "Bir kanal", "one text instead of a list");
        assert_eq!(m.position_ms, m.duration_ms, "no further than the end");
        assert_eq!(m.cover_at, "file:///tmp/.org.chromium.Chromium.5XBI2s");
    }

    #[test]
    fn one_that_is_stopped_or_has_no_name_for_it_is_not_there() {
        let track = || -> Entries { vec![("xesam:title", Box::new("A film.mkv".to_string()))] };
        let state = |word: &str| props(vec![("PlaybackStatus", Box::new(word.to_string()))]);
        assert!(read("x".into(), &vlc(), &with_track(state("Playing"), track())).is_some());
        assert!(read("x".into(), &vlc(), &with_track(state("Stopped"), track())).is_none());
        assert!(read("x".into(), &vlc(), &state("Playing")).is_none(), "no track");
        let blank: Entries = vec![("xesam:title", Box::new(" ".to_string()))];
        assert!(read("x".into(), &vlc(), &with_track(state("Playing"), blank)).is_none());
    }

    #[test]
    fn one_player_is_there_once() {
        let player = |source: &str, title: &str, pid: u32| Media {
            source: source.into(),
            title: title.into(),
            pid,
            ..Media::default()
        };
        let mut all = vec![
            player("vlc", "A song", 7),
            player("vlc.instance7", "A song", 7),
            player("kdeconnect.1", "A song", 9),
            player("kdeconnect.2", "A film", 9),
            player("nameless.1", "A song", 0),
            player("nameless.2", "A song", 0),
        ];
        once(&mut all);
        let left: Vec<&str> = all.iter().map(|p| p.source.as_str()).collect();
        assert_eq!(left, ["vlc", "kdeconnect.1", "kdeconnect.2", "nameless.1", "nameless.2"]);
    }

    #[test]
    fn decodes_file_urls() {
        assert_eq!(
            percent_decode("/home/a/K%C3%BCt%C3%BCphane/cover%201.jpg").as_deref(),
            Some("/home/a/Kütüphane/cover 1.jpg")
        );
        assert_eq!(percent_decode("/bad%2"), None);
        assert_eq!(percent_decode("/bad%zz"), None);
        let media = |at: &str| Media { cover_at: at.into(), ..Media::default() };
        assert_eq!(cover(&media("https://i.scdn.co/image/ab67")), None, "nothing is downloaded");
        assert_eq!(cover(&media("")), None);
    }

    #[test]
    fn malformed_player_names_are_refused_without_a_panic() {
        // Each of these passed the old prefix check and made dbus-rs panic,
        // which ends the app (panic = "abort").
        for name in [
            "org.freedesktop.systemd1",
            "org.mpris.MediaPlayer2.",
            "org.mpris.MediaPlayer2.a b",
            "org.mpris.MediaPlayer2..vlc",
            "org.mpris.MediaPlayer2.9lives",
            "org.mpris.MediaPlayer2.vlc.",
            "org.mpris.MediaPlayer2.ş",
            "org.mpris.MediaPlayer2.x\0y",
        ] {
            assert!(player_name(name).is_none(), "{name:?}");
            assert!(!tell(&Media { source: name.into(), ..Media::default() }, Act::Pause), "{name:?}");
        }
        assert!(player_name(&format!("{PREFIX}{}", "a".repeat(250))).is_none(), "too long");
        for name in [
            "org.mpris.MediaPlayer2.vlc",
            "org.mpris.MediaPlayer2.spotify",
            "org.mpris.MediaPlayer2.firefox.instance_1_84",
        ] {
            assert_eq!(player_name(name).as_deref(), Some(name));
        }
    }

    #[test]
    fn a_programs_picture_is_found_the_way_a_desktop_finds_it() {
        let dir = std::env::temp_dir().join(format!("nobi-icons-{}", std::process::id()));
        let (own, shared) = (dir.join("own"), dir.join("shared"));
        let put = |path: PathBuf, bytes: &[u8]| {
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, bytes).unwrap();
        };
        let png = b"\x89PNG\r\n\x1a\n small".as_slice();
        put(shared.join("applications/spotify.desktop"), b"[Desktop Entry]\nName=Spotify\nIcon=spotify-client\n");
        put(shared.join("icons/hicolor/64x64/apps/spotify-client.png"), png);
        put(shared.join("applications/brave-browser.desktop"), b"[Desktop Entry]\nIcon=brave\n");
        put(shared.join("icons/hicolor/scalable/apps/brave.svg"), b"<svg/>");
        put(own.join("icons/hicolor/48x48/apps/lollypop.png"), png);
        put(dir.join("odd.png"), png);
        let odd = format!("[Desktop Entry]\nIcon={}\n", dir.join("odd.png").display());
        put(own.join("applications/odd.desktop"), odd.as_bytes());
        let folders = [own, shared];
        let found = |entry: &str| icon_of(entry, &folders);
        assert!(found("spotify").unwrap().starts_with("data:image/png;base64,"));
        assert!(found("brave").unwrap().starts_with("data:image/svg+xml;base64,"), "by the beginning of its name");
        assert!(found("lollypop").is_some(), "no entry, but a picture of that name");
        assert!(found("odd").is_some(), "an entry may name a file");
        for nothing in ["", "nobody", "../shared/icons/hicolor/64x64/apps/spotify-client", ".hidden"] {
            assert_eq!(found(nothing), None, "{nothing:?}");
        }
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn only_what_the_card_shows_wakes_it() {
        let said = |interface: &str, new: PropMap, gone: Vec<String>| {
            let msg = Message::new_signal(PATH, "org.freedesktop.DBus.Properties", "PropertiesChanged").unwrap();
            matters(&msg.append3(interface.to_string(), new, gone))
        };
        let new = |key: &'static str| props(vec![(key, Box::new(1_i64))]);
        assert!(said(PLAYER, new("PlaybackStatus"), vec![]));
        assert!(said(PLAYER, new("Metadata"), vec![]));
        assert!(said(PLAYER, PropMap::new(), vec!["Metadata".into()]), "told without the new value");
        assert!(!said(PLAYER, new("Position"), vec![]));
        assert!(!said(PLAYER, new("Volume"), vec![]));
        assert!(!said("org.mpris.MediaPlayer2.TrackList", new("Tracks"), vec![]));
        assert!(!matters(&Message::new_signal(PATH, PLAYER, "Seeked").unwrap()));
    }
}

/// With real players on a session bus of their own: `cargo test … -- --ignored mpris_`.
#[cfg(test)]
mod live {
    use super::*;

    #[test]
    #[ignore = "needs a session bus with players"]
    fn mpris_everybody_there() {
        for p in players() {
            let cover = cover(&p).map(|c| c.len());
            println!("{p:?}\n  cover {cover:?}, icon {:?}\n", p.icon.as_ref().map(|i| i.len()));
        }
    }

    /// Needs a session bus that could start `org.mpris.MediaPlayer2.nobiactivation`
    /// on demand, whose start writes the file named by NOBI_ACTIVATION_MARK.
    #[test]
    #[ignore = "needs a session bus of its own"]
    fn mpris_a_player_that_is_not_running_is_never_started() {
        let mark = PathBuf::from(std::env::var_os("NOBI_ACTIVATION_MARK").expect("the mark file"));
        let _ = std::fs::remove_file(&mark);
        let gone = Media { source: "org.mpris.MediaPlayer2.nobiactivation".into(), ..Media::default() };
        for act in [Act::Play, Act::Pause, Act::Next, Act::Previous, Act::Seek(1_000), Act::Shuffle(true), Act::Show] {
            assert!(!tell(&gone, act));
        }
        std::thread::sleep(Duration::from_millis(500));
        assert!(!mark.exists(), "asking a player that is not running must not start it");
    }
}
