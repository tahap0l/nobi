// The focus timer's card: a dial that is its own button, what the run is for, and
// when it is over. Its state is core/focus.ts's; this only shows it.

import { BREAK_MINUTES, Focus, focusClock } from "../../core/focus";
import { MURMURS, Murmur } from "../../core/murmur";
import { hatsBy } from "../../core/pastime";
import { State } from "../../core/state";
import { t } from "../../i18n/island";
import { h, icon } from "../dom";
import { LINE_ICONS, mediaIcon, put, ring, step, type Card, type MediaIcon } from "./shared";
import { buildTimers } from "./timers";

const WAVE = "M2.5 9.5c2 0 2.75 2 4.75 2s2.75-2 4.75-2 2.75 2 4.75 2 2.75-2 4.75-2M2.5 15c2 0 2.75 2 4.75 2s2.75-2 4.75-2 2.75 2 4.75 2 2.75-2 4.75-2";

const clock = (at: number) => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export function buildFocus(): Card {
  const gauge = ring(84, 5, "focus-ring");
  const time = h("strong", { class: "focus-time" });
  const mark = h("span", { class: "focus-glyph" });
  const dial = h("button", { type: "button", class: "focus-dial", onclick: () => Focus.toggle() }, gauge.svg, time, mark);
  // Typed before a run, said while it goes on. Enter starts it.
  const name = h("input", {
    type: "text", class: "focus-name", maxlength: 80, "data-typing": "", autocomplete: "off", enterkeyhint: "go",
    placeholder: t("w.focus.what"), "aria-label": t("w.focus.what"),
  });
  const title = h("strong", { class: "focus-title" });
  // What the ring shows, for a screen reader as well.
  const status = h("span", { class: "focus-status", role: "status" });
  const button = (text: string, press: () => void, cls = "") => h("button", { type: "button", class: `dash-btn${cls}`, text, onclick: press });
  const begin = () => {
    Focus.start(Focus.minutes(), name.value);
    name.value = "";
    name.blur();
  };
  const minus = step(LINE_ICONS.minus, t("w.focus.less"), () => Focus.setMinutes(Focus.minutes() - 5));
  const plus = step(LINE_ICONS.plus, t("w.focus.more"), () => Focus.setMinutes(Focus.minutes() + 5));
  const length = h("span", { class: "focus-length" });
  const start = button(t("w.focus.startShort"), begin, " dash-key");
  const pause = h("button", { type: "button", class: "dash-btn", onclick: () => Focus.toggle() });
  const more = button(t("w.focus.add"), () => Focus.add(5));
  const done = button(t("w.focus.end"), () => Focus.stop(), " dash-quiet");
  const rest = button(t("w.focus.break", { n: BREAK_MINUTES }), () => Focus.start(BREAK_MINUTES, "", "break"), " dash-key");
  const again = button(t("w.focus.again"), () => Focus.start());
  /** The wave was pressed: the sounds stand where the buttons were. */
  let choosing = false;
  const wave = h("button", { type: "button", class: "murmur-wave", onclick: () => choose(!choosing) }, icon(WAVE, 17));
  const sounds = h("div", { class: "murmurs", role: "group" }, ...MURMURS.map((sound) =>
    h("button", { type: "button", class: "dash-btn", "data-sound": sound, onclick: () => {
      // It stays open: what one hears decides. A second press takes it back.
      Murmur.choose(sound);
      State.notify();
    } })));
  function choose(open: boolean) {
    choosing = open;
    State.notify();
  }
  sounds.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    choose(false);
    wave.focus();
  });
  const ways = h("div", { class: "focus-ways" }, minus, length, plus, start, pause, more, rest, again, done, sounds, wave);
  const timers = buildTimers();
  const el = h("div", { class: "focus", role: "group", "aria-label": t("w.focus.title") }, dial, h("div", { class: "focus-main" }, name, title, status, ways), timers.el);
  name.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    // The letters are the field's, not the dock's.
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      begin();
    } else if (event.key === "Escape") {
      event.preventDefault();
      name.value = "";
      name.blur();
    }
  });
  let glyph: MediaIcon | "" = "";

  return {
    el,
    draw(shown) {
      Focus.tick(shown);
      el.classList.toggle("with-timers", timers.draw());
      const { running, paused, ended, kind } = Focus;
      const idle = !running && !paused && !ended;
      const left = ended ? 0 : Focus.left();
      put(time, focusClock(left));
      gauge.set(ended ? 0 : Focus.share());
      for (const [cls, is] of [["running", running], ["paused", paused], ["done", !!ended], ["break", kind === "break" && !idle]] as const) el.classList.toggle(cls, is);
      const next = running ? "pause" : "play";
      if (glyph !== next) {
        glyph = next;
        mark.replaceChildren(mediaIcon(next));
      }
      const act = `${t("w.focus.title")}: ${t(running ? "w.focus.pause" : paused ? "w.focus.resume" : "w.focus.start")}`;
      dial.title = act;
      dial.setAttribute("aria-label", act);
      name.hidden = !idle;
      title.hidden = idle;
      const what = ended ? ended.name : Focus.name;
      put(title, ended ? t(ended.kind === "break" ? "focus.breakOver" : "w.focus.doneN", { n: ended.minutes }) : what || t(kind === "break" ? "w.focus.breakName" : "w.focus.title"));
      title.title = title.textContent ?? "";
      const hats = ended?.hat ? hatsBy(State.settings.knitted, new Date()) : 0;
      put(status, ended ? [what, hats ? t("w.focus.hats", { n: hats }) : ""].filter(Boolean).join(" · ") : running
        ? [t("w.focus.until", { time: clock(Focus.until) }), Focus.hushes ? t("w.focus.hushed") : ""].filter(Boolean).join(" · ")
        : paused ? t("w.focus.paused") : t(State.settings.focusHush === false ? "w.focus.hintLoud" : "w.focus.hint"));
      put(length, t("time.min", { n: Focus.minutes() }));
      put(pause, t(running ? "w.focus.pauseShort" : "w.focus.resumeShort"));
      if (!shown) choosing = false;
      for (const node of [minus, length, plus, start]) node.hidden = !idle || choosing;
      pause.hidden = more.hidden = !(running || paused) || choosing;
      rest.hidden = !ended || ended.kind === "break" || choosing;
      again.hidden = !ended || choosing;
      done.hidden = idle || choosing;
      sounds.hidden = !choosing;
      sounds.setAttribute("aria-label", t("w.focus.sound"));
      const { chosen } = Murmur;
      for (const chip of sounds.querySelectorAll("button")) {
        const sound = chip.dataset.sound as (typeof MURMURS)[number];
        put(chip, t(`w.focus.sound.${sound}`));
        chip.setAttribute("aria-pressed", String(chosen === sound));
      }
      const said = [t("w.focus.sound"), chosen && t(`w.focus.sound.${chosen}`)].filter(Boolean).join(": ");
      wave.title = said;
      wave.setAttribute("aria-label", said);
      wave.setAttribute("aria-pressed", String(!!chosen));
      wave.setAttribute("aria-expanded", String(choosing));
    },
  };
}
