/**
 * How a global shortcut is named on screen, the same in Settings and on the
 * island's approval card: Super is Win on a PC and ⌘ on a Mac, the space bar
 * is "Boşluk" in Turkish, the arrows are arrows.
 *
 * Display only. The stored accelerator ("Ctrl+Alt+Space"), what hotkeys.rs
 * registers and the duplicate check in the Shortcuts card keep the recorder's
 * own names (`recordedKey` in settings/tabs/bildirimler.ts).
 */

import { defineMessages, getPlatform } from "../i18n/core";

const names = defineMessages(
  {
    Space: "Boşluk",
    PageUp: "Page Up",
    PageDown: "Page Down",
    PrintScreen: "Print Screen",
    ScrollLock: "Scroll Lock",
  },
  {
    Space: "Space",
    PageUp: "Page Up",
    PageDown: "Page Down",
    PrintScreen: "Print Screen",
    ScrollLock: "Scroll Lock",
  },
);

const NAMED = new Set(["Space", "PageUp", "PageDown", "PrintScreen", "ScrollLock"]);

const ARROWS: Record<string, string> = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };

/**
 * Where Windows and X11 find these by the label on the user's own layout
 * (`LABELLED_PUNCT` in bildirimler.ts), so the character is the right name.
 */
const LABELLED: Record<string, string> = { Comma: ",", Period: ".", Minus: "-" };

/**
 * A Mac's shortcut sits on the key's position, which hk.desc@mac names as on a
 * US keyboard: these are the characters there. Elsewhere only `LABELLED` is
 * certain — Windows' VK_OEM_4 is "[" on a US layout and "ğ" on a Turkish one.
 */
const US_POSITION: Record<string, string> = {
  ...LABELLED,
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Backquote: "`",
  Slash: "/",
};

const NUMPAD: Record<string, string> = {
  Add: "+",
  Subtract: "-",
  Multiply: "*",
  Divide: "/",
  Decimal: ".",
  Enter: "Enter",
};

const MAC_MODIFIERS: Record<string, [symbol: string, name: string]> = {
  Ctrl: ["⌃", "Control"],
  Alt: ["⌥", "Option"],
  Shift: ["⇧", "Shift"],
  Super: ["⌘", "Command"],
};

/** Apple's order for modifier symbols: ⌃ ⌥ ⇧ ⌘. */
const MAC_ORDER = ["Ctrl", "Alt", "Shift", "Super"];

/** The key itself, without its modifiers. */
function keyOnly(part: string): string {
  if (NAMED.has(part)) return names(part as "Space");
  if (ARROWS[part]) return ARROWS[part];
  const pad = /^Numpad(.+)$/.exec(part);
  if (pad) return `Num ${NUMPAD[pad[1]] ?? pad[1]}`;
  const punct = (getPlatform() === "macos" ? US_POSITION : LABELLED)[part];
  return punct ?? part;
}

/** One part of an accelerator ("Super", "Space", "D"), as this keyboard calls it. */
export function keyLabel(part: string): string {
  if (getPlatform() === "macos") {
    const mod = MAC_MODIFIERS[part];
    if (mod) return `${mod[0]} ${mod[1]}`;
  } else if (part === "Super") {
    return getPlatform() === "linux" ? "Super" : "Win";
  }
  return keyOnly(part);
}

/**
 * A whole accelerator as one line of text: "Ctrl+Alt+D" and "Alt+Win+D" on a
 * PC; on a Mac, with `compact`, symbols in Apple's order and no plus signs
 * ("⌃⌥D"), the way its menus write a shortcut.
 */
export function accelText(accel: string, compact = false): string {
  const parts = accel
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean);
  if (compact && getPlatform() === "macos") {
    const mods = MAC_ORDER.filter((m) => parts.includes(m)).map((m) => MAC_MODIFIERS[m][0]);
    const keys = parts.filter((p) => !MAC_MODIFIERS[p]).map(keyOnly);
    return [mods.join(""), keys.join("+")].join("");
  }
  return parts.map(keyLabel).join("+");
}
