// The reviewed-diff dialog of every agent's connection:
// what will be written, how many lines change, the dated backup, and one
// Approve button. Nothing is written without that click. Rust keeps the exact
// content it previewed under the fingerprint and writes only that, refusing if
// the file changed in between (`stale_preview`). While the dialog is up the page
// behind it is inert, so the selection it was made from cannot change under it;
// a change from elsewhere still invalidates it (`watch`).

import { h } from "../ui/dom";
import { errCode, errText, type HookPreview } from "./api";
import { t, tn } from "./i18n";
import { icon } from "./icons";
import { button, modal, notice, type ModalHandle } from "./ui";

export type DiffClass = "ctx" | "meta" | "hunk" | "add" | "del";

/**
 * Rust's diff (`hooks::unified_diff`) line by line: "  " kept, "- " removed,
 * "+ " added, "@@ … @@" a note, and "No change." when nothing differs. The
 * counts decide whether there is anything to approve.
 */
export function diffLines(diff: string): { lines: { cls: DiffClass; text: string }[]; added: number; removed: number } {
  let added = 0;
  let removed = 0;
  const lines = diff.replace(/\n$/, "").split("\n").map((text) => {
    let cls: DiffClass = "ctx";
    if (text.startsWith("+++") || text.startsWith("---")) cls = "meta";
    else if (text.startsWith("@@")) cls = "hunk";
    else if (text.startsWith("+")) {
      cls = "add";
      added++;
    } else if (text.startsWith("-")) {
      cls = "del";
      removed++;
    }
    return { cls, text };
  });
  return { lines, added, removed };
}

/** Where `long` has a comma that `short` hasn't, and is the same line otherwise; -1 where that isn't so. */
function commaIn(long: string, short: string): number {
  let at = 0;
  while (at < short.length && long[at] === short[at]) at++;
  return long[at] === "," && long.slice(at + 1) === short.slice(at) ? at : -1;
}

/** So wide is a tab (.diff in settings.css). */
const TAB = 4;

/** A line of the view. `comma`: where one comes to a line of the user's, or (`goes`) goes from it, as JSON wants one between two entries. */
interface Row {
  cls: DiffClass;
  text: string;
  comma?: number;
  goes?: boolean;
}

/**
 * The lines as they are shown. One that only has a comma more than before is the user's own line and stands there
 * once, with the comma marked: not as one that goes and another that comes.
 */
export function diffRows(lines: { cls: DiffClass; text: string }[]): Row[] {
  const rows: Row[] = [];
  for (let from = 0; from < lines.length; ) {
    let to = from;
    while (lines[to]?.cls === "add" || lines[to]?.cls === "del") to++;
    if (to === from) {
      rows.push(lines[from++]);
      continue;
    }
    // One stretch of changes: what went of it, and what came.
    const block: (Row | null)[] = lines.slice(from, to);
    block.forEach((del, i) => {
      if (del?.cls !== "del") return;
      const was = del.text.slice(1);
      const j = block.findIndex((add) => add?.cls === "add" && Math.max(commaIn(add.text.slice(1), was), commaIn(was, add.text.slice(1))) >= 0);
      if (j < 0) return;
      const now = block[j]!.text.slice(1);
      const goes = now.length < was.length;
      const text = goes ? was : now;
      // Where it goes with a hook above or below it, it is the user's line that keeps its place.
      block[i] = { cls: "ctx", text: ` ${text}`, comma: 1 + (goes ? commaIn(was, now) : commaIn(now, was)), goes };
      block[j] = null;
    });
    rows.push(...block.filter((row) => row !== null));
    from = to;
  }
  return rows;
}

export function diffView(diff: string): { el: HTMLElement; added: number; removed: number } {
  const pre = h("pre", { class: "diff", tabindex: "0", "aria-label": t("claude.diffAria") });
  const rows = diffRows(diffLines(diff).lines);
  for (const { cls, text, comma, goes } of rows) {
    const line = h("span", { class: `dl dl-${cls}` });
    if (comma == null) line.append(text || " ");
    else line.append(text.slice(0, comma), h("b", { class: goes ? "comma-goes" : "comma-comes", text: "," }), text.slice(comma + 1));
    // Too long for the window it goes on below its own beginning.
    const lead = /^.\s*/.exec(text)?.[0].replaceAll("\t", " ".repeat(TAB)) ?? "";
    if (lead) line.style.setProperty("--in", String(lead.length));
    pre.append(line);
  }
  const count = (cls: DiffClass) => rows.filter((row) => row.cls === cls).length;
  return { el: pre, added: count("add"), removed: count("del") };
}

/** What it comes to, in a sentence or two; null where there is nothing more to say than what the title does. */
export function reviewSays({ hooks, plugin, ownFile, kept }: HookPreview, install: boolean): string | null {
  const comes = !install ? null
    : ownFile ? t("review.ownFile")
    : !hooks ? null
    : plugin ? tn(hooks, "review.pluginOne", "review.pluginOther")
    : tn(hooks, "review.hooksOne", "review.hooksOther");
  return [comes, kept ? t("review.kept") : null].filter(Boolean).join(" ") || null;
}

/** A refused write because the file changed after the preview (also the wording older builds used). */
export function isStale(err: unknown): boolean {
  return (
    errCode(err)?.code === "stale_preview" ||
    /changed since the preview|önizlemeden sonra değişti/i.test(errText(err))
  );
}

export interface ReviewOptions {
  title: string;
  preview: HookPreview;
  confirmLabel: string;
  /** It takes the connection out. */
  danger?: boolean;
  /** Writes the previewed content; resolves to the backup path (null: there was no file). */
  apply: (fingerprint: string) => Promise<string | null>;
  /** After a successful write (the dialog is already closed). */
  onApplied: (backup: string | null) => void | Promise<void>;
  /** Opens a fresh preview (after a stale write, or when the selection changed). */
  again: () => void;
  /** Calls `invalidate` when what was previewed is no longer what would be written; returns a stop. */
  watch?: (invalidate: () => void) => () => void;
  /** Nobi's program goes to this place along with it. */
  along?: { path: string; size: string } | null;
  /** What a diff with nothing in it says. */
  noChange: string;
}

export function reviewDialog(o: ReviewOptions): ModalHandle {
  const { el: diff, added, removed } = diffView(o.preview.diff);
  const nothing = added === 0 && removed === 0;
  const says = nothing ? null : reviewSays(o.preview, !o.danger);
  const status = h("div", { class: "modal-msg", "aria-live": "polite" });
  let stale = false;

  const fresh = () => {
    m.close();
    o.again();
  };
  const staleNotice = (text: string) =>
    notice(
      "warn",
      h("span", { text }),
      h(
        "div",
        { class: "notice-actions" },
        button(t("review.again"), { kind: "ghost", small: true, icon: "reset", onClick: fresh, fk: "review:again" }),
      ),
    );

  const confirm = button(o.confirmLabel, {
    kind: o.danger ? "danger" : "primary",
    icon: "check",
    disabled: nothing,
    fk: "review:confirm",
  });
  /**
   * Disabling the focused Approve lets the focus fall to the page (at once or
   * at the next frame). When Approve had it and nothing else has taken it
   * since, and the dialog is still up (not closed by Esc or Cancel meanwhile),
   * it goes to `el`. Never back to Approve: a held Enter would write again.
   */
  const refocus = (hadFocus: boolean, el: HTMLElement | null) => {
    const now = document.activeElement;
    const lost = !now || now === document.body || now === confirm;
    if (!hadFocus || !lost || !el || !m.root.isConnected || m.root.closest(".leaving")) return;
    el.focus({ preventScroll: true });
  };
  const againButton = () => status.querySelector<HTMLElement>('[data-fk="review:again"]');

  confirm.addEventListener("click", async () => {
    if (stale) return;
    const hadFocus = document.activeElement === confirm;
    confirm.disabled = true;
    status.replaceChildren();
    try {
      const backup = await o.apply(o.preview.fingerprint);
      m.close();
      await o.onApplied(backup);
    } catch (err) {
      if (isStale(err)) {
        stale = true;
        status.replaceChildren(staleNotice(t("review.staleWrite")));
        refocus(hadFocus, againButton());
      } else {
        const failed = notice("error", h("strong", { text: t("claude.writeFailed") }), errText(err));
        failed.tabIndex = -1;
        // A change from elsewhere during the write still needs a new preview.
        status.replaceChildren(failed, ...(stale ? [staleNotice(t("review.selectionChanged"))] : []));
        confirm.disabled = stale;
        refocus(hadFocus, stale ? againButton() : failed);
      }
      status.scrollIntoView({ block: "nearest" });
    }
  });

  // Said as Rust will do it: a dated backup of the file as it is, or none
  // because there is no file yet. With nothing to change nothing is written,
  // so there is no backup either (Rust sends null then too) and no line.
  const backupLine = nothing
    ? null
    : o.preview.backup
      ? h(
          "div",
          { class: "backup-line" },
          icon("copy", 15),
          h("span", { text: t("claude.backupFirst") }),
          h("code", { class: "mono", text: o.preview.backup }),
        )
      : h("div", { class: "backup-line" }, icon("file", 15), h("span", { text: t("review.noBackup") }));

  const m = modal({
    title: o.title,
    subtitle: o.preview.settingsPath,
    wide: true,
    cls: "modal-diff",
    body: [
      nothing
        ? null
        : h(
            "div",
            { class: "diff-head" },
            says ? h("p", { class: "diff-says", text: says }) : null,
            h(
              "span",
              { class: "diff-stats" },
              added ? h("span", { class: "ds-add", text: `+${added}` }) : null,
              removed ? h("span", { class: "ds-del", text: `−${removed}` }) : null,
              h("span", { class: "muted", text: t("claude.lines") }),
            ),
          ),
      nothing ? notice("info", o.noChange) : diff,
      backupLine,
      o.along
        ? h(
            "div",
            { class: "backup-line" },
            icon("upload", 15),
            h("span", { text: t("review.relay") }),
            h("code", { class: "mono", text: o.along.path }),
            h("span", { class: "muted", text: o.along.size }),
          )
        : null,
    ],
    status,
    foot: [button(t("common.cancel"), { kind: "subtle", onClick: () => m.close() }), confirm],
    onClose: () => stop?.(),
  });
  const stop = o.watch?.(() => {
    if (stale) return;
    stale = true;
    // Only when the keyboard was on Approve: Cancel or the diff keep it.
    const onApprove = document.activeElement === confirm;
    confirm.disabled = true;
    status.replaceChildren(staleNotice(t("review.selectionChanged")));
    refocus(onApprove, againButton());
  });
  return m;
}
