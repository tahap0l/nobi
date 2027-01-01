// Small pictures of larger ones: each is fetched and unpacked whole for it, one after the other whoever asks, and only the
// small one is kept. A file says nothing true of itself here any more: Rust has read how large it is before it came
// (src-tauri/src/picture_head.rs).

import { State } from "../core/state";

/** One at a time: unpacked, a picture of a few hundred kilobytes may be two hundred megabytes. */
let making: Promise<unknown> = Promise.resolve();

export async function unpacked(bytes: ArrayBuffer): Promise<HTMLImageElement> {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([bytes]));
  img.src = url;
  try {
    await img.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  return img;
}

/** What is to be seen of one just now, to be told from what was: nothing yet, a sign, or a picture. */
export const standing = (thumb: string | null | undefined): number => (thumb ? thumb.length : thumb === null ? -1 : 0);

export class Thumbs {
  /** By number. Null: there can be none; undefined: it is being made. */
  private readonly all = new Map<string, string | null | undefined>();
  private readonly wide: number;
  private readonly tall: number;

  constructor(wide: number, tall: number) {
    [this.wide, this.tall] = [wide, tall];
  }

  /** The small one; undefined while it is on its way, null where nobody can show it. */
  of(id: string, fetch: () => Promise<ArrayBuffer>): string | null | undefined {
    if (!this.all.has(id)) {
      this.all.set(id, undefined);
      making = making.then(async () => {
        if (!this.all.has(id) || this.all.get(id) !== undefined) return;
        const small = await fetch().then(unpacked).then((img) => this.drawn(img)).catch(() => null);
        if (this.all.has(id)) this.all.set(id, small);
        State.notify();
      });
    }
    return this.all.get(id);
  }

  put(id: string, thumb: string): void {
    this.all.set(id, thumb);
  }

  /** The others are gone. */
  only(ids: ReadonlySet<string>): void {
    for (const id of [...this.all.keys()]) if (!ids.has(id)) this.all.delete(id);
  }

  /** As much of it as fills the room; of a high one its head, where a page says what it is. */
  private drawn(img: HTMLImageElement): string | null {
    const [w, h] = [img.naturalWidth, img.naturalHeight];
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [this.wide, this.tall];
    const ctx = canvas.getContext("2d");
    if (!ctx || !w || !h) return null;
    const k = Math.max(this.wide / w, this.tall / h);
    const [across, down] = [this.wide / k, this.tall / k];
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (w - across) / 2, h > w ? 0 : (h - down) / 2, across, down, 0, 0, this.wide, this.tall);
    return canvas.toDataURL("image/png");
  }
}
