// What the island's two system cards share, the small one and the large: what they ask for, the row of a
// session, and the bars for processor, memory and graphics; in the place of graphics that nobody can
// read, the battery.

import { Bridge, type IslandStats } from "../../core/bridge";
import { Computer } from "../../core/controls";
import { Left, Measured, Programs } from "../../core/machine";
import { State } from "../../core/state";
import { fmtPercent } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h } from "../dom";
import { mini } from "../minis";
import { put } from "./shared";
import { gib, lasts, memory } from "./system-parts";

/** Readings further apart than this have a gap between them (they come every 2 s). */
const GAP_MS = 5_000;
let last = 0;
let begins = false;

/** What the processor does is measured since the reading before: the first after a gap is the average over the whole gap. */
const Stats = new Measured<IslandStats>(async () => {
  const stats = await Bridge.islandStats();
  const now = performance.now();
  begins = !last || now - last > GAP_MS;
  last = stats ? now : 0;
  return stats;
}, () => begins);

/** Asks for everything the card shows, small or large. */
export function wantSystem() {
  Computer.want();
  Stats.want();
  Programs.want();
  Left.want();
}

/** The row of a session: pressed, it opens it. */
export const sessionRow = (show: (sessionId: string) => void) => (id: string) => {
  const session = State.session(id);
  return session ? { name: session.name, mark: mini(session, 20), press: () => show(id) } : null;
};

function meter(cls: string) {
  const fill = h("span", { class: "sys-fill" });
  const name = h("span", { class: "sys-name" });
  const value = h("strong", { class: "sys-value", text: "—" });
  const el = h("div", { class: `sys-meter ${cls}` }, name, h("span", { class: "sys-bar" }, fill), value);
  return {
    el,
    /** `hot`: the bar and its number are red. */
    set(called: string, percent: number | null, detail: string, hot = (percent ?? 0) >= 85) {
      put(name, called);
      fill.style.width = `${Math.max(0, Math.min(100, percent ?? 0))}%`;
      put(value, percent == null ? "—" : fmtPercent(percent));
      el.title = detail;
      el.classList.toggle("hot", hot);
      el.classList.toggle("off", percent == null);
    },
  };
}

/** `battery`: it may stand in the graphics' place. */
export function buildMeters(battery: boolean) {
  const [cpu, ram, third] = [meter("sys-cpu"), meter("sys-ram"), meter("sys-gpu")];
  return {
    el: h("div", { class: "sys-meters" }, cpu.el, ram.el, third.el),
    draw() {
      const s = Stats.failed ? null : Stats.shown;
      cpu.set("CPU", s?.cpu ?? null, s ? `${s.cpuName}\n${t("w.sys.cores", { n: s.cores })}` : t("w.sys.unreadableName"));
      ram.set("RAM", s?.memTotal ? (s.memUsed / s.memTotal) * 100 : null, s ? `${gib(s.memUsed)} / ${memory(s.memTotal)}` : "");
      const left = battery && s && s.gpu == null ? Left.value?.battery : null;
      third.el.classList.toggle("sys-battery", !!left);
      if (left) third.set(t("w.sys.battery"), left.level, lasts(left), left.level < 15 && !left.plugged);
      else third.set("GPU", s?.gpu ?? null, s && s.gpu == null ? t("w.sys.unreadableGpu") : "");
    },
  };
}
