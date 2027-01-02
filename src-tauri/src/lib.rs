// Nobi — app wiring and the commands the two windows call.
//
// Network access is limited to what Settings → About lists: whoever answers for an AI (chatgpt.rs,
// mind/makers.rs) or talks out loud (live.rs), the opt-in weather card (widgets/weather.rs), the calendars the
// user has added (agenda/calendars.rs), the exchange rates (rates.rs), the update check (update.rs), the opt-in
// package check (packages.rs) and the opt-in phone (phone.rs).
// Optional API credentials use the OS vault.
// Safety decisions (risk, rules, hold) stay in Rust; the windows only ask.

mod accident;
mod agenda;
mod agent_hooks;
mod agents;
mod app_icon;
mod aside;
mod assistant;
mod audit;
mod awake;
mod beside;
mod bounds;
mod brake;
mod buddy;
mod busy;
mod call;
mod carry;
mod chat;
mod chatgpt;
mod checks;
mod cinema;
mod clash;
mod claude_mod;
mod codex;
mod command;
#[cfg(test)]
mod contract;
mod controls;
mod desk;
mod dictate;
mod display;
mod enclosed;
mod far;
mod finish;
mod fling;
mod focus;
mod found;
mod given;
mod hands;
mod hold;
mod hooks;
mod hotkeys;
mod i18n;
mod inputguard;
mod island;
mod island_menu;
mod its_window;
mod jsonc;
mod jump;
mod keeper;
mod knitted;
mod knock;
mod later;
mod launch;
mod ledge;
mod leftover;
#[cfg(not(windows))]
mod let_go;
mod letter;
mod live;
mod log;
mod look;
#[cfg(target_os = "macos")]
mod mac_fullscreen;
/// Seen from outside by its test alone (tests/mac_panel.rs).
#[cfg(target_os = "macos")]
#[doc(hidden)]
pub mod mac_panel;
#[cfg(target_os = "macos")]
mod mac_track;
mod machine;
mod made;
mod mascot_menu;
mod mcp;
mod me;
mod menu;
mod migrate;
mod mind;
mod misread;
mod moment;
#[cfg(target_os = "linux")]
mod motion;
mod muse;
mod noted;
mod nudge;
mod occasion;
mod open;
mod packages;
mod past;
mod perch;
mod phone;
mod picker;
mod picture_head;
mod pipe;
mod place;
mod planned;
mod plans;
mod point;
mod post;
mod practice;
mod presence;
mod programs;
mod project_notes;
mod prompts;
mod pull;
mod pulse;
mod quiet;
mod rates;
mod redact;
mod rescale;
mod revive;
mod risk;
mod room;
mod rules;
mod said;
mod selfstart;
mod settings;
mod shelf;
mod sitting;
mod snap;
mod sounds;
mod speech;
mod stand;
mod standing;
mod stoop;
mod strip;
mod stroll;
mod suggest;
mod surroundings;
mod sys;
mod talk;
mod tell;
mod timers;
mod trap;
mod tray;
mod typing;
mod undo;
mod until;
mod update;
mod way;
mod whose;
mod widgets;
#[cfg(windows)]
mod win_user;
mod worktree;
mod worktrees;
#[cfg(target_os = "linux")]
mod x11;
mod zoom;

use std::io::Write;
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant, SystemTime};

use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;

use far::Here;
use hooks::{HookPreview, HookStatus};
use hotkeys::HotkeyStatus;
use i18n::{is_tr, pick, say};
use island::{PollGate, ScreenInfo};
use picker::{Ask, What};
use pipe::{Health, Pending};
use rules::SessionGrants;
use settings::Settings;

/// Keeps spawned helpers from flashing a console window (Windows only; there is
/// nothing to flash elsewhere).
fn quiet_spawn(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    cmd
}

pub struct Shared {
    pub settings: Mutex<Settings>,
    pub gate: Arc<PollGate>,
    pub hotkeys: Mutex<Vec<HotkeyStatus>>,
    /// Shortcuts that turned out to be letters at this start (`hotkeys::letters`): what each was,
    /// what it is now (empty: the user's own, which does nothing), and the letter.
    pub hotkey_letters: Vec<(String, String, String)>,
}

fn current(app: &AppHandle) -> Settings {
    app.state::<Shared>().settings.lock().unwrap().clone()
}

fn apply_geometry(app: &AppHandle, s: &Settings, collapsed: bool) {
    #[cfg(not(target_os = "linux"))]
    island::apply_geometry(app, s, collapsed);
    // GTK is for the main thread alone, and settings are saved on another.
    #[cfg(target_os = "linux")]
    {
        let (handle, s) = (app.clone(), s.clone());
        let _ = crate::busy::on_main(app, "apply_geometry", move || {
            island::apply_geometry(&handle, &s, collapsed);
            fit_to_island(&handle, &handle.state::<Shared>().gate);
        });
    }
}

/// Linux: which part of the island's window is drawn, and which takes the mouse. On the main thread.
/// Whether the window is cut to the island, and has to hear of every step it makes.
#[cfg(target_os = "linux")]
pub(crate) fn fit_to_island(app: &AppHandle, gate: &island::PollGate) -> bool {
    debug_assert!(gtk::is_initialized_main_thread());
    let cut = island::fit_shape(app, gate);
    island::fit_input(app, gate);
    cut
}

/// A page says how large its pixels are: the system's text size is in it (zoom.rs).
#[tauri::command]
fn page_scale(window: tauri::WebviewWindow, shared: State<Shared>, ratio: f64) {
    if zoom::heard(&window, ratio) {
        let s = shared.settings.lock().unwrap().clone();
        apply_geometry(window.app_handle(), &s, shared.gate.collapsed.load(Ordering::Relaxed));
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BootInfo {
    settings: Settings,
    system_lang: &'static str,
    /// Hooks were installed the last time Nobi saved its settings, but are not
    /// in ~/.claude/settings.json now (removed by hand, by an uninstall, by another tool).
    hooks_lost: bool,
    /// They are there, and from a Nobi that couldn't do with them what this one can: to be renewed.
    hooks_old: bool,
    /// ~/.claude/settings.json is there but couldn't be read: whether the
    /// hooks are in it is unknown (`hooks::HookStatus::read_error`).
    hooks_unreadable: bool,
    /// Codex and Cursor connections the move from 2.x took out, for two
    /// weeks after it (`agent_hooks::lost_in_move`); Settings says so until
    /// they are connected again.
    agents_lost: Vec<agent_hooks::Provider>,
    /// Nobody has used Nobi here before: the island shows what it is for (`practice.rs`).
    first_start: bool,
    /// Spoken commands were in use here until this start (`leftover.rs`).
    voice_gone: bool,
    screen: ScreenInfo,
    /// How the island sits in its window (`place.rs`).
    seat: place::Seat,
    version: String,
    hook_path: String,
    /// "windows", "macos" or "linux": the front end words a few things differently.
    platform: &'static str,
    /// Whether "quiet in full screen" can work on this OS.
    fullscreen_supported: bool,
    /// Whether this computer can tell that somebody is in a call.
    call_supported: bool,
    /// Whether Nobi moves the mascot's window itself while a mouse carries it (`hold::carries`).
    carries: bool,
    /// A Wayland session: what the island can't do there isn't offered (`way::is_wayland`).
    wayland: bool,
    /// settings.json was there but could not be used at start: what happened and
    /// what to do. Defaults (or every value that could be read) are in use, and
    /// nothing is saved over the file until Nobi restarts. Null otherwise.
    settings_load_error: Option<String>,
    /// Whether the island may approve a request that needs a hold (HIGH and
    /// CRITICAL). False on Linux, where a program's fake click cannot be told
    /// from a real one: there such requests are decided in the terminal, and
    /// Rust refuses an island approval with `terminal_only`.
    hold_approvals: bool,
    /// When Nobi ended by accident a moment before this start (`accident::news`), in ms.
    accident: Option<u64>,
    /// Shortcuts that are letters on this keyboard (`Shared::hotkey_letters`).
    hotkey_letters: Vec<(String, String, String)>,
    /// Which agents' hooks are in their files now. The island's empty view goes
    /// by this, not by the stored `hooksInstalled` preference; `hooks-changed`
    /// brings it again after a connection changes.
    hooks: HookConnections,
}

/// Which agents are connected: their hooks are in their own files now (Claude
/// Code's as `hooks_installed_now` reads it).
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
struct HookConnections {
    claude: bool,
    codex: bool,
    cursor: bool,
    gemini: bool,
    qwen: bool,
    copilot: bool,
    antigravity: bool,
    amp: bool,
    opencode: bool,
    /// Those that came later, each only where it is connected.
    #[serde(flatten)]
    more: std::collections::BTreeMap<&'static str, bool>,
}

fn hook_connections(claude: &hooks::HookStatus, recorded: bool) -> HookConnections {
    use agent_hooks::Provider;
    HookConnections {
        claude: hooks_installed_now(claude, recorded),
        codex: agent_hooks::status(Provider::Codex).installed,
        cursor: agent_hooks::status(Provider::Cursor).installed,
        gemini: agent_hooks::status(Provider::Gemini).installed,
        qwen: agent_hooks::status(Provider::Qwen).installed,
        copilot: agent_hooks::status(Provider::Copilot).installed,
        antigravity: agent_hooks::status(Provider::Antigravity).installed,
        amp: agent_hooks::status(Provider::Amp).installed,
        opencode: agent_hooks::status(Provider::Opencode).installed,
        more: Provider::all()
            .skip_while(|provider| *provider != Provider::Opencode)
            .skip(1)
            .chain(agent_hooks::tools())
            .filter(|provider| agent_hooks::status(*provider).installed)
            .map(|provider| (provider.name(), true))
            .collect(),
    }
}

/// Tells the island which agents are connected, after a connection changed.
fn tell_hooks(app: &AppHandle, connections: HookConnections) {
    let _ = app.emit_to(island::WINDOW_LABEL, "hooks-changed", connections);
}

/// Codex and Cursor connections the move from 2.x took out, worked out once
/// at start (`BootInfo::agents_lost`).
struct AgentsLost(Vec<agent_hooks::Provider>);

/// There was no settings file as Nobi started, nor anything to bring over from 2.x.
struct FirstStart(bool);

/// Which agents' connections the move took out: 3.0.0's Windows installer ran
/// the old uninstaller as a full uninstall, whose `--remove-hooks` removed
/// them, and nothing recorded them (later installers run it as an update,
/// which leaves them alone). Looked for only in the two weeks after a move.
fn agents_lost_in_move(migrated: bool) -> Vec<agent_hooks::Provider> {
    let Some(moved_at) = migrate::recent_move().or_else(|| migrated.then(SystemTime::now)) else {
        return Vec::new();
    };
    [agent_hooks::Provider::Codex, agent_hooks::Provider::Cursor]
        .into_iter()
        .filter(|provider| agent_hooks::lost_in_move(*provider, moved_at))
        .collect()
}

/// Whether Nobi's hooks are installed, as Nobi records it: what settings.json
/// says, or what was recorded before while the file can't be read — an
/// unreadable file says nothing about the hooks in it, and a lock that passes
/// must not clear the record.
fn hooks_installed_now(status: &hooks::HookStatus, recorded: bool) -> bool {
    if status.read_error.is_some() {
        recorded
    } else {
        status.installed
    }
}

/// Hooks recorded as installed are no longer in a settings.json that could be read.
fn hooks_lost(status: &hooks::HookStatus, recorded: bool) -> bool {
    recorded && !status.installed && status.read_error.is_none()
}

#[tauri::command(async)]
fn boot(
    app: AppHandle,
    window: tauri::WebviewWindow,
    shared: State<Shared>,
    agents_lost: State<AgentsLost>,
    first_start: State<FirstStart>,
) -> BootInfo {
    if window.label() == island::WINDOW_LABEL {
        aside::forget(&app);
    }
    let mut settings = shared.settings.lock().unwrap().clone();
    // The real state of ~/.claude/settings.json wins over whatever we stored —
    // when it can be read.
    let status = hooks::status();
    let hooks_lost = hooks_lost(&status, settings.hooks_installed);
    let hooks = hook_connections(&status, settings.hooks_installed);
    settings.hooks_installed = hooks_installed_now(&status, settings.hooks_installed);
    let screen = island::screen_info(&app, &settings);
    let first_start = first_start.0 && !settings.onboarded;
    BootInfo {
        settings,
        system_lang: i18n::system_lang(),
        hooks_lost,
        hooks_old: status.installed && status.stale,
        hooks_unreadable: status.read_error.is_some(),
        agents_lost: agents_lost.0.clone(),
        first_start,
        voice_gone: leftover::voice_gone(),
        screen,
        seat: shared.gate.seat(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        hook_path: settings::hook_exe_path().to_string_lossy().to_string(),
        platform: sys::PLATFORM,
        fullscreen_supported: sys::FULLSCREEN_SUPPORTED,
        call_supported: call::can_tell(),
        carries: hold::carries(&window),
        wayland: way::is_wayland(),
        settings_load_error: settings::load_problem(),
        hold_approvals: inputguard::vouches_for_holds(),
        // The island tells the user; the settings window asks for the same facts later.
        accident: (window.label() == island::WINDOW_LABEL).then(accident::news).flatten(),
        hotkey_letters: app.state::<Shared>().hotkey_letters.clone(),
        hooks,
    }
}

/// Stores new preferences and applies whatever they change. They take effect
/// at once; the file follows on a thread of its own (`keeper`), and they stay
/// in effect even when it cannot be written (a full disk, or a file that could
/// not be read at start).
///
/// Starting at login is the exception: when the OS refuses the change, the
/// setting keeps its old value and a `settings-warning` says why, instead of a
/// switch that shows on while nothing starts at login.
///
/// Called from the main thread (the tray, a menu) and from beside it (the
/// settings window's saves, a shortcut): nothing here holds a lock while it
/// waits for the main thread, and whatever the change means for a window is
/// read from the preferences as they are by then, so that two changes at once
/// can't leave the older one on the screen.
fn apply_settings(app: &AppHandle, next: Settings, autostart_is_the_os_state: bool) -> Settings {
    let mut next = next.sanitized();
    let shared = app.state::<Shared>();
    let mut refused = None;
    if !autostart_is_the_os_state && current(app).autostart != next.autostart {
        if let Err(err) = set_autostart(app, next.autostart) {
            log::line(format!("autostart: {err}"));
            next.autostart = !next.autostart;
            refused = Some(err);
        }
    }
    let prev = {
        let mut cur = shared.settings.lock().unwrap();
        // Only the mascot's window moves it; a settings window opened before the
        // last drag must not put it back where it was.
        next.buddy_pos = cur.buddy_pos.map(|pos| stand::regrown(pos, cur.buddy_size, next.buddy_size));
        next.buddy_edge = cur.buddy_edge.clone();
        next.keeps_the_spot_of(&cur);
        // Nor may it call it back; switching it on does.
        next.buddy_away = if next.buddy && !cur.buddy { 0 } else { cur.buddy_away };
        // The hat it knitted it wears until the user chooses clothes, or the same ones once more.
        let still_on = next.knitted.day != 0 && next.mascot_outfit == cur.mascot_outfit;
        next.knitted = if still_on { cur.knitted } else { cur.knitted.taken_off() };
        // A yes to asking somebody is given by a press of its own, and so is the way to the user's server.
        next.mind_told = cur.mind_told.clone();
        next.mind_address = cur.mind_address.clone();
        // The ready-made reasons are Nobi's words, as long as nobody has changed them.
        if next.language != cur.language {
            let ready = |pref: &str| settings::default_deny_reasons(i18n::of(pref));
            if next.deny_reasons == ready(&cur.language) {
                next.deny_reasons = ready(&next.language);
            }
        }
        std::mem::replace(&mut *cur, next.clone())
    };
    keeper::changed(app);
    agent_hooks::tools_are(&next.other_agents);
    if prev.buddy_size != next.buddy_size {
        stand::resize(app, next.buddy_size);
    }
    if prev.buddy_roam != next.buddy_roam && next.buddy_roam == "still" {
        buddy::go_home(app);
    }
    // The tray's check marks, wherever the change came from.
    if (prev.dnd, prev.dnd_until, prev.buddy) != (next.dnd, next.dnd_until, next.buddy) {
        tray::sync(&next);
    }
    if (&prev.screen, &prev.position, &prev.edge, prev.island_size, &prev.island_spot)
        != (&next.screen, &next.position, &next.edge, next.island_size, &next.island_spot)
    {
        let collapsed = shared.gate.collapsed.load(Ordering::Relaxed);
        apply_geometry(app, &current(app), collapsed);
    }
    if prev.language != next.language {
        i18n::apply(&next.language);
        // The relay's status line speaks it too.
        std::thread::spawn(hooks::note_language);
        tray::relabel(app);
        if let Some(win) = settings_window(app) {
            let _ = win.set_title(pick("Nobi — Settings", "Nobi — Ayarlar"));
        }
        pipe::tell_reach(app);
    }
    if prev.hotkeys != next.hotkeys || prev.language != next.language {
        hotkeys::apply(app, &next);
    }
    if prev.undo_days != next.undo_days {
        let days = next.undo_days;
        std::thread::spawn(move || {
            undo::tidy(days);
            if days == 0 {
                snap::off();
            }
        });
    }
    if prev.awake_agents != next.awake_agents {
        awake::look_again();
    }
    let of_the_phone = |s: &Settings| (s.phone_approvals && s.phone_work, s.language.clone());
    if of_the_phone(&prev) != of_the_phone(&next) {
        phone::settle(app);
    }
    if prev.not_shared != next.not_shared {
        for label in [island::WINDOW_LABEL, buddy::LABEL, talk::LABEL] {
            if let Some(win) = app.get_webview_window(label) {
                island::keep_from_view(&win, &next);
            }
        }
    }
    tell_settings(app);
    let of_the_desk =
        |s: &Settings| (s.quiet_fullscreen, s.island_over.clone(), s.island_apps.clone(), s.island_spot.clone());
    if of_the_desk(&prev) != of_the_desk(&next) || (&prev.position, &prev.edge) != (&next.position, &next.edge) {
        desk::changed(app);
    }
    // After the page has heard: it comes in the look and the voice just chosen.
    if prev.buddy != next.buddy || prev.buddy_when != next.buddy_when {
        presence::settle(app);
    }
    if let Some(detail) = refused {
        let _ = app.emit("settings-warning", serde_json::json!({ "code": "autostart_failed", "detail": detail }));
    }
    next
}

/// Keeps every window in step: they hear the preferences as they are when the
/// main thread gets to it, so of two changes at once the later is the last word.
fn tell_settings(app: &AppHandle) {
    let handle = app.clone();
    let _ = crate::busy::on_main(app, "tell_settings", move || {
        let _ = handle.emit("settings-changed", current(&handle));
    });
    agenda::satchel::changed(app);
}

/// `apply_settings` for callers with nobody to show a failed save to (the
/// island's buttons, the tray, the mascot): it is logged.
fn store(app: &AppHandle, next: Settings) -> Settings {
    apply_settings(app, next, false)
}

/// `apply_settings` for the settings window, which shows a failed save: it
/// waits for the disk, so never on the main thread. The error is the one that
/// window understands (`save_failed: …`, `settings_unreadable`).
fn try_store(app: &AppHandle, next: Settings) -> Result<Settings, String> {
    let stored = apply_settings(app, next, false);
    keeper::written(app).map(|()| stored)
}

fn set_autostart(app: &AppHandle, on: bool) -> Result<(), String> {
    let manager = app.autolaunch();
    if on { manager.enable() } else { manager.disable() }.map_err(|e| e.to_string())
}

/// At start, the "Start at login" switch follows the OS. A login entry removed
/// outside Nobi (Task Manager, Login Items, the desktop's autostart settings,
/// a cleanup tool) turns the setting off instead of being put back over that
/// choice. On Linux the desktop may switch the entry off instead of removing it
/// (`Hidden=true`, `X-GNOME-Autostart-enabled=false`), which counts the same;
/// an entry that is on gets its `Exec=` line brought up to date — it names the
/// program by path, and an AppImage replaced by a newer file has a new one —
/// and nothing else of it is touched.
fn reconcile_autostart(app: &AppHandle) {
    if !current(app).autostart {
        return;
    }
    let Some(manager) = app.try_state::<tauri_plugin_autostart::AutoLaunchManager>() else { return };
    let switched_off = |how: &str| {
        log::line(format!("autostart: the login entry is {how} (changed outside Nobi); the setting follows it"));
        let mut s = current(app);
        s.autostart = false;
        // A failed save is logged; the switch shows the truth meanwhile.
        apply_settings(app, s, true);
    };
    match manager.is_enabled() {
        Ok(true) =>
        {
            #[cfg(target_os = "linux")]
            if refresh_login_entry(app) == LoginEntry::SwitchedOff {
                switched_off("switched off");
            }
        }
        Ok(false) => switched_off("gone"),
        Err(err) => log::line(format!("autostart: could not check the login entry: {err}")),
    }
}

#[cfg(target_os = "linux")]
#[derive(PartialEq)]
enum LoginEntry {
    On,
    SwitchedOff,
}

/// Linux: reads Nobi's XDG autostart entry, says whether the desktop
/// switched it off, and points its `Exec=` at the program running now — the
/// program alone: what the user wrote around it stays (`sys::login_entry_for`).
#[cfg(target_os = "linux")]
fn refresh_login_entry(app: &AppHandle) -> LoginEntry {
    // Where the autostart plugin keeps it, under the name it gives it.
    let file = sys::home().join(".config").join("autostart").join(format!("{}.desktop", app.package_info().name));
    let text = match std::fs::read_to_string(&file) {
        Ok(text) => text,
        Err(err) => {
            log::line(format!("autostart: could not read the login entry {}: {err}", file.display()));
            return LoginEntry::On;
        }
    };
    if sys::login_entry_switched_off(&text) {
        return LoginEntry::SwitchedOff;
    }
    // The program the plugin names: the AppImage when there is one.
    let program = app
        .env()
        .appimage
        .map(std::path::PathBuf::from)
        .or_else(|| std::env::current_exe().ok())
        .map(|p| p.display().to_string());
    let exists = |path: &str| std::path::Path::new(path).exists();
    if let Some(updated) = program.and_then(|program| sys::login_entry_for(&text, &program, exists)) {
        match std::fs::write(&file, updated) {
            Ok(()) => log::line("autostart: the login entry now starts this copy of Nobi"),
            Err(err) => log::line(format!("autostart: could not refresh the login entry: {err}")),
        }
    }
    LoginEntry::On
}

/// Saves new preferences; rejects with `save_failed: …` or `settings_unreadable`
/// when settings.json could not be written (the change is in effect until a restart).
#[tauri::command(async)]
fn save_settings(app: AppHandle, settings: Settings) -> Result<Settings, String> {
    try_store(&app, settings)
}

/// Flips do-not-disturb (island button, tray, or its hotkey).
pub fn toggle_dnd(app: &AppHandle) {
    set_dnd_for(app, !current(app).dnd, None);
}

/// Do not disturb, for so many minutes or until the "morning"; without `long`, until it is
/// switched off.
pub fn set_dnd_for(app: &AppHandle, on: bool, long: Option<&str>) {
    let mut s = current(app);
    let until = long.filter(|_| on).and_then(|long| presence::until(long, presence::unix(), sys::local_time()));
    // What the mascot's "until called" is for the mascot is 0 here.
    let until = until.unwrap_or(0).max(0);
    if (s.dnd, s.dnd_until) != (on, until) {
        (s.dnd, s.dnd_until) = (on, until);
        store(app, s);
    }
}

#[tauri::command]
fn set_dnd(app: AppHandle, on: bool, long: Option<String>) {
    set_dnd_for(&app, on, long.as_deref());
}

/// The island was paused, or is on watch again: while it is paused the brake
/// stops nothing, as there is nobody to ask (`brake`). Not a setting: a restart
/// is on watch.
#[tauri::command]
fn island_paused(app: AppHandle, paused: bool) {
    brake::set_paused(paused);
    if paused {
        said::paused(&app);
    }
    let _ = app.emit_to("settings", "paused", paused);
}

/// Whether the island is paused, for the settings window, which hears of a
/// change by `paused`.
#[tauri::command]
fn watch_paused() -> bool {
    brake::paused()
}

/// The settings window's Pause and Resume: the island does it, as from the tray.
#[tauri::command]
fn watch_pause(app: AppHandle, on: bool) {
    if brake::paused() != on {
        let _ = app.emit_to(island::WINDOW_LABEL, "tray", "pause".to_string());
    }
}

/// The settings window's way to the island.
#[tauri::command]
fn show_island(app: AppHandle) {
    open_island(&app);
}

/// What "don't ask again in this session" allows now (`rules::SessionGrants`), the newest first.
#[tauri::command]
fn session_grants(grants: tauri::State<'_, rules::SessionGrants>) -> Vec<rules::Grant> {
    grants.list()
}

/// Takes one of them back: the next such request asks again.
#[tauri::command]
fn session_grant_take_back(grants: tauri::State<'_, rules::SessionGrants>, id: String) -> Vec<rules::Grant> {
    if grants.take_back(&id) {
        log::line("a session's permission was taken back");
    }
    grants.list()
}

/// The settings window lists what sessions may do unasked: there is something else to list.
pub fn grants_changed(app: &AppHandle) {
    let _ = app.emit_to("settings", "grants-changed", ());
}

/// The focus timer's length, from the island's − / +. The island renders text
/// an agent controls, so it changes this one preference and never hands in a
/// whole settings object: the safety settings are the settings window's alone.
#[tauri::command]
fn set_focus_minutes(app: AppHandle, minutes: u32) {
    let s = current(&app);
    let next = with_focus_minutes(s.clone(), minutes);
    if next.focus_minutes != s.focus_minutes {
        store(&app, next);
    }
}

/// What the island changes about its own cards: which one is open, one the user puts
/// away, the music card switched on by its own button. Small preferences too, one at
/// a time, and nothing of what the settings window alone decides.
#[tauri::command]
fn set_island_card(app: AppHandle, open: Option<String>, hide: Option<String>, media: Option<bool>) {
    let s = current(&app);
    let next = with_island_card(s.clone(), open, hide, media);
    if (&next.island_page, &next.island_hidden, next.island_media) != (&s.island_page, &s.island_hidden, s.island_media)
    {
        store(&app, next);
    }
}

/// `s` with only its cards changed; a name that is none of theirs changes nothing.
fn with_island_card(mut s: Settings, open: Option<String>, hide: Option<String>, media: Option<bool>) -> Settings {
    let is_card = |name: &String| widgets::PAGES.contains(&name.as_str());
    if let Some(card) = hide.filter(is_card) {
        if s.island_page == card {
            s.island_page.clear();
        }
        if !s.island_hidden.contains(&card) {
            s.island_hidden.push(card);
            s.island_hidden.sort();
        }
    }
    if let Some(card) = open.filter(|name| name.is_empty() || is_card(name)) {
        if !s.island_hidden.contains(&card) {
            s.island_page = card;
        }
    }
    if let Some(on) = media {
        s.island_media = on;
    }
    s
}

/// `s` with only its focus length changed, kept to 5–180 minutes.
fn with_focus_minutes(mut s: Settings, minutes: u32) -> Settings {
    s.focus_minutes = minutes.clamp(settings::FOCUS_MINUTES.0, settings::FOCUS_MINUTES.1);
    s
}

/// Why the island should stay quiet right now: "dnd", "hours", "fullscreen", "call" or null.
#[tauri::command(async)]
fn quiet_state(app: AppHandle) -> Option<&'static str> {
    quiet::reason(&current(&app))
}

/// Hidden island → shrink the window to the invisible wake strip and park the
/// cursor poll; anything else → full panel and the cursor poll running.
#[tauri::command]
fn set_collapsed(app: AppHandle, shared: State<Shared>, collapsed: bool) {
    let s = shared.settings.lock().unwrap().clone();
    shared.gate.collapse(collapsed, way::is_wayland());
    apply_geometry(&app, &s, collapsed);
    // Hidden it is in nobody's way (`strip.rs`), and come out it takes the mouse only once the poll has found that on
    // the island: a large window that nobody sees yet would eat a press. A last tick of the poll that decided
    // otherwise checks `collapsed` again on this thread before it applies anything (`island::set_click_through`).
    #[cfg(not(target_os = "linux"))]
    {
        island::set_ignore_cursor(&app, true);
        shared.gate.ignores();
    }
    shared.gate.set_active(!collapsed);
    stroll::make_room(&app);
}

/// The front end pushes the island shape; Rust decides click-through from it.
#[tauri::command]
fn set_island_rect(app: AppHandle, shared: State<Shared>, x: f64, y: f64, width: f64, height: f64) -> bool {
    shared.gate.set_rect(island::IslandRect { x, y, w: width, h: height });
    stroll::make_room(&app);
    #[cfg(target_os = "linux")]
    return fit_to_island(&app, &shared.gate);
    #[cfg(not(target_os = "linux"))]
    false
}

/// What the island does over other windows, asked for on the island itself once it is new (news-view.ts).
#[tauri::command(async)]
fn island_over(app: AppHandle, over: String) {
    store(&app, Settings { island_over: over, ..current(&app) });
}

/// The island where the settings have it, on the displays as they are now.
fn put_island(app: &AppHandle) {
    let shared = app.state::<Shared>();
    let s = shared.settings.lock().unwrap().clone();
    apply_geometry(app, &s, shared.gate.collapsed.load(Ordering::Relaxed));
}

#[tauri::command]
fn reposition(app: AppHandle) {
    put_island(&app);
    // A card that has gone to another display may lie under a hand that was about to press something else there.
    pipe::moved(&app);
}

/// Opens a session's working folder in VS Code when it is installed, and in
/// Explorer / Finder otherwise.
#[tauri::command(async)]
fn open_folder(path: Option<Here>) -> bool {
    // No shell anywhere near this. The path is a project folder chosen by whoever
    // is using Claude Code, and cmd would happily read `&`, `^` and `%` in a
    // folder name as syntax. Finding the launcher ourselves and handing the path
    // over as a separate argument keeps it a path.
    let Some(p) = path.filter(|p| !p.is_empty() && std::path::Path::new(p).is_dir()) else {
        return false;
    };
    open_folder_in_editor(&p)
}

#[cfg(windows)]
fn open_folder_in_editor(p: &str) -> bool {
    if let Some(code) = find_on_path("code") {
        if quiet_spawn(Command::new(code).arg(p)).spawn().is_ok() {
            return true;
        }
    }
    Command::new("explorer").arg(p).spawn().is_ok()
}

/// Linux: VS Code when it is on PATH, the file manager otherwise.
#[cfg(target_os = "linux")]
fn open_folder_in_editor(p: &str) -> bool {
    if sys::spawn_detached(sys::command("code").arg(p).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()))
        .is_ok()
    {
        return true;
    }
    sys::spawn_detached(sys::command("xdg-open").arg(p)).is_ok()
}

#[cfg(target_os = "macos")]
fn open_folder_in_editor(p: &str) -> bool {
    // `open -b` fails at once when no app has VS Code's bundle id, but waits while
    // VS Code starts — so the waiting happens off the main thread.
    let dir = p.to_string();
    std::thread::Builder::new()
        .name("open-folder".into())
        .spawn(move || {
            let vscode = Command::new("/usr/bin/open").args(["-b", "com.microsoft.VSCode"]).arg(&dir).status();
            if !vscode.is_ok_and(|s| s.success()) {
                let _ = Command::new("/usr/bin/open").arg(&dir).status();
            }
        })
        .is_ok()
}

/// Whether `path` is a file the island may open: an absolute path to an
/// existing regular file (not a folder, link, device or socket) on a local disk.
fn openable_file(path: &str) -> bool {
    let p = std::path::Path::new(path);
    p.is_absolute() && on_local_disk(p) && std::fs::symlink_metadata(p).is_ok_and(|m| m.is_file())
}

/// Windows: drive-letter paths only. Merely looking at `\\server\share\…`
/// signs in to that server, so a network path is refused before it is touched.
#[cfg(windows)]
fn on_local_disk(p: &std::path::Path) -> bool {
    use std::path::{Component, Prefix};
    matches!(
        p.components().next(),
        Some(Component::Prefix(pre)) if matches!(pre.kind(), Prefix::Disk(_) | Prefix::VerbatimDisk(_))
    )
}

#[cfg(not(windows))]
fn on_local_disk(_: &std::path::Path) -> bool {
    true
}

/// Opens a file a session changed in VS Code when it is installed, and shows
/// it in Explorer / Finder / the file manager otherwise. Never the system's
/// "open" on the file itself, which would run a script or an installer. The
/// path is absolute, so it can never be read as an option.
#[tauri::command(async)]
fn open_changed_file(path: Here) -> bool {
    openable_file(&path) && open_file_in_editor(&path)
}

#[cfg(windows)]
fn open_file_in_editor(p: &str) -> bool {
    if let Some(code) = find_on_path("code") {
        if quiet_spawn(Command::new(code).arg(p)).spawn().is_ok() {
            return true;
        }
    }
    reveal(std::path::Path::new(p), true)
}

#[cfg(target_os = "linux")]
fn open_file_in_editor(p: &str) -> bool {
    if sys::spawn_detached(sys::command("code").arg(p).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()))
        .is_ok()
    {
        return true;
    }
    reveal(std::path::Path::new(p), true)
}

#[cfg(target_os = "macos")]
fn open_file_in_editor(p: &str) -> bool {
    // Only VS Code by its bundle id (`open` alone would run a script), and off
    // the main thread: `open -b` waits while VS Code starts.
    let file = p.to_string();
    std::thread::Builder::new()
        .name("open-file".into())
        .spawn(move || {
            let vscode = Command::new("/usr/bin/open").args(["-b", "com.microsoft.VSCode"]).arg(&file).status();
            if !vscode.is_ok_and(|s| s.success()) {
                let _ = Command::new("/usr/bin/open").arg("-R").arg(&file).status();
            }
        })
        .is_ok()
}

/// Shows the tab or pane a session runs in, where its terminal can, and raises
/// that terminal's window, or the editor's (`jump`, `focus`). Beside the main
/// thread: a terminal takes a moment to answer.
#[tauri::command(async)]
fn focus_session(session: Here, pids: Vec<u32>) -> bool {
    jump::go(&session, &pids)
}

/// How a message written on the island went.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Told {
    /// "typed" into the session's terminal and sent there, "queued" for its agent's
    /// next result, "filled" into its box, where the user has to send it, or, where
    /// files go along that the page can't name, "copies": `text` is the user's to paste.
    pub(crate) way: &'static str,
    /// The queued or copied message's, to take it back with.
    pub(crate) id: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    text: Option<String>,
    /// It stands where the agent's user types (`enclosed::Letter::told`).
    #[serde(skip)]
    pub(crate) in_its_box: bool,
}

impl Told {
    fn new(way: &'static str) -> Self {
        Self { way, id: None, text: None, in_its_box: false }
    }
}

/// Hands a message to a session's agent: typed where its user would type it,
/// if Claude Code's terminal lets Nobi do that (`typing`), else with the next thing
/// the agent's hooks are asked (`tell`). A session that waits runs no hooks: a Codex has
/// a command for it (`codex::queue`), a Claude Code the mod it has loaded (`post`).
/// `files`: of what lies in the session's box, what goes along (`enclosed`). `after`: for when the turn that runs is
/// over (`tell::tell_after`). Gives the letter back with what came of it: what is left to do with one that nobody takes
/// is for whoever wrote it.
pub(crate) async fn on_its_way(
    session: String,
    text: String,
    files: Vec<String>,
    after: bool,
) -> Result<(enclosed::Letter, Result<Told, &'static str>), &'static str> {
    // A terminal takes a moment to answer, and so may the drive a file is on: nobody's events are to wait for that.
    let begun = tauri::async_runtime::spawn_blocking(move || {
        let letter = enclosed::Letter::new(&session, &text, &files)?;
        its_window::wrote(&letter.session);
        let waits = after.then(|| told_after(&letter)).flatten();
        let told = waits.unwrap_or_else(|| told_at_once(&letter));
        Ok::<_, &'static str>((letter, told))
    });
    let (letter, told) = begun.await.map_err(|_| "not_listening")??;
    let told = match told {
        Err("not_listening") => told_by_its_mod(&letter).await,
        told => told,
    };
    Ok((letter, told))
}

/// Whether a message would get to this session's agent just now, as far as that can be told without one: the ways of
/// `on_its_way`. For whoever isn't here to see what came of it (`phone/work.rs`).
pub(crate) fn is_within_reach(session: &str) -> bool {
    let types = || tell::agent_of(session).as_deref() == Some("") && typing::can(session);
    tell::listens(session) || post::hears(session) || codex::takes(session) || types()
}

/// What its user has written to a session on the island.
#[tauri::command]
async fn session_tell(
    app: AppHandle,
    session: String,
    text: String,
    files: Vec<String>,
    after: bool,
) -> Result<Told, String> {
    let (letter, told) = on_its_way(session, text, files, after).await?;
    let (told, by_hand) = match told {
        // The page knows no more than what was written: with files the text for the clipboard comes from here.
        Err("not_listening" | "unsure") if letter.has_files() => {
            let (id, text) = (Some(tell::number()), Some(letter.told(true)));
            (Told { id, text, in_its_box: true, ..Told::new("copies") }, true)
        }
        // It may be in the terminal by now: nobody says it a second time.
        Err("unsure") => return Err("not_listening".into()),
        told => (told?, false),
    };
    letter.went(&app, told.id.unwrap_or_else(tell::number), told.in_its_box, by_hand);
    Ok(told)
}

async fn told_by_its_mod(letter: &enclosed::Letter) -> Result<Told, &'static str> {
    match post::say(&letter.session, &letter.told(false)).await {
        post::Came::Took => Ok(Told::new("typed")),
        post::Came::Filled => Ok(Told::new("filled")),
        // It is at work after all: its hooks will be asked.
        post::Came::Busy => {
            tell::at_work(&letter.session);
            queued(letter)
        }
        post::Came::Unsaid | post::Came::Nobody => Err("not_listening"),
    }
}

/// Leaves it for when the session's turn is over, whatever could be typed meanwhile. None when no turn runs: then it
/// goes as any other does.
fn told_after(letter: &enclosed::Letter) -> Option<Result<Told, &'static str>> {
    let session = &letter.session;
    if tell::agent_of(session).is_none_or(|agent| agent.is_empty()) {
        // Claude Code's own word goes before its events: Escape ends a turn, and Nobi may have come in the middle of one.
        match pulse::says(session) {
            Some(pulse::Says::Idle) => tell::rests(session),
            Some(pulse::Says::Busy | pulse::Says::Waiting) => tell::at_work(session),
            _ => {}
        }
    }
    match tell::tell_after(session, &letter.wrote, &letter.words(false)) {
        Ok(note) => Some(Ok(Told { id: Some(note.id), ..Told::new("queued") })),
        // At work, and its hooks take no word: typed now it would be read too soon.
        Err("not_listening") if tell::busy().iter().any(|busy| busy == &**session) => Some(Err("unsure")),
        Err("not_listening") => None,
        Err(why) => Some(Err(why)),
    }
}

fn queued(letter: &enclosed::Letter) -> Result<Told, &'static str> {
    let note = tell::tell(&letter.session, &letter.wrote, &letter.words(false))?;
    Ok(Told { id: Some(note.id), ..Told::new("queued") })
}

fn told_at_once(letter: &enclosed::Letter) -> Result<Told, &'static str> {
    // An agent on another machine hears it with the next word its hooks get there, and in no other way.
    let Some(session) = &Here::named(&*letter.session) else { return queued(letter) };
    let agent = tell::agent_of(session);
    if agent.as_deref() == Some("") {
        match typing::send(session, &letter.told(true)) {
            typing::Typed::Sent => return Ok(Told { in_its_box: true, ..Told::new("typed") }),
            typing::Typed::Unsure => return Err("unsure"),
            typing::Typed::Nothing => {}
        }
        // Escape ends a turn, and no hook hears of it; Claude Code's own word does.
        if pulse::says(session) == Some(pulse::Says::Idle) {
            tell::rests(session);
        }
    }
    let told = queued(letter);
    if agent.as_deref() == Some("Codex")
        && matches!(told, Err("not_listening"))
        && codex::queue(session, &letter.told(false))
    {
        return Ok(Told::new("typed"));
    }
    told
}

/// What has to happen for a message to go straight into a Claude Code session that waits
/// (`claude_mod::why_not`); null when it does, or when there is nothing the user could do.
#[tauri::command(async)]
fn session_shut(session: Here) -> Option<&'static str> {
    (!post::hears(&session) && !typing::can(&session)).then(|| claude_mod::why_not(&session)).flatten()
}

/// Which way a "Compact" pressed on a session's page would go: Claude Code does it at once ("asks") or has it typed
/// into its terminal ("types"); else the user pastes it there ("copies").
#[tauri::command(async)]
fn session_compacts(session: Here) -> &'static str {
    if post::runs_errands(&session) {
        "asks"
    } else if typing::can(&session) {
        "types"
    } else {
        "copies"
    }
}

/// Has a session that waits compact its conversation: "began", or "stands" when the command may stand in the terminal's
/// box and nobody has sent it, or "no" when it is the user's to type.
#[tauri::command]
async fn session_compact(session: Here) -> &'static str {
    const COMMAND: &str = "/compact";
    match post::ask(&session, post::Errand::Compact).await {
        post::Came::Took => return "began",
        post::Came::Nobody => {}
        _ => return "no",
    }
    let typed = tauri::async_runtime::spawn_blocking(move || typing::send(&session, COMMAND)).await;
    match typed {
        Ok(typing::Typed::Sent) => "began",
        Ok(typing::Typed::Unsure) => "stands",
        _ => "no",
    }
}

/// Takes a message back that its agent hasn't read; false when it has. What went along with it lies in the box again.
#[tauri::command(async)]
fn session_untell(app: AppHandle, session: String, id: u64) -> bool {
    let taken = tell::untell(&session, id);
    enclosed::came_back(&app, &session, id, taken) || taken
}

/// The user looked at a text that gives agents orders, and it is fine: no session is
/// held to it any more, and it is no news the next time.
#[tauri::command(async)]
fn text_fine(id: String) {
    trap::fine(&id);
}

/// Stops a session's agent, or every one that is working. Returns the sessions that
/// stop, each with the messages it won't read any more.
#[tauri::command(async)]
fn session_stop(app: AppHandle, session: Option<String>) -> Vec<pipe::Stopping> {
    let sessions = session.map_or_else(tell::busy, |session| vec![session]);
    sessions.iter().filter_map(|session| pipe::stop(&app, session)).collect()
}

/// Our own `where`: walks %PATH% against %PATHEXT%, no shell involved.
/// Rust quotes arguments correctly for `.cmd`/`.bat` targets since 1.77, so
/// spawning `code.cmd` directly is safe.
#[cfg(windows)]
fn find_on_path(stem: &str) -> Option<std::path::PathBuf> {
    let exts = std::env::var("PATHEXT").unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".into());
    let dirs = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&dirs) {
        for ext in exts.split(';').filter(|e| !e.is_empty()) {
            let candidate = dir.join(format!("{stem}{}", ext.to_lowercase()));
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

/// The ChatGPT Web guide: its Turkish page for a Turkish interface, otherwise
/// the folder, whose page is the English README.md.
const SITE: &str = "https://tahap0l.github.io/nobi/";
const SOURCE: &str = "https://github.com/tahap0l/nobi";

/// How Nobi is used, written out.
fn guide(turkish: bool) -> &'static str {
    if turkish {
        "https://github.com/tahap0l/nobi/blob/main/docs/kullanim.md"
    } else {
        "https://github.com/tahap0l/nobi/blob/main/docs/using.md"
    }
}

/// How it is installed, and taken off again.
fn install_guide(turkish: bool) -> &'static str {
    if turkish {
        "https://github.com/tahap0l/nobi/blob/main/docs/kurulum.md"
    } else {
        "https://github.com/tahap0l/nobi/blob/main/docs/install.md"
    }
}

/// The heading of that one's part on this system about taking Nobi off again.
fn uninstall_part(turkish: bool) -> &'static str {
    match (cfg!(windows), cfg!(target_os = "macos"), turkish) {
        (true, _, false) => "9-uninstall",
        (true, _, true) => "9-kald%C4%B1rma",
        (_, true, false) => "uninstall",
        (_, true, true) => "kald%C4%B1rma",
        (_, _, false) => "uninstall-1",
        (_, _, true) => "kald%C4%B1rma-1",
    }
}

fn chatgpt_web_guide(turkish: bool) -> &'static str {
    if turkish {
        "https://github.com/tahap0l/nobi/blob/main/integrations/chatgpt-web/README.tr.md"
    } else {
        "https://github.com/tahap0l/nobi/tree/main/integrations/chatgpt-web"
    }
}

/// Shows a file or folder of ours in Explorer / Finder; "chatgpt-web" opens the
/// ChatGPT Web guide, in Turkish when the interface is.
#[tauri::command(async)]
fn open_location(what: String) -> bool {
    match what.as_str() {
        "chatgpt-web" => return sys::open_url(chatgpt_web_guide(is_tr())),
        "site" => return sys::open_url(SITE),
        "guide" => return sys::open_url(guide(is_tr())),
        "source" => return sys::open_url(SOURCE),
        "privacy" => return sys::open_url(&format!("{SOURCE}/blob/main/PRIVACY.md")),
        "microphone" => return sys::microphone_settings(),
        "speech" => return sys::speech_settings(),
        "notifications" => return sys::notification_settings(),
        // How Nobi is taken off again: on macOS and Linux that begins with its hooks.
        "remove" => return sys::open_url(&format!("{}#{}", install_guide(is_tr()), uninstall_part(is_tr()))),
        // Where a wrong translation is put right.
        "issues" => return sys::open_url(&format!("{SOURCE}/issues")),
        _ => {}
    }
    // "get-codex": how an agent is installed.
    if let Some(page) = what.strip_prefix("get-").and_then(launch::who::page) {
        return sys::open_url(page);
    }
    let who = what.strip_prefix("mind-").and_then(mind::Who::named);
    if let Some(page) = agenda::calendars::help_page(&what).or_else(|| who.and_then(mind::makers::page)) {
        return sys::open_url(page);
    }
    let (path, select) = match what.as_str() {
        "log" => (settings::local_dir().join("nobi.log"), true),
        "audit" => (settings::local_dir().join("audit.jsonl"), true),
        "settings" => (settings::settings_path(), true),
        "claude" => (hooks::settings_path(), true),
        // The folder the user's own sounds go in: made on the first visit.
        "sounds" => {
            let dir = sounds::dir();
            let _ = std::fs::create_dir_all(&dir);
            (dir, false)
        }
        _ => (settings::local_dir(), false),
    };
    reveal(&path, select)
}

#[cfg(windows)]
fn reveal(path: &std::path::Path, select: bool) -> bool {
    let mut cmd = Command::new("explorer");
    if select && path.exists() {
        cmd.arg(format!("/select,{}", path.display()));
    } else {
        cmd.arg(path.parent().filter(|_| select).unwrap_or(path));
    }
    cmd.spawn().is_ok()
}

/// Linux: the file manager, on the folder (selecting a file needs a D-Bus
/// FileManager1 call not every desktop answers; the folder always opens).
#[cfg(target_os = "linux")]
fn reveal(path: &std::path::Path, select: bool) -> bool {
    let dir = if select { path.parent().unwrap_or(path) } else { path };
    sys::spawn_detached(sys::command("xdg-open").arg(dir)).is_ok()
}

#[cfg(target_os = "macos")]
fn reveal(path: &std::path::Path, select: bool) -> bool {
    let mut cmd = Command::new("/usr/bin/open");
    if select && path.exists() {
        cmd.arg("-R").arg(path);
    } else {
        cmd.arg(path.parent().filter(|_| select).unwrap_or(path));
    }
    sys::spawn_detached(&mut cmd).is_ok()
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

// ── Claude Code hooks ─────────────────────────────────────────────────────────

#[tauri::command(async)]
fn hooks_status() -> HookStatus {
    hooks::status()
}

/// Returns the diff the user has to look at before anything is written, for the
/// chosen events (`install`) or for taking every entry of ours out. Rejects with
/// `relay_missing` when the hooks would point at a relay that is not there.
#[tauri::command(async)]
fn hooks_preview(app: AppHandle, install: bool) -> Result<HookPreview, String> {
    hooks::preview(install, &current(&app).hook_events)
}

/// Only ever called from an explicit click in the settings window. Writes
/// exactly what the preview `fingerprint` showed — not a fresh merge of whatever
/// the settings say now — and rejects with `stale_preview` when settings.json
/// changed in between. Returns the backup path, null when there was no file.
#[tauri::command(async)]
fn hooks_apply(app: AppHandle, install: bool, fingerprint: String) -> Result<Option<String>, String> {
    let backup = hooks::apply(install, &fingerprint)?;
    // What the file holds now, not the button that was pressed: an update with
    // every event unticked removed them all.
    let status = hooks::status();
    if !status.installed {
        post::over();
    }
    let mut s = current(&app);
    s.hooks_installed = hooks_installed_now(&status, s.hooks_installed);
    let connections = hook_connections(&status, s.hooks_installed);
    store(&app, s);
    tell_hooks(&app, connections);
    log::line(format!("hooks written: {}", if status.installed { status.events.join(", ") } else { "none".into() }));
    Ok(backup)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct HealthReport {
    installed: bool,
    relay_path: String,
    relay_exists: bool,
    settings_path: String,
    events_installed: Vec<String>,
    events_missing: Vec<String>,
    stale: bool,
    /// Time for a ping through the real relay and pipe; null when it never arrived.
    roundtrip_ms: Option<u64>,
    /// The last event that came from the agent since Nobi started.
    last_event: Option<pipe::AgentActivity>,
    /// The physical-click guard could register for raw mouse input.
    input_guard: bool,
    error: Option<String>,
    /// Claude Code only: whose status line settings.json has, "ours", "shared" (the
    /// user's own, with Nobi reading along), "foreign" or "none". A foreign one is
    /// never counted as missing: Nobi leaves it be.
    #[serde(skip_serializing_if = "Option::is_none")]
    status_line: Option<&'static str>,
}

/// Checks hook entries and sends a ping through the installed relay.
#[tauri::command]
async fn hooks_health(app: AppHandle, provider: Option<agent_hooks::Provider>) -> HealthReport {
    let (installed, settings_path, events_installed, stale, wanted, status_line, read_error) = match provider {
        Some(provider) => {
            let status = agent_hooks::status(provider);
            let wanted = provider.events().iter().map(|(event, _)| (*event).to_string()).collect();
            (status.installed, status.settings_path, status.events, status.stale, wanted, None, status.read_error)
        }
        None => {
            let status = hooks::status();
            let ours = status.events.iter().any(|e| e == hooks::STATUS_LINE);
            let line = if status.foreign_status_line {
                "foreign"
            } else if ours && status.own_status_line {
                "shared"
            } else if ours {
                "ours"
            } else {
                "none"
            };
            let mut wanted = current(&app).hook_events;
            if status.foreign_status_line {
                wanted.retain(|e| e != hooks::STATUS_LINE);
            }
            let read_error = status.read_error;
            (status.installed, status.settings_path, status.events, status.stale, wanted, Some(line), read_error)
        }
    };
    // An unreadable file: which events are in it is unknown, not missing.
    let events_missing = if read_error.is_some() {
        Vec::new()
    } else {
        wanted.into_iter().filter(|event| !events_installed.contains(event)).collect()
    };
    let exe = settings::hook_exe_path();
    let mut report = HealthReport {
        installed,
        relay_path: exe.to_string_lossy().to_string(),
        relay_exists: exe.exists(),
        settings_path,
        events_installed,
        events_missing,
        stale,
        roundtrip_ms: None,
        last_event: None,
        input_guard: inputguard::available(),
        error: None,
        status_line,
    };
    // The file the hooks are in can't be read: said first, whatever the relay does.
    let with_read_error = |mut report: HealthReport| {
        if let Some(read) = &read_error {
            report.error = Some(match report.error.take() {
                Some(other) => format!("{read} {other}"),
                None => read.clone(),
            });
        }
        report
    };
    if !report.relay_exists {
        report.error = Some(
            pick(
                "The relay is missing; restarting Nobi puts it back.",
                "Relay bulunamadı; uygulamayı yeniden başlatmak onu tekrar yerleştirir.",
            )
            .into(),
        );
        return with_read_error(report);
    }

    let nonce = format!("{:x}-{}", audit::now_ms(), std::process::id());
    let payload = serde_json::json!({ "hook_event_name": pipe::PING_EVENT, "nonce": nonce, "cwd": "." }).to_string();
    let started = Instant::now();
    let mut command = hooks::own_relay();
    if let Some(provider) = provider {
        command.args(provider.told_by());
    }
    command.arg(pipe::PING_EVENT).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::null());
    let spawned = quiet_spawn(&mut command).spawn();
    match spawned {
        Ok(mut child) => {
            if let Some(mut stdin) = child.stdin.take() {
                let _ = stdin.write_all(payload.as_bytes());
            }
            let deadline = started + Duration::from_secs(3);
            while Instant::now() < deadline {
                let arrived = app.state::<Health>().pings.has(&nonce);
                if arrived {
                    report.roundtrip_ms = Some(started.elapsed().as_millis() as u64);
                    break;
                }
                tokio::time::sleep(Duration::from_millis(20)).await;
            }
            let _ = child.wait();
            if report.roundtrip_ms.is_none() {
                // Why, where that is known. A named pipe on Windows, a Unix socket elsewhere.
                let known = pipe::out_of_reach(app.clone()).map(|it| it.to_string());
                report.error = known.or(Some(
                    if cfg!(windows) {
                        pick(
                            "The relay ran, but the ping never reached the pipe.",
                            "Relay çalıştı ama ping pipe'a ulaşmadı.",
                        )
                    } else {
                        pick(
                            "The relay ran, but the ping never reached the socket.",
                            "Relay çalıştı ama ping sokete ulaşmadı.",
                        )
                    }
                    .into(),
                ));
            }
        }
        Err(err) => {
            report.error = Some(say!("Couldn't start the relay: {err}", "Relay başlatılamadı: {err}", err = err));
        }
    }
    let agent = provider.map_or("claude", agent_hooks::Provider::name);
    report.last_event = app.state::<Health>().heard.lock().unwrap().get(agent).cloned();
    with_read_error(report)
}

#[tauri::command(async)]
fn agent_hooks_status(provider: agent_hooks::Provider) -> agent_hooks::Status {
    agent_hooks::status(provider)
}

/// Like `hooks_preview`, for Codex's or Cursor's hooks.json or Gemini CLI's or Qwen Code's settings.json.
#[tauri::command(async)]
fn agent_hooks_preview(provider: agent_hooks::Provider, install: bool) -> Result<agent_hooks::Preview, String> {
    agent_hooks::preview(provider, install)
}

/// Like `hooks_apply`: exactly the previewed content, or `stale_preview`.
#[tauri::command(async)]
fn agent_hooks_apply(
    app: AppHandle,
    provider: agent_hooks::Provider,
    install: bool,
    fingerprint: String,
) -> Result<Option<String>, String> {
    let backup = agent_hooks::apply(provider, install, &fingerprint)?;
    log::line(format!("{} hooks {}", provider.name(), if install { "installed" } else { "removed" }));
    let recorded = current(&app).hooks_installed;
    tell_hooks(&app, hook_connections(&hooks::status(), recorded));
    Ok(backup)
}

/// The settings file of a tool that Nobi has no name for, chosen by the user (`Settings::other_agents`).
#[tauri::command]
async fn agent_file_pick(app: AppHandle) -> Option<String> {
    let title = pick("Choose the tool's settings file", "Aracın ayar dosyasını seç");
    let kind = Some(("JSON", &["json", "jsonc"][..]));
    let ask = Ask { start: Some(sys::home()), kind, over: settings_window(&app), ..Ask::new(title, What::File) };
    Some(ask.one(&app).await?.to_string_lossy().into_owned())
}

// ── Permission requests ───────────────────────────────────────────────────────

/// How a decision was made, beyond allow/deny.
#[derive(serde::Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct DecisionOptions {
    /// Told to Claude on a denial.
    message: Option<String>,
    /// Deny and end the turn.
    stop: bool,
    /// Allow this exact request again for the rest of the session.
    remember: bool,
    /// "user" (a click on the island) or "hotkey". An allow via the hotkey only
    /// counts right after a real press of the allow shortcut (`hotkeys.rs`).
    via: Option<String>,
    /// Where the Allow button was, for the physical-click check.
    anchor: Option<pipe::Anchor>,
}

/// `allow`, `allow_confirmed` (held, for a risky request) or `deny`.
#[tauri::command]
fn approval_decision(
    app: AppHandle,
    request_id: String,
    decision: String,
    opts: DecisionOptions,
) -> Result<(), String> {
    pipe::answer(
        &app,
        &request_id,
        pipe::Choice {
            decision: &decision,
            anchor: opts.anchor,
            message: opts.message.as_deref(),
            stop: opts.stop,
            remember: opts.remember,
            via: opts.via.as_deref().unwrap_or("user"),
        },
    )
}

/// The user's answer to one of Claude's questions, or a verdict on its plan.
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
enum ResponseIn {
    Answers {
        answers: serde_json::Map<String, Value>,
    },
    /// `edits`: and its session may edit the project's files without asking (`rules::may_edit`).
    ApprovePlan {
        #[serde(default)]
        edits: bool,
    },
    Revise {
        feedback: String,
    },
}

#[tauri::command]
fn approval_respond(
    app: AppHandle,
    request_id: String,
    response: ResponseIn,
    anchor: Option<pipe::Anchor>,
) -> Result<(), String> {
    let response = match response {
        ResponseIn::Answers { answers } => pipe::Response::Answers(answers),
        ResponseIn::ApprovePlan { edits } => pipe::Response::ApprovePlan { edits },
        ResponseIn::Revise { feedback } => pipe::Response::Revise(feedback),
    };
    pipe::respond(&app, &request_id, response, anchor)
}

/// Allows, with one click, the low-risk requests the island listed in its batch
/// row (`ids`) that are still waiting; returns how many.
#[tauri::command]
fn approval_allow_low(app: AppHandle, anchor: Option<pipe::Anchor>, ids: Vec<String>) -> Result<usize, String> {
    pipe::allow_low(&app, anchor, &ids)
}

/// The card is on screen or queued, so the long wait for a person may begin.
/// False when the request no longer waits — acknowledged too late, or already
/// over — and the island drops the card.
#[tauri::command]
fn approval_ack(app: AppHandle, request_id: String) -> bool {
    pipe::acknowledge(&app, &request_id)
}

/// The card became the island's front, interactive card: approvals for it count
/// from now (a moment later, and with a press made after this).
#[tauri::command]
fn approval_shown(app: AppHandle, request_id: String) {
    pipe::shown(&app, &request_id);
    if let Some(win) = island::window(&app) {
        island::to_the_front(&win);
    }
}

/// Every request still waiting, as its `hook` event carried it — for an island
/// that reloaded and has to put its cards back.
#[tauri::command]
fn approval_pending(app: AppHandle) -> Vec<Value> {
    pipe::pending(&app)
}

/// Nobody will act on this request here; Claude Code asks in the terminal now.
/// `expired`: the island's countdown ran out (recorded as a timeout).
#[tauri::command]
fn approval_decline(app: AppHandle, request_id: String, reason: Option<String>) {
    pipe::decline(&app, &request_id, reason.as_deref().unwrap_or("terminal"));
}

// ── Risk and rules ────────────────────────────────────────────────────────────

/// Scores and rule-checks a request without anyone waiting on it — the "try it"
/// boxes in Settings. Uses the saved settings, or `draft` if given.
#[tauri::command(async)]
fn rules_test(app: AppHandle, tool: String, input: Value, cwd: String, draft: Option<Settings>) -> rules::Evaluation {
    let s = draft.map(Settings::sanitized).unwrap_or_else(|| current(&app));
    let grants = SessionGrants::default();
    rules::evaluate(
        &rules::Request { tool: &tool, input: &input, cwd: &cwd, session: "", truncated: false },
        &s,
        &grants,
    )
}

/// Whether a rule's pattern compiles exactly as the rules will compile it; the
/// regex engine's own message when it does not.
#[tauri::command(async)]
fn rule_pattern_check(mode: String, pattern: String) -> Result<(), String> {
    rules::pattern_error(&mode, &pattern).map_or(Ok(()), Err)
}

/// The rules the history suggests: what the user answers the same way every time.
#[tauri::command(async)]
fn rule_suggestions(app: AppHandle, log: State<'_, audit::Log>) -> Vec<suggest::Suggestion> {
    let unwanted = noted::read(&noted::file(noted::UNWANTED_RULES));
    let now = audit::now_ms();
    suggest::from_history(&suggest::answers(&log, now), &current(&app), now, &unwanted)
}

/// The user doesn't want a suggested rule, now or later.
#[tauri::command(async)]
fn rule_suggestion_drop(id: String) {
    noted::add(&noted::file(noted::UNWANTED_RULES), &id);
}

/// …and taken back: it may be suggested again.
#[tauri::command(async)]
fn rule_suggestion_keep(id: String) {
    noted::remove(&noted::file(noted::UNWANTED_RULES), &id);
}

/// While a shortcut is recorded Nobi lets go of its own, or the one that is pressed would
/// never reach the page: the system hands it to Nobi instead.
#[tauri::command(async)]
fn hotkeys_rest(app: AppHandle, on: bool) {
    hotkeys::rest(&app, on);
}

/// The first look at the rules takes a moment: off the main thread.
#[tauri::command(async)]
fn risk_categories() -> Vec<risk::CategoryInfo> {
    risk::categories()
}

// ── History ───────────────────────────────────────────────────────────────────
//
// Reading the history can take a moment on a long one, so these run off the
// main thread (`async`): the island keeps drawing meanwhile.

#[tauri::command(async)]
fn audit_query(log: State<'_, audit::Log>, filter: audit::Filter) -> audit::Page {
    log.query(&filter)
}

/// Totals per day. `day_starts` (optional) are the viewer's local
/// midnights, `days + 1` of them; without valid ones, days break at local
/// midnight by today's `tz_offset_min`.
#[tauri::command(async)]
fn audit_stats(
    log: State<'_, audit::Log>,
    days: u32,
    tz_offset_min: i32,
    day_starts: Option<Vec<f64>>,
) -> audit::Stats {
    log.stats(days, tz_offset_min, day_starts.as_deref())
}

/// Last week's recap for the island: counts from the history, nothing else. None
/// while the history is off (it would sum up a week it didn't keep) or when
/// `day_starts` aren't the week's eight local midnights.
#[tauri::command(async)]
fn island_recap(log: State<'_, audit::Log>, day_starts: Vec<f64>, tz_offset_min: i32) -> Option<audit::Recap> {
    if !settings::load().audit_enabled {
        return None;
    }
    log.recap(&day_starts, tz_offset_min)
}

/// Keeps the recap's picture where the user says. The island draws it; this
/// only checks that it is a PNG of a sane size for a week it could have drawn,
/// asks for the place and writes it. `None` when cancelled.
#[tauri::command]
async fn island_recap_save(app: AppHandle, week: String, png: String) -> Result<Option<String>, String> {
    let (name, bytes) = audit::recap_image(&week, &png)?;
    let title = pick("Save the weekly recap", "Haftalık özeti kaydet");
    let ask = Ask { name: Some(name), kind: Some(("PNG", &["png"])), ..Ask::new(title, What::Save) };
    let Some(path) = ask.one(&app).await else { return Ok(None) };
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(Some(path.to_string_lossy().to_string()))
}

/// Every project in the history, most frequent first — for filters and suggestions.
#[tauri::command(async)]
fn audit_projects(log: State<'_, audit::Log>) -> Vec<(String, usize)> {
    log.projects()
}

#[tauri::command(async)]
fn audit_clear(app: AppHandle, log: State<audit::Log>) -> Result<(), String> {
    log.clear().map_err(|e| e.to_string())?;
    log::line("history cleared");
    let _ = app.emit("history-changed", ());
    Ok(())
}

/// The settings window's dialog for a JSON file.
fn json_file(app: &AppHandle, title: &'static str, what: What) -> Ask {
    Ask { kind: Some(("JSON", &["json"])), over: settings_window(app), ..Ask::new(title, what) }
}

fn settings_window(app: &AppHandle) -> Option<tauri::WebviewWindow> {
    app.get_webview_window("settings")
}

/// Saves the filtered history as CSV or JSON where the user picks. A CSV is
/// comma-separated unless `separator` is ";" (what Excel expects where a comma
/// is the decimal mark, Turkish among them).
#[tauri::command]
async fn audit_export(
    app: AppHandle,
    filter: audit::Filter,
    format: String,
    tz_offset_min: i32,
    separator: Option<String>,
) -> Result<Option<String>, String> {
    let json = format == "json";
    // Each row's offset is read with the zone as it is now (Linux reads it once otherwise).
    crate::sys::refresh_time_zone();
    let page = {
        let log = app.state::<audit::Log>();
        log.query_up_to(&audit::Filter { offset: 0, ..filter }, usize::MAX)
    };
    // An unreadable history is not an empty one: no file that says it was.
    if let Some(err) = page.unreadable {
        return Err(say!("The history couldn't be read: {err}", "Geçmiş okunamadı: {err}", err = err));
    }
    let entries = page.entries;
    let name = format!(
        "{}-{}.{}",
        pick("nobi-history", "nobi-gecmis"),
        audit::local_stamp(audit::now_ms(), tz_offset_min).replace([' ', ':'], "-"),
        if json { "json" } else { "csv" }
    );
    let kind: picker::Kind = if json { ("JSON", &["json"]) } else { ("CSV", &["csv"]) };
    let title = pick("Export history", "Geçmişi dışa aktar");
    let ask = Ask { name: Some(name), kind: Some(kind), over: settings_window(&app), ..Ask::new(title, What::Save) };
    let Some(path) = ask.one(&app).await else { return Ok(None) };
    let sep = audit::separator(separator.as_deref());
    audit::write_export(&path, &entries, if json { "json" } else { "csv" }, tz_offset_min, sep)
        .map_err(|e| e.to_string())?;
    Ok(Some(path.to_string_lossy().to_string()))
}

/// A folder picker for rule and project paths.
#[tauri::command]
async fn pick_folder(app: AppHandle, start: Option<String>) -> Option<String> {
    let start = start.map(std::path::PathBuf::from).filter(|dir| dir.is_dir());
    let title = pick("Choose a folder", "Klasör seç");
    let ask = Ask { start, over: settings_window(&app), ..Ask::new(title, What::Folder) };
    ask.one(&app).await.map(|p| p.to_string_lossy().to_string())
}

// ── Settings file ─────────────────────────────────────────────────────────────

#[tauri::command]
async fn settings_export(app: AppHandle) -> Result<Option<String>, String> {
    let ask = Ask {
        name: Some(pick("nobi-settings.json", "nobi-ayarlar.json").into()),
        ..json_file(&app, pick("Export settings", "Ayarları dışa aktar"), What::Save)
    };
    let Some(path) = ask.one(&app).await else { return Ok(None) };
    // Marked as Nobi's, so an import can tell it from other JSON.
    let body = settings::export_json(&current(&app))?;
    // As private as the settings file it copies (0600 on Unix when new).
    settings::write_private(&path, body.as_bytes()).map_err(|e| e.to_string())?;
    Ok(Some(path.to_string_lossy().to_string()))
}

/// Loads preferences from a file the user picks. Only Nobi's own settings are accepted
/// (`not_nobi_settings` for Claude Code's settings.json and any other JSON), and everything
/// is re-validated, except that a rule keeps an action or a match Nobi doesn't know, which
/// then matches nothing (`rules::known_rule`) and is flagged in Settings until fixed.
/// Whether hooks are installed always comes from ~/.claude/settings.json, never from the
/// file, and an import never brings the welcome wizard back.
///
/// What the file guards less than the present settings do is named first
/// (`settings::looser`), and nothing is changed until the user has said how.
#[tauri::command]
async fn settings_import(app: AppHandle) -> Result<Option<Imported>, String> {
    let ask = json_file(&app, pick("Import settings", "Ayarları içe aktar"), What::File);
    let Some(path) = ask.one(&app).await else { return Ok(None) };
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    let imported = settings::parse_import(&bytes, &current(&app))?;
    let (looser, _) = settings::looser(&current(&app), &imported);
    log::line(format!("settings read from {}: {} looser", path.display(), looser.len()));
    if !looser.is_empty() {
        *IMPORT.lock().unwrap() = Some(imported);
        return Ok(Some(Imported::Asks { looser }));
    }
    replace(&app, imported).map(|done| Some(Imported::Done(Box::new(done))))
}

/// The file that was read last and waits for the user's word.
static IMPORT: Mutex<Option<Settings>> = Mutex::new(None);

/// The user's word on it: all of it, or without what guards less.
#[tauri::command(async)]
fn settings_import_go(app: AppHandle, all: bool) -> Result<Replaced, String> {
    let imported = IMPORT.lock().unwrap().take().ok_or("stale_preview")?;
    let kept = if all { imported } else { settings::looser(&current(&app), &imported).1 };
    replace(&app, kept)
}

/// What became of a file that was picked.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
enum Imported {
    Asks { looser: Vec<settings::Looser> },
    Done(Box<Replaced>),
}

/// Other settings are in force, and what they were before lies in `copy` (its name).
#[derive(Serialize)]
struct Replaced {
    settings: Settings,
    copy: Option<String>,
}

/// The copy made last: what "Undo" brings back.
static LAST_COPY: Mutex<Option<std::path::PathBuf>> = Mutex::new(None);

/// Puts `next` in force and keeps what was there as a copy. What is so on this computer
/// (the hooks, the welcome) stays.
fn replace(app: &AppHandle, mut next: Settings) -> Result<Replaced, String> {
    next.hooks_installed = hooks_installed_now(&hooks::status(), current(app).hooks_installed);
    next.onboarded |= current(app).onboarded;
    let copy = settings::keep_copy();
    if let Some(copy) = &copy {
        log::line(format!("other settings; the previous ones are kept as {}", copy.display()));
    }
    let name = copy.as_deref().and_then(std::path::Path::file_name).map(|name| name.to_string_lossy().into_owned());
    *LAST_COPY.lock().unwrap() = copy;
    Ok(Replaced { settings: try_store(app, next)?, copy: name })
}

/// Back to the settings before the last import or reset; those of now are kept in turn.
#[tauri::command(async)]
fn settings_back(app: AppHandle) -> Result<Replaced, String> {
    let copy = LAST_COPY.lock().unwrap().clone().ok_or("undo_gone")?;
    let bytes = std::fs::read(&copy).map_err(|e| e.to_string())?;
    replace(&app, settings::parse_copy(&bytes)?)
}

/// Saves the rules as a file of their own (no ids, no folders): something to
/// hand to a colleague. Resolves to the path, or `None` when cancelled.
#[tauri::command]
async fn rules_export(app: AppHandle) -> Result<Option<String>, String> {
    let ask = Ask {
        name: Some(pick("nobi-rules.json", "nobi-kurallar.json").into()),
        ..json_file(&app, pick("Export rules", "Kuralları dışa aktar"), What::Save)
    };
    let Some(path) = ask.one(&app).await else { return Ok(None) };
    let body = settings::export_rules_json(&current(&app).rules)?;
    settings::write_private(&path, body.as_bytes()).map_err(|e| e.to_string())?;
    Ok(Some(path.to_string_lossy().to_string()))
}

/// Reads the rules of a picked file and hands them to the window, which shows
/// them and adds the ones the user ticks: nothing is stored here. Rules that
/// loosen arrive switched off (`settings::parse_rules_import`). `None` when
/// cancelled.
#[tauri::command]
async fn rules_import_read(app: AppHandle) -> Result<Option<Vec<settings::UserRule>>, String> {
    let ask = json_file(&app, pick("Import rules", "Kuralları içe aktar"), What::File);
    let Some(path) = ask.one(&app).await else { return Ok(None) };
    // A rule set is small; anything larger is not one.
    if std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0) > 2 * 1024 * 1024 {
        return Err(settings::NOT_RULES.into());
    }
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    settings::parse_rules_import(&bytes).map(Some)
}

/// Everything back to the defaults, except what is a fact rather than a
/// preference: whether hooks are installed, and that the welcome was seen (a
/// reset must not bring the first-run wizard back). The settings it replaces
/// are kept in a dated copy.
#[tauri::command(async)]
fn settings_reset(app: AppHandle) -> Result<Replaced, String> {
    let fresh = reset_settings(
        current(&app).onboarded,
        hooks_installed_now(&hooks::status(), current(&app).hooks_installed),
        i18n::system_lang(),
    );
    replace(&app, fresh)
}

/// What a reset leaves: the defaults, `onboarded` kept (a reset never brings
/// the first-run wizard back) and the hooks as they are. The language goes
/// back to "auto", the system's, so the ready-made deny reasons are in that
/// language (`system_lang`), not in the one the UI is leaving: the defaults
/// would otherwise be made while the old language is still in force.
fn reset_settings(onboarded: bool, hooks_installed: bool, system_lang: &str) -> Settings {
    Settings {
        onboarded,
        hooks_installed,
        deny_reasons: settings::default_deny_reasons(system_lang),
        ..Settings::default()
    }
}

// ── Notifications and hotkeys ─────────────────────────────────────────────────

/// Whether a desktop notification of `kind` may show now. Claude's session
/// events (approval, finished, error, waiting) follow the chosen event list;
/// `focus`, the end of the island's own focus timer, `agenda`, a reminder
/// (`agenda.rs`), and `planned`, what starts later (`planned.rs`), are the
/// user's own timers and need no entry there. Never while notifications are
/// off or it is quiet, nor while the open island already shows it if the
/// settings say so.
fn notification_wanted(s: &Settings, kind: &str, island_visible: bool, quiet: bool) -> bool {
    let listed = matches!(kind, "focus" | "agenda" | "planned") || s.toast_events.iter().any(|event| event == kind);
    s.toast_enabled && listed && !quiet && !(s.toast_only_when_hidden && island_visible)
}

/// GNOME's notices come down from the middle of the top edge, and stay while nobody moves: over the head of a card that
/// hangs there, which says how much there is at stake.
fn notices_cover(s: &Settings, on_gnome: bool) -> bool {
    /// So far down they reach, in logical pixels.
    const REACH: f64 = 90.0;
    let is_up_there = match &s.island_spot {
        Some(spot) => spot.place.y.0 == place::From::Start && spot.place.y.1 < REACH,
        None => s.edge != "bottom",
    };
    on_gnome && is_up_there && s.position == "center"
}

/// A body of 160 UTF-16 units or more is read as possibly cut in the middle of
/// a secret: the island used to cut a command or a question there. It now
/// sends them whole, up to 4000 code points (`src/island/hooks.ts`), so this
/// stays as a second line of defence for anything that still cuts.
const ISLAND_NOTIFY_CUT: usize = 160;

/// How much of a body is read at most: far more than a notification shows.
const NOTIFY_READ: usize = 4000;

/// What a notification shows of `body`. Notifications linger in the action
/// centre and can show on the lock screen: no live tokens in them — nor, in a
/// body that may have been cut (by the island, or here), the first part of
/// one the cut left at the end. Masked first, then cut to 240 characters, so
/// that cut splits no secret.
fn notification_body(body: &str) -> String {
    let (body, cut) = match body.char_indices().nth(NOTIFY_READ) {
        Some((at, _)) => (&body[..at], true),
        None => (body, false),
    };
    let masked = if cut || body.encode_utf16().count() >= ISLAND_NOTIFY_CUT {
        redact::redact_cut(body)
    } else {
        redact::redact(body)
    };
    masked.chars().take(240).collect()
}

/// A desktop notification for `kind` (approval, finished, error, waiting, or
/// focus), if the settings want one right now. Returns whether it was shown.
/// Off the main thread: on Linux the first one asks the notification server
/// what it reads. `card_opens`: the island opens on it now.
#[tauri::command(async)]
fn notify(app: AppHandle, kind: String, title: String, body: String, island_visible: bool, card_opens: bool) -> bool {
    let s = current(&app);
    #[cfg(target_os = "linux")]
    let on_gnome = motion::on_gnome();
    #[cfg(not(target_os = "linux"))]
    let on_gnome = false;
    let island_visible = island_visible || card_opens && notices_cover(&s, on_gnome);
    if !notification_wanted(&s, &kind, island_visible, quiet::reason(&s).is_some()) {
        return false;
    }
    let body = notification_body(&body);
    // The body carries the command, path or URL Claude asked for. Where the
    // server reads markup, it must show that text as written, not as links.
    #[cfg(target_os = "linux")]
    let body = if sys::notifications_read_markup() { sys::escape_markup(&body) } else { body };
    app.notification()
        .builder()
        .title(redact::redact(&title).chars().take(80).collect::<String>())
        .body(body)
        .show()
        .map_err(|e| log::line(format!("notification failed: {e}")))
        .is_ok()
}

#[tauri::command]
fn hotkeys_status(shared: State<Shared>) -> Vec<HotkeyStatus> {
    shared.hotkeys.lock().unwrap().clone()
}

/// Lets the windows write to the same log as the Rust side.
#[tauri::command]
fn log_line(message: String) {
    log::line(format!("ui  {message}"));
}

// ── Settings window ───────────────────────────────────────────────────────────

/// WebView2 allows exactly one browser environment per app, and its options are
/// fixed by whichever webview is created first — the island's, which Tauri
/// builds from tauri.conf.json before `setup` runs. Every later window must
/// therefore ask for the *same* arguments (see `additionalBrowserArgs` there) —
/// a mismatch makes it come up blank, with no error anywhere.
const BROWSER_ARGS: &str =
    "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required";

/// In a dev build the pages are served by Vite, so the second window needs the
/// absolute dev URL; a bundled build resolves it inside the app bundle.
fn page_url(app: &AppHandle, page: &str, query: Option<&str>) -> WebviewUrl {
    #[cfg(dev)]
    if let Some(mut base) = app.config().build.dev_url.clone() {
        base.set_path(&format!("/{page}"));
        base.set_query(query);
        return WebviewUrl::External(base);
    }
    let _ = app;
    WebviewUrl::App(query.map_or_else(|| page.into(), |query| format!("{page}?{query}").into()))
}

/// A page of the settings, or one thing on it: "ada", "kartlar/islandWeatherCity" (nav.ts `placeOf`).
fn is_address(tab: &str) -> bool {
    tab.bytes().all(|b| b.is_ascii_alphanumeric() || b"/:-".contains(&b))
}

/// The title bar, which the system draws: in the tone the user has set for Nobi, or without one in the system's own.
/// On Linux the desktop has one tone for all of them.
#[tauri::command(async)]
fn settings_tone(app: AppHandle, tone: Option<String>) {
    let dark = tone.map(|tone| tone == "night");
    if let Some(win) = settings_window(&app).filter(|_| cfg!(not(target_os = "linux"))) {
        let _ = win.set_theme(dark.map(|dark| if dark { tauri::Theme::Dark } else { tauri::Theme::Light }));
    }
}

/// Where there is less room it comes smaller (`room::settle`).
const SETTINGS: room::Wants = room::Wants { size: (1000.0, 740.0), least: (760.0, 520.0) };

/// The settings window is created hidden once somebody wants it or may soon, and only
/// ever shown and hidden afterwards. What keeps it from coming up blank on Windows
/// is asking for the island's exact browser arguments (`BROWSER_ARGS`), whenever it
/// is made.
fn create_settings_window(app: &AppHandle, tab: Option<&str>) -> tauri::Result<()> {
    let tab = tab.filter(|tab| is_address(tab)).map(|tab| format!("tab={tab}"));
    let win = WebviewWindowBuilder::new(app, "settings", page_url(app, "settings.html", tab.as_deref()))
        .additional_browser_args(BROWSER_ARGS)
        .title(pick("Nobi — Settings", "Nobi — Ayarlar"))
        .inner_size(SETTINGS.size.0, SETTINGS.size.1)
        .min_inner_size(SETTINGS.least.0, SETTINGS.least.1)
        .resizable(true)
        .visible(false)
        // Made while the island is open: on Windows a web view takes the keyboard for itself as it is made, seen or not.
        .focused(false)
        .center()
        .build()
        .inspect_err(|err| log::line(format!("settings window failed: {err}")))?;
    revive::guard(&win);
    // The yes to a try of the microphone is for that try.
    #[cfg(windows)]
    live::keep_no_answer(&win);
    let hidden = win.clone();
    let handle = app.clone();
    win.on_window_event(move |event| match event {
        // Closing it must only hide it, or it could never be reopened.
        tauri::WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            let _ = hidden.hide();
            settings_are_closed(&handle);
        }
        // The island is always on top and, open, covers the top-centre of
        // the screen — right where a centred window keeps its title bar and
        // close button. Whenever the settings window is in use, the island
        // folds away (unless a request is waiting on it).
        tauri::WindowEvent::Focused(true) if hidden.is_visible().unwrap_or(true) => {
            let _ = handle.emit_to(island::WINDOW_LABEL, "settings-focused", ());
            stroll::settings_moved(&handle);
        }
        // The mascot stands somewhere else than on it.
        tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_) | tauri::WindowEvent::Focused(_) => {
            stroll::settings_moved(&handle);
        }
        _ => {}
    });
    Ok(())
}

/// The settings window's page.
enum SettingsPage {
    /// Never made, or that failed (WebView2 on a busy machine now and then): the next wish tries again.
    Missing,
    /// On its way, and whether somebody waits to see it, on which tab.
    Coming(Option<Option<String>>),
    Up,
}

static SETTINGS_PAGE: Mutex<SettingsPage> = Mutex::new(SettingsPage::Missing);
/// A page that hasn't said by then that it is up is shown as it is.
const SETTINGS_BY: Duration = Duration::from_secs(5);
/// The setup's address (`WIZARD_ID` in src/settings/nav.ts).
const SETUP: &str = "hosgeldin";

fn settings_page() -> std::sync::MutexGuard<'static, SettingsPage> {
    SETTINGS_PAGE.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Makes the settings window, hidden, if there is none; `wish`: somebody wants to see it, on this
/// tab. Not on this thread: the main one has to go on while a window is made.
fn make_settings_window(app: &AppHandle, wish: Option<Option<String>>) {
    let tab = wish.clone().flatten();
    match &mut *settings_page() {
        SettingsPage::Up => return,
        SettingsPage::Coming(waits) => {
            if wish.is_some() {
                *waits = wish;
            }
            return;
        }
        page => *page = SettingsPage::Coming(wish),
    }
    let app = app.clone();
    std::thread::spawn(move || {
        if let Err(err) = create_settings_window(&app, tab.as_deref()) {
            let waited = std::mem::replace(&mut *settings_page(), SettingsPage::Missing);
            if matches!(waited, SettingsPage::Coming(Some(_))) {
                let says = pick("The settings window can't be opened: {why}", "Ayarlar penceresi açılamıyor: {why}");
                app.dialog().message(says.replace("{why}", &err.to_string())).title("Nobi").show(|_| {});
            }
            return;
        }
        settings_page_is_up_soon(&app);
    });
}

/// Whatever becomes of the page, whoever waits for it doesn't wait for ever.
fn settings_page_is_up_soon(app: &AppHandle) {
    static LAST: AtomicU32 = AtomicU32::new(0);
    let mine = LAST.fetch_add(1, Ordering::Relaxed) + 1;
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(SETTINGS_BY);
        if LAST.load(Ordering::Relaxed) == mine {
            settings_page_is_up(&app);
        }
    });
}

/// There is something to see in the settings window now, for whoever has been waiting.
fn settings_page_is_up(app: &AppHandle) {
    let waited = {
        let mut page = settings_page();
        if !matches!(*page, SettingsPage::Coming(_)) {
            return;
        }
        std::mem::replace(&mut *page, SettingsPage::Up)
    };
    if let SettingsPage::Coming(Some(tab)) = waited {
        let handle = app.clone();
        let _ = crate::busy::on_main(app, "settings_page_is_up", move || bring_up(&handle, tab.as_deref()));
    }
}

/// The settings page has drawn itself, and hears what it is told. `setup`: the setup stands over it.
#[tauri::command(async)]
fn settings_ready(app: AppHandle, setup: bool) {
    let waits_for_it = matches!(&*settings_page(), SettingsPage::Coming(Some(Some(tab))) if tab == SETUP);
    if waits_for_it && !setup {
        let _ = app.emit_to("settings", "settings-tab", SETUP);
    } else {
        settings_page_is_up(&app);
    }
    pipe::tell_waits(&app);
}

/// The island has been opened: whoever goes on to Settings finds them there. A page that nobody
/// has wanted yet takes no memory, and no time from the start. Where little is left it comes when it is asked for.
#[tauri::command(async)]
fn settings_soon(app: AppHandle) {
    /// The page takes a third of it.
    const ROOM: u64 = 500 * 1024 * 1024;
    if machine::has_room(ROOM) {
        make_settings_window(&app, None);
    }
}

/// The mascot's window: switched on now, or it could not be made at launch.
pub fn buddy_window_again(app: &AppHandle) {
    static AT_IT: AtomicBool = AtomicBool::new(false);
    if AT_IT.swap(true, Ordering::Relaxed) {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        let url = page_url(&app, "buddy.html", None);
        let built = buddy::build(&app, url, BROWSER_ARGS, crate::current(&app).buddy_size);
        AT_IT.store(false, Ordering::Relaxed);
        if let Some(win) = built {
            let handle = app.clone();
            let _ = crate::busy::on_main(&app, "buddy_window_again", move || {
                buddy::settle(&handle, &win, &crate::current(&handle));
                buddy::show(&handle);
            });
        }
    });
}

/// Shows the settings window, optionally on a page or at one thing on it (`is_address`).
pub fn show_settings_window(app: &AppHandle, tab: Option<&str>) {
    revive::wanted(app, "settings");
    let up = matches!(*settings_page(), SettingsPage::Up);
    let Some(win) = settings_window(app).filter(|_| up) else {
        return make_settings_window(app, Some(tab.map(String::from)));
    };
    // The setup has the window to itself: nobody is to see the page first that has been waiting in it.
    if tab == Some(SETUP) && !win.is_visible().unwrap_or(true) {
        *settings_page() = SettingsPage::Coming(Some(Some(SETUP.into())));
        let _ = app.emit_to("settings", "settings-tab", SETUP);
        return settings_page_is_up_soon(app);
    }
    bring_up(app, tab);
}

fn bring_up(app: &AppHandle, tab: Option<&str>) {
    let Some(win) = settings_window(app) else { return };
    if let Some(tab) = tab {
        let _ = app.emit_to("settings", "settings-tab", tab.to_string());
    }
    let _ = app.emit_to(island::WINDOW_LABEL, "settings-focused", ());
    let _ = win.unminimize();
    room::settle(&win, &SETTINGS);
    let _ = win.show();
    let _ = win.set_focus();
    #[cfg(target_os = "linux")]
    island::hand_keys_to(&win);
    let _ = app.emit_to("settings", "settings-visible", true);
    stroll::settings_moved(app);
}

/// Whether the settings window is on screen. Its page asks once at start (the
/// window may have been shown before the page listened) and then follows
/// `settings-visible`, sent whenever Rust shows or hides the window: WebView2
/// goes on reporting a hidden window's page as visible, so the page's own
/// `visibilitychange` cannot be relied on to stop what it animates.
#[tauri::command]
fn settings_visible(app: AppHandle) -> bool {
    settings_window(&app).and_then(|win| win.is_visible().ok()).unwrap_or(true)
}

#[tauri::command]
fn open_settings_window(app: AppHandle, tab: Option<String>) {
    show_settings_window(&app, tab.as_deref());
}

/// The displays are others than before: the settings are on one of them, all of them.
pub fn settings_stay_in_sight(app: &AppHandle) {
    if let Some(win) = settings_window(app).filter(|win| win.is_visible().unwrap_or(false)) {
        room::settle(&win, &SETTINGS);
    }
}

/// The settings page's own close button.
#[tauri::command]
fn close_settings_window(app: AppHandle) {
    if let Some(win) = settings_window(&app) {
        let _ = win.hide();
    }
    settings_are_closed(&app);
}

/// Nobody sees the settings window any more.
fn settings_are_closed(app: &AppHandle) {
    let _ = app.emit_to("settings", "settings-visible", false);
    live::watched(false);
    presence::welcome(app, false);
    hotkeys::end_rest(app);
    // The History tab is the only reader of the parsed history. Beside the main thread: whoever reads a long one just
    // now has it until all of it is read.
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || handle.state::<audit::Log>().forget());
    stroll::settings_moved(app);
}

/// Command-line jobs that run instead of the app. Returns an exit code when one ran.
///
/// `--remove-hooks` is what the Windows uninstaller calls (and what anybody can
/// run by hand): it takes Nobi's own entries out of Claude Code's
/// settings.json and every other agent's file (`agent_hooks/table.rs`), and removes the
/// files that are Nobi's alone (hook files, plugins), each with a dated backup, and
/// leaves every other setting and every
/// other tool's hooks as they are. Hooks pointing at a relay that no
/// longer exists make each tool report an error (Gemini CLI a warning) on every
/// event, and Cursor's would refuse every command.
///
/// Exit code 0: none of the files has an entry of ours left (or it never
/// had one). 1: at least one could not be cleaned — unreadable, changed while
/// being written, a shape Nobi will not overwrite — so the uninstaller keeps
/// the relay those entries still point at. Each file's outcome goes to stderr
/// and nobi.log.
///
/// On macOS and Linux `nobi notify`, `nobi ask` and their like are said by the relay (`command.rs`).
pub fn cli() -> Option<i32> {
    if !std::env::args_os().skip(1).any(|a| a == "--remove-hooks") {
        #[cfg(unix)]
        return command::hand_over();
        #[cfg(not(unix))]
        return None;
    }
    i18n::apply("auto");
    let code = remove_all_hooks(&mut std::io::stderr());
    #[cfg(unix)]
    let _ = command::take_link();
    #[cfg(windows)]
    hooks::wait_for_relays();
    log::finish();
    Some(code)
}

fn remove_all_hooks(out: &mut impl Write) -> i32 {
    let mut failed = false;
    agent_hooks::tools_are(&settings::load().other_agents);
    let others = agent_hooks::Provider::all()
        .chain(agent_hooks::tools())
        .map(|provider| (provider.title(), agent_hooks::remove_for_uninstall(provider)));
    for (name, result) in std::iter::once(("Claude Code", hooks::remove_for_uninstall())).chain(others) {
        let line = match result {
            Ok(Some(backup)) => {
                log::line(format!("uninstall: {name} hooks removed (backup {backup})"));
                say!(
                    "{name}: Nobi's hooks removed (backup: {backup})",
                    "{name}: Nobi'nin hook'ları kaldırıldı (yedek: {backup})",
                    name = name,
                    backup = backup
                )
            }
            Ok(None) => say!("{name}: no Nobi hooks to remove", "{name}: kaldırılacak Nobi hook'u yok", name = name),
            Err(err) => {
                failed = true;
                log::line(format!("uninstall: could not remove the {name} hooks: {err}"));
                say!(
                    "{name}: couldn't remove Nobi's hooks: {err}",
                    "{name}: Nobi'nin hook'ları kaldırılamadı: {err}",
                    name = name,
                    err = err
                )
            }
        };
        let _ = writeln!(out, "{line}");
    }
    i32::from(failed)
}

pub fn run() {
    // Linux: X11 (XWayland under Wayland) for Nobi itself; the programs it
    // starts keep the desktop's own choice (`sys::command`).
    #[cfg(target_os = "linux")]
    sys::use_x11();
    // Before the window toolkit does: from here on several threads may talk to the display.
    #[cfg(target_os = "linux")]
    x11::xlib();
    accident::watch();
    #[cfg(windows)]
    busy::no_stand_ins();

    // Language first: default settings (deny reasons) depend on it.
    i18n::apply("auto");
    // Before the first read: the data of an install from before 3.0 comes over once.
    let migrated = migrate::run().copied > 0;
    // Asked now: the file may be written any moment.
    let first_start = !migrated && !settings::settings_path().exists();
    let agents_lost = agents_lost_in_move(migrated);
    let mut loaded = settings::load();
    // A shortcut nobody chose must not take a letter from the keyboard (Windows).
    let hotkey_letters = hotkeys::letters::settle(&mut loaded, hotkeys::letters::typed);
    i18n::apply(&loaded.language);
    agent_hooks::tools_are(&loaded.other_agents);
    let gate = Arc::new(PollGate::new());
    let context = context();
    #[cfg(target_os = "linux")]
    if let Err(err) = settings::private_dir(&pages_folder(&context.config().identifier)) {
        log::line(format!("the pages' folder can't be made: {err}"));
    }

    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if !hotkeys::asked_by_command(app, &argv) {
                open_island(app);
            }
        }))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(update::plugin());
    // Global shortcuts: the plugin on Windows and macOS; on Linux, whose
    // backend for it wakes 20 times a second, Nobi's own X11 grabs (hotkeys.rs).
    #[cfg(not(target_os = "linux"))]
    let builder = builder.plugin(tauri_plugin_global_shortcut::Builder::new().build());
    #[cfg(target_os = "macos")]
    let builder = builder.on_web_content_process_terminate(revive::on_macos);
    let builder = builder.on_permission_request(|webview, what| live::may(webview.label(), what));
    builder
        .manage(Shared {
            settings: Mutex::new(loaded.clone()),
            gate: gate.clone(),
            hotkeys: Mutex::new(Vec::new()),
            hotkey_letters,
        })
        .manage(Pending::default())
        .manage(Health::default())
        .manage(AgentsLost(agents_lost.clone()))
        .manage(FirstStart(first_start))
        .manage(SessionGrants::default())
        .manage(audit::Log::new(settings::local_dir()))
        .invoke_handler(busy::timed(tauri::generate_handler![
            boot,
            save_settings,
            set_dnd,
            set_focus_minutes,
            set_island_card,
            island_paused,
            watch_paused,
            watch_pause,
            show_island,
            session_grants,
            session_grant_take_back,
            quiet_state,
            set_collapsed,
            carry::island_lift,
            carry::island_goes,
            carry::island_drawn,
            carry::island_let_go,
            carry::island_back,
            carry::island_put,
            carry::island_screen,
            island_over,
            island_menu::island_menu,
            aside::apps_open,
            set_island_rect,
            page_scale,
            standing::sessions_standing,
            pipe::out_of_reach,
            reposition,
            open_folder,
            open_changed_file,
            launch::launch_agents,
            launch::launch_look,
            launch::launch_get,
            launch::launch_session,
            launch::launch_note,
            launch::launch_pick_folder,
            launch::files::launch_files,
            launch::files::launch_files_pick,
            launch::files::launch_files_paste,
            launch::files::launch_files_drop,
            planned::planned,
            planned::planned_put,
            planned::planned_files,
            planned::planned_drop,
            planned::planned_pause,
            planned::planned_start,
            planned::planned_show,
            planned::planned_heard,
            planned::planned_over,
            planned::planned_after,
            planned::planned_limit,
            enclosed::session_files,
            enclosed::session_files_pick,
            enclosed::session_files_paste,
            enclosed::session_files_drop,
            enclosed::session_files_mark,
            enclosed::session_files_picture,
            enclosed::session_given,
            look::session_look,
            made::turn_pictures,
            made::turn_picture,
            made::turn_picture_show,
            worktrees::launch_place,
            worktrees::worktree_of,
            worktrees::worktree_look,
            worktrees::worktree_give_back,
            worktrees::worktree_keep,
            focus_session,
            session_tell,
            session_untell,
            session_shut,
            session_compacts,
            session_compact,
            session_stop,
            programs::running::sessions_left,
            programs::running::session_left_open,
            programs::running::session_left_stop,
            text_fine,
            open_location,
            update::update_check,
            update::update_install,
            update::update_open,
            update::update_put_away,
            update::update_state,
            sounds::custom_sounds,
            speech::speech_voices,
            speech::speech_say,
            practice::first_request,
            practice::first_seen,
            said::said_now,
            said::said_answer,
            said::said_away,
            command::command_how,
            command::command_link,
            quit_app,
            hooks_status,
            hooks_preview,
            hooks_apply,
            hooks_health,
            agent_hooks_status,
            widgets::weather::island_weather,
            widgets::weather::weather_find,
            widgets::weather::weather_source,
            widgets::weather::weather_air,
            widgets::weather::weather_keep,
            widgets::stats::island_stats,
            widgets::media::island_media,
            widgets::media::island_media_control,
            widgets::media::lull::island_media_stop,
            cinema::cinema_open,
            agent_hooks_preview,
            agent_hooks_apply,
            agent_file_pick,
            prompts::rewrite_prompt,
            approval_decision,
            approval_ack,
            approval_shown,
            approval_pending,
            revive::alive,
            approval_decline,
            approval_respond,
            approval_allow_low,
            rules_test,
            rule_pattern_check,
            rule_suggestions,
            rule_suggestion_drop,
            rule_suggestion_keep,
            hotkeys_rest,
            risk_categories,
            audit_query,
            audit_stats,
            island_recap,
            island_recap_save,
            audit_clear,
            audit_export,
            audit_projects,
            pick_folder,
            settings_tone,
            settings_export,
            settings_import,
            settings_import_go,
            settings_back,
            rules_export,
            rules_import_read,
            settings_reset,
            notify,
            hotkeys_status,
            log_line,
            open_settings_window,
            close_settings_window,
            settings_visible,
            settings_ready,
            settings_soon,
            buddy::buddy_reset_position,
            buddy::buddy_resize_by,
            buddy::try_mascot_size,
            buddy::buddy_ready,
            agenda::satchel::buddy_door,
            presence::buddy_gone,
            mascot_menu::buddy_menu,
            hold::buddy_lift,
            hold::buddy_let_go,
            fling::buddy_fall,
            presence::buddy_dropped,
            presence::buddy_travel,
            presence::buddy_away,
            presence::buddy_do,
            presence::welcoming,
            buddy::buddy_shape,
            stroll::buddy_stroll,
            stroll::buddy_halt,
            stroll::buddy_cursor,
            phone::phone_status,
            phone::phone_connect,
            phone::phone_cancel,
            phone::phone_disconnect,
            phone::phone_test,
            phone::phone_done,
            phone::phone_tells,
            assistant::assistant_open,
            assistant::assistant_ask,
            assistant::assistant_apps,
            agenda::agenda_list,
            agenda::agenda_put,
            agenda::agenda_delete,
            agenda::agenda_notice,
            agenda::agenda_notice_dismiss,
            agenda::agenda_answer,
            agenda::agenda_carry,
            agenda::agenda_undo,
            // The calendars the user keeps elsewhere.
            agenda::calendars::calendars,
            agenda::calendars::calendars_offered,
            agenda::calendars::calendar_add,
            agenda::calendars::calendar_change,
            agenda::calendars::calendar_remove,
            agenda::calendars::calendar_days,
            agenda::calendars::event_join,
            agenda::calendars::event_over,
            assistant::island_keyboard,
            pipe::press_begins,
            assistant::set_assistant_target,
            buddy::buddy_open_island,
            beside::window_parts,
            beside::window_beside,
            buddy::buddy_tell,
            knitted::hat_done,
            me::me_read,
            me::me_tell,
            me::me_ahead,
            me::me_ahead_forget,
            me::me_forget,
            muse::muse_may,
            muse::muse_night,
            muse::muse_ask,
            muse::muse_read,
            muse::muse_keep,
            muse::muse_unkeep,
            muse::muse_used,
            muse::muse_page,
            muse::muse_forget,
            muse::muse_share,
            muse::muse_say,
            muse::muse_heard,
            nudge::nudge_say,
            nudge::nudge_waits,
            knock::knock_waits,
            knock::buddy_knocked,
            letter::letter_has,
            letter::buddy_letter,
            session_show,
            nudge::nudge_heard,
            nudge::nudge_set,
            chat::chat_thought,
            chat::chat_facts_wanted,
            chat::chat_facts,
            chat::chat_level,
            chat::chat_called,
            checks::checks_of,
            checks::check_add,
            checks::check_remove,
            checks::checks_wait,
            checks::check_run,
            checks::check_stop,
            clash::tree_clashes,
            far::far_list,
            far::far_offered,
            far::far_look,
            far::far_preview,
            far::far_apply,
            far::far_update,
            far::far_switch,
            far::far_forget,
            far::far_terminal,
            finish::finish_look,
            finish::finish_files,
            finish::finish_close,
            finish::finish_waits,
            finish::finish_commit,
            finish::finish_words,
            finish::finish_line,
            finish::finish_target,
            finish::finish_push,
            finish::finish_open,
            finish::finish_pull,
            finish::finish_page,
            finish::finish_address,
            finish::finish_forget,
            finish::finish_tidy,
            finish::finish_stop,
            snap::turn_begins,
            snap::turn_ends,
            snap::turn_now,
            snap::turn_mark,
            snap::turn_restore,
            snap::turn_restore_part,
            snap::turn_forget,
            snap::tree_bring,
            bounds::bounds_of,
            bounds::bounds_crossed,
            misread::misread_add,
            misread::misread_count,
            misread::misread_export,
            misread::misread_forget,
            project_notes::project_notes,
            project_notes::project_notes_set,
            project_notes::project_notes_export,
            project_notes::project_notes_count,
            project_notes::project_notes_forget,
            past::past_search,
            past::past_more,
            past::past_open,
            past::past_stop,
            past::past_agents,
            undo::undo_list,
            undo::undo_restore,
            undo::undo_forget,
            talk::talk_ready,
            talk::talk_fit,
            talk::talk_close,
            talk::talk_type,
            talk::talk_toggle,
            talk::talk_soon,
            timers::timers,
            timers::timer_set,
            until::until_set,
            until::untils,
            until::until_stop,
            until::until_runs,
            until::until_over,
            timers::timer_stop,
            timers::timer_over,
            chatgpt::chatgpt_account,
            chatgpt::chatgpt_sign_in,
            chatgpt::chatgpt_cancel,
            chatgpt::chatgpt_sign_out,
            chatgpt::chatgpt_usage,
            mind::mind_who,
            mind::mind_ready,
            mind::mind_choose,
            mind::mind_models,
            mind::ollama_start,
            mind::mind_ask,
            mind::mind_stop,
            mind::keys::key_save,
            mind::keys::key_forget,
            mind::keys::key_there,
            plans::plans,
            plans::plan_look,
            plans::plan_key_save,
            plans::plan_forget,
            live::live_open,
            live::live_call,
            live::live_stands,
            live::live_loud,
            live::live_end,
            live::live_begin,
            live::live_try,
            live::live_watch,
            dictate::dictate_begin,
            dictate::dictate_end,
            dictate::dictate_heard,
            dictate::dictate_at,
            live::signin::live_sign_in,
            live::signin::live_sign_in_stop,
            live::signin::live_signing,
            live::signin::live_standing,
            live::signin::live_forget,
            app_icon::app_pictures,
            open::open_app,
            open::app_there,
            open::open_site,
            open::open_search,
            controls::controls,
            controls::control,
            awake::awake,
            programs::programs,
            programs::program_show,
            programs::program_quit,
            machine::machine,
            machine::machine_low,
            rates::rates,
            given::given_pick,
            given::given_paste,
            given::given_text,
            given::given_words,
            given::given_picture,
            given::given_masked,
            given::given_forget,
            shelf::shelf_tiles,
            shelf::shelf_gone,
            shelf::shelf_put_away,
            shelf::shelf_ask,
            shelf::shelf_drag,
            look::look_now,
            look::look_picture,
            look::look_allow,
            look::look_away,
            point::point_at,
            point::point_away,
            point::ring_ready,
        ]))
        .setup(move |app| {
            // macOS: a menu-bar app — no Dock icon, not in Cmd-Tab.
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            // The run's first lines in the log: what follows belongs to it.
            log::line(format!("--- Nobi {} started ---", env!("CARGO_PKG_VERSION")));
            settings::log_load_problem();
            if !agents_lost.is_empty() {
                let names: Vec<&str> = agents_lost.iter().map(|p| p.name()).collect();
                log::line(format!(
                    "the move from 2.x took out the {} hooks; Settings asks to connect them again",
                    names.join(" and ")
                ));
            }

            // Before the mascot's page is made: it asks for this as it begins.
            #[cfg(target_os = "linux")]
            motion::goes_by_the_user();

            // Before the first request can come: some sessions count one level higher.
            trap::load();

            let handle = app.handle().clone();
            busy::watch(&handle);
            std::thread::spawn(risk::warm_up);
            app.manage(phone::Phone::new(handle.clone()));
            tray::build(&handle)?;
            // The island's webview exists already (tauri.conf.json). The settings window comes when
            // somebody wants it or has opened the island (make_settings_window), and the mascot's,
            // where it is switched off, with the switch (buddy::show): a page each, that would only
            // take memory till then.
            if !loaded.onboarded && settings::load_problem().is_none() {
                presence::welcome(&handle, true);
                practice::is_typing(&handle);
            }
            if loaded.buddy {
                let mascot =
                    buddy::build(&handle, page_url(&handle, "buddy.html", None), BROWSER_ARGS, loaded.buddy_size);
                if let Some(win) = mascot {
                    buddy::settle(&handle, &win, &loaded);
                }
            }

            gate.collapse(false, false);
            if let Some(win) = island::window(&handle) {
                revive::guard(&win);
                given::watch(&win);
                rescale::watch(&win, put_island);
                island::keep_from_view(&win, &loaded);
                island::make_non_activating(&win, island::Floating::Island);
                apply_geometry(&handle, &loaded, false);
                island::show(&win);
                // Linux: until the page says where the island is nothing takes the
                // mouse, and without a compositor nothing is drawn (no black box).
                #[cfg(target_os = "linux")]
                fit_to_island(&handle, &gate);
            }
            gate.set_active(true);
            island::spawn_cursor_poll(handle.clone(), gate.clone());
            strip::watch(handle.clone());

            let letters = &handle.state::<Shared>().hotkey_letters;
            if letters.iter().any(|(_, now, _)| !now.is_empty()) {
                log::line(format!("moved, as letters here: {letters:?}"));
                keeper::changed(&handle);
            }
            hotkeys::apply(&handle, &loaded);
            // A copy of a few megabytes: the windows don't wait for it.
            let relay = handle.clone();
            std::thread::spawn(move || {
                hooks::ensure_hook_exe(&relay);
                leftover::tidy();
                live::fetch::tidy();
                live::notes::tidy();
                mind::tidy();
                enclosed::tidy(&relay);
            });
            inputguard::start(&handle);
            pipe::start(handle.clone());
            agenda::spawn_reminders(handle.clone());
            timers::spawn(handle.clone());
            until::spawn(handle.clone());
            desk::watch(&handle);
            awake::spawn(handle.clone());
            planned::spawn(handle.clone());
            if loaded.phone_approvals && loaded.phone_work {
                phone::settle(&handle);
            }
            machine::spawn(handle.clone());
            call::begin(handle.clone());
            update::start(&handle);
            undo::start(&handle);
            snap::start();
            worktrees::start(&handle);
            finish::start(&handle);
            far::start(&handle);
            #[cfg(feature = "cinema-test")]
            cinema::trial::begin(&handle);
            #[cfg(feature = "call-test")]
            live::trial::begin(&handle);
            let reconcile = handle.clone();
            std::thread::spawn(move || {
                // The old login entry goes; the copied switch makes Nobi's own.
                // (The old uninstaller may already have removed it: a migration counts too.)
                if (migrate::remove_legacy_login_entry() || migrated) && current(&reconcile).autostart {
                    if let Err(err) = set_autostart(&reconcile, true) {
                        log::line(format!("autostart: {err}"));
                    }
                }
                reconcile_autostart(&reconcile);
            });

            // A settings file that could not be read is shown: until a restart,
            // nothing is saved over it.
            let unreadable = settings::load_problem().is_some();
            if migrated && loaded.onboarded && !unreadable {
                // Moved from 2.x: its hooks still run the old relay and show
                // as out of date on Claude Code's card, one reviewed click away (or,
                // moved by 3.0.0 on Windows, the card says they were taken out).
                let tab = handle.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(4500));
                    let app = tab.clone();
                    let _ = crate::busy::on_main(&tab, "run: the settings window", move || {
                        show_settings_window(&app, Some("ajanlar/claude"))
                    });
                });
            }
            if unreadable {
                let page = handle.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(4500));
                    let app = page.clone();
                    let _ = crate::busy::on_main(&page, "run: the unreadable settings", move || {
                        show_settings_window(&app, None)
                    });
                });
            }
            Ok(())
        })
        .build(context)
        .expect("error while building Nobi")
        .run(on_run_event);
}

/// The bubble: that session's page, on the island.
#[tauri::command(async)]
fn session_show(app: AppHandle, session: String) {
    if session.len() <= 200 {
        revive::wanted(&app, island::WINDOW_LABEL);
        let _ = app.emit_to(island::WINDOW_LABEL, "session-show", session);
    }
}

/// Opens the island as the tray's Open does: what launching Nobi again does.
pub(crate) fn open_island(app: &AppHandle) {
    revive::wanted(app, island::WINDOW_LABEL);
    let _ = app.emit_to(island::WINDOW_LABEL, "tray", "open".to_string());
}

/// What the running app hears from the OS. On macOS, opening Nobi again (from
/// Finder, Launchpad, Spotlight or `open -a`) starts no second process: the
/// running one gets a reopen, and opens the island as a second launch does on
/// Windows and Linux.
fn on_run_event(app: &AppHandle, event: tauri::RunEvent) {
    #[cfg(target_os = "macos")]
    if let tauri::RunEvent::Reopen { .. } = event {
        open_island(app);
    }
    // What was changed or said last is on the disk before Nobi ends.
    if let tauri::RunEvent::Exit = event {
        checks::stop_all();
        finish::stop_all();
        snap::end();
        let phone = phone::finish(app);
        pipe::left_behind(app);
        mind::finish();
        live::finish();
        keeper::finish(app);
        phone();
        log::finish();
    }
}

/// Where the web view keeps what the pages do: the sessions the island had last, the plan limits. WebKit makes the
/// folder as every program makes one, for others to look into: so it is there before, for the user alone.
#[cfg(target_os = "linux")]
fn pages_folder(identifier: &str) -> std::path::PathBuf {
    settings::local_dir().with_file_name(identifier)
}

/// The app's configuration, assets and ACL. Expanded in this one place: on
/// macOS the macro embeds Info.plist under a fixed symbol, so a second
/// expansion (the ACL test) would not link.
#[cfg_attr(not(target_os = "linux"), allow(unused_mut))]
fn context() -> tauri::Context<tauri::Wry> {
    let mut context = tauri::generate_context!();
    // On the screen before it has its place and before anything can be drawn in it, the island's window is
    // a black bar for a moment. `setup` shows it.
    #[cfg(target_os = "linux")]
    for window in &mut context.config_mut().app.windows {
        window.visible = false;
    }
    context
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_of_the_settings_and_a_row_on_it_have_an_address() {
        for address in ["ada", "ajanlar/claude", "kartlar/islandWeatherCity", "guvenlik/cat:rm-rf"] {
            assert!(is_address(address), "{address}");
        }
        for other in ["ada&lang=de", "ada?x", "a b", "a%20b", "a#b", "ayarlar/şehir"] {
            assert!(!is_address(other), "{other}");
        }
    }

    #[test]
    fn a_reset_speaks_the_language_it_switches_to() {
        let english = reset_settings(true, false, "en");
        assert_eq!(english.language, "auto");
        assert!(english.onboarded && !english.hooks_installed);
        assert_eq!(english.deny_reasons, settings::default_deny_reasons("en"));
        assert!(english.deny_reasons[0].starts_with("Don't"));
        let turkish = reset_settings(false, true, "tr");
        assert!(!turkish.onboarded && turkish.hooks_installed);
        assert_eq!(turkish.deny_reasons, settings::default_deny_reasons("tr"));
        assert_eq!(turkish.deny_reasons[0], "Bunu yapma.");
        assert_eq!(settings::default_deny_reasons("tr").len(), settings::default_deny_reasons("en").len());
    }

    #[test]
    fn an_unreadable_claude_settings_file_says_nothing_about_the_hooks() {
        let status = |installed: bool, read_error: Option<&str>| hooks::HookStatus {
            installed,
            settings_path: String::new(),
            hook_path: String::new(),
            hook_ready: true,
            events: Vec::new(),
            stale: false,
            mod_off: false,
            foreign_status_line: false,
            own_status_line: false,
            git_bash_only: false,
            found: true,
            read_error: read_error.map(String::from),
        };
        // Readable: the file wins over the record.
        assert!(hooks_installed_now(&status(true, None), false));
        assert!(!hooks_installed_now(&status(false, None), true));
        assert!(hooks_lost(&status(false, None), true));
        assert!(!hooks_lost(&status(true, None), true));
        // Unreadable: the record stands, and nothing is called lost.
        let unreadable = status(false, Some("not JSON"));
        assert!(hooks_installed_now(&unreadable, true));
        assert!(!hooks_installed_now(&unreadable, false));
        assert!(!hooks_lost(&unreadable, true));
    }

    /// The commands `run()` registers, read from this file.
    pub(super) fn registered_commands() -> Vec<String> {
        let src = include_str!("lib.rs");
        let open = "generate_handler![";
        let start = src.find(open).expect("run() registers its commands") + open.len();
        let end = start + src[start..].find(']').expect("the list ends");
        src[start..end]
            .split(',')
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| s.rsplit("::").next().unwrap_or(s).to_string())
            .collect()
    }

    const WINDOWS: [&str; 5] = ["island", "settings", "buddy", "talk", "ring"];

    /// Who may call each registered command. Every command must be
    /// listed here: a new one fails this test until it is given a window.
    fn expected_callers(command: &str) -> Option<&'static [&'static str]> {
        const ISLAND: &[&str] = &["island"];
        const SETTINGS: &[&str] = &["settings"];
        const BUDDY: &[&str] = &["buddy"];
        const ISLAND_AND_SETTINGS: &[&str] = &["island", "settings"];
        const ISLAND_AND_BUDDY: &[&str] = &["island", "buddy"];
        const TALK: &[&str] = &["talk"];
        const ISLAND_AND_TALK: &[&str] = &["island", "talk"];
        const SETTINGS_AND_TALK: &[&str] = &["settings", "talk"];
        const ALL: &[&str] = &["island", "settings", "buddy", "talk"];
        const NOBODY: &[&str] = &[];
        Some(match command {
            "boot" | "me_read" => ALL,
            "quiet_state" | "notify" | "custom_sounds" => ISLAND_AND_SETTINGS,
            // The island says its news in words, Settings tries the voice, and the bubble says good morning.
            "speech_voices" | "speech_say" => &["island", "settings", "talk"],
            "settings_soon" | "machine_low" => ISLAND,
            // The first start's request; the mascot keeps away until that is over, the setup included.
            "first_request" | "first_seen" => ISLAND,
            "welcoming" => ISLAND_AND_SETTINGS,
            "command_how" | "command_link" => SETTINGS,
            "weather_find" => &["island", "settings", "talk"],
            "weather_air" => ISLAND,
            // "Come here", "be quiet", "go away", typed to the mascot.
            "buddy_do" => TALK,
            "set_dnd" => &["island", "settings", "talk"],
            "page_scale" => ISLAND_AND_BUDDY,
            "island_put" | "island_screen" | "apps_open" => SETTINGS,
            "update_install" | "update_open" | "update_state" => ISLAND_AND_SETTINGS,
            "undo_restore" => ISLAND_AND_SETTINGS,
            "project_notes"
            | "project_notes_set"
            | "project_notes_export"
            | "bounds_of"
            | "bounds_crossed"
            | "phone_done"
            | "phone_tells" => ISLAND,
            "misread_add" => TALK,
            // The user's own past sessions, looked through where they asked for it.
            "past_search" | "past_more" | "past_open" | "past_stop" => SETTINGS_AND_TALK,
            "past_agents" => SETTINGS,
            "project_notes_count" | "project_notes_forget" | "misread_count" | "misread_export" | "misread_forget" => {
                SETTINGS
            }
            // What another agent is told goes through it as well.
            "given_masked" => ISLAND_AND_TALK,
            // An agent the mascot is sent off for, once its user has pressed for that, and what a copy of the project begins with.
            "launch_note" => TALK,
            "launch_place" => ISLAND_AND_TALK,
            // What starts later, as its user has planned it: at the launcher, or in a line to the mascot, who can take it
            // back there. Settings has the list of it, and the island alone says what came of a run.
            "planned" | "planned_start" | "planned_pause" => ISLAND_AND_SETTINGS,
            "planned_put" => ISLAND_AND_TALK,
            "planned_drop" => &["island", "settings", "talk"],
            "planned_show" => SETTINGS,
            "planned_files" | "planned_heard" | "planned_over" | "planned_after" | "planned_limit" => ISLAND,
            "turn_begins" | "turn_ends" | "turn_now" | "turn_mark" | "turn_restore" | "turn_restore_part"
            | "turn_forget" | "tree_bring" | "tree_clashes" | "checks_of" | "check_add" | "check_remove"
            | "checks_wait" | "check_run" | "check_stop" => ISLAND,
            // What goes out of a repository goes by a press on the island, and from no other window.
            "finish_look" | "finish_files" | "finish_close" | "finish_waits" | "finish_commit" | "finish_words"
            | "finish_line" | "finish_target" | "finish_push" | "finish_open" | "finish_pull" | "finish_page"
            | "finish_address" | "finish_forget" | "finish_tidy" | "finish_stop" => ISLAND,
            "sessions_standing"
            | "set_focus_minutes"
            | "set_island_card"
            | "island_paused"
            | "buddy_tell"
            | "hat_done"
            | "nudge_say"
            | "nudge_waits"
            | "knock_waits"
            | "letter_has"
            | "chat_facts"
            | "log_line"
            | "set_collapsed"
            | "island_lift"
            | "island_goes"
            | "island_drawn"
            | "island_let_go"
            | "island_back"
            | "island_over"
            | "island_menu"
            | "set_island_rect"
            | "reposition"
            | "open_folder"
            | "open_changed_file"
            | "launch_agents"
            | "launch_look"
            | "launch_get"
            | "launch_session"
            | "launch_pick_folder"
            | "launch_files"
            | "launch_files_pick"
            | "launch_files_paste"
            | "launch_files_drop"
            | "session_files"
            | "session_files_pick"
            | "session_files_paste"
            | "session_files_drop"
            | "session_files_mark"
            | "session_files_picture"
            | "session_look"
            | "turn_pictures"
            | "turn_picture"
            | "turn_picture_show"
            | "worktree_of"
            | "worktree_look"
            | "worktree_give_back"
            | "worktree_keep"
            | "focus_session"
            | "session_tell"
            | "session_untell"
            | "session_shut"
            | "session_compacts"
            | "session_compact"
            | "session_stop"
            | "sessions_left"
            | "session_left_open"
            | "session_left_stop"
            | "text_fine"
            | "approval_ack"
            | "approval_shown"
            | "approval_pending"
            | "alive"
            | "approval_decision"
            | "approval_respond"
            | "approval_allow_low"
            | "approval_decline"
            | "island_keyboard"
            | "press_begins"
            | "island_stats"
            | "island_recap"
            | "island_recap_save"
            | "assistant_open"
            | "assistant_ask"
            | "assistant_apps"
            | "set_assistant_target"
            | "island_media_stop"
            | "shelf_tiles"
            | "shelf_gone"
            | "shelf_put_away"
            | "shelf_ask"
            | "shelf_drag"
            | "said_now"
            | "said_answer"
            | "said_away"
            | "update_put_away" => ISLAND,
            "open_settings_window"
            | "island_media"
            | "island_media_control"
            | "cinema_open"
            | "island_weather"
            | "weather_source"
            | "weather_keep"
            | "agenda_list"
            | "agenda_put"
            | "agenda_delete"
            | "agenda_notice"
            | "agenda_notice_dismiss"
            | "agenda_answer"
            | "agenda_carry"
            | "agenda_undo"
            | "calendar_days"
            | "event_join"
            | "event_over"
            | "timer_set"
            | "timer_stop"
            | "timer_over"
            | "controls"
            | "control"
            | "awake"
            | "programs"
            | "program_show"
            | "program_quit"
            | "machine" => ISLAND_AND_TALK,
            "talk_close" => &["buddy", "talk"],
            // The mascot has an hourglass for them.
            "timers" => &["island", "buddy", "talk"],
            "talk_ready" | "talk_fit" | "talk_type" | "mind_ask" | "mind_stop" | "open_app" | "app_there"
            | "open_site" | "open_search" => TALK,
            // What the user gives the mascot, and what money is worth.
            "given_pick" | "given_paste" | "given_text" | "given_words" | "given_picture" | "given_forget"
            | "rates" => TALK,
            "look_now" | "look_away" | "point_at" | "point_away" => TALK,
            // The picture on the line goes into a session's box: the message itself only the island can send.
            "session_given" => TALK,
            // A picture of the screen is for a question to the mascot, or for the message to a session.
            "look_picture" | "look_allow" => ISLAND_AND_TALK,
            // The ring says that it stands, and can do nothing else.
            "ring_ready" => &["ring"],
            // What became of a word of the mascot's own, and "Not this again".
            "nudge_heard" | "nudge_set" => TALK,
            // The mascot's own mind: the island gathers and asks, the bubble talks with it, Settings shows and forgets.
            "muse_may" | "muse_night" | "muse_ask" | "muse_page" | "muse_say" => ISLAND,
            "muse_read" => &["island", "settings", "talk"],
            "muse_keep" | "muse_used" => ISLAND_AND_TALK,
            "muse_heard" | "muse_unkeep" => TALK,
            "muse_forget" | "muse_share" => SETTINGS,
            // Small talk: what goes on, and how much of it there is to be; and a word without a bubble.
            "chat_facts_wanted" | "chat_level" | "chat_called" => TALK,
            "chat_thought" => ISLAND_AND_BUDDY,
            // Whoever says that Nobi is on watch has to know when nothing can come in.
            "out_of_reach" => &["island", "settings"],
            // Whoever asks for an answer shows who will give it.
            "mind_who" => &["island", "settings", "talk"],
            "chatgpt_sign_in" | "chatgpt_cancel" | "chatgpt_account" | "chatgpt_usage" | "mind_choose"
            | "mind_ready" | "app_pictures" => SETTINGS_AND_TALK,
            "chatgpt_sign_out" | "mind_models" | "ollama_start" | "key_save" | "key_forget" | "key_there" => SETTINGS,
            "plans" | "plan_look" | "plan_key_save" | "plan_forget" => SETTINGS,
            // Other machines are picked, looked at and connected there alone (far.rs).
            "far_list" | "far_offered" | "far_look" | "far_preview" | "far_apply" | "far_update" | "far_switch"
            | "far_forget" | "far_terminal" => SETTINGS,
            // Only the bubble can begin a talk; the island and the page Voice, which say that one is on, can end it.
            "live_open" | "live_call" | "live_stands" | "live_loud" => TALK,
            "live_end" => &["island", "settings", "talk"],
            // "Continue with ChatGPT", to talk: where it is needed, and on its page.
            "live_sign_in" | "live_sign_in_stop" | "live_signing" => SETTINGS_AND_TALK,
            "live_standing" | "live_forget" | "live_begin" => SETTINGS,
            // The page Voice: it tries the microphone for a moment, and hears how loud a talk is while it is looked at.
            "live_try" | "live_watch" => SETTINGS,
            // Speaking instead of typing: asked for where the box is, recorded in the bubble alone.
            "dictate_begin" | "dictate_end" | "dictate_at" => ISLAND_AND_TALK,
            "dictate_heard" => TALK,
            "open_location" | "me_tell" | "me_ahead_forget" => SETTINGS_AND_TALK,
            // A day of the user's is only heard of where they talk with it.
            "me_ahead" => TALK,
            "talk_toggle" | "talk_soon" => BUDDY,
            // What is waited for is set and taken back where it is talked of; the island says when an agent is done.
            "until_set" | "until_stop" | "until_runs" => TALK,
            "untils" => &["island", "talk"],
            "until_over" => &["island"],
            // Whoever names a shortcut has to know whether Nobi has it.
            "hotkeys_status" => &["island", "settings"],
            "undo_list"
            | "undo_forget"
            | "update_check"
            | "pick_folder"
            | "settings_tone"
            | "close_settings_window"
            | "settings_ready"
            | "settings_visible"
            | "buddy_reset_position"
            | "buddy_away"
            | "try_mascot_size"
            | "watch_paused"
            | "watch_pause"
            | "show_island"
            | "session_grants"
            | "session_grant_take_back"
            | "hooks_status"
            | "hooks_preview"
            | "hooks_apply"
            | "hooks_health"
            | "agent_hooks_status"
            | "agent_hooks_preview"
            | "agent_hooks_apply"
            | "agent_file_pick"
            | "rules_test"
            | "rule_pattern_check"
            | "rule_suggestions"
            | "rule_suggestion_drop"
            | "rule_suggestion_keep"
            | "hotkeys_rest"
            | "risk_categories"
            | "audit_query"
            | "audit_stats"
            | "audit_projects"
            | "audit_clear"
            | "audit_export"
            | "settings_export"
            | "settings_import"
            | "settings_import_go"
            | "settings_back"
            | "rules_export"
            | "rules_import_read"
            | "settings_reset"
            | "rewrite_prompt"
            | "phone_status"
            | "phone_connect"
            | "phone_cancel"
            | "phone_disconnect"
            | "phone_test"
            | "calendars"
            | "calendars_offered"
            | "calendar_add"
            | "calendar_change"
            | "calendar_remove"
            | "me_forget"
            | "save_settings" => SETTINGS,
            "buddy_resize_by" | "buddy_ready" | "buddy_shape" => BUDDY,
            "buddy_open_island" | "window_parts" | "window_beside" => &["buddy", "talk"],
            // A letter leads to the session it is from.
            "session_show" => TALK,
            "buddy_stroll" | "buddy_halt" | "buddy_cursor" | "buddy_door" => BUDDY,
            "buddy_gone" | "buddy_lift" | "buddy_let_go" | "buddy_fall" | "buddy_dropped" | "buddy_travel"
            | "buddy_knocked" | "buddy_letter" => BUDDY,
            // The island's mascot has the same menu, for one that is away.
            "buddy_menu" => &["island", "buddy"],
            // No page calls it; the tray quits.
            "quit_app" => NOBODY,
            _ => return None,
        })
    }

    #[test]
    fn the_command_list_is_read_from_run() {
        let commands = registered_commands();
        assert!(commands.len() > 50, "{commands:?}");
        for c in ["boot", "approval_decision", "approval_pending", "buddy_ready", "rule_pattern_check"] {
            assert!(commands.iter().any(|x| x == c), "{c} is registered");
        }
    }

    /// island-can-rewrite-safety-settings: the island's − / + changes the focus
    /// length and nothing else, kept to 5–180 minutes.
    #[test]
    fn the_island_changes_only_the_focus_length() {
        let mut s = Settings {
            input_guard: false,
            auto_allow_max: "low".into(),
            rules: vec![settings::UserRule { pattern: "npm test".into(), ..settings::UserRule::default() }],
            disabled_categories: vec!["network".into()],
            projects: vec![settings::ProjectPolicy { path: "/w/app".into(), ..settings::ProjectPolicy::default() }],
            ..Settings::default()
        };
        s.focus_minutes = 40;
        for (asked, kept) in [(0, 5), (4, 5), (30, 30), (180, 180), (999, 180)] {
            let next = with_focus_minutes(s.clone(), asked);
            assert_eq!(next.focus_minutes, kept, "{asked}");
            let (mut a, mut b) = (serde_json::to_value(&next).unwrap(), serde_json::to_value(&s).unwrap());
            a.as_object_mut().unwrap().remove("focusMinutes");
            b.as_object_mut().unwrap().remove("focusMinutes");
            assert_eq!(a, b, "only the focus length changes");
        }
    }

    #[test]
    fn the_island_changes_only_its_cards() {
        let s = Settings { auto_allow_max: "none".into(), island_page: "day".into(), ..Settings::default() };
        let after = |open: Option<&str>, hide: Option<&str>, media: Option<bool>| {
            let next = with_island_card(s.clone(), open.map(String::from), hide.map(String::from), media);
            let (mut a, mut b) = (serde_json::to_value(&next).unwrap(), serde_json::to_value(&s).unwrap());
            for key in ["islandPage", "islandHidden", "islandMedia"] {
                a.as_object_mut().unwrap().remove(key);
                b.as_object_mut().unwrap().remove(key);
            }
            assert_eq!(a, b, "only its cards change");
            (next.island_page, next.island_hidden.join(","), next.island_media)
        };
        assert_eq!(after(Some("weather"), None, None), ("weather".into(), String::new(), false));
        assert_eq!(after(Some(""), None, Some(true)), (String::new(), String::new(), true));
        assert_eq!(after(None, Some("day"), None), (String::new(), "day".into(), false), "put away, it is closed too");
        assert_eq!(after(Some("autoAllowMax"), Some("rules"), None), ("day".into(), String::new(), false));
    }

    /// The island learns at boot whether it may approve a request that
    /// needs a hold — never on Linux.
    #[test]
    fn boot_says_whether_the_island_may_approve_holds() {
        let info = BootInfo {
            settings: Settings::default(),
            first_start: false,
            voice_gone: false,
            system_lang: "en",
            hooks_lost: false,
            hooks_old: false,
            hooks_unreadable: false,
            agents_lost: vec![agent_hooks::Provider::Codex, agent_hooks::Provider::Cursor],
            screen: ScreenInfo { x: 0.0, y: 0.0, width: 1920.0, height: 1080.0, scale: 1.0 },
            seat: place::Seat::as_it_was("center", "top", place::PANEL_H),
            version: String::new(),
            hook_path: String::new(),
            platform: sys::PLATFORM,
            fullscreen_supported: sys::FULLSCREEN_SUPPORTED,
            call_supported: true,
            carries: true,
            wayland: false,
            settings_load_error: None,
            hold_approvals: inputguard::vouches_for_holds(),
            accident: None,
            hotkey_letters: Vec::new(),
            hooks: HookConnections { codex: true, ..Default::default() },
        };
        let sent = serde_json::to_value(&info).unwrap();
        assert_eq!(sent["holdApprovals"], serde_json::json!(!cfg!(target_os = "linux")));
        // The settings window reads the agents by the names its tabs use (bridge.ts `AgentProvider`).
        assert_eq!(sent["agentsLost"], serde_json::json!(["codex", "cursor"]));
        // The island's empty view: which agents are connected, by the names bridge.ts `HookConnections` uses.
        assert_eq!(
            sent["hooks"],
            serde_json::json!({
                "claude": false, "codex": true, "cursor": false, "gemini": false, "qwen": false,
                "copilot": false, "antigravity": false, "amp": false, "opencode": false
            })
        );
    }

    /// The last sessions with their folders and names lie in there (`src/island/standing.ts`).
    #[cfg(target_os = "linux")]
    #[test]
    fn what_the_pages_keep_is_the_users_alone() {
        use std::os::unix::fs::PermissionsExt;
        // Both folders lie in the home folder, which other tests point somewhere else meanwhile.
        let _lock = hooks::home_lock();
        let folder = pages_folder(&context().config().identifier);
        assert_eq!(folder.file_name().unwrap(), "io.github.tahap0l.nobi");
        assert_eq!(folder.parent(), settings::local_dir().parent(), "beside Nobi's own");
        // As WebKit has made it for whoever has Nobi already.
        let there = std::env::temp_dir().join(format!("nobi-pages-{}", std::process::id()));
        std::fs::create_dir(&there).unwrap();
        std::fs::set_permissions(&there, std::fs::Permissions::from_mode(0o755)).unwrap();
        settings::private_dir(&there).unwrap();
        assert_eq!(there.metadata().unwrap().permissions().mode() & 0o777, 0o700);
        std::fs::remove_dir(&there).unwrap();
    }

    #[test]
    fn each_window_reaches_only_its_own_commands() {
        // The ACL exactly as it is built into the app from capabilities/ and permissions/.
        let mut context = context();
        let acl = context.runtime_authority_mut();
        let can = |window: &str, command: &str| {
            acl.resolve_access(command, window, window, &tauri::ipc::Origin::Local).is_some()
        };

        for command in registered_commands() {
            let expected = expected_callers(&command)
                .unwrap_or_else(|| panic!("{command}: say which window may call it (permissions/windows.toml)"));
            let callers: Vec<&str> = WINDOWS.into_iter().filter(|w| can(w, &command)).collect();
            assert_eq!(callers, expected, "who may call {command}");
        }
        // Answering a request is the island's alone (and no page can claim a
        // hotkey press: that is checked in Rust).
        for command in ["approval_decision", "approval_respond", "approval_allow_low", "approval_shown"] {
            assert!(!can("buddy", command) && !can("settings", command) && !can("talk", command), "{command}");
        }
        // A window that is not one of ours gets nothing.
        assert!(!can("intruder", "boot"));
        // Nor does the one to watch in: a stranger's script runs there, whatever address its page has.
        let there = tauri::ipc::Origin::Remote { url: "https://io.github.tahap0l.nobi/".parse().unwrap() };
        let own = registered_commands();
        for command in own.iter().map(String::as_str).chain(["plugin:event|listen", "plugin:window|start_dragging"]) {
            for from in [&tauri::ipc::Origin::Local, &there] {
                assert!(acl.resolve_access(command, cinema::LABEL, cinema::LABEL, from).is_none(), "{command}");
            }
        }

        // Tauri's own commands: events for all of them, sending events only from
        // the island (the mascot's mood; the mascot says it is ready through
        // buddy_ready, so a script in its page cannot forge a card or any other
        // event), dragging only for the mascot, and nothing that builds windows,
        // trays, menus or images, or changes a window behind Rust's back.
        for w in WINDOWS {
            assert!(can(w, "plugin:event|listen") && can(w, "plugin:event|unlisten"), "{w} listens");
            for command in [
                "plugin:event|emit_to",
                "plugin:webview|create_webview_window",
                "plugin:window|create",
                "plugin:window|set_ignore_cursor_events",
                "plugin:window|set_focus",
                "plugin:window|set_position",
                // The mascot is carried by `buddy_lift`.
                "plugin:window|start_dragging",
                "plugin:window|close",
                "plugin:image|from_path",
                "plugin:tray|new",
                "plugin:menu|new",
                "plugin:app|app_hide",
                "plugin:path|resolve_directory",
                "plugin:updater|check",
                "plugin:updater|download",
                "plugin:updater|install",
                "plugin:updater|download_and_install",
            ] {
                assert!(!can(w, command), "{w} must not call {command}");
            }
        }
        // No page sends events: the island's word to the mascot goes through
        // `buddy_tell`, which passes on its five events and nothing else.
        for w in WINDOWS {
            assert!(!can(w, "plugin:event|emit"), "{w} must not emit events");
        }
        // The island shows text an agent controls: a script there must not
        // rewrite the safety settings (click guard, ceiling, rules).
        assert!(!can("island", "save_settings") && !can("island", "settings_import"));
        assert!(!can("buddy", "save_settings") && !can("talk", "save_settings"));
        // Plugins are driven from Rust only.
        for w in WINDOWS {
            for command in ["plugin:dialog|open", "plugin:notification|notify", "plugin:autostart|enable"] {
                assert!(!can(w, command), "{w} must not call {command}");
            }
        }
    }

    #[test]
    fn notifications_follow_the_settings_and_a_focus_run_needs_no_event_entry() {
        let s = Settings::default();
        assert!(notification_wanted(&s, "approval", false, false));
        assert!(!notification_wanted(&s, "finished", false, false), "not in the default list");
        assert!(notification_wanted(&s, "focus", false, false), "the user's own timer");
        assert!(notification_wanted(&s, "agenda", false, false), "the user's own reminder");
        assert!(notification_wanted(&s, "planned", false, false), "what the user has planned");
        assert!(!notification_wanted(&s, "unknown", false, false));
        for kind in ["approval", "focus", "agenda"] {
            assert!(!notification_wanted(&s, kind, false, true), "{kind}: quiet");
            assert!(!notification_wanted(&s, kind, true, false), "{kind}: the open island shows it");
            let off = Settings { toast_enabled: false, ..Settings::default() };
            assert!(!notification_wanted(&off, kind, false, false), "{kind}: notifications off");
            let always = Settings { toast_only_when_hidden: false, ..Settings::default() };
            assert!(notification_wanted(&always, kind, true, false), "{kind}: wanted even when shown");
        }
    }

    #[test]
    fn a_notice_does_not_hide_the_card_it_tells_of() {
        let s = Settings::default();
        assert!(notices_cover(&s, true));
        assert!(!notices_cover(&s, false), "elsewhere they come up in a corner");
        for (edge, position) in [("bottom", "center"), ("top", "left"), ("top", "right")] {
            let elsewhere = Settings { edge: edge.into(), position: position.into(), ..Settings::default() };
            assert!(!notices_cover(&elsewhere, true), "{edge} {position}");
        }
        let put = |down: f64| {
            let top = place::Place::by_name("top-center").expect("it has a name");
            let spot = place::Spot {
                on: String::new(),
                place: place::Place { cling: None, y: place::Along(place::From::Start, down), ..top },
            };
            Settings { island_spot: Some(spot), ..Settings::default() }
        };
        assert!(notices_cover(&put(20.0), true), "a little below the edge");
        assert!(!notices_cover(&put(300.0), true), "far below it");
    }

    /// A command cut to 160 UTF-16 units, where the
    /// island used to cut it before it asked for a notification, shows no part
    /// of a secret the cut ends in, and short bodies keep their ordinary endings.
    #[test]
    fn a_notification_shows_no_part_of_a_secret_the_island_cut() {
        let command = format!("echo {} && export DB_PASSWORD=\"correct horse battery staple\"", "x".repeat(120));
        let cut: String =
            String::from_utf16(&command.encode_utf16().take(ISLAND_NOTIFY_CUT).collect::<Vec<_>>()).unwrap();
        assert!(cut.ends_with("DB_PASSWORD=\"correct hor"), "{cut}");
        let body = notification_body(&format!("Çalıştırıyor: {cut}"));
        assert!(body.ends_with("DB_PASSWORD=\"•••"), "{body}");
        let command = format!("cd {} && git clone https://admin:SuperSecretPassword1@github.com/a/b", "x".repeat(113));
        let cut: String = command.chars().take(ISLAND_NOTIFY_CUT).collect();
        assert!(cut.ends_with("https://admin:SuperSecretPassw"), "{cut}");
        assert!(notification_body(&format!("Bash: {cut}")).ends_with("https://admin:•••"));
        // A question cut the same way (no label before it).
        let question = format!("{} Should I use ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789?", "a".repeat(130));
        let cut: String = question.chars().take(ISLAND_NOTIFY_CUT).collect();
        assert!(notification_body(&cut).ends_with("use •••"), "{cut}");
        // Too short to have been cut: an ending that looks like a token's
        // start is a word.
        for same in [
            "Bash: rm -rf sk-dir",
            "Bash: cat SG.txt",
            "Bash: python train.py --model hf_model_large",
            "Bash: echo sk-",
        ] {
            assert_eq!(notification_body(same), same);
        }
        // Long bodies are masked whole, then cut to 240 characters.
        let long = format!("Bash: export DB_PASSWORD=hunter2hunter2 && {}", "y".repeat(400));
        let body = notification_body(&long);
        assert_eq!(body.chars().count(), 240);
        assert!(body.starts_with("Bash: export DB_PASSWORD=••• && yyy"), "{body}");
        // A body sent whole, however long, is read as far as it matters: a
        // private key that runs past that is masked all the same.
        let key =
            format!("-----BEGIN OPENSSH PRIVATE KEY-----\n{}\n-----END OPENSSH PRIVATE KEY-----", "Ab1".repeat(3000));
        assert_eq!(notification_body(&format!("Write: {key}")), "Write: •••");
    }

    #[test]
    fn the_chatgpt_web_guide_opens_in_the_interface_language() {
        let repo = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
        let tr = chatgpt_web_guide(true);
        let en = chatgpt_web_guide(false);
        assert!(tr.ends_with("/integrations/chatgpt-web/README.tr.md"), "{tr}");
        assert!(en.ends_with("/integrations/chatgpt-web"), "{en}");
        for url in [tr, en] {
            assert!(url.starts_with("https://github.com/tahap0l/nobi/"), "{url}");
        }
        // The pages they show are in the tree.
        assert!(repo.join("integrations/chatgpt-web/README.tr.md").is_file());
        assert!(repo.join("integrations/chatgpt-web/README.md").is_file());
    }

    #[test]
    fn the_guides_that_open_in_the_browser_are_in_the_tree() {
        let repo = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
        for url in [guide(true), guide(false), install_guide(true), install_guide(false)] {
            let file = url.strip_prefix(SOURCE).and_then(|rest| rest.strip_prefix("/blob/main/")).unwrap();
            assert!(repo.join(file).is_file(), "{url}");
        }
    }

    #[test]
    fn the_chatgpt_web_bridge_goes_by_nobis_name_everywhere() {
        let repo = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
        let read = |file: &str| std::fs::read_to_string(repo.join(file)).unwrap();
        // The extension, its two scripts and the uninstaller agree on the host name.
        for file in [
            "integrations/chatgpt-web/extension/worker.js",
            "integrations/chatgpt-web/register-windows.ps1",
            "integrations/chatgpt-web/unregister-windows.ps1",
            "src-tauri/nsis/hooks.nsh",
        ] {
            assert!(read(file).contains("io.github.tahap0l.nobi.chatgpt"), "{file}");
        }
        // The scripts stay plain ASCII and escape their letters.
        for file in ["integrations/chatgpt-web/register-windows.ps1", "integrations/chatgpt-web/unregister-windows.ps1"]
        {
            assert!(read(file).is_ascii(), "{file}");
        }
    }

    #[test]
    fn remove_hooks_cleans_what_it_can_and_exits_1_for_what_it_cannot() {
        let home = hooks::TempHome::new("cli");
        let claude = home.dir.join(".claude").join("settings.json");
        let codex = home.dir.join(".codex").join("hooks.json");
        std::fs::create_dir_all(claude.parent().unwrap()).unwrap();
        std::fs::create_dir_all(codex.parent().unwrap()).unwrap();
        // Claude Code's file cannot be read as JSON: it is left alone and reported.
        std::fs::write(&claude, b"{ broken").unwrap();
        let ours = "'/opt/nobi/bin/nobi-hook' codex Stop";
        std::fs::write(
            &codex,
            serde_json::to_vec_pretty(&serde_json::json!({
                "hooks": { "Stop": [{ "hooks": [
                    { "type": "command", "command": ours, "timeout": 10 },
                    { "type": "command", "command": "notify-send done" }
                ] }] }
            }))
            .unwrap(),
        )
        .unwrap();

        // Gemini CLI's hooks live with the rest of its settings: only ours go.
        let gemini = home.dir.join(".gemini").join("settings.json");
        std::fs::create_dir_all(gemini.parent().unwrap()).unwrap();
        let group = |command: &str| serde_json::json!([{ "matcher": "*", "hooks": [{ "type": "command", "command": command }] }]);
        std::fs::write(
            &gemini,
            serde_json::to_vec_pretty(&serde_json::json!({
                "general": { "vimMode": true },
                "hooks": {
                    "BeforeTool": group("'/opt/nobi/bin/nobi-hook' gemini BeforeTool"),
                    "AfterAgent": group("notify-send done")
                }
            }))
            .unwrap(),
        )
        .unwrap();

        // Qwen Code's too.
        let qwen = home.dir.join(".qwen").join("settings.json");
        std::fs::create_dir_all(qwen.parent().unwrap()).unwrap();
        std::fs::write(
            &qwen,
            serde_json::to_vec_pretty(&serde_json::json!({
                "model": { "name": "qwen3-coder" },
                "hooks": {
                    "PreToolUse": group("'/opt/nobi/bin/nobi-hook' qwen PreToolUse"),
                    "Stop": group("notify-send done")
                }
            }))
            .unwrap(),
        )
        .unwrap();

        // Copilot CLI's hook file and Amp's plugin are Nobi's alone and go whole;
        // Antigravity keeps the rest of its file; a plugin under Nobi's file
        // name that Nobi didn't write is somebody else's and stays.
        let relay = "'/opt/nobi/bin/nobi-hook'";
        let copilot = home.dir.join(".copilot").join("hooks").join("nobi.json");
        let antigravity = home.dir.join(".gemini").join("config").join("hooks.json");
        let amp = home.dir.join(".config").join("amp").join("plugins").join("nobi.ts");
        let opencode = home.dir.join(".config").join("opencode").join("plugins").join("nobi.js");
        for path in [&copilot, &antigravity, &amp, &opencode] {
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        }
        let copilot_file = serde_json::to_vec_pretty(&serde_json::json!({
            "version": 1,
            "hooks": { "Stop": [{ "type": "command", "bash": format!("{relay} copilot Stop"), "timeoutSec": 10 }] }
        }))
        .unwrap();
        std::fs::write(&copilot, &copilot_file).unwrap();
        let lint = serde_json::json!({ "Stop": [{ "type": "command", "command": "lint" }] });
        std::fs::write(
            &antigravity,
            serde_json::to_vec_pretty(&serde_json::json!({
                "lint": lint,
                "nobi": { "Stop": [{ "type": "command", "command": format!("{relay} antigravity Stop") }] }
            }))
            .unwrap(),
        )
        .unwrap();
        std::fs::write(&amp, b"// nobi-plugin amp\nexport default function () {}\n").unwrap();
        let foreign = b"// mine\nexport default {}\n";
        std::fs::write(&opencode, foreign).unwrap();

        let mut out = Vec::new();
        assert_eq!(remove_all_hooks(&mut out), 1, "a file that could not be cleaned must fail the run");
        let said = String::from_utf8(out).unwrap();
        for name in ["Copilot CLI", "Antigravity", "Amp", "OpenCode"] {
            assert!(said.contains(name), "{said}");
        }
        assert!(!copilot.exists() && !amp.exists(), "a file that is Nobi's alone is deleted");
        let kept = |path: &std::path::Path| {
            let name = format!("{}.bak-", path.file_name().unwrap().to_string_lossy());
            std::fs::read_dir(path.parent().unwrap())
                .unwrap()
                .flatten()
                .find(|entry| entry.file_name().to_string_lossy().starts_with(&name))
                .map(|entry| std::fs::read(entry.path()).unwrap())
        };
        assert_eq!(kept(&copilot), Some(copilot_file), "the deleted file is kept as a dated backup");
        let left: Value = serde_json::from_slice(&std::fs::read(&antigravity).unwrap()).unwrap();
        assert_eq!(left, serde_json::json!({ "lint": lint }));
        assert_eq!(std::fs::read(&opencode).unwrap(), foreign);
        assert!(said.contains("Claude Code") && said.contains("Codex") && said.contains("Cursor"), "{said}");
        assert!(said.contains("Gemini CLI") && said.contains("Qwen Code"), "{said}");
        let left: Value = serde_json::from_slice(&std::fs::read(&qwen).unwrap()).unwrap();
        assert_eq!(
            left,
            serde_json::json!({ "model": { "name": "qwen3-coder" }, "hooks": { "Stop": group("notify-send done") } })
        );
        let left: Value = serde_json::from_slice(&std::fs::read(&gemini).unwrap()).unwrap();
        assert_eq!(
            left,
            serde_json::json!({ "general": { "vimMode": true }, "hooks": { "AfterAgent": group("notify-send done") } })
        );
        assert_eq!(std::fs::read(&claude).unwrap(), b"{ broken");
        let left: Value = serde_json::from_slice(&std::fs::read(&codex).unwrap()).unwrap();
        assert_eq!(
            left["hooks"]["Stop"][0]["hooks"],
            serde_json::json!([{ "type": "command", "command": "notify-send done" }]),
            "only our command goes; the other one in the same group stays"
        );

        // Once every file can be read, the same run succeeds (nothing of ours left anywhere).
        std::fs::write(&claude, b"{}").unwrap();
        assert_eq!(remove_all_hooks(&mut Vec::new()), 0);
        assert_eq!(std::fs::read(&claude).unwrap(), b"{}", "nothing of ours there: not rewritten");
        drop(home);
    }

    #[test]
    fn only_an_absolute_existing_regular_file_is_opened() {
        let dir = std::env::temp_dir().join(format!("nobi-open-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("main.rs");
        std::fs::write(&file, "fn main() {}").unwrap();
        assert!(super::openable_file(&file.to_string_lossy()));
        assert!(!super::openable_file("main.rs"), "relative");
        assert!(!super::openable_file(&dir.to_string_lossy()), "a folder");
        assert!(!super::openable_file(&dir.join("missing.rs").to_string_lossy()));
        #[cfg(unix)]
        {
            let link = dir.join("link.rs");
            std::os::unix::fs::symlink(&file, &link).unwrap();
            assert!(!super::openable_file(&link.to_string_lossy()), "a link");
        }
        #[cfg(windows)]
        assert!(!super::openable_file(r"\\server\share\main.rs"), "a network path");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
