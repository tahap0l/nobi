//! Linux: the picture a program's `.desktop` entry names, out of the desktop's folders.

use std::path::{Path, PathBuf};

use gtk::gdk_pixbuf::Pixbuf;

use super::{address, MOST, SIDE};
use crate::sys;

/// The largest file that is looked into: an entry, or a picture before it is made small.
const FILE_MOST: u64 = 4 * 1024 * 1024;
/// The first that is there: no larger than it has to be, and smaller only when there is no other.
const SIZES: [&str; 6] = ["64x64", "128x128", "256x256", "512x512", "48x48", "32x32"];

/// `entry`: what the desktop knows the program by, with its ".desktop" or without.
pub fn of_program(entry: &str) -> Option<String> {
    icon_of(entry, &data_folders())
}

/// Where the system keeps programs' entries and pictures, the user's own first.
fn data_folders() -> Vec<PathBuf> {
    let own = std::env::var_os("XDG_DATA_HOME").map(PathBuf::from).filter(|p| p.is_absolute());
    let own = own.unwrap_or_else(|| sys::home().join(".local/share"));
    let shared = std::env::var("XDG_DATA_DIRS").ok().filter(|dirs| !dirs.is_empty());
    let shared = shared.unwrap_or_else(|| "/usr/local/share:/usr/share".into());
    let mut all = vec![own.join("flatpak/exports/share"), own];
    all.extend(shared.split(':').map(PathBuf::from).filter(|p| p.is_absolute()));
    all.extend(["/var/lib/flatpak/exports/share", "/var/lib/snapd/desktop", "/usr/share"].map(PathBuf::from));
    all
}

fn icon_of(entry: &str, folders: &[PathBuf]) -> Option<String> {
    // It comes from another program and becomes part of a path.
    let plain = |name: &str| !name.starts_with('.') && name.chars().all(|c| c.is_alphanumeric() || "._-+".contains(c));
    let entry = entry.strip_suffix(".desktop").unwrap_or(entry);
    if entry.is_empty() || !plain(entry) {
        return None;
    }
    let named = |folder: &PathBuf| {
        let programs = folder.join("applications");
        let file = programs.join(format!("{entry}.desktop"));
        // "Brave" is brave-browser, "Vivaldi" vivaldi-stable.
        let longer = || {
            let mut all: Vec<PathBuf> = std::fs::read_dir(&programs).ok()?.flatten().map(|file| file.path()).collect();
            all.sort();
            all.into_iter().find(|path| {
                let name = path.file_name().and_then(|name| name.to_str()).unwrap_or_default();
                name.strip_prefix(entry).is_some_and(|rest| rest.starts_with('-') && rest.ends_with(".desktop"))
            })
        };
        let path = if file.is_file() { Some(file) } else { longer() };
        let said = String::from_utf8(sys::read_at_most(&path?, FILE_MOST)?).ok()?;
        let icon = sys::entry_lines(&said).find(|(key, _)| *key == "Icon")?.1;
        Some(icon.to_string())
    };
    let icon = folders.iter().find_map(named).unwrap_or_else(|| entry.to_string());
    if icon.starts_with('/') {
        return picture(Path::new(&icon));
    }
    if !plain(&icon) {
        return None;
    }
    let sized = SIZES.map(|size| format!("icons/hicolor/{size}/apps/{icon}.png"));
    let more = [
        format!("icons/hicolor/scalable/apps/{icon}.svg"),
        format!("pixmaps/{icon}.png"),
        format!("pixmaps/{icon}.svg"),
    ];
    sized.iter().chain(&more).find_map(|file| folders.iter().find_map(|folder| picture(&folder.join(file))))
}

fn picture(path: &Path) -> Option<String> {
    if !std::fs::metadata(path).is_ok_and(|file| file.is_file() && file.len() <= FILE_MOST) {
        return None;
    }
    let small = Pixbuf::from_file_at_scale(path, SIDE as i32, SIDE as i32, true).ok();
    if let Some(png) = small.and_then(|small| small.save_to_bufferv("png", &[]).ok()) {
        return address("png", &png);
    }
    // A drawing, where the desktop has nothing to read one with. In an <img> it is a picture and nothing else: no
    // script of its own, nothing fetched.
    let drawing = path.extension().is_some_and(|end| end == "svg");
    drawing.then(|| address("svg+xml", &sys::read_at_most(path, MOST as u64)?)).flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_programs_picture_is_found_the_way_a_desktop_finds_it() {
        let dir = std::env::temp_dir().join(format!("nobi-icons-{}", std::process::id()));
        let (own, shared) = (dir.join("own"), dir.join("shared"));
        let put = |path: PathBuf, bytes: &[u8]| {
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, bytes).unwrap();
        };
        let png = super::super::png(2, &[200; 16]).unwrap();
        put(shared.join("applications/spotify.desktop"), b"[Desktop Entry]\nName=Spotify\nIcon=spotify-client\n");
        put(shared.join("icons/hicolor/64x64/apps/spotify-client.png"), &png);
        put(shared.join("applications/brave-browser.desktop"), b"[Desktop Entry]\nIcon=brave\n");
        let drawing =
            br#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="M0 0h16v16z"/></svg>"#;
        put(shared.join("icons/hicolor/scalable/apps/brave.svg"), drawing);
        put(own.join("icons/hicolor/48x48/apps/lollypop.png"), &png);
        put(dir.join("odd.png"), &png);
        let odd = format!("[Desktop Entry]\nIcon={}\n", dir.join("odd.png").display());
        put(own.join("applications/odd.desktop"), odd.as_bytes());
        put(own.join("icons/hicolor/64x64/apps/broken.png"), b"\x89PNG\r\n\x1a\n and no more");
        // Large, and full of what doesn't pack well.
        let noise: Vec<u8> = (0..512u32 * 512 * 4).map(|n| (n.wrapping_mul(2_654_435_761) >> 24) as u8).collect();
        put(own.join("icons/hicolor/512x512/apps/large.png"), &super::super::png(512, &noise).unwrap());
        let folders = [own, shared];
        let found = |entry: &str| icon_of(entry, &folders);
        assert!(found("spotify").unwrap().starts_with("data:image/png;base64,"));
        assert_eq!(found("spotify.desktop"), found("spotify"));
        assert!(found("brave").unwrap().starts_with("data:image/"), "by the beginning of its name");
        assert!(found("lollypop").is_some(), "no entry, but a picture of that name");
        assert!(found("odd").is_some(), "an entry may name a file");
        assert!(found("large").is_some_and(|address| address.len() <= MOST), "it is made small");
        for nothing in ["", "nobody", "broken", "../shared/icons/hicolor/64x64/apps/spotify-client", ".hidden"] {
            assert_eq!(found(nothing), None, "{nothing:?}");
        }
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
