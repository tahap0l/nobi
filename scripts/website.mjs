// What the website's pages are filled with as they are built (vite.config.ts) and as the tests read them
// (tests/website*.test.mjs). No number stands in a page or a text by hand: where one belongs there is
// `{{tests}}`, and it is counted here, from the code itself. The two tables come from website/data/.
//
//   {{mascots}} {{agents}} {{answered}} {{braked}} {{told}} {{toldLater}} {{languages}} {{tests}}
//   {{tests:en}}   the same as it is written in English: 2,512 and not 2.512
//   {{table:agents}} {{table:compare}}
//   {{logo}}       the name as it is drawn, from website/data/logo.svg

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { products, rows, sources } from "../website/data/compare.mjs";

const root = join(import.meta.dirname, "..");
const read = (file) => readFileSync(join(root, file), "utf8");
const json = (file) => JSON.parse(read(file));

/** Every file below a folder of the repository whose name ends so. */
const files = (folder, end) =>
  readdirSync(join(root, folder), { recursive: true }).map((name) => `${folder}/${String(name).replaceAll("\\", "/")}`).filter((name) => name.endsWith(end));
const count = (names, what) => names.reduce((sum, name) => sum + (read(name).match(what)?.length ?? 0), 0);

/** The agents Nobi knows, as the table on the page shows them. */
export const agents = () => json("website/data/agents.json");

/** Counted from the code; `website/data/agents.json` is held to it by tests/website.test.mjs. */
export function numbers() {
  const rust = ["src-tauri/src", "hook/src", "hook/tests"].flatMap((folder) => files(folder, ".rs"));
  // One that is run by hand only (it asks a real service, say) isn't one that watches over anything.
  const rustTests = count(rust, /^\s*#\[test\]/gm) - count(rust, /^\s*#\[ignore\b/gm);
  const pageTests = count(files("tests", ".test.mjs"), /^\s*test\(/gm);
  const which = (can) => agents().filter((agent) => agent[can]).length;
  return {
    mascots: read("src/core/mascot-theme.ts").match(/^ {2}\w+: \{ tr: /gm).length,
    // All of them; whose requests are answered on the island; who is braked in auto mode; who can be written to and
    // stopped, and how many of those but Claude Code, which hears it at once.
    agents: agents().length,
    answered: which("answers"),
    braked: which("brake"),
    told: which("tell"),
    toldLater: which("tell") - 1,
    // Who can be started from the island.
    started: read("src-tauri/src/launch/who.rs").match(/\bagent\("\w+",/g).length,
    // Turkish and English are in the code, the others are a file each.
    languages: files("src/i18n/locales", ".json").length + 2,
    rustTests,
    pageTests,
    tests: rustTests + pageTests,
  };
}

const LOCALE = { tr: "tr-TR", en: "en-US" };
const text = (value) => String(value).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ── The agents ───────────────────────────────────────────────────────────────

/** A lamp that is lit or not, with the word for those who don't see it. */
const lamp = (on) =>
  on ? '<td class="has"><i aria-hidden="true"></i><span class="visually-hidden" data-i18n="yes">Evet</span></td>'
    : '<td><i aria-hidden="true"></i><span class="visually-hidden" data-i18n="no">Hayır</span></td>';

/** A row for each set of abilities, the most able first: with two dozen agents it is still one look. */
function agentsTable() {
  const rows = new Map();
  for (const { name, answers, brake, tell } of agents()) {
    const key = [answers, brake, tell].map(Number).join("");
    rows.set(key, [...(rows.get(key) ?? []), `<span>${text(name)}</span>`]);
  }
  const many = (key) => [...key].filter((one) => one === "1").length;
  return [...rows].sort(([a], [b]) => many(b) - many(a))
    .map(([key, names]) => `<tr><th scope="row">${names.join(", ")}</th>${[...key].map((one) => lamp(one === "1")).join("")}</tr>`).join("\n                ");
}

// ── Nobi beside the others ───────────────────────────────────────────────────

/** Both languages stand in the page, as on the policy's; the one not chosen is out of sight. */
const both = (value) => (typeof value === "string" ? text(value) : `<span data-lang-block="tr" lang="tr">${text(value.tr)}</span><span data-lang-block="en" lang="en">${text(value.en)}</span>`);

const HAS = { yes: ["Var", "Yes"], partly: ["Kısmen", "In part"], no: ["Yok", "No"], unsaid: ["Yazmıyor", "Not mentioned"] };

/** One answer: whether it has it, what there is to say about that, and where that was read. */
function cell({ has, says, from }) {
  const word = has ? `<b class="is-${has}">${both({ tr: HAS[has][0], en: HAS[has][1] })}</b>` : "";
  const more = says ? `<span class="more">${both(says)}</span>` : "";
  const source = from ? `<a class="from" href="${text(sources[from].url)}" target="_blank" rel="noreferrer">${text(sources[from].name)}</a>` : "";
  return `<td>${word}${more}${source}</td>`;
}

/** The version the site is released with, from package.json. */
const version = () => JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

function compareTable() {
  const head = products.map(({ name, read: day }) => `<th scope="col">${text(name)}<small>${both(day === "{{version}}" ? version() : day)}</small></th>`).join("");
  const body = rows.map((row) =>
    row.group
      ? `<tr class="group"><th scope="colgroup" colspan="${products.length + 1}">${both(row.group)}</th></tr>`
      : `<tr><th scope="row">${both(row.what)}</th>${products.map(({ id }) => cell(row[id])).join("")}</tr>`);
  return `<thead><tr><td></td>${head}</tr></thead>\n          <tbody>\n            ${body.join("\n            ")}\n          </tbody>`;
}

const TABLES = { agents: agentsTable, compare: compareTable };

/** The name of a test may go on in the next line after each of its words. */
const breakable = (source) => source.replace(/<code>([a-z]+(?:_[a-z]+)+)<\/code>/g, (_, name) => `<code>${name.replaceAll("_", "_<wbr>")}</code>`);

/** A page or a script with everything in its place. Pages are written in Turkish. */
export function fill(source) {
  if (!source.includes("{{")) return source;
  const known = numbers();
  return breakable(source).replaceAll("{{logo}}", () => read("website/data/logo.svg").trim()).replace(/\{\{table:(\w+)\}\}/g, (_, name) => TABLES[name]()).replace(/\{\{(\w+)(?::(\w+))?\}\}/g, (all, name, lang = "tr") => {
    if (!Object.hasOwn(known, name)) throw new Error(`Nothing is counted under the name of ${all}`);
    return known[name].toLocaleString(LOCALE[lang]);
  });
}
