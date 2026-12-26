// What plays, in the bubble: a tile of the welcome, the answer to "what's playing", and what "pause" and
// "next" do. Rust knows which player is meant (media.rs); what stands on the page follows what it says.

import { Bridge, onEvent, type IslandMedia, type MediaTold } from "../core/bridge";
import { CINEMA, songOf, told } from "../core/player";
import type { Video } from "../core/video";
import type { PlayerDeed, Wish } from "../core/wish";
import { t } from "../i18n/island";
import { k } from "../i18n/talk";
import { mediaIcon, put, toggle } from "../ui/cards/shared";
import { h } from "../ui/dom";

/** A player nobody hears of (its card is off, macOS) is asked this often while it is in sight. */
const LOOK_MS = 5_000;

/** The one that is meant: the tile's. */
let now: IslandMedia | null = null;
let art: { of: string; src: string } | null = null;
/** Counts what a player was told: only what came of the last is shown. */
let sent = 0;
let later: number | undefined;
/** The player in the talk. It stays the one it was about; only the newest can be pressed. */
let player: { hear(m: IslandMedia | null): void; rest(): void } | null = null;
let tileChanged = () => {};

const inSight = () => !!document.querySelector("#root.up");

/** With the cover it had: not every answer brings it along. */
function dressed(m: IslandMedia): IslandMedia {
  if (m.artwork) art = { of: songOf(m), src: m.artwork };
  return art?.of === songOf(m) ? { ...m, artwork: art.src } : m;
}

function take(m: IslandMedia | null): void {
  now = m && dressed(m);
  player?.hear(now);
  tileChanged();
  window.clearTimeout(later);
  if (now && !now.watched && inSight()) later = window.setTimeout(() => void ask(), LOOK_MS);
}

/** What plays now, asked for by the user or for a card he has switched on. */
export async function ask(): Promise<void> {
  const before = sent;
  const m = await Bridge.islandMedia(true, true);
  if (before === sent) take(m);
}

/** Tells `track`'s player, and shows it done at once. */
async function press(track: IslandMedia, action: PlayerDeed): Promise<MediaTold | null> {
  const mine = ++sent;
  const done = told(track, action);
  if (track.source === now?.source) take(done);
  else player?.hear(done);
  const came = await Bridge.islandMediaControl(track.source, action, undefined, true);
  if (mine === sent) take(came?.now ?? null);
  return came;
}
const toggles = (track: IslandMedia) => press(track, track.playing ? "pause" : "play");

/** The one that is meant, as it was known last. */
export const playing = (): IslandMedia | null => now;

/** `redraw`: the tile has to come, to go or to change. */
export function listen(redraw: () => void): void {
  tileChanged = redraw;
  // Only the card's switch has them told; what is typed is answered without it.
  void onEvent("media-changed", () => { if (inSight()) void ask(); });
}

// ── The tile ─────────────────────────────────────────────────────────────────

/** Its picture plays and pauses, its words open the player. */
export function songTile(does: (wish: Wish, asked: string) => void): HTMLElement | null {
  const track = now;
  if (!track || track.denied || !track.title) return null;
  const play = toggle("tile-play", () => void toggles(track));
  play.set(track.playing, t(track.playing ? "w.media.pause" : "w.media.play"));
  play.el.dataset.key = "play";
  const picture = h("span", { class: track.artwork ? "tile-art covered" : "tile-art glyph" }, track.artwork ? h("img", { src: track.artwork, alt: "" }) : null, play.el);
  const words = h("button", { type: "button", class: "tile-words", "data-key": "song" }, h("strong", { text: track.title }), h("span", { text: track.artist || track.player }));
  words.addEventListener("click", () => does({ do: "song" }, k("k.do.song")));
  return h("div", { class: "tile of-song" }, picture, words);
}

// ── The player in the talk ───────────────────────────────────────────────────

const say = (text: string) => h("div", { class: "answer failed", text });
const refused = (m: IslandMedia) => say(t("as.mediaDenied", { app: m.player }));

/** `page`: where what plays in Nobi's own window comes from; it can be watched there when it can't be here. */
function playerView(first: IslandMedia, page = ""): HTMLElement {
  let track = first;
  let gone = false;
  const cover = h("img", { class: "cover", alt: "" });
  const title = h("strong");
  const by = h("div", { class: "note" });
  const failed = say(t("as.mediaFailed"));
  failed.hidden = true;
  const tell = async (what: Promise<MediaTold | null>) => { failed.hidden = (await what)?.ok ?? false; };
  const key = (name: "previous" | "next") => {
    const el = h("button", { type: "button", class: "media-button", title: t(`w.media.${name}`), "aria-label": t(`w.media.${name}`) }, mediaIcon(name));
    el.addEventListener("click", () => void tell(press(track, name)));
    return el;
  };
  const previous = key("previous");
  const play = toggle("media-button", () => void tell(toggles(track)));
  const next = key("next");
  const keys = h("div", { class: "song-keys" }, previous, play.el, next);
  const browser = h("button", { type: "button", class: "act", text: k("k.do.browser") });
  browser.addEventListener("click", async () => {
    // The window knows how far one has got, and goes. Where it is gone already, the link is what there is.
    const came = gone ? null : await Bridge.islandMediaControl(track.source, "out", undefined, true);
    if (came?.ok) take(came.now);
    failed.hidden = came?.ok === true || (page !== "" && (await Bridge.openSite(page)) === true);
  });
  const instead = h("div", { class: "acts" }, browser);
  const draw = () => {
    // Nobi's own window has the video that doesn't play here, or it is closed: no button of a player's does anything.
    instead.hidden = track.source !== CINEMA || (gone ? !page : track.canToggle);
    keys.hidden = gone || !instead.hidden;
    cover.hidden = !track.artwork;
    if (track.artwork && cover.getAttribute("src") !== track.artwork) cover.src = track.artwork;
    put(title, track.title || t("w.media.untitled"));
    put(by, [track.artist, track.album].filter(Boolean).join(" · ") || (track.player === track.title ? "" : track.player));
    play.set(track.playing, t(track.playing ? "w.media.pause" : "w.media.play"));
    play.el.disabled = !track.canToggle;
    previous.disabled = !track.canPrevious;
    next.disabled = !track.canNext;
  };
  draw();
  player = {
    hear(m) {
      const still = m?.players?.find((p) => p.source === track.source);
      if (m?.source === track.source) track = m;
      else if (still) track = { ...track, playing: still.playing };
      // It has been closed: what it played stands there still.
      gone = m?.source !== track.source && !still;
      draw();
    },
    rest: () => { keys.remove(); instead.remove(); },
  };
  return h("div", { class: "turn-body" }, h("div", { class: "song" }, cover, h("div", { class: "song-main" }, title, by, keys, track.source === CINEMA ? instead : null)), failed);
}

/** What was said before stays as it was. */
function anew(): void {
  player?.rest();
  player = null;
}

/** "What's playing": the player itself. */
export async function songView(): Promise<HTMLElement> {
  anew();
  await ask();
  if (now?.denied) return refused(now);
  return now ? playerView(now) : h("div", { class: "answer", text: k("k.song.none") });
}

/** The video of `page` plays in Nobi's own window, and here is what it can be told. */
export async function watchView(video: Video, page: string): Promise<HTMLElement> {
  anew();
  sent++;
  const opened = await Bridge.watchVideo(video);
  if (opened) await ask();
  return opened && now ? playerView(now, page) : say(t("as.mediaFailed"));
}

/** "Pause", "next": Rust picks the player, and "pause" never starts one. What came of it is seen on the player. */
export async function deed(name: PlayerDeed): Promise<HTMLElement> {
  anew();
  sent++;
  const came = await Bridge.islandMediaControl(null, name, undefined, true);
  take(came?.now ?? null);
  if (now?.denied) return refused(now);
  if (!now) return say(t("as.noPlayer"));
  if (!came?.ok) return say(name === "pause" ? k("k.song.none") : t("as.mediaFailed"));
  return playerView(now);
}
