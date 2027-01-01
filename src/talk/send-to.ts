// A picture on the mascot's line, for an agent that runs: one row says whose session gets it, and under it stand the others
// that could, each one press away. With nothing typed it comes into the box on that session's page, where its user goes on;
// with a line beside it it is sent with that. The island does both (src-tauri/src/enclosed.rs `session_given`): nobody else
// has a word with an agent.

import { onEvent } from "../core/bridge";
import { readSessions, type SendSession } from "../core/enclosed";
import { k } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import type { Row } from "./does";
import { ICONS } from "./icons";

export class SendTos {
  private sessions: readonly SendSession[] = [];
  /** Who was pressed for this picture; the next one begins with whoever was at work last. */
  private chosen = "";
  /** What stands there is to be drawn anew. */
  private readonly changed: () => void;

  constructor(changed: () => void) {
    this.changed = changed;
  }

  /** The island's page says which sessions there are, each time the bubble opens and as a picture comes (src/island/chat-facts.ts). */
  async hear(): Promise<void> {
    await onEvent<string>("chat-facts", (raw) => this.knows(readSessions(raw)));
  }

  knows(sessions: readonly SendSession[]): void {
    this.sessions = sessions;
    this.changed();
  }

  /** There is another picture, or none. */
  forget(): void {
    this.chosen = "";
  }

  /** The row for it; null: nobody is there who could be told of a picture. */
  row(press: (to: SendSession) => void): Row | null {
    const to = this.sessions.find(({ id }) => id === this.chosen) ?? this.sessions[0];
    if (!to) return null;
    const pick = (one: SendSession) => {
      const on = one === to;
      const el = h("button", { type: "button", class: on ? "pick on" : "pick", role: "radio", "aria-checked": String(on), tabindex: -1, title: one.agent }, h("span", { text: one.name }));
      el.addEventListener("click", () => {
        this.chosen = one.id;
        this.changed();
      });
      return el;
    };
    const under = h("div", { class: "send-off" }, h("div", { class: "picks", role: "radiogroup", "aria-label": k("k.given.whom") }, icon(ICONS.agent, 14), h("div", {}, ...this.sessions.map(pick))));
    return { icon: ICONS.agent, text: k("k.given.send", { name: to.name }), press: () => press(to), ...(this.sessions.length > 1 ? { under } : {}) };
  }
}
