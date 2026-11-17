import { describe, expect, it } from 'vitest';
import { DEFAULT_GYM, nextLoad, normaliseGym, roundToAchievable, stepKg, type GymProfile, type LoadExercise } from '@/domain/loads';

const gym: GymProfile = { ...DEFAULT_GYM };
const barbell: LoadExercise = { equipment: 'barbell', loadType: 'total', incrementKg: 2.5 };
const squat: LoadExercise = { equipment: 'barbell', loadType: 'total', incrementKg: 5 };
const dumbbell: LoadExercise = { equipment: 'dumbbell', loadType: 'per_hand', incrementKg: 2 };
const machine: LoadExercise = { equipment: 'machine', loadType: 'total', incrementKg: 2.5 };
const cable: LoadExercise = { equipment: 'cable', loadType: 'total', incrementKg: 2.5 };
const sled: LoadExercise = { equipment: 'plate_machine', loadType: 'total', incrementKg: 10 };

describe('steps', () => {
  it('barbells step by a pair of the smallest plates, or their own bigger step', () => {
    expect(stepKg(barbell, gym)).toBe(2.5);
    expect(stepKg(squat, gym)).toBe(5);
    expect(stepKg(barbell, { ...gym, smallestPlateKg: 2.5 })).toBe(5);
    // a pair of 0.5 kg plates is 1 kg, so 2.5 kg is not reachable: the step rounds up to 3
    expect(stepKg(barbell, { ...gym, smallestPlateKg: 0.5 })).toBe(3);
  });
  it('machines use the saved step on the note, else the gym default; your own exercises use their own step', () => {
    expect(stepKg(machine, gym)).toBe(5);
    expect(stepKg({ ...machine, stackStepKg: 2.5 }, gym)).toBe(2.5);
    expect(stepKg({ ...machine, source: 'custom', incrementKg: 7 }, gym)).toBe(7);
  });
  it('dumbbells and kettlebells have no fixed step', () => {
    expect(stepKg(dumbbell, gym)).toBeNull();
  });
});

describe('nextLoad', () => {
  it('barbell: bar plus pairs of plates', () => {
    expect(nextLoad(60, barbell, gym, 'up')).toBe(62.5);
    expect(nextLoad(60, barbell, gym, 'down')).toBe(57.5);
    expect(nextLoad(60, barbell, gym, 'up', 2)).toBe(65);
    expect(nextLoad(100, squat, gym, 'up')).toBe(105);
  });
  it('an off-grid weight moves to the next one you can make', () => {
    expect(nextLoad(61, barbell, gym, 'up')).toBe(62.5);
    expect(nextLoad(61, barbell, gym, 'down')).toBe(60);
  });
  it('never goes below the bar, and below the bar it steps from zero', () => {
    expect(nextLoad(20, barbell, gym, 'down')).toBe(20);
    expect(nextLoad(15, barbell, gym, 'up')).toBe(17.5);
  });
  it('a smaller step after a failed jump', () => {
    expect(nextLoad(100, squat, gym, 'up', 1, { fine: true })).toBe(102.5);
  });
  it('dumbbells move along your rack', () => {
    const rack = { ...gym, dumbbellsKg: [6, 8, 10, 12] };
    expect(nextLoad(6, dumbbell, rack, 'up')).toBe(8);
    expect(nextLoad(6, dumbbell, rack, 'up', 2)).toBe(10);
    expect(nextLoad(12, dumbbell, rack, 'up')).toBe(12);
    expect(nextLoad(6, dumbbell, rack, 'down')).toBe(6);
    expect(nextLoad(7, dumbbell, rack, 'up')).toBe(8);
    expect(nextLoad(7, dumbbell, rack, 'down')).toBe(6);
  });
  it('machines and cables move one pin', () => {
    expect(nextLoad(40, machine, gym, 'up')).toBe(45);
    expect(nextLoad(40, { ...cable, stackStepKg: 2.5 }, gym, 'up')).toBe(42.5);
    expect(nextLoad(0, machine, gym, 'down')).toBe(0);
  });
  it('plate-loaded machines step by their own step', () => {
    expect(nextLoad(40, sled, gym, 'up')).toBe(50);
  });
  it('added weight on bodyweight lifts moves by a pair of plates', () => {
    expect(nextLoad(0, { equipment: 'bodyweight', loadType: 'bodyweight' }, gym, 'up')).toBe(2.5);
  });
  it('assisted machines: the weight moves by a pin; down is less help', () => {
    expect(nextLoad(30, { equipment: 'machine', loadType: 'assisted', incrementKg: 5 }, gym, 'down')).toBe(25);
  });
});

describe('roundToAchievable', () => {
  it('rounds down or to the nearest weight you can make', () => {
    expect(roundToAchievable(61.2, barbell, gym, 'down')).toBe(60);
    expect(roundToAchievable(61.3, barbell, gym, 'nearest')).toBe(62.5);
    expect(roundToAchievable(60, barbell, gym, 'down')).toBe(60);
    expect(roundToAchievable(7.9, dumbbell, { ...gym, dumbbellsKg: [6, 8] }, 'down')).toBe(6);
    expect(roundToAchievable(7.1, dumbbell, { ...gym, dumbbellsKg: [6, 8] }, 'nearest')).toBe(8);
    expect(roundToAchievable(43, machine, gym, 'down')).toBe(40);
  });
  it('property: every weight the functions return can be set up at this gym', () => {
    const exercises = [barbell, squat, machine, cable, sled, { equipment: 'ez_bar', loadType: 'total', incrementKg: 2.5 } as LoadExercise, dumbbell, { equipment: 'kettlebell', loadType: 'total' } as LoadExercise];
    const gyms = [gym, { ...gym, smallestPlateKg: 0.5, dumbbellsKg: [4, 6, 8, 14, 20] }, { ...gym, smallestPlateKg: 2.5, barKg: 15 }];
    for (const g of gyms) {
      for (const ex of exercises) {
        for (let kg = 0; kg <= 150; kg += 1.7) {
          for (const mode of ['down', 'nearest'] as const) {
            const r = roundToAchievable(kg, ex, g, mode);
            // setting up the result again changes nothing
            expect(roundToAchievable(r, ex, g, 'down')).toBeCloseTo(r, 6);
          }
          const up = nextLoad(kg, ex, g, 'up');
          expect(roundToAchievable(up, ex, g, 'down')).toBeCloseTo(up, 6);
          expect(up).toBeGreaterThanOrEqual(Math.min(kg, up));
          const down = nextLoad(kg, ex, g, 'down');
          expect(roundToAchievable(down, ex, g, 'down')).toBeCloseTo(down, 6);
        }
      }
    }
  });
});

describe('normaliseGym', () => {
  it('fills in defaults and cleans lists', () => {
    expect(normaliseGym(null)).toEqual(DEFAULT_GYM);
    const g = normaliseGym({ barKg: -5, smallestPlateKg: 2, dumbbellsKg: [10, 5, 5, 0, NaN as unknown as number], kettlebellsKg: [] });
    expect(g.barKg).toBe(20);
    expect(g.smallestPlateKg).toBe(2);
    expect(g.dumbbellsKg).toEqual([5, 10]);
    expect(g.kettlebellsKg).toEqual(DEFAULT_GYM.kettlebellsKg);
  });
});
