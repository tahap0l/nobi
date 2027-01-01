// Makes a picture as small as whoever looks at it needs, before it goes there. Drawn anew it also loses
// what a camera writes beside it: the place it was taken at, the day, the owner's name.

import { fitting } from "../core/look";

export interface Small {
  attached: { mime: string; base64: string };
  /** A square to show. */
  thumb: string;
  width: number;
  height: number;
}

const THUMB = 96;
/** A drawing or a screenshot stays exact as PNG, as long as that isn't larger than this. */
const MOST_PNG = 1_500_000;

/** All of it. */
const WHOLE = { x: 0, y: 0, w: 1, h: 1 };

/** Null: it is no picture this system can show. */
export async function shrink(blob: Blob): Promise<Small | null> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await smaller(img, WHOLE, /png|gif|svg|bmp|icon/.test(blob.type) ? MOST_PNG : 0);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Draws what belongs on a picture, where all of it would lie so large. */
type Over = (ctx: CanvasRenderingContext2D, on: typeof WHOLE) => void;

/**
 * The same of a picture that is there, or of a `part` of it (in parts of its width and height). As PNG where that isn't
 * larger than `exact`. `over`: what somebody has drawn on it.
 */
export async function smaller(img: HTMLImageElement, part: typeof WHOLE, exact: number, over?: Over): Promise<Small | null> {
  const [x, y] = [part.x * img.naturalWidth, part.y * img.naturalHeight];
  const [w, h] = [part.w * img.naturalWidth, part.h * img.naturalHeight];
  if (!w || !h) return null;
  const [width, height] = fitting(w, h);
  const png = exact ? await drawn(img, [x, y, w, h], width, height, "image/png", over) : null;
  const small = png && png.size <= exact ? png : await drawn(img, [x, y, w, h], width, height, "image/jpeg", over);
  const square = document.createElement("canvas");
  square.width = square.height = THUMB;
  const side = Math.min(w, h);
  const ctx = square.getContext("2d")!;
  const from = [x + (w - side) / 2, y + (h - side) / 2] as const;
  ctx.drawImage(img, ...from, side, side, 0, 0, THUMB, THUMB);
  const k = THUMB / side;
  over?.(ctx, { x: -from[0] * k, y: -from[1] * k, w: img.naturalWidth * k, h: img.naturalHeight * k });
  return small && { attached: { mime: small.type, base64: await base64(small) }, thumb: square.toDataURL("image/png"), width, height };
}

function drawn(img: HTMLImageElement, from: [number, number, number, number], width: number, height: number, type: string, over?: Over): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width, height];
  const ctx = canvas.getContext("2d")!;
  if (type === "image/jpeg") {
    // It knows no transparency: what is behind would come out black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, ...from, 0, 0, width, height);
  const [kx, ky] = [width / from[2], height / from[3]];
  over?.(ctx, { x: -from[0] * kx, y: -from[1] * ky, w: img.naturalWidth * kx, h: img.naturalHeight * ky });
  return new Promise((done) => canvas.toBlob(done, type, 0.86));
}

/** The bytes as text that a question can carry. */
export function base64(blob: Blob): Promise<string> {
  return new Promise((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => failed(reader.error);
    reader.readAsDataURL(blob);
  });
}
