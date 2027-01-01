// The small mascot of a session: in its row, on its page and on the pill.
//
// Its head is painted when what the session does changes, and then stands: with
// thirty sessions there are thirty of them, and drawing each with every frame
// cost more than the big mascot beside them. What asks for the user pulses by
// itself (style.css, `.mini.asks`).

import { drawOwlMini } from "../baykus/mini";
import type { OwlMood } from "../baykus/owl";
import { safely } from "../baykus/safely";
import { recast } from "../baykus/still";
import { asksYou } from "../core/attention";
import { SESSION_QUIET_MS, State, type Session, type SessionState } from "../core/state";
import { h } from "./dom";
import { headOf } from "./heads";

const STATE_MOOD: Record<SessionState, OwlMood> = {
  idle: "idle",
  thinking: "thinking",
  working: "working",
  approval: "approval",
  elsewhere: "question",
  question: "question",
  finished: "finished",
  error: "error",
  ratelimit: "question",
};

/** Working or thinking, but nothing heard for a while (a closed terminal, a hung tool). */
export function isStale(session: Session, now: number): boolean {
  const active = session.state === "working" || session.state === "thinking";
  return active && now - session.lastEventAt >= SESSION_QUIET_MS;
}

/** The mascot of one session: asleep while paused, calm once the session went quiet. */
export function sessionMood(session: Session, now: number): OwlMood {
  // It sleeps until its plan's limit resets, and goes on by itself then.
  if (State.paused || (session.state === "ratelimit" && session.limit?.goesOn)) return "sleeping";
  return isStale(session, now) ? "idle" : STATE_MOOD[session.state];
}

interface Mini {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  session: Session;
  size: number;
  /** What it was last painted for. */
  key: string;
  /** It has been in the document: one that no longer is has been dropped. */
  placed: boolean;
}

const minis = new Set<Mini>();
/** What a session's small head has hopped for: once for every time it finishes, whatever row it stands in then. */
const hopped = new WeakMap<Session, number>();

/** A session's mascot, `size` px across. */
export function mini(session: Session, size: number): HTMLElement {
  const canvas = h("canvas", { class: "mini-owl", "aria-hidden": "true" });
  canvas.style.width = canvas.style.height = `${size}px`;
  const el = h("span", { class: "mini" }, canvas);
  const m: Mini = { el, canvas, session, size, key: "", placed: false };
  minis.add(m);
  // A graphics driver that starts anew leaves canvases empty, and nothing here draws by itself.
  canvas.addEventListener("contextrestored", () => {
    m.key = "";
    paint(m, Date.now());
  });
  paint(m, Date.now());
  recast(canvas, () => {
    m.key = "";
    paint(m, Date.now());
  });
  return el;
}

function paint(m: Mini, now: number): void {
  const { session: s, size, canvas, el } = m;
  const mood = sessionMood(s, now);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const theme = headOf(s);
  const key = `${mood}|${theme}|${s.accent}|${dpr}`;
  if (key !== m.key) {
    m.key = key;
    canvas.width = canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      safely(canvas, () => {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size, size);
        drawOwlMini(ctx, size / 2, size / 2, size, mood, s.accent, 0, theme);
      });
    }
  }
  // A question at the end of a turn calls until it has been read.
  el.classList.toggle("asks", mood === "approval" || (mood === "question" && (s.fresh || !asksYou(s))));
  // Something came of it that the user hasn't looked at: on the pill it gives a hop as that is new, and only then.
  const fresh = s.fresh && !State.paused;
  if (fresh && !el.classList.contains("fresh")) {
    el.classList.toggle("hops", hopped.get(s) !== s.stateSince);
    hopped.set(s, s.stateSince);
  }
  el.classList.toggle("fresh", fresh);
}

/** Paints the ones whose session does something else now; forgets those that are gone. */
export function syncMinis(): void {
  const now = Date.now();
  for (const m of minis) {
    if (m.canvas.isConnected) m.placed = true;
    // Built but not in the document yet is fine; one that was taken out is not coming back.
    else if (m.placed) {
      minis.delete(m);
      continue;
    }
    paint(m, now);
  }
}
