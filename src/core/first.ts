// The first days with Nobi: what the island shows and says once to whoever has never used it here before. A
// request nobody made comes first (src-tauri/src/practice.rs). Then the island asks whether to watch the user's
// agents, says what comes next once it does, and offers the drill when an agent has done its first piece of work.
// Whoever comes from an older Nobi has no record here, and hears nothing of it.

const KEY = "nobi.first";
/** The drill is offered in the first week, or not at all. */
const WEEK_MS = 7 * 24 * 3_600_000;
/** An island that was open for less than this has told nobody anything. */
const READ_MS = 1_500;

export interface FirstDays {
  /** When Nobi was started here for the first time. */
  since: number;
  /** The first request has been seen, or isn't needed any more. */
  seen: boolean;
  /** An agent has been heard from. */
  met: boolean;
  /** An agent has come to the end of a turn. */
  turned: boolean;
  /** What comes next has been said. */
  next: boolean;
  /** The drill has been offered. */
  drill: boolean;
}

/** What was kept, or null: this isn't somebody's beginning, or nobody can tell. */
export function readDays(kept: string | null): FirstDays | null {
  try {
    const { since, seen, met, turned, next, drill } = JSON.parse(kept ?? "") as Partial<FirstDays>;
    if (typeof since !== "number" || !Number.isFinite(since)) return null;
    return { since, seen: seen === true, met: met === true, turned: turned === true, next: next === true, drill: drill === true };
  } catch {
    return null;
  }
}

class Beginning {
  private days: FirstDays | null = null;
  /** The question stands on the island, or has been answered with yes: then the setup goes on with it. */
  private asking: boolean | "yes" = false;
  /** What is on the open island to be read, and since when (performance.now()). */
  private shown: { what: "next" | "drill"; at: number } | null = null;

  /** As the island starts. `begins`: nobody has used Nobi here before. `welcomed`: they have been through the setup, or left it. */
  start(begins: boolean, welcomed: boolean): void {
    this.days = null;
    try {
      this.days = readDays(localStorage.getItem(KEY));
    } catch {
      /* storage is off: nothing is said, rather than everything at every start */
    }
    if (begins && !this.days) this.keep({ since: Date.now(), seen: false, met: false, turned: false, next: false, drill: false });
    if (welcomed) this.note("seen");
  }

  private keep(days: FirstDays): void {
    this.days = days;
    try {
      localStorage.setItem(KEY, JSON.stringify(days));
    } catch {
      /* as above */
    }
  }

  /** Something of it has come to pass (FirstDays). */
  note(what: Exclude<keyof FirstDays, "since">): void {
    if (this.days && !this.days[what]) this.keep({ ...this.days, [what]: true });
  }

  /** The first request is still to come. */
  get due(): boolean {
    return !!this.days && !this.days.seen;
  }

  /** None of the user's agents has been heard from yet. */
  get isNew(): boolean {
    return !!this.days && !this.days.met;
  }

  /** The first request was answered: the question comes. */
  asks(): void {
    this.asking = true;
  }

  /** The setup is on its way. */
  yes(): void {
    if (this.asking) this.asking = "yes";
  }

  /**
   * What has the island to itself now, without the sessions and the cards: the question whether to watch the user's
   * agents, or, with one connected (`hooked`), how its first request comes here.
   */
  word(hooked: boolean): "asks" | "next" | null {
    if (!hooked) return this.asking ? "asks" : null;
    return this.isNew && !this.days?.next ? "next" : null;
  }

  /** Whether the empty island offers the drill. */
  offersDrill(now = Date.now()): boolean {
    const { days } = this;
    return !!days && days.turned && !days.drill && now - days.since < WEEK_MS;
  }

  /** `what` is on the open island; null: it isn't any more. */
  shows(what: "next" | "drill" | null): void {
    if (what !== (this.shown?.what ?? null)) this.shown = what && { what, at: performance.now() };
  }

  /** The island folds: what stood there long enough to be read has been said. True: the question went unanswered, and the first start is over. */
  folds(): boolean {
    const { shown, asking } = this;
    this.shown = null;
    this.asking = false;
    if (shown && performance.now() - shown.at >= READ_MS) this.note(shown.what);
    return asking === true;
  }
}

export const First = new Beginning();
