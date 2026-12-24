// Claude Code's card on the page "Agents": its connection, a check of the whole way,
// whether its questions come to the island, and which events it reports, always written
// through a reviewed diff. The preview and the health check are shared with the wizard.

import { ALL_EVENTS } from "../../core/settings-model";
import { h } from "../../ui/dom";
import { agentCard } from "../agent-card";
import { api, errCode, errText, type HealthReport, type HookPreview, type HookStatus } from "../api";
import { cache, claudeDiffers, loadHookStatus } from "../data";
import { t, tn, type MsgKey } from "../i18n";
import { icon } from "../icons";
import { app, devParam, refreshBadges, rerender } from "../nav";
import { reviewDialog } from "../review";
import { flush, onExternalChange, onLocalChange, same, settings, update } from "../store";
import { button, checkbox, notice, row, stateNotice, toggle } from "../ui";

let health: HealthReport | null = null;
let healthRunning = false;
/** The check itself brought no answer. */
let healthFailed = false;
/** The events that were chosen as it ran: it speaks of those. */
let checked: readonly string[] = [];
/**
 * Text is a function so the message follows a language switch. `rust` marks
 * text Rust wrote in the old language: it is dropped on a switch instead.
 * `installed`: what a "written" / "removed" message says the hooks are now; a
 * status read later that disagrees (hooks removed outside this window) drops it.
 */
let message: { kind: "ok" | "error"; text: () => string; rust?: boolean; installed?: boolean } | null = null;
let busy = false;

/** The message and the health report describe hooks as they no longer are: drop them. */
function dropStale() {
  const hs = cache.hookStatus;
  if (!hs) return;
  if (message?.installed !== undefined && message.installed !== hs.installed) message = null;
  if (health && (health.installed !== hs.installed || !same(checked, settings().hookEvents))) health = null;
}

async function refresh() {
  await loadHookStatus();
  refreshBadges();
  rerender("ajanlar");
}

/** Runs the end-to-end check (after saving, since Rust compares with the saved events). */
export async function checkHealth(): Promise<HealthReport | null> {
  await flush();
  const report = await api.hooksHealth();
  await loadHookStatus();
  refreshBadges();
  return report;
}

async function runHealth() {
  healthRunning = true;
  health = null;
  healthFailed = false;
  checked = settings().hookEvents;
  rerender("ajanlar");
  health = await checkHealth();
  healthFailed = !health;
  healthRunning = false;
  rerender("ajanlar");
}

/** A preview or write error as a message: codes in the UI language, Rust's own text as is. */
function errorMessage(err: unknown): NonNullable<typeof message> {
  const coded = !!errCode(err);
  const text = errText(err);
  return { kind: "error", text: () => (coded ? errText(err) : text), rust: !coded };
}

export interface PreviewHooks {
  /** After the write landed and the status was reread. */
  onApplied?: () => void;
  /** The preview could not be made; without it the error shows on the card. */
  onError?: (text: string) => void;
}

/**
 * Preview → diff → "Onayla ve bağla". Nothing is written without that click, and
 * Rust writes exactly what was previewed, refusing if settings.json changed.
 */
export async function openPreview(install: boolean, hooks: PreviewHooks = {}): Promise<void> {
  if (busy) return;
  busy = true;
  message = null;
  let p: HookPreview;
  try {
    await flush();
    p = await api.hooksPreview(install);
  } catch (err) {
    busy = false;
    const m = errorMessage(err);
    if (hooks.onError) hooks.onError(m.text());
    else {
      message = m;
      rerender("ajanlar");
    }
    return;
  }
  busy = false;
  // The diff was made from the saved event selection: if that changes while the
  // dialog is up (another window, an import), the diff is no longer the change.
  const previewed = [...settings().hookEvents];
  const change = install && !!cache.hookStatus?.installed;
  reviewDialog({
    title: t(!install ? "agents.reviewRemove" : change ? "agents.reviewUpdate" : "agents.reviewInstall"),
    noChange: t(install ? "agents.noChange" : "agents.noChangeRemove"),
    preview: p,
    confirmLabel: t(!install ? "agents.confirmRemove" : change ? "agents.confirmUpdate" : "agents.confirmInstall"),
    danger: !install,
    apply: (fingerprint) => api.hooksApply(install, fingerprint),
    onApplied: async () => {
      message = { kind: "ok", text: () => t(install ? "agents.written" : "agents.removed"), installed: install };
      // The old report described the hooks as they were.
      health = null;
      if (install) app.hooksLost = false;
      await refresh();
      hooks.onApplied?.();
    },
    again: () => void openPreview(install, hooks),
    watch: install
      ? (invalidate) => {
          const check = () => {
            if (!same(settings().hookEvents, previewed)) invalidate();
          };
          const offA = onExternalChange(check);
          const offB = onLocalChange(check);
          return () => {
            offA();
            offB();
          };
        }
      : undefined,
  });
}

/**
 * Hooks were installed once but someone rewrote settings.json without them.
 * A file that can't be read says nothing either way (the card says so).
 */
export function hooksLost(): boolean {
  return app.hooksLost && cache.hookStatusLoaded && !cache.hookStatus?.installed && !cache.hookStatus?.readError;
}

/**
 * Where Claude Code's settings are: `$CLAUDE_CONFIG_DIR/settings.json` when that
 * is set (hooks.rs `settings_path`), as the status says; the usual place while
 * there is no status to say it.
 */
export function claudeSettingsPath(): string {
  return cache.hookStatus?.settingsPath ?? "~/.claude/settings.json";
}

/**
 * Windows: no spelling of the relay's path runs in both Git Bash and PowerShell,
 * so the hooks are quoted for Git Bash, and a hook Claude Code runs in
 * PowerShell never reaches Nobi (hooks.rs git_bash_only). Shared with the wizard.
 */
export function gitBashNote(s: HookStatus | null): HTMLElement | null {
  if (!s?.gitBashOnly) return null;
  return stateNotice("warn", t("claude.gitBashOnly"));
}

export function healthRunningView(): HTMLElement {
  return h(
    "div",
    { class: "health running" },
    h("span", { class: "spinner" }),
    h("span", { text: t("claude.health.running") }),
  );
}

/** Which of the two events approvals depend on are switched off in the settings. */
function approvalGaps(): { permission: boolean; preTool: boolean } {
  const ev = new Set(settings().hookEvents);
  return { permission: !ev.has("PermissionRequest"), preTool: !ev.has("PreToolUse") };
}

/**
 * Whether a health report is all good — what the checklist's head says, and
 * what ticks the wizard's Health step: the hooks, the relay, the round trip,
 * the click guard, and both routes approvals take (PermissionRequest and
 * PreToolUse selected).
 */
export function healthPasses(r: HealthReport): boolean {
  const gaps = approvalGaps();
  return (
    r.relayExists &&
    r.installed &&
    !r.eventsMissing.length &&
    !r.stale &&
    r.roundtripMs != null &&
    r.inputGuard &&
    !gaps.permission &&
    !gaps.preTool &&
    !r.error
  );
}

/** The ✓/✗ checklist for a health report; `error` is Rust's own text, shown as is. */
export function healthView(r: HealthReport): HTMLElement {
  const line = (state: "ok" | "bad" | "note", title: string, detail?: string | Node) =>
    h(
      "li",
      { class: state },
      h("span", { class: "hc-ic" }, icon(state === "ok" ? "check" : state === "bad" ? "cross" : "hakkinda", 14)),
      h(
        "span",
        { class: "hc-text" },
        h("span", { class: "hc-title", text: title }),
        detail ? h("span", { class: "hc-detail" }, detail) : null,
      ),
    );
  const ok = (b: boolean) => (b ? "ok" : "bad");
  // Approvals reach the island through PermissionRequest; questions, plans and
  // every approval in the Claude desktop app come through PreToolUse.
  const gaps = approvalGaps();
  const routes = !gaps.permission && !gaps.preTool;
  const pass = healthPasses(r);
  return h(
    "div",
    { class: `health ${pass ? "pass" : "fail"}` },
    h(
      "div",
      { class: "health-head" },
      icon(pass ? "check" : "warn", 16),
      h("strong", { text: pass ? t("claude.health.pass") : t("claude.health.fail") }),
    ),
    h(
      "ul",
      { class: "checklist" },
      line(
        ok(r.relayExists),
        r.relayExists ? t("claude.health.relayOk") : t("claude.health.relayMissing"),
        h("code", { class: "mono", text: r.relayPath }),
      ),
      line(
        ok(r.installed),
        r.installed
          ? tn(r.eventsInstalled.length, "claude.health.entriesOkOne", "claude.health.entriesOkOther")
          : t("claude.health.entriesMissing"),
        h("code", { class: "mono", text: r.settingsPath }),
      ),
      line(
        ok(!r.eventsMissing.length),
        r.eventsMissing.length
          ? t("claude.health.missing", { list: r.eventsMissing.join(", ") })
          : t("claude.health.allEvents"),
      ),
      // The chosen events let them through; that anything arrives, only the ping can say.
      routes && r.roundtripMs == null
        ? null
        : line(
            ok(routes),
            gaps.permission
              ? t("claude.health.noPermission")
              : gaps.preTool
                ? t("claude.health.noPreTool")
                : t("claude.health.routesOk"),
          ),
      r.statusLine === "ours"
        ? line("ok", t("claude.health.statusLineOurs"))
        : r.statusLine === "shared"
          ? line("ok", t("claude.health.statusLineShared"))
          : r.statusLine === "foreign"
            ? line("note", t("claude.health.statusLineForeign"))
            : null,
      line(ok(!r.stale), r.stale ? t("claude.pill.stale") : t("claude.health.noStale")),
      line(
        ok(r.roundtripMs != null),
        r.roundtripMs != null ? t("claude.health.ping", { ms: r.roundtripMs }) : t("claude.health.noPing"),
      ),
      line(
        ok(r.inputGuard),
        r.inputGuard ? t("claude.health.guardOk") : t("claude.health.guardFail"),
        r.inputGuard ? undefined : t("claude.health.guardFailText"),
      ),
    ),
    r.error ? notice("error", h("span", { class: "verbatim", text: r.error })) : null,
  );
}

function healthBlock(): HTMLElement | null {
  if (healthRunning) return healthRunningView();
  if (healthFailed) return notice("warn", t("agents.testFailed"));
  return health ? healthView(health) : null;
}

/** Its hooks; the status line, which isn't one, has a row of its own. */
const HOOKS = ALL_EVENTS.filter((e) => e !== "StatusLine");

function choose(events: Set<string>) {
  update((x) => (x.hookEvents = ALL_EVENTS.filter((e) => events.has(e))));
  rerender("ajanlar");
}

/** Which moments of Claude Code's come to Nobi. */
function eventPicker(): HTMLElement {
  const chosen = new Set(settings().hookEvents);
  const needed: Partial<Record<string, MsgKey>> = { PermissionRequest: "claude.required", PreToolUse: "claude.requiredPreTool" };
  return h(
    "div",
    { class: "events" },
    h(
      "div",
      { class: "sub-head", "data-fk": "claude:events" },
      h("h3", { text: t("claude.eventsTitle") }),
      button(t("claude.selectAll"), {
        kind: "subtle",
        small: true,
        fk: "claude:selectAll",
        disabled: HOOKS.every((e) => chosen.has(e)),
        onClick: () => choose(new Set([...HOOKS, ...chosen])),
      }),
    ),
    h(
      "div",
      { class: "event-grid" },
      ...HOOKS.map((ev) => {
        const tag = needed[ev];
        return checkbox(
          chosen.has(ev),
          h("span", { class: "mono", text: ev }),
          (on) => {
            if (on) chosen.add(ev);
            else chosen.delete(ev);
            choose(chosen);
          },
          { desc: t(`claude.ev.${ev}` as MsgKey), fk: `ev:${ev}`, tag: tag ? h("span", { class: "tag tag-accent", text: t(tag) }) : null },
        );
      }),
    ),
  );
}

/** How full the context is and what is left of the plan come with one more entry in its file: written, as all of them, once it was looked at. */
function limitsRow(): HTMLElement {
  const events = new Set(settings().hookEvents);
  const on = events.has("StatusLine");
  return row(
    t("claude.limits"),
    on && cache.hookStatus?.foreignStatusLine ? t("claude.statusLineTaken") : null,
    toggle(
      on,
      (v) => {
        if (v) events.add("StatusLine");
        else events.delete("StatusLine");
        choose(events);
        if (claudeDiffers()) void openPreview(true);
      },
      { label: t("claude.limits"), fk: "limits" },
    ),
  );
}

function questionsRow(): HTMLElement {
  const s = settings();
  return row(
    t("claude.questions"),
    s.islandQuestions && !s.hookEvents.includes("PreToolUse") ? t("claude.questionsNeedPreTool") : null,
    toggle(
      s.islandQuestions,
      (v) => {
        update((x) => (x.islandQuestions = v));
        rerender("ajanlar");
      },
      { label: t("claude.questions"), fk: "islandQuestions" },
    ),
  );
}

/** Nobi's plugin was switched off in Claude Code. That is no setting of Nobi's, so the search doesn't know this row. */
function pluginOff(): HTMLElement {
  return row(h("span", { text: t("claude.modOff") }), null, null);
}

export function claudeCard(): HTMLElement {
  dropStale();
  const hs = cache.hookStatus;
  const there = !!hs?.installed;
  return agentCard({
    id: "claude",
    title: t("claude.title"),
    mark: "Cl",
    loaded: cache.hookStatusLoaded,
    status: hs,
    answered: "island",
    differs: claudeDiffers(),
    lost: hooksLost() ? t("claude.lost", { path: claudeSettingsPath() }) : null,
    busy,
    testing: healthRunning,
    change: (install) => void openPreview(install),
    test: () => void runHealth(),
    reread: () => void refresh(),
    show: () => void api.openLocation("claude"),
    rows: there ? [questionsRow(), limitsRow(), hs?.modOff ? pluginOff() : null, gitBashNote(hs)] : [gitBashNote(hs)],
    details: [...(there ? [] : [questionsRow(), limitsRow()]), eventPicker()],
    news: [
      message ? notice(message.kind === "ok" ? "ok" : "error", h("span", { class: "verbatim", text: message.text() })) : null,
      healthBlock(),
    ],
  });
}

let devDone = false;

/** The page is shown: what it says of Claude Code may be old. */
export function claudeShown() {
  void refresh();
  if (devDone) return;
  devDone = true;
  if (devParam("preview")) window.setTimeout(() => void openPreview(true), 200);
  if (devParam("health")) void runHealth();
}

/** The window was hidden: what a button came to is no news any more. True: there was some. */
export function forgetClaude(): boolean {
  const had = !!health || healthFailed || !!message;
  health = null;
  healthFailed = false;
  message = null;
  return had;
}

/**
 * The report's error line and Rust-worded messages are in the old language:
 * they go (run the check again when wanted); our own messages re-translate.
 */
export function claudeLang() {
  health = null;
  if (message?.rust) message = null;
}
