// "Leave me alone" states: do-not-disturb, quiet hours, and full-screen apps.
//
// Quiet does not drop anything: requests still queue and wait. It only stops the
// island from popping open, sounds from playing and notifications from showing.

use crate::settings::Settings;
use crate::sys::fullscreen;

/// "HH:MM" → minutes after midnight.
fn minutes(hhmm: &str) -> Option<u32> {
    let (h, m) = hhmm.trim().split_once(':')?;
    let (h, m): (u32, u32) = (h.parse().ok()?, m.parse().ok()?);
    (h < 24 && m < 60).then_some(h * 60 + m)
}

/// A quiet-hour time as the settings keep it: "HH:MM", which the window reads
/// exactly as `minutes` does, or None when it can't be read at all. "24:00"
/// (the end of the day) is midnight. `Settings::sanitized` keeps every stored
/// time this way, so a hand-edited or imported "7:5" or "24:00" can't mean one
/// thing here and another in the window.
pub(crate) fn normalized(hhmm: &str) -> Option<String> {
    let trimmed = hhmm.trim();
    let m = if trimmed == "24:00" { 0 } else { minutes(trimmed)? };
    Some(format!("{:02}:{:02}", m / 60, m % 60))
}

/// Whether `now` falls in [from, to), wrapping past midnight when from > to.
/// Equal ends make an empty window — no quiet hours at all; quiet all day is
/// what do-not-disturb is for.
fn in_window(now: u32, from: u32, to: u32) -> bool {
    if from == to {
        false
    } else if from < to {
        now >= from && now < to
    } else {
        now >= from || now < to
    }
}

fn now_minutes() -> u32 {
    let t = crate::sys::local_time();
    t.hour * 60 + t.minute
}

/// Why it is quiet right now, if it is: "dnd", "hours" or "fullscreen".
pub fn reason(s: &Settings) -> Option<&'static str> {
    asked_for(s).or_else(|| (s.quiet_fullscreen && fullscreen()).then_some("fullscreen"))
}

/// The quiet the user asked for: do-not-disturb and quiet hours. This much holds
/// for the phone as well. An app in full screen says something about this screen
/// and nothing about whether anyone sits in front of it: an editor left in full
/// screen must not keep the phone from ringing.
pub fn asked_for(s: &Settings) -> Option<&'static str> {
    asked_at(s, now_minutes())
}

fn asked_at(s: &Settings, now: u32) -> Option<&'static str> {
    if s.dnd {
        return Some("dnd");
    }
    let hours = s.quiet_enabled.then(|| Some((minutes(&s.quiet_from)?, minutes(&s.quiet_to)?))).flatten();
    hours.is_some_and(|(from, to)| in_window(now, from, to)).then_some("hours")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_times() {
        assert_eq!(minutes("08:30"), Some(510));
        assert_eq!(minutes(" 23:00 "), Some(1380));
        assert_eq!(minutes("24:00"), None);
        assert_eq!(minutes("nope"), None);
    }

    #[test]
    fn times_are_kept_in_one_shape() {
        for (raw, kept) in [
            ("22:30", "22:30"),
            ("7:5", "07:05"),
            ("8:00", "08:00"),
            (" 23:00 ", "23:00"),
            ("+7:05", "07:05"),
            ("24:00", "00:00"),
        ] {
            let got = normalized(raw);
            assert_eq!(got.as_deref(), Some(kept), "{raw:?}");
            assert!(minutes(kept).is_some(), "{kept:?} must read back");
        }
        for raw in ["25:30", "23:60", "", "23:00:00", "abc", "-1:00", "24:01"] {
            assert_eq!(normalized(raw), None, "{raw:?}");
        }
    }

    #[test]
    fn windows_wrap_past_midnight() {
        let (from, to) = (23 * 60, 8 * 60);
        assert!(in_window(23 * 60 + 30, from, to));
        assert!(in_window(3 * 60, from, to));
        assert!(!in_window(12 * 60, from, to));
        assert!(!in_window(8 * 60, from, to), "the end is exclusive");
        assert!(in_window(13 * 60, 12 * 60, 14 * 60));
        assert!(!in_window(10, 600, 600), "an empty window is never quiet");
    }

    #[test]
    fn full_screen_is_not_quiet_the_user_asked_for() {
        let hours = Settings {
            quiet_enabled: true,
            quiet_from: "23:00".into(),
            quiet_to: "08:00".into(),
            quiet_fullscreen: true,
            ..Settings::default()
        };
        assert_eq!(asked_at(&hours, 2 * 60), Some("hours"));
        assert_eq!(asked_at(&hours, 14 * 60), None, "whatever is in full screen");
        assert_eq!(asked_at(&Settings { quiet_enabled: false, ..hours.clone() }, 2 * 60), None);
        assert_eq!(asked_at(&Settings { dnd: true, ..hours }, 14 * 60), Some("dnd"));
    }
}
