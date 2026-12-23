// Sounds to concentrate by: rain, wind, the sea, a low murmur. Like every sound of Nobi's they are made here
// and not shipped: half a minute of noise, shaped, whose end runs into its beginning, played round and round.
//
// Which one is chosen on the focus card. It plays with the timer and fades with it; while a request sounds
// it is quieter, and while Nobi listens it is gone. An <audio loop> would be simpler, but WebKitGTK is silent
// for a moment at every round of one, and tells the system that a player is there.

export const MURMURS = ["rain", "wind", "sea", "hum"] as const;
export type MurmurName = (typeof MURMURS)[number];

/** Finer than it needs to be; twice as fine costs WebKitGTK twice as much. */
export const RATE = 32_000;
export const SECONDS = 24;
/** Its end and its beginning lie over each other for so long, in seconds. */
const SEAM = 0.8;
/** How strong each has to be for all to be equally loud to an ear: -23 LUFS. Rain is high, and high is heard more. */
const LOUD: Record<MurmurName, number> = { rain: 0.0513, wind: 0.0761, sea: 0.0908, hum: 0.0921 };

// ── Making them ──────────────────────────────────────────────────────────────

type Chance = () => number;
/** What is made in steps: at every `yield` the page gets its turn. */
type Work<T> = Generator<undefined, T>;
const STEP = 0x3fff;

/** The same chance every time: a murmur sounds as it did when it was chosen (mulberry32). */
function chance(seed: number): Chance {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Noise that is deep: every step goes on from the last one. */
function* brown(n: number, next: Chance): Work<Float32Array> {
  const out = new Float32Array(n);
  let y = 0;
  for (let i = 0; i < n; i++) {
    y = (y + 0.02 * (next() * 2 - 1)) / 1.02;
    out[i] = y * 3.5;
    if (!(i & STEP)) yield;
  }
  return out;
}

/** Noise as nature has it, each octave as strong as the others (Paul Kellet's economy filter). */
function* pink(n: number, next: Chance): Work<Float32Array> {
  const out = new Float32Array(n);
  let [a, b, c] = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const white = next() * 2 - 1;
    a = 0.99765 * a + white * 0.099046;
    b = 0.963 * b + white * 0.2965164;
    c = 0.57 * c + white * 1.0526913;
    out[i] = (a + b + c + white * 0.1848) * 0.11;
    if (!(i & STEP)) yield;
  }
  return out;
}

/** What `x` has below, around or above a pitch, which may move; a state-variable filter. */
function* filter(x: Float32Array, pitch: (t: number) => number, q: number, take: "low" | "band" | "high"): Work<Float32Array> {
  const out = new Float32Array(x.length);
  let [low, band, f] = [0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    // A pitch that moves does so slowly.
    if (!(i & 63)) f = 2 * Math.sin(Math.PI * Math.min(0.22, pitch(i / RATE) / RATE));
    low += f * band;
    const high = x[i] - low - band / q;
    band += f * high;
    out[i] = take === "low" ? low : take === "band" ? band : high;
    if (!(i & STEP)) yield;
  }
  return out;
}

/** Comes and goes, from -1 to 1: slow waves of which each fits so many times into the whole, so that all meet at its end. */
function waves(next: Chance, times: number[]): (t: number) => number {
  const all = times.map((n) => [(2 * Math.PI * n) / SECONDS, next() * 2 * Math.PI]);
  return (t) => all.reduce((sum, [speed, from]) => sum + Math.sin(speed * t + from), 0) / all.length;
}

const MADE: Record<MurmurName, (n: number, next: Chance) => Work<Float32Array>> = {
  hum: brown,

  /** A hiss, and drops: each a short high tone. */
  *rain(n, next) {
    const out = yield* filter(yield* pink(n, next), () => 900, 0.7, "high");
    for (let i = 0; i < n; i++) out[i] *= 0.7;
    for (let drop = 0; drop < SECONDS * 38; drop++) {
      const at = Math.floor(next() * n);
      const pitch = (2 * Math.PI * (900 + next() * 3600)) / RATE;
      const length = Math.floor(RATE * (0.004 + next() * 0.012));
      const loud = 0.05 + 0.22 * next() ** 4;
      for (let i = 0; i < length && at + i < n; i++) out[at + i] += loud * Math.sin(pitch * i) * Math.exp((-5 * i) / length);
      if (!(drop & 63)) yield;
    }
    return out;
  },

  /** A pitch that wanders, now louder, now softer. */
  *wind(n, next) {
    const wanders = waves(next, [1, 2, 3, 5]);
    const swells = waves(next, [1, 3, 4]);
    const out = yield* filter(yield* pink(n, next), (t) => 420 * 2 ** (0.9 * wanders(t)), 2.2, "band");
    let loud = 0;
    for (let i = 0; i < n; i++) {
      if (!(i & 63)) loud = 0.55 + 0.4 * swells(i / RATE);
      out[i] *= loud;
      if (!(i & STEP)) yield;
    }
    return out;
  },

  /** Three waves: each comes up, breaks and runs out over the deep that is always there. */
  *sea(n, next) {
    const foam = yield* filter(yield* pink(n, next), () => 700, 0.7, "high");
    const out = yield* filter(yield* brown(n, next), () => 300, 0.7, "low");
    const long = SECONDS / 3;
    const rest = Math.exp(-3.2 * 0.65);
    let high = 0;
    for (let i = 0; i < n; i++) {
      if (!(i & 63)) {
        const x = (i / RATE / long) % 1;
        high = x < 0.35 ? rest + (1 - rest) * (x / 0.35) ** 2 : Math.exp(-3.2 * (x - 0.35));
      }
      out[i] = out[i] * (0.5 + 0.5 * high) + foam[i] * 0.75 * high;
      if (!(i & STEP)) yield;
    }
    return out;
  },
};

/** One round of a murmur: samples from -1 to 1 whose end runs into their beginning. */
export function* round(name: MurmurName, seed = 7): Work<Float32Array<ArrayBuffer>> {
  const n = RATE * SECONDS;
  const seam = Math.floor(RATE * SEAM);
  const long = yield* MADE[name](n + seam, chance(seed));
  const out = new Float32Array(long.buffer.slice(0, 4 * n) as ArrayBuffer);
  // What comes after the end fades out over the beginning, which fades in.
  for (let i = 0; i < seam; i++) out[i] = long[i] * Math.sqrt(i / seam) + long[n + i] * Math.sqrt(1 - i / seam);
  yield;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += out[i] * out[i];
  const share = LOUD[name] / Math.sqrt(sum / n);
  for (let i = 0; i < n; i++) out[i] *= share;
  return out;
}

/** So long the page works at one before it draws again, in ms. */
const TURN_MS = 6;
async function inTurns<T>(work: Work<T>, wanted: () => boolean): Promise<T | null> {
  while (wanted()) {
    const until = performance.now() + TURN_MS;
    do {
      const step = work.next();
      if (step.done) return step.value;
    } while (performance.now() < until);
    await new Promise((done) => setTimeout(done, 4));
  }
  return null;
}

// ── Playing them ─────────────────────────────────────────────────────────────

const KEY = "nobi.murmur";
const FADE_S = 1.6;
/** Under a cue, for as long as that takes. */
const UNDER = 0.18;
/** Chosen while no timer runs, it plays for so long: to hear what it is. */
const TASTE_MS = 7_000;
/** Kept for the next run; after so long it goes, and what it needs with it. */
const KEEP_MS = 120_000;

interface Playing {
  name: MurmurName;
  ctx: AudioContext;
  gain: GainNode;
}
let playing: Playing | null = null;
/** The one that is being made or played; "" for none. */
let wanted: MurmurName | "" = "";
let runs = false;
/** Who has the microphone open: a voice command, a talk. */
const listening = new Set<string>();
/** Under a cue until then (`performance.now()`). */
let under = 0;
let taste: number | undefined;
let rests: number | undefined;
let louder: number | undefined;

function read(): MurmurName | "" {
  try {
    const kept = localStorage.getItem(KEY) as MurmurName;
    return MURMURS.includes(kept) ? kept : "";
  } catch {
    return "";
  }
}
let chosen: MurmurName | "" | undefined;

/** How loud it is to be now, of all it could. */
const level = () => (!wanted || listening.size ? 0 : performance.now() < under ? UNDER : 1);

function set(seconds: number): void {
  if (!playing) return;
  const { gain, ctx } = playing;
  const now = ctx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(level(), now + seconds);
}

/** Away with it: silent first, so that nothing clicks. */
function letGo(): void {
  const old = playing;
  if (!old) return;
  const { ctx, gain } = old;
  playing = null;
  gain.gain.cancelScheduledValues(ctx.currentTime);
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
  window.setTimeout(() => void ctx.close().catch(() => {}), 400);
}

function open(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  try {
    return new AudioContext({ sampleRate: RATE });
  } catch {
    // A device that won't have that rate: what is played is fitted to its own.
    return new AudioContext();
  }
}

/** `name` plays from now on, or nothing (""). */
async function play(name: MurmurName | ""): Promise<void> {
  window.clearTimeout(rests);
  wanted = name;
  if (!name) {
    set(FADE_S);
    // Silent it costs nothing; a pause of the timer finds it again as it was.
    rests = window.setTimeout(() => {
      void playing?.ctx.suspend().catch(() => {});
      rests = window.setTimeout(letGo, KEEP_MS);
    }, FADE_S * 1000 + 200);
    return;
  }
  if (playing?.name === name) {
    void playing.ctx.resume().catch(() => {});
    return set(FADE_S);
  }
  const samples = await inTurns(round(name), () => wanted === name);
  if (!samples || playing?.name === name) return;
  letGo();
  const ctx = open();
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, samples.length, RATE);
  buffer.copyToChannel(samples, 0);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(gain).connect(ctx.destination);
  source.start();
  playing = { name, ctx, gain };
  void ctx.resume().catch(() => {});
  set(FADE_S);
}

export const Murmur = {
  get chosen(): MurmurName | "" {
    return (chosen ??= read());
  },
  /** For now and every run after it; the chosen one once more: none. */
  choose(name: MurmurName): void {
    chosen = Murmur.chosen === name ? "" : name;
    try {
      localStorage.setItem(KEY, chosen);
    } catch {
      // It is chosen for as long as Nobi runs.
    }
    window.clearTimeout(taste);
    void play(chosen);
    if (chosen && !runs) taste = window.setTimeout(() => void play(""), TASTE_MS);
  },
  /** The timer runs, or doesn't. */
  follow(on: boolean): void {
    if (on === runs) return;
    runs = on;
    window.clearTimeout(taste);
    void play(on ? Murmur.chosen : "");
  },
  /** Quiet until the next run: the user has asked for silence. */
  rest(): void {
    void play("");
  },
  /** A request, or other news, sounds for so many seconds. */
  under(seconds: number): void {
    if (!playing || !wanted) return;
    under = Math.max(under, performance.now() + seconds * 1000);
    set(0.15);
    window.clearTimeout(louder);
    louder = window.setTimeout(() => set(FADE_S), under - performance.now() + 20);
  },
  /** `who` listens, or doesn't any more: nothing of Nobi's own is to be heard meanwhile. */
  hush(who: string, on: boolean): void {
    if (on === listening.has(who)) return;
    if (on) listening.add(who);
    else listening.delete(who);
    set(on ? 0.2 : FADE_S);
  },
};
