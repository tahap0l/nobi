// Genel: how Nobi stands and what needs the user, at a glance; the language, day
// and night, and startup.

import { mountMascot, type EmbeddedMascot } from "../../baykus/embed";
import type { AuditStats } from "../../core/bridge";
import { wornNow } from "../../core/outfit";
import type { Settings } from "../../core/settings-model";
import { h } from "../../ui/dom";
import { dress, TONES } from "../../ui/tone";
import { api } from "../api";
import { AGENT_PROVIDERS, agentNeedsAttention, cache, ceilingLabel, loadCategories, loadHookStatus } from "../data";
import { localDayStarts } from "../days";
import { t, tn } from "../i18n";
import { icon, type IconName } from "../icons";
import { languageNote, languagePicker } from "../lang";
import { app, go, rerender, rerenderSoon, type Tab, type TabId } from "../nav";
import { settings, update } from "../store";
import { button, card, fmtNum, fmtPct, row, segmented, toggle, type BtnOpts } from "../ui";
import { AGENT_TAB, providerTitle } from "./ajanlar";
import { clockText, noQuietHours } from "./bildirimler";
import { updateOffered } from "./hakkinda";

let week: AuditStats | null = null;
let loading = false;
/** The island is paused: nobody is on watch. */
let paused = false;

async function load() {
  if (loading) return;
  loading = true;
  // The same local-midnight boundaries as History's 7-day range.
  const [, stats, still] = await Promise.all([loadHookStatus(), api.auditStats(7, localDayStarts(7)), api.watchPaused(), loadCategories()]);
  week = stats;
  paused = still ?? false;
  loading = false;
  rerender("genel");
}

/** The island was paused, or is on watch again (`paused`). */
export function watchChanged(now: boolean) {
  paused = now;
  rerenderSoon("genel");
}

// ── How it stands ─────────────────────────────────────────────────────────────

/** Something that needs the user, and the way to it. */
interface Need {
  icon: IconName;
  text: string;
  action: string;
  run: () => void;
  bad?: boolean;
}

/** The other agents that are connected, or were and need a hand. */
const connected = () => AGENT_PROVIDERS.filter((p) => cache.agentStatus[p]?.installed);

function needs(): Need[] {
  const all: Need[] = [];
  const hs = cache.hookStatus;
  if (cache.hookStatusLoaded && hs) {
    const claude = (text: string) =>
      all.push({ icon: "claude", text, action: t("now.show"), run: () => go("claude"), bad: true });
    if (hs.readError) claude(t("now.claudeUnreadable"));
    else if (!hs.hookReady) claude(t("now.claudeRelay"));
    else if (hs.stale) claude(t("now.claudeOld"));
    else if (!hs.installed && app.hooksLost) claude(t("now.claudeLost"));
  }
  const old = AGENT_PROVIDERS.filter(agentNeedsAttention);
  if (old.length)
    all.push({
      icon: "agents",
      text: old.length === 1 ? t("now.agentOld", { agent: providerTitle(old[0]) }) : tn(old.length, "now.agentsOldOne", "now.agentsOldOther"),
      action: t("now.show"),
      run: () => go(AGENT_TAB[old[0]]),
      bad: true,
    });
  const v = updateOffered();
  if (v) all.push({ icon: "download", text: t("now.update", { v }), action: t("now.updateShow"), run: () => go("hakkinda") });
  return all;
}

/** Whose connection works, in a sentence; what is wrong with the others stands below it. */
function company(): string | null {
  const hs = cache.hookStatus;
  const claude = !!hs && hs.installed && hs.hookReady && !hs.stale && !hs.readError;
  const others = connected().filter((p) => !agentNeedsAttention(p)).length;
  if (!claude && !others) return null;
  if (claude) return others ? tn(others, "now.claudeAndOne", "now.claudeAndOther") : t("now.claude");
  return tn(others, "now.agentsOne", "now.agentsOther");
}

/** What came in today, by the history. */
function today(): string {
  const day = week?.days[week.days.length - 1];
  const n = day ? day.allow + day.deny + day.none : 0;
  return n ? tn(n, "now.todayOne", "now.todayOther") : t("now.todayNone");
}

/** The live mascot; kept across redraws, stopped when the tab hides. */
let watch: { host: HTMLElement; mascot: EmbeddedMascot | null } | null = null;

function watcher(s: Settings, mood: "idle" | "approval" | "sleeping"): HTMLElement {
  if (!watch) {
    const host = h("div", { class: "now-canvas" });
    let mascot: EmbeddedMascot | null = null;
    try {
      mascot = mountMascot(host, s.mascotTheme);
      if (mood === "idle") mascot.wave();
    } catch {
      mascot = null; // no canvas here: the words stand alone
    }
    watch = { host, mascot };
  }
  watch.mascot?.setTheme(s.mascotTheme);
  watch.mascot?.setOutfit(wornNow(s.mascotOutfit));
  watch.mascot?.setMood(mood);
  return watch.host;
}

function stopWatch() {
  watch?.mascot?.destroy();
  watch = null;
}

/** The protections that are switched off, in a line; null while all of them are on. */
function switchedOff(s: Settings): string | null {
  const serious = (id: string) => cache.categories?.some((c) => c.id === id && (c.level === "high" || c.level === "critical")) ?? false;
  const categories = s.disabledCategories.filter(serious).length;
  const what = [
    s.brake === "off" ? t("guv.brakeTitle") : null,
    s.inputGuard ? null : t("guv.guardTitle"),
    categories ? tn(categories, "guv.catCountOne", "guv.catCountOther") : null,
  ].filter(Boolean);
  return what.length ? t("now.off", { what: what.join(", ") }) : null;
}

/** Nothing is connected yet: the way to Claude Code and to the others, first the one that is on this computer. */
function firstSteps(act: (label: string, opts: BtnOpts) => HTMLElement): HTMLElement[] {
  const elsewhere = cache.hookStatus?.found === false && AGENT_PROVIDERS.some((p) => cache.agentStatus[p]?.found);
  const claude = act(t("now.connect"), { kind: elsewhere ? "ghost" : "primary", icon: "claude", onClick: () => go("claude") });
  const others = act(t("agents.title"), { kind: elsewhere ? "primary" : "ghost", icon: "agents", onClick: () => go("ajanlar") });
  return elsewhere ? [others, claude] : [claude, others];
}

/** Told, not warned of: it is the user's own choice, or was once. */
function offLine(s: Settings): HTMLElement | null {
  const off = switchedOff(s);
  if (!off) return null;
  return h(
    "p",
    { class: "now-off" },
    icon("guvenlik", 14),
    h("span", { text: off }),
    button(t("now.show"), { kind: "subtle", small: true, fk: "now:off", onClick: () => go("guvenlik") }),
  );
}

function nowCard(s: Settings): HTMLElement {
  const known = cache.hookStatusLoaded;
  const none = known && !!cache.hookStatus && !cache.hookStatus.installed && !connected().length;
  const list = needs();
  const first = none && !list.length;
  const quiet = s.dnd ? t("now.dnd") : null;
  const title = paused
    ? t("now.pausedTitle")
    : first
      ? t("now.firstTitle")
      : list.length
        ? tn(list.length, "now.needsOne", "now.needsOther")
        : t("now.fine");
  const text = paused
    ? t("now.pausedText")
    : first
      ? t("now.firstText")
      : known
        ? [company(), week ? today() : null, quiet].filter(Boolean).join(" ")
        : t("genel.glance.checking");
  const act = (label: string, opts: BtnOpts) => button(label, { fk: `now:${label}`, ...opts });
  return h(
    "section",
    { class: `card now-card${paused ? " resting" : ""}` },
    h("div", { class: "now-light", "aria-hidden": "true" }),
    h(
      "button",
      { type: "button", class: "now-mascot", title: t("now.toMascot"), "aria-label": t("now.toMascot"), "data-fk": "now:mascot", onclick: () => go("maskot") },
      watcher(s, paused ? "sleeping" : list.length ? "approval" : "idle"),
    ),
    h(
      "div",
      { class: "now-text" },
      h("h2", { class: "card-title now-title", text: title }),
      h("p", { class: "now-sub", text }),
      h(
        "div",
        { class: "btn-row" },
        paused ? act(t("now.resume"), { kind: "primary", icon: "play", onClick: () => void api.watchPause(false) }) : null,
        ...(first && !paused ? firstSteps(act) : []),
        !first ? act(t("now.island"), { icon: "island", onClick: () => void api.showIsland() }) : null,
        !first && !paused ? act(t("now.pause"), { kind: "subtle", icon: "pause", onClick: () => void api.watchPause(true) }) : null,
      ),
    ),
    offLine(s),
    list.length
      ? h(
          "ul",
          { class: "now-needs" },
          ...list.map((need, i) =>
            h(
              "li",
              { class: need.bad ? "bad" : undefined },
              h("span", { class: "now-ic" }, icon(need.icon, 17)),
              h("span", { class: "now-need", text: need.text }),
              button(need.action, { small: true, fk: `need:${i}`, onClick: need.run }),
            )),
        )
      : null,
  );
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

function agentsTile(): HTMLElement {
  const there = connected();
  const old = AGENT_PROVIDERS.some(agentNeedsAttention);
  const read = Object.keys(cache.agentStatus).length > 0;
  return tile({
    ic: "agents",
    label: t("agents.title"),
    value: !read ? "…" : there.length ? tn(there.length, "now.tileOne", "now.tileOther") : t("genel.glance.notConnected"),
    sub: !read ? t("genel.glance.checking") : there.length ? there.map(providerTitle).join(", ") : t("now.tileNone"),
    tone: old ? "warn" : there.length ? "ok" : undefined,
    to: "ajanlar",
  });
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
    agentsTile(),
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
  );
}

function render(): HTMLElement {
  const s = settings();
  return h(
    "div",
    { class: "tab-body" },
    nowCard(s),
    glance(),
    lookCard(s),
    card(
      { title: t("genel.startup"), icon: "power" },
      row(
        t("genel.autostart"),
        t("genel.autostartHint"),
        toggle(s.autostart, (v) => update((x) => (x.autostart = v)), { label: t("genel.autostart"), fk: "autostart" }),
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
  onHide: stopWatch,
};
