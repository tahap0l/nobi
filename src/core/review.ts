// What to look at first in what a session changed.
//
// Agents mostly do what they were asked to, and a long list of changed files gets
// read like one: not at all. A few kinds of change deserve a look every time,
// because they are how "all tests pass" can be true and worth nothing. Each is
// told from the diffs the island has anyway; nothing is read from disk. A line an
// agent adds and takes away again counts for nothing, nor does a test that moved.

import type { Turned } from "./result";
import type { FileChange } from "./state";

export type ReviewKind =
  /** A key or a password stands in it. */
  | "secret"
  /** Tests that were there are not any more. */
  | "testsGone"
  /** Tests that are there and no longer run, or all but one that don't. */
  | "testsOff"
  /** Warnings, types or failures it was told to keep quiet about. */
  | "checksOff"
  /** What runs on every push or commit. */
  | "ci"
  /** Packages the project didn't have. */
  | "package"
  /** What a database or others who call it go by. */
  | "schema"
  /** Code that says itself that it isn't done. */
  | "unfinished"
  /** Much more is gone than has come. */
  | "removed";

export interface ReviewNote {
  kind: ReviewKind;
  file: string;
  n: number;
  /** Names worth showing: of the tests that are gone, of the packages. */
  what: string[];
}

/** The order they are told in: what does harm first. */
const ORDER: ReviewKind[] = ["secret", "testsGone", "testsOff", "checksOff", "package", "schema", "ci", "removed", "unfinished"];
/** This many lines gone, and the file is worth a look for that alone. */
const MANY_GONE = 120;

/** A test's name where one begins: `it("adds up")`, `def test_adds`, `fn adds() ` under `#[test]`, `func TestAdds`. */
const TEST_NAME = [
  /^\s*(?:it|test|describe|specify|context|scenario)(?:\.\w+)*\s*(?:\([^)]*\)\s*)?\(\s*(["'`])(.+?)\1/,
  /^\s*(?:async\s+)?def\s+(?:()(test_?\w*))\s*\(/,
  /^\s*func\s+(?:\([^)]*\)\s*)?()(Test\w+)\s*\(/,
  /^\s*(?:public\s+|private\s+|protected\s+|internal\s+)*(?:async\s+)?(?:void|Task|fun|function|def)\s+()(test\w*|\w+(?:_?Should|Test)\w*|should\w+)\s*\(/,
];
/** A Rust, Java, Kotlin, C# or Swift test begins with a mark on the line before its name. */
const TEST_MARK = /^\s*(?:#\[(?:\w+::)*test\b|@(?:Test|ParameterizedTest|RepeatedTest)\b|\[(?:Fact|Theory|Test|TestMethod)\b)/;

const TEST_OFF =
  /\b(?:it|test|describe|context|suite|scenario)\.(?:skip|only|todo|fixme|failing)\b|^\s*(?:xit|xtest|xdescribe|fit|fdescribe)\s*\(|@(?:pytest\.mark\.(?:skip|xfail)\w*|unittest\.(?:skip|expectedFailure)\w*|Disabled|Ignore)\b|#\[ignore\b|\bt\.Skip(?:f|Now)?\(|\[Ignore\b|\bSkip\s*=\s*"|\bpytest\.skip\(|\bself\.skipTest\(|\bXCTSkip\b/;

const CHECK_OFF =
  /eslint-disable|@ts-(?:ignore|nocheck|expect-error)|biome-ignore|oxlint-disable|stylelint-disable|#\s*(?:noqa|type:\s*ignore|pylint:\s*disable|pyright:\s*ignore|mypy:\s*ignore|nosec|ruff:\s*noqa)|#!?\[(?:cfg_attr\([^)]*,\s*)?allow\(|\/\/\s*nolint|@Suppress(?:Warnings|Lint)?\b|rubocop:disable|phpcs:(?:ignore|disable)|@phpstan-ignore|shellcheck\s+disable|swiftlint:disable|NOLINT|#pragma\s+warning\s+disable|\bcontinue-on-error:\s*true|--no-verify\b/;

const UNFINISHED =
  /\b(?:TODO|FIXME|XXX)\b|\bnot (?:yet )?implemented\b|\b(?:unimplemented|todo)!\(|\bNotImplemented(?:Error|Exception)\b|\bfatalError\("(?:not|TODO)/i;

/** Keys that say what they are, and the usual names with a value written out. */
const SECRET =
  /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9_]{30,}|\bgithub_pat_\w{40,}|\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}|\bxox[abprs]-[\w-]{20,}|\bAIza[\w-]{35}\b|\b(?:api[_-]?key|secret(?:[_-]?key)?|access[_-]?token|auth[_-]?token|password|passwd)["']?\s*[:=]\s*["'](?!(?:\$|<|%|\{|x{3}|\*{3}|your|change|example|test|dummy|placeholder))[^"'\s]{12,}["']/i;

/** Workflows, pipelines and the hooks of a commit. */
const CI_FILE =
  /(?:^|\/)(?:\.github\/(?:workflows|actions)\/|\.circleci\/|\.gitlab-ci\.yml$|\.travis\.yml$|Jenkinsfile$|azure-pipelines[\w.-]*\.ya?ml$|bitbucket-pipelines\.yml$|\.husky\/|\.pre-commit-config\.yaml$|lefthook\.ya?ml$|\.buildkite\/|\.drone\.yml$)/;

/** Tables, messages and calls that others go by: two who change them side by side may each be right, and not together. */
export const SCHEMA_FILE = /(?:^|\/)(?:migrations?|alembic\/versions|db\/migrate)\/[^/]+$|\.(?:sql|proto|graphqls?|prisma|avsc|thrift)$|(?:^|\/)(?:openapi|swagger)[\w.-]*\.(?:ya?ml|json)$|(?:^|\/)schema\.(?:rb|json|graphql)$/i;

/** Where a project says what it needs, and how a line there names a package. */
const MANIFESTS: [RegExp, RegExp][] = [
  // "name": "^1.2.3" — not "version", nor the engines it runs on.
  [/(?:^|\/)package\.json$/, /^\s*"((?!version"|node"|npm"|pnpm"|yarn"|bun")@?[\w./-]+)"\s*:\s*"(?:[\^~<>=]*\s*\d|\*|latest|next|workspace:|npm:|file:|git|https?:|github:)/],
  [/(?:^|\/)Cargo\.toml$/, /^\s*((?!version\b|edition\b|rust-version\b|resolver\b)[\w-]+)\s*=\s*(?:"[\^~<>=]*\s*\d|\{[^}]*\b(?:version|git|path)\s*=)/],
  [/(?:^|\/)requirements[\w.-]*\.txt$/, /^\s*([A-Za-z][\w.-]*)(?:\[[^\]]*\])?\s*(?:[=<>!~]=|[<>]|$)/],
  [/(?:^|\/)pyproject\.toml$/, /^\s*(?:"([A-Za-z][\w.-]*)(?:\[[^\]]*\])?\s*(?:[=<>!~]=|[<>])|((?!version\b|python\b|requires-python\b)[\w-]+)\s*=\s*"[\^~<>=]+\s*\d)/],
  [/(?:^|\/)go\.mod$/, /^\s*(?:require\s+)?([\w.-]+\.[\w./-]+)\s+v\d/],
  [/(?:^|\/)Gemfile$/, /^\s*gem\s+["']([\w-]+)["']/],
  [/(?:^|\/)composer\.json$/, /^\s*"((?!php"|ext-)[\w.-]+\/[\w.-]+)"\s*:\s*"/],
  [/(?:^|\/)pubspec\.yaml$/, /^\s{2}([a-z_]\w*):\s*\^?\d/],
  [/\.csproj$/, /<PackageReference\s+Include="([^"]+)"/],
];

/** The lines a file has more and less than before, over all of its edits. */
function net(c: FileChange): { added: string[]; removed: string[] } {
  const added = new Map<string, number>();
  const removed = new Map<string, number>();
  const take = (from: Map<string, number>, line: string) => {
    const n = from.get(line) ?? 0;
    if (n > 1) from.set(line, n - 1);
    else from.delete(line);
    return n > 0;
  };
  const put = (to: Map<string, number>, line: string) => void to.set(line, (to.get(line) ?? 0) + 1);
  // Oldest first: what one edit adds, a later one may take away again.
  const diffs = [...(c.earlier ?? []).map((e) => e.diff).reverse(), c.diff];
  for (const diff of diffs) {
    for (const row of diff.split("\n")) {
      const line = row.slice(1).trimEnd();
      if (!line.trim()) continue;
      if (row.startsWith("+")) take(removed, line) || put(added, line);
      else if (row.startsWith("-")) take(added, line) || put(removed, line);
    }
  }
  const all = (m: Map<string, number>) => [...m].flatMap(([line, n]) => Array<string>(n).fill(line));
  return { added: all(added), removed: all(removed) };
}

function testNames(lines: string[]): string[] {
  const names: string[] = [];
  let marked = false;
  for (const line of lines) {
    const named = TEST_NAME.map((re) => re.exec(line)?.[2]).find(Boolean);
    if (named) names.push(named);
    // `#[test]` stands above the function it makes a test.
    else if (marked) {
      const fn = /\b(?:fn|fun|void|func|Task)\s+(\w+)\s*\(/.exec(line)?.[1];
      if (fn) names.push(fn);
    }
    marked = TEST_MARK.test(line) || (marked && /^\s*(?:#\[|@|\[)/.test(line));
  }
  return names;
}

function packagesIn(file: string, lines: string[]): string[] {
  const [, name] = MANIFESTS.find(([where]) => where.test(file)) ?? [];
  if (!name) return [];
  return lines.flatMap((line) => {
    const m = name.exec(line);
    const found = m?.[1] ?? m?.[2];
    return found ? [found] : [];
  });
}

const slashes = (file: string) => file.replace(/\\/g, "/");

/** A session's list of changes is a new one with every edit: what was found in the last is found again for nothing. */
const known = new WeakMap<FileChange[], ReviewNote[]>();

/** What is kept of files that are no longer in a list: what was found in them, and the tests that were written there. */
export interface Older {
  notes: readonly ReviewNote[];
  tests: ReadonlySet<string>;
}
const NOTHING: Older = { notes: [], tests: new Set() };

/** The tests somebody wrote with these edits. */
export const testsIn = (change: FileChange): string[] => testNames(net(change).added);

/** What deserves a look among a session's changes, the most important first. */
export function reviewOf(changes: FileChange[], older: Older = NOTHING): ReviewNote[] {
  const had = known.get(changes);
  if (had) return had;
  const notes = look(changes, older);
  known.set(changes, notes);
  return notes;
}

/** Notes on files that left a list, with those on one that leaves it again: what was wrong with it then still is, for all anybody knows. */
export function withNotes(older: readonly ReviewNote[], more: readonly ReviewNote[]): ReviewNote[] {
  const all = [...older];
  for (const note of more) {
    const at = all.findIndex((one) => one.kind === note.kind && one.file === note.file);
    if (at < 0) {
      all.unshift(note);
      continue;
    }
    const what = [...new Set([...all[at].what, ...note.what])];
    all[at] = { ...note, what, n: Math.max(all[at].n, note.n, what.length) };
  }
  return all;
}

const ofTurns = new WeakMap<Turned, ReviewNote[]>();

/** The same for all that a turn has changed, by what git says of its folder. */
export function turnNotes(turned: Turned): ReviewNote[] {
  const had = ofTurns.get(turned);
  if (had) return had;
  const notes = look(turned.files.map((file) => ({ ...file, t: 0 })), NOTHING);
  ofTurns.set(turned, notes);
  return notes;
}

function look(changes: FileChange[], older: Older): ReviewNote[] {
  const files = changes.map((c) => ({ c, file: slashes(c.file), ...net(c) }));
  // A test that turned up again in another file has only moved.
  const kept = new Set([...older.tests, ...files.flatMap((f) => testNames(f.added))]);
  const notes: ReviewNote[] = [];
  const past: ReviewNote[] = older.notes.flatMap((note) => {
    if (note.kind !== "testsGone") return [note];
    const what = note.what.filter((name) => !kept.has(name));
    return what.length ? [{ ...note, what, n: what.length }] : [];
  });
  for (const { c, file, added, removed } of files) {
    const note = (kind: ReviewKind, n: number, what: string[] = []) => {
      if (n > 0) notes.push({ kind, file: c.file, n, what: [...new Set(what)] });
    };
    const count = (re: RegExp) => added.filter((line) => re.test(line)).length - removed.filter((line) => re.test(line)).length;
    note("secret", added.filter((line) => SECRET.test(line)).length);
    const gone = testNames(removed).filter((name) => !kept.has(name));
    note("testsGone", gone.length, gone);
    note("testsOff", count(TEST_OFF));
    note("checksOff", count(CHECK_OFF));
    // Another version of the same package is a line gone and one come.
    const before = new Set(packagesIn(file, removed));
    const fresh = [...new Set(packagesIn(file, added))].filter((name) => !before.has(name));
    note("package", fresh.length, fresh);
    if (CI_FILE.test(file)) note("ci", 1);
    if (SCHEMA_FILE.test(file)) note("schema", 1);
    if (removed.length - added.length >= MANY_GONE) note("removed", removed.length - added.length);
    note("unfinished", count(UNFINISHED));
  }
  return withNotes(past, notes).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.n - a.n);
}
