//! The pull requests that the user has opened from here, and how their checks stand.
//!
//! Which ones there are stands in `finish.json` for a month, so that the way to tidying up is there the next day, too. As
//! long as the checks of one run Nobi looks now and then, and a word on the island says it once when they are over. It
//! looks ever less often, and not at all after a day. Any other is looked at only while its page is open.

use std::path::{Path, PathBuf};
use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use super::forge::{self, Gh, Is, No, Pull};
use crate::audit::now_ms;
use crate::{island, log, settings};

const A_DAY: u64 = 24 * 3_600_000;
const MONTH: u64 = 30 * A_DAY;
const MOST: usize = 100;
/// From one look to the next: twice as long each time, from half a minute up to a quarter of an hour.
const FIRST: u64 = 30_000;
const LONGEST: u64 = 15 * 60_000;
/// So long there may be no check at all before nobody expects one any more.
const NONE_BY: u64 = 10 * 60_000;
/// While its page is open, no more often than that.
const PAGE: u64 = 15_000;

/// Tells the island how the checks of one came out.
pub const OVER: &str = "finish-checks";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Ours {
    /// The repository's own folder, which all of its work trees share.
    pub common: PathBuf,
    /// The project's folder, for its name.
    pub home: PathBuf,
    pub branch: String,
    /// "github.com/ada/shop".
    pub repo: String,
    /// When it was opened, or its branch pushed again.
    pub at: u64,
    pub pull: Pull,
    /// When somebody last looked, and how often nothing had come of it since `at`.
    #[serde(default)]
    looked: u64,
    #[serde(default)]
    tries: u32,
    /// How its checks came out was said, or nobody waits for it any more.
    #[serde(default)]
    told: bool,
}

/// How the checks of one came out, as the island is told.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Over {
    /// The project's folder, and the branch.
    pub home: String,
    pub branch: String,
    pub number: u64,
    /// So many have failed: none, and it has passed.
    pub failed: usize,
    /// The first of them.
    pub name: String,
}

impl Ours {
    pub fn new(common: PathBuf, home: PathBuf, branch: &str, repo: &str, pull: Pull) -> Self {
        let (branch, repo) = (branch.to_string(), repo.to_string());
        Self { common, home, branch, repo, at: now_ms(), pull, looked: 0, tries: 0, told: false }
    }

    /// Whether somebody is to look at it without being asked, and when next.
    fn next(&self) -> Option<u64> {
        if self.told || self.pull.state != "open" {
            return None;
        }
        let pause = FIRST.saturating_mul(1 << self.tries.min(16)).min(LONGEST);
        let next = self.looked.max(self.at) + pause;
        (next < self.at + A_DAY).then_some(next)
    }

    /// Takes in how it stands at `now`, and says what there is to tell.
    fn heard(&mut self, mut pull: Pull, now: u64) -> Option<Over> {
        let (had, has) = (self.pull.checks.len(), pull.checks.len());
        let moved = pull.checks != self.pull.checks || pull.head != self.pull.head;
        // gh says it all but for a text of ours that hasn't come through.
        if pull.title.is_empty() {
            pull.title.clone_from(&self.pull.title);
        }
        self.pull = pull;
        self.looked = now;
        // What moves is looked at more often, and so is what has only just begun.
        self.tries = if moved && (had, has) != (0, 0) { 0 } else { self.tries + 1 };
        let of = |is: Is| self.pull.checks.iter().filter(move |check| check.is == is);
        if self.told || self.pull.state != "open" || of(Is::Running).next().is_some() {
            return None;
        }
        if has == 0 {
            self.told = now > self.at + NONE_BY;
            return None;
        }
        self.told = true;
        let failed = of(Is::Failed).count();
        Some(Over {
            home: self.home.to_string_lossy().into_owned(),
            branch: self.branch.clone(),
            number: self.pull.number,
            failed,
            name: of(Is::Failed).next().map(|check| check.name.clone()).unwrap_or_default(),
        })
    }
}

/// The list, and where it lies.
#[derive(Default)]
struct Book {
    file: Option<PathBuf>,
    all: Vec<Ours>,
}

static BOOK: Mutex<Option<Book>> = Mutex::new(None);
static CHANGED: Condvar = Condvar::new();

fn file() -> PathBuf {
    settings::local_dir().join("finish.json")
}

fn read(file: &Path, now: u64) -> Vec<Ours> {
    let bytes = crate::sys::read_at_most(file, 1 << 20).unwrap_or_default();
    let mut book = Book { file: None, all: serde_json::from_slice(&bytes).unwrap_or_default() };
    book.forgets(now);
    book.all
}

fn book() -> MutexGuard<'static, Option<Book>> {
    let mut book = BOOK.lock().unwrap_or_else(PoisonError::into_inner);
    // A test's are in nobody's folder.
    let its = book.get_or_insert_with(|| match cfg!(test) {
        true => Book::default(),
        false => Book { all: read(&file(), now_ms()), file: Some(file()) },
    });
    if its.forgets(now_ms()) {
        its.save();
    }
    book
}

impl Book {
    /// Lets go of those whose month is over. Nobi runs for weeks.
    fn forgets(&mut self, now: u64) -> bool {
        let had = self.all.len();
        self.all.retain(|one| one.at + MONTH > now);
        self.all.len() < had
    }

    fn save(&self) {
        let Some(file) = &self.file else { return };
        let done = if self.all.is_empty() {
            std::fs::remove_file(file).or_else(|why| if file.exists() { Err(why) } else { Ok(()) })
        } else {
            settings::replace_private(file, &serde_json::to_vec(&self.all).unwrap_or_default())
        };
        if let Err(why) = done {
            log::line(format!("finish: finish.json could not be written: {why}"));
        }
    }

    fn of(&mut self, common: &Path, branch: &str) -> Option<&mut Ours> {
        self.all.iter_mut().find(|one| one.common == common && one.branch == branch)
    }
}

/// The one of a branch.
pub fn of(common: &Path, branch: &str) -> Option<Ours> {
    book().as_mut()?.of(common, branch).cloned()
}

/// In the place of whatever there was of that branch.
pub fn keep(ours: Ours) {
    let mut book = book();
    let Some(book) = book.as_mut() else { return };
    book.all.retain(|one| !(one.common == ours.common && one.branch == ours.branch));
    book.all.insert(0, ours);
    book.all.truncate(MOST);
    book.save();
    CHANGED.notify_all();
}

pub fn forget(common: &Path, branch: &str) {
    let mut book = book();
    let Some(book) = book.as_mut() else { return };
    let before = book.all.len();
    book.all.retain(|one| !(one.common == common && one.branch == branch));
    if book.all.len() < before {
        book.save();
    }
}

/// Its branch was pushed once more: what is known of its checks is of another commit.
pub fn goes_on(common: &Path, branch: &str) {
    let mut book = book();
    let Some(book) = book.as_mut() else { return };
    if let Some(one) = book.of(common, branch).filter(|one| one.pull.state == "open") {
        (one.at, one.looked, one.tries, one.told) = (now_ms(), 0, 0, false);
        one.pull.checks.clear();
        book.save();
        CHANGED.notify_all();
    }
}

/// How one stands now, for its open page, and what there is to tell of it. The last that was heard where that was only a
/// moment ago, or nobody can say.
pub fn look(common: &Path, branch: &str, at_once: bool, gh: Result<Gh, No>) -> Option<(Pull, Option<Over>)> {
    let one = of(common, branch)?;
    let now = now_ms();
    if one.pull.state == "merged" || !at_once && one.looked + PAGE > now {
        return Some((one.pull, None));
    }
    let over = ask(&one, now, gh);
    of(common, branch).map(|one| (one.pull, over))
}

fn ask(one: &Ours, now: u64, gh: Result<Gh, No>) -> Option<Over> {
    let said = gh.and_then(|gh| gh.look(&one.repo, one.pull.number));
    let mut book = book();
    let known = book.as_mut()?;
    let its = known.of(&one.common, &one.branch).filter(|its| its.pull.number == one.pull.number)?;
    let over = match said {
        Ok(pull) => its.heard(pull, now),
        Err(why) => {
            // Without a line, or a sign-in that has run out: later.
            if let No::Said(why) = &why {
                log::line(format!("finish: gh said nothing of a pull request{}", forge::code_in(why)));
            }
            (its.looked, its.tries) = (now, its.tries + 1);
            None
        }
    };
    known.save();
    over
}

/// Looks at those whose checks run, for as long as there is one.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    let _ = std::thread::Builder::new().name("nobi-finish".into()).spawn(move || loop {
        let guard = book();
        let next = guard
            .iter()
            .flat_map(|book| &book.all)
            .filter_map(|one| Some((one.next()?, one.clone())))
            .min_by_key(|(at, _)| *at);
        let Some((at, one)) = next else {
            drop(CHANGED.wait(guard).unwrap_or_else(PoisonError::into_inner));
            continue;
        };
        let now = now_ms();
        if at > now {
            drop(CHANGED.wait_timeout(guard, Duration::from_millis(at - now)).unwrap_or_else(PoisonError::into_inner));
            continue;
        }
        drop(guard);
        if let Some(over) = ask(&one, now, Gh::here()) {
            log::line(format!("finish: the checks of a pull request are over, {} failed", over.failed));
            let _ = app.emit_to(island::WINDOW_LABEL, OVER, over);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::super::forge::Check;
    use super::*;

    fn check(name: &str, is: Is) -> Check {
        Check { name: name.into(), is, url: String::new() }
    }

    fn pull(checks: Vec<Check>) -> Pull {
        Pull {
            number: 7,
            state: "open".into(),
            url: "https://github.com/ada/shop/pull/7".into(),
            checks,
            ..Pull::default()
        }
    }

    fn ours() -> Ours {
        let mut ours = Ours::new("/p/.git".into(), "/p".into(), "fix", "github.com/ada/shop", pull(Vec::new()));
        ours.at = 1_000_000;
        ours
    }

    /// The moments somebody looks, when nothing ever comes of it.
    fn looks(one: &mut Ours, says: impl Fn(u64) -> Pull) -> (Vec<u64>, Vec<Over>) {
        let (mut at, mut over) = (Vec::new(), Vec::new());
        while let Some(next) = one.next() {
            at.push((next - one.at) / 1000);
            over.extend(one.heard(says(next), next));
            assert!(at.len() < 300, "it never ends");
        }
        (at, over)
    }

    #[test]
    fn it_is_looked_at_ever_less_often_and_never_after_a_day() {
        let waits = |_| pull(vec![check("test", Is::Running)]);
        let (at, over) = looks(&mut ours(), waits);
        assert_eq!(at[..7], [30, 60, 120, 240, 480, 960, 1860], "the second time there was something new");
        assert!(at.len() < 105 && *at.last().unwrap() < 24 * 3600, "{}", at.len());
        assert_eq!(over, []);
        // Without a check there is nothing to wait for.
        let (at, over) = looks(&mut ours(), |_| pull(Vec::new()));
        assert!(*at.last().unwrap() <= 1_000 && over.is_empty(), "{at:?}");
    }

    #[test]
    fn how_the_checks_came_out_is_told_once() {
        let mut one = ours();
        let says = |at: u64| {
            let is = if at < one.at + 200_000 { Is::Running } else { Is::Passed };
            pull(vec![check("lint", Is::Passed), check("test", is)])
        };
        let (_, over) = looks(&mut one.clone(), says);
        assert_eq!(over.iter().map(|it| (it.number, it.failed)).collect::<Vec<_>>(), [(7, 0)]);
        // One has failed and another still runs: it is told once all are over.
        assert_eq!(one.heard(pull(vec![check("a", Is::Failed), check("b", Is::Running)]), one.at + 1), None);
        let over =
            one.heard(pull(vec![check("a", Is::Failed), check("b", Is::Failed), check("c", Is::Passed)]), one.at + 2);
        assert_eq!(over.map(|it| (it.failed, it.name)), Some((2, "a".into())));
        assert_eq!(one.heard(pull(vec![check("a", Is::Failed)]), one.at + 3), None);
        assert_eq!(one.next(), None);
        let mut merged = ours();
        merged.pull.state = "merged".into();
        assert_eq!(merged.next(), None);
    }

    #[test]
    fn what_is_kept_goes_after_a_month_and_a_broken_file_is_none() {
        // In a folder of its own: the one it lies in becomes its user's alone.
        let dir = std::env::temp_dir().join(format!("nobi-finish-ours-{}", std::process::id()));
        let file = dir.join("finish.json");
        let mut book = Book { file: Some(file.clone()), all: vec![ours()] };
        book.save();
        assert_eq!(read(&file, 1_000_000 + MONTH - 1).len(), 1);
        assert_eq!(read(&file, 1_000_000 + MONTH).len(), 0);
        book.all.clear();
        book.save();
        assert!(!file.exists(), "with the last one goes the file");
        std::fs::write(&file, "{").unwrap();
        assert_eq!(read(&file, 0).len(), 0);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
