// The folders the island offers for an agent to start in: those one was started
// in from here, most recent first, then the projects of the sessions on the island
// now. Rust checks the folder again before anything starts (launch.rs `valid_folder`).
//
// Pure, so it can be tested without a window; the island keeps the list in its
// own storage (ui/launcher.ts).

import { atHome } from "./launcher";
import { lastPathComponent } from "./state";

/** How many folders the island remembers, and how many it shows at once. */
export const REMEMBERED_FOLDERS = 8;
const SHOWN_FOLDERS = 4;

/** Two spellings of a folder count as one: trailing separators aside. */
function sameFolder(a: string, b: string): boolean {
  return a.replace(/[\\/]+$/, "") === b.replace(/[\\/]+$/, "");
}

/** A folder Rust could take: a whole path, on one line. */
export function plausibleFolder(path: unknown): path is string {
  if (typeof path !== "string" || !path.trim()) return false;
  if ([...path].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f)) return false;
  return path.startsWith("/") || /^[A-Za-z]:[\\/]/.test(path);
}

/** The remembered list after a session started in `folder`: it goes first. */
export function rememberFolder(list: readonly string[], folder: string): string[] {
  if (!plausibleFolder(folder)) return [...list];
  return [folder, ...list.filter((f) => !sameFolder(f, folder))].slice(0, REMEMBERED_FOLDERS);
}

/** What was kept in storage, as a list of folders (anything else is dropped). */
export function readFolders(stored: string | null): string[] {
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(plausibleFolder).slice(0, REMEMBERED_FOLDERS);
  } catch {
    return [];
  }
}

/**
 * The folders to show: remembered ones first, then those of the sessions on
 * the island (most recent event first), at most `max`: a session in a worktree
 * stands for its project. The chosen folder is always among them.
 */
export function offeredFolders(
  remembered: readonly string[],
  sessions: readonly { cwd: string; lastEventAt: number }[],
  chosen: string | null,
  max = SHOWN_FOLDERS,
): string[] {
  const out: string[] = [];
  const add = (folder: string) => {
    if (plausibleFolder(folder) && !out.some((f) => sameFolder(f, folder))) out.push(folder);
  };
  remembered.forEach(add);
  [...sessions].sort((a, b) => b.lastEventAt - a.lastEventAt).forEach((s) => add(atHome(s.cwd)));
  const shown = out.slice(0, max);
  if (chosen && plausibleFolder(chosen) && !shown.some((f) => sameFolder(f, chosen))) {
    return [chosen, ...shown].slice(0, max);
  }
  return shown;
}

/**
 * Each folder's label: its name, or its parent and name where two shown
 * folders share a name (two checkouts called "app").
 */
export function folderLabels(folders: readonly string[]): Map<string, string> {
  const names = folders.map((f) => lastPathComponent(f) || f);
  const labels = new Map<string, string>();
  folders.forEach((folder, i) => {
    const name = names[i];
    if (names.filter((n) => n === name).length < 2) {
      labels.set(folder, name);
      return;
    }
    const trimmed = folder.replace(/[\\/]+$/, "");
    const parent = lastPathComponent(trimmed.slice(0, trimmed.length - name.length));
    const sep = trimmed.includes("\\") && !trimmed.includes("/") ? "\\" : "/";
    labels.set(folder, parent ? `${parent}${sep}${name}` : name);
  });
  return labels;
}
