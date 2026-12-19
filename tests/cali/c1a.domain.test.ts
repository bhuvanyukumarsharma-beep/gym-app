// C1a pure checks: training mode at start, which Home shows, kit availability, the calisthenics picker.
import { describe, expect, it } from 'vitest';
import { CALI_SEED, KIT_BY_ID, LADDERS } from '@/data/caliSeed';
import { SEED } from '@/data/seed';
import { gymHomeExtras, homeKind, showModeSwitch, startupMode, trainingModePatch } from '@/domain/cali/mode';
import { isAvailable, missingKit, needsText } from '@/domain/cali/kit';
import { FAMILY_LABEL, FAMILY_ORDER, FOCUS_FAMILIES, HOME_FOCUSES, caliPickerGroups, difficultyWord, isAdvanced, type CaliPickerInput } from '@/domain/cali/picker';
import { CALI_FOCUS_LABEL, workoutLabel } from '@/domain/cali/focus';
import { caliLastLine, caliSetsText } from '@/domain/cali/format';
import { DAY_LABEL } from '@/domain/constants';
import type { Exercise, KitItemId, KitState } from '@/types';
import { kit } from '../fixtures/cali/builders';

// The library as the app stores it: gym seed with overlays applied, plus calisthenics exercises.
const overlay = new Map(CALI_SEED.overlays.map((o) => [o.id, o]));
const LIBRARY: Exercise[] = [
  ...SEED.exercises.map((e) => (overlay.has(e.id) ? { ...e, discipline: overlay.get(e.id)!.discipline, cali: overlay.get(e.id)!.cali } : e)),
  ...CALI_SEED.exercises,
];
const byId = new Map(LIBRARY.map((e) => [e.id, e]));
const ADVANCED = new Set(LADDERS.filter((l) => l.advanced).flatMap((l) => l.steps.map((s) => s.exerciseId)).filter((id) => byId.get(id)?.cali?.skill));

describe('training mode at start (spec 3.1, 3.4)', () => {
  it('an owner with data and no mode gets gym and the What\'s new card', () => {
    expect(startupMode({ trainingMode: undefined, hasData: true, freshInstall: false })).toEqual({ setMode: 'gym', queueWhatsNew: true, markFresh: false });
  });
  it('a fresh install keeps no mode and is remembered as fresh', () => {
    expect(startupMode({ trainingMode: undefined, hasData: false, freshInstall: false })).toEqual({ queueWhatsNew: false, markFresh: true });
    expect(startupMode({ trainingMode: undefined, hasData: false, freshInstall: true })).toEqual({ queueWhatsNew: false, markFresh: false });
  });
  it('a fresh install that later has gym data becomes gym quietly, without the What\'s new card', () => {
    expect(startupMode({ trainingMode: undefined, hasData: true, freshInstall: true })).toEqual({ setMode: 'gym', queueWhatsNew: false, markFresh: false });
  });
  it('a chosen mode is never changed', () => {
    for (const m of ['gym', 'cali', 'both'] as const) expect(startupMode({ trainingMode: m, hasData: true, freshInstall: false })).toEqual({ queueWhatsNew: false, markFresh: false });
  });
});

describe('which Home shows (spec 2.1)', () => {
  it('gym and no mode show the gym Home without a switch; calisthenics shows its own; both follows the remembered choice', () => {
    expect(homeKind({ trainingMode: undefined, homeMode: 'cali' })).toBe('gym');
    expect(homeKind({ trainingMode: 'gym', homeMode: 'cali' })).toBe('gym');
    expect(homeKind({ trainingMode: 'cali', homeMode: 'gym' })).toBe('cali');
    expect(homeKind({ trainingMode: 'both', homeMode: 'gym' })).toBe('gym');
    expect(homeKind({ trainingMode: 'both', homeMode: 'cali' })).toBe('cali');
    expect(homeKind({ trainingMode: 'both', homeMode: undefined })).toBe('gym');
    expect([undefined, 'gym', 'cali', 'both'].map((m) => showModeSwitch({ trainingMode: m as never }))).toEqual([false, false, false, true]);
  });
  it('changing the mode in Settings only changes what Home shows', () => {
    expect(trainingModePatch('gym')).toEqual({ trainingMode: 'gym', homeMode: 'gym' });
    expect(trainingModePatch('both')).toEqual({ trainingMode: 'both', homeMode: 'cali' });
    expect(trainingModePatch('cali')).toEqual({ trainingMode: 'cali', homeMode: 'cali' });
  });
  it('the gym Home shows one calisthenics card at most, and the link only in gym mode', () => {
    expect(gymHomeExtras({ trainingMode: undefined }, undefined, false)).toEqual({ whatsNew: false, setUp: true, tryLink: false });
    expect(gymHomeExtras({ trainingMode: 'gym' }, 'pending', false)).toEqual({ whatsNew: true, setUp: false, tryLink: false });
    expect(gymHomeExtras({ trainingMode: 'gym' }, 'dismissed', false)).toEqual({ whatsNew: false, setUp: false, tryLink: true });
    expect(gymHomeExtras({ trainingMode: 'gym' }, undefined, true)).toEqual({ whatsNew: false, setUp: false, tryLink: false });
    expect(gymHomeExtras({ trainingMode: 'both' }, 'pending', false)).toEqual({ whatsNew: false, setUp: false, tryLink: false });
  });
});

describe('kit availability (logic 3.4)', () => {
  const KITS: Record<string, KitState> = {
    floorOnly: { items: ['floor'], bands: [], addedWeightsKg: [] },
    home: kit('wall', 'raised_surface', 'pullup_bar', 'bands'),
    everything: kit(...[...KIT_BY_ID.keys()]),
  };
  const withCali = LIBRARY.filter((e) => e.cali);

  it('every seed exercise: available exactly when every needs group has an item, and missing lists the unmet groups', () => {
    for (const [name, k] of Object.entries(KITS)) {
      const have = new Set<KitItemId>(['floor', ...k.items]);
      for (const e of withCali) {
        const want = e.cali!.needs.every((g) => g.some((i) => have.has(i)));
        expect(isAvailable(e, k), `${name}: ${e.id}`).toBe(want);
        expect(missingKit(e, k), `${name}: ${e.id}`).toEqual(e.cali!.needs.filter((g) => !g.some((i) => have.has(i))));
        expect(isAvailable(e, have)).toBe(want);
      }
    }
  });
  it('with everything ticked, every calisthenics exercise is available; with only the floor, some are', () => {
    expect(withCali.every((e) => isAvailable(e, KITS.everything))).toBe(true);
    const floor = withCali.filter((e) => isAvailable(e, KITS.floorOnly)).length;
    expect(floor).toBeGreaterThan(10);
    expect(floor).toBeLessThan(withCali.length);
  });
  it('gym-only exercises are never available in calisthenics mode', () => {
    expect(isAvailable(byId.get('barbell_bench_press')!, KITS.everything)).toBe(false);
    expect(missingKit(byId.get('barbell_bench_press')!, KITS.everything)).toEqual([]);
  });
  it('says what is missing in plain words', () => {
    const label = (id: KitItemId) => KIT_BY_ID.get(id)!.label.toLowerCase();
    expect(needsText([['rings']], label)).toBe(`Needs ${label('rings')}`);
    expect(needsText([['low_bar', 'rings'], ['raised_surface']], label)).toBe(`Needs ${label('low_bar')} or ${label('rings')}, plus ${label('raised_surface')}`);
    expect(needsText([['pullup_bar'], ['dip_bars']], label)).toBe(`Needs ${label('pullup_bar')} and ${label('dip_bars')}`);
    expect(needsText([], label)).toBe('');
  });
});

describe('calisthenics picker (spec 6)', () => {
  const base: Omit<CaliPickerInput, 'focus'> = { exercises: LIBRARY, scope: 'focus', kit: kit('pullup_bar', 'bands', 'parallettes'), onlyKit: true, showAdvanced: false, advancedSkillIds: ADVANCED, query: '' };
  const families = (focus: (typeof HOME_FOCUSES)[number], extra: Partial<typeof base> = {}) => caliPickerGroups({ ...base, focus, ...extra });

  it('Pull lists pull families only, by family order, easiest first, all doable with the kit, none advanced or gym-only', () => {
    const g = families('pull');
    expect(g.map((x) => x.id)).toEqual(FAMILY_ORDER.filter((f) => g.some((x) => x.id === f)));
    for (const grp of g) {
      expect(FOCUS_FAMILIES.pull.has(grp.id as never), grp.id).toBe(true);
      expect(grp.label).toBe(FAMILY_LABEL[grp.id as keyof typeof FAMILY_LABEL]);
      const d = grp.rows.map((r) => r.exercise.cali!.difficulty);
      expect(d).toEqual([...d].sort((a, b) => a - b));
      for (const r of grp.rows) {
        expect(r.available).toBe(true);
        expect(r.gymOnly).toBe(false);
        expect(isAdvanced(r.exercise, ADVANCED)).toBe(false);
      }
    }
    const ids = g.flatMap((x) => x.rows.map((r) => r.exercise.id));
    expect(ids).toContain('pull_up'); // shared exercise from the gym library
    expect(ids).toContain('negative_pull_up');
    expect(ids).not.toContain('ring_row'); // needs rings or a low bar
  });
  it('the kit toggle off shows what you cannot do too, marked with what is missing', () => {
    const rows = families('pull', { onlyKit: false }).flatMap((g) => g.rows);
    const ring = rows.find((r) => !r.available)!;
    expect(ring.missing.length).toBeGreaterThan(0);
  });
  it('Show advanced skills adds the hard ones', () => {
    const count = (showAdvanced: boolean) => families('pull', { showAdvanced, onlyKit: false }).flatMap((g) => g.rows).length;
    expect(count(true)).toBeGreaterThan(count(false));
  });
  it('Everything shows every family; Full already does', () => {
    const fams = (g: ReturnType<typeof families>) => g.map((x) => x.id).sort();
    expect(fams(families('push', { scope: 'all', onlyKit: false, showAdvanced: true }))).toEqual(fams(families('full', { onlyKit: false, showAdvanced: true })));
    expect(families('full', { onlyKit: false, showAdvanced: true }).length).toBe(FAMILY_ORDER.length);
  });
  it('a search covers the whole library, tags gym exercises and keeps unavailable ones (greyed)', () => {
    const g = families('legs', { query: 'press' });
    const gym = g.find((x) => x.id === 'gym')!;
    expect(gym.label).toBe('Gym exercises');
    expect(gym.rows.every((r) => r.gymOnly && !r.available)).toBe(true);
    expect(g[g.length - 1].id).toBe('gym');
    const rings = families('legs', { query: 'ring' }).flatMap((x) => x.rows);
    expect(rings.some((r) => !r.available && !r.gymOnly)).toBe(true);
  });
  it('a search can match extra words such as muscle names', () => {
    const g = families('full', { query: 'lats', searchText: (e) => e.primary.join(' ') });
    expect(g.flatMap((x) => x.rows).length).toBeGreaterThan(0);
  });
  it('hidden exercises are left out of lists but found by search', () => {
    const hidden = LIBRARY.map((e) => (e.id === 'negative_pull_up' ? { ...e, hidden: true } : e));
    const list = caliPickerGroups({ ...base, exercises: hidden, focus: 'pull' }).flatMap((g) => g.rows.map((r) => r.exercise.id));
    expect(list).not.toContain('negative_pull_up');
    const found = caliPickerGroups({ ...base, exercises: hidden, focus: 'pull', query: 'negative pull' }).flatMap((g) => g.rows.map((r) => r.exercise.id));
    expect(found).toContain('negative_pull_up');
  });
  it('difficulty in words', () => {
    expect([1, 3, 4, 6, 7, 8, 9, 10].map(difficultyWord)).toEqual(['Easy', 'Easy', 'Moderate', 'Moderate', 'Hard', 'Hard', 'Very hard', 'Very hard']);
  });
});

describe('focus labels', () => {
  it('every focus has a label and a workout title', () => {
    for (const f of Object.keys(CALI_FOCUS_LABEL)) expect(CALI_FOCUS_LABEL[f as keyof typeof CALI_FOCUS_LABEL]).toMatch(/^[A-Z]/);
    expect(workoutLabel('cali', 'pull', (d) => DAY_LABEL[d])).toBe('Pull · Calisthenics');
    expect(workoutLabel('cali', undefined, (d) => DAY_LABEL[d])).toBe('Calisthenics');
    expect(workoutLabel('push', undefined, (d) => DAY_LABEL[d])).toBe('Push');
  });
});

describe('calisthenics set text (spec 6.2)', () => {
  const w = (reps: number | null, more: Partial<{ seconds: number; weightKg: number | null; side: 'l' | 'r'; type: 'warmup' | 'working' }> = {}) =>
    ({ type: 'working' as const, reps, weightKg: null, ...more });
  it('reps, holds, added weight and sides', () => {
    expect(caliSetsText([w(8), w(8), w(7)], { measure: 'reps' })).toBe('8, 8, 7');
    expect(caliSetsText([w(null, { seconds: 20 }), w(null, { seconds: 18 })], { measure: 'time_s' })).toBe('20 s, 18 s');
    expect(caliSetsText([w(5, { weightKg: 10 }), w(5, { weightKg: 10 }), w(6, { weightKg: 0 })], { measure: 'reps' })).toBe('+10 kg × 5, 5, 6');
    expect(caliSetsText([w(8, { side: 'l' }), w(7, { side: 'r' })], { measure: 'reps' })).toBe('L 8, R 7');
    expect(caliSetsText([w(5, { type: 'warmup' }), w(8)], { measure: 'reps' })).toBe('8');
  });
  it('the picker line', () => {
    expect(caliLastLine([w(8), w(7)], { measure: 'reps' }, '2026-12-13', '2026-12-16')).toBe('Last: 8, 7 · 3 days ago');
    expect(caliLastLine(null, { measure: 'reps' }, null, '2026-12-16')).toBe('Not done yet');
    expect(caliLastLine([w(5, { type: 'warmup' })], { measure: 'reps' }, '2026-12-13', '2026-12-16')).toBe('Not done yet');
  });
});
