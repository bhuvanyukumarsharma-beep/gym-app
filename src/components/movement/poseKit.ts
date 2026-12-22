// Shared limb shapes for the calisthenics pictograms (C8), on top of figure.ts. Every skill pose is built from these, so a tuck
// front lever, a tuck back lever and a tuck planche fold the legs the same way and all the figures keep the same proportions.
// Pure geometry, no React.
import { joints, type Joints, type Limb, type P, type Pose } from './figure';

/** How the legs are held in a skill: knees to the chest, a flat-back tuck, one leg out, legs apart, or legs together. */
export type LegShape = 'tuck' | 'advTuck' | 'oneLeg' | 'straddle' | 'full';

/** Hip and knee bend for each shape, in degrees (0 = straight). */
export const LEG_BEND: Record<'tuck' | 'advTuck' | 'oneLegBent', { hip: number; knee: number }> = {
  tuck: { hip: 135, knee: 150 },
  advTuck: { hip: 90, knee: 90 },
  oneLegBent: { hip: 115, knee: 130 },
};
/** How far each leg turns away from the body line in a straddle, so the legs read as apart in a side view. */
export const STRADDLE_SPREAD = 10;

const angleLimb = (thigh: number, shin: number): Limb => ({ a: [thigh, shin] });

/**
 * The legs for a shape. `body` is the direction from the neck to the hip (where straight legs point); `chest` is +1 or -1 for
 * the side the chest faces, measured as a turn from `body` (+1 = clockwise on screen, y grows downward). Knees fold toward the chest.
 * Returns the near leg, the far leg when there is one, and the foot angle for pointed toes.
 */
export function legs(shape: LegShape, body: number, chest: 1 | -1): Pick<Pose, 'leg' | 'leg2' | 'footA'> {
  const bent = (b: { hip: number; knee: number }) => {
    const thigh = body + chest * b.hip;
    const shin = thigh - chest * b.knee;
    return { limb: angleLimb(thigh, shin), foot: shin };
  };
  switch (shape) {
    case 'full':
      return { leg: angleLimb(body, body), footA: body };
    case 'straddle':
      return {
        leg: angleLimb(body + chest * STRADDLE_SPREAD, body + chest * STRADDLE_SPREAD),
        leg2: angleLimb(body - chest * STRADDLE_SPREAD, body - chest * STRADDLE_SPREAD),
        footA: body,
      };
    case 'oneLeg': {
      const b = bent(LEG_BEND.oneLegBent);
      return { leg: b.limb, leg2: angleLimb(body, body), footA: body };
    }
    case 'tuck':
    case 'advTuck': {
      const b = bent(LEG_BEND[shape]);
      return { leg: b.limb, footA: b.foot };
    }
  }
}

/** Moves a pose so that one of its joints lands exactly on `at` (hands on a bar, feet on the floor). */
export function placeAt(pose: Pose, joint: keyof Joints, at: P): Pose {
  const j = joints(pose)[joint];
  if (!j) return pose;
  return { ...pose, hip: [pose.hip[0] + at[0] - j[0], pose.hip[1] + at[1] - j[1]] };
}

/** The angle in degrees from a to b (0 = right, 90 = down). */
export const angleTo = (a: P, b: P): number => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
