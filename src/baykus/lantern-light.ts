// The lantern's light, as a small picture: it turns on the website's first screen (website/lantern.ts) and lies on
// the pictures that Nobi is met with before it runs, its link preview (social.ts) and the installers' (installer-art.ts).
//
// It is a cone out of the mascot: bright where it begins, weaker the farther it goes, with a soft edge. No page is
// needed for its sums, so that the tests can look at them (tests/website-tape.test.mjs).

/** How large the website paints it, a picture for each colour. It is stretched there: turning it draws nothing anew. */
export const BEAM = { width: 320, height: 256 } as const;

/** Half of the cone, in degrees off its middle, until the light has fallen to a third. */
const HALF = 15.5;

/** How much light there is `far` from the lantern (1: at the end of its reach) and `aside` degrees off its middle, 0 to 1. */
export function lightAt(far: number, aside: number): number {
  if (far <= 0 || far >= 1) return 0;
  // Even across the cone with a soft edge, and a little more along the middle of it.
  const across = 0.82 * Math.exp(-((aside / HALF) ** 3.1)) + 0.18 * Math.exp(-((aside / 6) ** 2));
  // Half of it is gone after a sixth of the way; it begins inside the mascot, not at a point.
  const along = (0.86 / (1 + (far / 0.16) ** 1.25)) * (1 - far ** 2.2) * Math.min(1, far / 0.04);
  return across * along;
}

/** How white the light still is there: near the lantern it is brighter than its own colour. */
const whiteAt = (far: number, aside: number) => 0.42 * Math.exp(-((aside / 6) ** 2)) * Math.exp(-far * 3.2);

/**
 * Up to half a level more or less, never the same beside it. A light so faint goes in steps of one whole level, of
 * its strength and of each of its colours: stretched they are stripes, each of another tint.
 */
const grain = (x: number, y: number) => ((52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1) - 0.5;

interface Size {
  width: number;
  height: number;
}
/** What is the same for every colour: how strong the light is at each pixel, and how white. */
let shape: (Size & { much: Float32Array; white: Float32Array }) | null = null;
function shapeOf({ width, height }: Size): { much: Float32Array; white: Float32Array } {
  const [much, white] = [new Float32Array(width * height), new Float32Array(width * height)];
  // Both halves are alike.
  for (let y = 0; y < height / 2; y++) {
    for (let x = 0; x < width; x++) {
      const [dx, dy] = [x + 0.5, height / 2 - y - 0.5];
      const [far, aside] = [Math.hypot(dx, dy) / width, (Math.atan2(dy, dx) * 180) / Math.PI];
      if (aside > 38) continue;
      const at = [y * width + x, (height - 1 - y) * width + x];
      for (const i of at) [much[i], white[i]] = [lightAt(far, aside), whiteAt(far, aside)];
    }
  }
  return { much, white };
}

/** The beam to the right, out of the middle of the canvas's left side, in `rgb` ("r, g, b"). `strong`: how much of it is seen. */
export function paintBeam(canvas: HTMLCanvasElement, rgb: string, strong: number, size: Size = BEAM): void {
  const { width, height } = size;
  if (canvas.width !== width) [canvas.width, canvas.height] = [width, height];
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (shape?.width !== width) shape = { width, height, ...shapeOf(size) };
  const color = rgb.split(",").map(Number);
  const picture = ctx.createImageData(width, height);
  const { data } = picture;
  for (let i = 0; i < width * height; i++) {
    const light = 255 * shape.much[i] * strong;
    if (light <= 0) continue;
    const [x, y] = [i % width, Math.floor(i / width)];
    // Where there is little light its colour is kept in few steps: that much more grain.
    const step = Math.min(255, 255 / light);
    for (let c = 0; c < 3; c++) data[4 * i + c] = color[c] + (255 - color[c]) * shape.white[i] * strong + step * grain(x + 41 * (c + 1), y + 67 * c);
    data[4 * i + 3] = light + grain(x, y);
  }
  ctx.putImageData(picture, 0, 0);
}

/** The light into a picture: from (x, y), so many degrees from the right on, as `long` as that. */
export function shine(ctx: CanvasRenderingContext2D, x: number, y: number, degrees: number, long: number, rgb: string, strong: number): void {
  const fine = Math.hypot(ctx.getTransform().a, ctx.getTransform().b);
  const beam = document.createElement("canvas");
  const width = Math.ceil(long * fine);
  paintBeam(beam, rgb, strong, { width, height: 2 * Math.ceil(0.4 * width) });
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(beam, 0, -0.4 * long, long, 0.8 * long);
  ctx.restore();
}
