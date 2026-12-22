// The 32 skill poses (calisthenics logic 3.5, C8): exercises with `iconKey: 'cali.<pose>'` show one of these instead of their
// pattern, because a tuck and a straddle planche share a pattern but look nothing alike. Most are holds: one solid figure, no
// ghost and no arrow. All are built from the same skeleton (figure.ts) and leg shapes (poseKit.ts).
import type { CaliPose } from './caliPoses';
import type { Pose } from './figure';
import type { PatternDef } from './patterns';
import { legs, placeAt, type LegShape } from './poseKit';
import { Bar, Box, Parallettes, Pole, Wall } from './scenery';

const hold = (label: string, pose: Pose, scenery?: PatternDef['scenery'], float?: boolean): PatternDef => ({
  label, start: pose, end: pose, hold: true, arrow: null, scenery, float,
});

// ---------- planche: face down, head to the right, hands on parallettes under the waist ----------
const PLANCHE_HAND = [64, 70] as const;
const planche = (shape: LegShape): Pose =>
  placeAt({ hip: [0, 0], torso: 0, arm: { a: [112, 112] }, ...legs(shape, 180, -1) }, 'hand', PLANCHE_HAND);
const parallettes = () => <Parallettes x1={50} x2={78} />;

// ---------- levers: hanging under a bar, body level, head to the left ----------
// Front lever: face up, arms straight up to the bar. Back lever: face down, arms reaching back toward the hips.
const FL_HAND = [40, 18] as const;
const BL_HAND = [54, 22] as const;
const frontLever = (shape: LegShape): Pose => placeAt({ hip: [0, 0], torso: 180, arm: { a: [-90, -90] }, ...legs(shape, 0, -1) }, 'hand', FL_HAND);
const backLever = (shape: LegShape): Pose => placeAt({ hip: [0, 0], torso: 180, arm: { a: [-58, -58] }, ...legs(shape, 0, 1) }, 'hand', BL_HAND);
const flBar = () => <Bar y={FL_HAND[1]} x1={22} x2={62} up />;
const blBar = () => <Bar y={BL_HAND[1]} x1={36} x2={76} up />;

// ---------- L-sit: on parallettes, upright, legs out to the right ----------
const LSIT_HAND = [48, 64] as const;
const lsit = (leg: Pick<Pose, 'leg' | 'leg2' | 'footA'>, torso = -90): Pose => placeAt({ hip: [0, 0], torso, arm: { a: [90, 90] }, ...leg }, 'hand', LSIT_HAND);
const lsitBars = () => <Parallettes x1={34} x2={62} y={64} />;

// ---------- human flag: front view, body level, beside a pole on the left ----------
const POLE_X = 20;
const flag = (leg: Limb2, extra: Partial<Pose> = {}): Pose => ({
  hip: [56, 30], torso: 180, front: true, arm: { to: [POLE_X + 2, 10] }, arm2: { to: [POLE_X + 2, 52], bend: -1 }, ...leg, ...extra,
});
type Limb2 = Pick<Pose, 'leg' | 'leg2'>;
const pole = () => <Pole x={POLE_X} />;

// ---------- handstands ----------
const WALL_X = 90;

const germanHang: Pose = { hip: [67, 57], torso: -106, headTilt: 150, arm: { to: [54, 16], bend: 1 }, leg: { a: [150, 70] } };

export const POSE_DRAWINGS: Record<CaliPose, PatternDef> = {
  // planche
  planche_lean: hold('planche lean', placeAt({ hip: [0, 0], torso: -22, arm: { a: [112, 112] }, leg: { a: [158, 158] }, footA: 158 }, 'hand', [74, 82])),
  frog_stand: hold('frog stand', { hip: [42, 52], torso: 25, arm: { to: [60, 82], bend: -1 }, leg: { a: [55, 200] }, footA: 200 }),
  tuck_planche: hold('tuck planche', planche('tuck'), parallettes),
  adv_tuck_planche: hold('advanced tuck planche', planche('advTuck'), parallettes),
  straddle_planche: hold('straddle planche', planche('straddle'), parallettes),
  full_planche: hold('full planche', planche('full'), parallettes),

  // front lever
  tuck_fl: hold('tuck front lever', frontLever('tuck'), flBar, true),
  adv_tuck_fl: hold('advanced tuck front lever', frontLever('advTuck'), flBar, true),
  one_leg_fl: hold('one-leg front lever', frontLever('oneLeg'), flBar, true),
  straddle_fl: hold('straddle front lever', frontLever('straddle'), flBar, true),
  full_fl: hold('full front lever', frontLever('full'), flBar, true),

  // back lever
  german_hang: hold('German hang', germanHang, () => <Bar y={16} x1={34} x2={74} />, true),
  skin_the_cat: {
    label: 'skin the cat',
    start: { hip: [54, 16], torso: 90, arm: { to: [54, 16], bend: 1 }, leg: { a: [140, -80] } },
    end: germanHang,
    arrow: 'hip',
    float: true,
    scenery: () => <Bar y={16} x1={34} x2={74} />,
  },
  tuck_bl: hold('tuck back lever', backLever('tuck'), blBar, true),
  adv_tuck_bl: hold('advanced tuck back lever', backLever('advTuck'), blBar, true),
  one_leg_bl: hold('one-leg back lever', backLever('oneLeg'), blBar, true),
  straddle_bl: hold('straddle back lever', backLever('straddle'), blBar, true),
  full_bl: hold('full back lever', backLever('full'), blBar, true),

  // handstand
  wall_hs_chest: hold('chest-to-wall handstand', placeAt({ hip: [0, 0], torso: 90, headTilt: -28, arm: { a: [90, 90] }, leg: { a: [-90, -90] }, footA: 0 }, 'hand', [WALL_X - 9, 82]), () => <Wall x={WALL_X} />),
  wall_hs_back: hold('back-to-wall handstand', placeAt({ hip: [0, 0], torso: 104, headTilt: 30, arm: { a: [104, 104] }, leg: { a: [-72, -72] }, footA: 180 }, 'hand', [WALL_X - 24, 82]), () => <Wall x={WALL_X} />),
  wall_walk: {
    label: 'wall walk',
    start: placeAt({ hip: [0, 0], torso: 205, arm: { a: [90, 90] }, leg: { a: [18, 18] }, footA: 18 }, 'foot', [WALL_X - 6, 80]),
    end: placeAt({ hip: [0, 0], torso: 98, arm: { a: [98, 98] }, leg: { a: [-58, -58] }, footA: 30 }, 'hand', [WALL_X - 30, 82]),
    arrow: 'hand',
    scenery: () => <Wall x={WALL_X} />,
  },
  box_pike: hold('box pike hold', placeAt({ hip: [0, 0], torso: 90, headTilt: -25, arm: { a: [90, 90] }, leg: { a: [0, 0] }, footA: 0 }, 'hand', [36, 82]), () => <Box x1={64} x2={104} y={44} />),
  freestanding_hs: hold('freestanding handstand', placeAt({ hip: [0, 0], torso: 90, front: true, arm: { a: [80, 80] }, arm2: { a: [100, 100] }, leg: { a: [-87, -87] }, leg2: { a: [-93, -93] } }, 'hand', [64.6, 82])),

  // L-sit
  foot_supported_lsit: hold('foot-supported L-sit', lsit({ leg: { to: [78, 81], bend: -1 }, footA: 0 }), lsitBars),
  tuck_lsit: hold('tuck L-sit', lsit(legs('tuck', 90, -1)), lsitBars),
  one_leg_lsit: hold('one-leg L-sit', lsit({ leg: { a: [-25, 105] }, leg2: { a: [0, 0] }, footA: 0 }), lsitBars),
  lsit: hold('L-sit', lsit({ leg: { a: [0, 0] }, footA: 0 }), lsitBars),
  vsit: hold('V-sit', placeAt({ hip: [0, 0], torso: -104, arm: { a: [100, 100] }, leg: { a: [-46, -46] }, footA: -46 }, 'hand', [44, 64]), lsitBars),

  // human flag
  tuck_flag: hold('tuck flag', flag({ leg: { a: [-55, 55] }, leg2: { a: [-40, 70] } }), pole, true),
  straddle_flag: hold('straddle flag', flag({ leg: { a: [-17, -17] }, leg2: { a: [17, 17] } }), pole, true),
  full_flag: hold('full flag', flag({ leg: { a: [-2, -2] }, leg2: { a: [2, 2] } }), pole, true),
  vertical_flag: hold('vertical flag', flag({ leg: { a: [-86, -86] }, leg2: { a: [-94, -94] } }, { hip: [40, 37], torso: 90, arm: { to: [POLE_X + 2, 50], bend: -1 }, arm2: { to: [POLE_X + 2, 74], bend: 1 } }), pole, true),
};
