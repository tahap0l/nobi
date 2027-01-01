// A line that puts an agent to work (src/core/send-off.ts), in the bubble: under it stand who does it, in which project and
// whether in a copy of its own, as the line says it or as it was the last time; each is one press away from being another.
// Enter or a press on the row starts it, through the launcher the island has (src-tauri/src/launch.rs). Where the line says
// when (src/core/send-later.ts), that stands there too, beside "now", and the same press plans it (src-tauri/src/planned.rs).

import { Bridge, onEvent } from "../core/bridge";
import { comesAlong, type LaunchPlace } from "../core/launcher";
import type { Starts } from "../core/planned";
import { notPlanned, startsSaid } from "../core/planned-said";
import { laterOf, NO_LATERS, readLaters, type Later, type Laters } from "../core/send-later";
import { NO_SENDS, readSends, sendOffOf, type SendOff, type Sends } from "../core/send-off";
import { getLang } from "../i18n/core";
import { t } from "../i18n/island";
import { p } from "../i18n/planned";
import { k } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import { say, wayBack } from "./does";
import { ICONS } from "./icons";

/** So many projects stand there to choose from; the one that is meant is always among them. */
const MOST = 4;

/** What the line would start, as it stands there. */
export interface Off {
  sure: boolean;
  /** What the agent is told. */
  task: string;
  /** When, in words; "" for now. */
  when: string;
  /** When, who, where, and whether in a copy of its own. */
  under: HTMLElement;
  /** At its user's press. Says who went where, or when; rejects with what kept them. */
  start(): Promise<string | HTMLElement>;
}

interface Chosen {
  agent?: string;
  folder?: string;
  tree?: boolean;
  /** Whatever the line says of when. */
  now?: boolean;
}

/** A line as it was read: once without what it says of when, and all it says. */
interface Read {
  said: SendOff;
  later: Later | null;
  whole: string;
}

export class SendOffs {
  private sends: Sends = NO_SENDS;
  private laters: Laters = NO_LATERS;
  /** What was pressed for this line; the next one begins with what was used last. */
  private chosen: Chosen = {};
  /** What a copy of each project would begin with; null: there can be none. */
  private readonly places = new Map<string, LaunchPlace | null>();
  private looking: Promise<void> = Promise.resolve();

  /** What stands there is to be drawn anew. */
  private readonly changed: () => void;

  constructor(changed: () => void) {
    this.changed = changed;
  }

  /** The island's page says whom there is, each time the bubble opens (src/island/chat-facts.ts). */
  async hear(): Promise<void> {
    await onEvent<string>("chat-facts", (raw) => this.knows(readSends(raw), readLaters(raw)));
  }

  knows(sends: Sends, laters = NO_LATERS): void {
    [this.sends, this.laters] = [sends, laters];
    this.places.clear();
    this.changed();
  }

  /** There is another line, or none. */
  forget(): void {
    this.chosen = {};
  }

  of(line: string): Off | null {
    const { agents, places } = this.sends;
    const read = places.length ? this.read(line) : null;
    if (!read) return null;
    const { said } = read;
    const folder = this.chosen.folder ?? said.folder ?? places[0].folder;
    const agent = agents.find(({ id }) => id === this.chosen.agent) ?? said.agent;
    if (!this.places.has(folder)) this.lookAt(folder);
    // For now it is told all that stands there: what was taken for a time may be a part of its task.
    const later = this.chosen.now ? null : read.later;
    const task = later ? said.task : read.whole;
    return { sure: said.sure, task, when: later ? this.says(later, agent.id) : "", under: this.under(agent.id, folder, read.later), start: () => this.start({ ...said, task, agent, folder }, later) };
  }

  /** Who is told what, and when. That stands at one end of the line, or next to the agent: "ask codex to fix the login test at 3 am in shop-web". */
  private read(line: string): Read | null {
    const { agents, places, last } = this.sends;
    const lang = getLang();
    const to = (text: string) => sendOffOf(text, agents, places, lang);
    const when = (text: string) => laterOf(text, new Date(), lang, this.laters.works, places.map(({ name }) => name));
    const whole = to(line);
    const cut = when(line);
    const rest = cut && to(cut.rest);
    if (rest) return { said: rest, later: cut.later, whole: whole?.task ?? line.trim() };
    const inside = whole && when(whole.task);
    const alone = (text: string, agent = whole?.agent) => (agent ? to(`${agent.name}: ${text}`) : null);
    const task = inside && alone(inside.rest);
    if (whole) return task ? { said: { ...task, folder: whole.folder ?? task.folder, sure: whole.sure }, later: inside.later, whole: whole.task } : { said: whole, later: null, whole: whole.task };
    // "Every weekday at 9: look at last night's CI" names nobody: it may be for whoever was sent off last.
    const nobody = cut?.heads ? alone(cut.rest, agents.find(({ id }) => id === last) ?? agents[0]) : null;
    return nobody && cut ? { said: { ...nobody, sure: false }, later: cut.later, whole: line.trim() } : null;
  }

  /** When that is, as the list has it (planned.rs). Rejects with what nobody knows. */
  private startsOf(later: Later, agent: SendOff["agent"]): Starts {
    if (later.on === "clock") return later.starts;
    if (later.on === "after") {
      if (!later.session) throw new Error(p("idle", { name: later.name }));
      return { on: "after", session: later.session, name: later.name };
    }
    const at = this.laters.resets[agent.id] ?? 0;
    if (at <= Date.now()) throw new Error(p("noLimit", { agent: agent.name }));
    return { on: "limit", at };
  }

  private says(later: Later, agent: string): string {
    if (later.on === "clock") return startsSaid(later.starts);
    if (later.on === "after") return p("after", { name: later.name });
    const at = this.laters.resets[agent];
    return at ? startsSaid({ on: "limit", at }) : p("limit");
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

  private under(agent: string, folder: string, later: Later | null): HTMLElement {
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
    const { now } = this.chosen;
    return h("div", { class: "send-off" },
      later ? row(p("when"), later.on === "clock" && later.starts.on === "again" ? ICONS.again : ICONS.timer, pick(this.says(later, agent), !now, { now: false }), pick(p("now"), !!now, { now: true })) : null,
      row(t("as.agent"), ICONS.agent, ...agents.map(({ id, name }) => pick(name, id === agent, { agent: id }))),
      // Another project is another copy: what was pressed for the one before says nothing of it.
      row(t("as.folder"), ICONS.folder, ...shown.map((one) => pick(one.name, one.folder === folder, { folder: one.folder, tree: undefined }, one.folder))),
      place ? row(t("as.where"), ICONS.tree, pick(t("as.newTree"), tree, { tree: true }, t("as.newTreeTitle", { from: place.from })), pick(place.from, !tree, { tree: false }, t("as.hereTitle"))) : null);
  }

  private async start({ agent, folder, task }: SendOff & { folder: string }, later: Later | null): Promise<string | HTMLElement> {
    // The line is empty again before anything has begun.
    const { chosen } = this;
    await this.looking;
    const place = this.places.get(folder) ?? null;
    const tree = this.inTree(place, chosen);
    const settings = tree && !!place && comesAlong(place.settings, new Map(this.sends.habits).get(place.home));
    const wish = { folder, prompt: task, agent: agent.id, tree, along: { settings, changes: false } };
    const name = this.sends.places.find((one) => one.folder === folder)?.name ?? folder;
    try {
      if (!later) {
        const began = await Bridge.launchNote(wish);
        return t("as.started", { agent: agent.name, place: began?.tree ? `${name} · ${began.tree}` : name });
      }
      const when = this.startsOf(later, agent);
      const { id, masked } = await Bridge.plannedPut({ name: "", wish, when, awake: false }, false).catch((err: unknown) => { throw new Error(notPlanned(err)); });
      return planned(id, p("done", { agent: agent.name, place: name, when: startsSaid(when) }), masked);
    } catch (err) {
      this.chosen = chosen;
      throw err;
    }
  }
}

/** It stands on the list from now on; its cross takes it off again, and so does "That's not what I meant". */
function planned(id: number, text: string, masked: boolean): HTMLElement {
  const stop = wayBack(h("button", { type: "button", title: k("k.cancel"), "aria-label": k("k.cancel") }, icon(ICONS.close, 13)));
  const el = h("div", { class: "turn-body" }, h("div", { class: "until" }, icon(ICONS.timer, 16), h("span", { text }), stop), masked ? say(t("pn.masked"), "note") : null);
  stop.addEventListener("click", () => {
    void Bridge.plannedDrop(id);
    el.replaceChildren(say(k("k.undone"), "answer dim"));
  });
  return el;
}
