// The pictures and files in the box on a session's page, and the + that brings one there: a picture of the screen, or a
// file. Each stands there small, with a cross; a press on a picture opens it large (picture.ts).

import type { Enclosed } from "../core/enclosed";
import { IslandBridge } from "../core/bridge";
import type { Session } from "../core/state";
import { getPlatform } from "../i18n/core";
import { t } from "../i18n/island";
import { canTake, lying, thumbOf } from "../island/enclosed";
import { standing } from "../island/thumbs";
import { base64 } from "../talk/shrink";
import { h, icon, refocus } from "./dom";

export interface EnclosedActions {
  /** Takes a picture of the screen for a message to this session. */
  lookFor(sessionId: string): void;
  /** Opens one that lies in the box, large. */
  openPicture(sessionId: string, id: string): void;
  /** The cursor goes back into the box, after a window of the system's, behind which the island may have folded. */
  backToBox(sessionId: string): void;
  says(text: string, tone: "error"): void;
}

const ICONS = {
  plus: "M12 5v14M5 12h14",
  look: "M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  file: "M20 11.5l-8.4 8.4a5 5 0 0 1-7.1-7.1l8.8-8.8a3.3 3.3 0 0 1 4.7 4.7l-8.8 8.8a1.7 1.7 0 0 1-2.4-2.4l8-8",
  close: "M6 6l12 12M18 6L6 18",
};
const WHAT: Record<Enclosed["what"], string> = {
  picture: "M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 3-3 5 5M15.5 9.5h.01",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  file: "M7 3h7l4 4v14H7zM14 3v4h4",
};

export function buildEnclosed(actions: EnclosedActions, box: HTMLTextAreaElement, who: () => Session | null) {
  const files = h("div", { class: "tell-files", role: "list", "aria-label": t("as.files"), hidden: true });
  const plus = h("button", { type: "button", class: "tell-plus", title: t("tell.plus"), "aria-label": t("tell.plus"), "aria-expanded": "false" }, icon(ICONS.plus, 16));
  const add = (path: string, text: string, press: (s: Session) => void) =>
    h("button", { type: "button", class: "tell-add", onclick: () => { const s = who(); turn(false); if (s) press(s); } }, icon(path, 14), h("span", { text }));
  const first = add(ICONS.look, t("tell.look"), (s) => actions.lookFor(s.id));
  const adds = h("div", { class: "tell-adds", hidden: true }, first,
    add(ICONS.file, t("tell.file"), (s) => void IslandBridge.sessionFilesPick(s.id).finally(() => actions.backToBox(s.id))));
  const turn = (on: boolean) => {
    adds.hidden = !on;
    plus.classList.toggle("on", on);
    plus.setAttribute("aria-expanded", String(on));
  };
  plus.addEventListener("click", () => {
    turn(!!adds.hidden);
    if (!adds.hidden) first.focus({ preventScroll: true });
  });
  adds.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    turn(false);
    plus.focus();
  });

  /** Words go into the box as ever. A picture or a file goes along, and Rust looks where the page isn't told what it is. */
  box.addEventListener("paste", (e) => {
    const s = who();
    if (!s || !canTake(s) || e.clipboardData?.getData("text/plain")) return;
    const pasted = [...(e.clipboardData?.files ?? [])];
    if (!pasted.length && getPlatform() !== "linux") return;
    e.preventDefault();
    if (!pasted.length) {
      void IslandBridge.sessionFilesPaste(s.id).then((came) => { if (came?.words) document.execCommand("insertText", false, came.words); });
    }
    for (const file of pasted) {
      void base64(file).then((bytes) => IslandBridge.sessionFilesPaste(s.id, file.name || "picture.png", bytes)).catch(() => actions.says(t("as.failed"), "error"));
    }
  });

  let drawn = "";
  const tile = (s: Session, file: Enclosed, thumb: string | null | undefined): HTMLElement => {
    const off = t("as.fileOff", { name: file.name });
    const cross = h("button", {
      type: "button", class: "tell-off", title: off, "aria-label": off, "data-key": `off ${file.id}`,
      onclick: () => void IslandBridge.sessionFilesDrop(s.id, file.id),
    }, icon(ICONS.close, 10));
    if (thumb === null) {
      return h("span", { class: "tell-file", role: "listitem", title: file.name }, icon(WHAT[file.what], 12), h("span", { text: file.name }), cross);
    }
    const large = h("button", { type: "button", class: "tell-thumb", title: file.name, "aria-label": file.name, "data-key": file.id, onclick: () => actions.openPicture(s.id, file.id) },
      thumb ? h("img", { src: thumb, alt: "", draggable: "false" }) : null);
    return h("span", { class: "tell-picture", role: "listitem" }, large, cross);
  };

  return {
    files, plus, adds,
    /** What goes along with the message that is sent now. */
    all: (s: Session): string[] => (canTake(s) ? lying(s).map(({ id }) => id) : []),
    sync(s: Session): void {
      const takes = canTake(s);
      plus.hidden = !takes;
      if (!takes && !adds.hidden) turn(false);
      const its = takes ? lying(s) : [];
      const small = its.map((file) => thumbOf(s.id, file));
      const next = JSON.stringify([s.id, its, small.map(standing)]);
      if (next === drawn) return;
      // Another session's page: what was unfolded there says nothing here.
      if (!drawn.startsWith(`["${s.id}"`)) turn(false);
      drawn = next;
      files.hidden = !its.length;
      refocus(files, its.map((file, i) => tile(s, file, small[i])));
    },
  };
}
