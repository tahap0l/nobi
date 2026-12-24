// What a mascot may wear, one thing at a time, and what it puts on by itself
// when it is left to the season. How a piece looks is in src/baykus/clothes.ts.
//
// The season is read off the calendar and the name of the time zone. That name
// says which half of the world the summer is in, and nothing else is asked for:
// no place, no request, nothing kept.

import { isBirthday, Me } from "./me";
import { hatOn, type Knitted } from "./pastime";

export const OUTFITS = ["beanie", "party", "crown", "cap", "beret", "flower", "bow", "shades"] as const;
export type Outfit = (typeof OUTFITS)[number];

/** What the user chose: a piece, nothing, or what the season asks for. */
export type OutfitPref = Outfit | "none" | "season";
export const OUTFIT_PREFS: readonly OutfitPref[] = ["none", "season", ...OUTFITS];

/** Which half of the year is summer somewhere; near the equator neither is. */
type Half = "north" | "south" | "between";

/** A day of any year. */
type Day = readonly [month: number, day: number];

/** What is worn when, from the first day to the last one, both of them in it. For the rest of the year: nothing, so that it stays special. */
const SEASONS: Record<Half, readonly (readonly [Outfit, from: Day, to: Day])[]> = {
  north: [
    ["beanie", [12, 1], [1, 6]],
    ["flower", [3, 21], [4, 20]],
    ["shades", [7, 1], [8, 31]],
    ["beret", [10, 15], [11, 15]],
  ],
  south: [
    ["shades", [1, 1], [2, 29]],
    ["beret", [4, 15], [5, 15]],
    ["beanie", [6, 1], [7, 31]],
    ["flower", [9, 21], [10, 20]],
  ],
  between: [],
};

/** The turn of the year is the same two days everywhere. */
const PARTY: readonly [from: Day, to: Day] = [[12, 31], [1, 1]];

/**
 * Where the zones of a region lie: most of them (`rest`), and those that don't, by
 * the name after the region's. South of the tropics June is winter; so it is in
 * the high Andes, on the coast of Peru and on the plateaus of Harare and
 * Antananarivo, which are a little inside them. Everybody else within some twenty
 * degrees of the equator has no season to dress for.
 */
const ZONES: Record<string, { rest: Half } & Partial<Record<Half, string>>> = {
  Africa: {
    rest: "between",
    north: "Algiers Cairo Casablanca Ceuta El_Aaiun Tripoli Tunis",
    south: "Gaborone Harare Johannesburg Maputo Maseru Mbabane Windhoek",
  },
  America: {
    rest: "north",
    // Argentina's have a name in two parts now, and had one in one part before; browsers go on using that.
    south:
      "Argentina Asuncion Buenos_Aires Campo_Grande Catamarca Cordoba Coyhaique Jujuy La_Paz Lima Mendoza Montevideo " +
      "Punta_Arenas Rosario Santiago Sao_Paulo",
    between:
      "Anguilla Antigua Araguaina Aruba Bahia Barbados Belem Belize Boa_Vista Bogota Caracas Cayenne Cayman Costa_Rica " +
      "Cuiaba Curacao Dominica Eirunepe El_Salvador Fortaleza Grenada Guadeloupe Guatemala Guayaquil Guyana Jamaica Kralendijk " +
      "Lower_Princes Maceio Managua Manaus Marigot Martinique Montserrat Noronha Panama Paramaribo Port-au-Prince " +
      "Port_of_Spain Porto_Acre Porto_Velho Puerto_Rico Recife Rio_Branco Santarem Santo_Domingo St_Barthelemy St_Kitts " +
      "St_Lucia St_Thomas St_Vincent Tegucigalpa Tortola Virgin",
  },
  Antarctica: { rest: "south" },
  Asia: {
    rest: "north",
    between:
      "Aden Bangkok Brunei Colombo Dili Ho_Chi_Minh Jakarta Jayapura Kuala_Lumpur Kuching Makassar Manila Phnom_Penh " +
      "Pontianak Rangoon Saigon Singapore Vientiane Yangon",
  },
  Atlantic: { rest: "north", south: "South_Georgia Stanley", between: "Cape_Verde St_Helena" },
  Australia: { rest: "south", between: "Darwin North" },
  Indian: { rest: "between", south: "Antananarivo Kerguelen" },
  Pacific: { rest: "between", south: "Auckland Chatham Easter Norfolk Pitcairn" },
};

function halfOf(zone: string): Half {
  const [region, name = ""] = zone.split("/");
  const lies = Object.prototype.hasOwnProperty.call(ZONES, region) ? ZONES[region] : undefined;
  // Europe, a zone without a place ("UTC") and one nobody here has heard of: most people live in the north.
  if (!lies) return "north";
  const found = (["north", "south", "between"] as const).find((half) => lies[half]?.split(" ").includes(name));
  return found ?? lies.rest;
}

/** Whether a day (as month × 100 + day) lies in a span; one that ends before it begins goes over the turn of the year. */
function within(day: number, [m0, d0]: Day, [m1, d1]: Day): boolean {
  const [from, to] = [m0 * 100 + d0, m1 * 100 + d1];
  return from <= to ? day >= from && day <= to : day >= from || day <= to;
}

/** What the season puts on today: null for most of the year. The day is the computer's own, `zone` the name of its time zone. */
export function seasonal(now: Date, zone: string): Outfit | null {
  const day = (now.getMonth() + 1) * 100 + now.getDate();
  if (within(day, ...PARTY)) return "party";
  return SEASONS[halfOf(zone)].find(([, from, to]) => within(day, from, to))?.[0] ?? null;
}

/** What is worn today by somebody who chose `pref`. */
export function outfitOf(pref: OutfitPref, now: Date, zone: string): Outfit | null {
  if (pref === "season") return seasonal(now, zone);
  return pref === "none" ? null : pref;
}

/** Milliseconds until `seasonal` may answer something else: the next midnight, on a day with an hour more or less too. */
export function untilTomorrow(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}

/** Left to the season, the mascot dresses for the user's birthday, too. */
const isParty = (pref: OutfitPref, now: Date): boolean => pref === "season" && isBirthday(Me.known().birthday, now);

/** What is worn here and now. */
export const wornNow = (pref: OutfitPref, now = new Date()): Outfit | null =>
  isParty(pref, now) ? "party" : outfitOf(pref, now, Intl.DateTimeFormat().resolvedOptions().timeZone);

/** The same for a mascot that knits: a hat it made today (and of which yarn) comes first, but on a birthday, or where it is to wear nothing. */
export function wornToday(pref: OutfitPref, knitted: Knitted | undefined, now = new Date()): [Outfit | null, yarn: number | null] {
  const yarn = pref === "none" || isParty(pref, now) ? null : hatOn(knitted, now);
  return yarn === null ? [wornNow(pref, now), null] : ["beanie", yarn];
}

/** So often (ms) the calendar is looked at, at most: a timer set for midnight comes late on a computer that slept. */
const LOOK_MS = 60 * 60_000;

/** Dresses one mascot: at once, and again when a day begins that asks for something else, or the user says when their birthday is. */
export class Wardrobe {
  private worn: string | undefined;
  private chosen: [OutfitPref, Knitted?] | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly put: (outfit: Outfit | null, yarn: number | null) => void;

  /** `put` is called only when it changes; `yarn`: a hat it knitted itself, of that. */
  constructor(put: (outfit: Outfit | null, yarn: number | null) => void) {
    this.put = put;
    Me.load();
    Me.subscribe(() => this.chosen && this.choose(...this.chosen));
  }

  choose(pref: OutfitPref, knitted?: Knitted): void {
    this.chosen = [pref, knitted];
    const now = new Date();
    const [next, yarn] = wornToday(pref, knitted, now);
    if (this.timer !== null) clearTimeout(this.timer);
    const passes = pref === "season" || yarn !== null;
    this.timer = passes ? setTimeout(() => this.choose(pref, knitted), Math.min(LOOK_MS, untilTomorrow(now) + 1000)) : null;
    if (`${next}${yarn}` === this.worn) return;
    this.worn = `${next}${yarn}`;
    this.put(next, yarn);
  }
}
