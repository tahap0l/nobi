// Speaking instead of typing, for a box of the island's: a microphone in the box (src-tauri/src/dictate.rs).
//
// A press asks Rust, which starts the system's own dictation into the box, or has the mascot's bubble record for
// it: the island itself never has the microphone. What was said comes back and is put where the cursor stands. It
// is text in a box like any other, and nothing sends it on.

import { Bridge, onEvent } from "../core/bridge";
import { getPlatform } from "../i18n/core";
import { t } from "../i18n/island";
import { h, icon } from "./dom";

const MIC = "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3";

/** So long the system's own dictation is taken to listen: it says nothing of its end. */
const SYSTEM_MS = 15_000;

type Box = HTMLTextAreaElement | HTMLInputElement;

/** What came of a dictation, as Rust tells it (`dictated`). */
interface Dictated {
  id: number;
  into: string;
  text: string;
  why: string;
}

/** The boxes that can be spoken into, by their names: what Rust says of one goes to the one that stands there now. */
const boxes = new Map<string, { done(news: Dictated): void; press(): void }>();
let listens = false;

/** Whether somebody can listen here at all: Linux has no dictation of its own, and its web view records nothing. */
export const dictates = (): boolean => getPlatform() !== "linux";

/** The text with `said` put where the cursor stands, a word beside the one before it; and where the cursor stands after. */
export function withSaid(value: string, from: number, to: number, said: string): { value: string; at: number } {
  const before = value.slice(0, from);
  const after = value.slice(to);
  const words = `${before && !/\s$/.test(before) ? " " : ""}${said.trim()}${after && !/^\s/.test(after) ? " " : ""}`;
  return { value: before + words + after, at: before.length + words.length };
}

/** Rust says what came of a dictation: the box it was for takes the words. */
export const dictated = (news: Dictated): void => boxes.get(news.into)?.done(news);
/** The shortcut was pressed while this box had the keyboard: as if its microphone was. */
export const keyAt = (into: string): void => boxes.get(into)?.press();

/** Once: what Rust says of a dictation, and the key that begins one where the keyboard is. */
function listen(): void {
  if (listens) return;
  listens = true;
  void onEvent<Dictated>("dictated", dictated);
  void onEvent<string>("dictate-key", keyAt);
}

/** What a box may want to hear of its dictation. */
export interface Hears {
  /** It has begun, and who listens. */
  began?(by: "system" | "openai"): void;
  /** The system couldn't start its own: what it says of that. */
  failed?(text: string): void;
}

/** A box's microphone. */
export interface DictateButton {
  el: HTMLButtonElement;
  /** Shows it where somebody can listen: the system is known only once Nobi has started. */
  place(): void;
  /** The box was typed in: what the system's own dictation showed is over. */
  rest(): void;
}

/** The microphone for `box`. `into`: the box's name for Rust, one word. Hidden where nobody can listen. */
export function dictateButton(box: Box, into: string, hears: Hears = {}): DictateButton {
  const el = h("button", { type: "button", class: "icon-btn dictate", title: t("as.dictate"), "aria-label": t("as.dictate"), "aria-pressed": "false", "data-typing": "" }, icon(MIC, 15));
  /** The dictation the bubble records for this box; 0: none. */
  let id = 0;
  let asks = false;
  let goes: number | undefined;

  const shows = (on: boolean) => {
    el.classList.toggle("listening", on);
    el.setAttribute("aria-pressed", String(on));
  };

  async function press(): Promise<void> {
    if (asks) return;
    // A second press: enough said.
    if (id) return void Bridge.dictateEnd(id, true);
    asks = true;
    box.focus();
    try {
      const begun = await Bridge.dictateBegin(into);
      shows(true);
      window.clearTimeout(goes);
      if (begun.by === "openai") id = begun.id;
      else goes = window.setTimeout(() => shows(false), SYSTEM_MS);
      hears.began?.(begun.by);
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      // OpenAI was chosen, and has no key: that is set where the keys are.
      if (why === "key") void Bridge.openSettingsWindow("yapayzeka/mind-openai");
      // What the system says of its own dictation; a word of Rust's own needs none.
      else if (!/^[a-z-]+$/.test(why)) (hears.failed ?? ((text) => (el.title = text)))(why);
    } finally {
      asks = false;
    }
  }

  boxes.set(into, {
    press: () => void press(),
    done({ id: which, text }) {
      if (which !== id) return;
      id = 0;
      shows(false);
      // Why there are no words the bubble says, which listened.
      if (!text || !box.isConnected) return;
      const put = withSaid(box.value, box.selectionStart ?? box.value.length, box.selectionEnd ?? box.value.length, text);
      // No longer than the box takes of what is typed.
      const most = Number(box.getAttribute("maxlength")) || Infinity;
      box.value = put.value.slice(0, most);
      box.setSelectionRange(Math.min(put.at, most), Math.min(put.at, most));
      // Whoever keeps the box's text (a draft, a button that is dim while it is empty) hears of it as of a key.
      box.dispatchEvent(new Event("input", { bubbles: true }));
      box.focus();
    },
  });
  listen();
  el.addEventListener("click", () => void press());
  // Escape while the bubble records for this box lets go of that, and of nothing else: what was said goes unwritten.
  box.addEventListener(
    "keydown",
    (e) => {
      if ((e as KeyboardEvent).key !== "Escape" || !id) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      void Bridge.dictateEnd(id, false);
    },
    { capture: true },
  );
  // The shortcut dictates into the box that has the keyboard: Rust hears which one that is.
  box.addEventListener("focus", () => void Bridge.dictateAt(into));
  box.addEventListener("blur", () => void Bridge.dictateAt(""));
  const place = () => void (el.hidden = !dictates());
  place();
  return { el, place, rest: () => void (id || shows(false)) };
}
