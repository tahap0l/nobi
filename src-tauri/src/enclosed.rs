//! What goes along with a message to a session that runs: pictures and files that the user has laid into the box on its
//! page, by the + there, by dropping or pasting them, or from the mascot's bubble.
//!
//! What was taken of the screen or pasted lies in Nobi's own folder, for its user alone, until the session is over or a
//! day has gone by. A file that was picked or dropped stays where it is. The page knows each by a number, its name and
//! what it is, as the launcher's (`launch/files.rs`). Where it lies it hears only in a text that it is to put on the
//! clipboard, and it can't name a file by that.
//!
//! Its agent is told the path, in the launcher's words for that agent (`files::words_on_the_way`). What the user wrote
//! and what was told are two things: the page shows the first, also where the agent's own event brings the second back.

use std::collections::{HashMap, VecDeque};
use std::path::PathBuf;
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};
use tauri::ipc::Response;
use tauri::{AppHandle, Emitter};

use crate::far::Here;
use crate::i18n::{both, pick, told, Both};
use crate::later::Later;
use crate::launch::files::{self, Given, Pasted, Place, Shown, What};
use crate::launch::who::{self, Agent};
use crate::picture_head::{self, No};
use crate::{agents, island, settings, tell, worktrees};

/// So many messages that had something with them are remembered: what belonged to an older one goes after its day.
const MOST_GONE: usize = 64;
/// A picture the page is given to show: what a camera makes, and no more.
const MOST_SHOWN: u64 = 50 << 20;

/// What the page shows of a message that was a picture and no word.
const PICTURE: Both = both("Picture", "Resim");

#[derive(Default)]
struct Desk {
    /// What lies in the boxes, by session, in the order it came.
    boxes: HashMap<String, Vec<Given>>,
    /// The session whose page is open: what is dropped on the island is for it.
    open: Option<String>,
    /// What has gone along, the last one last.
    went: VecDeque<Went>,
}

/// What has gone along with a message.
struct Went {
    /// The message's number.
    id: u64,
    session: String,
    /// It went on the clipboard: whether anybody has read it nobody knows.
    by_hand: bool,
    /// What the user wrote, and what its agent was told.
    wrote: String,
    told: String,
    /// The part of that which names the files.
    words: String,
    files: Vec<Given>,
    copies: Option<Copies>,
}

static DESK: LazyLock<Mutex<Desk>> = LazyLock::new(Mutex::default);

fn desk() -> MutexGuard<'static, Desk> {
    DESK.lock().unwrap_or_else(PoisonError::into_inner)
}

fn dir() -> PathBuf {
    settings::local_dir().join("enclosed")
}

/// The session's agent, where it is one that Nobi knows how to tell of a file.
fn agent_of(session: &str) -> Option<&'static Agent> {
    who::by_id(&agents::connection_of(&tell::agent_of(session)?))
}

/// Whose box is open now, for what is dropped on the island.
pub fn wanted() -> Option<String> {
    desk().open.clone()
}

fn shown(session: &str) -> Vec<Shown> {
    desk().boxes.get(session).map(|its| its.iter().map(Shown::of).collect()).unwrap_or_default()
}

/// The page hears what lies in the session's box now.
fn say(app: &AppHandle, session: &str) {
    let _ = app.emit_to(island::WINDOW_LABEL, "session-files", json!({ "session": session, "files": shown(session) }));
}

fn lay(app: &AppHandle, session: &str, came: Vec<Given>) {
    let (mut desk, all) = (desk(), came.clone());
    let its = desk.boxes.entry(session.to_string()).or_default();
    files::add(its, came);
    // So many go along, and no more: nobody knows of the others.
    all.iter().filter(|one| !its.iter().any(|lies| lies.is(one.id()))).for_each(Given::let_go);
    drop(desk);
    say(app, session);
}

/// What has gone from where it lay is out of the box, too. Nobody waits for the desk meanwhile: a file may lie on a slow
/// drive. False: all of it is there.
fn lost_some(session: &str) -> bool {
    let its = desk().boxes.get(session).cloned().unwrap_or_default();
    let gone: Vec<Given> = its.into_iter().filter(|one| !one.path.exists()).collect();
    if let Some(its) = desk().boxes.get_mut(session) {
        its.retain(|one| !gone.iter().any(|gone| gone.is(one.id())));
    }
    !gone.is_empty()
}

fn lies_there(session: &str, id: &str) -> bool {
    desk().boxes.get(session).is_some_and(|its| its.iter().any(|one| one.is(id)))
}

/// These were dropped on the session's page, or picked for it.
pub fn take(app: &AppHandle, session: String, paths: Vec<PathBuf>) {
    let app = app.clone();
    // Beside the main thread: a file may lie on a slow drive.
    std::thread::spawn(move || {
        let came = paths.into_iter().filter_map(|path| files::new(path, false)).collect();
        lay(&app, &session, came);
    });
}

// ── What the page asks for ───────────────────────────────────────────────────

/// The page of this session is open, or that of none. Says what lies in its box; None where its agent takes nothing.
#[tauri::command(async)]
pub fn session_files(session: Option<Here>) -> Option<Vec<Shown>> {
    let session = session.filter(|session| agent_of(session).is_some());
    desk().open = session.as_ref().map(String::from);
    let session = session?;
    lost_some(&session);
    Some(shown(&session))
}

/// The system's picker. It comes back once that is closed.
#[tauri::command]
pub async fn session_files_pick(app: AppHandle, session: Here) {
    let title = pick("Files for the agent", "Ajan için dosyalar");
    take(&app, session.into(), crate::picker::choose(&app, title, crate::picker::What::Files, None).await);
}

/// What came of a paste: words, which belong into the message itself, or a picture or a file, by its number.
#[derive(Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Came {
    Words(String),
    Id(String),
}

/// Something was pasted there, or a picture of the screen is done (`files::pasted`).
#[tauri::command(async)]
pub fn session_files_paste(
    app: AppHandle,
    session: Here,
    name: Option<String>,
    base64: Option<String>,
) -> Option<Came> {
    match files::pasted(&app, &dir(), name, base64)? {
        Pasted::Words(text) => Some(Came::Words(text)),
        Pasted::Files(paths) => {
            take(&app, session.into(), paths);
            None
        }
        Pasted::Kept(one) => {
            let id = one.id().to_string();
            lay(&app, &session, vec![one]);
            lies_there(&session, &id).then_some(Came::Id(id))
        }
    }
}

/// The picture on the mascot's line is for the agent of this session, with the `line` that stood beside it
/// (`src/talk/send-to.ts`). It comes into the box on the session's page; the island does the rest, and only it can: it
/// sends it with that line, or opens the page. False: nobody can tell that agent of it.
#[tauri::command(async)]
pub fn session_given(app: AppHandle, session: Here, name: String, base64: String, line: String) -> bool {
    if agent_of(&session).is_none() {
        return false;
    }
    let Some(Pasted::Kept(one)) = files::pasted(&app, &dir(), Some(name), Some(base64)) else { return false };
    let id = one.id().to_string();
    lay(&app, &session, vec![one]);
    if !lies_there(&session, &id) {
        return false;
    }
    let given = json!({ "session": session, "id": id, "line": tell::clean(&line) });
    app.emit_to(island::WINDOW_LABEL, "session-given", given).is_ok()
}

/// A picture that came from the phone (`phone/bench.rs`), for the agent of this session. Its number in the box; None:
/// nobody can tell that agent of it.
pub fn brought(app: &AppHandle, session: &Here, bytes: &[u8]) -> Option<String> {
    agent_of(session)?;
    let ending = match picture_head::passes(bytes).ok()?.mime {
        "image/png" => "png",
        "image/gif" => "gif",
        "image/webp" => "webp",
        _ => "jpg",
    };
    let path = files::keep(&dir(), &format!("phone.{ending}"), bytes).ok()?;
    keeps(app);
    let one = files::new(path, true)?;
    let id = one.id().to_string();
    lay(app, session, vec![one]);
    lies_there(session, &id).then_some(id)
}

/// One of them stays here after all.
#[tauri::command(async)]
pub fn session_files_drop(app: AppHandle, session: Here, id: String) {
    let gone = out_of(&mut desk(), &session, &id);
    if let Some(gone) = gone {
        gone.let_go();
    }
    say(&app, &session);
}

fn out_of(desk: &mut Desk, session: &str, id: &str) -> Option<Given> {
    let its = desk.boxes.get_mut(session)?;
    its.iter().position(|one| one.is(id)).map(|at| its.remove(at))
}

/// The user has drawn on one of the pictures: this stands in its place now. What was there stays as it was where it is
/// the user's own file. Returns its number.
#[tauri::command(async)]
pub fn session_files_mark(app: AppHandle, session: Here, id: String, base64: String, mime: String) -> Option<String> {
    let before = desk().boxes.get(&*session)?.iter().find(|one| one.is(&id)).map(Given::name)?;
    let name = marked(&before, &mime);
    let Some(Pasted::Kept(one)) = files::pasted(&app, &dir(), Some(name), Some(base64)) else { return None };
    let number = one.id().to_string();
    let old = {
        let mut desk = desk();
        let place = desk.boxes.get_mut(&*session).and_then(|its| its.iter_mut().find(|one| one.is(&id)));
        match place {
            Some(place) => std::mem::replace(place, one),
            // It was taken out meanwhile.
            None => {
                one.let_go();
                return None;
            }
        }
    };
    old.let_go();
    say(&app, &session);
    Some(number)
}

/// `screenshot.png` → `screenshot-marked.png`, and no more than once.
fn marked(name: &str, mime: &str) -> String {
    let stem = name.rsplit_once('.').map_or(name, |(stem, _)| stem);
    let ending = if mime == "image/jpeg" { "jpg" } else { "png" };
    format!("{}-marked.{ending}", stem.strip_suffix("-marked").unwrap_or(stem))
}

/// A picture that lies in the box, for the page to show. Why not, where it can't: it goes along all the same.
#[tauri::command(async)]
pub fn session_files_picture(session: Here, id: String) -> Result<Response, No> {
    let path = {
        let desk = desk();
        let its = desk.boxes.get(&*session).and_then(|its| its.iter().find(|one| one.is(&id)));
        its.filter(|one| one.what == What::Picture).map(|one| one.path.clone()).ok_or(No::Gone)?
    };
    picture_head::shown(&path, MOST_SHOWN).map(|(_, bytes)| Response::new(bytes))
}

// ── On its way ───────────────────────────────────────────────────────────────

/// A message and what goes along with it.
pub struct Letter {
    pub session: String,
    /// What the user wrote.
    pub wrote: String,
    files: Vec<Given>,
    agent: Option<&'static Agent>,
    /// Where that agent works.
    folder: PathBuf,
    /// The words for its files where it is handed over, and where it stands in its agent's own box: each made once, as
    /// files may be copied for it.
    ways: [Mutex<Option<Named>>; 2],
}

struct Named {
    words: String,
    /// Where copies were put in its project for that, and when.
    copies: Option<Copies>,
}

type Copies = (PathBuf, u64);

impl Letter {
    /// Of the files that lie in the session's box these go along. Errors are codes the page turns into words.
    pub fn new(session: &str, text: &str, ids: &[String]) -> Result<Self, &'static str> {
        let wrote = tell::clean(text);
        let (files, agent) = if ids.is_empty() {
            (Vec::new(), None)
        } else {
            let its = desk().boxes.get(session).cloned().unwrap_or_default();
            let files: Vec<Given> = its.into_iter().filter(|one| ids.iter().any(|id| one.is(id))).collect();
            if files.len() < ids.len() || files.iter().any(|one| !one.path.exists()) {
                return Err("file_gone");
            }
            (files, Some(agent_of(session).ok_or("file_gone")?))
        };
        if wrote.is_empty() && files.is_empty() {
            return Err("empty");
        }
        let folder = tell::folder_of(session).unwrap_or_default();
        Ok(Self { session: session.into(), wrote, files, agent, folder, ways: Default::default() })
    }

    pub fn has_files(&self) -> bool {
        !self.files.is_empty()
    }

    fn way(&self, in_its_box: bool) -> MutexGuard<'_, Option<Named>> {
        self.ways[usize::from(in_its_box)].lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// The words for its files, behind what the user wrote. None without any.
    pub fn words(&self, in_its_box: bool) -> String {
        self.way(in_its_box).get_or_insert_with(|| self.name(in_its_box)).words.clone()
    }

    fn name(&self, in_its_box: bool) -> Named {
        let Some(agent) = self.agent else { return Named { words: String::new(), copies: None } };
        let made = crate::audit::now_ms();
        let copies = (!self.folder.as_os_str().is_empty() && files::needs_a_place(agent, &self.files, in_its_box))
            .then(|| worktrees::place_for_files(&self.folder, false))
            .flatten();
        let place = Place { folder: self.folder.clone(), moved: None, copies };
        let words = files::words_on_the_way(agent, &self.files, &place, in_its_box).join(" ");
        let copies = place.copies.filter(|copies| copies.is_dir());
        if let Some(copies) = &copies {
            worktrees::brought(copies);
        }
        Named { words, copies: copies.map(|copies| (copies, made)) }
    }

    /// The whole of it as its agent gets it: where it stands `in_its_box`, typed there or pasted by the user, or handed
    /// over any other way.
    pub fn told(&self, in_its_box: bool) -> String {
        let whole = tell::with(&self.wrote, &self.words(in_its_box));
        // Right behind a mention Claude Code offers files, and would take Enter for the pick of one.
        if in_its_box && self.has_files() {
            whole + " "
        } else {
            whole
        }
    }

    /// It has gone as message `id`: what went along is in the box no longer. `by_hand`: it waits on the clipboard.
    pub fn went(&self, app: &AppHandle, id: u64, in_its_box: bool, by_hand: bool) {
        if self.has_files() {
            self.leaves(id, in_its_box, by_hand);
            say(app, &self.session);
        }
    }

    fn leaves(&self, id: u64, in_its_box: bool, by_hand: bool) {
        let (words, told) = (self.words(in_its_box), self.told(in_its_box));
        let copies = self.way(in_its_box).as_mut().and_then(|way| way.copies.take());
        let (session, wrote, files) = (self.session.clone(), self.wrote.clone(), self.files.clone());
        let mut desk = desk();
        if let Some(its) = desk.boxes.get_mut(&*session) {
            its.retain(|one| !files.iter().any(|gone| gone.is(one.id())));
        }
        desk.went.push_back(Went { id, session, by_hand, wrote, told, words, files, copies });
        let extra = desk.went.len().saturating_sub(MOST_GONE);
        desk.went.drain(..extra);
    }
}

/// Copies for a way that came to nothing are in nobody's words.
impl Drop for Letter {
    fn drop(&mut self) {
        for way in &self.ways {
            let named = way.lock().unwrap_or_else(PoisonError::into_inner).take();
            if let Some(copies) = named.and_then(|named| named.copies) {
                no_copies(&copies);
            }
        }
    }
}

fn no_copies((folder, at): &Copies) {
    if worktrees::nobody_wrote_in(folder, *at) {
        let _ = std::fs::remove_dir_all(folder);
    }
}

/// A message wasn't read: what went along with it lies in the box again. `which`: the one it is.
fn back(app: &AppHandle, session: &str, which: impl Fn(&Went) -> bool) -> Option<String> {
    let went = {
        let mut desk = desk();
        let at = desk.went.iter().position(|went| went.session == session && which(went))?;
        desk.went.remove(at)?
    };
    if let Some(copies) = &went.copies {
        no_copies(copies);
    }
    lay(app, session, went.files);
    Some(went.wrote)
}

/// The same of message `id`. `taken`: nobody has read it; else only one that the user was to paste comes back. False: it
/// stays gone, or had nothing with it.
pub fn came_back(app: &AppHandle, session: &str, id: u64, taken: bool) -> bool {
    back(app, session, |went| went.id == id && (taken || went.by_hand)).is_some()
}

/// The same of message `id`, which nobody has read: the numbers of what lies in the box again.
pub fn taken_back(app: &AppHandle, session: &str, id: u64) -> Option<Vec<String>> {
    let its = |desk: &Desk| {
        desk.went.iter().find(|went| went.session == session && went.id == id).map(|went| went.files.clone())
    };
    let files = its(&desk())?;
    back(app, session, |went| went.id == id)?;
    Some(files.iter().map(|one| one.id().to_string()).collect())
}

/// The same of the message that was told as `told`. Returns what the user wrote of it.
pub fn lost(app: &AppHandle, session: &str, told: String) -> String {
    back(app, session, |went| went.told == told).unwrap_or(told)
}

/// What the user asked, as the page shows it: without the words that name a file to an agent.
pub fn unnamed(event: &mut Value) {
    let (session, prompt) = (event["session_id"].as_str(), event["prompt"].as_str());
    let (Some(session), Some(prompt)) = (session, prompt.filter(|prompt| !prompt.is_empty())) else { return };
    let desk = desk();
    let its = desk.went.iter().rev().filter(|went| went.session == session);
    let Some(rest) = its.filter_map(|went| without(prompt, &went.words)).next() else { return };
    let rest = if rest.is_empty() { told(PICTURE).to_string() } else { rest };
    event["prompt"] = json!(rest);
}

fn without(prompt: &str, words: &str) -> Option<String> {
    let at = prompt.find(words).filter(|_| !words.is_empty())?;
    let (before, after) = (&prompt[..at], &prompt[at + words.len()..]);
    Some(format!("{}{after}", before.trim_end()).trim().to_string())
}

// ── It is over ───────────────────────────────────────────────────────────────

/// The session has ended: nothing that was kept for it stays.
pub fn over(session: &str) {
    let (its, went) = {
        let mut desk = desk();
        if desk.open.as_deref() == Some(session) {
            desk.open = None;
        }
        let its = desk.boxes.remove(session).unwrap_or_default();
        let (went, stays) = std::mem::take(&mut desk.went).into_iter().partition(|went| went.session == session);
        desk.went = stays;
        (its, went)
    };
    let went: VecDeque<Went> = went;
    if its.is_empty() && went.is_empty() {
        return;
    }
    // Beside whoever brought the event: others wait behind it.
    std::thread::spawn(move || {
        its.iter().chain(went.iter().flat_map(|went| &went.files)).for_each(Given::let_go);
        went.iter().filter_map(|went| went.copies.as_ref()).for_each(no_copies);
    });
}

/// Nothing that Nobi keeps for it stays longer than its day, however long Nobi runs: as long as there is anything, it is
/// looked at every hour.
static HOURLY: Later = Later::new("enclosed", Duration::from_secs(3600), tidy);

/// Something has come that goes in a day.
pub fn keeps(app: &AppHandle) {
    HOURLY.poke(app);
}

/// What is older than a day goes, also from a time before this start; and so does what was pasted for the launcher.
pub fn tidy(app: &AppHandle) {
    let kept = [dir(), settings::local_dir().join("launch")];
    if kept.iter().filter(|kept| files::sweep(kept)).count() > 0 {
        keeps(app);
    }
    let sessions: Vec<String> = desk().boxes.keys().cloned().collect();
    sessions.iter().filter(|session| lost_some(session)).for_each(|session| say(app, session));
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;

    /// A session of `agent` that works in `folder`, with these files in its box.
    fn session(name: &str, agent: &str, folder: &Path, files: &[&Path]) -> Vec<String> {
        tell::heard(name, agent, "PreToolUse", true);
        tell::works_in(&name.into(), &(&*folder.to_string_lossy()).into());
        let its: Vec<Given> = files.iter().filter_map(|path| files::new(path.to_path_buf(), false)).collect();
        let ids = its.iter().map(|one| one.id().to_string()).collect();
        desk().boxes.insert(name.into(), its);
        ids
    }

    struct Bench(PathBuf);

    impl Bench {
        fn new(name: &str) -> Self {
            let at = std::env::temp_dir().join(format!("nobi-enclosed-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&at);
            std::fs::create_dir_all(at.join("shop")).unwrap();
            Self(std::fs::canonicalize(at).unwrap())
        }
        fn file(&self, path: &str) -> PathBuf {
            let at = self.0.join(path);
            std::fs::create_dir_all(at.parent().unwrap()).unwrap();
            std::fs::write(&at, path).unwrap();
            at
        }
    }

    impl Drop for Bench {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    /// As `Letter::went`, without a page to hear of it.
    fn gone(letter: &Letter, id: u64, in_its_box: bool) {
        letter.leaves(id, in_its_box, false);
    }

    #[test]
    fn a_picture_goes_along_and_the_page_sees_what_was_written() {
        let (bench, s) = (Bench::new("along"), "enclosed-1");
        let (shot, plan) = (bench.file("desk/shot.png"), bench.file("desk/my plan.md"));
        let ids = session(s, "", &bench.0.join("shop"), &[&shot, &plan]);
        let letter = Letter::new(s, "  Make it like this\u{7} ", &ids).unwrap();
        assert_eq!(letter.wrote, "Make it like this");
        let named = format!("\"{}\" \"{}\"", shot.display(), plan.display());
        assert_eq!(letter.told(false), format!("Make it like this {named}"));
        if cfg!(unix) {
            // Typed into Claude Code's own box it is a mention, and the space keeps Enter from picking a file there.
            assert_eq!(letter.told(true), format!("Make it like this @{} @\"{}\" ", shot.display(), plan.display()));
        }
        gone(&letter, 7, false);
        assert!(shown(s).is_empty(), "the next message begins with nothing");

        // Its own event brings it back with the paths.
        let mut event = json!({ "session_id": s, "prompt": letter.told(false) });
        unnamed(&mut event);
        assert_eq!(event["prompt"], "Make it like this");
        let mut others = json!({ "session_id": "enclosed-other", "prompt": letter.told(false) });
        unnamed(&mut others);
        assert_eq!(others["prompt"], letter.told(false), "another session's prompt is as it was");

        over(s);
        let mut event = json!({ "session_id": s, "prompt": letter.told(false) });
        unnamed(&mut event);
        assert_eq!(event["prompt"], letter.told(false), "nothing is remembered of a session that is over");
        tell::heard(s, "", "SessionEnd", false);
    }

    #[test]
    fn a_picture_alone_is_a_message() {
        let (bench, s) = (Bench::new("alone"), "enclosed-2");
        let ids = session(s, "", &bench.0.join("shop"), &[&bench.file("shot.png")]);
        let letter = Letter::new(s, " ", &ids).unwrap();
        assert!(!letter.told(false).starts_with('/'), "that would be a command: {}", letter.told(false));
        gone(&letter, 8, false);
        let mut event = json!({ "session_id": s, "prompt": letter.told(false) });
        unnamed(&mut event);
        assert_eq!(event["prompt"], told(PICTURE));
        assert_eq!(Letter::new(s, " ", &[]).err(), Some("empty"));
        over(s);
        tell::heard(s, "", "SessionEnd", false);
    }

    /// What its hooks hand it an agent opens by itself, and would have to ask for anything outside of its project.
    #[test]
    fn a_copy_in_the_project_goes_with_the_message_it_was_for() {
        let (bench, s) = (Bench::new("copies"), "enclosed-5");
        let shop = bench.0.join("shop");
        let git = std::process::Command::new("git").args(["init", "-q"]).arg(&shop).status();
        assert!(git.is_ok_and(|status| status.success()));
        let shot = bench.file("desk/shot.png");
        let copies = || std::fs::read_dir(shop.join(".nobi/files")).map_or(0, |all| all.flatten().count());

        let ids = session(s, "", &shop, &[&shot]);
        let letter = Letter::new(s, "x", &ids).unwrap();
        letter.told(true);
        assert_eq!(copies(), 0, "a mention brings the file from where it is");
        let told = letter.told(false);
        assert!(told.contains("shop/.nobi/files/") || told.contains("files\\"), "{told}");
        assert!(copies() == 1 && letter.told(false) == told, "once, however often it is asked");
        drop(letter);
        assert_eq!(copies(), 0, "nobody was told of it");

        let letter = Letter::new(s, "x", &ids).unwrap();
        let _ = letter.told(false);
        gone(&letter, 9, true);
        drop(letter);
        assert_eq!(copies(), 0, "it went another way");

        let ids = session(s, "", &shop, &[&shot]);
        let letter = Letter::new(s, "x", &ids).unwrap();
        let _ = letter.told(false);
        gone(&letter, 10, false);
        drop(letter);
        assert_eq!(copies(), 1, "its agent is about to open it");
        over(s);
        let until = std::time::Instant::now() + std::time::Duration::from_secs(5);
        while copies() > 0 && std::time::Instant::now() < until {
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        assert!(copies() == 0 && shot.exists(), "over, and the user's own file is where it was");
        tell::heard(s, "", "SessionEnd", false);
    }

    #[test]
    fn only_what_lies_in_the_box_goes_along() {
        let (bench, s) = (Bench::new("box"), "enclosed-3");
        let (shot, other) = (bench.file("shot.png"), bench.file("other.png"));
        let ids = session(s, "Codex", &bench.0.join("shop"), &[&shot, &other]);
        let named = |ids: &[String]| Letter::new(s, "x", ids).map(|letter| letter.files.len());
        assert_eq!(named(&ids[1..]), Ok(1), "what came meanwhile stays for the next one");
        assert_eq!(named(&["/etc/passwd".into()]), Err("file_gone"), "a path is nobody's number");
        std::fs::remove_file(&shot).unwrap();
        assert_eq!(named(&ids), Err("file_gone"));
        // Nobody knows how this one is told of a file.
        let ids = session("enclosed-4", "Somebody Else", &bench.0, &[&other]);
        assert_eq!(Letter::new("enclosed-4", "x", &ids).err(), Some("file_gone"));
        assert!(session_files(Some("enclosed-4".into())).is_none() && wanted().is_none());
        assert_eq!(session_files(Some(s.into())).map(|its| its.len()), Some(1), "the one that is still there");
        assert_eq!(wanted().as_deref(), Some(s));
        session_files(None);
        assert_eq!(wanted(), None);
        for s in [s, "enclosed-4"] {
            over(s);
            tell::heard(s, "", "SessionEnd", false);
        }
    }

    #[test]
    fn one_that_was_drawn_on_says_so_in_its_name() {
        for (name, mime, now) in [
            ("screenshot.png", "image/png", "screenshot-marked.png"),
            ("screenshot-marked.png", "image/png", "screenshot-marked.png"),
            ("photo.webp", "image/jpeg", "photo-marked.jpg"),
            ("photo", "image/png", "photo-marked.png"),
        ] {
            assert_eq!(marked(name, mime), now);
        }
    }

    #[test]
    fn the_words_for_a_file_are_taken_out_wherever_they_stand() {
        let words = "\"/a/b c.png\"";
        assert_eq!(without("Look \"/a/b c.png\"", words).as_deref(), Some("Look"));
        assert_eq!(without("Look \"/a/b c.png\" at the head", words).as_deref(), Some("Look at the head"));
        assert_eq!(without(words, words).as_deref(), Some(""));
        assert_eq!((without("Look", words), without("Look", "")), (None, None));
    }
}
