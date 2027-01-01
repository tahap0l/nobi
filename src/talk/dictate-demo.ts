// Speaking instead of typing with nobody listening, to see how it looks without the app: `talk.html?dictate=on`
// (it records for the line), `=writes` (what was said is being written down), `=done` (and stands in the line),
// `=hears` (it records for a box of the island's), or a word for what went wrong: `=key`, `=mic-denied`, `=offline`.

import { Bridge } from "../core/bridge";
import { getLang } from "../i18n/core";
import type { Dictated, Ear, listen } from "./dictate";

const SAID = { tr: "Yarın sabah dokuzda dişçiye gideceğim, sekizde hatırlat", en: "I'm at the dentist at nine tomorrow, remind me at eight" };

/** Makes `how` come true for the next dictation: Rust's part of it, and the recorder. `done`: what Rust would say came of it. */
export function pretendDictation(how: string, done: (news: Dictated) => void): typeof listen {
  const said = SAID[getLang() === "tr" ? "tr" : "en"];
  Bridge.dictateBegin = async () => {
    if (how === "key") throw new Error("key");
    return { by: "openai", id: 1 };
  };
  Bridge.dictateEnd = async () => {};
  Bridge.dictateAt = async () => {};
  Bridge.dictateHeard = async () => {
    if (how === "writes") return;
    window.setTimeout(() => done({ id: 1, into: "line", text: how === "offline" ? "" : said, why: how === "offline" ? "offline" : "" }), 700);
  };
  return async (): Promise<Ear> => {
    if (how.startsWith("mic-")) throw new Error(how);
    return {
      level: () => 0.2 + 0.7 * Math.abs(Math.sin(performance.now() / 170) * Math.sin(performance.now() / 610)),
      drop: () => {},
      stop: async () => ({ sound: new Blob(["sound"]), kind: "audio/webm" }),
    };
  };
}
