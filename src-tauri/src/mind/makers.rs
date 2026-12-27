//! Those who answer with a key of the user's own: OpenAI, Anthropic, Google and OpenRouter, or any server that
//! speaks the OpenAI way, at an address the user gave; and Ollama on this computer, which wants no key.
//!
//! Each is asked as its maker describes it (read again in December 2026):
//! - OpenAI and OpenRouter by the Responses API (`responses.rs`);
//! - Anthropic by the Messages API, version 2026-10-21;
//! - Google by the Interactions API, version v1: what was there before it is kept, and called a legacy;
//! - any other server by Chat Completions, which all of them know;
//! - Ollama by its own `/api/chat`, which alone tells what a model can and takes as long a text as is given.
//!
//! Nobody is asked to keep anything. What a model turns down beside the question (how hard to think, the search
//! of the web) it is asked without.
//!
//! A key stands in the head of a request and nowhere else. What goes wrong is told by the maker's own word for
//! it, never by a sentence of the maker's or of the network's: that may repeat an address, a key or a question.

use std::sync::atomic::AtomicBool;
use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use reqwest::header::HeaderValue;
use reqwest::Method;
use serde_json::{json, Value};

use super::heard::{self, unless_stopped, Ear, Ended, Heard, Said, Source, AT_HOME, SILENCE};
use super::models::{self, Model};
use super::{keys, places, responses, Question, Sorry, Who, MOST_SAID};
use crate::i18n::{pick, say};
use crate::log;
use crate::settings::Settings;

/// How long a list, or anything else that is no answer, may take.
const SHORTLY: Duration = Duration::from_secs(20);

/// A developer's build can be pointed at a stand-in for all of them (`NOBI_MAKERS=http://127.0.0.1:…`, each below
/// its own name: `…/openai/responses`); a build that people get can't, or whoever sets a variable gets the keys.
pub fn stand_in() -> Option<String> {
    if !cfg!(debug_assertions) {
        return None;
    }
    std::env::var("NOBI_MAKERS").ok().filter(|at| at.starts_with("http://127.0.0.1:"))
}

/// Where each of them is; "" for a server of the user's own as long as there is none.
pub fn address(s: &Settings, who: Who) -> String {
    if let Some(at) = stand_in().filter(|_| who != Who::Own) {
        return format!("{at}/{}", who.name());
    }
    match who {
        Who::OpenAi => "https://api.openai.com/v1".into(),
        Who::Anthropic => "https://api.anthropic.com/v1".into(),
        Who::Gemini => "https://generativelanguage.googleapis.com/v1".into(),
        Who::OpenRouter => "https://openrouter.ai/api/v1".into(),
        Who::Ollama => "http://127.0.0.1:11434/api".into(),
        _ => s.mind_address.clone(),
    }
}

/// Where people get what one of them needs: a key, or the program. None: there is nothing to get.
pub fn page(who: Who) -> Option<&'static str> {
    Some(match who {
        Who::Claude => "https://code.claude.com/docs/en/setup",
        Who::Codex => "https://developers.openai.com/codex/cli/",
        Who::OpenAi => "https://platform.openai.com/api-keys",
        Who::Anthropic => "https://platform.claude.com/keys/api-keys",
        Who::Gemini => "https://aistudio.google.com/apikey",
        Who::OpenRouter => "https://openrouter.ai/keys",
        Who::Ollama => "https://ollama.com/download",
        Who::ChatGpt | Who::Own => return None,
    })
}

/// Whether a program on this computer answers calls at `address`. Nothing is asked of it.
pub fn listens(address: &str) -> bool {
    use std::net::{TcpStream, ToSocketAddrs};
    // A port of this computer is open or it isn't. Windows takes two seconds to say the latter.
    const SOON: Duration = Duration::from_millis(250);
    let url = reqwest::Url::parse(address).ok();
    let at = url.as_ref().and_then(|url| Some((url.host_str()?, url.port_or_known_default()?)));
    let places = at.and_then(|at| at.to_socket_addrs().ok()).into_iter().flatten();
    places.into_iter().any(|place| place.ip().is_loopback() && TcpStream::connect_timeout(&place, SOON).is_ok())
}

/// How long somebody may say nothing.
fn patience(here: bool) -> Duration {
    if here {
        AT_HOME
    } else {
        SILENCE
    }
}

/// Whether an address is on this computer.
pub fn is_here(at: &str) -> bool {
    let url = reqwest::Url::parse(at).ok();
    let host = url.as_ref().and_then(|url| url.host_str()).unwrap_or_default();
    match host.trim_matches(|c| c == '[' || c == ']').parse::<std::net::IpAddr>() {
        Ok(ip) => ip.is_loopback() || ip.is_unspecified(),
        Err(_) => host == "localhost" || host.ends_with(".localhost"),
    }
}

/// What a server is called: by its name where it has one that people know, else by where it is.
pub fn server_name(at: &str) -> String {
    const KNOWN: [(&str, &str); 4] = [
        ("api.groq.com", "Groq"),
        ("api.mistral.ai", "Mistral"),
        ("api.deepseek.com", "DeepSeek"),
        ("api.x.ai", "xAI"),
    ];
    let Ok(url) = reqwest::Url::parse(at) else { return String::new() };
    let host = url.host_str().unwrap_or_default();
    match (KNOWN.iter().find(|(known, _)| *known == host), url.port()) {
        (Some((_, name)), _) => (*name).into(),
        (_, Some(port)) => format!("{host}:{port}"),
        _ => host.into(),
    }
}

/// What the user calls the one who answers.
pub fn name(s: &Settings, who: Who) -> String {
    match who {
        Who::Own if !s.mind_address.is_empty() => server_name(&s.mind_address),
        _ => who.called().into(),
    }
}

// ── What can go wrong ────────────────────────────────────────────────────────

/// Why there is no answer.
#[derive(Clone, Debug, PartialEq)]
pub enum Trouble {
    /// The user has stopped it. Nothing to say.
    Stopped,
    /// Nobody is there.
    Away,
    /// Somebody is, and says nothing.
    Slow,
    /// Somebody is there, but no AI that speaks the OpenAI way.
    Nowhere,
    /// There is no key for it.
    NoKey,
    /// The system's credential store doesn't open.
    Locked,
    /// It doesn't know the key, or no longer.
    WrongKey,
    /// It knows the key, and that isn't good for this.
    NotAllowed(String),
    /// No credit, or a limit that doesn't pass by itself.
    NoCredit,
    Busy,
    /// The same, and it says for how many seconds.
    BusyFor(u64),
    /// It has no model of that name; without one, the user has to choose.
    NoModel(String),
    /// The model can't look at what goes along.
    Blind(String),
    TooLong,
    /// It won't answer that; its own words for it, if it has any.
    Refused(String),
    /// The answer ended before its end.
    Cut,
    /// It ended, and there was nothing in it.
    Nothing,
    /// What the maker calls it, or "".
    Other(String),
}

impl Trouble {
    /// `name`: whoever was asked; `here`: on this computer.
    pub fn words(&self, name: &str, here: bool) -> String {
        match self {
            Trouble::Stopped => String::new(),
            Trouble::Away if here => {
                say!("{name} doesn't answer. Is it running?", "{name} yanıt vermiyor. Çalışıyor mu?", name = name)
            }
            Trouble::Away => {
                say!(
                    "Couldn't reach {name}. Are you online?",
                    "{name} yanıt vermiyor. İnternete bağlı mısın?",
                    name = name
                )
            }
            Trouble::Slow => heard::too_slow(patience(here)).into(),
            Trouble::Nowhere => pick("No AI answers at this address.", "Bu adreste bir yapay zekâ yok.").into(),
            Trouble::NoKey => say!("{name} needs a key.", "{name} için bir anahtar gerekiyor.", name = name),
            Trouble::Locked => pick(
                "Couldn't read the key from the system credential store.",
                "Anahtar işletim sisteminin parola kasasından okunamadı.",
            )
            .into(),
            Trouble::WrongKey => {
                say!("{name} doesn't accept the key.", "{name} anahtarı kabul etmiyor.", name = name)
            }
            Trouble::NotAllowed(code) => say!(
                "{name} doesn't allow that with this key ({code}).",
                "{name} bu anahtarla buna izin vermiyor ({code}).",
                name = name,
                code = code
            ),
            Trouble::NoCredit => say!(
                "Your {name} account has no credit left, or has reached a limit.",
                "{name} hesabında kredi kalmamış ya da bir sınıra ulaşılmış.",
                name = name
            ),
            Trouble::Busy => say!(
                "{name} is busy right now. Try again in a moment.",
                "{name} şu anda yoğun. Biraz sonra yeniden dene.",
                name = name
            ),
            Trouble::BusyFor(seconds) if *seconds < 100 => say!(
                "{name} is busy right now. Try again in {n} seconds.",
                "{name} şu anda yoğun. {n} saniye sonra yeniden dene.",
                name = name,
                n = seconds
            ),
            Trouble::BusyFor(seconds) => say!(
                "{name} is busy right now. Try again in {n} minutes.",
                "{name} şu anda yoğun. {n} dakika sonra yeniden dene.",
                name = name,
                n = seconds.div_ceil(60)
            ),
            Trouble::NoModel(model) if model.is_empty() => {
                say!("Choose a model for {name}.", "{name} için bir model seç.", name = name)
            }
            Trouble::NoModel(model) => say!(
                "{name} has no model called “{model}”.",
                "{name}, “{model}” adında bir model tanımıyor.",
                name = name,
                model = model
            ),
            Trouble::Blind(model) => {
                say!("“{model}” can't look at that.", "“{model}” buna bakamıyor.", model = model)
            }
            Trouble::TooLong => pick("That is too much for this model.", "Bu, bu model için fazla uzun.").into(),
            Trouble::Refused(words) if !words.is_empty() => words.clone(),
            Trouble::Refused(_) => say!("{name} won't answer that.", "{name} buna yanıt vermiyor.", name = name),
            Trouble::Cut => {
                pick("The connection broke off in the middle of the answer.", "Yanıtın ortasında bağlantı koptu.")
                    .into()
            }
            Trouble::Nothing => say!("{name} sent an empty answer.", "{name} boş bir yanıt gönderdi.", name = name),
            Trouble::Other(code) if code.is_empty() => {
                say!("{name} couldn't answer.", "{name} yanıt veremedi.", name = name)
            }
            Trouble::Other(code) => {
                say!("{name} couldn't answer ({code}).", "{name} yanıt veremedi ({code}).", name = name, code = code)
            }
        }
    }

    /// The same for `who`, with what helps: the page where the user sees to a key, an address or a model.
    pub fn sorry(&self, s: &Settings, who: Who) -> Sorry {
        let help = match self {
            Trouble::Slow
            | Trouble::Nowhere
            | Trouble::NoKey
            | Trouble::Locked
            | Trouble::WrongKey
            | Trouble::NotAllowed(_)
            | Trouble::NoModel(_)
            | Trouble::Blind(_) => "key",
            Trouble::NoCredit | Trouble::Busy | Trouble::BusyFor(_) => "other",
            _ => "",
        };
        Sorry::new(&self.words(&name(s, who), is_here(&address(s, who))), help)
    }
}

/// The makers' own words for what went wrong, the most telling first, wherever they stand in what came back.
/// Words to look up, never a sentence.
fn codes(said: &Value) -> Vec<&str> {
    const PLACES: [&str; 17] = [
        "/error/details/error_code",
        "/error/metadata/error_type",
        "/response/error_type",
        "/error_type",
        "/error/details/0/reason",
        "/error/details/1/reason",
        "/interaction/errors/0/code",
        "/response/error/code",
        "/error/code",
        "/code",
        "/detail/code",
        "/error/type",
        "/response/error/type",
        "/error/status",
        "/type",
        "/error",
        "/detail",
    ];
    let is_word = |word: &&str| {
        (1..=64).contains(&word.len())
            && word.bytes().all(|b| b.is_ascii_alphanumeric() || b"_.-".contains(&b))
            // The name of an event, or of a thing.
            && !["error", "response.failed", "response"].contains(word)
    };
    PLACES.iter().filter_map(|at| said.pointer(at)?.as_str()).filter(is_word).collect()
}

/// Whether the sentence beside the word speaks of one of `these`. It is looked at here, and goes nowhere from here.
fn speaks_of(said: &Value, these: &[&str]) -> bool {
    let sentences =
        ["/error/message", "/response/error/message", "/message", "/error", "/detail", "/error/param", "/param"];
    let mut all = sentences.iter().filter_map(|at| said.pointer(at)?.as_str()).map(str::to_lowercase);
    all.any(|sentence| these.iter().any(|this| sentence.contains(this)))
}

/// What it comes to for the user. `status`: 0 in the middle of an answer. `model`: the one that was asked.
fn trouble(status: u16, said: &Value, codes: &[&str], model: &str) -> Trouble {
    let has = |these: &[&str]| codes.iter().any(|code| these.iter().any(|this| code.to_lowercase().contains(this)));
    let speaks = |these: &[&str]| speaks_of(said, these);
    let code = || match (codes.first(), status) {
        (Some(code), _) => code.to_string(),
        (None, 0) => String::new(),
        _ => status.to_string(),
    };
    let no_credit = [
        "credit",
        "billing",
        "payment_required",
        "insufficient_quota",
        "insufficient_balance",
        "insufficient_funds",
        "spend_limit",
        "usage_limit",
        "quota_exceeded",
    ];
    let wont = [
        "content_policy",
        "content_filter",
        "content_blocked",
        "policy_violation",
        "safety",
        "jailbreak",
        "prohibited_content",
        "blocklist",
        "recitation",
        "spii",
        "refusal",
    ];
    let long = ["context_length", "context_size", "context_window", "too_large", "too_long", "token_limit"];
    let busy = [
        "rate_limit",
        "too_many_requests",
        "slow_down",
        "overloaded",
        "unavailable",
        "server_error",
        "timeout",
        "deadline",
        "api_error",
        "exhausted",
    ];
    if status == 402 || has(&no_credit) || speaks(&["credit balance", "insufficient balance", "usage limit"]) {
        Trouble::NoCredit
    } else if status == 401
        || has(&["invalid_api_key", "api_key_invalid", "authentication", "unauthenticated", "unauthorized"])
        || status == 400 && speaks(&["api key"])
    {
        Trouble::WrongKey
    } else if has(&wont) {
        Trouble::Refused(String::new())
    } else if status == 413 || has(&long) || speaks(&["too long", "context length", "context size", "maximum context"])
    {
        Trouble::TooLong
    } else if speaks(&["no models loaded"]) {
        Trouble::NoModel(String::new())
    } else if status == 404 && speaks(&["that support"]) {
        // OpenRouter knows the model, but nobody who runs it and takes what goes along.
        Trouble::Other(code())
    } else if status == 404 || has(&["invalid_model", "not_found"]) {
        Trouble::NoModel(model.into())
    } else if status == 403 || has(&["permission"]) {
        Trouble::NotAllowed(code())
    } else if matches!(status, 408 | 429 | 500..) || has(&busy) {
        Trouble::Busy
    } else {
        Trouble::Other(code())
    }
}

/// How many seconds whoever is busy says it will be (`Retry-After`). None where it doesn't say, says it in another way,
/// or where that is so far off that nobody waits for it.
fn asks_to_wait(headers: &reqwest::header::HeaderMap) -> Option<u64> {
    let seconds: f64 = headers.get(reqwest::header::RETRY_AFTER)?.to_str().ok()?.trim().parse().ok()?;
    (seconds > 0.0 && seconds <= 3600.0).then(|| seconds.ceil() as u64)
}

impl Trouble {
    fn for_so_long(self, seconds: Option<u64>) -> Trouble {
        match (self, seconds) {
            (Trouble::Busy, Some(seconds)) => Trouble::BusyFor(seconds),
            (trouble, _) => trouble,
        }
    }
}

// ── Asking ───────────────────────────────────────────────────────────────────

/// One of them, and what it takes to ask it.
pub struct Maker {
    pub who: Who,
    /// Its address, without a "/" at the end.
    pub at: String,
    key: Option<String>,
}

/// What goes along beside a question as long as the model takes it.
#[derive(Clone, Debug, PartialEq)]
struct Extras {
    /// How hard to think, in the word its maker has for that; for some of Ollama's models yes or no.
    effort: Option<Value>,
    search: bool,
}

impl Extras {
    /// With one thing less, after a question was turned down: what the maker speaks of, or else the first that is there.
    fn less(&self, said: &Value) -> Option<Extras> {
        let of_the_search = speaks_of(said, &["web_search", "google_search", "web search", "tool"]);
        match self {
            Extras { search: true, .. } if of_the_search || self.effort.is_none() => {
                Some(Extras { search: false, ..self.clone() })
            }
            Extras { effort: Some(_), .. } => Some(Extras { effort: None, ..self.clone() }),
            _ => None,
        }
    }
}

/// Which model has turned down "effort" or "search" since Nobi was started: it isn't bothered with that again.
static TURNED_DOWN: Mutex<Vec<(String, &'static str)>> = Mutex::new(Vec::new());

fn turned_down() -> std::sync::MutexGuard<'static, Vec<(String, &'static str)>> {
    TURNED_DOWN.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Maker {
    pub fn new(who: Who, at: String, key: Option<String>) -> Self {
        Maker { who, at, key }
    }

    /// The one that the settings mean, with its key from the credential store.
    pub async fn of(s: &Settings, who: Who) -> Result<Maker, Trouble> {
        let at = address(s, who);
        if at.is_empty() {
            return Err(Trouble::Nowhere);
        }
        if who == Who::Ollama {
            return Ok(Maker::new(who, at, None));
        }
        let of = at.clone();
        // The store may ask the user, and wait: beside the threads that everything else hangs on.
        let key = tauri::async_runtime::spawn_blocking(move || keys::read(who, &of)).await;
        match key.unwrap_or(Err(Trouble::Locked)) {
            // A server of the user's own may want none.
            Ok(None) if who != Who::Own => Err(Trouble::NoKey),
            Err(trouble) if who != Who::Own || !is_here(&at) => Err(trouble),
            key => Ok(Maker::new(who, at, key.unwrap_or(None))),
        }
    }

    /// The same one, with the same key, at a longer address.
    pub fn below(&self, end: &str) -> Self {
        Maker::new(self.who, format!("{}{end}", self.at), self.key.clone())
    }

    pub fn is_here(&self) -> bool {
        is_here(&self.at)
    }

    fn request(&self, method: Method, path: &str) -> Result<reqwest::RequestBuilder, Trouble> {
        let mut client = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(15))
            // A key goes where the user gave it to, and never on from there.
            .redirect(reqwest::redirect::Policy::none());
        if self.is_here() {
            // What stays on this computer doesn't go through anybody's proxy.
            client = client.no_proxy();
        }
        let client = client.build().map_err(|_| Trouble::Other("client".into()))?;
        let request = client.request(method, format!("{}{path}", self.at));
        let Some(key) = &self.key else { return Ok(request) };
        let secret = || {
            let mut value = HeaderValue::from_str(key).map_err(|_| Trouble::WrongKey)?;
            value.set_sensitive(true);
            Ok(value)
        };
        Ok(match self.who {
            Who::Anthropic => request.header("x-api-key", secret()?).header("anthropic-version", "2026-10-21"),
            Who::Gemini => request.header("x-goog-api-key", secret()?),
            _ => request.bearer_auth(key),
        })
    }

    /// Nobody there. What the network says of it names the address: only whether it took too long is noted.
    fn away(&self, err: &reqwest::Error) -> Trouble {
        let why = if err.is_timeout() { "too slow" } else { "no connection" };
        log::line(format!("{}: {why}", self.who.name()));
        Trouble::Away
    }

    /// What a word or two of the maker's come to.
    fn trouble(&self, status: u16, said: &Value, model: &str) -> Trouble {
        // A server that sends a key back as a word of its own gets it neither into the log nor onto the screen.
        let is_the_key = |word: &str| {
            self.key.as_ref().is_some_and(|key| word.contains(key.as_str()) || word.len() >= 6 && key.contains(word))
        };
        let codes: Vec<&str> = codes(said).into_iter().filter(|word| !is_the_key(word)).collect();
        log::line(format!("{}: {status} {}", self.who.name(), codes.first().unwrap_or(&"")));
        trouble(status, said, &codes, model)
    }

    /// What it says when something else is asked than a question; `body`: what goes along.
    pub async fn ask(&self, path: &str, body: Option<Value>) -> Result<Value, Trouble> {
        let request = match body {
            Some(body) => self.request(Method::POST, path)?.json(&body),
            None => self.request(Method::GET, path)?,
        };
        let answer = request.timeout(SHORTLY).send().await.map_err(|err| self.away(&err))?;
        let status = answer.status();
        let wait = asks_to_wait(answer.headers());
        let said = answer.bytes().await.map_err(|err| self.away(&err))?;
        let said: Value = serde_json::from_slice(&said).unwrap_or(Value::Null);
        if status.is_success() && said.is_object() && said["error"].is_null() {
            return Ok(said);
        }
        let trouble = self.trouble(status.as_u16(), &said, "").for_so_long(wait);
        // A page for people, the way to one, or a word of regret, which some call a success.
        let is_nothing = status.is_success() || status.is_redirection() || matches!(status.as_u16(), 404 | 405);
        Err(if is_nothing { Trouble::Nowhere } else { trouble })
    }

    /// The model that answers, and what it can.
    async fn model(&self, chosen: &str) -> Result<Model, Trouble> {
        let mut model = models::chosen(self, chosen).await?;
        if self.who == Who::Ollama {
            // It tells that of one model at a time.
            match self.ask("/show", Some(json!({"model": model.id}))).await {
                Ok(said) => {
                    models::note_where(&model.id, &said);
                    let all = |of: &Value| -> Vec<String> {
                        let all = of.as_array().into_iter().flatten();
                        all.map(|one| one.as_str().map_or_else(|| one.to_string(), str::to_string)).collect()
                    };
                    model.can.efforts = Some(all(&said["thinking"]["values"]));
                    model.can.sees = Some(all(&said["capabilities"]).iter().any(|can| can == "vision"));
                }
                Err(Trouble::Nowhere) => return Err(Trouble::NoModel(model.id)),
                Err(Trouble::Away) => return Err(Trouble::Away),
                Err(_) => model.can.efforts = Some(Vec::new()),
            }
        }
        Ok(model)
    }

    fn extras(&self, model: &Model, thought: &str, question: &Question) -> Extras {
        let of = self.this(model);
        let takes = |what: &str| !turned_down().iter().any(|(known, no)| *known == of && *no == what);
        let word = models::effort(model.can.efforts.as_deref(), thought).filter(|_| takes("effort"));
        let search = question.web && model.can.searches != Some(false) && !matches!(self.who, Who::Own | Who::Ollama);
        Extras {
            effort: word.map(|word| word.parse::<bool>().map_or_else(|_| json!(word), |yes| json!(yes))),
            search: search && takes("search"),
        }
    }

    fn this(&self, model: &Model) -> String {
        format!("{} {}", self.at, model.id)
    }

    /// Where a question goes there, and in what shape.
    fn put(&self, model: &Model, extras: &Extras, what_you_are: &str, question: &Question) -> (&'static str, Value) {
        let question = &Question { web: extras.search, ..*question };
        let effort = extras.effort.as_ref();
        let word = effort.and_then(Value::as_str);
        match self.who {
            Who::OpenAi => {
                // Told nothing of where the user is, the search takes them to be in the United States.
                let search = json!({"type": "web_search", "user_location": {"type": "approximate"}});
                ("/responses", responses::body(&model.id, word, what_you_are, question, search))
            }
            Who::OpenRouter => {
                let most = json!({"max_results": 5, "max_total_results": 15});
                let search = json!({"type": "openrouter:web_search", "parameters": most});
                ("/responses", responses::body(&model.id, word, what_you_are, question, search))
            }
            Who::Anthropic => ("/messages", to_anthropic(model, word, what_you_are, question)),
            Who::Gemini => ("/interactions", to_google(model, word, what_you_are, question)),
            Who::Ollama => ("/chat", to_ollama(model, effort, what_you_are, question)),
            _ => ("/chat/completions", to_a_server(model, word, what_you_are, question)),
        }
    }

    fn ear(&self) -> Ear {
        let means = match self.who {
            Who::OpenAi | Who::OpenRouter => responses::means,
            Who::Anthropic => anthropic_means,
            Who::Gemini => google_means,
            Who::Ollama => ollama_means,
            _ => a_server_means,
        };
        Ear { means, patience: patience(self.is_here()), loosely: matches!(self.who, Who::Own | Who::Ollama) }
    }

    /// Asks, and tells of the answer as it comes. `chosen`: the user's model, "" for the first that suits.
    pub async fn answer(
        &self,
        chosen: &str,
        thought: &str,
        what_you_are: &str,
        question: Question<'_>,
        stopped: &AtomicBool,
        told: impl FnMut(&str, &'static str),
    ) -> Result<Said, Trouble> {
        let model = unless_stopped(stopped, self.model(chosen)).await.ok_or(Trouble::Stopped)??;
        let can = question.attached.and_then(|it| if it.is_pdf() { model.can.reads } else { model.can.sees });
        if can == Some(false) {
            return Err(Trouble::Blind(model.name));
        }
        let text = places::asked(question.text, self.who, &model.id);
        let question = Question { text: &text, ..question };
        let all = self.extras(&model, thought, &question);
        let mut extras = all.clone();
        let ear = self.ear();
        let answer = loop {
            let (path, body) = self.put(&model, &extras, what_you_are, &question);
            let ask = self.request(Method::POST, path)?.json(&body).send();
            let sent = tokio::time::timeout(ear.patience, unless_stopped(stopped, ask)).await;
            let answer = sent.map_err(|_| Trouble::Slow)?.ok_or(Trouble::Stopped)?.map_err(|err| self.away(&err))?;
            if answer.status().is_success() {
                break answer;
            }
            let status = answer.status().as_u16();
            let wait = asks_to_wait(answer.headers());
            let said = tokio::time::timeout(SHORTLY, answer.bytes()).await.ok().and_then(Result::ok);
            let said: Value = said.and_then(|said| serde_json::from_slice(&said).ok()).unwrap_or(Value::Null);
            let trouble = self.trouble(status, &said, &model.id).for_so_long(wait);
            if matches!(trouble, Trouble::NoModel(_)) {
                // What stood in the list is gone: next time it is read anew.
                models::forget(&self.at);
            }
            // "Not like that", for a reason without a name: it is something beside the question.
            if !(matches!(trouble, Trouble::Other(_)) && matches!(status, 400 | 404 | 422)) {
                return Err(trouble);
            }
            match extras.less(&said) {
                Some(less) => extras = less,
                None if question.attached.is_some() => return Err(Trouble::Blind(model.name)),
                None => return Err(trouble),
            }
        };
        if all.effort.is_some() && extras.effort.is_none() {
            turned_down().push((self.this(&model), "effort"));
        }
        if all.search && !extras.search {
            turned_down().push((self.this(&model), "search"));
        }
        let said = heard::read(answer, ear, stopped, MOST_SAID, told).await.map_err(|ended| match ended {
            Ended::Stopped => Trouble::Stopped,
            Ended::Slow => Trouble::Slow,
            Ended::Cut => Trouble::Cut,
            Ended::Empty => Trouble::Nothing,
            Ended::Refused(words) => Trouble::Refused(words),
            Ended::Failed(event) => self.trouble(0, &event, &model.id),
        });
        Ok(Said { by: model.id, ..said? })
    }
}

fn text(v: &Value) -> String {
    v.as_str().unwrap_or_default().into()
}

// ── Anthropic ────────────────────────────────────────────────────────────────

fn to_anthropic(model: &Model, effort: Option<&str>, what_you_are: &str, question: &Question) -> Value {
    let mut content = Vec::new();
    if let Some(it) = question.attached {
        let kind = if it.is_pdf() { "document" } else { "image" };
        content.push(json!({"type": kind, "source": {"type": "base64", "media_type": it.mime, "data": it.base64}}));
    }
    content.push(json!({"type": "text", "text": question.text}));
    let mut body = json!({
        "model": model.id,
        // It has to be told how long an answer may become. Every model can so much.
        "max_tokens": model.can.most.map_or(8_192, |most| most.min(32_000)),
        "stream": true,
        "system": what_you_are,
        "messages": [{"role": "user", "content": content}],
    });
    if model.can.adapts {
        body["thinking"] = json!({"type": "adaptive"});
    }
    if let Some(effort) = effort {
        body["output_config"] = json!({"effort": effort});
    }
    if question.web {
        body["tools"] = json!([{"type": "web_search_20250305", "name": "web_search", "max_uses": 5}]);
    }
    body
}

fn anthropic_means(event: &Value) -> Vec<Heard> {
    let delta = &event["delta"];
    let one = match event["type"].as_str().unwrap_or_default() {
        "content_block_start" if event["content_block"]["type"] == "server_tool_use" => Heard::Searches,
        "content_block_delta" if delta["type"] == "text_delta" => Heard::Part(text(&delta["text"])),
        "content_block_delta" if delta["type"] == "citations_delta" => {
            return responses::rests(&delta["citation"]).into_iter().collect();
        }
        "message_delta" => match delta["stop_reason"].as_str() {
            None | Some("end_turn" | "stop_sequence") => return Vec::new(),
            Some("refusal") => Heard::Refused(String::new()),
            // No more room, or more searches than it makes in one go.
            Some(_) => Heard::Full,
        },
        "message_stop" => Heard::Whole,
        "error" => Heard::Failed,
        _ => return Vec::new(),
    };
    vec![one]
}

// ── Google ───────────────────────────────────────────────────────────────────

fn to_google(model: &Model, level: Option<&str>, what_you_are: &str, question: &Question) -> Value {
    let mut input = Vec::new();
    if let Some(it) = question.attached {
        let kind = if it.is_pdf() { "document" } else { "image" };
        input.push(json!({"type": kind, "mime_type": it.mime, "data": it.base64}));
    }
    input.push(json!({"type": "text", "text": question.text}));
    let mut body = json!({
        "model": model.id,
        "system_instruction": what_you_are,
        "input": input,
        // It keeps both for weeks unless it is told not to.
        "store": false,
        "stream": true,
    });
    if let Some(level) = level {
        body["generation_config"] = json!({"thinking_level": level});
    }
    if question.web {
        body["tools"] = json!([{"type": "google_search"}]);
    }
    body
}

fn google_means(event: &Value) -> Vec<Heard> {
    let (step, delta) = (&event["step"], &event["delta"]);
    let list = |of: &Value| of.as_array().cloned().unwrap_or_default();
    match event["event_type"].as_str().unwrap_or_default() {
        "step.start" if step["type"] == "google_search_call" => vec![Heard::Searches],
        "step.delta" => match delta["type"].as_str().unwrap_or_default() {
            "text" => vec![Heard::Part(text(&delta["text"]))],
            "text_annotation_delta" => list(&delta["annotations"]).iter().filter_map(responses::rests).collect(),
            // Google wants the way to its own search shown beside what was found with it.
            "google_search_call" => {
                let asked = list(&delta["arguments"]["queries"]);
                let way = |asked: &str| Source {
                    title: asked.into(),
                    url: format!("https://www.google.com/search?q={}", crate::assistant::encode(asked)),
                };
                asked.iter().filter_map(Value::as_str).map(|asked| Heard::Rests(way(asked))).collect()
            }
            _ => Vec::new(),
        },
        "interaction.completed" => vec![match event["interaction"]["status"].as_str() {
            None | Some("completed") => Heard::Whole,
            Some("failed") => Heard::Failed,
            Some(_) => Heard::Full,
        }],
        "error" => vec![Heard::Failed],
        _ => Vec::new(),
    }
}

// ── Any other server ─────────────────────────────────────────────────────────

fn to_a_server(model: &Model, effort: Option<&str>, what_you_are: &str, question: &Question) -> Value {
    let content = match question.attached {
        Some(it) => {
            json!([{"type": "image_url", "image_url": {"url": it.data_url()}}, {"type": "text", "text": question.text}])
        }
        // Small servers know nothing but words.
        None => json!(question.text),
    };
    let mut body = json!({
        "model": model.id,
        "stream": true,
        "messages": [{"role": "system", "content": what_you_are}, {"role": "user", "content": content}],
    });
    if let Some(effort) = effort {
        body["reasoning_effort"] = json!(effort);
    }
    body
}

fn a_server_means(event: &Value) -> Vec<Heard> {
    if !event["error"].is_null() || event["object"] == "error" {
        return vec![Heard::Failed];
    }
    let choice = &event["choices"][0];
    // One that doesn't answer bit by bit says all of it in a "message".
    let in_one = choice["message"].is_object();
    let part = if in_one { &choice["message"] } else { &choice["delta"] };
    let mut all: Vec<Heard> = match &part["content"] {
        Value::String(text) if !text.is_empty() => vec![Heard::Part(text.clone())],
        // Mistral's: its thoughts and its words, each in a piece of its own.
        Value::Array(pieces) => pieces
            .iter()
            .filter(|piece| piece["type"] == "text")
            .map(|piece| Heard::Part(text(&piece["text"])))
            .collect(),
        _ => Vec::new(),
    };
    match choice["finish_reason"].as_str() {
        _ if part["refusal"].as_str().is_some_and(|words| !words.is_empty()) => all.push(Heard::Refused(String::new())),
        Some("length" | "model_length") => all.push(Heard::Full),
        Some("content_filter") => all.push(Heard::Refused(String::new())),
        Some("error") => all.push(Heard::Failed),
        Some(_) => all.push(Heard::Whole),
        None if in_one => all.push(Heard::Whole),
        None => {}
    }
    all
}

// ── Ollama ───────────────────────────────────────────────────────────────────

fn to_ollama(model: &Model, think: Option<&Value>, what_you_are: &str, question: &Question) -> Value {
    // What it keeps in mind at once unless it is told otherwise, in tokens, and as much as a computer at home can hold.
    const USUAL: usize = 4_096;
    const MOST: usize = 32_768;
    let mut said = json!({"role": "user", "content": question.text});
    if let Some(it) = question.attached {
        said["images"] = json!([it.base64]);
    }
    let mut body = json!({
        "model": model.id,
        "stream": true,
        "messages": [{"role": "system", "content": what_you_are}, said],
    });
    if let Some(think) = think {
        body["think"] = think.clone();
    }
    // It cuts what is longer than that, and says nothing of it. Three bytes to a token at the least, and room for
    // the answer.
    let takes = (what_you_are.len() + question.text.len()) / 3 + 1_500;
    if takes > USUAL {
        body["options"] = json!({"num_ctx": takes.next_power_of_two().min(MOST)});
    }
    body
}

fn ollama_means(event: &Value) -> Vec<Heard> {
    if !event["error"].is_null() {
        return vec![Heard::Failed];
    }
    let mut all = Vec::new();
    if let Some(text) = event["message"]["content"].as_str().filter(|text| !text.is_empty()) {
        all.push(Heard::Part(text.into()));
    }
    if event["done"] == true {
        all.push(if event["done_reason"] == "length" { Heard::Full } else { Heard::Whole });
    }
    all
}

#[cfg(test)]
mod tests {
    use super::super::server::{events, json as says, lines, page, Server};
    use super::super::Attached;
    use super::*;

    const KEY: &str = "sk-test-0123456789abcdef";

    fn wait<T>(it: impl std::future::Future<Output = T>) -> T {
        tauri::async_runtime::block_on(it)
    }

    fn maker(who: Who, server: &Server) -> Maker {
        Maker::new(who, server.at.clone(), (who != Who::Ollama).then(|| KEY.into()))
    }

    fn question(text: &str) -> Question<'_> {
        Question { text, attached: None, web: true }
    }

    /// The answer, and all that was told on the way to it.
    async fn ask(
        of: &Maker,
        model: &str,
        question: Question<'_>,
    ) -> (Result<Said, Trouble>, Vec<(String, &'static str)>) {
        let mut told = Vec::new();
        let hears = |text: &str, state| told.push((text.to_string(), state));
        let answer = of.answer(model, "balanced", "You are…", question, &AtomicBool::new(false), hears).await;
        // Whoever asks hears which model it was; what follows is about its words.
        let words = answer.map(|said| {
            assert!(!said.by.is_empty());
            Said { by: String::new(), ..said }
        });
        (words, told)
    }

    fn said(text: &str, sources: &[(&str, &str)]) -> Result<Said, Trouble> {
        let sources = sources.iter().map(|(title, url)| Source { title: title.to_string(), url: url.to_string() });
        Ok(Said { sources: sources.collect(), ..Said::from(text.to_string()) })
    }

    /// What OpenAI and OpenRouter send for an answer that was looked up.
    fn looked_up() -> Vec<Value> {
        vec![
            json!({"type": "response.created", "response": {"id": "resp_1", "status": "in_progress"}}),
            json!({"type": "response.output_item.added", "output_index": 0, "item": {"type": "reasoning", "summary": []}}),
            json!({"type": "response.output_text.delta", "output_index": 1, "delta": "Let me look."}),
            json!({"type": "response.output_item.added", "output_index": 2, "item": {"type": "web_search_call", "status": "in_progress"}}),
            json!({"type": "response.output_text.delta", "output_index": 3, "delta": "Yarın "}),
            json!({"type": "response.output_text.delta", "output_index": 3, "delta": "güneşli.\n"}),
            json!({"type": "response.output_text.annotation.added", "annotation":
                {"type": "url_citation", "title": "Hava", "url": "https://www.mgm.gov.tr/", "start_index": 0, "end_index": 5}}),
            json!({"type": "response.output_text.annotation.added", "annotation":
                {"type": "url_citation", "title": "Hava", "url": "https://www.mgm.gov.tr/", "start_index": 6, "end_index": 9}}),
            json!({"type": "response.completed", "response": {"status": "completed"}}),
        ]
    }

    #[test]
    fn openai_is_asked_by_its_responses_api() {
        wait(async {
            let server = Server::new(vec![events(&looked_up())]).await;
            let (answer, told) = ask(&maker(Who::OpenAi, &server), "gpt-6.2-sol", question("Yarın hava nasıl?")).await;
            assert_eq!(answer, said("Yarın güneşli.", &[("Hava", "https://www.mgm.gov.tr/")]));
            let on_the_way =
                [("Let me look.", "thinks"), ("", "searches"), ("Yarın ", "thinks"), ("Yarın güneşli.\n", "thinks")];
            assert_eq!(told, on_the_way.map(|(text, state)| (text.to_string(), state)));
            let [asked] = &server.asked()[..] else { panic!("asked once") };
            assert_eq!(asked.line(), "POST /responses");
            assert_eq!(asked.header("authorization"), Some("Bearer sk-test-0123456789abcdef"));
            assert_eq!((&asked.body["model"], &asked.body["store"]), (&json!("gpt-6.2-sol"), &json!(false)));
            assert_eq!(asked.body["reasoning"], json!({"effort": "medium"}));
            assert_eq!(asked.body["tools"], json!([{"type": "web_search", "user_location": {"type": "approximate"}}]));
            assert!(!asked.body.to_string().contains(KEY), "a key is in the head and nowhere else");
        });
    }

    #[test]
    fn openrouter_speaks_the_same_way_and_has_a_search_of_its_own() {
        wait(async {
            let list = json!({"data": [{"id": "some/model", "name": "Some", "supported_parameters": ["reasoning"]}]});
            let server = Server::new(vec![says(200, list), events(&looked_up())]).await;
            let (answer, _) = ask(&maker(Who::OpenRouter, &server), "", question("?")).await;
            assert_eq!(answer.unwrap().text, "Yarın güneşli.");
            let asked = server.asked();
            assert_eq!(asked[0].line(), "GET /models?sort=most-popular&limit=40&endpoints=/api/v1/responses");
            assert_eq!((asked[1].line(), &asked[1].body["model"]), ("POST /responses", &json!("openrouter/auto")));
            assert_eq!(asked[1].body["tools"][0]["type"], "openrouter:web_search");
        });
    }

    #[test]
    fn anthropic_is_asked_by_its_messages_api() {
        wait(async {
            let yes = json!({"supported": true});
            let list = json!({"data": [{"type": "model", "id": "claude-sonnet-5-6", "display_name": "Claude Sonnet 5.6",
                "line": "sonnet", "lifecycle": "active", "max_tokens": 64_000, "capabilities": {
                    "effort": {"supported": true, "low": yes, "medium": yes}, "pdf_input": yes, "image_input": yes,
                    "thinking": {"supported": true, "types": {"adaptive": yes}}, "server_tools": {"web_search": yes}}}]});
            let delta = |delta: Value| json!({"type": "content_block_delta", "index": 0, "delta": delta});
            let all = [
                json!({"type": "message_start", "message": {"id": "msg_1", "role": "assistant", "content": []}}),
                json!({"type": "content_block_start", "index": 0, "content_block": {"type": "thinking", "thinking": ""}}),
                delta(json!({"type": "thinking_delta", "thinking": "The user wants…"})),
                json!({"type": "ping"}),
                json!({"type": "content_block_start", "index": 1, "content_block": {"type": "server_tool_use", "name": "web_search"}}),
                delta(json!({"type": "input_json_delta", "partial_json": "{\"query\":"})),
                json!({"type": "content_block_start", "index": 3, "content_block": {"type": "text", "text": ""}}),
                delta(json!({"type": "citations_delta", "citation": {"type": "web_search_result_location",
                    "url": "https://www.mgm.gov.tr/", "title": "Hava", "encrypted_index": "x", "cited_text": "…"}})),
                delta(json!({"type": "text_delta", "text": "Yarın güneşli."})),
                json!({"type": "message_delta", "delta": {"stop_reason": "end_turn"}, "usage": {"output_tokens": 9}}),
                json!({"type": "message_stop"}),
            ];
            let server = Server::new(vec![says(200, list), events(&all)]).await;
            let pdf = Attached { mime: "application/pdf".into(), base64: "aGk=".into() };
            let file = Question { text: "What does it say?", attached: Some(&pdf), web: true };
            let (answer, told) = ask(&maker(Who::Anthropic, &server), "", file).await;
            assert_eq!(answer, said("Yarın güneşli.", &[("Hava", "https://www.mgm.gov.tr/")]));
            assert_eq!(told, [(String::new(), "searches"), ("Yarın güneşli.".into(), "thinks")]);
            let asked = server.asked();
            assert_eq!((asked[0].line(), asked[1].line()), ("GET /models?limit=100", "POST /messages"));
            for asked in &asked {
                assert_eq!(asked.header("x-api-key"), Some(KEY));
                assert_eq!(
                    (asked.header("anthropic-version"), asked.header("authorization")),
                    (Some("2026-10-21"), None)
                );
            }
            let source = json!({"type": "base64", "media_type": "application/pdf", "data": "aGk="});
            assert_eq!(
                asked[1].body,
                json!({
                    "model": "claude-sonnet-5-6", "max_tokens": 32_000, "stream": true, "system": "You are…",
                    "messages": [{"role": "user", "content":
                        [{"type": "document", "source": source}, {"type": "text", "text": "What does it say?"}]}],
                    "thinking": {"type": "adaptive"}, "output_config": {"effort": "medium"},
                    "tools": [{"type": "web_search_20250305", "name": "web_search", "max_uses": 5}],
                })
            );
        });
    }

    #[test]
    fn google_is_asked_by_its_interactions_api_and_told_to_keep_nothing() {
        wait(async {
            let delta = |delta: Value| json!({"event_type": "step.delta", "index": 0, "delta": delta});
            let all = [
                json!({"event_type": "interaction.created", "interaction": {"id": "", "status": "in_progress"}}),
                json!({"event_type": "step.start", "index": 0, "step": {"type": "thought"}}),
                delta(json!({"type": "thought_summary", "content": {"text": "Hm."}})),
                json!({"event_type": "step.start", "index": 1, "step": {"type": "google_search_call"}}),
                delta(json!({"type": "google_search_call", "arguments": {"queries": ["izmir yarın hava"]}})),
                json!({"event_type": "step.start", "index": 2, "step": {"type": "model_output"}}),
                delta(json!({"type": "text", "text": "Yarın "})),
                delta(json!({"type": "text", "text": "güneşli."})),
                delta(json!({"type": "text_annotation_delta", "annotations":
                    [{"type": "url_citation", "title": "mgm.gov.tr", "url": "https://vertexaisearch.example/a"}]})),
                json!({"event_type": "interaction.completed", "interaction": {"status": "completed"}}),
            ];
            let server = Server::new(vec![events(&all)]).await;
            let (answer, _) =
                ask(&maker(Who::Gemini, &server), "gemini-3.8-flash", question("Yarın hava nasıl?")).await;
            let way = "https://www.google.com/search?q=izmir%20yar%C4%B1n%20hava";
            let sources = [("izmir yarın hava", way), ("mgm.gov.tr", "https://vertexaisearch.example/a")];
            assert_eq!(answer, said("Yarın güneşli.", &sources));
            let [asked] = &server.asked()[..] else { panic!("asked once") };
            assert_eq!((asked.line(), asked.header("x-goog-api-key")), ("POST /interactions", Some(KEY)));
            assert_eq!(
                asked.body,
                json!({
                    "model": "gemini-3.8-flash", "system_instruction": "You are…", "store": false, "stream": true,
                    "input": [{"type": "text", "text": "Yarın hava nasıl?"}],
                    "generation_config": {"thinking_level": "medium"}, "tools": [{"type": "google_search"}],
                })
            );
        });
    }

    #[test]
    fn any_other_server_is_asked_by_chat_completions() {
        let delta = |delta: Value, end: Value| json!({"object": "chat.completion.chunk", "choices": [{"index": 0, "delta": delta, "finish_reason": end}]});
        wait(async {
            let list = json!({"object": "list", "data": [{"id": "text-embedding-3"}, {"id": "qwen/qwen3.8-27b"}]});
            let all = [
                delta(json!({"role": "assistant", "content": ""}), Value::Null),
                delta(json!({"reasoning_content": "Hm."}), Value::Null),
                delta(json!({"content": "Mer"}), Value::Null),
                delta(json!({"content": "haba."}), Value::Null),
                delta(json!({}), json!("stop")),
                json!({"object": "chat.completion.chunk", "choices": [], "usage": {"total_tokens": 9}}),
            ];
            let server = Server::new(vec![says(200, list), events(&all)]).await;
            let picture = Attached { mime: "image/png".into(), base64: "aGk=".into() };
            let (answer, _) =
                ask(&maker(Who::Own, &server), "", Question { attached: Some(&picture), web: false, text: "Ne bu?" })
                    .await;
            assert_eq!(answer, said("Merhaba.", &[]));
            let asked = server.asked();
            assert_eq!((asked[0].line(), asked[1].line()), ("GET /models", "POST /chat/completions"));
            let content = &asked[1].body["messages"][1]["content"];
            assert_eq!(content[0]["image_url"]["url"], "data:image/png;base64,aGk=");
            assert_eq!(
                (&asked[1].body["model"], &asked[1].body["reasoning_effort"]),
                (&json!("qwen/qwen3.8-27b"), &json!("medium"))
            );
        });
        // Thoughts among the words, as one leaves them, and pieces of both, as another sends them.
        let whole = |all: &[Value]| {
            wait(async {
                let server = Server::new(vec![events(all)]).await;
                ask(&maker(Who::Own, &server), "m", question("?")).await
            })
        };
        let (answer, told) = whole(&[
            delta(json!({"content": "<think>\nHm, "}), Value::Null),
            delta(json!({"content": "let me see.\n</think>\n\nMerhaba."}), json!("stop")),
        ]);
        assert_eq!(answer, said("Merhaba.", &[]));
        assert_eq!(told, [(String::new(), "thinks"), ("Merhaba.".into(), "thinks")]);
        let thinking = json!({"type": "thinking", "thinking": [{"type": "text", "text": "Hm."}]});
        let pieces = json!({"content": [thinking, {"type": "text", "text": "Merhaba."}]});
        assert_eq!(whole(&[delta(pieces, json!("stop"))]).0, said("Merhaba.", &[]));
        // Some hang up without a word when they are done.
        assert_eq!(whole(&[delta(json!({"content": "Merhaba."}), Value::Null)]).0, said("Merhaba.", &[]));
        // As far as it came, where there was no more room for it.
        let full = whole(&[delta(json!({"content": "Mer"}), json!("length"))]).0;
        assert_eq!(full, Ok(Said { is_cut: true, ..Said::from("Mer".to_string()) }));
    }

    #[test]
    fn a_server_that_answers_in_one_piece_is_understood_too() {
        wait(async {
            let message = json!({"role": "assistant", "content": " Merhaba. "});
            let one = json!({"object": "chat.completion", "choices": [{"message": message, "finish_reason": "stop"}]});
            let server = Server::new(vec![says(200, one)]).await;
            assert_eq!(ask(&maker(Who::Own, &server), "m", question("?")).await.0, said("Merhaba.", &[]));
        });
    }

    #[test]
    fn ollama_says_what_a_model_can_and_gets_a_window_that_the_text_fits_in() {
        wait(async {
            let tags = json!({"models": [{"name": "gemma4:latest"}]});
            let can =
                json!({"capabilities": ["completion", "vision", "thinking"], "thinking": {"values": [true, false]}});
            let all = [
                json!({"message": {"role": "assistant", "content": "", "thinking": "Hm."}, "done": false}),
                json!({"message": {"role": "assistant", "content": "Mer"}, "done": false}),
                json!({"message": {"role": "assistant", "content": "haba."}, "done": false}),
                json!({"message": {"role": "assistant", "content": ""}, "done": true, "done_reason": "stop"}),
            ];
            let server = Server::new(vec![says(200, tags), says(200, can), lines(&all)]).await;
            let long = "söz ".repeat(6_000);
            let (answer, _) = ask(&maker(Who::Ollama, &server), "", question(&long)).await;
            assert_eq!(answer, said("Merhaba.", &[]));
            let asked = server.asked();
            assert_eq!(asked.iter().map(|a| a.line()).collect::<Vec<_>>(), ["GET /tags", "POST /show", "POST /chat"]);
            assert_eq!(asked[1].body, json!({"model": "gemma4:latest"}));
            // It can think or not, and "balanced" is neither: that is left to it.
            assert_eq!((&asked[2].body["think"], &asked[2].body["options"]["num_ctx"]), (&Value::Null, &json!(16_384)));
            assert!(asked.iter().all(|a| a.header("authorization").is_none()));
        });
        // A model that isn't there, and one that has no eyes.
        wait(async {
            let gone = says(404, json!({"error": "model 'x' not found"}));
            let server = Server::new(vec![gone]).await;
            assert_eq!(
                ask(&maker(Who::Ollama, &server), "x", question("?")).await.0,
                Err(Trouble::NoModel("x".into()))
            );
            let server = Server::new(vec![says(200, json!({"capabilities": ["completion"]}))]).await;
            let picture = Attached { mime: "image/png".into(), base64: "aGk=".into() };
            let look = Question { text: "?", attached: Some(&picture), web: false };
            assert_eq!(ask(&maker(Who::Ollama, &server), "x", look).await.0, Err(Trouble::Blind("x".into())));
        });
    }

    /// One question with a file, in the shape in which each of them wants it.
    #[test]
    fn a_picture_and_a_pdf_go_along_as_each_of_them_takes_them() {
        let (png, pdf) = ("image/png", "application/pdf");
        let body = |who: Who, mime: &str| {
            let it = Attached { mime: mime.into(), base64: "aGk=".into() };
            let (model, nothing) = (Model::new("m", "m"), Extras { effort: None, search: false });
            let question = Question { text: "What is it?", attached: Some(&it), web: false };
            Maker::new(who, String::new(), None).put(&model, &nothing, "", &question).1
        };
        for who in [Who::OpenAi, Who::OpenRouter] {
            let beside = |mime| body(who, mime)["input"][0]["content"][0].clone();
            assert_eq!(beside(png), json!({"type": "input_image", "image_url": "data:image/png;base64,aGk="}));
            assert_eq!(beside(pdf)["file_data"], "data:application/pdf;base64,aGk=");
        }
        for (mime, kind) in [(png, "image"), (pdf, "document")] {
            let source = json!({"type": "base64", "media_type": mime, "data": "aGk="});
            let anthropic = &body(Who::Anthropic, mime)["messages"][0]["content"][0];
            assert_eq!(*anthropic, json!({"type": kind, "source": source}));
            let google = &body(Who::Gemini, mime)["input"][0];
            assert_eq!(*google, json!({"type": kind, "mime_type": mime, "data": "aGk="}));
        }
        let own = &body(Who::Own, png)["messages"][1]["content"][0];
        assert_eq!(*own, json!({"type": "image_url", "image_url": {"url": "data:image/png;base64,aGk="}}));
        let ollama = &body(Who::Ollama, png)["messages"][1];
        assert_eq!(*ollama, json!({"role": "user", "content": "What is it?", "images": ["aGk="]}));
    }

    #[test]
    fn a_long_text_comes_to_ollama_with_a_window_it_fits_in() {
        let window = |bytes: usize| {
            let body = to_ollama(&Model::new("m", "m"), None, "", &question(&"a".repeat(bytes)));
            body["options"]["num_ctx"].as_u64()
        };
        assert_eq!(window(100), None, "a short one leaves the model as it is loaded");
        assert_eq!((window(9_000), window(40_000), window(90_000)), (Some(8_192), Some(16_384), Some(32_768)));
        assert_eq!(window(500_000), Some(32_768), "never more than a computer at home can hold");
    }

    #[test]
    fn what_a_model_turns_down_it_is_asked_without_and_not_bothered_with_again() {
        wait(async {
            let no = |param: &str| {
                let words = format!("Unsupported parameter: '{param}' is not supported with this model.");
                says(
                    400,
                    json!({"error": {"message": words, "type": "invalid_request_error", "param": param, "code": "unsupported_parameter"}}),
                )
            };
            let server =
                Server::new(vec![no("tools"), no("reasoning.effort"), events(&looked_up()), events(&looked_up())])
                    .await;
            let openai = maker(Who::OpenAi, &server);
            for _ in 0..2 {
                assert!(ask(&openai, "plain", question("?")).await.0.is_ok());
            }
            let has = |n: usize| {
                let asked = &server.asked()[n].body;
                (asked["tools"].is_array(), asked["reasoning"].is_object())
            };
            assert_eq!([has(0), has(1), has(2), has(3)], [(true, true), (false, true), (false, false), (false, false)]);

            // Nothing left to leave out: it is the picture that it doesn't want.
            let server = Server::new(vec![no("tools"), no("x"), no("input[0].content[0]")]).await;
            let picture = Attached { mime: "image/png".into(), base64: "aGk=".into() };
            let look = Question { text: "?", attached: Some(&picture), web: true };
            let answer = ask(&maker(Who::OpenAi, &server), "blind", look).await.0;
            assert_eq!(answer, Err(Trouble::Blind("blind".into())));
        });
    }

    #[test]
    fn an_answer_that_breaks_off_is_none_and_one_that_is_stopped_ends_at_once() {
        wait(async {
            let half = &looked_up()[..5];
            let server = Server::new(vec![events(half), events(half).and_waits()]).await;
            let openai = maker(Who::OpenAi, &server);
            assert_eq!(ask(&openai, "m", question("?")).await.0, Err(Trouble::Cut));

            let (stopped, begun) = (AtomicBool::new(false), std::time::Instant::now());
            let stops = |text: &str, _| {
                if text.starts_with("Yarın") {
                    stopped.store(true, std::sync::atomic::Ordering::SeqCst);
                }
            };
            let answer = openai.answer("m", "quick", "", question("?"), &stopped, stops).await;
            assert_eq!(answer, Err(Trouble::Stopped));
            assert!(begun.elapsed() < Duration::from_secs(5));
        });
    }

    #[test]
    fn what_goes_wrong_in_the_middle_is_heard_too() {
        let of = |who: Who, event: Value| {
            wait(async {
                // Two of them are asked for their list first.
                let lists =
                    Server::new(vec![says(200, json!({"data": []})), events(std::slice::from_ref(&event))]).await;
                let asks = Server::new(vec![events(&[event])]).await;
                let server = if matches!(who, Who::Anthropic | Who::OpenRouter) { lists } else { asks };
                ask(&maker(who, &server), "m", question("?")).await.0.unwrap_err()
            })
        };
        let failed =
            json!({"type": "response.failed", "response": {"error": {"code": "rate_limit_exceeded", "message": "…"}}});
        assert_eq!(of(Who::OpenAi, failed), Trouble::Busy);
        let refused = json!({"type": "response.refusal.done", "refusal": "I can't help with that."});
        assert_eq!(of(Who::OpenAi, refused), Trouble::Refused("I can't help with that.".into()));
        let overloaded = json!({"type": "error", "error": {"type": "overloaded_error", "message": "Overloaded"}});
        assert_eq!(of(Who::Anthropic, overloaded), Trouble::Busy);
        let refusal = json!({"type": "message_delta", "delta": {"stop_reason": "refusal"}});
        assert_eq!(of(Who::Anthropic, refusal), Trouble::Refused(String::new()));
        let long = json!({"type": "message_delta", "delta": {"stop_reason": "max_tokens"}});
        assert_eq!(of(Who::Anthropic, long), Trouble::Nothing, "no more room, before it has said a word");
        let blocked = json!({"event_type": "error", "error": {"code": "safety", "message": "…"}});
        assert_eq!(of(Who::Gemini, blocked), Trouble::Refused(String::new()));
        let gone = json!({"error": {"code": 502, "message": "Provider disconnected", "metadata": {"error_type": "provider_overloaded"}}});
        assert_eq!(of(Who::OpenRouter, gone), Trouble::Busy);
        assert_eq!(of(Who::Own, json!({"error": {"message": "The model has crashed"}})), Trouble::Other(String::new()));
        assert_eq!(of(Who::OpenAi, json!({"type": "response.completed"})), Trouble::Nothing);
    }

    /// As each of them says it, by its own documentation.
    #[test]
    fn who_is_busy_says_for_how_long() {
        let busy = |header: &str| {
            let error = json!({"error": {"code": "rate_limit_exceeded", "type": "requests", "message": "…"}});
            let answer = says(429, error).with(header);
            wait(async {
                let server = Server::new(vec![answer]).await;
                ask(&maker(Who::OpenAi, &server), "gpt-6.2-sol", question("?")).await.0
            })
        };
        assert_eq!(busy("Retry-After: 20"), Err(Trouble::BusyFor(20)));
        assert_eq!(busy("retry-after: 0.4"), Err(Trouble::BusyFor(1)));
        // Nobody waits for tomorrow, and what isn't said isn't made up.
        for header in ["X-Nothing: 1", "Retry-After: 86400", "Retry-After: -3", "Retry-After: soon", "Retry-After: NaN"]
        {
            assert_eq!(busy(header), Err(Trouble::Busy), "{header}");
        }
        assert!(Trouble::BusyFor(20).words("OpenAI", false).contains("20"));
        assert!(Trouble::BusyFor(601).words("OpenAI", false).contains("11"), "in minutes, and never too few");
    }

    #[test]
    fn a_wrong_key_an_empty_account_and_a_limit_are_told_apart() {
        let of = |status: u16, said: Value| trouble(status, &said, &codes(&said), "m");
        let error = |code: Value, kind: &str, message: &str| json!({"error": {"message": message, "type": kind, "param": null, "code": code}});
        for (status, said, comes_to) in [
            // OpenAI
            (
                401,
                error(json!("invalid_api_key"), "invalid_request_error", "Incorrect API key provided: sk-…"),
                Trouble::WrongKey,
            ),
            (429, error(json!("credit_balance_exhausted"), "insufficient_quota", "…"), Trouble::NoCredit),
            (429, error(json!("project_spend_limit_exceeded"), "insufficient_quota", "…"), Trouble::NoCredit),
            (429, error(json!("rate_limit_exceeded"), "requests", "…"), Trouble::Busy),
            (503, error(json!("server_is_overloaded"), "server_error", "…"), Trouble::Busy),
            (404, error(json!("model_not_found"), "invalid_request_error", "…"), Trouble::NoModel("m".into())),
            (
                403,
                error(json!("missing_scope"), "invalid_request_error", "…"),
                Trouble::NotAllowed("missing_scope".into()),
            ),
            (400, error(json!("context_length_exceeded"), "invalid_request_error", "…"), Trouble::TooLong),
            // Anthropic
            (
                401,
                json!({"type": "error", "error": {"type": "authentication_error", "message": "invalid x-api-key"}}),
                Trouble::WrongKey,
            ),
            (402, json!({"type": "error", "error": {"type": "billing_error", "message": "…"}}), Trouble::NoCredit),
            (
                400,
                json!({"type": "error", "error": {"type": "invalid_request_error", "message": "You have reached your specified API usage limits."}}),
                Trouble::NoCredit,
            ),
            (429, json!({"type": "error", "error": {"type": "rate_limit_error", "message": "…"}}), Trouble::Busy),
            (
                529,
                json!({"type": "error", "error": {"type": "overloaded_error", "message": "Overloaded"}}),
                Trouble::Busy,
            ),
            (
                404,
                json!({"type": "error", "error": {"type": "not_found_error", "message": "model: x"}}),
                Trouble::NoModel("m".into()),
            ),
            (413, json!({"type": "error", "error": {"type": "request_too_large", "message": "…"}}), Trouble::TooLong),
            // Google
            (
                400,
                json!({"error": {"code": 400, "status": "INVALID_ARGUMENT", "message": "API key not valid. Please pass a valid API key.",
                "details": [{"@type": "type.googleapis.com/google.rpc.ErrorInfo", "reason": "API_KEY_INVALID"}]}}),
                Trouble::WrongKey,
            ),
            (401, json!({"error": {"code": "authentication", "message": "…"}}), Trouble::WrongKey),
            (429, json!({"error": {"code": "quota_exceeded", "message": "…"}}), Trouble::NoCredit),
            (429, json!({"error": {"code": "rate_limit_exceeded", "message": "…"}}), Trouble::Busy),
            // OpenRouter
            (401, json!({"error": {"code": 401, "message": "User not found."}}), Trouble::WrongKey),
            (402, json!({"error": {"code": 402, "message": "Insufficient credits"}}), Trouble::NoCredit),
            (
                404,
                json!({"error": {"code": 404, "message": "No endpoints found that support image input"}}),
                Trouble::Other("404".into()),
            ),
            // The others: xAI, Mistral, DeepSeek, Ollama.
            (
                400,
                json!({"code": "Client specified an invalid argument", "error": "Incorrect API key provided: xa***"}),
                Trouble::WrongKey,
            ),
            (401, json!({"detail": "Unauthorized"}), Trouble::WrongKey),
            (
                402,
                json!({"error": {"message": "Insufficient Balance", "type": "unknown_error", "code": "invalid_request_error"}}),
                Trouble::NoCredit,
            ),
            (500, json!({"error": "model runner has unexpectedly stopped"}), Trouble::Busy),
            (418, Value::Null, Trouble::Other("418".into())),
        ] {
            assert_eq!(of(status, said.clone()), comes_to, "{status} {said}");
        }
    }

    /// A maker's sentence may repeat what was asked, where, and with what key.
    #[test]
    fn nothing_but_a_word_comes_out_of_an_error_and_never_the_key() {
        assert_eq!(
            codes(&json!({"error": {"message": "No.", "type": "Your question “where do I live” is …"}})),
            [""; 0]
        );
        let maker = Maker::new(Who::Own, "https://ai.example.com/v1".into(), Some(KEY.into()));
        for word in [KEY, &KEY[..20], &KEY[8..], &format!("bad.{KEY}")] {
            let said = json!({"error": {"code": word, "message": format!("Bad key {word}")}});
            let words = maker.trouble(418, &said, "").words("ai.example.com", false);
            assert!(!words.contains(word), "{words}");
            assert!(words.contains("418"));
        }
        let long = maker.trouble(400, &json!({"error": {"message": "Your question “where do I live” is …"}}), "");
        assert!(!long.words("X", false).contains("question"));
    }

    #[test]
    fn there_are_words_for_each_trouble_and_the_page_where_it_can_be_helped() {
        let mut s = Settings { mind_address: "http://localhost:1234/v1".into(), ..Settings::default() };
        let sorry = |s: &Settings, trouble: Trouble, who| trouble.sorry(s, who);
        assert!(sorry(&s, Trouble::Away, Who::Own).text.contains("localhost:1234"));
        assert_ne!(
            sorry(&s, Trouble::Away, Who::Own).text,
            sorry(&s, Trouble::Away, Who::OpenAi).text,
            "here, or out there"
        );
        assert_ne!(
            sorry(&s, Trouble::Slow, Who::Own).text,
            sorry(&s, Trouble::Slow, Who::OpenAi).text,
            "5 minutes, or 2"
        );
        assert_eq!(sorry(&s, Trouble::Stopped, Who::OpenAi), Sorry::default(), "nothing to say");
        for helps in [
            Trouble::Slow,
            Trouble::NoKey,
            Trouble::WrongKey,
            Trouble::Nowhere,
            Trouble::NoModel(String::new()),
            Trouble::Blind("m".into()),
        ] {
            assert_eq!(sorry(&s, helps, Who::Gemini).help, "key");
        }
        // It can't for a while: somebody else could.
        for tired in [Trouble::Busy, Trouble::BusyFor(20), Trouble::NoCredit] {
            assert_eq!(sorry(&s, tired, Who::Gemini).help, "other");
        }
        for not in [Trouble::Away, Trouble::Cut, Trouble::Refused("No.".into())] {
            assert_eq!(sorry(&s, not, Who::Gemini).help, "");
        }
        s.mind_address = "https://api.groq.com/openai/v1".into();
        assert_eq!(name(&s, Who::Own), "Groq");
        assert_eq!(server_name("https://ai.example.com/v1"), "ai.example.com");
        assert!(!name(&Settings::default(), Who::Own).is_empty());
    }

    #[test]
    fn whoever_is_on_this_computer_is_known() {
        for here in [
            "http://localhost:1234/v1",
            "http://127.0.0.1:8080",
            "http://[::1]:80",
            "http://0.0.0.0:1",
            "http://a.localhost",
        ] {
            assert!(is_here(here), "{here}");
        }
        for out in
            ["https://api.openai.com/v1", "http://192.168.1.20:1234", "https://localhost.example.com", "", "nonsense"]
        {
            assert!(!is_here(out), "{out}");
        }
    }

    #[test]
    fn a_page_at_the_address_is_no_ai() {
        wait(async {
            let regrets = json!({"error": "Unexpected endpoint or method. (GET /models)"});
            let server = Server::new(vec![
                page(200),
                page(404),
                page(302),
                says(200, regrets),
                says(404, json!({"detail": "Not Found"})),
            ])
            .await;
            let own = maker(Who::Own, &server);
            for _ in 0..5 {
                assert_eq!(own.ask("/models", None).await, Err(Trouble::Nowhere));
            }
            let gone = Maker::new(Who::Own, "http://127.0.0.1:9".into(), None);
            assert_eq!(gone.ask("/models", None).await, Err(Trouble::Away));
        });
    }
}
