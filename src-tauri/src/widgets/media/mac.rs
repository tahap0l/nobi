//! macOS: whoever plays, as the system knows it (`remote`), and beside that Spotify and Music, through their
//! AppleScript dictionaries. What follows is about those two.
//!
//! An app is asked only while it is already running, so the card never starts
//! one. The script checks that itself (`if application … is running`) right
//! before its first word to the app: a check in a separate process could pass
//! for a player that quits a moment later, and AppleScript would start it
//! again. The first question shows macOS's Automation prompt for that app.
//!
//! A player that hangs cannot hold the card up: each Apple Event gives up after
//! two seconds, osascript is stopped after three, and the card asks again only
//! once the last read is done (`look` in media.rs).
//!
//! If the user refused that prompt (or switched Nobi off later under Privacy &
//! Security → Automation), macOS never asks again and every event fails with
//! -1743. The script says so (`DENIED`), and the card tells the user where to
//! allow it instead of claiming nothing plays.
//!
//! Since macOS 26 Music doesn't name a song that is streamed and not in the
//! library (`current track` fails with -1728). Its buttons work all the same, so
//! it is shown, under its own name.

use super::{Act, Media, Repeat};
use std::time::Duration;

mod remote;
use remote::Heard;

const APPS: [&str; 2] = ["Spotify", "Music"];
/// Field separator in the script's answer (ASCII unit separator).
const SEP: char = '\u{1F}';
/// How long the app may take to answer one Apple Event (AppleScript's own
/// default is two minutes).
const EVENT_TIMEOUT_SECS: u32 = 2;
/// How long osascript may run in all.
const OSASCRIPT_LIMIT: Duration = Duration::from_secs(3);
/// The script's answer when macOS refused Nobi the Automation permission.
const DENIED: &str = "denied";

/// Nobody tells of a change in a way that needs no permission, or no program that stays: it is asked again now and then.
pub const WATCHES: bool = false;
pub fn watch(_on: &dyn Fn() -> bool, _changed: &dyn Fn()) {}

/// A cheap first look, so that osascript only starts when the app is there.
fn running(app: &str) -> bool {
    crate::sys::command("/usr/bin/pgrep").args(["-xq", app]).status().map(|s| s.success()).unwrap_or(false)
}

fn osascript(script: &str) -> Option<String> {
    let mut command = crate::sys::command("/usr/bin/osascript");
    command.args(["-e", script]);
    let out = crate::widgets::output_within(command, OSASCRIPT_LIMIT)?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).trim_end_matches('\n').to_string())
}

/// A script that runs `body` in `app` only if the app is running when the
/// script gets there, each Apple Event limited to EVENT_TIMEOUT_SECS. When the
/// app is not running it answers "" without a word to the app. When macOS
/// refuses Nobi the app (-1743, or -1744 where it could not even ask) it
/// answers DENIED; any other error stays an error.
fn script_for(app: &str, body: &str) -> String {
    format!(
        "if application \"{app}\" is running then\n\
         try\n\
         with timeout of {EVENT_TIMEOUT_SECS} seconds\n\
         tell application \"{app}\"\n\
         {body}\n\
         end tell\n\
         end timeout\n\
         on error errText number errNum\n\
         if errNum is -1743 or errNum is -1744 then return \"{DENIED}\"\n\
         error errText number errNum\n\
         end try\n\
         end if\n\
         return \"\""
    )
}

/// What each app calls its two switches.
fn switches(app: &str) -> (&'static str, &'static str) {
    if app == "Spotify" {
        ("shuffling", "repeating")
    } else {
        ("shuffle enabled", "song repeat")
    }
}

/// State, title, artist, length, place, album, shuffle, repeat. What an app won't say stays empty: one
/// of them must not cost the others.
fn read_script(app: &str) -> String {
    let (shuffle, repeat) = switches(app);
    let ask =
        |what: &str| format!("set f to \"\"\ntry\nset f to ({what}) as string\nend try\nset out to out & sep & f\n");
    let all: String = [
        "name of current track",
        "artist of current track",
        "duration of current track",
        "player position",
        "album of current track",
        shuffle,
        repeat,
    ]
    .map(ask)
    .concat();
    script_for(
        app,
        &format!(
            "set out to player state as string\n\
             if out is \"stopped\" then return out\n\
             set sep to character id 31\n\
             {all}\
             return out"
        ),
    )
}

/// The script for a button, or None for what the app doesn't have.
fn tell_script(app: &str, act: Act) -> Option<String> {
    let (shuffle, repeat) = switches(app);
    let command = match act {
        Act::Previous => "previous track".to_string(),
        Act::Next => "next track".to_string(),
        Act::Play => "play".to_string(),
        Act::Pause => "pause".to_string(),
        // A whole number of seconds keeps the script free of decimal separators.
        Act::Seek(ms) => format!("set player position to {}", ms / 1000),
        Act::Shuffle(on) => format!("set {shuffle} to {on}"),
        Act::Repeat(which) if app == "Music" => {
            let which = match which {
                Repeat::Off => "off",
                Repeat::One => "one",
                Repeat::All => "all",
            };
            format!("set {repeat} to {which}")
        }
        // Spotify's script knows yes and no; one song over and over it can't be told.
        Act::Repeat(Repeat::One) => return None,
        Act::Repeat(which) => format!("set {repeat} to {}", which == Repeat::All),
        Act::Show => "activate".to_string(),
        Act::Rate(_) | Act::Pick | Act::Out | Act::Louder(_) => return None,
    };
    Some(script_for(app, &format!("{command}\nreturn \"ok\"")))
}

/// AppleScript prints reals with the system's decimal separator.
fn number(s: &str) -> Option<f64> {
    s.trim().replace(',', ".").parse().ok()
}

/// The card's view of what `read_script` answered; None when the app is stopped, was not running or
/// said nothing useful.
fn parse_answer(app: &str, answer: &str) -> Option<Media> {
    let known = Media { source: app.into(), player: app.into(), ..Media::default() };
    if answer == DENIED {
        return Some(Media { denied: true, ..known });
    }
    let mut f = answer.split(SEP);
    let playing = match f.next()? {
        "playing" => true,
        "paused" => false,
        _ => return None,
    };
    let mut next = || f.next().filter(|said| *said != "missing value").unwrap_or_default().to_string();
    let (title, artist, duration, position, album) = (next(), next(), next(), next(), next());
    let (shuffle, repeat) = (next(), next());
    let unnamed = title.trim().is_empty();
    // Spotify reports duration in milliseconds, Music in seconds.
    let duration = number(&duration).filter(|d| *d > 0.0);
    let duration_ms = duration.map(|d| (if app == "Spotify" { d } else { d * 1000.0 }) as u64);
    let position_ms = number(&position).map(|p| (p.max(0.0) * 1000.0) as u64);
    Some(Media {
        title: if unnamed { app.into() } else { title },
        artist,
        album,
        playing,
        can_previous: true,
        can_toggle: true,
        can_next: true,
        position_ms: duration_ms.and(position_ms).zip(duration_ms).map(|(p, d)| p.min(d)),
        duration_ms,
        can_seek: duration_ms.is_some(),
        shuffle: shuffle.parse().ok(),
        repeat: match repeat.as_str() {
            "off" | "false" => Some(Repeat::Off),
            "one" => Some(Repeat::One),
            "all" | "true" => Some(Repeat::All),
            _ => None,
        },
        ..known
    })
}

/// The one that counts for macOS, and then the two that have a script. That needs a permission: it is asked only
/// for a player the system hasn't told of.
pub fn players() -> Vec<Media> {
    let ask = |app: &str| running(app).then(|| osascript(&read_script(app))).flatten();
    let mut all = with_scripts(remote::who(), ask, remote::weigh);
    all.iter_mut().for_each(remote::dress);
    all
}

/// `weigh`: what the system said, and whether a script hears somebody play.
fn with_scripts(
    heard: Option<Heard>,
    ask: impl Fn(&str) -> Option<String>,
    weigh: impl FnOnce(&Heard, bool),
) -> Vec<Media> {
    let told = |app: &str| matches!(&heard, Some(Heard::One(one)) if one.source == app);
    let others = APPS.iter().filter(|app| !told(app));
    let mut all: Vec<Media> = others.filter_map(|app| parse_answer(app, &ask(app)?)).collect();
    all.sort_by_key(|p| !p.playing);
    if let Some(heard) = &heard {
        weigh(heard, all.iter().any(|p| p.playing));
    }
    if let Some(Heard::One(one)) = heard {
        if one.source != remote::OWN {
            all.insert(0, *one);
        }
    }
    all
}

/// Neither of the two gives its cover without fetching it.
pub fn cover(media: &Media) -> Option<String> {
    remote::cover(media)
}

pub fn tell(media: &Media, act: Act) -> bool {
    if remote::told_of(media) {
        return remote::tell(media, act);
    }
    let Some(app) = APPS.iter().find(|app| **app == media.source) else { return false };
    let Some(script) = tell_script(app, act) else { return false };
    running(app) && osascript(&script).is_some_and(|answer| answer == "ok")
}

/// Whether each plays, and how loud it is by its own slider, 0 to 100. For `volume`.
pub fn volumes() -> Vec<(&'static str, bool, f64)> {
    let ask = |app: &&'static str| {
        let body = "return (player state as string) & (character id 31) & (sound volume as string)";
        let answer = running(app).then(|| osascript(&script_for(app, body))).flatten()?;
        let (state, volume) = answer.split_once(SEP)?;
        Some((*app, state == "playing", number(volume)?))
    };
    APPS.iter().filter_map(ask).collect()
}

pub fn set_volume(app: &str, to: f64) {
    if let Some(app) = APPS.iter().find(|known| **known == app).filter(|app| running(app)) {
        osascript(&script_for(app, &format!("set sound volume to {}", to.clamp(0.0, 100.0).round())));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_script_checks_the_app_itself_before_it_says_a_word_to_it() {
        for app in APPS {
            for script in [read_script(app), tell_script(app, Act::Pause).unwrap()] {
                let check = script.find(&format!("if application \"{app}\" is running then")).expect(&script);
                let timeout = script.find("with timeout of 2 seconds").expect(&script);
                let tell = script.find(&format!("tell application \"{app}\"\n")).expect(&script);
                assert!(check < timeout && timeout < tell, "{script}");
                assert_eq!(script.matches("tell application").count(), 1, "{script}");
                assert!(script.ends_with("end if\nreturn \"\""), "{script}");
                // A refused permission is caught around the whole conversation
                // and said as such; anything else is raised again.
                let caught = script.find("on error errText number errNum\n").expect(&script);
                assert!(script.find("try\n").unwrap() < timeout && script.find("end timeout").unwrap() < caught);
                assert!(script.contains("if errNum is -1743 or errNum is -1744 then return \"denied\"\n"), "{script}");
                assert!(script.contains("error errText number errNum\nend try\nend if"), "{script}");
            }
        }
    }

    #[test]
    fn the_first_question_is_the_one_a_refusal_answers() {
        // The others stand in a `try` of their own: a refusal there would be taken for a song without a name.
        for app in APPS {
            let script = read_script(app);
            let state = script.find("set out to player state as string").expect(&script);
            assert!(state < script.find("name of current track").expect(&script));
            assert_eq!(script.matches("\ntry\n").count(), 1 + 7, "{script}");
        }
    }

    #[test]
    fn a_button_says_ok_and_only_what_the_app_can_do() {
        let next = tell_script("Music", Act::Next).unwrap();
        assert!(next.contains("next track\nreturn \"ok\""), "{next}");
        let says = |app: &str, act: Act| tell_script(app, act).unwrap_or_default();
        assert!(says("Spotify", Act::Pause).contains("\npause\n"), "never a toggle, which might start it");
        assert!(says("Spotify", Act::Seek(91_500)).contains("set player position to 91\n"));
        assert!(says("Spotify", Act::Shuffle(true)).contains("set shuffling to true\n"));
        assert!(says("Music", Act::Shuffle(false)).contains("set shuffle enabled to false\n"));
        assert!(says("Spotify", Act::Repeat(Repeat::All)).contains("set repeating to true\n"));
        assert!(says("Music", Act::Repeat(Repeat::One)).contains("set song repeat to one\n"));
        for (app, act) in [("Spotify", Act::Repeat(Repeat::One)), ("Spotify", Act::Rate(1.5)), ("Music", Act::Pick)] {
            assert_eq!(tell_script(app, act), None, "{app} {act:?}");
        }
        let finder = Media { source: "Finder".into(), ..Media::default() };
        assert!(!tell(&finder, Act::Pause), "only Spotify and Music are asked");
    }

    fn answer(fields: &[&str]) -> String {
        fields.join(&SEP.to_string())
    }

    #[test]
    fn answers_become_the_card() {
        let spotify = answer(&["playing", "Song", "Artist", "215000", "12,5", "Album", "true", "false"]);
        let m = parse_answer("Spotify", &spotify).unwrap();
        assert_eq!((m.playing, m.duration_ms, m.position_ms), (true, Some(215_000), Some(12_500)));
        assert_eq!((m.album.as_str(), m.shuffle, m.repeat), ("Album", Some(true), Some(Repeat::Off)));
        let music = answer(&["paused", "Song", "", "215.5", "300", "", "false", "one"]);
        let m = parse_answer("Music", &music).unwrap();
        assert_eq!((m.playing, m.duration_ms, m.position_ms), (false, Some(215_500), Some(215_500)));
        assert_eq!((m.shuffle, m.repeat), (Some(false), Some(Repeat::One)));
        assert!(parse_answer("Music", "stopped").is_none());
        assert!(parse_answer("Music", "").is_none(), "the app was not running");
    }

    #[test]
    fn a_song_music_doesnt_name_can_still_be_paused() {
        let said = answer(&["playing", "", "missing value", "missing value", "", "", "true", "off"]);
        let m = parse_answer("Music", &said).unwrap();
        assert_eq!((m.title.as_str(), m.artist.as_str()), ("Music", ""));
        assert!(m.playing && m.can_toggle);
        assert_eq!((m.duration_ms, m.can_seek), (None, false));
    }

    #[test]
    fn a_script_is_asked_only_for_whom_the_system_did_not_tell_of() {
        let playing = |app: &str| answer(&["playing", &format!("A song of {app}'s"), "", "215000", "1"]);
        let asked = std::cell::RefCell::new(Vec::new());
        let ask = |app: &str| {
            asked.borrow_mut().push(app.to_string());
            Some(playing(app))
        };
        let one = |source: &str| {
            let media = Media { source: source.into(), title: "A".into(), cover_at: "A".into(), ..Media::default() };
            Some(Heard::One(Box::new(media)))
        };
        let names = |heard: Option<Heard>| -> Vec<String> {
            asked.borrow_mut().clear();
            with_scripts(heard, ask, |_, _| ()).into_iter().map(|p| p.source).collect()
        };
        assert_eq!(names(None), ["Spotify", "Music"], "without the framework all is as before");
        assert_eq!(
            names(one("com.apple.Safari")),
            ["com.apple.Safari", "Spotify", "Music"],
            "the one that counts comes first"
        );
        assert_eq!(names(one("Spotify")), ["Spotify", "Music"]);
        assert_eq!(*asked.borrow(), ["Music"], "Spotify is known, and needs no permission");
        assert_eq!(names(one(remote::OWN)), ["Spotify", "Music"], "Nobi's own window tells of itself");
    }

    #[test]
    fn a_refused_permission_is_said() {
        let m = parse_answer("Spotify", DENIED).unwrap();
        assert!(m.denied && !m.playing && m.title.is_empty());
        assert_eq!(m.source, "Spotify");
        assert_eq!(serde_json::to_value(&m).unwrap()["denied"], true);
        // And a track that can be seen doesn't say "denied" at all.
        let seen = parse_answer("Music", &answer(&["paused", "Song", "", "200", "1"])).unwrap();
        assert!(serde_json::to_value(&seen).unwrap().get("denied").is_none());
    }
}
