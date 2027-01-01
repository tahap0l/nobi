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
import "../ui/weather.css";
import "../ui/system.css";
import "../ui/who.css";
import "./talk.css";
import "./song.css";
import "./live.css";
import { Agenda, dayKey } from "../core/agenda";
import { isBedtime } from "../core/bedtime";
import { pointerIsBeside } from "../core/beside";
import { Bridge, IS_TAURI, onEvent, type Answerer, type ChatGptAccount, type MindNews } from "../core/bridge";
import { Events } from "../core/events";
import { canRead, type Errand, type GivenFile } from "../core/given";
import type { LiveNews, LiveSigning } from "../core/live";
import { calledBy } from "../core/called";
import { isSameDisplay, type Look, type Part } from "../core/look";
import { heardBy, isStrange, makerOf, mayLookUp, question, readAnswer, withKept, type Along, type Turn } from "../core/mind";
import type { Minded, SaysIt } from "../core/muse";
import type { Mention } from "../core/occasion";
import { Me } from "../core/me";
import { tellMe } from "../core/me-tell";
import { Speech } from "../core/speech";
import { State, type Settings } from "../core/state";
import { readSteps } from "../core/steps";
import { Timers } from "../core/timers";
import { Untils } from "../core/untils";
import { capital, dayName, spanName } from "../core/when-said";
import { guardWebview } from "../core/webview";
import { thingOf, understand, type Own, type Wish } from "../core/wish";
import { isForTheHead } from "../core/chat";
import { getLang, getPlatform, isLang, resolveLang, setLang, setPlatform, setSystemLang } from "../i18n/core";
import { k } from "../i18n/talk";
import { withLogo } from "../ui/app-mark";
import { h, icon } from "../ui/dom";
import "../ui/marks";
import { planView } from "../ui/plan";
import { dress } from "../ui/tone";
import { dayIn, keepDay } from "./ahead";
import { actButton, button, calendarsForMind, copy, dayForMind, dayView, fulfil, offerOf, ownDeed, programOf, say, trouble, wordOf, type Row } from "./does";
import { dropOf, type Drop } from "./drop";
import { company, forgetChat, hearFacts, hush, isLow, learn, gestures, lineOf, names, pause, persona, pretendFacts, says as saysTo, saysOfDay, stops, takes, wonder } from "./chat";
import { hearMind, isItsOwn, listens, minded, minds, musing, pretendBook, said as itSaid, spokenOf } from "./muse";
import { nightList } from "./night";
import { notMeant } from "./misread";
import { endInSight } from "./end";
import { givenPlace, type Enclosed } from "./given";
import { ICONS } from "./icons";
import { dictating, LINE, listen as listenNow, type Dictated } from "./dictate";
import { talking } from "./live";
import { Doer, hearAnswers } from "./live-does";
import { canTalk, connect } from "./live-line";
import { signingNews } from "./live-signin";
import { plusButton } from "./plus";
import { forgetPast, hearPast, pastHost, pretendPast } from "./past";
import { allDue, asksFirst, sayingOf, type Hands } from "./says";
import { listen as hearPlayers } from "./song";
import { sourcesRow } from "./sources";
import { SendOffs, type Off } from "./send-off";
import type { SendSession } from "../core/enclosed";
import { SendTos } from "./send-to";
import { stepsView, type StepsView } from "./steps";
import { forgetOne } from "./one";
import { forgetPrograms, meantBy } from "./until";
import { Vault } from "./vault";
import { refresh, welcome } from "./welcome";
import { answererIs, chooser, instead, outOfSight, signIn, waitNoMore, waits } from "./who";

/** What the window keeps free round the bubble (talk.rs MARGIN). */
const MARGIN = 16;
/** What was said is forgotten when the bubble has been closed for so long; a question that waits for somebody to answer it, later: a key takes a while to get. */
const FORGET_MS = 5 * 60_000;
const WAIT_MS = 60 * 60_000;
/**
 * What the mascot said by itself goes again after this, unless the pointer is on it. What the user asked for (a
 * timer, a letter they opened) stays longer than what it says of its own accord, and a note whose time has come wants an
 * answer: then the island's pill holds it.
 */
const SAID_FOR_MS: Record<string, number> = { timer: 25_000, note: 10 * 60_000, until: 25_000, letter: 60_000 };
const NUDGE_FOR_MS = 12_000;
/** Two or three words beside it, and as long as they take to read. */
const BRIEF_MS = 1_900;
const ASKS_FOR_MS = 20_000;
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
/** What stays on this computer of all that is asked in this talk. */
const vault = new Vault();
/** What the user gave the mascot; it lies on the line for as long as he asks about it. */
const gift = givenPlace({
  ask: (said, errand) => ask(said, { errand }),
  write: (text) => { box.setRangeText(text, box.selectionStart, box.selectionEnd, "end"); typed(); },
  own: (text) => ask(text),
  close: () => close(),
  changed: () => { plus.close(); newPicture(); typed(); hint(); },
  mind: () => mind,
  hold: (text) => vault.hold(text),
});
const plus = plusButton(() => { typed(); box.focus(); }, [
  { icon: ICONS.look, text: "k.do.look", press: () => void Bridge.lookNow() },
  { icon: ICONS.file, text: "k.plus.file", press: () => void Bridge.givenPick() },
  { icon: ICONS.paste, text: "k.plus.paste", press: () => void gift.pasteNow() },
  { icon: ICONS.who, text: "k.who.title", by: () => mind?.name ?? k("k.who.nobody"), press: () => pickWho() },
]);
const line = h("div", { class: "composer" }, gift.el, plus.el, box, send);
const shut = h("button", { type: "button", class: "tool shut" }, icon(ICONS.close, 14));
const sheet = h("div", { class: "sheet" }, greets, log, gift.view, offers, shut);
const bubble = h("div", { class: "bubble", role: "dialog" }, h("div", { class: "holds" }, sheet, point()), line);
offers.id = "offers";
root.append(bubble);

/** How the line for a talk is opened; the pictures have a pretend one. */
let opens = connect;
/** Talking with it out loud; null where the web view can't. */
/** Whose service the voice is. */
const LIVE_MAKER = "openai";
/** Those the user has let read what others were asked before; until it is forgotten. */
let tellsOn: ReadonlySet<string> = new Set();
const live = canTalk() ? talking({
  turn: () => turn(""),
  draw: (what) => drawn(() => {
    what();
    if (!log.childElementCount) arrange();
  }),
  talks(on) {
    root.classList.toggle("talks", on);
    // What is said, and why it ended, stands where the picture is.
    if (on && !gift.view.hidden) gift.fold();
    plus.close();
    typed();
    if (!on && open) box.focus();
  },
  there: () => open && !quiet,
  before: () => heardBy("", turns, LIVE_MAKER, tellsOn),
  over: (said) => {
    const among = turns;
    // Where nobody can look for what stays here, none of it is told on.
    vault.held(said).then((said) => among.push(...said.map((turn) => ({ ...turn, by: LIVE_MAKER }))), () => {});
  },
  doer: (place) => new Doer({ ...place, leave: aside, mind: () => mind, settled: () => void settled(), vault }),
}, (tells, devices) => opens(tells, devices)) : null;
if (live) box.after(live.bar, live.button);

/** How a recorder for what is dictated is opened; the pictures have a pretend one. */
let hears: Parameters<typeof dictating>[1];
/** It came only to listen for another window's box: once that is written down it goes again. */
let lent: HTMLElement | null = null;
/**
 * Speaking instead of typing (dictate.ts): a microphone in the line. Where nobody could listen there is none:
 * Linux has no dictation of its own, and its web view records nothing.
 */
const dictation = getPlatform() !== "linux" ? dictating({
  write(text) {
    const before = box.value.slice(0, box.selectionStart);
    // A word goes beside the one before it, not into it.
    box.setRangeText(`${before && !/\s$/.test(before) ? " " : ""}${text}`, box.selectionStart, box.selectionEnd, "end");
    typed();
  },
  records(on) {
    root.classList.toggle("dictates", on);
    arrange();
  },
  focus: () => { if (!quiet) box.focus(); },
  failed(text, key) {
    const el = h("div", { class: "answers live-why" }, say(text, "answer failed"),
      key ? h("div", { class: "acts" }, button(k("k.settings"), () => aside(() => void Bridge.openSettingsWindow("yapayzeka/mind-openai")), true)) : null);
    drawn(() => (lent ?? turn("")).replaceChildren(el));
    lent = null;
    stays = Date.now() + NUDGE_FOR_MS;
    if (quiet) goes = window.setTimeout(leave, NUDGE_FOR_MS);
  },
  leave() {
    const mine = lent;
    lent = null;
    if (quiet) return close();
    mine?.remove();
    log.hidden = !log.childElementCount;
    arrange();
  },
}, (...how) => (hears ?? listenNow)(...how)) : null;
if (dictation) box.after(dictation.bar, dictation.button);
// The shortcut dictates into the box that has the keyboard: Rust hears which one that is.
box.addEventListener("focus", () => void Bridge.dictateAt(LINE));
box.addEventListener("blur", () => void Bridge.dictateAt(""));

let open = false;
/** It only says something: no line, no keyboard. */
let quiet = false;
/** And no more than two or three words, which go by themselves. A click on them opens the bubble. */
let brief = false;
/** Who answers; null: nobody is to be asked. */
let mind: Answerer | null = null;
let rows: Row[] = [];
let at = 0;
let closedAt = 0;
let forgets: number | undefined;
let goes: number | undefined;
/** What it says by itself stays until then. */
let stays = 0;
/** What it means when the user closes by hand what the mascot said by itself. */
const shutting = new Map<HTMLElement, { then: () => void; within?: boolean }>();
/** Who wants to know, once it goes, whether that was read: pointed at, answered, or closed by hand. */
let ends: ((read: boolean) => void)[] = [];
let touched = false;
let ranOut = false;
/** The word the user is about to say the program for. */
let meaning: string | null = null;
/** Who is asked: this one, whoever answers by then. */
type Whom = Pick<Answerer, "who" | "stays">;
/**
 * The question that is being answered. `goes`: as it goes out, without what stays here; empty until it is on its way.
 * `who`: by somebody else than usual. `stays`: where it does (`Answerer.stays`). `among`: the talk it belongs to.
 * `by`: whose service it is, and `kept`: so much of what others were asked it wasn't told. `came`: as much of the answer as is there.
 */
let asking: { id: string; turn: HTMLElement; asked: string; goes: string; errand: Errand | null; who?: Whom; stays: string; by: string; kept: number; among: Turn[]; about: object | null; enclosed: Enclosed | null; own: boolean; strange: boolean; small: boolean; came: string; itself: Itself | null } | null = null;
/** It answers out of its own mind: what that was when it was asked, who it thinks with, how it says it as far as that is known; and an end to its thinking. */
interface Itself { is: Minded; who: Answerer; how: SaysIt | null; rests: () => void }
/** What was said. Forgotten, it is another list: an answer that is still coming belongs to the one before. */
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
  // Whatever was typed or given waits until they have done talking.
  if (live?.on()) offers.hidden = true;
  if (!log.childElementCount) log.hidden = true;
  greets.hidden = quiet || !!meaning || !log.hidden || !offers.hidden || !!box.value || !gift.el.hidden;
  sheet.parentElement!.hidden = greets.hidden && log.hidden && offers.hidden && gift.view.hidden;
  // What was given has a ✕ of its own, and in a talk the one in the line ends that.
  shut.hidden = brief || !quiet && ((greets.hidden && log.hidden) || !gift.view.hidden || !!live?.on());
  sheet.classList.toggle("shuts", !shut.hidden && !quiet);
  const wide = !gift.view.hidden;
  if (root.classList.contains("wide") === wide) return;
  root.classList.toggle("wide", wide);
  fit();
}

// ── Its size ─────────────────────────────────────────────────────────────────

let told = "";
/** Tells the window how tall the bubble wants to be, and whether it is the wide one. */
function fit(): void {
  // Of a window that is only just coming it has no more than a strip, and every word stands on a line of its own.
  if (!open || window.innerWidth < 100) return;
  // The log gives way when there is no more room; everything else is as tall as it is.
  const height = Math.ceil(bubble.getBoundingClientRect().height / scale()) + 2 * MARGIN;
  fill();
  const wide = !gift.view.hidden;
  if (`${height} ${wide}` === told) return;
  told = `${height} ${wide}`;
  void Bridge.talkFit(height, wide);
}
/** While it grows out of the mascot it is drawn a little smaller than it is. */
const scale = () => {
  const m = /matrix\(([\d.]+)/.exec(getComputedStyle(bubble).transform);
  return m ? Number(m[1]) || 1 : 1;
};
const sized = new ResizeObserver(() => { nestle(); fit(); });
for (const el of [bubble, root]) sized.observe(el);

/** Two or three words stand right beside the mascot, as wide as they are. */
function nestle(): void {
  bubble.style.marginLeft = "";
  if (!brief) return;
  const tail = parseFloat(root.style.getPropertyValue("--tail")) || root.clientWidth / 2;
  bubble.style.marginLeft = `${Math.round(Math.max(0, Math.min(root.clientWidth - bubble.offsetWidth, tail - bubble.offsetWidth / 2)))}px`;
  root.style.setProperty("--tip", `${Math.round(tail - parseFloat(bubble.style.marginLeft))}px`);
}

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
bubble.addEventListener("pointerenter", () => { touched = true; });

function place(p: Place): void {
  root.dataset.side = p.side;
  root.classList.toggle("square", !!p.square);
  root.style.setProperty("--tail", `${p.tail - MARGIN}px`);
  root.style.setProperty("--most", `${p.most - 2 * MARGIN}px`);
  nestle();
  fill();
}

// ── What is said ─────────────────────────────────────────────────────────────

const { atEnd, toEnd, toTop, grown } = endInSight(log);
/** What is drawn into it: if the end was in sight, it stays so. */
function drawn(what: () => void): void {
  const stays = atEnd();
  what();
  if (stays) toEnd();
}
log.addEventListener("scroll", () => log.classList.toggle("more", log.scrollTop > 4));

function turn(asked: string): HTMLElement {
  stepped();
  const el = h("div", { class: "turn" }, asked ? h("div", { class: "asked", text: asked }) : null);
  log.append(el);
  while (log.childElementCount > 30) log.firstElementChild!.remove();
  log.hidden = false;
  arrange();
  toEnd();
  return el;
}

const dots = () => h("span", { class: "dots", role: "img", "aria-label": k("k.ask.thinks") }, h("i"), h("i"), h("i"));

// ── Step by step ─────────────────────────────────────────────────────────────

/** The steps that are gone through. They stand alone in the bubble meanwhile: it mustn't be in the way of what they are about. */
let steps: StepsView | null = null;
/** There is a ring on the screen; and when the last one went. */
let points = false;
let pointed = -Infinity;
/** The screen is looked at anew for a question that was asked already, after these steps. `seen`: as it was then, and which part of it. */
let onward: { asked: string; errand: Errand | null; done: string[]; seen: Look; part: Part | undefined } | null = null;

/** Something else is talked about. */
function stepped(): void {
  if (!steps) return;
  steps.rest();
  steps = null;
  root.classList.remove("steps");
  void Bridge.pointAway();
}

/** Escape takes the ring first, and the bubble only after that. Rust may have heard of the key a moment before. */
function takesRing(): boolean {
  if (!points && performance.now() - pointed > 250) return false;
  [points, pointed] = [false, -Infinity];
  void Bridge.pointAway();
  return true;
}

// ── Asking ───────────────────────────────────────────────────────────────────

/**
 * `errand`: one of those that are offered for what was given. `who`: asked of this one, this once. `about`: what lay there
 * when the question was put (`gift.about`); what the user lays there later isn't meant by it, and goes nowhere with it.
 * `mused`: said to the mascot itself, which answers out of its own mind (muse.ts).
 */
interface Put { el?: HTMLElement; errand?: Errand | null; who?: Whom; about?: object | null; mused?: boolean }

/** What of the agenda goes along with a question about it: of the day it names, or of those to come. */
function dayAlong(asked: string): Along {
  const wish = understand(asked, new Date(), getLang()).find((w) => w.do === "day");
  if (!wish) return {};
  const date = wish.do === "day" ? wish.date : null;
  return { day: dayForMind(new Date(), date), calendars: calendarsForMind(new Date(), date) };
}

/** "3 notes · 2 events": what of the user's own leaves with the question, beside it. */
function alongText({ day, calendars }: Along): string {
  const lines = (text?: string) => (text ? text.split("\n").length : 0);
  const [notes, events] = [lines(day), lines(calendars)];
  return [notes ? k("k.ask.notes", { n: notes }) : "", events ? k("k.ask.events", { n: events }) : ""].filter(Boolean).join(" · ");
}

function ask(asked: string, { el, errand = null, who, about = gift.about, mused = false }: Put = {}): void {
  if (about && about !== gift.about) return anew(asked, errand, el);
  if (!el) {
    el = turn(asked);
    if (about) el.firstElementChild?.append(h("span", { class: "about", text: gift.name }));
  }
  if (about || !gift.about) gift.fold();
  waitNoMore();
  if (mind && !mind.agreed && !who) {
    // It waits: somebody may be chosen here, or on the page in Settings while the bubble is closed.
    // It says itself that somebody has to be asked for that.
    const title = errand || about ? "" : lineOf("needs");
    if (title) gestures("think", title);
    const words = chooser({ title, mind, settled: () => void settled(), others: toOthers, drawn: grown, chosen: () => { words.remove(); ask(asked, { el, errand, about }); } });
    el.append(words);
    return toEnd();
  }
  halt();
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  // The user's notes, and what their calendars have, go along only with a question about them, and what he gave
  // for as long as it lies there.
  const enclosed = about && gift.enclosed(errand);
  const along: Along = enclosed?.along ?? (mused ? {} : dayAlong(asked));
  const stays = (who ?? mind)?.stays ?? "";
  const by = makerOf((who ?? mind)?.who);
  const before = heardBy(stays, turns, by, tellsOn);
  const goesAlong = stays === "here" ? "" : alongText(along);
  if (goesAlong && !el.querySelector(".about")) el.firstElementChild?.append(h("span", { class: "about", text: goesAlong }));
  // What others were asked before stays with them, until the user says otherwise.
  const kept = heardBy(stays, turns).length - before.length;
  // A day of theirs in what they typed is kept here, whoever answers.
  const day = about || errand || who ? null : dayIn(asked);
  asking = { id, turn: el, asked, goes: "", errand, who, stays, by, kept, among: turns, about, enclosed, own: !!enclosed || !!along.day || !!along.calendars, strange: isStrange(before, along), small: mused || (!enclosed && persona(asked, smallTalk()).small), came: "", itself: mused && mind ? { ...ofItself(asked, mind, !day?.ahead), rests: listens() } : null };
  el.append(h("div", { class: "answers" }, dots()));
  if (day) keeps(day, el);
  toEnd();
  buttons();
  if (IS_TAURI) void sends(id, before, along);
  else void preview(id, asked, errand);
}

/** It goes out once what stays here has been taken out of it. Where nobody could look for that, it doesn't. */
async function sends(id: string, before: Turn[], along: Along): Promise<void> {
  const mine = asking!;
  const { asked, enclosed, who } = mine;
  try {
    const [goes, day, calendars] = await Promise.all([vault.hold(asked), along.day && vault.hold(along.day), along.calendars && vault.hold(along.calendars)]);
    if (asking !== mine) return;
    mine.goes = goes;
    // What stands round a password is nobody's business either: it isn't looked up on the web.
    mine.own ||= goes !== asked;
    const text = enclosed?.text ?? question(goes, before, new Date(), getLang(), { ...along, day, calendars }, [], { ...persona(asked, false), small: mine.small, mind: mine.itself?.is });
    void Bridge.mindAsk(id, text, { web: !mine.itself && mayLookUp(before, along) && goes === asked, ...enclosed?.how, who: who?.who, ...(mine.itself ? { small: true } : {}) });
  } catch {
    heard({ id, text: "", state: "failed", help: "", sources: [] });
  }
}

/** What it was about lies there no longer. Whether the same is asked about something else is for the user to say. */
function anew(asked: string, errand: Errand | null, el?: HTMLElement): void {
  if (!errand) box.value = asked;
  else if (gift.about) gift.unfold();
  else el?.append(say(k("k.given.gone"), "answer dim"));
  typed();
  box.focus();
}

/** Whatever is being answered isn't wanted any more: as much of it as is there stays. */
function halt(): void {
  if (!asking) return;
  if (asking.goes) void Bridge.mindStop(asking.id);
  heard({ id: asking.id, text: "", state: "stopped", help: "", sources: [] });
}

/** Who answers, and with what, is seen to there; the talk is still here when the bubble opens again. */
const toSettings = () => aside(() => void Bridge.openSettingsWindow("yapayzeka"));
const toOthers = () => aside(() => void Bridge.openSettingsWindow("yapayzeka/mind-others"));

/** Who answers is seen here, and changed. */
let picker: HTMLElement | null = null;
function pickWho(): void {
  picker?.remove();
  picker = turn("");
  picker.append(chooser({ mind, settled: () => void settled(), others: toOthers, drawn: grown }));
  toEnd();
}

/** What the mascot answers out of its own mind goes with its words: what it is just then, and who hears it. `keeps`: it may remember something of it. */
const ofItself = (asked: string, who: Answerer, keeps: boolean) => ({ is: minded(asked, who, keeps), who, how: null });

/** An answer out of its own mind: its body says it along, and what it offers to press is nothing. Without one the lines it has take over. */
function heardItself(news: MindNews): void {
  const { turn: el, asked, goes: sent, stays: at, by, among, own, came, itself } = asking!;
  const its = itself!;
  const stays = atEnd();
  const answers = el.querySelector(".answers") as HTMLElement;
  const coming = news.state === "thinks" || news.state === "searches";
  const spoken = spokenOf(vault.restore(news.text || (news.state === "stopped" ? came : "")), coming);
  if (coming) {
    asking!.came = news.text;
    if (!spoken.text) return;
    if (!its.how) {
      its.rests();
      gestures((its.how = spoken.how) ?? "tell", spoken.text.padEnd(60));
    }
    answers.replaceChildren(say(spoken.text));
  } else {
    asking = null;
    its.rests();
    if (news.state === "done" && spoken.text) {
      if (!its.how) gestures(spoken.how ?? "tell", spoken.text);
      answers.replaceChildren(say(spoken.text));
      among.push({ asked: sent, answer: spoken.text, own, strange: false, stays: at, by, small: true });
      its.how = null;
      // What was held back of the line is nobody's to remember.
      if (sent === asked) void itSaid(spoken, asked, its.who, its.is.kept).then((kept) => { if (kept) drawn(() => answers.append(kept)); });
    } else if (news.state === "stopped") {
      stops();
      answers.replaceChildren(...(spoken.text ? [say(spoken.text)] : []), say(k("k.ask.stopped"), "answer dim"));
    } else {
      answers.remove();
      void chats(asked, el);
    }
    buttons();
    if (!open) forgetLater();
  }
  if (stays) toEnd();
}

function heard(news: MindNews): void {
  if (!asking || news.id !== asking.id) return;
  if (asking.itself) return heardItself(news);
  const { turn: el, asked, goes: sent, errand, who, stays: at, by, kept: untold, among, about, enclosed, own, strange, small, came } = asking;
  // What stayed on this computer is back in the answer, and only there: what is told on later goes without it.
  const heardText = vault.restore(news.text) + (enclosed?.rest ?? "");
  const words = (text: string) => (enclosed?.writes ? say(text) : planView(text));
  const stays = atEnd();
  const answers = el.querySelector(".answers") as HTMLElement;
  const coming = news.state === "thinks" || news.state === "searches";
  if (news.state === "searches") {
    asking.came = "";
    answers.replaceChildren(say(k("k.ask.searches"), "note"), dots());
  } else if (coming) {
    asking.came = heardText;
    answers.replaceChildren(words(readAnswer(heardText, true, strange).text || "…"), dots());
  } else {
    asking = null;
    // Half a recipe is better than none, though it offers nothing to press.
    const half = readAnswer(came, true, strange).text;
    const kept = half ? [words(half)] : [];
    if (news.state === "done") {
      const { text } = readAnswer(heardText, false, strange);
      const acts = withKept(readAnswer(news.text, false, strange).acts, (text) => vault.restore(text));
      const its: Turn = { asked: sent, answer: news.text, own, strange, stays: at, by, small };
      among.push(its);
      if (enclosed?.writes) gift.finished(text);
      const pages = strange ? null : sourcesRow(news.sources);
      const read = enclosed?.point ? readSteps(heardText) : null;
      if (read) {
        steps = stepsView(read, {
          point: async (spot) => {
            const came = await enclosed!.point!(spot);
            if (!came) points = true;
            return came;
          },
          again: (done) => {
            const seen = enclosed!.screen!;
            const now = (onward = { asked, errand, done: [...(enclosed!.along.screen?.done ?? []), ...done], seen, part: enclosed!.part });
            // It is being looked at for something else: what comes of that isn't for this question.
            void Bridge.lookNow(seen.display).then((looks) => { if (looks === false && onward === now) onward = null; });
          },
          draw: drawn,
        });
        root.classList.add("steps");
        answers.replaceChildren(steps.el, h("div", { class: "acts" }, ...acts.map(actButton)));
      } else {
        const name = (who?.who === mind?.who || !who ? mind : null)?.name ?? "";
        const tellsAll = untold && name && !enclosed ? button(k("k.ask.before", { name }), () => {
          tellsOn = new Set([...tellsOn, by]);
          // Asked anew it comes last, whatever was said since.
          const old = among.indexOf(its);
          if (old >= 0) among.splice(old, 1);
          answers.remove();
          ask(asked, { el, errand, who, about });
        }) : null;
        answers.replaceChildren(...[text ? words(text) : null, pages].filter((el) => el !== null), h("div", { class: "acts" }, ...acts.map(actButton), acts.some((a) => a.do === "copy") || !text ? null : copies(text), tellsAll));
      }
    } else if (news.state === "stopped") {
      answers.replaceChildren(...kept, say(k("k.ask.stopped"), "answer dim"));
    } else {
      const again = (whom = who) => {
        if (about && about !== gift.about) return anew(asked, errand);
        answers.remove();
        void settled().then(() => ask(asked, { el, errand, who: whom, about }));
      };
      // A key, an address or a model is seen to first of all.
      const settings = button(k("k.settings"), toSettings, news.help === "key");
      // It can't for a while: somebody else who is there takes this one question.
      if (news.help === "usage" || news.help === "other") {
        void instead([who?.who, mind?.who], (one) => !enclosed?.how.given || canRead(one, "pdf")).then((other) => {
          if (other) settings.replaceWith(button(k("k.who.instead", { name: other.name }), () => again(other)));
          grown();
        });
      }
      answers.replaceChildren(...kept, say(news.text || k("k.failed"), "answer failed"), h("div", { class: "acts" },
        news.help === "key" ? settings : null,
        news.help === "signin" ? withLogo(button(k("k.gpt.continue"), () => void signIn(answers, again), true)) : null,
        news.help === "usage" ? button(k("k.gpt.usage"), () => void Bridge.chatgptUsage(), true) : null,
        news.help === "signin" ? null : button(k("k.again"), () => again()),
        news.help === "key" ? null : settings));
    }
    buttons();
    // Nobody has seen it yet: it has its time from now on.
    if (!open) forgetLater();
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

/** Somebody else is to do what the line says: an agent, whom the mascot is sent off for. */
const sendOffs = new SendOffs(() => { if (box.value) typed(); });

/** The row for that. Where the line can mean nothing else it is what Enter does. */
const offRow = (off: Off): Row => ({ icon: ICONS.agent, text: off.task, by: off.sure ? "" : off.when, under: off.under, press: () => void sendsOff(off) });

async function sendsOff(off: Off): Promise<void> {
  const asked = box.value.trim();
  const starts = off.start();
  box.value = "";
  typed();
  const el = turn(asked);
  const wait = dots();
  const late = window.setTimeout(() => { el.append(wait); toEnd(); }, 250);
  const went = await starts.catch((err: unknown) => { box.value = asked; typed(); return trouble(err); });
  window.clearTimeout(late);
  wait.remove();
  el.append(typeof went === "string" ? say(went) : went);
  toEnd();
}

/** What was found in past sessions stands in the talk, and a place of it can be laid on the line. */
pastHost({
  ask: () => (mind ? (name, text) => { gift.excerpt(name, text); box.focus(); } : null),
  drawn(el, what) {
    const looks = !!el.querySelector(".found-looks");
    what();
    const its = el.closest<HTMLElement>(".turn");
    if (looks && its && its === log.lastElementChild) toTop(its);
  },
  settings: () => aside(() => void Bridge.openSettingsWindow("gecmis/pastSessions")),
});

/** The picture that lies there is for an agent that runs. */
const sendTos = new SendTos(() => { if (gift.isPicture) typed(); });
/** The one that lies there, to be told from the next. */
let pictured: object | null = null;

/** There is another picture, or none any more. */
function newPicture(): void {
  const now = gift.isPicture ? gift.about : null;
  if (now === pictured) return;
  pictured = now;
  sendTos.forget();
  // The bubble may have stood open for hours: who is there is asked anew.
  if (now) void Bridge.chatFactsWanted();
}

/** One way for it, where there is somebody to have it. `line`: what was typed beside it. */
function toAgent(line: string): Row[] {
  const row = gift.isPicture ? sendTos.row((to) => void sendsTo(to, line)) : null;
  return row ? [row] : [];
}

/** It goes on at the island, where its user sees what becomes of it. */
async function sendsTo({ id }: SendSession, line: string): Promise<void> {
  const seen = await gift.picture();
  if (!seen) return;
  if (!(await Bridge.sessionGiven(id, seen.name, seen.base64, line))) {
    turn(line).append(trouble(k("k.failed")));
    return toEnd();
  }
  if (box.value.trim() === line.trim()) box.value = "";
  gift.away();
  close();
}

/** What is typed, understood anew at every key; with nothing typed, what "+" has or what was given is good for. */
function typed(): void {
  const text = box.value;
  if (!text) sendOffs.forget();
  box.style.height = "";
  if (text) box.style.height = `${Math.min(120, Math.max(36, box.scrollHeight))}px`;
  const given = plus.open || text ? [] : gift.rows();
  rows = plus.open ? plus.rows() : text ? (meaning ? programsIn(text, meaning) : wishesIn(text)) : given.length > 1 ? [...given, ...toAgent("")] : given;
  at = 0;
  drawOffers();
  buttons();
}

/** What "open …" would start, by what was typed: the program's own name; null where there is none, "" while it is looked for. */
const programs = new Map<string, string | null>();
let looking: Promise<void> | null = null;

async function lookFor(name: string): Promise<void> {
  programs.set(name, "");
  programs.set(name, await programOf(name));
  if (box.value) typed();
}

function programFor(name: string): string | null {
  const app = programs.get(name);
  if (app === undefined) looking = lookFor(name);
  return app ?? null;
}

/** What the line may ask for. Where no program has such a name, the user may say which one they mean. */
function wishesIn(text: string): Row[] {
  // With something given, "what is this" means that, and not the screen.
  const may = (w: Wish) => (w.do !== "ask" || mind) && (w.do !== "look" || !gift.there);
  let unknown = "";
  let wishes = understand(text, new Date(), getLang()).filter(may).flatMap((wish): Wish[] => {
    if (wish.do === "until") {
      // "Tell me when the meeting is over": there is nobody of that name who could be.
      const what = meantBy(wish.what, () => { if (box.value) typed(); });
      return what ? [{ do: "until", what }] : [];
    }
    if (wish.do !== "open") return [wish];
    const app = programFor(wish.name);
    if (app) return [{ do: "open", name: app }];
    if (programs.get(wish.name) === null) unknown = wish.name;
    return [];
  });
  // Switched off, it is a way to switch it on, behind all that can be done, unless the line speaks of sessions.
  const later = (w: Wish) => Number(w.do === "past" && !w.sure && !State.settings.pastSessions);
  wishes = [...wishes].sort((a, b) => later(a) - later(b));
  // Several lines are a text for somebody to read, not a wish of three words.
  if (text.includes("\n")) wishes = [...wishes].sort((a, b) => Number(b.do === "ask") - Number(a.do === "ask"));
  const all: Row[] = wishes.slice(0, unknown ? OFFERS - 1 : OFFERS).map((wish) => ({
    ...offerOf(wish),
    by: wish.do === "ask" && mind?.agreed ? mind.name : "",
    // A time that there is none of is typed anew where it stands: the line stays as it is.
    press: () => (wish.do === "when" ? marks(wish.said) : go(wish)),
  }));
  // A picture may be for somebody who is at work: the second way, never the one that Enter means.
  const [given] = toAgent(text);
  if (given) {
    all.splice(1, 0, given);
    all.length = Math.min(all.length, OFFERS);
  }
  const off = gift.there || unknown ? null : sendOffs.of(text);
  // Who has somebody to ask may still mean them.
  if (off?.sure) return [offRow(off), ...all.filter((_, i) => wishes[i]?.do === "ask").slice(0, 1)];
  if (off) {
    all.splice(1, 0, offRow(off));
    all.length = Math.min(all.length, OFFERS);
  }
  // What is said to the mascot itself it answers, whoever else is there; where one word of the line only may mean
  // that, or where it is no question and nobody is there to ask, it is one way to take it.
  const [likely] = wishes;
  const loose = !likely || likely.do === "ask" || (likely.do === "note" && !likely.when?.time);
  const taken = meaning || gift.there || text.includes("\n") ? null : takes(text, !!mind?.agreed);
  // With a mind of its own nobody needs to be asked in its place.
  const mine = taken === "maybe" && hasMind() && isItsOwn(text, false, names()) ? "mine" : taken;
  const heard = !mine && !gift.there && loose && (!mind?.agreed || hasMind()) && !unknown && isToldToIt(text);
  if (mine === "mine" || heard || (mine && loose)) {
    const row: Row = { icon: ICONS.chat, text: k("k.chat.say"), by: calledBy(State.settings.mascotName), press: () => { box.value = ""; typed(); talksTo(text); } };
    all.splice(mine === "maybe" ? Math.min(1, all.length) : 0, 0, row);
    all.length = Math.min(all.length, OFFERS);
    if (mine === "mine") return all;
  }
  // "Cancel the 3 o'clock meeting": what the line takes off comes first where it can mean nothing else, or was found by
  // its time; found by its words alone, it is the second way. Not beside a sum, a deed or anything else that is certain.
  const [first] = wishes;
  const drop = !first || first.do === "ask" || first.do === "note" || first.do === "timer" || first.do === "search" ? dropOf(text, new Date()) : null;
  if (drop) {
    all.splice(drop.first ? 0 : Math.min(1, all.length), 0, { icon: drop.icon, text: drop.text, press: () => takeOff(drop) });
    all.length = Math.min(all.length, OFFERS);
  }
  if (!unknown) return all;
  const asks: Row = { icon: ICONS.go, text: k("k.do.mean", { name: unknown }), press: () => { box.value = ""; means(unknown); } };
  // Everybody has a program for the mail; "open the jar" is rather a question.
  return thingOf(unknown, getLang()) ? [asks, ...all] : [...all, asks];
}

/** Something told, that nobody could answer who isn't there: no question, and nothing to be done. */
const isToldToIt = (text: string): boolean => text.trim().split(/\s+/).length <= 14 && !isForTheHead(text, getLang());

/** What was said last was no question, but between the two of them. */
const smallTalk = (): boolean => !!turns.length && turns[turns.length - 1].small === true;

/** What is said to the mascot itself. */
/** It has a mind of its own, and somebody to think with; and whoever writes isn't having a bad time. */
const hasMind = (): boolean => State.settings.muse && State.settings.buddy && !!mind?.agreed && !isLow();
/** Said to the mascot itself: it answers out of its own mind, or with the lines it has. */
function talksTo(asked: string): void {
  if (hasMind() && isItsOwn(asked, smallTalk() && !!turns[turns.length - 1].by, names())) return ask(asked, { about: null, mused: true });
  void chats(asked);
}

/** A day of theirs is kept, and the chip for it stands under what was answered, or under `words`. It goes with the note that came of the same line. */
function keeps(day: Mention, el: HTMLElement, words?: HTMLElement | null, note?: HTMLElement): void {
  void keepDay(day).then((chip) => {
    if (!chip) return;
    drawn(() => (words ? words.after(chip) : el.append(chip)));
    note?.querySelector("[data-back]")?.addEventListener("click", () => chip.querySelector("button")?.click());
  });
}

async function chats(asked: string, el = turn(asked)): Promise<void> {
  el.classList.add("small");
  const wait = h("div", { class: "answers" }, dots());
  el.append(wait);
  toEnd();
  // The bubble may have stood open for hours: who is still at work is asked anew, and answered while it thinks.
  if (isBedtime(new Date())) wonder();
  await Promise.all([pause(), learn()]);
  const day = dayIn(asked);
  const said = saysTo(asked, !!mind?.agreed, {
    say: (line) => talksTo(line),
    offer: (what, line) => {
      switch (what.do) {
        case "trick": return button(k("k.chat.trick"), () => void Bridge.buddyDo("trick"));
        case "show": return button(k("k.show"), () => aside(() => void Bridge.buddyOpenIsland()), true);
        case "timer": return button(k("k.do.timer", { time: spanName(what.minutes * 60_000) }), () => void does({ do: "timer", ms: what.minutes * 60_000, text: "" }, ""));
        case "try": {
          const text = k(`k.try.${what.which}`);
          return button(text, () => { box.value = text; typed(); box.focus(); });
        }
        case "note": return button(k("k.chat.note"), () => void does(noteOf(line), ""));
        case "search": return button(k("k.do.search"), () => void does({ do: "search", text: line }, ""));
        case "who": return button(k("k.chat.who"), pickWho);
        case "knows": return button(k("k.chat.knows"), () => aside(() => void Bridge.openSettingsWindow("maskot/meName")));
        case "chatty": {
          const more = button(k("k.chat.chatty"), () => { void Bridge.chatLevel("chatty"); more.replaceWith(say(k("k.chat.chatty.on"), "answer dim")); });
          return more;
        }
        case "helpline": return button(k("k.chat.helpline"), () => void Bridge.openSearch(k("k.chat.helpline.search")), true);
      }
    },
  }, day);
  wait.remove();
  // Its words couldn't be read: whoever there is is asked, as ever.
  if (!said) return ask(asked, { el });
  const { reply } = said;
  el.append(said.el);
  // It may be there from before somebody else was asked in vain.
  const chip = el.querySelector(".kept");
  if (chip) el.append(chip);
  else if (day) keeps(day, el);
  if (reply.does === "trick") void Bridge.buddyDo("trick");
  if (reply.does === "day") el.append(dayView(null));
  if (reply.does === "night") void nightList().then((list) => { if (list) drawn(() => said.el.after(list)); });
  if (reply.does === "less") void Bridge.chatLevel(lessThan(State.settings.talkLevel));
  if (reply.does === "chatty") void Bridge.chatLevel("chatty");
  if (reply.crisis && mind?.agreed) {
    const { name } = mind;
    said.el.querySelector(".acts")?.append(button(k("k.chat.with", { name }), () => ask(asked)));
  }
  // It stays here: whoever is asked something later hears nothing of it.
  turns.push({ asked, answer: reply.parts.join(" "), own: reply.own, strange: false, stays: "here", by: "", small: true });
  toEnd();
}

/** The line as a note: on its day, where it names one. */
const noteOf = (line: string): Wish => understand(line, new Date(), getLang()).find((wish) => wish.do === "note") ?? { do: "note", text: line, when: null };

/** One step quieter, and never all the way: who wants that says "silent" in Settings. */
const lessThan = (level: Settings["talkLevel"]): Settings["talkLevel"] => (level === "chatty" ? "normal" : level === "silent" ? "silent" : "little");

/** The program that `word` stands for from now on. */
function programsIn(text: string, word: string): Row[] {
  const app = programFor(text.trim());
  if (!app) return [];
  const press = async () => {
    box.value = "";
    means(null);
    await tellMe("word", app, wordOf(word));
    await does({ do: "open", name: app }, k("k.mean.is", { name: word, app }));
  };
  return [{ icon: ICONS.go, text: k("k.mean.is", { name: word, app }), press: () => void press() }];
}

/** The line takes a program's name now, or whatever it always takes. */
function means(word: string | null): void {
  meaning = word;
  hint();
  typed();
}

function drawOffers(): void {
  offers.hidden = !rows.length;
  arrange();
  offers.replaceChildren(...rows.flatMap(({ icon: path, text, by, under, press }, i) => {
    const el = h("button", { type: "button", id: `offer-${i}`, class: i === at ? "offer on" : "offer", role: "option", "aria-selected": String(i === at), tabindex: -1 },
      h("span", { class: "art" }, icon(path, 17)), h("span", { class: "what", text }),
      by ? h("span", { class: "by", text: by }) : null,
      h("span", { class: "enter" }, icon(ICONS.enter, 15)));
    el.addEventListener("pointermove", () => { if (at !== i) { at = i; drawOffers(); } });
    el.addEventListener("click", press);
    return under && i === at ? [el, under] : [el];
  }));
  if (rows.length) box.setAttribute("aria-activedescendant", `offer-${at}`);
  else box.removeAttribute("aria-activedescendant");
}

function buttons(): void {
  const stops = !!asking && !box.value.trim();
  root.classList.toggle("thinks", !!asking);
  send.replaceChildren(icon(stops ? ICONS.stop : ICONS.send, 18));
  send.title = k(stops ? "k.stop" : "k.send");
  send.setAttribute("aria-label", send.title);
  send.disabled = !stops && (!rows.length || plus.open);
}

/** Enter: the row that is marked. Whether there is such a program is known a moment after the last key. */
async function enter(): Promise<void> {
  await looking;
  rows[at]?.press();
}

function go(wish: Wish): void {
  const text = box.value.trim();
  box.value = "";
  typed();
  void does(wish, text);
}

/** What the line takes off is shown, each with its button: nothing goes before that is pressed. */
function takeOff(drop: Drop, asked = box.value.trim()): void {
  box.value = "";
  typed();
  turn(asked).append(drop.view());
  toEnd();
}

/** These words of the line are marked: what is typed next takes their place, and the rest stays. */
function marks(said: string): void {
  const found = new RegExp(said.split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+")).exec(box.value);
  box.focus();
  if (found) box.setSelectionRange(found.index, found.index + found[0].length);
}

async function does(wish: Wish, asked: string): Promise<void> {
  if (wish.do === "look") return void Bridge.lookNow();
  if (wish.do === "when") {
    // Nothing is done with it: it is in the line again, with what is to be typed anew marked.
    if (!box.value) box.value = asked;
    typed();
    return marks(wish.said);
  }
  if (wish.do === "ask") {
    // What was given may still be on its way from the disk.
    const { about } = gift;
    await gift.ready;
    return ask(wish.text, { about });
  }
  if (wish.do === "own") return own(wish.what, asked, wish.ms);
  const el = turn(asked);
  const wait = dots();
  const late = window.setTimeout(() => { el.append(wait); toEnd(); }, 250);
  // "I have an interview tomorrow at 10" is a note, and something one says to somebody, too.
  const day = wish.do === "note" ? dayIn(asked) : null;
  const said = await fulfil(wish).catch(() => say(k("k.failed"), "answer failed"));
  window.clearTimeout(late);
  wait.remove();
  if (day) {
    const words = saysOfDay(day);
    if (words) el.append(words);
    keeps(day, el, words, said);
  }
  el.append(said, ...[notMeant(wish, asked, said, () => otherWays(asked, wish), () => anewLine(asked))].filter((it) => it !== null));
  toEnd();
}

/** The other ways to take a line that was taken wrongly. */
function otherWays(line: string, not: Wish): { wish: Wish["do"]; row: Row }[] {
  return understand(line, new Date(), getLang())
    .filter((wish) => wish.do !== not.do && wish.do !== "when" && (wish.do !== "ask" || mind))
    .slice(0, OFFERS)
    .map((wish) => ({ wish: wish.do, row: { ...offerOf(wish), press: () => void does(wish, line) } }));
}

/** The line stands in the box again. */
function anewLine(line: string): void {
  box.value = line;
  typed();
  box.focus();
  box.select();
}

/** What the mascot is told to do itself. Where it goes, or something else opens, the bubble goes as well. */
function own(what: Own, asked: string, ms = 0): void {
  const { says, leaves } = ownDeed(what, ms);
  if (leaves) return aside(leaves);
  const el = turn(asked);
  // "Be quiet": the mascot says so in its own words, and Nobi for how long.
  const quietly = what === "quiet" ? hush() : "";
  if (quietly) el.append(say(quietly));
  if (says) el.append(says, ...[notMeant({ do: "own", what, said: asked, ms }, asked, says, () => otherWays(asked, { do: "own", what, said: asked }), () => anewLine(asked))].filter((it) => it !== null));
}

/** The bubble goes, and then that happens. */
function aside(then: () => void): void {
  close();
  then();
}

box.addEventListener("input", () => { stops(); plus.close(); typed(); });
document.addEventListener("paste", (e) => { if (gift.paste(e)) e.preventDefault(); });
box.addEventListener("keydown", (e) => {
  if (e.isComposing) return;
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    if (rows.length || box.value.trim()) void enter();
    // Nothing typed, nothing offered: Enter is for the one button that stands out in what was said last.
    else log.lastElementChild?.querySelector<HTMLButtonElement>(".act.main")?.click();
  } else if ((e.key === "ArrowDown" || e.key === "ArrowUp" || (/^Arrow/.test(e.key) && !box.value)) && rows.length > 1 && !box.value.includes("\n")) {
    e.preventDefault();
    at = (at + (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : rows.length - 1)) % rows.length;
    drawOffers();
  }
});
send.addEventListener("click", () => {
  if (asking && !box.value.trim()) halt();
  else void enter();
});
shut.addEventListener("click", () => shutIt());
// A press of the mouse leaves the keyboard with the line, unless it marked something to copy.
bubble.addEventListener("click", () => {
  if (!brief) return;
  // They want to hear more of that.
  type();
  void Bridge.talkType();
});
bubble.addEventListener("click", (e) => { if (e.detail && !getSelection()?.toString()) box.focus(); });
document.addEventListener("keydown", (e) => {
  // Whatever was pressed last, what is typed goes into the line.
  if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey && !quiet) box.focus();
  if (e.key !== "Escape") return;
  e.preventDefault();
  if (live?.on()) return live.end();
  // What is being dictated goes unwritten, and what stands in the line stays.
  if (dictation?.on()) return dictation.cancel();
  if (takesRing()) return;
  if (plus.open) plus.close();
  else if (gift.back()) return;
  else if (box.value) box.value = "";
  else if (meaning) means(null);
  else return shutIt();
  typed();
});

// ── Coming and going ─────────────────────────────────────────────────────────

let openings = 0;
let example = "";
/** An example now and then: nobody reads a manual to a mascot. */
function another(): void {
  const tries = ["k.try.sum", "k.try.timer", "k.try.note", "k.try.day", "k.try.measure"] as const;
  example = openings++ % 2 ? k("k.try.line", { line: k(tries[(openings >> 1) % tries.length]) }) : k("k.line");
}
/** What stands in the empty line. */
function hint(): void {
  box.placeholder = meaning ? k("k.do.mean", { name: meaning }) : root.classList.contains("near") ? k("k.given.here") : gift.there ? k("k.given.line") : example;
}

const hands: Hands = {
  close: () => close(),
  ask: (wish) => { type(); void Bridge.talkType(); void does(wish, ""); },
  listens: () => { type(); void Bridge.talkType(); },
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
  onShut: (el, then, within) => shutting.set(el, { then, within }),
  onEnd: (then) => ends.push(then),
};

function show(how: string, text: string): void {
  window.clearTimeout(goes);
  const fresh = !open;
  open = true;
  programs.clear();
  forgetPrograms();
  forgetOne();
  if (fresh && isForgotten()) forget();
  if (fresh) wonder();
  if (fresh) minds();
  if (fresh) another();
  if (how === "file") {
    type();
    gift.file(JSON.parse(text) as GivenFile);
  } else if (how === "look") {
    // The voice has no eyes: what is to be looked at now is asked about here.
    live?.end();
    type();
    const news = JSON.parse(text) as Look;
    const on = news.trouble ? null : onward;
    onward = null;
    // It goes along at once, before anybody sees it: another display than the one that was seen does not.
    const goes = on && isSameDisplay(on.seen, news);
    gift.screen(news, goes ? on : null);
    if (goes) void gift.ready.then(() => { if (gift.there) ask(on.asked, { el: turn(k("k.screen.again")), errand: on.errand }); });
    else if (on) anew(on.asked, on.errand);
  } else if (how === "ask" || how === "today" || how === "talk") {
    type();
    if (text) box.value = text;
    typed();
    if (how === "today") void does({ do: "day", date: null }, capital(dayName(dayKey(new Date()))));
    if (how === "talk") live?.begin();
  } else if (how === "dictate") {
    // The shortcut: what is said goes into the line, and stays there until the user sends it.
    type();
    typed();
    if (!live?.on()) dictation?.press();
  } else if (how === "hears") {
    // A box of the island's is spoken into: only this page may have the microphone, and it says that it listens.
    if (!dictation) return fresh ? close() : undefined;
    if (fresh) {
      quiet = true;
      log.replaceChildren();
    }
    lent = turn("");
    lent.append(dictation.bar);
    dictation.hears((JSON.parse(text) as { id: number }).id);
    stays = Date.now() + 120_000;
  } else if (how === "thought") {
    // Whoever is at the bubble already needs no word beside it.
    if (!fresh && !brief) return;
    const { pool } = JSON.parse(text) as { pool: string };
    const said = lineOf(pool);
    if (!said) return close();
    quiet = brief = true;
    log.replaceChildren();
    turn("").append(say(said));
    if (!pool.startsWith("touch.")) gestures("tell", said);
    stays = Date.now() + BRIEF_MS + said.length * 45;
  } else if (how === "mused") {
    // Something of its own mind: it has no button, and whoever wants to hear more presses it.
    if (!fresh && !brief) return;
    const { text: words } = JSON.parse(text) as { text: string };
    const said = musing(words);
    if (!said) return close();
    quiet = brief = true;
    log.replaceChildren();
    turn("").append(say(said));
    gestures("tell", said);
    ends.push((read) => void Bridge.museHeard(read));
    stays = Date.now() + 2 * BRIEF_MS + said.length * 70;
  } else {
    // Said into an open talk it is one more line of it; else it stands alone.
    if (fresh) {
      quiet = true;
      log.replaceChildren();
    }
    const said = sayingOf(how, text, hands);
    if (!said) return close();
    turn("").append(said);
    greetsAloud(how, said);
    stays = Math.max(stays, Date.now() + (SAID_FOR_MS[how] ?? (asksFirst(how) ? ASKS_FOR_MS : NUDGE_FOR_MS)));
  }
  log.hidden = !log.childElementCount;
  root.classList.toggle("quiet", quiet);
  root.classList.toggle("brief", brief);
  hint();
  if (fresh && !quiet) {
    company(true);
    if (how === "ask" && !text) gestures("greeting", "");
  }
  if (!quiet) welcome(greets, (wish, asked) => void does(wish, asked), (due) => turn("").append(allDue(due, hands)));
  arrange();
  line.hidden = quiet;
  shut.title = k("k.close");
  shut.setAttribute("aria-label", k("k.close"));
  plus.name();
  root.classList.add("up");
  told = "";
  nestle();
  fit();
  window.clearTimeout(goes);
  if (quiet) goes = window.setTimeout(leave, stays - Date.now());
}

/** The morning's greeting is said in words as well, where the user has ticked that (Settings, Voice). Rust has found the moment: it is not quiet. */
function greetsAloud(how: string, said: HTMLElement): void {
  if (how !== "morning" && how !== "hello" && how !== "birthday") return;
  const line = said.querySelector(".big")?.textContent ?? "";
  Speech.apply(State.settings, getLang());
  Speech.say(line, 0.4, false, "morning");
}

/** The user has something to say to it, too. */
function type(): void {
  quiet = brief = false;
  root.classList.remove("quiet", "brief");
  nestle();
  line.hidden = false;
  arrange();
  window.setTimeout(() => box.focus(), 0);
}

/** Nobody is looking at it any more. */
function leave(): void {
  if (bubble.matches(":hover") || asking || dictation?.on()) goes = window.setTimeout(leave, brief ? 900 : 4_000);
  else {
    ranOut = true;
    close();
  }
}

/** By hand. What it said by itself has been seen then; the end of a talk says nothing about a note that stood in it. */
function shutIt(): void {
  for (const { then, within } of shutting.values()) if (quiet || within) then();
  close();
}

function close(): void {
  if (!open) return;
  void Bridge.talkClose();
  if (!IS_TAURI) closed();
}

function closed(): void {
  if (open && !quiet) company(false);
  if (!quiet) stops();
  open = brief = false;
  told = "";
  stays = 0;
  onward = null;
  meaning = null;
  shutting.clear();
  for (const then of ends) then(touched || !ranOut);
  ends = [];
  touched = ranOut = false;
  window.clearTimeout(goes);
  root.classList.remove("up");
  live?.end("closed");
  dictation?.drop();
  lent = null;
  plus.close();
  outOfSight();
  forgetLater();
}

const isForgotten = () => Date.now() - closedAt >= (waits() ? WAIT_MS : FORGET_MS);

/** What was said, what was given, and a question that still waited: whoever is chosen later isn't asked it. */
function forget(): void {
  waitNoMore();
  log.replaceChildren();
  turns = [];
  tellsOn = new Set();
  gift.away();
  vault.empty();
  forgetChat();
  forgetPast();
}

function forgetLater(): void {
  closedAt = Date.now();
  window.clearTimeout(forgets);
  const look = () => {
    // An answer that is still coming has its time once it is there (`heard`).
    if (open || asking) return;
    if (isForgotten()) forget();
    else forgets = window.setTimeout(look, 60_000);
  };
  forgets = window.setTimeout(look, FORGET_MS + 50);
}

/** Work goes on elsewhere: an empty bubble has nothing to wait for. On X11 a shortcut takes the keyboard for a moment, too. */
window.addEventListener("blur", () => window.setTimeout(() => {
  if (document.hasFocus()) return;
  if (open && !quiet && log.hidden && gift.el.hidden && !box.value.trim() && !live?.on()) close();
}, 80));

// ── Start ────────────────────────────────────────────────────────────────────

/** Who answers may have changed: in Settings, by a yes, by signing in or out. A question that waits for somebody is asked then. */
async function settled(): Promise<void> {
  mind = await Bridge.mindWho();
  await answererIs(mind);
}

/** Whose ChatGPT account it was last. */
let account = "";
/** Signed in or out. Somebody else's account hears nothing of what was said before. */
async function signed(now: ChatGptAccount | null): Promise<void> {
  if (now?.email && account && now.email !== account) turns = [];
  account = now?.email || account;
  await settled();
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
  Events.load();
  Timers.load();
  Untils.load();
  Me.load();
  for (const news of [State, Agenda, Events, Timers, Untils]) news.subscribe(refresh);
  hearPlayers(refresh);
  await onEvent<Settings>("settings-changed", (s) => {
    settle(s);
    void setLang(resolveLang(s.language)).then(learn);
  });
  await onEvent<Place>("talk-place", place);
  await onEvent<{ how: string; text: string }>("talk-open", ({ how, text }) => show(how, text));
  await onEvent("talk-closed", closed);
  await onEvent<MindNews>("mind", heard);
  await onEvent<LiveNews>("live", (news) => live?.news(news));
  await onEvent<{ id: number; keep: boolean }>("dictate-stop", ({ id, keep }) => dictation?.stop(id, keep));
  await onEvent<Dictated>("dictated", (news) => dictation?.done(news));
  await onEvent("point-over", () => { [points, pointed] = [false, performance.now()]; });
  await hearAnswers();
  await hearFacts();
  await hearPast();
  await sendOffs.hear();
  await sendTos.hear();
  await hearMind();
  await learn();
  await onEvent<LiveSigning>("live-signing", signingNews);
  await onEvent<boolean>("file-near", (near) => { root.classList.toggle("near", near); hint(); });
  await onEvent<ChatGptAccount>("chatgpt-changed", (now) => void signed(now));
  account = (await Bridge.chatgptAccount())?.email ?? "";
  await Bridge.talkReady();
  if (!IS_TAURI) {
    if (import.meta.env.DEV) {
      if (asks.has("full") && !asks.has("weather")) asks.set("weather", "3");
      (await import("../demo-controls")).pretendControls(asks);
      (await import("../demo-machine")).pretendMachine(asks);
      (await import("../demo-media")).fakePlayers(Bridge, asks.get("media") ?? (asks.has("full") ? "1" : "none"));
      (await import("../demo-weather")).pretendWeather(asks);
      (await import("./who-demo")).pretendMinds(Bridge, asks);
      // `&past`: searching past sessions is switched on, with made-up ones.
      State.settings.pastSessions = asks.has("past");
      pretendPast((await import("../demo-past")).pretendSessions(getLang()));
      await settled();
    } else if (import.meta.env.VITE_WEB_DEMO === "1") {
      (await import("./site-demo")).onThePage(asks, box, send);
    }
    demo(asks);
  }
}

// ── In a plain browser ───────────────────────────────────────────────────────

/**
 * `?side=&tail=&text=<typed>&do=<said and done>&say=<timer|note>&about=<its JSON>`: how it looks, without the app.
 * `&full` a full day (weather, a timer, music: `&media=`, demo-media.ts), `&first=<1|some|all>` nobody was asked before (who-demo.ts), `&fails=<help>` no
 * answer, with `&half` in the middle of one, `&web` the answer comes from the web, `&live=<on|opens|muted|why it ended>` a talk out loud (live-demo.ts),
 * `&sends` agents and projects a line can send it off for (send-demo.ts), `&past` past sessions to search (demo-past.ts),
 * `&dictate=<on|writes|done|hears|key|…>` speaking instead of typing (dictate-demo.ts),
 * `&press=2` presses the second of the offers above the line, for the answer to what `&give=` or `&look=` brings, `&under=fox` that mascot below.
 */
function demo(asks: URLSearchParams): void {
  if (asks.has("full")) {
    State.settings.islandMedia = true;
    void Timers.set("çay", 4 * 60_000 - 21_000);
  }
  State.settings.tone = (asks.get("tone") as Settings["tone"]) ?? State.settings.tone;
  State.settings.mascotTheme = (asks.get("theme") as Settings["mascotTheme"]) ?? State.settings.mascotTheme;
  dress(State.settings);
  // &bg=none: a transparent page, for the website's frame, and no taller than that.
  const framed = asks.get("bg") === "none";
  document.body.style.background = framed ? "transparent" : "linear-gradient(135deg, #38507a, #7a5a86)";
  const sends = asks.get("sends");
  if (sends !== null) void import("./send-demo").then(({ pretendLaters, pretendSends, pretendSessions }) => {
    sendOffs.knows(pretendSends(sends), pretendLaters());
    sendTos.knows(pretendSessions(sends));
  });
  place({ side: (asks.get("side") as Place["side"]) ?? "above", tail: Number(asks.get("tail") ?? 196), most: framed ? window.innerHeight : Math.max(460, window.innerHeight) });
  show(asks.get("say") ?? "ask", asks.get("about") ?? asks.get("text") ?? "");
  // `&chat=<line>|<line>`: said to the mascot, one after the other; `&works=`, `&done=` (`!name` failed) what goes on.
  const lines = asks.get("chat")?.split("|") ?? [];
  if (["works", "done", "long", "waits"].some((name) => asks.has(name))) {
    const names = (of: string) => asks.get(of)?.split(",").filter(Boolean) ?? [];
    pretendFacts({ works: names("works"), done: names("done").map((name) => ({ name: name.replace("!", ""), failed: name.startsWith("!") })), longMs: Number(asks.get("long") ?? 0) * 60_000, waits: asks.get("waits") ? { name: asks.get("waits")!, ms: 300_000 } : null });
  }
  if (asks.has("muse")) {
    // `&muse=1`: out of its own mind (muse-demo.ts), one line after the other.
    State.settings.muse = State.settings.buddy = true;
    void import("./muse-demo").then(async ({ REMEMBERS }) => {
      pretendBook(REMEMBERS);
      Object.assign(Bridge, { museKeep: async () => true, museUnkeep: async () => {} });
      for (const said of lines) {
        talksTo(said);
        while (asking) await new Promise((done) => window.setTimeout(done, 100));
      }
    });
  } else void (async () => { for (const said of lines) await chats(said); })();
  const wish = asks.get("do");
  const drop = wish ? dropOf(wish, new Date()) : null;
  if (wish && drop?.first) takeOff(drop, wish);
  else if (wish) void does(understand(wish, new Date(), getLang())[0], wish);
  const talks = asks.get("live");
  if (talks) void import("./live-demo").then(({ pretend }) => { opens = pretend(talks, asks.get("wishes")); live?.begin(); });
  // `&dictate=<on|writes|done|hears|key|mic-denied|offline>`: speaking instead of typing, with nobody listening (dictate-demo.ts).
  const speaks = asks.get("dictate");
  if (speaks) {
    void import("./dictate-demo").then(({ pretendDictation }) => {
      hears = pretendDictation(speaks, (news) => dictation?.done(news));
      if (speaks === "hears") return show("hears", '{"id":1}');
      dictation?.press();
      if (speaks !== "on" && !speaks.startsWith("mic-") && speaks !== "key") window.setTimeout(() => dictation?.press(), 900);
    });
  }
  const [given, looks, below] = ["give", "look", "under"].map((name) => asks.get(name));
  const came = [
    given && import("./given-demo").then(({ give }) => give(gift, given)),
    looks && import("./look-demo").then(({ look }) => look(show, looks)),
  ];
  const press = Number(asks.get("press"));
  if (press) void Promise.all(came).then(() => document.getElementById(`offer-${press - 1}`)?.click());
  if (below) void import("./under-demo").then(({ under }) => under(below, root));
}

async function preview(id: string, asked: string, errand: Errand | null): Promise<void> {
  if (import.meta.env.VITE_WEB_DEMO === "1") return heard({ id, text: (await import("./site-demo")).nobody(), state: "done", help: "", sources: [] });
  const asks = new URLSearchParams(location.search);
  const failed = asks.get("fails");
  const fail = () => heard({ id, text: k("k.failed"), state: "failed", help: failed as MindNews["help"], sources: [] });
  if (failed && !asks.has("half")) return void window.setTimeout(fail, 400);
  const sources = asks.has("web") ? ["https://www.trthaber.com/a", "https://en.wikipedia.org/wiki/Owl", "https://www.mgm.gov.tr/"].map((url) => ({ title: "", url })) : [];
  if (asking?.itself) {
    asking.goes = asked;
    const words = (await import("./muse-demo")).answerTo(asked);
    for (const n of [4, 14, 40, 80, words.length]) window.setTimeout(() => heard({ id, text: words.slice(0, n), state: n >= words.length ? "done" : "thinks", help: "", sources: [] }), 500 + 6 * n);
    return;
  }
  const demo = () => (asking?.enclosed?.along.screen ? import("./look-demo") : import("./given-demo"));
  const said = errand ? (await demo()).answerTo(errand) : `**${capital(asked)}**\n\nThat depends on what you want:\n\n- something quick: \`npm run dev\`\n- something thorough: read the guide first\n\n::do {"note":"read the guide","date":"${dayKey(new Date())}","time":"21:00"}\n::do {"site":"https://example.com/guide"}`;
  let n = 0;
  const step = () => {
    if (failed && n > said.length / 2) return fail();
    n += 12;
    heard({ id, text: said.slice(0, n), state: n < said.length ? "thinks" : "done", help: "", sources });
    if (n < said.length) window.setTimeout(step, 40);
  };
  window.setTimeout(step, 500);
}

void main();
