// The stick-and-capsule figure behind the movement pictograms. A pose is a hip position, a torso angle and the two limbs; this file
// works out where every joint is. Pure geometry, no React, so it can be tested. Canvas: 120 x 90, y grows downward, floor at y = 82.

export type P = readonly [number, number];

/** Segment lengths of the figure, in canvas units. A standing figure is about 66 tall. */
export const SEG = { torso: 22, head: 8.5, upper: 11, fore: 11, thigh: 17, shin: 17 } as const;
export const HEAD_R = 5.6;
export const FLOOR_Y = 82;

/**
 * A limb either by angles (degrees, 0 = pointing right, 90 = down, -90 = up) for its two segments,
 * or by where the hand or foot should be (the elbow or knee is worked out). `bend` picks which side the joint folds to:
 * 1 = clockwise of the line from the shoulder (or hip) to the hand (or foot), -1 = the other side.
 */
export type Limb = { a: readonly [number, number] } | { to: P; bend?: 1 | -1 };

export interface Pose {
  hip: P;
  /** Direction from the hip to the neck, in degrees. Standing up is -90. */
  torso: number;
  /** Raises the shoulders and head by this much (shrugs). */
  lift?: number;
  /** Turns the head away from the torso direction, in degrees. */
  headTilt?: number;
  arm?: Limb;
  /** The far arm. Give it for front views; side views leave it out. */
  arm2?: Limb;
  leg?: Limb;
  leg2?: Limb;
  /** Front view: the figure faces you, so no toes are drawn and a shoulder line is. */
  front?: boolean;
  /** Direction of the foot in side view (0 = flat, pointing right; negative = toes up, positive = toes down). */
  footA?: number;
}

export interface Joints {
  hip: P;
  neck: P;
  head: P;
  elbow: P;
  hand: P;
  elbow2?: P;
  hand2?: P;
  knee: P;
  foot: P;
  knee2?: P;
  foot2?: P;
  /** The tip of the foot (side view only). */
  toe?: P;
  toe2?: P;
}

export const TOE = 6.5;
const rad = (deg: number) => (deg * Math.PI) / 180;
export const dir = (deg: number): P => [Math.cos(rad(deg)), Math.sin(rad(deg))];
const add = (p: P, d: P, len: number): P => [p[0] + d[0] * len, p[1] + d[1] * len];
const dist = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Two-bone reach: where the middle joint goes so the end lands on `to` (or as near as the limb can reach). */
export function reach(origin: P, to: P, l1: number, l2: number, bend: 1 | -1): { mid: P; end: P } {
  const d = Math.min(dist(origin, to), l1 + l2 - 0.001);
  const base = Math.atan2(to[1] - origin[1], to[0] - origin[0]);
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * Math.max(d, 0.001))));
  const a = base + bend * Math.acos(cosA);
  const mid: P = [origin[0] + Math.cos(a) * l1, origin[1] + Math.sin(a) * l1];
  const end: P = d === dist(origin, to) ? to : [origin[0] + Math.cos(base) * d, origin[1] + Math.sin(base) * d];
  return { mid, end };
}

function limb(origin: P, l: Limb | undefined, l1: number, l2: number, fallback: readonly [number, number]): { mid: P; end: P } {
  if (l && 'to' in l) return reach(origin, l.to, l1, l2, l.bend ?? 1);
  const [a1, a2] = l ? l.a : fallback;
  const mid = add(origin, dir(a1), l1);
  return { mid, end: add(mid, dir(a2), l2) };
}

export function joints(pose: Pose): Joints {
  const lift = pose.lift ?? 0;
  const neck0 = add(pose.hip, dir(pose.torso), SEG.torso);
  const neck: P = [neck0[0], neck0[1] - lift];
  const head = add(neck, dir(pose.torso + (pose.headTilt ?? 0)), SEG.head);
  const arm = limb(neck, pose.arm, SEG.upper, SEG.fore, [90, 90]);
  const leg = limb(pose.hip, pose.leg, SEG.thigh, SEG.shin, [90, 90]);
  const out: Joints = { hip: pose.hip, neck, head, elbow: arm.mid, hand: arm.end, knee: leg.mid, foot: leg.end };
  if (pose.arm2) {
    const a = limb(neck, pose.arm2, SEG.upper, SEG.fore, [90, 90]);
    out.elbow2 = a.mid;
    out.hand2 = a.end;
  }
  if (pose.leg2) {
    const l = limb(pose.hip, pose.leg2, SEG.thigh, SEG.shin, [90, 90]);
    out.knee2 = l.mid;
    out.foot2 = l.end;
  }
  if (!pose.front) {
    out.toe = add(out.foot, dir(pose.footA ?? 0), TOE);
    if (out.foot2) out.toe2 = add(out.foot2, dir(pose.footA ?? 0), TOE);
  }
  return out;
}

/** Mirrors an angle left to right, for the far limb of a front view. */
export const mirror = (deg: number): number => 180 - deg;
export const mirrorLimb = (l: { a: readonly [number, number] }): { a: readonly [number, number] } => ({ a: [mirror(l.a[0]), mirror(l.a[1])] });

/** Every point of a pose, for checking that it stays on the canvas. */
export function allPoints(j: Joints): P[] {
  return [j.hip, j.neck, j.head, j.elbow, j.hand, j.knee, j.foot, ...[j.elbow2, j.hand2, j.knee2, j.foot2, j.toe, j.toe2].filter((p): p is P => !!p)];
}

/** Which parts of the figure stand for each muscle region, so the working muscles can be tinted. */
export type Part = 'torso' | 'upperArm' | 'forearm' | 'thigh' | 'shin';
export const MUSCLE_PARTS: Record<string, Part[]> = {
  chest_upper: ['torso'], chest_lower: ['torso'], lats: ['torso'], upper_back: ['torso'], traps_upper: ['torso'], lower_back: ['torso'],
  abs: ['torso'], obliques: ['torso'], hip_flexors: ['torso', 'thigh'],
  delt_front: ['upperArm'], delt_side: ['upperArm'], delt_rear: ['upperArm'], rotator_cuff: ['upperArm'], biceps: ['upperArm'], triceps: ['upperArm'],
  forearms: ['forearm'],
  glutes: ['thigh'], quads: ['thigh'], hamstrings: ['thigh'], adductors: ['thigh'], abductors: ['thigh'],
  calves: ['shin'], tibialis: ['shin'],
};

export const partsFor = (muscles: readonly string[]): Set<Part> => new Set(muscles.flatMap((m) => MUSCLE_PARTS[m] ?? []));

/** A small arrowhead at `to`, pointing along from -> to. */
export function arrowHead(from: P, to: P, size = 3.4): string {
  const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const left: P = [to[0] - Math.cos(a - 0.45) * size * 1.6, to[1] - Math.sin(a - 0.45) * size * 1.6];
  const right: P = [to[0] - Math.cos(a + 0.45) * size * 1.6, to[1] - Math.sin(a + 0.45) * size * 1.6];
  return `M${to[0].toFixed(1)} ${to[1].toFixed(1)}L${left[0].toFixed(1)} ${left[1].toFixed(1)}L${right[0].toFixed(1)} ${right[1].toFixed(1)}Z`;
}
