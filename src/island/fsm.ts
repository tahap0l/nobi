// Island open/close state machine: hidden → petit (compact) → home (expanded),
// plus the launch greeting ("selam").
// No DOM, no Tauri: it only reports transitions.

export type FsmState = "hidden" | "petit" | "home" | "selam";

export class IslandStateMachine {
  state: FsmState = "hidden";

  onTransition: ((from: FsmState, to: FsmState) => void) | null = null;

  /** home → petit delay, seconds. */
  homeToPetitDelay = 15;
  /** selam → petit once the greeting animation ends (no hover). */
  greetAutoCollapseDelay = 0.6;
  /** selam → petit while the mouse hovers the greeting. */
  greetHoverCollapseDelay = 10;
  /** An alert waiting for an answer stays open, even when the mouse leaves. */
  pinned = false;
  /** The mouse resting on the folded island for this long opens it, in ms; null: only a click does. */
  hoverOpens: number | null = null;

  /** The open island folds in so many seconds unless the mouse comes back; null: not any more. */
  onFolding: ((seconds: number | null) => void) | null = null;

  private homeCollapse: number | null = null;
  private hoverOpen: number | null = null;
  private greetCollapse: number | null = null;

  // ── Inputs ──────────────────────────────────────────────────────────────────

  launch() {
    this.cancelTimers();
    this.transition("selam");
  }

  mouseEntered() {
    switch (this.state) {
      case "hidden":
        this.cancelTimers();
        this.transition("petit");
        this.scheduleHoverOpen();
        break;
      case "petit":
        this.scheduleHoverOpen();
        break;
      case "home":
        this.clear("homeCollapse");
        break;
      case "selam":
        this.scheduleGreetCollapse(this.greetHoverCollapseDelay);
        break;
    }
  }

  mouseLeft() {
    switch (this.state) {
      case "hidden":
        break;
      case "petit":
        this.clear("hoverOpen");
        break;
      case "home":
        this.scheduleHomeCollapse();
        break;
      case "selam":
        this.clear("greetCollapse");
        this.transition("petit");
        break;
    }
  }

  click() {
    if (this.state !== "petit") return;
    this.cancelTimers();
    this.transition("home");
  }

  /** Greeting animation finished (T.end). Doesn't override a running hover timer. */
  greetComplete() {
    if (this.state !== "selam") return;
    if (this.greetCollapse == null) this.scheduleGreetCollapse(this.greetAutoCollapseDelay);
  }

  /** Non-alert work event: show compact from hidden. */
  reveal() {
    if (this.state !== "hidden") return;
    this.cancelTimers();
    this.transition("petit");
  }

  /** Alert or explicit request: open straight to expanded. */
  forceHome() {
    this.cancelTimers();
    this.transition("home");
  }

  /// Explicit close (OK button, Escape, an alert being answered).
  forcePetit() {
    this.cancelTimers();
    this.transition("petit");
  }

  forceHidden() {
    this.cancelTimers();
    this.transition("hidden");
  }

  // ── Timers ──────────────────────────────────────────────────────────────────

  private scheduleHoverOpen() {
    this.clear("hoverOpen");
    if (this.hoverOpens == null) return;
    this.hoverOpen = window.setTimeout(() => {
      this.hoverOpen = null;
      this.click();
    }, this.hoverOpens);
  }

  private scheduleHomeCollapse() {
    this.clear("homeCollapse");
    if (this.pinned) return;
    this.onFolding?.(this.homeToPetitDelay);
    this.homeCollapse = window.setTimeout(() => {
      this.homeCollapse = null;
      this.onFolding?.(null);
      // Pinned since the mouse left (a card arrived, the keyboard came back): stay.
      if (this.state === "home" && !this.pinned) this.transition("petit");
    }, this.homeToPetitDelay * 1000);
  }

  private scheduleGreetCollapse(delay: number) {
    this.clear("greetCollapse");
    this.greetCollapse = window.setTimeout(() => {
      this.greetCollapse = null;
      if (this.state === "selam") this.transition("petit");
    }, delay * 1000);
  }

  private clear(which: "homeCollapse" | "greetCollapse" | "hoverOpen") {
    const id = this[which];
    if (id == null) return;
    window.clearTimeout(id);
    this[which] = null;
    if (which === "homeCollapse") this.onFolding?.(null);
  }

  cancelTimers() {
    this.clear("homeCollapse");
    this.clear("greetCollapse");
    this.clear("hoverOpen");
  }

  private transition(next: FsmState) {
    if (next === this.state) return;
    const from = this.state;
    this.state = next;
    this.onTransition?.(from, next);
  }
}
