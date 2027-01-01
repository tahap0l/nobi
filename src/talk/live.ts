// A talk with the mascot, in the bubble: the wave that begins it and ends it, what stands in the place of the
// line meanwhile (that the microphone is open, a way to close it, how loud the two are), and what was said.
//
// Nothing is opened and nobody is called before the wave is pressed. From then on the bubble says that the
// microphone is open until it is closed again: muted, it really is closed, and the system's own sign for it
// goes out. The line is src/talk/live-line.ts's, the words on it src/core/live.ts's, the call Rust's (live.rs).

import { Bridge } from "../core/bridge";
import { voiceOf } from "../core/character";
import { Ending, GOODBYE, Loudness, endOf, hear, isFault, lastWish, outcome, prompt, put, signsIn, turnsOf, type Line as Said, type LiveNews, type Way } from "../core/live";
import type { Turn } from "../core/mind";
import { State } from "../core/state";
import { spanName } from "../core/when-said";
import { getLang, isLang, onLangChange } from "../i18n/core";
import { k } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import { ICONS } from "./icons";
import type { Doer, Place } from "./live-does";
import { connect, type Line } from "./live-line";
import { signInView } from "./live-signin";
import { WaveView } from "./live-wave";

/** What the bubble has for a talk. */
export interface Host {
  /** A place of the talk's own among what was said. */
  turn(): HTMLElement;
  /** Something is drawn there: if the end was in sight, it stays so. */
  draw(what: () => void): void;
  /** A talk begins, or it is over. */
  talks(on: boolean): void;
  /** The user is there to talk: the bubble is open, and not only to say something. */
  there(): boolean;
  /** What was asked and answered in the bubble before. */
  before(): Turn[];
  /** What was asked and answered in this talk, once it is over. */
  over(turns: Turn[]): void;
  /** Whoever does what is asked for in a talk (live-does.ts). */
  doer(place: Place): Pick<Doer, "does" | "kept" | "stop">;
}

export interface Talking {
  /** The wave: begins a talk, and ends it. */
  button: HTMLButtonElement;
  /** What stands in the place of the line during a talk. */
  bar: HTMLElement;
  on(): boolean;
  begin(): void;
  end(why?: string): void;
  /** What Rust says of a talk. */
  news(news: LiveNews): void;
}

/** Rust hears at least so often that the page is there: after 15 s without a word it ends the talk. */
const BEAT_MS = 3_000;
/** So often it is looked at whether the talk is over, and the clock goes on. */
const TICK_MS = 250;
/** The model says "begun" when it listens. One that doesn't say so does by then. */
const BEGUN_MS = 2_500;
/** What was asked for is written down a moment after it was said: whoever acts on it waits for so long a pause, … */
const SETTLED_MS = 700;
/** … but not for longer than this. */
const SETTLES_MS = 3_000;
/** What was said longer ago isn't what a wish is about. */
const RECENT_MS = 20_000;
/** From here on it is the mascot's voice, and not the noise of the line. */
const AUDIBLE = 0.08;
/** A shorter talk needs no word about how long it was. */
const WORTH_MS = 5_000;
/** More lines of one talk aren't kept. */
const LINES = 200;
/** Its voice has been silent for so long: the user is heard again, where they can't talk over it. */
const TURN_MS = 350;

const now = () => performance.now();
const sleep = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));
/** The word for why, however it was thrown: by Rust as a string, here as an Error. */
function wordOf(err: unknown): string {
  const word = err instanceof Error ? err.message : String(err);
  return /^[\w:.-]{1,90}$/.test(word) ? word : "broken";
}

/** One for the whole bubble. `open`: how a line is opened; the pictures and the tests have a pretend one. */
export function talking(host: Host, open: typeof connect = connect): Talking {
  const button = h("button", { type: "button", class: "tool wave" });
  const mute = h("button", { type: "button", class: "tool" });
  const state = h("span", { role: "status" });
  const clock = h("time", {});
  const wave = new WaveView(() => talk?.loud() ?? { user: 0, mascot: 0 });
  const bar = h("div", { class: "live-bar", hidden: true }, mute, h("div", { class: "live-state" }, state, clock), wave.el);

  let talk: Talk | null = null;

  function draw(): void {
    const on = !!talk;
    bar.hidden = !on;
    button.classList.toggle("end", on);
    button.replaceChildren(icon(on ? ICONS.close : ICONS.wave, on ? 18 : 20));
    button.title = k(on ? "k.live.end" : "k.live.start");
    button.setAttribute("aria-label", button.title);
    if (!talk) return wave.stop();
    const muted = talk.state === "muted";
    bar.dataset.state = talk.state;
    mute.replaceChildren(icon(muted ? ICONS.micOff : ICONS.mic, 18));
    mute.title = k(muted ? "k.live.unmute" : "k.live.mute");
    mute.setAttribute("aria-label", mute.title);
    mute.disabled = talk.state === "opens";
    state.textContent = k(muted ? "k.live.muted" : talk.state === "opens" ? "k.live.opens" : talk.works ? "k.live.works" : "k.live.on");
    if (talk.state === "opens") clock.textContent = "";
    else wave.start();
  }

  class Talk {
    state: Exclude<LiveNews["state"], "over"> = "opens";
    /** Wishes that are being seen to. */
    works = 0;
    private id = 0;
    private way: Way | null = null;
    private line: Line | null = null;
    private over = false;
    /** When the two could hear each other. */
    private began = 0;
    private lines: Said[] = [];
    private readonly drawn = new Map<Said, HTMLElement>();
    private box: HTMLElement | null = null;
    private ending = this.quiet();
    private heardUser = 0;
    /** What the user has said that was seen to already. */
    private readonly taken = new Map<Said, number>();
    /** What the model complained of last: the reason, if the line breaks then. */
    private fault = "";
    private beat: number | undefined;
    private tick: number | undefined;
    private readonly loudness = new Loudness();
    private readonly doer = host.doer({
      show: (el, picture) => host.draw(() => this.place().append(picture ? h("div", { class: "live-did" }, h("span", { class: "art" }, icon(picture, 16)), el) : el)),
      mute: () => void (this.state === "on" && this.mute()),
    });

    /** From here on it is listened for the end. */
    private quiet(): Ending {
      return new Ending(now(), State.settings.talkSilence * 1000);
    }

    private levels = () => this.line?.levels() ?? { user: 0, mascot: 0 };

    /** How loud it is, for the next stroke of the wave. The mascot moves its mouth with the same. */
    loud() {
      const levels = this.levels();
      const news = this.loudness.news(levels);
      if (news) void Bridge.liveLoud(this.id, ...news);
      this.takesTurns(levels.mascot);
      return levels;
    }

    /** When its voice was last heard, and whether the other side is sent silence for the microphone meanwhile. */
    private spoke = -Infinity;
    private deaf = false;

    /**
     * Where the user has chosen not to talk over it, it isn't sent what the microphone hears while it speaks:
     * nothing said into its sentence cuts that off. The microphone stays open, and says so.
     */
    private takesTurns(voice: number): void {
      if (voice > AUDIBLE) this.spoke = now();
      const deaf = !State.settings.talkOver && this.state === "on" && now() - this.spoke < TURN_MS;
      if (deaf === this.deaf) return;
      this.deaf = deaf;
      this.line?.hears?.(!deaf);
    }

    // ── From the press to the first word ─────────────────────────────────────

    async open(): Promise<void> {
      try {
        const opened = await Bridge.liveOpen();
        [this.id, this.way] = [opened.id, opened.way];
        if (this.over) return void Bridge.liveEnd(this.id, "user");
        this.beat = window.setInterval(() => this.tells(), BEAT_MS);
        this.stands();
        const { mascotTheme: theme, talkVoice, talkMic: mic, talkSpeaker: speaker, talkLang, talkOver } = State.settings;
        const line = await open({ up: () => this.up(), message: (data) => this.heard(data), lost: (why) => this.end(this.fault && why === "cut" ? `fault:${this.fault}` : why) }, { mic, speaker });
        if (this.over) return line.close(GOODBYE);
        this.line = line;
        const offer = await line.offer();
        if (this.over) return;
        // In the language the user chose for it, with a voice made for that one.
        const lang = isLang(talkLang) ? talkLang : getLang();
        const answer = await Bridge.liveCall(this.id, offer, prompt(theme, lang, new Date(), host.before(), talkOver), talkVoice || voiceOf(theme, lang));
        if (!this.over) await line.answer(answer);
      } catch (err) {
        this.end(wordOf(err));
      }
    }

    private up(): void {
      window.setTimeout(() => this.begins(), BEGUN_MS);
    }

    /** The two can hear each other. */
    private begins(): void {
      if (this.over || this.state !== "opens") return;
      this.state = "on";
      this.began = now();
      this.ending = this.quiet();
      this.tick = window.setInterval(() => this.looks(), TICK_MS);
      this.stands();
      this.looks();
    }

    private tells(): void {
      void Bridge.liveStands(this.id, this.state, this.works > 0);
    }

    private stands(): void {
      this.tells();
      draw();
    }

    private looks(): void {
      const at = now();
      if (this.works || this.levels().mascot > AUDIBLE) this.ending.stirs(at);
      const s = Math.floor((at - this.began) / 1000);
      clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      const why = this.ending.over(at);
      if (why) this.end(why);
    }

    // ── What is said ─────────────────────────────────────────────────────────

    private heard(data: unknown): void {
      const what = hear(data);
      if (!what || this.over) return;
      switch (what.is) {
        case "began": return this.begins();
        case "fault": return void (this.fault = what.code);
        case "over": return this.end(what.why);
        case "wish": return void this.wish(what.id, what.text);
        case "said": {
          this.begins();
          const at = now();
          if (what.by === "user") this.heardUser = at;
          const from = what.from ?? at - this.began;
          const line = put(this.lines, what.by, what.text, from, what.to ?? from);
          this.ending.said(line, at);
          host.draw(() => this.write(line));
        }
      }
    }

    private place(): HTMLElement {
      // A screen reader has the voice itself, and need not read along.
      if (!this.box) host.turn().append((this.box = h("div", { class: "live-said", "aria-live": "off" })));
      return this.box!;
    }

    private write(line: Said): void {
      // Whoever doesn't want it written reads nothing of it: what was done, and why it ended, stands there all the same.
      if (!State.settings.talkText) return;
      let el = this.drawn.get(line);
      if (!el) {
        el = h("div", { class: line.by === "user" ? "asked" : "answer" });
        const next = this.lines[this.lines.indexOf(line) + 1];
        this.place().insertBefore(el, (next && this.drawn.get(next)) ?? null);
        this.drawn.set(line, el);
        while (this.lines.length > LINES) this.forget(this.lines.shift()!);
      }
      el.textContent = line.text.replace(/\s+/g, " ").trim();
    }

    private forget(line: Said): void {
      this.drawn.get(line)?.remove();
      this.drawn.delete(line);
      this.taken.delete(line);
    }

    /** The voice wants something done: that is done here, and the voice tells what came of it. */
    private async wish(id: string, text: string): Promise<void> {
      this.works++;
      this.stands();
      const since = now();
      if (!text) while (now() - since < SETTLES_MS && now() - Math.max(this.heardUser, since) < SETTLED_MS) await sleep(100);
      const said = lastWish(this.lines, this.taken, since - this.began - RECENT_MS);
      const told = text || said
        ? await this.doer.does({ text, said, before: turnsOf(this.lines) }).catch(() => "That didn't work.")
        : "It wasn't clear what to do: ask the user to say it again.";
      this.works--;
      if (this.over || !this.way) return;
      for (const message of outcome(this.way, id, told)) this.line?.send(message);
      this.ending.stirs(now());
      this.stands();
    }

    // ── The microphone, and the end ──────────────────────────────────────────

    async mute(): Promise<void> {
      const on = this.state === "on";
      if (!this.line || this.state === "opens") return;
      mute.disabled = true;
      try {
        await this.line.mute(on);
        if (this.over) return;
        this.state = on ? "muted" : "on";
        // The microphone that was opened again is heard, until its voice is.
        this.deaf = false;
        this.ending.stirs(now());
      } catch (err) {
        return this.end(wordOf(err));
      } finally {
        mute.disabled = false;
      }
      this.stands();
    }

    /** `told`: Rust said so itself. */
    end(why: string, told = false): void {
      if (this.over) return;
      this.over = true;
      window.clearInterval(this.beat);
      window.clearInterval(this.tick);
      this.line?.close(GOODBYE);
      this.doer.stop();
      if (this.id && !told) void Bridge.liveEnd(this.id, why);
      talk = null;
      draw();
      host.draw(() => this.sayWhy(why));
      host.over(this.doer.kept(turnsOf(this.lines)));
      host.talks(false);
    }

    /** What is left to say once it is over: how long it was, or what went wrong and what helps. */
    private sayWhy(why: string): void {
      const end = endOf(why, this.way);
      const lasted = this.began ? now() - this.began : 0;
      const note = (text: string) => this.place().append(h("div", { class: "note", text }));
      if (end && signsIn(end)) {
        const box = this.place();
        box.append(signInView(end, {
          draw: host.draw,
          gone(signed) {
            // Nothing was said there.
            host.draw(() => { if (!box.childElementCount) box.parentElement?.remove(); });
            // Whoever has turned to something else meanwhile finds the wave when he comes back.
            if (signed && host.there()) begin();
          },
        }));
      } else if (end && isFault(end)) {
        const press = (text: string, act: () => void, main = false) => h("button", { type: "button", class: main ? "act main" : "act", text, onclick: act });
        const mic = end === "micDenied" || end === "micNone" || end === "micBusy";
        const el = h("div", { class: "answers live-why" },
          h("div", { class: "answer failed", text: k(`k.live.why.${end}`) }),
          h("div", { class: "acts" },
            press(k("k.again"), () => { el.remove(); begin(); }, true),
            mic ? press(k("k.live.mic"), () => void Bridge.openLocation("microphone")) : null,
            // A key has its place where the user chooses who answers.
            end === "key" ? press(k("k.settings"), () => void Bridge.openSettingsWindow("yapayzeka/mind-openai")) : null));
        this.place().append(el);
      } else if (end) note(k(`k.live.why.${end}`));
      else if (lasted > WORTH_MS) note(k("k.live.lasted", { time: spanName(lasted) }));
    }

    news({ id, state, why }: LiveNews): void {
      if (state === "over" && this.id && id === this.id) this.end(why, true);
    }
  }

  function begin(): void {
    if (talk) return;
    talk = new Talk();
    host.talks(true);
    draw();
    void talk.open();
  }

  button.addEventListener("click", () => (talk ? talk.end("user") : begin()));
  mute.addEventListener("click", () => void talk?.mute());
  draw();
  // The button is there before the bubble knows its language.
  onLangChange(draw);
  return {
    button,
    bar,
    on: () => !!talk,
    begin,
    end: (why = "user") => talk?.end(why),
    news: (news) => talk?.news(news),
  };
}
