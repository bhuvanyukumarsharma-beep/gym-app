import { describe, expect, it } from 'vitest';
import { avoidJointsFrom, avoidLabel, newPainMark, painSafetyMessage } from '@/domain/pain';
import { PAIN_AVOID_DAYS, PAIN_AVOID_MIN_SEVERITY } from '@/domain/constants';
import type { PainMark } from '@/types';

const ctx = { id: 'p1', sessionId: 's1', entryId: 'e1', now: '2026-11-12T18:00:00+05:30' };
const mark = (o: Partial<PainMark>): PainMark => ({
  id: 'x', sessionId: 's', entryId: null, kind: 'joint', locationId: 'knee', side: 'r', severity: 2,
  createdAt: '2026-11-10T18:00:00+05:30', ...o,
});

describe('newPainMark', () => {
  it('a right knee mark saves locationId knee, side r and its severity', () => {
    const m = newPainMark({ kind: 'joint', locationId: 'knee', side: 'r', severity: 2 }, ctx);
    expect(m).toMatchObject({ kind: 'joint', locationId: 'knee', side: 'r', severity: 2, sessionId: 's1', entryId: 'e1', id: 'p1', createdAt: ctx.now });
  });

  it('neck and lower spine have no side, whatever was passed', () => {
    expect(newPainMark({ kind: 'joint', locationId: 'neck', side: 'l', severity: 1 }, ctx).side).toBeNull();
    expect(newPainMark({ kind: 'joint', locationId: 'lower_spine', side: 'both', severity: 1 }, ctx).side).toBeNull();
  });

  it('keeps both, type, set number and a trimmed note; leaves out empty ones', () => {
    const m = newPainMark({ kind: 'muscle', locationId: 'biceps', side: 'both', severity: 3, type: 'strain', setOrder: 3, note: '  sharp on the way up ' }, ctx);
    expect(m).toMatchObject({ side: 'both', type: 'strain', setOrder: 3, note: 'sharp on the way up' });
    const bare = newPainMark({ kind: 'muscle', locationId: 'biceps', side: 'l', severity: 1, note: '   ' }, ctx);
    expect('note' in bare).toBe(false);
    expect('type' in bare).toBe(false);
  });

  it('a mark made outside an exercise has a null entryId', () => {
    expect(newPainMark({ kind: 'joint', locationId: 'knee', side: 'r', severity: 1 }, { ...ctx, entryId: null }).entryId).toBeNull();
  });
});

describe('painSafetyMessage', () => {
  it('gives a message for severity 3', () => {
    expect(painSafetyMessage({ severity: 3 })).toMatch(/stop/i);
  });
  it('gives a message for tingling or numbness at any severity', () => {
    expect(painSafetyMessage({ severity: 1, type: 'tingling' })).toMatch(/stop/i);
  });
  it('gives nothing for mild or moderate pain without tingling', () => {
    expect(painSafetyMessage({ severity: 1 })).toBeNull();
    expect(painSafetyMessage({ severity: 2, type: 'strain' })).toBeNull();
  });
});

describe('avoidJointsFrom: joints to keep out of swaps', () => {
  const today = '2026-11-12';
  it('uses the constants: 14 days, severity 2 and up', () => {
    expect(PAIN_AVOID_DAYS).toBe(14);
    expect(PAIN_AVOID_MIN_SEVERITY).toBe(2);
  });
  it('includes a moderate joint mark from 2 days ago', () => {
    expect(avoidJointsFrom([mark({})], today)).toEqual([{ joint: 'knee', side: 'r' }]);
  });
  it('ignores mild marks, old marks (over 14 days), and muscle marks', () => {
    const marks = [
      mark({ severity: 1 }),
      mark({ locationId: 'elbow', createdAt: '2026-10-28T10:00:00+05:30' }),
      mark({ kind: 'muscle', locationId: 'biceps', side: 'l' }),
    ];
    expect(avoidJointsFrom(marks, today)).toEqual([]);
  });
  it('a mark exactly 14 days old still counts; 15 days does not', () => {
    expect(avoidJointsFrom([mark({ createdAt: '2026-10-29T08:00:00+05:30' })], today)).toHaveLength(1);
    expect(avoidJointsFrom([mark({ createdAt: '2026-10-28T08:00:00+05:30' })], today)).toHaveLength(0);
  });
  it('merges the same joint on both sides into side both, and lists each joint once', () => {
    const marks = [mark({ side: 'l' }), mark({ id: 'y', side: 'r' }), mark({ id: 'z', side: 'r', severity: 3 })];
    expect(avoidJointsFrom(marks, today)).toEqual([{ joint: 'knee', side: 'both' }]);
  });
  it('neck has no side', () => {
    expect(avoidJointsFrom([mark({ locationId: 'neck', side: null })], today)).toEqual([{ joint: 'neck', side: null }]);
  });
});

describe('avoidLabel: the swap sheet subtitle', () => {
  it('is null when nothing is avoided', () => {
    expect(avoidLabel([])).toBeNull();
  });
  it('names one joint with its side', () => {
    expect(avoidLabel([{ joint: 'knee', side: 'r' }])).toBe('Avoiding exercises that load your right knee');
  });
  it('names two joints', () => {
    expect(avoidLabel([{ joint: 'knee', side: 'r' }, { joint: 'shoulder', side: 'l' }])).toBe('Avoiding exercises that load your right knee and left shoulder');
  });
  it('a joint hurt on both sides reads as the plural', () => {
    expect(avoidLabel([{ joint: 'knee', side: 'both' }])).toBe('Avoiding exercises that load your knees');
  });
  it('says neck and lower back plainly', () => {
    expect(avoidLabel([{ joint: 'neck', side: null }, { joint: 'lower_spine', side: null }])).toBe('Avoiding exercises that load your neck and lower back');
  });
});
