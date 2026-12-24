// The setup's trial request (src-tauri/src/practice.rs). The setup goes on behind the island, so the island folds as
// soon as the request is over, whichever way, instead of taking its time as it does after an agent's.

export class Trial {
  private over = "";

  /** Rust says that the one of this session is over: as a rule before the page has put its card away. */
  ended(session: string): void {
    this.over = session;
  }

  /** True once, as soon as it is over and its card is gone. */
  leaves(waiting: readonly { sessionId: string }[]): boolean {
    if (!this.over || waiting.some((a) => a.sessionId === this.over)) return false;
    this.over = "";
    return true;
  }
}
