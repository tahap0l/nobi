//! Reading the mascot's sentences aloud on Linux, whose web view has no voices of
//! its own: Speech Dispatcher does it (`spd-say`), which desktops ship for their
//! screen readers. On Windows and macOS the page speaks through the web view
//! (`src/core/speech.ts`) and nothing here is asked.
//!
//! The sentence is said as a notification: whatever a screen reader is saying is
//! never cut off for it.

use serde::Serialize;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct SpeechVoice {
    pub name: String,
    pub lang: String,
}

/// More than this many voices of one language are variants nobody scrolls through.
#[cfg(any(target_os = "linux", test))]
const MOST: usize = 40;

/// The languages to ask Speech Dispatcher for, in order: its synthesizers write
/// Mandarin as "cmn", and a region ("pt-br") may be known or not.
#[cfg(any(target_os = "linux", test))]
fn asked(lang: &str) -> Vec<String> {
    let lang = lang.to_ascii_lowercase();
    let main = lang.split(['-', '_']).next().unwrap_or_default().to_string();
    let mut tags = if main == "zh" { vec!["cmn".to_string()] } else { vec![lang] };
    if !tags.contains(&main) {
        tags.push(main);
    }
    tags.retain(|t| {
        t.starts_with(|c: char| c.is_ascii_alphabetic())
            && t.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
    });
    tags
}

/// The voices in what `spd-say -L` prints: a name (which may have spaces), its
/// language and its variant, in columns. A synthesizer that has a hundred
/// variants of each voice lists the plain one with the variant "none".
#[cfg(any(target_os = "linux", test))]
fn voices_in(listing: &str) -> Vec<SpeechVoice> {
    let all: Vec<(SpeechVoice, bool)> = listing
        .lines()
        .skip(1)
        .filter_map(|line| {
            let (rest, variant) = line.trim().rsplit_once(char::is_whitespace)?;
            let (name, lang) = rest.trim_end().rsplit_once(char::is_whitespace)?;
            let voice = SpeechVoice { name: name.trim().to_string(), lang: lang.to_string() };
            Some((voice, variant == "none")).filter(|(v, _)| !v.name.is_empty())
        })
        .collect();
    let plain = all.iter().any(|(_, plain)| *plain);
    all.into_iter().filter(|(_, p)| *p || !plain).map(|(v, _)| v).take(MOST).collect()
}

/// What `spd-say` is told: -100 to 100 around its own setting, from the page's
/// 1 for "as it is".
#[cfg(any(target_os = "linux", test))]
fn around(factor: f64, reach: f64) -> String {
    let factor = if factor.is_finite() { factor } else { 1.0 };
    format!("{}", ((factor - 1.0) * reach).round().clamp(-100.0, 100.0) as i32)
}

#[cfg(target_os = "linux")]
mod dispatcher {
    use super::*;
    use std::time::Duration;

    /// The first call also starts Speech Dispatcher.
    const PATIENCE: Duration = Duration::from_secs(6);

    fn listed(tag: &str) -> Vec<SpeechVoice> {
        let mut cmd = crate::sys::command("spd-say");
        cmd.args(["--language", tag, "--list-synthesis-voices"]);
        let out = crate::widgets::output_within(cmd, PATIENCE).filter(|o| o.status.success());
        out.map(|o| voices_in(&String::from_utf8_lossy(&o.stdout))).unwrap_or_default()
    }

    pub fn voices(lang: &str) -> Vec<SpeechVoice> {
        asked(lang).iter().map(|tag| listed(tag)).find(|v| !v.is_empty()).unwrap_or_default()
    }

    pub fn say(text: &str, lang: &str, voice: &str, pitch: f64, rate: f64, volume: f64) {
        // Turkish read by an English voice is noise: without a voice for the
        // language nothing is said.
        let voices = voices(lang);
        let Some(voice) = voices.iter().find(|v| v.name == voice).or(voices.first()) else { return };
        let mut cmd = crate::sys::command("spd-say");
        cmd.args(["--language", &voice.lang, "--synthesis-voice", &voice.name]);
        cmd.args(["--pitch", &around(pitch, 100.0), "--rate", &around(rate, 100.0)]);
        cmd.args(["--volume", &around(volume * 2.0, 100.0)]);
        hand_over(cmd, text);
    }

    /// The sentence goes in on the standard input: it may name a note or a session, and as an argument every user of
    /// the computer could read it in the list of processes.
    pub fn hand_over(mut cmd: std::process::Command, text: &str) {
        cmd.args(["--application-name", "Nobi", "--priority", "notification", "--pipe-mode"]);
        // A line that begins with "!-!" is an order to Speech Dispatcher.
        let _ = crate::widgets::output_of(cmd, Some(format!(" {text}\n").as_bytes()), PATIENCE);
    }
}

/// The voices that speak `lang` here. Empty where the page has its own (Windows,
/// macOS) and where there is no Speech Dispatcher.
#[tauri::command]
pub async fn speech_voices(lang: String) -> Vec<SpeechVoice> {
    #[cfg(target_os = "linux")]
    return tauri::async_runtime::spawn_blocking(move || dispatcher::voices(&lang)).await.unwrap_or_default();
    #[cfg(not(target_os = "linux"))]
    {
        let _ = lang;
        Vec::new()
    }
}

/// Reads one sentence aloud.
#[tauri::command]
pub async fn speech_say(text: String, lang: String, voice: String, pitch: f64, rate: f64, volume: f64) {
    #[cfg(target_os = "linux")]
    let _ = tauri::async_runtime::spawn_blocking(move || {
        let text: String = text.chars().filter(|c| !c.is_control()).take(200).collect();
        dispatcher::say(&text, &lang, &voice, pitch, rate, volume)
    })
    .await;
    #[cfg(not(target_os = "linux"))]
    let _ = (text, lang, voice, pitch, rate, volume);
}

#[cfg(test)]
mod tests {
    use super::*;

    const LISTING: &str = "\
                     NAME                 LANGUAGE                  VARIANT
                  Turkish                       tr                     none
             Turkish+Adam                       tr                     Adam
Chinese (Mandarin, latin as English)                      cmn                     none
";

    #[test]
    fn the_plain_voices_are_read_from_the_list() {
        let voices = voices_in(LISTING);
        let names: Vec<_> = voices.iter().map(|v| (v.name.as_str(), v.lang.as_str())).collect();
        assert_eq!(names, [("Turkish", "tr"), ("Chinese (Mandarin, latin as English)", "cmn")]);
        assert!(voices_in("").is_empty());
        assert!(voices_in("NAME LANGUAGE VARIANT\n\n   \nodd").is_empty());
    }

    #[test]
    fn voices_that_only_have_variants_are_all_listed() {
        let voices = voices_in("NAME LANGUAGE VARIANT\nyelda tr-TR female1\ntolga tr-TR male1\n");
        assert_eq!(voices.len(), 2);
        let many: String = (0..90).map(|i| format!("v{i} tr male1\n")).collect();
        assert_eq!(voices_in(&format!("NAME LANGUAGE VARIANT\n{many}")).len(), MOST);
    }

    #[test]
    fn a_language_is_asked_for_by_the_names_it_may_have() {
        assert_eq!(asked("tr"), ["tr"]);
        assert_eq!(asked("pt-BR"), ["pt-br", "pt"]);
        assert_eq!(asked("zh-Hant"), ["cmn", "zh"]);
        assert!(asked("--help").is_empty() && asked("tr; ls").is_empty(), "nothing but a language's tag");
    }

    #[test]
    fn the_tone_is_a_step_from_the_users_own_setting() {
        assert_eq!(around(1.0, 100.0), "0");
        assert_eq!(around(0.6, 100.0), "-40");
        assert_eq!(around(9.0, 100.0), "100");
        assert_eq!(around(f64::NAN, 100.0), "0");
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn what_is_read_aloud_stands_in_no_list_of_processes() {
        let at = std::env::temp_dir().join(format!("nobi-spoken-{}", std::process::id()));
        // In the place of `spd-say`: what it was started with, and what it was told.
        let script = "{ tr '\\0' ' ' < /proc/$$/cmdline; echo; cat; } > \"$AT\"";
        let mut cmd = std::process::Command::new("/bin/sh");
        cmd.args(["-c", script, "spd-say"]).env("AT", &at);
        dispatcher::hand_over(cmd, "!-!SET self PITCH 50: call the notary");
        let said = std::fs::read_to_string(&at).unwrap();
        std::fs::remove_file(&at).unwrap();
        let (listed, spoken) = said.split_once('\n').unwrap();
        assert!(listed.contains("--pipe-mode") && !listed.contains("notary"), "{listed}");
        assert_eq!(spoken, " !-!SET self PITCH 50: call the notary\n", "and it is no order to Speech Dispatcher");
    }
}
