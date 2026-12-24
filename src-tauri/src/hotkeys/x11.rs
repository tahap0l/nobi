// Global shortcuts on X11 (Linux, XWayland included), in place of Tauri's
// global-shortcut plugin there: its X11 backend (global-hotkey 0.8) wakes every
// 50 ms for the whole life of the app, shortcuts or not, and Nobi keeps to 0 %
// CPU while hidden. This one sleeps in the X connection until a key it grabbed
// is pressed.
//
// It grabs the way global-hotkey does — XGrabKey on the root window, once for
// each Caps Lock and Num Lock state, a key found as the first keycode whose
// keysyms include the key's keysym, with the same keysym for each key — because
// the settings' shortcut recorder (src/settings/tabs/bildirimler.ts) counts on
// which key that finds (the key labelled Z for Z; on a Turkish layout, the key
// that types "ı" for I). The key table follows global-hotkey's entry for entry
// (Apache-2.0 OR MIT; see NOTICE.md), but for its two slips: Num Lock (which it
// looked up as F1) and the keypad's Enter (which it had no keysym for).

use std::sync::{Arc, Mutex, PoisonError};

use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};
use x11_dl::keysym::*;
use x11rb::connection::Connection;
use x11rb::errors::ReplyError;
use x11rb::protocol::xkb::{self, ConnectionExt as _};
use x11rb::protocol::xproto::{ConnectionExt as _, GrabMode, Keycode, ModMask, Window};
use x11rb::protocol::{ErrorKind, Event};
use x11rb::rust_connection::RustConnection;

/// X's modifier bits.
const SHIFT: u16 = 1;
const LOCK: u16 = 1 << 1;
const CONTROL: u16 = 1 << 2;
const MOD1: u16 = 1 << 3;
const MOD2: u16 = 1 << 4;
const MOD4: u16 = 1 << 6;
/// The modifiers a shortcut can name; Caps Lock, Num Lock and the rest are
/// left out when a press is matched.
const NAMED: u16 = SHIFT | CONTROL | MOD1 | MOD4;

/// Why a shortcut could not be grabbed.
#[derive(Debug, PartialEq, Eq)]
pub enum GrabError {
    /// No key on the current keyboard layout gives the shortcut's key.
    NoKey,
    /// Another program holds this chord, or another of Nobi's shortcuts does.
    Taken,
    /// The X server refused for another reason, or could not be reached.
    X11(String),
}

/// One grabbed shortcut.
#[derive(Debug, Clone, PartialEq)]
struct Grab {
    action: &'static str,
    keycode: Keycode,
    mods: u16,
    /// Held down now: a press counts once, however long the key is held.
    down: bool,
    /// When it was last let go: without XKB's detectable auto-repeat, a held
    /// key comes as release + press pairs that share a timestamp.
    released: Option<u32>,
}

/// The shortcuts grabbed on one X connection, and the thread that waits for
/// them to be pressed.
pub struct Grabber {
    conn: Arc<RustConnection>,
    root: Window,
    /// Num Lock's modifier bit (Mod2 nearly everywhere).
    num_lock: u16,
    grabs: Arc<Mutex<Vec<Grab>>>,
}

impl Grabber {
    /// Connects to the X server and starts the thread that calls `on_key` with
    /// a shortcut's action each time its keys are pressed (true), and when its
    /// key is let go of (false).
    pub fn start(on_key: impl Fn(&'static str, bool) + Send + 'static) -> Result<Self, String> {
        let (conn, screen) = RustConnection::connect(None).map_err(|err| err.to_string())?;
        let root = conn.setup().roots.get(screen).ok_or("the X server has no such screen")?.root;
        // With detectable auto-repeat every release is a real one; without it,
        // a held key comes as release + press pairs that share a timestamp.
        let pairs = match detectable_auto_repeat(&conn) {
            Ok(()) => false,
            Err(err) => {
                crate::log::line(format!(
                    "hotkeys: no detectable auto-repeat ({err}); a held key is told by its timestamps"
                ));
                true
            }
        };
        let num_lock = num_lock_bit(&conn).unwrap_or(MOD2);
        let conn = Arc::new(conn);
        let grabs = Arc::new(Mutex::new(Vec::new()));
        let (c, g) = (conn.clone(), grabs.clone());
        std::thread::Builder::new()
            .name("nobi-hotkeys".into())
            .spawn(move || listen(&c, &g, pairs, on_key))
            .map_err(|err| err.to_string())?;
        Ok(Self { conn, root, num_lock, grabs })
    }

    /// The four grabs a shortcut needs: X matches the modifiers exactly, and
    /// Caps Lock and Num Lock count as modifiers while they are on.
    fn lock_states(&self) -> [u16; 4] {
        [0, LOCK, self.num_lock, LOCK | self.num_lock]
    }

    fn ungrab(&self, keycode: Keycode, mods: u16) {
        for lock in self.lock_states() {
            if let Ok(cookie) = self.conn.ungrab_key(keycode, self.root, ModMask::from(mods | lock)) {
                cookie.ignore_error();
            }
        }
    }

    /// Lets go of every shortcut. Presses already on their way are dropped.
    pub fn clear(&self) {
        let old = std::mem::take(&mut *self.grabs.lock().unwrap_or_else(PoisonError::into_inner));
        for grab in &old {
            self.ungrab(grab.keycode, grab.mods);
        }
        let _ = self.conn.flush();
    }

    /// Lets go of one alone.
    pub fn remove(&self, shortcut: &Shortcut) {
        let Some(Ok(Some(keycode))) = keysym(shortcut.key).map(|keysym| self.keycode(keysym)) else { return };
        let mods = mod_bits(shortcut.mods);
        self.grabs
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .retain(|grab| (grab.keycode, grab.mods) != (keycode, mods));
        self.ungrab(keycode, mods);
        let _ = self.conn.flush();
    }

    /// Grabs `shortcut` for `action`.
    pub fn add(&self, action: &'static str, shortcut: &Shortcut) -> Result<(), GrabError> {
        let keysym = keysym(shortcut.key).ok_or(GrabError::NoKey)?;
        let keycode = self.keycode(keysym)?.ok_or(GrabError::NoKey)?;
        let mods = mod_bits(shortcut.mods);
        let grabs = self.grabs.lock().unwrap_or_else(PoisonError::into_inner);
        if grabs.iter().any(|g| g.keycode == keycode && g.mods == mods) {
            return Err(GrabError::Taken);
        }
        drop(grabs);
        for lock in self.lock_states() {
            let refused = match self.conn.grab_key(
                false,
                self.root,
                ModMask::from(mods | lock),
                keycode,
                GrabMode::ASYNC,
                GrabMode::ASYNC,
            ) {
                Ok(cookie) => cookie.check().err().map(|err| match err {
                    ReplyError::X11Error(e) if e.error_kind == ErrorKind::Access => GrabError::Taken,
                    other => GrabError::X11(other.to_string()),
                }),
                Err(err) => Some(GrabError::X11(err.to_string())),
            };
            if let Some(why) = refused {
                // Ungrabbing touches only this connection's grabs, never
                // another program's.
                self.ungrab(keycode, mods);
                let _ = self.conn.flush();
                return Err(why);
            }
        }
        // Held at this very moment, as one that was just recorded is: the repeats of a held key
        // are no press. It counts from when it was let go.
        let down = is_held(&self.conn, keycode);
        self.grabs.lock().unwrap_or_else(PoisonError::into_inner).push(Grab {
            action,
            keycode,
            mods,
            down,
            released: None,
        });
        if down {
            // That moment comes as an event only once the key has repeated.
            let (conn, grabs) = (self.conn.clone(), self.grabs.clone());
            std::thread::spawn(move || {
                let mut looks = 0;
                while is_held(&conn, keycode) && looks < 800 {
                    std::thread::sleep(std::time::Duration::from_millis(25));
                    looks += 1;
                }
                let mut grabs = grabs.lock().unwrap_or_else(PoisonError::into_inner);
                grabs.iter_mut().filter(|g| g.keycode == keycode).for_each(|g| g.down = false);
            });
        }
        Ok(())
    }

    /// The key that gives `keysym` on the current layout.
    fn keycode(&self, keysym: u32) -> Result<Option<Keycode>, GrabError> {
        let x11 = |err: &dyn std::fmt::Display| GrabError::X11(err.to_string());
        let setup = self.conn.setup();
        let (min, max) = (setup.min_keycode, setup.max_keycode);
        let map = self
            .conn
            .get_keyboard_mapping(min, max.saturating_sub(min).saturating_add(1))
            .map_err(|e| x11(&e))?
            .reply()
            .map_err(|e| x11(&e))?;
        Ok(keycode_of(min, map.keysyms_per_keycode.into(), &map.keysyms, keysym))
    }
}

/// Whether the key is down now.
fn is_held(conn: &RustConnection, keycode: Keycode) -> bool {
    let keys = conn.query_keymap().ok().and_then(|cookie| cookie.reply().ok()).map(|reply| reply.keys);
    keys.is_some_and(|keys| is_set(&keys, keycode))
}

/// The bit of `keycode` in X's map of the keys that are down.
fn is_set(keys: &[u8], keycode: Keycode) -> bool {
    keys.get(usize::from(keycode / 8)).is_some_and(|byte| byte >> (keycode % 8) & 1 == 1)
}

/// Asks the server to report a held key as presses alone, with no release in
/// between, so that only a real release ends a press.
fn detectable_auto_repeat(conn: &RustConnection) -> Result<(), String> {
    let used = conn.xkb_use_extension(1, 0).map_err(|e| e.to_string())?.reply().map_err(|e| e.to_string())?;
    if !used.supported {
        return Err("no XKB".into());
    }
    let flag = xkb::PerClientFlag::DETECTABLE_AUTO_REPEAT;
    let set = conn
        .xkb_per_client_flags(
            xkb::ID::USE_CORE_KBD.into(),
            flag,
            flag,
            Default::default(),
            Default::default(),
            Default::default(),
        )
        .map_err(|e| e.to_string())?
        .reply()
        .map_err(|e| e.to_string())?;
    if set.value.contains(flag) {
        Ok(())
    } else {
        Err("not supported".into())
    }
}

/// The modifier bit Num Lock sets, read from the server's modifier map.
fn num_lock_bit(conn: &RustConnection) -> Option<u16> {
    let setup = conn.setup();
    let (min, max) = (setup.min_keycode, setup.max_keycode);
    let map = conn.get_keyboard_mapping(min, max.saturating_sub(min).saturating_add(1)).ok()?.reply().ok()?;
    let keycode = keycode_of(min, map.keysyms_per_keycode.into(), &map.keysyms, XK_Num_Lock)?;
    let mods = conn.get_modifier_mapping().ok()?.reply().ok()?;
    modifier_bit(&mods.keycodes, keycode)
}

/// Waits for presses of the grabbed keys, for as long as the connection lasts.
/// `pairs`: the server reports a held key as release + press pairs.
fn listen(conn: &RustConnection, grabs: &Mutex<Vec<Grab>>, pairs: bool, on_key: impl Fn(&'static str, bool)) {
    // A release that may be the first half of such a pair: the press that makes
    // it one comes in the same breath, so whatever else comes next settles it.
    let mut maybe: Option<(&'static str, Keycode, u32)> = None;
    loop {
        let event = match maybe {
            None => conn.wait_for_event().map(Some),
            Some(_) => {
                std::thread::sleep(PAIR);
                conn.poll_for_event()
            }
        };
        let event = match event {
            Ok(event) => event,
            Err(err) => {
                crate::log::line(format!("hotkeys: the X connection ended ({err}); shortcuts stop"));
                return;
            }
        };
        if let Some((action, keycode, time)) = maybe.take() {
            let again = matches!(&event, Some(Event::KeyPress(e)) if e.detail == keycode && e.time == time);
            if !again {
                on_key(action, false);
            }
        }
        let (pressed, let_go) = {
            let mut grabs = grabs.lock().unwrap_or_else(PoisonError::into_inner);
            match event {
                Some(Event::KeyPress(e)) => (press(&mut grabs, e.detail, u16::from(e.state), e.time, pairs), None),
                Some(Event::KeyRelease(e)) => {
                    (None, release(&mut grabs, e.detail, e.time).map(|action| (action, e.detail, e.time)))
                }
                _ => (None, None),
            }
        };
        if let Some(action) = pressed {
            on_key(action, true);
        }
        match let_go {
            Some(_) if pairs => maybe = let_go,
            Some((action, ..)) => on_key(action, false),
            None => {}
        }
    }
}

/// How long the press may take that follows a release in a held key's pair.
const PAIR: std::time::Duration = std::time::Duration::from_millis(12);

/// A press of `keycode` with the modifiers in `state`: the action to run, if
/// it is a shortcut's and not the same press held down. `pairs`: the server
/// reports a held key as release + press pairs that share a timestamp.
fn press(grabs: &mut [Grab], keycode: Keycode, state: u16, time: u32, pairs: bool) -> Option<&'static str> {
    let mods = state & NAMED;
    let grab = grabs.iter_mut().find(|g| g.keycode == keycode && g.mods == mods)?;
    let held = grab.down || (pairs && grab.released == Some(time));
    grab.down = true;
    (!held).then_some(grab.action)
}

/// A release of `keycode`: whatever modifiers are still down, the press is over.
/// The action that was held by it.
fn release(grabs: &mut [Grab], keycode: Keycode, time: u32) -> Option<&'static str> {
    let mut held = None;
    for grab in grabs.iter_mut().filter(|g| g.keycode == keycode && g.down) {
        grab.down = false;
        grab.released = Some(time);
        held = Some(grab.action);
    }
    held
}

/// The first keycode whose keysyms include `keysym`, as global-hotkey looks.
fn keycode_of(min: Keycode, per_keycode: usize, keysyms: &[u32], keysym: u32) -> Option<Keycode> {
    if per_keycode == 0 {
        return None;
    }
    let index = keysyms.chunks(per_keycode).position(|syms| syms.contains(&keysym))?;
    Keycode::try_from(usize::from(min) + index).ok()
}

/// The modifier bit whose keys include `keycode`, from a modifier map of eight
/// rows (Shift, Lock, Control, Mod1…Mod5).
fn modifier_bit(map: &[Keycode], keycode: Keycode) -> Option<u16> {
    let per_modifier = map.len() / 8;
    if per_modifier == 0 || keycode == 0 {
        return None;
    }
    let row = map.chunks(per_modifier).take(8).position(|keys| keys.contains(&keycode))?;
    Some(1 << row)
}

/// X's modifier bits for a shortcut's modifiers.
fn mod_bits(mods: Modifiers) -> u16 {
    let mut bits = 0;
    if mods.contains(Modifiers::SHIFT) {
        bits |= SHIFT;
    }
    if mods.contains(Modifiers::CONTROL) {
        bits |= CONTROL;
    }
    if mods.contains(Modifiers::ALT) {
        bits |= MOD1;
    }
    if mods.intersects(Modifiers::SUPER | Modifiers::META) {
        bits |= MOD4;
    }
    bits
}

/// The keysym a key is looked up by: global-hotkey 0.8's table (letters by
/// their capital, the quote key as `leftsinglequotemark`), with Num Lock and
/// the keypad's Enter put right.
fn keysym(key: Code) -> Option<u32> {
    Some(match key {
        Code::KeyA => XK_A,
        Code::KeyB => XK_B,
        Code::KeyC => XK_C,
        Code::KeyD => XK_D,
        Code::KeyE => XK_E,
        Code::KeyF => XK_F,
        Code::KeyG => XK_G,
        Code::KeyH => XK_H,
        Code::KeyI => XK_I,
        Code::KeyJ => XK_J,
        Code::KeyK => XK_K,
        Code::KeyL => XK_L,
        Code::KeyM => XK_M,
        Code::KeyN => XK_N,
        Code::KeyO => XK_O,
        Code::KeyP => XK_P,
        Code::KeyQ => XK_Q,
        Code::KeyR => XK_R,
        Code::KeyS => XK_S,
        Code::KeyT => XK_T,
        Code::KeyU => XK_U,
        Code::KeyV => XK_V,
        Code::KeyW => XK_W,
        Code::KeyX => XK_X,
        Code::KeyY => XK_Y,
        Code::KeyZ => XK_Z,
        Code::Backslash => XK_backslash,
        Code::BracketLeft => XK_bracketleft,
        Code::BracketRight => XK_bracketright,
        Code::Backquote => XK_quoteleft,
        Code::Comma => XK_comma,
        Code::Digit0 => XK_0,
        Code::Digit1 => XK_1,
        Code::Digit2 => XK_2,
        Code::Digit3 => XK_3,
        Code::Digit4 => XK_4,
        Code::Digit5 => XK_5,
        Code::Digit6 => XK_6,
        Code::Digit7 => XK_7,
        Code::Digit8 => XK_8,
        Code::Digit9 => XK_9,
        Code::Equal => XK_equal,
        Code::Minus => XK_minus,
        Code::Period => XK_period,
        Code::Quote => XK_leftsinglequotemark,
        Code::Semicolon => XK_semicolon,
        Code::Slash => XK_slash,
        Code::Backspace => XK_BackSpace,
        Code::CapsLock => XK_Caps_Lock,
        Code::Enter => XK_Return,
        Code::Space => XK_space,
        Code::Tab => XK_Tab,
        Code::Delete => XK_Delete,
        Code::End => XK_End,
        Code::Home => XK_Home,
        Code::Insert => XK_Insert,
        Code::PageDown => XK_Page_Down,
        Code::PageUp => XK_Page_Up,
        Code::ArrowDown => XK_Down,
        Code::ArrowLeft => XK_Left,
        Code::ArrowRight => XK_Right,
        Code::ArrowUp => XK_Up,
        Code::Numpad0 => XK_KP_0,
        Code::Numpad1 => XK_KP_1,
        Code::Numpad2 => XK_KP_2,
        Code::Numpad3 => XK_KP_3,
        Code::Numpad4 => XK_KP_4,
        Code::Numpad5 => XK_KP_5,
        Code::Numpad6 => XK_KP_6,
        Code::Numpad7 => XK_KP_7,
        Code::Numpad8 => XK_KP_8,
        Code::Numpad9 => XK_KP_9,
        Code::NumpadAdd => XK_KP_Add,
        Code::NumpadDecimal => XK_KP_Decimal,
        Code::NumpadDivide => XK_KP_Divide,
        Code::NumpadEnter => XK_KP_Enter,
        Code::NumpadMultiply => XK_KP_Multiply,
        Code::NumpadSubtract => XK_KP_Subtract,
        Code::Escape => XK_Escape,
        Code::PrintScreen => XK_Print,
        Code::ScrollLock => XK_Scroll_Lock,
        Code::NumLock => XK_Num_Lock,
        Code::F1 => XK_F1,
        Code::F2 => XK_F2,
        Code::F3 => XK_F3,
        Code::F4 => XK_F4,
        Code::F5 => XK_F5,
        Code::F6 => XK_F6,
        Code::F7 => XK_F7,
        Code::F8 => XK_F8,
        Code::F9 => XK_F9,
        Code::F10 => XK_F10,
        Code::F11 => XK_F11,
        Code::F12 => XK_F12,
        Code::F13 => XK_F13,
        Code::F14 => XK_F14,
        Code::F15 => XK_F15,
        Code::F16 => XK_F16,
        Code::F17 => XK_F17,
        Code::F18 => XK_F18,
        Code::F19 => XK_F19,
        Code::F20 => XK_F20,
        Code::F21 => XK_F21,
        Code::F22 => XK_F22,
        Code::F23 => XK_F23,
        Code::F24 => XK_F24,
        Code::AudioVolumeDown => XF86XK_AudioLowerVolume,
        Code::AudioVolumeMute => XF86XK_AudioMute,
        Code::AudioVolumeUp => XF86XK_AudioRaiseVolume,
        Code::MediaPlay => XF86XK_AudioPlay,
        Code::MediaPause => XF86XK_AudioPause,
        Code::MediaStop => XF86XK_AudioStop,
        Code::MediaTrackNext => XF86XK_AudioNext,
        Code::MediaTrackPrevious => XF86XK_AudioPrev,
        Code::Pause => XK_Pause,
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn grab(action: &'static str, keycode: Keycode, mods: u16) -> Grab {
        Grab { action, keycode, mods, down: false, released: None }
    }

    #[test]
    fn a_key_held_as_it_is_recorded_is_no_press() {
        let mut keys = [0u8; 32];
        keys[7] = 0b0000_0010;
        assert!(is_set(&keys, 57) && !is_set(&keys, 58) && !is_set(&keys[..4], 57));
        let mut grabs = vec![Grab { down: true, ..grab("deny", 57, CONTROL | MOD1) }];
        for time in [600, 633, 666] {
            assert_eq!(press(&mut grabs, 57, CONTROL | MOD1, time, false), None);
        }
        release(&mut grabs, 57, 700);
        assert_eq!(press(&mut grabs, 57, CONTROL | MOD1, 900, false), Some("deny"));
    }

    #[test]
    fn a_press_counts_once_however_long_the_key_is_held() {
        let mut grabs = vec![grab("toggle", 57, CONTROL | MOD1)];
        let chord = CONTROL | MOD1;
        // XKB's detectable auto-repeat: a held key comes as more presses, no release.
        assert_eq!(press(&mut grabs, 57, chord, 100, false), Some("toggle"));
        assert_eq!(press(&mut grabs, 57, chord, 600, false), None);
        assert_eq!(press(&mut grabs, 57, chord, 633, false), None);
        assert_eq!(release(&mut grabs, 57, 700), Some("toggle"), "let go of");
        assert_eq!(release(&mut grabs, 57, 710), None, "it is not held any more");
        assert_eq!(press(&mut grabs, 57, chord, 900, false), Some("toggle"), "a new press");
        release(&mut grabs, 57, 950);
        // Every release is real then, even one a program follows with a press
        // in the same millisecond.
        assert_eq!(press(&mut grabs, 57, chord, 950, false), Some("toggle"));
        release(&mut grabs, 57, 960);

        // Without it: release + press pairs that share a timestamp.
        assert_eq!(press(&mut grabs, 57, chord, 1000, true), Some("toggle"));
        release(&mut grabs, 57, 1500);
        assert_eq!(press(&mut grabs, 57, chord, 1500, true), None, "the server repeating a held key");
        release(&mut grabs, 57, 1533);
        assert_eq!(press(&mut grabs, 57, chord, 1533, true), None);
        release(&mut grabs, 57, 1700);
        assert_eq!(press(&mut grabs, 57, chord, 2000, true), Some("toggle"));
    }

    #[test]
    fn caps_lock_and_num_lock_do_not_change_the_chord() {
        let mut grabs = vec![grab("deny", 40, CONTROL | MOD1)];
        assert_eq!(press(&mut grabs, 40, CONTROL | MOD1 | LOCK | MOD2, 1, false), Some("deny"));
        release(&mut grabs, 40, 2);
        // ScrollLock-style locks on other bits are left out as well.
        assert_eq!(press(&mut grabs, 40, CONTROL | MOD1 | (1 << 7), 3, false), Some("deny"));
        release(&mut grabs, 40, 4);
        assert_eq!(press(&mut grabs, 40, CONTROL, 5, false), None, "a different chord");
        assert_eq!(press(&mut grabs, 40, CONTROL | MOD1 | SHIFT, 6, false), None, "Shift too is a different chord");
        assert_eq!(press(&mut grabs, 41, CONTROL | MOD1, 7, false), None, "another key");
    }

    #[test]
    fn letting_go_of_a_modifier_first_still_ends_the_press() {
        let mut grabs = vec![grab("assistant", 65, CONTROL | MOD1)];
        assert_eq!(press(&mut grabs, 65, CONTROL | MOD1, 10, false), Some("assistant"));
        // The release comes with whatever is still held (here nothing).
        release(&mut grabs, 65, 20);
        assert_eq!(press(&mut grabs, 65, CONTROL | MOD1, 30, false), Some("assistant"));
    }

    #[test]
    fn two_shortcuts_on_one_key_are_told_by_their_modifiers() {
        let mut grabs = vec![grab("toggle", 57, CONTROL | MOD1), grab("allow", 57, CONTROL | MOD1 | SHIFT)];
        assert_eq!(press(&mut grabs, 57, CONTROL | MOD1 | SHIFT, 1, false), Some("allow"));
        release(&mut grabs, 57, 2);
        assert_eq!(press(&mut grabs, 57, CONTROL | MOD1, 3, false), Some("toggle"));
    }

    #[test]
    fn a_key_is_the_first_keycode_that_gives_its_keysym() {
        // Three keys, two keysyms each: "ı I", "i İ", "n N", from keycode 8.
        let map = [0x2b9, XK_I, XK_i, 0x2a9, XK_n, XK_N];
        assert_eq!(keycode_of(8, 2, &map, XK_I), Some(8), "I is on the key that types ı (Turkish)");
        assert_eq!(keycode_of(8, 2, &map, XK_N), Some(10));
        assert_eq!(keycode_of(8, 2, &map, XK_Q), None, "no such key");
        assert_eq!(keycode_of(8, 0, &map, XK_I), None);
        // Past the last keycode an X server can have.
        assert_eq!(keycode_of(255, 2, &map, XK_N), None);
    }

    #[test]
    fn num_lock_is_found_in_the_modifier_map() {
        // Two keys per modifier: Shift, Lock, Control, Mod1, Mod2, Mod3, Mod4, Mod5.
        let map = [50, 62, 66, 0, 37, 105, 64, 108, 77, 0, 0, 0, 133, 134, 92, 0];
        assert_eq!(modifier_bit(&map, 77), Some(MOD2));
        assert_eq!(modifier_bit(&map, 66), Some(LOCK));
        assert_eq!(modifier_bit(&map, 99), None);
        assert_eq!(modifier_bit(&map, 0), None, "an empty slot is no key");
        assert_eq!(modifier_bit(&[], 77), None);
    }

    #[test]
    fn modifiers_and_keys_are_named_as_global_hotkey_names_them() {
        let sc: Shortcut = "Ctrl+Alt+Shift+Super+N".parse().unwrap();
        assert_eq!(mod_bits(sc.mods), CONTROL | MOD1 | SHIFT | MOD4);
        assert_eq!(keysym(sc.key), Some(XK_N), "a letter by its capital");
        let sc: Shortcut = "Ctrl+Alt+Space".parse().unwrap();
        assert_eq!((mod_bits(sc.mods), keysym(sc.key)), (CONTROL | MOD1, Some(XK_space)));
        // The recorder's keys (bildirimler.ts keyFromCode) all have one.
        for key in [
            "A",
            "Z",
            "0",
            "9",
            "F1",
            "F24",
            "Numpad0",
            "NumpadAdd",
            "NumpadSubtract",
            "NumpadMultiply",
            "NumpadDivide",
            "NumpadDecimal",
            "NumpadEnter",
            "Space",
            "Enter",
            "Backspace",
            "Delete",
            "Insert",
            "Home",
            "End",
            "PageUp",
            "PageDown",
            "ArrowUp",
            "ArrowDown",
            "ArrowLeft",
            "ArrowRight",
            "Minus",
            "Equal",
            "BracketLeft",
            "BracketRight",
            "Backslash",
            "Semicolon",
            "Quote",
            "Backquote",
            "Comma",
            "Period",
            "Slash",
            "Pause",
            "PrintScreen",
            "ScrollLock",
        ] {
            let sc: Shortcut = format!("Ctrl+Alt+{key}").parse().unwrap_or_else(|e| panic!("{key}: {e}"));
            assert!(keysym(sc.key).is_some(), "{key}");
        }
        // global-hotkey's own choices, which the recorder was written against.
        assert_eq!(keysym(Code::Quote), Some(XK_leftsinglequotemark));
        assert_eq!(keysym(Code::Backquote), Some(XK_quoteleft));
        // Its two slips, put right.
        assert_eq!(keysym(Code::NumLock), Some(XK_Num_Lock));
        assert_eq!(keysym(Code::NumpadEnter), Some(XK_KP_Enter));
    }

    /// The thread named `nobi-hotkeys`' voluntary context switches, summed:
    /// each time it woke up.
    fn wake_ups() -> u64 {
        let mut total = 0;
        for task in std::fs::read_dir("/proc/self/task").unwrap().flatten() {
            let comm = std::fs::read_to_string(task.path().join("comm")).unwrap_or_default();
            if comm.trim() != "nobi-hotkeys" {
                continue;
            }
            let status = std::fs::read_to_string(task.path().join("status")).unwrap_or_default();
            total += status
                .lines()
                .find_map(|l| l.strip_prefix("voluntary_ctxt_switches:"))
                .and_then(|v| v.trim().parse::<u64>().ok())
                .unwrap_or(0);
        }
        total
    }

    /// On a real X server: a grab fires once per press however long the key is
    /// held and whatever the lock keys, another program can't take a chord
    /// Nobi holds, and the listener does not wake while nothing is pressed.
    /// Keys are pressed through XTEST, as xdotool would. It grabs keys on the
    /// server, so it runs only by hand, on a throwaway Xvfb:
    /// `DISPLAY=:87 cargo test -p nobi --lib live_ -- --ignored --test-threads=1`.
    #[test]
    #[ignore]
    fn live_shortcuts_fire_once_per_press_and_sleep_in_between() {
        use std::os::raw::c_int;
        use std::sync::mpsc::channel;
        use std::time::Duration;
        use x11_dl::xlib;

        let (tx, rx) = channel();
        let (gone, let_go) = channel();
        let grabber = Grabber::start(move |action, down| {
            let _ = if down { tx.send(action) } else { gone.send(action) };
        })
        .expect("an X server");
        let toggle: Shortcut = "Ctrl+Alt+N".parse().unwrap();
        grabber.add("toggle", &toggle).unwrap();
        assert_eq!(grabber.add("deny", &toggle), Err(GrabError::Taken), "one chord, one action");
        let x = crate::x11::xlib().expect("libX11");
        let xtst = x11_dl::xtest::Xf86vmode::open().expect("libXtst");
        let dpy = unsafe { (x.XOpenDisplay)(std::ptr::null()) };
        assert!(!dpy.is_null());
        let key = |sym: u32| unsafe { (x.XKeysymToKeycode)(dpy, sym.into()) } as u32;
        let set = |keycode: u32, down: bool| unsafe {
            (xtst.XTestFakeKeyEvent)(dpy, keycode, c_int::from(down), 0);
            (x.XSync)(dpy, xlib::False);
        };
        let (ctrl, alt, n, caps) = (key(XK_Control_L), key(XK_Alt_L), key(XK_n), key(XK_Caps_Lock));
        let next = || rx.recv_timeout(Duration::from_secs(2));
        let quiet = |what: &str| assert!(rx.recv_timeout(Duration::from_millis(300)).is_err(), "{what}");

        set(ctrl, true);
        set(alt, true);
        set(n, true);
        assert_eq!(next(), Ok("toggle"));
        set(n, true);
        set(n, true);
        quiet("the same press, held");
        assert!(let_go.try_recv().is_err(), "it is still down");
        set(n, false);
        assert_eq!(let_go.recv_timeout(Duration::from_secs(2)), Ok("toggle"), "let go of");
        set(n, true);
        assert_eq!(next(), Ok("toggle"), "pressed again");
        set(n, false);
        set(alt, false);
        set(ctrl, false);
        set(n, true);
        set(n, false);
        quiet("N alone is no shortcut");

        // Caps Lock on.
        set(caps, true);
        set(caps, false);
        set(ctrl, true);
        set(alt, true);
        set(n, true);
        set(n, false);
        assert_eq!(next(), Ok("toggle"), "with Caps Lock on");
        set(alt, false);
        set(ctrl, false);
        set(caps, true);
        set(caps, false);

        // Asleep while nothing happens.
        std::thread::sleep(Duration::from_millis(200));
        let before = wake_ups();
        std::thread::sleep(Duration::from_secs(2));
        let woke = wake_ups() - before;
        assert!(woke <= 1, "the listener woke {woke} times in 2 s with nothing pressed");

        // Another program can't have it; once let go, it can.
        let other = Grabber::start(|_, _| {}).expect("a second connection");
        assert_eq!(other.add("toggle", &toggle), Err(GrabError::Taken));
        grabber.clear();
        assert_eq!(other.add("toggle", &toggle), Ok(()));
        other.clear();
        // A US layout has no key for global-hotkey's quote keysym.
        let quote: Shortcut = "Ctrl+Alt+Quote".parse().unwrap();
        assert_eq!(grabber.add("deny", &quote), Err(GrabError::NoKey));
        unsafe { (x.XCloseDisplay)(dpy) };
    }
}
