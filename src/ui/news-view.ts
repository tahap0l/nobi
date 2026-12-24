// After an update, once: who is new, and three things worth knowing (core/news.ts).

import { drawOwlMini } from "../baykus/mini";
import { safely } from "../baykus/safely";
import { Bridge } from "../core/bridge";
import type { MascotTheme } from "../core/mascot-theme";
import { NEWCOMERS, NEWS, NEWS_OF } from "../core/news";
import { State } from "../core/state";
import { t } from "../i18n/island";
import { h } from "./dom";
import { mascotName } from "./labels";
import type { ViewActions, ViewHost } from "./views";

/** Everything above and below the view itself (layout.ts HEADER_H, VIEW_GAP). */
const AROUND = 44 + 6;
/** A head's size, in the page's pixels. */
const HEAD = 46;

function head(theme: MascotTheme): HTMLCanvasElement {
  const canvas = h("canvas", { class: "news-head", "aria-hidden": "true" });
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const paint = () => {
    canvas.width = canvas.height = Math.round(HEAD * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    safely(canvas, () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawOwlMini(ctx, HEAD / 2, HEAD / 2, HEAD, "idle", null, 0, theme);
    });
  };
  canvas.addEventListener("contextrestored", paint);
  paint();
  return canvas;
}

export function buildNews(actions: Pick<ViewActions, "openSettings" | "back">): ViewHost {
  // What the new version can do with Claude Code it can only once its connection is renewed.
  const renew = h(
    "div",
    { class: "news-renew" },
    h("div", {}, h("strong", { text: t("news.renew") }), h("span", { text: t("news.renewText") })),
    h("button", { class: "btn btn-small btn-key", type: "button", text: t("tell.renewBtn"), onclick: () => actions.openSettings("ajanlar/claude") }),
  );
  const el = h(
    "div",
    { class: "view view-news" },
    h("h2", { class: "news-title", text: t("news.title", { v: NEWS_OF }) }),
    h(
      "button",
      { class: "news-heads", type: "button", title: t("news.choose"), onclick: () => actions.openSettings("maskot") },
      ...NEWCOMERS.map(head),
    ),
    h("p", { class: "news-who", text: t("news.mascots", { names: NEWCOMERS.map(mascotName).join(", ") }) }),
    h(
      "ul",
      { class: "news-list" },
      ...NEWS.map((line) => h("li", {}, h("strong", { text: t(line.title) }), h("span", { text: t(line.text) }))),
    ),
    renew,
    h(
      "div",
      { class: "recap-foot" },
      h("span", { class: "grow" }),
      h("button", { class: "btn btn-ghost btn-small", type: "button", text: t("news.all"), onclick: () => void Bridge.updateOpen() }),
      h("button", { class: "btn btn-primary btn-small", type: "button", text: t("recap.close"), onclick: () => actions.back() }),
    ),
  );
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || !el.isConnected) return;
    if (State.mode !== "expanded" || State.view !== "news") return;
    e.preventDefault();
    actions.back();
  });
  // That takes the place of the names and of the last row, so the card stays as tall as the island can be.
  const sync = () => void el.classList.toggle("asks", State.hooksOld);
  return { el, height: () => Math.max(200, AROUND + el.offsetHeight), sync };
}
