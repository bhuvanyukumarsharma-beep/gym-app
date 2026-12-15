import seedJson from './seed/exercises.json';
import type { GymDB } from './db';
import type { Exercise, MuscleRegion, SeedFile } from '@/types';

export const SEED = seedJson as unknown as SeedFile;
export const MUSCLES: MuscleRegion[] = SEED.muscleRegions;
export const MUSCLE_BY_ID: ReadonlyMap<string, MuscleRegion> = new Map(MUSCLES.map((m) => [m.id, m]));

export const muscleLabel = (id: string): string => MUSCLE_BY_ID.get(id)?.label ?? id;

/**
 * Loads the built-in exercise library into the database.
 * Runs when the library version changes. Your own choices on seed exercises (hidden, rep range) are kept,
 * and exercises you added yourself (source 'custom') are never touched. The calisthenics tags on shared exercises
 * (`discipline`, `cali`, added by ensureCaliSeed) are kept too, so a gym library update never drops them.
 */
export async function ensureSeed(database: GymDB): Promise<void> {
  const stored = await database.kv.get('seedVersion');
  const count = await database.exercises.count();
  if (stored?.value === SEED.seedVersion && count > 0) return;

  await database.transaction('rw', database.exercises, database.kv, async () => {
    const existing = new Map((await database.exercises.toArray()).map((e) => [e.id, e]));
    const rows: Exercise[] = SEED.exercises.map((e) => {
      const old = existing.get(e.id);
      return { ...e, hidden: old?.hidden ?? false, repRangeOverride: old?.repRangeOverride, ...(old?.cali ? { discipline: old.discipline, cali: old.cali } : {}) };
    });
    await database.exercises.bulkPut(rows);
    await database.kv.put({ key: 'seedVersion', value: SEED.seedVersion });
  });
}
