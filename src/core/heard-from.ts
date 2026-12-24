// What an agent has read lately that isn't the project's own: pages, issues, files of another folder, what a
// server handed over. A request that comes of it looks like any other wish of the agent's, and whether the way
// there makes sense only the user can tell. So the card names it. It is a fact and no finding: it raises no
// level, and where there is none the card says nothing, for that proves nothing. Names only, a few, in memory.

import { quoted } from "../i18n/core";
import { pathKey } from "./file-overlap";

/** Something it read, and how many messages of the user's ago. */
export interface Source {
  name: string;
  ago: number;
}

/** So many are kept, the newest last. */
const MOST = 6;
/** So much of a name. */
const LETTERS = 60;

/** Where anybody can leave something, the host says nothing of whose it is. */
const ANYBODYS = /^(?:github\.com|gitlab\.com|codeberg\.org|bitbucket\.org|huggingface\.co|raw\.githubusercontent\.com|gist\.github(?:usercontent)?\.com)$/;
const ADDRESS = /\bhttps?:\/\/[^\s'"`<>|;)]+/gi;
/** Commands that fetch what somebody else wrote. */
const FETCHES = /\b(?:curl|wget|https?(?=\s)|xh|lynx|w3m|iwr|irm|invoke-webrequest|invoke-restmethod|git\s+clone)\b/i;
const FORGE = /\b(?:gh|glab)\s+(issue|pr|mr|gist|release)\s+(?:view|list|diff|checkout)\b(?:\s+(?!-)(\S+))?/i;
const FORGE_API = /\bgh\s+api\s+\S*?repos\/[\w.-]+\/[\w.-]+\/(issues|pulls)\/(\d+)/i;
/** Commands that print a file: how agents without a tool for it read one. */
const PRINTS = /^\s*(?:cat|bat|head|tail|less|more|nl|sed|type|gc|get-content)\s+(.*)$/i;
/** Tools of other programs that read something, by their names. */
const READS = /get|read|list|search|fetch|query|find|view/i;
/** The agent's own papers: its plans, its memory, and what its commands left in the folder for passing things. */
const OWN = /[\\/]\.claude[\\/](?:projects|plans|todos)[\\/]|^\/(?:private\/)?tmp\/|^\/var\/folders\/|[\\/]AppData[\\/]Local[\\/]Temp[\\/]|^\/dev\//i;
/** The user's own folder at the beginning of a path. */
const HOME = /^(?:\/(?:home|Users)\/[^/]+|[A-Za-z]:[\\/]Users[\\/][^\\/]+)(?=[\\/])/;

const plain = (name: string) => name.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "").slice(0, LETTERS);

function site(address: string): string {
  try {
    const { hostname, pathname } = new URL(address);
    const host = hostname.replace(/^www\./, "");
    return [host, ...(ANYBODYS.test(host) ? pathname.replace(/\.git$/, "").split("/").slice(1, 3) : [])].filter(Boolean).join("/");
  } catch {
    return "";
  }
}

/** "812" and "https://github.com/a/b/issues/812" are number 812; a branch is none. */
function numbered(kind: string, which = ""): string {
  const number = /^(?:#|.*\/)?(\d+)$/.exec(which)?.[1];
  const name = /^[pm]r$/i.test(kind) ? kind.toUpperCase() : kind.toLowerCase();
  return number ? `${name} #${number}` : name;
}

/** A file that lies in none of `folders`, by its folder and its name; "" for the project's own, and for what can't be told. */
function elsewhere(file: string, folders: readonly string[]): string {
  const [cwd] = folders;
  const home = HOME.exec(cwd)?.[0];
  // Git Bash writes C:\Users as /c/Users.
  const spelt = /^[A-Za-z]:/.test(cwd) ? file.replace(/^\/([A-Za-z])(?=\/)/, "$1:") : file;
  const path = home ? spelt.replace(/^~(?=[\\/])/, home) : spelt;
  const key = pathKey(path, cwd);
  if (!key || OWN.test(path)) return "";
  const within = (folder: string) => {
    const root = pathKey(".", folder);
    return !root || key === root || key.startsWith(root + (root.startsWith("win:") ? "\\" : "/"));
  };
  return folders.some(within) ? "" : path.replace(HOME, "~").split(/[\\/]/).slice(-2).join("/");
}

function ofCommand(command: string, folders: readonly string[]): string[] {
  const found: string[] = [];
  for (const part of command.split(/&&|\|\||[;|\n]/)) {
    const forge = FORGE.exec(part);
    const api = FORGE_API.exec(part);
    if (forge) found.push(numbered(forge[1], forge[2]));
    else if (api) found.push(numbered(api[1] === "pulls" ? "pr" : "issue", api[2]));
    else if (FETCHES.test(part)) found.push(...(part.match(ADDRESS) ?? []).map(site));
    // What it writes into is nothing it read.
    const printed = (PRINTS.exec(part)?.[1] ?? "").replace(/\d?>>?\s*\S+/g, "");
    const words = [...printed.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
    found.push(...words.filter((word) => /^(?:~|\/|\.\.|[A-Za-z]:)[\\/]?/.test(word)).map((file) => elsewhere(file, folders)));
  }
  return found;
}

/**
 * What a finished call brought in from outside, by the names a person knows it by. The tools have Claude Code's
 * names, whoever's they are (hook/src/agents.rs). `folders`: where the agent is now, and where it began.
 */
export function sourcesOf(tool: string, input: Record<string, unknown> | undefined, folders: readonly string[]): string[] {
  const is = (key: string) => (typeof input?.[key] === "string" ? (input[key] as string) : "");
  const found = (): string[] => {
    // Gemini CLI writes the addresses into a sentence.
    if (tool === "WebFetch") return is("url") ? [site(is("url"))] : (is("prompt").match(ADDRESS) ?? []).map(site);
    if (tool === "WebSearch") return is("query") ? [quoted(is("query").slice(0, LETTERS - 2))] : [];
    if (tool === "Read") return folders[0] ? [elsewhere(is("file_path"), folders)] : [];
    const [, server, name] = /^mcp__(.+?)__(.+)$/.exec(tool) ?? [];
    if (server) return /^https?:/i.test(is("url")) ? [site(is("url"))] : READS.test(name) ? [server] : [];
    return tool === "Bash" || tool === "PowerShell" ? ofCommand(is("command"), folders[0] ? folders : []) : [];
  };
  return [...new Set(found().map(plain))].filter(Boolean);
}

/** With what came now: each once, the newest last. */
export function withSources(before: readonly Source[], now: readonly string[]): Source[] {
  return [...before.filter((s) => !now.includes(s.name)), ...now.map((name) => ({ name, ago: 0 }))].slice(-MOST);
}

/**
 * The user has written again. What it read before that still counts: "go on" lets it do what a page gave it the
 * idea for. What was read before the message before is out of it.
 */
export function withMessage(before: readonly Source[]): Source[] {
  return before.filter((s) => s.ago === 0).map((s) => ({ ...s, ago: 1 }));
}
