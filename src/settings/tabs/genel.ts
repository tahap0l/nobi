// Genel: the mascots on their stage, how things stand at a glance, the language
// and the look, the desktop mascot, island widgets, startup, where the island
// lives and how long it stays.

import { mountMascot, type EmbeddedMascot } from "../../baykus/embed";
import type { Activity, OwlEmote, OwlMood } from "../../baykus/owl";
import type { MascotTheme } from "../../core/mascot-theme";
import { cityName, WEATHER_CITIES } from "../../core/island-widgets";
import type { AuditStats } from "../../core/bridge";
import { BUDDY_ROAM, type Settings } from "../../core/settings-model";
import { h } from "../../ui/dom";
import { api } from "../api";
import { cache, ceilingLabel, loadHookStatus } from "../data";
import { localDayStarts } from "../days";
import { mascotName } from "../../ui/labels";
import { dress, TONES } from "../../ui/tone";
import { t, tn, type MsgKey } from "../i18n";
import { icon, type IconName } from "../icons";
import { languageNote, languagePicker } from "../lang";
import { mascotPicker } from "../mascot-picker";
import { app, go, rerender, type Tab, type TabId } from "../nav";
import { settings, update } from "../store";
import { button, card, fmtClock, fmtMinutes, fmtNum, fmtPct, row, segmented, select, slider, toast, toggle } from "../ui";
import { clockText, noQuietHours } from "./bildirimler";

let week: AuditStats | null = null;
let loading = false;

async function load() {
  if (loading) return;
  loading = true;
  // The same local-midnight boundaries as History's 7-day range.
  const [, stats] = await Promise.all([loadHookStatus(), api.auditStats(7, localDayStarts(7))]);
  week = stats;
  loading = false;
  rerender("genel");
}

function tile(o: {
  ic: IconName;
  label: string;
  value: string;
  sub: string;
  tone?: "ok" | "warn" | "bad" | "muted";
  to: TabId;
}): HTMLElement {
  const b = h(
    "button",
    { type: "button", class: `glance${o.tone ? ` tone-${o.tone}` : ""}`, "data-fk": `glance:${o.to}`, title: `${o.label}: ${o.value} · ${o.sub}` },
    h("span", { class: "glance-top" }, icon(o.ic, 15), h("span", { class: "glance-label", text: o.label })),
    h("span", { class: "glance-value", text: o.value }),
    h("span", { class: "glance-sub", text: o.sub }),
  );
  b.addEventListener("click", () => go(o.to));
  return b;
}

function hookTile(): HTMLElement {
  const hs = cache.hookStatus;
  const base = { ic: "claude" as const, label: t("genel.glance.claude"), to: "claude" as const };
  if (!cache.hookStatusLoaded) return tile({ ...base, value: "…", sub: t("genel.glance.checking") });
  if (!hs) return tile({ ...base, value: t("genel.glance.unknown"), sub: t("genel.glance.noStatus"), tone: "muted" });
  if (hs.readError)
    return tile({ ...base, value: t("genel.glance.unknown"), sub: t("genel.glance.unreadable"), tone: "bad" });
  // Entries that point at a relay that isn't there reach nothing (antivirus
  // quarantine, a deleted folder). Before "stale": a reinstall is refused without it.
  if (!hs.hookReady)
    return tile({ ...base, value: t("genel.glance.relayMissing"), sub: t("genel.glance.relayMissingSub"), tone: "bad" });
  if (hs.stale) return tile({ ...base, value: t("genel.glance.reinstall"), sub: t("genel.glance.stale"), tone: "bad" });
  if (hs.installed)
    return tile({
      ...base,
      value: t("genel.glance.connected"),
      sub: tn(hs.events.length, "genel.glance.eventsOne", "genel.glance.eventsOther"),
      tone: "ok",
    });
  if (app.hooksLost)
    return tile({ ...base, value: t("genel.glance.notConnected"), sub: t("genel.glance.lost"), tone: "bad" });
  return tile({ ...base, value: t("genel.glance.notConnected"), sub: t("genel.glance.noHooks"), tone: "warn" });
}

function glance(): HTMLElement {
  const s = settings();
  const activeRules = s.rules.filter((r) => r.enabled).length;
  // Equal ends are no quiet hours at all, as the Notifications tab says.
  const quiet = s.dnd
    ? t("genel.glance.dndOn")
    : s.quietEnabled && noQuietHours(s.quietFrom, s.quietTo)
      ? t("genel.glance.quietNone")
      : s.quietEnabled
        ? t("genel.glance.quietHours", { from: clockText(s.quietFrom), to: clockText(s.quietTo) })
        : s.soundEnabled
          ? t("genel.glance.soundOn", { pct: fmtPct(s.soundVolume, 1) })
          : t("genel.glance.soundOff");
  return h(
    "div",
    { class: "glance-grid", role: "group", "aria-label": t("genel.glance.aria") },
    hookTile(),
    tile({
      ic: "guvenlik",
      label: t("genel.glance.autoAllow"),
      value: ceilingLabel(s.autoAllowMax),
      sub: t("genel.glance.highYou"),
      tone: s.autoAllowMax === "medium" ? "warn" : undefined,
      to: "guvenlik",
    }),
    tile({
      ic: "kurallar",
      label: t("genel.glance.rules"),
      value: tn(activeRules, "genel.glance.rulesOne", "genel.glance.rulesOther"),
      sub: s.projects.length
        ? tn(s.projects.length, "genel.glance.projectsOne", "genel.glance.projectsOther")
        : t("genel.glance.noProjects"),
      to: "kurallar",
    }),
    tile({
      ic: s.dnd ? "moon" : "bildirimler",
      label: t("genel.glance.notifications"),
      value: s.dnd ? t("genel.glance.quiet") : s.toastEnabled ? t("genel.glance.on") : t("genel.glance.off"),
      sub: quiet,
      tone: s.dnd ? "warn" : undefined,
      to: "bildirimler",
    }),
    tile({
      ic: "gecmis",
      label: t("genel.glance.week"),
      value: week ? tn(week.total, "genel.glance.requestsOne", "genel.glance.requestsOther") : "…",
      sub: week
        ? t("genel.glance.weekSub", { d: fmtNum(week.denied), a: fmtNum(week.automatic) })
        : t("genel.glance.loading"),
      to: "gecmis",
    }),
  );
}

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

// ── Mascot theme: a live preview and a portrait per theme ─────────────────────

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
    h("p", { class: "fine mascot-stage-hint", text: t("genel.mascotThemeHint") }),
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

function lookCard(s: Settings): HTMLElement {
  return card(
    { title: t("genel.appearance"), icon: "palette" },
    row(t("genel.langTitle"), t("genel.langDesc"), languagePicker("lang")),
    languageNote(),
    row(
      t("genel.tone"),
      t("genel.toneHint"),
      segmented(
        TONES.map((v) => [v, t(`genel.tone.${v}`)] as const),
        s.tone,
        (v) => {
          update((x) => (x.tone = v));
          dress(settings());
        },
        { fk: "tone", label: t("genel.tone") },
      ),
    ),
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
    stageCard(s),
    glance(),
    lookCard(s),
    card(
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
    ),
    card(
      { title: t("genel.widgets.title"), icon: "widgets" },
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
      { title: t("genel.assistant.title"), icon: "assistant" },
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
      { title: t("genel.startup"), icon: "power" },
      row(
        t("genel.autostart"),
        t("genel.autostartHint"),
        toggle(s.autostart, (v) => update((x) => (x.autostart = v)), { label: t("genel.autostart"), fk: "autostart" }),
      ),
    ),
    card(
      { title: t("genel.island"), icon: "island", desc: t("genel.islandDesc") },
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

export const genelTab: Tab = {
  id: "genel",
  title: () => t("genel.title"),
  subtitle: () => t("genel.subtitle"),
  icon: "genel",
  render,
  onShow: () => void load(),
  onHide: stopStage,
};
