// Day or night: which of the two looks every window of Nobi wears
// (`src/tones.css` holds the colours). It follows the system unless the user
// wants otherwise: by the clock, or always one of the two.

import { inTheRound } from "../clay/index";
import { standOn } from "../baykus/ground";
import type { MascotTheme } from "../core/mascot-theme";
import { applyMascotPalette } from "../core/mascot-theme";

export type Tone = "day" | "night";

/** The choices in Settings, as `settings.rs` keeps them (TONES). */
export const TONES = ["system", "clock", "day", "night"] as const;
export type ToneChoice = (typeof TONES)[number];

/** By the clock, day begins and ends at these hours. */
const DAY = [7, 19] as const;

/** The tone a choice means at a moment, on a system that is light or not. */
export function toneAt(choice: ToneChoice, now: Date, systemIsLight: boolean): Tone {
  switch (choice) {
    case "day":
    case "night":
      return choice;
    case "clock":
      return now.getHours() >= DAY[0] && now.getHours() < DAY[1] ? "day" : "night";
    default:
      return systemIsLight ? "day" : "night";
  }
}

/** The tone a window's title bar is told of: what the user has set against the system's, null where that decides. */
export const ownTone = (choice: ToneChoice, now: Date): Tone | null =>
  choice === "system" ? null : toneAt(choice, now, false);

/** Milliseconds until the clock changes the tone. */
export function untilTurn(now: Date): number {
  const next = new Date(now);
  const hour = now.getHours();
  next.setHours(hour < DAY[0] ? DAY[0] : hour < DAY[1] ? DAY[1] : DAY[0] + 24, 0, 0, 0);
  return Math.max(1000, next.getTime() - now.getTime());
}

let choice: ToneChoice = "system";
let theme: MascotTheme = "owl";
let current: Tone | null = null;
let timer: number | null = null;
let system: MediaQueryList | null = null;
/** Windows' contrast themes: they have a ground of their own, light or dark. */
let contrast: MediaQueryList | null = null;
const listeners = new Set<(tone: Tone) => void>();
/** What `onOwnTone` was told last. */
let own: Tone | null = null;
let tellOwn: ((own: Tone | null) => void) | null = null;

/** The tone on screen. */
export function tone(): Tone {
  return current ?? "night";
}

/** Called whenever the tone changes, for what is drawn on a canvas. */
export function onTone(fn: (tone: Tone) => void): void {
  listeners.add(fn);
}

/** Called whenever `ownTone` changes: the title bar is the system's, and has that one's tone by itself. */
export function onOwnTone(fn: (own: Tone | null) => void): void {
  tellOwn = fn;
}

/** Dresses the page: in the tone the user chose, and the mascot's own colours. */
export function dress(next: { tone: ToneChoice; mascotTheme: MascotTheme; mascotShape?: "round" | "flat" }): void {
  inTheRound(next.mascotShape !== "flat");
  choice = TONES.includes(next.tone) ? next.tone : "system";
  theme = next.mascotTheme;
  if (!system) {
    system = window.matchMedia("(prefers-color-scheme: light)");
    contrast = window.matchMedia("(forced-colors: active)");
    for (const query of [system, contrast]) {
      // Safari before 14 has only the older name for this.
      if (query.addEventListener) query.addEventListener("change", put);
      else query.addListener(put);
    }
    // A computer that slept through the turn, or a timer that was held back.
    document.addEventListener("visibilitychange", put);
  }
  put();
}

function put(): void {
  const now = new Date();
  const by = contrast?.matches ? "system" : choice;
  const next = toneAt(by, now, system?.matches ?? false);
  if (timer != null) window.clearTimeout(timer);
  timer = choice === "clock" ? window.setTimeout(put, Math.min(untilTurn(now), 3_600_000)) : null;
  document.documentElement.dataset.tone = next;
  applyMascotPalette(theme, next);
  standOn(next === "day" ? "light" : "dark");
  const mine = ownTone(by, now);
  if (mine !== own) tellOwn?.((own = mine));
  if (next === current) return;
  current = next;
  for (const fn of listeners) fn(next);
}
