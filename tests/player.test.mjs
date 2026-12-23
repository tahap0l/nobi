// What is worked out of what a player says of itself.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isSong, landed, nextRate, nextRepeat, placeNow, songNote, songOf, spoken, stopsIn, told } from "../src/core/player.ts";

const song = (more = {}) => ({
  title: "Bir Parça", artist: "Biri", source: "spotify", player: "Spotify", playing: true, artwork: null, canPrevious: true, canToggle: true, canNext: true,
  positionMs: 60_000, durationMs: 200_000, canSeek: true, shuffle: false, repeat: "off", watched: true, ...more,
});

test("a song moves on by itself, as fast as it plays, and not past its end", () => {
  assert.equal(placeNow(song(), 1_000, 6_000), 65_000);
  assert.equal(placeNow(song({ rate: 2 }), 1_000, 6_000), 70_000);
  assert.equal(placeNow(song({ playing: false }), 1_000, 6_000), 60_000);
  assert.equal(placeNow(song(), 0, 900_000), 200_000);
  assert.equal(placeNow(song({ positionMs: null, durationMs: null }), 0, 0), 0);
});

test("what a press does is shown before the player says so", () => {
  assert.equal(told(song(), "pause").playing, false);
  assert.equal(told(song({ playing: false }), "play").playing, true);
  assert.equal(told(song(), "seek", 90_000).positionMs, 90_000);
  assert.equal(told(song(), "shuffle-on").shuffle, true);
  assert.equal(told(song(), "repeat-one").repeat, "one");
  assert.equal(told(song(), "rate", 1.5).rate, 1.5);
  assert.deepEqual(told(song(), "next"), song(), "which song comes next only the player knows");
});

test("after a jump the place the player has left is not believed, for a moment", () => {
  const jump = { song: songOf(song()), to: 120_000, at: 10_000 };
  const heard = (positionMs, now, more = {}) => landed(song({ positionMs, ...more }), jump, now).positionMs;
  assert.equal(heard(60_300, 10_300), 120_300, "the old place");
  assert.equal(heard(120_250, 10_300), 120_250, "it has arrived");
  assert.equal(heard(60_300, 10_300, { playing: false }), 120_000, "a song that waits doesn't move on");
  assert.equal(heard(65_000, 15_000), 65_000, "later it is what the player says: it didn't jump, or the user moved it");
  assert.equal(heard(1_000, 10_300, { title: "Next" }), 1_000, "another song begins where it begins");
  assert.equal(landed(song(), null, 0).positionMs, 60_000);
});

test("the speed goes round, from wherever it was", () => {
  const all = [];
  for (let r = 1, i = 0; i < 5; i++) all.push((r = nextRate(r)));
  assert.deepEqual(all, [1.25, 1.5, 2, 1, 1.25]);
  assert.deepEqual([nextRate(undefined), nextRate(0.5), nextRate(1.5015), nextRate(3)], [1.25, 1, 2, 1]);
});

test("repeat goes from all to this one to off", () => {
  assert.deepEqual([undefined, "off", "all", "one"].map(nextRepeat), ["all", "all", "one", "off"]);
});

test("ten seconds back are for what one listens to by the sentence", () => {
  assert.equal(spoken(song()), false);
  assert.equal(spoken(song({ video: true })), true);
  assert.equal(spoken(song({ durationMs: 45 * 60_000 })), true, "a podcast");
  assert.equal(spoken(song({ shuffle: undefined, repeat: undefined })), true, "a page in a browser");
  assert.equal(spoken(song({ shuffle: undefined })), false);
  assert.equal(spoken(song({ canSeek: false, video: true })), false, "there is no going back");
  assert.equal(spoken(song({ durationMs: null, video: true })), false, "a station");
});

test("a kept song is one line of the day", () => {
  assert.equal(songNote(song()), "♪ Bir Parça — Biri");
  assert.equal(songNote(song({ artist: "" })), "♪ Bir Parça");
  assert.equal(songNote(song({ title: "A\n B " })), "♪ A B — Biri");
  assert.ok(songNote(song({ title: "x".repeat(400) })).length <= 200, "a note has no more room (agenda.rs MAX_TEXT)");
  assert.deepEqual([isSong(songNote(song())), isSong("♪♪ choir"), isSong("Call mum")], [true, false, false]);
});

test("when the music is to stop", () => {
  assert.equal(stopsIn(song(), 0), null);
  assert.equal(stopsIn(song({ stops: { minutes: 0 } }), 0), null, "after this song: nobody counts");
  assert.equal(stopsIn(song({ stops: { minutes: 15, at: 90_000 } }), 30_000), 60_000);
  assert.equal(stopsIn(song({ stops: { minutes: 15, at: 90_000 } }), 95_000), 0);
  assert.equal(stopsIn(null, 0), null);
});
