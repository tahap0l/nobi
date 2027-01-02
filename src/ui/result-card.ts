// What came of a turn, on its session's page: how sure anybody can be of it, which files are others now and the way
// back for each, and the project's own checks at a press. What it says is worked out in core/result.ts.

import { IslandBridge, type Anchor } from "../core/bridge";
import { foldersOf, isFresh, isOwnFresh, ownOf, verdictOf, type Counts, type Ran, type TurnFile, type TurnResult, type Verdict } from "../core/result";
import { handText } from "../core/handoff";
import { leftOf } from "../core/left";
import { entriesOf, treeAt, type Entry } from "../core/race";
import { SCHEMA_FILE, turnNotes } from "../core/review";
import { State, type Session } from "../core/state";
import { raceAt } from "../island/races";
import { addCheck, bring, giveBack, givePartBack, hasResult, lookAtOnce, lookAtResult, removeCheck, runChecks, stopChecks } from "../island/results";
import { fmtNum } from "../i18n/core";
import { t } from "../i18n/island";
import { h, icon, refocus } from "./dom";
import { diffView } from "./interactive";
import { revealed } from "./island-reveal";
import { noteDown } from "./project-notes";
import { agentName } from "./tell";

const UNDO = "M3 7v6h6M21 17a9 9 0 0 0-15-6.7L3 13";
const AGAIN = "M21 7v6h-6M3 17a9 9 0 0 1 15-6.7l3 2.7";
const OUT = "M8 16L17 7M9.5 7H17v7.5";
const PLAY = "M7 4.5v15l12-7.5z";
const STOP = "M6 6h12v12H6z";
const CLOSE = "M6 6l12 12M18 6L6 18";
const CHEVRON = "M9 6l6 6-6 6";
const NOTE = "M6 3.5h9l4 4V20.5H6zM15 3.5v4h4M9 12h7M9 15.5h5";
const FORK = "M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9";

/** Files shown before the rest is asked for. */
const FEW = 4;
/** How long the question on a button stands. */
const SURE_MS = 3_000;

const MARKS: Record<Verdict, string> = {
  verified: "M5 12.5l4.5 4.5L19 7.5",
  partly: "M5 12.5l4.5 4.5L19 7.5",
  failed: CLOSE,
  waiting: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  stale: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  untested: "M6 12h12",
  said: "M6 12h12",
};

/** "14 passed, 2 skipped". */
export function countsText(counts: Counts): string {
  const parts = [
    counts.failed ? t("res.nFailed", { n: counts.failed }) : null,
    counts.passed ? t("res.nPassed", { n: counts.passed }) : null,
    counts.skipped ? t("res.nSkipped", { n: counts.skipped }) : null,
  ].filter(Boolean);
  return parts.join(", ") || t("res.empty");
}

const asCounts = ([passed, failed, skipped]: NonNullable<Ran["counts"]>): Counts => ({ passed, failed, skipped });

function outcomeText(outcome: Ran["outcome"] | "unknown", counts: Counts | null): string {
  if (counts && outcome !== "stopped" && outcome !== "late") return countsText(counts);
  return t(`res.o.${outcome}`);
}

/** What the word on the badge rests on, in a line; "" where the word says it all. */
export function reasonOf(r: TurnResult, agent: string): string {
  const verdict = verdictOf(r);
  if (r.running) return r.running.line;
  const said = (ran: Ran) => `${ran.line}: ${outcomeText(ran.outcome, ran.counts && asCounts(ran.counts))}`;
  const own = ownOf(r);
  const ownSaid = own && own.outcome !== "unknown" ? `${agent} · ${own.command}: ${outcomeText(own.outcome, own.counts)}` : "";
  const since = r.now?.files ? t("res.since", { n: r.now.files }) : "";
  if (verdict === "stale") {
    const last = r.ran.filter((ran) => ran.outcome === "passed" || ran.outcome === "failed").pop();
    return [last ? said(last) : ownSaid, since].filter(Boolean).join(" · ");
  }
  if (verdict === "untested") {
    const last = r.ran[r.ran.length - 1];
    return last ? said(last) : own?.outcome === "empty" ? ownSaid : "";
  }
  if (verdict === "said") return "";
  const fresh = r.ran.filter((ran) => isFresh(r, ran));
  const shown = verdict === "failed" ? fresh.filter((ran) => ran.outcome === "failed") : fresh;
  return shown.length ? shown.map(said).join(" · ") : ownSaid;
}

const lastPart = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** What another agent is told, if it goes on with this. */
export function handOver(s: Session): string {
  const r = s.result;
  const own = agentName(s);
  const verdict = r ? verdictOf(r) : "said";
  return handText({
    agent: own, prompt: s.prompt, answer: s.traps.length ? null : s.answer?.text ?? null, result: r,
    tests: r && (verdict === "verified" || verdict === "partly" || verdict === "failed" || verdict === "stale") ? reasonOf(r, own) : r && verdict === "untested" ? t("res.v.untested") : "",
    running: leftOf(s).map((left) => left.command),
  }, {
    began: (agent) => t("hand.began", { agent }), files: (n) => t("hand.files", { n }), more: (n) => t("hand.more", { n }),
    created: t("ch.new"), gone: t("ch.gone"), tests: t("hand.tests"), running: t("hand.running"), said: (agent) => t("hand.said", { agent }),
  });
}

export interface ResultCard {
  el: HTMLElement;
  /** Draws what came of the session's last turn; false when there is nothing to show. */
  sync(s: Session): boolean;
  tick(): void;
}

/** `clock`: how long something has been going on, in the page's words. `goOn`: another agent is to go on with the session's work. `show`: that session's page. */
export function buildResultCard(clock: (ms: number) => string, goOn: (s: Session) => void = () => {}, show: (id: string) => void = () => {}): ResultCard {
  const badgeText = h("span");
  const badgeMark = h("span", { class: "res-mark", "aria-hidden": "true" });
  const badge = h("span", { class: "res-badge" }, badgeMark, badgeText);
  const runText = h("span");
  const runMark = h("span", { class: "res-run-mark", "aria-hidden": "true" });
  const run = h("button", { class: "btn btn-small res-run", type: "button" }, runMark, runText);
  const why = h("p", { class: "res-why" });
  const refused = h("p", { class: "res-refused", role: "status", hidden: true });
  const output = h("pre", { class: "res-output", tabindex: "0", hidden: true });
  const notes = h("div", { class: "res-notes" });
  const list = h("div", { class: "res-files" });

  // ── Which checks the project has ──
  const chips = h("div", { class: "res-chips" });
  const other = h("input", { class: "res-line", type: "text", "data-typing": "", spellcheck: "false", autocomplete: "off", placeholder: t("res.linePlace"), "aria-label": t("res.linePlace") });
  const addBtn = h("button", { class: "btn btn-small btn-ghost", type: "submit", text: t("res.add") });
  const form = h("form", { class: "res-form", "data-typing": "" }, other, addBtn);
  const chooser = h("div", { class: "res-chooser", hidden: true }, chips, form);

  const detailsBtn = h("button", { class: "res-fold", type: "button", "aria-expanded": "false" }, icon(CHEVRON, 11), h("span", { text: t("res.details") }));
  const details = h("dl", { class: "res-details", hidden: true });
  const others = h("div", { class: "res-race" });
  const brings = h("button", { class: "res-fold", type: "button", hidden: true });
  brings.addEventListener("click", () => {
    const s = session;
    if (!s) return;
    void bring(s).then((given) => {
      if (session !== s) return;
      const n = given?.done.length ?? 0;
      word = [n ? `said ${t(s.result?.brought ? "tree.brought" : "tree.gone", { n })}` : "", given?.left.length ? `left ${given.left.map(lastPart).join(", ")}` : ""].filter(Boolean).join("\n") || null;
      again();
    });
  });
  const notesBtn = h("button", { class: "res-fold", type: "button", hidden: true, title: t("pn.add"), "aria-label": t("pn.add") }, icon(NOTE, 13));
  notesBtn.addEventListener("click", () => {
    const [s, r] = [session, shown];
    if (!s || !r?.turned) return;
    const verdict = verdictOf(r);
    const line = `- ${new Date().toISOString().slice(0, 10)}: ${r.goal.replace(/\s+/g, " ").trim().slice(0, 160)} (${[t(`res.v.${verdict}`), reasonOf(r, agentName(s))].filter(Boolean).join(", ")})`;
    void noteDown(r.turned.root || s.cwd, line).then((ok) => {
      if (session !== s) return;
      word = ok ? `said ${t("pn.added")}` : "press";
      again();
    });
  });
  const onward = h("button", { class: "res-fold res-onward", type: "button" }, h("span", { text: t("hand.go") }), icon(CHEVRON, 11));
  onward.addEventListener("click", () => session && goOn(session));

  const el = h("section", { class: "detail-result", hidden: true, "aria-label": t("res.title") },
    h("div", { class: "res-head", role: "status" }, badge, h("span", { class: "grow" }), run),
    why, refused, output, chooser, notes, list, others, h("div", { class: "res-foot" }, detailsBtn, h("span", { class: "grow" }), notesBtn, brings, onward), details);

  let session: Session | null = null;
  let shown: TurnResult | null = null;
  let key = "";
  let all = false;
  let choosing = false;
  let word: string | null = null;
  let says = false;
  let sureUntil = 0;
  const open = new Set<string>();
  const again = () => {
    key = "";
    if (session) sync(session);
  };
  const place = (b: HTMLElement): Anchor => {
    const r = b.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };

  run.addEventListener("click", () => {
    const s = session;
    const r = shown;
    if (!s || !r) return;
    if (r.running) return stopChecks(s);
    if (!r.checks?.checks.length) {
      choosing = !choosing;
      again();
      if (choosing) ((chips.children[0] as HTMLElement | undefined) ?? other).focus({ preventScroll: true });
      return;
    }
    word = null;
    says = false;
    void runChecks(s, place(run)).then((refusal) => {
      if (session !== s) return;
      word = refusal;
      again();
    });
  });
  const pick = (line: string) => {
    const s = session;
    if (!s || !line.trim()) return;
    void addCheck(s, line.trim()).then((refusal) => {
      if (session !== s) return;
      word = refusal;
      if (!refusal) {
        other.value = "";
        choosing = false;
      }
      again();
    });
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    pick(other.value);
  });
  detailsBtn.addEventListener("click", () => {
    details.hidden = !details.hidden;
    detailsBtn.setAttribute("aria-expanded", String(!details.hidden));
    again();
  });
  el.addEventListener("pointerenter", () => session && lookAtOnce(session));
  why.addEventListener("click", () => {
    says = !says;
    again();
  });

  const chip = (label: string, title: string, onclick: () => void, mark?: string) =>
    h("button", { class: `res-chip${mark ? " is-on" : ""}`, type: "button", title, "data-key": label, onclick }, h("span", { text: label }), mark ? icon(mark, 10) : null);

  const paintChooser = (r: TurnResult) => {
    const checks = r.checks?.checks ?? [];
    chooser.hidden = !choosing;
    if (!choosing) return;
    refocus(chips, [
      ...checks.map((check) => chip(check.line, t("res.remove"), () => session && void removeCheck(session, check.id), CLOSE)),
      ...(r.checks?.offers ?? []).map((line) => chip(line, t("res.add"), () => pick(line))),
    ]);
  };

  const fileRow = (s: Session, r: TurnResult, file: TurnFile): HTMLElement[] => {
    const given = r.given.has(file.file);
    const isOpen = open.has(file.file);
    const folder = file.file.slice(0, -lastPart(file.file).length);
    const row = h("button", { class: `change-row${isOpen ? " open" : ""}${given ? " is-given" : ""}`, type: "button", title: file.file, "data-key": file.file, "aria-expanded": String(isOpen) },
      h("span", { class: "change-file" }, folder ? h("span", { class: "res-folder" }, revealed(folder)) : null, revealed(lastPart(file.file))),
      file.gone ? h("span", { class: "change-new", text: t("ch.gone") }) : file.created ? h("span", { class: "change-new", text: t("ch.new") }) : null,
      h("span", { class: "grow" }),
      file.added ? h("span", { class: "change-add", text: `+${file.added}` }) : null,
      file.removed ? h("span", { class: "change-del", text: `\u2212${file.removed}` }) : null);
    row.addEventListener("click", () => {
      if (!open.delete(file.file)) open.add(file.file);
      again();
    });
    const name = lastPart(file.file);
    const button = (label: string, path: string, act: string, onclick: () => void) =>
      h("button", { class: "change-open", type: "button", title: label, "aria-label": `${label}: ${name}`, "data-key": `${act} ${file.file}`, onclick }, icon(path, 13));
    const back = file.back
      ? button(t(given ? "res.again" : "undo.take"), given ? AGAIN : UNDO, "back", () => void giveBack(s, [file.file], given).then(tellLeft))
      : h("span", { class: "change-open", "aria-hidden": "true" });
    const slash = r.turned!.root.includes("\\") ? "\\" : "/";
    const show = button(t("ch.openFile"), OUT, "open", () => void IslandBridge.openChangedFile(`${r.turned!.root}${slash}${file.file.replaceAll("/", slash)}`));
    return [h("div", { class: "change-line" }, row, back, show), ...(isOpen && (file.diff || file.cut) ? [partsOf(s, r, file) ?? diffView(file)] : [])];
  };
  /** Its diff, each part with a way back of its own; null where the file goes back as a whole or not at all. */
  const partsOf = (s: Session, r: TurnResult, file: TurnFile): HTMLElement | null => {
    const parts = file.diff.split(/\n(?=@@ )/);
    if (parts.length < 2 || !file.back || file.cut || file.created || file.gone || r.given.has(file.file)) return null;
    return h("div", { class: "res-parts" }, ...parts.map((diff, n) => {
      const given = !!r.parts.get(file.file)?.has(n);
      const label = t(given ? "res.partAgain" : "res.partBack");
      const back = h("button", { class: "change-open", type: "button", title: label, "aria-label": `${label}: ${lastPart(file.file)} ${n + 1}/${parts.length}`, "data-key": `part ${n} ${file.file}` }, icon(given ? AGAIN : UNDO, 13));
      back.addEventListener("click", () => void givePartBack(s, file.file, n, given).then((done) => tellLeft(done ? [] : [file.file])));
      return h("div", { class: `res-part${given ? " is-given" : ""}` }, diffView({ diff: diff.replace(/\n$/, ""), cut: false }), back);
    }));
  };
  const tellLeft = (left: string[]) => {
    word = left.length ? `left ${left.map(lastPart).join(", ")}` : null;
    again();
  };

  const paintFiles = (s: Session, r: TurnResult) => {
    const { files, more } = r.turned!;
    const rows = files.slice(0, all ? files.length : FEW).flatMap((file) => fileRow(s, r, file));
    const rest = files.length + more - FEW;
    const can = files.filter((file) => file.back && !r.given.has(file.file)).map((file) => file.file);
    const sure = performance.now() < sureUntil;
    const allBack = can.length > 1
      ? h("button", { class: `res-all${sure ? " is-sure" : ""}`, type: "button", "data-key": "all", text: t(sure ? "res.sure" : "res.allBack") })
      : null;
    allBack?.addEventListener("click", () => {
      if (performance.now() >= sureUntil) {
        sureUntil = performance.now() + SURE_MS;
        window.setTimeout(again, SURE_MS + 20);
        return again();
      }
      sureUntil = 0;
      void giveBack(s, can, false).then(tellLeft);
    });
    refocus(list, files.length + more
      ? [
          h("div", { class: "res-files-head" }, h("span", { class: "detail-sub", text: t("ch.title", { n: files.length + more }) }), h("span", { class: "grow" }), allBack),
          h("div", { class: "changes" }, ...rows),
          ...(rest > 0 ? [h("button", { class: "res-fold", type: "button", "data-key": "more", "aria-expanded": String(all), onclick: () => { all = !all; again(); } }, icon(CHEVRON, 11), h("span", { text: all ? t("res.fewer") : t("res.more", { n: rest }) }))] : []),
        ]
      : []);
  };

  const paintNotes = (r: TurnResult) => {
    const rows: HTMLElement[] = [];
    const note = (path: string, text: string, detail = "", tip = "") => rows.push(h("div", { class: "res-note", title: tip || detail || text },
      icon(path, 13), h("span", { class: "res-note-text" }, revealed(text)), detail ? h("span", { class: "review-file" }, revealed(detail)) : null));
    for (const other of r.clashes?.others ?? []) {
      if (!other.files.length) continue;
      const [first, ...more] = other.files.map(lastPart);
      note(FORK, t("res.clash", { tree: other.branch || lastPart(other.root.replaceAll("\\", "/")) }), more.length ? `${first} +${more.length}` : first, other.files.join("\n"));
    }
    for (const other of r.clashes?.others ?? []) {
      // Lines that go together may still not mean the same.
      const same = other.both.filter((file) => SCHEMA_FILE.test(file));
      if (same.length) note(FORK, t("res.bothSchema", { tree: other.branch || lastPart(other.root.replaceAll("\\", "/")) }), lastPart(same[0]), same.join("\n"));
    }
    if (r.outside.length) {
      const [first, ...more] = r.outside.map(lastPart);
      note(MARKS.failed, t("res.outside"), more.length ? `${first} +${more.length}` : first, r.outside.join("\n"));
    }
    const { turned } = r;
    if (turned!.shared) note(FORK, t("res.shared"));
    if (r.proof.start === "late" && turned!.print) note(MARKS.stale, t("res.late"));
    if (turned!.missed) note(MARKS.said, t("res.missed", { n: turned!.missed }));
    notes.replaceChildren(...rows);
  };

  const paintDetails = (s: Session, r: TurnResult) => {
    if (details.hidden) return;
    const unknown = () => h("span", { class: "res-unknown", text: t("res.unknown") });
    const row = (name: string, value: string | HTMLElement | null) => [h("dt", { text: name }), h("dd", {}, value === null ? unknown() : value)];
    const runs = (kind: string) => r.proof.runs.filter((one) => one.kind === kind);
    const lines = (kind: "test" | "build" | "lint") => {
      const its = runs(kind);
      if (!its.length) return r.proof.untold || r.proof.start === "none" ? null : t("res.none");
      return its.map((one) => `${one.command}: ${outcomeText(one.outcome, one.counts)}${one.outcome !== "unknown" && !isOwnFresh(r, one) ? ` (${t("res.v.stale")})` : ""}`).join("\n");
    };
    const now = s.usage?.costUsd ?? null;
    const cost = r.costFrom !== null && now !== null && now >= r.costFrom ? `≈ $${fmtNum(now - r.costFrom, 2)}` : null;
    const commands = [t("res.nCommands", { n: r.proof.commands }), r.proof.failed ? t("res.nFailed", { n: r.proof.failed }) : null].filter(Boolean).join(", ");
    const holds = [r.turned!.print?.slice(0, 8), ...(r.checks?.checks ?? []).map((check) => check.line)].filter(Boolean).join(" · ");
    details.replaceChildren(
      ...row(t("res.d.agent"), [agentName(s), r.model].filter(Boolean).join(" · ")),
      ...row(t("res.d.took"), r.ms === null ? null : clock(r.ms)),
      ...row(t("res.d.cost"), cost),
      ...row(t("res.d.commands"), commands),
      ...row(t("res.d.tests"), lines("test")),
      ...row(t("res.d.build"), lines("build")),
      ...(runs("lint").length ? row(t("res.d.lint"), lines("lint")) : []),
      ...(r.turned!.files.length ? row(t("res.d.folders"), foldersOf(r.turned!.files).map((at) => (at === "." ? "./" : at)).join(", ")) : []),
      ...(s.sources.length ? row(t("res.d.read"), s.sources.map((source) => source.name).join(", ")) : []),
      ...row(t("res.d.holds"), r.turned!.print ? holds : null),
    );
  };

  /** Whoever else has the same task: a line each, in the order they were asked, and no word on who is better. */
  let raced = "";
  const paintRace = (s: Session, r: TurnResult) => {
    const race = raceAt(r.turned!.root);
    const all = race ? entriesOf(race, State.sessions, (one) => turnNotes(one.turned!)) : [];
    // What stands there of the others is to be so now, too.
    for (const { id } of all) {
      const other = id && id !== s.id ? State.session(id) : undefined;
      if (other) lookAtResult(other);
    }
    const next = JSON.stringify([s.id, all]);
    if (next === raced) return;
    raced = next;
    const proof = (label: string, it: Entry["own"]) => h("span", { class: `race-proof${it ? (it.passed ? " is-good" : " is-bad") : ""}`, text: `${label}: ${it ? (it.counts ? countsText(it.counts) : t(it.passed ? "res.o.passed" : "res.o.failed")) : "\u2013"}` });
    refocus(others, all.length ? [
      h("div", { class: "detail-sub", text: t("race.title") }),
      ...all.map((it) => {
        const own = it.id === s.id;
        const more = [
          it.packages ? t("race.packages", { n: it.packages }) : "", it.notes ? t("race.notes", { n: it.notes }) : "",
          it.ms === null ? "" : clock(it.ms), it.cost === null ? "" : `\u2248 $${fmtNum(it.cost, 2)}`,
        ].filter(Boolean).join(" · ");
        return h("button", { class: `race-row${own ? " is-own" : ""}`, type: "button", disabled: !it.id || own, "data-key": it.tree, title: it.folders.join("\n"), "aria-current": own ? "true" : undefined, onclick: () => it.id && show(it.id) },
          h("span", { class: "race-head" }, h("strong", { text: it.agent }), h("span", { class: `race-verdict is-${it.verdict ?? "none"}`, text: it.verdict ? t(`res.v.${it.verdict}`) : t(it.id ? "race.works" : "race.waits") }), h("span", { class: "grow" }),
            it.files ? h("span", { text: t("turn.files", { n: it.files }) }) : null, it.added ? h("span", { class: "change-add", text: `+${it.added}` }) : null, it.removed ? h("span", { class: "change-del", text: `\u2212${it.removed}` }) : null),
          it.verdict ? h("span", { class: "race-more" }, proof(t("race.check"), it.checked), proof(t("race.own"), it.own), h("span", { class: "grow" }), more ? h("span", { text: more }) : null) : null);
      }),
    ] : []);
  };

  function sync(s: Session): boolean {
    if (session !== s || shown !== s.result) {
      if (session !== s) details.hidden = true;
      detailsBtn.setAttribute("aria-expanded", String(!details.hidden));
      [session, shown, key, all, choosing, word, says, sureUntil] = [s, s.result, "", false, false, null, false, 0];
      open.clear();
    }
    const r = s.result;
    const is = hasResult(s) && !!r;
    el.hidden = !is;
    if (!is) return false;
    lookAtResult(s);
    const next = JSON.stringify([r.turned, r.now, r.checks, r.ran, r.running, [...r.given], [...r.parts].map(([file, parts]) => [file, ...parts]), r.brought, r.clashes, r.proof, s.usage?.costUsd, all, choosing, word, says, [...open], details.hidden, performance.now() < sureUntil]);
    paintRace(s, r);
    if (next === key) return true;
    key = next;

    const verdict = verdictOf(r);
    el.dataset.verdict = verdict;
    badgeText.textContent = t(`res.v.${verdict}`);
    badgeMark.replaceChildren(icon(MARKS[verdict], 12));
    const reason = reasonOf(r, agentName(s));
    why.hidden = !reason;
    why.replaceChildren(revealed(reason));
    const has = !!r.checks?.checks.length;
    // Nothing to check it by, and nothing it could be checked by where nobody knows the content.
    run.hidden = !r.running && (!r.checks || !r.turned!.print);
    run.classList.toggle("btn-ghost", !has && !r.running);
    runText.textContent = t(r.running ? "stop.one" : has ? "res.run" : "res.choose");
    runMark.replaceChildren(icon(r.running ? STOP : PLAY, 11));
    runMark.hidden = !r.running && !has;
    run.title = has ? r.checks!.checks.map((check) => check.line).join("\n") : "";
    refused.hidden = !word;
    if (word) {
      const known = ["line", "shell", "program", "project", "many", "orders", "terminal_only"].includes(word);
      refused.textContent = /^(?:left|said) /.test(word)
        ? word.split("\n").map((line) => (line.startsWith("left ") ? t("res.left", { name: line.slice(5) }) : line.slice(5))).join(" · ")
        : t(`res.w.${known ? word : "press"}` as "res.w.press");
      refused.classList.toggle("is-fine", word.startsWith("said ") && !word.includes("\nleft "));
    }
    const failed = r.ran.filter((ran) => ran.said && ran.outcome !== "passed").pop();
    why.classList.toggle("has-output", !!failed);
    why.title = failed ? t("res.output") : reason;
    output.hidden = !failed || !(says || (verdict === "failed" && isFresh(r, failed)));
    if (!output.hidden) {
      output.replaceChildren(revealed(failed!.said));
      // What went wrong stands at the end.
      output.scrollTop = output.scrollHeight;
    }
    paintChooser(r);
    paintNotes(r);
    paintFiles(s, r);
    paintDetails(s, r);
    notesBtn.hidden = !r.goal || !State.settings.projectNotes;
    // Only from a worktree there is somewhere to bring it.
    brings.hidden = !treeAt(r.turned!.root) || !r.turned!.print;
    if (!brings.hidden) {
      brings.textContent = t(r.brought ? "tree.back" : "tree.bring");
      brings.title = t("tree.bringTitle");
    }
    return true;
  }

  return {
    el,
    sync,
    tick() {
      const at = shown?.running?.at;
      if (at) why.textContent = `${shown!.running!.line} · ${clock(Date.now() - at)}`;
    },
  };
}
