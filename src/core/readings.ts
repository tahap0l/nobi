// What the cards, the row under the sessions and the pill show of the world: read
// once for all of them, and only while one of them asks, because it is on screen.

import { Bridge, type IslandMedia, type IslandWeather, type MediaAction } from "./bridge";
import { OWN_PLACE } from "./island-widgets";
import { State } from "./state";

/** A value that is asked for again and again, one question at a time. */
export class Reading<T> {
  value: T | null = null;
  /** The last answer was none. */
  failed = false;
  private due = 0;
  private asked = 0;
  private open = false;
  private readonly ask: () => Promise<T | null>;
  private readonly every: number;
  private readonly retry: number;
  private readonly heard: () => void;

  /** `every` and `retry`: ms until the next question, after an answer and after none. */
  constructor(ask: () => Promise<T | null>, every: number, retry: number, heard: () => void) {
    this.ask = ask;
    this.every = every;
    this.retry = retry;
    this.heard = heard;
  }

  /** Somebody looks at it: asks when the last answer is old. What hangs is never asked twice. */
  want(now = Date.now()): void {
    if (this.open || now < this.due) return;
    this.open = true;
    const asked = ++this.asked;
    const over = (value: T | null) => {
      this.open = false;
      if (asked !== this.asked) return;
      this.value = value;
      this.failed = value == null;
      this.due = Date.now() + (this.failed ? this.retry : this.every);
      this.heard();
    };
    this.ask().then((value) => over(value ?? null), () => over(null));
  }

  /** The next `want` asks, whatever was known. */
  soon(after = 0): void {
    this.due = after ? Date.now() + after : 0;
  }

  /** It was about something else: an answer still on its way no longer counts. */
  forget(): void {
    this.asked++;
    this.value = null;
    this.failed = false;
    this.due = 0;
  }
}

// ── Weather ──────────────────────────────────────────────────────────────────

let city = "";
/** `city`, and where that is when it is the user's own place. */
let place = "|";
const forecast = new Reading<IslandWeather>(() => Bridge.islandWeather(city), 600_000, 60_000, () => State.notify());

export const Weather = {
  /** The city that is chosen, "" for none. */
  get city() {
    const { islandWeatherCity: chosen, islandWeatherPlace: own } = State.settings;
    const next = `${chosen}|${chosen === OWN_PLACE ? `${own?.latitude},${own?.longitude}` : ""}`;
    if (place !== next) {
      place = next;
      city = chosen;
      forecast.forget();
    }
    return city;
  },
  now(): IslandWeather | null {
    return Weather.city ? forecast.value : null;
  },
  get failed() {
    return forecast.failed;
  },
  want() {
    if (Weather.city) forecast.want();
  },
};

// ── Music ────────────────────────────────────────────────────────────────────

/** Whether the next question asks for the cover too: only the open card shows it. */
let withCover = false;
let cover: { of: string; art: string } | null = null;
const trackOf = (m: IslandMedia) => `${m.source}\n${m.artist}\n${m.title}`;

const player = new Reading<IslandMedia>(
  async () => {
    const track = await Bridge.islandMedia(withCover);
    if (!track) return null;
    if (track.artwork) cover = { of: trackOf(track), art: track.artwork };
    return cover?.of === trackOf(track) ? { ...track, artwork: cover.art } : track;
  },
  4_500,
  4_500,
  () => {
    readAt = Date.now();
    const track = Music.track();
    const now = track?.playing ? trackOf(track) : "";
    if (now !== song.of) song = { of: now, since: readAt };
    State.media = { playing: !!now, since: song.since, at: readAt };
    State.notify();
  },
);
let readAt = 0;
/** What is playing, and since when we have heard it. */
let song = { of: "", since: 0 };
let on: boolean | undefined;
let sending = false;

export const Music = {
  /** What a player says, as it came: refused by macOS, it is `denied`. */
  now(): IslandMedia | null {
    if (on !== State.settings.islandMedia) {
      on = State.settings.islandMedia;
      player.forget();
    }
    return on ? player.value : null;
  },
  track(): IslandMedia | null {
    const m = Music.now();
    return m && !m.denied ? m : null;
  },
  /** Where the track is now: it moves on between two readings. */
  position(m: IslandMedia, now = Date.now()): number {
    const at = (m.positionMs ?? 0) + (m.playing ? now - readAt : 0);
    return Math.max(0, Math.min(m.durationMs ?? at, at));
  },
  want(card: boolean) {
    if (Music.now() === null && !State.settings.islandMedia) return;
    withCover = card;
    player.want();
  },
  get busy() {
    return sending;
  },
  /** False when the player didn't take it. */
  async send(action: MediaAction, positionMs?: number): Promise<boolean> {
    const track = Music.track();
    if (!track || sending) return true;
    sending = true;
    if (action === "seek" && positionMs != null) {
      track.positionMs = positionMs;
      readAt = Date.now();
    }
    try {
      const ok = Boolean(await Bridge.islandMediaControl(track.source, action, positionMs));
      // It takes a player a moment to say so itself.
      player.soon(ok ? 150 : 2_000);
      return ok;
    } finally {
      sending = false;
      State.notify();
    }
  },
};
