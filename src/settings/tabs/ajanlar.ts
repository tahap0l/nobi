// Every agent on one page. Those that are connected have a card each (agent-card.ts),
// Claude Code first (claude.ts); what is on this computer and isn't connected has a line,
// and the rest are folded away under one. Each connection is shown as a diff, backed up
// and written only after the user confirms it (review.ts).

import { AGENTS_CAN } from "../../core/agents-can";
import type { AgentHookStatus, AgentProvider, KnownAgent } from "../../core/bridge";
import { dateFormat, getPlatform } from "../../i18n/core";
import { OTHER_AGENTS } from "../../core/settings-model";
import { h } from "../../ui/dom";
import { agentCard, agentRow, lineOf, nowhere, type AgentFace, type Answered, type Connection } from "../agent-card";
import { AGENT_PROVIDERS, lostInMove, toolName } from "../agent-state";
import { api, errCode, errText, type HealthReport, type HookPreview } from "../api";
import { cache, checked, outOfReach } from "../data";
import { wholeWay } from "../health";
import { t, tn, type MsgKey } from "../i18n";
import { icon } from "../icons";
import { forgetMachines, machinesCard, machinesShown } from "../machines";
import { app, refreshBadges, rerender, rerenderSoon, type Tab } from "../nav";
import { plannedCard, plannedShown } from "../planned";
import { forgetPlans, plansFold, plansShown } from "../plans";
import { reviewDialog } from "../review";
import { scriptsFold, scriptsShown } from "../scripts";
import { flush, settings, update } from "../store";
import { button, card, copyButton, field, fold, iconButton, notice, stateNotice, textInput } from "../ui";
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

const blank = (provider: AgentProvider): ProviderState => ({
  provider,
  status: null,
  loaded: false,
  testing: false,
  health: null,
  healthFailed: false,
  busy: false,
  message: null,
  seq: 0,
});
const known = AGENT_PROVIDERS.map(blank);

/** The tools the user has added, each as long as it stands in the settings. */
let own: ProviderState[] = [];
function agents(): ProviderState[] {
  own = settings().otherAgents.map(({ name }) => own.find((a) => a.provider === `other:${name}`) ?? blank(`other:${name}`));
  return [...known, ...own];
}
const stateOf = (provider: AgentProvider) => agents().find((a) => a.provider === provider)!;

/** Those whose makers' pages Rust knows (`page` in src-tauri/src/launch/who.rs), Claude Code aside. */
const HAS_A_PAGE: readonly AgentProvider[] = ["codex", "gemini"];

/** What is left to do, or good to know, once an agent is connected; the guide has the rest. */
const NOTE: Partial<Record<AgentProvider, MsgKey>> = { codex: "agents.codexTrust", copilot: "agents.copilotNote" };

/** Where each one's own questions are answered (hook/src/table.rs `answer`), where that isn't the island. */
const ELSEWHERE: Partial<Record<AgentProvider, Answered>> = {
  gemini: "ownWindow", grok: "ownWindow", kimi: "ownWindow", vibe: "ownWindow", commandcode: "ownWindow", goose: "ownWindow",
  droid: "ownWindow", auggie: "ownWindow", antigravity: "ownWindow", amp: "ownWindow", hermes: "ownWindow", cline: "ownWindow",
  minimax: "ownWindow", crush: "ownWindow", junie: "ownWindow", trae: "ownWindow",
};
const answered = (provider: AgentProvider): Answered => (toolName(provider) ? "showOnly" : ELSEWHERE[provider] ?? "island");

export const providerTitle = (provider: AgentProvider): string => toolName(provider) ?? t(`agents.${provider}` as MsgKey);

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
  // The sidebar badge follows what was just read (an update, a removal, an edit by hand), and General says who is watched.
  const was = cache.agentStatus[state.provider]?.installed;
  cache.agentStatus[state.provider] = status;
  refreshBadges();
  if (status?.installed !== was) rerenderSoon("genel");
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

async function openPreview(state: ProviderState, install: boolean) {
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
    },
    again: () => void openPreview(state, install),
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
    checked(state.provider, state.health);
    refreshBadges();
    rerenderSoon("genel");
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
  const pass = wholeWay(r) && (!codex || !!activity);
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

const MARK: Partial<Record<AgentProvider, string>> = {
  codex: "Cx", copilot: "Co", kilo: "Kl", kiro: "Kr", kimi: "Km", codebuddy: "Cb", commandcode: "Cc", zcode: "Zc", droid: "Dr", vibe: "Vi",
};

const markOf = (provider: AgentProvider): string => MARK[provider] ?? providerTitle(provider).replace(/^./, (first) => first.toUpperCase()).slice(0, 2);

/** Of an agent on another machine: what it is called, and its mark. */
const calledSo = (id: KnownAgent | "claude") => (id === "claude" ? { id, title: t("claude.title"), mark: "Cl" } : { id, title: providerTitle(id), mark: markOf(id) });

function faceOf(state: ProviderState): AgentFace {
  const { provider, status } = state;
  const note = NOTE[provider];
  return {
    id: provider,
    title: providerTitle(provider),
    mark: markOf(provider),
    loaded: state.loaded,
    status,
    answered: answered(provider),
    lost: lostInMove(status, app.agentsLost.includes(provider)) ? t("agents.lostInMove") : null,
    busy: state.busy,
    testing: state.testing,
    change: (install) => void openPreview(state, install),
    test: () => void checkHealth(state),
    reread: () => void refresh(state).then(() => rerender("ajanlar")),
    get: HAS_A_PAGE.includes(provider) ? () => void api.openLocation(`get-${provider}`) : undefined,
    details: [
      status?.events.length ? h("p", { class: "agent-events mono", text: status.events.join(" · ") }) : null,
      note ? h("p", { class: "agent-note", text: t(note) }) : null,
    ],
    news: [messageView(state), healthView(state)],
    // Codex runs nothing of Nobi's before the user has said yes to it there.
    left: [state.message && (!state.message.ok || provider === "codex") ? messageView(state) : null],
    failed: state.healthFailed || (state.health && !wholeWay(state.health)) ? healthView(state) : null,
  };
}

/** Connected, or something is to be said about it: that takes a card. For the others a line will do. */
const hasCard = (s: ProviderState) =>
  s.loaded &&
  (!s.status || s.status.installed || !!s.status.readError || !!s.message || !!s.health || s.healthFailed || s.testing ||
    lostInMove(s.status, app.agentsLost.includes(s.provider)));

/** The connected ones first, then those that are on this computer; the rest as they always stand. */
function inOrder(): ProviderState[] {
  const rank = ({ status }: ProviderState) => (status?.installed || status?.readError ? 0 : status?.found ? 1 : 2);
  return [...agents()].sort((a, b) => rank(a) - rank(b));
}

// ── For the setup ─────────────────────────────────────────────────────────────

/** The agents, Claude Code aside, that are connected or on this computer, as last read. */
export const agentsHere = (): AgentFace[] => agents().filter(({ status }) => status?.installed || status?.found).map(faceOf);

export async function readAgents(): Promise<void> {
  await Promise.all(agents().map(refresh));
}

/** ChatGPT in the browser, by an extension whose bridge only Windows can register today. */
function chatGptWeb(): HTMLElement | null {
  if (getPlatform() !== "windows") return null;
  const guide = button(t("agents.web.guide"), {
    kind: "ghost", small: true, icon: "external", fk: "chatgpt-web:guide", onClick: () => void api.openLocation("chatgpt-web"),
  });
  return lineOf({ id: "chatgpt-web", mark: "Ch", title: t("agents.web.title"), answered: "showOnly" }, guide);
}

/** What is being typed about a tool to add. */
const draft = { name: "", file: "" };
/** What the relay takes for a name (`agent_tag` in hook/src/main.rs), and what Nobi has no other use for. */
const A_NAME = /^[a-z0-9][a-z0-9-]{0,23}$/;
const TAKEN = ["claude", "claude-code", "claude-desktop", "codex", "cursor", "chatgpt", "nobi"];
const sound = () =>
  A_NAME.test(draft.name) && !TAKEN.includes(draft.name) && /^(?:~?[\\/]|[a-z]:[\\/])/i.test(draft.file) &&
  settings().otherAgents.length < OTHER_AGENTS && !settings().otherAgents.some(({ name }) => name === draft.name);

/** Its line first, then its hooks: Rust reads the name and the file from the settings. */
async function addTool() {
  if (!sound()) return;
  const tool = { ...draft };
  update((s) => s.otherAgents.push(tool));
  await flush();
  [draft.name, draft.file] = ["", ""];
  const state = stateOf(`other:${tool.name}`);
  await refresh(state);
  await openPreview(state, true);
}

function forgetTool(provider: AgentProvider) {
  update((s) => (s.otherAgents = s.otherAgents.filter(({ name }) => name !== toolName(provider))));
  rerender("ajanlar");
}

/**
 * Any other tool, shown on the island under the name the user gives it and never answered
 * (hook/src/main.rs `takes_decisions`; pipe.rs `left_to_agent`): one with Claude Code's
 * hooks by its settings file, one that can run a command by `nobi-hook --agent <name> <Event>`.
 */
function otherTool(): HTMLElement {
  const relay = app.hookPath || "nobi-hook";
  const words = [/\s/.test(relay) ? `"${relay}"` : relay, `--agent ${draft.name || "my-tool"}`, "SessionStart"];
  const command = words.join(" ");
  const connect = button(t("agents.install"), { kind: "primary", small: true, icon: "download", disabled: !sound(), fk: "other-agent:add", onClick: () => void addTool() });
  const typed = (key: keyof typeof draft) => (value: string) => {
    draft[key] = value.trim();
    connect.disabled = !sound();
  };
  const file = textInput({
    value: draft.file, placeholder: getPlatform() === "windows" ? "C:\\Users\\…\\settings.json" : "~/.my-tool/settings.json", mono: true,
    fk: "other-agent:file", onInput: typed("file"), onEnter: () => void addTool(),
  });
  const choose = async () => {
    const picked = await api.agentFilePick();
    if (!picked) return;
    file.value = picked;
    typed("file")(picked);
  };
  return fold(
    "other-tool",
    t("agents.other.title"),
    null,
    h(
      "div",
      { class: "tool-form" },
      field(t("agents.other.name"), textInput({ value: draft.name, placeholder: "my-tool", mono: true, fk: "other-agent:name", onInput: typed("name"), onEnter: () => void addTool() })),
      field(t("agents.path"), h("span", { class: "field-row" }, file, button(t("common.choose"), { kind: "ghost", small: true, icon: "folder", fk: "other-agent:choose", onClick: () => void choose() }))),
      connect,
    ),
    h("p", { class: "fold-text", text: t("agents.other.command") }),
    h("div", { class: "cmd-row" }, h("pre", { class: "cmd-snippet" }, `${words[0]} `, h("span", { text: words[1] }), ` ${words[2]}`), copyButton(command, "other-agent:copy")),
  );
}

function line(s: ProviderState): HTMLElement {
  const forget = toolName(s.provider)
    ? iconButton("trash", t("agents.other.forget", { name: providerTitle(s.provider) }), () => forgetTool(s.provider), { fk: `agent:${s.provider}:forget` })
    : null;
  return agentRow(faceOf(s), forget);
}

// ── What each can do ──────────────────────────────────────────────────────────

/** A cell of the table: done, done in part, or not; said in words to whoever points at it or can't see it. */
function cell(how: "yes" | "part" | "no", words: string): HTMLElement {
  return h("td", { class: `can-${how}`, title: words }, how === "no" ? h("span", { "aria-hidden": "true", text: "–" }) : icon(how === "yes" ? "check" : "part", 15), h("span", { class: "sr-only", text: words }));
}

function canRow(id: KnownAgent | "claude", status: Connection | null): HTMLElement {
  const { tried, asks, takes, stops, starts } = AGENTS_CAN[id];
  const there = !!status?.installed;
  const here = there || (!!status && status.found !== false);
  return h(
    "tr",
    {},
    h("th", { scope: "row", text: id === "claude" ? t("claude.title") : t(`agents.${id}`) }),
    cell(here ? "yes" : "no", t(here ? "can.here" : "agents.pill.nowhere")),
    cell(there ? "yes" : "no", t(there ? "agents.statusOwned" : "agents.statusMissing")),
    // Whichever is connected is seen at work.
    cell("yes", t("can.sessions")),
    cell(asks === "island" ? "yes" : asks === "window" ? "part" : "no", t(asks === "island" ? "can.asks.island" : asks === "window" ? "agents.pill.ownWindow" : "can.asks.nothing")),
    cell(takes === "yes" ? "yes" : "part", t(`can.takes.${takes}`)),
    cell(stops === "yes" ? "yes" : stops === "told" ? "part" : "no", t(`can.stops.${stops}`)),
    cell(starts ? "yes" : "no", t(starts ? "can.starts" : "can.startsNot")),
    cell(starts ? "yes" : "no", t(starts ? "can.tree" : "can.startsNot")),
    h("td", { class: "can-tried", title: tried === "docs" ? t("can.tried.docs") : tried ? undefined : t("can.tried.no") }, tried === "docs" ? t("can.tried.docsShort") : (tried ?? "–")),
  );
}

function abilities(): HTMLElement {
  const of = (id: KnownAgent | "claude") => (id === "claude" ? cache.hookStatus : (cache.agentStatus[id] ?? null));
  // The user's own first: connected, then here, then the rest, each in the table's order.
  const rank = (id: KnownAgent | "claude") => (of(id)?.installed ? 0 : of(id)?.found === false ? 2 : 1);
  const ids = (Object.keys(AGENTS_CAN) as (KnownAgent | "claude")[]).sort((a, b) => rank(a) - rank(b));
  const head = (["agent", "here", "linked", "sessions", "asks", "takes", "stops", "starts", "tree", "tried"] as const).map((it) => h("th", { scope: "col", text: t(`can.col.${it}`) }));
  return fold("can", t("can.title"), null, h("div", { class: "can-wrap" }, h("table", { class: "can" }, h("thead", {}, h("tr", {}, ...head)), h("tbody", {}, ...ids.map((id) => canRow(id, of(id)))))));
}

function render(): HTMLElement {
  const all = inOrder().filter((s) => s.loaded);
  const cards = all.filter(hasCard);
  const lines = all.filter((s) => !hasCard(s));
  const away = (s: ProviderState) => nowhere(s.status) && !toolName(s.provider);
  const [here, rest] = [lines.filter((s) => !away(s)), lines.filter(away)];
  const nobody = outOfReach();
  return h(
    "div",
    { class: "tab-body" },
    nobody ? stateNotice("error", nobody) : null,
    h("div", { class: "agent-grid" }, claudeCard(), ...cards.map((s) => agentCard(faceOf(s)))),
    plannedCard(),
    here.length ? card({ title: t("agents.here") }, h("div", { class: "agent-list" }, ...here.map(line))) : null,
    machinesCard(calledSo),
    card(
      { cls: "folds" },
      chatGptWeb(),
      rest.length
        ? fold("elsewhere", t("agents.pill.nowhere"), rest.map((s) => providerTitle(s.provider)).join(", "), h("div", { class: "agent-list two" }, ...rest.map(line)))
        : null,
      plansFold(),
      otherTool(),
      scriptsFold(),
      abilities(),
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
    void reread(agents());
    void scriptsShown();
    plannedShown();
    void plansShown();
    void machinesShown();
  },
  // What a button came to, an hour ago or yesterday, is no news.
  onAway: () => {
    const had = agents().filter((s) => s.message || s.health || s.healthFailed);
    for (const s of had) [s.message, s.health, s.healthFailed] = [null, null, false];
    const typed = forgetPlans();
    const said = forgetMachines();
    return forgetClaude() || typed || said || had.length > 0;
  },
  // The checklists are drawn from the reports in the current language; only Rust's own
  // words (a report's error line, an error message) stay in the old one.
  onLang: () => {
    claudeLang();
    for (const s of agents()) {
      if (s.health?.error) s.health = null;
      if (s.message?.rust) s.message = null;
    }
  },
};
