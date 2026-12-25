// The mascots' voices (src/core/voice.ts) and their sentences (src/core/speech.ts).

import assert from "node:assert/strict";
import { test } from "node:test";
import { MASCOT_THEMES } from "../src/core/mascot-theme.ts";
import { toneOf } from "../src/core/character.ts";
import { Speech, pickVoice, spoken, voicesFor } from "../src/core/speech.ts";
import { VOICE_MOODS, VOICE_RATE, loudness, renderVoice } from "../src/core/voice.ts";

const THEMES = Object.keys(MASCOT_THEMES);

test("every mascot has a call for everything it can say, short and never too loud", () => {
  for (const theme of THEMES) {
    for (const mood of VOICE_MOODS) {
      const what = `${theme} ${mood}`;
      const sound = renderVoice(theme, mood);
      const seconds = sound.length / VOICE_RATE;
      assert.ok(seconds >= 0.06 && seconds <= 1.7, `${what}: ${seconds.toFixed(2)} s`);
      let peak = 0;
      for (const v of sound) {
        assert.ok(Number.isFinite(v), what);
        peak = Math.max(peak, Math.abs(v));
      }
      assert.ok(peak > 0.1 && peak <= 1, `${what}: peak ${peak.toFixed(2)}`);
      const loud = loudness(sound);
      assert.ok(loud > 0.1 && loud < 0.22, `${what}: loudness ${loud.toFixed(3)}`);
      // It neither starts nor stops with a click.
      assert.ok(Math.abs(sound[0]) < 0.05 && Math.abs(sound[sound.length - 1]) < 0.02, `${what}: clicks`);
    }
  }
});

test("a poke is answered at once: that call is the shortest", () => {
  for (const theme of THEMES) {
    const length = (mood) => renderVoice(theme, mood).length;
    assert.ok(length("poke") <= VOICE_RATE * 0.45, theme);
    assert.ok(length("poke") < length("done"), theme);
  }
});

test("a call always sounds like itself, and like nobody else's", () => {
  const seen = new Map();
  for (const theme of THEMES) {
    for (const mood of VOICE_MOODS) {
      const a = renderVoice(theme, mood);
      assert.deepEqual(a, renderVoice(theme, mood), `${theme} ${mood} changes from one time to the next`);
      const key = Buffer.from(a.buffer).toString("base64");
      assert.ok(!seen.has(key), `${theme} ${mood} is ${seen.get(key)}'s`);
      seen.set(key, `${theme} ${mood}`);
    }
  }
});

/** What an ear gets of a sound: how loud it is in 26 bands from 120 Hz to 8 kHz, a hundred times a second. */
function heard(sound) {
  const [size, hop, bands] = [1024, 320, 26];
  const frames = [];
  for (let at = 0; at < sound.length - size / 2; at += hop) {
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    for (let i = 0; i < size; i++) re[i] = (sound[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
    for (let i = 1, j = 0; i < size; i++) {
      let b = size >> 1;
      for (; j & b; b >>= 1) j ^= b;
      j ^= b;
      if (i < j) [re[i], re[j]] = [re[j], re[i]];
    }
    for (let len = 2; len <= size; len *= 2) {
      for (let k = 0; k < len / 2; k++) {
        const [c, s] = [Math.cos((-2 * Math.PI * k) / len), Math.sin((-2 * Math.PI * k) / len)];
        for (let p = k; p < size; p += len) {
          const q = p + len / 2;
          const [x, y] = [re[q] * c - im[q] * s, re[q] * s + im[q] * c];
          [re[q], im[q], re[p], im[p]] = [re[p] - x, im[p] - y, re[p] + x, im[p] + y];
        }
      }
    }
    const loud = new Float64Array(bands).fill(1e-7);
    for (let k = 1; k < size / 2; k++) {
      const band = Math.floor((bands * Math.log((k * VOICE_RATE) / size / 120)) / Math.log(8000 / 120));
      if (band >= 0 && band < bands) loud[band] += re[k] ** 2 + im[k] ** 2;
    }
    frames.push(loud.map(Math.log));
  }
  return frames;
}

/** How far two sounds are apart, however fast each of them goes: 0 is the same. */
function apart(a, b) {
  const step = (x, y) => Math.sqrt(x.reduce((sum, v, i) => sum + (v - y[i]) ** 2, 0) / x.length);
  let row = [[0, 0], ...b.map(() => [Infinity, 0])];
  for (const x of a) {
    const next = [[Infinity, 0]];
    b.forEach((y, j) => {
      const [sum, n] = [row[j], row[j + 1], next[j]].reduce((best, way) => (way[0] < best[0] ? way : best));
      next.push([sum + step(x, y), n + 1]);
    });
    row = next;
  }
  const [sum, n] = row[b.length];
  return sum / n;
}

test("an alarm cannot be taken for a question, nor for something that is done", () => {
  for (const theme of THEMES) {
    const alarm = heard(renderVoice(theme, "alarm"));
    for (const mood of ["ask", "done"]) {
      const far = apart(alarm, heard(renderVoice(theme, mood)));
      assert.ok(far > 1.8, `${theme}: alarm and ${mood} are ${far.toFixed(2)} apart`);
    }
  }
});

test("a line of the island is read as somebody would say it", () => {
  assert.equal(spoken("✓ shop-web finished"), "shop web finished");
  assert.equal(spoken("⚠ my_app/api: something"), "my app api: something");
  assert.equal(spoken("↻  a\u0007b"), "a b");
  assert.equal(spoken("Dikkat! ödeme-servisi tehlikeli"), "Dikkat! ödeme servisi tehlikeli");
  assert.equal(spoken("✓ "), "");
  assert.ok(spoken("x".repeat(900)).length <= 160);
});

test("only a voice that speaks the language is ever used", () => {
  const voices = [
    { name: "Tolga", lang: "tr-TR" },
    { name: "Zira", lang: "en-US" },
    { name: "Hazel", lang: "en-GB" },
    { name: "Yelda", lang: "tr_TR" },
    { name: "Hanhan", lang: "zh-TW" },
    { name: "Huihui", lang: "zh-CN" },
    { name: "Maria", lang: "pt-BR" },
    { name: "Helia", lang: "pt-PT" },
  ];
  assert.deepEqual(voicesFor(voices, "tr").map((v) => v.name), ["Tolga", "Yelda"]);
  assert.equal(pickVoice(voices, "tr", "").name, "Tolga");
  assert.equal(pickVoice(voices, "tr", "Yelda").name, "Yelda");
  assert.equal(pickVoice(voices, "tr", "Zira").name, "Tolga", "a voice of another language is not used, picked or not");
  assert.equal(pickVoice(voices, "de", ""), null, "silence rather than German in English");
  assert.equal(pickVoice(voices, "zh-Hant", "").name, "Hanhan");
  assert.equal(pickVoice(voices, "zh-Hans", "").name, "Huihui");
  assert.equal(pickVoice(voices, "pt-BR", "").name, "Maria");
});

test("each mascot talks in a tone every engine can speak", () => {
  for (const theme of THEMES) {
    const { pitch, rate } = toneOf(theme);
    assert.ok(pitch >= 0.5 && pitch <= 2 && rate >= 0.8 && rate <= 1.25, theme);
  }
  assert.ok(toneOf("canary").pitch > toneOf("lion").pitch);
});

test("while somebody talks with the mascot nothing is read out, and the last news of that time is told after it", () => {
  const said = [];
  const { later } = Speech;
  Speech.later = (line) => void said.push(line);
  Speech.apply({ speak: true, soundEnabled: true, soundVolume: 0.35, speakVoice: "", mascotTheme: "owl" }, "en");
  try {
    Speech.hold(true);
    Speech.say("shop needs approval", 0.5, true);
    Speech.say("bank finished");
    assert.deepEqual(said, []);
    Speech.hold(false);
    assert.deepEqual(said, ["shop needs approval"], "a request before other news");
  } finally {
    Speech.later = later;
  }
});
