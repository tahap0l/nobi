// What the cards, the row under the sessions and the pill show of the world: read
// once for all of them, and only while one of them asks, because it is on screen.

import { Bridge, type IslandMedia, type IslandWeather, type MediaAction } from "./bridge";
import type { IslandAir } from "./air";
import { weatherAt, type IslandForecast } from "./forecast";
import { OWN_PLACE, type WeatherPlace } from "./island-widgets";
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

/** Numbers as old as this came for want of a network: it is tried again every minute. */
const OLD_MS = 45 * 60_000;

/** The forecast of one place, cut to the minute it is. */
class PlaceWeather extends Reading<IslandForecast> {
  private again = 0;
  private cut: { of: IslandForecast; minute: number; says: IslandWeather | null } | null = null;

  constructor(id: () => string) {
    super(() => Bridge.islandWeather(id()), 600_000, 60_000, () => State.notify());
  }

  now(now = Date.now()): IslandWeather | null {
    const of = this.value;
    if (!of) return null;
    const minute = Math.floor(now / 60_000);
    if (this.cut?.of !== of || this.cut.minute !== minute) this.cut = { of, minute, says: weatherAt(of, now) };
    return this.cut.says;
  }

  override want(now = Date.now()): void {
    if (this.value && now - this.value.asOf > OLD_MS && now >= this.again) {
      this.again = now + 60_000;
      this.soon();
    }
    super.want(now);
  }
}

let city = "";
/** `city`, and where that is when it is the user's own place. */
let place = "|";
const forecast = new PlaceWeather(() => city);

/** Another place on the card, by where it is: the name Rust knows it by. */
export const placeId = (p: WeatherPlace) => `${p.latitude},${p.longitude}`;
const beside = new Map<string, PlaceWeather>();
const airs = new Map<string, Reading<IslandAir>>();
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
    return Weather.city ? forecast.now() : null;
  },
  get failed() {
    return forecast.failed || (!!forecast.value && !forecast.now());
  },
  want() {
    if (Weather.city) forecast.want();
  },
  /** Another place's, for as long as the large card shows it. */
  beside(p: WeatherPlace): PlaceWeather {
    const id = placeId(p);
    let there = beside.get(id);
    if (!there) beside.set(id, (there = new PlaceWeather(() => id)));
    return there;
  },
  /** The air at a place, by its id (`city`, `placeId`). */
  air(id: string): Reading<IslandAir> {
    const key = id === Weather.city ? place : id;
    let there = airs.get(key);
    if (!there) airs.set(key, (there = new Reading(() => Bridge.weatherAir(id), 3_600_000, 60_000, () => State.notify())));
    return there;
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
