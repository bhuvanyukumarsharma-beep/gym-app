/** A copy of the list with one item moved. Moves to or from a place outside the list change nothing. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  if (from === to || from < 0 || to < 0 || from >= out.length || to >= out.length) return out;
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item);
  return out;
}

/** Which slot a finger at height `y` is over: the first slot whose middle is below it, else the last. */
export function indexFromY(y: number, rects: readonly { top: number; bottom: number }[]): number {
  for (let i = 0; i < rects.length; i++) if (y < (rects[i].top + rects[i].bottom) / 2) return i;
  return Math.max(0, rects.length - 1);
}
