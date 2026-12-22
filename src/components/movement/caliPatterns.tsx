// The 12 movement patterns calisthenics adds (calisthenics logic 3.5, C8), in the M9 style: the end position solid, the start as a
// faint ghost, one arrow. Exercises on these patterns without a pose of their own show these; so does a custom calisthenics exercise.
// Kept apart from the gym's PATTERNS so the gym's movement picker and its catalogue test stay as they were.
import type { Pose } from './figure';
import type { PatternDef } from './patterns';
import { legs, placeAt } from './poseKit';
import { Bar, Pole, StandBar } from './scenery';

export const CALI_PATTERN_IDS = [
  'support_hold', 'muscle_up', 'planche', 'front_lever', 'back_lever', 'handstand', 'l_sit', 'human_flag', 'conditioning', 'plyo', 'mobility', 'scapular',
] as const;
export type CaliPattern = (typeof CALI_PATTERN_IDS)[number];

const hang = (hand: readonly [number, number]): Pose => placeAt({ hip: [0, 0], torso: -90, arm: { a: [-90, -90] }, leg: { a: [92, 150] }, footA: 150 }, 'hand', hand);
const plank: Pose = { hip: [51.9, 68.9], torso: -24, arm: { a: [90, 90] }, leg: { a: [156, 156] }, footA: 156 };

export const CALI_PATTERNS: Record<CaliPattern, PatternDef> = {
  support_hold: {
    label: 'support hold',
    start: placeAt({ hip: [0, 0], torso: -90, arm: { a: [90, 90] }, leg: { a: [96, 96] }, footA: 80 }, 'hand', [60, 46]),
    end: placeAt({ hip: [0, 0], torso: -90, arm: { a: [90, 90] }, leg: { a: [96, 96] }, footA: 80 }, 'hand', [60, 46]),
    hold: true,
    arrow: null,
    float: true,
    scenery: () => <StandBar y={46} x1={44} x2={80} />,
  },
  muscle_up: {
    label: 'muscle-up',
    start: { hip: [52, 66], torso: -90, arm: { to: [57, 42], bend: 1 }, leg: { a: [20, 150] }, footA: 150 },
    end: placeAt({ hip: [0, 0], torso: -84, arm: { a: [96, 96] }, leg: { a: [100, 100] }, footA: 80 }, 'hand', [57, 42]),
    arrow: 'head',
    float: true,
    scenery: () => <Bar y={42} x1={36} x2={80} />,
  },
  planche: {
    label: 'planche',
    start: placeAt({ hip: [0, 0], torso: -22, arm: { a: [112, 112] }, leg: { a: [158, 158] }, footA: 158 }, 'hand', [70, 82]),
    end: placeAt({ hip: [0, 0], torso: 0, arm: { a: [112, 112] }, ...legs('full', 180, -1) }, 'hand', [70, 82]),
    arrow: 'foot',
  },
  front_lever: {
    label: 'front lever',
    start: hang([40, 14]),
    end: placeAt({ hip: [0, 0], torso: 180, arm: { a: [-90, -90] }, ...legs('full', 0, -1) }, 'hand', [40, 14]),
    arrow: 'foot',
    float: true,
    scenery: () => <Bar y={14} x1={22} x2={62} up />,
  },
  back_lever: {
    label: 'back lever',
    start: hang([54, 14]),
    end: placeAt({ hip: [0, 0], torso: 180, arm: { a: [-58, -58] }, ...legs('full', 0, 1) }, 'hand', [54, 22]),
    arrow: 'foot',
    float: true,
    scenery: () => <Bar y={14} x1={36} x2={76} up />,
  },
  handstand: {
    label: 'handstand',
    start: placeAt({ hip: [0, 0], torso: 120, arm: { a: [100, 100] }, leg: { a: [60, 60] }, footA: 10 }, 'hand', [56, 82]),
    end: placeAt({ hip: [0, 0], torso: 90, headTilt: -28, arm: { a: [90, 90] }, leg: { a: [-90, -90] }, footA: 0 }, 'hand', [56, 82]),
    arrow: 'foot',
  },
  l_sit: {
    label: 'L-sit',
    start: placeAt({ hip: [0, 0], torso: -90, arm: { a: [90, 90] }, leg: { a: [0, 0] }, footA: -60 }, 'hip', [46, 80]),
    end: placeAt({ hip: [0, 0], torso: -90, arm: { a: [90, 90] }, leg: { a: [0, 0] }, footA: 0 }, 'hand', [46, 82]),
    arrow: 'hip',
    arrowMin: 3,
  },
  human_flag: {
    label: 'human flag',
    start: { hip: [24, 54], torso: -90, front: true, arm: { to: [22, 10] }, arm2: { to: [22, 30], bend: -1 }, leg: { a: [84, 84] }, leg2: { a: [96, 96] } },
    end: { hip: [56, 30], torso: 180, front: true, arm: { to: [22, 10] }, arm2: { to: [22, 52], bend: -1 }, leg: { a: [-2, -2] }, leg2: { a: [2, 2] } },
    arrow: 'foot',
    float: true,
    scenery: () => <Pole x={20} />,
  },
  conditioning: {
    label: 'burpee',
    start: { hip: [56, 46], torso: -90, arm: { a: [-70, -70] }, leg: { a: [96, 90] }, footA: 60 },
    end: plank,
    arrow: 'hip',
    float: true,
  },
  plyo: {
    label: 'jump',
    start: { hip: [46, 62], torso: -62, arm: { a: [110, 110] }, leg: { to: [62, 82], bend: -1 } },
    end: { hip: [60, 40], torso: -90, arm: { a: [-40, -40] }, leg: { a: [92, 96] }, footA: 70 },
    arrow: 'hip',
  },
  mobility: {
    label: 'stretch',
    start: { hip: [60, 48], torso: -90, arm: { a: [-90, -90] } },
    end: { hip: [52, 48], torso: 0, headTilt: 40, arm: { a: [90, 90] }, leg: { to: [62, 82], bend: 1 } },
    arrow: 'hand',
  },
  scapular: {
    label: 'scapular pull',
    start: hang([60, 12]),
    end: placeAt({ hip: [0, 0], torso: -90, lift: -4, arm: { a: [-90, -90] }, leg: { a: [92, 150] }, footA: 150 }, 'hand', [60, 12]),
    arrow: 'neck',
    arrowMin: 2,
    float: true,
    scenery: () => <Bar y={12} x1={40} x2={80} />,
  },
};
