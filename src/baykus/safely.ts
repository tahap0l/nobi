let said = false;

/**
 * Draws a mascot beside something that matters. It is an ornament: where a
 * webview cannot draw it, its canvas stays empty, and the cards and settings
 * around it come up all the same.
 */
export function safely(canvas: HTMLCanvasElement, draw: () => void): void {
  try {
    draw();
  } catch (err) {
    // Setting the size drops whatever was left open: a clip, a transform, a save.
    canvas.width = canvas.width;
    if (!said) console.error("[nobi] a mascot could not be drawn", err);
    said = true;
  }
}
