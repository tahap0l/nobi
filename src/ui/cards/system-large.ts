// The system card with all the room there is (dock.ts): what slows the computer down in a sentence, who
// takes how much of it, and what it has left of disk, battery and network.

import type { Disk, Machine } from "../../core/bridge";
import { known, Left, Programs } from "../../core/machine";
import { whySlow } from "../../core/slow";
import { State } from "../../core/state";
import { fmtPercent } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h } from "../dom";
import { buildControls } from "./controls";
import { put, type Card } from "./shared";
import { buildMeters, sessionRow, wantSystem } from "./system-meters";
import { lasts, networkName, room, saysWhy, speed, takerList } from "./system-parts";

const ROWS = 6;
/** What was found by looking for half a minute; the others are so at any time. */
const LOAD = new Set(["memory", "agents", "program", "system", "many"]);
/** Beside the user's own disk. */
const OTHER_DISKS = 2;

/** One thing the computer has left: its name, how much in a word, a bar where there is a whole, and a note. */
function tile() {
  const [name, value, fill, note] = [h("span", { class: "sys-name" }), h("strong", {}), h("span", { class: "sys-fill" }), h("span", { class: "sys-note" })];
  const bar = h("span", { class: "sys-bar" }, fill);
  const el = h("div", { class: "sys-tile" }, name, value, bar, note);
  return {
    el,
    set(called: string, says: string, more: string, part: number | null, low: boolean) {
      put(name, called);
      put(value, says);
      put(note, more);
      bar.hidden = part == null;
      fill.style.width = `${Math.max(0, Math.min(100, part ?? 0))}%`;
      el.title = [called, says, more].filter(Boolean).join(" · ");
      el.classList.toggle("hot", low);
    },
  };
}
type Tile = ReturnType<typeof tile>;

function drawDisk(it: Tile, disk: Disk, fullIn: number | null) {
  const used = ((disk.total - disk.free) / disk.total) * 100;
  const more = fullIn == null ? t("w.sys.of", { size: room(disk.total) }) : t("w.sys.fullIn", { n: fullIn });
  it.set(disk.name || t("w.sys.disk"), t("w.sys.free", { size: room(disk.free) }), more, used, disk.free < 5e9 || (used >= 95 && disk.free < 50e9) || fullIn != null);
}

function drawNetwork(it: Tile, network: Machine["network"]) {
  if (!network) return it.set(t("w.sys.network"), t("w.sys.noNetwork"), "", null, true);
  const rates = network.down == null ? "" : `↓ ${speed(network.down)}${network.up == null ? "" : `  ↑ ${speed(network.up)}`}`;
  const kind = t(network.wifi == null ? "w.sys.network" : network.wifi ? "w.sys.wifi" : "w.sys.cable");
  const none = network.online === false;
  it.set(kind, none ? t("w.sys.noInternet") : network.name ?? t("w.sys.connected"), none ? networkName(network) : rates, null, none);
}

export function buildLargeSystem(show: (sessionId: string) => void): Card {
  const why = h("h3", { class: "sys-why" });
  const also = h("p", { class: "sys-also" });
  const meters = buildMeters(false);
  const list = takerList(() => ROWS, sessionRow(show));
  const tiles: Tile[] = [];
  const left = h("div", { class: "sys-left" });
  const controls = buildControls(() => State.notify());
  const el = h("div", { class: "sys-large" }, h("div", { class: "sys-head" }, why, also), meters.el, list.el, left, controls.choice, controls.el);

  function drawLeft(m: Machine) {
    const draws: ((it: Tile) => void)[] = m.disks.slice(0, 1 + OTHER_DISKS).map((disk, i) => (it) => drawDisk(it, disk, i ? null : m.fullIn));
    const { battery } = m;
    if (battery) draws.push((it) => it.set(t("w.sys.battery"), fmtPercent(battery.level), lasts(battery), battery.level, battery.level < 15 && !battery.plugged));
    draws.push((it) => drawNetwork(it, m.network));
    if (tiles.length !== draws.length) {
      while (tiles.length < draws.length) tiles.push(tile());
      tiles.length = draws.length;
      left.replaceChildren(...tiles.map((it) => it.el));
    }
    draws.forEach((draw, i) => draw(tiles[i]));
  }

  return {
    el,
    draw(shown) {
      if (shown) {
        meters.draw();
        const load = known();
        const causes = load ? whySlow(load, Left.value?.disks[0]) : [];
        put(why, causes.length ? saysWhy(causes[0]) : t(load ? "w.sys.why.none" : "w.sys.reading"));
        // The rows below are about the last half minute, whatever stands above them.
        put(also, causes.slice(1).map((cause) => saysWhy(cause)).join(" · ") || (causes.length && !LOAD.has(causes[0].why) ? "" : t("w.sys.lately")));
        if (Left.value) drawLeft(Left.value);
      }
      list.draw(Programs.shown, shown);
      left.hidden = controls.draw(shown);
    },
    want: wantSystem,
  };
}
