// Linux without a compositing manager shows a window's transparent pixels as
// black, so the desktop mascot's window is cut to what the mascot draws
// (buddy.rs `cut`). Only the page knows what that is: X keeps no pixel that lies
// outside the cut, so a mascot that comes up from below its window's edge, or
// out from behind the screen's, could never be found by looking at the window.

export interface Outline {
  width: number;
  height: number;
  /** Row by row: whether the window shows the pixel. */
  mask: Uint8Array;
}

/** From this alpha on a pixel counts as drawn: a fainter edge would show as black. */
const DRAWN = 100;

/** Whether everything drawn lies inside an outline made earlier. */
export function covers(outline: Outline, pixels: Uint8ClampedArray, width: number, height: number): boolean {
  if (outline.width !== width || outline.height !== height) return false;
  const { mask } = outline;
  for (let i = 0; i < mask.length; i++) if (!mask[i] && pixels[4 * i + 3] >= DRAWN) return false;
  return true;
}

/** What is drawn, with `room` pixels around it: the next few frames of a movement fit in it too. */
export function outlineOf(pixels: Uint8ClampedArray, width: number, height: number, room: number): Outline {
  const spread = (from: Uint8Array, along: number, across: number, step: number, next: number) => {
    const to = new Uint8Array(from.length);
    for (let line = 0; line < across; line++) {
      // How far it is to the last drawn pixel, there and back.
      for (const back of [false, true]) {
        let far = Infinity;
        for (let i = 0; i < along; i++) {
          const at = line * next + (back ? along - 1 - i : i) * step;
          far = from[at] ? 0 : far + 1;
          if (far <= room) to[at] = 1;
        }
      }
    }
    return to;
  };
  const drawn = new Uint8Array(width * height);
  for (let i = 0; i < drawn.length; i++) drawn[i] = pixels[4 * i + 3] >= DRAWN ? 1 : 0;
  return { width, height, mask: spread(spread(drawn, width, height, 1, width), height, width, width, 1) };
}

/** The rectangles `[x, y, width, height]` an outline is made of: runs of a row, grown downwards while they stay the same. */
export function rectsOf({ width, height, mask }: Outline): number[][] {
  const done: number[][] = [];
  let open: number[][] = [];
  for (let y = 0; y < height; y++) {
    const next: number[][] = [];
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      const start = x;
      while (x < width && mask[y * width + x]) x++;
      const above = open.find((r) => r[0] === start && r[2] === x - start);
      if (above) {
        above[3]++;
        next.push(above);
      } else next.push([start, y, x - start, 1]);
    }
    done.push(...open.filter((r) => !next.includes(r)));
    open = next;
  }
  return [...done, ...open];
}
