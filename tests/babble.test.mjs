// The mascot murmurs along as it speaks (src/core/voice.ts `babble`).

import assert from "node:assert/strict";
import test from "node:test";

const { VOICE_RATE, babble, loudness, renderVoice } = await import("../src/core/voice.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

test("every mascot murmurs in a voice of its own, as long as it speaks, and well below its calls", () => {
  for (const theme of Object.keys(MASCOT_THEMES)) {
    for (const [seconds, tune] of [[0.4, "down"], [1.4, "up"], [9, "down"]]) {
      const sound = babble(theme, seconds, tune, 7);
      const lasts = sound.length / VOICE_RATE;
      assert.ok(sound.every((v) => Number.isFinite(v) && Math.abs(v) <= 1), theme);
      assert.ok(lasts >= Math.min(seconds, 2) * 0.7 && lasts <= 2.6, `${theme}: ${lasts} s for ${seconds}`);
      assert.ok(loudness(sound) > 0.02 && loudness(sound) < loudness(renderVoice(theme, "poke")) * 0.75, `${theme}: ${loudness(sound)}`);
    }
  }
});

test("no two sentences sound the same, and the same one always does", () => {
  const [a, b, c] = [babble("owl", 1, "down", 1), babble("owl", 1, "down", 1), babble("owl", 1, "down", 2)];
  assert.deepEqual(a, b);
  assert.ok(a.length !== c.length || a.some((v, i) => v !== c[i]));
});
