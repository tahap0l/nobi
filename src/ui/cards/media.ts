// The music card: the player that is meant with all it can be told, and the others to choose from. Off
// until the user turns it on: it asks other programs what they play.
//
// A button is there only where the player obeys it. A film or a lecture gets ten seconds back and forth
// and its speed where a song has shuffle, repeat and the bookmark.

import { Agenda, dayKey } from "../../core/agenda";
import { Bridge, type IslandMedia, type MediaAction, type MediaFace } from "../../core/bridge";
import { nextRate, nextRepeat, songNote, songOf, spoken, stopsIn } from "../../core/player";
import { Music } from "../../core/readings";
import { State } from "../../core/state";
import { videoIn } from "../../core/video";
import { spanName } from "../../core/when-said";
import { colon, dateFormat, fmtPercent, getLang, numberFormat } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h, icon, refocus } from "../dom";
import { LINE_ICONS, mediaIcon, onTurn, put, toggle, type Card, type MediaIcon } from "./shared";

const PATHS = {
  shuffle: "M3 7h3.5c5 0 6 10 11 10H21M18 14l3 3-3 3M3 17h3.5c1.8 0 3-1.3 4-3M13.5 10c1-1.7 2.2-3 4-3H21M18 4l3 3-3 3",
  repeat: "M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3",
  back: "M4 12a8 8 0 1 0 2.6-5.9M4 3v4.5h4.5",
  ahead: "M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  keep: "M7 4h10v16l-5-4-5 4z",
} as const;
const TEN = 10_000;
/** What the moon offers, in minutes; 0: when this song is over. */
const LULLS = [0, 15, 30, 60];
/** So long a complaint stands in the place of the artist… */
const SAID_MS = 4_000;
/** …and how loud the player is, on its cover. */
const LOUD_MS = 1_200;

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours ? `${hours}:${pad(minutes)}:${pad(s % 60)}` : `${minutes}:${pad(s % 60)}`;
}

/** What a button does is its name, for the eye and for the ear. */
function call(el: HTMLElement, name: string): void {
  if (el.title === name) return;
  el.title = name;
  el.setAttribute("aria-label", name);
}

/** The end of the bar says how much is left, once it has been pressed. */
let leftAtEnd = false;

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

  // ── What went wrong, for a moment ──
  let trouble = "";
  let troubleTimer: number | undefined;
  const complain = (words: string) => {
    trouble = words;
    window.clearTimeout(troubleTimer);
    troubleTimer = window.setTimeout(() => { trouble = ""; draw(); }, SAID_MS);
    draw();
  };
  const send = async (action: MediaAction, value?: number, source?: string) => {
    if (!(await Music.send(action, value, source))) complain(t("as.mediaFailed"));
  };

  // ── The buttons ──
  const button = (picture: Node, press: () => void, cls = "") => h("button", { type: "button", class: `media-button${cls}`, onclick: press }, picture);
  const plain = (glyph: MediaIcon, name: "previous" | "next") => {
    const el = button(mediaIcon(glyph), () => void send(name));
    call(el, t(`w.media.${name}`));
    return el;
  };
  const small = (path: string, press: () => void) => button(icon(path, 15), press, " media-small");
  const ten = (path: string, by: number) => {
    const el = button(icon(path, 22), () => jump(by), " media-small media-ten");
    el.append(h("span", { "aria-hidden": "true", text: "10" }));
    return el;
  };
  const shuffle = small(PATHS.shuffle, () => void send(Music.track()?.shuffle ? "shuffle-off" : "shuffle-on"));
  const previous = plain("previous", "previous");
  const back = ten(PATHS.back, -TEN);
  const play = toggle("media-button media-toggle", () => void send(Music.track()?.playing ? "pause" : "play"));
  const ahead = ten(PATHS.ahead, TEN);
  const next = plain("next", "next");
  const repeat = small(PATHS.repeat, () => void turnRepeat());
  const rate = h("button", { type: "button", class: "media-button media-small media-rate", onclick: () => void send("rate", nextRate(Music.track()?.rate)) });
  const buttons = h("div", { class: "media-buttons" }, shuffle, previous, back, play.el, ahead, next, repeat, rate);

  /** Not every player can repeat a single song: that step is left out then. */
  async function turnRepeat() {
    const which = nextRepeat(Music.track()?.repeat);
    if (await Music.send(`repeat-${which}`)) return;
    if (which !== "one" || !(await Music.send("repeat-off"))) complain(t("as.mediaFailed"));
  }

  // ── Stop later, keep this song ──
  /** The moon was pressed: its choices stand where the buttons were. */
  let choosing = false;
  const moonText = h("span");
  const moon = small(PATHS.moon, () => choose(!choosing));
  moon.append(moonText);
  /** The focus goes along with what takes its place. */
  function choose(open: boolean) {
    const had = lulls.contains(document.activeElement) || document.activeElement === moon;
    choosing = open;
    draw();
    if (had) (open ? lulls.querySelector<HTMLElement>('[aria-pressed="true"]') ?? (lulls.firstElementChild as HTMLElement) : moon).focus();
  }
  const lulls = h("div", { class: "media-lulls", role: "group" }, ...LULLS.map((minutes) =>
    h("button", { type: "button", class: "dash-btn", "data-minutes": minutes, onclick: () => {
      choose(false);
      // A second press takes it back.
      void Bridge.islandMediaStop(Music.track()?.stops?.minutes === minutes ? null : minutes).then((now) => now && Music.take(now));
    } })));
  lulls.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    choose(false);
  });
  const kept = (m: IslandMedia) => Agenda.on(dayKey(new Date())).find((note) => note.text === songNote(m));
  const keep = small(PATHS.keep, () => {
    const track = Music.track();
    if (!track) return;
    const old = kept(track);
    const done = old ? Agenda.remove(old.id)
      // Done already: a song is nothing that is still to be done.
      : Agenda.put({ id: Agenda.newId(), text: songNote(track), date: dayKey(new Date()), time: null, done: true });
    done.then(draw, (err: unknown) => complain(t(String(err).includes("agenda_full") ? "w.agenda.full" : "w.agenda.saveFailed")));
  });
  keep.classList.add("media-keep");
  const row = h("div", { class: "media-row" }, buttons, lulls, h("span", { class: "grow" }), moon, keep);

  // ── Where the song is ──
  const from = h("span", { class: "media-time" });
  const fill = h("span", { class: "media-progress-fill" });
  const bar = h("div", { class: "media-progress-bar", role: "slider", tabindex: 0, "aria-label": t("w.media.position"), "aria-valuemin": 0 }, fill);
  const end = h("button", { type: "button", class: "media-time", onclick: () => {
    leftAtEnd = !leftAtEnd;
    draw();
  } });
  const progress = h("div", { class: "media-progress" }, from, bar, end);

  const seek = (ms: number) => {
    const track = Music.track();
    if (!track?.canSeek || !track.durationMs || !Number.isFinite(ms)) return;
    void send("seek", Math.round(Math.max(0, Math.min(track.durationMs - 1_000, ms))));
  };
  function jump(by: number) {
    const track = Music.track();
    if (track) seek(Music.position(track) + by);
  }
  /** The bar is held: how far along, and of which song. It moves with the hand, and the player hears of it once it is let go. */
  let held: { share: number; song: string } | null = null;
  const share = (event: PointerEvent) => {
    const rect = bar.getBoundingClientRect();
    return Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  };
  bar.addEventListener("pointerdown", (event) => {
    const track = Music.track();
    if (event.button || !track?.canSeek) return;
    bar.setPointerCapture(event.pointerId);
    held = { share: share(event), song: songOf(track) };
    draw();
  });
  bar.addEventListener("pointermove", (event) => {
    if (!held) return;
    held.share = share(event);
    draw();
  });
  const letGo = (event: PointerEvent) => {
    const track = Music.track();
    const was = held;
    held = null;
    if (was && track && event.type === "pointerup" && songOf(track) === was.song) seek(was.share * (track.durationMs ?? 0));
    draw();
  };
  bar.addEventListener("pointerup", letGo);
  bar.addEventListener("pointercancel", letGo);
  bar.addEventListener("keydown", (event) => {
    const by = event.key === "ArrowRight" ? TEN : event.key === "ArrowLeft" ? -TEN : 0;
    if (!by && event.key !== " ") return;
    event.preventDefault();
    // The dock's own arrows stay out of it.
    event.stopPropagation();
    if (by) jump(by);
    else play.el.click();
  });

  // ── Who plays ──
  const faces = h("div", { class: "media-faces", role: "group", "aria-label": t("w.media.players") });
  let facesKey = "";
  function drawFaces(track: IslandMedia) {
    const all = track.players ?? [{ source: track.source, player: track.player, icon: track.icon, playing: track.playing }];
    const key = JSON.stringify([getLang(), track.source, all.map((f) => [f.source, f.player, f.playing, !!f.icon])]);
    if (key === facesKey) return;
    facesKey = key;
    refocus(faces, all.map((f) => face(f, f.source === track.source, all.length > 1)));
  }
  function face(f: MediaFace, shown: boolean, several: boolean): HTMLElement {
    const picture = f.icon ? h("img", { src: f.icon, alt: "" }) : h("span", { "aria-hidden": "true", text: [...f.player][0]?.toLocaleUpperCase(getLang()) ?? "" });
    const el = h("button", {
      type: "button", class: `media-face${shown && several ? " is-on" : ""}${shown || f.playing ? "" : " is-calm"}`, "data-key": f.source,
      "aria-pressed": several ? String(shown) : undefined, onclick: () => void (shown ? send("show") : send("pick", undefined, f.source)),
    }, picture);
    call(el, shown ? t("w.media.goTo", { app: f.player }) : f.player);
    return el;
  }

  // Switched off, or nothing playing: what can be done about it, here.
  const turnOn = h("button", { type: "button", class: "dash-btn", text: t("w.media.turnOn"), onclick: () => {
    State.settings.islandMedia = true;
    // Rust answers nobody before it knows of the switch.
    void Bridge.setIslandCard({ media: true }).then(() => {
      Music.again();
      State.notify();
    });
    State.notify();
  } });
  const hide = h("button", { type: "button", class: "dash-btn dash-quiet", text: t("w.hideCard"), onclick: putAway });
  const setup = h("button", { type: "button", class: "dash-step", title: t("w.media.settings"), "aria-label": t("w.media.settings"), onclick: openSettings }, icon(LINE_ICONS.sliders, 14));
  const ways = h("div", { class: "media-ways" }, turnOn, hide, setup);

  // Nothing plays: a link of a video does, in Nobi's own window. A pasted one begins at once.
  const link = h("input", {
    type: "text", class: "media-link", maxlength: 2000, "data-typing": "", autocomplete: "off", spellcheck: "false", enterkeyhint: "go",
    placeholder: t("w.media.paste"), "aria-label": t("w.media.paste"),
  });
  const watch = async (text: string) => {
    if (!text.trim()) return;
    const video = videoIn(text);
    if (!video) return complain(t("w.media.noVideo"));
    link.value = "";
    link.blur();
    if (!(await Bridge.watchVideo(video))) complain(t("as.mediaFailed"));
  };
  link.addEventListener("paste", (event) => {
    const text = event.clipboardData?.getData("text/plain") ?? "";
    if (!videoIn(text)) return;
    event.preventDefault();
    void watch(text);
  });
  link.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    // The letters are the field's, not the dock's.
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      void watch(link.value);
    } else if (event.key === "Escape") {
      event.preventDefault();
      link.value = "";
      link.blur();
    }
  });

  // ── How loud it is: the wheel over its cover ──
  const loud = h("span", { class: "media-loud", hidden: true });
  const cover = h("div", { class: "media-cover", "aria-hidden": "true" }, artwork, loud, equalizer, note);
  let turned = 0;
  let turns = false;
  let loudTimer: number | undefined;
  onTurn(cover, async (percent) => {
    turned += percent;
    // One question at a time: what is turned meanwhile goes along with the next.
    if (turns) return;
    turns = true;
    while (turned) {
      const more = turned;
      turned = 0;
      const level = await Music.louder(more);
      if (level === null) continue;
      put(loud, fmtPercent(level));
      loud.hidden = false;
      window.clearTimeout(loudTimer);
      loudTimer = window.setTimeout(() => { loud.hidden = true; }, LOUD_MS);
    }
    turns = false;
  });

  const el = h("div", { class: "media" }, backdrop, cover,
    h("div", { class: "media-main" }, h("div", { class: "media-top" }, h("div", { class: "media-words" }, title, by, link), faces), row, progress), ways);

  function drawButtons(track: IslandMedia) {
    const talk = spoken(track);
    play.set(track.playing, t(track.playing ? "w.media.pause" : "w.media.play"));
    play.el.disabled = !track.canToggle;
    previous.disabled = !track.canPrevious;
    next.disabled = !track.canNext;
    shuffle.hidden = talk || track.shuffle === undefined;
    shuffle.setAttribute("aria-pressed", String(!!track.shuffle));
    call(shuffle, t("w.media.shuffle"));
    repeat.hidden = talk || track.repeat === undefined;
    repeat.setAttribute("aria-pressed", String((track.repeat ?? "off") !== "off"));
    repeat.classList.toggle("is-one", track.repeat === "one");
    call(repeat, t(`w.media.repeat.${track.repeat ?? "off"}`));
    back.hidden = ahead.hidden = !talk;
    call(back, t("w.media.back"));
    call(ahead, t("w.media.ahead"));
    rate.hidden = !talk || !track.canRate;
    put(rate, `${numberFormat({ maximumFractionDigits: 2 }, getLang()).format(track.rate ?? 1)}×`);
    call(rate, t("w.media.rate") + colon() + rate.textContent);

    const { stops } = track;
    const left = stopsIn(track, Date.now());
    buttons.hidden = choosing;
    lulls.hidden = !choosing;
    lulls.setAttribute("aria-label", t("w.media.lull"));
    for (const chip of lulls.querySelectorAll("button")) {
      const minutes = Number(chip.dataset.minutes);
      put(chip, minutes ? spanName(minutes * 60_000) : t("w.media.lullSong"));
      chip.setAttribute("aria-pressed", String(stops?.minutes === minutes));
    }
    moon.setAttribute("aria-pressed", String(!!stops));
    moon.setAttribute("aria-expanded", String(choosing));
    // The last minute by the second. While there is something to choose, the choice itself says it.
    const says = left != null && !choosing;
    put(moonText, !says ? "" : left < 60_000 ? clock(left + 999) : spanName(Math.ceil(left / 60_000) * 60_000));
    moon.classList.toggle("says", says);
    const at = stops?.at ? dateFormat({ hour: "2-digit", minute: "2-digit" }, getLang()).format(stops.at) : stops ? t("w.media.lullSong") : "";
    call(moon, [t("w.media.lull"), at].filter(Boolean).join(colon()));
    const inNotes = !!kept(track);
    // A film or a stream is no song, also where nobody says how long it is.
    keep.hidden = talk || !!track.video || choosing;
    keep.setAttribute("aria-pressed", String(inNotes));
    call(keep, t(inNotes ? "w.media.kept" : "w.media.keep"));
  }

  function drawTime(track: IslandMedia) {
    const { durationMs: whole } = track;
    progress.hidden = !whole || track.positionMs === null;
    if (!whole) return;
    const at = held ? held.share * whole : Music.position(track);
    fill.style.width = `${((at / whole) * 100).toFixed(2)}%`;
    bar.classList.toggle("is-held", !!held);
    put(from, clock(at));
    put(end, leftAtEnd ? `−${clock(whole - at)}` : clock(whole));
    end.title = t(leftAtEnd ? "w.media.left" : "w.media.length");
    bar.setAttribute("aria-valuemax", String(Math.round(whole / 1000)));
    bar.setAttribute("aria-valuenow", String(Math.round(at / 1000)));
    bar.setAttribute("aria-valuetext", `${clock(at)} / ${clock(whole)}`);
    bar.classList.toggle("can-seek", track.canSeek);
    bar.setAttribute("aria-disabled", String(!track.canSeek));
  }

  function draw() {
    const answer = Music.now();
    const track = Music.track();
    const on = State.settings.islandMedia;
    // A player Nobi may not see (macOS Automation refused) has no track: the card says where to allow it.
    const denied = answer?.denied ? answer.player : "";
    el.classList.toggle("is-playing", track?.playing ?? false);
    el.classList.toggle("has-track", !!track);
    // The box is as tall as what is in it needs (media.css).
    el.parentElement?.classList.toggle("has-track", !!track);
    put(title, track ? track.title || t("w.media.untitled") : t(!on ? "w.media.off" : denied ? "w.media.denied" : "w.media.idle", { app: denied }));
    title.title = track?.title ?? "";
    const who = track && ([track.artist, track.album].filter(Boolean).join(" · ") || (track.player === track.title ? "" : track.player));
    put(by, trouble || (who ?? (!on ? t("w.media.offHint") : denied ? t("w.media.deniedHint") : "")));
    by.title = who ?? (denied ? by.textContent ?? "" : "");
    row.hidden = progress.hidden = !track;
    link.hidden = !!track || !on || !!denied;
    by.hidden = !by.textContent;
    // A refused player has others beside it, when there are any.
    faces.hidden = !track && !answer?.players;
    if (answer) drawFaces(answer);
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
    if (!track) {
      choosing = false;
      return;
    }
    drawButtons(track);
    drawTime(track);
  }
  Agenda.load();
  return { el, draw, want: () => Music.want(true) };
}
