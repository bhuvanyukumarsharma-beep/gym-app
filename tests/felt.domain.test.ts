import { describe, expect, it } from 'vitest';
import { cycleFelt, defaultFelt, feltMapFromMarks, nextFeltLevel, personalFelt, toFeltMarks } from '@/domain/felt';
import { SEED } from '@/data/seed';

const exercise = (id: string) => SEED.exercises.find((e) => e.id === id)!;

describe('felt cycle', () => {
  it('goes not felt → light → strong → not felt', () => {
    expect(nextFeltLevel(undefined)).toBe(1);
    expect(nextFeltLevel(1)).toBe(2);
    expect(nextFeltLevel(2)).toBeUndefined();
  });

  it('cycleFelt changes one muscle, keeps the rest, and does not change the input', () => {
    const start = { chest_lower: 2 as const };
    const a = cycleFelt(start, 'chest_upper');
    expect(a).toEqual({ chest_lower: 2, chest_upper: 1 });
    expect(start).toEqual({ chest_lower: 2 });
    const b = cycleFelt(a, 'chest_upper');
    expect(b.chest_upper).toBe(2);
    const c = cycleFelt(b, 'chest_upper');
    expect('chest_upper' in c).toBe(false);
  });

  it('tapping the upper chest twice makes it strong; the map has no side, so both sides change together', () => {
    let m = {};
    m = cycleFelt(m, 'chest_upper');
    m = cycleFelt(m, 'chest_upper');
    expect(m).toEqual({ chest_upper: 2 });
  });
});

describe('default felt from expected muscles', () => {
  it('primary is strong, secondary is light (bench press from the seed)', () => {
    expect(defaultFelt(exercise('barbell_bench_press'))).toEqual({ chest_lower: 2, chest_upper: 1, delt_front: 1, triceps: 1 });
  });

  it('a muscle that is both primary and secondary stays strong', () => {
    expect(defaultFelt({ primary: ['quads'], secondary: ['quads', 'glutes'] })).toEqual({ quads: 2, glutes: 1 });
  });

  it('is empty when nothing is expected', () => {
    expect(defaultFelt({ primary: [], secondary: [] })).toEqual({});
  });
});

describe('felt marks', () => {
  it('toFeltMarks builds one mark per muscle with the source, and round-trips', () => {
    const map = { chest_lower: 2 as const, triceps: 1 as const };
    const marks = toFeltMarks('e1', map, 'default');
    expect(marks).toHaveLength(2);
    expect(marks).toContainEqual({ entryId: 'e1', muscleId: 'chest_lower', level: 2, source: 'default' });
    expect(marks).toContainEqual({ entryId: 'e1', muscleId: 'triceps', level: 1, source: 'default' });
    expect(feltMapFromMarks(marks)).toEqual(map);
  });

  it('an edited map is saved with source edited', () => {
    const marks = toFeltMarks('e1', { delt_front: 2 }, 'edited');
    expect(marks.every((m) => m.source === 'edited')).toBe(true);
  });

  it('an empty map gives no marks', () => {
    expect(toFeltMarks('e1', {}, 'edited')).toEqual([]);
  });
});

describe('personalFelt: the average of your last edited entries', () => {
  it('averages strong = 2 and light = 1 over all the entries, then rounds', () => {
    const maps = [{ chest_lower: 2 as const, triceps: 1 as const }, { chest_lower: 2 as const }, { chest_lower: 1 as const, triceps: 1 as const }];
    // chest_lower (2+2+1)/3 = 1.67 → 2; triceps (1+0+1)/3 = 0.67 → 1
    expect(personalFelt(maps)).toEqual({ chest_lower: 2, triceps: 1 });
  });
  it('a muscle felt in a minority of entries drops out', () => {
    const maps = [{ delt_front: 1 as const }, {}, {}, {}, {}];
    expect(personalFelt(maps)).toEqual({});
  });
  it('exactly 0.5 rounds up to light, and 1.5 rounds up to strong', () => {
    expect(personalFelt([{ abs: 1 as const }, {}])).toEqual({ abs: 1 });
    expect(personalFelt([{ abs: 2 as const }, { abs: 1 as const }])).toEqual({ abs: 2 });
  });
  it('is empty with no entries', () => {
    expect(personalFelt([])).toEqual({});
  });
});
