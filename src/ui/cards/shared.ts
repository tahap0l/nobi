// What the island's cards have in common: their icons, a ring, a small round button.

import { h, icon } from "../dom";

const SVG_NS = "http://www.w3.org/2000/svg";

/** A card, as the row under the sessions shows it (dock.ts). */
export interface Card {
  el: HTMLElement;
  /** Brings it up to date; `shown`: it is open, on an open island. */
  draw(shown: boolean): void;
  /** Asks for what it shows, while it is shown. */
  want?(): void;
  /**
   * The same thing with all the room there is, where it has more to show than a card holds: made when
   * the user first opens it large. It takes the place of the sessions (dock.ts), 498 × 372.
   */
  large?(): Card;
}

const MEDIA_ICONS = {
  previous: "M4 4h2v12H4zm3 6 9-6v12z",
  play: "M6 3.5v13l11-6.5z",
  pause: "M5 4h4v12H5zm6 0h4v12h-4z",
  next: "M4 4l9 6-9 6zm10 0h2v12h-2z",
} as const;
export type MediaIcon = keyof typeof MEDIA_ICONS;

// Stroked 24×24 paths for `icon()`. Drawn here rather than typed as symbol
// characters, whose shape, size and colour depend on the fonts installed.
export const LINE_ICONS = {
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  day: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  timer: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 1.5M9.5 2h5M18.5 5.5l1 1",
  chip: "M8 8h8v8H8zM5 5h14v14H5zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  previous: "M15 18l-6-6 6-6",
  next: "M9 18l6-6-6-6",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  larger: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7",
  smaller: "M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  close: "M18 6 6 18M6 6l12 12",
  shelf: "M3.5 14h4l1.6 2.8h5.8L16.5 14h4v5.5h-17zM7 11V4.5h10V11",
} as const;

/** How far a wheel turns for one percent: a notch is four to seven, by the system. */
const TURN = 15;
/** `then` hears by how many percent the wheel was turned over `el`; up is more. */
export function onTurn(el: HTMLElement, then: (by: number) => void): void {
  let turned = 0;
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    // Some mice count lines, three to a notch.
    turned -= e.deltaMode ? e.deltaY * 34 : e.deltaY;
    const by = Math.trunc(turned / TURN);
    if (!by) return;
    turned -= by * TURN;
    then(by);
  }, { passive: false });
}

/** A filled 20×20 picture: what the player's buttons show. */
export function mediaIcon(name: MediaIcon): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "filled");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", MEDIA_ICONS[name]);
  svg.append(path);
  return svg;
}

/** A ring: a track and an arc, both SVG circles, the arc drawn by dash offset. */
export function ring(size: number, stroke: number, cls: string) {
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("class", `ring ${cls}`);
  svg.setAttribute("aria-hidden", "true");
  const make = (c: string) => {
    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", String(size / 2));
    circle.setAttribute("cy", String(size / 2));
    circle.setAttribute("r", String(r));
    circle.setAttribute("stroke-width", String(stroke));
    circle.setAttribute("class", c);
    return circle;
  };
  const arc = make("ring-arc");
  arc.setAttribute("stroke-dasharray", String(length));
  arc.setAttribute("stroke-dashoffset", String(length));
  svg.append(make("ring-track"), arc);
  let shown = -1;
  return {
    svg,
    /** 0 to 1 */
    set(fraction: number) {
      const f = Math.round(Math.max(0, Math.min(1, fraction)) * 1000) / 1000;
      if (f === shown) return;
      shown = f;
      arc.setAttribute("stroke-dashoffset", String(length * (1 - f)));
    },
  };
}

/** Changes a text only when it is another one. */
export function put(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

/** A small round button with a picture; its name is what it does. */
export function step(path: string, label: string, onclick: () => void, size = 12): HTMLButtonElement {
  return h("button", { type: "button", class: "dash-step", title: label, "aria-label": label, onclick }, icon(path, size));
}

/** A play or pause button whose picture and name follow what a press does next. */
export function toggle(cls: string, press: () => void) {
  const el = h("button", { type: "button", class: cls, onclick: press });
  let shown = "";
  return {
    el,
    set(playing: boolean, label: string) {
      const glyph = playing ? "pause" : "play";
      if (shown !== glyph) {
        shown = glyph;
        el.replaceChildren(mediaIcon(glyph));
      }
      if (el.title !== label) {
        el.title = label;
        el.setAttribute("aria-label", label);
      }
    },
  };
}
