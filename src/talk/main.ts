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
import { understand, type Own, type Wish } from "../core/wish";
import { getLang, isLang, resolveLang, setLang, setPlatform, setSystemLang } from "../i18n/core";
import { t } from "../i18n/island";
import { k } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import { planView } from "../ui/plan";
import { dress } from "../ui/tone";
import { actButton, button, copy, dayForMind, firstWords, fulfil, offerOf, say, timerView } from "./does";
import { ICONS } from "./icons";
import { sayingOf } from "./says";

/** What the window keeps free round the bubble (talk.rs MARGIN). */
const MARGIN = 16;
/** What was said is forgotten when the bubble has been closed for so long. */
const FORGET_MS = 5 * 60_000;
/** Something the mascot said by itself goes again after this, unless the pointer is on it. */
const SAID_FOR_MS = 25_000;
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
/** The user has read where a question goes, and said yes. */
let agreed = false;
let wishes: Wish[] = [];
let at = 0;
let closedAt = 0;
let goes: number | undefined;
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
  if (mind && !agreed) return first(mind, asked, el);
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

/** Before anything leaves this computer: where it goes, and whether that is all right. */
function first(who: Mind, asked: string, el: HTMLElement): void {
  const yes = button(k("k.ask.yes"), async () => {
    await Bridge.mindAgree(who);
    agreed = true;
    words.remove();
    ask(asked, el);
  }, true);
  const words = h("div", { class: "answers" }, say(firstWords(who)), say(k("k.ask.firstRest"), "note"),
    h("div", { class: "acts" }, yes, button(k("k.ask.other"), () => { void Bridge.openSettingsWindow("asistan"); close(); })));
  el.append(words);
  toEnd();
  yes.focus();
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
  box.style.height = `${Math.min(116, Math.max(28, box.scrollHeight))}px`;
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
    void enter();
  } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && wishes.length > 1 && !box.value.includes("\n")) {
    e.preventDefault();
    at = (at + (e.key === "ArrowDown" ? 1 : wishes.length - 1)) % wishes.length;
    drawOffers();
  }
});
send.addEventListener("click", () => {
  if (asking && !box.value.trim()) void Bridge.mindStop(asking.id);
  else void enter();
});
shut.addEventListener("click", () => close());
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  e.preventDefault();
  if (box.value) {
    box.value = "";
    typed();
  } else close();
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

function show(how: string, text: string): void {
  window.clearTimeout(goes);
  const fresh = !open;
  open = true;
  programs.clear();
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
    const said = sayingOf(how, text, { close, ask: (wish) => { type(); void Bridge.talkType(); void does(wish, ""); } });
    if (!said) return close();
    turn("").append(said);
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
  if (quiet) goes = window.setTimeout(leave, SAID_FOR_MS);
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

function close(): void {
  if (!open) return;
  void Bridge.talkClose();
  if (!IS_TAURI) closed();
}

function closed(): void {
  open = false;
  closedAt = Date.now();
  told = 0;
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
  void Bridge.mindWho().then((answers) => {
    mind = answers?.who ?? null;
    agreed = !!answers?.agreed;
  });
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
  agreed = !asks.has("first");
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
