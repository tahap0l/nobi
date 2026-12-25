// The style sheets: what every class has to leave alone.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";

const src = new URL("../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const under = (dir, end) =>
  readdirSync(dir).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(path).isDirectory() ? under(path, end) : name.endsWith(end) ? [path] : [];
  });
const short = (path) => path.slice(src.length).replace(/^\/+/, "");

/** Every style sheet but two: tones.css is where the numbers stand, and the ring's place is reckoned to the pixel in Rust. */
const sheets = under(src.replace(/\/$/, ""), ".css").filter((path) => !/(tones|ring)\.css$/.test(path));

/** What a style sheet says, declaration by declaration: `[sheet, selector, property, value]`. */
function* declarations(path) {
  const css = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/url\("[^"]*"\)/g, "url()");
  for (const [, selector, body] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    for (const part of body.split(";")) {
      const [, prop, value] = /^\s*([\w-]+)\s*:\s*([\s\S]*?)\s*$/.exec(part) ?? [];
      if (prop) yield [short(path), selector.trim().split("\n").at(-1), prop, value];
    }
  }
}

/** Letters that are part of a drawing: they are as large as the drawing is. */
const DRAWN = {
  ".media-small.is-one::after": "the 1 where the arrows meet",
  ".media-ten span": "the 10 in the arrow that skips ten seconds",
  ".small .given-look, .small .given-look.picture": "the kind of a file on a sheet of 24 px",
};

const SIZE = /^var\(--t-(meta|small|body|lead|title|head|number)\)$/;
const WEIGHT = /^var\(--w-(book|medium|bold)\)$/;
const CORNER = /^(0|50%|inherit|var\(--r-(mark|small|control|card|shell|full)\)|calc\(var\(--r-(mark|small|control|card|shell)\) [-+/*] [\d.]+(px)?\))$/;
const TIME = /^(0s|var\(--d-(fast|state|move|light|tick)\))$/;
const CURVE = /^(linear|ease-in-out|steps\(.*\)|var\(--ease-(out|in|spring)\))$/;

/** Cut at `by` where no bracket is open. */
function cut(value, by) {
  const out = [""];
  let deep = 0;
  for (const c of value) {
    if (c === "(") deep++;
    else if (c === ")") deep--;
    if (!deep && by.test(c)) out.push("");
    else out[out.length - 1] += c;
  }
  return out.map((x) => x.trim()).filter(Boolean);
}

/** What is wrong with a declaration; null for nothing. */
function wrongWith([, selector, prop, value]) {
  if (/var\(--faint\)/.test(value)) return "there are three greys: --text, --text-2, --muted";
  if (/cubic-bezier/.test(value)) return "a curve of its own";
  if (prop === "font-size") return value === "inherit" || SIZE.test(value) || selector in DRAWN ? null : "a size of its own";
  if (prop === "font-weight") return value === "inherit" || WEIGHT.test(value) ? null : "a weight of its own";
  if (prop === "font") {
    if (value === "inherit") return null;
    const [first, second = ""] = cut(value, /\s/);
    const [weight, size] = /^var\(--w-/.test(first) ? [first, second] : [null, first];
    if (weight && !WEIGHT.test(weight)) return "a weight of its own";
    return SIZE.test(cut(size, /\//)[0]) ? null : "a size or a weight of its own";
  }
  if (/^border(-[a-z]+)*-radius$/.test(prop)) return cut(value, /[\s]/).every((corner) => CORNER.test(corner)) ? null : "a corner of its own";
  if (prop === "transition-duration") return value.split(",").every((time) => TIME.test(time.trim())) ? null : "a time of its own";
  if (prop === "transition" || prop === "animation") {
    for (const item of cut(value, /,/)) {
      const words = cut(item, /\s/);
      if (item === "none" || words[0].startsWith("var(--") && words.length === 1) continue;
      const times = words.filter((w) => /^(-?[\d.]+m?s|var\(--d-)/.test(w));
      const loops = words.includes("infinite") || words.some((w) => /^\d+$/.test(w));
      // What turns or breathes has a period of its own, and so has a sign that stands for longer than a second.
      const own = prop === "animation" && (loops || /^[1-9][\d.]*s$/.test(times[0] ?? ""));
      if (!own && times[0] && !TIME.test(times[0])) return `a time of its own: ${times[0]}`;
      const bare = words.find((w) => /^ease(-in|-out)?$/.test(w));
      if (bare) return `“${bare}” is the browser's: name one of --ease-out, --ease-in, --ease-spring`;
    }
  }
  return null;
}

test("sizes, weights, corners, times and curves are the ones of tones.css", () => {
  assert.ok(sheets.length > 12, `only ${sheets.length} sheets found`);
  // Whoever needs another one looks first whether one of these is meant; if none is, it goes into tones.css, for everybody.
  const wrong = sheets.flatMap((path) => [...declarations(path)].flatMap((d) => (wrongWith(d) ? [`${d[0]}  ${d[1]} { ${d[2]}: ${d[3]} }  ${wrongWith(d)}`] : [])));
  assert.deepEqual(wrong, []);
});

test("…and this test sees what it is there for", () => {
  const says = (prop, value, selector = ".x") => !!wrongWith(["x.css", selector, prop, value]);
  for (const [prop, value] of [
    ["font-size", "12.5px"], ["font-size", "0.9em"], ["font", "600 13px/1.3 var(--sans)"], ["font", "var(--w-bold) 13px var(--sans)"], ["font-weight", "650"],
    ["border-radius", "11px"], ["border-radius", "var(--r-card) 4px 0 0"], ["transition", "opacity 0.15s"], ["transition", "opacity var(--d-fast) ease"],
    ["transition", "transform var(--d-move) cubic-bezier(0.2, 0.9, 0.2, 1)"], ["animation", "rise 0.3s var(--ease-out)"], ["color", "var(--faint)"],
  ]) assert.ok(says(prop, value), `${prop}: ${value}`);
  for (const [prop, value] of [
    ["font-size", "var(--t-body)"], ["font", "var(--w-medium) var(--t-small)/1.4 var(--mono)"], ["font", "inherit"], ["border-radius", "var(--r-full) var(--r-full) 0 0"],
    ["border-radius", "calc(var(--r-mark) / 2)"], ["transition", "opacity var(--d-fast), transform var(--d-move) var(--ease-spring)"], ["transition", "none"],
    ["animation", "spin 0.8s linear infinite"], ["animation", "rise var(--d-move) var(--ease-out) both"],
  ]) assert.ok(!says(prop, value), `${prop}: ${value}`);
});

test("script names no size, corner or curve of its own either", () => {
  // The pictures (the installer's, the recap's, the mascots' own) are drawings; a demo's picture sheet is one too.
  const drawings = /^(baykus|demo|ui\/recap-image|talk\/[a-z]+-demo|i18n\/locales)/;
  const curves = [...readFileSync(new URL("tones.css", new URL("../src/", import.meta.url)), "utf8").matchAll(/--ease-\w+: (cubic-bezier\([^)]*\))/g)].map((m) => m[1]);
  assert.equal(curves.length, 3);
  const wrong = under(src.replace(/\/$/, ""), ".ts").filter((path) => !drawings.test(short(path))).flatMap((path) => {
    const text = readFileSync(path, "utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");
    const found = [...text.matchAll(/cubic-bezier\([^)]*\)/g)].map((m) => m[0]).filter((c) => !curves.includes(c));
    found.push(...[...text.matchAll(/(?:font-size|border-radius|font-weight|fontSize|fontWeight)\s*[:=]\s*["'`]?[\d.]+(?:px)?/g)].map((m) => m[0]));
    return found.map((what) => `${short(path)}: ${what}`);
  });
  assert.deepEqual(wrong, []);
});

test("what is hidden stays hidden, whatever its class says about display", () => {
  for (const file of ["src/style.css", "src/settings/settings.css"]) {
    const css = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.match(css, /^\[hidden\] \{ display: none !important; \}$/m, file);
  }
});
