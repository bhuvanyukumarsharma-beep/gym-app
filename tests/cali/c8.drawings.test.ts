// C8: drawings. Equipment, the 12 calisthenics patterns, the 32 skill poses and the exercises' own drawings (CA-31).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DRAWINGS } from '@/components/equipment/drawings';
import { EquipmentGraphic } from '@/components/equipment/EquipmentGraphic';
import { CALI_PATTERNS, CALI_PATTERN_IDS } from '@/components/movement/caliPatterns';
import { CALI_POSES } from '@/components/movement/caliPoses';
import { POSE_DRAWINGS } from '@/components/movement/caliPoseDrawings';
import { EXERCISE_DRAWINGS, EXERCISE_DRAWING_OF } from '@/components/movement/exerciseDrawings';
import { allPoints, joints, type P } from '@/components/movement/figure';
import { PATTERNS, PATTERN_IDS, type PatternDef } from '@/components/movement/patterns';
import { MovementPictogram } from '@/components/movement/pictograms';
import { LEG_BEND, STRADDLE_SPREAD, angleTo, legs, placeAt } from '@/components/movement/poseKit';
import { ALL_PATTERNS, resolveMovement } from '@/components/movement/resolve';
import { APPARATUS_IDS, CALI_APPARATUS_IDS } from '@/data/apparatus';
import { CALI_SEED } from '@/data/caliSeed';
import { checkCaliSeed, type CaliSeedCheckInput } from '@/data/caliSeedCheck';
import { SEED } from '@/data/seed';
import type { CaliSeed, Exercise } from '@/types';

const caliExercises: Exercise[] = CALI_SEED.exercises;
const overlayIds = new Set(CALI_SEED.overlays.map((o) => o.id));
const overlayExercises = SEED.exercises.filter((e) => overlayIds.has(e.id));
const everyCali = [...caliExercises, ...overlayExercises];
const svg = (props: Record<string, unknown>) =>
  renderToStaticMarkup(createElement(MovementPictogram, { pattern: 'other', primary: ['lats'], day: 'pull', ...props } as never));
const figureOnly = (html: string) => html.replace(/ data-[a-z]+="[^"]*"/g, '').replace(/aria-label="[^"]*"/, '');
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const allDefs: [string, PatternDef][] = [
  ...Object.entries(CALI_PATTERNS),
  ...Object.entries(POSE_DRAWINGS).map(([k, d]) => [`cali.${k}`, d] as [string, PatternDef]),
  ...Object.entries(EXERCISE_DRAWINGS).map(([k, d]) => [`ex.${k}`, d.def] as [string, PatternDef]),
];

describe('CA-31: every calisthenics exercise has its own equipment drawing and a movement pictogram', () => {
  it('the 7 calisthenics apparatus each have a drawing of their own, different from every other drawing', () => {
    const drawings = APPARATUS_IDS.map((id) => renderToStaticMarkup(createElement(EquipmentGraphic, { id, decorative: true })));
    expect(new Set(drawings).size).toBe(APPARATUS_IDS.length);
    for (const id of CALI_APPARATUS_IDS) expect(DRAWINGS[id], id).toBeDefined();
  });
  it('no borrowed drawing is left: the fallback map is gone and nothing copies a gym drawing', async () => {
    const apparatus = await import('@/data/apparatus');
    expect('APPARATUS_DRAWING_FALLBACK' in apparatus).toBe(false);
    const gym = new Set(Object.entries(DRAWINGS).filter(([id]) => !CALI_APPARATUS_IDS.includes(id)).map(([, d]) => d));
    for (const id of CALI_APPARATUS_IDS) expect(gym.has(DRAWINGS[id]), id).toBe(false);
  });
  it('every apparatus a calisthenics exercise or kit item names has a drawing', () => {
    for (const e of everyCali) for (const a of e.apparatus) expect(DRAWINGS[a], `${e.id}: ${a}`).toBeDefined();
    for (const k of CALI_SEED.kit) expect(DRAWINGS[k.apparatus], k.id).toBeDefined();
  });
  it('every new pattern and every skill pose has a pictogram', () => {
    expect([...CALI_PATTERN_IDS].sort()).toEqual([...CALI_SEED.newPatterns].sort());
    for (const p of CALI_PATTERN_IDS) expect(CALI_PATTERNS[p], p).toBeDefined();
    expect(Object.keys(POSE_DRAWINGS).sort()).toEqual([...CALI_POSES].sort());
    expect(CALI_POSES).toHaveLength(32);
  });
  it('every calisthenics exercise resolves to a real drawing, never the generic figure', () => {
    for (const e of everyCali) {
      const r = resolveMovement({ pattern: e.pattern, iconKey: e.iconKey, exerciseId: e.id });
      expect(r.key, e.id).not.toBe('other');
      if (e.iconKey.startsWith('cali.') && !EXERCISE_DRAWING_OF[e.id]) expect(r.key, e.id).toBe(e.iconKey);
    }
  });
  it('the 32 skill poses are 32 different pictures', () => {
    const pics = CALI_POSES.map((p) => figureOnly(svg({ iconKey: `cali.${p}` })));
    expect(new Set(pics).size).toBe(32);
  });
  it('straddle and full are told apart: the legs of a straddle visibly spread', () => {
    for (const skill of ['planche', 'fl', 'bl'] as const) {
      const straddle = joints(POSE_DRAWINGS[`straddle_${skill}`].end);
      const full = joints(POSE_DRAWINGS[`full_${skill}`].end);
      expect(straddle.foot2, skill).toBeDefined();
      expect(full.foot2, skill).toBeUndefined();
      expect(dist(straddle.foot, straddle.foot2!), skill).toBeGreaterThan(10);
    }
  });
});

describe('the new drawings', () => {
  it('every figure stays on the canvas, at the start and the end', () => {
    for (const [id, d] of allDefs) {
      for (const [name, pose] of [['start', d.start], ['end', d.end]] as const) {
        for (const [x, y] of allPoints(joints(pose))) {
          expect(x, `${id} ${name} x`).toBeGreaterThanOrEqual(2);
          expect(x, `${id} ${name} x`).toBeLessThanOrEqual(118);
          expect(y, `${id} ${name} y`).toBeGreaterThanOrEqual(-1);
          expect(y, `${id} ${name} y`).toBeLessThanOrEqual(88);
        }
      }
    }
  });
  it('a hold is one figure with no ghost and no arrow; a movement has a different start and end', () => {
    for (const [id, d] of allDefs) {
      const html = svg(id.startsWith('cali.') ? { iconKey: id } : id.startsWith('ex.') ? { exerciseId: EXERCISE_DRAWINGS[id.slice(3)].exercises[0] } : { pattern: id });
      if (d.hold) {
        expect(html, id).not.toContain('class="ghost"');
        expect(html, id).not.toContain('class="arrow"');
      } else {
        const a = allPoints(joints(d.start));
        const b = allPoints(joints(d.end));
        expect(a.some((p, i) => dist(p, b[i]) > 1.5), `${id} start and end look the same`).toBe(true);
        expect(html, id).toContain('class="ghost"');
      }
    }
  });
  it('every drawing has a label a person can read', () => {
    for (const [id, d] of allDefs) expect(d.label.length, id).toBeGreaterThan(3);
  });
  it('the exercises with their own drawing exist, and each is in only one drawing', () => {
    const ids = new Set(everyCali.map((e) => e.id));
    const seen = new Set<string>();
    for (const [key, d] of Object.entries(EXERCISE_DRAWINGS)) {
      expect(d.exercises.length, key).toBeGreaterThan(0);
      for (const id of d.exercises) {
        expect(ids.has(id), `${key}: ${id}`).toBe(true);
        expect(seen.has(id), `${id} twice`).toBe(false);
        seen.add(id);
      }
    }
    expect(Object.keys(EXERCISE_DRAWINGS).length).toBeGreaterThanOrEqual(25);
  });
  it('the drawings that fix a misleading picture really replace it: no pike push-up is a standing press', () => {
    for (const id of ['pike_push_up', 'handstand_push_up', 'elevated_pike_push_up', 'wall_hspu_negative', 'deficit_hspu', 'freestanding_hspu']) {
      expect(resolveMovement({ pattern: 'press_vertical', iconKey: 'bodyweight.press_vertical', exerciseId: id }).key, id).not.toBe('press_vertical');
    }
    const stretches = caliExercises.filter((e) => e.pattern === 'mobility').map((e) => resolveMovement({ pattern: e.pattern, iconKey: e.iconKey, exerciseId: e.id }).key);
    expect(new Set(stretches).size).toBeGreaterThanOrEqual(12);
    const cardio = caliExercises.filter((e) => e.pattern === 'conditioning').map((e) => resolveMovement({ pattern: e.pattern, iconKey: e.iconKey, exerciseId: e.id }).key);
    expect(new Set(cardio).size).toBe(cardio.length);
  });
  it('no bodyweight exercise is drawn holding a weight', () => {
    for (const e of [...SEED.exercises, ...caliExercises].filter((x) => x.iconKey.startsWith('bodyweight.'))) {
      const { def } = resolveMovement({ pattern: e.pattern, iconKey: e.iconKey, exerciseId: e.id });
      expect(def.held, e.id).toBeUndefined();
      expect(svg({ pattern: e.pattern, iconKey: e.iconKey, exerciseId: e.id }), e.id).not.toContain('class="wt"');
    }
  });
});

describe('which drawing an exercise shows', () => {
  it('its own drawing first, then its skill pose, then its pattern', () => {
    expect(resolveMovement({ pattern: 'press_vertical', iconKey: 'bodyweight.press_vertical', exerciseId: 'pike_push_up' }).key).toBe('ex.pike_push_up');
    expect(resolveMovement({ pattern: 'front_lever', iconKey: 'cali.tuck_fl', exerciseId: 'tuck_front_lever' }).key).toBe('cali.tuck_fl');
    expect(resolveMovement({ pattern: 'front_lever', iconKey: 'bodyweight.front_lever' }).key).toBe('front_lever');
    expect(resolveMovement({ pattern: 'squat', iconKey: 'barbell.squat' }).key).toBe('squat');
  });
  it('an unknown pose or pattern falls back to the pattern, then the generic figure', () => {
    expect(resolveMovement({ pattern: 'planche', iconKey: 'cali.moonwalk' }).key).toBe('planche');
    expect(resolveMovement({ pattern: 'juggling' }).key).toBe('other');
  });
  it('the gym side is unchanged: a gym lift with a weight shows exactly its M9 pattern', () => {
    for (const e of SEED.exercises.filter((x) => !x.iconKey.startsWith('bodyweight.') && !EXERCISE_DRAWING_OF[x.id])) {
      expect(resolveMovement({ pattern: e.pattern, iconKey: e.iconKey, exerciseId: e.id }).def, e.id).toBe(PATTERNS[e.pattern] ?? PATTERNS.other);
    }
    expect(PATTERN_IDS).toHaveLength(43);
    for (const p of CALI_PATTERN_IDS) expect(PATTERN_IDS).not.toContain(p);
    expect(Object.keys(ALL_PATTERNS)).toHaveLength(44 + 12);
  });
  it('the pictogram names the resolved drawing for screen readers', () => {
    expect(svg({ pattern: 'front_lever', iconKey: 'cali.tuck_fl' })).toContain('aria-label="How it moves: tuck front lever"');
    expect(svg({ pattern: 'press_vertical', exerciseId: 'pike_push_up' })).toContain('aria-label="How it moves: pike push-up"');
    expect(svg({ pattern: 'front_lever', iconKey: 'cali.tuck_fl' })).toContain('data-drawing="cali.tuck_fl"');
  });
});

describe('shared leg shapes (poseKit)', () => {
  it('full: both segments along the body line, toes pointed', () => {
    expect(legs('full', 0, 1)).toEqual({ leg: { a: [0, 0] }, footA: 0 });
  });
  it('straddle: two straight legs, spread evenly either side of the body line', () => {
    const l = legs('straddle', 180, -1);
    expect(l.leg).toEqual({ a: [180 - STRADDLE_SPREAD, 180 - STRADDLE_SPREAD] });
    expect(l.leg2).toEqual({ a: [180 + STRADDLE_SPREAD, 180 + STRADDLE_SPREAD] });
  });
  it('tuck and advanced tuck fold the knees toward the chest by the set amounts', () => {
    const t = legs('tuck', 0, 1).leg as { a: readonly [number, number] };
    expect(t.a[0]).toBe(LEG_BEND.tuck.hip);
    expect(t.a[0] - t.a[1]).toBe(LEG_BEND.tuck.knee);
    const a = legs('advTuck', 0, -1).leg as { a: readonly [number, number] };
    expect(a.a).toEqual([-90, 0]);
  });
  it('one leg: the near leg bent, the far leg straight', () => {
    const o = legs('oneLeg', 0, 1);
    expect(o.leg2).toEqual({ a: [0, 0] });
    expect((o.leg as { a: readonly [number, number] }).a[0]).toBe(LEG_BEND.oneLegBent.hip);
  });
  it('a tuck front lever folds up toward the bar, a tuck back lever down toward the floor', () => {
    const fl = joints(POSE_DRAWINGS.tuck_fl.end);
    const bl = joints(POSE_DRAWINGS.tuck_bl.end);
    expect(fl.knee[1]).toBeLessThan(fl.hip[1]);
    expect(bl.knee[1]).toBeGreaterThan(bl.hip[1]);
  });
  it('placeAt puts the chosen joint on the point and keeps the shape', () => {
    const pose = { hip: [10, 10] as P, torso: -90, arm: { a: [90, 90] as const } };
    const moved = placeAt(pose, 'hand', [64, 70]);
    expect(joints(moved).hand[0]).toBeCloseTo(64, 6);
    expect(joints(moved).hand[1]).toBeCloseTo(70, 6);
    expect(moved.torso).toBe(-90);
  });
  it('angleTo: 0 right, 90 down', () => {
    expect(angleTo([0, 0], [5, 0])).toBe(0);
    expect(angleTo([0, 0], [0, 5])).toBe(90);
  });
  it('the planche hands sit on the parallettes and the front lever hands on the bar', () => {
    expect(joints(POSE_DRAWINGS.full_planche.end).hand[1]).toBeCloseTo(70, 6);
    expect(joints(POSE_DRAWINGS.full_fl.end).hand[1]).toBeCloseTo(18, 6);
  });
});

describe('npm run check:cali-seed (C8)', () => {
  const input = (patch: Partial<CaliSeedCheckInput> = {}): CaliSeedCheckInput => ({
    cali: CALI_SEED,
    gym: SEED,
    apparatusIds: APPARATUS_IDS,
    apparatusDrawings: Object.keys(DRAWINGS),
    patternIds: [...PATTERN_IDS, ...CALI_PATTERN_IDS],
    poses: CALI_POSES,
    poseDrawings: Object.keys(POSE_DRAWINGS),
    ...patch,
  });
  it('passes on the real seed', () => {
    expect(checkCaliSeed(input())).toEqual([]);
  });
  it('fails when a pose an exercise uses has no pictogram', () => {
    const out = checkCaliSeed(input({ poseDrawings: Object.keys(POSE_DRAWINGS).filter((p) => p !== 'tuck_fl') })).join('\n');
    expect(out).toMatch(/exercise tuck_front_lever: icon pose "tuck_fl" has no pictogram/);
  });
  it('fails when a pattern has no pictogram, or an apparatus has no drawing', () => {
    const out = checkCaliSeed(input({ patternIds: PATTERN_IDS, apparatusDrawings: Object.keys(DRAWINGS).filter((a) => a !== 'rings') })).join('\n');
    expect(out).toMatch(/pattern "planche" has no pictogram/);
    expect(out).toMatch(/apparatus "rings" has no drawing/);
  });
  it('still fails on a pose that is not in the list at all', () => {
    const copy = structuredClone(CALI_SEED) as CaliSeed;
    copy.exercises[0].iconKey = 'cali.moonwalk';
    expect(checkCaliSeed(input({ cali: copy })).join('\n')).toMatch(/icon pose "moonwalk" is not in CALI_POSES/);
  });
});
