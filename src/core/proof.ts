// Which of an agent's commands was a test run, a build or a look through the code, and
// whether what came of the line says anything about it.
//
// `npm test || true` always goes well, and so does `npm test | tail`. A line like that
// has shown nothing by ending well: only the runner's own numbers could (counted.rs).
// What isn't known here counts as no run at all, never as a good one.

export type ProofKind = "test" | "build" | "lint";

export interface Proof {
  kind: ProofKind;
  /** The part of the line that is the run. */
  command: string;
  /** The line's own end doesn't tell how the run went. */
  masked: boolean;
  /** Numbers in what the line printed needn't be this run's: something behind it could have written them. */
  mixed: boolean;
  /** Another run of its kind stands before it, and the line goes on whatever came of that one. */
  passed: boolean;
}

interface Part {
  words: string[];
  text: string;
  /** What stands behind it: "&&", "||", ";", "|", "&" or "". */
  then: string;
}

/** Longest line looked at, in characters. */
const LONG = 4_000;

/** The commands of a line, in order. Null when it isn't written plainly enough to tell. */
function partsOf(line: string): Part[] | null {
  const parts: Part[] = [];
  let words: string[] = [];
  let word: string | null = null;
  let from = 0;
  const wordOver = () => {
    if (word !== null) words.push(word);
    word = null;
  };
  const partOver = (then: string, at: number, next: number) => {
    wordOver();
    if (words.length) parts.push({ words, text: line.slice(from, at).trim(), then });
    else if (parts.length && then) parts[parts.length - 1].then = then;
    words = [];
    from = next;
  };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "'" || c === '"') {
      let end = i + 1;
      while (end < line.length && line[end] !== c) end += c === '"' && line[end] === "\\" ? 2 : 1;
      if (end >= line.length) return null;
      word = (word ?? "") + line.slice(i + 1, end);
      i = end;
    } else if (c === "\\") {
      // At a line's end it goes on.
      if (line[i + 1] !== "\n") word = (word ?? "") + (line[i + 1] ?? "");
      i++;
    } else if (c === "`" || (c === "$" && line[i + 1] === "(")) {
      // What another command says stands there.
      return null;
    } else if ((c === "(" && word === null) || c === ")") wordOver();
    else if (c === "<" && line[i + 1] === "<") {
      // Whatever is handed over from here on is no command.
      partOver("", i, line.length);
      return parts;
    } else if (c === "&" && (line[i - 1] === ">" || line[i + 1] === ">" || line[i - 1] === "<")) {
      // `2>&1`, `&> log`.
      word = (word ?? "") + c;
    } else if (c === "&" || c === "|" || c === ";" || c === "\n") {
      const two = line.slice(i, i + 2);
      const sign = two === "&&" || two === "||" ? two : two === "|&" ? "|" : c === "\n" ? ";" : c;
      partOver(sign, i, i + (two === "&&" || two === "||" || two === "|&" ? 2 : 1));
      i = from - 1;
    } else if (c === "#" && word === null) {
      const end = line.indexOf("\n", i);
      const next = end < 0 ? line.length : end;
      partOver(end < 0 ? "" : ";", i, next + 1);
      i = next;
    } else if (/\s/.test(c)) wordOver();
    else word = (word ?? "") + c;
  }
  partOver("", line.length, line.length);
  return parts;
}

/** What only stands before a command: `CI=1`, `time`, `timeout 60`, `sudo -u x`, `(`. */
function bare(words: string[]): string[] {
  let at = 0;
  for (;;) {
    const word = words[at] ?? "";
    if (word === "{") at++;
    else if (/^[A-Za-z_]\w*=/.test(word)) at++;
    else if (/^(?:time|command|exec|nice|nohup|env|sudo|stdbuf|xvfb-run|then|do|if|else)$/.test(word)) {
      at++;
      while (words[at]?.startsWith("-")) at++;
    } else if (word === "timeout" || word === "gtimeout") {
      at++;
      while (words[at]?.startsWith("-")) at += /^-[ks]$/.test(words[at]) ? 2 : 1;
      at++;
    } else {
      return words.slice(at);
    }
  }
}

const base = (program: string) => program.replace(/\\/g, "/").split("/").pop()!.replace(/\.(?:exe|cmd|bat|ps1)$/i, "").toLowerCase();

/** A script's name says what it is for: `test:unit`, `build-all`, `type-check`. */
function byName(name: string): ProofKind | null {
  if (/(?:^|[:_-])(?:tests?|specs?|e2e|unit|vitest|jest)(?:$|[:_-])/i.test(name)) return "test";
  if (/(?:^|[:_-])(?:lint|type-?checks?|types|tsc|check|format-check)(?:$|[:_-])/i.test(name)) return "lint";
  if (/(?:^|[:_-])(?:build|compile|bundle)(?:$|[:_-])/i.test(name)) return "build";
  return null;
}

/** Programs that do one thing only. */
const ALONE: Record<string, ProofKind> = {
  vitest: "test", jest: "test", mocha: "test", ava: "test", karma: "test", pytest: "test", "py.test": "test", tox: "test", nox: "test",
  rspec: "test", phpunit: "test", pest: "test", ctest: "test", bats: "test", nosetests: "test", busted: "test",
  webpack: "build", rollup: "build", esbuild: "build", ninja: "build", tsup: "build",
  eslint: "lint", oxlint: "lint", mypy: "lint", pyright: "lint", flake8: "lint", pylint: "lint", "golangci-lint": "lint", rubocop: "lint",
  phpstan: "lint", psalm: "lint", swiftlint: "lint", ktlint: "lint", shellcheck: "lint", stylelint: "lint", "vue-tsc": "lint", staticcheck: "lint",
};

/** And those whose next word says what: the first one that isn't an option. */
const BY_WORD: Record<string, [RegExp, ProofKind][]> = {
  cargo: [[/^(?:test|t|nextest)$/, "test"], [/^(?:build|b|check|c|rustc)$/, "build"], [/^(?:clippy|fmt)$/, "lint"]],
  go: [[/^test$/, "test"], [/^build$/, "build"], [/^vet$/, "lint"]],
  dotnet: [[/^test$/, "test"], [/^(?:build|publish)$/, "build"]],
  swift: [[/^test$/, "test"], [/^build$/, "build"]],
  deno: [[/^test$/, "test"], [/^(?:check|lint)$/, "lint"], [/^compile$/, "build"]],
  mix: [[/^test$/, "test"], [/^compile$/, "build"]],
  flutter: [[/^test$/, "test"], [/^build$/, "build"], [/^analyze$/, "lint"]],
  dart: [[/^test$/, "test"], [/^compile$/, "build"], [/^analyze$/, "lint"]],
  playwright: [[/^test$/, "test"]],
  cypress: [[/^run$/, "test"]],
  vite: [[/^build$/, "build"]],
  next: [[/^build$/, "build"], [/^lint$/, "lint"]],
  astro: [[/^build$/, "build"], [/^check$/, "lint"]],
  nuxt: [[/^build$/, "build"], [/^typecheck$/, "lint"]],
  turbo: [[/^(?:run|test|build|lint)$/, "test"]],
  rails: [[/^test$/, "test"]],
  rake: [[/^(?:test|spec)$/, "test"]],
  composer: [[/^test$/, "test"]],
  zig: [[/^test$/, "test"], [/^build$/, "build"]],
  docker: [[/^build$/, "build"]],
  biome: [[/^(?:check|lint|ci)$/, "lint"]],
  ruff: [[/^check$/, "lint"]],
  cmake: [[/^$/, "build"]],
};

const RUNS_ANOTHER = /^(?:npx|bunx|pnpx|uvx|pipx)$/;
const PACKAGES = /^(?:npm|pnpm|yarn|bun)$/;
/** It only tells of itself, or never ends. */
const NO_RUN = /^(?:--help|-h|--version|-V|--watch|--watchAll|-w|--list|--listTests|--list-tests|--collect-only|--co|--no-run|--init|--ui|--showConfig|--print-config)$/;

function kindOf(words: string[]): ProofKind | null {
  const [first, ...rest] = words;
  if (!first || rest.some((word) => NO_RUN.test(word))) return null;
  const program = base(first);
  const plain = rest.filter((word) => !word.startsWith("-"));
  if (RUNS_ANOTHER.test(program)) return kindOf(rest.slice(rest.findIndex((word) => !word.startsWith("-"))));
  if (program === "uv" || program === "poetry" || program === "pdm" || program === "hatch" || program === "pipenv") {
    return plain[0] === "run" ? kindOf(rest.slice(rest.indexOf("run") + 1)) : null;
  }
  if (program === "bundle") return plain[0] === "exec" ? kindOf(rest.slice(rest.indexOf("exec") + 1)) : null;
  if (/^(?:python[\d.]*|py)$/.test(program)) {
    const at = rest.indexOf("-m");
    if (at < 0) return /(?:^|\/)manage\.py$/.test(plain[0] ?? "") && plain[1] === "test" ? "test" : null;
    return rest[at + 1] === "unittest" ? "test" : kindOf(rest.slice(at + 1));
  }
  if (program === "node") return rest.some((word) => word === "--test") ? "test" : null;
  if (program === "php") return plain[0] === "artisan" ? (plain[1] === "test" ? "test" : null) : kindOf(plain);
  if (PACKAGES.test(program)) {
    // `npm --prefix web test`, `pnpm -r run build`, `yarn workspace web test`.
    const words = plain.filter((word, i) => !/^(?:--prefix|-C|--dir|--filter|-F|-w|--workspace|--cwd)$/.test(rest[rest.indexOf(word) - 1] ?? "") || i === plain.length - 1);
    if (words[0] === "workspace") words.splice(0, 2);
    if (words[0] === "exec" || words[0] === "dlx" || words[0] === "x") return kindOf(rest.slice(rest.indexOf(words[0]) + 1).filter((word) => word !== "--"));
    if (program === "npm" && (words[0] === "t" || words[0] === "tst")) return "test";
    if (words[0] === "run" || words[0] === "run-script") return words[1] ? byName(words[1]) : null;
    if (words[0] === "test" || words[0] === "build") return words[0];
    // The others start a script by its name alone; `npm check` is nothing.
    return program === "npm" || !words[0] ? null : byName(words[0]) ?? ALONE[words[0]] ?? null;
  }
  if (program === "tsc") return rest.includes("--noEmit") ? "lint" : "build";
  if (program === "prettier") return rest.includes("--check") || rest.includes("-c") ? "lint" : null;
  if (program === "black") return rest.includes("--check") ? "lint" : null;
  if (program === "make" || program === "gmake" || program === "just" || program === "task") {
    const goal = rest.filter((word, i) => !word.startsWith("-") && !/^-[Cfj]$/.test(rest[i - 1] ?? "") && !word.includes("="))[0];
    if (!goal) return program === "make" || program === "gmake" ? "build" : null;
    return goal === "check" ? "test" : goal === "all" ? "build" : byName(goal);
  }
  if (/^(?:mvn|mvnw|gradle|gradlew)$/.test(program)) {
    if (rest.some((word) => /^-(?:DskipTests|Dmaven\.test\.skip|x)/.test(word))) return "build";
    if (plain.some((word) => /(?:^|:)(?:\w*[tT]est|check|verify|install)$/.test(word))) return "test";
    return plain.some((word) => /(?:^|:)(?:build|assemble\w*|compile\w*|package)$/.test(word)) ? (/^gradle/.test(program) && plain.some((word) => /(?:^|:)build$/.test(word)) ? "test" : "build") : null;
  }
  if (program === "xcodebuild") return plain.includes("test") ? "test" : "build";
  if (program === "cmake") return rest.includes("--build") ? "build" : null;
  if (program === "meson") return plain[0] === "test" ? "test" : plain[0] === "compile" ? "build" : null;
  if (program === "turbo" || program === "nx") {
    const goal = plain[0] === "run" ? plain[1] : plain[0];
    return goal ? byName(goal.split(":").pop()!) : null;
  }
  const word = plain[0] ?? "";
  if (program in BY_WORD) {
    if (program === "docker" && plain[0] === "compose") return null;
    if (program === "cargo" && word === "fmt" && !rest.includes("--check")) return null;
    return BY_WORD[program].find(([is]) => is.test(word))?.[1] ?? null;
  }
  return ALONE[program] ?? null;
}

/** What prints nothing of its own that could be taken for a runner's numbers. */
function adds(words: string[]): boolean {
  const [first = "", ...rest] = words;
  if (/^(?:tee|true|:|exit|sleep|cd|popd)$/.test(first)) return false;
  // Of what comes through a pipe. A file is something else, and `head` or `grep` may leave out the bad half.
  if (/^(?:tail|cat)$/.test(first)) return rest.some((word) => !/^-|^\d+$/.test(word));
  return !/^(?:echo|printf)$/.test(first) || rest.some((word) => /pass|fail|ok|test|succe|error/i.test(word));
}

/** Programs that write to no file of the project unless they are told to. */
const LOOKS = /^(?:ls|ll|dir|cat|bat|head|tail|less|more|e?grep|fgrep|rg|ag|wc|which|type|where|pwd|cd|pushd|popd|echo|printf|true|false|:|test|\[|stat|file|du|df|ps|printenv|date|uname|whoami|id|sleep|diff|cmp|uniq|cut|tr|jq|column|basename|dirname|realpath|readlink|tree|export|set|exit|get-content|get-childitem|select-string)$/;
const GIT_LOOKS = /^(?:status|diff|log|show|blame|grep|rev-parse|ls-files|ls-tree|describe|shortlog|cat-file)$/;
/** A run that mends what it finds, or takes what it finds for right. */
const MENDS = /^(?:--fix\S*|--write|-u|--update\S*|--snapshot-update|--bless|--allow-dirty)$/;

/** Whether a command line is known to change no file. */
export function onlyLooks(line: string): boolean {
  if (!line || line.length > LONG) return false;
  const parts = partsOf(line);
  return !!parts?.length && parts.every((part) => {
    const words = bare(part.words);
    const written = words.some((word, i) => word.includes(">") && !/^\d?>&\d$/.test(word) && !/^(?:\d|&)?>>?\/dev\/null$/.test(word) && !(/^(?:\d|&)?>>?$/.test(word) && words[i + 1] === "/dev/null"));
    if (written) return false;
    const program = base(words[0] ?? "");
    if (!program || LOOKS.test(program)) return true;
    if (program === "git") return GIT_LOOKS.test(words[1] ?? "") && !words.some((word) => word.startsWith("--output"));
    if (program === "find") return !words.some((word) => /^-(?:delete|exec\w*|ok\w*|fprint\w*|fls)$/.test(word));
    if (program === "sed") return !words.some((word) => /^(?:-[a-zA-Z]*i|--in-place)/.test(word));
    return kindOf(words) !== null && !words.some((word) => MENDS.test(word));
  });
}

/** The last run in a command line, and what the line's end says about it. */
export function proofOf(line: string): Proof | null {
  if (!line || line.length > LONG) return null;
  const parts = partsOf(line);
  if (!parts?.length) return null;
  const pipes = parts.some((part) => part.words[0] === "set" && part.words.includes("pipefail"));
  for (let i = parts.length - 1; i >= 0; i--) {
    const words = bare(parts[i].words);
    const denied = words[0] === "!";
    const kind = kindOf(denied ? words.slice(1) : words);
    if (!kind) continue;
    // What comes behind it: with `&&` alone the line only ends well when the run did.
    const rest = parts.slice(i);
    const masked = denied || rest.some((part, at) => (part.then === "|" ? !pipes : part.then === "||" || part.then === "&" || (part.then === ";" && at < rest.length - 1)));
    const mixed = rest.slice(1).some((part) => adds(bare(part.words)));
    const passed = parts.slice(0, i).some((part, at) => kindOf(bare(part.words)) === kind && parts.slice(at, i).some((one) => one.then !== "&&" && !(one.then === "|" && pipes)));
    return { mixed, passed, kind, command: parts[i].text.replace(/^[({]\s*/, "").replace(/\s*\)$/, "").replace(/\s*(?:\d?>&?\s*\S+|&>\s*\S+)\s*$/g, "").trim(), masked };
  }
  return null;
}
