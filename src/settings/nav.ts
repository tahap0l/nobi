// Tab registry glue shared by the shell (main.ts) and the tabs, so tabs can ask
// for a re-render or jump elsewhere without importing the shell.

import type { AgentProvider } from "../core/bridge";
import type { Lang } from "../i18n/core";
import type { IconName } from "./icons";

export type TabId =
  | "genel"
  | "maskot"
  | "asistan"
  | "ada"
  | "kartlar"
  | "sesli"
  | "claude"
  | "chatgpt"
  | "ajanlar"
  | "prompts"
  | "guvenlik"
  | "kurallar"
  | "gecmis"
  | "bildirimler"
  | "kisayollar"
  | "hakkinda";

/** The side menu, top to bottom; a space between one group and the next. */
export const TAB_GROUPS: readonly (readonly TabId[])[] = [
  ["genel", "maskot", "asistan", "ada", "kartlar", "sesli"],
  ["claude", "chatgpt", "ajanlar", "prompts"],
  ["guvenlik", "kurallar", "gecmis"],
  ["bildirimler", "kisayollar", "hakkinda"],
];

export const TAB_IDS: readonly TabId[] = TAB_GROUPS.flat();

/** Not a tab: `settings-tab` / `?tab=` with this id opens the first-run wizard. */
export const WIZARD_ID = "hosgeldin";

export interface Tab {
  id: TabId;
  /** Evaluated on every render, so they follow the UI language. */
  title: () => string;
  subtitle: () => string;
  icon: IconName;
  render: () => HTMLElement;
  /** The tab became visible (or the window was shown again). */
  onShow?: () => void;
  onHide?: () => void;
  /** The window was hidden: what came of a button is no news when it comes back. True: something was forgotten. */
  onAway?: () => boolean;
  /** The UI language changed: drop anything Rust localised (it is refetched on show). */
  onLang?: () => void;
}

/** Facts from `boot()` the tabs show. */
export const app = {
  version: "",
  hookPath: "",
  systemLang: "en" as Lang,
  hooksLost: false,
  /** Codex and Cursor connections the move from 2.x took out (agent-state.ts `lostInMove`). */
  agentsLost: [] as AgentProvider[],
  fullscreenSupported: true,
  /**
   * The island may approve HIGH and CRITICAL with a hold. Not on Linux, where a
   * program's fake click can't be told from a real one: there those requests
   * are approved in the terminal, and hold times do nothing.
   */
  holdApprovals: true,
};

let impl = {
  rerender: () => {},
  go: (_tab: TabId) => {},
  current: (): TabId => "genel",
  badges: () => {},
  focusPage: () => {},
  announce: (_text: string) => {},
};

export function setNav(i: typeof impl) {
  impl = i;
}

/** Rebuild the visible tab (only if it is `only`), keeping scroll and focus. */
export function rerender(only?: TabId) {
  if (!only || only === impl.current()) impl.rerender();
}

/** Tabs whose data came in: drawn together, a moment later. */
const news = new Set<TabId>();
/** What a tab asks for as it opens comes in a few milliseconds apart: one redraw for all of it. */
const NEWS_MS = 40;

/** `only` has something new to show, which nobody has just clicked for. */
export function rerenderSoon(only: TabId) {
  news.add(only);
  if (news.size > 1) return;
  window.setTimeout(() => {
    const tabs = [...news];
    news.clear();
    if (tabs.includes(impl.current())) impl.rerender();
  }, NEWS_MS);
}

export function go(tab: TabId) {
  impl.go(tab);
}

export function currentTab(): TabId {
  return impl.current();
}

/** Gives the keyboard to the page: the current tab's button in the sidebar. */
export function focusPage() {
  impl.focusPage();
}

/**
 * Says what an action came to (saved, cancelled, sent) to a screen reader.
 * The note on the tab says the same, but as a note it is not read out.
 */
export function announce(text: string) {
  impl.announce(text);
}

/** Refresh the sidebar badges (rule count, hook warnings). */
export function refreshBadges() {
  impl.badges();
}

/** Dev-only switches for screenshots (?edit=0, ?detail=0, ?preview=1, ?lang=en…). */
export function devParam(name: string): string | null {
  if (!import.meta.env.DEV) return null;
  return new URLSearchParams(location.search).get(name);
}
