// The computer's own controls, a row under the system card's readings: how loud it is and where the
// sound comes out, the microphone, staying awake, dark or light, the light of the screen, the lock
// and a picture of the screen. What this computer hasn't got has no button.
//
// Two of them ask back, which loudspeaker and awake for how long: the answers stand in the place of
// the readings until one is chosen.

import type { Awake, ControlDeed } from "../../core/bridge";
import { Computer, oneAtATime } from "../../core/controls";
import { spanName } from "../../core/when-said";
import { fmtPercent } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h, icon } from "../dom";
import { put } from "./shared";

// Stroked 24×24 paths for `icon()`.
export const CONTROL_ICONS = {
  sound: "M4 9.5h3.5L12 6v12l-4.5-3.5H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  silent: "M4 9.5h3.5L12 6v12l-4.5-3.5H4zM16.5 9.5l5 5M21.5 9.5l-5 5",
  output: "M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z",
  mic: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21",
  micOff: "M9 9v2a3 3 0 0 0 4.6 2.5M15 10V6a3 3 0 0 0-5.7-1.3M5.5 11a6.5 6.5 0 0 0 10 5.5M18.2 13a6.5 6.5 0 0 0 .3-2M12 17.5V21M4 4l16 16",
  cup: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 5h-2M8 3v2.5M12 3v2.5",
  half: "M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18",
  light: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M5 5l1.5 1.5M17.5 17.5 19 19M2.5 12h2M19.5 12h2M5 19l1.5-1.5M17.5 6.5 19 5",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  shot: "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
} as const;

/** "21:40" */
const clock = (at: number) => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** Until when it stays awake, as short as it goes; "" where there is no such time. */
export const awakeUntil = (awake: Awake | null) => (awake?.until != null ? clock(awake.until) : "");

/** What keeps the computer awake, in a few words. */
export function awakeSays(awake: Awake): string {
  if (awake.until != null) return t("w.ctl.awakeUntil", { time: clock(awake.until) });
  return t(awake.agents ? "w.ctl.awakeAgents" : "w.ctl.awakeAlways");
}

/** For how long it can be asked to stay awake, in minutes. */
export const AWAKE_FOR = [30, 60, 120] as const;

/** How far a wheel turns for one percent: a notch is four to seven, by the system. */
const TURN = 15;

/** A button whose picture, name and state follow what it is about. */
function key(cls: string, press: () => void) {
  const picture = h("span", { class: "ctl-icon" });
  const text = h("span", { class: "ctl-text", hidden: true });
  const el = h("button", { type: "button", class: `ctl-key ${cls}`, onclick: press }, picture, text);
  let path = "";
  return {
    el,
    /** `on`: it is lit, because it isn't as usual; undefined where that says nothing. */
    set(next: string, name: string, on?: boolean, says = "") {
      if (path !== next) {
        path = next;
        picture.replaceChildren(icon(next, 15));
      }
      if (el.title !== name) {
        el.title = name;
        el.setAttribute("aria-label", name);
      }
      if (on !== undefined) el.setAttribute("aria-pressed", String(on));
      el.classList.toggle("on", on === true);
      put(text, says);
      text.hidden = !says;
    },
  };
}

/** A level that is drawn along, or turned with the wheel. `mark` stands at its beginning. */
function slide(name: string, mark: HTMLElement, send: (to: number) => Promise<unknown>) {
  const fill = h("span", { class: "ctl-fill" });
  const number = h("span", { class: "ctl-number" });
  const range = h("input", { type: "range", class: "ctl-range", min: 0, max: 100, step: 1, "aria-label": name });
  const el = h("div", { class: "ctl-slide", title: name }, fill, range, mark, number);
  const tell = oneAtATime(send);
  let level = 0;
  let held = false;
  let turned = 0;
  const show = (to: number) => {
    level = to;
    fill.style.width = `${Math.min(100, to)}%`;
    put(number, fmtPercent(to));
    range.setAttribute("aria-valuetext", fmtPercent(to));
  };
  const change = (to: number) => {
    show(to);
    tell(to);
  };
  range.addEventListener("pointerdown", () => { held = true; });
  for (const end of ["pointerup", "pointercancel", "change", "blur"]) range.addEventListener(end, () => { held = false; });
  range.addEventListener("input", () => change(Number(range.value)));
  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    // Some mice count lines, three to a notch.
    turned -= e.deltaMode ? e.deltaY * 34 : e.deltaY;
    const by = Math.trunc(turned / TURN);
    if (!by) return;
    turned -= by * TURN;
    const to = Math.max(0, Math.min(100, level + by));
    range.value = String(to);
    change(to);
  }, { passive: false });
  return {
    el,
    /** What the system says; not while a hand is on it. */
    set(to: number) {
      if (held) return;
      if (to !== level || !number.textContent) show(to);
      if (Number(range.value) !== Math.min(100, to)) range.value = String(to);
    },
  };
}

export interface ControlRow {
  el: HTMLElement;
  /** The answers to choose from, for the place of the readings. */
  choice: HTMLElement;
  /** `shown`: the card is open. Says whether there is something to choose. */
  draw(shown: boolean): boolean;
}

/** `redraw`: a choice has opened or is over. */
export function buildControls(redraw: () => void): ControlRow {
  /** What is asked back. */
  let asks: "" | "output" | "awake" = "";
  let drawn = "";
  const act = (deed: ControlDeed) => void Computer.act(deed);
  const ask = (what: typeof asks) => {
    asks = asks === what ? "" : what;
    redraw();
  };

  const silence = key("ctl-mark", () => act({ do: "silent", on: !Computer.now()?.sound?.silent }));
  const sound = slide(t("w.ctl.sound"), silence.el, Computer.sound);
  const output = key("", () => ask("output"));
  const mic = key("ctl-mic", () => act({ do: "mic", off: !Computer.now()?.micOff }));
  // Lit, one press lets the computer sleep again; else it asks for how long.
  const cup = key("ctl-cup", () => (Computer.awake() ? act({ do: "awake", wish: "off" }) : ask("awake")));
  const look = key("", () => act({ do: "dark", on: !Computer.now()?.dark }));
  const bulb = h("span", { class: "ctl-icon ctl-mark" }, icon(CONTROL_ICONS.light, 15));
  const light = slide(t("w.ctl.light"), bulb, (to) => Computer.act({ do: "brightness", to: Math.max(1, to) }));
  const lock = key("", () => act({ do: "lock" }));
  const shot = key("", () => act({ do: "shot" }));
  const el = h("div", { class: "ctl", role: "group", "aria-label": t("w.ctl.title"), hidden: true },
    sound.el, output.el, mic.el, cup.el, look.el, light.el, lock.el, shot.el);
  const title = h("div", { class: "ctl-asks" });
  const answers = h("div", { class: "ctl-answers" });
  const choice = h("div", { class: "ctl-choice", role: "group", hidden: true }, title, answers);

  const answer = (text: string, deed: ControlDeed, on = false) =>
    h("button", { type: "button", class: on ? "ctl-answer on" : "ctl-answer", title: text, "aria-pressed": String(on), onclick: () => {
      asks = "";
      act(deed);
      redraw();
    } }, text);

  /** The answers are made once for each question, and again when they are others. */
  function drawChoice() {
    const now = Computer.now();
    // As it is in force: on a battery it isn't until it has been pressed there.
    const agents = now?.whileAgents === true;
    const key = asks === "output" ? JSON.stringify(now?.outputs) : asks ? `${asks}|${agents}` : "";
    if (key === drawn) return;
    drawn = key;
    const name = asks ? t(asks === "output" ? "w.ctl.output" : "w.ctl.awake") : "";
    put(title, name);
    choice.setAttribute("aria-label", name);
    answers.replaceChildren(...(asks === "output"
      ? (now?.outputs ?? []).map((o) => answer(o.name, { do: "output", id: o.id }, o.chosen))
      : asks ? [
        ...AWAKE_FOR.map((minutes) => answer(spanName(minutes * 60_000), { do: "awake", wish: { for: minutes } })),
        answer(t("w.ctl.whileAgents"), { do: "awake", wish: agents ? "off" : "agents" }, agents),
        answer(t("w.ctl.noEnd"), { do: "awake", wish: "always" }),
      ] : []));
  }

  return {
    el,
    choice,
    draw(shown) {
      const now = Computer.now();
      if (!shown || !now) asks = "";
      el.hidden = !now;
      if (now) {
        const { sound: level, outputs, micOff, brightness, dark } = now;
        sound.el.hidden = !level;
        if (level) {
          sound.set(level.level);
          sound.el.classList.toggle("off", level.silent);
          silence.set(CONTROL_ICONS[level.silent ? "silent" : "sound"], t(level.silent ? "w.ctl.soundOn" : "w.ctl.soundOff"));
        }
        const chosen = outputs.find((o) => o.chosen);
        output.el.hidden = outputs.length < 2;
        output.set(CONTROL_ICONS.output, chosen ? `${t("w.ctl.output")}: ${chosen.name}` : t("w.ctl.output"));
        output.el.setAttribute("aria-expanded", String(asks === "output"));
        mic.el.hidden = micOff == null;
        mic.set(CONTROL_ICONS[micOff ? "micOff" : "mic"], t(micOff ? "w.ctl.micOn" : "w.ctl.micOff"), micOff === true);
        const awake = Computer.awake();
        cup.el.hidden = !now.cup;
        cup.set(CONTROL_ICONS.cup, awake ? `${awakeSays(awake)} · ${t("w.ctl.maySleep")}` : t("w.ctl.awake"), !!awake, awakeUntil(awake));
        cup.el.setAttribute("aria-expanded", String(asks === "awake"));
        look.el.hidden = dark == null;
        look.set(CONTROL_ICONS.half, t(dark ? "w.ctl.toLight" : "w.ctl.toDark"));
        light.el.hidden = brightness == null;
        if (brightness != null) light.set(brightness);
        lock.el.hidden = !now.lock;
        lock.set(CONTROL_ICONS.lock, t("w.ctl.lock"));
        shot.el.hidden = !now.shot;
        shot.set(CONTROL_ICONS.shot, t("w.ctl.shot"));
      }
      drawChoice();
      choice.hidden = !asks;
      return !!asks;
    },
  };
}
