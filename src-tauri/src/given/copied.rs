//! Linux: what the user has copied somewhere else. WebKitGTK tells a page what is pasted when that is plain
//! words, and nothing at all as soon as a picture or a file is among it. So Nobi looks itself.

use std::path::PathBuf;

#[cfg(target_os = "linux")]
use gtk::{gdk::SELECTION_CLIPBOARD, Clipboard};

pub enum Copied {
    Files(Vec<PathBuf>),
    Words(String),
    /// As a PNG file.
    Picture(Vec<u8>),
}

/// Asks for it, on the main thread, and hands it to `then` there when it has come: the program it was copied
/// in is asked, which may take its time. A table comes as words and as a picture of itself: the words are meant.
#[cfg(target_os = "linux")]
pub fn ask(then: impl FnOnce(Option<Copied>) + 'static) {
    Clipboard::get(&SELECTION_CLIPBOARD).request_uris(move |board, uris| {
        let files: Vec<PathBuf> =
            uris.iter().filter_map(|uri| gtk::glib::filename_from_uri(uri).ok()).map(|(path, _)| path).collect();
        if !files.is_empty() {
            return then(Some(Copied::Files(files)));
        }
        board.request_text(move |board, text| match text.filter(|text| !text.trim().is_empty()) {
            Some(text) => then(Some(Copied::Words(text.into()))),
            None => board.request_image(move |_, picture| {
                let png = picture.and_then(|picture| picture.save_to_bufferv("png", &[]).ok());
                then(png.map(Copied::Picture));
            }),
        });
    });
}
