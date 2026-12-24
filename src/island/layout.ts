// Island geometry, in logical pixels. The window is a fixed PANEL_W × PANEL_H
// transparent panel glued to the top or the bottom edge of the screen; the
// island is drawn inside it, against that edge. Everything outside the island shape is
// click-through (decided in Rust from the rect we push).

import type { IslandMode, IslandView } from "../core/state";

/** Must match PANEL_W / PANEL_H in src-tauri/src/island.rs. */
export const PANEL_W = 760;
export const PANEL_H = 500;

/** Width the island retracts to before it slides into the top edge. */
export const HIDDEN_W = 184;
/** The pill is as wide as what it says takes, within these (src/ui/pill.ts). */
export const PILL_MIN = 192;
export const PILL_MAX = 444;
export const COMPACT_H = 34;
/** What each line more adds to it, where a message of Nobi's own doesn't fit on one (#compact in style.css). */
export const PILL_LINE = 16;
export const EXPANDED_W = 680;

export const COMPACT_CORNER = 16;
export const EXPANDED_CORNER = 30;

export const HEADER_H = 44;
/** The middle of what a view shows, right of the mascot (.view's padding in style.css). */
export const VIEW_MIDDLE = 411;
/** The gap under a view that is as tall as what it holds, besides its own padding. */
export const VIEW_GAP = 6;
export const GREETING_H = 150;
/** Room above/below the owl's body inside its canvas for particles. */
export const OWL_OVERHANG = 44;
/** An open island taller than this has too little room under it for its wide shadow (style.css): the window's edge would cut it off. */
export const TALL = PANEL_H - 66;
/** Same margin as the Rust hit test. */
export const HIT_MARGIN = 14;

export function islandSize(mode: IslandMode, view: IslandView, viewHeight: number, pill = PILL_MIN, lines = 1): { w: number; h: number } {
  switch (mode) {
    case "hidden":
      return { w: HIDDEN_W, h: 0 };
    case "compact":
      return { w: pill, h: COMPACT_H + (lines - 1) * PILL_LINE };
    case "expanded":
      return { w: EXPANDED_W, h: view === "greeting" ? GREETING_H : Math.min(PANEL_H - 8, viewHeight) };
  }
}

/**
 * How much of a list `room` holds: whole rows only, and when not all of them fit, room
 * is kept for the line that says how many more there are. At least one row shows.
 */
export function fitRows(heights: readonly number[], room: number, gap: number, more: number): { height: number; rows: number; more: boolean } {
  const until = (n: number) => heights.slice(0, n).reduce((sum, h) => sum + h, 0) + Math.max(0, n - 1) * gap;
  const all = until(heights.length);
  if (all <= room) return { height: all, rows: heights.length, more: false };
  let n = heights.length - 1;
  while (n > 1 && until(n) > room - more) n--;
  return { height: until(n) + more, rows: n, more: true };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * What Rust has to hear of the island's place, or null for nothing new: it lets the
 * mouse through everywhere else. At rest (`way` null) that is where it is `now`. While
 * it moves it is the room the whole `way` takes, told once, so that no click on it is
 * lost; an overshoot is within the margin round it that counts as on it. A message for
 * every step of the way cost more than some of the steps.
 */
export function toTell(told: Rect, now: Rect, way: Rect | null): Rect | null {
  if (!way) {
    const far = Math.max(Math.abs(told.x - now.x), Math.abs(told.y - now.y), Math.abs(told.w - now.w), Math.abs(told.h - now.h));
    return far > 0.5 ? now : null;
  }
  const by = HIT_MARGIN - 2;
  const within = now.x >= told.x - by && now.y >= told.y - by && now.x + now.w <= told.x + told.w + by && now.y + now.h <= told.y + told.h + by;
  return within ? null : way;
}

export interface OwlPlacement {
  cx: number;
  cy: number;
  size: number;
  visible: boolean;
}

/** The island mascot's size setting, as a factor (0.8–1.3). */
let mascotScale = 1;
export function setMascotScale(percent: number) {
  mascotScale = Math.max(0.8, Math.min(1.3, (percent || 100) / 100));
}

/** Where the owl sits, relative to the island's top-left corner. */
export function owlPlacement(mode: IslandMode, view: IslandView, islandH: number): OwlPlacement {
  const p = basePlacement(mode, view, islandH);
  if (mode !== "expanded") return p;
  // A big one is as big as a low island (a voice command's, say) has room for:
  // its ears would stand in the heading.
  const room = Math.max(p.size, 2 * (p.cy - HEADER_H - 3));
  return { ...p, size: Math.round(Math.min(p.size * mascotScale, room)) };
}

function basePlacement(mode: IslandMode, view: IslandView, islandH: number): OwlPlacement {
  switch (mode) {
    case "hidden":
      return { cx: 26, cy: 12, size: 8, visible: false };
    case "compact":
      return { cx: 24, cy: Math.max(COMPACT_H, islandH) / 2 + 1, size: 24, visible: true };
    case "expanded":
      if (view === "greeting") return { cx: EXPANDED_W / 2, cy: 80, size: 60, visible: false };
      if (view === "approval" || view === "session" || view === "assistant") {
        return { cx: 88, cy: HEADER_H + 76, size: 108, visible: true };
      }
      return { cx: 88, cy: HEADER_H + (islandH - HEADER_H) / 2 - 12, size: 108, visible: true };
  }
}
