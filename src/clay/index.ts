// The one studio a page has, and whether the mascots are in the round there at all.

import type { MascotTheme } from "../core/mascot-theme";
import type { Delivery, Order } from "./caster";
import { adopt, castElsewhere, casts, soon, type Figure } from "./figure";
import { FIGURES } from "./figures/index";
import { Studio } from "./studio";

let studio: Studio | null | undefined;
let wanted = true;

/** Flat, as they were drawn before: where the computer can't, and for whoever wants them so. */
export function inTheRound(on: boolean): void {
  wanted = on;
}

function opened(): Studio | null {
  if (studio === undefined) studio = typeof document === "undefined" ? null : Studio.open();
  return studio;
}

/**
 * Forgets the studio, so that the next picture opens one anew: for a page that draws pictures to keep and has told
 * the computer what to say of its graphics card since the first one was opened (src/baykus/app-icon.ts).
 */
export function relight(): void {
  studio = undefined;
}

/** The studio, if this page has one and it is lit. */
export function lit(): Studio | null {
  if (!wanted) return null;
  const it = opened();
  return it && !it.lost ? it : null;
}

/** Whether there is anything to choose. */
export const canBeRound = (): boolean => opened() !== null;

// ── Casting beside the page ──────────────────────────────────────────────────

/** Nothing to cast for so long (ms), and its worker goes home. */
const IDLE_MS = 20_000;
let caster: Worker | null = null;
let goes: ReturnType<typeof setTimeout> | undefined;
const asked = new Map<string, [theme: MascotTheme, coarse: number]>();

function hire(): Worker {
  const it = new Worker(new URL("./caster.ts", import.meta.url), { type: "module" });
  it.onmessage = ({ data: [theme, coarse, parcel] }: MessageEvent<Delivery>) => {
    asked.delete(`${theme} ${coarse}`);
    adopt(FIGURES[theme]!, coarse, parcel);
    clearTimeout(goes);
    if (!asked.size) goes = setTimeout(() => { it.terminate(); caster = null; }, IDLE_MS);
  };
  // A page that may have no worker casts them itself, a part now and a part then.
  it.onerror = () => {
    it.terminate();
    castElsewhere(null);
    for (const [theme, coarse] of asked.values()) soon(FIGURES[theme]!, coarse);
    asked.clear();
  };
  return it;
}

if (typeof Worker !== "undefined" && typeof document !== "undefined") {
  const names = new Map((Object.entries(FIGURES) as [MascotTheme, Figure | null][]).flatMap(([theme, figure]) => (figure ? [[figure, theme] as const] : [])));
  castElsewhere((figure, coarse) => {
    const theme = names.get(figure);
    if (!theme) return false;
    const key = `${theme} ${coarse}`;
    if (asked.has(key)) return true;
    try {
      caster ??= hire();
    } catch {
      castElsewhere(null);
      return false;
    }
    clearTimeout(goes);
    asked.set(key, [theme, coarse]);
    caster.postMessage([theme, coarse] satisfies Order);
    return true;
  });
}

/** Resolves once everybody and everything that was asked for has been cast: for whoever takes a picture (scripts/screenshots.mjs). */
export async function settled(): Promise<void> {
  for (let calm = 0; calm < 4; calm = asked.size || casts() ? 0 : calm + 1) await new Promise((done) => setTimeout(done, 120));
}

export const figureOf = (theme: MascotTheme): Figure | null => FIGURES[theme] ?? null;
