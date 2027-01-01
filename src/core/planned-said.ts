// What is said of one that is planned (planned.ts): when it starts, how it stands, and what came of it the last time. The
// island's rows, Settings and the mascot's bubble say it in the same words.

import { dateFormat, getLang } from "../i18n/core";
import { t } from "../i18n/island";
import { p } from "../i18n/planned";
import { dayKey } from "./day-key";
import { ruleName } from "./agenda-said";
import type { Seal } from "./letter";
import { NOT_PLANNED, type Planned, type Starts } from "./planned";
import { momentName, withTime } from "./when-said";

const clock = (ms: number): string => {
  const of = new Date(ms);
  return `${String(of.getHours()).padStart(2, "0")}:${String(of.getMinutes()).padStart(2, "0")}`;
};

/** "22:00" of today, "tomorrow, 03:00", "Monday 4, 09:00". */
export function momentSaid(ms: number, now = new Date()): string {
  const day = dayKey(new Date(ms));
  return day === dayKey(now) ? clock(ms) : momentName(day, clock(ms), now);
}

/** When it starts: "tomorrow, 03:00", "When shop-web is done", "on weekdays, 09:00". */
export function startsSaid(when: Starts, now = new Date()): string {
  switch (when.on) {
    case "time": return momentSaid(when.at, now);
    case "limit": return `${p("limit")} · ${momentSaid(when.at, now)}`;
    case "after": return p("after", { name: when.name });
    case "again": return withTime(ruleName(when.rule), when.time);
  }
}

/** What stands in the field when one that is planned is changed: read again, it says the same. */
export function typedAs(when: Starts, now = new Date()): string {
  if (when.on === "again") return when.time;
  if (when.on !== "time") return "";
  const day = dayKey(new Date(when.at));
  return day === dayKey(now) ? clock(when.at) : `${dateFormat({ day: "numeric", month: "long" }, getLang()).format(when.at)} ${clock(when.at)}`;
}

/** What one is called: as its user wrote, or by the first line it is told; of one that only hands over a file, by that. */
export const titleOf = ({ name, wish, files }: Pick<Planned, "name" | "wish" | "files">): string =>
  name || wish.prompt.split("\n").map((line) => line.trim()).find(Boolean) || files[0] || "";

/** The project it starts in, by its folder's name. */
export const projectOf = ({ wish }: Pick<Planned, "wish">): string => wish.folder.split(/[\\/]/).filter(Boolean).pop() ?? "";

/** How a run has ended, in a word or two; "" where nobody saw it. */
export function sealSaid(seal: Seal | ""): string {
  if (!seal) return "";
  return seal === "asks" ? t("state.asks") : seal === "said" ? t("state.finished") : t(`res.v.${seal}`);
}

/** How one stands. `is`: who is to act on that: nobody, the clock, its agent, or its user. */
export function standsSaid(one: Planned, waits: boolean, now = new Date()): { is: "rests" | "clock" | "works" | "asks"; says: string } {
  if (one.begins) return { is: "works", says: p("begins") };
  if (one.run && waits) return { is: "asks", says: p("waits") };
  if (one.run) return { is: "works", says: p("works") };
  const why = one.asks;
  if (why?.is === "missed") return { is: "asks", says: p("missed", { when: momentSaid(why.at, now) }) };
  if (why?.is === "stuck") return { is: "asks", says: why.says };
  if (why?.is === "broke") return { is: "asks", says: p("broke", { name: one.when.on === "after" ? one.when.name : "" }) };
  if (why?.is === "failed") return { is: "asks", says: p("failed") };
  if (one.paused) return { is: "rests", says: p("paused") };
  return { is: "clock", says: one.when.on === "again" && one.next ? momentSaid(one.next, now) : startsSaid(one.when, now) };
}

/** Why it can't be planned or started, from what Rust said. */
export function notPlanned(err: unknown): string {
  const why = (err instanceof Error ? err.message : String(err ?? "")).replace(/^Error:\s*/, "").trim();
  const word = NOT_PLANNED.find((one) => one === why);
  return word ? p(word) : why || t("as.failed");
}
