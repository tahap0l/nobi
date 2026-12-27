// The focus timer: a run of work with, if wanted, the name of what it is for, and
// the break after it. It runs whatever the island is doing; the card, the row under
// the sessions and the pill only show it.

import type { OwlEmote } from "../baykus/owl";
import { t } from "../i18n/island";
import { Bridge } from "./bridge";
import { Murmur } from "./murmur";
import { nextYarn, type Piece } from "./pastime";
import { Sound } from "./sound";
import { State } from "./state";

/** A run's length in minutes: 5 to 180 here, in Settings and in Rust alike. */
export const FOCUS_MIN = 5;
export const FOCUS_MAX = 180;
/** The break that is offered after a run. */
export const BREAK_MINUTES = 5;
/** How long an end stays on the card once it has been on screen. */
const DONE_SHOWN_MS = 20_000;
/** Longest name a run carries. */
const NAME_CHARS = 80;

export const clampFocus = (m: number) => Math.max(FOCUS_MIN, Math.min(FOCUS_MAX, Math.round(m)));

type Kind = "focus" | "break";

interface Run {
  kind: Kind;
  name: string;
  length: number;
  /** What was left when it was paused; while it runs, `until` says. */
  left: number;
  until: number;
}

interface Ended {
  kind: Kind;
  name: string;
  minutes: number;
  /** The mascot has knitted a hat meanwhile. */
  hat: boolean;
  /** Since when it has been on screen; 0 while it isn't. */
  seenAt: number;
}

let run: Run | null = null;
/** The run that ended last: said on the card until it has been seen. */
let ended: Ended | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let react: ((e: OwlEmote) => void) | undefined;
let askQuiet: (() => Promise<void>) | undefined;

interface FocusTimer {
  connect(hooks: { react?(e: OwlEmote): void; checkQuiet?(): Promise<void> }): void;
  minutes(): number;
  readonly running: boolean;
  readonly paused: boolean;
  readonly kind: Kind;
  readonly name: string;
  readonly until: number;
  readonly piece: Piece | null;
  readonly ended: Ended | null;
  left(now?: number): number;
  share(now?: number): number;
  readonly hushes: boolean;
  start(minutes?: number, name?: string, kind?: Kind): number;
  toggle(): void;
  add(minutes: number): void;
  stop(): void;
  setMinutes(minutes: number): void;
  tick(onScreen: boolean, now?: number): void;
}

/** Wakes up when a run is due to end, whatever the island is doing: folded and asleep it draws nothing. */
function arm() {
  clearTimeout(timer);
  Murmur.follow(!!run?.until && run.kind === "focus");
  timer = run?.until ? setTimeout(check, Math.max(0, run.until - Date.now()) + 30) : undefined;
}

/** A run that is over is said once: a chime, the pill, the mascot, and a notification for someone away. */
function check() {
  if (!run?.until) return;
  if (Date.now() < run.until) return arm(); // the clock moved
  const { kind, name, length } = run;
  const minutes = Math.round(length / 60_000);
  const { piece } = Focus;
  if (piece) void Bridge.hatDone(piece.yarn).then(() => Bridge.chatThought("hat"));
  run = null;
  arm();
  ended = { kind, name, minutes, hat: !!piece, seenAt: 0 };
  react?.("happy");
  const title = t(kind === "break" ? "focus.breakOver" : "focus.doneTitle");
  // Quiet hours may have begun since the last hook event: Rust is asked before the
  // chime and the line. When it can't say, the last known state stands.
  void (askQuiet?.() ?? Promise.resolve())
    .catch(() => {})
    .then(() => {
      Sound.play("focus");
      if (State.isQuiet) return;
      State.flash = { text: `⏱ ${title}`, tone: "ok", until: Date.now() + 6_000, word: true };
      setTimeout(() => State.notify(), 6_100);
      State.notify();
    });
  const body = kind === "break" ? t("focus.breakBody") : t("focus.doneBody", { n: minutes });
  void Bridge.notify("focus", title, name ? `${name}. ${body}` : body, State.mode === "expanded");
  State.notify();
}

export const Focus: FocusTimer = {
  /** What the mascot does, and how to learn whether it is quiet now. */
  connect(hooks: { react?(e: OwlEmote): void; checkQuiet?(): Promise<void> }) {
    react = hooks.react ?? react;
    askQuiet = hooks.checkQuiet ?? askQuiet;
  },
  minutes: () => clampFocus(State.settings.focusMinutes || 25),
  get running() {
    return !!run?.until;
  },
  get paused() {
    return !!run && !run.until;
  },
  get kind(): Kind {
    return run?.kind ?? "focus";
  },
  get name() {
    return run?.name ?? "";
  },
  /** When the run is over, on the clock; 0 while none runs. */
  get until() {
    return run?.until ?? 0;
  },
  /** The hat the mascot knits meanwhile. One that is to wear nothing knits none. */
  get piece(): Piece | null {
    if (!run?.until || run.kind !== "focus" || State.settings.mascotOutfit === "none") return null;
    return { from: run.until - run.length, until: run.until, yarn: nextYarn(State.settings.knitted) };
  },
  get ended() {
    return ended;
  },
  /** What is left, ms: of the run, or the length the next one has. */
  left(now = Date.now()): number {
    if (!run) return Focus.minutes() * 60_000;
    return Math.max(0, run.until ? run.until - now : run.left);
  },
  /** 0 to 1. */
  share: (now = Date.now()) => (run ? Focus.left(now) / run.length : 1),
  /** While it runs, only what needs the user is told (Settings → Notifications). */
  get hushes() {
    return Focus.running && run?.kind === "focus" && State.settings.focusHush !== false;
  },
  /** Starts one of `minutes`, held to the same bounds as everywhere; returns how long it is. */
  start(minutes = Focus.minutes(), name = "", kind: Kind = "focus"): number {
    const m = clampFocus(minutes);
    run = { kind, name: name.trim().slice(0, NAME_CHARS), length: m * 60_000, left: m * 60_000, until: Date.now() + m * 60_000 };
    ended = null;
    arm();
    State.notify();
    return m;
  },
  /** Starts it, pauses it, or goes on. */
  toggle() {
    if (!run) return void Focus.start();
    if (run.until) {
      run.left = Math.max(0, run.until - Date.now());
      run.until = 0;
    } else {
      run.until = Date.now() + run.left;
    }
    arm();
    State.notify();
  },
  /** More time for the one that runs or is paused. */
  add(minutes: number) {
    if (!run) return;
    const ms = Math.min(minutes * 60_000, FOCUS_MAX * 60_000 - Focus.left());
    if (ms <= 0) return;
    run.length += ms;
    if (run.until) run.until += ms;
    else run.left += ms;
    arm();
    State.notify();
  },
  /** Ends it without a word: the user did. */
  stop() {
    run = null;
    ended = null;
    arm();
    State.notify();
  },
  /** The length of the next one. */
  setMinutes(minutes: number) {
    const next = clampFocus(minutes);
    if (next === Focus.minutes()) return;
    State.settings.focusMinutes = next;
    void Bridge.setFocusMinutes(next);
    State.notify();
  },
  /** `onScreen`: the end stands where it is seen; after a while there it has been. */
  tick(onScreen: boolean, now = Date.now()) {
    if (run?.until && now >= run.until) check();
    if (!ended) return;
    if (!onScreen) ended.seenAt = 0;
    else if (!ended.seenAt) ended.seenAt = now;
    else if (now - ended.seenAt > DONE_SHOWN_MS) ended = null;
  },
};

/** "12:40"; over an hour "72:05". */
export function focusClock(ms: number): string {
  const s = Math.ceil(ms / 1_000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
