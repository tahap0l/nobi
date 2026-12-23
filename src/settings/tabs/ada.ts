// Ada: where the island lives, how large it is and how it behaves.

import { ISLAND_IDLE, ISLAND_SIZE, type Settings } from "../../core/settings-model";
import { getPlatform } from "../../i18n/core";
import { h } from "../../ui/dom";
import { api } from "../api";
import { t } from "../i18n";
import type { Tab } from "../nav";
import { ifChanged, settings, update } from "../store";
import { card, fmtMinutes, fmtPct, rovingRadios, row, segmented, select, slider, toggle } from "../ui";

/** The six places it can have, on a small screen; the one it has is lit. */
function placePicker(s: Settings): HTMLElement {
  const wrap = h("div", { class: "spots", role: "radiogroup", "aria-label": t("genel.position") });
  const spots = (["top", "bottom"] as const).flatMap((edge) =>
    (["left", "center", "right"] as const).map((position) => {
      const name = `${t(`genel.edge.${edge}`)} · ${t(`genel.pos.${position}`)}`;
      const on = s.edge === edge && s.position === position;
      const spot = h(
        "button",
        { type: "button", class: `spot ${edge} ${position}`, role: "radio", "aria-checked": String(on), "aria-label": name, title: name, "data-fk": `spot:${edge}:${position}` },
        h("span"),
      );
      spot.addEventListener("click", () => {
        for (const other of spots) other.setAttribute("aria-checked", String(other === spot));
        roving.stops();
        update((x) => {
          x.edge = edge;
          x.position = position;
        });
      });
      return spot;
    }),
  );
  wrap.append(...spots);
  const roving = rovingRadios(wrap, spots);
  return wrap;
}

function render(): HTMLElement {
  const s = settings();
  return h(
    "div",
    { class: "tab-body" },
    card(
      { title: t("ada.place"), icon: "island" },
      row(t("genel.position"), null, placePicker(s)),
      row(
        t("ada.size"),
        null,
        slider({
          value: s.islandSize,
          ...ISLAND_SIZE,
          step: 5,
          format: (v) => fmtPct(v, 100),
          onChange: (v) => update((x) => (x.islandSize = v)),
          fk: "islandSize",
          label: t("ada.size"),
          ends: true,
        }),
      ),
      ifChanged("islandMascotSize", () =>
        row(
          t("genel.islandMascot"),
          null,
          slider({
            value: s.islandMascotSize,
            min: 80,
            max: 130,
            step: 5,
            format: (v) => fmtPct(v, 100),
            onChange: (v) => {
              void api.tryMascotSize("island", v);
              update((x) => (x.islandMascotSize = v));
            },
            fk: "islandMascotSize",
            label: t("genel.islandMascot"),
            ends: true,
          }),
        ),
      ),
      row(
        t("genel.screen"),
        null,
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
    ),
    card(
      { title: t("ada.behaviour"), icon: "sessions" },
      row(
        t("ada.idle"),
        null,
        select<Settings["islandIdle"]>(
          ISLAND_IDLE.map((id) => [id, t(`ada.idle.${id}`)] as const),
          s.islandIdle,
          (v) => update((x) => (x.islandIdle = v)),
          { label: t("ada.idle"), fk: "islandIdle", cls: "select-weather" },
        ),
      ),
      row(
        t("ada.hover"),
        null,
        toggle(s.islandHover, (v) => update((x) => (x.islandHover = v)), { label: t("ada.hover"), fk: "islandHover" }),
      ),
      row(
        t("genel.autoClose"),
        null,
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
        null,
        toggle(s.expandOnFinish, (v) => update((x) => (x.expandOnFinish = v)), { label: t("genel.expandOnFinish"), fk: "expandOnFinish" }),
      ),
      row(
        t("genel.editTicker"),
        null,
        toggle(s.editTicker, (v) => update((x) => (x.editTicker = v)), { label: t("genel.editTicker"), fk: "editTicker" }),
      ),
      row(
        t("genel.stale"),
        null,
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
      getPlatform() === "linux"
        ? null
        : row(t("ada.notShared"), t("ada.notSharedHint"), toggle(s.notShared, (v) => update((x) => (x.notShared = v)), { label: t("ada.notShared"), fk: "notShared" })),
      ifChanged("assistantUseApps", () =>
        row(
          t("genel.assistant.apps"),
          null,
          toggle(s.assistantUseApps, (v) => update((x) => (x.assistantUseApps = v)), { label: t("genel.assistant.apps"), fk: "assistantUseApps" }),
        ),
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
