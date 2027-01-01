// A line that puts an agent to work (src/core/send-off.ts), in the bubble: under it stand who does it, in which project and
// whether in a copy of its own, as the line says it or as it was the last time; each is one press away from being another.
// Enter or a press on the row starts it, through the launcher the island has (src-tauri/src/launch.rs).

import { Bridge, onEvent } from "../core/bridge";
import { comesAlong, type LaunchPlace } from "../core/launcher";
import { NO_SENDS, readSends, sendOffOf, type SendOff, type Sends } from "../core/send-off";
import { getLang } from "../i18n/core";
import { t } from "../i18n/island";
import { h, icon } from "../ui/dom";
import { ICONS } from "./icons";

/** So many projects stand there to choose from; the one that is meant is always among them. */
const MOST = 4;

/** What the line would start, as it stands there. */
export interface Off {
  sure: boolean;
  /** What the agent is told. */
  task: string;
  /** Who, where, and whether in a copy of its own. */
  under: HTMLElement;
  /** At its user's press. Says who went where; rejects with what kept them. */
  start(): Promise<string>;
}

interface Chosen {
  agent?: string;
  folder?: string;
  tree?: boolean;
}

export class SendOffs {
  private sends: Sends = NO_SENDS;
  /** What was pressed for this line; the next one begins with what was used last. */
  private chosen: Chosen = {};
  /** What a copy of each project would begin with; null: there can be none. */
  private readonly places = new Map<string, LaunchPlace | null>();
  private looking: Promise<void> = Promise.resolve();

  /** `changed`: what stands there is to be drawn anew. */
  constructor(private readonly changed: () => void) {}

  /** The island's page says whom there is, each time the bubble opens (src/island/chat-facts.ts). */
  async hear(): Promise<void> {
    await onEvent<string>("chat-facts", (raw) => this.knows(readSends(raw)));
  }

  knows(sends: Sends): void {
    this.sends = sends;
    this.places.clear();
    this.changed();
  }

  /** There is another line, or none. */
  forget(): void {
    this.chosen = {};
  }

  of(line: string): Off | null {
    const { agents, places } = this.sends;
    const said = places.length ? sendOffOf(line, agents, places, getLang()) : null;
    if (!said) return null;
    const folder = this.chosen.folder ?? said.folder ?? places[0].folder;
    const agent = agents.find(({ id }) => id === this.chosen.agent) ?? said.agent;
    if (!this.places.has(folder)) this.lookAt(folder);
    return { sure: said.sure, task: said.task, under: this.under(agent.id, folder), start: () => this.start({ ...said, agent, folder }) };
  }

  private lookAt(folder: string): void {
    // Until that is known there is nothing to choose, and nobody is asked twice.
    this.places.set(folder, null);
    this.looking = Bridge.launchPlace(folder).then((place) => {
      this.places.set(folder, place);
      if (place) this.changed();
    });
  }

  /** As its user has always had it in this project, unless they have just said otherwise. */
  private inTree(place: LaunchPlace | null, { tree } = this.chosen): boolean {
    if (!place) return false;
    return tree ?? !new Map(this.sends.habits).get(place.home)?.here;
  }

  private under(agent: string, folder: string): HTMLElement {
    const pick = (text: string, on: boolean, to: Chosen, title = "") => {
      const el = h("button", { type: "button", class: on ? "pick on" : "pick", role: "radio", "aria-checked": String(on), tabindex: -1, title }, h("span", { text }));
      el.addEventListener("click", () => {
        this.chosen = { ...this.chosen, ...to };
        this.changed();
      });
      return el;
    };
    const row = (label: string, path: string, ...picks: HTMLElement[]) =>
      h("div", { class: "picks", role: "radiogroup", "aria-label": label }, icon(path, 14), h("div", {}, ...picks));
    const { agents, places } = this.sends;
    const shown = places.filter((place, i) => i < MOST || place.folder === folder).sort((a, b) => Number(b.folder === folder && places.indexOf(b) >= MOST) - Number(a.folder === folder && places.indexOf(a) >= MOST)).slice(0, MOST);
    const place = this.places.get(folder) ?? null;
    const tree = this.inTree(place);
    return h("div", { class: "send-off" },
      row(t("as.agent"), ICONS.agent, ...agents.map(({ id, name }) => pick(name, id === agent, { agent: id }))),
      // Another project is another copy: what was pressed for the one before says nothing of it.
      row(t("as.folder"), ICONS.folder, ...shown.map((one) => pick(one.name, one.folder === folder, { folder: one.folder, tree: undefined }, one.folder))),
      place ? row(t("as.where"), ICONS.tree, pick(t("as.newTree"), tree, { tree: true }, t("as.newTreeTitle", { from: place.from })), pick(place.from, !tree, { tree: false }, t("as.hereTitle"))) : null);
  }

  private async start({ agent, folder, task }: SendOff & { folder: string }): Promise<string> {
    // The line is empty again before anything has begun.
    const { chosen } = this;
    await this.looking;
    const place = this.places.get(folder) ?? null;
    const tree = this.inTree(place, chosen);
    const settings = tree && !!place && comesAlong(place.settings, new Map(this.sends.habits).get(place.home));
    const wish = { folder, prompt: task, agent: agent.id, tree, along: { settings, changes: false } };
    const began = await Bridge.launchNote(wish).catch((err: unknown) => {
      this.chosen = chosen;
      throw err;
    });
    const name = this.sends.places.find((one) => one.folder === folder)?.name ?? folder;
    return t("as.started", { agent: agent.name, place: began?.tree ? `${name} · ${began.tree}` : name });
  }
}
