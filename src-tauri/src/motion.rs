//! Linux: how much movement the user has asked for, where GNOME says something else.
//!
//! GNOME Shell holds every animation back where drawing is slow, in a virtual machine without a graphics card and in
//! a remote session (`_shouldEnableAnimations` in its main.js), and its settings daemon tells all programs to have none
//! (`Gtk/EnableAnimations`). WebKitGTK makes "reduce motion" of that, and the mascot kept still though nobody had
//! wished for it. What the user has chosen stands in GNOME's settings and isn't touched by that: Nobi's windows go by
//! it. The desktop portal can't be asked, it passes on the shell's answer.

use gtk::gio::{self, prelude::*};
use gtk::glib::Object;

/// The switch for animations, and the wish for less movement that GNOME has beside it since 50.
const SWITCH: (&str, &str) = ("org.gnome.desktop.interface", "enable-animations");
const WISH: (&str, &str) = ("org.gnome.desktop.a11y.interface", "reduced-motion");

fn is_gnome(desktop: &str) -> bool {
    desktop.split(':').any(|name| name.eq_ignore_ascii_case("gnome"))
}

/// Whether this desktop is GNOME, or one made of it (Ubuntu's).
pub fn on_gnome() -> bool {
    is_gnome(&std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default())
}

/// GNOME's settings that have this key, as the user has them. A schema that isn't there would end the process; and
/// without the module that reads what the user has chosen they answer with what they come with.
fn chosen((schema, key): (&str, &str)) -> Option<gio::Settings> {
    let there = gio::SettingsSchemaSource::default()?.lookup(schema, true)?;
    let all = there.has_key(key).then(|| gio::Settings::new(schema))?;
    (all.property::<Object>("backend").type_().name() == "DConfSettingsBackend").then_some(all)
}

/// From now on, and whenever the user changes their mind. On the main thread, once GTK is there.
pub fn goes_by_the_user() {
    if !on_gnome() {
        return;
    }
    let (Some(ours), Some(switch)) = (gtk::Settings::default(), chosen(SWITCH)) else { return };
    let wish = chosen(WISH);
    let told = ours.property::<bool>("gtk-enable-animations");
    let goes = {
        let (switch, wish) = (switch.clone(), wish.clone());
        move || {
            let moves = switch.boolean(SWITCH.1) && wish.as_ref().is_none_or(|wish| wish.string(WISH.1) != "reduce");
            // Said by the program itself, this counts for more than what the desktop says.
            ours.set_property("gtk-enable-animations", moves);
            moves
        }
    };
    for (settings, key) in [(Some(switch), SWITCH.1), (wish, WISH.1)] {
        let (Some(settings), goes) = (settings, goes.clone()) else { continue };
        // Each keeps itself alive this way, for as long as Nobi runs.
        settings.connect_changed(Some(key), move |_, _| {
            goes();
        });
    }
    // They tell of a change only if they have been asked since.
    if goes() && !told {
        crate::log::line("motion: GNOME holds its animations back here, its user doesn't: Nobi's windows move");
    }
}

#[cfg(test)]
mod tests {
    use super::is_gnome;

    #[test]
    fn only_gnome_says_something_else_than_its_user() {
        for desktop in ["GNOME", "ubuntu:GNOME", "GNOME-Classic:GNOME", "Budgie:GNOME"] {
            assert!(is_gnome(desktop), "{desktop}");
        }
        for desktop in ["", "KDE", "XFCE", "X-Cinnamon", "Unity:Unity7:ubuntu", "sway"] {
            assert!(!is_gnome(desktop), "{desktop:?}: there it is the user's own word");
        }
    }
}
