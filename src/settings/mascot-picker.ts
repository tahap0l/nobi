// The mascots to choose from: a radio group of still portraits, on the General
// tab and on the wizard's first step.

import { OwlEngine } from "../baykus/owl";
import { safely } from "../baykus/safely";
import { MASCOT_THEMES, type MascotTheme } from "../core/mascot-theme";
import { Sound } from "../core/sound";
import { mascotName } from "../ui/labels";
import { h, rovingKeys } from "../ui/dom";
import { settings, update } from "./store";
import { dress } from "../ui/tone";

/** Drawn once per theme and pixel ratio by the real engine; each tile gets a copy. */
const drawn = new Map<string, HTMLCanvasElement>();
const PORTRAIT = 52;

function draw(theme: MascotTheme, dpr: number): HTMLCanvasElement {
  const key = `${theme}@${dpr}`;
  const known = drawn.get(key);
  if (known) return known;
  const canvas = h("canvas", { width: Math.round(PORTRAIT * dpr), height: Math.round(PORTRAIT * dpr) });
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const engine = new OwlEngine(7);
    engine.setSkin(theme);
    // Let the springs settle into the resting pose before the one drawing.
    for (let i = 0; i < 90; i++) engine.update(1 / 60);
    const size = 44;
    safely(canvas, () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate((PORTRAIT - size) / 2, PORTRAIT - size - 1);
      engine.draw(ctx, size, size);
    });
  }
  drawn.set(key, canvas);
  return canvas;
}

function portrait(theme: MascotTheme): HTMLCanvasElement {
  const from = draw(theme, Math.min(2, window.devicePixelRatio || 1));
  const canvas = h("canvas", { width: from.width, height: from.height, "aria-hidden": "true" });
  canvas.getContext("2d")?.drawImage(from, 0, 0);
  return canvas;
}

/** The mascot that was chosen says hello, where mascots have a voice. */
function greet(theme: MascotTheme) {
  const s = settings();
  if (!s.soundEnabled || !s.mascotVoice || s.soundVolume <= 0) return;
  Sound.setVolume(s.soundVolume);
  Sound.setVoice(theme);
  Sound.preview("poke");
}

export interface MascotPickerOptions {
  /** Prefix of the tiles' focus keys, one per place the picker is shown in. */
  fk: string;
  label: string;
  /** The pointer is on a theme (the chosen one once it leaves), or it was chosen. */
  onPreview(theme: MascotTheme): void;
  /** Another theme was chosen: it is saved and on already. */
  onChoose(theme: MascotTheme): void;
}

export function mascotPicker(opts: MascotPickerOptions): HTMLElement {
  const now = settings().mascotTheme;
  const picker = h("div", { class: "mascot-gallery", role: "radiogroup", "aria-label": opts.label });
  const choices: HTMLButtonElement[] = [];
  const choose = (theme: MascotTheme) => {
    const changed = settings().mascotTheme !== theme;
    if (changed) {
      update((x) => (x.mascotTheme = theme));
      dress(settings());
    }
    for (const c of choices) {
      const on = c.dataset.theme === theme;
      c.setAttribute("aria-checked", String(on));
      c.classList.toggle("on", on);
      c.tabIndex = on ? 0 : -1;
    }
    opts.onPreview(theme);
    if (changed) opts.onChoose(theme);
    greet(theme);
  };
  for (const theme of Object.keys(MASCOT_THEMES) as MascotTheme[]) {
    const on = theme === now;
    const b = h(
      "button",
      {
        type: "button",
        class: `mascot-choice${on ? " on" : ""}`,
        role: "radio",
        "aria-checked": String(on),
        "aria-label": mascotName(theme),
        title: mascotName(theme),
        tabindex: on ? "0" : "-1",
        "data-theme": theme,
        "data-fk": `${opts.fk}-${theme}`,
      },
      portrait(theme),
    );
    b.addEventListener("click", () => choose(theme));
    // Pointing at a theme shows it moving.
    b.addEventListener("pointerenter", () => opts.onPreview(theme));
    b.addEventListener("pointerleave", () => opts.onPreview(settings().mascotTheme));
    b.addEventListener("focus", () => opts.onPreview(theme));
    choices.push(b);
    picker.append(b);
  }
  // One Tab stop; the arrow keys walk the themes, like any radio group.
  rovingKeys(picker, ".mascot-choice", (b) => choose(b.dataset.theme as MascotTheme));
  return picker;
}
