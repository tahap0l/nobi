// The computer's own controls, asked for by a line in the bubble: "louder", "volume 40", "mute my
// microphone", "stay awake for an hour". Each says in a few words what it came to, with the way on
// or back as a button where there is one.

import { Bridge, type ControlDeed, type Controls } from "../core/bridge";
import { Computer, louder, quieter } from "../core/controls";
import { spanName } from "../core/when-said";
import { State } from "../core/state";
import type { Deed, PlayerDeed, Wish } from "../core/wish";
import { fmtPercent } from "../i18n/core";
import { t } from "../i18n/island";
import { k } from "../i18n/talk";
import { awakeSays, CONTROL_ICONS } from "../ui/cards/controls";
import { h } from "../ui/dom";
import { button, say } from "./does";

export type ControlWish = { do: "deed"; deed: Exclude<Deed, PlayerDeed>; ms?: number } | Extract<Wish, { do: "level" }>;

/** "Awake" alone is for an hour. */
const AWAKE_MS = 60 * 60_000;
/** The bubble has to be gone before a picture is taken of the screen. */
const GONE_MS = 350;

/** One line for it, as it stands before Enter does it. */
export function offerControl(wish: ControlWish): { icon: string; text: string } {
  if (wish.do === "level") {
    const level = fmtPercent(wish.to);
    return wish.of === "volume" ? { icon: CONTROL_ICONS.sound, text: k("k.sound.is", { level }) } : { icon: CONTROL_ICONS.light, text: k("k.light.is", { level }) };
  }
  switch (wish.deed) {
    case "louder": return { icon: CONTROL_ICONS.sound, text: k("k.do.louder") };
    case "quieter": return { icon: CONTROL_ICONS.sound, text: k("k.do.quieter") };
    case "mute": return { icon: CONTROL_ICONS.silent, text: t("w.ctl.soundOff") };
    case "micOff": return { icon: CONTROL_ICONS.micOff, text: t("w.ctl.micOff") };
    case "lock": return { icon: CONTROL_ICONS.lock, text: t("w.ctl.lock") };
    case "shot": return { icon: CONTROL_ICONS.shot, text: t("w.ctl.shot") };
    case "awake": return { icon: CONTROL_ICONS.cup, text: k("k.do.awake", { time: spanName(wish.ms ?? AWAKE_MS) }) };
    case "dark": return { icon: CONTROL_ICONS.half, text: t("w.ctl.toDark") };
    case "light": return { icon: CONTROL_ICONS.half, text: t("w.ctl.toLight") };
  }
}

/** What there is to do for it, as the computer stands now; null: it hasn't got that. */
export function deedFor(wish: ControlWish, now: Controls): ControlDeed | null {
  if (wish.do === "level") {
    if (wish.of === "volume") return now.sound && { do: "sound", to: wish.to };
    return now.brightness == null ? null : { do: "brightness", to: Math.max(1, wish.to) };
  }
  switch (wish.deed) {
    case "louder": return now.sound && { do: "sound", to: louder(now.sound.level) };
    case "quieter": return now.sound && { do: "sound", to: quieter(now.sound.level) };
    case "mute": return now.sound && { do: "silent", on: true };
    case "micOff": return now.micOff == null ? null : { do: "mic", off: true };
    case "lock": return now.lock ? { do: "lock" } : null;
    case "shot": return now.shot ? { do: "shot" } : null;
    case "awake": return { do: "awake", wish: { for: (wish.ms ?? AWAKE_MS) / 60_000 } };
    case "dark":
    case "light": return now.dark == null ? null : { do: "dark", on: wish.deed === "dark" };
  }
}

type Way = [text: string, deed: ControlDeed];

/** What it came to, and where one may go from there. */
function told(deed: ControlDeed, now: Controls): [text: string, ...ways: Way[]] {
  const heard = (level: number): [string, ...Way[]] =>
    [k("k.sound.is", { level: fmtPercent(level) }), [k("k.do.quieter"), { do: "sound", to: quieter(level) }], [k("k.do.louder"), { do: "sound", to: louder(level) }]];
  switch (deed.do) {
    case "sound": return heard(deed.to);
    case "silent": return deed.on ? [k("k.sound.off"), [t("w.ctl.soundOn"), { do: "silent", on: false }]] : heard(now.sound?.level ?? 0);
    case "mic": return deed.off ? [k("k.mic.off"), [t("w.ctl.micOn"), { do: "mic", off: false }]] : [k("k.mic.on")];
    case "dark": return [k(deed.on ? "k.look.dark" : "k.look.light"), [t(deed.on ? "w.ctl.toLight" : "w.ctl.toDark"), { do: "dark", on: !deed.on }]];
    case "brightness": return [k("k.light.is", { level: fmtPercent(deed.to) })];
    case "awake": {
      if (deed.wish === "off") return [k("k.awake.over")];
      const mode = deed.wish === "agents";
      const agents: Way[] = mode || State.settings.awakeAgents ? [] : [[t("w.ctl.whileAgents"), { do: "awake", wish: "agents" }]];
      const always: Way[] = deed.wish === "always" ? [] : [[t("w.ctl.noEnd"), { do: "awake", wish: "always" }]];
      return [awakeSays((!mode && now.awake) || { until: null, agents: mode }), ...agents, ...always, [t("w.ctl.maySleep"), { do: "awake", wish: "off" }]];
    }
    case "lock": return [k("k.locked")];
    default: return [k("k.ok")];
  }
}

async function does(deed: ControlDeed): Promise<HTMLElement> {
  if (deed.do === "shot") {
    await Bridge.talkClose();
    await new Promise((done) => window.setTimeout(done, GONE_MS));
  }
  const ok = deed.do === "sound" ? await Computer.sound(deed.to) : await Computer.act(deed);
  const now = Computer.now();
  if (!ok || !now) return say(k("k.act.failed"), "answer failed");
  const [text, ...ways] = told(deed, now);
  const box: HTMLElement = h("div", { class: "turn-body" }, say(text));
  const go = async (next: ControlDeed) => box.replaceWith(await does(next));
  if (ways.length) box.append(h("div", { class: "acts" }, ...ways.map(([text, next]) => button(text, () => go(next)))));
  return box;
}

/** Does what was asked for, and gives what the bubble shows. */
export async function control(wish: ControlWish): Promise<HTMLElement> {
  const now = await Computer.read();
  const deed = now && deedFor(wish, now);
  return deed ? does(deed) : say(k("k.act.none"), "answer failed");
}
