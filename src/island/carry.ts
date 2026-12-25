// A hand on the island. A press on the folded island, or on the empty part of the open one's heading, opens it when
// it is let go of; once it has gone a few pixels it carries the island instead. Where the island goes then Rust says
// (src-tauri/src/carry.rs), which moves the window as well, and the two keep in step: the page draws its share of the
// way, says so, and only then the window takes that step. Without that the island flutters about its path, by as much
// as a hand goes in the time a page takes to draw.

import type { Seat, Went } from "../core/bridge";
import { Trail } from "../core/trail";

/** A press may go so far and is still a click; a finger never holds as still as a mouse. */
export const GOES = { mouse: 6, finger: 10 } as const;

/** `island-at`: where the island is to be drawn (src-tauri/src/carry.rs). */
export interface IslandAt {
  seat: Seat;
  /** How near the side is that it hangs from, or reaches for: 1 there, 0 where it floats. */
  near: number;
  /** The window waits until this one has been drawn; 0: nobody waits. */
  step: number;
  /** A hand has it, or it is on its way out of one. */
  held: boolean;
}

/** A press, as much of a pointer event as is needed. */
export interface Touch {
  pointerId: number;
  pointerType: string;
  clientX: number;
  clientY: number;
  screenX: number;
  screenY: number;
  timeStamp: number;
}

export interface Lift {
  /** Where the hand has hold of it: from its middle, and from its upper edge. */
  grip: [number, number];
  /** Nobody can ask the system where a finger or a pen is: the page tells. */
  finger: boolean;
}

/** What the hand has to do with. */
export interface Carries {
  rect(): { x: number; y: number; w: number; h: number };
  /** Rust: whether it can be carried here at all. */
  lift(by: Lift): Promise<boolean | null>;
  /** The finger has gone so far since the press. */
  goes(x: number, y: number): void;
  /** How fast it went then and how far from the press; null: the system has taken that away. */
  letGo(went: Went | null): void;
  /** To where it was picked up. */
  back(): void;
  drawn(step: number): void;
  draw(seat: Seat, near: number): void;
  /** A press that stayed where it was. */
  click(): void;
  /** Somebody presses it, and doesn't any more. */
  pressed(on: boolean): void;
  held(on: boolean): void;
}

export class Hand {
  /** From the lift until the island stands again. */
  holds = false;
  private press: Touch | null = null;
  /** The hand has let go, and the island is still on its way. */
  private free = false;
  private next: IslandAt | null = null;
  private readonly trail = new Trail();
  /** How the hand has ended, said again once Rust has it: of a quick throw it hears before that, and nobody listens yet. */
  private word: (() => void) | null = null;
  private readonly island: Carries;
  /** With the next picture, and as soon as that has been handed on. */
  private readonly frame: (then: () => void) => void;
  private readonly after: (then: () => void) => void;

  constructor(
    island: Carries,
    frame: (then: () => void) => void = (then) => void requestAnimationFrame(then),
    after: (then: () => void) => void = (then) => void setTimeout(then, 0),
  ) {
    this.island = island;
    this.frame = frame;
    this.after = after;
  }

  down(at: Touch) {
    if (this.holds || this.press) return;
    this.press = at;
    this.trail.pressed(at.timeStamp, at.screenX, at.screenY);
    this.island.pressed(true);
  }

  /** Whether the hand carries it now, or has just begun to. */
  move(at: Touch): boolean {
    const from = this.press;
    if (!from || at.pointerId !== from.pointerId) return false;
    this.trail.moved(at.timeStamp, at.screenX, at.screenY);
    const finger = from.pointerType !== "mouse";
    const [x, y] = [at.screenX - from.screenX, at.screenY - from.screenY];
    if (this.holds) {
      if (finger && !this.free) this.island.goes(x, y);
      return true;
    }
    if (Math.hypot(x, y) <= GOES[finger ? "finger" : "mouse"]) return false;
    const { x: left, y: top, w } = this.island.rect();
    this.island.pressed(false);
    this.holds = true;
    this.free = false;
    this.word = null;
    this.island.held(true);
    void this.island.lift({ grip: [from.clientX - left - w / 2, from.clientY - top], finger }).then((can) => {
      if (can) this.word?.();
      else this.over();
    });
    return true;
  }

  /** The button is up, or the finger off. `lost`: the system has taken the press away, and it was no click. */
  up(at: Touch, lost = false) {
    const from = this.press;
    if (!from || at.pointerId !== from.pointerId) return;
    this.press = null;
    if (this.holds) {
      if (this.free) return;
      this.trail.moved(at.timeStamp, at.screenX, at.screenY);
      const went: Went | null = lost ? null : { speed: this.trail.speed(at.timeStamp), by: [at.screenX - from.screenX, at.screenY - from.screenY] };
      return this.ends(() => this.island.letGo(went));
    }
    this.island.pressed(false);
    if (!lost) this.island.click();
  }

  /** Escape, or the other button, while it is carried. False when there was nothing to call off. */
  back(): boolean {
    if (!this.holds || this.free) return false;
    this.ends(() => this.island.back());
    return true;
  }

  private ends(word: () => void) {
    this.free = true;
    this.word = word;
    word();
  }

  at(where: IslandAt) {
    if (!where.held) {
      this.next = null;
      this.island.draw(where.seat, where.near);
      return this.over();
    }
    const waits = this.next !== null;
    this.next = where;
    if (!waits) this.frame(() => this.draws());
  }

  private draws() {
    const now = this.next;
    if (!now) return;
    this.next = null;
    this.island.draw(now.seat, now.near);
    // Not before the picture has been handed on, and not a picture later: the word needs its time, too. Filmed at
    // 60 frames a second that kept the two closest.
    if (now.step) this.after(() => this.island.drawn(now.step));
  }

  private over() {
    if (!this.holds) return;
    this.holds = false;
    this.free = false;
    this.word = null;
    this.press = null;
    this.island.held(false);
  }
}
