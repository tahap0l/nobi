// Global hook connections of Codex, Cursor and the other agents
// (Gemini CLI, Qwen Code, Copilot CLI, Antigravity, Amp, OpenCode). Each install is shown as a diff,
// backed up and written only after the user confirms it — the same reviewed
// dialog as Claude Code's (review.ts).

import type { AgentHookStatus, AgentProvider } from "../../core/bridge";
import { dateFormat, getPlatform } from "../../i18n/core";
import { h } from "../../ui/dom";
import { lostInMove } from "../agent-state";
import { api, errCode, errText, type HealthReport, type HookPreview } from "../api";
import { AGENT_PROVIDERS, cache } from "../data";
import { t, tn, type MsgKey } from "../i18n";
import { icon, type IconName } from "../icons";
import { app, go, refreshBadges, rerender, rerenderSoon, type Tab, type TabId } from "../nav";
import { reviewDialog } from "../review";
import { button, card, notice, pill, stateNotice } from "../ui";

/** The tab each agent's connection is on. */
export const AGENT_TAB: Record<AgentProvider, TabId> = {
  codex: "chatgpt",
  cursor: "ajanlar",
  gemini: "ajanlar",
  qwen: "ajanlar",
  copilot: "ajanlar",
  antigravity: "ajanlar",
  amp: "ajanlar",
  opencode: "ajanlar",
};

/** A message for the card. Our own wording re-translates; Rust's (`rust`) is dropped on a language switch. */
interface Message {
  ok: boolean;
  text: () => string;
  rust?: boolean;
}

interface ProviderState {
  provider: AgentProvider;
  tab: TabId;
  status: AgentHookStatus | null;
  loaded: boolean;
  testing: boolean;
  /** The last health check; drawn (and so translated) at render time. */
  health: HealthReport | null;
  /** The check itself failed to run. */
  healthFailed: boolean;
  busy: boolean;
  message: Message | null;
  /** Reads of the status in flight: only the newest one lands. */
  seq: number;
}

const fresh = (provider: AgentProvider, tab: TabId): ProviderState => ({
  provider,
  tab,
  status: null,
  loaded: false,
  testing: false,
  health: null,
  healthFailed: false,
  busy: false,
  message: null,
  seq: 0,
});

const desktop = fresh("codex", AGENT_TAB.codex);
/** The cards of the "Other agents" tab, in the order they are drawn. */
const others = AGENT_PROVIDERS.filter((p) => AGENT_TAB[p] === "ajanlar").map((p) => fresh(p, "ajanlar"));

/** What each agent's card says, and the note under it; Codex and Cursor have their own. */
const DESC: Partial<Record<AgentProvider, MsgKey>> = {
  gemini: "agents.geminiDesc",
  qwen: "agents.qwenDesc",
  copilot: "agents.copilotDesc",
  antigravity: "agents.antigravityDesc",
  amp: "agents.ampDesc",
  opencode: "agents.opencodeDesc",
};
const NOTE: Partial<Record<AgentProvider, MsgKey>> = {
  gemini: "agents.geminiNote",
  qwen: "agents.qwenNote",
  copilot: "agents.copilotNote",
  antigravity: "agents.antigravityNote",
  amp: "agents.ampNote",
  opencode: "agents.opencodeNote",
};

/** The file is Nobi's alone (agent_hooks.rs `Shape::Owned`): written whole, deleted on removal. */
const ownsFile = (provider: AgentProvider) => provider === "copilot" || provider === "amp" || provider === "opencode";

/** Where an agent's own questions are answered (hook/src/main.rs `takes_decisions`, `shown_only`). */
function answeredIn(provider: AgentProvider): { label: MsgKey; icon: "check" | "external" | "eye" } {
  if (provider === "antigravity" || provider === "amp") return { label: "agents.pill.showOnly", icon: "eye" };
  if (provider === "gemini") return { label: "agents.pill.ownWindow", icon: "external" };
  return { label: "agents.pill.island", icon: "check" };
}

export function providerTitle(provider: AgentProvider): string {
  const titles: Record<AgentProvider, MsgKey> = {
    codex: "agents.codex",
    cursor: "agents.cursor",
    gemini: "agents.gemini",
    qwen: "agents.qwen",
    copilot: "agents.copilot",
    antigravity: "agents.antigravity",
    amp: "agents.amp",
    opencode: "agents.opencode",
  };
  return t(titles[provider]);
}

/** The icon of the agent's card and tab. */
export function providerIcon(provider: AgentProvider): IconName {
  return provider === "codex" ? "agents" : provider === "cursor" ? "cursor" : "sparkle";
}

/** The title of the tab the agent's connection is on, as the sidebar shows it. */
export function agentTabTitle(provider: AgentProvider): string {
  return (provider === "codex" ? chatgptTab : ajanlarTab).title();
}

/** Not connected, and no sign of it on this computer. */
const nowhere = (status: AgentHookStatus | null) => !!status && !status.installed && status.found === false;

/** What a message or a health report was about: the connection as it was read then. */
function statusKey(s: AgentHookStatus | null): string {
  return s ? JSON.stringify([s.installed, s.stale, s.hookReady, s.events]) : "";
}

/**
 * Reads the connection again. When it changed meanwhile (the hooks were removed
 * with `nobi --remove-hooks`, or edited by hand), the last message and
 * health report describe a connection that is gone: "Connected." next to a
 * "Not connected" pill. They are dropped.
 */
async function refresh(state: ProviderState) {
  const my = ++state.seq;
  const status = await api.agentHooksStatus(state.provider);
  if (my !== state.seq) return;
  if (state.loaded && statusKey(status) !== statusKey(state.status)) {
    state.message = null;
    state.health = null;
    state.healthFailed = false;
  }
  state.status = status;
  state.loaded = true;
  // The sidebar badge follows what was just read (an update, a removal, an edit by hand).
  cache.agentStatus[state.provider] = status;
  refreshBadges();
}

/** The tab is shown: what it says of its agents may be old. It is drawn again only if it was. */
async function reread(states: ProviderState[], tab: TabId) {
  const said = () => JSON.stringify(states.map((s) => [s.loaded, s.status, s.health, s.healthFailed, !!s.message]));
  const was = said();
  await Promise.all(states.map(refresh));
  if (said() !== was) rerenderSoon(tab);
}

function errorMessage(prefix: MsgKey | null, err: unknown): Message {
  const coded = !!errCode(err);
  const text = errText(err);
  return {
    ok: false,
    text: () => `${prefix ? t(prefix) : ""}${coded ? errText(err) : text}`,
    rust: !coded,
  };
}

async function openPreview(state: ProviderState, install: boolean, after?: () => void) {
  if (state.busy) return;
  state.busy = true;
  state.message = null;
  rerender(state.tab);
  let preview: HookPreview;
  try {
    preview = await api.agentHooksPreview(state.provider, install);
  } catch (err) {
    // Clear busy before drawing, or the buttons would come back disabled for good.
    state.busy = false;
    state.message = errorMessage("agents.previewFailed", err);
    rerender(state.tab);
    return;
  }
  state.busy = false;
  rerender(state.tab);
  const update = install && !!state.status?.installed;
  const owned = ownsFile(state.provider);
  reviewDialog({
    title: t(!install ? "agents.reviewRemove" : update ? "agents.reviewUpdate" : "agents.reviewInstall"),
    intro: owned
      ? t(install ? "agents.installOwned" : "agents.removeOwned")
      : install
        ? t("agents.installText")
        : t("agents.removeText"),
    note: install && !update ? (noteOf(state.provider) ?? undefined) : undefined,
    noChange: install ? t("agents.noChange") : t(owned ? "agents.noChangeRemoveOwned" : "agents.noChangeRemove"),
    preview,
    confirmLabel: t(!install ? "agents.confirmRemove" : update ? "agents.confirmUpdate" : "agents.confirmInstall"),
    danger: !install,
    apply: (fingerprint) => api.agentHooksApply(state.provider, install, fingerprint),
    onApplied: async (backup) => {
      // Read the new state first: the message below is about it.
      await refresh(state);
      state.health = null;
      state.healthFailed = false;
      const key: MsgKey = install
        ? backup
          ? "agents.written"
          : "agents.writtenNoBackup"
        : backup
          ? "agents.removed"
          : "agents.removedNoBackup";
      state.message = { ok: true, text: () => t(key, { backup: backup ?? "" }) };
      rerender(state.tab);
      after?.();
    },
    again: () => void openPreview(state, install, after),
  });
}

async function checkHealth(state: ProviderState) {
  state.testing = true;
  state.health = null;
  state.healthFailed = false;
  rerender(state.tab);
  try {
    state.health = await api.hooksHealth(state.provider);
    state.healthFailed = !state.health;
  } finally {
    state.testing = false;
    rerender(state.tab);
  }
}

/** The health check as a ✓/✗ list, like Claude Code's. */
function healthView(state: ProviderState): HTMLElement | null {
  if (state.testing)
    return h("div", { class: "health running" }, h("span", { class: "spinner" }), h("span", { text: t("agents.testing") }));
  if (state.healthFailed) return notice("warn", t("agents.testFailed"));
  const r = state.health;
  if (!r) return null;
  const line = (st: "ok" | "bad" | "note", title: string) =>
    h(
      "li",
      { class: st },
      h("span", { class: "hc-ic" }, icon(st === "ok" ? "check" : st === "bad" ? "cross" : "hakkinda", 14)),
      h("span", { class: "hc-text" }, h("span", { class: "hc-title", text: title })),
    );
  const codex = state.provider === "codex";
  const activity = r.lastEvent;
  const agent = providerTitle(state.provider);
  const at = activity ? dateFormat({ hour: "2-digit", minute: "2-digit" }).format(activity.at) : "";
  const pass =
    r.roundtripMs != null && r.installed && !r.stale && !r.eventsMissing.length && (!codex || !!activity);
  return h(
    "div",
    { class: `health ${pass ? "pass" : "fail"}` },
    h(
      "div",
      { class: "health-head" },
      icon(pass ? "check" : "warn", 16),
      h("strong", { text: pass ? t("claude.health.pass") : t("agents.health.attention") }),
    ),
    h(
      "ul",
      { class: "checklist" },
      line(
        r.roundtripMs != null ? "ok" : "bad",
        r.roundtripMs != null ? t("agents.testRelay", { ms: r.roundtripMs }) : r.error || t("agents.testFailed"),
      ),
      line(
        r.installed && !r.eventsMissing.length ? "ok" : "bad",
        !r.installed
          ? t("agents.statusMissing")
          : r.eventsMissing.length
            ? `${t("claude.health.missing", { list: r.eventsMissing.join(", ") })}.`
            : tn(r.eventsInstalled.length, "agents.health.entriesOkOne", "agents.health.entriesOkOther"),
      ),
      r.stale ? line("bad", t("agents.testUpdate")) : null,
      codex
        ? activity
          ? line("ok", t("agents.testCodexEvent", { event: activity.event, time: at }))
          : line("note", t("agents.testCodexWaiting"))
        : activity
          ? line("ok", t("agents.testLast", { agent, event: activity.event, time: at }))
          : line("note", t(state.status?.found === false ? "agents.testNotHere" : "agents.testNever", { agent })),
    ),
  );
}

const connectButton = (state: ProviderState, small = false) =>
  button(t("agents.install"), {
    kind: nowhere(state.status) ? "ghost" : "primary",
    icon: "download",
    small,
    disabled: state.busy || !state.status?.hookReady,
    fk: `agent:${state.provider}:install`,
    onClick: () => void openPreview(state, true),
  });

const updateButton = (state: ProviderState, small = false) =>
  button(t("agents.update"), {
    kind: small && !state.status?.stale ? "ghost" : "primary",
    icon: "reset",
    small,
    disabled: state.busy || !state.status?.hookReady,
    fk: `agent:${state.provider}:update`,
    onClick: () => void openPreview(state, true),
  });

const healthButton = (state: ProviderState, small = false) =>
  button(t("claude.btn.health"), {
    kind: "ghost",
    icon: "pulse",
    small,
    disabled: state.testing || state.busy || !state.status?.hookReady,
    fk: `agent:${state.provider}:health`,
    onClick: () => void checkHealth(state),
  });

const removeButton = (state: ProviderState, small = false) =>
  button(t("agents.remove"), {
    kind: "subtle",
    icon: "trash",
    small,
    disabled: state.busy,
    fk: `agent:${state.provider}:remove`,
    onClick: () => void openPreview(state, false),
  });

/** Whether it is connected; a file that can't be read says nothing about that either way. */
function connectionPill(state: ProviderState, status: AgentHookStatus): HTMLElement {
  if (status.readError) return pill("bad", t("agents.statusUnreadable"), "warn");
  if (!status.installed) return state.provider === "codex" ? pill("warn", t("agents.statusMissing"), "warn") : pill("muted", t("agents.statusMissing"));
  // Codex runs them once they are trusted there, which can't be seen from here.
  return pill("ok", t(state.provider === "codex" ? "agents.statusInstalled" : "agents.statusOwned"), "check");
}

const relayPill = (status: AgentHookStatus) =>
  pill(
    status.hookReady ? "ok" : "bad",
    status.hookReady ? t("agents.relayReady") : t("agents.relayMissing"),
    status.hookReady ? "check" : "cross",
  );

/** Where the connection is written, and what it hears of. */
function facts(state: ProviderState, status: AgentHookStatus): HTMLElement {
  return h(
    "dl",
    { class: "kv" },
    h("dt", { text: t(ownsFile(state.provider) ? "agents.pathOwned" : "agents.path") }),
    h("dd", {}, h("code", { class: "mono path", text: status.settingsPath })),
    h("dt", { text: t("agents.events") }),
    h("dd", {
      text: status.events.length ? status.events.join(", ") : status.readError ? "—" : t("agents.empty"),
    }),
  );
}

/** What keeps the connection from working, if anything does. */
function troubles(state: ProviderState): (HTMLElement | null)[] {
  const status = state.status;
  return [
    // The old uninstaller (3.0.0's Windows installer ran it) took the entries out.
    lostInMove(status, app.agentsLost.includes(state.provider))
      ? h("div", { class: "lost" }, notice("warn", t("agents.lostInMove")))
      : null,
    state.loaded && !status ? notice("warn", t("agents.readFailed")) : null,
    status?.readError
      ? stateNotice("error", t("agents.unreadable"), " ", h("span", { class: "verbatim", text: status.readError }))
      : null,
    // One "relay missing" is enough as a pill; this says what to do about it.
    status && !status.hookReady ? stateNotice("error", t("err.relayMissing")) : null,
  ];
}

const messageView = (state: ProviderState) =>
  state.message ? notice(state.message.ok ? "ok" : "error", h("span", { class: "verbatim", text: state.message.text() })) : null;

/** ChatGPT's Work and Codex sessions: a page of their own, so all of it is in sight. */
function desktopCard(state: ProviderState): HTMLElement {
  const status = state.status;
  const answered = answeredIn(state.provider);
  return card(
    { title: providerTitle(state.provider), icon: providerIcon(state.provider), desc: t("agents.codexDesc") },
    !state.loaded
      ? notice("info", t("agents.loading"))
      : status
        ? h(
            "div",
            { class: "agent-hook-status" },
            h(
              "div",
              { class: "pill-row" },
              connectionPill(state, status),
              relayPill(status),
              status.stale ? pill("bad", t("agents.pill.stale"), "warn") : null,
              pill("muted", t(answered.label), answered.icon),
            ),
            facts(state, status),
          )
        : null,
    ...troubles(state),
    notice(status?.stale ? "warn" : "info", t(status?.stale ? "agents.codexRepair" : "agents.codexTrust")),
    h(
      "div",
      { class: "btn-row" },
      status?.installed ? updateButton(state) : connectButton(state),
      healthButton(state),
      ...(status?.installed ? [h("span", { class: "spacer" }), removeButton(state)] : []),
    ),
    messageView(state),
    healthView(state),
    h("p", { class: "fine" }, icon("hakkinda", 13), h("span", { text: t("agents.hooksEmpty") })),
  );
}

/** What it is good to know about an agent's connection: said as it is made, and with its details. */
const noteOf = (provider: AgentProvider): string | null =>
  provider === "codex" ? null : t(NOTE[provider] ?? "agents.cursorApproval");

/** Cards whose details are open. */
const opened = new Set<AgentProvider>();

/**
 * One of the other agents: whether it is connected, where it is answered, and
 * one button. The file, the events and what there is to know about it are
 * under "Details"; a card that has more to say takes the whole width.
 */
function agentCard(state: ProviderState): HTMLElement {
  const status = state.status;
  const { provider } = state;
  const open = opened.has(provider);
  const answered = answeredIn(provider);
  const trouble = troubles(state).filter(Boolean);
  const more = [messageView(state), healthView(state)].filter(Boolean);
  const wide = open || trouble.length > 0 || more.length > 0;
  const details = button(t(open ? "agents.less" : "agents.more"), {
    kind: "subtle",
    small: true,
    icon: open ? "up" : "down",
    fk: `agent:${provider}:more`,
    onClick: () => {
      if (!opened.delete(provider)) opened.add(provider);
      rerender(state.tab);
    },
  });
  details.setAttribute("aria-expanded", String(open));
  const el = card(
    { title: providerTitle(provider), icon: providerIcon(provider), desc: t(DESC[provider] ?? "agents.intro") },
    h(
      "div",
      { class: "pill-row" },
      !state.loaded
        ? pill("muted", t("agents.loading"))
        : status
          ? connectionPill(state, status)
          : pill("bad", t("genel.glance.unknown"), "warn"),
      status?.stale ? pill("warn", t("agents.pill.old"), "warn") : null,
      nowhere(status) ? pill("muted", t("agents.pill.nowhere")) : pill("muted", t(answered.label), answered.icon),
    ),
    ...trouble,
    open && status ? facts(state, status) : null,
    open ? notice(provider === "cursor" ? "warn" : "info", noteOf(provider) ?? "") : null,
    h(
      "div",
      { class: "btn-row" },
      status?.installed ? (status.stale || open ? updateButton(state, true) : healthButton(state, true)) : connectButton(state, true),
      open && (status?.stale || status?.installed) ? healthButton(state, true) : null,
      open && status?.installed ? removeButton(state, true) : null,
      h("span", { class: "spacer" }),
      details,
    ),
    ...more,
  );
  // Told apart at a glance by two letters, as elements are: their makers' marks are not ours to show.
  el.querySelector(".card-title .ico")?.replaceWith(
    h("span", { class: "agent-mark", "aria-hidden": "true", text: provider === "copilot" ? "Co" : providerTitle(provider).slice(0, 2) }),
  );
  el.classList.add("agent-card");
  el.classList.toggle("wide", wide);
  el.classList.toggle("there", !!status?.installed);
  return el;
}

/** Codex has the page of ChatGPT's desktop app, which shares its connection: here is the way to it. */
function codexCard(): HTMLElement {
  const { status } = desktop;
  const el = card(
    { title: t("agents.codexCard"), icon: providerIcon("codex"), desc: t("agents.codexHere") },
    h(
      "div",
      { class: "pill-row" },
      !desktop.loaded ? pill("muted", t("agents.loading")) : status ? connectionPill(desktop, status) : pill("bad", t("genel.glance.unknown"), "warn"),
      nowhere(status) ? pill("muted", t("agents.pill.nowhere")) : pill("muted", t(answeredIn("codex").label), answeredIn("codex").icon),
    ),
    h(
      "div",
      { class: "btn-row" },
      button(t(status?.installed ? "agents.codexOpen" : "agents.install"), {
        kind: status?.installed ? "ghost" : "primary",
        icon: status?.installed ? "right" : "download",
        small: true,
        fk: "agent:codex:page",
        onClick: () => go("chatgpt"),
      }),
    ),
  );
  el.querySelector(".card-title .ico")?.replaceWith(h("span", { class: "agent-mark", "aria-hidden": "true", text: "Cx" }));
  el.classList.add("agent-card");
  el.classList.toggle("there", !!status?.installed);
  return el;
}

/** The connected ones first, then those that are on this computer; the rest as they always stand. */
function inOrder(): ProviderState[] {
  const rank = ({ status }: ProviderState) => (status?.installed || status?.readError ? 0 : status?.found ? 1 : 2);
  return [...others].sort((a, b) => rank(a) - rank(b));
}

// ── For the wizard ────────────────────────────────────────────────────────────

/** The agents, Claude Code aside, that are connected or on this computer, as last read. */
export function agentsHere(): { provider: AgentProvider; connected: boolean; ready: boolean }[] {
  return [desktop, ...inOrder()]
    .filter(({ status }) => status?.installed || status?.found)
    .map(({ provider, status }) => ({ provider, connected: !!status?.installed && !status.stale, ready: !!status?.hookReady }));
}

const stateOf = (provider: AgentProvider) => (provider === "codex" ? desktop : (others.find((s) => s.provider === provider) ?? desktop));

export async function readAgents(): Promise<void> {
  await Promise.all([desktop, ...others].map(refresh));
}

/** The reviewed change, asked for from elsewhere; `after` once something came of it. */
export function connectAgent(provider: AgentProvider, after: () => void) {
  void openPreview(stateOf(provider), true, after).then(after);
}

/** What went wrong with it, or right, in the words of its card. */
export const agentMessage = (provider: AgentProvider) => messageView(stateOf(provider));

/** Its health check, and the button that runs it: what the card shows. */
export const agentHealth = (provider: AgentProvider) => healthView(stateOf(provider));

export function tryAgent(provider: AgentProvider, after: () => void) {
  const done = checkHealth(stateOf(provider));
  after();
  void done.then(after);
}

/** The ChatGPT Web bridge: a browser extension plus a native host only Windows can register today. */
function chatGptWebCard(): HTMLElement {
  const windows = getPlatform() === "windows";
  return card(
    { title: t("agents.web.title"), icon: "globe", desc: t("agents.web.desc") },
    windows ? null : notice("info", t("agents.web.windowsOnly")),
    h(
      "div",
      { class: "btn-row" },
      button(t("agents.web.guide"), {
        kind: "ghost",
        icon: "external",
        title: t("agents.web.guideTitle"),
        fk: "chatgpt-web:guide",
        onClick: () => void api.openLocation("chatgpt-web"),
      }),
    ),
  );
}

/**
 * Any other tool: `nobi-hook --agent <name> <Event>` shows its sessions on the
 * island under its own name. Nobi never answers them (hook/src/main.rs
 * `takes_decisions`; pipe.rs `left_to_agent`).
 */
function otherToolCard(): HTMLElement {
  const relay = app.hookPath || "nobi-hook";
  const command = `${/\s/.test(relay) ? `"${relay}"` : relay} --agent my-tool SessionStart`;
  const copyBtn = button(t("common.copy"), {
    kind: "subtle",
    small: true,
    icon: "copy",
    fk: "other-agent:copy",
    onClick: async () => {
      const label = copyBtn.querySelector("span");
      try {
        await navigator.clipboard.writeText(command);
        if (label) label.textContent = t("common.copied");
      } catch {
        if (label) label.textContent = t("common.copyFailed");
      }
    },
  });
  return card(
    { title: t("agents.other.title"), icon: "agents", desc: t("agents.other.desc"), actions: [copyBtn] },
    h("pre", { class: "cmd-snippet", text: command }),
    h("p", { class: "fine", text: t("agents.other.how") }),
  );
}

/** What a button came to, an hour ago or yesterday. */
function forget(states: ProviderState[]): boolean {
  const had = states.filter((s) => s.message || s.health || s.healthFailed);
  for (const s of had) [s.message, s.health, s.healthFailed] = [null, null, false];
  return had.length > 0;
}

function clearRustText(state: ProviderState) {
  // The checklist is drawn from the report in the current language; only Rust's
  // own words (a report's error line, an error message) stay in the old one.
  if (state.health?.error) state.health = null;
  if (state.message?.rust) state.message = null;
}

export const chatgptTab: Tab = {
  id: "chatgpt",
  title: () => "ChatGPT",
  subtitle: () => t("agents.chatgptSubtitle"),
  icon: providerIcon("codex"),
  render: () => h("div", { class: "tab-body" }, desktopCard(desktop), chatGptWebCard()),
  onShow: () => {
    void reread([desktop], "chatgpt");
  },
  onAway: () => forget([desktop]),
  onLang: () => clearRustText(desktop),
};

export const ajanlarTab: Tab = {
  id: "ajanlar",
  title: () => t("agents.title"),
  subtitle: () => t("agents.subtitle"),
  icon: providerIcon("cursor"),
  render: () => h("div", { class: "tab-body" }, h("div", { class: "agent-grid" }, codexCard(), ...inOrder().map(agentCard)), otherToolCard()),
  onShow: () => {
    void reread([desktop, ...others], "ajanlar");
  },
  onAway: () => forget(others),
  onLang: () => others.forEach(clearRustText),
};
