//! The relays for other machines, as they come with Nobi: a file for each kind of processor, in the package beside this
//! computer's own.
//!
//! What goes to another machine is what was built with this Nobi, and nothing that came to lie in its place: the sum of
//! each is in the program itself (`NOBI_FAR_X86_64` and `NOBI_FAR_AARCH64` while it is built; release.yml), and is
//! looked at each time. Built without them, as on a developer's computer, Nobi has none to give, and says so.

use std::path::PathBuf;

use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};

/// The processors there is one for, as `uname -m` calls them.
const KINDS: [(&[&str], &str, Option<&str>); 2] = [
    (&["x86_64", "amd64"], "nobi-hook-x86_64", option_env!("NOBI_FAR_X86_64")),
    (&["aarch64", "arm64"], "nobi-hook-aarch64", option_env!("NOBI_FAR_AARCH64")),
];
/// Larger than any.
const LARGEST: u64 = 32 << 20;

/// The version of the relays that come along: Nobi's own.
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

fn kind(processor: &str) -> Option<(&'static str, Option<&'static str>)> {
    KINDS.iter().find(|(names, _, _)| names.contains(&processor)).map(|(_, file, sum)| (*file, *sum))
}

/// Whether there is one for such a processor.
pub fn is_there(processor: &str) -> bool {
    tried(processor).is_some() || kind(processor).is_some_and(|(_, sum)| sum.is_some())
}

/// The relay for such a processor. None: there is none, or what lies there isn't it.
pub fn of(app: &AppHandle, processor: &str) -> Option<Vec<u8>> {
    if let Some(path) = tried(processor) {
        return std::fs::read(path).ok();
    }
    let (file, sum) = kind(processor)?;
    let bytes = places(app, file).iter().find_map(|path| crate::sys::read_at_most(path, LARGEST))?;
    let is_it = is(&bytes, sum?);
    if !is_it {
        crate::log::line(format!("{file} isn't the one this Nobi was built with: it goes nowhere"));
    }
    is_it.then_some(bytes)
}

fn is(bytes: &[u8], sum: &str) -> bool {
    let own: String = Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect();
    own.eq_ignore_ascii_case(sum)
}

fn places(app: &AppHandle, file: &str) -> Vec<PathBuf> {
    let name = format!("far/{file}");
    let packed = app.path().resolve(&name, tauri::path::BaseDirectory::Resource).ok();
    let beside = std::env::current_exe().ok().and_then(|exe| Some(exe.parent()?.to_path_buf()));
    let beside = beside.into_iter().flat_map(|folder| [folder.join(&name), folder.join("../Resources").join(&name)]);
    packed.into_iter().chain(beside).collect()
}

/// One to try a developer's build with, for a machine like this one.
fn tried(processor: &str) -> Option<PathBuf> {
    let set = || std::env::var_os("NOBI_TEST_RELAY").map(PathBuf::from);
    (cfg!(debug_assertions) && processor == std::env::consts::ARCH).then(set).flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_processor_goes_by_the_names_its_system_has_for_it() {
        for (name, file) in
            [("x86_64", "nobi-hook-x86_64"), ("aarch64", "nobi-hook-aarch64"), ("arm64", "nobi-hook-aarch64")]
        {
            assert_eq!(kind(name).unwrap().0, file);
        }
        for name in ["armv7l", "riscv64", "i686", "", "../x"] {
            assert!(kind(name).is_none() && !is_there(name), "{name}");
        }
    }

    #[test]
    fn only_what_this_nobi_was_built_with_goes_anywhere() {
        let sum = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        assert!(is(b"abc", sum) && is(b"abc", &sum.to_uppercase()));
        assert!(!is(b"abd", sum) && !is(b"", sum) && !is(b"abc", ""));
    }
}
