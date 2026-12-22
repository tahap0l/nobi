// Mascot palettes are independent of the approval risk colors.
export const MASCOT_THEMES = {
  owl: { tr: "Baykuş", en: "Owl", bg: "", accent: "" },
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
} as const;

export type MascotTheme = keyof typeof MASCOT_THEMES;

export type RGB = readonly [number, number, number];

const WHITE: RGB = [255, 255, 255];
/** The owl's panel and the dashboard's accent: the stylesheet's own defaults (style.css). */
const OWL_PANEL = "#141418";
const OWL_ACCENT = "#aebcff";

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

function mix(a: RGB, b: RGB, t: number): string {
  return toHex(mixRGB(a, b, t));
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

/** `c` at `alpha`, as color-mix(in srgb, c alpha, transparent) does. */
function alpha(c: RGB, a: number): string {
  return `rgba(${c.join(", ")}, ${a})`;
}

/**
 * The island's colours for a mascot theme. Every value is a plain hex or rgba
 * string worked out here: WebKit before Safari 16.2 (macOS 11 and 12 without
 * Safari updates) has no color-mix(), and a background that uses one is
 * dropped there, rows and cards and all (settings-shell#12). The owl keeps
 * the stylesheet's own panel and accent; the derived shades are set for every
 * theme, the owl included.
 */
export function mascotPalette(theme: MascotTheme): Record<string, string> {
  const { bg, accent } = MASCOT_THEMES[theme] ?? MASCOT_THEMES.owl;
  // Unrounded, so the shades below are worked out the way color-mix() would.
  const panel = bg ? mixRGB(parseHex(bg), WHITE, 0.07) : parseHex(OWL_PANEL);
  const panelHex = toHex(panel);
  const tint = parseHex(accent || OWL_ACCENT);
  const surface = mixRGB(panel, tint, 0.06);
  // The pill under the chosen card's tab, opaque so the strip's sheen never
  // lightens it, and that tab's label: the accent, lightened only as far as it
  // takes to read on the pill's lighter end (4.6:1), so it stays the theme's.
  const pillTop = mixRGB(surface, tint, 0.24);
  const label = nudge(tint, WHITE, (c) => contrast(c, pillTop) >= 4.6);
  return {
    "--bg": bg,
    "--panel": bg ? panelHex : "",
    "--card": bg ? panelHex : "",
    "--accent": accent,
    "--accent-soft": accent ? alpha(parseHex(accent), 0.14) : "",
    // A row under the cursor, and the search field while it has the focus.
    "--panel-hover": mix(panel, WHITE, 0.06),
    "--panel-focus": mix(panel, WHITE, 0.03),
    // The dashboard's cards: the panel with a touch of the accent, and the
    // glow the owl's cards carry (the other themes draw their own).
    "--dash-surface": toHex(surface),
    "--dash-pill-top": toHex(pillTop),
    "--dash-pill-bottom": mix(surface, tint, 0.12),
    "--dash-accent-text": toHex(label),
    "--dash-glow": alpha(tint, 0.17),
    // The accent's own shades, for style.css's stand-ins where color-mix() is
    // missing: tints (rgba(var(--dash-accent-rgb), a)), today in the calendar,
    // the weekend's weekday names.
    "--dash-accent-rgb": tint.join(", "),
    "--dash-accent-light": mix(tint, WHITE, 18 / 118),
    "--dash-weekday": mix(parseHex("#c7c7d3"), tint, 0.6),
  };
}

export function applyMascotPalette(theme: MascotTheme): void {
  const style = document.documentElement.style;
  for (const [key, value] of Object.entries(mascotPalette(theme))) {
    if (value) style.setProperty(key, value);
    else style.removeProperty(key);
  }
}
