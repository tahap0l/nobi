// What each wish does, and what the bubble shows for it. A turn is an element that is filled as
// things come in: it never throws, and says so when something didn't work.

import { Agenda, addDays, dayKey, parseDay } from "../core/agenda";
import { fresh, momentOf, rings } from "../core/agenda-rules";
import { earlyName, ruleName, whenName } from "../core/agenda-said";
import { Bridge, IS_TAURI, type AgendaItem } from "../core/bridge";
import { Events } from "../core/events";
import { Me } from "../core/me";
import { tellMe } from "../core/me-tell";
import type { Act } from "../core/mind";
import { isSong } from "../core/player";
import { ruleOf } from "../core/repeat";
import type { Also } from "../core/note-line";
import { State } from "../core/state";
import { Timers, countdown, type Timer } from "../core/timers";
import { fold, type Repeat } from "../core/when";
import { capital, dayName, momentName, spanName } from "../core/when-said";
import { videoIn } from "../core/video";
import { forPlayer, thingOf, type Own, type PlainWish, type Wish } from "../core/wish";
import { dateFormat, getLang, quoted } from "../i18n/core";
import { t } from "../i18n/island";
import { k, kName } from "../i18n/talk";
import { colorOf } from "../ui/cards/day-event";
import { h, icon } from "../ui/dom";
import { takesName } from "./chat";
import { one } from "./one";
import { untilName, waitsFor } from "./until";
import { control, offerControl } from "./controls";
import { ICONS } from "./icons";
import { computerView } from "./machine";
import { tradeText, tradeView } from "./money";
import { pastView } from "./past";
import { deed, songView, watchView } from "./song";
import { weatherView } from "./weather";

/** A row above the line. Enter takes the one that is marked. */
export interface Row {
  icon: string;
  text: string;
  /** Who does it, where that isn't Nobi. */
  by?: string;
  press(): void;
  /** What there is to choose about it, while it is the one that Enter means. */
  under?: HTMLElement;
}

/** One line for a wish, as it stands before Enter does it. */
export function offerOf(wish: Wish): { icon: string; text: string } {
  switch (wish.do) {
    case "sum": return { icon: ICONS.sum, text: tradeText(wish.worked) };
    case "timer": return { icon: ICONS.timer, text: wish.text ? k("k.do.timerFor", { time: spanName(wish.ms), text: wish.text }) : k("k.do.timer", { time: spanName(wish.ms) }) };
    case "note": {
      if (!wish.when) return { icon: ICONS.note, text: k("k.do.note", { text: wish.text }) };
      const { date, time, repeat, also } = wish.when;
      const when = whenName({ date, time, repeat: repeat && ruleOf(repeat, date), also });
      const text = capital(wish.text ? k("k.do.noteAt", { when, text: wish.text }) : k("k.do.noteEmpty", { when }));
      // "Tomorrow, 15:00: the meeting · 10 min before".
      return { icon: ICONS.note, text: wish.early ? `${text} · ${earlyName(wish.early)}` : text };
    }
    case "day": return { icon: ICONS.day, text: isToday(wish.date) ? k("k.do.day") : k("k.do.dayOn", { day: dayName(wish.date!) }) };
    case "weather": return { icon: ICONS.weather, text: isToday(wish.date) ? k("k.do.weather") : k("k.do.weatherOn", { day: dayName(wish.date!) }) };
    case "song": return { icon: ICONS.music, text: k("k.do.song") };
    case "computer": return { icon: ICONS[wish.what], text: k(`k.do.${wish.what}`) };
    case "level": return offerControl(wish);
    case "deed": return forPlayer(wish.deed) ? { icon: ICONS.music, text: t(`w.media.${wish.deed}`) } : offerControl({ do: "deed", deed: wish.deed, ms: wish.ms });
    case "own": return { icon: ICONS.go, text: wish.ms ? k("k.do.quietFor", { time: spanName(wish.ms) }) : wish.said };
    case "look": return { icon: ICONS.look, text: k("k.do.look") };
    case "watch": return { icon: ICONS.watch, text: k("k.do.watch") };
    case "site": return { icon: ICONS.site, text: videoIn(wish.url) ? k("k.do.browser") : k("k.do.site", { url: wish.url.replace(/^https?:\/\//, "") }) };
    case "open": return { icon: ICONS.go, text: k("k.do.open", { name: wish.name }) };
    case "me": return { icon: ICONS.me, text: wish.what === "name" ? kName("k.do.name", capital(wish.value)) : k("k.do.birthday", { day: dayOfYear(wish.value) }) };
    case "until": return { icon: ICONS.bell, text: k("k.do.until", { what: untilName(wish.what) }) };
    case "past": return { icon: ICONS.past, text: State.settings.pastSessions ? k("k.do.past", { words: wish.said }) : k("k.do.pastOff") };
    case "one": return { icon: ICONS.star, text: wish.said.is === "set" ? k("k.do.one", { text: [wish.said.time, wish.said.text].filter(Boolean).join(" ") }) : k(wish.said.is === "done" ? "k.do.one.done" : "k.do.one.ask") };
    case "called": return { icon: ICONS.chat, text: wish.name ? k("k.do.called", { name: capital(wish.name) }) : k("k.do.uncalled") };
    case "when": return wish.of === "time" ? { icon: ICONS.timer, text: k("k.do.noTime", { time: wish.said }) } : { icon: ICONS.day, text: k("k.do.noDay", { day: wish.said }) };
    case "ask": return { icon: ICONS.ask, text: k("k.do.ask") };
    case "search": return { icon: ICONS.search, text: k("k.do.search") };
  }
}

const isToday = (date: string | null) => !date || date === dayKey(new Date());

/** "29 May", from "05-29". */
export function dayOfYear(birthday: string): string {
  const [month, day] = birthday.split("-").map(Number);
  return dateFormat({ day: "numeric", month: "long" }, getLang()).format(new Date(2028, month - 1, day));
}

// ── Pieces ───────────────────────────────────────────────────────────────────

export const say = (text: string, cls = "answer") => h("div", { class: cls, text });

export function button(text: string, act: () => void | Promise<void>, main = false): HTMLButtonElement {
  const el = h("button", { type: "button", class: main ? "act main" : "act", text });
  el.addEventListener("click", () => void act());
  return el;
}

/** The button that takes a deed back, for whoever says that it wasn't meant (misread.ts). */
export function wayBack(el: HTMLButtonElement): HTMLButtonElement {
  el.dataset.back = "";
  return el;
}

export const acts = (...all: (Node | null)[]) => h("div", { class: "acts" }, ...all);

/** Something of what was said is kept. Its cross takes that back, and the chip goes with it. */
export function keptChip(text: string, forget: () => void): HTMLElement {
  const el = h("div", { class: "kept" }, h("span", { text }), h("button", { type: "button", title: k("k.muse.unkeep"), "aria-label": k("k.muse.unkeep"), onClick: () => { el.remove(); forget(); } }, icon(ICONS.close, 11)));
  return el;
}

export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** A button that copies and says so on itself. */
export function copyButton(text: string): HTMLButtonElement {
  const el = button(k("k.copy"), async () => {
    el.textContent = (await copy(text)) ? k("k.copied") : k("k.failed");
    window.setTimeout(() => (el.textContent = k("k.copy")), 1600);
  });
  return el;
}

/** What went wrong, in Rust's words where it has some for the user. */
export function trouble(err: unknown): HTMLElement {
  const code = (err instanceof Error ? err.message : String(err ?? "")).replace(/^Error:\s*/, "").trim();
  if (code === "timers_full") return say(k("k.timer.full"), "answer failed");
  if (code === "agenda_full") return say(t("w.agenda.full"), "answer failed");
  return say(code && !/^[a-z_]+$/.test(code) ? code : k("k.failed"), "answer failed");
}

// ── Timers ───────────────────────────────────────────────────────────────────

/** A timer that is counting, with its clock. Ends itself when the timer is gone. */
export function timerView(timer: Timer): HTMLElement {
  const clock = h("div", { class: "answer big", role: "timer" });
  const el = h("div", { class: "turn-body" });
  const tick = () => {
    if (!el.isConnected && clock.textContent) return;
    const runs = Timers.all().some((other) => other.id === timer.id);
    clock.textContent = runs ? countdown(timer.at - Date.now()) : k("k.timer.stopped");
    if (runs) window.setTimeout(tick, 1000 - ((Date.now() - timer.at) % 1000 + 1000) % 1000 + 15);
    else {
      clock.classList.remove("big");
      buttons.remove();
    }
  };
  const buttons = acts(wayBack(button(k("k.stop"), async () => { await Timers.stop(timer.id); clock.textContent = k("k.timer.stopped"); clock.classList.remove("big"); buttons.remove(); })));
  el.append(...(timer.text ? [say(capital(timer.text))] : []), clock, buttons);
  tick();
  return el;
}

async function setTimer(text: string, ms: number): Promise<HTMLElement> {
  try {
    const timer = await Timers.set(text, ms);
    return timer ? timerView(timer) : say(k("k.failed"), "answer failed");
  } catch (err) {
    return trouble(err);
  }
}

// ── Notes ────────────────────────────────────────────────────────────────────

/** `also`: further times, "at 9 and 21"; each is a note of its own. `early`: it reminds so many minutes before its time. */
export async function keepNote(text: string, date: string, time: string | null, repeat: Repeat | null = null, also: Also[] = [], early = 0): Promise<HTMLElement> {
  const items = [{ date, time }, ...also].map((at) => {
    const note: AgendaItem = { id: Agenda.newId(), text, ...at, done: false, ...(early && at.time ? { early } : {}) };
    return fresh(repeat ? { ...note, repeat: ruleOf(repeat, at.date) } : note, momentOf(new Date()));
  });
  const [item, ...more] = items;
  const drop = async () => { for (const { id } of items) await Agenda.remove(id); };
  try {
    for (const one of items) await Agenda.put(one);
  } catch (err) {
    // All of them or none.
    await drop().catch(() => {});
    return trouble(err);
  }
  // The moment it reminds at, where that is earlier than its time and still to come.
  const [day, minute] = (item.early && !item.later && rings(item) || "").split(" ");
  const said = item.seen ? k("k.note.gone")
    : time ? k("k.note.keptAt", { when: minute ? whenName({ date: day, time: minute, repeat: item.repeat }) : whenName({ ...item, also: more }) })
    : item.repeat ? k("k.note.keptOn", { day: ruleName(item.repeat) })
    : isToday(date) ? k("k.note.kept") : k("k.note.keptOn", { day: dayName(date) });
  const box = h("div", { class: "turn-body" });
  const undo = button(k("k.undo"), async () => {
    try {
      await drop();
      box.replaceChildren(say(k("k.undone"), "answer dim"));
    } catch (err) {
      box.append(trouble(err));
    }
  });
  // "yarın, 15:00 hatırlatırım" begins with the day.
  box.append(say(capital(said)), acts(wayBack(undo)));
  return box;
}

// ── The day ──────────────────────────────────────────────────────────────────

export function dayView(date: string | null): HTMLElement {
  const day = date ?? dayKey(new Date());
  const row = (time: string, text: string, cls = "row", mark: Node | null = null) =>
    ({ time, el: h("li", { class: cls }, time ? h("time", { text: time }) : mark ? null : h("i", { class: "dot" }), mark, h("span", { text })) });
  const notes = [...Agenda.on(day), ...Agenda.comingOn(day)].map((item) => row(item.time ?? "", item.text, item.done && !isSong(item.text) ? "row done" : "row"));
  // What another calendar has: a bar in its colour, as on the day card; in the dot's place where it lasts all day.
  const events = Events.on(day).map((event) =>
    row(event.allDay || !event.start.startsWith(day) ? "" : event.start.slice(11), Events.title(event), "row", h("i", { class: "event-bar", style: colorOf(event) })));
  const rows = [...events, ...notes].sort((a, b) => a.time.localeCompare(b.time));
  const name = capital(dayName(day));
  if (!rows.length) return say(k("k.day.nothing", { day: name }));
  return h("div", { class: "turn-body" }, say(name, "note"), h("ul", { class: "rows" }, ...rows.map(({ el }) => el)));
}

// ── Programs and pages ───────────────────────────────────────────────────────

async function openSite(url: string): Promise<HTMLElement> {
  const ok = IS_TAURI ? await Bridge.openSite(url) : true;
  return ok ? say(k("k.site.opened", { url: url.replace(/^https?:\/\//, "").replace(/\/$/, "") }), "answer dim") : say(k("k.site.failed"), "answer failed");
}

/** The word the mascot remembers a program by: "my mail" and "mails" are the "mail". */
export const wordOf = (name: string): string => thingOf(name, getLang()) ?? fold(name, getLang());

/** The program somebody means by `name`: the one they said it is, else one that is called so; null: there is none. */
export async function programOf(name: string): Promise<string | null> {
  const word = wordOf(name);
  const mine = Me.known().words[word];
  if (mine) return mine;
  const isThing = !!thingOf(name, getLang());
  if (!IS_TAURI) return isThing ? null : name;
  return (await Bridge.appThere(name)) ?? (isThing ? Bridge.appThere(word) : null);
}

async function openApp(name: string): Promise<HTMLElement> {
  const opened = await Bridge.openApp(name);
  if (opened) return say(k("k.open.opened", { name: opened }), "answer dim");
  return h("div", { class: "turn-body" }, say(k("k.open.unknown", { name })), acts(button(k("k.do.search"), () => void Bridge.openSearch(name))));
}

/** The mascot is called `name` from now on; "" is Nobi again. It says what it thinks of that. */
async function calls(name: string): Promise<HTMLElement> {
  const was = State.settings.mascotName;
  const set = async (to: string) => {
    State.settings.mascotName = to;
    await Bridge.chatCalled(to);
  };
  await set(name);
  const box = h("div", { class: "turn-body" });
  const undo = button(k("k.undo"), async () => {
    await set(was);
    box.replaceChildren(say(k("k.undone"), "answer dim"));
  });
  box.append(takesName(name) ?? say(k("k.undone"), "answer dim"), ...(name === was ? [] : [acts(wayBack(undo))]));
  return box;
}

// ── All of them ──────────────────────────────────────────────────────────────

/** Does it, and gives what the bubble shows. "ask", "look" and "own" are the page's own (main.ts). */
export async function fulfil(wish: Exclude<PlainWish, { do: "own" }>): Promise<HTMLElement> {
  switch (wish.do) {
    case "sum": return wish.worked.trade ? tradeView(wish.worked.trade) : h("div", { class: "turn-body" }, say(wish.worked.text, "answer big"), acts(copyButton(wish.worked.plain)));
    case "timer": return setTimer(wish.text, wish.ms);
    case "note": return keepNote(wish.text, wish.when?.date ?? dayKey(new Date()), wish.when?.time ?? null, wish.when?.repeat, wish.when?.also, wish.early);
    case "day": return dayView(wish.date);
    case "weather": return weatherView(wish.date);
    case "song": return songView();
    case "computer": return computerView(wish.what);
    case "level": return control(wish);
    case "deed": return forPlayer(wish.deed) ? deed(wish.deed) : control({ do: "deed", deed: wish.deed, ms: wish.ms });
    case "watch": return watchView(wish.video, wish.url);
    case "site": return openSite(wish.url);
    case "open": return openApp(wish.name);
    case "me": {
      const value = wish.what === "name" ? capital(wish.value) : wish.value;
      await tellMe(wish.what, value);
      return say(wish.what === "name" ? kName("k.me.name", value) : k("k.me.birthday", { day: dayOfYear(value) }));
    }
    case "called": return calls(capital(wish.name));
    case "until": return waitsFor(wish.what);
    case "past": return pastView(wish);
    case "one": return one(wish.said);
    case "search": {
      await Bridge.openSearch(wish.text);
      return say(k("k.site.opened", { url: quoted(wish.text) }), "answer dim");
    }
  }
}

/**
 * What the mascot is told to do itself. `says`: what there is to say about it. `leaves`: it goes somewhere, or
 * something else opens. That is done once the bubble is out of the way. `ms`: quiet for so long.
 */
export function ownDeed(what: Own, ms = 0): { says?: HTMLElement; leaves?: () => void } {
  switch (what) {
    case "come":
      void Bridge.buddyDo("come");
      return { says: say(k("k.own.here"), "answer dim") };
    case "dance":
    case "trick":
      void Bridge.buddyDo(what);
      return {};
    case "quiet":
      // For an hour, where nobody says how long: nobody wonders tomorrow why it is so still.
      void Bridge.setDnd(true, String(ms ? Math.max(1, Math.round(ms / 60_000)) : 60));
      return { says: say(ms ? k("k.own.quietFor", { time: spanName(ms) }) : k("k.own.quiet"), "answer dim") };
    case "sound":
      void Bridge.setDnd(false);
      return { says: say(t("fl.dndOff"), "answer dim") };
    case "hide": return { leaves: () => void Bridge.buddyDo("hide") };
    case "settings": return { leaves: () => void Bridge.openSettingsWindow() };
    case "open": case "waiting": return { leaves: () => void Bridge.buddyOpenIsland() };
    case "close": return { leaves: () => {} };
  }
}

/** What an answer offers to do, as a button. Pressed, it says in its place what came of it. */
export function actButton(act: Act): HTMLElement {
  const box = h("div", { class: "offered" });
  const label = act.do === "copy" ? k("k.copy")
    : act.do === "note" ? k("k.do.noteAt", { when: capital(momentName(act.date, act.time)), text: act.text })
    : act.do === "timer" ? (act.text ? k("k.do.timerFor", { time: spanName(act.ms), text: act.text }) : k("k.do.timer", { time: spanName(act.ms) }))
    : act.do === "open" ? k("k.do.open", { name: act.name })
    : k("k.do.site", { url: new URL(act.url).host });
  const done = (said: HTMLElement) => {
    box.replaceChildren(said);
    box.classList.add("done");
  };
  const press = button(label, async () => {
    if (act.do === "copy") {
      press.textContent = (await copy(act.text)) ? k("k.copied") : k("k.failed");
      return;
    }
    press.disabled = true;
    done(act.do === "note" ? await keepNote(act.text, act.date, act.time)
      : act.do === "timer" ? await setTimer(act.text, act.ms)
      : act.do === "open" ? await openApp((await programOf(act.name)) ?? act.name)
      : await openSite(act.url));
  });
  if (act.do === "site") {
    press.title = act.url;
    const video = videoIn(act.url);
    if (video) box.append(button(k("k.do.watch"), async () => done(await watchView(video, act.url))));
  }
  box.append(press);
  return box;
}

/** So many notes, and so many events, go along with a question. */
const MOST_TOLD = 40;
/** "Thu 2026-12-24 15:00". */
const toldAt = (date: string, time: string | null) =>
  `${new Intl.DateTimeFormat("en-GB", { weekday: "short" }).format(parseDay(date))} ${date}${time ? ` ${time}` : ""}`;

/** The notes of today and the days to come, as a question carries them. `day`: it asks about that one, and about no other. */
export function dayForMind(now = new Date(), day: string | null = null): string {
  const today = dayKey(now);
  return Agenda.all()
    .filter((i) => (day ? i.date === day : i.date >= today) && !i.done)
    .slice(0, MOST_TOLD)
    .map((i) => `${toldAt(i.date, i.time)}: ${i.text}${i.repeat ? ` (${ruleName(i.repeat)})` : ""}`)
    .join("\n");
}

/** What the calendars have from now on, for the next two weeks or on `day` alone. Apart from the notes: others wrote it. */
export function calendarsForMind(now = new Date(), day: string | null = null): string {
  const at = day && day !== dayKey(now) ? `${day} 00:00` : momentOf(now);
  const last = `${day ? addDays(day, 1) : addDays(dayKey(now), 14)} 00:00`;
  return Events.all()
    .filter((e) => e.end > at && e.start < last)
    .slice(0, MOST_TOLD)
    .map((e) => `${toldAt(e.start.slice(0, 10), e.allDay ? null : `${e.start.slice(11)}-${e.end.slice(11)}`)}: ${Events.title(e)}${e.place ? ` (${e.place})` : ""}`)
    .join("\n");
}
