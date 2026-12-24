// What the system card, its large view and the bubble have in common: amounts, the sentence about what
// slows the computer down, and a row for whoever takes much of it, with what can be done about a program.

import { Bridge, type End, type Load, type Machine } from "../../core/bridge";
import { takers, type Cause, type Taker } from "../../core/slow";
import { State } from "../../core/state";
import { spanName } from "../../core/when-said";
import { colon, fmtNum, fmtPercent, fmtUnit, getPlatform } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h } from "../dom";
import { put } from "./shared";

// ── Amounts ──────────────────────────────────────────────────────────────────

const GIB = 1024 ** 3;
/** From here on it is a gigabyte: nobody writes 1,009 MB. */
const NEARLY = 0.976;
const digits = (bytes: number) => (bytes >= 10 * GIB ? 0 : 1);
/** "3.1", "12": a gigabyte of memory is 1024³ everywhere. */
export const gib = (bytes: number) => fmtNum(bytes / GIB, digits(bytes));
export const memory = (bytes: number) =>
  bytes < NEARLY * GIB ? fmtUnit(Math.max(1, Math.round(bytes / 1024 ** 2)), "megabyte") : fmtUnit(bytes / GIB, "gigabyte", digits(bytes));

/** Room on a disk as this system's own windows say it: of a gigabyte, Windows alone thinks as 1024³. */
export function room(bytes: number): string {
  const k = getPlatform() === "windows" ? 1024 : 1000;
  const gb = bytes / k ** 3;
  if (gb < NEARLY) return fmtUnit(bytes / k ** 2, "megabyte");
  const [n, unit] = gb < 1000 ? [gb, "gigabyte"] : [gb / k, "terabyte"];
  // "3.1", and "3" rather than "3.0".
  return fmtUnit(n, unit, n < 10 && Math.round(n * 10) % 10 ? 1 : 0);
}

/** "2.1 MB/s"; under a kilobyte it is nothing. */
export function speed(bytes: number): string {
  return bytes >= 1e6 ? fmtUnit(bytes / 1e6, "megabyte-per-second", bytes < 1e7 ? 1 : 0) : fmtUnit(bytes / 1e3, "kilobyte-per-second");
}

export type Battery = NonNullable<Machine["battery"]>;
export type Network = NonNullable<Machine["network"]>;

/** How long the battery lasts, or until it is full; "" when the system doesn't say. */
export function lasts({ plugged, minutes, level }: Battery): string {
  if (plugged && level >= 100) return "";
  const time = minutes ? spanName(minutes * 60_000) : "";
  if (plugged) return time ? t("w.sys.fullAfter", { time }) : t("w.sys.charging");
  return time && t("w.sys.lasts", { time });
}

/** What the network is called, or what it is where its name isn't known. */
export const networkName = (n: Network): string => n.name ?? t(n.wifi == null ? "w.sys.network" : n.wifi ? "w.sys.wifi" : "w.sys.cable");

// ── The sentence ─────────────────────────────────────────────────────────────

const sessionName = (id: string) => State.session(id)?.name ?? t("session.generic");

/** `small`: for the small card, where the amounts stand right below it. */
export function saysWhy(cause: Cause, small = false): string {
  switch (cause.why) {
    case "disk": return t("w.sys.why.disk", { size: room(cause.free) });
    case "memory": {
      const name = cause.agent ? sessionName(cause.agent) : cause.name;
      return small ? t("w.sys.why.memorySmall", { name }) : t("w.sys.why.memory", { name, size: memory(cause.memory) });
    }
    case "agents": case "many": return t(`w.sys.why.${cause.why}`, { n: fmtPercent(cause.cpu) });
    case "program": return t("w.sys.why.program", { name: cause.name, n: fmtPercent(cause.cpu) });
    default: return t(`w.sys.why.${cause.why}`);
  }
}

// ── Rows ─────────────────────────────────────────────────────────────────────

/** How long it says what came of it, ms. */
const SAID_MS = 5_000;

interface Row {
  el: HTMLElement;
  set(taker: Taker): void;
  /** Something is asked or said in it: it stays where it is, whatever it takes by now. */
  busy(): boolean;
}

const amounts = () => {
  const [cpu, bytes] = [h("strong", { class: "sys-cpu-of" }), h("span", { class: "sys-mem-of" })];
  return {
    el: h("span", { class: "sys-uses" }, cpu, bytes),
    set(taker: Taker) {
      put(cpu, fmtPercent(taker.cpu));
      put(bytes, memory(taker.memory));
      cpu.classList.toggle("hot", taker.cpu >= 50);
    },
  };
};

function agentRow(name: string, mark: Node, press: () => void): Row {
  const busiest = h("span", { class: "sys-busy" });
  const uses = amounts();
  const el = h("button", { type: "button", class: "sys-agent", onclick: press }, mark, h("span", { class: "sys-who", text: name }), busiest, uses.el);
  return { el, busy: () => false, set: (taker) => (put(busiest, taker.busiest), uses.set(taker)) };
}

/** A program: under the hand its amounts give way to "Show" and "Quit". It is asked first whether it is to end. */
function programRow(id: number, name: string): Row {
  const busiest = h("span", { class: "sys-busy" });
  const uses = amounts();
  const key = (cls: string, text: string, press: () => void) =>
    h("button", { type: "button", class: `sys-key ${cls}`, text, title: text + colon() + name, "aria-label": text + colon() + name, onclick: press });
  const see = key("", t("w.sys.show"), () => void Bridge.programShow(id));
  const quit = key("", t("w.sys.quit"), () => ask());
  const keys = h("span", { class: "sys-keys" }, see, quit);
  const calm = [h("span", { class: "sys-mark", "aria-hidden": "true", text: [...name][0]?.toUpperCase() ?? "" }), h("span", { class: "sys-who", text: name }), busiest, uses.el, keys];
  const el = h("div", { class: "sys-agent sys-program" }, ...calm);
  let busy = false;
  const say = (text: string, ...more: Node[]) => {
    busy = true;
    el.classList.add("says");
    el.replaceChildren(h("span", { class: "sys-says", role: "status", text }), ...more);
  };
  const rest = () => {
    busy = false;
    el.classList.remove("says");
    el.replaceChildren(...calm);
    State.notify();
  };
  function ask() {
    const yes = key("main", t("w.sys.quit"), () => void end());
    say(t("w.sys.quitAsk", { name }), yes, key("", t("w.sys.keep"), () => (rest(), quit.focus())));
    yes.focus();
  }
  async function end() {
    say(t("w.sys.quitting", { name }));
    const came: End = (await Bridge.programQuit(id).catch(() => null)) ?? "no";
    say(t(`w.sys.end.${came}`, { name }));
    window.setTimeout(rest, SAID_MS);
  }
  // Escape takes the question back, and leaves the island open.
  el.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !busy) return;
    event.preventDefault();
    event.stopPropagation();
    rest();
  });
  return {
    el,
    busy: () => busy,
    set(taker) {
      put(busiest, taker.busiest);
      uses.set(taker);
      see.hidden = !taker.program?.show;
      quit.hidden = !taker.program?.quit;
      el.classList.toggle("plain", see.hidden && quit.hidden);
    },
  };
}

export interface TakerList {
  el: HTMLElement;
  /** `shown`: somebody looks. `first`: this one before all others. Says how many rows there are. */
  draw(load: Load | null, shown: boolean, first?: string): number;
}

/**
 * Whoever takes most of the computer, so many rows of them. `agent`: the row of a session, where it has
 * a name here. Nothing changes places while a hand is on it: a press is to reach what it was meant for.
 */
export function takerList(rowsAtMost: () => number, agent: (id: string) => { name: string; mark: Node; press(): void } | null): TakerList {
  const el = h("div", { class: "sys-agents" });
  const rows = new Map<string, Row>();
  let order: string[] = [];
  let hand = false;
  for (const [on, off] of [["pointerenter", "pointerleave"], ["focusin", "focusout"]]) {
    el.addEventListener(on, () => { hand = true; });
    el.addEventListener(off, () => { hand = false; });
  }
  const make = (taker: Taker): Row | null => {
    if (taker.program) return programRow(taker.program.id, taker.program.name);
    const its = agent(taker.agent!);
    return its && agentRow(its.name, its.mark, its.press);
  };
  return {
    el,
    draw(load, shown, first) {
      if (!shown) {
        hand = false;
        return order.length;
      }
      const all = new Map<string, Taker>();
      for (const taker of load ? takers(load) : []) {
        const row = rows.get(taker.key) ?? make(taker);
        if (!row) continue;
        rows.set(taker.key, row);
        all.set(taker.key, taker);
      }
      const stays = order.filter((key) => (hand && all.has(key)) || rows.get(key)!.busy());
      const others = [...all.keys()].filter((key) => !stays.includes(key)).sort((a, b) => Number(b === first) - Number(a === first));
      const next = [...stays, ...others].slice(0, Math.max(stays.length, rowsAtMost()));
      for (const key of rows.keys()) if (!next.includes(key)) rows.delete(key);
      if (next.join() !== order.join()) el.replaceChildren(...next.map((key) => rows.get(key)!.el));
      order = next;
      for (const key of next) if (all.has(key)) rows.get(key)!.set(all.get(key)!);
      return next.length;
    },
  };
}
