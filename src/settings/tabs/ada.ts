// Ada: where the island lives, how large it is and how it behaves, and the list of sessions.

import { ISLAND_IDLE, ISLAND_SIZE, type Settings } from "../../core/settings-model";
import { h } from "../../ui/dom";
import { t } from "../i18n";
import type { Tab } from "../nav";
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

function render(): HTMLElement {
  const s = settings();
  const preview = screenPreview(s.position, s.edge);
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
