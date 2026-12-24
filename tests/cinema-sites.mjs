// Stands in for YouTube, Vimeo and Twitch where they can't be reached, to try the window to watch in
// (src-tauri/src/cinema.rs) in the real app: their players' names and messages, a picture that moves, a tone.
//
//   node tests/cinema-sites.mjs [8790]
//   NOBI_CINEMA_AT=http://127.0.0.1:8790 <a debug build of Nobi>
//
// Every link works. These don't play, as on the real ones: YouTube's forbidden__ (150: its owner lets nobody frame
// it), whoever comes without a Referer (153), Vimeo's 404, its 500, whose player is there and gives up, and its 501,
// protected against copying, which waits for a key that isn't there. And these only once somebody has pressed their
// picture, as where a web view lets nothing begin by itself: YouTube's pressme____, Vimeo's 405, Twitch's channel
// pressme. A link with a list has three videos.

import { createServer } from "node:http";

/** The page around a video: a picture and a tone, and `told` for what the parent page wants of it. It is on once its tone is. */
const frame = (title, script, shy = false) => `<!doctype html><meta charset="utf-8"><title>${title}</title>
<style>html,body{margin:0;height:100%;background:#12324a;overflow:hidden}canvas{width:100%;height:100%;display:block}</style>
<canvas width="640" height="360"></canvas><audio src="/tone.wav" loop></audio>
<script>
const sound = document.querySelector("audio"), art = document.querySelector("canvas").getContext("2d");
const video = { at: 0, long: 212, on: false, rate: 1, since: 0 };
const now = () => Math.min(video.long, video.at + (video.on ? (performance.now() - video.since) / 1000 * video.rate : 0));
sound.muted = new URLSearchParams(location.search).get("muted") === "1";
let shy = ${shy};
addEventListener("click", () => { shy = false; void told("play"); });
/** What came of "play": true when it is heard, and else the browser's word for why not. */
let became = () => {};
async function told(what, value) {
  if (what === "play") {
    let why = shy ? "NotAllowedError" : "";
    if (!why) await sound.play().catch((err) => { why = err.name; });
    video.at = now(); video.since = performance.now(); video.on = !why;
    return became(why || true);
  }
  video.at = now(); video.since = performance.now();
  if (what === "pause") { video.on = false; sound.pause(); }
  if (what === "to") video.at = value;
  if (what === "rate") video.rate = sound.playbackRate = value;
  if (what === "volume") sound.volume = value;
}
navigator.mediaSession && (navigator.mediaSession.metadata = new MediaMetadata({ title: ${JSON.stringify(title)}, artist: "A stand-in" }));
setInterval(() => {
  const t = now();
  art.fillStyle = "#12324a"; art.fillRect(0, 0, 640, 360);
  art.fillStyle = "#ffb454"; art.beginPath(); art.arc(320 + 240 * Math.cos(t), 180 + 110 * Math.sin(2 * t), 26, 0, 7); art.fill();
  art.fillStyle = "#fff"; art.font = "600 30px system-ui"; art.fillText(${JSON.stringify(title)}, 24, 48);
  art.font = "24px system-ui"; art.fillText(Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0") + (video.on ? "" : "  ❙❙"), 24, 334);
}, 66);
${script}
</script>`;

const YOUTUBE_FRAME = (id) => frame(id === "jNQXAC9IVRw" ? "Me at the zoo" : `Video ${id}`, `
addEventListener("message", (e) => told(...e.data));
became = (is) => parent.postMessage({ became: is }, "*");
parent.postMessage({ from: document.referrer }, "*");`, /^pressme/.test(id));

const VIMEO_FRAME = (id) => frame("Vimeo " + id, `
const say = (what) => parent.postMessage(JSON.stringify(what), "*");
const DOES = { play: ["play"], pause: ["pause"], setCurrentTime: ["to", "seeked"], setPlaybackRate: ["rate", "playbackratechange"], setVolume: ["volume"] };
became = (is) => say(is === true ? { event: "playing", data: { seconds: now(), duration: video.long } } : { event: "error", data: { name: is, message: "It may not begin by itself", method: "play" } });
addEventListener("message", ({ data: { method, value } }) => {
  if (DOES[method]) void told(DOES[method][0], value);
  const answers = { getVideoTitle: document.title, getDuration: video.long, getPlaybackRate: video.rate, getVolume: sound.volume };
  if (method in answers) say({ method, value: answers[method] });
  const event = method === "play" || method === "pause" ? method : DOES[method]?.[1];
  if (event) say({ event, data: { seconds: now(), duration: video.long, playbackRate: video.rate } });
});
${id === "404" ? 'say({ event: "error", data: { name: "NotFoundError", message: "It is not there", method: "ready" } });' : id === "500" ? `
told = async (what) => { if (what === "play") say({ event: "error", data: { name: "PlaybackError", message: "An error occurred during playback." } }); };
say({ event: "ready" });
setTimeout(told, 800, "play");` : id === "501" ? `
told = async () => {};
say({ event: "ready" });
for (const event of ["bufferstart", "bufferend", "drminitfailed", "play"]) say({ event, data: {} });` : `
say({ event: "ready" });
setInterval(() => video.on && say({ event: "timeupdate", data: { seconds: now(), duration: video.long, percent: now() / video.long } }), 250);
setTimeout(() => { void told("play"); if (!shy) say({ event: "play", data: {} }); }, 300);`}`, id === "405");

const YOUTUBE = `(() => {
class Player {
  constructor(id, o) {
    Object.assign(this, { o, s: -1, t: Number(o.playerVars.start ?? 0), r: 1, v: 100, index: 0 });
    this.all = o.playerVars.list ? [o.videoId ?? "aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"] : null;
    this.frame = Object.assign(document.createElement("iframe"), { allow: "autoplay; encrypted-media", referrerPolicy: "strict-origin-when-cross-origin" });
    document.getElementById(id).replaceWith(this.frame);
    addEventListener("message", (e) => {
      if (e.source !== this.frame.contentWindow) return;
      if (e.data.became) return this.go(e.data.became === true ? 1 : 5);
      if (!e.data.from) return o.events.onError({ data: 153 });
      if (this.id === "forbidden__") return o.events.onError({ data: 150 });
      if (!this.up) { this.up = true; o.events.onReady({ target: this }); }
      this.go(3); setTimeout(() => { this.tell("to", this.t); this.playVideo(); }, 400);
    });
    this.load(this.all ? 0 : -1);
  }
  load(index) { this.index = index; this.id = index < 0 ? this.o.videoId : this.all[index]; this.frame.src = this.o.host + "/embed/" + this.id; }
  tell(...what) { this.frame.contentWindow.postMessage(what, "*"); }
  tick() { if (this.s === 1) this.t += (Date.now() - this.since) / 1000 * this.r; this.since = Date.now(); }
  go(s) { this.tick(); this.s = s; this.o.events.onStateChange({ data: s }); }
  getPlayerState() { return this.s; } getCurrentTime() { this.tick(); return this.t; } getDuration() { return 212; }
  getPlaybackRate() { return this.r; } getVolume() { return this.v; } getPlaylist() { return this.all; } getPlaylistIndex() { return this.index; }
  getVideoData() { return { title: this.id === "jNQXAC9IVRw" ? "Me at the zoo" : "Video " + this.id, author: "A stand-in", isLive: false }; }
  playVideo() { this.tell("play"); } pauseVideo() { this.tell("pause"); this.go(2); }
  seekTo(s) { this.tick(); this.t = s; this.tell("to", s); this.o.events.onStateChange({ data: this.s }); }
  setPlaybackRate(r) { this.tick(); this.r = r; this.tell("rate", r); this.o.events.onPlaybackRateChange({ data: r }); }
  setVolume(v) { this.v = v; this.tell("volume", v / 100); }
  nextVideo() { this.t = 0; this.load(Math.min(2, this.index + 1)); } previousVideo() { this.t = 0; this.load(Math.max(0, this.index - 1)); }
}
window.YT = { Player }; setTimeout(() => window.onYouTubeIframeAPIReady?.(), 0); })();`;

const TWITCH = (host) => `(() => {
const names = ["READY", "PLAY", "PLAYING", "PAUSE", "ENDED", "OFFLINE", "ONLINE", "SEEK", "PLAYBACK_BLOCKED"];
class Player {
  constructor(id, o) {
    Object.assign(this, { o, hears: {}, t: 0, on: false, v: 1 });
    this.frame = Object.assign(document.createElement("iframe"), { allow: "autoplay", src: ${JSON.stringify(host)} + "/embed/" + (o.channel ?? o.video) });
    document.getElementById(id).append(this.frame);
    this.frame.onload = () => { if (o.parent[0] !== location.hostname) return; this.say("READY"); this.play(); };
    addEventListener("message", (e) => {
      if (e.source !== this.frame.contentWindow || !e.data.became) return;
      this.tick(); this.on = e.data.became === true;
      this.say(this.on ? "PLAYING" : "PLAYBACK_BLOCKED");
    });
  }
  addEventListener(name, f) { (this.hears[name] ??= []).push(f); }
  say(name) { for (const f of this.hears[Player[name]] ?? []) f(); }
  tell(...what) { this.frame.contentWindow.postMessage(what, "*"); }
  tick() { if (this.on) this.t += (Date.now() - this.since) / 1000; this.since = Date.now(); }
  play() { this.tell("play"); this.say("PLAY"); }
  pause() { this.tick(); this.on = false; this.tell("pause"); this.say("PAUSE"); }
  seek(s) { this.tick(); this.t = s; this.tell("to", s); } getCurrentTime() { this.tick(); return this.t; } getDuration() { return 212; }
  getVolume() { return this.v; } setVolume(v) { this.v = v; this.tell("volume", v); }
}
for (const name of names) Player[name] = name.toLowerCase();
window.Twitch = { Player }; })();`;

/** Half a minute of a soft tune, 8 kHz. */
function tone() {
  const [rate, n] = [8_000, 8_000 * 32];
  const data = Buffer.alloc(44 + 2 * n);
  data.write("RIFF"); data.writeUInt32LE(36 + 2 * n, 4); data.write("WAVEfmt ", 8); data.writeUInt32LE(16, 16); data.writeUInt32LE(0x10001, 20);
  data.writeUInt32LE(rate, 24); data.writeUInt32LE(2 * rate, 28); data.writeUInt32LE(0x100002, 32); data.write("data", 36); data.writeUInt32LE(2 * n, 40);
  const notes = [262, 330, 392, 330];
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(6_000 * Math.sin((2 * Math.PI * notes[Math.floor(i / rate) % 4] * i) / rate) * Math.exp(-2 * ((i / rate) % 1))), 44 + 2 * i);
  return data;
}

const port = Number(process.argv[2] ?? 8790);
const sound = tone();
createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://stand-in");
  const [, kind, id = ""] = pathname.split("/");
  console.log(pathname, "| Referer:", req.headers.referer ?? "none");
  const html = kind === "embed" ? YOUTUBE_FRAME(id) : kind === "video" ? VIMEO_FRAME(id) : null;
  const js = pathname === "/youtube.js" ? YOUTUBE : pathname === "/twitch.js" ? TWITCH(`http://${req.headers.host}`) : null;
  if (pathname === "/tone.wav") res.writeHead(200, { "Content-Type": "audio/wav", "Accept-Ranges": "none" }).end(sound);
  else if (html ?? js) res.writeHead(200, { "Content-Type": html ? "text/html; charset=utf-8" : "text/javascript" }).end(html ?? js);
  else res.writeHead(404).end();
}).listen(port, "127.0.0.1", () => console.log(`YouTube, Vimeo and Twitch stand at http://127.0.0.1:${port}`));
