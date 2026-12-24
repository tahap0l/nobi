// Kartlar: the cards under the sessions, one after the other as they stand there: whether each is
// there, and what it needs to know. What is changed on a card itself has no row here.

import type { FoundPlace } from "../../core/bridge";
import { cityName, OWN_PLACE, WEATHER_CITIES } from "../../core/island-widgets";
import { ISLAND_PAGES, type IslandPage, type Settings } from "../../core/settings-model";
import { h } from "../../ui/dom";
import { api } from "../api";
import { calendarRows, forgetCalendars, loadCalendars } from "../calendars";
import { t } from "../i18n";
import type { IconName } from "../icons";
import { rerender, type Tab } from "../nav";
import { settings, update } from "../store";
import { card, row, segmented, select, toggle } from "../ui";

/** Looks for a place of the user's own: the word goes to Open-Meteo when they ask for it, not as they type. */
let looking: { for: string; found: FoundPlace[] | null; state: "asked" | "answered" } | null = null;
/** The field is open though a city of the list, or none, is chosen. */
let elsewhere = false;

function placeRow(s: Settings): HTMLElement | null {
  if (!elsewhere) return null;
  const field = h("input", {
    type: "text",
    class: "input",
    maxlength: 80,
    placeholder: t("ada.placeAsk"),
    "aria-label": t("ada.placeAsk"),
    "data-fk": "weatherPlace",
    value: looking?.for ?? s.islandWeatherPlace?.name ?? "",
  });
  const find = async () => {
    const name = field.value.trim();
    if (name.length < 2) return field.focus();
    const mine = (looking = { for: name, found: null, state: "asked" as const });
    rerender("kartlar");
    const found = await api.weatherFind(name);
    if (looking !== mine) return;
    looking = { for: name, found, state: "answered" };
    rerender("kartlar");
  };
  field.addEventListener("keydown", (e) => {
    if (e.key === "Enter") void find();
  });
  const choose = (p: FoundPlace) => {
    update((x) => {
      x.islandWeatherCity = OWN_PLACE;
      x.islandWeatherPlace = { name: p.name, latitude: p.latitude, longitude: p.longitude };
    });
    looking = null;
    elsewhere = false;
    rerender("kartlar");
  };
  const asked = looking?.state === "asked";
  const said = !looking || asked ? null : looking.found == null ? t("ada.placeNoAnswer") : looking.found.length ? null : t("ada.placeNone", { name: looking.for });
  return h(
    "div",
    { class: "row row-stack" },
    h(
      "div",
      { class: "field-row" },
      field,
      h("button", { type: "button", class: "btn", disabled: asked, onclick: () => void find() }, t(asked ? "ada.placeLooking" : "ada.placeFind")),
    ),
    said ? h("div", { class: "row-hint", role: "status", text: said }) : null,
    looking?.found?.length
      ? h(
          "div",
          { class: "place-list", role: "group", "aria-label": t("ada.placeWhich") },
          ...looking.found.map((p) =>
            h(
              "button",
              { type: "button", class: "place", onclick: () => choose(p) },
              h("span", { class: "place-name", text: p.name }),
              h("span", { class: "place-in", text: [p.admin1, p.country].filter((part) => part && part !== p.name).join(", ") }),
            ),
          ),
        )
      : null,
  );
}

/** Among the cities: the one that isn't. */
const ELSEWHERE = "?";

function cityRow(s: Settings): HTMLElement {
  return row(
    t("cards.city"),
    null,
    select<string>(
      [
        ["", t("cards.city.none")],
        ...(s.islandWeatherPlace ? [[OWN_PLACE, s.islandWeatherPlace.name] as [string, string]] : []),
        ...Object.keys(WEATHER_CITIES).map((id): [string, string] => [id, cityName(id)]),
        [ELSEWHERE, t("ada.placeOther")],
      ],
      elsewhere ? ELSEWHERE : s.islandWeatherCity,
      (v) => {
        elsewhere = v === ELSEWHERE;
        looking = null;
        if (!elsewhere) update((x) => (x.islandWeatherCity = v));
        rerender("kartlar");
      },
      { label: t("cards.city"), fk: "islandWeatherCity", cls: "select-weather" },
    ),
  );
}

const unitsRow = (s: Settings) =>
  row(
    t("ada.units"),
    null,
    segmented(
      [
        ["auto", t("ada.units.auto")],
        ["metric", "°C"],
        ["imperial", "°F"],
      ] as const,
      s.weatherUnits,
      (v) => update((x) => (x.weatherUnits = v)),
      { fk: "weatherUnits", label: t("ada.units") },
    ),
  );

/** Each card's mark, and what is asked of the user for it while it is there. */
const CARDS: Record<IslandPage, { icon: IconName; rows?: (s: Settings) => (HTMLElement | null)[] }> = {
  media: { icon: "music" },
  day: { icon: "day", rows: calendarRows },
  weather: { icon: "sun", rows: (s) => [cityRow(s), placeRow(s), unitsRow(s)] },
  focus: { icon: "timer" },
  system: { icon: "chip" },
};

/** On the island, and at work: the media card is both or neither, as there it has a button of its own that wakes it. */
const there = (s: Settings, page: IslandPage) => !s.islandHidden.includes(page) && (page !== "media" || s.islandMedia);

function pageCard(s: Settings, page: IslandPage): HTMLElement {
  const { icon, rows } = CARDS[page];
  const on = there(s, page);
  const name = t(`cards.${page}`);
  const flip = toggle(
    on,
    (v) => {
      update((x) => {
        x.islandHidden = v ? x.islandHidden.filter((p) => p !== page) : [...x.islandHidden, page];
        if (page === "media") x.islandMedia = v;
      });
      rerender("kartlar");
    },
    { label: name, fk: `card:${page}` },
  );
  return card({ title: name, desc: t(`cards.${page}.has`), icon, actions: [flip], fk: page, cls: "switched" }, ...(on ? (rows?.(s) ?? []) : []));
}

function render(): HTMLElement {
  const s = settings();
  return h("div", { class: "tab-body" }, ...ISLAND_PAGES.map((page) => pageCard(s, page)));
}

export const kartlarTab: Tab = {
  id: "kartlar",
  title: () => t("cards.title"),
  subtitle: () => t("cards.subtitle"),
  icon: "widgets",
  render,
  onShow: () => void loadCalendars(),
  // A place that was looked for and not chosen: the weather is still the old one's.
  onHide: () => {
    elsewhere = false;
    looking = null;
  },
  onAway: forgetCalendars,
};
