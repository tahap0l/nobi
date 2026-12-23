// The system card: how hard the computer works, and which agent it is that has it
// work; under that the computer's own controls. Read only while the card is open.

import { Bridge, type IslandStats } from "../../core/bridge";
import { Computer } from "../../core/controls";
import { State } from "../../core/state";
import { fmtNum, fmtPercent } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h } from "../dom";
import { mini } from "../minis";
import { buildControls } from "./controls";
import { put, type Card } from "./shared";

/** Readings further apart than this have a gap between them (they come every 2 s). */
const GAP_MS = 5_000;
/** Agents the card has room for: the ones that work the computer hardest. */
const ROWS = 3;
const gb = (bytes: number) => fmtNum(bytes / 1024 ** 3, bytes >= 10 * 1024 ** 3 ? 0 : 1);
const memory = (bytes: number) => (bytes >= 1024 ** 3 ? `${gb(bytes)} GB` : `${fmtNum(Math.round(bytes / 1024 ** 2))} MB`);

export function buildSystem(show: (sessionId: string) => void): Card {
  const meter = (name: string, cls: string) => {
    const fill = h("span", { class: "sys-fill" });
    const value = h("strong", { class: "sys-value", text: "—" });
    const el = h("div", { class: `sys-meter ${cls}` }, h("span", { class: "sys-name", text: name }), h("span", { class: "sys-bar" }, fill), value);
    return {
      el,
      set(percent: number | null, detail = "") {
        fill.style.width = `${Math.max(0, Math.min(100, percent ?? 0))}%`;
        put(value, percent == null ? "—" : fmtPercent(percent));
        el.title = detail;
        // 85 % and up: the bar and its number turn red.
        el.classList.toggle("hot", (percent ?? 0) >= 85);
        el.classList.toggle("off", percent == null);
      },
    };
  };
  const cpu = meter("CPU", "sys-cpu");
  const ram = meter("RAM", "sys-ram");
  const gpu = meter("GPU", "sys-gpu");
  const list = h("div", { class: "sys-agents" });
  const readings = h("div", { class: "sys-top" }, h("div", { class: "sys-meters" }, cpu.el, ram.el, gpu.el), list);
  const controls = buildControls(() => State.notify());
  const el = h("div", { class: "island-system" }, readings, controls.choice, controls.el);
  let stats: IslandStats | null = null;
  let lastAt = 0;
  let due = 0;
  let open = false;
  let shown = "";

  /** One row per agent, kept in place while its numbers change. */
  function drawAgents() {
    const used = (stats?.agents ?? [])
      .flatMap((a) => {
        const s = State.session(a.id);
        return s ? [{ s, ...a }] : [];
      })
      .sort((a, b) => b.cpu - a.cpu || b.memory - a.memory);
    const rows = used.slice(0, ROWS);
    const key = rows.map((r) => r.id).join();
    if (key !== shown || !rows.length) {
      shown = key;
      list.replaceChildren(...(rows.length
        ? rows.map(({ s }) => h("button", { type: "button", class: "sys-agent", onclick: () => show(s.id) },
          mini(s, 20), h("span", { class: "sys-who" }), h("span", { class: "sys-busy" }), h("strong", { class: "sys-uses" })))
        : [h("p", { class: "sys-none", text: t(stats ? "w.sys.noAgents" : "w.sys.reading") })]));
    }
    rows.forEach((r, i) => {
      const [, who, busy, uses] = list.children[i].children as unknown as HTMLElement[];
      put(who, r.s.name);
      put(busy, r.busiest);
      put(uses, `${fmtPercent(r.cpu)} · ${memory(r.memory)}`);
      uses.classList.toggle("hot", r.cpu >= 50);
    });
  }

  function take(s: IslandStats | null) {
    // CPU load is measured since the reading before: the first after a gap is the average over the
    // whole gap, and only primes the next one.
    const at = performance.now();
    const priming = !!s && (!lastAt || at - lastAt > GAP_MS);
    lastAt = s ? at : 0;
    due = priming ? at + 350 : at + 2_000;
    if (priming) return;
    stats = s;
    cpu.set(s ? s.cpu : null, s ? `${s.cpuName}\n${t("w.sys.cores", { n: s.cores })}` : t("w.sys.unreadableName"));
    ram.set(s?.memTotal ? (s.memUsed / s.memTotal) * 100 : null, s ? `${gb(s.memUsed)} / ${gb(s.memTotal)} GB` : "");
    gpu.set(s?.gpu ?? null, s?.gpu == null ? t("w.sys.unreadableGpu") : "3D");
    drawAgents();
  }

  drawAgents();
  return {
    el,
    draw(now) {
      if (now) drawAgents();
      readings.hidden = controls.draw(now);
    },
    want() {
      Computer.want();
      if (open || performance.now() < due) return;
      open = true;
      const agents = State.sessions.flatMap((s) => (s.agentPid ? [{ id: s.id, pid: s.agentPid }] : []));
      void Bridge.islandStats(agents).then((s) => {
        open = false;
        take(s ?? null);
        // The reading that counts comes right after the one that only primed it.
        if (due - performance.now() < 1_000) window.setTimeout(() => State.notify(), 360);
      }, () => { open = false; });
    },
  };
}
