// The shelf (src-tauri/src/shelf.rs): what was dropped on the island, until it is dragged out again or put away.
// It has its card and its sign in the island's row only while something lies on it.

import { IS_TAURI, IslandBridge, onEvent } from "./bridge";
import { State } from "./state";

/** One thing on it. Where it lies only Rust knows. */
export interface Tile {
  id: string;
  name: string;
  /** The folder it lies in, by its name alone. */
  inside: string;
  folder: boolean;
}

/** What Rust says when there is something else on it: so many have just come, and so many more had no room. */
export interface ShelfNews {
  tiles: Tile[];
  came: number;
  left: number;
}

/** So often at most it is asked whether they are all still there. */
const LOOK_MS = 5_000;

let tiles: Tile[] = [];
let gone: readonly string[] = [];
let looked = 0;
let loaded = false;
let came: ((news: ShelfNews) => void) | null = null;

export const Shelf = {
  /** Its card is the open one: something has just come, or the user has opened it. */
  open: false,
  /** A file is held over the island. */
  near: false,
  /** On their way out, under the mouse. */
  carried: [] as readonly string[],

  load() {
    if (loaded) return;
    loaded = true;
    if (!IS_TAURI) return;
    void onEvent<ShelfNews>("shelf-changed", Shelf.heard);
    void IslandBridge.shelfTiles().then((all) => { if (all?.length) Shelf.heard({ tiles: all, came: 0, left: 0 }); });
  },
  /** `then` hears of everything that comes. */
  onCome(then: (news: ShelfNews) => void) {
    came = then;
  },
  heard(news: ShelfNews) {
    tiles = news.tiles;
    looked = 0;
    // What was let go over the island again was here all the while.
    if (news.came + news.left > 0 && !Shelf.carried.length) {
      Shelf.open = true;
      came?.(news);
    }
    if (!tiles.length) Shelf.open = false;
    State.notify();
  },
  /** The newest first. */
  tiles: () => tiles,
  isGone: (id: string) => gone.includes(id),
  /** Somebody looks at them: are they still there? */
  look(now = Date.now()) {
    if (now - looked < LOOK_MS) return;
    looked = now;
    void IslandBridge.shelfGone().then((ids) => {
      if (!ids || ids.join() === gone.join()) return;
      gone = ids;
      State.notify();
    });
  },
  putAway(ids: string[]) {
    if (IS_TAURI) return void IslandBridge.shelfPutAway(ids);
    Shelf.heard({ tiles: tiles.filter((tile) => !ids.includes(tile.id)), came: 0, left: 0 });
  },
  ask: (id: string) => void IslandBridge.shelfAsk(id),
  /** The mouse has these: the system takes them from here, to wherever they are let go. */
  async carry(ids: string[]) {
    if (Shelf.carried.length || !ids.length) return;
    Shelf.carried = ids;
    State.notify();
    await IslandBridge.shelfDrag(ids);
    Shelf.carried = [];
    State.notify();
  },
};
