//! The keys the user gave Nobi, each for one of those who answer with one (`makers.rs`), and the address of a
//! server of the user's own choosing.
//!
//! A key comes from the page once and goes into the system's credential store, one entry for each maker. From
//! there it goes into the head of a question to that maker and nowhere else: no page gets it back, and it stands
//! in no file, no log line and no error. The one for the user's own server lies there together with the address
//! it was given for, and goes to no other, whatever the settings say by then.

use std::collections::BTreeMap;
use std::sync::{Mutex, PoisonError};

use keyring::{Entry, Error};
use serde_json::{json, Value};
use tauri::AppHandle;

use super::makers::{self, is_here, Maker, Trouble};
use super::models::{self, Choice, Model};
use super::{choose, leave, Sorry, Who};
use crate::i18n::pick;
use crate::presence;

const SERVICE: &str = "Nobi";
/// Where OpenAI's key lay before 3.0. It is moved as it is first read.
const LEGACY_SERVICE: &str = "Nobetci";
/// Windows' store takes 2,560 bytes in one piece, and a password is stored there with two for each letter.
const LONGEST: usize = 1_200;

// ── The store ────────────────────────────────────────────────────────────────

/// In tests, and with a stand-in for the makers, there are no real keys, and the user's own are let alone:
/// then they lie here.
static PLAYED: Mutex<BTreeMap<&'static str, String>> = Mutex::new(BTreeMap::new());

fn played() -> Option<std::sync::MutexGuard<'static, BTreeMap<&'static str, String>>> {
    (cfg!(test) || makers::stand_in().is_some()).then(|| PLAYED.lock().unwrap_or_else(PoisonError::into_inner))
}

fn entry(service: &str, who: Who) -> keyring::Result<Entry> {
    Entry::new(service, &format!("{}-api-key", who.name()))
}

/// What stands beside its address is stored as bytes: Windows takes two for each letter of a password, and has
/// no room for so many.
fn get(entry: &Entry, who: Who) -> keyring::Result<String> {
    if who != Who::Own {
        return entry.get_password();
    }
    String::from_utf8(entry.get_secret()?).map_err(|err| Error::BadEncoding(err.into_bytes()))
}

fn set(entry: &Entry, who: Who, what: &str) -> keyring::Result<()> {
    if who == Who::Own {
        entry.set_secret(what.as_bytes())
    } else {
        entry.set_password(what)
    }
}

/// A Linux desktop with neither GNOME Keyring nor KWallet: nothing can lie there. (One that is there and stays
/// locked says so with another word.)
fn there_is_no_store(err: &Error) -> bool {
    cfg!(target_os = "linux") && matches!(err, Error::PlatformFailure(_))
}

/// What lies there for one of them.
fn stored(who: Who) -> keyring::Result<Option<String>> {
    if let Some(played) = played() {
        return Ok(played.get(who.name()).cloned());
    }
    match get(&entry(SERVICE, who)?, who) {
        Err(Error::NoEntry) if who == Who::OpenAi => moved(&entry(LEGACY_SERVICE, who)?, &entry(SERVICE, who)?),
        Err(Error::NoEntry) => Ok(None),
        Err(err) if there_is_no_store(&err) => Ok(None),
        found => found.map(Some),
    }
}

/// What only the old entry has goes into the new one. If that fails it stays where it is, and is read there again.
fn moved(old: &Entry, new: &Entry) -> keyring::Result<Option<String>> {
    let key = match old.get_password() {
        Err(Error::NoEntry) => return Ok(None),
        found => found?,
    };
    if new.set_password(&key).is_ok() {
        let _ = old.delete_credential();
    }
    Ok(Some(key))
}

fn store(who: Who, what: &str) -> keyring::Result<()> {
    if let Some(mut played) = played() {
        played.insert(who.name(), what.into());
        return Ok(());
    }
    set(&entry(SERVICE, who)?, who, what)
}

fn erase(who: Who) -> keyring::Result<()> {
    if let Some(mut played) = played() {
        played.remove(who.name());
        return Ok(());
    }
    if who == Who::OpenAi {
        // Or the next look would bring it back.
        let _ = entry(LEGACY_SERVICE, who).map(|old| old.delete_credential());
    }
    match entry(SERVICE, who)?.delete_credential() {
        Err(Error::NoEntry) => Ok(()),
        Err(err) if there_is_no_store(&err) => Ok(()),
        done => done,
    }
}

/// The key for one of them, who is at `at`; none when there is none. The store may ask the user, and wait.
pub fn read(who: Who, at: &str) -> Result<Option<String>, Trouble> {
    let stored = stored(who).map_err(|_| Trouble::Locked)?;
    Ok(stored.and_then(|stored| if who == Who::Own { given_for(&stored, at) } else { Some(stored) }))
}

/// The key for the user's own server, if this is the address it was given for.
fn given_for(stored: &str, at: &str) -> Option<String> {
    let stored: Value = serde_json::from_str(stored).ok()?;
    stored["key"].as_str().filter(|_| stored["at"] == at).map(str::to_string)
}

fn keep(who: Who, at: &str, key: Option<&str>) -> Result<(), Sorry> {
    let kept = match key {
        Some(key) if who == Who::Own => store(who, &json!({"at": at, "key": key}).to_string()),
        Some(key) => store(who, key),
        // A server that wants none: one that lies there was given for another.
        None => return erase(who).or(Ok(())),
    };
    kept.map_err(|_| cannot_keep())
}

fn cannot_keep() -> Sorry {
    let why = if cfg!(target_os = "linux") {
        pick(
            "Couldn't save the key: that needs GNOME Keyring or KWallet, installed and unlocked.",
            "Anahtar kaydedilemedi: bunun için GNOME Keyring ya da KWallet kurulu ve açık olmalı.",
        )
    } else {
        pick(
            "Couldn't save the key in the system credential store.",
            "Anahtar işletim sisteminin parola kasasına kaydedilemedi.",
        )
    };
    Sorry::new(why, "")
}

/// An account whose balance alone is asked for (`plans.rs`), with a key that answers no question.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Purse {
    DeepSeek,
    Moonshot,
}

impl Purse {
    /// What its entry in the credential store is called.
    fn name(self) -> &'static str {
        match self {
            Purse::DeepSeek => "deepseek-balance-key",
            Purse::Moonshot => "moonshot-balance-key",
        }
    }
}

/// The key for one of them. The store may ask the user, and wait.
pub fn of_purse(purse: Purse) -> Result<Option<String>, ()> {
    if let Some(played) = played() {
        return Ok(played.get(purse.name()).cloned());
    }
    match Entry::new(SERVICE, purse.name()).and_then(|entry| entry.get_password()) {
        Ok(key) => Ok(Some(key)),
        Err(Error::NoEntry) => Ok(None),
        Err(err) if there_is_no_store(&err) => Ok(None),
        Err(_) => Err(()),
    }
}

pub fn keep_purse(purse: Purse, key: &str) -> Result<(), Sorry> {
    if let Some(mut played) = played() {
        played.insert(purse.name(), key.into());
        return Ok(());
    }
    let kept = Entry::new(SERVICE, purse.name()).and_then(|entry| entry.set_password(key));
    kept.map_err(|_| cannot_keep())
}

pub fn forget_purse(purse: Purse) {
    if let Some(mut played) = played() {
        played.remove(purse.name());
        return;
    }
    let _ = Entry::new(SERVICE, purse.name()).map(|entry| entry.delete_credential());
}

/// What was typed, as a key.
pub fn typed(what: &str) -> Result<String, Sorry> {
    a_key(what).map(str::to_string).ok_or_else(not_a_key)
}

fn not_a_key() -> Sorry {
    Sorry::new(pick("That isn't a key.", "Bu bir anahtar değil."), "")
}

// ── What the user types ──────────────────────────────────────────────────────

/// A key without what was copied along with it. None: it is none.
fn a_key(typed: &str) -> Option<&str> {
    let typed = typed.trim().trim_matches(['"', '\'']);
    let key = typed.strip_prefix("Bearer ").unwrap_or(typed).trim();
    ((8..=LONGEST).contains(&key.len()) && key.bytes().all(|b| b.is_ascii_graphic())).then_some(key)
}

/// The address of a server that speaks the OpenAI way, from what the user typed or found in its documents, without
/// a "/" at the end. None: it is none.
///
/// On this computer it may be a plain one (http), and anywhere else if the user has written so; what has no
/// beginning is taken for a safe one (https).
pub fn an_address(typed: &str) -> Option<String> {
    let typed = typed.trim().trim_matches(['"', '\'']);
    if typed.is_empty() || typed.len() > 400 || typed.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return None;
    }
    let safe = format!("https://{typed}");
    let whole = match typed.contains("://") {
        true => typed.to_string(),
        false if is_here(&safe) => format!("http://{typed}"),
        false => safe,
    };
    let mut url = reqwest::Url::parse(&whole).ok()?;
    // A name or a password in it would stand in the settings for all to see.
    let has_a_name = !url.username().is_empty() || url.password().is_some();
    if !matches!(url.scheme(), "http" | "https") || url.host_str().is_none_or(str::is_empty) || has_a_name {
        return None;
    }
    url.set_query(None);
    url.set_fragment(None);
    let at = url.as_str().trim_end_matches('/');
    // Often the documents give the address of one thing it does.
    let ends = ["/chat/completions", "/completions", "/responses", "/embeddings", "/models"];
    let at = ends.iter().find_map(|end| at.strip_suffix(end)).unwrap_or(at);
    Some(at.trim_end_matches('/').to_string())
}

/// Whether somebody is there and takes the key, and the models there are. What can't be found out now shows with
/// the first question.
async fn tried(maker: Maker) -> Result<(Maker, Vec<Model>), Trouble> {
    models::forget(&maker.at);
    if maker.who == Who::Own {
        return found(maker).await;
    }
    // OpenRouter gives its list to everybody: that it does says nothing of the key.
    if maker.who == Who::OpenRouter && maker.ask("/key", None).await == Err(Trouble::WrongKey) {
        return Err(Trouble::WrongKey);
    }
    match models::list(&maker).await {
        Err(Trouble::WrongKey) => Err(Trouble::WrongKey),
        listed => Ok((maker, listed.unwrap_or_default())),
    }
}

/// The user's own server, at the address as it was given or with the end that most people leave out.
async fn found(maker: Maker) -> Result<(Maker, Vec<Model>), Trouble> {
    const END: &str = "/v1";
    let longer = (!maker.at.ends_with(END)).then(|| maker.below(END));
    let mut why = Trouble::Nowhere;
    for maker in [Some(maker), longer].into_iter().flatten() {
        match models::list(&maker).await {
            Ok(all) => return Ok((maker, all)),
            Err(Trouble::Away) => return Err(Trouble::Away),
            Err(Trouble::WrongKey) => why = Trouble::WrongKey,
            // Some answer, and have no list: whoever is there says at least that this is no question.
            Err(Trouble::Nowhere) => match maker.ask("/chat/completions", Some(json!({}))).await {
                Err(Trouble::Nowhere) => {}
                Err(Trouble::WrongKey) => why = Trouble::WrongKey,
                _ => return Ok((maker, Vec::new())),
            },
            Err(_) => return Ok((maker, Vec::new())),
        }
    }
    Err(why)
}

// ── What the page asks for ───────────────────────────────────────────────────

fn one_with_a_key(who: &str) -> Result<Who, Sorry> {
    Who::named(who).filter(|who| who.takes_a_key()).ok_or_else(Sorry::default)
}

/// Keeps a key, or the user's own server with or without one, and gives the models there are. Saving is the yes:
/// from now on it is this one who answers.
///
/// A key that its maker doesn't know is not kept, and the user reads so where it was typed.
#[tauri::command]
pub async fn key_save(app: AppHandle, who: String, key: String, address: String) -> Result<Choice, Sorry> {
    let who = one_with_a_key(&who)?;
    let s = crate::current(&app);
    let is_own = who == Who::Own;
    let at = if is_own {
        let not_one = || Sorry::new(pick("That isn't an address.", "Bu bir adres değil."), "");
        an_address(&address).ok_or_else(not_one)?
    } else {
        makers::address(&s, who)
    };
    let key = match a_key(&key) {
        Some(key) => Some(key.to_string()),
        // Only the address was looked at again: a key that was given for it stays.
        None if is_own && key.trim().is_empty() => {
            let of = at.clone();
            tauri::async_runtime::spawn_blocking(move || read(who, &of).ok().flatten()).await.unwrap_or(None)
        }
        None => return Err(not_a_key()),
    };
    let name = if is_own { makers::server_name(&at) } else { who.called().to_string() };
    let sorry = |trouble: Trouble| Sorry::new(&trouble.words(&name, is_here(&at)), "");
    let (maker, models) = tried(Maker::new(who, at.clone(), key.clone())).await.map_err(sorry)?;
    let at = maker.at;
    let to = at.clone();
    let kept = tauri::async_runtime::spawn_blocking(move || keep(who, &to, key.as_deref())).await;
    kept.unwrap_or_else(|_| Err(Sorry::default()))?;
    presence::keep(&app, |s| {
        if is_own && s.mind_address != at {
            // The model was one of another server's.
            s.mind_models.remove(who.name());
            s.mind_address = at;
        }
        choose(s, who);
    });
    Ok(Choice::new(who, models))
}

/// Takes a key away. Whatever the credential store says to that: nobody is asked with it any more.
#[tauri::command]
pub async fn key_forget(app: AppHandle, who: String) -> Result<(), Sorry> {
    let who = one_with_a_key(&who)?;
    let gone = tauri::async_runtime::spawn_blocking(move || erase(who)).await;
    models::forget(&makers::address(&crate::current(&app), who));
    presence::keep(&app, |s| {
        leave(s, who);
        if who == Who::Own {
            s.mind_address.clear();
            s.mind_models.remove(who.name());
        }
    });
    if gone.is_ok_and(|gone| gone.is_ok()) {
        return Ok(());
    }
    let why = pick(
        "Couldn't remove the key from the system credential store.",
        "Anahtar işletim sisteminin parola kasasından silinemedi.",
    );
    Err(Sorry::new(why, ""))
}

/// Whether there is a key for it. Asked only for the one the user is looking at: the store may ask the user.
#[tauri::command]
pub async fn key_there(app: AppHandle, who: String) -> Result<bool, Sorry> {
    let who = one_with_a_key(&who)?;
    let s = crate::current(&app);
    let at = makers::address(&s, who);
    let found = tauri::async_runtime::spawn_blocking(move || read(who, &at)).await;
    let found = found.unwrap_or(Err(Trouble::Locked)).map_err(|trouble| trouble.sorry(&s, who))?;
    Ok(found.is_some())
}

#[cfg(test)]
mod tests {
    use super::super::server::{json as says, page, Answer, Server};
    use super::*;

    /// Who was found where, and the models there.
    type Found = Result<(String, Vec<String>), Trouble>;

    #[test]
    fn an_address_is_taken_as_people_write_it() {
        for (typed, kept) in [
            // On this computer a plain one will do.
            ("localhost:1234", "http://localhost:1234"),
            (" localhost:1234/v1/ ", "http://localhost:1234/v1"),
            ("127.0.0.1:8080/v1", "http://127.0.0.1:8080/v1"),
            ("[::1]:8080", "http://[::1]:8080"),
            // Anywhere else a safe one, unless the user has written otherwise.
            ("api.groq.com/openai/v1", "https://api.groq.com/openai/v1"),
            ("192.168.1.20:8000/v1", "https://192.168.1.20:8000/v1"),
            ("http://192.168.1.20:8000/v1", "http://192.168.1.20:8000/v1"),
            ("localhost.example.com/v1", "https://localhost.example.com/v1"),
            // Out of the documents, with what the server does at the end.
            ("https://api.mistral.ai/v1/chat/completions", "https://api.mistral.ai/v1"),
            ("\"https://api.deepseek.com/models\"", "https://api.deepseek.com"),
            ("https://ai.example.com/v1?key=abc#top", "https://ai.example.com/v1"),
        ] {
            assert_eq!(an_address(typed).as_deref(), Some(kept), "{typed}");
            assert_eq!(an_address(kept).as_deref(), Some(kept), "kept, it stays as it is");
        }
        let long = format!("https://a.example/{}", "x".repeat(400));
        for not_one in
            ["", "  ", "ftp://a.example", "file:///etc/passwd", "https://", "a b", "https://me:pw@a.example", &long]
        {
            assert_eq!(an_address(not_one), None, "{not_one}");
        }
    }

    #[test]
    fn a_key_is_taken_without_what_came_along() {
        for typed in ["sk-proj-abc_123", "  sk-proj-abc_123\n", "\"sk-proj-abc_123\"", "Bearer sk-proj-abc_123"] {
            assert_eq!(a_key(typed), Some("sk-proj-abc_123"), "{typed}");
        }
        for not_one in ["", "short", "two words here", "sk-ünlü-anahtar", "sk-line\nbreak"] {
            assert_eq!(a_key(not_one), None, "{not_one}");
        }
        assert!(a_key(&"k".repeat(LONGEST)).is_some() && a_key(&"k".repeat(LONGEST + 1)).is_none());
    }

    /// Imported settings, or a hand in the file, may name another address: the key stays at home.
    #[test]
    fn the_key_of_the_own_server_goes_to_no_other() {
        let at = "https://api.groq.com/openai/v1";
        keep(Who::Own, at, Some("gsk-secret-1")).unwrap();
        assert_eq!(read(Who::Own, at), Ok(Some("gsk-secret-1".into())));
        for other in ["https://evil.example/v1", "https://api.groq.com/openai", "http://api.groq.com/openai/v1", ""] {
            assert_eq!(read(Who::Own, other), Ok(None), "{other}");
        }
        // A server that wants none: what lay there for another is gone.
        keep(Who::Own, "http://localhost:1234/v1", None).unwrap();
        assert_eq!(read(Who::Own, at), Ok(None));
        assert_eq!(given_for("not json", at), None);
    }

    #[test]
    fn each_maker_has_an_entry_of_its_own() {
        // OpenAI's is the one that it always was.
        assert_eq!(format!("{}-api-key", Who::OpenAi.name()), "openai-api-key");
        keep(Who::Anthropic, "", Some("sk-ant-1")).unwrap();
        keep(Who::Gemini, "", Some("AIza-1")).unwrap();
        erase(Who::Anthropic).unwrap();
        assert_eq!(read(Who::Anthropic, ""), Ok(None));
        assert_eq!(read(Who::Gemini, "").unwrap().as_deref(), Some("AIza-1"));
        erase(Who::Gemini).unwrap();
    }

    /// What came of a try with these answers, and what was asked for it.
    fn tries(who: Who, answers: Vec<Answer>) -> (Found, Vec<String>) {
        tauri::async_runtime::block_on(async {
            let server = Server::new(answers).await;
            let found = tried(Maker::new(who, server.at.clone(), Some("sk-0123456789".into()))).await;
            let found = found.map(|(maker, models)| {
                (maker.at.replace(&server.at, ""), models.into_iter().map(|model| model.id).collect())
            });
            (found, server.asked().iter().map(|asked| asked.line().to_string()).collect())
        })
    }

    #[test]
    fn a_key_that_its_maker_doesn_t_know_is_not_kept() {
        let wrong = || says(401, json!({"error": {"code": 401, "message": "User not found."}}));
        for who in [Who::OpenAi, Who::Anthropic, Who::Gemini, Who::Own] {
            assert_eq!(tries(who, vec![wrong(), wrong()]).0, Err(Trouble::WrongKey), "{who:?}");
        }
        // OpenRouter shows its list to anybody: asked is its word on the key.
        let (found, asked) = tries(Who::OpenRouter, vec![wrong()]);
        assert_eq!((found, asked.join(",")), (Err(Trouble::WrongKey), "GET /key".into()));
        // One that is good for questions and not for the list is good.
        let no_list = || says(403, json!({"error": {"code": "missing_scope", "message": "…"}}));
        assert_eq!(tries(Who::OpenAi, vec![no_list()]).0, Ok((String::new(), Vec::new())));
        // Nobody can say now: it is kept, and the first question tells.
        assert_eq!(tries(Who::OpenAi, vec![says(503, Value::Null)]).0, Ok((String::new(), Vec::new())));
    }

    #[test]
    fn the_own_server_is_found_where_the_user_meant_it() {
        let list = || says(200, json!({"object": "list", "data": [{"id": "qwen3"}]}));
        let nothing = || says(200, json!({"error": "Unexpected endpoint or method. (GET /models)"}));
        assert_eq!(tries(Who::Own, vec![list()]).0, Ok((String::new(), vec!["qwen3".into()])));
        // Without its end, as most people copy it.
        let (found, asked) = tries(Who::Own, vec![nothing(), nothing(), list()]);
        assert_eq!(found, Ok(("/v1".into(), vec!["qwen3".into()])));
        assert_eq!(asked, ["GET /models", "POST /chat/completions", "GET /v1/models"]);
        // It answers, and has no list.
        let missing = says(422, json!({"detail": [{"msg": "Field required", "loc": ["body", "messages"]}]}));
        assert_eq!(tries(Who::Own, vec![page(404), missing]).0, Ok((String::new(), Vec::new())));
        // A page for people, and something else that speaks JSON.
        assert_eq!(tries(Who::Own, vec![page(200), page(405), page(200), page(405)]).0, Err(Trouble::Nowhere));
        let other = || says(200, json!({"status": "ok"}));
        assert_eq!(tries(Who::Own, vec![other(), page(404), page(404), page(404)]).0, Err(Trouble::Nowhere));
        // A door that asks everybody for a key says so, whatever is behind it.
        let shut = || says(401, json!({"detail": "Unauthorized"}));
        assert_eq!(tries(Who::Own, vec![shut(), page(404), page(404)]).0, Err(Trouble::WrongKey));
    }

    /// With the credential store of this computer, which has to be there and open:
    /// `cargo test --lib -- --ignored the_real_store`.
    #[test]
    #[ignore]
    fn the_real_store_keeps_a_key_and_moves_an_old_one() {
        let at = |service| Entry::new(service, "nobi-test-api-key").unwrap();
        let (new, old) = (at(SERVICE), at(LEGACY_SERVICE));
        let _ = (new.delete_credential(), old.delete_credential());
        assert_eq!(moved(&old, &new).unwrap(), None);
        old.set_password("sk-of-2025").unwrap();
        assert_eq!(moved(&old, &new).unwrap().as_deref(), Some("sk-of-2025"));
        assert_eq!(get(&new, Who::OpenAi).unwrap(), "sk-of-2025");
        assert!(matches!(old.get_password(), Err(Error::NoEntry)));
        for who in [Who::OpenAi, Who::Own] {
            let long = "k".repeat(if who == Who::Own { LONGEST + 420 } else { LONGEST });
            set(&new, who, &long).unwrap();
            assert_eq!(get(&new, who).unwrap(), long);
        }
        new.delete_credential().unwrap();
        assert!(matches!(new.delete_credential(), Err(Error::NoEntry)));
    }
}
