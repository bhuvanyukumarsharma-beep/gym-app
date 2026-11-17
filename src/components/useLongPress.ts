import { useEffect, useRef, type PointerEvent } from 'react';
import { LONG_PRESS_MS } from '@/domain/constants';

const SLOP_PX = 10;

/**
 * Press and hold. Spread `handlers` on an element. `consumeLong()` tells a click handler whether the press just
 * before it was a long one (so the click can be ignored). Moving more than a few pixels cancels the hold, so
 * scrolling never triggers it.
 */
export function useLongPress(onLong: () => void, ms = LONG_PRESS_MS) {
  const timer = useRef<number | undefined>(undefined);
  const fired = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const callback = useRef(onLong);
  callback.current = onLong;

  const clear = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  };
  useEffect(() => clear, []);

  return {
    handlers: {
      onPointerDown: (e: PointerEvent) => {
        fired.current = false;
        origin.current = { x: e.clientX, y: e.clientY };
        clear();
        timer.current = window.setTimeout(() => {
          fired.current = true;
          callback.current();
        }, ms);
      },
      onPointerMove: (e: PointerEvent) => {
        const o = origin.current;
        if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > SLOP_PX) clear();
      },
      onPointerUp: clear,
      onPointerCancel: clear,
      onPointerLeave: clear,
      onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    },
    consumeLong: () => {
      const f = fired.current;
      fired.current = false;
      return f;
    },
  };
}
