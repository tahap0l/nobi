// A picture of a mascot that doesn't move: a tile in Settings, a portrait.

import { onCast } from "../clay/figure";
import { drawnEarly } from "./mascot";
import type { OwlEngine } from "./owl";

/** Canvases with small heads on them that are not as they will be: some of their mascots have yet to be cast. */
const early = new Map<HTMLCanvasElement, () => void>();
let stop: (() => void) | null = null;

/** Paints a canvas of small heads (`drawMascot`), and again as their mascots are cast, until they all are. */
export function recast(canvas: HTMLCanvasElement, paint: () => void): void {
  const was = drawnEarly();
  paint();
  if (drawnEarly() === was) return void early.delete(canvas);
  early.set(canvas, paint);
  stop ??= onCast(() => {
    for (const [one, again] of [...early]) recast(one, again);
    if (early.size) return;
    stop?.();
    stop = null;
  });
}

/**
 * Draws it now, and once more when what it waited for is there: a small mascot is flat until it has been cast.
 * `paint` draws the engine from a clean sheet.
 */
export function still(engine: OwlEngine, paint: () => void): void {
  paint();
  if (!engine.awaits) return;
  const stop = onCast((of) => {
    if (of !== engine.awaits) return;
    paint();
    if (!engine.awaits) stop();
  });
}
