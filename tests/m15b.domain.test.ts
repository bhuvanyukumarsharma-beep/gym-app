import { describe, expect, it } from 'vitest';
import { autoWarmups, entryStatus, nextSetNumber, nextSetType, sessionStats } from '@/domain/session';
import { indexFromY, moveItem } from '@/domain/reorder';
import { applyKey, keypadValue } from '@/domain/keypad';
import { repsLabel } from '@/domain/inputs';
import { MAX_REPS, MAX_WEIGHT_KG, WARMUP_PCT } from '@/domain/constants';
import type { SetRow } from '@/types';

type AutoSet = Pick<SetRow, 'id' | 'type' | 'typeSource' | 'weightKg'>;
const s = (id: string, weightKg: number | null, o: Partial<AutoSet> = {}): AutoSet => ({ id, type: 'working', typeSource: 'auto', weightKg, ...o });

describe('autoWarmups', () => {
  it('is 60%', () => expect(WARMUP_PCT).toBe(0.6));

  it('turns a set below 60% of the entry\'s heaviest set into a warm-up', () => {
    expect(autoWarmups([s('a', 40), s('b', 80)])).toEqual([{ id: 'a', type: 'warmup' }]);
  });
  it('leaves a set at exactly 60% alone', () => {
    expect(autoWarmups([s('a', 48), s('b', 80)])).toEqual([]);
  });
  it('never touches a set whose type you chose by hand', () => {
    expect(autoWarmups([s('a', 40, { typeSource: 'manual' }), s('b', 80)])).toEqual([]);
    expect(autoWarmups([s('a', 40, { typeSource: 'manual', type: 'warmup' }), s('b', 30)])).toEqual([]);
  });
  it('skips sets with no weight (bodyweight, band) and entries with no weight at all', () => {
    expect(autoWarmups([s('a', null), s('b', null)])).toEqual([]);
    expect(autoWarmups([s('a', null), s('b', 80)])).toEqual([]);
    expect(autoWarmups([s('a', 0), s('b', 0)])).toEqual([]);
  });
  it('measures against the heaviest set even if you typed that one by hand', () => {
    expect(autoWarmups([s('a', 40), s('b', 80, { typeSource: 'manual', type: 'drop' })])).toEqual([{ id: 'a', type: 'warmup' }]);
  });
  it('puts an automatic warm-up back to working when the heaviest set is gone', () => {
    expect(autoWarmups([s('a', 50, { type: 'warmup' }), s('b', 80)])).toEqual([{ id: 'a', type: 'working' }]);
    expect(autoWarmups([s('a', 40, { type: 'warmup' })])).toEqual([{ id: 'a', type: 'working' }]);
  });
  it('only returns what has to change', () => {
    expect(autoWarmups([s('a', 40, { type: 'warmup' }), s('b', 80)])).toEqual([]);
  });
  it('does not turn automatic drop or failure sets into anything', () => {
    expect(autoWarmups([s('a', 20, { type: 'drop' }), s('b', 80)])).toEqual([]);
  });
});

describe('set type chip', () => {
  it('cycles Working -> Warm-up -> Drop -> Failure -> Working', () => {
    expect(nextSetType('working')).toBe('warmup');
    expect(nextSetType('warmup')).toBe('drop');
    expect(nextSetType('drop')).toBe('failure');
    expect(nextSetType('failure')).toBe('working');
  });
});

describe('entryStatus', () => {
  it('not started, in progress, done', () => {
    expect(entryStatus({ sets: [] })).toBe('not_started');
    expect(entryStatus({ sets: [1] })).toBe('in_progress');
    expect(entryStatus({ sets: [1], doneAt: '2026-11-11T18:00:00+05:30' })).toBe('done');
  });
  it('a done mark without sets does not count', () => {
    expect(entryStatus({ sets: [], doneAt: '2026-11-11T18:00:00+05:30' })).toBe('not_started');
  });
});

describe('left and right sets', () => {
  it('a left/right pair is one set in the totals and numbering, but all its volume counts', () => {
    const sets = [
      { weightKg: 20, reps: 10, type: 'working' as const, side: 'l' as const },
      { weightKg: 20, reps: 8, type: 'working' as const, side: 'r' as const },
      { weightKg: 20, reps: 9, type: 'working' as const },
    ];
    const stats = sessionStats([{ exerciseId: 'x', sets }], new Map([['x', { measure: 'reps' as const }]]));
    expect(stats).toEqual({ workingSets: 2, totalSets: 2, exercises: 1, volumeKg: 20 * 10 + 20 * 8 + 20 * 9 });
    expect(nextSetNumber(sets)).toBe(3);
    expect(nextSetNumber([])).toBe(1);
  });
});

describe('reordering', () => {
  it('moveItem moves one item and keeps the rest in order', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });
  it('moveItem ignores moves off the ends and does not change the input', () => {
    const list = ['a', 'b'];
    expect(moveItem(list, 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(list, 1, 5)).toEqual(['a', 'b']);
    expect(moveItem(list, 0, 0)).toEqual(['a', 'b']);
    expect(list).toEqual(['a', 'b']);
  });
  it('indexFromY finds the slot under your finger', () => {
    const rects = [{ top: 0, bottom: 100 }, { top: 100, bottom: 200 }, { top: 200, bottom: 300 }];
    expect(indexFromY(10, rects)).toBe(0);
    expect(indexFromY(120, rects)).toBe(1);
    expect(indexFromY(260, rects)).toBe(2);
    expect(indexFromY(900, rects)).toBe(2);
    expect(indexFromY(-50, rects)).toBe(0);
  });
});

describe('keypad', () => {
  const kg = { decimal: true, max: MAX_WEIGHT_KG };
  const reps = { decimal: false, max: MAX_REPS };
  const type = (keys: string[], o: { decimal: boolean; max: number }, start = '') => keys.reduce((t, k) => applyKey(t, k, o), start);

  it('types digits and a decimal point', () => {
    expect(type(['6', '2', '.', '5'], kg)).toBe('62.5');
    expect(keypadValue('62.5')).toBe(62.5);
  });
  it('a leading point becomes 0.', () => expect(type(['.', '5'], kg)).toBe('0.5'));
  it('replaces a lone zero instead of writing 05', () => expect(type(['0', '5'], kg)).toBe('5'));
  it('allows one point and two decimals only', () => {
    expect(type(['1', '.', '.', '2', '5', '7'], kg)).toBe('1.25');
  });
  it('has no point for reps', () => expect(type(['1', '.', '2'], reps)).toBe('12'));
  it('ignores a key that would go over the limit', () => {
    expect(type(['5', '0', '0'], kg)).toBe('500');
    expect(type(['5', '0', '0', '1'], kg)).toBe('500');
    expect(type(['1', '0', '0', '0'], reps)).toBe('100');
    expect(MAX_REPS).toBe(100);
    expect(MAX_WEIGHT_KG).toBe(500);
  });
  it('backspace and clear', () => {
    expect(applyKey('62.5', 'back', kg)).toBe('62.');
    expect(applyKey('7', 'back', kg)).toBe('');
    expect(applyKey('', 'back', kg)).toBe('');
    expect(applyKey('62.5', 'clear', kg)).toBe('');
    expect(keypadValue('')).toBe(0);
    expect(keypadValue('12.')).toBe(12);
  });
});

describe('labels for one-side exercises', () => {
  it('says per side', () => {
    expect(repsLabel({ measure: 'reps', unilateral: true })).toBe('Reps per side');
    expect(repsLabel({ measure: 'reps', unilateral: false })).toBe('Reps');
    expect(repsLabel({ measure: 'time_s', unilateral: true })).toBe('Seconds per side');
    expect(repsLabel({ measure: 'distance_m', unilateral: false })).toBe('Metres');
  });
});

describe('rowStats (totals from stored entry statistics)', () => {
  it('matches sessionStats worked out from the raw sets', async () => {
    const { entryStat } = await import('@/domain/calc');
    const { rowStats } = await import('@/domain/session');
    const ex = { measure: 'reps' as const };
    const mk = (weightKg: number, reps: number, type: 'working' | 'warmup', side?: 'l' | 'r') => ({ weightKg, reps, type, ...(side ? { side } : {}) });
    const a = [mk(20, 10, 'warmup'), mk(40, 8, 'working'), mk(40, 8, 'working', 'l'), mk(40, 7, 'working', 'r')];
    const b = [mk(60, 5, 'working')];
    const raw = sessionStats([{ exerciseId: 'a', sets: a }, { exerciseId: 'b', sets: b }], new Map([['a', ex], ['b', ex]]));
    const stored = [a, b].map((sets, i) => entryStat({ id: 'e' + i, exerciseId: 'x', date: '2026-11-01' }, sets as never, ex as never, null, []));
    expect(rowStats(stored)).toEqual(raw);
  });
});
