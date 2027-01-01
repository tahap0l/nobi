// From a finished turn to a tidy desk: the commit, the pull request, its checks, and putting things away. Which of them
// comes next, and what their texts could say for a start. Pure: island/finish.ts looks and has it done, finish.rs does it.

import { bare } from "./bare-line";
import type { TurnFile } from "./result";

export interface PullCheck {
  name: string;
  is: "failed" | "running" | "passed" | "skipped";
  /** It has a page; where that is only Rust knows. */
  url?: string;
}

/** A pull request (finish/forge.rs `Pull`). */
export interface Pull {
  number: number;
  title: string;
  /** "open", "merged" or "closed". */
  state: string;
  draft: boolean;
  /** The branch it goes into. */
  base: string;
  /** Those that failed first. */
  checks: PullCheck[];
}

/** Where the work stands, as far as git here knows (finish.rs `Stand`). */
export interface Stand {
  root: string;
  /** "" on none. */
  branch: string;
  /** The one everybody works on, "" where nobody knows. */
  main: string;
  /** A branch for the work, where it stands on that one or on none. */
  propose: string;
  head: string;
  /** Files in no commit, those of them that the session has changed, and of these the ones whose names say that they hold secrets. */
  changes: number;
  mine: number;
  secrets: number;
  /** Commits that are on no server. */
  ahead: number;
  /** Those a pull request would have, the oldest first. */
  commits: { title: string; text: string }[];
  /** "github.com/ada/shop", "" without a server. */
  remote: string;
  pushed: boolean;
  /** git is in the middle of a merge, a rebase. */
  underway: boolean;
  merged: boolean;
  /** A worktree of Nobi's, or somebody else's; "" for the project's own folder. */
  tree: "" | "nobi" | "other";
  /** Something runs here for the user just now. */
  running: boolean;
  pull: Pull | null;
}

/** A file that a commit could have (finish/commit.rs `Row`). */
export interface WorkFile extends TurnFile {
  /** The session has changed it. */
  mine: boolean;
  /** It had changes before the session came to it. */
  before: boolean;
  /** Keys are kept in it, or there is one in a new line. */
  secret: boolean;
  /** It is another repository in this one. */
  repo: boolean;
}

/** What a commit could have, as it lies there now. */
export interface Work {
  /** Stands for what is shown. */
  id: string;
  files: WorkFile[];
  /** So many more that the session has changed, and so many others. */
  moreMine: number;
  moreOthers: number;
  /** All of them were looked through for keys. */
  looked: boolean;
  /** Files nobody could read. */
  missed: number;
  /** "no": what would run with it may be the agent's doing. */
  way: { go: "own" | "typed" | "no"; what: string[]; changed: string[] };
}

/** What the user has ticked of it. */
export interface Ticked {
  id: string;
  files: string[];
  moreMine: boolean;
  moreOthers: boolean;
}

/** Where a pull request would go (finish.rs `Aim`). */
export interface Aim {
  gh: "ready" | "none" | "out" | "failed";
  repo: string;
  base: string;
  /** There is a page on which it is made by hand. */
  page: boolean;
  pull: Pull | null;
}

export interface PullDraft {
  repo: string;
  base: string;
  title: string;
  text: string;
  draft: boolean;
}

/** Why a step wasn't done: a word, and what goes with it. */
export interface Sorry {
  why: string;
  said: string;
  names: string[];
  changed: string[];
}

/** How the checks of one came out (finish/ours.rs `Over`). */
export interface ChecksOver {
  home: string;
  branch: string;
  number: number;
  failed: number;
  name: string;
}

// Both sides keep to these (contract.rs).
export const LONGEST_MESSAGE = 20_000;
export const LONGEST_TITLE = 250;
export const LONGEST_TEXT = 60_000;

export type Step = "commit" | "pull" | "checks" | "tidy";
/** `next`: it is the button. `open`: it could be done as well. */
export type Mark = "done" | "next" | "open" | "runs" | "failed" | "later";

export interface Station {
  step: Step;
  mark: Mark;
}

/** One that was closed without being merged is none any more. */
export const pullOf = (stand: Stand): Pull | null => (stand.pull?.state === "closed" ? null : stand.pull);

/**
 * The stations, as far as there is a way to them; none where there is nothing to finish. `worked`: the session has changed
 * files, so that commits on the server without a pull request may be its own.
 */
export function trackOf(stand: Stand | null, worked: boolean): Station[] {
  if (!stand || stand.underway) return [];
  const { ahead, commits, merged } = stand;
  const pull = pullOf(stand);
  // What is left are secrets, which nobody ticks: it is there to be looked at, and isn't waited for.
  const commit: Mark = stand.mine > stand.secrets ? "next" : stand.mine ? "open" : "done";
  const sends = !!stand.remote && (ahead > 0 || commits.length > 0);
  if (!stand.mine && !ahead && !pull && !merged && !(worked && sends)) return [];
  const track: Station[] = [{ step: "commit", mark: commit }];
  if (!stand.remote) return track;
  const step = (step: Step, mark: Mark) => track.push({ step, mark });
  // One thing is next; what could be done beside it is there, too.
  const after: Mark = commit === "next" ? "open" : "next";
  step("pull", merged || (pull && !ahead) ? "done" : sends ? after : "later");
  if (pull || !merged) step("checks", checksMark(pull));
  if (stand.tree !== "other") step("tidy", merged ? after : "later");
  return track;
}

function checksMark(pull: Pull | null): Mark {
  const has = (is: PullCheck["is"]) => !!pull?.checks.some((check) => check.is === is);
  if (!pull?.checks.length) return "later";
  return has("running") ? "runs" : has("failed") ? "failed" : "done";
}

/** What a file's tick says for a start: the session's own, but nothing that has keys in it, nor a repository that got in there. */
export const isTicked = (file: WorkFile): boolean => file.mine && !file.secret && !(file.repo && file.created);

// ── What their texts could say ───────────────────────────────────────────────

/** As much of a first line as git's own lists show. */
const SUBJECT = 72;
/** As much of what the agent said as goes along: whole sentences, one in any case. What it offers to do next comes later. */
const BODY = 160;
/** "go on", "yes, do it": fewer words than these say nothing of what it was about. */
const SAYS = 3;
/** The same in a writing without spaces. */
const SIGNS = 6;

/** Cut at a word. */
function short(text: string, max: number): string {
  const signs = Array.from(text);
  if (signs.length <= max) return text;
  const cut = signs.slice(0, max - 1).join("");
  const word = cut.lastIndexOf(" ");
  return `${(word > max * 0.6 ? cut.slice(0, word) : cut).replace(/[\s.,;:]+$/, "")}…`;
}

/** The first sentence of a text in one line, as a headline has it: with a capital and without a full stop. */
function headline(text: string): string {
  const line = text.slice(0, 4_000).split("\n").map((raw) => bare(raw).replace(/^\/\S+\s*/, "")).find((one) => one) ?? "";
  const plain = line.replace(/\s+/g, " ").trim();
  const first = /^(?:.{8,}?[.!?](?=\s)|.{4,}?[。！？])/u.exec(plain)?.[0] ?? plain;
  const said = short(first.replace(/[\s.。:;,!！]+$/u, ""), SUBJECT);
  // "implement" has no dot on its capital, whatever language the user's computer speaks.
  const turkish = /[ğışçöüĞİŞÇÖÜ]/.test(plain) ? "tr" : "en";
  return said.replace(/^\p{Ll}/u, (sign) => sign.toLocaleUpperCase(turkish));
}

/** The first sentences of a text. */
function opening(text: string): string {
  let end = 0;
  for (const stop of text.matchAll(/[.!?…]+(?=\s|$)|[。！？]+/gu)) {
    const at = stop.index + stop[0].length;
    if (end && at > BODY) break;
    end = at;
  }
  return short(end ? text.slice(0, end) : text, 2 * BODY);
}

const saysSomething = (line: string): boolean =>
  line.split(" ").length >= SAYS || (/[\u3040-\u30ff\u3400-\u9fff]/.test(line) && Array.from(line).length >= SIGNS);

/**
 * A message for the commit: what the user asked for, and what the agent said first. `wary`: it has read orders that were
 * meant for it, and nothing of it goes into a text by itself.
 */
export function messageFor(prompt: string, said: string, wary: boolean): string {
  const [asked, told] = [headline(prompt), wary ? "" : said.replace(/\s+/g, " ").trim()];
  const subject = saysSomething(asked) ? asked : headline(told) || asked;
  const body = opening(told);
  const same = body.toLowerCase().startsWith(subject.replace(/…$/, "").toLowerCase());
  return [subject, same ? "" : body].filter(Boolean).join("\n\n");
}

/** The title and the text of a pull request, from its commits. */
export function pullFor(commits: Stand["commits"]): { title: string; text: string } {
  if (!commits.length) return { title: "", text: "" };
  const [{ title, text }] = commits;
  return { title, text: commits.length > 1 ? commits.map((one) => `- ${one.title}`).join("\n") : text };
}

/** Names for a line: the last parts of the first few, and how many more there are. */
export function named(files: readonly string[], most: number): { names: string[]; more: number } {
  return { names: files.slice(0, most).map((file) => file.slice(file.lastIndexOf("/") + 1)), more: Math.max(0, files.length - most) };
}
