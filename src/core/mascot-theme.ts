// Mascot palettes are independent of the approval risk colors.
export const MASCOT_THEMES = {
  owl: { tr: "Baykuş", en: "Owl", bg: "#17130c", accent: "#ffb454" },
  wolf: { tr: "Kurt", en: "Wolf", bg: "#16191e", accent: "#b9c7d7" },
  hawk: { tr: "Şahin", en: "Hawk", bg: "#221711", accent: "#eca777" },
  octopus: { tr: "Ahtapot", en: "Octopus", bg: "#20182c", accent: "#61ddcb" },
  lion: { tr: "Aslan", en: "Lion", bg: "#251b10", accent: "#ffc775" },
  canary: { tr: "Kanarya", en: "Canary", bg: "#1d1e17", accent: "#f1e465" },
  eagle: { tr: "Kartal", en: "Eagle", bg: "#121e30", accent: "#a0d5ff" },
  fox: { tr: "Tilki", en: "Fox", bg: "#23150f", accent: "#ffad7d" },
  kangal: { tr: "Kangal", en: "Kangal", bg: "#1f1a14", accent: "#f0cf9b" },
  vancat: { tr: "Van kedisi", en: "Van cat", bg: "#171a22", accent: "#9fd0ff" },
  panda: { tr: "Panda", en: "Panda", bg: "#141915", accent: "#a5e3a0" },
  penguin: { tr: "Penguen", en: "Penguin", bg: "#111a26", accent: "#ffc36b" },
  dragon: { tr: "Ejderha", en: "Dragon", bg: "#0f1f1c", accent: "#7be8b6" },
  chameleon: { tr: "Bukalemun", en: "Chameleon", bg: "#16200f", accent: "#c3ea6c" },
  robot: { tr: "Robot", en: "Robot", bg: "#0b2830", accent: "#6fd3e6" },
  ghost: { tr: "Hayalet", en: "Ghost", bg: "#1b2a27", accent: "#c4f5e2" },
  astronaut: { tr: "Astronot", en: "Astronaut", bg: "#2a1719", accent: "#ff9b8a" },
  cloud: { tr: "Bulut", en: "Cloud", bg: "#0d2647", accent: "#7fb6ff" },
  lantern: { tr: "Fener", en: "Lantern", bg: "#2b1c00", accent: "#ffc814" },
  nazar: { tr: "Nazar boncuğu", en: "Evil eye bead", bg: "#0a1230", accent: "#7a98ff" },
  cactus: { tr: "Kaktüs", en: "Cactus", bg: "#0c2b0c", accent: "#79c94f" },
  mushroom: { tr: "Mantar", en: "Mushroom", bg: "#2a1022", accent: "#d98ac0" },
  tea: { tr: "Çay bardağı", en: "Tea glass", bg: "#2b100a", accent: "#ff9a55" },
  stag: { tr: "Geyik", en: "Stag", bg: "#231a12", accent: "#e8b987" },
  paperboat: { tr: "Kâğıt gemi", en: "Paper boat", bg: "#0b1a2e", accent: "#8ec5ff" },
  stork: { tr: "Leylek", en: "Stork", bg: "#161b2b", accent: "#ff8468" },
  goldfish: { tr: "Japon balığı", en: "Goldfish", bg: "#07242b", accent: "#5cd6cd" },
  tortoise: { tr: "Tosbağa", en: "Tortoise", bg: "#171d0e", accent: "#c8b860" },
  squirrel: { tr: "Sincap", en: "Squirrel", bg: "#27130b", accent: "#f28a50" },
  phoenix: { tr: "Zümrüdüanka", en: "Phoenix", bg: "#2a0a0c", accent: "#ffb648" },
  lokum: { tr: "Lokum", en: "Turkish delight", bg: "#2b0f1e", accent: "#ff9ec4" },
  balloon: { tr: "Kapadokya balonu", en: "Hot-air balloon", bg: "#2b1408", accent: "#ffa24d" },
  simit: { tr: "Simit", en: "Simit", bg: "#2a1808", accent: "#f0ab5c" },
  hedgehog: { tr: "Kirpi", en: "Hedgehog", bg: "#1e1812", accent: "#dcb892" },
  seal: { tr: "Akdeniz foku", en: "Monk seal", bg: "#0d2030", accent: "#8fd2ee" },
  bee: { tr: "Arı", en: "Honey bee", bg: "#241b04", accent: "#ffcb3d" },
} as const;

export type MascotTheme = keyof typeof MASCOT_THEMES;

/** The animals, who were here first. Whoever is not on this list is something else: a lantern, a cactus… */
const ANIMALS: ReadonlySet<MascotTheme> = new Set<MascotTheme>([
  "owl", "wolf", "hawk", "octopus", "lion", "canary", "eagle", "fox", "kangal", "vancat", "panda", "penguin", "dragon", "chameleon",
  "stag", "stork", "goldfish", "tortoise", "squirrel", "phoenix",
  "hedgehog",
  "seal",
  "bee",
]);

export type MascotKind = "animals" | "others";

const everybody = Object.keys(MASCOT_THEMES) as MascotTheme[];
/** Everybody, in the two groups they are chosen from; in each, in the order above. */
export const MASCOT_KINDS: readonly (readonly [MascotKind, readonly MascotTheme[]])[] = [
  ["animals", everybody.filter((theme) => ANIMALS.has(theme))],
  ["others", everybody.filter((theme) => !ANIMALS.has(theme))],
];

export type RGB = readonly [number, number, number];

const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];
/** What night and day are made of before a mascot's colour is in them (tones.css). */
const NIGHT = { bg: "#050609", page: "#07080c", panel: "#11131a", over: "#171922" };
const DAY = { bg: "#fbfcff", page: "#f1f3f8", panel: "#eef1f9", over: "#ffffff" };

function parseHex(hex: string): RGB {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as unknown as RGB;
}

function toHex(c: RGB): string {
  return `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
}

/** `b` mixed into `a` by `t` (0 = a, 1 = b) in sRGB, as color-mix(in srgb, a, b t) does. */
function mixRGB(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function luminance(c: RGB): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two colours. */
export function contrast(a: RGB, b: RGB): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Moves `c` toward `to` in small steps until `ok` holds (or it gets there). */
export function nudge(c: RGB, to: RGB, ok: (c: RGB) => boolean): RGB {
  let out = c;
  for (let i = 0; i < 40 && !ok(out); i++) out = mixRGB(c, to, (i + 1) / 40);
  return out;
}

/** Darkens `c` until `ok` holds, keeping its hue and its strength: black mixed in would turn amber into mud. */
function deepen(c: RGB, ok: (c: RGB) => boolean): RGB {
  const [r, g, b] = c.map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let light = (max + min) / 2;
  const hue = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const strength = Math.min(1, (d / (1 - Math.abs(2 * light - 1) || 1)) * 1.1);
  const at = (l: number): RGB => {
    const a = strength * Math.min(l, 1 - l);
    const part = (n: number) => {
      const k = (n + hue * 2) % 12;
      return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    };
    return [part(0), part(8), part(4)];
  };
  let out = c;
  while (light > 0.02 && !ok(out)) out = at((light -= 0.01));
  return out;
}

/**
 * A mascot's colours for a window, in either tone: its light on what is chosen
 * and what can be pressed, and a breath of it in the surfaces. Every value is a
 * plain colour worked out here: WebKit before Safari 16.2 (macOS 11 and 12
 * without Safari updates) has no color-mix(), and a background that uses one is
 * dropped there, rows and cards and all.
 */
export function mascotPalette(theme: MascotTheme, tone: "day" | "night"): Record<string, string> {
  const { bg, accent } = MASCOT_THEMES[theme] ?? MASCOT_THEMES.owl;
  const light = parseHex(accent);
  const base = tone === "day" ? DAY : NIGHT;
  const tint = (hex: string, much: number) =>
    mixRGB(parseHex(hex), tone === "day" ? light : parseHex(bg), tone === "day" ? much * 0.12 : much);
  const page = tint(base.page, 0.42);
  // Words and icons in the mascot's colour read on every surface, on a button on
  // a panel too (--raised): by day it is darkened as far as that takes, by night
  // it is light enough already.
  const panel = tint(base.panel, 0.6);
  const button = tone === "day" ? mixRGB(panel, [17, 21, 36], 0.06) : mixRGB(panel, WHITE, 0.08);
  const reads = (c: RGB) => contrast(c, button) >= 4.55;
  const words = tone === "day" ? deepen(light, reads) : nudge(light, WHITE, reads);
  // The light itself, and what is filled with it: by day it shows on white only
  // when the colour has some body.
  const glow = tone === "day" ? deepen(light, (c) => contrast(c, WHITE) >= 1.9) : light;
  const list = (c: RGB) => c.map((v) => Math.round(v)).join(", ");
  return {
    "--bg": toHex(tint(base.bg, 0.3)),
    "--page": toHex(page),
    "--panel": toHex(panel),
    "--over": toHex(tint(base.over, tone === "day" ? 0.15 : 0.5)),
    "--accent": toHex(words),
    "--accent-rgb": list(glow),
    // Words on something filled with the light.
    "--on-accent": toHex(mixRGB(BLACK, glow, 0.08)),
  };
}

export function applyMascotPalette(theme: MascotTheme, tone: "day" | "night"): void {
  const style = document.documentElement.style;
  for (const [key, value] of Object.entries(mascotPalette(theme, tone))) style.setProperty(key, value);
}
