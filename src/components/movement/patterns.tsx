import type { ReactNode } from 'react';
import { dir, mirrorLimb, type Joints, type P, type Pose } from './figure';

// One entry per movement pattern in the exercise library (43) plus "other". Each is a start pose and an end pose of the same stick
// figure (see figure.ts), the thing it holds or pushes, and the joint the arrow follows. Angles are degrees: 0 = right, 90 = down.
// Side views face right. Front views set `front: true` and give both arms and legs.

export type Held = { kind: 'plate' | 'dumbbell' | 'bar' | 'handle' } | { kind: 'cable'; anchor: P };
export type JointKey = 'hand' | 'foot' | 'knee' | 'hip' | 'head' | 'neck' | 'toe';

export interface PatternDef {
  label: string;
  start: Pose;
  end: Pose;
  /** Equipment and scenery drawn behind the figure (a bench, a bar), from the end and start positions. */
  scenery?: (end: Joints, start: Joints) => ReactNode;
  held?: Held;
  /** The joint the arrow follows from the start to the end position. Null for no arrow. Default: the hand. */
  arrow?: JointKey | null;
  /** The arrow is left out when the joint moves less than this (default 6). */
  arrowMin?: number;
  /** No floor line (hanging, or the floor is not the point). */
  float?: boolean;
  /** Drawn over the solid figure: things the hands hold, such as rings (C8). */
  overlay?: (end: Joints, start: Joints) => ReactNode;
  /** A position to hold (C8): one solid figure, no ghost and no arrow. */
  hold?: boolean;
}

// ---------- scenery pieces, in the same drawing grammar as the equipment drawings ----------
const Slab = ({ a, b, w = 5 }: { a: P; b: P; w?: number }) => {
  const d = `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  return (
    <g>
      <path className="o" d={d} strokeWidth={w + 2.4} />
      <path className="b" d={d} strokeWidth={w} />
    </g>
  );
};
const Post = ({ x, y1, y2 }: { x: number; y1: number; y2: number }) => <path className="f" d={`M${x} ${y1}V${y2}`} />;
const Rail = ({ a, b }: { a: P; b: P }) => <path className="f" d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`} />;

const H: P = [60, 48];
const stand = (extra: Partial<Pose> = {}): Pose => ({ hip: H, torso: -90, ...extra });
/** A front view: facing you, feet a little apart, arms by angle for the right arm (the left mirrors it). */
const front = (arm: readonly [number, number], extra: Partial<Pose> = {}): Pose => ({
  hip: H, torso: -90, front: true, arm: { a: arm }, arm2: mirrorLimb({ a: arm }), leg: { a: [82, 86] }, leg2: { a: [98, 94] }, ...extra,
});

export const PATTERNS: Record<string, PatternDef> = {
  // ---------- push ----------
  press_horizontal: {
    label: 'horizontal press',
    start: { hip: [70, 58], torso: 180, arm: { a: [20, -90] }, leg: { a: [28, 90] } },
    end: { hip: [70, 58], torso: 180, arm: { a: [-90, -90] }, leg: { a: [28, 90] } },
    held: { kind: 'plate' },
    scenery: () => (
      <g>
        <Slab a={[36, 65]} b={[82, 65]} w={5} />
        <Post x={42} y1={67} y2={82} />
        <Post x={76} y1={67} y2={82} />
      </g>
    ),
  },
  press_incline: {
    label: 'incline press',
    start: { hip: [70, 58], torso: -140, arm: { a: [30, -80] }, leg: { a: [10, 90] } },
    end: { hip: [70, 58], torso: -140, arm: { a: [-65, -70] }, leg: { a: [10, 90] } },
    held: { kind: 'plate' },
    scenery: () => (
      <g>
        <Slab a={[48, 49]} b={[72, 66]} w={5} />
        <Post x={64} y1={68} y2={82} />
        <Post x={50} y1={55} y2={82} />
      </g>
    ),
  },
  press_decline: {
    label: 'decline press',
    start: { hip: [80, 50], torso: 160, arm: { a: [20, -90] }, leg: { to: [100, 50], bend: -1 } },
    end: { hip: [80, 50], torso: 160, arm: { a: [-90, -90] }, leg: { to: [100, 50], bend: -1 } },
    held: { kind: 'plate' },
    scenery: () => (
      <g>
        <Slab a={[48, 66]} b={[96, 52]} w={5} />
        <Post x={56} y1={69} y2={82} />
        <Post x={90} y1={56} y2={82} />
      </g>
    ),
  },
  pushup: {
    label: 'push-up',
    start: { hip: [48.5, 76.6], torso: -12, arm: { a: [115, 0] }, leg: { a: [168, 168] } },
    end: { hip: [51.9, 68.9], torso: -24, arm: { a: [90, 90] }, leg: { a: [156, 156] } },
    arrow: 'neck',
  },
  dip: {
    label: 'dip',
    start: { hip: [56, 60], torso: -62, arm: { a: [120, 40] }, leg: { a: [100, 165] } },
    end: { hip: [56, 48], torso: -72, arm: { a: [90, 90] }, leg: { a: [100, 165] } },
    float: true,
    arrow: 'neck',
    scenery: () => (
      <g>
        <Slab a={[56, 54]} b={[88, 54]} w={3} />
        <Post x={58} y1={56} y2={82} />
        <Post x={86} y1={56} y2={82} />
      </g>
    ),
  },
  press_vertical: {
    label: 'overhead press',
    start: stand({ arm: { a: [75, -90] } }),
    end: stand({ arm: { a: [-90, -90] } }),
    held: { kind: 'plate' },
  },
  fly: {
    label: 'fly',
    start: front([30, -25]),
    end: front([25, 155]),
    held: { kind: 'dumbbell' },
  },
  straight_arm: {
    label: 'straight-arm pulldown',
    start: stand({ torso: -82, arm: { a: [-55, -55] } }),
    end: stand({ torso: -82, arm: { a: [80, 80] } }),
    held: { kind: 'cable', anchor: [86, 4] },
  },
  raise_lateral: {
    label: 'lateral raise',
    start: front([82, 82]),
    end: front([8, 8]),
    held: { kind: 'dumbbell' },
  },
  raise_front: {
    label: 'front raise',
    start: stand({ arm: { a: [88, 88] } }),
    end: stand({ arm: { a: [0, 0] } }),
    held: { kind: 'dumbbell' },
  },
  raise_y: {
    label: 'Y raise',
    start: front([82, 82]),
    end: front([-55, -55]),
    held: { kind: 'dumbbell' },
  },
  row_upright: {
    label: 'upright row',
    start: front([75, 105]),
    end: front([-20, 150]),
    held: { kind: 'bar' },
  },
  shrug: {
    label: 'shrug',
    start: front([68, 72]),
    end: front([68, 72], { lift: 7 }),
    held: { kind: 'dumbbell' },
    arrow: 'head',
  },
  face_pull: {
    label: 'face pull',
    start: stand({ arm: { a: [0, 0] } }),
    end: stand({ arm: { a: [172, -35] } }),
    held: { kind: 'cable', anchor: [104, 24] },
  },
  rear_fly: {
    label: 'rear fly',
    start: { hip: [58, 50], torso: -30, headTilt: 25, arm: { a: [90, 90] }, leg: { a: [95, 92] } },
    end: { hip: [58, 50], torso: -30, headTilt: 25, arm: { a: [200, 200] }, leg: { a: [95, 92] } },
    held: { kind: 'dumbbell' },
  },
  external_rotation: {
    label: 'external rotation',
    start: front([92, 175], { arm2: { a: [88, 88] } }),
    end: front([92, 5], { arm2: { a: [88, 88] } }),
    held: { kind: 'handle' },
  },

  // ---------- pull ----------
  pullup: {
    label: 'pull-up',
    start: { hip: [62, 56], torso: -90, arm: { to: [62, 12] }, leg: { a: [95, 150] } },
    end: { hip: [62, 40], torso: -90, arm: { to: [62, 12], bend: -1 }, leg: { a: [95, 150] } },
    float: true,
    arrow: 'neck',
    scenery: () => (
      <g>
        <Slab a={[42, 12]} b={[82, 12]} w={3} />
        <Post x={44} y1={12} y2={30} />
        <Post x={80} y1={12} y2={30} />
      </g>
    ),
  },
  hang: {
    label: 'hang',
    start: { hip: [62, 56], torso: -90, arm: { to: [62, 12] }, leg: { a: [95, 150] } },
    end: { hip: [62, 56], torso: -90, arm: { to: [62, 12] }, leg: { a: [95, 150] } },
    float: true,
    arrow: null,
    scenery: () => (
      <g>
        <Slab a={[42, 12]} b={[82, 12]} w={3} />
        <Post x={44} y1={12} y2={30} />
        <Post x={80} y1={12} y2={30} />
      </g>
    ),
  },
  pulldown: {
    label: 'pulldown',
    start: { hip: [48, 66], torso: -95, arm: { to: [56, 14] }, leg: { a: [-8, 95] } },
    end: { hip: [48, 66], torso: -95, arm: { to: [58, 42], bend: -1 }, leg: { a: [-8, 95] } },
    held: { kind: 'cable', anchor: [60, 4] },
    scenery: () => (
      <g>
        <Slab a={[38, 71]} b={[56, 71]} w={4} />
        <Slab a={[56, 56]} b={[72, 59]} w={3} />
        <Post x={42} y1={73} y2={82} />
      </g>
    ),
  },
  row: {
    label: 'row',
    start: { hip: [46, 68], torso: -88, arm: { to: [80, 52] }, leg: { to: [76, 72], bend: -1 } },
    end: { hip: [46, 68], torso: -88, arm: { to: [50, 52], bend: 1 }, leg: { to: [76, 72], bend: -1 } },
    held: { kind: 'cable', anchor: [108, 52] },
    scenery: () => (
      <g>
        <Slab a={[34, 73]} b={[54, 73]} w={4} />
        <Slab a={[80, 64]} b={[80, 82]} w={3} />
      </g>
    ),
  },
  elbow_flexion: {
    label: 'curl',
    start: stand({ arm: { a: [90, 90] } }),
    end: stand({ arm: { a: [90, -70] } }),
    held: { kind: 'dumbbell' },
  },
  elbow_extension: {
    label: 'triceps extension',
    start: stand({ arm: { a: [90, -45] } }),
    end: stand({ arm: { a: [90, 90] } }),
    held: { kind: 'cable', anchor: [74, 6] },
  },
  wrist: {
    label: 'wrist curl',
    start: stand({ arm: { a: [70, -15] } }),
    end: stand({ arm: { a: [70, 25] } }),
    held: { kind: 'dumbbell' },
  },

  // ---------- legs ----------
  squat: {
    label: 'squat',
    start: stand({ arm: { to: [63, 27] } }),
    end: { hip: [46, 62], torso: -62, arm: { to: [59, 43] }, leg: { to: [62, 82], bend: -1 } },
    held: { kind: 'plate' },
    arrow: 'hip',
  },
  leg_press: {
    label: 'leg press',
    start: { hip: [34, 66], torso: -150, leg: { to: [56, 54], bend: -1 }, arm: { a: [60, 40] } },
    end: { hip: [34, 66], torso: -150, leg: { to: [66, 40], bend: -1 }, arm: { a: [60, 40] } },
    arrow: 'foot',
    scenery: () => (
      <g>
        <Rail a={[12, 82]} b={[94, 34]} />
        <Slab a={[30, 70]} b={[12, 58]} w={5} />
        <Slab a={[78, 44]} b={[68, 26]} w={5} />
      </g>
    ),
  },
  lunge: {
    label: 'lunge',
    start: stand({ hip: [58, 48], leg: { a: [80, 85] }, leg2: { a: [100, 95] } }),
    end: { hip: [58, 58], torso: -90, leg: { to: [74, 82], bend: 1 }, leg2: { to: [34, 80], bend: -1 }, arm: { a: [90, 90] } },
    held: { kind: 'dumbbell' },
    arrow: 'hip',
  },
  hinge: {
    label: 'hip hinge',
    start: stand({ arm: { a: [95, 95] } }),
    end: { hip: [46, 50], torso: -35, arm: { a: [95, 95] }, leg: { to: [56, 82], bend: 1 } },
    held: { kind: 'plate' },
    arrow: 'hip',
  },
  hip_thrust: {
    label: 'hip thrust',
    start: { hip: [52, 68], torso: 175, arm: { to: [54, 66] }, leg: { to: [72, 82], bend: -1 } },
    end: { hip: [52, 52], torso: 167, arm: { to: [54, 52] }, leg: { to: [72, 82], bend: -1 } },
    held: { kind: 'plate' },
    arrow: 'hip',
    scenery: () => (
      <g>
        <Slab a={[16, 65]} b={[38, 65]} w={5} />
        <Post x={22} y1={67} y2={82} />
        <Post x={34} y1={67} y2={82} />
      </g>
    ),
  },
  hip_extension: {
    label: 'hip extension',
    start: { hip: [54, 50], torso: -60, arm: { to: [80, 48] }, leg: { a: [90, 90] }, leg2: { a: [90, 90] } },
    end: { hip: [54, 50], torso: -60, arm: { to: [80, 48] }, leg: { a: [90, 90] }, leg2: { a: [135, 120] } },
    arrow: 'foot',
    scenery: () => (
      <g>
        <Slab a={[86, 30]} b={[86, 80]} w={4} />
        <Slab a={[80, 48]} b={[88, 48]} w={3} />
      </g>
    ),
  },
  hip_abduction: {
    label: 'hip abduction',
    start: front([75, 75], { leg: { a: [84, 84] }, leg2: { a: [96, 96] } }),
    end: front([75, 75], { leg: { a: [45, 45] }, leg2: { a: [96, 96] } }),
    arrow: 'foot',
  },
  hip_adduction: {
    label: 'hip adduction',
    start: front([75, 75], { leg: { a: [45, 45] }, leg2: { a: [96, 96] } }),
    end: front([75, 75], { leg: { a: [95, 95] }, leg2: { a: [96, 96] } }),
    arrow: 'foot',
  },
  knee_extension: {
    label: 'leg extension',
    start: { hip: [50, 60], torso: -100, arm: { to: [52, 64] }, leg: { a: [0, 90] } },
    end: { hip: [50, 60], torso: -100, arm: { to: [52, 64] }, leg: { a: [0, 0] } },
    arrow: 'foot',
    scenery: () => (
      <g>
        <Slab a={[42, 65]} b={[68, 65]} w={4} />
        <Slab a={[40, 58]} b={[44, 34]} w={4} />
        <Post x={46} y1={67} y2={82} />
        <Slab a={[82, 56]} b={[86, 64]} w={3} />
      </g>
    ),
  },
  knee_flexion: {
    label: 'leg curl',
    start: { hip: [58, 62], torso: 180, arm: { a: [120, 60] }, leg: { a: [0, 0] } },
    end: { hip: [58, 62], torso: 180, arm: { a: [120, 60] }, leg: { a: [0, -115] } },
    arrow: 'foot',
    scenery: () => (
      <g>
        <Slab a={[26, 68]} b={[78, 68]} w={4} />
        <Post x={32} y1={70} y2={82} />
        <Post x={72} y1={70} y2={82} />
      </g>
    ),
  },
  calf_raise: {
    label: 'calf raise',
    start: stand({ arm: { a: [90, 90] } }),
    end: stand({ hip: [60, 44], arm: { a: [90, 90] }, footA: 50 }),
    held: { kind: 'dumbbell' },
    arrow: 'hip',
    arrowMin: 3,
  },
  tib_raise: {
    label: 'tibialis raise',
    start: stand({ torso: -84, arm: { a: [90, 90] } }),
    end: stand({ torso: -84, arm: { a: [90, 90] }, footA: -45 }),
    arrow: 'toe',
    arrowMin: 2.5,
    scenery: () => <Slab a={[47, 14]} b={[47, 82]} w={3} />,
  },
  back_extension: {
    label: 'back extension',
    start: { hip: [56, 52], torso: 35, arm: { a: [40, 160] }, leg: { a: [188, 188] } },
    end: { hip: [56, 52], torso: -8, arm: { a: [40, 160] }, leg: { a: [188, 188] } },
    arrow: 'head',
    scenery: () => (
      <g>
        <Slab a={[48, 58]} b={[64, 58]} w={4} />
        <Rail a={[52, 60]} b={[40, 82]} />
        <Rail a={[60, 60]} b={[76, 82]} />
      </g>
    ),
  },
  carry: {
    label: 'carry',
    start: stand({ hip: [54, 48], arm: { a: [100, 100] }, leg: { a: [70, 100] }, leg2: { a: [110, 80] } }),
    end: stand({ hip: [64, 48], arm: { a: [100, 100] }, leg: { a: [110, 80] }, leg2: { a: [70, 100] } }),
    held: { kind: 'dumbbell' },
    arrow: 'hip',
  },

  // ---------- core ----------
  anti_extension: {
    label: 'plank',
    start: { hip: [50, 60], torso: -12, arm: { a: [90, 0] }, leg: { a: [168, 168] } },
    end: { hip: [50, 70], torso: -12, arm: { a: [90, 0] }, leg: { a: [168, 168] } },
    arrow: 'hip',
  },
  anti_lateral: {
    label: 'side plank',
    start: { hip: [48, 66], torso: -25, arm: { a: [90, 90] }, leg: { a: [160, 155] } },
    end: { hip: [48, 56], torso: -25, arm: { a: [90, 90] }, leg: { a: [160, 155] } },
    arrow: 'hip',
  },
  anti_rotation: {
    label: 'Pallof press',
    start: stand({ arm: { a: [55, 175] } }),
    end: stand({ arm: { a: [0, 0] } }),
    held: { kind: 'cable', anchor: [10, 34] },
  },
  core_flexion: {
    label: 'crunch',
    start: { hip: [70, 74], torso: 180, arm: { a: [-150, -60] }, leg: { a: [-50, 80] } },
    end: { hip: [70, 74], torso: -155, arm: { a: [-150, -60] }, leg: { a: [-50, 80] } },
    arrow: 'head',
  },
  leg_raise: {
    label: 'leg raise',
    start: { hip: [60, 48], torso: -90, arm: { to: [60, 8] }, leg: { a: [90, 90] } },
    end: { hip: [60, 48], torso: -90, arm: { to: [60, 8] }, leg: { a: [8, 5] } },
    float: true,
    arrow: 'foot',
    scenery: () => <Slab a={[40, 8]} b={[80, 8]} w={3} />,
  },
  rotation: {
    label: 'rotation',
    start: stand({ torso: -88, arm: { to: [80, 14] } }),
    end: stand({ torso: -100, arm: { to: [44, 62] } }),
    held: { kind: 'cable', anchor: [106, 6] },
  },

  // ---------- anything else ----------
  other: {
    label: 'movement',
    start: front([86, 86]),
    end: front([20, 20]),
  },
};

export const PATTERN_IDS: string[] = Object.keys(PATTERNS).filter((k) => k !== 'other');

/** The definition for a pattern; anything unknown draws the generic figure. */
export const patternDef = (pattern: string): PatternDef => PATTERNS[pattern] ?? PATTERNS.other;

// keep `dir` referenced for scenery helpers that need directions
void dir;
