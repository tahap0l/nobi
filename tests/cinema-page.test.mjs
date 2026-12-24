// What the page of the window to watch in does with each site's player (src-tauri/src/cinema/page.js). The
// players here only write down what they are told; Rust's side of it is tested in cinema.rs.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { fire } from "./fake-dom.mjs";

const read = (name) => readFileSync(new URL(`../src-tauri/src/cinema/${name}`, import.meta.url), "utf8");
const [markup, code] = [read("page.html"), read("page.js")];
const HOME = "https://io.github.tahap0l.nobi";
const WORDS = { lang: "tr", site: "YouTube", out: "Open in the browser", end: "Close", again: "Try again", not: "Not here", net: "No player", codec: "These packages:", package: null };
const EVERYTHING = ["mp4a", "opus", "avc1", "vp9", "av01"];

/** The page with its script run for `what`; `takes`: the kinds of sound and picture the web view has something for. */
function open(what, { words = {}, takes = EVERYTHING } = {}) {
  const parts = Object.fromEntries([...markup.matchAll(/<(\w+)[^>]* id="(\w+)"/g)].map(([, tag, id]) => [id, Object.assign(document.createElement(tag), { id })]));
  parts.box.append(parts.player);
  parts.sorry.hidden = true;
  const page = { title: "", hidden: false, head: document.createElement("head"), createElement: document.createElement, getElementById: (id) => parts[id], hears: {}, addEventListener(type, f) { this.hears[type] = f; } };
  const timers = [];
  const world = {
    document: page, location: { origin: HOME, hostname: new URL(HOME).hostname }, navigator: { onLine: true }, URL, URLSearchParams,
    MediaSource: { isTypeSupported: (type) => takes.some((kind) => type.includes(kind)) }, hears: {}, addEventListener(type, f) { this.hears[type] = f; },
    setTimeout: (f, ms) => timers.push({ f, ms }), setInterval: (f, ms) => timers.push({ f, ms }),
  };
  world.window = world;
  createContext(world);
  runInContext(`${code}\ncinema(${JSON.stringify(what)}, ${JSON.stringify({ ...WORDS, ...words })});`, world);
  return { world, parts, page, timers, says: () => JSON.parse(page.title), script: page.head.children[0], after: (ms) => timers.filter((t) => t.ms === ms).forEach((t) => t.f()) };
}

const YOUTUBE = { site: "youtube", script: "https://www.youtube.com/iframe_api", host: "https://www.youtube-nocookie.com", id: "jNQXAC9IVRw", list: "", key: "", channel: false, at: 0 };

/** YouTube's player, as its page describes it. */
function youtube(what = {}, more) {
  const it = open({ ...YOUTUBE, ...what }, more);
  const said = [];
  const now = { state: -1, at: 0, rate: 1, volume: 80, list: null, index: -1, name: "Me at the zoo", live: false };
  const tell = (name) => (...args) => said.push([name, ...args].join(" "));
  let options;
  it.world.YT = {
    Player: class {
      constructor(id, o) { options = o; assert.equal(id, "player"); }
      getPlayerState() { return now.state; } getCurrentTime() { return now.at; } getDuration() { return 19.04; } getPlaybackRate() { return now.rate; }
      getVolume() { return now.volume; } getVideoData() { return { title: now.name, author: "jawed", isLive: now.live }; } getPlaylist() { return now.list; } getPlaylistIndex() { return now.index; }
      playVideo = tell("play"); pauseVideo = tell("pause"); seekTo = tell("seek"); setPlaybackRate = tell("rate"); nextVideo = tell("next"); previousVideo = tell("previous");
      setVolume(v) { now.volume = v; said.push(`volume ${Math.round(v)}`); }
    },
  };
  it.world.onYouTubeIframeAPIReady?.();
  return { ...it, now, said, options, state(n) { now.state = n; options.events.onStateChange({ data: n }); } };
}

test("YouTube's player is told who frames it, and speaks the user's language", () => {
  const { options, script } = youtube();
  assert.equal(script.src, YOUTUBE.script);
  assert.equal(options.host, YOUTUBE.host);
  assert.equal(options.videoId, "jNQXAC9IVRw");
  assert.deepEqual({ ...options.playerVars }, { autoplay: 1, playsinline: 1, rel: 0, fs: 0, hl: "tr", origin: HOME });
  const list = youtube({ id: "", list: "PLa", at: 0 }).options;
  assert.equal(list.videoId, undefined);
  assert.deepEqual([list.playerVars.listType, list.playerVars.list, list.playerVars.start], ["playlist", "PLa", undefined]);
  assert.equal(youtube({ at: 90 }).options.playerVars.start, 90);
});

test("the title says how it stands, and only when that changes", () => {
  const it = youtube();
  assert.deepEqual(it.says(), { state: -1 });
  it.options.events.onReady();
  it.state(1);
  assert.deepEqual(it.says(), { state: 1, at: 0, long: 19, rate: 1, rates: true, next: false, previous: false, name: "Me at the zoo", by: "jawed" });
  assert.equal(it.parts.name.textContent, "Me at the zoo · jawed");
  it.now.at = 5.04;
  it.after(5_000);
  assert.equal(it.says().at, 5);
  Object.assign(it.now, { list: ["a", "b", "c"], index: 1 });
  it.state(1);
  assert.deepEqual([it.says().next, it.says().previous], [true, true]);
  it.now.live = true;
  it.state(1);
  assert.deepEqual([it.says().long, it.says().rates], [0, false], "one that is filmed right now has no end");
});

test("Rust's calls reach the player", () => {
  const it = youtube();
  // Before there is one they are lost, and nothing breaks.
  it.world.nobi.pause();
  it.options.events.onReady();
  const { nobi } = it.world;
  nobi.play(); nobi.pause(); nobi.to(12.5); nobi.rate(1.5); nobi.next(); nobi.previous();
  assert.deepEqual(it.said, ["play", "pause", "seek 12.5 true", "rate 1.5", "next", "previous"]);
});

test("it gets quieter while Nobi listens, and as loud as before", () => {
  const it = youtube();
  it.options.events.onReady();
  const { nobi } = it.world;
  nobi.hush(1);
  nobi.hush(0.5);
  nobi.hush(0.5);
  nobi.hush(1);
  assert.deepEqual(it.said, ["volume 40", "volume 80"], "once each");
  nobi.hush(0.5);
  it.now.volume = 65;
  nobi.hush(1);
  assert.equal(it.now.volume, 65, "somebody turned it meanwhile: that stays");
});

test("what doesn't play here says so, and offers the browser", () => {
  const it = youtube();
  it.options.events.onError({ data: 153 });
  assert.deepEqual(it.says(), { state: -1, error: "153" });
  assert.equal(it.parts.why.textContent, "Not here");
  assert.ok(it.parts.box.hidden && !it.parts.sorry.hidden && it.parts.lacks.hidden && !it.parts.again.hidden);
  assert.equal(it.parts.box.children.length, 0, "its player is gone, and can't be heard");
  fire(it.parts.site, "click");
  assert.deepEqual(it.says(), { state: -1, error: "153", press: "out", n: 1 });
  fire(it.parts.again, "click");
  assert.equal(it.says().press, "again");
  it.world.nobi.play();

  const offline = open(YOUTUBE);
  offline.script.onerror();
  assert.deepEqual([offline.says().error, offline.parts.why.textContent], ["net", "No player"]);
  const slow = open(YOUTUBE);
  slow.after(25_000);
  assert.deepEqual([slow.says().error, slow.parts.why.textContent], ["late", "Not here"]);
});

test("Linux without a site's sound or picture names the packages, and asks nobody", () => {
  const names = { package: "gstreamer1.0-libav gstreamer1.0-plugins-bad" };
  const it = open(YOUTUBE, { words: names, takes: [] });
  assert.equal(it.script, undefined);
  assert.equal(it.says().error, "codec");
  assert.deepEqual([it.parts.why.textContent, it.parts.lacks.textContent, it.parts.again.hidden], ["These packages:", names.package, true]);

  const plays = (takes, words = names) => ["youtube", "vimeo", "twitch"].filter((site) => open({ ...YOUTUBE, site }, { words, takes }).says().error !== "codec").join(" ");
  assert.equal(plays(["mp4a", "avc1"]), "youtube vimeo twitch");
  assert.equal(plays(["opus", "vp9"]), "youtube", "as in the AppImage: the other two have H.264 and AAC alone");
  assert.equal(plays(["mp4a", "opus"]), "", "a sound without a picture is no video");
  assert.equal(plays([], { package: null }), "youtube vimeo twitch", "only Linux is asked");

  const image = open({ ...YOUTUBE, site: "vimeo" }, { words: { package: "" }, takes: ["opus", "vp9"] });
  assert.deepEqual([image.says().error, image.parts.why.textContent, image.parts.lacks.hidden], ["codec", "Not here", true], "to an AppImage no package helps");
});

test("what is there and doesn't begin says so, and stays as the site shows it", () => {
  const it = youtube();
  it.options.events.onReady();
  it.state(3);
  assert.equal(it.says().state, 3);
  it.after(12_000);
  assert.deepEqual([it.says().state, it.parts.box.hidden, it.parts.sorry.hidden], [5, false, true]);
  it.world.nobi.play();
  assert.deepEqual(it.said, ["play"], "it can still be told to");
  it.state(1);
  assert.equal(it.says().state, 1);
  it.state(3);
  assert.equal(it.says().state, 3, "from now on it only waits for more");

  const paused = youtube();
  paused.options.events.onReady();
  paused.state(2);
  paused.after(12_000);
  assert.equal(paused.says().state, 2, "somebody paused it");
});

test("the strip: a press moves the window, its two buttons open the browser and close it", () => {
  const it = youtube();
  const press = (over, button = 0) => fire(it.parts.strip, "mousedown", { button, target: { closest: () => over } });
  press(null);
  assert.deepEqual([it.says().press, it.says().n], ["drag", 1]);
  press(null);
  assert.equal(it.says().n, 2, "a second one is told as well");
  press("a button");
  press(null, 2);
  assert.equal(it.says().n, 2);
  fire(it.parts.out, "click");
  assert.deepEqual([it.says().press, it.says().n], ["out", 3]);
  fire(it.parts.end, "click");
  assert.equal(it.says().press, "end");
  assert.deepEqual([it.parts.out.title, it.parts.end.title, it.parts.site.textContent], ["Open in the browser", "Close", "Open in the browser"]);
});

test("a window that can't be seen doesn't play", () => {
  const it = youtube();
  it.options.events.onReady();
  it.page.hidden = true;
  it.page.hears.visibilitychange();
  assert.deepEqual(it.said, ["pause"]);
});

test("Vimeo's player talks by messages, and nobody else is heard", () => {
  const it = open({ site: "vimeo", script: "", host: "https://player.vimeo.com", id: "76979871", list: "", key: "8272103f6e", channel: false, at: 62 });
  const [frame] = it.parts.box.children;
  assert.equal(frame.src, "https://player.vimeo.com/video/76979871?autoplay=1&playsinline=1&dnt=1&h=8272103f6e#t=62s");
  const told = [];
  frame.contentWindow = { postMessage: (what, to) => { assert.equal(to, "https://player.vimeo.com"); told.push(what); } };
  const hear = (data, more = {}) => it.world.hears.message({ source: frame.contentWindow, origin: "https://player.vimeo.com", data, ...more });
  hear({ event: "ready" }, { origin: "https://elsewhere.example" });
  hear({ event: "ready" }, { source: {} });
  hear("no json");
  hear({ event: "constructor" });
  assert.equal(told.length, 0);
  hear(JSON.stringify({ event: "ready" }));
  assert.ok(told.some((m) => m.method === "addEventListener" && m.value === "ended") && told.some((m) => m.method === "getVideoTitle"));
  hear({ method: "getVideoTitle", value: "The New Vimeo Player" });
  hear({ method: "getPlaybackRate", value: 1 });
  hear({ event: "bufferstart", data: {} });
  hear({ event: "bufferend", data: {} });
  assert.equal(it.says().state, -1, "it has something to play, and doesn't play it");
  hear({ event: "play", data: {} });
  assert.equal(it.says().state, 3, "it was told to");
  hear({ event: "playing", data: {} });
  hear({ event: "timeupdate", data: { seconds: 63.21, duration: 100, percent: 0.6 } });
  assert.deepEqual([it.says().state, it.says().at], [1, 0], "four times a second is too often to pass on");
  hear({ event: "bufferstart", data: {} });
  assert.equal(it.says().state, 3);
  hear({ event: "timeupdate", data: { seconds: 63.5, duration: 100, percent: 0.6 } });
  assert.equal(it.says().state, 1, "it goes on, so it waits no more");
  hear({ event: "seeked", data: { seconds: 70 } });
  assert.deepEqual(it.says(), { state: 1, at: 70, long: 100, rate: 1, rates: true, name: "The New Vimeo Player", by: "" });
  told.length = 0;
  const { nobi } = it.world;
  nobi.pause(); nobi.to(5); nobi.rate(2); nobi.next(); nobi.hush(0.5);
  assert.deepEqual(told.map((m) => `${m.method} ${m.value ?? ""}`.trim()), ["pause", "setCurrentTime 5", "setPlaybackRate 2", "setVolume 0.5"]);
  hear({ event: "error", data: { name: "NotAllowedError", method: "play" } });
  assert.equal(it.says().error, undefined, "a press on it is all it wants");
  hear({ event: "error", data: { name: "PasswordError", method: "ready" } });
  assert.equal(it.says().error, "PasswordError");
});

test("a video Vimeo's player gives up on says so, unless it finds another way", () => {
  const vimeo = () => {
    const it = open({ site: "vimeo", script: "", host: "https://player.vimeo.com", id: "76979871", list: "", key: "", channel: false, at: 0 }, { words: { site: "Vimeo" } });
    const [frame] = it.parts.box.children;
    frame.contentWindow = { postMessage() {} };
    const hear = (event, data = {}) => it.world.hears.message({ source: frame.contentWindow, origin: "https://player.vimeo.com", data: { event, data } });
    hear("ready");
    return { ...it, hear };
  };
  const hurt = { name: "PlaybackError", message: "An error occurred during playback." };
  const lost = vimeo();
  lost.hear("error", hurt);
  assert.deepEqual([lost.says().state, lost.says().error, lost.parts.sorry.hidden], [-1, undefined, true], "it may find another way");
  lost.after(5000);
  assert.equal(lost.says().error, "PlaybackError");
  assert.deepEqual([lost.parts.why.textContent, lost.parts.sorry.hidden, lost.parts.site.textContent, lost.parts.lacks.hidden], ["Not here", false, "Open in the browser", true]);

  const found = vimeo();
  found.hear("error", hurt);
  found.hear("play");
  found.hear("playing");
  found.after(5000);
  assert.deepEqual([found.says().state, found.says().error], [1, undefined]);
  found.hear("error", hurt);
  found.after(5000);
  assert.equal(found.says().error, undefined, "what has begun has its own words for it");

  const late = vimeo();
  late.after(12000);
  assert.equal(late.says().state, 5);
  late.world.nobi.play();
  late.hear("error", hurt);
  late.after(5000);
  assert.equal(late.says().error, "PlaybackError", "told to play, it says that it can't");

  // One that is protected against copying: its player goes on waiting, and its page is told.
  const guarded = vimeo();
  guarded.hear("bufferstart");
  guarded.hear("drminitfailed");
  guarded.hear("play");
  assert.equal(guarded.says().state, 3);
  guarded.after(5000);
  assert.deepEqual([guarded.says().error, guarded.parts.why.textContent, guarded.parts.sorry.hidden], ["drm", "Not here", false]);
});

test("Twitch is told the page's host, and where to begin", () => {
  const twitch = (what) => {
    const it = open({ site: "twitch", script: "https://player.twitch.tv/js/embed/v1.js", host: "https://player.twitch.tv", list: "", key: "", channel: false, at: 0, ...what });
    const hears = {};
    let options;
    const p = { getCurrentTime: () => 8, getDuration: () => 60, getVolume: () => 1 };
    it.world.Twitch = { Player: Object.assign(function (_, o) { options = o; Object.assign(this, p, { addEventListener: (event, f) => { hears[event] = f; } }); }, Object.fromEntries(["READY", "PLAY", "PLAYING", "PAUSE", "ENDED", "OFFLINE", "PLAYBACK_BLOCKED"].map((n) => [n, n.toLowerCase()]))) };
    it.script.onload();
    return { ...it, hears, options };
  };
  const video = twitch({ id: "1234567890", at: 3723 });
  assert.deepEqual(JSON.parse(JSON.stringify(video.options)), { width: "100%", height: "100%", autoplay: true, parent: ["io.github.tahap0l.nobi"], video: "1234567890", time: "1h2m3s" });
  video.hears.ready();
  video.hears.playing();
  assert.deepEqual([video.says().state, video.says().at, video.says().long], [1, 8, 60]);
  video.hears.pause();
  assert.equal(video.says().state, 2);
  const live = twitch({ id: "somebody", channel: true });
  assert.equal(live.options.channel, "somebody");
  live.hears.ready();
  live.hears.playing();
  assert.deepEqual([live.says().name, live.says().long, live.says().rates], ["somebody", 0, false]);
  live.hears.offline();
  assert.equal(live.says().state, 0);
});
