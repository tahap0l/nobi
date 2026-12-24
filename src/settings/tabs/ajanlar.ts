// Every agent on one page, each on a card of its own shape (agent-card.ts): Claude Code
// first (claude.ts), then Codex, Cursor and the others, the connected ones before the
// rest. Each connection is shown as a diff, backed up and written only after the user
// confirms it (review.ts).

import type { AgentHookStatus, AgentProvider } from "../../core/bridge";
import { dateFormat, getPlatform } from "../../i18n/core";
import { h } from "../../ui/dom";
import { agentCard, agentMark, agentRow, nowhere, type AgentFace, type Answered } from "../agent-card";
import { AGENT_PROVIDERS, lostInMove } from "../agent-state";
import { api, errCode, errText, type HealthReport, type HookPreview } from "../api";
import { cache, outOfReach } from "../data";
import { t, tn, type MsgKey } from "../i18n";
import { icon } from "../icons";
import { app, refreshBadges, rerender, rerenderSoon, type Tab } from "../nav";
import { reviewDialog } from "../review";
import { button, card, fold, notice, pill, stateNotice } from "../ui";
import { claudeCard, claudeLang, claudeShown, forgetClaude } from "./claude";

/** A message for the card. Our own wording re-translates; Rust's (`rust`) is dropped on a language switch. */
interface Message {
  ok: boolean;
  text: () => string;
  rust?: boolean;
}

interface ProviderState {
  provider: AgentProvider;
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

const agents = AGENT_PROVIDERS.map(
  (provider): ProviderState => ({
    provider,
    status: null,
    loaded: false,
    testing: false,
    health: null,
    healthFailed: false,
    busy: false,
    message: null,
    seq: 0,
  }),
);
const stateOf = (provider: AgentProvider) => agents.find((a) => a.provider === provider)!;

/** What is left to do, or good to know, once an agent is connected; the guide has the rest. */
const NOTE: Partial<Record<AgentProvider, MsgKey>> = { codex: "agents.codexTrust", copilot: "agents.copilotNote" };

const answered = (provider: AgentProvider): Answered =>
  provider === "antigravity" || provider === "amp" ? "showOnly" : provider === "gemini" ? "ownWindow" : "island";

export const providerTitle = (provider: AgentProvider): string => t(`agents.${provider}`);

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

/** The page is shown: what it says of its agents may be old. It is drawn again only if it was. */
async function reread(states: ProviderState[]) {
  const said = () => JSON.stringify(states.map((s) => [s.loaded, s.status, s.health, s.healthFailed, !!s.message]));
  const was = said();
  await Promise.all(states.map(refresh));
  if (said() !== was) rerenderSoon("ajanlar");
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
  rerender("ajanlar");
  let preview: HookPreview;
  try {
    preview = await api.agentHooksPreview(state.provider, install);
  } catch (err) {
    // Clear busy before drawing, or the buttons would come back disabled for good.
    state.busy = false;
    state.message = errorMessage("agents.previewFailed", err);
    rerender("ajanlar");
    return;
  }
  state.busy = false;
  rerender("ajanlar");
  const update = install && !!state.status?.installed;
  reviewDialog({
    title: t(!install ? "agents.reviewRemove" : update ? "agents.reviewUpdate" : "agents.reviewInstall"),
    noChange: t(install ? "agents.noChange" : "agents.noChangeRemove"),
    preview,
    confirmLabel: t(!install ? "agents.confirmRemove" : update ? "agents.confirmUpdate" : "agents.confirmInstall"),
    danger: !install,
    apply: (fingerprint) => api.agentHooksApply(state.provider, install, fingerprint),
    onApplied: async () => {
      // Read the new state first: the message below is about it.
      await refresh(state);
      state.health = null;
      state.healthFailed = false;
      // Codex runs no hook before the user has trusted it there.
      const said = !install ? "agents.removed" : state.provider === "codex" ? "agents.codexTrust" : "agents.written";
      state.message = { ok: true, text: () => t(said) };
      rerender("ajanlar");
      after?.();
    },
    again: () => void openPreview(state, install, after),
  });
}

async function checkHealth(state: ProviderState) {
  state.testing = true;
  state.health = null;
  state.healthFailed = false;
  rerender("ajanlar");
  try {
    state.health = await api.hooksHealth(state.provider);
    state.healthFailed = !state.health;
  } finally {
    state.testing = false;
    rerender("ajanlar");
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

const messageView = (state: ProviderState) =>
  state.message ? notice(state.message.ok ? "ok" : "error", h("span", { class: "verbatim", text: state.message.text() })) : null;

const MARK: Partial<Record<AgentProvider, string>> = { codex: "Cx", copilot: "Co" };

function faceOf(state: ProviderState): AgentFace {
  const { provider, status } = state;
  const note = NOTE[provider];
  return {
    id: provider,
    title: providerTitle(provider),
    mark: MARK[provider] ?? providerTitle(provider).slice(0, 2),
    loaded: state.loaded,
    status,
    answered: answered(provider),
    lost: lostInMove(status, app.agentsLost.includes(provider)) ? t("agents.lostInMove") : null,
    busy: state.busy,
    testing: state.testing,
    change: (install) => void openPreview(state, install),
    test: () => void checkHealth(state),
    reread: () => void refresh(state).then(() => rerender("ajanlar")),
    details: [
      status?.events.length ? h("p", { class: "agent-events mono", text: status.events.join(" · ") }) : null,
      note ? h("p", { class: "agent-note", text: t(note) }) : null,
    ],
    news: [messageView(state), healthView(state)],
  };
}

/** Not on this computer, and nothing to say about it: a line will do. */
const elsewhere = (s: ProviderState) => nowhere(s.status) && !s.message && !s.health && !s.healthFailed && !s.testing;

/** The connected ones first, then those that are on this computer; the rest as they always stand. */
function inOrder(): ProviderState[] {
  const rank = ({ status }: ProviderState) => (status?.installed || status?.readError ? 0 : status?.found ? 1 : 2);
  return [...agents].sort((a, b) => rank(a) - rank(b));
}

// ── For the wizard ────────────────────────────────────────────────────────────

/** The agents, Claude Code aside, that are connected or on this computer, as last read. */
export function agentsHere(): { provider: AgentProvider; connected: boolean; ready: boolean }[] {
  return inOrder()
    .filter(({ status }) => status?.installed || status?.found)
    .map(({ provider, status }) => ({ provider, connected: !!status?.installed && !status.stale, ready: !!status?.hookReady }));
}

export async function readAgents(): Promise<void> {
  await Promise.all(agents.map(refresh));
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

/** ChatGPT in the browser, by an extension whose bridge only Windows can register today. */
function chatGptWebCard(): HTMLElement | null {
  if (getPlatform() !== "windows") return null;
  return card(
    { title: t("agents.web.title"), icon: agentMark({ id: "chatgpt-web", mark: "Ch", title: "ChatGPT" }), cls: "agent-card", fk: "chatgpt-web" },
    h("div", { class: "pill-row" }, pill("muted", t("agents.pill.showOnly"), "eye")),
    h(
      "div",
      { class: "btn-row" },
      button(t("agents.web.guide"), { kind: "ghost", small: true, icon: "external", fk: "chatgpt-web:guide", onClick: () => void api.openLocation("chatgpt-web") }),
    ),
  );
}

/**
 * Any other tool: `nobi-hook --agent <name> <Event>` shows its sessions on the
 * island under its own name. Nobi never answers them (hook/src/main.rs
 * `takes_decisions`; pipe.rs `left_to_agent`).
 */
function otherTool(): HTMLElement {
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
  return fold(
    "other-tool",
    t("agents.other.title"),
    null,
    h("p", { class: "fold-text", text: t("agents.other.desc") }),
    h("div", { class: "cmd-row" }, h("pre", { class: "cmd-snippet", text: command }), copyBtn),
  );
}

function render(): HTMLElement {
  const all = inOrder();
  const here = all.filter((s) => !elsewhere(s));
  const rest = all.filter(elsewhere);
  const nobody = outOfReach();
  return h(
    "div",
    { class: "tab-body" },
    nobody ? stateNotice("error", nobody) : null,
    h("div", { class: "agent-grid" }, claudeCard(), ...here.map((s) => agentCard(faceOf(s))), chatGptWebCard()),
    card(
      { cls: "folds" },
      rest.length ? fold("elsewhere", t("agents.pill.nowhere"), rest.map((s) => providerTitle(s.provider)).join(", "), ...rest.map((s) => agentRow(faceOf(s)))) : null,
      otherTool(),
    ),
  );
}

export const ajanlarTab: Tab = {
  id: "ajanlar",
  title: () => t("agents.title"),
  subtitle: () => t("agents.subtitle"),
  icon: "agents",
  render,
  onShow: () => {
    claudeShown();
    void reread(agents);
  },
  // What a button came to, an hour ago or yesterday, is no news.
  onAway: () => {
    const had = agents.filter((s) => s.message || s.health || s.healthFailed);
    for (const s of had) [s.message, s.health, s.healthFailed] = [null, null, false];
    return forgetClaude() || had.length > 0;
  },
  // The checklists are drawn from the reports in the current language; only Rust's own
  // words (a report's error line, an error message) stay in the old one.
  onLang: () => {
    claudeLang();
    for (const s of agents) {
      if (s.health?.error) s.health = null;
      if (s.message?.rust) s.message = null;
    }
  },
};
