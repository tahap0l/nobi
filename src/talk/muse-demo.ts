// A look at a talk out of the mascot's own mind without the app: `?muse=1&chat=<line>|<line>`. What it says stands here.

import type { Kept } from "../core/muse";

export const REMEMBERS: Kept[] = [
  { id: 1, kind: "said", text: "cuma günü sınavım var", at: Date.now() / 1000 - 3 * 86_400, by: "openai", weight: 0.75, used: 0, uses: 1, told: 0 },
];
const SAYS: [RegExp, string][] = [
  [/sınav|exam/i, "[soft] Cuma günü, evet. Ben o gece ayaktayım; lambayı sen yakarsın.\n::keep sınavdan sonra tatile çıkıyorum"],
  [/nasıl|how are/i, "[tell] Ajanların başındaydım, gözüm yarı kapalı. Sınav nasıl geçti?"],
  [/şaka|joke/i, "[joke] Bir baykuşa saati sormuşlar. “Kim soruyor?” demiş."],
];
export const answerTo = (asked: string): string => SAYS.find(([is]) => is.test(asked))?.[1] ?? "[question] Bunu ilk kez duyuyorum. Devamı var mı?";
