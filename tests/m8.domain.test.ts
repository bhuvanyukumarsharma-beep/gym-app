import { describe, expect, it } from 'vitest';
import { SEED } from '@/data/seed';
import { comparePair, datesWithPose, fitWithin, parsePhotoIndex, photoReminderDue, photoSets, PHOTO_LONG_EDGE, type PhotoMeta } from '@/domain/photos';
import { NEW_RECORD_DAYS, buildRecordCards } from '@/domain/records';
import { RECAP_MIN_WORKOUTS, buildMonthlyRecap, homeRecapMonth, isMonthKey, monthBounds, monthLabel, monthOf, recapMonths, shiftMonth } from '@/domain/recap';
import { prBadge } from '@/domain/format';
import { BENCH, CURL, LEG_CURL, ROW, SQUAT, TODAY, monthFixture } from './fixtures/month';

const exById = new Map(SEED.exercises.map((e) => [e.id, e]));

describe('photo sizes', () => {
  it('scales the long edge down to 1280 and never up', () => {
    expect(PHOTO_LONG_EDGE).toBe(1280);
    expect(fitWithin(4000, 3000)).toEqual({ width: 1280, height: 960 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 960, height: 1280 });
    expect(fitWithin(1280, 720)).toEqual({ width: 1280, height: 720 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(5000, 1)).toEqual({ width: 1280, height: 1 });
  });
});

describe('photo reminder', () => {
  it('is due once the last set is as old as the interval, and not before', () => {
    expect(photoReminderDue('2026-10-15', '2026-11-12', 4)).toEqual({ due: true, weeksSince: 4 });
    expect(photoReminderDue('2026-10-16', '2026-11-12', 4)).toEqual({ due: false, weeksSince: 3 });
    expect(photoReminderDue('2026-10-29', '2026-11-12', 2)).toEqual({ due: true, weeksSince: 2 });
    expect(photoReminderDue('2026-10-23', '2026-11-12', 3)).toEqual({ due: false, weeksSince: 2 });
  });
  it('does not nag before the first set of photos', () => {
    expect(photoReminderDue(null, '2026-11-12', 4)).toEqual({ due: false, weeksSince: null });
  });
  it('a photo dated in the future is not due', () => {
    expect(photoReminderDue('2026-12-01', '2026-11-12', 2).due).toBe(false);
  });
});

describe('photo sets and compare', () => {
  const p = (id: string, date: string, pose: PhotoMeta['pose'], bodyweightKg?: number): PhotoMeta => ({ id, date, pose, bodyweightKg });
  const photos = [p('a', '2026-09-01', 'front', 80), p('b', '2026-09-01', 'side', 80), p('c', '2026-10-01', 'front', 78.5), p('d', '2026-10-01', 'back'), p('e', '2026-11-01', 'front')];
  it('groups by date, newest first, with each pose and the weight saved with them', () => {
    const sets = photoSets(photos);
    expect(sets.map((s) => s.date)).toEqual(['2026-11-01', '2026-10-01', '2026-09-01']);
    expect(Object.keys(sets[2].photos)).toEqual(['front', 'side']);
    expect(sets[1].bodyweightKg).toBe(78.5);
    expect(sets[0].bodyweightKg).toBeUndefined();
  });
  it('pairs two dates for one pose, earlier first whichever order they are asked in, with the weight difference', () => {
    const pair = comparePair(photos, '2026-10-01', '2026-09-01', 'front')!;
    expect(pair.before.id).toBe('a');
    expect(pair.after.id).toBe('c');
    expect(pair.days).toBe(30);
    expect(pair.weightDiffKg).toBe(-1.5);
  });
  it('no weight difference when either photo has no weight; nothing when a pose is missing or the dates match', () => {
    expect(comparePair(photos, '2026-10-01', '2026-11-01', 'front')?.weightDiffKg).toBeNull();
    expect(comparePair(photos, '2026-09-01', '2026-10-01', 'side')).toBeNull();
    expect(comparePair(photos, '2026-09-01', '2026-09-01', 'front')).toBeNull();
  });
  it('offers the dates that have a photo of the pose', () => {
    expect(datesWithPose(photos, 'front')).toEqual(['2026-11-01', '2026-10-01', '2026-09-01']);
    expect(datesWithPose(photos, 'back')).toEqual(['2026-10-01']);
  });
});

describe('photo zip index', () => {
  const good = { app: 'gym-app-photos', version: 1, exportedAt: '2026-11-12T10:00:00+05:30', photos: [{ id: 'a', date: '2026-10-01', pose: 'front', file: 'photos/a.jpg', bodyweightKg: 78, note: 'hi' }] };
  it('reads a good index', () => {
    const r = parsePhotoIndex(good);
    expect(r).toMatchObject({ ok: true, skipped: 0 });
    expect(r.ok && r.index.photos[0]).toMatchObject({ id: 'a', pose: 'front', bodyweightKg: 78, note: 'hi' });
  });
  it('refuses other files and newer versions', () => {
    expect(parsePhotoIndex(null)).toMatchObject({ ok: false });
    expect(parsePhotoIndex({ ...good, app: 'other' })).toMatchObject({ ok: false });
    expect(parsePhotoIndex({ ...good, version: 99 })).toMatchObject({ ok: false, error: expect.stringContaining('newer') });
    expect(parsePhotoIndex({ ...good, photos: 'x' })).toMatchObject({ ok: false });
  });
  it('skips entries that are unusable, including paths that climb out of the zip, and counts them', () => {
    const r = parsePhotoIndex({ ...good, photos: [...good.photos, { id: 'b', date: 'nope', pose: 'front', file: 'photos/b.jpg' }, { id: 'c', date: '2026-10-01', pose: 'left', file: 'photos/c.jpg' }, { id: 'd', date: '2026-10-01', pose: 'side', file: '../evil.jpg' }, { id: 'e', date: '2026-10-01', pose: 'side', file: '/abs.jpg' }, null] });
    expect(r).toMatchObject({ ok: true, skipped: 5 });
    expect(r.ok && r.index.photos).toHaveLength(1);
  });
});

describe('PR wall', () => {
  const { stats } = monthFixture();
  const cards = buildRecordCards(stats, exById, TODAY);
  it('has one card per trained exercise, the newest record first, ties by name', () => {
    expect(cards.map((c) => c.exerciseId)).toEqual([CURL, BENCH, SQUAT, LEG_CURL, ROW]);
  });
  it('shows the heaviest set, best e1RM and most reps with the date each was reached', () => {
    const bench = cards.find((c) => c.exerciseId === BENCH)!;
    expect(bench.heaviest).toEqual({ kg: 60, date: '2026-10-19' });
    expect(bench.e1rm).toEqual({ kg: 86, date: '2026-11-09' });
    expect(bench.reps).toEqual({ value: 10, loadKg: null, date: '2026-10-19' });
    expect(bench.latestRecord).toBe('2026-11-09');
    expect(bench.workouts).toBe(4);
  });
  it('an exercise that never set a record falls back to its first workout for sorting', () => {
    const row = cards.find((c) => c.exerciseId === ROW)!;
    expect(row.latestRecord).toBe('2026-10-20');
    expect(row.isNew).toBe(false);
  });
  it('New for 14 days after the workout that set a record, the same workouts the summary flags', () => {
    expect(NEW_RECORD_DAYS).toBe(14);
    expect(cards.find((c) => c.exerciseId === BENCH)!.isNew).toBe(true);
    expect(buildRecordCards(stats, exById, '2026-11-23').find((c) => c.exerciseId === BENCH)!.isNew).toBe(true); // 14 days after 9 Nov
    expect(buildRecordCards(stats, exById, '2026-11-24').find((c) => c.exerciseId === BENCH)!.isNew).toBe(false);
    expect(buildRecordCards(stats, exById, TODAY).find((c) => c.exerciseId === SQUAT)!.isNew).toBe(false);
  });
  it('ignores workouts after today, and an empty history has no cards', () => {
    expect(buildRecordCards(stats, exById, '2026-10-21').find((c) => c.exerciseId === BENCH)!.workouts).toBe(1);
    expect(buildRecordCards([], exById, TODAY)).toEqual([]);
  });
  it('the summary badge and the wall agree on which workouts set a record', () => {
    for (const s of stats) expect(prBadge(s) !== null).toBe(s.prFlags.length > 0);
  });
});

describe('monthly recap of the fixture month (worked out by hand)', () => {
  const { stats, sessions } = monthFixture();
  const input = { stats, sessions, exById };
  const nov = buildMonthlyRecap(input, '2026-11');
  it('totals the month and the month before', () => {
    // Nov: 5 workouts, 26 sets of 600 kg each. Oct: 6 workouts, 32 sets.
    expect(nov.totals).toEqual({ workouts: 5, sets: 26, volumeKg: 15600 });
    expect(nov.previous).toEqual({ workouts: 6, sets: 32, volumeKg: 19200 });
    expect(nov.comparable).toBe(true);
  });
  it('workouts per day type and the records that were set', () => {
    expect(nov.byDay).toEqual({ push: 2, pull: 2, legs: 1, other: 0, cali: 0 });
    expect(nov.newRecords).toBe(4); // bench and curl on both weeks
  });
  it('the lift with the biggest e1RM gain on its best before the month: bench, +4 kg', () => {
    expect(nov.biggestGain).toMatchObject({ exerciseId: BENCH, gainKg: 4, e1rmKg: 86 });
    expect(nov.biggestGain!.pct).toBeCloseTo((4 / 82) * 100, 6);
  });
  it('the most-trained muscle counts helping muscles half: biceps 6 + 3 = 9 beats chest 8', () => {
    expect(nov.topMuscle).toEqual({ muscleId: 'biceps', sets: 9 });
  });
  it('the longest gap between workouts in the month: 5 Nov to 9 Nov', () => {
    expect(nov.longestGap).toEqual({ days: 4, from: '2026-11-05', to: '2026-11-09' });
  });
  it('the first month has nothing before it: no gain, and zero totals for the month before', () => {
    const oct = buildMonthlyRecap(input, '2026-10');
    expect(oct.totals.workouts).toBe(6);
    expect(oct.previous).toEqual({ workouts: 0, sets: 0, volumeKg: 0 });
    expect(oct.biggestGain).toBeNull();
    expect(oct.newRecords).toBe(2);
    expect(oct.longestGap).toEqual({ days: 4, from: '2026-10-22', to: '2026-10-26' });
  });
  it('a month with fewer than 4 workouts is not comparable, and an empty month is just zeros', () => {
    expect(RECAP_MIN_WORKOUTS).toBe(4);
    const three = buildMonthlyRecap({ ...input, sessions: sessions.filter((s) => s.date < '2026-11-09' && s.date >= '2026-11-01') }, '2026-11');
    expect(three.totals.workouts).toBe(3);
    expect(three.comparable).toBe(false);
    const dec = buildMonthlyRecap(input, '2026-12');
    expect(dec.totals).toEqual({ workouts: 0, sets: 0, volumeKg: 0 });
    expect(dec.comparable).toBe(false);
    expect(dec.topMuscle).toBeNull();
    expect(dec.longestGap).toBeNull();
    expect(dec.biggestGain).toBeNull();
  });
  it('a lift that did not improve is never the biggest gain', () => {
    const flat = stats.map((s) => (s.exerciseId === BENCH || s.exerciseId === CURL ? { ...s, bestE1rm: 50 } : s));
    expect(buildMonthlyRecap({ ...input, stats: flat }, '2026-11').biggestGain).toBeNull();
  });
});

describe('months', () => {
  it('month keys, bounds, shifting and labels', () => {
    expect(isMonthKey('2026-11')).toBe(true);
    expect(isMonthKey('2026-13')).toBe(false);
    expect(isMonthKey('2026-1')).toBe(false);
    expect(monthOf('2026-11-12')).toBe('2026-11');
    expect(monthBounds('2026-11')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(monthBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(monthLabel('2026-10')).toBe('October 2026');
  });
  const { sessions } = monthFixture();
  it('lists months from this one back to the first workout', () => {
    expect(recapMonths(sessions, TODAY)).toEqual([{ month: '2026-11', workouts: 5 }, { month: '2026-10', workouts: 6 }]);
    expect(recapMonths(sessions, '2027-01-05').map((m) => `${m.month}:${m.workouts}`)).toEqual(['2027-01:0', '2026-12:0', '2026-11:5', '2026-10:6']);
    expect(recapMonths([], TODAY)).toEqual([]);
  });
  it('the Home card points at the month just ended from the 1st to the 7th, only if you trained in it', () => {
    expect(homeRecapMonth('2026-11-01', sessions)).toBe('2026-10');
    expect(homeRecapMonth('2026-11-07', sessions)).toBe('2026-10');
    expect(homeRecapMonth('2026-11-08', sessions)).toBeNull();
    expect(homeRecapMonth('2026-12-03', sessions)).toBe('2026-11');
    expect(homeRecapMonth('2027-02-03', sessions)).toBeNull(); // no January workouts
  });
});
