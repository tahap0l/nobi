//! What the user wants remembered of a project: how it is built, what was decided, how they like it, what isn't to be
//! touched. It is their own text, a page for each project, kept in Nobi's data folder and never in the project.
//!
//! Nothing is written here by itself. The user types it, or presses a button that adds a line about a task that is done,
//! and sees it stand there. It goes along with a message to an agent only when they say so, and then as they see it.
//! What looks like a key or a password is masked before it is written down. Settings switch it off, and delete it.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::audit::now_ms;
use crate::far::Here;
use crate::noted::print_of;
use crate::picker::{Ask, What};
use crate::worktree::Tree;
use crate::{i18n::pick, settings};

/// Longest page, in characters: it is to be read by people, and to go along with a message (launch.rs takes 20,000).
const LONGEST: usize = 8_000;
const MOST_PROJECTS: usize = 500;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Page {
    /// The project's own folder.
    home: String,
    at: u64,
    text: String,
}

/// A project's page, as the island shows it.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize)]
pub struct Notes {
    pub text: String,
    /// Something in it looked like a key and was masked.
    pub masked: bool,
    /// It was longer than a page can be.
    pub cut: bool,
}

fn store() -> PathBuf {
    settings::local_dir().join("projects")
}

/// The project a folder belongs to: a work tree has the page of its project, and a folder without git one of its own.
fn home_of(cwd: &Path) -> String {
    let home = Tree::around(cwd).and_then(|tree| tree.main().or(Some(tree.root))).unwrap_or_else(|| cwd.to_path_buf());
    let home = std::fs::canonicalize(&home).unwrap_or(home);
    home.to_string_lossy().trim_start_matches(r"\\?\").to_string()
}

fn file_of(store: &Path, home: &str) -> PathBuf {
    store.join(format!("{}.json", print_of(home)))
}

fn read(store: &Path, cwd: &Path) -> String {
    let home = home_of(cwd);
    let bytes = crate::sys::read_at_most(&file_of(store, &home), 1 << 20).unwrap_or_default();
    serde_json::from_slice::<Page>(&bytes)
        .ok()
        .filter(|page| page.home == home)
        .map(|page| page.text)
        .unwrap_or_default()
}

/// Writes the page anew; an empty one goes.
fn write(store: &Path, cwd: &Path, text: &str) -> Result<Notes, String> {
    let home = home_of(cwd);
    let file = file_of(store, &home);
    let whole = text.trim_end();
    let clean = crate::redact::redact(whole);
    let kept: String = clean.chars().take(LONGEST).collect();
    let notes = Notes { masked: clean != whole, cut: kept.len() < clean.len(), text: kept };
    if notes.text.trim().is_empty() {
        return match std::fs::remove_file(&file) {
            Err(why) if why.kind() != std::io::ErrorKind::NotFound => Err(why.to_string()),
            _ => Ok(Notes::default()),
        };
    }
    if !file.exists() && std::fs::read_dir(store).is_ok_and(|all| all.count() >= MOST_PROJECTS) {
        return Err("many".into());
    }
    let page = Page { home, at: now_ms(), text: notes.text.clone() };
    let bytes = serde_json::to_vec_pretty(&page).map_err(|e| e.to_string())?;
    settings::replace_private(&file, &bytes).map_err(|e| e.to_string())?;
    Ok(notes)
}

/// How many projects have a page.
fn count(store: &Path) -> usize {
    std::fs::read_dir(store)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.path().extension().is_some_and(|end| end == "json"))
        .count()
}

fn is_off(app: &AppHandle) -> bool {
    !crate::current(app).project_notes
}

/// The page of the project a folder is in; "" where there is none, or they are switched off.
#[tauri::command(async)]
pub fn project_notes(app: AppHandle, cwd: Here) -> Notes {
    if is_off(&app) {
        return Notes::default();
    }
    Notes { text: read(&store(), Path::new(&cwd)), ..Notes::default() }
}

/// Writes it anew, and says what stands there now.
#[tauri::command(async)]
pub fn project_notes_set(app: AppHandle, cwd: Here, text: String) -> Result<Notes, String> {
    if is_off(&app) {
        return Err("off".into());
    }
    write(&store(), Path::new(&cwd), &text)
}

/// Writes it into a file of the user's choice. None: they chose none.
#[tauri::command]
pub async fn project_notes_export(app: AppHandle, cwd: Here) -> Result<Option<String>, String> {
    let text = read(&store(), Path::new(&cwd));
    let ask = Ask {
        name: Some(pick("project-notes.md", "proje-notlari.md").into()),
        kind: Some(("Markdown", &["md"])),
        start: Some(PathBuf::from(&cwd)),
        ..Ask::new(pick("Save the project's notes", "Proje notlarını kaydet"), What::Save)
    };
    let Some(path) = ask.one(&app).await else { return Ok(None) };
    std::fs::write(&path, text + "\n").map_err(|e| e.to_string())?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// So many projects have notes.
#[tauri::command(async)]
pub fn project_notes_count() -> usize {
    count(&store())
}

/// Deletes the notes of all projects.
#[tauri::command(async)]
pub fn project_notes_forget() -> Result<(), String> {
    match std::fs::remove_dir_all(store()) {
        Err(why) if why.kind() != std::io::ErrorKind::NotFound => Err(why.to_string()),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::worktree::testing::Repo;

    #[test]
    fn a_project_has_one_page_wherever_one_stands_in_it() {
        let Some(repo) = Repo::new("notes") else { return };
        repo.write("src/a.txt", "a", 0);
        repo.commit();
        repo.git(&["worktree", "add", "-q", "-b", "side", "../notes-side"]).unwrap();
        let side = Repo(repo.0.parent().unwrap().join("notes-side"));
        let store = repo.at(".git/nobi-notes");
        assert_eq!((read(&store, &repo.0), count(&store)), (String::new(), 0));
        assert_eq!(
            write(&store, &repo.at("src"), "Uses pnpm.\n\n").unwrap(),
            Notes { text: "Uses pnpm.".into(), ..Notes::default() }
        );
        assert_eq!((read(&store, &side.0), count(&store)), ("Uses pnpm.".into(), 1), "a work tree of it has the same");
        assert_eq!(repo.git(&["status", "--porcelain"]).unwrap(), "", "nothing of it is in the project");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let file = file_of(&store, &home_of(&repo.0));
            assert_eq!(std::fs::metadata(file).unwrap().permissions().mode() & 0o777, 0o600);
        }
        // A key doesn't stay, and nor does the end of a book.
        let notes = write(&store, &repo.0, "token: ghp_abcdefghijklmnopqrstuvwxyz0123456789").unwrap();
        assert!(
            notes.masked && !notes.text.contains("ghp_abc") && !read(&store, &repo.0).contains("ghp_abc"),
            "{notes:?}"
        );
        let long = write(&store, &repo.0, &"ş ".repeat(LONGEST)).unwrap();
        assert!(long.cut && long.text.chars().count() == LONGEST);
        // Emptied, it is gone from the disk.
        assert_eq!(write(&store, &repo.0, "  \n").unwrap(), Notes::default());
        assert_eq!(count(&store), 0);
        assert_eq!(write(&store, &repo.0, "").unwrap(), Notes::default(), "twice is fine");
        // What somebody else wrote there is no page.
        std::fs::write(file_of(&store, &home_of(&repo.0)), "{}").unwrap();
        assert_eq!(read(&store, &repo.0), "");
    }
}
