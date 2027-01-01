// Which microphone and which speaker a talk goes through (src/core/audio-devices.ts): kept by id and by name, and
// the system's own where the chosen one isn't there.

import assert from "node:assert/strict";
import { test } from "node:test";
import { chosenOf, devicesOf, loudOf, openMic, toSpeaker } from "../src/core/audio-devices.ts";

const LISTED = [
  { kind: "audioinput", deviceId: "default", label: "Default - Desk microphone (Realtek)" },
  { kind: "audioinput", deviceId: "communications", label: "Communications - Headset (Jabra Evolve2 65) (0b0e:24c9)" },
  { kind: "audioinput", deviceId: "m1", label: "Desk microphone (Realtek)" },
  { kind: "audioinput", deviceId: "m2", label: "Headset (Jabra Evolve2 65) (0b0e:24c9)" },
  { kind: "audioinput", deviceId: "m2", label: "Headset (Jabra Evolve2 65) (0b0e:24c9)" },
  { kind: "audiooutput", deviceId: "s1", label: "Speakers (Realtek)" },
  { kind: "videoinput", deviceId: "c1", label: "Camera" },
];

test("the devices to choose from are the real ones, each once, by the name people know", () => {
  assert.deepEqual(devicesOf(LISTED, "audioinput"), [{ id: "m1", name: "Desk microphone (Realtek)" }, { id: "m2", name: "Headset (Jabra Evolve2 65)" }]);
  assert.deepEqual(devicesOf(LISTED, "audiooutput"), [{ id: "s1", name: "Speakers (Realtek)" }]);
  // Without an open microphone the web view keeps the names to itself: nothing to choose from.
  assert.deepEqual(devicesOf([{ kind: "audioinput", deviceId: "", label: "" }, { kind: "audioinput", deviceId: "x", label: "" }], "audioinput"), []);
});

test("a choice is found by its id, and by its name once the id is another", () => {
  const mics = devicesOf(LISTED, "audioinput");
  assert.equal(chosenOf(mics, { id: "m2", name: "Headset (Jabra Evolve2 65)" })?.id, "m2");
  assert.equal(chosenOf(mics, { id: "old-id", name: "Headset (Jabra Evolve2 65)" })?.id, "m2", "the web view gave it a new id");
  // Two of the same name: the id says which.
  const twins = [{ id: "a", name: "USB mic" }, { id: "b", name: "USB mic" }];
  assert.equal(chosenOf(twins, { id: "b", name: "USB mic" })?.id, "b");
  assert.equal(chosenOf(mics, { id: "gone", name: "Webcam" }), null, "unplugged");
  assert.equal(chosenOf(mics, { id: "", name: "" }), null, "none was chosen: the system's");
});

/** A web view with these microphones; `known`: the ids it still takes. Says what was opened, and what closed. */
function media(known = ["m1", "m2"], listed = LISTED) {
  const opened = [];
  const closed = [];
  const stream = (id) => ({
    id,
    getTracks: () => [{ stop: () => closed.push(id) }],
    getAudioTracks: () => [{ getSettings: () => ({ deviceId: id || "m1" }) }],
  });
  return {
    opened,
    closed,
    async getUserMedia({ audio }) {
      const id = audio.deviceId?.exact ?? "";
      opened.push(id);
      if (id && !known.includes(id)) throw Object.assign(new Error("no such device"), { name: "OverconstrainedError" });
      return stream(id);
    },
    enumerateDevices: async () => listed,
  };
}

test("the chosen microphone is opened by its id, with what the talk asks of it", async () => {
  const web = media();
  let asked;
  const get = web.getUserMedia;
  web.getUserMedia = (constraints) => ((asked = constraints), get(constraints));
  const stream = await openMic({ id: "m2", name: "Headset (Jabra Evolve2 65)" }, { echoCancellation: true }, web);
  assert.equal(stream.id, "m2");
  assert.deepEqual(asked, { audio: { echoCancellation: true, deviceId: { exact: "m2" } } });
  assert.deepEqual(web.opened, ["m2"], "and no other");
});

test("no choice is the system's own, and nothing is looked up for it", async () => {
  const web = media();
  web.enumerateDevices = async () => assert.fail("nobody has to know the names");
  assert.equal((await openMic({ id: "", name: "" }, {}, web)).id, "");
  assert.deepEqual(web.opened, [""]);
});

test("an id the web view no longer knows is found again by the name, and the system's is closed for it", async () => {
  // The ids are new (WebKit gives them anew), the headset is still there as "m2".
  const web = media(["m1", "m2"]);
  const stream = await openMic({ id: "yesterdays-id", name: "Headset (Jabra Evolve2 65)" }, {}, web);
  assert.equal(stream.id, "m2");
  assert.deepEqual(web.opened, ["yesterdays-id", "", "m2"]);
  assert.deepEqual(web.closed, [""], "two open microphones would be one too many");
});

test("an unplugged microphone falls back to the system's", async () => {
  const web = media(["m1"], LISTED.filter((d) => d.deviceId !== "m2" && !d.label.includes("Jabra")));
  const stream = await openMic({ id: "m2", name: "Headset (Jabra Evolve2 65)" }, {}, web);
  assert.equal(stream.id, "");
  assert.deepEqual(web.closed, []);
  // It is the system's own already: not opened a second time.
  const same = media(["m1"]);
  same.enumerateDevices = async () => [{ kind: "audioinput", deviceId: "m1", label: "Desk microphone (Realtek)" }];
  assert.equal((await openMic({ id: "", name: "Desk microphone (Realtek)" }, {}, same)).id, "");
  assert.deepEqual(same.opened, [""]);
});

test("no microphone at all is said as the web view says it", async () => {
  const web = media();
  web.getUserMedia = async () => {
    throw Object.assign(new Error("denied"), { name: "NotAllowedError" });
  };
  await assert.rejects(openMic({ id: "m1", name: "Desk microphone (Realtek)" }, {}, web), { name: "NotAllowedError" });
});

test("the sound goes to the chosen speaker, by id or by name, and stays with the system's otherwise", async () => {
  const web = media();
  const plays = (known) => {
    const set = [];
    return { set, setSinkId: async (id) => (known.includes(id) ? void set.push(id) : Promise.reject(new Error("NotFoundError"))) };
  };
  let audio = plays(["s1"]);
  await toSpeaker(audio, { id: "s1", name: "Speakers (Realtek)" }, web);
  assert.deepEqual(audio.set, ["s1"]);
  audio = plays(["s1"]);
  await toSpeaker(audio, { id: "old", name: "Speakers (Realtek)" }, web);
  assert.deepEqual(audio.set, ["s1"], "found again by its name");
  audio = plays(["s1"]);
  await toSpeaker(audio, { id: "s9", name: "Kitchen" }, web);
  assert.deepEqual(audio.set, [], "unplugged: it plays where the system says, and nothing is thrown");
  await toSpeaker(audio, { id: "", name: "" }, web);
  assert.deepEqual(audio.set, []);
  // A web view that can't choose (WebKit): nothing to do, and no harm.
  await toSpeaker({}, { id: "s1", name: "Speakers (Realtek)" }, web);
});

test("a level is nothing for silence and grows with the sound", () => {
  const wave = (swing) => Uint8Array.from({ length: 512 }, (_, i) => 128 + Math.round(swing * Math.sin(i / 3)));
  assert.equal(loudOf(wave(0)), 0);
  assert.equal(loudOf(new Uint8Array(0)), 0);
  const [soft, loud] = [loudOf(wave(6)), loudOf(wave(60))];
  assert.ok(soft > 0.1 && soft < loud && loud <= 1, `${soft} ${loud}`);
  assert.equal(loudOf(wave(127)), 1, "never more than all of it");
});
