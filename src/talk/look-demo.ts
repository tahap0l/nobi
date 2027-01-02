// For the pictures and the website: `talk.html?look=whole|part|mouse|two|over|permission|refused|failed` shows the bubble with
// a screen that nobody has (`over`: the mascot was set down on its message). What stands on it is made up.

import { Bridge } from "../core/bridge";
import type { Errand } from "../core/given";
import type { Look } from "../core/look";
import { getLang } from "../i18n/core";

const said = (tr: string, en: string) => (getLang() === "tr" ? tr : en);
const [WIDE, TALL] = [1920, 1080];

/** A contract, a build that failed, and a message in front of them. */
export function desktop(): Promise<Blob> {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [WIDE, TALL];
  const ctx = canvas.getContext("2d")!;
  const box = (colour: string, x: number, y: number, w: number, h: number, round = 0) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, round);
    ctx.fill();
  };
  const text = (words: string, x: number, y: number, font = "17px sans-serif", colour = "#30343a") => {
    [ctx.font, ctx.fillStyle] = [font, colour];
    ctx.fillText(words, x, y);
  };
  const window = (title: string, x: number, y: number, w: number, h: number, paper: string) => {
    ctx.save();
    [ctx.shadowColor, ctx.shadowBlur, ctx.shadowOffsetY] = ["rgba(0,0,0,.45)", 50, 18];
    box(paper, x, y, w, h, 12);
    ctx.restore();
    box("#e4e6ea", x, y, w, 40, [12, 12, 0, 0] as unknown as number);
    text(title, x + 18, y + 26, "600 15px sans-serif", "#474b52");
    text("–   □   ×", x + w - 90, y + 26, "15px sans-serif", "#7a7f87");
  };
  const sky = ctx.createLinearGradient(0, 0, WIDE, TALL);
  for (const [at, colour] of [[0, "#26415e"], [0.55, "#5d7f86"], [1, "#c9a37a"]] as const) sky.addColorStop(at, colour);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDE, TALL);

  window(said("Kira sözleşmesi.pdf", "Lease.pdf"), 60, 40, 1120, 900, "#fff");
  box("#f4f5f7", 60, 80, 1120, 50);
  for (let i = 0; i < 12; i++) box(i === 6 ? "#2f6fd0" : "#8b9199", 84 + i * 40 + (i > 4 ? 26 : 0), 95, 20, 20, 5);
  text(said("Kira Sözleşmesi", "Lease"), 140, 210, "700 31px serif", "#22262b");
  const lines = said(
    "1. Daire 1 Ocak 2027'den başlayarak bir yıl için kiralanmıştır.|2. Aylık kira 18.500 ₺'dir ve her ayın beşine kadar ödenir.|3. Kiracı taşınmadan en az üç ay önce yazılı olarak haber verir; aksi hâlde|    sözleşme aynı koşullarla bir yıl daha uzar.|4. Depozito üç aylık kiradır ve teslimden sonra otuz gün içinde iade edilir.",
    "1. The flat is let for one year, beginning on 1 January 2027.|2. The monthly rent is €925, due by the fifth of each month.|3. The tenant gives notice in writing three months before moving out; if not,|    the lease goes on for another year on the same terms.|4. The deposit is three months' rent, returned within thirty days.",
  ).split("|");
  lines.forEach((line, i) => text(line, 140, 275 + i * 42, "21px serif", "#33373d"));
  box("#9aa0a8", 140, 620, 300, 2);
  text(said("Kiracının imzası", "The tenant's signature"), 140, 646, "18px serif", "#7a7f87");

  window("~/projeler/magaza", 1010, 330, 850, 540, "#15181d");
  const run: [string, string][] = [
    ["$ npm run build", "#cfd6de"], ["✓ 418 modules transformed.", "#8fd694"], ["✗ Build failed in 3.12s", "#ff8f7e"], ["", ""],
    ["src/cart/Total.tsx (41:18):", "#cfd6de"], ['"priceOf" is not exported by "src/money.ts"', "#ff8f7e"], ["", ""], ["41:   <strong>{priceOf(total)}</strong>", "#f1cc7a"], ["$ ▋", "#cfd6de"],
  ];
  run.forEach(([line, colour], i) => text(line, 1036, 416 + i * 32, "19px monospace", colour));

  ctx.save();
  [ctx.shadowColor, ctx.shadowBlur, ctx.shadowOffsetY] = ["rgba(0,0,0,.5)", 60, 22];
  box("#fff", 680, 470, 500, 190, 14);
  ctx.restore();
  text(said("Güncelleme yüklenemedi", "The update couldn't be installed"), 708, 516, "600 22px sans-serif", "#22262b");
  text(said("Paket listesi alınamadı (hata 0x80072EE7).", "The list of packages didn't come (0x80072EE7)."), 708, 552, "17px sans-serif", "#555a61");
  box("#edeff2", 852, 596, 128, 40, 9);
  text(said("Ayrıntılar", "Details"), 878, 622);
  box("#2f6fd0", 994, 596, 160, 40, 9);
  text(said("Yeniden dene", "Try again"), 1020, 622, "17px sans-serif", "#fff");

  box("rgba(20,24,30,.88)", 0, TALL - 48, WIDE, 48);
  ["#4c80b8", "#c06b4a", "#5fa36d", "#b9a13e"].forEach((colour, i) => box(colour, 20 + i * 42, TALL - 37, 28, 28, 7));
  return new Promise((done) => canvas.toBlob((blob) => done(blob!)));
}

/** Makes Rust's part of it up, and looks. `show`: what the page does with Rust's word. */
export async function look(show: (how: string, about: string) => void, how: string): Promise<void> {
  const trouble = how === "permission" || how === "refused" || how === "failed" ? how : null;
  const news: Look = { id: 1, trouble, size: [WIDE, TALL], display: 0, displays: how === "two" ? 2 : 1, pointer: how === "mouse" ? [0.127, 0.0975] : null, points: !trouble };
  if (how === "over") news.part = { x: 680 / WIDE, y: 470 / TALL, w: 500 / WIDE, h: 190 / TALL };
  // `&point=<changed|not>`: something else stands there now, or it isn't to be pointed at.
  const point = new URLSearchParams(location.search).get("point");
  Bridge.pointAt = async () => { if (point) throw point; };
  Bridge.lookPicture = async () => (await desktop()).arrayBuffer();
  Bridge.lookNow = async (display = 0) => (show("look", JSON.stringify({ ...news, display })), null);
  await Bridge.lookNow();
  if (how !== "part") return;
  // The message, as somebody marks it: once the picture is there, and lies still.
  const el = document.querySelector<HTMLElement>(".look")!;
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  await wait(500);
  while (!el.classList.contains("there")) await wait(50);
  el.setPointerCapture = () => {};
  const { left, top, width, height } = el.getBoundingClientRect();
  for (const [type, x, y] of [["pointerdown", 0.345, 0.42], ["pointermove", 0.5, 0.55], ["pointerup", 0.625, 0.625]] as const) {
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: left + x * width, clientY: top + y * height }));
  }
}

export function answerTo(errand: Errand): string {
  switch (errand) {
    case "how": return said("1. **Yeniden dene**'ye bas.\n2. Yine olmazsa **Ayrıntılar**'ı aç.\n3. İnternet bağlantına bak: 0x80072EE7, güncelleme sunucusunun adresi bulunamadı demek.", "1. Press **Try again**.\n2. If it fails again, open **Details**.\n3. Check your connection: 0x80072EE7 means the address of the update server wasn't found.")
      .replace(/^(1\..*)$/m, `$1\n::point {"at":[0.518,0.552,0.601,0.589],"off":[0.004,0.007],"name":"${said("Yeniden dene", "Try again")}"}`)
      .replace(/^(2\..*)$/m, `$1\n::point {"at":[0.444,0.552,0.51,0.589],"off":[0.004,0.007],"name":"${said("Ayrıntılar", "Details")}"}`);
    case "words": return said("Güncelleme yüklenemedi\nPaket listesi alınamadı (hata 0x80072EE7).", "The update couldn't be installed\nThe list of packages didn't come (0x80072EE7).");
    case "translate": return said("Güncelleme yüklenemedi\nPaket listesi gelmedi (0x80072EE7).", "The update couldn't be installed\nThe list of packages didn't come (0x80072EE7).");
    default: return said("Bir **güncelleme hatası**: bilgisayarın yeni paketlerin listesini alamamış. Kodu, sunucunun adresinin bulunamadığını söylüyor; çoğunlukla internet bağlantısındandır.", "An **update error**: your computer couldn't get the list of new packages. The code says the server's address wasn't found, which is mostly the connection.");
  }
}
