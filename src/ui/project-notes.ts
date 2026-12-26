// What is to be remembered of a project, in the launcher: the user's own text, on a page they can read and change, and
// whether it goes along with the message. What stands there is what the agent gets, and nothing else.

import { IslandBridge } from "../core/bridge";
import { State } from "../core/state";
import { t } from "../i18n/island";
import { h, icon } from "./dom";

const NOTE_ICON = "M6 3.5h9l4 4V20.5H6zM15 3.5v4h4M9 12h7M9 15.5h5";
const CHECK_ICON = "M5 12.5l4.5 4.5L19 7";
const PLUS_ICON = "M12 5v14M5 12h14";
/** Written down so long after the last key. */
const REST_MS = 700;

/** The page that is open somewhere hears of a line that was added from elsewhere: its next key would write over it. */
const pages = new Set<(line: string) => Promise<void>>();

export interface ProjectNotes {
  el: HTMLElement;
  /** The launcher is set to the project of this folder; null: to none. */
  show(folder: string | null): void;
  /** What goes along with the message now: "" for nothing. */
  along(): string;
  /** The message has gone: another one goes without, unless it is said again. */
  sent(): void;
}

/** `changed`: it is taller or smaller. `back`: the cursor goes back to the message. */
export function buildProjectNotes(changed: () => void, back: () => void, say: (text: string, kind?: "ok" | "error") => void): ProjectNotes {
  let folder: string | null = null;
  let text = "";
  let open = false;
  let goes = false;
  let rest: number | undefined;
  const fold = h("button", { class: "asst-chip", type: "button", "aria-expanded": "false" }, h("span"));
  const withIt = h("button", { class: "asst-chip asst-with", type: "button", "aria-pressed": "false" });
  const row = h("div", { class: "asst-row" }, icon(NOTE_ICON, 14), h("div", { class: "asst-choices" }, fold, withIt));
  const page = h("textarea", { class: "notes-page", spellcheck: "false", rows: "4", placeholder: t("pn.place"), "aria-label": t("pn.title") });
  const save = h("button", { class: "res-fold", type: "button", text: t("pn.export") });
  const clear = h("button", { class: "res-fold", type: "button", text: t("pn.clear") });
  const sheet = h("div", { class: "notes-sheet", hidden: true }, page, h("div", { class: "notes-foot" }, h("span", { class: "grow" }), save, clear));
  const el = h("div", { class: "notes", hidden: true }, row, sheet);
  let sureUntil = 0;

  const paint = () => {
    el.hidden = !folder || !State.settings.projectNotes;
    fold.replaceChildren(h("span", { text: t("pn.title") }));
    fold.setAttribute("aria-expanded", String(open));
    fold.classList.toggle("on", open);
    withIt.hidden = !text.trim();
    withIt.classList.toggle("on", goes);
    withIt.setAttribute("aria-pressed", String(goes));
    withIt.replaceChildren(icon(goes ? CHECK_ICON : PLUS_ICON, 11), h("span", { text: t("pn.along") }));
    sheet.hidden = !open;
    save.hidden = clear.hidden = !text.trim();
    const sure = performance.now() < sureUntil;
    clear.textContent = t(sure ? "pn.sure" : "pn.clear");
    changed();
  };
  const keep = async () => {
    window.clearTimeout(rest);
    rest = undefined;
    const at = folder;
    if (!at) return;
    try {
      const kept = await IslandBridge.projectNotesSet(at, text);
      if (folder !== at || rest !== undefined) return;
      // What was masked or cut stands there as it was written down, so nobody takes the other for it.
      if (kept.masked || kept.cut) {
        page.value = text = kept.text;
        say(t(kept.masked ? "pn.masked" : "pn.cut"), "error");
      }
    } catch {
      say(t("as.failed"), "error");
    }
    paint();
  };
  page.addEventListener("input", () => {
    text = page.value;
    window.clearTimeout(rest);
    rest = window.setTimeout(() => void keep(), REST_MS);
    paint();
  });
  page.addEventListener("blur", () => rest !== undefined && void keep());
  // Keys are the page's own there: Enter is a new line, and no message goes.
  page.addEventListener("keydown", (e) => e.key !== "Escape" && e.stopPropagation());
  fold.addEventListener("click", () => {
    open = !open;
    paint();
    if (open) page.focus();
    else back();
  });
  withIt.addEventListener("click", () => {
    goes = !goes;
    // What goes is to be seen.
    if (goes) open = true;
    paint();
    back();
  });
  save.addEventListener("click", () => {
    const at = folder;
    if (at) void IslandBridge.projectNotesExport(at).then((path) => path && say(t("pn.exported", { path }), "ok"), () => say(t("as.failed"), "error"));
  });
  clear.addEventListener("click", () => {
    if (performance.now() >= sureUntil) {
      sureUntil = performance.now() + 3_000;
      window.setTimeout(paint, 3_020);
      return paint();
    }
    sureUntil = 0;
    page.value = text = "";
    goes = false;
    void keep();
  });

  pages.add(async (line) => {
    const at = folder;
    if (!at) return;
    // It may be the same project by another of its folders.
    const its = (await IslandBridge.projectNotes(at))?.text ?? "";
    if (folder !== at || !its.includes(line) || text.includes(line)) return;
    page.value = text = `${text.trimEnd()}\n${line}`.trimStart();
    paint();
  });

  return {
    el,
    show(to) {
      if (to === folder) return paint();
      if (rest !== undefined) void keep();
      [folder, text, goes] = [to, "", false];
      page.value = "";
      paint();
      if (!to || !State.settings.projectNotes) return;
      void IslandBridge.projectNotes(to).then((notes) => {
        if (folder !== to || page.value) return;
        page.value = text = notes?.text ?? "";
        paint();
      });
    },
    along: () => (goes && State.settings.projectNotes ? text.trim() : ""),
    sent() {
      goes = false;
      paint();
    },
  };
}

/** A line about a finished task, for the page: what was asked, when, and how it stands. */
export async function noteDown(folder: string, line: string): Promise<boolean> {
  const notes = await IslandBridge.projectNotes(folder);
  if (!notes) return false;
  try {
    const { text } = await IslandBridge.projectNotesSet(folder, `${notes.text.trimEnd()}\n${line}`.trimStart());
    const is = text.includes(line.slice(0, 40));
    if (is) await Promise.all([...pages].map((hear) => hear(line)));
    return is;
  } catch {
    return false;
  }
}
