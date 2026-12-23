// Geçmiş › Geri alma: what agents' commands deleted, or had git throw away, and
// Nobi keeps, each with its way back (src-tauri/src/undo.rs).
//
// The names and the command are the agent's words: only ever text, with what
// can't be seen in it marked.

import type { DeletedFiles } from "../core/bridge";
import { UNDO_DAYS } from "../core/settings-model";
import { h } from "../ui/dom";
import { api, errText } from "./api";
import { t, tn } from "./i18n";
import { announce, rerender, rerenderSoon } from "./nav";
import { revealed } from "./revealed";
import { same, settings, update } from "./store";
import { button, card, fmtBytes, fmtNum, fmtWhen, iconButton, inlineConfirm, notice, row, segmented } from "./ui";

/** Shown until all of them are asked for. */
const FEW = 4;

/** Null until Rust has said what there is. */
let list: DeletedFiles[] | null = null;
let all = false;
/** The one Rust is at. */
let busy = "";
/** What came of the last one, in the language of the moment; `left`: whose files something else stands in for. */
let said: { kind: "ok" | "warn" | "error"; text: () => string; left?: string } | null = null;

/** What came of the last one is no news any more. */
export function forgetOutcome(): boolean {
  const had = !!said;
  said = null;
  return had;
}

export async function loadDeletes(): Promise<void> {
  const now = (await api.undoList()) ?? [];
  if (list && same(list, now)) return;
  list = now;
  rerenderSoon("gecmis");
}

/** "src/old", "a.ts +2": what the command named. */
function nameOf(d: DeletedFiles): string {
  const others = d.names.length - 1 + d.more;
  return others > 0 ? `${d.names[0]} +${fmtNum(others)}` : (d.names[0] ?? "");
}

function countOf(d: DeletedFiles): string {
  return d.changes === d.files
    ? tn(d.files, "del.changesOne", "del.changesOther")
    : tn(d.files, "del.filesOne", "del.filesOther");
}

async function takeBack(d: DeletedFiles, beside = false) {
  if (busy) return;
  busy = d.id;
  rerender("gecmis");
  try {
    const { files, left, beside: names = [] } = await api.undoRestore(d.id, beside);
    const name = nameOf(d);
    if (left) said = { kind: "warn", text: () => tn(left, "del.partOne", "del.partOther", { back: fmtNum(files) }), left: beside ? undefined : d.id };
    else if (names.length) said = { kind: "ok", text: () => t("del.beside", { names: names.join(", ") }) };
    else said = { kind: "ok", text: () => tn(files, "del.backOne", "del.backOther", { name }) };
    announce(said.text());
  } catch (err) {
    said = { kind: "error", text: () => t("del.failed", { why: errText(err) }) };
  }
  await over();
}

/** Drawn anew whatever came of it: the list may be as it was, and the button waits. */
async function over() {
  busy = "";
  await loadDeletes();
  rerender("gecmis");
}

async function forget(id: string | null) {
  try {
    await api.undoForget(id);
    said = null;
  } catch (err) {
    said = { kind: "error", text: () => errText(err) };
  }
  await over();
}

function deleteRow(d: DeletedFiles): HTMLElement {
  const name = revealed(h("span", { class: "mono del-name", title: d.names.join("\n") }), nameOf(d));
  return h(
    "li",
    { class: "del-row" },
    h(
      "div",
      { class: "del-text" },
      name,
      h("span", {
        class: "muted del-sub",
        text: [countOf(d), fmtBytes(d.bytes), d.project, fmtWhen(d.at)].filter(Boolean).join(" · "),
      }),
      revealed(h("span", { class: "mono del-cmd", title: d.command }), d.command),
    ),
    button(t("del.take"), {
      small: true,
      icon: "undo",
      title: t("del.takeTitle"),
      busy: busy === d.id,
      fk: `del:${d.id}`,
      onClick: () => void takeBack(d),
    }),
    iconButton("trash", t("del.forget"), () => void forget(d.id), { fk: `del:forget:${d.id}` }),
  );
}

/** What came of the last one, with the other way where that one was shut. */
function outcome(): HTMLElement | null {
  if (!said) return null;
  const text = h("span", { class: "verbatim", text: said.text() });
  const still = said.left ? list?.find((d) => d.id === said?.left) : undefined;
  if (!still) return notice(said.kind, text);
  return notice(
    said.kind,
    text,
    button(t("del.putBeside"), {
      small: true,
      title: t("del.putBesideTitle"),
      busy: busy === still.id,
      fk: "del:beside",
      onClick: () => void takeBack(still, true),
    }),
  );
}

export function deletesCard(): HTMLElement {
  const s = settings();
  const kept = list ?? [];
  const shown = all ? kept : kept.slice(0, FEW);
  return card(
    {
      title: t("del.title"),
      icon: "undo",
      desc: t("del.desc"),
      actions: kept.length
        ? [
            inlineConfirm({
              label: t("del.empty"),
              icon: "trash",
              small: true,
              question: t("del.emptyQ"),
              confirmLabel: t("del.emptyYes"),
              fk: "del:empty",
              onConfirm: () => forget(null),
            }),
          ]
        : [],
    },
    row(
      t("del.days"),
      t(s.undoDays ? "del.daysHint" : "del.daysOff"),
      segmented(
        UNDO_DAYS.map((n) => [String(n), n ? tn(n, "del.forOne", "del.forOther") : t("del.off")] as const),
        String(s.undoDays),
        (v) => {
          update((x) => (x.undoDays = Number(v)));
          rerender("gecmis");
        },
        { fk: "undoDays", label: t("del.days") },
      ),
    ),
    outcome(),
    list === null
      ? h("p", { class: "muted empty-line", text: t("common.loading") })
      : kept.length
        ? h("ul", { class: "del-list" }, ...shown.map(deleteRow))
        : h("p", { class: "muted empty-line", text: t("del.none") }),
    kept.length > FEW
      ? button(all ? t("del.showFew") : t("del.showAll", { n: fmtNum(kept.length) }), {
          kind: "subtle",
          small: true,
          fk: "del:all",
          onClick: () => {
            all = !all;
            rerender("gecmis");
          },
        })
      : null,
  );
}
