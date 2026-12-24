// What to do on the screen, one step at a time: its words here, its place on the screen itself. The next one comes when
// the user presses for it, and nothing is looked at again before he does.

import { withoutSpots, type Spot, type Step, type Steps } from "../core/steps";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { planView } from "../ui/plan";
import { acts, button, say } from "./does";

/** What came of pointing: it stands on the screen, something else stands there now, or it isn't to be pointed at. */
export type Pointing = "" | "changed" | "not";

export interface StepsHost {
  point(spot: Spot): Promise<Pointing>;
  /** Looks at the screen anew and asks the same once more. `done`: what the user has been told to do by then. */
  again(done: string[]): void;
  /** Something is drawn: if the end was in sight, it stays so. */
  draw(what: () => void): void;
}

export interface StepsView {
  el: HTMLElement;
  /** Something else is talked about: all of it stands there to be read. */
  rest(): void;
}

export function stepsView({ before, steps }: Steps, host: StepsHost): StepsView {
  const el = h("div", { class: "steps" });
  let at = 0;
  /** What came of pointing at this one; null: it has no place, or that isn't known yet. */
  let came: Pointing | null = null;

  function draw(): void {
    const step = steps[at];
    const isLast = at === steps.length - 1;
    const changed = came === "changed";
    // A step without a place is one whose thing wasn't to be seen yet.
    const looks = changed || isLast || (!step.spot && at > 0);
    const next = isLast ? null : button(k("k.step.next"), () => go(at + 1), !changed);
    el.replaceChildren(
      ...(before && !at ? [planView(before)] : []),
      planView(step.say),
      ...(changed ? [say(k("k.step.changed"), "note")] : []),
      acts(
        steps.length > 1 ? h("span", { class: "step-of", text: k("k.step.of", { n: at + 1, all: steps.length }) }) : null,
        next,
        step.spot && came === "" ? button(k("k.step.show"), () => point(step)) : null,
        looks ? button(k("k.screen.again"), () => host.again(steps.slice(0, at + (changed ? 0 : 1)).map((one) => withoutSpots(one.say))), changed) : null,
      ));
  }

  async function point(step: Step): Promise<void> {
    if (!step.spot) return;
    const result = await host.point(step.spot);
    if (steps[at] !== step || came === result) return;
    came = result;
    host.draw(draw);
  }

  function go(to: number): void {
    [at, came] = [to, null];
    host.draw(draw);
    void point(steps[at]);
  }

  go(0);
  return {
    el,
    rest: () => host.draw(() => el.replaceChildren(planView([before, ...steps.map((step, i) => (steps.length > 1 ? `${i + 1}. ${step.say}` : step.say))].filter(Boolean).join("\n\n")))),
  };
}
