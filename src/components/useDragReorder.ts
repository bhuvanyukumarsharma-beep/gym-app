import { useRef, useState, type PointerEvent } from 'react';
import { indexFromY, moveItem } from '@/domain/reorder';

export interface DragState {
  id: string;
  /** Slot the card would drop into right now. */
  to: number;
  /** How far the card has been dragged, in pixels. */
  dy: number;
}

const EDGE_PX = 90;
const SCROLL_PX = 14;

/**
 * Drag cards up and down by a handle, with pointer events and no library.
 * Give each card `register(id)` as its ref and its handle `handleProps(id)`. The handle needs `touch-none`.
 * The page scrolls when you hold a card near the top or bottom of the screen.
 */
export function useDragReorder(ids: readonly string[], onReorder: (next: string[]) => void) {
  const nodes = useRef(new Map<string, HTMLElement>());
  const snapshot = useRef<{ top: number; bottom: number }[]>([]);
  const startY = useRef(0);
  const [drag, setDrag] = useState<DragState | null>(null);

  const pageY = (e: PointerEvent) => e.clientY + window.scrollY;

  return {
    drag,
    register: (id: string) => (el: HTMLElement | null) => {
      if (el) nodes.current.set(id, el);
      else nodes.current.delete(id);
    },
    handleProps: (id: string) => ({
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        // Where every card sits on the page right now, so the slots do not move while one card is dragged.
        snapshot.current = ids.map((i) => {
          const r = nodes.current.get(i)?.getBoundingClientRect();
          return { top: (r?.top ?? 0) + window.scrollY, bottom: (r?.bottom ?? 0) + window.scrollY };
        });
        startY.current = pageY(e);
        const from = ids.indexOf(id);
        setDrag({ id, to: from, dy: 0 });
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        if (!drag) return;
        if (e.clientY < EDGE_PX) window.scrollBy(0, -SCROLL_PX);
        else if (e.clientY > window.innerHeight - EDGE_PX) window.scrollBy(0, SCROLL_PX);
        setDrag({ id, to: indexFromY(pageY(e), snapshot.current), dy: pageY(e) - startY.current });
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => {
        if (!drag) return;
        e.currentTarget.releasePointerCapture?.(e.pointerId);
        const from = ids.indexOf(id);
        if (drag.to !== from) onReorder(moveItem(ids, from, drag.to));
        setDrag(null);
      },
      onPointerCancel: () => setDrag(null),
    }),
  };
}
