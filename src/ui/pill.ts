// The folded island: one line on what matters most right now, as wide as it takes.
//
// While it has something to say, the words get the room: the row of small
// mascots steps back to the one session it speaks of. With nothing to say it is
// short, because it stands where other programs have their tabs and titles.

import { Agenda } from "../core/agenda";
import { sinceName, spanTo } from "../core/agenda-said";
import { askingElsewhere, asksYou, byNeed } from "../core/attention";
import type { CalendarEvent } from "../core/bridge";
import { Computer } from "../core/controls";
import { tickLine } from "../core/edit-ticker";
import { Events } from "../core/events";
import { handsOn } from "../core/hands";
import { queueSummary } from "../core/queue-summary";
import { filling, questions, unseen } from "../core/said";
import { Shelf } from "../core/shelf";
import { State, handBackTo, type FlashTone, type Session } from "../core/state";
import { colon, fmtPercent } from "../i18n/core";
import { placed, t } from "../i18n/island";
import { PILL_LINE, PILL_MAX, PILL_MIN } from "../island/layout";
import { saidBy, SAYS } from "./asked";
import { awakeSays, CONTROL_ICONS } from "./cards/controls";
import { joinName } from "./cards/day-event";
import { BELL } from "./cards/day-line";
import { LINE_ICONS } from "./cards/shared";
import { calmLine } from "./dock";
import { h, icon } from "./dom";
import { farIcon } from "./far-mark";
import { plainly } from "./island-reveal";
import { limitChip } from "./limit-text";
import { isStale, mini } from "./minis";
import { sayIn, signOf } from "./signs";
import { agentName, canStopNow } from "./tell";
import { pillSign, talkLine } from "./talk-sign";
import { overLine } from "./turn-line";

/** Small mascots on the pill; the rest of the sessions are a "+3". */
const MINIS = 4;
/** What the text is given beyond its own width: rounding, and a letter that leans over its end. */
const SLACK = 3;
/** Its width keeps to steps, so that a word more or less doesn't have it breathing. */
const GRID = 12;
/** It grows at once, and shrinks only once it has had room to spare for this long. */
export const SHRINK_AFTER_MS = 2_500;

const ALERT = "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z";
const MOON = "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z";
const STOP = "M6 6h12v12H6z";

export interface Said {
  text: string;
  tone: FlashTone | "hear" | "";
  /** Whose news it is; null when it is about nobody, or about many. */
  who: Session | null;
  /** It speaks of something that waits or has just happened, not of the ordinary state of things. */
  news: boolean;
  /** `who` has its hands on the user's computer: a stop stands beside the words. */
  hands?: boolean;
  edit?: ReturnType<typeof tickLine>;
  /** Words of Nobi's own: where one line is too short for them they take more. What the user wrote is cut instead. */
  whole?: boolean;
  /** It says how long ago something was: to be looked at again by the minute. */
  ages?: boolean;
  /** A meeting that can be joined from here. */
  join?: CalendarEvent;
  /** How far something is that a script does, 0 to 1. */
  done?: number;
}

/** What a turn ended with, in its agent's own words: they give way where the line is too short, whose they are doesn't. */
const putBy = (s: Session, asks: string): Said => ({ text: `${s.name}${colon()}${asks}`, tone: "warn", who: s, news: true, whole: false });

/** What the pill says. `calm`: the line of the cards (date, weather, agenda, music), asked for only when it is shown. */
export function pillSays(now: number, calm: () => string | undefined): Said {
  const { approvals, sessions } = State;
  const flash = State.flash && State.flash.until > now ? State.flash : null;
  const say = (text: string, tone: Said["tone"] = "", who: Session | null = null): Said => ({ text, tone, who, news: true, whole: true });
  if (approvals.length) {
    // A waiting request outranks any passing message, and the whole queue speaks,
    // not just the card at its front: a critical request behind a low one is said here.
    const front = State.session(approvals[0].sessionId) ?? null;
    const queue = queueSummary(approvals, null);
    const late = approvals.find((a) => a.lastCall);
    if (late) {
      const who = State.session(late.sessionId) ?? null;
      return say(t("cp.lastCall", { name: who?.name ?? t("session.generic") }), queue.level ? "error" : "warn", who);
    }
    if (queue.level) {
      const [all, some] = queue.level === "critical" ? (["cp.critical", "cp.queueCritical"] as const) : (["cp.high", "cp.queueHigh"] as const);
      const rest = queue.total - queue.count;
      return say(rest ? t(some, { k: queue.count, n: rest }) : t(all, { n: queue.count }), "error", front);
    }
    if (approvals.length > 1) return say(t("cp.waitingMany", { n: approvals.length }), "warn", front);
    const { kind } = approvals[0];
    const key = kind === "question" ? "toast.question" : kind === "plan" ? "toast.plan" : "toast.approval";
    return say(t(key, { name: front?.name ?? t("session.generic") }), "warn", front);
  }
  if (flash) {
    const who = (flash.who && State.session(flash.who)) || null;
    const asks = who && asksYou(who);
    return asks ? putBy(who, asks) : say(flash.text, flash.tone, who);
  }
  if (State.paused) return { ...say(t("cp.paused")), news: false };
  // A script's or an agent's own question, which can be answered here.
  const asked = State.waitingAsk;
  if (asked) {
    const { length } = questions(State.said);
    return { ...say(length > 1 ? t("said.many", { n: length }) : t("said.asks", { name: saidBy(asked) }), "said"), whole: false };
  }
  const asking = askingElsewhere(sessions);
  const put = sessions.filter((s) => s.fresh && asksYou(s));
  if (put.length + asking.length > 1 && put.length) return say(t("hdr.needs", { n: put.length + asking.length }), "warn");
  if (put.length) return putBy(put[0], asksYou(put[0])!);
  if (asking.length === 1) return say(asking[0].limit ? overLine(asking[0], now) : placed("fl.asksThere", handBackTo(asking[0]), { name: asking[0].name }), "warn", asking[0]);
  if (asking.length) return say(t("hdr.elsewhere", { n: asking.length }), "warn");
  // Somebody talks with the mascot. The sign for the microphone stands beside whatever else is said here.
  if (State.talk) return say(talkLine(), State.talk.state === "muted" ? "" : "hear");
  // Somebody else has the mouse, for as long as that takes: before a reminder, which can wait.
  const last = (a: Session, b: Session) => (b.hands?.at ?? 0) - (a.hands?.at ?? 0);
  const [mover] = sessions.filter((s) => handsOn(s, now)).sort(last);
  if (mover) {
    const text = mover.stopping ? t("stop.going") : t(`cp.hands.${handsOn(mover, now)!}`, { agent: agentName(mover) });
    return { ...say(text, "", mover), hands: canStopNow(mover) && !mover.stopping };
  }
  // What is about to begin, or has just begun; then a reminder, which stands here for an hour if nobody answers
  // it, and as a sign from then on. While it is quiet, in the ordinary colour.
  const [event] = Events.waiting(new Date(now));
  if (event) {
    const text = `${Events.title(event)} · ${spanTo(event.start, new Date(now))}`;
    return { ...say(text, State.isQuiet ? "" : "warn"), news: !State.isQuiet, whole: false, ages: true, join: event.meet ? event : undefined };
  }
  const [note] = Agenda.calling(new Date(now));
  if (note) {
    const what = `${note.text} · ${sinceName(note, new Date(now))}`;
    const { length } = Agenda.waiting(new Date(now));
    const text = length > 1 ? t("cp.notes", { n: length, what }) : what;
    return { ...say(text, State.isQuiet ? "" : "warn"), news: !State.isQuiet, whole: false, ages: true };
  }
  // Nobody is on watch, whatever the agents do. Before anything that comes from them, which is old by now.
  if (State.outOfReach) return say(State.outOfReach.says, "error");
  // What a script is at, but for the moment an agent's edit is named in.
  const work = filling(State.said);
  const fills: Said | null = work && {
    text: `${plainly(work.title)} · ${fmtPercent(Math.floor(work.percent))}`, tone: "", who: null, news: false, done: work.percent / 100,
  };
  if (!sessions.length) return fills ?? { text: calm() || t("cp.idle"), tone: "", who: null, news: false };
  const edit = tickLine(State.tick, now, sessions.length, t("step.created"));
  if (edit) return { ...say(edit.label, "info"), whole: false, edit };
  if (fills) return fills;
  // Live work only: a session silent for minutes no longer counts as working, as on its row.
  const working = sessions.filter((s) => (s.state === "working" || s.state === "thinking") && !isStale(s, now)).length;
  if (working) return { text: t("cp.working", { w: working, n: sessions.length }), tone: "", who: null, news: false };
  // Nobody works any more, and somebody left something to look at.
  const done = sessions.filter((s) => s.fresh).sort(byNeed);
  if (done.length > 1) return say(t("cp.done", { n: done.length }), "ok");
  if (done.length) {
    const failed = done[0].state === "error" || done[0].state === "ratelimit";
    return say(overLine(done[0], now), failed ? (done[0].limit?.goesOn ? "warn" : "error") : "ok", done[0]);
  }
  return { text: calm() || t("cp.sessions", { n: sessions.length }), tone: "", who: null, news: false };
}

export interface Pill {
  el: HTMLElement;
  sync(): void;
  /** How wide it wants to be, and on how many lines. */
  width(): number;
  lines(): number;
}

export interface PillActions {
  /** A press on it that isn't a mouse's (a screen reader's, a key's). */
  open(): void;
  /** It says something else by itself, while the island may sleep. */
  refit(): void;
  /** Stops the agent it speaks of. */
  stop(sessionId: string): void;
  /** The pointer has come to a button of its own: the island stays as it is. */
  stay(): void;
}

export function buildPill({ open, refit, stop, stay }: PillActions): Pill {
  const text = h("span", { class: "compact-said" });
  const box = h("span", { class: "compact-text" }, text);
  // A HIGH or CRITICAL request waits: a sign next to the words, not colour alone.
  const risk = h("span", { class: "compact-risk", "aria-hidden": "true", hidden: true }, icon(ALERT, 12));
  const quiet = h("span", { class: "compact-quiet", title: t("cp.quiet") }, icon(MOON, 12));
  // The computer is kept awake: somebody may have forgotten.
  const cup = h("span", { class: "compact-awake", hidden: true }, icon(CONTROL_ICONS.cup, 12));
  // A reminder nobody has answered in an hour: it stands first on the day card.
  const bell = h("span", { class: "compact-bell", hidden: true }, icon(BELL, 12));
  // So many files lie on the shelf.
  const things = h("span");
  const shelf = h("span", { class: "compact-shelf", hidden: true, onpointerdown: () => { Shelf.open = true; } }, icon(LINE_ICONS.shelf, 13), things);
  // So many questions the user has set aside, or so much was said that they haven't seen.
  const linesSaid = h("span");
  const saidSign = h("span", { class: "compact-says", hidden: true }, icon(SAYS, 13), linesSaid);
  const row = h("span", { class: "compact-minis" });
  // The small form (way.ts): how many wait or work, or a lamp. Of a risky request the sign, not colour alone.
  const few = h("span", { class: "compact-few", "aria-hidden": "true" });
  const [alarm, rings, asks] = [icon(ALERT, 13), icon(BELL, 13), icon(SAYS, 13)];
  const more = h("span", { class: "compact-more", hidden: true });
  // A plan window close to its cap (limits.ts PILL_FROM): seen without opening.
  const limit = h("span", { class: "compact-limit", hidden: true });
  // The live edit ticker's counts: lines added and removed by the edit it names.
  const added = h("span", { class: "compact-added" });
  const removed = h("span", { class: "compact-removed" });
  const delta = h("span", { class: "compact-delta", hidden: true }, added, removed);
  const stopBtn = h("button", { class: "compact-stop", type: "button", tabindex: "-1", hidden: true, onmouseenter: stay }, icon(STOP, 9), t("stop.one"));
  let mover: Session | null = null;
  stopBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (mover) stop(mover.id);
  });
  const joinBtn = h("button", { class: "compact-join", type: "button", tabindex: "-1", hidden: true, onmouseenter: stay });
  let meeting: CalendarEvent | undefined;
  joinBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    // No browser to be opened: the day card has its row.
    if (meeting) void Events.join(meeting).then((ok) => { if (!ok) open(); });
  });
  // Somebody talks with the mascot: said beside whatever else there is.
  const talk = pillSign();
  const el = h("div", { id: "compact", role: "button", tabindex: "-1", "aria-expanded": "false" }, risk, talk.el, box, stopBtn, joinBtn, delta, limit, quiet, cup, bell, shelf, saidSign, row, more, few);
  // The mouse opens it on the press (island.ts); whatever comes without one, a screen reader's say, comes here.
  el.addEventListener("click", (e) => {
    if ((e as MouseEvent).detail === 0) open();
  });
  const again = () => {
    if (!el.isConnected) return;
    pill.sync();
    refit();
  };
  const calm = calmLine(again);
  let shown = "";
  let ages: number | undefined;
  let wide = PILL_MIN;
  let lines = 1;
  const put = (node: HTMLElement, said: string) => {
    if (node.textContent !== said) node.textContent = said;
  };
  const pill: Pill = {
    el,
    sync() {
      const now = Date.now();
      const said = pillSays(now, calm);
      // The next minute begins, give or take a frame.
      if (said.ages) ages ??= window.setTimeout(() => { ages = undefined; if (State.mode === "compact") again(); }, 60_050 - (now % 60_000));
      sayIn(text, said.text);
      box.dataset.tone = said.tone;
      el.classList.toggle("fills", said.done !== undefined);
      if (said.done !== undefined) el.style.setProperty("--done", said.done.toFixed(3));
      mover = said.hands ? said.who : null;
      stopBtn.hidden = !mover;
      meeting = said.join;
      joinBtn.hidden = !meeting;
      if (meeting) {
        put(joinBtn, joinName(meeting));
        joinBtn.title = meeting.meet ?? "";
      }
      if (mover) stopBtn.title = t("stop.oneTitle", { agent: agentName(mover) });
      const { edit } = said;
      delta.hidden = !edit;
      if (edit) {
        put(added, edit.added);
        put(removed, edit.removed);
        removed.hidden = !edit.removed;
      }
      const whole = signOf(edit ? `${edit.label} ${edit.added} ${edit.removed}`.trimEnd() : said.text).text;
      if (box.title !== whole) box.title = whole;
      if (el.getAttribute("aria-label") !== whole) el.setAttribute("aria-label", whole);
      risk.hidden = !(State.approvals.length && said.tone === "error");
      const waiting = State.approvals.length;
      const working = State.sessions.filter((s) => (s.state === "working" || s.state === "thinking") && !isStale(s, now)).length;
      const calls = !State.isQuiet && Agenda.calling(new Date(now)).length + Events.waiting(new Date(now)).length > 0;
      const asked = questions(State.said).length;
      const sign = !risk.hidden || (!waiting && State.outOfReach) ? alarm : waiting ? null : asked ? asks : calls ? rings : null;
      few.dataset.tone = sign === alarm ? "error" : sign === asks ? "said" : waiting || calls ? "warn" : "";
      for (const other of [alarm, rings, asks]) if (sign !== other) other.remove();
      if (sign) few.replaceChildren(sign);
      else put(few, waiting ? String(waiting) : working > 1 ? String(working) : "");
      talk.sync();
      quiet.style.display = State.isQuiet ? "" : "none";
      const awake = Computer.awake(now);
      cup.hidden = !awake;
      if (awake) cup.title = awakeSays(awake);
      const [left] = Agenda.calling(new Date(now)).length ? [] : Agenda.waiting(new Date(now));
      bell.hidden = !left;
      if (left) bell.title = `${left.text} · ${sinceName(left, new Date(now))}`;
      const { length } = Shelf.tiles();
      shelf.hidden = !length;
      put(things, String(length));
      shelf.title = t("shelf.many", { n: length });
      const [aside, news] = [State.waitingAsk ? 0 : asked, unseen(State.said, State.saidSeen)];
      // Not beside the words it stands for.
      saidSign.hidden = !(aside + news) || said.tone === "said";
      put(linesSaid, String(aside || news));
      saidSign.title = aside ? t("said.many", { n: aside }) : t("said.new", { n: news });
      const chip = limitChip(State.plans, now);
      // Not beside words that say it already.
      limit.hidden = !chip || chip.lines.includes(said.text);
      if (chip) {
        put(limit, chip.text);
        limit.title = chip.title;
        limit.dataset.tone = chip.tone;
      }

      const row_ = said.news ? (said.who ? [said.who] : []) : [...State.sessions].sort(byNeed).slice(0, MINIS);
      const next = row_.map((s) => s.id).join("|");
      if (next !== shown) {
        shown = next;
        const far = said.news ? said.who?.far : null;
        row.replaceChildren(...row_.map((s) => mini(s, 16)), ...(far ? [farIcon(far, 12)] : []));
      }
      row.hidden = !row_.length;
      const extra = said.news ? 0 : State.sessions.length - row_.length;
      more.hidden = extra <= 0;
      if (extra > 0) {
        put(more, `+${extra}`);
        more.title = t("cp.sessions", { n: State.sessions.length });
      }
      // The words' own width on one line, whatever room they have now, and all that stands beside them. In the
      // small form they have none.
      const narrow = el.offsetWidth < PILL_MIN;
      if (narrow) el.style.minWidth = `${PILL_MAX}px`;
      box.classList.remove("long");
      text.style.width = "";
      const beside = el.offsetWidth - box.clientWidth;
      const need = Math.ceil((beside + text.offsetWidth + SLACK) / GRID) * GRID;
      wide = Math.max(PILL_MIN, Math.min(PILL_MAX, need || 0));
      // A message of ours that is longer than the widest pill: as many lines as it takes there.
      const long = !!said.whole && need > PILL_MAX;
      if (long) {
        box.classList.add("long");
        text.style.width = `${PILL_MAX - beside}px`;
      }
      lines = long ? Math.max(1, Math.round(text.offsetHeight / PILL_LINE)) : 1;
      if (narrow) el.style.minWidth = "";
      el.style.setProperty("--lines", String(lines));
    },
    width: () => wide,
    lines: () => lines,
  };
  return pill;
}
