//! Windows: the system's media controls (GlobalSystemMediaTransportControls), where every player that
//! shows up over the volume keys says what it plays: Spotify, browsers, VLC, foobar2000… No permission
//! is asked for. What a player leaves out or refuses is left out here too.

use std::collections::HashMap;
use std::sync::{mpsc, Mutex, PoisonError};
use std::time::Duration;

use windows::core::{Interface, Result, HSTRING, PWSTR};
use windows::Foundation::TypedEventHandler;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionMediaProperties as Properties,
    GlobalSystemMediaTransportControlsSessionPlaybackControls as Controls,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as PlaybackStatus,
};
use windows::Media::{MediaPlaybackAutoRepeatMode, MediaPlaybackType};
use windows::Storage::Streams::DataReader;
use windows::Win32::Foundation::SIZE;
use windows::Win32::Graphics::Gdi::{
    CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO, BITMAPINFOHEADER, BI_RGB,
    DIB_RGB_COLORS, HBITMAP,
};
use windows::Win32::System::Com::{CoInitializeEx, CoTaskMemFree, CoUninitialize, IBindCtx, COINIT_APARTMENTTHREADED};
use windows::Win32::UI::Shell::{
    IShellItem, IShellItemImageFactory, SHCreateItemFromParsingName, SIGDN_NORMALDISPLAY, SIIGBF_ICONONLY,
};

use super::volume::same_program;
use super::{artist_and_album, bmp_file, data_url, is_own, name_in, Act, Media, Repeat, COVER_MOST};

/// A player that hangs doesn't hold the others up for longer than this.
const PATIENCE: Duration = Duration::from_secs(2);

/// The answer to what `ask` asks for, if it comes in time.
fn in_time<T: Send + 'static>(ask: impl FnOnce(mpsc::Sender<Result<T>>) -> Result<()>) -> Option<T> {
    let (tell, hear) = mpsc::channel();
    ask(tell).ok()?;
    hear.recv_timeout(PATIENCE).ok()?.ok()
}

static MANAGER: Mutex<Option<Manager>> = Mutex::new(None);

fn manager() -> Option<Manager> {
    let mut manager = MANAGER.lock().unwrap_or_else(PoisonError::into_inner);
    // The service behind it may have been started anew since: the old one answers nothing then.
    manager.take_if(|manager| manager.GetSessions().is_err());
    if manager.is_none() {
        *manager = in_time(|tell| Manager::RequestAsync()?.when(move |said| drop(tell.send(said))));
    }
    manager.clone()
}

/// Stands between an id and its number: a character no id has.
const TWIN: char = '|';

/// The id a player goes by with Windows.
fn id_of(source: &str) -> &str {
    source.split(TWIN).next().unwrap_or(source)
}

/// Everybody there, each under a name of its own: its id, and from the second of the same id on (two
/// profiles of a browser) a number behind it. The one Windows would name comes first.
fn sessions() -> Vec<(String, Session)> {
    let Some(manager) = manager() else { return Vec::new() };
    let first = manager.GetCurrentSession().and_then(|s| s.SourceAppUserModelId()).map(|id| id.to_string()).ok();
    let Ok(all) = manager.GetSessions() else { return Vec::new() };
    let mut out: Vec<(String, Session)> = Vec::new();
    for session in all {
        let Ok(id) = session.SourceAppUserModelId() else { continue };
        let id = id.to_string();
        let before = out.iter().filter(|(name, _)| id_of(name) == id).count();
        out.push((if before == 0 { id } else { format!("{id}{TWIN}{}", before + 1) }, session));
    }
    out.sort_by_key(|(name, _)| Some(name) != first.as_ref());
    out
}

fn session(source: &str) -> Option<Session> {
    sessions().into_iter().find(|(name, _)| name == source).map(|(_, session)| session)
}

// ── What a player says ───────────────────────────────────────────────────────

fn properties(session: &Session) -> Option<Properties> {
    in_time(|tell| session.TryGetMediaPropertiesAsync()?.when(move |said| drop(tell.send(said))))
}

fn read(source: String, session: &Session) -> Option<Media> {
    let properties = properties(session)?;
    let title = properties.Title().ok()?.to_string();
    if title.trim().is_empty() || is_own(id_of(&source), &title, crate::cinema::player().map(|p| p.title).as_deref()) {
        return None;
    }
    let playback = session.GetPlaybackInfo().ok()?;
    let playing = match playback.PlaybackStatus().ok()? {
        PlaybackStatus::Closed => return None,
        status => status == PlaybackStatus::Playing,
    };
    let controls = playback.Controls().ok();
    let can = |ask: fn(&Controls) -> Result<bool>| controls.as_ref().is_some_and(|c| ask(c) == Ok(true));
    let text = |said: Result<HSTRING>| said.map(|s| s.to_string()).unwrap_or_default();
    let id = id_of(&source);
    let (artist, album) = artist_and_album(id, &text(properties.Artist()), &text(properties.AlbumTitle()));
    let rate = playback.PlaybackRate().and_then(|v| v.Value()).ok().filter(|rate| *rate > 0.0);
    let (position_ms, duration_ms) = timeline(session, if playing { rate.unwrap_or(1.0) } else { 0.0 });
    let repeat = playback.AutoRepeatMode().and_then(|v| v.Value()).ok();
    let Face { name, icon } = face(id);
    Some(Media {
        player: name,
        icon,
        title,
        artist,
        album,
        playing,
        can_previous: can(Controls::IsPreviousEnabled),
        can_toggle: can(Controls::IsPlayPauseToggleEnabled)
            || can(if playing { Controls::IsPauseEnabled } else { Controls::IsPlayEnabled }),
        can_next: can(Controls::IsNextEnabled),
        can_seek: duration_ms.is_some() && can(Controls::IsPlaybackPositionEnabled),
        position_ms,
        duration_ms,
        shuffle: playback.IsShuffleActive().and_then(|v| v.Value()).ok().filter(|_| can(Controls::IsShuffleEnabled)),
        repeat: repeat.filter(|_| can(Controls::IsRepeatEnabled)).and_then(|mode| match mode {
            MediaPlaybackAutoRepeatMode::None => Some(Repeat::Off),
            MediaPlaybackAutoRepeatMode::Track => Some(Repeat::One),
            MediaPlaybackAutoRepeatMode::List => Some(Repeat::All),
            _ => None,
        }),
        rate,
        can_rate: rate.is_some() && can(Controls::IsPlaybackRateEnabled),
        video: playback.PlaybackType().and_then(|v| v.Value()) == Ok(MediaPlaybackType::Video),
        source,
        ..Media::default()
    })
}

pub fn players() -> Vec<Media> {
    sessions().into_iter().filter_map(|(source, session)| read(source, &session)).collect()
}

/// 100-ns ticks between 1601-01-01 (Windows time) and 1970-01-01.
const EPOCH_DIFF_TICKS: i64 = 116_444_736_000_000_000;

/// Position and length in milliseconds. The position is a snapshot taken
/// when the player last reported; the time since is added, as fast as it plays.
fn timeline(session: &Session, speed: f64) -> (Option<u64>, Option<u64>) {
    let Ok(t) = session.GetTimelineProperties() else { return (None, None) };
    let (Ok(start), Ok(end), Ok(pos)) = (t.StartTime(), t.EndTime(), t.Position()) else {
        return (None, None);
    };
    let length = end.Duration - start.Duration;
    if length <= 0 {
        return (None, None);
    }
    let mut at = pos.Duration - start.Duration;
    if let Ok(updated) = t.LastUpdatedTime() {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos() as i64 / 100 + EPOCH_DIFF_TICKS)
            .unwrap_or(updated.UniversalTime);
        at += ((now - updated.UniversalTime).clamp(0, length) as f64 * speed) as i64;
    }
    let ms = |ticks: i64| (ticks.max(0) / 10_000) as u64;
    (Some(ms(at.min(length))), Some(ms(length)))
}

pub fn cover(media: &Media) -> Option<String> {
    let properties = properties(&session(&media.source)?)?;
    let (tell, hear) = mpsc::channel();
    // The picture comes out of the player's own process: on a thread that nobody waits for too long.
    std::thread::spawn(move || tell.send(picture(&properties)));
    data_url(&hear.recv_timeout(PATIENCE).ok()??)
}

fn picture(properties: &Properties) -> Option<Vec<u8>> {
    let stream = properties.Thumbnail().ok()?.OpenReadAsync().ok()?.join().ok()?;
    let size = stream.Size().ok()?;
    if size == 0 || size > COVER_MOST {
        return None;
    }
    let reader = DataReader::CreateDataReader(&stream.GetInputStreamAt(0).ok()?).ok()?;
    if u64::from(reader.LoadAsync(size as u32).ok()?.join().ok()?) != size {
        return None;
    }
    let mut bytes = vec![0; size as usize];
    reader.ReadBytes(&mut bytes).ok()?;
    Some(bytes)
}

// ── Who it is ────────────────────────────────────────────────────────────────

#[derive(Clone)]
struct Face {
    name: String,
    icon: Option<String>,
}

/// The program's own name and picture, as the start menu has them. Looked up once for each.
fn face(id: &str) -> Face {
    static FACES: Mutex<Option<HashMap<String, Face>>> = Mutex::new(None);
    let mut faces = FACES.lock().unwrap_or_else(PoisonError::into_inner);
    let faces = faces.get_or_insert_default();
    if let Some(face) = faces.get(id) {
        return face.clone();
    }
    let asked = id.to_string();
    // On a thread of its own: the shell wants another kind of COM than the media controls.
    let found = std::thread::spawn(move || {
        // SAFETY: undone on the same thread below, when nothing of COM is left.
        let ready = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
        let mut found = look_up(&format!("shell:AppsFolder\\{asked}"));
        if found.is_none() {
            // Not in the start menu under this name: its file has a picture as well.
            let file = processes(&[&name_in(&asked)]).into_iter().find_map(crate::focus::program_of);
            found = file.and_then(|file| look_up(&file.to_string_lossy())).map(|(_, icon)| (None, icon));
        }
        if ready.is_ok() {
            // SAFETY: as above.
            unsafe { CoUninitialize() };
        }
        found.unwrap_or_default()
    });
    let (name, icon) = found.join().unwrap_or_default();
    let face = Face { name: name.unwrap_or_else(|| name_in(id)), icon };
    faces.insert(id.into(), face.clone());
    face
}

/// The name and the picture of what the shell knows as `path`, if it knows it.
fn look_up(path: &str) -> Option<(Option<String>, Option<String>)> {
    // SAFETY: plain shell calls on a thread that has COM; the name is copied and given back.
    unsafe {
        let item: IShellItem = SHCreateItemFromParsingName(&HSTRING::from(path), None::<&IBindCtx>).ok()?;
        let name = item.GetDisplayName(SIGDN_NORMALDISPLAY).ok().and_then(|text: PWSTR| {
            let copy = text.to_string().ok();
            CoTaskMemFree(Some(text.0 as *const _));
            copy.filter(|name| !name.trim().is_empty())
        });
        let size = SIZE { cx: ICON_SIDE, cy: ICON_SIDE };
        let bitmap = item.cast::<IShellItemImageFactory>().and_then(|factory| factory.GetImage(size, SIIGBF_ICONONLY));
        let icon = bitmap.ok().and_then(|bitmap| {
            let file = bmp_of(bitmap);
            let _ = DeleteObject(bitmap.into());
            data_url(&file?)
        });
        Some((name, icon))
    }
}

/// Twice what the card shows, for sharp screens.
const ICON_SIDE: i32 = 48;

fn bmp_of(bitmap: HBITMAP) -> Option<Vec<u8>> {
    let mut about = BITMAP::default();
    // SAFETY: the sizes given are those of the buffers handed over.
    unsafe {
        if GetObjectW(bitmap.into(), size_of::<BITMAP>() as i32, Some(&mut about as *mut _ as *mut _)) == 0 {
            return None;
        }
        let (wide, high) = (about.bmWidth, about.bmHeight.abs());
        if !(1..=256).contains(&wide) || !(1..=256).contains(&high) {
            return None;
        }
        let mut info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: wide,
                biHeight: high,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut pixels = vec![0u8; (wide * high * 4) as usize];
        let dc = CreateCompatibleDC(None);
        let lines = GetDIBits(dc, bitmap, 0, high as u32, Some(pixels.as_mut_ptr().cast()), &mut info, DIB_RGB_COLORS);
        let _ = DeleteDC(dc);
        (lines == high).then(|| bmp_file(wide, high, pixels))
    }
}

/// What runs under one of these names.
fn processes(names: &[&str]) -> Vec<u32> {
    let Ok(mut system) = sysinfo::System::new() else { return Vec::new() };
    let nothing_more = sysinfo::ProcessRefreshKind::nothing();
    system.refresh_processes_specifics(sysinfo::ProcessesToUpdate::All, true, nothing_more);
    let of_it = |p: &&sysinfo::Process| {
        let file = p.name().to_string_lossy();
        let stem = file.rsplit_once('.').map_or(&*file, |(stem, _)| stem);
        names.iter().any(|name| same_program(name, stem))
    };
    system.processes().values().filter(of_it).map(|p| p.pid().as_u32()).collect()
}

// ── Telling it ───────────────────────────────────────────────────────────────

pub fn tell(media: &Media, act: Act) -> bool {
    if act == Act::Show {
        let names = [media.player.as_str(), &name_in(id_of(&media.source))];
        return crate::focus::focus_chain(&processes(&names));
    }
    let Some(session) = session(&media.source).filter(|_| !matches!(act, Act::Out | Act::Louder(_))) else {
        return false;
    };
    let done = in_time(|tell| {
        let asked = match act {
            Act::Previous => session.TrySkipPreviousAsync(),
            Act::Next => session.TrySkipNextAsync(),
            Act::Play => session.TryPlayAsync(),
            // Shown above, and none of the player's business.
            Act::Pause | Act::Show | Act::Pick | Act::Out | Act::Louder(_) => session.TryPauseAsync(),
            // Fast forward and rewind reach nobody in a browser; a place does.
            Act::Seek(ms) => session.TryChangePlaybackPositionAsync((ms as i64).saturating_mul(10_000)),
            Act::Shuffle(on) => session.TryChangeShuffleActiveAsync(on),
            Act::Repeat(which) => session.TryChangeAutoRepeatModeAsync(match which {
                Repeat::Off => MediaPlaybackAutoRepeatMode::None,
                Repeat::One => MediaPlaybackAutoRepeatMode::Track,
                Repeat::All => MediaPlaybackAutoRepeatMode::List,
            }),
            Act::Rate(rate) => session.TryChangePlaybackRateAsync(rate),
        };
        asked?.when(move |said| drop(tell.send(said)))
    });
    if done == Some(true) || !matches!(act, Act::Play | Act::Pause) {
        return done == Some(true);
    }
    // Some players know one button for both. It is pressed only while the player still is what it was.
    let status = session.GetPlaybackInfo().and_then(|info| info.PlaybackStatus());
    status.is_ok_and(|status| (status == PlaybackStatus::Playing) == media.playing)
        && in_time(|tell| session.TryTogglePlayPauseAsync()?.when(move |said| drop(tell.send(said)))) == Some(true)
}

// ── Being told ───────────────────────────────────────────────────────────────

pub const WATCHES: bool = true;

/// How often it looks whether anybody still wants to hear of it, while nothing happens.
const IDLE: Duration = Duration::from_secs(60);
/// A new song comes in several pieces…
const PIECES: Duration = Duration::from_millis(120);
/// …and from a player that talks all the time not more than this often.
const BREATH: Duration = Duration::from_millis(500);

/// Hears one player for as long as it is kept.
struct Heard {
    session: Session,
    song: Option<i64>,
    state: Option<i64>,
}

impl Heard {
    fn new(session: Session, news: &mpsc::Sender<()>) -> Heard {
        let (song, state) = (news.clone(), news.clone());
        let song = session.MediaPropertiesChanged(&TypedEventHandler::new(move |_, _| {
            let _ = song.send(());
            Ok(())
        }));
        let state = session.PlaybackInfoChanged(&TypedEventHandler::new(move |_, _| {
            let _ = state.send(());
            Ok(())
        }));
        Heard { session, song: song.ok(), state: state.ok() }
    }
}

impl Drop for Heard {
    fn drop(&mut self) {
        self.song.map(|token| self.session.RemoveMediaPropertiesChanged(token));
        self.state.map(|token| self.session.RemovePlaybackInfoChanged(token));
    }
}

/// Tells `changed` when a player says something new, comes or goes, until nobody wants to hear of it
/// (`on`). Where a song is at isn't told: players say that all the time.
pub fn watch(on: &dyn Fn() -> bool, changed: &dyn Fn()) {
    let Some(manager) = manager() else { return };
    let (news, hear) = mpsc::channel::<()>();
    let came = news.clone();
    let Ok(came) = manager.SessionsChanged(&TypedEventHandler::new(move |_, _| {
        let _ = came.send(());
        Ok(())
    })) else {
        return;
    };
    let everybody =
        || -> Vec<Heard> { sessions().into_iter().map(|(_, session)| Heard::new(session, &news)).collect() };
    let mut heard = everybody();
    while on() {
        if hear.recv_timeout(IDLE).is_err() {
            if manager.GetSessions().is_err() {
                return;
            }
            continue;
        }
        while hear.recv_timeout(PIECES).is_ok() {}
        // Others may be there by now.
        heard = everybody();
        changed();
        std::thread::sleep(BREATH);
    }
    drop(heard);
    let _ = manager.RemoveSessionsChanged(came);
}
