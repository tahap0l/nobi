// What the mascot says about the computer itself: what slows it down, the room on its disks, its
// battery and its network. In words; under what slows it down stand the programs that take most, with
// what can be done about them.

import type { Disk, Load } from "../core/bridge";
import type { ComputerAsk } from "../core/computer-words";
import { known, Left, Programs } from "../core/machine";
import type { Reading } from "../core/readings";
import { whySlow } from "../core/slow";
import { State } from "../core/state";
import { fmtPercent } from "../i18n/core";
import { t } from "../i18n/island";
import { k } from "../i18n/talk";
import { lasts, room, saysWhy, takerList } from "../ui/cards/system-parts";
import { h } from "../ui/dom";
import { say } from "./does";

const ROWS = 3;
/** So long the answer goes on looking while it can be seen, ms: a program that has ended leaves the list. */
const LOOKS_ON = 60_000;
const PATIENCE = 9_000;

const pause = (ms: number) => new Promise((done) => window.setTimeout(done, ms));

/** Asks until there is something to be said; null when there isn't in time. */
async function until<T>(reading: Reading<unknown>, read: () => T | null): Promise<T | null> {
  const end = Date.now() + PATIENCE;
  for (;;) {
    reading.want();
    const value = read();
    if (value != null || Date.now() > end) return value;
    await pause(100);
  }
}

/** What it has left, as it is now. */
async function left() {
  Left.forget();
  return until(Left, () => Left.value);
}

const failed = () => say(k("k.act.failed"), "answer failed");

async function slow(): Promise<HTMLElement> {
  // What was seen some minutes ago is no answer.
  Programs.shown = null;
  const [load, machine] = await Promise.all([until(Programs, () => known()), left()]);
  if (!load) return failed();
  const [cause, ...others] = whySlow(load, machine?.disks[0]);
  // The sessions have no names in this window: of the agents the sentence speaks.
  const list = takerList(() => ROWS, () => null);
  // Whom the sentence names stands first, and what can be done about it stands there at once.
  const named = cause && "key" in cause && load.programs.some((p) => cause.key === `p${p.id}`) ? cause.key : undefined;
  list.el.classList.toggle("sees-to", !!named);
  const draw = (now: Load | null) => { list.el.hidden = !list.draw(now, true, named); };
  draw(load);
  const el = h("div", { class: "turn-body" }, say(cause ? saysWhy(cause) : t("w.sys.why.none")), others.length ? say(others.map((other) => saysWhy(other)).join(" · "), "note") : null, list.el);
  void looksOn(el, () => {
    draw(Programs.shown);
    // Once it is gone, nobody else takes its place at the head.
    if (!Programs.shown?.programs.some((p) => named === `p${p.id}`)) list.el.classList.remove("sees-to");
  });
  return el;
}

/** Goes on looking for as long as somebody can see it. */
async function looksOn(el: HTMLElement, draw: () => void): Promise<void> {
  const end = Date.now() + LOOKS_ON;
  await pause(500);
  const off = State.subscribe(draw);
  while (Date.now() < end && el.closest(".up")) {
    Programs.want();
    await pause(500);
  }
  off();
}

const freeOn = (disk: Disk) => k("k.room.other", { name: disk.name, size: room(disk.free) });

async function roomLeft(): Promise<HTMLElement> {
  const machine = await left();
  const [own, ...others] = machine?.disks ?? [];
  if (!own) return failed();
  const more = [...others.map(freeOn), machine!.fullIn != null ? k("k.room.fullIn", { n: machine!.fullIn }) : ""].filter(Boolean);
  return h("div", { class: "turn-body" }, say(k("k.room.free", { size: room(own.free), total: room(own.total) })), ...more.map((text) => say(text, "note")));
}

async function battery(): Promise<HTMLElement> {
  const machine = await left();
  if (!machine) return failed();
  if (!machine.battery) return say(k("k.battery.none"));
  const [level, how] = [fmtPercent(machine.battery.level), lasts(machine.battery)];
  return h("div", { class: "turn-body" }, say(level, "answer big"), how ? say(how) : null);
}

async function network(): Promise<HTMLElement> {
  const machine = await left();
  if (!machine) return failed();
  const { network: net } = machine;
  if (!net) return say(k("k.net.none"));
  const where = net.air ? k("k.net.wifi", { name: net.air })
    // A Mac gives it only to programs that may know where the user is.
    : net.wifi ? k("k.net.nameless")
    : net.wifi === false ? k("k.net.cable") : k("k.net.some");
  return h("div", { class: "turn-body" }, say(where), net.online === false ? say(t("w.sys.noInternet"), "note") : null);
}

const VIEWS: Record<ComputerAsk, () => Promise<HTMLElement>> = { slow, room: roomLeft, battery, network };
export const computerView = (what: ComputerAsk) => VIEWS[what]();
