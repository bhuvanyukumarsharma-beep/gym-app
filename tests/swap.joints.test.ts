import { describe, expect, it } from 'vitest';
import { suggestSwaps } from '@/domain/swap';
import { SEED } from '@/data/seed';

const all = SEED.exercises;
const bench = all.find((e) => e.id === 'barbell_bench_press')!;
const base = { inSessionIds: new Set([bench.id]), doneBeforeIds: new Set<string>(), limit: 10 };

describe('swap avoids painful joints', () => {
  it('without avoidJoints, some alternatives load the shoulder (so the test below means something)', () => {
    const out = suggestSwaps(bench, all, base);
    expect(out.some((o) => o.exercise.jointStress.includes('shoulder'))).toBe(true);
  });
  it('with a recently painful shoulder, no alternative loads the shoulder', () => {
    const out = suggestSwaps(bench, all, { ...base, avoidJoints: ['shoulder'] });
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((o) => !o.exercise.jointStress.includes('shoulder'))).toBe(true);
  });
});
