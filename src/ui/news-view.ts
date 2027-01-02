// After an update, once: who is new, and what is worth knowing (core/news.ts).

import type { Sign } from "../baykus/aim";
import { CAST } from "../baykus/cast";
import { signColors, standsOn } from "../baykus/ground";
import { drawMascot } from "../baykus/mascot";
import { drawOwlMini } from "../baykus/mini";
import type { OwlMood } from "../baykus/owl";
import { safely } from "../baykus/safely";
import { drawBubble, drawCloud, drawSign, ownTint } from "../baykus/signs";
import { recast } from "../baykus/still";
import { Bridge } from "../core/bridge";
import type { MascotTheme } from "../core/mascot-theme";
import { newcomersOf, NEWS_OF, type NewsLine } from "../core/news";
import { State } from "../core/state";
import { t } from "../i18n/island";
import { h, icon } from "./dom";
import { accelText } from "./keys";
import { mascotName } from "./labels";
import type { ViewActions, ViewHost } from "./views";

/** Everything above and below the view itself (layout.ts HEADER_H, VIEW_GAP). */
const AROUND = 44 + 6;
/** A head's size, in the page's pixels: the eight of them are as wide as the view. */
const HEAD = 56;

function drawn(cls: string, wide: number, high: number, draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = h("canvas", { class: cls, "aria-hidden": "true" });
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const paint = () => {
    canvas.width = Math.round(wide * dpr);
    canvas.height = Math.round(high * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    safely(canvas, () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx);
    });
  };
  canvas.addEventListener("contextrestored", paint);
  recast(canvas, paint);
  return canvas;
}

const head = (theme: MascotTheme) => drawn("news-head", HEAD, HEAD, (ctx) => drawOwlMini(ctx, HEAD / 2, HEAD / 2, HEAD, "idle", null, 0, theme));

/** A picture with mascots in it, as large as style.css has it (`.news-cast`): it stands in the middle of its frame, however wide that is. */
const CAST_W = 160;
const CAST_H = 104;

/** A sign in the colour of the mascot it belongs to. */
const sign = (ctx: CanvasRenderingContext2D, what: Sign, whose: MascotTheme, x: number, y: number, size: number) =>
  drawSign(ctx, what, x, y, size, { tint: ownTint(CAST[whose].colors, standsOn()), ground: signColors().edge }, 0);

/** The user's own mascot, with you in mind. */
function mindScene(ctx: CanvasRenderingContext2D): void {
  const own = State.settings.mascotTheme;
  const { edge, z } = signColors();
  drawMascot(ctx, own, 52, 66, 66, "idle", 0);
  drawBubble(ctx, 88, 50, 2.6, edge, z, 1.2);
  drawBubble(ctx, 97, 43, 4, edge, z, 1.2);
  drawCloud(ctx, 122, 33, 50, 34, edge, z, 1.6);
  sign(ctx, "heart", own, 123, 33.5, 17);
}

/** Three that are each about something else. */
const ABOUT: readonly (readonly [MascotTheme, OwlMood, Sign])[] = [["fox", "idle", "eye"], ["tea", "idle", "note"], ["cloud", "sleeping", "moon"]];

function aboutScene(ctx: CanvasRenderingContext2D): void {
  for (const [i, [who, mood, what]] of ABOUT.entries()) {
    const x = CAST_W / 2 + (i - 1) * 52;
    drawMascot(ctx, who, x, 70, 42, mood, 0);
    sign(ctx, what, who, x, 29, 17);
  }
}

/** What stands before a line that has no picture. */
const SIGNS: Partial<Record<NewsLine["title"], string>> = {
  "news.talk": "M4.5 5h15v11h-8.5L6.5 20v-4h-2z",
  "news.day": "M4 6h16v14H4zM4 10.5h16M8 3.5v4M16 3.5v4",
  "news.cards": "M12 21s7.5-3.8 7.5-9.5V5.3L12 2.8 4.5 5.3v6.2C4.5 17.2 12 21 12 21zM8.8 11.8l2.3 2.3 4.2-4.4",
  "news.place": "M12 3v18M3 12h18M9 5.8L12 3l3 2.8M9 18.2L12 21l3-2.8M5.8 9L3 12l2.8 3M18.2 9l2.8 3-2.8 3",
  "news.tabs": "M3.5 8.5h17V20h-17zM3.5 8.5V5h6v3.5M12 5h5v3.5",
  "news.start": "M5 7.5l4 4-4 4M12 16h7",
  "news.voice": "M5 12h.01M8.5 9.5v5M12 12h.01M15.5 9.5v5M19 12h.01",
  "news.left": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5h5v5h-5z",
  "news.scripts": "M4.5 5h15v11h-8.5L6.5 20v-4h-2zM10 9.2a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9M12 13.9h.01",
  "news.chat": "M4.5 5h15v11h-8.5L6.5 20v-4h-2zM9.2 9.2v.6M14.8 9.2v.6M9.5 12.2c1.5 1.3 3.5 1.3 5 0",
  "news.proof": "M20 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2zM8.3 12.2l2.6 2.6 4.8-5.2",
  "news.mind": "M9 17.5h6M10 20.5h4M8.6 14.6a5.8 5.8 0 1 1 6.8 0c-.4.3-.4.7-.4 1.1H9c0-.4 0-.8-.4-1.1zM12 7.2v2.6M10.7 8.5h2.6",
  "news.about": "M3 12s3.3-5.5 9-5.5S21 12 21 12s-3.3 5.5-9 5.5S3 12 3 12zM12 14.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z",
  "news.round": "M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9",
  "news.letter": "M3.5 6.5h17v11.5h-17zM3.5 6.5l8.5 6.5 8.5-6.5",
  "news.friday": "M4 6h16v14H4zM4 10.5h16M8 3.5v4M16 3.5v4M9 15.3l2.1 2.1 4-4.2",
  "news.finish": "M3 12h4.2M10.8 12h2.4M16.8 12H21M9 13.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM15 13.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z",
  "news.later": "M12 21a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.8v4.9l3.2 1.9",
  "news.phone": "M8.5 3.5h7A1.5 1.5 0 0 1 17 5v14a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19V5a1.5 1.5 0 0 1 1.5-1.5zM10.8 17.6h2.4",
  "news.race": "M5 12h3.5c2.5 0 2.5-5.5 5-5.5H19M8.5 12H19M8.5 12c2.5 0 2.5 5.5 5 5.5H19",
};

/** What a line looks like, for whoever has no eye for lines (style.css): the scene, and the parts it has beside the island. */
const PICTURES: Partial<Record<NewsLine["title"], [string, number]>> = {
  "news.place": ["place", 0], "news.tabs": ["tabs", 4], "news.start": ["start", 3], "news.voice": ["voice", 5], "news.left": ["left", 2],
  "news.scripts": ["ask", 2], "news.finish": ["finish", 4], "news.later": ["later", 2], "news.phone": ["phone", 3],
};

/** The pictures that mascots are in: they are drawn, not styled. */
const SCENES: Partial<Record<NewsLine["title"], (ctx: CanvasRenderingContext2D) => void>> = { "news.mind": mindScene, "news.about": aboutScene };

function picture(line: NewsLine): HTMLElement {
  const cast = SCENES[line.title];
  if (cast) return h("div", { class: "news-pic pic-cast", "aria-hidden": "true" }, drawn("news-cast", CAST_W, CAST_H, cast));
  const [scene, parts] = PICTURES[line.title] ?? ["place", 0];
  return h("div", { class: `news-pic pic-${scene}`, "aria-hidden": "true" }, ...Array.from({ length: parts }, () => h("b")), h("i"));
}

/** The words to a line. The key that opens the island for an agent is the user's own, if they have one for it that reaches Nobi. */
function words(line: NewsLine): string {
  const keys = accelText(State.shortcut("launch"), true);
  return t(line.text === "news.startText" && !keys ? "news.startOpen" : line.text, { keys, was: accelText("Ctrl+Alt+V", true) });
}

/** Whether it steps back is the user's to say, in the words Settings has for it. */
function overChoice(): { el: HTMLElement; sync: () => void } {
  const choices = (["aside", "front"] as const).map((over) => ({
    over,
    el: h("button", {
      type: "button",
      class: "news-choice",
      text: t(`news.over.${over}`),
      onclick: () => {
        State.settings.islandOver = over;
        void Bridge.islandOver(over);
        State.notify();
      },
    }),
  }));
  return {
    el: h("div", { class: "news-choices", role: "group", "aria-label": t("news.over") }, ...choices.map((c) => c.el)),
    sync: () => choices.forEach(({ over, el }) => el.setAttribute("aria-pressed", String(State.settings.islandOver === over))),
  };
}

export function buildNews(actions: Pick<ViewActions, "openSettings" | "back">): ViewHost {
  // What the new version can do with Claude Code it can only once its connection is renewed.
  const renew = h(
    "div",
    { class: "news-renew" },
    h("div", {}, h("strong", { text: t("news.renew") }), h("span", { text: t("news.renewText") })),
    h("button", { class: "btn btn-small btn-key", type: "button", text: t("tell.renewBtn"), onclick: () => actions.openSettings("ajanlar/claude") }),
  );
  // Who they are they show themselves; their names come with the pointer, and to a screen reader.
  const heads = h("button", { class: "news-heads", type: "button", onclick: () => actions.openSettings("maskot") });
  const list = h("ul", { class: "news-list" });
  const over = overChoice();
  const mind = h("button", { class: "btn btn-small btn-key news-open", type: "button", text: t("as.cmd.settings"), onclick: () => actions.openSettings("maskot/muse") });
  const el = h(
    "div",
    { class: "view view-news" },
    h("h2", { class: "news-title", text: t("news.title", { v: NEWS_OF }) }),
    heads,
    list,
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
  let told: readonly NewsLine[] | null = null;
  let named = "";
  let drawnAs = "";
  const sync = () => {
    // The renewing takes the place of the last row, so the card stays as tall as the island can be.
    el.classList.toggle("asks", State.hooksOld);
    over.sync();
    const key = State.shortcut("launch");
    // The pictures are of the user's own mascot, on the ground it stands before.
    const as = `${State.settings.mascotTheme} ${standsOn()}`;
    if (told === State.news && named === key && drawnAs === as) return;
    [told, named, drawnAs] = [State.news, key, as];
    // The newcomers above, or a picture over each line: never both.
    const met = newcomersOf(told);
    const meets = !!met;
    heads.hidden = !meets;
    list.classList.toggle("rows", meets);
    if (met) {
      const names = t(met.text, { names: met.who.map(mascotName).join(", ") });
      heads.title = names;
      heads.setAttribute("aria-label", `${names}. ${t("news.choose")}`);
      heads.replaceChildren(...met.who.map(head));
    }
    list.replaceChildren(
      ...told.map((line) =>
        h(
          "li",
          {},
          meets ? h("i", { class: "news-sign", "aria-hidden": "true" }, icon(SIGNS[line.title] ?? SIGNS["news.cards"]!, 17)) : picture(line),
          h("div", { class: "news-line" }, h("strong", { text: t(line.title) }), h("span", { text: words(line) })),
          line.asks === "over" ? over.el : line.asks === "mind" ? mind : null,
        ),
      ),
    );
  };
  return { el, height: () => Math.max(200, AROUND + el.offsetHeight), sync };
}
