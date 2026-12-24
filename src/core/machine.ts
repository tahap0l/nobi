// Who takes the computer's processor and memory (src-tauri/src/programs.rs) and what it has left
// (machine.rs), for the island's card and the mascot's bubble. Read only while somebody looks.

import { Bridge, type Load, type Machine } from "./bridge";
import { Reading } from "./readings";
import { ENOUGH } from "./slow";
import { State } from "./state";

/** A first look says nothing yet: the next one follows on its heels. */
export const FIRST_MS = 350;

/** What is measured since the last look, again and again: the first look only begins it. */
export class Measured<T> extends Reading<T> {
  /** The last answer that says something. */
  shown: T | null = null;

  /** `begins`: that answer was only a beginning. `hurry`: it doesn't say enough yet. */
  constructor(ask: () => Promise<T | null>, begins: (value: T) => boolean, hurry: (value: T) => boolean = () => false) {
    const first = () => this.value != null && begins(this.value);
    super(ask, () => (first() ? FIRST_MS : this.value != null && hurry(this.value) ? 1_000 : 2_000), 2_000, () => {
      if (first()) window.setTimeout(() => State.notify(), FIRST_MS + 10);
      else this.shown = this.value;
      State.notify();
    });
  }
}

/** Who takes how much, over the last half minute. */
export const Programs = new Measured<Load>(() => Bridge.programs(), (load) => !load.seconds, (load) => load.seconds < ENOUGH);

/** Who takes how much, once it has been looked at for long enough to say so. */
export const known = (load = Programs.shown): Load | null => (load && load.seconds >= ENOUGH ? load : null);

/** Disks, battery, network. */
export const Left = new Reading<Machine>(() => Bridge.machine(), 10_000, 10_000, () => State.notify());
