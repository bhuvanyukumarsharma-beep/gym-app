import type { ReactNode } from 'react';
import { HEAD_R, arrowHead, dir, joints, partsFor, type Joints, type P, type Part, type Pose } from './figure';
import { PATTERN_IDS, type Held } from './patterns';
import { resolveMovement } from './resolve';
import type { ExerciseDay } from '@/types';

export { PATTERN_IDS };

const W: Record<Part, number> = { torso: 10, upperArm: 5.6, forearm: 4.8, thigh: 7.4, shin: 5.8 };

const line = (a: P, b: P) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;

/** One body part as a capsule: a dark outline stroke with a lighter (or day coloured) stroke on top. */
function Capsule({ a, b, part, hot }: { a: P; b: P; part: Part; hot: boolean }) {
  const d = line(a, b);
  return (
    <g>
      <path className="o" d={d} strokeWidth={W[part] + 2.6} />
      <path className={hot ? 'b hot' : 'b'} d={d} strokeWidth={W[part]} />
    </g>
  );
}

function Implement({ held, j }: { held: Held; j: Joints }) {
  const hands: P[] = [j.hand, ...(j.hand2 ? [j.hand2] : [])];
  switch (held.kind) {
    case 'plate':
      return <g>{hands.slice(0, 1).map((h, i) => (<g key={i}><circle className="wt" cx={h[0]} cy={h[1]} r={6.2} /><circle className="f" cx={h[0]} cy={h[1]} r={1.4} strokeWidth={1.6} /></g>))}</g>;
    case 'dumbbell':
      return <g>{hands.map((h, i) => <circle key={i} className="wt" cx={h[0]} cy={h[1]} r={3.6} />)}</g>;
    case 'bar': {
      const [a, b] = [hands[0], hands[1] ?? hands[0]];
      const left = a[0] <= b[0] ? a : b;
      const right = a[0] <= b[0] ? b : a;
      const pad = 8;
      return (
        <g>
          <path className="f" d={line([left[0] - pad, left[1]], [right[0] + pad, right[1]])} />
          <rect className="wt" x={left[0] - pad - 3} y={left[1] - 6} width={3.2} height={12} rx={1} />
          <rect className="wt" x={right[0] + pad - 0.2} y={right[1] - 6} width={3.2} height={12} rx={1} />
        </g>
      );
    }
    case 'cable':
      return (
        <g>
          <path className="t" d={line(j.hand, held.anchor as P)} />
          <circle className="wt" cx={(held.anchor as P)[0]} cy={(held.anchor as P)[1]} r={2.8} />
        </g>
      );
    case 'handle':
      return <g>{hands.map((h, i) => <circle key={i} className="pad" cx={h[0]} cy={h[1]} r={2.2} />)}</g>;
  }
}

/** The shoulder line of a front view: across the torso, just below the neck. Upright figures get a level line. */
function shoulders(pose: Pose, j: Joints): string {
  const [ax, ay] = dir(pose.torso);
  const across: P = [-ay, ax];
  const c: P = [j.neck[0] - ax, j.neck[1] - ay];
  return line([c[0] - across[0] * 7, c[1] - across[1] * 7], [c[0] + across[0] * 7, c[1] + across[1] * 7]);
}

function Figure({ pose, tint, ghost, held }: { pose: Pose; tint: Set<Part>; ghost?: boolean; held?: Held }) {
  const j = joints(pose);
  const hot = (p: Part) => !ghost && tint.has(p);
  const far = (
    <g opacity={0.72}>
      {j.knee2 && j.foot2 && <><Capsule a={j.hip} b={j.knee2} part="thigh" hot={hot('thigh')} /><Capsule a={j.knee2} b={j.foot2} part="shin" hot={hot('shin')} /></>}
      {j.toe2 && j.foot2 && <Capsule a={j.foot2} b={j.toe2} part="shin" hot={hot('shin')} />}
      {j.elbow2 && j.hand2 && <><Capsule a={j.neck} b={j.elbow2} part="upperArm" hot={hot('upperArm')} /><Capsule a={j.elbow2} b={j.hand2} part="forearm" hot={hot('forearm')} /></>}
    </g>
  );
  return (
    <g>
      {far}
      <Capsule a={j.hip} b={j.neck} part="torso" hot={hot('torso')} />
      {pose.front && <path className="o" d={shoulders(pose, j)} strokeWidth={6} />}
      {pose.front && <path className="b" d={shoulders(pose, j)} strokeWidth={3.4} />}
      <Capsule a={j.hip} b={j.knee} part="thigh" hot={hot('thigh')} />
      <Capsule a={j.knee} b={j.foot} part="shin" hot={hot('shin')} />
      {j.toe && <Capsule a={j.foot} b={j.toe} part="shin" hot={hot('shin')} />}
      <circle className="head" cx={j.head[0]} cy={j.head[1]} r={HEAD_R} />
      <Capsule a={j.neck} b={j.elbow} part="upperArm" hot={hot('upperArm')} />
      <Capsule a={j.elbow} b={j.hand} part="forearm" hot={hot('forearm')} />
      {held && <Implement held={held} j={j} />}
    </g>
  );
}

interface Props {
  /** A movement pattern from the library (or "other"). Unknown patterns draw the generic figure. */
  pattern: string;
  /** The exercise's icon key: `cali.<pose>` shows that skill pose instead of the pattern (C8). */
  iconKey?: string;
  /** The exercise: a few have a drawing of their own where the pattern's picture would mislead (C8). */
  exerciseId?: string;
  /** The exercise's main muscles: their body parts are tinted with the day colour. */
  primary?: readonly string[];
  day?: ExerciseDay | 'other';
  width?: number;
  className?: string;
  /** Hide from screen readers when the name is already shown next to it. */
  decorative?: boolean;
}

/**
 * A simple figure doing the movement (spec "How it moves"): the end position solid, the start position as a faint ghost, and one
 * small arrow for the direction of effort. Drawn on the same 120 x 90 canvas and with the same colours as the equipment drawings.
 */
export function MovementPictogram({ pattern, iconKey, exerciseId, primary = [], day, width, className, decorative }: Props) {
  const { key, def } = resolveMovement({ pattern, iconKey, exerciseId });
  const tint = partsFor(primary);
  const start = joints(def.start);
  const end = joints(def.end);
  const arrowKey = def.arrow ?? 'hand';
  const a = start[arrowKey as keyof Joints] ?? start.hand;
  const b = end[arrowKey as keyof Joints] ?? end.hand;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const showArrow = !def.hold && def.arrow !== null && len > (def.arrowMin ?? 6);
  // Stop the arrow a little short of the end so the head does not sit on the figure.
  const k = showArrow ? (len - 2) / len : 1;
  const tip: P = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const scenery: ReactNode = def.scenery?.(end, start);
  return (
    <svg
      viewBox="0 0 120 90"
      width={width}
      height={width ? (width * 3) / 4 : undefined}
      className={`eq mv ${className ?? ''}`}
      data-day={day}
      data-pattern={key.includes('.') ? pattern : key}
      data-drawing={key}
      role={decorative ? 'presentation' : 'img'}
      aria-label={decorative ? undefined : `How it moves: ${def.label}`}
      aria-hidden={decorative || undefined}
    >
      {!def.float && <path className="gnd" d="M6 82H114" />}
      {scenery}
      {!def.hold && (
        <g className="ghost">
          <Figure pose={def.start} tint={tint} ghost held={def.held} />
        </g>
      )}
      <Figure pose={def.end} tint={tint} held={def.held} />
      {def.overlay?.(end, start)}
      {showArrow && (
        <g className="arrow">
          <path d={line(a, tip)} />
          <path className="head-a" d={arrowHead(a, tip)} />
        </g>
      )}
    </svg>
  );
}
