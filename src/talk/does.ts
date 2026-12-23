// What each wish does, and what the bubble shows for it. A turn is an element that is filled as
// things come in: it never throws, and says so when something didn't work.

import { Agenda, addDays, dayKey, parseDay } from "../core/agenda";
import { fresh, momentOf } from "../core/agenda-rules";
import { ruleName, whenName } from "../core/agenda-said";
import { Bridge, IS_TAURI, type AgendaItem } from "../core/bridge";
import { Events } from "../core/events";
import { cityName } from "../core/island-widgets";
import type { Act } from "../core/mind";
import { Weather } from "../core/readings";
import { ruleOf } from "../core/repeat";
import { State } from "../core/state";
import { Timers, countdown, type Timer } from "../core/timers";
import type { Repeat } from "../core/when";
import { capital, dayName, momentName, spanName } from "../core/when-said";
import { forPlayer, type PlayerDeed, type Wish } from "../core/wish";
import { t } from "../i18n/island";
import { k } from "../i18n/talk";
import { units, weatherSentence, weatherSource } from "../ui/cards/weather";
import { colorOf } from "../ui/cards/day-event";
import { mediaIcon } from "../ui/cards/shared";
import { h } from "../ui/dom";
import { weatherIcon, weatherLabel } from "../ui/weather-icon";
import { degrees } from "../core/weather-words";
import { control, offerControl } from "./controls";
import { ICONS } from "./icons";
import { tradeText, tradeView } from "./money";

/** A row above the line. Enter takes the one that is marked. */
export interface Row {
  icon: string;
  text: string;
  /** Who does it, where that isn't Nobi. */
  by?: string;
  press(): void;
}

/** One line for a wish, as it stands before Enter does it. */
export function offerOf(wish: Wish): { icon: string; text: string } {
  switch (wish.do) {
    case "sum": return { icon: ICONS.sum, text: tradeText(wish.worked) };
    case "timer": return { icon: ICONS.timer, text: wish.text ? k("k.do.timerFor", { time: spanName(wish.ms), text: wish.text }) : k("k.do.timer", { time: spanName(wish.ms) }) };
    case "note": {
      if (!wish.when) return { icon: ICONS.note, text: k("k.do.note", { text: wish.text }) };
      const { date, time, repeat } = wish.when;
      const when = capital(whenName({ date, time, repeat: repeat && ruleOf(repeat, date) }));
      return { icon: ICONS.note, text: wish.text ? k("k.do.noteAt", { when, text: wish.text }) : k("k.do.noteEmpty", { when }) };
    }
    case "day": return { icon: ICONS.day, text: isToday(wish.date) ? k("k.do.day") : k("k.do.dayOn", { day: dayName(wish.date!) }) };
    case "weather": return { icon: ICONS.weather, text: isToday(wish.date) ? k("k.do.weather") : k("k.do.weatherOn", { day: dayName(wish.date!) }) };
    case "song": return { icon: ICONS.music, text: k("k.do.song") };
    case "level": return offerControl(wish);
    case "deed": return forPlayer(wish.deed) ? { icon: ICONS.music, text: t(`w.media.${wish.deed}`) } : offerControl({ do: "deed", deed: wish.deed, ms: wish.ms });
    case "look": return { icon: ICONS.look, text: k("k.do.look") };
    case "site": return { icon: ICONS.site, text: k("k.do.site", { url: wish.url.replace(/^https?:\/\//, "") }) };
    case "open": return { icon: ICONS.go, text: k("k.do.open", { name: wish.name }) };
    case "ask": return { icon: ICONS.ask, text: k("k.do.ask") };
    case "search": return { icon: ICONS.search, text: k("k.do.search") };
  }
}

const isToday = (date: string | null) => !date || date === dayKey(new Date());

// ── Pieces ───────────────────────────────────────────────────────────────────

export const say = (text: string, cls = "answer") => h("div", { class: cls, text });

export function button(text: string, act: () => void | Promise<void>, main = false): HTMLButtonElement {
  const el = h("button", { type: "button", class: main ? "act main" : "act", text });
  el.addEventListener("click", () => void act());
  return el;
}

const acts = (...all: (Node | null)[]) => h("div", { class: "acts" }, ...all);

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
  const buttons = acts(button(k("k.stop"), async () => { await Timers.stop(timer.id); clock.textContent = k("k.timer.stopped"); clock.classList.remove("big"); buttons.remove(); }));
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

export async function keepNote(text: string, date: string, time: string | null, repeat: Repeat | null = null): Promise<HTMLElement> {
  const note: AgendaItem = { id: Agenda.newId(), text, date, time, done: false };
  const item = fresh(repeat ? { ...note, repeat: ruleOf(repeat, date) } : note, momentOf(new Date()));
  try {
    await Agenda.put(item);
  } catch (err) {
    return trouble(err);
  }
  const said = item.seen ? k("k.note.gone")
    : time ? k("k.note.keptAt", { when: whenName(item) })
    : item.repeat ? k("k.note.keptOn", { day: ruleName(item.repeat) })
    : isToday(date) ? k("k.note.kept") : k("k.note.keptOn", { day: dayName(date) });
  const box = h("div", { class: "turn-body" });
  const undo = button(k("k.undo"), async () => {
    try {
      await Agenda.remove(item.id);
      box.replaceChildren(say(k("k.undone"), "answer dim"));
    } catch (err) {
      box.append(trouble(err));
    }
  });
  // "yarın, 15:00 hatırlatırım" begins with the day.
  box.append(say(capital(said)), acts(undo));
  return box;
}

// ── The day, the weather, the music ──────────────────────────────────────────

export function dayView(date: string | null): HTMLElement {
  const day = date ?? dayKey(new Date());
  const row = (time: string, text: string, cls = "row", mark: Node | null = null) =>
    ({ time, el: h("li", { class: cls }, time ? h("time", { text: time }) : mark ? null : h("i", { class: "dot" }), mark, h("span", { text })) });
  const notes = [...Agenda.on(day), ...Agenda.comingOn(day)].map((item) => row(item.time ?? "", item.text, item.done ? "row done" : "row"));
  // What another calendar has: a bar in its colour, as on the day card; in the dot's place where it lasts all day.
  const events = Events.on(day).map((event) =>
    row(event.allDay || !event.start.startsWith(day) ? "" : event.start.slice(11), Events.title(event), "row", h("i", { class: "event-bar", style: colorOf(event) })));
  const rows = [...events, ...notes].sort((a, b) => a.time.localeCompare(b.time));
  const name = capital(dayName(day));
  if (!rows.length) return say(k("k.day.nothing", { day: name }));
  return h("div", { class: "turn-body" }, say(name, "note"), h("ul", { class: "rows" }, ...rows.map(({ el }) => el)));
}

async function weatherView(date: string | null): Promise<HTMLElement> {
  if (!Weather.city) return h("div", { class: "turn-body" }, say(k("k.weather.no")), acts(button(k("k.settings"), () => void Bridge.openSettingsWindow("kartlar"))));
  const day = date ?? dayKey(new Date());
  const w = await within(() => Weather.now(), () => Weather.want());
  if (!w) return say(t("w.wx.failed"), "answer failed");
  const unit = units();
  const deg = (celsius: number) => `${degrees(celsius, unit)}°`;
  const place = cityName(Weather.city, State.settings.islandWeatherPlace);
  if (isToday(date)) {
    return h("div", { class: "wx-now" }, weatherIcon(w.code, w.isDay ?? true, 46),
      h("div", {}, h("div", { class: "answer big", text: deg(w.temperature) }), say(weatherSentence(w) || weatherLabel(w.code)),
        h("div", { class: "note" }, [place, w.high != null && w.low != null ? `↑${deg(w.high)} ↓${deg(w.low)}` : ""].filter(Boolean).join(" · "), weatherSource())));
  }
  if (w.tomorrow && day === addDays(dayKey(new Date()), 1)) {
    return h("div", { class: "wx-now" }, weatherIcon(w.tomorrow.code, true, 46),
      h("div", {}, h("div", { class: "answer big", text: `${deg(w.tomorrow.low)} – ${deg(w.tomorrow.high)}` }), say(weatherLabel(w.tomorrow.code)),
        h("div", { class: "note" }, [capital(dayName(day)), place].join(" · "), weatherSource())));
  }
  return say(k("k.weather.far"));
}

/** Waits for something that is asked for and comes by itself; null when it doesn't in time. */
async function within<T>(read: () => T | null, ask: () => void, ms = 9_000): Promise<T | null> {
  const until = Date.now() + ms;
  for (;;) {
    ask();
    const value = read();
    if (value != null || Date.now() > until) return value;
    await new Promise((done) => window.setTimeout(done, 120));
  }
}

async function songView(): Promise<HTMLElement> {
  const track = await Bridge.islandMedia(true, true);
  if (track?.denied) return say(t("as.mediaDenied", { app: track.source }), "answer failed");
  if (!track) return say(k("k.song.none"));
  const press = (name: "previous" | "toggle" | "next", glyph: "previous" | "pause" | "play" | "next") => {
    const el = h("button", { type: "button", class: "media-button", "aria-label": t(name === "toggle" ? (glyph === "pause" ? "w.media.pause" : "w.media.play") : `w.media.${name}`) }, mediaIcon(glyph));
    el.addEventListener("click", () => void Bridge.islandMediaControl(track.source, name, undefined, true));
    return el;
  };
  return h("div", { class: "song" },
    track.artwork ? h("img", { class: "cover", src: track.artwork, alt: "" }) : null,
    h("div", { class: "song-main" }, h("strong", { text: track.title || t("w.media.untitled") }), say(track.artist, "note"),
      h("div", { class: "song-keys" }, press("previous", "previous"), press("toggle", track.playing ? "pause" : "play"), press("next", "next"))));
}

// ── Programs and pages ───────────────────────────────────────────────────────

async function openSite(url: string): Promise<HTMLElement> {
  const ok = IS_TAURI ? await Bridge.openSite(url) : true;
  return ok ? say(k("k.site.opened", { url: url.replace(/^https?:\/\//, "").replace(/\/$/, "") }), "answer dim") : say(k("k.site.failed"), "answer failed");
}

async function openApp(name: string): Promise<HTMLElement> {
  const opened = await Bridge.openApp(name);
  if (opened) return say(k("k.open.opened", { name: opened }), "answer dim");
  return h("div", { class: "turn-body" }, say(k("k.open.unknown", { name })), acts(button(k("k.do.search"), () => void Bridge.openSearch(name))));
}

/** Tells the player that runs. */
async function player(deed: PlayerDeed): Promise<HTMLElement> {
  const track = await Bridge.islandMedia(false, true);
  if (track?.denied) return say(t("as.mediaDenied", { app: track.source }), "answer failed");
  if (!track) return say(t("as.noPlayer"), "answer failed");
  const does = deed === "next" || deed === "previous" ? deed : track.playing === (deed === "play") ? null : "toggle";
  const ok = !does || (await Bridge.islandMediaControl(track.source, does, undefined, true));
  return say(ok ? k("k.ok") : t("as.mediaFailed"), ok ? "answer dim" : "answer failed");
}

// ── All of them ──────────────────────────────────────────────────────────────

/** Does it, and gives what the bubble shows. "ask" and "look" are the page's own (main.ts). */
export async function fulfil(wish: Exclude<Wish, { do: "ask" | "look" }>): Promise<HTMLElement> {
  switch (wish.do) {
    case "sum": return wish.worked.trade ? tradeView(wish.worked.trade) : h("div", { class: "turn-body" }, say(wish.worked.text, "answer big"), acts(copyButton(wish.worked.plain)));
    case "timer": return setTimer(wish.text, wish.ms);
    case "note": return keepNote(wish.text, wish.when?.date ?? dayKey(new Date()), wish.when?.time ?? null, wish.when?.repeat);
    case "day": return dayView(wish.date);
    case "weather": return weatherView(wish.date);
    case "song": return songView();
    case "level": return control(wish);
    case "deed": return forPlayer(wish.deed) ? player(wish.deed) : control({ do: "deed", deed: wish.deed, ms: wish.ms });
    case "site": return openSite(wish.url);
    case "open": return openApp(wish.name);
    case "search": {
      await Bridge.openSearch(wish.text);
      return say(k("k.site.opened", { url: `“${wish.text}”` }), "answer dim");
    }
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
  const press = button(label, async () => {
    if (act.do === "copy") {
      press.textContent = (await copy(act.text)) ? k("k.copied") : k("k.failed");
      return;
    }
    press.disabled = true;
    const said = act.do === "note" ? await keepNote(act.text, act.date, act.time)
      : act.do === "timer" ? await setTimer(act.text, act.ms)
      : act.do === "open" ? await openApp(act.name)
      : await openSite(act.url);
    box.replaceChildren(said);
    box.classList.add("done");
  });
  if (act.do === "site") press.title = act.url;
  box.append(press);
  return box;
}

/** So many notes, and so many events, go along with a question. */
const MOST_TOLD = 40;
/** "Thu 2026-12-24 15:00". */
const toldAt = (date: string, time: string | null) =>
  `${new Intl.DateTimeFormat("en-GB", { weekday: "short" }).format(parseDay(date))} ${date}${time ? ` ${time}` : ""}`;

/** The notes of today and the days to come, as a question carries them. */
export function dayForMind(now = new Date()): string {
  const today = dayKey(now);
  return Agenda.all()
    .filter((i) => i.date >= today && !i.done)
    .slice(0, MOST_TOLD)
    .map((i) => `${toldAt(i.date, i.time)}: ${i.text}${i.repeat ? ` (${ruleName(i.repeat)})` : ""}`)
    .join("\n");
}

/** What the calendars have from now on, for the next two weeks. Apart from the notes: others wrote it. */
export function calendarsForMind(now = new Date()): string {
  const [at, last] = [momentOf(now), `${addDays(dayKey(now), 14)} 00:00`];
  return Events.all()
    .filter((e) => e.end > at && e.start < last)
    .slice(0, MOST_TOLD)
    .map((e) => `${toldAt(e.start.slice(0, 10), e.allDay ? null : `${e.start.slice(11)}-${e.end.slice(11)}`)}: ${Events.title(e)}${e.place ? ` (${e.place})` : ""}`)
    .join("\n");
}
