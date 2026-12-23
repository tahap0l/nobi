// What there is to say while somebody signs in to talk: the same in the bubble (talk/live-signin.ts) and in
// Settings (settings/live.ts).

import { fmtNum, fmtPercent } from "../i18n/core";
import { k } from "../i18n/talk";
import { endOf, type LiveSigning } from "./live";

/** What stands on the button. `size`: how much is fetched first, in megabytes. */
export const signInName = (size: number) => (size ? k("k.gpt.fetch", { n: fmtNum(size) }) : k("k.gpt.continue"));

/** How far it is. */
export const signInSays = ({ state, percent }: LiveSigning) =>
  state === "fetches" ? k("k.live.fetches", { n: fmtPercent(percent) }) : k(state === "browser" ? "k.gpt.waits" : "k.live.starts");

/** Why there is no talk, or nobody signed in, by the word for it. */
export function whyNoCall(why: string): string {
  const end = endOf(why, "codex");
  // How many gigabytes have to be free: rather a tenth too many than too few.
  const n = fmtNum(Math.ceil((Number(why.split(":")[2]) || 0) / 100) / 10, 1);
  return end ? k(`k.live.why.${end}`, { n }) : k("k.gpt.off");
}
