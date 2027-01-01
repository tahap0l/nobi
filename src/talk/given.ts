// What the user gives the mascot, as the bubble shows it: the thing itself lies on the line, and what can be
// done with it stands above, among the line's own offers. main.ts hands it what comes, and asks it what goes
// along with a question. What is said to whoever answers is in core/given.ts.

import "./given.css";
import { Bridge, type Answerer, type AskHow } from "../core/bridge";
import {
  asksItself, canRead, cutTo, errandText, errandsFor, isMaterial, isWriting, MOST_FILE, MOST_PDF, MOST_TEXT, nameAndKind, takesPart, wordsMeant, type Errand, type GivenFile,
} from "../core/given";
import { targetFor } from "../core/language";
import type { Look, Part } from "../core/look";
import type { Along } from "../core/mind";
import { inWhole, type Spot } from "../core/steps";
import { getLang, getPlatform, LANGS, numberFormat, type Lang } from "../i18n/core";
import { p } from "../i18n/past";
import { k, type TalkKey } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import { copy, type Row } from "./does";
import { ICONS } from "./icons";
import { lookView, type LookView } from "./look";
import { base64, shrink } from "./shrink";
import type { Pointing } from "./steps";

/** What the page does for it. */
export interface Host {
  /** Asks for `errand`, under the words `said`. */
  ask(said: string, errand: Errand): void;
  /** Puts a text into the line, where the user is in it. */
  write(text: string): void;
  /** Takes `text` for what the user himself has written. */
  own(text: string): void;
  close(): void;
  /** There is something, or something else, or nothing any more; or its rows are others. */
  changed(): void;
  mind(): Answerer | null;
  /** A text without its passwords (vault.ts). */
  hold(text: string): Promise<string>;
}

/** What goes along with a question for as long as the thing lies there. */
export interface Enclosed {
  along: Along;
  how: Pick<AskHow, "attached" | "given" | "thought">;
  /** The whole question, where it is one of the errands. */
  text: string | null;
  /** The answer is a finished text, to be copied as it is. */
  writes: boolean;
  /** Stands behind the answer, where that is about the beginning only. */
  rest: string;
  /** Shows on the screen itself what the answer says of a place in it. */
  point?: (spot: Spot) => Promise<Pointing>;
  /** The user's screen as it was seen, and which part of it. */
  screen?: Look;
  part?: Part;
}

interface Thing {
  name: string;
  /** Its kind, in the few letters that stand on its sheet, or a sign for it; or the picture. */
  sheet: string;
  mark: string;
  thumb: string;
  about: string[];
  along: Along;
  how: Enclosed["how"];
  errands: Errand[];
  /** A pasted text that may be a question of the user's own. */
  asked: string;
  /** Why nothing can be done with it. */
  trouble: string;
  /** The user's screen: why it isn't seen, or how it is shown. */
  screen?: Look;
  view?: LookView;
  point?: Enclosed["point"];
  /** It has been read, or it is known why not. */
  ready: Promise<void>;
}

type Disk = { text: typeof Bridge.givenText; picture: typeof Bridge.givenPicture };

const TROUBLE: Record<string, TalkKey> = {
  gone: "k.given.gone", too_big: "k.given.big", empty: "k.given.empty", unreadable: "k.given.unreadable", other: "k.given.other",
};
/** Line pictures of 24 × 24, as in icons.ts. */
const MARKS: Record<Errand | "copy" | "folder", string> = {
  folder: "M3.5 6h6l2 2.5h9V19h-17z",
  what: ICONS.look,
  how: "M5 3.5l14 7.2-6 1.8-2.4 6zM13 12.5l5.5 5.5",
  wants: "M4 6h16v12H4zM4 7l8 6 8-6",
  points: "M9 7h10M9 12h10M9 17h10M5 7h.01M5 12h.01M5 17h.01",
  watch: "M6 21V4M6 5h12l-3 4 3 4H6",
  words: "M5 6h14M5 10h14M5 14h14M5 18h7",
  translate: "M3 6h10M8 4v2M11.5 6c-.8 3.5-3.6 6.6-7.5 8M5.2 8.6c1.2 2.2 3.2 4 5.6 5.2M13 20l4-9.5 4 9.5M14.4 17h5.2",
  fix: "M4.5 19.5l1-4L16.6 4.4a1.7 1.7 0 0 1 2.4 0l.6.6a1.7 1.7 0 0 1 0 2.4L8.5 18.5zM14.6 6.4l3 3",
  shorter: "M5 8h14M8 12h8M10.5 16h3",
  explain: "M9.5 18h5M10.5 21h3M12 3a6 6 0 0 1 3.6 10.8c-.7.6-1.1 1.3-1.1 2.2h-5c0-.9-.4-1.6-1.1-2.2A6 6 0 0 1 12 3z",
  copy: "M9 9h10v11H9zM5 15V4h10",
};

const sizeName = (bytes: number) =>
  bytes >= 1e6 ? numberFormat({ style: "unit", unit: "megabyte", maximumFractionDigits: 1 }, getLang()).format(bytes / 1e6)
    : numberFormat({ style: "unit", unit: "kilobyte", maximumFractionDigits: 0 }, getLang()).format(Math.max(1, bytes / 1e3));

/** A language by its name in another: "İngilizce". */
function languageName(of: Lang, lang: Lang): string {
  try {
    return new Intl.DisplayNames(lang, { type: "language" }).of(of) ?? LANGS[of];
  } catch {
    return LANGS[of];
  }
}

const bare = (name: string, sheet: string, about: string[], errands: Errand[]): Thing => ({
  name, sheet, about, errands, mark: ICONS.note, thumb: "", along: { name: sheet ? `${name}.${sheet.toLowerCase()}` : name }, how: {}, asked: "", trouble: "", ready: Promise.resolve(),
});

export function givenPlace(host: Host) {
  const el = h("div", { class: "given", hidden: true });
  /** The user's screen, for as long as something can be marked in it. */
  const view = h("div", { class: "look-place", hidden: true });
  let thing: Thing | null = null;
  /** What can be done with it is offered: nothing has been asked about it yet, or the user wants that again. */
  let unfolded = false;
  /** The finished text that came of it: Enter takes it along. */
  let done = "";

  // ── What came ──────────────────────────────────────────────────────────────

  function put(next: Thing, read: (it: Thing) => Promise<void>, open = true): void {
    thing?.view?.end();
    [thing, unfolded, done] = [next, open || !!next.trouble, ""];
    if (!next.trouble) readyWith(next, read(next));
    draw();
    el.firstElementChild!.classList.add("lands");
  }

  /** It is ready when `work` is done, or when it is known why nothing comes of that. */
  function readyWith(it: Thing, work: Promise<void>): void {
    it.ready = work.catch((err: unknown) => {
      const code = (err instanceof Error ? err.message : String(err)).replace(/^Error:\s*/, "").trim();
      it.trouble = it.screen ? k("k.screen.failed") : k(TROUBLE[code] ?? "k.given.unreadable", { size: sizeName(MOST_FILE) });
    }).then(() => { if (thing === it) draw(); });
  }

  /** Words to work on. What looks like a password in them stays here. */
  async function words(it: Thing, text: string, already = false): Promise<void> {
    const { text: begun, cut } = cutTo(text, MOST_TEXT);
    if (cut || already) it.about.push(k("k.given.part"));
    it.along.copied = await host.hold(begun);
  }

  async function picture(it: Thing, blob: Blob): Promise<void> {
    const small = await shrink(blob);
    if (!small) throw new Error("unreadable");
    it.thumb = small.thumb;
    it.how.attached = small.attached;
    it.along.attached = true;
  }

  /** A file that was dropped or chosen. `disk`: what is read of it (the demos have none). */
  function file(given: GivenFile, disk: Disk = { text: Bridge.givenText, picture: Bridge.givenPicture }): void {
    const [name, sheet] = nameAndKind(given.name);
    const next = bare(name, sheet, [given.kind === "folder" ? "" : sizeName(given.size), given.more ? k("k.given.more", { n: given.more + 1 }) : ""].filter(Boolean), errandsFor(given));
    const mind = host.mind();
    if (given.kind === "folder") [next.mark, next.trouble] = [MARKS.folder, k("k.given.folder")];
    else if (given.kind === "other") next.trouble = k("k.given.other");
    else if (given.kind === "pdf" && given.size > MOST_PDF) next.trouble = k("k.given.big", { size: sizeName(MOST_PDF) });
    else if (mind?.agreed && !canRead(mind.who, given.kind)) next.trouble = k("k.given.cannot");
    put(next, async (it) => {
      if (given.kind === "picture") await picture(it, new Blob([await disk.picture(given.id)], { type: typeOf(given.name) }));
      else if (given.kind === "text") {
        const read = await disk.text(given.id);
        await words(it, read.text, read.cut);
      } else [it.how.given, it.along.attached] = [given.id, true];
    });
  }

  /** One that is pasted, and has no place on the disk: a picture out of another program, a file copied in its folder. */
  function loose(from: File): void {
    if (from.type.startsWith("image/")) return put(bare(named(from) ?? k("k.given.picture"), "", [], errandsFor({ kind: "picture", name: "" })), (it) => picture(it, from));
    const kind = from.type === "application/pdf" ? "pdf" : "text";
    const [name, sheet] = nameAndKind(from.name);
    const next = bare(name, sheet, [sizeName(from.size)], errandsFor({ kind, name: from.name }));
    if (from.size > MOST_PDF) next.trouble = k("k.given.big", { size: sizeName(MOST_PDF) });
    put(next, async (it) => {
      const bytes = await base64(from);
      if (kind === "text") {
        const read = await Bridge.givenWords(from.name, bytes);
        return words(it, read.text, read.cut);
      }
      it.how.attached = { mime: from.type, base64: bytes };
      it.along.attached = true;
    });
  }

  /**
   * The user's screen, as Rust has taken it. `after`: it is looked at again once these steps are `done`, and asked about
   * at once. Nobody sees it before it goes along, so no more of it does than the `part` that was seen the time before.
   */
  function screen(news: Look, after?: { done: readonly string[]; part: Part | undefined } | null): void {
    const next = bare(k("k.screen.name"), "", [], errandsFor("screen"));
    [next.along, next.mark, next.screen] = [{}, ICONS.look, news];
    if (news.trouble) next.trouble = k(`k.screen.${news.trouble}`);
    else {
      next.view = lookView(news, {
        // One after the other: what was marked last is what goes along.
        changed: () => readyWith(next, next.ready.then(() => seen(next, news))),
        again: (display) => void Bridge.lookNow(display),
        away,
      });
    }
    put(next, async (it) => {
      await it.view!.load(new Blob([await Bridge.lookPicture(news.id)]), after?.part ?? news.part);
      await seen(it, news, after?.done);
    }, !after);
  }

  /** What is seen of it now is what goes along, and what a place in the answer is a place in. */
  async function seen(it: Thing, news: Look, done?: readonly string[]): Promise<void> {
    const [screen, part] = [it.view!.screen(), it.view!.part()];
    const small = await it.view!.small();
    if (!small) throw new Error("unreadable");
    const places = news.points ? ([small.width, small.height] as const) : null;
    [it.thumb, it.how.attached, it.along] = [small.thumb, small.attached, { attached: true, screen: { ...screen, places, done } }];
    it.point = async (spot) => {
      const { at, off, name } = inWhole(spot, part);
      return Bridge.pointAt({ id: news.id, at: [...at], off: [...off], name: name || k("k.step.here") }).then(() => "" as const, (why: unknown) => (String(why) === "changed" ? "changed" : "not"));
    };
  }

  /** Whether `text` is something to work on, and lies there now; if not, it belongs into the line. */
  function material(text: string): boolean {
    if (!isMaterial(text)) return false;
    const next = bare(text.split("\n")[0].slice(0, 120), "", [k("k.given.pasted")], errandsFor("pasted"));
    next.along = {};
    if (asksItself(text)) next.asked = text;
    put(next, (it) => words(it, text));
    return true;
  }

  /** A place in a past session that the user wants to ask about (past.ts). It lies there, and they write the question. */
  function excerpt(name: string, text: string): void {
    const next = bare(name, "", [p("p.given")], errandsFor("pasted"));
    // Which project it is out of is nobody's business elsewhere.
    next.along = {};
    put(next, (it) => words(it, text), false);
  }

  /** What the user pastes, if it is something to work on: then the line doesn't get it. */
  function paste(e: ClipboardEvent): boolean {
    const text = tidy(e.clipboardData?.getData("text/plain") ?? "");
    const [first] = e.clipboardData?.files ?? [];
    // Not told what it is, the page has Rust look.
    if (!text && !first && getPlatform() === "linux") return void pasteNow(), true;
    if (!first || wordsMeant(text, first.name)) return material(text);
    loose(first);
    return true;
  }

  /** The same without the keys. Where the system lets no page look, nothing comes, and the keys still do it. */
  async function pasteNow(): Promise<void> {
    if (getPlatform() === "linux") {
      const { text = "", png } = (await Bridge.givenPaste()) ?? {};
      if (png) loose(new File([Uint8Array.from(atob(png), (byte) => byte.charCodeAt(0))], "", { type: "image/png" }));
      else if (tidy(text) && !material(tidy(text))) host.write(tidy(text));
      return;
    }
    const [item] = await navigator.clipboard.read().catch(() => []);
    const of = (type: string | undefined) => (type ? item.getType(type).catch(() => null) : null);
    const text = tidy((await (await of(item?.types.find((type) => type === "text/plain")))?.text()) ?? "");
    if (text) return void (material(text) || host.write(text));
    const seen = await of(item?.types.find((type) => type.startsWith("image/")));
    if (seen) loose(new File([seen], "", { type: seen.type }));
  }

  // ── What can be done with it ───────────────────────────────────────────────

  /** What a text is translated into, and into what if it is in that already. */
  function target(of: Thing): { to: Lang; other: Lang } | null {
    const lang = getLang();
    const to = targetFor(of.along.copied ?? null, lang, navigator.languages ?? []);
    return to && { to, other: to === lang ? (targetFor(null, "en", []) === lang ? "es" : "en") : lang };
  }

  function rows(): Row[] {
    const it = thing;
    if (it?.screen && it.trouble) return otherWays(it.screen);
    if (!it || it.trouble) return [];
    if (done) return [{ icon: MARKS.copy, text: k("k.given.copyClose"), press: () => void copy(done).then((ok) => { if (ok) host.close(); }) }];
    if (!unfolded) return [];
    const translated = target(it);
    const all = it.errands.filter((errand) => errand !== "translate" || translated).map((errand): Row => {
      const text = errand === "translate" ? k("k.given.translate", { language: languageName(translated!.to, getLang()) }) : k(`k.given.${errand}`);
      return { icon: MARKS[errand], text, press: () => void press(it, errand, text) };
    });
    return it.asked ? [{ icon: ICONS.ask, text: k("k.given.own"), press: () => { away(); host.own(it.asked); } }, ...all] : all;
  }

  /** The screen isn't to be seen: what the user can do about that. */
  function otherWays({ trouble, display }: Look): Row[] {
    const again = { icon: ICONS.again, text: k("k.screen.again"), press: () => void Bridge.lookNow(display) };
    if (trouble === "permission") return [{ icon: ICONS.go, text: k("k.screen.allow"), press: () => void Bridge.lookAllow() }, again];
    return trouble === "refused" ? [{ icon: ICONS.paste, text: k("k.plus.paste"), press: () => void pasteNow() }, again] : [again];
  }

  async function press(it: Thing, errand: Errand, said: string): Promise<void> {
    await it.ready;
    if (thing === it && !it.trouble) host.ask(said, errand);
  }

  /** What goes along with a question about it; null: nothing was given. */
  function enclosed(errand: Errand | null, now = new Date()): Enclosed | null {
    if (!thing || thing.trouble) return null;
    const { along, how, point } = thing;
    const lang = getLang();
    const into = target(thing) ?? { to: lang, other: "en" as Lang };
    const writes = !!errand && isWriting(errand);
    return {
      along,
      how: writes ? { ...how, thought: "quick" } : how,
      text: errand && errandText(errand, along, now, { own: LANGS[lang], to: languageName(into.to, "en"), other: languageName(into.other, "en") }),
      writes,
      point,
      screen: thing.screen,
      part: thing.view?.part(),
      rest: errand && takesPart(errand, along) ? "\n\n[…]" : "",
    };
  }

  // ── How it looks ───────────────────────────────────────────────────────────

  function draw(): void {
    el.hidden = !thing;
    const open = unfolded && !thing?.trouble ? thing?.view?.el : undefined;
    view.hidden = !open;
    if (view.firstElementChild !== (open ?? null)) view.replaceChildren(...(open ? [open] : []));
    host.changed();
    if (!thing) return void el.replaceChildren();
    const { name, sheet, mark, thumb, about, trouble } = thing;
    const look = h("span", { class: thumb ? "given-look picture" : "given-look", "aria-hidden": "true" }, thumb ? null : sheet || icon(mark, unfolded ? 20 : 13));
    if (thumb) look.style.backgroundImage = `url("${thumb}")`;
    const main = h("button", { type: "button", class: "given-main", title: name, "aria-expanded": String(unfolded) },
      h("span", { class: "given-name", text: name }),
      h("span", { class: trouble ? "given-more trouble" : "given-more", text: trouble || [sheet, ...about].filter(Boolean).join(" · ") }));
    main.addEventListener("click", () => turn(!unfolded));
    const shut = h("button", { type: "button", class: "tool given-shut", title: k("k.given.away"), "aria-label": k("k.given.away") }, icon(ICONS.close, 13));
    shut.addEventListener("click", away);
    el.replaceChildren(h("div", { class: unfolded ? "given-thing" : "given-thing small" }, look, main, shut));
  }

  function turn(open: boolean): void {
    [unfolded, done] = [open, ""];
    draw();
  }

  function away(): void {
    if (!thing) return;
    thing.view?.end();
    [thing, done] = [null, ""];
    void Bridge.givenForget();
    draw();
  }

  function finished(text: string): void {
    if (!thing || unfolded) return;
    done = text;
    draw();
  }

  return {
    el, view, file, screen, excerpt, paste, pasteNow, rows, enclosed, finished, away,
    /** Out of the part that was marked; false when there is nothing to go back from. */
    back: () => !view.hidden && !!thing?.view?.back(),
    /** Something is asked: it steps back, and still goes along. What can't be read goes. */
    fold() {
      if (thing?.trouble) away();
      else if (unfolded || done) turn(false);
    },
    /** Its offers stand there again. */
    unfold() { if (thing) turn(true); },
    /** What a question is about that is asked now, to be told from what may lie there later; null: nothing. */
    get about(): object | null { return thing && !thing.trouble ? thing : null; },
    /** What it is called. */
    get name() { return thing?.name ?? ""; },
    /** It is a picture, and can be seen. */
    get isPicture() { return isPicture(thing); },
    /** That picture as it is seen now, for somebody who gets nothing else; null when there is none. */
    async picture(): Promise<{ name: string; base64: string } | null> {
      const it = thing;
      await it?.ready;
      if (thing !== it || !it || !isPicture(it)) return null;
      const { mime, base64 } = it.how.attached!;
      const name = !it.screen ? it.name : it.view?.part().w === 1 ? "screenshot" : "screenshot-part";
      return { name: `${name}.${mime === "image/png" ? "png" : "jpg"}`, base64 };
    },
    /** There is something, and it can be asked about. */
    get there() { return !!thing && !thing.trouble; },
    get ready() { return thing?.ready ?? Promise.resolve(); },
  };
}

const isPicture = (it: Thing | null): boolean => !!it && !it.trouble && !!it.how.attached?.mime.startsWith("image/");

const tidy = (text: string) => text.replace(/\r\n?/g, "\n").trim();

/** A pasted picture is called "image.png" by every browser: that says nothing. */
const named = (file: File) => (file.name && !/^image\.\w+$/i.test(file.name) ? file.name : null);

/** What a page has to be told a picture is, by its ending (given.rs PICTURES). */
function typeOf(name: string): string {
  const ending = /\.(\w+)$/.exec(name)?.[1].toLowerCase() ?? "";
  const other: Record<string, string> = { jpg: "jpeg", jfif: "jpeg", svg: "svg+xml", tif: "tiff", ico: "x-icon" };
  return `image/${other[ending] ?? ending}`;
}
