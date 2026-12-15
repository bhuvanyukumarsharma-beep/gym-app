import { describe, expect, it } from 'vitest';
import { SEED } from '@/data/seed';
import { BACKUP_REMINDER_DAYS, backupCounts, backupDue } from '@/domain/backup';
import { CSV_HEADER, csvField, setsCsv, type CsvSet } from '@/domain/csv';
import { FELT_PERSONAL_MIN_ENTRIES, personalMuscleWeights } from '@/domain/felt';
import { heatLevels, weekWindow, weeklySetsByMuscle } from '@/domain/heat';
import { clampRest, installCardMode, isIosUserAgent, updateAction } from '@/domain/pwa';
import { W1 } from '@/domain/rules/weekly';
import { cleanOverrides, effectiveRegions, isOverridden, validateTarget } from '@/domain/targets';
import { monthContext, BENCH } from './fixtures/month';
import type { FeltMark, MuscleId } from '@/types';

describe('CSV', () => {
  it('quotes a field with a comma, a quote, a line break or edge spaces, and doubles the quotes', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('line1\nline2')).toBe('"line1\nline2"');
    expect(csvField(' padded')).toBe('" padded"');
    expect(csvField(62.5)).toBe('62.5');
    expect(csvField(0)).toBe('0');
    expect(csvField(null)).toBe('');
    expect(csvField(undefined)).toBe('');
  });
  it('keeps text that a spreadsheet would run as a formula as text, but leaves numbers alone', () => {
    expect(csvField('=SUM(A1)', { text: true })).toBe("'=SUM(A1)");
    expect(csvField('-5 kg drop', { text: true })).toBe("'-5 kg drop");
    expect(csvField(-5)).toBe('-5');
    expect(csvField('Bench', { text: true })).toBe('Bench');
  });
  const row = (o: Partial<CsvSet> = {}): CsvSet => ({ date: '2026-11-12', day: 'push', exercise: 'Bench Press', set: 1, type: 'working', weightKg: 60, reps: 10, ...o });
  it('one header line, then one line per set, CRLF endings and a byte order mark', () => {
    const out = setsCsv([row(), row({ set: 2, weightKg: 62.5, reps: 8, rir: 1 })]);
    expect(out.startsWith('﻿')).toBe(true);
    const lines = out.slice(1).split('\r\n');
    expect(lines[0]).toBe(CSV_HEADER.join(','));
    // The calisthenics columns (calisthenics spec 18.7) are appended after note, so older spreadsheets still line up.
    expect(lines[0]).toBe('date,day,exercise,set,type,side,weight_kg,reps,seconds,metres,rir,note,mode,focus,ladder,added_kg,band,form_broke,gtg,format');
    expect(lines[1]).toBe('2026-11-12,push,Bench Press,1,working,,60,10,,,,,,,,,,,,');
    expect(lines[2]).toBe('2026-11-12,push,Bench Press,2,working,,62.5,8,,,1,,,,,,,,,');
    expect(lines[3]).toBe('');
  });
  it('a note with a comma and a quote survives a round trip through a simple parser', () => {
    const note = 'felt "off", left elbow\nrested 3 min';
    const out = setsCsv([row({ note })]);
    const body = out.slice(1).split('\r\n').slice(1).join('\r\n');
    // minimal RFC 4180 parse of the single data row
    const fields: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (quoted) {
        if (c === '"' && body[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { fields.push(cur); cur = ''; } else if (c === '\r') break;
      else cur += c;
    }
    fields.push(cur);
    expect(fields).toHaveLength(20);
    expect(fields[11]).toBe(note);
    expect(fields[2]).toBe('Bench Press');
  });
  it('left and right rows, seconds and metres are kept', () => {
    const out = setsCsv([row({ side: 'l', weightKg: null, reps: null, seconds: 40 }), row({ exercise: 'Farmer carry', metres: 30, reps: null })]);
    const lines = out.slice(1).split('\r\n');
    expect(lines[1]).toBe('2026-11-12,push,Bench Press,1,working,l,,,40,,,,,,,,,,,');
    expect(lines[2]).toBe('2026-11-12,push,Farmer carry,1,working,,60,,,30,,,,,,,,,,');
  });
  it('no sets is just the header', () => {
    expect(setsCsv([])).toBe(`﻿${CSV_HEADER.join(',')}\r\n`);
  });
});

describe('backup counts and reminder', () => {
  const file = (sessions: number, sets: number, logs: object[]) => ({ tables: { sessions: Array(sessions).fill({}), sets: Array(sets).fill({}), bodyLogs: logs } }) as unknown as Parameters<typeof backupCounts>[0];
  it('says what is in a backup, in words', () => {
    expect(backupCounts(file(412, 9870, Array(35).fill({ weightKg: 70 }))).text).toBe('412 workouts, 9,870 sets, 35 weigh-ins');
    expect(backupCounts(file(1, 1, [{ weightKg: 70 }])).text).toBe('1 workout, 1 set, 1 weigh-in');
    expect(backupCounts(file(0, 0, [])).text).toBe('0 workouts, 0 sets, 0 weigh-ins');
  });
  it('a body log with only measurements is not a weigh-in', () => {
    expect(backupCounts(file(1, 3, [{ weightKg: 70 }, { waistCm: 82 }, { weightKg: undefined }])).weighIns).toBe(1);
  });
  const now = Date.parse('2026-11-12T12:00:00+05:30');
  it('is due after 7 whole days, not before', () => {
    expect(BACKUP_REMINDER_DAYS).toBe(7);
    expect(backupDue('2026-11-05T12:00:00+05:30', now, true)).toEqual({ due: true, days: 7 });
    expect(backupDue('2026-11-05T12:00:01+05:30', now, true)).toEqual({ due: false, days: 6 });
    expect(backupDue('2026-11-11T12:00:00+05:30', now, true)).toEqual({ due: false, days: 1 });
  });
  it('is due when there has never been a backup, but never with no workouts', () => {
    expect(backupDue(undefined, now, true)).toEqual({ due: true, days: null });
    expect(backupDue('not a date', now, true)).toEqual({ due: true, days: null });
    expect(backupDue(undefined, now, false)).toEqual({ due: false, days: null });
  });
  it('a backup dated in the future is not overdue', () => {
    expect(backupDue('2026-12-01T00:00:00+05:30', now, true)).toEqual({ due: false, days: 0 });
  });
  it('disappears after saving: a backup from this minute is not due', () => {
    expect(backupDue('2026-11-12T12:00:00+05:30', now, true).due).toBe(false);
  });
});

describe('install card, update card, rest length', () => {
  it('install: the browser prompt, or the iPhone hint, never once installed or dismissed', () => {
    const base = { hasPrompt: false, ios: false, standalone: false, dismissed: false };
    expect(installCardMode({ ...base, hasPrompt: true })).toBe('prompt');
    expect(installCardMode({ ...base, ios: true })).toBe('ios');
    expect(installCardMode({ ...base, hasPrompt: true, ios: true })).toBe('prompt');
    expect(installCardMode(base)).toBeNull();
    expect(installCardMode({ ...base, hasPrompt: true, standalone: true })).toBeNull();
    expect(installCardMode({ ...base, ios: true, dismissed: true })).toBeNull();
  });
  it('spots an iPhone, an iPad and an iPad that says it is a Mac', () => {
    expect(isIosUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe(true);
    expect(isIosUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBe(true);
    expect(isIosUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(isIosUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isIosUserAgent('Mozilla/5.0 (Linux; Android 14)')).toBe(false);
  });
  it('update: hidden until ready, never a reload during a workout', () => {
    expect(updateAction({ needRefresh: false, workoutOpen: false })).toBe('hidden');
    expect(updateAction({ needRefresh: false, workoutOpen: true })).toBe('hidden');
    expect(updateAction({ needRefresh: true, workoutOpen: false })).toBe('reload');
    expect(updateAction({ needRefresh: true, workoutOpen: true })).toBe('finish-first');
  });
  it('rest length stays between 60 and 300 seconds', () => {
    expect(clampRest(120)).toBe(120);
    expect(clampRest(10)).toBe(60);
    expect(clampRest(999)).toBe(300);
    expect(clampRest(97.4)).toBe(97);
  });
});

describe('muscle target overrides', () => {
  it('validateTarget', () => {
    expect(validateTarget(10, 20)).toBeNull();
    expect(validateTarget(0, 0)).toBeNull();
    expect(validateTarget(-1, 5)).toMatch(/below 0/);
    expect(validateTarget(12, 10)).toMatch(/maximum cannot be below/);
    expect(validateTarget(5, 61)).toMatch(/above 60/);
    expect(validateTarget(NaN, 5)).toMatch(/numbers/);
  });
  const lats = SEED.muscleRegions.find((r) => r.id === 'lats')!;
  it('effectiveRegions lays your targets over the defaults and ignores invalid ones', () => {
    const out = effectiveRegions(SEED.muscleRegions, { lats: { min: 6, max: 12 }, biceps: { min: 9, max: 3 } });
    expect(out.find((r) => r.id === 'lats')).toMatchObject({ targetMin: 6, targetMax: 12 });
    expect(out.find((r) => r.id === 'biceps')).toMatchObject({ targetMin: 10, targetMax: 20 });
    expect(out).toHaveLength(23);
    expect(effectiveRegions(SEED.muscleRegions, undefined)).toEqual(SEED.muscleRegions);
  });
  it('cleanOverrides drops an override equal to the default, and invalid ones', () => {
    expect(cleanOverrides({ lats: { min: lats.targetMin, max: lats.targetMax }, biceps: { min: 5, max: 3 }, triceps: { min: 8, max: 14 } }, SEED.muscleRegions)).toEqual({ triceps: { min: 8, max: 14 } });
    expect(isOverridden(lats, { lats: { min: 1, max: 2 } })).toBe(true);
    expect(isOverridden(lats, {})).toBe(false);
  });
  it('heat levels use your target: 3 sets is pale by default but in range against 2 to 5', () => {
    const exById = new Map(SEED.exercises.map((e) => [e.id, e]));
    const stats = [{ entryId: 'a', exerciseId: 'barbell_row', date: '2026-11-10', workingSets: 3 }];
    const base = { exById, stats, felt: [], pain: [], today: '2026-11-12', week: 'this' as const };
    expect(heatLevels('volume', { ...base, regions: SEED.muscleRegions }).lats).toBe(1);
    expect(heatLevels('volume', { ...base, regions: effectiveRegions(SEED.muscleRegions, { lats: { min: 2, max: 5 } }) }).lats).toBe(2);
    expect(heatLevels('volume', { ...base, regions: effectiveRegions(SEED.muscleRegions, { lats: { min: 1, max: 2 } }) }).lats).toBe(3);
  });
  it('W1 uses your target: a lower minimum stops the nag, a higher one starts it', () => {
    const ctx = monthContext();
    expect(W1.evaluate(ctx).map((f) => f.targetId)).toContain('lats');
    const lowered = { ...ctx, regions: effectiveRegions(ctx.regions, { lats: { min: 3, max: 8 } }) };
    expect(W1.evaluate(lowered).map((f) => f.targetId)).not.toContain('lats');
    const raised = { ...ctx, regions: effectiveRegions(ctx.regions, { chest_lower: { min: 12, max: 20 } }) };
    expect(W1.evaluate(raised).find((f) => f.targetId === 'chest_lower')?.message).toContain('target 12–20');
  });
});

describe('Count volume by what I feel', () => {
  const edited = (entryId: string, map: Partial<Record<MuscleId, 1 | 2>>, source: FeltMark['source'] = 'edited'): FeltMark[] =>
    Object.entries(map).map(([muscleId, level]) => ({ entryId, muscleId: muscleId as MuscleId, level: level as 1 | 2, source }));
  const stat = (entryId: string, date: string) => ({ entryId, exerciseId: BENCH, date, workingSets: 4 });
  const entries = ['e1', 'e2', 'e3'].map((id, i) => stat(id, `2026-11-0${i + 2}`));
  const felt = entries.flatMap((s) => edited(s.entryId, { delt_front: 2, chest_lower: 1 }));

  it('needs 3 edited entries for an exercise before it uses your own split', () => {
    expect(FELT_PERSONAL_MIN_ENTRIES).toBe(3);
    expect(personalMuscleWeights(felt, entries).get(BENCH)).toEqual({ delt_front: 1, chest_lower: 0.5 });
    expect(personalMuscleWeights(felt.slice(0, 4), entries).size).toBe(0);
  });
  it('maps that were only accepted as they came (default) do not count', () => {
    const defaults = entries.flatMap((s) => edited(s.entryId, { delt_front: 2 }, 'default'));
    expect(personalMuscleWeights(defaults, entries).size).toBe(0);
  });
  it('weekly sets follow it: 4 sets give 4 to front delts (strong) and 2 to mid and lower chest (light), not the library split', () => {
    const exById = new Map(SEED.exercises.map((e) => [e.id, e]));
    const w = weekWindow('this', '2026-11-12');
    const week = [{ ...entries[2], date: '2026-11-10' }];
    expect(weeklySetsByMuscle(week, exById, w)).toMatchObject({ chest_lower: 4, delt_front: 2, triceps: 2 });
    const mine = personalMuscleWeights(felt, entries);
    const personal = weeklySetsByMuscle(week, exById, w, mine);
    expect(personal).toEqual({ delt_front: 4, chest_lower: 2 });
  });
  it('an exercise with no personal map keeps the library split even when others have one', () => {
    const exById = new Map(SEED.exercises.map((e) => [e.id, e]));
    const w = weekWindow('this', '2026-11-12');
    const row = [{ entryId: 'r', exerciseId: 'barbell_row', date: '2026-11-10', workingSets: 3 }];
    expect(weeklySetsByMuscle(row, exById, w, personalMuscleWeights(felt, entries))).toMatchObject({ lats: 3, upper_back: 3 });
  });
});
