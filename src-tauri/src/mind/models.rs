//! The models to choose from, as their maker lists them for the user's key, made short; and the one that answers
//! as long as the user has chosen none.
//!
//! Models come and go every few months, so none is named here. What stands here is which *kind* suits small
//! questions (`suits`): of that kind the newest in the maker's list is taken, whatever its number is by then.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::Value;

use super::makers::{Maker, Trouble};
use super::{in_the_cloud, Who};

/// A model, as its maker lists it.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Model {
    /// What it is called there.
    pub id: String,
    /// What people call it.
    pub name: String,
    /// What kind it is, whatever its number: "gpt-luna", "sonnet".
    #[serde(skip)]
    pub kind: String,
    /// Of this a page wants to know only whether there is anything to choose.
    #[serde(rename = "thinks", serialize_with = "thinks", skip_serializing_if = "not_said")]
    pub can: Can,
}

/// Whether it can be told how hard to think.
fn thinks<S: serde::Serializer>(can: &Can, to: S) -> Result<S::Ok, S::Error> {
    to.serialize_bool(can.efforts.as_ref().is_none_or(|efforts| !efforts.is_empty()))
}

fn not_said(can: &Can) -> bool {
    can.efforts.is_none()
}

/// What a model can be told and given, as far as its maker's list says so. None: it doesn't say.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Can {
    /// How hard it can be told to think.
    pub efforts: Option<Vec<String>>,
    /// Anthropic's: it thinks as much as a question takes, once it is told that it may.
    pub adapts: bool,
    pub searches: Option<bool>,
    pub sees: Option<bool>,
    pub reads: Option<bool>,
    /// The longest answer it gives, in tokens.
    pub most: Option<u64>,
}

impl Model {
    pub fn new(id: &str, name: &str) -> Self {
        Model { id: id.into(), name: name.into(), ..Model::default() }
    }
}

/// How hard to think, in the words the model knows; nothing when it knows none of them.
pub fn effort(known: Option<&[String]>, thought: &str) -> Option<&'static str> {
    let wanted: &[&'static str] = match thought {
        "quick" => &["low", "minimal", "none", "false"],
        "thorough" => &["high", "medium", "true"],
        _ => &["medium", "low"],
    };
    match known {
        None => wanted.first().copied(),
        Some(known) => wanted.iter().copied().find(|word| known.iter().any(|one| one == word)),
    }
}

/// What a page needs to let the user choose one.
#[derive(Clone, Debug, Default, Serialize)]
pub struct Choice {
    pub models: Vec<Model>,
    /// The one that answers as long as the user has chosen none; "" when there is none that suits.
    pub first: String,
}

impl Choice {
    pub fn new(who: Who, models: Vec<Model>) -> Self {
        Choice { first: first(who, &models).map(|m| m.id.clone()).unwrap_or_default(), models }
    }
}

// ── Reading a list ───────────────────────────────────────────────────────────

/// So many of them are more than anybody reads; the others can be typed.
const MOST: usize = 60;

/// A model whose name has one of these words does something else than answer.
const OTHER_WORK: [&str; 26] = [
    "audio",
    "banana",
    "computer",
    "cyber",
    "dall",
    "guard",
    "image",
    "imagen",
    "live",
    "lyria",
    "moderation",
    "ocr",
    "omni",
    "realtime",
    "rerank",
    "reranker",
    "robotics",
    "safeguard",
    "sora",
    "speech",
    "transcribe",
    "translate",
    "tts",
    "veo",
    "video",
    "whisper",
];

fn words(id: &str) -> impl Iterator<Item = String> + '_ {
    id.split(|c: char| !c.is_alphanumeric()).filter(|word| !word.is_empty()).map(str::to_lowercase)
}

fn answers(id: &str) -> bool {
    !words(id).any(|word| OTHER_WORK.contains(&word.as_str()) || word.starts_with("embed"))
}

/// Its kind and its number: "gpt-6.2-sol" is a "gpt-sol", and 6.2. Nothing for one that has no number, or whose
/// name says from which day it is: those stay as they are while the others move on.
fn kind_and_number(id: &str) -> Option<(String, Vec<u32>)> {
    let (mut kind, mut number) = (Vec::new(), Vec::new());
    for part in id.split('-') {
        let digits = part.bytes().all(|b| b.is_ascii_digit() || b == b'.');
        if digits && part.split('.').any(|n| n.len() > 2) || part == "latest" {
            return None;
        } else if digits && number.is_empty() {
            number = part.split('.').filter_map(|n| n.parse().ok()).collect();
        } else if !digits && part != "preview" {
            kind.push(part);
        }
    }
    (!number.is_empty()).then(|| (kind.join("-"), number))
}

/// "gpt-6.2-sol" as people write it: "GPT-6.2 Sol".
fn titled(id: &str) -> String {
    let rest = id.strip_prefix("gpt-").unwrap_or(id).split('-').map(|word| {
        let mut letters = word.chars();
        letters.next().map_or_else(String::new, |first| first.to_uppercase().collect::<String>() + letters.as_str())
    });
    let rest = rest.collect::<Vec<_>>().join(" ");
    if id.starts_with("gpt-") {
        format!("GPT-{rest}")
    } else {
        rest
    }
}

/// One of a list, if it is one that answers and stays for a while.
fn model(who: Who, it: &Value) -> Option<Model> {
    let text = |name: &str| it[name].as_str().map(str::trim).filter(|s| !s.is_empty() && s.len() <= 200);
    let id = text("id").or_else(|| text("name")).map(|id| id.strip_prefix("models/").unwrap_or(id))?;
    let ends = ["shutdown_date", "expiration_date"].iter().any(|name| it[*name].is_string());
    let is_old = text("lifecycle").is_some_and(|stage| stage != "active");
    if !answers(id) || ends || is_old || id.chars().any(char::is_control) {
        return None;
    }
    let mut model = Model::new(id, id);
    match who {
        Who::OpenAi | Who::Gemini => {
            let own = if who == Who::OpenAi { "gpt-" } else { "gemini-" };
            model.kind = kind_and_number(id).filter(|_| id.starts_with(own))?.0;
            model.name = text("displayName").map_or_else(|| titled(id), str::to_string);
            model.can.most = it["outputTokenLimit"].as_u64();
        }
        Who::Anthropic => {
            let line = |word: &String| !word.bytes().all(|b| b.is_ascii_digit()) && word != "claude";
            model.kind = text("line").map(str::to_string).or_else(|| words(id).find(line)).unwrap_or_default();
            model.name = text("display_name").unwrap_or(id).into();
            model.can = can(&it["capabilities"]);
            model.can.most = it["max_tokens"].as_u64().filter(|most| *most > 0);
        }
        Who::OpenRouter => {
            model.name = text("name").unwrap_or(id).into();
            let has = |list: &Value, word: &str| list.as_array().map(|all| all.iter().any(|one| one == word));
            model.can.sees = has(&it["architecture"]["input_modalities"], "image");
            if has(&it["supported_parameters"], "reasoning") == Some(false) {
                model.can.efforts = Some(Vec::new());
            }
        }
        Who::Ollama => note_where(id, it),
        _ => {}
    }
    Some(model)
}

/// What Anthropic says a model can.
fn can(said: &Value) -> Can {
    let is = |at: &str| said.pointer(at).and_then(|it| it["supported"].as_bool());
    let efforts = said["effort"].as_object().map(|all| {
        let known = all.iter().filter(|(_, it)| it["supported"] == true);
        known.map(|(name, _)| name.clone()).collect()
    });
    Can {
        efforts,
        adapts: is("/thinking/types/adaptive") == Some(true),
        searches: is("/server_tools/web_search"),
        sees: is("/image_input"),
        reads: is("/pdf_input"),
        most: None,
    }
}

/// A maker's list made short: of each kind the newest, the newest first.
pub fn listed(who: Who, said: &Value) -> Vec<Model> {
    let all = said["data"].as_array().or(said["models"].as_array()).into_iter().flatten();
    let mut all: Vec<Model> = all.filter_map(|it| model(who, it)).collect();
    match who {
        Who::OpenAi | Who::Gemini => {
            let number = |m: &Model| kind_and_number(&m.id).map(|(_, number)| number).unwrap_or_default();
            all.sort_by_key(|m| std::cmp::Reverse(number(m)));
            one_of_each_kind(all)
        }
        // It lists the newest first by itself.
        Who::Anthropic => one_of_each_kind(all),
        Who::OpenRouter => {
            // Its own choice for each question: that one is always right, and never old.
            const ANY: &str = "openrouter/auto";
            all.retain(|m| m.id != ANY);
            all.insert(0, Model::new(ANY, "Auto"));
            all
        }
        _ => {
            all.truncate(MOST);
            all
        }
    }
}

fn one_of_each_kind(all: Vec<Model>) -> Vec<Model> {
    let mut short: Vec<Model> = Vec::new();
    for model in all {
        if !short.iter().any(|known| known.kind == model.kind) {
            short.push(model);
        }
    }
    short
}

/// The models that Ollama hands on to somebody else, as far as it has said so since Nobi was started.
static ELSEWHERE: Mutex<Vec<String>> = Mutex::new(Vec::new());

/// `said`: what Ollama tells of this model.
pub fn note_where(model: &str, said: &Value) {
    let mut all = ELSEWHERE.lock().unwrap_or_else(PoisonError::into_inner);
    all.retain(|known| known != model);
    if said["remote_host"].as_str().is_some_and(|host| !host.is_empty()) {
        all.push(model.into());
    }
}

pub fn runs_elsewhere(model: &str) -> bool {
    ELSEWHERE.lock().unwrap_or_else(PoisonError::into_inner).iter().any(|known| known == model)
}

// ── The one that answers ─────────────────────────────────────────────────────

/// The kinds that suit small questions, good and quick and not dear, the best first.
fn suits(who: Who) -> &'static [&'static str] {
    match who {
        Who::OpenAi => &["gpt-sol", "gpt"],
        Who::Anthropic => &["sonnet"],
        Who::Gemini => &["gemini-flash"],
        _ => &[],
    }
}

/// Made for the hardest work, at many times the price: none of these is taken unasked.
const DEAR: [&str; 8] = ["argon", "astra", "fable", "max", "mythos", "opus", "pro", "ultra"];

/// Whether a model that the user has chosen can be asked. All that a ChatGPT account has stands in its list. The
/// other makers' lists are made short here: one that isn't in them is asked all the same, and its maker says so if
/// there is no such model.
pub fn is_had(who: Who, id: &str, all: &[Model]) -> bool {
    who != Who::ChatGpt || all.iter().any(|m| m.id == id)
}

/// The one that answers as long as the user has chosen none.
pub fn first(who: Who, all: &[Model]) -> Option<&Model> {
    let suiting = suits(who).iter().find_map(|kind| all.iter().find(|m| m.kind == *kind));
    // Whatever the makers call their kinds by then: the newest that isn't one of the dear ones.
    let modest = || all.iter().find(|m| !words(&m.id).any(|word| DEAR.contains(&word.as_str())));
    match who {
        // One that runs somewhere else isn't what somebody means who chose Ollama.
        Who::Ollama => all.iter().find(|m| !in_the_cloud(&m.id)),
        Who::OpenRouter | Who::Own | Who::ChatGpt => all.first(),
        _ => suiting.or_else(modest).or(all.first()),
    }
}

/// What was listed within the last hour, by the address that was asked, or by whose it is.
static KEPT: Mutex<Vec<(String, Instant, Vec<Model>)>> = Mutex::new(Vec::new());
const FRESH: Duration = Duration::from_secs(3600);

fn kept() -> std::sync::MutexGuard<'static, Vec<(String, Instant, Vec<Model>)>> {
    KEPT.lock().unwrap_or_else(PoisonError::into_inner)
}

pub fn known(at: &str) -> Option<Vec<Model>> {
    kept().iter().find(|(of, when, _)| of == at && when.elapsed() < FRESH).map(|(.., all)| all.clone())
}

pub fn remember(at: &str, all: &[Model]) {
    forget(at);
    kept().push((at.into(), Instant::now(), all.to_vec()));
}

/// The key or the account is another one, or a model that stood in the list is gone.
pub fn forget(at: &str) {
    kept().retain(|(of, ..)| of != at);
}

pub async fn list(maker: &Maker) -> Result<Vec<Model>, Trouble> {
    if let Some(all) = known(&maker.at) {
        return Ok(all);
    }
    let path = match maker.who {
        Who::Anthropic => "/models?limit=100",
        Who::Gemini => "/models?pageSize=1000",
        Who::OpenRouter => "/models?sort=most-popular&limit=40&endpoints=/api/v1/responses",
        Who::Ollama => "/tags",
        _ => "/models",
    };
    let said = maker.ask(path, None).await?;
    if !["data", "models"].iter().any(|name| said[*name].is_array()) {
        return Err(Trouble::Nowhere);
    }
    let all = listed(maker.who, &said);
    // On this computer it takes no time to ask, and a model may have come there a minute ago.
    if !maker.is_here() && !all.is_empty() {
        remember(&maker.at, &all);
    }
    Ok(all)
}

/// The model the user has chosen, or the first that suits.
pub async fn chosen(maker: &Maker, id: &str) -> Result<Model, Trouble> {
    // Two of them say in their list what a model can be told and given: worth a look before one is asked.
    if !id.is_empty() && !matches!(maker.who, Who::Anthropic | Who::OpenRouter) {
        return Ok(Model::new(id, id));
    }
    match list(maker).await {
        Ok(all) if id.is_empty() => first(maker.who, &all).cloned().ok_or(Trouble::NoModel(String::new())),
        Ok(all) => Ok(all.into_iter().find(|m| m.id == id).unwrap_or_else(|| Model::new(id, id))),
        // A key may be good for questions alone, and not for the list; and a small server may have none.
        Err(Trouble::NotAllowed(_) | Trouble::Nowhere) if id.is_empty() => Err(Trouble::NoModel(String::new())),
        Err(trouble) if id.is_empty() => Err(trouble),
        Err(_) => Ok(Model::new(id, id)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn ids(all: &[Model]) -> Vec<&str> {
        all.iter().map(|m| m.id.as_str()).collect()
    }

    fn openai(all: &[&str]) -> Vec<Model> {
        let data: Vec<Value> =
            all.iter().map(|id| json!({"id": id, "object": "model", "shutdown_date": null})).collect();
        listed(Who::OpenAi, &json!({"object": "list", "data": data}))
    }

    #[test]
    fn openai_s_long_list_becomes_the_newest_of_each_kind() {
        let all = openai(&[
            "gpt-5.4-mini",
            "gpt-5.4-mini-2026-03-17",
            "text-embedding-3-small",
            "gpt-6-luna",
            "gpt-5.6-luna",
            "gpt-6.2-sol",
            "gpt-6-sol",
            "gpt-6.3-astra",
            "gpt-6.2-astra",
            "gpt-6.2-cyber",
            "gpt-image-2.6-sunburst",
            "gpt-live-1.2",
            "gpt-realtime-2.1",
            "gpt-4o-mini-transcribe",
            "chat-latest",
            "gpt-5.5",
            "gpt-5.5-pro",
            "omni-moderation-latest",
            "ft:gpt-5.4-mini:me::abc",
            "gpt-oss-120b",
        ]);
        assert_eq!(ids(&all), ["gpt-6.3-astra", "gpt-6.2-sol", "gpt-6-luna", "gpt-5.5", "gpt-5.5-pro", "gpt-5.4-mini"]);
        assert_eq!(all[1].name, "GPT-6.2 Sol");
        assert_eq!(all[3].name, "GPT-5.5");
        assert_eq!(first(Who::OpenAi, &all).unwrap().id, "gpt-6.2-sol");
    }

    /// The names of half a year from now are not known here, and need not be.
    #[test]
    fn the_first_is_found_whatever_the_models_are_called_by_then() {
        let sol = openai(&["gpt-7-astra", "gpt-7.1-sol", "gpt-6.2-sol", "gpt-10-sol", "gpt-7-luna"]);
        assert_eq!(first(Who::OpenAi, &sol).unwrap().id, "gpt-10-sol", "ten comes after seven");
        let plain = openai(&["gpt-8-pro", "gpt-8", "gpt-8-mini"]);
        assert_eq!(first(Who::OpenAi, &plain).unwrap().id, "gpt-8");
        let other = openai(&["gpt-9-astra", "gpt-9-pro", "gpt-9-breeze"]);
        assert_eq!(first(Who::OpenAi, &other).unwrap().id, "gpt-9-breeze", "none of the dear ones unasked");
        assert_eq!(first(Who::OpenAi, &openai(&["gpt-9-astra"])).unwrap().id, "gpt-9-astra", "but better than none");
        assert_eq!(first(Who::OpenAi, &[]), None);
    }

    /// `ollama cp gpt-oss:120b-cloud mine`: nothing in its name says that it runs somewhere else.
    #[test]
    fn a_model_that_ollama_hands_on_is_not_taken_for_one_that_stays_here() {
        let list = json!({"models": [{"name": "copied-out:latest", "remote_host": "https://ollama.com:443"}, {"name": "copied-in:latest"}]});
        let all = listed(Who::Ollama, &list);
        assert_eq!(ids(&all), ["copied-out:latest", "copied-in:latest"]);
        assert_eq!(first(Who::Ollama, &all).unwrap().id, "copied-in:latest", "nor taken unasked");
        assert!(in_the_cloud("copied-out:latest") && !in_the_cloud("copied-in:latest"));
        note_where("copied-out:latest", &json!({"details": {}}));
        assert!(!in_the_cloud("copied-out:latest"), "another one by that name since");
    }

    #[test]
    fn a_model_whose_end_is_announced_is_not_offered() {
        let list = json!({"data": [
            {"id": "gpt-7-sol", "shutdown_date": "2027-03-01"},
            {"id": "gpt-6.2-sol", "shutdown_date": null},
        ]});
        assert_eq!(ids(&listed(Who::OpenAi, &list)), ["gpt-6.2-sol"]);
    }

    #[test]
    fn anthropic_says_what_each_model_can() {
        let yes = json!({"supported": true});
        let list = json!({"data": [
            {"type": "model", "id": "claude-opus-5-6", "display_name": "Claude Opus 5.6", "line": "opus", "lifecycle": "active",
             "max_tokens": 128_000, "capabilities": {
                "effort": {"supported": true, "low": yes, "medium": yes, "high": yes, "xhigh": {"supported": false}},
                "thinking": {"supported": true, "types": {"adaptive": yes, "enabled": {"supported": false}}},
                "image_input": yes, "pdf_input": yes, "server_tools": {"supported": true, "web_search": yes}}},
            {"id": "claude-sonnet-5-6", "display_name": "Claude Sonnet 5.6", "line": "sonnet", "lifecycle": "active"},
            {"id": "claude-sonnet-5-5", "display_name": "Claude Sonnet 5.5", "line": "sonnet", "lifecycle": "active"},
            {"id": "claude-haiku-4-5-20251001", "display_name": "Claude Haiku 4.5", "lifecycle": "active", "max_tokens": 0},
            {"id": "claude-opus-4-5", "display_name": "Claude Opus 4.5", "line": "opus", "lifecycle": "deprecated"},
        ], "has_more": false});
        let all = listed(Who::Anthropic, &list);
        assert_eq!(ids(&all), ["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-4-5-20251001"]);
        assert_eq!(first(Who::Anthropic, &all).unwrap().id, "claude-sonnet-5-6");
        let can = &all[0].can;
        let mut efforts = can.efforts.clone().unwrap();
        efforts.sort();
        assert_eq!(efforts, ["high", "low", "medium"]);
        assert_eq!((can.adapts, can.searches, can.sees, can.reads), (true, Some(true), Some(true), Some(true)));
        assert_eq!((can.most, all[2].can.most), (Some(128_000), None));
        assert_eq!((all[2].kind.as_str(), &all[2].can.efforts), ("haiku", &None), "an older answer says less");
    }

    #[test]
    fn google_s_names_have_a_folder_and_a_kind() {
        let one = |id: &str, name: &str| json!({"name": format!("models/{id}"), "displayName": name, "outputTokenLimit": 65_536});
        let list = json!({"models": [
            one("gemini-2.5-flash", "Gemini 2.5 Flash"),
            one("gemini-3.8-flash", "Gemini 3.8 Flash"),
            one("gemini-3.8-flash-tts", "Gemini 3.8 Flash TTS"),
            one("gemini-flash-latest", "Gemini Flash Latest"),
            one("gemini-2.0-flash-001", "Gemini 2.0 Flash 001"),
            one("gemini-4-argon", "Gemini 4 Argon"),
            one("gemini-3.1-pro-preview", "Gemini 3.1 Pro Preview"),
            one("gemini-2.5-pro", "Gemini 2.5 Pro"),
            one("gemini-3.5-flash-lite", "Gemini 3.5 Flash-Lite"),
            one("gemini-embedding-2", "Gemini Embedding 2"),
            one("gemma-4-27b-it", "Gemma 4 27B"),
            one("gemini-robotics-er-2-preview", "Gemini Robotics ER 2"),
        ]});
        let all = listed(Who::Gemini, &list);
        assert_eq!(
            ids(&all),
            ["gemini-4-argon", "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-pro-preview"]
        );
        assert_eq!(all[1].name, "Gemini 3.8 Flash");
        assert_eq!(first(Who::Gemini, &all).unwrap().id, "gemini-3.8-flash");
    }

    #[test]
    fn openrouter_chooses_by_itself_unless_the_user_does() {
        let list = json!({"data": [
            {"id": "anthropic/claude-sonnet-5.5", "name": "Anthropic: Claude Sonnet 5.5", "expiration_date": null,
             "architecture": {"input_modalities": ["text", "image"]}, "supported_parameters": ["reasoning", "tools"]},
            {"id": "openrouter/auto", "name": "Auto Router"},
            {"id": "old/one", "name": "Old", "expiration_date": "2027-01-01"},
            {"id": "small/plain", "name": "Plain", "architecture": {"input_modalities": ["text"]}, "supported_parameters": ["stop"]},
        ]});
        let all = listed(Who::OpenRouter, &list);
        assert_eq!(ids(&all), ["openrouter/auto", "anthropic/claude-sonnet-5.5", "small/plain"]);
        assert_eq!((all[1].can.sees, &all[1].can.efforts), (Some(true), &None));
        assert_eq!((all[2].can.sees, &all[2].can.efforts), (Some(false), &Some(Vec::new())));
        assert_eq!(first(Who::OpenRouter, &all).unwrap().id, "openrouter/auto");
    }

    #[test]
    fn how_much_thought_is_said_in_the_words_the_model_knows() {
        let known = |all: &[&str], thought| {
            let all: Vec<String> = all.iter().map(|word| word.to_string()).collect();
            effort(Some(&all), thought)
        };
        let all = |of: &[&str]| ["quick", "balanced", "thorough"].map(|thought| known(of, thought).unwrap_or("-"));
        assert_eq!(all(&["none", "low", "medium", "high", "xhigh"]), ["low", "medium", "high"]);
        assert_eq!(all(&["low", "medium"]), ["low", "medium", "medium"]);
        // One of Ollama's that thinks or doesn't: only a clear wish is told.
        assert_eq!(all(&["true", "false"]), ["false", "-", "true"]);
        assert_eq!(all(&[]), ["-", "-", "-"], "one that doesn't think");
        assert_eq!(effort(None, "quick"), Some("low"), "its list doesn't say: it is told, and may turn it down");
    }

    #[test]
    fn a_server_s_own_order_stays_without_what_does_other_work() {
        let list = json!({"object": "list", "data": [
            {"id": "text-embedding-nomic-embed-text-v1.5"}, {"id": "qwen/qwen3.8-27b"}, {"id": "whisper-large-v3"},
            {"id": "openai/gpt-oss-20b"}, {"id": "llama-3.2-vision"}, {"id": ""}, {"nameless": true},
        ]});
        let all = listed(Who::Own, &list);
        assert_eq!(ids(&all), ["qwen/qwen3.8-27b", "openai/gpt-oss-20b", "llama-3.2-vision"]);
        assert_eq!(first(Who::Own, &all).unwrap().id, "qwen/qwen3.8-27b");
        assert!(listed(Who::Own, &json!({"error": "no"})).is_empty());
        let long: Vec<Value> = (0..500).map(|n| json!({"id": format!("m{n}")})).collect();
        assert_eq!(listed(Who::Own, &json!({"data": long})).len(), MOST);
    }

    /// Of a model the page hears its name, and whether there is anything to choose about its thinking.
    #[test]
    fn a_page_is_told_what_cannot_be_told_how_hard_to_think() {
        let says = |efforts: Option<&[&str]>| {
            let mut model = Model::new("m", "M");
            model.can.efforts = efforts.map(|all| all.iter().map(|word| word.to_string()).collect());
            serde_json::to_value(&model).unwrap()
        };
        assert_eq!(says(None), json!({"id": "m", "name": "M"}));
        assert_eq!(says(Some(&[])), json!({"id": "m", "name": "M", "thinks": false}));
        assert_eq!(says(Some(&["low", "high"])), json!({"id": "m", "name": "M", "thinks": true}));
    }

    #[test]
    fn ollama_s_first_is_one_on_this_computer() {
        let list = json!({"models": [
            {"name": "gpt-oss:120b-cloud", "remote_host": "https://ollama.com"}, {"name": "nomic-embed-text:latest"},
            {"name": "gemma4:latest", "size": 1}, {"name": "llama3.2:3b"},
        ]});
        let all = listed(Who::Ollama, &list);
        assert_eq!(ids(&all), ["gpt-oss:120b-cloud", "gemma4:latest", "llama3.2:3b"]);
        assert_eq!(first(Who::Ollama, &all).unwrap().id, "gemma4:latest");
        assert_eq!(first(Who::Ollama, &all[..1]), None, "nothing leaves the computer unasked");
    }
}
