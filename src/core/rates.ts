// What money is worth today (src-tauri/src/rates.rs), for "100 $ in ₺" typed to the mascot.

import { Bridge, IS_TAURI } from "./bridge";
import type { Trade } from "./money";

/** By its code: what one euro is worth in it, and the day that was so ("2026-12-22"). */
export type Rates = Record<string, [worth: number, day: string]>;

/** What so much of one is in the other, and the day that is of: the older of the two. Null: one of them has no rate. */
export function exchanged({ n, from, to }: Trade, rates: Rates): { n: number; day: string } | null {
  const [a, b] = [rates[from], rates[to]];
  if (!a || !b) return null;
  return { n: (n / a[0]) * b[0], day: a[1] < b[1] ? a[1] : b[1] };
}

/** For the browser preview, where nobody can be asked. */
const PREVIEW: Rates = { EUR: [1, "2026-12-22"], USD: [1.17, "2026-12-22"], TRY: [57.9, "2026-12-22"], GBP: [0.87, "2026-12-22"], JPY: [183, "2026-12-22"] };
/** They change once a day; asked for again after so long, a morning gets the morning's. */
const FRESH_MS = 6 * 3600_000;
/** Without a connection the last ones will do, for so long: the answer names their day. */
const OLD_MS = 7 * 24 * 3600_000;

let known: { rates: Rates; at: number } | null = null;
const upTo = (age: number): Rates | null => (known && Math.abs(Date.now() - known.at) < age ? known.rates : null);

export const TodaysRates = {
  /** Those that can be told without asking anybody. */
  now: (): Rates | null => upTo(FRESH_MS),
  /** The user has pressed Enter to know it. */
  async want(): Promise<Rates | null> {
    if (upTo(FRESH_MS)) return upTo(FRESH_MS);
    const rates = IS_TAURI ? await Bridge.rates() : PREVIEW;
    if (rates) known = { rates, at: Date.now() };
    return upTo(OLD_MS);
  },
};
