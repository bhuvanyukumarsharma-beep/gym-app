// C0 pure checks: volume weights (LOGIC 7.1), the 'cali' day through the label and colour helpers, the seed check, the
// fixture builders.
import { describe, expect, it } from 'vitest';
import { CALI_SEED, DEFAULT_KIT, GOALS, LADDERS, TEMPLATES, TESTS, laddersOfExercise } from '@/data/caliSeed';
import { checkCaliSeed, type CaliSeedCheckInput } from '@/data/caliSeedCheck';
import { SEED } from '@/data/seed';
import { APPARATUS_IDS, CALI_APPARATUS_IDS, GYM_APPARATUS_IDS } from '@/data/apparatus';
import { DRAWINGS } from '@/components/equipment/drawings';
import { PATTERN_IDS } from '@/components/movement/patterns';
import { CALI_PATTERN_IDS } from '@/components/movement/caliPatterns';
import { POSE_DRAWINGS } from '@/components/movement/caliPoseDrawings';
import { CALI_POSES } from '@/components/movement/caliPoses';
import { setWeightForVolume } from '@/domain/cali/volume';
import { CALI_FOCUS_SCOPE, dayScope } from '@/domain/cali/focus';
import { CALI_CONDITIONING_SET_WEIGHT, CALI_GTG_SET_WEIGHT, CALI_MOBILITY_SET_WEIGHT, DAY_LABEL } from '@/domain/constants';
import { entryStat, volumeSetsOf } from '@/domain/calc';
import { weeklySetsByMuscle } from '@/domain/heat';
import { isDay } from '@/domain/session';
import { isGymExercise } from '@/domain/exercises';
import type { CaliFocus, CaliSeed, Exercise, SessionDay, SessionFormat } from '@/types';
import { caliSession, gtg, history, hold, kit, reps, resetIds, test } from '../fixtures/cali/builders';

const exById = new Map<string, Exercise>([...SEED.exercises, ...CALI_SEED.exercises].map((e) => [e.id, e]));
const ex = (id: string) => exById.get(id)!;
const mobility = CALI_SEED.exercises.find((e) => e.cali?.family === 'mobility')!;
const strength = ex('archer_push_up');

describe('volume weights (calisthenics logic 7.1)', () => {
  it('a grease-the-groove set counts 0, whatever the workout', () => {
    expect(CALI_GTG_SET_WEIGHT).toBe(0);
    expect(setWeightForVolume({ gtg: true }, { caliFocus: 'gtg' }, strength)).toBe(0);
    expect(setWeightForVolume({ gtg: true }, { caliFocus: 'push' }, strength)).toBe(0);
  });
  it('a mobility drill counts 0', () => {
    expect(CALI_MOBILITY_SET_WEIGHT).toBe(0);
    expect(setWeightForVolume({}, { caliFocus: 'upper' }, mobility)).toBe(0);
  });
  it('a set inside a circuit, EMOM, AMRAP or Tabata counts 0.5; straight sets and pairs count 1', () => {
    expect(CALI_CONDITIONING_SET_WEIGHT).toBe(0.5);
    for (const format of ['circuit', 'emom', 'amrap', 'tabata'] as SessionFormat[]) expect(setWeightForVolume({}, { caliFocus: 'conditioning', format }, strength), format).toBe(0.5);
    expect(setWeightForVolume({}, { caliFocus: 'push', format: 'straight' }, strength)).toBe(1);
    expect(setWeightForVolume({}, { caliFocus: 'full', format: 'pairs' }, strength)).toBe(1);
    expect(setWeightForVolume({}, { caliFocus: 'push' }, strength)).toBe(1);
  });
  it('a level test set counts 1, even in a timed format', () => {
    expect(setWeightForVolume({ reps: 8 }, { caliFocus: 'test', format: 'circuit' }, strength)).toBe(1);
  });
  it('gym sets count 1 and their stats carry no volumeSets, so every gym number stays as it was', () => {
    const bench = ex('barbell_bench_press');
    expect(setWeightForVolume({}, { caliFocus: undefined, format: undefined }, bench)).toBe(1);
    const sets = [1, 2, 3].map((i) => ({ type: 'working' as const, weightKg: 60, reps: 10, side: undefined, order: i }));
    const plain = entryStat({ id: 'e', exerciseId: bench.id, date: '2026-11-02' }, sets, bench, 80, []);
    const weighted = entryStat({ id: 'e', exerciseId: bench.id, date: '2026-11-02' }, sets, bench, 80, [], (s) => setWeightForVolume(s, {}, bench));
    expect(weighted).toEqual(plain);
    expect('volumeSets' in weighted).toBe(false);
  });
  it('weighted calisthenics sets reach the shared weekly sets through volumeSets', () => {
    const sets = [{ type: 'working' as const, weightKg: null, reps: 8 }, { type: 'working' as const, weightKg: null, reps: 8 }, { type: 'working' as const, weightKg: null, reps: 3, gtg: true }];
    const stat = entryStat({ id: 'e', exerciseId: strength.id, date: '2026-11-24' }, sets, strength, 80, [], (s) => setWeightForVolume(s, { caliFocus: 'conditioning', format: 'circuit' }, strength));
    expect(stat.workingSets).toBe(3);
    expect(stat.volumeSets).toBe(1); // 0.5 + 0.5 + 0
    expect(volumeSetsOf(stat)).toBe(1);
    const w = weeklySetsByMuscle([stat], exById, { from: '2026-11-23', to: '2026-11-29', divisor: 1 });
    for (const m of strength.primary) expect(w[m]).toBe(1);
    for (const m of strength.secondary) expect(w[m]).toBe(0.5);
  });
});

describe("the 'cali' day in labels and colours", () => {
  const ALL_DAYS: SessionDay[] = ['push', 'pull', 'legs', 'other', 'cali'];
  const ALL_FOCUS = Object.keys(CALI_FOCUS_SCOPE) as CaliFocus[];
  it('every SessionDay value has a label', () => {
    for (const d of ALL_DAYS) expect(DAY_LABEL[d], d).toMatch(/^[A-Z]/);
    expect(DAY_LABEL.cali).toBe('Calisthenics');
  });
  it('every SessionDay value maps to a colour scope, and "cali" alone never does', () => {
    for (const d of ALL_DAYS) expect(dayScope(d), d).not.toBe('cali');
    expect(dayScope('push')).toBe('push');
    expect(dayScope('other')).toBe('other');
    expect(dayScope('cali')).toBe('full');
  });
  it('a calisthenics workout takes its colour from its focus (spec 19)', () => {
    expect(ALL_FOCUS).toHaveLength(12);
    const want: Record<CaliFocus, string> = { full: 'full', upper: 'full', lower: 'full', conditioning: 'full', custom: 'full', push: 'push', pull: 'pull', legs: 'legs', core: 'core', skill: 'skill', test: 'skill', gtg: 'skill' };
    for (const f of ALL_FOCUS) expect(dayScope('cali', f), f).toBe(want[f]);
  });
  it('only push, pull and legs are rotation days; the gym library helpers skip calisthenics-only exercises', () => {
    expect(ALL_DAYS.filter(isDay)).toEqual(['push', 'pull', 'legs']);
    expect(isGymExercise(ex('barbell_bench_press'))).toBe(true);
    expect(isGymExercise(ex('push_up'))).toBe(true); // shared: discipline 'both' once the overlay is applied
    expect(isGymExercise(strength)).toBe(false);
  });
});

describe('calisthenics seed (brief C0 item 4)', () => {
  it('has the expected counts', () => {
    expect(CALI_SEED.exercises).toHaveLength(126);
    expect(CALI_SEED.overlays).toHaveLength(30);
    expect(LADDERS).toHaveLength(19);
    expect(TESTS).toHaveLength(9);
    expect(GOALS).toHaveLength(11);
    expect(TEMPLATES).toHaveLength(11);
  });
  it('the default kit is the floor and a wall', () => {
    expect([...DEFAULT_KIT.items].sort()).toEqual(['floor', 'wall']);
  });
  it('an exercise can sit on more than one ladder', () => {
    expect(laddersOfExercise('chest_to_bar_pull_up').length).toBeGreaterThan(1);
  });
});

describe('equipment for calisthenics (brief C0 item 6)', () => {
  it('the 7 new pieces have a name, description, setup, where-to-find line and (C8) a drawing of their own', () => {
    expect(CALI_APPARATUS_IDS).toHaveLength(7);
    const gymDrawings = new Set(Object.entries(DRAWINGS).filter(([id]) => !CALI_APPARATUS_IDS.includes(id)).map(([, d]) => d));
    for (const id of CALI_APPARATUS_IDS) {
      expect(APPARATUS_IDS, id).toContain(id);
      expect(DRAWINGS[id], id).toBeDefined();
      expect(gymDrawings.has(DRAWINGS[id]), `${id} borrows a gym drawing`).toBe(false);
    }
  });
  it('the gym machine picker list is exactly what it was', () => {
    expect(GYM_APPARATUS_IDS.some((id) => CALI_APPARATUS_IDS.includes(id))).toBe(false);
    expect(GYM_APPARATUS_IDS).toHaveLength(APPARATUS_IDS.length - 7);
  });
});

describe('seed check (npm run check:cali-seed)', () => {
  const input = (cali: CaliSeed = CALI_SEED): CaliSeedCheckInput => ({
    cali,
    gym: SEED,
    apparatusIds: APPARATUS_IDS,
    apparatusDrawings: Object.keys(DRAWINGS),
    patternIds: [...PATTERN_IDS, ...CALI_PATTERN_IDS],
    poses: CALI_POSES,
    poseDrawings: Object.keys(POSE_DRAWINGS),
  });
  const broken = (edit: (s: CaliSeed) => void) => {
    const copy = structuredClone(CALI_SEED) as CaliSeed;
    edit(copy);
    return checkCaliSeed(input(copy));
  };

  it('passes on the real seed', () => {
    expect(checkCaliSeed(input())).toEqual([]);
  });
  it('fails with a clear message on a ladder step that does not exist', () => {
    const out = broken((s) => (s.ladders[0].steps[1].exerciseId = 'no_such_move'));
    expect(out).toContain(`ladder ${CALI_SEED.ladders[0].id} step 2 (no_such_move): unknown exercise`);
  });
  it('fails on a standard outside its range, an unknown muscle, kit item and icon pose', () => {
    const out = broken((s) => {
      s.ladders[0].steps[0].standard.value = 999;
      s.exercises[0].primary = ['elbows' as never];
      s.exercises[0].cali!.needs = [['trampoline' as never]];
      s.exercises[1].iconKey = 'cali.moonwalk';
    }).join('\n');
    expect(out).toMatch(/standard 999 is outside the range/);
    expect(out).toMatch(/unknown muscle "elbows"/);
    expect(out).toMatch(/unknown kit item "trampoline"/);
    expect(out).toMatch(/icon pose "moonwalk" is not in CALI_POSES/);
  });
  it('fails on a duplicate name across both seeds and on an apparatus with no drawing', () => {
    const out = broken((s) => {
      s.exercises[0].name = SEED.exercises[0].name;
      s.exercises[1].apparatus = ['hovercraft'];
    }).join('\n');
    expect(out).toMatch(/is also used by/);
    expect(out).toMatch(/apparatus "hovercraft" is not in apparatus.ts/);
  });
  it('fails when a highest-step test does not cover every step of its ladder, or a template names an unknown ladder', () => {
    const out = broken((s) => {
      const t = s.tests.find((x) => x.kind === 'highest_step')!;
      delete t.stepLevels![Object.keys(t.stepLevels!)[0]];
      s.templates[0].sessions[0].slots.find((x) => x.choose)!.choose = ['no_ladder'];
    }).join('\n');
    expect(out).toMatch(/stepLevels misses step/);
    expect(out).toMatch(/unknown ladder "no_ladder"/);
  });
  it('fails on an overlay for a gym exercise that does not exist', () => {
    expect(broken((s) => (s.overlays[0].id = 'gone')).join('\n')).toMatch(/overlay gone: no gym exercise with this id/);
  });
});

describe('fixture builders (Appendix C)', () => {
  it('build a history index oldest first, with tests latest first and GTG sets flagged', () => {
    resetIds();
    const a = caliSession('2026-12-01', 'push', [reps('push_up', [15, 15, 14]), hold('tuck_l_sit', [14, 12, 11])]);
    const b = caliSession('2026-12-03', 'test', [test('t_push_up', 9)]);
    const c = caliSession('2026-12-05', 'test', [test('t_push_up', 12)]);
    const g = gtg('pull_up', '2026-12-02T09:00', 3);
    const h = history(c, a, g, b);
    expect(h.sessions.map((s) => s.startedAt.slice(0, 10))).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05']);
    expect(h.entriesByExercise.get('push_up')!.map((e) => e.date)).toEqual(['2026-12-01', '2026-12-03', '2026-12-05']);
    expect(h.entriesByExercise.get('tuck_l_sit')![0].sets.map((s) => s.seconds)).toEqual([14, 12, 11]);
    expect(h.entriesByExercise.get('pull_up')![0].sets[0].gtg).toBe(true);
    expect(h.tests.map((t) => t.value)).toEqual([12, 9]);
    expect(h.sessions.every((s) => s.day === 'cali')).toBe(true);
  });
  it('per-side sets, bands, added load and form flags', () => {
    const e1 = reps('archer_push_up', { l: [8, 8], r: [8, 7] });
    expect(e1.sets.map((s) => `${s.side}${s.reps}`)).toEqual(['l8', 'r8', 'l8', 'r7']);
    expect(reps('band_assisted_pull_up', [8], { band: 'red' }).sets[0].band).toBe('red');
    expect(reps('pull_up', [5], { addedKg: 10 }).sets[0].weightKg).toBe(10);
    expect(reps('negative_pull_up', [5, 4, 3], { formBroke: [false, false, true] }).sets.map((s) => !!s.formBroke)).toEqual([false, false, true]);
  });
  it('kit() always includes the floor and refuses unknown items', () => {
    expect(kit('pullup_bar').items).toEqual(['floor', 'pullup_bar']);
    expect(kit().items).toEqual(DEFAULT_KIT.items);
    expect(() => kit('trampoline' as never)).toThrow(/unknown kit item/);
  });
});
