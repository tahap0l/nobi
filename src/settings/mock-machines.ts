// The user's other machines, for the settings window in a plain browser (mock.ts). `?machines=1`: five of them, each of
// which stands differently; else there are none, and nine to pick from (`?machines=few`: two, `nowhere`: none).

import type { Api, FarAgent, FarLooked, FarOffer, FarRow } from "./api";
import type { Far } from "../core/far";

type FarApi = Pick<Api, "farList" | "farOffered" | "farLook" | "farPreview" | "farApply" | "farUpdate" | "farSwitch" | "farForget" | "farTerminal">;

const FILES: Partial<Record<FarAgent["id"], string>> = { claude: ".claude/settings.json", codex: ".codex/hooks.json", opencode: ".config/opencode/plugins/nobi.js" };

export function mockMachines(q: URLSearchParams, emit: (event: string, what: unknown) => void): FarApi {
  const how = q.get("machines");
  const wait = (ms: number) => new Promise((done) => window.setTimeout(done, ms));
  const row = (far: Far, more: Partial<FarRow> = {}): FarRow => ({ ...far, on: true, stands: "off", old: false, agents: [], there: false, ...more });
  let rows: FarRow[] = how !== "1" ? [] : [
    row({ kind: "ssh", name: "prod" }, { stands: "on", agents: ["claude", "codex"], there: true }),
    row({ kind: "ssh", name: "build-arm" }, { stands: "away", agents: ["claude"], there: true }),
    row({ kind: "ssh", name: "gpu" }, { stands: "changed", agents: ["claude"], there: true }),
    row({ kind: "docker", name: "shop-web-1" }, { stands: "on", old: true, agents: ["claude", "opencode"], there: true }),
    row({ kind: "ssh", name: "nas" }, { on: false }),
  ];
  const offers: FarOffer[] = how === "nowhere" ? [] : [
    ...["prod", "build-arm", "gpu", "nas", "staging", "db-eu", "jump"].map((name): FarOffer => ({ kind: "ssh", name, folder: null })),
    { kind: "docker", name: "shop-web-1", folder: null },
    { kind: "docker", name: "blog_devcontainer-app-1", folder: "~/src/blog" },
  ];
  const of = ({ kind, name }: Far) => rows.find((one) => one.kind === kind && one.name === name);
  const homeOf = (far: Far) => (far.kind === "docker" ? "/root" : "/home/deniz");
  const looked = (far: Far): FarLooked => {
    const one = of(far);
    const why = far.name === "build-arm" ? "away" : far.name === "gpu" ? "changed" : far.name === "staging" ? "unknown" : null;
    const agents = (["claude", "codex", "opencode"] as const).map((id): FarAgent => {
      const installed = !!one?.agents.includes(id);
      return { id, found: installed || id !== "opencode", installed, stale: false, settingsPath: `${homeOf(far)}/${FILES[id]}`, events: installed ? ["SessionStart", "Stop"] : [], readError: null };
    });
    return { why, own: far.name === "nas", old: !!one?.old, can: far.name !== "jump" && far.name !== "nas", agents: why ? [] : far.name === "db-eu" ? [] : agents };
  };
  let wanted: { far: Far; agent: string | null; install: boolean } | null = null;
  const tell = () => emit("far-changed", null);
  return {
    farList: async () => JSON.parse(JSON.stringify(rows)),
    farOffered: async () => (await wait(200), (how === "few" ? offers.slice(4, 6) : offers).filter((one) => !of(one))),
    farLook: async (far) => {
      if (!of(far)) rows = [...rows, row({ kind: far.kind, name: far.name })];
      await wait(900);
      return looked(far);
    },
    farPreview: async (far, agent, install) => {
      await wait(150);
      wanted = { far, agent, install };
      const relay = `${homeOf(far)}/.local/share/nobi/far/bin/nobi-hook`;
      const ids = agent ? [agent] : (of(far)?.agents ?? []);
      const sign = install ? "+" : "-";
      const lines = ["SessionStart", "PreToolUse", "Stop"].map((event) => `${sign}     "${event}": [{ "hooks": [{ "type": "command", "command": "${relay} claude ${event}" }] }]`);
      const files = ids.map((id) => `${homeOf(far)}/${FILES[id as FarAgent["id"]] ?? `.${id}/hooks.json`}`);
      const one = `  {\n${sign}   "hooks": {\n${lines.join(",\n")}\n${sign}   }\n  }\n`;
      const all = [...files.map((file) => `@@ ${file} @@\n${one}`), `@@ ${relay} @@\n- nobi-hook\n`].join("");
      return {
        diff: agent ? one : all, backup: `${files[0]}.nobi-20260726-101500`, settingsPath: agent ? files[0] : [...files, relay].join(", "), fingerprint: "mock-far", kept: true,
        hooks: agent && install ? 3 : 0, plugin: false, ownFile: false, relay: install && !of(far)?.there ? { path: relay, bytes: 1_181_000 } : null,
      };
    },
    farApply: async (far) => {
      await wait(400);
      const one = of(far);
      if (!one || !wanted) throw new Error("stale_preview");
      const { agent, install } = wanted;
      if (!agent) rows = rows.filter((other) => other !== one);
      else {
        one.agents = [...one.agents.filter((id) => id !== agent), ...(install ? [agent as FarAgent["id"]] : [])];
        [one.there, one.stands] = [true, one.agents.length ? "calling" : "off"];
        window.setTimeout(() => {
          if (one.stands === "calling") one.stands = "on";
          tell();
        }, 1200);
      }
      return null;
    },
    farUpdate: async (far) => {
      await wait(900);
      const one = of(far);
      if (one) one.old = false;
    },
    farSwitch: async (far, on) => {
      const one = of(far);
      if (one) [one.on, one.stands] = [on, on && one.agents.length ? "calling" : "off"];
      window.setTimeout(() => {
        if (one?.stands === "calling") one.stands = "on";
        tell();
      }, 1200);
    },
    farForget: async (far) => void (rows = rows.filter((one) => one !== of(far))),
    farTerminal: async () => true,
  };
}
