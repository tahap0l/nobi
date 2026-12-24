//! The language Nobi speaks, for the texts written on this side: risk labels,
//! rule notes, errors, the tray menu and what Claude is told on a denial.
//!
//! English and Turkish stand side by side in the source: `pick(en, tr)`,
//! `say!` for one with something to fill in, `count` for one with a number.
//! Every other language is a file in `locales/`, which finds a text's
//! translation by its English. So a new text, or one whose English changed,
//! shows in English until somebody translates it, and never as something it no
//! longer says. `scripts/i18n.mjs` lists what is missing.

use std::collections::HashMap;
use std::fmt::{Display, Write};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::OnceLock;

use serde::Deserialize;

/// Every language, by the name the `language` setting, the windows
/// (`LANGS` in src/i18n/core.ts) and the relay use, with its translations.
const LANGS: [(&str, &str); 17] = [
    ("en", "{}"),
    ("tr", "{}"),
    ("de", include_str!("../locales/de.json")),
    ("es", include_str!("../locales/es.json")),
    ("fr", include_str!("../locales/fr.json")),
    ("id", include_str!("../locales/id.json")),
    ("it", include_str!("../locales/it.json")),
    ("ja", include_str!("../locales/ja.json")),
    ("ko", include_str!("../locales/ko.json")),
    ("nl", include_str!("../locales/nl.json")),
    ("pl", include_str!("../locales/pl.json")),
    ("pt-BR", include_str!("../locales/pt-BR.json")),
    ("ru", include_str!("../locales/ru.json")),
    ("uk", include_str!("../locales/uk.json")),
    ("vi", include_str!("../locales/vi.json")),
    ("zh-Hans", include_str!("../locales/zh-Hans.json")),
    ("zh-Hant", include_str!("../locales/zh-Hant.json")),
];
const EN: usize = 0;
const TR: usize = 1;

static CURRENT: AtomicUsize = AtomicUsize::new(EN);

pub fn codes() -> impl Iterator<Item = &'static str> {
    LANGS.iter().map(|(code, _)| *code)
}

fn index(code: &str) -> Option<usize> {
    codes().position(|c| c == code)
}

/// The language Nobi has for a system's name of one: "de-AT" and "de_AT.UTF-8"
/// are "de", "zh-TW" is "zh-Hant", "pt" is "pt-BR". None: Nobi doesn't speak it.
fn known(tag: &str) -> Option<&'static str> {
    let tag = tag.split(['.', '@']).next()?.replace('_', "-").to_ascii_lowercase();
    let parts: Vec<&str> = tag.split('-').collect();
    let is = |any: &[&str]| parts[1..].iter().any(|p| any.contains(p));
    let code = match parts[0] {
        "zh" if !is(&["hans"]) && is(&["hant", "tw", "hk", "mo"]) => "zh-Hant",
        "zh" => "zh-Hans",
        "pt" => "pt-BR",
        // What Indonesian was called before ISO 639 settled on "id".
        "in" => "id",
        other => other,
    };
    codes().find(|c| *c == code)
}

/// The first of the user's languages that Nobi speaks, English if none.
fn first_known<T: AsRef<str>>(wanted: impl IntoIterator<Item = T>) -> &'static str {
    wanted.into_iter().find_map(|tag| known(tag.as_ref())).unwrap_or("en")
}

/// The system's language, as far as Nobi speaks it.
pub fn system_lang() -> &'static str {
    first_known(crate::sys::languages())
}

/// Applies the `language` setting: one of `codes`, or "auto" for the system's.
pub fn apply(pref: &str) {
    CURRENT.store(meant(pref), Ordering::Relaxed);
}

fn meant(pref: &str) -> usize {
    index(pref).or_else(|| index(system_lang())).unwrap_or(EN)
}

/// The language a preference comes to: its own, or the system's for "auto".
pub fn of(pref: &str) -> &'static str {
    LANGS[meant(pref)].0
}

/// The language in force.
pub fn current() -> &'static str {
    LANGS[CURRENT.load(Ordering::Relaxed)].0
}

pub fn is_tr() -> bool {
    CURRENT.load(Ordering::Relaxed) == TR
}

// ── Translations ──────────────────────────────────────────────────────────────

#[derive(Deserialize)]
#[serde(untagged)]
enum Entry {
    Text(String),
    /// By the number in it: "one", "few", "many", "other".
    Forms(HashMap<String, String>),
}

fn table(lang: usize) -> &'static HashMap<String, Entry> {
    static TABLES: [OnceLock<HashMap<String, Entry>>; LANGS.len()] = [const { OnceLock::new() }; LANGS.len()];
    // `every_file_reads` reads each one, so a file that doesn't never ships.
    TABLES[lang].get_or_init(|| serde_json::from_str(LANGS[lang].1).unwrap_or_default())
}

fn find(lang: usize, en: &str, n: Option<u64>) -> Option<&'static str> {
    match table(lang).get(en)? {
        Entry::Text(text) => Some(text),
        Entry::Forms(forms) => {
            let form = n.and_then(|n| forms.get(plural(LANGS[lang].0, n)));
            form.or_else(|| forms.get("other")).map(String::as_str)
        }
    }
}

/// Which form of a word goes with `n` (CLDR's categories for whole numbers).
fn plural(lang: &str, n: u64) -> &'static str {
    let few = (2..=4).contains(&(n % 10)) && !(12..=14).contains(&(n % 100));
    match lang {
        "ru" | "uk" if n % 10 == 1 && n % 100 != 11 => "one",
        "ru" | "uk" if few => "few",
        "ru" | "uk" => "many",
        "pl" if n == 1 => "one",
        "pl" if few => "few",
        "pl" => "many",
        "fr" | "pt-BR" if n < 2 => "one",
        "tr" | "id" | "ja" | "ko" | "vi" | "zh-Hans" | "zh-Hant" => "other",
        _ if n == 1 => "one",
        _ => "other",
    }
}

fn pick_for(lang: usize, en: &'static str, tr: &'static str) -> &'static str {
    match lang {
        EN => en,
        TR => tr,
        _ => find(lang, en, None).unwrap_or(en),
    }
}

/// The text in the language in force.
pub fn pick(en: &'static str, tr: &'static str) -> &'static str {
    pick_for(CURRENT.load(Ordering::Relaxed), en, tr)
}

/// The text in the language called `code`, whatever is in force.
pub fn pick_in(code: &str, en: &'static str, tr: &'static str) -> &'static str {
    pick_for(index(code).unwrap_or(EN), en, tr)
}

/// A text in English and in Turkish, to be said later (`told`).
pub type Both = (&'static str, &'static str);

pub const fn both(en: &'static str, tr: &'static str) -> Both {
    (en, tr)
}

pub fn told((en, tr): Both) -> &'static str {
    pick(en, tr)
}

fn count_for(lang: usize, n: u64, one: &'static str, en: &'static str, tr: &'static str) -> String {
    let text = match lang {
        EN if n == 1 => one,
        TR => tr,
        _ => {
            // With no forms but English's, a file has the singular under its own English.
            let single = plural(LANGS[lang].0, n) == "one" && !matches!(table(lang).get(en), Some(Entry::Forms(_)));
            let single = if single { find(lang, one, None) } else { None };
            single.or_else(|| find(lang, en, Some(n))).unwrap_or(if n == 1 { one } else { en })
        }
    };
    fill(text, &[("n", &n)])
}

/// A text with a number in it, `{n}`: the English singular and plural, and the
/// Turkish, which knows no difference.
pub fn count(n: u64, one: &'static str, en: &'static str, tr: &'static str) -> String {
    count_for(CURRENT.load(Ordering::Relaxed), n, one, en, tr)
}

/// `text` with its `{name}`s filled in. What goes in is never read for more.
pub fn fill(text: &str, vars: &[(&str, &dyn Display)]) -> String {
    let mut out = String::with_capacity(text.len() + 32);
    let mut rest = text;
    while let Some(open) = rest.find('{') {
        out.push_str(&rest[..open]);
        let from = &rest[open..];
        let var = from.find('}').and_then(|close| {
            let (_, value) = vars.iter().find(|(name, _)| *name == &from[1..close])?;
            Some((close, value))
        });
        rest = match var {
            Some((close, value)) => {
                let _ = write!(out, "{value}");
                &from[close + 1..]
            }
            None => {
                out.push('{');
                &from[1..]
            }
        };
    }
    out.push_str(rest);
    out
}

/// `pick` with something to fill in:
/// `say!("Can't read {path}.", "{path} okunamadı.", path = path.display())`.
macro_rules! say {
    ($en:literal, $tr:literal $(, $name:ident = $value:expr)+ $(,)?) => {
        $crate::i18n::fill(
            $crate::i18n::pick($en, $tr),
            &[$((stringify!($name), &$value as &dyn std::fmt::Display)),+],
        )
    };
}
pub(crate) use say;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_system_s_name_for_a_language_finds_nobi_s() {
        for (tag, code) in [
            ("tr", "tr"),
            ("tr_TR.UTF-8", "tr"),
            ("TR_tr", "tr"),
            ("en-GB", "en"),
            ("de-AT", "de"),
            ("de_CH.UTF-8@euro", "de"),
            ("pt", "pt-BR"),
            ("pt-PT", "pt-BR"),
            ("zh", "zh-Hans"),
            ("zh-CN", "zh-Hans"),
            ("zh_TW.UTF-8", "zh-Hant"),
            ("zh-Hant-HK", "zh-Hant"),
            ("zh-Hans-HK", "zh-Hans"),
            ("in_ID", "id"),
        ] {
            assert_eq!(known(tag), Some(code), "{tag}");
        }
        for tag in ["", "C", "C.UTF-8", "POSIX", "sv-SE", "tru", "trk_TR", "x-klingon"] {
            assert_eq!(known(tag), None, "{tag}");
        }
    }

    #[test]
    fn the_first_language_nobi_speaks_wins() {
        assert_eq!(first_known(["sv-SE", "de-DE", "en-US"]), "de");
        assert_eq!(first_known(["en-US", "tr-TR"]), "en");
        assert_eq!(first_known(["C"]), "en");
        assert_eq!(first_known::<&str>([]), "en");
    }

    #[test]
    fn every_file_reads() {
        for (code, text) in LANGS {
            let read: Result<HashMap<String, Entry>, _> = serde_json::from_str(text);
            assert!(read.is_ok(), "locales/{code}.json: {}", read.err().unwrap());
        }
    }

    /// The table a text is not in: English, never a hole.
    #[test]
    fn what_is_not_translated_is_english() {
        let en = "No file has this sentence, which is only here.";
        for lang in 0..LANGS.len() {
            assert_eq!(pick_for(lang, en, "Yalnızca burada."), if lang == TR { "Yalnızca burada." } else { en });
        }
        assert_eq!(count_for(EN, 1, "{n} x", "{n} xs", "{n} ix"), "1 x");
        assert_eq!(count_for(EN, 0, "{n} x", "{n} xs", "{n} ix"), "0 xs");
        assert_eq!(count_for(TR, 1, "{n} x", "{n} xs", "{n} ix"), "1 ix");
        assert_eq!(count_for(2, 1, "{n} x", "{n} xs", "{n} ix"), "1 x");
    }

    /// `packages.rs` says these: a file has English's two forms as two texts,
    /// more as one with its forms, and none as one text.
    #[test]
    fn a_count_is_said_as_its_language_does() {
        for (code, n, said) in [
            ("de", 1, "1 Stunde"),
            ("de", 5, "5 Stunden"),
            ("fr", 0, "0 heure"),
            ("fr", 2, "2 heures"),
            ("ru", 1, "1 час"),
            ("ru", 3, "3 часа"),
            ("ru", 11, "11 часов"),
            ("ja", 1, "1時間"),
            ("ja", 5, "5時間"),
        ] {
            assert_eq!(count_for(index(code).unwrap(), n, "{n} hour", "{n} hours", "{n} saat"), said, "{code} {n}");
        }
    }

    #[test]
    fn a_number_picks_its_form() {
        for (lang, of) in [
            ("en", [(0, "other"), (1, "one"), (2, "other"), (21, "other")].as_slice()),
            ("fr", &[(0, "one"), (1, "one"), (2, "other")]),
            ("ru", &[(1, "one"), (3, "few"), (5, "many"), (11, "many"), (12, "many"), (21, "one"), (24, "few")]),
            ("pl", &[(1, "one"), (3, "few"), (5, "many"), (12, "many"), (21, "many"), (22, "few")]),
            ("ja", &[(1, "other"), (5, "other")]),
        ] {
            for (n, form) in of {
                assert_eq!(plural(lang, *n), *form, "{lang} {n}");
            }
        }
    }

    #[test]
    fn what_is_filled_in_is_not_read_again() {
        let err = "bad {path} at {";
        assert_eq!(fill("{path}: {err}", &[("path", &"a{err}b"), ("err", &err)]), "a{err}b: bad {path} at {");
        assert_eq!(fill("{ {x} {n}", &[("n", &3)]), "{ {x} 3");
        assert_eq!(say!("Rule {name}", "{name} kuralı", name = "x"), if is_tr() { "x kuralı" } else { "Rule x" });
    }
}
