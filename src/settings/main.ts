// Settings window shell: sidebar navigation, a header that is always closable
// (✕ and Esc), auto-save status, deep links (?tab=…), the UI language, the
// first-run wizard and event sync with Rust.

import "../tones.css";
import "../ui/who.css";
import "../ui/drill.css";
import "../ui/far-mark.css";
import "./settings.css";
import { setPageShown } from "../baykus/embed";
import { IS_TAURI, type HotkeyStatus, type OutOfReach, type QuietReason } from "../core/bridge";
import { DEFAULT_SETTINGS, type Settings } from "../core/settings-model";
import { D, EASE_OUT } from "../core/tempo";
import { guardWebview } from "../core/webview";
import { getPlatform, onLangChange, setPlatform } from "../i18n/core";
import { h } from "../ui/dom";
import "../ui/marks";
import { api, initApi, type SettingsWarning } from "./api";
import { agentsNeedAttention, cache, loadAgentStatuses, loadHookStatus, loadSuggestions, tryTheWay, wantsAgents, watchesNobody } from "./data";
import { loadDeletes } from "./deletes";
import { drillWaits } from "./drill";
import { loadCalendars } from "./calendars";
import { leavePast } from "./past";
import { loadPhone } from "./phone";
import { t, tn } from "./i18n";
import { mindChanged } from "./mind";
import { appIcon, icon } from "./icons";
import { buildLamp } from "./lamp";
import { applyLanguage, initLanguage } from "./lang";
import { followLive } from "./live";
import { followTalk } from "./voice-head";
import { foldedPages } from "../core/purpose";
import { TAB_GROUPS, TAB_IDS, WIZARD_ID, app, placeOf, rerenderSoon, setNav, type Place, type Tab, type TabId } from "./nav";
import { SEARCH_INDEX, searchSettings, type Hit, type Named, type TabText } from "./search";
import {
  applyIncoming,
  flush,
  initSettings,
  onExternalChange,
  onLocalChange,
  onSaved,
  onSaveState,
  same,
  saveError,
  settings,
  type SaveState,
} from "./store";
import { adaTab } from "./tabs/ada";
import { ajanlarTab } from "./tabs/ajanlar";
import { bildirimlerTab } from "./tabs/bildirimler";
import { gecmisTab, historyChanged } from "./tabs/gecmis";
import { genelTab, watchChanged } from "./tabs/genel";
import { guvenlikTab } from "./tabs/guvenlik";
import { followUpdate, hakkindaTab } from "./tabs/hakkinda";
import { kartlarTab } from "./tabs/kartlar";
import { kisayollarTab } from "./tabs/kisayollar";
import { kurallarTab, loadGrants } from "./tabs/kurallar";
import { maskotTab } from "./tabs/maskot";
import { promptsTab, rewriterChanged } from "./tabs/prompts";
import { yapayzekaTab } from "./tabs/yapayzeka";
import { sesliTab } from "./tabs/sesli";
import { dress, onOwnTone } from "../ui/tone";
import { button, closeTopLayer, focusables, hasLayers, installKeyboardTraps, notice, toast } from "./ui";
import { openWizard, wizardIsBack, wizardLeft, wizardNews, wizardOpen } from "./wizard";

const TABS: Record<TabId, Tab> = {
  genel: genelTab,
  maskot: maskotTab,
  yapayzeka: yapayzekaTab,
  ada: adaTab,
  kartlar: kartlarTab,
  ajanlar: ajanlarTab,
  prompts: promptsTab,
  guvenlik: guvenlikTab,
  kurallar: kurallarTab,
  gecmis: gecmisTab,
  bildirimler: bildirimlerTab,
  kisayollar: kisayollarTab,
  sesli: sesliTab,
  hakkinda: hakkindaTab,
};

const LAST_TAB_KEY = "nobi.settings.tab";

/** The page that was open last, whatever it is called today. */
function storedTab(): Place | null {
  try {
    const last = placeOf(localStorage.getItem(LAST_TAB_KEY));
    return last && { tab: last.tab };
  } catch {
    return null;
  }
}

function rememberTab(id: TabId) {
  try {
    localStorage.setItem(LAST_TAB_KEY, id);
  } catch {
    /* storage unavailable: not worth failing over */
  }
}

/** `?tab=` as the page was opened (go() rewrites the URL afterwards). */
const OPENED_WITH = new URLSearchParams(location.search).get("tab");

function initialPlace(): Place {
  return placeOf(OPENED_WITH) ?? storedTab() ?? { tab: "genel" };
}

// ── Shell ─────────────────────────────────────────────────────────────────────

const root = document.getElementById("settings-root")!;
let active: TabId = "genel";

const titleEl = h("h1", { class: "head-title" });
const subEl = h("p", { class: "head-sub" });
const saveEl = h("span", { class: "save-state", role: "status", "aria-live": "polite" });
const content = h("div", { class: "content", id: "content" });
/** Window-wide problems (settings unreadable, saves failing); outside the tab so redraws keep them. */
const alerts = h("div", { class: "content-alerts" });
const inner = h("div", { class: "content-inner" });
/** Read out, never seen: what an action came to (`announce`). Outside the tab, so redraws keep it. */
const live = h("div", { class: "sr-only", role: "status", "aria-live": "polite" });
content.append(alerts, inner, live);
const navButtons = new Map<TabId, { btn: HTMLButtonElement; label: HTMLElement; badge: HTMLElement }>();
/** Search across every tab (search.ts); its results stand in for the tab list while it holds a query. */
const searchIn = h("input", {
  type: "text",
  class: "input",
  spellcheck: "false",
  autocomplete: "off",
  role: "combobox",
  "aria-autocomplete": "list",
  "aria-controls": "search-results",
  "aria-expanded": "false",
  "data-fk": "side-search",
});
const searchClear = h("button", { type: "button", class: "side-search-clear", hidden: true }, icon("close", 13));
/** The shortcut, shown while the field is empty (the clear button takes its place). */
const searchKey = h("kbd", { class: "side-search-key", "aria-hidden": "true" });
const searchBox = h("div", { class: "search side-search" }, icon("search", 15), searchIn, searchKey, searchClear);
const resultsEl = h("div", { class: "search-results", id: "search-results", role: "listbox", hidden: true });
const sideFoot = h("div", { class: "side-foot" });
const navEl = h("nav", { class: "nav" });
const brandSub = h("span");
/** The mascot at the page's head, and its light. */
const lamp = buildLamp();

/** The window was closed over the open tab, which has let go of what it had on show since: its mascot, a shortcut being recorded. */
let leftOpen = false;

function closeWindow() {
  // The window is only hidden: what the visible tab holds open (a folder path
  // being typed, a shortcut being recorded) is settled first, so the save
  // below takes it along. Shown again, it is drawn anew, and its onShow runs as usual.
  TABS[active].onHide?.();
  leftOpen = true;
  void flush();
  void api.closeSettingsWindow();
  if (api.mock) toast(t("shell.previewClose"), "info");
}

/** From this width down the navigation is its icons alone (settings.css): only there a name has to appear by itself. */
const narrow = matchMedia("(max-width: 920px)");

function nameNav() {
  for (const { btn, label } of navButtons.values()) {
    if (narrow.matches) {
      btn.title = label.textContent ?? "";
      btn.setAttribute("aria-label", btn.title);
    } else {
      btn.removeAttribute("title");
      btn.removeAttribute("aria-label");
    }
  }
}

function buildShell() {
  narrow.addEventListener("change", nameNav);
  for (const group of TAB_GROUPS) {
    for (const id of group) {
      const tab = TABS[id];
      const badge = h("span", { class: "nav-badge" });
      const label = h("span", { class: "nav-label" });
      const btn = h("button", { type: "button", class: `nav-item${id === group[0] ? " first" : ""}`, "data-tab": id }, icon(tab.icon, 18), label, badge);
      btn.addEventListener("click", () => go(id));
      navButtons.set(id, { btn, label, badge });
      navEl.append(btn);
    }
  }
  navEl.append(morePages);
  searchIn.addEventListener("input", () => {
    picked = 0;
    paintSearch();
  });
  searchIn.addEventListener("keydown", onSearchKey);
  searchClear.addEventListener("click", () => {
    clearSearch();
    searchIn.focus();
  });

  root.replaceChildren(
    h(
      "div",
      { class: "app" },
      h(
        "aside",
        { class: "side" },
        h(
          "div",
          { class: "brand" },
          appIcon(30),
          h("div", { class: "brand-text" }, h("strong", { text: "Nobi" }), brandSub),
        ),
        searchBox,
        navEl,
        resultsEl,
        sideFoot,
      ),
      h(
        "main",
        { class: "main" },
        lamp.el,
        h(
          "header",
          { class: "head" },
          h("div", { class: "head-text" }, titleEl, subEl),
          saveEl,
        ),
        content,
      ),
    ),
  );
  paintShellTexts();
  paintSideFoot();
}

/** Everything in the shell that has words in it; repainted when the language changes. */
function paintShellTexts() {
  navEl.setAttribute("aria-label", t("shell.navLabel"));
  searchIn.placeholder = t("shell.searchPh");
  searchKey.textContent = getPlatform() === "macos" ? "⌘K" : "Ctrl K";
  searchIn.setAttribute("aria-label", t("shell.searchAria"));
  searchClear.title = t("shell.searchClear");
  searchClear.setAttribute("aria-label", t("shell.searchClear"));
  resultsEl.setAttribute("aria-label", t("shell.searchResults"));
  if (searchIn.value) paintSearch();
  brandSub.textContent = t("shell.settings");
  for (const [id, { label }] of navButtons) label.textContent = TABS[id].title();
  morePages.querySelector(".nav-label")!.textContent = t("shell.allPages");
  nameNav();
  const tab = TABS[active];
  titleEl.textContent = tab.title();
  subEl.textContent = tab.subtitle();
  document.title = t("shell.windowTitle", { tab: tab.title() });
}

// ── Sidebar footer: whether Nobi keeps quiet now ──────────────────────────────

/** What Rust last said about quiet (hours / full screen); DND itself is read from the settings. */
let quiet: QuietReason = null;

function quietNow(): QuietReason {
  // DND is a setting, so it is known here at once — wherever it was switched
  // (the Notifications page, the island, the tray, a hotkey).
  if (settings().dnd) return "dnd";
  return quiet === "dnd" ? null : quiet;
}

/** Why it is quiet, while it is, and the way to the page that says when. */
const quietLine = h("button", { type: "button", class: "side-quiet", "data-fk": "side-quiet", hidden: true });
quietLine.addEventListener("click", () => go("bildirimler"));
const sideMeta = h("div", { class: "side-meta" });
function paintSideFoot() {
  if (!sideFoot.firstChild) sideFoot.append(quietLine, sideMeta);
  const now = quietNow();
  lamp.shows(active, !!now);
  quietLine.hidden = !now;
  if (now) quietLine.replaceChildren(icon("moon", 16), h("span", { text: t(`shell.quiet.${now}`) }));
  sideMeta.textContent = app.version ? `v${app.version}` : "";
}

/** The quiet-related settings Rust last answered for. */
let quietAsked = "";

function quietKey(): string {
  const s = settings();
  return JSON.stringify([s.dnd, s.quietEnabled, s.quietFrom, s.quietTo, s.quietFullscreen, s.quietCall]);
}

async function refreshQuiet() {
  quietAsked = quietKey();
  const next = await api.quietState();
  // Every 30 s: only a change is painted.
  if (next === quiet) return;
  quiet = next;
  paintSideFoot();
}

/** The pages behind "All pages" have been asked for; so they stay as long as the window lives. */
let allPages = false;
const morePages = h("button", { type: "button", class: "nav-item nav-more", "data-fk": "nav-more" }, icon("down", 18), h("span", { class: "nav-label" }));
morePages.addEventListener("click", () => {
  const first = [...navButtons.values()].find(({ btn }) => btn.hidden)?.btn;
  allPages = true;
  foldMenu();
  first?.focus();
});

/** What the user has no use for (core/purpose.ts) isn't in the menu until it is asked for; but the page that is open is, and one with something to say. */
function foldMenu() {
  const folded = allPages ? [] : foldedPages(settings().purpose);
  let rest = false;
  for (const [id, { btn, badge }] of navButtons) {
    btn.hidden = folded.includes(id) && id !== active && !/\b(warn|news)\b/.test(badge.className);
    rest ||= btn.hidden;
  }
  morePages.hidden = !rest;
}

function paintBadges() {
  const s = settings();
  const rules = s.rules.filter((r) => r.enabled).length;
  const kb = navButtons.get("kurallar")?.badge;
  if (kb) {
    const found = cache.suggestions.length;
    kb.textContent = rules ? String(rules) : "";
    kb.className = `nav-badge${rules ? " count" : ""}${found ? " news" : ""}`;
    kb.title = found ? tn(found, "sug.badgeOne", "sug.badgeOther") : "";
  }
  const ab = navButtons.get("ajanlar")?.badge;
  if (ab) {
    const warn = (watchesNobody() && wantsAgents()) || agentsNeedAttention();
    ab.className = `nav-badge${warn ? " warn" : ""}`;
    ab.title = warn ? t("shell.hookWarn") : "";
  }
  const sb = navButtons.get("kisayollar")?.badge;
  if (sb) {
    const taken = cache.shortcuts?.find((it) => it.accel && !it.ok);
    sb.className = `nav-badge${taken ? " warn" : ""}`;
    sb.title = taken ? `${t(`hk.${taken.action}`)}: ${taken.error ?? t("hk.failed")}` : "";
  }
  foldMenu();
}

// ── Save indicator and window-wide problems ───────────────────────────────────

let saveTimer: number | null = null;
let lastSave: SaveState = "idle";
/**
 * settings.json could not be used as it was at start: Rust runs on the defaults,
 * or on every value it could read, and won't save over the file until a restart.
 * Rust's own words (what failed, which values kept their defaults, where the
 * copy is, what to do) are shown under the banner.
 */
let loadError: string | null = null;

function paintSave(s: SaveState) {
  lastSave = s;
  if (saveTimer != null) window.clearTimeout(saveTimer);
  saveEl.className = `save-state ${s}`;
  saveEl.removeAttribute("title");
  saveEl.replaceChildren();
  if (s === "pending" || s === "saving") saveEl.append(h("span", { class: "spinner sm" }), t("common.saving"));
  else if (s === "saved") {
    saveEl.append(icon("check", 14), t("common.saved"));
    saveTimer = window.setTimeout(() => {
      saveEl.className = "save-state idle";
      lastSave = "idle";
    }, 1800);
  } else if (s === "error") {
    saveEl.append(icon("warn", 14), t("common.saveFailed"));
    const why = saveError()?.text();
    if (why) saveEl.title = why;
  }
  paintAlerts();
}

/** What the banners last said: a repaint that changes nothing leaves them, unannounced. */
let alertsKey = "";

/**
 * The banners above the tab: a settings file that couldn't be read, a save that
 * failed (until a save goes through, also while the next one is on its way).
 * They are alerts, so they are put in only when what they say changes: every
 * save state repaints, and each new alert would be read out again.
 */
function paintAlerts() {
  const failed = saveError();
  // An unreadable file is already explained by the first banner.
  const err = failed && !(loadError && failed.code === "settings_unreadable") ? failed : null;
  const errText = err ? err.text() || t("common.saveFailed") : null;
  const key = JSON.stringify([loadError, t("shell.loadErrorTitle"), t("shell.saveErrorTitle"), errText]);
  if (key === alertsKey) return;
  alertsKey = key;
  const items: HTMLElement[] = [];
  if (loadError) {
    items.push(
      notice(
        "error",
        h("strong", { text: t("shell.loadErrorTitle") }),
        " ",
        t("shell.loadErrorText"),
        h("span", { class: "verbatim alert-detail", text: loadError }),
        button(t("shell.loadErrorOpen"), { small: true, icon: "folder", fk: "alert:folder", onClick: () => void api.openLocation("settings") }),
      ),
    );
  }
  // Anything else is shown as Rust said it.
  if (errText !== null) {
    items.push(
      notice(
        "error",
        h("strong", { text: t("shell.saveErrorTitle") }),
        " ",
        h("span", { class: "verbatim", text: errText }),
      ),
    );
  }
  alerts.replaceChildren(...items);
  alerts.hidden = !items.length;
}

const WARNINGS: Record<string, "shell.warn.autostart"> = { autostart_failed: "shell.warn.autostart" };

function showWarning(w: SettingsWarning) {
  const key = WARNINGS[w.code];
  const text = key ? t(key) : w.code;
  toast(w.detail ? `${text} (${w.detail})` : text, "error");
}

// ── Search ────────────────────────────────────────────────────────────────────

let hits: Hit[] = [];
/** The result Enter opens (↑ and ↓ move it). */
let picked = 0;

function tabTexts(): TabText[] {
  return TAB_IDS.map((id) => ({ id, title: TABS[id].title(), subtitle: TABS[id].subtitle() }));
}

/** The risk categories, each with its id for another word: "docker", "force push". */
function categoryNames(): Named[] {
  return (cache.categories ?? []).map(({ id, label }) => ({
    label,
    fk: `cat:${id}`,
    words: `${id.replace(/_/g, " ")}${id === "recursive_delete" ? "; rm -rf" : ""}`,
  }));
}

function paintSearch() {
  const query = searchIn.value;
  const on = query.trim().length > 0;
  searchClear.hidden = !query;
  searchKey.hidden = !!query;
  navEl.hidden = on;
  resultsEl.hidden = !on;
  searchIn.setAttribute("aria-expanded", String(on));
  searchIn.removeAttribute("aria-activedescendant");
  hits = on ? searchSettings(query, tabTexts(), SEARCH_INDEX, { "guv.catTitle": categoryNames() }) : [];
  picked = Math.min(picked, Math.max(0, hits.length - 1));
  if (!on) {
    resultsEl.replaceChildren();
    return;
  }
  if (!hits.length) {
    resultsEl.replaceChildren(h("p", { class: "search-none", role: "status", text: t("shell.searchNone") }));
    return;
  }
  resultsEl.replaceChildren(
    ...hits.map((hit, i) => {
      const main = hit.row ?? hit.card ?? hit.tabTitle;
      const path =
        hit.kind === "tab" ? TABS[hit.tab].subtitle() : hit.kind === "card" || !hit.card ? hit.tabTitle : `${hit.tabTitle} › ${hit.card}`;
      const b = h(
        "button",
        { type: "button", class: "search-hit", role: "option", id: `search-hit-${i}`, tabindex: "-1", title: `${main} — ${path}` },
        icon(TABS[hit.tab].icon, 15),
        h("span", { class: "search-hit-text" }, h("span", { class: "search-hit-main", text: main }), h("span", { class: "search-hit-path", text: path })),
      );
      b.addEventListener("click", () => openHit(hit));
      return b;
    }),
  );
  markPicked();
}

function markPicked() {
  resultsEl.querySelectorAll<HTMLElement>(".search-hit").forEach((b, i) => {
    b.classList.toggle("on", i === picked);
    b.setAttribute("aria-selected", String(i === picked));
    if (i === picked) {
      searchIn.setAttribute("aria-activedescendant", b.id);
      b.scrollIntoView({ block: "nearest" });
    }
  });
}

function clearSearch() {
  searchIn.value = "";
  picked = 0;
  paintSearch();
}

function onSearchKey(e: KeyboardEvent) {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (!hits.length) return;
    e.preventDefault();
    picked = (picked + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length;
    markPicked();
  } else if (e.key === "Enter") {
    e.preventDefault();
    const hit = hits[picked];
    if (hit) openHit(hit);
  } else if (e.key === "Escape" && searchIn.value) {
    // Esc empties the field first; an empty field lets Esc close the window.
    e.preventDefault();
    clearSearch();
  }
}

/** What is looked for on a page: a control or a card by its key, or either by its words. */
type Spot = Pick<Hit, "kind" | "tab" | "card" | "row" | "fk">;

/** The row around a control or a label. */
const ROWS = ".row, .cat-row, .hk-row, .sound-row, .check, .field, .mascot-kind";
/** What a name or a control belongs to: its row, or the button it is on where that stands by itself. */
const around = (el: HTMLElement) => el.closest<HTMLElement>(ROWS) ?? el.closest<HTMLElement>("button");

/** The control a result names; while that isn't drawn, the one that leads to it (`Tab.instead`). */
function controlOf(hit: Spot): HTMLElement | null {
  for (let fk = hit.fk; fk; fk = TABS[hit.tab].instead?.[fk]) {
    const el = inner.querySelector<HTMLElement>(`[data-fk="${CSS.escape(fk)}"]`);
    if (el) return el;
  }
  return null;
}

/** The card or row a result names, on the tab now drawn; null while it isn't there (yet). */
function findTarget(hit: Spot): HTMLElement | null {
  const named = controlOf(hit);
  if (named) return around(named) ?? named;
  const titled = (c: HTMLElement) => (c.dataset.title ?? c.querySelector(".card-title")?.textContent)?.trim() === hit.card;
  const card = hit.card ? [...inner.querySelectorAll<HTMLElement>("section.card")].find(titled) : hit.row ? inner : null;
  if (!card || !hit.row) return card ?? null;
  // A picture to choose, a mascot, says its name to screen readers only.
  const picture = [...card.querySelectorAll<HTMLElement>(".mascot-choice")].find((el) => el.getAttribute("aria-label") === hit.row);
  if (picture) return picture;
  // The innermost element that says exactly the row's label, and the row around it.
  const says = (el: Element) => el.textContent?.trim() === hit.row;
  const label = [...card.querySelectorAll<HTMLElement>("*")].find((el) => says(el) && ![...el.children].some(says));
  return (label && around(label)) ?? label ?? card;
}

/** How long a result's card or row stays lit (`.search-glow`). */
const GLOW_MS = 1800;
/** What was led to last, when, and where that put the keyboard: a redraw of the tab (its data came in) finds it again. */
let jump: { hit: Spot; at: number; on: Element | null } | null = null;

/** Lights `target`, `elapsed` ms into the glow (a redrawn copy carries on, not over). */
function light(target: HTMLElement, elapsed: number) {
  target.classList.remove("search-glow");
  target.style.animationDelay = elapsed ? `-${Math.round(elapsed)}ms` : "";
  void target.offsetWidth;
  target.classList.add("search-glow");
  window.setTimeout(() => target.classList.remove("search-glow"), Math.max(0, GLOW_MS - elapsed));
}

/** Puts what a result names in the middle of the window; a mascot together with the stage that shows it. */
function centre(target: HTMLElement) {
  const stage = target.closest<HTMLElement>(".stage-card");
  stage?.scrollIntoView({ block: "center" });
  target.scrollIntoView({ block: stage ? "nearest" : "center" });
}

/** After a redraw of the visible tab: the glow, if one is still going, moves to the new copy. */
function relight() {
  if (jump && active !== jump.hit.tab) jump = null;
  const elapsed = jump ? performance.now() - jump.at : GLOW_MS;
  const target = jump && elapsed < GLOW_MS ? findTarget(jump.hit) : null;
  if (!target) return;
  // Just jumped to: what came in may have moved it, or folded it away, so it goes back in the middle.
  if (elapsed < 1000) {
    unwrap(target);
    centre(target);
  }
  light(target, elapsed);
}

/** The keyboard goes to what a result names: a row's own control (in half a gallery whose Tab stop is in the other half, its first picture); for a card, its title. */
function keyboardTo(hit: Spot, target: HTMLElement) {
  const own = controlOf(hit);
  const control =
    own && own.tabIndex >= 0 ? own
    : target.tagName === "SECTION" ? null
    : hit.kind === "row"
      ? target.matches("button") ? target : (target.querySelector<HTMLElement>('[aria-pressed="true"]') ?? focusables(target)[0] ?? target.querySelector<HTMLElement>('[role="radio"]'))
      : null;
  const focus = control ?? target.querySelector<HTMLElement>(".card-title") ?? target;
  if (!control) focus.tabIndex = -1;
  focus.focus({ preventScroll: true });
}

/** How long to keep looking for what a tab draws, or can open, once its data is in (History, an agent's details). */
const POINT_TRIES_MS = [0, 120, 300, 700, 1200];

/** Opens what `target` is folded in, if anything. (In a closed `details` it has a size all the same.) */
function unwrap(target: HTMLElement) {
  const fold = target.closest<HTMLDetailsElement>("details:not([open])");
  if (fold) fold.open = true;
  // To be led to "Others" is to see them.
  else if (target.matches('.who-one[aria-expanded="false"]')) target.click();
  else if (!target.getClientRects().length) target.closest<HTMLElement>(".cat-group, .agent-card, .who")?.querySelector<HTMLElement>('[aria-expanded="false"]')?.click();
}

/** Scrolls to what a result names, lights it up for a moment and moves the keyboard there. */
function pointAt(hit: Spot, attempt = 0) {
  if (active !== hit.tab) return;
  unfoldNow();
  const found = findTarget(hit);
  if (found) unwrap(found);
  const next = POINT_TRIES_MS[attempt + 1];
  if (next != null && !found?.getClientRects().length) {
    window.setTimeout(() => pointAt(hit, attempt + 1), next);
    return;
  }
  // Something that can't be shown now: the card it is on.
  const target = found?.getClientRects().length ? found : found?.closest<HTMLElement>("section.card");
  if (!target) return;
  // At once, not smoothly: a tab that redraws once its data is in would stop a
  // smooth scroll half way (relight puts it back in the middle instead).
  centre(target);
  light(target, 0);
  keyboardTo(hit, target);
  jump = { hit, at: performance.now(), on: document.activeElement };
}

function openHit(hit: Hit) {
  clearSearch();
  go(hit.tab);
  if (hit.kind === "tab") navButtons.get(hit.tab)?.btn.focus();
  else pointAt(hit);
}

// ── Routing ───────────────────────────────────────────────────────────────────

/**
 * A hand is on something in the tab: a slider being dragged, a list that is
 * open, a button held down. A redraw would put a new one in its place and the
 * drag would end there (a slider stuck half way: the settings it had just
 * saved had come back with something else changed), so it waits until the hand
 * is off.
 */
let handOn: HTMLElement | null = null;
let redrawOwed = false;
/** A list that was opened and closed again with nothing chosen says so to nobody: it is let go of after this long. */
const LIST_OPEN_MS = 8_000;

function handOff() {
  if (!handOn) return;
  handOn = null;
  if (!redrawOwed) return;
  redrawOwed = false;
  // After the click or the change that letting go brings.
  window.setTimeout(() => rerenderActive(), 0);
}

content.addEventListener(
  "pointerdown",
  (e) => {
    if (e.button !== 0 || !(e.target instanceof HTMLElement)) return;
    const control = e.target.closest<HTMLElement>("input, select, textarea, button, [role=slider], [role=switch]");
    if (!control) return;
    handOn = control;
    if (control instanceof HTMLSelectElement) window.setTimeout(() => handOn === control && handOff(), LIST_OPEN_MS);
  },
  true,
);
for (const name of ["pointerup", "pointercancel", "blur"] as const) {
  window.addEventListener(
    name,
    () => {
      // A list stays open after the press that opened it: until something is chosen in it, or it is left.
      if (!(handOn instanceof HTMLSelectElement) || name === "blur") handOff();
    },
    true,
  );
}
content.addEventListener("change", handOff, true);
content.addEventListener("focusout", (e) => e.target === handOn && handOff(), true);

function rerenderActive() {
  if (handOn?.isConnected) {
    redrawOwed = true;
    return;
  }
  const scroll = content.scrollTop;
  const focused = document.activeElement as HTMLElement | null;
  // Only the keyboard inside the tab is put back: the sidebar, the header, a
  // dialog over the page and <body> keep what they have.
  const inside = !!focused && focused !== inner && inner.contains(focused);
  const index = inside ? focusables(inner).indexOf(focused) : -1;
  const fk = inside ? focused.getAttribute("data-fk") : null;
  // It hasn't moved since a result put it there.
  const jumped = inside && jump?.on === focused;
  let sel: [number | null, number | null] | null = null;
  if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) {
    try {
      sel = [focused.selectionStart, focused.selectionEnd];
    } catch {
      sel = null;
    }
  }
  inner.replaceChildren(pageOf(active));
  // Further down, the cards above have to have their heights for the place to be the same.
  if (scroll === 0 && !inside) unfold();
  else later = [];
  content.scrollTop = scroll;
  relight();
  if (fk) {
    const el = inner.querySelector<HTMLElement>(`[data-fk="${CSS.escape(fk)}"]`);
    if (el) {
      el.focus({ preventScroll: true });
      if (sel && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && sel[0] != null) {
        try {
          el.setSelectionRange(sel[0], sel[1] ?? sel[0]);
        } catch {
          /* type=time etc. have no selection */
        }
      }
    }
  }
  if (inside && !inner.contains(document.activeElement)) {
    // The control is gone, has no key, or can't take the keyboard now (a
    // button that disabled itself): whatever stands in its place does. Never the
    // page's first control for want of a place: a press of Space would switch it.
    const target = jumped && jump ? findTarget(jump.hit) : null;
    if (target) keyboardTo(jump!.hit, target);
    else if (index >= 0) {
      const all = focusables(inner);
      all[Math.min(index, all.length - 1)]?.focus({ preventScroll: true });
    }
  }
  if (jumped && jump) jump.on = document.activeElement;
  paintBadges();
}

/** One page that can't be drawn says why in its own place; the others, and the window itself, go on. */
function pageOf(id: TabId): HTMLElement {
  try {
    return TABS[id].render();
  } catch (err) {
    console.error(`settings: ${id}`, err);
    return h("div", { class: "tab-body" }, notice("warn", h("span", { text: err instanceof Error ? err.message : String(err) })));
  }
}

/** The cards of the tab that are not laid out yet, first one next. */
let later: HTMLElement[] = [];

/**
 * A long tab opens as fast as a short one: what lies further down than one can
 * see is laid out after the tab is on the screen, a card at a time.
 */
function unfold() {
  later = [...inner.querySelectorAll<HTMLElement>(".card")].slice(FIRST_CARDS);
  for (const card of later) card.classList.add("later");
  const mine = later;
  const next = () => {
    if (mine !== later) return;
    later.shift()?.classList.remove("later");
    if (later.length) requestAnimationFrame(next);
  };
  if (later.length) requestAnimationFrame(() => requestAnimationFrame(next));
}

/** Somebody wants to go further down now: all of it is laid out. */
function unfoldNow() {
  for (const card of later) card.classList.remove("later");
  later = [];
}
content.addEventListener("wheel", unfoldNow, { passive: true });

/** So many cards fill the window at its usual size. */
const FIRST_CARDS = 3;

const stillMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/** A short entrance when a tab is opened. Redraws of the same tab never replay it. */
function enter() {
  if (stillMotion.matches || typeof inner.animate !== "function") return;
  inner.getAnimations?.().forEach((a) => a.cancel());
  inner.animate(
    [
      { opacity: 0, transform: "translateY(6px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: D.move, easing: EASE_OUT },
  );
}

function go(id: TabId) {
  if (id !== active) TABS[active].onHide?.();
  active = id;
  rememberTab(id);
  lamp.shows(id, !!quietNow());
  // Another tab is a new page: nothing of the old one is owed a redraw.
  handOn = null;
  redrawOwed = false;
  for (const [tid, { btn }] of navButtons) {
    btn.classList.toggle("on", tid === id);
    if (tid === id) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  }
  paintShellTexts();
  try {
    const url = new URL(location.href);
    url.searchParams.set("tab", id);
    history.replaceState(null, "", url);
  } catch {
    /* not critical */
  }
  inner.replaceChildren(pageOf(id));
  unfold();
  content.scrollTop = 0;
  enter();
  paintBadges();
  TABS[id].onShow?.();
}

/** A page, and what is meant on it. */
function goTo({ tab, fk }: Place) {
  go(tab);
  if (!fk) return;
  TABS[tab].meant?.(fk);
  pointAt({ kind: "row", tab, fk });
}

/** `settings-tab` payloads: where to go (`placeOf`), or the wizard. */
function openTarget(target: string) {
  if (target === WIZARD_ID) {
    // The island asked for it (src/ui/first-view.ts), and the window comes once it stands.
    openWizard(true);
    void api.settingsReady(true);
    return;
  }
  const place = placeOf(target);
  if (place) goTo(place);
}

// ── Keys ──────────────────────────────────────────────────────────────────────

window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented) return;
  e.preventDefault();
  if (closeTopLayer()) return;
  closeWindow();
});

// Ctrl+K or Ctrl+F (⌘ on a Mac) goes to the search field, unless a dialog is open.
window.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
  if (e.key.toLowerCase() !== "k" && e.key.toLowerCase() !== "f") return;
  if (hasLayers() || wizardOpen()) return;
  e.preventDefault();
  searchIn.focus();
  searchIn.select();
});

// Ctrl+1…9 opens the first nine tabs, Ctrl+0 the last one (About).
window.addEventListener("keydown", (e) => {
  if (!e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;
  if (!/^[0-9]$/.test(e.key)) return;
  const n = e.key === "0" ? TAB_IDS.length : Number(e.key);
  if (n <= TAB_IDS.length) {
    e.preventDefault();
    go(TAB_IDS[n - 1]);
  }
});

// The window is a page in a webview: a reload would only throw away what
// is on screen, so the reload keys do nothing and the webview's own right-click
// menu (Reload, Back…) stays shut — the island's guard, shared. Only in the app:
// the browser preview keeps F5.
//
// The menu is kept where text is typed, for copy and paste. guardWebview also
// spares every <input> and <select>; here a checkbox, a slider or a list has
// nothing to copy or paste, so it gets no menu either.
const TYPED_INPUTS = new Set(["text", "search", "url", "email", "password", "number", "tel"]);

function typesText(target: EventTarget | null): boolean {
  const el = target instanceof Element ? target.closest("input, textarea, [contenteditable]") : null;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return TYPED_INPUTS.has(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
}

if (IS_TAURI) {
  guardWebview();
  document.addEventListener("contextmenu", (e) => {
    if (!typesText(e.target)) e.preventDefault();
  });
}

// ── Start ─────────────────────────────────────────────────────────────────────

/**
 * Whether the window is on screen: Rust's word (`settings-visible`, and the
 * answer at start) or the page's own `visibilitychange`, whichever comes first.
 * WebView2 goes on calling a hidden window visible, so Rust's word is what
 * stops the live mascots there.
 */
let shown = true;
/** The settings are here, and the page stands. */
let begun = false;

function setShown(next: boolean) {
  if (next === shown) return;
  shown = next;
  setPageShown(next);
  if (!next) {
    // Hidden from elsewhere (the tray, the title bar, minimised): save what is
    // saved, but leave the tab as it is. A hidden window keeps its fields, so
    // a folder path half typed is still there, unsaved, when it comes back:
    // minimising to look up the rest of the path must not trust "C:\Users\".
    // Esc and the Close button (closeWindow) do settle it.
    void flush();
    const forgotten = TAB_IDS.filter((id) => TABS[id].onAway?.());
    if (forgotten.includes(active)) rerenderActive();
    return;
  }
  // The window is hidden, not closed: refresh what may have changed meanwhile.
  if (begun && !settings().onboarded && !wizardOpen()) openWizard();
  wizardIsBack();
  void refreshQuiet();
  void loadHookStatus().then(paintBadges);
  void agentsRead();
  void api.outOfReach().then(reachIs);
  void loadSuggestions().then(paintBadges);
  if (leftOpen) rerenderActive();
  leftOpen = false;
  TABS[active].onShow?.();
}

/** The other agents' connections, for the badges and for General, which counts them. */
async function agentsRead() {
  const was = JSON.stringify(cache.agentStatus);
  await loadAgentStatuses();
  paintBadges();
  if (JSON.stringify(cache.agentStatus) !== was) rerenderSoon("genel");
  if (!(await tryTheWay())) return;
  paintBadges();
  rerenderSoon("genel");
}

/** Whether the agents reach Nobi, as Rust says it. */
function reachIs(now: OutOfReach | null) {
  if (same(cache.outOfReach, now)) return;
  cache.outOfReach = now;
  paintBadges();
  rerenderSoon("genel");
  rerenderSoon("ajanlar");
  wizardNews();
}

/** What became of the shortcuts, as Rust says it. */
function hotkeysAre(now: HotkeyStatus[] | null) {
  if (same(cache.shortcuts, now)) return;
  cache.shortcuts = now;
  paintBadges();
  rerenderSoon("kisayollar");
  wizardNews();
}

/** Who answers, or an account, was changed elsewhere: two pages name the one. */
function otherMind() {
  mindChanged();
  rewriterChanged();
}

async function start() {
  await initApi();
  // Made hidden, and possibly shown before this page listened: ask, before
  // anything animates.
  let told = false;
  await api.onEvent<boolean>("settings-visible", (visible) => {
    told = true;
    // Rust says so of a window that was closed, never of one that is only minimised.
    if (!visible) {
      wizardLeft();
      if (leavePast() && active === "gecmis") rerenderActive();
    }
    setShown(visible);
  });
  const visible = await api.settingsVisible();
  if (!told) {
    shown = visible ?? document.visibilityState === "visible";
    setPageShown(shown);
  }
  const boot = await api.boot();
  initSettings(boot?.settings ?? DEFAULT_SETTINGS);
  onOwnTone((own) => void api.settingsTone(own));
  dress(settings());
  app.version = boot?.version ?? "";
  app.hookPath = boot?.hookPath ?? "";
  app.systemLang = boot?.systemLang ?? "en";
  app.hooksLost = boot?.hooksLost ?? false;
  app.agentsLost = boot?.agentsLost ?? [];
  app.fullscreenSupported = boot?.fullscreenSupported ?? true;
  app.callSupported = boot?.callSupported ?? true;
  app.display = boot?.screen ?? app.display;
  loadError = boot?.settingsLoadError ?? null;
  if (boot?.platform) setPlatform(boot.platform, boot.wayland);
  // Rust says whether the island may approve a hold; a build that doesn't say
  // goes by the platform. The Linux wording (`key@linux`) says the same.
  app.holdApprovals = boot?.holdApprovals ?? getPlatform() !== "linux";
  await initLanguage(app.systemLang);

  installKeyboardTraps();
  setNav({
    rerender: rerenderActive,
    changed: wizardNews,
    leave: closeWindow,
    go: goTo,
    current: () => active,
    badges: paintBadges,
    focusPage: () => navButtons.get(active)?.btn.focus({ preventScroll: true }),
    // Emptied first, so the same words twice in a row are heard twice.
    announce: (text) => {
      live.textContent = "";
      requestAnimationFrame(() => (live.textContent = text));
    },
  });
  buildShell();
  onSaveState(paintSave);
  onExternalChange(() => {
    dress(settings());
    // An import, a reset or another window may have changed the language too.
    void applyLanguage();
    paintSideFoot();
    rerenderActive();
  });
  // DND switched anywhere in this window (the Notifications tab too) shows in
  // the footer at once; Rust's word on quiet hours follows once the save lands.
  let dnd = settings().dnd;
  onLocalChange(() => {
    if (settings().dnd === dnd) return;
    dnd = settings().dnd;
    paintSideFoot();
  });
  onSaved(() => {
    if (quietKey() !== quietAsked) void refreshQuiet();
  });
  onLangChange(() => {
    // Rust localises labels, notes and errors by the same setting: drop what it
    // sent in the old language, repaint, and let the visible tab refetch.
    cache.categories = null;
    for (const tab of Object.values(TABS)) tab.onLang?.();
    paintShellTexts();
    paintSideFoot();
    paintSave(lastSave);
    rerenderActive();
    TABS[active].onShow?.();
  });

  goTo(initialPlace());
  paintAlerts();
  void loadHookStatus().then(paintBadges);
  void agentsRead();
  // Asked once this page would hear of a change.
  void api.onEvent<OutOfReach | null>("out-of-reach", reachIs).then(() => api.outOfReach()).then(reachIs);
  void api.onEvent<HotkeyStatus[]>("hotkeys-changed", hotkeysAre).then(() => api.hotkeysStatus()).then(hotkeysAre);
  void loadSuggestions().then(paintBadges);
  void refreshQuiet();

  begun = true;
  // A page made out of sight, for whoever may come, has the setup once somebody does (`setShown`).
  if (OPENED_WITH === WIZARD_ID) openWizard(true);
  else if (shown && !settings().onboarded) openWizard();

  void api.onEvent<Settings>("settings-changed", (s) => {
    const { dnd: before, mind, mindModels } = settings();
    applyIncoming(s);
    // Somebody else was chosen in the mascot's bubble, or another model came with settings from elsewhere.
    if (settings().mind !== mind || !same(settings().mindModels, mindModels)) otherMind();
    // DND from the island, the tray or a hotkey: the footer follows at once.
    if (settings().dnd !== before) {
      dnd = settings().dnd;
      paintSideFoot();
      void refreshQuiet();
    }
  });
  void api.onEvent<SettingsWarning>("settings-warning", showWarning);
  void api.onEvent<null>("history-changed", () => historyChanged());
  void api.onEvent<null>("undo-changed", () => void loadDeletes());
  void api.onEvent<null>("grants-changed", () => void loadGrants());
  // A real request waits on the island: the drill steps aside for it.
  void api.onEvent<boolean>("request-waits", drillWaits);
  void api.onEvent<boolean>("paused", watchChanged);
  void followLive();
  void followTalk();
  void api.onEvent<null>("phone-changed", () => void loadPhone());
  void api.onEvent<null>("calendars-changed", () => void loadCalendars());
  void api.onEvent<null>("chatgpt-changed", () => otherMind());
  void followUpdate();
  // Rust sends a plain id whenever the (already created, hidden) window is opened
  // for something specific: a tab, or "hosgeldin" for the wizard. Unknown ids are ignored.
  await api.onEvent<string>("settings-tab", (target) => openTarget(target));
  // A window that was made because somebody wants to see it is shown now.
  void api.settingsReady(wizardOpen());

  document.addEventListener("visibilitychange", () => setShown(document.visibilityState === "visible"));
  window.setInterval(() => {
    if (shown) void refreshQuiet();
  }, 30_000);
}

void start();
