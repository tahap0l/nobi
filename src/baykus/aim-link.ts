// What the one mascot is about, the same in every window: the desktop shows it, the island's page may have a
// thought that begins another, the bubble and the settings say which it is. Like its temper (temper-link.ts) it is
// kept in the web view's local storage, which the windows of Nobi share.
//
// What is kept is small and says nothing about anybody: the word for what it is about, since when and until when,
// and who chose it; the same words for what it was about before, for a day; what it has become (four small
// values); and, for a moment, the sign of something that came true. No word that was typed or said.
//
// A window that writes tells the others (the `storage` event). A window that was not told finds the record when
// it next looks (`refresh`): a moment late, and never wrong.

import { isAct, isAim, isSelf, isSign, MIDDLE, type Aim, type AimSelf, type Chosen, type Sign } from "./aim";

const KEY = "nobi.aim";
const SELF = "nobi.self";
/** What it was about before, and the joy of a moment: nobody but this file reads these two. */
const PAST = "nobi.aims";
const JOY = "nobi.joy";
/** A joy that is older than this when a window hears of it is not shown any more (ms). */
const STALE_MS = 2500;
/** So often at most a window looks whether the record has changed without its being told (ms). */
const LOOK_MS = 1000;
/** Nothing holds for longer than this, whoever chose it (minutes). */
const LONGEST = 90;
/** What it was about is kept for a day, and no more of it than this. */
const DAY_MS = 24 * 3_600_000;
const KEEPS = 48;

type Store = Pick<Storage, "getItem" | "setItem">;

/** Who chose it: the rules, a thought of its own, its hour of the day, or its user's hand or word. */
export const BY = ["rules", "thought", "hour", "hand"] as const;

/** What it is about now: from when until when (ms since 1970), who chose it, and a number that is new with every one. */
export interface AimNow extends Chosen {
  v: 1;
  from: number;
  until: number;
  by: (typeof BY)[number];
  n: number;
}

export interface Aims {
  /** What it is about; null: nothing, or that has run out. */
  now(): AimNow | null;
  /** It is about this from now on, for as many minutes as `what` says. What isn't an aim begins nothing. */
  begin(what: Chosen, by: AimNow["by"]): void;
  /** Calls `then` whenever what it is about becomes another, or runs out (null). What it returns ends that. */
  watch(then: (now: AimNow | null) => void): () => void;
  /** What it has been about within the last day, the oldest first and the one that began last at the end. */
  past(): readonly { aim: Aim; from: number }[];
  /** What it has become. */
  self(): AimSelf;
  become(self: AimSelf): void;
  /** Something came true: joy, and its sign, on every mascot that is drawn. */
  rejoice(sign: string): void;
  /** For a window that draws a mascot: what to do when something came true. */
  onJoy: ((sign: Sign) => void) | null;
  /** Looks whether another window has changed it. */
  refresh(): void;
}

/** Whether something that was kept is an aim: what another window or an earlier run wrote is not believed blindly. */
export function isAimNow(it: unknown): it is AimNow {
  if (typeof it !== "object" || it === null) return false;
  const a = it as Record<string, unknown>;
  const numbers = ["minutes", "from", "until", "n"].every((k) => Number.isFinite(a[k]));
  return a.v === 1 && numbers && isAim(a.aim) && isAct(a.act) && (BY as readonly unknown[]).includes(a.by) && (a.until as number) - (a.from as number) <= LONGEST * 60_000;
}

/** What was said to have come true: its sign, when, and a number that is new with every one. */
type Joy = [sign: Sign, at: number, n: number];

/**
 * A handle on what is kept in `store`; without one it is this window's alone. `hears` is given the function to
 * call when another window has written; `clock` says what time it is.
 */
export function linkAims(store: Store | null, hears?: (changed: (key: string | null) => void) => void, clock: () => number = Date.now): Aims {
  let held: AimNow | null = null;
  let seen = "";
  let joyN = 0;
  let looked = -Infinity;
  /** What whoever watches was told last: the number of an aim, or 0 for none. */
  let told = 0;
  let over: ReturnType<typeof setTimeout> | null = null;
  const watchers = new Set<(now: AimNow | null) => void>();
  /** Where nothing can be kept: what it was about, and what it has become. */
  let alone: { aim: Aim; from: number }[] = [];
  let own: AimSelf = { ...MIDDLE };

  const get = (key: string): string | null => {
    try {
      return store?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const put = (key: string, value: string): boolean => {
    try {
      if (!store) return false;
      store.setItem(key, value);
      return true;
    } catch {
      // Full, or forbidden: then it is this window's alone.
      return false;
    }
  };
  const parse = (text: string | null): unknown => {
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  };

  const holds = (): AimNow | null => (held !== null && held.until > clock() ? held : null);

  /** Whoever watches hears of it once what it is about is another, and again when that has run out. */
  const tell = (): void => {
    if (over !== null) clearTimeout(over);
    over = null;
    const now = holds();
    if (watchers.size && now !== null) {
      over = setTimeout(tell, Math.max(0, now.until - clock()) + 20);
      // In a test nothing waits for it.
      const timer: unknown = over;
      (timer as { unref?: () => void }).unref?.();
    }
    if ((now?.n ?? 0) === told) return;
    told = now?.n ?? 0;
    for (const then of [...watchers]) then(now);
  };

  const take = (): void => {
    const text = get(KEY);
    if (!text || text === seen) return;
    seen = text;
    const kept = parse(text);
    if (isAimNow(kept)) held = kept;
  };
  const takeJoy = (): void => {
    const joy = parse(get(JOY));
    if (!Array.isArray(joy) || joy.length !== 3) return;
    const [sign, at, n] = joy as Joy;
    if (typeof n !== "number" || n === joyN) return;
    joyN = n;
    if (clock() - at < STALE_MS && isSign(sign)) it.onJoy?.(sign);
  };

  const before = (): { aim: Aim; from: number }[] => {
    const kept = parse(get(PAST));
    const all = Array.isArray(kept) ? (kept as unknown[]) : alone;
    const now = clock();
    return all
      .filter((one): one is { aim: Aim; from: number } => typeof one === "object" && one !== null && isAim((one as { aim?: unknown }).aim) && Number.isFinite((one as { from?: unknown }).from))
      .filter(({ from }) => from <= now && now - from < DAY_MS)
      .map(({ aim, from }) => ({ aim, from }))
      .slice(-KEEPS);
  };

  const it: Aims = {
    onJoy: null,
    now() {
      it.refresh();
      return holds();
    },
    begin(what, by) {
      const minutes = Math.min(LONGEST, Math.max(1, Math.round(what?.minutes)));
      if (!isAim(what?.aim) || !Number.isFinite(minutes) || !(BY as readonly unknown[]).includes(by)) return;
      take();
      const from = clock();
      // A number that is new to every window: after the last one any of them has used.
      held = { v: 1, aim: what.aim, minutes, act: isAct(what.act) ? what.act : "none", from, until: from + minutes * 60_000, by, n: Math.max(held?.n ?? 0, told) + 1 };
      seen = JSON.stringify(held);
      put(KEY, seen);
      alone = [...before(), { aim: held.aim, from }].slice(-KEEPS);
      put(PAST, JSON.stringify(alone));
      tell();
    },
    watch(then) {
      watchers.add(then);
      take();
      // What it is about when somebody begins to watch is no news to them.
      told = holds()?.n ?? 0;
      tell();
      return () => {
        watchers.delete(then);
        if (!watchers.size && over !== null) {
          clearTimeout(over);
          over = null;
        }
      };
    },
    past: before,
    self() {
      const kept = parse(get(SELF));
      return isSelf(kept) ? { favourite: kept.favourite, hour: kept.hour, play: kept.play, close: kept.close } : { ...own };
    },
    become(self) {
      if (!isSelf(self)) return;
      own = { favourite: self.favourite, hour: self.hour, play: self.play, close: self.close };
      put(SELF, JSON.stringify(own));
    },
    rejoice(sign) {
      if (!isSign(sign)) return;
      const last = parse(get(JOY));
      const used = Array.isArray(last) && typeof last[2] === "number" && Number.isFinite(last[2]) ? last[2] : 0;
      joyN = Math.max(joyN, used) + 1;
      put(JOY, JSON.stringify([sign, clock(), joyN] satisfies Joy));
      it.onJoy?.(sign);
    },
    refresh() {
      const now = clock();
      if (now - looked < LOOK_MS) return;
      looked = now;
      take();
      takeJoy();
      tell();
    },
  };

  // What an earlier run left, or another window has: that is what it is about. A joy from before this window was there is over.
  take();
  const joy = parse(get(JOY));
  if (Array.isArray(joy) && typeof joy[2] === "number") joyN = joy[2];
  hears?.((key) => {
    if (key === null || key === KEY) take();
    if (key === null || key === JOY) takeJoy();
    tell();
  });
  return it;
}

let mine: Aims | null = null;

/** This window's handle on what the mascot is about: the same in every window of Nobi. */
export function aims(): Aims {
  if (mine) return mine;
  let store: Store | null = null;
  try {
    store = typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    // A page without storage of its own.
  }
  const hears = typeof window === "undefined" || typeof window.addEventListener !== "function" ? undefined : (changed: (key: string | null) => void) => window.addEventListener("storage", (e) => changed(e.key));
  return (mine = linkAims(store, hears));
}
