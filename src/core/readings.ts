// What the cards, the row under the sessions and the pill show of the world: read
// once for all of them, and only while one of them asks, because it is on screen.

import { getPlatform } from "../i18n/core";
import { Bridge, onEvent, type IslandMedia, type IslandWeather, type MediaAction } from "./bridge";
import { weatherAt, type IslandForecast } from "./forecast";
import { OWN_PLACE, type WeatherPlace } from "./island-widgets";
import { CINEMA, landed, placeNow, songOf, told, type Jump } from "./player";
import { State } from "./state";

type Wait = number | (() => number);
const ms = (wait: Wait) => (typeof wait === "number" ? wait : wait());

/** A value that is asked for again and again, one question at a time. */
export class Reading<T> {
  value: T | null = null;
  /** The last answer was none. */
  failed = false;
  private due = 0;
  private asked = 0;
  private open = false;
  /** The answer under way may be older than what is known to have changed. */
  private late = false;
  private readonly ask: () => Promise<T | null>;
  private readonly every: Wait;
  private readonly retry: Wait;
  private readonly heard: () => void;

  /** `every` and `retry`: ms until the next question, after an answer and after none. */
  constructor(ask: () => Promise<T | null>, every: Wait, retry: Wait, heard: () => void) {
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
      const late = this.late;
      this.late = false;
      if (asked === this.asked) this.settle(value);
      if (!late) return;
      this.due = 0;
      this.want();
    };
    this.ask().then((value) => over(value ?? null), () => over(null));
  }

  private settle(value: T | null): void {
    this.value = value;
    this.failed = value == null;
    this.due = Date.now() + ms(this.failed ? this.retry : this.every);
    this.heard();
  }

  /** The next `want` asks, whatever was known; one under way is followed by another. */
  soon(): void {
    this.due = 0;
    this.late = this.open;
  }

  /** It is known without asking: an answer still on its way no longer counts. */
  take(value: T | null): void {
    this.asked++;
    this.settle(value);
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
};

// ── Music ────────────────────────────────────────────────────────────────────

/** Where nobody tells of changes (macOS), the player is asked this often. */
const POLL_MS = 4_500;
/** No player tells where its song is, or that its bar was dragged: the open card asks for that. */
const PLACE_MS = 5_000;
/** For the rest it is enough to be told; this is in case one word of it got lost. */
const CALM_MS = 60_000;
/** A new song's cover can come this long after its name. */
const COVER_MS = 1_200;

/** The card itself is open: only it shows a cover, and where the song is. */
let open = false;
let cover: { of: string; art: string } | null = null;
/** The song whose cover was asked for, and the one it was asked for twice. */
let coverOf: string | null = null;
let coverAgain = "";
let readAt = 0;
/** What is playing, and since when we have heard it. */
let song = { of: "", since: 0 };
let jump: Jump | null = null;
/** Something is being watched in Nobi's own window: that is shown also where the card is off. */
let watching = false;
/** Who may be asked: everybody, only that window, or nobody. */
let asks: "all" | "own" | "" | undefined;
/** Counts what the player was told: only what came of the last is shown. */
let sent = 0;
let listens = false;

const watched = () => player.value?.watched ?? getPlatform() !== "macos";
const wait = () => (!watched() ? POLL_MS : open && player.value?.playing && player.value.durationMs ? PLACE_MS : CALM_MS);
const lacksCover = () => open && !!player.value && !player.value.denied && coverOf !== songOf(player.value);

const player: Reading<IslandMedia> = new Reading<IslandMedia>(
  async () => {
    const art = open && (!player.value || lacksCover());
    const m = await Bridge.islandMedia(art);
    if (m && art) coverOf = songOf(m);
    if (coverOf && coverOf !== coverAgain) {
      coverAgain = coverOf;
      setTimeout(() => {
        if (!open || !player.value || songOf(player.value) !== coverAgain) return;
        coverOf = null;
        player.soon();
        player.want();
      }, COVER_MS);
    }
    return m;
  },
  wait,
  wait,
  () => {
    readAt = Date.now();
    if (player.value) {
      const m = landed(player.value, jump, readAt);
      if (m.artwork) cover = { of: songOf(m), art: m.artwork };
      player.value = cover?.of === songOf(m) ? { ...m, artwork: cover.art } : m;
    }
    const track = Music.track();
    const now = track?.playing ? songOf(track) : "";
    if (now !== song.of) song = { of: now, since: readAt };
    State.media = { playing: !!now, since: song.since, until: watched() ? Infinity : readAt + 2 * POLL_MS };
    if (lacksCover()) player.soon();
    State.notify();
    player.want();
  },
);

export const Music = {
  /** From now on this page hears of what is new. */
  load() {
    if (listens) return;
    listens = true;
    void onEvent<boolean>("media-changed", Music.changed);
    Music.want(false);
    // A page that was loaded anew doesn't know what is being watched.
    void Bridge.islandMedia().then((m) => { if (m?.source === CINEMA) Music.changed(true); });
  },
  /** Something about the players is new; `is`: something is being watched in Nobi's own window. */
  changed(is: boolean) {
    watching = is;
    coverOf = null;
    player.soon();
    Music.want(open && State.mode === "expanded");
    State.notify();
  },
  /** Something is being watched in Nobi's own window. */
  get watching() {
    return watching;
  },
  /** What a player says, as it came: refused by macOS, it is `denied`. */
  now(): IslandMedia | null {
    const may = State.settings.islandMedia ? "all" : watching ? "own" : "";
    if (asks !== may) {
      asks = may;
      player.forget();
      song = { of: "", since: 0 };
      State.media = { playing: false, since: 0, until: 0 };
    }
    return may ? player.value : null;
  },
  track(): IslandMedia | null {
    const m = Music.now();
    return m && !m.denied ? m : null;
  },
  /** Where the track is now: it moves on between two readings. */
  position: (m: IslandMedia, now = Date.now()) => placeNow(m, readAt, now),
  /** Nobody tells of changes: whoever shows it has to look again by himself. */
  get polls() {
    return asks === "all" && !watched();
  },
  /** What is known may be old: the next look asks. */
  again() {
    player.soon();
  },
  want(card: boolean) {
    Music.now();
    if (!asks) return;
    if (card && !open) player.soon();
    open = card;
    player.want();
  },
  /** Tells the player, and shows it done at once. False when it hasn't done it. */
  async send(action: MediaAction, value?: number, source?: string): Promise<boolean> {
    const track = Music.track();
    if (!track) return true;
    const mine = ++sent;
    const at = Date.now();
    if (action === "seek" && value != null) jump = { song: songOf(track), to: value, at };
    player.take(told({ ...track, positionMs: track.positionMs == null ? null : Music.position(track, at) }, action, value));
    const came = await Bridge.islandMediaControl(source ?? track.source, action, value);
    if (mine === sent) player.take(came ? came.now : track);
    return came?.ok ?? false;
  },
  /** Its program so many percent louder, or quieter; how loud it is then. Null: there is nothing to turn. */
  async louder(by: number): Promise<number | null> {
    const track = Music.track();
    return track ? (await Bridge.islandMediaControl(track.source, "louder", by))?.level ?? null : null;
  },
  /** Pauses what plays, and plays what pauses. */
  toggle: () => Music.send(Music.track()?.playing ? "pause" : "play"),
  /** Somebody has just heard how things stand. */
  take(m: IslandMedia): void {
    player.take(m);
  },
};
