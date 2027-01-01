// Settings, page by page, for the tests: what each is drawn from, and what it is called.

import { readFileSync } from "node:fs";
import { t } from "../src/settings/i18n.ts";

/** The files of each page, in src/settings/, with the cards that have one of their own. */
export const FILES = {
  genel: ["tabs/genel.ts", "lang.ts"],
  maskot: ["tabs/maskot.ts", "mascot-picker.ts", "outfit-picker.ts", "muse.ts"],
  yapayzeka: ["tabs/yapayzeka.ts", "chatgpt.ts", "mind.ts", "../ui/who.ts"],
  ada: ["tabs/ada.ts"],
  kartlar: ["tabs/kartlar.ts", "calendars.ts"],
  sesli: ["tabs/sesli.ts", "live.ts", "devices.ts", "speech-card.ts", "dictate-card.ts", "voice-head.ts"],
  ajanlar: ["tabs/ajanlar.ts", "tabs/claude.ts", "agent-card.ts", "scripts.ts", "planned.ts", "plans.ts", "machines.ts"],
  prompts: ["tabs/prompts.ts"],
  guvenlik: ["tabs/guvenlik.ts", "phone.ts"],
  kurallar: ["tabs/kurallar.ts"],
  gecmis: ["tabs/gecmis.ts", "deletes.ts", "past.ts"],
  bildirimler: ["tabs/bildirimler.ts"],
  kisayollar: ["tabs/kisayollar.ts"],
  hakkinda: ["tabs/hakkinda.ts"],
};
export const PAGES = Object.keys(FILES);

export const read = (file) => readFileSync(new URL(`../src/settings/${file}`, import.meta.url), "utf8");
export const source = (page) => FILES[page].map(read).join("\n");

/** A page's title and subtitle, as its Tab names them. */
const words = Object.fromEntries(
  PAGES.map((page) => {
    const tab = source(page).match(new RegExp(`Tab = \\{\\s*id: "${page}",\\s*title: \\(\\) => t\\("([^"]+)"\\),\\s*subtitle: \\(\\) => t\\("([^"]+)"\\)`));
    if (!tab) throw new Error(`${page}: no Tab with a title and a subtitle`);
    return [page, { title: tab[1], subtitle: tab[2] }];
  }),
);
export const titleOf = (page) => t(words[page].title);
/** The pages as the shell names them (main.ts builds the same from its TABS). */
export const tabs = () => PAGES.map((id) => ({ id, title: t(words[id].title), subtitle: t(words[id].subtitle) }));
