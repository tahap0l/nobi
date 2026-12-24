// The timers that run ("tea, 4 minutes": core/timers.ts), beside the focus timer's dial, each with its stop.
// They are set in the mascot's bubble; here they are seen, and on the pill.

import { capital, spanName } from "../../core/when-said";
import { Timers, countdown, type Timer } from "../../core/timers";
import { getLang } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h } from "../dom";
import { LINE_ICONS, put, step } from "./shared";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** So many have room above the focus timer's buttons, which are long in some languages. */
const MOST = 2;

/** What is left of it: by the second in its last hour, by the minute in its last day, and before that by the hour ("2 days 3 hr"). */
export function timerLine(timer: Timer, now = Date.now()): string {
  const left = timer.at - now;
  const by = left > 24 * HOUR ? HOUR : MINUTE;
  return left > HOUR ? spanName(Math.ceil(left / by) * by) : countdown(left);
}

/** One of them counts seconds: whoever shows it looks again every second. */
export const timerTicks = (now = Date.now()): boolean => Timers.all().some((timer) => timer.at - now <= HOUR);

/** `draw` says whether there is anything to see. */
export function buildTimers(): { el: HTMLElement; draw(): boolean } {
  const el = h("ul", { class: "timers", hidden: true });
  let shown = "";
  let clocks: HTMLElement[] = [];
  return {
    el,
    draw() {
      const all = Timers.all().slice(0, MOST);
      const more = Timers.all().length - all.length;
      const key = JSON.stringify([getLang(), more, all.map((timer) => timer.id)]);
      if (key !== shown) {
        shown = key;
        clocks = all.map(() => h("strong", { class: "timer-left", role: "timer" }));
        el.replaceChildren(...all.map((timer, i) => {
          const name = timer.text ? capital(timer.text) : t("w.timer.one");
          return h("li", {}, clocks[i], h("span", { class: "timer-name", title: name, text: name }),
            more && i === MOST - 1 ? h("span", { class: "timer-more", text: `+${more}` }) : null,
            step(LINE_ICONS.close, `${t("w.timer.stop")}: ${name}`, () => void Timers.stop(timer.id), 10));
        }));
      }
      el.hidden = !all.length;
      all.forEach((timer, i) => put(clocks[i], timerLine(timer)));
      return !!all.length;
    },
  };
}
