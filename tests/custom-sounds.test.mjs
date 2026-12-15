import assert from "node:assert/strict";
import { test } from "node:test";
import { Sound, bytesOf } from "../src/core/sound.ts";

test("a file's bytes come back from its base64", () => {
  assert.deepEqual([...new Uint8Array(bytesOf("UklGRg=="))], [0x52, 0x49, 0x46, 0x46]);
});

test("what is not base64, or is empty, is no file", () => {
  assert.equal(bytesOf("not base64!"), null);
  assert.equal(bytesOf(""), null);
});

test("only a file named after a cue replaces one", () => {
  Sound.setCustom([
    { name: "finish", file: "finish.wav", data: "UklGRg==" },
    { name: "toString", file: "toString.wav", data: "UklGRg==" },
    { name: "song", file: "song.mp3", data: "UklGRg==" },
    { name: "deny", file: "deny.wav", data: "" },
  ]);
  assert.equal(Sound.hasCustom("finish"), true);
  assert.equal(Sound.hasCustom("deny"), false);
  assert.equal(Sound.hasCustom("toString"), false);
  assert.equal(Sound.hasCustom("song"), false);
  // Reading the folder again forgets the files that are gone.
  Sound.setCustom([]);
  assert.equal(Sound.hasCustom("finish"), false);
});
