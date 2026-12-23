// The mascot's bubble (src-tauri/src/talk.rs): a line to type in beside the mascot, and what comes of it.
//
// While something is typed it shows what Enter will do with it, and the other ways to take it. What
// can be told without a doubt is done here, on the computer; the rest is asked of the user's own agent
// program, and what that offers to do happens when its button is pressed.
//
// The mascot also says things by itself here: a timer that has run out, a note whose time has come. Then
// the bubble takes no keyboard and shows no line until it is clicked. Nothing here answers an agent's request.

import "../tones.css";
import "../ui/plan.css";
import "../ui/weather-icon.css";
import "./talk.css";
import { Agenda, dayKey } from "../core/agenda";
import { pointerIsBeside } from "../core/beside";
import { Bridge, IS_TAURI, onEvent, type Answerer, type MindNews } from "../core/bridge";
import { mayLookUp, question, readAnswer, type Along, type Turn } from "../core/mind";
import { State, type Settings } from "../core/state";
import { Timers } from "../core/timers";
import { capital, dayName } from "../core/when-said";
import { guardWebview } from "../core/webview";
import { understand, type Own, type Wish } from "../core/wish";
import { getLang, isLang, resolveLang, setLang, setPlatform, setSystemLang } from "../i18n/core";
import { t } from "../i18n/island";
import { k } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import { planView } from "../ui/plan";
import { dress } from "../ui/tone";
import { actButton, button, copy, dayForMind, fulfil, offerOf, say } from "./does";
import { ICONS } from "./icons";
import { notesDue, sayingOf, type Hands } from "./says";
import { refresh, welcome } from "./welcome";
import { chooser, NAMES, signIn } from "./who";

/** What the window keeps free round the bubble (talk.rs MARGIN). */
const MARGIN = 16;
/** What was said is forgotten when the bubble has been closed for so long. */
const FORGET_MS = 5 * 60_000;
/** Something the mascot said by itself goes again after this, unless the pointer is on it. */
const SAID_FOR_MS = 25_000;
/** A note whose time has come wants an answer: it stays for so long. Then the island's pill holds it. */
const NOTE_FOR_MS = 10 * 60_000;
/** Offers shown while typing. */
const OFFERS = 4;

interface Place {
  side: "above" | "below" | "left" | "right";
  tail: number;
  most: number;
  /** Linux without a compositor: the window is cut to one block. */
  square?: boolean;
}

const root = document.getElementById("root")!;
const log = h("div", { class: "log", role: "log", "aria-live": "polite", hidden: true });
const offers = h("div", { class: "offers", role: "listbox", hidden: true });
const greets = h("div", { class: "welcome" });
const box = h("textarea", { rows: 1, spellcheck: "false", autocomplete: "off", "aria-controls": "offers" });
const send = h("button", { type: "button", class: "tool go" }, icon(ICONS.send, 16));
const line = h("div", { class: "composer" }, box, send);
const shut = h("button", { type: "button", class: "tool shut" }, icon(ICONS.close, 14));
const sheet = h("div", { class: "sheet" }, greets, log, offers, shut);
const bubble = h("div", { class: "bubble", role: "dialog" }, h("div", { class: "holds" }, sheet, point()), line);
offers.id = "offers";
root.append(bubble);

let open = false;
/** It only says something: no line, no keyboard. */
let quiet = false;
/** Who answers; null: nobody is to be asked. */
let mind: Answerer | null = null;
let wishes: Wish[] = [];
let at = 0;
let closedAt = 0;
let goes: number | undefined;
/** What it says by itself stays until then. */
let stays = 0;
/** What it means when the user closes by hand what the mascot said by itself. */
const shutting = new Map<HTMLElement, () => void>();
/** The question that is being answered. */
let asking: { id: string; turn: HTMLElement; asked: string; own: boolean } | null = null;
let turns: Turn[] = [];

/** Points at the mascot when it says something by itself. */
function point(): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "point");
  svg.setAttribute("viewBox", "0 0 26 11");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M0 0c5 0 7.2 2.6 9.3 6.2l1.6 2.9c1 1.9 3.2 1.9 4.2 0l1.6-2.9C18.8 2.6 21 0 26 0z");
  svg.append(path);
  return svg;
}

/** The sheet above the line shows what was said, what Enter would do, or the welcome; or nothing at all. */
function arrange(): void {
  greets.hidden = quiet || !log.hidden || !offers.hidden || !!box.value;
  sheet.parentElement!.hidden = greets.hidden && log.hidden && offers.hidden;
}

// ── Its size ─────────────────────────────────────────────────────────────────

let told = 0;
/** Tells the window how tall the bubble wants to be. */
function fit(): void {
  if (!open) return;
  // The log gives way when there is no more room; everything else is as tall as it is.
  const height = Math.ceil(bubble.getBoundingClientRect().height / scale()) + 2 * MARGIN;
  fill();
  if (height === told) return;
  told = height;
  void Bridge.talkFit(height);
}
/** While it grows out of the mascot it is drawn a little smaller than it is. */
const scale = () => {
  const m = /matrix\(([\d.]+)/.exec(getComputedStyle(bubble).transform);
  return m ? Number(m[1]) || 1 : 1;
};
new ResizeObserver(fit).observe(bubble);

let filled = "";
/** Which part of its window it is: in the margin round it a click goes to what lies below. */
function fill(): void {
  // Where it is laid out: on its way up it is drawn a little smaller.
  const part: [number, number, number, number] = [root.offsetLeft + bubble.offsetLeft, root.offsetTop + bubble.offsetTop, bubble.offsetWidth, bubble.offsetHeight];
  if (filled === String(part)) return;
  filled = String(part);
  void Bridge.windowParts([part]);
}
window.addEventListener("resize", fill);
document.addEventListener("pointermove", (e) => { if (!bubble.contains(e.target as Node)) pointerIsBeside(); });

function place(p: Place): void {
  root.dataset.side = p.side;
  root.classList.toggle("square", !!p.square);
  root.style.setProperty("--tail", `${p.tail - MARGIN}px`);
  root.style.setProperty("--most", `${p.most - 2 * MARGIN}px`);
}

// ── What is said ─────────────────────────────────────────────────────────────

const atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 40;
function toEnd(): void {
  log.scrollTop = log.scrollHeight;
}
log.addEventListener("scroll", () => log.classList.toggle("more", log.scrollTop > 4));

function turn(asked: string): HTMLElement {
  const el = h("div", { class: "turn" }, asked ? h("div", { class: "asked", text: asked }) : null);
  log.append(el);
  while (log.childElementCount > 30) log.firstElementChild!.remove();
  log.hidden = false;
  arrange();
  toEnd();
  return el;
}

const dots = () => h("span", { class: "dots", role: "img", "aria-label": k("k.ask.thinks") }, h("i"), h("i"), h("i"));

// ── Asking ───────────────────────────────────────────────────────────────────

function ask(asked: string, el = turn(asked)): void {
  if (mind && !mind.agreed) {
    const words = chooser(mind, () => { words.remove(); void settled().then(() => ask(asked, el)); }, () => { void Bridge.openSettingsWindow("asistan"); close(); });
    el.append(words);
    return toEnd();
  }
  if (asking) void Bridge.mindStop(asking.id);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  // The user's notes go along only with a question about them.
  const along: Along = aboutTheDay(asked) ? { day: dayForMind() } : {};
  asking = { id, turn: el, asked, own: !!along.day };
  el.append(h("div", { class: "answers" }, dots()));
  toEnd();
  buttons();
  if (!IS_TAURI) return preview(id, asked);
  void Bridge.mindAsk(id, question(asked, turns, new Date(), getLang(), along), mayLookUp(turns, along));
}

const aboutTheDay = (asked: string) => understand(asked, new Date(), getLang()).some((w) => w.do === "day");

function heard(news: MindNews): void {
  if (!asking || news.id !== asking.id) return;
  const { turn: el, asked, own } = asking;
  const stays = atEnd();
  const answers = el.querySelector(".answers") as HTMLElement;
  const coming = news.state === "thinks" || news.state === "searches";
  if (news.state === "searches") {
    answers.replaceChildren(say(k("k.ask.searches"), "note"), dots());
  } else if (coming) {
    answers.replaceChildren(planView(readAnswer(news.text, true).text || "…"), dots());
  } else {
    asking = null;
    if (news.state === "done") {
      const { text, acts } = readAnswer(news.text);
      turns.push({ asked, answer: news.text, own });
      answers.replaceChildren(...(text ? [planView(text)] : []), h("div", { class: "acts" }, ...acts.map(actButton), acts.some((a) => a.do === "copy") || !text ? null : copies(text)));
    } else if (news.state === "stopped") {
      answers.replaceChildren(say(k("k.ask.stopped"), "answer dim"));
    } else {
      const again = () => { answers.remove(); void settled().then(() => ask(asked, el)); };
      answers.replaceChildren(say(news.text || k("k.failed"), "answer failed"), h("div", { class: "acts" },
        news.help === "signin" ? button(k("k.gpt.continue"), () => signIn(answers, again), true) : null,
        news.help === "usage" ? button(k("k.gpt.usage"), () => void Bridge.chatgptUsage(), true) : null,
        news.help === "signin" ? null : button(k("k.again"), again),
        button(k("k.settings"), () => void Bridge.openSettingsWindow("asistan"))));
    }
    buttons();
  }
  if (stays) toEnd();
}

function copies(text: string): HTMLElement {
  const el = button(k("k.copy"), async () => {
    el.textContent = (await copy(text)) ? k("k.copied") : k("k.failed");
    window.setTimeout(() => (el.textContent = k("k.copy")), 1600);
  });
  return el;
}

// ── The line ─────────────────────────────────────────────────────────────────

/** What "open …" would start, by what was typed: the program's own name, or null where there is none. */
const programs = new Map<string, string | null>();
let looking: Promise<void> | null = null;

/** The wishes of a line that can be done: "open the jar" is none where no program has such a name. */
function wishesOf(text: string): Wish[] {
  const all = understand(text, new Date(), getLang()).filter((w) => w.do !== "ask" || mind);
  return all.flatMap((wish): Wish[] => {
    if (wish.do !== "open") return [wish];
    const app = programs.get(wish.name);
    if (app === undefined) looking = lookFor(wish.name);
    return app ? [{ do: "open", name: app }] : [];
  });
}

async function lookFor(name: string): Promise<void> {
  programs.set(name, null);
  const app = IS_TAURI ? await Bridge.appThere(name) : name;
  if (!app) return;
  programs.set(name, app);
  if (box.value) typed();
}

/** What is typed, understood anew at every key. */
function typed(): void {
  box.style.height = "auto";
  box.style.height = `${Math.min(120, Math.max(36, box.scrollHeight))}px`;
  const text = box.value;
  wishes = wishesOf(text);
  // Several lines are a text for somebody to read, not a wish of three words.
  if (text.includes("\n")) wishes = [...wishes].sort((a, b) => Number(b.do === "ask") - Number(a.do === "ask"));
  wishes = wishes.slice(0, OFFERS);
  at = 0;
  drawOffers();
  buttons();
}

function drawOffers(): void {
  offers.hidden = !wishes.length;
  arrange();
  offers.replaceChildren(...wishes.map((wish, i) => {
    const { icon: path, text } = offerOf(wish);
    const el = h("button", { type: "button", id: `offer-${i}`, class: i === at ? "offer on" : "offer", role: "option", "aria-selected": String(i === at), tabindex: -1 },
      h("span", { class: "art" }, icon(path, 17)), h("span", { class: "what", text }),
      wish.do === "ask" && mind?.agreed ? h("span", { class: "by", text: NAMES[mind.who] }) : null,
      h("span", { class: "enter" }, icon(ICONS.enter, 15)));
    el.addEventListener("pointermove", () => { if (at !== i) { at = i; drawOffers(); } });
    el.addEventListener("click", () => go(wish));
    return el;
  }));
  if (wishes.length) box.setAttribute("aria-activedescendant", `offer-${at}`);
  else box.removeAttribute("aria-activedescendant");
}

function buttons(): void {
  const stops = !!asking && !box.value.trim();
  root.classList.toggle("thinks", !!asking);
  send.replaceChildren(icon(stops ? ICONS.stop : ICONS.send, 18));
  send.title = k(stops ? "k.stop" : "k.send");
  send.setAttribute("aria-label", send.title);
  send.disabled = !stops && !box.value.trim();
}

/** Enter: the wish that is marked. Whether there is such a program is known a moment after the last key. */
async function enter(): Promise<void> {
  await looking;
  go(wishes[at]);
}

function go(wish: Wish | undefined): void {
  if (!wish) return;
  const text = box.value.trim();
  box.value = "";
  wishes = [];
  typed();
  void does(wish, text);
}

async function does(wish: Wish, asked: string): Promise<void> {
  if (wish.do === "ask") return ask(wish.text);
  if (wish.do === "look") return ask(wish.text);
  if (wish.do === "own") return own(wish.what, asked);
  const el = turn(asked);
  const wait = dots();
  const late = window.setTimeout(() => { el.append(wait); toEnd(); }, 250);
  const said = await fulfil(wish).catch(() => say(k("k.failed"), "answer failed"));
  window.clearTimeout(late);
  wait.remove();
  el.append(said);
  toEnd();
}

/** What the mascot is told to do itself. Where it goes, or something else opens, the bubble goes as well. */
function own(what: Own, asked: string): void {
  switch (what) {
    case "come":
      void Bridge.buddyDo("come");
      turn(asked).append(say(t("vo.here"), "answer dim"));
      return;
    case "trick":
      void Bridge.buddyDo("trick");
      turn(asked);
      return;
    case "quiet":
      // For an hour, as the voice does it: nobody wonders tomorrow why it is so still.
      void Bridge.setDnd(true, "60");
      turn(asked).append(say(t("vo.quietHour"), "answer dim"));
      return;
    case "sound":
      void Bridge.setDnd(false);
      turn(asked).append(say(t("fl.dndOff"), "answer dim"));
      return;
    case "hide":
      close();
      void Bridge.buddyDo("hide");
      return;
    case "settings":
      close();
      void Bridge.openSettingsWindow();
      return;
    case "open":
    case "waiting":
      close();
      void Bridge.buddyOpenIsland();
      return;
    case "close":
      close();
  }
}

box.addEventListener("input", typed);
box.addEventListener("keydown", (e) => {
  if (e.isComposing) return;
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    if (box.value.trim()) void enter();
    // Nothing typed: Enter is for the one button that stands out in what was said last.
    else log.lastElementChild?.querySelector<HTMLButtonElement>(".act.main")?.click();
  } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && wishes.length > 1 && !box.value.includes("\n")) {
    e.preventDefault();
    at = (at + (e.key === "ArrowDown" ? 1 : wishes.length - 1)) % wishes.length;
    drawOffers();
  }
});
send.addEventListener("click", () => {
  if (asking && !box.value.trim()) void Bridge.mindStop(asking.id);
  else void enter();
  box.focus();
});
shut.addEventListener("click", () => shutIt());
document.addEventListener("keydown", (e) => {
  // Whatever was pressed last, what is typed goes into the line.
  if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey && !quiet) box.focus();
  if (e.key !== "Escape") return;
  e.preventDefault();
  if (box.value) {
    box.value = "";
    typed();
  } else shutIt();
});

// ── Coming and going ─────────────────────────────────────────────────────────

let openings = 0;
/** An example now and then: nobody reads a manual to a mascot. */
function hint(): string {
  const tries = ["k.try.sum", "k.try.timer", "k.try.note", "k.try.day", "k.try.measure"] as const;
  return openings++ % 2 ? k("k.try.line", { line: k(tries[(openings >> 1) % tries.length]) }) : k("k.line");
}

const hands: Hands = {
  close: () => close(),
  ask: (wish) => { type(); void Bridge.talkType(); void does(wish, ""); },
  over(el) {
    shutting.delete(el);
    const around = el.closest(".turn");
    el.remove();
    if (around && !around.querySelector(".turn-body")) around.remove();
    if (log.childElementCount) return;
    if (quiet) return close();
    log.hidden = true;
    arrange();
  },
  onShut: (el, then) => shutting.set(el, then),
};

function show(how: string, text: string): void {
  window.clearTimeout(goes);
  const fresh = !open;
  open = true;
  programs.clear();
  if (fresh && Date.now() - closedAt > FORGET_MS) {
    log.replaceChildren();
    turns = [];
  }
  if (how === "ask" || how === "today") {
    type();
    if (text) box.value = text;
    typed();
    if (how === "today") void does({ do: "day", date: null }, capital(dayName(dayKey(new Date()))));
  } else {
    // Said into an open talk it is one more line of it; else it stands alone.
    if (fresh) {
      quiet = true;
      log.replaceChildren();
    }
    const said = sayingOf(how, text, hands);
    if (!said) return close();
    turn("").append(said);
    stays = Math.max(stays, Date.now() + (how === "note" ? NOTE_FOR_MS : SAID_FOR_MS));
  }
  log.hidden = !log.childElementCount;
  root.classList.toggle("quiet", quiet);
  box.placeholder = hint();
  if (!quiet) welcome(greets, (wish, asked) => void does(wish, asked), (notes) => turn("").append(notesDue(notes, hands)));
  arrange();
  line.hidden = quiet;
  shut.hidden = !quiet;
  shut.setAttribute("aria-label", k("k.close"));
  root.classList.add("up");
  told = 0;
  fit();
  if (quiet) goes = window.setTimeout(leave, stays - Date.now());
}

/** The user has something to say to it, too. */
function type(): void {
  quiet = false;
  root.classList.remove("quiet");
  line.hidden = false;
  shut.hidden = true;
  window.setTimeout(() => box.focus(), 0);
}

/** Nobody is looking at it any more. */
function leave(): void {
  if (bubble.matches(":hover") || asking) goes = window.setTimeout(leave, 4_000);
  else close();
}

/** By hand. What it said by itself has been seen then; the end of a talk says nothing about what stood in it. */
function shutIt(): void {
  if (quiet) for (const then of shutting.values()) then();
  close();
}

function close(): void {
  if (!open) return;
  void Bridge.talkClose();
  if (!IS_TAURI) closed();
}

function closed(): void {
  open = false;
  closedAt = Date.now();
  told = 0;
  stays = 0;
  shutting.clear();
  window.clearTimeout(goes);
  root.classList.remove("up");
}

/** Work goes on elsewhere: an empty bubble has nothing to wait for. */
window.addEventListener("blur", () => {
  if (open && !quiet && log.hidden && !box.value.trim()) close();
});

// ── Start ────────────────────────────────────────────────────────────────────

/** Who answers may have changed: in Settings, by a yes, by signing in or out. */
async function settled(): Promise<void> {
  if (IS_TAURI) mind = await Bridge.mindWho();
  else if (mind) mind.agreed = true;
}

function settle(settings: Partial<Settings>): void {
  State.settings = { ...State.settings, ...settings };
  dress(State.settings);
  void settled();
}

async function main(): Promise<void> {
  if (IS_TAURI) guardWebview();
  const asks = new URLSearchParams(location.search);
  const boot = await Bridge.boot();
  if (boot) {
    setSystemLang(boot.systemLang);
    setPlatform(boot.platform);
  }
  settle(boot?.settings ?? {});
  const forced = asks.get("lang");
  await setLang(isLang(forced) ? forced : resolveLang(State.settings.language));
  Agenda.load();
  Timers.load();
  for (const news of [State, Agenda, Timers]) news.subscribe(refresh);
  await onEvent<Settings>("settings-changed", (s) => {
    settle(s);
    void setLang(resolveLang(s.language));
  });
  await onEvent<Place>("talk-place", place);
  await onEvent<{ how: string; text: string }>("talk-open", ({ how, text }) => show(how, text));
  await onEvent("talk-closed", closed);
  await onEvent<MindNews>("mind", heard);
  await onEvent("chatgpt-changed", () => void settled());
  await Bridge.talkReady();
  if (!IS_TAURI) {
    if (import.meta.env.DEV) (await import("../demo-controls")).pretendControls(asks);
    demo(asks);
  }
}

// ── In a plain browser ───────────────────────────────────────────────────────

/**
 * `?side=&tail=&text=<typed>&do=<said and done>&say=<timer|note>&about=<its JSON>`: how it looks, without the app.
 * `&full` a full day (weather, a timer, music), `&first=<1|all>` nobody was asked before, `&fails=<help>` no answer.
 */
function demo(asks: URLSearchParams): void {
  if (asks.has("full")) {
    State.settings.islandWeatherCity = "istanbul";
    State.settings.islandMedia = true;
    Bridge.islandWeather = async () => ({ temperature: 7.4, code: 61, feelsLike: 4.8, isDay: false, wind: 21, high: 9.1, low: 5.2, hours: [], ahead: [], tomorrow: null });
    Bridge.islandMedia = async () => ({ title: "Uzun İnce Bir Yol", artist: "Demo", source: "Spotify", playing: true, artwork: null, canPrevious: true, canToggle: true, canNext: true, positionMs: 1000, durationMs: 200_000, canSeek: true });
    void Timers.set("çay", 4 * 60_000 - 21_000);
  }
  State.settings.tone = (asks.get("tone") as Settings["tone"]) ?? State.settings.tone;
  State.settings.mascotTheme = (asks.get("theme") as Settings["mascotTheme"]) ?? State.settings.mascotTheme;
  dress(State.settings);
  const first = asks.get("first");
  mind = { who: "chatgpt", agreed: first === null, choice: first === "all" ? ["chatgpt", "claude", "codex"] : [] };
  document.body.style.background = "linear-gradient(135deg, #38507a, #7a5a86)";
  place({ side: (asks.get("side") as Place["side"]) ?? "above", tail: Number(asks.get("tail") ?? 196), most: 460 });
  show(asks.get("say") ?? "ask", asks.get("about") ?? asks.get("text") ?? "");
  const wish = asks.get("do");
  if (wish) void does(understand(wish, new Date(), getLang())[0], wish);
}

function preview(id: string, asked: string): void {
  const failed = new URLSearchParams(location.search).get("fails");
  if (failed) return void window.setTimeout(() => heard({ id, text: "…", state: "failed", help: failed as MindNews["help"] }), 400);
  const said = `**${capital(asked)}**\n\nThat depends on what you want:\n\n- something quick: \`npm run dev\`\n- something thorough: read the guide first\n\n::do {"note":"read the guide","date":"${dayKey(new Date())}","time":"21:00"}\n::do {"site":"https://example.com/guide"}`;
  let n = 0;
  const step = () => {
    n += 12;
    heard({ id, text: said.slice(0, n), state: n < said.length ? "thinks" : "done", help: "" });
    if (n < said.length) window.setTimeout(step, 40);
  };
  window.setTimeout(step, 500);
}

void main();
