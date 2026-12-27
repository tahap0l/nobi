// The setup ("hosgeldin"): one page, on which the user's agents are connected, each by the same reviewed diff as on
// the page Agents. What Nobi is good for the island has shown before (src/core/first.ts), and it says what comes next.
// Beside the agents stands only what nobody can answer for the user, a row each: their language, who keeps watch, and
// whether to look for new versions. Each has a default that fits, and its own place in Settings. Leaving it, however
// that is done, sets `onboarded`: it never comes back by itself, and About can reopen it.

import { mountMascot, type EmbeddedMascot } from "../baykus/embed";
import { wornNow } from "../core/outfit";
import { choosePurpose, PURPOSES, type Purpose } from "../core/purpose";
import { onLangChange } from "../i18n/core";
import { h } from "../ui/dom";
import { mascotName } from "../ui/labels";
import { isConnected, setupRow, type AgentFace } from "./agent-card";
import { api } from "./api";
import { loadHookStatus, outOfReach } from "./data";
import { t } from "./i18n";
import { appIcon, icon, type IconName } from "./icons";
import { languagePicker } from "./lang";
import { mascotPicker, portrait } from "./mascot-picker";
import { focusPage, go, leaveWindow, rerender } from "./nav";
import { settings, update } from "./store";
import { agentsHere, readAgents } from "./tabs/ajanlar";
import { claudeFace } from "./tabs/claude";
import { button, holdKeyboard, pushLayer, rovingRadios, row, stateNotice, toggle } from "./ui";

const w = {
  overlay: null as HTMLElement | null,
  panel: null as HTMLElement | null,
  /** The window was opened for the setup, and closes with it. */
  alone: false,
  /** The mascots to choose from are open. */
  picking: false,
  /** Agents whose connection has been tried, and those with which something was wrong. */
  tried: new Set<string>(),
  wrong: new Set<string>(),
  /** What a screen reader has heard of them. */
  told: new Map<string, string>(),
  pop: null as (() => void) | null,
  release: null as (() => void) | null,
  unlisten: null as (() => void) | null,
  /**
   * Says aloud what lands while it is open (an agent connected, a check that found something). Outside
   * the panel each paint replaces, so it stays the same live region and what it is given is heard.
   */
  live: null as HTMLElement | null,
  /** The user's own mascot, alive while the setup is open. */
  mascot: null as EmbeddedMascot | null,
  mascotHost: null as HTMLElement | null,
};

/** The setup is on screen. */
export function wizardOpen(): boolean {
  return !!w.overlay;
}

/** `alone`: the island asked for it, and nobody for the page under it. */
export function openWizard(alone = false) {
  w.alone = alone;
  w.overlay?.classList.toggle("alone", alone);
  if (w.overlay) return paint();
  w.picking = false;
  w.tried.clear();
  w.wrong.clear();
  w.told.clear();
  w.panel = h("div", { class: "wz", role: "dialog", "aria-modal": "true" });
  w.live = h("div", { class: "sr-only", role: "status", "aria-live": "polite" });
  w.overlay = h("div", { class: `wz-overlay${alone ? " alone" : ""}` }, w.panel, w.live);
  document.body.append(w.overlay);
  // The settings page behind is inert until the setup closes; Tab stays inside.
  w.release = holdKeyboard(w.overlay);
  w.pop = pushLayer(() => (w.picking ? pick(false) : close()));
  w.unlisten = onLangChange(() => paint());
  // The desktop mascot would stand on the buttons: it comes when this is over.
  void api.welcoming(true);
  paint();
  focusOn("wz:title");
  void lookAround();
  window.addEventListener("focus", lookAround);
}

/** Which agents are here, and connected: asked as it opens, and when the user comes back, as from installing one. */
async function lookAround() {
  await Promise.all([loadHookStatus(), readAgents()]);
  if (w.overlay) paint();
}

/** The window is on the screen again, with the setup still open in it. */
export function wizardIsBack() {
  if (w.overlay) void api.welcoming(true);
}

/** Something it shows has changed: an agent's connection, or whether any of them reaches Nobi. */
export function wizardNews() {
  if (w.overlay) paint();
}

/** The window was closed over it: that is an answer as well. */
export function wizardLeft() {
  w.alone = false;
  close();
}

/** Leaves the setup. `done`: an agent is connected, and the island says what comes next. */
function close(done = false) {
  const { overlay, alone } = w;
  if (!overlay) return;
  update((x) => (x.onboarded = true));
  void api.welcoming(false);
  window.removeEventListener("focus", lookAround);
  w.pop?.();
  w.unlisten?.();
  w.mascot?.destroy();
  w.overlay = w.panel = w.live = w.mascotHost = null;
  w.mascot = null;
  w.pop = w.unlisten = null;
  overlay.classList.toggle("alone", alone);
  overlay.classList.add("leaving");
  window.setTimeout(() => overlay.remove(), alone ? 0 : 160);
  // The page comes back to life, and the focus to where it was before.
  w.release?.();
  w.release = null;
  if (alone) {
    leaveWindow();
    if (done) void api.showIsland();
    return;
  }
  // Opened by itself, nothing had the focus before: it would stay in the overlay
  // that is going. The page's own place takes it instead.
  const now = document.activeElement;
  if (!now || now === document.body || overlay.contains(now)) focusPage();
}

/** Says `text` through the setup's live region; emptied first so the same words are heard again. */
function say(text: string) {
  const { live } = w;
  if (!live) return;
  live.textContent = "";
  requestAnimationFrame(() => {
    if (w.live === live) live.textContent = text;
  });
}

// ── The agents ────────────────────────────────────────────────────────────────

/** Claude Code comes first, unless only others are on this computer. */
function agents(): AgentFace[] {
  const claude = claudeFace();
  const others = agentsHere();
  return claude.status?.found === false && !claude.status.installed ? [...others, claude] : [claude, ...others];
}

/** Connected, an agent is tried at once, the whole way to the island. That is seen only when something is wrong. */
function lookAfter(all: AgentFace[]) {
  for (const a of all.filter((it) => it.loaded)) {
    if (isConnected(a) && !w.tried.has(a.id)) {
      w.tried.add(a.id);
      window.setTimeout(a.test, 0);
    }
    if (a.failed) w.wrong.add(a.id);
    else if (!a.testing) w.wrong.delete(a.id);
    const now = a.failed ? t("claude.health.fail") : isConnected(a) ? t("agents.statusOwned") : "";
    const was = w.told.get(a.id);
    w.told.set(a.id, now);
    if (was === undefined || !now || now === was) continue;
    say(`${a.title}: ${now}`);
    // The button that was pressed for it is gone: the way on takes the keyboard.
    if (!a.failed) focusOn("wz:finish");
  }
}

function agentList(all: AgentFace[]): HTMLElement {
  const nobody = outOfReach();
  const relay = all.some((a) => a.status && !a.status.hookReady);
  // One button stands out: the first agent's, until one is connected and the way on is, or for whoever has none.
  const first = all.some(isConnected) || settings().purpose === "personal" ? undefined : all.find((a) => a.loaded);
  return h(
    "div",
    { class: "wz-card" },
    relay ? stateNotice("error", t("err.relayMissing")) : nobody ? stateNotice("error", nobody) : null,
    h("ul", { class: "wz-agents" }, ...all.map((a) => setupRow(a, a === first, w.wrong.has(a.id)))),
    button(t("wz.done.otherTool"), {
      kind: "subtle",
      small: true,
      fk: "wz:other",
      onClick: () => {
        w.alone = false;
        close();
        go("ajanlar");
      },
    }),
  );
}

// ── What nobody can answer for the user ───────────────────────────────────────

/** The user's mascot, waving hello; one canvas for as long as the setup is open. */
function heroMascot(): HTMLElement {
  if (!w.mascotHost) {
    w.mascotHost = h("div", { class: "wz-mascot", "aria-hidden": "true" });
    try {
      w.mascot = mountMascot(w.mascotHost, settings().mascotTheme);
      w.mascot.setOutfit(wornNow(settings().mascotOutfit));
      w.mascot.wave();
    } catch {
      // No canvas (very old webview): the icon still says hello.
      w.mascotHost.replaceChildren(appIcon(64));
    }
  }
  return w.mascotHost;
}

function pick(open: boolean) {
  w.picking = open;
  paint();
  w.panel?.querySelector(".mascot-gallery")?.scrollIntoView({ block: "nearest" });
}

/** Who keeps watch: one row, and all of them once it is pressed. */
function mascotRows(): (HTMLElement | null)[] {
  const { mascotTheme } = settings();
  const now = h(
    "button",
    { type: "button", class: `wz-pick${w.picking ? " open" : ""}`, "aria-expanded": String(w.picking), "aria-label": `${t("maskot.title")}: ${mascotName(mascotTheme)}`, "data-fk": "wz:mascot" },
    portrait(mascotTheme),
    h("span", { text: mascotName(mascotTheme) }),
    icon("down", 15),
  );
  now.addEventListener("click", () => pick(!w.picking));
  return [
    row(t("maskot.title"), null, now),
    w.picking
      ? mascotPicker({
          fk: "wz-mascot",
          label: t("maskot.title"),
          onPreview: (theme) => w.mascot?.setTheme(theme),
          onChoose: () => {
            w.mascot?.wave();
            paint();
            // The page under it shows the choice too.
            rerender("genel");
          },
        })
      : null,
  ];
}

// ── What it is for ────────────────────────────────────────────────────────────

const SIGNS: Record<Purpose, IconName> = { minimal: "island", personal: "mascot", developer: "agents" };

/** Three ways to use Nobi. Chosen, it is set up for that; the pages under it show it, too. */
function purposes(): HTMLElement {
  const chosen = settings().purpose;
  const all = PURPOSES.map((purpose) => {
    const el = h(
      "button",
      { type: "button", class: `wz-purpose${purpose === chosen ? " on" : ""}`, role: "radio", "aria-checked": String(purpose === chosen), "data-fk": `wz:purpose:${purpose}` },
      icon(SIGNS[purpose], 20),
      h("strong", { text: t(`purpose.${purpose}`) }),
      h("span", { text: t(`purpose.${purpose}.what`) }),
    );
    el.addEventListener("click", () => {
      update((x) => choosePurpose(x, purpose));
      paint();
      rerender("genel");
    });
    return el;
  });
  const group = h("div", { class: "wz-purposes", role: "radiogroup", "aria-label": t("purpose.title") }, ...all);
  rovingRadios(group, all);
  return h("div", { class: "wz-card" }, h("h3", { class: "wz-asks", text: t("purpose.title") }), group);
}

// ── Frame ─────────────────────────────────────────────────────────────────────

const focusOn = (fk: string) => w.panel?.querySelector<HTMLElement>(`[data-fk="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });

function paint() {
  const { panel } = w;
  if (!panel) return;
  const all = agents();
  // Whoever has no agents has nothing to skip.
  const ready = all.some(isConnected) || settings().purpose === "personal";
  const s = settings();
  const body = h(
    "div",
    { class: "wz-body" },
    h(
      "div",
      { class: "wz-hero" },
      heroMascot(),
      h(
        "div",
        {},
        h("h2", { class: "wz-title", id: "wz-title", tabindex: "-1", "data-fk": "wz:title", text: t("wz.connect.title") }),
        h("p", { class: "wz-tagline", text: t("wz.connect.p") }),
      ),
    ),
    purposes(),
    agentList(all),
    h(
      "div",
      { class: "wz-card" },
      row(t("genel.langTitle"), null, languagePicker("wz-lang")),
      ...mascotRows(),
      row(t("about.updateNotify"), null, toggle(s.updateNotify, (on) => update((x) => (x.updateNotify = on)), { label: t("about.updateNotify"), fk: "wz:updateNotify" })),
    ),
  );
  const foot = h(
    "div",
    { class: "wz-foot" },
    ready
      ? button(t("wz.finish"), { kind: "primary", icon: "check", fk: "wz:finish", onClick: () => close(all.some(isConnected)) })
      : button(t("wz.skip"), { kind: "ghost", title: t("wz.skipTitle"), fk: "wz:finish", onClick: () => close() }),
  );
  const shut = button("", { kind: "subtle", small: true, icon: "close", title: t("wz.closeTitle"), fk: "wz:close", onClick: () => close() });
  shut.classList.add("wz-close");

  // A repaint (another language, an agent's connection) keeps the place and the focus: on the same control, or on
  // the title where that one is gone or can't take it. Never on the page behind.
  const focused = document.activeElement;
  const had = panel.contains(focused) ? (focused?.getAttribute("data-fk") ?? "") : null;
  const scroll = panel.querySelector(".wz-body")?.scrollTop ?? 0;
  panel.setAttribute("aria-labelledby", "wz-title");
  panel.replaceChildren(shut, body, foot);
  body.scrollTop = scroll;
  if (had !== null) {
    if (had) focusOn(had);
    if (!panel.contains(document.activeElement)) focusOn("wz:title");
  }
  lookAfter(all);
}
