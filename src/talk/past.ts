// "Where did we fix the login test?", answered in the bubble out of the user's own past sessions (src/core/past.ts). What
// was found stands there for them alone: no question to an AI has it in it, unless they lay a place of it on the line
// themselves ("Ask with this").

import { Bridge, IS_TAURI, onEvent } from "../core/bridge";
import type { Past } from "../core/past";
import { State } from "../core/state";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { foundNews, foundView, type FoundHands, type PastNews } from "../ui/found";
import { acts, button, copy } from "./does";

/** What the bubble does for it. */
export interface PastHost {
  /** Lays a text on the line, to ask about it. Null: nobody would answer. */
  ask(): ((name: string, text: string) => void) | null;
  /** Something has come to what `el` shows, or has gone: it is read from its beginning. */
  drawn(el: HTMLElement, what: () => void): void;
  settings(): void;
}
let host: PastHost | null = null;
export const pastHost = (its: PastHost): void => { host = its; };
/** To be called once. */
export const hearPast = () => onEvent<PastNews>("past-found", foundNews);

/** In a plain browser there are made-up ones (demo-past.ts). */
let reads: Pick<FoundHands, "search" | "more" | "open"> = { search: Bridge.pastSearch, more: Bridge.pastMore, open: Bridge.pastOpen };
export const pretendPast = (its: typeof reads): void => { reads = its; };

export function pastView({ words }: Past): HTMLElement {
  if (!State.settings.pastSessions) return h("div", { class: "turn-body" }, acts(button(k("k.do.pastOff"), () => host?.settings(), true)));
  const { el } = foundView(words, { ...reads, copy, button, ask: host?.ask(), drawn: (what) => (host ? host.drawn(el, what) : what()) });
  return el;
}

/** Nothing of it is shown any more. */
export const forgetPast = (): void => { if (IS_TAURI) void Bridge.pastStop(); };
