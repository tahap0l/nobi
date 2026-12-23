// Maskot: who keeps watch and what it wears, and the copy of it that lives on the desktop.

import { mountMascot, type EmbeddedMascot } from "../../baykus/embed";
import type { Activity, OwlEmote, OwlMood } from "../../baykus/owl";
import type { MascotTheme } from "../../core/mascot-theme";
import { wornNow } from "../../core/outfit";
import { BUDDY_ROAM, SEARCHES, type Settings } from "../../core/settings-model";
import { h } from "../../ui/dom";
import { mascotName } from "../../ui/labels";
import { api } from "../api";
import { t, type MsgKey } from "../i18n";
import { mascotPicker } from "../mascot-picker";
import { outfitPicker } from "../outfit-picker";
import { rerender, type Tab } from "../nav";
import { settings, update } from "../store";
import { button, card, fmtClock, fmtPct, row, segmented, select, slider, toast, toggle } from "../ui";

// ── The stage: a live mascot, and a portrait of everyone else ────────────────

/** The animated mascot of the chosen theme; kept across redraws, stopped when the tab hides. */
let stage: { host: HTMLElement; mascot: EmbeddedMascot | null } | null = null;

function liveStage(theme: MascotTheme): HTMLElement {
  if (!stage) {
    const host = h("div", { class: "mascot-stage-canvas" });
    let mascot: EmbeddedMascot | null = null;
    try {
      mascot = mountMascot(host, theme);
      mascot.wave();
    } catch {
      mascot = null; // no canvas here: the portraits below still show every theme
    }
    stage = { host, mascot };
  }
  // An import or another window may have changed the theme since the last redraw.
  stage.mascot?.setTheme(theme);
  stage.mascot?.setOutfit(wornNow(settings().mascotOutfit));
  return stage.host;
}

function stopStage() {
  stage?.mascot?.destroy();
  stage = null;
}

/** What the stage plays, one click after another: caption, mood, and what it does or how it reacts. */
const ACTS: readonly (readonly [caption: MsgKey, mood: OwlMood, extra?: Activity | OwlEmote])[] = [
  ["genel.stage.read", "working", "read"],
  ["genel.stage.write", "working", "write"],
  ["genel.stage.run", "working", "run"],
  ["genel.stage.search", "working", "search"],
  ["genel.stage.web", "working", "web"],
  ["genel.stage.agents", "working", "agents"],
  ["genel.stage.approval", "approval"],
  ["genel.stage.danger", "danger"],
  ["genel.stage.approve", "idle", "approve"],
  ["genel.stage.deny", "idle", "deny"],
  ["genel.stage.finished", "finished"],
];
let acted = 0;

/** The chosen mascot in its light, and everyone else along the edge of it. */
function stageCard(s: Settings): HTMLElement {
  const live = liveStage(s.mascotTheme);
  const act = h("span", { "aria-live": "polite", text: t("genel.stage.tap") });
  /** Plays the next thing a mascot does; the caption says what it stands for. */
  const perform = () => {
    const mascot = stage?.mascot;
    if (!mascot) return;
    const [key, mood, extra] = ACTS[acted++ % ACTS.length];
    const activity = mood === "working" ? (extra as Activity) : null;
    mascot.setMood(mood);
    mascot.setActivity(activity);
    if (!activity && extra) mascot.emote(extra as OwlEmote);
    act.textContent = t(key);
  };
  const name = h("span", { class: "mascot-stage-name", text: mascotName(s.mascotTheme) });
  const trait = h("span", { class: "mascot-stage-trait", text: t(`genel.trait.${s.mascotTheme}`) });
  const picker = mascotPicker({
    fk: "mascotTheme",
    label: t("genel.mascotTheme"),
    onPreview: (theme) => {
      stage?.mascot?.setTheme(theme);
      name.textContent = mascotName(theme);
      trait.textContent = t(`genel.trait.${theme}`);
    },
    onChoose: () => {
      stage?.mascot?.emote("happy");
      // The clothes are shown on whoever wears them.
      rerender("maskot");
    },
  });
  const clothes = outfitPicker(s.mascotTheme, {
    onPreview: (outfit) => stage?.mascot?.setOutfit(outfit),
    onChoose: () => stage?.mascot?.emote("happy"),
  });
  const title = t("genel.mascotStageTitle");
  return h(
    "section",
    { class: "card stage-card" },
    h("h2", { class: "card-title sr-only", text: t("genel.mascotTheme") }),
    h(
      "div",
      { class: "mascot-stage" },
      h("div", { class: "mascot-stage-light", "aria-hidden": "true" }),
      h("button", { type: "button", class: "mascot-stage-play", title, "aria-label": title, onclick: perform }, live),
      h(
        "div",
        { class: "mascot-stage-text" },
        name,
        trait,
        h("button", { type: "button", class: "btn btn-sm mascot-stage-act", title, onclick: perform }, act),
      ),
    ),
    picker,
    clothes,
  );
}

// ── On the desktop ────────────────────────────────────────────────────────────

/** Names that are the same in every language. */
const SEARCH_NAMES: Record<Settings["search"], string> = {
  google: "Google", duckduckgo: "DuckDuckGo", bing: "Bing", yandex: "Yandex", ecosia: "Ecosia", startpage: "Startpage",
};

/** Nowhere to be seen: sent away for a while, or out of sight. Its menu, its shortcut and the mouse do the rest. */
function whereIsIt(s: Settings): HTMLElement {
  if (s.buddyAway === -1 || s.buddyAway * 1000 > Date.now()) {
    const until = s.buddyAway === -1 ? t("genel.buddy.awayCalled") : t("genel.buddy.awayUntil", { at: fmtClock(s.buddyAway * 1000) });
    return row(until, null, button(t("genel.buddy.back"), { small: true, kind: "primary", fk: "buddyBack", onClick: () => void api.buddyAway("back") }));
  }
  return row(
    t("genel.buddy.reset"),
    null,
    button(t("genel.buddy.resetButton"), {
      small: true,
      fk: "buddyReset",
      onClick: () => void api.buddyResetPosition().then(() => toast(t("genel.buddy.resetDone"))),
    }),
  );
}

function deskCard(s: Settings): HTMLElement {
  const flip = toggle(
    s.buddy,
    (v) => {
      update((x) => (x.buddy = v));
      rerender("maskot");
    },
    { label: t("genel.buddy.title"), fk: "buddy" },
  );
  const rows = () => [
    row(
      t("genel.buddy.when"),
      null,
      segmented(
        (["always", "needed"] as const).map((w) => [w, t(`genel.buddy.when.${w}`)] as const),
        s.buddyWhen,
        (v) => update((x) => (x.buddyWhen = v)),
        { label: t("genel.buddy.when"), fk: "buddyWhen" },
      ),
    ),
    row(
      t("genel.buddy.roam"),
      null,
      segmented(
        BUDDY_ROAM.map((r) => [r, t(`genel.buddy.roam.${r}`)] as const),
        s.buddyRoam,
        (v) => update((x) => (x.buddyRoam = v)),
        { label: t("genel.buddy.roam"), fk: "buddyRoam" },
      ),
    ),
    row(
      t("genel.buddy.size"),
      null,
      slider({
        value: s.buddySize,
        min: 60,
        max: 200,
        step: 5,
        format: (v) => fmtPct(v, 100),
        onChange: (v) => {
          void api.tryMascotSize("desktop", v);
          update((x) => (x.buddySize = v));
        },
        fk: "buddySize",
        label: t("genel.buddy.size"),
        ends: true,
      }),
    ),
    row(
      t("asst.click"),
      null,
      toggle(s.buddyClick === "talk", (on) => update((x) => (x.buddyClick = on ? "talk" : "poke")), { label: t("asst.click"), fk: "buddyClick" }),
    ),
    row(
      t("asst.search"),
      null,
      select<Settings["search"]>(
        SEARCHES.map((id) => [id, SEARCH_NAMES[id]] as const),
        s.search,
        (v) => update((x) => (x.search = v)),
        { label: t("asst.search"), fk: "search", cls: "select-weather" },
      ),
    ),
    whereIsIt(s),
  ];
  return card({ title: t("genel.buddy.title"), icon: "mascot", actions: [flip], cls: "switched" }, ...(s.buddy ? rows() : []));
}

function render(): HTMLElement {
  const s = settings();
  return h("div", { class: "tab-body" }, stageCard(s), deskCard(s));
}

export const maskotTab: Tab = {
  id: "maskot",
  title: () => t("maskot.title"),
  subtitle: () => t("maskot.subtitle"),
  icon: "mascot",
  render,
  onHide: stopStage,
};
