// What a command deleted, and the one who sleeps on it: the files of a folder go to the dragon's hoard and come back.
// A picture of what Nobi does (src-tauri/src/undo.rs), nothing on the visitor's computer.

import type { EmbeddedMascot } from "../src/baykus/embed";

/** Where each of the files comes to lie in the heap: from the middle of its foot, in widths of a file, and how it is turned (degrees). */
const HEAP: readonly (readonly [x: number, y: number, turn: number])[] = [
  [-0.98, -0.16, -5], [-0.33, -0.14, 3], [0.34, -0.15, -4], [0.99, -0.17, 6], [-1.3, -0.12, 9], [1.32, -0.11, -8],
  [-0.68, -0.44, 11], [0.02, -0.45, -6], [0.7, -0.43, 5], [-1.05, -0.4, -14], [1.08, -0.41, 13], [-0.36, -0.72, -9], [0.4, -0.73, 8], [0.02, -0.7, 2],
];

/** So far the heap reaches to either side of its middle, in widths of a file. */
const REACH = 1.86;

export interface HoardSite {
  t(key: string): string;
}

/** `sleeper`: whoever lies on it, once it is there. */
export function hoard(root: HTMLElement, sleeper: () => EmbeddedMascot | undefined, site: HoardSite): { dress(): void } {
  const files = [...root.querySelectorAll<HTMLElement>("[data-files] li")];
  const place = root.querySelector<HTMLElement>(".hoard-place")!;
  const press = root.querySelector<HTMLButtonElement>("[data-hoard-press]")!;
  const says = root.querySelector<HTMLElement>("[data-hoard-says]")!;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let gone = false;

  /** How far each file has to go to its place in the heap. */
  function ways(): string[] {
    const heap = place.getBoundingClientRect();
    const middle = heap.left + heap.width / 2;
    // Where there is little beside it the files are smaller, and the heap lies a little further in.
    const page = root.getBoundingClientRect();
    const room = page.right - 10 - middle;
    const most = Math.min(150, room / 1.5, (page.width - 20) / (2 * REACH));
    return files.map((file, i) => {
      const was = file.style.transform;
      file.style.transform = "none";
      const box = file.getBoundingClientRect();
      file.style.transform = was;
      const wide = Math.min(box.width, most);
      const [x, y, turn] = HEAP[i % HEAP.length];
      const dx = middle + Math.min(0, room - REACH * wide) + x * wide - (box.left + box.width / 2);
      const dy = heap.bottom - 24 + y * wide - (box.top + box.height / 2);
      return `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${turn}deg) scale(${(wide / box.width).toFixed(3)})`;
    });
  }

  function go(): void {
    const to = ways();
    files.forEach((file, i) => {
      const end = gone ? to[i] : "none";
      const start = file.style.transform || "none";
      file.style.transform = end === "none" ? "" : end;
      if (still.matches) return;
      const order = gone ? i : files.length - 1 - i;
      // Up in an arc, and down onto the heap; back again straight to its place.
      file.animate([{ transform: start }, { transform: end }], { duration: gone ? 560 : 480, delay: order * 34, easing: gone ? "cubic-bezier(.5,-.32,.5,1)" : "cubic-bezier(.3,1.25,.5,1)", fill: "backwards" });
    });
  }

  function dress(): void {
    press.textContent = site.t(gone ? "restoreBack" : "restoreRun");
    if (says.textContent) says.textContent = site.t(gone ? "restoreGone" : "restoreHere");
  }

  press.addEventListener("click", () => {
    gone = !gone;
    root.classList.toggle("is-full", gone);
    go();
    says.textContent = "…";
    dress();
    sleeper()?.emote(gone ? "surprised" : "approve");
  });
  new ResizeObserver(() => {
    if (!gone) return;
    ways().forEach((way, i) => (files[i].style.transform = way));
  }).observe(root);

  return { dress };
}
