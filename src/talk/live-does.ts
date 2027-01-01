// What is asked for in a talk out loud: done, or laid ready as a button in the bubble, and told to the voice in
// words. What the computer does by itself goes the way of whatever is typed (`understand`, `fulfil`); the rest is
// asked of whoever answers for the mascot, who may say a line of that kind as well (src/core/aloud.ts).

import { Bridge, IS_TAURI, onEvent, type Answerer, type MindNews } from "../core/bridge";
import { atOnce, LINES, orderIn, reads, readsNotes, type Order } from "../core/aloud";
import { mayLookUp, question, readAnswer, readLines, today, withKept, type Act, type Turn } from "../core/mind";
import { Timers } from "../core/timers";
import { capital } from "../core/when-said";
import { getLang } from "../i18n/core";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { planView } from "../ui/plan";
import { actButton, button, fulfil, offerOf, ownDeed, programOf, say, timerView } from "./does";
import { ICONS } from "./icons";
import { sourcesRow } from "./sources";
import type { Vault } from "./vault";
import { chooser } from "./who";

/** What is asked for: in the voice's own words, if it has any, and in the user's; and what was said before. */
export interface Asked {
  text: string;
  said: string;
  before: Turn[];
}

/** What the talk has for it. */
export interface Place {
  /** Shows what came of it among what was said, or a button for it. With a picture (`ICONS`) it is a slip of its own. */
  show(el: HTMLElement, picture?: string): void;
  /** Closes the microphone of the talk. */
  mute(): void;
}

/** And what the bubble has. */
export interface Around extends Place {
  /** Closes the bubble, and the talk with it, and does this. */
  leave(then: () => void): void;
  /** Who answers; null: nobody. */
  mind(): Answerer | null;
  /** Somebody else answers from now on. */
  settled(): void;
  /** What stays on this computer, of what is said as of what is typed. */
  vault: Pick<Vault, "hold" | "held" | "restore">;
}

/** Nobody waits longer than that for an answer in a talk. */
const PATIENCE_MS = 60_000;

const CLICK = "That isn't to be had out loud: what an agent asks for, stopping or pausing, messages to agents and settings take a click on the island. Say so.";
const NOBODY = "There is nobody here to look that up with. Say that you don't know.";
const NO_PROGRAM = "There is no program of that name on this computer.";
const IN_THE_BUBBLE = "The answer stands in the bubble for the user to read. You can't see it: say that it is there.";

/** The words of an element, for somebody who can't see it: without its buttons. */
export function wordsOf(node: Node): string {
  if (node.nodeType === 3) return (node.textContent ?? "").trim();
  const el = node as HTMLElement;
  if (el.hidden || ["button", "svg", "canvas"].includes(el.tagName.toLowerCase())) return "";
  return Array.from(el.childNodes, wordsOf).filter(Boolean).join("; ");
}

/** Whether it says that something went wrong. */
const failed = (el: HTMLElement): boolean => !el.hidden && (el.classList.contains("failed") || Array.from(el.children).some((one) => failed(one as HTMLElement)));

const cameOf = (el: HTMLElement, done = "") => (failed(el) ? `That didn't work: ${wordsOf(el)}` : `${done}${wordsOf(el)}`);

/** A list, a table or code in an answer: somebody has to see that. */
const isToSee = (text: string) => /^\s*(?:[-*•]|\d+[.)])\s|```|^\s*\|/m.test(text);

/** Something to press. Pressed, what came of it stands in its place. */
function ready(text: string, does: () => HTMLElement | null | Promise<HTMLElement | null>): HTMLElement {
  const box = h("div", { class: "offered" });
  const press = button(text, async () => {
    press.disabled = true;
    const said = await does();
    if (said) box.replaceChildren(said);
  });
  box.append(press);
  return box;
}

const laid = (text: string) => `A button for it lies ready in the bubble: “${text}”. Say that it takes a press.`;

/** One for each talk. */
export class Doer {
  /** So many questions had been put when something of the user's own was read out: what the voice says from then on may have it in it. */
  private own = Infinity;
  /** One question at a time: Rust ends the one before. */
  private line: Promise<unknown> = Promise.resolve();
  private asking = "";
  private readonly place: Around;

  constructor(place: Around) {
    this.place = place;
  }

  /** Does it, and gives what the voice is told. */
  async does(asked: Asked): Promise<string> {
    // The voice has been told to say it in English (`LINES`).
    for (const order of [orderIn(asked.text, new Date(), "en", getLang()), orderIn(asked.said, new Date(), getLang())]) {
      const told = order && (await this.carryOut(order, asked.before.length));
      if (told) return told;
    }
    const answer = this.line.then(() => this.ask(asked));
    this.line = answer.catch(() => {});
    return answer;
  }

  /** What was said, without what may have something of the user's own in it: that goes on to nobody. */
  kept(turns: readonly Turn[]): Turn[] {
    return turns.map((turn, i) => (i + 1 >= this.own ? { ...turn, answer: "" } : turn));
  }

  /** The talk is over. */
  stop(): void {
    if (this.asking) void Bridge.mindStop(this.asking);
  }

  /** `asked`: so many questions have been put. `press`: only when it is pressed. Null: it isn't something to be done here after all. */
  private async carryOut(order: Order, asked: number, press = false): Promise<string | null> {
    if (order.do === "click") return CLICK;
    if (order.do === "time") return today(new Date());
    if (order.do === "timers") {
      const views = Timers.all().map(timerView);
      if (!views.length) return "No timer is running.";
      views.forEach((view) => this.place.show(view, ICONS.timer));
      return `These run, each with a button in the bubble to stop it: ${views.map(wordsOf).join(" / ")}`;
    }
    let { wish } = order;
    if (wish.do === "open") {
      const name = await programOf(wish.name);
      if (!name) return null;
      wish = { ...wish, name };
    }
    const { icon, text } = offerOf(wish);
    if (wish.do === "own") {
      const { says, leaves } = ownDeed(wish.what, wish.ms);
      if (says) this.place.show(says, icon);
      if (!leaves) return `Done: ${text}.`;
      if (press || !atOnce(wish)) return this.place.show(ready(text, () => (leaves(), null))), laid(text);
      if (wish.what === "hide" || wish.what === "close") return this.place.leave(leaves), `Done: ${text}.`;
      leaves();
      return `Done: ${text}.`;
    }
    const wished = wish;
    if (!atOnce(wish) || (press && !reads(wish))) {
      this.place.show(ready(text, () => fulfil(wished)));
      return laid(text);
    }
    if (wish.do === "deed" && wish.deed === "micOff") {
      // It is this microphone that listens: closed here, it is opened again here.
      this.place.mute();
      return "Your microphone is closed now. A press on the microphone in the bubble opens it again.";
    }
    if (readsNotes(wish)) this.own = Math.min(this.own, asked);
    const came = await fulfil(wish);
    // Nobody has typed it: one sees what was heard.
    if (wish.do === "note" && !failed(came)) came.prepend(say(capital(wish.text), "answer about"));
    this.place.show(came, icon);
    // Which programs run here, and what the network is called, is nobody's business elsewhere.
    if (wish.do === "computer" && !failed(came)) return IN_THE_BUBBLE;
    return cameOf(came, reads(wish) ? "" : `Done: ${text}. `);
  }

  private async ask({ text, said, before }: Asked): Promise<string> {
    const mind = this.place.mind();
    if (!mind) return NOBODY;
    if (!mind.agreed) {
      const choose = chooser({
        mind, chosen: () => choose.remove(), settled: () => this.place.settled(), others: () => void Bridge.openSettingsWindow("yapayzeka/mind-others"),
      });
      this.place.show(choose);
      return "The user has to choose who answers such questions: there are buttons for it in the bubble. Ask for a press, and to say it again after that.";
    }
    const { vault } = this.place;
    const talk = await vault.held(this.kept(before));
    // Once the voice has read something of the user's own out, its words may carry that: then his alone go.
    const words = this.own === Infinity ? [text, said !== text && text ? `(In the user's own words: “${said}”)` : said].filter(Boolean).join("\n") : said || text;
    const goes = await vault.hold(words);
    const { news, searched } = await this.answer(question(goes, talk, new Date(), getLang(), {}, LINES), mayLookUp(talk, {}) && goes === words);
    if (news.state !== "done") {
      if (news.state === "failed") this.place.show(h("div", { class: "answers" }, say(news.text || k("k.failed"), "answer failed")));
      return `That couldn't be answered. ${news.text}`;
    }
    const { lines, rest } = readLines(news.text);
    // What was kept back is back in what the bubble shows. The voice is told the answer as it came.
    const { text: answer, acts } = readAnswer(rest);
    const told = answer ? [answer] : [];
    if (isToSee(answer)) this.place.show(planView(vault.restore(answer)));
    const pages = sourcesRow(news.sources);
    if (pages) this.place.show(pages);
    // Whoever has read the web may have found the line there: then it takes a press.
    for (const line of lines) {
      const order = this.orderOf(line);
      told.push((order && (await this.carryOut(order, before.length, searched))) ?? NO_PROGRAM);
    }
    for (const act of acts) told.push(this.lay(act));
    return (await vault.hold(told.join("\n"))) || "There was no answer.";
  }

  /** What was kept back is back in what is done here, a note for one. An address and a search leave without it. */
  private orderOf(line: string): Order | null {
    const read = (line: string) => orderIn(line, new Date(), "en", getLang());
    const order = read(line);
    return order?.do === "wish" && (order.wish.do === "site" || order.wish.do === "search") ? order : read(this.place.vault.restore(line));
  }

  private lay(act: Act): string {
    const [kept] = withKept([act], (text) => this.place.vault.restore(text));
    if (!kept) return "An address with a password in it isn't opened from here.";
    this.place.show(actButton(kept));
    return laid(actButton(act).textContent ?? "");
  }

  private answer(asked: string, web: boolean): Promise<{ news: MindNews; searched: boolean }> {
    const id = `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.asking = id;
    return new Promise((done) => {
      let searched = false;
      const over = (news: MindNews) => {
        window.clearTimeout(late);
        waiting.delete(id);
        if (this.asking === id) this.asking = "";
        done({ news, searched });
      };
      const late = window.setTimeout(() => {
        void Bridge.mindStop(id);
        over({ id, text: "It took too long.", state: "stopped", help: "", sources: [] });
      }, PATIENCE_MS);
      waiting.set(id, (news) => {
        searched ||= news.state === "searches";
        if (news.state !== "thinks" && news.state !== "searches") over(news);
      });
      if (IS_TAURI) void Bridge.mindAsk(id, asked, { web, thought: "quick" });
      else window.setTimeout(() => waiting.get(id)?.({ id, text: "…", state: "done", help: "", sources: [] }), 900);
    });
  }
}

/** The questions that are being answered. */
const waiting = new Map<string, (news: MindNews) => void>();
/** An answer, or a part of it, as Rust tells it to the bubble. */
export const heard = (news: MindNews): void => waiting.get(news.id)?.(news);
/** To be called once. */
export const hearAnswers = () => onEvent<MindNews>("mind", heard);
