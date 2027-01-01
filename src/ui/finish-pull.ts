// The pull request: where it goes, what it says, and two presses, one that sends the branch and one that opens it. What
// stands there is what goes out (finish/push.rs, finish/forge.rs). Where gh can't open it the browser does.

import { IslandBridge } from "../core/bridge";
import { LONGEST_TEXT, LONGEST_TITLE, pullFor, pullOf, type Aim, type Stand } from "../core/finish";
import type { Session } from "../core/state";
import { aimOf, forgetPull, openPull, placeOf, push } from "../island/finish";
import { t } from "../i18n/island";
import { h, icon } from "./dom";
import { branchLine, button, CLOSE, fit, tick, type Desk, type Panel } from "./finish-desk";
import { revealed } from "./island-reveal";
import { canTell } from "./tell";

const TALLEST = 150;
/** Commits named; the rest is a number. */
const MOST_COMMITS = 5;

/** What the user has made of it so far; kept while they look elsewhere. */
interface Wish {
  aim: Aim | null;
  asks: boolean;
  title: string;
  text: string;
  /** The user has had their hands on it. */
  own: boolean;
  draft: boolean;
  /** "": the one that is proposed. */
  branch: string;
}

/** Everybody's branch may go to a server that has nothing yet; there is nothing to ask for then. */
const isFirst = (stand: Stand): boolean => !stand.commits.length && stand.ahead > 0;

export function buildPull(desk: Desk): Panel {
  const wishes = new WeakMap<Session, Wish>();
  const wishOf = (s: Session): Wish => {
    const wish = wishes.get(s) ?? { aim: null, asks: false, title: "", text: "", own: false, draft: true, branch: "" };
    wishes.set(s, wish);
    return wish;
  };

  const branch = branchLine((name) => { if (session) wishOf(session).branch = name; paintFoot(); }, () => {});
  const to = h("span", { class: "fin-to" });
  const commits = h("ul", { class: "fin-commits" });
  const title = h("input", { class: "res-line fin-title", type: "text", maxlength: LONGEST_TITLE, "data-typing": "", autocomplete: "off", placeholder: t("fin.name"), "aria-label": t("fin.name") });
  const text = h("textarea", { class: "res-line fin-text", rows: 3, maxlength: LONGEST_TEXT, "data-typing": "", placeholder: t("fin.text"), "aria-label": t("fin.text") });
  const draft = tick(t("fin.draft"), true, (on) => { if (session) wishOf(session).draft = on; });
  const gh = h("span", { class: "fin-says" });
  const terminal = button(t("fin.terminal"), "btn-ghost");
  const agent = button(t("fin.byAgent"), "btn-ghost");
  const sends = button(t("fin.push"));
  const opens = button(t("fin.open"));
  const byHand = button(t("fin.byHand"));
  // The one there is: what it is called, how it stands, and its page.
  const name = h("span", { class: "fin-name" });
  const state = h("span", { class: "change-new is-quiet" });
  const page = button(t("fin.page"));
  const forget = h("button", { class: "change-open", type: "button", title: t("fin.forget"), "aria-label": t("fin.forget") }, icon(CLOSE, 12));
  const there = h("div", { class: "fin-there" }, name, state, h("span", { class: "grow" }), page, forget);
  const foot = h("div", { class: "fin-foot" }, draft.el, gh, h("span", { class: "grow" }), terminal, agent, sends, opens, byHand);
  const el = h("div", { class: "fin-panel", hidden: true }, there, h("div", { class: "fin-way" }, branch.el, to), commits, title, text, foot);

  let session: Session | null = null;
  let stand: Stand | null = null;

  /** The branch that is made for it; null where the folder stands on one of its own. */
  const newBranch = (wish: Wish): string | null => (stand?.propose && !isFirst(stand) ? (wish.branch || stand.propose).trim() : null);

  async function ask(s: Session) {
    const wish = wishOf(s);
    if (wish.asks) return;
    wish.asks = true;
    desk.again();
    const came = await aimOf(s);
    wish.asks = false;
    if (session !== s) return;
    wish.aim = "done" in came ? came.done : null;
    if ("sorry" in came) desk.say(came.sorry);
    desk.again();
  }

  const writes = () => {
    if (!session) return;
    Object.assign(wishOf(session), { title: title.value, text: text.value, own: true });
    fit(text, TALLEST);
    paintFoot();
  };
  title.addEventListener("input", writes);
  text.addEventListener("input", writes);
  sends.addEventListener("click", () => {
    const [s, its] = [session, stand];
    if (s && its) void desk.press(sends, t("fin.pushed"), (anchor) => push(s, its.head, newBranch(wishOf(s)), anchor));
  });
  opens.addEventListener("click", () => {
    const [s, its] = [session, stand];
    const wish = s && wishOf(s);
    if (!s || !its || !wish?.aim) return;
    const { repo, base } = wish.aim;
    void desk.press(opens, t("fin.opened"), (anchor) => openPull(s, its.head, { repo, base, title: wish.title, text: wish.text, draft: wish.draft }, anchor)).then((pull) => {
      if (pull) wishes.delete(s);
      // It goes elsewhere than it said, or there is one already.
      else if (session === s && !el.hidden) void ask(s);
    });
  });
  const shows = (what: "pull" | "compare") => () => {
    if (session) void IslandBridge.finishPage(placeOf(session), what).then((did) => did || desk.say(t("as.failed")));
  };
  page.addEventListener("click", shows("pull"));
  byHand.addEventListener("click", shows("compare"));
  forget.addEventListener("click", () => {
    if (!session) return;
    void forgetPull(session);
    desk.shut();
  });
  terminal.addEventListener("click", () => {
    if (session) void IslandBridge.finishLine(session.cwd, placeOf(session), null, newBranch(wishOf(session)), "").then(desk.toTerminal);
  });
  agent.addEventListener("click", () => {
    if (!session || !stand) return;
    const wish = wishOf(session);
    desk.toAgent(t("fin.askPull", { branch: newBranch(wish) ?? stand.branch, base: wish.aim?.base || stand.main, title: wish.title }));
  });

  function paintFoot() {
    if (!session || !stand) return;
    const wish = wishOf(session);
    const [pull, first, gone] = [pullOf(stand), isFirst(stand), stand.pushed && !stand.ahead];
    const ready = wish.aim?.gh === "ready";
    // The branch can't be sent from here: whoever can comes first, and what would follow waits.
    const held = desk.held && !gone;
    const asks = !pull && !first && !held;
    draft.el.hidden = !asks || !ready;
    gh.hidden = wish.aim?.gh !== "out" || !!pull;
    gh.textContent = t("fin.w.ghout");
    sends.hidden = gone;
    opens.hidden = !asks || !ready;
    byHand.hidden = !asks || !wish.aim || ready || !wish.aim.page;
    terminal.hidden = agent.hidden = !held;
    if (!canTell(session)) agent.hidden = true;
    // The next of the two is the button.
    sends.classList.toggle("btn-key", !gone);
    for (const one of [opens, byHand]) one.classList.toggle("btn-key", gone);
    sends.disabled = desk.busy || newBranch(wish) === "";
    opens.disabled = desk.busy || !gone || wish.asks || !wish.title.trim();
    byHand.disabled = desk.busy || !gone;
    foot.hidden = [draft.el, gh, terminal, agent, sends, opens, byHand].every((one) => one.hidden);
  }

  return {
    el,
    opens(s, its) {
      [session, stand] = [s, its];
      if (!pullOf(its) && !isFirst(its)) void ask(s);
    },
    shuts() {},
    sync(s, its) {
      [session, stand] = [s, its];
      const wish = wishOf(s);
      const [pull, first] = [pullOf(its), isFirst(its)];
      if (!wish.own) Object.assign(wish, pullFor(its.commits));
      there.hidden = !pull;
      if (pull) {
        name.replaceChildren(`#${pull.number} `, revealed(pull.title));
        state.textContent = t(pull.state === "merged" ? "fin.merged" : pull.draft ? "fin.draft" : "fin.isOpen");
      }
      const gone = its.pushed && !its.ahead;
      branch.el.parentElement!.hidden = !!pull && gone;
      branch.sync(its.branch, first ? "" : its.propose, "", false);
      const proposed = wish.branch || its.propose;
      if (branch.input.value !== proposed && document.activeElement !== branch.input) branch.input.value = proposed;
      to.classList.toggle("is-loading", wish.asks);
      to.textContent = [wish.aim?.repo ?? its.remote, pull?.base ?? wish.aim?.base ?? (first ? its.branch : its.main)].filter(Boolean).join(" · ");
      // Those that go out with the next push.
      const out = gone ? [] : its.commits.slice(-its.ahead || undefined);
      const more = out.length - MOST_COMMITS;
      commits.hidden = !out.length;
      commits.replaceChildren(...out.slice(0, MOST_COMMITS).map((one) => h("li", { title: one.title }, revealed(one.title))), ...(more > 0 ? [h("li", { text: `+${more}` })] : []));
      const fields = !pull && !first && wish.aim?.gh === "ready";
      title.hidden = text.hidden = !fields;
      if (title.value !== wish.title) title.value = wish.title;
      if (text.value !== wish.text) text.value = wish.text;
      if (fields) fit(text, TALLEST);
      draft.box.checked = wish.draft;
      paintFoot();
    },
  };
}
