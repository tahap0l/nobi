// An agent on the page "Agents": whether it is connected, where it is answered, and one
// button. What few need (the file, the events, taking it out again) is under "Details".
// Claude Code's card (tabs/claude.ts) and those of the others (tabs/ajanlar.ts) are this one.

import { appMark } from "../ui/app-mark";
import { h } from "../ui/dom";
import { cache } from "./data";
import { t, type MsgKey } from "./i18n";
import { icon, type IconName } from "./icons";
import { button, card, notice, pill, stateNotice, type BtnOpts } from "./ui";

/** What the status of every agent says, Claude Code's too. */
export interface Connection {
  installed: boolean;
  /** Entries of an older Nobi, or some are missing. */
  stale: boolean;
  /** The relay the entries run is in place. */
  hookReady: boolean;
  settingsPath: string;
  events: string[];
  /** The agent's file is there but can't be read: the rest says nothing about it. */
  readError?: string | null;
  /** False: a look around this computer didn't find the agent. */
  found?: boolean;
}

/** Where an agent's own questions are answered (hook/src/main.rs `takes_decisions`, `shown_only`): said where it isn't the island. */
export type Answered = "island" | "ownWindow" | "showOnly";

export interface AgentFace {
  /** Its name in addresses (`ajanlar/codex`) and in the keys of its buttons. */
  id: string;
  title: string;
  /** Two letters, for where there is neither a file nor a program of it (ui/app-mark.ts). */
  mark: string;
  loaded: boolean;
  /** Null: it couldn't be read. */
  status: Connection | null;
  answered: Answered;
  /** What was chosen here since isn't in the agent's file yet. */
  differs?: boolean;
  /** Something else took the entries out: what to say about it. */
  lost?: string | null;
  busy: boolean;
  testing: boolean;
  /** The reviewed change: connect or update (true), or disconnect. */
  change: (install: boolean) => void;
  test: () => void;
  reread: () => void;
  /** Shows its file in Explorer or Finder, where Nobi can. */
  show?: () => void;
  /** A setting that stands on the card, opened or not. */
  rows?: (HTMLElement | null)[];
  /** Under "Details", after the file. */
  details?: (HTMLElement | null)[];
  /** What a button came to. */
  news?: (HTMLElement | null)[];
}

/** Agents whose details are open. */
const opened = new Set<string>();

function connectionPill({ loaded, status: s, differs }: AgentFace): HTMLElement {
  if (!loaded) return pill("muted", t("agents.loading"));
  if (!s) return pill("bad", t("genel.glance.unknown"), "warn");
  if (s.readError) return pill("bad", t("agents.statusUnreadable"), "warn");
  if (!s.installed) return pill("muted", t(nowhere(s) ? "agents.pill.nowhere" : "agents.statusMissing"));
  if (!s.hookReady) return pill("bad", t("agents.relayMissing"), "cross");
  if (cache.outOfReach) return pill("bad", t("agents.health.attention"), "warn");
  return s.stale || differs ? pill("warn", t("agents.pill.old"), "warn") : pill("ok", t("agents.statusOwned"), "check");
}

/** What keeps the connection from working, if anything does. */
function troubles({ loaded, status: s, lost }: AgentFace): (HTMLElement | null)[] {
  return [
    lost ? stateNotice("warn", lost) : null,
    loaded && !s ? notice("warn", t("agents.readFailed")) : null,
    s?.readError ? stateNotice("error", t("agents.unreadable"), " ", h("span", { class: "verbatim", text: s.readError })) : null,
    s && !s.hookReady ? stateNotice("error", t("err.relayMissing")) : null,
  ];
}

export const agentMark = ({ id, mark, title }: Pick<AgentFace, "id" | "mark" | "title">) => h("span", { class: "agent-mark", "aria-hidden": "true" }, ...appMark("agents", id, mark, title));

/** Not connected, and nowhere on this computer: a look that found nothing says no more than that. */
export const nowhere = (s: Connection | null) => !!s && !s.installed && !s.readError && s.found === false;

/** Where its questions are answered, where that isn't the island. */
const elsewhereAnswered = ({ answered }: Pick<AgentFace, "answered">) =>
  answered === "island" ? null : ([t(`agents.pill.${answered}`), answered === "showOnly" ? "eye" : "external"] as const);

type Named = Pick<AgentFace, "id" | "mark" | "title" | "answered">;

/** An agent in one line: its name, where it is answered, and what can be done about it. */
export function lineOf(a: Named, ...does: (HTMLElement | null)[]): HTMLElement {
  const where = elsewhereAnswered(a);
  return h(
    "div",
    { class: "row agent-row", "data-fk": a.id },
    agentMark(a),
    h("div", { class: "row-text" }, h("div", { class: "row-label", text: a.title })),
    where ? h("span", { class: "agent-where" }, icon(where[1], 14), where[0]) : null,
    ...does,
  );
}

/** One that isn't connected, with the way to connect it. */
export function agentRow(a: AgentFace, more: HTMLElement | null = null): HTMLElement {
  const connect = button(t("agents.install"), {
    kind: "ghost",
    small: true,
    icon: "download",
    disabled: a.busy || !a.status?.hookReady,
    fk: `agent:${a.id}:install`,
    onClick: () => a.change(true),
  });
  // Among those that aren't here only the names count.
  return lineOf(nowhere(a.status) ? { ...a, answered: "island" } : a, connect, more);
}

export function agentCard(a: AgentFace): HTMLElement {
  const { id, status: s } = a;
  const where = elsewhereAnswered(a);
  const act = (what: string, label: MsgKey, icon: IconName, kind: BtnOpts["kind"], onClick: () => void, off = false) =>
    button(t(label), { kind, icon, small: true, disabled: off, fk: `agent:${id}:${what}`, onClick });
  const cannot = a.busy || !s?.hookReady;
  const test = () => act("health", "claude.btn.health", "pulse", "ghost", a.test, cannot || a.testing);
  const update = (kind: BtnOpts["kind"]) => act("update", "agents.update", "reset", kind, () => a.change(true), cannot);

  const old = !!s?.installed && (s.stale || !!a.differs);
  const main =
    !a.loaded ? null
    : !s || s.readError ? act("recheck", "claude.btn.recheck", "reset", "primary", a.reread, a.busy)
    : !s.installed ? act("install", "agents.install", "download", nowhere(s) ? "ghost" : "primary", () => a.change(true), cannot)
    : old ? update("primary")
    : test();

  const more = h(
    "div",
    { class: "agent-more" },
    s ? h("dl", { class: "kv" }, h("dt", { text: t("agents.path") }), h("dd", {}, h("code", { class: "mono path", text: s.settingsPath }), a.show ? button(t("now.show"), { kind: "subtle", small: true, fk: `agent:${id}:show`, onClick: a.show }) : null)) : null,
    ...(a.details ?? []),
    s?.installed
      ? h(
          "div",
          { class: "btn-row" },
          old ? test() : update("ghost"),
          act("remove", "agents.remove", "trash", "subtle", () => a.change(false), a.busy),
        )
      : null,
  );
  const details = button("", { kind: "subtle", small: true, icon: "down", fk: `agent:${id}:more` });
  const words = h("span");
  details.append(words);

  const trouble = troubles(a).filter(Boolean);
  const news = (a.news ?? []).filter(Boolean);
  const rows = (a.rows ?? []).filter(Boolean);
  const el = card(
    {
      title: a.title,
      icon: agentMark(a),
      cls: `agent-card${s?.installed ? " there" : ""}`,
      fk: id,
    },
    h(
      "div",
      { class: "pill-row" },
      connectionPill(a),
      nowhere(s) || !where ? null : pill("muted", ...where),
    ),
    ...rows,
    ...trouble,
    h("div", { class: "btn-row" }, main, h("span", { class: "spacer" }), s ? details : null),
    ...news,
    more,
  );

  // In place, not by a redraw: what was asked for by its key may stand in there.
  const paint = () => {
    const open = opened.has(id);
    more.hidden = !open;
    details.setAttribute("aria-expanded", String(open));
    details.classList.toggle("open", open);
    words.textContent = t(open ? "agents.less" : "agents.more");
    // A card with more to say takes the whole width.
    el.classList.toggle("wide", open || rows.length + trouble.length + news.length > 0);
  };
  details.addEventListener("click", () => {
    if (!opened.delete(id)) opened.add(id);
    paint();
  });
  paint();
  return el;
}
