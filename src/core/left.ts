// What a session left running: a dev server, a watcher, whatever goes on after its agent's turn. Two know of it: the
// agent, which says so as its turn ends (Claude Code), and Nobi, which looks at what runs while somebody has the
// session before them (running.rs) and finds what the agent has lost sight of as well. Pure: no DOM, no clock.

import type { Left, LookAt } from "./bridge";
import type { Session } from "./state";

/** Something an agent says it has in the back. */
export interface BackTask {
  /** What the agent calls it. */
  id: string;
  /** The command, "" for one that is none (an agent in the cloud). */
  command: string;
  /** What it is there for, in the agent's words. */
  what: string;
}

/** Work that belongs to the turn: another agent, or a whole workflow of them. It holds the turn's end back. */
const HELPERS = new Set(["subagent", "workflow"]);
/** More than anybody leaves running. */
const MOST = 20;

const text = (value: unknown, most: number) => (typeof value === "string" ? value.slice(0, most) : "");

/** What Claude Code's Stop has under `background_tasks`: the helpers, and all else that goes on. Null: it doesn't say. */
export function backTasks(told: unknown): { helpers: number; tasks: BackTask[] | null } {
  if (!Array.isArray(told)) return { helpers: 0, tasks: null };
  const on = told.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && (x.status ?? "running") === "running");
  const rest = on.filter((x) => !HELPERS.has(text(x.type, 40)));
  return {
    helpers: on.length - rest.length,
    tasks: rest.slice(0, MOST).map((x) => ({ id: text(x.id, 64), command: text(x.command, 4_000), what: text(x.description, 200) })),
  };
}

type Leaves = Pick<Session, "id" | "tasks" | "left" | "over">;

/** Something only its agent knows of: no process of its own, or none that can be seen from here. */
const onItsWord = (task: BackTask): Left => ({ id: 0, task: task.id, command: task.command || task.what, ports: [], since: 0, stop: false });

/** All that goes on: what Nobi saw last, else what the agent said. */
export function leftOf(s: Leaves): Left[] {
  const tasks = s.tasks ?? [];
  return s.left ? [...s.left, ...tasks.filter((task) => !task.command && task.what).map(onItsWord)] : tasks.filter((task) => task.command || task.what).map(onItsWord);
}

/** How many of them, for whoever only names the session. */
export const stillRunning = (s: Leaves): number => leftOf(s).length;

/** What Rust has to know to look. */
export const lookAt = (s: Leaves): LookAt => ({
  session: s.id,
  tasks: s.tasks && s.tasks.filter((task) => task.command).map(({ id, command }) => ({ id, command })),
  over: s.over,
});

/** The same thing in two looks: by its process, else by the agent's name for it. */
export const sameLeft = (a: Left, b: Left): boolean => (a.id ? a.id === b.id : !b.id && a.task === b.task);

/** Whether two looks saw the same, but for how long it has been. */
export const sameLefts = (a: Left[] | null, b: Left[] | null): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Ports where no browser finds anything: databases, brokers, a debugger. They are named like the others, and lead
 * nowhere.
 */
const NO_PAGES = new Set([1433, 1521, 3306, 5432, 5433, 5672, 6379, 9092, 9229, 11211, 27017]);

export const hasPage = (port: number): boolean => !NO_PAGES.has(port);
