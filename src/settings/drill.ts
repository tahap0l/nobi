// The drill (ui/drill.ts) in the settings: a dialog, judged by the engine with the user's own settings. This window
// may score a request and never answer one (permissions/windows.toml).

import { d } from "../i18n/drill";
import { getPlatform } from "../i18n/core";
import { buildDrill } from "../ui/drill";
import { api } from "./api";
import { settings } from "./store";
import { buildInput } from "./tester";
import { modal } from "./ui";

/** Set while it is open. */
let drill: ReturnType<typeof buildDrill> | null = null;
let requestWaits = false;

/** A real request waits on the island, or none does any more. */
export function drillWaits(waits: boolean): void {
  requestWaits = waits;
  drill?.waits(waits);
}

export function openDrill(): void {
  if (drill) return;
  const project = `${getPlatform() === "macos" ? "/Users" : "/home"}/you/shop-web`;
  const its = (drill = buildDrill({
    theme: settings().mascotTheme,
    judge: async ({ command }) => {
      const said = (await api.rulesTest("Bash", buildInput("Bash", command), project, settings()))?.assessment;
      return said ? { level: said.level, says: said.findings[0]?.label ?? "" } : null;
    },
  }));
  its.waits(requestWaits);
  modal({ title: d("title"), body: [its.el], cls: "modal-drill", onClose: () => { its.end(); drill = null; } });
}
