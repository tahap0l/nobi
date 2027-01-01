// A picture on its way to an agent, large: what was just taken of the screen, or what lies in the box on a session's page.
// A mark drawn on it goes closer, and the rest is not seen and not sent; the pen draws on it; the last thing done is taken
// back. What is seen is what goes along (src/core/enclosed.ts).
//
// It has the whole width of the island, and the mascot steps aside for it. It is a view like any other: a request that comes
// takes its place, and finds the user's lines there again when it has been answered.

import { drawStrokes, goesOn, type Marks, type Stroke } from "../core/enclosed";
import { lies, type Part, type Point } from "../core/look";
import { State } from "../core/state";
import { t } from "../i18n/island";
import { HEADER_H, VIEW_GAP } from "../island/layout";
import { h, icon } from "./dom";
import type { ViewHost } from "./views";

/** One the user is at (State.picture). */
export interface OpenPicture {
  /** Whose message it goes along with. */
  session: string;
  /** Its number in the box; null: it isn't in there yet. */
  id: string | null;
  /** Null while it is on its way. */
  img: HTMLImageElement | null;
  marks: Marks;
  /** Why there is none (src/core/look.ts). */
  trouble: "permission" | "refused" | "failed" | null;
  /** Of the screen: which display it shows, of so many. */
  display: number;
  displays: number;
  /** The mouse draws. Else it marks a part. */
  pen: boolean;
}

export interface PictureActions {
  /** Done with it: it goes into the box as it is now. */
  keepPicture(): void;
  /** Away with what was done here; a new one doesn't come into the box at all. */
  leavePicture(): void;
  /** Another look at the screen, at that display. */
  lookAgain(display: number): void;
  /** macOS: opens the page where the user allows it. */
  letLook(): void;
  /** The user draws, right now: nothing else comes up under their hand. */
  drawing(): void;
}

const PEN = "M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14.5 6l3.5 3.5";
const UNDO = "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3";
const DISPLAYS = "M3 5h13v9H3zM7 18h5M19 9h2v9h-9";
const BACK = "M15 18l-6-6 6-6";

/** The room for it under its head: as much as the tallest island leaves (layout.ts CARD_H). */
const TALLEST = 374;
const WIDEST = 628;
/** How thick the pen is, in the page's pixels, whatever is seen of the picture. */
const PEN_PX = 4;
/** A mark this small, in the page's pixels, is a press. */
const PRESS = 9;
/** Going closer takes so long (ms). */
const CLOSER_MS = 180;

/** How large a picture of this shape is shown, in the page's pixels: no larger than it is. */
export function roomFor(wide: number, tall: number): [w: number, h: number] {
  const k = Math.min(WIDEST / wide, TALLEST / tall);
  return [Math.max(1, Math.round(wide * k)), Math.max(1, Math.round(tall * k))];
}

export function buildPicture(actions: PictureActions): ViewHost {
  const name = h("span", { class: "detail-name" });
  const tool = (path: string, label: string, press: () => void) =>
    h("button", { type: "button", class: "btn btn-small btn-ghost", title: label, "aria-label": label, onclick: press }, icon(path, 15));
  const pen = tool(PEN, t("pic.pen"), () => {
    const p = State.picture;
    if (p) p.pen = !p.pen;
    State.notify();
  });
  const undo = tool(UNDO, t("pic.undo"), () => takeBack());
  const other = tool(DISPLAYS, t("pic.display"), () => {
    const p = State.picture;
    if (p) actions.lookAgain((p.display + 1) % p.displays);
  });
  const done = h("button", { type: "button", class: "btn btn-small btn-primary", onclick: () => actions.keepPicture() });
  // The picture lies below, and what is drawn on it above: a line drawn anew with every move costs no more than itself.
  const [base, ink] = [h("canvas"), h("canvas")];
  const why = h("p");
  const allow = h("button", { type: "button", class: "btn btn-small", text: t("pic.allow"), onclick: () => actions.letLook() });
  const trouble = h("div", { class: "pic-trouble", role: "status", hidden: true }, why, allow);
  const frame = h("div", { class: "pic-frame", tabindex: "-1", "data-keys-first": "" }, base, ink, trouble);
  const el = h("div", { class: "view view-picture" },
    h("div", { class: "detail-head" }, h("button", { type: "button", class: "icon-btn", title: t("sd.back"), "aria-label": t("sd.back"), onclick: () => actions.leavePicture() }, icon(BACK, 14)),
      name, h("span", { class: "grow" }), other, undo, pen, done),
    frame);

  let shown: OpenPicture | null = null;
  let drawn: HTMLImageElement | null = null;
  /** What is seen of it just now: on its way to the part that is marked. */
  let seen: Part = { x: 0, y: 0, w: 1, h: 1 };
  let way = 0;
  let box: [number, number] = [WIDEST, 240];
  /** Where the mouse was pressed, and the line it draws from there, or the mark. */
  let from: Point | null = null;
  let line: Stroke | null = null;
  let to: Point | null = null;

  const size = (img: HTMLImageElement): [number, number] => [img.naturalWidth, img.naturalHeight];
  const places = (img: HTMLImageElement) => lies(seen, size(img), box);

  function onto(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
    const k = Math.min(2, window.devicePixelRatio || 1);
    const [w, tall] = [Math.round(box[0] * k), Math.round(box[1] * k)];
    if (canvas.width !== w || canvas.height !== tall) [canvas.width, canvas.height] = [w, tall];
    const ctx = canvas.getContext("2d");
    ctx?.setTransform(k, 0, 0, k, 0, 0);
    ctx?.clearRect(0, 0, ...box);
    return ctx;
  }

  function paint(): void {
    const img = shown?.img;
    const ctx = onto(base);
    if (!img || !ctx) return void onto(ink);
    const on = places(img);
    ctx.save();
    // No more than the part: what lies beside it doesn't go along.
    ctx.beginPath();
    ctx.rect(on.x + seen.x * on.w, on.y + seen.y * on.h, seen.w * on.w, seen.h * on.h);
    ctx.clip();
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, on.x, on.y, on.w, on.h);
    ctx.restore();
    paintInk();
  }

  function paintInk(): void {
    const img = shown?.img;
    const ctx = onto(ink);
    if (!img || !ctx || !shown) return;
    const on = places(img);
    const rect = [on.x + seen.x * on.w, on.y + seen.y * on.h, seen.w * on.w, seen.h * on.h] as const;
    ctx.save();
    ctx.beginPath();
    ctx.rect(...rect);
    ctx.clip();
    drawStrokes(ctx, line ? [...shown.marks.strokes, line] : shown.marks.strokes, on);
    if (from && to && !line) {
      const at = (p: Point) => [on.x + p[0] * on.w, on.y + p[1] * on.h] as const;
      const [a, b] = [at(from), at(to)];
      const mark = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])] as const;
      // Around it the picture is dimmed.
      ctx.fillStyle = "rgba(10, 11, 13, 0.46)";
      ctx.beginPath();
      ctx.rect(...rect);
      ctx.rect(...mark);
      ctx.fill("evenodd");
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(...mark);
    }
    ctx.restore();
  }

  /** Goes to what is marked now. */
  function goes(): void {
    const target = shown?.marks.part;
    window.cancelAnimationFrame(way);
    if (!target) return;
    const before = seen;
    const begun = performance.now();
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const step = () => {
      const x = still ? 1 : Math.min(1, (performance.now() - begun) / CLOSER_MS);
      const e = 1 - (1 - x) ** 3;
      const at = (a: number, b: number) => a + (b - a) * e;
      seen = { x: at(before.x, target.x), y: at(before.y, target.y), w: at(before.w, target.w), h: at(before.h, target.h) };
      paint();
      if (x < 1) way = window.requestAnimationFrame(step);
    };
    step();
  }

  function takeBack(): void {
    if (!shown?.marks.undo()) return;
    goes();
    State.notify();
  }

  /** Where the mouse is on the picture, no further out than what is seen of it. */
  function at(e: PointerEvent): Point {
    const place = frame.getBoundingClientRect();
    const [on, part] = [places(shown!.img!), shown!.marks.part];
    const within = (v: number, low: number, long: number) => Math.min(low + long, Math.max(low, v));
    return [within((e.clientX - place.left - on.x) / on.w, part.x, part.w), within((e.clientY - place.top - on.y) / on.h, part.y, part.h)];
  }

  frame.addEventListener("pointerdown", (e) => {
    if (e.button || !shown?.img || (e.target as Element).closest("button")) return;
    e.preventDefault();
    frame.setPointerCapture?.(e.pointerId);
    from = at(e);
    if (shown.pen) line = { at: [from], thick: PEN_PX / places(shown.img).w };
    actions.drawing();
    paintInk();
  });
  frame.addEventListener("pointermove", (e) => {
    if (!from || !shown?.img) return;
    actions.drawing();
    const moves = e.getCoalescedEvents?.() ?? [];
    for (const one of moves.length ? moves : [e]) {
      if (line) goesOn(line, at(one));
      else to = at(one);
    }
    paintInk();
  });
  const over = (e: PointerEvent, counts: boolean) => {
    if (!from || !shown?.img) return;
    const [a, b, its] = [from, at(e), line];
    [from, to, line] = [null, null, null];
    actions.drawing();
    if (!counts) return paintInk();
    if (its) {
      goesOn(its, b);
      shown.marks.draw(its);
    } else {
      const on = places(shown.img);
      // Whoever only presses wants to see that place closer.
      if (Math.abs(a[0] - b[0]) * on.w < PRESS && Math.abs(a[1] - b[1]) * on.h < PRESS) shown.marks.closer(b, shown.img.naturalWidth);
      else shown.marks.cut(a, b, size(shown.img));
    }
    goes();
    State.notify();
  };
  frame.addEventListener("pointerup", (e) => over(e, true));
  frame.addEventListener("pointercancel", (e) => over(e, false));

  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || !el.isConnected || State.mode !== "expanded" || State.view !== "picture") return;
    const undoes = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z";
    if (e.key === "Escape") actions.leavePicture();
    else if (undoes) takeBack();
    else if (e.key === "Enter" && !(e.target as Element).closest?.("button")) actions.keepPicture();
    else return;
    e.preventDefault();
  });

  return {
    el,
    height: () => HEADER_H + el.offsetHeight + VIEW_GAP,
    sync() {
      const p = State.picture;
      const s = p && State.session(p.session);
      if (!p || !s) return;
      if (name.textContent !== s.name) name.textContent = name.title = s.name;
      const isNew = p !== shown;
      shown = p;
      pen.classList.toggle("on", p.pen);
      pen.setAttribute("aria-pressed", String(p.pen));
      frame.classList.toggle("draws", p.pen);
      undo.disabled = p.marks.isBare;
      other.hidden = !!p.id || p.displays < 2;
      for (const one of [pen, undo, done]) one.hidden = !!p.trouble;
      done.disabled = !p.img;
      done.textContent = t(p.id ? "pic.done" : "pic.add");
      trouble.hidden = !p.trouble;
      why.textContent = p.trouble ? t(`pic.${p.trouble}`) : "";
      allow.hidden = p.trouble !== "permission";
      if (!isNew && p.img === drawn) return;
      drawn = p.img;
      [from, to, line] = [null, null, null];
      window.cancelAnimationFrame(way);
      if (p.img) box = roomFor(...size(p.img));
      for (const canvas of [base, ink]) Object.assign(canvas.style, { width: `${box[0]}px`, height: `${box[1]}px` });
      Object.assign(frame.style, { width: `${box[0]}px`, height: `${box[1]}px` });
      seen = p.marks.part;
      paint();
    },
  };
}
