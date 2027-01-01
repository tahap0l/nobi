// The line of a talk with the mascot: the microphone, the sound that comes back, and the messages beside them,
// all on one WebRTC connection between this web view and OpenAI. src/talk/live.ts knows what they mean.

import { NO_DEVICES, openMic, toSpeaker, type Devices } from "../core/audio-devices";
import type { Levels } from "../core/live";
import type { AudioDevice } from "../core/settings-model";

/** What the line tells of itself. */
export interface Tells {
  /** The other side can be heard. */
  up(): void;
  /** A message of the other side's. */
  message(data: unknown): void;
  /** There is no line, or no more of it: "no-path", "cut" or "mic-…". */
  lost(why: string): void;
}

/** A line, as far as a talk knows it. The pictures and the tests have a pretend one. */
export interface Line {
  /** What the other side needs to know to reach us. */
  offer(): Promise<string>;
  answer(sdp: string): Promise<void>;
  send(message: string): void;
  /** Closes the microphone, or opens it again; throws "mic-…" when it can't be. */
  mute(on: boolean): Promise<void>;
  /** Whether the other side hears the microphone: off, it is sent silence, and the microphone stays open. A line that can't leaves it out. */
  hears?(on: boolean): void;
  /** How loud each of the two is just now. */
  levels(): Levels;
  /** Silence at once, and a last message. */
  close(goodbye: string): void;
}

/** Whether this web view can hold a line. WebKitGTK's can't: then there is no button. */
export const canTalk = (): boolean =>
  typeof RTCPeerConnection === "function" && typeof navigator.mediaDevices?.getUserMedia === "function";

/** The name OpenAI gives the channel for the messages. */
const CHANNEL = "oai-events";
/** The ways to reach this computer are found in no time; one that isn't by then is left out. */
const GATHER_MS = 2_500;
/** So long it may take from OpenAI's answer to the first sound. */
const CONNECT_MS = 15_000;
/** A line that is gone for less has only hiccuped. */
const HICCUP_MS = 8_000;
/** So long the other side has for its own goodbye. */
const GOODBYE_MS = 1_200;

/** Why the microphone can't be had, by the name the web view gives the reason. */
export function whyNot(name: string): string {
  if (name === "NotAllowedError" || name === "SecurityError") return "mic-denied";
  return name === "NotFoundError" || name === "OverconstrainedError" ? "mic-none" : "mic-busy";
}

/** Opens the microphone the user chose (the system's where none was, or it is gone), with the mascot's own voice taken out of what it hears. */
async function microphone(chosen: AudioDevice): Promise<MediaStream> {
  try {
    return await openMic(chosen, { echoCancellation: true, noiseSuppression: true, autoGainControl: true });
  } catch (err) {
    throw new Error(whyNot((err as { name?: string } | null)?.name ?? ""));
  }
}

const silence = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

/** Tells how loud a stream is. */
class Meter {
  private readonly node: AnalyserNode;
  private readonly wave = new Uint8Array(512);

  constructor(context: AudioContext, stream: MediaStream) {
    this.node = context.createAnalyser();
    this.node.fftSize = this.wave.length;
    context.createMediaStreamSource(stream).connect(this.node);
  }

  level(): number {
    this.node.getByteTimeDomainData(this.wave);
    const sum = this.wave.reduce((all, v) => all + (v - 128) ** 2, 0);
    // A voice in a room is at a tenth of the full scale: the root brings that to the middle.
    const loud = Math.sqrt(sum / this.wave.length) / 128;
    return loud < 0.004 ? 0 : Math.min(1, Math.sqrt(loud) * 1.7);
  }
}

class WebRtcLine implements Line {
  private readonly pc = new RTCPeerConnection();
  private readonly channel = this.pc.createDataChannel(CHANNEL);
  private readonly audio = new Audio();
  /** Only for the levels and for silence: the sound itself comes out of `audio`. */
  private readonly context = typeof AudioContext === "function" ? new AudioContext() : null;
  private readonly sender: RTCRtpSender;
  private mic: MediaStream;
  private user: Meter | null = null;
  private mascot: Meter | null = null;
  private up = false;
  private closed = false;
  private waits: number | undefined;
  private still: MediaStreamTrack | null = null;
  private readonly tells: Tells;
  private readonly devices: Devices;

  constructor(mic: MediaStream, tells: Tells, devices: Devices) {
    this.tells = tells;
    this.devices = devices;
    this.mic = mic;
    this.sender = this.pc.addTrack(mic.getAudioTracks()[0], mic);
    void this.context?.resume();
    this.follow(mic);
    this.audio.autoplay = true;
    this.pc.addEventListener("track", ({ streams, track }) => {
      const stream = streams[0] ?? new MediaStream([track]);
      this.audio.srcObject = stream;
      // Out of the speaker the user chose, where the web view can choose one.
      void toSpeaker(this.audio, this.devices.speaker);
      void this.audio.play().catch(() => {});
      this.mascot = this.meter(stream);
    });
    this.pc.addEventListener("connectionstatechange", () => this.stands());
    this.channel.addEventListener("message", ({ data }) => this.message(data));
    // Its last message may still be on the way when it goes.
    this.channel.addEventListener("close", () => window.setTimeout(() => this.lost("cut"), 300));
  }

  private meter(stream: MediaStream): Meter | null {
    try {
      return this.context && new Meter(this.context, stream);
    } catch {
      return null;
    }
  }

  /** Silence to send. A track that nobody plays anything into would send nothing at all. */
  private silent(): MediaStreamTrack | null {
    if (this.still || !this.context) return this.still;
    const to = this.context.createMediaStreamDestination();
    const from = this.context.createConstantSource();
    from.offset.value = 0;
    from.connect(to);
    from.start();
    return (this.still = to.stream.getAudioTracks()[0]);
  }

  /** The microphone that is heard from now on. */
  private follow(mic: MediaStream): void {
    this.mic = mic;
    this.user = this.meter(mic);
    // It was unplugged: another one takes its place, if there is one.
    mic.getAudioTracks()[0].addEventListener("ended", () => {
      if (!this.closed && this.mic === mic) this.mute(false).catch((err: Error) => this.lost(err.message));
    });
  }

  private stands(): void {
    window.clearTimeout(this.waits);
    const state = this.pc.connectionState;
    if (state === "connected") {
      if (!this.up) this.tells.up();
      this.up = true;
    } else if (state === "disconnected") {
      this.waits = window.setTimeout(() => this.lost("cut"), HICCUP_MS);
    } else if (state === "failed" || state === "closed") {
      this.lost(this.up ? "cut" : "no-path");
    }
  }

  private message(data: unknown): void {
    if (!this.closed) this.tells.message(data);
    else if (String(data).includes("session.closed")) this.pc.close();
  }

  private lost(why: string): void {
    if (!this.closed) this.tells.lost(why);
  }

  async offer(): Promise<string> {
    const { pc } = this;
    await pc.setLocalDescription(await pc.createOffer());
    if (pc.iceGatheringState !== "complete") {
      await new Promise<void>((done) => {
        window.setTimeout(done, GATHER_MS);
        pc.addEventListener("icegatheringstatechange", () => pc.iceGatheringState === "complete" && done());
      });
    }
    return pc.localDescription?.sdp ?? "";
  }

  async answer(sdp: string): Promise<void> {
    if (this.closed) return;
    this.waits = window.setTimeout(() => this.lost("no-path"), CONNECT_MS);
    await this.pc.setRemoteDescription({ type: "answer", sdp }).catch(() => Promise.reject(new Error("bad-answer")));
  }

  send(message: string): void {
    if (this.channel.readyState === "open") this.channel.send(message);
  }

  async mute(on: boolean): Promise<void> {
    if (on) {
      silence(this.mic);
      this.user = null;
      // The model goes by what it hears, and has to hear that it is quiet.
      return this.sender.replaceTrack(this.silent());
    }
    const mic = await microphone(this.devices.mic);
    if (this.closed) return silence(mic);
    this.follow(mic);
    await this.sender.replaceTrack(mic.getAudioTracks()[0]);
  }

  hears(on: boolean): void {
    for (const track of this.mic.getAudioTracks()) track.enabled = on;
  }

  levels(): Levels {
    return { user: this.user?.level() ?? 0, mascot: this.mascot?.level() ?? 0 };
  }

  close(goodbye: string): void {
    if (this.closed) return;
    this.closed = true;
    window.clearTimeout(this.waits);
    silence(this.mic);
    this.audio.pause();
    this.audio.srcObject = null;
    void this.context?.close();
    if (this.channel.readyState !== "open") return this.pc.close();
    this.channel.send(goodbye);
    window.setTimeout(() => this.pc.close(), GOODBYE_MS);
  }
}

/** Opens the microphone and a line for it, through the devices the user chose. Throws "mic-…" when there is none to open. */
export async function connect(tells: Tells, devices: Devices = NO_DEVICES): Promise<Line> {
  return new WebRtcLine(await microphone(devices.mic), tells, devices);
}
