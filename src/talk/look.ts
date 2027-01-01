// The user's screen, as the bubble shows it. What is seen is what goes along with the question: a mark drawn on
// the picture, or a press on it, goes closer, and the rest is not seen and not sent. What part that is, is
// reckoned in core/look.ts; the thing itself lies on the line like any other that was given (given.ts).

import "./look.css";
import { Bridge } from "../core/bridge";
import { between, closer, grown, inside, isWhole, lies, WHOLE, type Look, type Part, type Point, type Screen } from "../core/look";
import { k } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import { ICONS } from "./icons";
import { smaller, type Small } from "./shrink";

export interface LookHost {
  /** Something else of it is seen now. */
  changed(): void;
  /** Look anew, at that display. */
  again(display: number): void;
  away(): void;
}

export interface LookView {
  el: HTMLElement;
  /** The picture has come. `part`: no more of it is seen than that. */
  load(picture: Blob, part?: Part): Promise<void>;
  /** What is seen, made small; null when it can't be. */
  small(): Promise<Small | null>;
  screen(): Screen;
  /** Which part of the screen that is. */
  part(): Part;
  /** Back to the whole screen; false when that is what is seen. */
  back(): boolean;
  /** It isn't needed any more. */
  end(): void;
}

/** A mark this small, in the view's pixels, is a press. */
const PRESS = 9;
/** A part stays exact for as long as it isn't larger than this: what is marked is small. The whole screen needn't be. */
const MOST_EXACT = 400_000;
/** Whoever has marked something once needn't be told how. */
let knows = false;

/** The mouse, as every system draws it. */
function arrow(): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "look-mouse");
  svg.setAttribute("viewBox", "0 0 14 20");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M1.5 1.5v14l3.6-3.3 2.4 5.5 2.6-1.1-2.4-5.4h4.8z");
  svg.append(path);
  return svg;
}

const tool = (path: string, label: string, press: () => void) => {
  const el = h("button", { type: "button", class: "look-tool", title: label, "aria-label": label }, icon(path, 15));
  el.addEventListener("click", press);
  return el;
};

export function lookView(news: Look, host: LookHost): LookView {
  const [wide, tall] = news.size;
  const img = h("img", { class: "look-picture", alt: k("k.screen.name"), draggable: "false" });
  const mark = h("i", { class: "look-mark", hidden: true });
  const mouse = arrow();
  const hint = h("span", { class: "look-hint", text: k("k.screen.mark"), hidden: knows || !!news.part });
  const whole = tool(ICONS.whole, k("k.screen.whole"), () => void back());
  whole.classList.add("look-whole");
  const el = h("div", { class: "look" }, img, mouse, mark, hint, whole,
    h("div", { class: "look-tools" },
      news.displays > 1 ? tool(ICONS.displays, k("k.screen.other"), () => host.again((news.display + 1) % news.displays)) : null,
      tool(ICONS.again, k("k.screen.again"), () => host.again(news.display)),
      tool(ICONS.close, k("k.given.away"), host.away)));
  el.style.aspectRatio = `${wide} / ${tall}`;
  let shown: Part = WHOLE;
  let pointer: Point | null = news.pointer;
  let from: Point | null = null;
  let url = "";

  const box = (): [number, number] => [el.clientWidth, el.clientHeight];
  function draw(): void {
    const [all, now] = [lies(WHOLE, news.size, box()), lies(shown, news.size, box())];
    const k = now.w / all.w;
    Object.assign(img.style, { left: `${all.x}px`, top: `${all.y}px`, width: `${all.w}px`, height: `${all.h}px` });
    img.style.transform = `translate(${now.x - all.x}px, ${now.y - all.y}px) scale(${k})`;
    img.style.clipPath = `inset(${[shown.y, 1 - shown.x - shown.w, 1 - shown.y - shown.h, shown.x].map((n) => `${Math.max(0, n * 100)}%`).join(" ")} round ${6 / k}px)`;
    const at = inside(pointer, shown);
    mouse.style.display = at ? "" : "none";
    if (pointer) mouse.style.transform = `translate(${now.x + pointer[0] * now.w}px, ${now.y + pointer[1] * now.h}px)`;
    whole.hidden = isWhole(shown);
  }

  /** Where the mouse is on the picture, no further out than what is seen of it. */
  function at(e: PointerEvent): Point {
    const place = el.getBoundingClientRect();
    const now = lies(shown, news.size, box());
    const within = (v: number, low: number, size: number) => Math.min(low + size, Math.max(low, v));
    return [within((e.clientX - place.left - now.x) / now.w, shown.x, shown.w), within((e.clientY - place.top - now.y) / now.h, shown.y, shown.h)];
  }
  function marked(to: Point): [mark: Part, isPress: boolean] {
    const part = between(from!, to);
    const now = lies(shown, news.size, box());
    Object.assign(mark.style, { left: `${now.x + part.x * now.w}px`, top: `${now.y + part.y * now.h}px`, width: `${part.w * now.w}px`, height: `${part.h * now.h}px` });
    return [part, part.w * now.w < PRESS && part.h * now.h < PRESS];
  }
  function show(part: Part, at: Point | null): void {
    [shown, pointer] = [part, at];
    draw();
    host.changed();
  }
  function back(): boolean {
    if (isWhole(shown)) return false;
    show(WHOLE, news.pointer);
    return true;
  }

  el.addEventListener("pointerdown", (e) => {
    if (e.button || !url || (e.target as Element).closest("button")) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    from = at(e);
  });
  el.addEventListener("pointermove", (e) => {
    if (from) mark.hidden = marked(at(e))[1];
  });
  const over = (e: PointerEvent, counts: boolean) => {
    if (!from) return;
    const [part, isPress] = marked(at(e));
    const pressed = from;
    [from, mark.hidden] = [null, true];
    if (!counts) return;
    [knows, hint.hidden] = [true, true];
    if (isPress) show(closer(pressed, shown, wide), pressed);
    else show(grown(part, news.size), null);
  };
  el.addEventListener("pointerup", (e) => over(e, true));
  el.addEventListener("pointercancel", (e) => over(e, false));
  const size = new ResizeObserver(draw);
  size.observe(el);
  draw();

  return {
    el, back,
    async load(picture, part = WHOLE) {
      shown = part;
      draw();
      url = URL.createObjectURL(picture);
      img.src = url;
      await img.decode();
      el.classList.add("there");
    },
    small: () => smaller(img, shown, isWhole(shown) ? 0 : MOST_EXACT),
    screen: () => ({ part: !isWhole(shown), pointer: inside(pointer, shown) }),
    part: () => shown,
    end() {
      void Bridge.lookAway(news.id);
      size.disconnect();
      if (url) URL.revokeObjectURL(url);
      url = "";
    },
  };
}
