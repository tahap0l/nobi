//! The island in a hand, and on its way to a place it was sent to. Nobi moves it itself, everywhere: GNOME lets
//! nobody move a dock, Windows would open its snap layouts for a window that is dragged, and neither of them knows
//! the magnet (`pull.rs`).
//!
//! The window stays wholly on the display. It goes along with the hand until it is at an end of that; from there on
//! the island goes on inside it, drawn by the page (`src/island/carry.ts`). So that the two are never out of step
//! the page draws its share of a step first, says so (`island_drawn`), and then the window takes that step. While
//! only the window has to move, nobody waits for anybody.
//!
//! Somebody looks at the hand only for as long as it has the island, on a thread of its own; every step on the main
//! thread is a move of one window, and none is asked for before the last one is done.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, Monitor, WebviewWindow};

use crate::place::{self, Along, Panel, Place, Seat, Size, Spot, Table};
use crate::pull::{self, Pair, Shown, Way};
use crate::settings::Settings;
use crate::{busy, display, hold, hotkeys, island, pipe, presence, stroll, talk, way, Shared};

/// So many steps may wait for the page to draw them. A page that is further behind is told of no more until it has
/// caught up.
const MOST: usize = 6;
/// A page that hasn't drawn a step after this draws none: the window goes without it.
const LATE: Duration = Duration::from_millis(250);
/// Nobody carries it for longer: neither the system nor the page has said that the button is up.
const LONGEST: Duration = Duration::from_secs(120);
/// The page draws again only for a step that can be seen.
const SEEN: f64 = 0.05;
/// `island-at`: where the page draws the island.
#[derive(Clone, Copy, Debug, Serialize)]
struct At {
    seat: Seat,
    near: f64,
    step: u64,
    held: bool,
}

/// It sits somewhere else in its window, and stands there.
pub fn tell(win: &WebviewWindow, seat: &Seat) {
    let near = if seat.cling.is_some() { 1.0 } else { 0.0 };
    let _ = win.emit_to(island::WINDOW_LABEL, "island-at", At { seat: *seat, near, step: 0, held: false });
}

/// How it was let go of, as the page saw it, which has heard of the pointer since the press: in logical pixels.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
pub struct Went {
    /// A second, and at the end.
    speed: Pair,
    /// So far from the press.
    by: Pair,
}

impl Went {
    fn is_real(&self) -> bool {
        [self.speed.0, self.speed.1, self.by.0, self.by.1].iter().all(|v| v.is_finite())
    }
}

/// What the page has said of the hand.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Word {
    /// The button is up, or the finger off. None: the system has taken the press away, and nobody knows more.
    LetGo(Option<Went>),
    /// Escape, or the other button: back to where it was.
    Back,
}

/// A window that waits for the page.
struct Step {
    n: u64,
    since: Instant,
    window: Panel,
    seat: Seat,
}

#[derive(Default)]
struct Steps {
    n: u64,
    waiting: VecDeque<Step>,
    /// What the page was told last, and where the window was sent last.
    told: Option<(Seat, f64)>,
    window: Option<Panel>,
}

/// Whether the page would draw anything else.
fn is_seen(was: &(Seat, f64), now: &(Seat, f64)) -> bool {
    let ((a, near), (b, nearer)) = (was, now);
    let far = |x: f64, y: f64| (x - y).abs() > SEEN;
    a.cling != b.cling
        || (near - nearer).abs() > 0.01
        || [(a.x, b.x), (a.y, b.y), (a.left, b.left), (a.right, b.right), (a.top, b.top), (a.bottom, b.bottom)]
            .iter()
            .any(|(x, y)| far(*x, *y))
}

/// What becomes of a step.
#[derive(Debug, PartialEq)]
enum Next {
    /// The page draws it first.
    Drawn(u64),
    /// The window goes at once.
    Goes,
    /// Nothing has changed, or the page is too far behind.
    Nothing,
}

impl Steps {
    fn take(&mut self, window: Panel, seat: Seat, near: f64, now: Instant) -> Next {
        let draws = self.told.as_ref().is_none_or(|told| is_seen(told, &(seat, near)));
        if !draws && self.waiting.is_empty() {
            if self.window == Some(window) {
                return Next::Nothing;
            }
            self.window = Some(window);
            return Next::Goes;
        }
        if self.waiting.len() >= MOST || (!draws && self.waiting.back().is_some_and(|last| last.window == window)) {
            return Next::Nothing;
        }
        self.n += 1;
        self.told = Some((seat, near));
        self.waiting.push_back(Step { n: self.n, since: now, window, seat });
        Next::Drawn(self.n)
    }

    /// The page has drawn as far as step `n`, or is taken to have (`late`): where the window goes now.
    fn drawn(&mut self, n: u64) -> Option<Step> {
        let mut last = None;
        while self.waiting.front().is_some_and(|step| step.n <= n) {
            last = self.waiting.pop_front();
        }
        let last = last?;
        self.window = Some(last.window);
        Some(last)
    }

    fn late(&self, now: Instant) -> Option<u64> {
        let first = self.waiting.front()?;
        (now.duration_since(first.since) > LATE).then(|| self.waiting.back().map_or(first.n, |last| last.n))
    }
}

/// An island that is on its way.
struct Carried {
    app: AppHandle,
    win: WebviewWindow,
    steps: Mutex<Steps>,
    word: Mutex<Option<Word>>,
    /// How far the finger has gone, in logical pixels.
    finger: Mutex<Pair>,
    /// The main thread hasn't got to the last step yet.
    waits: AtomicBool,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Room for one that is on its way.
struct Slot<T>(Mutex<Option<Arc<T>>>);

/// What becomes of one that goes.
trait Goes {
    /// Before the next one can be taken.
    fn lets_go(&self);
    /// It didn't come to stand.
    fn falls(self: &Arc<Self>);
}

/// Whoever has it. Gone, it is given back, however that came about: when it stands, when its thread ends early, and
/// when a word to the main thread is one that nobody hears any more. While it isn't, no *Allow* counts (`pipe.rs`).
struct Turn<T: Goes + 'static> {
    of: &'static Slot<T>,
    it: Arc<T>,
    stands: bool,
}

impl<T: Goes> Slot<T> {
    const fn new() -> Self {
        Slot(Mutex::new(None))
    }

    /// The one there is, if there is one.
    fn now(&self) -> Option<Arc<T>> {
        lock(&self.0).clone()
    }

    /// Whoever comes first has it.
    fn take(&'static self, it: T) -> Option<Turn<T>> {
        let mut now = lock(&self.0);
        if now.is_some() {
            return None;
        }
        let it = Arc::new(it);
        *now = Some(it.clone());
        Some(Turn { of: self, it, stands: false })
    }
}

impl<T: Goes> Drop for Turn<T> {
    fn drop(&mut self) {
        self.it.lets_go();
        *lock(&self.of.0) = None;
        if !self.stands {
            self.it.falls();
        }
    }
}

static NOW: Slot<Carried> = Slot::new();

impl Goes for Carried {
    fn lets_go(&self) {
        if HOLDS.swap(false, Ordering::SeqCst) {
            // It may have to wait for its turn, and this may be the main thread.
            let app = self.app.clone();
            let _ = std::thread::Builder::new().spawn(move || hotkeys::takes_escape(&app, false));
        }
    }

    /// Where the settings have it, and the page hears that nobody holds it: a request that has come meanwhile waits
    /// for that word.
    fn falls(self: &Arc<Self>) {
        let this = self.clone();
        let _ = busy::on_main(&self.app, "carry::falls", move || this.lies());
    }
}

/// The island is in a hand, or on its way: wherever its window is, that is not yet its place.
pub fn has_it() -> bool {
    NOW.now().is_some()
}

/// Escape, or the other button.
pub fn back() {
    if let Some(carried) = NOW.now() {
        lock(&carried.word).get_or_insert(Word::Back);
    }
}

#[tauri::command]
pub fn island_back() {
    back();
}

/// The page: the button is up, the finger off, or the system has taken the press away. Said again once the page has
/// heard of the lift: a quick throw is over before that has begun, and nobody was there to hear it.
#[tauri::command]
pub fn island_let_go(went: Option<Went>) {
    if let Some(carried) = NOW.now() {
        lock(&carried.word).get_or_insert(Word::LetGo(went.filter(Went::is_real)));
    }
}

/// The finger is so far from where it took hold of it, in logical pixels.
#[tauri::command]
pub fn island_goes(x: f64, y: f64) {
    if let Some(carried) = NOW.now() {
        if x.is_finite() && y.is_finite() {
            *lock(&carried.finger) = (x, y);
        }
    }
}

/// The page has drawn that step: the window takes it. On the main thread, like every move of a window.
#[tauri::command]
pub fn island_drawn(step: u64) {
    if let Some(carried) = NOW.now() {
        carried.window_takes(step);
    }
}

/// A Wayland session shows a move of the window sooner than what is drawn in it. Filmed in one of GNOME's window
/// manager the island was more than ten pixels beside its path in every fifth picture, whenever the page said its
/// word. There it is not carried, and what is sent somewhere is there at once.
fn trembles() -> bool {
    way::is_wayland()
}

/// What the island is like as it is picked up.
struct Start {
    /// The displays there are, and the one it is on.
    monitors: Vec<Monitor>,
    on: usize,
    table: Table,
    /// Where it is on that, in the page's pixels.
    rect: (f64, f64, f64, f64),
}

/// How many physical pixels of a display one of the pointer's units is (`island.rs`): the pointer is told in points
/// on macOS, where every display has pixels of its own.
fn unit(table: &Table) -> f64 {
    if cfg!(target_os = "macos") {
        table.scale
    } else {
        1.0
    }
}

/// The pointer in a display's own pixels.
fn pixels((x, y): Pair, table: &Table) -> Pair {
    (x * unit(table), y * unit(table))
}

fn start(app: &AppHandle, win: &WebviewWindow) -> Option<Start> {
    let shape = app.state::<Shared>().gate.shown()?;
    let at = win.outer_position().ok()?;
    let monitors = app.available_monitors().ok()?;
    let tables: Vec<Table> = monitors.iter().map(island::table).collect();
    let corner = (f64::from(at.x), f64::from(at.y));
    let middle = |t: &Table| {
        let (x, y) = (shape.x + shape.w / 2.0, shape.y + shape.h / 2.0);
        (corner.0 + x * t.per_page, corner.1 + y * t.per_page)
    };
    let on = tables.iter().position(|t| t.has(middle(t)))?;
    let table = tables[on];
    let (x, y) = table.at(corner);
    Some(Start { monitors, on, table, rect: (x + shape.x, y + shape.y, shape.w, shape.h) })
}

/// The user has begun to carry it: the page has seen the press go further than a click does. `grip`: how far from
/// the island's middle and from its upper edge. `finger`: its place comes from the page (`island_goes`). `less`: the
/// system asks for less movement. False where it can't be carried (`trembles`): the menu and the settings put it to
/// its places there.
#[tauri::command(async)]
pub fn island_lift(app: AppHandle, window: WebviewWindow, grip: Pair, finger: bool, less: bool) -> bool {
    if window.label() != island::WINDOW_LABEL || !grip.0.is_finite() || !grip.1.is_finite() {
        return false;
    }
    if trembles() {
        return false;
    }
    let Some(start) = start(&app, &window) else { return false };
    let Some(carried) = begins(&app, &window) else { return false };
    let (says, hears) = std::sync::mpsc::channel();
    let started = runs(carried, move |turn| {
        // On this thread, which is the one that asks.
        let asks = if finger { None } else { hold::Hand::new(true) };
        let can = finger || asks.is_some();
        let _ = says.send(can);
        if !can {
            return;
        }
        let hand = Hand { asks, grip, seen: false, trail: Vec::new(), from: held_at(&start, grip) };
        let put = turn.it.in_a_hand(start, hand, less);
        stands(turn, put);
    });
    started && hears.recv().unwrap_or(false)
}

/// Where the hand is, given where it holds the island: in the pointer's units.
fn held_at(start: &Start, grip: Pair) -> Pair {
    let ((x, y, w, _), table) = (start.rect, &start.table);
    let at = (table.work.0 + (x + w / 2.0 + grip.0) * table.per_page, table.work.1 + (y + grip.1) * table.per_page);
    (at.0 / unit(table), at.1 / unit(table))
}

fn begins(app: &AppHandle, win: &WebviewWindow) -> Option<Turn<Carried>> {
    let turn = NOW.take(Carried {
        app: app.clone(),
        win: win.clone(),
        steps: Mutex::default(),
        word: Mutex::default(),
        finger: Mutex::default(),
        waits: AtomicBool::new(false),
    })?;
    island::is_taken();
    pipe::moved(app);
    Some(turn)
}

/// On a thread of its own, which has the turn: where there is none to be had, it is given back at once.
fn runs(turn: Turn<Carried>, act: impl FnOnce(Turn<Carried>) + Send + 'static) -> bool {
    std::thread::Builder::new().name("island-hand".into()).spawn(move || act(turn)).is_ok()
}

/// The hand that has it.
struct Hand {
    asks: Option<hold::Hand>,
    grip: Pair,
    /// The system has seen its button down.
    seen: bool,
    trail: Vec<(Instant, Pair)>,
    /// Where it took hold, in the pointer's units like the trail.
    from: Pair,
}

/// What the page says of the end, where it knows better than whoever has looked: of a mouse that nobody has looked at
/// closely enough or that nobody has seen the button of (`seen`), and of a finger. None where it knows nothing either.
fn told(trail: &[(Instant, Pair)], seen: bool, word: impl Fn() -> Option<Option<Went>>) -> Option<Went> {
    if seen && hold::covers(trail) {
        return None;
    }
    hold::said(word).flatten()
}

/// Where a hand has it: on which display, where that would have its corner, and where it is shown.
struct Held {
    on: usize,
    table: Table,
    want: Pair,
    shown: Shown,
}

/// A hand has it, and Escape is its (`hotkeys::takes_escape`).
static HOLDS: AtomicBool = AtomicBool::new(false);

pub fn holds() -> bool {
    HOLDS.load(Ordering::SeqCst)
}

impl Hand {
    /// Where it is now, in the pointer's units, and whether it still holds. None: nobody can say any more.
    fn look(&mut self, carried: &Carried, table: &Table) -> Option<(Pair, bool)> {
        let let_go = matches!(*lock(&carried.word), Some(Word::LetGo(_)));
        let (at, down) = match &self.asks {
            Some(asks) => asks.hand()?,
            None => (self.gone(*lock(&carried.finger), table), !let_go),
        };
        self.seen |= down;
        let now = Instant::now();
        self.trail.retain(|(then, _)| now.duration_since(*then) < 2 * hold::LATELY);
        self.trail.push((now, at));
        // The page hears of the button wherever the system doesn't say how it stands (`hold.rs`).
        Some((at, !let_go && hold::holds(down, self.seen, Some(let_go))))
    }

    /// Where it is, so far from where it took hold: in logical pixels, as the page counts.
    fn gone(&self, (x, y): Pair, table: &Table) -> Pair {
        let k = table.scale / unit(table);
        (self.from.0 + x * k, self.from.1 + y * k)
    }

    /// How fast it went at the end, in the pointer's units, and where that was if the page had to say so.
    fn end(&self, carried: &Carried, table: &Table) -> (Pair, Option<Pair>) {
        let word = || match *lock(&carried.word) {
            Some(Word::LetGo(went)) => Some(went),
            _ => None,
        };
        match told(&self.trail, self.asks.is_some() && self.seen, word) {
            Some(Went { speed, by }) => {
                let k = table.scale / unit(table);
                ((speed.0 * k, speed.1 * k), Some(self.gone(by, table)))
            }
            None => (hold::speed(&self.trail), None),
        }
    }

    fn frees(&self) -> bool {
        self.asks.as_ref().is_some_and(hold::Hand::frees)
    }
}

impl Carried {
    /// How large the island is: it goes on living in the hand, and may say more meanwhile.
    fn size(&self) -> Size {
        let rect = *lock(&self.app.state::<Shared>().gate.rect);
        (rect.w.max(1.0), rect.h.max(place::PILL_H))
    }

    /// Until it is where it goes to. Answers with the place it was put to, none when it is back where it was.
    fn in_a_hand(self: &Arc<Self>, start: Start, mut hand: Hand, less: bool) -> Option<Put> {
        HOLDS.store(true, Ordering::SeqCst);
        // The main thread has a part in that, and nobody has to wait for it.
        let app = self.app.clone();
        let _ = std::thread::Builder::new().spawn(move || hotkeys::takes_escape(&app, true));
        let began = Instant::now();
        let Start { monitors, on, table, rect } = start;
        let shown = Shown { rect, ..pull::held((rect.0, rect.1), (rect.2, rect.3), table.room(), true) };
        let mut held = Held { on, table, want: (rect.0, rect.1), shown };
        let end = loop {
            if *lock(&self.word) == Some(Word::Back) || began.elapsed() > LONGEST {
                break None;
            }
            let Some((at, holds)) = hand.look(self, &held.table) else { break None };
            if !holds {
                let (speed, at) = hand.end(self, &held.table);
                // Nobody has seen it go there: a throw that was over at once, or a hand the looks came too late for.
                if let Some(at) = at {
                    self.follows(&mut held, &monitors, &hand, at);
                }
                break Some(speed);
            }
            self.follows(&mut held, &monitors, &hand, at);
            hold::next_picture();
        };
        HOLDS.store(false, Ordering::SeqCst);
        hotkeys::takes_escape(&self.app, false);
        let Held { on: now, table: last, want, shown } = held;
        let Some((vx, vy)) = end else {
            // Back to where it was picked up; the settings have never heard of anything else.
            if now != on {
                self.changes_over(&monitors[on]);
            }
            let from = if now == on { shown.rect } else { rect };
            self.goes(if less { Way::lands(from, rect, (0.0, 0.0), true) } else { Way::goes(from, rect) }, &table);
            return None;
        };
        let k = unit(&last) / last.per_page;
        let v = (vx * k, vy * k);
        let (size, room) = (self.size(), last.room());
        let to = match pull::thrown(shown.rect, v, room) {
            Some(place) => {
                let (corner, seat) = place::seat(&place, room);
                let (x, y, w, h) = seat.holds(size);
                ((x + corner.0, y + corner.1, w, h), place.cling)
            }
            None => pull::let_go(want, size, room, !hand.frees()),
        };
        self.goes(Way::lands(shown.rect, to.0, v, less), &last);
        let place = place::place_of(to.0, to.1, room).times(last.per_page / last.scale);
        Some((place, display::names(&monitors)[now].clone(), monitors[now].clone()))
    }

    /// The hand is there, and it goes along.
    fn follows(self: &Arc<Self>, held: &mut Held, monitors: &[Monitor], hand: &Hand, at: Pair) {
        // It changes over when the pointer does.
        let tables: Vec<Table> = monitors.iter().map(island::table).collect();
        if let Some(other) = tables.iter().position(|t| t.has(pixels(at, t))).filter(|other| *other != held.on) {
            held.on = other;
            held.table = self.changes_over(&monitors[other]).unwrap_or(tables[other]);
        }
        let (table, size) = (&held.table, self.size());
        let (x, y) = table.at(pixels(at, table));
        held.want = (x - hand.grip.0 - size.0 / 2.0, y - hand.grip.1);
        held.shown = pull::held(held.want, size, table.room(), !hand.frees());
        self.shows(&held.shown, table);
    }

    /// Another display, perhaps with another scale: the page and the window take its size there.
    fn changes_over(self: &Arc<Self>, to: &Monitor) -> Option<Table> {
        let (tells, hears) = std::sync::mpsc::channel();
        let (this, to) = (self.clone(), to.clone());
        let _ = busy::on_main(&self.app, "carry::changes_over", move || {
            island::fits(&this.app, &crate::current(&this.app), &to);
            let table = island::table(&to);
            // The next step puts it where it belongs; until then its window is there, in its size.
            let (rect, _) = place::along((table.room().0 / 2.0 - 150.0, 0.0, 300.0, 34.0), None, &table);
            island::put(&this.win, rect, table.scale);
            let mut steps = lock(&this.steps);
            (steps.waiting, steps.told, steps.window) = (VecDeque::new(), None, Some(rect));
            let _ = tells.send(table);
        });
        hears.recv_timeout(Duration::from_secs(2)).ok()
    }

    /// One step: the page's share first, if it has one.
    fn shows(self: &Arc<Self>, shown: &Shown, table: &Table) {
        let (window, seat) = place::along(shown.rect, shown.cling, table);
        let now = Instant::now();
        let mut steps = lock(&self.steps);
        if let Some(late) = steps.late(now) {
            drop(steps);
            let this = self.clone();
            let _ = busy::on_main(&self.app, "carry::late", move || this.window_takes(late));
            steps = lock(&self.steps);
        }
        // Until the main thread has got to the last move, there is no next one.
        let next = if self.waits.load(Ordering::SeqCst) && steps.waiting.is_empty() {
            Next::Nothing
        } else {
            steps.take(window, seat, shown.near, now)
        };
        drop(steps);
        match next {
            Next::Nothing => {}
            Next::Goes => self.window_goes(window, seat),
            Next::Drawn(step) => {
                let at = At { seat, near: shown.near, step, held: true };
                let _ = self.win.emit_to(island::WINDOW_LABEL, "island-at", at);
            }
        }
    }

    fn window_goes(self: &Arc<Self>, window: Panel, seat: Seat) {
        self.waits.store(true, Ordering::SeqCst);
        let this = self.clone();
        let act = move || {
            island::move_to(&this.win, (window.0, window.1), scale_of(&this.win));
            this.app.state::<Shared>().gate.goes_on(&seat);
            talk::follow_island(&this.app);
            this.waits.store(false, Ordering::SeqCst);
        };
        if busy::on_main(&self.app, "carry::goes", act).is_err() {
            self.waits.store(false, Ordering::SeqCst);
        }
    }

    /// On the main thread.
    fn window_takes(&self, n: u64) {
        let mut steps = lock(&self.steps);
        let was = steps.window;
        let Some(step) = steps.drawn(n) else { return };
        drop(steps);
        if was != Some(step.window) {
            island::move_to(&self.win, (step.window.0, step.window.1), scale_of(&self.win));
        }
        let gate = &self.app.state::<Shared>().gate;
        gate.goes_on(&step.seat);
        // Without a compositing manager the window is cut to the island, wherever that is.
        #[cfg(target_os = "linux")]
        island::fit_shape(&self.app, gate);
        talk::follow_island(&self.app);
    }

    /// Nobody holds it any more: until it is where it is going.
    fn goes(self: &Arc<Self>, way: Way, table: &Table) {
        let from = Instant::now();
        while let Some(rect) = way.at(from.elapsed().as_secs_f64()) {
            self.passes(rect, table);
            hold::next_picture();
        }
    }

    fn passes(self: &Arc<Self>, (x, y, w, h): (f64, f64, f64, f64), table: &Table) {
        let (width, height) = table.room();
        // Swinging out it stops at the display's end, as at a wall.
        let rect = (x.clamp(0.0, (width - w).max(0.0)), y.clamp(0.0, (height - h).max(0.0)), w, h);
        let (cling, near) = pull::reaching(rect, (width, height));
        self.shows(&Shown { rect, cling, near }, table);
    }

    /// Nobody has it any more, and it lies where the settings have it. On the main thread.
    fn lies(&self) {
        let (app, shared) = (&self.app, self.app.state::<Shared>());
        island::apply_geometry(app, &crate::current(app), shared.gate.is_collapsed());
        #[cfg(target_os = "linux")]
        crate::fit_to_island(app, &shared.gate);
        tell(&self.win, &shared.gate.seat());
        // A card that has been carried is a new one to whoever is about to press a button on it.
        pipe::moved(app);
        talk::follow_island(app);
        stroll::make_room(app);
        crate::desk::changed(app);
    }
}

/// A place, the name of the display it is on, and that.
type Put = (Place, String, Monitor);

/// It is where it goes to: from here on the settings say where that is.
fn stands(mut turn: Turn<Carried>, put: Option<Put>) {
    let app = turn.it.app.clone();
    let _ = busy::on_main(&app, "carry::stands", move || {
        let this = turn.it.clone();
        if let Some((place, on, monitor)) = put {
            keeps(&this.app, place, on, &monitor);
        }
        turn.stands = true;
        drop(turn);
        this.lies();
    });
}

fn scale_of(win: &WebviewWindow) -> f64 {
    win.scale_factor().unwrap_or(1.0)
}

/// Where it was before it was carried or sent away: the way back (`island_put`, "last").
static BEFORE: Mutex<Option<(Option<Spot>, String, String)>> = Mutex::new(None);

/// To a tenth of a pixel: what is less is only noise.
fn tidy(place: Place) -> Place {
    let to = |along: Along| Along(along.0, (along.1 * 10.0).round() / 10.0 + 0.0);
    Place { x: to(place.x), y: to(place.y), ..place }
}

fn keeps(app: &AppHandle, place: Place, on: String, monitor: &Monitor) {
    let now = crate::current(app);
    // On the display the settings mean it goes on following those.
    let is_named = island::named_display(app, &now).is_some_and(|m| m.position() == monitor.position());
    let spot = Spot { on: if is_named { String::new() } else { on }, place: tidy(place) };
    if now.island_spot.as_ref() == Some(&spot) {
        return;
    }
    *lock(&BEFORE) = Some((now.island_spot, now.position, now.edge));
    presence::keep(app, |s| {
        let (position, edge) = spot.place.as_it_was();
        (s.position, s.edge, s.island_spot) = (position.into(), edge.into(), Some(spot));
    });
}

/// Whether there is a place to go back to.
pub fn has_been_elsewhere() -> bool {
    lock(&BEFORE).is_some()
}

/// The menu, the settings' picker and the arrow keys: to one of the places that have a name, or "last", back to
/// where it was. `less`: the system asks for less movement.
#[tauri::command(async)]
pub fn island_put(app: AppHandle, place: String, less: bool) {
    puts(&app, &place, less);
}

/// The settings: off the display it was put on, to the one these words mean. The place is the same there.
#[tauri::command(async)]
pub fn island_screen(app: AppHandle, screen: String) {
    let now = crate::current(&app);
    let mut next = Settings { screen, ..now.clone() }.sanitized();
    if let Some(spot) = next.island_spot.as_mut() {
        spot.on.clear();
    }
    let next = (next.screen, next.island_spot);
    if next == (now.screen, now.island_spot) {
        return;
    }
    presence::keep(&app, |s| (s.screen, s.island_spot) = next);
    stands_there(&app);
}

pub fn puts(app: &AppHandle, place: &str, less: bool) {
    let now = crate::current(app);
    let mut next = now.clone();
    if place == "last" {
        let Some((spot, position, edge)) = lock(&BEFORE).take() else { return };
        (next.island_spot, next.position, next.edge) = (spot, position, edge);
    } else {
        let Some(place) = Place::by_name(place) else { return };
        let on = now.island_spot.as_ref().map(|spot| spot.on.clone()).unwrap_or_default();
        let (position, edge) = place.as_it_was();
        (next.position, next.edge, next.island_spot) = (position.into(), edge.into(), Some(Spot { on, place }));
    }
    if (&next.island_spot, &next.position, &next.edge) == (&now.island_spot, &now.position, &now.edge) {
        return;
    }
    goes_there(app, now, next, less);
}

/// Along a way of its own, where one can see it go.
fn goes_there(app: &AppHandle, now: Settings, next: Settings, less: bool) {
    let settles = |app: &AppHandle| {
        *lock(&BEFORE) = Some((now.island_spot.clone(), now.position.clone(), now.edge.clone()));
        let next = next.clone();
        presence::keep(app, move |s| {
            (s.island_spot, s.position, s.edge) = (next.island_spot, next.position, next.edge);
        });
    };
    let win = island::window(app);
    let from = win.as_ref().and_then(|win| start(app, win));
    let to = island::home(app, &next);
    let (Some(win), Some(from), Some((monitor, stand)), false) = (win, from, to, less || trembles()) else {
        settles(app);
        return stands_there(app);
    };
    if from.monitors[from.on].position() != monitor.position() {
        settles(app);
        return stands_there(app);
    }
    // In a hand it goes where that goes.
    let Some(carried) = begins(app, &win) else { return };
    settles(app);
    runs(carried, move |turn| {
        let (x, y) = from.table.at((stand.panel.0, stand.panel.1));
        let (sx, sy, w, h) = stand.seat.holds(turn.it.size());
        turn.it.goes(Way::goes(from.rect, (x + sx, y + sy, w, h)), &from.table);
        stands(turn, None);
    });
}

/// At once, without a way.
fn stands_there(app: &AppHandle) {
    let handle = app.clone();
    let _ = busy::on_main(app, "carry::stands_there", move || {
        let shared = handle.state::<Shared>();
        island::apply_geometry(&handle, &crate::current(&handle), shared.gate.is_collapsed());
        #[cfg(target_os = "linux")]
        crate::fit_to_island(&handle, &shared.gate);
        pipe::moved(&handle);
        stroll::make_room(&handle);
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicU32;

    fn seat(x: f64) -> Seat {
        Seat { x, y: 20.0, cling: None, left: 0.0, top: 0.0, right: 760.0, bottom: 520.0 }
    }

    const fn at(x: f64) -> Panel {
        (x, 0.0, 760.0, 520.0)
    }

    /// How often it has let go, and how often it fell.
    #[derive(Default)]
    struct Counts(AtomicU32, AtomicU32);

    impl Counts {
        fn are(&self) -> (u32, u32) {
            (self.0.load(Ordering::SeqCst), self.1.load(Ordering::SeqCst))
        }
    }

    impl Goes for Counts {
        fn lets_go(&self) {
            self.0.fetch_add(1, Ordering::SeqCst);
        }

        fn falls(self: &Arc<Self>) {
            self.1.fetch_add(1, Ordering::SeqCst);
        }
    }

    /// Looks every 16 ms, 40 pixels further each time.
    fn looks(n: u16) -> Vec<(Instant, Pair)> {
        let start = Instant::now();
        (0..n).map(|i| (start + Duration::from_millis(16 * u64::from(i)), (f64::from(i) * 40.0, 0.0))).collect()
    }

    #[test]
    fn a_throw_that_was_over_before_anybody_looked_goes_by_the_page_s_word() {
        let went = Went { speed: (2600.0, 0.0), by: (290.0, 0.0) };
        let says = || Some(Some(went));
        // Up already at the first look, or a few looks before it was.
        assert_eq!((told(&looks(1), true, says), told(&looks(4), true, says)), (Some(went), Some(went)));
        assert_eq!(told(&looks(12), true, says), None, "seen all the way, it needs nobody's word");
        // A finger; or a mouse whose button was up before the first look, and which has gone on since.
        assert_eq!(told(&looks(12), false, says), Some(went));
        assert_eq!(told(&looks(1), true, || Some(None)), None, "the system took the press away");
        assert_eq!(told(&looks(1), true, || None), None, "a page that says nothing");
    }

    #[test]
    fn the_page_tells_it_as_rust_reads_it() {
        let went: Went = serde_json::from_str(r#"{"speed":[2600.5,-3],"by":[290,0]}"#).unwrap();
        assert_eq!(went, Went { speed: (2600.5, -3.0), by: (290.0, 0.0) });
        assert!(went.is_real() && !Went { by: (f64::NAN, 0.0), ..went }.is_real());
    }

    #[test]
    fn whoever_goes_gives_the_island_back() {
        static ONE: Slot<Counts> = Slot::new();
        let takes = || {
            let turn = ONE.take(Counts::default()).expect("nobody has it");
            assert!(ONE.take(Counts::default()).is_none(), "one at a time");
            (turn.it.clone(), turn)
        };
        let (it, turn) = takes();
        let ended = std::thread::spawn(move || {
            let _turn = turn;
            panic!("a hand that ends in the middle of it, as it should");
        });
        assert!(ended.join().is_err());
        assert_eq!((ONE.now().is_none(), it.are()), (true, (1, 1)), "its thread ended early");

        // What `run_on_main_thread` does with a word once there is no main thread to hear it.
        let (it, mut turn) = takes();
        let unheard = move || {
            turn.stands = true;
            drop(turn);
        };
        drop(unheard);
        assert_eq!((ONE.now().is_none(), it.are()), (true, (1, 1)), "nobody heard that it stands");

        let (it, mut turn) = takes();
        turn.stands = true;
        drop(turn);
        assert_eq!((ONE.now().is_none(), it.are()), (true, (1, 0)), "it stands");
        assert!(ONE.take(Counts::default()).is_some(), "and can be taken again");
    }

    #[test]
    fn while_only_the_window_moves_nobody_waits() {
        let (mut steps, now) = (Steps::default(), Instant::now());
        assert_eq!(steps.take(at(10.0), seat(380.0), 0.0, now), Next::Drawn(1), "the page hears of it once");
        assert_eq!(steps.drawn(1).map(|step| step.window), Some(at(10.0)));
        for x in 11..40 {
            assert_eq!(steps.take(at(f64::from(x)), seat(380.0), 0.0, now), Next::Goes);
        }
        assert_eq!(steps.take(at(39.0), seat(380.0), 0.0, now), Next::Nothing, "it is there");
    }

    #[test]
    fn the_window_takes_a_step_once_the_page_has_drawn_it() {
        let (mut steps, now) = (Steps::default(), Instant::now());
        let ways: Vec<Next> = (0..8).map(|i| steps.take(at(0.0), seat(100.0 + f64::from(i)), 0.0, now)).collect();
        assert_eq!(ways[5], Next::Drawn(6));
        assert_eq!(ways[6], Next::Nothing, "a page that is behind is told of no more");
        // In the middle of that the window is to move alone: in its turn, after what the page still has to draw.
        assert_eq!(steps.drawn(2).map(|step| step.n), Some(2));
        assert_eq!(steps.take(at(5.0), seat(105.0), 0.0, now), Next::Drawn(7));
        assert_eq!(steps.drawn(6).map(|step| step.window), Some(at(0.0)));
        assert_eq!(steps.drawn(7).map(|step| step.window), Some(at(5.0)));
        assert!(steps.drawn(7).is_none(), "said twice, taken once");
        assert!(steps.waiting.is_empty());
    }

    #[test]
    fn a_page_that_draws_nothing_holds_nobody_up() {
        let (mut steps, now) = (Steps::default(), Instant::now());
        steps.take(at(0.0), seat(100.0), 0.0, now);
        steps.take(at(0.0), seat(101.0), 0.0, now);
        assert_eq!(steps.late(now + LATE), None);
        assert_eq!(steps.late(now + LATE * 2), Some(2));
    }

    #[test]
    fn the_neck_is_drawn_too() {
        let (a, b) = ((seat(10.0), 0.5), (seat(10.0), 0.6));
        assert!(is_seen(&a, &b));
        assert!(!is_seen(&a, &(seat(10.01), 0.5)));
        assert!(is_seen(&a, &(Seat { cling: Some(place::Side::Top), ..seat(10.0) }, 0.5)));
    }
}
