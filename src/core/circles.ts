// Whether an agent is going around in circles: the same steps with the same results, or
// one failure after the other. hooks.ts feeds it every call of a turn as it ends, and
// says what it finds.
//
// Only what an agent does tells it, never what it says, and it is made to be right when
// it does speak. Running the tests after every change is work, and so is waiting for a
// build: a loop is one only when nothing new comes of it. Pure, for the tests.

export type Circle =
  /** The same one to three calls over and over, each with the same result. */
  | { kind: "same"; steps: number; times: number; what: string }
  /** One call that failed each time it was made. */
  | { kind: "failing"; times: number; what: string }
  /** Nothing works, whatever it tries. */
  | { kind: "stuck"; times: number }
  /** The same edit, made and undone and made again. */
  | { kind: "undone"; times: number; what: string };

/** A call that has ended. */
export interface Ended {
  tool: string;
  input: Record<string, unknown>;
  failed: boolean;
  /** It changed a file. */
  changed: boolean;
  /** Stands for its result (result.rs `nobi_same`); "" when its agent gives none. */
  same: string;
  /** The relay cut its arguments: two of these can't be told apart. */
  cut: boolean;
}

/** How often is too often. */
const SAME = 4;
const FAILING = 5;
const STUCK = 6;
const UNDONE = 3;
/** The longest circle looked for, in calls. */
const LONGEST = 3;

/** One agent's turn so far. */
export interface Rounds {
  /** The last calls and what came of them. */
  recent: string[];
  /** How often each call has failed since it last worked. */
  failed: Map<string, number>;
  /** How often each edit was made. */
  made: Map<string, number>;
  /** Failures one after the other. */
  row: number;
  /** Circles closed since something was changed. */
  closed: number;
  /** What was said already, and at which count. */
  said: Map<string, number>;
}

export function newRounds(): Rounds {
  return { recent: [], failed: new Map(), made: new Map(), row: 0, closed: 0, said: new Map() };
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** The file, address or command a call is about. */
function target({ tool, input }: Ended): string {
  return tool === "Bash" || tool === "PowerShell"
    ? core(text(input.command))
    : text(input.file_path) || text(input.notebook_path) || text(input.url) || text(input.query) || text(input.pattern);
}

/**
 * What a command is without what an agent varies from one try to the next: the folder
 * it goes to first, and what it does with the output.
 */
export function core(command: string): string {
  let rest = command.trim();
  for (let next = rest; ; rest = next) {
    next = rest.replace(/^cd\s+("[^"]*"|'[^']*'|\S+)\s*(&&|;)\s*/, "");
    if (next === rest) break;
  }
  return rest.replace(/\s+(2>&1|\|\s*(tail|head|grep|cat|less|tee)\b).*$/s, "").replace(/\s+/g, " ").trim();
}

/**
 * Tools that wait, look at something that changes by itself, or speak with the user:
 * made again and again without anything being wrong.
 */
const WAITS = /^(BashOutput|TaskOutput|Task(Get|List|Create|Update)|Monitor|Kill(Shell|Bash)|AskUserQuestion|ExitPlanMode|TodoWrite|TodoRead|wait\w*)$/;
const WAITING =
  /\b(sleep|wait|watch|until|while|timeout|ping|tail|curl|ps|pgrep|lsof|top|jobs|Start-Sleep|kubectl|docker|systemctl|journalctl|tmux|screen|adb|xdotool)\b|--(watch|wait|follow)\b|\bgh\s+(run|pr\s+(checks|view|status))\b/;

function waits({ tool, input }: Ended): boolean {
  return WAITS.test(tool) || ((tool === "Bash" || tool === "PowerShell") && WAITING.test(text(input.command)));
}

/** A text itself, or, of a long one, its length and 64 bits made of it: a turn may hold thousands of edits, each with two texts. */
function brief(text: string): string {
  if (text.length <= 160) return text;
  let [a, b] = [0x811c9dc5, 0x2f6b3a91];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul((b << 5) ^ (b >>> 27) ^ c, 0x5bd1e995);
  }
  return `${text.length}:${(a >>> 0).toString(36)}:${(b >>> 0).toString(36)}`;
}

/** Notes a call that ended, and says whether it closes a circle worth telling. */
export function ended(rounds: Rounds, call: Ended): Circle | null {
  const what = target(call);
  const input = brief(JSON.stringify(call.input));
  const id = `${call.tool}\u0000${what ? brief(what) : input}`;
  const whole = `${call.tool}\u0000${input}`;

  if (call.failed) {
    rounds.row++;
    if (!call.cut) rounds.failed.set(id, (rounds.failed.get(id) ?? 0) + 1);
  } else {
    rounds.row = 0;
    if (rounds.failed.delete(id)) rounds.said.delete(`call ${id}`);
  }

  let made = 0;
  if (call.changed && !call.failed) {
    // Something is new: what it did before is no circle any more.
    rounds.recent = [];
    rounds.closed = 0;
    rounds.said.delete("going");
    if (!call.cut) rounds.made.set(whole, (made = (rounds.made.get(whole) ?? 0) + 1));
  } else if (waits(call) || !call.same || call.cut) {
    rounds.recent = [];
  } else {
    rounds.recent.push(`${whole}\u0000${call.same}`);
    if (rounds.recent.length > LONGEST * SAME) rounds.recent.shift();
  }

  const failed = rounds.failed.get(id) ?? 0;
  const steps = circling(rounds.recent);
  const shown = what || call.tool;
  if (made >= UNDONE) return say(rounds, `made ${whole}`, { kind: "undone", times: made, what: shown });
  if (steps) {
    // Counted from here: the next one takes as many calls again.
    rounds.recent = [];
    rounds.closed++;
  }
  // The same call over and over may fail as well: that is one thing to tell, not two.
  if (failed >= FAILING) return say(rounds, `call ${id}`, { kind: "failing", times: failed, what: shown });
  if (steps) {
    const times = rounds.closed * SAME;
    return say(rounds, steps > 1 ? "going" : `call ${id}`, { kind: "same", steps, times, what: shown });
  }
  if (rounds.row >= STUCK) return say(rounds, "row", { kind: "stuck", times: rounds.row });
  return null;
}

/** Whether a call that ended leads out of the circle that was told. */
export function leaves(circle: Circle, call: Ended): boolean {
  if (call.failed) return false;
  switch (circle.kind) {
    case "stuck":
      return true;
    case "failing":
      return target(call) === circle.what || call.tool === circle.what;
    case "same":
      return call.changed || (circle.steps === 1 && !waits(call) && target(call) !== circle.what);
    case "undone":
      return false;
  }
}

/** How many calls the last ones go around in; 0 when they don't. */
function circling(recent: string[]): number {
  for (let steps = 1; steps <= LONGEST; steps++) {
    const last = recent.slice(-steps * SAME);
    if (last.length < steps * SAME) return 0;
    if (new Set(last).size === steps && last.every((call, i) => i < steps || call === last[i - steps])) return steps;
  }
  return 0;
}

/**
 * Told once, and again when it has gone on for twice as long: the user knows, and may
 * have good reasons.
 */
function say(rounds: Rounds, key: string, circle: Circle): Circle | null {
  if (circle.times < (rounds.said.get(key) ?? 0) * 2) return null;
  rounds.said.set(key, circle.times);
  return circle;
}
