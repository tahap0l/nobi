//! Thrown through the air, or fallen off something. The whole way is worked out as it begins, so that it
//! is known where it ends; `stroll.rs` carries the window along it. Everything goes by the mascot's own
//! height, so it looks alike at every size and on every screen, and each of them is built in its own way:
//! a ghost sinks, a robot drops, a penguin slides on and on.

use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::buddy::{self, Pair, LABEL};
use crate::desk::Rect;
use crate::later::Later;
use crate::ledge::{self, Body, Ledge};
use crate::{hold, perch, presence, stand, stroll, talk};

/// How somebody is built.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Build {
    /// Its weight, against the owl's: what is light falls slowly, and the air holds it up.
    weight: f64,
    /// How much of its speed the floor gives back.
    spring: f64,
    /// How much of its speed is left after it has slid along the floor for a second.
    slide: f64,
}

fn build(theme: &str) -> Build {
    let (weight, spring, slide) = match theme {
        "wolf" => (1.1, 0.25, 0.02),
        "hawk" => (0.85, 0.26, 0.02),
        // All arms, and no bone in them.
        "octopus" => (0.95, 0.46, 0.01),
        "lion" => (1.25, 0.2, 0.02),
        "canary" => (0.55, 0.34, 0.02),
        "eagle" => (0.95, 0.24, 0.02),
        "fox" => (0.9, 0.28, 0.02),
        "kangal" => (1.3, 0.18, 0.02),
        // It comes down on its feet and stays there.
        "vancat" => (0.9, 0.1, 0.01),
        "panda" => (1.25, 0.34, 0.06),
        "penguin" => (1.05, 0.24, 0.2),
        "dragon" => (1.15, 0.24, 0.02),
        "chameleon" => (0.85, 0.16, 0.005),
        "robot" => (1.5, 0.12, 0.03),
        "ghost" => (0.16, 0.1, 0.05),
        // As on the moon.
        "astronaut" => (0.34, 0.44, 0.04),
        "cloud" => (0.13, 0.1, 0.05),
        "lantern" => (1.1, 0.2, 0.04),
        // A bead of glass.
        "nazar" => (1.3, 0.52, 0.08),
        "cactus" => (1.2, 0.14, 0.01),
        "mushroom" => (0.75, 0.5, 0.02),
        // Glass on a saucer: it comes down once, and the saucer slides.
        "tea" => (1.2, 0.1, 0.12),
        // It comes down on four springs, and bounds on.
        "stag" => (1.05, 0.38, 0.015),
        // Paper: the air carries it a long way, and it comes down without a sound.
        "paperboat" => (0.22, 0.06, 0.07),
        // Long legs under a light body: it comes down on them, and takes a step.
        "stork" => (0.7, 0.3, 0.04),
        // A bowl full of water: it comes down once, heavily, and slides a little.
        "goldfish" => (1.35, 0.08, 0.1),
        // The heaviest: it comes down like a stone, and lies where it fell.
        "tortoise" => (1.7, 0.03, 0.015),
        // Light, and all spring: it lands on its feet and is off again.
        "squirrel" => (0.6, 0.42, 0.01),
        // Warm air under it: it comes down slowly, and settles.
        "phoenix" => (0.4, 0.16, 0.03),
        // Jelly: it comes down soft, gives, and stays where its sugar sticks.
        "lokum" => (1.15, 0.4, 0.008),
        // Hot air: it hardly falls at all, and drifts on where it touches.
        "balloon" => (0.11, 0.12, 0.06),
        // A ring of crust: light, it bounces on its rim and rolls a good way on.
        "simit" => (0.72, 0.3, 0.28),
        // A ball of spines: small and springy, it bounces twice and rolls on a little.
        "hedgehog" => (0.7, 0.4, 0.09),
        // Heavy and wet: it comes down on its belly, and slides like a seal on a rock.
        "seal" => (1.3, 0.14, 0.24),
        // Its own wings hold it: it comes down slowly, and hardly touches the ground.
        "bee" => (0.28, 0.2, 0.03),
        _ => (1.0, 0.28, 0.03),
    };
    Build { weight, spring, slide }
}

/// A step of the way, in seconds.
const STEP: f64 = 1.0 / 60.0;
/// No way takes longer.
const LONGEST: f64 = 6.0;
/// Falling, in its own heights a second and a second; and the fastest throw, in heights a second.
const GRAVITY: f64 = 17.0;
const FASTEST: f64 = 16.0;
/// What the air takes from the speed of an owl in a second.
const AIR: f64 = 0.25;
/// The floor gives back less than this, in heights a second, and it stands.
const STANDS: f64 = 1.4;
/// Slower than this, in widths a second, it has stopped sliding.
const STOPS: f64 = 0.4;
/// A somersault takes so long at least.
const TURN_MS: u64 = 320;

/// What the page draws on the way (`buddy-flies`).
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Flight {
    pub ms: u64,
    /// When it hits something, in milliseconds from the start, and how hard (0..1).
    pub hits: Vec<(u64, f64)>,
    /// Somersaults on the way to the first of them; less than none: to the left.
    pub turns: i32,
    /// It lands dizzy.
    pub dizzy: bool,
    /// A hand has sent it onto a window, where it sits from now on.
    pub seat: bool,
}

/// Where its feet are at every step, what the page has to know of it, and what it comes to stand on.
struct Course {
    feet: Vec<Pair>,
    flight: Flight,
    on: Ledge,
}

/// Let go of at `from` and so fast (a second), in `room`, where `all` is there to stand on.
fn course(from: Pair, v: Pair, all: &[Ledge], room: Rect, body: Body, build: Build) -> Course {
    let (tall, wide) = (body.tall, body.wide);
    let (left, right) = (room.0 + wide / 2.0, room.0 + room.2 - wide / 2.0);
    let (top, floor) = (room.1 + tall, room.1 + room.3);
    let speed = v.0.hypot(v.1).min(FASTEST * tall);
    let k = speed / v.0.hypot(v.1).max(1.0);
    let (mut vx, mut vy) = (v.0 * k, v.1 * k);
    let (mut x, mut y) = (from.0.clamp(left.min(right), right.max(left)), from.1.min(floor));
    let hard = |v: f64| (v.abs() / (14.0 * tall)).clamp(0.1, 1.0);
    let held = (-AIR / build.weight * STEP).exp();
    let (mut feet, mut hits) = (vec![(x, y)], Vec::new());
    let mut on = None;
    for n in 1..=(LONGEST / STEP) as u64 {
        let ms = n * 1000 / 60;
        if on.is_none() {
            // Whatever it is made of, nobody waits for it for ever.
            let hurry = 1.0 + (1.3 * (n as f64 * STEP - 1.1).max(0.0)).powi(2);
            let was = y;
            vy = (vy + GRAVITY * tall * build.weight * hurry * STEP) * held;
            vx *= held;
            (x, y) = (x + vx * STEP, y + vy * STEP);
            if x < left || x > right {
                hits.push((ms, 0.6 * hard(vx)));
                x = x.clamp(left.min(right), right.max(left));
                vx *= -0.45;
            }
            if y < top {
                y = top;
                vy = 0.3 * vy.abs();
            }
            if let Some(edge) = ledge::caught(all, was, (x, y)).filter(|_| vy > 0.0) {
                y = edge.y;
                hits.push((ms, hard(vy)));
                // A title bar is a narrow place: it holds on there.
                let holds_on = edge.on.is_some();
                if vy * build.spring >= STANDS * tall {
                    vy *= -build.spring;
                    vx *= if holds_on { 0.25 } else { 0.6 };
                } else {
                    on = Some(edge);
                    vx = if holds_on { 0.0 } else { vx };
                }
            }
        } else if let Some(aside) = on.map(|edge: Ledge| x.clamp(edge.x0, edge.x1) - x).filter(|by| *by != 0.0) {
            // Over the buttons of a title bar nobody stays.
            x += if aside.abs() < 1.0 { aside } else { aside * (1.0 - (-STEP / 0.06).exp()) };
        } else {
            vx *= build.slide.powf(STEP);
            x += vx * STEP;
            if x < left || x > right {
                x = x.clamp(left.min(right), right.max(left));
                vx = 0.0;
            }
        }
        feet.push((x, y));
        if on.is_some_and(|edge| x >= edge.x0 && x <= edge.x1) && vx.abs() < STOPS * wide {
            break;
        }
    }
    let on = on.unwrap_or(all[0]);
    let first = hits.first().map_or(0, |hit: &(u64, f64)| hit.0);
    let turns = if speed < 6.0 * tall { 0 } else { 1 + u64::from(speed > 13.0 * tall) }.min(first / TURN_MS) as i32;
    let flight = Flight {
        ms: (feet.len() as u64 - 1) * 1000 / 60,
        hits,
        turns: if v.0 < 0.0 { -turns } else { turns },
        dizzy: turns != 0 && speed > 8.0 * tall,
        seat: false,
    };
    Course { feet, flight, on }
}

/// Off it goes from where it stands, so fast (in the unit of places, a second), and sits on the window it comes
/// to rest on. `lives`: a hand sent it, and on the floor it lives where that is. Where it has only fallen, it
/// goes home from after a while.
pub fn fling(app: &AppHandle, v: Pair, lives: bool) {
    let s = crate::current(app);
    let (Some(win), Some((foot, body))) = (buddy::window(app), stand::body()) else { return };
    let (all, room) = (perch::ledges(app, foot, body), stand::room(app, foot));
    let Some(room) = room.filter(|_| !all.is_empty()) else { return };
    presence::in_the_open(app);
    let Course { feet, flight, on } = course(foot, v, &all, room, body, build(&s.mascot_theme));
    let flight = Flight { seat: lives && on.on.is_some(), ..flight };
    let end = *feet.last().unwrap_or(&foot);
    let handle = app.clone();
    let lands = move |cut: Option<Pair>| match (cut, on.on) {
        (Some(foot), _) => then(&handle, foot, "fall"),
        (None, Some(window)) => perch::sit(&handle, window, end, false),
        (None, None) if lives => {
            if let Some(corner) = stand::over(end) {
                presence::lives_at(&handle, corner, "");
            }
            buddy::go_home(&handle);
        }
        (None, None) => {
            then(&handle, end, "home");
            stroll::was_put(&handle);
        }
    };
    if hold::is_still(app) {
        stroll::end();
        if let Some(corner) = stand::over(end) {
            stand::put(app, corner, s.buddy_size, "");
        }
        return lands(None);
    }
    let _ = app.emit_to(LABEL, "buddy-flies", &flight);
    stroll::through(win, feet, Duration::from_millis(flight.ms), lands);
}

/// Where its feet are, and what it does from there if nothing else comes of it.
static LEFT: Mutex<Option<(Pair, &'static str)>> = Mutex::new(None);
/// Its flight was cut short, by the bubble or a finger: it hangs there for a moment, and falls on.
static FALLS: Later = Later::new("mascot-falls", Duration::from_millis(600), goes_on);
/// It fell off a window: it takes a breath, and goes home.
static HOME: Later = Later::new("mascot-home", Duration::from_secs(5), goes_on);

fn then(app: &AppHandle, foot: Pair, what: &'static str) {
    *LEFT.lock().unwrap_or_else(PoisonError::into_inner) = Some((foot, what));
    goes_on_later(app, what);
}

fn goes_on_later(app: &AppHandle, what: &str) {
    if what == "home" { &HOME } else { &FALLS }.poke(app);
}

/// The page does it, unless a hand is on it.
fn goes_on(app: &AppHandle) {
    let left = *LEFT.lock().unwrap_or_else(PoisonError::into_inner);
    let (Some((foot, what)), Some((is, _))) = (left, stand::body()) else { return };
    let has_moved = (is.0 - foot.0).abs() > 3.0 || (is.1 - foot.1).abs() > 3.0;
    if has_moved || !presence::is_out() || stroll::is_on() || perch::is_seated() || hold::has_it() {
        return;
    }
    if talk::is_open() {
        return goes_on_later(app, what);
    }
    let _ = app.emit_to(LABEL, "buddy-do", what);
}

/// It was let go of in the air without being carried anywhere: on it falls.
#[tauri::command(async)]
pub fn buddy_fall(app: AppHandle) {
    fling(&app, (0.0, 0.0), true);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ledge::tests::{pane, OWL, ROOM};

    fn windows() -> Vec<Ledge> {
        let panes = [pane(1, 400.0, 300.0, 800.0, 200.0), pane(2, 900.0, 700.0, 700.0, 300.0)];
        ledge::ledges(&panes, ROOM, OWL, false)
    }

    fn flies(theme: &str, from: Pair, v: Pair) -> Course {
        course(from, v, &windows(), ROOM, OWL, build(theme))
    }

    #[test]
    fn every_mascot_has_a_build_of_its_own_and_so_has_the_owl() {
        let builds: Vec<Build> = crate::settings::MASCOT_THEMES.iter().map(|theme| build(theme)).collect();
        for (i, a) in builds.iter().enumerate() {
            assert!(a.weight > 0.1 && a.weight < 2.0 && a.spring < 0.6 && a.slide < 0.3, "{a:?}");
            assert!(!builds[..i].contains(a), "{} is built like another", crate::settings::MASCOT_THEMES[i]);
        }
    }

    #[test]
    fn whoever_is_thrown_lands_inside_on_something_and_soon() {
        for theme in crate::settings::MASCOT_THEMES {
            for vx in [-9000.0, -1134.0, -300.0, 0.0, 700.0, 4000.0] {
                for vy in [-9000.0, -648.0, 0.0, 900.0, 6000.0] {
                    for from in [(960.0, 200.0), (60.0, 1030.0), (1870.0, 500.0)] {
                        let Course { feet, flight, on } = flies(theme, from, (vx, vy));
                        let what = format!("{theme} {vx},{vy} from {from:?}: {flight:?}");
                        let end = feet[feet.len() - 1];
                        assert_eq!(end.1, on.y, "{what}");
                        assert!(end.0 >= on.x0 && end.0 <= on.x1, "{what}: on what it stands on");
                        let inside = |p: &Pair| p.0 >= 48.0 && p.0 <= 1872.0 && p.1 >= 123.9 && p.1 <= 1040.0;
                        assert!(feet.iter().all(inside), "{what}");
                        assert!(flight.ms < 4200, "{what}");
                        assert!(flight.hits.iter().all(|&(at, hard)| at <= flight.ms && hard > 0.0 && hard <= 1.0));
                        assert!(!flight.hits.is_empty(), "{what}");
                    }
                }
            }
        }
    }

    #[test]
    fn up_and_to_the_right_it_comes_down_on_the_window_there() {
        let course = flies("owl", (760.0, 1040.0), (420.0, -1900.0));
        assert_eq!(course.on.on, Some(2));
        assert_eq!(course.flight.turns, 2.min((course.flight.hits[0].0 / TURN_MS) as i32), "over it goes");
        assert!(flies("owl", (760.0, 1040.0), (-420.0, -1900.0)).flight.turns < 0, "to the left the other way round");
    }

    #[test]
    fn over_the_buttons_of_a_window_it_moves_aside() {
        let course = flies("owl", (1180.0, 250.0), (0.0, 0.0));
        let end = course.feet[course.feet.len() - 1];
        assert_eq!((course.on.on, end), (Some(1), (course.on.x1, 300.0)), "it does not fall through them");
        assert!(end.0 < 1200.0 - 115.0 && course.flight.ms < 1300, "{end:?} {:?}", course.flight);
        assert!(course.feet.windows(2).all(|p| (p[0].0 - p[1].0).abs() < 30.0), "and does not jump there");
    }

    #[test]
    fn a_fall_is_no_throw() {
        // Its window is gone from under it: on the next one below, without a somersault.
        let course = flies("owl", (1000.0, 300.6), (0.0, 0.0));
        assert_eq!((course.on.on, course.flight.turns, course.flight.dizzy), (Some(2), 0, false));
        assert!(course.flight.ms > 300 && course.flight.ms < 1100, "{:?}", course.flight);
        assert!(course.feet.iter().all(|p| p.0 == 1000.0), "straight down");
    }

    #[test]
    fn they_fall_as_they_are_built() {
        let falls = |theme: &str| flies(theme, (100.0, 200.0), (0.0, 0.0)).flight;
        assert!(falls("ghost").ms > 2 * falls("owl").ms, "a ghost sinks");
        assert!(falls("cloud").hits.len() == 1, "and a cloud settles");
        assert!(falls("robot").hits[0].0 < falls("owl").hits[0].0, "a robot drops");
        assert!(falls("nazar").hits.len() > falls("robot").hits.len(), "a bead of glass bounces");
        let slides = |theme: &str| {
            let feet = flies(theme, (100.0, 1040.0), (1500.0, 0.0)).feet;
            feet[feet.len() - 1].0 - 100.0
        };
        assert!(slides("penguin") > 1.8 * slides("wolf"), "{} against {}", slides("penguin"), slides("wolf"));
    }
}
