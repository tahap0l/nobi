// Which microphone and which speaker a talk goes through: what the web view lists of the computer's devices, and
// which of them the user meant. A choice is kept by the web view's id for it and by its name (settings-model.ts
// `AudioDevice`): the id may be another one tomorrow, the name is what the user read. One that isn't plugged in
// falls back to the system's own.
//
// The web view names devices only while a microphone is open on its page, so nothing here can list them before.

import type { AudioDevice } from "./settings-model";

/** The two a talk goes through. */
export interface Devices {
  mic: AudioDevice;
  speaker: AudioDevice;
}

export const SYSTEMS: AudioDevice = { id: "", name: "" };
export const NO_DEVICES: Devices = { mic: SYSTEMS, speaker: SYSTEMS };

export type DeviceKind = "audioinput" | "audiooutput";

/** A device as the web view lists it (`MediaDeviceInfo`). */
export interface Listed {
  deviceId: string;
  label: string;
  kind: string;
}

/** What `navigator.mediaDevices` is asked for here; the tests have a pretend one. */
export interface Media {
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
  enumerateDevices(): Promise<Listed[]>;
}

/** The web view's own entries for "whatever the system has chosen": no device to choose. */
const ALIASES = new Set(["", "default", "communications"]);

/** A name as people know it: Chromium adds the USB numbers, "Headset (Jabra Evolve) (0b0e:030c)". */
const plain = (label: string) => label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, "").trim();

/** The devices of a kind that can be chosen, each once. Empty while the web view keeps their names to itself. */
export function devicesOf(all: readonly Listed[], kind: DeviceKind): AudioDevice[] {
  const seen = new Set<string>();
  const out: AudioDevice[] = [];
  for (const { deviceId, label, kind: its } of all) {
    const name = plain(label);
    if (its !== kind || !name || ALIASES.has(deviceId) || seen.has(deviceId)) continue;
    seen.add(deviceId);
    out.push({ id: deviceId, name });
  }
  return out;
}

/** The one the user chose, among those that are there: by its id, else by its name. Null: it isn't there, or none was chosen. */
export function chosenOf(list: readonly AudioDevice[], chosen: AudioDevice): AudioDevice | null {
  if (!chosen.name) return null;
  return (chosen.id ? list.find((d) => d.id === chosen.id) : undefined) ?? list.find((d) => d.name === chosen.name) ?? null;
}

/** The web view doesn't know that id: unplugged, or the ids are new. */
const isGone = (err: unknown) => ["OverconstrainedError", "NotFoundError"].includes((err as { name?: string } | null)?.name ?? "");

const wants = (id: string, how: MediaTrackConstraints): MediaStreamConstraints => ({ audio: id ? { ...how, deviceId: { exact: id } } : how });

const close = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

/**
 * Opens the microphone the user chose: by its id; where the web view doesn't know that one any more, the system's
 * is opened, and then, now that the names can be read, the one of that name in its place. The system's own where
 * none was chosen or the chosen one is gone. Throws what `getUserMedia` throws when no microphone can be had.
 */
export async function openMic(chosen: AudioDevice, how: MediaTrackConstraints = {}, media: Media = navigator.mediaDevices): Promise<MediaStream> {
  if (chosen.id && chosen.name) {
    try {
      return await media.getUserMedia(wants(chosen.id, how));
    } catch (err) {
      if (!isGone(err)) throw err;
    }
  }
  const systems = await media.getUserMedia(wants("", how));
  if (!chosen.name) return systems;
  const all = await media.enumerateDevices().catch(() => [] as Listed[]);
  const found = chosenOf(devicesOf(all, "audioinput"), { id: "", name: chosen.name });
  if (!found || found.id === systems.getAudioTracks()[0]?.getSettings?.().deviceId) return systems;
  try {
    const theirs = await media.getUserMedia(wants(found.id, how));
    close(systems);
    return theirs;
  } catch {
    return systems;
  }
}

/** Whether this web view can record what a microphone hears. WebKitGTK's can't. */
export const recordsSound = (): boolean => typeof MediaRecorder === "function" && typeof navigator.mediaDevices?.getUserMedia === "function";

/** Something that plays, and may be able to play elsewhere than the system says (`HTMLMediaElement.setSinkId`). */
export interface Plays {
  setSinkId?: (id: string) => Promise<void>;
}

/** Whether this web view can send sound to a speaker of one's choice. WebKit's can't. */
export const choosesSpeaker = (): boolean => typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

/**
 * Has `audio` play through the speaker the user chose: by its id, else by its name. Through the system's where
 * none was chosen, that one isn't there or the web view can't choose. Never throws: better heard there than not.
 */
export async function toSpeaker(audio: Plays, chosen: AudioDevice, media: Pick<Media, "enumerateDevices"> = navigator.mediaDevices): Promise<void> {
  if (!chosen.name || !audio.setSinkId) return;
  if (chosen.id) {
    try {
      return await audio.setSinkId(chosen.id);
    } catch {
      // Another id now, or unplugged: the name tells.
    }
  }
  const all = await media.enumerateDevices().catch(() => [] as Listed[]);
  const found = chosenOf(devicesOf(all, "audiooutput"), { id: "", name: chosen.name });
  if (found) await audio.setSinkId(found.id).catch(() => {});
}

/**
 * How loud a wave is, 0 to 1, from its samples as an analyser gives them (bytes round 128). The same reckoning as
 * a talk's own (`Meter` in src/talk/live-line.ts): what is tried on the page Voice moves as the wave in the bubble will.
 */
export function loudOf(wave: Uint8Array): number {
  let sum = 0;
  for (const v of wave) sum += (v - 128) ** 2;
  const loud = Math.sqrt(sum / (wave.length || 1)) / 128;
  return loud < 0.004 ? 0 : Math.min(1, Math.sqrt(loud) * 1.7);
}
