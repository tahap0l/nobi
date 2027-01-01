// The row under the sessions: music, the day, the weather, the focus timer and the
// computer, each with what it has to say right now. A press opens its card above
// the row; a second one closes it. The sessions keep the rest of the island.

import type { OwlEmote } from "../baykus/owl";
import { Agenda } from "../core/agenda";
import { spanTo } from "../core/agenda-said";
import { Bridge } from "../core/bridge";
import { firstWords } from "../core/answer";
import { comingAhead, comingNext } from "../core/coming";
import { Computer } from "../core/controls";
import { Events } from "../core/events";
import { Focus, focusClock } from "../core/focus";
import { Lows } from "../core/low";
import { theOne } from "../core/one";
import { stopsIn } from "../core/player";
import { Music, Weather } from "../core/readings";
import { ISLAND_PAGES, type IslandPage } from "../core/settings-model";
import { Shelf } from "../core/shelf";
import { State } from "../core/state";
import { Timers } from "../core/timers";
import { degrees } from "../core/weather-words";
import { capital, momentName } from "../core/when-said";
import { colon, dateFormat, getLang } from "../i18n/core";
import { t } from "../i18n/island";
import { awakeSays, awakeUntil, CONTROL_ICONS } from "./cards/controls";
import { buildDay, dayInShort } from "./cards/day";
import { buildFocus } from "./cards/focus";
import { buildMedia } from "./cards/media";
import { LINE_ICONS, put, toggle, type Card } from "./cards/shared";
import { buildShelf } from "./cards/shelf";
import { buildSystem } from "./cards/system";
import { room } from "./cards/system-parts";
import { timerLine, timerTicks } from "./cards/timers";
import { buildWeather, units, weatherSentence } from "./cards/weather";
import { h, icon } from "./dom";
import { limitSummary } from "./limit-text";
import { weatherIcon } from "./weather-icon";

/** The shelf is no page of its own, to be chosen or put away: it comes with the first file, and goes with the last. */
export type CardName = IslandPage | "shelf";
const NAMES: readonly CardName[] = [...ISLAND_PAGES, "shelf"];

export interface DockHooks {
  openSettings(tab: string): void;
  showSession(id: string): void;
  /** The mascot's reaction (a focus run ending). */
  react?(e: OwlEmote): void;
  /** Brings the island's quiet state up to date with Rust's, before a chime. */
  checkQuiet?(): Promise<void>;
}

export interface Dock {
  /** The open card, if any, and the row. */
  el: HTMLElement;
  refresh(): void;
}

const ICONS: Record<CardName, string> = {
  media: LINE_ICONS.music, day: LINE_ICONS.day, weather: LINE_ICONS.sun, focus: LINE_ICONS.timer, system: LINE_ICONS.chip, shelf: LINE_ICONS.shelf,
};
/** What gives way first when the row is too narrow for all of it (style.css, `.dock[data-tight]`). */
const TIGHTEST = 4;

/**
 * `view`: which of the two it stands in. The one without sessions has room to spare and
 * always shows a card. `tools` stand at the row's right end.
 */
export function buildDock(view: "overview" | "empty", hooks: DockHooks, tools: HTMLElement[] = []): Dock {
  Agenda.load();
  Computer.load();
  Timers.load();
  Focus.connect(hooks);
  Music.load();
  Shelf.load();
  const cards: Partial<Record<CardName, Card>> = {};
  /** The ones that have been opened large. */
  const larges: Partial<Record<CardName, Card>> = {};
  const make: Record<CardName, () => Card> = {
    media: () => buildMedia(() => hooks.openSettings("kartlar/card:media"), () => putAway("media")),
    day: () => buildDay(() => hooks.openSettings("kartlar/cal:add")),
    weather: () => buildWeather(() => hooks.openSettings("kartlar/islandWeatherCity"), () => putAway("weather")),
    focus: buildFocus,
    system: () => buildSystem(hooks.showSession),
    shelf: buildShelf,
  };

  const box = h("div", { class: "card", id: `${view}-card`, role: "region", hidden: true });
  const play = toggle("dock-play", () => void Music.toggle());
  const run = toggle("dock-play", () => Focus.toggle());
  const items = Object.fromEntries(NAMES.map((name) => {
    const text = h("span", { class: "dock-text" });
    const more = h("span", { class: "dock-more" });
    const picture = h("span", { class: "dock-icon" }, icon(ICONS[name], 15));
    const button = h("button", {
      type: "button", class: "dock-item", "data-card": name, "aria-expanded": "false", "aria-controls": box.id, onclick: () => press(name),
    }, picture, text, more);
    return [name, { button, text, more, picture }];
  })) as Record<CardName, { button: HTMLButtonElement; text: HTMLElement; more: HTMLElement; picture: HTMLElement }>;
  const row = h("div", { class: "dock", role: "toolbar", "aria-label": t("w.tabs") },
    ...ISLAND_PAGES.flatMap((name) => [items[name].button, ...(name === "media" ? [play.el] : name === "focus" ? [run.el] : [])]), h("span", { class: "grow" }), items.shelf.button, ...tools);
  const sizePath = icon(LINE_ICONS.larger, 13);
  const size = h("button", { type: "button", class: "card-size", hidden: true, onclick: () => {
    State.cardLarge = !State.cardLarge;
    State.notify();
  } }, sizePath);
  const el = h("div", { class: "foot" }, box, row);

  /** The card in the box now, and whether it is the large one. */
  let current: CardName | "" = "";
  let large = false;
  /** Closed by hand where a card would otherwise always show. */
  let closed = false;
  /** The island was opened while a reminder was news: that is what whoever opened it finds, till it is folded or another card is pressed. */
  let called = false;
  let wasShown = false;
  let fitKey = "";
  let sky = "";
  let cup = false;
  let wake: number | undefined;

  /** What is being watched is worth its card wherever that is otherwise; the shelf is there while something is on it. */
  const hidden = (name: CardName) => name === "shelf"
    ? !Shelf.tiles().length && !Shelf.near
    : State.settings.islandHidden.includes(name) && !(name === "media" && Music.watching);
  /** Which card is open: the one the user left open, and without sessions the most useful one. */
  function openCard(): CardName | "" {
    if (called) return "day";
    if (Shelf.open) return "shelf";
    const chosen = State.settings.islandPage as CardName | "";
    if (chosen && !hidden(chosen)) return chosen;
    if (view === "overview" || closed) return "";
    const track = hidden("media") ? null : Music.track();
    // Paused by hand it doesn't go from under that hand.
    if (track && (track.playing || current === "media")) return "media";
    return ISLAND_PAGES.find((name) => name !== "media" && !hidden(name)) ?? "";
  }
  function open(name: IslandPage | "") {
    closed = !name;
    State.settings.islandPage = name;
    void Bridge.setIslandCard({ open: name });
    State.notify();
  }
  const press = (name: CardName) => {
    called = false;
    Shelf.open = name === "shelf" && current !== "shelf" && Shelf.tiles().length > 0;
    if (name === "shelf") return State.notify();
    open(current === name ? "" : name);
  };
  function putAway(name: IslandPage) {
    if (!hidden(name)) State.settings.islandHidden = [...State.settings.islandHidden, name].sort();
    if (State.settings.islandPage === name) State.settings.islandPage = "";
    void Bridge.setIslandCard({ hide: name });
    State.notify();
  }

  // One stop for Tab; the arrow keys go along the row.
  const stops = () => [...row.querySelectorAll<HTMLButtonElement>("button.dock-item, button.dock-play")].filter((b) => !b.hidden);
  row.addEventListener("keydown", (event) => {
    const all = stops();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: all.length - 1 }[event.key];
    if (at < 0 || to === undefined) return;
    event.preventDefault();
    all[(to + all.length) % all.length].focus();
  });
  row.addEventListener("focusin", (event) => {
    for (const b of stops()) b.tabIndex = b === event.target ? 0 : -1;
  });

  const say = (name: CardName, text: string, tip = "", more = "") => {
    const item = items[name];
    put(item.text, text);
    put(item.more, more);
    item.text.hidden = !text;
    item.more.hidden = !more;
    const label = t(`w.tab.${name}`);
    const whole = tip || [text, more].filter(Boolean).join(" · ");
    const title = whole ? label + colon() + whole : label;
    if (item.button.title !== title) {
      item.button.title = title;
      item.button.setAttribute("aria-label", title);
    }
  };

  /** What each of them says without being opened. */
  function drawRow() {
    const track = Music.track();
    say("media", track?.title ?? "", track ? [track.title, track.artist].filter(Boolean).join(" · ") : "");
    items.media.button.classList.toggle("off", !track);
    play.el.hidden = !track?.canToggle || hidden("media");
    if (track) play.set(track.playing, t(track.playing ? "w.media.pause" : "w.media.play"));

    const day = dayInShort();
    say("day", day.text, day.tip);
    items.day.button.classList.toggle("waits", day.warn);

    const weather = Weather.now();
    const unit = units();
    say("weather", weather ? `${degrees(weather.temperature, unit)}°` : "", weather ? weatherSentence(weather) : "", weather ? weatherSentence(weather, true, true) : "");
    items.weather.button.classList.toggle("off", !weather);
    const nextSky = weather ? `${weather.code}/${weather.isDay}` : "";
    if (nextSky !== sky) {
      sky = nextSky;
      items.weather.picture.replaceChildren(weather ? weatherIcon(weather.code, weather.isDay ?? true, 18) : icon(ICONS.weather, 15));
    }

    const { running, paused, ended } = Focus;
    // A timer that counts has more to say than a run nobody has started.
    const [timer] = running || paused || ended ? [] : Timers.all();
    say("focus", timer ? timerLine(timer) : ended ? t("w.focus.done") : focusClock(Focus.left()), timer ? capital(timer.text) : running || paused ? Focus.name : "");
    items.focus.button.classList.toggle("on", running || !!timer);
    items.focus.button.classList.toggle("done", !!ended);
    run.el.hidden = !!ended || hidden("focus");
    run.set(running, t("w.focus.title") + colon() + t(running ? "w.focus.pause" : paused ? "w.focus.resume" : "w.focus.start"));

    const awake = Computer.awake();
    const short = Lows.says(room, true);
    say("system", short || awakeUntil(awake), [Lows.says(room, false), awake ? awakeSays(awake) : ""].filter(Boolean).join(" · "));
    items.system.button.classList.toggle("low", !!short);
    if (cup !== !!awake) {
      cup = !!awake;
      items.system.picture.replaceChildren(icon(cup ? CONTROL_ICONS.cup : ICONS.system, 15));
    }
    const things = Shelf.tiles().length;
    say("shelf", Shelf.near ? t("fl.drop") : String(things), things ? t("shelf.many", { n: things }) : "");
    items.shelf.button.classList.toggle("near", Shelf.near);
    for (const name of NAMES) {
      const { button } = items[name];
      button.hidden = hidden(name);
      button.setAttribute("aria-expanded", String(current === name));
    }
  }

  /** Lets the least useful words go until the row fits. */
  function fit() {
    if (!row.clientWidth) return;
    // Every second another digit, and never another width: only a longer text asks for a new look.
    const key = `${row.clientWidth}|${[...row.querySelectorAll<HTMLElement>(".dock-text, .dock-more, .dock-play")].map((e) => (e.hidden ? "" : (e.textContent ?? "").replace(/\d/g, "0") || "-")).join("|")}|${tools.map((e) => e.offsetWidth).join()}`;
    if (key === fitKey) return;
    fitKey = key;
    delete row.dataset.tight;
    for (let n = 1; n <= TIGHTEST && row.scrollWidth > row.clientWidth; n++) row.dataset.tight = String(n);
  }

  /** What stands in the box: the card, or the same thing large. */
  const inBox = () => (current ? (large ? larges[current] : cards[current]) : undefined);

  function refresh() {
    const shown = State.mode === "expanded" && State.view === view && el.isConnected;
    // Folded, everything is as small as it was.
    if (State.cardLarge && State.mode !== "expanded") State.cardLarge = false;
    if (shown !== wasShown) {
      wasShown = shown;
      // Also where the card was put away: nowhere else on the island can it be answered.
      called = shown && Agenda.calling().length + Events.waiting().length > 0;
    }
    const next = openCard();
    const card = next ? (cards[next] ??= make[next]()) : null;
    const wide = State.cardLarge && !!card?.large;
    if (next !== current || wide !== large) {
      const hadFocus = document.activeElement === size;
      current = next;
      large = wide;
      box.hidden = !next;
      if (next && wide) larges[next] ??= card!.large!();
      const content = inBox();
      size.hidden = !card?.large;
      sizePath.firstElementChild!.setAttribute("d", LINE_ICONS[wide ? "smaller" : "larger"]);
      size.title = t(wide ? "w.smaller" : "w.larger");
      size.setAttribute("aria-label", size.title);
      box.replaceChildren(...(content ? [content.el, size] : []));
      if (hadFocus && !size.hidden) size.focus();
      if (next) box.setAttribute("aria-label", t(`w.tab.${next}`));
      box.dataset.card = next;
      box.classList.toggle("large", wide);
      el.closest(".view")?.classList.toggle("wide", wide);
    }
    Focus.tick(shown && current === "focus");
    if (shown) {
      inBox()?.want?.();
      if (!hidden("media") && current !== "media") Music.want(false);
      if (!hidden("weather")) Weather.want();
    }
    drawRow();
    fit();
    inBox()?.draw(shown);
    if (!shown || wake !== undefined) return;
    // By the second only while something on it moves by the second.
    const ticks = Focus.running || current === "system" || (current === "media" && Music.track()?.playing) || timerTicks();
    wake = window.setTimeout(() => {
      wake = undefined;
      refresh();
    }, ticks ? 1_000 - (Date.now() % 1_000) + 5 : Music.polls ? 4_600 : 15_000);
  }

  stops().forEach((b, i) => { b.tabIndex = i ? -1 : 0; });
  return { el, refresh };
}

const dateLine = (now: number) => dateFormat({ weekday: "short", day: "numeric", month: "short" }, getLang()).format(now);

/** How long the pill's line stands before it is looked at again, in ms. */
function standsFor(now: number): number {
  const quiet = stopsIn(Music.track(), now) ?? Infinity;
  if (Focus.running || timerTicks() || quiet <= LAST_MINUTE) return 1_000;
  const { islandIdle } = State.settings;
  // The next minute begins, give or take a frame.
  const stands = islandIdle === "time" ? 60_050 - (now % 60_000) : islandIdle === "turns" || islandIdle === "edge" ? TURN_MS : 60_000;
  return Math.min(stands, quiet - LAST_MINUTE);
}
/** The music that is to stop by itself is counted down for so long. */
const LAST_MINUTE = 60_000;

/** What the day is for stands there all day: one short line. */
const ONE_CHARS = 30;

/** Each thing the pill shows in turn stands for this long. */
const TURN_MS = 5_000;

/**
 * The pill's line while nothing goes on: a timer that runs, an event that is minutes away, the last
 * minute before the music stops by itself, else what the user chose (`islandIdle`), or all of it in
 * turn. What there is nothing to say of gives way to the date.
 */
export function calmLine(redraw: () => void): () => string {
  let timer: number | undefined;
  Agenda.load();
  Events.load();
  Timers.load();
  // One that has just been set counts at once, however long the line was to stand.
  Timers.subscribe(() => {
    window.clearTimeout(timer);
    timer = undefined;
    if (State.mode === "compact") redraw();
  });
  return () => {
    if (State.mode !== "compact") return "";
    if (timer === undefined) {
      timer = window.setTimeout(() => {
        timer = undefined;
        if (State.mode === "compact") redraw();
      }, standsFor(Date.now()));
    }
    Focus.tick(false);
    if (Focus.running) return `⏱ ${[focusClock(Focus.left()), Focus.name].filter(Boolean).join(" · ")}`;
    const [counts] = Timers.all();
    if (counts) return `⏱ ${[timerLine(counts), capital(counts.text)].filter(Boolean).join(" · ")}`;
    const nearly = Events.nearly();
    if (nearly) return `${Events.title(nearly)} · ${spanTo(nearly.start)}`;
    const { islandHidden: away, islandIdle: chosen } = State.settings;
    const now = Date.now();
    const quiet = stopsIn(Music.track(), now);
    if (quiet != null && quiet <= LAST_MINUTE) return `☾ ${focusClock(quiet)}`;
    const turns = chosen === "turns" || chosen === "edge";
    /** Asked for only when it is to be shown: in turn, unless its card is put away, or alone. */
    const wants = (what: typeof chosen, card: IslandPage) => chosen === what || (turns && !away.includes(card));
    const weather = () => {
      if (!wants("weather", "weather")) return "";
      Weather.want();
      const w = Weather.now();
      return w ? [`${degrees(w.temperature, units())}°`, weatherSentence(w, true, true)].filter(Boolean).join(" · ") : "";
    };
    const next = () => {
      if (!wants("next", "day")) return "";
      const today = comingNext();
      // With nothing more today, what tomorrow begins with.
      const thing = today ?? (chosen === "next" ? comingAhead(new Date(now), 1) : undefined);
      return thing ? `${today ? thing.time : capital(momentName(thing.date, thing.time))} · ${thing.text}` : "";
    };
    const music = () => {
      if (!turns || (away.includes("media") && !Music.watching)) return "";
      Music.want(false);
      const track = Music.track();
      return track?.playing ? `♪ ${track.title}` : "";
    };
    if (chosen === "time") return dateFormat({ hour: "2-digit", minute: "2-digit" }, getLang()).format(now);
    if (chosen === "limits") return limitSummary(State.plans, now, State.purses) || dateLine(now);
    // What the day is for stands there by itself where nothing else was asked for, and else has its turn.
    const one = turns || chosen === "next" ? theOne(new Date(now)) : undefined;
    const star = one ? `★ ${firstWords(capital(one.text), ONE_CHARS)}` : "";
    if (star && chosen === "edge") return star;
    const lines = [star, turns ? dateLine(now) : "", weather(), next(), music()].filter(Boolean);
    return lines[Math.floor(now / TURN_MS) % lines.length] ?? dateLine(now);
  };
}
