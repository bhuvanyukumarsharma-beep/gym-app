// Drawings for exercises whose pattern picture would mislead (C8, approved extra A): a pike push-up is not a standing overhead
// press, a wall sit is not a barbell squat, and 13 stretches should not share one picture. The seed is read-only, so the link is
// made here by exercise id. Bodyweight moves never hold a weight. Same skeleton and style as every other pictogram.
import type { Joints, Pose } from './figure';
import { CALI_PATTERNS } from './caliPatterns';
import { PATTERNS, type PatternDef } from './patterns';
import { placeAt } from './poseKit';
import { BandLine, Bar, Bench, Box, SliderPad, StandBar, Wall } from './scenery';

export interface ExerciseDrawing {
  def: PatternDef;
  /** The exercises (seed ids) that show this drawing. */
  exercises: readonly string[];
}

const move = (label: string, start: Pose, end: Pose, extra: Partial<PatternDef> = {}): PatternDef => ({ label, start, end, ...extra });
const hold = (label: string, pose: Pose, extra: Partial<PatternDef> = {}): PatternDef => ({ label, start: pose, end: pose, hold: true, arrow: null, ...extra });

const plankTop: Pose = { hip: [51.9, 68.9], torso: -24, arm: { a: [90, 90] }, leg: { a: [156, 156] }, footA: 156 };
const standing = (extra: Partial<Pose> = {}): Pose => ({ hip: [60, 48], torso: -90, arm: { a: [90, 90] }, ...extra });
const fronting = (extra: Partial<Pose> = {}): Pose => ({
  hip: [60, 48], torso: -90, front: true, arm: { a: [82, 82] }, arm2: { a: [98, 98] }, leg: { a: [84, 86] }, leg2: { a: [96, 94] }, ...extra,
});

// Handstand push-up: back to the wall, from straight arms to the head near the floor.
const hspu = (handY: number): Pick<PatternDef, 'start' | 'end'> => {
  const top = placeAt({ hip: [0, 0], torso: 98, headTilt: 30, arm: { a: [98, 98] }, leg: { a: [-80, -80] }, footA: 180 }, 'hand', [72, handY]);
  const neck: [number, number] = [70, handY - 13];
  const bottom: Pose = { hip: [neck[0] + 3.1, neck[1] - 21.8], torso: 98, headTilt: 30, arm: { to: [72, handY], bend: 1 }, leg: { a: [-80, -80] }, footA: 180 };
  return { start: top, end: bottom };
};

// Inverted row under a low bar, heels on the floor.
const ROW_BAR = 47;
const rowStart = placeAt({ hip: [0, 0], torso: -16, arm: { to: [86, ROW_BAR], bend: -1 }, leg: { a: [164, 164] }, footA: -70 }, 'foot', [26, 82]);
const rowEnd: Pose = { hip: [56.2, 67.6], torso: -26, arm: { to: [86, ROW_BAR], bend: -1 }, leg: { a: [154, 154] }, footA: -70 };

// Lying on the back, head to the left.
const supine = (extra: Partial<Pose> = {}): Pose => ({ hip: [64, 76], torso: 180, arm: { a: [6, 0] }, ...extra });
// Lying face down, head to the right.
const prone = (torso: number, arm: number, leg: number): Pose => ({ hip: [50, 76], torso, arm: { a: [arm, arm] }, leg: { a: [leg, leg] }, footA: leg });

const bridgeTop: Pose = { hip: [52, 60], torso: 150, arm: { a: [16, 2] }, leg: { to: [72, 82], bend: -1 }, footA: 0 };
const quad = (hipX: number, extra: Partial<Pose> = {}): Pose => ({ hip: [hipX, 60], torso: 0, arm: { a: [90, 90] }, leg: { a: [98, 180] }, footA: 180, ...extra });

// Rings: the strap behind the figure, the ring itself over the hand that grips it.
const ringStrap = (end: Joints) => <path className="t" d={`M${end.hand[0]} 2V${end.hand[1]}`} />;
const ringLoop = (end: Joints) => <circle className="f" cx={end.hand[0]} cy={end.hand[1]} r={4.2} strokeWidth={2.4} />;
const rings = { scenery: ringStrap, overlay: ringLoop };

export const EXERCISE_DRAWINGS: Record<string, ExerciseDrawing> = {
  // ---------- push ----------
  wall_push_up: {
    exercises: ['wall_push_up'],
    def: move('wall push-up',
      { hip: [56, 46], torso: -66, arm: { a: [-10, -10] }, leg: { to: [46, 81], bend: 1 }, footA: 0 },
      { hip: [62, 44], torso: -58, arm: { to: [94, 28], bend: 1 }, leg: { to: [46, 81], bend: 1 }, footA: 0 },
      { arrow: 'neck', scenery: () => <Wall x={96} /> }),
  },
  knee_push_up: {
    exercises: ['knee_push_up'],
    def: move('knee push-up',
      placeAt({ hip: [0, 0], torso: -28, arm: { a: [90, 90] }, leg: { a: [148, 180] }, footA: 180 }, 'hand', [72, 82]),
      placeAt({ hip: [0, 0], torso: -14, arm: { to: [72, 82], bend: 1 }, leg: { a: [160, 180] }, footA: 180 }, 'knee', [42, 78]),
      { arrow: 'neck' }),
  },
  incline_push_up: {
    exercises: ['incline_push_up', 'one_arm_push_up_incline'],
    def: move('incline push-up',
      placeAt({ hip: [0, 0], torso: -38, arm: { a: [90, 90] }, leg: { a: [142, 142] }, footA: 142 }, 'hand', [78, 62]),
      placeAt({ hip: [0, 0], torso: -30, arm: { to: [78, 62], bend: 1 }, leg: { a: [150, 150] }, footA: 150 }, 'foot', [28, 80]),
      { arrow: 'neck', scenery: () => <Bench x1={66} x2={110} /> }),
  },
  decline_push_up: {
    exercises: ['decline_push_up'],
    def: move('decline push-up',
      { hip: [58, 60], torso: 0, arm: { a: [90, 90] }, leg: { a: [180, 180] }, footA: 100 },
      { hip: [57.4, 66.2], torso: 10.5, arm: { to: [80, 82], bend: 1 }, leg: { a: [190.5, 190.5] }, footA: 100 },
      { arrow: 'neck', scenery: () => <Bench x1={4} x2={34} /> }),
  },
  pike_push_up: {
    exercises: ['pike_push_up'],
    def: move('pike push-up',
      { hip: [66, 50], torso: 118, headTilt: -20, arm: { to: [40, 82] }, leg: { to: [82, 82] }, footA: 30 },
      { hip: [62, 54], torso: 150, headTilt: -20, arm: { to: [40, 82], bend: -1 }, leg: { to: [82, 82] }, footA: 30 },
      { arrow: 'head' }),
  },
  elevated_pike_push_up: {
    exercises: ['elevated_pike_push_up'],
    def: move('elevated pike push-up',
      { hip: [66, 40], torso: 105, headTilt: -20, arm: { to: [52, 82] }, leg: { to: [92, 59] }, footA: 0 },
      { hip: [60, 48], torso: 128, headTilt: -20, arm: { to: [52, 82], bend: -1 }, leg: { to: [92, 59] }, footA: 0 },
      { arrow: 'head', scenery: () => <Bench x1={84} x2={116} /> }),
  },
  wall_hspu: {
    exercises: ['handstand_push_up', 'wall_hspu_negative'],
    def: { label: 'handstand push-up', ...hspu(82), arrow: 'head', scenery: () => <Wall x={92} /> },
  },
  deficit_hspu: {
    exercises: ['deficit_hspu'],
    def: { label: 'deficit handstand push-up', ...hspu(77), arrow: 'head', scenery: () => <g><Wall x={92} /><StandBar y={77} x1={58} x2={84} /></g> },
  },
  freestanding_hspu: {
    exercises: ['freestanding_hspu'],
    def: move('freestanding handstand push-up',
      placeAt({ hip: [0, 0], torso: 90, front: true, arm: { a: [80, 80] }, arm2: { a: [100, 100] }, leg: { a: [-87, -87] }, leg2: { a: [-93, -93] } }, 'hand', [63.8, 82]),
      { hip: [60, 50], torso: 90, front: true, arm: { to: [67, 82], bend: -1 }, arm2: { to: [53, 82], bend: 1 }, leg: { a: [-87, -87] }, leg2: { a: [-93, -93] } },
      { arrow: 'neck' }),
  },
  ring_support: {
    exercises: ['ring_support_hold'],
    def: { ...CALI_PATTERNS.support_hold, label: 'ring support hold', ...rings },
  },
  ring_dip: {
    exercises: ['ring_dip'],
    def: { ...PATTERNS.dip, label: 'ring dip', ...rings },
  },
  scap_push_up: {
    exercises: ['scapular_push_up'],
    def: move('scapular push-up', { ...plankTop, lift: -3, arm: { to: [72, 82] } }, { ...plankTop, lift: 3, arm: { to: [72, 82] } }, { arrow: 'neck', arrowMin: 2 }),
  },

  // ---------- pull ----------
  flexed_hang: {
    exercises: ['flexed_arm_hang'],
    def: hold('flexed-arm hang', { hip: [62, 40], torso: -90, arm: { to: [62, 12], bend: -1 }, leg: { a: [95, 150] } }, { float: true, scenery: () => <Bar y={12} x1={42} x2={82} /> }),
  },
  l_sit_pull_up: {
    exercises: ['l_sit_pull_up'],
    def: move('L-sit pull-up',
      { hip: [62, 56], torso: -90, arm: { to: [62, 12] }, leg: { a: [0, 0] }, footA: 0 },
      { hip: [62, 40], torso: -90, arm: { to: [62, 12], bend: -1 }, leg: { a: [0, 0] }, footA: 0 },
      { arrow: 'neck', float: true, scenery: () => <Bar y={12} x1={42} x2={82} /> }),
  },
  ring_muscle_up: {
    exercises: ['ring_muscle_up'],
    def: { ...CALI_PATTERNS.muscle_up, label: 'ring muscle-up', ...rings },
  },
  inverted_row: {
    exercises: ['inverted_row', 'incline_row', 'archer_row', 'one_arm_inverted_row'],
    def: move('inverted row', rowStart, rowEnd, { arrow: 'neck', scenery: () => <StandBar y={ROW_BAR} x1={72} x2={106} /> }),
  },
  feet_up_row: {
    exercises: ['feet_elevated_row'],
    def: move('feet-up row',
      placeAt({ hip: [0, 0], torso: 2, arm: { to: [86, 44], bend: -1 }, leg: { a: [182, 182] }, footA: -70 }, 'foot', [22, 59]),
      placeAt({ hip: [0, 0], torso: -12, arm: { to: [86, 44], bend: -1 }, leg: { a: [168, 168] }, footA: -70 }, 'foot', [22, 59]),
      { arrow: 'neck', scenery: () => <g><StandBar y={44} x1={72} x2={106} /><Bench x1={4} x2={34} y={62} /></g> }),
  },
  backpack_row: {
    exercises: ['backpack_row'],
    def: move('bent-over row',
      { hip: [46, 50], torso: -30, arm: { a: [95, 95] }, leg: { to: [56, 82], bend: 1 } },
      { hip: [46, 50], torso: -30, arm: { a: [160, 75] }, leg: { to: [56, 82], bend: 1 } },
      { arrow: 'hand', overlay: (end) => <rect className="pad" x={end.hand[0] - 5} y={end.hand[1] - 2} width={10} height={12} rx={3} /> }),
  },
  prone_raise: {
    exercises: ['prone_ytw', 'reverse_snow_angel'],
    def: move('lying arm raise', prone(-3, -3, 180), prone(-8, -30, 180), { arrow: 'hand' }),
  },

  // ---------- legs ----------
  pistol: {
    exercises: ['pistol_squat', 'box_pistol', 'assisted_pistol'],
    def: move('one-leg squat',
      standing({ arm: { a: [0, 0] }, leg: { a: [90, 90] }, leg2: { a: [62, 70] }, footA: 0 }),
      { hip: [52, 70], torso: -68, arm: { a: [-4, -4] }, leg: { to: [62, 82], bend: -1 }, leg2: { a: [-6, -6] }, footA: 0 },
      { arrow: 'hip' }),
  },
  shrimp: {
    exercises: ['shrimp_squat'],
    def: move('shrimp squat',
      standing({ arm: { a: [0, 0] }, leg: { a: [90, 90] }, leg2: { a: [100, 170] }, footA: 0 }),
      { hip: [56, 62], torso: -72, arm: { a: [-6, -6] }, leg: { to: [66, 82], bend: -1 }, leg2: { a: [120, 180] }, footA: 0 },
      { arrow: 'hip' }),
  },
  sissy: {
    exercises: ['sissy_squat'],
    def: move('sissy squat',
      standing({ arm: { a: [0, 0] }, footA: 0 }),
      { hip: [64.2, 56.1], torso: -125, arm: { a: [10, 10] }, leg: { to: [62, 82], bend: 1 }, footA: 20 },
      { arrow: 'knee' }),
  },
  wall_sit: {
    exercises: ['wall_sit'],
    def: hold('wall sit', { hip: [42, 65], torso: -90, arm: { a: [60, 20] }, leg: { a: [0, 90] }, footA: 0 }, { scenery: () => <Wall x={34} side={-1} /> }),
  },
  glute_bridge: {
    exercises: ['bw_glute_bridge', 'single_leg_glute_bridge'],
    def: move('glute bridge', { hip: [52, 75], torso: 180, arm: { a: [4, 0] }, leg: { to: [72, 82], bend: -1 }, footA: 0 }, bridgeTop, { arrow: 'hip' }),
  },
  step_up: {
    exercises: ['bw_step_up'],
    def: move('step-up',
      { hip: [46, 48], torso: -90, arm: { a: [90, 90] }, leg: { to: [72, 68], bend: -1 }, leg2: { a: [94, 94] }, footA: 0 },
      { hip: [74, 35], torso: -90, arm: { a: [90, 90] }, leg: { a: [90, 90] }, leg2: { a: [104, 112] }, footA: 0 },
      { arrow: 'hip', scenery: () => <Box x1={62} x2={104} y={71} /> }),
  },
  single_leg_rdl: {
    exercises: ['bw_single_leg_rdl'],
    def: move('one-leg hip hinge',
      standing({ leg: { a: [90, 90] }, leg2: { a: [96, 100] }, footA: 0 }),
      { hip: [54, 48], torso: -8, headTilt: 10, arm: { a: [88, 88] }, leg: { to: [58, 82], bend: 1 }, leg2: { a: [176, 176] }, footA: 0 },
      { arrow: 'head' }),
  },
  nordic: {
    exercises: ['nordic_curl', 'nordic_negative'],
    def: move('Nordic curl',
      placeAt({ hip: [0, 0], torso: -90, arm: { a: [70, 10] }, leg: { a: [90, 180] }, footA: 180 }, 'knee', [42, 78]),
      placeAt({ hip: [0, 0], torso: -38, arm: { a: [70, 10] }, leg: { a: [142, 180] }, footA: 180 }, 'knee', [42, 78]),
      { arrow: 'head', scenery: () => <rect className="pad" x={16} y={70} width={10} height={12} rx={3} /> }),
  },
  walkout: {
    exercises: ['hamstring_walkout'],
    def: move('hamstring walkout', bridgeTop, { hip: [54, 68], torso: 162, arm: { a: [10, 2] }, leg: { to: [88, 82], bend: -1 }, footA: 0 }, { arrow: 'foot' }),
  },
  slider_curl: {
    exercises: ['slider_leg_curl', 'single_leg_slider_curl'],
    def: move('slider leg curl', { hip: [54, 68], torso: 162, arm: { a: [10, 2] }, leg: { to: [88, 82], bend: -1 }, footA: 0 }, bridgeTop,
      { arrow: 'foot', scenery: (end, start) => <g><SliderPad at={[end.foot[0] + 3, 81]} /><SliderPad at={[start.foot[0] + 3, 81]} /></g> }),
  },
  superman: {
    exercises: ['floor_back_extension'],
    def: move('superman', prone(-3, -3, 180), prone(-14, -20, 172), { arrow: 'head' }),
  },
  copenhagen: {
    exercises: ['copenhagen_plank', 'copenhagen_short'],
    def: hold('Copenhagen plank',
      { hip: [62, 64], torso: -160, front: true, arm: { to: [37, 80] }, arm2: { a: [40, 110] }, leg: { a: [-10.6, -10.6] }, leg2: { a: [70, 170] } },
      { scenery: () => <Bench x1={86} x2={116} y={58} /> }),
  },

  // ---------- core ----------
  hollow: {
    exercises: ['hollow_hold', 'hollow_body_rock'],
    def: hold('hollow hold', { hip: [60, 75], torso: -167, arm: { a: [-167, -167] }, leg: { a: [-14, -14] }, footA: -14 }),
  },
  dead_bug: {
    exercises: ['dead_bug'],
    def: move('dead bug',
      supine({ arm: { a: [-90, -90] }, leg: { a: [-90, 0] }, leg2: { a: [-90, 0] }, footA: 0 }),
      supine({ arm: { a: [-165, -165] }, leg: { a: [-8, -8] }, leg2: { a: [-90, 0] }, footA: -8 }),
      { arrow: 'foot' }),
  },
  lying_leg_raise: {
    exercises: ['lying_leg_raise', 'reverse_crunch'],
    def: move('lying leg raise', supine({ leg: { a: [-6, -6] }, footA: -6 }), supine({ leg: { a: [-88, -88] }, footA: -88 }), { arrow: 'foot' }),
  },
  windshield_wiper: {
    exercises: ['windshield_wiper'],
    def: move('windshield wiper',
      { hip: [60, 52], torso: -90, front: true, arm: { to: [69, 12] }, arm2: { to: [51, 12] }, leg: { a: [-150, -150] }, leg2: { a: [-145, -145] } },
      { hip: [60, 52], torso: -90, front: true, arm: { to: [69, 12] }, arm2: { to: [51, 12] }, leg: { a: [-30, -30] }, leg2: { a: [-35, -35] } },
      { arrow: 'foot', float: true, scenery: () => <Bar y={12} x1={36} x2={84} up /> }),
  },

  // ---------- conditioning and jumps ----------
  mountain_climber: {
    exercises: ['mountain_climber'],
    def: move('mountain climber', { ...plankTop, leg2: { a: [156, 156] } }, { ...plankTop, leg: { a: [15, 165] }, leg2: { a: [156, 156] } }, { arrow: 'knee' }),
  },
  jumping_jack: {
    exercises: ['jumping_jack'],
    def: move('jumping jack',
      fronting(),
      fronting({ hip: [60, 51], arm: { a: [-45, -60] }, arm2: { a: [-135, -120] }, leg: { a: [66, 66] }, leg2: { a: [114, 114] } }),
      { arrow: 'hand' }),
  },
  high_knees: {
    exercises: ['high_knees'],
    def: move('high knees',
      standing({ arm: { a: [100, 60] }, leg: { a: [90, 90] }, leg2: { a: [92, 92] }, footA: 0 }),
      standing({ hip: [60, 46], arm: { a: [60, -40] }, leg: { a: [-4, 90] }, leg2: { a: [92, 92] }, footA: 30 }),
      { arrow: 'knee' }),
  },
  bear_crawl: {
    exercises: ['bear_crawl'],
    def: move('bear crawl',
      { hip: [36, 60], torso: -3, arm: { to: [56, 82] }, leg: { a: [60, 150] }, leg2: { a: [40, 170] }, footA: 150 },
      { hip: [50, 60], torso: -3, arm: { to: [76, 82] }, leg: { a: [60, 150] }, leg2: { a: [80, 160] }, footA: 150 },
      { arrow: 'hip' }),
  },
  skater_hop: {
    exercises: ['skater_hop'],
    def: move('skater hop',
      { hip: [42, 54], torso: -104, front: true, arm: { a: [40, 40] }, arm2: { a: [100, 110] }, leg: { to: [38, 82], bend: 1 }, leg2: { a: [40, 50] } },
      { hip: [78, 54], torso: -76, front: true, arm: { a: [70, 80] }, arm2: { a: [140, 140] }, leg: { to: [82, 82], bend: -1 }, leg2: { a: [140, 130] } },
      { arrow: 'hip' }),
  },
  broad_jump: {
    exercises: ['broad_jump'],
    def: move('broad jump',
      { hip: [28, 62], torso: -52, arm: { a: [150, 150] }, leg: { to: [40, 82], bend: -1 }, footA: 0 },
      { hip: [80, 44], torso: -64, arm: { a: [-30, -30] }, leg: { a: [40, 110] }, leg2: { a: [55, 120] }, footA: 40 },
      { arrow: 'hip' }),
  },
  tuck_jump: {
    exercises: ['tuck_jump'],
    def: move('tuck jump',
      { hip: [46, 62], torso: -62, arm: { a: [110, 110] }, leg: { to: [62, 82], bend: -1 } },
      { hip: [60, 40], torso: -90, arm: { a: [20, 60] }, leg: { a: [-20, 100] }, footA: 80 },
      { arrow: 'hip' }),
  },

  // ---------- mobility ----------
  arm_circles: {
    exercises: ['arm_circles'],
    def: move('arm circles', fronting({ arm: { a: [10, 10] }, arm2: { a: [170, 170] } }), fronting({ arm: { a: [-22, -22] }, arm2: { a: [-158, -158] } }), { arrow: 'hand', arrowMin: 3 }),
  },
  wrist_circles: {
    exercises: ['wrist_circles'],
    def: move('wrist circles', fronting({ arm: { a: [70, -40] }, arm2: { a: [110, -140] } }), fronting({ arm: { a: [70, -80] }, arm2: { a: [110, -100] } }), { arrow: 'hand', arrowMin: 3 }),
  },
  wrist_rocks: {
    exercises: ['palm_rocks', 'back_of_hand_stretch'],
    def: move('wrist rocks', quad(40), quad(47, { arm: { to: [62, 82] } }), { arrow: 'neck', arrowMin: 3 }),
  },
  band_dislocate: {
    exercises: ['band_shoulder_dislocate'],
    def: move('band shoulder pass', fronting({ arm: { a: [50, 50] }, arm2: { a: [130, 130] } }), fronting({ arm: { a: [-40, -40] }, arm2: { a: [-140, -140] } }),
      { arrow: 'hand', scenery: (end) => (end.hand2 ? <BandLine a={end.hand} b={end.hand2} /> : null) }),
  },
  cat_camel: {
    exercises: ['cat_camel'],
    def: move('cat and camel', quad(42, { headTilt: -45 }), quad(42, { headTilt: 55, lift: 3 }), { arrow: 'head' }),
  },
  leg_swings: {
    exercises: ['leg_swings'],
    def: move('leg swings',
      standing({ hip: [58, 48], arm: { to: [36, 34] }, leg: { a: [124, 124] }, leg2: { a: [92, 92] }, footA: 120 }),
      standing({ hip: [58, 48], arm: { to: [36, 34] }, leg: { a: [42, 42] }, leg2: { a: [92, 92] }, footA: 20 }),
      { arrow: 'foot', scenery: () => <Wall x={32} side={-1} /> }),
  },
  deep_squat_hold: {
    exercises: ['deep_squat_hold'],
    def: hold('deep squat', { hip: [52, 72], torso: -72, arm: { a: [50, 70] }, leg: { to: [64, 82], bend: -1 }, footA: 0 }),
  },
  inchworm: {
    exercises: ['inchworm'],
    def: move('inchworm',
      { hip: [36, 48], torso: 33, arm: { a: [90, 90] }, leg: { a: [90, 90] }, footA: 0 },
      placeAt({ hip: [0, 0], torso: -20, arm: { a: [90, 90] }, leg: { a: [160, 160] }, footA: 160 }, 'foot', [36, 81]),
      { arrow: 'hand' }),
  },
  hip_flexor_stretch: {
    exercises: ['kneeling_hip_flexor_stretch'],
    def: hold('kneeling hip stretch', { hip: [56, 62], torso: -96, arm: { a: [100, 60] }, leg: { to: [74, 82], bend: -1 }, leg2: { a: [124, 180] }, footA: 0 }),
  },
  seated_pike_stretch: {
    exercises: ['seated_pike_stretch'],
    def: hold('seated forward fold', { hip: [36, 76], torso: -24, headTilt: 20, arm: { a: [16, 8] }, leg: { a: [0, 0] }, footA: -80 }),
  },
  pancake: {
    exercises: ['pancake_stretch'],
    def: hold('wide-legged fold', { hip: [60, 74], torso: -90, front: true, arm: { a: [60, 85] }, arm2: { a: [120, 95] }, leg: { a: [4, 4] }, leg2: { a: [176, 176] } }),
  },
  bridge_hold: {
    exercises: ['bridge_hold'],
    def: hold('bridge', { hip: [62, 52], torso: 155, headTilt: -45, arm: { to: [36, 82] }, leg: { to: [84, 82], bend: -1 }, footA: 0 }),
  },
};

/** Exercise id → its own drawing. */
export const EXERCISE_DRAWING_OF: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(EXERCISE_DRAWINGS).flatMap(([key, d]) => d.exercises.map((id) => [id, key] as const)),
);
