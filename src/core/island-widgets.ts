import type { Lang } from "../i18n/core";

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

/** A city's name in `lang`; "" for an id that isn't one. */
export function cityName(id: string, lang: Lang): string {
  if (!Object.prototype.hasOwnProperty.call(WEATHER_CITIES, id)) return "";
  return (WEATHER_CITIES as Record<string, readonly [string, string]>)[id][lang === "tr" ? 0 : 1];
}
