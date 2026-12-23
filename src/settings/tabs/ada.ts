// Ada: where the island lives, how large it is and how it behaves, its cards, the
// assistant, and the list of sessions.

import type { FoundPlace } from "../../core/bridge";
import { cityName, OWN_PLACE, WEATHER_CITIES } from "../../core/island-widgets";
import { ISLAND_IDLE, ISLAND_PAGES, ISLAND_SIZE, type Settings } from "../../core/settings-model";
import { t as islandText } from "../../i18n/island";
import { h } from "../../ui/dom";
import { ASSISTANT_TARGETS } from "../../ui/assistant-targets";
import { api } from "../api";
import { t } from "../i18n";
import { icon } from "../icons";
import { rerender, type Tab } from "../nav";
import { settings, update } from "../store";
import { card, fmtMinutes, fmtPct, row, segmented, select, slider, toggle } from "../ui";

function previewClass(pos: Settings["position"], edge: Settings["edge"]): string {
  return `screen-preview pos-${pos} edge-${edge}`;
}

function screenPreview(pos: Settings["position"], edge: Settings["edge"]): HTMLElement {
  return h(
    "div",
    { class: previewClass(pos, edge), "aria-hidden": "true" },
    h("span", { class: "sp-island" }),
    h("span", { class: "sp-bar" }),
  );
}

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
    if (name.length < 2) return;
    const mine = (looking = { for: name, found: null, state: "asked" as const });
    rerender("ada");
    const found = await api.weatherFind(name);
    if (looking !== mine) return;
    looking = { for: name, found, state: "answered" };
    rerender("ada");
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
    rerender("ada");
  };
  const asked = looking?.state === "asked";
  const said = !looking || asked ? null : looking.found == null ? t("ada.placeNoAnswer") : looking.found.length ? null : t("ada.placeNone", { name: looking.for });
  return h(
    "div",
    { class: "row row-stack" },
    h("div", { class: "row-text" }, h("div", { class: "row-hint", text: t("ada.placeHint") })),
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

/** The island's cards: each there to be opened, or not. */
function pagesRow(s: Settings): HTMLElement {
  const label = t("ada.pages");
  return h(
    "div",
    { class: "row row-stack" },
    h("div", { class: "row-text" }, h("div", { class: "row-label", text: label }), h("div", { class: "row-hint", text: t("ada.pagesHint") })),
    h(
      "div",
      { class: "pick-row", role: "group", "aria-label": label },
      ...ISLAND_PAGES.map((page) => {
        const on = !s.islandHidden.includes(page);
        return h(
          "button",
          {
            type: "button",
            class: `pick${on ? " on" : ""}`,
            role: "switch",
            "aria-checked": String(on),
            "data-fk": `page:${page}`,
            onclick: () => {
              update((x) => (x.islandHidden = on ? [...x.islandHidden, page] : x.islandHidden.filter((p) => p !== page)));
              rerender("ada");
            },
          },
          h("span", { class: "pick-mark" }, icon("check", 13)),
          islandText(`w.tab.${page}`),
        );
      }),
    ),
  );
}

/** Among the cities: the one that isn't. */
const ELSEWHERE = "?";

function render(): HTMLElement {
  const s = settings();
  const preview = screenPreview(s.position, s.edge);
  const weather = select<string>(
    [
      ["", t("genel.widgets.off")],
      ...(s.islandWeatherPlace ? [[OWN_PLACE, s.islandWeatherPlace.name] as [string, string]] : []),
      ...Object.keys(WEATHER_CITIES).map((id): [string, string] => [id, cityName(id)]),
      [ELSEWHERE, t("ada.placeOther")],
    ],
    elsewhere ? ELSEWHERE : s.islandWeatherCity,
    (v) => {
      elsewhere = v === ELSEWHERE;
      looking = null;
      if (!elsewhere) update((x) => (x.islandWeatherCity = v));
      rerender("ada");
    },
    { label: t("genel.widgets.weather"), fk: "islandWeatherCity", cls: "select-weather" },
  );
  const sizes = { value: s.islandSize, ...ISLAND_SIZE, step: 5 };

  return h(
    "div",
    { class: "tab-body" },
    card(
      { title: t("ada.place"), icon: "island", desc: t("genel.islandDesc") },
      row(
        t("genel.screen"),
        t("genel.screenHint"),
        segmented(
          [
            ["primary", t("genel.screen.primary")],
            ["cursor", t("genel.screen.cursor")],
          ] as const,
          s.screen,
          (v) => update((x) => (x.screen = v)),
          { fk: "screen", label: t("genel.screen") },
        ),
      ),
      row(
        t("genel.position"),
        t("genel.positionHint"),
        h(
          "div",
          { class: "pos-ctl" },
          preview,
          segmented(
            [
              ["left", t("genel.pos.left")],
              ["center", t("genel.pos.center")],
              ["right", t("genel.pos.right")],
            ] as const,
            s.position,
            (v) => {
              preview.className = previewClass(v, settings().edge);
              update((x) => (x.position = v));
            },
            { fk: "position", label: t("genel.position") },
          ),
        ),
      ),
      row(
        t("genel.edge"),
        t("genel.edgeHint"),
        segmented(
          [
            ["top", t("genel.edge.top")],
            ["bottom", t("genel.edge.bottom")],
          ] as const,
          s.edge,
          (v) => {
            preview.className = previewClass(settings().position, v);
            update((x) => (x.edge = v));
          },
          { fk: "edge", label: t("genel.edge") },
        ),
      ),
      row(
        t("ada.size"),
        t("ada.sizeHint"),
        slider({
          ...sizes,
          format: (v) => fmtPct(v, 100),
          onChange: (v) => update((x) => (x.islandSize = v)),
          fk: "islandSize",
          label: t("ada.size"),
          ends: true,
        }),
      ),
    ),
    card(
      { title: t("ada.behaviour"), icon: "sessions" },
      row(
        t("ada.idle"),
        t("ada.idleHint"),
        select<Settings["islandIdle"]>(
          ISLAND_IDLE.map((id) => [id, t(`ada.idle.${id}`)] as const),
          s.islandIdle,
          (v) => update((x) => (x.islandIdle = v)),
          { label: t("ada.idle"), fk: "islandIdle", cls: "select-weather" },
        ),
      ),
      row(
        t("ada.hover"),
        t("ada.hoverHint"),
        toggle(s.islandHover, (v) => update((x) => (x.islandHover = v)), { label: t("ada.hover"), fk: "islandHover" }),
      ),
      row(
        t("genel.autoClose"),
        t("genel.autoCloseHint"),
        slider({
          value: s.autoCloseInterval,
          min: 3,
          // The usual range, stretched to a longer hold a file brought in (Rust
          // keeps up to 600 s), so the slider shows what the island uses.
          max: Math.max(120, s.autoCloseInterval),
          step: 1,
          format: (v) => t("unit.sec", { n: v }),
          onChange: (v) => update((x) => (x.autoCloseInterval = v)),
          fk: "autoClose",
          label: t("genel.autoClose"),
          ends: true,
        }),
      ),
      row(
        t("genel.expandOnFinish"),
        t("genel.expandOnFinishHint"),
        toggle(s.expandOnFinish, (v) => update((x) => (x.expandOnFinish = v)), {
          label: t("genel.expandOnFinish"),
          fk: "expandOnFinish",
        }),
      ),
      row(
        t("genel.editTicker"),
        t("genel.editTickerHint"),
        toggle(s.editTicker, (v) => update((x) => (x.editTicker = v)), {
          label: t("genel.editTicker"),
          fk: "editTicker",
        }),
      ),
    ),
    card(
      { title: t("genel.widgets.title"), icon: "widgets" },
      pagesRow(s),
      row(
        t("genel.widgets.media"),
        t("genel.widgets.mediaHint"),
        toggle(s.islandMedia, (v) => update((x) => (x.islandMedia = v)), {
          label: t("genel.widgets.media"),
          fk: "islandMedia",
        }),
      ),
      row(t("genel.widgets.weather"), t("genel.widgets.weatherHint"), weather),
      placeRow(s),
      row(
        t("ada.units"),
        t("ada.unitsHint"),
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
      ),
      row(
        t("genel.widgets.focus"),
        t("genel.widgets.focusHint"),
        slider({
          value: s.focusMinutes,
          // The island's − / + go up to 180 and Rust keeps 5–180: the same range here.
          min: 5,
          max: 180,
          step: 5,
          format: (v) => fmtMinutes(v),
          onChange: (v) => update((x) => (x.focusMinutes = v)),
          fk: "focusMinutes",
          label: t("genel.widgets.focus"),
          ends: true,
        }),
      ),
      row(
        t("ada.focusHush"),
        t("ada.focusHushHint"),
        toggle(s.focusHush, (v) => update((x) => (x.focusHush = v)), { label: t("ada.focusHush"), fk: "focusHush" }),
      ),
    ),
    card(
      { title: t("genel.assistant.title"), icon: "assistant", desc: t("ada.assistantDesc") },
      row(
        t("ada.assistantTo"),
        t("ada.assistantToHint"),
        select<string>(
          ASSISTANT_TARGETS.map(({ id, label }) => [id, label || islandText("as.here")] as const),
          s.assistantTarget,
          (v) => update((x) => (x.assistantTarget = v)),
          { label: t("ada.assistantTo"), fk: "assistantTarget", cls: "select-weather" },
        ),
      ),
      row(
        t("genel.assistant.apps"),
        t("genel.assistant.appsHint"),
        toggle(s.assistantUseApps, (v) => update((x) => (x.assistantUseApps = v)), {
          label: t("genel.assistant.apps"),
          fk: "assistantUseApps",
        }),
      ),
    ),
    card(
      { title: t("genel.sessions"), icon: "sessions" },
      row(
        t("genel.stale"),
        t("genel.staleHint"),
        slider({
          value: s.staleMinutes,
          min: 5,
          // As above: Rust keeps up to a day.
          max: Math.max(240, s.staleMinutes),
          step: 5,
          format: (v) => fmtMinutes(v),
          onChange: (v) => update((x) => (x.staleMinutes = v)),
          fk: "stale",
          label: t("genel.stale"),
          ends: true,
        }),
      ),
    ),
  );
}

export const adaTab: Tab = {
  id: "ada",
  title: () => t("ada.title"),
  subtitle: () => t("ada.subtitle"),
  icon: "island",
  render,
};
