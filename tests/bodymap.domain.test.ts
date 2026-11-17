import { describe, expect, it } from 'vitest';
import { heatTap, muscleTapAction, nextSelection, regionAriaLabel, regionVisual } from '@/domain/bodymap';
import { exercisesForMuscle } from '@/domain/muscle';
import { SEED } from '@/data/seed';
import type { MuscleId } from '@/types';

const bench = SEED.exercises.find((e) => e.id === 'barbell_bench_press')!;
const expected = { primary: bench.primary, secondary: bench.secondary };

describe('regionVisual: display mode, bench press', () => {
  const v = (id: MuscleId) => regionVisual(id, { mode: 'display', expected });
  it('mid and lower chest are solid (primary)', () => {
    expect(v('chest_lower').expected).toBe('primary');
  });
  it('upper chest, front delts and triceps are dashed (secondary)', () => {
    expect(v('chest_upper').expected).toBe('secondary');
    expect(v('delt_front').expected).toBe('secondary');
    expect(v('triceps').expected).toBe('secondary');
  });
  it('other muscles have no outline', () => {
    expect(v('quads').expected).toBeUndefined();
  });
});

describe('regionVisual: other modes', () => {
  it('felt mode shows felt level and the expected outline together', () => {
    const r = regionVisual('chest_lower', { mode: 'felt', expected, felt: { chest_lower: 2 } });
    expect(r).toMatchObject({ expected: 'primary', felt: 2 });
  });
  it('heatmap: a region with no entry (0 sets) is level 0, shown grey', () => {
    expect(regionVisual('quads', { mode: 'heatmap', heat: { chest_lower: 3 } }).heat).toBe(0);
    expect(regionVisual('chest_lower', { mode: 'heatmap', heat: { chest_lower: 3 } }).heat).toBe(3);
  });
  it('heatmap mode ignores expected and felt', () => {
    const r = regionVisual('chest_lower', { mode: 'heatmap', heat: {}, expected, felt: { chest_lower: 2 } });
    expect(r.expected).toBeUndefined();
    expect(r.felt).toBeUndefined();
  });
  it('select mode shows the selection', () => {
    expect(regionVisual('biceps', { mode: 'select', selection: { biceps: 'secondary' } }).selection).toBe('secondary');
  });
});

describe('what a tap does, by mode', () => {
  it('maps each mode', () => {
    expect(muscleTapAction('felt')).toBe('cycle-felt');
    expect(muscleTapAction('pain')).toBe('open-pain');
    expect(muscleTapAction('display')).toBe('open-muscle');
    expect(muscleTapAction('heatmap')).toBe('heat-label');
    expect(muscleTapAction('select')).toBe('cycle-selection');
  });
  it('select cycles primary → secondary → none → primary', () => {
    expect(nextSelection(undefined)).toBe('primary');
    expect(nextSelection('primary')).toBe('secondary');
    expect(nextSelection('secondary')).toBeUndefined();
  });
  it('heatmap: the first tap shows the label, a second tap on the same muscle opens its page', () => {
    expect(heatTap(null, 'quads')).toBe('show-label');
    expect(heatTap('quads', 'quads')).toBe('open-muscle');
    expect(heatTap('quads', 'glutes')).toBe('show-label');
  });
});

describe('regionAriaLabel', () => {
  it('names the region, the side and the felt state', () => {
    expect(regionAriaLabel('Upper chest', 'l', { felt: 2 })).toBe('Upper chest, left, felt strong');
    expect(regionAriaLabel('Upper chest', 'r', { felt: 1 })).toBe('Upper chest, right, felt light');
  });
  it('says expected primary or secondary, and heat, when there is no felt state', () => {
    expect(regionAriaLabel('Triceps', 'l', { expected: 'secondary' })).toBe('Triceps, left, secondary muscle');
    expect(regionAriaLabel('Quads', 'r', { heat: 0 })).toBe('Quads, right, no sets this week');
  });
  it('is just region and side when nothing is shown', () => {
    expect(regionAriaLabel('Abs', 'l', {})).toBe('Abs, left');
  });
});

describe('exercisesForMuscle: the muscle page list', () => {
  const lastDone = new Map([['dumbbell_bench_press', '2026-11-10'], ['barbell_bench_press', '2026-11-03']]);
  const list = exercisesForMuscle('chest_lower', SEED.exercises.filter((e) => !e.hidden), lastDone);

  it('primary exercises come before secondary ones', () => {
    const firstSecondary = list.findIndex((x) => x.role === 'secondary');
    const lastPrimary = list.map((x) => x.role).lastIndexOf('primary');
    expect(firstSecondary === -1 || lastPrimary < firstSecondary).toBe(true);
  });
  it('within a role, logged exercises come first, newest first, then the rest by name', () => {
    const primaries = list.filter((x) => x.role === 'primary');
    const logged = primaries.filter((x) => x.lastDone);
    expect(primaries.slice(0, logged.length)).toEqual(logged);
    expect(logged.map((x) => x.exercise.id)).toEqual(['dumbbell_bench_press', 'barbell_bench_press']);
    const rest = primaries.slice(logged.length).map((x) => x.exercise.name);
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)));
  });
  it('every row really trains the muscle; hidden exercises are not listed', () => {
    for (const x of list) expect([...x.exercise.primary, ...x.exercise.secondary]).toContain('chest_lower');
    expect(exercisesForMuscle('chest_lower', [{ ...bench, hidden: true }], new Map())).toEqual([]);
  });
  it('carries the date last done', () => {
    expect(list.find((x) => x.exercise.id === 'barbell_bench_press')!.lastDone).toBe('2026-11-03');
  });
});
