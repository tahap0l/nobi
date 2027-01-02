// The sign of another machine, or of a container: an icon and the name its user calls it by. It is drawn from the name that
// Rust has given the session (core/far.ts) and stands apart from everything a session says of itself.

import type { Far } from "../core/far";
import { h, icon } from "./dom";

/** A server of two units; a box. */
const ICONS: Record<Far["kind"], string> = {
  ssh: "M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01",
  docker: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9",
};

export const farIcon = (far: Far, size: number): SVGSVGElement => icon(ICONS[far.kind], size);

export interface FarMark {
  el: HTMLElement;
  /** `down`: the line to it is down. */
  paint(far: Far | null, down?: boolean): void;
}

export function buildFarMark(size = 11): FarMark {
  const el = h("span", { class: "far-mark", hidden: true });
  let drawn = "";
  return {
    el,
    paint(far, down = false) {
      el.classList.toggle("is-down", down);
      const next = far ? `${far.kind} ${far.name}` : "";
      if (next === drawn) return;
      drawn = next;
      el.hidden = !far;
      el.title = far ? `${far.kind}://${far.name}` : "";
      el.replaceChildren(...(far ? [farIcon(far, size), h("span", { class: "far-name", text: far.name })] : []));
    },
  };
}
