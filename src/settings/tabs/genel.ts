// Genel: how Nobi stands and what needs the user, at a glance; the language, day
// and night, and whether it starts with the computer.

import { mountMascot, type EmbeddedMascot } from "../../baykus/embed";
import type { AuditStats } from "../../core/bridge";
import { wornNow } from "../../core/outfit";
import { choosePurpose, PURPOSES, type Purpose } from "../../core/purpose";
import { SEARCHES, type Settings } from "../../core/settings-model";
import { h } from "../../ui/dom";
import { dress, TONES } from "../../ui/tone";
import { api } from "../api";
import {
  agentNeedsAttention, agentsNeedAttention, cache, ceilingLabel, checks, claudeDiffers, everyAgent, loadCategories, loadHookStatus, outOfReach, tryTheWay,
  wantsAgents,
  watchesNobody,
} from "../data";
import { localDayStarts } from "../days";
import { standing } from "../health";
import { t, tn } from "../i18n";
import { icon, type IconName } from "../icons";
import { languagePicker } from "../lang";
import { app, go, refreshBadges, rerender, rerenderSoon, type Tab, type TabId } from "../nav";
import { settings, update } from "../store";
import { button, card, fmtNum, row, segmented, select, toast, toggle, type BtnOpts } from "../ui";
import { providerTitle } from "./ajanlar";
import { updateOffered } from "./hakkinda";

let week: AuditStats | null = null;
/** It was asked for, whatever came of that. */
let counted = false;
let loading = false;
/** The island is paused: nobody is on watch. */
let paused = false;

async function load() {
  if (loading) return;
  loading = true;
  // The same local-midnight boundaries as History's 7-day range.
  const [, stats, still] = await Promise.all([loadHookStatus(), api.auditStats(7, localDayStarts(7)), api.watchPaused(), loadCategories()]);
  week = stats;
  counted = true;
  paused = still ?? false;
  loading = false;
  rerender("genel");
  if (!(await tryTheWay())) return;
  refreshBadges();
  rerenderSoon("genel");
}

/** Every connection was read. */
const known = () => cache.hookStatusLoaded && everyAgent().every((p) => p in cache.agentStatus);

/** The island was paused, or is on watch again (`paused`). */
export function watchChanged(now: boolean) {
  paused = now;
  rerenderSoon("genel");
}

// ── How it stands ─────────────────────────────────────────────────────────────

/** Something that needs the user, and the way to it, where there is one in Nobi. */
interface Need {
  icon: IconName;
  text: string;
  to?: { action: string; run: () => void };
  bad?: boolean;
}

const everyone = () => ["claude" as const, ...everyAgent()];

/** The other agents that are connected, or were and need a hand. */
const connected = () => everyAgent().filter((p) => cache.agentStatus[p]?.installed);

function needs(): Need[] {
  const all: Need[] = [];
  const nobody = outOfReach();
  if (nobody) all.push({ icon: "agents", text: nobody, bad: true });
  const hs = cache.hookStatus;
  if (cache.hookStatusLoaded && !hs) all.push({ icon: "claude", text: t("agents.readFailed"), to: { action: t("now.show"), run: () => go("ajanlar/claude") }, bad: true });
  if (cache.hookStatusLoaded && hs) {
    const claude = (text: string) =>
      all.push({ icon: "claude", text, to: { action: t("now.show"), run: () => go("ajanlar/claude") }, bad: true });
    if (hs.readError) claude(t("now.claudeUnreadable"));
    else if (!hs.hookReady) claude(t("now.claudeRelay"));
    else if (hs.stale || claudeDiffers()) claude(t("now.claudeOld"));
    else if (!hs.installed && app.hooksLost) claude(t("now.claudeLost"));
  }
  const old = everyAgent().filter(agentNeedsAttention);
  if (old.length)
    all.push({
      icon: "agents",
      text: old.length === 1 ? t("now.agentOld", { agent: providerTitle(old[0]) }) : tn(old.length, "now.agentsOldOne", "now.agentsOldOther"),
      to: { action: t("now.show"), run: () => go(`ajanlar/${old[0]}`) },
      bad: true,
    });
  // What a check found, where none of the above says it already.
  const failed = everyone().find((who) => checks()[who] === false);
  if (failed && !all.length)
    all.push({
      icon: "pulse",
      text: t("now.checkFailed", { agent: failed === "claude" ? t("claude.title") : providerTitle(failed) }),
      to: { action: t("now.show"), run: () => go(`ajanlar/${failed}`) },
      bad: true,
    });
  const v = updateOffered();
  if (v) all.push({ icon: "download", text: t("now.update", { v }), to: { action: t("now.updateShow"), run: () => go("hakkinda") } });
  return all;
}

/** Whose connection works, in a sentence; what is wrong with the others stands below it. */
function company(): string | null {
  if (cache.outOfReach) return null;
  const hs = cache.hookStatus;
  const claude = !!hs && hs.installed && hs.hookReady && !hs.stale && !claudeDiffers() && !hs.readError;
  const others = connected().filter((p) => !agentNeedsAttention(p)).length;
  if (!claude && !others) return null;
  if (claude) return others ? tn(others, "now.claudeAndOne", "now.claudeAndOther") : t("now.claude");
  return tn(others, "now.agentsOne", "now.agentsOther");
}

/** What came in today, by the history; null where that doesn't say. */
function today(s: Settings): string | null {
  if (!week || week.unreadable || !s.auditEnabled) return null;
  const day = week.days[week.days.length - 1];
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
  const list = needs();
  const how = standing({ known: known(), needs: list.length, nobody: watchesNobody(), checks: checks(), wanted: wantsAgents() });
  const first = how === "nobody";
  const quiet = s.dnd ? t("now.dnd") : null;
  const title = paused
    ? t("now.pausedTitle")
    : first
      ? t("now.firstTitle")
      : list.length
        ? tn(list.length, "now.needsOne", "now.needsOther")
        : how === "fine"
          ? t("now.fine")
          : t("genel.glance.checking");
  const text = paused
    ? t("now.pausedText")
    : first
      ? t("now.firstText")
      : [company(), cache.hookStatusLoaded ? today(s) : null, quiet].filter(Boolean).join(" ");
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
        first && !paused ? act(t("now.connect"), { kind: "primary", icon: "agents", onClick: () => go("ajanlar") }) : null,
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
              need.to ? button(need.to.action, { small: true, fk: `need:${i}`, onClick: need.to.run }) : null,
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
    { type: "button", class: `glance${o.tone ? ` tone-${o.tone}` : ""}`, "data-fk": `glance:${o.to}`, title: `${o.label}: ${[o.value, o.sub].filter(Boolean).join(" · ")}` },
    h("span", { class: "glance-top" }, icon(o.ic, 15), h("span", { class: "glance-label", text: o.label })),
    h("span", { class: "glance-value", text: o.value }),
    h("span", { class: "glance-sub", text: o.sub }),
  );
  b.addEventListener("click", () => go(o.to));
  return b;
}

/** Whom Nobi watches, by name. */
function agentsTile(): HTMLElement {
  const claude = cache.hookStatus?.installed ? [t("claude.title")] : [];
  const there = [...claude, ...connected().map(providerTitle)];
  const read = cache.hookStatusLoaded && Object.keys(cache.agentStatus).length > 0;
  return tile({
    ic: "agents",
    label: t("agents.title"),
    value: !read ? "…" : cache.outOfReach ? t("agents.health.attention") : there.length ? tn(there.length, "now.tileOne", "now.tileOther") : t("agents.statusMissing"),
    sub: read ? there.join(", ") : t("genel.glance.checking"),
    tone: agentsNeedAttention() ? "warn" : there.length ? "ok" : undefined,
    to: "ajanlar",
  });
}

/** What the history counts, and where it can't, why. */
function weekTile(s: Settings): HTMLElement {
  const count = week?.total ? tn(week.total, "genel.glance.requestsOne", "genel.glance.requestsOther") : null;
  const broken = counted && (!week || !!week.unreadable);
  const [value, sub] =
    !counted ? ["…", t("genel.glance.loading")]
    : broken ? [count ?? t("genel.glance.unknown"), t("hist.readFailed")]
    : !s.auditEnabled ? [count ?? t("hist.offTitle"), count ? t("hist.offTitle") : ""]
    : [count ?? tn(0, "genel.glance.requestsOne", "genel.glance.requestsOther"), t("genel.glance.weekSub", { d: fmtNum(week?.denied ?? 0), a: fmtNum(week?.automatic ?? 0) })];
  return tile({ ic: "gecmis", label: t("genel.glance.week"), value, sub, tone: broken ? "warn" : undefined, to: "gecmis" });
}

function glance(s: Settings): HTMLElement {
  return h(
    "div",
    { class: "glance-grid", role: "group", "aria-label": t("genel.glance.aria") },
    agentsTile(),
    tile({
      ic: "guvenlik",
      label: t("guv.ceilingTitle"),
      value: ceilingLabel(s.autoAllowMax),
      sub: t("genel.glance.highYou"),
      tone: s.autoAllowMax === "medium" ? "warn" : undefined,
      to: "guvenlik",
    }),
    weekTile(s),
  );
}

/** Names that are the same in every language. */
const SEARCH_NAMES: Record<Settings["search"], string> = {
  google: "Google", duckduckgo: "DuckDuckGo", bing: "Bing", yandex: "Yandex", ecosia: "Ecosia", startpage: "Startpage",
};

function basics(s: Settings): HTMLElement {
  return card(
    {},
    // The globe says it to whoever can't read the language it is in.
    row(h("span", { class: "row-sign" }, icon("globe", 17), t("genel.langTitle")), null, languagePicker("lang")),
    row(
      t("purpose.title"),
      null,
      segmented(
        PURPOSES.map((v) => [v, t(`purpose.${v}`)] as const),
        s.purpose as Purpose,
        (v) => {
          update((x) => choosePurpose(x, v));
          toast(t("purpose.set"));
          rerender("genel");
        },
        { fk: "purpose", label: t("purpose.title") },
      ),
    ),
    row(
      t("genel.tone"),
      s.tone === "clock" ? t("genel.toneClock") : null,
      segmented(
        TONES.map((v) => [v, t(`genel.tone.${v}`)] as const),
        s.tone,
        (v) => {
          update((x) => (x.tone = v));
          dress(settings());
          rerender("genel");
        },
        { fk: "tone", label: t("genel.tone") },
      ),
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
    row(
      t("genel.autostart"),
      null,
      toggle(s.autostart, (v) => update((x) => (x.autostart = v)), { label: t("genel.autostart"), fk: "autostart" }),
    ),
  );
}

function render(): HTMLElement {
  const s = settings();
  return h("div", { class: "tab-body" }, nowCard(s), glance(s), basics(s));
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
