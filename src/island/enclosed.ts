// What lies in the box on a session's page besides words (src-tauri/src/enclosed.rs): what Rust says of it, the small
// pictures of it, and, for as long as one lies there, what its user has done to it, so that it can be taken back later too.

import { IslandBridge, onEvent } from "../core/bridge";
import { Marks, screenName, takesFiles, drawStrokes, type Enclosed } from "../core/enclosed";
import type { Look } from "../core/look";
import { State, type Session } from "../core/state";
import { shrink, smaller, type Small } from "../talk/shrink";
import type { OpenPicture } from "../ui/picture";
import { canTell } from "../ui/tell";

/** A screen stays exact as PNG, as long as that isn't larger than this: what an agent is to read in it is small. */
const MOST_EXACT = 3_000_000;
/** So many pictures are kept as they came, with what was done to them: each is as large as a screen. */
const MOST_KEPT = 4;

/** As it came, and what was done to it. */
const sources = new Map<string, { img: HTMLImageElement; marks: Marks }>();
/** The small ones, by their numbers. Null: there can be none; undefined: it is being made. */
const thumbs = new Map<string, string | null | undefined>();
let making: Promise<unknown> = Promise.resolve();

/** Whether its page has a place for pictures and files. */
export const canTake = (s: Session): boolean => canTell(s) && takesFiles(s.agent);

/** What lies in its box and is on its way with no message. */
export const lying = (s: Session): Enclosed[] => s.files.filter(({ id }) => !s.going.includes(id));

/** Rust says what lies there now. */
export function lies(session: string, files: Enclosed[]): void {
  const s = State.session(session);
  if (!s) return;
  s.files = files;
  const there = new Set(State.sessions.flatMap((one) => one.files.map(({ id }) => id)));
  for (const all of [sources, thumbs]) for (const id of [...all.keys()]) if (!there.has(id)) all.delete(id);
  State.notify();
}

/** A square of a picture; undefined while it is on its way, null where nobody can show it. */
export function thumbOf(session: string, { id, what }: Enclosed): string | null | undefined {
  if (what !== "picture") return null;
  if (!thumbs.has(id)) {
    thumbs.set(id, undefined);
    // One after the other: each is unpacked whole for it.
    making = making.then(async () => {
      if (!thumbs.has(id) || thumbs.get(id) !== undefined) return;
      const small = await IslandBridge.sessionFilesPicture(session, id).then((bytes) => shrink(new Blob([bytes])), () => null);
      if (thumbs.has(id)) thumbs.set(id, small?.thumb ?? null);
      State.notify();
    });
  }
  return thumbs.get(id);
}

async function unpacked(bytes: ArrayBuffer): Promise<HTMLImageElement> {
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

/** One of them as it is opened large: as it came, with what was done to it. */
export async function opened(session: string, id: string): Promise<Pick<OpenPicture, "img" | "marks">> {
  const kept = sources.get(id);
  if (kept) return { img: kept.img, marks: kept.marks.copy() };
  return { img: await unpacked(await IslandBridge.sessionFilesPicture(session, id)), marks: new Marks() };
}

/** What was seen of the screen. */
export const screenOf = (bytes: ArrayBuffer): Promise<HTMLImageElement> => unpacked(bytes);

/** What is seen of a picture, with what is drawn on it, as small as whoever looks at it needs. */
const asSeen = (img: HTMLImageElement, marks: Marks): Promise<Small | null> =>
  smaller(img, marks.part, MOST_EXACT, (ctx, on) => drawStrokes(ctx, marks.strokes, on));

/** Lays it into the box as it is now, or in the place of what it was made of. False: that didn't work. */
export async function keep({ session, id, img, marks }: OpenPicture): Promise<boolean> {
  if (!img) return false;
  const before = id ? sources.get(id)?.marks ?? new Marks() : null;
  if (before?.isAs(marks)) return true;
  const small = await asSeen(img, marks);
  if (!small) return false;
  const { mime, base64 } = small.attached;
  const now = id ? await IslandBridge.sessionFilesMark(session, id, base64, mime) : (await IslandBridge.sessionFilesPaste(session, screenName(marks, mime), base64))?.id;
  if (!now) return false;
  sources.set(now, { img, marks });
  thumbs.set(now, small.thumb);
  for (const old of [...sources.keys()].slice(0, -MOST_KEPT)) sources.delete(old);
  State.notify();
  return true;
}

/** Whose page is open: what is dropped on the island goes along with the message to that session. */
let open: string | null = null;
export function boxOpens(): void {
  const on = State.mode === "expanded" && (State.view === "session" || State.view === "picture") && !State.paused;
  const s = on ? State.session((State.view === "picture" ? State.picture?.session : State.detailId) ?? "") : undefined;
  const now = s && canTake(s) ? s.id : null;
  if (now === open) return;
  open = now;
  void IslandBridge.sessionFiles(now).then((files) => now && files && lies(now, files));
}

/** Whether something that is held over the island now would go along with a message to a session. */
export const isBoxOpen = (): boolean => open !== null;

export async function hearEnclosed(looked: (news: Look) => void): Promise<void> {
  await onEvent<{ session: string; files: Enclosed[] }>("session-files", ({ session, files }) => lies(session, files));
  await onEvent<Look>("session-look", looked);
}
