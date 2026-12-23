// For the pictures and the website: `talk.html?under=fox` has that mascot below its bubble, as it stands on the desktop.

import { OwlEngine } from "../baykus/owl";
import { MASCOT_THEMES, type MascotTheme } from "../core/mascot-theme";
import { h } from "../ui/dom";

/** Its size, the box around it for ears, wings and tails, and the room it takes below the bubble. In pixels. */
const [SIZE, WIDE, TALL, ROOM] = [92, 170, 150, 134];

export function under(theme: string, root: HTMLElement): void {
  if (!(theme in MASCOT_THEMES)) return;
  const engine = new OwlEngine(11);
  engine.setSkin(theme as MascotTheme);
  engine.setMood("idle");
  for (let i = 0; i < 150; i++) engine.update(1 / 60);
  const dpr = window.devicePixelRatio || 1;
  const canvas = h("canvas", { width: WIDE * dpr, height: TALL * dpr, style: `position:fixed;left:calc(50% - ${WIDE / 2}px);bottom:0;width:${WIDE}px;height:${TALL}px` });
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  ctx.translate((WIDE - SIZE) / 2, 0);
  engine.draw(ctx, SIZE, TALL);
  document.body.append(canvas);
  root.style.bottom = `${ROOM}px`;
}
