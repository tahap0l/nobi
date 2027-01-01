// The mascot's sentences: "shop-web needs your approval", read out once its call
// has sounded. Off until the user switches it on (Settings, Notifications).
//
// The computer reads them with its own speech engine: the web view's on Windows
// and macOS, Speech Dispatcher on Linux (`speech.rs`). Only voices that live on
// this computer are used. A web view can offer others, which would send the
// sentence away to be read. A sentence names the session and what happened to
// it, never what a command says.

import { Bridge } from "./bridge";
import { toneOf, type Tone } from "./character";
import type { MascotTheme } from "./mascot-theme";
import { SPEAK_NEWS, SPEAK_RATE, type Settings, type SpeakNews } from "./settings-model";

export interface SpeechVoice {
  /** What the engine calls it, and what the setting keeps. */
  name: string;
  /** Its language, as the engine writes it ("tr-TR", "tr_TR", "tr"). */
  lang: string;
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

/** What decides whether and how the mascot speaks. What an older caller doesn't name is as it was before there was a choice. */
type SpeechSettings = Pick<Settings, "speak" | "speakVoice" | "soundEnabled" | "soundVolume" | "mascotTheme"> &
  Partial<Pick<Settings, "speakNews" | "speakRate" | "speakVolume" | "speakTone">>;

/** The news that was said before one could choose: the first four of the list. */
const ALWAYS: readonly string[] = SPEAK_NEWS.slice(0, 4);

/**
 * How high and how fast a sentence is read: as the mascot is or as the voice is (`plain`), at the user's own
 * pace on top of that. An engine takes a tenth to ten times a voice's pace, and sounds like nothing at the ends.
 */
export function toneFor(theme: MascotTheme, plain: boolean, pace: number): Tone {
  const { pitch, rate } = plain ? { pitch: 1, rate: 1 } : toneOf(theme);
  const own = Number.isFinite(pace) ? Math.min(SPEAK_RATE.max, Math.max(SPEAK_RATE.min, pace)) : 1;
  return { pitch, rate: Math.min(3, Math.max(0.3, rate * own)) };
}

/** What had to wait for so long isn't said any more. */
const STALE_MS = 20_000;

class Speaker {
  private enabled = false;
  /** Do-not-disturb, quiet hours or a full-screen app: say nothing. */
  private quiet = false;
  /** How loud it reads, 0 to 1. */
  private volume = 0.65;
  /** The voice the user picked; "" lets the computer choose. */
  private voice = "";
  private theme: MascotTheme = "owl";
  private lang = "en";
  /** The news it says. */
  private news: readonly string[] = ALWAYS;
  private pace = 1;
  private plain = false;

  private timer: number | null = null;
  /** What waits to be said, or is being said, is a request: other news doesn't cut it off. */
  private urgent = false;
  /** Kept while it is read: Chromium drops an utterance nobody holds, and its voice with it. */
  private reading: SpeechSynthesisUtterance | null = null;

  /** The settings it speaks by, and the language of the island's lines. */
  apply(s: SpeechSettings, lang: string) {
    this.enabled = s.speak && s.soundEnabled;
    // A voice is heard over what else plays at half the loudness of a cue's tones: so loud it was while it had no loudness of its own.
    this.volume = s.speakVolume ?? Math.min(1, 0.3 + s.soundVolume);
    this.voice = s.speakVoice;
    this.theme = s.mascotTheme;
    this.lang = lang;
    this.news = s.speakNews ?? ALWAYS;
    this.pace = s.speakRate ?? 1;
    this.plain = s.speakTone === "plain";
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
    // A talk may take long: what came up at its beginning is old news by then.
    if (late && Date.now() - late.at < STALE_MS) this.say(late.line, late.wait, late.urgent);
  }

  /** Whether news of that kind is said at all, as things stand. */
  says(kind: SpeakNews): boolean {
    return this.enabled && !this.quiet && this.volume > 0 && this.news.includes(kind);
  }

  /** Says a line of the island after `wait` seconds: once the mascot's call is over. `kind`: what news it is, which the user may not want said. */
  say(line: string, wait = 0, urgent = false, kind?: SpeakNews) {
    if (!this.enabled || this.quiet || this.volume <= 0) return;
    if (kind && !this.news.includes(kind)) return;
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
    const tone = toneFor(this.theme, this.plain, this.pace);
    const { volume } = this;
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
