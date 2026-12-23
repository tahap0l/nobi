// The air at the place, and the pollen in it, out of the hours of today and tomorrow (widgets/weather.rs
// `Air`). Pure.

import { clockOf } from "./forecast";

/** Whose pollen is counted, in Europe and in its season (widgets/weather.rs PLANTS). */
export const PLANTS = ["alder", "birch", "grass", "mugwort", "olive", "ragweed"] as const;
export type Plant = (typeof PLANTS)[number];

export interface IslandAir {
  /** Seconds the place's clock is ahead of UTC. */
  offset: number;
  /** `europe`: 20 to a step; `us`: 50 to a step. `pollen`: grains in a cubic metre, in the order of PLANTS. */
  hours: { at: string; europe: number | null; us: number | null; pollen: (number | null)[] }[];
}

/** 0 good · 1 fair · 2 moderate · 3 poor · 4 very poor · 5 worse than that */
export type AirStep = 0 | 1 | 2 | 3 | 4 | 5;
/** 1 a little · 2 some · 3 a lot */
export type PollenStep = 1 | 2 | 3;

export interface AirNow {
  /** The index this part of the world counts by, and how bad that is. */
  index: number | null;
  step: AirStep;
  /** Whose pollen flies today, the worst first; null where nobody counts it. */
  pollen: { plant: Plant; step: PollenStep }[] | null;
}

/** From how many grains on, over the day, a pollen is some and a lot (MeteoSwiss; the olive's by Foreca). */
const MANY: Record<Plant, readonly [some: number, lots: number]> = {
  alder: [11, 70], birch: [11, 70], grass: [20, 50], mugwort: [6, 15], olive: [10, 100], ragweed: [6, 11],
};
/** Fewer than one grain is none. */
const NONE = 1;

const US_STEPS = [50, 100, 150, 200, 300] as const;

/** What the air is like at `now` (ms); null once the numbers are over. `us`: the American index is wanted. */
export function airAt(air: IslandAir, now: number, us: boolean): AirNow | null {
  const clock = clockOf(now + air.offset * 1000);
  const today = air.hours.filter((h) => h.at.startsWith(clock.slice(0, 10)));
  let hour: (typeof today)[number] | undefined;
  for (const h of today) if (h.at <= clock) hour = h;
  if (!hour) return null;
  const index = us ? hour.us : hour.europe;
  const step = index == null ? 0 : us ? US_STEPS.filter((from) => index > from).length : Math.min(5, Math.max(0, Math.ceil(index / 20) - 1));
  // The limits are for the mean of a day.
  const mean = (plant: number) => {
    const counted = today.map((h) => h.pollen[plant]).filter((n): n is number => n != null);
    return counted.length ? counted.reduce((sum, n) => sum + n, 0) / counted.length : null;
  };
  const flies = PLANTS.map((plant, i) => ({ plant, mean: mean(i) }));
  const known = flies.some((f) => f.mean != null);
  const pollen = flies.flatMap(({ plant, mean }) => {
    if (mean == null || mean < NONE) return [];
    const [some, lots] = MANY[plant];
    return [{ plant, step: (mean >= lots ? 3 : mean >= some ? 2 : 1) as PollenStep }];
  });
  return { index: index == null ? null : Math.round(index), step: step as AirStep, pollen: known ? pollen.sort((a, b) => b.step - a.step) : null };
}
