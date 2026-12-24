// What is worked out of what a player says of itself: for the music card, the row, the pill and the bubble.

import type { IslandMedia, MediaAction } from "./bridge";

/** Nobi's own window to watch in, among the players (src-tauri/src/cinema.rs). */
export const CINEMA = "nobi:cinema";

/** The same song by the same player. */
export const songOf = (m: IslandMedia) => `${m.source}\n${m.artist}\n${m.title}`;

/** How it will stand once it has done what it is told: shown at once, until it says so itself. */
export function told(m: IslandMedia, action: MediaAction, value?: number): IslandMedia {
  switch (action) {
    case "play":
    case "pause": return { ...m, playing: action === "play" };
    case "seek": return { ...m, positionMs: value ?? m.positionMs };
    case "shuffle-on":
    case "shuffle-off": return { ...m, shuffle: action === "shuffle-on" };
    case "repeat-off": return { ...m, repeat: "off" };
    case "repeat-one": return { ...m, repeat: "one" };
    case "repeat-all": return { ...m, repeat: "all" };
    case "rate": return { ...m, rate: value };
    default: return m;
  }
}

/** Where a song is `now`, if it was at `at` when the player was last heard. */
export function placeNow(m: IslandMedia, heardAt: number, now: number): number {
  const at = (m.positionMs ?? 0) + (m.playing ? (now - heardAt) * (m.rate ?? 1) : 0);
  return Math.max(0, Math.min(m.durationMs ?? at, at));
}

/** A jump the user has asked for: of which song, to where, and when. */
export interface Jump { song: string; to: number; at: number }
/** So long some players still tell the place they have left… */
const JUMP_MS = 2_000;
/** …and so far off it is that one. */
const FAR_MS = 2_000;

/** `m` at the place it was sent to, while the player still tells the old one. */
export function landed(m: IslandMedia, jump: Jump | null, now: number): IslandMedia {
  if (!jump || m.positionMs == null || now - jump.at > JUMP_MS || songOf(m) !== jump.song) return m;
  const to = placeNow({ ...m, positionMs: jump.to }, jump.at, now);
  return Math.abs(m.positionMs - to) > FAR_MS ? { ...m, positionMs: to } : m;
}

/** The speeds the button goes through. */
const RATES = [1, 1.25, 1.5, 2];
export const nextRate = (rate = 1) => RATES.find((r) => r > rate + 0.01) ?? RATES[0];

const REPEATS = ["off", "all", "one"] as const;
export const nextRepeat = (repeat: IslandMedia["repeat"]) => REPEATS[(REPEATS.indexOf(repeat ?? "off") + 1) % REPEATS.length];

const LONG_MS = 10 * 60_000;
/** One listens to it by the sentence: a film, a lecture, a podcast. Ten seconds back are worth more there than shuffling. */
export function spoken(m: IslandMedia): boolean {
  if (!m.canSeek || !m.durationMs) return false;
  return !!m.video || m.durationMs >= LONG_MS || (m.shuffle === undefined && m.repeat === undefined);
}

/** What a kept song begins with, among the notes of a day. */
const MARK = "♪ ";
const NOTE_MOST = 200;
export const isSong = (text: string) => text.startsWith(MARK);
/** A song as a note of the day. */
export function songNote(m: IslandMedia): string {
  return `${MARK}${[m.title, m.artist].map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean).join(" — ")}`.slice(0, NOTE_MOST).trimEnd();
}

/** How long until the music stops by itself, in ms; null when it doesn't, or after this song. */
export function stopsIn(m: IslandMedia | null, now: number): number | null {
  return m?.stops?.at ? Math.max(0, m.stops.at - now) : null;
}
