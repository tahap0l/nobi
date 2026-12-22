// The app's icons, as scripts/gen-icons.mjs packs them: every size each system
// asks for, in a format it can read.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const icons = join(root, "src-tauri", "icons");
const extension = join(root, "integrations", "chatgpt-web", "extension");

/** Width and height of a PNG. */
function png(data) {
  assert.equal(data.subarray(0, 8).toString("latin1"), "\x89PNG\r\n\x1a\n");
  return [data.readUInt32BE(16), data.readUInt32BE(20)];
}

test("the PNG icons have the size their name says", () => {
  const sizes = { "32x32.png": 32, "128x128.png": 128, "128x128@2x.png": 256, "icon.png": 512, "tray-template.png": 36 };
  for (const [name, size] of Object.entries(sizes)) assert.deepEqual(png(readFileSync(join(icons, name))), [size, size], name);
});

test("the Windows icon has every size, the 32 px one first", () => {
  const data = readFileSync(join(icons, "icon.ico"));
  assert.equal(data.readUInt16LE(2), 1);
  const sizes = [];
  for (let i = 0; i < data.readUInt16LE(4); i++) {
    const entry = 6 + 16 * i;
    const size = data[entry] || 256;
    const picture = data.subarray(data.readUInt32LE(entry + 12)).subarray(0, data.readUInt32LE(entry + 8));
    sizes.push(size);
    if (size === 256) {
      assert.deepEqual(png(picture), [256, 256]);
      continue;
    }
    // A bitmap: its header, the picture and its mask on top of each other, 32 bits a pixel.
    assert.equal(picture.readUInt32LE(0), 40, `${size} px`);
    assert.deepEqual([picture.readInt32LE(4), picture.readInt32LE(8), picture.readUInt16LE(14)], [size, size * 2, 32]);
    assert.equal(picture.length, 40 + size * size * 4 + Math.ceil(size / 32) * 4 * size);
  }
  // Tauri shows the first one in the tray and on the windows.
  assert.equal(sizes[0], 32);
  assert.deepEqual(sizes.toSorted((a, b) => a - b), [16, 20, 24, 32, 40, 48, 64, 128, 256]);
});

test("the macOS icon has every slot, and no PNG where macOS draws one as noise", () => {
  const data = readFileSync(join(icons, "icon.icns"));
  assert.equal(data.subarray(0, 4).toString("latin1"), "icns");
  assert.equal(data.readUInt32BE(4), data.length);
  const slots = new Map();
  for (let at = 8; at < data.length; at += data.readUInt32BE(at + 4)) {
    slots.set(data.subarray(at, at + 4).toString("latin1"), data.subarray(at + 8, at + data.readUInt32BE(at + 4)));
  }
  const pngs = { ic07: 128, ic08: 256, ic09: 512, ic10: 1024, ic11: 32, ic12: 64, ic13: 256, ic14: 512 };
  for (const [slot, size] of Object.entries(pngs)) assert.deepEqual(png(slots.get(slot)), [size, size], slot);
  for (const slot of ["ic04", "ic05"]) assert.equal(slots.get(slot).subarray(0, 4).toString("latin1"), "ARGB", slot);
  assert.equal(slots.get("s8mk").length, 16 * 16);
  assert.equal(slots.get("l8mk").length, 32 * 32);
  for (const slot of ["icp4", "icp5", "icp6"]) assert.ok(!slots.has(slot), slot);
});

test("the installer, the uninstaller and the browser extension carry the icon", () => {
  const { nsis } = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8")).bundle.windows;
  assert.equal(nsis.installerIcon, "icons/icon.ico");
  assert.equal(nsis.uninstallerIcon, "icons/icon.ico");
  const manifest = JSON.parse(readFileSync(join(extension, "manifest.json"), "utf8"));
  for (const [size, file] of Object.entries(manifest.icons)) {
    assert.deepEqual(png(readFileSync(join(extension, file))), [Number(size), Number(size)], file);
  }
});
