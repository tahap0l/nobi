// Who takes much of the computer, and what it has left, for the browser preview: made up.

import { Bridge, type End, type Load, type Machine, type Program } from "./core/bridge";
import { State } from "./core/state";

const GB = 1024 ** 3;
const wait = (ms: number) => new Promise((done) => window.setTimeout(done, ms));

/**
 * `&slow=<program|agents|memory|disk|system|hot|saving>`: what slows it down; without it nothing does.
 * `&desk`: no battery, and a cable. `&net=<off|page|nameless>`: no network, a page to sign in at, or a
 * Wi-Fi whose name the system keeps to itself. `&end=<gone|asks|stays|no>`: what comes of asking a
 * program to end. `&low=<battery|disk>`: too little of it, as the row under the sessions says it.
 */
export function pretendMachine(params: URLSearchParams): void {
  const slow = params.get("slow");
  let programs: Program[] = [
    { id: 1, name: "Google Chrome", busiest: "", cpu: slow === "program" ? 58 : 6, memory: slow === "memory" ? 9.4 * GB : 3.1 * GB, show: true, quit: true },
    { id: 2, name: "Visual Studio Code", busiest: "rust-analyzer", cpu: 11, memory: 1.9 * GB, show: true, quit: false },
    { id: 3, name: "vite", busiest: "", cpu: 4, memory: 0.42 * GB, show: true, quit: true },
    { id: 4, name: "Spotify", busiest: "", cpu: 2, memory: 0.38 * GB, show: true, quit: true },
    { id: 5, name: "Slack", busiest: "", cpu: 1, memory: 0.61 * GB, show: false, quit: false },
    { id: 6, name: "Nobi", busiest: "", cpu: 1, memory: 0.17 * GB, show: false, quit: false },
  ];
  // A picture waits for nobody: there the half minute is over.
  let looks = params.has("still") ? 20 : 0;
  Bridge.programs = async (): Promise<Load> => {
    const agents = State.sessions.slice(0, 3).map(({ id }, i) => ({
      id, cpu: (slow === "agents" ? 41 : 9) / (i * 1.6 + 1), memory: (1.4 * GB) / (i + 1), busiest: ["vitest", "", "python"][i],
    }));
    return {
      seconds: Math.min(30, looks++ * 1.5), cores: 12, cpu: slow === "program" || slow === "system" ? 88 : 38, memory: 16 * GB, programs, agents,
      system: slow === "system" ? 54 : 5, short: slow === "memory", hot: slow === "hot", saving: slow === "saving",
    };
  };
  Bridge.programShow = async () => true;
  Bridge.programQuit = async (id): Promise<End> => {
    await wait(900);
    const end = (params.get("end") ?? "gone") as End;
    if (end === "gone") programs = programs.filter((p) => p.id !== id);
    return end;
  };
  const net = params.get("net");
  const low = params.get("low");
  const desk = params.has("desk");
  Bridge.machine = async (): Promise<Machine> => ({
    disks: [
      { name: "", free: slow === "disk" || low === "disk" ? 3.1e9 : 84e9, total: 512e9 },
      ...(desk ? [{ name: "Arşiv (D:)", free: 1.2e12, total: 2e12 }] : []),
    ],
    fullIn: slow === "disk" ? 4 : null,
    battery: desk ? null : low === "battery" ? { level: 12, plugged: false, minutes: 24 } : { level: 62, plugged: false, minutes: 185 },
    network: net === "off" ? null
      : { name: net === "nameless" ? null : desk ? "Ağ 2" : "Ev 5G", wifi: !desk, online: net !== "page", down: 2_140_000, up: 96_000, air: desk || net === "nameless" ? null : "Ev 5G" },
  });
}
