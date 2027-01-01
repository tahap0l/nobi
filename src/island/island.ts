// The island: DOM shell, open/close animation, owl placement, input and the
// frame loop. The loop only runs while something is moving, and never while the
// island is hidden — a sleeping Nobi costs no CPU.

import { OwlEngine, nextFrame, type Activity, type OwlEmote, type OwlMood, type OwlNews } from "../baykus/owl";
import { OwlGreeting } from "../baykus/greeting";
import { safely } from "../baykus/safely";
import { Stroke } from "../baykus/stroke";
import { mascot } from "../baykus/temper-link";
import { asDoing } from "../core/activity";
import { Agenda } from "../core/agenda";
import { Tracked, clamp } from "../core/anim";
import { Bridge, IS_TAURI, IslandBridge, onEvent, type Anchor, type DecisionOptions, type InteractiveResponse, type Left, type Seat, type Stopping } from "../core/bridge";
import { atHome } from "../core/launcher";
import type { Entry } from "../core/coming";
import { Events } from "../core/events";
import type { ChecksOver } from "../core/finish";
import type { LiveNews } from "../core/live";
import { sameLeft } from "../core/left";
import { prefersReducedMotion } from "../core/motion";
import { watchScale } from "../core/page-scale";
import { markNewsSeen, newsFor, seenNews } from "../core/news";
import { asksYou } from "../core/attention";
import { First } from "../core/first";
import { Focus } from "../core/focus";
import { nameAndKind } from "../core/given";
import { handsOn } from "../core/hands";
import { Wardrobe, dressedNow } from "../core/outfit";
import { Marks } from "../core/enclosed";
import type { Look } from "../core/look";
import { asTold, asWord, knits, type Pastime } from "../core/pastime";
import { rains, watchRain } from "../core/rain";
import { questions, type SaidAnswer } from "../core/said";
import { Shelf, type ShelfNews } from "../core/shelf";
import { lastWeek, recapDue, weekId } from "../core/recap";
import { cardFileName, type CardModel } from "../core/recap-card";
import { Murmur } from "../core/murmur";
import { Plans, type Planned } from "../core/planned";
import { Sound } from "../core/sound";
import { Speech } from "../core/speech";
import type { Timer } from "../core/timers";
import { D } from "../core/tempo";
import { TICK_MS } from "../core/edit-ticker";
import { needsHold,
  State, handBackTo, outcomeStep, isPlainLow, type FlashTone, type IslandMode, type IslandView, type Session, type Step,
type Approval } from "../core/state";
import { Update } from "../core/update";
import { getLang, getPlatform, isWayland } from "../i18n/core";
import { placed, t } from "../i18n/island";
import { h, icon } from "../ui/dom";
import { plainly } from "../ui/island-reveal";
import { paintRecap, pngBase64 } from "../ui/recap-image";
import { inTheRound } from "../clay/index";
import { forgetHeads } from "../ui/heads";
import { dress } from "../ui/tone";
import { canStopNow } from "../ui/tell";
import { startable } from "../ui/launcher";
import { handOver } from "../ui/result-card";
import { hearChat } from "./chat-facts";
import { hearMind } from "./muse";
import { hearKnocks } from "./knocks";
import { hearLetters } from "./letters";
import { hearPhone } from "./phone";
import { hearNudges } from "./nudges";
import { watchAgents } from "./untils";
import { isStale, sessionMood, syncMinis } from "../ui/minis";
import { SHRINK_AFTER_MS, buildPill, type Pill, type PillActions } from "../ui/pill";
import type { buildAssistant } from "../ui/assistant";
import type { Farewell } from "../ui/farewell";
import { buildViews, canStop, type ViewActions, type ViewHost } from "../ui/views";
import { Hand, type IslandAt } from "./carry";
import { EdgeClock, edgeOf } from "./edge";
import { IslandStateMachine } from "./fsm";
import { checksOver, expectResult, leaveToAgent, unexpectResult } from "./hooks";
import { look } from "./left";
import { finishWaits } from "./finish";
import { boxOpens, isBoxOpen, keep, lies, opened, screenOf } from "./enclosed";
import { checksWait } from "./results";
import { dueLines, microphone, timerSaid, together } from "./spoken";
import { Light } from "./light";
import {
  COMPACT_CORNER, COMPACT_H, EXPANDED_CORNER, EXPANDED_W, GREETING_H, HEADER_H, HIDDEN_W, HIT_MARGIN,
  OWL_OVERHANG, PILL_LINE, PILL_MIN, PILL_SMALL, VIEW_LEFT, VIEW_MIDDLE, corners, islandSize, isTall, owlPlacement, reaches, rowIn, seatOf, setMascotScale, sitsAt, toTell,
} from "./layout";
import { form, gives, isOut, isShy, type Below, type Form } from "./way";

const modeOrder = (m: IslandMode) => (m === "hidden" ? 0 : m === "compact" ? 1 : 2);

/** Which of a session's counters an answer added to (taken back when it never arrived). */
type Counted = "approved" | "denied" | null;

/** How often the island asks Rust whether it is quiet (quiet hours start and end on their own). */
const QUIET_POLL_MS = 60_000;
/** The first start's word about an update waits until the owl has said hello. */
const AFTER_GREETING_MS = 5_000;
/** The greeting stands for so long at most while the first request is on its way. */
const FIRST_WITHIN_MS = 2_500;
/**
 * A blur this soon after the island gave the keyboard back is that hand-back
 * itself (the window stops being focusable), not the user going elsewhere.
 */
const RELEASE_BLUR_MS = 400;
/** Opened to show its mascot's size, the island folds again this long after the last change. */
const SIZE_SHOWN_MS = 2_600;
/** Answered requests whose timeline line can still be corrected. */
const ANSWERED_KEPT = 40;

/** A pause in the user's writing: a card may take the place of the box they write in. */
const PAUSE_MS = 1_400;
/** The longest a card waits for one. */
const HOLD_CARD_MS = 20_000;
/** Folded for longer than this (ms), the island opens on the list, not on the session page it was on. */
const PAGE_KEPT_MS = 180_000;
/** With nothing going on the pill steps back into the edge after this long, and sooner when only the mouse called it. */
const REST_MS = 45_000;
const REST_AGAIN_MS = 3_000;
/** Whoever has just been at it, or has called it, has it whole for this long. */
const LINGERS_MS = 600;

/** A message stands on the pill for this long, unless it says otherwise. */
const FLASH_MS = 6_000;
/** The mouse rests on the folded island for this long and it opens, if the user wants that. */
const HOVER_OPENS_MS = 250;
/** The settings window is made after the first opening has had the machine to itself. */
const SETTINGS_SOON_MS = 1_500;
/** A shortcut is let go of within this time. */
const CALLED_MS = 1_200;
/** The open island says for so many seconds that it is about to fold. */
const FOLDS_IN_S = 4;
/** A third lower: a yes to something CRITICAL is no light matter. */
const LOWER = 0.8;
/** Of what a view is about the light looks for the middle of so much (px), if it is taller. */
const LIT_H = 180;
/** Nowhere near the island. */
const OUT = 9999;
/** The mascot goes on writing along for this long after the user's last letter. */
const WRITES_ALONG_MS = 1700;

/**
 * Where something is on its way: on the display's own pixels, which is where the
 * edge of a box is painted in any case, so that a movement that slows down lays
 * nothing out anew for a hundredth of one. Arrived, it is where it should be.
 * `both`: it grows to both sides alike.
 */
function onTheWay(v: number, moving: boolean, both = 1): number {
  if (!moving) return v;
  const ratio = (window.devicePixelRatio || 1) / both;
  return Math.round(v * ratio) / ratio;
}

/**
 * How the island moves (`Tracked.springTo`: response in seconds, damping). Opening, the width leads and the height comes
 * a beat later, both without a swing to be seen, and the mascot lands with them. Folding, all of it goes by one curve:
 * the mascot first, which would hang out of the island otherwise, then the height, then the width.
 */
const [WIDTH, HEIGHT, MASCOT] = [[0.38, 0.86], [0.44, 0.9], [0.38, 0.82]] as const;
const [FOLD_WIDTH_MS, FOLD_HEIGHT_MS, FOLD_CORNER_MS, FOLD_MASCOT_MS] = [360, 270, 320, 240];
/** Opening, the mascot stays on the pill until its words are as good as gone: it would run over them. */
const WORDS_FIRST_MS = 50;
/** The mascot makes room for a picture, and comes back, within so many seconds. */
const ASIDE_S = 0.16;

export class Island {
  readonly fsm = new IslandStateMachine();
  readonly owl = new OwlEngine();
  /** How the mascot is over minutes: the same for this one, the one on the desktop and the one that speaks. */
  private readonly self = mascot();
  /** When a minute of the agents' work last wore on it. */
  private workedAt = 0;
  private readonly wardrobe = new Wardrobe((outfit, yarn, also) => {
    this.owl.setOutfit(outfit, yarn);
    this.owl.setGarment(also);
    this.ensureRunning();
  });

  private root: HTMLElement;
  private islandEl!: HTMLElement;
  /** The two arcs with which it grows out of the screen's edge, and their size. */
  /** Where in its window the island sits (Rust says so), and how near the side is that it hangs from. */
  private seat: Seat = seatOf("center", "top");
  /** The user's, which carries the island to another place. */
  private readonly hand = new Hand({
    rect: () => this.islandRect(),
    lift: ({ grip, finger }) => Bridge.islandLift(grip, finger, prefersReducedMotion()),
    goes: (x, y) => void Bridge.islandGoes(x, y),
    letGo: (went) => void Bridge.islandLetGo(went),
    back: () => void Bridge.islandBack(),
    drawn: (step) => void Bridge.islandDrawn(step),
    draw: (seat, near) => this.sits(seat, near),
    click: () => this.fsm.click(),
    pressed: (on) => {
      this.islandEl.toggleAttribute("data-pressed", on);
      // Pressed, it is no longer waited for whether the mouse rests on it.
      if (on) this.fsm.cancelTimers();
    },
    held: (on) => this.isHeld(on),
  });
  /** The pill in its small form. */
  private small = false;
  /** It went out of somebody's way, and comes back once there is room again. */
  private aside = false;
  /** When the pointer left it, or called it (performance.now()): it doesn't go under a hand that is still there. */
  private leftAt = -Infinity;
  /** The user has sent it out of the way: until the pointer comes back to it, or something new happens. */
  private sentAway = false;
  /** When `restTimer` is due. */
  private restAt = 0;
  /** What waits until the island stands again. */
  private onLanding: (() => void) | null = null;
  private near = 1;
  private flares = [h("i", { class: "flare" }), h("i", { class: "flare" })];
  /** What joins the island to the edge it hangs from (layout.ts `reaches`). */
  private neck = h("i", { id: "neck" }, ...this.flares);
  private flare = "";
  private contentEl!: HTMLElement;
  private viewsEl!: HTMLElement;
  private owlCanvas!: HTMLCanvasElement;
  /** Where the mascot stands: the light round it, the floor, and what it is up to. */
  private stage!: HTMLElement;
  private stageCaption!: HTMLElement;
  private greetingCanvas!: HTMLCanvasElement;
  private wakeStrip!: HTMLElement;
  private compact!: Pill;
  /** How wide the pill is, or goes to; and when it may shrink (see `fitPill`). */
  private pillW = PILL_MIN;
  private pillLines = 1;
  private pillTimer: number | null = null;

  private header!: ViewHost;
  private viewActions!: ViewActions;
  private views!: Map<IslandView, ViewHost>;

  private width = new Tracked(HIDDEN_W);
  private height = new Tracked(0);
  private radius = new Tracked(COMPACT_CORNER);
  private owlX = new Tracked(26);
  private owlY = new Tracked(12);
  private owlSize = new Tracked(8);
  /** Until when the mascot stays where it is, whether it goes by the folding's curve, and since when (performance.now()). */
  private owlWaits = 0;
  /** How much of it is there: nothing while a picture has its place (`stepsAside`). */
  private owlStays = 1;
  private owlFolds = false;
  private foldsSince = 0;
  private light!: Light;
  /** Its size changes just now: words that have no room yet are cut without dots (style.css). */
  private onItsWay = false;
  /** On the pill: how much time is left for the request that waits. */
  private readonly edge = new EdgeClock();
  /** So far to the right of the island's own corner lies what it holds, while it isn't as wide as that. */
  private off = 0;
  /**
   * The card that was just answered is still up, as a picture: which view it is, until when (performance.now()), what the
   * light falls on and in which colour, whether a click here answered it, and what comes then.
   */
  private leaves: { view: IslandView; until: number; what: string; lamp: string; here: boolean; next: (here: boolean) => void } | null = null;

  private greeting = new OwlGreeting();

  private running = false;
  private lastFrame = 0;
  /** When a shortcut was last pressed (performance.now()). */
  private calledAt = -Infinity;
  /** How long the next frame may wait (ms), and what brings it while the loop sleeps until then. */
  private pause = 0;
  private hurry = () => {};
  /** It was open when the page was last brought up to date. */
  private wasOpen = false;
  /** Frames in a row that ended in an exception, and the parts of the island that cannot be shown right now. */
  private failed = 0;
  private odd = new Set<string>();
  /** Where the island, the mascot and its place were last put: styles are written only when they change. */
  private shape = "";
  private perch = "";
  private place = "";
  private dirty = true;
  private canvasPx = 0;
  /** The pixel ratios the mascot's and the greeting's canvases were sized for. */
  private canvasDpr = 0;
  private greetingDpr = 0;
  private lastTick = 0;

  // Rust starts the window at full size so the launch greeting has room, but a
  // reload (the webview's process died) may find it still the wake strip:
  // the first shown mode asks for full size either way, harmless when it is.
  /** When it was last folded into the pill. */
  private foldedAt = Date.now();
  private collapsed = true;
  private collapseTimer: number | null = null;
  private wasInIsland = false;
  /** Its menu, or its mascot's, is on the screen. */
  private menuOpen = false;
  /** Whether the settings window has been asked for ahead: whoever opens the island may go on to it. */
  private settingsSoon = false;
  private onMascot = false;
  private readonly stroke = new Stroke();
  /** The song it nods to, or nodded to last (`State.media.since`). */
  private nodsTo = 0;
  private pushedRect = { x: -1, y: -1, w: -1, h: -1 };
  /** The window is cut to the island (Linux without a compositing manager): it has to hear of every step. */
  private cut = false;
  private flashTimer: number | null = null;
  private tickTimer: number | null = null;
  private lastMood = "";
  /** What the desktop mascot was last told: it shows all sessions, whatever page is open here. */
  private toldMood = "";
  private toldDoing: string | null = null;
  private toldPastime: string | null = null;
  private readonly lookForRain = watchRain(
    () => State.mode !== "hidden" || State.settings.buddy,
    () => asWord(this.pastime) !== this.toldPastime && State.notify(),
  );
  private lastAccent: string | null = null;
  /** A mood the assistant holds on the mascot while it waits for an answer. */
  private moodOverride: OwlMood | null = null;
  activityOverride: Activity | null = null;
  private lastDoing: Activity | null = null;
  private lastHelpers = 0;
  /** The island has the keyboard (the assistant's text box is up). */
  private keyboardOn = false;
  /** When the island last gave the keyboard back (performance.now()). */
  private keyboardOffAt = -Infinity;
  /** A text field on a card (the agenda) has the keyboard. */
  private typing = false;
  /** The user opened the island with its shortcut: their keys are for it until they fold it or go elsewhere. */
  private keysHere = false;
  /** The last of a script's questions has just been answered, or is gone: the keys that were here for it go back. */
  private askOver = false;
  /** When a key last went into the island (performance.now()), and whether letters are being put together. */
  private keyAt = -Infinity;
  private composing = false;
  /** A card came while the user was writing: since when it waits for them to pause, and the look at that. */
  private heldAt: number | null = null;
  private heldTimer: number | null = null;
  /** Nothing is going on: until this timer the pill stays. */
  private restTimer: number | null = null;
  /** The mouse called the pill out of the edge: nobody else needs it there. */
  private woken = false;
  /** What comes of a press on the pill, and of what it says. */
  private pillActions: PillActions = {
    open: () => this.fsm.click(),
    refit: () => this.fitPill(),
    stop: (sessionId) => this.stop(sessionId),
    stay: () => this.fsm.cancelTimers(),
  };
  /** Ends the mascot's writing along, a moment after the user's last letter. */
  private along: number | null = null;
  /** The field that asked for the keyboard, focused again once the window has it. */
  private typingField: HTMLElement | null = null;
  /**
   * The timeline line each answered request left, so an answer that never
   * reached the agent can say so instead; and the ids Rust reported
   * undelivered before the island had written that line.
   */
  private answered = new Map<string, { step: Step; sessionId: string; counted: Counted }>();
  private undelivered = new Set<string>();

  /** A view asked for while the island was not open: opening it shows that one. */
  private requestedView: IslandView | null = null;
  /** The assistant was opened from the pill (its hotkey): closing it folds back there. */
  private assistantFromPill = false;
  /** A card interrupted the assistant: it comes back once nothing waits. */
  private resumeAssistant = false;
  /** The weekly recap was opened from the pill: closing it folds back there. */
  private recapFromPill = false;
  /** A recap is being fetched: a second ask waits for it. */
  private recapLoading = false;
  /** Wakes the loop when the mood can change with nothing happening (a finish fading, sleep). */
  private moodTimer: number | null = null;
  /** Clocks on an open island whose mascot sleeps (the frame loop is stopped). */
  private slowTimer: number | null = null;
  private quietTimer: number | null = null;
  private quietAt = -Infinity;
  /** A dead view (an answered card, a gone session) is being replaced. */
  private settleQueued = false;
  /** Opened to show its mascot's size: until this timer folds it again. */
  private sizeTimer: number | null = null;
  /** The first start's request has been asked for. */
  private firstAsked = false;

  constructor(root: HTMLElement) {
    this.root = root;
    this.build();
    this.wireFsm();
    this.wireInput();
    this.owl.overhang = OWL_OVERHANG;
    this.owl.onDizzy = () => Sound.play("dizzy");
    // Somebody lives with this one: it minds what goes on, and what it says in its bubble it says with its hands here.
    this.owl.aware = true;
    this.owl.temper = this.self.temper;
    this.self.onSay = (kind, seconds) => {
      if (State.mode === "expanded" && this.owl.say(kind, seconds)) this.ensureRunning();
    };
    this.self.onHush = () => this.owl.hush();
    this.greeting.onComplete = () => {
      if (!this.firstRequest()) this.fsm.greetComplete();
    };
    State.subscribe(() => {
      this.dirty = true;
      this.ensureRunning();
      checksWait();
      finishWaits();
      boxOpens();
    });
    // An agenda item's time has come: a nudge from the owl (Rust shows the
    // notification and has the mascot say it). Quiet hours may have begun since
    // the last hook event, so ask Rust before making a sound.
    void onEvent<Entry[] | null>("agenda-due", (due) => {
      this.react("surprised");
      State.notify();
      void this.refreshQuiet().then(() => {
        Sound.play("reminder");
        // In words, too, where the user wants that of a note or a meeting.
        const said = together(dueLines(due ?? []), (kind) => Speech.says(kind));
        if (said) Speech.say(said, Sound.length("reminder") + 0.15);
      });
    });
    // The bubble records what is dictated (dictate.rs), or no more: nothing of Nobi's is said into that either.
    void onEvent<boolean>("dictating", (on) => microphone("dictation", on, this.hush));
    // A timer has run out: again and again, until somebody answers it (timers.rs). It is said the first time.
    void onEvent<Timer | null>("timer-rings", (timer) => {
      this.react("surprised");
      Sound.play("timer");
      const said = timer && timerSaid(timer);
      if (said) Speech.say(said, Sound.length("timer") + 0.15, false, "timer");
    });
    // It stands on the pill until it is answered, wherever that is done; an event, as long as it begins.
    Agenda.subscribe(() => State.notify());
    Events.subscribe(() => State.notify());
    Shelf.onCome((news) => this.shelved(news));
    // The user's own sound files: read now, and again when the settings window
    // says the folder was read again.
    const loadSounds = () => void Bridge.customSounds().then((found) => Sound.setCustom(found?.sounds ?? []));
    loadSounds();
    void onEvent<unknown>("sounds-changed", loadSounds);
    void onEvent<number>("sits", (minutes) => this.self.sits(minutes));
    // A newer Nobi, when the user asked to be told: said once in passing, then a
    // chip in the header. After an update, its first start says so.
    Update.onChange((now, before) => {
      State.notify();
      if (now.updated && !before.updated) {
        const done = t("upd.done", { v: now.updated });
        window.setTimeout(() => {
          this.flash(done, "ok");
          this.react("happy");
        }, AFTER_GREETING_MS);
      }
    });
    // Settings has the list, and one is changed here.
    void onEvent<number | null>("planned-show", (id) => this.changePlanned(Plans.all().find((one) => one.id === id) ?? null));
    hearNudges();
    watchAgents();
    hearKnocks();
    hearLetters();
    hearPhone({ flash: (...news) => this.flash(...news), halts: (stopping) => this.halts(stopping) });
    hearChat();
    hearMind();
    Update.load();
    void onEvent<string>("update-found", (v) => {
      void this.refreshQuiet().then(() => {
        if (!State.isQuiet) this.flash(t("upd.found", { v }), "info");
      });
    });
    // The checks of a pull request that was opened from here are over (finish/ours.rs).
    void onEvent<ChecksOver>("finish-checks", (over) => void this.refreshQuiet().then(() => checksOver(this, over)));
    void onEvent<number>("mascot-size", (percent) => this.trySize(percent));
    // The desktop mascot asks where things stand when it (re)loads.
    void onEvent<null>("buddy-ready", () => {
      void Bridge.toBuddy("buddy-mood", this.toldMood || asTold(State.mood, State.onWatch));
      void Bridge.toBuddy("buddy-accent", this.lastAccent);
      void Bridge.toBuddy("buddy-activity", this.toldDoing);
      void Bridge.toBuddy("buddy-pastime", this.toldPastime);
    });
    // An answer sent from here never reached the agent: the request was over
    // already (answered in the terminal, or the agent stopped waiting).
    void onEvent<{ requestId?: string }>("approval-undelivered", (p) => {
      if (typeof p?.requestId === "string") this.markUndelivered(p.requestId);
    });
    // The agent stopped waiting for a request (answered in the terminal, the
    // turn interrupted, the session closed): nobody may answer its card now.
    void onEvent<{ requestId?: string }>("approval-gone", (p) => {
      if (typeof p?.requestId === "string") this.dropApproval(p.requestId, t("out.gone"), true);
    });
    // The connected phone answered it (src-tauri/src/phone.rs).
    void onEvent<{ requestId?: string; decision?: string; answer?: string }>("approval-answered", (p) => {
      if (typeof p?.requestId === "string") this.answeredOnPhone(p.requestId, p.decision !== "allow", p.answer);
    });
  }

  /**
   * The mascot has said hello, and at the first start a request nobody made comes next, before any window: it
   * shows what Nobi is for (core/first.ts). The greeting stands until it is up. False: there is nothing to show.
   */
  private firstRequest(): boolean {
    if (this.firstAsked || !First.due) return false;
    this.firstAsked = true;
    const goOn = () => this.fsm.greetComplete();
    window.setTimeout(goOn, FIRST_WITHIN_MS);
    // It didn't come, or nobody was there to see it: the island is as at any other start, and so is the next one.
    const over = () => {
      goOn();
      if (First.due) void Bridge.welcoming(false);
    };
    void IslandBridge.firstRequest().then(over, over);
    return true;
  }

  /**
   * The request nobody made goes, if it is there. `answered`: a question comes in its place (`first`). `away`: the
   * user has put it away or goes elsewhere, and is asked nothing. `unseen`: its time is up, or its relay gone.
   */
  private endPractice(how: "answered" | "away" | "unseen"): boolean {
    const a = State.approvals.find((x) => x.practice);
    if (!a) return false;
    State.removeApproval(a.requestId);
    State.endSession(a.sessionId);
    Speech.hush();
    if (State.cardWarning?.requestId === a.requestId) State.cardWarning = null;
    if (how !== "answered") void Bridge.approvalDecline(a.requestId, "expired");
    if (how !== "unseen") this.nobodyIsNew();
    if (how === "answered") First.asks();
    else void Bridge.welcoming(false);
    State.notify();
    return true;
  }

  /** The first request has been seen, or isn't needed any more: it never comes again. */
  private nobodyIsNew() {
    First.note("seen");
    void IslandBridge.firstSeen();
  }

  /** An agent asks something itself: nobody has to be shown what that looks like. */
  agentAsks() {
    if (this.endPractice("away")) return;
    this.nobodyIsNew();
    void Bridge.welcoming(false);
  }

  /**
   * Rust no longer waits for `requestId`, so its card goes, with `note` on the
   * session's timeline. An answer given here meanwhile never reached the agent:
   * its line says so instead. `settled`: it was answered or given up elsewhere,
   * so nobody asks about it any more.
   */
  dropApproval(requestId: string, note: string, settled = false) {
    const a = State.approvals.find((x) => x.requestId === requestId);
    if (a?.practice && this.endPractice("unseen")) this.collapse();
    else if (a) this.finishApproval(requestId, note, undefined, false, settled);
    else this.markUndelivered(requestId);
  }

  /**
   * Says on the session's timeline that the answer to `requestId` did not
   * arrive, in place of the decision it named. Rust may report it before
   * the island has written that line: then the line says so when it is written.
   */
  markUndelivered(requestId: string) {
    const done = this.answered.get(requestId);
    if (!done) {
      if (State.approvals.some((a) => a.requestId === requestId)) this.undelivered.add(requestId);
      return;
    }
    this.answered.delete(requestId);
    const { step, sessionId, counted } = done;
    const tool = step.text.includes(" · ") ? step.text.slice(step.text.lastIndexOf(" · ")) : "";
    step.text = `${t("out.undelivered")}${tool}`;
    step.title = t("out.undeliveredTitle");
    // Nothing was allowed or denied after all.
    const s = State.session(sessionId);
    if (s && counted) s[counted] = Math.max(0, s[counted] - 1);
    State.notify();
  }

  /** A one-shot reaction, played by the island's mascot and the desktop one alike. */
  react(emote: OwlEmote) {
    if (emote === "approve" || emote === "deny") this.self.feel(emote === "approve" ? "approved" : "denied");
    this.owl.triggerEmote(emote);
    this.tellTwin(emote);
    this.ensureRunning();
  }

  /** Somebody has said something: the mascot looks at the words, and wakes for them. */
  glance() {
    State.lastActivity = performance.now();
    this.owl.glance();
    this.ensureRunning();
  }

  /** Hours of work without a break: both of them yawn. */
  yawn() {
    this.owl.yawn();
    this.tellTwin("yawn");
    this.ensureRunning();
  }

  /** What the mascot on the desktop does too. */
  private tellTwin(news: OwlNews) {
    void Bridge.toBuddy("buddy-emote", news);
  }

  // ── DOM ─────────────────────────────────────────────────────────────────────

  private build() {
    this.viewActions = {
      decide: (id, d, opts) => this.decide(id, d, opts),
      pressBegins: () => Bridge.pressBegins(),
      handToTerminal: (id) => this.handToTerminal(id),
      showCard: () => this.showHeldCard(),
      respond: (id, r, anchor) => this.respond(id, r, anchor),
      allowLow: (anchor: Anchor, ids?: string[]) => this.allowLow(anchor, ids),
      openFolder: (cwd) => void Bridge.openFolder(cwd),
      focusSession: (id) => this.focusSession(id),
      showSession: (id) => this.showSession(id),
      back: () => this.backToOverview(),
      forgetSession: (id) => {
        State.endSession(id);
        this.backToOverview();
      },
      takeBack: (sessionId, id) => this.takeBack(sessionId, id),
      tell: (sessionId, text, files, after) => this.tell(sessionId, text, files, after),
      lookFor: (sessionId) => this.lookFor(sessionId),
      openPicture: (sessionId, id) => this.openPicture(sessionId, id),
      backToBox: (sessionId) => this.backToBox(sessionId),
      says: (text, tone) => this.says(text, tone),
      keepPicture: () => void this.keepPicture(),
      leavePicture: () => this.leavePicture(),
      lookAgain: (display) => this.lookFor(State.picture?.session ?? "", display),
      letLook: () => void Bridge.lookAllow(),
      drawing: () => (this.drawnAt = performance.now()),
      openMade: (session, id) => this.openMade(session, id),
      leaveMade: () => this.leaveMade(),
      showMade: (session, id) => void IslandBridge.turnPictureShow(session, id).then((shown) => shown === false && this.says(t("made.gone"), "warn")),
      untell: (sessionId, id) => this.untell(sessionId, id),
      looksForTheWay: (sessionId) => void this.looksForTheWay(sessionId),
      compact: (sessionId) => void this.compacts(sessionId),
      openPort: (sessionId, left, port) => void this.openPort(sessionId, left, port),
      stopLeft: (sessionId, left) => this.stopLeft(sessionId, left),
      stop: (sessionId) => this.stop(sessionId),
      fine: (trapId) => this.fine(trapId),
      seen: (sessionId, what) => {
        const s = State.session(sessionId);
        if (s) s[what] = null;
        State.notify();
      },
      openSettings: (tab) => this.openSettings(tab),
      collapse: () => this.collapse(),
      foldApproval: () => this.foldApproval(),
      answer: (id, answer) => this.answerAsked(id, answer),
      putAway: (id) => this.putAway(id),
      turnTo: (id) => this.turnTo(id),
      askLater: () => this.askLater(),
      goThere: (parents) => void Bridge.focusSession("", parents).then((ok) => !ok && this.says(t("fl.noWindow"), "warn")),
      togglePause: () => this.togglePause(),
      toggleDnd: () => void Bridge.setDnd(!State.settings.dnd),
      openAssistant: () => this.openAssistant(),
      newSession: (folder, agent) => this.newSession(folder, agent),
      changePlanned: (one) => this.changePlanned(one),
      handOver: (id) => void this.handOver(id),
      assistantMood: (m) => {
        this.moodOverride = m;
        this.dirty = true;
        this.ensureRunning();
      },
      react: (e) => this.react(e),
      finished: (head, colour) => this.takesBack(head, colour),
      holds: (done, what) => this.holds(done, what),
      refreshQuiet: () => this.refreshQuiet(),
      saveRecap: (model, week) => void this.saveRecap(model, week),
    };
    const { header, views } = buildViews(this.viewActions);
    this.header = header;
    this.views = views;

    this.wakeStrip = h("div", { id: "wake-strip", "data-form": "none", "data-lamp": "", "data-news": "" });
    this.stageCaption = h("div", { class: "stage-caption", "aria-hidden": "true" });
    this.owlCanvas = h("canvas", { id: "owl-canvas" });
    this.greetingCanvas = h("canvas", { id: "greeting-canvas" });
    this.compact = buildPill(this.pillActions);

    this.viewsEl = h("div", { id: "views" });
    for (const v of this.views.values()) this.viewsEl.append(v.el);
    this.contentEl = h("div", { id: "content" }, this.header.el, this.viewsEl);
    // Dark from the start: the launch greeting opens an empty island, not a
    // header that fades out over it.
    this.light = new Light(this.contentEl);
    this.contentEl.append(this.light.veil);
    this.stage = h("div", { id: "owl-stage" }, this.light.beams, h("div", { class: "stage-floor" }), this.stageCaption);
    this.owlCanvas.style.opacity = "0";

    this.islandEl = h(
      "div",
      { id: "island" },
      this.neck,
      h("div", { id: "island-clip" }, h("div", { id: "stage-box" }, this.stage), this.greetingCanvas, this.contentEl, this.compact.el),
      this.edge.el,
      this.owlCanvas,
    );

    this.sizeGreeting(Math.min(2, window.devicePixelRatio || 1));
    // On a display with another scale the canvases are resized as they are next
    // drawn; a still mascot gets that one frame.
    watchScale(() => {
      this.dirty = true;
      this.ensureRunning();
    });

    this.root.append(this.wakeStrip, this.islandEl);
    if (IS_TAURI) window.addEventListener("resize", () => this.placeStrip());
    this.sits(this.seat);
  }

  private sizeGreeting(dpr: number) {
    this.greetingDpr = dpr;
    this.greetingCanvas.width = Math.round(EXPANDED_W * dpr);
    this.greetingCanvas.height = Math.round(GREETING_H * dpr);
    this.greetingCanvas.style.width = `${EXPANDED_W}px`;
    this.greetingCanvas.style.height = `${GREETING_H}px`;
  }

  // ── State machine ───────────────────────────────────────────────────────────

  private wireFsm() {
    this.fsm.onFolding = (seconds) => this.showFolding(seconds);
    this.fsm.onTransition = (from, to) => {
      switch (to) {
        case "hidden":
          this.requestedView = null;
          this.setMode("hidden");
          break;
        case "petit":
          if (from === "selam") {
            this.greeting.interrupt();
            // What is new, or a Monday's recap, comes once the greeting has had its moment.
            if (!this.firstRequest()) window.setTimeout(() => this.showNews() || void this.showRecap(false), 1200);
          } else if (from === "hidden") Sound.play("peek");
          this.requestedView = null;
          this.foldedAt = Date.now();
          this.setMode("compact");
          if (!this.wasInIsland) this.fsm.mouseLeft();
          break;
        case "home": {
          // A card or a view asked for during the greeting ends it.
          if (from === "selam") {
            this.greeting.interrupt();
            this.firstRequest();
          }
          // The session page left open is where one was, for a while; hours later it is the list.
          if (Date.now() - this.foldedAt > PAGE_KEPT_MS) State.detailId = State.picture = State.made = null;
          const view = this.requestedView ?? State.defaultView();
          this.requestedView = null;
          this.expand(view);
          if (!this.wasInIsland) this.fsm.mouseLeft();
          // While an agent waits the machine is its own; one that is only practised leads to the setup.
          if ((view !== "approval" || State.currentApproval?.practice) && !this.settingsSoon) {
            this.settingsSoon = true;
            window.setTimeout(() => void Bridge.settingsSoon(), SETTINGS_SOON_MS);
          }
          break;
        }
        case "selam":
          this.expand("greeting");
          this.greeting.start();
          Sound.play("hoot", "done");
          break;
      }
      State.notify();
    };
  }

  launch() {
    this.fsm.launch();
  }

  private setMode(mode: IslandMode) {
    const prev = State.mode;
    if (mode === prev) return;
    State.mode = mode;
    if (mode !== "compact") this.woken = false;
    // With the light, not with the press.
    if (mode === "expanded" && prev !== "expanded") window.setTimeout(() => State.mode === "expanded" && Sound.play("open"), WORDS_FIRST_MS);
    if (prev === "expanded" && mode !== "expanded") {
      Sound.play("close");
      this.resumeAssistant = false;
      // The question was the last of the first start.
      if (First.folds()) void Bridge.welcoming(false);
    }
    this.updateWindowCollapsed();
    this.owlWaits = mode === "expanded" && prev === "compact" ? performance.now() + WORDS_FIRST_MS : 0;
    // How tall it gets is measured now: what the view missed while the island was folded comes first.
    // (A request's card misses nothing, and Rust hears of it once it is drawn.)
    if (mode === "expanded" && !this.wasOpen && State.view !== "approval") {
      this.showView();
      this.syncView(false);
    }
    this.animateGeometry(modeOrder(mode) < modeOrder(prev));
    this.syncKeyboard();
    this.syncQuietPoll();
    State.notify();
  }

  private expand(view: IslandView) {
    if (view !== State.view) this.endTypingOutside(view);
    State.view = view;
    if (State.mode !== "expanded") this.setMode("expanded");
    else this.animateGeometry(false);
    this.syncKeyboard();
    State.notify();
  }

  setView(view: IslandView) {
    if (this.fsm.state !== "home") {
      // Folded, hidden or still greeting: open through the state machine, so the
      // pin and the fold timer apply to what is on screen from now on.
      this.requestedView = view;
      this.fsm.forceHome();
      return;
    }
    if (view !== State.view) this.endTypingOutside(view);
    State.view = view;
    this.dirty = true;
    this.ensureRunning();
    this.syncKeyboard();
  }

  /** Opens the assistant and hands it the keyboard. */
  openAssistant() {
    this.endPractice("away");
    if (!(State.mode === "expanded" && State.view === "assistant")) {
      // From the pill (its hotkey), closing the assistant folds back to the pill;
      // from the open island, it goes back to the overview.
      this.assistantFromPill = this.fsm.state !== "home";
    }
    // A request waiting for an answer comes first, opened even while quiet: it
    // was asked for. The assistant follows it once it is answered on the card.
    if (State.approvals.length) {
      this.showApprovals(true);
      this.resumeAssistant = State.mode === "expanded";
      return;
    }
    this.fsm.pinned = true;
    this.setView("assistant");
    this.syncKeyboard();
    this.focusAssistant();
  }

  private get assistant() {
    return this.views.get("assistant") as ReturnType<typeof buildAssistant> | undefined;
  }

  /** The assistant, set to start an agent: in the project of `folder` and as `agent` when they are given. */
  newSession(folder?: string, agent?: string) {
    this.assistant?.startSession(folder, agent);
    this.openAssistant();
  }

  /** The assistant, with one that is planned in its box, to be changed; null: to plan one. */
  changePlanned(one: Planned | null) {
    this.assistant?.changePlanned(one);
    this.openAssistant();
  }

  /** Another agent goes on with a session's work, in its folder: the user reads and changes what it is told, and starts it. */
  private async handOver(id: string) {
    const s = State.session(id);
    if (!s) return;
    const text = handOver(s);
    const held = await IslandBridge.givenMasked(text);
    const root = s.result?.turned?.root || s.cwd;
    this.assistant?.startSession(atHome(root), startable(s.agent)?.id, { text: (held?.text ?? text).replace(/\{\{key-\d+\}\}/g, "\u2022\u2022\u2022"), at: root });
    this.openAssistant();
  }

  private focusAssistant() {
    this.assistant?.focus();
  }

  /**
   * Puts the caret back in the field that has the keyboard — the assistant's
   * box, or the card field that asked for it — unless the focus is already in
   * that view. Run once Rust has made the window the keyboard focus: a
   * field focused before that shows no caret and takes no key on Linux.
   */
  private refocusField() {
    if (!this.keyboardOn || State.mode !== "expanded") return;
    const active = document.activeElement;
    if (State.view === "assistant") {
      if (!this.views.get("assistant")?.el.contains(active)) this.focusAssistant();
    } else if (active && active !== document.body) {
      return;
    } else if (this.typing && this.typingField?.isConnected) {
      this.typingField.focus();
    } else if (this.keysHere) {
      // Where the keys begin: the first session, or the card itself, never one of its buttons.
      const view = this.views.get(State.view)?.el;
      const first = view?.querySelector<HTMLElement>(State.view === "overview" ? ".session, [data-keys-first]" : "[data-keys-first]");
      (first ?? view)?.focus({ preventScroll: true });
    }
  }

  /**
   * No field the island stops showing keeps the focus: with the window
   * still focused, keys meant for the terminal would land in a hidden draft.
   */
  private releaseFields() {
    this.typingField = null;
    const active = document.activeElement as HTMLElement | null;
    if (!active || active === document.body || !this.root.contains(active)) return;
    if (active.isContentEditable || active.matches("input, textarea, select")) active.blur();
  }

  /**
   * The island takes the keyboard only while the assistant or a text field is
   * in use, and stays open meanwhile; anything else gives both back.
   */
  private syncKeyboard() {
    if (State.mode !== "expanded") this.typing = this.keysHere = false;
    const on = State.mode === "expanded" && (State.view === "assistant" || State.view === "picture" || this.typing || this.keysHere);
    if (on) this.askOver = false;
    // Whoever types sees that it goes here, and not to the window behind.
    this.islandEl.toggleAttribute("data-keys", on && this.keysHere);
    if (on === this.keyboardOn) return;
    if (!on && (State.view === "approval" || State.view === "ask" || this.askOver) && State.mode === "expanded" && this.lingers()) return;
    this.askOver = false;
    this.keyboardOn = on;
    if (on) {
      // Rust makes the window the keyboard focus; the field takes it
      // once it has — here, and on the window's focus event.
      void Bridge.islandKeyboard(true).then(() => this.refocusField());
    } else {
      this.keyboardOffAt = performance.now();
      this.releaseFields();
      void Bridge.islandKeyboard(false);
    }
    if (!on) {
      this.moodOverride = null;
      this.dirty = true;
      if (!State.approvals.length && State.view !== "ask") {
        this.fsm.pinned = false;
        // The pin held the island open; with the mouse already elsewhere, the
        // usual fold timer starts now rather than at the next hover.
        if (this.fsm.state === "home" && !this.wasInIsland) this.fsm.mouseLeft();
      }
    }
  }

  /**
   * A card has just taken the place of the box the user wrote in. Their hands
   * may still be at it: the island keeps the keyboard until they have paused,
   * so that the rest of the sentence, and the Enter after it, end here and not
   * in the window behind.
   */
  private lingers(): boolean {
    const left = PAUSE_MS - (performance.now() - this.keyAt);
    if (left <= 0) return false;
    this.typing = false;
    this.releaseFields();
    window.setTimeout(() => this.syncKeyboard(), left + 20);
    return true;
  }

  /** The user is in the middle of writing something on the island, or of drawing on a picture there. */
  private get writing(): boolean {
    if (!this.keyboardOn || State.mode !== "expanded") return false;
    if (State.view === "picture") return performance.now() - this.drawnAt < PAUSE_MS;
    const field = document.activeElement?.matches?.("input, textarea, [contenteditable]");
    return !!field && (this.composing || performance.now() - this.keyAt < PAUSE_MS);
  }

  /**
   * A card that comes while the user writes waits for them to pause; until
   * then the header names it, and Escape or a click there brings it up. It
   * counts as queued all the while, and its time runs.
   */
  private holdCard() {
    this.heldAt ??= performance.now();
    State.cardHeld = true;
    this.heldTimer ??= window.setInterval(() => {
      const waited = performance.now() - (this.heldAt ?? 0);
      if (!State.approvals.length && !State.waitingAsk) this.letCardGo();
      else if (!this.writing || waited > HOLD_CARD_MS) this.showHeldCard();
    }, 150);
  }

  private letCardGo() {
    if (this.heldTimer != null) window.clearInterval(this.heldTimer);
    this.heldTimer = this.heldAt = null;
    if (!State.cardHeld) return;
    State.cardHeld = false;
    State.notify();
  }

  private showHeldCard() {
    this.letCardGo();
    this.showApprovals(true, State.approvals.length ? "approval" : "ask");
  }

  /** A text field the new view does not show cannot be typed into any more. */
  private endTypingOutside(view: IslandView) {
    if (!this.typing) return;
    const field = document.activeElement?.closest?.("[data-typing]");
    if (field && this.views.get(view)?.el.contains(field)) return;
    this.typing = false;
  }

  /** Typing is over (the field lost the focus, another app took it). */
  private endTyping() {
    if (!this.typing) return;
    this.typing = false;
    this.syncKeyboard();
  }

  collapse() {
    // A waiting request keeps the island open; closing would hide the card while
    // Claude Code waits on it. Hand it to the terminal instead if that is meant.
    if (State.approvals.length) return;
    this.fsm.pinned = false;
    this.assistantFromPill = false;
    this.resumeAssistant = false;
    this.fsm.forcePetit();
    // The state machine already counts the island as folded (it was opened some
    // other way): fold the island itself rather than leave it stuck open.
    if (this.fsm.state === "petit" && State.mode === "expanded") this.setMode("compact");
  }

  /**
   * Sets the waiting card aside ("Later", Esc, the open/fold hotkey): the island
   * folds to the pill, which keeps saying a request waits, and the request keeps
   * waiting — its time runs on, and at the end the terminal takes over as ever.
   * A click on the pill, the hotkey or tray Open brings the card back, and
   * views.ts arms it afresh: Rust hears it is shown again, and it takes
   * no press for a moment.
   */
  foldApproval() {
    if (this.endPractice("away")) return this.collapse();
    if (!State.approvals.length || State.mode !== "expanded") return;
    // The user went elsewhere: the assistant does not come back after the card.
    this.resumeAssistant = false;
    // Folded, never hidden: the pill keeps the request in sight.
    this.fsm.pinned = true;
    State.view = "approval";
    this.fsm.forcePetit();
    if (this.fsm.state === "petit" && State.mode === "expanded") this.setMode("compact");
  }

  reveal() {
    this.aside = false;
    this.fsm.reveal();
  }

  /** The user is needed: that is seen wherever the island is, and whatever lies below it. */
  private get isNeeded(): boolean {
    if (State.approvals.length || State.outOfReach || questions(State.said).length) return true;
    const now = new Date();
    if (!State.isQuiet && (Agenda.calling(now).length || Events.waiting(now).length)) return true;
    return State.sessions.some((s) => handsOn(s, now.getTime()));
  }

  /** Something goes on: the pill has a reason to be there. */
  private get goesOn(): boolean {
    const now = Date.now();
    // Music keeps it out, but doesn't fetch it: it may play all day.
    if (State.tick || State.said.length || (State.music && (State.mode !== "hidden" || this.aside))) return true;
    // Also a reminder that has stepped back: its bell is nowhere else to be seen.
    if (!State.isQuiet && Agenda.waiting().length + Events.waiting().length) return true;
    // Whoever has read what a turn ended with has had it pointed out to them.
    return State.sessions.some((s) => s.fresh || (s.state !== "idle" && s.state !== "finished" && s.state !== "error" && !asksYou(s) && !isStale(s, now)));
  }

  /** What the folded island is just now, by what it has to say and by what lies below it (way.ts). */
  private get folded(): Form {
    const flash = State.flash && State.flash.until > Date.now() ? State.flash : null;
    return form({
      ...State.way,
      over: State.settings.islandOver,
      waits: this.isNeeded,
      sent: this.sentAway,
      called:
        this.wasInIsland || this.menuOpen || this.hand.holds || Shelf.near || !!State.talk || !!flash?.word ||
        performance.now() - this.leftAt < LINGERS_MS,
      news: !!flash,
      busy: this.goesOn,
      rests: State.settings.islandIdle === "edge",
      free: !this.seat.cling,
    });
  }

  /** Chosen in the island's menu. */
  does(what: "open" | "fold" | "away") {
    if (what === "open") {
      if (State.paused) this.togglePause();
      this.setView(State.defaultView());
    } else {
      // Asked to go it goes at once, and as far as it may: what waits for the user stays in sight.
      this.sentAway = what === "away";
      if (State.mode === "expanded") this.fsm.forcePetit();
      this.syncRest();
    }
  }

  /** Rust: the island stays where it is for as long as its menu hangs from it, wherever in that the mouse is. */
  menu(open: boolean) {
    this.menuOpen = open;
    if (!open) this.isLeft();
    this.syncRest();
  }

  /** Nobody is at it any more: a moment later it may go. */
  private isLeft() {
    this.leftAt = performance.now();
    window.setTimeout(() => this.syncRest(), LINGERS_MS + 20);
  }

  /** Rust: what lies below it now is something else, or somebody else is in front. */
  lies(way: Below) {
    State.way = way;
    State.notify();
  }

  /**
   * With nothing to say, the pill steps back into the edge, and so it does where it would cover
   * somebody's tabs; the first thing that happens brings it out again, and so does the mouse at
   * the edge.
   */
  private syncRest() {
    const is = this.folded;
    this.showForm(is);
    if (State.mode === "hidden") {
      const comes = this.aside || this.goesOn || this.isNeeded || State.talk || State.flash;
      if (comes && isOut(is) && !State.paused) this.reveal();
      return;
    }
    const { below, film } = State.way;
    const bare = below === "nothing" && !film;
    if (State.mode !== "compact" || State.paused || isOut(is)) {
      if (this.restTimer != null) window.clearTimeout(this.restTimer);
      this.restTimer = null;
      return;
    }
    // Nobody's way: as long as ever. Else as soon as nobody is at it.
    const wait = !bare || this.sentAway || State.settings.islandOver === "needed" ? 0 : this.woken ? REST_AGAIN_MS : REST_MS;
    const at = performance.now() + wait;
    if (this.restTimer != null && this.restAt <= at) return;
    if (this.restTimer != null) window.clearTimeout(this.restTimer);
    this.restAt = at;
    this.restTimer = window.setTimeout(() => {
      this.restTimer = null;
      if (State.mode !== "compact" || isOut(this.folded)) return;
      this.aside = !bare || this.sentAway;
      this.fsm.forceHidden();
    }, wait);
  }

  /** The small form is the pill's own; the line and the dot are drawn where a hidden island has its strip. */
  private showForm(is: Form) {
    const small = is === "small" && State.mode === "compact";
    if (small !== this.small) {
      this.small = small;
      this.islandEl.toggleAttribute("data-small", small);
      this.takeRoom(small ? PILL_SMALL : this.compact.width(), small ? 1 : this.compact.lines());
    }
    const strip = this.wakeStrip.dataset;
    const left = State.mode === "hidden" && !State.paused && !isOut(is) ? is : "none";
    if (strip.form !== left) strip.form = left;
    const mood = this.moodNow;
    const lamp = mood === "idle" || mood === "sleeping" ? "" : this.lamp(mood);
    if (strip.lamp !== lamp) strip.lamp = lamp;
    const news = left !== "none" && State.flash && State.flash.until > Date.now() ? State.flash.tone : "";
    if (strip.news !== news) strip.news = news;
  }

  openSettings(tab?: string) {
    // The setup's window comes once it has something to show (`settings-focused`): until then the island stands.
    if (tab === "hosgeldin") First.yes();
    else this.yieldToSettings();
    void Bridge.openSettingsWindow(tab);
  }

  /**
   * The user has turned to the settings window. X11 also gives the window in front the focus
   * anew as a shortcut is let go of: the island that was just called stays.
   */
  settingsFocused() {
    if (performance.now() - this.calledAt < CALLED_MS) return;
    this.yieldToSettings();
  }

  /** Another Nobi window needs the top of the screen; a waiting card stays. */
  private yieldToSettings() {
    this.endPractice("away");
    if (State.approvals.length || State.mode !== "expanded") return;
    this.collapse();
  }

  /**
   * The size slider in Settings is being dragged: the mascot shows the size at
   * once. A folded island opens for it, and folds again a moment after the last
   * change unless the mouse has come over.
   */
  trySize(percent: number) {
    State.settings.islandMascotSize = percent;
    this.dirty = true;
    this.ensureRunning();
    const folded = this.fsm.state === "petit" || this.fsm.state === "hidden";
    if (this.sizeTimer != null) window.clearTimeout(this.sizeTimer);
    else if (!folded || State.paused || State.approvals.length) return;
    else this.setView("overview");
    this.sizeTimer = window.setTimeout(() => {
      this.sizeTimer = null;
      if (!this.wasInIsland && State.view === "overview") this.collapse();
    }, SIZE_SHOWN_MS);
  }

  /**
   * Opens on the approval card and keeps the island open until it is answered.
   * While quiet a new card only peeks out — the compact island says a request
   * is waiting — unless the user asked for it (`explicit`: a shortcut).
   * What a script asks (`ask`) comes up in the same way, and after every request.
   */
  showApprovals(explicit = false, view: "approval" | "ask" = "approval") {
    if (!explicit && this.writing) {
      this.holdCard();
      State.notify();
      return;
    }
    if (State.cardHeld) this.letCardGo();
    this.fsm.pinned = true;
    // The assistant comes back after the card only if it was in use when the
    // card came: it had the keyboard and the island the focus. If the user had
    // already gone back to the terminal or the browser, taking the keyboard
    // from them later would send their next keys into the assistant.
    // Asked before the card takes the keyboard back.
    if (State.mode === "expanded" && State.view === "assistant") {
      this.resumeAssistant = this.keyboardOn && document.hasFocus();
    }
    if (State.mode === "expanded") this.setView(view);
    else if (((State.isQuiet || isShy(State.way)) && !explicit) || this.hand.holds) {
      State.view = view;
      this.reveal();
      // In a hand the pill says so, and the card opens where it is put.
      if (this.hand.holds) this.onLanding = () => this.showApprovals(explicit, view);
    } else {
      this.setView(view);
    }
    State.notify();
  }

  // ── What scripts and agents ask (core/said.ts) ──────────────────────────────

  /** A question waits: its card comes up, unless a request does, or another question is being answered. */
  asks() {
    if (State.approvals.length || !State.waitingAsk) return;
    if (!(State.mode === "expanded" && State.view === "ask")) this.showApprovals(false, "ask");
  }

  /** The user turns to this one, wherever it stood. */
  private turnTo(id: number) {
    State.askId = id;
    State.askLater.delete(id);
    if (!State.approvals.length) this.showApprovals(true, "ask");
  }

  /** The user sets them all aside: they wait as rows under the sessions, and on the pill. */
  private askLater() {
    for (const s of questions(State.said)) State.askLater.add(s.id);
    State.askId = null;
    this.endTyping();
    this.keysHere = false;
    this.fsm.pinned = false;
    State.view = State.defaultView();
    this.collapse();
    this.syncKeyboard();
  }

  private answerAsked(id: number, answer: SaidAnswer) {
    // Not the nod that an allowed request gets: this allows nothing.
    this.react("happy");
    this.saidGoes(id, "allow");
    void IslandBridge.saidAnswer(id, answer).then((took) => took === false && this.says(t("said.gone"), "info"));
  }

  private putAway(id: number) {
    this.saidGoes(id, "back");
    void IslandBridge.saidAway(id);
  }

  /** It has been dealt with: its card says so for a moment, and it stands there no longer. Rust tells what does, by and by. */
  private saidGoes(id: number, how: Farewell) {
    if (State.view === "ask" && State.asked?.id === id) this.saysGoodbye(how, "said", true, () => this.afterAsked());
    State.said = State.said.filter((s) => s.id !== id);
    State.notify();
  }

  /** The question on the card is answered or gone: the next one, or back to what was there. */
  private afterAsked() {
    State.askId = null;
    if (this.typing && !document.activeElement?.closest?.("[data-typing]")) this.endTyping();
    const next = State.defaultView();
    this.fsm.pinned = this.keyboardOn || next === "ask";
    if (State.mode !== "expanded") {
      State.view = next;
      return;
    }
    this.setView(next);
    if (next === "ask" || State.approvals.length) return;
    // The user came for this, and goes on where they were: with the next word they type, not with the Enter after it.
    this.askOver = this.keyboardOn;
    this.typing = this.keysHere = false;
    this.syncKeyboard();
    if (!this.wasInIsland) this.fsm.mouseLeft();
  }

  /** After an update, once: what is new (core/news.ts). False when there is nothing, or not now. */
  showNews(): boolean {
    const lines = newsFor(State.version, seenNews(), isWayland(), State.voiceGone);
    if (!lines.length || !this.freeForRecap()) return false;
    State.news = lines;
    markNewsSeen();
    this.recapFromPill = this.fsm.state !== "home";
    this.setView("news");
    State.notify();
    return true;
  }

  /**
   * Last week's numbers from the history. `manual` (the tray): now, any day.
   * Otherwise once a week from Monday morning (recap.ts `recapDue`), with the
   * recap and the history on, and only while the island is free: no request
   * waiting, not paused or quiet, not in use. A week without a request is
   * marked seen without a word.
   */
  async showRecap(manual: boolean) {
    if (this.recapLoading) return;
    const now = new Date();
    const auto = State.settings.recapEnabled && State.settings.auditEnabled;
    const week = manual ? weekId(lastWeek(now)) : auto ? recapDue(now, seenRecap()) : null;
    if (!week || (!manual && !this.freeForRecap())) return;
    const starts = lastWeek(now);
    this.recapLoading = true;
    const data = await IslandBridge.recap(starts, now.getTimezoneOffset()).finally(() => {
      this.recapLoading = false;
    });
    if (!data) {
      if (manual) this.says(t("recap.off"), "info");
      else markRecapSeen(week);
      return;
    }
    if (!manual) {
      if (data.total === 0) {
        markRecapSeen(week);
        return;
      }
      // Still free after the wait, or it waits for the next chance.
      if (!this.freeForRecap()) return;
    }
    // A waiting request comes first; the tray can ask again after it.
    if (State.approvals.length) return;
    markRecapSeen(week);
    State.recap = { week, starts, data };
    this.recapFromPill = this.fsm.state !== "home";
    this.setView("recap");
    State.notify();
  }

  private freeForRecap(): boolean {
    return (
      !State.paused &&
      !State.isQuiet &&
      !State.approvals.length &&
      State.mode !== "expanded" &&
      this.fsm.state !== "selam" &&
      !this.keyboardOn
    );
  }

  /** Session detail: timeline, counters, go to window. */
  showSession(id: string) {
    const s = State.session(id);
    if (!s) return;
    State.detailId = id;
    if (!State.approvals.length) s.fresh = false;
    this.setView(State.approvals.length ? "approval" : "session");
    State.notify();
  }

  /** Back from the session view or the assistant (its ← button, Esc, its hotkey). */
  backToOverview() {
    const fromPill =
      (State.view === "assistant" && this.assistantFromPill) || ((State.view === "recap" || State.view === "news") && this.recapFromPill);
    State.detailId = null;
    if (fromPill && !State.approvals.length) {
      // Opened from the pill: closing it puts the island back the way it was.
      this.collapse();
      return;
    }
    this.setView(State.defaultView());
    State.notify();
  }

  /**
   * Replaces a view that has nothing left to show: an approval card answered
   * elsewhere, a session that ended, "waiting for a session" once one started
   * (or the session list once the last one ended).
   */
  settleView() {
    if (State.mode !== "expanded" || this.fsm.state !== "home") return;
    const view = State.view;
    if (view === "approval") {
      if (!State.currentApproval && !this.leaves) this.afterApprovalChange();
      return;
    }
    if (view === "ask") {
      // Whoever asked has gone, or took it back.
      if (!State.asked && !this.leaves && !this.saysGoodbye("gone", "said", true, () => this.afterAsked())) this.afterAsked();
      return;
    }
    // A waiting card comes first; showing it is afterApprovalChange's job.
    if (State.approvals.length) return;
    if (view === "made") {
      if (State.madeOpen) return;
      // Another turn has begun, or the session is over.
      State.made = null;
      return this.setView(State.defaultView());
    }
    if (view === "picture") {
      if (State.picture && State.session(State.picture.session)) return;
      // Whose message it was for has gone.
      State.picture = null;
      return this.setView(State.defaultView());
    }
    const gone = view === "session" && !(State.detailId && State.session(State.detailId));
    if (view === "session" && !gone) return;
    if (view === "first" && State.firstWord) return;
    if (view !== "session" && view !== "overview" && view !== "empty" && view !== "first") return;
    // Text being typed on the empty view's cards (the agenda) is not taken away.
    if (view !== "session" && this.typing) return;
    const next: IslandView = State.sessions.length ? "overview" : "empty";
    if (gone) State.detailId = null;
    if (next !== view) this.setView(next);
  }

  /** Puts back what a command of the session deleted; its row says what came of it. */
  private takeBack(sessionId: string, id: string) {
    const s = State.session(sessionId);
    const d = s?.deletes.find((x) => x.id === id);
    if (!s || !d || d.state === "asked") return;
    d.state = "asked";
    State.notify();
    void Bridge.undoRestore(id)
      .then(
        ({ files, left }) => {
          d.back += files;
          d.left = left;
          d.state = left ? "part" : "back";
          if (files) State.step(s, t("step.takenBack", { name: d.name, n: files }), undefined, undefined, "back");
        },
        (err: unknown) => (d.state = String(err).includes("undo_gone") ? "gone" : "failed"),
      )
      .then(() => State.notify());
  }

  /**
   * Hands what was written on a session's page to its agent. Where nothing of it
   * takes that, it goes on the clipboard and the session's window comes up, a paste
   * away, while its page says what would open the way. `after`: for when its turn is
   * over. False: it went nowhere, and stays in the box.
   */
  private async tell(id: string, text: string, files: string[] = [], after = false): Promise<boolean> {
    const s = State.session(id);
    if (!s) return false;
    const names = s.files.filter((file) => files.includes(file.id)).map(({ name }) => name);
    try {
      const { way, id: note, text: whole } = await IslandBridge.sessionTell(id, text, files, after);
      if (way === "copies") return await this.toPaste(s, whole ?? text, () => note !== null && void IslandBridge.sessionUntell(id, note));
      // They have seen what they answer.
      s.fresh = false;
      if (way === "filled") {
        this.says(t("tell.filled"), "info");
        this.goesTo(s);
        return true;
      }
      // Typed, it comes back as a prompt of the session's (its own event).
      if (way === "queued" && note !== null) s.told.push({ id: note, text, files: names, after });
      Sound.play("blip");
      this.react("approve");
      State.notify();
      return true;
    } catch (err) {
      if (String(err).includes("too_many")) {
        this.says(t("tell.tooMany"), "warn");
        return false;
      }
      // One of the files isn't there any more: what does lie there the box shows now.
      if (files.length) {
        this.says(t("tell.failed"), "error");
        void IslandBridge.sessionFiles(id).then((lie) => lie && lies(id, lie));
        return false;
      }
    }
    return this.toPaste(s, text, () => {});
  }

  /** What nobody takes for the agent goes on the clipboard, and its window comes up. `undo`: that didn't work. */
  private async toPaste(s: Session, text: string, undo: () => void): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      undo();
      this.says(t("tell.failed"), "error");
      return false;
    }
    s.fresh = false;
    this.says(t("tell.copied"), "info");
    await this.looksForTheWay(s.id);
    this.goesTo(s);
    return true;
  }

  // ── A picture for a message (ui/picture.ts) ─────────────────────────────────

  /** When the user last had the pen, or the mark, in their hand. */
  private drawnAt = -Infinity;

  /** Opens one large; the keys are its own while it is open. */
  private large(picture: NonNullable<typeof State.picture>) {
    State.picture = picture;
    State.detailId = picture.session;
    // A request that waits comes first, and gets no keys for this; the picture is there when it has been answered.
    if (State.approvals.length) this.setView("approval");
    else {
      this.setView("picture");
      this.takesKeys();
    }
    State.notify();
  }

  /** Looks at the screen for the message to a session: what is seen there opens large, and goes into the box from there. */
  private lookFor(id: string, display?: number) {
    if (!State.session(id)) return;
    this.large({ session: id, id: null, img: null, marks: new Marks(), trouble: null, display: display ?? 0, displays: 1, pen: false });
    // Somebody else looks just now: the mascot, for its bubble.
    void IslandBridge.sessionLook(display).then((looks) => looks === false && this.leavePicture());
  }

  /** What was seen has come, or why nothing was. */
  async looked(news: Look) {
    const asked = State.picture;
    // The user has thought better of it meanwhile.
    if (!asked || asked.id !== null || asked.img) return;
    const { display, displays, trouble } = news;
    const img = trouble ? null : await Bridge.lookPicture(news.id).then(screenOf).catch(() => null);
    if (State.picture !== asked) return;
    State.picture = { ...asked, img, display, displays, trouble: trouble ?? (img ? null : "failed") };
    State.notify();
  }

  /** One that lies in the box. */
  private openPicture(session: string, id: string) {
    void opened(session, id).then(
      (picture) => State.detailId === session && this.large({ session, id, ...picture, trouble: null, display: 0, displays: 1, pen: true }),
      () => this.says(t("as.failed"), "error"),
    );
  }

  /** It goes into the box as it is seen now. */
  private async keepPicture() {
    const picture = State.picture;
    if (!picture?.img) return;
    const kept = await keep(picture).catch(() => false);
    if (State.picture !== picture) return;
    if (!kept) return this.says(t("as.failed"), "error");
    this.leavePicture();
  }

  private leavePicture() {
    const session = State.picture?.session;
    State.picture = null;
    if (session && State.view === "picture") this.backToBox(session);
  }

  /** One that an agent has made, large. Never beside a request: that has the island for itself. */
  private openMade(session: string, id: string) {
    if (State.approvals.length || !State.session(session)) return;
    State.made = { session, id, slide: 50 };
    this.setView("made");
    State.notify();
  }

  private leaveMade() {
    State.made = null;
    this.setView(State.defaultView());
    State.notify();
  }

  /** The picture on the mascot's line is for this session: it goes with the line that stood beside it, or its page opens with the picture in its box. */
  async given({ session, id, line }: { session: string; id: string; line: string }) {
    const s = State.session(session);
    if (!s) return;
    if (!line) return this.backToBox(session);
    if (await this.tell(session, line, [id])) return this.says(t("fl.sentTo", { name: s.name }), "ok");
    s.draft = [line, s.draft].filter(Boolean).join("\n");
    this.backToBox(session);
  }

  /** The user goes on writing in the box on a session's page. */
  private backToBox(id: string) {
    this.showSession(id);
    const field = this.views.get("session")?.el.querySelector<HTMLElement>(".tell-box");
    if (!field || State.view !== "session") return;
    this.keysHere = false;
    this.typing = this.fsm.pinned = true;
    this.typingField = field;
    this.syncKeyboard();
    window.setTimeout(() => State.view === "session" && field.focus(), 60);
  }

  /** Brings a session's window up. The island stays open above it while its page has something to say. */
  private goesTo(s: Session) {
    if (s.parents.length) void Bridge.focusSession(s.id, s.parents).then((ok) => ok && !s.shut && this.collapse());
  }

  /** Whether a message would go straight into a Claude Code that waits, and if not what its page says to that. */
  private async looksForTheWay(id: string) {
    const way = await IslandBridge.sessionShut(id);
    const s = State.session(id);
    if (!s || way === undefined || s.shut === way) return;
    s.shut = way;
    State.notify();
  }

  /** What was written to a session came to nothing after all: it stands in the box again. */
  lost(id: string, text: string) {
    const s = State.session(id);
    if (!s) return;
    s.draft = [text, s.draft].filter(Boolean).join("\n");
    this.says(t("tell.failed"), "error");
    State.notify();
  }

  private untell(id: string, note: number) {
    void IslandBridge.sessionUntell(id, note).then((taken) => {
      const s = State.session(id);
      const at = s?.told.findIndex((x) => x.id === note) ?? -1;
      if (!s || at < 0) return;
      const [{ text }] = s.told.splice(at, 1);
      // It has read it: its event says so any moment. Else it is the user's again.
      if (taken) s.draft = [text, s.draft].filter(Boolean).join("\n");
      State.notify();
    });
  }

  /**
   * Has a session's conversation compacted: by its Claude Code itself, or typed into its terminal. Where neither can
   * be, the command goes on the clipboard and its window comes up, a paste away.
   */
  private async compacts(id: string) {
    const s = State.session(id);
    if (!s) return;
    const came = s.compacts === "copies" ? "no" : await IslandBridge.sessionCompact(id);
    // What it does then its own events tell.
    if (came === "began") return Sound.play("blip");
    if (came === "stands") {
      this.says(t("tell.filled"), "info");
      return this.goesTo(s);
    }
    try {
      await navigator.clipboard.writeText("/compact");
    } catch {
      return this.says(t("as.failed"), "error");
    }
    this.says(t("compact.copied"), "info");
    this.goesTo(s);
  }

  /** The page of something a session left running, in the browser. */
  private async openPort(id: string, left: Left, port: number) {
    if (await IslandBridge.sessionLeftOpen(id, left.id, port)) return;
    this.says(t("left.closed", { place: `localhost:${port}` }), "warn");
    const s = State.session(id);
    if (s) void look([s]);
  }

  /** Ends something a session left running. Nobody else says that it is gone: its agent hears nothing of it. */
  private async stopLeft(id: string, left: Left) {
    const came = (await IslandBridge.sessionLeftStop(id, left)) ?? "no";
    const s = State.session(id);
    if (!s) return;
    if (came === "gone") {
      s.left = s.left?.filter((one) => !sameLeft(one, left)) ?? null;
      s.tasks = s.tasks?.filter((task) => task.id !== left.task) ?? null;
      State.step(s, t("left.gone", { name: left.command }));
    } else this.says(t("left.stays", { name: left.command }), "warn");
    State.notify();
    void look([s]);
  }

  /** These are being stopped, from here or from the phone. Their names. */
  private halts(stopping: readonly Stopping[]): string[] {
    const names: string[] = [];
    for (const { session, unread } of stopping) {
      const s = State.session(session);
      if (!s) continue;
      names.push(s.name);
      // One that is over already said so.
      s.stopping = canStopNow(s);
      s.told = [];
      // What it won't get to any more is the user's again.
      s.draft = [...unread, s.draft].filter(Boolean).join("\n");
    }
    State.notify();
    return names;
  }

  /** Stops a session's agent, or with null every one that works. */
  stop(id: string | null) {
    void IslandBridge.sessionStop(id).then((stopping) => {
      const names = this.halts(stopping ?? []);
      if (stopping?.length) Sound.play("deny");
      else this.says(t(id ? "stop.cannot" : "stop.none"), "warn");
      // From the tray or a shortcut nothing else would say so.
      if (!id && names.length) this.says(t("fl.stopping", { names: names.join(", ") }), "info");
    });
  }

  /** How loud the user is in a talk. The mascot's own voice is the engine's to know. */
  private talkHears = 0;

  /** So loud are the two in a talk: told to the island only while there is no mascot on the desktop to talk with. */
  talkLoud([user, own]: [number, number]) {
    if (!State.talk) return;
    this.talkHears = user;
    this.owl.voice = own;
    // Only the mascot has changed.
    this.ensureRunning();
  }

  /** The microphone is open, for a talk or for what is dictated: what Nobi would say waits, and its sounds to concentrate by are still. */
  private hush = (on: boolean) => {
    Speech.hold(on);
    Murmur.hush(on);
  };

  /** Somebody talks with the mascot (src/talk/live.ts): seen here for as long as it lasts. Its voice isn't talked into. */
  talks({ id, state, works }: LiveNews) {
    const { talk } = State;
    // The end of the one before may arrive after the beginning of the next.
    if (state === "over" ? talk?.id !== id : talk?.id === id && talk.state === state && talk.works === works) return;
    State.talk = state === "over" ? null : { id, state, works };
    this.talkHears = 0;
    this.owl.voice = State.talk ? (this.owl.voice ?? 0) : null;
    microphone("talk", !!State.talk, this.hush);
    if (State.talk && State.mode === "hidden") this.reveal();
    // A paused Nobi had stepped aside, and only came for this.
    else if (!State.talk && State.paused && !State.approvals.length) this.fsm.forceHidden();
    this.dirty = true;
    this.ensureRunning();
    State.notify();
  }

  /** The pointer is on the island. */
  get isUnderPointer(): boolean {
    return this.wasInIsland;
  }

  /** A text that gives agents orders is fine, as the user says: for every session that read it. */
  private fine(id: string) {
    for (const s of State.sessions) {
      if (!s.traps.some((trap) => trap.id === id)) continue;
      s.traps = s.traps.filter((trap) => trap.id !== id);
      State.step(s, t("step.fine"));
    }
    void IslandBridge.textFine(id);
    State.notify();
  }

  private focusSession(id: string) {
    const s = State.session(id);
    if (!s) return;
    const fallback = () => {
      if (s.cwd && !s.far) void Bridge.openFolder(s.cwd);
    };
    if (!s.parents.length) {
      fallback();
      return;
    }
    void Bridge.focusSession(s.id, s.parents).then((ok) => {
      if (ok) s.fresh = false;
      if (ok) this.collapse();
      else {
        this.says(t("fl.noWindow"), "warn");
        fallback();
      }
    });
  }

  /** Asked for by key, it is used by key: nothing else gives them the island's rows and buttons. */
  takesKeys() {
    this.keysHere = this.fsm.pinned = true;
    this.syncKeyboard();
  }

  /** Whether this request's card has been up for long enough to have been seen; undefined while it isn't up. */
  private cardSeen(a: Approval): boolean | undefined {
    if (State.mode !== "expanded" || State.view !== "approval") return undefined;
    return !!this.views.get("approval")?.seen?.(a.requestId);
  }

  /** Global shortcuts, registered in Rust. */
  onHotkey(action: string) {
    this.calledAt = performance.now();
    const a = State.currentApproval;
    switch (action) {
      case "toggle":
        if (State.mode !== "expanded") {
          this.setView(State.defaultView());
          this.takesKeys();
        } else if (State.approvals.length) this.foldApproval();
        else if (State.view === "ask") {
          // It came up by itself: the shortcut gives it the keys first, and sets it aside next.
          if (this.keysHere) this.askLater();
          else {
            this.keysHere = this.fsm.pinned = true;
            this.syncKeyboard();
          }
        } else this.collapse();
        break;
      case "deny":
        // As with the card's own button: pressed as one card makes way for the next, it was meant for the one that went.
        if (a && this.cardSeen(a) !== false) this.decide(a.requestId, "deny", { via: "hotkey" });
        break;
      case "stop":
        this.stop(null);
        break;
      case "assistant":
        if (State.mode === "expanded" && State.view === "assistant") this.backToOverview();
        else this.openAssistant();
        break;
      case "launch":
        if (State.mode === "expanded" && State.view === "assistant" && this.assistant?.starts()) this.backToOverview();
        else this.newSession();
        break;
      case "allow":
        if (!a) break;
        // A refusal opens the card even while quiet, so it says why: on the
        // pill, "waiting" comes before any message and quiet mutes the sound.
        if (a.kind !== "permission") {
          // A question or a plan needs its answer, not a keystroke.
          this.showApprovals(true);
          this.says(t("fl.answerOnCard"), "warn");
        } else if (!isPlainLow(a)) {
          // Keystrokes can be synthesised, so the hotkey only covers low risk, as
          // the engine scored it too (a rule re-scoring a request down does not
          // count). Rust would refuse it anyway; say so rather than fail silently.
          this.showApprovals(true);
          this.says(t("fl.hotkeyLowOnly"), "error");
          Sound.play("error");
        } else if (!this.cardSeen(a)) {
          // The shortcut allows the card in front of the user, never one they
          // haven't seen (folded, quiet, another view, just come up): show it first, and
          // the next press allows it. Rust refuses it as well (pipe.rs `hotkey_since`).
          this.showApprovals(true);
          this.says(t("fl.hotkeyShowFirst"), "info");
        } else {
          this.decide(a.requestId, "allow", { via: "hotkey" });
        }
        break;
    }
  }

  /**
   * The queue changed: show the next card, or let the island relax.
   * `answeredHere`: the last card was answered on the island, with a click.
   */
  afterApprovalChange(answeredHere = false) {
    if (State.approvals.length) {
      if (State.view !== "approval") this.showApprovals();
      return;
    }
    // The assistant comes back only after a card answered on the island. One
    // that expired, was answered in the terminal, handed to it or dropped by a
    // new prompt finds the user elsewhere, or a hotkey answered it from another
    // app: taking the keyboard then would send their keys into the assistant.
    // The wish never outlives the queue (a card left on the
    // pill while quiet).
    const resume = this.resumeAssistant && answeredHere;
    this.resumeAssistant = false;
    // A text box on the answered card (a plan note) is gone with it.
    if (this.typing && !document.activeElement?.closest?.("[data-typing]")) this.endTyping();
    // The assistant or a text field may still hold the keyboard: that pin stays.
    this.fsm.pinned = this.keyboardOn;
    if (State.mode === "expanded" && State.view === "approval") {
      // Back to what the card interrupted: the assistant, or the default view.
      const next = resume ? "assistant" : State.defaultView();
      if (resume || next === "ask") this.fsm.pinned = true;
      this.setView(next);
      if (resume) this.focusAssistant();
      // Nothing left to decide: fold back unless the mouse is on the island.
      if (!this.wasInIsland && next !== "ask") this.fsm.mouseLeft();
    } else this.asks();
  }

  /**
   * The weekly recap as a PNG the user saves where they choose. In the app Rust
   * asks where and writes it; in the browser demo the page downloads it.
   */
  private async saveRecap(model: CardModel, week: string) {
    const name = cardFileName(week);
    const canvas = name ? await paintRecap(model, State.settings.mascotTheme, ...dressedNow(State.settings)) : null;
    const png = canvas ? pngBase64(canvas) : null;
    if (!name || !png) {
      this.says(t("recap.saveFailed"), "error");
      return;
    }
    if (!IS_TAURI) {
      const link = h("a", { href: `data:image/png;base64,${png}`, download: name });
      link.click();
      this.says(t("recap.saved"), "ok");
      return;
    }
    try {
      const path = await IslandBridge.saveRecapImage(week, png);
      if (path) this.says(t("recap.saved"), "ok");
    } catch {
      this.says(t("recap.saveFailed"), "error");
    }
  }

  /** A short message in the compact island (it is done, it waits for you…); `who`: the session it is about. */
  flash(text: string, tone: FlashTone, ms = FLASH_MS, word = false, who?: string) {
    const now = Date.now();
    const shown = State.flash;
    // Good news does not push a warning off before it could be read.
    const warns = shown?.tone === "warn" || shown?.tone === "error";
    if (shown && warns && (tone === "ok" || tone === "info" || tone === "said") && shown.until - now > 3000) return;
    State.flash = { text, tone, until: now + ms, word, who };
    this.sentAway = false;
    // Over somebody's tabs an agent's news are told by the line alone.
    if (State.mode === "hidden" && (State.paused || isOut(this.folded))) this.reveal();
    if (this.flashTimer != null) window.clearTimeout(this.flashTimer);
    this.flashTimer = window.setTimeout(() => {
      this.flashTimer = null;
      State.notify();
    }, ms + 100);
    State.notify();
  }

  /** A word to the user, about something they have done or have to know: it is read wherever the island is. */
  says(text: string, tone: FlashTone, ms = FLASH_MS) {
    this.flash(text, tone, ms, true);
  }

  /** A file is held over the island: the pill, or the row under the open one, says that it can stay here. */
  reach(near: boolean) {
    // What is on its way out was here all the while. On the launcher, and on a session's page, it goes along with the message.
    const goesAlong = State.mode === "expanded" && (State.view === "assistant" ? !!this.assistant?.starts() : isBoxOpen());
    this.islandEl.toggleAttribute("data-takes", near && goesAlong);
    Shelf.near = near && !Shelf.carried.length && !goesAlong;
    const here = t("fl.drop");
    if (Shelf.near && !this.showsCards) this.says(here, "info", 60_000);
    else if (State.flash?.text === here) State.flash = null;
    State.notify();
  }

  /** Something was dropped on it, and lies on the shelf. */
  private shelved({ tiles, came, left }: ShelfNews) {
    const [first] = tiles;
    const name = first ? plainly(first.folder ? first.name : nameAndKind(first.name)[0]) : "";
    if (left) this.says(t("shelf.full"), "warn");
    else if (!this.showsCards) this.says(came > 1 ? t("shelf.many", { n: came }) : t("shelf.one", { name }), "ok");
    this.react("happy");
  }

  /**
   * Names an edit on the folded island for a moment. It only shows: a hidden
   * island stays hidden, and a waiting request or a message keeps the pill.
   */
  tick(session: string, file: string, c: { added: number; removed: number; created: boolean }) {
    State.tick = { file, session, added: c.added, removed: c.removed, created: c.created, until: Date.now() + TICK_MS };
    if (this.tickTimer != null) window.clearTimeout(this.tickTimer);
    this.tickTimer = window.setTimeout(() => {
      this.tickTimer = null;
      State.tick = null;
      State.notify();
    }, TICK_MS + 100);
    State.notify();
  }

  togglePause() {
    this.endPractice("away");
    State.paused = !State.paused;
    void Bridge.islandPaused(State.paused);
    if (State.paused) {
      // Paused means nobody is watching: every waiting request goes back to the
      // terminal now rather than timing out on a card nobody reads.
      for (const a of State.approvals) {
        void Bridge.approvalDecline(a.requestId, "paused");
        const s = State.session(a.sessionId);
        if (s) {
          // Said on the session's timeline, so a request does not just vanish —
          // naming what asks instead (the terminal, Cursor, the Claude app).
          State.step(s, ...outcomeStep(placed("step.paused", handBackTo(s, a)), a));
        }
      }
      const handed = State.approvals;
      State.approvals = [];
      // The terminal has the question now; the row must not keep saying
      // "waiting for approval" for as long as the pause lasts.
      for (const a of handed) {
        const s = State.session(a.sessionId);
        if (s) leaveToAgent(s, a);
      }
      if (State.cardWarning) State.cardWarning = null;
      // What scripts ask ends as well (said.rs), and what fills up.
      State.said = State.said.filter((s) => s.kind === "notify");
      this.fsm.pinned = this.keyboardOn;
      this.resumeAssistant = false;
      if (State.view === "approval") State.view = State.defaultView();
    }
    Sound.play("blip");
    State.notify();
  }

  // ── Decisions ───────────────────────────────────────────────────────────────

  private decide(requestId: string, decision: "allow" | "allow_confirmed" | "deny", opts: DecisionOptions = {}) {
    const a = State.approvals.find((x) => x.requestId === requestId);
    if (!a) return;
    void Bridge.log(`decide ${decision} req=${requestId} risk=${a.risk.level} via=${opts.via ?? "user"}`);
    if (decision !== "deny") expectResult(a);
    Bridge.approvalDecision(requestId, decision, opts)
      .then(() => {
        const denied = decision === "deny";
        Sound.play(denied ? "deny" : "allow", undefined, !denied && a.risk.level === "critical" ? LOWER : 1);
        this.answers(denied ? "deny" : "approve");
        // "Denied and stopped" only where the agent can be stopped: Codex and
        // Cursor take a plain deny, and the card does not offer it there.
        const note = denied
          ? opts.stop && canStop(a)
            ? t("out.denyStopped")
            : opts.message && !opts.stop
              ? t("out.deniedWhy", { why: opts.message })
              : t("out.denied")
          : opts.remember
            ? t("out.allowedRemember")
            : t("out.allowed");
        const how = denied ? "back" : decision === "allow" ? "allow" : "seal";
        this.finishApproval(requestId, note, { counted: denied ? "denied" : "approved" }, opts.via !== "hotkey", true, how);
      })
      .catch((err: unknown) => this.decisionFailed(requestId, err));
  }

  /** What the mascot makes of an answer: not beside the next card, as if it were about that one. */
  private answers(emote: OwlEmote) {
    if (State.approvals.length < 2) this.react(emote);
  }

  /** Its card goes, and the timeline says where the answer came from. `answer`: what an agent's question got there. */
  answeredOnPhone(requestId: string, denied: boolean, answer = "") {
    const a = State.approvals.find((x) => x.requestId === requestId);
    if (!a) return;
    if (!denied) expectResult(a);
    const back = a.kind === "plan" && denied;
    this.answers(back ? "hoot" : denied ? "deny" : "approve");
    const note =
      a.kind === "question" && !denied
        ? t("out.answeredPhone", { answer: answer.slice(0, 80) })
        : a.kind === "plan"
          ? t(denied ? "out.planRevisePhone" : "out.planApprovedPhone")
          : t(denied ? "out.deniedPhone" : "out.allowedPhone");
    this.finishApproval(requestId, note, { counted: back ? null : denied ? "denied" : "approved" });
  }

  /** A question answered or a plan approved / sent back from its card. */
  private respond(requestId: string, response: InteractiveResponse, anchor: Anchor) {
    const a = State.approvals.find((x) => x.requestId === requestId);
    if (!a) return;
    void Bridge.log(`respond ${response.kind} req=${requestId}`);
    if (response.kind !== "revise") expectResult(a);
    Bridge.approvalRespond(requestId, response, anchor)
      .then(() => {
        const back = response.kind === "revise";
        Sound.play(back ? "blip" : "allow");
        this.answers(back ? "hoot" : "approve");
        const note =
          response.kind === "answers"
            ? t("out.answered", { answer: Object.values(response.answers).join(" · ").slice(0, 80) })
            : back
              ? t("out.planRevise")
              : t("out.planApproved");
        this.finishApproval(requestId, note, { counted: back ? null : "approved" }, true, true, back ? "back" : "allow");
      })
      .catch((err: unknown) => this.decisionFailed(requestId, err));
  }

  /**
   * One click for the waiting low-risk requests the batch row listed (`ids`; the
   * ones low right now when it does not say). Rust allows only those still
   * pending and low by both levels.
   */
  private allowLow(anchor: Anchor, ids?: string[]) {
    const listed = (ids ? State.approvals.filter((a) => ids.includes(a.requestId)) : State.lowApprovals).filter(isPlainLow);
    if (!listed.length) return;
    const listedIds = listed.map((a) => a.requestId);
    void Bridge.log(`allow-low n=${listed.length}`);
    for (const a of listed) expectResult(a);
    Bridge.approvalAllowLow(anchor, listedIds)
      .then(async (count) => {
        // Fewer allowed than listed: one was answered or handed over meanwhile.
        // Keep the card of any request Rust still has waiting.
        let waiting = new Set<string>();
        if (IS_TAURI && typeof count === "number" && count < listedIds.length) {
          const pending = await IslandBridge.approvalPending();
          waiting = new Set((pending ?? []).map((p) => String(p.request_id ?? "")));
        }
        for (const id of waiting) unexpectResult(id);
        const done = listed.filter((a) => !waiting.has(a.requestId));
        if (!done.length) return;
        Sound.play("allow");
        this.react("approve");
        for (const a of done) this.finishApproval(a.requestId, t("out.allowedBatch"), { counted: "approved" }, true, true, "allow");
      })
      .catch((err: unknown) => {
        for (const id of listedIds.slice(1)) unexpectResult(id);
        this.decisionFailed(listedIds[0], err);
      });
  }

  private decisionFailed(requestId: string, err: unknown) {
    unexpectResult(requestId);
    const code = String(err).replace(/^Error:\s*/, "").trim();
    const a = State.approvals.find((x) => x.requestId === requestId);
    // What asks instead: the terminal, Cursor's own prompt or the Claude app.
    const place = handBackTo(a && State.session(a.sessionId), a);
    switch (code) {
      case "not_pending":
        // The relay already gave up; the terminal (or Cursor, or the app) is asking instead.
        this.finishApproval(requestId, placed("out.fellBack", place));
        return;
      case "terminal_only":
        // This platform cannot vouch for a hold: Rust allows nothing
        // that needs one from the island. The card loses its Allow and says
        // where to decide; the request still waits there.
        if (State.holdApprovals) {
          State.holdApprovals = false;
          void Bridge.log("terminal_only: this platform's island cannot allow HIGH or CRITICAL requests");
        }
        this.showApprovals();
        break;
      case "too_soon":
        // The card had only just appeared: the click was meant for what was there
        // before. Nothing to say; the card stays.
        return;
      case "not_shown":
        // Rust saw no card on screen for this approval: show it, and the next
        // press can allow it. Not an error, so no error sound.
        if (State.approvals.length) this.showApprovals(true);
        this.says(t("fl.hotkeyShowFirst"), "info");
        return;
      case "press_again":
        // The system kept that press from the click guard; the next one is seen.
        this.says(t(a && needsHold(a.risk.level) ? "ap.holdAgain" : "ap.clickAgain"), "warn");
        this.showApprovals();
        return;
      case "input_not_physical":
        // A finger or a pen: the system names no mouse behind it, and nothing is wrong with it.
        if (State.pressedWith && State.pressedWith !== "mouse") {
          State.cardWarning = { requestId, text: placed("fl.guardUnavailable", place) };
          this.showApprovals();
          break;
        }
        // Something tried to approve without a real click. Keep the card, say
        // it loudly, on the card itself: this is exactly what the guard exists for.
        this.react("surprised");
        State.cardWarning = { requestId, text: t("fl.notPhysical") };
        this.says(t("fl.notPhysical"), "error");
        this.showApprovals();
        void Bridge.log(`card warning shown for req=${requestId}`);
        break;
      case "guard_unavailable":
        State.cardWarning = { requestId, text: placed("fl.guardUnavailable", place) };
        this.showApprovals();
        break;
      case "hold_incomplete":
      case "hold_required":
        this.says(t("fl.holdRequired"), "error");
        break;
      case "hotkey_low_only":
        if (State.approvals.length) this.showApprovals(true);
        this.says(t("fl.hotkeyLowOnly"), "error");
        break;
      case "no_hotkey":
        // A "hotkey" decision with no real key press behind it.
        this.react("surprised");
        if (State.approvals.length) this.showApprovals(true);
        this.says(t("fl.noHotkey"), "error");
        break;
      case "needs_answer":
      case "unanswered":
        this.says(t("fl.answerOnCard"), "warn");
        break;
      default:
        if (!IS_TAURI) {
          this.finishApproval(requestId, placed("out.fellBack", place));
          return;
        }
        this.says(code, "error");
    }
    Sound.play("error");
  }

  private handToTerminal(requestId: string) {
    // The note names the place the card's button named: Cursor, the Claude app or the terminal.
    const a = State.approvals.find((x) => x.requestId === requestId);
    const session = a && State.session(a.sessionId);
    const place = handBackTo(session);
    void Bridge.approvalDecline(requestId);
    // The answer is now given there: bring that window forward, so the right
    // terminal need not be looked for. Quietly: no window, no fuss.
    if (session?.parents.length) void Bridge.focusSession(session.id, session.parents).catch(() => false);
    Sound.play("blip");
    const note = t(place === "cursor" ? "out.toCursor" : place === "app" ? "out.toApp" : "out.toTerminal");
    this.finishApproval(requestId, note, undefined, false, false, "back");
  }

  /**
   * The card is done: its line goes on the session's timeline. `sent`: an
   * answer went to Rust, with the session counter it adds to; that line and
   * that count are taken back if Rust reports it never arrived.
   * `answeredHere`: a click on the island answered it (see afterApprovalChange).
   * `settled`: nobody answered it here, and nobody asks about it any more.
   * `how`: what its card shows of that, for the moment it stays up.
   */
  private finishApproval(
    requestId: string, note: string, sent?: { counted: Counted }, answeredHere = false, settled = !!sent, how: Farewell = "gone",
  ) {
    const a = State.approvals.find((x) => x.requestId === requestId);
    const next = a?.practice ? (here: boolean) => this.asksNext(here) : (here: boolean) => this.afterApprovalChange(here);
    const lamp = how === "allow" || how === "seal" ? "low" : this.lamp(this.moodNow);
    const stays = !!a && a === State.approvals[0] && State.view === "approval" && this.saysGoodbye(how, lamp, answeredHere, next);
    if (a?.practice && this.endPractice("answered")) {
      if (!stays) this.asksNext(answeredHere);
      return;
    }
    State.removeApproval(requestId);
    // "Needs your approval" is no news any more.
    Speech.hush();
    if (State.cardWarning?.requestId === requestId) State.cardWarning = null;
    const s = a && State.session(a.sessionId);
    if (s) {
      if (sent?.counted) s[sent.counted]++;
      State.step(s, ...outcomeStep(note, a));
      const step = s.steps[s.steps.length - 1];
      if (sent && step) {
        this.answered.set(requestId, { step, sessionId: s.id, counted: sent.counted });
        // Only the latest answers can still turn out undelivered.
        if (this.answered.size > ANSWERED_KEPT) this.answered.delete(this.answered.keys().next().value!);
      }
      // With an answer the agent goes on; without one it asks in its own window now.
      if (!settled) leaveToAgent(s, a);
      else if (!State.approvals.some((x) => x.sessionId === s.id)) State.setState(s, "working");
    }
    if (this.undelivered.delete(requestId)) this.markUndelivered(requestId);
    // The answer has gone out, and everything knows of it. Only what comes up next waits for the picture to go.
    if (!this.leaves) this.afterApprovalChange(answeredHere);
    else if (!stays) this.leaves.here ||= answeredHere;
    State.notify();
  }

  /**
   * The card before the user has been answered, or is gone: it stays for a moment as a picture of that, and its light, in
   * `lamp`, goes with it. `next` comes then, and hears whether a click here has answered it (`here`). False: nobody sees
   * the card, and nothing of this happens.
   */
  private saysGoodbye(how: Farewell, lamp: string, here: boolean, next: (here: boolean) => void): boolean {
    if (this.leaves || State.mode !== "expanded") return false;
    const { view } = State;
    const what = this.lit;
    const stays = this.views.get(view)?.leave?.(how) ?? 0;
    if (!stays) return false;
    const now = performance.now();
    this.leaves = { view, until: now + stays, what, lamp, here, next };
    this.light.leaves(how === "seal", stays, now);
    return true;
  }

  /** The picture of the card that was answered has gone. */
  private cardLeft() {
    const { leaves } = this;
    if (!leaves) return;
    this.leaves = null;
    this.views.get(leaves.view)?.left?.();
    leaves.next(leaves.here);
    this.dirty = true;
  }

  /** The first start's request has been answered, and the question comes in its place. */
  private asksNext(answeredHere: boolean) {
    this.afterApprovalChange(answeredHere);
    // The button that was pressed is gone, and the keys go on at the question's. Answered with the mouse, they go
    // back to where they were: the island would never fold by itself while it has them.
    if (performance.now() - this.keyAt < PAUSE_MS) window.setTimeout(() => this.refocusField(), 80);
    else {
      this.keysHere = false;
      this.syncKeyboard();
    }
  }

  // ── Geometry ────────────────────────────────────────────────────────────────

  private viewHeight(): number {
    return this.views.get(State.view)?.height() ?? 150;
  }

  private animateGeometry(shrinking: boolean) {
    const { w, h: hh } = islandSize(State.mode, State.view, this.viewHeight(), this.pillW, this.pillLines, this.seat.cling);
    const r = State.mode === "expanded" ? EXPANDED_CORNER : COMPACT_CORNER;
    // With the system's "reduce motion" it eases both ways; opening, the width is there first, so that the mascot
    // passes over nothing.
    this.owlFolds = shrinking || prefersReducedMotion();
    if (this.owlFolds) {
      const now = (this.foldsSince = performance.now());
      this.width.curveTowards(w, shrinking ? FOLD_WIDTH_MS : D.state, now);
      this.height.curveTowards(hh, FOLD_HEIGHT_MS, now);
      this.radius.curveTowards(r, FOLD_CORNER_MS, now);
    } else {
      this.width.springTo(w, ...WIDTH);
      this.height.springTo(hh, ...HEIGHT);
      this.radius.springTo(r, ...HEIGHT);
    }
    this.ensureRunning();
  }

  /** Jumps straight to the target geometry (demo screenshots, no animation). */
  snap() {
    this.syncDom();
    this.pillW = this.small ? PILL_SMALL : this.compact.width();
    this.pillLines = this.small ? 1 : this.compact.lines();
    const { w, h: hh } = islandSize(State.mode, State.view, this.viewHeight(), this.pillW, this.pillLines, this.seat.cling);
    this.width.jump(w);
    this.height.jump(hh);
    this.radius.jump(State.mode === "expanded" ? EXPANDED_CORNER : COMPACT_CORNER);
    const place = owlPlacement(State.mode, State.view, hh);
    this.owlX.jump(place.cx);
    this.owlY.jump(place.cy);
    this.owlSize.jump(place.size);
    this.light.jump();
    this.applyGeometry();
    this.ensureRunning();
  }

  /** The mascot's way: opening and in the open island by its spring, folding from the moment the island does. */
  private moveOwl({ cx, cy, size }: { cx: number; cy: number; size: number }, now: number) {
    if (now < this.owlWaits) return;
    const since = now - this.foldsSince < 50 ? this.foldsSince : now;
    for (const [is, to] of [[this.owlX, cx], [this.owlY, cy], [this.owlSize, size]] as const) {
      if (is.target === to) continue;
      if (this.owlFolds) is.curveTowards(to, FOLD_MASCOT_MS, since);
      else is.springTo(to, ...MASCOT);
    }
  }

  /** Re-aims the geometry when a view's content height changes. */
  private retargetHeight() {
    if (State.mode !== "expanded") return;
    const { h: hh } = islandSize(State.mode, State.view, this.viewHeight());
    if (prefersReducedMotion()) {
      // An ease to the new height, started again only when that height moves.
      if (Math.abs(this.height.target - hh) > 0.5) this.height.curveTowards(hh, FOLD_HEIGHT_MS);
      return;
    }
    if (this.height.animating || Math.abs(this.height.value - hh) > 0.5) this.height.springTo(hh, ...HEIGHT);
  }

  /** The pill takes the room its words need: at once when that is more, after a moment when it is less. */
  private fitPill() {
    const [want, lines] = this.small ? [PILL_SMALL, 1] : [this.compact.width(), this.compact.lines()];
    const folded = State.mode === "compact";
    if (folded && lines <= this.pillLines && (want < this.pillW || lines < this.pillLines)) {
      this.pillTimer ??= window.setTimeout(() => {
        this.pillTimer = null;
        this.takeRoom(this.compact.width(), this.compact.lines());
      }, SHRINK_AFTER_MS);
      return;
    }
    if (this.pillTimer != null) window.clearTimeout(this.pillTimer);
    this.pillTimer = null;
    if (want !== this.pillW || lines !== this.pillLines) this.takeRoom(want, lines);
  }

  private takeRoom(w: number, lines: number) {
    this.pillW = w;
    this.pillLines = lines;
    if (State.mode !== "compact") return;
    const { h: hh } = islandSize("compact", State.view, 0, w, lines);
    if (prefersReducedMotion()) {
      this.width.curveTowards(w, 200);
      this.height.curveTowards(hh, 200);
    } else {
      this.width.springTo(w, 0.42, 0.86);
      this.height.springTo(hh, 0.42, 0.86);
    }
    this.ensureRunning();
  }

  /**
   * The island has another place, or the hand that has it is on its way to one. `near`: how near the side is
   * that it hangs from, or reaches for (1: there).
   */
  sits(seat: Seat, near = seat.cling ? 1 : 0) {
    this.seat = seat;
    this.near = near;
    this.islandEl.dataset.cling = seat.cling ?? "";
    this.placeStrip();
    this.applyGeometry();
  }

  /** The hidden island's window is the strip and nothing else. While it is still large, and in a browser, it lies where the pill was. */
  private placeStrip() {
    const { cling } = this.seat;
    const [w, hh] = cling === "left" || cling === "right" ? [6, 72] : cling ? [240, 6] : [24, 24];
    const st = this.wakeStrip.style;
    this.wakeStrip.dataset.cling = cling ?? "";
    if (IS_TAURI && window.innerWidth <= w + 1) {
      st.inset = "0";
      st.width = st.height = "";
      return;
    }
    const pill = sitsAt(this.seat, w, COMPACT_H);
    const top = cling === "top" ? pill.y : cling === "bottom" ? pill.y + COMPACT_H - hh : pill.y + (COMPACT_H - hh) / 2;
    st.inset = `${top}px auto auto ${pill.x}px`;
    st.width = `${w}px`;
    st.height = `${hh}px`;
  }

  private applyGeometry() {
    const w = onTheWay(this.width.value, this.width.animating, 2);
    const hh = onTheWay(this.height.value, this.height.animating);
    const r = onTheWay(this.radius.value, this.radius.animating);
    // Put down by a hand it is anywhere, also between two pixels, and there its flares would stand a pixel off.
    const sits = sitsAt(this.seat, w, hh);
    const [x, y] = [onTheWay(sits.x, true), onTheWay(sits.y, true)];
    const { cling } = this.seat;
    const shape = `${x}|${y}|${w}|${hh}|${r}|${cling}|${this.near}`;
    if (shape !== this.shape) {
      this.shape = shape;
      const st = this.islandEl.style;
      st.left = `${x}px`;
      st.top = `${y}px`;
      st.width = `${w}px`;
      st.height = `${hh}px`;
      this.islandEl.toggleAttribute("data-tall", isTall(this.seat, Math.max(hh, this.height.target)));
      // It flares where it meets the screen's edge, as if it grew out of it, and reaches for one that is near.
      const aside = cling === "left" || cling === "right";
      const { gap, inset, flare, fillet, joined } = reaches(cling ? this.near : 0, aside ? hh : w, r, aside ? w : hh);
      st.borderRadius = corners(cling, joined, r).map((c) => `${c}px`).join(" ");
      const [out, away] = [`${-gap}px`, `${inset}px`];
      this.neck.style.inset =
        cling === "bottom" ? `auto ${away} ${out}` : cling === "left" ? `${away} auto ${away} ${out}`
        : cling === "right" ? `${away} ${out} ${away} auto` : `${out} ${away} auto`;
      this.neck.style.setProperty("--gap", gap ? `${gap + 0.5}px` : "0px");
      this.neck.style.setProperty("--fillet", `${fillet.toFixed(1)}px`);
      const size = `${flare.toFixed(1)}px`;
      if (size !== this.flare) {
        this.flare = size;
        for (const arc of this.flares) arc.style.setProperty("--flare", size);
      }
      // The pill's own line stays where it was while the island grows around it.
      const line = COMPACT_H + (this.pillLines - 1) * PILL_LINE;
      const row = `${rowIn(this.seat, hh, line)}px`;
      if (this.compact.el.style.top !== row) this.compact.el.style.top = row;
      this.greetingCanvas.style.left = `${(w - EXPANDED_W) / 2}px`;
      if (State.mode === "compact") this.edge.fits(w, hh, r, cling);
      // What the open island holds lies where it will be then, and the island grows over it.
      this.off = onTheWay(sitsAt(this.seat, EXPANDED_W, hh).x - x, true);
      this.contentEl.style.transform = this.off ? `translateX(${this.off}px)` : "";
    }

    const placed = (width: number, height: number) => ({ ...sitsAt(this.seat, width, height), w: width, h: height });
    const moves = (this.width.animating || this.height.animating) && !this.cut;
    // In a hand it is Rust who says where it is, and hears of it only when it becomes larger or smaller.
    if (this.hand.holds) {
      const far = Math.abs(this.pushedRect.w - this.width.target) + Math.abs(this.pushedRect.h - this.height.target);
      if (far < 1) return;
    }
    const rect = toTell(this.pushedRect, placed(w, hh), moves ? placed(Math.max(w, this.width.target), Math.max(hh, this.height.target)) : null);
    if (!rect) return;
    this.pushedRect = rect;
    void Bridge.setIslandRect(rect.x, rect.y, rect.w, rect.h).then((cut) => (this.cut = cut === true));
  }

  private islandRect() {
    const [w, hh] = [this.width.value, this.height.value];
    return { ...sitsAt(this.seat, w, hh), w, h: hh };
  }

  /** Hidden → shrink the window to the wake strip so the OS stops sending cursor events. */
  private updateWindowCollapsed() {
    if (this.collapseTimer != null) {
      window.clearTimeout(this.collapseTimer);
      this.collapseTimer = null;
    }
    if (State.mode === "hidden") {
      this.collapseTimer = window.setTimeout(() => {
        this.collapseTimer = null;
        if (State.mode !== "hidden") return;
        this.collapsed = true;
        void Bridge.setCollapsed(true);
      }, 420);
    } else if (this.collapsed) {
      this.collapsed = false;
      void Bridge.setCollapsed(false);
    }
  }

  // ── Quiet ───────────────────────────────────────────────────────────────────

  /**
   * Asks Rust whether it is quiet right now. Hook events carry the answer too,
   * but quiet hours begin and end with no event at all.
   */
  async refreshQuiet(): Promise<void> {
    if (!IS_TAURI) return;
    this.quietAt = performance.now();
    let quiet: typeof State.quiet;
    try {
      quiet = await IslandBridge.quietNow();
    } catch {
      return; // Unknown is not "not quiet": keep what the last event said.
    }
    if (quiet === State.quiet) return;
    State.quiet = quiet;
    Sound.quiet = State.isQuiet;
    Speech.setQuiet(State.isQuiet);
    State.notify();
  }

  /** The quiet check runs every minute while the island shows, never while hidden. */
  private syncQuietPoll() {
    const want = IS_TAURI && State.mode !== "hidden";
    if (want && this.quietTimer == null) {
      if (performance.now() - this.quietAt > 5_000) void this.refreshQuiet();
      this.quietTimer = window.setInterval(() => void this.refreshQuiet(), QUIET_POLL_MS);
    } else if (!want && this.quietTimer != null) {
      window.clearInterval(this.quietTimer);
      this.quietTimer = null;
    }
  }

  // ── Input ───────────────────────────────────────────────────────────────────

  private wireInput() {
    // Text fields on the cards (data-typing) need the keyboard, which the island
    // never takes on its own: ask for it on the press, give it back on blur.
    this.islandEl.addEventListener("pointerdown", (e) => {
      const field = (e.target as Element | null)?.closest?.<HTMLElement>("[data-typing]");
      if (!field || this.typing || State.view === "assistant") return;
      this.typing = true;
      this.typingField = field;
      this.fsm.pinned = true;
      this.syncKeyboard();
      window.setTimeout(() => field.focus(), 60);
    });
    // A field the island does not show takes no key: the island folded
    // or hidden, or the field's view not the one on screen. Enter in a draft
    // nobody sees would send it; a key meant for the terminal would land in it.
    const offScreen = (e: Event) => {
      const field = (e.target as Element | null)?.closest?.<HTMLElement>("input, textarea, select, [contenteditable]");
      if (!field) return;
      const shown = State.mode === "expanded" && State.view !== "greeting" && this.views.get(State.view)?.el.contains(field);
      if (shown) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      field.blur();
    };
    this.root.addEventListener("keydown", offScreen, true);
    this.root.addEventListener("beforeinput", offScreen, true);
    this.islandEl.addEventListener("focusout", (e) => {
      if (!this.typing) return;
      const next = e.relatedTarget as Element | null;
      if (next?.closest?.("[data-typing]")) return;
      window.setTimeout(() => {
        // A click in another application leaves the field focused inside this
        // page, but the page itself has lost the focus: typing is over then too.
        if (document.hasFocus() && document.activeElement?.closest?.("[data-typing]")) return;
        this.endTyping();
      }, 120);
    });
    // The user went to another application.
    window.addEventListener("blur", () => {
      this.keysHere = false;
      this.endTyping();
      this.syncKeyboard();
      // Gone elsewhere while a card waits over the assistant: the assistant
      // comes back after it without taking the keyboard. A blur
      // just after the island gave the keyboard back is that hand-back itself.
      if (State.approvals.length && performance.now() - this.keyboardOffAt > RELEASE_BLUR_MS) {
        this.resumeAssistant = false;
      }
      // The assistant keeps its draft but no longer holds the island open: it
      // folds like any other view once the mouse is away.
      if (State.mode === "expanded" && (State.view === "assistant" || State.view === "picture") && !State.approvals.length) {
        this.fsm.pinned = false;
        if (this.fsm.state === "home" && !this.wasInIsland) this.fsm.mouseLeft();
      }
    });
    window.addEventListener("focus", () => {
      if (State.mode === "expanded" && (State.view === "assistant" || State.view === "picture")) this.fsm.pinned = true;
      // The window has the keyboard now (Rust gave it): the field that
      // asked for it takes it, so the first key typed is not lost.
      this.refocusField();
      if (performance.now() - this.quietAt > 5_000) void this.refreshQuiet();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && State.mode !== "hidden") void this.refreshQuiet();
    });

    // At the edge other programs have their tabs: the mouse goes through what lies there, and Rust says when the
    // pointer has come for the island. In a browser there is nobody to say so. Where a finger is heard there at all
    // (Wayland), it is there and presses in one, and means the island.
    this.wakeStrip.addEventListener("mouseenter", () => {
      Sound.resume();
      if (!IS_TAURI && State.mode === "hidden") this.called();
    });
    this.wakeStrip.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") this.called();
    });

    this.islandEl.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !e.isPrimary || !this.canBeTaken(e.target as Element)) return;
      this.islandEl.setPointerCapture(e.pointerId);
      this.hand.down(e);
    });
    this.islandEl.addEventListener("pointermove", (e) => this.hand.move(e));
    this.islandEl.addEventListener("pointerup", (e) => this.hand.up(e));
    for (const gone of ["pointercancel", "lostpointercapture"] as const) {
      this.islandEl.addEventListener(gone, (e) => this.hand.up(e, true));
    }

    this.islandEl.addEventListener("wheel", () => {
      if (State.mode === "compact" && !this.hand.holds && gives(State.way, State.settings.islandOver)) this.does("away");
    }, { passive: true });

    this.islandEl.addEventListener("mousedown", (e) => {
      Sound.resume();
      // The other button puts it back to where it was picked up.
      if (this.hand.holds) {
        if (e.button === 2) this.hand.back();
        return;
      }
      this.noteActivity();
      // A right click on the open island's mascot brings up its menu; anywhere on the pill, or on
      // the empty part of the heading, the island's own, which has the mascot's in it: the way back
      // for one that was sent off the desktop.
      if (e.button === 2) {
        const open = State.mode === "expanded";
        if (open && this.isOwlHit(e.clientX, e.clientY)) void Bridge.buddyMenu(prefersReducedMotion());
        else if (this.canBeTaken(e.target as Element)) void Bridge.islandMenu(open, prefersReducedMotion());
        return;
      }
      // Only the main button pokes the mascot; what it does to the pill the hand says.
      if (e.button === 0 && State.mode === "expanded" && this.isOwlHit(e.clientX, e.clientY)) {
        this.stroke.leave();
        this.owl.poke();
        this.ensureRunning();
        Sound.play("poke");
      }
    });
    // Typing on the island is being around too.
    this.root.addEventListener(
      "keydown",
      (e) => {
        this.keyAt = performance.now();
        this.noteActivity();
        if (e.key === "Escape" && this.hand.back()) {
          e.preventDefault();
          e.stopImmediatePropagation();
        } else if (e.key === "Escape" && State.cardHeld && !e.isComposing) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.showHeldCard();
        }
      },
      true,
    );
    this.root.addEventListener("compositionstart", () => (this.composing = true));
    this.root.addEventListener("compositionend", () => {
      this.composing = false;
      this.keyAt = performance.now();
    });
    // Escape goes back from every page; from the list, back to the pill.
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || e.defaultPrevented || State.mode !== "expanded" || !this.keysHere) return;
      if (State.cardLarge && (State.view === "overview" || State.view === "empty")) {
        State.cardLarge = false;
        State.notify();
      } else if (["overview", "empty", "recap", "news", "first"].includes(State.view)) this.collapse();
    });
    document.addEventListener("keydown", (e) => {
      if (!this.keysHere || State.mode !== "expanded" || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
      if ((e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (this.views.get(State.view)?.key?.(e.key)) e.preventDefault();
    });
    // Somebody writes in one of the island's own boxes: the mascot writes along.
    this.islandEl.addEventListener("input", (e) => {
      // Not to a slider.
      if (!(e.target as Element).matches('[type="range"]')) this.writeAlong();
    });

    if (!IS_TAURI) {
      window.addEventListener("mousemove", (e) => this.onCursor(e.clientX, e.clientY));
    }
  }

  /** Rust: this is where the island is now, at rest, in a hand or on its way (carry.ts). */
  placed(at: IslandAt) {
    this.hand.at(at);
  }

  /**
   * Where a press opens the folded island, or carries it: all of the pill but for its buttons, and the
   * open island by the empty part of its heading. Never by what is read or answered on it.
   */
  private canBeTaken(on: Element): boolean {
    if (State.view === "greeting" && State.mode === "expanded") return false;
    if (on.closest("button, a, input, .hdr-update")) return false;
    return State.mode === "expanded" ? on.closest("#header") !== null : State.mode === "compact";
  }

  private isHeld(on: boolean) {
    this.islandEl.toggleAttribute("data-held", on);
    if (on) return this.fsm.cancelTimers();
    // Where it is exactly, whatever Rust was told on the way.
    this.pushedRect = { x: -1, y: -1, w: -1, h: -1 };
    this.applyGeometry();
    const then = this.onLanding;
    this.onLanding = null;
    then?.();
    this.syncRest();
  }

  /** The pointer has called the hidden island out of the edge. */
  called() {
    if (State.mode !== "hidden") return;
    this.sentAway = false;
    this.leftAt = performance.now();
    this.fsm.mouseEntered();
    this.woken = true;
  }

  /** Someone is at the island: the mascot stays awake, or wakes up. */
  private noteActivity() {
    State.lastActivity = performance.now();
    if (this.lastMood === "sleeping" && State.mood !== "sleeping") {
      this.dirty = true;
      this.ensureRunning();
    }
  }

  /**
   * The open island says that it is about to fold: a line along its free edge runs out
   * in the last seconds, and is gone when the mouse comes back.
   */
  private showFolding(seconds: number | null) {
    const el = this.islandEl;
    delete el.dataset.folding;
    if (seconds == null || seconds <= FOLDS_IN_S / 2) return;
    const last = Math.min(FOLDS_IN_S, seconds);
    el.style.setProperty("--folds-for", `${last}s`);
    el.style.setProperty("--folds-after", `${seconds - last}s`);
    // The animation begins anew even when the attribute was there a moment ago.
    void el.offsetWidth;
    el.dataset.folding = "";
  }

  /**
   * The mouse has left the island for another program's window. Under Wayland nobody
   * says where it went (the X server's last word is the island's own edge), so the
   * page's own event counts there.
   */
  onLeave() {
    // The system has the mouse while something is dragged out: that says nothing about where it is.
    if (!Shelf.carried.length) this.onCursor(-OUT, -OUT);
  }

  /** Cursor in the page's coordinates (from the Rust poll). */
  onCursor(x: number, y: number) {
    State.mouse = { x, y };
    const rect = this.islandRect();
    const inIsland =
      this.hand.holds ||
      x >= rect.x - HIT_MARGIN && x <= rect.x + rect.w + HIT_MARGIN &&
      y >= rect.y - HIT_MARGIN && y <= rect.y + rect.h + HIT_MARGIN;

    if (inIsland) this.noteActivity();
    if (State.mode === "expanded" && this.isOwlHit(x, y)) {
      if (!this.onMascot) this.owl.blink();
      this.onMascot = true;
      const across = clamp((x - (this.islandRect().x + this.owlX.value)) / (this.owlSize.value / 2), -1, 1);
      if (this.stroke.move(x, this.owlSize.value, performance.now(), this.lastMood)) {
        // A finger that tickles is laughed at; a hand that strokes pleases it.
        this.owl.touch(this.stroke.quick ? "tickle" : "stroke", across);
        if (!this.stroke.quick) {
          this.owl.triggerEmote("love");
          Sound.play("hoot");
        }
        this.ensureRunning();
      } else if (performance.now() - this.stroke.turnedAt < 400 && this.owl.touchedLately) {
        this.owl.touch(this.stroke.quick ? "tickle" : "stroke", across, 0);
        this.ensureRunning();
      }
    } else if (this.onMascot) {
      this.onMascot = false;
      this.stroke.leave();
    }
    if (inIsland && !this.wasInIsland) {
      this.sentAway = false;
      if (this.fsm.state === "selam") this.greeting.hover();
      this.fsm.mouseEntered();
    }
    if (!inIsland && this.wasInIsland) {
      // Something from the shelf is under the mouse: the island makes room for where that is going.
      if (Shelf.carried.length) this.collapse();
      this.fsm.mouseLeft();
    }
    if (inIsland !== this.wasInIsland) {
      this.wasInIsland = inIsland;
      if (!inIsland) this.isLeft();
      this.syncRest();
    }
    // Awake, the mascot follows the cursor. Asleep its eyes are shut, so a cursor
    // moving elsewhere on the screen changes nothing: no frame for it.
    if (inIsland || this.lastMood !== "sleeping") this.ensureRunning();
  }

  /** The list of sessions is open, or what stands in its place while there is none: the row of cards is under both. */
  private get withCards(): boolean {
    return State.view === "overview" || State.view === "empty";
  }
  private get showsCards(): boolean {
    return State.mode === "expanded" && this.withCards;
  }

  private isOwlHit(x: number, y: number): boolean {
    if (this.stepsAside) return false;
    const rect = this.islandRect();
    const cx = rect.x + this.owlX.value;
    const cy = rect.y + this.owlY.value;
    const r = this.owlSize.value / 2;
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  }

  // ── Frame loop ──────────────────────────────────────────────────────────────

  ensureRunning() {
    if (this.running) {
      // Asleep until the next frame is due: something may want one sooner.
      const due = this.due();
      if (due >= this.pause) return;
      this.pause = due;
      // What starts to move now has not moved all the while.
      if (due < 17) this.lastFrame = Math.max(this.lastFrame, performance.now() - 17);
      this.hurry();
      return;
    }
    this.running = true;
    if (this.slowTimer != null) {
      window.clearTimeout(this.slowTimer);
      this.slowTimer = null;
    }
    this.lastFrame = performance.now();
    requestAnimationFrame(this.frame);
  }

  /** How long the next frame may wait: none while something travels, else as long as the mascot can. */
  private due(): number {
    return this.travels || this.dirty || this.greets ? 0 : this.owl.pause(this.owlSize.value);
  }

  /** The launch greeting is on: a canvas of its own shows it. */
  private get greets(): boolean {
    return State.mode === "expanded" && State.view === "greeting";
  }

  private get settling(): boolean {
    return this.width.animating || this.height.animating || this.radius.animating;
  }

  /** Something is on its way: the island, its mascot, the light, or a card that goes. */
  private get travels(): boolean {
    return this.settling || this.owlX.animating || this.owlY.animating || this.owlSize.animating || this.light.moves || !!this.leaves || this.owlStays !== (this.stepsAside ? 0 : 1);
  }

  /** A picture that is open large has the mascot's place, too. */
  private get stepsAside(): boolean {
    return State.mode === "expanded" && (State.view === "picture" || State.view === "made");
  }

  /**
   * One odd value in one frame must not be the island's last: a request still has
   * to come up. The frame is made up for, less and less often while it keeps failing.
   */
  private frame = (nowMs: number) => {
    try {
      this.step(nowMs);
      this.failed = 0;
    } catch (err) {
      this.dirty = true;
      if (this.failed++ === 0) this.stumble("a frame", err);
      window.setTimeout(() => requestAnimationFrame(this.frame), Math.min(4_000, 50 * 2 ** this.failed));
    }
  };

  /** Shows one part of the island; what is wrong with it keeps nothing from the others. */
  private attempt(part: string, show: () => void) {
    try {
      show();
      this.odd.delete(part);
    } catch (err) {
      if (!this.odd.has(part)) this.stumble(part, err);
      this.odd.add(part);
    }
  }

  private stumble(what: string, err: unknown) {
    console.error(`[nobi] ${what} failed`, err);
    void Bridge.log(`island: ${what} failed: ${String(err).slice(0, 300)}`);
  }

  private step(nowMs: number) {
    const since = nowMs - this.lastFrame;
    // A display that draws more often than anybody can tell: this frame shows nothing new.
    if (since < this.pause - 4 && !this.dirty) {
      requestAnimationFrame(this.frame);
      return;
    }
    // A machine that stumbles goes on where it was; a pause that was meant is made up for.
    const dt = Math.min(Math.max(50, this.pause + 30), since) / 1000;
    this.lastFrame = nowMs;

    if (this.leaves && nowMs >= this.leaves.until) this.cardLeft();
    if (this.dirty) {
      this.dirty = false;
      this.syncDom();
      this.retargetHeight();
      // Onto what the view is about, if it says so.
      if (State.mode === "expanded") this.light.pointsAt(this.angleTo(this.views.get(State.view)?.about?.()));
    }

    this.width.step(dt, nowMs);
    this.height.step(dt, nowMs);
    this.radius.step(dt, nowMs);
    this.applyGeometry();
    if (this.settling !== this.onItsWay) this.islandEl.toggleAttribute("data-moves", (this.onItsWay = this.settling));

    // By the height the island goes to: the mascot has one way there, whatever the island does meanwhile.
    const place = owlPlacement(State.mode, State.view, this.height.target);
    this.moveOwl(place, nowMs);
    for (const s of [this.owlX, this.owlY, this.owlSize]) s.step(dt, nowMs);
    this.light.step(dt, nowMs, { x: this.owlX.value, y: this.owlY.value, w: this.width.value, h: this.height.value, off: this.off });

    const greetingOn = this.greets;
    if (greetingOn) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (dpr !== this.greetingDpr) this.sizeGreeting(dpr);
      const g = this.greetingCanvas.getContext("2d");
      if (g) {
        safely(this.greetingCanvas, () => {
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
          this.greeting.draw(g);
        });
      }
    }
    // The mascot comes and goes with the island's height at the top edge: it
    // fades in and out with it, and while the island is thinner than the pill
    // it is cut at the island's lower edge, so it never hangs below a pill that
    // has not grown yet (a closing island is never thinner than the pill).
    const stays = this.stepsAside ? 0 : 1;
    const step = prefersReducedMotion() ? 1 : dt / ASIDE_S;
    // To the very number: what is off by a hair would be on its way for ever.
    this.owlStays = Math.abs(stays - this.owlStays) <= step ? stays : this.owlStays + Math.sign(stays - this.owlStays) * step;
    const shown = greetingOn ? 0 : clamp((this.height.value - 14) / 16, 0, 1) * this.owlStays;
    const opacity = shown >= 1 ? "1" : shown.toFixed(3);
    if (this.owlCanvas.style.opacity !== opacity) this.owlCanvas.style.opacity = opacity;
    if (shown > 0) {
      this.drawOwl(dt);
      this.clipOwlToIsland();
    }
    this.updateStage(place.visible && State.mode === "expanded" && !greetingOn);

    // The pill's own clock, once it is one: folding, its edge is still on its way.
    if (State.mode !== "compact" || !State.approvals.length) this.edge.shows(null);
    // Clocks and countdowns: four times a second is plenty.
    if (nowMs - this.lastTick > 250) {
      this.lastTick = nowMs;
      if (State.mode === "expanded") this.views.get(State.view)?.tick?.(nowMs);
      if (State.mode === "compact") {
        this.compact.sync();
        this.fitPill();
        if (!this.settling) this.edge.shows(edgeOf(State.approvals, Date.now()));
      }
      if (State.mode !== "hidden") syncMinis();
      // A deadline passed with no event (a finish fading, calm turning into sleep).
      const mood = this.moodNow;
      if (mood !== this.lastMood || this.doing(mood) !== this.lastDoing) this.dirty = true;
      this.owl.setMusic(State.newSong || (State.mode === "expanded" && this.withCards && State.music));
      if (State.newSong && this.nodsTo !== State.media.since) {
        this.nodsTo = State.media.since;
        this.self.feel("song");
        this.tellTwin("dance");
      }
      // A minute of the agents' work wears on it a little.
      if ((mood === "working" || mood === "thinking") && nowMs - this.workedAt > 60_000) {
        this.workedAt = nowMs;
        this.self.feel("work");
      }
    }

    this.pause = this.due();
    const busy =
      this.dirty || this.travels ||
      // Countdown and hold progress need the clock while a card is up.
      (State.mode !== "hidden" && (greetingOn || this.owl.busy || State.approvals.length > 0));

    if (busy) {
      this.hurry = nextFrame(this.frame, this.pause);
    } else {
      this.running = false;
      Sound.idle();
      this.scheduleSlowTick();
    }
  }

  /**
   * The loop has stopped (the mascot sleeps) but the island is open: its clocks
   * ("12 s ago") still tick, once a second, without drawing frames.
   */
  private scheduleSlowTick() {
    if (this.slowTimer != null || State.mode !== "expanded") return;
    this.slowTimer = window.setTimeout(() => {
      this.slowTimer = null;
      if (this.running || State.mode !== "expanded") return;
      this.views.get(State.view)?.tick?.(performance.now());
      this.scheduleSlowTick();
    }, 1000);
  }

  /** What the mascot has in its hands: a session's tool, or what a demo asks for. */
  private doing(mood: OwlMood): Activity | null {
    if (mood !== "working") return null;
    if (this.activityOverride) return this.activityOverride;
    if (this.along != null) return "write";
    return this.pageSession ? State.activityOf([this.pageSession]) : State.activity;
  }

  /** With how many helpers; a demo has three. */
  private helpers(doing: Activity | null, of = State.sessions): number {
    return doing !== "agents" ? 0 : this.activityOverride ? 3 : State.helpersOf(of);
  }

  /** What it does with its own hands: it knits while a focus run goes on, and keeps dry while it rains at the user's place. */
  private get pastime(): Pastime | null {
    if (State.paused) return null;
    return Focus.piece ?? (rains() ? "umbrella" : null);
  }

  /** What is going on, as the mascot sees it: from its knitting it looks up only for what needs the user. */
  private get moodOfAll(): OwlMood {
    return Focus.piece && !State.paused ? knits(State.mood, Focus.hushes) : State.mood;
  }

  /** The session whose page is open: the mascot on it is that session's, not everybody's. */
  private get pageSession(): Session | undefined {
    if (State.mode !== "expanded" || State.view !== "session" || !State.detailId) return undefined;
    return State.session(State.detailId);
  }

  /** The user writes in a box of the island's: for as long as the letters come, the mascot types with them. */
  private writeAlong() {
    if (this.along != null) window.clearTimeout(this.along);
    this.along = window.setTimeout(() => {
      this.along = null;
      this.dirty = true;
      this.ensureRunning();
    }, WRITES_ALONG_MS);
    this.dirty = true;
    this.ensureRunning();
  }

  /** The mood to show: the island's, unless it is calm and the user is writing. */
  private get moodNow(): OwlMood {
    if (this.moodOverride) return this.moodOverride;
    const page = this.pageSession;
    const mood = page ? sessionMood(page, Date.now()) : this.moodOfAll;
    const calm = mood === "idle" || mood === "sleeping" || mood === "finished" || mood === "thinking" || mood === "working";
    if (calm && State.talk?.works) return "thinking";
    if (calm && State.talk && State.talk.state !== "muted") return "listening";
    return this.along != null && calm ? "working" : mood;
  }

  /** Wakes the loop when the mood can change with nothing happening. */
  private scheduleMoodCheck() {
    if (this.moodTimer != null) window.clearTimeout(this.moodTimer);
    this.moodTimer = null;
    const wait = State.moodChangeIn();
    if (wait == null) return;
    this.moodTimer = window.setTimeout(() => {
      this.moodTimer = null;
      this.dirty = true;
      this.ensureRunning();
    }, Math.ceil(wait) + 40);
  }

  private drawOwl(dt: number) {
    const size = this.owlSize.value;
    const w = Math.max(1, Math.round(size));
    // The canvas is wider than the mascot so spread wings, tails, manes and
    // the deny huffs are not cut by its edges, and it has headroom in proportion
    // to the mascot for the badges and sparkles. It stays centred on the mascot,
    // which therefore sits exactly where it did; the canvas takes no clicks.
    const margin = Math.round(w * 0.2);
    const cw = w + 2 * margin;
    const hCss = w + Math.max(OWL_OVERHANG, Math.round(w * 0.7));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // Its CSS size, or the display's scale (the window moved), changed.
    if (this.canvasPx !== w || this.canvasDpr !== dpr) {
      // WebKitGTK made the canvas a layer before the window stood on a display, with one pixel to a pixel, and keeps it:
      // at twice the scale every picture came out blurred. Taken out and put back it gets one of the display's own.
      if (this.canvasDpr !== dpr && getPlatform() === "linux") {
        this.owlCanvas.style.display = "none";
        void this.owlCanvas.offsetWidth;
        this.owlCanvas.style.display = "";
      }
      this.canvasPx = w;
      this.canvasDpr = dpr;
      this.owlCanvas.width = Math.round(cw * dpr);
      this.owlCanvas.height = Math.round(hCss * dpr);
      this.owlCanvas.style.width = `${cw}px`;
      this.owlCanvas.style.height = `${hCss}px`;
    }
    const perch = `${onTheWay(this.owlX.value - cw / 2, this.owlX.animating)}px|${onTheWay(this.owlY.value - hCss / 2, this.owlY.animating)}px`;
    if (perch !== this.perch) {
      this.perch = perch;
      [this.owlCanvas.style.left, this.owlCanvas.style.top] = perch.split("|");
    }

    // WebKitGTK leaves the last large picture of a canvas that it draws on the graphics card where it is once the
    // canvas has become small: the folded island kept the owl of the open one, squeezed. Drawn by the processor it doesn't.
    const ctx = this.owlCanvas.getContext("2d", { willReadFrequently: getPlatform() === "linux" });
    if (!ctx) return;
    const rect = this.islandRect();
    this.owl.lookX = Math.tanh((State.mouse.x - (rect.x + this.owlX.value)) / 260);
    this.owl.lookY = -Math.tanh((State.mouse.y - (rect.y + this.owlY.value)) / 200);
    this.owl.loud = this.talkHears;
    // The engine takes no more than a twentieth of a second at once.
    for (let left = dt; left > 1e-6; left -= 0.05) this.owl.update(Math.min(left, 0.05));
    inTheRound(State.settings.mascotShape !== "flat");
    this.owl.setSkin(State.settings.mascotTheme);
    safely(this.owlCanvas, () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, hCss);
      ctx.translate(margin, 0);
      this.owl.draw(ctx, w, hCss);
    });
  }

  /** Cuts the mascot's canvas at the island's own end while it is thinner than the pill, or narrower. */
  private clipOwlToIsland() {
    const c = this.owlCanvas.style;
    let clip = "";
    if (State.mode !== "expanded" && this.height.value < COMPACT_H) {
      // Read back from the canvas's own placement, whatever size drawOwl gave it.
      const bottom = parseFloat(c.top) + parseFloat(c.height);
      const cut = bottom - this.height.value;
      if (cut > 0) clip = `inset(0 0 ${cut.toFixed(1)}px 0)`;
    } else if (State.mode !== "expanded" && this.width.value < PILL_SMALL) {
      const cut = parseFloat(c.left) + parseFloat(c.width) - this.width.value;
      if (cut > 0) clip = `inset(0 ${cut.toFixed(1)}px 0 0)`;
    }
    if (c.clipPath !== clip) c.clipPath = clip;
  }

  /** Lights the mascot's place in the colour of what is going on, and what the view shows with it. */
  private updateStage(on: boolean) {
    // It follows the mascot even while fading out, so closing shrinks it into the
    // pill instead of leaving it floating where the open island used to be.
    const mood = this.moodNow;
    const calm = mood === "idle" || mood === "sleeping";
    const light = !on ? "off" : calm ? "calm" : "on";
    const lamp = this.lamp(mood);
    // The pill's own glow: only while something is going on.
    const pill = calm ? "" : lamp;
    if (this.compact.el.dataset.lamp !== pill) this.compact.el.dataset.lamp = pill;
    const at = `translate(${onTheWay(this.owlX.value, this.owlX.animating)}px, ${onTheWay(this.owlY.value, this.owlY.animating)}px)`;
    const size = `${onTheWay(this.owlSize.value, this.owlSize.animating)}px`;
    // The colour of a lamp goes by the tone, and by the mascot.
    const colour = `${lamp}|${document.documentElement.dataset.tone}|${State.settings.mascotTheme}`;
    const place = `${at}|${size}|${light}|${colour}`;
    if (place === this.place) return;
    this.place = place;
    this.stage.style.transform = at;
    this.stage.style.setProperty("--size", size);
    this.stage.dataset.light = light;
    if (on) this.light.burns(lamp, colour, light !== "calm");
  }

  /** Somebody holds on for a yes: the light closes on `what` will run. */
  private holds(done: number | null, what: HTMLElement) {
    if (done !== null && !this.light.isHeld) {
      const [is, all] = [what.getBoundingClientRect(), this.contentEl.getBoundingClientRect()];
      const at = { x: is.left - all.left - this.owlX.target, y: is.top - all.top - this.owlY.target, w: is.width, h: is.height };
      this.light.falls(at, this.angleTo([what, what]));
    }
    this.light.holds(done, performance.now());
  }

  /**
   * The angle (0 is up) from the mascot's place in the open island to the middle of what lies between these two; without
   * them, to the middle of what the view shows.
   */
  private angleTo(what: readonly [Element, Element] | null | undefined): number {
    const { cx, cy } = owlPlacement("expanded", State.view, this.height.target);
    let [x, y] = [VIEW_MIDDLE, HEADER_H + (this.height.target - HEADER_H) / 2];
    if (what) {
      const [first, last, all] = [...what, this.contentEl].map((el) => el.getBoundingClientRect());
      const right = Math.max(first.right, last.right) - all.left;
      if (first.width || last.width) [x, y] = [(VIEW_LEFT + right) / 2, (first.top + Math.min(last.bottom, first.top + LIT_H)) / 2 - all.top];
    }
    return 90 + (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
  }

  /**
   * A session has finished: its ring closes round its small head, and a point in its colour goes along the beam to the
   * mascot, which takes it. (style.css `closes`, `goes-back`, `takes`; what is made for it goes with it.)
   */
  private takesBack(head: HTMLElement, colour: string) {
    const [is, all] = [head.getBoundingClientRect(), this.contentEl.getBoundingClientRect()];
    if (!is.width || this.light.moves) return;
    const [x, y] = [is.left - all.left + is.width / 2, is.top - all.top + is.height / 2];
    const ring = icon("M12 1a11 11 0 1 1 0 22a11 11 0 1 1 0-22", is.width + 8);
    ring.classList.add("done-ring");
    ring.firstElementChild?.setAttribute("pathLength", "1");
    const point = h("i", { class: "done-point" });
    point.style.left = `${x}px`;
    point.style.top = `${y}px`;
    point.style.setProperty("--to-x", `${this.owlX.target - this.off - x}px`);
    point.style.setProperty("--to-y", `${this.owlY.target - y}px`);
    const taken = h("i", { class: "done-taken" });
    for (const el of [ring, point, taken]) el.style.setProperty("--of", colour);
    head.append(ring);
    this.contentEl.append(point);
    this.stage.prepend(taken);
    window.setTimeout(() => {
      for (const el of [ring, point, taken]) el.remove();
    }, 2 * D.move + D.light + D.fast);
  }

  /** What the light falls on in the open island: a view, or one of the cards that wait. */
  private get lit(): string {
    const { view } = State;
    if (this.leaves?.view === view) return this.leaves.what;
    return view === "approval" ? `approval ${State.approvals[0]?.requestId ?? ""}` : view === "ask" ? `ask ${State.asked?.id ?? ""}` : view;
  }

  /** The colour of the lantern: the open card's own level, or what the mascot is up to. */
  private lamp(mood: OwlMood): string {
    if (this.leaves?.view === State.view) return this.leaves.lamp;
    const card = State.view === "approval" ? State.approvals[0] : undefined;
    if (card?.kind === "permission") return card.risk.level;
    // Somebody else's words stand in a light of their own.
    if (mood === "question" && !State.approvals.length && State.waitingAsk) return "said";
    switch (mood) {
      case "danger":
      case "error":
        return "critical";
      case "working":
        return "work";
      case "thinking":
        return "think";
      case "listening":
        return "hear";
      case "finished":
        return "low";
      default:
        return "warm";
    }
  }

  /** A word under the mascot on what it is up to; the cards say it themselves. */
  private caption(mood: OwlMood): string {
    if (State.view !== "overview" && State.view !== "session") return "";
    if (mood === "working") return t(this.along != null && !this.activityOverride ? "cap.along" : `cap.${this.lastDoing ?? "work"}`);
    if (mood === "idle" && State.view === "overview" && State.music) return t("cap.music");
    if (mood === "idle" && Focus.piece) return t("cap.knit");
    return t(`cap.${mood}`);
  }

  // ── DOM sync ────────────────────────────────────────────────────────────────

  /** Only the view that is on is laid out: what isn't has no height to measure. True: it has only now come on. */
  private showView(): boolean {
    let comes = false;
    for (const [name, view] of this.views) {
      const on = name === State.view;
      comes ||= on && view.el.inert;
      view.el.classList.toggle("on", on);
      view.el.inert = !on;
    }
    return comes;
  }

  /**
   * Brings the view up to date. A request's card is, folded too (`folded`): which one
   * is in front hangs on it.
   */
  private syncView(folded: boolean) {
    const name = State.view;
    if (folded && name !== "approval") return;
    const view = this.views.get(name);
    if (view) this.attempt(name, () => view.sync());
  }

  private syncDom() {
    setMascotScale(State.settings.islandMascotSize);
    const expanded = State.mode === "expanded";
    const greetingOn = expanded && State.view === "greeting";
    // The lines under the sessions are before the user's eyes.
    if (expanded && (State.view === "overview" || State.view === "empty")) State.saidSeen = Math.max(State.saidSeen, ...State.said.map((s) => s.id));

    this.islandEl.dataset.mode = State.mode;
    this.islandEl.dataset.quiet = State.isQuiet ? "1" : "";
    this.light.shows(expanded && !greetingOn ? this.lit : null, this.lastFrame);
    this.contentEl.style.pointerEvents = expanded && !greetingOn ? "auto" : "none";
    this.greetingCanvas.style.display = greetingOn ? "block" : "none";
    this.compact.el.classList.toggle("on", State.mode === "compact");

    const comes = this.showView();
    // Folded, nobody sees them, and every event of every agent would lay them out
    // anew: once more as it folds, and then as it opens.
    const seen = expanded || this.wasOpen;
    this.wasOpen = expanded;
    if (seen) this.attempt("header", () => this.header.sync());
    this.syncView(!seen);
    this.attempt("pill", () => {
      this.compact.sync();
      this.fitPill();
    });
    this.syncRest();
    // What isn't on screen is nobody's to find, by key or by a screen reader.
    const opens = this.contentEl.inert && expanded && !greetingOn;
    this.contentEl.inert = !expanded || greetingOn;
    // The keyboard may have come before there was anything to put it on.
    if (this.keysHere && (comes || opens)) this.refocusField();
    this.compact.el.inert = State.mode !== "compact";
    if (State.mode !== "hidden") syncMinis();

    const mood = this.moodNow;
    const wakes = this.lastMood === "sleeping" && mood !== "sleeping";
    if (mood !== this.lastMood) {
      this.lastMood = mood;
      this.owl.setMood(mood);
      // What the day does to it.
      if (mood === "finished") this.self.feel("done");
      else if (mood === "error" || mood === "danger") this.self.feel(mood);
    }
    const doing = this.doing(mood);
    const helpers = this.helpers(doing, this.pageSession ? [this.pageSession] : undefined);
    if (doing !== this.lastDoing || helpers !== this.lastHelpers) {
      [this.lastDoing, this.lastHelpers] = [doing, helpers];
      this.owl.setActivity(doing, helpers);
    }
    const shared = asTold(this.pageSession ? this.moodOfAll : mood, State.onWatch);
    // Somebody is at the island again: the mascot wakes with it.
    if (shared !== this.toldMood || wakes) {
      this.toldMood = shared;
      void Bridge.toBuddy("buddy-mood", shared);
    }
    const everywhere = !this.pageSession ? doing : shared === "working" ? State.activity : null;
    const all = asDoing(everywhere, this.helpers(everywhere));
    if (all !== this.toldDoing) {
      this.toldDoing = all;
      void Bridge.toBuddy("buddy-activity", all);
    }
    const { pastime } = this;
    const word = asWord(pastime);
    if (word !== this.toldPastime) {
      this.toldPastime = word;
      this.owl.setPastime(pastime);
      void Bridge.toBuddy("buddy-pastime", word);
    }
    const caption = expanded ? this.caption(mood) : "";
    if (caption && this.stageCaption.textContent !== caption) this.stageCaption.textContent = caption;
    this.stageCaption.classList.toggle("on", !!caption);
    this.scheduleMoodCheck();
    const a = State.currentApproval;
    const accent = a ? State.session(a.sessionId)?.accent ?? null : null;
    this.owl.accent = accent;
    if (accent !== this.lastAccent) {
      this.lastAccent = accent;
      void Bridge.toBuddy("buddy-accent", accent);
    }

    // Never leave a dead view up: a card answered elsewhere (its buttons would do
    // nothing), a session that ended, "waiting for a session" once one started.
    if (expanded && this.fsm.state === "home" && !this.settleQueued && this.viewIsStale()) {
      this.settleQueued = true;
      queueMicrotask(() => {
        this.settleQueued = false;
        this.settleView();
      });
    }
  }

  private viewIsStale(): boolean {
    switch (State.view) {
      case "approval":
        return !State.currentApproval && !this.leaves;
      case "ask":
        return !State.asked && !this.leaves;
      case "session":
        return !State.approvals.length && !(State.detailId && State.session(State.detailId));
      case "picture":
        return !State.approvals.length && !(State.picture && State.session(State.picture.session));
      case "made":
        return !State.approvals.length && !State.madeOpen;
      case "overview":
        return !State.approvals.length && !this.typing && State.sessions.length === 0;
      case "empty":
        return !State.approvals.length && !this.typing && State.sessions.length > 0;
      case "recap":
        return !State.recap;
      case "first":
        return !State.approvals.length && !State.firstWord;
      default:
        return false;
    }
  }

  /**
   * Rebuilds every view in the current language. State is untouched: waiting
   * requests, sessions and the island's mode all carry over.
   */
  relocalize() {
    const { header, views } = buildViews(this.viewActions);
    this.header.el.replaceWith(header.el);
    for (const [name, view] of this.views) views.get(name) && view.el.replaceWith(views.get(name)!.el);
    this.header = header;
    this.views = views;
    const compact = buildPill(this.pillActions);
    this.compact.el.replaceWith(compact.el);
    this.compact = compact;
    this.dirty = true;
    this.ensureRunning();
  }

  /** Applies settings from Rust (boot, or the settings window). */
  applySettings() {
    dress(State.settings);
    forgetHeads();
    this.wardrobe.choose(State.settings.mascotOutfit, State.settings.knitted, State.settings.mascotGarment);
    this.lookForRain();
    Sound.setEnabled(State.settings.soundEnabled);
    Sound.setVolume(State.settings.soundVolume);
    Sound.setMuted(State.settings.mutedSounds);
    Sound.setVoice(State.settings.mascotVoice ? State.settings.mascotTheme : null);
    Sound.quiet = State.isQuiet;
    Speech.apply(State.settings, getLang());
    Speech.setQuiet(State.isQuiet);
    this.fsm.homeToPetitDelay = State.settings.autoCloseInterval;
    this.fsm.hoverOpens = State.settings.islandHover ? HOVER_OPENS_MS : null;
    this.pushedRect = { x: -1, y: -1, w: -1, h: -1 };
    this.applyGeometry();
    State.notify();
  }
}

/** Which week's recap was last shown (recap.ts `weekId`), kept by the island. */
const RECAP_SEEN_KEY = "nobi.recapSeen";

function seenRecap(): string | null {
  try {
    return localStorage.getItem(RECAP_SEEN_KEY);
  } catch {
    return null;
  }
}

function markRecapSeen(week: string) {
  try {
    localStorage.setItem(RECAP_SEEN_KEY, week);
  } catch {
    /* storage off: the recap may come again; nothing worse */
  }
}
