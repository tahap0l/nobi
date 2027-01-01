// What was said last stays in sight in the bubble, until the user scrolls up to what was said before.

/** A little short of the end is the end, too. */
const NEAR = 40;

export function endInSight(log: HTMLElement) {
  let sticks = true;
  /** The log's size when it was last put in order. */
  let size = "";
  const sizeNow = () => `${log.clientWidth} ${log.clientHeight}`;
  const atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < NEAR;

  function settle(): void {
    size = sizeNow();
    if (sticks) log.scrollTop = log.scrollHeight;
  }

  function toEnd(): void {
    sticks = true;
    settle();
  }

  /** What came last is read from its beginning, as it may be longer than the bubble. */
  function toTop(el: HTMLElement): void {
    sticks = false;
    size = sizeNow();
    log.scrollTop = el.offsetTop - log.offsetTop - parseFloat(getComputedStyle(log).paddingTop);
  }

  // What is offered or lies on the line takes its room from the log, and a picture of the screen makes the bubble
  // wider for a while. The log scrolls at that as well, which says nothing about what the user wants to read.
  log.addEventListener("scroll", () => {
    if (sizeNow() !== size) settle();
    else sticks = atEnd();
  });
  new ResizeObserver(settle).observe(log);

  /** `grown`: something has come to what was said a moment after it. */
  return { atEnd, toEnd, toTop, grown: settle };
}
