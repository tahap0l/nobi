// How large a pixel of this page is on the display.

import { Bridge, onEvent } from "./bridge";

/**
 * Calls `onChange` each time the window lands on a display with another scale
 * (devicePixelRatio), so canvases sized for the old one are redrawn: a media
 * query's change event, re-armed after each change, never a poll.
 */
export function watchScale(onChange: () => void): void {
  const arm = () =>
    matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`).addEventListener(
      "change",
      () => {
        arm();
        onChange();
      },
      { once: true },
    );
  arm();
}

/** So long a display takes, at most, to tell all of its new scale (ms). */
const SETTLES = 250;

/**
 * Tells Rust how large the page's pixels are, now and whenever that changes: the system's
 * text size is in them, and the window has to grow with it (zoom.rs).
 *
 * A display with another scale tells the page of it and the window, one a moment after the
 * other. Told in between, twice the scale is half the text: so it is told once both know.
 */
export function tellScale(): void {
  const tell = () => void Bridge.pageScale(window.devicePixelRatio || 1);
  let later = 0;
  tell();
  watchScale(() => {
    window.clearTimeout(later);
    later = window.setTimeout(tell, SETTLES);
  });
  // The window has heard of it (displays.rs), maybe after the page.
  void onEvent<null>("page-scale", tell);
}
