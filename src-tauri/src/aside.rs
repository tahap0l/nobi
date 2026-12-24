//! Tells the island's page what lies below the folded island, and who is in front (`src/island/way.ts` weighs it).
//! Looked at only when something about the windows has changed (`desk.rs`), and not at all while the user wants the
//! island in front of everything and has no rule for any program.
//!
//! It gives way at the first look, and comes back only when two looks some time apart both find room: whoever goes
//! back and forth between two windows sees it neither come nor go.
//!
//! Which program that is goes to the page as the rule the user has made for it and nothing else, and into no log.

use std::collections::BTreeSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::desk::{self, Pane, Rect};
use crate::later::Later;
use crate::settings::Settings;
use crate::way::{self, Below};
use crate::{buddy, island, programs, quiet};

/// `island-way`, as the page reads it (`Below` in way.ts).
#[derive(Clone, Debug, PartialEq, Serialize)]
struct Way {
    below: &'static str,
    /// Something fills the whole display, or somebody has a window by its title: Windows' own help for putting it
    /// somewhere comes to that very spot.
    film: bool,
    rule: Option<String>,
}

impl Way {
    const NOTHING: Way = Way { below: "nothing", film: false, rule: None };

    fn new(below: Below, film: bool, rule: Option<String>) -> Way {
        let below = match below {
            Below::Nothing => "nothing",
            Below::Content => "content",
            Below::End => "end",
        };
        Way { below, film, rule }
    }

    /// How much there is to give way to.
    fn weight(&self) -> u8 {
        let below = match self.below {
            "end" => 2,
            "content" => 1,
            _ => 0,
        };
        below + 3 * u8::from(self.film)
    }
}

/// What was told, and since when there would be less to tell.
struct Told {
    way: Way,
    less: Option<Instant>,
}

static TOLD: Mutex<Told> = Mutex::new(Told { way: Way::NOTHING, less: None });
/// So long there has to be room.
const STAYS: Duration = Duration::from_millis(1100);
static AGAIN: Later = Later::new("aside-again", Duration::from_millis(1200), again);

impl Told {
    /// What there is to tell now; `Err` when it is to be looked at once more before.
    fn hears(&mut self, now: Way, at: Instant) -> Result<Option<Way>, ()> {
        if now.weight() >= self.way.weight() || now.rule != self.way.rule {
            self.less = None;
        } else if at.duration_since(*self.less.get_or_insert(at)) < STAYS {
            return Err(());
        }
        self.less = None;
        if now == self.way {
            return Ok(None);
        }
        self.way = now.clone();
        Ok(Some(now))
    }
}

/// A window goes with a hand that has it by its title.
static TAKEN: AtomicBool = AtomicBool::new(false);

/// The system says so, or that it is over (`desk/`).
#[cfg_attr(target_os = "macos", allow(dead_code))]
pub fn taken(app: &AppHandle, on: bool) {
    if TAKEN.swap(on, Ordering::SeqCst) != on {
        look(app, &desk::panes());
    }
}

/// The page has loaded anew and knows nothing.
pub fn forget(app: &AppHandle) {
    let mut told = TOLD.lock().unwrap_or_else(PoisonError::into_inner);
    (told.way, told.less) = (Way::NOTHING, None);
    drop(told);
    desk::changed(app);
}

fn again(app: &AppHandle) {
    look(app, &desk::panes());
}

/// Whether anybody wants to know.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn matters(app: &AppHandle) -> bool {
    needs_a_look(&crate::current(app))
}

fn needs_a_look(s: &Settings) -> bool {
    s.island_over != "front" || !s.island_apps.is_empty()
}

/// `panes`: the windows as they are now, the front one first. Not on the main thread, which it asks for the displays.
pub fn look(app: &AppHandle, panes: &[Pane]) {
    let s = crate::current(app);
    let way = if needs_a_look(&s) { ways(app, &s, panes) } else { Way::NOTHING };
    let news = TOLD.lock().unwrap_or_else(PoisonError::into_inner).hears(way, Instant::now());
    match news {
        Err(()) => AGAIN.poke(app),
        Ok(None) => {}
        Ok(Some(way)) => {
            let _ = app.emit_to(island::WINDOW_LABEL, "island-way", way);
        }
    }
    #[cfg(target_os = "linux")]
    if TAKEN.load(Ordering::SeqCst) {
        // Nobody tells of the button coming up over another program's window.
        let is_down = crate::hold::Hand::new(false).and_then(|hand| hand.hand()).is_some_and(|(_, down)| down);
        TAKEN.store(is_down, Ordering::SeqCst);
        AGAIN.poke(app);
    }
}

fn ways(app: &AppHandle, s: &Settings, panes: &[Pane]) -> Way {
    // A native Wayland window is seen by nobody; that one is in front is told. What can't be seen is taken to be in
    // the way: of an island at an edge its tabs, and of a free one its page.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WAYLAND_DISPLAY").is_some() && crate::x11::active_window().is_none() {
        let is_free = tauri::Manager::state::<crate::Shared>(app).gate.seat().cling.is_none();
        return Way::new(if is_free { Below::Content } else { Below::End }, false, None);
    }
    let Some((monitor, stand)) = island::home(app, s) else { return Way::NOTHING };
    let (table, scale) = (island::table(&monitor), monitor.scale_factor());
    // The unit windows are told in.
    let unit = if buddy::IN_POINTS { scale } else { 1.0 };
    let in_units = |(x, y, w, h): Rect| (x / unit, y / unit, w / unit, h / unit);
    let (x, y, w, h) = stand.seat.holds(way::PILL);
    let per = table.per_page;
    let pill = in_units((stand.panel.0 + x * per, stand.panel.1 + y * per, w * per, h * per));
    let whole = in_units(table.whole);
    let rule = rule_of(s, panes, whole);
    let film = desk::filled_by(panes, whole).is_some_and(|owner| !quiet::is_at_work(owner));
    let below = way::below(panes, pill, whole, scale / unit);
    Way::new(below, film || TAKEN.load(Ordering::SeqCst), rule)
}

/// The program in front on the island's display: the user may have said how the island is to behave while it is there.
fn rule_of(s: &Settings, panes: &[Pane], whole: Rect) -> Option<String> {
    if s.island_apps.is_empty() {
        return None;
    }
    let name = programs::file_of(front_on(panes, whole)?.owner)?;
    s.island_apps.iter().find(|rule| rule.app.eq_ignore_ascii_case(&name)).map(|rule| rule.how.clone())
}

/// The program in front on the island's display, by its file and by the name people know. Not on the main thread.
pub fn in_front(app: &AppHandle) -> Option<(String, String)> {
    let (monitor, _) = island::home(app, &crate::current(app))?;
    let (table, unit) = (island::table(&monitor), if buddy::IN_POINTS { monitor.scale_factor() } else { 1.0 });
    let (x, y, w, h) = table.whole;
    let panes = desk::panes();
    programs::app_of(front_on(&panes, (x / unit, y / unit, w / unit, h / unit))?.owner)
}

/// A program that has a window, for the list in Settings.
#[derive(Debug, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct Open {
    name: String,
    app: String,
}

/// Every program that has a window open now, by its name. Asked for when the user wants to choose one.
#[tauri::command(async)]
pub fn apps_open() -> Vec<Open> {
    let owners: BTreeSet<u32> = desk::panes().iter().filter(|pane| pane.framed).map(|pane| pane.owner).collect();
    let all: BTreeSet<Open> =
        owners.into_iter().filter_map(programs::app_of).map(|(app, name)| Open { name, app }).collect();
    all.into_iter().collect()
}

/// The window in front of all others on that display.
pub fn front_on(panes: &[Pane], (x, y, w, h): Rect) -> Option<&Pane> {
    let is_here = |at: Rect| {
        let middle = (at.0 + at.2 / 2.0, at.1 + at.3 / 2.0);
        middle.0 >= x && middle.0 < x + w && middle.1 >= y && middle.1 < y + h
    };
    panes.iter().find(|pane| is_here(pane.at) && (pane.framed || pane.at.2 * pane.at.3 >= 0.5 * w * h))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn way(below: Below) -> Way {
        Way::new(below, false, None)
    }

    #[test]
    fn it_gives_way_at_once_and_comes_back_when_that_lasts() {
        let mut told = Told { way: Way::NOTHING, less: None };
        let start = Instant::now();
        let after = |ms: u64| start + Duration::from_millis(ms);
        assert_eq!(told.hears(way(Below::End), after(0)), Ok(Some(way(Below::End))));
        assert_eq!(told.hears(way(Below::End), after(80)), Ok(None));
        // Another window comes to the front, and the browser again half a second later: nothing is told.
        assert_eq!(told.hears(way(Below::Nothing), after(1000)), Err(()));
        assert_eq!(told.hears(way(Below::End), after(1500)), Ok(None));
        assert_eq!(told.hears(way(Below::Nothing), after(2000)), Err(()));
        assert_eq!(told.hears(way(Below::Content), after(2600)), Err(()));
        assert_eq!(told.hears(way(Below::Nothing), after(3200)), Ok(Some(Way::NOTHING)));
        assert_eq!(told.hears(way(Below::Nothing), after(3300)), Ok(None));
    }

    #[test]
    fn a_film_weighs_more_than_anything_below_it() {
        let film = Way::new(Below::Nothing, true, None);
        assert!(film.weight() > way(Below::End).weight());
        let mut told = Told { way: way(Below::End), less: None };
        assert_eq!(told.hears(film.clone(), Instant::now()), Ok(Some(film)));
    }

    #[test]
    fn a_rule_holds_as_soon_as_its_program_is_in_front() {
        let mut told = Told { way: way(Below::End), less: None };
        let ruled = Way { rule: Some("stay".into()), ..way(Below::Content) };
        assert_eq!(told.hears(ruled.clone(), Instant::now()), Ok(Some(ruled)));
        assert_eq!(told.hears(way(Below::Nothing), Instant::now()), Ok(Some(Way::NOTHING)), "and not after it");
    }

    #[test]
    fn whoever_is_in_front_on_the_other_display_says_nothing_here() {
        let pane = |id: u64, x: f64, framed: bool| Pane {
            id,
            owner: id as u32,
            at: (x, 0.0, 800.0, 600.0),
            maximised: false,
            framed,
        };
        let panes = [pane(1, 2000.0, true), pane(2, 100.0, false), pane(3, 100.0, true)];
        let front = |x: f64| front_on(&panes, (x, 0.0, 1920.0, 1080.0)).map(|pane| pane.id);
        assert_eq!(front(0.0), Some(3), "a menu is no program");
        assert_eq!(front(1920.0), Some(1));
        assert_eq!(front(3840.0), None);
    }
}
