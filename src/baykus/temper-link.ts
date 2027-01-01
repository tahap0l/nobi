// One temper for the one mascot, the same in every window: the island draws it, the desktop draws it, and the
// bubble speaks for it. Each window has a `Temper` of its own (temper.ts); this keeps them alike through the web
// view's local storage, which the windows of Nobi share, and passes a gesture from the window that speaks to the
// windows that draw.
//
// What is kept is small and says nothing about anybody: three numbers, when it fell asleep or woke, the last
// eight things that happened to it with their times, and the last thing it did. No word that was typed or said.
//
// A window that writes tells the others (the `storage` event). A window that was not told, for whatever reason,
// finds the record when it next reads (`refresh`): a moment late, and never wrong.

import { isSaying, type Saying } from "./saying";
import { Temper, type Feeling, type Reading } from "./temper";

const KEY = "nobi.temper";
const SAYS = "nobi.says";
/** A gesture that is older than this when a window hears of it is not begun any more (ms). */
const STALE_MS = 2500;
/** So often at most a window looks whether the record has changed without its being told (ms). */
const LOOK_MS = 1000;

type Store = Pick<Storage, "getItem" | "setItem">;

/** What is asked of the mascots that are drawn: a gesture of a kind for so many seconds (0: as long as suits it), or an end to it (null). */
type Said = [kind: Saying | null, seconds: number, at: number, n: number];

export interface Mascot {
  /** How it is. */
  read(): Reading;
  /** Something happens to it; `much`: how strongly, 0 to 2. */
  feel(what: Feeling, much?: number): void;
  /** It has done something of its own accord, by its name. */
  did(what: string): void;
  /** Somebody has been at the computer for so many minutes without a pause; 0: they are back from one. */
  sits(minutes: number): void;
  /** It says a line of this kind that takes `seconds` to say or to read: every mascot on the screen gestures. */
  say(kind: Saying, seconds?: number): void;
  /** It stops in the middle of what it says. */
  hush(): void;
  /** Calls `then` whenever its mood, or what it wants, becomes another word. What it returns ends that. */
  watch(then: (r: Reading) => void): () => void;
  /** The temper itself, for whoever draws it (`OwlEngine.temper`). */
  readonly temper: Temper;
  /** For a window that draws a mascot: what to do when another window has it say something, or stop. */
  onSay: ((kind: Saying, seconds: number | undefined) => void) | null;
  onHush: (() => void) | null;
  /** Calls `then` whenever something has happened to it, in whichever window. What it returns ends that. */
  onFelt(then: (what: Feeling, much: number, at: number) => void): () => void;
  /** Looks whether another window has changed it. */
  refresh(): void;
}

/**
 * A handle on the temper kept in `store`; without one it is this window's alone. `hears` is given the function to
 * call when another window has written; `clock` says what time it is.
 */
export function link(store: Store | null, hears?: (changed: (key: string | null) => void) => void, clock: () => number = Date.now): Mascot {
  const temper = new Temper(clock());
  let seen = "";
  let saidN = 0;
  let looked = -Infinity;
  let timer: ReturnType<typeof setInterval> | null = null;
  const watchers = new Set<(r: Reading) => void>();
  const hearers = new Set<(what: Feeling, much: number, at: number) => void>();
  /** The last of what happened that has been told, and whether it slept then. */
  let toldAt = clock();
  let slept = false;
  /** Tells what is new in what is felt, whoever wrote it. What leaves no trace (`work`) is nobody's news; sleep is read off it. */
  const tells = (): void => {
    const { felt, asleep, since } = temper.state;
    const fresh = felt.filter((one) => one.at > toldAt);
    if (fresh.length) toldAt = fresh[fresh.length - 1].at;
    for (const one of fresh) for (const then of hearers) then(one.what, one.much, one.at);
    if (asleep === slept) return;
    slept = asleep;
    for (const then of hearers) then(asleep ? "sleep" : "wake", 1, since);
  };

  const get = (key: string): string | null => {
    try {
      return store?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const put = (key: string, value: string): void => {
    try {
      store?.setItem(key, value);
    } catch {
      // Full, or forbidden: then it is this window's alone.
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

  const takeTemper = (): void => {
    const text = get(KEY);
    if (!text || text === seen) return;
    seen = text;
    if (temper.adopt(parse(text))) tells();
  };
  const takeSaid = (): void => {
    const said = parse(get(SAYS));
    if (!Array.isArray(said) || said.length !== 4) return;
    const [kind, seconds, at, n] = said as Said;
    if (typeof n !== "number" || n === saidN) return;
    saidN = n;
    if (!(clock() - at < STALE_MS)) return;
    if (kind === null) it.onHush?.();
    else if (isSaying(kind)) it.onSay?.(kind, seconds > 0 && Number.isFinite(seconds) ? Math.min(seconds, 30) : undefined);
  };

  temper.onChange = (state) => {
    seen = JSON.stringify(state);
    put(KEY, seen);
    tells();
  };
  const tell = (kind: Saying | null, seconds: number): void => {
    // A number that is new to every window: after the last one any of them has used.
    const last = parse(get(SAYS));
    const used = Array.isArray(last) && typeof last[3] === "number" && Number.isFinite(last[3]) ? last[3] : 0;
    saidN = Math.max(saidN, used) + 1;
    put(SAYS, JSON.stringify([kind, seconds, clock(), saidN] satisfies Said));
  };

  const it: Mascot = {
    temper,
    onSay: null,
    onHush: null,
    read() {
      it.refresh();
      return temper.read(clock());
    },
    feel(what, much = 1) {
      takeTemper();
      temper.feel(what, much, clock());
    },
    did(what) {
      takeTemper();
      temper.did(what, clock());
    },
    sits(minutes) {
      takeTemper();
      temper.sits(minutes, clock());
    },
    say(kind, seconds) {
      if (!isSaying(kind)) return;
      tell(kind, seconds !== undefined && seconds > 0 ? seconds : 0);
      it.onSay?.(kind, seconds);
    },
    hush() {
      tell(null, 0);
      it.onHush?.();
    },
    watch(then) {
      const off = temper.watch(then);
      watchers.add(then);
      // Its mood changes by the time alone, too: looked at now and then while somebody wants to know.
      timer ??= setInterval(() => {
        it.refresh();
        temper.look(clock());
      }, 4000);
      return () => {
        off();
        watchers.delete(then);
        if (!watchers.size && timer !== null) {
          clearInterval(timer);
          timer = null;
        }
      };
    },
    onFelt(then) {
      hearers.add(then);
      return () => void hearers.delete(then);
    },
    refresh() {
      const now = clock();
      if (now - looked < LOOK_MS) return;
      looked = now;
      takeTemper();
      takeSaid();
    },
  };

  // What an earlier run left, or another window has: that is how it is.
  takeTemper();
  slept = temper.state.asleep;
  // What was said before this window was there is over.
  const said = parse(get(SAYS));
  if (Array.isArray(said) && typeof said[3] === "number") saidN = said[3];
  hears?.((key) => {
    if (key === null || key === KEY) takeTemper();
    if (key === null || key === SAYS) takeSaid();
    temper.look(clock());
  });
  return it;
}

let own: Mascot | null = null;

/** This window's handle on the mascot's temper: the same state in every window of Nobi. */
export function mascot(): Mascot {
  if (own) return own;
  let store: Store | null = null;
  try {
    store = typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    // A page without storage of its own.
  }
  const hears = typeof window === "undefined" ? undefined : (changed: (key: string | null) => void) => window.addEventListener("storage", (e) => changed(e.key));
  return (own = link(store, hears));
}
