import { useCallback, useRef, useState, type PointerEvent as RPointerEvent } from 'react';

const W = 200;
const H = 440;
const MAX = 3;
/** Finger movement (px) that turns a tap into a drag. */
const DRAG_PX = 6;

export interface View {
  s: number;
  tx: number;
  ty: number;
}
const clamp = (v: View): View => {
  const s = Math.min(MAX, Math.max(1, v.s));
  return { s, tx: Math.min(0, Math.max(W * (1 - s), v.tx)), ty: Math.min(0, Math.max(H * (1 - s), v.ty)) };
};

/** Pinch, drag and double-tap zoom for the body map, using pointer events only. */
export function useZoomPan() {
  const [view, setView] = useState<View>({ s: 1, tx: 0, ty: 0 });
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number } | null>(null);
  const moved = useRef(false);
  const lastBgTap = useRef(0);

  const unit = (el: Element) => W / el.getBoundingClientRect().width; // px → viewBox units

  const zoomAt = useCallback((el: Element, cx: number, cy: number, factor: number) => {
    const r = el.getBoundingClientRect();
    const u = W / r.width;
    const px = (cx - r.left) * u;
    const py = (cy - r.top) * u;
    setView((v) => {
      const s = Math.min(MAX, Math.max(1, v.s * factor));
      const k = s / v.s;
      return clamp({ s, tx: px - (px - v.tx) * k, ty: py - (py - v.ty) * k });
    });
  }, []);

  const onPointerDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (ptrs.current.size === 0) moved.current = false;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) };
      moved.current = true;
    }
  };

  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    const p = ptrs.current.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (ptrs.current.size === 2 && pinch.current) {
      ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...ptrs.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current.dist > 0) zoomAt(e.currentTarget, (a.x + b.x) / 2, (a.y + b.y) / 2, dist / pinch.current.dist);
      pinch.current = { dist };
      return;
    }
    if (Math.hypot(dx, dy) > DRAG_PX) {
      moved.current = true;
      if (view.s > 1) {
        const u = unit(e.currentTarget);
        ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        setView((v) => clamp({ ...v, tx: v.tx + dx * u, ty: v.ty + dy * u }));
      }
    }
  };

  const end = (e: RPointerEvent<SVGSVGElement>) => {
    ptrs.current.delete(e.pointerId);
    if (ptrs.current.size < 2) pinch.current = null;
  };

  /** True when the last gesture was a drag or pinch, so the tap that follows must be ignored. */
  const wasDrag = () => moved.current;

  /** Tap on empty background: two within 300 ms zoom in (or back out). */
  const backgroundTap = (e: { currentTarget: Element; clientX: number; clientY: number }) => {
    if (moved.current) return;
    const t = Date.now();
    if (t - lastBgTap.current < 300) {
      if (view.s > 1.05) setView({ s: 1, tx: 0, ty: 0 });
      else zoomAt((e.currentTarget as SVGElement).ownerSVGElement ?? e.currentTarget, e.clientX, e.clientY, 2);
      lastBgTap.current = 0;
    } else lastBgTap.current = t;
  };

  const reset = () => setView({ s: 1, tx: 0, ty: 0 });
  const toggle = (svg: Element | null) => {
    if (!svg) return;
    if (view.s > 1.05) reset();
    else {
      const r = svg.getBoundingClientRect();
      zoomAt(svg, r.left + r.width / 2, r.top + r.height / 2, 2);
    }
  };

  return { view, reset, toggle, wasDrag, backgroundTap, handlers: { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end } };
}
