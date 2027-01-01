// The way from a finished turn to a tidy desk, on its session's page: a track of four stations, each of which opens in
// its place. What is done has its mark, and what comes next is the button. core/finish.ts says which that is, and
// island/finish.ts has it done.

import { IslandBridge, type Anchor } from "../core/bridge";
import { pullOf, type Mark, type PullCheck, type Sorry, type Stand, type Station, type Step } from "../core/finish";
import { State, type FlashTone, type Session } from "../core/state";
import { lookAtFinish, placeOf, standOf, stationsOf, tidy, type Came } from "../island/finish";
import { t } from "../i18n/island";
import { h, icon, refocus } from "./dom";
import { buildCommit } from "./finish-commit";
import { buildPull } from "./finish-pull";
import { BY_OTHERS, button, CLOSE, OUT, SAYS_MORE, sentence, type Desk, type Panel } from "./finish-desk";
import { revealed } from "./island-reveal";
import { canTell } from "./tell";
import { buildWorktree } from "./worktree";

const TICK = "M5 12.5l4.5 4.5L19 7.5";
const DASH = "M7 12h10";
/** After a step the next button may stand where the last one was: a second press isn't meant for it. */
const SETTLES_MS = 450;
/** What is done sooner needs no way to stop it. */
const SOON_MS = 1_200;

const SIGNS: Record<PullCheck["is"], string> = { failed: CLOSE, running: "", passed: TICK, skipped: DASH };
const IS = { failed: "res.o.failed", running: "fin.runs", passed: "res.o.passed", skipped: "fin.skipped" } as const;

export interface FinishActions {
  focusSession(id: string): void;
  /** A word to the user about what they have done, read wherever the island is. */
  says(text: string, tone: FlashTone): void;
}

export interface FinishCard {
  el: HTMLElement;
  /** Draws where the session's work stands. */
  sync(s: Session): void;
  tick(): void;
  /** The session's worktree is given back in here. */
  readonly tidies: boolean;
}

/** `seen`: a part has opened and wants to be read. */
export function buildFinish(actions: FinishActions, seen: () => void = () => {}): FinishCard {
  const track = h("div", { class: "fin-track" });
  const sorry = h("p", { class: "res-refused", role: "status", hidden: true });
  const output = h("pre", { class: "res-output", tabindex: "0", hidden: true });
  const stop = button(t("stop.one"));

  let session: Session | null = null;
  let stand: Stand | null = null;
  let open: Step | null = null;
  let said: Sorry | string | null = null;
  let running: Step | null = null;
  let [settled, began] = [0, 0];
  let drawn = "";

  const desk: Desk = {
    get busy() {
      return running !== null || !!stand?.running;
    },
    get held() {
      return typeof said === "object" && !!said && BY_OTHERS.has(said.why);
    },
    again: () => State.notify(),
    say(what) {
      said = what;
      State.notify();
    },
    shut: () => opens(null),
    async press<T>(from: HTMLElement, did: string, does: (anchor: Anchor) => Promise<Came<T>>): Promise<T | null> {
      const s = session;
      if (!s || desk.busy || performance.now() < settled) return null;
      const { left, top, width, height } = from.getBoundingClientRect();
      [running, said, began] = [open, null, performance.now()];
      State.notify();
      window.setTimeout(() => State.notify(), SOON_MS + 20);
      const came = await does({ x: left, y: top, w: width, h: height });
      [running, settled] = [null, performance.now() + SETTLES_MS];
      // Somebody reads another session's page by now.
      if (session === s) said = "sorry" in came ? came.sorry : null;
      const reads = State.mode === "expanded" && State.view === "session" && State.detailId === s.id;
      if (!reads) actions.says("sorry" in came ? `✗ ${s.name} · ${sentence(came.sorry)}` : `✓ ${s.name} · ${did}`, "sorry" in came ? "error" : "ok");
      State.notify();
      return "done" in came ? came.done : null;
    },
    toTerminal(line) {
      const s = session;
      if (!s) return;
      if (!line) return desk.say(t("as.failed"));
      void navigator.clipboard.writeText(line).then(() => {
        desk.say(t("sd.copied"));
        if (s.parents.length) actions.focusSession(s.id);
      }, () => desk.say(t("as.failed")));
    },
    toAgent(text) {
      if (!session) return;
      session.draft = text;
      State.notify();
    },
  };

  const checks = buildChecks(desk);
  const away = buildTidy(desk);
  const panels: Record<Step, Panel> = { commit: buildCommit(desk), pull: buildPull(desk), checks, tidy: away };
  const el = h("section", { class: "detail-finish", hidden: true, "aria-label": t("fin.title") },
    h("div", { class: "fin-head" }, track, stop), sorry, output, ...Object.values(panels).map((panel) => panel.el));
  stop.addEventListener("click", () => session && void IslandBridge.finishStop(placeOf(session)));
  // Esc puts the open part away before it leaves the page. A field has its own use for it.
  el.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !open || (e.target as Element | null)?.closest?.("input[type=text], textarea")) return;
    e.preventDefault();
    opens(null);
  });

  function opens(step: Step | null) {
    const [was, s] = [open, session];
    open = step;
    said = null;
    for (const [name, panel] of Object.entries(panels)) panel.el.hidden = name !== step;
    if (was && was !== step && s) panels[was].shuts(s);
    if (step && s && stand) {
      panels[step].opens(s, stand);
      seen();
    }
    State.notify();
  }

  const names: Record<Step, string> = { commit: t("fin.commit"), pull: t("fin.pull"), checks: t("fin.checks"), tidy: t("fin.tidy") };
  const signOf = (mark: Mark) => h("span", { class: "fin-mark", "aria-hidden": "true" }, mark === "done" ? icon(TICK, 10) : mark === "failed" ? icon(CLOSE, 10) : null);
  const paintTrack = (stations: Station[]) => {
    const pull = stand && pullOf(stand);
    refocus(track, stations.flatMap(({ step, mark }, n) => {
      const now: Mark = running === step || (stand?.running && mark === "next") ? "runs" : mark;
      const word = step === "pull" && pull ? `${names.pull} #${pull.number}` : names[step];
      const stop = h("button", { class: `fin-step is-${now}`, type: "button", disabled: mark === "later", "data-key": step, "aria-expanded": mark === "later" ? undefined : String(open === step), "aria-current": now === "next" ? "step" : undefined },
        signOf(now), h("span", { text: word }));
      stop.addEventListener("click", () => opens(open === step ? null : step));
      return n ? [h("span", { class: `fin-line${stations[n - 1].mark === "done" ? " is-done" : ""}`, "aria-hidden": "true" }), stop] : [stop];
    }));
  };

  return {
    el,
    get tidies() {
      return !!stand?.merged && stand.tree === "nobi";
    },
    sync(s) {
      if (session !== s) {
        opens(null);
        [session, said, drawn] = [s, null, ""];
      }
      lookAtFinish(s);
      stand = standOf(s);
      const stations = stationsOf(s);
      // Something else is at work in the folder, or there is nothing to do there any more.
      if (open && !away.says && !stations.some(({ step, mark }) => step === open && mark !== "later")) opens(null);
      const shown = stations.length > 0 || (open === "tidy" && away.says);
      el.hidden = !shown;
      if (!shown) return;
      const next = JSON.stringify([stations, open, running, stand?.running, stand && pullOf(stand)?.number]);
      if (next !== drawn) {
        drawn = next;
        paintTrack(stations);
      }
      stop.hidden = !desk.busy || (running !== null && performance.now() - began < SOON_MS);
      const words = typeof said === "object" && said ? sentence(said) : said ?? "";
      sorry.hidden = !words;
      if (sorry.textContent !== words) sorry.replaceChildren(revealed(words));
      sorry.classList.toggle("is-fine", typeof said === "string" && said === t("sd.copied"));
      const more = typeof said === "object" && said && SAYS_MORE.has(said.why) ? said.said.trim() : "";
      if (output.hidden === !!more) output.hidden = !more;
      if (more && output.textContent !== more) {
        output.replaceChildren(revealed(more));
        // What went wrong stands at the end.
        output.scrollTop = output.scrollHeight;
      }
      if (open && stand) panels[open].sync(s, stand);
    },
    tick() {
      if (session && !el.hidden) lookAtFinish(session);
    },
  };
}

/** The checks of the pull request, those that failed first: each leads to its page, and one that failed to the agent, too. */
function buildChecks(desk: Desk): Panel {
  const el = h("div", { class: "fin-panel fin-checks", hidden: true });
  let drawn = "";
  const toAgent = async (s: Session, number: number, check: PullCheck) => {
    const url = check.url ? await IslandBridge.finishAddress(placeOf(s), check.name) : null;
    desk.toAgent([t("fin.askCheck", { name: check.name, n: number }), url].filter(Boolean).join("\n"));
  };
  return {
    el,
    opens() {},
    shuts() {},
    sync(s, stand) {
      const pull = pullOf(stand);
      const next = JSON.stringify([s.id, pull, canTell(s)]);
      if (next === drawn) return;
      drawn = next;
      refocus(el, (pull?.checks ?? []).map((check) => {
        const name = h("span", { class: "fin-name" }, revealed(check.name));
        const tell = check.is === "failed" && canTell(s) ? h("button", { class: "res-fold", type: "button", "data-key": `tell ${check.name}`, text: t("fin.toAgent"), onclick: () => void toAgent(s, pull!.number, check) }) : null;
        const page = check.url
          ? h("button", { class: "change-open", type: "button", title: t("fin.page"), "aria-label": `${t("fin.page")}: ${check.name}`, "data-key": `page ${check.name}`, onclick: () => void IslandBridge.finishPage(placeOf(s), "check", check.name) }, icon(OUT, 13))
          : null;
        return h("div", { class: `fin-check is-${check.is}`, title: t(IS[check.is]) },
          h("span", { class: "fin-mark", role: "img", "aria-label": t(IS[check.is]) }, SIGNS[check.is] ? icon(SIGNS[check.is], 10) : null), name, h("span", { class: "grow" }), tell, page);
      }));
    },
  };
}

/** Once it is merged: a worktree of Nobi's goes the way it always does, the project's own folder back to everybody's branch. */
function buildTidy(desk: Desk): Panel & { readonly says: boolean } {
  const line = buildWorktree(() => State.notify(), () => {});
  const goes = h("span", { class: "fin-says" });
  const back = button("", "btn-key");
  const own = h("div", { class: "fin-foot" }, goes, h("span", { class: "grow" }), back);
  const el = h("div", { class: "fin-panel", hidden: true }, line.el, own);
  let session: Session | null = null;
  back.addEventListener("click", () => {
    const s = session;
    if (s) void desk.press(back, t("fin.tidied"), (anchor) => tidy(s, anchor)).then((done) => done && desk.shut());
  });
  return {
    el,
    get says() {
      return line.shown;
    },
    opens(s, stand) {
      if (stand.tree === "nobi") void IslandBridge.worktreeOf(placeOf(s)).then((its) => !el.hidden && line.show(its));
    },
    shuts: () => line.show(null),
    sync(s, stand) {
      session = s;
      own.hidden = stand.tree !== "";
      goes.textContent = t("fin.goes", { branch: stand.branch });
      back.textContent = t("fin.back", { branch: stand.main });
      back.disabled = desk.busy;
    },
  };
}
