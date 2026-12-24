// Players for a plain browser (the preview, the website's demo): made up, and they do what they are told.
// `&media=`: `art` a song, `1` one without a cover · `film` one with its speed · `two` a lecture in the browser and a song that
// waits · `watch` a video in Nobi's own window, with the card off · `refused` one that doesn't play there · `none` nothing ·
// `denied` one macOS won't let Nobi see.

import type { Bridge, IslandMedia } from "./core/bridge";
import { CINEMA, placeNow, told } from "./core/player";
import { getLang } from "./i18n/core";

const tile = (color: string, letter: string) => "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'><rect width='48' height='48' rx='13' fill='${color}'/><text x='24' y='33' font-family='sans-serif' font-size='25' font-weight='700' text-anchor='middle' fill='#fff'>${letter}</text></svg>`);

/** A made-up cover. */
const ART = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x2="1" y2="1">'
  + '<stop offset="0" stop-color="#ff7a59"/><stop offset="1" stop-color="#6a3cff"/></linearGradient></defs>'
  + '<rect width="64" height="64" fill="url(#g)"/><circle cx="44" cy="20" r="9" fill="#ffe7a8"/>'
  + '<path d="M0 50 20 34l14 10 12-8 18 14v14H0z" fill="#1d1033" opacity=".8"/></svg>');

const plain: IslandMedia = {
  title: "", artist: "", source: "", player: "", playing: false, artwork: null, canPrevious: false, canToggle: true, canNext: false,
  positionMs: null, durationMs: null, canSeek: false, watched: true,
};

/** Turkish names on a Turkish page. */
const say = (tr: string, en: string) => (getLang() === "tr" ? tr : en);
const first = () => say("Gece Nöbeti", "Night Watch");
const second = () => say("Kâğıttan Kayıklar", "Paper Boats");

function song(art: string | null, title = first(), artist = "Nobi"): IslandMedia {
  return {
    ...plain, source: "spotify", player: "Spotify", icon: tile("#1f9d55", "S"), title, artist, album: "Lanterns", playing: true, artwork: art,
    canPrevious: true, canNext: true, canSeek: true, positionMs: 83_000, durationMs: 214_000, shuffle: false, repeat: "all",
  };
}
const lecture: IslandMedia = {
  ...plain, source: "chrome", player: "Chrome", icon: tile("#2f7de1", "C"), title: "Linear Algebra, Lecture 4", artist: "Open University",
  playing: true, canSeek: true, positionMs: 1_287_000, durationMs: 3_062_000,
};

const video = (): IslandMedia => ({
  ...plain, source: CINEMA, player: "YouTube", title: say("Baykuş nasıl uçar?", "How owls fly without a sound"), artist: say("Gece Kuşları", "Night Birds"),
  playing: true, video: true, canSeek: true, positionMs: 64_000, durationMs: 431_000, rate: 1, canRate: true,
});

/** As cinema.rs has it: the site's name, and that it doesn't play here where somebody's name would stand. */
const refused = (): IslandMedia => ({
  ...video(), title: "YouTube", artist: say("Bu burada oynatılamıyor.", "This one doesn't play here."),
  playing: false, canToggle: false, canSeek: false, positionMs: null, durationMs: null, canRate: false,
});

function playersFor(kind: string): IslandMedia[] {
  switch (kind) {
    case "watch": return [video()];
    case "refused": return [refused()];
    case "none": return [];
    case "denied": return [{ ...plain, source: "Spotify", player: "Spotify", canToggle: false, denied: true }];
    case "film": return [{ ...lecture, source: "vlc", player: "VLC media player", icon: tile("#d9772b", "V"), artist: "", video: true, canPrevious: true, canNext: true, rate: 1.5, canRate: true }];
    case "two": return [lecture, { ...song(ART), playing: false }];
    default: return [song(kind === "art" ? ART : null)];
  }
}

/** Puts them where the page asks for what plays. */
export function fakePlayers(bridge: typeof Bridge, kind: string): void {
  let all = playersFor(kind);
  let shown = all[0]?.source;
  let since = Date.now();
  let stops: IslandMedia["stops"];
  let loud = 62;
  const settle = () => {
    const now = Date.now();
    all = all.map((m) => (m.positionMs == null ? m : { ...m, positionMs: placeNow(m, since, now) }));
    since = now;
  };
  const now = (): IslandMedia | null => {
    settle();
    const m = all.find((p) => p.source === shown) ?? all[0];
    if (!m) return null;
    return { ...m, stops, players: all.length > 1 ? all.map(({ source, player, icon, playing }) => ({ source, player, icon, playing })) : undefined };
  };
  bridge.islandMedia = async () => now();
  bridge.islandMediaControl = async (source, action, value) => {
    settle();
    const which = source ?? (action === "pause" ? all.find((p) => p.playing)?.source : undefined) ?? shown;
    if (action === "pick") shown = which;
    if (action === "louder") {
      loud = Math.max(0, Math.min(100, loud + (value ?? 0)));
      return { ok: which !== CINEMA, now: now(), ...(which !== CINEMA && { level: loud }) };
    }
    if (action === "out") {
      all = all.filter((m) => m.source !== CINEMA);
      return { ok: which === CINEMA, now: now() };
    }
    if (action === "pause" && !source && !all.some((p) => p.playing)) return { ok: false, now: now() };
    all = all.map((m) => (m.source === which ? told(m, action, value) : m));
    if (action === "next" || action === "previous") all = all.map((m) => (m.source === which && m.canNext ? { ...m, title: m.title === first() ? second() : first(), positionMs: 0 } : m));
    return { ok: true, now: now() };
  };
  bridge.watchVideo = async () => {
    settle();
    all = [...all.filter((m) => m.source !== CINEMA).map((m) => ({ ...m, playing: false })), kind === "refused" ? refused() : video()];
    shown = CINEMA;
    return true;
  };
  bridge.islandMediaStop = async (minutes) => {
    stops = minutes == null ? undefined : { minutes, at: minutes ? Date.now() + minutes * 60_000 : undefined };
    return now();
  };
}
