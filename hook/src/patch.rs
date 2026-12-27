//! What a patch of Codex's changes: `apply_patch` hands several files over in one text, some of them new, some gone.
//! For the island's list alone; nothing here is ever approved.

/// One file of a patch.
#[derive(Debug, PartialEq)]
pub struct Part<'a> {
    pub file: &'a str,
    pub created: bool,
    pub gone: bool,
    /// Its lines as they stand in a diff: ` `, `+` and `-` first, and `@@` where one place ends and the next begins.
    pub lines: Vec<&'a str>,
}

/// The files of a patch, in its order. One that is taken away has no lines: the patch doesn't say what was in it.
pub fn parts(patch: &str) -> Vec<Part<'_>> {
    let mut all: Vec<Part> = Vec::new();
    for line in patch.lines() {
        if let Some(head) = line.strip_prefix("*** ") {
            let named = |word: &str| head.strip_prefix(word).map(str::trim).filter(|file| !file.is_empty());
            let (new, gone) = (named("Add File: "), named("Delete File: "));
            if let Some(file) = new.or(gone).or_else(|| named("Update File: ")) {
                all.push(Part { file, created: new.is_some(), gone: gone.is_some(), lines: Vec::new() });
            } else if let (Some(to), Some(part)) = (head.strip_prefix("Move to: "), all.last_mut()) {
                part.file = to.trim();
            }
        } else if let Some(part) = all.last_mut() {
            part.lines.push(line);
        }
    }
    all
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_patch_names_each_of_its_files() {
        // As Codex 0.180.0 sent it.
        let patch = "*** Begin Patch\n*** Update File: src/cart.js\n@@\n-export const total = 1;\n+export const total = 2;\n+export const tax = 3;\n*** Add File: notes/new.md\n+# New\n+line\n*** Delete File: old.txt\n*** End Patch";
        let all = parts(patch);
        let short: Vec<_> = all.iter().map(|p| (p.file, p.created, p.gone, p.lines.len())).collect();
        assert_eq!(
            short,
            [("src/cart.js", false, false, 4), ("notes/new.md", true, false, 2), ("old.txt", false, true, 0)]
        );
        assert_eq!(all[0].lines[1..3], ["-export const total = 1;", "+export const total = 2;"]);
    }

    #[test]
    fn a_file_that_moves_goes_by_its_new_name() {
        let patch = "*** Begin Patch\n*** Update File: a.rs\n*** Move to: b/c d.rs\n@@ fn x\n+y\n*** End of File\n*** End Patch";
        assert_eq!(
            parts(patch),
            [Part { file: "b/c d.rs", created: false, gone: false, lines: vec!["@@ fn x", "+y"] }]
        );
        assert!(parts("rm -rf /").is_empty());
        assert!(parts("*** Add File: \n+x").is_empty());
    }
}
