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

/** Null: it is no picture this system can show. */
export async function shrink(blob: Blob): Promise<Small | null> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [w, h] = [img.naturalWidth, img.naturalHeight];
    if (!w || !h) return null;
    const k = Math.min(1, LONGEST / Math.max(w, h));
    const [width, height] = [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
    const exact = /png|gif|svg|bmp|icon/.test(blob.type) ? await drawn(img, width, height, "image/png") : null;
    const small = exact && exact.size <= MOST_PNG ? exact : await drawn(img, width, height, "image/jpeg");
    const square = document.createElement("canvas");
    square.width = square.height = THUMB;
    const side = Math.min(w, h);
    square.getContext("2d")!.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, THUMB, THUMB);
    return small && { attached: { mime: small.type, base64: await base64(small) }, thumb: square.toDataURL("image/png"), width, height };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawn(img: HTMLImageElement, width: number, height: number, type: string): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width, height];
  const ctx = canvas.getContext("2d")!;
  if (type === "image/jpeg") {
    // It knows no transparency: what is behind would come out black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);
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
