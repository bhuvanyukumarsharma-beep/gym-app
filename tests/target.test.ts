import { describe, expect, it } from 'vitest';
import { computeTarget } from '@/domain/rules/target';
import { DEFAULT_GYM, roundToAchievable, type GymProfile } from '@/domain/loads';
import type { PastEntry, TargetExercise } from '@/domain/rules/types';

const gym: GymProfile = { ...DEFAULT_GYM };
const bench: TargetExercise = { equipment: 'barbell', loadType: 'total', measure: 'reps', repMin: 6, repMax: 10, category: 'compound', incrementKg: 2.5 };
const raise: TargetExercise = { equipment: 'dumbbell', loadType: 'per_hand', measure: 'reps', repMin: 12, repMax: 20, category: 'isolation', incrementKg: 1 };
const today = '2026-11-12';

let n = 0;
/** One past workout: [weight, reps] per working set, newest first when passed in a list. */
const entry = (date: string, sets: [number, number][], rirLast?: number): PastEntry => ({
  date,
  sets: sets.map(([weightKg, reps], i) => ({ type: 'working' as const, weightKg, reps, order: ++n + i, rir: i === sets.length - 1 ? rirLast : undefined })),
});
const run = (exercise: TargetExercise, entries: PastEntry[], g = gym, t = today) => computeTarget({ exercise, entries, gym: g, today: t });
const targetOf = (r: ReturnType<typeof run>) => {
  if (r.status !== 'target') throw new Error(`expected a target, got ${r.status}`);
  return r;
};

describe('acceptance (spec 5)', () => {
  it('bench 60 × 10, 10, 10 on 6–10 with a 1.25 kg plate: 62.5 kg for 3 × 6–10 (P1)', () => {
    const r = targetOf(run(bench, [entry('2026-11-10', [[60, 10], [60, 10], [60, 10]]), entry('2026-11-05', [[60, 9], [60, 9], [60, 8]])]));
    expect(r.ruleId).toBe('P1');
    expect(r.target).toMatchObject({ weightKg: 62.5, repsMin: 6, repsMax: 10, sets: 3 });
    expect(r.headline).toBe('62.5 kg × 6–10 · 3 sets');
  });
  it('lateral raises 6 kg × 20, 20, 20 (12–20) with 6 then 8 kg dumbbells (+33%): stay at 6 kg and ask for 22 reps', () => {
    const rack = { ...gym, dumbbellsKg: [6, 8] };
    const r = targetOf(run(raise, [entry('2026-11-10', [[6, 20], [6, 20], [6, 20]]), entry('2026-11-05', [[6, 19], [6, 18], [6, 17]])], rack));
    expect(r.ruleId).toBe('P1');
    expect(r.target).toMatchObject({ weightKg: 6, repsMin: 22, repsMax: 22 });
    expect(r.target.aim).toEqual([22, 22, 22]);
    expect(r.message).toContain('33%');
    // once every set reaches 22, the weight goes up
    const up = targetOf(run(raise, [entry('2026-11-12', [[6, 22], [6, 22], [6, 22]]), entry('2026-11-10', [[6, 20], [6, 20], [6, 20]])], rack, '2026-11-13'));
    expect(up.target).toMatchObject({ weightKg: 8, repsMin: 12, repsMax: 20 });
  });
});

describe('decision table (logic 7), top to bottom', () => {
  it('row 6: fewer than 2 sessions is calibrating, with nothing to suggest yet', () => {
    expect(run(bench, []).status).toBe('calibrating');
    expect(run(bench, [entry('2026-11-10', [[60, 10]])]).status).toBe('calibrating');
    // a long break does not turn calibrating into P5
    expect(run(bench, [entry('2026-09-01', [[60, 10]])]).status).toBe('calibrating');
  });
  it('row 7 (P5): more than 14 days since last time restarts at 90%, rounded down to a weight you can load', () => {
    const r = targetOf(run(bench, [entry('2026-10-20', [[100, 8], [100, 8], [100, 8]]), entry('2026-10-13', [[97.5, 8]])]));
    expect(r.ruleId).toBe('P5');
    expect(r.target.weightKg).toBe(90);
    expect(r.message).toContain('23 days');
    // exactly 14 days is not a break
    expect(targetOf(run(bench, [entry('2026-10-29', [[100, 8]]), entry('2026-10-22', [[100, 8]])])).ruleId).not.toBe('P5');
  });
  it('row 7: 90% rounds down to the rack for dumbbells', () => {
    const rack = { ...gym, dumbbellsKg: [10, 12, 14, 16, 20] };
    const r = targetOf(run({ ...raise, repMin: 8, repMax: 12 }, [entry('2026-10-01', [[20, 10]]), entry('2026-09-24', [[20, 10]])], rack));
    expect(r.target.weightKg).toBe(16);
  });
  it('row 5 (P4): the first set beat the top by 3 or more reps: two steps up', () => {
    const r = targetOf(run(bench, [entry('2026-11-10', [[60, 13], [60, 11], [60, 10]]), entry('2026-11-05', [[60, 10]])]));
    expect(r.ruleId).toBe('P4');
    expect(r.target.weightKg).toBe(65);
    expect(r.target.aim).toEqual([8, 8, 8]);
  });
  it('row 5: two steps must be at least +5%; a single step over 10% is used alone', () => {
    // 20 kg bar: two steps of 2.5 = 25 (+25%), single step is +12.5%, over 10%, so only one step
    const light = targetOf(run(bench, [entry('2026-11-10', [[20, 14]]), entry('2026-11-05', [[20, 10]])]));
    expect(light.target.weightKg).toBe(22.5);
    // 100 kg with 2.5 steps: two steps = +5%, fine
    expect(targetOf(run(bench, [entry('2026-11-10', [[100, 14]]), entry('2026-11-05', [[100, 10]])])).target.weightKg).toBe(105);
    // 200 kg: two steps is only +2.5%, so keep stepping until +5%
    expect(targetOf(run(bench, [entry('2026-11-10', [[200, 14]]), entry('2026-11-05', [[200, 10]])])).target.weightKg).toBe(210);
  });
  it('row 3 (P3): the first set fell below the range right after an increase: back to the previous weight', () => {
    const r = targetOf(run(bench, [entry('2026-11-10', [[62.5, 5], [62.5, 5], [62.5, 4]]), entry('2026-11-05', [[60, 9], [60, 8], [60, 8]])]));
    expect(r.ruleId).toBe('P3');
    expect(r.target.weightKg).toBe(60);
    expect(r.message).toContain('62.5 kg was a big jump (5, 5, 4). Back to 60 kg.');
  });
  it('row 4 (P3): below the range once with no recent increase repeats the weight', () => {
    const r = targetOf(run(bench, [entry('2026-11-10', [[60, 5], [60, 5], [60, 4]]), entry('2026-11-05', [[60, 8], [60, 7], [60, 7]])]));
    expect(r.ruleId).toBe('P2');
    expect(r.target.weightKg).toBe(60);
  });
  it('row 4 (P3): below the range twice in a row drops the load to what e1RM predicts for the middle of the range', () => {
    const r = targetOf(run(bench, [entry('2026-11-10', [[60, 5], [60, 4], [60, 4]]), entry('2026-11-05', [[60, 5], [60, 5], [60, 4]])]));
    expect(r.ruleId).toBe('P3');
    // e1RM = 60 x (1 + 5/30) = 70; middle 8 reps + 2 in reserve: 70 / (1 + 10/30) = 52.5
    expect(r.target.weightKg).toBe(52.5);
    expect(r.target.aim).toEqual([8, 8, 8]);
  });
  it('row 1 (P1): every set at the top adds one step; the next weight is always one you can load', () => {
    const r = targetOf(run(bench, [entry('2026-11-10', [[100, 10], [100, 10], [100, 10]]), entry('2026-11-05', [[100, 9]])], { ...gym, smallestPlateKg: 2.5 }));
    expect(r.target.weightKg).toBe(105);
  });
  it('row 1: when the last set was at RIR 0 it waits for the top twice in a row', () => {
    const once = targetOf(run(bench, [entry('2026-11-10', [[60, 10], [60, 10], [60, 10]], 0), entry('2026-11-05', [[60, 9], [60, 8], [60, 8]])]));
    expect(once.target.weightKg).toBe(60);
    expect(once.target.aim).toEqual([10, 10, 10]);
    const twice = targetOf(run(bench, [entry('2026-11-10', [[60, 10], [60, 10], [60, 10]], 0), entry('2026-11-05', [[60, 10], [60, 10], [60, 10]])]));
    expect(twice.target.weightKg).toBe(62.5);
  });
  it('row 1: a failed jump makes the next step smaller on a lift with a 5 kg step', () => {
    const squat: TargetExercise = { ...bench, incrementKg: 5 };
    const normal = targetOf(run(squat, [entry('2026-11-10', [[100, 10], [100, 10], [100, 10]]), entry('2026-11-05', [[100, 9]])]));
    expect(normal.target.weightKg).toBe(105);
    const afterFail = targetOf(
      run(squat, [entry('2026-11-10', [[100, 10], [100, 10], [100, 10]]), entry('2026-11-05', [[100, 4], [100, 4]]), entry('2026-10-29', [[95, 8], [95, 8]])]),
    );
    expect(afterFail.target.weightKg).toBe(102.5);
  });
  it('row 1: nothing heavier in the gym keeps the weight', () => {
    const rack = { ...gym, dumbbellsKg: [10, 12] };
    const r = targetOf(run({ ...raise, repMin: 8, repMax: 12 }, [entry('2026-11-10', [[12, 12], [12, 12], [12, 12]]), entry('2026-11-05', [[12, 11]])], rack));
    expect(r.target.weightKg).toBe(12);
    expect(r.message).toContain('nothing heavier');
  });
  it('row 2 (P2): in range but not all at the top keeps the weight and adds a rep to the sets below the top', () => {
    const r = targetOf(run(bench, [entry('2026-11-10', [[60, 10], [60, 9], [60, 8]]), entry('2026-11-05', [[60, 8], [60, 8], [60, 7]])]));
    expect(r.ruleId).toBe('P2');
    expect(r.target).toMatchObject({ weightKg: 60, sets: 3 });
    expect(r.target.aim).toEqual([10, 10, 9]);
    expect(r.message).toBe('Same 60 kg. Aim for 10, 10, 9 (last: 10, 9, 8).');
  });
});

describe('other exercise types', () => {
  it('assisted machines progress by less help', () => {
    const assisted: TargetExercise = { equipment: 'machine', loadType: 'assisted', measure: 'reps', repMin: 6, repMax: 10, category: 'compound', incrementKg: 5 };
    const r = targetOf(run(assisted, [entry('2026-11-10', [[30, 10], [30, 10], [30, 10]]), entry('2026-11-05', [[30, 9]])]));
    expect(r.target.weightKg).toBe(25);
  });
  it('bodyweight lifts with no added weight progress by reps until every set reaches the top, then add a pair of plates', () => {
    const dip: TargetExercise = { equipment: 'bodyweight', loadType: 'bodyweight', measure: 'reps', repMin: 8, repMax: 12, category: 'compound', incrementKg: null };
    const reps = targetOf(run(dip, [entry('2026-11-10', [[0, 10], [0, 9], [0, 8]]), entry('2026-11-05', [[0, 8]])]));
    expect(reps.target.weightKg).toBeNull();
    expect(reps.target.aim).toEqual([11, 10, 9]);
    const top = targetOf(run(dip, [entry('2026-11-10', [[0, 12], [0, 12], [0, 12]]), entry('2026-11-05', [[0, 11]])]));
    expect(top.target.weightKg).toBe(2.5);
  });
  it('timed holds add 10 seconds', () => {
    const plank: TargetExercise = { equipment: 'bodyweight', loadType: 'bodyweight', measure: 'time_s', repMin: 30, repMax: 60, category: 'isolation', incrementKg: null };
    const sec = (date: string, s: number): PastEntry => ({ date, sets: [{ type: 'working', weightKg: null, reps: null, seconds: s, order: ++n }] });
    const r = targetOf(run(plank, [sec('2026-11-10', 40), sec('2026-11-05', 35)]));
    expect(r.target.repsMin).toBe(50);
    expect(r.headline).toBe('50 s · 2 sets');
  });
  it('distance exercises get no target', () => {
    expect(run({ ...bench, measure: 'distance_m' }, []).status).toBe('none');
  });
  it('a rep range override replaces the exercise default', () => {
    const r = targetOf(run({ ...bench, repRangeOverride: { min: 10, max: 15 } }, [entry('2026-11-10', [[60, 12], [60, 11], [60, 10]]), entry('2026-11-05', [[60, 10]])]));
    expect(r.target).toMatchObject({ repsMin: 10, repsMax: 15 });
  });
  it('ignores warm-up and drop sets', () => {
    const e: PastEntry = {
      date: '2026-11-10',
      sets: [
        { type: 'warmup', weightKg: 30, reps: 12, order: 1 },
        { type: 'working', weightKg: 60, reps: 10, order: 2 },
        { type: 'working', weightKg: 60, reps: 10, order: 3 },
        { type: 'drop', weightKg: 40, reps: 15, order: 4 },
      ],
    };
    const r = targetOf(run(bench, [e, entry('2026-11-05', [[60, 9]])]));
    expect(r.target.weightKg).toBe(62.5);
    expect(r.target.sets).toBe(2);
  });
});

describe('every suggested weight can be set up', () => {
  it('property: across histories and gyms the target weight is a load the gym profile can make', () => {
    const gyms: GymProfile[] = [gym, { ...gym, smallestPlateKg: 2.5, barKg: 15, dumbbellsKg: [4, 6, 8, 14, 20] }];
    const exs: TargetExercise[] = [bench, raise, { ...bench, equipment: 'machine', incrementKg: 5 }, { ...bench, equipment: 'cable', incrementKg: 2.5 }];
    for (const g of gyms) {
      for (const ex of exs) {
        for (const w of [20, 37.5, 42, 60, 85.5, 100]) {
          for (const reps of [3, 5, 8, 10, 13, 20]) {
            const e1 = entry('2026-11-10', [[roundToAchievable(w, ex, g, 'down'), reps], [roundToAchievable(w, ex, g, 'down'), reps]]);
            const e2 = entry('2026-11-03', [[roundToAchievable(w * 0.95, ex, g, 'down'), reps]]);
            for (const t of ['2026-11-12', '2026-12-30']) {
              const r = run(ex, [e1, e2], g, t);
              if (r.status !== 'target' || r.target.weightKg == null) continue;
              expect(roundToAchievable(r.target.weightKg, ex, g, 'down')).toBeCloseTo(r.target.weightKg, 6);
            }
          }
        }
      }
    }
  });
});

describe('messages', () => {
  it('wording snapshot: a change here is a deliberate edit', () => {
    const p1 = targetOf(run(bench, [entry('2026-11-10', [[60, 10], [60, 10], [60, 10]]), entry('2026-11-05', [[60, 9]])]));
    expect(p1.message).toMatchInlineSnapshot(`"Every set reached 10. Add one step: 60 kg → 62.5 kg, back to 6 reps."`);
    expect(p1.why.map((w) => `${w.label}: ${w.value}`)).toMatchInlineSnapshot(`
      [
        "Last time: 10, 10, 10 at 60 kg",
        "Rep range: 6–10",
        "Next weight: 62.5 kg",
      ]
    `);
    const p5 = targetOf(run(bench, [entry('2026-10-01', [[100, 8]]), entry('2026-09-24', [[100, 8]])]));
    expect(p5.message).toMatchInlineSnapshot(`"42 days since you last did this. Restart at 90 kg (90% of 100 kg)."`);
    expect(run(bench, []).status === 'calibrating' && (run(bench, []) as { message: string }).message).toMatchInlineSnapshot(`"First time with this one. Pick a weight that leaves 1 to 3 reps in reserve; the app suggests targets from your second session."`);
  });
});
