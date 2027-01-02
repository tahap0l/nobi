// Island views: header, session overview and detail, empty state and the
// approval card. Plain DOM, rebuilt only when what it shows actually changed.
//
// The card shows text an attacker may control (a prompt-injected command), in a
// window that can approve that command. So nothing here goes through innerHTML:
// every piece is a text node, and a bug in this file cannot become script.

import type { OwlEmote, OwlMood } from "../baykus/owl";
import { asksYou, byNeed, needsUser, rests } from "../core/attention";
import {
  IslandBridge, type Anchor, type DecisionOptions, type InteractiveResponse, type RiskAssessment, type RiskLevel,
} from "../core/bridge";
import { farOf, isDown, type Far } from "../core/far";
import { findOverlap } from "../core/file-overlap";
import { First } from "../core/first";
import { handsOn } from "../core/hands";
import { fateOf, headlineOf } from "../core/headline";
import { atHome } from "../core/launcher";
import { leftOf, stillRunning } from "../core/left";
import { tone as usageTone } from "../core/limits";
import { countLines, folded, lineDiff, type DiffRow } from "../core/line-diff";
import { prefersReducedMotion } from "../core/motion";
import { queueSummary } from "../core/queue-summary";
import { learnLines, quip } from "../core/quip";
import { busiestDay } from "../core/recap";
import type { CardModel } from "../core/recap-card";
import { type Turned } from "../core/result";
import { reviewOf, turnNotes, type ReviewNote } from "../core/review";
import { summariseTurn } from "../core/session-summary";
import { Sound } from "../core/sound";
import {
  DECISION_WINDOW_MS, State, handBackTo, isBatchable, isPlainLow, needsHold, plainName, terminalOnly,
  type Approval, type FlashTone, type IslandView, type Session, type SessionDelete, type Step,
} from "../core/state";
import { D, EASE_OUT } from "../core/tempo";
import { Update, updateChip } from "../core/update";
import { dateFormat, fmtPercent, getLang } from "../i18n/core";
import { placed, t, type HandBackPlace } from "../i18n/island";
import { CARD_H, fitRows, HEADER_H, VIEW_GAP } from "../island/layout";
import { lookAtList, lookAtPage } from "../island/left";
import { hasResult, lookAtResult } from "../island/results";
import { alertLine, buildAlerts } from "./alerts";
import { buildAsked, saidBy, type AskedActions } from "./asked";
import { SPARK_ICON, buildAssistant } from "./assistant";
import { buildDock } from "./dock";
import { h, icon, refocus } from "./dom";
import { buildFarMark, type FarMark } from "./far-mark";
import { FAREWELL_MS, type Farewell } from "./farewell";
import { buildFinish } from "./finish";
import { buildFirst } from "./first-view";
import { gauges } from "./gauges";
import { heardRow } from "./heard-row";
import { changeList, diffView, reviewList, reviewText } from "./interactive";
import { reveal as appendRevealed } from "./island-reveal";
import { accelText } from "./keys";
import { LEVEL_LABEL, levelWord } from "./labels";
import { startable } from "./launcher";
import { buildLeftList, type LeftActions } from "./left-list";
import { limitSummary, stopText } from "./limit-text";
import { headPicker } from "./heads";
import { isStale, mini } from "./minis";
import { buildNews } from "./news-view";
import type { EnclosedActions } from "./enclosed";
import { buildMade, buildMadeView, buildTinyMade, type MadeActions } from "./made";
import { buildPicture, type PictureActions } from "./picture";
import { planView } from "./plan";
import { questionForm, type QuestionForm } from "./questions";
import { buildPlannedRows, type PlannedActions } from "./planned-rows";
import { buildSaidRows } from "./said-rows";
import { stepList } from "./session-steps";
import { buildResultCard } from "./result-card";
import { sayIn, signOf } from "./signs";
import { headerSign } from "./talk-sign";
import { findingMarks, prettyJson, type Shown } from "./target-box";
import { agentName, buildAnswer, buildTell, canStopNow, canTell } from "./tell";
import { turnLine, turnParts } from "./turn-line";
import { buildWorktree } from "./worktree";

export interface ViewHost {
  el: HTMLElement;
  sync(): void;
  /** Height the island should have while this view is up. */
  height(): number;
  tick?(now: number): void;
  /** A key while the island has the keyboard and no text field does; true: it was for this view. */
  key?(key: string): boolean;
  /** Whether this request is up here, and has been for long enough to have been seen. */
  seen?(requestId: string): boolean;
  /** What the light is to fall on in it: from here to there stands what it is about. Without that, on its middle. */
  about?(): readonly [Element, Element] | null;
  /** Its card has been answered, or is gone: it stays for a moment as a picture of that. How long that takes (ms). */
  leave?(how: Farewell): number;
  /** That moment is over. */
  left?(): void;
}

export interface ViewActions extends LeftActions, AskedActions, PictureActions, EnclosedActions, MadeActions, PlannedActions {
  /** `allow_confirmed` is only ever sent after a completed hold. */
  decide(requestId: string, decision: "allow" | "allow_confirmed" | "deny", opts?: DecisionOptions): void;
  /** A press on a button that allows. False: nobody but this page saw it, so it allows nothing; the next one is seen. */
  pressBegins(): Promise<boolean | null>;
  handToTerminal(requestId: string): void;
  /** Brings up the card that waits for the user to pause in what they write. */
  showCard(): void;
  /** Answers a question or a plan (`anchor`: the button pressed). */
  respond(requestId: string, response: InteractiveResponse, anchor: Anchor): void;
  /** Allows, with one click, exactly the low-risk requests the batch tray listed. */
  allowLow(anchor: Anchor, ids: string[]): void;
  openFolder(cwd: string): void;
  focusSession(id: string): void;
  showSession(id: string): void;
  back(): void;
  forgetSession(id: string): void;
  /** Puts back what a command of the session deleted. */
  takeBack(sessionId: string, id: string): void;
  /** Hands a message to the session's agent, with these files of what lies in its box, `after`: once its turn is over; false when it went nowhere. */
  tell(sessionId: string, text: string, files?: string[], after?: boolean): Promise<boolean>;
  /** Takes back a message its agent hasn't read yet. */
  untell(sessionId: string, id: number): void;
  looksForTheWay(sessionId: string): void;
  /** Has the session's conversation compacted, or its command copied where that is the user's to do. */
  compact(sessionId: string): void;
  /** Stops the session's agent, or with null every one that works. */
  stop(sessionId: string | null): void;
  /** A text that gives agents orders is fine, whichever session read it. */
  fine(trapId: string): void;
  /** The user has seen that the session goes in circles. */
  seen(sessionId: string, what: "circle" | "starts" | "late"): void;
  openSettings(tab?: string): void;
  collapse(): void;
  /**
   * Sets the waiting card aside ("Later"): the island folds to the pill and
   * the request keeps waiting; a click on the pill brings the card back.
   */
  foldApproval(): void;
  togglePause(): void;
  toggleDnd(): void;
  /** The assistant view, with the keyboard. */
  openAssistant(): void;
  /** The assistant, set to start an agent: in the project of `folder` and as `agent` when they are given. */
  newSession(folder?: string, agent?: string): void;
  /** Another agent is to go on with what this session was at: what it is told stands in the assistant's box first. */
  handOver(sessionId: string): void;
  /** Hold a mood on the mascot while the assistant works; null lets go. */
  assistantMood(m: OwlMood | null): void;
  react(e: OwlEmote): void;
  /** A session has finished under the user's eyes: `head` is its small mascot, `colour` its own. */
  finished(head: HTMLElement, colour: string): void;
  /** Somebody holds on for a yes: so much of the hold is done (0 to 1), and this is what will run. Null: they have let go. */
  holds(done: number | null, what: HTMLElement): void;
  /** Asks Rust whether it is quiet now (quiet hours, do-not-disturb, a full-screen app). */
  refreshQuiet(): Promise<void>;
  /** A word to the user about what they have done, read wherever the island is. */
  says(text: string, tone: FlashTone): void;
  /** Saves the weekly recap as a picture; the card holds what `model` says and nothing else. */
  saveRecap(model: CardModel, week: string): void;
}

// ── Labels ────────────────────────────────────────────────────────────────────

export function stateLabel(s: Session): string {
  if (s.limit) return t(s.limit.wantsEnter ? "limit.enterLabel" : "limit.reached");
  if (s.state === "elsewhere") return placed("state.elsewhere", handBackTo(s));
  if (asksYou(s)) return t("state.asks");
  const left = s.state === "finished" ? stillRunning(s) : 0;
  return left ? t("state.finishedLeft", { n: left }) : t(`state.${s.state}`);
}

function quietLabel(why: string): string {
  return why === "dnd" || why === "hours" || why === "fullscreen" || why === "call" ? t(`quiet.${why}`) : why;
}

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return t("time.s", { n: s });
  const m = Math.round(s / 60);
  if (m < 60) return t("time.min", { n: m });
  return t("time.h", { n: Math.round(m / 60) });
}

function duration(ms: number): string {
  const m = Math.floor(ms / 60_000);
  if (m < 1) return t("time.s", { n: Math.max(0, Math.round(ms / 1000)) });
  if (m < 60) return t("time.min", { n: m });
  return t("time.hmin", { h: Math.floor(m / 60), m: m % 60 });
}

function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// ── Icons (24×24 paths) ───────────────────────────────────────────────────────

const ICON = {
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  close: "M18 6 6 18M6 6l12 12",
  download: "M12 3v12M7 10l5 5 5-5M5 21h14",
  pause: "M10 4H6v16h4zM18 4h-4v16h4z",
  play: "M6 4l14 8-14 8z",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  plus: "M12 5v14M5 12h14",
  window: "M3 5h18v14H3zM3 9h18",
  back: "M15 18l-6-6 6-6",
  trash: "M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14",
  terminal: "M4 17l6-5-6-5M12 19h8",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  alert: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  info: "M12 16v-4M12 8h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z",
  chevron: "M6 9l6 6 6-6",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  branch: "M6 4v11M18 8a2 2 0 100-4 2 2 0 000 4zM6 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM18 8c0 5-5 4.5-10.5 7.5",
  copy: "M9 9h10v11H9zM5 15V4h10",
  undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  foldUp: "M6 15l6-6 6 6",
  stop: "M6 6h12v12H6z",
  search: "M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4.5 4.5",
  rule: "M4 6h16M4 12h10M4 18h6",
  forward: "M9 18l6-6-6-6",
  flag: "M5 21V4M5 4h11l-2 4 2 4H5",
  tick: "M4.5 12.5l5 5L19.5 7",
};

// ── Header ────────────────────────────────────────────────────────────────────

function buildHeader(actions: ViewActions): ViewHost {
  // Said to a screen reader as it changes: it is where the island tells its news.
  const status = h("span", { class: "hdr-status", role: "status" });
  // A card that waits until the user has finished their sentence.
  const heldBtn = h("button", { class: "hdr-held", type: "button", hidden: true, onclick: () => actions.showCard() });
  const dndBtn = h("button", { class: "icon-btn", onclick: () => actions.toggleDnd() }, icon(ICON.moon));
  // Pausing is the tray's, and "/pause" in the assistant's box; while it lasts, the way out of it stands here.
  const resumeBtn = h(
    "button", { class: "icon-btn on", hidden: true, title: t("hdr.resume"), "aria-label": t("hdr.resume"), onclick: () => actions.togglePause() }, icon(ICON.play),
  );
  const assistantBtn = h(
    "button",
    { class: "icon-btn hdr-assistant", title: t("hdr.assistant"), onclick: () => actions.openAssistant() },
    icon(SPARK_ICON),
  );
  // While a request waits, ✕ becomes "Later": it folds the card away, and the
  // request keeps waiting. So does what a script asks.
  const closeBtn = h(
    "button",
    {
      class: "icon-btn",
      title: t("hdr.close"),
      onclick: () => (State.approvals.length ? actions.foldApproval() : State.view === "ask" ? actions.askLater() : actions.collapse()),
    },
    icon(ICON.close),
  );
  let closeHeld = false;
  // A newer version, and its install as it goes.
  const updLabel = h("span");
  const updBtn = h(
    "button",
    {
      class: "hdr-update-go",
      onclick: () => (Update.state().failed ? actions.openSettings("hakkinda") : Update.go()),
    },
    icon(ICON.download, 13),
    updLabel,
  );
  const updClose = h("button", { class: "hdr-update-x", title: t("upd.later"), "aria-label": t("upd.later"), onclick: () => Update.putAway() }, icon(ICON.close, 11));
  const upd = h("span", { class: "hdr-update", hidden: true }, updBtn, updClose);
  // Beside the count of what is at work: everything of it, at once.
  const stopAll = buildStopAll(() => actions.stop(null));
  // Somebody talks with the mascot: its microphone is open.
  const talk = headerSign();
  const el = h(
    "div",
    { id: "header" },
    h("span", { class: "hdr-title", text: "Nobi" }),
    status,
    heldBtn,
    h("span", { class: "grow" }),
    upd,
    talk.el,
    // What stops something stands by itself, before what only opens something.
    stopAll.el,
    h("i", { class: "hdr-line", "aria-hidden": "true" }),
    assistantBtn,
    dndBtn,
    resumeBtn,
    h("button", { class: "icon-btn", title: t("hdr.settings"), onclick: () => actions.openSettings() }, icon(ICON.gear)),
    closeBtn,
  );
  let key = "";
  return {
    el,
    height: () => HEADER_H,
    sync() {
      talk.sync();
      const n = State.sessions.length;
      // What nobody asked, and what is said in the first days, stands by itself: nothing is counted beside it.
      const alone = !!State.currentApproval?.practice || State.view === "first";
      const waiting = alone ? 0 : State.approvals.length;
      const needs = alone ? 0 : State.sessions.filter(needsUser).length;
      const now = Date.now();
      const working = State.paused || alone ? 0 : State.sessions.filter((s) => (s.state === "working" || s.state === "thinking") && !isStale(s, now)).length;
      stopAll.sync(State.view === "overview" && !State.paused ? State.sessions.filter((s) => canStopNow(s) && !s.stopping && !isStale(s, now)).length : 0);
      const held = State.cardHeld ? State.approvals[0] : undefined;
      const heldAsk = State.cardHeld && !held ? State.waitingAsk : null;
      const heldFor = held ? (State.session(held.sessionId)?.name ?? "") : heldAsk ? saidBy(heldAsk) : "";
      const quiet = State.settings.dnd ? "dnd" : State.quiet;
      const limit = limitSummary(State.plans, Date.now(), State.purses);
      // A passing message (a session finished, failed or waits, a rate limit, a
      // rule's deny) is the pill's to show: while the island is open, the header
      // says it in place of the counts until it passes (the flash timer's
      // notify brings them back). Not over a card, whose foot line shows its
      // own refusals, nor over the greeting.
      const f = State.flash;
      const flash = f && f.until > Date.now() && State.view !== "approval" && State.view !== "greeting" ? f : null;
      const said = flash ? `${flash.until}|${flash.tone}|${flash.text}` : "";
      const u = Update.state();
      const chip = updateChip(u, State.view === "approval" || State.view === "greeting");
      const asks = State.view === "ask";
      const next = `${n}|${waiting}|${alone}|${needs}|${working}|${State.cardHeld}|${held?.requestId}|${heldFor}|${asks}|${State.paused}|${quiet}|${limit}|${said}|${chip ? JSON.stringify(u) : ""}`;
      if (next === key) return;
      key = next;
      upd.hidden = !chip;
      if (chip) {
        const v = u.newer ?? "";
        upd.dataset.kind = chip.kind;
        upd.style.setProperty("--part", String((chip.percent ?? 0) / 100));
        updClose.hidden = !chip.closable;
        updBtn.disabled = chip.kind === "busy";
        updLabel.textContent =
          chip.kind !== "busy" ? t(`upd.${chip.kind}`, { v })
          : u.step !== "download" ? t(u.step === "waiting" ? "upd.waiting" : "upd.install")
          : u.percent == null ? t("upd.download")
          : t("upd.downloadPct", { pct: fmtPercent(u.percent) });
        updBtn.title = t(chip.kind === "busy" ? (u.step === "waiting" ? "upd.waitingHint" : "upd.busyHint") : `upd.${chip.kind}Hint`, { v });
      }
      // Who needs the user comes first, then who is at work; how many there are is only news when neither is.
      const parts: string[] = waiting ? [t("hdr.waiting", { n: waiting })] : needs ? [t("hdr.needs", { n: needs })] : [];
      const wants = parts.length;
      if (working) parts.push(t("hdr.working", { n: working }));
      if (!parts.length && !alone) parts.push(n === 0 ? t("hdr.noSessions") : t("hdr.sessions", { n }));
      if (limit) parts.push(limit);
      if (State.paused) parts.push(t("hdr.paused"));
      if (quiet) parts.push(t("hdr.quiet", { why: quietLabel(quiet) }));
      const line = flash?.text ?? "";
      const tone = flash?.tone;
      if (line) sayIn(status, line);
      else {
        sayIn(status, "");
        status.replaceChildren(...parts.flatMap((part, i) => [i ? " · " : "", i < wants ? h("strong", { text: part }) : part]));
      }
      status.title = signOf(line).text;
      if (tone) status.dataset.tone = tone;
      else delete status.dataset.tone;
      status.hidden = !!held || !!heldAsk;
      heldBtn.hidden = !held && !heldAsk;
      heldBtn.classList.toggle("asks", !!heldAsk);
      if (held || heldAsk) sayIn(heldBtn, t(held ? "hdr.held" : "said.held", { name: heldFor }));
      dndBtn.classList.toggle("on", State.settings.dnd);
      dndBtn.title =
        State.settings.dnd && State.settings.dndUntil
          ? t("hdr.dndUntil", { at: dateFormat({ hour: "2-digit", minute: "2-digit" }, getLang()).format(State.settings.dndUntil * 1000) })
          : t(State.settings.dnd ? "hdr.dndOn" : "hdr.dndHint");
      resumeBtn.hidden = !State.paused;
      // While a request waits the assistant waits its turn, and ✕ only sets the
      // card aside: the two buttons say so.
      const busy = waiting > 0;
      if ((busy || asks) !== closeHeld) {
        closeHeld = busy || asks;
        closeBtn.replaceChildren(icon(closeHeld ? ICON.foldUp : ICON.close));
      }
      closeBtn.title = t(busy ? "ap.later" : asks ? "said.later" : "hdr.close");
      closeBtn.setAttribute("aria-label", closeBtn.title);
      assistantBtn.classList.toggle("deferred", busy);
      assistantBtn.title = busy ? t("ap.assistantLater") : t("hdr.assistant");
    },
  };
}

// ── Overview ──────────────────────────────────────────────────────────────────

/** A session that wants something or is at work, one that rests, one with a box under what it asks, and the gap between two (.session and .sessions in style.css). */
const ROW_H = 46;
const REST_H = 30;
const ASK_H = 86;
const ROW_GAP = 2;
/** The list's padding above its first row. */
const LIST_PAD = 4;
/** The "+3 more" line under a list that scrolls (.sessions-more-row). */
const MORE_ROW_H = 28;
/** The view's padding under the row of cards, and what that row takes, its gap to the list included, before it has been laid out (.foot). */
const VIEW_PAD_BOTTOM = 14;
const FOOT_GUESS = 42;
/** Between the sessions and what scripts have said (.said-rows). */
const SAID_GAP = 2;
/** One session or two: the mascot and its words need this much all the same. */
const OVERVIEW_MIN_H = 192;
/** From so many sessions on a search stands in the row; Ctrl+F and "/" bring it whenever. */
const SEARCH_FROM = 6;
/** How full a session's context is before its row says so, percent. */
const CONTEXT_FROM = 70;

/** The git branch beside a session's steps, or the worktree beside its name; hidden where there is none. */
function paintBranch(el: HTMLElement, branch: string, tip = branch) {
  if (el.title === tip && el.hidden === !branch) return;
  el.hidden = !branch;
  el.title = tip;
  el.replaceChildren(icon(ICON.branch, 10), h("span", { class: "branch-name", text: branch }));
}

/** A branch that is called after its worktree says nothing that the worktree doesn't. */
const ownBranch = (s: Session) => (s.tree && s.branch.endsWith(s.tree.name) ? "" : s.branch);

/** A session's name, and which one of it when there are several: the name may be cut, the number never is. */
function paintName(name: HTMLElement, no: HTMLElement, s: Session) {
  const plain = plainName(s);
  if (name.textContent !== plain) name.textContent = plain;
  name.title = nameTip(s);
  no.hidden = s.no < 2;
  if (!no.hidden) no.textContent = String(s.no);
}

/** A session name's tooltip: the whole title, which the row may cut, and the folder. */
function nameTip(s: Session): string {
  return `${s.name}\n${s.cwd}`.trim();
}

function sessionLabel(session: Session, now: number): string {
  // Paused, nothing is being watched: what a row last said may no longer hold.
  if (State.paused) return t("ov.notWatched");
  if (isDown(session.far)) return t("far.away");
  if (isStale(session, now)) return t("ov.noRecentEvents");
  if (session.stopping && canStopNow(session)) return t("stop.going");
  const on = handsOn(session, now);
  return on ? t(`state.hands.${on}`) : stateLabel(session);
}

/**
 * The ways a name can be lower-cased for a search: by Turkish rules (İ → i,
 * I → ı) and by the default ones (I → i, with İ's combining dot dropped). A
 * match under either counts, so "İzmir", "IŞIK" and "Inventory" all find what
 * they should whatever the island's language.
 */
function searchForms(text: string): [string, string] {
  return [text.toLocaleLowerCase("tr"), text.toLowerCase().replace(/\u0307/g, "")];
}

function matchesSearch(session: Session, query: [string, string]): boolean {
  return [session.name, session.cwd, session.terminal].some((field) => {
    const forms = searchForms(field);
    return forms[0].includes(query[0]) || forms[1].includes(query[1]);
  });
}

interface SessionRow {
  el: HTMLElement;
  button: HTMLButtonElement;
  session: Session;
  head: HTMLElement;
  /** What it was at the last look. */
  was?: Session["state"];
  far: FarMark;
  name: HTMLElement;
  no: HTMLElement;
  tree: HTMLElement;
  state: HTMLElement;
  added: HTMLElement;
  removed: HTMLElement;
  context: HTMLElement;
  age: HTMLElement;
  branch: HTMLElement;
  flag: HTMLElement;
  step: HTMLElement;
  act: HTMLButtonElement;
  go: HTMLElement;
  stop: HTMLElement;
  /** The box under what it asks. */
  answer: ReturnType<typeof buildAnswer>;
  /** The last picture it has made. */
  made: ReturnType<typeof buildTinyMade>;
}

/** How long "Stop all" waits for the press that means it. */
const SURE_MS = 3_000;

/** Stops every agent at once: a first press asks, a second one within a moment does it. */
function buildStopAll(stop: () => void): { el: HTMLElement; sync(working: number): void } {
  const text = h("span", { class: "stop-all-text" });
  const el = h("button", { class: "btn btn-small btn-stop stop-all", type: "button", hidden: true }, icon(ICON.stop, 11), text);
  let working = 0;
  let sureUntil = 0;
  const paint = () => {
    const sure = performance.now() < sureUntil;
    el.hidden = !working;
    el.classList.toggle("is-sure", sure);
    text.textContent = sure ? t("stop.sure", { n: working }) : "";
    text.hidden = !sure;
    const label = t("stop.all", { n: working });
    el.title = label;
    el.setAttribute("aria-label", sure ? t("stop.sure", { n: working }) : label);
  };
  el.addEventListener("click", () => {
    if (performance.now() < sureUntil) {
      sureUntil = 0;
      stop();
    } else {
      sureUntil = performance.now() + SURE_MS;
      window.setTimeout(paint, SURE_MS + 20);
    }
    paint();
  });
  return {
    el,
    sync(n) {
      // Fewer or more than it asked about: the question is another one.
      if (n !== working) sureUntil = 0;
      working = n;
      paint();
    },
  };
}

function buildOverview(actions: ViewActions): ViewHost {
  const list = h("div", { class: "sessions" });
  const search = h("input", {
    class: "session-search", type: "search", placeholder: t("ov.search"),
    "aria-label": t("ov.search"), autocomplete: "off", spellcheck: "false",
    // A text field: the island takes the keyboard for it on a click (it never
    // does on its own), and lets it go when the field loses the focus.
    "data-typing": "",
  });
  // A magnifier until it is used (style.css); a press anywhere on it is a press on the field.
  const find = h("label", { class: "session-find", title: t("ov.search"), "data-typing": "" }, icon(ICON.search, 15), search);
  const resume = h("button", { class: "btn btn-small", type: "button", text: t("hdr.resume"), onclick: () => actions.togglePause() });
  const pausedNote = h("div", { class: "paused-note", role: "status", hidden: true },
    icon(ICON.pause, 13), h("span", { class: "paused-text", text: t("ov.pausedNote") }), resume);
  // "+3 more ↓" on its own line under a list that scrolls: the sessions below
  // the fold, a click away, never covering a row.
  const moreText = h("span");
  const moreCue = h("button", { class: "sessions-more", type: "button", tabindex: -1 }, moreText, icon(ICON.chevron, 11));
  const moreRow = h("div", { class: "sessions-more-row", hidden: true }, moreCue);
  const said = buildSaidRows(actions);
  const planned = buildPlannedRows(actions, false);
  const dock = buildDock("overview", {
    openSettings: actions.openSettings, showSession: actions.showSession, react: actions.react, checkQuiet: () => actions.refreshQuiet(),
  }, [find]);
  const el = h("div", { class: "view view-overview" }, pausedNote, list, moreRow, planned.el, said.el, dock.el);
  const rows = new Map<string, SessionRow>();
  const empty = h("p", { class: "more", role: "status" });
  let results: Session[] = [];
  /** The rows that are shorter or taller than others, as they were painted last. */
  const sizes = new Map<string, number>();

  /** Whole rows only: as many as the panel leaves room for over the cards; past that the list scrolls and the "+N more" line shows. */
  const layout = () => {
    const says = [planned.el, said.el].map((rows) => rows.offsetHeight).reduce((all, one) => all + (one && one + SAID_GAP), 0);
    const fixed = HEADER_H + list.offsetTop + LIST_PAD + says + (dock.el.offsetHeight || FOOT_GUESS) + VIEW_PAD_BOTTOM;
    const heights = results.length ? results.map((s) => sizes.get(s.id) ?? ROW_H) : [ROW_H];
    return { fixed, ...fitRows(heights, CARD_H - fixed, ROW_GAP, MORE_ROW_H) };
  };

  search.addEventListener("input", () => {
    find.classList.toggle("used", !!search.value);
    State.notify();
  });
  search.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Enter" && results[0]) {
      event.preventDefault();
      const session = results[0];
      if (session.parents.length) actions.focusSession(session.id);
      else actions.showSession(session.id);
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const all = rowButtons();
      const to = event.key === "ArrowUp" ? all[all.length - 1] : all[0];
      if (to) {
        event.preventDefault();
        // The rows are part of the search while the keys walk them: the island
        // keeps the keyboard (it lets it go when the focus leaves both).
        list.setAttribute("data-typing", "");
        to.focus();
      }
    }
  });
  const openSearch = () => {
    find.hidden = false;
    list.setAttribute("data-typing", "");
    search.focus();
    search.select();
  };
  search.addEventListener("blur", () => State.notify());

  const rowButtons = () => [...list.querySelectorAll<HTMLButtonElement>(".session")];
  /**
   * The user walks the list with the keys. The island's shortcut puts the focus on the first
   * row: whoever only wanted a look goes on typing, and none of those letters may do anything.
   */
  let walking = false;
  list.addEventListener("keydown", (event) => {
    const buttons = rowButtons();
    const at = buttons.findIndex((b) => b.parentElement!.contains(document.activeElement));
    if (at < 0 || event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).matches("input")) return;
    const s = State.session(buttons[at].dataset.sessionId ?? "");
    let next: HTMLElement | undefined;
    if (["ArrowDown", "ArrowUp", "Home", "End", "Tab"].includes(event.key)) walking = true;
    else if (!walking) return;
    switch (event.key) {
      case "ArrowDown": next = buttons[Math.min(buttons.length - 1, at + 1)]; break;
      case "ArrowUp": next = buttons[Math.max(0, at - 1)]; break;
      case "Home": next = buttons[0]; break;
      case "End": next = buttons[buttons.length - 1]; break;
      // What the row's own buttons do, a letter away.
      case "g": case "G": if (s?.parents.length) actions.focusSession(s.id); break;
      case "s": case "S": if (s && canStopNow(s)) actions.stop(s.id); break;
      case "/": openSearch(); break;
      default: return;
    }
    event.preventDefault();
    next?.focus();
  });
  list.addEventListener("focusout", (event) => {
    if (list.contains(event.relatedTarget as Node | null)) return;
    list.removeAttribute("data-typing");
    walking = false;
  });

  el.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
      event.preventDefault();
      openSearch();
    }
  });

  /** When the list was last on screen (Date.now()). */
  let lookedAt = 0;

  // One element per session, updated in place: a click whose press and release
  // straddle a hook event still lands on the row it began on.
  const makeRow = (s: Session): SessionRow => {
    const far = buildFarMark();
    const name = h("span", { class: "session-name" });
    const no = h("span", { class: "session-no", hidden: true });
    const tree = h("span", { class: "branch tree", hidden: true });
    const state = h("span", { class: "session-state" });
    const added = h("span", { class: "change-add" });
    const removed = h("span", { class: "change-del" });
    const context = h("span", { class: "session-context", hidden: true });
    const age = h("span", { class: "session-age" });
    const branch = h("span", { class: "branch", hidden: true });
    // How many of its changes deserve a look (review.ts).
    const flagCount = h("span");
    const flag = h("span", { class: "session-flag", hidden: true }, icon(ICON.flag, 11), flagCount);
    const step = h("span", { class: "session-text" });
    const head = mini(s, 32);
    const button = h(
      "button",
      { class: "session", type: "button", "data-session-id": s.id, title: t("ov.details"), onclick: () => actions.showSession(s.id) },
      head,
      h("span", { class: "session-main" }, h("span", { class: "session-top" }, far.el, name, no, tree, state), h("span", { class: "session-step" }, branch, flag, step)),
      h("span", { class: "session-side" }, added, removed, context, age),
    );
    const tool = (path: string, label: string, cls: string, press: () => void) =>
      h("button", { type: "button", class: `row-tool ${cls}`, title: label, "aria-label": label, tabindex: -1, onclick: press }, icon(path, 14));
    const go = tool(ICON.window, `${t("sd.goto")} (G)`, "", () => actions.focusSession(s.id));
    const stop = tool(ICON.stop, `${t("stop.one")} (S)`, "row-stop", () => actions.stop(s.id));
    // The one thing it needs, in words: whoever waits for the user has it in sight.
    const act = h("button", { type: "button", class: "btn btn-small row-act", hidden: true, onclick: () => {
      if (State.approvals.some((a) => a.sessionId === s.id)) actions.showCard();
      else actions.focusSession(s.id);
    } });
    // Where its agent can be written to, its question is answered in its place.
    const answer = buildAnswer(actions, s);
    const made = buildTinyMade(s, actions);
    const row = h("div", { class: "session-row" }, button, act, made.el, h("span", { class: "row-tools" }, go, stop), answer.el);
    return { el: row, button, session: s, head, far, name, no, tree, state, added, removed, context, age, branch, flag, step, act, go, stop, answer, made };
  };

  const paintRow = (r: SessionRow, now: number) => {
    const s = r.session;
    const stale = !State.paused && isStale(s, now);
    const small = rests(s) || stale;
    const card = State.approvals.find((a) => a.sessionId === s.id);
    const wants = !State.paused && needsUser(s);
    const asks = State.paused ? null : asksYou(s);
    const answers = wants && !!asks && canTell(s);
    sizes.set(s.id, answers ? ASK_H : small ? REST_H : ROW_H);
    r.answer.el.hidden = !answers;
    r.el.classList.toggle("asks", answers);
    if (answers) r.answer.sync();
    const cls = `session state-${s.state}${State.paused ? " paused" : stale ? " stale" : ""}${s.fresh ? " fresh" : ""}${small ? " rests" : ""}${s.tree ? " in-tree" : ""}`;
    if (r.button.className !== cls) r.button.className = cls;
    r.el.classList.toggle("needs", wants);
    r.far.paint(s.far, isDown(s.far));
    paintName(r.name, r.no, s);
    // A request says how bad it is; that it waits, its place at the top says.
    const label = card && !State.paused && card.kind === "permission" ? levelWord(card.risk.level) : sessionLabel(s, now);
    if (r.state.textContent !== label) r.state.textContent = label;
    r.state.dataset.level = card && !State.paused && card.kind === "permission" ? card.risk.level : "";
    r.state.title = s.fresh ? t("ov.fresh") : "";
    // Lines of the turn that runs, or ran last.
    const sum = s.over ? s.lastTurn : summariseTurn(s.turn, s, now);
    const lines = !small && !wants && sum ? [sum.added, sum.removed] : [0, 0];
    for (const [el, n, sign] of [[r.added, lines[0], "+"], [r.removed, lines[1], "−"]] as const) {
      el.hidden = !n;
      const text = `${sign}${n}`;
      if (n && el.textContent !== text) el.textContent = text;
    }
    // How full its context is, once that is worth knowing.
    const used = s.usage?.context ?? null;
    r.context.hidden = used == null || used < CONTEXT_FROM;
    const text = used == null ? "" : fmtPercent(used);
    if (used != null && r.context.textContent !== text) {
      r.context.textContent = text;
      r.context.className = `session-context ${usageTone(used)}`;
      r.context.style.setProperty("--used", (Math.max(0, Math.min(100, used)) / 100).toFixed(3));
      r.context.title = t("ov.context", { pct: text });
    }
    // Since when it waits, for how long it has been at it, or when it was heard from last.
    const last = ago(now - s.lastEventAt);
    const since = wants ? ago(now - s.stateSince) : small ? last : ago(now - s.turn.at);
    if (r.age.textContent !== since) r.age.textContent = since;
    r.age.title = t("ov.lastEvent", { age: last });
    paintBranch(r.tree, s.tree?.name ?? "", s.branch);
    // What it asks has the whole line.
    paintBranch(r.branch, small || (wants && asks) ? "" : ownBranch(s));
    // Told once the turn is over: what an agent leaves half done on its way is its own business.
    const notes = s.over ? notesOf(s) : [];
    r.flag.hidden = !notes.length;
    if (notes.length) {
      const tip = `${t("rv.title")}\n${notes.map(reviewText).join("\n")}`;
      if (r.flag.title !== tip) {
        r.flag.title = tip;
        r.flag.lastElementChild!.textContent = String(notes.length);
      }
    }
    const alert = alertLine(s);
    r.step.classList.toggle("is-alert", !!alert);
    r.step.classList.toggle("is-asked", !alert && wants && !!asks);
    r.step.classList.toggle("is-code", !alert && card?.kind === "permission");
    // What it asks for; once it is done, what it said, which tells more than how many tools it took.
    const step = alert || (card?.kind === "permission" && card.risk.target.replace(/\s+/g, " ").trim())
      || (s.limit && stopText(s.limit, now)) || asks || (s.state === "finished" && s.answer?.line) || s.failure || State.lastStep(s) || "—";
    if (r.step.title !== signOf(step).text) {
      sayIn(r.step, step, 12);
      r.step.title = signOf(step).text;
    }
    const act = !wants || answers ? "" : card ? t("ov.answer") : s.parents.length ? t("sd.goto") : "";
    r.act.hidden = !act;
    if (act && r.act.textContent !== act) r.act.textContent = act;
    r.act.classList.toggle("btn-key", !!card);
    r.go.hidden = !s.parents.length || !!act;
    r.stop.hidden = !canStopNow(s) || s.stopping;
    r.el.classList.toggle("has-tools", !r.go.hidden || !r.stop.hidden);
    r.made.sync(!wants);
    r.el.classList.toggle("has-made", !r.made.el.hidden);
    // With its hands on the mouse, the way to stop it is in sight without one.
    r.el.classList.toggle("hands", !r.stop.hidden && !State.paused && !!handsOn(s, now));
  };

  /** How many rows are below what the list shows right now. */
  const updateMore = () => {
    // The line keeps its place while the list overflows (no jump when scrolled
    // to the end); only its button comes and goes.
    moreRow.hidden = !layout().more;
    const seen = list.scrollTop + list.clientHeight + 1;
    const below = list.clientHeight ? [...list.children].filter((row) => (row as HTMLElement).offsetTop - list.offsetTop + (row as HTMLElement).offsetHeight > seen).length : 0;
    moreCue.style.visibility = below ? "" : "hidden";
    if (below) moreText.textContent = t("ov.more", { n: below });
  };
  list.addEventListener("scroll", updateMore, { passive: true });
  moreCue.addEventListener("click", () => {
    const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    list.scrollBy({ top: Math.max(ROW_H, list.clientHeight - ROW_H), behavior: smooth ? "smooth" : "auto" });
  });

  return {
    el,
    // Onto whoever waits for the user.
    about: () => {
      const row = list.querySelector(".session-row.needs");
      return row && [row, row];
    },
    height: () => {
      // A card with all the room: the sessions are away.
      if (el.classList.contains("wide")) return HEADER_H + dock.el.offsetHeight + VIEW_PAD_BOTTOM;
      const { fixed, height } = layout();
      return Math.max(OVERVIEW_MIN_H, fixed + height);
    },
    sync() {
      const now = Date.now();
      pausedNote.hidden = !State.paused;
      // Few sessions are found by looking: the field is there when there are many, or somebody asks for it.
      const searching = !!search.value || find.contains(document.activeElement);
      find.hidden = State.sessions.length < SEARCH_FROM && !searching;
      dock.refresh();
      said.sync();
      planned.sync();
      const raw = search.value.trim();
      const query = searchForms(raw);
      results = State.sessions
        .filter((session) => !raw || matchesSearch(session, query))
        .sort(byNeed);

      const wanted: HTMLElement[] = [];
      const live = new Set<string>();
      // Somebody has had the list before their eyes: what changes in it is seen to change.
      const watched = State.mode === "expanded" && State.view === "overview" && now - lookedAt < 1_500 && !prefersReducedMotion() && !document.documentElement.dataset.still;
      lookedAt = State.mode === "expanded" && State.view === "overview" ? now : 0;
      const done: SessionRow[] = [];
      for (const s of results) {
        let r = rows.get(s.id);
        // A session that ended and came back under the same id is a new object.
        if (!r || r.session !== s) {
          r = makeRow(s);
          rows.set(s.id, r);
        }
        if (r.was && r.was !== s.state && s.state === "finished" && s.fresh) done.push(r);
        r.was = s.state;
        paintRow(r, now);
        live.add(s.id);
        wanted.push(r.el);
      }
      for (const id of [...rows.keys()]) {
        if (live.has(id)) continue;
        rows.delete(id);
        sizes.delete(id);
      }
      if (!results.length) {
        // An empty search with no session at all is not "no match".
        const text = raw ? t("ov.noMatches") : t("empty.hooked");
        if (empty.textContent !== text) empty.textContent = text;
        wanted.push(empty);
      }
      const current = [...list.children];
      if (current.length !== wanted.length || current.some((node, i) => node !== wanted[i])) {
        const focused = list.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
        const stood = watched ? new Map(current.map((node) => [node, (node as HTMLElement).offsetTop] as const)) : null;
        list.replaceChildren(...wanted);
        if (focused && document.activeElement !== focused) (focused.isConnected ? focused : rowButtons()[0] ?? search).focus();
        // A row that has another place comes up there, from the side it was on: sliding, they would run over one another.
        for (const node of wanted) {
          const by = Math.sign((stood?.get(node) ?? node.offsetTop) - node.offsetTop);
          if (by) node.animate([{ opacity: 0.15, transform: `translateY(${by * 7}px)` }, { opacity: 1, transform: "none" }], { duration: D.move, easing: EASE_OUT });
        }
      }
      if (watched) for (const r of done) actions.finished(r.head, r.session.accent);
      updateMore();
    },
    tick() {
      dock.refresh();
      said.sync();
      planned.sync();
      const now = (lookedAt = Date.now());
      lookAtList();
      for (const r of rows.values()) paintRow(r, now);
      updateMore();
    },
  };
}

// ── Session detail ────────────────────────────────────────────────────────────

/** The latest steps on the page while a turn runs; all that are kept are a press away. */
const NOW_ROWS = 4;
/** A longer name than this has the words on the button beside it give way. */
const SHORT_NAME = 10;
/** Things to look at first: more than a few would be another list nobody reads. */
const REVIEW_ROWS = 5;

/** A path's own part, for a line that has no room for all of it. */
const folderName = (cwd: string) => cwd.split(/[\\/]/).filter(Boolean).pop() ?? cwd;

function buildSession(actions: ViewActions): ViewHost {
  // Where every project has a head of its own, a press on it has another one chosen.
  const owlSlot = h("button", { type: "button", class: "detail-mini" });
  const heads = headPicker(() => State.notify());
  owlSlot.addEventListener("click", () => {
    const s = State.session(shownId);
    if (s) heads.toggle(s);
    State.notify();
  });
  const farMark = buildFarMark(12);
  const name = h("span", { class: "detail-name" });
  const no = h("span", { class: "session-no", hidden: true });
  const state = h("span", { class: "session-state" });
  const branch = h("span", { class: "branch", hidden: true });
  const tree = h("span", { class: "branch tree", hidden: true });
  const folder = h("span", { class: "detail-folder" });
  const terminal = h("span", { class: "detail-place" });
  const age = h("span", { class: "detail-age" });
  const meta = h("div", { class: "detail-meta" }, folder, tree, branch, terminal, age);
  // Its worktree, where Nobi made it: what is in there, and the way to give it back.
  const treeLine = buildWorktree(() => State.notify(), () => {});
  let treeOf = "";
  const paintTree = (s: Session) => {
    paintBranch(tree, s.tree?.name ?? "", s.cwd);
    paintBranch(branch, ownBranch(s));
    // Asked anew as each turn ends: something may have come of it. Once its work is merged it goes where the rest is tidied up.
    const now = s.tree && !s.far && s.over && !needsUser(s) && !finish.tidies ? `${s.cwd}|${s.lastEventAt}` : "";
    if (now === treeOf) return;
    treeOf = now;
    if (!now) return treeLine.show(null);
    void IslandBridge.worktreeOf(s.cwd).then((its) => { if (treeOf === now) treeLine.show(its); });
  };
  const nowSlot = h("div", { class: "detail-now", hidden: true });
  const answerSlot = h("div", { class: "detail-answer", hidden: true });
  const gaugeSlot = h("div", { class: "detail-gauges" });
  const result = buildResultCard(duration, (s) => actions.handOver(s.id), (id) => actions.showSession(id));
  const finish = buildFinish(actions, () => intoSight(() => finish.el));
  const reviewSlot = h("div", { class: "detail-review" });
  const changesSlot = h("div", { class: "detail-changes" });
  const deletesSlot = h("div", { class: "detail-deletes" });
  const openDiffs = new Set<string>();
  // Everything it did, for whoever asks: a press away, and folded again on another session's page.
  const stepsSaid = h("span", { class: "steps-said" });
  const stepsSlot = h("div", { class: "steps-all", id: "session-steps", hidden: true });
  const stepsBtn = h("button", { class: "steps-fold", type: "button", "aria-expanded": "false", "aria-controls": "session-steps" },
    h("span", { text: t("sd.steps") }), icon(ICON.chevron, 12), h("span", { class: "grow" }), stepsSaid);
  const steps = h("div", { class: "detail-steps" }, stepsBtn, stepsSlot);
  let stepsOpen = false;
  stepsBtn.addEventListener("click", () => {
    stepsOpen = !stepsOpen;
    State.notify();
    if (stepsOpen) intoSight(() => steps);
  });
  /** Brings a part of the page to its top, once it is drawn. */
  const intoSight = (find: () => Element | undefined) => window.setTimeout(() => {
    find()?.scrollIntoView({ block: "start", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, 60);
  const goText = h("span", { text: t("sd.goto") });
  const goBtn = h("button", { class: "btn btn-small", "aria-label": t("sd.goto") }, icon(ICON.window, 13), goText);
  const folderBtn = h("button", { class: "btn btn-small btn-ghost", "aria-label": t("sd.folder") }, icon(ICON.folder, 13));
  const newBtn = h(
    "button",
    { class: "btn btn-small btn-ghost", title: t("sd.newSessionTitle"), "aria-label": t("sd.newSessionTitle") },
    icon(ICON.plus, 13),
  );
  const forgetBtn = h("button", { class: "btn btn-small btn-ghost", title: t("sd.forget"), "aria-label": t("sd.forget") }, icon(ICON.trash, 13));
  const stopWord = h("span");
  const stopBtn = h("button", { class: "btn btn-small btn-stop", type: "button" }, icon(ICON.stop, 11), stopWord);
  const tell = buildTell(actions);
  const made = buildMade(actions);
  const alerts = buildAlerts(actions);
  const left = buildLeftList(actions, duration);
  // It stands still until somebody answers it, here or in a window of its own, or a plan's limit is over: what it is, and the way there.
  const asksClock = h("span", { class: "asks-clock", "aria-hidden": "true" }, icon(ICON.clock, 16));
  const asksTitle = h("strong", { class: "asks-title" });
  const asksWhat = h("p", { class: "asks-what" });
  const asksGo = h("button", { class: "btn btn-small btn-key", type: "button", text: t("sd.goto") });
  const asksSlot = h("div", { class: "detail-asks", role: "status", hidden: true }, asksClock, h("div", { class: "asks-text" }, asksTitle, asksWhat), asksGo);
  asksGo.addEventListener("click", () => shownId && actions.focusSession(shownId));
  const el = h(
    "div",
    { class: "view view-session" },
    h(
      "div",
      { class: "detail-head" },
      h("button", { class: "icon-btn", title: t("sd.back"), onclick: () => actions.back() }, icon(ICON.back)),
      owlSlot,
      farMark.el,
      name,
      no,
      state,
      h("span", { class: "grow" }),
      stopBtn,
      goBtn,
      folderBtn,
      newBtn,
      forgetBtn,
    ),
    heads.el,
    meta,
    // Does it need me, what does it do or what came of it, what did it change; the rest below, and more quietly.
    asksSlot,
    alerts.el,
    nowSlot,
    answerSlot,
    made.el,
    reviewSlot,
    result.el,
    finish.el,
    treeLine.el,
    tell.el,
    left.el,
    deletesSlot,
    gaugeSlot,
    changesSlot,
    steps,
  );
  const paintAge = (s: Session) => {
    const text = duration(Date.now() - s.startedAt);
    if (age.textContent === text) return;
    age.textContent = text;
    age.title = t("sd.started", { d: text });
  };
  /** The end of the page fades while there is more of it below. */
  const paintEnd = () => el.classList.toggle("fade-end", el.scrollHeight - el.clientHeight - el.scrollTop > 2);
  el.addEventListener("scroll", paintEnd, { passive: true });
  /** Opens a file's edits and brings them into view. */
  const showEdits = (file: string) => {
    openDiffs.add(file);
    State.notify();
    intoSight(() => [...changesSlot.querySelectorAll<HTMLElement>(".change-line")].find((x) => x.dataset.file === file));
  };
  const paintState = (s: Session) => {
    const now = Date.now();
    // What it left running stands below.
    const label = s.state === "finished" && !State.paused && !isStale(s, now) ? t("state.finished") : sessionLabel(s, now);
    if (state.textContent !== label) state.textContent = label;
    // Not watched, or long silent: the colour of what it last did would say more than is known.
    const cls = `session-state ${State.paused || isStale(s, now) || isDown(s.far) ? "st-unknown" : `st-${s.state}`}`;
    if (state.className !== cls) state.className = cls;
  };
  let shownId = "";
  let key = "";
  /** The answer on the page; drawn once, not with every step. */
  let shownAnswer: Session["answer"] | string = null;
  let shownTurn: Session["lastTurn"] = null;
  const paintAnswer = (s: Session) => {
    // A turn that failed says why, whole: what went wrong is why the page was opened. A plan's limit has its own card.
    const answer = s.limit ? null : s.failure ?? s.answer;
    if (answer === shownAnswer && s.lastTurn === shownTurn) return;
    shownAnswer = answer;
    shownTurn = s.lastTurn;
    answerSlot.hidden = !answer;
    answerSlot.classList.toggle("failed", !!s.failure);
    if (!answer) return answerSlot.replaceChildren();
    const { text, cut } = typeof answer === "string" ? { text: answer, cut: false } : answer;
    const title = t(s.failure ? "sd.failed" : "sd.answer");
    const said = h("span", { class: "answer-said", role: "status" });
    const copy = h("button", { class: "btn btn-small btn-ghost", type: "button", title: t("sd.copyTitle") }, icon(ICON.copy, 12), ` ${t("as.copy")}`);
    copy.addEventListener("click", () => {
      void navigator.clipboard.writeText(text).then(
        () => (said.textContent = t("sd.copied")),
        () => (said.textContent = t("as.failed")),
      );
    });
    const body = h("div", { class: "answer-body", tabindex: "0", role: "region", "aria-label": title }, planView(text));
    if (cut) body.append(h("p", { class: "answer-cut", text: t("sd.answerCut") }));
    // A turn that came to nothing is started again from here, where Nobi can write to its agent.
    const again = s.failure && canTell(s) ? h("button", { class: "btn btn-small", type: "button", text: t("sd.again"), title: t("sd.againTitle") }) : null;
    again?.addEventListener("click", () => {
      again.disabled = true;
      void actions.tell(s.id, t("sd.againText")).then((went) => { again.disabled = went; });
    });
    // What it was asked stands over what it said to that.
    const asked = !s.failure && s.prompt ? askedLine(s.prompt) : h("span", { class: "turn-title", text: title });
    const chips = s.lastTurn ? h("div", { class: "answer-turn" }, ...turnChips(s.lastTurn)) : null;
    answerSlot.replaceChildren(h("div", { class: "answer-head" }, asked, h("span", { class: "grow" }), said, copy, again), body, ...(chips ? [chips] : []));
  };

  /** While a turn runs: what it was asked, and what it is at, the latest first. */
  const paintNow = (s: Session) => {
    const asked = oneLine(s.prompt);
    const isAsked = (step: Step) => !!asked && step.text === `» ${asked}`;
    // While it asks somewhere else its question stands above, and nothing goes on.
    const asks = s.state === "elsewhere";
    const steps = asks ? s.steps.slice(0, -1) : s.steps;
    const rows = steps.filter((step) => step.t >= s.turn.at && !isAsked(step)).slice(-NOW_ROWS);
    // It has only just begun: that it thinks is all there is to see.
    if (!s.over && !asks && !rows.length) rows.push({ t: s.stateSince, text: stateLabel(s) });
    const shown = !shownAnswer && (s.over || asks ? rows.length > 1 || (asks && !!asked) : true);
    nowSlot.hidden = !shown;
    if (!shown) return nowSlot.replaceChildren();
    nowSlot.replaceChildren(...(asked ? [h("p", { class: "now-asked", title: s.prompt, text: asked })] : []), stepList(rows, !s.over && !asks && !State.paused));
  };

  const paintStop = (s: Session) => {
    stopBtn.hidden = !canStopNow(s);
    // The two of them leave no room for the session's name, and a long one needs it.
    goText.hidden = !stopBtn.hidden || plainName(s).length > SHORT_NAME;
    goBtn.classList.toggle("btn-ghost", goText.hidden);
    stopBtn.disabled = s.stopping;
    const text = t(s.stopping ? "stop.going" : "stop.one");
    if (stopWord.textContent !== text) stopWord.textContent = text;
    stopBtn.title = s.stopping ? t("stop.goingTitle", { agent: agentName(s) }) : t("stop.oneTitle", { agent: agentName(s) });
  };
  stopBtn.addEventListener("click", () => shownId && actions.stop(shownId));
  goBtn.addEventListener("click", () => shownId && actions.focusSession(shownId));
  folderBtn.addEventListener("click", () => {
    const s = State.session(shownId);
    if (s?.cwd) actions.openFolder(s.cwd);
  });
  forgetBtn.addEventListener("click", () => shownId && actions.forgetSession(shownId));
  // Another agent in the same project, and in its own folder where this one is in a worktree.
  newBtn.addEventListener("click", () => {
    const s = State.session(shownId);
    actions.newSession(s?.cwd ? atHome(s.cwd) : undefined, startable(s?.agent ?? "")?.id);
  });

  // Esc goes back, as it does from the assistant. Wherever the focus is on the
  // page (a click on the view leaves it on the body); a later relocalised copy
  // of this view has its own listener, and this one goes quiet with its element.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || !el.isConnected) return;
    if (State.mode !== "expanded" || State.view !== "session") return;
    if ((e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
    e.preventDefault();
    actions.back();
  });

  return {
    el,
    // Measured, like the approval card: meters, changed files and an open diff
    // all add height. The view is as tall as what it holds, up to the panel's
    // cap (style.css), where it scrolls; it never stretches to the island, so
    // measuring it can never feed the island's own height back.
    height: () => Math.max(170, HEADER_H + el.offsetHeight + VIEW_GAP),
    // What it asks, else what it is at or said.
    about() {
      const card = [asksSlot, nowSlot, answerSlot].find((slot) => !slot.hidden);
      return card ? [card, card] : null;
    },
    sync() {
      const s = State.detailId ? State.session(State.detailId) : undefined;
      if (!s) return;
      const now = Date.now();
      if (s.id !== shownId) {
        shownId = s.id;
        owlSlot.replaceChildren(mini(s, 28));
        heads.shut();
        openDiffs.clear();
        stepsOpen = false;
        el.scrollTop = 0;
        key = "";
      }
      lookAtPage(s);
      owlSlot.disabled = !State.settings.projectHeads;
      owlSlot.title = owlSlot.disabled ? "" : t("sd.head");
      if (owlSlot.disabled) owlSlot.removeAttribute("aria-label");
      else owlSlot.setAttribute("aria-label", t("sd.head"));
      owlSlot.setAttribute("aria-expanded", String(heads.open));
      if (owlSlot.disabled && heads.open) heads.shut();
      farMark.paint(s.far, isDown(s.far));
      paintName(name, no, s);
      // Short enough to stand whole, and to take no more room than it needs.
      name.classList.toggle("short", plainName(s).length < 7);
      paintState(s);
      goBtn.style.display = s.parents.length ? "" : "none";
      newBtn.style.display = s.cwd && !s.far && startable(s.agent) ? "" : "none";
      paintAnswer(s);
      paintStop(s);
      const asked = State.paused ? null : asksYou(s);
      const asks = (s.state === "elsewhere" || !!asked) && !State.paused;
      const stands = !!s.limit && !State.paused;
      // The box stands right under what it asks (session.css): by its place on the page alone, or the words being written would lose it.
      el.classList.toggle("asked", !!asked && canTell(s));
      asksSlot.hidden = !asks && !stands;
      // It goes on by itself: nobody has to do anything.
      asksSlot.classList.toggle("is-calm", stands && !asks && s.limit!.goesOn);
      asksClock.hidden = !stands;
      if (asks || stands) {
        // The head says already that it asks: here stands what.
        asksTitle.hidden = !!asked;
        asksTitle.textContent = stateLabel(s);
        const what = s.limit ? stopText(s.limit, now) : asked ?? State.lastStep(s);
        if (asksWhat.textContent !== what) asksWhat.textContent = what;
        asksWhat.hidden = !what;
        asksWhat.title = s.limit ? s.failure ?? "" : asked ?? s.steps[s.steps.length - 1]?.title ?? what;
        asksGo.hidden = !asks || !!asked || !s.parents.length;
      }
      // One way there is enough.
      if (asks && !asked) goBtn.style.display = "none";
      alerts.sync(s);
      const card = result.sync(s) ? s.result!.turned! : null;
      finish.sync(s);
      tell.sync(s);
      made.sync(s);
      left.sync(s.id, leftOf(s));
      paintTree(s);
      goBtn.title = s.terminal ? t("sd.gotoTitle", { terminal: s.terminal }) : t("sd.gotoTitleAny");
      folderBtn.title = s.cwd || t("sd.folder");
      folderBtn.style.display = s.cwd && !s.far ? "" : "none";
      // Of one on another machine the whole of it: a folder here may be called the same.
      const where = s.far ? s.cwd : folderName(atHome(s.cwd));
      folder.textContent = where;
      folder.title = s.cwd;
      // A session that goes by its folder's name says so already ("Codex · shop").
      folder.hidden = !where || where === plainName(s).split(" · ").pop();
      terminal.textContent = s.terminal;
      terminal.hidden = !s.terminal;

      const way = s.over && !s.before && !State.paused ? s.compacts : null;
      // Every step's text is in the key: an earlier one can change too (an answer
      // that turned out undelivered).
      const next = JSON.stringify([
        s.id, s.steps.map((step) => step.text), s.steps[s.steps.length - 1]?.t, stepsOpen, s.state, s.over, s.prompt, State.paused, way, s.approved, s.denied, s.automatic, s.unasked, s.subagents.size,
        s.usage?.at, s.usage?.context, State.limitsOf(s)?.at, s.changes[0]?.t, [...openDiffs], s.lastTurn && turnLine(s.lastTurn), !shownAnswer,
        s.deletes.map((d) => d.id + d.state + d.left), card?.print, card?.files.length,
      ]);
      if (next === key) return paintEnd();
      key = next;
      paintAge(s);
      paintNow(s);
      // The files of a turn that is over are on its card, from what git says; the list is for the rest of the session.
      const listed = card && s.changes.every((c) => inTurn(card, c.file)) ? [] : s.changes;
      const notes = notesOf(s);
      reviewSlot.replaceChildren(...(notes.length ? [reviewList(notes.slice(0, REVIEW_ROWS), (file) => showEdits(file))] : []));
      const usage = gauges(s.usage, State.limitsOf(s), way, () => actions.compact(s.id));
      refocus(gaugeSlot, usage ? [usage] : []);
      changesSlot.replaceChildren(
        ...(listed.length
          ? [
              h("div", { class: "detail-sub", text: t("ch.title", { n: s.changes.length + s.olderChanges.files.size }) }),
              changeList(s.changes, openDiffs, (file) => {
                if (openDiffs.has(file)) openDiffs.delete(file);
                else openDiffs.add(file);
                State.notify();
              }),
            ]
          : []),
      );
      refocus(deletesSlot, deleteList(s.deletes, (id) => actions.takeBack(s.id, id)));
      // What became of its requests, and who works for it: seldom asked, and with the steps they belong to.
      stepsSaid.textContent = [
        s.subagents.size ? t("sd.subagents", { n: s.subagents.size }) : null,
        s.approved ? t("sd.allowed", { n: s.approved }) : null,
        s.denied ? t("sd.denied", { n: s.denied }) : null,
        s.automatic ? t("sd.auto", { n: s.automatic }) : null,
        s.unasked ? t("sd.unasked", { n: s.unasked }) : null,
      ].filter(Boolean).join(" · ");
      steps.hidden = !s.steps.length;
      stepsBtn.setAttribute("aria-expanded", String(stepsOpen));
      stepsSlot.hidden = !stepsOpen;
      stepsSlot.replaceChildren(...(stepsOpen ? [stepList(s.steps, false)] : []));
      paintEnd();
    },
    tick() {
      const session = State.session(shownId);
      if (!session) return;
      paintState(session);
      state.title = t("ov.lastEvent", { age: ago(Date.now() - session.lastEventAt) });
      paintAge(session);
      left.tick(Date.now());
      result.tick();
      if (!result.el.hidden) lookAtResult(session);
      finish.tick();
      lookAtPage(session);
      // The time it speaks of may have come.
      const what = session.limit && !State.paused ? stopText(session.limit, Date.now()) : null;
      if (what !== null && asksWhat.textContent !== what) asksWhat.textContent = what;
    },
  };
}

/** Whether a file is among those a turn has changed: a session names it by its whole path, git from the folder's top. */
const inTurn = (turned: Turned, file: string): boolean => {
  const name = file.replaceAll("\\", "/").toLowerCase();
  return turned.files.some((one) => name === one.file.toLowerCase() || name.endsWith(`/${one.file.toLowerCase()}`));
};

/** What deserves a look in what a session changed. Of its last turn by all that is another in its folder, however it got there. */
function notesOf(s: Session): ReviewNote[] {
  const said = reviewOf(s.changes, s.olderChanges);
  const turned = hasResult(s) ? s.result!.turned! : null;
  if (!turned?.files.length) return said;
  const own = turnNotes(turned);
  return [...own, ...said.filter((note) => !own.some((one) => one.kind === note.kind && inTurn({ ...turned, files: turned.files.filter((f) => f.file === one.file) }, note.file)))];
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** What the user asked, over what came of it. */
function askedLine(prompt: string): HTMLElement {
  return h("span", { class: "turn-asked", title: prompt, text: oneLine(prompt) });
}

/** What a turn came to, each number a thing of its own; lines that came and went in their colours. */
function turnChips(sum: NonNullable<Session["lastTurn"]>): HTMLElement[] {
  return turnParts(sum).map((text) => {
    const lines = /^\+(\d+) \u2212(\d+)$/.exec(text);
    if (!lines) return h("span", { class: "turn-chip", text });
    const [, added, removed] = lines;
    return h("span", { class: "turn-chip" },
      Number(added) ? h("span", { class: "change-add", text: `+${added}` }) : null, Number(removed) ? h("span", { class: "change-del", text: `\u2212${removed}` }) : null);
  });
}

/** What the session's commands deleted, each with its way back. */
function deleteList(deletes: SessionDelete[], takeBack: (id: string) => void): HTMLElement[] {
  if (!deletes.length) return [];
  const rows = deletes.map((d) => {
    const name = h("span", { class: "delete-name", title: d.command });
    appendRevealed(name, d.name);
    const said =
      d.state === "back" ? t("undo.back", { n: d.back })
      : d.state === "part" ? t("undo.part", { back: d.back, n: d.left })
      : d.state === "gone" ? t("undo.gone")
      : d.state === "failed" ? t("undo.failed")
      : t(d.changes ? "undo.changes" : "turn.files", { n: d.files });
    const again = d.state === "kept" || d.state === "asked" || d.state === "part" || d.state === "failed";
    return h(
      "div",
      { class: `delete-row is-${d.state}` },
      name,
      h("span", { class: "delete-said", role: "status", text: said }),
      h("span", { class: "grow" }),
      again
        ? h(
            "button",
            {
              class: "btn btn-small",
              type: "button",
              "data-key": d.id,
              disabled: d.state === "asked",
              title: t("undo.takeTitle"),
              onclick: () => takeBack(d.id),
            },
            icon(ICON.undo, 12),
            ` ${t("undo.take")}`,
          )
        : null,
    );
  });
  return [h("div", { class: "detail-sub", text: t("undo.title") }), h("div", { class: "deletes" }, ...rows)];
}

// ── Empty ─────────────────────────────────────────────────────────────────────

function buildEmpty(actions: ViewActions): ViewHost {
  const hint = h("span");
  // Whoever has only just met Nobi finds the setup there, and nothing else yet.
  const setup = h("button", { class: "btn btn-primary", text: t("empty.install"), onclick: () => actions.openSettings(First.isNew ? "hosgeldin" : "ajanlar") });
  const start = h(
    "button",
    { class: "btn btn-small btn-ghost", onclick: () => actions.newSession() },
    icon(ICON.plus, 13),
    ` ${t("as.tabStart")}`,
  );
  const resume = h("button", { class: "btn btn-small empty-resume", type: "button", text: t("hdr.resume"), onclick: () => actions.togglePause() });
  const dock = buildDock("empty", {
    openSettings: actions.openSettings, showSession: actions.showSession, react: actions.react, checkQuiet: () => actions.refreshQuiet(),
  });
  const title = h("h2", { class: "empty-title" });
  // Violet, as the drill is: once, in the first week (core/first.ts).
  const drill = h(
    "button",
    {
      class: "empty-drill", type: "button", hidden: true,
      onclick: () => {
        First.note("drill");
        actions.openSettings("guvenlik/drill");
      },
    },
    h("strong", { text: t("first.drill") }),
    h("span", { text: t("first.drillText") }),
    icon(ICON.forward, 12),
  );
  const status = h("div", { class: "empty-status" }, title, h("div", { class: "empty-line" }, hint, setup, resume, start), drill);
  const said = buildSaidRows(actions);
  const planned = buildPlannedRows(actions, false);
  const el = h("div", { class: "view view-empty" }, status, planned.el, said.el, dock.el);
  // In the mascot's own words, once they are read.
  learnLines(() => sync());
  function sync() {
    dock.refresh();
    said.sync();
    planned.sync();
    const { hooked, outOfReach, paused, settings } = State;
    title.textContent = outOfReach?.says ?? (paused ? t("cp.paused") : quip("head", settings.mascotTheme) || t("empty.title"));
    // Whoever has Nobi for the day and not for agents isn't asked for one.
    const personal = !hooked && !outOfReach && settings.purpose === "personal";
    hint.textContent = outOfReach?.why ?? ((paused && hooked) || personal ? "" : t(!hooked ? "empty.unhooked" : First.isNew ? "first.next" : "empty.hooked"));
    hint.hidden = !hint.textContent;
    // One thing at a time: with no agent connected that comes first.
    drill.hidden = !!outOfReach || !hooked || paused || !First.offersDrill();
    First.shows(drill.hidden ? null : "drill");
    setup.style.display = hooked || outOfReach || personal ? "none" : "";
    // A session started from here shows up only through the hooks.
    start.style.display = hooked && !outOfReach && !paused ? "" : "none";
    resume.style.display = paused && !outOfReach ? "" : "none";
  }
  return {
    el,
    height: () => Math.max(180, HEADER_H + el.offsetHeight + VIEW_GAP),
    tick() {
      dock.refresh();
      said.sync();
      planned.sync();
    },
    sync,
  };
}

// ── Approval card ─────────────────────────────────────────────────────────────

/**
 * How long a card — or a control on it that has just moved — ignores presses,
 * so a click meant for what was there before never lands on it. Rust
 * refuses an allow within 350 ms of the card coming up, and takes no press that
 * began within this time as a click (pipe.rs `ARMED_AFTER`, the same 400 ms:
 * keep them together), so a press the card ignored backs nothing later.
 */
const ARM_MS = 400;
/** A decision is on its way to Rust: the card takes no second one meanwhile. */
const SENDING_MS = 1500;
/**
 * How far past Allow's edge a held press may stray before the hold lets go —
 * the slack Rust gives a press on the button's very edge (pipe.rs ANCHOR_SLACK).
 */
const HOLD_SLACK = 4;
/** The card's tallest: the island's cap (layout.ts) less the header and that gap. */
const CARD_MAX_H = CARD_H - HEADER_H - VIEW_GAP;
/** The strip at the bottom of the card's body that its fade takes (style.css, .fade-end). */
const BODY_CUE_ROOM = 40;
/**
 * The least a file's content or a plan keeps (about four lines) when the card is
 * short of room: it gives way so the findings and the note below it stay in
 * view. The command itself keeps its full height.
 */
const MIN_BOX_H = 72;
/** What the card never gives up to the list of other requests under it: its headline and this much of the command. */
const COMMAND_SEEN_H = 44;
/** The end of a box with more below fades out (style.css, .fade-end): what must be read stands above it. */
const FADE_H = 40;
/** An answer is only taken for a command of which at least this much is on screen: a line of it. */
const LINE_SEEN_H = 15;
/** The longest reason of an agent's that is shown; the whole of it is in the tooltip. */
const WHY_CHARS = 220;

/** The target as its box shows it, with every finding's excerpt marked in its level's colour. */
function highlighted(risk: RiskAssessment, shown: Shown): DocumentFragment {
  const text = shown.text;
  const out = document.createDocumentFragment();
  let i = 0;
  for (const m of findingMarks(risk.target, risk.findings, shown.map)) {
    appendRevealed(out, text.slice(i, m.start));
    const mark = h("mark", { class: `lvl-${m.level}`, "data-finding": m.finding });
    appendRevealed(mark, text.slice(m.start, m.end));
    out.appendChild(mark);
    i = m.end;
  }
  appendRevealed(out, text.slice(i));
  return out;
}

function kindTitle(kind: RiskAssessment["kind"]): string {
  return t(`ap.kind.${kind}`);
}

function holdFor(level: RiskLevel): number {
  return level === "critical" ? State.settings.holdCriticalMs : State.settings.holdMs;
}

/** `mcp__server__tool` → which server, which tool. */
function mcpParts(tool: string): { server: string; name: string } | null {
  if (!tool.startsWith("mcp__")) return null;
  const rest = tool.slice(5);
  const cut = rest.indexOf("__");
  return cut < 0 ? { server: rest, name: "" } : { server: rest.slice(0, cut), name: rest.slice(cut + 2) };
}

/**
 * A MultiEdit's edits one by one, when Rust sends them apart (`risk.edits`);
 * otherwise the card shows `preview` / `previewBefore`. An entry that is not a
 * pair of strings is left out rather than trusted.
 */
function editsOf(risk: RiskAssessment): NonNullable<RiskAssessment["edits"]> {
  if (!Array.isArray(risk.edits)) return [];
  return risk.edits.filter((e) => !!e && typeof e.after === "string" && typeof e.before === "string");
}

/** Messages the island raises when Rust or the hotkey refuses something on the card. */
const REFUSALS = ["fl.holdRequired", "fl.hotkeyLowOnly", "fl.noHotkey", "fl.answerOnCard"] as const;

/** Agents that go on after a deny, whatever it says (agents.rs `can_stop`). */
export const GO_ON = [
  "Codex", "Cursor", "Qwen", "Hermes", "Cline", "CodeBuddy", "ZCode", "Kimi", "Vibe", "Command Code", "Goose", "MiniMax", "Deep Agents", "Qoder",
  "Kiro", "Devin", "Droid", "Auggie", "Crush", "Junie", "Trae",
];

/** Whether "Deny and stop" can stop the agent that asked. */
export function canStop(a: Approval | null): boolean {
  return !!a && !GO_ON.includes(State.session(a.sessionId)?.agent ?? "");
}

/** When each waiting request arrived: the pager's order (the queue itself is reordered by it). */
const arrival = new WeakMap<Approval, number>();
let arrivals = 0;

function inArrivalOrder(): Approval[] {
  for (const a of State.approvals) if (!arrival.has(a)) arrival.set(a, arrivals++);
  return [...State.approvals].sort((x, y) => arrival.get(x)! - arrival.get(y)!);
}

/**
 * What one batch click may allow: the requests low by every count, in the
 * order they arrived, so the tray's list stays put while the cards are paged.
 */
function batchable(): Approval[] {
  const low = new Set(State.lowApprovals);
  return inArrivalOrder().filter((a) => low.has(a));
}

/**
 * Brings a waiting request to the front without answering anything. The
 * card, the hotkeys and the mascot all follow the front of the queue, so the
 * deny shortcut always denies what is on screen.
 */
function bringToFront(id: string) {
  const a = State.approvals.find((x) => x.requestId === id);
  if (!a || a === State.approvals[0]) return;
  inArrivalOrder();
  State.approvals = [a, ...State.approvals.filter((x) => x !== a)];
  State.notify();
}

/** What a button says that lets something run on another machine: on which. A long name is cut, never the word before it. */
const sayOn = (says: HTMLElement, text: string, far: Far | null): void =>
  says.replaceChildren(text, ...(far ? [h("span", { class: "on-far", text: ` · ${far.name}` })] : []));

/**
 * A box that scrolls fades out at its end while part of it is below, and an arrow stands in the fade: nothing to press,
 * so nothing it could lie on. Not where another one stands in that spot (`covered`): of a box inside the card's body
 * whose end is where the body's own fade is, one arrow is enough.
 */
function scrollCue(box: HTMLElement, covered?: () => boolean): { el: HTMLElement; update(): void } {
  const cue = h("span", { class: "more-cue", "aria-hidden": "true" }, icon(ICON.chevron, 16));
  cue.hidden = true;
  const update = () => {
    const below = box.scrollHeight - box.clientHeight - box.scrollTop > 2;
    cue.hidden = !below || !!covered?.();
    box.classList.toggle("fade-end", below);
    // Rounded at sizes other than 100 %, it can be a pixel longer than its place: that needs no bar.
    box.classList.toggle("whole", box.scrollHeight - box.clientHeight <= 2);
  };
  box.addEventListener("scroll", update, { passive: true });
  return { el: cue, update };
}

function buildApproval(actions: ViewActions): ViewHost {
  // ── Head: the level, who asks for which tool, the queue and the countdown ──
  // The level is in the word, in the colour and in how many lamps are lit: each is enough alone.
  const chipText = h("span");
  const chip = h(
    "span",
    { class: "risk-chip" },
    h("span", { class: "risk-lamps", "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i")),
    chipText,
  );
  const whoName = h("span", { class: "appr-name" });
  const whoTool = h("span", { class: "appr-tool" });
  const who = h("span", { class: "appr-who" }, whoName, whoTool);
  /** Where it would run, if not here. */
  const where = buildFarMark(12);
  const prevBtn = h("button", { class: "pager-btn", type: "button", title: t("ap.prev"), "aria-label": t("ap.prev") }, icon(ICON.back, 12));
  const nextBtn = h("button", { class: "pager-btn", type: "button", title: t("ap.next"), "aria-label": t("ap.next") }, icon(ICON.forward, 12));
  const pagePos = h("span", { class: "pager-pos" });
  const pager = h("span", { class: "appr-pager" }, prevBtn, pagePos, nextBtn);
  const timeLeft = h("span");
  const timer = h("span", { class: "appr-timer" }, h("span", { class: "timer-ring", "aria-hidden": "true" }), timeLeft);
  const head = h("div", { class: "appr-head", tabindex: -1, "data-keys-first": "" }, chip, where.el, who, pager, timer);
  // A riskier request waits behind this card: said in words, with one button
  // that opens it. It only turns the page — nothing is answered by it.
  const jumpText = h("span", { class: "appr-jump-text" });
  const jumpLabel = h("span");
  const jumpBtn = h("button", { class: "appr-jump-btn", type: "button" }, jumpLabel, icon(ICON.forward, 12));
  const jumpRow = h("div", { class: "appr-jump", hidden: true }, icon(ICON.alert, 13), jumpText, jumpBtn);
  /** The request the button was painted for: a click opens that one or nothing. */
  let jumpTarget: string | null = null;
  let jumpKey = "";

  // ── Above the body: the click-guard warning, and a request that came cut ──
  const warning = h("div", { class: "appr-warning", role: "alert" });
  let warningText = "";
  // Names where the whole request can be read: set per card in render().
  const cutText = h("span", { text: t("ap.cutBanner") });
  /** Nobody made this one: said over all the rest, in the drill's violet. */
  const practice = h(
    "div",
    { class: "appr-practice", role: "note", hidden: true },
    h("strong", { text: t("first.practice") }),
    h("span", { text: t("first.looks") }),
  );
  const cutBanner = h("div", { class: "appr-cut", role: "alert" }, icon(ICON.alert, 14), cutText);

  // ── Body: what is being asked; it scrolls when it is taller than the panel ─
  /** What matters most about it, in a sentence: the worst that was found, or what is asked for. */
  const headline = h("h2", { class: "appr-title" });
  /** What for, in the agent's words, or what the user last asked it: somebody's word, never Nobi's. */
  const why = h("p", { class: "appr-why", hidden: true });
  const heard = heardRow();
  const ruleNote = h("div", { class: "appr-rule" });
  /** What stands beside the request: somebody's words, and what a rule or a project's trust says to it. */
  const notes = h("div", { class: "appr-notes" }, why, heard.el, ruleNote);
  /** What a delete can be taken back from, or that it can't (undo.rs). */
  const undoNote = h("div", { class: "appr-undo", hidden: true });
  const project = h("span", { class: "appr-project" });
  const kind = h("span", { class: "appr-kind" });
  /** Lines an edit adds and takes away. */
  const counts = h("span", { class: "appr-counts", hidden: true });
  /**
   * A box inside the body whose end is where the body's own arrow stands (or below it): that one speaks for both.
   * Scrolling the body down brings the box's own back.
   */
  const underBodyCue = (box: HTMLElement) => () =>
    !bodyCue.el.hidden && box.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom - BODY_CUE_ROOM;
  const target = h("pre", { class: "appr-target" });
  const targetCue = scrollCue(target, underBodyCue(target));
  const preview = h("pre", { class: "appr-preview" });
  const previewCue = scrollCue(preview, underBodyCue(preview));
  const previewBox = h("div", { class: "appr-box appr-preview-box" }, preview, previewCue.el);
  const findings = h("ul", { class: "appr-findings" });
  // Another session changed the same file a moment ago (file-overlap.ts):
  // said under the path, with that session's last diff one click away. It
  // informs only — no level, rule or decision reads it.
  const overlapText = h("span", { class: "overlap-text" });
  const overlapPath = h("div", { class: "overlap-path" });
  const overlapPanel = h("div", { class: "overlap-panel", id: "appr-overlap-panel", hidden: true });
  const overlapToggle = h("button", {
    class: "overlap-toggle",
    type: "button",
    "aria-expanded": "false",
    "aria-controls": "appr-overlap-panel",
  });
  const overlapNote = h(
    "div",
    { class: "appr-overlap", role: "note", hidden: true },
    h("div", { class: "overlap-line" }, icon(ICON.info, 13), overlapText),
    overlapPath,
    h("div", { class: "overlap-scope", text: t("ap.overlapScope") }),
    overlapToggle,
    overlapPanel,
  );
  const nowLabel = h("div", { class: "overlap-label", text: t("ap.overlapNow"), hidden: true });
  /** Which change the notice is about (session, time, how many more); "" for none. */
  let overlapKey = "";
  let overlapAt = 0;
  let overlapOpen = false;
  const standard = h(
    "div",
    { class: "appr-standard" },
    headline,
    notes,
    h("div", { class: "appr-box appr-cmd" }, h("div", { class: "appr-cmd-head" }, kind, project, counts), target, targetCue.el),
    overlapNote,
    nowLabel,
    previewBox,
    findings,
    undoNote,
  );
  // Claude's questions and plans: their own body and buttons on the same card.
  const special = h("div", { class: "appr-special" });
  const body = h("div", { class: "appr-body" }, standard, special);
  const bodyCue = scrollCue(body);
  const scroller = h("div", { class: "appr-scroll" }, body, bodyCue.el);
  /** Scrolls the card's body, and nothing around it, to show `block` near its top. */
  const revealInBody = (block: HTMLElement) => {
    const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const top = body.scrollTop + block.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
    body.scrollTo({ top: Math.max(0, top), behavior: smooth ? "smooth" : "auto" });
  };
  /** On a question card the arrow is lit while a question without an answer is below. */
  const paintBodyCue = () => {
    const open = shown?.kind === "question" ? form?.progress().open : null;
    const below = !!open && open.getBoundingClientRect().top > body.getBoundingClientRect().bottom - BODY_CUE_ROOM;
    bodyCue.el.classList.toggle("asks", below);
  };
  body.addEventListener("scroll", () => paintBodyCue(), { passive: true });
  let planBox: HTMLElement | null = null;
  let planCue: ReturnType<typeof scrollCue> | null = null;
  let planText = "";
  /** Where the shown card goes when the island does not decide it (`handBackTo`). */
  let place: HandBackPlace = "terminal";
  // The body moving decides again which of the cues inside it may show.
  body.addEventListener(
    "scroll",
    () => {
      targetCue.update();
      previewCue.update();
      planCue?.update();
    },
    { passive: true },
  );
  /**
   * Answers being written on a question or a plan card, kept while another
   * request is paged to and back; dropped with the request.
   */
  const forms = new Map<string, QuestionForm>();
  const planNotes = new Map<string, string>();
  /** The boxes' heights from the stylesheet, and whether new content needs them again. */
  // Weak: a plan's box is made anew for every plan shown, and the old one
  // must be free to go with its DOM.
  const baseHeight = new WeakMap<HTMLElement, number>();
  let refit = true;

  // ── Foot: the hints, or why something did not go through; the session grant
  const status = h("div", { class: "appr-status", role: "status", "aria-live": "polite" });
  // Not a <label>: its pass-on click would be a second click the guard below
  // would have to tell apart. The text toggles the box itself.
  const rememberText = h("span", { id: "appr-remember-text" });
  const remember = h("input", { type: "checkbox", class: "check", "aria-labelledby": "appr-remember-text" }) as HTMLInputElement;
  const rememberRow = h("div", { class: "appr-remember", "data-decision": "modifier" }, remember, rememberText);
  const foot = h("div", { class: "appr-foot" }, rememberRow, status);

  // ── The decisions ────────────────────────────────────────────────────────────
  const holdFill = h("span", { class: "hold-fill" });
  const holdEdge = h("i", { class: "hold-edge" });
  const allowLabel = h("span", { class: "hold-label btn-says" });
  const allowBtn = h("button", { class: "btn btn-allow", type: "button", "data-decision": "allow" }, holdFill, holdEdge, allowLabel);
  /** What a yes says of itself, over the button it was given with. */
  const done = h("span", { class: "answer-done" });
  const denyBtn = h("button", { class: "btn btn-deny split-main", type: "button", text: t("ap.deny"), "data-decision": "deny" });
  const denyMore = h(
    "button",
    {
      class: "btn btn-deny split-more", type: "button", title: t("ap.denyMore"), "aria-label": t("ap.denyMore"),
      "aria-haspopup": "menu", "aria-expanded": "false",
    },
    icon(ICON.chevron, 13),
  );
  const denyMenu = h("div", { class: "deny-menu", role: "menu", "aria-label": t("ap.menuTitle") });
  const denyGroup = h("span", { class: "split" }, denyBtn, denyMore, denyMenu);
  const termIcon = h("span", { class: "btn-icon" });
  const termLabel = h("span");
  const termBtn = h("button", { class: "btn btn-ghost", type: "button", "data-decision": "deny" }, termIcon, termLabel);
  const sendSays = h("span", { class: "btn-says" });
  const sendBtn = h("button", { class: "btn btn-allow", type: "button", "data-decision": "allow" }, sendSays);
  const reviseBtn = h("button", { class: "btn btn-deny btn-back", type: "button", text: t("plan.revise"), "data-decision": "deny" });
  const planSays = h("span", { class: "btn-says" });
  const approvePlanBtn = h("button", { class: "btn btn-allow", type: "button", "data-decision": "allow" }, planSays);
  const feedback = h("textarea", {
    class: "plan-feedback",
    rows: 2,
    maxlength: 2000,
    placeholder: t("plan.feedback"),
    "aria-label": t("plan.feedback"),
    "data-typing": "",
  }) as HTMLTextAreaElement;
  let form: QuestionForm | null = null;
  /** The key that denies, beside its button. */
  const denyKey = h("span", { class: "grow appr-beside" });
  const actionsRow = h(
    "div",
    { class: "appr-actions" },
    termBtn,
    denyKey,
    denyGroup,
    allowBtn,
    reviseBtn,
    approvePlanBtn,
    sendBtn,
  );

  // ── Batch tray: every waiting low-risk request, listed, for one click ─────
  // Below the action row: when it appears the buttons above it stay where they
  // were, and its own button sits on the tray's first line.
  const batchTitle = h("span", { class: "batch-title" });
  // The tray gives way to the request above it; where that leaves none of its rows, this brings them back.
  const batchMore = h("button", { class: "batch-more", type: "button", hidden: true }, icon(ICON.chevron, 12));
  const batchBtn = h("button", { class: "btn btn-small btn-batch", type: "button", "data-decision": "allow" });
  const batchList = h("div", { class: "batch-list" });
  // Six one-line rows fit; longer commands scroll, with the cue, and the button
  // waits until the list has been seen to its end.
  const batchCue = scrollCue(batchList);
  const batchNote = h("div", { class: "batch-note" });
  const batchRow = h(
    "div",
    { class: "appr-batch", role: "group" },
    h("div", { class: "batch-head" }, icon(ICON.shield, 13), batchTitle, batchMore, batchBtn),
    h("div", { class: "batch-box" }, batchList, batchCue.el),
    batchNote,
  );

  // Out of sight: what a screen reader says when another request comes up.
  const announcer = h("div", { class: "sr-only", role: "status", "aria-live": "polite" });
  const el = h(
    "div",
    { class: "view view-approval" },
    practice,
    head,
    jumpRow,
    warning,
    cutBanner,
    scroller,
    foot,
    actionsRow,
    batchRow,
    announcer,
  );

  let shown: Approval | null = null;
  /** The request on screen that a person can act on; null while the island is not open on it. */
  let front: string | null = null;
  /** Presses count only when they start at or after this (performance.now()). */
  let armedAt = 0;
  let armTimer = 0;
  /** Where the controls were at the last look: if one moved, they wait again. */
  let layoutKey = "";
  /** The press a click may complete: on which card and control, when, from the keyboard or not. */
  let press: { id: string; el: Element; at: number; key: boolean } | null = null;
  /** A decision on its way to Rust: its request id, or "batch"; and the button it was made with. */
  let sending: string | null = null;
  let pressed: HTMLElement | null = null;
  /** The card is a picture of what became of it, and nothing on it can be pressed. */
  let leaving = false;
  let sendingTimer = 0;
  /** State.flash and State.cardWarning when it went out: a newer one is its refusal. */
  let flashAtSend: unknown = null;
  let warningAtSend: unknown = null;
  let lastFlash: unknown = null;
  /** What the foot line says instead of the hints for a while. */
  let note: { text: string; tone: FlashTone; until: number } | null = null;
  let noteTimer = 0;
  /** What the foot line holds. */
  let footKey = "";
  /** The low-risk requests the tray lists: exactly what its button allows. */
  let batchIds: string[] = [];
  let batchKey = "";
  /** Every row of the tray's list has been on screen since it last changed. */
  let batchSeen = true;
  /** `State.holdApprovals` when the card on screen was laid out (it can change). */
  let shownHolds = State.holdApprovals;

  /**
   * Whether the command stands where it can't be read: scrolled away, or with no
   * room left for it. Nobody answers for what isn't on screen.
   */
  const commandHidden = (): boolean => {
    if (shown?.kind !== "permission" || !target.offsetHeight) return false;
    const box = target.getBoundingClientRect();
    const frame = body.getBoundingClientRect();
    const seen = Math.min(box.bottom, frame.bottom) - Math.max(box.top, frame.top);
    return seen < Math.min(LINE_SEEN_H, box.height);
  };
  /** Brings it back instead of taking the press. */
  const showCommand = () => {
    revealInBody(target);
    setNote(t("ap.seeCommand"), "warn", 4000);
  };

  // ── Hold to confirm ───────────────────────────────────────────────────────
  let holdStart = 0;
  let holdMs = 0;
  let holdRaf = 0;
  let lastQuarter = 0;
  let holdPointer = -1;
  let holdWide = 0;

  /** The button fills from its left end, ring and all, as far as the hold has come (0 to 1). */
  const paintHold = (p: number) => {
    holdFill.style.clipPath = `inset(0 ${(100 - 100 * p).toFixed(2)}% 0 0)`;
    holdEdge.style.transform = `translateX(${(p * holdWide).toFixed(1)}px)`;
  };

  const holdReset = () => {
    cancelAnimationFrame(holdRaf);
    const pointer = holdPointer;
    holdStart = 0;
    holdPointer = -1;
    if (pointer >= 0 && allowBtn.hasPointerCapture(pointer)) allowBtn.releasePointerCapture(pointer);
    paintHold(0);
    if (el.classList.contains("sealing")) actions.holds(null, target);
    allowBtn.classList.remove("holding");
    el.classList.remove("sealing");
  };

  const setNote = (text: string, tone: FlashTone, ms: number) => {
    note = { text, tone, until: Date.now() + ms };
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => State.notify(), ms + 50);
    State.notify();
  };

  /** Restarts a fade-in: the class comes off and back on, so its animation runs again. */
  const restart = (node: HTMLElement, cls: string) => {
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  };

  /**
   * The whole card takes no press for a moment: it has just come up. Its
   * controls fade in meanwhile.
   */
  const arm = () => {
    armedAt = performance.now() + ARM_MS;
    press = null;
    if (holdStart) holdReset();
    restart(el, "arming");
    window.clearTimeout(armTimer);
    armTimer = window.setTimeout(() => el.classList.remove("arming"), ARM_MS);
  };

  const controls: HTMLElement[] = [termBtn, denyBtn, denyMore, allowBtn, reviseBtn, approvePlanBtn, sendBtn, batchBtn, rememberRow];
  /** Until when each control takes no press: it has just appeared or moved. */
  const controlArmedAt = new Map<HTMLElement, number>();
  const controlTimers = new Map<HTMLElement, number>();
  /** Whether `control` may take a press that starts now. */
  const ready = (control: HTMLElement | null) =>
    !!control && performance.now() >= armedAt && performance.now() >= (controlArmedAt.get(control) ?? 0);

  /** `control` takes no press for a moment, and fades in meanwhile. */
  const armControl = (c: HTMLElement) => {
    controlArmedAt.set(c, performance.now() + ARM_MS);
    if (press?.el === c) press = null;
    restart(c, "arming");
    window.clearTimeout(controlTimers.get(c));
    controlTimers.set(c, window.setTimeout(() => c.classList.remove("arming"), ARM_MS));
  };

  /**
   * A control that has appeared or moved since the last look takes no press
   * for a moment: a click aimed at what was under the pointer
   * before must not land on it. The others stay ready.
   */
  const watchLayout = () => {
    const keys = controls.map((c) => {
      const r = c.getBoundingClientRect();
      return `${Math.round(r.left)}:${Math.round(r.top)}:${Math.round(r.width)}`;
    });
    const key = keys.join("|");
    if (key === layoutKey) return;
    const before = layoutKey ? layoutKey.split("|") : null;
    layoutKey = key;
    if (!before || !shown) return;
    let approverMoved = false;
    let batchMoved = false;
    controls.forEach((c, i) => {
      if (keys[i] === before[i] || c.getBoundingClientRect().width === 0) return;
      if (c === allowBtn && holdStart) {
        holdReset();
        setNote(t("ap.holdMoved"), "warn", 4000);
      }
      armControl(c);
      if (c === allowBtn || c === sendBtn || c === approvePlanBtn) approverMoved = true;
      if (c === batchBtn) batchMoved = true;
    });
    // A button that approves waits again: Rust is told, so the press this card
    // ignored meanwhile backs no approval either (pipe.rs `shown`).
    if (approverMoved && front) void IslandBridge.approvalShown(front);
    if (batchMoved) for (const id of batchIds) void IslandBridge.approvalShown(id);
  };

  const endSending = () => {
    sending = pressed = null;
    window.clearTimeout(sendingTimer);
    el.classList.remove("sending");
    allowBtn.classList.remove("held");
    if (holdStart) return;
    paintHold(0);
    el.classList.remove("sealing");
  };
  /** Sends a decision; until Rust answers (or a moment passes) the card takes no other. */
  const send = (key: string, by: HTMLElement, go: () => void) => {
    sending = key;
    pressed = by;
    flashAtSend = State.flash;
    warningAtSend = State.cardWarning;
    el.classList.add("sending");
    window.clearTimeout(sendingTimer);
    sendingTimer = window.setTimeout(() => {
      if (sending === key) endSending();
    }, SENDING_MS);
    go();
  };

  /**
   * The answer has arrived. The card shows it for a moment, on the button it was given with: a yes turns green, a no
   * stays pressed. It is a picture by then: its request is gone from here, and a press on it is nobody's.
   */
  const leave = (how: Farewell): number => {
    if (!shown || document.documentElement.dataset.still) return 0;
    const yes = how === "allow" || how === "seal";
    const by = how === "gone" ? null : (pressed ?? (yes ? allowBtn : denyBtn));
    shown = front = press = null;
    layoutKey = "";
    closeMenu(false);
    window.clearTimeout(armTimer);
    el.classList.remove("arming");
    leaving = true;
    el.dataset.leaves = how;
    if (by) {
      by.classList.add("answer");
      by.closest(".appr-actions > *")?.classList.add("answers");
      if (yes) {
        // As wide as it was: nothing beside it moves.
        by.style.width = `${by.offsetWidth}px`;
        done.replaceChildren(icon(ICON.tick, 16), by === approvePlanBtn ? t("out.planApproved") : by === sendBtn ? "" : t("out.allowed"));
        by.append(done);
      }
    }
    return FAREWELL_MS[how];
  };
  const left = () => {
    if (!leaving) return;
    leaving = false;
    delete el.dataset.leaves;
    done.remove();
    for (const b of [termBtn, denyBtn, denyGroup, allowBtn, reviseBtn, approvePlanBtn, sendBtn, batchBtn]) {
      b.classList.remove("answer", "answers");
      b.style.width = "";
    }
    endSending();
  };

  /** Where the Allow button is, for the physical-click check in Rust. */
  const rect = (b: HTMLElement): Anchor => {
    const r = b.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };

  // ── Which press may answer the card ─────────────────────────────────────────
  const decisionOf = (target: EventTarget | null) => (target as Element | null)?.closest?.<HTMLElement>("[data-decision]") ?? null;
  el.addEventListener(
    "pointerdown",
    (e) => {
      watchLayout();
      const control = decisionOf(e.target);
      press = shown && control && e.button === 0 && ready(control)
        ? { id: shown.requestId, el: control, at: performance.now(), key: false }
        : null;
      State.pressedWith = e.pointerType;
      if (press && control?.dataset.decision === "allow") void actions.pressBegins().then((seen) => {
        // Nothing would come of this hold: the next press is seen.
        if (seen !== false || !holdStart) return;
        holdReset();
        setNote(t("ap.holdAgain"), "warn", 5000);
      });
    },
    true,
  );
  el.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const control = decisionOf(e.target);
      if (!control) return;
      // A held key repeats; its press began at the first keydown. A repeat
      // neither starts a press (a key held since before the card or the control
      // was ready never answers it) nor drops one: Space clicks on its release.
      if (e.repeat) return;
      press = shown && ready(control)
        ? { id: shown.requestId, el: control, at: performance.now(), key: true }
        : null;
    },
    true,
  );

  /**
   * Whether a click on `control` may answer the card: the press began on this
   * very control, on this card, once it was ready — so neither the
   * second half of a double click nor the release that ends a hold can answer
   * the card that came up next. Keys may deny but never approve: Rust would take
   * a keyboard approval for a program and raise the alarm.
   */
  const verdict = (e: MouseEvent, control: HTMLElement): "act" | "keys" | "ignore" => {
    watchLayout();
    const p = press;
    press = null;
    const since = Math.max(armedAt, controlArmedAt.get(control) ?? 0);
    if (!shown || !p || p.id !== shown.requestId || p.el !== control || p.at < since || sending) return "ignore";
    const keyboard = e.detail === 0;
    if (keyboard !== p.key) return "ignore";
    if (keyboard && control.dataset.decision === "allow") return "keys";
    return "act";
  };

  // The grant is no decision, but it changes what Allow does: it too takes only
  // a press that began on this card, once the card was ready.
  rememberRow.addEventListener("click", (e) => {
    const v = verdict(e, rememberRow);
    if (e.target === remember) {
      if (v === "ignore") e.preventDefault();
    } else if (v !== "ignore") {
      remember.checked = !remember.checked;
    }
  });

  // ── Deny menu ─────────────────────────────────────────────────────────────
  /**
   * The menu would hold nothing: Settings can drop every reason, and Codex and
   * Cursor take no "Deny and stop". Then there is no chevron, only Deny.
   */
  const menuEmpty = (a: Approval | null) =>
    !canStop(a) && !State.settings.denyReasons.length && !(a !== null && a === shown && overlapKey);
  const menuOpen = () => denyMenu.classList.contains("open");
  const closeMenu = (focusButton: boolean) => {
    if (!menuOpen()) return;
    denyMenu.classList.remove("open");
    denyMore.setAttribute("aria-expanded", "false");
    if (focusButton) denyMore.focus();
  };
  const deny = (e: MouseEvent, control: HTMLElement, opts: DecisionOptions) => {
    if (verdict(e, control) !== "act" || !shown) return;
    closeMenu(false);
    const id = shown.requestId;
    send(id, denyBtn, () => actions.decide(id, "deny", opts));
  };
  const menuItem = (text: string, opts: DecisionOptions, danger = false) => {
    const b = h(
      "button",
      { class: `menu-item${danger ? " danger" : ""}`, type: "button", role: "menuitem", tabindex: -1, "data-decision": "deny" },
      danger ? icon(ICON.stop, 12) : null,
      danger ? ` ${text}` : text,
    );
    b.addEventListener("click", (e) => deny(e, b, opts));
    return b;
  };
  const openMenu = () => {
    if (menuEmpty(shown)) return;
    // "Deny and stop" only where it can be carried out: Claude Code ends its
    // turn on it, while Codex and Cursor can only be told "no" (their hook
    // answers have no stop).
    const stoppable = canStop(shown);
    const menuTitle = t(stoppable ? "ap.menuTitle" : "ap.menuTitleAgent");
    denyMenu.setAttribute("aria-label", menuTitle);
    denyMenu.replaceChildren(
      h("div", { class: "menu-title", text: menuTitle }),
      ...State.settings.denyReasons.map((reason) => menuItem(reason, { message: reason })),
      // Only on a card with the notice, and only these fixed words: nothing of
      // the other session (its name, path or content) goes to the agent.
      ...(overlapKey ? [menuItem(t("ap.overlapReread"), { message: t("ap.overlapReread") })] : []),
      ...(stoppable
        ? [
            h("div", { class: "menu-sep", role: "separator" }),
            menuItem(t("ap.denyStop"), { stop: true, message: t("ap.stopMessage") }, true),
          ]
        : []),
    );
    // Never past the top of the screen: as tall as the room above the
    // button allows; the reasons scroll past that.
    const room = Math.floor(denyGroup.getBoundingClientRect().top) - 6 - 8;
    denyMenu.style.maxHeight = `${Math.max(96, Math.min(300, room))}px`;
    // A few pixels short of all of it, its rows stand closer.
    denyMenu.classList.remove("tight");
    denyMenu.classList.toggle("tight", denyMenu.scrollHeight > denyMenu.clientHeight);
    denyMenu.scrollTop = 0;
    denyMenu.classList.add("open");
    denyMore.setAttribute("aria-expanded", "true");
    menuFade();
  };
  /**
   * The chevron only while its menu has something in it. Looked at on every
   * sync: the reasons can change in Settings while the card waits.
   */
  const paintDenyMore = (a: Approval) => {
    const empty = menuEmpty(a);
    denyMore.hidden = empty;
    denyGroup.classList.toggle("solo", empty);
    if (empty) closeMenu(false);
  };
  /** A menu taller than its room fades out at the bottom while more is below. */
  const menuFade = () =>
    denyMenu.classList.toggle("fade-end", denyMenu.scrollHeight - denyMenu.clientHeight - denyMenu.scrollTop > 2);
  denyMenu.addEventListener("scroll", menuFade, { passive: true });
  denyBtn.addEventListener("click", (e) => deny(e, denyBtn, {}));
  denyMore.addEventListener("click", (e) => {
    e.stopPropagation();
    if (menuOpen()) {
      closeMenu(false);
      return;
    }
    openMenu();
    // Opened from the keyboard: the first reason takes the focus.
    if (e.detail === 0) denyMenu.querySelector<HTMLElement>(".menu-item")?.focus();
  });
  denyMenu.addEventListener("keydown", (e) => {
    const items = [...denyMenu.querySelectorAll<HTMLElement>(".menu-item")];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      items[e.key === "Home" ? 0 : items.length - 1]?.focus();
    } else if (e.key === "Tab") {
      closeMenu(false);
    }
  });
  denyMore.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu(true);
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      if (!menuOpen()) openMenu();
      const items = [...denyMenu.querySelectorAll<HTMLElement>(".menu-item")];
      items[e.key === "ArrowUp" ? items.length - 1 : 0]?.focus();
    }
  });
  document.addEventListener("mousedown", (e) => {
    if (!denyGroup.contains(e.target as Node)) closeMenu(false);
  });
  // Esc closes the menu wherever the focus is, and hands it to the chevron: a
  // click does not focus a button in every webview (WebKit leaves it on the
  // page), so the handlers above would not hear it.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || !menuOpen() || !el.isConnected) return;
    e.preventDefault();
    closeMenu(true);
  });
  // Esc sets the card aside, as the header's "Later" does: the request keeps
  // waiting. Not from a text field, and not while the deny menu is open (the
  // handler above closes it first).
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || menuOpen() || !el.isConnected || !shown) return;
    if (State.mode !== "expanded" || State.view !== "approval") return;
    if ((e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
    e.preventDefault();
    actions.foldApproval();
  });

  const holdStep = () => {
    if (!holdStart || !shown) return;
    const p = Math.min(1, (performance.now() - holdStart) / holdMs);
    paintHold(p);
    actions.holds(p, target);
    const q = Math.floor(p * 4);
    if (q > lastQuarter && q < 4) {
      lastQuarter = q;
      Sound.play("tick");
    }
    if (p >= 1) {
      const id = shown.requestId;
      const anchor = rect(allowBtn);
      holdReset();
      // Held all the way: the button stays full until the card changes, and the
      // release that follows answers nothing — it belongs to this card only.
      allowBtn.classList.add("held");
      el.classList.add("sealing");
      paintHold(1);
      press = null;
      send(id, allowBtn, () => actions.decide(id, "allow_confirmed", { anchor }));
      return;
    }
    holdRaf = requestAnimationFrame(holdStep);
  };

  allowBtn.addEventListener("pointerdown", (e) => {
    if (!shown || e.button !== 0) return;
    Sound.resume();
    if (!needsHold(shown.risk.level) || terminalOnly(shown)) return;
    // Only a press the card counts (on it, once it is ready) starts a hold.
    if (press?.el !== allowBtn || press.key || sending) return;
    if (commandHidden()) {
      showCommand();
      return;
    }
    holdMs = holdFor(shown.risk.level);
    holdWide = allowBtn.offsetWidth;
    holdStart = performance.now();
    holdPointer = e.pointerId;
    lastQuarter = 0;
    allowBtn.classList.add("holding");
    el.classList.add("sealing");
    allowBtn.setPointerCapture(e.pointerId);
    holdRaf = requestAnimationFrame(holdStep);
  });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    allowBtn.addEventListener(ev, () => {
      if (holdStart) holdReset();
    });
  }
  // Sliding off the button lets go, as it does on any button: a hold ends on
  // Allow or not at all. Under pointer capture no leave event comes before the
  // release, so the pointer's place is checked as it moves. Coming back does
  // not resume it: only a new press starts a hold.
  allowBtn.addEventListener("pointermove", (e) => {
    if (!holdStart || e.pointerId !== holdPointer) return;
    const r = allowBtn.getBoundingClientRect();
    const s = HOLD_SLACK;
    if (e.clientX < r.left - s || e.clientX > r.right + s || e.clientY < r.top - s || e.clientY > r.bottom + s) {
      holdReset();
      setNote(t("ap.holdLeft"), "warn", 4000);
    }
  });
  allowBtn.addEventListener("click", (e) => {
    const v = verdict(e, allowBtn);
    if (v === "keys") {
      setNote(t("ap.useMouse"), "warn", 5000);
      return;
    }
    if (v === "act" && shown && terminalOnly(shown)) {
      setNote(placed("ap.terminalOnly", place), "warn", 8000);
      return;
    }
    if (v !== "act" || !shown || needsHold(shown.risk.level)) return;
    if (commandHidden()) {
      showCommand();
      return;
    }
    const id = shown.requestId;
    const opts: DecisionOptions = { remember: remember.checked, anchor: rect(allowBtn) };
    send(id, allowBtn, () => actions.decide(id, "allow", opts));
  });
  termBtn.addEventListener("click", (e) => {
    if (verdict(e, termBtn) !== "act" || !shown) return;
    const id = shown.requestId;
    send(id, termBtn, () => actions.handToTerminal(id));
  });

  // ── Questions and plans ───────────────────────────────────────────────────
  /** Says on the buttons what they would need before they can send. */
  const syncSpecial = () => {
    const ready = !!form?.answers();
    sendBtn.setAttribute("aria-disabled", String(!ready));
    sendBtn.title = ready ? "" : t("q.sendTitle");
    const written = !!feedback.value.trim();
    reviseBtn.setAttribute("aria-disabled", String(!written));
    reviseBtn.title = written ? "" : t("plan.reviseTitle");
    approvePlanBtn.setAttribute("aria-disabled", String(!planText));
    approvePlanBtn.title = planText ? "" : placed("plan.approveEmpty", place);
  };
  feedback.addEventListener("input", () => {
    if (shown?.kind === "plan") planNotes.set(shown.requestId, feedback.value);
    syncSpecial();
    State.notify();
  });
  sendBtn.addEventListener("click", (e) => {
    const v = verdict(e, sendBtn);
    if (v === "keys") {
      setNote(t("q.enterHint"), "info", 5000);
      return;
    }
    if (v !== "act" || !shown) return;
    const answers = form?.answers();
    if (!answers) {
      setNote(t("q.sendTitle"), "warn", 4000);
      // Shows the first question still open and marks it; the focus stays
      // put (its answer box would take the keyboard from the terminal).
      const open = form?.progress().open;
      if (open) {
        open.classList.add("missing");
        revealInBody(open);
      }
      return;
    }
    const id = shown.requestId;
    const anchor = rect(sendBtn);
    send(id, sendBtn, () => actions.respond(id, { kind: "answers", answers }, anchor));
  });
  approvePlanBtn.addEventListener("click", (e) => {
    const v = verdict(e, approvePlanBtn);
    if (v === "keys") {
      setNote(t("ap.useMouse"), "warn", 5000);
      return;
    }
    if (v !== "act" || !shown) return;
    if (!planText) {
      // Nothing on the card to approve: the terminal or the app has the plan.
      setNote(placed("plan.approveEmpty", place), "warn", 5000);
      return;
    }
    const id = shown.requestId;
    const anchor = rect(approvePlanBtn);
    const edits = remember.checked;
    send(id, approvePlanBtn, () => actions.respond(id, { kind: "approvePlan", edits }, anchor));
  });
  reviseBtn.addEventListener("click", (e) => {
    if (verdict(e, reviseBtn) !== "act" || !shown) return;
    const text = feedback.value.trim();
    if (!text) {
      setNote(t("plan.reviseTitle"), "warn", 4000);
      return;
    }
    const id = shown.requestId;
    const anchor = rect(reviseBtn);
    send(id, reviseBtn, () => actions.respond(id, { kind: "revise", feedback: text }, anchor));
  });

  // ── Pager and batch tray ──────────────────────────────────────────────────
  const page = (step: number) => {
    const list = inArrivalOrder();
    const next = list[list.indexOf(State.approvals[0]) + step];
    if (next) bringToFront(next.requestId);
  };
  prevBtn.addEventListener("click", () => page(-1));
  nextBtn.addEventListener("click", () => page(1));
  jumpBtn.addEventListener("click", () => {
    // Asked again at the click: if the request it was painted for is gone, or
    // is no longer the one to go to, the click opens nothing — it is never
    // passed on to another request.
    const jump = shown ? queueSummary(inArrivalOrder(), shown.requestId).jump : null;
    if (!jump || jump.requestId !== jumpTarget) {
      State.notify();
      return;
    }
    const focused = document.activeElement === jumpBtn;
    bringToFront(jump.requestId);
    // The button goes with the old card: the focus moves to the new card's
    // head, never onto a button that decides.
    if (focused) head.focus();
  });

  /** The words of the notice; the time in them moves on with the card's tick. */
  const paintOverlapText = (name: string, others: number, at: number) => {
    const text =
      t("ap.overlap", { name, ago: ago(Date.now() - at) }) + (others > 0 ? ` · ${t("ap.overlapOthers", { n: others })}` : "");
    if (overlapText.textContent !== text) overlapText.textContent = text;
  };
  const paintOverlapOpen = () => {
    overlapPanel.hidden = !overlapOpen;
    nowLabel.hidden = !overlapOpen || previewBox.hidden;
    overlapToggle.setAttribute("aria-expanded", String(overlapOpen));
    overlapToggle.textContent = t(overlapOpen ? "ap.overlapHide" : "ap.overlapShow");
  };
  /**
   * Looks for the notice of the card on screen again. When it is about another
   * change than before, or about none any more, the old one is taken down —
   * diff closed — and, on a card that was already up, the buttons wait again
   * and a hold starts over: the card under the pointer has changed.
   */
  const syncOverlap = (a: Approval, fresh: boolean) => {
    const found = findOverlap(a, State.sessions, Date.now());
    const key = found ? `${found.session.id}|${found.change.t}|${found.others}` : "";
    // Another card: nothing of the last one's notice stays, an open diff least of all.
    if (key === overlapKey && !(fresh && overlapOpen)) {
      if (found) paintOverlapText(found.session.name, found.others, found.change.t);
      return;
    }
    overlapKey = key;
    overlapOpen = false;
    overlapNote.hidden = !found;
    overlapPanel.replaceChildren();
    overlapPath.replaceChildren();
    if (found) {
      const c = found.change;
      overlapAt = c.t;
      paintOverlapText(found.session.name, found.others, c.t);
      overlapText.title = new Date(c.t).toLocaleTimeString();
      appendRevealed(overlapPath, c.file);
      overlapPath.title = c.file;
      const size = c.last ? ` · +${c.last.added} −${c.last.removed}` : "";
      overlapPanel.append(
        h("div", { class: "overlap-label", text: `${t("ap.overlapPrev")}${size}` }),
        c.diff ? diffView(c) : h("div", { class: "overlap-missing", text: t("ap.overlapNoDiff") }),
        h("div", { class: "overlap-scope", text: t("ap.overlapScopeMore") }),
      );
    }
    paintOverlapOpen();
    closeMenu(false);
    refit = true;
    if (!fresh) {
      if (holdStart) holdReset();
      arm();
    }
  };
  overlapToggle.addEventListener("click", () => {
    if (!overlapKey) return;
    overlapOpen = !overlapOpen;
    paintOverlapOpen();
    refit = true;
    State.notify();
  });

  batchBtn.addEventListener("click", (e) => {
    const v = verdict(e, batchBtn);
    if (v === "keys") {
      setNote(t("ap.useMouse"), "warn", 5000);
      return;
    }
    if (v !== "act") return;
    if (!batchSeen) {
      // Part of what this click would allow has not been on screen yet.
      setNote(t("ap.batchSeeAll"), "warn", 5000);
      if (!batchMore.hidden) openBatch(true);
      batchList.scrollBy({ top: Math.max(20, batchList.clientHeight * 0.8) });
      return;
    }
    // Exactly what the tray lists — and only while that is still what waits.
    if (batchable().map((a) => a.requestId).join("|") !== batchIds.join("|")) return;
    const ids = [...batchIds];
    const anchor = rect(batchBtn);
    send("batch", batchBtn, () => actions.allowLow(anchor, ids));
  });

  /** The button says when it waits for the rest of the list to be seen. */
  const paintBatchButton = () => {
    batchBtn.setAttribute("aria-disabled", String(!batchSeen));
    batchBtn.title = batchSeen ? "" : t("ap.batchSeeAll");
  };
  /** The list has been seen to its end once it is scrolled there (or fits). */
  const lookAtBatch = () => {
    batchCue.update();
    if (batchSeen || batchRow.hidden || batchList.scrollHeight - batchList.clientHeight - batchList.scrollTop > 2) return;
    batchSeen = true;
    paintBatchButton();
  };
  batchList.addEventListener("scroll", lookAtBatch, { passive: true });
  const openBatch = (open: boolean) => {
    el.classList.toggle("batch-open", open);
    batchMore.setAttribute("aria-expanded", String(open));
    batchMore.title = t(open ? "ap.batchLess" : "ap.batchMore");
    batchMore.setAttribute("aria-label", batchMore.title);
  };
  batchMore.addEventListener("click", () => {
    openBatch(!el.classList.contains("batch-open"));
    refit = true;
    State.notify();
  });

  const renderBatch = (lows: Approval[], lowered: number, writes: number) => {
    const ids = lows.map((a) => a.requestId);
    if (ids.join("|") !== batchIds.join("|")) {
      // What the click covers changed: it has to be seen again, and the button
      // takes no press for a moment — a click aimed at the old list must not
      // allow a request that has just joined it.
      batchSeen = false;
      paintBatchButton();
      if (shown) armControl(batchBtn);
    }
    batchIds = ids;
    batchTitle.textContent = t("ap.batchTitle", { n: lows.length });
    batchBtn.textContent = t("ap.allowLow", { n: lows.length });
    batchList.replaceChildren(
      ...lows.map((a) => {
        const isFront = a === State.approvals[0];
        const cmd = h("span", { class: "batch-cmd" });
        appendRevealed(cmd, a.risk.target);
        // Which tool asks, named as in the card's head: the target alone does
        // not say (a Read and a Grep of one folder look the same).
        const mcp = mcpParts(a.tool);
        const item = h(
          "button",
          { class: `batch-item${isFront ? " front" : ""}`, type: "button", title: isFront ? "" : t("ap.batchShow"), ...(isFront ? { "aria-current": "true" } : {}) },
          h("span", { class: "batch-who", text: State.session(a.sessionId)?.name ?? t("ap.session") }),
          h("span", { class: "batch-tool", text: mcp ? `MCP · ${mcp.server}` : a.tool, title: a.tool }),
          cmd,
        );
        item.addEventListener("click", () => bringToFront(a.requestId));
        return item;
      }),
    );
    // What waits but is not part of it, and why.
    batchNote.textContent = [
      lowered ? t("ap.batchLowered", { n: lowered }) : "",
      writes ? t("ap.batchWrites", { n: writes }) : "",
    ].filter(Boolean).join(" ");
  };

  // ── Rendering ─────────────────────────────────────────────────────────────
  /** The part of the command a finding is about stands out while the pointer is on the finding. */
  const pointAt = (finding: number | null) => {
    const marks = [...target.querySelectorAll<HTMLElement>("mark")];
    const its = marks.filter((m) => m.dataset.finding === String(finding));
    target.classList.toggle("pointing", its.length > 0);
    for (const m of marks) m.classList.toggle("on", its.includes(m));
  };

  /** What stands under the card when nothing more pressing is said there: the keys that answer it. */
  const hintsFor = (a: Approval): (string | [key: string, does: string])[] => {
    if (a.kind === "question") {
      const p = form?.progress();
      return p && p.total > 1 ? [t("q.progress", { a: p.answered, n: p.total })] : [];
    }
    if (a.kind === "plan") return [];
    const [deny, allow] = [State.shortcut("deny"), State.shortcut("allow")];
    const hints: (string | [string, string])[] = [];
    if (deny) hints.push([accelText(deny, true), t("ap.keyDeny")]);
    // The allow hotkey only ever covers what is low by every count.
    if (allow && isPlainLow(a)) hints.push([accelText(allow, true), t("ap.keyAllow")]);
    return hints;
  };

  const renderFoot = (a: Approval) => {
    if (note && note.until <= Date.now()) note = null;
    const parts = note ? [note.text] : hintsFor(a);
    // Alone it stands beside its button and needs no words. A button to hold leaves no room there.
    const [only] = parts;
    const denies = parts.length === 1 && Array.isArray(only) && only[1] === t("ap.keyDeny");
    const beside = denies && (terminalOnly(a) || !needsHold(a.risk.level)) ? only : null;
    if (denyKey.dataset.key !== (beside?.[0] ?? "")) {
      denyKey.dataset.key = beside?.[0] ?? "";
      denyKey.replaceChildren(...(beside ? [h("span", { class: "appr-key", title: beside.join(" ") }, h("kbd", { text: beside[0] }))] : []));
    }
    if (beside) parts.length = 0;
    const key = JSON.stringify(parts);
    if (key !== footKey) {
      footKey = key;
      status.replaceChildren(
        ...parts.map((p) =>
          typeof p === "string" ? h("span", { text: p }) : h("span", { class: "appr-key" }, h("kbd", { text: p[0] }), ` ${p[1]}`),
        ),
      );
    }
    status.dataset.tone = note ? note.tone : "";
    status.hidden = !parts.length;
    foot.hidden = status.hidden && rememberRow.hidden;
  };

  /**
   * A refusal for this card: the island says it in a passing message that
   * the open card would otherwise never show. Shown on the card's own foot line.
   */
  const watchRefusals = (a: Approval) => {
    if (sending && sending === a.requestId && State.cardWarning !== warningAtSend) endSending();
    const f = State.flash;
    if (f === lastFlash) return;
    lastFlash = f;
    if (!f || f.until <= Date.now()) return;
    const known = REFUSALS.some((k) => t(k) === f.text);
    const answer = !!sending && f !== flashAtSend && (f.tone === "error" || f.tone === "warn");
    if (!known && !answer) return;
    // The click-guard alarm has its own banner on the card: not twice.
    if (State.cardWarning?.requestId === a.requestId && State.cardWarning.text === f.text) {
      if (answer) endSending();
      return;
    }
    // A bare error code ("unknown_decision") says little on its own.
    const text = /^[a-z][a-z0-9_]*$/.test(f.text) ? t("ap.refused", { code: f.text }) : f.text;
    note = { text, tone: f.tone, until: f.until };
    if (answer) endSending();
  };

  /** An edit as a change: what stays is dim, what goes and comes in its colour, the part that differs marked. */
  const renderChange = (rows: DiffRow[]) => {
    const line = (row: DiffRow) => {
      const span = h("span", { class: `dl dl-${row.kind}` }, h("i", { "aria-hidden": "true", text: { same: " ", add: "+", del: "−" }[row.kind] }));
      const [from, to] = row.mark ?? [0, 0];
      appendRevealed(span, row.text.slice(0, from));
      if (to > from) {
        const part = h("b");
        appendRevealed(part, row.text.slice(from, to));
        span.append(part);
      }
      appendRevealed(span, row.text.slice(to));
      return span;
    };
    for (const row of folded(rows)) {
      if (row.kind !== "fold") {
        preview.append(line(row));
        continue;
      }
      // Nothing is left out without a word, and a click has it back.
      const fold = h("button", { class: "dl-fold", type: "button", text: t("ap.sameLines", { n: row.rows.length }) });
      fold.addEventListener("click", () => {
        fold.replaceWith(...row.rows.map(line));
        refit = true;
        State.notify();
      });
      preview.append(fold);
    }
  };

  /**
   * What a write does to the file: each edit as a change where both sides are
   * known whole, else the new text and then what it replaces.
   */
  const renderPreview = (r: RiskAssessment) => {
    preview.replaceChildren();
    let added = 0;
    let removed = 0;
    let known = true;
    const pair = (after: string, before: string | null | undefined, label = "") => {
      const rows = before == null || r.truncated ? null : lineDiff(before, after);
      if (label) preview.append(h("span", { class: "edit-label", text: label }));
      if (rows) {
        const n = countLines(rows);
        added += n.added;
        removed += n.removed;
        renderChange(rows);
        return;
      }
      known = false;
      const a = h("span", { class: "edit-after" }, t("ap.after"), "\n");
      appendRevealed(a, after);
      preview.append(a);
      if (before != null) {
        const was = h("span", { class: "edit-before" }, t("ap.before"), "\n");
        appendRevealed(was, before);
        preview.append("\n\n", was);
      }
    };
    const edits = editsOf(r);
    if (edits.length > 1) {
      edits.forEach((e, i) => {
        if (i && !known) preview.append("\n\n");
        pair(e.after, e.before, `${i + 1}/${edits.length}`);
      });
    } else if (r.preview != null && r.previewBefore != null) {
      pair(r.preview, r.previewBefore);
    } else if (r.preview != null) {
      appendRevealed(preview, r.preview);
      known = false;
    }
    counts.hidden = !known || !(added + removed);
    if (!counts.hidden) {
      counts.replaceChildren(h("span", { class: "change-add", text: `+${added}` }), h("span", { class: "change-del", text: `−${removed}` }));
    }
  };

  /** The card for a question or a plan; false for a permission request. */
  const renderSpecial = (a: Approval): boolean => {
    const isPermission = a.kind === "permission";
    el.dataset.kind = a.kind;
    standard.hidden = !isPermission;
    special.hidden = isPermission;
    denyGroup.hidden = !isPermission;
    allowBtn.hidden = !isPermission;
    sendBtn.hidden = a.kind !== "question";
    reviseBtn.hidden = a.kind !== "plan";
    approvePlanBtn.hidden = a.kind !== "plan";
    rememberRow.hidden = !(isPermission ? a.grantable : a.mayEdit);
    cutBanner.hidden = !(isPermission && a.risk.truncated);
    planBox = null;
    planCue = null;
    planText = "";
    form = null;
    if (isPermission) return false;

    remember.checked = false;
    if (a.mayEdit) {
      rememberText.textContent = t("plan.edits");
      rememberRow.title = t("plan.editsTitle");
    }
    el.dataset.level = "low";
    chip.className = `risk-chip kind-${a.kind}`;
    chipText.textContent = t(a.kind === "question" ? "q.title" : "plan.title");
    whoTool.textContent = "";
    // What was being written for it before another request was paged to.
    feedback.value = planNotes.get(a.requestId) ?? "";
    if (a.kind === "question") {
      form =
        forms.get(a.requestId) ??
        questionForm(a.input, {
          changed: () => {
            syncSpecial();
            paintBodyCue();
            State.notify();
          },
          enter: () => setNote(t("q.enterHint"), "info", 5000),
          reveal: revealInBody,
        });
      forms.set(a.requestId, form);
      special.replaceChildren(form.el);
    } else {
      const plan = typeof a.input.plan === "string" ? a.input.plan : "";
      planText = plan.trim();
      planBox = h("div", { class: "plan-box" }, planView(plan));
      planCue = scrollCue(planBox);
      special.replaceChildren(h("div", { class: "appr-box" }, planBox, planCue.el), feedback);
    }
    syncSpecial();
    return true;
  };

  /** How long until the terminal takes over, in the card's head. */
  const paintTimer = () => {
    if (!shown) return;
    const left = shown.expiresAt - Date.now();
    const text = mmss(left);
    if (timeLeft.textContent !== text) timeLeft.textContent = text;
    timer.style.setProperty("--left", Math.max(0, Math.min(1, left / DECISION_WINDOW_MS)).toFixed(3));
    timer.classList.toggle("urgent", left < 20_000);
  };

  /**
   * Says aloud, politely, which request came to the front: its level, who
   * asks and for which tool — never the command, which only the card shows
   * whole. Emptied first, so the same words for the next card are heard too.
   */
  const announce = (a: Approval) => {
    const name = whoName.textContent ?? "";
    const text = a.practice
      ? `${t("first.practice")}. ${t("first.looks")}`
      : a.kind === "question"
        ? t("ap.announceQuestion", { name })
        : a.kind === "plan"
          ? t("ap.announcePlan", { name })
          : t("ap.announce", { level: LEVEL_LABEL[a.risk.level], name, tool: whoTool.textContent ?? a.tool });
    announcer.textContent = "";
    requestAnimationFrame(() => {
      if (shown === a) announcer.textContent = text;
    });
  };

  /**
   * One line on what it is for: the agent's own word where it gave one (Claude
   * Code and Codex send it with a command), else what the user last asked this
   * session. With a name before it and on a ground of its own, which no text can
   * leave: one an agent was talked into may say anything, and the level doesn't
   * listen to it.
   */
  const paintWhy = (a: Approval, session: Session | undefined) => {
    const said = a.risk.kind === "command" && typeof a.input.description === "string" ? a.input.description : "";
    const words = (said || session?.prompt || "").replace(/\s+/g, " ").trim();
    why.hidden = !words;
    why.replaceChildren();
    if (!words) return;
    const short = words.length > WHY_CHARS ? `${words.slice(0, WHY_CHARS)}…` : words;
    why.title = words;
    const quote = h("span", { class: "why-said" });
    appendRevealed(quote, short);
    why.append(h("span", { class: "why-who", text: `${said ? (session ? agentName(session) : "Claude Code") : t("ap.youAsked")}:` }), quote);
  };

  const render = (a: Approval) => {
    refit = true;
    openBatch(false);
    endSending();
    closeMenu(false);
    holdReset();
    note = null;
    press = null;
    body.scrollTop = 0;
    // The countdown is right from the card's first frame, not a tick later: it
    // never shows the previous card's time, and the head does not shift.
    paintTimer();
    practice.hidden = !a.practice;
    // Nothing comes of it when its time is up.
    timer.hidden = !!a.practice;
    const session = State.session(a.sessionId);
    const far = farOf(a.sessionId);
    where.paint(far);
    el.classList.toggle("is-far", !!far);
    whoName.textContent = session ? (far ? plainName(session) : session.name) : t("ap.session");
    sayOn(planSays, t("plan.approve"), far);
    sayOn(sendSays, t("q.send"), far);
    // A session from the Claude desktop app asks in its own window, not a
    // terminal: its button says so, with the app's icon rather than a prompt.
    // So does Cursor, which shows its own prompt when Nobi hands a request
    // back (the relay answers "ask"). The note left after the hand-off
    // names the same place (`handBackTo`, island.ts).
    place = handBackTo(session, a);
    termBtn.hidden = place === "nowhere";
    cutText.textContent = placed("ap.cutBanner", place);
    termIcon.replaceChildren(icon(place === "terminal" ? ICON.terminal : ICON.window, 13));
    // Where the island cannot allow it (HIGH and CRITICAL on Linux), the hand-off is the way to a yes: it stands where
    // Allow would, as the button to press, and its tooltip has the reason.
    const handOffOnly = terminalOnly(a);
    termLabel.textContent = handOffOnly
      ? placed("ap.answerThere", place)
      : t(place === "cursor" ? "ap.toCursor" : place === "app" ? "ap.toApp" : "ap.toTerminal");
    termBtn.title = handOffOnly
      ? placed("ap.terminalOnly", place)
      : t(place === "cursor" ? "ap.toCursorTitle" : place === "app" ? "ap.toAppTitle" : "ap.toTerminalTitle");
    el.classList.toggle("answer-there", handOffOnly && place !== "nowhere");
    termBtn.classList.toggle("btn-ghost", !handOffOnly);
    termBtn.classList.toggle("btn-primary", handOffOnly);
    // The chevron says what its menu can do for this agent (no stop for Codex or Cursor).
    const more = t(canStop(a) ? "ap.denyMore" : "ap.denyReason");
    denyMore.title = more;
    denyMore.setAttribute("aria-label", more);
    shownHolds = State.holdApprovals;
    if (renderSpecial(a)) {
      who.title = `${whoName.textContent} · ${whoTool.textContent}`;
      return;
    }

    const r = a.risk;
    el.dataset.level = r.level;
    chip.className = `risk-chip lvl-${r.level}`;
    chipText.textContent = levelWord(r.level);
    // The tool's own name: a waiting request is not "running" yet, and an
    // MCP tool says which server it belongs to.
    const mcp = mcpParts(a.tool);
    whoTool.textContent = mcp ? `MCP · ${mcp.server}` : a.tool;
    who.title = `${whoName.textContent} · ${a.tool}`;
    project.replaceChildren();
    project.hidden = !session?.cwd;
    if (session?.cwd) appendRevealed(project, session.cwd);

    // The headline says a command from a page; an MCP tool's full name stays by its arguments.
    kind.hidden = r.kind === "command" || r.kind === "web";
    kind.replaceChildren(document.createTextNode(kindTitle(r.kind)));
    if (mcp) {
      const id = h("span", { class: "appr-tool-id", title: a.tool });
      appendRevealed(id, mcp.server);
      id.append(" › ");
      appendRevealed(id, mcp.name || "?");
      kind.append(" ", id);
    }

    // Arguments as JSON are laid out for reading; every character stays as sent.
    const shownText = (r.kind === "mcp" || r.kind === "other" ? prettyJson(r.target) : null) ?? { text: r.target, map: null };
    target.replaceChildren(highlighted(r, shownText));
    // Cut on the way here: the box says where; a write's content is what gets cut.
    const cutInPreview = r.truncated && r.kind === "write" && r.preview != null;
    if (r.truncated && !cutInPreview) target.append(h("span", { class: "cut-marker", text: t("ap.cut") }));
    target.scrollTop = 0;

    previewBox.hidden = r.preview == null && editsOf(r).length < 2;
    renderPreview(r);
    if (cutInPreview) preview.append(h("span", { class: "cut-marker", text: t("ap.cut") }));
    preview.scrollTop = 0;

    const policyNote = a.policy === "strict" ? t("ap.strict") : a.policy === "trusted" ? t("ap.trusted") : "";
    // A rule re-scored it: say what the engine itself found.
    const engine = r.engineLevel && r.engineLevel !== r.level
      ? t("ap.rescored", { engine: LEVEL_LABEL[r.engineLevel], level: LEVEL_LABEL[r.level] })
      : "";
    const ruleText = [policyNote, a.note, engine].filter(Boolean).join(" · ");
    ruleNote.title = a.policy === "strict" ? t("ap.strictHint") : "";
    ruleNote.replaceChildren();
    if (ruleText) ruleNote.append(icon(ICON.rule, 12), document.createTextNode(` ${ruleText}`));
    ruleNote.hidden = !ruleText;

    // A delete says whether there is a way back, before anybody decides.
    undoNote.hidden = !a.keeps;
    undoNote.replaceChildren();
    if (a.keeps) {
      const { files, changes, about, more } = a.keeps;
      const none = !files && !changes;
      const text = none
        ? t("ap.keepsNot")
        : more
          ? t("ap.keepsPart")
          : about || (files && changes)
            ? t("ap.keepsAll")
            : files
              ? t("ap.keeps", { n: files })
              : t("ap.keepsWork", { n: changes });
      undoNote.classList.toggle("no-way-back", none || more);
      undoNote.append(icon(none || more ? ICON.alert : ICON.undo, 13), h("span", { text }));
    }

    paintWhy(a, session);
    heard.paint((needsHold(r.level) && session?.sources) || []);
    notes.hidden = why.hidden && heard.el.hidden && ruleNote.hidden;
    // The worst of them is the headline; the others, and what more it has to say, are listed.
    const worst = r.findings[0];
    headline.textContent = headlineOf(a);
    headline.onmouseenter = worst ? () => pointAt(0) : null;
    headline.onmouseleave = worst ? () => pointAt(null) : null;
    findings.replaceChildren(
      ...r.findings.flatMap((f, i) =>
        i === 0 && !f.detail
          ? []
          : [
              h(
                "li",
                { class: `lvl-${f.level}`, onmouseenter: () => pointAt(i), onmouseleave: () => pointAt(null) },
                h("span", { class: "lamp", "aria-hidden": "true" }),
                // The colour says the level on screen; this says it aloud.
                h("span", { class: "sr-only", text: `${LEVEL_LABEL[f.level]}: ` }),
                h("span", { text: i === 0 ? f.detail! : f.detail ? `${f.label}: ${f.detail}` : f.label }),
              ),
            ],
      ),
    );
    const fate = worst ? fateOf(a) : null;
    const loses = !!a.writes?.was && a.writes.lines * 2 < a.writes.was;
    if (fate) findings.append(h("li", { class: loses ? "lvl-medium" : "lvl-low" }, h("span", { class: "lamp", "aria-hidden": "true" }), h("span", { text: fate })));
    if (!r.findings.length && loses) {
      findings.append(h("li", { class: "lvl-medium" }, h("span", { class: "lamp", "aria-hidden": "true" }), h("span", { text: t("ap.writesLess") })));
    }

    const hold = needsHold(r.level);
    sayOn(allowLabel, hold ? t("ap.holdAllow") : t("ap.allow"), far);
    // Asked nowhere else, and not to be allowed here: the button is there, and says why once it is pressed.
    const never = handOffOnly && place === "nowhere";
    if (never) allowLabel.textContent = t("ap.allow");
    allowBtn.setAttribute("aria-disabled", String(never));
    allowBtn.classList.toggle("needs-hold", hold && !never);
    allowBtn.hidden = handOffOnly && !never;
    // A session grant is an automatic approval: offer it only where Rust would
    // honour one, and say what it covers — for a write, the file.
    remember.checked = false;
    rememberText.textContent = t(`ap.remember.${r.kind}`);
    // A grant passes later requests up to the ceiling in force then (rules.rs),
    // so the tooltip names the ceiling, not a fixed level. With it off, no grant
    // is offered at all.
    const ceiling = State.settings.autoAllowMax;
    rememberRow.title =
      r.kind !== "write"
        ? t("ap.rememberTitle")
        : ceiling === "low" || ceiling === "medium"
          ? t("ap.rememberWriteTitle", { level: LEVEL_LABEL[ceiling] })
          : "";
  };

  /**
   * Lets the boxes that scroll grow into the room the panel has left —
   * the command first, then a file's content or the plan — and decides every
   * "there's more" cue in the same frame, before the island measures the card
   * (no cue that flashes, no island a size too tall).
   */
  const fit = () => {
    const boxes = [target, preview, planBox].filter((b): b is HTMLElement => !!b && b.offsetParent !== null);
    if (refit) {
      // New content: start from the stylesheet's heights. What it says goes before the room between it: a card that
      // would be too tall with that has less of it.
      refit = false;
      el.classList.remove("tight");
      for (const b of boxes) b.style.maxHeight = "";
      scroller.style.minHeight = "";
      el.classList.toggle("tight", el.offsetHeight - body.clientHeight + body.scrollHeight > CARD_MAX_H);
      for (const b of boxes) {
        b.style.maxHeight = "";
        baseHeight.set(b, parseFloat(getComputedStyle(b).maxHeight) || 0);
      }
    }
    // The headline and the first lines of the command stay, whatever stands below the card.
    const above = target.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
    const floor = shown?.kind === "permission" ? above + Math.min(target.offsetHeight, COMMAND_SEEN_H) + FADE_H : MIN_BOX_H;
    // (What it holds is asked for, not the body: that is never shorter than the room it has.)
    scroller.style.minHeight = `${Math.min(Math.round(floor), (special.hidden ? standard : special).offsetHeight)}px`;
    el.classList.remove("batch-shut");
    const open = el.classList.contains("batch-open");
    const rowsGone = !batchRow.hidden && !open && batchList.clientHeight < Math.min(20, batchList.scrollHeight);
    // Without a whole row of its list the tray is its headline, and says how to open it.
    el.classList.toggle("batch-shut", rowsGone);
    batchMore.hidden = !rowsGone && !open;
    let room = CARD_MAX_H - (el.offsetHeight - body.clientHeight + body.scrollHeight);
    if (room < -0.5) {
      // Something else on the card grew, or it holds more than it has room for:
      // give room back, the last box first — what was added first (so a box
      // being read keeps its scroll position), then a file's content or a plan
      // down to a few lines, so what is below it (the findings, the note) stays
      // in view rather than under a second "there's more". The
      // command keeps its own height.
      for (const deep of [false, true]) {
        for (const b of [...boxes].reverse()) {
          if (room >= -0.5) break;
          const base = baseHeight.get(b) ?? 0;
          const floor = deep && b !== target ? Math.min(base, MIN_BOX_H) : base;
          const give = Math.min(b.offsetHeight - floor, -room);
          if (give > 0.5) {
            b.style.maxHeight = `${b.offsetHeight - give}px`;
            room += give;
          }
        }
      }
    } else {
      for (const b of boxes) {
        if (room <= 0.5) break;
        const hidden = b.scrollHeight - b.clientHeight;
        if (hidden <= 1) continue;
        const grow = Math.min(room, hidden);
        b.style.maxHeight = `${b.offsetHeight + grow}px`;
        room -= grow;
      }
    }
    // The body's cue first: the boxes' own cues give way to it (`underBodyCue`).
    bodyCue.update();
    paintBodyCue();
    targetCue.update();
    previewCue.update();
    planCue?.update();
    lookAtBatch();
  };

  return {
    el,
    // The card's own height: up to the panel's cap, where its body scrolls and
    // the buttons stay in view.
    height: () => Math.max(200, HEADER_H + el.offsetHeight + VIEW_GAP),
    key: (key) => shown?.kind === "question" && /^[1-9]$/.test(key) && !!form?.pick(Number(key)),
    seen: (id) => front === id && performance.now() >= armedAt,
    about: () => (shown?.kind === "permission" ? [headline, target] : [head, special]),
    leave,
    left,
    sync() {
      // The next one waits until this one has gone; Rust hears of it when it is up.
      if (leaving) return;
      const a = State.currentApproval;
      if (!a) {
        // Answered: nothing here can act any more while the island moves on.
        shown = null;
        front = null;
        return;
      }
      const fresh = a !== shown;
      if (a !== shown) {
        shown = a;
        render(a);
        announce(a);
      } else if (shownHolds !== State.holdApprovals) {
        // Rust said this platform cannot vouch for a hold (`terminal_only`):
        // the same card, laid out without Allow.
        render(a);
      }
      syncOverlap(a, fresh);
      paintDenyMore(a);
      // Answers kept for requests that are gone go with them.
      for (const id of [...forms.keys(), ...planNotes.keys()]) {
        if (!State.approvals.some((x) => x.requestId === id)) {
          forms.delete(id);
          planNotes.delete(id);
        }
      }

      // The queue: where this one is, and arrows to look at the others.
      const list = inArrivalOrder();
      const pos = list.indexOf(a);
      pager.hidden = list.length < 2;
      pagePos.textContent = `${pos + 1}/${list.length}`;
      pager.title = t("ap.pagerTitle", { n: list.length });
      // An arrow is there where there is something to go to.
      prevBtn.disabled = pos <= 0;
      nextBtn.disabled = pos >= list.length - 1;

      // A riskier request behind this card: how many, and the way to the oldest.
      const queue = queueSummary(list, a.requestId);
      jumpTarget = queue.jump?.requestId ?? null;
      const nextJumpKey = queue.jump ? `${queue.jump.requestId}|${queue.level}|${queue.count}` : "";
      if (nextJumpKey !== jumpKey) {
        jumpKey = nextJumpKey;
        jumpRow.hidden = !queue.jump;
        if (queue.jump) {
          const critical = queue.jump.level === "critical";
          jumpRow.dataset.level = queue.jump.level;
          jumpText.textContent = t(critical ? "ap.waitCritical" : "ap.waitHigh", { n: queue.count });
          jumpLabel.textContent = t(critical ? "ap.jumpCritical" : "ap.jumpHigh");
        }
        refit = true;
      }

      // The batch tray lists what its one click would allow — low by every
      // count, and shown whole on its row — and says what is left out:
      // what a rule lowered, and file writes, whose content only their
      // own card shows.
      const lows = batchable();
      const lowered = State.approvals.filter((x) => x.kind === "permission" && x.risk.level === "low" && !isPlainLow(x)).length;
      const writes = State.approvals.filter((x) => isPlainLow(x) && !isBatchable(x)).length;
      const key = `${lows.map((x) => x.requestId).join("|")}#${a.requestId}#${lowered}#${writes}`;
      batchRow.hidden = lows.length < 2;
      if (key !== batchKey) {
        if (sending === "batch") endSending();
        batchKey = key;
        if (lows.length >= 2) renderBatch(lows, lowered, writes);
        else batchIds = [];
      }

      const w = State.cardWarning && State.cardWarning.requestId === a.requestId ? State.cardWarning.text : "";
      if (w !== warningText) {
        warningText = w;
        warning.replaceChildren();
        // The icon already says "warning"; drop a leading ⚠ from the message.
        if (w) warning.append(icon(ICON.alert, 14), document.createTextNode(` ${w.replace(/^⚠\s*/, "")}`));
      }
      warning.hidden = !w;

      watchRefusals(a);
      renderFoot(a);
      fit();

      // The card a person can see and act on: tell Rust, and take no
      // press for a moment — it may have come up under a moving pointer.
      const visible = State.mode === "expanded" && State.view === "approval";
      const nowFront = visible ? a.requestId : null;
      if (nowFront !== front) {
        front = nowFront;
        if (nowFront) {
          void IslandBridge.approvalShown(nowFront);
          arm();
        } else {
          // Folded away or covered: no press or hold carries over to its return.
          press = null;
          if (holdStart) holdReset();
        }
      }
      watchLayout();
    },
    tick() {
      if (!shown) return;
      paintTimer();
      // The notice ages with the card's own tick, and leaves once its change is
      // older than the window: sync() takes it down.
      if (overlapKey) {
        const found = findOverlap(shown, State.sessions, Date.now());
        const key = found ? `${found.session.id}|${found.change.t}|${found.others}` : "";
        if (key !== overlapKey) State.notify();
        else if (found) paintOverlapText(found.session.name, found.others, overlapAt);
      }
      if (note && note.until <= Date.now()) State.notify();
      watchLayout();
    },
  };
}

// ── Weekly recap ──────────────────────────────────────────────────────────────

/**
 * Last week's numbers from the history (State.recap): four counts, a bar a day,
 * then the busiest day, the serious requests, decision time and the top project
 * and tool. Project and tool names come from the history: text nodes only.
 */
function buildRecap(actions: ViewActions): ViewHost {
  const range = h("span", { class: "recap-range" });
  const head = h("div", { class: "recap-head" }, h("strong", { text: t("recap.title") }), range);
  const tiles = h("div", { class: "recap-tiles" });
  const bars = h("div", { class: "recap-bars" });
  const facts = h("ul", { class: "recap-facts" });
  const history = h("button", { class: "btn btn-ghost btn-small", text: t("recap.history"), onclick: () => actions.openSettings("gecmis") });
  const close = h("button", { class: "btn btn-primary btn-small", text: t("recap.close"), onclick: () => actions.back() });
  // The picture leaves the project's name out unless this is ticked.
  const withProject = h("input", { type: "checkbox", class: "check", id: "recap-with-project" }) as HTMLInputElement;
  const withProjectRow = h("label", { class: "recap-option", for: "recap-with-project" }, withProject, h("span", { text: t("recap.withProject") }));
  let card: ((project: boolean) => CardModel) | null = null;
  const save = h("button", {
    class: "btn btn-ghost btn-small",
    type: "button",
    text: t("recap.save"),
    title: t("recap.saveTip"),
    onclick: () => {
      const recap = State.recap;
      if (recap && card) actions.saveRecap(card(withProject.checked), recap.week);
    },
  });
  const el = h(
    "div",
    { class: "view view-recap" },
    head,
    tiles,
    bars,
    facts,
    withProjectRow,
    h("div", { class: "recap-foot" }, save, history, h("span", { class: "grow" }), close),
  );
  let shown = "";

  // Esc closes it, as it leaves the session view.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || !el.isConnected) return;
    if (State.mode !== "expanded" || State.view !== "recap") return;
    e.preventDefault();
    actions.back();
  });

  const dayName = (date: string, style: "long" | "short" | "narrow") => {
    const [y, m, d] = date.split("-").map(Number);
    return dateFormat({ weekday: style }, getLang()).format(new Date(y, m - 1, d));
  };

  return {
    el,
    height: () => Math.max(200, HEADER_H + el.offsetHeight + VIEW_GAP),
    sync() {
      const recap = State.recap;
      if (!recap) return;
      const key = `${recap.week}|${getLang()}|${recap.data.total}`;
      if (key === shown) return;
      shown = key;
      const r = recap.data;
      const fmt = dateFormat({ day: "numeric", month: "short" }, getLang());
      range.textContent = `${fmt.format(recap.starts[0])} – ${fmt.format(recap.starts[7] - 1)}`;

      const tile = (n: number, label: string, tone = "") =>
        h("div", { class: `recap-tile ${tone}` }, h("span", { class: "recap-n", text: String(n) }), h("span", { text: label }));
      tiles.replaceChildren(
        tile(r.total, t("recap.requests")),
        tile(r.allowed, t("recap.allowed"), r.allowed ? "ok" : ""),
        tile(r.denied, t("recap.denied"), r.denied ? "bad" : ""),
        tile(r.automatic, t("recap.automatic")),
      );

      const most = Math.max(1, ...r.days.map((d) => d.allow + d.deny + d.none));
      const busiest = busiestDay(r.days);
      bars.replaceChildren(
        ...r.days.map((d, i) => {
          const n = d.allow + d.deny + d.none;
          const fill = h("span", { class: "recap-fill" });
          fill.style.height = `${Math.round((n / most) * 100)}%`;
          return h(
            "div",
            {
              class: `recap-day${i === busiest ? " top" : ""}`,
              title: t("recap.dayTip", { day: dayName(d.date, "long"), n, allow: d.allow, deny: d.deny, none: d.none }),
            },
            h("span", { class: "recap-bar" }, fill),
            h("span", { class: "recap-dow", text: dayName(d.date, "narrow") }),
          );
        }),
      );
      bars.hidden = r.total === 0;

      const factLines = (project: boolean) => {
        const lines: string[] = [];
        if (r.total === 0) lines.push(t("recap.quiet"));
        if (busiest != null) {
          const d = r.days[busiest];
          lines.push(t("recap.busiest", { day: dayName(d.date, "long"), n: d.allow + d.deny + d.none }));
        }
        if (r.serious) lines.push(t("recap.serious", { n: r.serious }));
        if (r.unanswered) lines.push(t("recap.unanswered", { n: r.unanswered }));
        if (r.medianMs > 0) lines.push(t("recap.median", { d: duration(r.medianMs) }));
        if (project && r.topProject) lines.push(t("recap.topProject", { name: r.topProject[0], n: r.topProject[1] }));
        if (r.topTool) lines.push(t("recap.topTool", { name: r.topTool[0], n: r.topTool[1] }));
        return lines;
      };
      facts.replaceChildren(...factLines(true).map((line) => h("li", { text: line })));

      withProject.checked = false;
      withProjectRow.hidden = !r.topProject;
      const rangeText = range.textContent ?? "";
      card = (project) => ({
        title: t("recap.title"),
        range: rangeText,
        total: { n: r.total, label: t("recap.requests") },
        tiles: [
          { n: r.allowed, label: t("recap.allowed"), tone: "ok" },
          { n: r.denied, label: t("recap.denied"), tone: "bad" },
          { n: r.automatic, label: t("recap.automatic") },
        ],
        days: r.days.map((d) => ({ n: d.allow + d.deny + d.none, label: dayName(d.date, "short") })),
        facts: factLines(project),
        foot: t("recap.cardFoot"),
      });
    },
  };
}

// ── Greeting placeholder (the canvas lives in the island) ────────────────────

function buildGreeting(): ViewHost {
  const el = h("div", { class: "view view-greeting" });
  return { el, height: () => 150, sync() {} };
}

export function buildViews(actions: ViewActions): { header: ViewHost; views: Map<IslandView, ViewHost> } {
  return {
    header: buildHeader(actions),
    views: new Map<IslandView, ViewHost>([
      ["greeting", buildGreeting()],
      ["overview", buildOverview(actions)],
      ["session", buildSession(actions)],
      ["empty", buildEmpty(actions)],
      ["picture", buildPicture(actions)],
      ["made", buildMadeView(actions)],
      ["recap", buildRecap(actions)],
      ["news", buildNews(actions)],
      ["first", buildFirst(actions)],
      ["approval", buildApproval(actions)],
      ["ask", buildAsked(actions)],
      [
        "assistant",
        buildAssistant({
          back: () => actions.back(),
          collapse: () => actions.collapse(),
          openAssistant: () => actions.openAssistant(),
          showSession: (id) => actions.showSession(id),
          togglePause: () => actions.togglePause(),
          toggleDnd: () => actions.toggleDnd(),
          openSettings: (tab) => actions.openSettings(tab),
          mood: (m) => actions.assistantMood(m),
          react: (e) => actions.react(e),
        }),
      ],
    ]),
  };
}
