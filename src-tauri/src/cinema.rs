//! A window to watch in: a video of YouTube's, Vimeo's or Twitch's, above the other windows while one works.
//!
//! The player in it is the site's own, in a page of ours around it (`cinema/page.html`). YouTube wants to be
//! told who frames its player, by the `Referer`, and an app's page sends none ("Error 153"). So the page is
//! put into the window under an address made of the app's id, which is how Google has an app without a site
//! name itself. Nobody is asked for that address: the page comes from here.
//!
//! The window stands in no capability file, so its page can ask nothing of Rust. What it knows it says in its
//! title, which is read as a stranger's word (`Report`), and what it is told are a few calls with numbers of
//! ours in them (`tell`). On the media card it is one player among the others.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, OnceLock, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

use crate::buddy::{self, Pair};
use crate::i18n::{self, pick};
use crate::later::Later;
use crate::presence::Display;
use crate::widgets::media::{self, Act, Media};
use crate::{log, settings, sys};

#[cfg_attr(target_os = "linux", path = "cinema/linux.rs")]
#[cfg_attr(target_os = "macos", path = "cinema/mac.rs")]
#[cfg_attr(windows, path = "cinema/windows.rs")]
mod system;
#[cfg(feature = "cinema-test")]
pub mod trial;

pub const LABEL: &str = "cinema";
/// Its name among the players (`media::Media::source`).
pub const SOURCE: &str = "nobi:cinema";
/// Where its page says it is from: the app's id, as an address.
const HOME: &str = "https://io.github.tahap0l.nobi/";

/// Something that stands in for the sites, for trying the window where none of them can be reached
/// (`tests/cinema-sites.mjs`). Never in a build people get.
fn stand_in() -> Option<String> {
    if !cfg!(debug_assertions) {
        return None;
    }
    std::env::var("NOBI_CINEMA_AT").ok().filter(|at| !at.is_empty())
}

fn home() -> String {
    // A page from https may load nothing of what stands in at an http address.
    match stand_in() {
        Some(at) if at.starts_with("http:") => HOME.replacen("https", "http", 1),
        _ => HOME.into(),
    }
}

/// The strip above the player, and how large the window is when it opens for the first time (logical pixels).
const STRIP: f64 = 28.0;
const SIZE: Pair = (480.0, 270.0 + STRIP);
/// Between it and the edges of the screen, and the mascot.
const GAP: f64 = 16.0;

// ── The videos ───────────────────────────────────────────────────────────────

#[derive(Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Site {
    YouTube,
    Vimeo,
    Twitch,
}

/// A video by the parts of its link (`src/core/video.ts` takes it apart). Every address is made here, of
/// parts that were looked at.
#[derive(Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Video {
    site: Site,
    /// Its name with the site, or a channel's (`channel`). Empty: only the list says what to play.
    #[serde(default)]
    id: String,
    #[serde(default)]
    list: String,
    /// What the link of a Vimeo video that isn't public has besides.
    #[serde(default)]
    key: String,
    #[serde(default)]
    channel: bool,
    /// Where it begins, in seconds.
    #[serde(default)]
    at: u32,
}

/// Where a site's player comes from: its script, where it has one, and the page that is framed.
struct Door {
    script: String,
    host: String,
}

impl Site {
    fn name(self) -> &'static str {
        match self {
            Site::YouTube => "YouTube",
            Site::Vimeo => "Vimeo",
            Site::Twitch => "Twitch",
        }
    }

    /// The word for it in links and in the page.
    fn word(self) -> String {
        self.name().to_lowercase()
    }

    fn door(self) -> Door {
        let door = |script: &str, host: &str| Door { script: script.into(), host: host.into() };
        if let Some(there) = stand_in() {
            return door(&format!("{there}/{}.js", self.word()), &there);
        }
        match self {
            Site::YouTube => door("https://www.youtube.com/iframe_api", "https://www.youtube-nocookie.com"),
            Site::Vimeo => door("", "https://player.vimeo.com"),
            Site::Twitch => door("https://player.twitch.tv/js/embed/v1.js", "https://player.twitch.tv"),
        }
    }

    /// As small as its player may be, and the strip above it. YouTube asks for 200 × 200, Twitch for 400 × 300.
    fn least(self) -> Pair {
        match self {
            Site::Twitch => (400.0, 300.0 + STRIP),
            _ => (320.0, 200.0 + STRIP),
        }
    }
}

impl Video {
    /// Whether its parts are what they can be: letters, digits, a dash and an underscore, and no more of them.
    fn is_sound(&self) -> bool {
        let word = |text: &str, most: usize| {
            text.len() <= most && text.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        };
        let number = |text: &str| (1..=20).contains(&text.len()) && text.bytes().all(|b| b.is_ascii_digit());
        let alone = self.list.is_empty() && self.key.is_empty();
        word(&self.id, 40)
            && word(&self.list, 80)
            && word(&self.key, 40)
            && match self.site {
                Site::YouTube => {
                    (self.id.len() == 11 || self.id.is_empty() && !self.list.is_empty())
                        && self.key.is_empty()
                        && !self.channel
                }
                Site::Vimeo => number(&self.id) && self.list.is_empty() && !self.channel,
                Site::Twitch if self.channel => alone && !self.id.is_empty(),
                Site::Twitch => alone && number(&self.id),
            }
    }

    /// Its page on the site, for the browser, `at` so many seconds.
    fn address(&self, at: u32) -> String {
        let Video { id, list, key, .. } = self;
        match self.site {
            Site::YouTube if id.is_empty() => format!("https://www.youtube.com/playlist?list={list}"),
            Site::YouTube => {
                let list = if list.is_empty() { String::new() } else { format!("&list={list}") };
                format!("https://www.youtube.com/watch?v={id}{list}{}", after("&t=", at))
            }
            Site::Vimeo => {
                let key = if key.is_empty() { String::new() } else { format!("/{key}") };
                format!("https://vimeo.com/{id}{key}{}", after("#t=", at))
            }
            Site::Twitch if self.channel => format!("https://www.twitch.tv/{id}"),
            Site::Twitch => format!("https://www.twitch.tv/videos/{id}{}", after("?t=", at)),
        }
    }

    /// The page around its player.
    fn page(&self) -> String {
        let Door { script, host } = self.site.door();
        let origin =
            |address: &str| Url::parse(address).map_or_else(|_| String::new(), |u| u.origin().ascii_serialization());
        let frames = match self.site {
            // What it frames may be on either name of YouTube's.
            Site::YouTube => format!("{} {}", origin(&host), origin(&script)),
            _ => origin(&host),
        };
        let what = serde_json::json!({
            "site": self.site.word(), "script": script, "host": host,
            "id": self.id, "list": self.list, "key": self.key, "channel": self.channel, "at": self.at,
            "trial": trial(),
        });
        let words = serde_json::json!({
            "lang": i18n::current(),
            "site": self.site.name(),
            "out": pick("Open in the browser", "Tarayıcıda aç"),
            "end": pick("Close", "Kapat"),
            "again": pick("Try again", "Yeniden dene"),
            "not": not_here(),
            "net": pick("The player couldn't be loaded.", "Oynatıcı yüklenemedi."),
            "codec": pick("Linux needs these packages for this:", "Linux'ta bunun için şu paketler gerekiyor:"),
            "package": system::packages(),
        });
        // Inside a script nothing may look like the end of it.
        let json = |v: serde_json::Value| v.to_string().replace('<', "\\u003c");
        let parts = [
            ("{LANG}", i18n::current().to_string()),
            ("{NONCE}", nonce()),
            ("{SCRIPTS}", if script.is_empty() { String::new() } else { origin(&script) }),
            ("{FRAMES}", frames),
            ("{CLASS}", system::look().to_string()),
            ("{WHAT}", json(what)),
            ("{WORDS}", json(words)),
        ];
        let page = include_str!("cinema/page.html").replace("{CODE}", include_str!("cinema/page.js"));
        parts.iter().fold(page, |page, (name, value)| page.replace(name, value))
    }
}

/// What the page does otherwise in the CI job (trial.rs): nothing, in every app that is shipped.
fn trial() -> serde_json::Value {
    #[cfg(feature = "cinema-test")]
    return trial::wishes();
    #[cfg(not(feature = "cinema-test"))]
    serde_json::Value::Null
}

fn not_here() -> &'static str {
    pick("This one doesn't play here.", "Bu burada oynatılamıyor.")
}

fn after(sign: &str, at: u32) -> String {
    if at == 0 {
        String::new()
    } else {
        format!("{sign}{at}s")
    }
}

/// What the page's own script is told by, and a stranger's isn't.
fn nonce() -> String {
    let mut some = [0u8; 16];
    let _ = getrandom::fill(&mut some);
    some.iter().map(|b| format!("{b:02x}")).collect()
}

// ── What its page says ───────────────────────────────────────────────────────

/// The page's title. A stranger's script runs in that page: nothing in here is ever taken for an address, a
/// command or a text of ours, and what doesn't fit isn't read at all.
#[derive(Deserialize, Serialize, Default, Clone, Debug, PartialEq)]
#[serde(default, deny_unknown_fields)]
struct Report {
    /// As YouTube counts: -1 not begun, 0 over, 1 plays, 2 stands, 3 waits for more, 5 there and not begun: that
    /// the page says after a while of its own accord.
    state: i8,
    /// Both in seconds.
    at: f64,
    long: f64,
    rate: f64,
    /// Its speed can be changed.
    rates: bool,
    next: bool,
    previous: bool,
    name: String,
    by: String,
    /// The site's own word or number for why it doesn't play.
    error: String,
    /// What was pressed on the strip, and which time that was.
    press: String,
    n: u32,
}

/// Longer than any title, and than any video.
const NAME_MOST: usize = 300;
const LONGEST: f64 = 7.0 * 24.0 * 3600.0;

fn read(title: &str) -> Option<Report> {
    // An object it has to be: a list would do for serde as well. Chromium cuts a title at 4096 characters, and
    // then it is no JSON any more.
    let mut report: Report = title.starts_with('{').then(|| serde_json::from_str(title).ok()).flatten()?;
    let time = |s: f64| if s.is_finite() { s.clamp(0.0, LONGEST) } else { 0.0 };
    let text = |text: &str| -> String {
        let words: Vec<&str> =
            text.split(|c: char| c.is_whitespace() || c.is_control()).filter(|w| !w.is_empty()).collect();
        words.join(" ").chars().take(NAME_MOST).collect()
    };
    (report.at, report.long) = (time(report.at), time(report.long));
    report.rate = if (0.25..=4.0).contains(&report.rate) { report.rate } else { 1.0 };
    (report.name, report.by) = (text(&report.name), text(&report.by));
    report.error.retain(|c| c.is_ascii_alphanumeric());
    Some(report)
}

/// What is watched, and what its page said of it last.
struct Watched {
    video: Video,
    report: Report,
    heard: Instant,
}

static NOW: Mutex<Option<Watched>> = Mutex::new(None);
static APP: OnceLock<AppHandle> = OnceLock::new();
/// The window has been told to go, and is still there.
static LEAVES: AtomicBool = AtomicBool::new(false);

fn now() -> MutexGuard<'static, Option<Watched>> {
    NOW.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Whether something is being watched.
pub fn is_open() -> bool {
    now().is_some()
}

/// Whether it plays just now.
pub fn plays() -> bool {
    now().as_ref().is_some_and(Watched::plays)
}

impl Watched {
    fn plays(&self) -> bool {
        self.report.error.is_empty() && matches!(self.report.state, 1 | 3)
    }

    /// Where it is by now, in seconds: it goes on between two reports.
    fn at(&self) -> f64 {
        let Report { state, at, long, rate, .. } = self.report;
        let on = if state == 1 { self.heard.elapsed().as_secs_f64() * rate } else { 0.0 };
        if long > 0.0 {
            (at + on).min(long)
        } else {
            at + on
        }
    }

    fn as_player(&self) -> Media {
        let r = &self.report;
        let ms = |s: f64| (s * 1000.0).round() as u64;
        let site = self.video.site.name();
        // One that goes on for as long as somebody films it has no length, and no place in it.
        let whole = (r.long > 0.0 && r.error.is_empty()).then(|| ms(r.long));
        Media {
            source: SOURCE.into(),
            player: site.into(),
            title: if r.name.is_empty() { site.into() } else { r.name.clone() },
            artist: match r.state {
                _ if !r.error.is_empty() => not_here().into(),
                5 => pick("It hasn't started.", "Başlamadı.").into(),
                _ => r.by.clone(),
            },
            playing: self.plays(),
            can_previous: r.previous,
            can_toggle: r.error.is_empty(),
            can_next: r.next,
            can_seek: whole.is_some(),
            position_ms: whole.map(|_| ms(self.at())),
            duration_ms: whole,
            rate: Some(r.rate),
            can_rate: r.rates,
            video: true,
            ..Media::default()
        }
    }
}

/// It as a player, for the card and the bubble.
pub fn player() -> Option<Media> {
    now().as_ref().map(Watched::as_player)
}

/// Whether `new` says something the pages don't know, `since` they heard `old`. That time passes they know.
fn is_news(old: &Report, new: &Report, since: Duration) -> bool {
    let so_far = old.at + if old.state == 1 { since.as_secs_f64() * old.rate } else { 0.0 };
    let still = |r: &Report| Report { at: 0.0, press: String::new(), n: 0, ..r.clone() };
    (new.at - so_far).abs() > 2.0 || still(old) != still(new)
}

/// On the main thread, inside the web view's own call: what takes a while, or ends the window, is done after it.
fn heard(win: &WebviewWindow, title: &str) {
    let Some(report) = read(title) else { return };
    let app = win.app_handle().clone();
    let (press, n) = (report.press.clone(), report.n);
    #[cfg(feature = "cinema-test")]
    trial::heard(&report);
    let (news, pressed) = {
        let mut now = now();
        let Some(watched) = now.as_mut() else { return };
        let news = is_news(&watched.report, &report, watched.heard.elapsed());
        if !report.error.is_empty() && watched.report.error != report.error {
            log::line(format!("a video doesn't play here: {} {}", watched.video.site.name(), report.error));
        }
        let pressed = n > watched.report.n;
        let n = n.max(watched.report.n);
        (watched.report, watched.heard) = (Report { n, ..report }, Instant::now());
        (news, pressed)
    };
    if pressed && press == "drag" {
        // The button is still down, and the pointer moves on.
        let _ = win.start_dragging();
        return;
    }
    if !news && !pressed {
        return;
    }
    std::thread::spawn(move || {
        match press.as_str() {
            "end" if pressed => return close(&app),
            "out" if pressed && out(&app) => return,
            "again" if pressed => {
                let video = now().as_ref().map(|w| w.video.clone());
                if let Some(video) = video {
                    open(&app, video);
                }
                return;
            }
            _ => {}
        }
        media::changed(&app);
    });
}

/// Its page in the browser instead, where one has got to; one that never began, where its link says.
fn out(app: &AppHandle) -> bool {
    let there = now().as_ref().map(|w| w.video.address(Some(w.at() as u32).filter(|at| *at > 0).unwrap_or(w.video.at)));
    let opened = there.is_some_and(|there| sys::open_url(&there));
    if opened {
        close(app);
    }
    opened
}

/// A link in the player, or an advertisement that was clicked: the browser is where that opens.
fn elsewhere(url: &Url) {
    static LAST: Mutex<Option<Instant>> = Mutex::new(None);
    let mut last = LAST.lock().unwrap_or_else(PoisonError::into_inner);
    // One press opens one page. What opens several isn't somebody's hand.
    if last.is_some_and(|at| at.elapsed() < Duration::from_secs(1)) {
        return;
    }
    *last = Some(Instant::now());
    let url = url.to_string();
    std::thread::spawn(move || sys::open_url(&url));
}

/// The page is ours, or none yet.
fn is_home(url: &Url) -> bool {
    // The trial looks at a page of this computer's own as well (trial.rs).
    let tried = cfg!(feature = "cinema-test") && url.host_str() == Some("localhost");
    tried || url.scheme() == "about" || url.as_str().starts_with(&home())
}

// ── What it is told ──────────────────────────────────────────────────────────

fn window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(LABEL)
}

/// Makes a call of the page's (`window.nobi`): `call` is always of ours, never anybody's words.
fn call(call: &str) -> bool {
    APP.get().and_then(window).is_some_and(|win| win.eval(format!("window.nobi?.{call}")).is_ok())
}

/// What the media card and the bubble want of it.
pub fn tell(act: Act) -> bool {
    match act {
        Act::Play => call("play()"),
        Act::Pause => call("pause()"),
        Act::Next => call("next()"),
        Act::Previous => call("previous()"),
        Act::Seek(ms) => call(&format!("to({})", ms as f64 / 1000.0)),
        Act::Rate(rate) if rate.is_finite() => call(&format!("rate({rate})")),
        Act::Show => APP.get().and_then(window).is_some_and(|win| win.show().and_then(|()| win.set_focus()).is_ok()),
        Act::Out => APP.get().is_some_and(out),
        Act::Pick => true,
        Act::Rate(_) | Act::Shuffle(_) | Act::Repeat(_) | Act::Louder(_) => false,
    }
}

/// So many times as loud as it is, while Nobi listens (`media::hush`); 1: as before.
pub fn hush(share: f64) {
    if is_open() {
        call(&format!("hush({share})"));
    }
}

// ── The window ───────────────────────────────────────────────────────────────

/// Plays `video` in the window: made when it isn't there, and the one it had gives way.
#[tauri::command]
pub async fn cinema_open(app: AppHandle, video: Video) -> bool {
    video.is_sound() && tauri::async_runtime::spawn_blocking(move || open(&app, video)).await.unwrap_or(false)
}

fn open(app: &AppHandle, video: Video) -> bool {
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    let _turn = ONE_AT_A_TIME.lock().unwrap_or_else(PoisonError::into_inner);
    let _ = APP.set(app.clone());
    // One that is on its way out takes no other video.
    let asked = Instant::now();
    while LEAVES.load(Ordering::Acquire) && asked.elapsed() < Duration::from_secs(2) {
        std::thread::sleep(Duration::from_millis(10));
    }
    let there = window(app);
    let new = there.is_none();
    let win = match there.map_or_else(|| build(app), Ok) {
        Ok(win) => win,
        Err(err) => {
            log::line(format!("the window to watch in can't be opened: {err}"));
            return false;
        }
    };
    let (page, least) = (video.page(), video.site.least());
    media::pick(SOURCE);
    *now() =
        Some(Watched { video, report: Report { state: -1, rate: 1.0, ..Report::default() }, heard: Instant::now() });
    let handle = app.clone();
    let shown = win.clone();
    let _ = win.run_on_main_thread(move || {
        settle(&handle, &shown, least, new);
        if new {
            system::tend(&handle, &shown);
        }
        system::put(&shown, page);
        let _ = shown.show();
        make_way(&handle);
    });
    media::changed(app);
    true
}

fn build(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let blank = Url::parse("about:blank").map_err(|_| tauri::Error::InvalidWebviewUrl("about:blank"))?;
    let builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(blank))
        .additional_browser_args(crate::BROWSER_ARGS)
        .title("Nobi · video")
        .inner_size(SIZE.0, SIZE.1)
        .maximizable(false)
        .minimizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible_on_all_workspaces(true)
        .accept_first_mouse(true)
        // Whoever types somewhere goes on typing there.
        .focused(false)
        .visible(false)
        // No cookies from before, and none are kept.
        .incognito(true)
        .on_document_title_changed(|win, title| heard(&win, &title))
        .on_new_window(|url, _| {
            elsewhere(&url);
            NewWindowResponse::Deny
        })
        .on_download(|_, _| false)
        // Whoever takes the window's own page away has no strip to close it by any more.
        .on_page_load(|win, load| {
            if load.event() == PageLoadEvent::Started && !is_home(load.url()) {
                elsewhere(load.url());
                let app = win.app_handle().clone();
                std::thread::spawn(move || close(&app));
            }
        });
    #[cfg(feature = "cinema-test")]
    let builder = trial::dress(builder);
    let win = system::dress(builder).build()?;
    let handle = app.clone();
    win.on_window_event(move |event| match event {
        WindowEvent::Moved(_) | WindowEvent::Resized(_) => KEEP.poke(&handle),
        WindowEvent::Focused(true) => make_way(&handle),
        WindowEvent::Destroyed => gone(&handle),
        _ => {}
    });
    Ok(win)
}

/// The window is no more, whoever closed it.
fn gone(app: &AppHandle) {
    LEAVES.store(false, Ordering::Release);
    if now().take().is_some() {
        let app = app.clone();
        std::thread::spawn(move || media::changed(&app));
    }
}

/// The window goes, and with it the sound and the memory its page took.
pub fn close(app: &AppHandle) {
    if let Some(win) = window(app) {
        LEAVES.store(true, Ordering::Release);
        if win.destroy().is_err() {
            LEAVES.store(false, Ordering::Release);
        }
    }
}

/// A foreign page never stands before a request: what is Nobi's own comes to the front again, the island last.
pub fn make_way(app: &AppHandle) {
    if !is_open() {
        return;
    }
    let own = [buddy::LABEL, crate::talk::LABEL, crate::island::WINDOW_LABEL];
    let own: Vec<WebviewWindow> = own.iter().filter_map(|label| app.get_webview_window(label)).collect();
    let _ = app.run_on_main_thread(move || {
        for win in own.iter().filter(|win| win.is_visible().unwrap_or(false)) {
            system::raise(win);
        }
    });
}

// ── Where it stands ──────────────────────────────────────────────────────────

/// Where it was, in the unit places are kept in (`buddy::IN_POINTS`), and how large, in logical pixels.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
struct Kept {
    at: Pair,
    size: Pair,
}

/// Its place is written down once it has come to rest.
static KEEP: Later = Later::new("nobi-cinema", Duration::from_millis(800), keep);

fn path() -> PathBuf {
    settings::local_dir().join("cinema.json")
}

/// Where a window is now. On the main thread.
fn stands(win: &WebviewWindow) -> Option<Kept> {
    let (at, size, scale) = (buddy::reported(win)?, win.inner_size().ok()?, win.scale_factor().ok()?);
    Some(Kept { at, size: (f64::from(size.width) / scale, f64::from(size.height) / scale) })
}

fn keep(app: &AppHandle) {
    let Some(win) = window(app) else { return };
    let asked = win.clone();
    let _ = win.run_on_main_thread(move || {
        let Some(kept) = stands(&asked) else { return };
        std::thread::spawn(move || {
            if let Ok(bytes) = serde_json::to_vec(&kept) {
                let _ = settings::replace_private(&path(), &bytes);
            }
        });
    });
}

/// Gives it its place: a new one where it was the last time, one that is there where it is, as far as there is
/// room for another site's player. On the main thread.
fn settle(app: &AppHandle, win: &WebviewWindow, least: Pair, new: bool) {
    let left = || sys::read_at_most(&path(), 1024).and_then(|said| serde_json::from_slice::<Kept>(&said).ok());
    let kept = if new { left() } else { stands(win) };
    let _ = win.set_min_size(Some(tauri::LogicalSize::new(least.0, least.1)));
    let displays = buddy::displays(app);
    // The bubble, when the link was typed there, and the mascot.
    let bubble = app.get_webview_window(crate::talk::LABEL).filter(|_| crate::talk::is_open());
    let bubble = bubble.and_then(|win| {
        let Kept { at, size } = stands(&win)?;
        let k = if buddy::IN_POINTS { 1.0 } else { win.scale_factor().ok()? };
        Some((at, (size.0 * k, size.1 * k)))
    });
    let mascot = crate::stand::mascot().filter(|_| crate::presence::is_out());
    let others: Vec<(Pair, Pair)> = bubble.into_iter().chain(mascot).collect();
    let Some((at, size)) = place(kept, least, &displays, &others, buddy::IN_POINTS) else { return };
    if new || kept.is_none_or(|kept| kept != Kept { at, size }) {
        let _ = win.set_size(tauri::LogicalSize::new(size.0, size.1));
        let _ = win.set_position(buddy::position(at));
    }
}

/// Where it opens, and how large: as it was left, where the strip can be reached there, or else in the lower
/// right corner, beside what stands in it (`others`: place and size). Always wholly on the screen.
fn place(
    kept: Option<Kept>,
    least: Pair,
    displays: &[Display],
    others: &[(Pair, Pair)],
    points: bool,
) -> Option<(Pair, Pair)> {
    let unit = |d: &Display| if points { 1.0 } else { d.whole.scale };
    let on = |(x, y): Pair| {
        displays.iter().find(|d| {
            let a = d.whole;
            x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h
        })
    };
    let fits = |size: Pair, d: &Display| {
        let k = unit(d);
        (size.0.min(d.work.w / k).max(least.0), size.1.min(d.work.h / k).max(least.1))
    };
    let within = |v: f64, low: f64, high: f64| v.min(high).max(low);
    let strip = |k: Kept, d: &Display| (k.at.0 + k.size.0 * unit(d) / 2.0, k.at.1 + STRIP * unit(d) / 2.0);
    let known = kept.filter(|k| [k.at.0, k.at.1, k.size.0, k.size.1].iter().all(|n| n.is_finite()));
    if let Some((k, d)) = known.and_then(|k| displays.iter().find_map(|d| on(strip(k, d)).map(|d| (k, d)))) {
        let (size, a) = (fits(k.size, d), d.work);
        let (w, h) = (size.0 * unit(d), size.1 * unit(d));
        return Some(((within(k.at.0, a.x, a.x + a.w - w), within(k.at.1, a.y, a.y + a.h - h)), size));
    }
    let d = displays.first()?;
    let (size, a, k) = (fits((SIZE.0.max(least.0), SIZE.1.max(least.1)), d), d.work, unit(d));
    let (w, h, gap) = (size.0 * k, size.1 * k, GAP * k);
    let (right, bottom) = (a.x + a.w - gap, a.y + a.h - gap);
    // One after the other: beside the bubble it may still stand before the mascot.
    let right = others.iter().fold(right, |right, ((x, y), (wide, high))| {
        let meets = x + wide > right - w && *x < right && y + high > bottom - h && *y < bottom;
        if meets && x - gap - w >= a.x {
            x - gap
        } else {
            right
        }
    });
    Some(((right - w, bottom - h), size))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::buddy::Area;

    fn video(said: &str) -> Option<Video> {
        serde_json::from_str::<Video>(said).ok().filter(Video::is_sound)
    }
    fn address(said: &str) -> String {
        video(said).map_or_else(String::new, |v| v.address(v.at))
    }

    #[test]
    fn every_address_is_made_here_of_parts_that_were_looked_at() {
        for (said, address_of_it) in [
            (r#"{"site":"youtube","id":"jNQXAC9IVRw"}"#, "https://www.youtube.com/watch?v=jNQXAC9IVRw"),
            (
                r#"{"site":"youtube","id":"jNQXAC9IVRw","list":"PL_a-1","at":90}"#,
                "https://www.youtube.com/watch?v=jNQXAC9IVRw&list=PL_a-1&t=90s",
            ),
            (r#"{"site":"youtube","list":"PL_a-1"}"#, "https://www.youtube.com/playlist?list=PL_a-1"),
            (r#"{"site":"vimeo","id":"76979871","key":"8272103f6e"}"#, "https://vimeo.com/76979871/8272103f6e"),
            (r#"{"site":"vimeo","id":"76979871","at":12}"#, "https://vimeo.com/76979871#t=12s"),
            (r#"{"site":"twitch","id":"a_channel","channel":true}"#, "https://www.twitch.tv/a_channel"),
            (r#"{"site":"twitch","id":"1234567890","at":5}"#, "https://www.twitch.tv/videos/1234567890?t=5s"),
        ] {
            assert_eq!(address(said), address_of_it);
        }
        for wrong in [
            r#"{"site":"youtube"}"#,
            r#"{"site":"youtube","id":"short"}"#,
            r#"{"site":"youtube","id":"jNQXAC9IVR\""}"#,
            r#"{"site":"youtube","id":"jNQXAC9IVRw","list":"a&b=c"}"#,
            r#"{"site":"vimeo","id":"not-a-number"}"#,
            r#"{"site":"vimeo","id":"1/../../login"}"#,
            r#"{"site":"vimeo","id":"1","key":"a/b"}"#,
            r#"{"site":"twitch","id":"","channel":true}"#,
            r#"{"site":"twitch","id":"a_channel"}"#,
            r#"{"site":"elsewhere","id":"1"}"#,
            r#"{"site":"vimeo","id":"1","at":-5}"#,
        ] {
            assert_eq!(video(wrong), None, "{wrong}");
        }
    }

    #[test]
    fn the_page_lets_in_only_the_site_it_is_for() {
        for (said, scripts, frames) in [
            (
                r#"{"site":"youtube","id":"jNQXAC9IVRw"}"#,
                " https://www.youtube.com",
                "https://www.youtube-nocookie.com https://www.youtube.com",
            ),
            (r#"{"site":"vimeo","id":"76979871"}"#, " ", "https://player.vimeo.com"),
            (r#"{"site":"twitch","id":"1"}"#, " https://player.twitch.tv", "https://player.twitch.tv"),
        ] {
            let page = video(said).unwrap().page();
            let policy = page.lines().find(|line| line.contains("Content-Security-Policy")).unwrap();
            let nonce = policy.split("'nonce-").nth(1).unwrap().split('\'').next().unwrap();
            assert_eq!(nonce.len(), 32);
            let all = format!(
                "default-src 'none'; style-src 'nonce-{nonce}'; script-src 'nonce-{nonce}'{scripts}; frame-src {frames}"
            );
            assert!(policy.contains(&all), "{policy}");
            assert_eq!(page.matches(&format!("nonce=\"{nonce}\"")).count(), 2, "its style and its script");
            for name in ["{CODE}", "{WHAT}", "{WORDS}", "{LANG}", "{CLASS}", "{NONCE}", "{FRAMES}", "{SCRIPTS}"] {
                assert!(!page.contains(name), "{name} was left");
            }
            // Nothing that is filled in ends the script early.
            assert_eq!(page.matches("</script").count(), 1);
        }
        assert_ne!(nonce(), nonce());
    }

    #[test]
    fn its_page_is_from_an_address_made_of_the_apps_id() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(HOME, format!("https://{}/", conf["identifier"].as_str().unwrap()));
        let url = |address: &str| Url::parse(address).unwrap();
        assert!(is_home(&url(HOME)) && is_home(&url("about:blank")));
        for other in ["https://www.youtube.com/", "https://io.github.tahap0l.nobi.evil.example/", "data:text/html,x"] {
            assert!(!is_home(&url(other)), "{other}");
        }
    }

    #[test]
    fn what_the_page_says_is_read_as_a_strangers_word() {
        let report =
            read(r#"{"state":1,"at":3.5,"long":19,"rate":1.5,"rates":true,"name":"Me at\n the  zoo","by":"jawed"}"#);
        let report = report.unwrap();
        assert_eq!((report.state, report.at, report.long, report.rate), (1, 3.5, 19.0, 1.5));
        assert_eq!((report.name.as_str(), report.by.as_str()), ("Me at the zoo", "jawed"));
        for nonsense in ["", "Nobi", "[]", r#"{"state":"1"}"#, r#"{"state":1,"run":"rm -rf"}"#, r#"{"state":999}"#] {
            assert_eq!(read(nonsense), None, "{nonsense}");
        }
        let wild =
            read(&format!(r#"{{"at":-4,"long":1e300,"rate":900,"error":"15<b>3","name":"{}"}}"#, "a".repeat(900)));
        let wild = wild.unwrap();
        assert_eq!((wild.at, wild.long, wild.rate, wild.error.as_str()), (0.0, LONGEST, 1.0, "15b3"));
        assert_eq!(wild.name.len(), NAME_MOST);
    }

    fn watched(said: &str, ago: u64) -> Watched {
        let heard = Instant::now().checked_sub(Duration::from_secs(ago)).unwrap();
        Watched {
            video: video(r#"{"site":"youtube","id":"jNQXAC9IVRw"}"#).unwrap(),
            report: read(said).unwrap(),
            heard,
        }
    }

    #[test]
    fn it_is_a_player_like_the_others() {
        let film =
            watched(r#"{"state":1,"at":10,"long":200,"rate":2,"rates":true,"next":true,"name":"A","by":"B"}"#, 5);
        let p = film.as_player();
        assert_eq!(
            (p.source.as_str(), p.player.as_str(), p.title.as_str(), p.artist.as_str()),
            (SOURCE, "YouTube", "A", "B")
        );
        assert!(p.playing && p.can_toggle && p.can_seek && p.can_rate && p.can_next && !p.can_previous && p.video);
        assert_eq!(
            (p.position_ms.unwrap() / 100, p.duration_ms),
            (200, Some(200_000)),
            "it went on at twice the speed"
        );
        let over = watched(r#"{"state":1,"at":199,"long":200,"rate":1}"#, 60).as_player();
        assert_eq!(over.position_ms, over.duration_ms, "never past its end");
        // Before it has a name, and where it has no end.
        let new = watched(r#"{"state":-1}"#, 0).as_player();
        assert_eq!((new.title.as_str(), new.playing, new.can_seek, new.duration_ms), ("YouTube", false, false, None));
        assert!(watched(r#"{"state":3}"#, 0).as_player().playing, "waiting for more of it, it is still on");
        let shy = watched(r#"{"state":5,"long":62,"name":"A film","by":"Somebody"}"#, 0).as_player();
        assert!(!shy.playing && shy.can_toggle, "it hasn't begun by itself, and can be told to");
        assert_eq!((shy.title.as_str(), shy.artist.as_str()), ("A film", pick("It hasn't started.", "Başlamadı.")));
        let refused = watched(r#"{"state":1,"long":9,"error":"150"}"#, 0).as_player();
        assert!(!refused.playing && !refused.can_toggle && !refused.can_seek);
    }

    #[test]
    fn the_pages_hear_of_what_they_could_not_know() {
        let old = read(r#"{"state":1,"at":10,"rate":1,"name":"A"}"#).unwrap();
        let after = |said: &str, s: u64| is_news(&old, &read(said).unwrap(), Duration::from_secs(s));
        assert!(!after(r#"{"state":1,"at":15,"rate":1,"name":"A"}"#, 5), "time passes");
        assert!(!after(r#"{"state":1,"at":10,"rate":1,"name":"A","press":"drag","n":1}"#, 0));
        assert!(after(r#"{"state":1,"at":60,"rate":1,"name":"A"}"#, 5), "its bar was dragged");
        assert!(
            after(r#"{"state":2,"at":15,"rate":1,"name":"A"}"#, 5)
                && after(r#"{"state":1,"at":15,"rate":1,"name":"B"}"#, 5)
        );
    }

    fn screen(x: f64, scale: f64) -> Display {
        let whole = Area { x, y: 0.0, w: 1920.0 * scale, h: 1080.0 * scale, scale };
        Display { whole, work: Area { h: 1040.0 * scale, ..whole } }
    }
    const LEAST: Pair = (320.0, 228.0);

    #[test]
    fn it_opens_in_the_lower_right_corner_beside_the_mascot() {
        let one = [screen(0.0, 1.0)];
        assert_eq!(place(None, LEAST, &one, &[], false), Some(((1424.0, 726.0), SIZE)));
        let mascot = ((1780.0, 868.0), (124.0, 156.0));
        assert_eq!(place(None, LEAST, &one, &[mascot], false), Some(((1284.0, 726.0), SIZE)));
        let elsewhere = ((100.0, 868.0), (124.0, 156.0));
        assert_eq!(place(None, LEAST, &one, &[elsewhere], false), Some(((1424.0, 726.0), SIZE)));
        let bubble = ((1528.0, 500.0), (392.0, 380.0));
        assert_eq!(place(None, LEAST, &one, &[bubble, mascot], false), Some(((1032.0, 726.0), SIZE)), "beside both");
        assert_eq!(
            place(None, LEAST, &[screen(0.0, 2.0)], &[], false),
            Some(((2848.0, 1452.0), SIZE)),
            "twice as fine"
        );
        assert_eq!(place(None, (400.0, 328.0), &one, &[], false).unwrap().1, (480.0, 328.0), "Twitch wants it higher");
        assert_eq!(place(None, LEAST, &[], &[], false), None);
    }

    #[test]
    fn it_opens_where_it_was_left() {
        let two = [screen(0.0, 1.0), screen(1920.0, 1.0)];
        let kept = |x: f64, y: f64, w: f64, h: f64| Some(Kept { at: (x, y), size: (w, h) });
        assert_eq!(
            place(kept(2000.0, 100.0, 640.0, 388.0), LEAST, &two, &[], false),
            Some(((2000.0, 100.0), (640.0, 388.0)))
        );
        // Half out of the screen it comes back in; on one that is gone it begins anew.
        assert_eq!(
            place(kept(-200.0, 900.0, 640.0, 388.0), LEAST, &two, &[], false),
            Some(((0.0, 652.0), (640.0, 388.0)))
        );
        assert_eq!(
            place(kept(2000.0, 100.0, 640.0, 388.0), LEAST, &two[..1], &[], false),
            Some(((1424.0, 726.0), SIZE))
        );
        // Never smaller than its player may be, never larger than the screen, whatever stands in the file.
        assert_eq!(place(kept(10.0, 10.0, 1.0, 1.0), LEAST, &two, &[], false), Some(((10.0, 10.0), LEAST)));
        assert_eq!(
            place(kept(0.0, 0.0, 9e9, 9e9), LEAST, &two, &[], false),
            None.or(place(None, LEAST, &two, &[], false))
        );
        assert_eq!(
            place(kept(f64::NAN, 0.0, 500.0, 300.0), LEAST, &two, &[], false),
            place(None, LEAST, &two, &[], false)
        );
    }
}
