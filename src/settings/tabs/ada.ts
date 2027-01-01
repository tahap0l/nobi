// Ada: where the island lives, how large it is and how it behaves.

import { ISLAND_PLACES, placeOf, shareOf } from "../../core/place";
import { APP_HOW, ISLAND_IDLE, ISLAND_OVER, ISLAND_SIZE, type AppRule, type IslandSpot, type Settings } from "../../core/settings-model";
import { hasSay } from "../../island/way";
import { getLang, getPlatform, isWayland } from "../../i18n/core";
import { h } from "../../ui/dom";
import { api } from "../api";
import { t } from "../i18n";
import { app, rerender, type Tab } from "../nav";
import { ifChanged, settings, update } from "../store";
import { button, card, fmtMinutes, fmtPct, openMenu, rovingRadios, row, segmented, select, slider, toast, toggle } from "../ui";

/** The eight places that have a name, on a small screen; the one it has is lit. Left anywhere else, it lies there as well. */
function placePicker(s: Settings): HTMLElement {
  const wrap = h("div", { class: "spots", role: "radiogroup", "aria-label": t("genel.position") });
  const now = placeOf(s);
  const spots = ISLAND_PLACES.map((place) => {
    const name = t(`place.${place}`);
    const spot = h(
      "button",
      { type: "button", class: `spot at-${place}`, role: "radio", "aria-checked": String(place === now), "aria-label": name, title: name, "data-fk": `spot:${place}` },
      h("span"),
    );
    spot.addEventListener("click", () => {
      for (const other of all) other.setAttribute("aria-checked", String(other === spot));
      left?.remove();
      roving.stops();
      void api.islandPut(place);
    });
    return spot;
  });
  const left = s.islandSpot && !now ? leftThere(s.islandSpot) : null;
  const all = left ? [...spots, left] : spots;
  wrap.append(...all);
  const roving = rovingRadios(wrap, all);
  return wrap;
}

/** Where the user has left it, a place without a name. */
function leftThere(spot: IslandSpot): HTMLButtonElement {
  const name = t("place.left-there");
  const el = h(
    "button",
    { type: "button", class: "spot left-there", role: "radio", "aria-checked": "true", "aria-label": name, title: name, "data-fk": "spot:left-there", "data-cling": spot.cling ?? "" },
    h("span"),
  );
  const [x, y] = shareOf(spot, app.display);
  el.style.setProperty("--x", String(x));
  el.style.setProperty("--y", String(y));
  return el;
}

/** Which display: on one of its own it stays until the user says otherwise. */
function screenPicker(s: Settings): HTMLElement {
  const own = Boolean(s.islandSpot?.on);
  const named = [
    ["primary", t("genel.screen.primary")],
    ["cursor", t("genel.screen.cursor")],
  ] as const;
  return segmented<Settings["screen"] | "own">(
    own ? [...named, ["own", t("genel.screen.own")] as const] : named,
    own ? "own" : s.screen,
    (v) => {
      if (v === "own") return;
      if (own) void api.islandScreen(v);
      else update((x) => (x.screen = v));
    },
    { fk: "screen", label: t("genel.screen") },
  );
}

/** Programs the island behaves otherwise for while they are in front. The same choices stand in its own menu (island_menu.rs). */
function appRules(s: Settings): HTMLElement {
  const choices = [["", t("ada.app.none")], ...APP_HOW.map((how) => [how, t(`ada.app.${how}`)] as const)] as const;
  const change = (app: string, name: string, how: "" | AppRule["how"]) => {
    update((x) => {
      x.islandApps = x.islandApps.filter((rule) => rule.app !== app);
      if (how) x.islandApps.push({ app, name, how });
      x.islandApps.sort((a, b) => a.name.localeCompare(b.name, getLang()));
    });
    rerender("ada");
  };
  const add = button(t("ada.app.add"), { kind: "ghost", icon: "plus", fk: "islandApps" });
  add.setAttribute("aria-haspopup", "menu");
  add.addEventListener("click", () =>
    void api.appsOpen().then((open) => {
      const known = new Set(settings().islandApps.map((rule) => rule.app.toLowerCase()));
      const left = (open ?? []).filter(({ app }) => !known.has(app.toLowerCase()));
      // Begun with the choice one adds a program for: over its window the island would go.
      if (left.length) openMenu(add, left.map(({ app, name }) => ({ label: name, onClick: () => change(app, name, "stay") })), t("ada.app.open"));
      else toast(t("ada.app.nothing"), "info");
    }),
  );
  return card(
    { title: t("ada.apps"), icon: "sessions", actions: [add], cls: s.islandApps.length ? "" : "card-bare" },
    ...s.islandApps.map(({ app, name, how }) =>
      row(name, null, select<"" | AppRule["how"]>(choices, how, (v) => change(app, name, v), { label: name, fk: `app:${app}` }), "app-rule"),
    ),
  );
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
        screenPicker(s),
      ),
    ),
    card(
      { title: t("ada.behaviour"), icon: "sessions" },
      hasSay(s.islandOver, isWayland())
        ? row(
            t("ada.over"),
            null,
            segmented(
              ISLAND_OVER.map((over) => [over, t(`ada.over.${over}`)] as const),
              s.islandOver,
              (v) => {
                update((x) => (x.islandOver = v));
                // The next row is for whoever has the island there while nothing goes on.
                rerender("ada");
              },
              { fk: "islandOver", label: t("ada.over") },
            ),
          )
        : null,
      s.islandOver === "needed"
        ? null
        : row(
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
        t("ada.heads"),
        null,
        toggle(s.projectHeads, (v) => update((x) => (x.projectHeads = v)), { label: t("ada.heads"), fk: "projectHeads" }),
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
    appRules(s),
  );
}

export const adaTab: Tab = {
  id: "ada",
  title: () => t("ada.title"),
  subtitle: () => t("ada.subtitle"),
  icon: "island",
  render,
};
