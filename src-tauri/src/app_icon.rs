//! The picture a program has on this computer, as the system hands it out: what the taskbar, the Dock or the start
//! menu shows for it. Of a player (`widgets/media`), and of an AI or an agent whose program is installed here.
//!
//! Nothing is fetched for a picture and none is written down: it is made small, kept in memory, and shown in Nobi's own
//! windows.

use std::collections::BTreeMap;
use std::sync::OnceLock;
#[cfg(any(target_os = "macos", test))]
use std::{
    sync::{mpsc, Mutex, PoisonError},
    thread::{Builder, JoinHandle},
    time::Duration,
};

use base64::{engine::general_purpose::STANDARD, Engine};

#[cfg(target_os = "linux")]
#[path = "app_icon/linux.rs"]
mod here;
#[cfg(target_os = "macos")]
#[path = "app_icon/mac.rs"]
mod here;
#[cfg(windows)]
#[path = "app_icon/win.rs"]
mod here;

#[cfg(windows)]
pub use here::look_up;
#[cfg(not(windows))]
pub use here::of_program;

/// So many pixels a side…
const SIDE: u32 = 64;
/// …and no longer than this, as the address a page shows it by.
const MOST: usize = 40 * 1024;

/// The AIs and agents that may be a program here, by the name the system lists it under. Whom each stands for is said
/// in `PROGRAMS` (src/ui/app-mark.ts), which contract.rs holds to this.
pub const APPS: [&str; 23] = [
    "Amp",
    "Antigravity",
    "ChatGPT",
    "Claude",
    "CodeBuddy",
    "Codex",
    "Cursor",
    "Devin",
    "Factory",
    "Gemini",
    "GitHub Copilot",
    "Goose",
    "Grok",
    "Kimi",
    "Kiro",
    "MiniMax Code",
    "Ollama",
    "OpenCode",
    "Qoder",
    "Qwen",
    "Trae",
    "Trae CN",
    "ZCode",
];

/// The pictures of those that are installed, by that name. They are looked for once.
#[tauri::command(async)]
pub fn app_pictures() -> BTreeMap<&'static str, String> {
    static FOUND: OnceLock<BTreeMap<&'static str, String>> = OnceLock::new();
    let find = |app| Some((app, here::of_program(&crate::open::start_of(app)?)?));
    FOUND.get_or_init(|| APPS.into_iter().filter_map(find).collect()).clone()
}

/// Something the system may never answer. macOS' service for pictures has been seen to hang for three quarters of an hour,
/// and whoever waited there hung with it: a player's card, or the page that asked for the logos.
#[cfg(any(target_os = "macos", test))]
pub struct MayHang(Mutex<Option<JoinHandle<()>>>);

#[cfg(any(target_os = "macos", test))]
impl MayHang {
    /// So long is waited for one answer.
    pub const PATIENCE: Duration = Duration::from_secs(3);

    pub const fn new() -> Self {
        Self(Mutex::new(None))
    }

    /// What `ask` comes to, unless that takes longer than `patience`. As long as one question hangs no other is put, as
    /// each would keep a thread.
    pub fn asks<T: Send + 'static>(&self, patience: Duration, ask: impl FnOnce() -> T + Send + 'static) -> Option<T> {
        let mut last = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if last.as_ref().is_some_and(|last| !last.is_finished()) {
            return None;
        }
        let (told, hears) = mpsc::channel();
        let asked = Builder::new().name("asks-the-system".into()).spawn(move || drop(told.send(ask()))).ok()?;
        let said = hears.recv_timeout(patience);
        *last = match said {
            Err(mpsc::RecvTimeoutError::Timeout) => Some(asked),
            _ => asked.join().ok().and(None),
        };
        said.ok()
    }
}

/// The address a page shows it by. None for one that is too large, or that has nothing in it.
fn address(kind: &str, picture: &[u8]) -> Option<String> {
    let address = format!("data:image/{kind};base64,{}", STANDARD.encode(picture));
    (!picture.is_empty() && address.len() <= MOST).then_some(address)
}

/// Pixels as Windows' shell hands them out (blue, green, red, how solid), the other way round. The shell has
/// multiplied the colours by how solid they are; in a file they stand as they are.
#[cfg(any(windows, test))]
fn as_in_a_file(mut pixels: Vec<u8>) -> Vec<u8> {
    // An old picture says of no pixel how solid it is: all of them are.
    let old = pixels.as_chunks::<4>().0.iter().all(|p| p[3] == 0);
    for p in pixels.as_chunks_mut::<4>().0 {
        match u32::from(p[3]) {
            0 if old => p[3] = 255,
            0 => {}
            solid => p[..3].iter_mut().for_each(|c| *c = (u32::from(*c) * 255 / solid).min(255) as u8),
        }
        p.swap(0, 2);
    }
    pixels
}

/// Pixels (red, green, blue, how solid; the top line first) as a PNG file.
#[cfg(any(windows, all(test, target_os = "linux")))]
fn png(wide: u32, pixels: &[u8]) -> Option<Vec<u8>> {
    use std::io::Write;
    let line = wide as usize * 4;
    if line == 0 || pixels.is_empty() || !pixels.len().is_multiple_of(line) {
        return None;
    }
    let mut packed = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::default());
    for line in pixels.chunks_exact(line) {
        // Each says first how it was changed to pack well: not at all.
        packed.write_all(&[0]).ok()?;
        packed.write_all(line).ok()?;
    }
    let packed = packed.finish().ok()?;
    let mut about = [wide, (pixels.len() / line) as u32].map(u32::to_be_bytes).concat();
    // Eight bits a colour, four of them; the rest is what every PNG has.
    about.extend([8, 6, 0, 0, 0]);
    let mut file = b"\x89PNG\r\n\x1a\n".to_vec();
    for (name, part) in [(b"IHDR", about), (b"IDAT", packed), (b"IEND", Vec::new())] {
        file.extend((part.len() as u32).to_be_bytes());
        let from = file.len();
        file.extend(name);
        file.extend(part);
        let mut sum = flate2::Crc::new();
        sum.update(&file[from..]);
        file.extend(sum.sum().to_be_bytes());
    }
    Some(file)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_hangs_is_waited_for_once_and_no_longer() {
        let system = MayHang::new();
        let (lets_go, holds) = mpsc::channel::<()>();
        assert_eq!(system.asks(MayHang::PATIENCE, || 1), Some(1));
        assert_eq!(system.asks(Duration::from_millis(50), move || holds.recv().is_ok()), None);
        let began = std::time::Instant::now();
        assert_eq!(system.asks(MayHang::PATIENCE, || 2), None, "one hangs already");
        assert!(began.elapsed() < Duration::from_secs(1));
        lets_go.send(()).unwrap();
        while system.asks(MayHang::PATIENCE, || 3) != Some(3) {
            assert!(began.elapsed() < Duration::from_secs(20), "it answers again, so it is asked again");
        }
    }

    #[test]
    fn a_picture_too_large_is_none() {
        assert_eq!(address("png", b"abc").as_deref(), Some("data:image/png;base64,YWJj"));
        assert_eq!(address("png", b""), None);
        let room = (MOST - "data:image/png;base64,".len()) / 4 * 3;
        assert_eq!(address("png", &vec![0; room]).map(|address| address.len() <= MOST), Some(true));
        assert_eq!(address("png", &vec![0; room + 3]), None);
    }

    #[test]
    fn a_picture_of_windows_stands_in_a_file_as_it_is() {
        let pixels = [[0, 0, 128, 128], [0, 0, 0, 0], [255, 0, 0, 255], [255, 255, 255, 255]].concat();
        let its = [[255, 0, 0, 128], [0, 0, 0, 0], [0, 0, 255, 255], [255, 255, 255, 255]].concat();
        assert_eq!(as_in_a_file(pixels), its, "the red is itself again");
        assert_eq!(as_in_a_file(vec![1, 2, 3, 0]), [3, 2, 1, 255], "nothing in it is said to be solid: all is");
    }

    /// Read back by the desktop's own reader.
    #[test]
    #[cfg(target_os = "linux")]
    fn a_png_of_ours_is_one() {
        let pixels =
            [[255, 0, 0, 128], [0, 0, 0, 0], [0, 0, 255, 255], [9, 8, 7, 255], [1, 2, 3, 4], [5, 6, 7, 8]].concat();
        let file = png(2, &pixels).unwrap();
        let dir = std::env::temp_dir().join(format!("nobi-png-{}", std::process::id()));
        std::fs::write(&dir, &file).unwrap();
        let read = gtk::gdk_pixbuf::Pixbuf::from_file(&dir);
        std::fs::remove_file(&dir).unwrap();
        let read = read.unwrap();
        assert_eq!((read.width(), read.height(), read.n_channels()), (2, 3, 4));
        let bytes = read.read_pixel_bytes();
        let lines: Vec<u8> = bytes.chunks(read.rowstride() as usize).flat_map(|line| line[..8].to_vec()).collect();
        assert_eq!(lines, pixels);
        assert_eq!((png(0, &pixels), png(4, &pixels), png(2, &[])), (None, None, None), "half a line is none");
    }

    /// What this computer has: `cargo test -- --ignored pictures_here --nocapture`.
    #[test]
    #[ignore = "looks at the programs of this computer"]
    fn the_pictures_here() {
        for (app, address) in app_pictures() {
            println!("{app}: {} bytes, {}…", address.len(), &address[..30]);
        }
    }
}
