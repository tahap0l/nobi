// Maskot: who keeps watch, its voice, its size on the island, and the copy of it
// that lives on the desktop.

import { mountMascot, type EmbeddedMascot } from "../../baykus/embed";
import type { Activity, OwlEmote, OwlMood } from "../../baykus/owl";
import type { MascotTheme } from "../../core/mascot-theme";
import { wornNow } from "../../core/outfit";
import { BUDDY_ROAM, type Settings } from "../../core/settings-model";
import { Speech, speechVoices, type SpeechVoice } from "../../core/speech";
import { getLang, LANGS } from "../../i18n/core";
import { t as islandText } from "../../i18n/island";
import { h } from "../../ui/dom";
import { mascotName } from "../../ui/labels";
import { api } from "../api";
import { t, type MsgKey } from "../i18n";
import { mascotPicker } from "../mascot-picker";
import { outfitPicker } from "../outfit-picker";
import { rerender, rerenderSoon, type Tab } from "../nav";
import { same, settings, update } from "../store";
import { button, card, fmtClock, fmtPct, notice, row, segmented, select, slider, toast, toggle } from "../ui";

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
    h("p", { class: "fine mascot-stage-hint", text: t("genel.mascotThemeHint") }),
  );
}

// ── Its voice ─────────────────────────────────────────────────────────────────

/** The voices that speak the window's language, by that language. Null until the engine has listed them. */
let voices: { lang: string; list: SpeechVoice[] } | null = null;

async function loadVoices() {
  const lang = getLang();
  const list = await speechVoices(lang);
  const was = voices;
  voices = { lang, list };
  if (!same(was, voices)) rerenderSoon("maskot");
}

/** Which voice speaks, and a button that lets it; or how to get one. */
function speechRow(example: string): HTMLElement | null {
  const lang = getLang();
  if (voices?.lang !== lang) {
    void loadVoices();
    return null;
  }
  if (!voices.list.length) return notice("info", t("speech.none", { language: LANGS[lang] }));
  const chosen = settings().speakVoice;
  return row(
    t("speech.voice"),
    null,
    h(
      "div",
      { class: "btn-row" },
      select(
        [["", t("speech.auto")] as const, ...voices.list.map((v) => [v.name, v.name] as const)],
        voices.list.some((v) => v.name === chosen) ? chosen : "",
        (v) => update((x) => (x.speakVoice = v)),
        { fk: "speakVoice", label: t("speech.voice") },
      ),
      button(t("speech.try"), {
        kind: "ghost",
        icon: "play",
        small: true,
        fk: "speakTry",
        onClick: () => {
          Speech.apply(settings(), lang);
          Speech.preview(example);
        },
      }),
    ),
  );
}

/** What it says and how; all of it is silent while Nobi's sounds are off. */
function voiceCard(s: Settings): HTMLElement {
  const example = islandText("toast.approval", { name: "shop-web" });
  return card(
    { title: t("maskot.voice"), icon: "speaker", desc: t("maskot.voiceDesc") },
    s.soundEnabled
      ? null
      : notice(
          "info",
          h("span", { text: t("maskot.voiceOff") }),
          h("div", { class: "notice-actions" }, button(t("maskot.voiceOn"), {
            small: true,
            fk: "voiceOn",
            onClick: () => {
              update((x) => (x.soundEnabled = true));
              rerender("maskot");
            },
          })),
        ),
    row(
        t("sounds.mascot"),
      t("sounds.mascotHint", { mascot: mascotName(s.mascotTheme) }),
      toggle(s.mascotVoice, (v) => update((x) => (x.mascotVoice = v)), {
        label: t("sounds.mascot"),
        fk: "mascotVoice",
        disabled: !s.soundEnabled,
      }),
    ),
    row(
      t("speech.title"),
      t("speech.hint", { example }),
      toggle(
        s.speak,
        (v) => {
          update((x) => (x.speak = v));
          rerender("maskot");
        },
        { label: t("speech.title"), fk: "speak", disabled: !s.soundEnabled },
      ),
    ),
    s.speak && s.soundEnabled ? speechRow(example) : null,
  );
}

/** Hiding the desktop mascot for a while, or, while it is hidden, until when and how to have it back. */
function awayRow(s: Settings): HTMLElement {
  const label = t("genel.buddy.hide");
  const send = (choice: "15" | "60" | "morning" | "called" | "back") => void api.buddyAway(choice);
  if (s.buddyAway === -1 || s.buddyAway * 1000 > Date.now()) {
    const note = s.buddyAway === -1 ? t("genel.buddy.awayCalled") : t("genel.buddy.awayUntil", { at: fmtClock(s.buddyAway * 1000) });
    return row(label, note, button(t("genel.buddy.back"), { small: true, kind: "primary", fk: "buddyBack", onClick: () => send("back") }));
  }
  const choices = (["15", "60", "morning", "called"] as const).map((choice) =>
    button(t(`genel.buddy.hide.${choice}`), { small: true, fk: `buddyHide-${choice}`, onClick: () => send(choice) }));
  return row(label, t("genel.buddy.hideHint"), h("div", { class: "btn-row", role: "group", "aria-label": label }, ...choices));
}

/** Behind the side of the screen, with only its face showing: there and back again. */
function edgeRow(s: Settings): HTMLElement {
  return row(
    t("genel.buddy.edge"),
    t("genel.buddy.edgeHint"),
    toggle(s.buddyEdge !== "", (v) => void api.buddyDo(v ? "edge" : "home"), { label: t("genel.buddy.edge"), fk: "buddyEdge" }),
  );
}

function islandCard(s: Settings): HTMLElement {
  return card(
    { title: t("maskot.onIsland"), icon: "island" },
    row(
      t("genel.islandMascot"),
      t("genel.islandMascotHint"),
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
  );
}

function buddyCard(s: Settings): HTMLElement {
  return card(
    { title: t("genel.buddy.title"), icon: "mascot", desc: t("genel.buddy.desc") },
    row(
      t("genel.buddy.show"),
      t("genel.buddy.showHint"),
      toggle(s.buddy, (v) => update((x) => (x.buddy = v)), { label: t("genel.buddy.show"), fk: "buddy" }),
    ),
    row(
      t("genel.buddy.when"),
      t("genel.buddy.whenHint"),
      segmented(
        (["always", "needed"] as const).map((w) => [w, t(`genel.buddy.when.${w}`)] as const),
        s.buddyWhen,
        (v) => update((x) => (x.buddyWhen = v)),
        { label: t("genel.buddy.when"), fk: "buddyWhen" },
      ),
    ),
    s.buddy ? awayRow(s) : null,
    s.buddy ? edgeRow(s) : null,
    row(
      t("genel.buddy.size"),
      t("genel.buddy.sizeHint"),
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
      t("genel.buddy.roam"),
      t("genel.buddy.roamHint"),
      segmented(
        BUDDY_ROAM.map((r) => [r, t(`genel.buddy.roam.${r}`)] as const),
        s.buddyRoam,
        (v) => update((x) => (x.buddyRoam = v)),
        { label: t("genel.buddy.roam"), fk: "buddyRoam" },
      ),
    ),
    row(
      t("genel.buddy.reset"),
      t("genel.buddy.resetHint"),
      button(t("genel.buddy.resetButton"), {
        small: true,
        fk: "buddyReset",
        onClick: () => {
          void api.buddyResetPosition().then(() => toast(t("genel.buddy.resetDone")));
        },
      }),
    ),
  );
}

function render(): HTMLElement {
  const s = settings();
  return h("div", { class: "tab-body" }, stageCard(s), buddyCard(s), voiceCard(s), islandCard(s));
}

export const maskotTab: Tab = {
  id: "maskot",
  title: () => t("maskot.title"),
  subtitle: () => t("maskot.subtitle"),
  icon: "mascot",
  render,
  onHide: stopStage,
};
