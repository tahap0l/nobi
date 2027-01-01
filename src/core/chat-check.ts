// What a file with the mascot's lines (src/i18n/chat/<lang>.json) has to keep to: said once, for the test and for
// whoever writes one (`node scripts/check-chat.mjs [lang]`).

import { familyOf } from "./character";
import { FAMILIES, POOLS, WHENS, WORDS, slotsIn, type Lines, type PoolName } from "./chat-lines";
import type { Lang } from "../i18n/core";
import { MASCOT_THEMES, type MascotTheme } from "./mascot-theme";

const CAST = Object.keys(MASCOT_THEMES) as MascotTheme[];

/** So long a line is at most where its pool says nothing. Chinese, Japanese and Korean need half of it. */
const MOST = 140;
const EMOJI = /\p{Extended_Pictographic}/u;
/** What nobody measured, what wasn't done, what somebody is to feel guilty for, and an AI's small talk about itself. */
const NEVER: Partial<Record<Lang, RegExp>> = {
  tr: /her şey yolunda|güvendesin|bir şey kaçmaz|merak etme, ben|kaydettim|not ettim|aklımda tut|yapay zek[aâ] olarak|dil modeli|beni (?:yalnız|unut|fırlat|düşür|bırakıp)|neredeydin|nerelerdesin|yardımcı olabilir|seksi|öpücük|sevgilim|aşkım/iu,
  en: /everything(?:'s| is) (?:fine|all right|under control)|you(?:'re| are) safe|i(?:'ve| have) (?:saved|recorded|noted)|as an ai|language model|you (?:left|forgot|threw|dropped|abandoned) me|where were you|how can i help|anything else i can|sexy|darling|sweetheart/iu,
};

/** The pools a character should have something of its own for, and a family. */
export const OF_CHARACTER: readonly PoolName[] = ["who", "hi", "how", "bored", "love", "praise", "joke", "tell", "night", "home", "eat", "touch.stroke", "touch.poke", "intro"];
export const OF_FAMILY: readonly PoolName[] = ["hi", "how", "doing", "love", "praise", "thanks", "insult", "sorry", "bored", "tired", "bye", "night", "laugh", "glad", "angry", "touch.stroke", "touch.poke", "touch.lift", "touch.setdown", "welcome", "head", "self.hello", "self.back", "day.told", "day.luck", "day.went", "went.good"];

/** What is wrong with `lines`; `missing`: what a character or a family has no line for yet, which is no mistake. */
export function checkChat(lines: Lines, lang: Lang): { wrong: string[]; missing: string[]; count: number } {
  const wrong: string[] = [];
  const missing: string[] = [];
  let count = 0;
  const seen = new Map<string, string>();
  for (const word of WORDS) if (!lines.words?.[word]) wrong.push(`words.${word} is missing`);
  if (!Array.isArray(lines.crisis) || lines.crisis.length < 3) wrong.push("crisis: three sentences or more");
  if (!lines.all) return { wrong: [...wrong, "all is missing"], missing, count };
  const speakers = new Set<string>(["all", ...FAMILIES, ...CAST]);
  for (const [who, pools] of Object.entries(lines)) {
    if (who === "words" || who === "crisis") continue;
    if (!speakers.has(who)) { wrong.push(`${who}: nobody of that name`); continue; }
    for (const [key, all] of Object.entries(pools as Record<string, string[]>)) {
      const at = `${who} ${key}`;
      const [name, when] = key.split("@");
      const pool = name.startsWith("did.") ? POOLS.did : POOLS[name as PoolName];
      if (!pool || name === "did") { wrong.push(`${at}: there is no such pool`); continue; }
      if (when !== undefined && !(WHENS as readonly string[]).includes(when)) wrong.push(`${at}: there is no @${when}`);
      const slots = "slots" in pool && pool.slots ? String(pool.slots).split(" ") : [];
      const most = ("most" in pool && pool.most) || MOST;
      for (const line of all) {
        count++;
        const say = (what: string) => wrong.push(`${at}: ${what}: ${JSON.stringify(line)}`);
        if (!line.trim() || line !== line.trim()) say("empty, or a space too many");
        if (line.length > most) say(`${line.length} letters, ${most} at most`);
        if (/[\n<>]/.test(line)) say("one line of plain text");
        if (EMOJI.test(line)) say("no emoji");
        if ((line.match(/[!！]/g) ?? []).length > 1) say("one exclamation mark at most");
        if (/\S\{\w+\}|\{\w+\}['’]/.test(line.replace(/[\s("“„«「『¿¡]\{|^\{/g, " {")) && !/^(?:ja|ko|zh)/.test(lang)) say("a slot takes no ending");
        for (const slot of slotsIn(line)) if (!slots.includes(slot)) say(`{${slot}} has nothing to stand for`);
        if (NEVER[lang]?.test(line)) say("this it never says");
        const before = seen.get(line);
        if (before && before.split(" ")[1] !== key) say(`stands in ${before} as well`);
        else if (before) say(`twice, in ${before}`);
        seen.set(line, at);
      }
    }
  }
  for (const [name, pool] of Object.entries(POOLS)) {
    const has = lines.all[name]?.filter((line) => !slotsIn(line).length || pool.slots).length ?? 0;
    if (has < pool.least) wrong.push(`all ${name}: ${has} lines, ${pool.least} are wanted`);
    // One that stands without its slots is needed where the name isn't known.
    if (pool.slots === "name" && name !== "knowname" && !lines.all[name]?.some((line) => !slotsIn(line).length)) wrong.push(`all ${name}: none without {name}`);
  }
  const has = (who: string, name: string) => Object.keys(lines[who] ?? {}).some((key) => key.split("@")[0] === name);
  for (const family of FAMILIES) for (const name of OF_FAMILY) if (!has(family, name)) missing.push(`${family} ${name}`);
  for (const theme of CAST) for (const name of OF_CHARACTER) if (!has(theme, name)) missing.push(`${theme} (${familyOf(theme)}) ${name}`);
  return { wrong, missing, count };
}
