// What stands in the mascot's lines (src/i18n/chat/<lang>.json) and shouldn't, and what is still missing:
//   node --import ./tests/setup.mjs scripts/check-chat.mjs [lang …]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { checkChat } from "../src/core/chat-check.ts";

const folder = new URL("../src/i18n/chat/", import.meta.url);
const asked = process.argv.slice(2);
const langs = asked.length ? asked : readdirSync(folder).filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5));
let bad = false;
for (const lang of langs) {
  const file = new URL(`${lang}.json`, folder);
  if (!existsSync(file)) { console.log(`${lang}: no file`); continue; }
  const { wrong, missing, count } = checkChat(JSON.parse(readFileSync(file, "utf8")), lang);
  console.log(`${lang}: ${count} lines, ${wrong.length} wrong, ${missing.length} still missing for a family or a character`);
  for (const what of wrong) console.log(`  ✗ ${what}`);
  if (asked.length) for (const what of missing) console.log(`  – ${what}`);
  bad ||= wrong.length > 0;
}
process.exitCode = bad ? 1 : 0;
