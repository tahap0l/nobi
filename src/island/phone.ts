// Work from the phone, on the island's side (src-tauri/src/phone/work.rs). Rust asks what only this page knows, at that
// moment and for that one answer; and what was done from there stands here for a moment, on the session's timeline, and
// with whatever its agent hasn't read yet.

import { byNeed } from "../core/attention";
import { IslandBridge, onEvent, type Stopping } from "../core/bridge";
import { current, type PlanName, type WindowKey } from "../core/limits";
import { changedIn, diffIn, howItIs, numbered, saysLast, within, type Changed, type Desk, type DeskSession } from "../core/phone";
import { Plans } from "../core/planned";
import { projectOf as projectOfPlan, standsSaid } from "../core/planned-said";
import { State, type FlashTone, type Session } from "../core/state";
import { t } from "../i18n/island";
import { refreshAgents, sendsNow } from "../ui/launcher";
import { limitText, resetNote } from "../ui/limit-text";
import { agentName, canStopNow } from "../ui/tell";
import { stateLabel } from "../ui/views";
import { hasOutcome, outcomeOf, projectOf } from "./phone-line";
import { planWaits } from "./planned";

// ── What it is asked ─────────────────────────────────────────────────────────

const WINDOWS: readonly WindowKey[] = ["fiveHour", "sevenDay"];
const PLANS: readonly [PlanName, string][] = [["claude", "Claude"], ["codex", ""]];

/** "Claude · 5-hour limit 41% · resets 17:14", a line for each window that runs. */
function limitsNow(now: number): string[] {
  return PLANS.flatMap(([plan, name]) => WINDOWS.flatMap((key) => {
    const window = current(State.plans[plan] ?? null, key, now);
    if (!window) return [];
    const resets = window.resetsAt ? resetNote(window.resetsAt, new Date(now)) : "";
    return [[name, limitText({ plan, key, window }), resets].filter(Boolean).join(" · ")];
  }));
}

/** "tomorrow, 03:00 · Codex · api": when, who and where. What they are to do is their user's own words, and isn't said. */
const plannedNow = (now: number): string[] =>
  Plans.all()
    .filter((one) => !one.paused || one.run)
    .map((one) => [standsSaid(one, planWaits(one), new Date(now)).says, one.agent, projectOfPlan(one)].filter(Boolean).join(" · "));

/** Which one of its project each was the last time somebody asked. */
let numbers: ReadonlyMap<string, number> = new Map();

function onDesk(s: Session): DeskSession {
  const no = numbers.get(s.id) ?? 1;
  return {
    id: s.id,
    name: no > 1 ? `${projectOf(s)} ${no}` : projectOf(s),
    agent: agentName(s),
    is: howItIs(s, State.approvals.some((a) => a.sessionId === s.id)),
    stands: [stateLabel(s), s.over && hasOutcome(s) ? outcomeOf(s) : ""].filter(Boolean).join(" · "),
    says: saysLast(s),
    stops: canStopNow(s) && !s.stopping,
    pictures: s.pictures.map(({ id, file }) => ({ id, file })),
  };
}

export function deskNow(now = Date.now()): Desk {
  const inOrder = [...State.sessions].sort((a, b) => a.startedAt - b.startedAt);
  numbers = numbered(inOrder.map((s) => ({ id: s.id, project: projectOf(s) })), numbers);
  return {
    paused: State.paused,
    sessions: [...State.sessions].sort(byNeed).map(onDesk),
    limits: limitsNow(now),
    planned: plannedNow(now),
    ...sendsNow(),
  };
}

type Asks = { ask: number } & ({ what: "desk" } | { what: "changes"; session: string } | { what: "diff"; session: string; file: string });

/** Rust waits three seconds for an answer (bench.rs). */
const LOOKS = 1_000;

export async function answerTo(asks: Asks): Promise<Desk | Changed[] | string | null> {
  if (asks.what === "desk") {
    // The launcher looks for the agents as it opens, and there nobody opens it: one may have come since Nobi began.
    await within(refreshAgents(), LOOKS);
    return deskNow();
  }
  const s = State.session(asks.session);
  // What was changed on another machine is read there, or here.
  if (!s || s.far) return null;
  return asks.what === "changes" ? changedIn(s) : diffIn(s, asks.file);
}

// ── What was done from there ─────────────────────────────────────────────────

export interface PhoneHost {
  flash(text: string, tone: FlashTone, ms?: number, word?: boolean, who?: string): void;
  /** These stop now, and get to nothing more of what they were told. Their names. */
  halts(stopping: readonly Stopping[]): string[];
}

export type Did =
  /** `id`: it waits for its agent's next step. */
  | { what: "told"; session: string; text: string; picture: boolean; id: number | null }
  /** That one waits for an answer at the computer first. */
  | { what: "held"; session: string; id: number }
  | { what: "stopped"; session: string }
  | { what: "started"; name: string; project: string }
  /** It is off: switched off there, or as too much that was wrong came at once. */
  | { what: "closed" | "flood" };

/** So much of a message stands on the island and on the timeline; there the whole of it is a hover away. */
const MOST = 90;
const short = (text: string): string => {
  const signs = Array.from(text.replace(/\s+/g, " ").trim());
  return signs.length > MOST ? `${signs.slice(0, MOST - 1).join("").trimEnd()}…` : signs.join("");
};

export function did(host: PhoneHost, news: Did): void {
  const s = "session" in news ? State.session(news.session) : undefined;
  /** To be read: it may be somebody else who has the phone. Whoever wants quiet has it on the timeline and in the history. */
  const say = (text: string) => void (State.isQuiet || host.flash(text, "info", undefined, true, s?.id));
  switch (news.what) {
    case "told": {
      if (!s) break;
      const text = news.text || t("phone.picture");
      if (news.id !== null) s.told.push({ id: news.id, text: news.text, ...(news.picture ? { files: [t("phone.picture")] } : {}) });
      // They have seen what they answer.
      s.fresh = false;
      State.step(s, t("step.phone", { text: short(text) }), undefined, t("step.phone", { text }));
      say(t("fl.phoneTold", { name: s.name, text: short(text) }));
      break;
    }
    case "held":
      if (s) s.told = s.told.filter(({ id }) => id !== news.id);
      break;
    case "stopped":
      if (!s) break;
      State.step(s, t("step.phoneStops"));
      say(t("fl.phoneStops", { name: s.name }));
      break;
    case "started":
      say(t("fl.phoneStarts", { agent: news.name, project: news.project }));
      break;
    // Whoever sits here has to know that nobody listens to the phone any more, and why.
    case "closed":
      host.flash(t("fl.phoneOff"), "info", undefined, true);
      break;
    case "flood":
      host.flash(t("fl.phoneFlood"), "warn", 12_000, true);
      break;
  }
  State.notify();
}

export function hearPhone(host: PhoneHost): void {
  void onEvent<Asks>("phone-asks", async (asks) => void IslandBridge.phoneTells(asks.ask, await answerTo(asks)));
  void onEvent<Did>("phone-did", (news) => did(host, news));
  void onEvent<Stopping>("phone-stops", (stopping) => void host.halts([stopping]));
}
