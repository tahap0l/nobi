// The mascot's own mind, in Settings: whether it has one, who it thinks with and how often, what it is about just now,
// what it has become, and every word it remembers or has written, each with a way to forget it.

import type { Aim } from "../baykus/aim";
import { aims } from "../baykus/aim-link";
import { onEvent, type Answerer, type DiaryPage, type MuseBook } from "../core/bridge";
import type { Kept } from "../core/muse";
import { dayNumber, inMinutes, isBecame, type Became, type Row } from "../core/muse-self";
import { MUSE_OFTEN, type Settings } from "../core/settings-model";
import { quoted } from "../i18n/core";
import { h } from "../ui/dom";
import { api } from "./api";
import { t, type MsgKey } from "./i18n";
import { go, rerender } from "./nav";
import { update } from "./store";
import { icon } from "./icons";
import { button, card, fmtClock, fmtDay, fmtMinutes, fold, iconButton, inlineConfirm, row, segmented, toggle } from "./ui";

let book: MuseBook | null = null;
let who: Answerer | null = null;
let looked = false;

/** What stands in the file, and who answers now: read as the page comes, and again when either changes. */
function look(): void {
  looked = true;
  void Promise.all([api.museRead(), api.mindWho()]).then(([is, one]) => {
    [book, who] = [is, one];
    rerender("maskot");
  });
}
void onEvent("muse-changed", () => { if (looked) look(); });
aims().watch(() => { if (looked) rerender("maskot"); });
/** Settings are another page's as well: who answers may have changed while this one was away. */
export const leaveMuse = (): void => { looked = false; };

function became(): Became | null {
  try {
    const it: unknown = JSON.parse(localStorage.getItem("nobi.became") ?? "null");
    return isBecame(it) ? it : null;
  } catch {
    return null;
  }
}

const confirms = (fk: string, label: MsgKey, then: () => Promise<unknown>) =>
  inlineConfirm({ label: t(label), small: true, fk, question: t("del.emptyQ"), confirmLabel: t("del.emptyYes"), onConfirm: () => then().then(look) });

/** Beside the name of a fold: how much is in it, or that nothing more comes in. */
const counted = (n: number, on: boolean): string => (n ? String(n) : on ? "" : t("del.off"));

/** What it has become, in a word each: where it is neither the one nor the other there is nothing to say. */
function character({ leans }: Became): string {
  const words = (["talk", "play", "close"] as const).flatMap((of) => (leans[of] === 1 ? [] : [t(`muse.is.${of}${leans[of] === 0 ? 0 : 2}`)]));
  return words.join(" · ") || t("muse.is.middle");
}

function remembers(s: Settings): HTMLElement {
  const flip = toggle(s.museKeeps, (on) => { update((x) => (x.museKeeps = on)); rerender("maskot"); }, { label: t("muse.keeps.on"), fk: "museKeeps" });
  const kept = [...(book?.kept ?? [])].sort((a, b) => b.at - a.at);
  const line = (one: Kept) =>
    row(one.kind === "said" ? quoted(one.text) : t(`muse.was.${one.text}` as MsgKey), fmtDay(one.at * 1000), iconButton("close", t("common.remove"), () => void api.museForget("kept", one.id).then(look), { fk: `museKept:${one.id}` }), "said-row");
  const by = who && who.stays !== "here" ? (who.stays || ({ chatgpt: "openai", codex: "openai", claude: "anthropic", gemini: "google" } as Record<string, string>)[who.who] || who.who) : null;
  // Something of it has been heard by somebody else only: whoever answers now doesn't know it unless the user says so.
  const share = by && who?.agreed && kept.some((one) => one.kind === "said" && one.by && one.by !== by)
    ? button(t("muse.share", { name: who.name }), { kind: "subtle", small: true, fk: "museShare", onClick: () => void api.museShare().then(look) })
    : null;
  return fold("museKept", t("muse.keeps"), counted(kept.length, s.museKeeps),
    row(t("muse.keeps.on"), null, flip),
    ...kept.map(line),
    kept.length ? h("div", { class: "btn-row" }, confirms("museForget", "muse.forget", () => api.museForget("kept", null)), share) : null);
}

const did = ([part, what, n]: Row): string =>
  `${t(`muse.part.${part}`)}: ${t(`muse.row.${what}`)}${inMinutes(what) ? ` (${fmtMinutes(n)})` : n > 1 && what !== "window" && what !== "hours" ? ` ×${n}` : ""}`;
const dayOf = ({ day }: DiaryPage): number => new Date(Math.floor(day / 10_000), Math.floor(day / 100) % 100 - 1, day % 100, 12).getTime();

function diary(s: Settings): HTMLElement {
  const flip = toggle(s.museDiary, (on) => { update((x) => (x.museDiary = on)); rerender("maskot"); }, { label: t("muse.diary.on"), fk: "museDiary" });
  const pages = book?.pages ?? [];
  const page = (one: DiaryPage) =>
    h("article", { class: "diary-page" },
      h("header", {}, h("h3", { text: fmtDay(dayOf(one)) }), iconButton("close", t("common.remove"), () => void api.museForget("page", one.day).then(look), { fk: `musePage:${one.day}` })),
      // Nobody put it into words: then it is what it did, one below the other.
      one.text ? h("p", { text: one.text }) : h("ul", {}, ...one.rows.map((it) => h("li", { text: did(it) }))));
  return fold("musePages", t("muse.diary"), counted(pages.length, s.museDiary),
    row(t("muse.diary.on"), null, flip),
    ...pages.map(page),
    pages.length ? h("div", { class: "btn-row" }, confirms("musePagesForget", "muse.deleteAll", () => api.museForget("page", null))) : null);
}

/** What it is about, what it wishes and what it has become, side by side: the mascot, and nothing to set. */
function portrait(is: Became | null, shows: (what: string) => void): HTMLElement | null {
  const aim = aims().now();
  const part = (label: MsgKey, ...what: (string | HTMLElement)[]) => h("div", {}, h("dt", { text: t(label) }), h("dd", {}, ...what));
  const parts = [
    aim ? part("muse.now", t(`muse.now.${aim.aim as Aim}`)) : null,
    is?.wish && is.wished === dayNumber(Date.now()) ? part("muse.wish", t(`muse.wish.${is.wish}`), ...(is.cameTrue ? [h("span", { class: "came-true", role: "img", "aria-label": t("muse.wish.came"), title: t("muse.wish.came") }, icon("check", 14))] : [])) : null,
    is ? part("muse.is", character(is)) : null,
    is && is.hour !== null ? part("muse.hour", fmtClock(new Date(2026, 0, 1, is.hour).getTime())) : null,
    is?.favourite ? part("muse.favourite", button(t("muse.show"), { kind: "subtle", small: true, fk: "museShow", onClick: () => shows(is.favourite!) })) : null,
  ].filter((one) => one !== null);
  return parts.length ? h("dl", { class: "portrait" }, ...parts) : null;
}

/** `shows`: the mascot on the page does this small thing. */
export function museCard(s: Settings, shows: (what: string) => void): HTMLElement {
  const flip = toggle(s.muse, (on) => { update((x) => (x.muse = on)); rerender("maskot"); }, { label: t("muse.title"), fk: "muse" });
  if (!s.muse) return card({ title: t("muse.title"), icon: "sparkle", actions: [flip], cls: "switched" });
  if (!looked) look();
  const is = became();
  const thinks = !!who?.agreed;
  const starts = inlineConfirm({
    label: t("muse.over"), small: true, fk: "museOver", question: t("del.emptyQ"), confirmLabel: t("del.emptyYes"),
    onConfirm: async () => { localStorage.removeItem("nobi.became"); localStorage.removeItem("nobi.self"); rerender("maskot"); },
  });
  return card(
    { title: t("muse.title"), icon: "sparkle", actions: [flip], cls: "switched its-mind" },
    portrait(is, shows),
    row(t("muse.who"), null, h("div", { class: "me-word" }, thinks ? who!.name : t("muse.nobody"), button(t("muse.choose"), { kind: "subtle", small: true, fk: "museWho", onClick: () => go("yapayzeka") }))),
    thinks ? row(t("muse.often"), null, segmented(MUSE_OFTEN.map((how) => [how, t(`muse.often.${how}`)] as const), s.museOften, (how) => update((x) => (x.museOften = how)), { label: t("muse.often"), fk: "museOften" })) : null,
    remembers(s),
    diary(s),
    is ? h("div", { class: "btn-row" }, starts) : null,
  );
}
