// Kısayollar: the shortcuts that work in any window, recorded from the keyboard,
// and the keys and gestures Nobi's own windows know.

import type { Hotkeys } from "../../core/settings-model";
import { getPlatform, type Platform } from "../../i18n/core";
import { canTalk } from "../../talk/live-line";
import { h } from "../../ui/dom";
import { api } from "../api";
import { cache } from "../data";
import { hearsDictation } from "../dictate-card";
import { t, type MsgKey } from "../i18n";
import { icon } from "../icons";
import { refreshBadges, rerender, rerenderSoon, type Tab } from "../nav";
import { onSaveState, onSaved, same, settings, update } from "../store";
import { button, card, fold, kbd } from "../ui";

const HOTKEYS: (keyof Hotkeys)[] = ["toggle", "launch", "assistant", "look", "talk", "dictate", "deny", "allow", "stop", "dnd", "mascot"];
/** What a shortcut is for isn't there on every system: no talk, nobody to dictate to. */
const isThere = (action: keyof Hotkeys): boolean => (action === "talk" ? canTalk() : action === "dictate" ? hearsDictation() : true);

// ── Hotkey status after saves ─────────────────────────────────────────────────

let hotkeysDirty = false;
/** The last save with a shortcut edit in it failed. */
let hotkeysSaveFailed = false;
/** Rows are waiting to hear what became of their edit. */
let hotkeysAsked = false;

async function loadStatuses() {
  const was = cache.shortcuts;
  cache.shortcuts = await api.hotkeysStatus();
  if (hotkeysAsked || !same(was, cache.shortcuts)) rerenderSoon("kisayollar");
  refreshBadges();
  hotkeysAsked = false;
}

// A failed save registers the shortcuts all the same: lib.rs apply_settings
// applies them before it writes settings.json (save_failed, settings_unreadable).
// So the statuses are read again after either outcome, and a row whose edit
// never reached Rust says the save failed instead of "Saving…" for good.
function afterSave(failed: boolean) {
  if (!hotkeysDirty && !hotkeysSaveFailed) return;
  hotkeysDirty = false;
  hotkeysSaveFailed = failed;
  hotkeysAsked = true;
  window.setTimeout(() => void loadStatuses(), 300);
}
onSaved(() => afterSave(false));
onSaveState((state) => {
  if (state === "error") afterSave(true);
});

// ── Recorder ──────────────────────────────────────────────────────────────────
//
// What is recorded has to be what Rust registers. hotkeys.rs turns the
// accelerator ("Ctrl+Alt+Z") into a `Code` with global-hotkey 0.8's parser and
// registers it per OS:
// - Windows: RegisterHotKey with a virtual key (Code::KeyZ → VK_Z). Letter VKs
//   follow the active layout's labels: on German QWERTZ, VK_Z is the key
//   labelled Z, where a US keyboard has Y.
// - Linux (X11): Nobi's own grab (hotkeys/x11.rs, which finds keys as
//   global-hotkey does) on the first key whose keysyms include the letter
//   (Code::KeyZ → XK_Z): again the key labelled Z.
// - macOS: the physical key code (Code::KeyZ → kVK_ANSI_Z), the key in the US
//   Z position whatever is printed on it.
// So on Windows and Linux a letter is recorded by its label in the current
// layout (the key pressed is the key shown is the key that fires), and on macOS
// by its position (KeyboardEvent.code). Digits, F-keys, arrows and the numpad
// are positional everywhere (VK_1…, the top row's keysyms…), and so is a key
// whose label is no Latin letter (Cyrillic, ö, ü…): those layouts keep the US
// letter names in place. Turkish layouts are the one twist: the key that types
// "ı" is the OS's I (its capital is I), and the key that types "i" (capital İ)
// has no letter name at all.

const MODIFIER_KEYS = new Set(["Control", "Alt", "Shift", "Meta", "OS", "AltGraph", "Hyper", "Super"]);

type LayoutMap = ReadonlyMap<string, string>;

/**
 * The active layout's unshifted character for each physical key, where the
 * webview can tell (Chromium's Keyboard Map API: WebView2 on Windows). Without
 * it the typed character stands in, which Shift and AltGr may have changed.
 */
let layoutMap: LayoutMap | null = null;

async function loadLayoutMap(): Promise<void> {
  const kb = (navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<Iterable<[string, string]>> } })
    .keyboard;
  if (!kb?.getLayoutMap) return;
  try {
    layoutMap = new Map(await kb.getLayoutMap());
  } catch {
    layoutMap = null;
  }
}

/** Punctuation whose key is found by label on Windows (VK_OEM_COMMA…) and X11 (keysyms). */
const LABELLED_PUNCT: Record<string, string> = { ",": "Comma", ".": "Period", "-": "Minus" };

function hasLabel(map: LayoutMap, ch: string): boolean {
  for (const v of map.values()) if (v.toLowerCase() === ch) return true;
  return false;
}

/** A Turkish layout: it has a dotless ı (or, with no layout map, an "i" where only Turkish Q and F put one). */
function turkishLayout(map: LayoutMap | null, code: string): boolean {
  return map ? hasLabel(map, "ı") : code === "Quote" || code === "KeyS";
}

/**
 * The key name to record for a press of `code` that typed `key`, as Rust will
 * register it on `platform` (see above); null when no registered key would be
 * the one pressed.
 */
function recordedKey(code: string, key: string, platform: Platform, map: LayoutMap | null): string | null {
  const positional = keyFromCode(code);
  if (platform === "macos") return positional;
  const label = (map?.get(code) ?? (key.length === 1 ? key : "")).toLowerCase();
  if (label === "ı") return "I";
  if (/^[a-z]$/.test(label)) {
    // The "i" of a Turkish layout is not the OS's I: keep it where it is, unless
    // that position is another letter's name (Turkish F), which would fire elsewhere.
    if (label === "i" && code !== "KeyI" && turkishLayout(map, code))
      return /^Key[A-Z]$/.test(code) ? null : positional;
    return label.toUpperCase();
  }
  if (LABELLED_PUNCT[label]) return LABELLED_PUNCT[label];
  // A letter position whose letter this layout types on another key (Turkish F's
  // ğ where US has E): registering the position's letter would pick that key.
  if (map && positional && /^Key[A-Z]$/.test(code) && hasLabel(map, positional.toLowerCase())) return null;
  return positional;
}

function keyFromCode(code: string): string | null {
  let m = /^Key([A-Z])$/.exec(code);
  if (m) return m[1];
  m = /^Digit(\d)$/.exec(code);
  if (m) return m[1];
  if (/^F([1-9]|1\d|2[0-4])$/.test(code)) return code;
  if (/^Numpad(\d|Add|Subtract|Multiply|Divide|Decimal|Enter)$/.test(code)) return code;
  // No Tab: it moves the focus, here and in every other app, so it is never a
  // shortcut (Tab and Shift+Tab leave the recorder instead).
  const named = [
    "Space",
    "Enter",
    "Backspace",
    "Delete",
    "Insert",
    "Home",
    "End",
    "PageUp",
    "PageDown",
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "Minus",
    "Equal",
    "BracketLeft",
    "BracketRight",
    "Backslash",
    "Semicolon",
    "Quote",
    "Backquote",
    "Comma",
    "Period",
    "Slash",
    "Pause",
    "PrintScreen",
    "ScrollLock",
  ];
  return named.includes(code) ? code : null;
}

function modsOf(e: KeyboardEvent): string[] {
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super"].filter(
    (x): x is string => !!x,
  );
}

/**
 * Ends the recording in progress, if any. A redraw (a save landing, a change
 * from the island or the tray) or leaving the tab replaces the button: its
 * window-wide key listener must go with it, or it would keep eating keys and
 * record the next chord typed anywhere as a global shortcut.
 */
let stopRecording: (() => void) | null = null;
/** The shortcut being recorded. */
let recording: keyof Hotkeys | null = null;
/**
 * The recording a redraw cut off: the button drawn in place of the old one takes
 * it up, with a listener of its own (the hotkey status a save brings back redraws
 * the tab about half a second after a recording, which must not cancel the next).
 */
let resumeRecording: keyof Hotkeys | null = null;

/** Nobi's own shortcuts rest while one is recorded. One recorder may end as the next begins: the last word counts. */
let resting: Promise<unknown> = Promise.resolve();
const rest = (on: boolean) => {
  resting = resting.then(() => api.hotkeysRest(on));
};

function recorder(action: keyof Hotkeys, label: string): HTMLElement {
  const value = settings().hotkeys[action];
  const btn = h("button", {
    type: "button",
    class: "recorder",
    "data-fk": `hk:${action}`,
    "aria-label": t("hk.aria", { label }),
  });
  const err = h("span", { class: "rec-err", role: "alert" });
  const paintIdle = () => {
    btn.classList.remove("recording");
    const v = settings().hotkeys[action];
    btn.replaceChildren(
      v ? kbd(v) : h("span", { class: "muted", text: t("hk.notSet") }),
      h("span", { class: "rec-edit" }, icon("keyboard", 15)),
    );
  };
  let onKey: ((e: KeyboardEvent) => void) | null = null;
  const stop = () => {
    if (onKey) {
      window.removeEventListener("keydown", onKey, true);
      rest(false);
    }
    onKey = null;
    window.removeEventListener("mousedown", outside, true);
    if (stopRecording === stop) {
      stopRecording = null;
      recording = null;
    }
    paintIdle();
  };
  const outside = (e: MouseEvent) => {
    if (!btn.contains(e.target as Node)) stop();
  };
  const set = (accel: string) => {
    err.textContent = "";
    hotkeysDirty = true;
    update((x) => (x.hotkeys = { ...x.hotkeys, [action]: accel }));
    stop();
    rerender("kisayollar");
  };
  const start = () => {
    if (onKey) return;
    // One recorder at a time.
    stopRecording?.();
    err.textContent = "";
    // One of Nobi's own shortcuts would never get here: the system hands it to Nobi.
    rest(true);
    // The layout may have changed since the last recording.
    void loadLayoutMap();
    btn.classList.add("recording");
    btn.replaceChildren(
      h("span", { class: "rec-live", text: t("hk.pressKeys") }),
      h("span", { class: "rec-help", text: t("hk.recHelp") }),
    );
    onKey = (e: KeyboardEvent) => {
      // A redraw took this button away: the key is not ours to take.
      if (!btn.isConnected) return stop();
      // Tab and Shift+Tab move on, as they would anywhere else.
      if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) return stop();
      e.preventDefault();
      e.stopPropagation();
      const mods = modsOf(e);
      if (e.key === "Escape" && !mods.length) return stop();
      if (e.key === "Backspace" && !mods.length) return set("");
      if (MODIFIER_KEYS.has(e.key)) {
        btn.replaceChildren(kbd([...mods, "…"].join("+")), h("span", { class: "rec-help", text: t("hk.recHelp") }));
        return;
      }
      const key = recordedKey(e.code, e.key, getPlatform(), layoutMap);
      if (!key) {
        err.textContent = t("hk.badKey", { key: e.key });
        return;
      }
      // Shift alone would fire on every capital letter typed anywhere: F-keys
      // aside, a shortcut needs Ctrl, Alt or Super (⌃, ⌥ or ⌘).
      if (!e.ctrlKey && !e.altKey && !e.metaKey && !/^F\d+$/.test(key)) {
        err.textContent = t("hk.needMod");
        return;
      }
      set([...mods, key].join("+"));
    };
    stopRecording = stop;
    recording = action;
    window.addEventListener("keydown", onKey, true);
    window.setTimeout(() => {
      if (onKey) window.addEventListener("mousedown", outside, true);
    }, 0);
  };
  btn.addEventListener("click", start);
  paintIdle();
  if (resumeRecording === action) {
    resumeRecording = null;
    start();
  }
  return h(
    "div",
    { class: "rec-wrap" },
    btn,
    value
      ? button("", {
          kind: "subtle",
          small: true,
          icon: "close",
          title: t("hk.clear"),
          onClick: () => {
            set("");
            // The × goes with the shortcut; the keyboard stays on its row.
            document.querySelector<HTMLElement>(`[data-fk="hk:${action}"]`)?.focus({ preventScroll: true });
          },
        })
      : null,
    err,
  );
}

const hotkeyLabel = (a: keyof Hotkeys) => t(`hk.${a}`);

/** Ctrl or ⌘ and one letter or digit, F1 to F12 by itself: what every other program uses, and would lose. */
export function usedEverywhere(accel: string): boolean {
  return /^(?:(?:Ctrl|Cmd|Super|CmdOrCtrl)\+[A-Z0-9]|F(?:[1-9]|1[0-2]))$/i.test(accel.trim());
}

/** Why Nobi hasn't got the shortcut that is set for `action`; null as long as it has. */
function refused(action: keyof Hotkeys): HTMLElement | null {
  const accel = settings().hotkeys[action].trim();
  const st = cache.shortcuts?.find((s) => s.action === action);
  if (!accel || !st || st.ok || st.accel.toLowerCase() !== accel.toLowerCase()) return null;
  const why = st.error ?? t("hk.failed");
  return h("span", { class: "hk-status bad", title: why }, icon("warn", 13), h("span", { class: "verbatim", text: why }));
}

/** What records a shortcut, and, where something is wrong with it, what. */
function hotkeyControl(action: keyof Hotkeys): HTMLElement {
  const hk = settings().hotkeys;
  const accel = hk[action].trim();
  const st = cache.shortcuts?.find((s) => s.action === action);
  const dup = accel && HOTKEYS.find((o) => o !== action && hk[o].trim().toLowerCase() === accel.toLowerCase());
  let status: HTMLElement | null = null;
  if (dup) status = h("span", { class: "hk-status bad" }, icon("warn", 13), t("hk.same", { name: hotkeyLabel(dup) }));
  else if (st && st.accel.toLowerCase() === accel.toLowerCase() && accel) status = refused(action);
  else if (accel && hotkeysDirty) status = h("span", { class: "hk-status muted" }, t("common.saving"));
  else if (accel && hotkeysSaveFailed)
    status = h("span", { class: "hk-status bad" }, icon("warn", 13), t("common.saveFailed"));
  const everywhere = accel && !dup && usedEverywhere(accel) ? h("span", { class: "hk-status bad" }, icon("warn", 13), t("hk.everywhere")) : null;
  return h("div", { class: "hk-ctl" }, recorder(action, hotkeyLabel(action)), status, everywhere);
}

function hotkeysCard(): HTMLElement {
  const rows = HOTKEYS.filter(isThere).map((action) =>
    h("div", { class: "hk-row" }, h("div", { class: "row-text" }, h("div", { class: "row-label", text: hotkeyLabel(action) })), hotkeyControl(action)));
  // On Wayland no program hears keys pressed in another's window: the desktop has to pass them on.
  const desc = getPlatform() === "linux" ? t("hk.wayland") : null;
  return card({ title: t("hk.cardTitle"), icon: "keyboard", desc }, h("div", { class: "hk-list" }, ...rows));
}

// ── Inside Nobi ───────────────────────────────────────────────────────────────

/** What a key or a gesture does, in the window it works in. `keys`: as `kbd` writes them ("Mod" is Ctrl, on a Mac ⌘), or words. */
const INSIDE: readonly (readonly [where: MsgKey, rows: readonly (readonly [what: MsgKey, keys: string | MsgKey])[]])[] = [
  [
    "keys.mascot",
    [
      // `buddyClick` says which of the two a click is.
      ["keys.mascot.talk", "keys.click"],
      ["keys.mascot.poke", "keys.click"],
      ["keys.mascot.open", "keys.doubleClick"],
      ["keys.mascot.menu", "keys.rightClick"],
      ["keys.mascot.move", "keys.drag"],
      ["keys.mascot.size", "keys.ctrlWheel"],
    ],
  ],
  [
    "keys.island",
    [
      ["keys.island.wake", "keys.hover"],
      ["keys.island.close", "Esc"],
      ["keys.island.option", "1–9"],
      ["keys.island.choose", "↑ ↓"],
      ["keys.island.go", "G"],
      ["keys.island.stop", "S"],
      ["keys.island.find", "Ctrl+F"],
      ["keys.island.send", "Enter"],
      ["keys.island.line", "Shift+Enter"],
      ["keys.island.agent", "Mod+1–9"],
      ["keys.island.project", "Alt+1–9"],
      ["keys.island.tree", "Alt+0"],
    ],
  ],
  [
    "keys.settings",
    [
      ["keys.settings.find", "Mod+K"],
      ["keys.settings.tab", "Ctrl+1–9"],
      ["keys.settings.close", "Esc"],
    ],
  ],
];

function insideCard(): HTMLElement {
  const mac = getPlatform() === "macos";
  const other: MsgKey = settings().buddyClick === "talk" ? "keys.mascot.poke" : "keys.mascot.talk";
  const said = (keys: string) =>
    keys.startsWith("keys.") ? h("span", { class: "keys-word", text: t(keys as MsgKey) }) : kbd(keys.replace("Mod", mac ? "Cmd" : "Ctrl"));
  return card(
    { title: t("keys.title"), icon: "cursor" },
    ...INSIDE.map(([where, rows]) =>
      fold(where, t(where), null, h("dl", { class: "keys-list" }, ...rows.filter(([what]) => what !== other).map(([what, keys]) => h("div", { class: "keys-row" }, h("dt", { text: t(what) }), h("dd", {}, said(keys))))))),
  );
}

/**
 * The recorder being drawn over is gone, and its key listener with it; the recording
 * itself goes on in the button drawn in its place, and in no later one.
 */
function render(): HTMLElement {
  resumeRecording = recording;
  stopRecording?.();
  const view = h("div", { class: "tab-body" }, hotkeysCard(), insideCard());
  resumeRecording = null;
  return view;
}

export const kisayollarTab: Tab = {
  id: "kisayollar",
  title: () => t("hk.title"),
  subtitle: () => t("hk.subtitle"),
  icon: "keyboard",
  render,
  onShow: () => void loadStatuses(),
  onHide: () => stopRecording?.(),
  // Registration errors are Rust's text: fetch them again in the new language.
  onLang: () => {
    cache.shortcuts = null;
  },
};
