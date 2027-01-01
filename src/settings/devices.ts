// Konuşma › Sohbet: which microphone and which speaker a talk goes through, and a way to try them.
//
// The web view names devices only while a microphone is open on its page. So "Try" opens it for a few seconds:
// the level beside it moves, and the choosers then have every device by its name. Nothing of what is heard is
// kept or sent; Rust lets this window have the microphone for those seconds alone (live.rs `live_try`).

import { chosenOf, choosesSpeaker, devicesOf, loudOf, openMic, toSpeaker } from "../core/audio-devices";
import type { AudioDevice } from "../core/settings-model";
import { k } from "../i18n/talk";
import { whyNot } from "../talk/live-line";
import { h } from "../ui/dom";
import { api } from "./api";
import { t } from "./i18n";
import { icon } from "./icons";
import { settings, update } from "./store";
import { button, notice, openMenu, pill, row, type MenuItem } from "./ui";

/** So long a try lasts: Rust gives it a little longer (live.rs `TRY`). */
export const TRY_MS = 6_000;
/** The level moves so often. */
const STEP_MS = 60;

type Kind = "talkMic" | "talkSpeaker";
type Wrong = "" | "micDenied" | "micNone" | "micBusy";

/** What the web view named while a microphone was last open here; null: none was yet. In memory, as long as the window lives. */
let heard: Record<Kind, AudioDevice[]> | null = null;
/** The try that runs. */
let trying: { stream: MediaStream; context: AudioContext | null; ends: number; steps: number } | null = null;
/** It begins: the button is pressed, the microphone not open yet. */
let opening: Promise<void> | null = null;
/** Why the microphone couldn't be opened, in the bubble's word for it; "" while nothing is wrong. */
let wrong: Wrong = "";
/** The rows on the page, drawn in place: a redraw of the page would take the menu from under the hand. */
let drawn: { paint(): void; level(loud: number): void } | null = null;

const WRONG: Record<string, Wrong> = { "mic-denied": "micDenied", "mic-none": "micNone", "mic-busy": "micBusy" };

/** Closes the microphone, whoever asked for that. */
export function endTry(): void {
  if (!trying) return;
  const { stream, context, ends, steps } = trying;
  trying = null;
  window.clearTimeout(ends);
  window.clearInterval(steps);
  stream.getTracks().forEach((track) => track.stop());
  void context?.close();
  void api.liveTry(false);
  drawn?.level(0);
  drawn?.paint();
}

/** Opens the chosen microphone for a few seconds, and reads what devices there are. */
async function open(): Promise<void> {
  wrong = "";
  try {
    await api.liveTry(true);
    const stream = await openMic(settings().talkMic, { echoCancellation: true, noiseSuppression: true, autoGainControl: true });
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    heard = { talkMic: devicesOf(all, "audioinput"), talkSpeaker: devicesOf(all, "audiooutput") };
    let read = () => 0;
    let context: AudioContext | null = null;
    try {
      context = new AudioContext();
      const node = context.createAnalyser();
      const wave = new Uint8Array((node.fftSize = 512));
      context.createMediaStreamSource(stream).connect(node);
      void context.resume();
      read = () => (node.getByteTimeDomainData(wave), loudOf(wave));
    } catch {
      // No way to measure here: the devices are named all the same.
    }
    trying = { stream, context, ends: window.setTimeout(endTry, TRY_MS), steps: window.setInterval(() => drawn?.level(read()), STEP_MS) };
    // Unplugged meanwhile: what is left is no try.
    stream.getAudioTracks()[0]?.addEventListener("ended", endTry);
  } catch (err) {
    wrong = WRONG[whyNot((err as { name?: string } | null)?.name ?? "")] ?? "micBusy";
    void api.liveTry(false);
  }
}

function beginTry(): Promise<void> {
  if (trying) return Promise.resolve();
  opening ??= open().finally(() => {
    opening = null;
    drawn?.paint();
  });
  drawn?.paint();
  return opening;
}

/** A short two-note sound through the chosen speaker, as a talk's voice will come out of it. */
async function chime(): Promise<void> {
  let context: AudioContext;
  try {
    context = new AudioContext();
  } catch {
    return;
  }
  const out = context.createMediaStreamDestination();
  const gain = context.createGain();
  gain.gain.value = 0.22;
  gain.connect(out);
  [587, 880].forEach((hz, i) => {
    const note = context.createOscillator();
    const soft = context.createGain();
    const at = context.currentTime + 0.05 + i * 0.17;
    note.frequency.value = hz;
    soft.gain.setValueAtTime(0, at);
    soft.gain.linearRampToValueAtTime(1, at + 0.02);
    soft.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    note.connect(soft).connect(gain);
    note.start(at);
    note.stop(at + 0.32);
  });
  const audio = new Audio();
  audio.srcObject = out.stream;
  await toSpeaker(audio, settings().talkSpeaker);
  await audio.play().catch(() => {});
  window.setTimeout(() => {
    audio.pause();
    audio.srcObject = null;
    void context.close();
  }, 800);
}

/** The menu of one kind: the system's own first, then every device by its name. */
function choices(kind: Kind, list: readonly AudioDevice[]): MenuItem[] {
  const now = chosenOf(list, settings()[kind]);
  const choose = (device: AudioDevice) => () => {
    update((x) => {
      if (kind === "talkSpeaker") x.talkSpeaker = device;
      else x.talkMic = device;
    });
    drawn?.paint();
    // The sound comes out of the chosen one from now on, the level is the chosen one's.
    if (kind === "talkSpeaker") return void chime();
    endTry();
    void beginTry();
  };
  // The chosen one has the tick, the others what they are: the names stand in one line.
  const its = kind === "talkMic" ? "mic" : "speaker";
  return [
    { label: t("live.system"), icon: now ? its : "check", onClick: choose({ id: "", name: "" }) },
    ...list.map((device): MenuItem => ({ label: device.name, icon: now?.id === device.id ? "check" : its, onClick: choose(device) })),
  ];
}

/** The rows Microphone and Speaker; the second only where the web view can choose one. */
export function deviceRows(): (HTMLElement | null)[] {
  const level = h("div", { class: "level", role: "meter", "aria-label": t("live.level"), "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": 0 }, h("span"));
  const tries = button(t("live.try"), { kind: "ghost", small: true, icon: "mic", fk: "micTry", onClick: () => (trying ? endTry() : void beginTry()) });
  const sounds = button(t("live.try"), { kind: "ghost", small: true, icon: "play", fk: "speakerTry", onClick: () => void chime() });
  const trouble = h("div", { class: "device-wrong", hidden: true });

  /** A chooser says the chosen one by its name, the system's where none is; and whether that one is there. */
  const chooser = (kind: Kind, label: string) => {
    const name = h("span", { class: "device-name" });
    const away = h("span", { class: "device-away", hidden: true }, pill("muted", t("live.unplugged")));
    const el = h("button", { type: "button", class: "select device", "data-fk": kind, "aria-haspopup": "menu" }, name);
    el.addEventListener("click", async () => {
      // Their names are read while a microphone is open: the first press opens it.
      if (!heard) await beginTry();
      if (heard && el.isConnected) openMenu(el, choices(kind, heard[kind]), label);
    });
    const paint = () => {
      const chosen = settings()[kind];
      name.textContent = chosen.name || t("live.system");
      el.setAttribute("aria-label", `${label}: ${name.textContent}`);
      // The chosen one isn't among those that are there: the system's takes its place until it is back.
      away.hidden = !(heard && chosen.name && !chosenOf(heard[kind], chosen));
    };
    return { el, away, paint };
  };
  const mic = chooser("talkMic", t("live.mic"));
  const speaker = choosesSpeaker() ? chooser("talkSpeaker", t("live.speaker")) : null;

  const mine = {
    level(loud: number) {
      const percent = Math.round(Math.min(1, Math.max(0, loud)) * 100);
      level.setAttribute("aria-valuenow", String(percent));
      (level.firstElementChild as HTMLElement).style.width = `${percent}%`;
    },
    paint() {
      const on = !!trying;
      level.classList.toggle("on", on);
      tries.classList.toggle("btn-primary", on);
      tries.classList.toggle("btn-ghost", !on);
      tries.setAttribute("aria-pressed", String(on));
      tries.setAttribute("aria-disabled", String(!!opening));
      tries.replaceChildren(icon(on ? "pause" : "mic", 15), h("span", { text: t(on ? "live.stop" : "live.try") }));
      mic.paint();
      speaker?.paint();
      trouble.hidden = !wrong;
      trouble.replaceChildren(
        ...(wrong
          ? [notice("error", k(`k.live.why.${wrong}`), wrong === "micNone" ? null : button(k("k.live.mic"), { small: true, icon: "external", fk: "micSettings", onClick: () => void api.openLocation("microphone") }))]
          : []),
      );
    },
  };
  drawn = mine;
  mine.paint();
  return [
    row(t("live.mic"), null, h("div", { class: "btn-row" }, level, mic.away, mic.el, tries)),
    trouble,
    speaker ? row(t("live.speaker"), null, h("div", { class: "btn-row" }, speaker.away, speaker.el, sounds)) : null,
  ];
}

/** The page is left: what was tried is over, and nothing is drawn any more. */
export function devicesHidden(): void {
  endTry();
  drawn = null;
}

/** For the demo: the devices as the web view would name them, without a microphone; null: it has named none yet. */
export function pretendDevices(devices: Record<Kind, AudioDevice[]> | null): void {
  heard = devices;
}
