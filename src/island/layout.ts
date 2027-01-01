// Island geometry, in logical pixels. The window is a fixed PANEL_W × PANEL_H
// transparent panel, always wholly on the screen; the island is drawn inside it, where its
// place wants it (`Seat`: src-tauri/src/place.rs works that out). Everything outside the island
// shape is click-through (decided in Rust from the rect we push).

import type { Cling, Seat } from "../core/bridge";
import type { IslandMode, IslandView } from "../core/state";

/** Must match PANEL_W / PANEL_H in src-tauri/src/place.rs. */
export const PANEL_W = 760;
export const PANEL_H = 520;
/** The tallest island there is. What the window has beyond it is a floating pill's air for its shadow. */
export const CARD_H = 492;

/** Width the island retracts to before it slides into the top edge. */
export const HIDDEN_W = 184;
/** The pill is as wide as what it says takes, within these (src/ui/pill.ts). */
export const PILL_MIN = 192;
export const PILL_MAX = 444;
/** The small form: the mascot's head, and a number or a lamp. */
export const PILL_SMALL = 64;
export const COMPACT_H = 34;
/** What each line more adds to it, where a message of Nobi's own doesn't fit on one (#compact in style.css). */
export const PILL_LINE = 16;
export const EXPANDED_W = 680;

export const COMPACT_CORNER = 16;
export const EXPANDED_CORNER = 30;

export const HEADER_H = 44;
/** Where what a view shows begins, right of the mascot, and its middle (.view's padding in style.css). */
export const VIEW_LEFT = 168;
export const VIEW_MIDDLE = 411;
/** The gap under a view that is as tall as what it holds, besides its own padding. */
export const VIEW_GAP = 6;
export const GREETING_H = 150;
/** Room above/below the owl's body inside its canvas for particles. */
export const OWL_OVERHANG = 44;
/** An open island needs so much room beyond it for its wide shadow (style.css): the window's edge would cut it off. */
const SHADOW = 66;
/** Same margin as the Rust hit test. */
export const HIT_MARGIN = 14;

export function islandSize(mode: IslandMode, view: IslandView, viewHeight: number, pill = PILL_MIN, lines = 1, cling: Cling = "top"): { w: number; h: number } {
  switch (mode) {
    case "hidden":
      // Into the edge it hangs from: up or down, or to its side. A free one closes in on its middle.
      return cling === "left" || cling === "right" ? { w: 0, h: COMPACT_H } : { w: cling ? HIDDEN_W : COMPACT_H, h: 0 };
    case "compact":
      return { w: pill, h: COMPACT_H + (lines - 1) * PILL_LINE };
    case "expanded":
      return { w: EXPANDED_W, h: view === "greeting" ? GREETING_H : Math.min(CARD_H, viewHeight) };
  }
}

/** The places by their old names: what they are in the browser preview, and until Rust has said more. */
export function seatOf(position: string, edge: string, height = PANEL_H): Seat {
  const x = position === "left" ? 0 : position === "right" ? PANEL_W : PANEL_W / 2;
  const below = edge === "bottom";
  return { x, y: below ? height - COMPACT_H : 0, cling: below ? "bottom" : "top", left: 0, top: 0, right: PANEL_W, bottom: height };
}

const within = (v: number, low: number, high: number) => (low > high ? (low + high) / 2 : Math.max(low, Math.min(high, v)));

/**
 * Where an island of this size is in the window. Its upper edge is where the pill's is, and moves up only
 * by what is missing below. Going, it goes into the edge it hangs from, or into its own middle.
 * (`Seat::holds` in place.rs; tests/fixtures/island-seats.json holds both to the same.)
 */
export function sitsAt(seat: Seat, w: number, h: number): { x: number; y: number } {
  const x = within(seat.x - w / 2, seat.left, seat.right - w);
  if (h >= COMPACT_H) return { x, y: within(seat.y, seat.top, seat.bottom - h) };
  const pill = pillTop(seat);
  return { x, y: seat.cling === "top" ? pill : seat.cling === "bottom" ? pill + COMPACT_H - h : pill + (COMPACT_H - h) / 2 };
}

const pillTop = (seat: Seat) => within(seat.y, seat.top, seat.bottom - COMPACT_H);

/** How far down in an island of this height the folded pill's line is: it stays where it was while the island grows. */
export function rowIn(seat: Seat, h: number, line = COMPACT_H): number {
  if (h <= line) return seat.cling === "top" ? 0 : seat.cling === "bottom" ? h - line : (h - line) / 2;
  return within(pillTop(seat) - sitsAt(seat, PILL_MIN, h).y, 0, h - line);
}

/** Whether the window ends too near for the shadow of an island this high. */
export function isTall(seat: Seat, h: number): boolean {
  const { y } = sitsAt(seat, EXPANDED_W, h);
  return seat.cling === "bottom" ? y < SHADOW : y + h > PANEL_H - SHADOW;
}

/** So far from the edge the island floats: `GAP` in place.rs. */
const REACH = 12;

/**
 * What joins the island to the edge it hangs from. There (`near` is 1) it is nothing but the two flares beside it.
 * In a hand, on its way there or off, it is a neck, thinner the further away the edge is, until it lets go like a
 * drop. `side`: how long the island is towards that edge, `r`: its corners, `flare`: how large its flares may be;
 * `fillet`: the same where the neck meets the island.
 */
export function reaches(near: number, side: number, r: number, flare: number): { gap: number; inset: number; flare: number; fillet: number; joined: number } {
  const t = Math.max(0, Math.min(1, (near - 0.3) / 0.45));
  const joined = t * t * (3 - 2 * t);
  const gap = joined > 0 ? REACH * (1 - near) : 0;
  const inset = (side / 2) * (1 - joined);
  // Where the neck is narrower than the island, its two arcs on either side share its length.
  const most = Math.min(r * 0.6, flare);
  const arc = Math.min(most, gap / 2 + Math.max(0, most - inset));
  return { gap, inset, flare: joined > 0 ? arc : 0, fillet: Math.min(gap / 2, inset), joined };
}

/** The corners, from the top left clockwise: round but where the island is `joined` to the edge it hangs from. */
export function corners(cling: Cling, joined: number, r: number): [number, number, number, number] {
  const at = r * (1 - joined);
  switch (cling) {
    case "top": return [at, at, r, r];
    case "bottom": return [r, r, at, at];
    case "left": return [at, r, r, at];
    case "right": return [r, at, at, r];
    default: return [r, r, r, r];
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
  // A big one is as big as a low island has room for: its ears would stand in
  // the heading.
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
      // It steps aside for a picture that has the whole width.
      if (view === "picture" || view === "made") return { cx: 88, cy: HEADER_H + 76, size: 108, visible: false };
      // Always at the top, whatever the island shows: the light comes from one place. In a low island it is in the
      // middle, with room for the word under it.
      return { cx: 88, cy: Math.min(HEADER_H + 76, HEADER_H + (islandH - HEADER_H) / 2 - 12), size: 108, visible: true };
  }
}
