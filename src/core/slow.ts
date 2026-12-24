// What slows the computer down, by fixed rules out of what was measured (src-tauri/src/programs.rs), and
// nothing else. The worst comes first; what isn't measured isn't said.

import type { Disk, Load, Program } from "./bridge";

export type Cause =
  | { why: "disk"; free: number }
  /** `key`: which of the takers it is. */
  | { why: "memory"; key: string; agent: string | null; name: string; memory: number }
  | { why: "agents"; cpu: number }
  | { why: "program"; key: string; name: string; cpu: number }
  /** Nobody in particular: there is just a lot going on. */
  | { why: "many"; cpu: number }
  | { why: "system" | "hot" | "saving" };

const GB = 1024 ** 3;
/** Under this the system itself has no room to work in. */
const NO_ROOM = 5 * GB;
/** Seconds that have to be looked at before anything is said: what has just begun is no cause yet. */
export const ENOUGH = 3;

/** A program or an agent, whichever, with what it takes. */
export interface Taker {
  /** Its own for as long as it runs. */
  key: string;
  /** The session, where it is an agent. */
  agent: string | null;
  program: Program | null;
  busiest: string;
  cpu: number;
  memory: number;
}

/** The one that takes most of either first. Memory slows nobody down while there is enough of it. */
export function takers(load: Load): Taker[] {
  const rank = (t: Taker) => Math.max(t.cpu, (t.memory / Math.max(1, load.memory)) * (load.short ? 100 : 50));
  return [
    ...load.agents.map((a): Taker => ({ key: a.id, agent: a.id, program: null, busiest: a.busiest, cpu: a.cpu, memory: a.memory })),
    ...load.programs.map((p): Taker => ({ key: `p${p.id}`, agent: null, program: p, busiest: p.busiest, cpu: p.cpu, memory: p.memory })),
  ].filter((t) => rank(t) >= 0.5).sort((a, b) => rank(b) - rank(a));
}

const most = <T>(all: readonly T[], of: (one: T) => number): T | undefined =>
  all.reduce<T | undefined>((best, one) => (best && of(best) >= of(one) ? best : one), undefined);

/** Everything that stands in the way, the worst first; none: nothing does. */
export function whySlow(load: Load, disk?: Disk): Cause[] {
  const out: Cause[] = [];
  if (disk && disk.free < NO_ROOM) out.push({ why: "disk", free: disk.free });
  const all = takers(load);
  const big = most(all, (t) => t.memory);
  if (load.short && big) out.push({ why: "memory", key: big.key, agent: big.agent, name: big.program?.name ?? "", memory: big.memory });
  /** Half of it all, or a good part while next to nothing is left. */
  const heavy = (cpu: number) => cpu >= 50 || (cpu >= 30 && load.cpu >= 80);
  const agents = load.agents.reduce((sum, a) => sum + a.cpu, 0);
  if (heavy(agents)) out.push({ why: "agents", cpu: agents });
  const top = most(all.filter((t) => t.program), (t) => t.cpu);
  // On a computer of few processors one of them is a good part as well.
  if (top && (heavy(top.cpu) || (load.cores <= 4 && top.cpu * load.cores >= 90))) out.push({ why: "program", key: top.key, name: top.program!.name, cpu: top.cpu });
  if (heavy(load.system)) out.push({ why: "system" });
  if (load.cpu >= 85 && !out.some((c) => c.why === "agents" || c.why === "program" || c.why === "system")) out.push({ why: "many", cpu: load.cpu });
  if (load.hot) out.push({ why: "hot" });
  if (load.saving) out.push({ why: "saving" });
  return out;
}
