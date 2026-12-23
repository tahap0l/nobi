// The music card: what plays, its cover, where the track is, and the player's own
// buttons. Off until the user turns it on: it asks other programs what they play.

import { Bridge } from "../../core/bridge";
import { Music } from "../../core/readings";
import { State } from "../../core/state";
import { t } from "../../i18n/island";
import { h, icon } from "../dom";
import { LINE_ICONS, mediaIcon, put, toggle, type Card, type MediaIcon } from "./shared";

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours ? `${hours}:${pad(minutes)}:${pad(s % 60)}` : `${minutes}:${pad(s % 60)}`;
}

/** `putAway`: the user doesn't want the card at all. */
export function buildMedia(openSettings: () => void, putAway: () => void): Card {
  const equalizer = h("span", { class: "media-equalizer", "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i"));
  const artwork = h("img", { class: "media-artwork", alt: "", hidden: true });
  // The same picture, blurred, behind the whole card.
  const backdrop = h("img", { class: "media-backdrop", alt: "", "aria-hidden": "true", hidden: true });
  artwork.addEventListener("error", () => { artwork.hidden = true; backdrop.hidden = true; });
  // A note while nothing plays; the bars only move to a track.
  const note = icon(LINE_ICONS.music, 24);
  note.classList.add("media-note");
  const title = h("strong", { class: "media-title" });
  const by = h("span", { class: "media-by" });
  const time = h("span", { class: "media-time" });
  const fill = h("span", { class: "media-progress-fill" });
  const bar = h("div", { class: "media-progress-bar", role: "slider", tabindex: 0, "aria-label": t("w.media.position"), "aria-valuemin": 0 }, fill);
  const progress = h("div", { class: "media-progress" }, bar, time);

  let refused = "";
  const send = async (action: "previous" | "toggle" | "next" | "seek", at?: number) => {
    const track = Music.track();
    const ok = await Music.send(action, at);
    refused = ok || !track ? "" : track.source;
    if (refused) window.setTimeout(() => { refused = ""; draw(); }, 4_000);
    draw();
  };
  const action = (glyph: MediaIcon, label: string, name: "previous" | "next") =>
    h("button", { type: "button", class: "media-button", title: label, "aria-label": label, onclick: () => void send(name) }, mediaIcon(glyph));
  const back = action("previous", t("w.media.previous"), "previous");
  const play = toggle("media-button media-toggle", () => void send("toggle"));
  const next = action("next", t("w.media.next"), "next");
  const line = h("div", { class: "media-line" }, h("div", { class: "media-buttons" }, back, play.el, next), progress);

  // Switched off, or nothing playing: what can be done about it, here.
  const turnOn = h("button", { type: "button", class: "dash-btn", text: t("w.media.turnOn"), title: t("w.media.turnOnTitle"), onclick: () => {
    State.settings.islandMedia = true;
    void Bridge.setIslandCard({ media: true });
    State.notify();
  } });
  const hide = h("button", { type: "button", class: "dash-btn dash-quiet", text: t("w.hideCard"), onclick: putAway });
  const setup = h("button", { type: "button", class: "dash-step", title: t("w.media.settings"), "aria-label": t("w.media.settings"), onclick: openSettings }, icon(LINE_ICONS.sliders, 14));
  const ways = h("div", { class: "media-ways" }, turnOn, hide, setup);

  const el = h("div", { class: "media" }, backdrop, h("div", { class: "media-cover", "aria-hidden": "true" }, artwork, equalizer, note),
    h("div", { class: "media-main" }, title, by, line), ways);

  const seek = (ms: number) => {
    const track = Music.track();
    if (!track?.canSeek || !track.durationMs || !Number.isFinite(ms)) return;
    // Whole milliseconds: Rust reads the position as an integer.
    void send("seek", Math.round(Math.max(0, Math.min(track.durationMs - 1_000, ms))));
  };
  bar.addEventListener("click", (event) => {
    const rect = bar.getBoundingClientRect();
    seek(((event.clientX - rect.left) / rect.width) * (Music.track()?.durationMs ?? 0));
  });
  bar.addEventListener("keydown", (event) => {
    const by = event.key === "ArrowRight" ? 10_000 : event.key === "ArrowLeft" ? -10_000 : 0;
    const track = Music.track();
    if (!by || !track) return;
    event.preventDefault();
    // The dock's own arrows stay out of it.
    event.stopPropagation();
    seek(Music.position(track) + by);
  });

  function draw() {
    const answer = Music.now();
    const track = Music.track();
    const on = State.settings.islandMedia;
    // A player Nobi may not see (macOS Automation refused) has no track: the card says where to allow it.
    const denied = answer?.denied ? answer.source : "";
    el.classList.toggle("is-playing", track?.playing ?? false);
    el.classList.toggle("has-track", !!track);
    const spotify = track?.source.toLowerCase().includes("spotify") ?? false;
    put(title, track ? track.title || t("w.media.untitled") : t(!on ? "w.media.off" : denied ? "w.media.denied" : "w.media.idle", { app: denied }));
    title.title = track?.title ?? "";
    put(by, refused && track?.source === refused ? t("w.media.commandFailed")
      : track ? [track.artist, spotify ? "Spotify" : ""].filter(Boolean).join(" · ")
      : t(!on ? "w.media.offHint" : denied ? "w.media.deniedHint" : "w.media.idleHint"));
    by.title = track ? track.artist : denied ? by.textContent ?? "" : "";
    line.hidden = !track;
    ways.hidden = !!track;
    turnOn.hidden = hide.hidden = on;
    setup.hidden = !on;
    const art = track?.artwork ?? "";
    if ((artwork.getAttribute("src") ?? "") !== art) {
      artwork.hidden = backdrop.hidden = !art;
      if (art) artwork.src = backdrop.src = art;
      else for (const img of [artwork, backdrop]) img.removeAttribute("src");
    }
    el.classList.toggle("has-art", !!art);
    if (!track) return;
    const { durationMs: whole } = track;
    progress.hidden = !whole || track.positionMs === null;
    if (whole) {
      const at = Music.position(track);
      fill.style.width = `${((at / whole) * 100).toFixed(2)}%`;
      const said = `${clock(at)} / ${clock(whole)}`;
      put(time, said);
      bar.setAttribute("aria-valuemax", String(Math.round(whole / 1000)));
      bar.setAttribute("aria-valuenow", String(Math.round(at / 1000)));
      bar.setAttribute("aria-valuetext", said);
      bar.classList.toggle("can-seek", track.canSeek);
      bar.setAttribute("aria-disabled", String(!track.canSeek));
    }
    play.set(track.playing, t(track.playing ? "w.media.pause" : "w.media.play"));
    back.disabled = !track.canPrevious;
    play.el.disabled = !track.canToggle;
    next.disabled = !track.canNext;
  }
  return { el, draw, want: () => Music.want(true) };
}
