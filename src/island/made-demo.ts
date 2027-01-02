// For the pictures and the preview: what an agent has made, without one. `?demo=session&turn&made=<how many>`: a chart and a
// logo that were there before, a page as high as a tower, one that is broken, one too large to be shown, and others.

import { IslandBridge } from "../core/bridge";
import { State } from "../core/state";
import { getLang } from "../i18n/core";
import type { Made } from "../core/made";
import { madeNow } from "./made";

const said = (tr: string, en: string) => (getLang() === "tr" ? tr : en);

function drawn(wide: number, tall: number, paint: (ctx: CanvasRenderingContext2D) => void): Promise<Blob> {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [wide, tall];
  paint(canvas.getContext("2d")!);
  return new Promise((done) => canvas.toBlob((blob) => done(blob!)));
}

/** Sales by month: with the bars all alike, and then with the best one marked and a scale. */
const chart = (after: boolean) => drawn(1200, 720, (ctx) => {
  ctx.fillStyle = after ? "#ffffff" : "#f3f3f3";
  ctx.fillRect(0, 0, 1200, 720);
  ctx.fillStyle = "#2a2d33";
  ctx.font = after ? "600 40px sans-serif" : "26px serif";
  ctx.fillText(said("Aylık satış", "Sales by month"), 80, 84);
  const bars = [210, 260, 240, 330, 390, 350, 470, 430];
  if (after) for (let i = 0; i < 5; i++) { ctx.fillStyle = "#e3e5e9"; ctx.fillRect(80, 160 + i * 110, 1040, 2); }
  bars.forEach((high, i) => {
    ctx.fillStyle = !after ? "#8aa" : high === 470 ? "#e0663a" : "#3c7dd9";
    ctx.beginPath();
    ctx.roundRect(100 + i * 130, 600 - high, after ? 84 : 110, high, after ? [10, 10, 0, 0] : 0);
    ctx.fill();
  });
});

const logo = (after: boolean) => drawn(512, 512, (ctx) => {
  ctx.fillStyle = after ? "#123b3a" : "#1f6fd0";
  ctx.beginPath();
  if (after) ctx.roundRect(32, 32, 448, 448, 110);
  else ctx.arc(256, 256, 224, 0, 7);
  ctx.fill();
  ctx.strokeStyle = after ? "#f5c86a" : "#fff";
  [ctx.lineWidth, ctx.lineCap, ctx.lineJoin] = [44, "round", "round"];
  ctx.beginPath();
  for (const [x, y] of [[150, 190], [200, 340], [256, 220], [312, 340], [362, 190]]) ctx.lineTo(x, y);
  ctx.stroke();
});

/** A whole page of a shop, from its head to its foot. */
const tower = () => drawn(900, 7200, (ctx) => {
  ctx.fillStyle = "#fbfaf7";
  ctx.fillRect(0, 0, 900, 7200);
  ctx.fillStyle = "#1d4d4f";
  ctx.fillRect(0, 0, 900, 150);
  for (let i = 0; i < 44; i++) {
    ctx.fillStyle = ["#d9b98c", "#8fb0a9", "#c98f7a", "#a9b6d3"][(i * 7) % 4];
    ctx.fillRect(40 + (i % 2) * 420, 200 + Math.floor(i / 2) * 315, 400, 290);
  }
});

const card = (hue: number) => drawn(1280, 800, (ctx) => {
  ctx.fillStyle = `hsl(${hue} 40% 94%)`;
  ctx.fillRect(0, 0, 1280, 800);
  ctx.fillStyle = `hsl(${hue} 52% 46%)`;
  ctx.fillRect(0, 0, 1280, 90);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(60 + (i % 3) * 400, 150 + Math.floor(i / 3) * 320, 360, 280);
    ctx.fillStyle = `hsl(${hue + i * 12} 45% 70%)`;
    ctx.fillRect(80 + (i % 3) * 400, 170 + Math.floor(i / 3) * 320, 320, 170);
  }
});

export async function makes(session: string, many: number): Promise<void> {
  const all: [file: string, draw: (after: boolean) => Promise<Blob | string>, was: boolean][] = [
    ["docs/sales-by-month.png", chart, true],
    ["public/logo.webp", logo, true],
    ["screenshots/home-full-page.png", tower, false],
    ["out/broken.png", async () => "broken", false],
    ["out/poster-60000x60000.png", async () => "large", false],
    ...[18, 150, 205, 265, 330].map((hue, i): (typeof all)[number] => [`screenshots/step-${i + 1}.png`, () => card(hue), false]),
  ];
  const s = State.session(session);
  if (!s) return;
  const made = all.slice(0, many).map(([file, , was], i): Made => ({ id: `made-${i}`, file, was }));
  IslandBridge.turnPictures = async () => made;
  IslandBridge.turnPictureShow = async () => true;
  IslandBridge.turnPicture = async (_, id, before) => {
    const it = await all[Number(id.slice(5))][1](!before);
    if (typeof it === "string") throw it;
    return it.arrayBuffer();
  };
  madeNow(s, made);
}
