//! Several terminals are open and an agent waits for an answer in one of them: the mascot goes to that window, stands on
//! its upper edge and knocks. A press on it there brings the window up (`jump.rs`), and once the agent has its answer it
//! goes back to where it was.
//!
//! It goes once for a wait, and only where that is meant: not where its user has it keep to its place or say nothing by
//! itself, not over a film, into a call or a quiet hour, not while somebody types or holds a button, and not to a window
//! that is in front anyway. Where nobody can tell which window it is (`its_window.rs`), or that has no edge to stand on,
//! it stays at home; so it does in a Wayland session.
//!
//! The sums stand above, the asking around below. Who waits is the island's to know (`src/island/knocks.ts`); the page
//! draws the wings and the knocking (`src/buddy/main.ts`).

use std::sync::{mpsc, LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::Deserialize;
use tauri::{AppHandle, Emitter};

use crate::buddy::{self, LABEL};
use crate::settings::Settings;
use crate::stroll::{self, Stroll};
use crate::{audit, hands, hold, its_window, jump, menu, perch, point, presence, quiet, stand, talk};

/// Somebody who waits for the user in a window of its own: which session, and since when (ms since 1970). Another
/// question of the same session is another wait.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
pub struct Wait {
    session: String,
    since: i64,
}

/// Where it was before.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Back {
    Home,
    /// On a window its user has put it on, its feet so far from that one's left side.
    Window(u64, f64),
}

/// It is out for somebody who waits.
#[derive(Clone, Debug, PartialEq)]
struct Out {
    wait: Wait,
    on: u64,
    back: Back,
}

#[derive(Clone, Default)]
struct Book {
    /// Who waits, the longest first.
    waits: Vec<Wait>,
    /// Something more pressing stands on the island: a request on its card.
    pressing: bool,
    /// Those of them it has gone for.
    went: Vec<Wait>,
    out: Option<Out>,
    /// The page has been asked to set out for this one.
    asked: Option<(Wait, u64, Instant)>,
}

/// What the next look comes to.
#[derive(Clone, Debug, PartialEq)]
enum Step {
    /// Nobody waits that it could go for.
    Nothing,
    /// Not now: look again in a moment.
    Later,
    Goes(Wait, u64),
    Back,
}

/// What the decision asks around for, in this order: some of it takes a moment to find out.
trait Asks {
    /// Its user has it keep to its place, or say nothing by itself.
    fn stays(&self) -> bool;
    /// It is away, in a hand or on its way, or its bubble or its menu is open.
    fn is_busy(&self) -> bool;
    /// Somebody types, or is at the mouse.
    fn hands(&self) -> bool;
    /// A film, a call, a quiet hour.
    fn is_quiet(&self) -> bool;
    /// The window a session waits in, if that is not before the user and has an edge to stand on.
    fn window(&self, session: &str) -> Option<u64>;
}

/// So long somebody may take to answer before it sets out (ms).
const GRACE: i64 = 5_000;

impl Book {
    /// The island says who waits now.
    fn hears(&mut self, waits: Vec<Wait>, pressing: bool) {
        self.went.retain(|wait| waits.contains(wait));
        (self.waits, self.pressing) = (waits, pressing);
    }

    /// It is out, and the one it went for waits no more.
    fn is_over(&self) -> bool {
        self.out.as_ref().is_some_and(|out| !self.waits.contains(&out.wait))
    }

    fn next(&self, at: i64, of: &impl Asks) -> Step {
        if self.is_over() {
            return if of.is_busy() || of.hands() || of.is_quiet() { Step::Later } else { Step::Back };
        }
        if self.out.is_some() {
            return Step::Nothing;
        }
        let left: Vec<&Wait> = self.waits.iter().filter(|wait| !self.went.contains(wait)).collect();
        if left.is_empty() || of.stays() {
            return Step::Nothing;
        }
        let due: Vec<&Wait> = left.into_iter().filter(|wait| at - wait.since >= GRACE).collect();
        if due.is_empty() || self.pressing || of.is_busy() || of.hands() || of.is_quiet() {
            return Step::Later;
        }
        let goes = due.into_iter().find_map(|wait| Some(Step::Goes(wait.clone(), of.window(&wait.session)?)));
        goes.unwrap_or(Step::Later)
    }
}

/// Whether its user wants it to stay where it is whoever waits.
fn keeps_to_its_place(s: &Settings, is_still: bool) -> bool {
    !s.buddy
        || is_still
        || s.buddy_roam == "still"
        || s.talk_level == "silent"
        || !s.says_waits
        // Behind an edge of the screen it hides because somebody has put it there.
        || !s.buddy_edge.is_empty()
}

// ── Asking around ───────────────────────────────────────────────────────────

static BOOK: LazyLock<Mutex<Book>> = LazyLock::new(Mutex::default);

fn book() -> MutexGuard<'static, Book> {
    BOOK.lock().unwrap_or_else(PoisonError::into_inner)
}

/// It is on its way to a window that waits for its user, or there.
pub fn is_out() -> bool {
    book().out.is_some()
}

/// It has gone for everybody who waits: nobody has to hear of them a second time (`nudge.rs`).
pub fn has_told() -> bool {
    let book = book();
    !book.waits.is_empty() && book.waits.iter().all(|wait| book.went.contains(wait))
}

/// Nobody has touched anything for so long: no word is being typed, and nothing dragged.
const PAUSE: Duration = Duration::from_secs(4);

struct Here<'a> {
    app: &'a AppHandle,
    s: Settings,
}

impl Asks for Here<'_> {
    fn stays(&self) -> bool {
        keeps_to_its_place(&self.s, hold::is_still(self.app))
    }

    fn is_busy(&self) -> bool {
        !presence::is_out()
            || hold::has_it()
            || stroll::is_on()
            || talk::is_open()
            || menu::is_open()
            || point::is_away()
    }

    fn hands(&self) -> bool {
        // Where nobody says who touches what, nobody can tell when it would be in the way.
        let holds = || hold::Hand::new(false).and_then(|hand| hand.hand()).is_some_and(|(_, down)| down);
        hands::idle().is_none_or(|idle| idle < PAUSE) || holds()
    }

    fn is_quiet(&self) -> bool {
        quiet::reason(&self.s).is_some()
    }

    fn window(&self, session: &str) -> Option<u64> {
        let window = its_window::of(session).filter(|window| !window.is_front)?;
        stroll::seat_on(self.app, window.on).map(|_| window.on)
    }
}

/// The island: who waits, and whether something more pressing stands there.
#[tauri::command(async)]
pub fn knock_waits(app: AppHandle, waits: Vec<Wait>, pressing: bool) {
    book().hears(waits, pressing);
    look_soon(&app);
}

/// Twice a minute (`presence::tick`): somebody may still wait for whom there was no moment.
pub fn tick(app: &AppHandle) {
    if !book().waits.is_empty() {
        look_soon(app);
    }
}

/// It looks for a moment so often, and for so long; then twice a minute (`tick`).
const LOOKS: Duration = Duration::from_secs(2);
const PATIENCE: Duration = Duration::from_secs(10 * 60);

/// One thread, started when somebody waits for the first time; while nobody does it costs nothing.
fn look_soon(app: &AppHandle) {
    static LINE: Mutex<Option<mpsc::Sender<()>>> = Mutex::new(None);
    let mut line = LINE.lock().unwrap_or_else(PoisonError::into_inner);
    if line.as_ref().is_some_and(|tx| tx.send(()).is_ok()) {
        return;
    }
    let (tx, rx) = mpsc::channel();
    let app = app.clone();
    let started = std::thread::Builder::new().name("mascot-knock".into()).spawn(move || {
        while rx.recv().is_ok() {
            let mut from = Instant::now();
            while look(&app) && from.elapsed() < PATIENCE {
                // Who waits has changed: it begins anew.
                if rx.recv_timeout(LOOKS).is_ok() {
                    from = Instant::now();
                }
            }
        }
    });
    if started.is_ok() && tx.send(()).is_ok() {
        *line = Some(tx);
    }
}

/// Whether there is something to look for yet. What takes a moment to find out is asked with the book closed.
fn look(app: &AppHandle) -> bool {
    let now = book().clone();
    if now.is_over() && !presence::is_out() {
        // Out of sight it is back without a way.
        book().out = None;
        if perch::visits() {
            perch::rise();
        }
        return true;
    }
    match now.next(audit::now_ms() as i64, &Here { app, s: crate::current(app) }) {
        Step::Nothing => return false,
        Step::Later => {}
        Step::Goes(wait, on) => {
            book().asked = Some((wait, on, Instant::now()));
            let _ = app.emit_to(LABEL, "buddy-do", "knock");
        }
        Step::Back => {
            let _ = app.emit_to(LABEL, "buddy-do", "answered");
        }
    }
    true
}

/// The page is ready to draw it on its way there. None: it stays.
pub fn goes(app: &AppHandle) -> Option<Stroll> {
    /// Asked longer ago than that, the page had something else to do.
    const SOON: Duration = Duration::from_secs(2);
    let (wait, on, at) = book().asked.take()?;
    if at.elapsed() > SOON || is_out() || !book().waits.contains(&wait) {
        return None;
    }
    let back = perch::put_on().map_or(Back::Home, |(on, dx)| Back::Window(on, dx));
    let handle = app.clone();
    let way = stroll::visit(app, on, move |there| {
        if there {
            let _ = handle.emit_to(LABEL, "buddy-knock", true);
        } else {
            lost(&handle);
        }
    })?;
    let mut book = book();
    book.went.push(wait.clone());
    book.out = Some(Out { wait, on, back });
    Some(way)
}

/// A hand, or a window that went meanwhile, has cut its way short. It doesn't try again, and hangs nowhere.
fn lost(app: &AppHandle) {
    book().out = None;
    std::thread::sleep(Duration::from_millis(600));
    if presence::is_out() && !hold::has_it() && !stroll::is_on() && !talk::is_open() {
        perch::rise();
        let _ = app.emit_to(LABEL, "buddy-do", "home");
    }
}

/// The agent has its answer: back to where it was. `still`: without a flight. Answers with what the page has to draw.
pub fn goes_back(app: &AppHandle, still: bool) -> Option<Stroll> {
    let out = book().out.take()?;
    let _ = app.emit_to(LABEL, "buddy-knock", false);
    // Its window has gone, and it fell.
    if !(perch::visits() && perch::sits_on() == Some(out.on)) {
        return None;
    }
    let (at, size) = stand::mascot()?;
    perch::rise();
    if let Back::Window(on, dx) = out.back {
        let foot = perch::place_on(app, on, dx).and_then(stand::foot);
        if let Some(foot) = foot {
            if still {
                perch::sit(app, on, foot, false);
                return None;
            }
            return stroll::flies_onto(app, on, foot, false, |_| {});
        }
    }
    stroll::fly(app, at, buddy::home(app, &crate::current(app))?, size.0, still)
}

/// A hand takes it: where that puts it down it stays.
pub fn taken(app: &AppHandle) {
    let was_out = book().out.take().is_some();
    if was_out {
        let _ = app.emit_to(LABEL, "buddy-knock", false);
    }
}

/// A press on it where it knocks: the window it stands on comes up, with the tab the agent waits in. False when it is
/// out for nobody.
#[tauri::command(async)]
pub fn buddy_knocked() -> bool {
    let Some(out) = book().out.clone() else { return false };
    jump::go_to(&out.wait.session, &its_window::chain_of(&out.wait.session), Some(out.on))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    /// The computer as it is at one look, and what was asked of it.
    #[derive(Default)]
    struct World {
        stays: bool,
        busy: bool,
        hands: bool,
        quiet: bool,
        /// The window of each session, where it can be told and may be gone to.
        windows: Vec<(&'static str, u64)>,
        asked: RefCell<Vec<&'static str>>,
    }

    impl World {
        fn says(&self, what: &'static str, so: bool) -> bool {
            self.asked.borrow_mut().push(what);
            so
        }
    }

    impl Asks for World {
        fn stays(&self) -> bool {
            self.says("stays", self.stays)
        }
        fn is_busy(&self) -> bool {
            self.says("busy", self.busy)
        }
        fn hands(&self) -> bool {
            self.says("hands", self.hands)
        }
        fn is_quiet(&self) -> bool {
            self.says("quiet", self.quiet)
        }
        fn window(&self, session: &str) -> Option<u64> {
            self.asked.borrow_mut().push("window");
            self.windows.iter().find(|(name, _)| *name == session).map(|(_, on)| *on)
        }
    }

    const NOW: i64 = 1_800_000_000_000;

    fn wait(session: &str, ago: i64) -> Wait {
        Wait { session: session.into(), since: NOW - ago }
    }

    fn waits(all: &[(&str, i64)]) -> Book {
        let mut book = Book::default();
        book.hears(all.iter().map(|(session, ago)| wait(session, *ago)).collect(), false);
        book
    }

    fn here() -> World {
        World { windows: vec![("shop", 7), ("blog", 8)], ..World::default() }
    }

    #[test]
    fn it_goes_to_the_window_of_whoever_has_waited_longest() {
        let book = waits(&[("shop", 20_000), ("blog", 9_000)]);
        assert_eq!(book.next(NOW, &here()), Step::Goes(wait("shop", 20_000), 7));
        let hidden = World { windows: vec![("blog", 8)], ..World::default() };
        assert_eq!(book.next(NOW, &hidden), Step::Goes(wait("blog", 9_000), 8), "nobody knows where the other one is");
    }

    #[test]
    fn whoever_answers_at_once_spares_it_the_way() {
        assert_eq!(waits(&[("shop", 2_000)]).next(NOW, &here()), Step::Later);
        assert_eq!(waits(&[]).next(NOW, &here()), Step::Nothing);
    }

    #[test]
    fn it_never_goes_into_what_its_user_does() {
        let book = waits(&[("shop", 20_000)]);
        for world in [
            World { busy: true, ..here() },
            World { hands: true, ..here() },
            World { quiet: true, ..here() },
            World { windows: Vec::new(), ..here() },
        ] {
            assert_eq!(book.next(NOW, &world), Step::Later, "{:?}", world.asked.borrow());
        }
        let mut pressing = book.clone();
        pressing.pressing = true;
        assert_eq!(pressing.next(NOW, &here()), Step::Later, "a request stands on the island");
    }

    #[test]
    fn who_types_has_nobody_ask_about_a_call_or_the_windows() {
        let world = World { hands: true, ..here() };
        waits(&[("shop", 20_000)]).next(NOW, &world);
        assert_eq!(*world.asked.borrow(), ["stays", "busy", "hands"]);
    }

    #[test]
    fn where_it_is_to_stay_it_doesnt_even_look() {
        let world = World { stays: true, ..here() };
        assert_eq!(waits(&[("shop", 20_000)]).next(NOW, &world), Step::Nothing);
        let free = Settings { buddy: true, ..Settings::default() };
        assert!(!keeps_to_its_place(&free, false), "as Nobi comes");
        assert!(keeps_to_its_place(&free, true), "the system asks for less movement");
        for s in [
            Settings { buddy: false, ..free.clone() },
            Settings { buddy_roam: "still".into(), ..free.clone() },
            Settings { talk_level: "silent".into(), ..free.clone() },
            Settings { says_waits: false, ..free.clone() },
            Settings { buddy_edge: "left".into(), ..free.clone() },
        ] {
            assert!(keeps_to_its_place(&s, false), "{s:?}");
        }
    }

    /// The same book after it has set out.
    fn goes(mut book: Book) -> Book {
        let Step::Goes(wait, on) = book.next(NOW, &here()) else { panic!("it stays") };
        book.went.push(wait.clone());
        book.out = Some(Out { wait, on, back: Back::Home });
        book
    }

    #[test]
    fn it_goes_once_for_a_wait_and_back_when_that_is_over() {
        let mut book = goes(waits(&[("shop", 20_000)]));
        assert_eq!(book.next(NOW + 60_000, &here()), Step::Nothing, "it stands there");
        book.hears(Vec::new(), false);
        assert_eq!(book.next(NOW + 60_000, &World { hands: true, ..here() }), Step::Later, "not beside their words");
        assert_eq!(book.next(NOW + 60_000, &World { quiet: true, ..here() }), Step::Later, "nor in a call");
        assert_eq!(book.next(NOW + 60_000, &here()), Step::Back);
        // Settings that keep it at home don't keep it out there.
        assert_eq!(book.next(NOW + 60_000, &World { stays: true, ..here() }), Step::Back);
    }

    #[test]
    fn carried_away_from_there_it_doesnt_come_again_for_the_same_question() {
        let mut book = goes(waits(&[("shop", 20_000)]));
        book.out = None;
        assert_eq!(book.next(NOW, &here()), Step::Nothing);
        book.hears(vec![wait("shop", 20_000), wait("blog", 15_000)], false);
        assert_eq!(book.next(NOW, &here()), Step::Goes(wait("blog", 15_000), 8), "somebody else may wait too");
        // It has been answered, and asks something new.
        book.hears(vec![wait("shop", 6_000)], false);
        assert_eq!(book.next(NOW, &here()), Step::Goes(wait("shop", 6_000), 7));
    }
}
