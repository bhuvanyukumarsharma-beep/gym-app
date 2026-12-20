import { useMemo, useRef } from 'react';
import { BODY_VIEWBOX, HEAD_PATH, JOINT_POINTS, SHAPES, type BodySide, type BodyView } from './shapes';
import { useZoomPan } from './useZoomPan';
import { MUSCLE_BY_ID } from '@/data/seed';
import { LONG_PRESS_MS } from '@/domain/constants';
import { regionAriaLabel, regionVisual, type BodyMapState } from '@/domain/bodymap';
import { jointLabel } from '@/domain/pain';
import type { JointId, MuscleId, PainMark } from '@/types';

export interface BodyMapProps extends BodyMapState {
  view: BodyView;
  /** The muscle that was just tapped in heat map mode (drawn with a heavier edge). */
  highlight?: MuscleId | null;
  onMuscleTap?: (id: MuscleId, side: BodySide) => void;
  /** Felt mode: press and hold a muscle to open the pain sheet. */
  onMuscleLongPress?: (id: MuscleId, side: BodySide) => void;
  onJointTap?: (id: JointId, side: BodySide | null) => void;
  /** Tap on an existing pain marker. */
  onPainTap?: (mark: PainMark) => void;
  className?: string;
  /** Draw only: no tap targets (for the small maps on the exercise page). */
  readOnly?: boolean;
  /** Joints win a tap over the muscle areas around them. Without it most joint dots open the muscle (the gym map, as built). */
  jointsOnTop?: boolean;
}

/** Middle of the biggest piece of a path, for placing a pain marker. */
function centre(d: string): [number, number] {
  let best: [number, number] = [100, 200];
  let area = -1;
  for (const part of d.split('M').filter(Boolean)) {
    const n = (part.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    const xs = n.filter((_, i) => i % 2 === 0);
    const ys = n.filter((_, i) => i % 2 === 1);
    const a = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
    if (a > area) {
      area = a;
      best = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
    }
  }
  return best;
}

const sidesOf = (s: PainMark['side']): (BodySide | null)[] => (s === 'both' ? ['l', 'r'] : [s]);

/**
 * The tappable body. One drawing, five jobs, chosen by `mode` (spec Part 3). Colours come from CSS tokens.
 * Hit areas are separate transparent strokes drawn above the visible shapes, so small regions stay easy to hit.
 */
export function BodyMap(p: BodyMapProps) {
  const { view, mode } = p;
  const zoom = useZoomPan();
  const svgRef = useRef<SVGSVGElement>(null);
  const press = useRef<{ timer: number; fired: boolean } | null>(null);
  const shapes = SHAPES[view];
  const centres = useMemo(() => new Map(shapes.map((s) => [`${s.region}:${s.side}`, centre(s.d)])), [shapes]);

  const startPress = (id: MuscleId, side: BodySide) => {
    if (!p.onMuscleLongPress) return;
    const state = { timer: 0, fired: false };
    state.timer = window.setTimeout(() => {
      if (zoom.wasDrag()) return;
      state.fired = true;
      p.onMuscleLongPress?.(id, side);
    }, LONG_PRESS_MS);
    press.current = state;
  };
  const stopPress = () => press.current && window.clearTimeout(press.current.timer);
  const tap = (id: MuscleId, side: BodySide) => {
    if (press.current?.fired || zoom.wasDrag()) return;
    p.onMuscleTap?.(id, side);
  };

  const painHere = (p.pain ?? []).filter((m) => m.kind === 'muscle' || m.kind === 'joint');
  const { s, tx, ty } = zoom.view;
  const joints = mode === 'pain' &&
    JOINT_POINTS.filter((j) => j.view === view).map((j) => (
      <g key={`${j.joint}${j.side}`}>
        <circle className="joint" cx={j.cx} cy={j.cy} r="4.5" />
        <circle
          className="joint-hit"
          cx={j.cx}
          cy={j.cy}
          r="9"
          role="button"
          tabIndex={0}
          aria-label={`Mark pain in ${jointLabel(j.joint, j.side)}`}
          onClick={() => !zoom.wasDrag() && p.onJointTap?.(j.joint, j.side)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), p.onJointTap?.(j.joint, j.side))}
        />
      </g>
    ));

  return (
    <div className={`relative ${p.className ?? ''}`}>
      <svg
        ref={svgRef}
        className={`bm mx-auto h-auto w-full ${p.readOnly ? 'max-h-[34dvh]' : 'max-h-[52dvh]'}`}
        viewBox={BODY_VIEWBOX}
        role="group"
        aria-label={view === 'front' ? 'Body, front view' : 'Body, back view'}
        {...zoom.handlers}
      >
        <rect x="0" y="0" width="200" height="440" fill="transparent" onClick={zoom.backgroundTap} />
        <g transform={`translate(${tx} ${ty}) scale(${s})`}>
          <path className="head" d={HEAD_PATH[view]} pointerEvents="none" />
          {shapes.map((sh) => {
            const v = regionVisual(sh.region, p);
            const cls = ['shape', v.heat !== undefined && `heat-${v.heat}`, v.recurring && 'recurring', v.felt && `felt-${v.felt}`, v.expected && `exp-${v.expected}`, v.selection && `sel-${v.selection}`, p.highlight === sh.region && 'on']
              .filter(Boolean)
              .join(' ');
            return <path key={`${sh.region}${sh.side}`} className={cls} d={sh.d} />;
          })}

          {!p.jointsOnTop && joints}

          {!p.readOnly && shapes.map((sh) => {
            const v = regionVisual(sh.region, p);
            const label = MUSCLE_BY_ID.get(sh.region)?.label ?? sh.region;
            return (
              <path
                key={`h-${sh.region}${sh.side}`}
                className="hit"
                d={sh.d}
                data-region={sh.region}
                data-side={sh.side}
                role="button"
                tabIndex={0}
                aria-label={regionAriaLabel(label, sh.side, v)}
                onPointerDown={() => startPress(sh.region, sh.side)}
                onPointerUp={stopPress}
                onPointerLeave={stopPress}
                onPointerCancel={stopPress}
                onClick={() => tap(sh.region, sh.side)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), p.onMuscleTap?.(sh.region, sh.side))}
              />
            );
          })}

          {p.jointsOnTop && joints}

          {mode === 'pain' &&
            painHere.flatMap((m) =>
              sidesOf(m.side).flatMap((side) => {
                let pos: [number, number] | undefined;
                if (m.kind === 'joint') {
                  const j = JOINT_POINTS.find((q) => q.view === view && q.joint === m.locationId && q.side === side);
                  if (j) pos = [j.cx, j.cy];
                } else pos = centres.get(`${m.locationId}:${side}`);
                if (!pos) return [];
                return [
                  <g key={`${m.id}${side}`} role="button" tabIndex={0} aria-label={`Pain, severity ${m.severity}. Open to edit`} style={{ cursor: 'pointer', outline: 'none' }}
                    onClick={() => p.onPainTap?.(m)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), p.onPainTap?.(m))}>
                    <circle className="pain-dot" cx={pos[0]} cy={pos[1]} r="9" />
                    <text className="pain-num" x={pos[0]} y={pos[1]}>{m.severity}</text>
                  </g>,
                ];
              }),
            )}
        </g>
      </svg>
      {!p.readOnly && <div className="absolute right-1 top-1 flex flex-col gap-1">
        <button type="button" onClick={() => zoom.toggle(svgRef.current)} aria-label={s > 1.05 ? 'Reset zoom' : 'Zoom in'} className="grid size-12 place-items-center rounded-full border border-line bg-surface/90 text-[22px] font-bold leading-none">
          {s > 1.05 ? '↺' : '+'}
        </button>
      </div>}
    </div>
  );
}
