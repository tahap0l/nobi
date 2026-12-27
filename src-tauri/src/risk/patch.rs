//! A patch as Codex applies it (`apply_patch`): one text that changes, adds, moves and takes away several files. Each of
//! them is judged as an agent's own edit of it would be; what a patch asks stays at least MEDIUM, as so much at once does.

/// What a patch does to one file.
#[derive(Debug, PartialEq)]
pub struct Part<'a> {
    pub file: &'a str,
    /// The patch takes it away.
    pub gone: bool,
    /// The lines it puts there.
    pub writes: String,
}

/// The files of a patch, a moved one under both of its names. None: it is no patch as Codex writes them.
pub fn parts(patch: &str) -> Option<Vec<Part<'_>>> {
    let mut all: Vec<Part> = Vec::new();
    for line in patch.lines() {
        if let Some(head) = line.strip_prefix("*** ") {
            let named = |word: &str| head.strip_prefix(word).map(str::trim).filter(|file| !file.is_empty());
            let gone = named("Delete File: ");
            let to =
                gone.or_else(|| named("Add File: ")).or_else(|| named("Update File: ")).or_else(|| named("Move to: "));
            if let Some(file) = to {
                all.push(Part { file, gone: gone.is_some(), writes: String::new() });
            }
        } else if let (Some(added), Some(part)) = (line.strip_prefix('+'), all.last_mut()) {
            part.writes.push_str(added);
            part.writes.push('\n');
        }
    }
    (!all.is_empty()).then_some(all)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_file_of_a_patch_is_read_with_what_is_written_into_it() {
        let patch = "*** Begin Patch\n*** Update File: a.rs\n*** Move to: b.rs\n@@\n-x\n+y\n*** Add File: .env\n+KEY=1\n+B=2\n*** Delete File: old/c.txt\n*** End Patch";
        let all = parts(patch).unwrap();
        let short: Vec<_> = all.iter().map(|p| (p.file, p.gone, p.writes.as_str())).collect();
        assert_eq!(
            short,
            [("a.rs", false, ""), ("b.rs", false, "y\n"), (".env", false, "KEY=1\nB=2\n"), ("old/c.txt", true, "")]
        );
        assert_eq!(parts("git apply x.patch"), None);
        assert_eq!(parts("*** Begin Patch\n*** End Patch"), None);
    }
}
