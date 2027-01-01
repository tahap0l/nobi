// The commit: the files as they lie there now, those of the session ticked, the branch and the message. A press commits
// what stands there and nothing that came since (finish/commit.rs). Nobody writes the message but the user, and whoever
// answers them, when they ask for that.

import { Bridge, IslandBridge, sorryOf, type Answerer } from "../core/bridge";
import { LONGEST_MESSAGE, isTicked, messageFor, type Stand, type Ticked, type Work, type WorkFile } from "../core/finish";
import type { Session } from "../core/state";
import { commit, placeOf, workOf } from "../island/finish";
import { t } from "../i18n/island";
import { h, icon, refocus } from "./dom";
import { branchLine, button, CHEVRON, fit, tick, type Desk, type Panel } from "./finish-desk";
import { diffView } from "./interactive";
import { revealed } from "./island-reveal";
import { canTell } from "./tell";

const TALLEST = 150;
/** Files shown before the rest is asked for; those that need a look come first. */
const FEW = 8;
/** Names in a message to the agent. */
const MOST_TOLD = 40;

/** What the user has taken back of the turn, on the card above: those files aren't what they were shown as. */
const takenBack = (s: Session): string => JSON.stringify([[...(s.result?.given ?? [])], [...(s.result?.parts ?? [])].map(([file, parts]) => [file, ...parts])]);

/** What the user has made of it so far; kept while they look elsewhere. */
interface Wish {
  /** The turn it was begun after. */
  turn: number;
  work: Work | null;
  loads: boolean;
  /** What the user had taken back of the turn as the files were shown. */
  back: string;
  ticks: Map<string, boolean>;
  moreMine: boolean;
  moreOthers: boolean;
  message: string;
  /** The user has had their hands on it. */
  own: boolean;
  /** "": the one that is proposed. */
  branch: string;
  stays: boolean;
}

export function buildCommit(desk: Desk): Panel {
  const wishes = new WeakMap<Session, Wish>();
  const wishOf = (s: Session): Wish => {
    const had = wishes.get(s);
    if (had?.turn === s.turn.at) return had;
    const wish: Wish = {
      turn: s.turn.at, work: null, loads: false, back: "", ticks: new Map(), moreMine: true, moreOthers: false, branch: "", stays: false,
      own: !!had?.own, message: had?.own ? had.message : messageFor(s.prompt, s.answer?.line ?? "", s.traps.length > 0),
    };
    wishes.set(s, wish);
    return wish;
  };

  const branch = branchLine(
    (name) => { if (session) wishOf(session).branch = name; paintFoot(); },
    (on) => { if (session) wishOf(session).stays = on; desk.again(); },
  );
  const message = h("textarea", {
    class: "res-line fin-text", rows: 2, maxlength: LONGEST_MESSAGE, "data-typing": "", placeholder: t("fin.message"), "aria-label": t("fin.message"),
  });
  const writes = button(t("fin.write"), "btn-ghost");
  let diff = false;
  const withDiff = tick(t("fin.withDiff"), false, (on) => (diff = on));
  const written = h("div", { class: "fin-write", hidden: true }, writes, withDiff.el);
  const list = h("div", { class: "fin-files" });
  const hooks = h("span", { class: "fin-says" });
  const terminal = button(t("fin.terminal"), "btn-ghost");
  const agent = button(t("fin.byAgent"));
  const does = button("", "btn-key");
  const el = h("div", { class: "fin-panel", hidden: true }, branch.el, message, written, list,
    h("div", { class: "fin-foot" }, hooks, h("span", { class: "grow" }), terminal, agent, does));

  let session: Session | null = null;
  let stand: Stand | null = null;
  let who: Answerer | null = null;
  let othersOpen = false;
  let all = false;
  let drawn = "";
  const open = new Set<string>();

  const isOn = (wish: Wish, file: WorkFile) => wish.ticks.get(file.file) ?? isTicked(file);
  const ticked = (wish: Wish): Ticked => ({
    id: wish.work?.id ?? "", files: (wish.work?.files ?? []).filter((file) => isOn(wish, file)).map((file) => file.file),
    moreMine: !!wish.work?.moreMine && wish.moreMine, moreOthers: !!wish.work?.moreOthers && wish.moreOthers,
  });
  const many = (wish: Wish, its: Ticked) => its.files.length + (its.moreMine ? wish.work!.moreMine : 0) + (its.moreOthers ? wish.work!.moreOthers : 0);
  /** The branch that is made for it; null where it goes on the one the folder stands on. */
  const newBranch = (wish: Wish): string | null => (stand?.propose && !wish.stays ? (wish.branch || stand.propose).trim() : null);

  async function load(s: Session) {
    const wish = wishOf(s);
    if (wish.loads) return;
    [wish.loads, wish.back] = [true, takenBack(s)];
    desk.again();
    const came = await workOf(s);
    wish.loads = false;
    if (session !== s) return;
    wish.work = "done" in came ? came.done : null;
    if ("sorry" in came) desk.say(came.sorry);
    // What stands in its way is said before anybody presses.
    else if (came.done.way.go === "no") desk.say({ why: "orders", said: "", names: came.done.way.what, changed: came.done.way.changed });
    desk.again();
  }

  message.addEventListener("input", () => {
    if (!session) return;
    const wish = wishOf(session);
    [wish.message, wish.own] = [message.value, true];
    fit(message, TALLEST);
    paintFoot();
  });
  writes.addEventListener("click", () => {
    const s = session;
    if (!s) return;
    const wish = wishOf(s);
    writes.disabled = true;
    writes.classList.add("is-busy");
    void IslandBridge.finishWords(s.id, ticked(wish), diff).then((said) => {
      [wish.message, wish.own] = [said, true];
      desk.say(null);
    }, (err) => desk.say(sorryOf(err).text || t("as.failed"))).finally(() => {
      writes.classList.remove("is-busy");
      desk.again();
    });
  });
  does.addEventListener("click", () => {
    const s = session;
    if (!s) return;
    const wish = wishOf(s);
    void desk.press(does, t("fin.committed"), (anchor) => commit(s, ticked(wish), newBranch(wish), wish.message, anchor)).then((made) => {
      // What was shown is used up, either way: the folder stands elsewhere, or it has changed.
      wishes.delete(s);
      if (!made) {
        wishes.set(s, { ...wish, work: null });
        if (session === s && !el.hidden) void load(s);
      } else if (session === s) desk.shut();
    });
  });
  terminal.addEventListener("click", () => {
    const s = session;
    if (!s) return;
    const wish = wishOf(s);
    const its = ticked(wish);
    void (its.moreMine || its.moreOthers ? Promise.resolve(null) : IslandBridge.finishLine(s.cwd, placeOf(s), its.files, newBranch(wish), wish.message)).then(desk.toTerminal);
  });
  agent.addEventListener("click", () => {
    const s = session;
    if (!s) return;
    const wish = wishOf(s);
    const { files } = ticked(wish);
    const told = files.slice(0, MOST_TOLD).join(", ") + (files.length > MOST_TOLD ? ` +${files.length - MOST_TOLD}` : "");
    desk.toAgent(t("fin.askCommit", { files: told, branch: newBranch(wish) ?? stand?.branch ?? "", message: wish.message }));
  });

  const rowOf = (wish: Wish, file: WorkFile): HTMLElement[] => {
    const isOpen = open.has(file.file);
    const cut = file.file.lastIndexOf("/") + 1;
    const box = h("input", { class: "check", type: "checkbox", checked: isOn(wish, file), "aria-label": file.file, "data-key": `tick ${file.file}` });
    box.addEventListener("change", () => {
      wish.ticks.set(file.file, box.checked);
      desk.again();
    });
    const word = (text: string, kind = "") => h("span", { class: `change-new${kind}`, text });
    const show = h("button", { class: `change-row${isOpen ? " open" : ""}`, type: "button", title: file.file, "data-key": file.file, "aria-expanded": String(isOpen) },
      h("span", { class: "change-file" }, cut ? h("span", { class: "res-folder" }, revealed(file.file.slice(0, cut))) : null, revealed(file.file.slice(cut))),
      file.secret ? word(t("fin.secret"), " is-secret") : null,
      file.repo ? word(t("fin.repo")) : null,
      file.gone ? word(t("ch.gone")) : file.created ? word(t("ch.new")) : null,
      file.mine && file.before ? word(t("fin.before"), " is-quiet") : null,
      h("span", { class: "grow" }),
      file.added ? h("span", { class: "change-add", text: `+${file.added}` }) : null,
      file.removed ? h("span", { class: "change-del", text: `\u2212${file.removed}` }) : null);
    show.addEventListener("click", () => {
      if (!open.delete(file.file)) open.add(file.file);
      desk.again();
    });
    return [h("div", { class: "change-line" }, box, show), ...(isOpen && (file.diff || file.cut) ? [diffView(file)] : [])];
  };

  const paintFiles = (wish: Wish) => {
    const { work } = wish;
    const next = JSON.stringify([work?.id, wish.loads, [...wish.ticks], wish.moreMine, wish.moreOthers, othersOpen, all, [...open]]);
    if (next === drawn) return;
    drawn = next;
    list.classList.toggle("is-loading", wish.loads);
    if (!work) return list.replaceChildren();
    const more = (n: number, on: boolean, turns: (on: boolean) => void) => (n ? [tick(t("res.more", { n }), on, turns).el] : []);
    const fold = (key: string, isOpen: boolean, text: string, turns: () => void) => {
      const button = h("button", { class: "res-fold", type: "button", "data-key": key, "aria-expanded": String(isOpen) }, icon(CHEVRON, 11), h("span", { text }));
      button.addEventListener("click", () => {
        turns();
        desk.again();
      });
      return button;
    };
    // What has a key in it, or is another repository, is named before the rest, wherever it comes from.
    const wants = (file: WorkFile) => file.secret || file.repo;
    const first = [...work.files.filter(wants), ...work.files.filter((file) => file.mine && !wants(file))];
    const others = work.files.filter((file) => !file.mine && !wants(file));
    const few = Math.max(FEW, work.files.filter(wants).length);
    const [hidden, rest] = [first.length - few, others.length + work.moreOthers];
    refocus(list, [
      h("div", { class: "changes" }, ...first.slice(0, all ? undefined : few).flatMap((file) => rowOf(wish, file))),
      ...(hidden > 0 ? [fold("all", all, all ? t("res.fewer") : t("res.more", { n: hidden }), () => (all = !all))] : []),
      ...more(work.moreMine, wish.moreMine, (on) => { wish.moreMine = on; desk.again(); }),
      ...(work.missed ? [h("p", { class: "fin-says", text: t("res.missed", { n: work.missed }) })] : []),
      ...(rest ? [fold("others", othersOpen, t("fin.others", { n: rest }), () => (othersOpen = !othersOpen))] : []),
      ...(rest && othersOpen ? [h("div", { class: "changes" }, ...others.flatMap((file) => rowOf(wish, file))), ...more(work.moreOthers, wish.moreOthers, (on) => { wish.moreOthers = on; desk.again(); })] : []),
    ]);
  };

  function paintFoot() {
    if (!session) return;
    const wish = wishOf(session);
    const { work } = wish;
    const n = many(wish, ticked(wish));
    const isHeld = work?.way.go === "no";
    hooks.textContent = work && !isHeld ? work.way.what.join(" · ") : "";
    does.hidden = isHeld;
    terminal.hidden = !isHeld;
    agent.hidden = !isHeld || !canTell(session);
    does.textContent = t("fin.do", { n });
    const isReady = !!work && !wish.loads && n > 0 && !!wish.message.trim() && newBranch(wish) !== "" && (!!stand?.branch || newBranch(wish) !== null);
    for (const one of [does, terminal, agent]) one.disabled = !isReady || desk.busy;
    written.hidden = !who?.agreed;
    writes.disabled = !work || n === 0 || desk.busy || writes.classList.contains("is-busy");
  }

  return {
    el,
    opens(s, its) {
      [session, stand] = [s, its];
      void Bridge.mindWho().then((one) => {
        who = one;
        if (one) writes.title = t("fin.writeTitle", { name: one.name });
        desk.again();
      });
      void load(s);
    },
    shuts(s) {
      const wish = wishes.get(s);
      if (wish) wish.work = null;
      open.clear();
      othersOpen = all = false;
      void IslandBridge.finishClose(s.id);
    },
    sync(s, its) {
      [session, stand] = [s, its];
      const wish = wishOf(s);
      if (wish.work && wish.back !== takenBack(s)) void load(s);
      branch.sync(its.branch, its.propose, its.branch ? its.main : "", wish.stays);
      const name = wish.branch || its.propose;
      if (branch.input.value !== name && document.activeElement !== branch.input) branch.input.value = name;
      if (message.value !== wish.message) {
        message.value = wish.message;
        fit(message, TALLEST);
      }
      paintFiles(wish);
      paintFoot();
    },
  };
}
