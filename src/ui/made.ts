// The pictures a session's turn has made or changed: small, in a row on its page, a changed one half as it was and half as
// it is; and one of them large, with a slider between the two and the way to its folder.
//
// They are the agent's, and may show anything, a window of Nobi's own as well. So each lies on a mat of paper with a rim
// round it, large as small, under the name of whoever made it, and never anywhere near a request: a view of its own, which
// a request takes the place of (island.ts).

import { State, type Session } from "../core/state";
import { prefersReducedMotion } from "../core/motion";
import { t } from "../i18n/island";
import { HEADER_H, VIEW_GAP } from "../island/layout";
import type { Made } from "../core/made";
import { madeBytes, madeThumb } from "../island/made";
import { standing } from "../island/thumbs";
import { h, icon, refocus } from "./dom";
import { plainly } from "./island-reveal";
import { agentName } from "./tell";
import type { ViewHost } from "./views";

export interface MadeActions {
  /** Opens one of a session's pictures, large. */
  openMade(sessionId: string, id: string): void;
  /** Away from it, to the page it was opened from. */
  leaveMade(): void;
  /** Shows it in its folder. */
  showMade(sessionId: string, id: string): void;
}

const PICTURE = "M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 3-3 5 5M15.5 9.5h.01";
const FOLDER = "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z";
const BACK = "M15 18l-6-6 6-6";
const FORWARD = "M9 18l6-6-6-6";

/** So many stand in the row; whoever wants the others unfolds them. */
const ROW = 6;

/** Its name without the folders it is in. */
export const shortName = (file: string): string => plainly(file.split("/").pop() || file);

/** What stands for a picture on a tile: the picture, or a sign where nobody can show it. */
function inside(s: Session, made: Made): HTMLElement[] {
  const half = (before: boolean) => {
    const thumb = madeThumb(s.id, made, before);
    return h("span", { class: `made-half ${before ? "was" : "is"}` }, thumb ? h("img", { src: thumb, alt: "", draggable: "false" }) : thumb === null ? icon(PICTURE, 16) : null);
  };
  return made.was ? [half(true), half(false)] : [half(false)];
}

const tile = (s: Session, made: Made, press: () => void, cls = "made-tile"): HTMLElement =>
  h("button", { type: "button", class: made.was ? `${cls} changed` : cls, title: plainly(made.file), "aria-label": `${shortName(made.file)} · ${t("made.by", { agent: agentName(s) })}`, "data-key": made.id, onclick: press },
    h("span", { class: "made-print" }, ...inside(s, made)));

/** What a tile shows now, so that it is drawn again only when that is something else. */
const stands = (s: Session, made: Made) => [made.id, standing(madeThumb(s.id, made, false)), made.was && standing(madeThumb(s.id, made, true))];

/** The row on a session's page. */
export function buildMade(actions: Pick<MadeActions, "openMade">): { el: HTMLElement; sync(s: Session): void } {
  const el = h("div", { class: "detail-made", role: "group", "aria-label": t("made.title"), hidden: true });
  let drawn = "";
  /** Whose are all unfolded. */
  let unfolded = "";
  const paint = (s: Session) => {
    const all = State.approvals.length ? [] : s.pictures;
    if (unfolded !== s.id) unfolded = "";
    const shown = unfolded || all.length <= ROW ? all : all.slice(0, ROW - 1);
    const next = JSON.stringify([s.id, all.length, shown.map((made) => stands(s, made))]);
    if (next === drawn) return;
    drawn = next;
    el.hidden = !all.length;
    const more = all.length - shown.length;
    refocus(el, [
      ...shown.map((made) => tile(s, made, () => actions.openMade(s.id, made.id))),
      ...(more ? [h("button", { type: "button", class: "made-more", text: `+${more}`, "aria-label": t("made.more", { n: more }), onclick: () => { unfolded = s.id; paint(s); State.notify(); } })] : []),
    ]);
  };
  return { el, sync: paint };
}

/** The last one that can be seen: of those before it none is fetched for that. Undefined while that isn't known, too. */
function lastSeen(s: Session): Made | undefined {
  for (const made of s.pictures) {
    const thumb = madeThumb(s.id, made, false);
    if (thumb !== null) return thumb ? made : undefined;
  }
  return undefined;
}

/** That one, tiny, at the end of the session's row in the list. None while anybody waits for an answer. */
export function buildTinyMade(s: Session, actions: Pick<MadeActions, "openMade">): { el: HTMLElement; sync(calm: boolean): void } {
  const el = h("span", { class: "row-made", hidden: true });
  let drawn = "";
  return {
    el,
    sync(calm) {
      const made = calm && s.over && !State.approvals.length ? lastSeen(s) : undefined;
      el.hidden = !made;
      const next = made ? JSON.stringify(stands(s, made)) : "";
      if (next === drawn) return;
      drawn = next;
      refocus(el, made ? [tile(s, made, () => actions.openMade(s.id, made.id), "made-tiny")] : []);
    },
  };
}

// ── One of them, large ───────────────────────────────────────────────────────

/** The mat is as large as the tallest island leaves room for, and the picture on it smaller by the rim. */
const [MAT_W, MAT_H, RIM] = [628, 372, 16];

/** One that is as high as a tower would be a thread: it is this wide, and the mat scrolls. */
const TOWER = 400;

/** How large a picture lies on the mat: no larger than it is, and all of it, but for one that is much higher than wide. */
export function onTheMat(wide: number, tall: number): [w: number, h: number] {
  const whole = Math.min(1, (MAT_W - 2 * RIM) / wide, (MAT_H - 2 * RIM) / tall);
  const k = tall > wide * 2.4 ? Math.max(whole, Math.min(1, TOWER / wide)) : whole;
  return [Math.max(1, Math.round(wide * k)), Math.max(1, Math.round(tall * k))];
}

export function buildMadeView(actions: MadeActions): ViewHost {
  const name = h("span", { class: "made-name" });
  const whose = h("span", { class: "made-whose" });
  const at = h("span", { class: "made-at" });
  const tool = (path: string, label: string, press: () => void) =>
    h("button", { type: "button", class: "btn btn-small btn-ghost", title: label, "aria-label": label, onclick: press }, icon(path, 15));
  const before = tool(BACK, t("made.previous"), () => turn(-1));
  const next = tool(FORWARD, t("made.next"), () => turn(1));
  const folder = tool(FOLDER, t("made.folder"), () => { const m = State.made; if (m) actions.showMade(m.session, m.id); });
  const [was, is] = [h("img", { class: "was", alt: "", draggable: "false" }), h("img", { class: "is", alt: "", draggable: "false" })];
  const slide = h("input", { type: "range", class: "made-slide", min: 0, max: 100, step: 1, "aria-label": t("made.slide") });
  const print = h("div", { class: "made-print" }, was, is, h("i", { class: "made-line" }), slide);
  const sign = h("div", { class: "made-sign", role: "status" }, icon(PICTURE, 26), h("span"));
  const [wasWord, isWord] = [h("span", { class: "made-word", text: t("made.was") }), h("span", { class: "made-word is", text: t("made.is") })];
  const sheet = h("div", { class: "made-sheet" }, print);
  const mat = h("div", { class: "made-mat" }, sheet, sign, wasWord, isWord);
  const el = h("div", { class: "view view-made" },
    h("div", { class: "detail-head" }, h("button", { type: "button", class: "icon-btn", title: t("sd.back"), "aria-label": t("sd.back"), onclick: () => actions.leaveMade() }, icon(BACK, 14)),
      name, whose, h("span", { class: "grow" }), before, at, next, folder),
    mat);

  let shown = "";
  /** The pictures that are there, for as long as they are. */
  let urls: string[] = [];
  const forget = () => {
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
  };
  const which = () => {
    const m = State.made;
    const s = m ? State.session(m.session) : undefined;
    const i = s?.pictures.findIndex(({ id }) => id === m!.id) ?? -1;
    return m && s && i >= 0 ? { m, s, i, made: s.pictures[i] } : null;
  };
  function turn(by: number): void {
    const now = which();
    const to = now?.s.pictures[now.i + by];
    if (!now || !to) return;
    State.made = { session: now.s.id, id: to.id, slide: 50 };
    State.notify();
  }
  const paintSlide = () => print.style.setProperty("--at", `${State.made?.slide ?? 50}%`);
  slide.addEventListener("input", () => {
    if (!State.made) return;
    State.made.slide = Number(slide.value);
    paintSlide();
  });

  async function into(img: HTMLImageElement, bytes: ArrayBuffer): Promise<void> {
    const url = URL.createObjectURL(new Blob([bytes]));
    urls.push(url);
    img.src = url;
    await img.decode();
  }

  /** What moves in a picture stands still for whoever wants nothing to move. */
  function stills(img: HTMLImageElement): void {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [img.naturalWidth, img.naturalHeight];
    canvas.getContext("2d")?.drawImage(img, 0, 0);
    img.src = canvas.toDataURL("image/png");
  }

  async function load(s: Session, made: Made): Promise<void> {
    const mine = shown;
    forget();
    for (const img of [was, is]) img.removeAttribute("src");
    mat.dataset.state = "comes";
    const fetched = await madeBytes(s.id, made.id, false).catch((why: unknown) => String(why));
    if (shown !== mine) return;
    if (typeof fetched === "string") return fails(fetched);
    try {
      await into(is, fetched);
      if (made.was) await madeBytes(s.id, made.id, true).then((bytes) => into(was, bytes)).catch(() => was.removeAttribute("src"));
    } catch {
      if (shown === mine) fails("broken");
      return;
    }
    if (shown !== mine) return;
    if (prefersReducedMotion() && /\.(?:gif|webp)$/i.test(made.file)) [is, ...(was.src ? [was] : [])].forEach(stills);
    const [w, tall] = onTheMat(is.naturalWidth, is.naturalHeight);
    Object.assign(print.style, { width: `${w}px`, height: `${tall}px` });
    sheet.scrollTop = 0;
    mat.dataset.state = was.src ? "both" : "one";
    State.notify();
  }
  function fails(why: string): void {
    mat.dataset.state = "none";
    sign.lastElementChild!.textContent = t(why.includes("large") ? "made.large" : why.includes("gone") ? "made.gone" : "made.broken");
    State.notify();
  }

  // Nothing of them stays once nobody looks at one.
  const ends = State.subscribe(() => {
    if (State.made && el.isConnected) return;
    if (shown) {
      shown = "";
      forget();
      for (const img of [was, is]) img.removeAttribute("src");
    }
    if (!el.isConnected) ends();
  });
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || !el.isConnected || State.mode !== "expanded" || State.view !== "made") return;
    if (e.key === "Escape") actions.leaveMade();
    else if (e.target !== slide && e.key === "ArrowLeft") turn(-1);
    else if (e.target !== slide && e.key === "ArrowRight") turn(1);
    else return;
    e.preventDefault();
  });

  return {
    el,
    height: () => HEADER_H + el.offsetHeight + VIEW_GAP,
    sync() {
      const now = which();
      if (!now) return;
      const { m, s, i, made } = now;
      const short = shortName(made.file);
      if (name.textContent !== short) name.textContent = short;
      name.title = plainly(made.file);
      whose.textContent = t("made.by", { agent: agentName(s) });
      const many = s.pictures.length > 1;
      for (const one of [before, next, at]) one.hidden = !many;
      at.textContent = `${i + 1}/${s.pictures.length}`;
      [before.disabled, next.disabled] = [i === 0, i === s.pictures.length - 1];
      if (slide.value !== String(m.slide)) slide.value = String(m.slide);
      paintSlide();
      if (shown === made.id) return;
      shown = made.id;
      void load(s, made);
    },
  };
}
