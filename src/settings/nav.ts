// Tab registry glue shared by the shell (main.ts) and the tabs, so tabs can ask
// for a re-render or jump elsewhere without importing the shell.

import type { AgentProvider } from "../core/bridge";
import type { Lang } from "../i18n/core";
import type { IconName } from "./icons";

export type TabId =
  | "genel"
  | "maskot"
  | "yapayzeka"
  | "sesli"
  | "ada"
  | "kartlar"
  | "bildirimler"
  | "kisayollar"
  | "ajanlar"
  | "guvenlik"
  | "kurallar"
  | "gecmis"
  | "prompts"
  | "hakkinda";

/** The side menu, top to bottom: Nobi itself, what it shows, the agents; a space between one group and the next. */
export const TAB_GROUPS: readonly (readonly TabId[])[] = [
  ["genel", "maskot", "yapayzeka", "sesli"],
  ["ada", "kartlar", "bildirimler", "kisayollar"],
  ["ajanlar", "guvenlik", "kurallar", "gecmis", "prompts"],
  ["hakkinda"],
];

export const TAB_IDS: readonly TabId[] = TAB_GROUPS.flat();

/** Not a tab: `settings-tab` / `?tab=` with this id opens the first-run wizard. */
export const WIZARD_ID = "hosgeldin";

/** A page, or one thing on it by its `data-fk`: "ada", "kartlar/islandWeatherCity". */
export type Address = TabId | `${TabId}/${string}`;

export interface Place {
  tab: TabId;
  fk?: string;
}

/** Pages that are gone, and where what they held stands now: the documents and older versions still name them. */
const MOVED: ReadonlyMap<string, Address> = new Map([
  ["claude", "ajanlar/claude"],
  ["chatgpt", "ajanlar/codex"],
]);

/** Where an address leads (`?tab=`, `settings-tab`, the page that was open last); null: nowhere. */
export function placeOf(address: string | null): Place | null {
  const [tab, ...fk] = (MOVED.get(address ?? "") ?? address ?? "").split("/");
  const id = TAB_IDS.find((id) => id === tab);
  return id ? { tab: id, ...(fk.length ? { fk: fk.join("/") } : {}) } : null;
}

export interface Tab {
  id: TabId;
  /** Evaluated on every render, so they follow the UI language. */
  title: () => string;
  subtitle: () => string;
  icon: IconName;
  /** What isn't drawn all the time, and the control that leads to it then, both by their `data-fk`. */
  instead?: Readonly<Record<string, string>>;
  /** An address leads to this (`data-fk`): time to put it on show, where that isn't so anyway. */
  meant?: (fk: string) => void;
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
  callSupported: true,
  /** The display the island is on, in logical pixels. */
  display: { width: 1920, height: 1080 },
  /**
   * The island may approve HIGH and CRITICAL with a hold. Not on Linux, where a
   * program's fake click can't be told from a real one: there those requests
   * are approved in the terminal, and hold times do nothing.
   */
  holdApprovals: true,
};

let impl = {
  rerender: () => {},
  changed: () => {},
  leave: () => {},
  go: (_place: Place) => {},
  current: (): TabId => "genel",
  badges: () => {},
  focusPage: () => {},
  announce: (_text: string) => {},
};

export function setNav(i: Partial<typeof impl>) {
  impl = { ...impl, ...i };
}

/** Rebuild the visible tab (only if it is `only`), keeping scroll and focus; and the setup over it, which shows some of the same. */
export function rerender(only?: TabId) {
  if (!only || only === impl.current()) impl.rerender();
  impl.changed();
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

/** Opens a page; with more than its name, what is meant on it lights up. */
export function go(to: Address) {
  const place = placeOf(to);
  if (place) impl.go(place);
}

export function currentTab(): TabId {
  return impl.current();
}

/** Closes the window, as its own button does. */
export function leaveWindow() {
  impl.leave();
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
