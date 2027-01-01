// What the mascots sound like. No recordings and no audio files: every call is
// worked out here from a short description, the way a voice works. A tone with
// its overtones (the throat) goes through a mouth that changes shape, with some
// breath and some growl in it.
//
// `renderVoice` only does arithmetic, so the tests listen to it in Node. What
// it returns is played by `sound.ts`, which keeps each call once worked out.

import type { MascotTheme } from "./mascot-theme";

/** What a mascot can say: it asks, it is done, it warns, it is sorry, it was poked. */
export type VoiceMood = "ask" | "done" | "alarm" | "sad" | "poke";

export const VOICE_MOODS: readonly VoiceMood[] = ["ask", "done", "alarm", "sad", "poke"];

/** Samples per second. A canary's trill needs more than speech does. */
export const VOICE_RATE = 32000;

/** One sound out of the mouth. Times in seconds, pitches in hertz. */
interface Syllable {
  at: number;
  len: number;
  /** The way the pitch goes: points evenly spread over the syllable. None: breath only. */
  hz?: readonly number[];
  /** Loudness against the call's other syllables. */
  amp?: number;
  /** How fast the overtones fall away: 1 buzzes, 2 is round, 4 is nearly a whistle. */
  round?: number;
  /** The mouth's shapes on the way, a letter each ("miau"), and how small it is: a small one sounds higher. None: a whistle. */
  mouth?: readonly [shapes: string, small: number];
  /** Breath in the sound, 0–1 and over. */
  breath?: number;
  /** Where the breath hisses when there is no mouth: from, to. */
  hiss?: readonly [number, number];
  /** A growl: how many times a second, and how deep (0–1). */
  growl?: readonly [number, number];
  /** A waver in the pitch: how many times a second, and how far (semitones). */
  waver?: readonly [number, number];
  /** A second voice this many hertz above the first: penguins have two. */
  second?: number;
  /** Fading in and out. */
  rise?: number;
  fall?: number;
  /** Struck, not blown: it dies away by itself, down to a third every so many seconds. */
  ring?: number;
}

type Call = readonly Syllable[];

interface Voice extends Record<VoiceMood, Call> {
  /** Shrill voices are turned down a little. */
  level?: number;
}

/** Mouth shapes: the three resonances of a letter, and how open the mouth is. */
const SHAPES: Record<string, readonly [number, number, number, number]> = {
  a: [820, 1350, 2700, 1],
  e: [540, 1850, 2650, 0.9],
  i: [330, 2300, 3100, 0.75],
  o: [510, 900, 2500, 0.95],
  u: [340, 760, 2300, 0.8],
  m: [270, 900, 2100, 0.28],
  r: [430, 1150, 1700, 0.7],
};

/** The same syllable `n` times, `every` seconds, each a little higher (or lower). */
function again(n: number, every: number, s: Syllable, step = 1, louder = 1): Syllable[] {
  return Array.from({ length: n }, (_, i) => ({
    ...s,
    at: s.at + i * every,
    hz: s.hz?.map((f) => f * step ** i),
    amp: (s.amp ?? 1) * louder ** i,
  }));
}

/** A bubble that reaches the surface: low, up two octaves, and gone. */
function bubble(at: number, hz: number, amp = 1, len = 0.11): Syllable {
  return {
    at, len, amp, hz: [hz, hz * 1.86, hz * 3.14, hz * 4], round: 4.5, breath: 0.13, hiss: [hz * 2, hz * 10],
    rise: 0.006, fall: len * 0.6, ring: 0.08,
  };
}

/** A contact that closes: the click before a machine says something. */
function click(at: number, hz = 3100, amp = 0.55): Syllable {
  return { at, len: 0.016, amp, breath: 1, hiss: [hz, hz * 0.8], rise: 0.002, fall: 0.012 };
}

/** One note of a machine: a held pitch with a second one a fifth above it, on and off like a switch. */
function beep(at: number, hz: number, len: number, more: Partial<Syllable> = {}): Syllable {
  return { at, len, hz: [hz], second: hz * 0.5, round: 1.5, growl: [88, 0.3], rise: 0.004, fall: 0.022, ...more };
}

/** A radio: the blip that opens and closes a line, and the static on it. */
function blip(at: number, hz: number, amp = 0.5): Syllable {
  return { at, len: 0.05, amp, hz: [hz], round: 5, rise: 0.004, fall: 0.012 };
}
function crackle(at: number, len: number, amp = 0.3): Syllable {
  return { at, len, amp, breath: 1, hiss: [2300, 3000], growl: [43, 0.7], rise: 0.006, fall: Math.min(0.09, len * 0.7) };
}
/** Somebody hums behind glass: a small, friendly voice with its lips shut most of the time. */
function hum(at: number, len: number, hz: readonly number[], mouth = "mo", more: Partial<Syllable> = {}): Syllable {
  return { at, len, hz, round: 1.5, mouth: [mouth, 1.24], breath: 0.12, waver: [5, 0.12], rise: 0.02, fall: 0.05, ...more };
}

/** A drop on something hollow: struck, on one pitch, and gone. */
function plink(at: number, hz: number, amp = 1, ring = 0.06): Syllable {
  return { at, len: Math.min(0.5, ring * 4.6), amp, hz: [hz * 1.035, hz, hz], round: 3.1, breath: 0.05, hiss: [hz * 3, hz * 2], rise: 0.002, fall: ring * 1.6, ring };
}
/** Air that moves: nothing but breath, from one pitch to another. */
function gust(at: number, len: number, from: number, to: number, amp = 0.4, more: Partial<Syllable> = {}): Syllable {
  return { at, len, amp, breath: 1, hiss: [from, to], growl: [7, 0.35], rise: len * 0.4, fall: len * 0.5, ...more };
}

/** A small brass bell: its note, and two of the overtones that make it metal, which are gone sooner. */
function bell(at: number, hz: number, amp = 1, ring = 0.2): Syllable[] {
  const len = ring * 3.4;
  return [
    { at, len, hz: [hz], amp, round: 3.2, rise: 0.003, fall: len * 0.6, ring },
    { at, len: len * 0.6, hz: [hz * 2.76], amp: amp * 0.4, round: 4, rise: 0.002, fall: len * 0.3, ring: ring * 0.45 },
    { at, len: len * 0.3, hz: [hz * 5.4], amp: amp * 0.15, round: 5, rise: 0.002, fall: len * 0.15, ring: ring * 0.2 },
  ];
}

/** A flame that flares up: breath alone, with a flutter in it. */
function flare(at: number, len: number, from: number, to: number, amp = 0.5): Syllable {
  return { at, len, amp, breath: 1, hiss: [from, to], growl: [19, 0.5], rise: len * 0.22, fall: len * 0.7 };
}

/** Glass against glass: a high note, the overtones of a small bowl over it, and hardly any time to ring. */
function clink(at: number, hz: number, amp = 1, ring = 0.05): Syllable[] {
  const len = ring * 3.6;
  return [
    { at, len, hz: [hz], amp, round: 4.5, rise: 0.0015, fall: len * 0.6, ring },
    { at, len: len * 0.7, hz: [hz * 2.32], amp: amp * 0.5, round: 5, rise: 0.001, fall: len * 0.4, ring: ring * 0.55 },
    { at, len: 0.012, amp: amp * 0.5, breath: 1, hiss: [hz * 2.6, hz * 2], rise: 0.0015, fall: 0.009 },
  ];
}

/** A thorn that is plucked: a dry click, and a short twang that slides from one pitch to the other. */
function pluck(at: number, hz: number, to = hz * 0.97, amp = 1, ring = 0.06): Syllable[] {
  const len = ring * 3.6;
  return [
    { at, len, hz: [hz * 1.06, hz, (hz + to) / 2, to], amp, round: 1.25, rise: 0.0018, fall: len * 0.55, ring },
    { at, len: 0.009, amp: amp * 0.8, breath: 1, hiss: [2600, 1500], rise: 0.0015, fall: 0.007 },
  ];
}

/** A puff of spores, or of breath out of a small round body: soft, low, and gone. */
function poff(at: number, amp = 0.5, len = 0.11): Syllable {
  return { at, len, amp, breath: 1, hiss: [980, 300], rise: 0.012, fall: len * 0.75 };
}

/** A hum with the mouth shut: "mm". Points are the way its pitch goes. */
function murmur(at: number, len: number, hz: readonly number[], amp = 1, more: Partial<Syllable> = {}): Syllable {
  return { at, len, hz, amp, round: 1.5, mouth: ["mmum", 0.86], breath: 0.05, waver: [5.5, 0.12], rise: len * 0.24, fall: len * 0.42, ...more };
}

/** A teaspoon against a thin glass with tea in it: lower than glass on glass, and it rings on in the tea. */
function ting(at: number, hz: number, amp = 1, ring = 0.09): Syllable[] {
  const len = ring * 3.8;
  return [
    { at, len, hz: [hz * 1.012, hz, hz], amp, round: 3.6, rise: 0.002, fall: len * 0.62, ring },
    { at, len: len * 0.55, hz: [hz * 2.71], amp: amp * 0.34, round: 4.6, rise: 0.0015, fall: len * 0.3, ring: ring * 0.4 },
    { at, len: 0.014, amp: amp * 0.42, breath: 1, hiss: [hz * 3.1, hz * 2.2], rise: 0.0015, fall: 0.01 },
  ];
}

/** Stiff paper that is folded, or snaps: a dry burst, and gone. */
function rustle(at: number, len = 0.07, amp = 0.8, hz = 5200): Syllable {
  return { at, len, amp, breath: 1, hiss: [hz, hz * 0.42], growl: [41, 0.85], rise: 0.003, fall: len * 0.7 };
}

/** A long bill that claps shut: wood on wood, dry, and over at once. */
function clack(at: number, hz = 620, amp = 1): Syllable[] {
  return [
    { at, len: 0.05, hz: [hz * 1.22, hz], amp, round: 2.4, rise: 0.0015, fall: 0.036, ring: 0.02 },
    { at, len: 0.012, amp: amp * 0.5, breath: 1, hiss: [hz * 4.2, hz * 2.6], rise: 0.001, fall: 0.009 },
  ];
}

/** A squirrel's chatter: one short, hard "chk", high in the nose. */
function chk(at: number, hz = 2300, amp = 1): Syllable {
  return { at, len: 0.05, hz: [hz, hz * 0.72], amp, round: 1.6, breath: 0.7, hiss: [hz * 2.2, hz * 1.2], rise: 0.002, fall: 0.034 };
}

/** Jelly that is set going: a soft note with its mouth nearly shut, and a wide waver that is the wobble itself. */
function wobble(at: number, len: number, hz: readonly number[], amp = 1, more: Partial<Syllable> = {}): Syllable {
  return { at, len, hz, amp, round: 2.2, mouth: ["mou", 1.3], breath: 0.07, waver: [9, 0.8], rise: len * 0.16, fall: len * 0.5, ...more };
}

/** A hedgehog's snuffle: a short grunt through the nose, more breath than voice. */
function snuff(at: number, hz = 520, amp = 1, len = 0.07): Syllable {
  return { at, len, amp, hz: [hz * 0.9, hz * 1.16, hz], round: 1.1, mouth: ["mu", 1.3], breath: 0.6, growl: [46, 0.35], rise: 0.008, fall: len * 0.6 };
}

/** A seal's bark: short and hoarse, from the chest, with its mouth wide. */
function bark(at: number, hz = 330, amp = 1, len = 0.13): Syllable {
  return { at, len, amp, hz: [hz * 0.86, hz * 1.22, hz * 0.94], round: 0.95, mouth: ["ao", 1.08], breath: 0.42, growl: [63, 0.5], rise: 0.012, fall: len * 0.55 };
}

/** A bee's buzz: a rough tone with a second one close beside it, which beat against each other. */
function buzz(at: number, len: number, hz: readonly number[], amp = 1, more: Partial<Syllable> = {}): Syllable {
  return { at, len, amp, hz, round: 0.7, second: 9, growl: [31, 0.3], breath: 0.16, hiss: [3200, 3600], rise: 0.014, fall: Math.min(0.09, len * 0.45), ...more };
}

const VOICES: Record<MascotTheme, Voice> = {
  owl: {
    ask: [
      { at: 0, len: 0.14, hz: [239, 290, 261], amp: 0.8, round: 4.3, breath: 0.051, hiss: [615, 635], rise: 0.033,
        fall: 0.041 },
      { at: 0.24, len: 0.37, hz: [274, 300, 310, 302], round: 5.1, breath: 0.03, hiss: [451, 451], waver: [2.8, 0.5],
        rise: 0.048, fall: 0.15 },
    ],
    done: [
      { at: 0, len: 0.12, hz: [230, 282, 252], amp: 0.7, round: 3.9, breath: 0.027, hiss: [586, 606], rise: 0.034,
        fall: 0.059 },
      { at: 0.17, len: 0.12, hz: [233, 285, 256], amp: 0.75, round: 3.9, breath: 0.027, hiss: [586, 606], rise: 0.034,
        fall: 0.059 },
      { at: 0.36, len: 0.51, hz: [278, 305, 297, 252], round: 4.9, breath: 0.016, hiss: [420, 352], waver: [2, 1.1],
        rise: 0.048, fall: 0.3 },
    ],
    alarm: [
      { at: 0, len: 0.17, hz: [396, 551, 437], round: 1.6, breath: 0.19, hiss: [794, 794], rise: 0.023, fall: 0.042 },
      { at: 0.22, len: 0.17, hz: [396, 551, 437], round: 1.6, breath: 0.19, hiss: [794, 794], rise: 0.023,
        fall: 0.042 },
      { at: 0.44, len: 0.42, hz: [401, 605, 532, 382], round: 1.5, breath: 0.21, hiss: [844, 745], waver: [11, 0.27],
        rise: 0.023, fall: 0.13 },
    ],
    sad: [
      { at: 0, len: 0.46, hz: [337, 335, 325, 302], round: 5.5, breath: 0.028, hiss: [416, 344], waver: [4.1, 0.5],
        rise: 0.035, fall: 0.35 },
    ],
    poke: [
      { at: 0, len: 0.18, hz: [247, 331, 294], round: 3.4, breath: 0.093, hiss: [619, 666], rise: 0.044,
        fall: 0.051 },
    ],
  },
  wolf: {
    ask: [
      { at: 0, len: 1.1, hz: [234, 383, 511, 529, 523, 511, 511, 511], round: 2.8, mouth: ["uoooou", 1],
        breath: 0.061, waver: [5.2, 0.038], rise: 0.3, fall: 0.36 },
    ],
    done: [
      { at: 0, len: 1.5, hz: [234, 383, 511, 529, 523, 511, 463, 361], round: 2.8, mouth: ["uoooou", 1],
        breath: 0.061, waver: [5.2, 0.038], rise: 0.3, fall: 0.45 },
    ],
    alarm: [
      { at: 0, len: 0.59, hz: [95.2, 112, 104, 115, 93.9], round: 0.54, mouth: ["raar", 1.16], breath: 0.5,
        growl: [24, 0.91], rise: 0.24, fall: 0.11 },
      { at: 0.57, len: 0.17, hz: [196, 430, 220], amp: 1.3, round: 0.77, mouth: ["ao", 1.16], breath: 0.36,
        growl: [53, 0.39], rise: 0.024, fall: 0.099 },
    ],
    sad: [
      { at: 0, len: 0.18, hz: [951, 986, 932], amp: 0.7, round: 1.2, mouth: ["iu", 1.3], breath: 0.097, waver: [6, 1],
        rise: 0.054, fall: 0.13 },
      { at: 0.22, len: 0.32, hz: [891, 874, 822, 753], round: 1.2, mouth: ["iuu", 1.3], breath: 0.097,
        waver: [5.4, 1.2], rise: 0.054, fall: 0.25 },
    ],
    poke: [
      { at: 0, len: 0.098, hz: [428, 643, 499], round: 1.2, mouth: ["ao", 1], breath: 0.1, rise: 0.01, fall: 0.044 },
    ],
  },
  hawk: {
    level: 0.72,
    ask: [
      { at: 0, len: 0.097, hz: [1640, 2090, 1940], round: 0.92, breath: 0.14, hiss: [3450, 3450], growl: [77, 0.75],
        rise: 0.036, fall: 0.064 },
      { at: 0.14, len: 0.21, hz: [1800, 2250, 2360], round: 0.92, breath: 0.14, hiss: [3670, 3880], growl: [77, 0.75],
        rise: 0.045, fall: 0.15 },
    ],
    done: [
      ...again(2, 0.1, { at: 0, len: 0.062, hz: [2700, 4080, 3210], amp: 0.8, round: 0.95, breath: 0.17,
        hiss: [3710, 3480], growl: [150, 0.83], rise: 0.02, fall: 0.049 }),
      { at: 0.22, len: 0.46, hz: [3150, 4270, 4090, 3660, 2900], round: 0.86, breath: 0.2, hiss: [4060, 3250],
        growl: [170, 0.92], rise: 0.049, fall: 0.37 },
    ],
    alarm: [
      { at: 0, len: 0.56, hz: [3360, 4180, 4100, 3880, 3620, 3080], round: 0.94, breath: 0.086, hiss: [4300, 3440],
        growl: [340, 0.92], rise: 0.027, fall: 0.45 },
    ],
    sad: [
      { at: 0, len: 0.42, hz: [2040, 1980, 1630, 1200], amp: 0.8, round: 1.2, breath: 0.83, hiss: [2880, 1990],
        growl: [63, 0.68], rise: 0.05, fall: 0.25 },
    ],
    poke: [
      { at: 0, len: 0.1, hz: [1690, 1970, 1820], round: 0.79, breath: 0.12, hiss: [2010, 1880], growl: [67, 0.3],
        rise: 0.0049, fall: 0.044 },
    ],
  },
  octopus: {
    ask: [bubble(0, 237, 0.8, 0.067), bubble(0.12, 313, 1, 0.067), bubble(0.28, 426, 0.8, 0.067)],
    done: [
      bubble(0, 269, 0.7, 0.058), bubble(0.096, 370, 0.8, 0.058), bubble(0.16, 314, 0.7, 0.058), bubble(0.26, 448, 1, 0.058), bubble(0.34, 582, 0.8, 0.058),
    ],
    alarm: [
      bubble(0, 459, 1, 0.09),
      bubble(0.096, 314, 1, 0.1),
      bubble(0.2, 484, 1, 0.09),
      bubble(0.3, 314, 1, 0.1),
      { at: 0.4, len: 0.33, amp: 0.7, breath: 0.9, hiss: [2720, 731], growl: [22, 0.46], rise: 0.0092, fall: 0.26 },
    ],
    sad: [bubble(0, 426, 0.9, 0.074), bubble(0.18, 336, 0.9, 0.099), bubble(0.37, 246, 1, 0.12)],
    poke: [bubble(0, 312, 1, 0.066), bubble(0.12, 390, 0.6, 0.059)],
  },
  lion: {
    ask: [
      { at: 0, len: 0.48, hz: [139, 159, 173, 196], round: 1.3, mouth: ["mroa", 1.11], breath: 1.6, growl: [27, 0.92],
        rise: 0.11, fall: 0.07 },
    ],
    done: [
      { at: 0, len: 0.2, hz: [132, 166], amp: 0.7, round: 1.1, mouth: ["mr", 0.9], breath: 1.6, growl: [32, 0.92],
        rise: 0.099, fall: 0.03 },
      { at: 0.17, len: 0.62, hz: [135, 268, 239, 120], round: 1.1, mouth: ["raaou", 0.9], breath: 1.6,
        growl: [37, 0.92], rise: 0.12, fall: 0.15 },
    ],
    // A growl that snaps into a bark, twice: the second higher, and cut off at its height.
    alarm: [
      { at: 0, len: 0.12, hz: [105, 140], amp: 0.7, round: 0.8, mouth: ["mr", 0.86], breath: 1.3, growl: [28, 0.95],
        rise: 0.01, fall: 0.06 },
      { at: 0.11, len: 0.18, hz: [170, 268, 210], round: 0.8, mouth: ["rao", 0.96], breath: 1.7, growl: [33, 0.92],
        rise: 0.01, fall: 0.06 },
      { at: 0.38, len: 0.12, hz: [118, 158], amp: 0.75, round: 0.8, mouth: ["mr", 0.86], breath: 1.3, growl: [28, 0.95],
        rise: 0.01, fall: 0.06 },
      { at: 0.49, len: 0.38, hz: [196, 300, 345, 352], amp: 1.1, round: 0.8, mouth: ["raaa", 0.94], breath: 1.7,
        growl: [35, 0.92], rise: 0.01, fall: 0.06 },
    ],
    sad: [
      { at: 0, len: 0.75, hz: [218, 247, 177, 82.8], round: 1.3, mouth: ["raoum", 1.01], breath: 1.6,
        growl: [37, 0.92], rise: 0.31, fall: 0.16 },
    ],
    poke: [
      { at: 0, len: 0.36, hz: [110, 309, 158], round: 0.85, mouth: ["raao", 1.09], breath: 0.95, growl: [33, 0.59],
        rise: 0.082, fall: 0.2 },
    ],
  },
  canary: {
    level: 0.66,
    ask: [
      { at: 0, len: 0.07, hz: [3600, 4700], round: 5, rise: 0.008, fall: 0.03 },
      { at: 0.11, len: 0.16, hz: [3500, 3900, 4900, 5700], round: 5, rise: 0.012, fall: 0.06 },
    ],
    done: [
      ...again(9, 0.052, { at: 0, len: 0.042, hz: [5000, 4100, 3700], amp: 0.8, round: 5, rise: 0.005, fall: 0.02 },
        1.012, 1.03),
      { at: 0.5, len: 0.2, hz: [3900, 5300, 4600, 5600], round: 5, rise: 0.012, fall: 0.1 },
    ],
    alarm: [
      ...again(7, 0.085, { at: 0, len: 0.055, hz: [6200, 4300, 3900], round: 4, breath: 0.06, hiss: [5200, 4600],
        rise: 0.003, fall: 0.025 }),
    ],
    sad: [
      { at: 0, len: 0.12, hz: [4700, 4500, 4000], amp: 0.8, round: 5, rise: 0.02, fall: 0.06 },
      { at: 0.18, len: 0.34, hz: [4600, 4300, 3500, 2900], round: 5, rise: 0.02, fall: 0.18 },
    ],
    poke: [{ at: 0, len: 0.085, hz: [3700, 5400, 4500], round: 5, rise: 0.006, fall: 0.04 }],
  },
  eagle: {
    level: 0.72,
    ask: [
      ...again(3, 0.15, { at: 0, len: 0.1, hz: [2720, 3620, 2990], round: 1.9, breath: 0.079, hiss: [2340, 2340],
        rise: 0.014, fall: 0.044 }, 1.09),
    ],
    done: [
      { at: 0, len: 0.23, hz: [2050, 4090, 3810, 2680], round: 2.4, breath: 0.088, hiss: [3110, 2920], rise: 0.021,
        fall: 0.063 },
      ...again(6, 0.11, { at: 0.27, len: 0.081, hz: [2560, 4100, 2440], round: 2.4, breath: 0.088, hiss: [2920, 2730],
        rise: 0.011, fall: 0.031 }, 0.965, 0.95),
    ],
    alarm: [
      ...again(8, 0.098, { at: 0, len: 0.072, hz: [2740, 3830, 2930], round: 2.2, breath: 0.12, hiss: [3730, 3290],
        growl: [190, 0.2], rise: 0.011, fall: 0.044 }, 0.99),
    ],
    sad: [
      ...again(4, 0.16, { at: 0, len: 0.1, hz: [3510, 3400, 2100], round: 2.8, breath: 0.063, hiss: [1750, 1490],
        rise: 0.031, fall: 0.056 }, 0.88, 0.85),
    ],
    poke: [
      { at: 0, len: 0.094, hz: [3460, 4340, 3710], round: 1.6, breath: 0.017, hiss: [1680, 1680], rise: 0.013,
        fall: 0.041 },
    ],
  },
  fox: {
    ask: [
      { at: 0, len: 0.088, hz: [506, 882, 676], round: 0.91, mouth: ["ao", 1.59], breath: 0.15, rise: 0.0066,
        fall: 0.035 },
      { at: 0.16, len: 0.15, hz: [526, 889, 1090], round: 0.91, mouth: ["aue", 1.59], breath: 0.15, rise: 0.0082,
        fall: 0.06 },
    ],
    done: [
      ...again(3, 0.14, { at: 0, len: 0.092, hz: [470, 792, 537], round: 0.59, mouth: ["ao", 1.38], breath: 0.24,
        rise: 0.014, fall: 0.04 }, 1.06),
      { at: 0.44, len: 0.2, hz: [609, 948, 819, 576], round: 0.59, mouth: ["aeu", 1.38], breath: 0.24,
        waver: [19, 0.55], rise: 0.019, fall: 0.099 },
    ],
    alarm: [
      { at: 0, len: 0.094, hz: [589, 908, 629], round: 0.74, mouth: ["ao", 1.33], breath: 0.78, growl: [81, 0.35],
        rise: 0.018, fall: 0.063 },
      { at: 0.13, len: 0.39, hz: [692, 1030, 1070, 950, 642], round: 0.56, mouth: ["aaeao", 1.33], breath: 1,
        growl: [72, 0.52], rise: 0.036, fall: 0.28 },
    ],
    sad: [
      { at: 0, len: 0.2, hz: [848, 921, 812], amp: 0.75, round: 1.4, mouth: ["eu", 1.44], breath: 0.43,
        waver: [20, 0.34], rise: 0.048, fall: 0.12 },
      { at: 0.27, len: 0.41, hz: [870, 834, 717, 571], round: 1.4, mouth: ["euu", 1.44], breath: 0.43,
        waver: [20, 0.42], rise: 0.048, fall: 0.31 },
    ],
    poke: [
      { at: 0, len: 0.1, hz: [610, 984, 700], round: 0.69, mouth: ["ao", 1.45], breath: 0.17, rise: 0.012,
        fall: 0.042 },
    ],
  },
  kangal: {
    ask: [
      { at: 0, len: 0.12, hz: [207, 409, 238], amp: 0.8, round: 0.86, mouth: ["uo", 0.84], breath: 0.62,
        growl: [62, 0.15], rise: 0.015, fall: 0.036 },
      { at: 0.23, len: 0.14, hz: [216, 476, 406], round: 0.86, mouth: ["uao", 0.84], breath: 0.56, growl: [62, 0.15],
        rise: 0.013, fall: 0.042 },
    ],
    done: [
      { at: 0, len: 0.15, hz: [270, 492, 283], round: 0.96, mouth: ["ao", 1], breath: 0.28, growl: [63, 0.15],
        rise: 0.0094, fall: 0.064 },
      { at: 0.23, len: 0.16, hz: [282, 531, 295], round: 0.96, mouth: ["ao", 1], breath: 0.28, growl: [63, 0.15],
        rise: 0.0094, fall: 0.073 },
    ],
    alarm: [
      ...again(3, 0.23, { at: 0, len: 0.16, hz: [269, 497, 417, 255], round: 0.86, mouth: ["aao", 1], breath: 0.37,
        growl: [45, 0.51], rise: 0.0061, fall: 0.085 }),
    ],
    sad: [
      { at: 0, len: 0.16, hz: [622, 775, 587], amp: 0.7, round: 1.3, mouth: ["iu", 1.06], breath: 0.16,
        waver: [19, 0.93], rise: 0.06, fall: 0.11 },
      { at: 0.21, len: 0.32, hz: [847, 801, 518, 275], round: 1.3, mouth: ["iuu", 1.06], breath: 0.16,
        waver: [18, 1.2], rise: 0.06, fall: 0.25 },
    ],
    poke: [
      { at: 0, len: 0.14, hz: [213, 447, 254], round: 0.84, mouth: ["ao", 1], breath: 0.4, rise: 0.017, fall: 0.064 },
    ],
  },
  vancat: {
    ask: [
      { at: 0, len: 0.52, hz: [429, 568, 583, 643], round: 0.88, mouth: ["miaa", 1.4], breath: 0.22, rise: 0.027,
        fall: 0.25 },
    ],
    done: [
      { at: 0, len: 0.21, hz: [406, 454], amp: 0.7, round: 0.97, mouth: ["mr", 1.6], breath: 0.19, growl: [46, 0.47],
        rise: 0.057, fall: 0.042 },
      { at: 0.2, len: 0.53, hz: [558, 643, 628, 583, 532], round: 0.75, mouth: ["miaau", 1.6], breath: 0.19,
        rise: 0.057, fall: 0.28 },
    ],
    alarm: [
      { at: 0, len: 0.48, amp: 0.8, breath: 1, hiss: [3430, 4950], rise: 0.036, fall: 0.25 },
      { at: 0.37, len: 0.67, hz: [469, 541, 556, 530, 451], round: 1, mouth: ["raaao", 1.69], breath: 0.14,
        growl: [28, 0.25], rise: 0.072, fall: 0.28 },
    ],
    sad: [
      { at: 0, len: 0.81, hz: [411, 502, 496, 445, 369], round: 0.78, mouth: ["miaaou", 1.26], breath: 0.14,
        waver: [6.9, 0.13], rise: 0.068, fall: 0.53 },
    ],
    poke: [
      { at: 0, len: 0.34, hz: [639, 771, 743, 672], round: 0.49, mouth: ["miaau", 1.69], breath: 0.11, rise: 0.015,
        fall: 0.14 },
    ],
  },
  panda: {
    ask: [
      { at: 0, len: 0.65, hz: [329, 403, 414, 457], round: 0.57, mouth: ["meee", 1.43], breath: 0.45,
        growl: [11, 0.92], waver: [12, 0.86], rise: 0.041, fall: 0.16 },
    ],
    done: [
      { at: 0, len: 0.19, hz: [331, 457], amp: 0.85, round: 0.39, mouth: ["mee", 1.43], breath: 1, growl: [9.9, 0.92],
        waver: [6.7, 1.3], rise: 0.037, fall: 0.035 },
      { at: 0.25, len: 0.49, hz: [370, 498, 464, 355], round: 0.39, mouth: ["meeea", 1.43], breath: 1,
        growl: [8.9, 0.92], waver: [6.1, 1.4], rise: 0.037, fall: 0.1 },
    ],
    // Bleats that come faster and faster, each higher than the last.
    alarm: [[0, 0.16], [0.21, 0.13], [0.38, 0.1], [0.52, 0.08], [0.63, 0.17]].map(([at, len], i) => ({
      at, len, hz: [390, 520, 540, 505].map((f) => f * 1.1 ** i), amp: 0.78 + 0.07 * i, round: 0.62 - 0.12 * i,
      mouth: ["mee", 1.34 + 0.06 * i], breath: 0.6, growl: [19, 0.92], waver: [19, 0.9], rise: 0.008, fall: 0.045,
    })),
    sad: [
      { at: 0, len: 0.69, hz: [413, 407, 375, 335], round: 0.28, mouth: ["meeem", 1.43], breath: 0.31,
        growl: [8.1, 0.92], waver: [7.1, 0.9], rise: 0.12, fall: 0.15 },
    ],
    poke: [
      { at: 0, len: 0.27, hz: [313, 383, 393, 434], round: 0.57, mouth: ["meee", 1.43], breath: 0.45,
        growl: [11, 0.92], waver: [12, 0.86], rise: 0.041, fall: 0.16 },
    ],
  },
  penguin: {
    ask: [
      { at: 0, len: 0.11, hz: [330, 368, 356], amp: 0.85, round: 0.58, mouth: ["ae", 1.41], breath: 0.21,
        growl: [42, 0.5], second: 28, rise: 0.0065, fall: 0.048 },
      { at: 0.16, len: 0.23, hz: [357, 409, 421], round: 0.58, mouth: ["aae", 1.41], breath: 0.21, growl: [42, 0.5],
        second: 30, rise: 0.0078, fall: 0.11 },
    ],
    done: [
      ...again(3, 0.17, { at: 0, len: 0.12, hz: [261, 300, 272], round: 0.43, mouth: ["ea", 1.49], breath: 0.41,
        growl: [52, 0.3], second: 28, rise: 0.0079, fall: 0.056 }, 1.05, 1.05),
      { at: 0.51, len: 0.38, hz: [304, 344, 333, 287], round: 0.43, mouth: ["aaea", 1.49], breath: 0.44,
        growl: [52, 0.34], second: 32, rise: 0.012, fall: 0.21 },
    ],
    alarm: [
      ...again(3, 0.26, { at: 0, len: 0.18, hz: [364, 431, 393], round: 0.39, mouth: ["ae", 1.15], breath: 0.35,
        growl: [54, 0.4], second: 30, rise: 0.018, fall: 0.058 }),
    ],
    sad: [
      { at: 0, len: 0.15, hz: [325, 343, 274], round: 0.37, mouth: ["ae", 1.49], breath: 0.093, growl: [23, 0.39],
        second: 28, rise: 0.0028, fall: 0.11 },
      { at: 0.21, len: 0.34, hz: [351, 341, 257, 165], round: 0.37, mouth: ["aaou", 1.49], breath: 0.093,
        growl: [21, 0.39], second: 26, rise: 0.0035, fall: 0.27 },
    ],
    poke: [
      { at: 0, len: 0.21, hz: [282, 363, 306], round: 0.39, mouth: ["ea", 1.46], breath: 0.2, growl: [55, 0.23],
        second: 30, rise: 0.011, fall: 0.058 },
    ],
  },
  dragon: {
    ask: [
      { at: 0, len: 0.46, hz: [195, 223, 242, 274], round: 1.3, mouth: ["mroa", 1.2], breath: 1.6, growl: [27, 0.92],
        rise: 0.11, fall: 0.07 },
    ],
    done: [
      { at: 0, len: 0.77, hz: [269, 269, 229, 167], round: 1.3, mouth: ["raoum", 1.16], breath: 0.88,
        growl: [44, 0.92], rise: 0.22, fall: 0.13 },
      { at: 0.45, len: 0.5, amp: 0.45, breath: 1, hiss: [700, 1900], growl: [24, 0.6], rise: 0.09, fall: 0.34 },
    ],
    // Three snorts, and then the fire comes up its throat: a hiss and a growl that climb together.
    alarm: [
      ...again(3, 0.15, { at: 0, len: 0.1, hz: [160, 240, 200], amp: 0.8, round: 0.7, mouth: ["ree", 1.05], breath: 2.6,
        growl: [48, 0.6], rise: 0.006, fall: 0.05 }, 1.16, 1.1),
      { at: 0.45, len: 0.46, amp: 0.95, breath: 1, hiss: [700, 3600], growl: [26, 0.45], rise: 0.12, fall: 0.05 },
      { at: 0.45, len: 0.46, hz: [190, 260, 330, 380], amp: 0.5, round: 1, mouth: ["raae", 1.1], breath: 1,
        growl: [44, 0.92], rise: 0.14, fall: 0.05 },
    ],
    sad: [
      { at: 0, len: 0.77, hz: [234, 234, 199, 145], round: 1.3, mouth: ["raoum", 1.16], breath: 0.88,
        growl: [44, 0.92], rise: 0.22, fall: 0.13 },
    ],
    poke: [
      { at: 0, len: 0.23, hz: [199, 372, 249], round: 0.84, mouth: ["raa", 1.1], breath: 1.4, growl: [33, 0.73],
        rise: 0.083, fall: 0.097 },
    ],
  },
  chameleon: {
    ask: [
      { at: 0, len: 0.02, amp: 0.9, breath: 1, hiss: [2300, 2300], rise: 0.002, fall: 0.015 },
      { at: 0.09, len: 0.02, amp: 0.9, breath: 1, hiss: [2600, 2600], rise: 0.002, fall: 0.015 },
      { at: 0.18, len: 0.24, hz: [420, 520, 900], round: 3, breath: 0.08, hiss: [900, 1500], waver: [16, 0.3],
        rise: 0.02, fall: 0.08 },
    ],
    done: [
      { at: 0, len: 0.34, hz: [420, 900, 1350, 1050], round: 3, breath: 0.08, hiss: [900, 1900], waver: [12, 0.4],
        rise: 0.02, fall: 0.08 },
      bubble(0.36, 700, 0.9, 0.07),
      bubble(0.46, 1000, 0.8, 0.06),
    ],
    alarm: [
      { at: 0, len: 0.55, breath: 1, hiss: [5200, 3600], growl: [16, 0.3], rise: 0.03, fall: 0.22 },
      { at: 0.02, len: 0.5, hz: [175, 190, 170], amp: 0.6, round: 0.9, mouth: ["uuu", 1], breath: 0.3,
        growl: [44, 0.6], rise: 0.04, fall: 0.2 },
    ],
    sad: [
      { at: 0, len: 0.55, hz: [950, 820, 560, 330], round: 3, breath: 0.08, hiss: [1500, 700], waver: [7, 0.6],
        rise: 0.03, fall: 0.22 },
    ],
    poke: [
      { at: 0, len: 0.07, hz: [330, 900, 2300], amp: 0.8, round: 3, breath: 0.2, hiss: [1500, 3000], rise: 0.004,
        fall: 0.02 },
      bubble(0.085, 620, 1, 0.08),
    ],
  },
  phoenix: {
    // A clear, warm call with embers under it: up for a question, three notes for what is done, a cry, a note that sinks.
    ask: [rustle(0, 0.05, 0.3, 1900), { at: 0.04, len: 0.3, hz: [740, 880, 1175], round: 2.6, waver: [6, 0.2], breath: 0.1, rise: 0.03, fall: 0.12 }],
    done: [
      { at: 0, len: 0.14, hz: [659, 698], amp: 0.8, round: 2.6, breath: 0.1, rise: 0.02, fall: 0.05 },
      { at: 0.15, len: 0.14, hz: [880, 932], amp: 0.9, round: 2.6, breath: 0.1, rise: 0.02, fall: 0.05 },
      { at: 0.3, len: 0.4, hz: [1319, 1397, 1319], round: 2.8, waver: [5.5, 0.3], breath: 0.1, rise: 0.02, fall: 0.2 },
    ],
    alarm: [...again(3, 0.2, { at: 0, len: 0.17, hz: [1760, 1320, 1568], round: 1.7, breath: 0.3, growl: [36, 0.4], rise: 0.006, fall: 0.07 }, 1.06), rustle(0.6, 0.1, 0.5, 2400)],
    sad: [{ at: 0, len: 0.7, hz: [784, 698, 587, 494], round: 2.6, waver: [4.6, 0.45], breath: 0.15, rise: 0.08, fall: 0.34 }, rustle(0.66, 0.12, 0.3, 1400)],
    poke: [{ at: 0, len: 0.13, hz: [1175, 1568, 1245], round: 2.3, breath: 0.2, rise: 0.008, fall: 0.06 }],
  },
  robot: {
    level: 0.92,
    ask: [click(0), beep(0.02, 523, 0.11, { amp: 0.8 }), beep(0.17, 784, 0.19, { hz: [784, 784, 790, 880], fall: 0.05 })],
    done: [
      click(0), beep(0.02, 523, 0.065, { amp: 0.75 }), beep(0.105, 659, 0.065, { amp: 0.8 }), beep(0.19, 784, 0.065, { amp: 0.85 }),
      beep(0.275, 1047, 0.34, { round: 1.9, ring: 0.16, fall: 0.12 }),
    ],
    // Up, and up again: what falls sounds as if it were over.
    alarm: [
      ...again(3, 0.25, beep(0, 740, 0.11, { second: 44, round: 0.75, growl: [46, 0.75], fall: 0.012 })),
      ...again(3, 0.25, beep(0.125, 988, 0.11, { second: 58, round: 0.75, growl: [46, 0.75], fall: 0.012 })),
    ],
    // The power goes: every note a step lower and slower than the one before.
    sad: [
      beep(0, 494, 0.13, { amp: 0.9 }), beep(0.16, 392, 0.15, { amp: 0.85 }),
      beep(0.35, 311, 0.42, { hz: [311, 300, 262, 175], waver: [7, 0.4], growl: [31, 0.5], fall: 0.24 }),
    ],
    poke: [click(0, 2600, 0.8), beep(0.018, 660, 0.085, { hz: [620, 1320, 990], fall: 0.03 })],
  },
  ghost: {
    // Somebody who hums on an empty bottle: more breath than voice, and never quite on one pitch.
    level: 0.95,
    ask: [
      { at: 0, len: 0.2, hz: [700, 740, 690], amp: 0.7, round: 3.6, breath: 0.3, hiss: [1500, 1900], waver: [6.5, 0.9],
        rise: 0.07, fall: 0.09 },
      { at: 0.2, len: 0.44, hz: [690, 760, 930, 1120], round: 3.4, breath: 0.3, hiss: [1600, 2600], waver: [6.5, 1.1],
        rise: 0.08, fall: 0.17 },
    ],
    done: [
      { at: 0, len: 0.24, hz: [760, 1010, 960], amp: 0.8, round: 3.4, breath: 0.24, hiss: [1700, 2200], waver: [7, 0.7],
        rise: 0.05, fall: 0.08 },
      { at: 0.25, len: 0.5, hz: [980, 1430, 1390, 1180], round: 3.4, breath: 0.24, hiss: [2200, 1900], waver: [7, 1.2],
        rise: 0.05, fall: 0.26 },
    ],
    alarm: [
      { at: 0, len: 0.34, hz: [820, 1480, 1560, 1500], round: 2, breath: 0.5, hiss: [2400, 3600], waver: [11, 2.4],
        rise: 0.03, fall: 0.07 },
      { at: 0.38, len: 0.5, hz: [900, 1720, 1800, 1760], round: 2, breath: 0.6, hiss: [2600, 4200], waver: [11, 2.8],
        rise: 0.03, fall: 0.16 },
    ],
    // A sigh, all the way down.
    sad: [
      { at: 0, len: 1.05, hz: [880, 850, 760, 640, 520, 430], round: 3.8, breath: 0.7, hiss: [2400, 700], waver: [4.6, 1.3],
        rise: 0.2, fall: 0.5 },
    ],
    poke: [
      { at: 0, len: 0.22, hz: [560, 1240, 1050, 1320], round: 3, breath: 0.4, hiss: [1800, 3000], waver: [9, 0.6],
        rise: 0.02, fall: 0.1 },
    ],
  },
  astronaut: {
    ask: [
      blip(0, 1500), crackle(0.05, 0.4, 0.2), hum(0.08, 0.13, [262, 294], "mm", { amp: 0.8 }), hum(0.23, 0.2, [294, 349, 440, 494], "moa"),
      blip(0.46, 2000),
    ],
    done: [
      blip(0, 1500), crackle(0.05, 0.5, 0.18), hum(0.08, 0.14, [330, 392, 370], "mom", { amp: 0.85 }),
      hum(0.25, 0.3, [440, 587, 554, 494], "maom", { fall: 0.12 }), blip(0.58, 2000),
    ],
    alarm: [
      ...again(3, 0.095, blip(0, 1900, 0.9)),
      crackle(0.27, 0.62, 0.5),
      hum(0.3, 0.16, [440, 659, 622], "maa", { round: 0.9, breath: 0.4 }), hum(0.49, 0.27, [494, 740, 831, 847], "maae", { round: 0.9, breath: 0.4, fall: 0.06 }),
      ...again(2, 0.095, blip(0.8, 1900, 0.9)),
    ],
    sad: [
      crackle(0, 0.9, 0.3), hum(0.06, 0.2, [349, 330], "mm", { amp: 0.8 }), hum(0.3, 0.46, [311, 294, 247, 196], "mooum", { fall: 0.22, waver: [4.6, 0.3] }),
    ],
    poke: [hum(0, 0.16, [294, 440, 415], "mam", { rise: 0.01, fall: 0.05 }), blip(0.17, 2000)],
  },
  cloud: {
    level: 0.95,
    ask: [plink(0, 784), plink(0.15, 1175), gust(0.14, 0.42, 500, 1700, 0.34)],
    done: [plink(0, 784, 0.8), plink(0.09, 988, 0.85), plink(0.18, 1175, 0.9), plink(0.28, 1568, 1, 0.13), gust(0.1, 0.6, 900, 1500, 0.14)],
    // Sparks, each higher than the one before, and the crack they were leading up to.
    alarm: [
      ...again(3, 0.14, { at: 0, len: 0.1, amp: 0.9, hz: [233, 277], round: 0.85, breath: 0.35, hiss: [2600, 3600], growl: [68, 0.6],
        rise: 0.003, fall: 0.03 }, 1.25, 1.06),
      { at: 0.43, len: 0.2, amp: 0.85, breath: 1, hiss: [3400, 1500], growl: [37, 0.4], rise: 0.004, fall: 0.14 },
      { at: 0.52, len: 0.42, amp: 0.6, breath: 1, hiss: [1100, 520], growl: [19, 0.6], rise: 0.05, fall: 0.32 },
    ],
    // It drizzles, every drop a little lower.
    sad: [
      plink(0, 988, 0.9), plink(0.17, 831, 0.9), plink(0.36, 698, 0.9), plink(0.58, 523, 1, 0.09), gust(0, 0.95, 2600, 1900, 0.13),
    ],
    poke: [plink(0, 1319, 1, 0.045), gust(0.02, 0.12, 900, 2000, 0.25)],
  },
  // A watchman's bell on a ring, and the flame that breathes under it.
  lantern: {
    ask: [flare(0, 0.3, 420, 900, 0.32), ...bell(0.05, 622, 0.8, 0.13), ...bell(0.24, 932, 1, 0.2)],
    done: [
      ...bell(0, 622, 0.75, 0.13), ...bell(0.14, 784, 0.8, 0.14), ...bell(0.29, 1245, 1, 0.26),
      flare(0.42, 0.55, 700, 260, 0.26),
    ],
    alarm: [
      flare(0, 0.62, 500, 1700, 0.55),
      ...[0, 1, 2, 3, 4, 5].flatMap((i) => bell(i * 0.105, (i % 2 ? 1175 : 988) * 1.04 ** i, 0.8 + 0.05 * i, 0.075)),
    ],
    sad: [...bell(0, 523, 0.8, 0.17), ...bell(0.25, 392, 1, 0.26), flare(0.3, 0.5, 520, 210, 0.3)],
    poke: [...bell(0, 1109, 1, 0.06), flare(0.015, 0.16, 800, 420, 0.3)],
  },
  // Beads on a string that touch. When something is dangerous the glass itself sings, as one does under a wet finger.
  nazar: {
    level: 0.8,
    ask: [...clink(0, 1976, 0.6, 0.03), ...clink(0.075, 2093, 0.7, 0.035), ...clink(0.2, 2960, 1, 0.1)],
    done: [
      ...clink(0, 1976, 0.7), ...clink(0.075, 2349, 0.75), ...clink(0.15, 2794, 0.8), ...clink(0.235, 3520, 1, 0.15),
      ...clink(0.31, 2349, 0.35, 0.04),
    ],
    alarm: [
      { at: 0, len: 0.74, hz: [1245, 1319, 1568, 1865, 2093], round: 3.4, breath: 0.05, hiss: [3200, 5200], waver: [13, 0.55],
        rise: 0.1, fall: 0.14 },
      ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => clink(0.04 + i * 0.082, 2489 * 1.045 ** i, 0.5 + 0.05 * i, 0.03)),
    ],
    sad: [
      ...clink(0, 1976, 0.8, 0.07),
      { at: 0.1, len: 0.62, hz: [1319, 1245, 1047, 831], amp: 0.8, round: 3.6, waver: [5.5, 0.4], rise: 0.07, fall: 0.34 },
    ],
    poke: [...clink(0, 2637, 1, 0.03), ...clink(0.06, 3136, 0.8, 0.035)],
  },
  // Its own thorns, plucked like the tongues of a thumb piano; for danger all of them rattle.
  cactus: {
    ask: [...pluck(0, 392, 392, 0.8), ...pluck(0.13, 494, 494, 0.85), ...pluck(0.29, 587, 740, 1, 0.09)],
    done: [
      ...pluck(0, 392, 392, 0.75, 0.05), ...pluck(0.09, 494, 494, 0.8, 0.05), ...pluck(0.18, 587, 587, 0.85, 0.05),
      ...pluck(0.29, 784, 784, 1, 0.12), ...pluck(0.43, 392, 392, 0.5, 0.1),
    ],
    alarm: [
      { at: 0, len: 0.68, amp: 0.62, breath: 1, hiss: [2400, 6200], growl: [31, 0.95], rise: 0.12, fall: 0.09 },
      ...[0, 1, 2, 3, 4, 5].flatMap((i) => pluck(0.02 + i * 0.1, 294 * 1.12 ** i, 294 * 1.2 ** i, 0.7 + 0.06 * i, 0.045)),
    ],
    sad: [...pluck(0, 330, 311, 0.85, 0.09), ...pluck(0.2, 294, 262, 0.9, 0.1), ...pluck(0.44, 247, 185, 1, 0.15)],
    poke: [...pluck(0, 659, 523, 1, 0.045), ...pluck(0.055, 880, 831, 0.5, 0.03)],
  },
  // Under a cap, with its mouth shut: it hums what it has to say, and puffs.
  mushroom: {
    ask: [poff(0, 0.35, 0.08), murmur(0.06, 0.42, [233, 220, 262, 349, 415])],
    done: [murmur(0, 0.17, [262, 294, 277], 0.8), murmur(0.2, 0.5, [349, 440, 415, 392, 349]), poff(0.62, 0.4, 0.16)],
    alarm: [
      ...[0, 1, 2, 3].flatMap((i) => [
        poff(i * 0.17, 0.75, 0.05),
        murmur(0.012 + i * 0.17, 0.13, [330 * 1.13 ** i, 415 * 1.13 ** i, 392 * 1.13 ** i], 0.85 + 0.06 * i, { mouth: ["mom", 1.05], growl: [38, 0.4], round: 1 }),
      ]),
    ],
    sad: [murmur(0, 0.86, [311, 294, 262, 220, 175], 1, { waver: [4.6, 0.34], fall: 0.42 }), poff(0.7, 0.3, 0.2)],
    poke: [murmur(0, 0.14, [294, 440, 370], 1, { mouth: ["mom", 1], rise: 0.012, fall: 0.06 }), poff(0.1, 0.45, 0.08)],
  },
  goldfish: {
    // Bubbles: two that ask, a string of them for what is done, a burst of small ones, one that sinks, and a pop.
    ask: [bubble(0, 660, 0.8, 0.1), bubble(0.15, 1047, 1, 0.14)],
    done: [bubble(0, 587, 0.7, 0.09), bubble(0.1, 740, 0.8, 0.09), bubble(0.2, 932, 0.9, 0.09), bubble(0.33, 1245, 1, 0.16)],
    alarm: [...again(7, 0.082, bubble(0, 1320, 0.9, 0.07), 1.035, 1.03), poff(0.56, 0.45, 0.16)],
    sad: [bubble(0, 494, 0.8, 0.17), bubble(0.32, 349, 0.7, 0.24)],
    poke: [bubble(0, 988, 1, 0.075)],
  },
  paperboat: {
    // Paper that is folded and snaps straight, and the drop of water under it.
    ask: [rustle(0, 0.06, 0.6), bubble(0.1, 587, 0.85, 0.12), bubble(0.25, 880, 1, 0.15)],
    done: [rustle(0, 0.05, 0.6), rustle(0.09, 0.05, 0.7, 6400), bubble(0.19, 523, 0.8), bubble(0.3, 698, 0.9), bubble(0.41, 1047, 1, 0.16)],
    alarm: [...again(5, 0.105, rustle(0, 0.085, 0.9, 4400), 1.07, 1.03), gust(0.5, 0.26, 6000, 2200, 0.5)],
    sad: [gust(0, 0.46, 3000, 900, 0.5, { growl: [19, 0.5] }), bubble(0.4, 330, 0.75, 0.2)],
    poke: [rustle(0, 0.055, 1, 5800), bubble(0.05, 740, 0.5, 0.07)],
  },
  squirrel: {
    // It chatters: in short bursts, and up at the end when it asks; alarmed it scolds, fast and long.
    ask: [chk(0, 2100, 0.7), chk(0.07, 2300, 0.8), { at: 0.17, len: 0.16, hz: [1900, 2500, 3100], round: 2.2, breath: 0.3, rise: 0.01, fall: 0.07 }],
    done: [chk(0, 2200, 0.7), chk(0.065, 2200, 0.8), chk(0.13, 2500, 0.9), { at: 0.23, len: 0.2, hz: [2400, 3300, 2900], round: 2.4, breath: 0.25, rise: 0.012, fall: 0.09 }],
    alarm: [...again(9, 0.062, chk(0, 2700, 0.8), 1.012, 1.02), { at: 0.6, len: 0.14, hz: [3300, 2300], round: 1.5, breath: 0.6, growl: [70, 0.5], rise: 0.004, fall: 0.07 }],
    sad: [{ at: 0, len: 0.34, hz: [2500, 2100, 1700], round: 2.3, breath: 0.35, waver: [9, 0.3], rise: 0.03, fall: 0.16 }, chk(0.4, 1700, 0.5)],
    poke: [chk(0, 2600, 1), chk(0.06, 3000, 0.7)],
  },
  stag: {
    // A young stag's bleat, low and a little through the nose; alarmed, it snorts and barks.
    ask: [{ at: 0, len: 0.36, hz: [247, 277, 311, 392], round: 0.9, mouth: ["mue", 1.04], breath: 0.3, waver: [7, 0.25], rise: 0.03, fall: 0.13 }],
    done: [
      { at: 0, len: 0.15, hz: [233, 262], amp: 0.8, round: 0.9, mouth: ["mu", 1.04], breath: 0.3, rise: 0.02, fall: 0.05 },
      { at: 0.21, len: 0.4, hz: [294, 415, 392, 330], round: 0.8, mouth: ["mee", 1.04], breath: 0.3, waver: [6, 0.35], rise: 0.03, fall: 0.17 },
    ],
    alarm: [
      gust(0, 0.13, 1700, 800, 0.8),
      ...again(2, 0.21, { at: 0.15, len: 0.16, hz: [466, 554, 440, 294], round: 0.8, mouth: ["ao", 0.96], breath: 0.5, growl: [58, 0.45], rise: 0.006, fall: 0.08 }, 1.06),
    ],
    sad: [{ at: 0, len: 0.66, hz: [330, 311, 277, 220], round: 1.1, mouth: ["muuu", 1], breath: 0.25, waver: [5.5, 0.5], rise: 0.09, fall: 0.32 }],
    poke: [{ at: 0, len: 0.14, hz: [392, 523, 370], round: 0.9, mouth: ["e", 1.1], breath: 0.35, rise: 0.01, fall: 0.07 }],
  },
  stork: {
    // It has no voice: it clatters its bill. Slowly up for a question, a roll for what is done, fast and hard for an alarm.
    ask: [...clack(0, 540, 0.7), ...clack(0.12, 640, 0.85), ...clack(0.22, 790, 1)],
    done: [...[0, 1, 2, 3, 4].flatMap((i) => clack(i * 0.072, 600 + 36 * i, 0.66 + 0.07 * i)), ...clack(0.44, 900, 1)],
    alarm: [0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap((i) => clack(i * 0.06, i % 2 ? 1010 : 880, 0.74 + 0.03 * i)),
    sad: [...clack(0, 520, 0.8), ...clack(0.25, 430, 0.68), ...clack(0.58, 360, 0.52)],
    poke: [...clack(0, 830, 1), ...clack(0.07, 940, 0.8)],
  },
  tortoise: {
    // Low and dry, and in no hurry. Alarmed, it hisses as it goes in.
    ask: [murmur(0, 0.46, [110, 117, 139], 1, { mouth: ["mmo", 1.16], waver: [4, 0.2] })],
    done: [murmur(0, 0.22, [123, 131], 0.8, { mouth: ["mm", 1.16] }), murmur(0.3, 0.44, [147, 165, 147], 1, { mouth: ["mmo", 1.16] })],
    alarm: [gust(0, 0.5, 5200, 2600, 0.7, { growl: [29, 0.5] }), murmur(0.42, 0.22, [98, 82], 0.7, { mouth: ["mm", 1.16] })],
    sad: [murmur(0, 0.8, [131, 117, 104, 92], 1, { mouth: ["mmuu", 1.16], waver: [3.4, 0.4], fall: 0.4 })],
    poke: [murmur(0, 0.16, [117, 147, 123], 1, { mouth: ["mo", 1.16], rise: 0.012, fall: 0.07 })],
  },
  tea: {
    // A spoon that asks, tea that is poured, a rattle on the saucer, a drop, a tap.
    ask: [...ting(0, 1175, 0.75, 0.06), ...ting(0.17, 1568, 1, 0.11)],
    done: [
      ...ting(0, 1319, 0.8, 0.06), bubble(0.13, 392, 0.7), bubble(0.21, 466, 0.75), bubble(0.29, 554, 0.8), bubble(0.37, 659, 0.85),
      ...ting(0.47, 1760, 1, 0.13),
    ],
    alarm: [
      gust(0, 0.72, 1900, 4200, 0.5, { growl: [23, 0.6] }),
      ...[0, 1, 2, 3, 4, 5, 6].flatMap((i) => ting(0.03 + i * 0.092, i % 2 ? 1865 : 1661, 0.6 + 0.05 * i, 0.03)),
    ],
    sad: [...ting(0, 988, 0.8, 0.09), bubble(0.26, 330, 0.8, 0.14), { at: 0.42, len: 0.5, hz: [740, 698, 587, 494], amp: 0.7, round: 3.4, waver: [5, 0.3], rise: 0.06, fall: 0.3 }],
    poke: [...ting(0, 1480, 1, 0.04), bubble(0.07, 440, 0.6, 0.09)],
  },
  lokum: {
    // Jelly that is set going: a soft, round note that wobbles to rest, and the puff of sugar it sends up.
    ask: [wobble(0, 0.2, [392, 440], 0.8), wobble(0.22, 0.34, [440, 523, 659])],
    done: [wobble(0, 0.16, [392, 494], 0.8), wobble(0.17, 0.16, [494, 587], 0.85), wobble(0.35, 0.44, [659, 784, 740], 1, { waver: [7, 1.1] }), poff(0.5, 0.3, 0.2)],
    alarm: [...again(4, 0.17, wobble(0, 0.13, [587, 880, 740], 0.9, { waver: [19, 1.6], round: 1.1, rise: 0.008 }), 1.06), poff(0.66, 0.5, 0.12)],
    sad: [wobble(0, 0.8, [494, 466, 392, 311], 1, { waver: [5, 1.3], fall: 0.4 })],
    poke: [wobble(0, 0.17, [466, 740, 587], 1, { waver: [15, 1.4], rise: 0.008, fall: 0.07 }), poff(0.05, 0.4, 0.09)],
  },
  balloon: {
    // Its burner, which roars before anything happens, and a round, open voice that goes up as it does.
    ask: [flare(0, 0.16, 500, 950, 0.3), hum(0.12, 0.2, [392, 494], "mo"), hum(0.34, 0.34, [494, 659, 784], "mo")],
    done: [flare(0, 0.32, 420, 1150, 0.42), hum(0.14, 0.18, [523, 659], "mo"), hum(0.34, 0.5, [784, 988, 880], "mo")],
    alarm: [...again(3, 0.22, flare(0, 0.17, 700, 1700, 0.62), 1.08), hum(0.08, 0.62, [880, 660, 880, 660, 880], "mo")],
    sad: [hum(0, 0.7, [494, 440, 370, 294], "mo"), gust(0.32, 0.5, 900, 300, 0.24)],
    poke: [flare(0, 0.14, 620, 1350, 0.45), hum(0.05, 0.17, [587, 784], "mo")],
  },
  simit: {
    // A crust that cracks, and a street seller's call: short, sung through the nose, up at the end.
    ask: [rustle(0, 0.05, 0.5, 4200), murmur(0.06, 0.16, [392, 440]), murmur(0.24, 0.26, [440, 587, 659])],
    done: [rustle(0, 0.05, 0.5, 4200), murmur(0.06, 0.13, [440, 494]), murmur(0.2, 0.13, [494, 587]), murmur(0.35, 0.4, [740, 880, 784])],
    alarm: [...again(4, 0.16, chk(0, 1900, 0.9), 1.05), murmur(0.1, 0.5, [784, 587, 784, 587])],
    sad: [murmur(0, 0.66, [440, 415, 349, 294]), rustle(0.5, 0.09, 0.3, 3000)],
    poke: [rustle(0, 0.06, 0.7, 4600), chk(0.05, 2100, 0.7), murmur(0.09, 0.14, [523, 698])],
  },
  bee: {
    // It buzzes: up for a question, three short ones and a long glad one for what is done; angry and high for an alarm, and running down when it is sorry.
    level: 0.9,
    ask: [buzz(0, 0.12, [233, 247], 0.8), buzz(0.16, 0.24, [247, 262, 330])],
    done: [buzz(0, 0.08, [262], 0.75), buzz(0.1, 0.08, [294], 0.8), buzz(0.2, 0.08, [330], 0.85), buzz(0.31, 0.36, [392, 415, 392], 1, { waver: [7, 0.3] })],
    alarm: again(4, 0.17, buzz(0, 0.14, [494, 587, 466], 1, { round: 0.55, growl: [74, 0.6], second: 23 }), 1.04, 1.03),
    sad: [buzz(0, 0.7, [277, 262, 220, 165], 1, { waver: [5, 0.5], fall: 0.34 })],
    poke: [buzz(0, 0.11, [277, 440, 370], 1, { rise: 0.006, fall: 0.05 })],
  },
  seal: {
    // It barks, as seals do on their rocks: up for a question, three and a long glad one for what is done, and a moan when it is sorry.
    ask: [bark(0, 300, 0.8, 0.11), { at: 0.16, len: 0.26, hz: [310, 380, 520], round: 1.1, mouth: ["aou", 1.08], breath: 0.35, growl: [50, 0.35], rise: 0.02, fall: 0.1 }],
    done: [
      bark(0, 320, 0.8, 0.1), bark(0.13, 360, 0.85, 0.1), bark(0.26, 400, 0.9, 0.1),
      { at: 0.4, len: 0.4, hz: [420, 560, 520, 440], round: 1.2, mouth: ["aaou", 1.08], breath: 0.3, growl: [44, 0.3], waver: [6, 0.3], rise: 0.03, fall: 0.2 },
    ],
    alarm: [...again(5, 0.15, bark(0, 470, 1, 0.12), 1.05, 1.03), gust(0.72, 0.16, 2600, 1200, 0.5)],
    sad: [{ at: 0, len: 0.74, hz: [360, 330, 280, 220], round: 1.3, mouth: ["ouuu", 1.08], breath: 0.3, waver: [4.6, 0.5], growl: [30, 0.25], rise: 0.08, fall: 0.36 }],
    poke: [{ at: 0, len: 0.12, hz: [340, 520, 400], round: 1, mouth: ["a", 1.1], breath: 0.4, growl: [60, 0.4], rise: 0.008, fall: 0.06 }],
  },
  hedgehog: {
    // It snuffles: two and a small "mm?" for a question, three and a purr for what is done. Alarmed it huffs and pops, as hedgehogs do.
    ask: [snuff(0, 470, 0.7), snuff(0.1, 520, 0.8), { at: 0.22, len: 0.22, hz: [430, 500, 680], round: 1.6, mouth: ["mu", 1.3], breath: 0.3, rise: 0.02, fall: 0.09 }],
    done: [
      snuff(0, 480, 0.7), snuff(0.09, 540, 0.8), snuff(0.18, 610, 0.9),
      { at: 0.3, len: 0.36, hz: [560, 640, 600, 520], round: 1.5, mouth: ["mum", 1.3], breath: 0.25, growl: [27, 0.45], rise: 0.03, fall: 0.18 },
    ],
    alarm: [gust(0, 0.3, 4600, 2400, 0.8, { growl: [58, 0.6] }), ...again(5, 0.075, { at: 0.3, len: 0.05, hz: [900, 520], amp: 0.9, round: 1.2, breath: 0.8, hiss: [2600, 1400], rise: 0.002, fall: 0.034 }, 1.05, 1.04)],
    sad: [{ at: 0, len: 0.46, hz: [720, 640, 520, 430], round: 2, mouth: ["muu", 1.3], breath: 0.3, waver: [6, 0.4], rise: 0.04, fall: 0.24 }, snuff(0.5, 380, 0.5, 0.09)],
    poke: [{ at: 0, len: 0.1, hz: [600, 980, 760], round: 1.5, mouth: ["mi", 1.3], breath: 0.45, rise: 0.006, fall: 0.05 }],
  },
};

// ── The arithmetic ────────────────────────────────────────────────────────────

const TAU = Math.PI * 2;
/** The voice's shape is worked out once for so many samples (a millisecond). */
const BLOCK = 32;
/** Overtones above this are left out: nobody misses them, and they would fold back. */
const TOP = 12500;

/** Chance, the same every time: a call always sounds like itself. */
function dice(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Chance that wanders: a new aim (-1 to 1) so many times a second, and a smooth way there. */
function wander(chance: () => number, perSecond: number): (sec: number) => number {
  let from = chance() * 2 - 1;
  let to = chance() * 2 - 1;
  let reached = 0;
  return (sec) => {
    const x = sec * perSecond;
    while (x >= reached + 1) {
      reached++;
      from = to;
      to = chance() * 2 - 1;
    }
    const f = x - reached;
    return from + (to - from) * f * f * (3 - 2 * f);
  };
}

/** The value at `t` (0–1) on a smooth line through evenly spread points. */
function along(points: readonly number[], t: number): number {
  if (points.length === 1) return points[0];
  const x = Math.min(0.999999, Math.max(0, t)) * (points.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const p = (k: number) => points[Math.min(points.length - 1, Math.max(0, k))];
  const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}

/** The mouth at `t`: three resonances and how open it is. */
function shapeAt(mouth: string, size: number, t: number): [number, number, number, number] {
  const line = (k: number) => along([...mouth].map((c) => (SHAPES[c] ?? SHAPES.a)[k]), t);
  return [line(0) * size, line(1) * size, line(2) * size, Math.max(0.05, line(3))];
}

/** How much a mouth lets through at `hz`. */
function through(shape: readonly number[], hz: number): number {
  const peak = (at: number, wide: number) => 1 / (1 + ((hz - at) / wide) ** 2);
  return shape[3] * (peak(shape[0], 130) + 0.62 * peak(shape[1], 170) + 0.34 * peak(shape[2], 260) + 0.02);
}

/** A resonance for the breath (a state-variable filter, steady while it moves). */
function resonance() {
  let a = 0;
  let b = 0;
  return (x: number, hz: number, narrow: number) => {
    const g = Math.tan((Math.PI * Math.min(hz, VOICE_RATE * 0.45)) / VOICE_RATE);
    const k = 1 / narrow;
    const v = (g * (x - b) + a) / (1 + g * (g + k));
    const w = b + g * v;
    a = 2 * v - a;
    b = 2 * w - b;
    return v * k;
  };
}

function sing(out: Float32Array, s: Syllable, chance: () => number) {
  const first = Math.floor(s.at * VOICE_RATE);
  const n = Math.floor(s.len * VOICE_RATE);
  const rise = Math.max(0.001, s.rise ?? 0.012);
  const fall = Math.max(0.001, s.fall ?? 0.06);
  const low = s.hz ? Math.min(...s.hz) : 0;
  const count = s.hz ? Math.min(60, Math.max(1, Math.floor(TOP / low))) : 0;
  const now = new Float32Array(count);
  const step = new Float32Array(count);
  const breathing = [resonance(), resonance(), resonance()];
  let phase = 0;
  let other = chance();
  let rough = chance();
  let loud = 0;
  // A throat never holds a pitch, a loudness or a growl exactly, and one that growls least of all.
  const wild = s.growl?.[1] ?? 0;
  const slow = wander(chance, 9);
  const quick = wander(chance, 45);
  const shiver = wander(chance, 28);
  const uneven = wander(chance, 14);
  for (let i = 0; i < n; i += BLOCK) {
    const t = i / n;
    const sec = i / VOICE_RATE;
    const shape = s.mouth ? shapeAt(s.mouth[0], s.mouth[1], t) : null;
    const drift = slow(sec) * (0.12 + wild * 0.5) + quick(sec) * (0.06 + wild * 0.7);
    const waver = s.waver ? Math.sin(TAU * s.waver[0] * sec) * s.waver[1] * Math.min(1, t * 4) : 0;
    const hz = s.hz ? along(s.hz, t) * 2 ** ((waver + drift) / 12) : 0;
    for (let k = 0; k < count; k++) {
      const f = hz * (k + 1);
      const aim = f > TOP ? 0 : (k + 1) ** -(s.round ?? 2) * (shape ? through(shape, f) : 1);
      step[k] = (aim - now[k]) / BLOCK;
      if (i === 0) {
        now[k] = aim;
        step[k] = 0;
      }
    }
    if (s.growl) rough += (s.growl[0] * (1 + 0.45 * uneven(sec)) * BLOCK) / VOICE_RATE;
    const growl = (s.growl ? 1 - wild * (0.5 - 0.5 * Math.cos(TAU * rough)) : 1) * (1 + (0.08 + 0.25 * wild) * shiver(sec));
    const left = (n - i) / VOICE_RATE;
    const inward = Math.min(1, sec / rise);
    const outward = Math.min(1, left / fall);
    const ringing = s.ring ? Math.exp(-sec / s.ring) : 1;
    const aim = (s.amp ?? 1) * growl * ringing * (0.5 - 0.5 * Math.cos(Math.PI * inward)) * outward * outward;
    const louder = (aim - loud) / BLOCK;
    const breath = s.breath ?? 0;
    const hiss = s.hiss ? s.hiss[0] + (s.hiss[1] - s.hiss[0]) * t : 1500;
    for (let j = 0; j < BLOCK && i + j < n; j++) {
      loud += louder;
      phase += hz / VOICE_RATE;
      let v = 0;
      if (count) {
        v = overtones(now, step, phase);
        if (s.second) {
          other += (hz + s.second) / VOICE_RATE;
          v = 0.55 * (v + overtones(now, null, other));
        }
      }
      if (breath > 0) {
        const air = chance() * 2 - 1;
        // Breath comes in puffs with the voice, evenly without one.
        const puff = count ? 0.35 + 0.65 * Math.abs(Math.sin(Math.PI * phase)) : 1;
        const heard = shape
          ? shape[3] * (3.2 * breathing[0](air, shape[0], 4) + 1.9 * breathing[1](air, shape[1], 5) + breathing[2](air, shape[2], 5))
          : 2.6 * breathing[0](air, hiss, 1.6);
        v += heard * puff * breath;
      }
      out[first + i + j] += v * loud;
    }
  }
}

/** The tone and its overtones at one moment; `step` moves their strengths along. */
function overtones(now: Float32Array, step: Float32Array | null, phase: number): number {
  const x = TAU * (phase - Math.floor(phase));
  const twice = 2 * Math.cos(x);
  let before = 0;
  let wave = Math.sin(x);
  let sum = 0;
  for (let k = 0; k < now.length; k++) {
    if (step) now[k] += step[k];
    sum += now[k] * wave;
    const next = twice * wave - before;
    before = wave;
    wave = next;
  }
  return sum;
}

/** How loud a call sounds at its loudest, 0–1: deep notes count for less, as they do to an ear. */
export function loudness(sound: Float32Array): number {
  const keep = Math.exp((-TAU * 600) / VOICE_RATE);
  const span = Math.floor(VOICE_RATE * 0.09);
  let high = 0;
  let last = 0;
  let power = 0;
  let most = 0;
  const past = new Float32Array(span);
  for (let i = 0; i < sound.length; i++) {
    high = keep * (high + sound[i] - last);
    last = sound[i];
    const p = high * high;
    power += p - past[i % span];
    past[i % span] = p;
    if (power > most) most = power;
  }
  return Math.sqrt(most / span);
}

/** How loud every call is made, before a shrill voice's own `level`. */
const LEVEL = 0.2;

/** One call of one mascot: samples between -1 and 1 at `VOICE_RATE`. */
export function renderVoice(theme: MascotTheme, mood: VoiceMood): Float32Array {
  const voice = VOICES[theme] ?? VOICES.owl;
  return made(voice[mood], `${theme} ${mood}`, voice.level);
}

/** The way what it says ends: like a question, like a sentence, or under its breath. */
export type Tune = "up" | "down" | "low";
/** So many of its noises a second, a pause after every second or third as after a word, and no longer than that at a time. */
const TALKS = { every: 0.118, pause: 0.075, most: 2.2, level: 0.42 } as const;

/**
 * It talks, in noises and not in words: the sound it makes when it is poked, cut short and set one after the other with
 * the tune of a sentence. `n` tells one sentence from the next; `seconds`: as long as the words take to come.
 */
export function babble(theme: MascotTheme, seconds: number, tune: Tune, n: number): Float32Array {
  const voice = VOICES[theme] ?? VOICES.owl;
  // What belongs to its first sound: a glass has several notes at once.
  const unit = voice.poke.filter((s) => s.at < 0.05);
  const chance = dice(Math.imul(n + 1, 2654435761) >>> 0);
  const call: Syllable[] = [];
  const long = Math.min(TALKS.most, Math.max(0.3, seconds));
  let word = 2 + Math.floor(chance() * 2);
  for (let at = 0; at < long; ) {
    const through = at / long;
    // Sentences sink a little on their way; a question comes up at its end.
    const sinks = tune === "up" ? (through > 0.72 ? 0.9 + (through - 0.72) * 1.25 : 0.98) : 1.05 - 0.16 * through;
    const high = sinks * (0.93 + chance() * 0.14) * (tune === "low" ? 0.86 : 1);
    const len = 0.07 + chance() * 0.045;
    for (const s of unit) {
      const short = Math.min(s.len, len);
      call.push({ ...s, at: at + s.at, len: short, hz: s.hz?.map((f) => f * high), amp: (s.amp ?? 1) * (0.75 + chance() * 0.25), rise: Math.min(s.rise ?? 0.012, short * 0.25), fall: short * 0.55 });
    }
    at += TALKS.every * (0.9 + chance() * 0.25);
    if (--word <= 0) {
      word = 2 + Math.floor(chance() * 3);
      at += TALKS.pause;
    }
  }
  return made(call, `${theme} ${n}`, (voice.level ?? 1) * TALKS.level * (tune === "low" ? 0.7 : 1));
}

function made(call: Call, seed: string, level = 1): Float32Array {
  const length = Math.max(...call.map((s) => s.at + s.len));
  const out = new Float32Array(Math.ceil(length * VOICE_RATE) + BLOCK);
  const chance = dice([...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261));
  for (const s of call) sing(out, s, chance);
  const gain = (LEVEL * level) / Math.max(1e-6, loudness(out));
  // A peak bends instead of breaking off.
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * gain);
  return out;
}
