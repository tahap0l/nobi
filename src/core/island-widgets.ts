import { ofPair } from "../i18n/core";

/**
 * Cities the weather card offers, by id, with their names in Turkish and
 * English ([tr, en], the front end's order); Rust has their coordinates
 * (widgets.rs) and keeps the ids in the settings.
 */
export const WEATHER_CITIES = {
  istanbul: ["İstanbul", "Istanbul"],
  ankara: ["Ankara", "Ankara"],
  izmir: ["İzmir", "Izmir"],
  bursa: ["Bursa", "Bursa"],
  antalya: ["Antalya", "Antalya"],
  adana: ["Adana", "Adana"],
  konya: ["Konya", "Konya"],
  gaziantep: ["Gaziantep", "Gaziantep"],
  kayseri: ["Kayseri", "Kayseri"],
  eskisehir: ["Eskişehir", "Eskişehir"],
  samsun: ["Samsun", "Samsun"],
  trabzon: ["Trabzon", "Trabzon"],
  diyarbakir: ["Diyarbakır", "Diyarbakır"],
  kocaeli: ["Kocaeli", "Kocaeli"],
  mersin: ["Mersin", "Mersin"],
  london: ["Londra", "London"],
  berlin: ["Berlin", "Berlin"],
  amsterdam: ["Amsterdam", "Amsterdam"],
  paris: ["Paris", "Paris"],
  "new-york": ["New York", "New York"],
  "san-francisco": ["San Francisco", "San Francisco"],
  tokyo: ["Tokyo", "Tokyo"],
} as const satisfies Record<string, readonly [tr: string, en: string]>;

/** Instead of a city's id: the place the user looked for (widgets.rs OWN_PLACE). */
export const OWN_PLACE = "place";

/** A place on the map that isn't in the list (widgets.rs `Place`). */
export interface WeatherPlace {
  name: string;
  latitude: number;
  longitude: number;
}

/** A city's name in the island's language, or that of the user's own `place`; "" for an id that isn't one. */
export function cityName(id: string, place?: WeatherPlace | null): string {
  if (id === OWN_PLACE) return place?.name ?? "";
  if (!Object.prototype.hasOwnProperty.call(WEATHER_CITIES, id)) return "";
  return ofPair((WEATHER_CITIES as Record<string, readonly [string, string]>)[id]);
}
