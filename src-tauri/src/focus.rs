// "Go to window": bring the terminal or editor a session runs in to the front.
//
// The relay sends its parent-process chain (Claude Code → shell → … → Windows
// Terminal / VS Code / Terminal.app / iTerm2). On Windows the first process in
// that chain that owns a normal top-level window is raised; on macOS, the first
// one that lives inside an app bundle is activated.

//
// The same chain tells whether the user is looking at that window right now
// (`in_front`): what they have just read there nobody needs to be told.

#[cfg(target_os = "macos")]
pub use mac::{focus_chain, in_front};
#[cfg(windows)]
pub use win::{close_windows, focus_chain, in_front, raise, window_owners};

/// The program a process runs, when it may be known: which terminal this is.
pub fn program_of(pid: u32) -> Option<std::path::PathBuf> {
    #[cfg(target_os = "linux")]
    return std::fs::read_link(format!("/proc/{pid}/exe")).ok().map(without_deleted);
    #[cfg(target_os = "macos")]
    return mac::pid_path(pid).map(Into::into);
    #[cfg(windows)]
    return win::pid_path(pid).map(Into::into);
}

/// A program that was updated while it runs is `/usr/bin/gnome-shell (deleted)` to Linux: its old file is gone. It is the
/// same program to everyone else.
#[cfg(target_os = "linux")]
fn without_deleted(file: std::path::PathBuf) -> std::path::PathBuf {
    use std::os::unix::ffi::{OsStrExt, OsStringExt};
    match file.as_os_str().as_bytes().strip_suffix(b" (deleted)") {
        Some(name) => std::ffi::OsString::from_vec(name.to_vec()).into(),
        None => file,
    }
}

/// Linux: the window manager raises the first window owned by the chain.
#[cfg(target_os = "linux")]
pub fn focus_chain(pids: &[u32]) -> bool {
    crate::x11::activate_pid(pids)
}

/// Raises one window, by the number `desk.rs` has for it.
#[cfg(target_os = "linux")]
pub fn raise(on: u64) -> bool {
    crate::x11::activate_window(on)
}

/// A Mac brings up a program with all its windows, and one of them alone only for whoever may control the computer.
#[cfg(target_os = "macos")]
pub fn raise(_on: u64) -> bool {
    false
}

/// Whether the window in front is the one the session runs in. Its program's, that is: which
/// of its tabs is up nobody says. Never of a Wayland window, which X11 knows nothing of.
#[cfg(target_os = "linux")]
pub fn in_front(pids: &[u32]) -> bool {
    crate::x11::is_active(pids)
}

#[cfg(windows)]
mod win {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
    use windows::Win32::System::Threading::GetCurrentProcessId;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VK_MENU,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetForegroundWindow, GetWindow, GetWindowLongPtrW, GetWindowTextLengthW, GetWindowThreadProcessId,
        IsIconic, IsWindowVisible, PostMessageW, SetForegroundWindow, ShowWindow, GWL_EXSTYLE, GW_OWNER, SW_RESTORE,
        WM_CLOSE, WS_EX_TOOLWINDOW,
    };

    /// Executable path of a process this user may ask about.
    pub fn pid_path(pid: u32) -> Option<String> {
        use windows::core::PWSTR;
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{
            OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
        };
        let mut buf = vec![0u16; 1024];
        let mut len = buf.len() as u32;
        unsafe {
            let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
            let asked = QueryFullProcessImageNameW(process, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len);
            let _ = CloseHandle(process);
            asked.ok()?;
        }
        String::from_utf16(&buf[..len as usize]).ok()
    }

    /// Visible, titled, unowned, not a tool window: what Alt-Tab would show.
    unsafe fn is_app_window(hwnd: HWND, pid: u32) -> bool {
        unsafe {
            IsWindowVisible(hwnd).as_bool()
                && !GetWindow(hwnd, GW_OWNER).is_ok_and(|owner| !owner.is_invalid())
                && GetWindowLongPtrW(hwnd, GWL_EXSTYLE) & WS_EX_TOOLWINDOW.0 as isize == 0
                // A window of our own is sent a message for this, and whoever asks waits for the main thread. All
                // of those have a title.
                && (pid == GetCurrentProcessId() || GetWindowTextLengthW(hwnd) != 0)
        }
    }

    unsafe extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let list = unsafe { &mut *(lparam.0 as *mut Vec<(HWND, u32)>) };
        let mut pid = 0u32;
        unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)) };
        if unsafe { is_app_window(hwnd, pid) } {
            list.push((hwnd, pid));
        }
        true.into()
    }

    fn app_windows() -> Vec<(HWND, u32)> {
        let mut list: Vec<(HWND, u32)> = Vec::new();
        unsafe {
            let _ = EnumWindows(Some(collect), LPARAM(&mut list as *mut _ as isize));
        }
        list
    }

    /// The processes that have such a window.
    pub fn window_owners() -> Vec<u32> {
        app_windows().into_iter().map(|(_, pid)| pid).collect()
    }

    /// Asks the windows of `pids` to close, as their own ✕ does: a program may ask back. False when none
    /// could be asked.
    pub fn close_windows(pids: &[u32]) -> bool {
        let mut asked = false;
        for (hwnd, _) in app_windows().into_iter().filter(|(_, pid)| pids.contains(pid)) {
            // SAFETY: a message without anything in it; a window that has gone refuses it.
            asked |= unsafe { PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0)) }.is_ok();
        }
        asked
    }

    /// Whether the window in front belongs to the nearest process in `chain` that has one
    /// (further up there is the desktop itself, which has windows too).
    pub fn in_front(chain: &[u32]) -> bool {
        let windows = app_windows();
        let Some(owner) = chain.iter().find(|pid| windows.iter().any(|(_, p)| p == *pid)) else { return false };
        let mut front = 0u32;
        unsafe { GetWindowThreadProcessId(GetForegroundWindow(), Some(&mut front)) };
        front == *owner
    }

    /// Raises the window of the nearest process in `chain` that has one.
    pub fn focus_chain(chain: &[u32]) -> bool {
        let windows = app_windows();
        let hwnd = chain.iter().find_map(|pid| windows.iter().find(|(_, p)| p == pid).map(|(h, _)| *h));
        hwnd.is_some_and(bring_up)
    }

    /// Raises one window, by the number `desk.rs` has for it.
    pub fn raise(on: u64) -> bool {
        app_windows().into_iter().map(|(hwnd, _)| hwnd).find(|hwnd| hwnd.0 as usize as u64 == on).is_some_and(bring_up)
    }

    fn bring_up(hwnd: HWND) -> bool {
        unsafe {
            if IsIconic(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            if GetForegroundWindow() == hwnd {
                return true;
            }
            // The click on the island was the last input event, which normally
            // lets Nobi hand the foreground over.
            if SetForegroundWindow(hwnd).as_bool() {
                return true;
            }
            // Refused: a tap of Alt lifts the foreground lock for the next try —
            // the standard, if unlovely, way for a background helper to raise
            // another app's window. Only as a fallback, because a bare Alt can
            // put whichever app receives it into its menu bar.
            let key = |flags| INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VK_MENU, dwFlags: flags, ..Default::default() } },
            };
            let taps = [key(Default::default()), key(KEYEVENTF_KEYUP)];
            SendInput(&taps, std::mem::size_of::<INPUT>() as i32);
            SetForegroundWindow(hwnd).as_bool()
        }
    }
}

#[cfg(target_os = "macos")]
mod mac {
    use std::process::Command;

    /// Executable path of a process of ours, if it still exists.
    pub fn pid_path(pid: u32) -> Option<String> {
        let mut buf = vec![0u8; libc::PROC_PIDPATHINFO_MAXSIZE as usize];
        let n = unsafe { libc::proc_pidpath(pid as i32, buf.as_mut_ptr().cast(), buf.len() as u32) };
        if n <= 0 {
            return None;
        }
        buf.truncate(n as usize);
        String::from_utf8(buf).ok()
    }

    /// Whether the app in front is the one the nearest process in `chain` that belongs to an app
    /// belongs to.
    pub fn in_front(chain: &[u32]) -> bool {
        let app = |pid: u32| pid_path(pid).and_then(|path| super::app_bundle(&path).map(String::from));
        let Some(home) = chain.iter().find_map(|pid| app(*pid)) else { return false };
        crate::mac_fullscreen::front_pid().and_then(|pid| app(pid as u32)) == Some(home)
    }

    /// Activates the app of the nearest process in `chain` that belongs to one.
    pub fn focus_chain(chain: &[u32]) -> bool {
        let Some(bundle) =
            chain.iter().find_map(|pid| pid_path(*pid).and_then(|p| super::app_bundle(&p).map(String::from)))
        else {
            return false;
        };
        // `open` on a running app brings it to the front through LaunchServices,
        // which works from a background helper where plain activation may not.
        crate::sys::spawn_detached(Command::new("/usr/bin/open").arg(&bundle)).is_ok()
    }
}

/// The outermost `.app` bundle a path lives in: helpers nest their own bundles
/// (".../Visual Studio Code.app/Contents/Frameworks/Code Helper.app/..."), and the
/// app to bring forward is the one the user started.
pub(crate) fn app_bundle(path: &str) -> Option<&str> {
    let end = path.find(".app/")?;
    Some(&path[..end + 4])
}

#[cfg(test)]
mod tests {
    use super::app_bundle;

    #[test]
    fn finds_the_outer_app_bundle() {
        assert_eq!(
            app_bundle("/System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal"),
            Some("/System/Applications/Utilities/Terminal.app")
        );
        assert_eq!(
            app_bundle(
                "/Applications/Visual Studio Code.app/Contents/Frameworks/Code Helper.app/Contents/MacOS/Code Helper"
            ),
            Some("/Applications/Visual Studio Code.app")
        );
        assert_eq!(app_bundle("/bin/zsh"), None);
        assert_eq!(app_bundle("/usr/bin/login"), None);
    }

    /// The desktop itself stood on the System card as "gnome-shell (deleted)" after an update.
    #[cfg(target_os = "linux")]
    #[test]
    fn a_program_updated_while_it_runs_keeps_its_name() {
        let of = |file: &str| super::without_deleted(file.into());
        assert_eq!(of("/usr/bin/gnome-shell (deleted)"), std::path::Path::new("/usr/bin/gnome-shell"));
        assert_eq!(of("/usr/bin/gnome-shell"), std::path::Path::new("/usr/bin/gnome-shell"));
        assert_eq!(super::program_of(std::process::id()), std::env::current_exe().ok());
    }
}
