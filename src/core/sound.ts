// Synthesised sounds. No audio files: every cue is a few oscillators and an
// envelope, so the app ships nothing it did not make itself and each sound can
// be tuned in code.
//
// The cues that carry news are said by the mascot, in a voice of its own
// (`voice.ts`), or are short tones when the user prefers those.
//
// The user may put a file of their own in Nobi's sounds folder, named after a
// cue (`finish.wav`): Rust reads it (`sounds.rs`) and it plays in the cue's
// place. A file the browser can't decode leaves the synthesised cue playing.
//
// The AudioContext is suspended after every cue, a moment after its last note: a
// running one keeps an audio thread busy, and at first the sound device open, even
// when it is silent. (Waiting for the island to go quiet is not enough: its mascot
// is awake for as long as an agent works.)

import type { MascotTheme } from "./mascot-theme";
import { VOICE_RATE, babble, renderVoice, type Tune, type VoiceMood } from "./voice";

export type SoundName =
  | "hoot"
  | "peek"
  | "open"
  | "close"
  | "approval"
  | "danger"
  | "allow"
  | "deny"
  | "finish"
  | "error"
  | "tick"
  | "poke"
  | "dizzy"
  | "blip"
  | "focus"
  | "timer"
  | "reminder"
  | "knock"
  | "talk";

/** A file of the user's for one cue, as `sounds.rs` reads it. */
interface CustomSoundFile {
  name: string;
  file: string;
  /** The file, base64. */
  data: string;
}

export interface CustomSounds {
  folder: string;
  sounds: CustomSoundFile[];
  /** Files named after a cue that are over the size limit. */
  tooLarge: string[];
  /** Files no sound is played from: no sound has their name. */
  unknown?: string[];
}

/** A cue is short; a longer file is cut here. */
const CUSTOM_MAX_SECONDS = 10;

interface CustomCue {
  bytes: ArrayBuffer;
  buffer: AudioBuffer | null;
  /** The browser couldn't decode it: the synthesised cue plays. */
  failed: boolean;
}

/** The bytes of a base64 string, or null when it isn't one. */
export function bytesOf(data: string): ArrayBuffer | null {
  try {
    const raw = atob(data);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out.length ? out.buffer : null;
  } catch {
    return null;
  }
}

type Wave = OscillatorType;

interface Note {
  /** Start offset, seconds. */
  at: number;
  freq: number;
  /** Frequency to glide to by the end of the note. */
  to?: number;
  dur: number;
  wave?: Wave;
  gain?: number;
  /** Vibrato depth in Hz (owl hoots wobble a little). */
  vibrato?: number;
}

const SOUNDS: Record<SoundName, Note[]> = {
  // Two soft, breathy notes: "hu — huuu".
  hoot: [
    { at: 0, freq: 392, to: 370, dur: 0.22, wave: "sine", gain: 0.9, vibrato: 4 },
    { at: 0.3, freq: 370, to: 330, dur: 0.5, wave: "sine", gain: 1, vibrato: 6 },
  ],
  peek: [{ at: 0, freq: 620, to: 880, dur: 0.09, wave: "sine", gain: 0.5 }],
  open: [
    { at: 0, freq: 440, to: 660, dur: 0.12, wave: "triangle", gain: 0.45 },
  ],
  close: [
    { at: 0, freq: 620, to: 400, dur: 0.12, wave: "triangle", gain: 0.4 },
  ],
  approval: [
    { at: 0, freq: 659, dur: 0.14, wave: "triangle", gain: 0.7 },
    { at: 0.16, freq: 880, dur: 0.22, wave: "triangle", gain: 0.7 },
  ],
  danger: [
    { at: 0, freq: 880, dur: 0.11, wave: "square", gain: 0.25 },
    { at: 0.16, freq: 880, dur: 0.11, wave: "square", gain: 0.25 },
    { at: 0.32, freq: 698, dur: 0.24, wave: "square", gain: 0.25 },
  ],
  allow: [
    { at: 0, freq: 523, dur: 0.08, wave: "sine", gain: 0.6 },
    { at: 0.08, freq: 784, dur: 0.16, wave: "sine", gain: 0.6 },
  ],
  deny: [{ at: 0, freq: 330, to: 220, dur: 0.22, wave: "triangle", gain: 0.6 }],
  finish: [
    { at: 0, freq: 523, dur: 0.12, wave: "sine", gain: 0.55 },
    { at: 0.1, freq: 659, dur: 0.12, wave: "sine", gain: 0.55 },
    { at: 0.2, freq: 784, dur: 0.12, wave: "sine", gain: 0.55 },
    { at: 0.3, freq: 1047, dur: 0.3, wave: "sine", gain: 0.5 },
  ],
  error: [
    { at: 0, freq: 196, dur: 0.18, wave: "sawtooth", gain: 0.22 },
    { at: 0.2, freq: 165, dur: 0.3, wave: "sawtooth", gain: 0.22 },
  ],
  tick: [{ at: 0, freq: 1400, dur: 0.025, wave: "sine", gain: 0.25 }],
  poke: [{ at: 0, freq: 900, to: 1300, dur: 0.07, wave: "sine", gain: 0.5 }],
  dizzy: [
    { at: 0, freq: 500, to: 900, dur: 0.25, wave: "sine", gain: 0.4, vibrato: 30 },
    { at: 0.25, freq: 900, to: 400, dur: 0.35, wave: "sine", gain: 0.4, vibrato: 30 },
  ],
  blip: [{ at: 0, freq: 740, dur: 0.05, wave: "sine", gain: 0.35 }],
  // A focus run is over: three bell-like notes, lighter than "finish".
  focus: [
    { at: 0, freq: 880, dur: 0.16, wave: "sine", gain: 0.42 },
    { at: 0.15, freq: 1175, dur: 0.16, wave: "sine", gain: 0.4 },
    { at: 0.3, freq: 1568, dur: 0.42, wave: "sine", gain: 0.32 },
  ],
  // A timer the user set has run out: a trill, as a kitchen's has it.
  timer: [
    { at: 0, freq: 1319, dur: 0.1, wave: "triangle", gain: 0.5 },
    { at: 0.11, freq: 1047, dur: 0.1, wave: "triangle", gain: 0.5 },
    { at: 0.22, freq: 1319, dur: 0.1, wave: "triangle", gain: 0.5 },
    { at: 0.33, freq: 1047, dur: 0.1, wave: "triangle", gain: 0.5 },
    { at: 0.44, freq: 1319, dur: 0.34, wave: "triangle", gain: 0.45 },
  ],
  // An agenda item's time: a soft double ping.
  reminder: [
    { at: 0, freq: 988, dur: 0.09, wave: "sine", gain: 0.38 },
    { at: 0.15, freq: 988, dur: 0.16, wave: "sine", gain: 0.32 },
  ],
  // The mascot knocks on the window an agent waits in: three taps on wood, as its foot comes down (KNOCKS in baykus/owl.ts).
  knock: [
    { at: 0.4, freq: 320, to: 180, dur: 0.05, wave: "triangle", gain: 0.6 },
    { at: 0.64, freq: 320, to: 180, dur: 0.05, wave: "triangle", gain: 0.6 },
    { at: 0.88, freq: 350, to: 190, dur: 0.06, wave: "triangle", gain: 0.7 },
  ],
  // The mascot talks in the bubble. Without a voice of its own it only makes itself noticed.
  talk: [{ at: 0, freq: 660, to: 740, dur: 0.06, wave: "sine", gain: 0.22 }],
};

/** Every cue's name: the names a file of the user's may carry. */
export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[];

/** The cues a mascot says itself, and what it says. The rest are the island's own small noises. */
const SAID: Partial<Record<SoundName, VoiceMood>> = {
  hoot: "ask",
  approval: "ask",
  danger: "alarm",
  finish: "done",
  error: "sad",
  poke: "poke",
  dizzy: "ask",
};

/** The user has asked for this one, to the minute: it is heard while it is quiet, too. */
const ANYWAY: SoundName = "timer";

class SoundEngine {
  enabled = true;
  volume = 0.35;
  /** Cues switched off one by one in Settings. */
  private muted = new Set<string>();
  /** Do-not-disturb, quiet hours or a full-screen app: stay silent. */
  quiet = false;
  /** The user's own files, by cue. */
  private custom = new Map<SoundName, CustomCue>();
  /** The mascot the news is said by; null: short tones. */
  private speaker: MascotTheme | null = null;
  /** Its calls, each worked out the first time it is heard. */
  private calls = new Map<VoiceMood, AudioBuffer>();

  /** News sounds for so many seconds: what else plays gives way (core/murmur.ts). */
  onNews: (seconds: number) => void = () => {};

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private idleTimer: number | null = null;
  /** When the last of what is playing ends (`performance.now()`). */
  private ends = 0;
  /** So much higher or lower are the tones of the cue that is being played. */
  private pitch = 1;

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = window.AudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    const master = ctx.createGain();
    // Synth cues are louder than recorded ones would be; keep the ceiling low.
    master.gain.value = this.volume * 0.5;
    master.connect(ctx.destination);
    this.ctx = ctx;
    this.master = master;
    return ctx;
  }

  /** WebView2 can hand us a suspended context; call after any user input. */
  resume() {
    if (!this.ctx) return;
    void this.ctx.resume();
    this.suspendAfter(0);
  }

  /**
   * The island went quiet: suspend after the tail of whatever just played. A
   * file of the user's can outlast a synthesised cue by seconds, and a context
   * suspended under it would keep the rest for the next cue. `after`: seconds a
   * cue that has just been asked for still takes, where no frame loop calls this.
   */
  idle(after = 0) {
    if (!this.ctx || this.idleTimer != null || (this.ctx.state !== "running" && !after)) return;
    this.suspendAfter(after * 1000);
  }

  /** Suspends once `ms` and whatever is playing have passed, plus the tail. */
  private suspendAfter(ms: number) {
    this.cancelIdle();
    this.idleTimer = window.setTimeout(
      () => {
        this.idleTimer = null;
        void this.ctx?.suspend();
      },
      Math.max(ms, this.ends - performance.now()) + 1500,
    );
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume * 0.5;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
  }

  setMuted(names: string[]) {
    this.muted = new Set(names);
  }

  /** Whose voice the news is said in; null for short tones. */
  setVoice(theme: MascotTheme | null) {
    if (theme === this.speaker) return;
    this.speaker = theme;
    this.calls.clear();
  }

  /** The user's files replace the cues they are named after; the rest stay synthesised. */
  setCustom(files: readonly CustomSoundFile[]) {
    this.custom.clear();
    for (const f of files) {
      if (!Object.prototype.hasOwnProperty.call(SOUNDS, f.name)) continue;
      const bytes = bytesOf(f.data);
      if (bytes) this.custom.set(f.name as SoundName, { bytes, buffer: null, failed: false });
    }
  }

  /** Whether a file of the user's plays for this cue. */
  hasCustom(name: SoundName): boolean {
    const cue = this.custom.get(name);
    return !!cue && !cue.failed;
  }

  /** Plays a cue; the mascot may say it its own way (`mood`), a tone stays the cue's. */
  play(name: SoundName, mood?: VoiceMood, pitch = 1) {
    if (!this.enabled || (this.quiet && name !== ANYWAY) || this.volume <= 0 || this.muted.has(name)) return;
    if (SAID[name] || name === "reminder") this.onNews(this.length(name, mood) + 0.6);
    this.pitch = pitch;
    this.preview(name, mood);
    this.pitch = 1;
  }

  /** The mascot says something that takes so many `seconds`: it murmurs along in its own voice. A file of the user's plays instead. */
  murmur(seconds: number, tune: Tune): void {
    if (!this.enabled || this.quiet || this.volume <= 0 || this.muted.has("talk")) return;
    if (!this.speaker || this.hasCustom("talk")) return this.play("talk");
    this.talks(this.speaker, seconds, tune);
  }
  /** Whatever it says is over: another line, or the user is typing. */
  hush(): void {
    this.talking?.stop();
    this.talking = null;
  }
  private talking: AudioBufferSourceNode | null = null;
  private sentences = 0;

  private talks(theme: MascotTheme, seconds: number, tune: Tune): void {
    const ctx = this.ensure();
    const master = this.master;
    if (!ctx || !master) return;
    this.cancelIdle();
    if (ctx.state === "suspended") void ctx.resume();
    this.hush();
    const samples = babble(theme, seconds, tune, this.sentences++);
    const buffer = ctx.createBuffer(1, samples.length, VOICE_RATE);
    buffer.getChannelData(0).set(samples);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = 1.6;
    src.connect(gain).connect(master);
    src.start(ctx.currentTime + 0.01);
    src.onended = () => { if (this.talking === src) this.talking = null; };
    this.talking = src;
    this.ends = Math.max(this.ends, performance.now() + buffer.duration * 1000);
    this.suspendAfter(0);
  }

  /**
   * A preview button in Settings: plays regardless of mute and quiet. Like every
   * cue it suspends the context once it has finished; a later one puts that off.
   */
  preview(name: SoundName, mood?: VoiceMood) {
    this.force(name, mood);
    if (!this.ctx) return;
    this.ends = Math.max(this.ends, performance.now() + this.length(name, mood) * 1000);
    // Armed whatever the state: a resume() just asked for may not have happened yet.
    this.suspendAfter(0);
  }

  /** How long a cue takes, in seconds. */
  length(name: SoundName, said: VoiceMood | undefined = SAID[name]): number {
    const own = this.custom.get(name);
    if (own && !own.failed) return Math.min(own.buffer?.duration ?? CUSTOM_MAX_SECONDS, CUSTOM_MAX_SECONDS);
    const mood = this.speaker ? said : undefined;
    const call = mood && this.calls.get(mood);
    return call ? call.duration : Math.max(...SOUNDS[name].map((n) => n.at + n.dur));
  }

  /** Plays regardless of mute and quiet: play() checks those first. */
  force(name: SoundName, mood?: VoiceMood) {
    if (name === "talk" && this.speaker && !this.hasCustom(name)) return this.talks(this.speaker, 1.1, "down");
    const ctx = this.ensure();
    const master = this.master;
    if (!ctx || !master) return;
    this.cancelIdle();
    if (ctx.state === "suspended") void ctx.resume();

    const own = this.custom.get(name);
    if (own && !own.failed) {
      if (own.buffer) {
        this.file(ctx, master, own.buffer);
        return;
      }
      // First play: decode, then play. decodeAudioData takes the buffer it is
      // given, so it gets a copy.
      ctx.decodeAudioData(own.bytes.slice(0)).then(
        (buffer) => {
          own.buffer = buffer;
          this.file(ctx, master, buffer);
        },
        () => {
          own.failed = true;
          this.synth(ctx, master, name, mood);
        },
      );
      return;
    }
    this.synth(ctx, master, name, mood);
  }

  /** Made here: the mascot's call where it has one for the cue, or the cue's notes. */
  private synth(ctx: AudioContext, out: AudioNode, name: SoundName, mood = SAID[name]) {
    if (this.speaker && mood) {
      this.say(ctx, out, this.speaker, mood, name === "dizzy");
      return;
    }
    const t0 = ctx.currentTime + 0.01;
    for (const n of SOUNDS[name]) this.note(ctx, out, t0, n);
  }

  private say(ctx: AudioContext, out: AudioNode, theme: MascotTheme, mood: VoiceMood, dizzy: boolean) {
    let call = this.calls.get(mood);
    if (!call) {
      const samples = renderVoice(theme, mood);
      call = ctx.createBuffer(1, samples.length, VOICE_RATE);
      call.getChannelData(0).set(samples);
      this.calls.set(mood, call);
    }
    const src = ctx.createBufferSource();
    src.buffer = call;
    // The master is halved for the tones, which are louder than a voice.
    const gain = ctx.createGain();
    gain.gain.value = 1.6;
    src.connect(gain).connect(out);
    const t0 = ctx.currentTime + 0.01;
    if (dizzy) {
      // Spun around, its voice goes up and down with it.
      const spin = ctx.createOscillator();
      const depth = ctx.createGain();
      spin.frequency.value = 5;
      depth.gain.value = 0.28;
      spin.connect(depth).connect(src.playbackRate);
      spin.start(t0);
      spin.stop(t0 + call.duration * 2);
    }
    src.start(t0);
  }

  private file(ctx: AudioContext, out: AudioNode, buffer: AudioBuffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    // The master is halved for the synthesised cues; a recording is not that loud.
    const gain = ctx.createGain();
    gain.gain.value = 2;
    src.connect(gain).connect(out);
    const t0 = ctx.currentTime + 0.01;
    src.start(t0);
    src.stop(t0 + CUSTOM_MAX_SECONDS);
    const ends = performance.now() + Math.min(buffer.duration, CUSTOM_MAX_SECONDS) * 1000;
    this.ends = Math.max(this.ends, ends);
    // Decoding can finish after the island asked to go quiet: ask again, with the file's length.
    if (this.idleTimer != null) this.suspendAfter(0);
  }

  private note(ctx: AudioContext, out: AudioNode, t0: number, n: Note) {
    const start = t0 + n.at;
    const end = start + n.dur;
    const osc = ctx.createOscillator();
    osc.type = n.wave ?? "sine";
    osc.frequency.setValueAtTime(n.freq * this.pitch, start);
    if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to * this.pitch, end);

    const env = ctx.createGain();
    const peak = n.gain ?? 0.5;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.02, n.dur / 3));
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    let lfo: OscillatorNode | null = null;
    if (n.vibrato) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = 7;
      const depth = ctx.createGain();
      depth.gain.value = n.vibrato;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(start);
      lfo.stop(end + 0.02);
    }

    osc.connect(env).connect(out);
    osc.start(start);
    osc.stop(end + 0.02);
  }

  private cancelIdle() {
    if (this.idleTimer != null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }
}

export const Sound = new SoundEngine();
