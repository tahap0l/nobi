// The bubble's part in speaking instead of typing (src-tauri/src/dictate.rs). It is the one page that may have the
// microphone: it records while a box's microphone or the key is held, for its own line or for a box of the
// island's, says so all the while, and hands what it heard to Rust, which has it written down by whom the user
// chose. The words come back into the box that asked and are never sent on. Nothing of it is kept here.

import { loudOf, openMic, recordsSound } from "../core/audio-devices";
import { Bridge } from "../core/bridge";
import { endOf, type Levels } from "../core/live";
import { State } from "../core/state";
import { onLangChange } from "../i18n/core";
import { k } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import { ICONS } from "./icons";
import { whyNot } from "./live-line";
import { WaveView } from "./live-wave";

/** What Rust says came of a dictation (`dictated`): the words for the box `into`, or a word for why there are none. */
export interface Dictated {
  id: number;
  into: string;
  text: string;
  why: string;
}

/** What the bubble has for it. */
export interface DictateHost {
  /** The bubble's own line takes these words, where the cursor stands. */
  write(text: string): void;
  /** It records for its own line, or no more: the line makes room for the bar. */
  records(on: boolean): void;
  /** The keyboard is wanted in the line again. */
  focus(): void;
  /** What went wrong, in a sentence, with a way to the settings where a key is what is missing. */
  failed(text: string, key: boolean): void;
  /** It came only to listen for another window's box, and that is over. */
  leave(): void;
}

/** What a recorder is opened with; the pictures and the tests have a pretend one. */
export interface Ear {
  /** Stops, and gives what was recorded: the sound, and of which kind it is. */
  stop(): Promise<{ sound: Blob; kind: string }>;
  /** Lets go of the microphone without anything being kept. */
  drop(): void;
  level(): number;
}

/** The kinds a web view records in, as OpenAI takes them: the first one this web view can make. */
const KINDS = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

/** Opens the chosen microphone and records it. Throws "mic-…" when there is none to open. */
export async function listen(): Promise<Ear> {
  // A web view that can't record (macOS before 11.3): as where there is no microphone.
  if (!recordsSound()) throw new Error("mic-none");
  let stream: MediaStream;
  try {
    stream = await openMic(State.settings.talkMic, { echoCancellation: true, noiseSuppression: true, autoGainControl: true });
  } catch (err) {
    throw new Error(whyNot((err as { name?: string } | null)?.name ?? ""));
  }
  const close = () => stream.getTracks().forEach((track) => track.stop());
  const kind = KINDS.find((kind) => MediaRecorder.isTypeSupported(kind));
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, kind ? { mimeType: kind } : undefined);
  } catch {
    close();
    throw new Error("mic-busy");
  }
  const parts: Blob[] = [];
  recorder.addEventListener("dataavailable", ({ data }) => data.size && parts.push(data));
  recorder.start(250);
  // Only for the wave: nothing of it is kept.
  let context: AudioContext | null = null;
  let read = () => 0;
  try {
    context = new AudioContext();
    const node = context.createAnalyser();
    const wave = new Uint8Array((node.fftSize = 512));
    context.createMediaStreamSource(stream).connect(node);
    void context.resume();
    read = () => (node.getByteTimeDomainData(wave), loudOf(wave));
  } catch {
    context = null;
  }
  const over = () => {
    close();
    void context?.close();
  };
  return {
    level: read,
    drop() {
      if (recorder.state !== "inactive") recorder.stop();
      over();
    },
    stop: () =>
      new Promise((done) => {
        const give = () => {
          over();
          done({ sound: new Blob(parts, { type: recorder.mimeType || kind || "audio/webm" }), kind: recorder.mimeType || kind || "audio/webm" });
        };
        if (recorder.state === "inactive") return give();
        recorder.addEventListener("stop", give, { once: true });
        recorder.stop();
      }),
  };
}

/** A sound as Rust takes it: base64, a piece at a time, as a long one is too many arguments at once. */
export async function inBase64(sound: Blob): Promise<string> {
  const bytes = new Uint8Array(await sound.arrayBuffer());
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x6000) text += String.fromCharCode(...bytes.subarray(at, at + 0x6000));
  return btoa(text);
}

export interface Dictating {
  /** The microphone in the line: begins a dictation for it, or ends the one that runs. */
  button: HTMLButtonElement;
  /** What stands in the place of the line, or among what was said, while it records. */
  bar: HTMLElement;
  on(): boolean;
  /** The button, or the key. */
  press(): void;
  /** Rust has it record for another window's box. */
  hears(id: number): void;
  /** Rust says: enough; `keep` false throws it away. */
  stop(id: number, keep: boolean): void;
  /** Rust says what came of it. */
  done(news: Dictated): void;
  /** Escape: what was said goes unwritten, and a bubble that came only to listen goes again. */
  cancel(): void;
  /** The bubble closes, a talk begins: whatever runs is let go of. */
  drop(): void;
}

/** The box of the bubble's own line, as Rust knows it. */
export const LINE = "line";

/** One for the whole bubble. `open`: how a recorder is opened. */
export function dictating(host: DictateHost, open: typeof listen = listen): Dictating {
  const button = h("button", { type: "button", class: "tool mic" }, icon(ICONS.mic, 18));
  const end = h("button", { type: "button", class: "tool" }, icon(ICONS.stop, 16));
  const state = h("span", { role: "status" });
  let level = 0;
  const wave = new WaveView((): Levels => ({ user: level, mascot: 0 }));
  const bar = h("div", { class: "live-bar dictate-bar", hidden: true }, end, h("div", { class: "live-state" }, state), wave.el);

  /** The dictation that runs: which one, whose box, its recorder once the microphone is open, and how far it is. */
  interface Run { id: number; mine: boolean; ear: Ear | null; writes: boolean; gone: boolean }
  let now: Run | null = null;
  /** Those whose sound Rust has, and whose words are still to come, while the next one is recorded already. */
  const written = new Map<number, Run>();
  /** The press that began one has not been answered yet. */
  let asks = false;
  let ticks: number | undefined;

  function draw(): void {
    const on = !!now;
    bar.hidden = !on;
    button.classList.toggle("on", on || asks);
    button.title = k("k.dictate");
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(on));
    end.title = k("k.dictate.stop");
    end.setAttribute("aria-label", end.title);
    end.disabled = !!now?.writes;
    bar.dataset.state = now?.writes ? "opens" : "on";
    state.textContent = now?.writes ? k("k.dictate.writes") : k("k.live.on");
    if (on && !now!.writes) wave.start();
    else wave.stop();
  }

  function clear(): void {
    window.clearInterval(ticks);
    const was = now;
    now = null;
    level = 0;
    draw();
    if (was?.mine) host.records(false);
  }

  /** Opens the microphone for the dictation `id`. */
  async function record(id: number, mine: boolean): Promise<void> {
    const before = now;
    // One that is being written down keeps its claim to the words; its bar makes room for the next.
    if (before?.writes) written.set(before.id, before);
    else before?.ear?.drop();
    window.clearInterval(ticks);
    const run: Run = { id, mine, ear: null, writes: false, gone: false };
    now = run;
    if (mine !== !!before?.mine) host.records(mine);
    draw();
    try {
      const ear = await open();
      // Let go of, or another one begun, while the microphone was opening.
      if (now !== run || run.gone) return ear.drop();
      run.ear = ear;
      ticks = window.setInterval(() => (level = ear.level()), 60);
    } catch (err) {
      if (now !== run) return;
      void Bridge.dictateEnd(id, false);
      clear();
      const why = err instanceof Error ? err.message : "";
      says(why.startsWith("mic-") ? why : "mic-busy");
    }
  }

  /** What went wrong, in the bubble's own sentence for it. */
  function says(why: string): void {
    // No key, or one OpenAI doesn't take: the way to it is the page where it is kept.
    if (why === "nobody" || why === "key") return host.failed(k("k.dictate.key"), true);
    const end = endOf(why, "key");
    if (end) host.failed(k(`k.live.why.${end}`), end === "key");
  }

  async function finish(keep: boolean): Promise<void> {
    const mine = now;
    if (!mine || mine.writes) return;
    window.clearInterval(ticks);
    if (!keep || !mine.ear) {
      mine.gone = true;
      mine.ear?.drop();
      void Bridge.dictateEnd(mine.id, false);
      clear();
      if (!mine.mine) host.leave();
      return;
    }
    mine.writes = true;
    level = 0;
    draw();
    try {
      const { sound, kind } = await mine.ear.stop();
      if (now !== mine) return;
      await Bridge.dictateHeard(mine.id, await inBase64(sound), kind);
    } catch {
      if (now !== mine) return;
      void Bridge.dictateEnd(mine.id, false);
      clear();
      says("broken");
    }
  }

  async function begin(): Promise<void> {
    if (asks || now) return;
    asks = true;
    draw();
    host.focus();
    try {
      const { by, id } = await Bridge.dictateBegin(LINE);
      // The system types by itself from here on: nothing to record, and nothing to show but its own sign.
      if (by === "openai") void record(id, true);
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      // A word of Rust's is said in the bubble's own sentence; anything else is the system's own sentence.
      if (why === "key") says("key");
      else if (!/^[a-z-]+$/.test(why)) host.failed(why, false);
    } finally {
      asks = false;
      draw();
    }
  }

  const press = () => (now ? void finish(true) : void begin());
  button.addEventListener("click", press);
  end.addEventListener("click", () => void finish(true));
  draw();
  onLangChange(draw);
  return {
    button,
    bar,
    on: () => !!now,
    press,
    hears: (id) => void record(id, false),
    stop: (id, keep) => void (now?.id === id && finish(keep)),
    done({ id, text, why }) {
      const mine = now?.id === id ? now : written.get(id);
      if (!mine) return;
      // The next one is recorded already: the words go where they belong, and what shows that it records stays.
      if (written.delete(id)) return void (!why && mine.mine && text && host.write(text));
      clear();
      if (why) says(why);
      else if (mine.mine && text) host.write(text);
      if (!mine.mine && !why) host.leave();
      else if (mine.mine) host.focus();
    },
    cancel: () => void finish(false),
    drop() {
      written.clear();
      if (!now) return;
      now.gone = true;
      now.ear?.drop();
      void Bridge.dictateEnd(now.id, false);
      clear();
    },
  };
}
