//! What is done here for whoever works from the phone (`work.rs`), each thing in the way the island has for it: what goes
//! to a session (`lib.rs`, `on_its_way`), what starts an agent (`launch.rs`), what stops one (`pipe.rs`). And what only the
//! island's page knows is asked of it, at that moment.

use std::collections::HashMap;
use std::future::Future;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::de::DeserializeOwned;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::oneshot;

use super::work::{Bench, Changed, Did, Habit, Known, Later, Letter, Reply, Shut, Went, Wish};
use crate::audit::{self, Entry};
use crate::far::{self, Here};
use crate::i18n::pick;
use crate::pipe::{self, Response};
use crate::{agents, bounds, dictate, enclosed, island, launch, made, picture_head, planned, tell, worktrees, Shared};

/// The island's page is asked, and this long is waited for it.
const ANSWERS: Duration = Duration::from_secs(3);
/// A terminal opens once nobody has touched anything for a while, or not at all.
const A_PAUSE: Duration = Duration::from_secs(60);

pub struct App(pub AppHandle);

// ── What the page knows ───────────────────────────────────────────────────────

static ASKED: LazyLock<Mutex<HashMap<u64, oneshot::Sender<Value>>>> = LazyLock::new(Mutex::default);
static NEXT: AtomicU64 = AtomicU64::new(1);

fn asked() -> MutexGuard<'static, HashMap<u64, oneshot::Sender<Value>>> {
    ASKED.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The page's answer to question `ask` (`src/island/phone.ts`).
pub fn told(ask: u64, tells: Value) {
    if let Some(waits) = asked().remove(&ask) {
        let _ = waits.send(tells);
    }
}

/// None: nobody answers, or something else than what was asked.
async fn ask<T: DeserializeOwned>(app: &AppHandle, mut what: Value) -> Option<T> {
    let number = NEXT.fetch_add(1, Ordering::Relaxed);
    let (tx, rx) = oneshot::channel();
    asked().insert(number, tx);
    what["ask"] = json!(number);
    let _ = app.emit_to(island::WINDOW_LABEL, "phone-asks", what);
    let told = tokio::time::timeout(ANSWERS, rx).await.ok().and_then(Result::ok);
    asked().remove(&number);
    serde_json::from_value(told?).ok()
}

/// The project a folder of this computer belongs to.
async fn place_of(folder: &str) -> Option<worktrees::Place> {
    worktrees::launch_place(Here::named(folder)?).await
}

/// What was chosen for the project this folder belongs to.
fn habit<'a>(habits: &'a [(String, Habit)], home: &str) -> Option<&'a Habit> {
    habits.iter().find(|(its, _)| its == home).map(|(_, habit)| habit)
}

// ── What is done ──────────────────────────────────────────────────────────────

/// What the history says of it.
fn entry_of(did: &Did) -> Entry {
    let (session, tool, target) = match did {
        Did::Told { session, text, picture, .. } => {
            let what = if *picture { pick("Picture", "Resim") } else { pick("Message", "Mesaj") };
            (session.as_str(), what, text.as_str())
        }
        Did::Stopped { session } => (session.as_str(), pick("Stop", "Durdur"), ""),
        Did::Started { wish, .. } => ("", pick("Start", "Başlat"), wish.task.as_str()),
        Did::Answered { session, text } => (session.as_str(), pick("Answer", "Cevap"), text.as_str()),
    };
    let folder = tell::folder_of(session).map(|folder| folder.to_string_lossy().into_owned());
    let (cwd, agent) = match did {
        Did::Started { wish, name } => (wish.folder.clone(), name.clone()),
        _ => (
            folder.or_else(|| far::place_of(session)).unwrap_or_default(),
            audit::agent_named(&tell::agent_of(session).unwrap_or_default()),
        ),
    };
    Entry {
        ts: audit::now_ms(),
        id: pipe::next_id(),
        session: session.into(),
        project: pipe::folder_name(&cwd),
        cwd,
        tool: tool.into(),
        target: target.into(),
        level: "low".into(),
        decision: audit::FROM_PHONE.into(),
        by: "phone".into(),
        agent,
        ..Entry::default()
    }
}

/// What the island is told of it, to show for a moment (`src/island/phone.ts`).
fn news_of(did: &Did) -> Value {
    match did {
        Did::Told { session, text, picture, id } => {
            json!({ "what": "told", "session": session, "text": text, "picture": picture, "id": id })
        }
        Did::Stopped { session } => json!({ "what": "stopped", "session": session }),
        Did::Started { wish, name } => {
            json!({ "what": "started", "name": name, "project": pipe::folder_name(&wish.folder) })
        }
        // Its card says so.
        Did::Answered { .. } => Value::Null,
    }
}

/// Something goes to a session from the phone, on its `way`. Before its agent can hear of it the session is one the phone
/// has spoken to, so that whatever comes of it is asked about here from the first call on; it isn't where nothing of it
/// got there.
pub(super) async fn marked(session: &str, cwd: &str, way: impl Future<Output = Went>) -> Went {
    let was = bounds::is_from_phone(session);
    bounds::from_phone(session, cwd);
    let went = way.await;
    if !was && matches!(went, Went::TooMany | Went::Nowhere) {
        bounds::never_told(session);
    }
    went
}

impl App {
    fn emit(&self, news: &Value) {
        if !news.is_null() {
            let _ = self.0.emit_to(island::WINDOW_LABEL, "phone-did", news);
        }
    }

    async fn tells(&self, session: &str, letter: &Letter) -> Went {
        let here = Here::named(session);
        let files = match &letter.picture {
            None => Vec::new(),
            Some(bytes) => match here.as_ref().and_then(|here| enclosed::brought(&self.0, here, bytes)) {
                Some(id) => vec![id],
                None => return Went::Nowhere,
            },
        };
        let way = async {
            match crate::on_its_way(session.into(), letter.text.clone(), files.clone(), false).await {
                Ok((its, Ok(told))) => {
                    its.went(&self.0, told.id.unwrap_or_else(tell::number), told.in_its_box, false);
                    match (told.way, told.id) {
                        ("queued", Some(id)) => Went::Waits(id),
                        ("filled", _) => Went::Stands,
                        _ => Went::Has,
                    }
                }
                // It may be there by now: nobody says it a second time.
                Ok((_, Err("unsure"))) => Went::Stands,
                Ok((_, Err("too_many"))) => Went::TooMany,
                _ => Went::Nowhere,
            }
        };
        let cwd = tell::folder_of(session).map(|folder| folder.to_string_lossy().into_owned()).unwrap_or_default();
        let went = marked(session, &cwd, way).await;
        if let (Went::TooMany | Went::Nowhere, Some(here)) = (&went, here) {
            for id in files {
                enclosed::session_files_drop(self.0.clone(), here.clone(), id);
            }
        }
        went
    }

    async fn starts(&self, wish: Wish, habits: Vec<(String, Habit)>) -> Result<u64, String> {
        let app = self.0.clone();
        let is_free = tauri::async_runtime::spawn_blocking(move || {
            let until = std::time::Instant::now() + A_PAUSE;
            loop {
                if planned::is_a_moment(&crate::current(&app)) {
                    return true;
                }
                if std::time::Instant::now() >= until {
                    return false;
                }
                std::thread::sleep(Duration::from_secs(1));
            }
        });
        if !is_free.await.unwrap_or(false) {
            return Err(pick(
                "Somebody is at the computer just now, so nothing was started.",
                "Şu an bilgisayar kullanılıyor, başlatılmadı.",
            )
            .into());
        }
        let place = place_of(&wish.folder).await.filter(|_| wish.tree);
        // Files with settings come along only where its user has said so here before, of each of them.
        let settings = place.is_some_and(|place| {
            let along = habit(&habits, &place.home).map(|habit| habit.along.as_slice()).unwrap_or_default();
            !place.settings.is_empty() && place.settings.iter().all(|name| along.contains(name))
        });
        let wish = launch::Wish {
            folder: wish.folder,
            prompt: wish.task,
            agent: wish.agent,
            tree: wish.tree,
            along: worktrees::Along { settings, changes: false },
            bounds: bounds::Bounds::default(),
            phone: true,
        };
        launch::from_phone(&self.0, wish).await
    }
}

impl Bench for App {
    fn is_on(&self) -> bool {
        let shared = self.0.state::<Shared>();
        let settings = shared.settings.lock().unwrap_or_else(PoisonError::into_inner);
        settings.phone_approvals && settings.phone_work
    }

    fn shut(&self, why: Shut) {
        let mut settings = crate::current(&self.0);
        settings.phone_work = false;
        crate::store(&self.0, settings);
        self.emit(&json!({ "what": if why == Shut::Flood { "flood" } else { "closed" } }));
    }

    fn known(&self) -> Later<'_, Option<Known>> {
        Box::pin(ask(&self.0, json!({ "what": "desk" })))
    }

    fn changes(&self, session: String) -> Later<'_, Option<Vec<Changed>>> {
        // What was changed on another machine is read there, or at the computer.
        if far::is_far(&session) {
            return Box::pin(async { None });
        }
        Box::pin(ask(&self.0, json!({ "what": "changes", "session": session })))
    }

    fn diff(&self, session: String, file: String) -> Later<'_, Option<String>> {
        if far::is_far(&session) {
            return Box::pin(async { None });
        }
        Box::pin(ask(&self.0, json!({ "what": "diff", "session": session, "file": file })))
    }

    fn picture(&self, session: String, id: String) -> Later<'_, Option<Vec<u8>>> {
        let read = tauri::async_runtime::spawn_blocking(move || made::now(&Here::named(session)?, &id));
        Box::pin(async move { read.await.ok().flatten().filter(|bytes| picture_head::passes(bytes).is_ok()) })
    }

    fn can_be_held(&self, agent: &str) -> bool {
        agents::can_be_held(agent)
    }

    fn waits_for_a_hold(&self, session: &str) -> bool {
        pipe::waits_for_a_hold(&self.0, session)
    }

    fn reaches(&self, session: String) -> Later<'_, bool> {
        // A terminal may take a moment to say so.
        let looks = tauri::async_runtime::spawn_blocking(move || crate::is_within_reach(&session));
        Box::pin(async move { looks.await.unwrap_or(false) })
    }

    fn tell(&self, session: String, letter: Letter) -> Later<'_, Went> {
        Box::pin(async move { self.tells(&session, &letter).await })
    }

    fn untell(&self, session: &str, id: u64) -> bool {
        let taken = tell::untell(session, id);
        if taken {
            // A picture is sent anew with it.
            if let Some((files, here)) = enclosed::taken_back(&self.0, session, id).zip(Here::named(session)) {
                files.into_iter().for_each(|id| enclosed::session_files_drop(self.0.clone(), here.clone(), id));
            }
            self.emit(&json!({ "what": "held", "session": session, "id": id }));
        }
        taken
    }

    fn stop(&self, session: String) -> Later<'_, bool> {
        let app = self.0.clone();
        let stopped = tauri::async_runtime::spawn_blocking(move || {
            let stopping = pipe::stop(&app, &session);
            if let Some(stopping) = &stopping {
                let _ = app.emit_to(island::WINDOW_LABEL, "phone-stops", stopping);
            }
            stopping.is_some()
        });
        Box::pin(async move { stopped.await.unwrap_or(false) })
    }

    fn tree(&self, folder: String, habits: Vec<(String, Habit)>) -> Later<'_, Option<bool>> {
        Box::pin(async move {
            let place = place_of(&folder).await?;
            Some(!habit(&habits, &place.home).is_some_and(|habit| habit.here))
        })
    }

    fn start(&self, wish: Wish, habits: Vec<(String, Habit)>) -> Later<'_, Result<u64, String>> {
        Box::pin(self.starts(wish, habits))
    }

    fn session_of(&self, began: u64) -> Option<String> {
        bounds::session_of(began)
    }

    fn respond(&self, request: &str, reply: Reply) -> Result<(), &'static str> {
        let response = match reply {
            Reply::Answers(answers) => Response::Answers(answers),
            Reply::Approve => Response::ApprovePlan { edits: false },
            Reply::Back(text) => Response::Revise(text),
        };
        pipe::respond_from_phone(&self.0, request, response)
    }

    fn hears(&self) -> bool {
        dictate::hears_the_phone(&crate::current(&self.0))
    }

    fn heard(&self, sound: Vec<u8>, kind: String) -> Later<'_, Option<String>> {
        Box::pin(async move { dictate::from_the_phone(&self.0, &sound, &kind).await.ok() })
    }

    fn did(&self, did: Did) {
        self.emit(&news_of(&did));
        // What an agent was answered is in the history with its request.
        if !matches!(did, Did::Answered { .. }) {
            pipe::record(&self.0, &crate::current(&self.0), entry_of(&did));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_was_done_from_there_is_in_the_history_as_that() {
        let wish = Wish { folder: "/w/shop-web".into(), task: "fix the login test".into(), ..Wish::default() };
        let all = [
            Did::Told { session: "bench-1".into(), text: "use pnpm".into(), picture: false, id: None },
            Did::Told { session: "bench-1".into(), text: String::new(), picture: true, id: Some(4) },
            Did::Stopped { session: "bench-1".into() },
            Did::Started { wish, name: "Codex".into() },
        ];
        tell::heard("bench-1", "Qwen", "PreToolUse", true);
        tell::works_in(&"bench-1".into(), &(if cfg!(windows) { "C:\\w\\api" } else { "/w/api" }).into());
        let entries: Vec<Entry> = all.iter().map(entry_of).collect();
        for entry in &entries {
            assert_eq!((entry.by.as_str(), entry.decision.as_str()), ("phone", audit::FROM_PHONE));
            assert!(!entry.tool.is_empty() && entry.ts > 0);
        }
        assert_eq!((entries[0].project.as_str(), entries[0].agent.as_str()), ("api", "Qwen"));
        assert_eq!((entries[3].project.as_str(), entries[3].target.as_str()), ("shop-web", "fix the login test"));
        assert_eq!(news_of(&all[0])["what"], "told");
        assert_eq!(news_of(&all[3]), json!({ "what": "started", "name": "Codex", "project": "shop-web" }));
        tell::heard("bench-1", "Qwen", "SessionEnd", false);
    }

    #[test]
    fn an_answer_goes_to_whoever_asked_and_to_nobody_else() {
        let (tx, mut rx) = oneshot::channel();
        asked().insert(u64::MAX, tx);
        told(u64::MAX - 1, json!("somebody else's"));
        assert!(rx.try_recv().is_err());
        told(u64::MAX, json!({ "paused": true }));
        assert_eq!(rx.try_recv().unwrap(), json!({ "paused": true }));
        told(u64::MAX, json!("twice"));
    }
}
