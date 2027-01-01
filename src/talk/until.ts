// "Tell me when …" in the bubble: what has been understood, in one line with a cross, and the word when it is so
// (src/core/until.ts, src-tauri/src/until.rs).

import { Bridge, IS_TAURI } from "../core/bridge";
import { FULL, Untils, type Awaited, type Came, type Until, type What } from "../core/until";
import { fold } from "../core/when";
import { capital } from "../core/when-said";
import { getLang } from "../i18n/core";
import { k } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import { worksNow } from "./chat";
import { button, say, trouble, wayBack } from "./does";
import { ICONS } from "./icons";

/** "when port 3000 opens". */
export function untilName(what: What | Awaited): string {
  switch (what.of) {
    case "port": return k(what.opens ? "k.until.open" : "k.until.free", { port: what.port });
    case "battery": return what.level >= FULL ? k("k.until.full") : k("k.until.level", { n: what.level });
    case "download": return k("k.until.download");
    case "agent": return what.name ? k("k.until.name", { name: what.name }) : k("k.until.agent");
    default: return k("k.until.name", { name: what.name });
  }
}

/** Whether a program of that name runs, as far as it has been asked; `then`: once it is known. */
const runs = new Map<string, boolean>();
/** The bubble opens: what ran before may have ended. */
export const forgetPrograms = () => runs.clear();

/** What "shop-web" is: a session at work, or a program that runs. Null: neither; undefined: it is looked for. */
export function meantBy(what: Awaited, then: () => void = () => {}): What | null | undefined {
  if (what.of !== "end") return what;
  const flat = (text: string) => fold(text, getLang());
  const session = worksNow().find((name) => flat(name) === flat(what.name));
  if (session) return { of: "agent", name: session };
  const there = runs.get(what.name);
  if (there !== undefined) return there ? { of: "program", name: what.name } : null;
  void look(what.name).then(then);
  return undefined;
}
async function look(name: string): Promise<void> {
  runs.set(name, IS_TAURI ? !!(await Bridge.untilRuns(name)) : true);
}

/** One line for what is waited for; its cross ends that, and so does "That's not what I meant". */
function row(one: Until, gone: () => void): HTMLElement {
  const stop = wayBack(h("button", { type: "button", title: k("k.cancel"), "aria-label": k("k.cancel") }, icon(ICONS.close, 13)));
  stop.addEventListener("click", () => { void Untils.stop(one.id); gone(); });
  return h("div", { class: "until" }, icon(ICONS.bell, 16), h("span", { text: capital(untilName(one.what)) }), stop);
}

/** It waits for that from now on, and says what it has understood. */
export async function waitsFor(awaited: Awaited): Promise<HTMLElement> {
  if (awaited.of === "end" && !worksNow().length) await look(awaited.name);
  const what = meantBy(awaited) ?? (awaited.of === "end" ? (await look(awaited.name), meantBy(awaited)) : null);
  if (!what) return say(k("k.until.none"));
  try {
    const one = await Untils.set(what);
    if (!one) return say(k("k.failed"), "answer failed");
    const el: HTMLElement = h("div", { class: "turn-body" }, row(one, () => el.replaceChildren(say(k("k.undone"), "answer dim"))));
    return el;
  } catch (err) {
    const why = String(err instanceof Error ? err.message : err).replace(/^Error:\s*/, "");
    if (why === "until_already") return say(k("k.until.already"));
    if (why === "until_none") return say(k("k.until.none"));
    return why === "until_full" ? say(k("k.until.most")) : trouble(err);
  }
}

/** All that it waits for, over the empty bubble. */
export const untilRows = (): HTMLElement[] => Untils.all().map((one) => row(one, () => {}));

/** It is so. */
export function hasCome({ what, how, name }: Came, close: () => void): HTMLElement {
  const words = () => {
    switch (what.of) {
      case "port": return k(what.opens ? "k.came.open" : "k.came.free", { port: what.port });
      case "battery": return what.level >= FULL ? k("k.came.full") : k("k.came.level", { n: what.level });
      case "download": return how === "stopped" ? k("k.came.stopped") : k("k.came.download", { name });
      case "agent": return k(how === "asks" ? "k.came.asks" : how === "failed" ? "k.came.failed" : "k.came.done", { name });
      case "program": return k("k.came.ended", { name: what.name });
    }
  };
  const acts = [
    what.of === "port" && what.opens ? button(`localhost:${what.port}`, () => { close(); void Bridge.openSite(`http://localhost:${what.port}`); }, true) : null,
    what.of === "agent" ? button(k("k.show"), () => { close(); void Bridge.buddyOpenIsland(); }, true) : null,
  ].filter((it) => it !== null);
  return h("div", { class: "turn-body" }, say(words(), "answer big"), h("div", { class: "acts" }, ...acts, button(k("k.thanks"), close, !acts.length)));
}
