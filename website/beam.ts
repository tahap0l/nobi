// The list on the website's first screen, as sums: where its lines are, which of them lies under a pointer, and how
// the light falls on them. No page is needed for it, so that the tests can look at it (tests/website-tape.test.mjs).

/** The direction from the lantern to a place beside it, in degrees: 0 to the right, down is positive. */
export const towards = (dx: number, dy: number): number => (Math.atan2(dy, dx) * 180) / Math.PI;

/** How much of the light a line catches that lies so many degrees beside the beam's middle, 0 to 1. */
export const caught = (aside: number): number => Math.exp(-((aside / 8) ** 2));

/** Where everything is in the list: its lines one below the other, and room for the words of the one that is lit. */
export interface Rows {
  /** From one line to the next, and what is free between them. */
  row: number;
  gap: number;
  /** So much further apart the lit one keeps those after it. */
  open: number;
  count: number;
}

/** The upper edge of a line, while `lit` is the one in the light. */
export const topOf = ({ row, open }: Rows, line: number, lit: number): number => line * row + (line > lit ? open : 0);

/** The middle of a line; of the lit one, with all its words. */
export const middleOf = (rows: Rows, line: number, lit: number): number =>
  topOf(rows, line, lit) + (rows.row - rows.gap + (line === lit ? rows.open : 0)) / 2;

/**
 * Which line lies at a height of the list. It goes by where the lines come to rest and not by where they are drawn
 * just now: under a pointer that stands still nothing changes while they move.
 */
export function lineAt(rows: Rows, y: number, lit: number): number {
  const { row, open, count } = rows;
  const at = y < (lit + 1) * row ? Math.floor(y / row) : y < (lit + 1) * row + open ? lit : Math.floor((y - open) / row);
  return Math.max(0, Math.min(count - 1, at));
}
