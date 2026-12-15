// The calisthenics library (docs/calisthenics/SPEC.md 18.5). src/data/seed/calisthenics.json is a copy of
// docs/calisthenics/calisthenics.seed.json. Exercises go into the database (like the gym seed); ladders, tests, goals,
// templates, warm-ups, kit and glossary are read from here at runtime and never stored.
import seedJson from './seed/calisthenics.json';
import type { GymDB } from './db';
import type { CaliSeed, Exercise, Goal, KitItem, KitItemId, KitState, Ladder, LevelTest, PlanTemplate, WarmupBlock, WarmupItem } from '@/types';

export const CALI_SEED = seedJson as unknown as CaliSeed;

export const LADDERS: readonly Ladder[] = CALI_SEED.ladders;
export const LADDER_BY_ID: ReadonlyMap<string, Ladder> = new Map(LADDERS.map((l) => [l.id, l]));
export const TESTS: readonly LevelTest[] = CALI_SEED.tests;
export const TEST_BY_ID: ReadonlyMap<string, LevelTest> = new Map(TESTS.map((t) => [t.id, t]));
export const GOALS: readonly Goal[] = CALI_SEED.goals;
export const GOAL_BY_ID: ReadonlyMap<string, Goal> = new Map(GOALS.map((g) => [g.id, g]));
export const TEMPLATES: readonly PlanTemplate[] = CALI_SEED.templates;
export const TEMPLATE_BY_ID: ReadonlyMap<string, PlanTemplate> = new Map(TEMPLATES.map((t) => [t.id, t]));
export const KIT: readonly KitItem[] = CALI_SEED.kit;
export const KIT_BY_ID: ReadonlyMap<KitItemId, KitItem> = new Map(KIT.map((k) => [k.id, k]));
/** A kit item's name in lower case, for sentences such as "Needs rings or pull-up bar". */
export const kitLabel = (id: KitItemId): string => (KIT_BY_ID.get(id)?.label ?? id).toLowerCase();
export const WARMUPS: readonly WarmupBlock[] = CALI_SEED.warmups;
export const COOLDOWN: readonly WarmupItem[] = CALI_SEED.cooldown;
export const GLOSSARY: readonly { term: string; plain: string }[] = CALI_SEED.glossary;
export const LEVEL_NAMES: readonly string[] = CALI_SEED.levelNames;

/** A new person's kit before they tick anything: floor (always) and the items on by default (a clear wall). */
export const DEFAULT_KIT: KitState = {
  items: KIT.filter((k) => k.always || k.defaultOn).map((k) => k.id),
  bands: [],
  addedWeightsKg: [],
};

/** Where an exercise sits on ladders: as a step or as an alt of a step. Most sit on one; chest-to-bar pull-ups sit on two. */
export interface LadderPlace {
  ladder: Ladder;
  stepIndex: number;
  /** True when the exercise is an alt of the step, not the step itself. */
  alt: boolean;
}
const PLACES = new Map<string, LadderPlace[]>();
for (const ladder of LADDERS) {
  ladder.steps.forEach((step, stepIndex) => {
    for (const id of [step.exerciseId, ...(step.alts ?? [])]) PLACES.set(id, [...(PLACES.get(id) ?? []), { ladder, stepIndex, alt: id !== step.exerciseId }]);
  });
}

/** Every ladder place of an exercise, in seed order. Empty when it is on no ladder. */
export const laddersOfExercise = (exerciseId: string): readonly LadderPlace[] => PLACES.get(exerciseId) ?? [];
/** The first ladder place of an exercise (as a step before as an alt), or null. */
export function ladderOfExercise(exerciseId: string): LadderPlace | null {
  const places = laddersOfExercise(exerciseId);
  return places.find((p) => !p.alt) ?? places[0] ?? null;
}
/** The index of the step an exercise is (or is an alt of) on this ladder, or -1. */
export function stepIndex(ladder: Pick<Ladder, 'steps'>, exerciseId: string): number {
  return ladder.steps.findIndex((s) => s.exerciseId === exerciseId || (s.alts ?? []).includes(exerciseId));
}

/**
 * Loads the calisthenics exercises into the database, right after ensureSeed. New exercises are added; the overlays add
 * `discipline: 'both'` and a `cali` block to existing gym exercises without changing their ids. Your choices (hidden, rep
 * range) are kept and your own exercises are never touched. Runs again when the calisthenics seed version changes; a second
 * run with the same version does nothing.
 */
export async function ensureCaliSeed(database: GymDB): Promise<void> {
  const stored = await database.kv.get('caliSeedVersion');
  const first = CALI_SEED.exercises[0];
  if (stored?.value === CALI_SEED.caliSeedVersion && first && (await database.exercises.get(first.id))) return;

  await database.transaction('rw', database.exercises, database.kv, async () => {
    const ids = [...CALI_SEED.exercises.map((e) => e.id), ...CALI_SEED.overlays.map((o) => o.id)];
    const existing = new Map((await database.exercises.bulkGet(ids)).filter((e): e is Exercise => !!e).map((e) => [e.id, e]));
    const rows: Exercise[] = CALI_SEED.exercises
      .filter((e) => existing.get(e.id)?.source !== 'custom')
      .map((e) => {
        const old = existing.get(e.id);
        return { ...e, hidden: old?.hidden ?? false, repRangeOverride: old?.repRangeOverride };
      });
    for (const o of CALI_SEED.overlays) {
      const base = existing.get(o.id);
      if (base && base.source === 'seed') rows.push({ ...base, discipline: o.discipline, cali: o.cali });
    }
    await database.exercises.bulkPut(rows);
    await database.kv.put({ key: 'caliSeedVersion', value: CALI_SEED.caliSeedVersion });
  });
}
