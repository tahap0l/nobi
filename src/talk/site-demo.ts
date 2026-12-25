// The bubble on the website (website/public/live-demo.js); the app's own build has nothing of it. What is typed is
// understood and done as ever. The forecast is made up, and what a web page can't have isn't there: a screen or a file
// to look at, a microphone, an AI of the visitor's own.

import { pretendWeather } from "../demo-weather";
import { getLang } from "../i18n/core";

/** What stands where an answer would, as there is nobody to ask. */
export const nobody = (): string => (getLang() === "tr"
  ? "Bu sayfada soracak kimse yok. Nobi'de buraya kendi ChatGPT'nin, Claude Code'unun ya da Codex'inin yanıtı gelir."
  : "There is nobody to ask on this page. In Nobi the answer of your own ChatGPT, Claude Code or Codex comes here.");

/** Between two letters, and from the last of them to Enter (ms). */
const [LETTER, ENTER] = [32, 420];

export function onThePage(asks: URLSearchParams, box: HTMLTextAreaElement, send: HTMLButtonElement): void {
  asks.set("weather", "2");
  pretendWeather(asks);
  for (const el of document.querySelectorAll<HTMLElement>(".plus, .wave")) el.style.display = "none";
  // It takes the keyboard once it is pressed, not as it comes: until then that is the page's.
  const focus = box.focus.bind(box);
  box.focus = () => {};
  window.addEventListener("pointerdown", () => { box.focus = focus; }, { once: true, capture: true });
  // The page's examples are typed here as by a hand.
  let next = 0;
  window.addEventListener("message", ({ source, origin, data }) => {
    if (source !== window.parent || origin !== location.origin || typeof data?.say !== "string") return;
    const line: string = data.say.slice(0, 80);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.clearTimeout(next);
    const type = (n: number) => {
      box.value = line.slice(0, n);
      box.dispatchEvent(new Event("input"));
      next = window.setTimeout(n < line.length ? () => type(n + 1) : () => send.click(), n < line.length ? LETTER : ENTER);
    };
    type(still ? line.length : 1);
  });
}
