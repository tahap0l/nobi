// Ada: where the island lives and how it behaves, the pages it shows while
// nothing waits, the assistant, and the list of sessions.

import { cityName, WEATHER_CITIES } from "../../core/island-widgets";
import { ISLAND_PAGES, type Settings } from "../../core/settings-model";
import { t as islandText } from "../../i18n/island";
import { h } from "../../ui/dom";
import { ASSISTANT_TARGETS } from "../../ui/assistant-targets";
import { t } from "../i18n";
import { icon } from "../icons";
import { rerender, type Tab } from "../nav";
import { settings, update } from "../store";
import { card, fmtMinutes, row, segmented, select, slider, toggle } from "../ui";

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

/** The pages of the island's dashboard: each shown, or not. */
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

function render(): HTMLElement {
  const s = settings();
  const preview = screenPreview(s.position, s.edge);
  const weather = select<string>(
    [
      ["", t("genel.widgets.off")],
      ...Object.keys(WEATHER_CITIES).map((id): [string, string] => [id, cityName(id)]),
    ],
    s.islandWeatherCity,
    (v) => update((x) => (x.islandWeatherCity = v)),
    { label: t("genel.widgets.weather"), fk: "islandWeatherCity", cls: "select-weather" },
  );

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
