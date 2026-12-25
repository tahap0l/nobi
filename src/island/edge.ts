// The folded island's outline is the time left. A request that was set aside waits on the pill, and the line along the
// pill's free edge is what its card has as a ring: whole when it came, shorter from the far end as its time runs out, red
// and beating like a second hand at the last. It is drawn once a second, and only while something waits.

import type { Cling, RiskLevel } from "../core/bridge";
import { DECISION_WINDOW_MS, type Approval } from "../core/state";

const NS = "http://www.w3.org/2000/svg";
/** Half of the line, which runs inside the edge. */
const IN = 1;
/** The last seconds, as on the card. */
const LAST_MS = 20_000;

/**
 * Along the edge that isn't on the screen's own: from the left end to the right one, from the top to the bottom, or, for
 * a pill that floats, all the way round from its top. `r`: its corners.
 */
export function edgePath(w: number, h: number, r: number, cling: Cling): string {
  const [x, y, c] = [w - IN, h - IN, Math.max(0, Math.min(r, w / 2, h / 2) - IN)];
  const turn = (toX: number, toY: number) => `A${c} ${c} 0 0 0 ${toX} ${toY}`;
  const back = (toX: number, toY: number) => `A${c} ${c} 0 0 1 ${toX} ${toY}`;
  switch (cling) {
    case "top": return `M${IN} 0V${y - c}${turn(IN + c, y)}H${x - c}${turn(x, y - c)}V0`;
    case "bottom": return `M${IN} ${h}V${IN + c}${back(IN + c, IN)}H${x - c}${back(x, IN + c)}V${h}`;
    case "left": return `M0 ${IN}H${x - c}${back(x, IN + c)}V${y - c}${back(x - c, y)}H0`;
    case "right": return `M${w} ${IN}H${IN + c}${turn(IN, IN + c)}V${y - c}${turn(IN + c, y)}H${w}`;
    default: return `M${w / 2} ${IN}H${x - c}${back(x, IN + c)}V${y - c}${back(x - c, y)}H${IN + c}${back(IN, y - c)}V${IN + c}${back(IN + c, IN)}Z`;
  }
}

const ORDER: readonly RiskLevel[] = ["low", "medium", "high", "critical"];

/** What the line says of the requests that wait: the worst level among them, and how much is left (0 to 1) of the one that ends first. */
export function edgeOf(waiting: readonly Approval[], now: number): { level: string; left: number; last: boolean } | null {
  if (!waiting.length) return null;
  const ends = Math.min(...waiting.map((a) => a.expiresAt)) - now;
  const worst = Math.max(...waiting.map((a) => (a.kind === "permission" ? ORDER.indexOf(a.risk.level) : -1)));
  return { level: ORDER[worst] ?? "", left: Math.max(0, Math.min(1, ends / DECISION_WINDOW_MS)), last: ends < LAST_MS };
}

export class EdgeClock {
  readonly el = document.createElementNS(NS, "svg");
  private readonly line = document.createElementNS(NS, "path");
  private shape = "";
  private said = "";

  constructor() {
    this.el.id = "edge";
    this.el.setAttribute("aria-hidden", "true");
    this.line.setAttribute("pathLength", "1");
    this.el.append(this.line);
  }

  /** The pill as it is now. */
  fits(w: number, h: number, r: number, cling: Cling) {
    const shape = edgePath(w, h, r, cling);
    if (shape === this.shape) return;
    this.shape = shape;
    this.line.setAttribute("d", shape);
  }

  /** Once a second is enough: `at` is null while there is no pill, or nothing waits on it. */
  shows(at: ReturnType<typeof edgeOf>) {
    const left = at ? (Math.round(at.left * 400) / 400).toFixed(4) : "";
    const said = at ? `${at.level}|${at.last}|${left}` : "";
    if (said === this.said) return;
    this.said = said;
    this.el.toggleAttribute("data-on", !!at);
    if (!at) return;
    this.el.dataset.lamp = at.last ? "critical" : at.level || "warm";
    this.el.toggleAttribute("data-last", at.last);
    this.line.setAttribute("stroke-dasharray", `${left} 2`);
  }
}
