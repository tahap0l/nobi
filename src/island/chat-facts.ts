// What the mascot may be asked about the work: "what happened while I was out", "how long have we been at it". The
// bubble asks as it opens (src/talk/chat.ts), and this page, which hears of every session, answers. Names and counts
// only, no command and no path, and nothing of it is kept. Beside them go the agents that can be sent off from there
// (src/talk/send-off.ts), and the sessions that a picture can be sent to (src/talk/send-to.ts).

import { Bridge, IslandBridge, onEvent } from "../core/bridge";
import type { IslandFacts } from "../core/chat-facts";
import { workday } from "../core/long-day";
import { LONG_TURN_MS } from "../core/letter";
import { State } from "../core/state";
import type { SendSession } from "../core/enclosed";
import { latersNow, sendsNow } from "../ui/launcher";
import { agentName } from "../ui/tell";
import { canTake } from "./enclosed";
import { happens } from "./muse";
import { waiting } from "./nudges";

/** The midnights from six days ago to the next one: the history counts by the week (recap.ts). */
export const aWeekUpTo = (now: Date): number[] => Array.from({ length: 8 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i).getTime());

/** So many sessions stand in the bubble to send a picture to: whoever was at work before those has been let go of. */
const MOST_SESSIONS = 5;

/** Those that can be told of a picture, the one that was at work last first. */
export const sessionsToSend = (): SendSession[] =>
  State.sessions.filter(canTake).sort((a, b) => b.lastEventAt - a.lastEventAt).slice(0, MOST_SESSIONS).map((s) => ({ id: s.id, name: s.name, agent: agentName(s) }));

/** Without what the history has to say. */
export function factsNow(now = Date.now()): IslandFacts {
  const [first] = waiting();
  return {
    works: State.sessions.filter((s) => s.state === "working" || s.state === "thinking").map((s) => s.name),
    done: State.sessions.filter((s) => s.fresh && (s.state === "finished" || s.state === "error"))
      .sort((a, b) => b.stateSince - a.stateSince).map((s) => ({ name: s.name, failed: s.state === "error" })),
    waits: first ? { name: first.session, ms: now - first.since } : null,
    longMs: workday.lasts(now),
    decided: null,
  };
}

/** Once all is over that went on for an hour, the quiet is worth a word. Of a long turn the mascot brings a letter (letters.ts). */
const LONG_RUN_MS = 60 * 60_000;
const CALM_MS = 5 * 60_000;
let calm: number | undefined;

/** A turn has ended by itself, after `ms`. */
export function turnOver(ms: number, now = Date.now()): void {
  const goesOn = () => State.sessions.some((s) => s.state === "working" || s.state === "thinking") || waiting().length > 0;
  happens(ms >= LONG_TURN_MS ? "long" : "finished", now);
  window.clearTimeout(calm);
  if (workday.lasts(now) < LONG_RUN_MS || goesOn()) return;
  calm = window.setTimeout(() => {
    if (goesOn()) return;
    happens("over");
    if (!State.paused) void Bridge.chatThought("calm");
  }, CALM_MS);
}

export function hearChat(): void {
  void onEvent("chat-facts-wanted", async () => {
    const now = new Date();
    const facts = factsNow();
    // The bubble doesn't wait for the history: it hears of the rest at once, and of that when it has come.
    const [sends, later, sessions] = [sendsNow(), latersNow(), sessionsToSend()];
    void Bridge.chatFacts(JSON.stringify({ ...facts, sends, later, sessions }));
    const week = await IslandBridge.recap(aWeekUpTo(now), now.getTimezoneOffset()).catch(() => null);
    const today = week?.days[6];
    if (today && today.allow + today.deny) void Bridge.chatFacts(JSON.stringify({ ...facts, sends, later, sessions, decided: { allowed: today.allow, denied: today.deny } }));
  });
}
