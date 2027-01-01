// A picture of a mascot that doesn't move: a tile in Settings, a portrait.

import { onCast } from "../clay/figure";
import type { OwlEngine } from "./owl";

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
