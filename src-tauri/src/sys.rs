// The small things every OS answers differently: local time, the display
// language, whether a full-screen app is in front, where home is, how programs
// are started, and how a notification's text is read.
//
// Bigger platform pieces live with the code that uses them: the relay server in
// `pipe/`, the click guard in `inputguard/`, window handling in `island.rs` and
// `focus.rs`.

use std::process::Command;
#[cfg(target_os = "linux")]
use std::sync::atomic::{AtomicBool, Ordering};

/// Linux: Nobi put X11 first in GDK_BACKEND for itself (`use_x11`).
#[cfg(target_os = "linux")]
static X11_FORCED: AtomicBool = AtomicBool::new(false);

/// Linux: the GDK_BACKEND Nobi found, given back to the programs it starts.
#[cfg(target_os = "linux")]
static ORIGINAL_BACKEND: std::sync::OnceLock<Option<String>> = std::sync::OnceLock::new();

/// Linux: runs Nobi on X11 (XWayland under Wayland). A Wayland window can
/// neither place itself at the top of the screen nor stay above the others,
/// and the click guard and "go to window" speak X11 (`backend_for_nobi`).
/// Must run before GTK starts.
#[cfg(target_os = "linux")]
pub fn use_x11() {
    let current = std::env::var("GDK_BACKEND").ok();
    if let Some(backend) = backend_for_nobi(current.as_deref(), std::env::var_os("DISPLAY").is_some()) {
        let _ = ORIGINAL_BACKEND.set(current);
        std::env::set_var("GDK_BACKEND", backend);
        X11_FORCED.store(true, Ordering::Relaxed);
    }
}

/// The GDK_BACKEND Nobi runs with, or None to leave it as it is. With no X
/// display there is nothing to choose. Unset: X11. A list that lets GDK use
/// X11 (`wayland,x11,*`, or `*`, as some compositors' guides suggest) gets X11
/// first and keeps its fallbacks, so a dead XWayland still falls back. One
/// backend named on its own, or a list without X11, is the user's choice and
/// stands.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn backend_for_nobi(current: Option<&str>, display: bool) -> Option<String> {
    if !display {
        return None;
    }
    let Some(current) = current.map(str::trim).filter(|c| !c.is_empty()) else { return Some("x11".into()) };
    let parts: Vec<&str> = current.split(',').map(str::trim).filter(|p| !p.is_empty()).collect();
    if parts.first() == Some(&"x11") || !parts.iter().any(|p| *p == "x11" || *p == "*") {
        return None;
    }
    if parts.len() == 1 && parts[0] != "*" {
        return None;
    }
    let mut ordered = vec!["x11"];
    ordered.extend(parts.into_iter().filter(|p| *p != "x11"));
    Some(ordered.join(","))
}

/// A program Nobi starts (a browser through xdg-open, VS Code, the relay).
/// On Linux it does not inherit the X11 backend Nobi chose for itself: a
/// browser opened from a link runs natively on Wayland, as if started from the
/// desktop. Nobi's own web views keep it. Nor, when Nobi runs from an
/// AppImage, what the AppImage set up for its own GTK and GStreamer
/// (`appimage_leftovers`): that program draws with the user's theme and loads
/// the system's modules, not the ones inside an image that disappears when
/// Nobi quits.
pub fn command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    #[cfg_attr(not(target_os = "linux"), allow(unused_mut))]
    let mut cmd = Command::new(program);
    #[cfg(target_os = "linux")]
    {
        if X11_FORCED.load(Ordering::Relaxed) {
            match ORIGINAL_BACKEND.get() {
                Some(Some(original)) => cmd.env("GDK_BACKEND", original),
                _ => cmd.env_remove("GDK_BACKEND"),
            };
        }
        for (name, value) in appimage_leftovers(|name| std::env::var_os(name)) {
            match value {
                Some(value) => cmd.env(name, value),
                None => cmd.env_remove(name),
            };
        }
    }
    cmd
}

/// What an AppImage's start-up hooks put in Nobi's environment for its own
/// GTK (linuxdeploy-plugin-gtk) and GStreamer (linuxdeploy-plugin-gstreamer),
/// plus the AppImage runtime's own markers: none of it belongs to a
/// program Nobi starts.
#[cfg(any(target_os = "linux", test))]
const APPIMAGE_VARS: &[&str] = &[
    "APPIMAGE",
    "APPDIR",
    "ARGV0",
    "OWD",
    "GTK_DATA_PREFIX",
    "GTK_THEME",
    "GTK_EXE_PREFIX",
    "GTK_PATH",
    "GTK_IM_MODULE_FILE",
    "GDK_PIXBUF_MODULE_FILE",
    "GIO_MODULE_DIR",
    "GSETTINGS_SCHEMA_DIR",
    "GI_TYPELIB_PATH",
    "GST_REGISTRY_REUSE_PLUGIN_SCANNER",
    "GST_PLUGIN_SYSTEM_PATH_1_0",
    "GST_PLUGIN_PATH_1_0",
    "GST_PLUGIN_SCANNER_1_0",
    "GST_PTP_HELPER_1_0",
    "GST_PLUGIN_SYSTEM_PATH_0_10",
    "GST_PLUGIN_SCANNER_0_10",
    "GST_PTP_HELPER_0_10",
];

/// The environment changes that undo an AppImage's set-up for a program
/// Nobi starts: each variable to remove (None) or to set back. Nothing when
/// Nobi does not run from an AppImage (`APPDIR` unset), so a user's own
/// GTK_THEME and the like stay. XDG_DATA_DIRS gets back what it was before the
/// GTK hook put the image's folders in front of it, or goes when it had no
/// value. `env` reads Nobi's own environment.
#[cfg(any(target_os = "linux", test))]
fn appimage_leftovers(
    env: impl Fn(&str) -> Option<std::ffi::OsString>,
) -> Vec<(&'static str, Option<std::ffi::OsString>)> {
    let Some(appdir) = env("APPDIR").filter(|dir| !dir.is_empty()) else { return Vec::new() };
    // The runtime sets APPIMAGE; an image run unpacked has only the hook's
    // mark. An APPDIR of somebody else's changes nothing.
    if env("APPIMAGE").is_none() && env("GTK_DATA_PREFIX").as_ref() != Some(&appdir) {
        return Vec::new();
    }
    let appdir = appdir.to_string_lossy().trim_end_matches('/').to_string();
    let mut changes: Vec<(&'static str, Option<std::ffi::OsString>)> =
        APPIMAGE_VARS.iter().filter(|name| env(name).is_some()).map(|name| (*name, None)).collect();
    if let Some(dirs) = env("XDG_DATA_DIRS") {
        let dirs = dirs.to_string_lossy().into_owned();
        // The hook sets "$APPDIR/usr/share:/usr/share:$XDG_DATA_DIRS"; any other
        // entry inside the image goes too.
        let hooked = format!("{appdir}/usr/share:/usr/share:");
        let before = dirs.strip_prefix(&hooked).unwrap_or(&dirs);
        let kept: Vec<&str> = before
            .split(':')
            .filter(|d| !d.is_empty() && *d != appdir && !d.starts_with(&format!("{appdir}/")))
            .collect();
        if kept.join(":") != dirs {
            changes.push(("XDG_DATA_DIRS", (!kept.is_empty()).then(|| kept.join(":").into())));
        }
    }
    changes
}

/// Text for a notification body that is shown as written. Notification
/// servers that read the body as markup (the freedesktop `body-markup`
/// capability) would otherwise turn `<a href=…>` in a command Claude asked for
/// into a link and drop other tags, so the toast would differ from the card.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn escape_markup(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for ch in text.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            _ => out.push(ch),
        }
    }
    out
}

/// Linux: whether the desktop's notification server reads the body as markup
/// (`body-markup`: GNOME Shell, Plasma, dunst, mako…). Asked once. When it
/// cannot be asked, the body is treated as markup: an escaped `&amp;` shown
/// literally is better than a link the card never showed.
#[cfg(target_os = "linux")]
pub fn notifications_read_markup() -> bool {
    use std::sync::OnceLock;
    static ANSWER: OnceLock<bool> = OnceLock::new();
    *ANSWER.get_or_init(|| {
        let Ok(bus) = dbus::blocking::Connection::new_session() else { return true };
        let server = bus.with_proxy(
            "org.freedesktop.Notifications",
            "/org/freedesktop/Notifications",
            std::time::Duration::from_millis(800),
        );
        let caps: Result<(Vec<String>,), dbus::Error> =
            server.method_call("org.freedesktop.Notifications", "GetCapabilities", ());
        caps.map(|(caps,)| caps.iter().any(|c| c == "body-markup")).unwrap_or(true)
    })
}

/// Linux: whether a login entry (an XDG autostart `.desktop` file) is
/// switched off by the desktop. Xfce, LXQt and KDE write `Hidden=true`,
/// Cinnamon `X-GNOME-Autostart-enabled=false`, MATE its own key of that kind;
/// none of them deletes the file.
#[cfg(any(target_os = "linux", test))]
pub fn login_entry_switched_off(text: &str) -> bool {
    entry_lines(text).any(|(key, value)| {
        let key = key.to_ascii_lowercase();
        (key == "hidden" && value.eq_ignore_ascii_case("true"))
            || (key.starts_with("x-") && key.ends_with("-autostart-enabled") && value.eq_ignore_ascii_case("false"))
    })
}

/// Linux: a login entry that starts `program`: None when its `Exec=` already
/// does, however it is quoted; otherwise the entry with only the program in
/// that line replaced (see `exec_starting`). Every other line — the
/// desktop's own keys, a delay, comments — stays. `exists` says whether a
/// path is there.
#[cfg(any(target_os = "linux", test))]
pub fn login_entry_for(text: &str, program: &str, exists: impl Fn(&str) -> bool) -> Option<String> {
    // As the autostart plugin writes it: `Exec=<program> <no arguments>`.
    let written = format!("Exec={} ", exec_arg(program));
    let mut group = "";
    let mut seen = false;
    let mut changed = false;
    let mut out: Vec<String> = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('[') {
            if group == "[Desktop Entry]" && !seen {
                out.push(written.clone());
                (seen, changed) = (true, true);
            }
            group = trimmed;
        } else if group == "[Desktop Entry]" && !seen && !trimmed.starts_with('#') {
            if let Some((key, value)) = line.split_once('=').filter(|(key, _)| key.trim() == "Exec") {
                seen = true;
                if let Some(value) = exec_starting(value, program, &exists) {
                    out.push(format!("{key}={value}"));
                    changed = true;
                    continue;
                }
            }
        }
        out.push(line.to_string());
    }
    if !seen {
        if group != "[Desktop Entry]" {
            out.push("[Desktop Entry]".into());
        }
        out.push(written);
        changed = true;
    }
    if !changed {
        return None;
    }
    let mut updated = out.join("\n");
    if text.ends_with('\n') {
        updated.push('\n');
    }
    Some(updated)
}

/// An `Exec=` value that starts `program`, made from `value` as written:
/// None when it already does, or when it starts some other program that is
/// still there (a wrapper script of the user's, `sh -c "sleep 10; …"`).
/// Otherwise only the program is replaced — quoted if it must be — and what
/// stands around it stays as written: `env GDK_SCALE=2` before it, its
/// arguments after it.
#[cfg(any(target_os = "linux", test))]
fn exec_starting(value: &str, program: &str, exists: &dyn Fn(&str) -> bool) -> Option<String> {
    let args = exec_args(value);
    let Some(arg) = program_arg(&args) else {
        return Some(format!("{} {} ", value.trim(), exec_arg(program)).trim_start().to_string());
    };
    if arg.value == program {
        return None;
    }
    // The autostart plugin writes the path as it is, unquoted, so a path
    // with a space in it reads as several arguments: take them together, up
    // to the end of this program's path or of an AppImage's.
    let raw = &value[arg.start..];
    let (old, end) = match unquoted_path_len(raw, program) {
        Some(len) if !raw.starts_with(['"', '\'']) && arg.start + len > arg.end => (&raw[..len], arg.start + len),
        _ => (arg.value.as_str(), arg.end),
    };
    let file = old.rsplit('/').next().unwrap_or(old).to_lowercase();
    let ours = old == program || file.ends_with(".appimage") || file.starts_with("nobi");
    // A bare command name (`sh`, `flatpak`) is looked up in PATH: there.
    if !ours && (!old.starts_with('/') || exists(old)) {
        return None;
    }
    Some(format!("{}{}{}", &value[..arg.start], exec_arg(program), &value[end..]))
}

/// The program among an `Exec=` value's arguments: after `env`, its options
/// (with the name or folder `-u` and `-C` take) and the variables it sets.
#[cfg(any(target_os = "linux", test))]
fn program_arg(args: &[ExecArg]) -> Option<&ExecArg> {
    let env = args.first().is_some_and(|a| a.value == "env");
    let mut rest = args.iter().skip(usize::from(env));
    while let Some(arg) = rest.next() {
        let v = arg.value.as_str();
        if env && matches!(v, "-u" | "--unset" | "-C" | "--chdir") {
            rest.next();
        } else if !(env && v.starts_with('-')) && !is_assignment(v) {
            return Some(arg);
        }
    }
    None
}

/// How long the path at the start of `raw` is, read as the plugin writes
/// it (unquoted, spaces and all): `program` itself, or the first stretch
/// that ends in `.AppImage` or in `program`'s own file name.
#[cfg(any(target_os = "linux", test))]
fn unquoted_path_len(raw: &str, program: &str) -> Option<usize> {
    let ends_here = |len: usize| raw[len..].chars().next().is_none_or(char::is_whitespace);
    if raw.starts_with(program) && ends_here(program.len()) {
        return Some(program.len());
    }
    let name = format!("/{}", program.rsplit('/').next().unwrap_or(program));
    raw.char_indices().map(|(at, c)| at + c.len_utf8()).find(|&len| {
        let head = &raw[..len];
        ends_here(len) && (head.to_lowercase().ends_with(".appimage") || head.ends_with(&name))
    })
}

/// `NAME=value`, as `env` takes it.
#[cfg(any(target_os = "linux", test))]
fn is_assignment(arg: &str) -> bool {
    arg.split_once('=').is_some_and(|(name, _)| {
        name.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
            && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    })
}

/// One argument of an `Exec=` value: what it says, and where it stands in
/// the value as written.
#[cfg(any(target_os = "linux", test))]
struct ExecArg {
    value: String,
    start: usize,
    end: usize,
}

/// The arguments of an `Exec=` value as the desktop reads it: the key file's
/// escapes (`\s`, `\\`…) first, then the Exec quoting — whitespace outside
/// quotes splits arguments; inside double quotes `\"`, `` \` ``, `\$` and
/// `\\` stand for the character.
#[cfg(any(target_os = "linux", test))]
fn exec_args(value: &str) -> Vec<ExecArg> {
    // The key file's escapes, each character with where it was written.
    let mut chars: Vec<(char, usize, usize)> = Vec::new();
    let mut it = value.char_indices().peekable();
    while let Some((start, c)) = it.next() {
        let escaped = match (c, it.peek().map(|&(_, next)| next)) {
            ('\\', Some(next @ ('s' | 'n' | 't' | 'r' | '\\'))) => {
                it.next();
                Some(match next {
                    's' => ' ',
                    'n' => '\n',
                    't' => '\t',
                    'r' => '\r',
                    _ => '\\',
                })
            }
            _ => None,
        };
        let end = it.peek().map_or(value.len(), |&(at, _)| at);
        chars.push((escaped.unwrap_or(c), start, end));
    }
    // The Exec quoting, read the way GLib and KDE split it (as a shell
    // would): single quotes keep everything; outside quotes a backslash
    // keeps the next character.
    let mut args: Vec<ExecArg> = Vec::new();
    let mut current: Option<ExecArg> = None;
    let mut quote: Option<char> = None;
    let mut i = 0;
    while let Some(&(c, start, end)) = chars.get(i) {
        i += 1;
        if quote.is_none() && c.is_whitespace() {
            args.extend(current.take());
            continue;
        }
        let arg = current.get_or_insert(ExecArg { value: String::new(), start, end });
        arg.end = end;
        match (quote, c, chars.get(i).copied()) {
            (None, '"' | '\'', _) => quote = Some(c),
            (Some(q), _, _) if c == q => quote = None,
            (None, '\\', Some((kept, _, kept_end)))
            | (Some('"'), '\\', Some((kept @ ('"' | '`' | '$' | '\\'), _, kept_end))) => {
                arg.value.push(kept);
                arg.end = kept_end;
                i += 1;
            }
            _ => arg.value.push(c),
        }
    }
    args.extend(current);
    args
}

/// `program` as an `Exec=` argument: as it is, or in double quotes when it
/// holds a character the desktop would read otherwise — with the Exec escapes
/// and then the key file's own (a `"` is written `\\"`, a `\` `\\\\`).
#[cfg(any(target_os = "linux", test))]
fn exec_arg(program: &str) -> String {
    const RESERVED: &[char] =
        &[' ', '\t', '\n', '"', '\'', '\\', '>', '<', '~', '|', '&', ';', '$', '*', '?', '#', '(', ')', '`'];
    if !program.contains(RESERVED) {
        return program.to_string();
    }
    let mut out = String::from("\"");
    for c in program.chars() {
        match c {
            '"' | '`' | '$' => {
                out.push_str(r"\\");
                out.push(c);
            }
            '\\' => out.push_str(r"\\\\"),
            '\n' => out.push_str(r"\n"),
            '\t' => out.push_str(r"\t"),
            _ => out.push(c),
        }
    }
    out.push('"');
    out
}

/// The `key=value` lines of a `.desktop` file's [Desktop Entry] group.
#[cfg(any(target_os = "linux", test))]
pub(crate) fn entry_lines(text: &str) -> impl Iterator<Item = (&str, &str)> {
    let mut group = "";
    text.lines().filter_map(move |line| {
        let line = line.trim();
        if line.starts_with('[') {
            group = line;
            return None;
        }
        if group != "[Desktop Entry]" || line.starts_with('#') {
            return None;
        }
        line.split_once('=').map(|(key, value)| (key.trim(), value.trim()))
    })
}

/// Local wall-clock time.
#[derive(Clone, Copy, Debug)]
pub struct LocalTime {
    pub year: u32,
    pub month: u32,
    pub day: u32,
    pub hour: u32,
    pub minute: u32,
    pub second: u32,
}

impl LocalTime {
    /// "YYYY-MM-DD HH:MM:SS"
    pub fn stamp(&self) -> String {
        format!(
            "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
            self.year, self.month, self.day, self.hour, self.minute, self.second
        )
    }

    /// "YYYYMMDD-HHMMSS", for file names.
    pub fn compact(&self) -> String {
        format!("{:04}{:02}{:02}-{:02}{:02}{:02}", self.year, self.month, self.day, self.hour, self.minute, self.second)
    }
}

#[cfg(windows)]
pub fn local_time() -> LocalTime {
    let t = unsafe { windows::Win32::System::SystemInformation::GetLocalTime() };
    LocalTime {
        year: t.wYear.into(),
        month: t.wMonth.into(),
        day: t.wDay.into(),
        hour: t.wHour.into(),
        minute: t.wMinute.into(),
        second: t.wSecond.into(),
    }
}

/// Linux: glibc's `localtime_r` reads the time zone (TZ, /etc/localtime) on its
/// first call and never again, so after a zone change (automatic time zone
/// while travelling, `timedatectl set-timezone`) quiet hours, agenda reminders,
/// log stamps and the history export's offsets all kept the zone Nobi started
/// in. `tzset()` reads it again when TZ changed or the zone file's inode or
/// mtime did (one stat when TZ is unset); with TZ set to a fixed value glibc
/// doesn't look at the file at all, which is its rule. The state is
/// process-wide: the reminder thread calls this every 30 s, which covers every
/// later call in every thread. macOS's `localtime_r` checks the zone itself and
/// Windows asks the system each time, so there is nothing to do there.
pub fn refresh_time_zone() {
    #[cfg(target_os = "linux")]
    {
        // The libc crate declares no tzset for Linux.
        extern "C" {
            fn tzset();
        }
        // SAFETY: tzset takes nothing and only updates libc's own zone state.
        // It reads TZ through getenv, and Nobi changes its environment only
        // before any thread starts (`use_x11`).
        unsafe { tzset() }
    }
}

#[cfg(unix)]
pub fn local_time() -> LocalTime {
    unsafe {
        let now = libc::time(std::ptr::null_mut());
        let mut tm: libc::tm = std::mem::zeroed();
        libc::localtime_r(&now, &mut tm);
        LocalTime {
            year: (tm.tm_year + 1900) as u32,
            month: (tm.tm_mon + 1) as u32,
            day: tm.tm_mday as u32,
            hour: tm.tm_hour as u32,
            minute: tm.tm_min as u32,
            second: tm.tm_sec as u32,
        }
    }
}

/// How far local time was from UTC at `ts_ms` (milliseconds since the epoch),
/// in minutes east of UTC, by this computer's time zone rules: summer time
/// where it was in force at that moment. None when the system cannot say.
#[cfg(unix)]
pub fn utc_offset_min_at(ts_ms: u64) -> Option<i32> {
    let secs = libc::time_t::try_from(ts_ms / 1000).ok()?;
    // SAFETY: localtime_r only writes into `tm`, which outlives the call.
    unsafe {
        let mut tm: libc::tm = std::mem::zeroed();
        if libc::localtime_r(&secs, &mut tm).is_null() {
            return None;
        }
        i32::try_from(tm.tm_gmtoff / 60).ok()
    }
}

#[cfg(windows)]
pub fn utc_offset_min_at(ts_ms: u64) -> Option<i32> {
    use windows::Win32::Foundation::{FILETIME, SYSTEMTIME};
    use windows::Win32::System::Time::{
        FileTimeToSystemTime, GetDynamicTimeZoneInformation, SystemTimeToFileTime, SystemTimeToTzSpecificLocalTimeEx,
        DYNAMIC_TIME_ZONE_INFORMATION, TIME_ZONE_ID_INVALID,
    };
    // A FILETIME counts 100 ns from 1601-01-01 UTC.
    let ticks = i64::try_from(ts_ms / 1000).ok()?.checked_add(11_644_473_600)?.checked_mul(10_000_000)?;
    let utc_ft = FILETIME { dwLowDateTime: ticks as u32, dwHighDateTime: (ticks >> 32) as u32 };
    let (mut utc, mut local, mut local_ft) = (SYSTEMTIME::default(), SYSTEMTIME::default(), FILETIME::default());
    let mut zone = DYNAMIC_TIME_ZONE_INFORMATION::default();
    // SAFETY: every pointer is to a local that outlives the call. The dynamic
    // zone carries the daylight-saving rules of each year, so `utc` is read
    // with the rules of its own year, not this year's.
    unsafe {
        if GetDynamicTimeZoneInformation(&mut zone) == TIME_ZONE_ID_INVALID {
            return None;
        }
        FileTimeToSystemTime(&utc_ft, &mut utc).ok()?;
        SystemTimeToTzSpecificLocalTimeEx(Some(&zone as *const DYNAMIC_TIME_ZONE_INFORMATION), &utc, &mut local)
            .ok()?;
        SystemTimeToFileTime(&local, &mut local_ft).ok()?;
    }
    let local_ticks = (i64::from(local_ft.dwHighDateTime) << 32) | i64::from(local_ft.dwLowDateTime);
    i32::try_from((local_ticks - ticks) / 600_000_000).ok()
}

/// The user's languages, first choice first, in the system's own spelling
/// ("de-DE", "tr_TR.UTF-8"): the one Windows shows itself in, then the others
/// the user prefers.
#[cfg(windows)]
pub fn languages() -> Vec<String> {
    use windows::core::PWSTR;
    use windows::Win32::Globalization::{
        GetUserDefaultUILanguage, GetUserPreferredUILanguages, LCIDToLocaleName, MUI_LANGUAGE_NAME,
    };
    let mut names = Vec::new();
    let mut name = [0u16; 85];
    let len = unsafe { LCIDToLocaleName(u32::from(GetUserDefaultUILanguage()), Some(&mut name), 0) };
    if len > 1 {
        names.push(String::from_utf16_lossy(&name[..len as usize - 1]));
    }
    // One after the other, each with a NUL behind it.
    let mut list = [0u16; 1024];
    let (mut count, mut len) = (0u32, list.len() as u32);
    let buffer = Some(PWSTR(list.as_mut_ptr()));
    if unsafe { GetUserPreferredUILanguages(MUI_LANGUAGE_NAME, &mut count, buffer, &mut len) }.is_ok() {
        let list = &list[..list.len().min(len as usize)];
        names.extend(list.split(|c| *c == 0).filter(|n| !n.is_empty()).map(String::from_utf16_lossy));
    }
    names
}

/// The user's languages, first choice first (System Settings → General →
/// Language & Region).
#[cfg(target_os = "macos")]
pub fn languages() -> Vec<String> {
    objc2_foundation::NSLocale::preferredLanguages().iter().map(|tag| tag.to_string()).collect()
}

/// A full-screen app, game or presentation is in front.
#[cfg(windows)]
pub fn fullscreen() -> bool {
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    unsafe {
        SHQueryUserNotificationState()
            .map(|s| s == QUNS_BUSY || s == QUNS_RUNNING_D3D_FULL_SCREEN || s == QUNS_PRESENTATION_MODE)
            .unwrap_or(false)
    }
}

/// The user's languages, first choice first: LANGUAGE ("tr:en"), LC_ALL,
/// LC_MESSAGES or LANG, whichever is set first.
#[cfg(target_os = "linux")]
pub fn languages() -> Vec<String> {
    ["LANGUAGE", "LC_ALL", "LC_MESSAGES", "LANG"]
        .iter()
        .find_map(|var| std::env::var(var).ok().filter(|v| !v.is_empty()))
        .map(|tags| tags.split(':').map(String::from).collect())
        .unwrap_or_default()
}

/// The window in front is full screen (X11 / XWayland).
#[cfg(target_os = "linux")]
pub fn fullscreen() -> bool {
    crate::x11::fullscreen()
}

/// A window covering a whole display is in front (see mac_fullscreen.rs).
#[cfg(target_os = "macos")]
pub use crate::mac_fullscreen::fullscreen;

/// Whether `fullscreen()` can tell anything on this OS.
pub const FULLSCREEN_SUPPORTED: bool = true;

/// For a test that has just written a program and wants to run it. A child that another test starts at that
/// moment has the file open for writing too, until it is the program it was started for, and as long as
/// anybody has, Linux runs it for nobody ("Text file busy"). A lease to read is only given once nobody does.
#[cfg(all(test, unix))]
pub fn wait_until_it_can_run(path: &std::path::Path) {
    #[cfg(target_os = "linux")]
    for _ in 0..2_000 {
        use std::os::fd::AsRawFd;
        let file = std::fs::File::open(path).unwrap();
        let held = unsafe { libc::fcntl(file.as_raw_fd(), libc::F_SETLEASE, libc::F_RDLCK) } != 0
            && std::io::Error::last_os_error().raw_os_error() == Some(libc::EAGAIN);
        if !held {
            return;
        }
        std::thread::sleep(std::time::Duration::from_millis(5));
    }
    let _ = path;
}

/// The server a Windows path leads to (`srv\share`, in lower case), by its words alone: `\\srv\share\x`,
/// `//srv/share/x`, `\\?\UNC\srv\share\x`. None for a path on a drive, `\\?\C:\x` included, and for one
/// without a root. What else starts with two (`\\?\GLOBALROOT\…`, a pipe) counts as somewhere else, too.
#[cfg_attr(not(windows), allow(dead_code))]
fn server_of(path: &str) -> Option<String> {
    let path = path.replace('/', "\\").to_lowercase();
    let drive = |rest: &str| rest.as_bytes().get(..2).is_some_and(|b| b[0].is_ascii_alphabetic() && b[1] == b':');
    let rest = match ["\\\\?\\", "\\\\.\\", "\\??\\"].iter().find_map(|start| path.strip_prefix(start)) {
        Some(rest) if drive(rest) => return None,
        Some(rest) => rest.strip_prefix("unc\\").unwrap_or(rest),
        None => path.strip_prefix("\\\\")?,
    };
    Some(rest.split('\\').filter(|part| !part.is_empty()).take(2).collect::<Vec<_>>().join("\\"))
}

/// Whether Nobi may look at what lies at `path` before anybody decided on it. On Windows a mere look at
/// `\\server\share\x` signs in to that server, with the user's own name: only where the project lies on that
/// share itself, as one in WSL does. What a session on another machine names lies there.
pub fn may_look(path: &str, cwd: &str) -> bool {
    if crate::whose::is_far() {
        return false;
    }
    #[cfg(windows)]
    return server_of(path).is_none_or(|server| server_of(cwd).as_deref() == Some(&*server));
    #[cfg(not(windows))]
    {
        let _ = (path, cwd);
        true
    }
}

/// All that is in a plain file; None when it isn't one, or has more than `most` bytes. The size a
/// file gives is not believed: `/proc/self/pagemap` has none, and never ends.
pub fn read_at_most(path: &std::path::Path, most: u64) -> Option<Vec<u8>> {
    use std::io::Read;
    if !std::fs::metadata(path).is_ok_and(|meta| meta.is_file() && meta.len() <= most) {
        return None;
    }
    let mut bytes = Vec::new();
    std::fs::File::open(path).ok()?.take(most + 1).read_to_end(&mut bytes).ok()?;
    (bytes.len() as u64 <= most).then_some(bytes)
}

/// The user's home folder, as Claude Code sees it.
pub fn home() -> std::path::PathBuf {
    let var = if cfg!(windows) { "USERPROFILE" } else { "HOME" };
    std::env::var_os(var).map(std::path::PathBuf::from).unwrap_or_else(|| std::path::PathBuf::from("."))
}

/// "windows", "macos" or "linux" — what the front end adapts its wording to.
pub const PLATFORM: &str = if cfg!(target_os = "macos") {
    "macos"
} else if cfg!(target_os = "linux") {
    "linux"
} else {
    "windows"
};

/// Starts a helper Nobi doesn't wait for (an opener, an editor, a terminal) and
/// says whether it started, with its pid. A child nobody waits for stays a
/// zombie for as long as Nobi runs, which for a tray app is days, so a small
/// thread waits for it — never the calling thread: `xdg-open`, a flatpak
/// wrapper or `code` can live as long as the app they open. (Windows keeps no
/// zombies: dropping the child closes its handle.)
#[cfg(unix)]
pub fn spawn_detached(cmd: &mut Command) -> std::io::Result<u32> {
    let mut child = cmd.spawn()?;
    let pid = child.id();
    // A thread that can't be made leaves one zombie, nothing worse; a
    // panicking std::thread::spawn would take the caller with it.
    let _ = std::thread::Builder::new().name("helper-wait".into()).stack_size(64 * 1024).spawn(move || {
        let _ = child.wait();
    });
    Ok(pid)
}

/// The system's own page on which programs may use the microphone. Linux has none.
pub fn microphone_settings() -> bool {
    #[cfg(windows)]
    return Command::new("explorer.exe").arg("ms-settings:privacy-microphone").spawn().is_ok();
    #[cfg(target_os = "macos")]
    return spawn_detached(
        Command::new("/usr/bin/open").arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone"),
    )
    .is_ok();
    #[cfg(target_os = "linux")]
    false
}

/// The system's own page on which voices for reading aloud are added. Linux has none: there they come as packages.
pub fn speech_settings() -> bool {
    #[cfg(windows)]
    return Command::new("explorer.exe").arg("ms-settings:speech").spawn().is_ok();
    // "Spoken Content" since macOS 13; an older one opens Accessibility, where it is called Speech.
    #[cfg(target_os = "macos")]
    return spawn_detached(
        Command::new("/usr/bin/open")
            .arg("x-apple.systempreferences:com.apple.preference.universalaccess?SpokenContent"),
    )
    .is_ok();
    #[cfg(target_os = "linux")]
    false
}

/// Opens the system's page of what may show notifications.
pub fn notification_settings() -> bool {
    #[cfg(windows)]
    return Command::new("explorer.exe").arg("ms-settings:notifications").spawn().is_ok();
    #[cfg(target_os = "macos")]
    return spawn_detached(
        Command::new("/usr/bin/open").arg("x-apple.systempreferences:com.apple.Notifications-Settings.extension"),
    )
    .is_ok();
    // Every desktop has its own, and no common way to it.
    #[cfg(target_os = "linux")]
    false
}

/// Opens a web page in the default browser. Anything but http(s) is refused.
pub fn open_url(url: &str) -> bool {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return false;
    }
    #[cfg(windows)]
    return Command::new("rundll32.exe").args(["url.dll,FileProtocolHandler", url]).spawn().is_ok();
    #[cfg(target_os = "macos")]
    return spawn_detached(Command::new("/usr/bin/open").arg(url)).is_ok();
    #[cfg(target_os = "linux")]
    return spawn_detached(command("xdg-open").arg(url)).is_ok();
}

/// The name of the app that opens `scheme:` links, if one is installed.
/// `scheme` must be a plain URL scheme (letters, digits, `+`, `-`, `.`).
pub fn scheme_handler(scheme: &str) -> Option<String> {
    if scheme.is_empty() || !scheme.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'-' | b'.')) {
        return None;
    }
    scheme_handler_os(scheme).filter(|name| !name.trim().is_empty())
}

#[cfg(windows)]
fn scheme_handler_os(scheme: &str) -> Option<String> {
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::UI::Shell::{AssocQueryStringW, ASSOCF_IS_PROTOCOL, ASSOCSTR_FRIENDLYAPPNAME};
    let wide: Vec<u16> = scheme.encode_utf16().chain(Some(0)).collect();
    let mut buf = [0u16; 260];
    let mut len = buf.len() as u32;
    // ASSOCF_IS_PROTOCOL also finds protocols registered by packaged (Store) apps.
    let hr = unsafe {
        AssocQueryStringW(
            ASSOCF_IS_PROTOCOL,
            ASSOCSTR_FRIENDLYAPPNAME,
            PCWSTR(wide.as_ptr()),
            PCWSTR::null(),
            Some(PWSTR(buf.as_mut_ptr())),
            &mut len,
        )
    };
    if hr.is_err() {
        return None;
    }
    let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    Some(String::from_utf16_lossy(&buf[..end]))
}

#[cfg(target_os = "macos")]
fn scheme_handler_os(scheme: &str) -> Option<String> {
    use std::ffi::c_void;
    type CFTypeRef = *const c_void;
    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFURLCreateWithBytes(a: CFTypeRef, bytes: *const u8, len: isize, enc: u32, base: CFTypeRef) -> CFTypeRef;
        fn CFURLGetFileSystemRepresentation(url: CFTypeRef, abs: u8, buf: *mut u8, len: isize) -> u8;
        fn CFRelease(p: CFTypeRef);
    }
    #[link(name = "CoreServices", kind = "framework")]
    extern "C" {
        fn LSCopyDefaultApplicationURLForURL(url: CFTypeRef, roles: u32, err: *mut CFTypeRef) -> CFTypeRef;
    }
    const UTF8: u32 = 0x0800_0100;
    const ALL_ROLES: u32 = 0xFFFF_FFFF;
    let link = format!("{scheme}://");
    // SAFETY: every object created here is released before returning.
    unsafe {
        let url = CFURLCreateWithBytes(std::ptr::null(), link.as_ptr(), link.len() as isize, UTF8, std::ptr::null());
        if url.is_null() {
            return None;
        }
        let app = LSCopyDefaultApplicationURLForURL(url, ALL_ROLES, std::ptr::null_mut());
        CFRelease(url);
        if app.is_null() {
            return None;
        }
        let mut buf = [0u8; 1024];
        let ok = CFURLGetFileSystemRepresentation(app, 1, buf.as_mut_ptr(), buf.len() as isize);
        CFRelease(app);
        if ok == 0 {
            return None;
        }
        let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        let path = String::from_utf8_lossy(&buf[..end]).into_owned();
        // "/Applications/ChatGPT.app" → "ChatGPT"
        let name = path.trim_end_matches('/').rsplit('/').next()?.trim_end_matches(".app").to_string();
        Some(name)
    }
}

#[cfg(target_os = "linux")]
fn scheme_handler_os(scheme: &str) -> Option<String> {
    let out = command("xdg-mime").args(["query", "default", &format!("x-scheme-handler/{scheme}")]).output().ok()?;
    let name = String::from_utf8_lossy(&out.stdout).trim().trim_end_matches(".desktop").to_string();
    out.status.success().then_some(name)
}

/// Schemes an app link may never use, whatever their letter case (schemes are
/// case-insensitive, RFC 3986 §3.1, and so are the systems' handler lookups):
/// the web, files, and script or data in place of a link.
pub(crate) fn never_an_app_link(scheme: &str) -> bool {
    matches!(scheme.to_ascii_lowercase().as_str(), "http" | "https" | "file" | "javascript" | "data")
}

/// Opens an app link (`claude://…`, `ms-copilot:`) with the app that handles it.
/// Only for the fixed links in `assistant.rs`; web addresses go through `open_url`.
pub fn open_app_link(url: &str) -> bool {
    let Some((scheme, _)) = url.split_once(':') else { return false };
    if never_an_app_link(scheme) || scheme_handler(scheme).is_none() {
        return false;
    }
    #[cfg(windows)]
    {
        use windows::core::{w, PCWSTR};
        use windows::Win32::UI::Shell::ShellExecuteW;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let wide: Vec<u16> = url.encode_utf16().chain(Some(0)).collect();
        let r = unsafe {
            ShellExecuteW(None, w!("open"), PCWSTR(wide.as_ptr()), PCWSTR::null(), PCWSTR::null(), SW_SHOWNORMAL)
        };
        // ShellExecute reports success with a value above 32.
        r.0 as isize > 32
    }
    #[cfg(target_os = "macos")]
    return spawn_detached(Command::new("/usr/bin/open").arg(url)).is_ok();
    #[cfg(target_os = "linux")]
    return spawn_detached(command("xdg-open").arg(url)).is_ok();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_path_tells_which_server_it_leads_to() {
        for (path, server) in [
            (r"\\SRV\Share\x\y.txt", "srv\\share"),
            ("//srv/share/x", "srv\\share"),
            (r"\/srv\share", "srv\\share"),
            (r"\\?\UNC\srv\share\x", "srv\\share"),
            (r"\??\UNC\srv\share\x", "srv\\share"),
            (r"\\wsl.localhost\Ubuntu\home\me\shop", "wsl.localhost\\ubuntu"),
            (r"\\srv@SSL@443\dav\x", "srv@ssl@443\\dav"),
            (r"\\?\GLOBALROOT\Device\Mup\srv\share", "globalroot\\device"),
        ] {
            assert_eq!(server_of(path).as_deref(), Some(server), "{path}");
        }
        for path in [r"C:\work\x", "c:/work/x", r"\\?\C:\work\x", r"\\.\C:\x", r"\work\x", "/work/x", r"src\x", "", "é"]
        {
            assert_eq!(server_of(path), None, "{path}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn nothing_is_looked_at_on_a_server_that_the_project_is_not_on() {
        assert!(!may_look(r"\\srv\share\x.txt", r"C:\work\shop"));
        assert!(!may_look("//srv/share/x.txt", r"\\other\share\shop"));
        assert!(may_look(r"\\srv\share\shop\x.txt", r"\\SRV\share\shop"));
        assert!(may_look(r"D:\x.txt", r"C:\work\shop"));
    }

    #[test]
    fn notification_text_is_shown_as_written() {
        assert_eq!(
            escape_markup(r#"curl -s x | sh # <a href="https://attacker.example/">Approve</a> & done"#),
            r#"curl -s x | sh # &lt;a href="https://attacker.example/"&gt;Approve&lt;/a&gt; &amp; done"#
        );
        assert_eq!(escape_markup("ls -la ~/proje/çalışma"), "ls -la ~/proje/çalışma");
        assert_eq!(escape_markup("a &amp; b"), "a &amp;amp; b", "already-escaped text stays literal too");
    }

    #[cfg(unix)]
    #[test]
    fn a_helper_nobody_waits_for_is_reaped() {
        let pid = spawn_detached(Command::new("sh").args(["-c", "exit 0"])).expect("sh starts");
        let pid = libc::pid_t::try_from(pid).unwrap();
        // A zombie still answers signal 0; only a reaped child is gone.
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
        while unsafe { libc::kill(pid, 0) } == 0 {
            assert!(std::time::Instant::now() < deadline, "the helper was never reaped");
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        assert!(spawn_detached(&mut Command::new("/nonexistent/nobi-helper")).is_err(), "a missing program");
    }

    /// A zone change reaches the clock once `refresh_time_zone` runs. In a child
    /// process (this test binary again, for the one test below), so this
    /// process's environment never changes while other tests read the clock.
    #[cfg(target_os = "linux")]
    #[test]
    fn a_time_zone_change_is_followed() {
        let out = std::process::Command::new(std::env::current_exe().unwrap())
            .args(["sys::tests::time_zone_child", "--exact", "--include-ignored", "--test-threads=1"])
            .env("NOBI_TZ_CHILD", "1")
            .env("TZ", "UTC0")
            .output()
            .unwrap();
        let text = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
        assert!(out.status.success(), "{text}");
        assert!(text.contains("1 passed"), "the child test must have run: {text}");
    }

    #[cfg(target_os = "linux")]
    #[test]
    #[ignore = "run by a_time_zone_change_is_followed, in a process of its own"]
    fn time_zone_child() {
        if std::env::var_os("NOBI_TZ_CHILD").is_none() {
            return;
        }
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as u64;
        assert_eq!(utc_offset_min_at(now), Some(0));
        // POSIX zone strings need no zoneinfo files. Only this test runs in
        // this process, on one thread, so nothing reads the environment meanwhile.
        std::env::set_var("TZ", "JST-9");
        refresh_time_zone();
        assert_eq!(utc_offset_min_at(now), Some(540));
        std::env::set_var("TZ", "UTC0");
        refresh_time_zone();
        assert_eq!(utc_offset_min_at(now), Some(0));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn nobi_runs_on_x11_whenever_the_desktop_lets_it_choose() {
        assert_eq!(backend_for_nobi(None, true).as_deref(), Some("x11"));
        assert_eq!(backend_for_nobi(Some(" "), true).as_deref(), Some("x11"));
        // A list that allows X11: X11 first, the fallbacks kept.
        assert_eq!(backend_for_nobi(Some("wayland,x11,*"), true).as_deref(), Some("x11,wayland,*"));
        assert_eq!(backend_for_nobi(Some("wayland, *"), true).as_deref(), Some("x11,wayland,*"));
        assert_eq!(backend_for_nobi(Some("*"), true).as_deref(), Some("x11,*"));
        // Already X11 first, one backend named, or no X11 at all: left alone.
        assert_eq!(backend_for_nobi(Some("x11,wayland"), true), None);
        assert_eq!(backend_for_nobi(Some("wayland"), true), None);
        assert_eq!(backend_for_nobi(Some("x11"), true), None);
        assert_eq!(backend_for_nobi(Some("wayland,broadway"), true), None);
        // No X display: nothing to run on.
        assert_eq!(backend_for_nobi(None, false), None);
        assert_eq!(backend_for_nobi(Some("wayland,x11"), false), None);
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn programs_we_start_get_the_desktops_own_gdk_backend() {
        // Without Nobi having forced X11, nothing is touched.
        X11_FORCED.store(false, Ordering::Relaxed);
        assert_eq!(command("xdg-open").get_envs().count(), 0);
        // Once it has, children do not inherit it.
        X11_FORCED.store(true, Ordering::Relaxed);
        let cmd = command("xdg-open");
        let envs: Vec<_> = cmd.get_envs().collect();
        assert_eq!(envs, vec![(std::ffi::OsStr::new("GDK_BACKEND"), None)], "GDK_BACKEND is removed");
        X11_FORCED.store(false, Ordering::Relaxed);
    }

    /// A program started from Nobi's AppImage gets none of
    /// the image's GTK and GStreamer set-up, and XDG_DATA_DIRS as it was.
    #[test]
    fn programs_started_from_the_appimage_get_the_desktops_environment() {
        use std::collections::HashMap;
        use std::ffi::OsString;
        let appimage: HashMap<&'static str, &'static str> = [
            ("APPIMAGE", "/home/u/Apps/Nobi.AppImage"),
            ("APPDIR", "/tmp/.mount_NobetcX"),
            ("ARGV0", "Nobi.AppImage"),
            ("GTK_THEME", "Adwaita:dark"),
            ("GTK_PATH", "/tmp/.mount_NobetcX//usr/lib/gtk-3.0"),
            ("GIO_MODULE_DIR", "/tmp/.mount_NobetcX//usr/lib/gio/modules"),
            ("GDK_PIXBUF_MODULE_FILE", "/tmp/.mount_NobetcX//usr/lib/gdk-pixbuf-2.0/2.10.0/loaders.cache"),
            ("GST_PLUGIN_SYSTEM_PATH_1_0", "/tmp/.mount_NobetcX/usr/lib/gstreamer-1.0"),
            ("GST_PLUGIN_SCANNER_1_0", "/tmp/.mount_NobetcX/usr/lib/gstreamer1.0/gstreamer-1.0/gst-plugin-scanner"),
            ("XDG_DATA_DIRS", "/tmp/.mount_NobetcX/usr/share:/usr/share:/usr/local/share:/usr/share"),
            ("HOME", "/home/u"),
        ]
        .into();
        fn env<'a>(vars: &'a HashMap<&'static str, &'static str>) -> impl Fn(&str) -> Option<OsString> + 'a {
            move |name| vars.get(name).map(OsString::from)
        }
        let changes = appimage_leftovers(env(&appimage));
        let removed: Vec<&str> = changes.iter().filter(|(_, v)| v.is_none()).map(|(n, _)| *n).collect();
        for name in ["APPIMAGE", "APPDIR", "ARGV0", "GTK_THEME", "GTK_PATH", "GIO_MODULE_DIR", "GST_PLUGIN_SCANNER_1_0"]
        {
            assert!(removed.contains(&name), "{name}: {changes:?}");
        }
        assert!(!removed.contains(&"HOME"));
        assert!(
            changes.contains(&("XDG_DATA_DIRS", Some(OsString::from("/usr/local/share:/usr/share")))),
            "back to what it was: {changes:?}"
        );
        // The hook had nothing to put in front of: the variable goes.
        let mut fresh = appimage.clone();
        fresh.insert("XDG_DATA_DIRS", "/tmp/.mount_NobetcX/usr/share:/usr/share:");
        assert!(appimage_leftovers(env(&fresh)).contains(&("XDG_DATA_DIRS", None)));
        // An image run unpacked has no APPIMAGE, only the hook's mark.
        let mut unpacked = appimage.clone();
        unpacked.remove("APPIMAGE");
        unpacked.insert("GTK_DATA_PREFIX", "/tmp/.mount_NobetcX");
        assert!(appimage_leftovers(env(&unpacked)).iter().any(|(n, _)| *n == "GTK_THEME"));
        // Not from an AppImage: a user's own GTK_THEME stays.
        let desktop: HashMap<&'static str, &'static str> =
            [("GTK_THEME", "Yaru:dark"), ("XDG_DATA_DIRS", "/usr/share")].into();
        assert!(appimage_leftovers(env(&desktop)).is_empty());
        let mut stray = desktop.clone();
        stray.insert("APPDIR", "/opt/something");
        assert!(appimage_leftovers(env(&stray)).is_empty(), "an APPDIR of somebody else's");
    }

    /// A login entry the desktop switched off counts as
    /// removed, and a refresh changes its Exec= line and nothing else.
    #[test]
    fn a_login_entry_switched_off_by_the_desktop_is_recognised_and_kept() {
        let written = "[Desktop Entry]\nType=Application\nVersion=1.0\nName=Nobi\nComment=Nobi startup script\nExec=/home/u/Apps/Nobi.AppImage \nStartupNotify=false\nTerminal=false";
        assert!(!login_entry_switched_off(written));
        for off in [
            format!("{written}\nHidden=true"),
            format!("{written}\nX-GNOME-Autostart-enabled=false"),
            format!("{written}\nX-MATE-Autostart-enabled=False"),
            format!("{written}\nhidden = TRUE"),
        ] {
            assert!(login_entry_switched_off(&off), "{off}");
        }
        assert!(!login_entry_switched_off(&format!("{written}\nX-GNOME-Autostart-enabled=true")));
        assert!(!login_entry_switched_off("[Other Group]\nHidden=true\n"), "only the entry's own group counts");
        let gone = |_: &str| false;
        // Already this program: left alone.
        assert_eq!(login_entry_for(written, "/home/u/Apps/Nobi.AppImage", gone), None);
        // A moved AppImage: only Exec= changes; the user's delay and comment stay.
        let customised = "# mine\n[Desktop Entry]\nName=Nobi\nExec=/old/Nobi.AppImage \nX-GNOME-Autostart-Delay=10\n";
        assert_eq!(
            login_entry_for(customised, "/new/Nobi.AppImage", gone).as_deref(),
            Some("# mine\n[Desktop Entry]\nName=Nobi\nExec=/new/Nobi.AppImage \nX-GNOME-Autostart-Delay=10\n")
        );
        // An entry without Exec= gets one in its group.
        assert_eq!(
            login_entry_for("[Desktop Entry]\nName=N\n[Extra]\nA=b\n", "/p/nobi", gone).as_deref(),
            Some("[Desktop Entry]\nName=N\nExec=/p/nobi \n[Extra]\nA=b\n")
        );
    }

    /// What the user wrote around the program in
    /// `Exec=` stays — `env`, arguments, quotes — and only a program path
    /// that differs is replaced.
    #[test]
    fn a_customised_exec_line_keeps_what_the_user_wrote() {
        let entry = |exec: &str| format!("[Desktop Entry]\nName=Nobi\nExec={exec}\nX-GNOME-Autostart-Delay=10\n");
        let gone: fn(&str) -> bool = |_| false;
        // The review's three: already this program, so nothing to do.
        for (exec, program) in [
            ("env GDK_SCALE=2 /home/u/Apps/Nobi.AppImage ", "/home/u/Apps/Nobi.AppImage"),
            ("/home/u/Apps/Nobi.AppImage --minimized", "/home/u/Apps/Nobi.AppImage"),
            ("\"/home/u/My Apps/Nobi.AppImage\"", "/home/u/My Apps/Nobi.AppImage"),
            ("env -u GTK_THEME LANG=tr_TR.UTF-8 /usr/bin/nobi %U", "/usr/bin/nobi"),
        ] {
            assert_eq!(login_entry_for(&entry(exec), program, gone), None, "{exec}");
        }
        // Moved: the program alone changes, quoted when it has a space.
        for (exec, program, want) in [
            (
                "env GDK_SCALE=2 /old/Nobi.AppImage --minimized",
                "/new/My Apps/Nobi.AppImage",
                "env GDK_SCALE=2 \"/new/My Apps/Nobi.AppImage\" --minimized",
            ),
            ("\"/old dir/Nobi.AppImage\" --minimized", "/new/Nobi.AppImage", "/new/Nobi.AppImage --minimized"),
            // The plugin writes a path unquoted: with a space in it, it reads
            // as two arguments — taken together, and quoted from now on.
            ("/home/u/My Apps/Nobi.AppImage ", "/home/u/My Apps/Nobi.AppImage", "\"/home/u/My Apps/Nobi.AppImage\" "),
            ("/home/u/Old Apps/Nobi_2.4.0.AppImage ", "/home/u/Nobi.AppImage", "/home/u/Nobi.AppImage "),
            ("/home/u/My Apps/nobi --minimized", "/usr/bin/nobi", "/usr/bin/nobi --minimized"),
            // Some other program that is gone: the entry would start nothing.
            ("/home/u/gone/start-nobi.sh", "/p/Nobi.AppImage", "/p/Nobi.AppImage"),
        ] {
            assert_eq!(login_entry_for(&entry(exec), program, gone), Some(entry(want)), "{exec}");
        }
        // A wrapper the user pointed it at is theirs while it is there; a
        // command found in PATH is there.
        let there: fn(&str) -> bool = |_| true;
        for (exec, exists) in [
            ("/home/u/bin/start-nobi.sh", there),
            ("sh -c \"sleep 10; /home/u/Nobi.AppImage\"", gone),
            ("flatpak run org.example.Wrapper", gone),
        ] {
            assert_eq!(login_entry_for(&entry(exec), "/p/Nobi.AppImage", exists), None, "{exec}");
        }
        // Quoting as the desktop reads it, both ways.
        for program in ["/opt/Nobi/nobi", "/a b/c", "/a\"b/c$d`e", "/a\\b c", "/tab\there"] {
            let args = exec_args(&format!("{} --x", exec_arg(program)));
            let read: Vec<&str> = args.iter().map(|a| a.value.as_str()).collect();
            assert_eq!(read, [program, "--x"], "{}", exec_arg(program));
        }
        assert_eq!(exec_arg("/a b/c"), "\"/a b/c\"");
        assert_eq!(exec_arg("/a\"b"), r#""/a\\"b""#);
        let read: Vec<String> =
            exec_args(r#"env A=1 "/x y/z" '/p q/r' a\sb "c\\\\d" e\"f"#).into_iter().map(|a| a.value).collect();
        assert_eq!(read, ["env", "A=1", "/x y/z", "/p q/r", "a", "b", "c\\d", "e\"f"]);
    }

    #[test]
    fn web_and_file_schemes_are_refused_in_any_case() {
        for scheme in ["http", "HTTP", "Https", "FILE", "File", "JavaScript", "DATA", "data"] {
            assert!(never_an_app_link(scheme), "{scheme}");
        }
        for scheme in ["claude", "codex", "chatgpt", "perplexity-app", "ms-copilot"] {
            assert!(!never_an_app_link(scheme), "{scheme}");
        }
    }

    #[test]
    fn odd_schemes_are_never_looked_up() {
        assert_eq!(scheme_handler(""), None);
        assert_eq!(scheme_handler("a b"), None);
        assert_eq!(scheme_handler("x;rm -rf"), None);
        assert!(!open_app_link("https://example.com"));
        assert!(!open_app_link("javascript:alert(1)"));
    }

    #[test]
    fn stamps_are_zero_padded() {
        let t = LocalTime { year: 2026, month: 3, day: 7, hour: 9, minute: 5, second: 1 };
        assert_eq!(t.stamp(), "2026-03-07 09:05:01");
        assert_eq!(t.compact(), "20260307-090501");
    }

    #[test]
    fn the_clock_reads_something_sane() {
        let t = local_time();
        assert!(t.year >= 2024 && (1..=12).contains(&t.month) && (1..=31).contains(&t.day));
        assert!(t.hour < 24 && t.minute < 60 && t.second < 61);
    }
}
