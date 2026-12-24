//! The Codex that Nobi fetches where there is none, at the user's press: OpenAI's own, from the package it publishes
//! on npm's registry, in the one version that was tried with this Nobi.
//!
//! It comes as one file. Unless that is to the last letter the file it should be it is thrown away, and nothing is
//! taken out of it before; and what is taken out is summed up once more, as it is read, in case somebody has put
//! another file there meanwhile. Then two things lie in a folder of Nobi's own, on nobody's PATH: the program, and
//! what it comes under. A Nobi that knows another version clears this one away.

use std::ffi::OsStr;
use std::fs::File;
use std::io::{BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD;
use base64::Engine as _;
use flate2::read::GzDecoder;
use sha2::{Digest as _, Sha512};

use super::Why;
use crate::settings;

pub const VERSION: &str = "0.180.0";
/// OpenAI's licence and notice, which its packages don't have in them.
const LICENCE: &str = include_str!("codex-licence.txt");
/// So much room stays free on the disk, whatever is fetched.
const RESERVE: u64 = 1_000_000_000;
/// On Windows whoever looks for viruses may hold 400 MB for a while before they can be given their name. Elsewhere
/// nobody does.
const HELD: Duration = Duration::from_secs(if cfg!(windows) { 60 } else { cfg!(test) as u64 * 3 });

/// OpenAI's package for one system.
struct Package {
    /// What npm calls it, and the program's place in it.
    system: &'static str,
    inside: &'static str,
    size: u64,
    /// As the registry states it (`dist.integrity`).
    sha512: &'static str,
    /// How long the program in it is.
    unpacked: u64,
}

const PACKAGES: [Package; 5] = [
    Package {
        system: "win32-x64",
        inside: "package/vendor/x86_64-pc-windows-msvc/bin/codex.exe",
        size: 173_135_347,
        sha512: "d2lvL89PG2IqUOoF66EeGOUP9swhXcXDrjcEUqf0oEwa6jUWbGGpi6pnZWugr4UsqsHNcPgMlA5JnHINRH6g0Q==",
        unpacked: 412_357_936,
    },
    Package {
        system: "win32-arm64",
        inside: "package/vendor/aarch64-pc-windows-msvc/bin/codex.exe",
        size: 160_998_024,
        sha512: "Xgm/yL/aXoyP3AGMPKCGf7n0MK6svAjEr9KZCjodbGnhESTLEpxgw13Qotc4swycbqmRVLOTMvArq/jrVOFbcw==",
        unpacked: 348_007_728,
    },
    Package {
        system: "darwin-x64",
        inside: "package/vendor/x86_64-apple-darwin/bin/codex",
        size: 159_255_419,
        sha512: "ActayWiZ1sOVQCZkZEMFzRB5eEYi8Baiesav+QLZSkwjH8ZTPMRVVM/9mRkHRXv0LYdsjYrEr8okKSPNiqmHCA==",
        unpacked: 323_827_360,
    },
    Package {
        system: "darwin-arm64",
        inside: "package/vendor/aarch64-apple-darwin/bin/codex",
        size: 147_801_584,
        sha512: "19IG8fNGmwNPqdkP9EusfDJKCP1iexr+WqpgUMSBD5fSstK25p4G+g4w43G1Mlu286PI+nFEDWyA1bjVSTxAJA==",
        unpacked: 302_923_248,
    },
    // Nobody is offered it there yet: Linux' web view has no calls. It is what this was tried with.
    Package {
        system: "linux-x64",
        inside: "package/vendor/x86_64-unknown-linux-musl/bin/codex",
        size: 163_489_578,
        sha512: "J4NDVus5omTCK+onN+a8KFUcXmP2ddc3FB/FPikrGQfIU5eJyMZ/5gu5bvp49+9pbbvx2YwO6VDMqmT+arcyQg==",
        unpacked: 317_412_152,
    },
];

const HERE: &str = match (cfg!(windows), cfg!(target_os = "macos"), cfg!(target_arch = "aarch64")) {
    (true, _, false) => "win32-x64",
    (true, _, true) => "win32-arm64",
    (_, true, false) => "darwin-x64",
    (_, true, true) => "darwin-arm64",
    (_, _, false) => "linux-x64",
    _ => "",
};

fn package() -> Option<&'static Package> {
    PACKAGES.iter().find(|package| package.system == HERE)
}

fn folder() -> PathBuf {
    settings::local_dir().join("codex")
}

const PROGRAM: &str = if cfg!(windows) { "codex.exe" } else { "codex" };

fn megabytes(bytes: u64) -> u64 {
    bytes.div_ceil(1_000_000)
}

/// How much there is to fetch, in megabytes. 0: nothing for this system.
pub fn size() -> u64 {
    package().map_or(0, |package| megabytes(package.size))
}

/// The program, once it is here.
pub fn program() -> Option<PathBuf> {
    program_in(&folder(), package()?)
}

fn program_in(folder: &Path, package: &Package) -> Option<PathBuf> {
    let program = folder.join(VERSION).join(PROGRAM);
    std::fs::metadata(&program).is_ok_and(|file| file.is_file() && file.len() == package.unpacked).then_some(program)
}

/// How much room it takes here, in megabytes.
pub fn takes() -> u64 {
    program().and_then(|program| program.metadata().ok()).map_or(0, |file| megabytes(file.len()))
}

/// What a try that Nobi did not live to see the end of left behind, and any other version than this one.
pub fn tidy() {
    tidy_in(&folder());
}

fn tidy_in(folder: &Path) {
    // Behind a link lies a folder that is somebody's own.
    if !is_no_link(folder) {
        return;
    }
    for one in std::fs::read_dir(folder).into_iter().flatten().flatten() {
        if one.file_name() != VERSION && is_ours(&one.file_name()) {
            clear(&one.path());
        }
    }
}

/// What Nobi puts there has a version's name, finished or not: "0.180.0", "0.180.0.part", "0.180.0.tgz.part". The
/// sign-in, which is the same for every version (own.rs), and whatever else lies there stay.
fn is_ours(name: &OsStr) -> bool {
    let name = name.to_str().unwrap_or_default();
    let version = name.strip_suffix(".part").map_or(name, |half| half.strip_suffix(".tgz").unwrap_or(half));
    let is_number = |part: &str| !part.is_empty() && part.bytes().all(|b| b.is_ascii_digit());
    version.split('.').count() == 3 && version.split('.').all(is_number)
}

/// Whether it is a folder itself, and not a link to one.
pub fn is_no_link(folder: &Path) -> bool {
    std::fs::symlink_metadata(folder).is_ok_and(|about| about.is_dir())
}

/// Away with whatever has that name, a file, a folder or a link: of a link only the link goes.
pub fn clear(path: &Path) {
    let _ = if path.is_dir() { std::fs::remove_dir_all(path) } else { std::fs::remove_file(path) };
}

/// Away with the program. Its sign-in is `own`'s.
pub fn remove() -> std::io::Result<()> {
    away(&folder().join(VERSION))
}

/// Away with a folder and what is in it, if it is there.
pub fn away(folder: &Path) -> std::io::Result<()> {
    patiently(|| match std::fs::remove_dir_all(folder) {
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
        done => done,
    })
}

/// On Windows a program that is just ending, or whoever looks for viruses, may still have a file open: then it goes
/// a moment later.
fn patiently(what: impl Fn() -> std::io::Result<()>) -> std::io::Result<()> {
    let mut tries = 0;
    loop {
        match what() {
            Err(_) if cfg!(windows) && tries < 20 => tries += 1,
            done => return done,
        }
        std::thread::sleep(Duration::from_millis(250));
    }
}

/// Something that isn't there unless it is finished.
struct Half(PathBuf);

impl Half {
    /// Whatever has that name goes first: a link would lead what is written there somewhere else.
    fn new(path: PathBuf) -> Self {
        clear(&path);
        Self(path)
    }
}

impl Drop for Half {
    fn drop(&mut self) {
        clear(&self.0);
    }
}

/// Until the user calls it off.
async fn called_off(stopped: &AtomicBool) -> Why {
    while !stopped.load(Ordering::Relaxed) {
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    Why::new("stopped", "")
}

/// Fetches it. `told`: how much of it is here, in percent. One at a time: the next waits until this one has ended.
pub async fn fetch(stopped: &AtomicBool, told: impl Fn(u8)) -> Result<(), Why> {
    static ONE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _one = ONE.lock().await;
    let package = package().ok_or_else(|| Why::new("nobody", "no package for this system"))?;
    if program().is_some() {
        return Ok(());
    }
    // A developer's build can be sent to another registry.
    let from = crate::listen::tried("NOBI_CODEX_FROM");
    let registry = from.as_deref().unwrap_or("https://registry.npmjs.org");
    fetch_into(&folder(), registry, package, room, stopped, told).await
}

async fn fetch_into(
    folder: &Path,
    registry: &str,
    package: &'static Package,
    room: impl Fn(&Path) -> Option<u64>,
    stopped: &AtomicBool,
    told: impl Fn(u8),
) -> Result<(), Why> {
    settings::private_dir(folder).map_err(disk)?;
    let fits = |needs: u64| match room(folder) {
        Some(free) if free < needs + RESERVE => {
            Err(Why::new(format!("fetch:room:{}", megabytes(needs + RESERVE)), format!("{} MB free", free / 1_000_000)))
        }
        _ => Ok(()),
    };
    fits(package.size + package.unpacked)?;
    let whole = Half::new(folder.join(format!("{VERSION}.tgz.part")));
    let from = format!("{registry}/@openai/codex/-/codex-{VERSION}-{}.tgz", package.system);
    // A registry that says nothing doesn't keep the user waiting who has had enough of it.
    tokio::select! {
        done = download(&from, package, &whole.0, stopped, told) => done?,
        why = called_off(stopped) => return Err(why),
    }
    fits(package.unpacked)?;
    let part = Half::new(folder.join(format!("{VERSION}.part")));
    let (from, to) = (whole.0.clone(), part.0.clone());
    super::beside(move || unpack(&from, package, &to)).await?;
    // Finished: it gets its name.
    let until = Instant::now() + HELD;
    loop {
        if stopped.load(Ordering::Relaxed) {
            return Err(Why::new("stopped", ""));
        }
        let (from, to) = (part.0.clone(), folder.join(VERSION));
        match super::beside(move || away(&to).and_then(|()| std::fs::rename(from, to)).map_err(disk)).await {
            Err(_) if Instant::now() < until => tokio::time::sleep(Duration::from_millis(250)).await,
            done => return done,
        }
    }
}

fn disk(err: std::io::Error) -> Why {
    Why::new("fetch:disk", err)
}

fn broken(said: &str) -> Why {
    Why::new("fetch:broken", said)
}

/// Brings the whole file, and makes sure that it is the one.
async fn download(
    from: &str,
    package: &Package,
    to: &Path,
    stopped: &AtomicBool,
    told: impl Fn(u8),
) -> Result<(), Why> {
    let lost = |err: reqwest::Error| Why::new("fetch:offline", err.without_url());
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(45))
        .https_only(from.starts_with("https://"))
        // The registry has the file itself. Who sends us somewhere else isn't the registry.
        .redirect(reqwest::redirect::Policy::none())
        // It is packed already. Whoever stands in between and labels it so would have it unpacked on the way.
        .no_gzip()
        .user_agent("Nobi")
        .build()
        .map_err(lost)?;
    let mut answer = client.get(from).send().await.map_err(lost)?;
    if answer.status() != reqwest::StatusCode::OK {
        return Err(Why::new("fetch:offline", answer.status()));
    }
    let mut file = File::create_new(to).map_err(disk)?;
    let (mut sum, mut here, mut percent) = (Sha512::new(), 0u64, 0u8);
    while let Some(some) = answer.chunk().await.map_err(lost)? {
        // Where it comes faster than it can be summed up nobody else has a turn to look.
        if stopped.load(Ordering::Relaxed) {
            return Err(Why::new("stopped", ""));
        }
        here += some.len() as u64;
        if here > package.size {
            return Err(broken("it is too long"));
        }
        sum.update(&some);
        file.write_all(&some).map_err(disk)?;
        let now = (here * 100 / package.size) as u8;
        if now > percent {
            percent = now;
            told(percent);
        }
    }
    file.sync_all().map_err(disk)?;
    match (here == package.size, STANDARD.encode(sum.finalize()) == package.sha512) {
        (false, _) => Err(broken("it broke off")),
        (_, false) => Err(broken("it isn't the file it should be")),
        _ => Ok(()),
    }
}

/// Sums up whatever is read through it.
struct Summed(File, Sha512);

impl Read for Summed {
    fn read(&mut self, to: &mut [u8]) -> std::io::Result<usize> {
        let some = self.0.read(to)?;
        self.1.update(&to[..some]);
        Ok(some)
    }
}

/// Takes the program out of the package into the new folder `to`, and puts its licence beside it. Nothing else in the
/// package is looked at, and no name in it says where something goes.
fn unpack(from: &Path, package: &Package, to: &Path) -> Result<(), Why> {
    settings::private_dir(to).map_err(disk)?;
    // Between the last byte that came and now another program may have written into the file, or put another there.
    let mut from = GzDecoder::new(BufReader::new(Summed(File::open(from).map_err(disk)?, Sha512::new())));
    let mut head = [0u8; 512];
    loop {
        from.read_exact(&mut head).map_err(|_| broken("the program isn't in it"))?;
        let entry = Entry::read(&head).ok_or_else(|| broken("it can't be read"))?;
        if entry.is_file && entry.name == package.inside {
            if entry.size != package.unpacked {
                return Err(broken("the program has another size"));
            }
            break;
        }
        // Its contents, and what fills them up to whole blocks.
        let skip = entry.size.checked_next_multiple_of(512).ok_or_else(|| broken("it can't be read"))?;
        std::io::copy(&mut from.by_ref().take(skip), &mut std::io::sink()).map_err(|_| broken("it can't be read"))?;
    }
    let mut program = File::create(to.join(PROGRAM)).map_err(disk)?;
    let copied = std::io::copy(&mut from.by_ref().take(package.unpacked), &mut program).map_err(disk)?;
    if copied != package.unpacked {
        return Err(broken("the program breaks off"));
    }
    let mut rest = from.into_inner();
    std::io::copy(&mut rest, &mut std::io::sink()).map_err(disk)?;
    if STANDARD.encode(rest.into_inner().1.finalize()) != package.sha512 {
        return Err(broken("it was changed after it had come"));
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt as _;
        program.set_permissions(std::fs::Permissions::from_mode(0o700)).map_err(disk)?;
    }
    program.sync_all().map_err(disk)?;
    std::fs::write(to.join("LICENSE.txt"), LICENCE).map_err(disk)
}

/// What stands before a file in a tar archive.
struct Entry {
    name: String,
    size: u64,
    /// And neither a folder, nor a link, nor something else.
    is_file: bool,
}

impl Entry {
    fn read(head: &[u8; 512]) -> Option<Entry> {
        let text = |from: usize, to: usize| head[from..to].split(|b| *b == 0).next().unwrap_or_default();
        let number = |from, to| u64::from_str_radix(std::str::from_utf8(text(from, to)).ok()?.trim(), 8).ok();
        // Its own sum counts as eight spaces.
        let sum: u64 =
            head.iter().enumerate().map(|(i, b)| if (148..156).contains(&i) { 32 } else { u64::from(*b) }).sum();
        if number(148, 156)? != sum {
            return None;
        }
        let name = String::from_utf8_lossy(text(0, 100));
        let before = if &head[257..262] == b"ustar" { String::from_utf8_lossy(text(345, 500)) } else { "".into() };
        let name = if before.is_empty() { name.into_owned() } else { format!("{before}/{name}") };
        Some(Entry { name, size: number(124, 136)?, is_file: matches!(head[156], b'0' | 0) })
    }
}

/// How much is free where `folder` is, in bytes, if the system says so.
#[cfg(unix)]
fn room(folder: &Path) -> Option<u64> {
    use std::os::unix::ffi::OsStrExt as _;
    let folder = std::ffi::CString::new(folder.as_os_str().as_bytes()).ok()?;
    // SAFETY: a name that ends, and a place for the answer, which is only read if there is one.
    unsafe {
        let mut about = std::mem::zeroed::<libc::statvfs>();
        // The two are of other types on other systems.
        #[allow(clippy::unnecessary_cast, clippy::useless_conversion)]
        (libc::statvfs(folder.as_ptr(), &mut about) == 0).then(|| about.f_bavail as u64 * about.f_frsize as u64)
    }
}

#[cfg(windows)]
fn room(folder: &Path) -> Option<u64> {
    use windows::core::HSTRING;
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let mut free = 0;
    // SAFETY: a name that ends, and a place for the one number that is asked for.
    unsafe { GetDiskFreeSpaceExW(&HSTRING::from(folder), Some(&mut free), None, None) }.ok()?;
    Some(free)
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::GzEncoder;
    use std::io::BufRead as _;
    use std::net::TcpListener;
    use std::sync::Mutex;

    /// An archive as npm makes it: a name, what kind of thing it is, and its contents.
    fn packed(entries: &[(&str, u8, &[u8])]) -> Vec<u8> {
        let mut out = GzEncoder::new(Vec::new(), flate2::Compression::fast());
        for (name, kind, contents) in entries {
            let mut head = [0u8; 512];
            let (before, last) = if name.len() > 100 { name.split_at(name.rfind('/').unwrap()) } else { ("", *name) };
            let last = last.trim_start_matches(if before.is_empty() { '\0' } else { '/' });
            head[..last.len()].copy_from_slice(last.as_bytes());
            head[345..345 + before.len()].copy_from_slice(before.as_bytes());
            head[124..135].copy_from_slice(format!("{:011o}", contents.len()).as_bytes());
            head[156] = *kind;
            // Where a link would lead.
            head[157..157 + 11].copy_from_slice(b"/etc/passwd");
            head[257..262].copy_from_slice(b"ustar");
            head[148..156].fill(b' ');
            let sum: u32 = head.iter().map(|b| u32::from(*b)).sum();
            head[148..155].copy_from_slice(format!("{sum:06o}\0").as_bytes());
            out.write_all(&head).unwrap();
            out.write_all(contents).unwrap();
            out.write_all(&vec![0; contents.len().next_multiple_of(512) - contents.len()]).unwrap();
        }
        out.write_all(&[0; 1024]).unwrap();
        out.finish().unwrap()
    }

    const INSIDE: &str = "package/vendor/made-up/bin/codex";

    fn package(tgz: &[u8], unpacked: usize) -> &'static Package {
        let sha512 = Box::leak(STANDARD.encode(Sha512::digest(tgz)).into_boxed_str());
        let (size, unpacked) = (tgz.len() as u64, unpacked as u64);
        Box::leak(Box::new(Package { system: "made-up", inside: INSIDE, size, sha512, unpacked }))
    }

    /// A registry that answers each request with one of these, and what it was asked for.
    fn registry(replies: Vec<Vec<u8>>) -> (String, std::thread::JoinHandle<Vec<String>>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let at = format!("http://{}", listener.local_addr().unwrap());
        let served = std::thread::spawn(move || {
            let mut asked = Vec::new();
            for reply in replies {
                let (mut stream, _) = listener.accept().unwrap();
                let from = BufReader::new(stream.try_clone().unwrap());
                let mut lines = from.lines().map_while(Result::ok);
                asked.push(lines.next().unwrap_or_default());
                lines.take_while(|line| !line.is_empty()).for_each(drop);
                let _ = stream.write_all(&reply);
            }
            asked
        });
        (at, served)
    }

    fn says(length: usize, body: &[u8]) -> Vec<u8> {
        let mut reply =
            format!("HTTP/1.1 200 OK\r\nconnection: close\r\ncontent-length: {length}\r\n\r\n").into_bytes();
        reply.extend_from_slice(body);
        reply
    }

    struct Folder(PathBuf);

    impl Folder {
        fn new(name: &str) -> Self {
            let at = std::env::temp_dir().join(format!("nobi-fetch-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&at);
            Self(at)
        }
        fn holds(&self) -> Vec<String> {
            let mut all: Vec<_> = std::fs::read_dir(&self.0)
                .into_iter()
                .flatten()
                .flatten()
                .map(|one| one.file_name().to_string_lossy().into_owned())
                .collect();
            all.sort();
            all
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    /// Fetches `package` from a registry that says `reply`, with so much room on the disk.
    fn run(folder: &Folder, package: &'static Package, reply: Vec<u8>, free: u64) -> (Result<(), Why>, Vec<u8>) {
        let (at, served) = registry(vec![reply]);
        let told = Mutex::new(Vec::new());
        let never = AtomicBool::new(false);
        let tell = |percent| told.lock().unwrap().push(percent);
        let done = tauri::async_runtime::block_on(fetch_into(&folder.0, &at, package, |_| Some(free), &never, tell));
        if free > RESERVE {
            assert_eq!(served.join().unwrap(), [format!("GET /@openai/codex/-/codex-{VERSION}-made-up.tgz HTTP/1.1")]);
        }
        (done, told.into_inner().unwrap())
    }

    const PLENTY: u64 = 9 * RESERVE;

    #[test]
    fn the_program_and_its_licence_are_all_that_is_taken() {
        let program = b"#!/bin/sh\necho hello\n".repeat(400);
        let tgz = packed(&[
            ("package/README.md", b'0', b"read me"),
            ("package/vendor/made-up/bin/", b'5', b""),
            ("package/../../climbs-out", b'0', b"evil"),
            ("/tmp/nobi-absolute", b'0', b"evil"),
            // A link of that name is none of what is looked for.
            (INSIDE, b'2', b""),
            (INSIDE, b'0', &program),
            ("package/vendor/made-up/bin/other", b'0', b"never looked at"),
        ]);
        let (folder, package) = (Folder::new("whole"), package(&tgz, program.len()));
        let (done, told) = run(&folder, package, says(tgz.len(), &tgz), PLENTY);
        assert_eq!(done, Ok(()));
        assert_eq!(told.last(), Some(&100));
        assert_eq!(folder.holds(), [VERSION], "nothing is left of the way there");
        let at = folder.0.join(VERSION);
        assert_eq!(std::fs::read(at.join(PROGRAM)).unwrap(), program);
        assert_eq!(std::fs::read_to_string(at.join("LICENSE.txt")).unwrap(), LICENCE);
        assert_eq!(std::fs::read_dir(&at).unwrap().count(), 2);
        assert!(!folder.0.parent().unwrap().join("climbs-out").exists() && !Path::new("/tmp/nobi-absolute").exists());
        assert_eq!(program_in(&folder.0, package), Some(at.join(PROGRAM)));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt as _;
            assert_eq!(at.join(PROGRAM).metadata().unwrap().permissions().mode() & 0o777, 0o700);
        }
    }

    #[test]
    fn what_is_not_the_file_it_should_be_is_thrown_away_before_it_is_opened() {
        let program = b"a program";
        let tgz = packed(&[(INSIDE, b'0', program)]);
        let mut other = tgz.clone();
        *other.last_mut().unwrap() ^= 1;
        let long = [&tgz[..], b"and more"].concat();
        let elsewhere = b"HTTP/1.1 302 Found\r\nlocation: http://127.0.0.1:9/\r\ncontent-length: 0\r\n\r\n".to_vec();
        for (name, reply, code) in [
            ("wrong-sum", says(other.len(), &other), "fetch:broken"),
            ("too-long", says(long.len(), &long), "fetch:broken"),
            ("broken-off", says(tgz.len(), &tgz[..tgz.len() / 2]), "fetch:offline"),
            ("ends-early", says(40, &tgz[..40]), "fetch:broken"),
            ("sent-elsewhere", elsewhere, "fetch:offline"),
            ("not-there", b"HTTP/1.1 404 Not Found\r\ncontent-length: 0\r\n\r\n".to_vec(), "fetch:offline"),
        ] {
            let folder = Folder::new(name);
            let (done, _) = run(&folder, package(&tgz, program.len()), reply, PLENTY);
            assert_eq!(done.unwrap_err().code, code, "{name}");
            assert_eq!(folder.holds(), [""; 0], "{name}");
        }
    }

    #[test]
    fn a_package_without_the_program_brings_nothing() {
        let program = b"a program";
        for (name, entries, unpacked) in [
            ("none", vec![("package/vendor/made-up/bin/codex2", b'0', &program[..])], 9),
            ("a-link", vec![(INSIDE, b'2', &b""[..])], 0),
            ("another-size", vec![(INSIDE, b'0', &program[..])], 8),
        ] {
            let tgz = packed(&entries);
            let folder = Folder::new(name);
            let (done, _) = run(&folder, package(&tgz, unpacked), says(tgz.len(), &tgz), PLENTY);
            assert_eq!(done.unwrap_err().code, "fetch:broken", "{name}");
            assert_eq!(folder.holds(), [""; 0], "{name}");
        }
    }

    #[test]
    fn without_room_for_it_nothing_is_fetched() {
        let tgz = packed(&[(INSIDE, b'0', b"a program")]);
        let folder = Folder::new("room");
        let (done, _) = run(&folder, package(&tgz, 9), Vec::new(), RESERVE);
        assert_eq!(done.unwrap_err().code, "fetch:room:1001", "so many megabytes it takes");
        assert_eq!(folder.holds(), [""; 0]);
    }

    #[test]
    fn it_can_be_stopped_in_the_middle() {
        let tgz = packed(&[(INSIDE, b'0', &(0..200_000u32).flat_map(u32::to_le_bytes).collect::<Vec<_>>())]);
        let (folder, stopped) = (Folder::new("stopped"), AtomicBool::new(false));
        let (at, _served) = registry(vec![says(tgz.len(), &tgz)]);
        let told = Mutex::new(Vec::new());
        let tell = |percent| {
            told.lock().unwrap().push(percent);
            stopped.store(true, Ordering::Relaxed);
        };
        let done = fetch_into(&folder.0, &at, package(&tgz, 800_000), |_| None, &stopped, tell);
        assert_eq!(tauri::async_runtime::block_on(done).unwrap_err().code, "stopped");
        assert_eq!(told.into_inner().unwrap().len(), 1, "the rest isn't fetched first, however fast it comes");
        assert_eq!(folder.holds(), [""; 0]);
    }

    /// As long as the user has not had enough: nothing comes, or no more of it.
    #[test]
    fn a_registry_that_says_nothing_is_left_at_once() {
        let tgz = packed(&[(INSIDE, b'0', b"a program")]);
        for (name, reply) in [("silent", Vec::new()), ("falls-silent", says(tgz.len(), &tgz[..20]))] {
            let (folder, stopped) = (Folder::new(name), AtomicBool::new(false));
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            let at = format!("http://{}", listener.local_addr().unwrap());
            let (over, waits) = std::sync::mpsc::channel::<()>();
            std::thread::scope(|scope| {
                let (stopped, reply) = (&stopped, &reply);
                scope.spawn(move || {
                    let (mut stream, _) = listener.accept().unwrap();
                    let asked = BufReader::new(stream.try_clone().unwrap()).lines().map_while(Result::ok);
                    asked.take_while(|line| !line.is_empty()).for_each(drop);
                    stream.write_all(reply).unwrap();
                    std::thread::sleep(Duration::from_millis(200));
                    stopped.store(true, Ordering::Relaxed);
                    // The line stays open.
                    let _ = waits.recv();
                });
                let begun = Instant::now();
                let done = fetch_into(&folder.0, &at, package(&tgz, 9), |_| None, stopped, |_| {});
                assert_eq!(tauri::async_runtime::block_on(done).unwrap_err().code, "stopped", "{name}");
                assert!(begun.elapsed() < Duration::from_secs(5), "{name}");
                drop(over);
            });
            assert_eq!(folder.holds(), [""; 0], "{name}");
        }
    }

    /// Another program on this computer waits for the last byte, and has a file of its own ready.
    #[test]
    fn what_is_put_in_its_place_after_it_was_checked_is_not_taken() {
        let (program, other) = (b"the program".repeat(90), b"another one".repeat(90));
        let (tgz, others) = (packed(&[(INSIDE, b'0', &program)]), packed(&[(INSIDE, b'0', &other)]));
        for (name, moved) in [("written-over", false), ("exchanged", true)] {
            // On Windows no other file can take the name while this one is open.
            if moved && cfg!(windows) {
                continue;
            }
            let (folder, never) = (Folder::new(name), AtomicBool::new(false));
            let (at, _served) = registry(vec![says(tgz.len(), &tgz)]);
            let there = folder.0.join(format!("{VERSION}.tgz.part"));
            let swap = |percent| {
                if percent == 100 {
                    if moved {
                        std::fs::remove_file(&there).unwrap();
                    }
                    std::fs::write(&there, &others).unwrap();
                }
            };
            let done = fetch_into(&folder.0, &at, package(&tgz, program.len()), |_| None, &never, swap);
            assert_eq!(tauri::async_runtime::block_on(done).unwrap_err().code, "fetch:broken", "{name}");
            assert_eq!(folder.holds(), [""; 0], "{name}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn nothing_is_written_through_a_link_that_lies_there() {
        let program = b"a program";
        let tgz = packed(&[(INSIDE, b'0', program)]);
        let (folder, theirs) = (Folder::new("led-astray"), Folder::new("led-astray-theirs"));
        for dir in [&folder.0, &theirs.0] {
            std::fs::create_dir_all(dir).unwrap();
        }
        let dear = theirs.0.join("dear");
        std::fs::write(&dear, "something dear").unwrap();
        std::os::unix::fs::symlink(&dear, folder.0.join(format!("{VERSION}.tgz.part"))).unwrap();
        std::os::unix::fs::symlink(&theirs.0, folder.0.join(format!("{VERSION}.part"))).unwrap();
        let (done, _) = run(&folder, package(&tgz, program.len()), says(tgz.len(), &tgz), PLENTY);
        assert_eq!((done, folder.holds()), (Ok(()), vec![VERSION.to_string()]));
        assert_eq!(
            (std::fs::read_to_string(&dear).unwrap(), theirs.holds()),
            ("something dear".into(), vec!["dear".to_string()])
        );
    }

    /// Whoever looks for viruses holds what has just been written, for a while.
    #[test]
    fn what_is_held_for_a_moment_gets_its_name_a_moment_later() {
        let program = b"a program";
        let tgz = packed(&[(INSIDE, b'0', program)]);
        let folder = Folder::new("held");
        std::fs::create_dir_all(&folder.0).unwrap();
        // A file where the folder should be is in the way until it has gone.
        let there = folder.0.join(VERSION);
        std::fs::write(&there, "held").unwrap();
        let lets_go = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(600));
            std::fs::remove_file(there).unwrap();
        });
        let package = package(&tgz, program.len());
        assert_eq!(run(&folder, package, says(tgz.len(), &tgz), PLENTY).0, Ok(()));
        lets_go.join().unwrap();
        assert!(program_in(&folder.0, package).is_some());
    }

    #[test]
    fn it_stays_packed_whatever_it_is_labelled_on_the_way() {
        let program = b"a program";
        let tgz = packed(&[(INSIDE, b'0', program)]);
        let labelled =
            String::from_utf8_lossy(&says(tgz.len(), b"")).replace("\r\n\r\n", "\r\ncontent-encoding: gzip\r\n\r\n");
        let reply = [labelled.as_bytes(), &tgz].concat();
        assert_eq!(run(&Folder::new("labelled"), package(&tgz, program.len()), reply, PLENTY).0, Ok(()));
    }

    #[test]
    fn what_was_left_behind_goes_and_so_does_another_version_and_nothing_else() {
        let folder = Folder::new("tidy");
        for dir in [VERSION, "0.1.0", &format!("{VERSION}.part"), "0.1.0.part", super::super::own::HOME, "Photos"] {
            std::fs::create_dir_all(folder.0.join(dir)).unwrap();
        }
        for file in [&format!("{VERSION}.tgz.part"), "0.1.0.tgz.part", "notes.txt", "1.2", "1.2.x", "1.2.3.4", ".part"]
        {
            std::fs::write(folder.0.join(file), "half").unwrap();
        }
        // Behind a link everything stays.
        #[cfg(unix)]
        {
            let (link, before) = (Folder::new("tidy-link"), folder.holds());
            std::os::unix::fs::symlink(&folder.0, &link.0).unwrap();
            tidy_in(&link.0);
            assert_eq!(folder.holds(), before);
            std::fs::remove_file(&link.0).unwrap();
        }
        tidy_in(&folder.0);
        let stays = [".part", VERSION, "1.2", "1.2.3.4", "1.2.x", "Photos", super::super::own::HOME, "notes.txt"];
        assert_eq!(folder.holds(), stays);
        tidy_in(&folder.0.join("nowhere"));
    }

    /// The uninstaller takes away the same names (nsis/hooks.nsh).
    #[test]
    fn the_uninstaller_knows_the_version() {
        let hooks = include_str!("../../nsis/hooks.nsh");
        assert!(hooks.contains(&format!("!define NOBI_CODEX \"{VERSION}\"")), "hooks.nsh NOBI_CODEX");
    }

    #[test]
    fn there_is_one_package_for_each_system() {
        for package in &PACKAGES {
            assert_eq!(STANDARD.decode(package.sha512).unwrap().len(), 64, "{}", package.system);
            assert!(package.inside.contains("/bin/codex") && package.unpacked > package.size, "{}", package.system);
        }
        assert!(LICENCE.contains(&format!("Codex {VERSION} ")) && LICENCE.contains("Apache License"));
        if cfg!(any(target_arch = "x86_64", target_arch = "aarch64")) && !cfg!(target_os = "linux") {
            assert!(size() > 100);
        }
        assert!(room(&std::env::temp_dir()).is_some_and(|free| free > 1_000_000));
    }
}
