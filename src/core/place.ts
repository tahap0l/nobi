// The island's places that have a name, and where on a display it is: for the picker in Settings. Where it goes Rust
// works out (src-tauri/src/place.rs).

import type { IslandSpot, Settings } from "./settings-model";

/** `NAMED` in place.rs: three above, the two sides, three below. */
export const ISLAND_PLACES = ["top-left", "top-center", "top-right", "left", "right", "bottom-left", "bottom-center", "bottom-right"] as const;
export type IslandPlace = (typeof ISLAND_PLACES)[number];

/** Which of them the island has now; null: the user has left it somewhere else. */
export function placeOf(s: Pick<Settings, "position" | "edge" | "islandSpot">): IslandPlace | null {
  const spot = s.islandSpot;
  if (!spot) return `${s.edge}-${s.position}`;
  if (spot.x[1] !== 0 || spot.y[1] !== 0) return null;
  const { cling } = spot;
  if (cling === "left" || cling === "right") return spot.y[0] === "center" ? cling : null;
  if (!cling) return null;
  const across = spot.x[0] === "start" ? "left" : spot.x[0] === "end" ? "right" : "center";
  return `${cling}-${across}`;
}

/** How far across a display of this size the pill's middle is, and how far down, from 0 to 1. */
export function shareOf(spot: IslandSpot, { width, height }: { width: number; height: number }): [number, number] {
  /** Half a pill. */
  const HALF = 17;
  const along = ([from, by]: IslandSpot["x"], length: number, half: number) =>
    from === "start" ? (by + half) / length : from === "center" ? 0.5 + by / length : 1 - (by + half) / length;
  const share = (v: number) => Math.max(0, Math.min(1, v));
  return [share(along(spot.x, width, 0)), share(along(spot.y, height, HALF))];
}
