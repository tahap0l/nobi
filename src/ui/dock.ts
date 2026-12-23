// The row under the sessions: music, the day, the weather, the focus timer and the
// computer, each with what it has to say right now. A press opens its card above
// the row; a second one closes it. The sessions keep the rest of the island.

import type { OwlEmote } from "../baykus/owl";
import { Agenda } from "../core/agenda";
import { Bridge } from "../core/bridge";
import { Focus, focusClock } from "../core/focus";
import { Music, Weather } from "../core/readings";
import { ISLAND_PAGES } from "../core/settings-model";
import { State } from "../core/state";
import { degrees } from "../core/weather-words";
import { dateFormat, getLang } from "../i18n/core";
import { t } from "../i18n/island";
import { buildDay, dayInShort } from "./cards/day";
import { buildFocus } from "./cards/focus";
import { buildMedia } from "./cards/media";
import { LINE_ICONS, put, toggle, type Card } from "./cards/shared";
import { buildSystem } from "./cards/system";
import { buildWeather, units, weatherSentence } from "./cards/weather";
import { h, icon } from "./dom";
import { weatherIcon } from "./weather-icon";

export type CardName = (typeof ISLAND_PAGES)[number];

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
  media: LINE_ICONS.music, day: LINE_ICONS.day, weather: LINE_ICONS.sun, focus: LINE_ICONS.timer, system: LINE_ICONS.chip,
};
/** What gives way first when the row is too narrow for all of it (style.css, `.dock[data-tight]`). */
const TIGHTEST = 4;

/**
 * `view`: which of the two it stands in. The one without sessions has room to spare and
 * always shows a card. `tools` stand at the row's right end.
 */
export function buildDock(view: "overview" | "empty", hooks: DockHooks, tools: HTMLElement[] = []): Dock {
  Agenda.load();
  Focus.connect(hooks);
  const cards: Partial<Record<CardName, Card>> = {};
  const settingsPage = () => hooks.openSettings("ada");
  const make: Record<CardName, () => Card> = {
    media: () => buildMedia(settingsPage, () => putAway("media")),
    day: buildDay,
    weather: () => buildWeather(settingsPage, () => putAway("weather")),
    focus: buildFocus,
    system: () => buildSystem(hooks.showSession),
  };

  const box = h("div", { class: "card", id: `${view}-card`, role: "region", hidden: true });
  const play = toggle("dock-play", () => void Music.send("toggle"));
  const run = toggle("dock-play", () => Focus.toggle());
  const items = Object.fromEntries(ISLAND_PAGES.map((name) => {
    const text = h("span", { class: "dock-text" });
    const more = h("span", { class: "dock-more" });
    const picture = h("span", { class: "dock-icon" }, icon(ICONS[name], 15));
    const button = h("button", {
      type: "button", class: "dock-item", "data-card": name, "aria-expanded": "false", "aria-controls": box.id, onclick: () => press(name),
    }, picture, text, more);
    return [name, { button, text, more, picture }];
  })) as Record<CardName, { button: HTMLButtonElement; text: HTMLElement; more: HTMLElement; picture: HTMLElement }>;
  const row = h("div", { class: "dock", role: "toolbar", "aria-label": t("w.tabs") },
    ...ISLAND_PAGES.flatMap((name) => [items[name].button, ...(name === "media" ? [play.el] : name === "focus" ? [run.el] : [])]), h("span", { class: "grow" }), ...tools);
  const el = h("div", { class: "foot" }, box, row);

  /** The card in the box now. */
  let current: CardName | "" = "";
  /** Closed by hand where a card would otherwise always show. */
  let closed = false;
  let fitKey = "";
  let sky = "";
  let wake: number | undefined;

  const hidden = (name: CardName) => State.settings.islandHidden.includes(name);
  /** Which card is open: the one the user left open, and without sessions the most useful one. */
  function openCard(): CardName | "" {
    const chosen = State.settings.islandPage as CardName | "";
    if (chosen && !hidden(chosen)) return chosen;
    if (view === "overview" || closed) return "";
    const playing = Music.track()?.playing && !hidden("media");
    return playing ? "media" : ISLAND_PAGES.find((name) => name !== "media" && !hidden(name)) ?? "";
  }
  function open(name: CardName | "") {
    closed = !name;
    State.settings.islandPage = name;
    void Bridge.setIslandCard({ open: name });
    State.notify();
  }
  const press = (name: CardName) => open(current === name ? "" : name);
  function putAway(name: CardName) {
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
    const title = whole ? `${label}: ${whole}` : label;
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

    const weather = Weather.now();
    const unit = units();
    say("weather", weather ? `${degrees(weather.temperature, unit)}°` : "", weather ? weatherSentence(weather) : "", weather ? weatherSentence(weather, true) : "");
    items.weather.button.classList.toggle("off", !weather);
    const nextSky = weather ? `${weather.code}/${weather.isDay}` : "";
    if (nextSky !== sky) {
      sky = nextSky;
      items.weather.picture.replaceChildren(weather ? weatherIcon(weather.code, weather.isDay ?? true, 18) : icon(ICONS.weather, 15));
    }

    const { running, paused, ended } = Focus;
    say("focus", ended ? t("w.focus.done") : focusClock(Focus.left()), running || paused ? Focus.name : "");
    items.focus.button.classList.toggle("on", running);
    items.focus.button.classList.toggle("done", !!ended);
    run.el.hidden = !!ended || hidden("focus");
    run.set(running, `${t("w.focus.title")}: ${t(running ? "w.focus.pause" : paused ? "w.focus.resume" : "w.focus.start")}`);

    say("system", "");
    for (const name of ISLAND_PAGES) {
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

  function refresh() {
    const shown = State.mode === "expanded" && State.view === view && el.isConnected;
    const next = openCard();
    if (next !== current) {
      current = next;
      box.hidden = !next;
      const card = next ? (cards[next] ??= make[next]()) : null;
      box.replaceChildren(...(card ? [card.el] : []));
      if (next) box.setAttribute("aria-label", t(`w.tab.${next}`));
      box.dataset.card = next;
    }
    Focus.tick(shown && current === "focus");
    if (shown) {
      if (current) cards[current]?.want?.();
      if (!hidden("media") && current !== "media") Music.want(false);
      if (!hidden("weather")) Weather.want();
    }
    drawRow();
    fit();
    if (current) cards[current]?.draw(shown);
    if (!shown || wake !== undefined) return;
    // By the second only while something on it moves by the second.
    const ticks = Focus.running || current === "system" || (current === "media" && Music.track()?.playing);
    wake = window.setTimeout(() => {
      wake = undefined;
      refresh();
    }, ticks ? 1_000 - (Date.now() % 1_000) + 5 : State.settings.islandMedia ? 4_600 : 15_000);
  }

  stops().forEach((b, i) => { b.tabIndex = i ? -1 : 0; });
  return { el, refresh };
}

const dateLine = (now: number) => dateFormat({ weekday: "short", day: "numeric", month: "short" }, getLang()).format(now);

/** The pill's line while nothing goes on: a timer that runs, else the date, the weather, the next note and the music in turn. */
export function calmLine(redraw: () => void): () => string {
  let timer: number | undefined;
  Agenda.load();
  return () => {
    if (State.mode !== "compact") return "";
    if (timer === undefined) {
      timer = window.setTimeout(() => {
        timer = undefined;
        if (State.mode === "compact") redraw();
      }, Focus.running ? 1_000 : 5_000);
    }
    Focus.tick(false);
    if (Focus.running) return `⏱ ${[focusClock(Focus.left()), Focus.name].filter(Boolean).join(" · ")}`;
    const away = State.settings.islandHidden;
    if (!away.includes("weather")) Weather.want();
    if (!away.includes("media")) Music.want(false);
    const now = Date.now();
    const weather = away.includes("weather") ? null : Weather.now();
    const track = away.includes("media") ? null : Music.track();
    const next = away.includes("day") ? undefined : Agenda.next();
    const lines = [
      dateLine(now),
      weather && [`${degrees(weather.temperature, units())}°`, weatherSentence(weather, true)].filter(Boolean).join(" · "),
      next && `${next.time} · ${next.text}`,
      track?.playing && `♪ ${track.title}`,
    ].filter(Boolean) as string[];
    return lines[Math.floor(now / 5_000) % lines.length];
  };
}
