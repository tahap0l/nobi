// Passwords, keys and card numbers stay on this computer, wherever in a question they stand: in what the user asks, in
// a text he gave the mascot, in his notes. Whoever answers gets "{{key-1}}" in their place, and in the answer they are
// back. What counts as one is known by Rust (given.rs `given_masked`).

import { Bridge } from "../core/bridge";
import { restore } from "../core/given";

/** Those of one talk. Each has the same number all along, as what was said before goes along with the next question. */
export class Vault {
  private kept: string[] = [];

  /** `text` without them. Rejects when nobody could look: then it may go nowhere. */
  async hold(text: string): Promise<string> {
    const held = await Bridge.givenMasked(text);
    if (!held) return text;
    const numbers = held.kept.map((secret) => {
      const at = this.kept.indexOf(secret);
      return at < 0 ? this.kept.push(secret) : at + 1;
    });
    return held.text.replace(/\{\{key-(\d+)\}\}/g, (all, n) => (numbers[Number(n) - 1] ? `{{key-${numbers[Number(n) - 1]}}}` : all));
  }

  /** With them back in their places. */
  restore(text: string): string {
    return restore(text, this.kept);
  }

  /** The talk is forgotten. */
  empty(): void {
    this.kept = [];
  }
}
