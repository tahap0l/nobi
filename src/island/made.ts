// The pictures a session's turn has made (src-tauri/src/made.rs): while it goes on those that a call says it has saved, and
// once it is over all that the folder tells of. What the page has of one is its number, its name and its bytes.

import { IslandBridge, onEvent } from "../core/bridge";
import { State, type Session } from "../core/state";
import { Thumbs } from "./thumbs";

/** One of them, by its number. */
export interface Made {
  id: string;
  /** From the project's folder on, or its name alone. */
  file: string;
  /** There is one as it was before the turn. */
  was: boolean;
}

/** As large as a tile on a sharp screen. */
const thumbs = new Thumbs(144, 108);
const key = (id: string, before: boolean) => (before ? `${id} before` : id);

/** Rust says which there are. */
export function madeNow(s: Session, pictures: Made[]): void {
  s.pictures = pictures;
  thumbs.only(new Set(State.sessions.flatMap((one) => one.pictures.flatMap(({ id }) => [key(id, false), key(id, true)]))));
  State.notify();
}

/** The turn is over, and its folder has been looked at. */
export function lookForPictures(s: Session): void {
  const { at } = s.turn;
  void IslandBridge.turnPictures(s.id).then((pictures) => {
    // Another turn has begun meanwhile.
    if (pictures && s.turn.at === at && State.session(s.id) === s) madeNow(s, pictures);
  });
}

/** A small one; undefined while it is on its way, null where nobody can show it. */
export const madeThumb = (session: string, { id }: Made, before: boolean): string | null | undefined =>
  thumbs.of(key(id, before), () => IslandBridge.turnPicture(session, id, before));

/** One of them as it is, for somebody who looks at it large. Rejects where it can't be shown. */
export const madeBytes = (session: string, id: string, before: boolean): Promise<ArrayBuffer> => IslandBridge.turnPicture(session, id, before);

export async function hearMade(): Promise<void> {
  await onEvent<{ session: string; pictures: Made[] }>("session-pictures", ({ session, pictures }) => {
    const s = State.session(session);
    if (s) madeNow(s, pictures);
  });
}
