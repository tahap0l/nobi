// How an agent goes around in circles (circles.ts), in one sentence.

import type { Circle } from "../core/circles";
import { lastPathComponent } from "../core/state";
import { t } from "../i18n/island";

export function circleText(circle: Circle): string {
  if (circle.kind === "stuck") return t("circle.stuck", { n: circle.times });
  // A file by its name, a command as it is.
  const what = /^([/~]|[A-Za-z]:[\\/])\S*$/.test(circle.what) ? lastPathComponent(circle.what) : circle.what;
  if (circle.kind === "failing") return t("circle.failing", { n: circle.times, what });
  if (circle.kind === "undone") return t("circle.undone", { n: circle.times, what });
  return circle.steps > 1 ? t("circle.back", { n: circle.steps, what }) : t("circle.same", { n: circle.times, what });
}
