// A mascot of its own for each project, for its small heads on the island. It is chosen once, out of those its user most
// likely likes, and stays; on a session's page they may choose another.
//
// Pure: the island keeps the list in its own storage (src/ui/heads.ts).

import { atHome } from "./launcher";
import { MASCOT_KINDS, MASCOT_THEMES, type MascotTheme } from "./mascot-theme";

/** So many projects are remembered, the last one chosen for first. */
const MOST = 60;

export type Heads = ReadonlyMap<string, MascotTheme>;

/** The same for a session in the project's folder, in a folder spelled otherwise and in a worktree of it. "": nobody knows where it works. */
export const projectOf = (s: { root?: string | null; cwd: string }): string => atHome(s.root || s.cwd).replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

/** A number for a name, the same every time. */
function numberOf(name: string): number {
  let n = 2166136261;
  for (let i = 0; i < name.length; i++) n = Math.imul(n ^ name.charCodeAt(i), 16777619) >>> 0;
  return n;
}

/** Of the kind its user has, an animal or something else, but not the same one; and not one that another project has, while there are others. */
export function headFor(project: string, own: MascotTheme, heads: Heads): MascotTheme {
  const all = (MASCOT_KINDS.find(([, kind]) => kind.includes(own))?.[1] ?? [own]).filter((theme) => theme !== own);
  const taken = new Set(heads.values());
  const from = numberOf(project.split("/").pop() ?? project) % all.length;
  const round = [...all.slice(from), ...all.slice(0, from)];
  return round.find((theme) => !taken.has(theme)) ?? round[0];
}

export const withHead = (heads: Heads, project: string, theme: MascotTheme): Heads =>
  new Map([[project, theme] as const, ...[...heads].filter(([other]) => other !== project)].slice(0, MOST));

export function readHeads(stored: string | null): Heads {
  try {
    const all: unknown = JSON.parse(stored ?? "[]");
    const isOne = (one: unknown): one is [string, MascotTheme] =>
      Array.isArray(one) && typeof one[0] === "string" && typeof one[1] === "string" && Object.prototype.hasOwnProperty.call(MASCOT_THEMES, one[1]);
    return new Map(Array.isArray(all) ? all.filter(isOne).slice(0, MOST) : []);
  } catch {
    return new Map();
  }
}
