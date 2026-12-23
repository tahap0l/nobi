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
import "./talk.css";
import { Agenda, dayKey } from "../core/agenda";
import { Bridge, IS_TAURI, onEvent, type Mind, type MindNews } from "../core/bridge";
import { mayLookUp, question, readAnswer, type Along, type Turn } from "../core/mind";
import { State, type Settings } from "../core/state";
import { Timers } from "../core/timers";
import { capital } from "../core/when-said";
import { guardWebview } from "../core/webview";
import { understand, type Wish } from "../core/wish";
import { getLang, isLang, resolveLang, setLang, setPlatform, setSystemLang } from "../i18n/core";
import { k } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import { planView } from "../ui/plan";
import { dress } from "../ui/tone";
import { actButton, button, copy, dayForMind, fulfil, offerOf, say, timerView } from "./does";
import { ICONS } from "./icons";
import { noteDue, sayingOf, type Hands } from "./says";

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
}

const root = document.getElementById("root")!;
const log = h("div", { class: "log", role: "log", "aria-live": "polite", hidden: true });
const offers = h("div", { class: "offers", role: "listbox", hidden: true });
const chips = h("div", { class: "chips" });
const box = h("textarea", { rows: 1, spellcheck: "false", autocomplete: "off", "aria-controls": "offers" });
const send = h("button", { type: "button", class: "tool go" }, icon(ICONS.send, 16));
const line = h("div", { class: "line" }, box, send);
const shut = h("button", { type: "button", class: "tool shut" }, icon(ICONS.close, 13));
const tail = h("span", { class: "tail", "aria-hidden": "true" });
const bubble = h("div", { class: "bubble", role: "dialog" }, log, offers, chips, line, shut, tail);
offers.id = "offers";
root.append(bubble);

let open = false;
/** It only says something: no line, no keyboard. */
let quiet = false;
let mind: Mind | null = null;
let wishes: Wish[] = [];
let at = 0;
let closedAt = 0;
let goes: number | undefined;
/** What it says by itself stays until then. */
let stays = 0;
/** What it means when the user closes the bubble by hand, with that still in it. */
const shutting = new Map<HTMLElement, () => void>();
/** The question that is being answered. */
let asking: { id: string; turn: HTMLElement; asked: string; own: boolean } | null = null;
let turns: Turn[] = [];

// ── Its size ─────────────────────────────────────────────────────────────────

let told = 0;
/** Tells the window how tall the bubble wants to be. */
function fit(): void {
  if (!open) return;
  // The log gives way when there is no more room; everything else is as tall as it is.
  const height = Math.ceil(bubble.getBoundingClientRect().height / scale()) + 2 * MARGIN;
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

function place(p: Place): void {
  root.dataset.side = p.side;
  root.style.setProperty("--tail", `${p.tail - MARGIN}px`);
  root.style.setProperty("--most", `${p.most - 2 * MARGIN}px`);
}

// ── What is said ─────────────────────────────────────────────────────────────

const atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 40;
function toEnd(): void {
  log.scrollTop = log.scrollHeight;
}

function turn(asked: string): HTMLElement {
  const el = h("div", { class: "turn" }, asked ? h("div", { class: "asked", text: asked }) : null);
  log.append(el);
  while (log.childElementCount > 30) log.firstElementChild!.remove();
  log.hidden = false;
  chips.hidden = true;
  toEnd();
  return el;
}

const dots = () => h("span", { class: "dots", role: "img", "aria-label": k("k.ask.thinks") }, h("i"), h("i"), h("i"));

// ── Asking ───────────────────────────────────────────────────────────────────

function ask(asked: string, el = turn(asked)): void {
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
      answers.replaceChildren(say(news.text || k("k.failed"), "answer failed"),
        h("div", { class: "acts" }, button(k("k.again"), () => { answers.remove(); ask(asked, el); }), button(k("k.settings"), () => void Bridge.openSettingsWindow("asistan"))));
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

/** What is typed, understood anew at every key. */
function typed(): void {
  box.style.height = "auto";
  box.style.height = `${Math.min(116, Math.max(28, box.scrollHeight))}px`;
  const text = box.value;
  wishes = understand(text, new Date(), getLang()).filter((w) => w.do !== "ask" || mind);
  // Several lines are a text for somebody to read, not a wish of three words.
  if (text.includes("\n")) wishes = [...wishes].sort((a, b) => Number(b.do === "ask") - Number(a.do === "ask"));
  wishes = wishes.slice(0, OFFERS);
  at = 0;
  drawOffers();
  buttons();
}

function drawOffers(): void {
  offers.hidden = !wishes.length;
  chips.hidden = !!wishes.length || !log.hidden;
  offers.replaceChildren(...wishes.map((wish, i) => {
    const { icon: path, text } = offerOf(wish, mind);
    const el = h("button", { type: "button", id: `offer-${i}`, class: i === at ? "offer on" : "offer", role: "option", "aria-selected": String(i === at), tabindex: -1 },
      icon(path, 16), h("span", { class: "what", text }), h("kbd", { text: "Enter" }));
    el.addEventListener("pointermove", () => { if (at !== i) { at = i; drawOffers(); } });
    el.addEventListener("click", () => go(wish));
    return el;
  }));
  if (wishes.length) box.setAttribute("aria-activedescendant", `offer-${at}`);
  else box.removeAttribute("aria-activedescendant");
}

function buttons(): void {
  const stops = !!asking && !box.value.trim();
  send.replaceChildren(icon(stops ? ICONS.stop : ICONS.send, 16));
  send.title = k(stops ? "k.stop" : "k.send");
  send.setAttribute("aria-label", send.title);
  send.disabled = !stops && !box.value.trim();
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
  const el = turn(asked);
  const wait = dots();
  const late = window.setTimeout(() => { el.append(wait); toEnd(); }, 250);
  const said = await fulfil(wish).catch(() => say(k("k.failed"), "answer failed"));
  window.clearTimeout(late);
  wait.remove();
  el.append(said);
  toEnd();
}

box.addEventListener("input", typed);
box.addEventListener("keydown", (e) => {
  if (e.isComposing) return;
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    go(wishes[at]);
  } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && wishes.length > 1 && !box.value.includes("\n")) {
    e.preventDefault();
    at = (at + (e.key === "ArrowDown" ? 1 : wishes.length - 1)) % wishes.length;
    drawOffers();
  }
});
send.addEventListener("click", () => {
  if (asking && !box.value.trim()) void Bridge.mindStop(asking.id);
  else go(wishes[at]);
});
shut.addEventListener("click", () => shutIt());
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  e.preventDefault();
  if (box.value) {
    box.value = "";
    typed();
  } else shutIt();
});

// ── Coming and going ─────────────────────────────────────────────────────────

const HOURS = [5, 12, 18, 23] as const;
function welcome(): void {
  const hour = new Date().getHours();
  const hello = k(hour < HOURS[0] || hour >= HOURS[3] ? "k.hi.night" : hour < HOURS[1] ? "k.hi.morning" : hour < HOURS[2] ? "k.hi.day" : "k.hi.evening");
  const next = Agenda.next();
  const running = Timers.all();
  const chip = (path: string, text: string, wish: Wish) => {
    const el = h("button", { type: "button", class: "chip" }, icon(path, 14), text);
    el.addEventListener("click", () => void does(wish, text));
    return el;
  };
  chips.replaceChildren(
    h("div", { class: "hello" }, h("strong", { text: hello }), next ? h("span", { text: k("k.next", { what: `${next.time} ${next.text}` }) }) : null),
    // What it has said already, and nobody has answered.
    ...(quiet ? [] : Agenda.waiting().slice(0, 2).map((item) => h("div", { class: "running" }, noteDue(item, hands)))),
    ...running.slice(0, 3).map((timer) => h("div", { class: "running" }, timerView(timer))),
    chip(ICONS.day, k("k.chip.today"), { do: "day", date: null }),
    ...(State.settings.islandWeatherCity ? [chip(ICONS.weather, k("k.chip.weather"), { do: "weather", date: null })] : []),
    chip(ICONS.timer, k("k.chip.timer"), { do: "timer", ms: 5 * 60_000, text: "" }));
  const tries = ["k.try.sum", "k.try.timer", "k.try.note", "k.try.day", "k.try.measure"] as const;
  box.placeholder = k("k.line");
  // An example now and then: nobody reads a manual to a mascot.
  if (openings++ % 2) box.placeholder = k("k.try.line", { line: k(tries[(openings >> 1) % tries.length]) });
}
let openings = 0;

const hands: Hands = {
  close: () => close(),
  ask: (wish) => { type(); void Bridge.talkType(); void does(wish, ""); },
  over(el) {
    shutting.delete(el);
    const around = el.closest(".turn, .running");
    el.remove();
    if (around && !around.querySelector(".turn-body")) around.remove();
    if (log.childElementCount) return;
    if (quiet) return close();
    log.hidden = true;
    chips.hidden = !!wishes.length;
  },
  onShut: (el, then) => shutting.set(el, then),
};

function show(how: string, text: string): void {
  window.clearTimeout(goes);
  const fresh = !open;
  open = true;
  if (fresh && Date.now() - closedAt > FORGET_MS) {
    log.replaceChildren();
    turns = [];
  }
  if (how === "ask") {
    type();
    if (text) box.value = text;
    typed();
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
  welcome();
  chips.hidden = quiet || !log.hidden || !!wishes.length;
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

/** By hand: what it said has been seen. */
function shutIt(): void {
  for (const then of shutting.values()) then();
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

function settle(settings: Partial<Settings>): void {
  State.settings = { ...State.settings, ...settings };
  dress(State.settings);
  void Bridge.mindWho().then((who) => { mind = who; });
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
  await onEvent<Settings>("settings-changed", (s) => {
    settle(s);
    void setLang(resolveLang(s.language));
  });
  await onEvent<Place>("talk-place", place);
  await onEvent<{ how: string; text: string }>("talk-open", ({ how, text }) => show(how, text));
  await onEvent("talk-closed", closed);
  await onEvent<MindNews>("mind", heard);
  await Bridge.talkReady();
  if (!IS_TAURI) demo(asks);
}

// ── In a plain browser ───────────────────────────────────────────────────────

/** `?side=&text=&say=&ask=`: how it looks, without the app. */
function demo(asks: URLSearchParams): void {
  mind = "claude";
  document.body.style.background = "linear-gradient(135deg, #38507a, #7a5a86)";
  place({ side: (asks.get("side") as Place["side"]) ?? "above", tail: Number(asks.get("tail") ?? 186), most: 460 });
  show(asks.get("say") ?? "ask", asks.get("about") ?? asks.get("text") ?? "");
  const wish = asks.get("do");
  if (wish) void does(understand(wish, new Date(), getLang())[0], wish);
}

function preview(id: string, asked: string): void {
  const said = `**${capital(asked)}**\n\nThat depends on what you want:\n\n- something quick: \`npm run dev\`\n- something thorough: read the guide first\n\n::do {"note":"read the guide","date":"${dayKey(new Date())}","time":"21:00"}\n::do {"site":"https://example.com/guide"}`;
  let n = 0;
  const step = () => {
    n += 12;
    heard({ id, text: said.slice(0, n), state: n < said.length ? "thinks" : "done" });
    if (n < said.length) window.setTimeout(step, 40);
  };
  window.setTimeout(step, 500);
}

void main();
