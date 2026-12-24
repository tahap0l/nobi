// Makes the desktop mascot do what it can do, on a real screen with a real mouse, and prints one line for each movement: asked for how,
// seen or not, how far it moved, how long it took. The app is the published one; nothing in it is changed. What comes only once in many
// minutes comes sooner because its page's clock is put forward (`later`): the page then does what it would have done by itself.
//   Windows:  node probe/moves.mjs .\Nobi-setup.exe [STEPS OF SCALE] [ONLY]     Linux (slot 6 of nobi.sh):  node probe/moves.mjs - 0 [ONLY]
// ONLY: words with commas between them; only the parts whose name has one of them ("throw", "an agent", …).
// It goes over it in passes (MOVES=less,more,rights; all of them where it isn't said, each some twelve minutes at most):
//   less    "Animation effects" is off, and another program's window moves as an outline while it is dragged: what "Adjust for best performance"
//           leaves, and what GitHub's machine comes with. Nobody has said a word: it keeps still, and Settings says so. Then "Normal" is pressed there, and all of it has to move.
//   more    Both are on, as Windows comes; nothing is chosen in Nobi.
//   rights  Windows: a program of an administrator's is in front, and Nobi has the rights of an ordinary one.
// Whatever the switches were is put back in the end.
const P = await import(process.platform === "win32" ? "./moves-win.mjs" : "./moves-linux.mjs");
const { sleep, on } = P;
/** Whether the mouse lies in its corner. A touch without a movement of the mouse is taken for a key by Nobi: it is not touched there again. */
let parked = false;
const hand = (...words) => { if (/^(move|glide|flick|click|press|wheel)$/.test(words[0])) parked = false; return P.hand(...words); };
const [setup = "-", steps = "0", only = ""] = process.argv.slice(2);
const PASSES = (process.env.MOVES || (P.system === "windows" ? "less,more,rights" : "less,more")).split(",");
/** What it is about now: "less", "more", "rights". Has it been gone over once in this run, then what neither switch has to do with is left out. */
let pass = "", again = false, outline = false;

// ── What the page of the mascot is asked ─────────────────────────────────────
/** Put into its page once: counts what it draws, hears what it hears, notes what it asks of Rust. Changes nothing but the clock, when told. */
function spy() {
  if (window.__spy) return "there";
  const T = window.__TAURI_INTERNALS__, clock = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window), get = window.fetch.bind(window);
  const s = (window.__spy = { shift: 0, frames: 0, events: [], calls: [], cursor: null, was: null, rest: null });
  performance.now = () => clock() + s.shift;
  window.requestAnimationFrame = (then) => raf((t) => { s.frames++; then(t + s.shift); });
  window.fetch = (...a) => {
    const url = String(a[0]?.url ?? a[0]), cmd = /ipc/.test(url) ? decodeURIComponent(url.split("/").pop()) : "";
    const answer = get(...a);
    if (cmd === "buddy_cursor") answer.then((r) => r.clone().text()).then((t) => { s.cursor = t; }, () => {});
    else if (cmd.startsWith("buddy_") || cmd.startsWith("talk_")) { const c = [Math.round(clock()), cmd, "?"]; s.calls.push(c); answer.then((r) => r.clone().text()).then((t) => { c[2] = t.slice(0, 160); }, (e) => { c[2] = "failed " + e; }); }
    return answer;
  };
  for (const event of ["buddy-mood", "buddy-emote", "buddy-activity", "buddy-pastime", "buddy-come", "buddy-go", "buddy-do", "buddy-dropped", "buddy-flies", "buddy-ride", "buddy-air", "buddy-talks", "buddy-stand", "settings-changed"])
    T.invoke("plugin:event|listen", { event, target: { kind: "Any" }, handler: T.transformCallback((e) => s.events.push([Math.round(clock()), event, event === "settings-changed" ? null : e.payload])) }).catch((e) => s.events.push([0, event, "can't be heard: " + e]));
  const canvas = document.getElementById("mascot"), small = document.createElement("canvas"); small.width = 124; small.height = 156;
  const g = small.getContext("2d", { willReadFrequently: true });
  const look = () => { g.clearRect(0, 0, 124, 156); g.drawImage(canvas, 0, 0, 124, 156); return g.getImageData(0, 0, 124, 156).data; };
  const far = (a, b, i) => { const k = a[i + 3] / 255, m = b[i + 3] / 255; return Math.abs(a[i] * k - b[i] * m) + Math.abs(a[i + 1] * k - b[i + 1] * m) + Math.abs(a[i + 2] * k - b[i + 2] * m) + Math.abs(a[i + 3] - b[i + 3]) > 70; };
  /** What is drawn now becomes what later pictures are held against. */
  s.mark = () => { s.rest = s.was = look(); return "marked"; };
  /** What is drawn, in letters: 2 x 4 points each. */
  s.picture = () => {
    const d = look(), rows = [];
    for (let y = 0; y < 156; y += 4) { let row = ""; for (let x = 0; x < 124; x += 2) { let a = 0, l = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) { const p = ((y + j) * 124 + x + i) * 4; a += d[p + 3]; l += (d[p] * 2 + d[p + 1] * 5 + d[p + 2]) / 8 * (d[p + 3] / 255); } row += a < 300 ? " " : "@%#*+=-:."[Math.min(8, Math.floor((l / (a / 255)) / 28.5))]; } rows.push(row.trimEnd()); }
    return `${rows.join("\n").replace(/^\n+|\n+$/g, "") || "(nothing)"}\n${document.hidden ? "hidden" : "not hidden"}, at ${Math.round(clock())}`;
  };
  s.tell = () => {
    const d = look(); let drawn = 0, changed = 0, off = 0, pink = 0, left = 124, right = 0, top = 156, bottom = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 40) {
        const p = i / 4, x = p % 124, y = (p / 124) | 0; drawn++;
        if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
        if (d[i] > 205 && d[i + 1] < 130 && d[i + 2] > 90 && d[i + 2] < 210) pink++;
      }
      if (s.was && far(d, s.was, i)) changed++;
      if (s.rest && far(d, s.rest, i)) off++;
    }
    s.was = d;
    const now = clock(), out = { frames: s.frames, since: s.at ? now - s.at : 0, drawn, changed, off, pink, box: [left, top, right, bottom], carried: canvas.classList.contains("dragging"), opacity: canvas.style.opacity, at: [parseFloat(canvas.style.left), parseFloat(canvas.style.top)], hidden: document.hidden, cursor: s.cursor, events: s.events.splice(0), calls: s.calls.filter((c) => c[2] !== "?") };
    s.calls = s.calls.filter((c) => c[2] === "?"); s.frames = 0; s.at = now;
    return JSON.stringify(out);
  };
  return "put in";
}
const buddy = (js) => on("buddy", js);
/** A command of the island's page, or of another: the ones its own code uses. */
const ask = (page, cmd, args = {}) => on(page, `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).then((v) => JSON.stringify(v ?? null), (e) => "refused: " + e)`);
const tell = (event, payload) => ask("index", "buddy_tell", { event, payload });
const word = (what) => ask("index", "buddy_do", { what });
/** Its page's clock goes forward by so much. */
const later = (ms) => buddy(`(window.__spy.shift += ${ms}, "ok")`);
/** Something small happened: it is awake, and calm. */
const stir = () => tell("buddy-accent", null);

// ── Watching ─────────────────────────────────────────────────────────────────
const RATE = 100;
const page = async () => { const t = await buddy("window.__spy ? window.__spy.tell() : 'null'"); try { return JSON.parse(t) ?? {}; } catch { return { lost: String(t).slice(0, 80) }; } };
/** Looks ten times a second for `ms`, or until `until` says so; `during` goes on meanwhile. `seat`: a window whose place is of interest, too. */
async function watch(ms, { until, during, seat } = {}) {
  const from = Date.now(), all = [], done = during?.();
  let over = false; done?.then(() => (over = true));
  while (Date.now() - from < ms) {
    const at = Date.now(), [rect, p, on] = await Promise.all([P.window("mascot"), page(), seat ? P.at(seat) : null]);
    all.push({ t: at - from, rect, seat: on, ...p });
    if (until?.(all.at(-1), all) && (over || !done)) break;
    await sleep(Math.max(0, RATE - (Date.now() - at)));
  }
  await done;
  return summed(all);
}
function summed(all) {
  const rects = all.filter((s) => s.rect), first = rects[0]?.rect, last = rects.at(-1)?.rect;
  let far = 0, way = 0, begins = null, ends = null;
  for (let i = 1; i < rects.length; i++) {
    const [a, b] = [rects[i - 1].rect, rects[i].rect], step = Math.hypot(b.x - a.x, b.y - a.y);
    if (step >= 2) { begins ??= rects[i - 1].t; ends = rects[i].t; way += step; }
    far = Math.max(far, Math.hypot(b.x - first.x, b.y - first.y));
  }
  const pages = all.filter((s) => s.since > 0), time = pages.reduce((sum, s) => sum + s.since, 0);
  const events = all.flatMap((s) => s.events ?? []), calls = all.flatMap((s) => s.calls ?? []);
  const of = (name) => events.filter((e) => e[1] === name).map((e) => e[2]);
  return {
    all, first, last, far, way, took: begins === null ? 0 : ends - begins, begins, events, calls, of,
    asked: (cmd) => calls.filter((c) => c[1] === cmd).map((c) => { try { return JSON.parse(c[2]); } catch { return c[2]; } }),
    rate: time ? (1000 * pages.reduce((sum, s) => sum + s.frames, 0)) / time : 0,
    changed: Math.max(0, ...pages.map((s) => s.changed)), off: Math.max(0, ...pages.map((s) => s.off)), offs: pages.length ? pages.reduce((sum, s) => sum + s.off, 0) / pages.length : 0, low: Math.min(...pages.slice(Math.floor(pages.length / 2)).map((s) => s.off), 1e5), pink: Math.max(0, ...pages.map((s) => s.pink)),
    moves: pages.length ? pages.reduce((sum, s) => sum + s.changed, 0) / pages.length : 0, drawn: Math.max(0, ...pages.map((s) => s.drawn)),
    lost: all.find((s) => s.lost)?.lost, carried: all.some((s) => s.carried),
  };
}
/** How far it got in the tenth of a second after its fastest look. */
const first = (w) => Math.max(0, ...w.all.slice(1).map((s, i) => (s.rect && w.all[i].rect ? (Math.hypot(s.rect.x - w.all[i].rect.x, s.rect.y - w.all[i].rect.y) * RATE) / Math.max(1, s.t - w.all[i].t) : 0)));
const rests = (n = 5) => (_, all) => all.length > n && all.slice(-n).every((s) => s.rect && all.at(-n).rect && Math.hypot(s.rect.x - all.at(-n).rect.x, s.rect.y - all.at(-n).rect.y) < 2);

// ── What came of it ──────────────────────────────────────────────────────────
const lines = [];
const px = (v) => (v === undefined ? "?" : `${Math.round(v)} px`);
function say(name, seen, { asked = "", w, moved, took, note = "" } = {}) {
  const how = [asked && `asked: ${asked}`, moved ?? (w && w.far >= 2 ? `moved ${px(w.far)}` : ""), took ?? (w && w.took ? `in ${(w.took / 1000).toFixed(1)} s` : ""), note].filter(Boolean).join(" · ");
  const line = `${seen === null ? "  - " : seen ? "yes " : "NO  "} [${pass}] ${name.padEnd(46)} ${how}`;
  lines.push(line); console.log(line);
  if (seen === false) void picture(name).catch(() => {});
  if (seen === false && w) console.log(`       it heard ${JSON.stringify(w.events.slice(-8)).slice(0, 420)}\n       it asked ${JSON.stringify(w.calls.slice(-6)).slice(0, 420)}${w.lost ? `\n       the page: ${w.lost}` : ""}`);
}
/** What it looks like now, for a line that says NO. */
async function picture(name) {
  const p = String(await buddy("window.__spy ? window.__spy.picture() : ''"));
  if (p.trim()) console.log(`       what is drawn then (${name}):\n${p.split("\n").map((row) => `       |${row}`).join("\n")}`);
}
/** After three minutes without anybody at the island that nods off, and the mascot with it, whatever it is doing: the mouse goes there now and then. */
let visited = Date.now();
async function visit() {
  if (!screen || Date.now() - visited < 80_000) return;
  visited = Date.now(); const x = screen.whole[2] / 2;
  await hand("glide", x, 60, x, 5, 160); await sleep(500); await away(); await sleep(1200);
}
const ONCE = /goes and comes|a click beside|nobody touches|along with an agent|things of its own|somebody types|own panels|covered by/;
const part = async (name, what) => {
  if (only ? !only.split(",").some((word) => name.includes(word)) : again && ONCE.test(name)) return;
  await visit();
  console.log(`\n== ${new Date().toISOString().slice(14, 19)} ${name}`);
  try { await what(); } catch (e) { console.log(`       it broke off: ${e?.stack ?? e}`); }
};

// ── The mouse and the mascot ─────────────────────────────────────────────────
let screen, k = 1, corner;
/** At 100 % its window is 124 × 156, its feet 124 down in it. */
const foot = (r) => [r.x + r.w / 2, r.y + (r.h * 124) / 156];
const body = (r) => [Math.round(r.x + r.w / 2), Math.round(r.y + r.h * 0.6)];
const away = async () => { if (!parked) await hand("move", ...corner); parked = true; };
async function still() { await watch(4000, { until: rests() }); return P.window("mascot"); }
/** Awake and calm, and its eyes no longer after the mouse, which they follow for 2.6 s: what it looks like now is what later looks are held against. */
async function mark() { await away(); await still(); await stir(); await sleep(3400); await buddy("window.__spy.mark()"); await page(); }
/** Takes it to where its feet are at `to`, and lets go of it there: slowly, so that it is put down and not thrown. */
async function carry(to, { ms = 700, hold = 260, seat } = {}) {
  const from = await still(), [x, y] = body(from), f = foot(from), end = [Math.round(x + to[0] - f[0]), Math.round(y + to[1] - f[1])];
  let held = null, put = null;
  const w = await watch(ms + 5000, { seat, until: (_, all) => all.length > 12 && all.at(-1).t > ms + hold + 900 && rests(4)(_, all), during: async () => {
    await hand("move", x, y); await sleep(250); await hand("press", "down"); await sleep(120);
    // Where it is already it goes out and back: pressed and let go of on the spot it would be clicked.
    let [a, b] = [x, y]; if (Math.hypot(end[0] - x, end[1] - y) < 12 * k) { await hand("glide", x, y, (a = x + (x > screen.whole[2] / 2 ? -90 : 90) * k), b, 200); }
    await hand("glide", a, b, ...end, ms); await sleep(hold);
    // The button is still down: is it where the mouse has hold of it?
    const r = await P.window("mascot"); held = r && Math.hypot(r.x - from.x - (end[0] - x), r.y - from.y - (end[1] - y));
    await hand("press", "up"); await sleep(150); put = await P.window("mascot"); await away();
  } });
  return { ...w, held, put };
}
/** Off with it, so fast: from where it is, over so many pixels in so many milliseconds, and let go of on the way. */
async function flick(by, ms, { after, wait = 7000 } = {}) {
  const [x, y] = body(await still());
  return watch(wait, { until: (_, all) => all.at(-1).t > 1500 && rests(6)(_, all), during: async () => {
    await hand("move", x, y); await sleep(250); await hand("press", "down"); await sleep(100);
    await hand("flick", x, y, x + by[0], y + by[1], ms);
    if (after) await after(); else { await sleep(120); await away(); }
  } });
}
/** Thrown; once more if it was put down instead: on a busy computer the window comes too late after the mouse. */
async function thrown(by, ms) {
  const w = await flick(by, ms); if (w.of("buddy-flies").length) return w;
  console.log(`       it was put down instead of thrown (${JSON.stringify(w.of("buddy-dropped"))}): once more`);
  await inTheOpen(); return flick(by, ms);
}
const inTheOpen = async () => { const [x, y, w, h] = screen.work; await carry([x + w * 0.45, y + h * 0.55]); };
/** One stroll of its own: what the page asked for, and what came of it. */
async function strolls() {
  await away(); await stir(); await sleep(400); await later(45_000);
  const w = await watch(16_000, { until: (s, all) => { const way = all.flatMap((s) => s.calls ?? []).find((c) => c[1] === "buddy_stroll"); return s.t > (way ? 1200 : 9500) && (!way || way[2] === "null" || rests(6)(s, all)); } });
  return { w, way: w.asked("buddy_stroll")[0] };
}
const SEAT = () => { const [x, y, w, h] = screen.work; return [Math.round(x + w * 0.12), Math.round(y + h * 0.46), Math.round(w * 0.56), Math.round(h * 0.36)]; };
/** A window, and it sits on it. */
async function sits(id = "a", how) {
  await inTheOpen(); const at = SEAT(), seat = await hand("open", id, ...at, ...(how ? [how] : [])); await sleep(700);
  if (!Array.isArray(seat)) throw new Error(`no window: ${seat}`);
  const w = await carry([seat[0] + seat[2] * 0.45, seat[1] - 14 * k], { seat: id }), f = foot(w.last);
  return { w, seat, on: Math.abs(f[1] - seat[1]) <= 3 * k, off: f[1] - seat[1] };
}
const fell = (w) => w.of("buddy-flies").length > 0 && foot(w.last)[1] - foot(w.first)[1] > 40;
const drawnMore = (w) => `${w.offs.toFixed(0)} of ${w.drawn} points differ from its picture before (calm: ${calm.offs.toFixed(0)}), never less than ${w.low} at the end (calm: ${calm.low}), ${w.moves.toFixed(0)} change from look to look (calm: ${calm.moves.toFixed(0)})`;
/** It looks other than before, or moves more than while nothing goes on. */
const more = (w, by = 1.6) => w.offs > by * calm.offs || w.moves > by * calm.moves || w.low > 2 * calm.low + 200;

// ── Begin ────────────────────────────────────────────────────────────────────
P.install(setup);
if (Number(steps)) console.log("scale:", await P.scale?.(steps));
const CLOUD = { mascotTheme: "cloud", mascotOutfit: "none" };
async function begin(settings) {
  console.log(`\n######## [${pass}] Nobi with ${JSON.stringify(settings)}`);
  await P.start({ ...CLOUD, ...settings });
  screen = await hand("screen"); k = screen.scale; // Up there it never comes by itself: beside the mouse it would stay where it is.
  corner = [screen.work[0] + 6, screen.work[1] + 6];
  parked = false; await away();
  for (let i = 0; i < 40 && (await buddy(`(${spy})()`)) !== "put in"; i++) await sleep(500);
  await stir();
}
const asked = () => buddy(`matchMedia("(prefers-reduced-motion: reduce)").matches`);
/** What "How lively" has as chosen in the settings window; pressed: chosen there first. */
async function lively(press) {
  await ask("index", "open_settings_window", { tab: "maskot" });
  const has = () => on("settings", `document.querySelector("[data-fk^=buddyLively][aria-checked=true]")?.dataset.fk.split(":")[1] ?? null`);
  let is = null; for (let i = 0; i < 40 && !/^\w+$/.test((is = String(await has()))) | is === "null"; i++) await sleep(300);
  if (press) { await on("settings", `document.querySelector('[data-fk="buddyLively:${press}"]').click()`); await sleep(500); is = [is, await has()]; }
  return is;
}
const shut = () => ask("settings", "close_settings_window");
let calm = { offs: 400, moves: 80, low: 60 };

async function everything() {
console.log("screen", JSON.stringify(screen), "\nsystem", JSON.stringify(await hand("facts")));
console.log("page  ", await buddy(`JSON.stringify({ reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches, hidden: document.hidden, size: [innerWidth, innerHeight], scale: devicePixelRatio, web: navigator.userAgent.replace(/.*(Edg|AppleWebKit)/, "$1") })`));
console.log("quiet ", await ask("index", "quiet_state"), "  mascot", JSON.stringify(await P.window("mascot")));
const list = await hand("all"); if (Array.isArray(list)) console.log("windows that show, the front one first:\n  " + list.join("\n  "));
if (pass === "less") await part("nobody has said a word: it keeps still, and says so", async () => {
  say("the page hears that the system asks for less movement", (await asked()) === true, { note: `reduced motion: ${await asked()}` });
  await away(); await sleep(2500); await page(); const w = await watch(3000); say("it stands there and draws nothing", w.rate < 1 && !w.asked("buddy_stroll").length, { w, note: `${w.rate.toFixed(1)} drawings a second` });
  const { way, w: walk } = await strolls(); say("it doesn't stroll", !way && walk.far < 2, { w: walk, asked: "45 s later by its clock", note: way ? JSON.stringify(way) : "its page doesn't ask" });
  const [x, y, wide, high] = screen.work, to = [x + wide * 0.45, y + high * 0.55], c = await carry(to), f = foot(c.last);
  say("carried it goes along all the same", c.of("buddy-dropped").length > 0 && Math.hypot(f[0] - to[0], f[1] - to[1]) < 12 * k, { w: c, asked: "dragged with the mouse", note: `${px(c.held)} from the mouse while the button was down; its feet ${px(Math.hypot(f[0] - to[0], f[1] - to[1]))} from where they were let go of` });
  const w1 = await flick([-230 * k, -70 * k], 110); say("thrown it is only put down", !w1.of("buddy-flies").length && w1.of("buddy-dropped").length > 0, { w: w1, note: JSON.stringify(w1.of("buddy-dropped")) });
  const was = await lively(); say("Settings, How lively: Calm", was === "calm", { note: `chosen there: ${was}` });
  await page(); const chosen = await lively("normal"); say("Normal is pressed there, and is what is chosen", chosen[1] === "normal", { asked: "a press in the settings window", note: JSON.stringify(chosen) }); await shut();
  const shows = await watch(9000, { until: (s, all) => { const c = all.flatMap((s) => s.calls ?? []).find((c) => c[1] === "buddy_stroll"); return !!c && s.t > 1500 && rests(6)(s, all); } });
  say("it shows at once that it moves now", shows.rate > 3 && shows.asked("buddy_stroll").length > 0, { w: shows, asked: "nothing", note: `${shows.rate.toFixed(0)} drawings a second; ${JSON.stringify(shows.asked("buddy_stroll"))}; the page still hears of less movement: ${await asked()}` });
  await sleep(1500);
});
else if (pass === "more") await part("nobody has said a word: it moves, and says so", async () => { const is = await lively(); await shut(); say("Settings, How lively: Normal", is === "normal" && (await asked()) === false, { note: `chosen there: ${is}; reduced motion: ${await asked()}` }); await sleep(2500); });
await part("alone: it breathes, blinks and looks", async () => {
  await mark(); const w = (calm = await watch(6000)); say("breathes and blinks", w.moves > 0 && w.rate > 3, { w, note: `${w.rate.toFixed(0)} drawings a second, ${w.moves.toFixed(0)} points change between two looks, at most ${w.off} from the first` });
  const [x, y] = body(await P.window("mascot"));
  await hand("glide", x - 500 * k, y - 60, x - 420 * k, y - 60, 300); await sleep(900); await buddy("window.__spy.mark()"); await page();
  const turn = await watch(1800, { during: () => hand("glide", x - 420 * k, y - 60, Math.min(screen.whole[2] - 4, x + 420 * k), y - 260 * k, 500) });
  say("its eyes and head follow the mouse", turn.off > 60, { w: turn, asked: "the mouse from its left to its right", note: `${turn.off} of ${turn.drawn} points differ; where the mouse is: ${turn.all.at(-1).cursor}` });
});
await part("goes and comes", async () => {
  let w = await watch(5500, { until: (s) => s.t > 1500 && s.rect && !s.rect.visible, during: () => word("hide") });
  say("goes: a wave, and it ducks", w.of("buddy-go").length > 0 && w.last && !w.last.visible, { w, asked: "“go away”", took: `its window is gone after ${(w.all.at(-1).t / 1000).toFixed(1)} s` });
  await sleep(700);
  w = await watch(3200, { during: () => word("come") });
  const rise = w.all.filter((s) => s.drawn > 0).map((s) => s.box?.[1]);
  say("comes: peeks over the edge, and hops up", w.of("buddy-come").length > 0 && w.last?.visible && w.drawn > 500, { w, asked: "“come back”", note: `the top of what is drawn: ${rise.slice(0, 14).join(" ")}` });
  // What is left of the first time (it is gone after four seconds, whatever its page says) is none of the second's business.
  let short = 9e9; for (const rest of [100, 500, 900]) { await sleep(3200); await word("hide"); for (let i = 0; i < 60 && (await P.window("mascot"))?.visible; i++) await sleep(50); await word("come"); for (let i = 0; i < 60 && !(await P.window("mascot"))?.visible; i++) await sleep(50); await sleep(rest); const from = Date.now(); await word("hide"); for (let i = 0; i < 100 && (await P.window("mascot"))?.visible; i++) await sleep(30); short = Math.min(short, Date.now() - from); }
  await word("come"); await sleep(2500); say("sent off as soon as it is back it waves all the same", short > 900, { asked: "“go away”, “come back”, “go away”, three times", note: `the shortest leave took ${(short / 1000).toFixed(1)} s` });
});
await part("stroked, clicked, asked", async () => {
  await still(); await stir(); const r = await P.window("mascot"), [x, y] = body(r); await buddy("window.__spy.mark()"); await page();
  let w = await watch(3500, { during: async () => { await hand("move", x - 30 * k, y); for (let i = 0; i < 4; i++) { await hand("glide", x - 30 * k, y, x + 30 * k, y, 170); await hand("glide", x + 30 * k, y, x - 30 * k, y, 170); } } });
  say("stroked, it is glad: hearts", w.pink > 25, { w, asked: "the mouse to and fro over it", note: `${w.pink} pink points` });
  await away(); await sleep(2500);
  await hand("move", x, y); await sleep(1200);
  w = await watch(4500, { until: (s, all) => s.t > 800 && all.flatMap((s) => s.events ?? []).some((e) => e[1] === "buddy-talks" && e[2] === "open"), during: () => hand("click") });
  await sleep(700); const bubble = await P.window("bubble");
  say("a click opens its bubble", !!bubble?.visible, { w, asked: "a click", note: JSON.stringify(bubble) });
  const held = await ask("buddy", "buddy_stroll"); say("while the bubble is open it doesn't stroll", held === "null", { note: `buddy_stroll says ${held}` });
  await hand("key", "Escape"); await sleep(500); await hand("key", "Escape"); await sleep(900); const gone = await P.window("bubble");
  say("Escape closes the bubble", !gone?.visible, { note: JSON.stringify(gone) }); await away();
  if (gone?.visible) { await hand("move", x, y); await sleep(200); await hand("click"); await sleep(900); await away(); }
  await sleep(4500);
});
await part("walks by itself (Normal, as it comes)", async () => {
  const home = await still(); let walked = 0;
  for (let i = 0; i < 4; i++) { const { w, way } = await strolls(); if (way && !way.flies) walked++; say(`a few steps, try ${i + 1}`, !!way && w.far > 20, { w, asked: "45 s later by its clock", note: way ? `on foot ${way.side < 0 ? "left" : "right"}, ${way.ms} ms; ${px(Math.hypot(w.last.x - home.x, w.last.y - home.y))} from its place` : way === null ? "Rust says no" : `its page didn't ask; the mouse from its face, and whether somebody types: ${w.all.at(-1).cursor}` }); }
  if (!walked) console.log("       quiet:", await ask("index", "quiet_state"), JSON.stringify(await hand("facts")));
});
await part("the mouse was left lying beside it", async () => {
  // Who has put it somewhere takes the hand away and waits for what it does: the mouse lies beside it then, or on it.
  for (const [name, by] of [["beside it", 0.8], ["on it", 0]]) {
    await inTheOpen(); const [x, y] = body(await still()); await hand("move", x + by * 124 * k, y); await sleep(700); await stir(); await sleep(400); await later(45_000);
    const w = await watch(16_000, { until: (s, all) => { const c = all.flatMap((s) => s.calls ?? []).find((c) => c[1] === "buddy_stroll"); return s.t > (c ? 1200 : 9500) && (!c || c[2] === "null" || rests(6)(s, all)); } }), way = w.asked("buddy_stroll")[0];
    say(`the mouse lies ${name}: it strolls all the same`, !!way && w.far > 20, { w, asked: "45 s later by its clock, the mouse at rest", note: way ? JSON.stringify(way) : way === null ? "Rust says no" : `its page doesn't ask; the mouse from its face, and whether somebody types: ${w.all.at(-1).cursor}` }); await away(); await sleep(600);
  }
});
/** How the window kept up with the mouse: how far behind (in pixels, and in time at that speed), how often it went the wrong way, how often it moved a second. */
function kept(t) {
  const goes = t.filter((s, i) => i && (s[1] !== t[i - 1][1] || s[2] !== t[i - 1][2])), grip = [t.at(-1)[1] - t.at(-1)[3], t.at(-1)[2] - t.at(-1)[4]];
  if (goes.length < 5) return null;
  const off = goes.map((s) => Math.hypot(s[1] - s[3] - grip[0], s[2] - s[4] - grip[1])).sort((a, b) => a - b), took = goes.at(-1)[0] - goes[0][0];
  const speed = goes.slice(1).reduce((n, s, i) => n + Math.hypot(s[1] - goes[i][1], s[2] - goes[i][2]), 0) / took, steps = t.filter((s, i) => i && s[3] !== t[i - 1][3]), way = Math.sign(goes.at(-1)[1] - goes[0][1]);
  const wrong = steps.filter((s, i) => i && (s[3] - steps[i - 1][3]) * way < -2).length;
  return { off: off[off.length >> 1], most: off.at(-1), ms: off[off.length >> 1] / speed, wrong, rate: (1000 * steps.length) / took };
}
await part("carried and put down", async () => {
  const [x, y, w, h] = screen.work, to = [x + w * 0.45, y + h * 0.55]; await carry([x + w * 0.7, y + h * 0.45]); const c = await carry(to), f = foot(c.put);
  say("carried, wings out, and put down in the open", c.of("buddy-dropped").length > 0 && (c.carried || P.system === "linux") && c.held < 3 * k && Math.hypot(f[0] - to[0], f[1] - to[1]) < 12 * k, { w: c, asked: "dragged with the mouse", note: `drawn as carried: ${c.carried}; ${px(c.held)} from the mouse while the button was still down; its feet ${px(Math.hypot(f[0] - to[0], f[1] - to[1]))} from where they were let go of` });
  // To the right, a rest, and back to the left, while somebody else writes down where the mouse and the window are.
  const [a, b] = body(await still()); await hand("move", a, b); await sleep(250); await hand("press", "down"); await sleep(120);
  const there = []; for (const [from, by] of [[a, 260 * k], [a + 260 * k, -260 * k]]) { const track = P.track(900); await hand("glide", from, b, from + by, b, 650); there.push(kept(await track) ?? { off: NaN, most: NaN, ms: NaN, wrong: NaN, rate: 0 }); }
  await hand("press", "up"); await sleep(300); await away();
  say("in the hand it keeps up with the mouse", there.every((s) => s.ms < 80 && s.wrong === 0 && s.rate > 20), { asked: "260 px to the right in 0.65 s, and back", note: there.map((s) => `${s.off.toFixed(0)} px or ${s.ms.toFixed(0)} ms behind, ${s.most.toFixed(0)} px at most, ${s.rate.toFixed(0)} steps a second, ${s.wrong} the wrong way`).join("; ") });
  // A window below it, and let go of over that: neither hears of the button.
  const under = [Math.round(x + w * 0.2), Math.round(y + h * 0.15), Math.round(w * 0.6), Math.round(h * 0.7)]; await hand("open", "below", ...under); await sleep(700); const back = await carry([x + w * 0.45, y + h * 0.5]);
  const heard = [await hand("clicks", "below"), await hand("ups", "below")]; await hand("close", "below"); await sleep(400);
  say("let go of over a window it is that one's no click", back.of("buddy-dropped").length > 0 && heard.every((n) => n === 0), { w: back, note: `the window below heard ${heard[0]} presses, and ${heard[1]} of them end` });
  const r0 = await still(), [c0, d0] = body(r0); await hand("move", c0, d0); await sleep(300); await hand("hold", "ctrl", "down"); await hand("wheel", 1); await sleep(900); const large = await P.window("mascot"); await hand("wheel", -1); await sleep(300); await hand("hold", "ctrl", "up"); await away(); await sleep(2500); const same = await P.window("mascot");
  say("Ctrl and the wheel make it larger, and smaller again", process.env.NOBI_GNOME ? null : large.w > r0.w && Math.abs(same.w - r0.w) < 2, { asked: "Ctrl and a notch, and one back", note: `its window ${r0.w}, ${large.w}, ${same.w} wide` });
});
await part("sits on a window, rides, falls", async () => {
  let s = await sits(); say("put on the upper edge of a window it sits there", s.on, { w: s.w, asked: "let go of a little above the edge", note: `its feet ${s.off.toFixed(1)} px below the edge` });
  if (s.on) {
    const x = Math.round(s.seat[0] + 40 * k), y = Math.round(s.seat[1] + 14 * k), dx = foot(await P.window("mascot"))[0] - s.seat[0];
    const w = await watch(6000, { seat: "a", during: async () => { await hand("move", x, y); await sleep(200); await hand("press", "down"); await sleep(150); await hand("glide", x, y, x + 150 * k, y + 60 * k, 900); await hand("glide", x + 150 * k, y + 60 * k, x + 100 * k, y + 40 * k, 700); await sleep(200); await hand("press", "up"); await sleep(900); await away(); } });
    const lag = w.all.filter((s) => s.rect && s.seat).map((s) => Math.hypot(foot(s.rect)[0] - s.seat[0] - dx, foot(s.rect)[1] - s.seat[1])), moved = w.all.filter((s) => s.seat);
    say("rides along when its window is dragged", w.of("buddy-ride").length > (outline ? 0 : 2) && lag.at(-1) < 6 * k && w.far > 50, { w, asked: `the window dragged by its title bar${outline ? ", an outline of it goes along" : ""}`, note: `behind it by ${px(Math.max(...lag))} at most, ${px(lag.at(-1))} at the end; the window went ${px(Math.max(...moved.map((s) => Math.hypot(s.seat[0] - moved[0].seat[0], s.seat[1] - moved[0].seat[1]))))}; ${w.of("buddy-ride").length} words of it` });
  }
  let w = await watch(9000, { until: (s, all) => s.t > 2500 && rests(8)(s, all), during: () => hand("close", "a") });
  say("its window closes: it looks down, and falls", w.of("buddy-air").includes(true) && fell(w), { w, asked: "the window closed", note: `looked down: ${w.of("buddy-air").includes(true)}; ${JSON.stringify(w.of("buddy-flies")[0] ?? null)}` });
  s = await sits("b"); w = await watch(9000, { until: (s, all) => s.t > 2500 && rests(8)(s, all), during: () => hand("min", "b") });
  say("its window is minimised: it falls", s.on && fell(w), { w, asked: "the window minimised", note: s.on ? "" : "it didn't sit on it" }); await hand("close", "b");
  s = await sits("c"); w = await watch(9000, { until: (s, all) => s.t > 2500 && rests(8)(s, all), during: () => hand("max", "c") });
  say("its window is maximised: it falls", s.on && fell(w), { w, asked: "the window maximised", note: s.on ? "" : "it didn't sit on it" });
  if (P.system === "windows") console.log("       with a maximised window in front:", await ask("index", "quiet_state"), JSON.stringify(await hand("facts"))); await hand("close", "c");
});
await part("a click beside it goes to the window below", async () => {
  const [x, y, w0, h0] = screen.work, there = [Math.round(x + w0 * 0.2), Math.round(y + h0 * 0.12), Math.round(w0 * 0.6), Math.round(h0 * 0.72)]; await inTheOpen(); await hand("open", "u", ...there); await sleep(900); await stir(); await sleep(900);
  const r = await still(), front = (await hand("facts")).front, spot = [Math.round(r.x + 5 * k), Math.round(r.y + 5 * k)], before = await hand("clicks", "u");
  await hand("move", spot[0] - 60, spot[1] - 60); await sleep(200); await hand("glide", spot[0] - 60, spot[1] - 60, ...spot, 200); await sleep(700); await hand("click"); await sleep(500);
  const got = (await hand("clicks", "u")) - before, bubble = await P.window("bubble"), after = (await hand("facts")).front;
  say("a click in its window's empty corner goes past it", got === 1 && !bubble?.visible, { asked: "a click 5 px inside its window", note: `the window below got ${got}; in front before ${front ?? "-"}, after ${after ?? "-"}` });
  const [a, b] = body(r); await hand("glide", ...spot, a, b, 250); await sleep(500); const w = await watch(3500, { until: (s, all) => s.t > 800 && all.flatMap((s) => s.events ?? []).some((e) => e[1] === "buddy-talks" && e[2] === "open"), during: () => hand("click") });
  say("and on its body it is there again", w.of("buddy-talks").includes("open"), { w, asked: "a click on it" }); await sleep(400); await hand("key", "Escape"); await sleep(400); await hand("key", "Escape"); await sleep(600); await away(); await hand("close", "u"); await sleep(4500);
});
await part("nobody touches anything", async () => {
  if (P.system !== "windows") return; await sleep(6000); const f = await hand("facts"); say("the system says so", f.idleMs > 4500, { note: `last touched ${f.idleMs} ms ago; the state for notifications ${f.notificationState}; in front ${f.front}` });
});
await part("goes home after a fall", async () => {
  const s = await sits("h"); if (s.on) { await hand("close", "h"); await sleep(1500); } else await hand("close", "h");
  const w = await watch(11000, { until: (s, all) => all.flatMap((s) => s.events ?? []).some((e) => e[1] === "buddy-do" && e[2] === "home") && rests(8)(s, all) });
  say("five seconds after a fall it goes home", w.of("buddy-do").includes("home") && w.far > 5 ? true : null, { w, asked: "nothing", note: w.of("buddy-do").join(" ") || "it was home already, or lives where it fell" });
});
await part("thrown, and caught", async () => {
  await inTheOpen();
  const told = (w) => { const f = w.of("buddy-flies")[0]; return f ? `${f.ms} ms in the air, hits (ms, how hard) ${f.hits.map(([at, hard]) => `${at} ${hard.toFixed(2)}`).join(", ")}; ${f.turns} somersaults, dizzy: ${f.dizzy}; so far in the first tenth of a second: ${px(first(w))}` : `let go of as ${JSON.stringify(w.of("buddy-dropped"))}`; };
  let w = await thrown([-230 * k, -70 * k], 110); say("thrown to the left it flies", w.of("buddy-flies").length > 0 && w.far > 60, { w, asked: "240 px in 0.11 s", note: told(w) });
  await inTheOpen(); w = await thrown([260 * k, -30 * k], 90); say("thrown to the right it flies", w.of("buddy-flies").length > 0 && w.far > 60, { w, asked: "260 px in 0.09 s", note: told(w) });
  // A somersault takes 320 ms: only a throw with so much air before it hits something has one.
  const [x0, y0, w0, h0] = screen.work; await carry([x0 + w0 * 0.8, y0 + h0 * 0.62]);
  w = await flick([-150 * k, -90 * k], 110); say("thrown across the screen it turns head over heels", (w.of("buddy-flies")[0]?.turns ?? 0) !== 0, { w, asked: "175 px in 0.11 s, from the right", note: told(w) });
  await inTheOpen(); let caught = "";
  w = await flick([60 * k, -200 * k], 100, { wait: 9000, after: async () => { await sleep(450); const [x, y] = body(await P.window("mascot")); await hand("move", x, y); await hand("press", "down"); await sleep(250); caught = JSON.stringify(await P.window("mascot")); await hand("press", "up"); await away(); } });
  say("caught in the air it hangs, and falls on", w.asked("buddy_halt").length > 0 && w.asked("buddy_fall").length > 0, { w, asked: "a press while it flies", note: `caught at ${caught}` });
});
await part("behind the edge of the screen", async () => {
  await inTheOpen(); const r = await still(), [x, y] = body(r), right = screen.whole[2] - 1;
  let w = await watch(4500, { until: (s, all) => s.t > 2500 && rests(5)(s, all), during: async () => { await hand("move", x, y); await sleep(200); await hand("press", "down"); await sleep(120); await hand("glide", x, y, right, y, 600); await sleep(800); await hand("press", "up"); await sleep(200); await away(); } });
  const edge = w.of("buddy-dropped")[0]?.edge; await sleep(900); await page(); const p = await page();
  say("let go of past the side it hides behind it", edge === "right" && Math.abs(w.last.x + w.last.w - (screen.work[0] + screen.work[2])) < 3, { w, asked: "dragged over the right edge", note: `${JSON.stringify(w.of("buddy-dropped")[0] ?? null)}; ${p.box?.[2] - p.box?.[0]} points wide are left of it in its window` });
  w = await watch(4000, { until: (s, all) => s.t > 1500 && rests(5)(s, all), during: () => word("home") }); say("called home it comes out", w.asked("buddy_travel").length > 0, { w, asked: "“home”", note: JSON.stringify(w.asked("buddy_travel")) });
  w = await watch(6000, { until: (s, all) => s.t > 2000 && rests(6)(s, all), during: () => word("edge") }); say("told to, it flies behind the nearer edge", w.asked("buddy_travel")[0]?.flies || w.far > 5, { w, asked: "“edge”", note: JSON.stringify(w.asked("buddy_travel")) });
  await word("home"); await sleep(1500);
});
await part("does what it is told", async () => {
  await inTheOpen(); const [x, y, w0, h] = screen.work;
  let w = await watch(6000, { until: (s, all) => s.t > 2000 && rests(6)(s, all), during: async () => { await hand("move", x + w0 * 0.78, y + h * 0.4); await sleep(150); await word("come"); } });
  say("comes to the pointer through the air", w.far > 100 && !!w.asked("buddy_travel")[0]?.flies, { w, asked: "“come here”", note: JSON.stringify(w.asked("buddy_travel")) });
  await away(); await sleep(900);
  for (const [what, name, ms] of [["trick", "its own trick (the cloud rains, and the sun comes)", 6500], ["dance", "dances", 7500]]) {
    await mark(); w = await watch(ms, { during: () => word(what) }); const busy = w.all.filter((s) => s.changed > 40).length * RATE;
    say(name, more(w) && busy > 1500, { w, asked: `“${what}”`, note: `${drawnMore(w)}; moves for ${(busy / 1000).toFixed(1)} s` });
  }
  await page(); await word("nap"); await sleep(6000); const since = await page(); w = await watch(2500); say("naps: it stops drawing", w.rate < 1, { w, asked: "“nap”", note: `${w.rate.toFixed(1)} drawings a second; heard since the word: ${JSON.stringify(since.events)}, asked: ${JSON.stringify(since.calls)}` });
  await word("nap"); await sleep(1200); await page(); w = await watch(1500); say("and wakes at the second word", w.rate > 3, { w, asked: "“nap” again", note: `${w.rate.toFixed(0)} drawings a second` });
});
await part("makes room for the island", async () => {
  const [x, y, w0] = screen.work; await carry([x + w0 / 2 + 60 * k, y + 250 * k]); await sleep(1200);
  let w = await watch(6000, { until: (s, all) => s.t > 2500 && rests(6)(s, all), during: () => hand("key", "ctrl+alt+n") });
  say("the island opens where it stands: it steps aside", w.of("buddy-do").includes("aside") && w.far > 20, { w, asked: "Ctrl+Alt+N", note: JSON.stringify(w.asked("buddy_travel")) });
  w = await watch(8000, { until: (s, all) => s.t > 3500 && rests(6)(s, all), during: () => hand("key", "ctrl+alt+n") }); say("and goes back when it is folded", w.far > 20, { w, asked: "Ctrl+Alt+N again", note: JSON.stringify(w.asked("buddy_travel")) });
});
await part("works along with an agent", async () => {
  await inTheOpen(); const s = { session_id: "moves-1", cwd: process.cwd() };
  P.hook("SessionStart", { ...s, source: "startup" }); await sleep(700); P.hook("UserPromptSubmit", { ...s, prompt: "mend the login" }); await sleep(1200);
  let n = 0;
  for (const [tool, input, kind, name] of [["Read", { file_path: "a.ts" }, "read", "reads a book"], ["Edit", { file_path: "a.ts", old_string: "a", new_string: "b" }, "write", "writes at a laptop"], ["Bash", { command: "npm test" }, "run", "runs a command"], ["Grep", { pattern: "login" }, "search", "searches with a glass"], ["WebFetch", { url: "https://example.com", prompt: "x" }, "web", "looks into a globe"], ["Task", { description: "x", prompt: "y", subagent_type: "Explore" }, "agents", "has helpers"]]) {
    await buddy("window.__spy.mark()"); await page(); const id = `t${++n}`;
    const w = await watch(2600, { during: async () => { P.hook("PreToolUse", { ...s, tool_name: tool, tool_input: input, tool_use_id: id }); } });
    say(name, w.of("buddy-activity").includes(kind), { w, asked: `an agent uses ${tool}`, note: `heard ${JSON.stringify([...w.of("buddy-mood"), ...w.of("buddy-activity")])}; ${drawnMore(w)}` });
    P.hook("PostToolUse", { ...s, tool_name: tool, tool_input: input, tool_use_id: id, tool_response: "ok" }); await sleep(500);
  }
  await buddy("window.__spy.mark()"); let over; let w = await watch(4000, { during: async () => { over = P.hook("PermissionRequest", { ...s, tool_name: "Bash", tool_input: { command: "git push origin main" } }); } });
  say("an agent asks: it calls you", w.of("buddy-mood").some((m) => m === "approval" || m === "danger"), { w, asked: "a permission request", note: `heard ${JSON.stringify(w.of("buddy-mood"))}; ${drawnMore(w)}` });
  over?.(); await sleep(1500);
  w = await watch(3500, { during: async () => { P.hook("Stop", { ...s, last_assistant_message: "done" }); } }); say("the work is done: it is glad", w.of("buddy-mood").includes("finished"), { w, asked: "the turn ends", note: `heard ${JSON.stringify(w.of("buddy-mood"))}; ${drawnMore(w)}` });
  P.hook("SessionEnd", { ...s, reason: "exit" }); await sleep(7000);
});
await part("things of its own", async () => {
  await inTheOpen(); const now = Date.now();
  for (const [name, on, off, ms] of [["headphones for a new song", ["buddy-emote", "dance"], null, 3500], ["knits", ["buddy-pastime", `knit ${now - 600000} ${now + 900000} 3`], ["buddy-pastime", null], 3500], ["holds an umbrella", ["buddy-pastime", "umbrella"], ["buddy-pastime", null], 3000], ["yawns", ["buddy-emote", "yawn"], null, 2200], ["a joy for a yes", ["buddy-emote", "approve"], null, 2200], ["a stern no", ["buddy-emote", "deny"], null, 2200]]) {
    await mark(); const w = await watch(ms, { during: () => tell(...on) });
    say(name, w.of(on[0]).includes(on[1]) && more(w, 1.2), { w, asked: "the island's word for it", note: drawnMore(w) }); if (off) await tell(...off); await sleep(name.startsWith("head") ? 9000 : 300);
  }
});
await part("sleeps after two calm minutes", async () => {
  await away(); await stir(); await sleep(800); await later(121_000); await sleep(4500); await page(); let w = await watch(2500);
  say("asleep: it draws nothing any more", w.rate < 1, { w, asked: "121 s later by its clock", note: `${w.rate.toFixed(1)} drawings a second` });
  await later(400_000); w = await watch(3000); say("and nothing it does by itself wakes it", w.rate < 1 && w.calls.length === 0, { w, asked: "400 s later", note: `${w.rate.toFixed(1)} drawings a second` });
  const [x, y] = body(await P.window("mascot")); w = await watch(1800, { during: () => hand("glide", x - 40 * k, y, x, y, 300) }); say("the mouse on it wakes it", w.rate > 3, { w, asked: "the mouse", note: `${w.rate.toFixed(0)} drawings a second` }); await away(); await sleep(3000);
});
await part("two calm minutes are over while it walks", async () => {
  await still(); let way, w;
  for (let i = 0; i < 4 && !way; i++) { await away(); await stir(); await sleep(400); await later(45_000); w = await watch(4000, { until: (s, all) => all.flatMap((s) => s.calls ?? []).some((c) => c[1] === "buddy_stroll") }); way = w.asked("buddy_stroll")[0]; }
  await later(121_000); await sleep(9000); await page(); w = await watch(2500);
  say("asleep on its way it comes to rest, too", way ? w.rate < 1 : null, { w, asked: "121 s later by its clock, in the middle of a walk", note: `${JSON.stringify(way)}; 9 s later ${w.rate.toFixed(1)} drawings a second` }); await stir(); await sleep(1500);
});
await part("keeps still while somebody types", async () => {
  await hand("open", "t", ...SEAT()); await sleep(600); const s = SEAT(); await hand("move", s[0] + 30, s[1] + 90 * k); await hand("click"); await sleep(3200);
  const typed = (async () => { for (let i = 0; i < 14; i++) { await hand("type", "a"); await sleep(280); } })(); await sleep(1500); const answer = await ask("buddy", "buddy_stroll"), p = await page(); await typed;
  say("it knows that somebody types, and stays", answer === "null" && /true/.test(p.cursor ?? ""), { asked: "keys in another window", note: `buddy_cursor ${p.cursor}, buddy_stroll ${answer}` }); await hand("close", "t"); await sleep(4500);
});
await part("a film over the whole screen, and what is none", async () => {
  await inTheOpen(); const [, , W, H] = screen.whole;
  let w = await watch(6000, { until: (s) => s.t > 1500 && !s.rect?.visible, during: () => hand("open", "film", 0, 0, W, H, "bare") }); say("a film fills the screen: it goes", !w.last?.visible, { w, asked: "a bare window as large as the screen", note: `quiet: ${await ask("index", "quiet_state")}` });
  w = await watch(7000, { until: (s) => s.t > 1500 && s.rect?.visible && s.drawn > 500, during: () => hand("close", "film") }); say("the film is over: it comes back", !!w.last?.visible, { w, asked: "that window closed", took: `there after ${(w.all.at(-1).t / 1000).toFixed(1)} s` });
  await sleep(4000);
  // What many a program lays over the screen (a game bar, a recorder, a colour filter): nobody sees it, and the mouse goes through.
  w = await watch(5000, { during: async () => { await hand("open", "veil", 0, 0, W, H, "overlay"); await sleep(1000); await hand("open", "news", ...SEAT()); await sleep(1500); await hand("close", "news"); } }); say("an overlay nobody sees is no film: it stays", !!w.last?.visible, { w, asked: "an unseen window over all, the mouse goes through; another comes and goes", note: `quiet: ${await ask("index", "quiet_state")}` }); await hand("close", "veil"); await sleep(3000);
  await hand("open", "veil", 0, 0, W - 2, H - 2, "overlay"); const s = await sits("v"); say("under such an overlay it sits on windows, too", s.on, { w: s.w, asked: "let go of a little above the edge", note: `its feet ${s.off.toFixed(1)} px below the edge` }); await hand("close", "v"); await hand("close", "veil"); await sleep(4000);
  if (P.system === "windows") {
    for (const [hides, kind, name] of [[0, "own-title", "a maximised window with a title bar of its own is no film"], [1, "framed", "the same where the taskbar hides, with the system's title bar"], [1, "own-title", "the same where the taskbar hides, with its own title bar"]]) {
      console.log(`       the taskbar ${hides ? "hides" : "stays"}:`, await hand("taskbar-hides", hides)); await sleep(1500); await hand("open", "big", ...SEAT(), kind); await hand("max", "big"); await sleep(2500);
      const facts = await hand("facts"), quiet = await ask("index", "quiet_state"), rect = await P.at("big"); const { way, w } = await strolls();
      say(name, quiet === "null", { w, asked: "maximised", note: `that window ${JSON.stringify(rect)}; the system's state ${facts.notificationState}; quiet: ${quiet}; the mascot is there: ${!!(await P.window("mascot"))?.visible}, strolls: ${JSON.stringify(way)}` }); await hand("close", "big"); await sleep(800);
    }
    await hand("taskbar-hides", 0); await sleep(3000);
  }
});
if (P.system === "windows") await part("the system's own panels are no film", async () => {
  await inTheOpen();
  for (const [name, keys] of [["the Start menu", "win"], ["Search", "win+s"], ["the notifications", "win+n"], ["the quick settings", "win+a"], ["Task View", "win+tab"]]) {
    const w = await watch(3500, { during: () => hand("key", keys) }), all = await hand("all");
    say(`${name}: it stays`, !!w.last?.visible, { w, asked: keys, note: `quiet: ${await ask("index", "quiet_state")}; the system's state ${(await hand("facts")).notificationState}` });
    console.log(`       windows then: ${Array.isArray(all) ? all.slice(0, 7).join("\n                     ") : all}`);
    await hand("key", "Escape"); await sleep(600); await hand("key", "Escape"); await sleep(3000);
  }
});
await part("covered by another window on top", async () => {
  await stir(); const r = await still(); const w = await watch(7000, { during: () => hand("open", "lid", Math.round(r.x - 60), Math.round(r.y - 60), Math.round(r.w + 120), Math.round(r.h + 120), "cover") });
  const last = w.all.slice(-20), rate = (1000 * last.reduce((n, s) => n + s.frames, 0)) / last.reduce((n, s) => n + s.since, 0); await hand("close", "lid"); await sleep(1500); await stir(); await page(); const back = await watch(2500);
  say("covered, and seen again: it goes on", back.rate > 3, { w, asked: "a window over it, then away", note: `covered: document.hidden ${last.at(-1)?.hidden}, ${rate.toFixed(0)} drawings a second; after that hidden ${back.all.at(-1)?.hidden}, ${back.rate.toFixed(0)} a second` });
});

}

/** All of it once more or less, with Nobi set to Lively: `more` as well. */
async function atItsLiveliest(more) {
  if (only && !/lively|flies|visit|song|trick/.test(only)) return;
  await begin({ buddyRoam: "far", islandMedia: true, ...more });
  await part("lively: flies and visits windows by itself", async () => {
    await word("home"); await sleep(1500); const home = await still(); await hand("open", "l", ...SEAT());
    // On Windows it is brought to the front with a key, and for four seconds that is somebody who types.
    await sleep(4600); const seen = { walk: 0, floor: 0, window: 0, home: 0, none: 0 };
    for (let i = 0; i < 20 && !(seen.walk && seen.floor && seen.window && seen.home); i++) {
      const { w, way } = await strolls(); if (!way) { seen.none++; console.log(`       no stroll: ${way === null ? "Rust says no" : "its page didn't ask"}; it sees the mouse at ${w.all.at(-1).cursor}, quiet: ${await ask("index", "quiet_state")}, heard ${JSON.stringify(w.events).slice(0, 200)}`); continue; }
      const f = foot(w.last), seat = await P.at("l"), on = seat && Math.abs(f[1] - seat[1]) < 4 * k && f[0] > seat[0] && f[0] < seat[0] + seat[2];
      const what = !way.flies ? "walk" : on ? "window" : Math.hypot(w.last.x - home.x, w.last.y - home.y) < 6 ? "home" : "floor"; seen[what]++;
      say(`by itself: ${{ walk: "steps about", floor: "flies along the floor", window: "flies onto a window", home: "flies home" }[what]}`, w.far > 20, { w, asked: "45 s later by its clock", note: JSON.stringify(way) });
    }
    // Which kind comes is thrown with dice, 22 in a hundred for each of the two flights out: one that is missing after twenty says little, none at all says much.
    say("lively, all four kinds came", seen.walk && seen.floor && seen.window && seen.home ? true : seen.floor + seen.window ? null : false, { note: JSON.stringify(seen) }); await hand("close", "l"); await sleep(3000);
  });
  await part("lively: a trick by itself", async () => {
    await mark(); const w = await watch(45_000, { until: (s, all) => all.length > 12 && all.slice(-12).filter((s) => s.changed > 60).length > 8 });
    say("a trick of its own accord", w.all.at(-1).t < 44_500, { w, asked: "nothing", took: `after ${(w.all.at(-1).t / 1000).toFixed(0)} s` });
  });
  if (P.song) await part("lively: a new song begins", async () => {
    const stop = P.song(); if (!stop) return console.log("       no Edge here"); await stir(); const w = await watch(70_000, { until: (_, all) => all.flatMap((s) => s.events ?? []).some((e) => e[1] === "buddy-emote" && e[2] === "dance") });
    say("a song in Edge: headphones", w.of("buddy-emote").includes("dance"), { w, asked: "a page plays", took: `after ${(w.all.at(-1).t / 1000).toFixed(0)} s`, note: `Nobi hears: ${String(await ask("index", "island_media", { includeArtwork: false, explicit: false })).slice(0, 200)}; Edge: ${[].concat(await hand("all")).filter((l) => /msedge/.test(l)).join(" / ") || "no window"}` }); stop();
  });
}


/** Windows: a program with an administrator's rights is in front, and says of itself what the button does; Nobi has an ordinary one's. */
async function underAnAdministrator() {
  console.log("rights:", P.humble()); await begin({});
  if (!(await P.window("mascot"))?.visible) return say("Nobi starts with an ordinary program's rights", false, { note: "no mascot's window" });
  await part("an administrator's window is in front", async () => {
    await hand("open", "boss", ...SEAT()); await sleep(600); const s = SEAT(); await hand("move", s[0] + 60, s[1] + s[3] - 40); await hand("click"); await sleep(700);
    const [ours, theirs] = (await P.levels()).map(Number); say("Nobi has less rights than the window in front", ours === 8192 && theirs > ours, { note: `${ours} and ${theirs}` });
    const [x, y, w, h] = screen.work, to = [x + w * 0.45, y + h * 0.25], c = await carry(to), f = foot(c.put);
    say("carried it goes along, and is put down there", c.carried && c.held < 3 * k && Math.hypot(f[0] - to[0], f[1] - to[1]) < 12 * k, { w: c, asked: "dragged with the mouse", note: `drawn as carried: ${c.carried}; ${px(c.held)} from the mouse while the button was down; its feet ${px(Math.hypot(f[0] - to[0], f[1] - to[1]))} from where they were let go of; ${JSON.stringify(c.of("buddy-dropped"))}` });
    await carry([x + w * 0.8, y + h * 0.5]); const t = await thrown([-150 * k, -90 * k], 110); say("thrown it flies", t.of("buddy-flies").length > 0, { w: t, asked: "175 px in 0.11 s", note: JSON.stringify(t.of("buddy-flies")[0] ?? t.of("buddy-dropped")) });
    const g = await P.levels(); console.log("       in front in the end:", g[1]); await hand("close", "boss");
  });
}

// ── The passes ───────────────────────────────────────────────────────────────
let were = null;
for (pass of PASSES) {
  const less = pass === "less", are = await P.switches(less ? 0 : 1, less ? 0 : 1, (is) => (were ??= is)); outline = P.system === "windows" && less;
  console.log(`\n################ ${pass}: animation effects ${are[0] ? "on" : "off"}, windows shown while they are dragged: ${are[1] ? "yes" : "no"}`);
  if (pass === "rights") { if (P.humble) await underAnAdministrator(); continue; }
  await begin({}); await everything(); await atItsLiveliest(less ? { buddyMotion: "on" } : {}); again = true;
}
await P.stop(); if (were) console.log("\nthe switches are again as they were:", await P.switches(...were));

console.log(`\n######## All in one list (${lines.filter((l) => l.startsWith("yes")).length} yes, ${lines.filter((l) => l.startsWith("NO")).length} no)\n${lines.join("\n")}`);
if (P.stalls) {
  // "STALL at 12.30 s: 45 ms" and "BUSY buddy_cursor 3 ms": the main thread, on which every window hangs, was kept so long.
  const most = new Map();
  for (const [, line] of P.stalls) { const ms = Number(/(\d+) ms/.exec(line)?.[1] ?? 0), by = line.startsWith("BUSY") ? line.replace(/ \d+ ms.*/, "") : "STALL", was = most.get(by) ?? { n: 0, ms: 0 }; most.set(by, { n: was.n + 1, ms: Math.max(was.ms, ms) }); }
  console.log(`\n######## What kept the main thread (the longest, how often)\n${[...most].sort((a, b) => b[1].ms - a[1].ms).slice(0, 25).map(([by, { n, ms }]) => `${String(ms).padStart(6)} ms ${String(n).padStart(5)} x  ${by}`).join("\n") || "nothing for 24 ms or longer"}`);
}
console.log(`\n######## The log\n${P.log()}\n######## Said by the pages\n${[...new Set(P.said)].join("\n").slice(0, 4000) || "nothing"}`);
await P.end(0);
