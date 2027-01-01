// Whoever Nobi speaks to on the network stands in the privacy policy, in both languages and by the exact host.
//
// A test here that fails has found a new address. PRIVACY.md then needs, in both halves, the host, when it is
// asked and what goes along, and SECURITY.md a line in its list.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const text = (file) => readFileSync(join(root, file), "utf8");
const rust = readdirSync(join(root, "src-tauri/src"), { recursive: true })
  .map((file) => String(file).replaceAll("\\", "/"))
  .filter((file) => /\.(?:rs|js|html)$/.test(file) && statSync(join(root, "src-tauri/src", file)).isFile());

/** What these name is opened in the user's browser, on a press, and never asked for by Nobi. */
const OPENS = ["assistant.rs", "open.rs", "agenda/calendars.rs", "lib.rs"];
/** The same, one by one. */
const OPENED = {
  "www.google.com": "mind/makers.rs: the search an answer of Google's rests on",
  "chatgpt.com": "chatgpt.rs: what is left of the plan",
  // mind/makers.rs `page`: where a key is come by, or the program ("Get a key", "Install").
  "platform.openai.com": "mind/makers.rs: a key for OpenAI",
  "platform.claude.com": "mind/makers.rs: a key for Anthropic",
  "aistudio.google.com": "mind/makers.rs: a key for Google Gemini",
  "code.claude.com": "mind/makers.rs: how Claude Code is installed",
  "developers.openai.com": "mind/makers.rs: how Codex is installed",
  "ollama.com": "mind/makers.rs: the download of Ollama",
  // launch/who.rs `page`: how an agent is installed, on "Install" where none is found.
  "geminicli.com": "launch/who.rs: how Gemini CLI is installed",
  "vimeo.com": "cinema.rs: a video's own page",
  "www.twitch.tv": "cinema.rs: a video's own page",
};
/** Tests, and examples in the texts of rules: nobody is asked. */
const NOT_ASKED = /^(?:contract|risk|risk\/.*|redact|rules)\.rs$/;

/** The code of a file, without its tests and its comments. */
const codeOf = (file) =>
  text(`src-tauri/src/${file}`)
    .split(/^#\[cfg\(test\)\]\r?\n(?:#\[.*\r?\n)*mod \w+ \{/m)[0]
    .split("\n")
    .filter((line) => !/^\s*(?:\/\/|\/?\*)/.test(line))
    .join("\n");

/** The two halves of a policy: each language says all of it. */
const halves = (file) => {
  const both = text(file).split(file.endsWith(".md") ? /^# Nobi Gizlilik Politikası\r?$/m : /<article class="policy-content" lang="en"/);
  assert.equal(both.length, 2, `${file} has two halves`);
  return both;
};

test("every host Nobi speaks to stands in both halves of the privacy policy", () => {
  const [english, turkish] = text("PRIVACY.md").split(/^# Nobi Gizlilik Politikası\r?$/m);
  assert.ok(turkish, "the policy has two halves");
  const asked = new Map();
  for (const file of rust) {
    if (OPENS.includes(file) || NOT_ASKED.test(file)) continue;
    for (const [, host] of codeOf(file).matchAll(/https:\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})/gi)) asked.set(host.toLowerCase(), file);
  }
  assert.ok(asked.size > 15, `only ${asked.size} hosts found: the code has moved`);
  for (const [host, file] of asked) {
    if (host in OPENED) continue;
    assert.ok(english.includes(host), `${host} (${file}) isn't in the English half of PRIVACY.md`);
    assert.ok(turkish.includes(host), `${host} (${file}) isn't in the Turkish half of PRIVACY.md`);
  }
  for (const host of Object.keys(OPENED)) assert.ok(asked.has(host), `${host} isn't in the code any more: take it out here`);
});

test("what git and gh are asked of a server for the user stands in both halves", () => {
  // finish.rs has the user's own git push and the user's own gh speak to GitHub. A command here that isn't on the list asks for
  // something more: what it is, and when, goes into the part on commits and pull requests first.
  const asked = (file, pattern) => [...codeOf(file).matchAll(pattern)].map((found) => found.slice(1).join(" ")).sort();
  assert.deepEqual(asked("finish/forge.rs", /\["(repo|pr|api|auth|run|issue|release|gist|workflow)", "([a-z-]+)"/g), ["pr create", "pr list", "pr view", "pr view", "repo view"]);
  const online = /\["(push|fetch|pull|clone|ls-remote|submodule|remote)"(?!\]| *, *"get-url")/g;
  assert.deepEqual(asked("finish/push.rs", online), ["ls-remote", "push"]);
  for (const file of ["finish.rs", "finish/commit.rs", "finish/orders.rs", "finish/ours.rs", "finish/words.rs"]) assert.deepEqual(asked(file, online), [], file);
  for (const half of text("PRIVACY.md").split(/^# Nobi Gizlilik Politikası\r?$/m)) {
    for (const what of ["finish.json", "GH_TELEMETRY", "`gh`", "`git`"]) assert.ok(half.includes(what), what);
  }
  assert.ok(codeOf("finish/forge.rs").includes('"GH_TELEMETRY", "false"'));
});

test("other machines are reached by the user's own ssh and docker, and by nothing else", () => {
  // far/ways.rs finds the programs. Nothing there opens a connection or listens for one itself: another way to a machine, or
  // another program, goes into the part on agents on other machines first.
  const far = rust.filter((file) => file.startsWith("far/") || file === "far.rs");
  assert.ok(far.length > 12, `only ${far.length} files: the code has moved`);
  const code = far.map(codeOf).join("\n");
  assert.deepEqual([...code.matchAll(/found::program\("([^"]+)"\)/g)].map(([, name]) => name).sort(), ["docker", "ssh"]);
  assert.doesNotMatch(code, /\b(?:Tcp|Udp|Unix)(?:Stream|Listener|Socket)\b|reqwest|https?:\/\//);
  // Nobody is asked for a password, and nothing but the relay's lines goes through the connection.
  for (const option of ["BatchMode=yes", "ClearAllForwardings=yes", "Tunnel=no", "PermitLocalCommand=no"]) assert.ok(codeOf("far/ssh.rs").includes(`"${option}"`), option);
  for (const text of [...halves("PRIVACY.md"), ...halves("website/privacy.html")]) for (const what of ["far.json", "docker exec", ".ssh/config", "share/nobi/far"]) assert.ok(text.includes(what), what);
  for (const what of ["BatchMode", "docker exec", "src-tauri/src/far.rs"]) assert.ok(text("SECURITY.md").includes(what), what);
});

test("no page asks the network by itself", () => {
  const { csp } = JSON.parse(text("src-tauri/tauri.conf.json")).app.security;
  const [connect] = csp.split(";").map((rule) => rule.trim()).filter((rule) => rule.startsWith("connect-src "));
  assert.equal(connect, "connect-src 'self' ipc: http://ipc.localhost");
});
