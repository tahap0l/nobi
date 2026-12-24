// What the computer has too little of just now (src-tauri/src/machine.rs looks after it): the battery
// while an agent works, room on the disk. News of it is told once, on the pill; in the row under the
// sessions it stands for as long as it is so.

import { fmtPercent } from "../i18n/core";
import { t } from "../i18n/island";
import { Bridge, onEvent, type Low } from "./bridge";
import { State } from "./state";

let low: Low = { battery: null, disk: null, news: null };
let tell = () => {};

export const Lows = {
  /** The battery first: it can't wait. `short`: as in the row. `size` writes the bytes. "" when there is enough of both. */
  says(size: (bytes: number) => string, short: boolean): string {
    if (low.battery != null) return t(short ? "w.sys.low.battery" : "fl.battery", { n: fmtPercent(low.battery) });
    if (low.disk != null) return t(short ? "w.sys.low.disk" : "fl.disk", { size: size(low.disk) });
    return "";
  },
  heard(next: Low | null): void {
    if (!next) return;
    low = next;
    State.notify();
    // Whoever has put the system card away doesn't want to know.
    if (next.news && !State.settings.islandHidden.includes("system")) tell();
  },
  /** Hears of it from now on. `told`: something of it is news. */
  async load(told: () => void): Promise<void> {
    tell = told;
    await onEvent<Low>("machine-low", Lows.heard);
    Lows.heard(await Bridge.machineLow());
  },
};
