// The mascot's sentences: "shop-web needs your approval", read out once its call
// has sounded. Off until the user switches it on (Settings, Notifications).
//
// The computer reads them with its own speech engine: the web view's on Windows
// and macOS, Speech Dispatcher on Linux (`speech.rs`). Only voices that live on
// this computer are used. A web view can offer others, which would send the
// sentence away to be read. A sentence names the session and what happened to
// it, never what a command says.

import { Bridge } from "./bridge";
import type { MascotTheme } from "./mascot-theme";
import type { Settings } from "./settings-model";

export interface SpeechVoice {
  /** What the engine calls it, and what the setting keeps. */
  name: string;
  /** Its language, as the engine writes it ("tr-TR", "tr_TR", "tr"). */
  lang: string;
}

/** How a mascot talks: 1 is the voice's own pitch and pace. */
export interface Tone {
  pitch: number;
  rate: number;
}

const TONES: Record<MascotTheme, Tone> = {
  owl: { pitch: 0.95, rate: 0.95 },
  wolf: { pitch: 0.75, rate: 0.95 },
  hawk: { pitch: 1.15, rate: 1.1 },
  octopus: { pitch: 1.3, rate: 0.95 },
  lion: { pitch: 0.6, rate: 0.9 },
  canary: { pitch: 1.75, rate: 1.15 },
  eagle: { pitch: 0.9, rate: 1.05 },
  fox: { pitch: 1.35, rate: 1.1 },
  kangal: { pitch: 0.7, rate: 1 },
  vancat: { pitch: 1.5, rate: 1 },
  panda: { pitch: 0.85, rate: 0.85 },
  penguin: { pitch: 1.25, rate: 1.05 },
  dragon: { pitch: 0.55, rate: 0.95 },
  chameleon: { pitch: 1.1, rate: 0.85 },
  robot: { pitch: 0.8, rate: 1.15 },
  ghost: { pitch: 1.6, rate: 0.85 },
  astronaut: { pitch: 1.2, rate: 0.9 },
  cloud: { pitch: 1.45, rate: 0.8 },
  lantern: { pitch: 1.05, rate: 0.9 },
  nazar: { pitch: 1.6, rate: 0.9 },
  cactus: { pitch: 0.9, rate: 0.8 },
  mushroom: { pitch: 1.2, rate: 0.8 },
};

export function toneOf(theme: MascotTheme): Tone {
  return TONES[theme] ?? TONES.owl;
}

/** The language a voice's or a page's tag names, for comparing: "tr_TR" is "tr", "zh-Hant" is "zh". */
const main = (tag: string) => tag.toLowerCase().split(/[-_]/)[0];

/** Where a tag's Chinese or Portuguese is from, when it says so. */
function region(tag: string): string {
  const parts = tag.toLowerCase().split(/[-_]/).slice(1);
  if (parts.some((p) => ["hant", "tw", "hk", "mo"].includes(p))) return "hant";
  if (parts.some((p) => ["hans", "cn", "sg"].includes(p))) return "hans";
  return parts[0] ?? "";
}

/** The voices that speak a language, those of its own region first. */
export function voicesFor<V extends SpeechVoice>(voices: readonly V[], lang: string): V[] {
  const own = region(lang);
  return voices
    .filter((v) => main(v.lang) === main(lang))
    .sort((a, b) => Number(region(b.lang) === own) - Number(region(a.lang) === own));
}

/** The voice to speak with: the one the user picked while it speaks the language, or the first that does. */
export function pickVoice<V extends SpeechVoice>(voices: readonly V[], lang: string, wanted: string): V | null {
  const able = voicesFor(voices, lang);
  return able.find((v) => v.name === wanted) ?? able[0] ?? null;
}

/**
 * A line of the island as somebody would say it: without the signs in front
 * ("✓ shop-web finished"), and a name read as words ("shop web"). A name is
 * whatever a folder is called, so a long one is cut.
 */
export function spoken(line: string): string {
  return line
    .replace(/^[^\p{L}\p{N}]+/u, "")
    // No look-behind: the web views of macOS 11 to 13.2 have none, and throw.
    .replace(/([\p{L}\p{N}])[-_/\\]+(?=[\p{L}\p{N}])/gu, "$1 ")
    .replace(/[\p{C}\s]+/gu, " ")
    .trim()
    .slice(0, 160);
}

/** The web view's own engine, where it has one. */
function engine(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

/** The voices of the web view that need no network. */
function localVoices(): SpeechSynthesisVoice[] {
  return engine()?.getVoices().filter((v) => v.localService) ?? [];
}

/**
 * Every voice this computer can speak `lang` with. The web view lists its own a
 * moment after it is first asked, so an empty list is asked for once more.
 */
export async function speechVoices(lang: string): Promise<SpeechVoice[]> {
  const synth = engine();
  if (synth && !localVoices().length) {
    await new Promise<void>((done) => {
      const timer = window.setTimeout(done, 700);
      synth.addEventListener(
        "voiceschanged",
        () => {
          window.clearTimeout(timer);
          done();
        },
        { once: true },
      );
    });
  }
  const here = localVoices().map((v) => ({ name: v.name, lang: v.lang }));
  return voicesFor(here.length ? here : ((await Bridge.speechVoices(lang)) ?? []), lang);
}

/** What decides whether and how the mascot speaks. */
type SpeechSettings = Pick<Settings, "speak" | "speakVoice" | "soundEnabled" | "soundVolume" | "mascotTheme">;

/** What had to wait for so long isn't said any more. */
const STALE_MS = 20_000;

class Speaker {
  private enabled = false;
  /** Do-not-disturb, quiet hours or a full-screen app: say nothing. */
  private quiet = false;
  private volume = 0.35;
  /** The voice the user picked; "" lets the computer choose. */
  private voice = "";
  private theme: MascotTheme = "owl";
  private lang = "en";

  private timer: number | null = null;
  /** What waits to be said, or is being said, is a request: other news doesn't cut it off. */
  private urgent = false;
  /** Kept while it is read: Chromium drops an utterance nobody holds, and its voice with it. */
  private reading: SpeechSynthesisUtterance | null = null;

  /** The settings it speaks by, and the language of the island's lines. */
  apply(s: SpeechSettings, lang: string) {
    this.enabled = s.speak && s.soundEnabled;
    this.volume = s.soundVolume;
    this.voice = s.speakVoice;
    this.theme = s.mascotTheme;
    this.lang = lang;
    // The engine lists its voices a moment after it is first asked: ask ahead of the first sentence.
    if (this.enabled) engine()?.getVoices();
    else this.hush();
  }

  setQuiet(quiet: boolean) {
    this.quiet = quiet;
    if (quiet) this.hush();
  }

  /** The microphone is open: what is to be said waits until it is closed. */
  private held = false;
  private kept: { line: string; wait: number; urgent: boolean; at: number } | null = null;

  hold(on: boolean) {
    if (on === this.held) return;
    this.held = on;
    if (on) return this.hush();
    const late = this.kept;
    this.kept = null;
    // A talk with the mascot takes longer than a command: what came up at its beginning is old news by then.
    if (late && Date.now() - late.at < STALE_MS) this.say(late.line, late.wait, late.urgent);
  }

  /** Says a line of the island after `wait` seconds: once the mascot's call is over. */
  say(line: string, wait = 0, urgent = false) {
    if (!this.enabled || this.quiet || this.volume <= 0) return;
    if (this.held) {
      if (urgent || !this.kept?.urgent) this.kept = { line, wait, urgent, at: Date.now() };
      return;
    }
    if (this.urgent && !urgent && (this.timer != null || this.reading)) return;
    this.later(line, wait, urgent);
  }

  /** The button in Settings: says it whatever the switches say. */
  preview(line: string) {
    this.later(line, 0, false);
  }

  /** What it was saying, or going to say, is old news. */
  hush() {
    if (this.timer != null) window.clearTimeout(this.timer);
    this.timer = null;
    if (!this.reading) return;
    this.reading = null;
    engine()?.cancel();
  }

  private later(line: string, wait: number, urgent: boolean) {
    const text = spoken(line);
    if (!text) return;
    if (this.timer != null) window.clearTimeout(this.timer);
    this.urgent = urgent;
    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.read(text);
    }, wait * 1000);
  }

  private read(text: string) {
    const synth = engine();
    const tone = toneOf(this.theme);
    // A voice is heard over what else plays at half the loudness of a cue's tones.
    const volume = Math.min(1, 0.3 + this.volume);
    const voices = localVoices();
    if (synth && voices.length) {
      const voice = pickVoice(voices, this.lang, this.voice);
      // Turkish read by an English voice is noise.
      if (!voice) return;
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.pitch = tone.pitch;
      u.rate = tone.rate;
      u.volume = volume;
      u.onend = u.onerror = () => {
        if (this.reading === u) this.reading = null;
      };
      synth.cancel();
      this.reading = u;
      synth.speak(u);
      return;
    }
    void Bridge.speechSay(text, this.lang, this.voice, tone.pitch, tone.rate, volume);
  }
}

export const Speech = new Speaker();
