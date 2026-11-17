import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MovementPictogram } from '@/components/movement/pictograms';
import { PATTERNS, PATTERN_IDS, patternDef } from '@/components/movement/patterns';
import { MUSCLE_PARTS, SEG, allPoints, arrowHead, joints, mirror, partsFor, reach, type P } from '@/components/movement/figure';
import { SEED } from '@/data/seed';
import { buildCustomExercise, formFromExercise, type ExerciseForm } from '@/domain/exercises';

const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const seedPatterns = [...new Set(SEED.exercises.map((e) => e.pattern))].sort();

describe('the catalogue of movement pictograms', () => {
  it('the seed has 43 patterns and every one has a pictogram', () => {
    expect(seedPatterns).toHaveLength(43);
    for (const p of seedPatterns) expect(PATTERNS[p], p).toBeDefined();
  });
  it('there are no unused pictograms: every one except "other" is used by a seed exercise', () => {
    expect(PATTERN_IDS.sort()).toEqual(seedPatterns);
    expect(Object.keys(PATTERNS)).toHaveLength(44);
    expect(PATTERNS.other).toBeDefined();
  });
  it('every exercise in the seed shows a pictogram of its own pattern', () => {
    for (const e of SEED.exercises) expect(patternDef(e.pattern), e.id).toBe(PATTERNS[e.pattern] ?? PATTERNS.other);
  });
  it('every pattern has a label, a different start and end position, and an arrow unless it is a hold', () => {
    for (const [id, d] of Object.entries(PATTERNS)) {
      expect(d.label.length, id).toBeGreaterThan(2);
      if (id === 'hang') continue;
      const a = allPoints(joints(d.start));
      const b = allPoints(joints(d.end));
      const moved = a.some((p, i) => dist(p, b[i]) > 1.5);
      expect(moved, `${id} start and end look the same`).toBe(true);
    }
  });
  it('44 distinct figures', () => {
    const svgs = Object.keys(PATTERNS).map((p) => renderToStaticMarkup(createElement(MovementPictogram, { pattern: p, primary: ['chest_lower'], day: 'push' })).replace(/data-pattern="[^"]*"/, '').replace(/aria-label="[^"]*"/, ''));
    expect(new Set(svgs).size).toBe(44);
  });
  it('every figure stays on the canvas, in the start and the end position', () => {
    for (const [id, d] of Object.entries(PATTERNS)) {
      for (const [name, pose] of [['start', d.start], ['end', d.end]] as const) {
        for (const [x, y] of allPoints(joints(pose))) {
          expect(x, `${id} ${name} x`).toBeGreaterThanOrEqual(2);
          expect(x, `${id} ${name} x`).toBeLessThanOrEqual(118);
          expect(y, `${id} ${name} y`).toBeGreaterThanOrEqual(2);
          expect(y, `${id} ${name} y`).toBeLessThanOrEqual(88);
        }
      }
    }
  });
});

describe('figure geometry', () => {
  it('a standing figure is the right height and its feet reach the floor', () => {
    const j = joints({ hip: [60, 48], torso: -90 });
    expect(j.neck[1]).toBeCloseTo(48 - SEG.torso, 6);
    expect(j.foot[1]).toBeCloseTo(82, 6);
    expect(j.hand[1]).toBeCloseTo(48 - SEG.torso + SEG.upper + SEG.fore, 6);
  });
  it('angles: 0 points right, 90 down, -90 up', () => {
    expect(joints({ hip: [60, 48], torso: -90, arm: { a: [0, 0] } }).hand[0]).toBeCloseTo(60 + SEG.upper + SEG.fore, 6);
    expect(joints({ hip: [60, 48], torso: -90, arm: { a: [-90, -90] } }).hand[1]).toBeLessThan(10);
  });
  it('reaching a point keeps both segments the right length, on either side', () => {
    for (const bend of [1, -1] as const) {
      const r = reach([50, 30], [62, 44], 11, 11, bend);
      expect(dist([50, 30], r.mid)).toBeCloseTo(11, 6);
      expect(dist(r.mid, r.end)).toBeCloseTo(11, 6);
      expect(r.end).toEqual([62, 44]);
    }
    const a = reach([50, 30], [62, 44], 11, 11, 1).mid;
    const b = reach([50, 30], [62, 44], 11, 11, -1).mid;
    expect(a).not.toEqual(b);
  });
  it('an unreachable target is clamped to a straight limb', () => {
    const r = reach([50, 30], [50, 90], 11, 11, 1);
    expect(dist([50, 30], r.end)).toBeCloseTo(22, 2);
    expect(r.end[0]).toBeCloseTo(50, 2);
  });
  it('a front view gets both arms mirrored, a side view only the near one', () => {
    expect(mirror(20)).toBe(160);
    const f = joints({ hip: [60, 48], torso: -90, front: true, arm: { a: [30, 30] }, arm2: { a: [150, 150] } });
    expect(f.hand2?.[0]).toBeCloseTo(120 - f.hand[0], 6);
    expect(f.toe).toBeUndefined();
    const side = joints({ hip: [60, 48], torso: -90 });
    expect(side.hand2).toBeUndefined();
    expect(side.toe).toBeDefined();
  });
  it('shrugs lift the shoulders and head together', () => {
    expect(joints({ hip: [60, 48], torso: -90, lift: 6 }).neck[1]).toBeCloseTo(48 - SEG.torso - 6, 6);
  });
  it('the arrowhead is a closed triangle at the tip', () => {
    const d = arrowHead([10, 10], [30, 10]);
    expect(d.startsWith('M30.0 10.0')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
  });
});

describe('tinting the working muscles', () => {
  it('every muscle region in the library maps to a part of the figure', () => {
    for (const r of SEED.muscleRegions) expect(MUSCLE_PARTS[r.id], r.id).toBeDefined();
  });
  it('chest and triceps tint the torso and the upper arm; calves tint the shin', () => {
    expect([...partsFor(['chest_lower', 'triceps'])].sort()).toEqual(['torso', 'upperArm']);
    expect([...partsFor(['calves'])]).toEqual(['shin']);
    expect(partsFor([]).size).toBe(0);
  });
});

describe('MovementPictogram', () => {
  const html = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(MovementPictogram, { pattern: 'press_horizontal', ...props } as never));
  it('is described for screen readers by the movement, or hidden when decorative', () => {
    expect(html({})).toContain('aria-label="How it moves: horizontal press"');
    expect(html({})).toContain('role="img"');
    const deco = html({ decorative: true });
    expect(deco).not.toContain('aria-label');
    expect(deco).toContain('aria-hidden="true"');
  });
  it('tints the working muscles with the day colour and tints nothing when there are none', () => {
    expect(html({ primary: ['chest_lower'], day: 'push' })).toContain('class="b hot"');
    expect(html({ primary: [] })).not.toContain('b hot');
    expect(html({ primary: ['chest_lower'], day: 'push' })).toContain('data-day="push"');
  });
  it('draws the start as a faint ghost and the end solid, with an arrow', () => {
    const out = html({});
    expect(out).toContain('class="ghost"');
    expect(out).toContain('class="arrow"');
  });
  it('an unknown pattern draws the generic figure instead of nothing', () => {
    const out = html({ pattern: 'something_new' });
    expect(out).toContain('data-pattern="other"');
    expect(out).toContain('How it moves: movement');
  });
  it('a hold has no arrow', () => {
    expect(html({ pattern: 'hang' })).not.toContain('class="arrow"');
  });
});

describe('your own exercises and their movement', () => {
  const form: ExerciseForm = {
    name: 'Cable crossover press', day: 'push', equipment: 'cable', category: 'compound', measure: 'reps', unilateral: false, apparatus: [],
    primary: ['chest_lower'], secondary: [], repMin: 8, repMax: 12, incrementKg: null, jointStress: [], cue: '',
  };
  it('keep the movement you picked, and an icon key made from the equipment and the movement', () => {
    const e = buildCustomExercise({ ...form, pattern: 'press_horizontal' }, 'custom_x_ab12', '2026-11-13T10:00:00+05:30');
    expect(e.pattern).toBe('press_horizontal');
    expect(e.iconKey).toBe('cable.press_horizontal');
  });
  it('fall back to the generic figure when none is chosen', () => {
    const e = buildCustomExercise(form, 'custom_x_ab12', '2026-11-13T10:00:00+05:30');
    expect(e.pattern).toBe('other');
    expect(e.iconKey).toBe('cable.other');
    expect(buildCustomExercise({ ...form, pattern: '' }, 'c', '2026-11-13T10:00:00+05:30').pattern).toBe('other');
  });
  it('editing starts from the movement the exercise already has', () => {
    const e = buildCustomExercise({ ...form, pattern: 'fly' }, 'c', '2026-11-13T10:00:00+05:30');
    expect(formFromExercise(e).pattern).toBe('fly');
  });
});
