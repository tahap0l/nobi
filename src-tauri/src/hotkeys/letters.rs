//! Shortcuts that are letters somewhere.
//!
//! Windows reads Ctrl+Alt as AltGr. A global shortcut on Ctrl+Alt+N takes `ń` away from
//! everybody with a Polish keyboard, in every program, and `}` from the Czech, Slovak and
//! Hungarian ones. So before a combination is taken, the keyboard layouts installed here are
//! asked what it types (`typed`). One that types something is left alone; and where Nobi's own
//! choice is such a one, another is found (`settle`).
//!
//! On Linux and macOS AltGr and Option are keys of their own, so there is nothing to ask.

use crate::settings::{Hotkeys, Settings};

/// Nobi's own choices, and what comes in their place, first to last. Function keys type
/// nothing anywhere.
const INSTEAD: &[(&str, &[&str])] = &[
    ("toggle", &["Ctrl+Alt+N", "Ctrl+Alt+K", "Ctrl+Alt+J", "Ctrl+Alt+Y", "Ctrl+Alt+F9"]),
    ("deny", &["Ctrl+Alt+D", "Ctrl+Alt+R", "Ctrl+Alt+X", "Ctrl+Alt+F10"]),
    ("assistant", &["Ctrl+Alt+Space", "Ctrl+Alt+F11"]),
    ("listen", &["Ctrl+Alt+V", "Ctrl+Alt+T", "Ctrl+Alt+H", "Ctrl+Alt+F12"]),
];

fn field<'h>(hotkeys: &'h mut Hotkeys, action: &str) -> Option<&'h mut String> {
    match action {
        "toggle" => Some(&mut hotkeys.toggle),
        "deny" => Some(&mut hotkeys.deny),
        "assistant" => Some(&mut hotkeys.assistant),
        "listen" => Some(&mut hotkeys.listen),
        _ => None,
    }
}

fn all(h: &Hotkeys) -> [&String; 10] {
    [&h.toggle, &h.deny, &h.allow, &h.dnd, &h.assistant, &h.look, &h.talk, &h.stop, &h.mascot, &h.listen]
}

/// Moves the shortcuts nobody has chosen, and that are letters here, to keys that type
/// nothing. What the user recorded stays as it is and isn't taken (`apply`).
/// Returns all that are letters, to be told: the shortcut, what it is now (empty: it stays
/// and does nothing), and what it types.
pub fn settle(s: &mut Settings, typed: impl Fn(&str) -> Option<String>) -> Vec<(String, String, String)> {
    let mut letters = Vec::new();
    for (action, choices) in INSTEAD {
        let used: Vec<String> = all(&s.hotkeys).iter().map(|accel| accel.to_lowercase()).collect();
        let Some(accel) = field(&mut s.hotkeys, action).filter(|accel| accel.eq_ignore_ascii_case(choices[0])) else {
            continue;
        };
        let Some(letter) = typed(accel) else { continue };
        let free = choices[1..].iter().find(|c| !used.contains(&c.to_lowercase()) && typed(c).is_none());
        if let Some(free) = free {
            letters.push((accel.clone(), (*free).to_string(), letter));
            *accel = (*free).to_string();
        }
    }
    for accel in all(&s.hotkeys) {
        // The one for voice commands does nothing anyway while they are off.
        if let Some(letter) = typed(accel).filter(|_| s.listen || *accel != s.hotkeys.listen) {
            letters.push((accel.clone(), String::new(), letter));
        }
    }
    letters
}

/// What the combination types on one of the keyboard layouts installed here.
#[cfg(not(windows))]
pub fn typed(_accel: &str) -> Option<String> {
    None
}

#[cfg(windows)]
pub use windows_layouts::typed;

#[cfg(windows)]
mod windows_layouts {
    use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetKeyboardLayoutList, MapVirtualKeyExW, ToUnicodeEx, HKL, MAPVK_VK_TO_VSC, VK_CONTROL, VK_LCONTROL, VK_MENU,
        VK_RMENU, VK_SHIFT,
    };

    /// The virtual key of a key that can type something; None for one that never does.
    fn virtual_key(code: Code) -> Option<u32> {
        let name = format!("{code:?}");
        if let Some(letter) = name.strip_prefix("Key").or_else(|| name.strip_prefix("Digit")) {
            return letter.bytes().next().map(u32::from);
        }
        // winuser.h: VK_SPACE, then VK_OEM_1 and its neighbours.
        Some(match code {
            Code::Space => 0x20,
            Code::Semicolon => 0xBA,
            Code::Equal => 0xBB,
            Code::Comma => 0xBC,
            Code::Minus => 0xBD,
            Code::Period => 0xBE,
            Code::Slash => 0xBF,
            Code::Backquote => 0xC0,
            Code::BracketLeft => 0xDB,
            Code::Backslash => 0xDC,
            Code::BracketRight => 0xDD,
            Code::Quote => 0xDE,
            _ => return None,
        })
    }

    pub fn typed(accel: &str) -> Option<String> {
        let shortcut: Shortcut = accel.trim().parse().ok()?;
        // With the Windows key too it is nobody's letter.
        if !shortcut.mods.contains(Modifiers::CONTROL | Modifiers::ALT) || shortcut.mods.contains(Modifiers::SUPER) {
            return None;
        }
        let key = virtual_key(shortcut.key)?;
        let shift = shortcut.mods.contains(Modifiers::SHIFT);
        layouts().into_iter().find_map(|layout| on(layout, key, shift))
    }

    fn layouts() -> Vec<HKL> {
        // SAFETY: the first call asks for the number, the second fills as many.
        unsafe {
            let count = GetKeyboardLayoutList(None).max(0) as usize;
            let mut list = vec![HKL::default(); count];
            let filled = GetKeyboardLayoutList(Some(&mut list)).max(0) as usize;
            list.truncate(filled);
            list
        }
    }

    /// What AltGr and `key` type on `layout`.
    pub(super) fn on(layout: HKL, key: u32, shift: bool) -> Option<String> {
        let mut state = [0u8; 256];
        for down in [VK_CONTROL, VK_LCONTROL, VK_MENU, VK_RMENU] {
            state[usize::from(down.0)] = 0x80;
        }
        if shift {
            state[usize::from(VK_SHIFT.0)] = 0x80;
        }
        let mut out = [0u16; 8];
        // Bit 2: the keyboard's own state stays as it is (a dead key would wait for the next one).
        const LEAVE_THE_KEYBOARD: u32 = 1 << 2;
        // SAFETY: plain buffers of the sizes the calls are told.
        let count = unsafe {
            let scan = MapVirtualKeyExW(key, MAPVK_VK_TO_VSC, Some(layout));
            ToUnicodeEx(key, scan, &state, &mut out, LEAVE_THE_KEYBOARD, Some(layout))
        };
        // Below nought: a dead key, which waits for a letter.
        let text = String::from_utf16_lossy(&out[..(count.unsigned_abs() as usize).min(out.len())]);
        let text: String = text.chars().filter(|c| !c.is_control()).collect();
        (count != 0 && !text.trim().is_empty()).then_some(text)
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        use windows::core::w;
        use windows::Win32::UI::Input::KeyboardAndMouse::{LoadKeyboardLayoutW, KLF_NOTELLSHELL};

        /// Real layouts, which every Windows brings.
        #[test]
        fn altgr_letters_are_found_on_the_layouts_that_have_them() {
            let load = |id| unsafe { LoadKeyboardLayoutW(id, KLF_NOTELLSHELL) }.expect("a layout Windows brings");
            let (polish, czech, us) = (load(w!("00000415")), load(w!("00000405")), load(w!("00000409")));
            let turkish = load(w!("0000041F"));
            let (n, d, v, space) = (u32::from(b'N'), u32::from(b'D'), u32::from(b'V'), 0x20);
            assert_eq!(on(polish, n, false).as_deref(), Some("ń"));
            assert_eq!(on(polish, n, true).as_deref(), Some("Ń"));
            assert_eq!(on(polish, d, false), None);
            assert_eq!(on(czech, n, false).as_deref(), Some("}"));
            assert_eq!(on(czech, v, false).as_deref(), Some("@"));
            for key in [n, d, v, space] {
                assert_eq!(on(us, key, false), None);
                assert_eq!(on(turkish, key, false), None);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_letter_gives_way_only_where_nobody_chose_the_shortcut() {
        // A Polish keyboard, and one that has something on nearly every letter.
        let polish = |accel: &str| (accel == "Ctrl+Alt+N").then(|| "ń".to_string());
        let mut s = Settings::default();
        let moved = settle(&mut s, polish);
        assert_eq!(moved, [("Ctrl+Alt+N".to_string(), "Ctrl+Alt+K".to_string(), "ń".to_string())]);
        assert_eq!((s.hotkeys.toggle.as_str(), s.hotkeys.deny.as_str()), ("Ctrl+Alt+K", "Ctrl+Alt+D"));
        assert!(settle(&mut s, polish).is_empty(), "once");

        let letters = |accel: &str| (!accel.contains('F')).then(|| "x".to_string());
        let mut s = Settings::default();
        settle(&mut s, letters);
        assert_eq!(s.hotkeys.toggle, "Ctrl+Alt+F9");

        // Recorded by the user: theirs to change. And nothing is taken twice.
        let mut s = Settings::default();
        s.hotkeys.deny = "Ctrl+Alt+K".into();
        s.hotkeys.mascot = "Ctrl+Alt+J".into();
        settle(&mut s, polish);
        assert_eq!((s.hotkeys.toggle.as_str(), s.hotkeys.deny.as_str()), ("Ctrl+Alt+Y", "Ctrl+Alt+K"));
        let mut s = Settings::default();
        s.hotkeys.toggle = "Ctrl+Alt+E".into();
        let euro = |a: &str| (a == "Ctrl+Alt+E").then(|| "€".to_string());
        let told = [("Ctrl+Alt+E".to_string(), String::new(), "€".to_string())];
        assert_eq!(settle(&mut s, euro), told, "it stays, and the user hears of it");
        assert_eq!(s.hotkeys.toggle, "Ctrl+Alt+E");
        // The one for voice commands only while they are on.
        let mut s = Settings::default();
        s.hotkeys.listen = "Ctrl+Alt+E".into();
        assert!(!s.listen && settle(&mut s, euro).is_empty());
        s.listen = true;
        assert_eq!(settle(&mut s, euro), told);
        assert!(settle(&mut Settings::default(), |_| None).is_empty());
    }

    #[test]
    fn what_is_replaced_is_what_a_new_install_has() {
        let mut s = Settings::default();
        for (action, choices) in INSTEAD {
            let own = field(&mut s.hotkeys, action).expect("a shortcut of that name").clone();
            assert_eq!(own, choices[0], "{action}");
        }
    }
}
