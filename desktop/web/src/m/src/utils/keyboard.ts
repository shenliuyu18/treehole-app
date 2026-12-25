/**
 * Bottom padding needed so content sits above the software keyboard.
 *
 * On Android with edge-to-edge enabled (Expo SDK 54 default), the window no
 * longer shrinks via adjustResize, so the full keyboard height must be
 * compensated manually. On setups where the window *does* resize, only the
 * uncompensated remainder is added, avoiding double padding. The bottom
 * safe-area inset is subtracted because bottom bars already pad by it.
 */
export function computeKeyboardPadding(opts: {
  keyboardHeight: number;
  fullWindowHeight: number;
  windowHeight: number;
  bottomInset: number;
}): number {
  const { keyboardHeight, fullWindowHeight, windowHeight, bottomInset } = opts;
  if (keyboardHeight <= 0) return 0;
  const resizedBy = Math.max(0, fullWindowHeight - windowHeight);
  return Math.max(0, keyboardHeight - resizedBy - bottomInset);
}
