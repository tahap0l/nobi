//! What is left of a plan, or on an account, with those whose hooks don't say it.
//!
//! Two are asked through the agent's own program, whose sign-in is its own and is never looked at: Kimi Code answers on
//! a server it opens on this computer for that one question, with a word made up for it, and Grok Build by a command. The
//! others are asked at an address their makers document, with a key of the user's: OpenRouter with the one that Nobi has,
//! DeepSeek and Kimi's API with one that was given for this alone.
//!
//! Each is off until the user switches it on. It is asked then, and as an agent's turn ends, every ten minutes at most:
//! nothing is looked up while nobody works. What one doesn't say isn't shown, and no share is worked out where its maker
//! names no whole. Nothing of it is written down here.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read};
use std::process::Stdio;
use std::sync::{mpsc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter};

use crate::island::WINDOW_LABEL;
use crate::mind::makers::{self, Trouble};
use crate::mind::{self, keys, Who};
use crate::settings::Settings;
use crate::{found, log};

/// One is asked again after this long, and not before.
const EVERY: Duration = Duration::from_secs(10 * 60);
/// So long an address has, and an agent's program.
const ADDRESS: Duration = Duration::from_secs(15);
const PROGRAM: Duration = Duration::from_secs(25);
/// More than this nobody has to say.
const MOST: u64 = 256 * 1024;
/// What the island hears a reading by (`src/core/bridge.ts`).
pub const EVENT: &str = "plan-read";

/// Who can be asked, by the word the settings and the pages have for it.
#[derive(Clone, Copy, Debug, Deserialize, Eq, Hash, Ord, PartialEq, PartialOrd, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Whose {
    Kimi,
    Grok,
    OpenRouter,
    DeepSeek,
    /// Kimi's API, which has an account of its own beside the plan.
    Moonshot,
}

const EVERYBODY: [Whose; 5] = [Whose::Kimi, Whose::Grok, Whose::OpenRouter, Whose::DeepSeek, Whose::Moonshot];

/// Those of `words` that there are, each once: what a file of settings may say.
pub fn known_of(words: &[String]) -> Vec<String> {
    EVERYBODY
        .into_iter()
        .map(Whose::name)
        .filter(|name| words.iter().any(|word| word == name))
        .map(str::to_string)
        .collect()
}

/// One window of a plan, or of a key's budget.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Window {
    /// `WindowKey` in src/core/limits.ts.
    pub key: &'static str,
    /// Percent.
    pub used: f64,
    /// Epoch milliseconds.
    pub resets_at: Option<i64>,
}

/// An amount, as its maker writes it. `left`: on the account; else it was spent this month.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Money {
    pub amount: f64,
    pub currency: String,
    pub left: bool,
}

/// What one of them said, or why it said nothing.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Reading {
    pub who: Whose,
    pub windows: Vec<Window>,
    pub money: Vec<Money>,
    /// "signedOut", "noKey", "wrongKey", "notHere", "away" or "nothing" (`TROUBLES` in src/core/plans.ts).
    pub trouble: Option<&'static str>,
}

type Said = (Vec<Window>, Vec<Money>);

// ── What each of them says ────────────────────────────────────────────────────

fn window(key: &'static str, used: f64, resets: &Value) -> Option<Window> {
    let resets_at = resets.as_str().and_then(|at| at.parse::<jiff::Timestamp>().ok()).map(|at| at.as_millisecond());
    (used.is_finite() && (0.0..=200.0).contains(&used)).then_some(Window { key, used, resets_at })
}

/// The window that runs for so long, in the word three makers have for it.
fn lasting(word: &str) -> Option<&'static str> {
    Some(match word.to_ascii_lowercase().as_str() {
        "daily" | "day" => "day",
        "weekly" | "week" => "sevenDay",
        "monthly" | "month" => "month",
        _ => return None,
    })
}

/// `GET /api/v1/oauth/usage` of its own server: shares between 0 and 1.
fn of_kimi(said: &Value) -> Result<Said, &'static str> {
    let data = &said["data"];
    if data["kind"] != "ok" {
        return Err(if data["status"] == 401 { "signedOut" } else { "nothing" });
    }
    let usages = &data["quota"]["usages"];
    let one = |(name, key): (&str, &'static str)| {
        window(key, usages[name]["usedRatio"].as_f64()? * 100.0, &usages[name]["resetAt"])
    };
    Ok((
        [("limit5h", "fiveHour"), ("limit7d", "sevenDay"), ("monthTotal", "month")]
            .into_iter()
            .filter_map(one)
            .collect(),
        Vec::new(),
    ))
}

/// `grok usage --json`.
fn of_grok(said: &Value) -> Result<Said, &'static str> {
    if said["status"] != "ok" {
        return Err("signedOut");
    }
    let key = said["period"].as_str().and_then(lasting);
    let one = key.zip(said["usedPercent"].as_f64()).and_then(|(key, used)| window(key, used, &said["resetsAt"]));
    Ok((one.into_iter().collect(), Vec::new()))
}

/// `GET /key`: a key has a budget or none. Without one it says what was spent.
fn of_openrouter(said: &Value) -> Result<Said, &'static str> {
    let data = &said["data"];
    let usd = |amount: f64, left| Money { amount, currency: "USD".into(), left };
    let budget = &data["effective_budget"];
    let (whole, spent, lasts) = if let Some(whole) = budget["limit_usd"].as_f64() {
        (Some(whole), budget["spend_usd"].as_f64(), &budget["reset_interval"])
    } else {
        let whole = data["limit"].as_f64();
        (whole, whole.zip(data["limit_remaining"].as_f64()).map(|(whole, left)| whole - left), &data["limit_reset"])
    };
    if let (Some(whole), Some(spent)) = (whole.filter(|whole| *whole > 0.0), spent) {
        let key = lasts.as_str().and_then(lasting).unwrap_or("budget");
        let share = (spent / whole * 100.0).clamp(0.0, 200.0);
        let one = window(key, share, &budget["resets_at"]);
        return Ok((one.into_iter().collect(), vec![usd((whole - spent).max(0.0), true)]));
    }
    let spent = data["usage_monthly"].as_f64().filter(|spent| spent.is_finite());
    Ok((Vec::new(), spent.map(|spent| usd(spent, false)).into_iter().collect()))
}

/// Three letters, or it is none.
fn currency(word: &str) -> Option<String> {
    (word.len() == 3 && word.bytes().all(|b| b.is_ascii_uppercase())).then(|| word.to_string())
}

/// `GET /user/balance`: an amount for each currency, in letters.
fn of_deepseek(said: &Value) -> Result<Said, &'static str> {
    let one = |info: &Value| {
        let amount = info["total_balance"].as_str()?.parse::<f64>().ok().filter(|amount| amount.is_finite())?;
        Some(Money { amount, currency: currency(info["currency"].as_str()?)?, left: true })
    };
    Ok((Vec::new(), said["balance_infos"].as_array().into_iter().flatten().filter_map(one).take(3).collect()))
}

/// `GET /v1/users/me/balance`: dollars.
fn of_moonshot(said: &Value) -> Result<Said, &'static str> {
    let amount = said["data"]["available_balance"].as_f64().filter(|amount| amount.is_finite());
    let one = amount.map(|amount| Money { amount, currency: "USD".into(), left: true });
    Ok((Vec::new(), one.into_iter().collect()))
}

// ── Asking ────────────────────────────────────────────────────────────────────

/// An address of its maker's, with a key in the head of the request and nowhere else.
async fn at_an_address(at: &str, key: &str) -> Result<Value, &'static str> {
    let client = reqwest::Client::builder().timeout(ADDRESS).redirect(reqwest::redirect::Policy::none());
    let client = if makers::is_here(at) { client.no_proxy() } else { client };
    // What the network says of a failure names the address: none of it goes any further.
    let asked = client.build().map_err(|_| "away")?.get(at).bearer_auth(key).send().await.map_err(|_| "away")?;
    match asked.status().as_u16() {
        200 => {}
        401 | 403 => return Err("wrongKey"),
        _ => return Err("away"),
    }
    let said = asked.bytes().await.map_err(|_| "away")?;
    let fits = said.len() as u64 <= MOST;
    fits.then(|| serde_json::from_slice(&said).ok()).flatten().ok_or("nothing")
}

/// The agent's program, in a folder where it finds nothing, and with nobody to ask anything.
fn program(name: &str, args: &[&str]) -> Result<std::process::Child, &'static str> {
    let program = found::program_of(name, name).ok_or("notHere")?;
    let mut command = crate::sys::command(&program);
    command.env("PATH", found::path_for(&program)).args(args);
    let command = mind::apart(&mut command).map_err(|_| "away")?;
    command.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|_| "notHere")
}

/// What it prints until it ends.
fn told_by(name: &str, args: &[&str]) -> Result<Value, &'static str> {
    let mut child = program(name, args)?;
    let out = child.stdout.take().ok_or("away")?;
    let (tell, told) = mpsc::channel();
    std::thread::spawn(move || {
        let mut said = Vec::new();
        let _ = out.take(MOST).read_to_end(&mut said);
        let _ = tell.send(said);
    });
    let said = told.recv_timeout(PROGRAM);
    mind::end(&mut child);
    let _ = child.wait();
    // Some say hello first.
    let said = String::from_utf8_lossy(&said.map_err(|_| "away")?).into_owned();
    let read = said.lines().rev().chain([said.as_str()]).find_map(|line| serde_json::from_str(line).ok());
    read.ok_or("nothing")
}

/// Kimi Code's own server, which says as it starts where it is and by which word it lets somebody in.
fn kimis() -> Result<Value, &'static str> {
    let mut child = program("kimi", &["web", "--port", "0", "--json"])?;
    let out = child.stdout.take().ok_or("away")?;
    let (tell, told) = mpsc::channel();
    std::thread::spawn(move || {
        let mut line = String::new();
        let _ = BufReader::new(out.take(MOST)).read_line(&mut line);
        let _ = tell.send(line);
    });
    let asked = told.recv_timeout(PROGRAM).map_err(|_| "away").and_then(|line| {
        let (origin, word) = place_of(&line).ok_or("nothing")?;
        tauri::async_runtime::block_on(at_an_address(&format!("{origin}/api/v1/oauth/usage"), &word))
    });
    mind::end(&mut child);
    let _ = child.wait();
    asked
}

/// Where it is, which has to be on this computer, and its word.
fn place_of(line: &str) -> Option<(String, String)> {
    let said: Value = serde_json::from_str(line).ok()?;
    let (origin, word) = (said["origin"].as_str()?, said["token"].as_str()?);
    let here = origin.starts_with("http://") && makers::is_here(origin);
    (here && !word.is_empty()).then(|| (origin.trim_end_matches('/').to_string(), word.to_string()))
}

impl Whose {
    fn name(self) -> &'static str {
        match self {
            Self::Kimi => "kimi",
            Self::Grok => "grok",
            Self::OpenRouter => "openrouter",
            Self::DeepSeek => "deepseek",
            Self::Moonshot => "moonshot",
        }
    }

    /// The agent whose plan it is: only its turns use it up.
    fn agent(self) -> Option<&'static str> {
        match self {
            Self::Kimi => Some("Kimi"),
            Self::Grok => Some("Grok"),
            _ => None,
        }
    }

    /// Whose key it takes, kept for this alone (`keys.rs`).
    fn own_key(self) -> Option<keys::Purse> {
        match self {
            Self::DeepSeek => Some(keys::Purse::DeepSeek),
            Self::Moonshot => Some(keys::Purse::Moonshot),
            _ => None,
        }
    }

    /// Where it is asked; "" for one that is asked through its program.
    fn address(self) -> String {
        let at = match self {
            Self::DeepSeek => "https://api.deepseek.com/user/balance",
            Self::Moonshot => "https://api.moonshot.ai/v1/users/me/balance",
            _ => "",
        };
        match makers::stand_in() {
            Some(here) if !at.is_empty() => {
                format!("{here}/{}/{}", self.name(), at.splitn(4, '/').nth(3).unwrap_or_default())
            }
            _ => at.into(),
        }
    }

    fn named(word: &str) -> Option<Self> {
        EVERYBODY.into_iter().find(|who| who.name() == word)
    }

    async fn ask(self, s: &Settings) -> Result<Said, &'static str> {
        match self {
            Self::Kimi => of_kimi(&aside(kimis).await?),
            Self::Grok => of_grok(&aside(|| told_by("grok", &["usage", "--json"])).await?),
            Self::OpenRouter => {
                let maker = makers::Maker::of(s, Who::OpenRouter).await.map_err(|trouble| word_for(&trouble))?;
                of_openrouter(&maker.ask("/key", None).await.map_err(|trouble| word_for(&trouble))?)
            }
            Self::DeepSeek | Self::Moonshot => {
                let purse = self.own_key().ok_or("noKey")?;
                let key = aside(move || keys::of_purse(purse).map_err(|()| "away")).await?.ok_or("noKey")?;
                self.ask_with(&key).await
            }
        }
    }

    /// The same of one that is asked with a key of its own.
    async fn ask_with(self, key: &str) -> Result<Said, &'static str> {
        let said = at_an_address(&self.address(), key).await?;
        if self == Self::DeepSeek {
            of_deepseek(&said)
        } else {
            of_moonshot(&said)
        }
    }
}

/// What waits for a program or for the credential store does so beside the threads that everything else hangs on.
async fn aside<T: Send + 'static>(
    ask: impl FnOnce() -> Result<T, &'static str> + Send + 'static,
) -> Result<T, &'static str> {
    tauri::async_runtime::spawn_blocking(ask).await.unwrap_or(Err("away"))
}

fn word_for(trouble: &Trouble) -> &'static str {
    match trouble {
        Trouble::NoKey => "noKey",
        Trouble::WrongKey | Trouble::NotAllowed(_) => "wrongKey",
        _ => "away",
    }
}

// ── When ──────────────────────────────────────────────────────────────────────

/// When each was asked, and what it said last.
#[derive(Default)]
struct Known {
    asked: HashMap<Whose, Instant>,
    said: HashMap<Whose, Reading>,
}

static KNOWN: Mutex<Option<Known>> = Mutex::new(None);

fn known<T>(look: impl FnOnce(&mut Known) -> T) -> T {
    let mut known: MutexGuard<'_, Option<Known>> = KNOWN.lock().unwrap_or_else(PoisonError::into_inner);
    look(known.get_or_insert_default())
}

/// Those of `on` that are due as a turn of `agent`'s ends: a plan is its own agent's, a key may be anybody's.
fn due(on: &[Whose], agent: &str, asked: &HashMap<Whose, Instant>, now: Instant) -> Vec<Whose> {
    let its = |who: &&Whose| who.agent().is_none_or(|own| own == agent);
    let rested = |who: &&Whose| asked.get(who).is_none_or(|at| now.duration_since(*at) >= EVERY);
    on.iter().filter(its).filter(rested).copied().collect()
}

/// A turn of `agent`'s is over: who is switched on, and was left alone long enough, is asked what is left now.
pub fn turn_over(app: &AppHandle, s: &Settings, agent: &str) {
    if s.limits_from.is_empty() {
        return;
    }
    let on: Vec<Whose> = s.limits_from.iter().filter_map(|word| Whose::named(word)).collect();
    let now = Instant::now();
    let due = known(|known| {
        let due = due(&on, agent, &known.asked, now);
        known.asked.extend(due.iter().map(|who| (*who, now)));
        due
    });
    for who in due {
        let (app, s) = (app.clone(), s.clone());
        tauri::async_runtime::spawn(async move { drop(read(&app, &s, who).await) });
    }
}

async fn read(app: &AppHandle, s: &Settings, who: Whose) -> Reading {
    let is_on = || crate::current(app).limits_from.iter().any(|word| word == who.name());
    if !is_on() {
        return nothing_of(who);
    }
    let said = who.ask(s).await;
    // Switched off while it was being asked: what it says now isn't wanted any more.
    if !is_on() {
        return nothing_of(who);
    }
    if let Err(why) = said {
        log::line(format!("what is left with {}: {why}", who.name()));
    }
    tell(app, who, said)
}

fn tell(app: &AppHandle, who: Whose, said: Result<Said, &'static str>) -> Reading {
    let reading = match said {
        Ok((windows, money)) => {
            let trouble = (windows.is_empty() && money.is_empty()).then_some("nothing");
            Reading { who, windows, money, trouble }
        }
        Err(why) => Reading { who, windows: Vec::new(), money: Vec::new(), trouble: Some(why) },
    };
    known(|known| known.said.insert(who, reading.clone()));
    let _ = app.emit_to(WINDOW_LABEL, EVENT, &reading);
    reading
}

// ── What the pages ask for ────────────────────────────────────────────────────

/// What each has said last since Nobi was started, for the settings.
#[tauri::command(async)]
pub fn plans() -> Vec<Reading> {
    let mut all: Vec<Reading> = known(|known| known.said.values().cloned().collect());
    all.sort_by_key(|reading| reading.who);
    all
}

/// One is asked now: the user has just switched it on, or pressed for it.
#[tauri::command]
pub async fn plan_look(app: AppHandle, who: Whose) -> Reading {
    known(|known| known.asked.insert(who, Instant::now()));
    read(&app, &crate::current(&app), who).await
}

/// Takes a key that is good for an account's balance alone. One its maker doesn't know isn't kept.
#[tauri::command]
pub async fn plan_key_save(app: AppHandle, who: Whose, key: String) -> Result<Reading, mind::Sorry> {
    let purse = who.own_key().ok_or_else(mind::Sorry::default)?;
    let key = keys::typed(&key)?;
    let said = who.ask_with(&key).await;
    if said != Err("wrongKey") {
        let kept = tauri::async_runtime::spawn_blocking(move || keys::keep_purse(purse, &key)).await;
        kept.unwrap_or_else(|_| Err(mind::Sorry::default()))?;
        known(|known| known.asked.insert(who, Instant::now()));
    }
    Ok(tell(&app, who, said))
}

/// It is switched off: its key goes, and what it said.
#[tauri::command]
pub async fn plan_forget(app: AppHandle, who: Whose) {
    if let Some(purse) = who.own_key() {
        let _ = tauri::async_runtime::spawn_blocking(move || keys::forget_purse(purse)).await;
    }
    known(|known| (known.said.remove(&who), known.asked.remove(&who)));
    let _ = app.emit_to(WINDOW_LABEL, EVENT, nothing_of(who));
}

fn nothing_of(who: Whose) -> Reading {
    Reading { who, windows: Vec::new(), money: Vec::new(), trouble: Some("nothing") }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mind::server::{json as says, Server};
    use serde_json::json;

    fn windows(said: Result<Said, &'static str>) -> Vec<(&'static str, f64, bool)> {
        said.unwrap()
            .0
            .into_iter()
            .map(|one| (one.key, (one.used * 10.0).round() / 10.0, one.resets_at.is_some()))
            .collect()
    }

    /// As 2.12.0 answers on its own server, and without a sign-in.
    #[test]
    fn kimi_code_says_shares_of_its_plan() {
        let ok = json!({ "code": 0, "data": { "kind": "ok", "quota": { "usages": {
            "limit5h": { "usedRatio": 0.415, "resetAt": "2027-01-02T12:00:00Z" },
            "limit7d": { "usedRatio": 0.2 },
            "monthTotal": { "usedRatio": 7.5, "resetAt": "2027-02-01T00:00:00Z" },
            "monthCode": { "usedRatio": 0.1 },
        } } } });
        assert_eq!(windows(of_kimi(&ok)), [("fiveHour", 41.5, true), ("sevenDay", 20.0, false)], "750 % is no share");
        let out =
            json!({ "code": 0, "data": { "kind": "error", "status": 401, "message": "No token for \"kimi-code\"." } });
        assert_eq!(of_kimi(&out), Err("signedOut"));
        assert_eq!(of_kimi(&json!({})), Err("nothing"));
        // Where it stands is on this computer, or nobody is asked.
        let line = |origin: &str| json!({ "origin": origin, "token": "w" }).to_string();
        assert_eq!(place_of(&line("http://127.0.0.1:45469")).unwrap(), ("http://127.0.0.1:45469".into(), "w".into()));
        for other in ["http://192.168.1.9:80", "https://evil.example", "http://localhost.evil.example", ""] {
            assert_eq!(place_of(&line(other)), None, "{other}");
        }
    }

    /// By xAI's documents.
    #[test]
    fn grok_build_says_one_window() {
        let week = json!({ "status": "ok", "plan": "Pro", "period": "weekly", "usedPercent": 42.5, "resetsAt": "2027-01-05T00:00:00Z" });
        assert_eq!(windows(of_grok(&week)), [("sevenDay", 42.5, true)]);
        // A period nobody here knows is no window of ours.
        assert!(windows(of_grok(&json!({ "status": "ok", "period": "fortnightly", "usedPercent": 1 }))).is_empty());
        assert_eq!(of_grok(&json!({ "status": "unauthenticated" })), Err("signedOut"));
    }

    #[test]
    fn a_key_has_a_share_only_where_it_has_a_whole() {
        let monthly = json!({ "data": { "limit": 20, "usage_monthly": 4, "effective_budget": {
            "limit_usd": 20, "spend_usd": 5, "remaining_usd": 15, "reset_interval": "monthly", "resets_at": "2027-02-01T00:00:00Z"
        } } });
        assert_eq!(windows(of_openrouter(&monthly)), [("month", 25.0, true)]);
        let left = |said: &Value| of_openrouter(said).unwrap().1;
        assert_eq!(left(&monthly), [Money { amount: 15.0, currency: "USD".into(), left: true }]);
        // As it was before there were budgets, and one that never begins anew.
        let once =
            json!({ "data": { "limit": 10, "limit_remaining": 2.5, "limit_reset": null, "usage_monthly": 7.5 } });
        assert_eq!(windows(of_openrouter(&once)), [("budget", 75.0, false)]);
        let free = json!({ "data": { "limit": null, "limit_remaining": null, "usage_monthly": 3.25 } });
        assert!(windows(of_openrouter(&free)).is_empty());
        assert_eq!(left(&free), [Money { amount: 3.25, currency: "USD".into(), left: false }]);
        assert_eq!(of_openrouter(&json!({ "data": {} })), Ok((Vec::new(), Vec::new())));
    }

    #[test]
    fn a_balance_is_an_amount_and_no_share() {
        let said = json!({ "is_available": true, "balance_infos": [
            { "currency": "CNY", "total_balance": "110.00", "granted_balance": "10.00", "topped_up_balance": "100.00" },
            { "currency": "<b>", "total_balance": "1.00" },
            { "currency": "USD", "total_balance": "many" },
        ] });
        let (windows, money) = of_deepseek(&said).unwrap();
        assert!(windows.is_empty());
        assert_eq!(money, [Money { amount: 110.0, currency: "CNY".into(), left: true }]);
        let said =
            json!({ "code": 0, "data": { "available_balance": 49.5, "voucher_balance": 46.5, "cash_balance": 3.0 } });
        assert_eq!(of_moonshot(&said).unwrap().1, [Money { amount: 49.5, currency: "USD".into(), left: true }]);
    }

    #[test]
    fn a_key_goes_in_the_head_to_its_maker_and_nowhere_on() {
        assert_eq!(Whose::DeepSeek.address(), "https://api.deepseek.com/user/balance");
        assert_eq!(Whose::Moonshot.address(), "https://api.moonshot.ai/v1/users/me/balance");
        tauri::async_runtime::block_on(async {
            let server = Server::new(vec![
                says(200, json!({ "ok": 1 })),
                says(401, json!({ "error": { "message": "sk-0123 is wrong" } })),
                says(302, json!({})),
                says(500, json!({})),
            ])
            .await;
            let at = format!("{}/user/balance", server.at);
            assert_eq!(at_an_address(&at, "sk-0123").await, Ok(json!({ "ok": 1 })));
            for why in ["wrongKey", "away", "away"] {
                assert_eq!(at_an_address(&at, "sk-0123").await, Err(why));
            }
            let asked = server.asked();
            assert_eq!(asked.len(), 4, "nobody is led on to another");
            assert!(asked.iter().all(|one| one.line() == "GET /user/balance" && !one.line().contains("sk-")));
        });
    }

    #[test]
    fn nobody_is_asked_who_is_not_due() {
        let now = Instant::now();
        let on = [Whose::Kimi, Whose::Grok, Whose::DeepSeek];
        let none = HashMap::new();
        assert_eq!(due(&on, "Kimi", &none, now), [Whose::Kimi, Whose::DeepSeek], "Grok's plan is used by Grok alone");
        assert_eq!(due(&on, "", &none, now), [Whose::DeepSeek]);
        assert!(due(&[], "Kimi", &none, now).is_empty(), "nobody has switched one on");
        let just = HashMap::from([(Whose::DeepSeek, now)]);
        assert!(due(&on, "", &just, now + EVERY / 2).is_empty());
        assert_eq!(due(&on, "", &just, now + EVERY), [Whose::DeepSeek]);
        let words = |all: &[&str]| known_of(&all.iter().map(|word| word.to_string()).collect::<Vec<_>>());
        assert_eq!(words(&["grok", "evil.example", "kimi", "grok"]), ["kimi", "grok"]);
        for who in EVERYBODY {
            assert_eq!(serde_json::to_value(who).unwrap(), who.name());
        }
    }

    #[test]
    fn a_purse_has_a_key_of_its_own() {
        assert!(keys::typed("short").is_err());
        let key = keys::typed(" sk-0000-1111-2222 \n").unwrap();
        keys::keep_purse(keys::Purse::DeepSeek, &key).unwrap();
        assert_eq!(keys::of_purse(keys::Purse::DeepSeek), Ok(Some("sk-0000-1111-2222".into())));
        assert_eq!(keys::of_purse(keys::Purse::Moonshot), Ok(None));
        keys::forget_purse(keys::Purse::DeepSeek);
        assert_eq!(keys::of_purse(keys::Purse::DeepSeek), Ok(None));
    }
}
