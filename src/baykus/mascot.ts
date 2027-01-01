// Mascot heads for small places: session rows, the pill, pictures. They are the
// engine's own characters (owl.ts, cast.ts), seen closer, so a mascot looks the
// same wherever it shows up. One engine per mascot and mood is kept in that
// pose and shared by every row that shows it.

import type { MascotTheme } from "../core/mascot-theme";
import { prefersReducedMotion } from "../core/motion";
import { OwlEngine, type OwlMood } from "./owl";

interface Posed {
  engine: OwlEngine;
  /** The `time` it was last moved to. */
  at: number;
}

const posed = new Map<string, Posed>();

function inMood(theme: MascotTheme, mood: OwlMood): Posed {
  const key = `${theme}/${mood}`;
  let p = posed.get(key);
  if (!p) {
    const engine = new OwlEngine(7);
    engine.ambient = false;
    engine.setSkin(theme);
    engine.setMood(mood);
    // Let the springs settle into the pose before the first drawing.
    for (let i = 0; i < 90; i++) engine.update(1 / 40);
    posed.set(key, (p = { engine, at: 0 }));
  }
  return p;
}

/** Draws a mascot's head, `size` px across, centred on cx, cy. `time` is in seconds; 0 holds it still. */
export function drawMascot(
  ctx: CanvasRenderingContext2D, theme: MascotTheme, cx: number, cy: number, size: number, mood: OwlMood, time: number,
): void {
  const p = inMood(theme, mood);
  // Many rows, one step a frame.
  if (time > p.at) p.engine.update(Math.min(time - p.at, 0.05));
  p.at = time;
  const alert = mood === "approval" || mood === "danger" || mood === "question";
  const bounce = alert && time > 0 && !prefersReducedMotion() ? Math.sin(time * 6) * size * 0.035 : 0;
  p.engine.drawBust(ctx, cx, cy + bounce, size);
  if (p.engine.awaits) early++;
}

let early = 0;
/** How many heads have been drawn so far that were not cast to the end yet (still.ts). */
export const drawnEarly = (): number => early;
