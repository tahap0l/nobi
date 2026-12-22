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
import { app, refreshBadges, rerender, rerenderSoon, type Tab, type TabId } from "../nav";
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

async function openPreview(state: ProviderState, install: boolean) {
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
    },
    again: () => void openPreview(state, install),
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
  const activity = r.codexActivity;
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
          ? line(
              "ok",
              t("agents.testCodexEvent", {
                event: activity.event,
                time: dateFormat({ hour: "2-digit", minute: "2-digit" }).format(activity.at),
              }),
            )
          : line("note", t("agents.testCodexWaiting"))
        : null,
    ),
  );
}

function providerCard(state: ProviderState): HTMLElement {
  const status = state.status;
  const controls = h("div", { class: "btn-row" });
  if (status?.installed) {
    controls.append(
      button(t("agents.update"), {
        kind: "primary",
        icon: "reset",
        disabled: state.busy || !status.hookReady,
        fk: `agent:${state.provider}:update`,
        onClick: () => void openPreview(state, true),
      }),
    );
  } else {
    controls.append(
      button(t("agents.install"), {
        kind: "primary",
        icon: "download",
        disabled: state.busy || !status?.hookReady,
        fk: `agent:${state.provider}:install`,
        onClick: () => void openPreview(state, true),
      }),
    );
  }
  controls.append(
    button(t("claude.btn.health"), {
      kind: "ghost",
      icon: "pulse",
      disabled: state.testing || state.busy || !status?.hookReady,
      fk: `agent:${state.provider}:health`,
      onClick: () => void checkHealth(state),
    }),
  );
  if (status?.installed) {
    controls.append(
      h("span", { class: "spacer" }),
      button(t("agents.remove"), {
        kind: "subtle",
        icon: "trash",
        disabled: state.busy,
        fk: `agent:${state.provider}:remove`,
        onClick: () => void openPreview(state, false),
      }),
    );
  }

  const codex = state.provider === "codex";
  const desc: MsgKey = codex ? "agents.codexDesc" : (DESC[state.provider] ?? "agents.intro");
  const note = NOTE[state.provider];
  const answered = answeredIn(state.provider);
  return card(
    { title: providerTitle(state.provider), icon: providerIcon(state.provider), desc: t(desc) },
    // The old uninstaller (3.0.0's Windows installer ran it) took the entries out.
    lostInMove(status, app.agentsLost.includes(state.provider))
      ? h("div", { class: "lost" }, notice("warn", t("agents.lostInMove")))
      : null,
    !state.loaded
      ? notice("info", t("agents.loading"))
      : !status
        ? notice("warn", t("agents.readFailed"))
        : h(
            "div",
            { class: "agent-hook-status" },
            h(
              "div",
              { class: "pill-row" },
              // A file that can't be read says nothing about the connection either way.
              status.readError
                ? pill("bad", t("agents.statusUnreadable"), "warn")
                : pill(
                    status.installed ? "ok" : "warn",
                    status.installed
                      ? t(ownsFile(state.provider) ? "agents.statusOwned" : "agents.statusInstalled")
                      : t("agents.statusMissing"),
                    status.installed ? "check" : "warn",
                  ),
              pill(
                status.hookReady ? "ok" : "bad",
                status.hookReady ? t("agents.relayReady") : t("agents.relayMissing"),
                status.hookReady ? "check" : "cross",
              ),
              status.stale ? pill("bad", t("agents.pill.stale"), "warn") : null,
              pill("muted", t(answered.label), answered.icon),
            ),
            h(
              "dl",
              { class: "kv" },
              h("dt", { text: t(ownsFile(state.provider) ? "agents.pathOwned" : "agents.path") }),
              h("dd", {}, h("code", { class: "mono path", text: status.settingsPath })),
              h("dt", { text: t("agents.events") }),
              h("dd", {
                text: status.events.length ? status.events.join(", ") : status.readError ? "—" : t("agents.empty"),
              }),
            ),
            status.readError
              ? stateNotice(
                  "error",
                  t("agents.unreadable"),
                  " ",
                  h("span", { class: "verbatim", text: status.readError }),
                )
              : null,
            // One "relay missing" is enough as a pill; this says what to do about it.
            !status.hookReady ? stateNotice("error", t("err.relayMissing")) : null,
          ),
    codex
      ? notice(status?.stale ? "warn" : "info", t(status?.stale ? "agents.codexRepair" : "agents.codexTrust"))
      : note
        ? notice("info", t(note))
        : notice("warn", t("agents.cursorApproval")),
    controls,
    state.message
      ? notice(state.message.ok ? "ok" : "error", h("span", { class: "verbatim", text: state.message.text() }))
      : null,
    healthView(state),
    codex ? h("p", { class: "fine" }, icon("hakkinda", 13), h("span", { text: t("agents.hooksEmpty") })) : null,
  );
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
  render: () => h("div", { class: "tab-body" }, providerCard(desktop), chatGptWebCard()),
  onShow: () => {
    void reread([desktop], "chatgpt");
  },
  onLang: () => clearRustText(desktop),
};

export const ajanlarTab: Tab = {
  id: "ajanlar",
  title: () => t("agents.title"),
  subtitle: () => t("agents.subtitle"),
  icon: providerIcon("cursor"),
  render: () => h("div", { class: "tab-body" }, ...others.map(providerCard), otherToolCard()),
  onShow: () => {
    void reread(others, "ajanlar");
  },
  onLang: () => others.forEach(clearRustText),
};
