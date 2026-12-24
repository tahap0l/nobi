// The system card: how hard the computer works, who has it work, agents and programs among each other,
// and what slows it down when something does; under that the computer's own controls. Read only while
// the card is open.

import { known, Left, Programs } from "../../core/machine";
import { whySlow } from "../../core/slow";
import { State } from "../../core/state";
import { t } from "../../i18n/island";
import { h } from "../dom";
import { buildControls } from "./controls";
import { put, type Card } from "./shared";
import { buildLargeSystem } from "./system-large";
import { buildMeters, sessionRow, wantSystem } from "./system-meters";
import { saysWhy, takerList } from "./system-parts";

/** The sentence takes the place of one of them. */
const ROWS = 3;

export function buildSystem(show: (sessionId: string) => void): Card {
  const meters = buildMeters(true);
  const says = h("span");
  const why = h("p", { class: "sys-why", hidden: true }, says);
  const list = takerList(() => (why.hidden ? ROWS : ROWS - 1), sessionRow(show));
  const none = h("p", { class: "sys-none" });
  const readings = h("div", { class: "sys-top" }, meters.el, h("div", { class: "sys-side" }, why, list.el, none));
  const controls = buildControls(() => State.notify());
  const el = h("div", { class: "island-system" }, readings, controls.choice, controls.el);
  return {
    el,
    draw(shown) {
      if (shown) {
        meters.draw();
        const load = known();
        const [cause] = load ? whySlow(load, Left.value?.disks[0]) : [];
        why.hidden = !cause;
        if (cause) put(says, saysWhy(cause, true));
      }
      none.hidden = list.draw(Programs.shown, shown) > 0;
      if (!none.hidden) put(none, t("w.sys.reading"));
      readings.hidden = controls.draw(shown);
    },
    want: wantSystem,
    large: () => buildLargeSystem(show),
  };
}
