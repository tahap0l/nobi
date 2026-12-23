// The computer's own controls for the browser preview: made up, and they do what they are told.

import { Bridge, type Controls } from "./core/bridge";
import { after, Computer } from "./core/controls";
import { State } from "./core/state";

/**
 * `&controls=<all|desk|none>`: a laptop, a desktop computer without a light of its own, or one that
 * has nothing but the lock. `&awake=<minutes|agents|always>`: it is kept awake. `&off`: no sound, no
 * microphone.
 */
export function pretendControls(params: URLSearchParams): void {
  const has = params.get("controls") ?? "all";
  const awake = params.get("awake");
  let now: Controls = {
    sound: { level: 40, silent: params.has("off") },
    outputs: ["Bluetooth", "USB Audio", "HDMI 1"].map((name, i) => ({ id: name, name, chosen: !i })),
    micOff: params.has("off"),
    brightness: 70,
    dark: true,
    lock: true,
    shot: true,
    cup: true,
    awake: awake ? { until: Number(awake) ? Date.now() + Number(awake) * 60_000 : null, agents: awake === "agents" } : null,
  };
  State.settings.awakeAgents = awake === "agents";
  if (has !== "all") now.brightness = null;
  if (has === "none") now = { ...now, sound: null, outputs: [], micOff: null, dark: null, shot: false };
  Bridge.controls = async () => now;
  Bridge.control = async (deed) => {
    now = after(now, deed);
    if (deed.do === "awake" && typeof deed.wish === "string" && deed.wish !== "always") {
      State.settings.awakeAgents = deed.wish === "agents";
      now.awake = deed.wish === "agents" ? { until: null, agents: true } : null;
    }
    return true;
  };
  void Computer.read();
}
