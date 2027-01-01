// Whose small head a session has: its user's own mascot, or, switched on in Settings → Island, one for each project
// (src/core/heads.ts). Which one that is lies in the island's own storage, and goes as that is switched off.

import { drawOwlMini } from "../baykus/mini";
import { safely } from "../baykus/safely";
import { recast } from "../baykus/still";
import { headFor, projectOf, readHeads, withHead, type Heads } from "../core/heads";
import { MASCOT_KINDS, type MascotTheme } from "../core/mascot-theme";
import { State, type Session } from "../core/state";
import { t } from "../i18n/island";
import { h, rovingKeys } from "./dom";
import { mascotName } from "./labels";

const KEY = "nobi.heads";

function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

let heads: Heads = readHeads(stored());

function keep(next: Heads): void {
  heads = next;
  try {
    if (next.size) localStorage.setItem(KEY, JSON.stringify([...next]));
    else localStorage.removeItem(KEY);
  } catch {
    /* off or full: the same ones are chosen again */
  }
}

/** Switched off, nothing of it is kept, whether there is a session to draw or not. */
export function forgetHeads(): void {
  if (!State.settings.projectHeads && heads.size) keep(new Map());
}

export function headOf(s: Session): MascotTheme {
  const own = State.settings.mascotTheme;
  forgetHeads();
  if (!State.settings.projectHeads) return own;
  const project = projectOf(s);
  if (!project) return own;
  const its = heads.get(project);
  if (its) return its;
  const theme = headFor(project, own, heads);
  keep(withHead(heads, project, theme));
  return theme;
}

/** As large as one of them is in the picker (px). */
const SIZE = 30;

function face(theme: MascotTheme): HTMLCanvasElement {
  const canvas = h("canvas", { "aria-hidden": "true" });
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const paint = () => {
    canvas.width = canvas.height = Math.round(SIZE * dpr);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      safely(canvas, () => {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawOwlMini(ctx, SIZE / 2, SIZE / 2, SIZE, "idle", null, 0, theme);
      });
    }
  };
  canvas.addEventListener("contextrestored", paint);
  recast(canvas, paint);
  return canvas;
}

export interface HeadPicker {
  el: HTMLElement;
  /** Opens it for this session's project, or folds it away again. */
  toggle(s: Session): void;
  shut(): void;
  readonly open: boolean;
}

/** All of them, to choose one for the project; one press, and it folds away again. */
export function headPicker(changed: () => void): HeadPicker {
  const el = h("div", { class: "heads", role: "radiogroup", "aria-label": t("sd.head"), hidden: true });
  let of: Session | null = null;
  const choose = (theme: string | undefined) => {
    if (!of || !theme) return;
    keep(withHead(heads, projectOf(of), theme as MascotTheme));
    for (const one of el.children) mark(one as HTMLElement, theme);
    changed();
  };
  const mark = (one: HTMLElement, theme: string) => {
    const on = one.dataset.theme === theme;
    one.classList.toggle("on", on);
    one.setAttribute("aria-checked", String(on));
    one.tabIndex = on ? 0 : -1;
  };
  rovingKeys(el, '[role="radio"]', (one) => choose(one.dataset.theme));
  const shut = () => {
    el.hidden = true;
    el.replaceChildren();
    of = null;
  };
  return {
    el,
    get open() {
      return !el.hidden;
    },
    shut,
    toggle(s) {
      if (!el.hidden) return shut();
      of = s;
      el.setAttribute("aria-label", t("sd.head"));
      const now = headOf(s);
      el.replaceChildren(...MASCOT_KINDS.flatMap(([, kind]) => kind).map((theme) => {
        const one = h("button", { type: "button", class: "head", role: "radio", title: mascotName(theme), "aria-label": mascotName(theme), "data-theme": theme }, face(theme));
        one.addEventListener("click", () => {
          choose(theme);
          shut();
          changed();
        });
        mark(one, now);
        return one;
      }));
      el.hidden = false;
    },
  };
}
