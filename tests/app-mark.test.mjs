// What stands for an AI or an agent (src/ui/app-mark.ts): its owner's mark, else the picture of its installed program, else
// two letters. The pictures in these tests are made up and nobody's.

import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const { fire } = await import("./fake-dom.mjs");
const { Bridge } = await import("../src/core/bridge.ts");
const { h } = await import("../src/ui/dom.ts");
const marks = await import("../src/ui/app-mark.ts");
const { whoRow } = await import("../src/ui/who.ts");
const { agentMark } = await import("../src/settings/agent-card.ts");
const { AGENT_PROVIDERS } = await import("../src/settings/agent-state.ts");

const PICTURE = "data:image/png;base64,YWJj";
const later = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
/** A window of its own: it has asked for nothing yet, and nothing was put into the folder. */
let windows = 0;
const page = () => import(`../src/ui/app-mark.ts?window=${++windows}`);
const pictures = (el) => el.byClass("app-mark");
const shown = (el) => pictures(el).map((img) => img.getAttribute("src") ?? img.src);
const text = (img) => img.getAttribute("alt") ?? img.alt;

test("letters stand there first, then the program's picture, and it is there at once the next time", async () => {
  let asked = 0;
  Bridge.appPictures = async () => (asked++, { Ollama: PICTURE });
  const { appMark } = await page();
  const place = h("span", {}, ...appMark("minds", "ollama", "Ol", "Ollama"));
  assert.deepEqual([place.textContent, shown(place)], ["Ol", []]);
  await later();
  assert.deepEqual([place.textContent, shown(place), pictures(place).map(text)], ["", [PICTURE], ["Ollama"]]);
  assert.deepEqual(shown(h("span", {}, ...appMark("minds", "ollama", "Ol", "Ollama"))), [PICTURE], "without the letters in between");
  const other = h("span", {}, ...appMark("minds", "claude", "Cl", "Claude Code"));
  await later();
  assert.deepEqual([other.textContent, shown(other), asked], ["Cl", [], 1], "one that isn't installed keeps its letters");
});

test("with an empty folder and nobody to ask, it is the letters", async () => {
  Bridge.appPictures = async () => null;
  const { appMark, marksAre, withLogo, PROGRAMS } = await page();
  marksAre({});
  for (const [where, all] of Object.entries(PROGRAMS)) {
    for (const who of Object.keys(all)) {
      const place = h("span", {}, ...appMark(where, who, "Xy", "Name"));
      await later();
      assert.deepEqual([place.textContent, shown(place)], ["Xy", []], who);
    }
  }
  const go = withLogo(h("button", { text: "Continue with ChatGPT" }));
  assert.deepEqual([go.textContent, shown(go)], ["Continue with ChatGPT", []]);
});

test("a file in the folder comes first, with the name as its text, and nobody is asked", async () => {
  let asked = 0;
  Bridge.appPictures = async () => (asked++, { Ollama: PICTURE });
  const { appMark, marksAre } = await page();
  marksAre({ "../assets/marks/ollama.svg": "/assets/ollama-1.svg", "../assets/marks/openrouter.png": "/assets/openrouter-2.png" });
  const place = h("span", {}, ...appMark("minds", "ollama", "Ol", "Ollama"));
  assert.deepEqual([place.textContent, shown(place), pictures(place).map(text)], ["", ["/assets/ollama-1.svg"], ["Ollama"]]);
  const key = h("span", {}, ...appMark("minds", "openrouter", "Or", "OpenRouter"));
  await later();
  assert.deepEqual([shown(key), asked], [["/assets/openrouter-2.png"], 0], "one with a key has a file, too");
  fire(pictures(place)[0], "error");
  assert.deepEqual([place.textContent, shown(place)], ["Ol", []], "a broken one is no hole");
});

test("a second file is for a dark ground, and the button has the logo before its words", async () => {
  const { appMark, marksAre, withLogo } = await page();
  marksAre({ "a/chatgpt.svg": "/light.svg", "a/chatgpt-dark.svg": "/dark.svg", "a/gemini-dark.svg": "/only.svg" });
  const both = h("span", {}, ...appMark("minds", "chatgpt", "Ch", "ChatGPT"));
  assert.deepEqual(pictures(both).map((img) => [img.className, text(img)]), [["app-mark file on-light", "ChatGPT"], ["app-mark file on-dark", "ChatGPT"]]);
  assert.deepEqual(shown(h("span", {}, ...appMark("agents", "chatgpt-web", "Ch", "ChatGPT"))), ["/light.svg", "/dark.svg"]);
  assert.deepEqual(shown(h("span", {}, ...appMark("minds", "gemini", "Ge", "Google Gemini"))), ["/only.svg"], "one is for both grounds");
  assert.deepEqual(shown(h("span", {}, ...appMark("agents", "gemini", "Ge", "Gemini CLI"))), ["/only.svg"], "the agent has the file of its name");
  const go = withLogo(h("button", {}, "Continue with ChatGPT"));
  assert.deepEqual([go.children.map((one) => one.className), pictures(go).map(text)], [["app-mark file on-light", "app-mark file on-dark"], ["", ""]], "the words say the name");
});

test("a key is no program: OpenAI, Google and the others keep their letters whatever is installed", async () => {
  Bridge.appPictures = async () => ({ ChatGPT: PICTURE, Claude: PICTURE, Gemini: PICTURE });
  const { appMark, PROGRAMS } = await page();
  const of = async (where, who) => {
    const place = h("span", {}, ...appMark(where, who, "Xy", "Name"));
    await later();
    return shown(place).length;
  };
  for (const who of ["openai", "gemini", "openrouter"]) assert.equal(await of("minds", who), 0, who);
  for (const who of ["chatgpt", "claude", "anthropic"]) assert.equal(await of("minds", who), 1, who);
  assert.equal(await of("agents", "gemini"), 1, "the agent is another thing than the key");
  assert.deepEqual(Object.keys(PROGRAMS.agents).sort(), ["chatgpt-web", "claude", ...AGENT_PROVIDERS].sort(), "every agent has its line");
});

test("the row and the cards show them", async () => {
  Bridge.appPictures = async () => ({ Ollama: PICTURE, Cursor: PICTURE });
  marks.marksAre({ "a/openai.svg": "/openai.svg" });
  const row = whoRow({
    label: "AI", words: { own: "Own", off: "Nobody", others: "Others" }, first: ["chatgpt", "ollama", "openai"], shown: "chatgpt", answers: null,
    press() {}, others() {},
  });
  const card = agentMark({ id: "cursor", mark: "Cu", title: "Cursor" });
  await later();
  assert.deepEqual(row.byClass("who-mark").slice(0, 3).map((mark) => shown(mark)[0] ?? mark.textContent), ["Ch", PICTURE, "/openai.svg"]);
  assert.deepEqual(shown(card), [PICTURE]);
  marks.marksAre({});
});

const FOLDER = fileURLToPath(new URL("../src/assets/marks/", import.meta.url));
const README = "src/assets/marks/README.md";
const about = readFileSync(join(FOLDER, "README.md"), "utf8");
const inFolder = readdirSync(FOLDER).filter((file) => file !== "README.md");
/** Every name a file can have: whoever can answer, and every agent. */
const NAMES = new Set([...Object.keys(marks.PROGRAMS.minds), ...AGENT_PROVIDERS, "claude", "openai", "gemini", "openrouter"]);
/** Whose owner wants to be asked before the mark is shown. */
const ASK_FIRST = { claude: "Anthropic", anthropic: "Anthropic", gemini: "Google", antigravity: "Google", ollama: "Ollama" };

/** What is still to be done about the files, in words for whoever has just put one there. */
function toDo(files, readme) {
  const rows = new Map();
  for (const [row, first] of readme.matchAll(/^\| (`[^|]+) \|.*$/gm)) for (const [, file] of first.matchAll(/`([^`]+)`/g)) rows.set(file, row);
  const said = [];
  for (const file of files) {
    const name = file.replace(/(?:-dark)?\.(?:svg|png)$/, "");
    if (!NAMES.has(name)) said.push(`${file}: no AI or agent is called that, so nobody would see it. The names are in ${README}.`);
    if (!rows.has(file)) said.push(`${file}: it needs its row in the first table of ${README}: where it is from, its licence, what its owner says about showing it.`);
    if (ASK_FIRST[name] && !/\| [^|]*\bPermission: \S[^|]* \|$/.test(rows.get(file) ?? "")) {
      said.push(`${file}: ${ASK_FIRST[name]} wants to be asked before its mark is shown, and Nobi itself brings none until then. Whom to ask is in ${README}; note the permission there, in the last column of the file's row, as "Permission: 3 January 2027, by e-mail".`);
    }
  }
  for (const file of rows.keys()) if (!files.includes(file)) said.push(`${file}: it has a row in the first table of ${README}, but it isn't in the folder.`);
  return said;
}

test("each file in the folder has its row in the README there, and each row its files", (t) => {
  // Which marks are shown is for the owners of this project to decide. What is still to be written down, or asked for,
  // after one was put in is said here, and holds up nothing; a row whose file is gone is a mistake.
  const gone = (said) => said.endsWith("but it isn't in the folder.");
  const left = toDo(inFolder, about);
  for (const said of left.filter((one) => !gone(one))) t.diagnostic(said);
  assert.deepEqual(left.filter(gone), []);
});

test("for the marks of Claude, Anthropic, Gemini, Antigravity and Ollama it says that their owners want to be asked, until the permission is noted", () => {
  const readme = (last) => `| \`chatgpt.svg\` | ChatGPT | here | MIT | its page |\n${last}`;
  for (const [name, owner] of Object.entries(ASK_FIRST)) {
    for (const file of [`${name}.svg`, `${name}-dark.png`]) {
      const row = (last) => readme(`| \`${file}\` | it | there | none | ${last} |`);
      const [dropped, asked, ...more] = toDo(["chatgpt.svg", file], readme(""));
      assert.deepEqual([dropped.startsWith(`${file}: it needs its row`), more], [true, []]);
      assert.ok(asked.startsWith(`${file}: ${owner} wants to be asked before`) && asked.includes(README), asked);
      assert.deepEqual(toDo(["chatgpt.svg", file], row("its page")), [asked], "a row alone is no permission");
      assert.deepEqual(toDo(["chatgpt.svg", file], row("[its page](https://example.org). Permission: 3 January 2027, by e-mail")), []);
    }
  }
  assert.equal(toDo(["chatgpt.svg", "chatgtp.svg"], readme("")).length, 2, "a slip in the name is told as well");
  assert.deepEqual(toDo([], readme("")).map((said) => said.split(":")[0]), ["chatgpt.svg"]);
});

test("whoever has no file stands in the README with what has to be asked, and where", () => {
  const without = new Map([...about.matchAll(/^\| ([a-z-]+) \| [^|]+ \| (.+) \|$/gm)].map(([, name, ask]) => [name, ask]));
  for (const name of NAMES) assert.ok(without.has(name) || inFolder.some((file) => file.startsWith(`${name}.`)), `${name} is missing`);
  for (const [name, owner] of Object.entries(ASK_FIRST)) {
    if (without.has(name)) assert.match(without.get(name), new RegExp(`^the same|\\b${owner}'s .*https:`), name);
  }
});

test("every button \"Continue with ChatGPT\" has the logo", () => {
  const src = fileURLToPath(new URL("../src/", import.meta.url));
  const code = readdirSync(src, { recursive: true }).filter((file) => file.endsWith(".ts")).map((file) => readFileSync(join(src, file), "utf8")).join("\n");
  const buttons = [...code.matchAll(/(\w+)\(button\((?:[kt]\("(?:k\.)?gpt\.continue"\)|signInName\()/g)].map(([, around]) => around);
  assert.equal(buttons.length, code.match(/button\((?:[kt]\("(?:k\.)?gpt\.continue"\)|signInName\()/g).length);
  assert.ok(buttons.length >= 6 && buttons.every((around) => around === "withLogo"), buttons.join());
});

/** What is in an SVG besides the drawing. The names of its namespaces and its type are addresses that nobody fetches. */
const besides = (svg) => svg.replace(/\bxmlns(?::\w+)?\s*=\s*(?:"[^"]*"|'[^']*')|<!DOCTYPE[^>[]*>/g, "")
  .match(/<(?:script|a|foreignObject|iframe)\b|\son\w+\s*=|<!(?:ENTITY|DOCTYPE)|javascript:|@import|(?:href\s*=|url\()(?!\s*["']?(?:#|data:image\/))|\bhttps?:/gi) ?? [];

test("a mark is a drawing and nothing else: no script, no link, nothing from elsewhere", () => {
  for (const file of inFolder.filter((name) => name.endsWith(".svg"))) {
    const drawn = readFileSync(join(FOLDER, file), "utf8");
    assert.match(drawn, /<svg\b[^>]*\bviewBox=/, `${file} needs a viewBox to be drawn at any size`);
    assert.deepEqual(besides(drawn), [], `${file}: this is no drawing: ${besides(drawn).join(" ")}`);
  }
  const svg = (inside) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 8 8">${inside}</svg>`;
  const fine = [`<style>.a{fill:url(#g)}</style><use xlink:href="#p"/><image href="data:image/png;base64,YQ=="/>`, `<path class="a" d="M0 0h8" fill="url( '#g')"/>`];
  for (const inside of fine) assert.deepEqual(besides(svg(inside)), [], inside);
  const not = ["<script>1</script>", `<a href="#p"/>`, `<path onload="x()"/>`, `<image href="//example.org/a.png"/>`, `<path fill="url(https://example.org/#g)"/>`, "<style>@import 'a.css'</style>", `<foreignObject/>`];
  for (const inside of not) assert.ok(besides(svg(inside)).length, inside);
  assert.ok(besides(`<!DOCTYPE svg [<!ENTITY a "b">]>${svg("")}`).length);
});

// With the real Vite, on a copy: the empty folder builds, and a file that is put there is found without a line of code.
test("what lies in the folder is found as Nobi is built, and so is that nothing does", async () => {
  const { build } = await import("vite");
  const root = mkdtempSync(join(tmpdir(), "nobi-marks-"));
  const put = (path, words) => { mkdirSync(join(root, path, ".."), { recursive: true }); writeFileSync(join(root, path), words); };
  try {
    cpSync(fileURLToPath(new URL("../src/ui/marks.ts", import.meta.url)), join(root, "ui/marks.ts"), { recursive: true });
    put("ui/app-mark.ts", "export const marksAre = (found: object) => { (globalThis as any).found = found; };");
    put("assets/marks/README.md", "# Nothing here");
    const built = async () => {
      const { output } = await build({ root, configFile: false, logLevel: "silent", build: { write: false, rolldownOptions: { input: join(root, "ui/marks.ts") } } });
      await import(`data:text/javascript,${encodeURIComponent(output[0].code)}`);
      return globalThis.found;
    };
    assert.deepEqual(await built(), {});
    put("assets/marks/openrouter.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M1 1h6v6H1z${" ".repeat(20_000)}"/></svg>`);
    const [[path, address], ...more] = Object.entries(await built());
    assert.deepEqual([path, more], ["../assets/marks/openrouter.svg", []]);
    assert.match(address, /^data:image\/svg\+xml/, "however large, it comes with the page");
  } finally {
    rmSync(root, { recursive: true, force: true });
    delete globalThis.found;
  }
});
