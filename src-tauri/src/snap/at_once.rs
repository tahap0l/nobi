//! Many files of a turn, written down at once. git puts each that it hasn't got into a file of its own, and on Windows
//! the virus scanner looks at every one of those before the next: two thousand small files took twenty seconds and more
//! there, and half a second in one pack. git writes into a pack what it can hand on as it lies there, without making
//! anything else of it, so that is what it is given here; all the rest it sees to itself afterwards, as ever.

use std::path::Path;
use std::time::SystemTime;

use super::{args, Why};
use crate::worktrees::git::Git;

/// Fewer are written as quickly one by one.
const MANY: usize = 20;
/// A larger one is worth a file of its own.
const SMALL: u64 = 1 << 20;

/// How a file lay there.
type Stamp = (u64, Option<SystemTime>);

fn stamp(path: &Path) -> Option<Stamp> {
    let meta = std::fs::symlink_metadata(path).ok()?;
    meta.is_file().then(|| (meta.len(), meta.modified().ok()))
}

/// None for one that git may make something else of on its way in: with another line's end in it than git's own, every
/// setting for those changes it, and without, none does.
fn as_it_lies(path: &Path) -> Option<Stamp> {
    let stamp = stamp(path).filter(|(len, _)| *len <= SMALL)?;
    let text = std::fs::read(path).ok()?;
    (!text.contains(&b'\r')).then_some(stamp)
}

fn listed<'a>(names: impl Iterator<Item = &'a str>) -> Vec<u8> {
    names.flat_map(|name| [name.as_bytes(), b"\0"].concat()).collect()
}

/// Takes those of `names` into the index that can go there as they lie. Whatever comes of it, git has to look at the
/// folder itself after that.
pub fn take(git: &Git, root: &Path, names: &[&str]) -> Result<(), Why> {
    if names.len() < MANY {
        return Ok(());
    }
    let mut plain: Vec<(&str, Stamp)> =
        names.iter().filter_map(|name| Some((*name, as_it_lies(&root.join(name))?))).collect();
    // These two change a file whatever is in it.
    let ask = args(&["check-attr", "-z", "--stdin", "ident", "working-tree-encoding"]);
    let Ok(said) = git.told(&ask, listed(plain.iter().map(|(name, _)| *name))) else { return Ok(()) };
    let said = String::from_utf8_lossy(&said);
    let parts: Vec<&str> = said.split('\0').collect();
    let changed = parts.as_chunks::<3>().0.iter().filter(|[_, _, how]| !matches!(*how, "unspecified" | "unset"));
    let changed: Vec<&str> = changed.map(|[name, ..]| *name).collect();
    plain.retain(|(name, _)| !changed.contains(name));
    if plain.len() < MANY {
        return Ok(());
    }
    let mut add = vec!["--literal-pathspecs", "-c", "core.autocrlf=false", "-c", "core.bigFileThreshold=1"];
    add.extend(args(&["add", "--pathspec-from-file=-", "--pathspec-file-nul"]));
    // An older git knows nothing of some of this, and one file may have gone meanwhile: then it is the long way.
    let _ = git.without_attributes().told(&add, listed(plain.iter().map(|(name, _)| *name)));
    // One that was written to since it was looked at may have been another by the time git read it.
    let since: Vec<&str> =
        plain.iter().filter(|(name, was)| stamp(&root.join(name)) != Some(*was)).map(|(name, _)| *name).collect();
    if !since.is_empty() {
        git.told(&args(&["update-index", "--force-remove", "-z", "--stdin"]), listed(since.into_iter()))?;
    }
    Ok(())
}
