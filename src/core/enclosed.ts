// What goes along with a message to a session that runs (src-tauri/src/enclosed.rs): pictures and files that lie in the
// box on its page, and what the user has done to a picture before it goes: a part of it, and lines drawn on it. What is
// seen of it is what goes along.
//
// Pure: the page that shows it is src/ui/picture.ts.

import type { LaunchFile } from "./launcher";
import { between, closer, grown, isWhole, WHOLE, type Look, type Part, type Point } from "./look";

/** One of them, by its number: where it lies only Rust knows. */
export type Enclosed = LaunchFile;

/** The agents Nobi knows how to tell of a file, as their sessions are called ("" is Claude Code): those it can start (launch/who.rs). */
export const TAKES_FILES: readonly string[] = [
  "", "Codex", "Cursor", "Gemini", "Qwen", "Copilot", "Amp", "OpenCode", "Kilo", "Pi", "Grok", "CodeBuddy", "Vibe", "Command Code", "Goose",
];

export const takesFiles = (agent: string): boolean => TAKES_FILES.includes(agent);

/** A session that runs and can be told of a picture, for the mascot's bubble. */
export interface SendSession {
  id: string;
  /** As the island calls it, and whose it is. */
  name: string;
  agent: string;
}

/** Those, from the message with the facts for small talk (chat-facts.ts), if it is of that shape. */
export function readSessions(raw: string): SendSession[] {
  try {
    const { sessions } = JSON.parse(raw) as { sessions?: unknown };
    const all = Array.isArray(sessions) ? (sessions.slice(0, 20) as (Record<string, unknown> | null)[]) : [];
    return all.filter((one) => ["id", "name", "agent"].every((key) => typeof one?.[key] === "string")) as unknown as SendSession[];
  } catch {
    return [];
  }
}

// ── A picture that is marked ─────────────────────────────────────────────────

/** A line of the pen: where it goes, in parts of the whole picture, and how thick it is, in parts of its width. */
export interface Stroke {
  at: Point[];
  thick: number;
}

type Step = { part: Part } | { stroke: Stroke };

/** What was done to a picture, one thing after the other, so that the last one can be taken back. */
export class Marks {
  private readonly steps: Step[] = [];

  /** What is seen of it. */
  get part(): Part {
    for (let i = this.steps.length - 1; i >= 0; i--) {
      const step = this.steps[i];
      if ("part" in step) return step.part;
    }
    return WHOLE;
  }

  get strokes(): Stroke[] {
    return this.steps.flatMap((step) => ("stroke" in step ? [step.stroke] : []));
  }

  /** It is as it came. */
  get isBare(): boolean {
    return !this.steps.length;
  }

  /** The same again, for somebody who may yet think better of it. */
  copy(): Marks {
    const marks = new Marks();
    marks.steps.push(...this.steps);
    return marks;
  }

  isAs(other: Marks): boolean {
    return this.steps.length === other.steps.length && this.steps.every((step, i) => step === other.steps[i]);
  }

  /** No more of it than what was marked from `a` to `b`, with some room round a small thing. */
  cut(a: Point, b: Point, size: readonly [wide: number, tall: number]): void {
    const now = this.part;
    const mark = grown(between(a, b), size);
    // No further than what was seen of it: nothing comes back by marking less.
    const [x, y] = [Math.max(mark.x, now.x), Math.max(mark.y, now.y)];
    const part = { x, y, w: Math.min(mark.x + mark.w, now.x + now.w) - x, h: Math.min(mark.y + mark.h, now.y + now.h) - y };
    if (part.w > 0 && part.h > 0 && (part.w < now.w || part.h < now.h)) this.steps.push({ part });
  }

  /** Closer to a place, as in the mascot's bubble. `wide`: the whole picture's pixels. */
  closer(at: Point, wide: number): void {
    const part = closer(at, this.part, wide);
    if (part.w < this.part.w) this.steps.push({ part });
  }

  draw(stroke: Stroke): void {
    if (stroke.at.length) this.steps.push({ stroke });
  }

  /** False: there is nothing to take back. */
  undo(): boolean {
    return !!this.steps.pop();
  }
}

/** One that is open large (State.picture). */
export interface OpenPicture {
  /** Whose message it goes along with. */
  session: string;
  /** Its number in the box; null: it isn't in there yet. */
  id: string | null;
  /** Null while it is on its way. */
  img: HTMLImageElement | null;
  marks: Marks;
  /** Why there is none (look.ts). */
  trouble: Look["trouble"];
  /** Of the screen: which display it shows, of so many. */
  display: number;
  displays: number;
  /** The mouse draws. Else it marks a part. */
  pen: boolean;
}

/** A line adds nothing to itself where the hand has hardly moved: so far apart two points are, in parts of the width. */
const APART = 0.0015;

/** The line goes on to `to`. False where that is where it is. */
export function goesOn(stroke: Stroke, to: Point): boolean {
  const last = stroke.at[stroke.at.length - 1];
  if (last && Math.hypot(to[0] - last[0], to[1] - last[1]) < APART) return false;
  stroke.at.push(to);
  return true;
}

/** Red, which most of what is on a screen is not, with a light edge for what is. */
const INK = "#ff2d3f";
const EDGE = "rgba(255, 255, 255, 0.9)";

type Pen = Pick<CanvasRenderingContext2D, "beginPath" | "moveTo" | "lineTo" | "quadraticCurveTo" | "stroke"> & {
  lineCap: CanvasLineCap; lineJoin: CanvasLineJoin; lineWidth: number; strokeStyle: unknown;
};

/**
 * Draws the lines where the picture lies so large at `x`, `y` (`lies` in look.ts): on the page as in what goes along.
 * From the middle of one piece to the middle of the next, so that a quick hand leaves no corners.
 */
export function drawStrokes(ctx: Pen, strokes: readonly Stroke[], on: { x: number; y: number; w: number; h: number }): void {
  ctx.lineCap = ctx.lineJoin = "round";
  for (const { at, thick } of strokes) {
    const points = at.map(([x, y]) => [on.x + x * on.w, on.y + y * on.h] as const);
    for (const [ink, wide] of [[EDGE, 1.7], [INK, 1]] as const) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = thick * on.w * wide;
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      for (let i = 1; i < points.length - 1; i++) {
        const [a, b] = [points[i], points[i + 1]];
        ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      // A press without a way is a dot.
      ctx.lineTo(...points[points.length - 1]);
      ctx.stroke();
    }
  }
}

/** What a picture of the screen is called, for the agent that reads its path. `mime`: what it was saved as. */
export const screenName = (marks: Marks, mime: string): string =>
  `screenshot${marks.strokes.length ? "-marked" : isWhole(marks.part) ? "" : "-part"}.${mime === "image/jpeg" ? "jpg" : "png"}`;
