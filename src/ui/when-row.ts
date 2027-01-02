// When the agent in the launcher starts: now, as ever, or later, which is folded away behind the clock beside the button.
// At a time, in the words when.ts reads; once the limit of its plan is over; when another session is done; and how often.

import { Computer } from "../core/controls";
import type { Starts } from "../core/planned";
import { momentSaid, startsSaid, typedAs } from "../core/planned-said";
import { resetsNext } from "../core/plan-stop";
import { momentIn, rhythmOf, RHYTHMS, startsAt, type Rhythm } from "../core/starts";
import { State, type Session } from "../core/state";
import { getLang } from "../i18n/core";
import { p } from "../i18n/planned";
import { h, icon, refocus, rovingKeys } from "./dom";

export const CLOCK_ICON = "M12 21a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5v5l3.2 2";
const CHECK_ICON = "M5 12.5l4.5 4.5L19 7";
const PLUS_ICON = "M12 5v14M5 12h14";
/** So many sessions can be waited for from here: those that are at work, the last one first. */
const MOST_NAMED = 3;
/** What is further off than that keeps no computer awake (planned.rs `A_DAY`). */
const A_DAY = 24 * 3_600_000;

export interface Later {
  /** null: no moment has been read yet. */
  when: Starts | null;
  name: string;
  awake: boolean;
}

export interface WhenRow {
  /** Beside the button of the box. */
  clock: HTMLButtonElement;
  el: HTMLElement;
  /** There is somebody to start, in a project. `agent`: who, by its id. */
  show(on: boolean, agent: string): void;
  /** null: now. */
  later(): Later | null;
  /** The cursor goes where the time is typed: that is still missing. */
  ask(): void;
  /** Later, whenever that is. */
  unfold(): void;
  /** This stands there, to be changed. */
  set(when: Starts, more?: { name?: string; awake?: boolean }): void;
  /** Now again, and folded away. */
  clear(): void;
}

export interface WhenHost {
  /** It is taller or smaller, or the button says something else. */
  changed(): void;
  /** The cursor goes back to the message. */
  back(): void;
  /** As if the button had been pressed. */
  enter(): void;
  /** Its user has folded it away: what stands in the box is for now. */
  now(): void;
}

/** One that is at work: its turn will be over. */
const works = (s: Session): boolean => !s.over && s.state !== "idle";

type Kind = "now" | Starts["on"];

export function buildWhenRow({ changed, back, enter, now: isNow }: WhenHost): WhenRow {
  let on = false;
  let agent = "";
  let open = false;
  let kind: Kind = "now";
  /** What is waited for. */
  let session: { id: string; name: string } | null = null;
  /** Chosen below the field, and not typed in it. */
  let rhythm: Rhythm | null = null;
  /** As it stood there when somebody began to change it, until they touch it. */
  let given: Starts | null = null;
  let touched = true;
  let awake = false;
  let shown = "";

  const clock = h("button", { type: "button", class: "icon-btn asst-clock", title: p("when"), "aria-label": p("when"), "aria-expanded": "false" }, icon(CLOCK_ICON, 16));
  const choices = h("div", { class: "asst-choices", role: "radiogroup", "aria-label": p("when") });
  const side = h("span", { class: "when-awake" });
  const line = (attrs: Record<string, string>) => h("input", { type: "text", spellcheck: "false", autocomplete: "off", ...attrs });
  const field = line({ class: "bounds-line when-field", placeholder: p("place"), "aria-label": p("at") });
  const understood = h("span", { class: "when-said", role: "status" });
  const often = h("div", { class: "asst-choices", role: "radiogroup" });
  const name = line({ class: "bounds-line when-name", placeholder: p("name"), "aria-label": p("name"), maxlength: "60" });
  const timed = h("div", { class: "when-line" }, field, understood);
  const sheet = h("div", { class: "when-sheet", hidden: true }, timed, h("div", { class: "when-line" }, often, name, side));
  const el = h("div", { class: "notes", hidden: true }, h("div", { class: "asst-row" }, icon(CLOCK_ICON, 14), choices), sheet);

  /** When the limit of its plan is over next, as far as anybody knows. */
  const resets = (now: number) => (agent === "claude" || agent === "codex" ? resetsNext(State.plans[agent] ?? null, now) : null);

  function starts(now = new Date()): Starts | null {
    switch (kind) {
      case "now": return null;
      case "limit": {
        const at = resets(now.getTime()) ?? (given?.on === "limit" ? given.at : 0);
        return at > now.getTime() ? { on: "limit", at } : null;
      }
      case "after": return session && { on: "after", session: session.id, name: session.name };
      default: {
        if (!touched && given) return given.on === "time" && given.at <= now.getTime() ? null : given;
        const read = momentIn(field.value, now, getLang(), true);
        if (!read) return null;
        // Another hour of the same days.
        if (!rhythm && !read.moment.repeat && given?.on === "again") return { ...given, time: read.moment.time };
        return startsAt(read.moment, rhythm, now);
      }
    }
  }

  /** Chosen with an arrow key the focus stays on the chip; a press gives the cursor to the field, or back to the message. */
  const choose = (to: Kind, of: { id: string; name: string } | null = null) => {
    [kind, session] = [to, of];
    paint();
  };
  const chooseOften = (to: Rhythm) => {
    [rhythm, touched] = [to, true];
    paint();
  };
  const goOn = () => (kind === "time" ? field.focus() : back());
  interface Chip {
    key: string;
    text: string;
    is: boolean;
    choose(): void;
  }
  const row = (wrap: HTMLElement, chips: Chip[], pressed: () => void) => {
    // None of them may be it: the keys find the first one then.
    const stop = Math.max(0, chips.findIndex(({ is }) => is));
    refocus(wrap, chips.map(({ key, text, is, choose }, i) => h("button", {
      type: "button", class: `asst-chip${is ? " on" : ""}`, role: "radio", "aria-checked": String(is), tabindex: i === stop ? 0 : -1, "data-key": key, title: text,
      onclick: () => { choose(); pressed(); },
    }, h("span", { text }))));
    chosen.set(wrap, new Map(chips.map(({ key, choose }) => [key, choose])));
  };
  const chosen = new Map<HTMLElement, Map<string, () => void>>();
  for (const wrap of [choices, often]) rovingKeys(wrap, '[role="radio"]', (it) => chosen.get(wrap)?.get(it.dataset.key ?? "")?.());

  function paint() {
    const now = new Date();
    el.hidden = !on || !open;
    const when = starts(now);
    const isTimed = kind === "time" || kind === "again";
    const at = resets(now.getTime()) ?? (kind === "limit" && given?.on === "limit" ? given.at : null);
    // The one that was chosen stays there, whatever it does by now.
    const named = State.sessions.filter(works).sort((a, b) => b.lastEventAt - a.lastEventAt).slice(0, MOST_NAMED).map(({ id, name }) => ({ id, name }));
    const all = !session || named.some(({ id }) => id === session!.id) ? named : [session, ...named.slice(0, MOST_NAMED - 1)];
    const again = when?.on === "again" ? when : !when && given?.on === "again" ? given : null;
    const lit = again ? rhythmOf(again.rule) : rhythm ?? "once";
    const canWake = kind !== "now" && when?.on !== "again" && Computer.now()?.cup !== false && !(when?.on === "time" && when.at > now.getTime() + A_DAY);
    const key = JSON.stringify([getLang(), on, open, kind, at, all, session, lit, canWake, awake, when && startsSaid(when, now)]);
    clock.hidden = !on;
    clock.classList.toggle("on", kind !== "now");
    clock.setAttribute("aria-expanded", String(open));
    if (key === shown) return;
    shown = key;
    row(choices, [
      { key: "now", text: p("now"), is: kind === "now", choose: () => choose("now") },
      { key: "time", text: p("at"), is: isTimed, choose: () => choose("time") },
      ...(at ? [{ key: "limit", text: kind === "limit" ? `${p("limit")} · ${momentSaid(at, now)}` : p("limit"), is: kind === "limit", choose: () => choose("limit") }] : []),
      ...all.map((one) => ({ key: one.id, text: p("after", { name: one.name }), is: kind === "after" && session?.id === one.id, choose: () => choose("after", one) })),
    ], goOn);
    refocus(side, canWake ? [h("button", {
      type: "button", class: `asst-chip asst-with${awake ? " on" : ""}`, "aria-pressed": String(awake), "data-key": "awake",
      onclick: () => { awake = !awake; paint(); back(); },
    }, icon(awake ? CHECK_ICON : PLUS_ICON, 11), h("span", { text: p("awake") }))] : []);
    sheet.hidden = kind === "now";
    timed.hidden = often.hidden = !isTimed;
    understood.textContent = isTimed && when ? startsSaid(when, now) : "";
    row(often, RHYTHMS.map((one) => ({ key: one, text: p(one), is: lit === one, choose: () => chooseOften(one) })), () => (field.value ? back() : field.focus()));
    name.hidden = !isTimed || lit === "once";
    changed();
  }

  field.addEventListener("input", () => {
    // What is typed there counts for more than what was chosen before.
    if (momentIn(field.value, new Date(), getLang(), true)?.moment.repeat) rhythm = null;
    touched = true;
    paint();
  });
  for (const it of [field, name]) {
    it.addEventListener("keydown", (e) => {
      if (e.key === "Escape") return;
      // Its keys are its own, but for the one that is the button's.
      e.stopPropagation();
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      if (starts()) enter();
    });
  }
  clock.addEventListener("click", () => {
    if (open) {
      clear();
      isNow();
    } else {
      open = true;
      choose("time");
    }
    goOn();
  });

  function clear() {
    [open, kind, session, rhythm, given, touched, awake] = [false, "now", null, null, null, true, false];
    field.value = name.value = "";
    paint();
    // What is folded away is measured anew.
    changed();
  }

  return {
    clock,
    el,
    show(is, who) {
      [on, agent] = [is, who];
      paint();
    },
    later: () => (open && kind !== "now" ? { when: starts(), name: name.hidden ? "" : name.value.trim(), awake } : null),
    ask: () => field.focus(),
    unfold() {
      if (kind !== "now") return;
      open = true;
      choose("time");
    },
    set(when, more = {}) {
      [open, kind, session, rhythm] = [true, when.on, when.on === "after" ? { id: when.session, name: when.name } : null, null];
      [given, touched, awake] = [when, false, !!more.awake];
      field.value = when.on === "time" && when.at <= Date.now() ? "" : typedAs(when);
      name.value = more.name ?? "";
      shown = "";
      paint();
    },
    clear,
  };
}
