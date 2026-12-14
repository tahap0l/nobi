// "Another session changed this file a moment ago": matches a waiting file
// write with a change another session really made (a successful PostToolUse the
// relay described in `nobi_change`). Information only — it is no proof of a
// conflict and it changes no risk level, rule or decision.
//
// Pure: it compares events Nobi received. No file is read, no Git command is
// run, nothing is sent anywhere. When a path cannot be compared reliably the
// answer is "no claim".

/** How long after a change a write to the same file is still pointed out. */
export const OVERLAP_WINDOW_MS = 5 * 60_000;

/** The tools whose finished calls the relay describes as a file change. */
const WRITE_TOOLS = new Set(["Edit", "MultiEdit", "Write", "NotebookEdit"]);

const WIN_DRIVE = /^[A-Za-z]:[\\/]/;
const WIN_UNC = /^\\\\[^\\/]+[\\/]+[^\\/]+/;

/** Folds `.` and `..` away; null when the path climbs above its root. */
function fold(parts: string[]): string[] | null {
  const out: string[] = [];
  for (const p of parts) {
    if (p === "" || p === ".") continue;
    if (p === "..") {
      if (!out.length) return null;
      out.pop();
    } else {
      out.push(p);
    }
  }
  return out;
}

function windowsKey(path: string): string | null {
  const unc = WIN_UNC.exec(path);
  let root: string;
  let rest: string;
  if (WIN_DRIVE.test(path)) {
    root = path.slice(0, 2);
    rest = path.slice(2);
  } else if (unc) {
    root = `\\\\${unc[0].split(/[\\/]+/).filter(Boolean).join("\\")}`;
    rest = path.slice(unc[0].length);
  } else {
    return null;
  }
  // A second colon is an alternate data stream or a device path: not compared.
  if (rest.includes(":")) return null;
  const parts = fold(rest.split(/[\\/]+/));
  if (!parts || !parts.length) return null;
  // Windows file names ignore case; lower-casing may miss a match on a
  // case-sensitive directory, it never invents one between two projects.
  return `win:${[root, ...parts].join("\\").toLowerCase()}`;
}

function posixKey(path: string): string | null {
  if (!path.startsWith("/")) return null;
  const parts = fold(path.split("/"));
  if (!parts || !parts.length) return null;
  return `posix:/${parts.join("/")}`;
}

/**
 * One comparable form of `file` as it was meant when the event was sent: an
 * absolute path as it is, a relative one against that event's `cwd`. Windows
 * and POSIX paths keep to their own rules and never equal one another.
 *
 * Null — nothing to compare — for an empty or relative path without an
 * absolute `cwd`, a `~` path, a drive-relative or rootless Windows path, a
 * relative path whose separators don't fit its `cwd`, a path that climbs above
 * its root, a `//host/…` path, and one with a control character in it. Symbolic links and
 * case-insensitive POSIX volumes are not resolved: two spellings of one file
 * can go unmatched, two different files never match.
 */
export function pathKey(file: unknown, cwd: unknown): string | null {
  if (typeof file !== "string" || !file || file.length > 4096) return null;
  if (/[\u0000-\u001f]/.test(file)) return null;
  // "//host/share" reads as a network path on Windows and as "/host/share" elsewhere.
  if (file.startsWith("//")) return null;
  if (file.startsWith("/")) return posixKey(file);
  if (WIN_DRIVE.test(file) || WIN_UNC.test(file)) return windowsKey(file);
  // "C:name" (relative to the drive's own directory), "\name" (no drive), "~/…".
  if (/^[A-Za-z]:/.test(file) || file.startsWith("\\") || file.startsWith("~")) return null;

  if (typeof cwd !== "string" || !cwd) return null;
  if (cwd.startsWith("//")) return null;
  if (cwd.startsWith("/")) {
    // A backslash is a legal POSIX name character and a Windows separator: unclear.
    return file.includes("\\") ? null : posixKey(`${cwd}/${file}`);
  }
  if (WIN_DRIVE.test(cwd) || WIN_UNC.test(cwd)) {
    return file.includes(":") ? null : windowsKey(`${cwd}\\${file}`);
  }
  return null;
}

/** The part of a recorded change the matcher reads (`FileChange` in state.ts). */
export interface OverlapChange {
  file: string;
  /** `pathKey` at the time of the event; absent when it could not be told. */
  key?: string | null;
  t: number;
}

/** The part of a session the matcher reads. */
export interface OverlapSession {
  id: string;
  changes: readonly OverlapChange[];
}

/** The part of a waiting request the matcher reads (`Approval` in state.ts). */
export interface OverlapRequest {
  kind: string;
  sessionId: string;
  tool: string;
  /** `pathKey` of the file it asks to write, from the request's own cwd. */
  fileKey?: string | null;
  risk?: { truncated?: boolean } | null;
}

export interface Overlap<S extends OverlapSession = OverlapSession> {
  /** The other session that changed the file last. */
  session: S;
  /** Its last change to that file. */
  change: S["changes"][number];
  /** How many further sessions changed it within the window. */
  others: number;
}

/**
 * The file a request asks to write, comparable — or null when the request
 * gives no ground for a claim: not a file-writing tool, no session id of its
 * own (`realSession`), a request that arrived cut, a target the card does not
 * show as that very path, or a path `pathKey` refuses.
 */
export function requestFileKey(req: {
  tool: unknown;
  input: unknown;
  cwd: unknown;
  realSession: boolean;
  risk?: { kind?: unknown; target?: unknown; truncated?: unknown } | null;
}): string | null {
  if (!req.realSession || typeof req.tool !== "string" || !WRITE_TOOLS.has(req.tool)) return null;
  if (!req.input || typeof req.input !== "object") return null;
  const input = req.input as Record<string, unknown>;
  const file = input.file_path ?? input.notebook_path;
  if (typeof file !== "string") return null;
  if (!req.risk || req.risk.truncated || req.risk.kind !== "write" || req.risk.target !== file) return null;
  return pathKey(file, req.cwd);
}

/**
 * The latest change another session made to the file `req` asks to write, if
 * one happened within the last `OVERLAP_WINDOW_MS` (the boundary counts).
 * A change dated after `now` is not trusted.
 */
export function findOverlap<S extends OverlapSession>(req: OverlapRequest, sessions: readonly S[], now: number): Overlap<S> | null {
  type C = S["changes"][number];
  if (req.kind !== "permission" || !req.fileKey || req.risk?.truncated || !WRITE_TOOLS.has(req.tool)) return null;
  let best: { session: S; change: C } | null = null;
  let matches = 0;
  for (const session of sessions) {
    if (session.id === req.sessionId) continue;
    let latest: C | null = null;
    for (const c of session.changes) {
      if (!c.key || c.key !== req.fileKey) continue;
      const age = now - c.t;
      if (!(age >= 0 && age <= OVERLAP_WINDOW_MS)) continue;
      if (!latest || c.t > latest.t) latest = c;
    }
    if (!latest) continue;
    matches++;
    if (!best || latest.t > best.change.t) best = { session, change: latest };
  }
  return best ? { ...best, others: matches - 1 } : null;
}
