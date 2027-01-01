// Draws the app's icons (src/baykus/app-icon.ts) with headless Edge or Chrome
// from a running dev server, and packs them for each system:
//
//   src-tauri/icons/    32x32.png, 128x128.png and 128x128@2x.png (Linux, the readmes
//                       and Settings), icon.ico (Windows and its installer),
//                       icon.icns (macOS) and tray-template.png (the macOS menu bar)
//   website/public/     favicon.ico, icon-192.png, apple-touch-icon.png, and keeper.webp,
//                       the owl of the first page until its engine runs
//   integrations/chatgpt-web/extension/icons/    the browser extension's
//
//   npm run dev                   # terminal 1
//   npm run icons                 # terminal 2
//
// Environment:
//   NOBI_URL    dev server (default http://127.0.0.1:1420)
//   NOBI_EDGE   path to Edge, Chrome or Chromium (default: Edge on Windows, google-chrome elsewhere)

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "..");
const icons = join(root, "src-tauri", "icons");
const website = join(root, "website", "public");
const extension = join(root, "integrations", "chatgpt-web", "extension", "icons");
const url = `${process.env.NOBI_URL ?? "http://127.0.0.1:1420"}/?demo=app-icon&lang=en&still=1`;
const browser =
  process.env.NOBI_EDGE ??
  (process.platform === "win32"
    ? "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
    : process.platform === "darwin"
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : "google-chrome");

const dom = execFileSync(
  browser,
  [
    "--headless=new",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--no-sandbox",
    "--force-device-scale-factor=1",
    "--force-color-profile=srgb",
    "--virtual-time-budget=15000",
    "--dump-dom",
    url,
  ],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
);
const match = /<pre id="art">([\s\S]*?)<\/pre>/.exec(dom);
if (!match) {
  console.error("No pictures on the page. Is the dev server running?");
  process.exit(1);
}
const art = JSON.parse(match[1].replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
const png = (name) => Buffer.from(art[name], "base64");

/** One picture of an .ico the way Windows has always read it: a bottom-up 32-bit bitmap, then its mask. */
function bitmap(size) {
  const raw = Buffer.from(art[`win-${size}-raw`], "base64");
  const maskRow = Math.ceil(size / 32) * 4;
  const out = Buffer.alloc(40 + size * size * 4 + maskRow * size);
  out.writeUInt32LE(40, 0);
  out.writeInt32LE(size, 4);
  out.writeInt32LE(size * 2, 8); // the picture and its mask
  out.writeUInt16LE(1, 12); // planes
  out.writeUInt16LE(32, 14); // bits per pixel
  out.writeUInt32LE(size * size * 4 + maskRow * size, 20);
  const mask = 40 + size * size * 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
      const row = size - 1 - y;
      const to = 40 + (row * size + x) * 4;
      const alpha = raw[from + 3];
      out[to] = raw[from + 2];
      out[to + 1] = raw[from + 1];
      out[to + 2] = raw[from];
      out[to + 3] = alpha;
      if (alpha === 0) out[mask + row * maskRow + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return out;
}

/**
 * Windows: bitmaps up to 128 px and a PNG at 256, which every reader of icons
 * knows. Tauri takes the first one for the tray and the windows: the 32 px one.
 * `light`: every one a PNG, as every browser reads them.
 */
function ico(sizes, light = false) {
  const files = sizes.map((size) => (size < 256 && !light ? bitmap(size) : png(`win-${size}`)));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2); // icon
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((size, i) => {
    const o = 6 + 16 * i;
    head[o] = size >= 256 ? 0 : size;
    head[o + 1] = size >= 256 ? 0 : size;
    head.writeUInt16LE(1, o + 4); // planes
    head.writeUInt16LE(32, o + 6); // bits per pixel
    head.writeUInt32LE(files[i].length, o + 8);
    head.writeUInt32LE(offset, o + 12);
    offset += files[i].length;
  });
  return Buffer.concat([head, ...files]);
}

/** Apple's packing of one channel: 1 to 128 bytes as they are, or 3 to 130 times the same one. */
function packed(channel) {
  const out = [];
  const same = (i, n) => i + n <= channel.length && channel.subarray(i, i + n).every((v) => v === channel[i]);
  for (let i = 0; i < channel.length; ) {
    if (same(i, 3)) {
      let n = 3;
      while (n < 130 && same(i, n + 1)) n++;
      out.push(n + 125, channel[i]);
      i += n;
    } else {
      const from = i;
      while (i < channel.length && i - from < 128 && !same(i, 3)) i++;
      out.push(i - from - 1, ...channel.subarray(from, i));
    }
  }
  return Buffer.from(out);
}

/** The small macOS pictures' pixels, one channel after the other: red, green, blue, alpha. */
function channels(size) {
  const raw = Buffer.from(art[`mac-${size}-raw`], "base64");
  return [0, 1, 2, 3].map((c) => Uint8Array.from({ length: size * size }, (_, i) => raw[i * 4 + c]));
}
const argb = (size) => {
  const [r, g, b, a] = channels(size);
  return Buffer.concat([Buffer.from("ARGB"), packed(a), packed(r), packed(g), packed(b)]);
};
const rgb = (size) => Buffer.concat(channels(size).slice(0, 3).map(packed));
const mask = (size) => channels(size)[3];

/** macOS: an "icns" header, then (type, length, data) entries. */
function icns(entries) {
  const parts = entries.map(([type, data]) => {
    const head = Buffer.alloc(8);
    head.write(type, 0, "ascii");
    head.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([head, data]);
  });
  const head = Buffer.alloc(8);
  head.write("icns", 0, "ascii");
  head.writeUInt32BE(8 + parts.reduce((n, b) => n + b.length, 0), 4);
  return Buffer.concat([head, ...parts]);
}

const files = [
  [icons, "32x32.png", png("win-32")],
  [icons, "128x128.png", png("win-128")],
  [icons, "128x128@2x.png", png("win-256")],
  [icons, "icon.ico", ico([32, 16, 20, 24, 40, 48, 64, 128, 256])],
  // What Apple's iconutil makes of an iconset: every size, plain and @2x. The two smallest are no
  // PNGs: macOS draws a PNG in a small slot (icp4, icp5) as noise. is32 to l8mk are the same two for
  // a reader that does not know ic04 and ic05.
  [icons, "icon.icns", icns([
    ["ic04", argb(16)], ["ic05", argb(32)], ["is32", rgb(16)], ["s8mk", mask(16)], ["il32", rgb(32)], ["l8mk", mask(32)],
    ["ic07", png("mac-128")], ["ic08", png("mac-256")], ["ic09", png("mac-512")], ["ic10", png("mac-1024")],
    ["ic11", png("mac-32")], ["ic12", png("mac-64")], ["ic13", png("mac-256")], ["ic14", png("mac-512")],
  ])],
  [icons, "tray-template.png", png("glyph-36")],
  [website, "favicon.ico", ico([16, 32, 48], true)],
  [website, "icon-192.png", png("win-192")],
  [website, "apple-touch-icon.png", png("whole-180")],
  [website, "keeper.webp", png("keeper")],
  ...[16, 32, 48, 128].map((size) => [extension, `${size}.png`, png(`win-${size}`)]),
];
for (const [dir, name, data] of files) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), data);
  console.log(`${name.padEnd(18)} ${String(Math.round(data.length / 1024)).padStart(4)} KB  ${dirname(join(dir, name)).slice(root.length + 1)}`);
}
