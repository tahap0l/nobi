// Voice commands, the island's half: it shows that the microphone is open and does
// what was said, with what it has for the shortcuts and the buttons. Whatever lowers
// what Nobi watches over is not done for a voice, which may as well come from a
// video: allowing a request takes a press on its card, pausing a click.

import { Bridge, IslandBridge } from "../core/bridge";
import { staysFor, WAVE, worthSaying, type Choice, type Hearing, type ListenNews, type Offer, type Said } from "../core/listen";
import { Focus } from "../core/focus";
import { Murmur } from "../core/murmur";
import { Sound } from "../core/sound";
import { Speech } from "../core/speech";
import { byNeed } from "../core/attention";
import { handsOn } from "../core/hands";
import { State, aloud, handBackTo, type Session } from "../core/state";
import { placed, t, type MsgKey } from "../i18n/island";
import { plainly } from "../ui/island-reveal";
import { canStopNow, canTell } from "../ui/tell";
import type { Island } from "./island";

/** Sessions named by "what's it doing", and offered by "stop": the rest is a look at the island. */
const MOST = 3;

const newest = (a: Session, b: Session) => b.lastEventAt - a.lastEventAt;

/** What a session is called: on the screen by its name, in the hearing of others by its folder (`aloud`). */
type Called = (s: Session) => string;
const named: Called = (s) => s.name;

/** What the island shows, and whether the user is in it with the keyboard. */
const now = () => ({ folded: State.mode !== "expanded", view: State.view, typing: document.hasFocus() });

/** The agents that work, the one heard from last first. */
const atWork = (): Session[] => State.sessions.filter((s) => canStopNow(s) && !s.stopping).sort(newest);

/**
 * Why nothing is left to stop: it is stopping already, or can't be told (it hasn't
 * taken a step since it was asked, or its hooks take no word), or nobody works.
 */
function unstoppable(called: Called): string {
  const busy = State.sessions.filter((s) => s.state === "working" || s.state === "thinking").sort(newest);
  const stopping = busy.filter((s) => s.stopping).map(called);
  const deaf = busy.filter((s) => !s.stopping).slice(0, MOST);
  const lines = deaf.map((s) => t("vo.does", { name: called(s), what: t("stop.cannot") }));
  if (stopping.length) lines.unshift(goesOut(stopping));
  return lines.join("\n") || t("stop.none");
}

/** The pill's line for agents that stop, without the sign it begins with. */
const goesOut = (names: string[]) => t("fl.stopping", { names: names.join(", ") }).replace(/^[^\p{L}\p{N}]+/u, "");

/** What a session is at, in the words the mascot's caption has for it. */
function doing(s: Session): string {
  if (s.state === "idle" || s.state === "ratelimit") return t(`state.${s.state}`);
  if (s.state === "elsewhere") return placed("state.elsewhere", handBackTo(s));
  const on = handsOn(s, Date.now());
  if (on) return t(`state.hands.${on}`);
  if (s.state === "working") return t(s.activity ? `cap.${s.activity.kind}` : "cap.work");
  return t(`cap.${s.state}`);
}

function standing(called: Called): string {
  if (State.paused) return t("vo.paused");
  const some = [...State.sessions].sort(byNeed).slice(0, MOST);
  return some.map((s) => t("vo.does", { name: called(s), what: doing(s) })).join("\n") || t("stop.none");
}

const FAULTS: Record<Extract<ListenNews, { state: "failed" }>["why"], MsgKey> = {
  noModel: "vo.fault.noModel",
  noMicrophone: "vo.fault.noMicrophone",
  refused: "vo.fault.refused",
  asked: "vo.fault.asked",
  noRecorder: "vo.fault.noRecorder",
  silent: "vo.fault.silent",
  late: "vo.fault.late",
  broken: "vo.fault.broken",
};

export class Listening {
  /** What the island was showing: it goes back to that. */
  private before: ReturnType<typeof now> | null = null;
  private timer: number | null = null;
  /** The request whose card was in front when the user began to speak: the one "deny" means. */
  private about: string | null = null;
  private stillTimer: number | null = null;
  /** The first phrase of every command, in the language they are said in. */
  private phrases = new Map<Said, string>();

  private readonly island: Island;

  constructor(island: Island) {
    this.island = island;
  }

  /** The microphone button: listen, or, while it does, that was all there is to say. */
  ask() {
    void IslandBridge.listenStart();
  }

  /** Never mind. */
  drop() {
    if (!State.hearing) return;
    if (State.hearing.phase !== "done") void IslandBridge.listenDrop();
    this.leave();
  }

  /** Something else took the island over; what was said is done with. */
  forget() {
    this.still(false);
    this.stopTimer();
    this.before = null;
    State.hearing = null;
    this.island.awaits(false);
    State.notify();
  }

  news(n: ListenNews) {
    const { hearing } = State;
    switch (n.state) {
      case "opening":
        return this.open(n.held);
      case "listening":
        if (hearing?.phase !== "opening" && hearing?.phase !== "listening") return this.open(n.held, "listening");
        hearing.phase = "listening";
        hearing.held = n.held;
        hearing.levels = [...hearing.levels, n.level].slice(-WAVE);
        break;
      case "thinking":
        if (hearing) hearing.phase = "thinking";
        this.still(false);
        break;
      case "heard":
        return this.obey(n.offer);
      case "unsure":
        return this.offer("", t("vo.which"), n.offers.map((o) => ({ label: o.command === "option" ? plainly(o.label) : o.label, go: () => this.obey(o) })));
      case "unknown":
        return this.answer("", t("vo.unknown"), "warn", this.hints());
      case "nothing":
        return this.answer("", t("vo.nothing"), "info", this.hints());
      case "failed":
        return this.offer("", t(FAULTS[n.why]), [{ label: t("hdr.settings"), go: () => this.toSettings() }], "warn");
      case "dropped":
        return this.leave();
    }
    State.notify();
  }

  /** Nobi neither calls nor speaks into its own open microphone; what is news then is told right after. */
  private still(on: boolean) {
    if (this.stillTimer != null) window.clearTimeout(this.stillTimer);
    // Rust closes the microphone after 12 s and says so; should that word get lost, Nobi is not mute for good.
    this.stillTimer = on ? window.setTimeout(() => this.still(false), 15_000) : null;
    Sound.hold(on);
    Speech.hold(on);
    Murmur.hush("listen", on);
  }

  private open(held: boolean, phase: "opening" | "listening" = "opening") {
    this.still(true);
    this.stopTimer();
    this.about = State.currentApproval?.requestId ?? null;
    if (!State.hearing) this.before = now();
    State.hearing = { phase, held, levels: [], said: "", answer: "", tone: "info", choices: [], hints: this.hints() };
    // A card stays where it is: the header says that the microphone is open.
    if (State.mode !== "expanded" || State.view !== "approval") this.show();
    void IslandBridge.listenPhrases().then((all) => {
      this.phrases = new Map((all ?? []).map((s) => [s.command, s.phrases[0] ?? ""]));
      if (State.hearing?.phase === "listening" || State.hearing?.phase === "opening") State.hearing.hints = this.hints();
      State.notify();
    });
    State.notify();
  }

  private show() {
    this.island.awaits(true);
    this.island.setView("listen");
  }

  private hints(): string[] {
    const at = { waiting: State.approvals.length, working: atWork().length, sessions: State.sessions.length, paused: State.paused };
    return worthSaying(at).map((c) => this.phrases.get(c) ?? "").filter(Boolean);
  }

  private stopTimer() {
    if (this.timer != null) window.clearTimeout(this.timer);
    this.timer = null;
  }

  /** What came of it, for as long as it takes to read. */
  private answer(said: string, answer: string, tone: Hearing["tone"] = "info", hints: string[] = [], choices: Choice[] = [], least = 0) {
    this.still(false);
    // A window that has only just loaded may hear of the end first.
    this.before ??= now();
    State.hearing = { phase: "done", held: false, levels: [], said, answer, tone, choices, hints };
    if (choices.length && State.view !== "listen") this.show();
    this.stopTimer();
    this.timer = window.setTimeout(this.over, Math.max(least, staysFor(said + answer + hints.join(""), choices.length)));
    State.notify();
  }

  private offer(said: string, question: string, choices: Choice[], tone: Hearing["tone"] = "info") {
    this.answer(said, question, tone, [], choices);
  }

  private over = () => {
    this.timer = null;
    // Somebody is at it: once the pointer has gone.
    if (this.island.isUnderPointer && State.view === "listen") this.timer = window.setTimeout(this.over, 1500);
    else this.leave();
  };

  /** Back to what the island was showing. */
  private leave() {
    const { before } = this;
    const here = State.view === "listen";
    this.forget();
    if (!here) return;
    if (State.approvals.length) this.island.showApprovals(true);
    else if (!before || before.folded) this.island.collapse();
    // It takes the keyboard: only from somebody who was typing in it.
    else if (before.view === "assistant") before.typing ? this.island.openAssistant() : this.island.collapse();
    else {
      const gone = before.view === "listen" || before.view === "greeting" || before.view === "approval";
      this.island.setView(gone ? State.defaultView() : before.view);
    }
  }

  private toSettings(page = "sesli") {
    this.leave();
    this.island.openSettings(page);
  }

  private say(said: string, answer: string, tone: Hearing["tone"] = "info") {
    this.tell(said, () => answer, tone);
  }

  /** An answer that names sessions. */
  private tell(said: string, answer: (called: Called) => string, tone: Hearing["tone"] = "info") {
    this.answer(said, answer(named), tone);
    Speech.say(answer(aloud));
  }

  /** Said to the question on the card; which one it was, or that it goes out, may have been picked from a list. */
  private toQuestion({ command, label, option }: Offer) {
    const { island } = this;
    if (State.view === "listen") this.leave();
    // Another card has come in front since the user began to speak.
    const same = !!this.about && this.about === State.currentApproval?.requestId;
    if (command === "send") {
      if (same && island.sendSaid()) return this.forget();
      return this.answer("", t(same ? "q.sendTitle" : "vo.noQuestion"), "warn");
    }
    // Which one it was, the card shows.
    if (!same || !island.pickSaid(option ?? -1, label)) return this.answer("", t("vo.noQuestion"), "warn");
    if (!island.asks()?.ready) return this.answer("", t("vo.picked"), "ok");
    this.answer("", t("vo.pickedAll", { send: this.phrases.get("send") ?? t("q.send") }), "ok");
  }

  private obey(offer: Offer) {
    const { island } = this;
    const { command, label } = offer;
    const card = State.currentApproval;
    // One that came up since the user began to speak can't be the one that is meant.
    const seen = !!card && card.requestId === this.about;
    switch (command) {
      case "option":
      case "send":
        return this.toQuestion(offer);
      case "stop": {
        const work = atWork();
        // The one whose card is up is the one that is meant.
        const meant = work.length === 1 ? work[0] : work.find((s) => seen && s.id === card.sessionId);
        if (!work.length) return this.tell(label, unstoppable);
        if (meant) return this.stop(label, meant.id);
        return this.offer(label, t("vo.stopWhich"), [
          ...work.slice(0, MOST).map((s) => ({ label: s.name, go: () => this.stop(label, s.id) })),
          { label: t("vo.all"), go: () => this.stop(label, null) },
        ]);
      }
      case "stopAll":
        return atWork().length ? this.stop(label, null) : this.tell(label, unstoppable);
      case "deny":
        if (!card) return this.say(label, t("vo.noRequest"));
        if (!seen) {
          const text = this.about ? "vo.otherCard" : "vo.newCard";
          this.about = card.requestId;
          const name = State.session(card.sessionId)?.name ?? "";
          return this.offer(label, t(text, { name }), [{ label: t("ap.deny"), go: () => this.obey({ command, label }) }]);
        }
        island.denyFront();
        return this.answer(label, t("out.denied"), "ok");
      case "allow":
        if (!card) return this.say(label, t("vo.noRequest"));
        this.forget();
        island.showApprovals(true);
        return this.say(label, t("vo.allowClick"), "warn");
      case "status":
        return this.tell(label, standing);
      case "waiting": {
        if (card) {
          this.forget();
          return island.showApprovals(true);
        }
        // Whoever asks in its own window, then whoever is done and hasn't been looked at.
        const asks = State.sessions.filter((s) => s.state === "elsewhere" || s.state === "question" || s.fresh).sort(byNeed)[0];
        if (!asks) return this.say(label, t("vo.nobody"));
        this.forget();
        return island.showSession(asks.id);
      }
      case "open":
        this.forget();
        return island.setView(State.defaultView());
      case "close":
        this.forget();
        return State.approvals.length ? island.foldApproval() : island.collapse();
      case "quiet":
        // For an hour: it may have been a video that said so, and nobody noticed.
        if (!State.settings.dnd) void Bridge.setDnd(true, "60");
        return this.answer(label, t(State.settings.dnd ? "fl.dndOn" : "vo.quietHour"), "ok");
      case "sound":
        if (State.settings.dnd) void Bridge.setDnd(false);
        // Switched off for good, they stay off: that is Settings' to say.
        if (!State.settings.soundEnabled || State.settings.soundVolume <= 0) {
          return this.offer(label, t("vo.soundsOff"), [{ label: t("hdr.settings"), go: () => this.toSettings("bildirimler") }], "warn");
        }
        return this.answer(label, t("fl.dndOff"), "ok");
      case "pause":
        if (State.paused) return this.say(label, t("vo.paused"));
        return this.offer(label, t("vo.pauseClick"), [{ label: t("hdr.pause"), go: () => {
          if (!State.paused) island.togglePause();
          this.answer(label, t("vo.paused"), "ok");
        } }]);
      case "resume":
        if (!State.paused) return this.say(label, t("vo.onWatch"));
        island.togglePause();
        return this.say(label, t("vo.back"), "ok");
      case "hide":
        if (!State.settings.buddy) return this.say(label, t("vo.noMascot"));
        void Bridge.buddyDo("hide");
        return this.say(label, t("vo.bye"), "ok");
      case "come":
        void Bridge.buddyDo("come");
        return this.say(label, t("vo.here"), "ok");
      case "dance":
      case "trick":
        this.answer(label, "", "ok", [], [], island.perform(command === "trick" ? "own" : "dance"));
        return void Bridge.buddyDo(command);
      case "write": {
        const to = State.sessions.filter(canTell).sort(newest)[0];
        this.forget();
        return to ? island.writeTo(to.id) : island.openAssistant();
      }
      case "assistant":
        this.forget();
        return island.openAssistant();
      case "settings":
        this.leave();
        return island.openSettings();
      case "focus":
        return this.say(label, t("vo.timer", { n: Focus.start() }), "ok");
    }
  }

  private stop(said: string, id: string | null) {
    const some = id ? State.sessions.filter((s) => s.id === id) : atWork();
    this.island.stop(id, true);
    this.tell(said, (called) => goesOut(some.map(called)), "ok");
  }
}
