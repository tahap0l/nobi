// The website's link preview (website/public/social.jpg, 1200 × 630): its first
// screen in one picture. The owl's lantern falls on the command that is about to
// run, and the card says what it would do. A preview runs no script and knows no
// language: English is large in it, Turkish smaller.
// `node scripts/screenshots.mjs social` takes the picture of
// `?demo=social&tone=night`. Nothing here runs in the app itself.

import { h } from "../ui/dom";
import { shine } from "./lantern-light";
import { OwlEngine } from "./owl";

const W = 1200;
const H = 630;
/** Where the light comes from, and the middle of what it falls on. */
const LANTERN = { x: 190, y: 430 };
const CARD = { x: 372, y: 344, w: 772, h: 196 };
/** What the engine says to it is in tests/fixtures/website-tape.json. */
const [COMMAND, REST, SAYS] = ["rm -rf ~/", " .cache/pip", "Deletes the home folder, a drive or the root"];
const BEFORE = "rm -rf node_modules && npm ci";
const AFTER = "kill $(lsof -t -i:3000 -sTCP:LISTEN)";

/** The light and the owl, as they stand in the picture. */
function scene(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [W, H];
  canvas.style.cssText = "position:absolute;inset:0";
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  const red = getComputedStyle(document.documentElement).getPropertyValue("--critical-rgb").trim();
  const halo = ctx.createRadialGradient(LANTERN.x, LANTERN.y, 0, LANTERN.x, LANTERN.y, 330);
  for (const [at, much] of [[0, 0.38], [0.42, 0.12], [1, 0]]) halo.addColorStop(at, `rgba(${red}, ${much})`);
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);
  shine(ctx, LANTERN.x, LANTERN.y, 3, 1500, red, 1);

  const engine = new OwlEngine(7);
  engine.reducedMotion = false;
  engine.ambient = false;
  engine.setSkin("owl");
  [engine.lookX, engine.lookY] = [0.86, -0.08];
  engine.setMood("danger");
  for (let i = 0; i < 240; i++) engine.update(1 / 60);
  const size = 268;
  ctx.translate(LANTERN.x - size / 2, H - 1.355 * size);
  engine.draw(ctx, size, 1.64 * size);
  return canvas;
}

export function renderSocial(): void {
  const at = (style: string, ...inside: (Node | string)[]) => h("div", { style: `position:absolute;${style}` }, ...inside);
  const level = (much: number) => `rgba(var(--critical-rgb), ${much})`;
  const line = (top: number, text: string) =>
    at(`left:${CARD.x + 20}px;top:${top}px;width:${CARD.w - 40}px;height:58px;display:flex;align-items:center;padding:0 26px;border-radius:18px;background:linear-gradient(90deg, rgba(var(--ink), 0.075), rgba(var(--ink), 0.03));box-shadow:inset 0 1px 0 rgba(var(--ink), 0.07);font:500 25px/1 var(--mono);font-variant-ligatures:none;white-space:pre;color:rgba(var(--text-rgb), 0.5)`, text);
  const lamp = () => h("i", { style: `width:15px;height:15px;border-radius:50%;background:rgb(var(--critical-rgb));box-shadow:0 0 18px ${level(0.9)}` });
  const card = at(
    `left:${CARD.x}px;top:${CARD.y}px;width:${CARD.w}px;height:${CARD.h}px;padding:27px 45px;border-radius:32px;border:1.5px solid transparent;` +
      `background:radial-gradient(74% 170% at 0 55%, ${level(0.42)}, ${level(0.15)} 46%, ${level(0.04)}) padding-box, linear-gradient(180deg, var(--over), var(--bg)) padding-box, linear-gradient(97deg, rgb(var(--critical-rgb)), ${level(0.32)} 30%, rgba(var(--ink), 0.13) 70%) border-box;` +
      `box-shadow:0 44px 80px -30px #000, 0 0 90px -20px ${level(0.6)}`,
    h("div", { style: "font:500 31px/1.3 var(--mono);font-variant-ligatures:none;white-space:pre;color:var(--strong)" },
      h("span", { style: `padding:3px 1px 5px;background:linear-gradient(rgb(var(--critical-rgb)), rgb(var(--critical-rgb))) 0 100% / 100% 3px no-repeat, ${level(0.36)};border-radius:5px 5px 0 0` }, COMMAND), REST),
    h("div", { style: "margin-top:17px;font:560 34px/1.1 var(--display);letter-spacing:-.036em;white-space:nowrap;color:var(--strong)", text: SAYS }),
    h("div", { style: "display:flex;align-items:center;gap:8px;margin-top:17px;font:600 24px/1 var(--display);color:var(--red-ink)" }, lamp(), lamp(), lamp(), lamp(), h("span", { style: "margin-left:9px", text: "Critical" })),
  );
  document.body.append(
    h("div", { style: `position:fixed;left:0;top:0;width:${W}px;height:${H}px;z-index:9999;overflow:hidden;background:radial-gradient(900px 480px at 86% -60px, rgba(126, 146, 214, 0.17), transparent 72%), var(--bg);color:var(--text)` },
      scene(),
      at("left:54px;top:46px;width:1000px;font:570 82px/1 var(--display);letter-spacing:-.05em;white-space:pre;color:var(--strong)", "See what your AI agent\nis about to run."),
      at("right:56px;top:56px;font:640 44px/1 var(--display);letter-spacing:-.045em;color:var(--strong)", "Nobi"),
      at("right:56px;top:154px;font:500 31px/1.2 var(--display);letter-spacing:-.03em;color:var(--muted)", "Çalışmadan önce gör."),
      line(CARD.y - 70, BEFORE), card, line(CARD.y + CARD.h + 12, AFTER),
    ),
  );
}
