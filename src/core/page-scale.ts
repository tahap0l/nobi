// How large a pixel of this page is on the display.

import { Bridge } from "./bridge";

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

/**
 * Tells Rust how large the page's pixels are, now and whenever that changes: the system's
 * text size is in them, and the window has to grow with it (zoom.rs).
 */
export function tellScale(): void {
  const tell = () => void Bridge.pageScale(window.devicePixelRatio || 1);
  tell();
  watchScale(tell);
}
