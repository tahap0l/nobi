// A talk with nobody at the other end, to see how it looks without the app: `talk.html?live=on`, `=opens`,
// `=muted`, or a word for why it ended (`=silence`, `=refused:404`, `=mic-denied`; `endOf` in core/live.ts).
// `&wishes=weather|timer 10 minutes tea`: what the voice hands on, one after the other, and nothing is said.

import { Bridge } from "../core/bridge";
import { getLang } from "../i18n/core";
import type { connect } from "./live-line";

/** "wish": the voice hands that on, and it is done. */
const EN = [["user", "What's on tomorrow morning?"], ["mascot", "The dentist at nine, and the team at eleven. Leave at half past eight and you'll have time for a coffee."], ["user", "Then remind me at eight."], ["wish", "remind me tomorrow at 8:00 to leave for the dentist"], ["mascot", "Eight o'clock it is."]] as const;
const TR = [["user", "Yarın sabah ne var?"], ["mascot", "Dokuzda dişçi, on birde ekip toplantısı. Sekiz buçukta çıkarsan kahveye de vakit kalır."], ["user", "O zaman sekizde hatırlat."], ["wish", "remind me tomorrow at 8:00 to dişçiye çık"], ["mascot", "Sekizde hatırlatırım."]] as const;

const BEGINS = ["opens", "on", "muted"];

/** Makes `how` come true for the next talk: Rust's part of it and the line. */
export function pretend(how: string, wishes: string | null): typeof connect {
  Bridge.liveOpen = async () => ({ id: 1, way: "codex" });
  Bridge.liveCall = async () => {
    if (!BEGINS.includes(how) && how !== "silence") throw new Error(how);
    return "";
  };
  return async (tells) => {
    let speaks: "user" | "mascot" | "" = "";
    const loud = () => 0.25 + 0.7 * Math.abs(Math.sin(performance.now() / 170) * Math.sin(performance.now() / 610));
    return {
      offer: async () => "",
      answer: async () => {
        if (how === "opens") return;
        tells.message('{"type":"session.started"}');
        if (how === "silence") return void window.setTimeout(() => tells.lost("silence"), 200);
        if (how === "muted") document.querySelector<HTMLElement>(".live-bar:not(.dictate-bar) .tool")?.click();
        let at = 0;
        const talk = wishes ? wishes.split("|").map((line) => ["wish", line] as const) : getLang() === "tr" ? TR : EN;
        for (const [by, text] of talk) {
          if (by === "wish") {
            window.setTimeout(() => tells.message(JSON.stringify({ type: "delegation.created", item: { id: "wish", content: [{ text }] } })), at += 300);
            continue;
          }
          const type = by === "user" ? "input_transcript.added" : "output_transcript.added";
          for (const word of text.match(/\s*\S+/g) ?? []) {
            const from = (at += 90);
            window.setTimeout(() => {
              speaks = by;
              tells.message(JSON.stringify({ type, item: { text: word }, start_ms: from, end_ms: from + 80 }));
            }, from);
          }
          at += 1_700;
        }
        window.setTimeout(() => (speaks = ""), at);
      },
      send: () => {},
      mute: async () => {},
      levels: () => ({ user: speaks === "user" ? loud() : 0, mascot: speaks === "mascot" ? loud() : 0 }),
      close: () => {},
    };
  };
}
