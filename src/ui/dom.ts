// Minimal DOM helpers — no framework.
//
// There is deliberately no way to set innerHTML through `h()`: the island shows
// strings that may come from a prompt-injected command, so text is always text.

type Attrs = Record<string, string | number | boolean | EventListener | undefined>;
type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = String(v);
    else if (k === "text") el.textContent = String(v);
    else if (k.startsWith("on") && typeof v === "function") {
      el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    } else if (k === "style") el.setAttribute("style", String(v));
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children) {
    if (c == null || c === false) continue;
    el.append(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return el;
}

export function clear(el: Element) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

/** A 24×24 stroked line icon from a path string — built node by node, never from markup. */
export function icon(path: string, size = 14): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const el = document.createElementNS(NS, "svg");
  el.setAttribute("viewBox", "0 0 24 24");
  el.setAttribute("width", String(size));
  el.setAttribute("height", String(size));
  el.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", path);
  p.setAttribute("fill", "none");
  p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "2");
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("stroke-linejoin", "round");
  el.append(p);
  return el;
}

/**
 * Where the arrow keys, Home and End move in a row of `count` radios or tabs
 * (the APG radio and tab patterns), from `at`, wrapping at the ends; -1 for any
 * other key, or when nothing in the row has the focus. `upDown` false: a row of
 * tabs, which moves with Left and Right only.
 */
export function rovingIndex(key: string, at: number, count: number, upDown = true): number {
  if (at < 0 || at >= count) return -1;
  switch (key) {
    case "ArrowRight": return (at + 1) % count;
    case "ArrowLeft": return (at - 1 + count) % count;
    case "ArrowDown": return upDown ? (at + 1) % count : -1;
    case "ArrowUp": return upDown ? (at - 1 + count) % count : -1;
    case "Home": return 0;
    case "End": return count - 1;
    default: return -1;
  }
}

/**
 * The keyboard of a radio group or a tab list that is redrawn when the choice
 * changes: the `selector` items in `wrap` are looked up on every key, and an
 * arrow key, Home or End moves the focus to one and `choose`s it; a redraw
 * through `refocus` keeps the focus on it. Keys with Alt, Ctrl or Meta, and
 * keys pressed on anything else in `wrap`, are left alone.
 */
export function rovingKeys(
  wrap: HTMLElement,
  selector: string,
  choose: (item: HTMLElement) => void,
  upDown = true,
): void {
  wrap.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const items = [...wrap.querySelectorAll<HTMLElement>(selector)];
    const to = rovingIndex(e.key, items.indexOf(document.activeElement as HTMLElement), items.length, upDown);
    if (to < 0) return;
    e.preventDefault();
    items[to].focus();
    choose(items[to]);
  });
}

/**
 * Replaces `wrap`'s children without dropping the focus: when it was inside,
 * it goes on to the new item with the same `data-key` (the one just clicked or
 * chosen with a key), or to the row's Tab stop (`tabindex="0"`) when that item
 * is gone.
 */
export function refocus(wrap: HTMLElement, children: Node[]): void {
  const active = document.activeElement;
  const had = active instanceof HTMLElement && wrap.contains(active);
  const key = had ? active.dataset.key : undefined;
  wrap.replaceChildren(...children);
  if (!had) return;
  const same = key === undefined
    ? undefined
    : [...wrap.querySelectorAll<HTMLElement>("[data-key]")].find((el) => el.dataset.key === key);
  (same ?? wrap.querySelector<HTMLElement>('[tabindex="0"]'))?.focus();
}

/**
 * Calls `onChange` each time the window lands on a display with another scale
 * (devicePixelRatio), so canvases sized for the old one are redrawn: a media
 * query's change event, re-armed after each change, never a poll.
 */
export function watchScale(onChange: () => void): void {
  const arm = () =>
    matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`).addEventListener(
      "change",
      () => {
        arm();
        onChange();
      },
      { once: true },
    );
  arm();
}
