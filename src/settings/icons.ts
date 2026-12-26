// Line icons for the settings window, drawn here (24×24, stroked) so nothing is
// borrowed. Built with createElementNS — never from markup strings.

import large from "../../src-tauri/icons/128x128@2x.png";
import small from "../../src-tauri/icons/32x32.png";
import { h } from "../ui/dom";

const NS = "http://www.w3.org/2000/svg";

type Shape =
  | { d: string; fill?: boolean }
  | { c: [number, number, number]; fill?: boolean }
  | { r: [number, number, number, number, number] };

const ICONS = {
  genel: [
    { d: "M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" },
    { c: [15, 6, 2] },
    { c: [9, 12, 2] },
    { c: [17, 18, 2] },
  ],
  claude: [{ r: [3, 4.5, 18, 15, 3] }, { d: "M7.5 9.5l3 2.5-3 2.5M12.5 15H16.5" }],
  agents: [{ c: [8, 8, 3] }, { c: [16, 8, 3] }, { c: [12, 16, 3] }, { d: "M5.5 13.5l3-3M15.5 10.5l1.8 3M10.5 16h3" }],
  prompts: [{ d: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z" }],
  guvenlik: [
    { d: "M12 3l7.5 3v5.2c0 4.4-3.1 8.2-7.5 9.8-4.4-1.6-7.5-5.4-7.5-9.8V6L12 3z" },
    { d: "M9 12l2.2 2.2L15.5 10" },
  ],
  kurallar: [{ d: "M10 6.5h10M10 12h10M10 17.5h10M4 6.5l1.2 1.2L7.5 5.3M4 12l1.2 1.2L7.5 10.8M4.5 17.5h2" }],
  bildirimler: [{ d: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5zM10 20.5a2 2 0 0 0 4 0" }],
  gecmis: [{ c: [12, 12, 8.5] }, { d: "M12 7.5V12l3 2" }],
  hakkinda: [{ c: [12, 12, 8.5] }, { d: "M12 11v5.5M12 7.8v.2" }],
  close: [{ d: "M6.5 6.5l11 11M17.5 6.5l-11 11" }],
  up: [{ d: "M6.5 14.5L12 9l5.5 5.5" }],
  down: [{ d: "M6.5 9.5L12 15l5.5-5.5" }],
  right: [{ d: "M9.5 6.5L15 12l-5.5 5.5" }],
  left: [{ d: "M14.5 6.5L9 12l5.5 5.5" }],
  edit: [{ d: "M4.5 19.5h4L19 9l-4-4L4.5 15.5v4zM13 7l4 4" }],
  user: [{ c: [12, 8, 3.8] }, { d: "M4.8 19.5c.9-3.4 3.8-5 7.2-5s6.3 1.6 7.2 5" }],
  trash: [{ d: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10.2 10.5v5.5M13.8 10.5v5.5" }],
  plus: [{ d: "M12 5v14M5 12h14" }],
  play: [{ d: "M8.5 6v12l9.5-6-9.5-6z", fill: true }],
  pause: [{ d: "M9 6.5v11M15 6.5v11" }],
  lock: [{ r: [5, 10.5, 14, 9.5, 2.2] }, { d: "M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" }],
  check: [{ d: "M5 12.5l4.5 4.5L19 7.5" }],
  cross: [{ d: "M7 7l10 10M17 7L7 17" }],
  /** Done in part. */
  part: [{ c: [12, 12, 6.5] }, { d: "M12 5.5a6.5 6.5 0 0 1 0 13z", fill: true }],
  warn: [{ d: "M12 4.5l8.5 15h-17L12 4.5zM12 10v4.5M12 17v.2" }],
  folder: [{ d: "M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-9.5z" }],
  file: [{ d: "M6.5 3.5h7l4 4v13h-11v-17zM13.5 3.5v4h4" }],
  download: [{ d: "M12 4.5v10M7.5 10.5l4.5 4.5 4.5-4.5M5 19.5h14" }],
  upload: [{ d: "M12 19.5v-10M7.5 13.5L12 9l4.5 4.5M5 4.5h14" }],
  reset: [{ d: "M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4.5H9" }],
  undo: [{ d: "M9 14.5L4.5 10 9 5.5M4.5 10h9.5a5 5 0 0 1 0 10h-3" }],
  search: [{ c: [10.5, 10.5, 6] }, { d: "M15 15l4.5 4.5" }],
  moon: [{ d: "M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z" }],
  mic: [{ r: [9, 3, 6, 11, 3] }, { d: "M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" }],
  phone: [{ r: [7, 3, 10, 18, 2.4] }, { d: "M11 17.8h2" }],
  keyboard: [{ r: [3, 6.5, 18, 11, 2.2] }, { d: "M7 10.5h.2M10.5 10.5h.2M14 10.5h.2M17 10.5h.2M8 14h8" }],
  pulse: [{ d: "M3 12h4l2.5-6 5 12 2.5-6h4" }],
  sparkle: [
    {
      d: "M12 4l1.7 4.3L18 10l-4.3 1.7L12 16l-1.7-4.3L6 10l4.3-1.7L12 4zM18 16l.7 1.3L20 18l-1.3.7L18 20l-.7-1.3L16 18l1.3-.7L18 16z",
    },
  ],
  wave: [{ d: "M3.5 10.5v3M7.75 7v10M12 4v16M16.25 7.5v9M20.5 10.5v3" }],
  speaker: [{ d: "M4.5 9.5h3.5L13 5.5v13l-5-4H4.5v-5zM16.5 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" }],
  mute: [{ d: "M4.5 9.5h3.5L13 5.5v13l-5-4H4.5v-5zM16.5 9.5l5 5M21.5 9.5l-5 5" }],
  eye: [{ d: "M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" }, { c: [12, 12, 2.8] }],
  wifiOff: [{ d: "M3 3l18 18M8.5 16a5 5 0 0 1 7 0M5 12.5a10 10 0 0 1 4-2.3M19 12.5a10 10 0 0 0-3.2-2M12 19.5v.2" }],
  key: [{ c: [8, 15, 3.5] }, { d: "M10.5 12.5L19 4M15.5 7.5l2.5 2.5M17.5 5.5l2 2" }],
  chart: [{ d: "M4.5 19.5h15M7.5 16.5v-5M12 16.5V7M16.5 16.5v-8" }],
  filter: [{ d: "M4 5.5h16l-6 7.5v5l-4 1.5v-6.5L4 5.5z" }],
  copy: [
    { r: [8.5, 8.5, 11, 11, 2] },
    { d: "M15.5 8.5V5.5a1.5 1.5 0 0 0-1.5-1.5H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5h3" },
  ],
  globe: [
    { c: [12, 12, 8.5] },
    { d: "M3.5 12h17M12 3.5c2.4 2.3 3.6 5.1 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.1-3.6-8.5s1.2-6.2 3.6-8.5z" },
  ],
  cursor: [{ d: "M6.5 3.5v14.2l3.9-3.7 2.6 6 2.6-1.1-2.6-5.9 5.4-.3L6.5 3.5z" }],
  hand: [
    {
      d: "M8 12.5V6a1.5 1.5 0 0 1 3 0v5.5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6 7-2.5 0-4-1.2-5.2-3.2L3.5 13a1.5 1.5 0 0 1 2.4-1.7L8 13.5",
    },
  ],
  /** Appearance: a painter's palette. */
  palette: [
    {
      d: "M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.9-.8 1.9-1.8 0-1-.9-1.4-.9-2.4 0-.9.7-1.5 1.6-1.5h2c2.2 0 3.9-1.7 3.9-3.9C20.5 7 16.7 3.5 12 3.5z",
    },
    { c: [7.6, 11.6, 1.15], fill: true },
    { c: [9.8, 7.7, 1.15], fill: true },
    { c: [14.4, 7.6, 1.15], fill: true },
  ],
  /** The desktop mascot: the owl's face, its ears up. */
  mascot: [
    { d: "M12 7.5c1.5-.1 2.9-.2 4.3 0L18.7 3.4c1 1.8 1.6 4 1.8 6.2.5 1.8.7 3.8.3 5.7-.6 3.4-4 5.2-8.8 5.2s-8.2-1.8-8.8-5.2c-.4-1.9-.2-3.9.3-5.7.2-2.2.8-4.4 1.8-6.2L7.7 7.5c1.4-.2 2.8-.1 4.3 0z" },
    { c: [8.4, 13.2, 2.2] },
    { c: [15.6, 13.2, 2.2] },
    { d: "M11 16.2h2L12 17.8z", fill: true },
  ],
  /** Island widgets: four tiles. */
  widgets: [{ r: [4, 4, 7, 7, 2] }, { r: [13, 4, 7, 7, 2] }, { r: [4, 13, 7, 7, 2] }, { r: [13, 13, 7, 7, 2] }],
  /** The cards, one by one. */
  music: [{ d: "M9 17.5V5.5l11-2v12" }, { c: [6.5, 17.5, 2.5] }, { c: [17.5, 15.5, 2.5] }],
  day: [{ d: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" }],
  sun: [{ c: [12, 12, 4] }, { d: "M12 3v2M12 19v2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M3 12h2M19 12h2M5.6 18.4 7 17M17 7l1.4-1.4" }],
  timer: [{ c: [12, 13.5, 7.5] }, { d: "M12 9.5v4l2.5 1.5M9.5 3h5" }],
  /** The assistant: a speech bubble. */
  assistant: [
    {
      d: "M5.5 5h13A1.5 1.5 0 0 1 20 6.5v8a1.5 1.5 0 0 1-1.5 1.5H11l-4.5 3.5V16h-1A1.5 1.5 0 0 1 4 14.5v-8A1.5 1.5 0 0 1 5.5 5zM8 9.5h8M8 12.5h5",
    },
  ],
  /** The island: a screen with the pill at its top edge. */
  island: [{ r: [3, 4.5, 18, 15, 2.5] }, { r: [8.5, 6.8, 7, 3.2, 1.6] }],
  /** Sessions: a list of rows. */
  sessions: [
    { d: "M9.5 7h10.5M9.5 12h10.5M9.5 17h10.5" },
    { c: [5.2, 7, 1.2], fill: true },
    { c: [5.2, 12, 1.2], fill: true },
    { c: [5.2, 17, 1.2], fill: true },
  ],
  /** Claude's questions and plans. */
  question: [{ c: [12, 12, 8.5] }, { d: "M9.7 9.6a2.4 2.4 0 1 1 3.5 2.1c-.8.4-1.2 1-1.2 1.8v.4M12 16.6v.2" }],
  /** A model that runs on this computer. */
  chip: [
    { r: [6.5, 6.5, 11, 11, 2] },
    { r: [9.5, 9.5, 5, 5, 1] },
    { d: "M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3" },
  ],
  /** Opens outside the app (a browser). */
  external: [
    { d: "M13.5 4.5h6v6M19.5 4.5l-8 8M17.5 13.5v5A1.5 1.5 0 0 1 16 20H6a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 6 6.5h5" },
  ],
  /** Startup. */
  power: [{ d: "M12 3.5v7.5M7.3 6.3a7.5 7.5 0 1 0 9.4 0" }],
} satisfies Record<string, Shape[]>;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, size = 18, cls = ""): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", `ico${cls ? ` ${cls}` : ""}`);
  for (const s of ICONS[name] as Shape[]) {
    let el: SVGElement;
    if ("d" in s) {
      el = document.createElementNS(NS, "path");
      el.setAttribute("d", s.d);
    } else if ("c" in s) {
      el = document.createElementNS(NS, "circle");
      el.setAttribute("cx", String(s.c[0]));
      el.setAttribute("cy", String(s.c[1]));
      el.setAttribute("r", String(s.c[2]));
    } else {
      el = document.createElementNS(NS, "rect");
      const [x, y, w, hh, rx] = s.r;
      el.setAttribute("x", String(x));
      el.setAttribute("y", String(y));
      el.setAttribute("width", String(w));
      el.setAttribute("height", String(hh));
      el.setAttribute("rx", String(rx));
    }
    if ("fill" in s && s.fill) el.setAttribute("fill", "currentColor");
    svg.append(el);
  }
  return svg;
}

/**
 * The app's icon, as the system shows it (src/baykus/app-icon.ts draws it). A
 * small one on an ordinary screen is the closer view, with larger eyes.
 */
export function appIcon(size = 30): HTMLImageElement {
  return h("img", {
    class: "app-icon", src: large, srcset: size <= 32 ? `${small} 1x, ${large} 2x` : undefined, width: size, height: size, alt: "", draggable: "false",
  });
}
