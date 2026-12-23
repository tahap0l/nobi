// Makes a picture as small as whoever looks at it needs, before it goes there. Drawn anew it also loses
// what a camera writes beside it: the place it was taken at, the day, the owner's name.

export interface Small {
  attached: { mime: string; base64: string };
  /** A square to show. */
  thumb: string;
  width: number;
  height: number;
}

/** Claude Code makes whatever is larger smaller itself, and small print is still there at this size. */
const LONGEST = 2000;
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

/** The same of a picture that is there, or of a `part` of it (in parts of its width and height). As PNG where that isn't larger than `exact`. */
export async function smaller(img: HTMLImageElement, part: typeof WHOLE, exact: number): Promise<Small | null> {
  const [x, y] = [part.x * img.naturalWidth, part.y * img.naturalHeight];
  const [w, h] = [part.w * img.naturalWidth, part.h * img.naturalHeight];
  if (!w || !h) return null;
  const k = Math.min(1, LONGEST / Math.max(w, h));
  const [width, height] = [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
  const png = exact ? await drawn(img, [x, y, w, h], width, height, "image/png") : null;
  const small = png && png.size <= exact ? png : await drawn(img, [x, y, w, h], width, height, "image/jpeg");
  const square = document.createElement("canvas");
  square.width = square.height = THUMB;
  const side = Math.min(w, h);
  square.getContext("2d")!.drawImage(img, x + (w - side) / 2, y + (h - side) / 2, side, side, 0, 0, THUMB, THUMB);
  return small && { attached: { mime: small.type, base64: await base64(small) }, thumb: square.toDataURL("image/png"), width, height };
}

function drawn(img: HTMLImageElement, from: [number, number, number, number], width: number, height: number, type: string): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width, height];
  const ctx = canvas.getContext("2d")!;
  if (type === "image/jpeg") {
    // It knows no transparency: what is behind would come out black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, ...from, 0, 0, width, height);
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
