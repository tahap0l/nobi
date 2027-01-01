// Konuşma › Sözle haber: what Nobi says in words beside its sounds, with the computer's own voice
// (src/core/speech.ts): which news, in which voice, how fast, how loud and in what tone. It is one thing, with
// its switch in the card's head; whoever has no voice for the language gets the way to one, and nothing else.

import { SPEAK_NEWS, SPEAK_RATE, SPEAK_TONES, type Settings, type SpeakNews } from "../core/settings-model";
import { Speech, spoken } from "../core/speech";
import { getLang, getPlatform, LANGS } from "../i18n/core";
import { t as islandText } from "../i18n/island";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { api } from "./api";
import { t } from "./i18n";
import { go, rerender } from "./nav";
import { NEWS_NAMES } from "./speech-news";
import { settings, update } from "./store";
import { button, card, checkbox, copyButton, fmtNum, fmtPct, row, segmented, select, slider, stateRow, toggle } from "./ui";
import { voicesHere } from "./voices";

/** The packages that bring a voice to a Linux desktop. */
const PACKAGES = "speech-dispatcher espeak-ng";

/** A sentence of each kind, as Nobi would say it, in the page's language. */
const SAMPLES: Record<SpeakNews, () => string> = {
  request: () => islandText("toast.approval", { name: "shop-web" }),
  question: () => islandText("fl.waiting", { name: "shop-web" }),
  done: () => islandText("fl.finished", { name: "shop-web" }),
  failed: () => islandText("fl.failed", { name: "shop-web" }),
  timer: () => k("k.timer.over"),
  meeting: () => t("speech.sample.meeting"),
  morning: () => k("k.hi.morning"),
};

/** Which sample comes next: one press after the other goes through the kinds that are ticked. */
let next = 0;

/** The sentence "Listen" says now, and for how many seconds about. */
export function sampleNow(s: Settings): { line: string; seconds: number } {
  const ticked = SPEAK_NEWS.filter((kind) => s.speakNews.includes(kind));
  const kind = ticked.length ? ticked[next++ % ticked.length] : "request";
  const line = spoken(SAMPLES[kind]());
  return { line, seconds: Math.min(6, Math.max(1.2, line.length / 14 / Math.max(0.5, s.speakRate))) };
}

/** "Listen": says a sentence of a ticked kind, as it is set now. Gives how long it takes, for whoever moves along. */
export function hearSample(): number {
  const s = settings();
  const { line, seconds } = sampleNow(s);
  Speech.apply(s, getLang());
  Speech.preview(line);
  return seconds;
}

/** Whether a sentence can be read out here at all: null until the engine has said which voices there are. */
export const canSpeak = (): boolean | null => {
  const voices = voicesHere();
  return voices ? voices.length > 0 : null;
};

/** No voice speaks the language: where the system adds one. */
function noVoice(): HTMLElement {
  const how = t("speech.noVoice", { language: LANGS[getLang()] });
  if (getPlatform() === "linux") return stateRow(how, h("code", { class: "mono packages", text: PACKAGES }), copyButton(PACKAGES, "speechPackages"));
  return stateRow(how, button(t("speech.add"), { kind: "primary", small: true, icon: "external", fk: "speechAdd", onClick: () => void api.openLocation("speech") }));
}

function newsRow(s: Settings): HTMLElement {
  const on = new Set(s.speakNews);
  const checks = SPEAK_NEWS.map((kind) =>
    checkbox(
      on.has(kind),
      t(NEWS_NAMES[kind]),
      (v) => {
        if (v) on.add(kind);
        else on.delete(kind);
        update((x) => (x.speakNews = SPEAK_NEWS.filter((news) => on.has(news))));
      },
      { fk: `speak:${kind}` },
    ));
  return h("div", { class: "row news-row" }, h("div", { class: "row-text" }, h("div", { class: "row-label", text: t("speech.news") })), h("div", { class: "news-grid", role: "group", "aria-label": t("speech.news") }, ...checks));
}

function rows(s: Settings): HTMLElement[] {
  const voices = voicesHere() ?? [];
  return [
    newsRow(s),
    row(
      t("speech.voice"),
      null,
      select(
        [["", t("speech.auto")] as const, ...voices.map((v) => [v.name, v.name] as const)],
        voices.some((v) => v.name === s.speakVoice) ? s.speakVoice : "",
        (v) => update((x) => (x.speakVoice = v)),
        { fk: "speakVoice", label: t("speech.voice") },
      ),
    ),
    row(
      t("speech.rate"),
      null,
      slider({
        value: Math.round(s.speakRate * 100),
        min: SPEAK_RATE.min * 100,
        max: SPEAK_RATE.max * 100,
        step: 5,
        format: (v) => `${fmtNum(v / 100, v % 100 ? (v % 10 ? 2 : 1) : 0)}×`,
        onChange: (v) => update((x) => (x.speakRate = v / 100)),
        fk: "speakRate",
        label: t("speech.rate"),
      }),
    ),
    row(
      t("speech.volume"),
      null,
      slider({
        value: Math.round(s.speakVolume * 100),
        min: 5,
        max: 100,
        step: 5,
        format: (v) => fmtPct(v, 100),
        onChange: (v) => update((x) => (x.speakVolume = v / 100)),
        fk: "speakVolume",
        label: t("speech.volume"),
      }),
    ),
    row(
      t("speech.tone"),
      null,
      segmented(
        SPEAK_TONES.map((tone) => [tone, t(`speech.tone.${tone}`)] as const),
        s.speakTone,
        (v) => update((x) => (x.speakTone = v)),
        { fk: "speakTone", label: t("speech.tone") },
      ),
    ),
  ];
}

/** `hear`: what "Listen" does on this page. */
export function speechCard(s: Settings, hear: () => void): HTMLElement {
  const can = canSpeak();
  const flip = toggle(
    s.speak,
    (v) => {
      update((x) => (x.speak = v));
      rerender("sesli");
      // Said at once, so that nobody has to wait for some news to know what it sounds like.
      if (v && canSpeak()) hear();
    },
    { label: t("speech.card"), fk: "speak" },
  );
  // It says nothing while all of Nobi's sounds are off: that switch is on another page.
  const muted = s.speak && !s.soundEnabled ? button(t("speech.muted"), { kind: "subtle", small: true, icon: "mute", fk: "speechMuted", onClick: () => go("bildirimler/soundEnabled") }) : null;
  const listen = s.speak && can ? button(t("speech.try"), { kind: "ghost", small: true, icon: "play", fk: "speakTry", onClick: hear }) : null;
  return card(
    { title: t("speech.card"), icon: "speaker", cls: "switched", actions: [muted, listen, flip] },
    ...(s.speak ? (can === false ? [noVoice()] : rows(s)) : []),
  );
}
