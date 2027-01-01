// Konuşma, at the top: the mascot, the wave of a talk and one large button. While a talk is on, the page shows
// that and how loud the two are, as Rust tells it (`live`, `live-loud`): it opens no microphone for that. Where
// the web view can't hold a talk the button reads a sentence out instead, so the head is never dead.

import { mountMascot, type EmbeddedMascot } from "../baykus/embed";
import type { Levels, LiveNews } from "../core/live";
import { wornNow } from "../core/outfit";
import type { Settings } from "../core/settings-model";
import { k } from "../i18n/talk";
import { canTalk } from "../talk/live-line";
import { WaveView } from "../talk/live-wave";
import { h } from "../ui/dom";
import { api } from "./api";
import { t } from "./i18n";
import { icon } from "./icons";
import { go } from "./nav";
import { kbd } from "./ui";

/** The talk that is on, as Rust told it last; null: none. */
let talk: Pick<LiveNews, "id" | "state" | "works"> | null = null;
const SILENT: Levels = { user: 0, mascot: 0 };
let levels = SILENT;

/** The mascot of the head; kept across redraws, stopped when the page is left. */
let stage: { host: HTMLElement; mascot: EmbeddedMascot | null } | null = null;
let wave: WaveView | null = null;
/** Draws the head that stands on the page anew, in place: a redraw of the page would take a slider out of a hand. */
let paint: (() => void) | null = null;

/** What the page has to say where nobody can talk: reads a sentence out; null where there is no voice for that either. */
export interface HeadSays {
  hear: (() => void) | null;
  /** Who takes a call, in a word ("ChatGPT Plus"); "" where nobody does yet. */
  who: string;
}

function liveStage(s: Settings): HTMLElement {
  if (!stage) {
    const host = h("div", { class: "voice-mascot" });
    let mascot: EmbeddedMascot | null = null;
    try {
      mascot = mountMascot(host, s.mascotTheme);
    } catch {
      // No canvas here: the head has its wave and its button all the same.
      mascot = null;
    }
    stage = { host, mascot };
  }
  stage.mascot?.setTheme(s.mascotTheme);
  stage.mascot?.setOutfit(wornNow(s.mascotOutfit));
  return stage.host;
}

/** The mascot listens and speaks with the talk, and is itself again once that is over. */
function pose(): void {
  const mascot = stage?.mascot;
  if (!mascot) return;
  const hears = !!talk && talk.state !== "muted";
  mascot.setMood(talk?.works ? "thinking" : hears ? "listening" : "idle");
  mascot.talks(talk ? [levels.user, levels.mascot] : null);
}

/** What Rust says of a talk, from when the window opens. */
export async function followTalk(): Promise<void> {
  await api.onEvent<LiveNews>("live", ({ id, state, works }) => {
    // The end of the one before may arrive after the beginning of the next.
    if (state === "over" ? !!talk && talk.id !== id : false) return;
    talk = state === "over" ? null : { id, state, works };
    if (!talk) levels = SILENT;
    paint?.();
  });
  await api.onEvent<[number, number]>("live-loud", ([user, mascot]) => {
    if (!talk) return;
    levels = { user, mascot };
    stage?.mascot?.talks([user, mascot]);
  });
}

/** The page is on show, or no more: only while it is does Rust tell it how loud a talk is. */
export function headShown(on: boolean): void {
  void api.liveWatch(on);
  if (on) return;
  wave?.stop();
  stage?.mascot?.destroy();
  stage = null;
  paint = null;
}

/** A shortcut as a chip that leads to its row in Shortcuts: it is set there and nowhere else. */
export function keyChip(s: Settings, action: "talk" | "dictate"): HTMLElement {
  const accel = s.hotkeys[action].trim();
  const name = t(`hk.${action}`);
  return h(
    "button",
    { type: "button", class: "voice-key", "data-fk": `${action}Key`, title: name, "aria-label": `${name}: ${accel || t("hk.notSet")}`, onclick: () => go(`kisayollar/hk:${action}`) },
    icon("keyboard", 15),
    accel ? kbd(accel) : h("span", { text: t("voice.key") }),
    icon("right", 14),
  );
}

export function voiceHead(s: Settings, says: HeadSays): HTMLElement {
  wave ??= new WaveView(() => levels);
  const rest = h("div", { class: "voice-rest", "aria-hidden": "true" });
  const state = h("span", { class: "voice-state", role: "status" });
  const label = h("span");
  const art = h("span", { class: "voice-art" });
  const does = h("button", { type: "button", class: "btn btn-primary voice-do", "data-fk": "live:begin" }, art, label);
  does.addEventListener("click", () => {
    if (!canTalk()) return says.hear?.();
    if (talk) void api.liveEnd(talk.id, "user");
    else void api.liveBegin();
  });

  paint = () => {
    const on = !!talk;
    const muted = talk?.state === "muted";
    head.classList.toggle("on", on);
    rest.hidden = on;
    wave!.el.hidden = !on;
    if (on && !muted) wave!.start();
    else wave!.stop();
    state.textContent = !talk ? says.who : k(muted ? "k.live.muted" : talk.state === "opens" ? "k.live.opens" : talk.works ? "k.live.works" : "k.live.on");
    state.hidden = !state.textContent;
    const how = !canTalk() ? (["play", t("speech.try")] as const) : on ? (["close", t("voice.end")] as const) : (["wave", k("k.live.start")] as const);
    art.replaceChildren(icon(how[0], 20));
    label.textContent = how[1];
    does.hidden = !canTalk() && !says.hear;
    pose();
  };

  const head: HTMLElement = h(
    "section",
    { class: "card voice-head", "data-title": t("voice.title") },
    h("div", { class: "voice-light", "aria-hidden": "true" }),
    liveStage(s),
    h("div", { class: "voice-mid" }, h("div", { class: "voice-wave" }, rest, wave.el), state),
    h("div", { class: "voice-does" }, does, canTalk() ? keyChip(s, "talk") : null),
  );
  paint();
  return head;
}

/** A sentence is read out on the page: the mascot says it along, for so many seconds. */
export function headSpeaks(seconds: number): void {
  stage?.mascot?.say("tell", seconds);
}
