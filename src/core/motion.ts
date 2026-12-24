// The system's wish for less movement: "Animation effects" off on Windows, "Reduce motion" on a Mac, animations off
// on Linux, where GNOME's own forbearance in a virtual machine doesn't count (motion.rs). Many a computer has it for
// speed's sake, not for its user's. What follows it asks here; the desktop mascot asks `keepsStill` in lively.ts, for
// its user has a word in that.

const look = (): MediaQueryList | null => {
  try {
    return typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  } catch {
    return null;
  }
};

let asked: MediaQueryList | null | undefined;

/** The system's "reduce motion" setting; false where there is no window to ask. */
export function prefersReducedMotion(): boolean {
  if (asked === undefined) asked = look();
  return asked?.matches ?? false;
}

/**
 * One that is only listened to. In Chromium the change is told of only if it hasn't been read off the same object
 * before, and a mascot that moves reads it with every frame.
 */
let heard: MediaQueryList | null | undefined;

/** The user has switched it, on or off. */
export function onReducedMotion(then: () => void): void {
  if (heard === undefined) heard = look();
  heard?.addEventListener("change", then);
}
